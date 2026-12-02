# CareDesk call-centre API
Enable in **Settings → Doctors & booking queue → Call-centre API**, create a key (shown once), tick the scopes (read / add / edit).
Send the key as `Authorization: Bearer cdk_…` (or `X-API-Key`). Default address `http://127.0.0.1:3850`; tick "Allow from the network" to listen on the LAN. For the internet use a tunnel (Cloudflare Tunnel / Tailscale), not an open port.

| Method | Path | Scope |
|---|---|---|
| GET | `/api/doctors` | read |
| GET | `/api/appointments?date=YYYY-MM-DD` or `?from=&to=` (max 62 days) `[&doctorId=]` | read |
| POST | `/api/appointments` | add |
| PATCH | `/api/appointments/:id` | edit — fields, `status`, or `{beforeId: <id>|null}` = drag & drop (put this one right before that one, null = last; returns the new `order`) |

POST body: `{"doctorId":1,"patientName":"…","phone":"0770…","age":30,"address":"…","date":"2026-12-01","agent":"Sara"}`
Required: `patientName`, `date`. Missing `doctorId` / `age` / `address` / `phone` is allowed: the booking is saved and flagged (`missing` in the reply) and the secretary sees a warning icon; without a doctor it appears under the "No doctor" tab. `agent` (or the key name) is stored and shown under the patient's name.
Replies: `{"ok":true,"data":…}` or `{"ok":false,"error":"…"}` (400 bad input, 401 bad key, 403 missing scope, 404 unknown id, 429 after 10 wrong keys).


### Concurrency
- `POST` accepts an optional `clientId` (6-40 chars `[A-Za-z0-9_-]`). Sending the same one twice returns the same booking (`duplicate:true`) — safe retries / double taps.
- Requests from the hub/agents run one after another in arrival order; queue numbers are assigned inside one transaction, so simultaneous bookings (agents + the clinic desk) never collide.
- Re-ordering keeps the same set of queue numbers and only hands them out again in the new order.
