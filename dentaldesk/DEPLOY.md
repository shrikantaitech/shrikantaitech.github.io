# DentalDesk Auto on Cloudflare Workers (free plan)

Needs: a FRESH WhatsApp number (never on WhatsApp or WhatsApp Business app), Meta app with WhatsApp Cloud API, 3 approved templates (see ../AUTO-SETUP.md).

1. Install and log in: `npm i -g wrangler` then `wrangler login`
2. In this folder: `wrangler kv namespace create DD_KV` and paste the id into wrangler.toml. Also paste your WhatsApp Phone Number ID into PHONE_ID.
3. Secrets (never commit them to the public repo):
   - `wrangler secret put WA_TOKEN` (Meta permanent access token)
   - `wrangler secret put VERIFY_TOKEN` (any long random text, also typed in Meta)
   - `wrangler secret put APP_SECRET` (Meta app secret, used to verify Meta's signature)
   - `wrangler secret put API_KEY` (random text of 16+ characters; part of the webhook URL)
4. `wrangler deploy`
5. DentalDesk Auto panel, webhook URL: `https://dentaldesk-auto.<your-subdomain>.workers.dev/dd/<API_KEY>`
6. Meta webhook: Callback URL `https://dentaldesk-auto.<your-subdomain>.workers.dev/meta`, Verify token = VERIFY_TOKEN, subscribe to `messages`.
Optional: connect the GitHub repo in the Cloudflare dashboard (Workers, Import repository, root folder dentaldesk/worker) so each push redeploys.

Limits (free plan): 50 outgoing calls per run, so each 10-minute run sends at most 40 messages (reminders go out in the 3 hours from the chosen send hour); KV allows 1,000 writes a day. Fine for a few clinics.
