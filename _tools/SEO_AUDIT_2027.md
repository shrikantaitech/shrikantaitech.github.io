# ShrikantAI Innovation — SEO and lead acquisition audit
Date: 27 December 2026 (IST). Baseline supplied by founder: 28 days, 76 impressions, 0 clicks, 0% CTR, average position 8.1. Target: ₹1 crore 2027 company revenue, not a forecast or SEO-only quota.

## Findings and changes
| Area | Baseline | Change / remaining action |
|---|---|---|
| Sitemap / robots | 27 URLs, user-supplied HTTP 200 + application/xml, Googlebot UA 200, XML parsed, Google Live Test available; Search Console cannot read | Kept sitemap and robots intact; no source-level malformed XML, blocked page, canonical mismatch or missing destination detected. Sitemaps are discovery hints, not ranking guarantees. Check report after processing; if still failing, use Search Console Sitemaps details and confirm property and URL, response body and actual fetch time. |
| On-page | 27 unique page titles, descriptions, canonical links, H1s and viewports; home hero brand promise did not name location or core offering | Refine home and service landing snippets, preserve hero layout; use concise intent-led local wording. Review GSC queries/pages before further title experiments. |
| Local | Pune mentioned; PCMC absent from marketing content | Explicit Pune and Pimpri-Chinchwad reach on homepage, services and contact. Organization identity uses existing brand, public contacts and city only. No invented storefront, rating, reviews, offices, map pin or claims. Verify Google Business Profile eligibility before creating or editing one. |
| Structured data | Four sitemap pages lacked JSON-LD; organization type inconsistent | Missing service/page and breadcrumb graphs added; unify Organization entity and provider IDs. JSON parses offline; Google Rich Results Test still required. No unsupported rich-result promise. |
| Internal links | Sitemap-linked pages and assets resolve against repository tree | Add contextual links from service detail to clinic landing pages, calculator, growth audit and sales workflow. Keep existing nav, demos, content and URLs. |
| AI discovery | robots permits Google and listed bots; llms.txt already present | Expand machine-readable discovery to pricing, consultation, laundry, sales and NGO pages. No claims of AI crawler inclusion or AI citations. |
| Mobile loading | High-priority 118,608-byte hero and 455,244-byte animated mobile portrait; loop loaded immediately | Add real intrinsic poster dimensions and defer mobile loop until load/idle; respect reduced motion, data saver and visibility. No measured Lighthouse or CWV improvement claimed. |
| Conversion | Contact asked both email and phone although WhatsApp is handoff; no-JS submission risk; assistant pricing outdated | Optional contact details validated only when entered, inactive submit until JS ready, direct WhatsApp fallback, prepared draft requires user action, stale draft cleared; align assistant with published prices and available recall tool. |
| Measurement | Existing GA4 tracking public pages, tools and existing CTA events; contact/consultation/pricing page views missing | Isolate those action page views using existing metrics iframe; count fixed events for pricing, consultation, email and draft preparation without form values. Existing privacy preference controls retained; update privacy text. Draft/click events are indicators, not real leads or completed sales. Configure and confirm GA4 DebugView/key events; no account changes performed. |

## Test results
- Offline regression gate: 27 unique sitemap URLs, unique titles and descriptions, self-canonicals, H1s, mobile viewports and valid JSON-LD, 2,058 internal references checked against repository inventory; PASS.
- Node existing voice tests (9) and conversion tests (3): PASS.
- Node syntax check for five edited JS files: PASS.
- Browser launch attempted; Chromium executable absent in executor. Actual responsive rendering, navigation and Lighthouse/field Core Web Vitals NOT verified. The public site could not be independently fetched in this environment; user supplied HTTP results are the live baseline.
- No real enquiry, WhatsApp message, microphone capture or analytics account write performed. GA4 event delivery, enhanced measurement settings and production deployment remain to verify.

## Revenue execution (targets, not guarantees)
Start with dental clinics, clinic reception, WhatsApp workflows and AI voice. Use the business fit and existing free audits rather than creating many similar location pages.
- Weekly: check GSC queries and pages (28 days), impressions, clicks, CTR and position by actual query and device; compare matched periods.
- Track funnel: visits → CTA/draft intents → actually received enquiries → qualified leads → demos → proposals → closed deals → collected revenue. Deduplicate, record original channel and service; do not count CTA events as enquiries.
- Start with a low-budget outreach and organic content mix. Publish one substantive problem-led guide per week only when reviewed, link to the relevant calculator and commercial service, build authentic local partnerships and request truthful reviews from actual customers.
- Example planning scenario only: 200 organic clicks × 5% enquiry rate × 30% close rate = 3 deals; at ₹15,000 collected per deal = ₹45,000. Actual results may differ substantially. Track monthly revenue gap and adjust based on real lead-to-close rates.
- 30 Dec or later: recheck sitemap and indexing report. After publishing, inspect homepage and priority service URLs; request recrawl as appropriate. Do not repeatedly submit a valid sitemap.
- After deployment: check 360/390/768/1440 widths, navigation, form errors, WhatsApp draft (do not send), performance via PageSpeed Insights, Rich Results Test, GA4 DebugView and actual first-party lead records.

References: Google Search Central sitemap overview https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview ; title link guidance https://developers.google.com/search/docs/appearance/title-link ; crawling/indexing FAQ https://developers.google.com/search/help/crawling-index-faq .
