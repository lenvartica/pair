# 𝕯𝖊𝖈𝖆𝖓 𝖃𝖒𝖉 Pairing Site

A small web service that requests WhatsApp pairing codes and displays them on
the DECAN XMD page. After linking, WhatsApp sends the `SESSION_ID` to that
WhatsApp account. Keep it private; it grants access to the linked account.

## Run locally

Requires Node.js 20.6 or newer.

```sh
npm ci
npm start
```

Open `http://localhost:3000`. To use another port, set the `PORT` environment
variable.

## Deploy to Render

Create a **Web Service** from this repository and use:

| Setting | Value |
|---|---|
| Build command | `npm ci` |
| Start command | `npm start` |

Render provides the `PORT` variable; the service binds to `0.0.0.0`. The
included `Procfile` also starts the pairing web service.

## Project files

- `pair-server.js` serves the page, assets, and `/pair` endpoint.
- `lib/pairer.js`, `lib/session.js`, and `lib/sessionhealer.js` implement
  WhatsApp pairing and session-code handling.
- `public/` contains the pairing page and styles.
- `assets/` contains the page's logo, background, and font.
