'use strict';
/*
 * Domain logic that runs with no network and no API key.
 *   language   Telugu, Hindi, English, Hinglish, Tenglish, or mixed script
 *   priority   supporters × severity × overdue (a lens beside the rank formula)
 *   similar    same ward + category + shared words, so votes can consolidate
 *   actions    commitment, owner, and due date pulled out of dictated notes
 *   promises   on-track / overdue / resolved for approved and scheduled work
 */
const { OBJECTS } = require('../shared/catalog');

const DAY = 86400000;
const round1 = (n) => Math.round(n * 10) / 10;
const SEVERITY = { low: 1, medium: 1.5, high: 2 };

const HINGLISH = ['pani', 'paani', 'nahi', 'nahin', 'nahi', 'hai', 'mera', 'meri', 'sadak', 'bijli', 'bijlee', 'nali', 'kharab', 'mandir', 'paani', 'theek', 'karega', 'karo', 'chahiye', 'mahine', 'se'];
const TENGLISH = ['ledu', 'undi', 'kavali', 'chethi', 'cheti', 'panpu', 'roadu', 'gudi', 'wardu', 'nenu', 'maaku', 'ledu', 'chestundi', 'panicheyadam'];

const PLACES = [
  [/temple|గుడి|मंदिर|gudi|hanuman/i, 'temple'],
  [/school|బడి|పాఠశాల|स्कूल|school road/i, 'school'],
  [/market|మార్కెట్|बाज़ार|बजार|bazaar/i, 'market'],
  [/tank|ట్యాంక్|टंकी|borewell|బోరు|बोर/i, 'water tank'],
  [/colony|కాలనీ|कॉलोनी/i, 'colony'],
];

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const OWNERS = [
  [/water\s+(?:department|dept|supply)/i, 'Water department'],
  [/road(?:s)?\s+(?:department|dept)/i, 'Roads department'],
  [/electric(?:ity)?\s+(?:department|dept)/i, 'Electricity department'],
  [/health\s+(?:department|dept)|phc|anm/i, 'Health department'],
  [/sanitation|drain(?:age)?\s+department/i, 'Sanitation'],
  [/panchayat\s+secretary|secretary/i, 'Panchayat secretary'],
  [/sarpanch/i, 'Sarpanch'],
  [/anganwadi/i, 'Anganwadi'],
  [/నీటి\s*విభాగం|जल\s*विभाग/i, 'Water department'],
  [/రోడ్ల\s*విభాగం|सड़क\s*विभाग/i, 'Roads department'],
];

function tokens(s) {
  return new Set(String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
}

function jaccard(a, b) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

function wordHits(text, words) {
  const low = ` ${String(text || '').toLowerCase()} `;
  let n = 0;
  for (const w of words) {
    if (low.includes(` ${w} `) || low.includes(w)) n++;
  }
  return n;
}

/** What script and mix the villager actually used. */
function detectLanguage(text, hinted) {
  const raw = String(text || '');
  const te = (raw.match(/[\u0C00-\u0C7F]/g) || []).length;
  const hi = (raw.match(/[\u0900-\u097F]/g) || []).length;
  const lat = (raw.match(/[A-Za-z]/g) || []).length;
  const scripts = [];
  if (te) scripts.push('Telugu');
  if (hi) scripts.push('Devanagari');
  if (lat) scripts.push('Latin');
  if (!raw.trim() || (te + hi + lat) < 2) {
    return { code: 'none', label: 'No speech caught', scripts, mixed: false, hinted: hinted || null };
  }
  const hint = hinted === 'te' || hinted === 'hi' || hinted === 'en' ? hinted : null;
  if (te > 1 && lat > 2 && hi < 2) return { code: 'tenglish', label: 'Tenglish (Telugu and English)', scripts, mixed: true, hinted: hint };
  if (hi > 1 && lat > 2 && te < 2) return { code: 'hinglish', label: 'Hinglish (Hindi and English)', scripts, mixed: true, hinted: hint };
  if (te > 1 && hi > 1) return { code: 'mixed', label: 'Mixed Telugu and Hindi', scripts, mixed: true, hinted: hint };
  if (te > 1) return { code: 'te', label: 'Telugu', scripts, mixed: false, hinted: hint };
  if (hi > 1) return { code: 'hi', label: 'Hindi', scripts, mixed: false, hinted: hint };
  const hHits = wordHits(raw, HINGLISH);
  const tHits = wordHits(raw, TENGLISH);
  if (hHits >= 2 && tHits >= 2) return { code: 'mixed', label: 'Hinglish and Tenglish', scripts, mixed: true, hinted: hint };
  if (hHits >= 2) return { code: 'hinglish', label: 'Hinglish (romanised Hindi)', scripts, mixed: true, hinted: hint };
  if (tHits >= 2) return { code: 'tenglish', label: 'Tenglish (romanised Telugu)', scripts, mixed: true, hinted: hint };
  return { code: hint || 'en', label: hint === 'te' ? 'Telugu (romanised)' : hint === 'hi' ? 'Hindi (romanised)' : 'English', scripts, mixed: false, hinted: hint };
}

function placeOf(text) {
  const raw = String(text || '');
  for (const [re, name] of PLACES) if (re.test(raw)) return name;
  return null;
}

/** Days the villager said the problem has already dragged on. */
function mentionedDelayDays(text) {
  const raw = String(text || '');
  const low = raw.toLowerCase();
  const numMonths = low.match(/(\d+)\s*(?:months|month|mahine|mahina)/);
  if (numMonths) return Number(numMonths[1]) * 30;
  if (/two months|do mahine|दो महीने|రెండు నెల/.test(low) || /రెండు నెల/.test(raw)) return 60;
  if (/three months|teen mahine|तीन महीने|మూడు నెల/.test(low) || /మూడు నెల/.test(raw)) return 90;
  if (/నెలలుగా|నెలల నుంచి|महीनों|महीने से/.test(raw) || /months/.test(low)) return 60;
  const weeks = low.match(/(\d+)\s*(?:weeks|week)/);
  if (weeks) return Number(weeks[1]) * 7;
  if (/వారాలు|हफ्ते|हफ़्ते|weeks/.test(raw) || /weeks/.test(low)) return 14;
  const days = low.match(/(\d+)\s*(?:days|day)/);
  if (days) return Number(days[1]);
  return 0;
}

function overdueFromSpeech(text) {
  const days = mentionedDelayDays(text);
  if (!days) return { days: 0, factor: 1, source: 'none' };
  return { days, factor: round1(Math.min(1.5, 1 + days / 180)), source: 'speech' };
}

function overdueFromPromise(due, now) {
  if (!due) return null;
  const t = Date.parse(due);
  if (!Number.isFinite(t)) return null;
  const late = Math.floor((startOfDay(now) - startOfDay(t)) / DAY);
  if (late <= 0) return { days: 0, factor: 1, source: 'promise', due: String(due).slice(0, 10) };
  return { days: late, factor: round1(Math.min(1.5, 1 + late / 60)), source: 'promise', due: String(due).slice(0, 10) };
}

function startOfDay(t) {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Transparent urgency lens. This does not replace the Gram Sabha rank
 * (people + votes × urgency × recency). It shows supporters, severity, and
 * how long the need or the promise has already run.
 */
function priorityBreakdown({ supporters = 1, urgency = 'low', safety = false, text = '', due = null, now = Date.now() } = {}) {
  const level = safety ? 'high' : (SEVERITY[urgency] ? urgency : 'low');
  const weight = safety ? 2 : SEVERITY[level];
  const fromPromise = overdueFromPromise(due, now);
  const fromSpeech = overdueFromSpeech(text);
  const overdue = fromPromise && fromPromise.days > 0 ? fromPromise : (fromSpeech.days > 0 ? fromSpeech : (fromPromise || fromSpeech));
  const people = Math.max(0, Number(supporters) || 0);
  const score = round1(people * weight * overdue.factor);
  const uWord = level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low';
  return {
    supporters: people,
    severity: { level, weight, safety: Boolean(safety) },
    overdue,
    score,
    formula: `${people} supporters × ${uWord} severity ×${weight} × overdue ×${overdue.factor} = ${score}`,
  };
}

function engineReport(engines = {}) {
  const stt = engines.stt || 'none';
  const translate = engines.translate || 'none';
  const classify = engines.classify || 'keywords';
  const sarvam = /sarvam/i.test(`${stt} ${translate}`);
  const llm = /llm|openrouter|ollama|gemma|gpt/i.test(classify);
  let ran = 'offline-rules';
  let label = 'Offline rule engine';
  if (llm) { ran = 'llm'; label = 'Language model, after the offline rules'; }
  else if (sarvam && /keyword|picture/i.test(classify)) { ran = 'sarvam+rules'; label = 'Sarvam speech, offline rules for the category'; }
  else if (sarvam) { ran = 'sarvam'; label = 'Sarvam'; }
  return {
    stt, translate, classify, ran, label,
    fallback: !sarvam && !llm,
    offlineReady: true,
  };
}

function spokenLines(object, ward, urgency, langLabel) {
  const o = OBJECTS[object] || OBJECTS.other;
  const urg = {
    te: { high: 'ఇది అత్యవసరం.', medium: 'ఇది మధ్యస్థం.', low: 'ఇది సాధారణం.' },
    hi: { high: 'यह ज़रूरी है।', medium: 'यह मध्यम है।', low: 'यह सामान्य है।' },
    en: { high: 'This is urgent.', medium: 'This is medium priority.', low: 'This is ordinary priority.' },
  };
  const u = urgency === 'high' || urgency === 'low' ? urgency : 'medium';
  return {
    te: `మీరు వార్డు ${ward} లో ${o.title.te} గురించి చెప్పారు. ${urg.te[u]}`,
    hi: `आपने वार्ड ${ward} में ${o.title.hi} के बारे में कहा। ${urg.hi[u]}`,
    en: `You asked about ${o.title.en} in Ward ${ward}. ${urg.en[u]} Heard as ${langLabel}.`,
  };
}

/** The "How we understood you" panel. Pure: no I/O. */
function buildUnderstanding(src, opts = {}) {
  const transcript = String(src.transcript || '').trim().slice(0, 2000);
  const translation = String(src.translation || '').trim().slice(0, 600);
  const object = OBJECTS[src.object] ? src.object : 'other';
  const topic = (OBJECTS[object] && OBJECTS[object].topic) || src.topic || 'other';
  const ward = Math.max(1, Number(src.ward) || Number(opts.ward) || 1);
  const language = detectLanguage(transcript || translation, src.lang || opts.lang);
  const place = placeOf(`${transcript} ${translation}`);
  const urgency = src.urgency === 'high' || src.urgency === 'medium' || src.urgency === 'low' ? src.urgency : 'low';
  const priority = priorityBreakdown({
    supporters: opts.supporters == null ? 1 : opts.supporters,
    urgency, safety: Boolean(src.safety), text: `${transcript} ${translation}`, due: opts.due || null, now: opts.now || Date.now(),
  });
  const engine = engineReport(src.engines);
  const noisy = !transcript || transcript.length < 4 || (Number(src.confidence) || 0) < 0.35;
  const title = (OBJECTS[object] || OBJECTS.other).title;
  return {
    transcript: transcript || null,
    translation: translation || null,
    language,
    category: { object, topic, title },
    location: { ward, wardSaid: Boolean(src.wardSaid), place, label: place ? `Ward ${ward} · ${place}` : `Ward ${ward}` },
    priority,
    engine,
    confidence: Number(src.confidence) || 0,
    noisy,
    asks: Array.isArray(src.asks) ? src.asks : [],
    spoken: spokenLines(object, ward, urgency, language.label),
  };
}

/**
 * Open issues the new utterance is likely repeating.
 * Same ward is required. Same category is a strong signal; shared words
 * still match a differently labelled "other" need.
 */
function findSimilar(issues, query, { limit = 2, threshold = 0.55 } = {}) {
  const ward = Number(query.ward);
  const text = `${query.transcript || ''} ${query.translation || ''} ${query.summary || ''}`;
  const place = placeOf(text);
  const hits = [];
  for (const issue of issues || []) {
    if (Number(issue.ward) !== ward) continue;
    if (issue.id && query.excludeId && issue.id === query.excludeId) continue;
    let score = 0;
    const reasons = [];
    score += 0.28;
    reasons.push(`Ward ${ward}`);
    if (query.object && query.object !== 'other' && issue.object === query.object) {
      score += 0.42;
      reasons.push('same category');
    } else if (query.topic && query.topic !== 'other' && issue.topic === query.topic) {
      score += 0.16;
      reasons.push('same topic');
    }
    const blob = `${(issue.title && issue.title.en) || ''} ${(issue.title && issue.title.te) || ''} ${issue.summary || ''}`;
    const overlap = jaccard(blob, text);
    if (overlap >= 0.18) {
      score += Math.min(0.3, overlap);
      reasons.push('similar words');
    }
    const issuePlace = placeOf(blob);
    if (place && issuePlace && place === issuePlace) {
      score += 0.12;
      reasons.push(place);
    }
    score = Math.round(Math.min(0.99, score) * 100) / 100;
    if (score >= threshold) hits.push({ id: issue.id, score, reasons, issue });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit).map((h) => ({
    groupId: h.id,
    score: h.score,
    reasons: h.reasons,
    title: h.issue.title,
    ward: h.issue.ward,
    object: h.issue.object,
    topic: h.issue.topic,
    people: h.issue.people,
    votes: h.issue.votes,
  }));
}

function isoDate(t) {
  const d = new Date(t);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function nextWeekday(now, name) {
  const want = WEEKDAYS.indexOf(String(name || '').toLowerCase());
  if (want < 0) return null;
  const d = new Date(now);
  const add = (want - d.getUTCDay() + 7) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return isoDate(d);
}

function parseDue(fragment, now) {
  const s = String(fragment || '').trim();
  if (!s) return null;
  const iso = s.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const dmy = s.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmy) return isoDate(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
  const md = s.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i);
  if (md) {
    const month = MONTHS[md[2].toLowerCase()];
    const year = new Date(now).getUTCFullYear();
    let t = Date.UTC(year, month, Number(md[1]));
    if (t < startOfDay(now) - DAY) t = Date.UTC(year + 1, month, Number(md[1]));
    return isoDate(t);
  }
  const wd = s.match(/\b(?:by\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (wd) return nextWeekday(now, wd[1]);
  const within = s.match(/\b(?:within|in)\s+(\d{1,3})\s+days?\b/i);
  if (within) return isoDate(now + Number(within[1]) * DAY);
  if (/\btomorrow|రేపు|कल\b/i.test(s)) return isoDate(now + DAY);
  if (/\btoday|ఈరోజు|आज\b/i.test(s)) return isoDate(now);
  if (/\bnext week\b/i.test(s)) return isoDate(now + 7 * DAY);
  return null;
}

function ownerOf(text) {
  for (const [re, name] of OWNERS) if (re.test(text)) return name;
  const will = text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+will\b/);
  if (will && !/^(The|This|That)$/.test(will[1])) {
    if (/^roads?$/i.test(will[1])) return 'Roads department';
    if (/^water$/i.test(will[1])) return 'Water department';
    return will[1];
  }
  const assign = text.match(/\b(?:assign(?:ed)? to|lead(?: is|:)?|owner(?: is|:)?)\s+([A-Za-z][\w .'-]{1,40})/i);
  if (assign) return assign[1].replace(/[.,].*$/, '').trim().slice(0, 60);
  return null;
}

function cleanCommitment(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').slice(0, 180);
}

/**
 * Pull structured action items out of free-form dictated notes.
 * Works offline for English, Hinglish, and a few Hindi/Telugu cues.
 */
function extractActions(text, opts = {}) {
  const now = opts.now || Date.now();
  const raw = typeof text === 'string' ? text : '';
  const trimmed = raw.replace(/\s+/g, ' ').trim().slice(0, 4000);
  if (!trimmed) return { items: [], engine: 'rules', fallback: true, note: 'Nothing to extract' };
  const parts = trimmed.split(/(?<=[.!?।])\s+|\s*;\s+|\s+\band then\b\s+/i).map((s) => s.trim()).filter((s) => s.length > 3);
  const chunks = parts.length ? parts : [trimmed];
  const items = [];
  for (const chunk of chunks) {
    const due = parseDue(chunk, now);
    const owner = ownerOf(chunk);
    const commitment = cleanCommitment(chunk);
    const hasVerb = /\b(will|shall|repair|fix|inspect|approve|defer|reject|complete|install|clean|fill|replace|theek|karega|chestundi|చేస్త|करें|करेगा|మరమ్మతు|రిపేర్)\b/i.test(chunk);
    if (!hasVerb && !due && !owner) continue;
    if (commitment.length < 8 && !due) continue;
    items.push({
      commitment: commitment || null,
      owner: owner || null,
      due: due || null,
      confidence: round1(0.45 + (owner ? 0.2 : 0) + (due ? 0.2 : 0) + (hasVerb ? 0.1 : 0)),
    });
  }
  if (!items.length && trimmed.length > 12) {
    items.push({ commitment: cleanCommitment(trimmed), owner: ownerOf(trimmed), due: parseDue(trimmed, now), confidence: 0.4 });
  }
  return { items: items.slice(0, 8), engine: 'rules', fallback: true };
}

const TRACKED = new Set(['approved', 'in_progress', 'done', 'inspect', 'deferred', 'on_agenda']);

function assessPromise(g, now = Date.now()) {
  if (!g) return null;
  const p = g.promise || null;
  const due = (p && p.due) || (g.work && g.work.expected) || (g.decision && g.decision.workDate) || null;
  const lead = (p && p.lead) || (g.work && g.work.assignee) || null;
  const commitment = (p && p.commitment) || (g.decision && g.decision.note) || null;
  if (!p && !due && !TRACKED.has(g.status)) return null;
  if (!p && !due && !commitment) return null;
  if (!p && !due && g.status === 'on_agenda') return null;
  let state = 'on_track';
  if (g.status === 'done') state = 'resolved';
  else if (g.status === 'rejected') state = 'closed';
  else if (due && startOfDay(Date.parse(due)) < startOfDay(now)) state = 'overdue';
  const timeline = [];
  for (const h of g.history || []) timeline.push({ at: h.at, status: h.status, note: h.note || null });
  if (p && p.setAt) timeline.push({ at: p.setAt, status: 'promise', note: commitment || null });
  const daysOverdue = state === 'overdue' && due ? Math.max(1, Math.floor((startOfDay(now) - startOfDay(Date.parse(due))) / DAY)) : 0;
  return {
    groupId: g.id,
    title: g.title,
    ward: g.ward,
    object: g.object,
    status: g.status,
    due: due ? String(due).slice(0, 10) : null,
    lead: lead || (OBJECTS[g.object] && OBJECTS[g.object].department && OBJECTS[g.object].department.en) || 'Panchayat',
    department: (p && p.department) || (OBJECTS[g.object] && OBJECTS[g.object].department && OBJECTS[g.object].department.en) || null,
    commitment: commitment || null,
    state,
    daysOverdue,
    timeline,
  };
}

function accountability(rows) {
  const list = rows || [];
  return {
    resolved: list.filter((r) => r.state === 'resolved').length,
    onTrack: list.filter((r) => r.state === 'on_track').length,
    overdue: list.filter((r) => r.state === 'overdue').length,
    closed: list.filter((r) => r.state === 'closed').length,
    total: list.length,
  };
}

/** A safe understanding when speech, JSON, or a provider fails. */
function emptyUnderstanding(ward, lang) {
  return buildUnderstanding({
    transcript: '', object: 'other', topic: 'other', ward: ward || 1, lang: lang || 'te',
    urgency: 'low', confidence: 0.12, engines: { stt: 'none', translate: 'none', classify: 'keywords' },
  });
}

module.exports = {
  detectLanguage, priorityBreakdown, buildUnderstanding, findSimilar, extractActions,
  assessPromise, accountability, emptyUnderstanding, jaccard, parseDue, mentionedDelayDays,
};
