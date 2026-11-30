# CareDesk Link (hub)

Tiny Cloudflare Worker + Durable Object. **Every clinic PC connects OUT to it** (one WebSocket, 45-second heartbeat), so nothing has to be opened, tunnelled, installed or copied on the clinic side. The call-centre site and the Android app talk to the hub, and the hub relays to the clinic PC.

```
Clinic PC (CareDesk) ──outbound wss──►  HUB (per-centre room)  ◄── call-centre site (HUB_KEY)
                                                  ▲  ▲
                                                  │  └── Android (token from the dashboard)
                                                  └── push (FCM) to the phone
```

## One-time setup (developer only, ~5 minutes)
1. `cd hub && npx wrangler login && npx wrangler deploy` → note the address `https://caredesk-link.<you>.workers.dev`.
2. Secrets: `npx wrangler secret put LINK_SECRET` (any long random text) and `npx wrangler secret put HUB_KEY` (another one).
3. Apps Script (editor): `setSecret('LINK_SECRET', '<the same LINK_SECRET>')`, then redeploy the web app.
4. Put the hub address in `config/app.json` → `"hubUrl"` (next release of the desktop app), and in the call-centre Pages project add `HUB_URL` + `HUB_KEY` (the `BABIL_*`/`NAJAF_*` variables are no longer needed).
5. Dashboard → each clinic account → **المركز** = `babil` or `najaf`.
6. Optional phone push: `npx wrangler secret put FCM_SA` (Firebase service-account JSON).

Clinics do **nothing** except tick *الربط السحابي* in Settings (the PC is already signed in to its CareDesk account).

## Behaviour
- Reads (doctors, appointments) are live; if the PC is off → `503 offline`.
- **Bookings made while the PC is off are queued (24 h, 200 max) and delivered when it reconnects**; the call-centre agent sees "saved, will arrive automatically".
- A device counts as live while its heartbeat is < 2 min old. If nobody is connected 3 min after the last one left, the owner's phone gets an "offline" push.
- Commands from the phone: `ping`, `stats`, `notify {title,body}`, `backup`.
- Free-plan fit: heartbeats cost ~96 billed requests/day per centre (WebSocket messages count 20:1), limit is 100 000/day.

## Routes
`GET /health` · `GET /v1/centers` · `GET /v1/c/:centre/status` · `GET /v1/c/:centre/events?since=` · `POST /v1/c/:centre/cmd {cmd,args}` · `ANY /v1/c/:centre/api/*` (same as the local HTTP API) · `POST /v1/push/register {token}` · `GET /ws?t=<device token>`
Auth: `X-Hub-Key` (call-centre: API routes only) · `Bearer` token minted by the dashboard: `dev` (desktop), `own` (clinic owner's phone: its centre only), `adm` (developer: all centres).

Tests: `npm test` (room logic + the real desktop client over fake sockets + tokens). The Worker/DO wrapper itself (`src/index.js`) is only syntax-checked locally — first deploy is its first real run.
