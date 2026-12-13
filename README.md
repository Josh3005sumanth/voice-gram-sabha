# Voice Gram Sabha

Villagers speak a need in Telugu, Hindi, or English. The sarpanch gets one ranked list, and everyone hears the decision back.

**Live:** [https://voice-gram-sabha-v2.onrender.com](https://voice-gram-sabha-v2.onrender.com)

**Demo video:** [Watch on YouTube](https://youtu.be/IBq5MkbQkis)

**Pitch deck:** [docs/pitch/Voice-Gram-Sabha-Pitch.pdf](docs/pitch/Voice-Gram-Sabha-Pitch.pdf)

**Demo logins**

| Who | Where | Sign in |
|---|---|---|
| Lakshmi, Ward 3 | [/app](https://voice-gram-sabha-v2.onrender.com/app) | Phone **9876500012**. The 6-digit code is on the screen. |
| Sarpanch Padma | [/admin](https://voice-gram-sabha-v2.onrender.com/admin) | **padma** / **padma-demo** (or tap Fill sarpanch) |
| Secretary Anil | [/admin](https://voice-gram-sabha-v2.onrender.com/admin) | **anil** / **anil-demo** |

App version **2.19.0**. No API keys. `docker compose up` serves port 3000. A spoken need shows how it was understood (language, category, ward, urgency lens, and whether Sarvam or the offline rules ran). A similar open need can be supported instead of split. The console takes Wispr Flow or browser dictation, tracks promises, and prints a ranked Gram Sabha agenda.

### 60-second judge path

1. Open the [villager app](https://voice-gram-sabha-v2.onrender.com/app). Telugu is already selected. Tap once, then the Telugu tile, then OK.
2. Agree twice. Phone **9876500012** (Lakshmi, Ward 3). The demo code is on the screen. She lands home, greeted by name.
3. Open Village needs. Her ward is first. A need from another ward says only that ward can vote.
4. Open the [console](https://voice-gram-sabha-v2.onrender.com/admin). **padma** / **padma-demo** (or tap Fill sarpanch). The top need is the temple handpump, already verified and on the Gram Sabha agenda.
5. Meeting mode, Approve, then Start work, then Mark done. Settings (gear) is the same screen on a phone, as an accordion.

Villagers raise what the village needs by speaking. The sarpanch gets one ranked list, with the reason for every rank written out. After the Gram Sabha, everyone hears the decision in their own language.

Built for the Scaler × Wispr Flow hackathon, theme *India Runs on Voice*, and meant to be used by a real gram panchayat: Telugu first, then Hindi and English, on a cheap Android phone in Chrome. The sample village is **Kondapur, Siddipet, Telangana** — four wards, clearly labelled sample data. Lakshmi (58, Ward 3) already has handpump request **#12**.

![Landing](docs/screenshots/18-landing.png)

### Villager App v2.23 — voice-first conversation (talk to it like a person)

Every step speaks first, then listens for the villager's spoken reply (Web Speech / Sarvam STT); big buttons are only mirrors.

| 1 · Location & area | 2 · Language (say it) | 3 · Voter ID / address proof | 4 · Details by voice |
|---|---|---|---|
| ![](docs/screenshots/v223/390-01-location.png) | ![](docs/screenshots/v223/390-03-language.png) | ![](docs/screenshots/v223/390-04-proof-card.png) | ![](docs/screenshots/v223/390-05-voice-details.png) |

| 5 · Listen or create a ticket | Previous problems (vote by voice) | 6 · Ticket + ask neighbours to vote | Voice updates |
|---|---|---|---|
| ![](docs/screenshots/v223/390-06-hub-listen-or-create.png) | ![](docs/screenshots/v223/390-07-previous-problems.png) | ![](docs/screenshots/v223/390-08-ticket-ask-neighbors-vote.png) | ![](docs/screenshots/v223/390-09-my-updates-voice.png) |

Earlier recording screens:

| Home | Listening | Read-back | Sent |
|---|---|---|---|
| ![](docs/screenshots/390-03-home.png) | ![](docs/screenshots/390-04-listening.png) | ![](docs/screenshots/390-06-confirm.png) | ![](docs/screenshots/390-07-sent.png) |

![Ranked needs](docs/screenshots/13-dashboard.png)

![Meeting mode](docs/screenshots/15-meeting-mode.png)

## Run it

No API keys. No `npm install`. Node 20 or Docker.

```bash
docker compose up --build
```

Open:

| URL | What |
|---|---|
| http://localhost:3000 | Landing |
| http://localhost:3000/app | Villager app. On a laptop, use a narrow window or a phone. The microphone needs `localhost` or HTTPS. |
| http://localhost:3000/admin | Panchayat console. Sarpanch **padma** / **padma-demo**. Secretary **anil** / **anil-demo**. |
| http://localhost:3000/demo | Lakshmi’s story, driven by the real API. Reset is safe and repeatable. |
| http://localhost:3000/ivr | Missed-call keypad. The demo line **9811100123** is already on the Ward 3 roll. 1 Telugu / yes, 2 Hindi / no, 3 English / vote, 9 again. |

Without Docker:

```bash
npm start     # http://localhost:3000
npm test      # pipeline, ranking, API. No keys, no network.
npm run reset # wipe data/ and reload the Kondapur sample
```

Optional keys live in [`.env.example`](.env.example). Copy to `.env` only on your machine. Never commit it. With nothing set, the app still completes the loop: pre-recorded prompts, browser speech recognition in Chrome, topic pictures if there are no words, and the keyword classifier.

| Variable | With a key | Without |
|---|---|---|
| `SARVAM_API_KEY` | Saaras speech-to-text and Bulbul speech for *dynamic* sentences only | Browser Web Speech, then the recorded “listen to your panchayat” line, plus the words on screen |
| `OPENROUTER_API_KEY` | Free model `google/gemma-4-31b-it:free` refines the category after the villager has moved on | Keyword classifier only |
| `OLLAMA_BASE_URL` | Local `qwen3:8b` if Ollama is running | Same keyword classifier |
| `SMS_WEBHOOK_URL` | POSTs `{to, body, from}` for the villager OTP. `SMS_API_KEY` is sent as a bearer token. | The code is shown on the phone and printed in the server log |

The keyword classifier always runs. An LLM never blocks the read-back.

## What a villager does

1. Tap once. That tap unlocks sound. A recording plays, and the app waits for the audio element’s `playing` event before it treats the prompt as heard.
2. Pick a language by tapping the tile. Each tile speaks its name.
3. Hear the consent, and answer yes or no by button or by voice. No means nothing is stored.
4. Enter a phone number, then the 6-digit code. With no SMS provider the code is on the screen and in the server log. The session is an httpOnly cookie, so a reload stays signed in. Log out from My data.
5. Tap a ward. A returning villager skips this if the ward is already saved.
6. Tap the mic. A waveform and a timer run. Silence stops the recording. Start and stop tones play.
7. Hear the read-back. Yes sends it. No records again. If the words were unclear, tap a picture (handpump, road, pension, ration, clinic, other). The audio is kept either way.
8. Hear the request number and how many other people raised the same thing. The ticket shows on the sarpanch dashboard and in the review queue without a reload.
9. On Village needs, vote yes or no. On My requests, play each status. When the sarpanch decides, that update appears here, including after you sign in again.

If the network drops, the recording sits in IndexedDB and sends itself when the phone is online again. If the mic is blocked, the picture topics still file a request.

## What the sarpanch sees

Ranked groups. The score, shown on every row, is:

**Score = (distinct people + ½ × net yes votes) × urgency × recency**

Urgency is the median of the people in the group (low 1, medium 1.5, high 2), unless someone reported a safety issue, which forces 2. Recency is 1.2 when someone new spoke in the last 7 days, otherwise 1. One phone counts once. Inclusion (women, people who can’t read, age, missed-call share) is beside the list and is not inside the score.

From the same console: open a group and play the clips people agreed to share, build the agenda, run meeting mode on a projector, record a decision, and post the spoken update. The secretary can recategorise, merge, split, and export a CSV with no phone numbers.

The gear opens Settings. It stores the panchayat profile, languages and voice, ranking weights, verification, notifications, staff, appearance, and a demo reset. Ranking weights are sarpanch-only. A secretary can add another secretary. Only the sarpanch can add a sarpanch. Theme, text size, voice speed, and auto-verify apply as soon as they are saved. The villager app has its own Settings, from the profile icon, for language, text size, voice speed, spoken updates, ward, and sign-out.

## How it is built

```
server.js          HTTP on port 3000. Pages, JSON API, static audio.
src/service.js     Villagers, consent, requests, agenda, decisions, updates.
src/pipeline.js    STT → gist → keyword classify → optional LLM later.
src/ranking.js     The formula above.
src/store.js       One JSON file, atomic writes. Audio clips beside it.
src/tts.js         Sarvam Bulbul for dynamic text only, cached on disk.
src/ivr.js         Keypad state machine (no telephone vendor in this release).
shared/catalog.js  Topics, prompts and UI strings in te / hi / en.
public/audio       322 recordings per language, plus beeps and a chime.
public/js          Villager app, console, recorder, playback, offline outbox.
design/ui          Approved screens the CSS was first drawn from.
```

Tickets and accounts are a JSON file in `data/` (Docker volume `vgs-data`), so a container restart keeps them. The Render free tier disk is ephemeral: a new deploy or a spin-down starts again from the Kondapur sample.

Staff sign in with a username and a scrypt password. The seeded accounts are `padma` / `padma-demo` (sarpanch) and `anil` / `anil-demo` (secretary). Both can review the queue and move a need along the legal steps. Only the sarpanch records the Gram Sabha decision, rejects a need, changes ranking weights, resets the sample, signs every staff session out, and adds another sarpanch. Only the secretary exports the full phone CSV. A secretary can add another secretary, not a sarpanch. Villagers sign in with a phone number and a one-time code. Both sessions are httpOnly cookies.

**Ward roll.** Kondapur ships with the anonymous sample plus 40 named residents (Saritha, Venkatesh, Padmavathi, Srinivas, and others), ten in each ward. Most are verified. Six are waiting on the secretary and two were rejected with a reason. A few of them raised the leaking street tap in Ward 1 and voted on it. The handpump score stays 68.4. Phones for these people are in the `98000021xx` demo range. Lakshmi remains `9876500012`. The roll stores name, phone, ward, voter ID or house number, and only the last 4 digits of Aadhaar. Staff upload a CSV from the Users page (a template is on that page) or add a row. On sign-in the phone and ward are matched to the roll:

| State | What the villager can do |
|---|---|
| Verified | Matched automatically. They can raise a need and vote in their ward. |
| Pending | Not on the roll. They send name, ward and house or voter ID. The secretary approves or rejects, with a reason. |
| Rejected | They can look around and send details again. |

Until verified, the server refuses a new need and a vote. The Users page lists every sign-in with status, date, requests and votes. The sarpanch sees `98xxxxx012`. The secretary sees the full number, and every reveal and CSV export is in the audit log.

**Sahayak.** On the home screen, Talk to Sahayak holds a short spoken conversation: what is wrong, where, since when, and how many people. It reads a summary back, then files the ticket for that verified user. If the same need is already open in the ward, it offers to add their voice (one vote) instead of a new ticket. With `OPENROUTER_API_KEY` or a reachable Ollama `qwen3:8b`, the lines come from the model as JSON. With no key, a fixed script and the keyword classifier do the same job. Speech uses Sarvam Bulbul when `SARVAM_API_KEY` is set, otherwise the recorded clips and the phone's own voice, with the words always on screen.

**Getting it done.** Only a verified resident of that ward can vote, and only once. The ranking counts those votes. Each need shows Raised, Verified, Approved, In progress, Done. Marking it done can attach a photo. Every status change is a spoken update for the people who raised it or voted, and an SMS when `SMS_WEBHOOK_URL` is set.

Zero runtime npm dependencies. The browser is the client. `/api/health` reports version, commit, which providers are live, and that the Kondapur data is a sample.

Product writing, including the acceptance tests this rebuild was checked against:

- [docs/product/04-prd.md](docs/product/04-prd.md)
- [docs/product/05-ux-and-voice-spec.md](docs/product/05-ux-and-voice-spec.md)
- [docs/product/06-technical-spec.md](docs/product/06-technical-spec.md)
- [docs/product/03-user-journey-maps.md](docs/product/03-user-journey-maps.md)
- [docs/QA.md](docs/QA.md) — pass / fail against the product checklist

The approved screens are in [design/ui](design/ui). Brand marks are in [brand](brand) and copied into `public/img` for the favicon, PWA and headers.

## Licence

MIT. See [LICENSE](LICENSE).
