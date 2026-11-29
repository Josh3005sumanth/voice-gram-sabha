# Voice Gram Sabha

Villagers raise what the village needs by speaking. The sarpanch gets one ranked list, with the reason for every rank written out. After the Gram Sabha, everyone hears the decision in their own language.

Built for the Scaler × Wispr Flow hackathon, theme *India Runs on Voice*, and meant to be used by a real gram panchayat: Telugu first, then Hindi and English, on a cheap Android phone in Chrome. The sample village is **Kondapur, Siddipet, Telangana** — four wards, clearly labelled sample data. Lakshmi (58, Ward 3) already has handpump request **#12**.

![Landing](docs/screenshots/18-landing.png)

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
| http://localhost:3000/admin | Panchayat console. Demo PIN **1234** (sarpanch or secretary). |
| http://localhost:3000/demo | Lakshmi’s story, driven by the real API. Reset is safe and repeatable. |
| http://localhost:3000/ivr | Missed-call keypad. 1 Telugu / yes, 2 Hindi / no, 3 English / vote, 9 again. |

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
| `ADMIN_PIN` | Your PIN | `1234` |

The keyword classifier always runs. An LLM never blocks the read-back.

## What a villager does

1. Tap once. That tap unlocks sound. A recording plays, and the app waits for the audio element’s `playing` event before it treats the prompt as heard.
2. Pick a language by tapping the tile. Each tile speaks its name.
3. Hear the consent, and answer yes or no by button or by voice. No means nothing is stored.
4. Enter a phone number on the big pad and tap a ward.
5. Tap the mic. A waveform and a timer run. Silence stops the recording. Start and stop tones play.
6. Hear the read-back. Yes sends it. No records again. If the words were unclear, tap a picture (handpump, road, pension, ration, clinic, other). The audio is kept either way.
7. Hear the request number and how many other people raised the same thing.
8. On Village needs, vote yes or no. On My requests, play each status. When the sarpanch decides, that update appears here.

If the network drops, the recording sits in IndexedDB and sends itself when the phone is online again. If the mic is blocked, the picture topics still file a request.

## What the sarpanch sees

Ranked groups. The score, shown on every row, is:

**Score = (distinct people + ½ × net yes votes) × urgency × recency**

Urgency is the median of the people in the group (low 1, medium 1.5, high 2), unless someone reported a safety issue, which forces 2. Recency is 1.2 when someone new spoke in the last 7 days, otherwise 1. One phone counts once. Inclusion (women, people who can’t read, age, missed-call share) is beside the list and is not inside the score.

From the same console: open a group and play the clips people agreed to share, build the agenda, run meeting mode on a projector, record a decision, and post the spoken update. The secretary can recategorise, merge, split, and export a CSV with no phone numbers.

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
design/ui          Approved screens. public/css is generated from them.
```

Zero runtime npm dependencies. The browser is the client. `/api/health` reports version, commit, which providers are live, and that the Kondapur data is a sample.

Product writing, including the acceptance tests this rebuild was checked against:

- [docs/product/04-prd.md](docs/product/04-prd.md)
- [docs/product/05-ux-and-voice-spec.md](docs/product/05-ux-and-voice-spec.md)
- [docs/product/06-technical-spec.md](docs/product/06-technical-spec.md)
- [docs/product/03-user-journey-maps.md](docs/product/03-user-journey-maps.md)
- [docs/QA.md](docs/QA.md) — pass / fail for the 33-row checklist

The approved screens are in [design/ui](design/ui). Brand marks are in [brand](brand) and copied into `public/img` for the favicon, PWA and headers.

## Licence

MIT. See [LICENSE](LICENSE).
