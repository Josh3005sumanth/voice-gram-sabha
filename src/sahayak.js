'use strict';
/*
 * Sahayak: a short spoken intake.
 * With an LLM key (OpenRouter free model, or Ollama qwen3) the reply is JSON
 * from the model. With no key, a fixed slot-filling script uses the keyword
 * classifier. Either way the phone speaks recorded clips plus the sentence
 * (Sarvam when keyed, otherwise speechSynthesis, otherwise the words on screen).
 */
const { OBJECTS } = require('../shared/catalog');
const { classify, splitNeeds } = require('./classify');
const ai = require('./ai');

const STEPS = ['problem', 'where', 'since', 'many', 'crop', 'split', 'confirm'];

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

const FARM = {
  where: {
    en: 'Which fields or area is without water?',
    te: 'ఏ పొలాలు లేదా ఏ ప్రాంతానికి నీళ్లు లేవు?',
    hi: 'कौन से खेत या इलाका बिना पानी है?',
  },
  many: {
    en: 'How many acres or farmers are affected?',
    te: 'ఎన్ని ఎకరాలు లేదా ఎంతమంది రైతులు ఇబ్బంది పడుతున్నారు?',
    hi: 'कितने एकड़ या कितने किसान प्रभावित हैं?',
  },
  crop: {
    en: 'Which crop is at risk?',
    te: 'ఏ పంట ప్రమాదంలో ఉంది?',
    hi: 'कौन सी फसल खतरे में है?',
  },
};

function say(step, lang, object) {
  if (object === 'irrigation' && FARM[step]) return FARM[step][lang] || FARM[step].en;
  const row = ASK[step] || ASK.problem;
  return row[lang] || row.en;
}

function summary(slots, ward, lang) {
  const o = OBJECTS[slots.object] || OBJECTS.other;
  const heard = (slots.need && (slots.need[lang] || slots.need.en)) || o.need[lang] || o.need.en;
  const place = slots.landmark || '';
  const since = String(slots.since || '').replace(/^(since|నుంచి|से)\s+/i, '');
  const many = slots.howMany || '';
  const crop = slots.crop ? ` ${slots.crop}.` : '';
  if (lang === 'te') return `నేను విన్నది: ${heard}. చోటు: ${place}. ఎప్పటి నుంచి: ${since}. ఎంత: ${many}.${crop} వార్డు ${ward}. పంపమంటారా?`;
  if (lang === 'hi') return `मैंने सुना: ${heard}. जगह: ${place}. कब से: ${since}. कितने: ${many}.${crop} वार्ड ${ward}. भेज दूँ?`;
  return `I heard: ${heard}. Place: ${place}. Since: ${since}. Affected: ${many}.${crop} Ward ${ward}. Shall I send this?`;
}

function splitSay(parts, lang) {
  const label = (p) => {
    const o = OBJECTS[p.object] || OBJECTS.other;
    return (p.need && (p.need[lang] || p.need.en)) || o.need[lang] || o.need.en;
  };
  const left = label(parts[0]);
  const right = label(parts[1]);
  if (lang === 'te') return `నేను రెండు వేరు అవసరాలు విన్నాను: ${left}, మరియు ${right}. వాటిని రెండు విన్నపాలుగా పంపమంటారా?`;
  if (lang === 'hi') return `मैंने दो अलग ज़रूरतें सुनीं: ${left}, और ${right}. क्या इन्हें दो अर्ज़ियों में भेजूँ?`;
  return `I heard two different needs: ${left}, and ${right}. Shall I file them as two separate requests?`;
}

function scripted({ lang, ward, transcript, slots, step }) {
  const text = String(transcript || '').trim();
  const next = { ...(slots || {}) };
  let at = STEPS.includes(step) ? step : 'problem';
  if (!text) return { step: at, slots: next, say: say(at, lang, next.object), clips: ['VP-06'], engine: 'script' };
  const farm = () => next.object === 'irrigation';
  if (at === 'problem') {
    const parts = splitNeeds(text, { ward, lang });
    next.problem = text.slice(0, 400);
    if (parts.length >= 2) {
      next.parts = parts.map((p) => ({
        object: p.object, topic: p.topic, urgency: p.urgency, safety: p.safety,
        asks: p.asks || [], excerpt: (p.excerpt || text).slice(0, 400), summary: p.summary, need: p.need,
      }));
      next.object = parts[0].object;
      at = 'split';
    } else {
      const c = classify(text, { ward, lang });
      next.object = c.object || 'other';
      next.confidence = c.confidence;
      next.urgency = c.urgency;
      next.safety = c.safety;
      next.asks = c.asks || [];
      next.need = c.need;
      at = 'where';
    }
  } else if (at === 'where') {
    next.landmark = text.slice(0, 160);
    at = farm() ? 'many' : 'since';
  } else if (at === 'many') {
    next.howMany = text.slice(0, 80);
    at = farm() ? 'since' : 'confirm';
  } else if (at === 'since') {
    next.since = text.slice(0, 80);
    at = farm() ? 'crop' : 'many';
  } else if (at === 'crop') {
    next.crop = text.slice(0, 80);
    at = 'confirm';
  } else if (at === 'split') {
    at = 'split';
  } else at = 'confirm';
  const line = at === 'split' ? splitSay(next.parts, lang) : at === 'confirm' ? summary(next, ward, lang) : say(at, lang, next.object);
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
{"say":"one short spoken sentence in the villager's language","step":"problem|where|since|many|crop|split|confirm","slots":{"problem":"","landmark":"","since":"","howMany":"","crop":"","object":"${objects}"}}
For farm irrigation ask which fields, how many acres or farmers, since when, and which crop. Never ask how many homes for farming. If the villager states two different topics, step is split and say offers to file two requests. A dangerous road with guardrails must mention both the repair and the guardrails.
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
