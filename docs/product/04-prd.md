# 04 · Product Requirements Document (PRD)

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad (PM and design owner)
**Version:** v1.0, 29 Nov 2026
**Status:** Approved for build. Release 1 build starts 29 Nov 2026.
**Read with:** 01 (P, R), 02 (U, N), 05 (screens, prompts VP-xx), 06 (architecture), 07 (M), 09 (traceability)

## 1. Summary

Voice Gram Sabha lets any villager raise a local need **by speaking, in their own language, from any phone**. Needs are transcribed, classified, **grouped and ranked** for the panchayat. Villagers **vote by voice**, and everyone who raised or voted on a need **hears back by voice** when it's decided or done. It is a **production product for Gram Panchayats**. Release 1 is the public launch milestone, timed to the Scaler × Wispr Flow "India Runs on Voice" Round 2 deadline (30 Nov 2026, 11:59 PM IST).

## 2. Goals and non-goals

| Goals (production) | Linked |
|---|---|
| G1. Any villager can raise a need in under 30 s with no reading, on any phone | P1, R1, R3, R4, R5 · M1, M8, M13 |
| G2. The panchayat gets an explainable, ranked, evidence-backed agenda | P2, P5, R6 · M4, M9, M11 |
| G3. Villagers influence priorities between meetings | P3 · M12 |
| G4. Every raiser and voter hears back | P4, R7 · M6, M7 |
| G5. Inclusion is measurable (women, non-literate, feature-phone users) | P1 · M2, M3, M13 |
| G6. The service is reliable, private and affordable to run at scale | N8, N12 · M10, M14, M15 |

**Non-goals:** replacing the Gram Sabha or its legal process; binding legal votes (votes are advisory); resolving individual entitlement cases end-to-end; collecting caste or religion; any public display of who raised what.

## 3. Release strategy

| Release | Name | Scope summary | Exit (go/no-go), detail in 08 |
|---|---|---|---|
| **R1** | **Launch milestone** (30 Nov 2026) | Full voice loop on the web (villager PWA, simulated IVR, sarpanch and secretary dashboards). Hindi, Telugu and English pre-recorded prompts. Zero-key Docker boot. Public demo. | All Release 1 acceptance tests (§9) pass on a real Android phone (Chrome) and on desktop; 0 silent prompts |
| **R2** | **Pilot**, 3 GPs (Q1 2027 *(plan)*) | Real missed-call and IVR line, OTP, persistent DB, consent and retention, moderation, outbound hear-back calls, field-tested prompts | 08 §3 gate: M8, M10, M14 met; at least 300 raisers *(target)*; no privacy incident |
| **R3** | **District** (one district) | Multi-tenant onboarding, block roll-up, state export formats, ops on-call, more languages | Unit cost ≤ target (M15); M2 ≥ 40%; partner MoU in place |
| **R4** | **State** | State integration (eGramSwaraj / Meri Panchayat links *(subject to MoPR/NIC approval)*), SLAs, procurement | State order or CSR or grant funding in place |

## 4. Users

U1 Lakshmi, U2 Ramesh, U3 Sunitha (villagers); U4 Padma (sarpanch); U5 Anil (secretary); U6 Mr. Rao (block official); U7 Meena (SHG facilitator). See 02.

## 5. Feature list and prioritisation (MoSCoW)

Priority is for **production**. The column **R1** shows what ships at the launch milestone. ✓ = full, ◐ = partial or simulated, ✗ = later.

| ID | Feature | Must / Should / Could / Won't (now) | R1 | Needs | Problems |
|---|---|---|---|---|---|
| F1 | Language choice by sound | Must | ✓ | N2, N3 | P1 |
| F2 | Onboarding: phone, ward, voice consent; OTP | Must | ◐ OTP mocked | N8, N12 | P1 |
| F3 | One-tap voice capture | Must | ✓ | N1, N2 | P1, P3 |
| F4 | Spoken read-back, confirm or retry, request number | Must | ✓ | N2, N5 | P1, P4 |
| F5 | Missed-call and IVR channel | Must | ◐ simulated | N4 | P1 |
| F6 | Voice AI pipeline (STT → translate → classify) | Must | ✓ | N3, N9 | P2, P5 |
| F7 | Grouping and transparent ranking | Must | ✓ | N5, N9, N12 | P2 |
| F8 | Sarpanch dashboard | Must | ✓ | N9 | P2, P5 |
| F9 | Agenda and meeting mode | Must | ✓ | N9 | P2, P3 |
| F10 | Voice voting | Must | ✓ app / ◐ IVR | N6 | P3 |
| F11 | Status updates turned into multilingual speech | Must | ✓ | N7, N10 | P4 |
| F12 | Hear-back: Updates tab and outbound calls | Must | ✓ tab / ◐ calls | N7 | P4 |
| F13 | Audio reliability layer | Must | ✓ | N2, N5 | P1 |
| F14 | Low-bandwidth and offline capture | Must | ✓ | N4 | P1 |
| F15 | Impact and inclusion analytics | Should | ◐ | N11 | P5 |
| F16 | Privacy, consent and data rights | Must | ◐ core | N8 | P1 |
| F17 | Integrity and moderation | Must | ◐ core | N12 | P2 |
| F18 | Multi-panchayat tenancy, roles, roll-up | Must (R3) | ◐ roles only | N11, N12 | P5 |
| F19 | Secretary workspace | Should | ◐ | N9, N11 | P2, P5 |
| F20 | Demo mode, seed data, zero-key boot | Must (R1) | ✓ | n/a (launch) | n/a |
| F21 | Observability, backups and admin operations | Must (R2+) | ◐ health check | N12 | n/a |
| n/a | WhatsApp voice-note intake | Could | ✗ | N1, N4 | P1 |
| n/a | Individual grievance routing to CPGRAMS or state portals | Could | ✗ | N7 | P4 |
| n/a | Live human helpline | Won't (now) | ✗ | n/a | n/a |
| n/a | Binding e-voting | Won't | ✗ | n/a | n/a |

## 6. Functional requirements and acceptance criteria

Acceptance criteria are written so they can be tested. **T-Fx.y** IDs are referenced in 09 and in the QA plan (§10). Prompt IDs (VP-xx) are in 05.

### F1 · Language choice by sound
**Requirement.** On first use, show 6 large language tiles, each with its script name and an icon. A tap plays that language's name in a pre-recorded voice and selects it. R1 has full prompt packs for **Telugu, Hindi and English**. Tamil, Marathi and Bengali appear as "coming soon" in R1 and get full packs in R2 (see 08 localisation).
- **T-F1.1** Given a first launch, when the user taps any tile, then its name plays within 300 ms (pre-recorded file, cached) and the tile shows a selected state.
- **T-F1.2** The selected language persists across reloads, and every later prompt plays in that language.
- **T-F1.3** The language can be changed later from a 🌐 icon on the home screen, with no text needed.

### F2 · Onboarding: phone, ward, consent
**Requirement.** A big on-screen number pad (no system keyboard) for the 10-digit mobile number. Ward picked from tiles (number and landmark icon). **Voice consent** (VP-03) explains, in plain speech, what's collected, why, who sees it, how long it's kept and how to delete it. Consent is given with ✓ or a spoken "yes" and logged. Production adds OTP by SMS or a voice call. On IVR, the caller ID is the identity.
- **T-F2.1** A user can complete onboarding without reading any text (every step has a prompt).
- **T-F2.2** Consent can't be skipped. Saying "no" exits politely (VP-03b) and stores no data except an anonymous counter.
- **T-F2.3** The consent record stores: user id, time, language, prompt version, channel, and method (tap / voice / keypad).
- **T-F2.4** (Production) Wrong OTP 3 times → 15-minute cool-down. OTP is also offered as a voice call.

### F3 · One-tap voice capture
**Requirement.** One mic button (at least 120 px). Tap to start, tap to stop. Auto-stops at 60 s or after 3 s of silence once speech has been detected. A start tone and a stop tone. Visual: timer ring and level meter. Records Opus/WebM at about 16 kbps (falls back to the browser default). Live captions are optional, only if browser STT is available.
- **T-F3.1** Recording starts within 500 ms of the tap after permission is granted. A start tone plays.
- **T-F3.2** A 20 s clip is ≤ 50 KB *(at 16 kbps ≈ 40 KB)*.
- **T-F3.3** Mic permission denied → plays VP-31 ("Please allow the microphone") with an icon guide. **Fallback:** tap a topic picture (handpump, road, pension, ration, health, other) to raise the need without speaking.
- **T-F3.4** If no speech is detected in 8 s, the prompt replays (VP-07).

### F4 · Spoken read-back, confirm or retry, request number
**Requirement.** After capture, play back the understood need: topic + object + ward ("You said: handpump broken, Ward 3. Is this right?"). Fixed parts are pre-recorded and only the dynamic parts are synthesised (see F13). Confirm with ✓ or "yes", retry with 🔁 or "no". After confirmation, speak the **request number** and the **crowd count**.
- **T-F4.1** Read-back plays within 4 s of stopping on 4G and within 8 s on 2G *(targets)*. While waiting, a pre-recorded "One moment…" (VP-07b) plays.
- **T-F4.2** "No" or 🔁 returns to capture, keeping the language and ward. After 2 retries, offer "Send your voice as it is" (VP-09b).
- **T-F4.3** The request number is spoken digit by digit and can be replayed with 🔊.
- **T-F4.4** If the classifier is unsure (confidence < 0.5), the read-back uses the generic VP-08b ("We recorded your need for Ward 3. The panchayat will listen to your voice.") and the item is flagged for secretary review.

### F5 · Missed-call and IVR channel
**Requirement.** A published panchayat number. A missed call triggers a callback within 60 s (provider webhook [S27]). The IVR follows the same state machine as the app (VP-20 to VP-25): language → consent → ward → record → read-back (1 = yes, 2 = retry) → request number → 3 = hear top needs and vote → 9 = repeat. Outbound hear-back calls for status updates. R1 ships a browser simulator with the same audio and state machine.
- **T-F5.1** (R1 simulator) The full flow can be completed using only the on-screen keypad, with every step voiced.
- **T-F5.2** (Production) Callback placed within 60 s of the missed call for 95% of calls.
- **T-F5.3** (Production) No input for 10 s → re-prompt once, then a polite goodbye with "call again anytime".
- **T-F5.4** (Production) 8 kHz call audio is transcribed (Saaras supports telephony audio [S17]).

### F6 · Voice AI pipeline
**Requirement.** For each request: STT (source language) → translation to English → classification into **topic** (water, roads, electricity, sanitation, health, education/anganwadi, pension, ration, housing, employment/MGNREGA, other), **object** (handpump, borewell, drain, streetlight…), **ward**, **urgency** (low / medium / high), **one-line summary** (English and the panchayat language), and **confidence**. Provider chain with fallbacks (see 06 §4). The original audio is always kept as the source of truth.
- **T-F6.1** With no API keys, the pipeline still completes using browser STT or the typed/tapped phrase plus the keyword classifier, and the request appears on the dashboard.
- **T-F6.2** With Sarvam configured, a 20 s Telugu clip completes STT + translation in ≤ 6 s p95 *(target)*.
- **T-F6.3** On the labelled test set (at least 200 utterances across 3 languages, built before the pilot), topic accuracy is ≥ 85% and ward accuracy ≥ 90% (M11) *(targets)*.
- **T-F6.4** Safety keywords (for example, live wire, contaminated water, child, snake bite) force urgency = high.
- **T-F6.5** Each request records the engine used for each stage (for audit and debugging).

### F7 · Grouping and transparent ranking
**Requirement.** Group requests with the same panchayat + ward + topic + object. For "other", use semantic or keyword similarity ≥ threshold. Rank groups by:

> **Score = (D + 0.5 × max(0, Y − N)) × U × R**
> D = distinct people who raised it (one per verified phone); Y and N = distinct yes and no votes; U = urgency weight (low 1.0, medium 1.5, high 2.0), taken as the **median** of member urgencies (so one exaggerated report can't inflate it), with safety overrides; R = recency factor (1.2 if new raisers in the last 7 days, otherwise 1.0).

The dashboard shows the score breakdown ("Why ranked #1: 23 people · 11 net yes votes · high urgency · active this week"). **No hidden boosts.**
- **T-F7.1** The same phone raising the same issue twice increments D once.
- **T-F7.2** A new request appears in the correct group within 60 s (p95) of confirmation (M9).
- **T-F7.3** The score breakdown matches the formula for every group (unit-tested).
- **T-F7.4** Resolved groups leave the ranking. A new report of the same issue after resolution opens a new group linked to the old one.

### F8 · Sarpanch dashboard
**Requirement.** Desktop-first and responsive. Ranked groups with topic icon, title, ward, D, votes, urgency, age, languages and score breakdown. Filters: ward, topic, status, urgency. A group detail view with sample clips (only from people who consented to officials hearing their voice), transcripts and translations. A live "new" indicator. Bilingual UI (English plus the state language).
- **T-F8.1** Loads in ≤ 2 s on office broadband with 1,000 requests *(target)*.
- **T-F8.2** Clip playback starts within 1 s on broadband. Clips stream, and are never auto-downloaded in bulk.
- **T-F8.3** Phone numbers are masked (98xxxxxx21) for the sarpanch role.
- **T-F8.4** Filters combine (ward AND topic) and persist in the URL.

### F9 · Agenda and meeting mode
**Requirement.** "Add to agenda" creates an agenda item for the next Gram Sabha date, and queues a vote prompt to the ward's (or the whole GP's) villagers. Meeting mode is a full-screen, projector-friendly list with vote bars, voice clips and a decision recorder (approved / deferred / rejected, plus a note that can be typed or dictated).
- **T-F9.1** One click adds to the agenda. The item shows "Villagers voting" and live counts.
- **T-F9.2** Recording a decision changes the status, writes an audit entry and triggers F11.
- **T-F9.3** Meeting mode is readable from 5 m on a projector (minimum 28 px body text, high contrast).

### F10 · Voice voting
**Requirement.** Villagers get "Should the handpump repair in Ward 3 come first? Say yes or no" (VP-12). They answer by voice (yes/no words in each language), with big ✓ / ✗ buttons, or with IVR keys 1 / 2. One vote per person per item; they can change it until voting closes.
- **T-F10.1** Spoken "అవును" / "హాఁ" / "yes" is recorded as yes, and "లేదు" / "नहीं" / "no" as no. If unrecognised, the question is asked again once, then ✓ / ✗ buttons are offered.
- **T-F10.2** A second vote from the same phone replaces the first. Counts stay distinct.
- **T-F10.3** After voting, the result plays (VP-13) with bars showing yes and no.

### F11 · Status updates turned into multilingual speech
**Requirement.** The sarpanch or secretary picks a status template (received, on agenda, approved, inspection, work started, done, deferred with reason) plus an optional note (typed or dictated). The system builds the message per language: **pre-recorded status phrases** + TTS for the dynamic parts (dates, place names, note), with the result cached.
- **T-F11.1** Publishing an update makes audio available in every enabled language within 30 s.
- **T-F11.2** If TTS fails, the pre-recorded status phrase alone plays (never silence), and the note is queued for retry.
- **T-F11.3** Every update is linked to its group and appears in the history.

### F12 · Hear-back
**Requirement.** An Updates tab (my requests first, then my ward) with ▶ buttons and "play all". Production adds outbound voice calls to raisers and voters on every status change (with consent), retried up to 2 times. SMS with a short link is an optional extra.
- **T-F12.1** A villager who raised a need sees and hears its update in their language within 60 s of publishing (app).
- **T-F12.2** (Production) Outbound calls go out within 15 minutes, between 8 AM and 8 PM local time only *(policy)*.
- **T-F12.3** Median time from request to first spoken update is tracked (M6).

### F13 · Audio reliability layer ("voice never fails silently")
**Requirement.**
1. All fixed prompts are **pre-recorded natural audio** (Opus, plus MP3 fallback), cached by the service worker on first load.
2. The **first user tap unlocks audio** (AudioContext resume and a silent play) because of browser autoplay policy [S19].
3. Dynamic text uses **server TTS (Sarvam Bulbul [S17])**, cached by hash. Fallback order: cached audio → server TTS → browser speechSynthesis (only if a voice exists for that language [S20]) → pre-recorded generic phrase plus a visible icon.
4. Every audio playback reports success or failure to the analytics endpoint.
5. A 🔊 replay button sits on every prompt.
- **T-F13.1** On a fresh Android Chrome install, the first prompt plays on the first tap (verified on a real device).
- **T-F13.2** With the network cut after first load, every fixed prompt still plays.
- **T-F13.3** With TTS keys removed, there are 0 silent states across the full flow (manual QA checklist §10).
- **T-F13.4** Playback success rate ≥ 99.5%, with 0 silent failures (M10).

### F14 · Low-bandwidth and offline capture
**Requirement.** An installable PWA. App shell ≤ 150 KB gzipped *(target, excluding audio)*. The R1 prompt pack is ≤ 1.5 MB per language *(target)*. Requests recorded offline are stored in IndexedDB, sent with background retry, and the user hears "Saved. We'll send it when the network is back" (VP-30). Works at 360×640.
- **T-F14.1** In airplane mode, a request can be recorded and confirmed, then syncs automatically when back online, exactly once.
- **T-F14.2** First load on a throttled 2G profile completes in ≤ 10 s *(target)*. Repeat loads ≤ 2 s.
- **T-F14.3** No horizontal scroll at 360 px width.

### F15 · Impact and inclusion analytics
**Requirement.** Panels for Reach (M1), Inclusion (M2, M3, M13), Action (M4, M5), Speed (M6) and Votes (M12). Self-reported fields (gender, age band, can or can't read) are optional and asked by voice after the first request, with "skip" available.
- **T-F15.1** Metrics match raw data (unit test on seeded data).
- **T-F15.2** No metric is shown for a group smaller than 5 people (to prevent re-identification).

### F16 · Privacy, consent and data rights (DPDP Act 2023 / Rules 2025 [S16])
**Requirement.** Notice and consent in voice (F2). Purpose limitation (civic needs only). Data minimisation (no caste or religion). Role-based access. Phone numbers masked for the sarpanch, full only to the secretary when it's needed for follow-up. **Voice clips are visible to officials only if the person agreed** (separate consent toggle). Retention: raw audio 12 months after the group is resolved, then deleted; transcripts anonymised after 24 months *(policy proposal, to be confirmed with the pilot district)*. Rights: "press 8 / say *delete my data*" erases the user's personal data within 7 days. Grievance contact provided in voice.
- **T-F16.1** A deletion request removes audio, phone number and identifiers, keeps anonymised counts, and is logged.
- **T-F16.2** A user who said "no" to sharing their voice never has their clip played on any dashboard.
- **T-F16.3** All admin access to personal data is written to an append-only audit log.

### F17 · Integrity and moderation
**Requirement.** One person = one count per group (verified phone). Rate limit: at most 5 requests per phone per day, and at most 30 requests a minute per GP from new numbers *(initial thresholds)*. Duplicate audio detection (hash). Abuse and profanity flagging. Spike detection (for example, more than 20 new numbers on one issue within an hour) → "needs review" badge, not hidden. A moderation queue for the secretary. Shadow-hide abusive clips, never delete them silently (audit).
- **T-F17.1** The same audio submitted twice is detected and counted once.
- **T-F17.2** A burst of 50 requests from new numbers in 10 minutes triggers the review badge.
- **T-F17.3** Moderation actions are logged with who, when and why.

### F18 · Multi-panchayat tenancy, roles, roll-up
**Requirement.** Tenants: State → District → Block → GP → Ward. Roles: villager, sarpanch, ward member (read-only), secretary, block official (aggregates), district admin, platform admin. A GP onboarding wizard: wards, languages, IVR number, admins, poster generation. A block roll-up dashboard.
- **T-F18.1** A user in GP A can never read data from GP B (automated authorisation test).
- **T-F18.2** The block role sees aggregates only, with no phone numbers or clips.
- **T-F18.3** A new GP can be onboarded in under 30 minutes by a trained facilitator *(target)*.

### F19 · Secretary workspace
**Requirement.** A review queue (newest, low confidence and flagged first), recategorise, change ward, merge or split groups, work status updates, and exports (agenda PDF, minutes PDF, CSV) using state templates.
- **T-F19.1** Merging two groups sums the distinct people (deduplicated) and keeps both histories.
- **T-F19.2** The agenda PDF exports in ≤ 5 s and contains no phone numbers.

### F20 · Demo mode, seed data, zero-key boot (launch)
**Requirement.** `docker compose up` boots on port 3000 with no `.env`. Seed: 30 realistic requests across 4 wards and 3+ languages, plus agenda items, votes and updates. A `/demo` guided story. "Reset demo" action.
- **T-F20.1** A fresh clone with `docker compose up` is healthy (`/api/health` 200) within 60 s, with no keys.
- **T-F20.2** Demo reset restores the identical seed state.

### F21 · Observability, backups and admin operations
**Requirement.** Health and readiness endpoints. Structured logs. Metrics (latency, errors, provider fallbacks, audio playback failures). Uptime monitoring and alerting. Nightly encrypted DB backups with 30-day retention, and a monthly restore drill. Admin console for tenants and feature flags.
- **T-F21.1** A provider outage (STT down) triggers the fallback and an alert within 5 minutes.
- **T-F21.2** A restore from the latest backup completes in under 1 hour (RTO), with at most 24 h of data loss (RPO) *(R2 targets)*.

## 7. Non-functional requirements (production)

| ID | Area | Requirement | Target | Release |
|---|---|---|---|---|
| NFR-1 | Availability | Villager intake (app + IVR) | 99.5% monthly *(R2)*, 99.9% *(R4)* | R2+ |
| NFR-2 | Durability | No confirmed request is ever lost | 0 lost (M14). Queued offline capture plus server acks. | R1+ |
| NFR-3 | Latency | Intake → dashboard | p95 < 60 s (M9) | R1+ |
| NFR-4 | Latency | Read-back after stop | p95 ≤ 4 s on 4G, ≤ 8 s on 2G | R1+ |
| NFR-5 | Weight | App shell | ≤ 150 KB gzipped; audio 16 kbps | R1+ |
| NFR-6 | Devices | Android 8+ Chrome; 360×640; 1–2 GB RAM *(assumption)*; any feature phone via IVR | Pass QA §10 | R1+ |
| NFR-7 | Accessibility | ≤ 5 words per villager screen, icon + audio on everything, 48 px+ targets, WCAG 2.2 AA contrast | Pass 05 checklist | R1+ |
| NFR-8 | Scalability | Per state | 10k GPs, 1M requests/month *(design target)*; stateless app tier, horizontal scaling | R3+ |
| NFR-9 | Security | TLS everywhere, encryption at rest, RBAC, audit log, OWASP ASVS L2 | Pen test before R3 | R2+ |
| NFR-10 | Privacy | DPDP-aligned notice, consent, retention, erasure, grievance | Legal review before R2 | R2 |
| NFR-11 | Cost | Running cost per GP per month | See 08 §6 (M15) | R2+ |
| NFR-12 | Observability | Logs, metrics, alerts, on-call runbook | 06 §11 | R2+ |
| NFR-13 | Localisation | New language pack in ≤ 3 weeks via the 08 process | n/a | R3+ |

## 8. Dependencies

| Dependency | Used for | Fallback if unavailable | Risk |
|---|---|---|---|
| Sarvam AI (Saaras v4 STT, translate, Bulbul TTS) [S17] | Indic STT, translation, TTS | Browser STT, keyword classifier, pre-recorded phrases | Cost and rate limits; 30 s REST STT limit → chunk or use batch |
| LLM (OpenRouter free models [S22] or self-hosted Ollama qwen3:8b) | Classification refinement, summaries | Keyword classifier (always runs first) | Free tier caps: 50/day without credits [S22] |
| Telephony (Exotel or Knowlarity-type) [S27][S28] | Missed call, IVR, outbound | Web app; SHG-assisted recording | DLT and TCCCPR compliance for outbound calls [S29] |
| Hosting (Render for R1 [S21]; Indian-region cloud for R2+) | App and DB | Docker anywhere | Free tier sleeps after 15 min and has an ephemeral disk [S21] → not for pilot data |
| SMS/voice OTP provider | Login | Missed-call verification (caller ID) | DLT templates |
| Partners (district admin, SHG federations, NGOs) | Distribution, trust | n/a | MoUs needed before R2 |

## 9. Release 1 (launch milestone and hackathon demo) scope

This is a **subset** of the production scope above, chosen to be small and to work reliably.

**In:** F1 (te/hi/en full prompt packs), F2 (no OTP; consent in voice), F3, F4, F5 (browser IVR simulator), F6 (Sarvam if a key is present, otherwise browser STT + keyword classifier; LLM optional), F7, F8, F9, F10 (app voice and buttons), F11, F12 (Updates tab), F13 (full), F14 (PWA + offline queue), F15 (basic panels), F16 (consent log, masking, delete-my-data endpoint), F17 (one person one count, rate limit, duplicate hash), F18 (roles: villager, sarpanch, secretary; single tenant), F19 (review queue, recategorise, merge, CSV export), F20, F21 (health endpoint).

**Out (later):** real telephony, OTP, outbound calls, multi-tenant onboarding, block roll-up, PDF minutes templates, backups and monitoring, Tamil, Marathi and Bengali prompt packs.

**Release 1 demo success criteria:**
1. A villager records a need in **< 30 s with no reading** on a real Android phone (M8).
2. It appears **ranked on the dashboard in < 60 s** (M9).
3. **Zero silent prompts** across the whole flow, with and without API keys (M10).
4. Full loop shown in a ≤ 3-minute video: speak → read-back → request number → ranked → agenda → vote → decision → spoken update.
5. `docker compose up` works on a clean machine with no keys (T-F20.1).

## 10. QA test plan: end-to-end checklist (use this to verify the rebuild)

**Devices:** (A) a real low-end Android phone, Chrome, over HTTPS (the deployed URL), on 4G and on Chrome DevTools "Slow 3G/2G"-type throttling via remote debugging; (B) desktop Chrome and Edge; (C) desktop at 360×640 emulation. **Modes:** with Sarvam key, and with no keys. **Languages:** Telugu, Hindi, English. Record pass/fail plus a screen recording for every row.

| # | Flow | Steps | Expected | Tests |
|---|---|---|---|---|
| QA-01 | Fresh boot | Clone repo → `docker compose up` (no .env) → open :3000 | Healthy in ≤ 60 s; landing loads; `/api/health` 200 | T-F20.1 |
| QA-02 | HTTPS and mic | Open the deployed HTTPS URL on Android | Mic prompt appears on the first mic tap; no "insecure context" error [S18] | T-F3.1 |
| QA-03 | Audio unlock | Fresh profile → tap "start" | Greeting plays immediately on the first tap [S19] | T-F13.1 |
| QA-04 | Language by sound | Tap each of te/hi/en | Each tile speaks its name ≤ 300 ms; selection persists after reload | T-F1.1–1.3 |
| QA-05 | Consent | Listen → say "yes"; repeat and say "no" | Yes → continues and is logged; No → polite exit, no data stored | T-F2.1–2.3 |
| QA-06 | Phone and ward | Enter number on the pad; tap a ward | No system keyboard; ward saved; every step voiced | T-F2.1 |
| QA-07 | Record a need | Tap mic, speak 10 s in Telugu, tap stop | Start and stop tones; timer; "One moment…" plays; read-back ≤ 4 s (4G) | T-F3.1, T-F4.1 |
| QA-08 | Retry | Say "no" at read-back twice | Returns to recording; after 2 tries, "send as it is" is offered | T-F4.2 |
| QA-09 | Confirm and number | Say "yes" | Request number spoken digit by digit; crowd count; 🔊 replays | T-F4.3 |
| QA-10 | Timed task | Stopwatch from tapping the mic to the request number (repeat user) | < 30 s with no reading | M8 |
| QA-11 | Dashboard latency | Desktop dashboard open while QA-09 runs | New item appears in the correct group, ranked, < 60 s | T-F7.2, M9 |
| QA-12 | Dedup | Same phone raises the same issue again | D doesn't increase | T-F7.1 |
| QA-13 | Score explanation | Open "Why ranked" | Breakdown matches the formula | T-F7.3 |
| QA-14 | Clip and consent | Play a sample clip; check a user who declined voice sharing | Plays ≤ 1 s; the declined user's clip never shows | T-F8.2, T-F16.2 |
| QA-15 | Agenda | Add the top group to the agenda | Item appears as "Villagers voting"; vote prompt queued | T-F9.1 |
| QA-16 | Vote by voice | On the phone, Votes tab → say "అవును" / "हाँ" / "yes" | Recorded as yes; result bars play; a second vote replaces the first | T-F10.1–10.3 |
| QA-17 | Meeting mode | Open meeting mode on the projector or a large screen | Readable from 5 m; decision recorder works | T-F9.2, T-F9.3 |
| QA-18 | Update to speech | Record "Approved, work starts Monday" | Audio in te/hi/en within 30 s; villager hears it in their own language | T-F11.1, T-F12.1 |
| QA-19 | TTS failure | Remove the key or block the TTS endpoint; publish an update | Pre-recorded status phrase plays; no silence | T-F11.2, T-F13.3 |
| QA-20 | Offline capture | Airplane mode → record and confirm → back online | "Saved, will send" prompt; syncs once; appears on the dashboard | T-F14.1 |
| QA-21 | Offline prompts | After first load, go offline; walk through every screen | Every fixed prompt plays from cache | T-F13.2 |
| QA-22 | Mic denied | Block the mic in Chrome settings → tap mic | VP-31 plays; topic-picture fallback works end-to-end | T-F3.3 |
| QA-23 | Missed-call simulator | Run the IVR simulator with the keypad only | Every step voiced; 1/2/3/9 keys behave as specified | T-F5.1 |
| QA-24 | Small screen | 360×640 | No horizontal scroll; targets ≥ 48 px; ≤ 5 words per screen | T-F14.3, NFR-7 |
| QA-25 | 2G load | Throttle to 2G, hard reload | First load ≤ 10 s; repeat ≤ 2 s | T-F14.2 |
| QA-26 | Secretary | Recategorise, merge two groups, export CSV | Counts deduplicated; audit entries; CSV has no phone numbers | T-F19.1, T-F19.2 |
| QA-27 | Moderation | Submit a duplicate audio file; run a burst script | Counted once; review badge shown | T-F17.1, T-F17.2 |
| QA-28 | Delete my data | Say "delete my data" (or the API call) | Personal data removed; counts kept; logged | T-F16.1 |
| QA-29 | Roles | Sarpanch vs. secretary login | Masked vs. full phone visibility as specified; access is logged | T-F8.3, T-F16.3 |
| QA-30 | No-key mode | Repeat QA-07 to QA-18 with no keys | Loop completes (browser STT or picture fallback); 0 silent states | T-F6.1, T-F13.3 |
| QA-31 | Desktop browsers | Run QA-04 to QA-18 on desktop Chrome and Edge | Same results | n/a |
| QA-32 | Demo mode | Run `/demo` twice with reset | Identical results each run | T-F20.2 |
| QA-33 | Cold start | Hit the Render URL after 20 min idle | Branded loading state; app usable after spin-up (about 1 min [S21]); warm-up ping planned for the demo | NFR-1 (R1 caveat) |

## 11. Open questions
| # | Question | Owner | Needed by |
|---|---|---|---|
| Q1 | Which district and state run the pilot, and what are its Gram Sabha calendar and export formats? | Josh | R2 kickoff |
| Q2 | Retention periods for audio and transcripts: confirm with the district's legal advisor | Josh + legal | R2 |
| Q3 | Telephony vendor selection and DLT registration path (government or partner entity) [S29] | Josh | R2 |
| Q4 | Which voice talent records the prompts (local dialect speakers)? | Josh + partner NGO | R2 |
| Q5 | Whether to accept votes from non-raisers in other wards (GP-wide vs. ward-only voting) | Sarpanch council | R2 |
