'use strict';
/*
 * Intake pipeline (docs/06 §4): audio → STT → translate → classify → group.
 * Every stage has a fallback, so a request is never lost:
 *   STT        Sarvam Saaras v4 → browser Web Speech transcript → none (audio kept)
 *   Translate  Sarvam translate → keyword gist
 *   Classify   keyword engine (always) → optional LLM refinement after read-back
 *   Topic      a tapped topic picture always wins (confidence 1.0)
 */
const ai = require('./ai');
const { classify } = require('./classify');
const { OBJECTS } = require('../shared/catalog');
const insight = require('./insight');

const STT_TIMEOUT = Number(process.env.STT_TIMEOUT_MS || 8000);
const UNDERSTAND_TIMEOUT = Number(process.env.UNDERSTAND_TIMEOUT_MS || 9000);
const JOINABLE = new Set(['open', 'on_agenda', 'inspect', 'deferred']);
const LOW_CONFIDENCE = 0.5;

function withTimeout(p, ms) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); });
  return Promise.race([Promise.resolve(p), timeout]).finally(() => clearTimeout(timer));
}
const tokens = (s) => new Set(String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
function jaccard(a, b) {
  const A = tokens(a); const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Speech to text with the provider chain. Returns {transcript, engine}. */
async function transcribe(audio, lang, browserTranscript) {
  if (audio && audio.buffer && ai.status().sarvam) {
    try {
      const text = await withTimeout(ai.sarvamTranscribe(audio.buffer, audio.mime, lang), STT_TIMEOUT);
      if (text && text.trim()) return { transcript: text.trim(), engine: 'sarvam:saaras:v4' };
    } catch (e) {
      console.warn('[stt] sarvam failed, falling back:', e.message);
    }
  }
  if (browserTranscript && browserTranscript.trim()) return { transcript: browserTranscript.trim(), engine: 'browser:webspeech' };
  return { transcript: '', engine: 'none' };
}

async function translate(transcript, lang) {
  if (!transcript) return { translation: '', engine: 'none' };
  if (lang === 'en') return { translation: transcript, engine: 'original' };
  if (ai.status().sarvam) {
    try {
      const t = await withTimeout(ai.sarvamTranslate(transcript, lang, 'en'), 5000);
      if (t) return { translation: t, engine: 'sarvam:translate' };
    } catch (e) {
      console.warn('[translate] sarvam failed:', e.message);
    }
  }
  return { translation: '', engine: 'gist' };
}

/**
 * Build a draft request from what the phone sent. Pure of storage, so it is unit-testable.
 * @returns {Promise<object>} fields to store on the request
 */
async function understand({ audio, lang, ward, browserTranscript, topicPicture }) {
  try {
    return await withTimeout(understandInner({ audio, lang, ward, browserTranscript, topicPicture }), UNDERSTAND_TIMEOUT);
  } catch (e) {
    console.warn('[understand] offline fallback:', e.message);
    const spoken = typeof browserTranscript === 'string' ? browserTranscript.trim().slice(0, 2000) : '';
    const c = classify(spoken, { ward, lang });
    const object = topicPicture && OBJECTS[topicPicture] ? topicPicture : c.object;
    const draft = {
      transcript: spoken,
      translation: spoken ? `${OBJECTS[object].need.en} (keyword gist)` : '',
      translationSource: 'gist',
      topic: OBJECTS[object].topic,
      object,
      ward: Number(ward) || c.ward || 1,
      urgency: c.urgency,
      safety: c.safety,
      asks: c.asks || [],
      confidence: spoken ? Math.min(c.confidence, 0.45) : 0.12,
      candidates: c.candidates,
      summary: c.summary,
      lowConfidence: true,
      engines: { stt: spoken ? 'browser:webspeech' : 'none', translate: 'gist', classify: 'keywords' },
    };
    draft.understanding = insight.buildUnderstanding(draft);
    return draft;
  }
}

async function understandInner({ audio, lang, ward, browserTranscript, topicPicture }) {
  const hinted = typeof browserTranscript === 'string' ? browserTranscript.trim().slice(0, 2000) : '';
  const stt = await transcribe(audio, lang, hinted);
  const rawSpoken = String(stt.transcript || '').trim().slice(0, 2000);
  const usable = rawSpoken.replace(/[^\p{L}\p{N}]+/gu, '').length >= 2 ? rawSpoken : '';
  const tr = await translate(usable, lang);
  const c = classify(usable, { ward, translation: tr.translation, lang });
  let object = c.object;
  let confidence = usable ? c.confidence : 0.12;
  let classifyEngine = c.engine;
  if (topicPicture && OBJECTS[topicPicture]) {
    object = topicPicture;
    confidence = 1;
    classifyEngine = usable ? 'picture+keywords' : 'picture';
  }
  const topic = OBJECTS[object].topic;
  const urgency = topicPicture && !usable ? (topic === 'water' || topic === 'health' ? 'high' : 'medium') : c.urgency;
  const translation = tr.translation || (usable ? `${OBJECTS[object].need.en} (keyword gist)` : '');
  const draft = {
    transcript: rawSpoken,
    translation,
    translationSource: tr.engine,
    topic,
    object,
    ward: c.wardSaid ? c.ward : Number(ward) || c.ward,
    wardSaid: Boolean(c.wardSaid),
    urgency,
    safety: c.safety,
    asks: c.asks || [],
    confidence,
    candidates: c.candidates,
    summary: topicPicture && !usable ? `${OBJECTS[object].need.en} (picture), Ward ${Number(ward) || c.ward}` : c.summary,
    lowConfidence: confidence < LOW_CONFIDENCE || !usable,
    engines: { stt: stt.engine, translate: tr.engine, classify: classifyEngine },
  };
  draft.understanding = insight.buildUnderstanding(draft);
  return draft;
}

/** Find the open group for (ward, object), or a similar "other" group, or null. */
function findGroup(groups, req) {
  const open = groups.filter((g) => g.ward === req.ward && JOINABLE.has(g.status) && !g.mergedInto);
  if (req.object !== 'other') {
    const same = open.filter((g) => g.object === req.object);
    const wantsGuard = (req.asks || []).some((a) => a.key === 'guardrail');
    const titled = (g) => /guardrail|రేలింగ్|रेलिंग/i.test(`${g.title && g.title.en} ${g.title && g.title.te} ${g.title && g.title.hi}`);
    const hit = same.find((g) => (wantsGuard ? titled(g) : !titled(g)));
    return hit || null;
  }
  let best = null;
  for (const g of open.filter((x) => x.object === 'other')) {
    const s = jaccard(g.summaryEn || g.title.en, req.translation || req.summary);
    if (s >= 0.25 && (!best || s > best.s)) best = { g, s };
  }
  return best ? best.g : null;
}

/** Optional LLM pass after the read-back. Never blocks the villager. */
async function refineWithLlm(req) {
  if (!req.transcript) return null;
  try {
    const out = await ai.llmClassify(req.transcript, { lang: req.lang, ward: req.ward, translation: req.translation });
    if (!out) return null;
    return {
      object: OBJECTS[out.object] ? out.object : null,
      urgency: ['low', 'medium', 'high'].includes(out.urgency) ? out.urgency : null,
      summary: typeof out.summary === 'string' ? out.summary.slice(0, 120) : null,
      translation: typeof out.translation === 'string' ? out.translation.slice(0, 600) : null,
      confidence: Number(out.confidence) || null,
      engine: out.engine,
    };
  } catch (e) {
    console.warn('[llm] refine failed:', e.message);
    return null;
  }
}

module.exports = { understand, transcribe, translate, findGroup, refineWithLlm, jaccard, LOW_CONFIDENCE };
