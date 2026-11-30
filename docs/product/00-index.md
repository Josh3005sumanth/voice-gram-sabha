# 00 · Index, ID Registry & Sources

**Product:** Voice Gram Sabha: a voice-first civic participation service for Gram Panchayats
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Purpose:** The entry point to the product document set. It defines every shared ID and source once, so all documents stay aligned.

> **Positioning.** Voice Gram Sabha is built as a **production product for real panchayats**. The Scaler × Wispr Flow "India Runs on Voice" Round 2 submission (Mon 30 Nov 2026, 11:59 PM IST) is **Release 1, the launch milestone**, and not the end goal. Every document separates *Release 1 (launch / demo scope)* from *production scope*.

## 1. Document set

| # | Document | Question it answers | Key outputs |
|---|---|---|---|
| 00 | Index, ID Registry & Sources (this file) | Where is everything, and what do the IDs mean? | Shared IDs, source list |
| 01 | Problem & Solution | What problem, for whom, why it happens, and how we solve it | P1–P5, R1–R7, solution map |
| 02 | User Research & Personas | Who are the users, and what do they need? | U1–U7, N1–N12, constraints |
| 03 | User Journey Maps | How does each user's journey change, from today to the future? | Current vs. future journeys, flowcharts |
| 04 | PRD | What exactly do we build, in what order, and how do we know it works? | F1–F21 with MoSCoW priority, acceptance criteria, NFRs, Release 1 scope, QA plan T-xx |
| 05 | UX & Voice Spec | What does every screen look like, and what does every prompt say? | Screens, states, prompt scripts in English, Hindi and Telugu |
| 06 | Technical Spec | How is it built, run and secured? | Architecture, pipeline, data model, APIs, security, ops runbook |
| 07 | Success Metrics | How do we measure success? | M1–M15, targets, instrumentation |
| 08 | GTM, Pilot Plan & Risks | How do we launch, scale and sustain it, and what could go wrong? | Release phases with go/no-go criteria, cost model, partners, risk register |
| 09 | Traceability Matrix | Is everything aligned? | Problem → Root cause → Need → Persona → Feature → Test → Metric |

The combined PDF of all documents is `pdf/voice-gram-sabha-product-docs.pdf`.

## 2. ID registry

### 2.1 Problems (P)
| ID | Problem |
|---|---|
| P1 | Most villagers never raise their needs in the Gram Sabha (exclusion). |
| P2 | Needs aren't counted, grouped or prioritised, so the loudest voices set the agenda. |
| P3 | Villagers have no say in priorities between the few meetings. |
| P4 | There's no feedback loop: villagers rarely hear what was decided or done. |
| P5 | Officials lack structured, ward-level demand data for planning. |

### 2.2 Root causes (R)
| ID | Root cause |
|---|---|
| R1 | Participation is tied to one place and time (2–4 meetings a year, often on working days). |
| R2 | Social hierarchy and inhibition in the room; proxy participation. |
| R3 | Literacy barriers in text-based channels. |
| R4 | Device and data limits (feature phones, low personal phone access for women). |
| R5 | Language and dialect diversity. |
| R6 | No mechanism to count, group and rank requests. |
| R7 | No closed-loop communication of decisions and progress. |

### 2.3 Personas (U)
| ID | Persona | Role |
|---|---|---|
| U1 | Lakshmi, 58 | Non-literate widow, agricultural labourer, feature phone (shared) |
| U2 | Ramesh, 34 | Daily-wage construction labourer, basic Android phone, migrates seasonally |
| U3 | Sunitha, 26 | Young mother, SHG member, uses her husband's smartphone |
| U4 | Padma, 44 | Sarpanch (first term, reserved seat) |
| U5 | Anil, 31 | Panchayat secretary |
| U6 | K. Srinivasa Rao, 52 | Block official (Mandal Parishad Development Officer / BDO equivalent) |
| U7 | Meena, 38 | SHG community resource person / NGO field facilitator (secondary) |

### 2.4 User needs (N)
| ID | Need | Personas |
|---|---|---|
| N1 | Raise a need any time, from anywhere, in under a minute | U1, U2, U3 |
| N2 | Do it without reading or typing | U1, U3 |
| N3 | Speak in my own language or dialect | U1, U2, U3 |
| N4 | Use any phone, including a feature phone, with weak or no data | U1, U2 |
| N5 | Know I was heard and counted | U1, U2, U3 |
| N6 | Have a say in which needs come first | U1, U2, U3 |
| N7 | Hear back on decisions and progress | U1, U2, U3 |
| N8 | Raise needs privately and safely, and control my data | U1, U3 |
| N9 | Get a ranked, evidence-backed agenda quickly | U4, U5 |
| N10 | Tell everyone the outcome with little effort, in their language | U4, U5 |
| N11 | Get ward-level demand and inclusion data across panchayats | U6, U5 |
| N12 | Trust that the data is genuine (no fakes, no duplicates, no capture) | U4, U5, U6 |

### 2.5 Features (F), defined in 04 PRD
| ID | Feature | MoSCoW (production) | In Release 1? |
|---|---|---|---|
| F1 | Language choice by sound | Must | Yes |
| F2 | Onboarding: phone, ward, voice consent (OTP in production) | Must | Yes (OTP mocked) |
| F3 | One-tap voice capture (≤60 s) | Must | Yes |
| F4 | Spoken read-back, confirm or retry, spoken request number | Must | Yes |
| F5 | Missed-call and IVR channel for feature phones | Must | Simulated |
| F6 | Voice AI pipeline: STT → translate → classify | Must | Yes |
| F7 | Grouping and transparent ranking | Must | Yes |
| F8 | Sarpanch dashboard: ranked needs, filters, voice samples | Must | Yes |
| F9 | Agenda and meeting mode: add, run, record decision | Must | Yes |
| F10 | Voice voting (app and IVR) | Must | Yes (app); IVR simulated |
| F11 | Status updates turned into multilingual speech | Must | Yes |
| F12 | Hear-back: updates tab and outbound voice calls to raisers and voters | Must | Tab yes; calls simulated |
| F13 | Audio reliability layer (pre-recorded prompts, audio unlock, fallbacks) | Must | Yes |
| F14 | Low-bandwidth and offline capture (PWA, queued upload) | Must | Yes |
| F15 | Impact and inclusion analytics | Should | Yes (basic) |
| F16 | Privacy, consent and data rights (DPDP) | Must | Yes (core) |
| F17 | Integrity and moderation (one person, one count; spam; abuse) | Must | Yes (core) |
| F18 | Multi-panchayat tenancy, roles, onboarding, block roll-up | Must (production) | Partial (single tenant, roles) |
| F19 | Secretary workspace: review, recategorise, merge, split, export | Should | Yes (basic) |
| F20 | Demo mode, seed data, zero-key boot | Must (Release 1) | Yes |
| F21 | Observability, backups and admin operations | Must (production) | Health check only |

### 2.6 Metrics (M), defined in 07
| ID | Metric | Family |
|---|---|---|
| M1 | Reach: distinct villagers raising needs vs. meeting speakers | Reach |
| M2 | Women's share of raisers | Inclusion |
| M3 | Share of raisers self-reporting they can't read | Inclusion |
| M4 | Agenda conversion: share of the top-5 ranked issues on the agenda | Action |
| M5 | Resolution: share of agenda items resolved within 90 days | Action |
| M6 | Median time from request to first spoken update | Speed |
| M7 | Trust: "the panchayat listens to me" (before and after) | Trust |
| M8 | Time to record a need, and task success with no reading | Usability |
| M9 | Intake-to-dashboard latency (p95) | Performance |
| M10 | Prompt playback success (zero silent failures) | Reliability |
| M11 | Classification accuracy (topic and ward) | Quality |
| M12 | Vote participation rate | Action |
| M13 | Feature-phone (IVR) share of requests | Inclusion |
| M14 | Service availability and zero lost requests | Reliability |
| M15 | Running cost per panchayat per month | Sustainability |

### 2.7 Acceptance tests (T)
Tests are named **T-Fx.y** (for example, T-F4.2 is the 2nd acceptance test of F4). They're defined with each feature in 04 PRD §6, and the end-to-end QA checklist is in 04 PRD §10.

## 3. Sources (shared across all documents)

All figures in this document set come from the sources below. Anything we've estimated or assumed is marked *estimate*, *assumption* or *hypothesis* where it appears.

| ID | Source | Used for |
|---|---|---|
| S1 | Ministry of Panchayati Raj, *Annual Report 2024-25*: https://cdnbbsr.s3waas.gov.in/s316026d60ff9b54410b3435b403afd226/uploads/2025/02/20250219868964551.pdf | 2,55,397 village panchayats (31.12.2024); ~2.6 lakh panchayats, 31.5 lakh elected representatives, ~46% women; eGramSwaraj adoption |
| S2 | Govt. of Tamil Nadu, RD&PR, "Grama Sabha": https://tnrd.tn.gov.in/panchayatraj_inst/grama_sabha.html | At least 4 meetings a year on fixed days; quorum; one-third women in quorum |
| S3 | Tamil Nadu Grama Sabha Rules, 1998 (G.O. 150): https://www.tnrd.tn.gov.in/Pt_Raj/linkfiles/go_rd_150_98_pg039.pdf | Meetings held on official working days |
| S4 | PIB (MoPR), "Strengthening of Gram Panchayats", 30 Nov 2021: https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1776469 | "Poor attendance and poor representation"; Aug 2021 advisories |
| S5 | *Yojana*, Nov 2021, "Making Gram Sabhas Vibrant" (Sunil Kumar), summary: https://www.civilsdaily.com/yojana-archive-making-gram-sabhas-vibrant/ | Known failures; 2–4 meetings a year; recommendations incl. convenient timings, Action Taken Reports, digital participation |
| S6 | Besley, Pande & Rao (2005), *JEEA* 3(2-3): https://vijayendrarao.org/papers/participation.pdf | 20% of households had ever attended a Gram Sabha; 75% of villages had a meeting in the past year |
| S7 | World Bank WPS 7416, "Oral Democracy and Women's Oratory Competency in Indian Village Assemblies": https://documents1.worldbank.org/curated/en/525821467998531383/pdf/WPS7416.pdf | About 83 attendees per meeting on average, about one third of them women |
| S8 | Lok Sabha Unstarred Q. 5178, 3 Apr 2023: https://sansad.in/getFile/loksabhaquestions/annex/1711/AU5178.pdf | Census 2011 rural literacy 67.77%, rural female 57.93% |
| S9 | PIB, "Literacy for All", 29 Sep 2026: https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2316357 | PLFS 2025: rural literacy (7+) 77.4%; rural female 70.3% |
| S10 | NFHS-5 India Fact Sheet (IIPS & ICF), indicator 123: https://rchiips.org/nfhs/NFHS-5Reports/NFHS-5_INDIA_REPORT.pdf | Women with a mobile phone they themselves use: rural 46.6%, urban 69.4% |
| S11 | Moneycontrol, 16 Apr 2026 (citing Counterpoint): https://www.moneycontrol.com/technology/ai-driven-chip-crunch-strong-dollar-to-delay-india-s-feature-phone-to-smartphone-transition-article-13890540.html | Over 220 million feature-phone users *(industry estimate)* |
| S12 | TRAI Press Release 140/2026: https://www.trai.gov.in/sites/default/files/2026-10/PR_No140of2026.pdf; TRAI *Yearly Performance Indicators 2025-26*: https://www.trai.gov.in/sites/default/files/2026-10/YIR_05102026.pdf | Rural tele-density 61.30%; 560.16 million rural telephone subscribers (Sep 2026); 440.87 million rural internet subscribers (Mar 2026) |
| S13 | Census of India 2011, Language (C-16), Paper 1 of 2018: https://censusindia.gov.in/nada/index.php/catalog/42561/download/46089/C-16_Languages_2011.pdf | 19,569 raw mother tongues; 121 languages; 22 scheduled |
| S14 | PIB, "Meri Panchayat App… WSIS Champion Award 2025", 21 Jul 2025: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2146516 | Meri Panchayat features; 12+ languages; 2.65 lakh GPs; about 950 million rural residents |
| S15 | PIB, "AI Boost for Panchayats… SabhaSaar", 14 Aug 2025: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2156248 | AI minutes from meeting recordings; Bhashini; 13 languages |
| S16 | PIB, "DPDP Rules, 2025 Notified", 17 Nov 2025: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655 ; Gazette G.S.R. 846(E): https://egazette.gov.in/WriteReadData/2025/267647.pdf | DPDP Act 2023 operational; phased commencement |
| S17 | Sarvam AI docs, Saaras v4 and Bulbul: https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras , https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul | STT for 22 Indian languages + English, 8 kHz telephony, 30 s REST limit; TTS in 11 languages, 2,500 chars per request |
| S18 | MDN, `getUserMedia()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia | Microphone needs a secure context (HTTPS or localhost) |
| S19 | Chromium, Autoplay policy: https://www.chromium.org/audio-video/autoplay/ | Audio is blocked until the user taps or clicks |
| S20 | MDN, Using the Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API ; W3C Web Speech API draft: https://webaudio.github.io/web-speech-api/ | Chrome recognition may be server-based (no offline); available voices depend on the browser and device |
| S21 | Render docs, Free instances: https://render.com/docs/free | Spins down after 15 min idle, about 1 min to spin up, ephemeral filesystem |
| S22 | OpenRouter, Limits: https://openrouter.ai/docs/api_reference/limits | Free models: 20 requests/min; 50/day (<10 credits purchased) or 1,000/day |
| S23 | MoPR, Report of the Advisory Committee on … Eliminating Proxy Participation, Vol. I, 2025: https://cdnbbsr.s3waas.gov.in/s316026d60ff9b54410b3435b403afd226/uploads/2025/09/202509241727574699.pdf | Proxy participation by women representatives is a recognised issue |
| S24 | Scaler × Wispr Flow livestream, "Build Your Hackathon Prototype LIVE" (Rahul Mathur): https://www.youtube.com/watch?v=zcuAyQ0ZbEg | What judges value in voice products: texture, latency, cost; focus on the use case |
| S25 | Josh Sumanth Veluri, Round 1 submission (internal, `round1-submission.md`) | Original problem, build spec, pilot metrics |
| S26 | Constitution of India, Art. 243(b), 243A: https://www.indiacode.nic.in/ (Constitution, Part IX) | Gram Sabha's legal definition and powers |
| S27 | Exotel Developer Docs, Missed Call Solution: https://developer.exotel.com/docs/call-support/call-features/missed-call | Missed-call webhook (Passthru) and callback API |
| S28 | Knowlarity, Missed Call Solutions: https://www.knowlarity.com/voice/missed-call-solutions | Alternative telephony vendor: missed call, IVR, outbound |
| S29 | TRAI TCCCPR (Amendment) Regulations, 12 Feb 2025: https://www.trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf | Rules for service and government voice calls over DLT; consent rules for outbound calls |
| S30 | Sarvam AI, API pricing: https://www.sarvam.ai/api-pricing | STT ₹0.49/min; Bulbul v3 TTS ₹3.00 per 1,000 chars (pay as you go); ₹100 free credits |
| S31 | Exotel, Business Phone System pricing: https://exotel.com/pricing/business-phone-system/ ; Pricing FAQ: https://developer.exotel.com/docs/faqs/pricing-plans | Plan bundles and credits; per-minute rates not published (quoted per plan) |

## 4. Change log
| Version | Date | Change |
|---|---|---|
| v1.0 | 29 Nov 2026 | First complete document set (00–09). Production framing, with Release 1 as the hackathon launch milestone. |
