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

const FREE_OPENROUTER_MODEL = 'google/gemma-4-31b-it:free';
const OLLAMA_DEFAULT_MODEL = 'qwen3:8b';

/** Hosted LLM (OpenRouter free model or OpenAI), chosen only when a key is set. */
function hostedLlm() {
  if (envKey('OPENROUTER_API_KEY')) {
    return {
      key: envKey('OPENROUTER_API_KEY'),
      baseUrl: process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1',
      model: process.env.OPENROUTER_MODEL || process.env.LLM_MODEL || FREE_OPENROUTER_MODEL,
      name: 'openrouter',
      timeout: TIMEOUT_MS,
    };
  }
  if (envKey('OPENAI_API_KEY')) {
    return {
      key: envKey('OPENAI_API_KEY'),
      baseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      name: 'openai',
      timeout: TIMEOUT_MS,
    };
  }
  return null;
}

// Local, free LLM via Ollama's OpenAI-compatible API. Reachability is probed
// in the background and cached, so a missing Ollama never slows a request.
const ollama = { up: false, checkedAt: 0, models: [] };
const ollamaBase = () => (process.env.OLLAMA_URL || process.env.OLLAMA_BASE_URL || '').replace(/\/+$/, '');

async function probeOllama(force = false) {
  const base = ollamaBase();
  if (!base) { ollama.up = false; return false; }
  if (!force && Date.now() - ollama.checkedAt < 30000) return ollama.up;
  ollama.checkedAt = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`${base}/api/tags`, { signal: ctrl.signal });
    clearTimeout(timer);
    const json = res.ok ? await res.json() : {};
    ollama.models = (json.models || []).map((m) => m.name);
    ollama.up = res.ok;
  } catch (e) {
    ollama.up = false;
  }
  return ollama.up;
}

function llmConfig() {
  const hosted = hostedLlm();
  if (hosted) return hosted;
  if (ollamaBase() && ollama.up) {
    return {
      key: 'ollama',
      baseUrl: `${ollamaBase()}/v1`,
      model: process.env.OLLAMA_MODEL || OLLAMA_DEFAULT_MODEL,
      name: 'ollama',
      timeout: Number(process.env.OLLAMA_TIMEOUT_MS || 20000),
    };
  }
  return null;
}

const sarvamKey = () => envKey('SARVAM_API_KEY');
// When Sarvam answers 402 (no credits) or 401/403, stop calling it for a while
// so villagers never wait on a provider that cannot answer.
const sarvamHealth = { blockedUntil: 0, reason: null };
function sarvamUsable() { return Boolean(sarvamKey()) && Date.now() >= sarvamHealth.blockedUntil; }
function noteSarvamError(e) {
  const m = String(e && e.message);
  if (/HTTP (401|402|403)|quota|credit/i.test(m)) {
    sarvamHealth.blockedUntil = Date.now() + 10 * 60000;
    sarvamHealth.reason = /402|quota|credit/i.test(m) ? 'no_credits' : 'unauthorised';
  }
}

function status() {
  const llm = llmConfig();
  return {
    llm: llm ? `${llm.name}:${llm.model}` : null,
    provider: llm ? llm.name : 'keywords',
    ollama: ollamaBase() ? { url: ollamaBase(), up: ollama.up, models: ollama.models.slice(0, 5) } : null,
    sarvam: sarvamUsable(),
    sarvamState: !sarvamKey() ? 'no_key' : sarvamUsable() ? 'ok' : sarvamHealth.reason,
    notes: [
      llm ? null : 'No LLM key and no local Ollama — using built-in keyword classifier',
      sarvamKey() ? null : 'SARVAM_API_KEY not set — using browser speech + built-in phrase packs',
    ].filter(Boolean),
  };
}

async function fetchWithTimeout(url, options, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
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
 "object": one of handpump|water|streetlight|electricity|drain|garbage|road|pension|ration|clinic|anganwadi|school|mgnrega|housing|other,
 "ward": integer ward number if the speaker says one, else null,
 "urgency": low|medium|high (high = health or safety risk, no drinking water, or no income for elderly),
 "summary": one short English line (max 12 words) a sarpanch can read at a glance,
 "confidence": number 0..1 for the object.`;

/** Ask the LLM to classify. Returns null if no key is configured. */
async function llmClassify(transcript, { lang, ward, translation } = {}) {
  if (!hostedLlm()) await probeOllama();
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
            `Request: ${transcript}` +
            (cfg.name === 'ollama' ? '\n/no_think' : ''),
        },
      ],
    }),
  }, cfg.timeout);
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content || '{}';
  return { ...parseLlmJson(content), engine: `${cfg.name}:${cfg.model}` };
}

/** Pull the JSON object out of an LLM reply (strips qwen3 <think> blocks and code fences). */
function parseLlmJson(content) {
  const cleaned = String(content)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?/gi, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('LLM reply had no JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

const SARVAM_LANG = { hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', mr: 'mr-IN', bn: 'bn-IN', en: 'en-IN' };

async function sarvamTranslateRaw(text, from, to) {
  if (!sarvamKey()) return null;
  if (from === to) return text;
  if (from === 'auto') from = null;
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

/**
 * Text-to-speech (Sarvam Bulbul). Returns an audio Buffer with a `.mime` property,
 * or throws KeyNotSetError. MP3 by default: ~10x smaller than WAV on slow village networks.
 */
const TTS_CODEC = process.env.SARVAM_TTS_CODEC === 'wav' ? 'wav' : 'mp3';
async function sarvamSpeakRaw(text, lang) {
  if (!sarvamKey()) throw new KeyNotSetError('SARVAM_API_KEY');
  const res = await fetchWithTimeout(`${SARVAM_BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': sarvamKey() },
    body: JSON.stringify({
      text: String(text).slice(0, 2400),
      target_language_code: SARVAM_LANG[lang] || 'hi-IN',
      model: process.env.SARVAM_TTS_MODEL || 'bulbul:v3',
      speaker: process.env.SARVAM_TTS_SPEAKER || 'priya',
      pace: 0.92, // a touch slower for elderly listeners
      speech_sample_rate: 22050,
      output_audio_codec: TTS_CODEC,
    }),
  });
  const json = await res.json();
  const b64 = json.audios?.[0];
  if (!b64) throw new Error('Sarvam TTS returned no audio');
  const buf = Buffer.from(b64, 'base64');
  buf.mime = TTS_CODEC === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  return buf;
}

/** Speech-to-text for a recorded clip. Returns transcript, or throws KeyNotSetError. */
async function sarvamTranscribeRaw(audioBuffer, mime, lang) {
  if (!sarvamKey()) throw new KeyNotSetError('SARVAM_API_KEY');
  const form = new FormData();
  const type = String(mime || 'audio/webm').split(';')[0];
  const ext = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }[type] || 'webm';
  form.append('file', new Blob([audioBuffer], { type }), `clip.${ext}`);
  form.append('model', process.env.SARVAM_STT_MODEL || 'saaras:v4');
  form.append('mode', 'transcribe');
  form.append('language_code', SARVAM_LANG[lang] || 'unknown');
  const res = await fetchWithTimeout(`${SARVAM_BASE}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': sarvamKey() },
    body: form,
  });
  const json = await res.json();
  return json.transcript || '';
}

async function guarded(fn, args) {
  if (!sarvamUsable()) throw new KeyNotSetError('SARVAM_API_KEY');
  try { return await fn(...args); } catch (e) { noteSarvamError(e); throw e; }
}
const sarvamTranslate = (...a) => (sarvamUsable() ? guarded(sarvamTranslateRaw, a).catch(() => null) : Promise.resolve(null));
const sarvamSpeak = (...a) => guarded(sarvamSpeakRaw, a);
const sarvamTranscribe = (...a) => guarded(sarvamTranscribeRaw, a);

/** Cheap probe (2 characters) so /api/health knows whether Sarvam can answer right now. */
async function probeSarvam() {
  if (!sarvamKey()) return 'no_key';
  try { await sarvamTranslateRaw('ok', 'en', 'hi'); sarvamHealth.blockedUntil = 0; sarvamHealth.reason = null; return 'ok'; } catch (e) { noteSarvamError(e); return sarvamHealth.reason || 'error'; }
}

module.exports = { sarvamUsable, probeSarvam, status, probeOllama, parseLlmJson, llmConfig, fetchWithTimeout, FREE_OPENROUTER_MODEL, llmClassify, sarvamTranslate, sarvamSpeak, sarvamTranscribe, KeyNotSetError };
