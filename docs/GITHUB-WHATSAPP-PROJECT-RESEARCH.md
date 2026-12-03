# GitHub WhatsApp Project Research

Research date: 2026-12-03
Purpose: identify reusable engineering patterns for 卓子强 WhatsApp Aggregator (Windows, Electron, WhatsApp-only, max 20 accounts, independent sessions, low memory, no sleep/hibernation).

## Executive recommendation

Keep the existing Electron `WebContentsView` + per-account Session partition architecture as the production foundation. Do not replace it with Puppeteer/Baileys solely to obtain multi-account support: the current architecture already provides the right browser-container model for independent WhatsApp Web windows. Borrow focused patterns from other repositories, after adapting and testing them.

## Repositories reviewed

### 1. ishitverma26/multi-whatsapp-web-manager

URL: https://github.com/ishitverma26/multi-whatsapp-web-manager

Why relevant: Windows Electron + React + TypeScript desktop app explicitly built around multiple official WhatsApp Web sessions. Its README documents one `WebContentsView` and one `persist:whatsapp_account_<id>` partition per account, separating cookies, local storage, IndexedDB, cache, and permissions. It persists only account metadata in JSON and includes a manual checklist for two-account login, restart persistence, and removing one account without breaking another.

Useful ideas to adopt:
- Make per-account session partition naming deterministic and validate account IDs before deriving partitions or file paths.
- Keep account metadata separate from browser session data.
- Add explicit acceptance tests: account A and B login independently; restart restores both; removing A leaves B authenticated.
- Include tray management and a clear account workspace layout if compatible with our existing UI.

### 2. SheryarButt/whatsapp-web (WhatsApp Multi)

URL: https://github.com/SheryarButt/whatsapp-web

Why relevant: recent Electron multi-account shell with strong attention to notification routing, unread badges, session hardening, navigation allowlists, and tests. Its README says each account is isolated and describes per-account notification controls, click-to-activate routing, and account-level unread data.

Useful ideas to adopt:
- Associate each account WebContents ID with its account ID; route notification clicks to the correct account.
- Add notification rate limiting/deduplication and per-account notification enable/disable controls.
- Restrict each account view to approved WhatsApp domains and send external links to the system browser.
- Install both permission request and permission check handlers, with an explicit allowlist and origin validation.
- Keep unread states distinct: exact count, muted count, manually marked unread, unavailable/error. Never silently convert an unread-data parsing failure into zero.
- Add unit tests for unread calculations, muted/archived chats, invalid values, and notification routing.

Important caveat: this project reads WhatsApp's internal IndexedDB model-storage data to obtain precise unread counts. That is an undocumented/private implementation detail and may change without notice. Treat it as optional, version-sensitive enhancement with graceful fallback, not a production contract. Its README also describes Linux-first validation, so Windows-specific behavior must be independently tested.

### 3. devbyrossi/WhatsApp-Xtras

URL: https://github.com/devbyrossi/WhatsApp-Xtras

Why relevant: Electron WhatsApp Web desktop client with local quick-reply templates, per-account notifications, themes, updater, and user preferences. Its README describes slash shortcuts such as `/hi`, configurable templates, native notifications, and GitHub Releases-based updates.

Useful ideas to adopt:
- Quick replies should be local templates with shortcut, title, body, category, search, and keyboard insertion; no message needs to be sent automatically.
- Tag notifications with the source account and allow per-account mute plus global do-not-disturb.
- Keep update checks separate from install; show release notes and let the user restart when ready.
- Preserve sessions/preferences outside the install directory during updates.

Do not adopt by default: bulk messaging, scheduled outreach, deleted-message recovery, ghost mode/read-receipt manipulation, or other features that increase policy, privacy, and maintenance risk. This product should stay focused on multi-account management and legitimate user-initiated assistance.

### 4. alktrip/catrip-multichat-electron

URL: https://github.com/alktrip/catrip-multichat-electron

Why relevant: mature Electron multi-account shell with explicit notification hub, update flow, unit tests, and end-to-end account tests.

Useful ideas to adopt:
- Centralize notifications in one service with global and per-account throttling, deduplication, Do Not Disturb, preview privacy settings, and click-to-focus behavior.
- Test update integrity and failure paths, not just the happy path. Verify published artifact hashes; fail closed when an expected checksum does not match.
- Keep updater state and UI bridge separate; test update-dialog behavior and release-note formatting.
- Use unit tests for account/session state and E2E smoke tests for add/remove/restart flows.

### 5. 0xDxTz/WhatsMulti

URL: https://github.com/0xDxTz/WhatsMulti

Why relevant: Node multi-session orchestration library built over Baileys. It demonstrates robust session lifecycle patterns rather than a desktop UI.

Useful ideas to adopt conceptually (not as a browser replacement):
- Explicit per-session create/start/stop/restart/logout/delete lifecycle.
- One instance-owned registry per manager; avoid module-global session maps that can leak state across clients.
- Namespaced storage keys and validated session IDs.
- Per-session send queues/backpressure and deterministic shutdown.
- Extensive tests for session lifecycle, storage, locks, reconnect, and event routing.

Do not integrate Baileys into the production desktop browser path at this stage. It is a separate unofficial protocol client architecture, not a drop-in replacement for Electron WebContentsView sessions.

## Product decisions for our app

| Requirement | Recommendation | Priority |
|---|---|---|
| 20 independent WhatsApp accounts | Keep Electron WebContentsView + per-account persistent Session; validate the 20-account cap and profile isolation | P0 |
| Independent cookies/storage | One deterministic partition per account; tests prove clearing one never touches another | P0 |
| Account deletion | Close view, clear only its own storage, verify cleanup, then remove metadata; retain metadata on failure | P0 |
| Per-account proxy | Implement through Electron Session proxy configuration with validation and isolation tests; do not add a second browser engine just for proxying | P1 |
| Browser environment settings | Limit to compatibility preferences such as locale/timezone/UA where supported; do not implement stealth or anti-detection fingerprint spoofing | P1 |
| Quick replies | Local template library with shortcuts, categories, search, keyboard navigation, and explicit user insertion | P1 |
| Notifications | Account-tagged native notifications, click-to-activate, dedupe/throttle, per-account mute, preview privacy and DND | P1 |
| Unread badges | Prefer supported page title/notification events; if using IndexedDB internals, isolate behind a versioned adapter and report unknown state on failure | P1 |
| Auto-update | HTTPS GitHub Releases, signed artifacts where feasible, hash verification, staged download, explicit restart, preserve user data | P1 |
| UI | Keep current futuristic navy/cyan style, improve status clarity and account management based on these patterns | P1 |

## What not to copy

- Do not add Puppeteer and a second Chromium instance to production until the existing whatsapp-web.js audit blocker is resolved and measured benefits justify the extra memory and session complexity.
- Do not rely on undocumented WhatsApp IndexedDB schema as the only source of unread truth.
- Do not grant all Chromium permissions globally; validate requesting origin per account session.
- Do not silently throttle or suspend background accounts: the product requirement explicitly excludes sleep/hibernation.
- Do not include bulk messaging, stealth, deleted-message scraping, or read-receipt bypass features in the core product.

## Recommended implementation order

1. Strengthen account ID validation, per-account Session ownership, and destructive-cleanup tests.
2. Add a centralized notification hub with account routing, privacy, mute, DND, and deduplication.
3. Add local quick replies with explicit user insertion.
4. Add per-account proxy settings and connection diagnostics.
5. Implement update verification and rollback-safe installation behavior.
6. Add a versioned unread-count adapter only if the current supported notification/title signals are insufficient.
7. Run Windows tests at 1, 3, and 20 accounts; record actual memory/CPU and reliability before release.

## Scope and limitations

This is a source/README-level engineering review of the listed public repositories, not a full security audit of each project. No third-party code has been copied into the product. Licenses and dependency trees must be checked before any code reuse. Unofficial WhatsApp integrations can break when WhatsApp Web changes and may carry account/policy risks; keep the product as a local session container wherever possible.
