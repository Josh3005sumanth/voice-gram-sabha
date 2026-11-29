# 07 · Success Metrics

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Read with:** 01 §8, 04 PRD (tests), 06 (events), 08 (go/no-go gates), 09 (traceability)

## 1. North Star

> **Villagers heard and answered**: the number of distinct villagers per GP per quarter who raised or voted on a need **and** received a spoken update on it.

It combines reach (P1), participation in priorities (P3) and the feedback loop (P4) in one number. It only goes up if the whole loop works.

## 2. Metric tree

```mermaid
flowchart TD
  NS[North Star:<br/>villagers heard and answered] --> R[Reach<br/>M1, M13]
  NS --> I[Inclusion<br/>M2, M3]
  NS --> A[Action<br/>M4, M5, M12]
  NS --> S[Speed<br/>M6]
  NS --> T[Trust<br/>M7]
  NS -.guardrails.-> Q[Product quality<br/>M8, M9, M10, M11, M14, M15]
```

## 3. Metric definitions and targets

*Targets are **hypotheses** for the 3-GP pilot. They are recalibrated after a 2-week baseline (08 §3). Baselines marked "measure" will be collected at pilot start.*

| ID | Metric | Definition (formula) | Baseline | R2 pilot target (90 days) | Source / event | Problem |
|---|---|---|---|---|---|---|
| M1 | **Reach** | Distinct villagers who raised ≥ 1 need ÷ people who spoke at the last Gram Sabha | Measure (speaker count from minutes or SabhaSaar [S15]). Reference: about 83 attendees per meeting in a South India study [S7] | ≥ 5× speakers; ≥ 10% of GP adults *(hypothesis)* | `request_confirmed` (distinct villager_id) | P1 |
| M2 | **Women's share** | Raisers self-reporting as women ÷ raisers who answered | About one third of attendees are women [S7] | ≥ 40% | `inclusion_answered` | P1 |
| M3 | **Non-literate share** | Raisers self-reporting "can't read" ÷ raisers who answered | Measure | ≥ 25% | `inclusion_answered` | P1 |
| M4 | **Agenda conversion** | Top-5 ranked groups (at agenda freeze) placed on the agenda ÷ 5 | Measure | ≥ 60% | `agenda_added` vs. rank snapshot | P2 |
| M5 | **Resolution** | Agenda items marked "done" within 90 days ÷ agenda items | Measure | Baseline + 20 pp | `status_update{ST-06}` | P2, P4 |
| M6 | **Time to first spoken update** | Median (first delivered update − request time) | Measure (likely "never" for most today, R7) | ≤ 7 days | `delivery_completed` | P4 |
| M7 | **Trust** | Share agreeing "The panchayat listens to people like me" (voice survey, 5-point, top-2 box), pre vs. post | Pre-survey | +15 pp | IVR survey | P4 |
| M8 | **Time to record + task success** | Median seconds from mic tap to request number (repeat users); % completing with no help | n/a | < 30 s; ≥ 90% unaided | `mic_tap` → `request_number_played` | P1 |
| M9 | **Intake-to-dashboard latency** | p95 (dashboard visible − confirmed) | n/a | < 60 s | Server timestamps | P2 |
| M10 | **Prompt playback success** | Confirmed plays ÷ attempted plays; and the count of silent failures | Prototype: silent on a real phone (06 §2) | ≥ 99.5%; **0 silent** | `audio_play{ok}` | P1 |
| M11 | **Classification accuracy** | Topic and ward agreement with secretary-verified labels | n/a | Topic ≥ 85%, ward ≥ 90% | `recategorised` events | P2, P5 |
| M12 | **Vote participation** | Distinct voters ÷ villagers notified of a vote | n/a | ≥ 30% | `vote_cast` / `vote_prompt_delivered` | P3 |
| M13 | **Feature-phone share** | Requests via IVR ÷ all requests | n/a (R1 simulated) | ≥ 30% | `request.channel` | P1 |
| M14 | **Availability and durability** | Monthly uptime of intake; confirmed requests lost | n/a | ≥ 99.5%; 0 lost | Uptime monitor; reconciliation job | n/a |
| M15 | **Cost per GP per month** | Infra + AI + telephony ÷ active GPs | Model in 08 §6 | ≤ the 08 §6 estimate ± 20% | Billing exports | n/a |

### 3.1 Guardrails (must not get worse)
| Guardrail | Threshold | Why |
|---|---|---|
| Spam or fake share (flagged and confirmed by the secretary) | < 5% of requests | N12 integrity |
| Opt-out / deletion rate after first use | < 10% | Trust and consent quality |
| Share of requests from the top 5% most active phones | < 15% | Prevents a new form of "loudest wins" |
| Wards with zero requests after 30 days | 0 | Coverage equity |
| Privacy incidents | 0 | DPDP compliance [S16] |

## 4. Release 1 (launch / hackathon demo) success criteria

| # | Criterion | Measure | Pass |
|---|---|---|---|
| L1 | Record a need with no reading | Stopwatch on a real Android phone (QA-10) | < 30 s (M8) |
| L2 | Appears ranked on the dashboard | QA-11 | < 60 s (M9) |
| L3 | Voice never silent | QA-03, QA-19, QA-21, QA-30 | 0 silent states (M10) |
| L4 | Zero-key boot | QA-01 on a clean machine | Healthy ≤ 60 s |
| L5 | Full loop on video | ≤ 3 min demo: speak → read-back → number → ranked → agenda → vote → decision → spoken update | All steps visible and audible |
| L6 | Works on small screens | QA-24 at 360×640 | No horizontal scroll; ≤ 5 words per screen |

## 5. Instrumentation (events, no PII)

| Event | Properties | Metrics |
|---|---|---|
| `session_start` | lang, channel, device_class | n/a |
| `audio_play` | prompt_id, lang, source (cache/net/tts/generic), ok, ms | M10 |
| `mic_tap`, `recording_stopped` | duration_s | M8 |
| `request_confirmed` | gp, ward, channel, lang, retries | M1, M8, M13 |
| `request_number_played` | ms_since_mic_tap | M8 |
| `classified` | topic, confidence, engine | M11 |
| `recategorised` | from_topic, to_topic | M11 |
| `group_ranked` | group_id, rank, score | M4 |
| `agenda_added`, `decision_recorded` | group_id, rank_at_add | M4, M5 |
| `vote_prompt_delivered`, `vote_cast` | agenda_item_id, channel | M12 |
| `status_published`, `delivery_completed` | template, channel, latency | M5, M6 |
| `inclusion_answered` | gender?, age_band?, literate? (aggregated only) | M2, M3 |
| `consent_recorded`, `data_deleted` | purpose, granted | Guardrails |

**Reporting cadence:** a live impact panel (F15) for each GP; a weekly pilot review (08); monthly block reports (F18). Groups smaller than 5 people are suppressed in all views.
