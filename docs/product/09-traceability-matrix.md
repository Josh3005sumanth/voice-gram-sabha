# 09 · Traceability Matrix

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Purpose:** Proves alignment. Every feature traces back to a problem, and every problem traces forward to a feature, an acceptance test and a metric. IDs are defined in 00 Index.

## 1. How to read this

**Problem (P)** → **Root cause (R)** → **User need (N)** → **Persona (U)** → **Feature (F, 04 PRD)** → **Acceptance test (T, 04 §6 and QA §10)** → **Metric (M, 07)**

```mermaid
flowchart LR
  P[Problem<br/>01] --> R[Root cause<br/>01] --> N[User need<br/>02] --> U[Persona<br/>02] --> F[Feature<br/>04] --> T[Acceptance test<br/>04] --> M[Metric<br/>07]
```

## 2. Master matrix

| Problem | Root cause | Need | Persona | Feature | Acceptance tests | Metric |
|---|---|---|---|---|---|---|
| **P1** Villagers never raise needs | R1 Place and time | N1 Raise anytime, < 1 min | U1, U2, U3 | F3 One-tap capture | T-F3.1, T-F3.4 · QA-07, QA-10 | M1, M8 |
| P1 | R1 Place and time | N1 | U2 | F14 Offline / low-bandwidth | T-F14.1–14.3 · QA-20, QA-25 | M8, M14 |
| P1 | R3 Literacy | N2 No reading or typing | U1, U3 | F1 Language by sound | T-F1.1–1.3 · QA-04 | M3, M8 |
| P1 | R3 Literacy | N2 | U1, U3 | F4 Spoken read-back + number | T-F4.1–4.4 · QA-07–QA-09 | M8, M10 |
| P1 | R3 Literacy | N2, N5 | U1, U2, U3 | F13 Audio reliability layer | T-F13.1–13.4 · QA-03, QA-19, QA-21, QA-30 | **M10** |
| P1 | R4 Devices and data | N4 Any phone, no data | U1 | F5 Missed-call / IVR | T-F5.1–5.4 · QA-23 | M13, M1 |
| P1 | R5 Languages | N3 Own language or dialect | U1, U2, U3 | F6 Voice AI pipeline (Indic STT) | T-F6.1, T-F6.2 · QA-07, QA-30 | M11, M1 |
| P1 | R2 Hierarchy | N8 Private and safe | U3, U1 | F16 Privacy, consent, data rights | T-F16.1–16.3, T-F2.2–2.3 · QA-05, QA-14, QA-28 | Guardrails (0 incidents; deletion < 10%) |
| P1 | R2, R3 | N8, N2 | U1, U3 | F2 Onboarding + voice consent | T-F2.1–2.4 · QA-05, QA-06 | M8, M2 |
| **P2** Needs not counted or prioritised | R6 No aggregation | N9 Ranked agenda | U4, U5 | F6 Classification | T-F6.3–6.5 | M11 |
| P2 | R6 No aggregation | N9, N5 | U4 | F7 Grouping + transparent ranking | T-F7.1–7.4 · QA-11–QA-13 | M9, M4 |
| P2 | R6 No aggregation | N9 | U4 | F8 Sarpanch dashboard | T-F8.1–8.4 · QA-11, QA-14, QA-29 | M9, M4 |
| P2 | R2 Hierarchy (capture) | N12 Trust the data | U4, U5, U6 | F17 Integrity + moderation | T-F17.1–17.3 · QA-12, QA-27 | Guardrails (spam < 5%; top 5% phones < 15%) |
| P2 | R6 | N9, N12 | U5 | F19 Secretary workspace | T-F19.1–19.2 · QA-26 | M11, M4 |
| **P3** No say between meetings | R1 Place and time | N6 Influence priorities | U1, U2, U3 | F10 Voice voting | T-F10.1–10.3 · QA-16 | M12 |
| P3 | R1, R6 | N9, N6 | U4 | F9 Agenda + meeting mode | T-F9.1–9.3 · QA-15, QA-17 | M4, M12 |
| **P4** No feedback loop | R7 No closed loop | N7 Hear back | U1, U2, U3 | F11 Status updates turned into speech | T-F11.1–11.3 · QA-18, QA-19 | M6, M5 |
| P4 | R7 | N7, N10 | U1, U4 | F12 Hear-back (tab + calls) | T-F12.1–12.3 · QA-18 | M6, **M7** |
| P4 | R7 | N5 Know I was counted | U1, U2, U3 | F4 Request number + crowd count | T-F4.3 · QA-09 | M7 |
| **P5** No ward-level demand data | R6 | N11 Ward and inclusion data | U5, U6 | F15 Impact + inclusion analytics | T-F15.1–15.2 | M2, M3, M13 |
| P5 | R6 | N11, N12 | U6 | F18 Tenancy, roles, block roll-up | T-F18.1–18.3 · QA-29 | M1 (by GP), M15 |

## 3. Enablers (non-problem features), traced to quality and launch goals

| Feature | Why it exists | Tests | Metric / criterion |
|---|---|---|---|
| F20 Demo mode, seed data, zero-key boot | Release 1 launch: judges and partners can run the full loop anywhere | T-F20.1–20.2 · QA-01, QA-32 | L4, L5 (07 §4) |
| F21 Observability, backups, admin operations | Production reliability, durability, cost control | T-F21.1–21.2 | M14, M15 |

## 4. Coverage checks

### 4.1 Every problem has features, tests and metrics
| Problem | Features | Tests | Metrics | Covered? |
|---|---|---|---|---|
| P1 | F1, F2, F3, F4, F5, F6, F13, F14, F16 | 30+ | M1, M2, M3, M8, M10, M13 | ✓ |
| P2 | F6, F7, F8, F17, F19 | 15+ | M4, M9, M11 | ✓ |
| P3 | F9, F10 | 6 | M4, M12 | ✓ |
| P4 | F4, F11, F12 | 7 | M5, M6, M7 | ✓ |
| P5 | F15, F18 | 5 | M2, M3, M13, M15 | ✓ |

### 4.2 Every root cause is addressed
| Root cause | Addressed by | ✓ |
|---|---|---|
| R1 Place and time | F3, F5, F10, F14 | ✓ |
| R2 Hierarchy | F7 (count people), F16 (private), F17 (anti-capture), F8 (real voices) | ✓ |
| R3 Literacy | F1, F2, F4, F13 | ✓ |
| R4 Devices and data | F5, F14 | ✓ |
| R5 Languages | F6, F1, F13 + localisation process (08 §9) | ✓ |
| R6 No aggregation | F6, F7, F8, F9, F19 | ✓ |
| R7 No closed loop | F11, F12, F4 | ✓ |

### 4.3 Every need is met
| Need | Features | ✓ |
|---|---|---|
| N1 | F3, F14 | ✓ |
| N2 | F1, F2, F4, F13 | ✓ |
| N3 | F6, F1 | ✓ |
| N4 | F5, F14 | ✓ |
| N5 | F4, F7, F13 | ✓ |
| N6 | F10, F9 | ✓ |
| N7 | F11, F12 | ✓ |
| N8 | F16, F2 | ✓ |
| N9 | F6, F7, F8, F9, F19 | ✓ |
| N10 | F11, F12 | ✓ |
| N11 | F15, F18 | ✓ |
| N12 | F17, F19, F18 | ✓ |

### 4.4 Every persona is served
| Persona | Primary features | Key metrics |
|---|---|---|
| U1 Lakshmi | F5, F13, F4, F12, F16 | M3, M10, M13, M6 |
| U2 Ramesh | F3, F14, F10 | M8, M12 |
| U3 Sunitha | F16, F3, F4 | M2 |
| U4 Padma | F7, F8, F9, F11 | M4, M9 |
| U5 Anil | F19, F17, F15 | M11 |
| U6 Mr. Rao | F18, F15 | M1 by GP, M15 |
| U7 Meena | F2 (assisted mode), F15 (aggregates) | M2 |

### 4.5 Every feature traces to a problem (orphan check)
| Feature | Problem(s) | Orphan? |
|---|---|---|
| F1–F6 | P1 (F6 also P2, P5) | No |
| F7, F8 | P2, P5 | No |
| F9, F10 | P3 (F9 also P2) | No |
| F11, F12 | P4 | No |
| F13, F14 | P1 | No |
| F15 | P5 | No |
| F16 | P1 (R2) | No |
| F17 | P2 (R2) | No |
| F18 | P5 | No |
| F19 | P2, P5 | No |
| F20, F21 | Enablers (§3) | No: traced to L4/L5, M14, M15 |

**Result: 0 orphan features, 0 uncovered problems, 0 unmet needs.**

## 5. Release 1 slice of the matrix
| Release 1 includes | Proves | Demo criterion |
|---|---|---|
| F1, F3, F4, F13 on a real Android phone | P1 can be addressed with zero reading | L1 (< 30 s), L3 (0 silent) |
| F6, F7, F8 | P2 is solved by counting and ranking | L2 (< 60 s ranked) |
| F9, F10 | P3: villagers shape priorities | L5 (vote shown) |
| F11, F12 | P4: the loop is closed | L5 (spoken update heard) |
| F5 simulator | P1 for feature phones (simulated) | L5 |
| F20 | Anyone can run it | L4 |
