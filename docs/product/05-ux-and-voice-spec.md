# 05 · UX & Voice Design Spec

**Product:** Voice Gram Sabha
**Author:** Josh Sumanth Veluri, AI Product Designer, Hyderabad
**Version:** v1.0, 29 Nov 2026
**Read with:** 03 Journeys, 04 PRD (F-IDs and T-IDs), 06 Technical Spec (audio pipeline)

## 1. Design principles

| # | Principle | Rule | Why (root cause) |
|---|---|---|---|
| D1 | **Voice never fails silently** | Every fixed prompt is a pre-recorded natural audio file. Live TTS is only for dynamic text, and it always has a pre-recorded fallback. A 🔊 replay button on every prompt. | R3. The Round 1 prototype was silent on a real phone (06 §2). |
| D2 | **Zero reading** | ≤ 5 words per villager screen. An icon on every control. Numbers spoken, not just shown. | R3 |
| D3 | **Big, forgiving targets** | Touch targets ≥ 48 px (primary ≥ 64 px, mic 140 px). Spacing ≥ 12 px. Undo or retry everywhere. | Low dexterity, small screens |
| D4 | **High contrast, calm** | WCAG 2.2 AA minimum (4.5:1 text, 3:1 large and icons). Dark text on cream. One primary action per screen. | Outdoor sunlight, weak eyesight |
| D5 | **One path, always forward** | Linear flows, no menus for villagers, auto-advance after a prompt with a visible pulse | Low digital literacy |
| D6 | **Show you were counted** | Spoken request number, crowd count, hear-back | R7, trust |
| D7 | **Works on the worst case first** | 360×640, 2G, offline, mic denied, no TTS voice: each has a designed state | R4 |

## 2. Brand and visual tokens

**Logo:** "Circle Voice": a speech bubble holding three neighbours, with the centre figure larger. Tagline: *Many people, one voice.*

| Token | Value | Use |
|---|---|---|
| `--terracotta` | #B8431F | Primary actions, mic button, brand |
| `--terracotta-soft` | #D98260 | Secondary figures, progress |
| `--cream` | #FFF4E0 | Villager app background |
| `--ink` | #1C2420 | Text (contrast on cream ≈ 15:1 *(computed)*) |
| `--ok` | #1E7B4A | ✓ confirm, "yes" |
| `--no` | #B3261E | ✗, recording-active ring |
| `--info` | #1F5FA8 | Processing, links on the dashboard |
| Type | System UI + Noto Sans Telugu and Devanagari | Villager body ≥ 20 px; labels ≥ 18 px; dashboard 14–16 px |
| Radius / elevation | 20 px cards, 999 px mic; one shadow level | Friendly, tactile |
| Motion | Pulse 1.2 s (idle mic); ring timer; reduced-motion respected | State clarity |

## 3. Villager app: screen-by-screen

All screens have: a 🔊 replay button (top right, 56 px), a progress trail of icons (🌐 → ✋ → 📱 → 🏘️ → 🎤), and an offline badge when offline. **Words shown are in the selected language.** The English here is for reference.

| ID | Screen | Visible words (≤ 5) | Elements | Audio on enter | Primary action | Feature |
|---|---|---|---|---|---|---|
| V-00 | Start | "Tap to start" | Full-screen logo circle, pulsing | None (autoplay is blocked until a tap [S19]). The first tap unlocks audio, then VP-02 plays. | Tap anywhere | F13 |
| V-01 | Language | Language names only | 6 tiles (2×3), script name + icon. Tamil, Marathi and Bengali marked "soon" in R1. | VP-01 (each tile speaks on tap) | Tap a tile | F1 |
| V-02 | Consent | "Your voice, your choice" | ✓ (green) / ✗ (red) at 72 px, 🔊. Optional mic for spoken "yes". | VP-03, then VP-03a (sharing) | ✓ or "yes" | F2, F16 |
| V-03 | Phone | "Your number" | Big number pad (72 px keys), digits spoken as typed, ⌫ | VP-04 | ✓ when 10 digits are entered | F2 |
| V-04 | Ward | "Your ward" | Ward tiles: number + landmark icon (temple, school, tank) | VP-04b | Tap a ward | F2 |
| V-05 | Home (mic idle) | "Tell your need" | 140 px terracotta mic, pulsing; tabs: 🎤 Speak · 🗳️ Vote · 📢 News; 6 topic pictures below (fallback) | VP-05 (replays after 9 s idle, max 2 times) | Tap mic | F3 |
| V-06 | Listening | "Listening…" | Red ring timer (60 s), live level bars, elapsed seconds, ⏹ stop | Start tone + VP-06 | Tap to stop / auto-stop | F3 |
| V-07 | Processing | "One moment" | Blue spinner around the mic | VP-07b (and a soft tick loop if it takes > 3 s) | n/a | F6, F13 |
| V-08 | Confirm | "Is this right?" | Topic icon + ward chip + short summary (in the user's language), ✓ 72 px, 🔁 72 px, ▶ hear my recording | VP-08 / VP-08b | ✓ / "yes" | F4 |
| V-09 | Sent | "Sent · No. 12" | Big ✓ animation, crowd of faces with "+7", next-steps path 📨 → 📊 → 🗳️ → 📢 | VP-10 then VP-11 | "Hear again" / Home | F4, F7 |
| V-10 | Vote | "Choose first?" | One card per agenda item: icon, ward, ▶ question, big ✓ / ✗, mic for spoken yes or no; result bars after voting | VP-12, VP-13, VP-14 | ✓ / ✗ / speak | F10 |
| V-11 | News | "Panchayat news" | List: my requests first (status icon), ▶ per item, ▶▶ play all | None (the user taps play) | ▶ | F11, F12 |
| V-12 | Offline state | (badge) "Offline" | Cloud-off icon. The queue count appears on the Speak tab. | VP-30 on save | n/a | F14 |
| V-13 | Mic blocked | "Allow mic" | Animated guide (lock icon → mic toggle), 6 topic pictures as an alternative | VP-31 | Tap a picture | F3 |
| V-14 | Missed-call simulator | "Call panchayat" | Phone-style screen, ringing, keypad 1–9, call timer | VP-20 to VP-25 | Keypad | F5 |
| V-15 | My data | "My data" (🔒) | Hear what we hold, delete my data, change voice sharing | VP-33 | Delete (with confirm) | F16 |

### 3.1 State model (every interactive villager screen)

| State | Visual | Audio | Exit |
|---|---|---|---|
| **Idle** | Pulsing primary control | Prompt plays once; replays after 9 s (max 2) | User taps |
| **Listening** | Red ring + level bars + timer | Start tone | Tap stop / 3 s silence / 60 s |
| **Processing** | Blue spinner | "One moment…" + soft tick | Result or timeout (8 s) → fallback read-back VP-08b |
| **Confirm** | ✓ / 🔁, summary chip | Read-back VP-08 | ✓ / 🔁 / "yes" / "no" |
| **Sent** | Big ✓, number, crowd | VP-10 | Auto to Home after 6 s, or tap |
| **Error** | Amber triangle icon, 🔁 | VP-32 ("Your voice is safe") | Retry. The local copy is kept. |
| **Offline** | Cloud-off badge, queue count | VP-30 on save | Auto-sync when back online |
| **Permission denied** | Lock + mic guide, pictures | VP-31 | Picture fallback or retry |
| **No TTS voice** | n/a (invisible to the user) | Pre-recorded generic phrase | n/a |

## 4. Sarpanch and secretary dashboard (desktop-first, responsive)

| ID | Screen | Content | Key interactions | Roles | Feature |
|---|---|---|---|---|---|
| D-01 | Login | Logo, GP name, phone + OTP (R2) / PIN (R1) | Login; language EN + Telugu | All officials | F18 |
| D-02 | Ranked needs | KPI strip (new today, people heard, women's share, open on agenda); ranked list: rank badge, topic icon, title, ward, 👥 D, 🗳️ yes/no, urgency chip, age, languages, score bar, "why" ⓘ | Filter ward/topic/status/urgency; sort; open group; "Add to agenda" | Sarpanch, secretary | F7, F8 |
| D-03 | Group detail | Summary (EN + state language), counts by ward and gender (≥ 5 only), sample clips (consented), transcripts + translations, timeline | ▶ clips; add to agenda; post update; (secretary) merge, split, recategorise | Sarpanch, secretary | F8, F19 |
| D-04 | Agenda board | Columns: Raised → On agenda → Voting → Decided → Done; live vote bars | Drag between columns; set meeting date | Sarpanch, secretary | F9 |
| D-05 | Meeting mode | Full-screen, projector-safe (≥ 28 px), one item per slide: counts, votes, 1 clip, decision buttons | ▶ clip; Approve / Defer / Reject + note (type or 🎤) | Sarpanch | F9 |
| D-06 | Post update | Status templates (7), optional note, preview ▶ per language | Publish → audio generated → delivered | Sarpanch, secretary | F11 |
| D-07 | Review queue | New, low-confidence and flagged items; confidence %; audio; suggested topic and ward | Recategorise, change ward, merge, flag spam or abuse, hide clip | Secretary | F17, F19 |
| D-08 | Impact | Reach, Inclusion (women, non-literate, 60+, IVR share), Action, Speed, Votes; groups below 5 suppressed | Date range; export CSV | Sarpanch, secretary | F15 |
| D-09 | Block roll-up (R3) | Heat map by GP × topic, resolution time, inclusion flags | Drill to GP aggregate; export | Block, district | F18 |
| D-10 | Settings | Wards, languages, IVR number, users and roles, retention, poster generator | Admin | Secretary, platform admin | F18, F21 |

**Dashboard states:** loading skeletons; empty ("No needs yet. Share your number: poster ⤓"); error banner with retry; stale-data badge if polling fails for more than 30 s; a "Demo data" ribbon in demo mode.

## 5. Voice design

### 5.1 Rules
1. **Fixed vs. dynamic.** Fixed phrases (VP-xx, ST-xx) are **studio-recorded by native speakers of the local dialect** (one consistent, warm voice per language). Dynamic slots ({need}, {n}, {item}, dates, notes) are **TTS**, stitched between the recorded frames. If TTS fails, the generic recorded variant plays.
2. **Short and concrete.** Prompts are ≤ 12 words, or ≤ 2 sentences for consent. An action verb comes first.
3. **Always say what to do next** ("Say yes or no, or tap the green tick").
4. **Numbers digit by digit** ("one two", not "twelve") for request numbers.
5. **Respectful register.** Hindi uses "आप". Telugu uses respectful plural forms ("చెప్పండి").
6. **Turn-taking.** A beep marks the start of listening. 400 ms of silence before listening starts. No talking over the user.
7. **Barge-in.** A tap during a prompt stops it and moves on.

### 5.2 Prompt scripts (English · Hindi · Telugu)

> **Status:** Hindi and Telugu are **drafts by the product team**. They must be **reviewed by native speakers from the pilot district** (including a dialect check) before studio recording. See the 08 localisation process. `{…}` marks a dynamic TTS slot.

| ID | When | English | हिंदी (Hindi) | తెలుగు (Telugu) |
|---|---|---|---|---|
| VP-01 | Language tile tapped | "English" | "हिंदी" | "తెలుగు" |
| VP-02 | Welcome (after first tap) | Namaste! This is Voice Gram Sabha, your panchayat's voice line. | नमस्ते! यह वॉइस ग्राम सभा है, आपकी पंचायत की आवाज़ लाइन। | నమస్కారం! ఇది వాయిస్ గ్రామ సభ, మీ పంచాయతీ వాయిస్ లైన్. |
| VP-03 | Consent | We will record your voice to tell the panchayat your need. Only panchayat staff can hear it. We keep it for one year after the work is done, and you can delete it anytime. Do you agree? Say yes, or tap the green tick. | आपकी ज़रूरत पंचायत तक पहुँचाने के लिए हम आपकी आवाज़ रिकॉर्ड करेंगे। इसे सिर्फ़ पंचायत के कर्मचारी सुन सकेंगे। काम पूरा होने के एक साल बाद तक हम इसे रखेंगे, और आप इसे कभी भी मिटवा सकते हैं। क्या आप सहमत हैं? 'हाँ' बोलिए, या हरे निशान को दबाइए। | మీ అవసరాన్ని పంచాయతీకి తెలియజేయడానికి మేము మీ గొంతును రికార్డ్ చేస్తాము. పంచాయతీ సిబ్బంది మాత్రమే దాన్ని వినగలరు. పని పూర్తయిన తర్వాత ఒక సంవత్సరం వరకు దాన్ని ఉంచుతాము, మీరు ఎప్పుడైనా దాన్ని తొలగించవచ్చు. మీకు అంగీకారమేనా? 'అవును' అని చెప్పండి, లేదా ఆకుపచ్చ టిక్ నొక్కండి. |
| VP-03a | Voice-sharing consent | Can the sarpanch hear your own voice? Say yes or no. | क्या सरपंच आपकी अपनी आवाज़ सुन सकते हैं? 'हाँ' या 'नहीं' बोलिए। | సర్పంచ్ మీ గొంతును నేరుగా వినవచ్చా? 'అవును' లేదా 'వద్దు' అని చెప్పండి. |
| VP-03b | Consent declined | No problem. Nothing was saved. You can come back anytime. | कोई बात नहीं। कुछ भी सेव नहीं हुआ। आप कभी भी वापस आ सकते हैं। | పర్వాలేదు. ఏదీ సేవ్ కాలేదు. మీరు ఎప్పుడైనా తిరిగి రావచ్చు. |
| VP-04 | Phone pad | Type your mobile number. | अपना मोबाइल नंबर दबाइए। | మీ మొబైల్ నంబర్ నొక్కండి. |
| VP-04b | Ward | Tap your ward. | अपना वार्ड चुनिए। | మీ వార్డును ఎంచుకోండి. |
| VP-05 | Home, mic idle | Tap the mic and tell us your need. | माइक दबाइए और अपनी ज़रूरत बताइए। | మైక్ నొక్కి, మీ అవసరం చెప్పండి. |
| VP-06 | Listening starts | (beep) Speak now. | (बीप) अब बोलिए। | (బీప్) ఇప్పుడు చెప్పండి. |
| VP-07 | No speech for 8 s | I didn't hear anything. Please speak after the beep. | मुझे कुछ सुनाई नहीं दिया। बीप के बाद बोलिए। | నాకు ఏమీ వినిపించలేదు. బీప్ తర్వాత మాట్లాడండి. |
| VP-07b | Processing | One moment… | एक पल रुकिए… | ఒక్క క్షణం… |
| VP-08 | Read-back | You said: {need}, Ward {n}. Is this right? Say yes or no. | आपने कहा: {need}, वार्ड {n}। क्या यह सही है? 'हाँ' या 'नहीं' बोलिए। | మీరు చెప్పింది: {need}, వార్డు {n}. ఇది సరైనదేనా? 'అవును' లేదా 'కాదు' అని చెప్పండి. |
| VP-08b | Read-back, low confidence | We recorded your need for Ward {n}. The panchayat will listen to your voice. Send it? | वार्ड {n} के लिए आपकी बात रिकॉर्ड हो गई है। पंचायत आपकी आवाज़ सुनेगी। भेज दें? | వార్డు {n} కోసం మీ మాట రికార్డ్ అయింది. పంచాయతీ మీ గొంతు వింటుంది. పంపమంటారా? |
| VP-09 | Retry | Okay, please say it again. | ठीक है, फिर से बोलिए। | సరే, మళ్ళీ చెప్పండి. |
| VP-09b | After 2 retries | Shall we send your voice as it is? The panchayat will listen. | क्या आपकी आवाज़ जैसी है वैसी ही भेज दें? पंचायत सुनेगी। | మీ గొంతును ఉన్నది ఉన్నట్టే పంపమంటారా? పంచాయతీ వింటుంది. |
| VP-10 | Sent | Sent! Your request number is {1 2}. {k} others also raised this. | भेज दिया! आपका अनुरोध नंबर है {1 2}। {k} और लोगों ने भी यही बताया है। | పంపించాము! మీ అభ్యర్థన సంఖ్య {1 2}. మరో {k} మంది కూడా ఇదే చెప్పారు. |
| VP-11 | What next | We'll tell you here, or call you, when there is news. | कोई खबर होने पर हम आपको यहीं बताएँगे या फ़ोन करेंगे। | ఏదైనా సమాచారం వచ్చినప్పుడు ఇక్కడే చెబుతాము లేదా ఫోన్ చేస్తాము. |
| VP-12 | Vote question | Should {item} in Ward {n} come first? Say yes or no. | क्या वार्ड {n} में {item} पहले होना चाहिए? 'हाँ' या 'नहीं' बोलिए। | వార్డు {n}లో {item} ముందుగా జరగాలా? 'అవును' లేదా 'కాదు' అని చెప్పండి. |
| VP-13 | Vote counted | Thank you. Your vote is counted. | धन्यवाद। आपका वोट गिन लिया गया है। | ధన్యవాదాలు. మీ ఓటు లెక్కలోకి తీసుకున్నాము. |
| VP-14 | Vote unclear | Sorry, please say yes or no, or tap a button. | माफ़ कीजिए, 'हाँ' या 'नहीं' बोलिए, या बटन दबाइए। | క్షమించండి, 'అవును' లేదా 'కాదు' అని చెప్పండి, లేదా బటన్ నొక్కండి. |
| VP-15 | Update frame | News from your panchayat about {item}: {status} | {item} के बारे में आपकी पंचायत से खबर: {status} | {item} గురించి మీ పంచాయతీ నుండి సమాచారం: {status} |
| VP-20 | IVR welcome + language | Namaste. This is your Gram Panchayat's Voice Gram Sabha. For English, press 3. | नमस्ते। यह आपकी ग्राम पंचायत की वॉइस ग्राम सभा है। हिंदी के लिए 2 दबाइए। | నమస్కారం. ఇది మీ గ్రామ పంచాయతీ వాయిస్ గ్రామ సభ. తెలుగు కోసం 1 నొక్కండి. |
| VP-21 | IVR record | After the beep, tell us your need. Press any key when done. | बीप के बाद अपनी ज़रूरत बताइए। बोलने के बाद कोई भी बटन दबाइए। | బీప్ తర్వాత మీ అవసరం చెప్పండి. పూర్తయ్యాక ఏదైనా బటన్ నొక్కండి. |
| VP-22 | IVR read-back keys | Press 1 if this is right. Press 2 to say it again. | सही है तो 1 दबाइए। फिर से बोलने के लिए 2 दबाइए। | సరైనదైతే 1 నొక్కండి. మళ్ళీ చెప్పడానికి 2 నొక్కండి. |
| VP-23 | IVR after sent | To hear your ward's top needs and vote, press 3. To hear this again, press 9. | अपने वार्ड की मुख्य ज़रूरतें सुनने और वोट देने के लिए 3 दबाइए। दोबारा सुनने के लिए 9 दबाइए। | మీ వార్డులోని ముఖ్యమైన అవసరాలు విని ఓటు వేయడానికి 3 నొక్కండి. మళ్ళీ వినడానికి 9 నొక్కండి. |
| VP-24 | IVR vote keys | Press 1 for yes, 2 for no. | हाँ के लिए 1, नहीं के लिए 2 दबाइए। | అవును అయితే 1, కాదు అయితే 2 నొక్కండి. |
| VP-25 | IVR goodbye | Thank you. Call again anytime. Goodbye. | धन्यवाद। कभी भी फिर से कॉल कीजिए। नमस्ते। | ధన్యవాదాలు. ఎప్పుడైనా మళ్ళీ కాల్ చేయండి. నమస్కారం. |
| VP-30 | Saved offline | Saved on your phone. We'll send it when the network is back. | आपके फ़ोन में सेव हो गया। नेटवर्क आने पर हम इसे भेज देंगे। | మీ ఫోన్‌లో సేవ్ అయింది. నెట్‌వర్క్ వచ్చాక పంపిస్తాము. |
| VP-31 | Mic blocked | Please allow the microphone. Or tap a picture to tell us your need. | कृपया माइक की अनुमति दीजिए। या तस्वीर दबाकर अपनी ज़रूरत बताइए। | దయచేసి మైక్‌కు అనుమతి ఇవ్వండి. లేదా బొమ్మను నొక్కి మీ అవసరం చెప్పండి. |
| VP-32 | Generic error | Sorry, something went wrong. Your voice is safe. Please try again. | माफ़ कीजिए, कुछ गड़बड़ हो गई। आपकी आवाज़ सुरक्षित है। फिर से कोशिश कीजिए। | క్షమించండి, ఏదో సమస్య వచ్చింది. మీ గొంతు సురక్షితంగా ఉంది. మళ్ళీ ప్రయత్నించండి. |
| VP-33 | Delete my data | Your data will be deleted within 7 days. Thank you. | आपका डेटा 7 दिनों के अंदर मिटा दिया जाएगा। धन्यवाद। | మీ సమాచారం 7 రోజుల్లో తొలగించబడుతుంది. ధన్యవాదాలు. |
| VP-34 | Optional inclusion questions | Two quick questions, or say skip. Are you a woman or a man? … Can you read? Say yes or no. | दो छोटे सवाल, या 'छोड़ो' बोलिए। आप महिला हैं या पुरुष? … क्या आप पढ़ सकते हैं? 'हाँ' या 'नहीं' बोलिए। | రెండు చిన్న ప్రశ్నలు, లేదా 'వద్దు' అని చెప్పండి. మీరు మహిళా లేక పురుషుడా? … మీరు చదవగలరా? 'అవును' లేదా 'లేదు' అని చెప్పండి. |

*VP-20 is played as a chain, with each language's line spoken in that language (Telugu → Hindi → English for a Telugu-majority GP). The order is set per GP.*

### 5.3 Status phrases (pre-recorded, used in VP-15)
| ID | English | हिंदी | తెలుగు |
|---|---|---|---|
| ST-01 | We have received it. | आपकी बात मिल गई है। | మీ విన్నపం అందింది. |
| ST-02 | It is on the Gram Sabha agenda. | इसे ग्राम सभा के एजेंडे में रखा गया है। | దీన్ని గ్రామ సభ ఎజెండాలో చేర్చాము. |
| ST-03 | It has been approved. | इसे मंज़ूरी मिल गई है। | దీనికి ఆమోదం లభించింది. |
| ST-04 | An officer will inspect it. | एक अधिकारी इसकी जाँच करेंगे। | ఒక అధికారి దీన్ని పరిశీలిస్తారు. |
| ST-05 | Work has started. | काम शुरू हो गया है। | పని ప్రారంభమైంది. |
| ST-06 | The work is complete. | काम पूरा हो गया है। | పని పూర్తయింది. |
| ST-07 | It has been postponed for now. | इसे अभी के लिए टाल दिया गया है। | దీన్ని ప్రస్తుతానికి వాయిదా వేశారు. |

### 5.4 Accepted spoken answers
| Meaning | English | Hindi | Telugu |
|---|---|---|---|
| Yes | yes, yeah, ok | हाँ, हां, जी, ठीक है | అవును, ఔను, సరే, ఓకే |
| No | no, nope | नहीं, ना | కాదు, లేదు, వద్దు |
| Skip | skip | छोड़ो, आगे | వద్దు, తర్వాత |
| Delete my data | delete my data | मेरा डेटा मिटाओ | నా సమాచారం తొలగించండి |

## 6. Error recovery behaviour

| Failure | Detection | User experience (never silent) | System behaviour |
|---|---|---|---|
| Audio blocked (autoplay) | `AudioContext.state = suspended` | V-00 "Tap to start" is the first screen. The first tap resumes audio [S19]. | No prompt is played before the first gesture |
| Prompt file missing or failed to load | `audio.onerror` / timeout 1.5 s | Fallback chain: cached copy → server TTS → generic recorded phrase; icon pulses | Log `audio_fail` with prompt ID (M10) |
| No browser voice for the language | `speechSynthesis.getVoices()` has no match [S20] | Never relied on for fixed prompts. For dynamic text, use server TTS or the recorded generic phrase. | Feature-detect once per session |
| Mic permission denied | `NotAllowedError` [S18] | V-13 guide + VP-31 + topic pictures | Store `mic_denied` (no PII) |
| Insecure context (HTTP) | `navigator.mediaDevices` undefined [S18] | Dev or ops error page: "Open the https:// link" with an icon | Enforce HTTPS redirect in production |
| STT slow (> 8 s) or failed | Timeout | VP-07b, then VP-08b (generic read-back); the audio is still sent | Queue for server STT retry; flag for review |
| Classifier unsure | Confidence < 0.5 | VP-08b; no wrong topic is read aloud | Secretary review queue |
| Network lost | `navigator.onLine` + fetch failure | VP-30 + offline badge | IndexedDB queue, background retry, idempotency key |
| Server cold start (R1 Render free) | Health check > 3 s | Branded "Waking up…" with a recorded prompt | Warm-up ping before demos; paid or Indian-region host from R2 |
| Duplicate submission | Idempotency key or audio hash | Same "Sent" with the same number | Counted once (F17) |

## 7. Accessibility and QA checklist (design sign-off)
- [ ] Every villager screen: ≤ 5 words, an icon on every control, a 🔊 replay button, and a prompt that plays on enter (or after the first tap).
- [ ] All targets ≥ 48 px; primary ≥ 64 px; mic ≥ 120 px. Tested at 360×640.
- [ ] Contrast ≥ 4.5:1 (text) and 3:1 (icons, large text). Readable in sunlight (manual outdoor check).
- [ ] Every state in §3.1 has a visual and an audio variant.
- [ ] Screen-reader labels (`aria-label`) on all controls. Reduced motion respected.
- [ ] Prompts reviewed by native speakers. Recordings normalised (−16 LUFS *(target)*). Files ≤ 30 KB each *(target)*.
