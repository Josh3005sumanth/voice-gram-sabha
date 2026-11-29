# 06 · Technical Specification

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Read with:** 04 PRD (F, T, NFR), 05 UX & Voice (VP prompts, states), 07 Metrics (instrumentation)

## 1. Technical principles
1. **Audio first, reliability over cleverness.** Fixed prompts are files, not synthesis (F13).
2. **Graceful degradation at every AI step.** Every stage has an offline fallback, so the app always boots and the loop always completes (F6, F20).
3. **Source of truth = the villager's own audio.** AI output is a derived, replaceable layer.
4. **Thin client, light pages.** No heavy frameworks on the villager PWA. App shell ≤ 150 KB gzipped (NFR-5).
5. **Private by design.** Minimum data, role-scoped access, audit everything (F16).
6. **Same state machine for app and IVR.** One flow definition, two channels (F5).

## 2. Root cause analysis: why the Round 1 prototype "had no voice"

Based on reading the prototype code (`public/voice.js`) and the deployment notes. These are **hypotheses ranked by likelihood**, each with a fix that's now a requirement.

| # | Finding (evidence) | Effect on a real Android phone | Fix (requirement) |
|---|---|---|---|
| RC-1 | **Every prompt was generated live.** `speak()` used server TTS only if a Sarvam key was set, and otherwise `speechSynthesis` (voice.js lines 63–70). The key was never confirmed as set on the live Render service. | The live site relied on the phone's own voices. On Chrome for Android, `getVoices()` reports languages rather than real voices, and available voices depend on the device [S20]. Telugu or Hindi may be missing, garbled, or silent. | **Pre-recorded prompt packs** for every fixed prompt (F13, T-F13.1–3). |
| RC-2 | **Silent failure counted as success.** The browser speech path resolves `true` on a timer even if nothing was spoken (voice.js line 42: `setTimeout(() => resolve(true), …)`). | The flow moved on as if the prompt had played, so the user heard nothing and saw no error. | Playback must be **confirmed** (`playing` + `ended` events). Failure triggers the fallback chain and logs `audio_fail` (M10). |
| RC-3 | **Audio played after an async gap.** Server TTS fetched with a timeout of up to 6 s, *then* called `audio.play()` (lines 48–60). | Chrome's autoplay policy needs a user gesture [S19]. Playback that starts long after the tap can be blocked, and `play()` rejects. | **Unlock audio on the first tap** (resume a shared `AudioContext` and play silence), reuse one `<audio>` element, and **pre-fetch** dynamic TTS while the user is still speaking. |
| RC-4 | **Cold starts and slow networks.** Render's free tier sleeps after 15 min and takes about 1 min to wake [S21]. The TTS timeout was 6 s. | The first prompts timed out, fell back to browser voices (RC-1), and went silent. | Branded wake-up state, warm-up ping, cached prompts in the service worker; from R2, an always-on host in an Indian region. |
| RC-5 | **Insecure origins during testing.** Attempts to expose the box over tunnels failed (`tunnel.log`), and the mic requires HTTPS or localhost [S18]. | Mic access fails on a phone that loads the site over plain HTTP from a LAN IP. | Test on phones **only over HTTPS** (the deployed URL). QA-02 is a gating test. |

## 3. Architecture

```mermaid
flowchart TB
  subgraph Channels
    PWA[Villager PWA<br/>Android Chrome, offline queue]
    IVR[Telephony provider<br/>missed call, IVR, outbound]
    DASH[Official dashboards<br/>sarpanch, secretary, block]
  end
  subgraph App[App tier: Node.js, stateless]
    API[REST API + auth/RBAC]
    FLOW[Flow engine<br/>shared state machine]
    PROMPTS[Prompt service<br/>pre-recorded packs + TTS cache]
  end
  subgraph Workers[Async workers]
    PIPE[Voice pipeline<br/>STT, translate, classify]
    GROUP[Grouping and ranking]
    NOTIFY[Notifier<br/>TTS updates, outbound calls]
  end
  subgraph Data
    DB[(PostgreSQL<br/>R1: JSON file)]
    OBJ[(Object storage<br/>audio, prompt packs)]
    Q[(Job queue<br/>R1: in-process)]
  end
  subgraph Providers[AI providers with fallbacks]
    SARVAM[Sarvam: Saaras v4 STT,<br/>translate, Bulbul TTS]
    LLM[LLM: OpenRouter free,<br/>or Ollama qwen3:8b]
    KW[Keyword classifier<br/>always on, offline]
  end
  PWA --> API
  IVR -->|webhooks| FLOW
  DASH --> API
  API --> FLOW
  FLOW --> PROMPTS
  API --> Q
  Q --> PIPE --> GROUP --> DB
  PIPE --> SARVAM
  PIPE --> LLM
  PIPE --> KW
  NOTIFY --> SARVAM
  NOTIFY --> IVR
  API --> DB
  API --> OBJ
  PROMPTS --> OBJ
```

**Release mapping.** R1: a single Node.js container, a JSON-file store with atomic writes, an in-process queue, local audio folder, Render free tier (demo only). R2+: PostgreSQL (managed, Indian region), S3-compatible object storage, a Redis-backed queue, separate worker processes, a telephony provider, and monitoring.

## 4. Voice pipeline

```mermaid
flowchart LR
  A[Record<br/>Opus 16 kbps / 8 kHz call] --> B[Upload + idempotency key<br/>ack + request no.]
  B --> C[STT<br/>Saaras v4 → browser STT → none]
  C --> D[Translate to English<br/>Saaras translate / Sarvam Translate → gist]
  D --> E[Classify<br/>keyword engine → LLM refine]
  E --> F[Group<br/>ward + topic + object / similarity]
  F --> G[Rank<br/>score formula]
  G --> H[Dashboard push<br/>poll or SSE]
```

| Stage | Primary | Fallback 1 | Fallback 2 | Timeout | Output |
|---|---|---|---|---|---|
| Capture | MediaRecorder Opus/WebM 16 kbps (app); provider recording (IVR) | Browser default codec | Topic picture (no audio) | Max 60 s | Audio blob + duration |
| Upload | `POST /api/requests` with an idempotency key | IndexedDB queue + background retry | n/a | 10 s per try | `requestId`, spoken number |
| STT | Sarvam **Saaras v4** (REST ≤ 30 s; chunk longer clips or use batch; supports 8 kHz telephony audio) [S17] | Browser Web Speech transcript captured live (Chrome, server-based [S20]) | None: audio kept, flagged "listen only" | 8 s | Transcript + language + confidence |
| Translate | Saaras `mode=translate`, or Sarvam Translate [S17] | Keyword gist ("Water · handpump · ward 3") labelled *gist* | n/a | 5 s | English text |
| Classify | Keyword engine (always runs, multilingual lexicon, ward aliases, safety words) | LLM refinement: OpenRouter free model [S22] or local Ollama `qwen3:8b`; JSON schema output; low temperature | Keyword result only | 6 s | topic, object, ward, urgency, summary, confidence |
| Group | Deterministic key (GP, ward, topic, object) | Similarity for "other" (Jaccard ≥ 0.25 in R1; embeddings in R3) | New group | n/a | `groupId` |
| Rank | Score formula (§6) | n/a | n/a | n/a | Ordered list + breakdown |

**Read-back latency budget (4G, p95 target ≤ 4 s):** upload 0.6 s + STT 2.0 s + classify (keyword) 0.05 s + read-back TTS 1.0 s (pre-fetched; fixed frames already cached) + slack. The LLM refinement runs **after** the read-back (it updates the dashboard, not the user's wait).

### 4.1 Provider strategy
| Need | Production choice | Zero-key (R1 default) | Why |
|---|---|---|---|
| STT | Sarvam Saaras v4 | Browser Web Speech API (Chrome) | Indic dialects, code-mixing, telephony audio [S17] |
| Translation | Saaras translate / Sarvam Translate | Keyword gist | 22 languages + English [S17] |
| TTS (dynamic only) | Sarvam Bulbul (v3; evaluate v4 Flash) | Pre-recorded generic phrases | 11 languages; ≤ 2,500 chars per request [S17] |
| Classification | Keyword engine + LLM refinement | Keyword engine | Free LLM tiers are rate-limited (20/min, 50/day without credits [S22]), so the LLM is optional |
| Fixed prompts | **Studio recordings** (Opus + MP3) | Same (shipped in the repo) | Never depends on a provider |

## 5. Audio playback engine (F13)
1. **V-00 gesture gate.** On the first tap: create or resume one shared `AudioContext`, play 100 ms of silence through the shared `<audio>` element, and register the service worker to cache the prompt pack for the selected language.
2. **Prompt resolution:** `play(promptId, slots)` → resolve frames (recorded files) + slots (TTS URLs keyed by `sha1(lang|text|voice)`) → play them in sequence through one element.
3. **Confirmation:** a prompt counts as played only on `playing` then `ended`. On `error`, or no `playing` within 1.5 s, move to the next fallback: cached → network file → server TTS → generic recorded phrase (e.g. "Please listen to your panchayat's message") + visual pulse.
4. **Never `speechSynthesis` for fixed prompts.** Browser TTS is allowed only for dynamic slots, and only if `getVoices()` has an exact language match [S20].
5. **Telemetry:** `audio_play{promptId, lang, source, ok, ms}` → M10.
6. **Pre-fetch:** while the user speaks, pre-fetch TTS for likely read-back slots (the ward number is known; the topic noun comes from the first STT partials).

## 6. Ranking formula (F7)

> **Score(g) = (D + 0.5 × max(0, Y − N)) × U × R**

| Term | Definition | Rationale |
|---|---|---|
| D | Distinct verified people (phones) who raised group g | One person = one count (anti-capture) |
| Y, N | Distinct yes and no votes on g's agenda item (one per phone, the latest counts) | Votes signal priority but count half as much as raising a need |
| U | Urgency weight: low 1.0 · medium 1.5 · high 2.0; the **median** of member urgencies; safety override = 2.0 | Resists one exaggerated report |
| R | Recency: 1.2 if there's a new raiser in the last 7 days, otherwise 1.0 | Surfaces active problems without hiding old ones |

Tie-break: higher D, then oldest first raised (to favour long-waiting needs). **No equity weighting in the score.** Inclusion is shown alongside (women's share per group, ≥ 5 people only), so decisions stay transparent. *(Weights are initial values, to be tuned with pilot data and published.)*

## 7. Data model

```mermaid
erDiagram
  TENANT ||--o{ GP : contains
  GP ||--o{ WARD : has
  GP ||--o{ OFFICIAL : employs
  WARD ||--o{ VILLAGER : lives_in
  VILLAGER ||--o{ CONSENT : gives
  VILLAGER ||--o{ REQUEST : raises
  REQUEST }o--|| ISSUE_GROUP : grouped_into
  ISSUE_GROUP ||--o| AGENDA_ITEM : placed_on
  AGENDA_ITEM ||--o{ VOTE : receives
  VILLAGER ||--o{ VOTE : casts
  ISSUE_GROUP ||--o{ STATUS_UPDATE : has
  STATUS_UPDATE ||--o{ DELIVERY : delivered_as
  OFFICIAL ||--o{ AUDIT_LOG : writes
```

| Entity | Key fields | Notes |
|---|---|---|
| `tenant` | id, type (state/district/block), parent_id, name | Hierarchy for roll-ups (F18) |
| `gp` | id, tenant_id, name, lgd_code, languages[], ivr_number, timezone | `lgd_code` aligns with MoPR's Local Government Directory [S1] |
| `ward` | id, gp_id, number, name, landmark_icon | |
| `villager` | id, gp_id, ward_id, phone_hash, phone_enc, lang, channel_first, gender?, age_band?, literate?, created_at, deleted_at | Phone stored as a salted hash (lookup) + encrypted (follow-up); self-reported fields optional |
| `consent` | id, villager_id, purpose (intake / voice_share / outbound_calls / inclusion_q), granted, method, prompt_version, lang, channel, ts, evidence_ref | One row per purpose; withdrawals are new rows |
| `request` | id, gp_id, ward_id, villager_id, channel (app/ivr/assisted), audio_key, duration_s, transcript, lang_detected, translation, topic, object, urgency, summary_en, summary_local, confidence, engines{stt,translate,classify}, group_id, status, idempotency_key, audio_hash, created_at | The audio is the source of truth |
| `issue_group` | id, gp_id, ward_id, topic, object, title, urgency_median, distinct_people, status (open/on_agenda/decided/in_progress/done/deferred), first_at, last_at, linked_group_id | Scores are computed on read (or materialised) |
| `agenda_item` | id, group_id, meeting_date, question_local{lang:text}, voting_open, decision, decision_note, decided_at | |
| `vote` | id, agenda_item_id, villager_id, value (yes/no), channel, ts | Unique (agenda_item_id, villager_id) |
| `status_update` | id, group_id, template (ST-xx), note, audio{lang:key}, author_id, ts | |
| `delivery` | id, update_id, villager_id, channel (app/call/sms), state, attempts, ts | Hear-back SLA (M6) |
| `official` | id, gp_id or tenant_id, role, phone_hash, name, active | RBAC |
| `audit_log` | id, actor_id, action, entity, entity_id, before, after, ts, ip | Append-only |
| `event` | id, type, props (no PII), ts | Analytics (M-metrics) |

## 8. API (v1)

All endpoints are JSON over HTTPS. Officials authenticate with a session token (R1: PIN → session; R2: OTP → JWT, 12 h). Villager endpoints use a device token tied to the phone (R1: phone only; R2: OTP or missed-call verification).

| Method | Path | Purpose | Auth | Feature |
|---|---|---|---|---|
| GET | `/api/health` | Liveness and readiness (DB, queue, providers) | none | F21 |
| GET | `/api/prompts/:lang/manifest` | Prompt pack manifest (IDs, URLs, hashes) | none | F13 |
| POST | `/api/auth/villager` | `{phone, lang, ward}` → device token (R2: + OTP) | none | F2 |
| POST | `/api/consents` | `{purpose, granted, method, promptVersion}` | villager | F16 |
| POST | `/api/requests` | multipart `{audio, transcript?, topicPicture?, idempotencyKey}` → `{requestId, number, readback{slots}, crowd}` | villager | F3, F4 |
| POST | `/api/requests/:id/confirm` | `{confirmed: true}` / retry | villager | F4 |
| GET | `/api/me/updates?lang` | My requests and ward updates, with audio URLs | villager | F12 |
| GET | `/api/votes/open?lang` | Open agenda questions with audio | villager | F10 |
| POST | `/api/votes` | `{agendaItemId, value}` or `{agendaItemId, transcript}` | villager | F10 |
| DELETE | `/api/me` | Erase personal data (7-day SLA, async) | villager | F16 |
| GET | `/api/tts?lang&text` | Cached TTS (dynamic slots only) | internal or signed | F11, F13 |
| POST | `/api/ivr/webhook/missed-call` | Provider webhook → callback job [S27] | provider signature | F5 |
| POST | `/api/ivr/webhook/flow` | IVR step events (DTMF, recording URL) | provider signature | F5 |
| GET | `/api/admin/groups?ward&topic&status` | Ranked groups + score breakdown | sarpanch, secretary | F7, F8 |
| GET | `/api/admin/groups/:id` | Detail, clips (consented only), transcripts | sarpanch, secretary | F8 |
| POST | `/api/admin/groups/:id/merge`, `/split`, `/recategorise` | Secretary edits | secretary | F19 |
| POST | `/api/admin/agenda` | Add to agenda → opens voting | sarpanch, secretary | F9 |
| POST | `/api/admin/agenda/:id/decision` | Record decision | sarpanch | F9 |
| POST | `/api/admin/updates` | `{groupId, template, note}` → multilingual audio + deliveries | sarpanch, secretary | F11 |
| GET | `/api/admin/moderation` | Review queue | secretary | F17 |
| GET | `/api/admin/impact?from&to` | Metrics M1–M6, M12, M13 | sarpanch, secretary | F15 |
| GET | `/api/admin/export/agenda.pdf`, `/export/requests.csv` | Exports (no phone numbers) | secretary | F19 |
| GET | `/api/block/rollup` | Aggregates across GPs | block, district | F18 |
| POST | `/api/demo/reset` | Reset seed data | demo mode only | F20 |

**Errors:** `{error:{code, message_key}}`, where `message_key` maps to a VP prompt ID so the client always has something to play.

## 9. Missed-call and IVR integration (F5)
- **Inbound:** a missed call to the GP's virtual number → the provider fires a webhook (`CallFrom`, `CallSid`, `CallType=incomplete`) [S27] → enqueue a callback (dedupe the same caller within 2 min) → the provider places the outbound call with our flow URL.
- **Flow:** the provider fetches the next step (play prompt URLs, gather DTMF, record) from `/api/ivr/webhook/flow`, which drives the same state machine as the app (05 §5.2, VP-20 to VP-25).
- **Recording:** the provider recording URL is fetched server-side, then stored in our object storage. Saaras supports 8 kHz telephony audio [S17].
- **Outbound hear-back:** status updates trigger calls between 8 AM and 8 PM with up to 2 retries. Sender registration, templates and consent follow TRAI TCCCPR rules over DLT [S29]. Government-directed public-interest calls have a separate regime [S29], which is why we partner with the district or GP as the principal entity *(to be confirmed in R2)*.
- **Vendors:** Exotel or Knowlarity-type providers offer missed-call, IVR and outbound APIs [S27][S28]. Selection criteria: Indian data residency, webhook reliability, per-minute cost, DLT support, regional number availability.

## 10. Security, privacy and consent (F16, NFR-9, NFR-10)

| Control | Implementation |
|---|---|
| Legal basis | Consent under the DPDP Act, 2023 and Rules, 2025 [S16]: itemised notice in voice (VP-03), purpose-specific consent rows, withdrawal as easy as giving consent ("delete my data", press 8). *Final legal review before R2.* |
| Minimisation | No caste, religion, Aadhaar or location tracking. Optional self-reported gender, age band and literacy (VP-34). |
| Identity | Phone as a salted hash for lookup, plus encrypted with a KMS-managed key for follow-up. Masked in the UI (98xxxxxx21). |
| Voice data | Stored encrypted at rest. Clips shown to officials only if `voice_share` consent is granted. Signed, short-lived URLs (5 min). No public URLs. |
| Access | RBAC (villager, ward member, sarpanch, secretary, block, district, platform admin) + tenant isolation enforced in the query layer (T-F18.1). Least privilege. |
| Audit | Append-only audit log for every view of personal data, export, moderation and decision. |
| Retention | Audio: 12 months after group resolution, then deleted. Transcripts: anonymised after 24 months. Logs: 90 days *(policy proposal; confirm in R2)*. |
| Erasure | `DELETE /api/me` → personal data removed within 7 days. Aggregates kept. |
| Transport and hosting | TLS 1.2+, HSTS; production data hosted in Indian regions; backups encrypted. |
| AppSec | OWASP ASVS L2 target, dependency scanning, secrets only in the environment (never in the repo), rate limits, CSRF protection on dashboards, CSP headers. |
| Breach response | Incident runbook (§11): contain, assess, notify the Data Protection Board and affected principals as required under the DPDP Rules [S16]. |
| AI providers | Send audio and text only, never phone numbers or names. Prefer providers with Indian data processing. Keep a vendor register. |

## 11. Deployment and operations

| Topic | R1 (launch) | R2+ (production) |
|---|---|---|
| Runtime | Docker (node:20-alpine), `docker compose up` on :3000, no keys needed | Containers on an Indian-region cloud (managed Kubernetes or a PaaS), separate API and worker |
| Hosting | Render free web service (demo; sleeps after 15 min idle, ephemeral disk [S21]) | Always-on instances, autoscaling (min 2 replicas) |
| Data | JSON file (atomic writes) + local audio | Managed PostgreSQL + object storage + Redis queue |
| Config | `.env.example`: `SARVAM_API_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `ADMIN_PIN`, `PORT` | Secrets manager; per-tenant settings in the DB |
| Monitoring | `/api/health` | Uptime checks (1 min), metrics (latency, errors, provider fallbacks, `audio_fail`), log aggregation, alerting to on-call |
| Backups | n/a (seed data) | Nightly encrypted backups, 30-day retention, monthly restore drill (RPO 24 h, RTO 1 h) |
| CI/CD | GitHub → Render auto-deploy; unit tests | CI tests + lint + security scan; staging → production promotion; feature flags |

### 11.1 Ops runbook (excerpt)
| Alert | First response | Escalation |
|---|---|---|
| STT provider error rate > 5% for 5 min | Confirm the fallback is active (requests still flowing, flagged "listen only"); check provider status | Switch primary provider or region; inform GP secretaries if delayed > 2 h |
| `audio_fail` > 0.5% of plays | Check the CDN or prompt pack hash; roll back the last prompt deploy | Hotfix the pack; QA-21 rerun |
| IVR callbacks delayed > 2 min p95 | Check provider webhooks and queue depth; scale workers | Vendor escalation; post a notice in the SHG channel |
| Intake API 5xx > 1% | Roll back the last deploy; check the DB | Incident commander; status note to pilot GPs |
| Suspected data breach | Contain (rotate keys, revoke sessions), preserve logs | Legal/DPO; DPDP notification steps [S16] |

**Support model (R2):** a WhatsApp/phone helpline for secretaries (business hours), SHG facilitators as first-line support for villagers, and a weekly ops review of M9, M10 and M14.

## 12. Performance on 2G and small Android phones
- Villager PWA: vanilla JS + CSS, no web fonts (system and Noto via the OS), SVG sprite icons. **Shell ≤ 150 KB gzipped, prompt pack ≤ 1.5 MB per language (Opus ~16–24 kbps, typical prompt ≤ 30 KB)** *(targets)*.
- Service worker: cache-first for shell and prompts; network-first for data. Background sync for queued requests.
- Audio upload 16 kbps Opus: a 20 s clip ≈ 40 KB. Chunked upload with resume for weak links.
- Polling every 15 s on the dashboard (R1, 3 s in demo mode); Server-Sent Events from R2.
- Memory: no frameworks; DOM ≤ 1,500 nodes per screen; tested on a 2 GB RAM device *(assumption for the low-end target)*.

## 13. Testing strategy
| Level | Scope | Tooling |
|---|---|---|
| Unit | Classifier, grouping, ranking formula, metrics, consent logic | `node:test` |
| Contract | Provider adapters (Sarvam, OpenRouter, Ollama, telephony) with recorded fixtures | Mock servers |
| Integration | Pipeline end-to-end with no keys; with keys in CI nightly | Docker compose |
| E2E | 04 PRD §10 QA-01 to QA-33 on a real Android phone + desktop | Manual + Playwright (desktop) |
| Audio QA | Every prompt plays on 3 reference devices (low, mid, feature phone via IVR) | Checklist + `audio_fail` telemetry |
| Accessibility | Contrast, target sizes, ≤ 5 words, screen-reader labels | Axe + manual |
| Load (R3) | 100 requests/s burst per state, 10k concurrent dashboard sessions *(design target)* | k6 |
