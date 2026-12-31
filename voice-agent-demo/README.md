## Current browser voice recognition

The live browser demo uses the following Sarvam stack through the existing Worker.

- `saaras:v4` receives 16 kHz mono PCM over `/stt-live` after local speech detection. A socket lasts one user turn. The browser combines final segments after its own pause threshold and waits for the session to drain. A failed stream falls back to the captured WAV via the existing recognition route.
- The chat model interprets free-form spoken or typed turns. The Worker sends the latest message, recent turns (up to eight), demo ticket and clinic context to Sarvam or its Gemini fallback. Use fictional data only. One model call per turn can increase latency and cost. The browser validates proposed field changes and requires a separate confirmation. A configured webhook also requires an explicit button click. An invalid response leaves the ticket unchanged for review. This is a preview without a live calendar or clinical triage.
- `bulbul:v4-flash` voices replies using a persona selected by language. The sample sends Aditi’s lines to Sarvam and uses browser speech for the patient and as a fallback. The microphone stays off.

Keep `SARVAM_API_KEY` in Worker secrets. The proxy selects the actual chat and realtime models using `SARVAM_MODEL` and `REALTIME_STT_MODEL`. Deploy the updated Worker for the explicit streaming codemix option and configurable WAV fallbacks. See [Worker setup in Marathi](worker/SETUP-MR.md). A retry can incur additional charges. Run `node ../_tools/voice-stack.test.mjs` here to check the client without network access. The older streaming notes below refer to the legacy demo.

# ShrikantAI Innovation website

Static site: HTML5, CSS3 and vanilla JavaScript. No build step, no dependencies, no external requests. Works on GitHub Pages.

## Deploy
1. In the `shrikantaitech.github.io` repository, back up the current files (for example, create a branch `old-site`).
2. Copy every file and folder from this project into the repository root, replacing existing files with the same names.
3. Commit and push to the default branch.
4. In Settings > Pages, confirm the source is the default branch, root folder. The site updates within a few minutes.

## Files to replace
`index.html`, `services.html`, `products.html`, `about.html`, `contact.html`, `privacy.html`, `favicon.svg`, `robots.txt`, `sitemap.xml`, `README.md`, and the whole `assets/` folder.
Delete old files that are no longer linked after checking they hold nothing you still need.

## Edit before publishing
- DentalDesk is labelled "Recall Radar MVP live" on the home page and `products.html`. The full suite is described as still in development. Change the wording if that changes.
- Add social links to the footer only when you have real URLs.
- Add an Open Graph image (`og:image`) when you have a brand image.

## Testing checklist
- [ ] Every nav and footer link opens the right page or section
- [ ] Mobile menu opens, closes (button, link tap, Escape)
- [ ] Form: empty submit shows errors; valid submit opens WhatsApp with the message
- [ ] No horizontal scroll at 360, 390, 768, 1024, 1440 and 1920 px
- [ ] No console errors
- [ ] Keyboard focus visible on every control
- [ ] "Reduce motion" setting disables animation

## DentalDesk Recall Radar (MVP)
Lives in `dentaldesk/` (`index.html`, `app.css`, `app.js`). Vanilla JS, no backend. Patient data is stored only in the visitor's browser (`localStorage`, key `sai_dd_recall_v1`) with CSV export and JSON backup/restore. WhatsApp reminders use `wa.me` links, nothing is sent from the site.
- [ ] Add patient with empty fields shows errors
- [ ] Sample patients load; overdue list is sorted by priority
- [ ] WhatsApp opens with the message in English, Marathi and Hindi
- [ ] Backup downloads and restores

## Personalised voice demo + missed-revenue calculator
`voice-agent-demo/` now supports personal links, e.g.
`/voice-agent-demo/?c=Sunrise+Dental&cd=सनराइज+डेंटल&d=Dr.+Patil&city=Baner,+Pune&l=mr`
- `c` clinic name (English), `cd` clinic name in Devanagari (used for Hindi/Marathi voice), `d` doctor, `city` area, `l` default language (`en`/`hi`/`mr`).
- Values are shown with `textContent` only, nothing is stored or sent. Personalised URLs set `noindex` on load.
- `voice-agent-demo/make-link.html` (noindex, not linked, not in sitemap) builds the link and a WhatsApp message in English, Marathi or Hindi.
- `calc.js` is the missed-revenue calculator on the demo page. Defaults are placeholders the visitor edits; it is labelled as an estimate.

### Live voice mode
`Talk to Aditi live` uses the browser's SpeechRecognition (Chrome/Edge). The call summary is filled from what the visitor actually said, with a WhatsApp button to send it to us. In Chrome the audio is transcribed by Google, so `privacy.html` has a "Live voice mode" section; keep it if you keep the feature. Unsupported browsers (e.g. Firefox) get the button disabled and the scripted play button still works.

### Production setup (zero keys in the browser)
`demo.js` has no API keys. Every Sarvam call (STT, TTS, chat) goes through `worker/worker.js`; chat falls back to Gemini inside the Worker. Over budget, the Worker returns 402 and the page switches to free browser voice.

**Deploy (once)**
1. **Rotate both old keys first** (Sarvam and Gemini): they were public in the old `demo.js` and in git history. Do not reuse them.
2. `cd worker && npx wrangler login`
3. `npx wrangler secret put SARVAM_API_KEY`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN` (bot from @BotFather; do not add a card anywhere)
4. Edit `CLIENTS` in `wrangler.toml`: one entry per clinic (`origins`, `capPaise`, `chat` = Telegram chat id of the clinic owner).
5. `npx wrangler deploy`, copy the URL into `WORKER_URL` in `demo.js`, push.
6. Clinic link: `/voice-agent-demo/?k=<clientId>&c=...`

**Cost controls** (all in `wrangler.toml`)
- `capPaise`: monthly AI budget per clinic (22200 = Rs 222 ~ 100 calls). `GLOBAL_DAILY_PAISE`: daily cap for everything. `KILL="1"` + redeploy stops all AI.
- Costs are estimates (`COST_TTS_PER_CHAR`, `COST_STT_PER_SEC`, `COST_LLM_PER_REQ` vars); compare with the Sarvam dashboard after the first week and tune.
- Needs Durable Objects (SQLite), available on the Workers Free plan. Workers Free returns errors, not bills, past its limits. Keep Sarvam prepaid and Gemini billing off.

**No false claims**
- Aditi only says the team will confirm; she never says "booked" or "alerted".
- At the end of a call the page POSTs the lead to `/lead`; the Worker sends it to the clinic's Telegram (and optional webhook). The summary says "Sent to the clinic" only if delivery succeeded, otherwise "NOT delivered, call the caller back". Without a configured `chat`, it says "Demo mode: nothing was sent".
- Real WhatsApp confirmations/reminders are not implemented. Do not promise them to clinics until they are.

**Tests:** `cd worker && node test.mjs` (14 checks: origin, caps, kill-switch, lead delivery, duplicates, Gemini fallback).

### Real phone calls (not just the browser demo)
`telephony/` adds an actual Voice AI calling product on top of the same Aditi brain: Asterisk (self-hosted, open source) + a Node.js bridge, talking to Sarvam/Gemini directly, over any wholesale SIP trunk you buy. No Vapi/Bland/Retell/Exotel/Twilio "Voice AI platform" involved — see `telephony/ARCHITECTURE_AND_ROADMAP.md` for why a carrier underneath is unavoidable and what stays 100% yours, and `telephony/README.md` for setup. `cd telephony/bridge && npm test` runs the pure-logic test suite (flow engine, AudioSocket protocol, budget guard — 40+ checks) with no carrier or Asterisk needed.

**Privacy:** the Worker does not log conversation text. Lead details (name, phone, reason) are sent to the clinic via Telegram: add that to `privacy.html` and keep a consent line at the start of each call. Do not send real patient data to Gemini's free tier.

### Real-time mode
- **Streaming STT:** the page opens a WebSocket to the Worker (`/stt-live`), which connects to Sarvam realtime STT (`saaras:v4`, `stream_type=fast`, 700 ms end-of-turn silence). Audio goes as 16 kHz PCM only while Aditi is listening, partial text shows live, and the final transcript triggers the reply immediately. The key stays in the Worker. Metered like every other call and closed at the cap or after 3 minutes.
- **Pipelined voice:** each reply is split into up to 3 sentences, all sent to TTS in parallel, and the first plays while the rest are still generating.
- **Fallbacks:** if the stream fails or the account has no realtime access, the page drops to the old record-then-transcribe path, then to browser recognition. Add `?debug=1` to see STT/LLM/TTS timings.
- **Not yet:** barge-in (mic is muted while Aditi speaks), streaming LLM tokens, Sarvam streaming TTS WebSocket. Those are the next latency steps.
- Uses `ScriptProcessorNode` (deprecated but supported everywhere); can move to an AudioWorklet later.
- Check Cloudflare's current Workers Free WebSocket limits and your Sarvam rate limits before onboarding several clinics.

## Private browser visits

The public demo cannot write patient records. To offer an actual appointment, an owner unlocks DentalDesk and selects Browser bookings. Enter the dentist, IST date, start, end, visit duration and the Render service's DESK_TOKEN in that owner-only dialog. Never send the token to a patient. Share only the generated private link with the intended recipient. Possession of the link authorizes one visit, including changes to its time on the offered day and cancellation. Closing the tab, locking the workspace, losing the relay or reaching 30 minutes ends the invitation. DentalDesk auto-locks after five idle minutes. Keep the clinic device online. If save acknowledgement is lost, check the calendar before retrying.

The visit page has no analytics. It strips the access fragment before connecting, sends typed identity fields only when the patient confirms a booking and offers optional voice assistance through the existing metered browser Worker. Use synthetic data for initial acceptance testing. The /office and /visit relay sockets require DESK_ORIGIN and DESK_TOKEN. The Exotel /ready endpoint is separate. Do not run multiple relay instances without shared coordination.

## Unattended demo calendar

The public page uses the existing Render bridge at /demo-calendar and a random per-browser booking key. The DentalDesk demo links to this same calendar. No owner session, patient identity, invitation or Exotel account is needed. This fictional resource has 30-minute visits from 10:00 to 20:00 IST over the next 30 days. Keep it separate from clinic records. A public demo visitor can reserve only one future time per key. Clearing storage loses that key. Other devices cannot manage its booking. Audio and model providers still process conversation as described in the privacy notice.

The server uses Node 24 and SQLite on its local filesystem by default. On a free Render instance this is temporary, including possible data loss after sleep or restart. Do not use this database for patient care. Confirmation follows a successful write. A revision protects against stale changes and a unique slot prevents duplicate bookings. Access controls and rate limits are designed for a demo, not verified patient identity.

### Optional dedicated PostgreSQL database

1. Apply telephony/bridge/calendar-postgres.sql to an empty, dedicated PostgreSQL database as its owner. Give a restricted application role USAGE on schema aditi_demo and SELECT, INSERT, UPDATE and DELETE on aditi_demo.visits.
2. Configure DEMO_DATABASE_URL as a server secret with verified TLS for network connections. Restart the bridge. The SQLite demo state is not migrated. Never put the URL in GitHub Pages or browser code.
3. In telephony/bridge run npm ci and npm test. Setting TEST_CALENDAR_URL to an isolated disposable database with the schema installed also exercises concurrent writes and rollback against PostgreSQL. Never use an existing calendar database for this test.
