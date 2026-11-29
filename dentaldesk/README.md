# ShrikantAI Recall Radar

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
- **Settings & Data Management**: Clinic profile, dentist roster, light/dark themes, message templates, CSV exports, full JSON backup & restore, 34-patient sample demo dataset reset, and confirmed clear-all-data control.

## Deploying to GitHub Pages

You can host this application directly on **GitHub Pages** with zero backend or build server:

1. Push the repository contents (`index.html`, `css/`, `js/`, `assets/`, `manifest.webmanifest`, `sw.js`) to your GitHub repository.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, select **Deploy from a branch** (`main` / `/ (root)`), or deploy the `dist/` folder produced by `npm run build`.
4. Open the published `https://<username>.github.io/<repo>/` URL. All data persists locally in each clinic browser via `localStorage` and works offline after initial load via `sw.js`.
