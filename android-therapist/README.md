# CareDesk Therapist (Android)

Kotlin + Jetpack Compose, minSdk 26. Signs in with the therapist's email and password (the same account as the web app) and talks only to the therapist site (`/auth/*`, `/api/*`). The hub key never leaves Cloudflare.

- Three tabs: weekly sessions, waiting room, finished today.
- Full-screen session timer with a persistent lock-screen countdown notification (foreground service) and an end-of-session alarm.
- The whole app refreshes once a minute while open; the last data is cached for a bad connection.

Build: `gradle assembleRelease` (CI: `.github/workflows/android-therapist.yml`, tag `therapist-vX.Y.Z` produces `caredesk-therapist-vX.Y.Z.apk`).
Optional repo variable `THERAPIST_URL` overrides the site address (default `https://caredesk-therapist.pages.dev`).

Not included yet: push notifications while the app is closed (needs a hub change to send per-therapist pushes).
