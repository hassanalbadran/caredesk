# CareDesk Call Center (Cloudflare Pages)

Static dashboard (`public/`) + two small Pages Functions (`functions/`). Not part of the desktop installer.

**Why a proxy:** the clinic API keys must never reach the browser. The dashboard talks only to its own site; the Functions check the agent's sign-in and call the clinics' CareDesk API with the keys kept as Cloudflare secrets. The agent name stored on every booking comes from the signed session, not from the browser.

## Deploy
1. **Expose each clinic's API** (CareDesk → Settings → Doctors → Call-centre API: enable, create a key with scopes read + add + edit). The API is plain HTTP on the clinic PC; publish it with a tunnel, e.g. `cloudflared tunnel --url http://localhost:3850` (named tunnel → `https://babil-api.example.com`). Do not open the port on the router.
2. `npm i -g wrangler`, then in this folder: `wrangler kv namespace create USERS` → put the id in `wrangler.toml`.
3. Create the Pages project (`wrangler pages deploy public --project-name caredesk-callcenter`, or connect the repo with root `callcenter`, output `public`). Bind the KV namespace as `USERS`.
4. Secrets (Settings → Variables and Secrets):
   - `SESSION_SECRET` = long random string
   - `CENTERS` = `[{"id":"babil","name":"مركز بابل","url":"https://babil-api.example.com","key":"cdk_…"},{"id":"najaf","name":"مركز النجف","url":"https://najaf-api.example.com","key":"cdk_…"}]`
5. Add agents: `node scripts/add-user.mjs "Sara Ali" sara@call.co` → prints a temporary password + the `wrangler kv key put` command. Only `@call.co` addresses are accepted; the agent must choose a new password at first sign-in. The session is kept in the browser for 30 days.

`public/config.js` only holds the title and polling interval (default 30 s).

## Behaviour
- Tabs per center; calendar with a count badge per day; click a day → that day's bookings grouped by doctor.
- «إضافة حجز»: **Doctor appointment** (name, phone, doctor, day, time; days off and hours come from the doctor's profile, e.g. a doctor who starts at 4 PM never shows 8 AM) or **Therapy session** (name + phone required; age/address optional) which reaches the secretary as a "therapy session request" under the "No doctor" tab.
- A web worker polls every center in the background; new bookings flash, toast, and badge the other center's tab.
- Tests: `npm test` (functions) and `node test/ui.mjs` (browser, needs Playwright).
