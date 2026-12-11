<div align="center">

<img src="build/icon.png" alt="" width="88" height="88">

# CareDesk

**Booking and queue management for clinics that can't afford downtime.**<br>
Free, open source, works offline. Arabic and English, right-to-left throughout.

[![Latest release](https://img.shields.io/github/v/release/hassanalbadran/caredesk?display_name=tag&sort=semver&label=Windows&color=5b6ee1)](https://github.com/hassanalbadran/caredesk/releases/latest)
[![Android](https://img.shields.io/github/v/release/hassanalbadran/caredesk?filter=android-v*&label=Android&color=3ddc84)](https://github.com/hassanalbadran/caredesk/releases?q=android-v)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

[Download](https://github.com/hassanalbadran/caredesk/releases/latest) ·
[Changelog](docs/CHANGELOG.md) ·
[Report an issue](https://github.com/hassanalbadran/caredesk/issues)

</div>

---

## What it is

CareDesk runs the front desk of a small clinic: who is booked, who is waiting, which doctor is in, and which patient is due back. It was built for clinics in Iraq where the internet drops several times a day, so every computer keeps its own complete copy of the data and carries on without a connection. When the connection returns, the computers reconcile with each other.

It is made of four parts that work together but don't depend on each other:

| Part | What it does | Stack |
|---|---|---|
| **Desktop app** (`src/`) | The day-to-day tool at the reception desk and in the doctor's room | Electron, SQLite (`node:sqlite`), plain JavaScript |
| **CareDesk Link** (`hub/`) | Relays data between the clinic's computers, the call centre and the phones | Cloudflare Worker + Durable Objects |
| **Call centre** (`callcenter/`) | A web page where phone agents book appointments into any clinic's queue | Cloudflare Pages + Functions |
| **Admin app** (`android/`) | Lets the owner watch queues, alerts and reports from a phone | Kotlin, Jetpack Compose |

```mermaid
flowchart LR
    subgraph Clinic
        A[Reception PC] <--> B[Doctor PC]
    end
    A <--> H{{CareDesk Link<br/>Cloudflare}}
    B <--> H
    C[Call centre<br/>web] --> H
    H --> P[Admin app<br/>Android]
```

## What you get

**At the reception desk**
- A monthly calendar with sessions, devices, therapists and timers. Drag a booking to move it.
- Patient files with visit history, priorities, follow-up reminders and barcode scanning.
- Doctor queues with working hours, waiting timers and a "by turn" option for doctors who don't keep fixed hours.
- Receipts you design yourself, printing, WhatsApp reminders, import and export.

**Across several computers**
- Every table is replicated between the clinic's computers, so the reception PC and the doctor's PC always show the same queue. Two people can book at the same time without clashing numbers.
- If the call centre books while the clinic is offline, the patient gets a provisional queue number immediately. It is confirmed, in order, when the clinic reconnects.

**Away from the desk**
- Call-centre agents sign in with their own account and see only what they need.
- The Android app shows live queue status, alerts and recent events for each centre, and updates itself from GitHub Releases.

**When something breaks**
- A watchdog restarts the window if it stops responding, and writes what happened to a local health log.
- *CareDesk Doctor* (`doctor/`) is a stand-alone repair tool. It backs up the database first, then checks files, caches and the event log. It does not need the app itself to be healthy.

## Install

### Windows

1. Download `CareDesk Setup x.y.z.exe` from the [latest release](https://github.com/hassanalbadran/caredesk/releases/latest).
2. Run it. Windows may show a SmartScreen notice because the installer is not code-signed; choose *More info → Run anyway*.
3. Open CareDesk from the Start menu.

Data lives in `%APPDATA%\CareDesk`, separate from the program files. Take a backup from **Settings → Account & backup** before any major update.

### Android

Download `CareDesk-Admin-x.y.z.apk` from a release tagged `android-v…` and open it. Android will ask you to allow installs from your browser the first time. After that the app checks for new versions when it starts, and you can update from **Settings → Updates**.

## Running several computers together

Every computer in a clinic ends up with the same complete data. The setup is done once:

1. Install CareDesk on each computer, sign in with the clinic's account, and turn on **Cloud link** in Settings.
2. On the computer that holds the most complete data, open **Settings → Sync all computers** and make it the source.
3. On every other computer, choose **Join**. This *replaces* that computer's data with the clinic's copy, so back it up first.

After that, edits flow both ways. If the same record is edited on two computers at once, the most recent edit wins, so keep the computers' clocks correct. Only one computer may be the source. The full explanation is in [docs/REPLICATION-ar.md](docs/REPLICATION-ar.md) (Arabic).

## Self-hosting the cloud side

The hub and the call centre run on Cloudflare's free tier. You deploy them once; the clinic does not manage them afterwards.

```bash
cd hub && npm ci && npx wrangler deploy
npx wrangler secret put ADMIN_KEY      # you type the secret; it is never stored in the repo
```

The call centre deploys from the `callcenter/` folder through Cloudflare Pages. Step-by-step instructions, with the environment variables each project needs, are in [docs/CLOUDFLARE-ONLY-ar.md](docs/CLOUDFLARE-ONLY-ar.md) (Arabic) and in the READMEs inside [`hub/`](hub/README.md) and [`callcenter/`](callcenter/README.md).

## Build from source

You need Node.js 24 and npm. Building the installer needs Windows.

```bash
npm ci
npm start          # run the desktop app
npm test           # logic tests, no UI
npm run test:ui    # browser tests against the real renderer
npm run dist       # Windows installer into dist/
```

The hub and the call centre have their own `npm test`. The Android app builds with Gradle (`android/`); its CI workflow is `.github/workflows/android.yml`.

### Releases

- Push a tag `vX.Y.Z` to build and publish the Windows installer (`.github/workflows/release.yml`).
- Push a tag `android-vX.Y.Z` to build and publish the APK (`.github/workflows/android.yml`). Tags with `beta`, `rc` or `dev` are marked as pre-releases.
- GitHub releases here are immutable. Once a tag has been published it can never be reused, so always bump the version for the next release.

## Repository layout

```
src/main/        Electron main process, IPC, link to the hub, watchdog
src/core/        Database, scheduling, replication, import — no UI code
src/renderer/    The desktop interface
hub/             CareDesk Link (Cloudflare Worker)
callcenter/      Call-centre web app (Cloudflare Pages)
android/         Admin app
gas/             Optional Google Apps Script back end for accounts and licences
doctor/          CareDesk Doctor repair tool
clinicpull/      Read-only tool that exports patients from a clinic's existing SQL Server or FTP system to CSV
tools/           Export tools and bundled utilities
scripts/         Build-time generators
tests/           Unit and UI tests
docs/            Changelog and guides
```

## Documentation

| | |
|---|---|
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | What changed in each version |
| [docs/call-center-api.md](docs/call-center-api.md) | Local HTTP API for booking from other software |
| [docs/REPLICATION-ar.md](docs/REPLICATION-ar.md) | How computers stay in sync (Arabic) |
| [docs/CLOUDFLARE-ONLY-ar.md](docs/CLOUDFLARE-ONLY-ar.md) | Deploying the hub and call centre (Arabic) |
| [docs/plane-setup-ar.md](docs/plane-setup-ar.md) | Connecting a Plane project for tasks (Arabic) |

## Credits and licence

Created by Elaph Adnan and Hasn. Released under the [MIT License](LICENSE). Fonts are bundled from Fontsource (Cairo, Inter, Playfair Display, Zain) under their own open licences.
