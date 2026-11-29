'use strict';
/*
 * Sahayak: a short spoken intake.
 * With an LLM key (OpenRouter free model, or Ollama qwen3) the reply is JSON
 * from the model. With no key, a fixed slot-filling script uses the keyword
 * classifier. Either way the phone speaks recorded clips plus the sentence
 * (Sarvam when keyed, otherwise speechSynthesis, otherwise the words on screen).
 */
const { OBJECTS } = require('../shared/catalog');
const { classify } = require('./classify');
const ai = require('./ai');

const STEPS = ['problem', 'where', 'since', 'many', 'confirm'];

const ASK = {
  problem: {
    en: 'Namaste. I am Sahayak. What is the problem?',
    te: 'నమస్కారం. నేను సహాయక్. సమస్య ఏమిటి?',
    hi: 'नमस्ते। मैं सहायक हूँ। समस्या क्या है?',
  },
  where: {
    en: 'Where is it? Name a landmark.',
    te: 'అది ఎక్కడ ఉంది? ఒక గుర్తు చెప్పండి.',
    hi: 'यह कहाँ है? कोई निशान बताइए।',
  },
  since: {
    en: 'Since when has this been a problem?',
    te: 'ఇది ఎప్పటి నుంచి సమస్య?',
    hi: 'यह कब से समस्या है?',
  },
  many: {
    en: 'How many houses or people are affected?',
    te: 'ఎన్ని ఇళ్లు లేదా ఎంతమంది ఇబ్బంది పడుతున్నారు?',
    hi: 'कितने घर या कितने लोग परेशान हैं?',
  },
};

function say(step, lang) {
  const row = ASK[step] || ASK.problem;
  return row[lang] || row.en;
}

function summary(slots, ward, lang) {
  const o = OBJECTS[slots.object] || OBJECTS.other;
  const place = slots.landmark || '';
  const since = String(slots.since || '').replace(/^(since|నుంచి|से)\s+/i, '');
  const many = slots.howMany || '';
  if (lang === 'te') return `నేను విన్నది: ${o.need.te}. చోటు: ${place}. ఎప్పటి నుంచి: ${since}. ఎంతమంది: ${many}. వార్డు ${ward}. పంపమంటారా?`;
  if (lang === 'hi') return `मैंने सुना: ${o.need.hi}. जगह: ${place}. कब से: ${since}. कितने: ${many}. वार्ड ${ward}. भेज दूँ?`;
  return `I heard: ${o.need.en}. Place: ${place}. Since: ${since}. Affected: ${many}. Ward ${ward}. Shall I send this?`;
}

function scripted({ lang, ward, transcript, slots, step }) {
  const text = String(transcript || '').trim();
  const next = { ...(slots || {}) };
  let at = STEPS.includes(step) ? step : 'problem';
  if (!text) return { step: at, slots: next, say: say(at, lang), clips: ['VP-06'], engine: 'script' };
  if (at === 'problem') {
    const c = classify(text, { ward, lang });
    next.problem = text.slice(0, 400);
    next.object = c.object || 'other';
    next.confidence = c.confidence;
    at = 'where';
  } else if (at === 'where') {
    next.landmark = text.slice(0, 160);
    at = 'since';
  } else if (at === 'since') {
    next.since = text.slice(0, 80);
    at = 'many';
  } else if (at === 'many') {
    next.howMany = text.slice(0, 80);
    at = 'confirm';
  } else at = 'confirm';
  const line = at === 'confirm' ? summary(next, ward, lang) : say(at, lang);
  const clips = at === 'confirm' && next.object ? ['VP-22'] : ['VP-06'];
  return { step: at, slots: next, say: line, clips, engine: 'script' };
}

async function llmTurn({ lang, ward, transcript, slots, step }) {
  await ai.probeOllama();
  const cfg = ai.llmConfig();
  if (!cfg) return null;
  const objects = Object.keys(OBJECTS).join('|');
  const system = `You are Sahayak, a warm gram-panchayat helper speaking to a villager. Language code: ${lang}. Their ward is ${ward}.
Collect only: problem, landmark, since, howMany. Return ONLY JSON:
{"say":"one short spoken sentence in the villager's language","step":"problem|where|since|many|confirm","slots":{"problem":"","landmark":"","since":"","howMany":"","object":"${objects}"}}
object must be one of those keys. When problem, landmark, since and howMany are all known, step is confirm and say reads the summary back as a question. Do not invent a request number.`;
  const res = await ai.fetchWithTimeout(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: `Current step: ${step || 'problem'}. Slots so far: ${JSON.stringify(slots || {})}. Villager just said: ${transcript || '(silence)'}` },
      ],
    }),
  }, cfg.timeout);
  const json = await res.json();
  const parsed = ai.parseLlmJson(json.choices?.[0]?.message?.content || '{}');
  if (!parsed.say || !STEPS.includes(parsed.step)) return null;
  const merged = { ...(slots || {}), ...(parsed.slots || {}) };
  if (merged.object && !OBJECTS[merged.object]) merged.object = 'other';
  return { step: parsed.step, slots: merged, say: String(parsed.say).slice(0, 400), clips: ['VP-06'], engine: `llm:${cfg.name}` };
}

async function turn(input) {
  try {
    const llm = await llmTurn(input);
    if (llm) return llm;
  } catch (e) {
    console.warn('[sahayak] llm failed, using the script:', e.message);
  }
  return scripted(input);
}

module.exports = { turn, scripted, summary };
