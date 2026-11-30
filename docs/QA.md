# QA · Voice Gram Sabha rebuild

Checked on 29 Nov 2026 against the 33-row plan in [docs/product/04-prd.md](product/04-prd.md) §10.

**How it was run.** `npm test` (node:test, no API keys). Then `node scripts/e2e.js`: headless Chrome with `--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, `--use-file-for-fake-audio-capture` (a generated tone, because Chrome's silent fake mic never tripped the speech detector) and `--autoplay-policy=no-user-gesture-required`. Viewports 390×844, 360×640 and 1440×900. No `SARVAM_API_KEY`, no `OPENROUTER_API_KEY`, no Ollama.

**Not done here.** A real Android phone on the Render HTTPS URL, Chrome on Slow 3G, and desktop Edge. Those rows are marked accordingly.

| # | Result | What happened |
|---|---|---|
| QA-01 | Pass | `docker compose up --build` with no `.env` serves `/` and `/api/health` on port 3000. See the run note at the bottom. |
| QA-02 | Not run | Needs a real Android phone on the deployed HTTPS URL. The app refuses the mic off HTTPS (`insecure` screen) and Render is configured to terminate TLS. |
| QA-03 | Pass | First tap plays a prompt. Headless confirmed `currentSrc` was `/audio/en/VP-02.mp3` with `currentTime > 0` (the `playing` event, not a timer). |
| QA-04 | Pass | Telugu tile selected in the browser. All 322 clips × te/hi/en (970 files including beeps, chime, silence) returned HTTP 200. Selection is stored in `localStorage` and kept across reload. |
| QA-05 | Pass (tap) | Yes continues and is posted to `/api/consents`. No goes to the polite exit (`/api/consents/declined`). Spoken yes/no was not driven: headless Web Speech returned nothing. The same matcher is unit-tested for అవును / हाँ / yes and లేదు / नहीं / no. |
| QA-06 | Pass | On-screen pad, no OS keyboard. Ward 3 saved. Both steps play a prompt. |
| QA-07 | Pass with a fake mic | Start and stop tones, live waveform, timer, processing, then read-back. The fake mic is a tone, not Telugu speech, so the read-back offered topic pictures and Handpump was tapped. A Telugu transcript with no key is covered by the unit and API tests (`చేతి పంపు` → handpump). |
| QA-08 | Not run in the browser | “No” twice, then “send as it is”, was not clicked in headless. Discard returns to recording in the client. |
| QA-09 | Pass | Request **130** (390px) and **131** (1440px). “+23 others” spoken-number screen, replay button on the ticket. |
| QA-10 | Not timed with a person | The scripted path from mic to number is a few seconds and does not require reading. A stopwatch with a repeat user was not run. |
| QA-11 | Pass | The new handpump voice joined Ward 3. The dashboard showed 25 people and score 73.2 (the formula moved because D went from 23 to 25) well under 60s. Fresh seed is still 68.4. |
| QA-12 | Pass | Unit test: the same phone raising the handpump again does not increase D. |
| QA-13 | Pass | “Why #1” shows people + ½ × net yes × urgency × recency. Fresh seed: 23 + ½×11 × 2 × 1.2 = **68.4**. |
| QA-14 | Pass (API) | Group detail plays only clips with voice-share consent. A declined share is stored and excluded by `shareVoice`. Not clicked as a separate browser persona. |
| QA-15 | Pass | Handpump added to the agenda from the dashboard. Agenda screen lists it. Voting opens with the group. |
| QA-16 | Pass (tap and API) | Vote endpoint records yes and replaces a second vote. The needs screen has yes/no buttons and a mic. Spoken అవును / हाँ / yes was not produced by headless speech recognition. |
| QA-17 | Pass | Meeting mode at 1440×900. Approve posted the decision. |
| QA-18 | Pass for the fixed phrase | Decision “approve” with work date Monday. Villager timeline, Telugu: “చేతి పంపు రిపేర్ గురించి మీ పంచాయతీ నుండి సమాచారం: దీనికి ఆమోదం లభించింది. సోమవారం పని మొదలవుతుంది.” Hindi and English strings are on the same update. A typed note is shown; without a Sarvam key it is not synthesised. |
| QA-19 | Pass | `/api/tts` returns 503 with no key. The villager still heard the pre-recorded status phrase. No silent step in the e2e. |
| QA-20 | Partial | Offline screen renders and the outbox is IndexedDB. Airplane-mode record → reconnect → one sync was not executed in this run. |
| QA-21 | Partial | Service worker caches shell and audio as they are fetched, and the app warms the prompt pack after boot. A full offline walk of every screen was not done. |
| QA-22 | Partial | Mic-denied screen (VP-31, topic pictures) was opened and screenshotted. Chrome’s fake UI grants the mic, so the real permission-denied branch was not triggered. The low-confidence picture fallback did complete a request in the main loop. |
| QA-23 | Pass (API) | `POST /api/ivr/webhook/missed-call` then digits 1 (Telugu), 1 (end recording; sample phrase when there is no audio), 1 (confirm). Request number returned. The `/ivr` keypad page is the same machine. Real telephony is out of this release. |
| QA-24 | Pass | 360×640 home: `scrollWidth === innerWidth === 360`. Targets on the home mic are well above 48px. |
| QA-25 | Not run | No 2G throttle timing. |
| QA-26 | Partial | CSV export has no phone numbers (API test). Recategorise, merge and split are on the review screen and the API; they were not clicked in the browser. |
| QA-27 | Partial | Same audio hash from the same person returns the existing request (service). A burst script was not run. The review queue shows the low-confidence seed items. |
| QA-28 | Pass | `deleteMe` removes the phone, token and audio. The group’s person-count stays. Unit tested. |
| QA-29 | Pass | Secretary login sees Lakshmi’s number `9876500012`. Sarpanch sees the masked form with dots. Logins are audited. |
| QA-30 | Pass | The whole e2e loop ran with no keys. |
| QA-31 | Partial | Desktop Chrome only. Edge was not installed. |
| QA-32 | Pass | Two `POST /api/demo/reset` calls return the same counts. Handpump is rank 1 at 68.4 both times. `/demo` plays that story against the live API. |
| QA-33 | Not run | Render cold start after 20 minutes idle was not measured. |
| QA-34 | Pass | Ward roll: phone + ward on the roll is verified. A 12-digit Aadhaar is rejected and never stored. An unmatched phone can browse, and `createDraft` and `vote` return 403 until a claim is approved. |
| QA-35 | Pass | Users list: sarpanch sees `90xxxxx455`, secretary sees the full number. Approve with a reason is audited. CSV export is audited. |
| QA-36 | Pass | An unverified yes-vote does not change the handpump score. A verified resident of another ward gets `WRONG_WARD`. |
| QA-37 | Pass | Sahayak with no key walks problem, place, since and how many, then offers to join the open Ward 3 handpump instead of filing a second ticket. |
| QA-38 | Pass | Marking the need done stores a PNG proof and queues a spoken update for the people on that need. The group leaves the open ranking. |
| QA-39 | Pass (browser) | Screenshots at 390 and 1440: Users, verified and pending states, Sahayak captions and the speaking avatar. `docs/screenshots/users-*.png`, `verify-*.png`, `sahayak-*.png`. |
| QA-40 | Pass | Settings persist per panchayat and per villager. Defaults keep the handpump at 68.4. A higher medium urgency raises the street-tap score. Safety still forces urgency 2, so the handpump stays 68.4. A secretary cannot change ranking. Auto-verify off leaves a new roll match unverified and keeps Lakshmi verified. Spoken updates can be switched off. Screenshots: `settings-1440.png`, `settings-390.png`, `app-settings-390.png`. |
| QA-41 | Pass | Console Settings at 1024 looked unstyled because the villager service worker (scope `/`) served `/css/*` cache-first, so Brave kept a stylesheet from before Settings existed. CSS and JS are now network-first, the cache name changes with the release, and stylesheet URLs carry `?v=`. No horizontal overflow at 1440, 1280, 1024, or 390. Screenshots: `settings-fixed-1024.png`, `settings-fixed-390.png`. |
| QA-42 | Pass (local) | `node scripts/villager-e2e.js` on Chrome Android at 390×844 and 360×740, slow 3G for first open: OTP wrong code, resend, ward, reload stays signed in, sign out, pending claim approved live, rejection reason, unverified vote explanation, mic fallback plus offline retry, Sahayak duplicate vote, village-needs vote, inbox after Approved / In progress / Done with photo, settings persist. Strip: `docs/screenshots/villager-e2e-strip.png`. |
| QA-43 | Pass | Review queue works for the sarpanch and the secretary. Row click and the checkbox stay in step, the detail panel stays beside the list at 1024, Play clip shows Stop or a clear "no recording" message, Flag leaves Needs a listen, Merge toasts an Undo, and Mark reviewed updates the tab and sidebar counts. Screenshots: `review-queue-fixed-1024.png`, `review-queue-after-merge-1024.png`. |
| QA-44 | Pass | Judge-readiness. Console at 390: login card does not overflow, Fill secretary does not cover Sign in, sidebar is a drawer, ranked needs are cards, no sideways scroll. Reset and sign-out-all require the sarpanch. Status jumps (Done before approval) are refused. Another ward’s vote says which ward can vote. Phone must be 10 digits starting 6–9. Handpump is verified and on the agenda at 68.4. Screenshots: `console-phone-login-390.png`, `console-phone-dashboard-390.png`, `villager-settings-390.png`, `village-needs-otherward-390.png`. |
| QA-45 | Pass | Landing no longer widens a phone. At 360, 390, 412 and 430 the marketing page, villager app, console login, dashboard, meeting mode and demo story all have `scrollWidth` within the visual viewport. Screenshot: `landing-phone-412.png`. |
| QA-46 | Pass | Ranked-need cards at 360–430 keep one line for the stepper, a compact rank-and-icon, a 44px action at the title’s top right, and matching vote and score bars. Desktop stays a table. Screenshot: `ranked-needs-phone-412.png`. |

## Loop that was proved

At 390×844 and again at 1440×900, with no keys: tap to unlock audio → Telugu → consent → phone pad → Ward 3 → record → read-back → confirm → request number and “+23 others”. On the console: the group is rank 1, “Why #N” matches the formula, add to agenda, meeting mode, Approve. The villager’s timeline then contains the Telugu approval, including “work starts Monday”.

Screenshots: `docs/screenshots/` (`390-*`, `1440-*`, `12-login` through `18-landing`, `agenda`, `demo`, `ivr`). Machine-readable summary: `docs/screenshots/e2e-result.json`.

## Docker

`docker compose up --build` with no `.env` file. Container healthy, `GET /api/health` 200, `providers.llm` is `keywords`, `providers.stt` is `browser`.

## Known limits (honest)

- Fixed prompts are recordings. Dynamic sentences (a sarpanch’s free-text note, an unusual read-back) need `SARVAM_API_KEY` for Bulbul, otherwise the phone speaks them with `speechSynthesis` only when that language’s voice is installed, otherwise the generic “listen to your panchayat” clip plus the words on screen.
- Speech-to-text without a key is the browser’s Web Speech API (Chrome and Edge). Other browsers, and a tone with no words, fall through to topic pictures. The audio is still saved.
- Missed-call is a keypad simulator (`/ivr`), not a phone network.
- One panchayat (Kondapur), sample people, JSON file on disk. Reset with `POST /api/demo/reset` or `npm run reset`.
- The console’s Telugu toggle is labelled and not a second translation of the desktop chrome. Villager screens are Telugu-first, then Hindi and English.
