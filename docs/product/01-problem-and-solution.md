# 01 · Problem & Solution

**Product:** Voice Gram Sabha: a voice-first civic participation service for India's Gram Panchayats
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Status:** Approved for build. Release 1 (launch milestone) is the Scaler × Wispr Flow "India Runs on Voice" Round 2 submission, due Mon 30 Nov 2026, 11:59 PM IST
**Read with:** 00 Index (shared IDs and sources), 02 Personas, 04 PRD, 09 Traceability Matrix

> **One line.** Any villager can raise a local need in 30 seconds by speaking in their own language, from any phone, including a basic phone with a missed call. The panchayat gets a ranked, evidence-backed agenda. Villagers then vote by voice and hear back by voice when something is decided or done.

> **How to read the IDs.** Problems are **P1–P5**, root causes **R1–R7**, personas **U1–U7**, user needs **N1–N12**, features **F1–F21**, metrics **M1–M15**, acceptance tests **T-xx**, and sources **[S1]…**. They are defined once, in 00 Index, and used the same way in every document. 09 Traceability Matrix links each one to the next.

## 1. The core insight

The Gram Sabha is a **meeting**: a few times a year, at one place and one time, where people speak up in public in front of the village's most powerful people. Rural needs, on the other hand, come up **every day, all over the village, from people who often can't read, can't leave work, and can't afford to stand up and speak**.

So the gap is not a lack of good intentions or meetings. It's a **channel problem**. Today the only way a need reaches the agenda is through the people who are physically in the room and confident enough to speak. Voice Gram Sabha adds a second channel that is **always open, private, spoken, and counted**. It doesn't replace the Gram Sabha. It makes sure the Gram Sabha starts with what the whole village said, not only with what the loudest people in the room said.

## 2. Problem statement

> In India's roughly 2.55 lakh village panchayats [S1], the Gram Sabha is where the village is meant to set priorities, ratify plans and pick welfare beneficiaries. In practice, most villagers never take part. Women, daily-wage workers, elderly and non-literate people rarely attend or speak. Their needs are not counted, grouped or ranked anywhere, so funds and attention go to whoever is loudest in the room. Villagers also rarely hear back on what was decided, so trust erodes and participation falls further.

### 2.1 The five problems (P-IDs)

| ID | Problem | Who feels it most | Evidence |
|---|---|---|---|
| **P1** | **Most villagers never raise their needs** in the Gram Sabha. | Women, daily-wage labourers, elderly, non-literate villagers | In a survey of more than 5,000 households in four South Indian states, over 50% had heard of the Gram Sabha but only 20% had ever attended one [S6]. The Ministry of Panchayati Raj (MoPR) says Gram Sabhas need to "overcome poor attendance and poor representation" [S4]. |
| **P2** | **Needs aren't counted or prioritised.** No one aggregates the requests, so the agenda reflects the loudest voices, not the most widely felt needs. | The whole village; most of all the people outside the room | The Yojana analysis of MoPR's "Making Gram Sabhas Vibrant" lists "absence of a coherent Gram Sabha agenda" and "ad-hocism" as known failures [S5]. |
| **P3** | **Villagers have no say in priorities between meetings.** Prioritising happens, if at all, in a short, infrequent meeting. | Anyone who can't attend on the meeting day | State rules typically mandate a minimum of 2–4 Gram Sabhas a year, often on four fixed national days [S2][S5]. Tamil Nadu's rules require meetings on official working days [S3]. |
| **P4** | **No feedback loop.** Villagers rarely learn what was decided or whether work happened, so trust and participation fall. | Everyone who raised a need | "Lack of regularity and transparency" is a known criticism of Gram Sabhas [S5]. MoPR recommends "formulating and distributing Agenda/Action taken Report" [S5]. |
| **P5** | **Officials lack structured, ward-level demand data** to plan budgets and schemes. | Sarpanch, panchayat secretary, block and district officials | 2.54 lakh GPs uploaded approved development plans for 2024-25 on eGramSwaraj [S1], but nothing captures citizen demand by voice, by ward, in a ranked and countable form. *(Our assessment of the current tools; see §4.)* |

### 2.2 Who suffers, and how

| Who | What happens today | Cost to them |
|---|---|---|
| **Non-literate elderly woman** (persona U1 Lakshmi) | A handpump in her ward is broken. She can't read notices, has no phone of her own, and wouldn't stand up in a public meeting dominated by men from other castes. | She walks further for water for months. Her need is invisible because nobody counted it. |
| **Daily-wage labourer** (U2 Ramesh) | Meetings happen during working hours. Going means losing a day's wage. | He chooses the wage, so a delayed pension or a broken road never reaches the agenda. |
| **Young mother** (U3 Sunitha) | She looks after the children and the house. She shares her husband's phone. | Anganwadi and health issues that affect her children go unspoken. |
| **Sarpanch** (U4 Padma) | She prepares the agenda from memory, from walk-in complaints and from people close to her. | She can't show that her priorities reflect the whole village, and she gets blamed for decisions she couldn't evidence. |
| **Panchayat secretary** (U5 Anil) | He keeps registers and minutes by hand, then types them into eGramSwaraj. | It's slow and error-prone, and there's no data on who participated. |
| **Block official** (U6 Mr. Rao) | He sees plans and spending, not demand. | He can't spot which wards or groups are under-served. |

*Personas U1–U6 are research-informed archetypes, not real individuals. See 02 User Research & Personas.*

## 3. Root causes (R-IDs)

Each problem traces to one or more structural root causes. Our solution is designed **against the root causes, not the symptoms**.

| ID | Root cause | Drives | Evidence |
|---|---|---|---|
| **R1** | **Participation is tied to a place and a time.** There are few meetings (a minimum of 2–4 a year), held in person, often on working days. | P1, P3 | [S2][S3][S5]. MoPR's own recommendation is "convenient timings… to enable the village population to attend in large numbers" [S5]. |
| **R2** | **Social hierarchy in the room.** Vulnerable villagers hesitate to speak publicly, and proxy participation happens (for example, women members dominated by their spouses). | P1, P2 | "The vulnerable sections… hesitate to voice opinions due to inhibitions on account of their financial and social standing" [S5]. MoPR set up an Advisory Committee on eliminating proxy participation by women representatives [S23]. In a study of transcribed Gram Sabhas, women made up about one third of attendees [S7]. |
| **R3** | **Literacy barriers.** Written notices, forms and text-heavy apps exclude a large share of rural adults, especially women. | P1, P4 | Census 2011: rural literacy 67.77%, rural female literacy 57.93% [S8]. PLFS 2025: rural literacy (age 7+) 77.4%, rural female 70.3% [S9]. So **roughly 3 in 10 rural women aged 7+ are still not literate** *(derived from [S9])*, and the share is higher among older women *(Census 2011 shows the trend; age-specific PLFS figure not cited)*. |
| **R4** | **Device and data limits.** Many rural people, especially women, have no smartphone or no phone of their own. | P1, P3, P4 | NFHS-5: only 46.6% of rural women have a mobile phone that they themselves use (urban 69.4%) [S10]. India still has over 220 million feature-phone users *(industry estimate, Counterpoint via Moneycontrol, Apr 2026)* [S11]. Rural tele-density is 61.30% versus 155.85% urban (Sep 2026) [S12]. |
| **R5** | **Language and dialect diversity.** Census 2011 recorded 19,569 raw mother-tongue returns, grouped into 121 languages, 22 of them scheduled [S13]. A single-language, text-first form fails most villagers. | P1 | [S13] |
| **R6** | **No mechanism to count, group and rank requests.** Complaints arrive one by one, verbally or on paper, with no aggregation, so "loudest wins". | P2, P5 | "Absence of a coherent Gram Sabha agenda", "ad-hocism" [S5] |
| **R7** | **No closed-loop communication.** Nothing systematically tells the people who raised a need what was decided and what happened next. | P4 | [S5]: MoPR recommends distributing Agenda and Action Taken Reports. *(That villagers rarely hear back is a hypothesis we will measure in the pilot as M7 Trust and M6 Speed.)* |

## 4. Current alternatives, and why they fall short

| Alternative | What it does well | Why it doesn't solve P1–P5 |
|---|---|---|
| **The physical Gram Sabha** (constitutional body, Art. 243(b), 243A [S26]) | It has legal authority, and it's where decisions are made. | It is tied to R1 and R2: few meetings, in public, on fixed days. Only 20% of surveyed households had ever attended [S6]. |
| **Walk-in complaints to the sarpanch or ward member** | Personal and immediate. | No counting or record, so it depends on access and relationships, which is exactly the elite-capture risk (R2, R6). |
| **Meri Panchayat app** (MoPR/NIC) [S14] | Budgets, plans, project proposals, ratings, grievances, Gram Sabha agendas and decisions, in 12+ languages. Won a WSIS 2025 Champion award [S14]. | It needs a smartphone and the ability to read and navigate menus (R3, R4). It isn't voice-first, and doesn't aggregate demand by ward and topic into a ranked list. *(Our assessment from the published feature list [S14].)* |
| **eGramSwaraj** [S1] | Planning, accounting and progress reporting for PRIs, used by 2.5 lakh+ GPs. | It's a system for officials, not a citizen voice channel (P1, P3). It's a natural integration partner, though (see 08). |
| **SabhaSaar** (MoPR, launched 14 Aug 2025) [S15] | AI-generated minutes from Gram Sabha audio and video recordings, via Bhashini, in 13 languages. | It records **what was said in the room**, so it inherits R1 and R2. It's complementary: we capture what was **not** said in the room. |
| **CPGRAMS, state grievance helplines, WhatsApp groups** | Familiar channels. | They handle individual grievances, not collective priorities. They're often text-based, or treat each call as one ticket. No ward-level ranking, no voting, no feedback loop. *(Our assessment.)* |
| **NGO or SHG facilitation, door-to-door surveys** | High trust and high reach where they exist. | Labour-intensive, episodic and hard to scale. We **partner** with these groups rather than replace them (see 08). |

**Gap we fill:** no existing tool combines (a) **voice-first intake in the villager's language**, (b) **feature-phone access through a missed call**, (c) **automatic grouping and ranking by ward and topic**, (d) **voting by voice**, and (e) **spoken feedback to every person who raised or voted on a need**.

## 5. Our solution approach

Voice Gram Sabha is a closed voice loop: **Speak → Counted → Ranked → Voted → Decided → Heard back.**

```mermaid
flowchart TD
  A[Villager speaks a need<br/>app or missed call] --> B[Read back and confirmed<br/>in their language]
  B --> C[Transcribed, translated,<br/>classified by topic, ward, urgency]
  C --> D[Grouped with similar needs<br/>and ranked]
  D --> E[Sarpanch: ranked agenda<br/>with real voice clips]
  E --> F[Villagers vote by voice<br/>or keypad]
  F --> G[Gram Sabha decides]
  G --> H[Spoken update to everyone<br/>who raised or voted]
  H -.trust.-> A
```

### 5.1 How each part solves each root cause

| Root cause | Our answer (feature IDs from 04 PRD) | Why it works |
|---|---|---|
| **R1** Place and time | **F3** one-tap voice capture, open any time. **F5** missed-call and IVR line. **F10** voice voting between meetings. | Participation separates from the meeting: 30 seconds, from the field or from home. |
| **R2** Hierarchy in the room | **F16** private submission (no public speaking; identity shown to officials only by role). **F7** ranking by **count of distinct people**, not by influence. **F8** real voice clips so officials hear the people directly. | Each person counts once, privately. "Loudest" no longer means "most heard". |
| **R3** Literacy | **F1** language choice by sound. **F4** spoken read-back. **F13** pre-recorded prompts for every fixed step. ≤5 words and an icon on every screen. | Nothing has to be read or typed to complete any villager task. |
| **R4** Devices and data | **F5** IVR for feature phones (no data needed). **F14** low-bandwidth web app with queued uploads. Opus clips at about 16 kbps. | Works on any phone. On a smartphone it survives 2G and gaps in connectivity. |
| **R5** Languages | **F6** Indic STT and translation (Sarvam Saaras v4 covers 22 Indian languages plus English [S17]). **F13** pre-recorded prompts per language, with a localisation process (see 08). | People speak in their own language or dialect. Officials read a consistent English or state-language summary. |
| **R6** No aggregation | **F6** classification (topic, ward, urgency, summary). **F7** grouping and transparent ranking. **F8/F9** ranked dashboard and one-click agenda. **F19** secretary workspace: review, recategorise, merge, split. | Turns hundreds of individual voices into a short, evidence-backed agenda. |
| **R7** No feedback loop | **F11** status updates turned into speech in every language. **F12** "hear back" for raisers and voters (app and outbound call). **F15** impact metrics. | Every raiser and voter hears what was decided and what happened next, which builds trust. |

### 5.2 Design principles (non-negotiable)

1. **Voice never fails silently.** Every fixed prompt is a **pre-recorded, natural audio file**. Live TTS is used only for dynamic text, and if TTS fails, there's always a spoken fallback and a visible icon. *(This directly fixes the prototype's biggest failure, where prompts didn't play on a real phone. See 06 for the root cause analysis.)*
2. **Zero reading required** for any villager task. Every screen has at most 5 words, an icon on everything, 48 px+ touch targets, and high contrast.
3. **Count people, not noise.** One person counts once per issue. Rankings are explainable.
4. **Close the loop.** No request is a dead end. Everyone hears back.
5. **Private by default, DPDP-compliant.** Consent is given in voice, data is kept to a minimum, and access is role-based (see 06 and 08).
6. **Works on the worst phone and the worst network first**, then gets better on better devices.

## 6. Why voice

- **Speaking is the one skill almost everyone has.** Roughly 3 in 10 rural women aged 7+ are not literate *(derived from PLFS 2025 [S9])*. Voice removes that barrier entirely.
- **The phone in the village is often a basic phone, and often not the woman's own** [S10][S11]. A missed call and keypad or spoken answers work on any handset with no data.
- **Dialects are spoken, not written.** Modern Indic speech models are trained for dialects, accents and code-mixed speech, and handle 8 kHz telephony audio [S17].
- **Voice carries evidence and emotion.** A sarpanch hearing 23 real voices about the same handpump is more persuasive, and harder to ignore, than a row in a table.

## 7. Why now

1. **Indic speech AI has become good, cheap and broad.** One STT model now covers 22 Indian languages plus English, with dialect and code-mixing support and accuracy on telephony audio [S17]. Natural Indic TTS covers 11 languages [S17].
2. **The government is actively digitising Gram Sabhas.** MoPR launched SabhaSaar for AI minutes in Aug 2025 [S15]. Meri Panchayat won a WSIS 2025 award [S14]. MoPR has advised states on making Gram Sabhas vibrant [S4], and its recommendations explicitly include "digital/virtual means of citizens' participation" [S5]. The policy door is open.
3. **Rural connectivity is mainstream but uneven.** There are 560 million rural telephone subscribers [S12] and 440.87 million rural internet subscribers (Mar 2026) [S12]. Enough people can be reached by phone, and a missed-call channel covers the rest.
4. **There's now a clear privacy framework.** The DPDP Rules, 2025 (notified 14 Nov 2025) make the DPDP Act, 2023 operational, so a citizen-data product can be built compliant from day one [S16].

## 8. What success looks like

The full set is in 07 Success Metrics. The headline outcomes are:

| Outcome | Metric (ID) | Pilot target *(targets are our hypotheses, to be calibrated at pilot baseline)* |
|---|---|---|
| More people heard | **M1** Reach: distinct villagers who raised a need, vs. the number who spoke at the last Gram Sabha | ≥5× the meeting baseline within 90 days |
| The right people heard | **M2** Women's share of raisers; **M3** share who self-report they can't read | ≥40% women; ≥25% non-literate |
| Voices change the agenda | **M4** Share of top-5 ranked issues placed on the Gram Sabha agenda | ≥60% |
| Things get done | **M5** Share of agenda items resolved within 90 days | Baseline, then +20 pp |
| People hear back | **M6** Median time from request to first spoken update | ≤7 days |
| Trust rises | **M7** "The panchayat listens to me" (voice survey, before and after) | +15 pp |
| The product works | **M8** Time to record a need with no reading; **M9** time to appear ranked on the dashboard; **M10** prompt playback success | <30 s; <60 s; ≥99.5% confirmed plays and 0 silent failures |

## 9. Scope boundaries (what we are not doing)

- We **don't replace** the Gram Sabha, its legal process, or eGramSwaraj. We feed them.
- We **don't take** binding legal votes. Voice votes are **advisory priority signals** for the Gram Sabha.
- We **don't handle** individual entitlement grievances end-to-end (for example, a single person's pension case). We route them to existing channels in a later release (see 04 roadmap).
- We **don't collect** caste, religion or other sensitive identifiers. Inclusion metrics use only voluntary, minimal self-reported fields (gender, age band, can or can't read).

## 10. Sources

Source IDs are shared across all documents. The full list with URLs is in 00 Index. The ones cited here:

- [S1] Ministry of Panchayati Raj, *Annual Report 2024-25*, §1.2, §1.10 (Basic data on PRIs as on 31.12.2024: 2,55,397 village panchayats) and Table 9.1.
- [S2] Govt. of Tamil Nadu, RD&PR, "Grama Sabha" (minimum four meetings a year on 26 Jan, 1 May, 15 Aug and 2 Oct; quorum and women's share).
- [S3] Tamil Nadu Grama Sabha (Procedure for convening and conducting of meeting) Rules, 1998, G.O.(Ms) No. 150: meetings on official working days.
- [S4] PIB, MoPR, "Strengthening of Gram Panchayats", 30 Nov 2021.
- [S5] *Yojana*, Nov 2021, "Making Gram Sabhas Vibrant" (Sunil Kumar), as summarised by Civilsdaily.
- [S6] Besley, Pande & Rao (2005), "Participatory Democracy in Action: Survey Evidence from South India", *JEEA* 3(2-3).
- [S7] World Bank Policy Research Working Paper 7416, "Oral Democracy and Women's Oratory Competency in Indian Village Assemblies".
- [S8] Lok Sabha Unstarred Q. 5178 (3 Apr 2023), Ministry of Education: Census 2011 rural literacy.
- [S9] PIB, "Literacy for All", 29 Sep 2026 (PLFS 2025 literacy figures).
- [S10] NFHS-5 (2019-21) India Fact Sheet, indicator 123.
- [S11] Moneycontrol, 16 Apr 2026, citing Counterpoint Research: India has over 220 million feature-phone users *(industry estimate)*.
- [S12] TRAI Press Release No. 140/2026 (subscription data, Sep 2026); TRAI *Yearly Performance Indicators 2025-26*.
- [S13] Census of India 2011, Language, Paper 1 of 2018 (Table C-16).
- [S14] PIB, "Meri Panchayat App… WSIS Champion Award 2025", 21 Jul 2025.
- [S15] PIB, "AI Boost for Panchayats… SabhaSaar", 14 Aug 2025.
- [S16] PIB, "DPDP Rules, 2025 Notified", 14 and 17 Nov 2025.
- [S17] Sarvam AI developer docs: Saaras v4 (STT) and Bulbul (TTS) model pages.
- [S23] MoPR, *Report of the Advisory Committee on Transforming Women's Representation and Role in PRIs: Efforts to Eliminate Proxy Participation*, Vol. I, 2025.
- [S26] Constitution of India, Articles 243(b) and 243A.
