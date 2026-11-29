# Aditi phone requests in DentalDesk

Flow: patient talks to Aditi -> Aditi's Worker posts the lead to this clinic's DentalDesk Worker (`/dd/<API_KEY>/inbox`) -> the Dashboard shows "Aditi phone requests" -> receptionist taps **Create appointment** (or WhatsApp / Call / Done).
Nothing is booked automatically. Slot conflicts are reported, never overwritten. Urgent requests show first in red.

## Setup (per clinic)
1. DentalDesk Worker: `wrangler deploy` (this folder's `worker.js` now has the inbox routes; `API_KEY` secret must be 16+ characters).
2. Aditi Worker: `wrangler secret put DD_HOOK_<CLINIC>` with value `https://dentaldesk-auto.<sub>.workers.dev/dd/<API_KEY>/inbox`, then in `CLIENTS` set `"webhookEnv":"DD_HOOK_<CLINIC>"` for that clinic (Telegram `chat` is optional, use it for urgent alerts to the owner).
3. In DentalDesk, Dashboard -> "Aditi phone requests: not connected" -> enter the Worker URL and the same `API_KEY`. Do this on the reception computer.

## Privacy
Name, phone and reason wait in the Worker's KV until the receptionist taps Create or Done, and are purged after 14 days. Add this to `privacy.html`.
The Worker URL and key are stored in that browser's localStorage (`sai_dd_aditi_v1`). Anyone with the key can read the inbox, so share it only with clinic staff.

## Limits
- Create appointment books the first dentist in Settings. If that slot is taken she is told and books manually.
- The inbox polls every 60 s while the Dashboard is open. If nobody opens DentalDesk, leads wait there (use the Telegram alert for urgent ones).
- Free KV allows 1,000 writes a day: one per lead and one per Done/Create.
