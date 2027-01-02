# Downburrow account, save, and shop Worker

This folder is the Cloudflare Worker and D1 backend for Downburrow. It is **not deployed**. Do not publish it until BoOnE has created the accounts and secrets below.

The GitHub Pages game stays static. Guest play works with no Worker. Apple sign-in, Google sign-in, cloud saves, and Xaman testnet checkout start working only after this Worker is deployed and `downburrow/config.js` gets the Worker URL.

Have a lawyer review the in-game Legal screen before launch. The game copy is a plain-language draft, not legal advice.

## What BoOnE needs

### 1. Cloudflare
- A Cloudflare account
- Workers enabled
- A D1 database named `downburrow`
- The D1 database id, pasted into `wrangler.toml` in place of `REPLACE_WITH_D1_DATABASE_ID`

Commands, when ready (do not run them as part of this demo task):

```bash
npx wrangler d1 create downburrow
npx wrangler d1 execute downburrow --file=./schema.sql
npx wrangler secret put SESSION_SECRET
```

### 2. Sign in with Apple
- An Apple Developer Program account
- An App ID with Sign in with Apple enabled
- A Services ID, used as `APPLE_CLIENT_ID`
- The Apple Team ID, `APPLE_TEAM_ID`
- A Sign in with Apple key: Key ID `APPLE_KEY_ID` and the `.p8` private key `APPLE_PRIVATE_KEY`
- Return URL: `https://<worker-host>/api/auth/apple/callback`
- Domain verification for the Worker host

### 3. Sign in with Google
- A Google Cloud project
- An OAuth 2.0 Web client
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- Authorized redirect URI: `https://<worker-host>/api/auth/google/callback`
- Authorized JavaScript origin: `https://xrhrabbithole.com`

### 4. Xaman (XUMM) on XRPL Testnet only
- A Xumm Developer Console account
- A Xumm application
- `XUMM_API_KEY`
- `XUMM_API_SECRET` (server-side only; never put this in the GitHub Pages site)
- A funded **XRPL Testnet** destination address, set as `XUMM_DESTINATION`
- Webhook URL, optional: `https://<worker-host>/api/xumm/webhook`

Keep `XRPL_NETWORK=testnet`. Do not point this shop at mainnet. Do not use real XRP.

Placeholder prices, in drops:

| Item | Drops | Test XRP |
| --- | --- | --- |
| Pickaxe | 1000000 | 1 |
| Drill | 1500000 | 1.5 |
| Dynamite | 2000000 | 2 |
| Extra life | 500000 | 0.5 |
| Booster Bundle | sum minus the $1 equivalent | computed |

`bundleDiscountUsd` is 1. Testnet uses placeholder `XRP_USD_RATE=2.5`. Production must fetch a live XRP/USD rate server-side and re-verify the bundle drops when the Xaman payment is created.

### 5. Game config after deploy
In `downburrow/config.js`:

```js
workerUrl: "https://<worker-host>"
```

Until that URL is set, Apple and Google buttons fail with a message, and Play as Guest still works.

## API

- `GET /api/health`
- `GET /api/auth/status`
- `GET /api/auth/apple/start?redirect=&guestId=`
- `POST /api/auth/apple/callback`
- `GET /api/auth/google/start?redirect=&guestId=`
- `GET /api/auth/google/callback`
- `GET /api/save` with `Authorization: Bearer <session>`
- `PUT /api/save`
- `POST /api/xumm/create-payload` `{ item, guestId }`
- `GET /api/xumm/check-payload?uuid=`
- `POST /api/xumm/webhook`

Items are granted only after the Worker sees a signed Xaman payload **and** confirms the validated XRPL Testnet payment amount and destination.

## Notes
- Guest progress lives in the browser. Upgrading to Apple or Google sends the guest id so the Worker can attach that save.
- Apple identity-token verification in this draft checks the audience claim. Before production, verify Apple's signature against Apple's JWKS.
- CORS allows the public site origin and local preview ports.
