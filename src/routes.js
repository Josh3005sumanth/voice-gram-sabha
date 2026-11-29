'use strict';
/* All JSON API routes for villagers (/api/*) and the sarpanch (/api/admin/*). */
const crypto = require('crypto');
const ai = require('./ai');
const I18N = require('../shared/i18n');
const { send } = require('./http');
const { processRequest, upsertUser, localiseUpdate } = require('./pipeline');
const { rankGroups, voteCounts, dailyCounts } = require('./grouping');
const { seed, WARDS } = require('./seed');
const { TOPICS, classifyLocal } = require('./classify');
const { impactMetrics } = require('./metrics');

const ADMIN_PIN = process.env.ADMIN_PIN || '1234';

function pinOk(req, pin = req.headers['x-admin-pin']) {
  const given = Buffer.from(String(pin || ''));
  const want = Buffer.from(ADMIN_PIN);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

const cleanPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);

function agendaView(store, item, lang, phone) {
  const group = store.find('groups', (g) => g.id === item.groupId);
  if (!group) return null;
  const mine = phone ? store.find('votes', (v) => v.agendaId === item.id && v.phone === phone) : null;
  return {
    id: item.id,
    groupId: group.id,
    ward: group.ward,
    topic: group.topic,
    object: group.object,
    icon: (I18N.ITEMS[group.object] || I18N.ITEMS.other).icon,
    title: group.title,
    status: group.status,
    prompt: I18N.prompt(lang, 'votePrompt', { item: I18N.itemLabel(group.object, lang), n: group.ward }),
    promptEn: I18N.prompt('en', 'votePrompt', { item: I18N.itemLabel(group.object, 'en'), n: group.ward }),
    myVote: mine ? mine.vote : null,
    ...voteCounts(store, item.id),
    createdAt: item.createdAt,
  };
}

function register(router, store) {
  // ---------- public / villager ----------
  router.get('/api/health', (req, res) => send(res, 200, { ok: true, requests: store.data.requests.length }));

  router.get('/api/config', (req, res) => send(res, 200, { wards: WARDS, topics: TOPICS, langs: I18N.LANGS, ai: ai.status() }));

  // Non-sensitive headline numbers for the landing page.
  router.get('/api/public-stats', (req, res) => {
    const reqs = store.data.requests;
    send(res, 200, {
      voices: new Set(reqs.map((r) => r.phone)).size,
      requests: reqs.length,
      issues: store.data.groups.length,
      wards: new Set(reqs.map((r) => r.ward)).size,
      languages: new Set(reqs.map((r) => r.lang)).size,
    });
  });

  router.post('/api/login', (req, res, { body }) => {
    const phone = cleanPhone(body.phone);
    if (phone.length < 10) return send(res, 400, { error: 'Enter a 10-digit phone number' });
    const user = upsertUser(store, { phone, lang: body.lang, ward: body.ward, gender: body.gender, literate: body.literate });
    send(res, 200, { user });
  });

  // Instant, offline topic guess for the villager's confirm card (no LLM call, no storage).
  router.post('/api/preview', (req, res, { body }) => {
    const text = String(body.transcript || '').slice(0, 500);
    if (!text.trim()) return send(res, 422, { error: 'Empty transcript' });
    const c = classifyLocal(text, { lang: body.lang, ward: Number(body.ward) || undefined });
    send(res, 200, { object: c.object, topic: c.topic, urgency: c.urgency, ward: c.ward });
  });

  // Speech-to-text only (Sarvam), so the villager hears the read-back before anything is stored.
  router.post('/api/transcribe', async (req, res, { body }) => {
    const m = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.+)$/.exec(body.audio || '');
    if (!m) return send(res, 400, { error: 'audio data URL required' });
    const buffer = Buffer.from(m[2], 'base64');
    if (buffer.length > 3 * 1024 * 1024) return send(res, 413, { error: 'clip too long' });
    try {
      const transcript = await ai.sarvamTranscribe(buffer, m[1], body.lang);
      send(res, transcript ? 200 : 422, transcript ? { transcript, engine: 'sarvam' } : { error: 'Nothing heard' });
    } catch (err) {
      send(res, err.code === 'KEY_NOT_SET' ? 501 : 502, { error: err.message, fallback: 'browser-speech' });
    }
  });

  router.post('/api/requests', async (req, res, { body }) => {
    const out = await processRequest(store, body);
    send(res, 201, out);
  });

  router.get('/api/my-requests', (req, res, { query }) => {
    const phone = cleanPhone(query.get('phone'));
    const mine = store.filter('requests', (r) => r.phone === phone).slice(-10).reverse();
    send(res, 200, { requests: mine.map(({ id, transcript, summary, topic, createdAt, groupId }) => ({ id, transcript, summary, topic, createdAt, groupId })) });
  });

  router.get('/api/agenda', (req, res, { query }) => {
    const lang = query.get('lang') || 'en';
    const phone = cleanPhone(query.get('phone'));
    const items = store.data.agenda.map((a) => agendaView(store, a, lang, phone)).filter(Boolean);
    send(res, 200, { items });
  });

  router.post('/api/votes', (req, res, { body }) => {
    const phone = cleanPhone(body.phone);
    const vote = body.vote === 'yes' || body.vote === 'no' ? body.vote : I18N.parseYesNo(body.transcript);
    if (!phone || !vote) return send(res, 422, { error: 'Say yes or no', heard: body.transcript || '' });
    const item = store.find('agenda', (a) => a.id === body.agendaId);
    if (!item) return send(res, 404, { error: 'Agenda item not found' });
    const existing = store.find('votes', (v) => v.agendaId === item.id && v.phone === phone);
    if (existing) Object.assign(existing, { vote, via: body.transcript ? 'voice' : 'button', createdAt: new Date().toISOString() });
    else store.insert('votes', { agendaId: item.id, phone, vote, via: body.transcript ? 'voice' : 'button', createdAt: new Date().toISOString() });
    store.save();
    send(res, 200, { vote, ...voteCounts(store, item.id) });
  });

  router.get('/api/updates', (req, res, { query }) => {
    const lang = query.get('lang') || 'en';
    const ward = Number(query.get('ward')) || null;
    const items = store.data.updates
      .slice().reverse()
      // The villager's own ward (and panchayat-wide news) first, then other wards.
      .sort((a, b) => Number(!ward || !b.ward || b.ward === ward) - Number(!ward || !a.ward || a.ward === ward))
      .slice(0, 20)
      .map((u) => ({
        id: u.id, ward: u.ward, statusKey: u.statusKey, mine: !ward || !u.ward || u.ward === ward,
        object: (store.find('groups', (g) => g.id === u.groupId) || {}).object || 'other',
        icon: u.statusKey ? I18N.STATUS[u.statusKey].icon : '📢',
        text: u.text[lang] || u.text.en,
        lang: u.text[lang] && !(u.untranslated || []).includes(lang) ? lang : 'en',
        createdAt: u.createdAt,
      }));
    send(res, 200, { items });
  });

  // Server-side TTS (Sarvam). Without a key the browser's speechSynthesis is used.
  // Prompts repeat constantly ("Tap the mic…"), so cache audio in memory: faster replies, fewer API credits.
  const ttsCache = new Map();
  router.get('/api/tts', async (req, res, { query }) => {
    try {
      const text = (query.get('text') || '').slice(0, 2400);
      const lang = query.get('lang') || 'hi';
      const key = `${lang}|${text}`;
      let audio = ttsCache.get(key);
      if (!audio) {
        audio = await ai.sarvamSpeak(text, lang);
        ttsCache.set(key, audio);
        if (ttsCache.size > 300) ttsCache.delete(ttsCache.keys().next().value);
      }
      send(res, 200, audio, { 'Content-Type': audio.mime || 'audio/wav', 'Cache-Control': 'public, max-age=86400' });
    } catch (err) {
      send(res, err.code === 'KEY_NOT_SET' ? 501 : 502, { error: err.message, fallback: 'browser-speech' });
    }
  });

  // ---------- sarpanch / admin ----------
  router.post('/api/admin/login', (req, res, { body }) => {
    const ok = pinOk(req, body.pin);
    send(res, ok ? 200 : 401, ok ? { ok: true } : { error: 'Wrong PIN' });
  });

  const admin = (handler) => async (req, res, ctx) => (pinOk(req) ? handler(req, res, ctx) : send(res, 401, { error: 'Admin PIN required' }));

  router.get('/api/admin/issues', admin((req, res, { query }) => {
    send(res, 200, { issues: rankGroups(store, { ward: query.get('ward'), topic: query.get('topic') }) });
  }));

  router.get('/api/admin/stats', admin((req, res) => {
    const reqs = store.data.requests;
    const dayAgo = Date.now() - 864e5;
    const byLang = {};
    const byTopic = {};
    const byWard = {};
    for (const r of reqs) {
      byLang[r.lang] = (byLang[r.lang] || 0) + 1;
      byTopic[r.topic] = (byTopic[r.topic] || 0) + 1;
      byWard[r.ward] = (byWard[r.ward] || 0) + 1;
    }
    send(res, 200, {
      requests: reqs.length,
      people: new Set(reqs.map((r) => r.phone)).size,
      issues: store.data.groups.length,
      last24h: reqs.filter((r) => new Date(r.createdAt).getTime() > dayAgo).length,
      viaMissedCall: reqs.filter((r) => r.source === 'missed-call').length,
      agenda: store.data.agenda.length,
      votes: store.data.votes.length,
      byLang,
      byTopic,
      byWard,
      daily: {
        requests: dailyCounts(reqs.map((r) => r.createdAt)),
        votes: dailyCounts(store.data.votes.map((v) => v.createdAt)),
        updates: dailyCounts(store.data.updates.map((u) => u.createdAt)),
      },
      resolved: store.data.groups.filter((g) => g.status === 'resolved').length,
      ai: ai.status(),
    });
  }));

  router.get('/api/admin/impact', admin((req, res) => send(res, 200, impactMetrics(store))));

  router.get('/api/admin/feed', admin((req, res) => {
    const latest = store.data.requests.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
    send(res, 200, { requests: latest });
  }));

  router.post('/api/admin/agenda', admin((req, res, { body }) => {
    const group = store.find('groups', (g) => g.id === body.groupId);
    if (!group) return send(res, 404, { error: 'Issue not found' });
    let item = store.find('agenda', (a) => a.groupId === group.id);
    if (!item) item = store.insert('agenda', { id: store.nextId('a'), groupId: group.id, createdAt: new Date().toISOString() });
    group.onAgenda = true;
    store.save();
    send(res, 201, { item: agendaView(store, item, 'en') });
  }));

  router.get('/api/admin/agenda', admin((req, res) => {
    send(res, 200, { items: store.data.agenda.map((a) => agendaView(store, a, 'en')).filter(Boolean) });
  }));

  router.post('/api/admin/updates', admin(async (req, res, { body }) => {
    const text = String(body.text || '').trim().slice(0, 300);
    const statusKey = I18N.STATUS[body.statusKey] ? body.statusKey : null;
    if (!statusKey && !text) return send(res, 400, { error: 'Pick a status or type a message' });
    const group = body.groupId ? store.find('groups', (g) => g.id === body.groupId) : null;
    const localised = await localiseUpdate({ statusKey, text, object: group?.object, ward: group?.ward });
    if (statusKey === 'done' && group) group.status = 'resolved';
    const update = store.insert('updates', {
      id: store.nextId('u'), groupId: group?.id || null, ward: group?.ward || null, statusKey,
      text: localised.text, untranslated: localised.untranslated, createdAt: new Date().toISOString(),
    });
    send(res, 201, { update, note: localised.untranslated.length ? 'SARVAM_API_KEY not set — free text will be spoken in English; pick a ready-made status for all languages' : null });
  }));

  router.get('/api/admin/updates', admin((req, res) => {
    send(res, 200, { items: store.data.updates.slice().reverse() });
  }));

  router.post('/api/admin/reset', admin((req, res) => send(res, 200, seed(store))));
}

module.exports = { register };
