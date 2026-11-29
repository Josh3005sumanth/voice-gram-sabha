'use strict';
/*
 * Optional AI providers. Every function here returns null (or throws a
 * KeyNotSetError) when its key is missing, so callers always have a
 * built-in fallback and the app runs with zero configuration.
 *
 *   LLM (classification + summary): any OpenAI-compatible endpoint
 *       OPENROUTER_API_KEY  -> https://openrouter.ai/api/v1
 *       OPENAI_API_KEY      -> https://api.openai.com/v1
 *       LLM_BASE_URL / LLM_MODEL override either.
 *   Sarvam AI (Indian languages): translate, speech-to-text, text-to-speech
 *       SARVAM_API_KEY
 */

const SARVAM_BASE = 'https://api.sarvam.ai';
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 12000);

class KeyNotSetError extends Error {
  constructor(name) {
    super(`${name} key not set`);
    this.code = 'KEY_NOT_SET';
  }
}

/** Read a key from the environment, treating .env.example placeholders as unset. */
function envKey(name) {
  const v = (process.env[name] || '').trim();
  return v && !/^your-|^<|changeme/i.test(v) ? v : '';
}

function llmConfig() {
  if (envKey('OPENROUTER_API_KEY')) {
    return {
      key: envKey('OPENROUTER_API_KEY'),
      baseUrl: process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1',
      model: process.env.LLM_MODEL || 'openai/gpt-4o-mini',
      name: 'openrouter',
    };
  }
  if (envKey('OPENAI_API_KEY')) {
    return {
      key: envKey('OPENAI_API_KEY'),
      baseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      name: 'openai',
    };
  }
  return null;
}

const sarvamKey = () => envKey('SARVAM_API_KEY');

function status() {
  const llm = llmConfig();
  return {
    llm: llm ? `${llm.name}:${llm.model}` : null,
    sarvam: Boolean(sarvamKey()),
    notes: [
      llm ? null : 'LLM key not set — using built-in keyword classifier',
      sarvamKey() ? null : 'SARVAM_API_KEY not set — using browser speech + built-in phrase packs',
    ].filter(Boolean),
  };
}

async function fetchWithTimeout(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`${url} -> HTTP ${res.status} ${body.slice(0, 200)}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

const LLM_SYSTEM = `You help an Indian gram panchayat sort villagers' spoken requests.
Return ONLY JSON with keys:
 "translation": faithful English translation of the request,
 "topic": one of water|roads|pension|ration|health|other,
 "object": one of handpump|tank|water|road|drain|streetlight|pension|ration|clinic|other,
 "ward": integer ward number if mentioned, else null,
 "urgency": low|medium|high (high = health/safety risk, no drinking water, or no income for elderly),
 "summary": one short English line (max 12 words) a sarpanch can read at a glance.`;

/** Ask the LLM to classify. Returns null if no key is configured. */
async function llmClassify(transcript, { lang, ward, translation } = {}) {
  const cfg = llmConfig();
  if (!cfg) return null;
  const res = await fetchWithTimeout(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: LLM_SYSTEM },
        {
          role: 'user',
          content: `Language code: ${lang}. Speaker's registered ward: ${ward}.\n` +
            (translation ? `Machine translation: ${translation}\n` : '') +
            `Request: ${transcript}`,
        },
      ],
    }),
  });
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content || '{}';
  const parsed = JSON.parse(content.replace(/^```(?:json)?|```$/g, '').trim());
  return { ...parsed, engine: `llm:${cfg.model}` };
}

const SARVAM_LANG = { hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', mr: 'mr-IN', bn: 'bn-IN', en: 'en-IN' };

async function sarvamTranslate(text, from, to) {
  if (!sarvamKey()) return null;
  if (from === to) return text;
  const res = await fetchWithTimeout(`${SARVAM_BASE}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': sarvamKey() },
    body: JSON.stringify({
      input: String(text).slice(0, 900),
      source_language_code: SARVAM_LANG[from] || 'auto',
      target_language_code: SARVAM_LANG[to] || 'en-IN',
    }),
  });
  const json = await res.json();
  return json.translated_text || null;
}

/** Text-to-speech. Returns a WAV Buffer, or throws KeyNotSetError. */
async function sarvamSpeak(text, lang) {
  if (!sarvamKey()) throw new KeyNotSetError('SARVAM_API_KEY');
  const res = await fetchWithTimeout(`${SARVAM_BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': sarvamKey() },
    body: JSON.stringify({
      text: String(text).slice(0, 1500),
      target_language_code: SARVAM_LANG[lang] || 'hi-IN',
      model: process.env.SARVAM_TTS_MODEL || 'bulbul:v2',
      speaker: process.env.SARVAM_TTS_SPEAKER || 'anushka',
    }),
  });
  const json = await res.json();
  const b64 = json.audios?.[0];
  if (!b64) throw new Error('Sarvam TTS returned no audio');
  return Buffer.from(b64, 'base64');
}

/** Speech-to-text for a recorded clip. Returns transcript, or throws KeyNotSetError. */
async function sarvamTranscribe(audioBuffer, mime, lang) {
  if (!sarvamKey()) throw new KeyNotSetError('SARVAM_API_KEY');
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: mime || 'audio/webm' }), 'clip.webm');
  form.append('model', process.env.SARVAM_STT_MODEL || 'saarika:v2.5');
  form.append('language_code', SARVAM_LANG[lang] || 'unknown');
  const res = await fetchWithTimeout(`${SARVAM_BASE}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': sarvamKey() },
    body: form,
  });
  const json = await res.json();
  return json.transcript || '';
}

module.exports = { status, llmClassify, sarvamTranslate, sarvamSpeak, sarvamTranscribe, KeyNotSetError };
