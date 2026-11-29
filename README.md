# 🎤 Voice Gram Sabha

**Villagers raise local needs by speaking in their own language. Sarpanches get a ranked agenda backed by real voices.**

Built for **Scaler × Wispr Flow "India Runs on Voice"**, theme: *Public infrastructure and civic services*.

> In India's 2.5 lakh+ gram panchayats, Gram Sabhas decide budgets and welfare lists, but women, daily-wage workers, elderly people and anyone who can't read or write rarely get heard. Voice Gram Sabha lets anyone raise a need in **30 seconds, by voice, in their own language**. Requests get counted, grouped and ranked for the sarpanch. Villagers then **vote by voice** and **hear back by voice** when something is decided.

![Landing for judges](docs/screenshots/landing.png)

![Sarpanch dashboard](docs/screenshots/dashboard.png)

| Pick a language by sound | Pulsing mic + spoken hint | Listening (timer ring, waveform) | Spoken read-back | Sent + "others like you" | Vote by voice |
|---|---|---|---|---|---|
| ![](docs/screenshots/villager-390-01-language.png) | ![](docs/screenshots/villager-390-03-mic-idle.png) | ![](docs/screenshots/villager-390-04-mic-listening.png) | ![](docs/screenshots/villager-390-05-confirm.png) | ![](docs/screenshots/villager-390-06-sent.png) | ![](docs/screenshots/villager-390-07-vote.png) |

Also tested on a small 360×640 Android phone (`docs/screenshots/villager-360-*.png`), in dark mode (`villager-390-10-dark.png`, `dashboard-dark.png`), plus the demo mode (`demo-*.png`) and the missed-call simulator on a feature phone (`villager-390-09-missed-call.png`).

---

## 🚀 Run it (one command, no keys)

```bash
docker compose up --build
```

Then open:

| URL | Who it's for |
|---|---|
| http://localhost:3000 | 🏠 **Landing page**: one-screen pitch with entry points to everything below |
| http://localhost:3000/app | 📱 **Villager app** (open it in a mobile viewport, or on your phone) |
| http://localhost:3000/admin | 🏛️ **Sarpanch dashboard**. Demo PIN: **`1234`** |
| http://localhost:3000/demo | 🎬 **Demo mode**: a guided 10-step story that drives the phone and the dashboard side by side |

You don't need a `.env` file or any API keys. The app starts with **30 realistic sample requests across 4 wards** in Hindi, Telugu, Tamil, Marathi, Bengali and English, plus agenda items, votes and updates.

**Without Docker** (Node ≥ 20, no `npm install` needed because there are zero dependencies):

```bash
npm start          # http://localhost:3000
npm test           # 17 tests, built-in node:test runner
npm run reseed     # wipe data and reload the samples
```

> 🎙️ Speech recognition needs **Chrome or Edge** (desktop or Android) and a page served from `localhost` or HTTPS. In other browsers the app switches automatically to tap-a-phrase or typing, so the demo never dead-ends.

### Optional AI (`.env.example`) — all free tiers work

```bash
cp .env.example .env    # fill in only what you have; never commit .env
docker compose up --build
```

| Variable | What it unlocks | Without it |
|---|---|---|
| `SARVAM_API_KEY` | Sarvam AI for Indian languages: **speech-to-text** (`saaras:v4`) on every recording, **translation** to English, natural **text-to-speech** (`bulbul:v3`, MP3 for slow networks, cached) in all 6 languages, and translation of the sarpanch's free-text updates | Browser Web Speech API for STT and TTS, a keyword-based English gist, and pre-translated status messages in all 6 languages |
| `OPENROUTER_API_KEY` (+ `OPENROUTER_MODEL`, default **free** `google/gemma-4-31b-it:free`) or `OPENAI_API_KEY` | Hosted LLM classification (topic, issue, ward, urgency) and a one-line summary | Next option below |
| `OLLAMA_BASE_URL` + `OLLAMA_MODEL` (default `qwen3:8b`) | **Free local LLM on your laptop.** Run `ollama pull qwen3:8b && ollama serve`; Docker reaches it at `http://host.docker.internal:11434` (already the compose default). Qwen3 `<think>` output is handled | Built-in multilingual keyword classifier |
| `ADMIN_PIN` | Your own sarpanch PIN | `1234` |

**LLM provider order:** OpenRouter/OpenAI key → local Ollama (if it answers within 1.5 s; re-checked every 30 s) → keyword classifier. The app always boots, with or without any of them. Each AI call has a timeout and an offline fallback; the dashboard's **AI engine** card shows the active classifier and voice engine, and every request records which engine processed it.

---

## ✨ Features

### 📱 Villager app (mobile-first, almost no text)
- **Zero-reading onboarding**: a pulsing 🔊 greeting button speaks "namaste" in several languages, a 🌐→📱→🎤 progress trail shows where you are, and the mic screen shows a bouncing 👆 hint and repeats the spoken instruction if nothing happens for 9 seconds.
- **Illustrated topic chips** (handpump, road, pension, ration, clinic, drain): one tap fills in a typical request in your language, read back for confirmation. No words on screen.
- **A big number pad** for the phone number, so nobody needs the phone's keyboard.
- **Clear states**: idle (pulsing mic) → listening (red mic, live waveform, a 30-second timer ring and a running clock) → processing (blue spinner) → read-back → sent (confetti, a crowd of faces showing how many others raised the same need, and a 📨→📊→🗳️→📢 path showing what happens next). Offline and microphone-blocked banners are icon-only.
- **Language picker by sound**: six large tiles (हिंदी, తెలుగు, தமிழ், मराठी, বাংলা, English). Each one says its name aloud when tapped.
- **Phone-number login with no password**. Pick your ward with one tap 🏘️. Optional icon taps for 👩/👨 and 📖✓/📖✗ (can or can't read) feed the inclusion metrics.
- **One huge mic button 🎤**: tap, speak, tap again. Live words appear as you talk. The raw audio clip is recorded at 16 kbps (about 40 KB for 20 s, fine on 2G or 3G) so the sarpanch can hear the real voice.
- **Spoken confirmation in your language**: *"समझ गए। आपने कहा: … भेजने के लिए ✓ दबाइए, दोबारा बोलने के लिए 🔁"*. Then ✓ to send or 🔁 to re-record.
- **After sending you hear how many others raised the same need** (👥 7), so you know you've been counted.
- **🗳️ Vote tab**: each agenda item plays its question (*"Should handpump repair in ward 4 come first? Say yes or no."*). Answer by **voice** (haan / nahi, avunu / ledu, ஆம் / இல்லை, হ্যাঁ / না, yes / no) or with the big ✓ ✗ buttons. Live 👍 / 👎 bars appear after you vote.
- **📢 Updates tab**: the panchayat's decisions in your language with ▶️ play buttons and "play all". Your ward's updates come first.
- **📞 Missed-call simulation**: the same flow as an IVR callback. Ringing → spoken welcome → beep → speak → read-back → keypad **1** send / **2** re-record / **3** hear updates.
- **Accessibility**: at most about 5 words per screen, an icon on every control, `aria-label`s throughout, 64–110 px touch targets, a high-contrast dark theme, haptic feedback, and a 🔊 replay button for every prompt.
- **Never dead-ends**: no speech recognition → sample phrases plus typing. No device voice for a language → falls back to the default voice with a notice. No network for AI → offline classifier.

### 🏛️ Sarpanch dashboard (desktop)
- **KPI header** with 14-day sparklines (voice requests, villagers heard, grouped needs, votes, missed calls) and an **AI engine** card showing the active classifier (OpenRouter / Ollama / offline keywords) and voice engine (Sarvam / browser).
- **Ward heat map**: each ward tile is shaded by total need score, shows its top issue icons and urgent count; click to filter.
- **Agenda board** (Raised → On agenda → Villagers voting → Done) with live yes/no bars and a one-click *Mark done* that speaks the result to villagers.
- **Ranked village needs**: gold/silver/bronze rank badges, a 14-day trend sparkline per issue, an urgency colour stripe, a score bar relative to the top issue, and score = *people who raised it × urgency weight*. Each issue shows the topic, ward, urgency badge, languages spoken and people count.
- **▶️ Voice clips**: plays the villager's real recording, or speaks the transcript in its original language for the seeded samples. Expand an issue to see every transcript with its English translation.
- **Filters** by ward and topic. **➕ Add to Gram Sabha agenda** in one click, which immediately sends a spoken vote prompt to villagers.
- **Agenda and live vote counts** as yes/no bars with turnout.
- **📢 Send a voice update**: pick a ready-made status (approved, inspection, agenda, forwarded, started, done), optionally type or 🎤 dictate a note, and it's delivered **in all 6 languages**. Marking an issue *done* resolves it.
- **🌱 Impact panel** with ring charts, live from the data and matching the Round 1 pilot plan:
  - **Reach**: voices heard vs. the ~8 people who usually speak at a Gram Sabha
  - **Inclusion**: % women, % who can't read or write, % aged 60+, % who spoke an Indian language
  - **Action**: how many of the top 5 issues are on the agenda, and how many are resolved
  - **Speed**: average time from request to first voice update
- **🆕 Live feed** with a toast when a new voice request arrives. The dashboard polls every 3 s, so a new request shows up ranked within seconds (the target was under a minute).

### 🎬 Demo mode (`/demo`)
A scripted, captioned story that drives the **real** app and dashboard side by side through the same code paths a user triggers. It's built for recording the demo video:
1. Lakshmi (Ward 4, can't read) picks Hindi by sound → 2. logs in with her phone number → 3. speaks about the broken handpump → 4. hears the confirmation and sends → 5. the issue jumps to **#1** on the dashboard and a villager clip plays → 6. the sarpanch adds it to the agenda → 7. villagers vote by saying **"हाँ"** → 8. the sarpanch posts "Approved, work starts Monday" and Lakshmi hears it in Hindi → 9. the impact panel → 10. the missed-call flow.

The demo resets the sample data first, so every take is identical.

---

## 🧠 How it works

```
 📱 Villager (browser)                         🖥️ Node server (zero deps)                   🏛️ Sarpanch
 ───────────────────────                       ──────────────────────────                   ──────────
 🎤 Web Speech API (hi-IN, te-IN…)  ──────┐
 🎙️ MediaRecorder clip (16 kbps)    ──────┼─▶ POST /api/requests
 ⌨️ / 💬 fallback phrases           ──────┘      │
                                                 ├─ 1. STT       Sarvam saaras:v4 (if key) · browser STT fallback
                                                 ├─ 2. Translate Sarvam translate → English (if key)
                                                 ├─ 3. Classify  keyword engine (always) → LLM override (OpenRouter free / Ollama)
                                                 │               topic · issue · ward · urgency · summary
                                                 ├─ 4. Group     same ward + topic + issue (Jaccard for "other")
                                                 └─ 5. Store     JSON file DB (atomic writes) + audio files
                                                                         │
 🔊 speechSynthesis / Sarvam TTS  ◀── /api/tts, /api/updates            ├──▶ GET /api/admin/issues  (ranked)
 🗳️ voice yes/no → POST /api/votes                                      ├──▶ agenda, votes, impact, feed
                                                                         └──◀ POST /api/admin/updates → 6 languages
```

**Why it's more than a speech-to-text wrapper:** the voice loop is closed. Villagers speak, get read back, are counted, vote by voice and **hear back** by voice. The language pack (`shared/i18n.js`) holds every prompt, vote question and status message in 6 languages, so the full loop works even with no AI keys, on any phone with a browser.

### Project layout
```
server.js              HTTP server, static files, routing, graceful shutdown
src/http.js            tiny router, JSON body parser, gzip static server
src/routes.js          villager + admin JSON APIs (PIN-protected admin)
src/pipeline.js        STT → translate → classify → group → store
src/classify.js        offline multilingual classifier (6 languages, ward aliases, urgency)
src/grouping.js        issue grouping + ranking (people × urgency)
src/metrics.js         impact metrics (reach, inclusion, action, speed)
src/ai.js              optional Sarvam + OpenAI-compatible LLM clients with timeouts
src/store.js           JSON-file database with atomic, batched writes
src/seed.js            30 sample requests, agenda, votes, updates
shared/i18n.js         prompts, issue names, statuses, yes/no words in 6 languages (browser + server)
public/                landing.html, index.html + app.js (villager), admin.html + admin.js, demo.html + demo.js,
                       voice.js (TTS/STT/recorder/beep), style.css (tokens + villager), desk.css (landing, dashboard, demo)
test/core.test.js      classifier, grouping, pipeline, i18n, metrics tests
test/llm.test.js       free-LLM chain: Ollama mock (qwen3 <think>), fallback, OpenRouter free default
```

### API (selected)
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/login` | `{phone, lang, ward, gender?, literate?}`, no password |
| POST | `/api/requests` | `{phone, lang, transcript?, audio? (data URL), source}` → classified + grouped |
| GET | `/api/agenda?lang&phone` | agenda items with the spoken prompt in the user's language |
| POST | `/api/votes` | `{phone, agendaId, vote}` or `{transcript: "haan"}` |
| GET | `/api/updates?lang&ward` | localized updates |
| POST | `/api/transcribe` | `{audio, lang}` → Sarvam STT transcript, read back before sending |
| POST | `/api/preview` | `{transcript}` → instant offline topic guess for the confirm card |
| GET | `/api/tts?lang&text` | Sarvam TTS MP3, cached (501 "key not set" → browser voice) |
| GET | `/api/admin/issues?ward&topic` | ranked issues (`x-admin-pin` header) |
| GET | `/api/admin/impact` | impact metrics |
| POST | `/api/admin/agenda`, `/api/admin/updates`, `/api/admin/reset` | sarpanch actions |

---

## 🌍 Built for slow connections and small phones
- **No frameworks, no web fonts, no npm dependencies.** Icons are one cached SVG sprite (`public/icons.svg`). The whole villager app (HTML, JS, CSS and the 6-language pack) is about 22 KB gzipped.
- Gzip and cache headers on static files. Audio clips are 16 kbps Opus.
- Tested at 360×640 (a small Android phone) and 390×844.
- Works as an installable web app (`manifest.webmanifest`).

## ⚠️ Known limitations (prototype)
- **Free LLMs** have rate limits (OpenRouter `:free` models) or need a laptop running (Ollama), so the keyword classifier always runs first and the LLM only refines it.
- **Browser speech varies by device.** Chrome on Android has Hindi, Telugu, Tamil, Marathi and Bengali recognition. Desktop TTS voices for some Indian languages may be missing, in which case the app uses the default voice and shows a notice. Setting `SARVAM_API_KEY` gives consistent server-side STT and TTS.
- **The keyword classifier** covers common civic vocabulary. Unusual phrasing falls back to "other" until an LLM key is set. Without Sarvam, non-English requests get a short English *gist* (clearly labelled), not a full translation.
- **The missed call is simulated** in the browser. A real deployment would use an IVR/telephony provider (e.g. Exotel or Twilio) with the same pipeline.
- **Auth is demo-grade**: phone numbers aren't OTP-verified, and the admin view uses one shared PIN. Production would need OTP, per-official accounts and an audit log.
- **The JSON file store** suits a single panchayat demo. Production would use Postgres.

## 🗺️ Next steps
Real IVR number (missed call → callback), Sarvam streaming STT for dialects, OTP login, block/district roll-up dashboards, WhatsApp voice-note intake, and a pilot in 3 panchayats measuring the impact panel metrics.

## License
MIT
