# 03 · User Journey Maps (Current vs. Future)

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Status:** The user flows in §2 were approved by Josh on 29 Nov 2026. The step tables reference feature IDs (F) from 04 PRD and prompt IDs (VP-xx) from 05 UX & Voice Spec.

## 1. The end-to-end loop

```mermaid
flowchart LR
  V1[Villager speaks<br/>app or missed call] --> S1[System: transcribe,<br/>classify, group, rank]
  S1 --> SP[Sarpanch: ranked agenda<br/>with voice clips]
  SP --> VO[Villagers vote<br/>by voice or keypad]
  VO --> GS[Gram Sabha decides]
  GS --> UP[Spoken update to<br/>raisers and voters]
  SE[Secretary: review, merge,<br/>export, track work] --- S1
  SE --- GS
  BO[Block official:<br/>roll-up view] -.reads.- S1
```

## 2. Approved user flows

### 2.1 Villager (U1 Lakshmi, U2 Ramesh, U3 Sunitha)

```mermaid
flowchart TD
  A[Opens app or gives a missed call] --> B[Hears a greeting in their own language]
  B --> C[Taps the big mic, or presses 1 on the phone]
  C --> D[Speaks the need, e.g. the handpump is broken]
  D --> E[Read-back: Handpump repair, Ward 3. Is this right?]
  E -->|Yes| F[Sent. Hears: Your request number is 12]
  E -->|No| C
  F --> G[Hears the ward's top needs and votes by saying Yes]
  G --> H[Gets a spoken status update: discussed at the Gram Sabha, work starts Monday]
```

### 2.2 Sarpanch (U4 Padma)

```mermaid
flowchart TD
  A[Logs in with PIN] --> B[Sees needs grouped and ranked]
  B --> C[Opens a group: 23 voices on the Ward 3 handpump]
  C --> D[Listens to sample voice clips]
  D --> E[Adds it to the Gram Sabha agenda]
  E --> F[Runs the Gram Sabha in meeting mode]
  F --> G[Records the decision and status: approved, in progress, done]
  G --> H[Automatic spoken update to everyone who raised or voted on it]
```

### 2.3 Panchayat secretary (U5 Anil)

```mermaid
flowchart TD
  A[Logs in] --> B[Reviews new requests and recategorises wrong ones]
  B --> C[Merges duplicate groups or splits mixed ones]
  C --> D[Exports the agenda and minutes]
  D --> E[Updates work status after the meeting]
  E --> F[Tracks inclusion: women, non-literate, ward coverage]
```

### 2.4 Block official (U6 Mr. Rao)

```mermaid
flowchart TD
  A[Logs in, read-only] --> B[Sees block roll-up: top needs by GP and ward]
  B --> C[Compares inclusion and resolution time across GPs]
  C --> D[Drills into a GP's aggregate view, with no personal data]
  D --> E[Exports a report for block planning]
```

## 3. Journey: raise a need

### 3.1 Current state (U1 Lakshmi, today)
| Stage | What she does | Thinks / feels | Pain point | Root cause |
|---|---|---|---|---|
| Notice | The handpump breaks. She walks further for water. | "Someone will report it." | Extra time and physical strain every day | n/a |
| Try to report | Tells a neighbour, then the ward member when she passes by. | "He nodded. I don't know if he'll say anything." | Nothing is recorded. It depends on access. | R6, R2 |
| Wait for the meeting | Hears about the Gram Sabha late, and it's on a working day. | "I can't lose a day's wage." | Tied to a place and a time | R1 |
| (Doesn't) attend | Stays at work. | "They don't listen to people like me anyway." | Excluded, and the hierarchy puts her off | R1, R2 |
| Outcome | No update. Months pass. | Resigned. Her trust drops. | No feedback loop | R7 |

### 3.2 Future state: smartphone app (U2 Ramesh / U3 Sunitha)
| # | Step | User action | System response | Feature | Prompt | Target time |
|---|---|---|---|---|---|---|
| 1 | Open | Taps the home-screen icon (PWA) | Big "tap to start" circle. First tap unlocks audio. | F13, F14 | n/a | 0–2 s |
| 2 | Language (first time only) | Taps a tile, and each tile speaks its own name | Saves the language | F1 | VP-01 | 3–8 s |
| 3 | Consent (first time only) | Hears the consent prompt and taps ✓ or says "yes" | Logs consent (time, language, prompt version, audio hash) | F2, F16 | VP-03 | 10–20 s |
| 4 | Ward (first time only) | Taps their ward tile (number and landmark icon) | Saves the ward | F2 | VP-04 | 3–5 s |
| 5 | Greeting | Hears "Tap the mic and tell us your need" | Mic pulses | F13 | VP-05 | 2 s |
| 6 | Speak | Taps, speaks, taps again (stops automatically after 60 s or 3 s of silence) | Timer ring, live level meter, tones at start and stop | F3 | VP-06 | ≤20 s |
| 7 | Read-back | Hears "You said: handpump broken, Ward 3. Is this right?" | Shows a topic icon and ward. ✓ / 🔁 buttons. Says "yes" or "no". | F4, F6 | VP-08 | 3–6 s |
| 7a | Retry | Says "no" or taps 🔁 | Back to step 6, keeping the language and ward | F4 | VP-09 | n/a |
| 8 | Sent | Hears "Sent. Your request number is 12. 7 others also raised this." | Request is stored (or queued offline) and grouped | F4, F7, F14 | VP-10 | 2–4 s |
| 9 | Vote (optional) | Hears the ward's top 3 needs. Says "yes" to support. | Records one vote per person per item | F10 | VP-12 | 10–20 s |
| 10 | Later | Hears an update in the Updates tab, or gets a callback | Plays the update in their language | F11, F12 | VP-15 | n/a |

**First use: about 60 s. Repeat use: under 30 s to send (M8).**

### 3.3 Future state: missed call / IVR (U1 Lakshmi)
| # | Step | User action | System response | Feature | Prompt |
|---|---|---|---|---|---|
| 1 | Missed call | Dials the panchayat number printed on the poster. The call cuts after 1–2 rings at no cost to her. | The telephony provider fires a webhook [S27] and the call is queued for callback | F5 | n/a |
| 2 | Callback (≤60 s) | Answers | "Namaste, this is your Gram Panchayat's Voice Gram Sabha." Language comes from the caller's history, or a menu: "For Telugu press 1, Hindi 2, English 3." | F5, F1 | VP-20 |
| 3 | Consent (first call) | Presses 1 or says "yes" | Logs consent with the call recording reference | F2, F16 | VP-03 |
| 4 | Ward (first call) | Says or keys the ward number | Saves the ward | F2 | VP-04 |
| 5 | Record | "After the beep, tell us your need." Speaks. | Records 8 kHz audio, up to 60 s | F3, F5 | VP-21 |
| 6 | Read-back | "You said: handpump broken, Ward 3. Press 1 if right, 2 to say again." | STT, then a short summary turned into speech | F4, F6 | VP-08 |
| 7 | Sent | Hears the request number, and "Press 3 to hear your ward's top needs." | Stores the request | F4 | VP-10 |
| 8 | Vote | "Should the handpump repair come first? Press 1 for yes, 2 for no." | Records the vote | F10 | VP-12 |
| 9 | Hear back | Gets an outbound call when the status changes | Pre-recorded frame plus TTS of the status in her language | F12 | VP-15 |

*Release 1 simulates this flow in the browser, with a keypad UI and the same audio and state machine. Production connects it to a telephony provider (Exotel or Knowlarity-type) [S27][S28].*

### 3.4 Emotional curve (future state)
| Stage | Before using it | First use | Sent | Update arrives |
|---|---|---|---|---|
| Feeling | Doubtful ("will this count?") | Relieved: "it speaks my language" | Reassured: "I have a number, and 7 others said it too" | **Trust**: "they listened" |
| Design lever | SHG introduction, poster | Pre-recorded natural voice, no reading | Request number, crowd count | Spoken outcome, with the date |

## 4. Journey: prepare and run a Gram Sabha (U4 Padma)

### 4.1 Current state
| Stage | Action | Pain point | Root cause |
|---|---|---|---|
| Prepare | Collects issues from ward members and walk-ins | Partial and biased; no counts | R6, R2 |
| Agenda | Writes it the night before | Not defensible; "ad-hocism" [S5] | R6 |
| Meeting | A few people dominate | Under-represented groups stay silent | R2 |
| Decide | Verbal decisions; the secretary takes notes | Decisions are hard to track | R7 |
| Communicate | Word of mouth | Most villagers never hear | R7 |

### 4.2 Future state
| # | Step | Action | System | Feature | Target |
|---|---|---|---|---|---|
| 1 | Login | PIN (Release 1); phone OTP plus PIN (production) | Role-scoped session | F18, F16 | <10 s |
| 2 | Review | Opens Ranked Needs | Groups ranked by distinct people × urgency, with votes and age shown. "Why this rank" tooltip. | F7, F8 | New needs show up in <60 s (M9) |
| 3 | Inspect | Opens a group | Count of voices, wards, languages, sample clips (with consent), English and Telugu summaries | F8 | n/a |
| 4 | Listen | Plays 2–3 clips | Audio streams (16 kbps). Transcript shown alongside. | F8 | n/a |
| 5 | Agenda | Clicks "Add to agenda" | Item created. Vote prompt queued to the ward's villagers. | F9, F10 | 1 click |
| 6 | Run meeting | Opens meeting mode | Full-screen agenda with vote bars, a timer per item and one-tap decision recording | F9 | n/a |
| 7 | Decide | Records a decision: approved, deferred or rejected, with a note (typed or spoken) | Decision stored with a timestamp | F9 | <30 s per item |
| 8 | Notify | Automatic | Status turned into speech in each villager's language. Delivered to the Updates tab and by outbound call to raisers and voters. | F11, F12 | Spoken update within 24 h (M6) |

## 5. Journey: secretary operations (U5 Anil)
| # | Step | Action | System | Feature |
|---|---|---|---|---|
| 1 | Login | Phone OTP plus role (production) | Secretary role scope | F18 |
| 2 | Review queue | Sees new and low-confidence requests first | Shows a confidence score. One-click recategorise or change ward. | F19, F6 |
| 3 | Moderate | Flags spam or abuse, hides a clip | Moderation log. The villager is not told that they were flagged. | F17 |
| 4 | Merge or split | Selects groups, then merges or splits | Recomputes counts. Audit log entry. | F19 |
| 5 | Export | Exports the agenda (PDF) and minutes (PDF/CSV) | Uses the state template. Includes counts and decisions, with no phone numbers. | F19 |
| 6 | Work status | Updates progress: sanctioned, started, done | Triggers a spoken update (F11) | F11, F19 |
| 7 | Inclusion | Opens Impact | Women's share, non-literate share, wards covered, IVR share | F15 |

## 6. Journey: block oversight (U6)
| # | Step | Action | System | Feature |
|---|---|---|---|---|
| 1 | Login | Read-only role | Aggregates only | F18, F16 |
| 2 | Roll-up | Views top needs across GPs | Heat map by GP and topic | F18, F15 |
| 3 | Compare | Sorts by resolution time and inclusion | Flags GPs with low women's share or slow updates | F15 |
| 4 | Export | Downloads CSV | No personal data | F18 |

## 7. Moments of truth (where we win or lose trust)
| Moment | Risk if it fails | Design guarantee |
|---|---|---|
| The first sound | Silent screen → a non-literate user gives up | Pre-recorded prompt plays on the first tap. Visual pulse plus a 🔊 replay button. Never silent (F13). |
| The read-back | Wrong understanding → "it doesn't understand me" | Confirm or retry. After 2 failed tries, the clip is sent as-is with "the panchayat will listen to your voice". |
| The request number | No proof → no trust | Spoken number, repeatable with 🔊 or by pressing 9 on IVR |
| The update | Silence → a broken promise | Every status change triggers a spoken update. SLA tracked (M6). |
