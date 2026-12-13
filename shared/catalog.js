/*
 * Voice Gram Sabha: shared catalog (server + browser + audio generator).
 * One source of truth for topics, issue objects, status phrases, voice
 * prompt scripts (docs/05 §5.2–5.3) and every villager-facing UI string,
 * in Telugu (te), Hindi (hi) and English (en).
 *
 * Fixed prompts are pre-recorded MP3s in public/audio/<lang>/<ID>.mp3,
 * generated from this file by scripts/gen-audio.js. Nothing here depends
 * on a network service at runtime.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VGS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LANGS = ['te', 'hi', 'en'];
  const LANG_INFO = {
    te: { name: 'తెలుగు', en: 'Telugu', glyph: 'తె', bcp: 'te-IN' },
    hi: { name: 'हिंदी', en: 'Hindi', glyph: 'हि', bcp: 'hi-IN' },
    en: { name: 'English', en: 'English', glyph: 'Aa', bcp: 'en-IN' },
  };
  const SOON_LANGS = [
    { code: 'ta', name: 'தமிழ்', en: 'Tamil', glyph: 'த', font: 'Noto Sans Tamil' },
    { code: 'mr', name: 'मराठी', en: 'Marathi', glyph: 'म', font: 'Noto Sans Devanagari' },
    { code: 'bn', name: 'বাংলা', en: 'Bengali', glyph: 'বা', font: 'Noto Sans Bengali' },
  ];

  // Number words used inside TTS scripts so every voice says the number in its own language.
  const NUM_WORD = {
    te: ['సున్నా', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది'],
    hi: ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
    en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  };
  const MAX_WARD_AUDIO = 4;   // read-back/vote prompts are recorded per ward 1..4
  const MAX_CROWD_AUDIO = 60; // "k others also raised this" recorded for k = 1..60

  /* ---------------- Topics and issue objects ---------------- */
  // tone = CSS tile class (ico--water…); icon = icon name in public/js/icons.js
  const TOPICS = {
    water:      { tone: 'water',   icon: 'droplet',      en: 'Drinking water', te: 'తాగునీరు', hi: 'पीने का पानी' },
    irrigation: { tone: 'farm',    icon: 'sprout',       en: 'Agriculture',    te: 'వ్యవసాయం', hi: 'खेती' },
    power:      { tone: 'power',   icon: 'zap',          en: 'Electricity',    te: 'కరెంటు', hi: 'बिजली' },
    sanitation: { tone: 'sanit',   icon: 'drain',        en: 'Sanitation',     te: 'పారిశుధ్యం', hi: 'सफ़ाई' },
    roads:      { tone: 'road',    icon: 'construction', en: 'Roads',          te: 'రోడ్లు', hi: 'सड़क' },
    pension:    { tone: 'pension', icon: 'hand-coins',   en: 'Pension',        te: 'పింఛను', hi: 'पेंशन' },
    ration:     { tone: 'ration',  icon: 'wheat',        en: 'Ration',         te: 'రేషన్', hi: 'राशन' },
    health:     { tone: 'health',  icon: 'heart-pulse',  en: 'Health',         te: 'ఆరోగ్యం', hi: 'स्वास्थ्य' },
    education:  { tone: 'edu',     icon: 'baby',         en: 'Anganwadi & school', te: 'అంగన్‌వాడీ, బడి', hi: 'आंगनवाड़ी, स्कूल' },
    work:       { tone: 'work',    icon: 'pickaxe',      en: 'Work (MGNREGA)', te: 'ఉపాధి పని', hi: 'मनरेगा काम' },
    housing:    { tone: 'work',    icon: 'house',        en: 'Housing',        te: 'ఇల్లు', hi: 'आवास' },
    other:      { tone: 'brand',   icon: 'more-horizontal', en: 'Other',       te: 'ఇతర', hi: 'अन्य' },
  };

  // need = what the villager said (read-back); title = short group name.
  const OBJECTS = {
    handpump:    { topic: 'water', icon: 'handpump',
      need: { en: 'Handpump broken', te: 'చేతి పంపు పాడైంది', hi: 'हैंडपंप खराब है' },
      title: { en: 'Handpump repair', te: 'చేతి పంపు రిపేర్', hi: 'हैंडपंप की मरम्मत' } },
    water:       { topic: 'water', icon: 'droplet',
      need: { en: 'No drinking water', te: 'తాగునీరు రావడం లేదు', hi: 'पीने का पानी नहीं आ रहा' },
      title: { en: 'Drinking water supply', te: 'తాగునీటి సరఫరా', hi: 'पीने के पानी की आपूर्ति' },
      department: { en: 'Water supply', te: 'తాగునీటి సరఫరా', hi: 'पेयजल आपूर्ति' } },
    irrigation:  { topic: 'irrigation', icon: 'sprout',
      need: { en: 'No water for farming', te: 'వ్యవసాయానికి నీళ్లు లేవు', hi: 'खेती के लिए पानी नहीं है' },
      title: { en: 'Farm irrigation', te: 'సాగు నీరు', hi: 'सिंचाई' },
      department: { en: 'Irrigation / Agriculture', te: 'నీటిపారుదల / వ్యవసాయం', hi: 'सिंचाई / कृषि' } },
    streetlight: { topic: 'power', icon: 'streetlight',
      need: { en: 'Streetlights not working', te: 'వీధి దీపాలు వెలగడం లేదు', hi: 'स्ट्रीट लाइट नहीं जल रही' },
      title: { en: 'Streetlights', te: 'వీధి దీపాలు', hi: 'स्ट्रीट लाइट' } },
    electricity: { topic: 'power', icon: 'zap',
      need: { en: 'Power cuts', te: 'కరెంటు సమస్య', hi: 'बिजली की कटौती' },
      title: { en: 'Power supply', te: 'కరెంటు సరఫరా', hi: 'बिजली आपूर्ति' } },
    drain:       { topic: 'sanitation', icon: 'drain',
      need: { en: 'Drain overflowing', te: 'మురుగు కాలువ పొంగుతోంది', hi: 'नाली उफन रही है' },
      title: { en: 'Drain overflow', te: 'మురుగు కాలువ', hi: 'नाली की सफ़ाई' } },
    garbage:     { topic: 'sanitation', icon: 'trash-2',
      need: { en: 'Garbage not cleared', te: 'చెత్త తీయడం లేదు', hi: 'कचरा नहीं उठ रहा' },
      title: { en: 'Garbage clearing', te: 'చెత్త తొలగింపు', hi: 'कचरा उठाना' } },
    road:        { topic: 'roads', icon: 'construction',
      need: { en: 'Road damaged', te: 'రోడ్డు పాడైంది', hi: 'सड़क खराब है' },
      title: { en: 'Road repair', te: 'రోడ్డు మరమ్మతు', hi: 'सड़क की मरम्मत' },
      department: { en: 'Roads', te: 'రోడ్లు', hi: 'सड़क' } },
    pension:     { topic: 'pension', icon: 'hand-coins',
      need: { en: 'Pension not received', te: 'పింఛను రాలేదు', hi: 'पेंशन नहीं मिली' },
      title: { en: 'Pension delay', te: 'పింఛను ఆలస్యం', hi: 'पेंशन में देरी' } },
    ration:      { topic: 'ration', icon: 'wheat',
      need: { en: 'Ration shop problem', te: 'రేషన్ దుకాణం సమస్య', hi: 'राशन की दुकान की समस्या' },
      title: { en: 'Ration shop', te: 'రేషన్ దుకాణం', hi: 'राशन की दुकान' } },
    clinic:      { topic: 'health', icon: 'heart-pulse',
      need: { en: 'Health centre problem', te: 'ఆరోగ్య కేంద్రం సమస్య', hi: 'स्वास्थ्य केंद्र की समस्या' },
      title: { en: 'Health centre', te: 'ఆరోగ్య కేంద్రం', hi: 'स्वास्थ्य केंद्र' } },
    anganwadi:   { topic: 'education', icon: 'baby',
      need: { en: 'Anganwadi problem', te: 'అంగన్‌వాడీ సమస్య', hi: 'आंगनवाड़ी की समस्या' },
      title: { en: 'Anganwadi', te: 'అంగన్‌వాడీ', hi: 'आंगनवाड़ी' } },
    school:      { topic: 'education', icon: 'school',
      need: { en: 'School problem', te: 'బడి సమస్య', hi: 'स्कूल की समस्या' },
      title: { en: 'School', te: 'బడి', hi: 'स्कूल' } },
    mgnrega:     { topic: 'work', icon: 'pickaxe',
      need: { en: 'No MGNREGA work', te: 'ఉపాధి పని దొరకడం లేదు', hi: 'मनरेगा का काम नहीं मिला' },
      title: { en: 'MGNREGA work', te: 'ఉపాధి హామీ పని', hi: 'मनरेगा काम' } },
    housing:     { topic: 'housing', icon: 'house',
      need: { en: 'Housing problem', te: 'ఇంటి సమస్య', hi: 'घर की समस्या' },
      title: { en: 'Housing', te: 'ఇళ్ల పథకం', hi: 'आवास योजना' } },
    other:       { topic: 'other', icon: 'more-horizontal',
      need: { en: 'A need for the panchayat', te: 'పంచాయతీకి ఒక అవసరం', hi: 'पंचायत के लिए एक ज़रूरत' },
      title: { en: 'Other need', te: 'ఇతర అవసరం', hi: 'दूसरी ज़रूरत' } },
  };

  // Topic pictures for the no-mic fallback (V-13) and low-confidence read-back.
  const PICTURES = [
    { object: 'handpump', te: 'చేతి పంపు', hi: 'हैंडपंप', en: 'Handpump' },
    { object: 'irrigation', te: 'సాగు నీరు', hi: 'सिंचाई', en: 'Farm water' },
    { object: 'road', te: 'రోడ్డు', hi: 'सड़क', en: 'Road' },
    { object: 'pension', te: 'పింఛను', hi: 'पेंशन', en: 'Pension' },
    { object: 'ration', te: 'రేషన్', hi: 'राशन', en: 'Ration' },
    { object: 'clinic', te: 'ఆరోగ్యం', hi: 'स्वास्थ्य', en: 'Health' },
    { object: 'other', te: 'ఇతర', hi: 'अन्य', en: 'Other' },
  ];

  /* ---------------- Status phrases (ST-xx, docs/05 §5.3) ---------------- */
  const STATUS = {
    'ST-01': { key: 'received', icon: 'inbox', en: 'We have received it.', hi: 'आपकी बात मिल गई है।', te: 'మీ విన్నపం అందింది.',
      label: { en: 'Received', te: 'అందింది', hi: 'मिल गई' } },
    'ST-02': { key: 'on_agenda', icon: 'calendar-check', en: 'It is on the Gram Sabha agenda.', hi: 'इसे ग्राम सभा के एजेंडे में रखा गया है।', te: 'దీన్ని గ్రామ సభ ఎజెండాలో చేర్చాము.',
      label: { en: 'On agenda', te: 'గ్రామ సభ ఎజెండాలో', hi: 'ग्राम सभा एजेंडे में' } },
    'ST-03': { key: 'approved', icon: 'gavel', en: 'It has been approved.', hi: 'इसे मंज़ूरी मिल गई है।', te: 'దీనికి ఆమోదం లభించింది.',
      label: { en: 'Approved', te: 'ఆమోదం లభించింది', hi: 'मंज़ूरी मिली' } },
    'ST-04': { key: 'inspect', icon: 'search', en: 'An officer will inspect it.', hi: 'एक अधिकारी इसकी जाँच करेंगे।', te: 'ఒక అధికారి దీన్ని పరిశీలిస్తారు.',
      label: { en: 'Officer will inspect', te: 'అధికారి పరిశీలన', hi: 'अधिकारी जाँच' } },
    'ST-05': { key: 'in_progress', icon: 'pickaxe', en: 'Work has started.', hi: 'काम शुरू हो गया है।', te: 'పని ప్రారంభమైంది.',
      label: { en: 'Work started', te: 'పని మొదలు', hi: 'काम शुरू' } },
    'ST-06': { key: 'done', icon: 'circle-check', en: 'The work is complete.', hi: 'काम पूरा हो गया है।', te: 'పని పూర్తయింది.',
      label: { en: 'Completed', te: 'పూర్తి', hi: 'पूरा' } },
    'ST-07': { key: 'deferred', icon: 'clock', en: 'It has been postponed for now.', hi: 'इसे अभी के लिए टाल दिया गया है।', te: 'దీన్ని ప్రస్తుతానికి వాయిదా వేశారు.',
      label: { en: 'Postponed', te: 'వాయిదా', hi: 'टाल दिया' } },
    'ST-08': { key: 'rejected', icon: 'x', en: 'It has not been taken up for now.', hi: 'इसे अभी नहीं लिया गया है।', te: 'దీన్ని ప్రస్తుతానికి చేపట్టలేదు.',
      label: { en: 'Not taken up', te: 'చేపట్టలేదు', hi: 'नहीं लिया गया' } },
  };
  const STATUS_BY_KEY = Object.fromEntries(Object.entries(STATUS).map(([id, s]) => [s.key, id]));
  const DECISION_STATUS = { approve: 'ST-03', inspect: 'ST-04', defer: 'ST-07', reject: 'ST-08' };

  const WEEKDAYS = {
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    te: ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'],
    hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  };

  /* ---------------- Fixed voice prompts (docs/05 §5.2) ---------------- */
  const VP = {
    'VP-02': { en: "Namaste! This is Voice Gram Sabha, your panchayat's voice line. Please choose your language.", hi: 'नमस्ते! यह वॉइस ग्राम सभा है, आपकी पंचायत की आवाज़ लाइन। अपनी भाषा चुनिए।', te: 'నమస్కారం! ఇది వాయిస్ గ్రామ సభ, మీ పంచాయతీ వాయిస్ లైన్. మీ భాషను ఎంచుకోండి.' },
    'VP-03': { en: 'We will record your voice to tell the panchayat your need. Only panchayat staff can hear it. We keep it for one year after the work is done, and you can delete it anytime. Do you agree? Say yes, or tap the green tick.', hi: "आपकी ज़रूरत पंचायत तक पहुँचाने के लिए हम आपकी आवाज़ रिकॉर्ड करेंगे। इसे सिर्फ़ पंचायत के कर्मचारी सुन सकेंगे। काम पूरा होने के एक साल बाद तक हम इसे रखेंगे, और आप इसे कभी भी मिटवा सकते हैं। क्या आप सहमत हैं? 'हाँ' बोलिए, या हरे निशान को दबाइए।", te: "మీ అవసరాన్ని పంచాయతీకి తెలియజేయడానికి మేము మీ గొంతును రికార్డ్ చేస్తాము. పంచాయతీ సిబ్బంది మాత్రమే దాన్ని వినగలరు. పని పూర్తయిన తర్వాత ఒక సంవత్సరం వరకు దాన్ని ఉంచుతాము, మీరు ఎప్పుడైనా దాన్ని తొలగించవచ్చు. మీకు అంగీకారమేనా? 'అవును' అని చెప్పండి, లేదా ఆకుపచ్చ టిక్ నొక్కండి." },
    'VP-03a': { en: 'Can the sarpanch hear your own voice? Say yes or no.', hi: "क्या सरपंच आपकी अपनी आवाज़ सुन सकते हैं? 'हाँ' या 'नहीं' बोलिए।", te: "సర్పంచ్ మీ గొంతును నేరుగా వినవచ్చా? 'అవును' లేదా 'వద్దు' అని చెప్పండి." },
    'VP-03b': { en: 'No problem. Nothing was saved. You can come back anytime.', hi: 'कोई बात नहीं। कुछ भी सेव नहीं हुआ। आप कभी भी वापस आ सकते हैं।', te: 'పర్వాలేదు. ఏదీ సేవ్ కాలేదు. మీరు ఎప్పుడైనా తిరిగి రావచ్చు.' },
    'VP-04': { en: 'Type your mobile number.', hi: 'अपना मोबाइल नंबर दबाइए।', te: 'మీ మొబైల్ నంబర్ నొక్కండి.' },
    'VP-04b': { en: 'Tap your ward.', hi: 'अपना वार्ड चुनिए।', te: 'మీ వార్డును ఎంచుకోండి.' },
    'VP-05': { en: 'Tap the mic and tell us your need.', hi: 'माइक दबाइए और अपनी ज़रूरत बताइए।', te: 'మైక్ నొక్కి, మీ అవసరం చెప్పండి.' },
    'VP-06': { en: 'Speak now.', hi: 'अब बोलिए।', te: 'ఇప్పుడు చెప్పండి.' },
    'VP-07': { en: "I didn't hear anything. Please tap the mic and speak after the beep.", hi: 'मुझे कुछ सुनाई नहीं दिया। माइक दबाकर बीप के बाद बोलिए।', te: 'నాకు ఏమీ వినిపించలేదు. మైక్ నొక్కి, బీప్ తర్వాత మాట్లాడండి.' },
    'VP-07b': { en: 'One moment…', hi: 'एक पल रुकिए…', te: 'ఒక్క క్షణం…' },
    'VP-09': { en: 'Okay, please say it again.', hi: 'ठीक है, फिर से बोलिए।', te: 'సరే, మళ్ళీ చెప్పండి.' },
    'VP-09b': { en: 'Shall we send your voice as it is? The panchayat will listen.', hi: 'क्या आपकी आवाज़ जैसी है वैसी ही भेज दें? पंचायत सुनेगी।', te: 'మీ గొంతును ఉన్నది ఉన్నట్టే పంపమంటారా? పంచాయతీ వింటుంది.' },
    'VP-10': { en: 'Sent! Your request number is', hi: 'भेज दिया! आपका अनुरोध नंबर है', te: 'పంపించాము! మీ అభ్యర్థన సంఖ్య' },
    'VP-10z': { en: 'You are the first to raise this.', hi: 'यह बात सबसे पहले आपने बताई है।', te: 'ఇది మొదట చెప్పింది మీరే.' },
    'VP-10m': { en: 'Many others have also raised this.', hi: 'बहुत से और लोगों ने भी यही बताया है।', te: 'చాలా మంది కూడా ఇదే చెప్పారు.' },
    'VP-11': { en: "We'll tell you here, or call you, when there is news.", hi: 'कोई खबर होने पर हम आपको यहीं बताएँगे या फ़ोन करेंगे।', te: 'ఏదైనా సమాచారం వచ్చినప్పుడు ఇక్కడే చెబుతాము లేదా ఫోన్ చేస్తాము.' },
    'VP-12i': { en: 'These are your village needs. Tap play to hear one, then say yes or no.', hi: "ये आपके गाँव की ज़रूरतें हैं। सुनने के लिए चलाइए, फिर 'हाँ' या 'नहीं' बोलिए।", te: "ఇవి మీ ఊరి అవసరాలు. వినడానికి ప్లే నొక్కండి, తర్వాత 'అవును' లేదా 'కాదు' అని చెప్పండి." },
    'VP-13': { en: 'Thank you. Your vote is counted.', hi: 'धन्यवाद। आपका वोट गिन लिया गया है।', te: 'ధన్యవాదాలు. మీ ఓటు లెక్కలోకి తీసుకున్నాము.' },
    'VP-14': { en: 'Sorry, please say yes or no, or tap a button.', hi: "माफ़ कीजिए, 'हाँ' या 'नहीं' बोलिए, या बटन दबाइए।", te: "క్షమించండి, 'అవును' లేదా 'కాదు' అని చెప్పండి, లేదా బటన్ నొక్కండి." },
    'VP-16': { en: 'Here is the news on your request.', hi: 'आपकी अर्ज़ी की खबर सुनिए।', te: 'మీ విన్నపం గురించి సమాచారం వినండి.' },
    'VP-20': { en: "Namaste. This is your Gram Panchayat's Voice Gram Sabha. For English, press 3.", hi: 'नमस्ते। यह आपकी ग्राम पंचायत की वॉइस ग्राम सभा है। हिंदी के लिए 2 दबाइए।', te: 'నమస్కారం. ఇది మీ గ్రామ పంచాయతీ వాయిస్ గ్రామ సభ. తెలుగు కోసం 1 నొక్కండి.' },
    'VP-21': { en: 'After the beep, tell us your need. Press any key when done.', hi: 'बीप के बाद अपनी ज़रूरत बताइए। बोलने के बाद कोई भी बटन दबाइए।', te: 'బీప్ తర్వాత మీ అవసరం చెప్పండి. పూర్తయ్యాక ఏదైనా బటన్ నొక్కండి.' },
    'VP-22': { en: 'Press 1 if this is right. Press 2 to say it again.', hi: 'सही है तो 1 दबाइए। फिर से बोलने के लिए 2 दबाइए।', te: 'సరైనదైతే 1 నొక్కండి. మళ్ళీ చెప్పడానికి 2 నొక్కండి.' },
    'VP-23': { en: "To hear your ward's top needs and vote, press 3. To hear this again, press 9.", hi: 'अपने वार्ड की मुख्य ज़रूरतें सुनने और वोट देने के लिए 3 दबाइए। दोबारा सुनने के लिए 9 दबाइए।', te: 'మీ వార్డులోని ముఖ్యమైన అవసరాలు విని ఓటు వేయడానికి 3 నొక్కండి. మళ్ళీ వినడానికి 9 నొక్కండి.' },
    'VP-24': { en: 'Press 1 for yes, 2 for no.', hi: 'हाँ के लिए 1, नहीं के लिए 2 दबाइए।', te: 'అవును అయితే 1, కాదు అయితే 2 నొక్కండి.' },
    'VP-25': { en: 'Thank you. Call again anytime. Goodbye.', hi: 'धन्यवाद। कभी भी फिर से कॉल कीजिए। नमस्ते।', te: 'ధన్యవాదాలు. ఎప్పుడైనా మళ్ళీ కాల్ చేయండి. నమస్కారం.' },
    'VP-30': { en: "Saved on your phone. We'll send it when the network is back.", hi: 'आपके फ़ोन में सेव हो गया। नेटवर्क आने पर हम इसे भेज देंगे।', te: 'మీ ఫోన్‌లో సేవ్ అయింది. నెట్‌వర్క్ వచ్చాక పంపిస్తాము.' },
    'VP-30s': { en: 'Your saved need has been sent to the panchayat.', hi: 'आपकी सेव की हुई बात पंचायत को भेज दी गई है।', te: 'సేవ్ చేసిన మీ అవసరం పంచాయతీకి పంపించాము.' },
    'VP-31': { en: 'Please allow the microphone. Or tap a picture to tell us your need.', hi: 'कृपया माइक की अनुमति दीजिए। या तस्वीर दबाकर अपनी ज़रूरत बताइए।', te: 'దయచేసి మైక్‌కు అనుమతి ఇవ్వండి. లేదా బొమ్మను నొక్కి మీ అవసరం చెప్పండి.' },
    'VP-32': { en: 'Sorry, something went wrong. Your voice is safe. Please try again.', hi: 'माफ़ कीजिए, कुछ गड़बड़ हो गई। आपकी आवाज़ सुरक्षित है। फिर से कोशिश कीजिए।', te: 'క్షమించండి, ఏదో సమస్య వచ్చింది. మీ గొంతు సురక్షితంగా ఉంది. మళ్ళీ ప్రయత్నించండి.' },
    'VP-33': { en: 'Your data will be deleted within 7 days. Thank you.', hi: 'आपका डेटा 7 दिनों के अंदर मिटा दिया जाएगा। धन्यवाद।', te: 'మీ సమాచారం 7 రోజుల్లో తొలగించబడుతుంది. ధన్యవాదాలు.' },
    'GEN-01': { en: "Please listen to your panchayat's message.", hi: 'कृपया अपनी पंचायत का संदेश सुनिए।', te: 'దయచేసి మీ పంచాయతీ సందేశం వినండి.' },
    'GEN-02': { en: 'Thank you.', hi: 'धन्यवाद।', te: 'ధన్యవాదాలు.' },
  };

  const wardWord = (lang, n) => (n >= 0 && n <= 9 ? NUM_WORD[lang][n] : String(n));
  const WARD_TXT = { en: (n) => `Ward ${n}`, hi: (n) => `वार्ड ${wardWord('hi', n)}`, te: (n) => `వార్డు ${wardWord('te', n)}` };

  /** Every fixed clip for one language: { id: text }. Used by the generator and the manifest. */
  function promptScripts(lang) {
    const out = {};
    out['VP-01'] = LANG_INFO[lang].name;
    for (const [id, t] of Object.entries(VP)) out[id] = t[lang];
    for (const [id, s] of Object.entries(STATUS)) out[id] = s[lang];
    for (let d = 0; d <= 9; d++) out[`N-${d}`] = NUM_WORD[lang][d];
    for (let w = 1; w <= MAX_WARD_AUDIO; w++) {
      out[`VP-08b-${w}`] = {
        en: `We recorded your need for Ward ${w}. The panchayat will listen to your voice. Send it?`,
        hi: `वार्ड ${wardWord('hi', w)} के लिए आपकी बात रिकॉर्ड हो गई है। पंचायत आपकी आवाज़ सुनेगी। भेज दें?`,
        te: `వార్డు ${wardWord('te', w)} కోసం మీ మాట రికార్డ్ అయింది. పంచాయతీ మీ గొంతు వింటుంది. పంపమంటారా?`,
      }[lang];
      out[`W-${w}`] = WARD_TXT[lang](w);
    }
    for (let k = 1; k <= MAX_CROWD_AUDIO; k++) {
      out[`K-${k}`] = { en: `${k} ${k === 1 ? 'other person has' : 'others have'} also raised this.`, hi: `${k} और लोगों ने भी यही बताया है।`, te: `మరో ${k} మంది కూడా ఇదే చెప్పారు.` }[lang];
    }
    for (const [key, o] of Object.entries(OBJECTS)) {
      const need = o.need[lang];
      const title = o.title[lang];
      out[`UPD-${key}`] = { en: `News from your panchayat about ${title}:`, hi: `${title} के बारे में आपकी पंचायत से खबर:`, te: `${title} గురించి మీ పంచాయతీ నుండి సమాచారం:` }[lang];
      for (let w = 1; w <= MAX_WARD_AUDIO; w++) {
        const ward = WARD_TXT[lang](w);
        out[`RB-${key}-${w}`] = { en: `You said: ${need}, ${ward}. Is this right? Say yes or no.`, hi: `आपने कहा: ${need}, ${ward}। क्या यह सही है? 'हाँ' या 'नहीं' बोलिए।`, te: `మీరు చెప్పింది: ${need}, ${ward}. ఇది సరైనదేనా? 'అవును' లేదా 'కాదు' అని చెప్పండి.` }[lang];
        out[`VQ-${key}-${w}`] = { en: `${title}, ${ward}. Should this come first? Say yes or no.`, hi: `${ward} में ${title}। क्या यह पहले होना चाहिए? 'हाँ' या 'नहीं' बोलिए।`, te: `${ward}లో ${title}. ఇది ముందుగా జరగాలా? 'అవును' లేదా 'కాదు' అని చెప్పండి.` }[lang];
        out[`NEED-${key}-${w}`] = `${title}, ${ward}.`;
      }
    }
    for (let d = 0; d < 7; d++) {
      out[`WS-${d}`] = { en: `Work starts on ${WEEKDAYS.en[d]}.`, hi: `काम ${WEEKDAYS.hi[d]} को शुरू होगा।`, te: `${WEEKDAYS.te[d]} పని మొదలవుతుంది.` }[lang];
    }
    return out;
  }

  /* ---------------- Clip sequences (client playback) ---------------- */
  const inRange = (w) => w >= 1 && w <= MAX_WARD_AUDIO;
  const clips = {
    readback: (o, w, lowConfidence) => (lowConfidence || !OBJECTS[o] ? [inRange(w) ? `VP-08b-${w}` : 'VP-08b-1'] : inRange(w) ? [`RB-${o}-${w}`] : [`RB-${o}-1`]),
    sent: (number, others) => {
      const digits = String(number).split('').map((d) => `N-${d}`);
      const crowd = others <= 0 ? 'VP-10z' : others <= MAX_CROWD_AUDIO ? `K-${others}` : 'VP-10m';
      return ['VP-10', ...digits, crowd, 'VP-11'];
    },
    number: (number) => String(number).split('').map((d) => `N-${d}`),
    vote: (o, w) => [inRange(w) && OBJECTS[o] ? `VQ-${o}-${w}` : 'VP-12i'],
    need: (o, w) => [inRange(w) && OBJECTS[o] ? `NEED-${o}-${w}` : 'GEN-01'],
    update: (o, statusId, workDay) => {
      const list = [OBJECTS[o] ? `UPD-${o}` : 'VP-16', statusId];
      if (workDay != null && workDay >= 0 && workDay < 7) list.push(`WS-${workDay}`);
      return list;
    },
  };

  /* ---------------- Spoken answers (docs/05 §5.4) ---------------- */
  const ANSWERS = {
    yes: ['yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'हाँ', 'हां', 'हा', 'जी', 'ठीक है', 'सही', 'అవును', 'ఔను', 'సరే', 'ఓకే', 'అవునండి', 'avunu', 'haan', 'han'],
    no: ['no', 'nope', 'not', 'wrong', 'नहीं', 'नही', 'ना', 'गलत', 'కాదు', 'లేదు', 'వద్దు', 'kaadu', 'ledu', 'nahi', 'nahin'],
  };
  function matchAnswer(text) {
    const t = ` ${String(text || '').toLowerCase().replace(/[.,!?।'"“”]/g, ' ')} `;
    const has = (w) => t.includes(` ${w} `) || (/[^\x00-\x7F]/.test(w) && t.includes(w));
    const no = ANSWERS.no.some(has);
    const yes = ANSWERS.yes.some(has);
    if (no && !yes) return 'no';
    if (yes && !no) return 'yes';
    return null;
  }

  /* v2.23 conversational intents: every screen listens for these words after it speaks. */
  const INTENTS = {
    yes: ANSWERS.yes.concat(['correct', 'right', 'confirm', 'submit', 'support', 'vote', 'సరైనది', 'కరెక్ట్', 'పంపండి', 'మద్దతు', 'सही है', 'भेजो', 'भेजिए', 'समर्थन', 'वोट']),
    no: ANSWERS.no,
    again: ['again', 'repeat', 'retry', 'malli', 'మళ్ళీ', 'మళ్లీ', 'फिर से', 'दोबारा', 'dobara'],
    skip: ['skip', 'next', 'later', 'తర్వాత', 'తరువాత', 'ముందుకు', 'आगे', 'अगला', 'बाद में'],
    listen: ['listen', 'previous', 'old', 'problems', 'hear', 'వినాలి', 'విను', 'వినండి', 'సమస్యలు', 'పాత', 'सुनना', 'सुनाओ', 'सुनें', 'सुनाइए', 'पुरानी', 'समस्याएँ', 'समस्याएं'],
    create: ['create', 'ticket', 'new', 'report', 'problem', 'complaint', 'raise', 'టికెట్', 'కొత్త', 'ఫిర్యాదు', 'टिकट', 'नई', 'नया', 'शिकायत', 'बनाओ', 'बनाना'],
    scan: ['scan', 'ready', 'capture', 'స్కాన్', 'రెడీ', 'సిద్ధం', 'स्कैन', 'तैयार', 'रेडी'],
    sample: ['sample', 'demo', 'example', 'నమూనా', 'డెమో', 'नमूना', 'डेमो'],
    lakshmi: ['lakshmi', 'laxmi', 'lakshmi devi', 'లక్ష్మి', 'లక్ష్మీ', 'लक्ष्मी'],
    phone: ['phone', 'mobile', 'otp', 'ఫోన్', 'मोबाइल', 'फ़ोन', 'फोन'],
    share: ['share', 'invite', 'షేర్', 'ఆహ్వానం', 'ఆహ్వానించు', 'शेयर', 'बुलाओ', 'बुलाइए'],
    updates: ['update', 'updates', 'status', 'అప్‌డేట్', 'అప్డేట్', 'స్థితి', 'अपडेट', 'स्थिति'],
    cont: ['continue', 'start', 'go', 'కొనసాగించు', 'మొదలు', 'आगे बढ़ो', 'शुरू'],
    te: ['telugu', 'telgu', 'తెలుగు', 'तेलुगु', 'तेलगु'],
    hi: ['hindi', 'हिंदी', 'हिन्दी', 'హిందీ'],
    en: ['english', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी', 'ఇంగ్లీష్', 'ఇంగ్లిష్'],
  };
  /** matchIntent(text, keys): the intent among keys whose word appears first in the spoken text, or null. */
  function matchIntent(text, keys) {
    const t = ' ' + String(text || '').toLowerCase().replace(/[.,!?।'"“”|]/g, ' ').replace(/\s+/g, ' ') + ' ';
    let best = null, at = Infinity;
    const found = {};
    for (const k of keys || Object.keys(INTENTS)) {
      for (const w of INTENTS[k] || []) {
        const i = /[^\x00-\x7F]/.test(w) ? t.indexOf(w) : t.indexOf(' ' + w + ' ');
        if (i >= 0) { found[k] = true; if (i < at) { at = i; best = k; } }
      }
    }
    if (found.yes && found.no && (best === 'yes' || best === 'no')) return null;
    return best;
  }

  /* ---------------- Villager UI strings ---------------- */
  // Each entry: { te, hi, en, h } where h is the small English helper line.
  const UI = {
    gp: { te: 'కొండాపూర్ పంచాయతీ', hi: 'कोंडापुर पंचायत', en: 'Kondapur Panchayat' },
    start: { te: 'మొదలు పెట్టండి', hi: 'शुरू कीजिए', en: 'Tap to start', h: 'Tap anywhere · sound on' },
    lang: { te: 'మీ భాష ఎంచుకోండి', hi: 'अपनी भाषा चुनिए', en: 'Choose your language', h: 'Choose your language · tap to hear' },
    ok: { te: 'సరే', hi: 'ठीक है', en: 'OK' },
    soon: { te: 'త్వరలో', hi: 'जल्द', en: 'Soon' },
    consent: { te: 'మీ గొంతు, మీ ఇష్టం', hi: 'आपकी आवाज़, आपकी मर्ज़ी', en: 'Your voice, your choice', h: 'Your voice, your choice' },
    f_only: { te: 'పంచాయతీకే', hi: 'सिर्फ़ पंचायत', en: 'Panchayat only', h: 'Panchayat only' },
    f_year: { te: '1 ఏడాది', hi: '1 साल', en: '1 year', h: 'Kept 1 year' },
    f_del: { te: 'తొలగించవచ్చు', hi: 'मिटा सकते हैं', en: 'Delete it', h: 'Delete anytime' },
    say_yes: { te: '“అవును” అనండి', hi: '“हाँ” बोलिए', en: 'Say “yes”' },
    say_yn: { te: '“అవును” లేదా “కాదు” అనండి', hi: '“हाँ” या “नहीं” बोलिए', en: 'Say “yes” or “no”' },
    yes: { te: 'అవును', hi: 'हाँ', en: 'Yes' },
    no: { te: 'కాదు', hi: 'नहीं', en: 'No' },
    no_thanks: { te: 'వద్దు', hi: 'नहीं', en: 'No' },
    share: { te: 'సర్పంచ్ మీ గొంతు వినవచ్చా?', hi: 'सरपंच आपकी आवाज़ सुनें?', en: 'Can the sarpanch hear you?', h: 'Can the sarpanch hear your own voice?' },
    declined: { te: 'పర్వాలేదు', hi: 'कोई बात नहीं', en: 'No problem', h: 'Nothing was saved · come back anytime' },
    again_start: { te: 'మళ్ళీ మొదలు', hi: 'फिर से शुरू', en: 'Start again' },
    phone: { te: 'మీ మొబైల్ నంబర్', hi: 'आपका मोबाइल नंबर', en: 'Your mobile number', h: 'Type your mobile number' },
    ward: { te: 'మీ వార్డు', hi: 'आपका वार्ड', en: 'Your ward', h: 'Tap your ward' },
    hello: { te: 'నమస్కారం', hi: 'नमस्ते', en: 'Namaste' },
    home: { te: 'మీ అవసరం చెప్పండి', hi: 'अपनी ज़रूरत बताइए', en: 'Tell your need', h: 'Tell your need · tap the mic' },
    tap_speak: { te: 'మాట్లాడటానికి నొక్కండి', hi: 'बोलने के लिए छुएँ', en: 'Tap to speak', h: 'Telugu, Hindi, English, or a mix' },
    understood: { te: 'మేము ఇలా అర్థం చేసుకున్నాం', hi: 'हमने यूँ समझा', en: 'How we understood you' },
    support_btn: { te: 'ఈ అవసరానికి నా మద్దతు', hi: 'इसी ज़रूरत का समर्थन करें', en: 'Add my support' },
    separate_btn: { te: 'వేరే విన్నపం పంపండి', hi: 'अलग अर्ज़ी भेजें', en: 'Send as a separate request' },
    same_need: { te: 'ఇది ఇప్పటికే ఉన్న అవసరం లాగా ఉంది', hi: 'यह पहले से खुली ज़रूरत जैसी है', en: 'This sounds like an open need' },
    my_reqs: { te: 'నా విన్నపాలు', hi: 'मेरी अर्ज़ियाँ', en: 'My requests' },
    village: { te: 'ఊరి అవసరాలు', hi: 'गाँव की ज़रूरतें', en: 'Village needs' },
    new: { te: 'కొత్త', hi: 'नया', en: 'New' },
    vote: { te: 'ఓటు', hi: 'वोट', en: 'Vote' },
    listening: { te: 'వింటున్నాను…', hi: 'सुन रहे हैं…', en: 'Listening…', h: 'Listening · speak now' },
    tap_stop: { te: 'ఆపడానికి నొక్కండి', hi: 'रोकने के लिए दबाइए', en: 'Tap to stop', h: 'Tap to stop · stops by itself after silence' },
    moment: { te: 'ఒక్క క్షణం…', hi: 'एक पल…', en: 'One moment…', h: 'One moment · understanding your need' },
    s_heard: { te: 'విన్నాం', hi: 'सुना', en: 'Heard', h: 'Heard' },
    s_understand: { te: 'అర్థం', hi: 'समझा', en: 'Understood', h: 'Understanding' },
    s_ward: { te: 'వార్డు', hi: 'वार्ड', en: 'Ward', h: 'Ward' },
    safe: { te: 'మీ గొంతు భద్రం', hi: 'आवाज़ सुरक्षित', en: 'Your voice is safe' },
    confirm: { te: 'ఇది సరైనదేనా?', hi: 'क्या यह सही है?', en: 'Is this right?', h: 'Is this right?' },
    my_voice: { te: 'నా గొంతు', hi: 'मेरी आवाज़', en: 'My voice', h: 'My recording' },
    again: { te: 'మళ్ళీ', hi: 'फिर से', en: 'Again' },
    recorded: { te: 'మీ మాట రికార్డ్ అయింది', hi: 'आपकी बात रिकॉर्ड हुई', en: 'Your need is recorded', h: 'The panchayat will listen to your voice' },
    pick_or: { te: 'లేదా బొమ్మ నొక్కండి', hi: 'या तस्वीर दबाइए', en: 'Or tap a picture' },
    send_asis: { te: 'ఉన్నది ఉన్నట్టే పంపండి', hi: 'जैसा है, भेजिए', en: 'Send as it is' },
    sent: { te: 'పంపించాము!', hi: 'भेज दिया!', en: 'Sent!', h: 'Sent to the panchayat' },
    your_no: { te: 'మీ సంఖ్య', hi: 'आपका नंबर', en: 'Your number', h: 'Your request no.' },
    others: { te: 'మరో {k} మంది కూడా', hi: '{k} और लोग भी', en: '{k} others too', h: '{k} others raised this too' },
    first: { te: 'మొదట చెప్పింది మీరే', hi: 'सबसे पहले आपने बताया', en: 'You are the first', h: 'You are the first to raise this' },
    p_sent: { te: 'పంపారు', hi: 'भेजा', en: 'Sent' },
    p_rank: { te: 'వరుస', hi: 'क्रम', en: 'Ranked' },
    p_vote: { te: 'ఓటు', hi: 'वोट', en: 'Vote' },
    p_news: { te: 'సమాచారం', hi: 'खबर', en: 'News' },
    home_btn: { te: 'హోమ్', hi: 'होम', en: 'Home' },
    village_h: { te: 'ఊరి అవసరాలు', hi: 'गाँव की ज़रूरतें', en: 'Village needs', h: 'Village needs · vote' },
    people: { te: '{n} మంది', hi: '{n} लोग', en: '{n} people' },
    ward_n: { te: 'వార్డు {n}', hi: 'वार्ड {n}', en: 'Ward {n}' },
    q_first: { te: 'ముందుగా చేయాలా?', hi: 'पहले करें?', en: 'Do this first?', h: 'Should this come first?' },
    my_vote_yes: { te: 'మీ ఓటు: అవును', hi: 'आपका वोट: हाँ', en: 'Your vote: yes' },
    my_vote_no: { te: 'మీ ఓటు: కాదు', hi: 'आपका वोट: नहीं', en: 'Your vote: no' },
    dock: { te: '“అవును” లేదా “కాదు”', hi: '“हाँ” या “नहीं”', en: '“Yes” or “no”', h: 'Or vote by speaking' },
    no_needs: { te: 'ఇంకా అవసరాలు లేవు', hi: 'अभी कोई ज़रूरत नहीं', en: 'No needs yet' },
    my_req: { te: 'నా విన్నపం', hi: 'मेरी अर्ज़ी', en: 'My request', h: 'My request · status' },
    my_reqs_h: { te: 'నా విన్నపాలు', hi: 'मेरी अर्ज़ियाँ', en: 'My requests', h: 'My requests' },
    no_n: { te: 'సంఖ్య {n}', hi: 'नंबर {n}', en: 'No. {n}' },
    hear_all: { te: 'అన్నీ వినండి', hi: 'सब सुनिए', en: 'Hear all' },
    no_reqs: { te: 'ఇంకా విన్నపాలు లేవు', hi: 'अभी कोई अर्ज़ी नहीं', en: 'No requests yet', h: 'Tap the mic on Home to raise one' },
    t_next_work: { te: 'పని మొదలు', hi: 'काम शुरू', en: 'Work starts' },
    t_done: { te: 'పూర్తి', hi: 'पूरा', en: 'Done' },
    offline: { te: 'ఆఫ్‌లైన్', hi: 'ऑफ़लाइन', en: 'Offline' },
    saved_phone: { te: 'ఫోన్‌లో సేవ్ అయింది', hi: 'फ़ोन में सेव हुआ', en: 'Saved on your phone', h: 'Saved on your phone · nothing is lost' },
    to_send: { te: 'పంపాల్సినవి', hi: 'भेजना बाकी', en: 'Waiting to send' },
    waiting: { te: 'వేచి', hi: 'रुका', en: 'Waiting' },
    sending: { te: 'పంపుతోంది', hi: 'भेज रहे', en: 'Sending' },
    recorded_need: { te: 'నా అవసరం', hi: 'मेरी ज़रूरत', en: 'My need' },
    mic_allow: { te: 'మైక్ అనుమతి ఇవ్వండి', hi: 'माइक की अनुमति दीजिए', en: 'Allow the microphone', h: 'Allow the microphone' },
    try_again: { te: 'మళ్ళీ ప్రయత్నించండి', hi: 'फिर से कोशिश करें', en: 'Try again' },
    error: { te: 'ఏదో సమస్య వచ్చింది', hi: 'कुछ गड़बड़ हुई', en: 'Something went wrong', h: 'Your voice is safe · please try again' },
    insecure: { te: 'https:// లింక్ తెరవండి', hi: 'https:// लिंक खोलिए', en: 'Open the https:// link', h: 'The microphone needs a secure link' },
    waking: { te: 'పంచాయతీ లైన్ మేలుకుంటోంది…', hi: 'पंचायत लाइन जाग रही है…', en: 'Waking up…', h: 'Connecting to the panchayat' },
    my_data: { te: 'నా సమాచారం', hi: 'मेरा डेटा', en: 'My data' },
    delete_data: { te: 'నా సమాచారం తొలగించండి', hi: 'मेरा डेटा मिटाइए', en: 'Delete my data' },
    verify_head: { te: 'వార్డు ధృవీకరణ', hi: 'वार्ड की जाँच', en: 'Ward check' },
    verify_title: { te: 'మీరు ఈ వార్డు నివాసిగా కనిపించలేదు', hi: 'आप इस वार्ड के मतदाता सूची में नहीं हैं', en: 'You are not on this ward roll', h: 'You can look around. You cannot raise a need or vote until the secretary confirms you live here.' },
    verify_ok: { te: 'మీరు ఈ వార్డు నివాసి', hi: 'आप इस वार्ड के निवासी हैं', en: 'You are a resident of this ward', h: 'Your phone and ward match the roll. You can speak and vote.' },
    verify_wait: { te: 'కార్యదర్శి చూస్తున్నారు', hi: 'सचिव देख रहे हैं', en: 'The secretary is checking', h: 'You can look around. You cannot raise a need or vote until you are approved.' },
    verify_no: { te: 'ఈసారి ధృవీకరణ కాలేదు', hi: 'इस बार पुष्टि नहीं हुई', en: 'Not confirmed this time', h: 'You can look around, or send your details again.' },
    verify_send: { te: 'నా వివరాలు పంపండి', hi: 'मेरी जानकारी भेजें', en: 'Send my details' },
    sahayak: { te: 'సహాయక్కుతో మాట్లాడండి', hi: 'सहायक से बात करें', en: 'Talk to Sahayak', h: 'A short spoken conversation. Then your need is filed.' },
    sahayak_join: { te: 'ఈ అవసరానికి నా మాట కలపండి', hi: 'इस ज़रूरत में मेरी बात जोड़ें', en: 'Add my voice to this' },
    sahayak_stop: { te: 'ఆపాలంటే మైక్ నొక్కండి', hi: 'रोकने के लिए माइक छुएँ', en: 'Tap the mic to stop' },
    sahayak_new: { te: 'కొత్త విన్నపం పంపండి', hi: 'नई अर्ज़ी भेजें', en: 'File a new request' },
    sahayak_both: { te: 'రెండూ పంపండి', hi: 'दोनों भेजें', en: 'File both' },
    sahayak_one: { te: 'మొదటిది మాత్రమే', hi: 'सिर्फ़ पहली', en: 'Just the first' },
    cannot_vote: { te: 'ఓటు వేయడానికి మీ వార్డు ధృవీకరణ కావాలి', hi: 'वोट के लिए अपने वार्ड की पुष्टि चाहिए', en: 'Voting needs a verified resident of this ward' },
    other_ward: { te: 'దీనిపై వార్డు {n} నివాసులు మాత్రమే ఓటు వేయగలరు. మీరు వార్డు {mine}. మీరు ఒక వ్యాఖ్య చేర్చవచ్చు.', hi: 'इस पर सिर्फ़ वार्ड {n} के निवासी वोट कर सकते हैं. आप वार्ड {mine} में हैं. आप एक टिप्पणी जोड़ सकते हैं.', en: 'Only Ward {n} residents can vote on this. You are in Ward {mine}. You can add a comment.' },
    resend: { te: 'కోడ్ మళ్ళీ పంపండి', hi: 'कोड फिर भेजें', en: 'Resend code' },
    resend_in: { te: '{n} సెకన్లలో మళ్ళీ', hi: '{n} सेकंड में फिर', en: 'Resend in {n}s' },
    otp_wrong: { te: 'కోడ్ తప్పు. మళ్ళీ ప్రయత్నించండి.', hi: 'कोड गलत है. फिर कोशिश करें.', en: 'Wrong code. Try again.' },
    otp_expired: { te: 'కోడ్ గడువు ముగిసింది. కొత్తది అడగండి.', hi: 'कोड की अवधि खत्म. नया माँगें.', en: 'That code expired. Ask for a new one.' },
    your_words: { te: 'మీ మాటలు', hi: 'आपके शब्द', en: 'Your words', h: 'Edit this before you send' },
    type_need: { te: 'లేదా మీ అవసరం టైప్ చేయండి', hi: 'या अपनी ज़रूरत लिखें', en: 'Or type what you need' },
    send_words: { te: 'ఈ మాటలు పంపండి', hi: 'ये शब्द भेजें', en: 'Send these words' },
    inbox: { te: 'కొత్త సమాచారం', hi: 'नई खबर', en: 'New updates', h: 'Spoken updates from the panchayat' },
    no_inbox: { te: 'కొత్త సమాచారం లేదు', hi: 'कोई नई खबर नहीं', en: 'No new updates' },
    joined: { te: 'మీ ఓటు కలిసింది', hi: 'आपका वोट जुड़ा', en: 'Your vote is added' },
    my_list: { te: 'నా విన్నపాలు', hi: 'मेरी अर्ज़ियाँ', en: 'My requests' },
    reconnect: { te: 'మళ్ళీ కలపండి', hi: 'फिर जोड़ें', en: 'Try connecting again', h: 'The panchayat line did not answer' },
    // v2.21: Voter ID (EPIC) card sign-in
    voter_title: { te: 'ఓటర్ కార్డు / చిరునామా రుజువు', hi: 'वोटर कार्ड / पते का प्रमाण', en: 'Voter ID or address proof', h: 'Voter ID or address proof · hold your phone above it' },
    voter_place: { te: 'కార్డును ఫ్రేమ్‌లో ఉంచండి', hi: 'कार्ड को फ्रेम में रखें', en: 'Place your card inside the frame' },
    voter_hold: { te: 'కదలకుండా పట్టుకోండి… కార్డు చదువుతున్నాం', hi: 'स्थिर रखें… कार्ड पढ़ रहे हैं', en: 'Hold steady… reading card' },
    voter_ok: { te: '✓ ధృవీకరించాం: {name} · వార్డు {n}', hi: '✓ सत्यापित: {name} · वार्ड {n}', en: '✓ Verified: {name} · Ward {n}' },
    voter_scan: { te: 'కార్డు స్కాన్ చేయండి', hi: 'कार्ड स्कैन करें', en: 'Scan Card' },
    voter_demo: { te: 'డెమో: నమూనా కార్డు', hi: 'डेमो: नमूना कार्ड', en: 'Demo: Sample Card' },
    voter_photo: { te: 'ఫోటో అప్‌లోడ్', hi: 'फ़ोटो अपलोड करें', en: 'Upload photo' },
    voter_type: { te: 'ఐడీ టైప్ చేయండి', hi: 'आईडी लिखें', en: 'Type ID' },
    voter_phone: { te: 'ఫోన్‌తో లాగిన్', hi: 'फ़ोन से लॉगिन', en: 'Use phone instead' },
    voter_nocam: { te: 'కెమెరా అందుబాటులో లేదు', hi: 'कैमरा उपलब्ध नहीं है', en: 'Camera not available' },
    voter_tip: { te: 'ఓటర్ ఐడీ · ఆధార్ · రేషన్ · చిరునామా కార్డు', hi: 'वोटर आईडी · आधार · राशन · पता कार्ड', en: 'Voter ID · Aadhaar · Ration · Address card' },
    voter_notfound: { te: 'కార్డు జాబితాలో లేదు. మళ్ళీ ప్రయత్నించండి.', hi: 'कार्ड सूची में नहीं मिला। फिर कोशिश करें।', en: 'Card not on the roll. Try again.' },
    // v2.21: localized OTP fallback
    otp_title: { te: 'కోడ్ నొక్కండి', hi: 'कोड दबाइए', en: 'Enter the code', h: '6 digits' },
    otp_note: { te: 'డెమో కోడ్ {code} — ఇప్పటికే నింపాము', hi: 'डेमो कोड {code} — पहले से भरा है', en: 'Demo code {code} — already filled in' },
    otp_sms: { te: 'SMS ద్వారా కోడ్ పంపాము', hi: 'SMS से कोड भेजा है', en: 'We sent a code by SMS' },
    privacy_note: { te: 'మీ నంబర్ పంచాయతీకి మాత్రమే కనిపిస్తుంది', hi: 'आपका नंबर सिर्फ़ पंचायत देखती है', en: 'Only the panchayat sees your number' },
    // v2.21: plain screens
    details: { te: 'సాంకేతిక వివరాలు', hi: 'तकनीकी जानकारी', en: 'Technical details' },
    rec: { te: 'రికార్డ్', hi: 'रिकॉर्ड', en: 'REC' },
    pct_votes: { te: '{p}% అవును · {n} ఓట్లు', hi: '{p}% हाँ · {n} वोट', en: '{p}% yes · {n} votes' },
    guide_on: { te: 'గైడ్ ఆన్', hi: 'गाइड चालू', en: 'Guide ON' },
    guide_off: { te: 'గైడ్ ఆఫ్', hi: 'गाइड बंद', en: 'Guide OFF' },
    settings: { te: 'సెట్టింగ్‌లు', hi: 'सेटिंग्स', en: 'Settings', h: 'Your phone' },
    s_lang_voice: { te: 'భాష, గొంతు', hi: 'भाषा और आवाज़', en: 'Language and voice' },
    s_lang: { te: 'భాష', hi: 'भाषा', en: 'Language' },
    s_look: { te: 'రూపం', hi: 'दिखावट', en: 'Appearance' },
    s_system: { te: 'ఫోన్ లాగా', hi: 'फ़ोन जैसा', en: 'System' },
    s_light: { te: 'వెలుగు', hi: 'हल्का', en: 'Light' },
    s_dark: { te: 'చీకటి', hi: 'गहरा', en: 'Dark' },
    s_text: { te: 'అక్షరాల పరిమాణం', hi: 'अक्षर का आकार', en: 'Text size' },
    s_sm: { te: 'చిన్న', hi: 'छोटा', en: 'Small' },
    s_md: { te: 'మధ్యస్థ', hi: 'मध्यम', en: 'Medium' },
    s_lg: { te: 'పెద్ద', hi: 'बड़ा', en: 'Large' },
    s_speed: { te: 'గొంతు వేగం', hi: 'आवाज़ की गति', en: 'Voice speed' },
    s_replay: { te: 'ప్రతి స్క్రీన్‌లో గైడ్ వినిపించు', hi: 'हर स्क्रीन पर गाइड सुनाएँ', en: 'Speak the guide on each screen' },
    s_spoken: { te: 'మాటల్లో సమాచారం వినండి', hi: 'बोलकर खबर सुनें', en: 'Hear spoken updates' },
    s_ward: { te: 'నా వార్డు', hi: 'मेरा वार्ड', en: 'My ward' },
    s_verif: { te: 'ధృవీకరణ', hi: 'सत्यापन', en: 'Verification' },
    save: { te: 'సేవ్ చేయండి', hi: 'सेव करें', en: 'Save' },
    signout: { te: 'లాగ్ అవుట్', hi: 'लॉग आउट', en: 'Sign out' },
    /* v2.23 voice-first flow: location, language, proof card, voice details, choice hub, ask-to-vote */
    fill_lakshmi: { te: 'లక్ష్మిగా నింపండి (వార్డు 3)', hi: 'लक्ष्मी के रूप में भरें (वार्ड 3)', en: 'Fill Lakshmi (Ward 3)' },
    fill_lakshmi_s: { te: 'లక్ష్మి నింపండి', hi: 'लक्ष्मी भरें', en: 'Fill Lakshmi' },
    a_settings: { te: 'సెట్టింగ్‌లు', hi: 'सेटिंग्स', en: 'Settings' },
    a_back: { te: 'వెనక్కి', hi: 'वापस', en: 'Back' },
    a_replay: { te: 'మళ్ళీ వినండి', hi: 'फिर से सुनें', en: 'Hear again' },
    a_guide: { te: 'వాయిస్ గైడ్ {s}', hi: 'वॉइस गाइड {s}', en: 'Voice guide {s}' },
    a_on: { te: 'ఆన్', hi: 'चालू', en: 'on' },
    a_off: { te: 'ఆఫ్', hi: 'बंद', en: 'off' },
    a_lang: { te: 'భాష: {l}. {n} కోసం నొక్కండి', hi: 'भाषा: {l}. {n} के लिए दबाइए', en: 'Language: {l}. Tap for {n}' },
    a_main: { te: 'ప్రధాన మెనూ', hi: 'मुख्य मेनू', en: 'Main' },
    a_step: { te: '4 లో {n}వ దశ', hi: '4 में से चरण {n}', en: 'Step {n} of 4' },
    a_stepof: { te: '{m} లో {n}వ దశ', hi: '{m} में से चरण {n}', en: 'Step {n} of {m}' },
    a_start: { te: 'మొదలు పెట్టడానికి నొక్కండి', hi: 'शुरू करने के लिए दबाइए', en: 'Tap to start' },
    a_consent: { te: 'సమ్మతి సందేశం', hi: 'सहमति संदेश', en: 'Consent message' },
    a_delete: { te: 'తొలగించు', hi: 'मिटाएँ', en: 'Delete' },
    a_ok: { te: 'సరే', hi: 'ठीक है', en: 'OK' },
    a_camera: { te: 'కెమెరా', hi: 'कैमरा', en: 'Camera' },
    a_epic: { te: 'ఓటర్ ఐడీ నంబర్', hi: 'वोटर आईडी नंबर', en: 'Voter ID number' },
    a_stop: { te: 'రికార్డింగ్ ఆపండి', hi: 'रिकॉर्डिंग रोकें', en: 'Stop recording' },
    a_mine: { te: 'నా రికార్డింగ్ వినండి', hi: 'मेरी रिकॉर्डिंग सुनें', en: 'Play my recording' },
    a_num: { te: 'నంబర్ మళ్ళీ వినండి', hi: 'नंबर फिर से सुनें', en: 'Hear number again' },
    a_hear_need: { te: 'ఈ అవసరం వినండి', hi: 'यह ज़रूरत सुनें', en: 'Hear this need' },
    a_hear_q: { te: 'ప్రశ్న వినండి', hi: 'सवाल सुनें', en: 'Hear the question' },
    a_dock: { te: 'మాట్లాడి ఓటు వేయండి', hi: 'बोलकर वोट दें', en: 'Vote by speaking' },
    a_hear_upd: { te: 'అప్‌డేట్ వినండి', hi: 'अपडेट सुनें', en: 'Hear update' },
    a_proof: { te: 'పూర్తయిన పని ఫోటో', hi: 'पूरे हुए काम की फ़ोटो', en: 'Photo of the finished work' },
    a_play_upd: { te: 'అప్‌డేట్ వినండి', hi: 'अपडेट सुनें', en: 'Play the update' },
    a_hear: { te: 'వినండి: {x}', hi: 'सुनें: {x}', en: 'Hear: {x}' },
    a_speak: { te: 'మాట్లాడండి', hi: 'बोलिए', en: 'Speak' },
    a_language: { te: 'భాష', hi: 'भाषा', en: 'Language' },
    a_theme: { te: 'రంగు రూపం', hi: 'थीम', en: 'Theme' },
    a_textsize: { te: 'అక్షరాల పరిమాణం', hi: 'अक्षरों का आकार', en: 'Text size' },
    ph_name: { te: 'పేరు', hi: 'नाम', en: 'Name' },
    ph_house: { te: 'ఇంటి నంబర్', hi: 'घर का नंबर', en: 'House number' },
    ph_voter: { te: 'ఓటర్ ఐడీ', hi: 'वोटर आईडी', en: 'Voter ID' },
    ph_aadhaar: { te: 'ఆధార్ చివరి 4 అంకెలు (ఐచ్ఛికం)', hi: 'आधार के आख़िरी 4 अंक (वैकल्पिक)', en: 'Aadhaar last 4 (optional)' },
    verify_last4: { te: 'చివరి 4 అంకెలు మాత్రమే. పూర్తి ఆధార్ నంబర్ ఎప్పుడూ నిల్వ చేయం.', hi: 'सिर्फ़ आख़िरी 4 अंक। पूरा आधार नंबर कभी नहीं रखा जाता।', en: 'Only the last 4 digits. A full Aadhaar number is never stored.' },
    gp_suffix: { te: '{gp} గ్రామ పంచాయతీ', hi: '{gp} ग्राम पंचायत', en: '{gp} Gram Panchayat' },
    district_name: { te: 'సిద్దిపేట', hi: 'सिद्दिपेट', en: 'Siddipet' },
    state_name: { te: 'తెలంగాణ', hi: 'तेलंगाना', en: 'Telangana' },
    data_keep: { te: 'పని పూర్తయిన తర్వాత మీ గొంతు రికార్డింగ్‌లు 1 ఏడాది ఉంచబడతాయి. పంచాయతీ సిబ్బంది మాత్రమే వాటిని వినగలరు.', hi: 'काम पूरा होने के बाद आपकी आवाज़ रिकॉर्डिंग 1 साल रखी जाती हैं। सिर्फ़ पंचायत कर्मचारी ही उन्हें सुन सकते हैं।', en: 'Your voice notes are kept for 1 year after the work is done. Only panchayat staff can hear them.' },
    data_keep_sum: { te: 'పని పూర్తయిన తర్వాత మీ గొంతు రికార్డింగ్‌లు 1 ఏడాది ఉంచబడతాయి. సర్పంచ్ సారాంశం మాత్రమే చూస్తారు, మీ గొంతు కాదు.', hi: 'काम पूरा होने के बाद आपकी आवाज़ रिकॉर्डिंग 1 साल रखी जाती हैं। सरपंच सिर्फ़ सारांश देखते हैं, आपकी आवाज़ नहीं।', en: 'Your voice notes are kept for 1 year after the work is done; the sarpanch sees a summary, not your voice.' },
    data_del: { te: 'తొలగిస్తే మీ నంబర్, రికార్డింగ్‌లు, మీ మాటలు 7 రోజుల్లో తొలగిపోతాయి.', hi: 'मिटाने पर आपका नंबर, रिकॉर्डिंग और आपके शब्द 7 दिनों में हट जाते हैं।', en: 'Deleting removes your number, your recordings and your words within 7 days.' },
    net_offline: { te: 'ఆఫ్‌లైన్', hi: 'ऑफ़लाइन', en: 'Offline' },
    net_weak: { te: 'నెట్‌వర్క్ బలహీనం', hi: 'कमज़ोर नेटवर्क', en: 'Weak network' },
    queue_wait: { te: 'పంపడానికి వేచి ఉంది · {n}', hi: 'भेजने का इंतज़ार · {n}', en: 'Waiting to send · {n}' },
    queue_auto: { te: 'నెట్‌వర్క్ వచ్చాక తనంతట తానే పంపుతుంది', hi: 'नेटवर्क आते ही अपने आप भेज देगा', en: 'Sends by itself when the network returns' },
    q_ward_rec: { te: 'వార్డు {n}', hi: 'वार्ड {n}', en: 'Ward {n}' },
    q_recording: { te: '{d} రికార్డింగ్', hi: '{d} रिकॉर्डिंग', en: '{d} recording' },
    td_heard: { te: 'విన్నది', hi: 'सुना गया', en: 'Heard' },
    td_lang: { te: 'భాష', hi: 'भाषा', en: 'Language' },
    td_cat: { te: 'విభాగం', hi: 'श्रेणी', en: 'Category' },
    td_place: { te: 'ప్రాంతం', hi: 'जगह', en: 'Place' },
    td_urgency: { te: 'అత్యవసరత', hi: 'ज़रूरी स्तर', en: 'Urgency lens' },
    td_engine: { te: 'ఇంజిన్', hi: 'इंजन', en: 'Engine' },
    people_on: { te: 'ఈ అవసరంపై {n} మంది', hi: 'इस ज़रूरत पर {n} लोग', en: '{n} people on this need' },
    from_date: { te: '{d} నుండి', hi: '{d} से', en: 'from {d}' },
    role_sarpanch: { te: 'సర్పంచ్', hi: 'सरपंच', en: 'Sarpanch' },
    role_secretary: { te: 'కార్యదర్శి', hi: 'सचिव', en: 'Secretary' },
    role_system: { te: 'పంచాయతీ', hi: 'पंचायत', en: 'Panchayat' },
    v_verified: { te: 'ధృవీకరించబడింది', hi: 'सत्यापित', en: 'verified' },
    v_pending: { te: 'పరిశీలనలో', hi: 'जाँच में', en: 'pending' },
    v_rejected: { te: 'తిరస్కరించబడింది', hi: 'अस्वीकृत', en: 'rejected' },
    v_none: { te: 'ఇంకా ధృవీకరించలేదు', hi: 'अभी सत्यापित नहीं', en: 'not verified yet' },
    sahayak_name: { te: 'సహాయక్', hi: 'सहायक', en: 'Sahayak' },
    soon_l: { te: 'త్వరలో', hi: 'जल्द', en: 'Soon' },
    loc_title: { te: 'మీ ఊరు, వార్డు', hi: 'आपका गाँव और वार्ड', en: 'Your village & ward', h: 'Your village & ward' },
    loc_body: { te: 'మీ ఊరు, వార్డు తెలుసుకోడానికి లొకేషన్ అనుమతి ఇవ్వండి.', hi: 'आपका गाँव और वार्ड जानने के लिए लोकेशन की अनुमति दीजिए।', en: 'Allow location so we can find your village and ward.' },
    loc_allow: { te: 'లొకేషన్ అనుమతించి మొదలుపెట్టండి', hi: 'लोकेशन दें और शुरू करें', en: 'Allow Location & Start' },
    loc_finding: { te: 'మీ ప్రాంతం కనుగొంటున్నాం…', hi: 'आपका इलाका ढूँढ रहे हैं…', en: 'Finding your area…' },
    loc_ok: { te: 'ప్రాంతం గుర్తించాం', hi: 'इलाका मिल गया', en: 'Location captured' },
    loc_pick: { te: 'GPS అందలేదు. మీ వార్డు ఎంచుకోండి', hi: 'GPS नहीं मिला। अपना वार्ड चुनिए', en: 'GPS unavailable. Pick your ward' },
    loc_continue: { te: 'కొనసాగించండి', hi: 'आगे बढ़ें', en: 'Continue' },
    loc_privacy: { te: 'మీ గొంతు, ప్రాంతం పంచాయతీకి మాత్రమే. ఎప్పుడైనా తొలగించవచ్చు.', hi: 'आपकी आवाज़ और इलाका सिर्फ़ पंचायत को। कभी भी मिटा सकते हैं।', en: 'Your voice and area go only to your panchayat. Delete anytime.' },
    lang_q: { te: 'మీకు ఏ భాష సౌకర్యంగా ఉంది?', hi: 'आपको कौन-सी भाषा सहज लगती है?', en: 'Which language are you comfortable in?', h: 'Which language are you comfortable in? · say it or tap' },
    suggested: { te: 'మీ ప్రాంతానికి సూచన', hi: 'आपके इलाके के लिए', en: 'Suggested for your area' },
    details_title: { te: 'మీ వివరాలు', hi: 'आपका विवरण', en: 'Your details', h: 'Your details · say yes or speak to change' },
    member_ok: { te: 'వార్డు సభ్యులుగా ధృవీకరించాం', hi: 'वार्ड सदस्य सत्यापित', en: 'Ward Member Verified' },
    d_name: { te: 'పేరు', hi: 'नाम', en: 'Name' },
    d_ward: { te: 'వార్డు & ఊరు', hi: 'वार्ड और गाँव', en: 'Ward & village' },
    d_phone: { te: 'ఫోన్ (ఐచ్ఛికం)', hi: 'फ़ोन (वैकल्पिक)', en: 'Phone (optional)' },
    d_confirm: { te: 'సరి, కొనసాగించండి', hi: 'पुष्टि करें, आगे बढ़ें', en: 'Confirm & Continue' },
    d_edit: { te: 'టచ్‌తో మార్చండి', hi: 'छूकर बदलें', en: 'Edit by touch' },
    d_save: { te: 'సేవ్ చేయండి', hi: 'सहेजें', en: 'Save' },
    talk_listen: { te: 'వింటున్నాను… ఇప్పుడు మాట్లాడండి', hi: 'सुन रहे हैं… अब बोलिए', en: 'Listening… speak now' },
    talk_tap: { te: 'మాట్లాడటానికి నొక్కండి', hi: 'बोलने के लिए दबाइए', en: 'Tap to speak' },
    talk_speaking: { te: 'మాట్లాడుతున్నాను…', hi: 'बोल रहे हैं…', en: 'Speaking…' },
    talk_heard: { te: 'విన్నాను: “{x}”', hi: 'सुना: “{x}”', en: 'Heard: “{x}”' },
    hub_q: { te: 'పాత సమస్యలు వింటారా, కొత్త టికెట్ చేస్తారా?', hi: 'पुरानी समस्याएँ सुनें या नया टिकट बनाएँ?', en: 'Listen to problems, or create a ticket?', h: 'Listen to problems, or create a ticket?' },
    hub_listen: { te: 'పాత సమస్యలు వినండి', hi: 'पुरानी समस्याएँ सुनें', en: 'Listen to Previous Problems' },
    hub_listen_s: { te: '{n} ఊరి సమస్యలు విని ఓటు వేయండి', hi: '{n} समस्याएँ सुनें और वोट दें', en: 'Listen & vote on {n} village issues' },
    hub_create: { te: 'టికెట్ సృష్టించండి', hi: 'टिकट बनाएँ', en: 'Create a Ticket' },
    hub_create_s: { te: 'మీ సమస్య చెప్పి టికెట్ పొందండి', hi: 'अपनी समस्या बोलकर टिकट बनाएँ', en: 'Speak your problem to create a ticket' },
    ask_vote_t: { te: 'పొరుగువారిని ఓటు వేయమనండి', hi: 'पड़ोसियों से वोट करवाइए', en: 'Ask Neighbors to Vote' },
    ask_vote_b: { te: 'మీ వార్డులో ఎక్కువ మంది ఓటు వేస్తే సమస్య త్వరగా పరిష్కారం అవుతుంది.', hi: 'वार्ड में जितने ज़्यादा लोग वोट देंगे, समस्या उतनी जल्दी हल होगी।', en: 'The more people in your ward vote, the faster it gets solved.' },
    share_btn: { te: 'పొరుగువారిని ఆహ్వానించండి', hi: 'पड़ोसियों को बुलाएँ', en: 'Invite Neighbors to Vote' },
    shared_ok: { te: 'లింక్ కాపీ చేశాం', hi: 'लिंक कॉपी हो गया', en: 'Link copied' },
    hear_update: { te: 'అప్‌డేట్ వినండి', hi: 'अपडेट सुनें', en: 'Hear Update' },
    hear_ticket: { te: 'టికెట్ అప్‌డేట్ వినండి', hi: 'टिकट अपडेट सुनें', en: 'Hear Ticket Update' },
    view_updates: { te: 'నా అప్‌డేట్స్', hi: 'मेरे अपडेट', en: 'My Updates' },
    n_voted: { te: '{n} మంది ఓటు వేశారు', hi: '{n} लोगों ने वोट दिया', en: '{n} people voted' },
    skip: { te: 'తర్వాత', hi: 'आगे', en: 'Skip' },
  };

  /* ---------------- Spoken guide lines (v2.21) ----------------
     Every screen is voice-guided. Where a recorded MP3 matches (VP-xx) the app plays it;
     these lines have no MP3 and are spoken by live TTS or the phone's own voice. */
  const GUIDE = {
    lang_tap: { te: 'తెలుగు, హిందీ లేదా ఇంగ్లీష్ నొక్కి, తర్వాత సరే నొక్కండి.', hi: 'तेलुगु, हिंदी या इंग्लिश दबाइए, फिर ठीक है दबाइए।', en: 'Tap Telugu, Hindi or English, then tap OK.' },
    voter_intro: { te: 'మీ ఓటర్ కార్డును టేబుల్ లేదా నేలపై సమానంగా ఉంచండి. మీ ఫోన్‌ను కార్డు పైభాగంలో స్థిరంగా పట్టుకోండి. మేము కార్డు చదివి మిమ్మల్ని వెంటనే లాగిన్ చేస్తాము.', hi: 'अपना वोटर आईडी कार्ड मेज़ या ज़मीन पर सीधा रखें। अपना फ़ोन कार्ड के ठीक ऊपर सीधा पकड़ें। हम कार्ड पढ़कर आपको तुरंत लॉगिन कर देंगे।', en: 'Place your Voter ID card flat on a table or floor, and hold your phone steady right above it. We will read your card and sign you in automatically.' },
    voter_hold: { te: 'కదలకుండా పట్టుకోండి, మీ కార్డు చదువుతున్నాం.', hi: 'फ़ोन स्थिर रखिए, आपका कार्ड पढ़ रहे हैं।', en: 'Hold steady, reading your card.' },
    voter_welcome: { te: 'స్వాగతం, {name}! వార్డు {n} ధృవీకరించాం. మీ అవసరం చెప్పడానికి ఎప్పుడైనా మైక్ నొక్కండి.', hi: 'स्वागत है, {name}! वार्ड {n} सत्यापित हो गया। अपनी ज़रूरत बताने के लिए कभी भी माइक दबाइए।', en: 'Welcome, {name}! Ward {n} verified. Tap the mic anytime to share your need.' },
    voter_nocam: { te: 'కెమెరా అందుబాటులో లేదు. నమూనా కార్డు బటన్ నొక్కండి, లేదా మీ కార్డు ఫోటో తీయండి.', hi: 'कैमरा उपलब्ध नहीं है। नमूना कार्ड वाला बटन दबाइए, या अपने कार्ड की फ़ोटो लीजिए।', en: 'The camera is not available. Tap the sample card button, or take a photo of your card.' },
    voter_notfound: { te: 'ఈ ఓటర్ కార్డు పంచాయతీ జాబితాలో కనిపించలేదు. మళ్ళీ ప్రయత్నించండి, లేదా మీ ఫోన్ నంబర్‌తో లాగిన్ అవ్వండి.', hi: 'यह वोटर कार्ड पंचायत की सूची में नहीं मिला। फिर से कोशिश करें, या अपने फ़ोन नंबर से लॉगिन करें।', en: 'We could not find this Voter ID on the panchayat roll. Try again, or sign in with your phone number.' },
    otp: { te: 'మేము పంపిన 6 అంకెల కోడ్ నొక్కి, ఆకుపచ్చ టిక్ నొక్కండి.', hi: 'हमने जो 6 अंकों का कोड भेजा है, उसे दबाइए, फिर हरे निशान को दबाइए।', en: 'Type the 6-digit code we sent you, then tap the green tick.' },
    otp_demo: { te: 'కోడ్ ఇప్పటికే నింపాము. ఆకుపచ్చ టిక్ నొక్కండి చాలు.', hi: 'कोड पहले से भरा है। बस हरे निशान को दबाइए।', en: 'The code is already filled in. Just tap the green tick.' },
    home_more: { te: 'లేదా కింద ఉన్న బొమ్మ బటన్లలో ఒకటి నొక్కండి. కింద ఊరి అవసరాలు, నా విన్నపాలు కూడా చూడవచ్చు.', hi: 'या नीचे दिए किसी तस्वीर वाले बटन को दबाइए। नीचे गाँव की ज़रूरतें और मेरी अर्ज़ियाँ भी देख सकते हैं।', en: 'Or tap one of the picture buttons below. You can also check Village Needs or My Requests at the bottom.' },
    retry: { te: 'నాకు సరిగ్గా వినిపించలేదు, ఇంకోసారి ప్రయత్నిద్దాం. బీప్ తర్వాత మాట్లాడండి.', hi: 'मुझे साफ़ सुनाई नहीं दिया, एक बार फिर कोशिश करते हैं। बीप के बाद बोलिए।', en: "I didn't hear that clearly, let's try once more. Speak after the beep." },
    confirm_next: { te: "పంపడానికి 'అవును' అనండి లేదా ఆకుపచ్చ బటన్ నొక్కండి. మళ్ళీ రికార్డ్ చేయడానికి 'మళ్ళీ' నొక్కండి.", hi: "भेजने के लिए 'हाँ' बोलिए या हरा बटन दबाइए। दोबारा रिकॉर्ड करने के लिए 'फिर से' दबाइए।", en: 'Say Yes or tap the green button to submit, or tap Again to re-record.' },
    confirm_support: { te: "ఇదే అవసరం ఇప్పటికే ఉంది. మద్దతు ఇవ్వడానికి 'అవును' అనండి లేదా ఆకుపచ్చ బటన్ నొక్కండి. మళ్ళీ రికార్డ్ చేయడానికి 'మళ్ళీ' నొక్కండి.", hi: "यह ज़रूरत पहले से है। समर्थन के लिए 'हाँ' बोलिए या हरा बटन दबाइए। दोबारा रिकॉर्ड करने के लिए 'फिर से' दबाइए।", en: 'This need is already open. Say Yes or tap the green button to add your support, or tap Again to re-record.' },
    sent_next: { te: 'మీ విన్నపం సేవ్ అయింది, మీ పొరుగువారి అవసరాలతో కలిపి ర్యాంక్ చేస్తాం.', hi: 'आपकी अर्ज़ी सेव हो गई है और पड़ोसियों की ज़रूरतों के साथ क्रम में रखी गई है।', en: "Your request is saved and ranked with your neighbours' needs." },
    joined_next: { te: 'మీ మద్దతు కలిపాం. సమాచారం వచ్చినప్పుడు ఇక్కడే చెబుతాం.', hi: 'आपका समर्थन जुड़ गया। खबर आने पर हम यहीं बताएँगे।', en: 'Your support is added. We will tell you here when there is news.' },
    needs_vote: { te: "మీకూ ఇది కావాలంటే 'అవును' అనండి లేదా ఆకుపచ్చ టిక్ నొక్కండి. లేదంటే 'కాదు' నొక్కి తర్వాతి దానికి వెళ్ళండి.", hi: "अगर आपको भी यह चाहिए तो 'हाँ' बोलिए या हरा निशान दबाइए। नहीं तो 'नहीं' दबाकर अगली पर जाइए।", en: 'Say Yes or tap the green tick if you also need this, or tap No to skip to the next one.' },
    needs_done: { te: 'అన్ని అవసరాలకు ఓటు వేశారు. ధన్యవాదాలు.', hi: 'आपने सभी ज़रूरतों पर वोट दे दिया। धन्यवाद।', en: 'You have voted on every need. Thank you.' },
    my_summary: { te: 'మీకు {n} విన్నపాలు ఉన్నాయి. మీ తాజా విన్నపం: {status} పూర్తి సమాచారం వినడానికి ఏదైనా కార్డు నొక్కండి.', hi: 'आपकी {n} अर्ज़ियाँ हैं। आपकी ताज़ा अर्ज़ी: {status} पूरी खबर सुनने के लिए किसी भी कार्ड को दबाइए।', en: 'You have {n} requests. Your latest request: {status} Tap any card to hear full updates.' },
    my_empty: { te: 'మీరు ఇంకా ఏ విన్నపం పంపలేదు. మీ అవసరం చెప్పడానికి మైక్ బటన్ నొక్కండి.', hi: 'आपने अभी तक कोई अर्ज़ी नहीं भेजी है। अपनी ज़रूरत बताने के लिए माइक बटन दबाइए।', en: 'You have not sent any request yet. Tap the mic button to tell us your need.' },
    lang_switched: { te: 'భాష తెలుగుకు మార్చాం.', hi: 'भाषा हिंदी में बदल दी गई है।', en: 'Language switched to English.' },
    settings: { te: 'ఇక్కడ భాష, అక్షరాల పరిమాణం, గొంతు వేగం మార్చవచ్చు. పూర్తయ్యాక సేవ్ నొక్కండి.', hi: 'यहाँ आप भाषा, अक्षर का आकार और आवाज़ की गति बदल सकते हैं। हो जाने पर सेव दबाइए।', en: 'Here you can change your language, text size and voice speed. Tap Save when done.' },
    verify: { te: 'మీరు వార్డు జాబితాలో ఉన్నారో లేదో ఇక్కడ కనిపిస్తుంది. లేకపోతే మీ వివరాలు పంపండి, కార్యదర్శి చూస్తారు.', hi: 'आप वार्ड सूची में हैं या नहीं, यह यहाँ दिखता है। अगर नहीं, तो अपनी जानकारी भेजिए, सचिव जाँच करेंगे।', en: 'This shows whether you are on the ward roll. If not, send your details and the secretary will check.' },
    data: { te: 'ఇది మీ సమాచారం. ఇక్కడ భాష మార్చవచ్చు, లాగ్ అవుట్ అవ్వచ్చు, లేదా మీ సమాచారం తొలగించవచ్చు.', hi: 'यह आपका डेटा है। यहाँ आप भाषा बदल सकते हैं, लॉग आउट कर सकते हैं, या अपना डेटा मिटा सकते हैं।', en: 'This is your data. You can change your language, log out, or delete your data here.' },
    guide_on: { te: 'వాయిస్ గైడ్ ఆన్ చేశాం.', hi: 'वॉइस गाइड चालू है।', en: 'Voice guide is on.' },
    loc_ok: { te: 'నమస్కారం! మీ ప్రాంతం గుర్తించాం: {area}.', hi: 'नमस्ते! आपका इलाका मिल गया: {area}।', en: 'Welcome! Location captured: {area}.' },
    loc_pick: { te: 'మీ లొకేషన్ దొరకలేదు. మీ వార్డు నొక్కండి లేదా చెప్పండి.', hi: 'आपकी लोकेशन नहीं मिली। अपना वार्ड दबाइए या बोलिए।', en: 'We could not get your location. Tap or say your ward.' },
    lang_ask: { te: 'మీకు ఏ భాష సౌకర్యంగా ఉంది? తెలుగు, హిందీ, లేదా ఇంగ్లీష్? ఇది మాకు ముందుకు సహాయపడుతుంది.', hi: 'आपको कौन-सी भाषा सहज लगती है? तेलुगु, हिंदी या इंग्लिश? इससे हमें आगे मदद मिलेगी।', en: 'Which language are you comfortable in? Telugu, Hindi, or English? This will help us moving forward.' },
    proof_ask: { te: 'దయచేసి మీ ఓటర్ కార్డు లేదా మీరు ఇక్కడ ఉంటున్నట్లు చూపే ఏదైనా చిరునామా కార్డు చూపించండి, అప్పుడు మీరు ఈ వార్డు సభ్యులు అవుతారు. కార్డును సమానంగా ఉంచి, ఫోన్‌ను దాని పైన పట్టుకోండి. సిద్ధమైతే స్కాన్ అనండి.', hi: 'कृपया अपना वोटर कार्ड या कोई भी पते का प्रमाण कार्ड दिखाइए जिससे पता चले कि आप यहाँ रहते हैं, ताकि आप इस वार्ड के सदस्य बन सकें। कार्ड को सीधा रखिए और फ़ोन उसके ऊपर पकड़िए। तैयार हों तो स्कैन बोलिए।', en: 'Please show your Voter ID card or any address proof card showing you stay here, so you can become a member of this ward. Place the card flat and hold your phone above it. Say scan when ready.' },
    details_ask: { te: 'మీ కార్డు నుండి మీ వివరాలు దొరికాయి: {name}, {place}. ఇది సరైనదైతే అవును అనండి, లేదా మార్చడానికి మీ పేరు చెప్పండి.', hi: 'आपके कार्ड से आपका विवरण मिला: {name}, {place}। सही है तो हाँ बोलिए, या बदलने के लिए अपना नाम बोलिए।', en: 'I found your details from your card: {name}, {place}. Say Yes if this is correct, or speak your name and details to update them.' },
    details_updated: { te: 'సరే, మీ వివరాలు మార్చాం: {name}, {place}.', hi: 'ठीक है, आपका विवरण बदल दिया: {name}, {place}।', en: 'Got it. I updated your details: {name}, {place}.' },
    details_ok: { te: 'ధన్యవాదాలు, {name}. మీరు వార్డు {n} సభ్యులు.', hi: 'धन्यवाद, {name}। आप वार्ड {n} के सदस्य हैं।', en: 'Thank you, {name}. You are a member of Ward {n}.' },
    hub_ask: { te: 'మీరు పాత ఊరి సమస్యలు వినాలనుకుంటున్నారా, లేదా సమస్య పరిష్కారానికి కొత్త టికెట్ సృష్టించాలనుకుంటున్నారా? వినాలి లేదా టికెట్ అనండి.', hi: 'क्या आप गाँव की पुरानी समस्याएँ सुनना चाहते हैं, या कोई समस्या हल करवाने के लिए नया टिकट बनाना चाहते हैं? सुनना या टिकट बोलिए।', en: 'Do you want to listen to previous village problems, or do you want to create a new ticket to solve an issue? Say listen, or ticket.' },
    not_heard: { te: 'క్షమించండి, సరిగ్గా వినిపించలేదు. మళ్ళీ చెప్పండి లేదా బటన్ నొక్కండి.', hi: 'माफ़ कीजिए, ठीक से सुनाई नहीं दिया। फिर से बोलिए या बटन दबाइए।', en: 'Sorry, I did not catch that. Please say it again, or tap a button.' },
    ticket_no: { te: 'మీ టికెట్ నంబర్ {n}.', hi: 'आपका टिकट नंबर {n} है।', en: 'Your ticket number is {n}.' },
    sent_vote: { te: 'మీ టికెట్ సృష్టించాం! ఈ సమస్యకు ఓటు వేయమని మీ వార్డులోని ఇతరులను అడగండి, అప్పుడు ఇది త్వరగా పరిష్కారం అవుతుంది. మీ సమస్యపై మేము వాయిస్ అప్‌డేట్స్ ఇస్తూనే ఉంటాం.', hi: 'आपका टिकट बन गया! अपने वार्ड के दूसरे लोगों से इस समस्या पर वोट करने को कहिए, ताकि यह जल्दी हल हो। हम आपको आपकी समस्या पर आवाज़ में अपडेट देते रहेंगे।', en: 'Your ticket is created! Ask other people in your ward to vote on this issue so it gets solved faster. We will keep giving you voice updates on your issue.' },
    sent_more: { te: 'పొరుగువారిని ఆహ్వానించడానికి షేర్ అనండి, పాత సమస్యలు వినడానికి వినాలి అనండి.', hi: 'पड़ोसियों को बुलाने के लिए शेयर बोलिए, पुरानी समस्याएँ सुनने के लिए सुनना बोलिए।', en: 'Say share to invite neighbors, or say listen to hear previous problems.' },
    ticket_update: { te: 'మీ టికెట్ అప్‌డేట్: {title}. స్థితి: {status}. {n} మంది పొరుగువారు ఈ సమస్యకు ఓటు వేశారు. త్వరగా పరిష్కారానికి ఇంకా ఎక్కువ మందిని ఓటు వేయమనండి.', hi: 'आपके टिकट का अपडेट: {title}। स्थिति: {status}। {n} पड़ोसियों ने इस समस्या पर वोट दिया है। जल्दी हल के लिए और पड़ोसियों से वोट करवाइए।', en: 'Update on your ticket: {title}. Status is {status}. {n} neighbors have voted for this issue. Ask more neighbors to vote to solve it faster.' },
    live_update: { te: 'మీ టికెట్‌పై కొత్త సమాచారం.', hi: 'आपके टिकट पर नई खबर।', en: 'New update on your ticket.' },
    shared_ok: { te: 'లింక్ సిద్ధం. మీ పొరుగువారికి పంపండి.', hi: 'लिंक तैयार है। अपने पड़ोसियों को भेजिए।', en: 'Link ready. Send it to your neighbors.' },
    needs_vote2: { te: 'మద్దతు ఇవ్వడానికి అవును అనండి, వద్దంటే కాదు, తర్వాతి దానికి తర్వాత అనండి.', hi: 'समर्थन के लिए हाँ बोलिए, नहीं तो नहीं, अगले के लिए आगे बोलिए।', en: 'Say yes to support it, no if not, or skip for the next one.' },
  };
  function guide(key, lang, vars) {
    const e = GUIDE[key];
    if (!e) return '';
    let s = e[lang] || e.en;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
    return s;
  }
  function t(key, lang, vars) {
    const e = UI[key];
    if (!e) return key;
    let s = e[lang] || e.en;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
    return s;
  }
  function helper(key, vars) {
    const e = UI[key];
    if (!e || !e.h) return '';
    return vars ? e.h.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : '')) : e.h;
  }

  const URGENCY_WEIGHT = { low: 1.0, medium: 1.5, high: 2.0 };

  return {
    LANGS, LANG_INFO, SOON_LANGS, NUM_WORD, MAX_WARD_AUDIO, MAX_CROWD_AUDIO,
    TOPICS, OBJECTS, PICTURES, STATUS, STATUS_BY_KEY, DECISION_STATUS, WEEKDAYS,
    VP, promptScripts, clips, ANSWERS, matchAnswer, INTENTS, matchIntent, UI, t, helper, URGENCY_WEIGHT, GUIDE, guide,
  };
});
