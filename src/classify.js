'use strict';
/*
 * Offline classifier: works with NO API key.
 * Reads a transcript in Hindi, Telugu, Tamil, Marathi, Bengali or English
 * (native script or romanised) and extracts topic, issue object, ward,
 * urgency, a one-line English summary and a keyword-based English gist.
 */

const TOPICS = ['water', 'roads', 'pension', 'ration', 'health', 'other'];

// Each "object" is a concrete thing villagers complain about. It decides the
// topic and is the main key used to group similar requests together.
const OBJECTS = [
  { key: 'handpump', noun: 'Handpump', topic: 'water', label: 'Broken handpump', words: ['handpump', 'hand pump', 'hand-pump', 'borewell', 'bore pump', 'हैंडपंप', 'हैंड पंप', 'हातपंप', 'नलकूप', 'बोरवेल', 'పంపు', 'బోరు', 'பம்பு', 'আলকল', 'নলকূপ', 'হ্যান্ডপাম্প', 'টিউবওয়েল'] },
  { key: 'tank', noun: 'Water tank', topic: 'water', label: 'Dirty water tank', words: ['tank', 'overhead tank', 'टंकी', 'टाकी', 'ట్యాంక్', 'ట్యాంకు', 'தொட்டி', 'ট্যাঙ্ক'] },
  { key: 'drain', noun: 'Drain', topic: 'other', label: 'Blocked drain', words: ['drain', 'gutter', 'sewage', 'nala', 'nali', 'नाली', 'नाला', 'गटार', 'మురుగు', 'కాలువ', 'கால்வாய்', 'சாக்கடை', 'নর্দমা', 'ড্রেন'] },
  { key: 'streetlight', noun: 'Street light', topic: 'other', label: 'Street lights off', words: ['street light', 'streetlight', 'street-light', 'स्ट्रीट लाइट', 'बत्ती', 'पथदिवे', 'దీపాలు', 'లైట్లు', 'விளக்கு', 'রাস্তার আলো', 'বাতি'] },
  { key: 'road', noun: 'Road', topic: 'roads', label: 'Damaged road / potholes', words: ['road', 'pothole', 'potholes', 'sadak', 'kachha', 'pucca', 'bridge', 'culvert', 'सड़क', 'सडक', 'गड्ढे', 'गड्ढा', 'रास्ता', 'रस्ता', 'चिखल', 'రోడ్డు', 'గుంతలు', 'దారి', 'சாலை', 'பள்ளம்', 'பள்ளங்', 'रस्त्या', 'खड्डे', 'রাস্তা', 'গর্ত'] },
  { key: 'pension', noun: 'Pension', topic: 'pension', label: 'Pension not received', words: ['pension', 'widow', 'old age', 'old-age', 'पेंशन', 'पेन्शन', 'विधवा', 'वृद्धावस्था', 'పింఛన్', 'పెన్షన్', 'వృద్ధాప్య', 'వితంతు', 'ஓய்வூதியம்', 'பென்ஷன்', 'விதவை', 'পেনশন', 'ভাতা', 'বিধবা'] },
  { key: 'ration', noun: 'Ration', topic: 'ration', label: 'Ration shop / card problems', words: ['ration', 'pds', 'ration card', 'dealer', 'राशन', 'रेशन', 'कोटा', 'రేషన్', 'బియ్యం', 'ரேஷன்', 'அரிசி', 'রেশন'] },
  { key: 'clinic', noun: 'Health centre', topic: 'health', label: 'Doctor & medicine at health centre', words: ['doctor', 'hospital', 'phc', 'health centre', 'health center', 'medicine', 'ambulance', '108', 'nurse', 'asha', 'pregnant', 'डॉक्टर', 'अस्पताल', 'स्वास्थ्य', 'दवा', 'दवाई', 'दवाखाना', 'आरोग्य', 'एम्बुलेंस', 'డాక్టర్', 'ఆసుపత్రి', 'ఆరోగ్య', 'మందులు', 'దవాఖానా', 'மருத்துவர்', 'மருத்துவமனை', 'மருந்து', 'ডাক্তার', 'হাসপাতাল', 'ওষুধ'] },
  { key: 'water', noun: 'Drinking water', topic: 'water', label: 'Drinking water shortage', words: ['water', 'pani', 'paani', 'tap', 'पानी', 'पाणी', 'नल', 'కుళాయి', 'నీళ్ళు', 'నీళ్లు', 'నీరు', 'తాగునీరు', 'தண்ணீர்', 'குடிநீர்', 'জল', 'পানি'] },
];

const URGENT = ['urgent', 'emergency', 'sick', 'dying', 'accident', 'pregnant', 'ambulance', 'fever', 'pond water', 'तुरंत', 'जल्दी', 'बीमार', 'बुखार', 'आपातकाल', 'दुर्घटना', 'अत्यवसर', 'అత్యవసర', 'జ్వరం', 'ప్రమాదం', 'காய்ச்சல்', 'அவசரம்', 'জরুরি', 'অসুস্থ', 'জ্বর'];
// Softer signals: raise urgency a little, not straight to high.
const MODERATE = ['children', 'mosquito', 'unsafe', 'no money', 'medicine', 'बच्चे', 'तकलीफ', 'मच्छर', 'दवाई', 'పిల్లలు', 'దోమలు', 'భయంగా', 'குழந்தை', 'கொசு', 'মশা', 'শিশু'];
const DURATION = ['months', 'month', 'year', 'weeks', 'महीने', 'महीना', 'साल', 'महिने', 'నెలలు', 'నెలలుగా', 'మాసాలు', 'மாதம்', 'மாதங்கள்', 'মাস', 'বছর'];
const MILD = ['please consider', 'suggestion', 'would be nice', 'if possible', 'सुझाव'];

const PROBLEMS = [
  { en: 'not received', words: ['not received', 'not come', 'not came', 'stopped', 'नहीं आई', 'नहीं आया', 'नहीं मिली', 'नहीं मिला', 'बंद', 'రాలేదు', 'ఆగిపోయింది', 'வரவில்லை', 'বন্ধ', 'পাইনি'] },
  { en: 'broken / not working', words: ['broken', 'not working', 'kharab', 'खराब', 'टूटा', 'टूटी', 'పాడైపోయింది', 'పనిచేయడం లేదు', 'వెలగడం లేదు', 'பழுது', 'வேலை செய்யவில்லை', 'নষ্ট', 'ভাঙা'] },
  { en: 'full of potholes', words: ['pothole', 'गड्ढे', 'गड्ढा', 'గుంతలు', 'பள்ளம்', 'গর্ত', 'खड्डे'] },
  { en: 'dirty / overflowing', words: ['dirty', 'overflowing', 'smell', 'blocked', 'गंदा', 'जाम', 'నిండిపోయింది', 'అశుభ్రం', 'அழுக்கு', 'নোংরা'] },
];

// Village / hamlet names that tell us the ward even if the number isn't said.
const WARD_ALIASES = {
  1: ['ramnagar', 'रामनगर', 'రామనగర్'],
  2: ['kothapet', 'कोठापेट', 'కొత్తపేట'],
  3: ['bazaar line', 'bazar', 'बाज़ार', 'बाजार', 'బజార్'],
  4: ['nehru colony', 'नेहरू कॉलोनी', 'నెహ్రూ కాలనీ'],
};
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4 };
const DIGIT_MAP = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9, '০': 0, '১': 1, '২': 2, '৩': 3, '৪': 4, '৫': 5, '৬': 6, '৭': 7, '৮': 8, '৯': 9, '౦': 0, '౧': 1, '౨': 2, '౩': 3, '౪': 4 };

function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[०-९০-৯౦-౯]/g, (d) => String(DIGIT_MAP[d] ?? d))
    .replace(/\s+/g, ' ')
    .trim();
}

function countHits(text, words) {
  let hits = 0;
  for (const w of words) if (text.includes(w)) hits += 1;
  return hits;
}

function detectObject(text) {
  let best = null;
  for (const obj of OBJECTS) {
    // Generic "water" is a weak signal (e.g. "dirty water from the drain").
    const weight = obj.key === 'water' ? 1 : 2;
    const score = countHits(text, obj.words) * weight;
    if (score > 0 && (!best || score > best.score)) best = { ...obj, score };
  }
  return best || { key: 'other', noun: 'Issue', topic: 'other', label: 'Other issue', score: 0 };
}

function detectWard(text, fallbackWard) {
  const m = text.match(/(?:(?:^|[^a-z])ward|वार्ड|वॉर्ड|వార్డు|వార్డ్|வார்டு|ওয়ার্ড)\s*(?:no\.?|number|नंबर|नं\.?|నంబర్)?\s*(\d{1,2}|[a-zएदोतीचारఒకరెమూనా]+)/i);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
    if (n >= 1 && n <= 20) return n;
  }
  for (const [ward, names] of Object.entries(WARD_ALIASES)) {
    if (names.some((n) => text.includes(n))) return Number(ward);
  }
  const w = Number(fallbackWard);
  return w >= 1 ? w : 1;
}

function detectUrgency(text, topic) {
  let score = 0;
  score += countHits(text, URGENT) * 2;
  score += Math.min(2, countHits(text, MODERATE));
  if (countHits(text, DURATION) > 0) score += 1;
  if (topic === 'water' || topic === 'health') score += 1;
  if (topic === 'other') score -= 1;
  score -= countHits(text, MILD) * 2;
  if (score >= 3) return 'high';
  if (score >= 1) return 'medium';
  return 'low';
}

function detectProblem(text) {
  for (const p of PROBLEMS) if (countHits(text, p.words) > 0) return p.en;
  return null;
}

/** Turn an English sentence into a short one-liner. */
function shorten(sentence, max = 90) {
  const s = String(sentence || '').replace(/\s+/g, ' ').trim();
  const first = s.split(/(?<=[.!?।])\s/)[0];
  return first.length > max ? first.slice(0, max - 1).trimEnd() + '…' : first;
}

/**
 * Classify one request without any network calls.
 * @param {string} transcript - what the villager said (any supported language)
 * @param {{lang?: string, ward?: number, translation?: string}} ctx
 */
function classifyLocal(transcript, ctx = {}) {
  const lang = ctx.lang || 'en';
  const text = normalise(`${transcript} ${ctx.translation || ''}`);
  const object = detectObject(text);
  const ward = detectWard(text, ctx.ward);
  const urgency = detectUrgency(text, object.topic);
  const problem = detectProblem(text);
  const longRunning = countHits(text, DURATION) > 0;
  const gist = `${object.noun} ${problem || 'problem reported'}${longRunning ? ' for months' : ''}`;

  let translation = ctx.translation;
  let translationSource = translation ? 'provided' : 'none';
  if (!translation) {
    if (lang === 'en') {
      translation = String(transcript).trim();
      translationSource = 'original';
    } else {
      // Keyword gist: honest, short, clearly labelled as not a full translation.
      translation = `${gist} (Ward ${ward})`;
      translationSource = 'keyword-gist';
    }
  }

  const summary = lang === 'en' || ctx.translation
    ? shorten(translation)
    : `${gist} in Ward ${ward}`;

  return {
    topic: object.topic,
    object: object.key,
    ward,
    urgency,
    summary,
    translation,
    translationSource,
    engine: 'keywords',
  };
}

module.exports = { TOPICS, OBJECTS, classifyLocal, normalise, detectWard, detectObject, detectUrgency, shorten };
