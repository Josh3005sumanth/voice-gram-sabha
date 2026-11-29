'use strict';
/*
 * Missed-call / IVR simulator (docs/05 V-14, VP-20 to VP-25).
 * There is no telephony vendor in this release. The browser keypad at /ivr
 * and these webhooks drive the same state machine as the villager app:
 * language → record → read-back → request number → vote → goodbye.
 * Keys: 1 yes / Telugu / send, 2 Hindi / retry / no, 3 English / hear needs, 9 replay.
 */
const crypto = require('crypto');
const catalog = require('../shared/catalog');

const SAMPLE = {
  te: 'మా ఇంటి దగ్గర చేతి పంపు రెండు నెలల నుంచి పని చేస్తలేదు',
  hi: 'मंदिर के पास वाला हैंडपंप दो महीने से खराब है',
  en: 'The handpump near the temple has been broken for two months',
};
const LANG_KEY = { 1: 'te', 2: 'hi', 3: 'en' };

function createIvr(svc) {
  const calls = new Map();

  function play(list, lang) {
    return list.map((id) => (typeof id === 'string' ? { lang, id } : id));
  }
  function clip(lang, id) { return { lang, id }; }

  function welcome() {
    return { step: 'lang', play: [clip('te', 'VP-20'), clip('hi', 'VP-20'), clip('en', 'VP-20')], gather: '1239' };
  }

  function villager(c) {
    const digits = String(c.from || '').replace(/\D/g, '').slice(-10);
    const phone = digits.length === 10 ? digits : '9811100123';
    const r = svc.registerVillager({ phone, lang: c.lang, ward: c.ward || 3, channel: 'ivr' });
    c.token = r.token;
    const v = svc.villagerByToken(r.token);
    if (!svc.hasConsent(v, 'intake')) svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'ivr', lang: c.lang, promptVersion: 'VP-20@1.0' });
    return v;
  }

  function missed(body = {}) {
    const callSid = crypto.randomBytes(8).toString('hex');
    calls.set(callSid, { step: 'lang', from: body.CallFrom || body.from || '', lang: 'te', ward: 3, at: Date.now() });
    if (calls.size > 200) {
      const oldest = [...calls.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) calls.delete(oldest[0]);
    }
    return { callSid, ...welcome() };
  }

  async function flow(body = {}) {
    const c = calls.get(body.callSid);
    if (!c) {
      const err = new Error('NO_CALL');
      err.status = 404;
      err.code = 'NO_CALL';
      throw err;
    }
    c.at = Date.now();
    const key = String(body.digits || '').replace(/\D/g, '').slice(-1);
    if (c.step === 'lang') {
      if (key === '9' || !LANG_KEY[key]) return { callSid: body.callSid, ...welcome() };
      c.lang = LANG_KEY[key];
      c.step = 'record';
      return { callSid: body.callSid, step: 'record', lang: c.lang, play: play(['VP-21'], c.lang), gather: '1234567890', record: true };
    }
    if (c.step === 'record') {
      if (key === '9' && !body.transcript && !body.audio) {
        return { callSid: body.callSid, step: 'record', lang: c.lang, play: play(['VP-21'], c.lang), gather: '1234567890', record: true };
      }
      const v = villager(c);
      const transcript = (body.transcript || '').trim() || (!body.audio ? SAMPLE[c.lang] : '');
      c.attempt = (c.attempt || 0) + 1;
      const draft = await svc.createDraft(v, {
        audio: body.audio || null,
        transcript,
        lang: c.lang,
        channel: 'ivr',
        durationS: body.durationS || null,
        idempotencyKey: `ivr-${body.callSid}-${c.attempt}`,
        topicPicture: body.topicPicture || null,
      });
      c.draftId = draft.id;
      c.readback = draft.readback;
      c.step = 'confirm';
      c.simulated = !body.transcript && !body.audio;
      return {
        callSid: body.callSid, step: 'confirm', lang: c.lang, request: draft, simulated: c.simulated,
        play: play(draft.readback.concat(['VP-22']), c.lang), gather: '129',
      };
    }
    if (c.step === 'confirm') {
      const v = svc.villagerByToken(c.token);
      if (key === '2') {
        if (c.draftId) svc.discard(v, c.draftId);
        c.step = 'record';
        return { callSid: body.callSid, step: 'record', lang: c.lang, play: play(['VP-09', 'VP-21'], c.lang), gather: '1234567890', record: true };
      }
      if (key === '9' || key !== '1') {
        return { callSid: body.callSid, step: 'confirm', lang: c.lang, play: play((c.readback || ['GEN-01']).concat(['VP-22']), c.lang), gather: '129' };
      }
      const sent = await svc.confirm(v, c.draftId, {});
      c.number = sent.number;
      c.groupId = sent.groupId;
      c.step = 'after';
      return { callSid: body.callSid, step: 'after', lang: c.lang, request: sent, play: play((sent.sent || ['VP-10']).concat(['VP-23']), c.lang), gather: '39' };
    }
    if (c.step === 'after') {
      if (key === '9') {
        const v = svc.villagerByToken(c.token);
        const mine = svc.myRequests(v).find((r) => r.id === c.draftId);
        return { callSid: body.callSid, step: 'after', lang: c.lang, play: play((mine && mine.sent ? mine.sent : catalog.clips.number(c.number)).concat(['VP-23']), c.lang), gather: '39' };
      }
      if (key !== '3') return { callSid: body.callSid, step: 'after', lang: c.lang, play: play(['VP-23'], c.lang), gather: '39' };
      const v = svc.villagerByToken(c.token);
      const needs = svc.openNeeds(v);
      c.voteGroup = needs[0] ? needs[0].id : null;
      c.step = 'vote';
      const q = c.voteGroup ? needs[0].question : ['VP-12i'];
      return { callSid: body.callSid, step: 'vote', lang: c.lang, play: play(q.concat(['VP-24']), c.lang), gather: '129', groupId: c.voteGroup };
    }
    if (c.step === 'vote') {
      if (key === '9') {
        const v = svc.villagerByToken(c.token);
        const needs = svc.openNeeds(v);
        const g = needs.find((n) => n.id === c.voteGroup) || needs[0];
        return { callSid: body.callSid, step: 'vote', lang: c.lang, play: play((g ? g.question : ['VP-12i']).concat(['VP-24']), c.lang), gather: '129' };
      }
      if (c.voteGroup && (key === '1' || key === '2')) {
        const v = svc.villagerByToken(c.token);
        const vote = svc.vote(v, { groupId: c.voteGroup, value: key === '1' ? 'yes' : 'no', channel: 'ivr' });
        c.step = 'bye';
        return { callSid: body.callSid, step: 'bye', lang: c.lang, vote, play: play(['VP-13', 'VP-25'], c.lang), gather: '' };
      }
      return { callSid: body.callSid, step: 'vote', lang: c.lang, play: play(['VP-14', 'VP-24'], c.lang), gather: '129' };
    }
    return { callSid: body.callSid, step: 'bye', lang: c.lang, play: play(['VP-25'], c.lang), gather: '' };
  }

  return { missed, flow };
}

module.exports = { createIvr, SAMPLE };
