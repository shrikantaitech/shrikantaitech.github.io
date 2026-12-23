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

## Publishing a guide

1. Copy an article in `_tools/articles/` to a new lowercase, hyphenated `.txt` filename. The filename becomes its public slug under `/blog/`.
2. Edit the first-line JSON metadata. Use an ISO publication date, a tool key from `build_resources.py` and one of its illustration names. Keep a single featured article. Put reviewed HTML paragraphs and sections below the metadata and use root-relative internal links.
3. Run `python3 _tools/build_resources.py` with Python 3.12 or later. Commit the source together with the generated static pages, blog index, RSS feed and sitemap. Review the diff before publishing. When retiring a slug, remove the previous generated directory or replace it with a redirect.
4. Check the new URL, social metadata, related tool, main navigation and mobile layout. New tool definitions also need browser logic in `assets/js/tools.js`. Keep all numerical inputs, answers and results out of GA4 and WhatsApp drafts.
