# 02 · User Research & Personas

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Read with:** 01 Problem & Solution (P, R), 03 Journeys, 09 Traceability

## 1. Research approach and honesty statement

| Track | What we did / will do | Status |
|---|---|---|
| **Desk research** | Government data (MoPR, Census, PLFS, NFHS-5, TRAI) and peer-reviewed studies of Gram Sabha participation [S1–S13] | **Done.** It's the basis for this document. |
| **Product teardown** | Meri Panchayat [S14], SabhaSaar [S15], eGramSwaraj [S1], grievance helplines | **Done** (from published features). |
| **Prototype learnings** | Round 1 prototype tested by the author on his own Android phone | **Done.** Key finding: prompts didn't play on a real phone, and flows felt unreliable (see 06 §2). |
| **Field research (primary)** | 15–20 contextual interviews across 3 pilot panchayats: villagers (at least half women, at least a third non-literate), 3 sarpanches, 3 secretaries, 2 block officials, 2 SHG facilitators. Includes usability sessions on real feature phones and low-end Android phones. | **Planned**, Pilot phase, weeks 1–2 (see 08). |

> **Personas U1–U7 are research-informed archetypes**, built from the cited secondary data and the Round 1 problem framing [S25]. They aren't real people, and their details are illustrative. Each persona has a **validation question** that the field research will confirm or overturn.

## 2. Segments

| Segment | Personas | Role in product | Size signal (cited) |
|---|---|---|---|
| **Villagers (primary)** | U1, U2, U3 | Raise needs, vote, hear back | About 950 million rural residents across about 2.65 lakh GPs (MoPR figure via [S14]) |
| **Panchayat leadership** | U4 | Prioritise, decide, communicate | About 31.5 lakh elected representatives, about 46% of them women [S1] |
| **Panchayat administration** | U5 | Keep records, moderate, report | One secretary per GP or GP cluster *(varies by state; assumption)* |
| **Block and district officials** | U6 | Plan, monitor, allocate | 6,742 intermediate panchayats, 665 district panchayats [S1] |
| **Intermediaries (secondary)** | U7 | Onboard villagers, build trust | SHG networks *(scale not cited here)* |

## 3. Personas

### U1 · Lakshmi, 58: "I know what my ward needs. Nobody asks me."
| | |
|---|---|
| **Context** | Widow, agricultural labourer, Ward 3 of a Telangana village. Speaks a Telangana dialect of Telugu and understands some Hindi. **Can't read or write.** |
| **Device** | Shares a basic keypad phone with her son, who works in town for part of the week. She can answer calls and dial saved numbers. |
| **Connectivity** | Voice calls work. No mobile data. |
| **Today** | The handpump near her house has been broken for two months. She has never spoken at a Gram Sabha. Meetings are on working days, and she'd lose a day's wage. She doesn't feel it's "her place" to speak in front of the men who dominate the meeting. |
| **Goals** | Get water close to home. Have her pension delay noticed. |
| **Frustrations** | Written notices. Being sent from office to office. Nobody ever tells her what happened. |
| **Needs** | N1, N2, N3, N4, N5, N7, N8 |
| **Design implications** | Missed-call flow (F5) with **pre-recorded Telugu prompts** (F13). Keypad and voice answers. Spoken request number (F4). Outbound voice update (F12). No text at all. |
| **Evidence anchor** | Rural female literacy 57.93% (Census 2011) [S8]. Only 46.6% of rural women have a phone they themselves use [S10]. |
| **Validation question** | Will she give a missed call to an unknown number and stay on the callback? What first words make her trust it? |

### U2 · Ramesh, 34: "If I go to the meeting, I lose ₹500."
| | |
|---|---|
| **Context** | Daily-wage construction labourer. Can read a little Telugu and Hindi. Migrates to the city for work in some seasons. |
| **Device** | Low-end Android phone (2–3 GB RAM *(assumption)*), small screen, often on 2G or patchy 4G, small data pack. |
| **Today** | The road to his ward floods every monsoon. He has raised it informally with the ward member, and nothing has happened. |
| **Goals** | Get the road fixed. Raise issues without losing a day's wage, including when he's away. |
| **Frustrations** | Apps that need big downloads or many steps. OTP flows that fail. Meetings during working hours. |
| **Needs** | N1, N3, N4, N5, N6, N7 |
| **Design implications** | Light PWA (F14), at most about 150 KB on first load *(target)*, with queued upload that works offline. One-tap record (F3). Vote from anywhere (F10). |
| **Evidence anchor** | Only 20% of surveyed households had ever attended a Gram Sabha [S6]. Meetings are held on working days [S3]. |
| **Validation question** | Does he trust that a phone submission "counts" as much as speaking in the meeting? |

### U3 · Sunitha, 26: "The anganwadi has no water. Who do I tell?"
| | |
|---|---|
| **Context** | Mother of two, SHG member, studied to class 8. Comfortable with voice notes on WhatsApp. Reads slowly. |
| **Device** | Uses her husband's smartphone in the evenings. |
| **Today** | Raises issues only through the SHG leader, if at all. Worries about her husband or neighbours hearing what she reports. |
| **Goals** | Child-health and anganwadi issues get attention. Privacy. |
| **Needs** | N1, N2, N3, N5, N6, N7, **N8** |
| **Design implications** | Private submission (F16). Nothing she sent stays visible on the shared phone after it's sent (local history is off by default on shared devices). Request number spoken, not shown. SHG-assisted onboarding (U7). |
| **Evidence anchor** | Vulnerable villagers hesitate to speak because of their financial and social standing [S5]. |
| **Validation question** | Is "nothing stays on the phone" enough reassurance, or does she need a callback to her own number only? |

### U4 · Padma, 44: Sarpanch. "I want to show my decisions are fair."
| | |
|---|---|
| **Context** | First-term sarpanch on a reserved seat. Graduate. Busy, and under pressure from influential families. Uses a smartphone for WhatsApp and YouTube, and a laptop at the panchayat office. |
| **Today** | Builds the agenda from walk-ins, ward members and memory. Gets accused of favouring some wards. |
| **Goals** | A defensible, ranked agenda. Showing results. Getting re-elected on delivery. |
| **Frustrations** | No data. Long meetings dominated by a few people. Paperwork. |
| **Needs** | N9, N10, N12 |
| **Design implications** | Ranked dashboard with **explainable** scores and real voice clips (F7, F8). One-click agenda (F9). Updates that take seconds to send and are turned into speech in every language (F11). Integrity signals (F17). |
| **Evidence anchor** | About 46% of elected representatives are women [S1]. Proxy participation is a recognised issue [S23], so the product must give **her** direct control (personal login, audit log). |
| **Validation question** | Will she accept a ranking that may contradict influential voices? What does she need to defend it in the meeting? |

### U5 · Anil, 31: Panchayat secretary. "Give me less typing, not more."
| | |
|---|---|
| **Context** | Government employee who may cover more than one GP *(varies by state)*. Comfortable with eGramSwaraj and Excel. |
| **Today** | Keeps registers and minutes by hand, then re-enters them into portals. |
| **Goals** | Clean data. Fast minutes. Simple reports for the block. |
| **Needs** | N9, N10, N11, N12 |
| **Design implications** | Review queue: recategorise, merge, split, flag spam (F19, F17). Export agenda and minutes as PDF and CSV (F19). Work status updates (F11). Inclusion dashboard (F15). |
| **Validation question** | Which exports match his state's formats and eGramSwaraj fields? |

### U6 · K. Srinivasa Rao, 52: Block official. "Show me where the need is."
| | |
|---|---|
| **Context** | Oversees dozens of GPs. Reviews development plans and fund use. |
| **Goals** | Spot under-served wards and groups. Plan convergence of schemes. |
| **Needs** | N11, N12 |
| **Design implications** | Read-only block roll-up of top needs, inclusion and resolution times (F18, F15). No personal data, only aggregates. |
| **Validation question** | Which decisions would he actually change based on this data? |

### U7 · Meena, 38: SHG community resource person (secondary)
| | |
|---|---|
| **Context** | Trusted by women in several villages. Runs SHG meetings. |
| **Role** | Introduces the missed-call number. Helps with first use and consent. Gathers feedback. |
| **Needs** | Simple scripts, a printed poster with the number and icons, and a way to see that people from her SHGs are being heard (aggregates only). |
| **Design implications** | Assisted onboarding mode (the villager still speaks and consents in their own voice; F2, F16). Posters and audio jingles (see 08). |

## 4. Constraint matrix (design inputs)

| Constraint | U1 | U2 | U3 | U4 | U5 | U6 | Product response |
|---|---|---|---|---|---|---|---|
| **Literacy** | None | Low | Low–medium | High | High | High | Villager flows need zero reading (F1, F4, F13). Dashboards use text plus icons. |
| **Device** | Feature phone, shared | Low-end Android | Shared smartphone | Smartphone and laptop | Desktop | Desktop | IVR (F5). Light PWA (F14). Responsive dashboard (F8). |
| **Connectivity** | Voice only | 2G or patchy 4G | Wi-Fi or 4G in the evenings | Office broadband | Office broadband | Office broadband | No data needed for IVR. Queued upload. 16 kbps audio. |
| **Language** | Telugu (dialect) | Telugu, Hindi | Telugu | Telugu, English | Telugu, English | Telugu, English | Speak any supported language. Officials see translation plus original audio (F6). |
| **Time** | Evenings only | Breaks, evenings | Evenings | Fragmented | Office hours | Office hours | Under 30 s to raise a need (M8). Asynchronous everything. |
| **Trust** | Low in institutions | Medium | Medium | Wants evidence | Wants clean data | Wants aggregates | Spoken request number, hear-back, transparent ranking, SHG partners. |
| **Privacy** | Shared phone | Personal | **Shared phone** | Public figure | Official | Official | No caller details shown to the public. Shared-device mode. Role-based access (F16). |
| **Disability** | Weak eyesight *(illustrative)* | None | None | None | None | None | Audio-first, high contrast, 48 px+ targets. Keypad works without looking. |

## 5. Jobs to be done

| Persona | When… | I want to… | So I can… |
|---|---|---|---|
| U1 | the handpump breaks | tell the panchayat by speaking, from home | get water close by again |
| U2 | I'm at work far away | raise and vote on village needs | have a say without losing wages |
| U3 | my children's anganwadi lacks something | report it privately | protect my children without social risk |
| U4 | a Gram Sabha is coming up | see the village's real priorities with evidence | run a fair, short, defensible meeting |
| U5 | requests pour in | clean, group and export them quickly | produce the agenda and minutes without retyping |
| U6 | I plan block budgets | see unmet demand by ward and group | target funds where need is highest |

## 6. Key insights driving design (with confidence level)

| # | Insight | Confidence | Source |
|---|---|---|---|
| I1 | Attendance, not awareness, is the bottleneck: over 50% had heard of the Gram Sabha, only 20% had ever attended. | High (published survey) | [S6] |
| I2 | Women are under-represented in the room (about one third of attendees) and under-heard. | High | [S7][S5] |
| I3 | A text-first or smartphone-only channel excludes a large share of rural women. | High | [S8][S9][S10] |
| I4 | Officials want evidence they can defend publicly. | Medium (to validate) | [S5] "absence of a coherent agenda"; persona hypothesis |
| I5 | Hearing back is what turns a one-time submitter into a repeat participant. | Hypothesis | Measured by M6, M7 |
| I6 | A voice product that is silent even once loses non-literate users for good. | Medium (from prototype learnings) | 06 §2 |
