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

const STT_TIMEOUT = Number(process.env.STT_TIMEOUT_MS || 8000);
const LOW_CONFIDENCE = 0.5;

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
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
  const stt = await transcribe(audio, lang, browserTranscript);
  const tr = await translate(stt.transcript, lang);
  const c = classify(stt.transcript, { ward, translation: tr.translation, lang });
  let object = c.object;
  let confidence = c.confidence;
  let classifyEngine = c.engine;
  if (topicPicture && OBJECTS[topicPicture]) {
    object = topicPicture;
    confidence = 1;
    classifyEngine = stt.transcript ? 'picture+keywords' : 'picture';
  }
  const topic = OBJECTS[object].topic;
  const urgency = topicPicture && !stt.transcript ? (topic === 'water' || topic === 'health' ? 'high' : 'medium') : c.urgency;
  const translation = tr.translation || (stt.transcript ? `${OBJECTS[object].need.en} (keyword gist)` : '');
  return {
    transcript: stt.transcript,
    translation,
    translationSource: tr.engine,
    topic,
    object,
    ward: c.wardSaid ? c.ward : Number(ward) || c.ward,
    urgency,
    safety: c.safety,
    asks: c.asks || [],
    confidence,
    candidates: c.candidates,
    summary: topicPicture && !stt.transcript ? `${OBJECTS[object].need.en} (picture), Ward ${Number(ward) || c.ward}` : c.summary,
    lowConfidence: confidence < LOW_CONFIDENCE,
    engines: { stt: stt.engine, translate: tr.engine, classify: classifyEngine },
  };
}

/** Find the open group for (ward, object), or a similar "other" group, or null. */
function findGroup(groups, req) {
  const open = groups.filter((g) => g.ward === req.ward && !['done', 'rejected'].includes(g.status) && !g.mergedInto);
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
