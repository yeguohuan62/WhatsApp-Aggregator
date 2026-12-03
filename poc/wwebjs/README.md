# Isolated whatsapp-web.js proof of concept

This harness is intentionally separate from the production Electron application.

## Safety rules

- Use a dedicated test WhatsApp account only.
- Never copy, mount, or reuse a production Electron account profile or Cookie store.
- The profile is stored only in `poc/wwebjs/.data/session-poc-account-01`.
- Do not run this harness simultaneously with the same account in the production app.
- The upstream library is unofficial and WhatsApp may restrict accounts using unofficial automation.
- Incoming message content and contact information are deliberately not logged.

## Run on a test machine

Requires Node.js 18+ and a local Chrome/Chromium-compatible runtime supported by the pinned whatsapp-web.js/Puppeteer dependency.

```sh
cd poc/wwebjs
npm install
npm run check
npm audit --audit-level=moderate
npm start
```

Scan the displayed QR with a dedicated test account. Restart the harness to check LocalAuth persistence. Stop with Ctrl+C; the isolated profile is retained.

## Optional per-client proxy

Set `POC_PROXY_URL` before launch. Supported schemes: HTTP, HTTPS, SOCKS5, SOCKS5H. Credentials, if present, are read from the environment and are never printed. Do not commit real proxy URLs or credentials.

Example (placeholder only):

```sh
POC_PROXY_URL='socks5://127.0.0.1:1080' npm start
```

## Scope

This first harness validates one isolated client, QR login, LocalAuth restart persistence, basic lifecycle events, and proxy launch configuration. It does not prove 20-client capacity, guarantee WhatsApp policy compliance, or modify production account data. A separate controlled test is required before considering any production integration.
