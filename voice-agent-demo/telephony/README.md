# Aditi telephony bridge — real phone calls, self-built

Read `ARCHITECTURE_AND_ROADMAP.md` first for the full picture (why a carrier is unavoidable, the system design, and the separate question of becoming your own CPaaS). This file is the practical setup guide for the application layer: Asterisk + the Node bridge in `bridge/`.

**What this is not:** a telecom carrier, a SIP trunk, or a hosted service. It is code you run yourself on a server you control, on top of a SIP trunk you buy from a licensed carrier/reseller. Nothing here has been tested against a real carrier or a real Asterisk box in this session — that requires hardware/accounts this environment does not have. What *is* tested (see `bridge/test/`) is every piece of logic that does not depend on a live phone network: the conversation flow engine, the AudioSocket byte protocol, and the budget guard.

## Pieces

- `asterisk/*.sample` — Asterisk configuration: trunk registration (`pjsip.conf`), dialplan routing (`extensions.conf`), and the AMI user the bridge uses to place outbound calls (`manager.conf`).
- `bridge/` — the Node.js service that is your actual product: call flow, STT, LLM, TTS, budget guard, outbound dialing API. See `bridge/src/*.js` — every file has a comment explaining what it does and, where relevant, which part of the existing browser demo (`../demo.js`, `../worker/worker.js`) it mirrors.

## One-time setup

1. **Get a SIP trunk.** See `ARCHITECTURE_AND_ROADMAP.md` section 5. You need: a SIP registration (username/password or IP auth), at least one DID (phone number) for inbound, and outbound calling enabled.
2. **Install Asterisk** on a small Linux VPS (a 1–2 vCPU box is enough to start; Debian/Ubuntu + `apt install asterisk` or build from source for a newer version). Install `ffmpeg` on the same box as Node, or on the box running the bridge if it's separate — the bridge shells out to it to decode TTS audio.
3. Copy the three `asterisk/*.sample` files into Asterisk's `/etc/asterisk/`, drop the `.sample` suffix, and fill in the placeholders (your trunk credentials, your DID, a random AMI secret). Reload Asterisk (`asterisk -rx "core reload"`).
4. In `bridge/`:
   ```
   cd telephony/bridge
   npm install
   cp .env.sample .env        # fill in SARVAM_API_KEY, GEMINI_API_KEY, TELEGRAM_BOT_TOKEN, AMI_USER/AMI_PASS (matches manager.conf), AMI_TRUNK_CHANNEL_TEMPLATE
   cp clients.sample.json clients.json   # one entry per clinic - mirrors CLIENTS in ../worker/wrangler.toml
   npm test                    # runs the pure-logic test suite (no network, no Asterisk needed)
   npm start
   ```
5. Call the clinic's DID from a real phone. You should hear Aditi's language-gate greeting, same opening as `Talk to Aditi live` in the browser demo.
6. For outbound (reminder) calls:
   ```
   curl -X POST http://localhost:8088/call \
     -H "Authorization: Bearer $HTTP_AUTH_TOKEN" -H "Content-Type: application/json" \
     -d '{"clientId":"demo","phone":"98XXXXXXXX","calleeName":"Rahul","purpose":"reminder","slot":"am"}'
   ```

## Known limitations (v1 — be honest with any clinic you pilot this with)

- **No barge-in.** The caller's mic is ignored while Aditi is speaking (same limitation `../README.md`'s "Real-time mode" section documents for the browser demo). A caller who interrupts has to wait for her to finish the sentence.
- **No call recording / QA trail yet.** Add `MixMonitor()` in the dialplan if you need recordings for training or dispute resolution — check your state's call-recording consent rules first.
- **No DTMF-to-human transfer.** The emergency flow asks for a name+number for staff to call back; it does not yet bridge the live caller to a human extension. Add this before relying on it for anything actually urgent.
- **Single bridge process.** Fine for one or a handful of clinics; if you outgrow one Node process, put a process manager (pm2/systemd) in front and consider splitting STT/TTS work into its own worker pool before you consider this "production-hardened."
- **Multi-tenant inbound** is done by port-per-clinic (see the comment at the top of `bridge/src/server.js`), not by caller ID or DID lookup — simple and reliable for a handful of clinics, but revisit if you grow past that.

## Cost guard

Same formulas and same idea as `../worker/worker.js`'s budget code: a daily global cap and a per-clinic monthly cap, in estimated paise, checked before every STT/LLM/TTS call. `KILL=1` in `.env` stops all AI instantly (calls still connect, but Aditi has nothing to say — wire a polite "we'll call you back" fallback line here before using this in anger). Tune `COST_*` against your actual Sarvam invoice after the first week, exactly as `../README.md` recommends for the browser demo.
