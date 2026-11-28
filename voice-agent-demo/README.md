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

### AI replies: Sarvam AI first, Google Gemini as fallback
Live mode and the typed "Ask Aditi" box can use real LLMs instead of fixed replies. The browser never sees an API key: `demo.js` calls a small Cloudflare Worker (`worker/worker.js`) that holds the keys as secrets.

Order per reply: **Sarvam AI** (`sarvam-105b-conversations`, Sarvam's voice-agent model, reasoning off for low latency) then, if it errors, times out (6 s) or returns unusable output, **Google Gemini** (`gemini-3.5-flash-lite`). If both fail, or `LLM_URL` is empty, the original prepared replies in `demo.js` are used, so the demo never breaks.

What stays deterministic: the opening greeting, the scripted play button, and urgent wording (severe pain, swelling, bleeding, "emergency" and similar). Those always get the fixed handover reply and "call 112", never a model's improvisation. The model returns JSON (`reply`, `reason`, `name`, `slot`, `safety`, `done`), so the call summary is built from what it extracted. Each caption in the transcript shows which brain answered (Sarvam AI, Google Gemini, prepared reply, safety rule).

**Deploy the Worker (once)**
1. `cd voice-agent-demo/worker` and `npx wrangler login`
2. `npx wrangler secret put SARVAM_API_KEY` (key from dashboard.sarvam.ai)
3. `npx wrangler secret put GEMINI_API_KEY` (key from aistudio.google.com)
4. `npx wrangler deploy` and copy the printed URL (`https://aditi-llm.<subdomain>.workers.dev`)
5. In `voice-agent-demo/demo.js` set `var LLM_URL = 'https://aditi-llm.<subdomain>.workers.dev/chat';`, commit and push.
6. Test: open the demo, press `Talk to Aditi live` or type a question. The caption label should read "Aditi (AI · Sarvam AI)". To test the fallback, temporarily rename the Sarvam secret (or set a wrong key); the label should change to "Google Gemini".

**Notes**
- Models are plain Worker variables in `worker/wrangler.toml` (`SARVAM_MODEL`, `GEMINI_MODEL`). Model names change; check docs.sarvam.ai and ai.google.dev if a call starts failing. Sarvam's older `sarvam-m` is retired. Newer Gemini models reject `temperature`/`top_p`, so the Worker does not send them. Optional `GEMINI_THINKING` (for example `low`) lowers Gemini latency.
- `ALLOW_ORIGINS` limits browser calls to your site (add `http://localhost:8000` while testing locally). This is not authentication: anyone can call a public Worker without a browser. The Worker caps message size and history and rate-limits per IP (best effort, per instance). Set a monthly spend limit on both API keys, and add a Cloudflare rate-limiting rule on the Worker route for a stricter limit.
- The Worker does not store or log conversation text (it logs only provider error codes). `privacy.html` has an "AI replies" section describing this; keep it accurate if you change the Worker.
- The system prompt in `worker.js` holds the sample clinic facts (timings, location, slots, no fee quoting, no medical advice). For a real client, replace them with that clinic's data.
- Voice output is still the browser's built-in text-to-speech. Sarvam's Bulbul text-to-speech is the next step for a more natural Marathi and Hindi voice.
