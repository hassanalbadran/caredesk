# CareDesk Admin monitor (Android)

Kotlin + Jetpack Compose, minSdk 26. Talks only to the CareDesk hub (Cloudflare Worker) with the owner key (`X-Admin-Key`), typed once on the phone and kept in private app storage. The key is never part of the code.

- Live board (waiting, running, done, late; therapist and device load), conflicts with a one-tap fix, call-centre bookings that need attention, quick actions (message to the centre screen, backup, ping).
- Refreshes every 30 s while open. In-app alerts for a new conflict or a patient waiting 15+ minutes.
- Needs the clinic PC (CareDesk 1.4.12+) connected to the hub; the hub needs `ADMIN_KEY` set and the updated `auth.js` deployed.

Build: `gradle assembleRelease` (CI: `.github/workflows/android-admin.yml`; raising `version.txt` and pushing publishes `caredesk-admin-vX.Y.Z.apk`). Optional repo variable `HUB_URL` overrides the hub address.

Not included yet: push notifications while the app is closed (needs Firebase setup and a hub sender).
