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
`Talk to Aditi live` uses the browser's SpeechRecognition (Chrome/Edge). Aditi answers by rule-matching (timings, location, fee, urgent wording) and runs a short booking flow (reason, name, slot). The call summary is filled from what the visitor actually said, with a WhatsApp button to send it to us. No backend, no AI API key. In Chrome the audio is transcribed by Google, so `privacy.html` has a "Live voice mode" section; keep it if you keep the feature. Unsupported browsers (e.g. Firefox) get the button disabled and the scripted play button still works.
