/*
 * Voice Gram Sabha — shared language pack.
 * Used by both the browser (window.I18N) and the Node server (require).
 * Every prompt a villager hears lives here, in six languages, so the app
 * still speaks their language when no translation API key is configured.
 */
(function (root) {
  'use strict';

  const LANGS = [
    { code: 'hi', bcp47: 'hi-IN', name: 'हिंदी', english: 'Hindi', glyph: 'अ', flag: '🇮🇳' },
    { code: 'te', bcp47: 'te-IN', name: 'తెలుగు', english: 'Telugu', glyph: 'అ', flag: '🇮🇳' },
    { code: 'ta', bcp47: 'ta-IN', name: 'தமிழ்', english: 'Tamil', glyph: 'அ', flag: '🇮🇳' },
    { code: 'mr', bcp47: 'mr-IN', name: 'मराठी', english: 'Marathi', glyph: 'म', flag: '🇮🇳' },
    { code: 'bn', bcp47: 'bn-IN', name: 'বাংলা', english: 'Bengali', glyph: 'অ', flag: '🇮🇳' },
    { code: 'en', bcp47: 'en-IN', name: 'English', english: 'English', glyph: 'A', flag: '🇬🇧' },
  ];

  // Spoken prompts. {text}, {n}, {item} are filled at runtime.
  const PROMPTS = {
    en: {
      aboutYou: 'Optional: tap woman or man, and whether you can read.',
      enterPhone: 'Enter your phone number.',
      pickWard: 'Choose your ward.',
      tapToSpeak: 'Tap the mic and speak your need.',
      gotIt: 'Got it. You said: {text}.',
      pressTick: 'Press the tick to send, or the arrows to record again.',
      sent: 'Sent. Thank you. {n} people have raised this need.',
      didNotHear: 'Sorry, I did not hear you. Please try again.',
      votePrompt: 'Should {item} in ward {n} come first? Say yes or no.',
      voteThanks: 'Thank you. Your vote is counted.',
      noVotes: 'Nothing to vote on right now.',
      updatesIntro: 'Here are the latest updates from your panchayat.',
      noUpdates: 'No updates yet.',
      ivrWelcome: 'Namaste. Welcome to Voice Gram Sabha. After the beep, speak your need.',
      ivrPress: 'Press 1 to send. Press 2 to record again.',
      ivrBye: 'Thank you. We will call you back with updates.',
    },
    hi: {
      aboutYou: 'चाहें तो बताइए: महिला या पुरुष, और क्या आप पढ़ सकते हैं।',
      enterPhone: 'अपना फ़ोन नंबर डालिए।',
      pickWard: 'अपना वार्ड चुनिए।',
      tapToSpeak: 'माइक दबाइए और अपनी बात बोलिए।',
      gotIt: 'समझ गए। आपने कहा: {text}।',
      pressTick: 'भेजने के लिए सही का निशान दबाइए, दोबारा बोलने के लिए घूमता तीर दबाइए।',
      sent: 'भेज दिया। धन्यवाद। यह बात {n} लोगों ने उठाई है।',
      didNotHear: 'माफ़ कीजिए, सुनाई नहीं दिया। फिर से बोलिए।',
      votePrompt: 'क्या वार्ड {n} में {item} को पहले रखें? हाँ या ना बोलिए।',
      voteThanks: 'धन्यवाद। आपका वोट गिन लिया गया।',
      noVotes: 'अभी कोई वोट नहीं है।',
      updatesIntro: 'आपकी पंचायत की ताज़ा खबर सुनिए।',
      noUpdates: 'अभी कोई खबर नहीं।',
      ivrWelcome: 'नमस्ते। वॉइस ग्राम सभा में आपका स्वागत है। बीप के बाद अपनी बात बोलिए।',
      ivrPress: 'भेजने के लिए 1 दबाइए। दोबारा बोलने के लिए 2 दबाइए।',
      ivrBye: 'धन्यवाद। काम की खबर के लिए हम आपको वापस फ़ोन करेंगे।',
    },
    te: {
      aboutYou: 'కావాలంటే చెప్పండి: మహిళ లేదా పురుషుడు, మీరు చదవగలరా.',
      enterPhone: 'మీ ఫోన్ నంబర్ ఇవ్వండి.',
      pickWard: 'మీ వార్డు ఎంచుకోండి.',
      tapToSpeak: 'మైక్ నొక్కి మీ సమస్య చెప్పండి.',
      gotIt: 'అర్థమైంది. మీరు చెప్పింది: {text}.',
      pressTick: 'పంపడానికి టిక్ నొక్కండి, మళ్ళీ చెప్పడానికి తిరిగే బాణం నొక్కండి.',
      sent: 'పంపించాం. ధన్యవాదాలు. ఈ సమస్యను {n} మంది చెప్పారు.',
      didNotHear: 'క్షమించండి, వినిపించలేదు. మళ్ళీ చెప్పండి.',
      votePrompt: 'వార్డు {n} లో {item} ముందుగా చేయాలా? అవును లేదా కాదు అని చెప్పండి.',
      voteThanks: 'ధన్యవాదాలు. మీ ఓటు లెక్కించాం.',
      noVotes: 'ప్రస్తుతం ఓటింగ్ ఏమీ లేదు.',
      updatesIntro: 'మీ పంచాయతీ తాజా సమాచారం వినండి.',
      noUpdates: 'ఇంకా సమాచారం లేదు.',
      ivrWelcome: 'నమస్తే. వాయిస్ గ్రామ సభకు స్వాగతం. బీప్ తర్వాత మీ సమస్య చెప్పండి.',
      ivrPress: 'పంపడానికి 1 నొక్కండి. మళ్ళీ చెప్పడానికి 2 నొక్కండి.',
      ivrBye: 'ధన్యవాదాలు. సమాచారం కోసం మేము మళ్ళీ ఫోన్ చేస్తాం.',
    },
    ta: {
      aboutYou: 'விரும்பினால் சொல்லுங்கள்: பெண்ணா ஆணா, படிக்கத் தெரியுமா.',
      enterPhone: 'உங்கள் தொலைபேசி எண்ணை உள்ளிடுங்கள்.',
      pickWard: 'உங்கள் வார்டைத் தேர்ந்தெடுங்கள்.',
      tapToSpeak: 'மைக்கை அழுத்தி உங்கள் தேவையைச் சொல்லுங்கள்.',
      gotIt: 'புரிந்தது. நீங்கள் சொன்னது: {text}.',
      pressTick: 'அனுப்ப டிக் அழுத்துங்கள், மீண்டும் சொல்ல சுழலும் அம்பை அழுத்துங்கள்.',
      sent: 'அனுப்பப்பட்டது. நன்றி. இதை {n} பேர் தெரிவித்துள்ளனர்.',
      didNotHear: 'மன்னிக்கவும், கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.',
      votePrompt: 'வார்டு {n} இல் {item} முதலில் செய்யலாமா? ஆம் அல்லது இல்லை என்று சொல்லுங்கள்.',
      voteThanks: 'நன்றி. உங்கள் வாக்கு எண்ணப்பட்டது.',
      noVotes: 'இப்போது வாக்களிக்க எதுவும் இல்லை.',
      updatesIntro: 'உங்கள் பஞ்சாயத்தின் புதிய தகவல்கள்.',
      noUpdates: 'இன்னும் தகவல் இல்லை.',
      ivrWelcome: 'வணக்கம். வாய்ஸ் கிராம சபைக்கு வரவேற்கிறோம். பீப் ஒலிக்குப் பிறகு உங்கள் தேவையைச் சொல்லுங்கள்.',
      ivrPress: 'அனுப்ப 1 அழுத்துங்கள். மீண்டும் சொல்ல 2 அழுத்துங்கள்.',
      ivrBye: 'நன்றி. தகவலுக்காக நாங்கள் மீண்டும் அழைப்போம்.',
    },
    mr: {
      aboutYou: 'हवे असल्यास सांगा: महिला की पुरुष, आणि तुम्हाला वाचता येते का.',
      enterPhone: 'तुमचा फोन नंबर टाका.',
      pickWard: 'तुमचा वार्ड निवडा.',
      tapToSpeak: 'माईक दाबा आणि तुमची अडचण सांगा.',
      gotIt: 'समजले. तुम्ही म्हणालात: {text}.',
      pressTick: 'पाठवण्यासाठी बरोबरची खूण दाबा, पुन्हा बोलण्यासाठी फिरणारा बाण दाबा.',
      sent: 'पाठवले. धन्यवाद. ही अडचण {n} लोकांनी मांडली आहे.',
      didNotHear: 'माफ करा, ऐकू आले नाही. पुन्हा सांगा.',
      votePrompt: 'वार्ड {n} मध्ये {item} आधी करावे का? हो किंवा नाही सांगा.',
      voteThanks: 'धन्यवाद. तुमचे मत मोजले गेले.',
      noVotes: 'सध्या मतदान नाही.',
      updatesIntro: 'तुमच्या ग्रामपंचायतीच्या ताज्या बातम्या ऐका.',
      noUpdates: 'अजून बातमी नाही.',
      ivrWelcome: 'नमस्कार. व्हॉइस ग्रामसभेत आपले स्वागत आहे. बीपनंतर तुमची अडचण सांगा.',
      ivrPress: 'पाठवण्यासाठी 1 दाबा. पुन्हा बोलण्यासाठी 2 दाबा.',
      ivrBye: 'धन्यवाद. माहितीसाठी आम्ही तुम्हाला परत फोन करू.',
    },
    bn: {
      aboutYou: 'চাইলে জানান: মহিলা না পুরুষ, আর আপনি পড়তে পারেন কি না।',
      enterPhone: 'আপনার ফোন নম্বর দিন।',
      pickWard: 'আপনার ওয়ার্ড বেছে নিন।',
      tapToSpeak: 'মাইক টিপে আপনার সমস্যা বলুন।',
      gotIt: 'বুঝেছি। আপনি বললেন: {text}।',
      pressTick: 'পাঠাতে টিক চাপুন, আবার বলতে ঘোরানো তীর চাপুন।',
      sent: 'পাঠানো হয়েছে। ধন্যবাদ। এই সমস্যা {n} জন জানিয়েছেন।',
      didNotHear: 'দুঃখিত, শুনতে পাইনি। আবার বলুন।',
      votePrompt: 'ওয়ার্ড {n}-এ {item} কি আগে হবে? হ্যাঁ বা না বলুন।',
      voteThanks: 'ধন্যবাদ। আপনার ভোট গোনা হয়েছে।',
      noVotes: 'এখন কোনো ভোট নেই।',
      updatesIntro: 'আপনার পঞ্চায়েতের সর্বশেষ খবর শুনুন।',
      noUpdates: 'এখনও কোনো খবর নেই।',
      ivrWelcome: 'নমস্কার। ভয়েস গ্রাম সভায় স্বাগত। বিপের পরে আপনার সমস্যা বলুন।',
      ivrPress: 'পাঠাতে 1 টিপুন। আবার বলতে 2 টিপুন।',
      ivrBye: 'ধন্যবাদ। খবর জানাতে আমরা আবার ফোন করব।',
    },
  };

  // What an issue group is "about", as a short action phrase per language.
  const ITEMS = {
    handpump: { icon: '🚰', en: 'handpump repair', hi: 'हैंडपंप की मरम्मत', te: 'బోరు పంపు మరమ్మతు', ta: 'கை பம்பு பழுது நீக்கம்', mr: 'हातपंप दुरुस्ती', bn: 'হ্যান্ডপাম্প মেরামত' },
    tank: { icon: '🛢️', en: 'water tank cleaning', hi: 'पानी की टंकी की सफाई', te: 'నీటి ట్యాంక్ శుభ్రత', ta: 'தண்ணீர் தொட்டி சுத்தம்', mr: 'पाण्याच्या टाकीची स्वच्छता', bn: 'জলের ট্যাঙ্ক পরিষ্কার' },
    water: { icon: '💧', en: 'drinking water supply', hi: 'पीने के पानी की व्यवस्था', te: 'తాగునీటి సరఫరా', ta: 'குடிநீர் வழங்கல்', mr: 'पिण्याच्या पाण्याची सोय', bn: 'পানীয় জলের ব্যবস্থা' },
    road: { icon: '🛣️', en: 'road repair', hi: 'सड़क की मरम्मत', te: 'రోడ్డు మరమ్మతు', ta: 'சாலை சீரமைப்பு', mr: 'रस्ता दुरुस्ती', bn: 'রাস্তা মেরামত' },
    drain: { icon: '🕳️', en: 'drain cleaning', hi: 'नाली की सफाई', te: 'మురుగు కాలువ శుభ్రత', ta: 'கால்வாய் சுத்தம்', mr: 'गटार सफाई', bn: 'নর্দমা পরিষ্কার' },
    streetlight: { icon: '💡', en: 'street light repair', hi: 'स्ट्रीट लाइट की मरम्मत', te: 'వీధి దీపాల మరమ్మతు', ta: 'தெரு விளக்கு பழுது நீக்கம்', mr: 'पथदिवे दुरुस्ती', bn: 'রাস্তার আলো মেরামত' },
    pension: { icon: '👵', en: 'pension payments', hi: 'पेंशन का भुगतान', te: 'పింఛన్ చెల్లింపు', ta: 'ஓய்வூதியம் வழங்கல்', mr: 'पेन्शन वाटप', bn: 'পেনশন প্রদান' },
    ration: { icon: '🌾', en: 'ration shop and cards', hi: 'राशन दुकान और कार्ड', te: 'రేషన్ షాపు, కార్డులు', ta: 'ரேஷன் கடை மற்றும் அட்டை', mr: 'रेशन दुकान व कार्ड', bn: 'রেশন দোকান ও কার্ড' },
    clinic: { icon: '🏥', en: 'doctor and medicines at the health centre', hi: 'स्वास्थ्य केंद्र में डॉक्टर और दवा', te: 'ఆరోగ్య కేంద్రంలో డాక్టర్, మందులు', ta: 'சுகாதார நிலையத்தில் மருத்துவர், மருந்து', mr: 'आरोग्य केंद्रात डॉक्टर व औषधे', bn: 'স্বাস্থ্যকেন্দ্রে ডাক্তার ও ওষুধ' },
    other: { icon: '📌', en: 'this issue', hi: 'यह काम', te: 'ఈ సమస్య', ta: 'இந்த பிரச்சினை', mr: 'हे काम', bn: 'এই সমস্যা' },
  };

  // Ready-made status messages an official can post without any API key.
  const STATUS = {
    approved: { icon: '✅', en: 'Approved. Work starts Monday.', hi: 'मंज़ूर। काम सोमवार से शुरू होगा।', te: 'ఆమోదించారు. సోమవారం పని మొదలవుతుంది.', ta: 'ஒப்புதல் கிடைத்தது. திங்கள் முதல் வேலை தொடங்கும்.', mr: 'मंजूर. सोमवारपासून काम सुरू होईल.', bn: 'অনুমোদিত। সোমবার থেকে কাজ শুরু হবে।' },
    inspection: { icon: '🔍', en: 'An officer will visit this week.', hi: 'इस हफ्ते अधिकारी जाँच के लिए आएँगे।', te: 'ఈ వారం అధికారి పరిశీలనకు వస్తారు.', ta: 'இந்த வாரம் அதிகாரி ஆய்வுக்கு வருவார்.', mr: 'या आठवड्यात अधिकारी पाहणीसाठी येतील.', bn: 'এই সপ্তাহে আধিকারিক পরিদর্শনে আসবেন।' },
    agenda: { icon: '🗓️', en: 'It will be discussed in the next Gram Sabha.', hi: 'अगली ग्राम सभा में इस पर चर्चा होगी।', te: 'తదుపరి గ్రామ సభలో దీనిపై చర్చిస్తాం.', ta: 'அடுத்த கிராம சபையில் இது விவாதிக்கப்படும்.', mr: 'पुढील ग्रामसभेत यावर चर्चा होईल.', bn: 'পরের গ্রাম সভায় এ নিয়ে আলোচনা হবে।' },
    forwarded: { icon: '📨', en: 'Sent to the block office for funds.', hi: 'पैसे के लिए ब्लॉक कार्यालय भेजा गया है।', te: 'నిధుల కోసం మండల కార్యాలయానికి పంపించాం.', ta: 'நிதிக்காக ஒன்றிய அலுவலகத்துக்கு அனுப்பப்பட்டது.', mr: 'निधीसाठी पंचायत समितीकडे पाठवले आहे.', bn: 'টাকার জন্য ব্লক অফিসে পাঠানো হয়েছে।' },
    inprogress: { icon: '🚧', en: 'Work has started.', hi: 'काम शुरू हो गया है।', te: 'పని మొదలైంది.', ta: 'வேலை தொடங்கிவிட்டது.', mr: 'काम सुरू झाले आहे.', bn: 'কাজ শুরু হয়েছে।' },
    done: { icon: '🎉', en: 'Work is complete. Thank you for raising it.', hi: 'काम पूरा हो गया। आवाज़ उठाने के लिए धन्यवाद।', te: 'పని పూర్తయింది. సమస్య చెప్పినందుకు ధన్యవాదాలు.', ta: 'வேலை முடிந்தது. தெரிவித்ததற்கு நன்றி.', mr: 'काम पूर्ण झाले. प्रश्न मांडल्याबद्दल धन्यवाद.', bn: 'কাজ শেষ হয়েছে। জানানোর জন্য ধন্যবাদ।' },
  };

  // Bottom navigation labels (one word each).
  const TABS = {
    en: { speak: 'Speak', vote: 'Vote', news: 'News', call: 'Call' },
    hi: { speak: 'बोलें', vote: 'वोट', news: 'खबर', call: 'कॉल' },
    te: { speak: 'చెప్పండి', vote: 'ఓటు', news: 'వార్తలు', call: 'కాల్' },
    ta: { speak: 'பேசு', vote: 'வாக்கு', news: 'செய்தி', call: 'அழை' },
    mr: { speak: 'बोला', vote: 'मत', news: 'बातमी', call: 'कॉल' },
    bn: { speak: 'বলুন', vote: 'ভোট', news: 'খবর', call: 'কল' },
  };

  // Illustrated topic chips: tapping one fills in a typical request the villager can confirm or re-record.
  const CHIPS = ['handpump', 'road', 'pension', 'ration', 'clinic', 'drain'];
  const CHIP_PHRASES = {
    handpump: { en: 'The handpump in our ward is broken', hi: 'हमारे वार्ड का हैंडपंप खराब है', te: 'మా వార్డులో బోరు పంపు పాడైపోయింది', ta: 'எங்கள் வார்டில் கை பம்பு பழுதாகிவிட்டது', mr: 'आमच्या वार्डातील हातपंप खराब आहे', bn: 'আমাদের ওয়ার্ডের নলকূপ নষ্ট' },
    road: { en: 'The road has big potholes', hi: 'सड़क में बड़े गड्ढे हैं', te: 'రోడ్డు మీద పెద్ద గుంతలు ఉన్నాయి', ta: 'சாலையில் பெரிய பள்ளங்கள் உள்ளன', mr: 'रस्त्यावर मोठे खड्डे आहेत', bn: 'রাস্তায় বড় বড় গর্ত' },
    pension: { en: 'My old-age pension has not come for months', hi: 'कई महीनों से पेंशन नहीं आई', te: 'చాలా నెలలుగా పింఛన్ రాలేదు', ta: 'பல மாதங்களாக ஓய்வூதியம் வரவில்லை', mr: 'अनेक महिने पेन्शन मिळाली नाही', bn: 'কয়েক মাস ধরে পেনশন পাইনি' },
    ration: { en: 'We did not get our ration this month', hi: 'इस महीने राशन नहीं मिला', te: 'ఈ నెల రేషన్ రాలేదు', ta: 'இந்த மாதம் ரேஷன் கிடைக்கவில்லை', mr: 'या महिन्यात रेशन मिळाले नाही', bn: 'এই মাসে রেশন পাইনি' },
    clinic: { en: 'There is no doctor at the health centre', hi: 'स्वास्थ्य केंद्र में डॉक्टर नहीं है', te: 'ఆరోగ్య కేంద్రంలో డాక్టర్ లేరు', ta: 'சுகாதார நிலையத்தில் மருத்துவர் இல்லை', mr: 'आरोग्य केंद्रात डॉक्टर नाहीत', bn: 'স্বাস্থ্যকেন্দ্রে ডাক্তার নেই' },
    drain: { en: 'The drain is blocked and overflowing', hi: 'नाली जाम है और गंदा पानी बह रहा है', te: 'మురుగు కాలువ నిండిపోయింది', ta: 'சாக்கடை அடைத்து வழிகிறது', mr: 'गटार तुंबले आहे', bn: 'নর্দমা বন্ধ হয়ে উপচে পড়ছে' },
  };

  const WARD_WORD = { en: 'Ward', hi: 'वार्ड', te: 'వార్డు', ta: 'வார்டு', mr: 'वार्ड', bn: 'ওয়ার্ড' };

  // Spoken yes / no words accepted for voice voting, across languages.
  const YES = ['yes', 'yeah', 'yep', 'ok', 'okay', 'haan', 'han', 'ha', 'ji', 'हाँ', 'हां', 'जी', 'हो', 'होय', 'avunu', 'అవును', 'ఔను', 'సరే', 'aam', 'ஆம்', 'ஆமாம்', 'சரி', 'হ্যাঁ', 'হ্যা', 'হাঁ', 'হুম'];
  const NO = ['no', 'nope', 'nahi', 'nahin', 'na', 'नहीं', 'नही', 'ना', 'नको', 'नाही', 'ledu', 'kaadu', 'లేదు', 'కాదు', 'వద్దు', 'illai', 'இல்லை', 'வேண்டாம்', 'না', 'নাহ'];

  function fill(template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ''));
  }

  function prompt(lang, key, vars) {
    const pack = PROMPTS[lang] || PROMPTS.en;
    return fill(pack[key] || PROMPTS.en[key], vars);
  }

  function itemLabel(object, lang) {
    const item = ITEMS[object] || ITEMS.other;
    return item[lang] || item.en;
  }

  function statusText(statusKey, lang) {
    const s = STATUS[statusKey];
    return s ? s[lang] || s.en : '';
  }

  /** Detect a spoken yes/no answer. Returns 'yes' | 'no' | null. */
  function parseYesNo(transcript) {
    const words = String(transcript || '').toLowerCase().replace(/[.,!?।]/g, ' ').split(/\s+/).filter(Boolean);
    for (const w of words) {
      if (NO.includes(w)) return 'no';
      if (YES.includes(w)) return 'yes';
    }
    return null;
  }

  function langInfo(code) {
    return LANGS.find((l) => l.code === code) || LANGS[LANGS.length - 1];
  }

  const I18N = { LANGS, PROMPTS, ITEMS, STATUS, WARD_WORD, TABS, CHIPS, CHIP_PHRASES, fill, prompt, itemLabel, statusText, parseYesNo, langInfo };
  if (typeof module !== 'undefined' && module.exports) module.exports = I18N;
  else root.I18N = I18N;
})(typeof self !== 'undefined' ? self : this);
