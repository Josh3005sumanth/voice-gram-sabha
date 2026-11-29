'use strict';
/* Panchayat-wide settings. Defaults match the published ranking formula. */

const LANGS = ['te', 'hi', 'en'];

function defaults() {
  return {
    voice: { defaultLang: 'te', enabled: ['te', 'hi', 'en'], speed: 1, aiVoice: true },
    ranking: {
      urgency: { low: 1, medium: 1.5, high: 2 },
      recencyDays: 7,
      recencyBoost: 1.2,
      showUnverifiedVotes: false,
      minVotesForAgenda: 0,
    },
    verification: {
      autoVerify: true,
      required: ['name', 'ward', 'houseOrVoter'],
      reasons: [
        'House number does not match the ward roll',
        'This phone is already on the roll of a neighbouring village',
      ],
    },
    notifications: {
      spoken: true,
      sms: true,
      on: ['received', 'approved', 'in_progress', 'done', 'rejected'],
    },
    security: { sessionHours: 12 },
    appearance: { theme: 'system', textSize: 'md', contrast: false },
  };
}

const clamp = (n, lo, hi, fallback) => {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.min(hi, Math.max(lo, x));
};

function merge(saved) {
  const d = defaults();
  const s = saved && typeof saved === 'object' ? saved : {};
  const enabled = Array.isArray(s.voice && s.voice.enabled) ? s.voice.enabled.filter((l) => LANGS.includes(l)) : d.voice.enabled;
  return {
    voice: {
      defaultLang: LANGS.includes(s.voice && s.voice.defaultLang) ? s.voice.defaultLang : d.voice.defaultLang,
      enabled: enabled.length ? enabled : ['te'],
      speed: Math.round(clamp(s.voice && s.voice.speed, 0.8, 1.4, 1) * 10) / 10,
      aiVoice: s.voice && s.voice.aiVoice === false ? false : true,
    },
    ranking: {
      urgency: {
        low: Math.round(clamp(s.ranking && s.ranking.urgency && s.ranking.urgency.low, 0.5, 3, 1) * 10) / 10,
        medium: Math.round(clamp(s.ranking && s.ranking.urgency && s.ranking.urgency.medium, 0.5, 3, 1.5) * 10) / 10,
        high: Math.round(clamp(s.ranking && s.ranking.urgency && s.ranking.urgency.high, 0.5, 3, 2) * 10) / 10,
      },
      recencyDays: Math.round(clamp(s.ranking && s.ranking.recencyDays, 1, 30, 7)),
      recencyBoost: Math.round(clamp(s.ranking && s.ranking.recencyBoost, 1, 2, 1.2) * 10) / 10,
      showUnverifiedVotes: Boolean(s.ranking && s.ranking.showUnverifiedVotes),
      minVotesForAgenda: Math.round(clamp(s.ranking && s.ranking.minVotesForAgenda, 0, 100, 0)),
    },
    verification: {
      autoVerify: !(s.verification && s.verification.autoVerify === false),
      required: ['name', 'ward', 'houseOrVoter'],
      reasons: (Array.isArray(s.verification && s.verification.reasons) ? s.verification.reasons : d.verification.reasons)
        .map((r) => String(r).trim()).filter(Boolean).slice(0, 12),
    },
    notifications: {
      spoken: !(s.notifications && s.notifications.spoken === false),
      sms: !(s.notifications && s.notifications.sms === false),
      on: (Array.isArray(s.notifications && s.notifications.on) ? s.notifications.on : d.notifications.on)
        .map(String).filter((k) => ['received', 'approved', 'in_progress', 'done', 'rejected'].includes(k)),
    },
    security: { sessionHours: Math.round(clamp(s.security && s.security.sessionHours, 1, 72, 12)) },
    appearance: {
      theme: ['light', 'dark', 'system'].includes(s.appearance && s.appearance.theme) ? s.appearance.theme : 'system',
      textSize: ['sm', 'md', 'lg'].includes(s.appearance && s.appearance.textSize) ? s.appearance.textSize : 'md',
      contrast: Boolean(s.appearance && s.appearance.contrast),
    },
  };
}

/** Secretary cannot change the ranking formula. Partial patches keep the other fields. */
function save(current, patch, role) {
  const base = merge(current);
  const p = patch || {};
  const layered = {
    voice: { ...base.voice, ...(p.voice || {}) },
    ranking: {
      ...base.ranking,
      ...(p.ranking || {}),
      urgency: { ...base.ranking.urgency, ...((p.ranking && p.ranking.urgency) || {}) },
    },
    verification: { ...base.verification, ...(p.verification || {}) },
    notifications: { ...base.notifications, ...(p.notifications || {}) },
    security: { ...base.security, ...(p.security || {}) },
    appearance: { ...base.appearance, ...(p.appearance || {}) },
  };
  const next = merge(layered);
  if (role !== 'sarpanch') next.ranking = base.ranking;
  if (!next.verification.reasons.length) next.verification.reasons = defaults().verification.reasons;
  return next;
}

function publicView(settings) {
  const s = merge(settings);
  return {
    voice: s.voice,
    appearance: s.appearance,
    verification: { autoVerify: s.verification.autoVerify },
    notifications: { spoken: s.notifications.spoken },
  };
}

module.exports = { defaults, merge, save, publicView };
