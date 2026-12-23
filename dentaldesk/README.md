# ShrikantAI DentalDesk

## Local access

Use a current browser with HTTPS, IndexedDB, Web Crypto and Web Locks enabled. Only one private workspace can be open per browser profile. The public demo keeps changes in memory. Close older tabs before importing pre-vault records. The first person setting up that profile can claim the unprotected data. The app cannot establish the previous owner's identity.

Select **Owner** to add or remove staff and download encrypted backups. Choose a unique passphrase of at least 14 characters for each account. Use the role button to change it. **Lock** ends the session and discards unsaved drafts. Five minutes of inactivity also locks the workspace.

- Reception can read names and phone numbers, book visits and change status.
- Dentists also have clinical records, treatment prices, follow-ups, recalls and patient exports.
- The owner also controls invoices, settings, staff and backups.

Records are encrypted with separate AES-256-GCM keys for scheduling, clinical data and owner data. PBKDF2-SHA256 with 600,000 iterations and an individual salt wraps each account secret. Usernames and roles are visible. Removing a staff account rotates the data keys. A password change rewraps an account secret. For compromised staff credentials, remove the account before issuing a replacement. Protect all earlier copies.

Keep the matching owner password safe. There is no recovery service. Restore only a trusted backup in a fresh browser profile. This restores the staff list as of that backup. Clearing browser data or storage eviction can destroy the vault. CSV files, messages and prints are outside its protection. Automatic cloud sync and the Aditi inbox are disabled.

This is local access control. Use a trusted device and origin. Anyone controlling the device, browser or site code can potentially capture an unlocked session or replace the local database. No central revocation, audit service or regulatory compliance is implied.

Run the vault tests with `node --test tests/vault.test.js` in this directory.

## Recall Radar

**Never Miss a Patient Recall.**

ShrikantAI Recall Radar is an offline-capable, browser-local dental clinic patient recall management web application built strictly with **HTML5, CSS3, and Vanilla ES6+ JavaScript**.

## Features

- **Real-Time Dashboard**: Live counts for Total Patients, Due for Recall, Overdue Patients, Upcoming Recalls, Contacted Patients, Completed Recalls, Pending Follow-ups, and Recall Conversion Rate, plus interactive Canvas charts and today's follow-up action list.
- **Patients Directory (CRUD)**: Full create, read, update, and delete workflows with auto-generated non-duplicate Patient IDs (`PAT-1001+`), treatment & recall status filters, sorting, pagination, CSV export, and slide-over patient profile drawers.
- **Intelligent Recall Engine**: Automatically computes status (`Overdue`, `Due Today`, `Due Soon`, `Upcoming`, `Contacted`, `Completed`) from next recall dates and configurable intervals (`1m`, `3m`, `6m`, `12m`, or custom days). Marking a patient contacted logs outreach without prematurely marking the recall completed.
- **Follow-up Tasks**: Task tracking across Today's, Overdue, Upcoming, and Completed buckets with priority levels, quick rescheduling, and CSV export.
- **Calendar**: Monthly, Weekly, and Daily views distinguishing Recall Due targets (`Recall Due — Not Confirmed Appt`), Follow-up Tasks, and Appointment Reminders.
- **Recall Campaigns & WhatsApp Message Generator**: Segment targeting, manual patient rosters, customizable message templates, clipboard copy, `wa.me` links, and `tel:` call links with manual status tracking.
- **Analytics**: Treatment-wise recall distribution, monthly recall trends, follow-up completion metrics, and campaign outreach performance calculated directly from stored data.
- **Settings & Data Management**: Clinic profile, dentist roster, light/dark themes, message templates, CSV exports, encrypted vault backup and restore, 34-patient sample demo dataset reset, and confirmed clear-all-data control.

## Deploying to GitHub Pages

You can host this application directly on **GitHub Pages** with zero backend or build server:

1. Push the repository contents (`index.html`, `css/`, `js/`, `assets/`, `manifest.webmanifest`, `sw.js`) to your GitHub repository.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, select **Deploy from a branch** (`main` / `/ (root)`), or deploy the `dist/` folder produced by `npm run build`.
4. Open the published `https://<username>.github.io/<repo>/` URL. Private records persist locally in IndexedDB. The service worker caches app assets for offline use.
