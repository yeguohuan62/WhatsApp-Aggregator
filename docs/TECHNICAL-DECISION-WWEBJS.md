# Technical Decision: Evaluating whatsapp-web.js

Date: 2026-12-03
Status: Proposed; no runtime dependency added yet.

## Product constraints

- WhatsApp only; maximum 20 managed accounts.
- Preserve the current Electron application, independent account partitions/windows, existing UI, and user data.
- No sleep/hibernation mechanism.
- Dark-first futuristic UI with a light-theme option.
- Keep account deletion semantics: close the account, clear only its own session data, then remove its record; fail safely if cleanup fails.
- Prioritize low memory use, isolation, security, and recoverability.

## Current application architecture observed

The current `feature/tech-workbench-ui` branch uses Electron `WebContentsView` and `session.fromPartition('persist:...')` to create account-specific persistent browser sessions. It has main-process IPC handlers for account lifecycle, per-account refresh, and session cleanup. The manager renderer uses a narrow `contextBridge` API rather than exposing `ipcRenderer` directly.

This architecture already maps naturally to the primary product requirement: independent WhatsApp Web windows and persistent per-account browser storage.

## What whatsapp-web.js provides

The upstream project is a Node.js library built on Puppeteer, not a drop-in Electron UI or embedded browser component. Its `LocalAuth` strategy creates a dedicated Puppeteer `userDataDir` per `clientId`; its `Client` exposes events such as `qr`, `ready`, `message`, `message_ack`, `message_create`, `disconnected`, and state changes. It also accepts Puppeteer launch options, including proxy-related browser configuration.

Upstream documentation states Node.js >=18 and explicitly warns that it is unofficial, is not affiliated with WhatsApp, and cannot guarantee accounts will not be blocked. Its current package release observed during evaluation is 1.34.8, licensed Apache-2.0.

## Key integration constraint

The current app renders WhatsApp Web inside Electron `WebContentsView`; whatsapp-web.js controls a Puppeteer-managed browser page. These are different browser ownership/session models. A Puppeteer client cannot simply be attached to the existing `WebContentsView` or transparently reuse its Electron `session.fromPartition` storage.

Running both against the same WhatsApp account at the same time risks duplicate linked sessions, session conflicts, additional resource use, and confusing login state. Therefore, do not add whatsapp-web.js to production account startup yet and do not migrate or copy existing user profiles automatically.

## Decision

Use a gated proof-of-concept, not a wholesale replacement:

1. Keep Electron `WebContentsView` + per-account persistent partitions as the production multi-window/session foundation for now.
2. Evaluate whatsapp-web.js in a separate test harness and a dedicated test WhatsApp account/profile only. Never point the test harness at a user's existing account profile.
3. Measure startup time, steady-state RAM/CPU, reconnect behavior, QR/login lifecycle, message event reliability, proxy isolation, and clean logout/deletion.
4. Test 1 account first, then 3 accounts, then a controlled 20-account resource test. Record actual numbers; do not infer 20-account capacity from a single-client demo.
5. Compare the proof-of-concept with the current Electron implementation. Integrate only if it offers a concrete benefit without breaking independent windows, data isolation, or resource targets.
6. If integration is rejected, retain the existing Electron architecture and implement notifications/quick replies through a supported, maintainable interface rather than introducing two browser engines.

## Security and operational requirements for any future integration

- Pin exact dependency versions and commit the lockfile.
- Review transitive dependencies and run `npm audit`; do not treat a clean audit as proof of safety.
- Keep IPC allowlisted and validate sender, account ID, and payloads in the main process.
- Store proxy credentials using OS-backed secure storage where possible; never log secrets.
- Validate proxy URL scheme, host, port, and credentials; prevent proxy settings from leaking between accounts.
- Keep account profile paths derived from validated internal IDs, never user-supplied paths.
- On deletion, stop the corresponding client/browser first, wait for process exit, clear only that account's profile and cache, verify removal, and only then remove the account record. Preserve other account profiles.
- Do not use stealth/fingerprint spoofing or anti-detection bypasses. Limit environment settings to ordinary compatibility preferences such as locale and timezone, where supported.
- Clearly disclose that whatsapp-web.js is unofficial and WhatsApp may restrict unofficial automation.

## Acceptance gates

No production dependency or migration until all of these pass:

- A dedicated test account can log in, restart, and restore its own session.
- Two test accounts remain isolated; clearing one leaves the other authenticated.
- Proxy changes affect only the selected test account.
- Disconnect/reconnect and app restart do not create orphan browser processes.
- Memory and CPU are measured at 1, 3, and 20 accounts on a documented Windows test machine.
- Automated tests cover account ID validation, session path isolation, cleanup failure, and IPC sender validation.
- The Windows build, security checks, and installer scan pass.

## References

- https://github.com/wwebjs/whatsapp-web.js
- https://docs.wwebjs.dev/LocalAuth.html
- https://docs.wwebjs.dev/Client.html
- https://wwebjs.dev/guide/creating-your-bot/authentication.html
- https://www.apache.org/licenses/LICENSE-2.0


## Initial POC CI result (2026-12-03)

- The isolated harness installs successfully and passes `node --check index.js`.
- The POC dependency audit fails: npm reports 16 vulnerabilities in the resolved dependency tree (5 moderate, 11 high). Reported affected transitive packages include `basic-ftp`, `extract-zip`, `glob`, `minimatch`, and `zod`, reached through Puppeteer and whatsapp-web.js.
- The production Electron Windows workflow at the same branch head completed successfully, including its existing dependency audit, security unit tests, Windows installer build, SHA256 verification, and Microsoft Defender scan.
- No real QR login, two-account isolation, proxy isolation, or 20-account performance test has been performed yet.
- Decision: do not integrate the current whatsapp-web.js/Puppeteer dependency tree into production. Do not silence the audit or apply an unreviewed forced downgrade/override. First identify compatible patched transitive versions or a safer maintained upstream version, then rerun the full audit and compatibility tests. If the dependency tree cannot be brought to an acceptable security state, reject this integration and retain Electron's existing session architecture.

## Per-account proxy implementation (2026-12-04)

The production Electron session architecture remains in place. Each account already receives its own persistent partition via `session.fromPartition('persist:wa-<accountId>')`; proxy configuration is therefore applied to that account's Session only.

- Account settings now accept an optional HTTP or SOCKS5 proxy URL.
- The main process validates and normalizes the URL; renderer input is never passed directly as Chromium proxy rules.
- Proxy rules are applied with `ses.setProxy()` before the account's WhatsApp page is loaded.
- When a proxy is changed for an already-open account, the app applies the new rules, closes existing session connections, and reloads only that account's open view/window.
- Leaving the field blank selects the operating-system proxy mode.
- Proxy usernames/passwords, PAC scripts, proxy auto-discovery, and stealth/fingerprint spoofing are not supported in this first implementation. Credentials are deliberately rejected rather than stored in plaintext.
- A successful configuration check means the Electron Session accepted the proxy rules; it does not prove that the proxy server is reachable or that WhatsApp is accessible through it.

Electron API reference: https://www.electronjs.org/docs/latest/api/structures/proxy-config and https://www.electronjs.org/docs/latest/api/session#setproxyconfig


## POC retirement (2026-12-23)

The isolated whatsapp-web.js proof-of-concept source and its dedicated CI workflow were removed from the active repository. The recorded dependency audit had reported multiple moderate/high vulnerabilities, and the POC had not passed real login, multi-account isolation, proxy isolation, or capacity acceptance gates. It was not part of the production Electron build. Keep this decision record for traceability; do not restore the POC or add whatsapp-web.js to production without a fresh security and architecture review.
