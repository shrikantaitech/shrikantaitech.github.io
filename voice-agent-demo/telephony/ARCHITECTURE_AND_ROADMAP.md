# Aditi Voice Calling — architecture and build roadmap

This document covers two different things on purpose, because they are genuinely two different kinds of work:

1. **The application** (sections 1–6): a self-built Voice AI calling product — call orchestration, STT/LLM/TTS, inbound + outbound logic — that is 100% your own code and IP. This is what the `telephony/bridge` folder in this project implements. It needs *a* SIP trunk underneath (bought wholesale from a licensed carrier), but no Vapi/Bland/Retell/Exotel/Twilio "Voice AI platform" sits anywhere in the stack.
2. **The telecom/CPaaS business** (section 7): what it would actually take to become your own carrier/reseller — i.e. to compete with Exotel or Twilio rather than just be their customer. This part is regulatory and capital work, not code, and is included so the roadmap is honest about scope, timeline and cost.

---

## 1. Why a carrier is unavoidable, and what stays yours

Every Voice AI calling product in the world — Vapi, Bland, Retell, Exotel, Twilio, even an in-house bank IVR — sits on the same foundation: a telecom operator's network carries the actual phone call. Nobody except a licensed telecom operator can put a ringtone on someone's phone. What differs between "using a platform" and "building your own" is **everything above that layer**:

| Layer | Who provides it | Is it "third-party AI"? |
|---|---|---|
| PSTN / mobile network | Airtel / Jio / BSNL / Tata (licensed telcos) | No — this is physical telecom infrastructure, like electricity |
| SIP trunk (voice pipe) | A carrier or a reseller of carrier capacity | No — a dumb audio pipe, no AI, no call logic |
| Call control + media server | **You** (Asterisk, self-hosted, open source) | No — open-source PBX software you run yourself |
| Speech-to-text, LLM reasoning, text-to-speech | **You** (Sarvam + Gemini, your existing Worker) | These are AI *models*, not "Voice AI platforms" — same category as calling an LLM API directly |
| Call flow logic, booking rules, lead capture, safety rules | **You** (this codebase) | This is your actual product |

So "no third-party tools" is already true of your existing demo (`worker.js`, `demo.js`): you call Sarvam and Gemini as model APIs, not through an all-in-one voice-agent SaaS. The telephony bridge below extends the same principle to real phone calls.

---

## 2. System design

```
                 PSTN / mobile network
                         │
                 (your wholesale SIP trunk:
                  Airtel/Jio/Tata direct, or a
                  reseller — see section 5)
                         │
                 ┌───────▼────────┐
                 │   Asterisk      │   open-source PBX, self-hosted
                 │ (pjsip + dial-  │   on a VPS you control (e.g. a
                 │  plan + AMI)    │   Mumbai/Pune region VM)
                 └───────┬────────┘
                         │ AudioSocket (TCP, raw PCM, per call)
                 ┌───────▼────────┐
                 │  Aditi Bridge   │   Node.js service you own
                 │ (this project:  │   telephony/bridge/
                 │  flow + STT +   │
                 │  LLM + TTS)     │
                 └───────┬────────┘
                         │ HTTPS / WSS
                 ┌───────▼────────┐
                 │  Sarvam AI /    │   model APIs — STT, chat, TTS
                 │  Gemini         │   (same providers worker.js uses)
                 └─────────────────┘
```

**Inbound call:** caller dials the clinic's number → carrier delivers the call to Asterisk over the SIP trunk → dialplan answers and runs `AudioSocket(<call-uuid>, bridge-host:port)` → the Node bridge receives raw audio frames, runs the same language-gate → booking/emergency flow → LLM (JSON protocol) → TTS pipeline that `demo.js` uses in the browser, and streams the reply audio back over the same AudioSocket connection → Asterisk plays it to the caller.

**Outbound call:** your app (or a cron job, e.g. "remind patients booked for tomorrow") calls the bridge's `POST /call` HTTP endpoint → the bridge sends an `Originate` action over Asterisk's Manager Interface (AMI) → Asterisk dials the number through the SIP trunk and connects the answered channel into the same AudioSocket dialplan context → from here it's identical to inbound: the bridge runs the flow engine over the live audio.

**Barge-in / interruption, call recording, DTMF transfer to a human** are architecturally straightforward to add at the AudioSocket layer (see `bridge/src/call-session.js` comments) but are left as next steps, same as the browser demo's own "Not yet" list.

---

## 3. Why Asterisk (and why this isn't "a third-party Voice AI tool")

Asterisk is free, open-source telephony software (GPL/vendor-dual-licensed, maintained by Sangoma and the community since 1999) — the same category of tool as PostgreSQL or nginx: infrastructure you compile/run yourself, not a hosted AI product. It is what most serious "build your own call center / IVR" systems are built on, including inside many CPaaS companies themselves. Using it is the standard way to "build, not rent" a telephony stack. The alternative — writing a SIP/RTP stack and jitter buffer from scratch — is many months of telecom-specific engineering for no product benefit; Asterisk has already solved codec negotiation, SIP signaling edge cases, NAT traversal, and carrier interoperability quirks that would otherwise consume this project.

`AudioSocket` is Asterisk's built-in, documented mechanism for handing raw call audio to an external TCP service — exactly the shape this project needs to plug in Sarvam/Gemini-based reasoning.

---

## 4. What's genuinely hard here (so timelines stay realistic)

- **Turn-taking / barge-in** over real phone audio is 8 kHz, often noisier than a browser mic, and has no browser VAD to lean on — the bridge's own energy-based VAD (ported from the browser demo's `vadTimer` logic) needs real-call tuning per carrier/network.
- **Latency budget**: a phone caller tolerates far less silence than a browser demo visitor. STT→LLM→TTS round trip needs to land under ~1.5 s to feel natural; the existing pipelined/parallel-TTS tricks in `demo.js` (`splitSpeech`, parallel sentence TTS) carry over directly and matter even more here.
- **Codec/sample-rate handling**: Asterisk's internal audio is typically 8 kHz slin (narrowband) over a basic SIP trunk; Sarvam STT/TTS mostly expect 16 kHz. The bridge resamples both directions (see `bridge/src/audio-util.js`).
- **Carrier reliability**: wholesale SIP trunks vary wildly in call quality, CLI (caller ID) handling, and DND/robocall filtering by telcos — expect a tuning period with real traffic before this is dependable for a paying clinic.
- **Regulatory**: India's call ecosystem is more regulated for *outbound/promotional* calls (TRAI DLT/DND registry) than inbound reception calls. Outbound reminder calls to patients who gave consent are lower-risk than cold outbound; do not build cold outbound calling on top of this without DLT registration — see section 7.

---

## 5. Getting a SIP trunk without becoming a carrier yourself (do this first)

This is infrastructure shopping, not a multi-year project — you can have a working trunk in days to a couple of weeks:

1. **Wholesale/business SIP trunk** from a licensed Indian telco's business arm (Airtel Business, Jio Business, Tata Communications) or an ITSP reseller. You get SIP credentials (registration or IP-auth), one or more DIDs (phone numbers), and outbound calling capability. This is the same thing Exotel/Twilio themselves buy, just without their markup or platform.
2. **A global SIP trunk provider with India numbers** (e.g. Twilio's own "Elastic SIP Trunking", used *only* as a dumb SIP pipe, not their Voice AI features) is a faster-to-provision fallback while you sort out an Indian ITSP relationship — you still own 100% of the call logic in Asterisk/the bridge; Twilio in this mode is just carrying audio, same as section 1's table says.
3. Either way, you will go through basic **KYC and number-porting/allocation paperwork** — normal telecom customer onboarding, not a telecom license.

Pick one, get test credentials, and `telephony/asterisk/pjsip.conf.sample` + `telephony/README.md` in this project show exactly where those credentials plug in.

---

## 6. Rollout plan for the application itself

1. **Week 1** — Stand up Asterisk on a small VPS (Mumbai/Pune region for latency), register it to a trunk from section 5, confirm a plain inbound/outbound test call rings through with no AI involved yet (just `Dial()` to a mobile).
2. **Week 1–2** — Point the dialplan at the bridge (`AudioSocket`), run `telephony/bridge` pointed at your Sarvam/Gemini keys, test the full flow with your own phone calling in.
3. **Week 2–3** — Tune VAD thresholds and silence timing against real call audio (noisier than the browser mic demo), add call recording for QA, add the human-handoff DTMF path for anything the safety rules flag as urgent.
4. **Week 3+** — Pilot with one real clinic number, monitor cost (same budget-cap pattern as `worker.js`) and call quality before adding more clinics or outbound reminder calling.

---

## 7. If the actual goal is to become your own CPaaS (compete with Exotel/Twilio)

This is a separate, much bigger undertaking than the application above, and it is **not something any amount of coding produces** — it's a regulated telecom business. Included here so the full picture is visible, not to talk you out of it.

**Regulatory**
- In India, providing SIP trunking / bulk voice services to *other businesses* (as Exotel and Twilio India do) requires registration as an **OSP (Other Service Provider)** with India's Department of Telecommunications (DoT) at minimum, and for carrying others' voice traffic at scale typically a **Unified License (UL) with the relevant authorization** (e.g. ISP/NLD/ILD categories depending on what traffic you carry and whether it crosses state or international boundaries). Exotel itself holds such registrations; this is public information about how CPaaS companies operate in India.
- Outbound/promotional calling for *your customers' customers* (e.g. a clinic's patients) pulls in **TRAI's DLT (Distributed Ledger Technology) registration and DND regulations** — your platform would need to onboard every business customer's sender IDs/templates through DLT, the same compliance surface Exotel/Twilio handle today.
- None of this is something I can implement in code — it is paperwork, licensing fees, and compliance processes run with DoT/TRAI directly or through a telecom consultant.

**Infrastructure**
- Real interconnection with telecom operators (not just buying their trunk as a customer, but being the party other businesses' traffic flows through) means carrier-grade **Session Border Controllers (SBCs)**, redundant POPs, 24/7 NOC, SLA-backed uptime, and billing/KYC systems for your own customers.
- This is a multi-person, multi-year engineering and compliance effort even for a lean CPaaS, typically backed by real capital investment — it is categorically different from "add a feature to the app."

**Realistic path, if this is truly the goal**
1. Build and prove the Voice AI application (sections 1–6) first, on a wholesale trunk, with one or a few real clinic customers. This proves the product and generates revenue/case studies.
2. In parallel, talk to a telecom regulatory consultant about OSP/UL registration cost and timeline for your specific traffic pattern (that answer depends on volume and whether you'd carry others' traffic nationally/internationally — it genuinely varies enough that I won't invent a number here).
3. Only once (1) has paying customers and (2) is underway does "become the trunk provider for other people building voice bots" become a sequencing decision rather than a guess — most companies in this position (including early Exotel) started as an application on someone else's trunk and backed into the carrier layer once volume justified it.

If you want, I can write up a one-page brief of specific questions to put to a telecom regulatory consultant (OSP vs UL category, DLT onboarding requirements for a multi-tenant platform) — that's the concrete next step on this track, as a document, since the licensing conversation itself has to happen with DoT/TRAI or a consultant, not with code.
