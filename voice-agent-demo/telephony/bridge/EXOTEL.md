# Exotel inbound pilot for DentalDesk

This service runs separately from the GitHub Pages demo and the legacy Asterisk bridge. It never originates calls. Use synthetic patients and a test number until the owner has verified the schedule, consent notice, privacy obligations and a fallback route for failures. No automatic cancellation, rescheduling or medical triage. The model interprets consent and may make mistakes.

## Deployment

- Run npm ci and npm test from this directory in the full repository, using Node 24. For hosting use the Dockerfile here with this directory as build context. Use one always-on instance, TLS termination with WebSocket upgrades, a persistent writable /app/data directory for estimated AI costs and an external spending cap. Free sleeping instances can miss calls. The local budget is an estimate and cannot limit Exotel rentals or telecom charges.
- Configure SARVAM_API_KEY, EXOTEL_ACCOUNT_SID, EXOTEL_STREAM_TOKEN and DESK_TOKEN only in the hosting secret manager. Generate two independent random tokens of at least 32 characters. Set DESK_ORIGIN to https://shrikantaitech.github.io and CLINIC_JSON to verified settings. Do not put secrets in Git, log stream URLs or log audio, transcripts or tokens. Keep GEMINI_API_KEY absent unless approved as a fallback. Use KILL=1 and restart to reject new connections.
- Example only, with Sunday numbered 0 and hours in minutes from midnight IST. Missing days are closed. The duration defines the appointment grid. Only supply public clinic facts.

      {"name":"Example","dentist":"Exact DentalDesk dentist name","language":"mr","duration":30,"hours":{"1":[600,1080],"2":[600,1080]}}

- Run node configure-desk.js YOUR-BRIDGE-HOST with the actual bare hostname before publishing the DentalDesk changes. Review the CSP diff. The owner unlocks DentalDesk on the authoritative clinic device, selects Connect phone bookings and enters DESK_TOKEN. The token is held in memory. GET /health checks liveness. GET /ready returns 200 only with a connected desk, not a provider health guarantee.
- Use an Exotel bidirectional AgentStream flow with wss://YOUR-BRIDGE-HOST/exotel?sample-rate=16000&token=EXOTEL_STREAM_TOKEN (substitute privately). The token must reach start.custom_parameters.token. Enable caller number delivery. Before streaming, disclose AI processing, including Sarvam and any enabled fallback, and obtain necessary consent. Route refusals, disconnects and unavailability to a safe alternate path. Test first on a non-production number. See https://developer.exotel.com/docs/agentstream/websocket-protocol .
- Test split speech, corrections, declines, overlaps, unlisted caller ID, an emergency, network loss during save, lock and timeout. Compare the spoken date, time and name to the reopened encrypted vault. A missing acknowledgement can mean the write succeeded, so verify before retrying. Switch traffic back to the previous Exotel flow if any check fails.

## Limits

DentalDesk's schedule lives on the device. Owner lock (including five minutes idle) disconnects it. No booking acknowledgement is possible while disconnected. Never keep the vault unlocked by simulating activity. A continuously available scheduling backend integrated with all DentalDesk writers is required for unattended 24-hour booking. A new patient registration uses the existing six-month recall default. No raw audio is persisted by this bridge. Speech goes to Sarvam and recent conversation goes to the configured model services. Only booking fields go to DentalDesk. Exotel and AI provider retention policies still apply.
