'use strict';
/*
 * Request processing pipeline:
 *   audio/transcript -> (optional STT) -> translate -> classify -> group -> store
 * Each AI step is optional; failures fall back to the offline path and are
 * recorded on the request so the dashboard can show which engine was used.
 */
const ai = require('./ai');
const { classifyLocal, TOPICS } = require('./classify');
const { assignGroup } = require('./grouping');
const I18N = require('../shared/i18n');

const LANG_CODES = I18N.LANGS.map((l) => l.code);
const URGENCIES = ['low', 'medium', 'high'];
const OBJECT_KEYS = Object.keys(I18N.ITEMS);

// Optional self-reported profile (tapped as icons) powers the inclusion metrics.
const GENDERS = ['f', 'm'];
const LITERACY = ['yes', 'no'];

function upsertUser(store, { phone, lang, ward, gender, literate }) {
  let user = store.find('users', (u) => u.phone === phone);
  if (!user) {
    user = store.insert('users', { phone, lang: lang || 'hi', ward: Number(ward) || 1, gender: null, literate: null, createdAt: new Date().toISOString() });
  }
  if (lang) user.lang = lang;
  if (ward) user.ward = Number(ward);
  if (GENDERS.includes(gender)) user.gender = gender;
  if (LITERACY.includes(literate)) user.literate = literate;
  store.save();
  return user;
}

/** Merge LLM output over the local result, keeping only valid values. */
function mergeLlm(local, llm) {
  if (!llm) return local;
  const out = { ...local, engine: llm.engine };
  if (TOPICS.includes(llm.topic)) out.topic = llm.topic;
  if (OBJECT_KEYS.includes(llm.object)) out.object = llm.object;
  if (URGENCIES.includes(llm.urgency)) out.urgency = llm.urgency;
  if (Number.isInteger(llm.ward) && llm.ward > 0 && llm.ward < 50) out.ward = llm.ward;
  if (typeof llm.summary === 'string' && llm.summary.trim()) out.summary = llm.summary.trim().slice(0, 140);
  if (typeof llm.translation === 'string' && llm.translation.trim() && local.translationSource !== 'sarvam') {
    out.translation = llm.translation.trim();
    out.translationSource = 'llm';
  }
  return out;
}

async function processRequest(store, input) {
  const phone = String(input.phone || '').replace(/\D/g, '').slice(-10);
  if (phone.length < 6) throw Object.assign(new Error('phone required'), { status: 400 });
  const lang = LANG_CODES.includes(input.lang) ? input.lang : 'hi';
  const user = upsertUser(store, { phone, lang, ward: input.ward });
  const id = store.nextId('r');
  const notes = [];

  const audio = input.audio ? store.saveAudio(id, input.audio) : null;
  let transcript = String(input.transcript || '').trim().slice(0, 1000);

  if (!transcript && audio) {
    try {
      transcript = await ai.sarvamTranscribe(audio.buffer, audio.mime, lang);
    } catch (err) {
      notes.push(err.code === 'KEY_NOT_SET' ? 'server STT: key not set' : `server STT failed: ${err.message}`);
    }
  }
  if (!transcript) throw Object.assign(new Error('Nothing heard — please speak or pick a phrase'), { status: 422 });

  let translation = null;
  if (lang !== 'en') {
    try {
      translation = await ai.sarvamTranslate(transcript, lang, 'en');
    } catch (err) {
      notes.push(`translate failed: ${err.message}`);
    }
  }

  let result = classifyLocal(transcript, { lang, ward: user.ward, translation });
  if (translation) result.translationSource = 'sarvam';
  try {
    result = mergeLlm(result, await ai.llmClassify(transcript, { lang, ward: user.ward, translation }));
  } catch (err) {
    notes.push(`LLM failed, used keywords: ${err.message}`);
  }

  const request = store.insert('requests', {
    id,
    phone,
    lang,
    transcript,
    translation: result.translation,
    translationSource: result.translationSource,
    topic: result.topic,
    object: result.object,
    ward: result.ward,
    urgency: result.urgency,
    summary: result.summary,
    engine: result.engine,
    audioUrl: audio ? audio.url : null,
    source: input.source === 'missed-call' ? 'missed-call' : 'app',
    notes,
    groupId: null,
    createdAt: input.createdAt || new Date().toISOString(),
  });
  const group = assignGroup(store, request);
  const people = new Set(store.filter('requests', (r) => r.groupId === group.id).map((r) => r.phone)).size;
  return { request, group: { id: group.id, title: group.title, ward: group.ward, object: group.object, people } };
}

/** Localise an official's update into every villager language. */
async function localiseUpdate({ statusKey, text, object, ward }) {
  const out = {};
  const fallbacks = [];
  for (const { code } of I18N.LANGS) {
    const prefix = object ? `${I18N.WARD_WORD[code]} ${ward} · ${I18N.itemLabel(object, code)}: ` : '';
    if (statusKey && I18N.STATUS[statusKey]) {
      out[code] = prefix + I18N.statusText(statusKey, code) + (text ? ` ${text}` : '');
      continue;
    }
    let translated = null;
    if (code !== 'en') {
      try {
        translated = await ai.sarvamTranslate(text, 'en', code);
      } catch (err) {
        console.warn('[update] translate failed', err.message);
      }
    }
    if (!translated && code !== 'en') fallbacks.push(code);
    out[code] = prefix + (translated || text);
  }
  return { text: out, untranslated: fallbacks };
}

module.exports = { processRequest, upsertUser, localiseUpdate };
