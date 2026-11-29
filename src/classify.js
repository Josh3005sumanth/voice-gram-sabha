'use strict';
/*
 * Keyword classifier: always runs, needs no network and no key (docs/06 §4).
 * Reads a transcript in Telugu, Hindi or English (native script or
 * romanised) and returns topic, object, ward, urgency, a short English
 * summary, a confidence score and ranked candidates for the review queue.
 * The optional LLM (src/ai.js) only refines this result later.
 */
const { OBJECTS } = require('../shared/catalog');

// Words that point at each issue object. Strong words count double.
const LEXICON = {
  handpump: { strong: ['handpump', 'hand pump', 'hand-pump', 'हैंडपंप', 'हैंड पंप', 'हैण्डपम्प', 'नलकूप', 'చేతి పంపు', 'చేతిపంపు', 'పంపు', 'బోరు పంపు'], weak: ['borewell', 'bore', 'बोरवेल', 'బోరు', 'బోర్'] },
  water: { strong: ['drinking water', 'water supply', 'पीने का पानी', 'पेयजल', 'తాగునీరు', 'తాగు నీరు', 'మంచినీరు', 'మంచి నీళ్లు'], weak: ['water', 'pani', 'paani', 'tap', 'पानी', 'नल', 'नीर', 'కుళాయి', 'నీళ్ళు', 'నీళ్లు', 'నీరు', 'tank', 'टंकी', 'ట్యాంక్'] },
  streetlight: { strong: ['street light', 'streetlight', 'street-light', 'स्ट्रीट लाइट', 'खंभे की बत्ती', 'వీధి దీపాలు', 'వీధి దీపం', 'వీధిలైట్లు', 'స్ట్రీట్ లైట్'], weak: ['light', 'lights', 'bulb', 'बत्ती', 'लाइट', 'దీపాలు', 'లైట్లు', 'లైట్', 'చీకటి', 'अंधेरा', 'dark'] },
  electricity: { strong: ['live wire', 'power cut', 'electricity', 'current', 'transformer', 'बिजली', 'ट्रांसफार्मर', 'కరెంటు', 'కరెంట్', 'విద్యుత్', 'ట్రాన్స్‌ఫార్మర్'], weak: ['power', 'wire', 'तार', 'వైరు', 'తీగ'] },
  drain: { strong: ['drain', 'gutter', 'sewage', 'nala', 'nali', 'नाली', 'नाला', 'गटर', 'मुरुगु', 'మురుగు', 'కాలువ', 'డ్రైనేజీ'], weak: ['stagnant', 'overflow', 'mosquito', 'mosquitoes', 'smell', 'मच्छर', 'बदबू', 'దోమలు', 'నిలుస్తున్నాయి', 'వాసన', 'నిలిచిపోయింది'] },
  garbage: { strong: ['garbage', 'trash', 'waste', 'कचरा', 'कूड़ा', 'చెత్త'], weak: ['dirty', 'गंदगी', 'మురికి'] },
  road: { strong: ['road', 'pothole', 'potholes', 'sadak', 'सड़क', 'सडक', 'गड्ढे', 'గుంతలు', 'రోడ్డు', 'రోడ్', 'రహదారి'], weak: ['street', 'path', 'bridge', 'culvert', 'mud', 'रास्ता', 'कीचड़', 'దారి', 'బురద', 'వంతెన'] },
  pension: { strong: ['pension', 'old age', 'old-age', 'widow', 'पेंशन', 'पेन्शन', 'विधवा', 'వృద్ధాప్య', 'పింఛను', 'పింఛన్', 'పెన్షన్', 'వితంతు'], weak: ['aasara', 'ఆసరా', 'भत्ता'] },
  ration: { strong: ['ration', 'pds', 'ration card', 'fair price', 'राशन', 'रेशन', 'కోటా', 'రేషన్'], weak: ['rice', 'dealer', 'चावल', 'బియ్యం', 'దుకాణం', 'दुकान'] },
  clinic: { strong: ['doctor', 'hospital', 'phc', 'health centre', 'health center', 'ambulance', 'nurse', 'डॉक्टर', 'अस्पताल', 'एम्बुलेंस', 'దవాఖానా', 'ఆసుపత్రి', 'డాక్టర్', 'ఆరోగ్య కేంద్రం'], weak: ['medicine', 'fever', 'sick', 'asha', 'दवा', 'दवाई', 'बुखार', 'बीमार', 'మందులు', 'జ్వరం', 'ఆరోగ్యం'] },
  anganwadi: { strong: ['anganwadi', 'aanganwadi', 'आंगनवाड़ी', 'आँगनवाड़ी', 'అంగన్‌వాడీ', 'అంగన్వాడీ', 'అంగన్ వాడీ'], weak: ['children food', 'midday', 'बच्चों', 'పిల్లల'] },
  school: { strong: ['school', 'teacher', 'स्कूल', 'विद्यालय', 'शिक्षक', 'బడి', 'పాఠశాల', 'స్కూల్', 'టీచర్'], weak: ['class', 'students', 'కాలేజీ'] },
  mgnrega: { strong: ['mgnrega', 'nrega', 'job card', 'मनरेगा', 'नरेगा', 'जॉब कार्ड', 'ఉపాధి', 'ఉపాధి హామీ', 'జాబ్ కార్డు'], weak: ['wages', 'मजदूरी', 'కూలి డబ్బులు'] },
  housing: { strong: ['house', 'housing', 'awas', 'आवास', 'मकान', 'ఇల్లు', 'ఇళ్ల', 'ఇందిరమ్మ', 'గృహ'], weak: ['roof', 'छत', 'పైకప్పు'] },
};

const SAFETY = ['live wire', 'electric shock', 'shock', 'contaminated', 'snake', 'snakebite', 'child fell', 'collapsed', 'fire', 'dying', 'dangerous', 'danger', 'accident', 'accidents', 'zigzag', 'zig-zag', 'guardrail', 'guard rail', 'guardrails', 'crash barrier', 'crash barriers', 'करंट', 'सांप', 'गंदा पानी', 'बिजली का तार', 'खतरनाक', 'दुर्घटना', 'रेलिंग', 'కరెంటు షాక్', 'పాము', 'కలుషిత', 'తీగ తెగి', 'కూలిపోయింది', 'ప్రమాదం', 'ప్రమాద', 'జిగ్జాగ్', 'జిగ్‌జాగ్', 'గార్డు', 'రేలింగ్'];
// Farm water is its own topic. These words are not drinking water and not a handpump.
const FARM_STRONG = ['irrigation', 'irrigate', 'agriculture', 'farming', 'farmland', 'crops', 'crop', 'canal', 'సాగు', 'వ్యవసాయ', 'పంటలు', 'పంట', 'खेती', 'सिंचाई', 'नहर', 'फसल', 'खेत'];
const WATER_WORKS = ['borewell', 'bore well', 'bore-well', 'बोरवेल', 'బోరు', 'బోర్', 'కాలువ', 'canal', 'नहर'];
const DRY = ['dry', 'drying', 'dried', 'ఎండ', 'सूख', 'सूखी'];
const SEWAGE = ['drain', 'gutter', 'sewage', 'nala', 'nali', 'नाली', 'नाला', 'गटर', 'మురుగు'];
const GUARD_WORDS = ['guardrail', 'guard rail', 'guardrails', 'crash barrier', 'crash barriers', 'railing', 'railings', 'గార్డు', 'రేలింగ్', 'रेलिंग'];
const ROAD_WORDS = ['road', 'roads', 'pothole', 'potholes', 'రోడ్డు', 'రోడ్', 'రహదారి', 'सड़क', 'सडक'];
const URGENT = ['urgent', 'emergency', 'two months', 'months', 'pregnant', 'elderly', 'women walk', 'far for water', 'drying', 'dried', 'तुरंत', 'जल्दी', 'महीने', 'महीनों', 'गर्भवती', 'सूख', 'అత్యవసర', 'నెలలుగా', 'నెలల నుంచి', 'దూరం', 'గర్భిణీ', 'వృద్ధులు', 'ఎండ'];
const MODERATE = ['children', 'school', 'night', 'weeks', 'days', 'mosquito', 'बच्चे', 'रात', 'हफ्ते', 'దోమలు', 'పిల్లలు', 'రాత్రి', 'వారాలు', 'రోజులు'];
const BASE_URGENCY = { water: 'high', irrigation: 'medium', health: 'high', power: 'medium', sanitation: 'medium', roads: 'medium', pension: 'medium', ration: 'medium', education: 'medium', work: 'medium', housing: 'low', other: 'low' };

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3, char: 4, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'ఒకటి': 1, 'ఒకటో': 1, 'రెండు': 2, 'రెండో': 2, 'మూడు': 3, 'మూడో': 3, 'నాలుగు': 4, 'నాలుగో': 4 };
const DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9, '౦': 0, '౧': 1, '౨': 2, '౩': 3, '౪': 4, '౫': 5, '౬': 6, '౭': 7, '౮': 8, '౯': 9 };

function normalise(text) {
  return String(text || '').toLowerCase().replace(/[०-९౦-౯]/g, (d) => String(DIGITS[d])).replace(/[“”"'.,!?।]/g, ' ').replace(/\s+/g, ' ').trim();
}
const hits = (text, words) => words.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);

function irrigationScore(text) {
  const strong = hits(text, FARM_STRONG);
  const works = hits(text, WATER_WORKS);
  const dry = hits(text, DRY);
  const sewage = hits(text, SEWAGE);
  if (sewage && !strong) return 0;
  if (strong) return strong * 3 + works + dry;
  if (works && dry) return 3 + works;
  return 0;
}

/** Score every object; returns candidates sorted by score with a 0..1 share. */
function candidates(text) {
  const scored = [];
  for (const [key, lex] of Object.entries(LEXICON)) {
    const s = hits(text, lex.strong) * 3 + hits(text, lex.weak);
    if (s > 0) scored.push({ object: key, score: s });
  }
  const farm = irrigationScore(text);
  const handpumpSaid = hits(text, LEXICON.handpump.strong) > 0;
  if (farm && !handpumpSaid) {
    scored.push({ object: 'irrigation', score: farm });
    for (const c of scored) {
      if (c.object === 'water' || c.object === 'handpump' || c.object === 'drain') c.score = 0;
    }
  }
  const kept = scored.filter((c) => c.score > 0);
  // "water" is a weak, generic signal when a specific water object is present.
  const hp = kept.find((c) => c.object === 'handpump');
  const w = kept.find((c) => c.object === 'water');
  if (hp && w) w.score = Math.max(1, w.score - 2);
  kept.sort((a, b) => b.score - a.score);
  const total = kept.reduce((n, c) => n + c.score, 0) || 1;
  return kept.map((c) => ({ ...c, topic: OBJECTS[c.object].topic, share: Math.round((c.score / total) * 100) / 100 }));
}

function detectAsks(text, object) {
  const asks = [];
  if (object === 'road' && hits(text, ROAD_WORDS)) {
    asks.push({ key: 'repair', en: 'repair the road', te: 'రోడ్డు మరమ్మతు', hi: 'सड़क की मरम्मत' });
  }
  if (hits(text, GUARD_WORDS)) {
    asks.push({ key: 'guardrail', en: 'guardrails on the bends', te: 'మలుపులకు గార్డు రేలింగ్', hi: 'मोड़ों पर रेलिंग' });
  }
  return asks;
}

const BOTH_ROAD = {
  en: 'The road needs repair and guardrails on the bends',
  te: 'రోడ్డు మరమ్మతు కావాలి, మలుపులకు గార్డు రేలింగ్ కావాలి',
  hi: 'सड़क की मरम्मत और मोड़ों पर रेलिंग चाहिए',
};

function needLine(object, asks) {
  if ((asks || []).some((a) => a.key === 'guardrail') && (asks || []).some((a) => a.key === 'repair')) return { ...BOTH_ROAD };
  return { ...(OBJECTS[object] || OBJECTS.other).need };
}

function detectWard(text, fallback) {
  const m = text.match(/(?:ward|वार्ड|वॉर्ड|వార్డు|వార్డ్)\s*(?:no|number|नंबर|నంబర్)?\s*(\d{1,2}|[^\s]+)/i);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].replace(/లో$/, '')];
    if (n >= 1 && n <= 30) return { ward: n, said: true };
  }
  const t = text.match(/(\d{1,2}|[^\s]+)\s*(?:వ|వ\s)?\s*(?:వార్డు|వార్డ్)/);
  if (t) {
    const n = /^\d+$/.test(t[1]) ? Number(t[1]) : NUMBER_WORDS[t[1]];
    if (n >= 1 && n <= 30) return { ward: n, said: true };
  }
  const f = Number(fallback);
  return { ward: f >= 1 ? f : 1, said: false };
}

function detectUrgency(text, topic) {
  if (hits(text, SAFETY) > 0) return { urgency: 'high', safety: true };
  let level = { low: 0, medium: 1, high: 2 }[BASE_URGENCY[topic] || 'low'];
  if (hits(text, URGENT) > 0) level += 1;
  else if (hits(text, MODERATE) > 0 && level === 0) level = 1;
  return { urgency: ['low', 'medium', 'high'][Math.min(2, level)], safety: false };
}

/**
 * @param {string} transcript what the villager said
 * @param {{ward?: number, translation?: string, lang?: string}} ctx
 */
function classify(transcript, ctx = {}) {
  const text = normalise(`${transcript || ''} ${ctx.translation || ''}`);
  const cands = text ? candidates(text) : [];
  const best = cands[0];
  const object = best ? best.object : 'other';
  const topic = OBJECTS[object].topic;
  const { ward, said } = detectWard(text, ctx.ward);
  const { urgency, safety } = detectUrgency(text, topic);
  let confidence;
  if (!text) confidence = 0.12;
  else if (!best) confidence = 0.3;
  else {
    const margin = best.score - (cands[1] ? cands[1].score : 0);
    confidence = Math.min(0.96, 0.5 + 0.1 * best.score + 0.06 * margin);
    if (cands[1] && margin <= 1) confidence = Math.min(confidence, 0.48 + 0.03 * margin);
  }
  confidence = Math.round(confidence * 100) / 100;
  const asks = detectAsks(text, object);
  const title = OBJECTS[object].title.en;
  const heard = needLine(object, asks);
  const summary = !best && !asks.length ? `Need recorded for Ward ${ward}` : `${heard.en}, Ward ${ward}`;
  return { topic, object, ward, wardSaid: said, urgency, safety, confidence, summary, title, asks, need: heard, candidates: cands.slice(0, 3), engine: 'keywords' };
}

/** Two different topics in one utterance, each with its own excerpt.
 *  A landmark inside one sentence ("the road to school") stays one need.
 *  A second sentence, or "and" between two topics, becomes two requests. */
function splitNeeds(transcript, ctx = {}) {
  const raw = String(transcript || '').trim();
  if (!raw) return [];
  const bits = raw.split(/\s*(?:[।.!?]|(?:\band\b)|(?:మరియు)|(?:और))\s*/i).map((s) => s.trim()).filter((s) => s.length > 3);
  if (bits.length < 2) return [];
  const tagged = bits.map((b) => {
    const scored = candidates(normalise(b)).filter((c) => c.score >= 3);
    return { b, top: scored[0] || null };
  });
  const tops = [];
  for (const t of tagged) {
    if (!t.top) continue;
    if (!tops.some((x) => x.topic === t.top.topic)) tops.push(t.top);
  }
  if (tops.length < 2) return [];
  return tops.slice(0, 2).map((part) => {
    const mine = tagged.filter((t) => (t.top && t.top.topic === part.topic) || (!t.top && part.topic === 'roads' && hits(normalise(t.b), GUARD_WORDS) > 0));
    const excerpt = mine.map((t) => t.b).join('. ') || raw;
    const c = classify(excerpt, ctx);
    return { ...c, object: part.object, topic: part.topic, excerpt };
  });
}

module.exports = { classify, candidates, normalise, detectWard, detectUrgency, splitNeeds, LEXICON };
