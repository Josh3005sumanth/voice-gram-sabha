# 08 · Go-to-Market, Pilot Plan, Sustainability & Risks

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Read with:** 04 PRD (releases), 07 Metrics (gates), 06 (ops), 09 (traceability)

## 1. Strategy in one paragraph

We go **government-aligned and partner-led**. The buyer is the **state or district Panchayati Raj administration** (or a CSR or philanthropic funder on its behalf). The users are villagers and panchayat functionaries. Distribution runs through **trusted local intermediaries**: SHG federations, NGOs, anganwadi and ASHA workers, and the Gram Sabha itself. We start with a tightly measured 3-GP pilot, prove the metrics in 07, and then scale district by district. We aim to integrate with the government's own platforms (eGramSwaraj, Meri Panchayat, SabhaSaar) rather than compete with them [S1][S14][S15].

## 2. Release phases and go/no-go criteria

| Phase | Scope | Duration *(plan)* | Go/no-go criteria to move on |
|---|---|---|---|
| **R1 Launch** | Public web release + demo (hackathon Round 2, 30 Nov 2026) | Done by 30 Nov 2026 | All L1–L6 (07 §4) pass; QA-01 to QA-33 green on a real Android phone + desktop |
| **R2 Pilot** | 3 GPs in one district (Telangana preferred: Telugu + Hindi; author is based in Hyderabad), real IVR, OTP, PostgreSQL, consent and retention, outbound calls | 12 weeks | M8 < 30 s; M10 ≥ 99.5% with 0 silent; M14 0 lost; ≥ 300 distinct raisers across 3 GPs *(target)*; M2 ≥ 35%; M4 ≥ 50%; no privacy incident; sarpanch NPS ≥ 30 *(target)* |
| **R3 District** | All GPs in 1 district (onboarding wizard, block roll-up, 2 more languages, on-call ops) | 6 months | M2 ≥ 40%; M6 ≤ 7 days; M15 within ±20% of model; district MoU and funding for year 2 |
| **R4 State** | State rollout; integration with state systems and (subject to approval) MoPR platforms | 12–18 months | State order or multi-year funding; independent evaluation shows impact on M1–M7 |

**Kill or pivot triggers:** M1 below 2× meeting speakers after 60 days in all 3 pilot GPs; M10 silent failures recurring after fixes; or sarpanches refusing to use the agenda (M4 < 20%). Any of these leads to a structured review: redesign the channel (for example, SHG-assisted recording first) or narrow the use case.

## 3. Pilot plan (R2, 12 weeks)

| Week | Activities | Owner | Output |
|---|---|---|---|
| 0 | District approval and MoU; select 3 GPs (one large, one small, one with low women's participation); ethics and consent review; telephony and DLT setup [S29] | Josh + district PR dept. | Signed MoU, GP list |
| 1–2 | **Field research** (02 §1): 15–20 interviews; usability tests of prompts on feature phones; record prompt packs with local voices; baseline M1 (speakers at the last Gram Sabha), M7 (trust survey) | Josh + NGO partner | Research report, final prompt pack |
| 3 | GP onboarding: wards, landmark icons, IVR number, posters; train sarpanch, secretary and 2 SHG facilitators per GP (2 h each) | Josh + SHG CRPs | Trained staff, posters up |
| 4 | **Soft launch**: SHG meetings demo the missed-call flow; anganwadi and ASHA spread the word; announce at the Gram Sabha | SHG CRPs | First 100 requests *(target)* |
| 5–8 | Run: weekly review of M-metrics; fix top 3 issues weekly; secretary review queue | Josh | Weekly dashboard |
| 8–9 | **Gram Sabha #1 with the ranked agenda**; meeting mode; decisions; spoken updates | Sarpanch | M4, M6 data |
| 10–11 | Follow-up updates; resolution tracking; repeat survey (M7) | Secretary | M5, M7 data |
| 12 | Evaluation report vs. go/no-go criteria; decision on R3 | Josh + district | Go/no-go memo |

## 4. Distribution and adoption

| Channel | Tactic | Reaches | Cost |
|---|---|---|---|
| **SHG meetings** | Facilitator plays a 60-second demo on speaker phone; members try the missed call together | U1, U3 (women) | Facilitator time |
| **Gram Sabha and ward meetings** | Sarpanch announces "Give a missed call to tell the panchayat your need" | All villagers | Free |
| **Wall painting + posters** | Large number, phone and mic icons, no text required; at the handpump, ration shop and anganwadi | U1, U2 | Low |
| **Anganwadi and ASHA workers** | Mention it during home visits; help with first use (the villager still speaks and consents themselves) | U3, elderly | Partner time |
| **Audio jingle** | 20 s jingle for the village announcement system (*dappu* or auto-rickshaw announcements, where used) | Everyone | Low |
| **Proof loop** | Every spoken update ends with "Raise your need anytime: give a missed call" | Repeat use | Free |

**Adoption funnel:** aware → first call → consented → request confirmed → heard back → repeat or vote. Each step is instrumented (07 §5).

## 5. Partnerships

| Partner | Role | What they get | Stage |
|---|---|---|---|
| District / State Panchayati Raj Department | Sponsor, approval, data owner, principal entity for outbound calls | Evidence-based Gram Sabhas, inclusion data | R2 MoU |
| SHG federations / NRLM structures *(to engage)* | Distribution and trust; facilitators | Women's voices on the agenda | R2 |
| NGOs working on local governance | Field research, training, evaluation | Tooling for their programmes | R2 |
| Telephony vendor (Exotel or Knowlarity-type) [S27][S28] | Missed call, IVR, outbound calls | Volume | R2 |
| Sarvam AI [S17] | Indic STT, translation, TTS | Public-good use case | R1+ |
| MoPR / NIC platforms (eGramSwaraj, Meri Panchayat, SabhaSaar) [S1][S14][S15] | Integration: push the ranked agenda and decisions into existing records; link from Meri Panchayat | Citizen-demand data into plans | R4 *(subject to approval; exploratory)* |
| Academic evaluator | Independent impact evaluation | Research data (anonymised) | R3 |

## 6. Cost model (per GP per month)

All figures are **estimates** for planning, using published list prices where they exist and stated assumptions otherwise. They will be replaced with vendor quotes in R2.

**Published unit prices (Sarvam, pay-as-you-go [S30]):** STT ₹0.49/min; Bulbul v3 TTS ₹3.00 per 1,000 characters. **Telephony:** Exotel lists plan bundles (for example, ₹19,999 for 11 months with 2 virtual numbers and 9,500 credits, at 1 credit = ₹1) but doesn't publish per-minute rates [S31]. We **assume ₹1.00 per connected minute** for outbound and IVR, to be confirmed by quote.

**Volume assumptions (pilot GP):** 300 requests/month, average 25 s of audio; 30% via IVR; 20 status updates/month in 3 languages; hear-back calls to IVR raisers and voters (about 300 call-minutes/month); shared infrastructure across 100 GPs at district scale.

| Cost line | Calculation | ₹ / GP / month *(estimate)* |
|---|---|---|
| STT (Saaras) | 300 × 25 s = 125 min × ₹0.49 | 61 |
| Translation (second pass, conservative) | 125 min × ₹0.49 | 61 |
| TTS, dynamic only | (300 read-backs × 60 chars) + (20 updates × 3 langs × 150 chars) = 27k chars × ₹3/1k | 81 |
| LLM refinement | Keyword engine + self-hosted or free model | 0–50 |
| Telephony: IVR callbacks | 90 calls × 2 min × ₹1.00 *(assumed)* | 180 |
| Telephony: hear-back calls | 300 min × ₹1.00 *(assumed)* | 300 |
| Virtual number (shared at district level, menu selects the GP) | Amortised | 20 |
| Hosting, DB, storage, monitoring (shared) | ₹15,000/month district stack ÷ 100 GPs *(assumption)* | 150 |
| **Total** | | **≈ 850–900** |

**Insights:** (1) Telephony is about 55% of the cost, so app-first users, batched updates and missed-call callbacks only when needed are the main levers. (2) AI costs are small (≈ ₹200) because fixed prompts are pre-recorded and only dynamic slots use TTS. (3) Around **₹10,000–11,000 per GP per year** *(estimate)* is the planning number for funders (M15). Field support (facilitator stipends, training) is budgeted separately.

## 7. Sustainability and funding

| Model | Description | Fit | Status |
|---|---|---|---|
| **State / district PR department subscription** | Per-GP annual fee from the state or district IT or capacity-building budget (candidate: Rashtriya Gram Swaraj Abhiyan capacity-building components, *eligibility to be validated*) | Best long-term fit | R3 target |
| **CSR funding** | Companies fund districts as a rural development or governance project *(eligibility under CSR rules to be validated by the funder)* | Pilot and scale bridge | R2–R3 |
| **Philanthropy / grants** | Civic-tech and governance foundations fund the pilot and evaluation | Pilot | R2 |
| **Open-source core + managed service** | Core stays open (MIT); we run hosting, IVR, ops and training as a paid service | Transparency, trust, low lock-in | From R1 |

**What we won't do:** ads, selling data, or charging villagers anything (missed calls are free to callers [S27]).

## 8. Onboarding a new GP (target < 30 min of setup + 2 h of training)

1. Create the GP in the tenant tree; enter the LGD code [S1]; choose languages (order for the VP-20 menu).
2. Add wards with landmark icons; import ward-to-village mapping if available.
3. Add officials (sarpanch, secretary, ward members) with phone numbers and roles; send OTP invites.
4. Assign the IVR number or district number + GP menu option; test the call.
5. Generate posters and wall-painting artwork with the number and icons (Telugu/Hindi/English).
6. Train: sarpanch (ranked needs, meeting mode, updates), secretary (review, merge, export, status), SHG facilitators (demo script, consent, support).
7. Go-live checklist: test request from 3 phones (feature phone, Android, shared phone), test vote, test update, check the hear-back call.

## 9. Localisation process (new language or dialect, ≤ 3 weeks)

| Step | Activity | Gate |
|---|---|---|
| 1 | Translate the VP and ST scripts (05 §5) with a native translator | Glossary of civic terms agreed |
| 2 | **Dialect review** with 5+ villagers from the target area (do they understand every prompt the first time?) | ≥ 90% understood *(target)* |
| 3 | Studio-record with a local voice artist (warm, middle-aged voice tested with villagers); normalise to −16 LUFS | QA listening pass |
| 4 | Add yes/no/skip lexicon and ward and landmark names; extend keyword classifier vocabulary | Classifier test set ≥ 85% |
| 5 | Verify STT and TTS coverage (Saaras covers 22 Indian languages; Bulbul TTS covers 11 [S17]). For languages without TTS, dynamic slots fall back to recorded generic phrases. | Coverage matrix |
| 6 | Pilot with 20 users; fix; publish the pack (versioned, hashed) | M10 = 0 silent |

## 10. Support and operations

- **Villagers:** SHG facilitators are first-line; "press 0 to hear how to use this" in the IVR; all help is in voice.
- **Officials:** WhatsApp + phone helpline in business hours; video tutorials in Telugu and Hindi; monthly refresher.
- **Ops:** on-call rota from R3; runbook in 06 §11.1; weekly metrics review; monthly prompt-quality review (listen to 20 random sessions, with consent).

## 11. Risks, ethics and mitigations

| # | Risk | Likelihood | Impact | Mitigation | Owner / metric |
|---|---|---|---|---|---|
| K1 | **Elite capture**: influential people mobilise many phones to push their issue | Medium | High | One person = one count; spike detection and review badge (F17); show ward and inclusion mix per group; ranking is transparent and published; sarpanch decides in the open Gram Sabha | F7, F17 · guardrail "top 5% phones < 15%" |
| K2 | **Fake or spam requests**, bots, prank calls | Medium | Medium | OTP / caller ID; rate limits; duplicate audio hash; moderation queue; GP-only numbers | F17 · spam < 5% |
| K3 | **Privacy breach / voice exposure** (shared phones, gossip, retaliation) | Low–medium | High | No public display; masked phones; clip sharing only with consent; shared-device mode (nothing left on the phone); encryption; audit; DPDP-aligned retention and erasure [S16] | F16 · 0 incidents |
| K4 | **Uninformed consent** (non-literate users, assisted onboarding) | Medium | High | Consent in voice, in their own language, in plain words (VP-03); separate consent per purpose; easy withdrawal; facilitators trained never to consent on someone's behalf | F2, F16 · deletion rate guardrail |
| K5 | **Misclassification / mistranscription** (dialects, code-mixing, noise) | High (early) | Medium | Original audio always available; confidence thresholds; secretary review; generic read-back when unsure; labelled test set; Saaras dialect and telephony support [S17] | F6, F19 · M11 |
| K6 | **Voice failure on real devices** (repeat of the Round 1 issue) | Medium | **Critical** | Pre-recorded prompts, audio unlock, confirmed playback, fallback chain, `audio_fail` telemetry, device QA matrix (06 §2, §5) | F13 · M10 = 0 silent |
| K7 | **Exclusion persists**: women without phones (46.6% of rural women have their own phone [S10]) | High | High | Shared-phone mode; SHG-assisted sessions; anganwadi help; measure M2 and act if it falls below 35% | M2, M13 |
| K8 | **Expectation gap**: needs raised but no funds, so trust falls | High | High | Honest status phrases (ST-07 deferred, with reason); show what was decided and why; focus updates on decisions, not promises | F11 · M7 |
| K9 | **Political misuse** (data used for campaigning; retaliation against wards) | Low–medium | High | Data owned by the GP under the MoU; no export of personal data; block view is aggregates only; audit logs; neutral status templates | F16, F18 |
| K10 | **Telephony compliance** (unsolicited calls, DLT) | Medium | Medium | Consent for outbound calls; principal entity = GP or district; registered templates; calling-hours policy [S29] | F12 |
| K11 | **Vendor / free-tier dependency** (rate limits, price changes, outages) | Medium | Medium | Provider abstraction; keyword fallback; self-hostable LLM; cache TTS; vendor register; multi-vendor telephony | F6, F21 · M15 |
| K12 | **Secretary capacity** (extra workload) | Medium | Medium | Exports replace manual minutes; review queue limited to low-confidence items; time saved is tracked | F19 |
| K13 | **Launch-day demo failure** (cold start, mic permission, network) | Medium | High (R1) | Warm-up ping; deployed HTTPS URL; demo mode with seed data; recorded backup video; QA-33 | F20 · L1–L6 |

### 11.1 Ethics commitments
1. **Assistive, not decisive.** AI ranks and summarises. Humans in the open Gram Sabha decide.
2. **Transparency.** The ranking formula is published and every rank is explained.
3. **Do no harm.** No collection of caste or religion; aggregates only above 5 people; no public naming.
4. **Dignity in voice.** Respectful register, local voices, no robotic prompts for fixed messages.
5. **Accountability.** Audit logs, a grievance contact in voice, and an independent evaluation before state scale.
