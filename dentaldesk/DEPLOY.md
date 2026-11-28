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

## Just want cross-device sync (no WhatsApp automation)?

The "Sync across devices & team members" panel in the app (`cloudsync.js`) only needs steps 1, 2 and the `API_KEY` secret above — skip `WA_TOKEN`, `VERIFY_TOKEN` and `APP_SECRET` if you are not setting up Auto. After `wrangler deploy`, open the app, go to "Sync across devices", and enter:
- Worker URL: `https://dentaldesk-auto.<your-subdomain>.workers.dev`
- Sync key: the same `API_KEY` you set in step 3.

Enter the same two values on every device or staff phone that should share this clinic's patients, appointments and billing. There is no separate login: whoever has the Worker URL and key can read and write that clinic's data, so treat the key like a password and only share it with your own staff. All data (patients, bookings, visits/bills) is stored as one JSON object under the Worker's own KV namespace, separate from the Auto feature's data.
