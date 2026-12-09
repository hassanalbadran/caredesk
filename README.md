<div align="center">
  <img src="build/icon.png" alt="CareDesk icon" width="96" height="96">
  <h1>CareDesk</h1>
  <p><strong>Clinic scheduling, patient records, session tracking, and reminders.</strong></p>
  <p>Offline-first Windows desktop app with Arabic and English interfaces.</p>
  <p>
    <a href="https://github.com/hassanalbadran/caredesk/releases/latest"><strong>Download the latest release</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/hassanalbadran/caredesk/releases">All releases</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/hassanalbadran/caredesk/issues">Report an issue</a>
  </p>
</div>

---

## Overview

CareDesk helps clinics coordinate appointments, treatment sessions, patient follow-up, and daily operations. Core records are stored locally so the desktop app can be used without a continuous internet connection.

## Features

- Monthly calendar with session types, device schedules, timers, and drag-and-drop rescheduling.
- Patient profiles, appointment history, priorities, maintenance reminders, and barcode support.
- Scheduling tools for patient classes, working hours, devices, therapists, and doctors.
- Doctor appointment queues, attendance tracking, and waiting/consultation timers.
- Receipt designer, printing, WhatsApp reminders, import/export, and manager reports.
- Arabic and English interface, with right-to-left layout support.
- Optional phone link and CareDesk Link services.

## Install on Windows

1. Open the **[latest releases page](https://github.com/hassanalbadran/caredesk/releases/latest)**.
2. Download the CareDesk Setup installer (`.exe`) from the release assets.
3. Run the installer and follow the setup prompts.
4. Start CareDesk from the Start menu.

CareDesk stores its working data in the user profile, separate from the installed program files. Keep regular backups from **Settings → Account & backup**.

## Updates

The desktop app can check for updates and download them in the background. Review the release notes and keep a backup before installing a major update. Releases are published on the **[GitHub releases page](https://github.com/hassanalbadran/caredesk/releases)**.

## Device synchronization

CareDesk Link uses a clinic centre configured for the signed-in account. In **Settings → Doctors → Cloud link**, designate one trusted computer as **Primary** and configure additional computers as **Receiver**. The receiver role downloads central records and does not upload its pre-existing local records during initial synchronization.

Synchronization coverage and migration behavior can depend on the installed app and Hub versions. Before enabling it for real clinic data:

- Back up every computer’s database.
- Test first with a dedicated test centre and non-sensitive sample records.
- Keep one Primary device; avoid editing the same record concurrently on multiple devices.
- Verify patient and booking counts after the initial sync.

The current sync implementation covers patients and bookings. Doctor queue appointments, staff accounts, audit history, and other local data are not included in this data sync.

## Build from source

Requirements: Node.js, npm, and a Windows environment for building the Windows installer.

```powershell
npm ci
npm start
npm test
npm run test:ui
npm run dist
```

`npm run dist` generates the Windows installer under `dist/`. The installer build also expects `tools/HopToDeskPortable.exe` because the optional remote-support tool is packaged with the app.

## Optional support dashboard

`gas/Code.gs` and `gas/Index.html` provide the optional Google Apps Script dashboard. Configure the required script properties and deploy it as a web app before enabling account/support functions. Never commit private signing keys, passwords, or deployment secrets.

## Project components

- `src/main/`: Electron main process and IPC handlers.
- `src/core/`: SQLite data model, scheduling, sync, and application logic.
- `src/renderer/`: desktop user interface.
- `android/`: Android companion application.
- `hub/`: Cloudflare Worker and Durable Object for CareDesk Link.
- `tests/`: unit and browser-based UI tests.

## Credits and license

CareDesk is distributed under the MIT License. Third-party components and licenses are listed in **Settings → About** and in the project manifests.

---

[Latest release](https://github.com/hassanalbadran/caredesk/releases/latest) · [All releases](https://github.com/hassanalbadran/caredesk/releases) · [Issues](https://github.com/hassanalbadran/caredesk/issues)
