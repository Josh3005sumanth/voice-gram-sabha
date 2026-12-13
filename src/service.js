'use strict';
/*
 * Domain logic: villagers, consent, requests, groups, votes, agenda,
 * decisions and spoken status updates. Routes stay thin; everything that
 * changes data goes through here so the audit log and live revision stay right.
 */
const crypto = require('crypto');
const catalog = require('../shared/catalog');
const { breakdown, sortRanked, explain } = require('./ranking');
const pipeline = require('./pipeline');
const insight = require('./insight');
const { answerBriefing, DEMO_LINES } = require('./briefing');
const { buildMandal, bucket } = require('./mandal');
const ai = require('./ai');
const sahayak = require('./sahayak');
const { sendSms, hashPassword, verifyPassword, mobileDigits } = require('./auth');
const settingsLib = require('./settings');

const { OBJECTS, TOPICS, STATUS, STATUS_BY_KEY, DECISION_STATUS, LANGS } = catalog;
const DAY = 86400000;
const OPEN = ['open', 'on_agenda', 'inspect', 'deferred'];
const DECIDED = ['approved', 'in_progress', 'rejected'];
const VOTABLE = OPEN;
const REVIEW_LOW = 0.65; // review-queue tab; the villager read-back uses the stricter 0.5
const IST = 5.5 * 3600000;
const istMidnight = (t = Date.now()) => Math.floor((t + IST) / DAY) * DAY - IST;
const STATUS_FOR_TEMPLATE = { 'ST-01': null, 'ST-02': 'on_agenda', 'ST-03': 'approved', 'ST-04': 'inspect', 'ST-05': 'in_progress', 'ST-06': 'done', 'ST-07': 'deferred', 'ST-08': 'rejected' };

const err = (status, code, messageKey = 'VP-32') => Object.assign(new Error(code), { status, code, messageKey });
const nowIso = () => new Date().toISOString();

/* ---------- phone privacy: salted hash for lookup, AES-GCM for follow-up ---------- */
const SECRET = crypto.createHash('sha256').update(process.env.PHONE_SECRET || 'vgs-demo-only-secret-change-me').digest();
const phoneHash = (p) => crypto.createHmac('sha256', SECRET).update(String(p)).digest('hex').slice(0, 32);
function encPhone(p) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', SECRET, iv);
  const enc = Buffer.concat([c.update(String(p), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function decPhone(s) {
  try {
    const b = Buffer.from(s, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', SECRET, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}
const maskPhone = (p) => (p && p.length >= 10 ? `${p.slice(0, 2)}•• ••• •${p.slice(-2)}` : '••••');
const maskList = (p) => { const d = String(p || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `${d.slice(0, 2)}xxxxx${d.slice(-3)}` : '••••'; };
const tokenHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function createService(store) {
  const D = () => store.data;

  /* ---------------- helpers ---------------- */
  // Spam is pulled out of the rank. A deleted account stays counted; only the voice is removed.
  const groupRequests = (g) => D().requests.filter((r) => r.groupId === g.id && r.status === 'confirmed' && !r.spam);
  const villager = (id) => store.get('villagers', id);
  const isVerified = (v) => Boolean(v && v.verification === 'verified' && !v.deletedAt);
  // Ranking counts a vote only when that person is a verified resident.
  const cfg = () => settingsLib.merge(D().settings);
  const groupVotes = (g) => D().votes.filter((v) => v.groupId === g.id && (cfg().ranking.showUnverifiedVotes || isVerified(villager(v.villagerId))));
  const why = (g, now = Date.now()) => breakdown(groupRequests(g), groupVotes(g), now, {
    urgency: cfg().ranking.urgency, recencyDays: cfg().ranking.recencyDays, recencyBoost: cfg().ranking.recencyBoost,
  });

  function womenShare(g) {
    const people = [...new Map(groupRequests(g).map((r) => [r.villagerId, villager(r.villagerId)])).values()].filter(Boolean);
    const known = people.filter((p) => p.gender != null);
    if (people.length < 5 || !known.length) return null;
    return Math.round((known.filter((p) => p.gender === 'f').length / known.length) * 100);
  }

  function groupView(g, now = Date.now()) {
    const w = why(g, now);
    const o = OBJECTS[g.object] || OBJECTS.other;
    return {
      id: g.id, ward: g.ward, topic: g.topic, object: g.object, icon: o.icon, tone: TOPICS[g.topic].tone,
      department: o.department || null,
      title: g.title, status: g.status, onAgenda: Boolean(g.agenda), agenda: g.agenda || null,
      decision: g.decision || null, createdAt: g.createdAt, firstAt: w.firstAt,
      ageDays: w.firstAt ? Math.max(0, Math.floor((now - Date.parse(w.firstAt)) / DAY)) : 0,
      why: { ...w, text: explain(w) }, languages: [...new Set(groupRequests(g).map((r) => r.lang))],
      needsReview: groupRequests(g).some((r) => r.review && r.review.state === 'needs'),
      pipeline: pipelineOf(g), proof: g.proof || null, work: g.work || null, women: womenShare(g),
      promise: insight.assessPromise(g, now),
      priority: insight.priorityBreakdown({
        supporters: w.D, urgency: w.urgency, safety: w.safety,
        text: `${g.summaryEn || ''} ${(g.title && g.title.en) || ''}`,
        due: g.promise && g.promise.due, now,
      }),
      inspection: g.inspection || null,
    };
  }

  function pipelineOf(g) {
    const st = g.status;
    const on = {
      raised: true,
      verified: Boolean(g.verifiedAt) || ['approved', 'in_progress', 'done'].includes(st),
      approved: ['approved', 'in_progress', 'done'].includes(st),
      in_progress: ['in_progress', 'done'].includes(st),
      done: st === 'done',
    };
    const stages = [
      ['raised', 'Raised'], ['verified', 'Verified'], ['approved', 'Approved'], ['in_progress', 'In progress'], ['done', 'Done'],
    ].map(([key, label]) => ({ key, label, on: on[key] }));
    const current = [...stages].reverse().find((s) => s.on).key;
    let next = null;
    if (st !== 'rejected' && st !== 'done') {
      if (!on.verified && !on.approved) next = { stage: 'verified', label: 'Mark verified' };
      else if (st === 'approved') next = { stage: 'in_progress', label: 'Start work' };
      else if (st === 'in_progress') next = { stage: 'done', label: 'Mark done' };
    }
    const back = st === 'done' || st === 'in_progress' || st === 'approved';
    return { current, stages, next, back, canReject: ['on_agenda', 'approved', 'in_progress', 'inspect', 'deferred'].includes(st) };
  }

  function ranked({ ward, topic, status = 'open', q } = {}) {
    const now = Date.now();
    let groups = D().groups.filter((g) => !g.mergedInto && groupRequests(g).length);
    if (status === 'all') { /* every need, including approved, in progress and done */ }
    else if (status === 'open') groups = groups.filter((g) => OPEN.includes(g.status));
    else if (status === 'on_agenda') groups = groups.filter((g) => g.agenda && OPEN.includes(g.status));
    else if (status === 'approved') groups = groups.filter((g) => g.status === 'approved');
    else if (status === 'in_progress') groups = groups.filter((g) => g.status === 'in_progress');
    else if (status === 'decided') groups = groups.filter((g) => DECIDED.includes(g.status));
    else if (status === 'done') groups = groups.filter((g) => g.status === 'done');
    if (ward) groups = groups.filter((g) => g.ward === Number(ward));
    if (topic) groups = groups.filter((g) => g.topic === topic);
    let list = sortRanked(groups.map((g) => groupView(g, now)));
    if (q) {
      const s = String(q).toLowerCase();
      list = list.filter((g) => [g.title.en, g.title.te, g.title.hi, `ward ${g.ward}`, `w${g.ward}`].join(' ').toLowerCase().includes(s)
        || groupRequests(store.get('groups', g.id)).some((r) => String(r.number) === s.replace('#', '')));
    }
    list.forEach((g, i) => { g.rank = i + 1; });
    return list;
  }

  /** Rank among all open groups (stable "#N" used across screens). */
  function openRankOf(groupId) {
    const r = ranked({ status: 'open' }).find((g) => g.id === groupId);
    return r ? r.rank : null;
  }

  /* ---------------- villagers & consent ---------------- */
  function issueToken(v) {
    const token = crypto.randomBytes(24).toString('base64url');
    v.tokens = [...(v.tokens || []).slice(-4), tokenHash(token)];
    store.touch();
    return token;
  }

  /** Find or create a villager and open a session. Ward may be chosen afterwards. */
  function ensureVillager({ phone, lang, ward, channel = 'app' }) {
    const digits = mobileDigits(phone);
    const w = ward == null || ward === '' ? null : Number(ward);
    if (w != null && !D().gp.wards.some((x) => x.n === w)) throw err(400, 'BAD_WARD', 'VP-04b');
    const enabled = cfg().voice.enabled || LANGS;
    const lg = LANGS.includes(lang) && enabled.includes(lang) ? lang : (enabled[0] || 'te');
    const h = phoneHash(digits);
    let v = store.find('villagers', (x) => x.phoneHash === h && !x.deletedAt);
    if (!v) {
      v = store.insert('villagers', { id: store.id('v'), phoneHash: h, phoneEnc: encPhone(digits), phoneMasked: maskPhone(digits), lang: lg, ward: w, channel, gender: null, age: null, literate: null, createdAt: nowIso(), tokens: [] });
    } else {
      v.lang = lg;
      if (w != null) v.ward = w;
    }
    if (!v.phoneList) v.phoneList = maskList(digits);
    refreshVerification(v);
    const token = issueToken(v);
    return { token, villager: publicVillager(v) };
  }

  /* ---------- Voter ID (EPIC) card sign-in ---------- */
  const SAMPLE_EPIC = 'TSK1842901';
  const normEpic = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  const maskEpic = (e) => (e ? e.slice(0, 3) + '•'.repeat(Math.max(1, e.length - 6)) + e.slice(-3) : '');
  const VOTER_NOT_FOUND = {
    te: 'ఈ ఓటర్ కార్డు పంచాయతీ జాబితాలో కనిపించలేదు. మళ్ళీ ప్రయత్నించండి, లేదా మీ ఫోన్ నంబర్‌తో లాగిన్ అవ్వండి.',
    hi: 'यह वोटर कार्ड पंचायत की सूची में नहीं मिला। फिर से कोशिश करें, या अपने फ़ोन नंबर से लॉगिन करें।',
    en: 'We could not find this Voter ID on the panchayat roll. Try again, or sign in with your phone number.',
  };

  /** Find the resident on the roll by EPIC number (or the sample card) and open the same session as OTP. */
  function voterCardLogin(body) {
    const b = body || {};
    const epic = normEpic(b.voterId);
    const roll = (D().residents || []).filter((r) => r.active !== false && r.phoneEnc);
    let hit = epic ? roll.find((r) => normEpic(r.voterId) === epic) : null;
    const sample = b.sample === true || b.sample === 'true';
    if (!hit && sample) {
      hit = roll.find((r) => normEpic(r.voterId) === SAMPLE_EPIC) || roll.find((r) => r.phoneHash === phoneHash('9876500012'));
    }
    const lg = LANGS.includes(b.lang) ? b.lang : 'en';
    const digits = hit ? decPhone(hit.phoneEnc) : null;
    if (!hit || !digits) {
      return { ok: false, status: 404, error: { code: 'VOTER_NOT_FOUND', message: VOTER_NOT_FOUND[lg], message_key: 'voter_not_found' } };
    }
    const session = ensureVillager({ phone: digits, lang: b.lang, ward: hit.ward, channel: 'app' });
    const v = villagerByToken(session.token);
    const shown = normEpic(hit.voterId) || epic;
    v.verification = 'verified';
    v.verifiedAt = v.verifiedAt || nowIso();
    v.verifiedBy = 'voter_card';
    v.residentId = hit.id;
    v.name = v.name || hit.name;
    v.verifyReason = null;
    v.voterIdMasked = maskEpic(shown);
    const mode = ['camera', 'barcode', 'photo', 'sample', 'manual'].includes(b.scanMode) ? b.scanMode : (sample ? 'sample' : 'camera');
    store.audit('villager:' + v.id, 'villager.voter_card_login', 'villager', v.id, { epicPrefix: shown.slice(0, 3), phone: v.phoneMasked, ward: v.ward, scanMode: mode, sample });
    store.touch();
    return {
      ok: true, token: session.token,
      villager: { ...publicVillager(v), id: v.id, name: v.name, ward: v.ward, lang: v.lang, voterIdMasked: v.voterIdMasked, verification: 'verified' },
    };
  }

  function registerVillager(body) {
    if (body.ward == null || body.ward === '') throw err(400, 'BAD_WARD', 'VP-04b');
    return ensureVillager(body);
  }

  function setProfile(v, { ward, lang, name, area, contactPhone } = {}) {
    // v2.23 voice details step: the villager may correct the name read from the card and say where they live.
    if (typeof name === 'string' && name.trim()) v.name = name.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (typeof area === 'string' && area.trim()) v.area = area.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (typeof contactPhone === 'string') {
      const d = contactPhone.replace(/\D/g, '').slice(-10);
      if (d.length === 10) v.contactPhoneMasked = 'XXXXXX' + d.slice(-4);
    }
    if (ward != null && ward !== '') {
      const w = Number(ward);
      if (!D().gp.wards.some((x) => x.n === w)) throw err(400, 'BAD_WARD', 'VP-04b');
      v.ward = w;
    }
    if (LANGS.includes(lang)) v.lang = lang;
    refreshVerification(v);
    store.touch();
    return { villager: publicVillager(v) };
  }

  function findResident(phoneHashValue, ward) {
    return (D().residents || []).find((r) => r.active !== false && r.phoneHash === phoneHashValue && Number(r.ward) === Number(ward));
  }

  /** The roll is the source of truth when auto-verify is on. Turning it off does not un-verify anyone. */
  function refreshVerification(v) {
    const hit = v.ward && findResident(v.phoneHash, v.ward);
    const auto = cfg().verification.autoVerify !== false;
    if (hit && auto) {
      v.verification = 'verified';
      v.verifiedAt = v.verifiedAt || nowIso();
      v.name = v.name || hit.name;
      v.residentId = hit.id;
      v.verifyReason = null;
      return v;
    }
    if (hit) {
      if (!v.verification) v.verification = 'none';
      return v;
    }
    if (!v.verification || v.verification === 'verified') v.verification = 'none';
    return v;
  }

  function assertVerified(v) {
    if (!isVerified(v)) throw err(403, 'NOT_VERIFIED');
  }

  function logoutVillager(v, token) {
    const h = tokenHash(token);
    v.tokens = (v.tokens || []).filter((t) => t !== h);
    store.touch();
    return { ok: true };
  }
  const publicVillager = (v) => ({
    id: v.id, lang: v.lang, ward: v.ward, phone: v.phoneMasked || v.contactPhoneMasked || null, name: v.name || null, area: v.area || null,
    prefs: v.prefs || null,
    verification: v.verification || 'none', verifyReason: v.verifyReason || null,
    consent: hasConsent(v, 'intake'), shareVoice: hasConsent(v, 'voice_share'),
  });
  function villagerByToken(token) {
    if (!token) return null;
    const h = tokenHash(token);
    return store.find('villagers', (v) => !v.deletedAt && (v.tokens || []).includes(h)) || null;
  }
  function hasConsent(v, purpose) {
    const rows = D().consents.filter((c) => c.villagerId === v.id && c.purpose === purpose);
    return rows.length ? rows[rows.length - 1].granted : false;
  }
  function recordConsent(v, { purpose = 'intake', granted, method = 'tap', promptVersion = 'VP-03@1.0', lang, channel = 'app' }) {
    if (!['intake', 'voice_share', 'outbound_calls', 'inclusion_q'].includes(purpose)) throw err(400, 'BAD_PURPOSE');
    const row = store.insert('consents', { id: store.id('c'), villagerId: v.id, purpose, granted: Boolean(granted), method, promptVersion, lang: lang || v.lang, channel, ts: nowIso() });
    return row;
  }
  function declined() { D().counters.declines += 1; store.touch(); return { declines: D().counters.declines }; }

  /* ---------------- requests ---------------- */
  async function createDraft(v, body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    assertVerified(v);
    if (!v.ward) throw err(400, 'BAD_WARD', 'VP-04b');
    if (!hasConsent(v, 'intake')) throw err(403, 'NO_CONSENT', 'VP-03');
    const key = String(body.idempotencyKey || '').slice(0, 80);
    if (key) {
      const prev = store.find('requests', (r) => r.idempotencyKey === key && r.villagerId === v.id);
      if (prev) return requestView(prev, v.lang);
    }
    // Rate limit (F17): at most 12 requests per villager per hour.
    const hourAgo = Date.now() - 3600000;
    if (D().requests.filter((r) => r.villagerId === v.id && Date.parse(r.createdAt) > hourAgo).length >= 12) throw err(429, 'RATE_LIMITED');
    const id = store.id('r');
    const audio = body.audio ? store.saveAudio(id, body.audio) : null;
    if (audio) {
      const dup = store.find('requests', (r) => r.villagerId === v.id && r.audio && r.audio.hash === audio.hash && r.status !== 'discarded');
      if (dup) return requestView(dup, v.lang);
    }
    const lang = LANGS.includes(body.lang) ? body.lang : v.lang;
    const u = await pipeline.understand({
      audio, lang, ward: v.ward,
      browserTranscript: typeof body.transcript === 'string' ? body.transcript.slice(0, 2000) : '',
      topicPicture: typeof body.topicPicture === 'string' ? body.topicPicture : undefined,
    });
    const req = {
      id, number: null, villagerId: v.id, channel: body.channel === 'ivr' ? 'ivr' : 'app', lang,
      audio: audio ? { url: audio.url, mime: audio.mime, bytes: audio.bytes, hash: audio.hash, duration: Number(body.durationS) || null } : null,
      shareVoice: hasConsent(v, 'voice_share'), hidden: false,
      ...u, groupId: null, status: 'draft', retries: Number(body.retries) || 0,
      review: u.lowConfidence || !u.transcript ? { state: 'needs', reason: !u.transcript ? (audio ? 'no_transcript' : 'picture_only') : 'low_confidence' } : null,
      idempotencyKey: key || null, createdAt: body.recordedAt && Date.parse(body.recordedAt) < Date.now() ? new Date(body.recordedAt).toISOString() : nowIso(), confirmedAt: null,
    };
    delete req.lowConfidence;
    if (req.audio && !req.transcript && !body.topicPicture) req.summary = `Voice note, Ward ${req.ward} (listen)`;
    store.insert('requests', req);
    if (body.autoConfirm) await confirm(v, req.id, {});
    return requestView(req, v.lang);
  }

  function requestView(r, lang) {
    const o = OBJECTS[r.object] || OBJECTS.other;
    const low = r.confidence < pipeline.LOW_CONFIDENCE;
    const g = r.groupId ? store.get('groups', r.groupId) : null;
    const others = g ? Math.max(0, why(g).D - 1) : null;
    return {
      id: r.id, number: r.number, status: r.status, ward: r.ward, topic: r.topic, object: r.object, icon: o.icon,
      tone: TOPICS[r.topic].tone, urgency: r.urgency, confidence: r.confidence, lowConfidence: low,
      need: o.need, title: o.title, transcript: r.transcript, engines: r.engines, audio: r.audio ? { url: r.audio.url, duration: r.audio.duration } : null,
      readback: catalog.clips.readback(r.object, r.ward, low),
      sent: r.number ? catalog.clips.sent(r.number, others) : null, others, groupId: r.groupId,
      createdAt: r.createdAt,
      understanding: insight.buildUnderstanding(r, { supporters: 1 }),
      similar: r.status === 'draft' ? similarFor(r) : [],
    };
  }

  function similarFor(r) {
    const open = ranked({ status: 'open', ward: r.ward }).map((g) => ({
      id: g.id, ward: g.ward, object: g.object, topic: g.topic, title: g.title,
      summary: `${(g.title && g.title.en) || ''} ${(g.title && g.title.te) || ''}`,
      people: g.why.D, votes: g.why.Y,
    }));
    return insight.findSimilar(open, {
      ward: r.ward, object: r.object, topic: r.topic, transcript: r.transcript, translation: r.translation, summary: r.summary,
    });
  }

  function ownDraft(v, id) {
    const r = store.get('requests', id);
    if (!r || r.villagerId !== v.id) throw err(404, 'NOT_FOUND');
    return r;
  }

  function editDraft(v, id, transcript) {
    const r = ownDraft(v, id);
    if (r.status !== 'draft') throw err(409, 'NOT_DRAFT');
    const text = String(transcript || '').trim().slice(0, 500);
    r.transcript = text;
    if (text) r.summary = text.slice(0, 180);
    store.touch();
    return requestView(r, v.lang);
  }

  function setPicture(v, id, object) {
    const r = ownDraft(v, id);
    if (!OBJECTS[object]) throw err(400, 'BAD_OBJECT');
    r.object = object; r.topic = OBJECTS[object].topic; r.confidence = 1;
    r.engines = { ...r.engines, classify: 'picture' };
    if (!r.transcript) r.summary = `${OBJECTS[object].need.en} (picture), Ward ${r.ward}`;
    if (r.urgency === 'low') r.urgency = 'medium';
    store.touch();
    return requestView(r, v.lang);
  }

  function attachToGroup(r, opts = {}) {
    let g = opts.separate ? null : pipeline.findGroup(D().groups, r);
    if (!g) {
      const o = OBJECTS[r.object] || OBJECTS.other;
      const prior = D().groups.find((x) => x.ward === r.ward && x.object === r.object && ['done', 'rejected'].includes(x.status));
      g = store.insert('groups', {
        id: store.id('g'), ward: r.ward, topic: r.topic, object: r.object,
        title: r.object === 'other' ? { en: r.summary.slice(0, 60), te: o.title.te, hi: o.title.hi }
        : ((r.asks || []).some((a) => a.key === 'guardrail')
          ? { en: 'Road repair and guardrails', te: 'రోడ్డు మరమ్మతు మరియు గార్డు రేలింగ్', hi: 'सड़क की मरम्मत और रेलिंग' }
          : { ...o.title }),
        summary: { en: r.translation || r.summary, local: r.transcript || '' , lang: r.lang }, summaryEn: r.translation || r.summary,
        status: 'open', agenda: null, decision: null, history: [{ status: 'received', at: r.createdAt }],
        linkedGroupId: prior ? prior.id : null, createdAt: r.createdAt,
      });
    }
    r.groupId = g.id;
    return g;
  }

  async function confirm(v, id, body = {}) {
    const topicPicture = body && body.topicPicture;
    const separate = Boolean(body && body.separate);
    const r = ownDraft(v, id);
    if (topicPicture) setPicture(v, id, topicPicture);
    if (r.status === 'discarded') throw err(409, 'DISCARDED');
    if (r.status !== 'confirmed') {
      assertVerified(v);
      r.status = 'confirmed';
      r.confirmedAt = nowIso();
      r.number = nextNumber();
      attachToGroup(r, { separate });
      if (!r.sample && !r.review) r.review = { state: 'needs', reason: 'new_ticket', at: nowIso() };
      store.audit(`villager:${v.id}`, 'request.confirm', 'request', r.id, { number: r.number, group: r.groupId });
      store.touch();
      // LLM refinement runs after the read-back and only updates the dashboard.
      setImmediate(() => refine(r).catch(() => {}));
    }
    return requestView(r, v.lang);
  }

  function nextNumber() {
    const used = new Set(D().requests.map((x) => x.number).filter(Boolean));
    let n = (D().seq.num || 0) + 1;
    while (used.has(n)) n++;
    D().seq.num = n;
    return n;
  }

  async function refine(r) {
    if (!ai.llmConfig() && !process.env.OLLAMA_URL && !process.env.OLLAMA_BASE_URL) return;
    const out = await pipeline.refineWithLlm(r);
    if (!out) return;
    r.engines = { ...r.engines, classify: `${r.engines.classify}+${out.engine}` };
    if (out.translation && (!r.translation || r.translationSource === 'gist')) r.translation = out.translation;
    if (out.summary) r.summary = out.summary;
    if (out.object && out.object !== r.object && r.confidence < pipeline.LOW_CONFIDENCE && !String(r.engines.classify).startsWith('picture')) {
      recategorise(r.id, { object: out.object }, 'llm');
    }
    store.touch();
  }

  /** Co-sign an open need instead of filing a second ticket. */
  function supportExisting(v, id, groupId) {
    const r = ownDraft(v, id);
    const g = store.get('groups', groupId);
    if (!g || g.mergedInto) throw err(404, 'NOT_FOUND', 'VP-14');
    if (r.status === 'discarded' && r.supportedGroupId === g.id) {
      const w = why(g);
      return { supported: true, already: true, groupId: g.id, people: w.D, yes: w.Y, say: supportSay(v.lang) };
    }
    if (r.status !== 'draft') throw err(409, 'NOT_DRAFT');
    if (!OPEN.includes(g.status)) throw Object.assign(err(400, 'NOT_OPEN'), { message: 'That need is no longer open for support.' });
    const cast = vote(v, { groupId: g.id, value: 'yes', channel: r.channel || 'app' });
    r.status = 'discarded';
    r.supportedGroupId = g.id;
    r.confirmedAt = null;
    store.audit(`villager:${v.id}`, 'request.support', 'request', r.id, { group: g.id });
    store.touch();
    const o = OBJECTS[g.object] || OBJECTS.other;
    return {
      supported: true, already: false, id: r.id, status: 'supported', groupId: g.id,
      title: g.title, need: o.need, ward: g.ward, object: g.object, icon: o.icon,
      people: why(g).D, yes: cast.yes, others: why(g).D,
      say: supportSay(v.lang, g.ward, o.title),
      understanding: insight.buildUnderstanding(r, { supporters: why(g).D }),
    };
  }
  function supportSay(lang, ward, title) {
    const te = title && title.te;
    const hi = title && title.hi;
    const en = title && title.en;
    return {
      te: te ? `మీ మద్దతు వార్డు ${ward} ${te} కి కలిసింది.` : 'మీ మద్దతు ఈ అవసరానికి కలిసింది.',
      hi: hi ? `आपका समर्थन वार्ड ${ward} की ${hi} में जुड़ गया।` : 'आपका समर्थन इस ज़रूरत में जुड़ गया।',
      en: en ? `Your support was added to ${en} in Ward ${ward}.` : 'Your support was added to this need.',
    }[lang] || (en ? `Your support was added to ${en}.` : 'Your support was added.');
  }

  function discard(v, id) {
    const r = ownDraft(v, id);
    if (r.status === 'draft') { r.status = 'discarded'; store.touch(); }
    return { ok: true };
  }

  /* ---------------- villager views ---------------- */
  function timelineFor(g, r) {
    const steps = [];
    const hist = g.history || [];
    const at = (st) => { const h = [...hist].reverse().find((x) => x.status === st); return h ? h.at : null; };
    steps.push({ key: 'received', st: 'ST-01', at: r.createdAt, state: 'done' });
    steps.push({ key: 'verified', label: { en: 'Verified', te: 'ధృవీకరించబడింది', hi: 'जाँच हुई' }, at: g.verifiedAt || null, state: g.verifiedAt ? 'done' : 'next' });
    const agendaAt = at('on_agenda') || (g.agenda && g.agenda.addedAt);
    steps.push({ key: 'on_agenda', st: 'ST-02', at: agendaAt, state: agendaAt ? 'done' : 'next' });
    const decisionKey = ['approved', 'inspect', 'deferred', 'rejected'].find((k) => at(k)) || (['in_progress', 'done'].some((k) => at(k)) ? 'approved' : null);
    if (decisionKey) steps.push({ key: decisionKey, st: STATUS_BY_KEY[decisionKey], at: at(decisionKey), state: 'done' });
    else steps.push({ key: 'approved', st: 'ST-03', at: null, state: 'next' });
    if (decisionKey !== 'rejected') {
      const wAt = at('in_progress');
      const upd = latestUpdate(g);
      steps.push({ key: 'in_progress', st: 'ST-05', at: wAt, plannedAt: !wAt && upd && upd.workDate ? upd.workDate : null, state: wAt ? 'done' : 'next' });
      steps.push({ key: 'done', st: 'ST-06', at: at('done'), state: at('done') ? 'done' : 'next' });
    }
    const lastDone = steps.map((s) => s.state).lastIndexOf('done');
    if (lastDone >= 0) steps[lastDone].state = 'now';
    return steps;
  }
  const latestUpdate = (g) => D().updates.filter((u) => u.groupId === g.id).sort((a, b) => (a.ts < b.ts ? 1 : -1))[0] || null;

  function updateView(u, lang, villagerId) {
    const g = store.get('groups', u.groupId);
    const st = STATUS[u.template];
    const heard = villagerId ? D().deliveries.some((d) => d.updateId === u.id && d.villagerId === villagerId && d.heardAt) : false;
    return {
      id: u.id, template: u.template, statusKey: st.key, label: st.label, text: u.text[lang] || u.text.en,
      note: u.note ? (u.noteLocal && u.noteLocal[lang]) || u.note : null,
      clips: u.clips[lang] || u.clips.en, noteAudio: (u.noteAudio && u.noteAudio[lang]) || null,
      author: u.author, ts: u.ts, heard, new: !heard, groupId: g.id, workDate: u.workDate || null,
      proof: u.template === 'ST-06' && g.proof ? g.proof.url : null,
    };
  }

  function myRequests(v) {
    const mine = D().requests.filter((r) => r.villagerId === v.id && r.status === 'confirmed').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const raised = mine.map((r) => {
      const g = store.get('groups', r.groupId);
      const ups = D().updates.filter((u) => u.groupId === g.id).sort((a, b) => (a.ts < b.ts ? 1 : -1)).map((u) => updateView(u, v.lang, v.id));
      return { ...requestView(r, v.lang), groupTitle: g.title, groupStatus: g.status, timeline: timelineFor(g, r), updates: ups, people: why(g).D };
    });
    const raisedGroups = new Set(mine.map((r) => r.groupId));
    const seen = new Set();
    const joined = [];
    for (const vote of D().votes.filter((x) => x.villagerId === v.id)) {
      if (seen.has(vote.groupId) || raisedGroups.has(vote.groupId)) continue;
      seen.add(vote.groupId);
      const g = store.get('groups', vote.groupId);
      if (!g) continue;
      const o = OBJECTS[g.object] || OBJECTS.other;
      const ups = D().updates.filter((u) => u.groupId === g.id).sort((a, b) => (a.ts < b.ts ? 1 : -1)).map((u) => updateView(u, v.lang, v.id));
      joined.push({
        id: `vote-${g.id}`, joined: true, number: null, status: 'confirmed', ward: g.ward, topic: g.topic, object: g.object,
        icon: o.icon, tone: TOPICS[g.topic].tone, title: g.title, groupTitle: g.title, groupStatus: g.status,
        timeline: timelineFor(g, { createdAt: vote.ts }), updates: ups, people: why(g).D, need: o.need, groupId: g.id,
      });
    }
    return raised.concat(joined);
  }

  function myUpdates(v) {
    return D().deliveries.filter((d) => d.villagerId === v.id).map((d) => {
      const u = store.get('updates', d.updateId);
      if (!u) return null;
      const g = store.get('groups', u.groupId);
      const view = updateView(u, v.lang, v.id);
      return { ...view, title: g ? g.title : null };
    }).filter(Boolean).sort((a, b) => (a.ts < b.ts ? 1 : -1));
  }

  function openNeeds(v) {
    const list = ranked({ status: 'open' }).slice(0, 12);
    return list.sort((a, b) => (Number(a.ward) === Number(v.ward) ? 0 : 1) - (Number(b.ward) === Number(v.ward) ? 0 : 1) || b.why.score - a.why.score).map((g) => {
      const mine = D().votes.filter((x) => x.groupId === g.id && x.villagerId === v.id).sort((a, b) => (a.ts < b.ts ? 1 : -1))[0];
      const total = g.why.Y + g.why.N;
      const block = !isVerified(v) ? 'unverified' : Number(v.ward) !== Number(g.ward) ? 'ward' : null;
      return { ...g, myVote: mine ? mine.value : null, canVote: !block, block,
        votes: { yes: g.why.Y, no: g.why.N, total, yesPct: total ? Math.round((g.why.Y / total) * 100) : 0 },
        question: catalog.clips.vote(g.object, g.ward), needClip: catalog.clips.need(g.object, g.ward) };
    });
  }

  function vote(v, { groupId, value, transcript, channel = 'app' }) {
    assertVerified(v);
    const g = store.get('groups', groupId);
    if (!g || !VOTABLE.includes(g.status)) throw err(404, 'NOT_VOTABLE', 'VP-14');
    if (Number(v.ward) !== Number(g.ward)) throw Object.assign(err(403, 'WRONG_WARD'), { message: `Only Ward ${g.ward} residents can vote on this.` });
    let val = value;
    if (!val && transcript) val = catalog.matchAnswer(transcript);
    if (!['yes', 'no'].includes(val)) throw err(422, 'VOTE_UNCLEAR', 'VP-14');
    // One vote per phone: a new vote replaces the old one.
    store.remove('votes', (x) => x.groupId === groupId && x.villagerId === v.id);
    store.insert('votes', { id: store.id('vt'), groupId, villagerId: v.id, value: val, channel, method: transcript ? 'voice' : 'tap', ts: nowIso() });
    const w = why(g);
    return { value: val, yes: w.Y, no: w.N, total: w.Y + w.N, yesPct: w.Y + w.N ? Math.round((w.Y / (w.Y + w.N)) * 100) : 0 };
  }

  function deleteMe(v) {
    v.deletedAt = nowIso();
    v.phoneEnc = null; v.phoneMasked = 'deleted'; v.tokens = []; v.gender = null; v.age = null; v.literate = null;
    for (const r of D().requests.filter((x) => x.villagerId === v.id)) {
      r.transcript = ''; r.shareVoice = false; r.hidden = true;
      if (r.audio) { try { require('fs').rmSync(require('path').join(store.mediaDir, require('path').basename(r.audio.url)), { force: true }); } catch {} r.audio = null; }
    }
    store.audit(`villager:${v.id}`, 'villager.delete', 'villager', v.id);
    return { ok: true, prompt: 'VP-33' };
  }

  /* ---------------- console ---------------- */
  function audienceOf(g) {
    const raisers = new Set(groupRequests(g).map((r) => r.villagerId));
    const voters = new Set(groupVotes(g).map((x) => x.villagerId).filter((id) => !raisers.has(id)));
    const all = [...raisers, ...voters].map(villager).filter((x) => x && !x.deletedAt);
    const by = (f) => all.reduce((m, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});
    return { total: all.length, raised: raisers.size, voted: voters.size, channel: by((x) => x.channel), lang: by((x) => x.lang), ids: all.map((x) => x.id) };
  }

  function groupDetail(id, role = 'sarpanch') {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    const view = groupView(g);
    view.rank = openRankOf(g.id);
    view.openCount = ranked({ status: 'open' }).length;
    const reqs = groupRequests(g).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const people = [...new Map(reqs.map((r) => [r.villagerId, villager(r.villagerId)])).values()].filter(Boolean);
    const known = (f) => people.filter((p) => p[f] != null);
    const share = (arr, pred) => (arr.length ? Math.round((arr.filter(pred).length / arr.length) * 100) : null);
    const enough = people.length >= 5; // groups under 5 people: no breakdowns (privacy)
    const clips = reqs.filter((r) => r.audio && r.shareVoice && !r.hidden).slice(0, 6).map((r) => {
      const p = villager(r.villagerId) || {};
      return { requestId: r.id, number: r.number, url: r.audio.url, duration: r.audio.duration, lang: r.lang, channel: r.channel, createdAt: r.createdAt,
        transcript: r.transcript, translation: r.translationSource === 'gist' ? null : r.translation, who: enough ? { gender: p.gender, age: p.age } : null };
    });
    const conf = reqs.length ? Math.round((reqs.reduce((n, r) => n + (r.confidence || 0), 0) / reqs.length) * 100) : 0;
    return {
      ...view, summary: g.summary, confidence: conf, reviewed: reqs.some((r) => r.review && r.review.state === 'reviewed'),
      clips, sampleOf: reqs.length, sharedCount: reqs.filter((r) => r.audio && r.shareVoice && !r.hidden).length,
      who: enough ? {
        people: people.length, women: share(known('gender'), (p) => p.gender === 'f'),
        app: people.filter((p) => p.channel === 'app').length, ivr: people.filter((p) => p.channel === 'ivr').length,
        aged60: share(known('age'), (p) => p.age >= 60),
        langs: reqs.reduce((m, r) => { m[r.lang] = (m[r.lang] || 0) + 1; return m; }, {}),
      } : { people: people.length, hidden: true },
      wardCounts: reqs.reduce((m, r) => { m[r.ward] = (m[r.ward] || 0) + 1; return m; }, {}),
      requests: reqs.map((r) => ({ id: r.id, number: r.number, lang: r.lang, channel: r.channel, createdAt: r.createdAt, summary: r.summary, confidence: r.confidence,
        phone: role === 'secretary' ? (decPhone((villager(r.villagerId) || {}).phoneEnc || '') || 'deleted') : (villager(r.villagerId) || {}).phoneMasked })),
      updates: D().updates.filter((u) => u.groupId === g.id).sort((a, b) => (a.ts < b.ts ? 1 : -1)).map((u) => updateView(u, 'en')),
      audience: (({ ids, ...rest }) => rest)(audienceOf(g)),
      history: g.history,
    };
  }

  function addToAgenda(id, actor, meetingDate) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    if (!g.agenda) {
      const min = cfg().ranking.minVotesForAgenda || 0;
      if (min && why(g).Y < min) throw Object.assign(err(400, 'FEW_VOTES'), { message: `This need needs at least ${min} yes votes before it can go on the agenda.` });
      const order = D().groups.filter((x) => x.agenda && OPEN.includes(x.status)).length + 1;
      g.agenda = { addedAt: nowIso(), meetingDate: meetingDate || D().gp.nextMeeting.date, order };
      if (g.status === 'open') g.status = 'on_agenda';
      g.history.push({ status: 'on_agenda', at: g.agenda.addedAt });
      store.audit(actor, 'agenda.add', 'group', g.id);
      // Everyone who raised it hears "It is on the Gram Sabha agenda" (ST-02).
      publishUpdate(g.id, { template: 'ST-02' }, actor, { silentHistory: true });
    }
    return groupView(g);
  }
  function removeFromAgenda(id, actor) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    if (g.agenda) { g.agenda = null; if (g.status === 'on_agenda') g.status = 'open'; store.audit(actor, 'agenda.remove', 'group', g.id); }
    return groupView(g);
  }

  function agenda() {
    const items = D().groups.filter((g) => g.agenda && !g.mergedInto).map((g) => groupView(g));
    items.sort((a, b) => (a.status === 'on_agenda' ? 0 : 1) - (b.status === 'on_agenda' ? 0 : 1) || b.why.score - a.why.score);
    items.forEach((g, i) => { g.order = i + 1; });
    return { meeting: D().gp.nextMeeting, items, decided: items.filter((g) => !OPEN.includes(g.status) || g.decision).length };
  }

  function decide(id, body, actor) {
    const src = body && typeof body === 'object' ? body : {};
    const decision = src.decision;
    const note = typeof src.note === 'string' ? src.note.slice(0, 500) : '';
    const workDate = src.workDate || null;
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    const onAgendaNow = g.agenda && g.status === 'on_agenda';
    const laterReject = decision === 'reject' && g.agenda && ['approved', 'in_progress', 'inspect', 'deferred'].includes(g.status);
    if (!onAgendaNow && !laterReject) throw Object.assign(err(400, 'NOT_ON_AGENDA'), { message: 'Only a need that is on the Gram Sabha agenda can be decided.' });
    const template = DECISION_STATUS[decision];
    if (!template) throw Object.assign(err(400, 'BAD_DECISION'), { message: 'Choose approve, inspect, defer, or reject.' });
    const actions = insight.extractActions(note);
    g.decision = { value: decision, note: note || '', workDate: workDate || null, at: nowIso(), by: actor, actions: actions.items };
    store.audit(actor, 'decision', 'group', g.id, { decision });
    const u = publishUpdate(g.id, { template, note, workDate }, actor);
    if (decision !== 'reject') {
      const first = actions.items[0] || {};
      const due = (typeof workDate === 'string' && workDate) || first.due || null;
      if (due || first.owner || first.commitment || src.lead) {
        writePromise(g, {
          due, lead: src.lead || first.owner || null, department: src.department || null,
          commitment: src.commitment || first.commitment || note || null,
        }, actor);
      }
    }
    return { group: groupView(g), update: u, actions: actions.items };
  }

  function writePromise(g, fields, actor) {
    const prev = g.promise || {};
    const dueRaw = fields.due ? String(fields.due).slice(0, 10) : (prev.due || null);
    const due = dueRaw && /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw : (prev.due || null);
    g.promise = {
      due,
      lead: fields.lead ? String(fields.lead).slice(0, 80) : (prev.lead || null),
      department: fields.department ? String(fields.department).slice(0, 80) : (prev.department || null),
      commitment: fields.commitment ? String(fields.commitment).slice(0, 200) : (prev.commitment || null),
      setAt: nowIso(),
      setBy: actor,
    };
    g.history.push({ status: 'promise', at: g.promise.setAt, note: g.promise.commitment });
  }

  function setPromise(id, fields, actor) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    if (!['approved', 'in_progress', 'on_agenda', 'inspect', 'deferred'].includes(g.status)) {
      throw Object.assign(err(400, 'BAD_STAGE'), { message: 'A promise can be set on a scheduled or approved need.' });
    }
    const src = fields && typeof fields === 'object' ? fields : {};
    const due = src.due || src.workDate || null;
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(String(due).slice(0, 10))) {
      throw Object.assign(err(400, 'BAD_DATE'), { message: 'Use a due date like 2026-12-20.' });
    }
    writePromise(g, {
      due: due ? String(due).slice(0, 10) : null,
      lead: typeof src.lead === 'string' ? src.lead : null,
      department: typeof src.department === 'string' ? src.department : null,
      commitment: typeof src.commitment === 'string' ? src.commitment : null,
    }, actor);
    store.audit(actor, 'promise.set', 'group', g.id, { due: g.promise.due, lead: g.promise.lead });
    store.touch();
    return { promise: insight.assessPromise(g), group: groupView(g) };
  }

  function promiseBoard(now = Date.now()) {
    const items = D().groups.filter((g) => !g.mergedInto).map((g) => insight.assessPromise(g, now)).filter(Boolean);
    items.sort((a, b) => (a.state === 'overdue' ? 0 : a.state === 'on_track' ? 1 : 2) - (b.state === 'overdue' ? 0 : b.state === 'on_track' ? 1 : 2) || String(a.due || '9').localeCompare(String(b.due || '9')));
    return { items, summary: insight.accountability(items) };
  }

  function agendaSheet(now = Date.now()) {
    const ag = agenda();
    const proposed = ranked({ status: 'open' });
    const source = ag.items.length ? ag.items : proposed.slice(0, 8);
    const gp = D().gp || {};
    const board = promiseBoard(now);
    return {
      village: gp.full || gp.name,
      district: gp.district, state: gp.state, sample: Boolean(gp.sample),
      date: gp.nextMeeting && gp.nextMeeting.date,
      time: gp.nextMeeting && gp.nextMeeting.time,
      place: gp.nextMeeting && gp.nextMeeting.place,
      items: source.map((g, i) => ({
        order: i + 1, id: g.id, title: g.title, ward: g.ward, status: g.status,
        people: g.why.D, yes: g.why.Y, no: g.why.N, score: g.why.score, why: g.why.text,
        urgency: g.why.urgency, onAgenda: Boolean(g.onAgenda),
      })),
      overdue: board.items.filter((p) => p.state === 'overdue'),
      accountability: board.summary,
      minutes: gp.minutes || null,
      signoff: {
        sarpanch: ((gp.officials || []).find((o) => o.role === 'sarpanch')) || { name: 'Sarpanch', title: 'Sarpanch' },
        secretary: ((gp.officials || []).find((o) => o.role === 'secretary')) || { name: 'Secretary', title: 'Secretary' },
      },
    };
  }

  function saveMinutes(text, actor) {
    const raw = typeof text === 'string' ? text.slice(0, 4000) : '';
    const actions = insight.extractActions(raw);
    D().gp.minutes = { text: raw, actions: actions.items, at: nowIso(), by: actor, engine: actions.engine };
    store.audit(actor, 'minutes.save', 'gp', D().gp.id, { actions: actions.items.length });
    store.touch();
    return D().gp.minutes;
  }

  function saveInspection(id, text, actor) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    const raw = typeof text === 'string' ? text.slice(0, 2000) : '';
    const actions = insight.extractActions(raw);
    g.inspection = { text: raw, actions: actions.items, at: nowIso(), by: actor, engine: actions.engine };
    store.audit(actor, 'inspection.note', 'group', g.id);
    store.touch();
    return { inspection: g.inspection, group: groupView(g) };
  }

  function updateTexts(g, template, workDate) {
    const st = STATUS[template];
    const o = OBJECTS[g.object] || OBJECTS.other;
    const wd = workDate ? new Date(`${workDate}T12:00:00+05:30`).getDay() : null;
    const text = {}; const clips = {};
    for (const lang of LANGS) {
      const frame = { en: `News from your panchayat about ${o.title.en}:`, hi: `${o.title.hi} के बारे में आपकी पंचायत से खबर:`, te: `${o.title.te} గురించి మీ పంచాయతీ నుండి సమాచారం:` }[lang];
      const names = { en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'], te: ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'] };
      const due = wd != null && template === 'ST-05' ? { en: ` Expected by ${names.en[wd]}.`, hi: ` ${names.hi[wd]} तक पूरा होने की उम्मीद है।`, te: ` ${names.te[wd]} లోపు పూర్తవుతుందని అంచనా.` }[lang] : '';
      const work = wd != null && template === 'ST-03' ? ` ${catalog.promptScripts(lang)[`WS-${wd}`]}` : '';
      text[lang] = `${frame} ${st[lang]}${work}${due}`;
      clips[lang] = catalog.clips.update(g.object, template, work ? wd : null);
    }
    return { text, clips, workDay: wd };
  }

  function previewUpdate(id, { template = 'ST-03', note = '', workDate = null }) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    const t = updateTexts(g, template, workDate);
    return { ...t, note, audience: (({ ids, ...rest }) => rest)(audienceOf(g)), number: (groupRequests(g)[0] || {}).number || null };
  }

  function legalStatus(from, to) {
    if (!to || to === from) return true;
    const line = ['open', 'on_agenda', 'approved', 'in_progress', 'done'];
    if (line.indexOf(from) === line.indexOf(to) + 1) return true;
    const allowed = {
      on_agenda: ['open'],
      approved: ['on_agenda'],
      inspect: ['on_agenda'],
      deferred: ['on_agenda'],
      in_progress: ['approved'],
      done: ['in_progress'],
      rejected: ['on_agenda', 'approved', 'in_progress', 'inspect', 'deferred'],
    };
    return (allowed[to] || []).includes(from);
  }

  function publishUpdate(id, { template, note = '', workDate = null }, actor, opts = {}) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    if (!STATUS[template]) throw err(400, 'BAD_TEMPLATE');
    const nextStatus = STATUS_FOR_TEMPLATE[template];
    if (nextStatus && !legalStatus(g.status, nextStatus)) {
      throw Object.assign(err(400, 'BAD_STAGE'), { message: 'That update would skip a step. Move the need with the status buttons.' });
    }
    const t = updateTexts(g, template, workDate);
    const u = store.insert('updates', {
      id: store.id('u'), groupId: g.id, template, note: String(note || '').slice(0, 500), noteLocal: null, noteAudio: null,
      text: t.text, clips: t.clips, workDate: workDate || null, author: actor, ts: nowIso(), audience: 0,
    });
    const newStatus = STATUS_FOR_TEMPLATE[template];
    if (newStatus && g.status !== newStatus) {
      g.status = newStatus;
      if (!opts.silentHistory || newStatus !== 'on_agenda') g.history.push({ status: newStatus, at: u.ts, updateId: u.id });
    }
    const noteCfg = cfg().notifications;
    const statusKey = { 'ST-01': 'received', 'ST-03': 'approved', 'ST-05': 'in_progress', 'ST-06': 'done', 'ST-08': 'rejected' }[template];
    const notify = noteCfg.spoken !== false && (!statusKey || (noteCfg.on || []).includes(statusKey));
    const aud = audienceOf(g);
    u.audience = notify ? aud.total : 0;
    if (notify) for (const vid of aud.ids) {
      const v = villager(vid);
      store.insert('deliveries', { id: store.id('d'), updateId: u.id, villagerId: vid, channel: v.channel, lang: v.lang, state: v.channel === 'ivr' ? 'call_queued' : 'in_app', heardAt: null, ts: u.ts });
    }
    store.audit(actor, 'update.publish', 'group', g.id, { template, audience: u.audience });
    if (notify && actor !== 'seed' && noteCfg.sms !== false && (process.env.SMS_WEBHOOK_URL || '').trim()) {
      for (const vid of aud.ids) {
        const person = villager(vid);
        const phone = person && decPhone(person.phoneEnc || '');
        if (phone) sendSms(phone, u.text.en).catch((e) => console.warn('[sms] status:', e.message));
      }
    }
    if (u.note) setImmediate(() => voiceNote(u).catch((e) => console.warn('[update] note audio:', e.message)));
    return { id: u.id, template, text: u.text, clips: u.clips, audience: aud.total, channel: aud.channel, lang: aud.lang };
  }

  /** Dynamic part of an update (the sarpanch's note): translated + synthesised when Sarvam is set. */
  async function voiceNote(u) {
    if (!ai.status().sarvam) return;
    u.noteLocal = {}; u.noteAudio = {};
    for (const lang of LANGS) {
      try {
        const text = (await ai.sarvamTranslate(u.note, 'auto', lang).catch(() => null)) || u.note;
        u.noteLocal[lang] = text;
        const buf = await ai.sarvamSpeak(text, lang);
        u.noteAudio[lang] = store.saveBuffer(`${u.id}-note-${lang}.mp3`, buf);
      } catch (e) { console.warn('[update] note', lang, e.message); }
    }
    store.touch();
  }

  function markHeard(v, updateId) {
    const d = store.find('deliveries', (x) => x.updateId === updateId && x.villagerId === v.id);
    if (d && !d.heardAt) { d.heardAt = nowIso(); store.touch(); }
    return { ok: true };
  }

  /* ---------------- secretary ---------------- */
  function reviewQueue(tab = 'needs') {
    const today = new Date(istMidnight());
    let list = D().requests.filter((r) => r.status === 'confirmed');
    if (tab === 'needs') list = list.filter((r) => r.review && r.review.state === 'needs');
    else if (tab === 'low') list = list.filter((r) => r.confidence < REVIEW_LOW && (!r.review || r.review.state !== 'reviewed'));
    else if (tab === 'flagged') list = list.filter((r) => r.review && r.review.state === 'flagged');
    else if (tab === 'reviewed') list = list.filter((r) => r.review && r.review.state === 'reviewed' && Date.parse(r.review.at) >= today.getTime());
    list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const counts = {
      needs: D().requests.filter((r) => r.status === 'confirmed' && r.review && r.review.state === 'needs').length,
      low: D().requests.filter((r) => r.status === 'confirmed' && r.confidence < REVIEW_LOW && (!r.review || r.review.state !== 'reviewed')).length,
      flagged: D().requests.filter((r) => r.status === 'confirmed' && r.review && r.review.state === 'flagged').length,
      reviewed: D().requests.filter((r) => r.review && r.review.state === 'reviewed' && Date.parse(r.review.at) >= today.getTime()).length,
    };
    return { counts, items: list.map(reviewItem) };
  }

  function reviewItem(r) {
    const g = store.get('groups', r.groupId);
    const sims = D().groups.filter((x) => !x.mergedInto && OPEN.includes(x.status) && x.id !== r.groupId && (x.topic === r.topic || x.ward === r.ward))
      .map((x) => ({ x, s: (x.topic === r.topic ? 0.5 : 0) + (x.ward === r.ward ? 0.3 : 0) + (x.object === r.object ? 0.14 : 0) + 0.2 * pipeline.jaccard(x.summaryEn || x.title.en, r.translation || r.summary) }))
      .sort((a, b) => b.s - a.s).slice(0, 2)
      .map(({ x, s }) => ({ id: x.id, title: x.title, ward: x.ward, object: x.object, icon: (OBJECTS[x.object] || OBJECTS.other).icon, tone: TOPICS[x.topic].tone, people: why(x).D, similar: Math.min(99, Math.round(s * 100)) }));
    return {
      id: r.id, number: r.number, lang: r.lang, channel: r.channel, createdAt: r.createdAt, transcript: r.transcript, translation: r.translationSource === 'gist' ? null : r.translation,
      summary: r.summary, confidence: r.confidence, candidates: r.candidates || [], object: r.object, topic: r.topic, ward: r.ward,
      icon: (OBJECTS[r.object] || OBJECTS.other).icon, tone: TOPICS[r.topic].tone, review: r.review, hidden: r.hidden,
      audio: r.audio ? { url: r.audio.url, duration: r.audio.duration } : null, group: g ? { id: g.id, title: g.title, people: why(g).D } : null, similar: sims,
    };
  }

  function reviewed(r, actor, state = 'reviewed', reason) {
    r.review = { state, reason: reason || (r.review && r.review.reason) || null, at: nowIso(), by: actor };
  }

  function recategorise(reqId, { object, ward }, actor) {
    const r = store.get('requests', reqId);
    if (!r) throw err(404, 'NOT_FOUND');
    if (object && !OBJECTS[object]) throw err(400, 'BAD_OBJECT');
    const before = { object: r.object, ward: r.ward, groupId: r.groupId };
    if (object) { r.object = object; r.topic = OBJECTS[object].topic; }
    if (ward) r.ward = Number(ward);
    if (r.status === 'confirmed' && (r.object !== before.object || r.ward !== before.ward)) { r.groupId = null; attachToGroup(r); cleanupGroup(before.groupId); }
    if (actor !== 'llm') { r.confidence = 1; reviewed(r, actor); }
    store.audit(actor, 'request.recategorise', 'request', r.id, { before, after: { object: r.object, ward: r.ward, groupId: r.groupId } });
    return reviewItem(r);
  }

  function mergeRequest(reqId, groupId, actor) {
    const r = store.get('requests', reqId);
    const g = store.get('groups', groupId);
    if (!r || !g) throw Object.assign(err(404, 'NOT_FOUND'), { message: 'That request is no longer in the queue.' });
    const before = r.groupId;
    const previousReview = r.review ? { ...r.review } : null;
    r.groupId = g.id; r.object = g.object; r.topic = g.topic; r.ward = g.ward;
    reviewed(r, actor);
    cleanupGroup(before);
    store.audit(actor, 'request.merge', 'request', r.id, { from: before, into: g.id });
    return Object.assign(reviewItem(r), { undo: { requestId: r.id, groupId: before, review: previousReview }, people: why(g).D });
  }

  function restoreRequest(reqId, { groupId, review }, actor) {
    const r = store.get('requests', reqId);
    const g = store.get('groups', groupId);
    if (!r || !g) throw Object.assign(err(404, 'NOT_FOUND'), { message: 'That earlier group is no longer available.' });
    const current = r.groupId;
    if (g.mergedInto === 'empty') g.mergedInto = null;
    r.groupId = g.id;
    r.object = g.object; r.topic = g.topic; r.ward = g.ward;
    r.review = review || { state: 'needs', reason: 'restored', at: nowIso(), by: actor };
    cleanupGroup(current);
    store.audit(actor, 'request.undo', 'request', r.id, { groupId });
    return reviewItem(r);
  }

  function splitRequest(reqId, actor) {
    const r = store.get('requests', reqId);
    if (!r) throw err(404, 'NOT_FOUND');
    const before = r.groupId;
    const o = OBJECTS[r.object] || OBJECTS.other;
    const g = store.insert('groups', { id: store.id('g'), ward: r.ward, topic: r.topic, object: r.object, title: r.object === 'other' ? { en: String(r.summary || r.transcript || 'Need').slice(0, 60), te: o.title.te, hi: o.title.hi } : { ...o.title },
      summary: { en: r.translation || r.summary, local: r.transcript, lang: r.lang }, summaryEn: r.translation || r.summary, status: 'open', agenda: null, decision: null,
      history: [{ status: 'received', at: r.createdAt }], linkedGroupId: before, createdAt: nowIso() });
    r.groupId = g.id;
    reviewed(r, actor);
    cleanupGroup(before);
    store.audit(actor, 'request.split', 'request', r.id, { from: before, into: g.id });
    return reviewItem(r);
  }

  function mergeGroups(srcId, dstId, actor) {
    const s = store.get('groups', srcId); const d = store.get('groups', dstId);
    if (!s || !d || s.id === d.id) throw err(400, 'BAD_MERGE');
    for (const r of D().requests.filter((x) => x.groupId === s.id)) { r.groupId = d.id; r.object = d.object; r.topic = d.topic; }
    for (const v of D().votes.filter((x) => x.groupId === s.id)) {
      if (D().votes.some((x) => x.groupId === d.id && x.villagerId === v.villagerId)) v.dropped = true; else v.groupId = d.id;
    }
    store.data.votes = D().votes.filter((v) => !v.dropped);
    s.mergedInto = d.id;
    store.audit(actor, 'group.merge', 'group', s.id, { into: d.id });
    return groupView(d);
  }

  function cleanupGroup(id) {
    const g = id && store.get('groups', id);
    if (g && !groupRequests(g).length && !g.agenda) g.mergedInto = 'empty';
  }

  function moderate(reqId, action, actor, body) {
    const r = store.get('requests', reqId);
    if (!r) throw Object.assign(err(404, 'NOT_FOUND'), { message: 'That request is no longer in the queue.' });
    const note = body && body.reason ? String(body.reason).trim().slice(0, 200) : '';
    if (action === 'approve') reviewed(r, actor);
    else if (action === 'flag') reviewed(r, actor, 'flagged', note || 'Flagged for another look');
    else if (action === 'hide') { r.hidden = true; r.spam = true; reviewed(r, actor, r.review ? r.review.state : 'reviewed', note || (r.review && r.review.reason)); }
    else if (action === 'unhide') { r.hidden = false; r.spam = false; }
    else throw Object.assign(err(400, 'BAD_ACTION'), { message: 'That action is not available.' });
    store.audit(actor, `request.${action}`, 'request', r.id);
    return reviewItem(r);
  }

  /* ---------------- KPIs ---------------- */
  function summary() {
    const now = Date.now();
    const t0 = istMidnight(now); const y0 = t0 - DAY;
    const conf = D().requests.filter((r) => r.status === 'confirmed');
    const today = conf.filter((r) => Date.parse(r.createdAt) >= t0);
    const yesterday = conf.filter((r) => { const t = Date.parse(r.createdAt); return t >= y0 && t < t0; });
    const since = now - 30 * DAY;
    const ids = new Set([...conf.filter((r) => Date.parse(r.createdAt) >= since).map((r) => r.villagerId), ...D().votes.filter((v) => Date.parse(v.ts) >= since).map((v) => v.villagerId)]);
    const people = [...ids].map(villager).filter((v) => v && !v.deletedAt);
    const pct = (arr, pred) => (arr.length ? Math.round((arr.filter(pred).length / arr.length) * 100) : 0);
    const wards = D().gp.wards.map((w) => ({ n: w.n, people: people.filter((p) => p.ward === w.n).length }));
    const ag = agenda();
    const open = ranked({ status: 'open' });
    return {
      gp: D().gp, rev: D().rev,
      newToday: today.length, deltaYesterday: today.length - yesterday.length, ivrToday: today.filter((r) => r.channel === 'ivr').length,
      peopleHeard: people.length, wardsCovered: wards.filter((w) => w.people > 0).length,
      women: pct(people.filter((p) => p.gender), (p) => p.gender === 'f'),
      inclusion: { women: pct(people.filter((p) => p.gender), (p) => p.gender === 'f'), cantRead: pct(people.filter((p) => p.literate != null), (p) => p.literate === false), aged60: pct(people.filter((p) => p.age), (p) => p.age >= 60), ivr: pct(people, (p) => p.channel === 'ivr') },
      wards, onAgenda: ag.items.filter((g) => g.status === 'on_agenda').length, votesOpen: ag.items.filter((g) => VOTABLE.includes(g.status)).length,
      openGroups: open.length, openPeople: new Set(open.flatMap((g) => groupRequests(store.get('groups', g.id)).map((r) => r.villagerId))).size,
      review: reviewQueue('needs').counts, declines: D().counters.declines,
      pendingUsers: D().villagers.filter((v) => !v.deletedAt && v.verification === 'pending').length,
      accountability: promiseBoard().summary,
    };
  }

  function recentUpdates(limit = 30) {
    return [...D().updates].sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, limit).map((u) => {
      const g = store.get('groups', u.groupId);
      const view = updateView(u, 'en');
      return { ...view, groupTitle: g ? g.title : null, ward: g ? g.ward : null, object: g ? g.object : null, icon: g ? (OBJECTS[g.object] || OBJECTS.other).icon : 'megaphone' };
    });
  }

  function exportCsv() {
    const esc = (s) => {
      let t = String(s == null ? '' : s);
      if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const rows = [['request_no', 'date', 'ward', 'topic', 'object', 'urgency', 'group', 'group_status', 'language', 'channel', 'transcript', 'translation', 'confidence', 'stt_engine']];
    for (const r of D().requests.filter((x) => x.status === 'confirmed').sort((a, b) => a.number - b.number)) {
      const g = store.get('groups', r.groupId) || { title: { en: '' }, status: '' };
      rows.push([r.number, r.createdAt.slice(0, 10), r.ward, r.topic, r.object, r.urgency, g.title.en, g.status, r.lang, r.channel, r.hidden ? '[hidden]' : r.transcript, r.translation, r.confidence, r.engines && r.engines.stt]);
    }
    return rows.map((row) => row.map(esc).join(',')).join('\n');
  }

  function safeProps(p) {
    if (!p || typeof p !== 'object') return null;
    const out = {};
    for (const [k, v] of Object.entries(p).slice(0, 12)) if (['string', 'number', 'boolean'].includes(typeof v)) out[String(k).slice(0, 30)] = typeof v === 'string' ? v.slice(0, 120) : v;
    return out;
  }
  function logEvent(type, props) {
    store.data.events.push({ type: String(type).slice(0, 40), props: safeProps(props), ts: nowIso() });
    if (store.data.events.length > 3000) store.data.events.splice(0, 500);
    store.touch();
  }

  /* ---------------- ward roll and users ---------------- */
  function cleanAadhaar(row) {
    const raw = String(row.aadhaar || row.aadhaar_last4 || row.aadhaarLast4 || '');
    const digits = raw.replace(/\D/g, '');
    if (!digits) return null;
    if (digits.length !== 4) throw err(400, 'BAD_AADHAAR');
    return digits;
  }

  function addResident(row) {
    let digits;
    try { digits = mobileDigits(row.phone); }
    catch (e) { throw Object.assign(err(400, 'BAD_PHONE'), { message: e.message }); }
    const ward = Number(row.ward);
    if (!D().gp.wards.some((w) => w.n === ward)) throw err(400, 'BAD_WARD');
    const aadhaarLast4 = cleanAadhaar(row);
    const h = phoneHash(digits);
    const fields = {
      name: String(row.name || 'Resident').trim().slice(0, 80) || 'Resident',
      phoneHash: h, phoneEnc: encPhone(digits), phoneMasked: maskPhone(digits), phoneList: maskList(digits),
      ward, voterId: String(row.voterId || row.voter_id || '').slice(0, 32),
      houseNo: String(row.houseNo || row.house_no || '').slice(0, 32),
      aadhaarLast4, active: true, updatedAt: nowIso(),
    };
    let existing = (D().residents || []).find((r) => r.phoneHash === h && Number(r.ward) === ward);
    if (existing) Object.assign(existing, fields);
    else existing = store.insert('residents', { id: store.id('rs'), ...fields, createdAt: nowIso() });
    for (const v of D().villagers) {
      if (!v.deletedAt && v.phoneHash === h && Number(v.ward) === ward) refreshVerification(v);
    }
    store.touch();
    return { id: existing.id, name: existing.name, ward: existing.ward, phone: existing.phoneList, houseNo: existing.houseNo, voterId: existing.voterId, aadhaarLast4: existing.aadhaarLast4 };
  }

  function importResidents(csv) {
    const lines = String(csv || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) throw err(400, 'EMPTY_CSV');
    const head = splitCsv(lines[0]).map((s) => s.trim().toLowerCase().replace(/\s+/g, '_'));
    const rows = [];
    const errors = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsv(lines[i]);
      const o = {};
      head.forEach((h, n) => { o[h] = (cols[n] || '').trim(); });
      try { rows.push(addResident(o)); } catch (e) { errors.push({ line: i + 1, code: e.code || 'BAD_ROW' }); }
    }
    return { added: rows.length, errors };
  }

  function splitCsv(line) {
    const out = [];
    let cur = '';
    let q = false;
    for (const ch of String(line)) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function editResident(id, row) {
    const r = (D().residents || []).find((x) => x.id === id);
    if (!r) throw err(404, 'NOT_FOUND');
    if (row.name) r.name = String(row.name).slice(0, 80);
    if (row.houseNo != null || row.house_no != null) r.houseNo = String(row.houseNo || row.house_no || '').slice(0, 32);
    if (row.voterId != null || row.voter_id != null) r.voterId = String(row.voterId || row.voter_id || '').slice(0, 32);
    if (row.ward != null) {
      const ward = Number(row.ward);
      if (!D().gp.wards.some((w) => w.n === ward)) throw err(400, 'BAD_WARD');
      r.ward = ward;
    }
    if (row.aadhaarLast4 != null || row.aadhaar_last4 != null || row.aadhaar != null) r.aadhaarLast4 = cleanAadhaar(row);
    r.updatedAt = nowIso();
    store.touch();
    return { id: r.id, name: r.name, ward: r.ward, phone: r.phoneList, houseNo: r.houseNo, voterId: r.voterId, aadhaarLast4: r.aadhaarLast4 };
  }

  function submitClaim(v, body) {
    const name = String(body.name || '').trim().slice(0, 80);
    if (name.length < 2) throw err(400, 'BAD_NAME');
    const ward = Number(body.ward || v.ward);
    if (!D().gp.wards.some((w) => w.n === ward)) throw err(400, 'BAD_WARD');
    const aadhaarLast4 = cleanAadhaar(body);
    v.name = name;
    v.ward = ward;
    v.claim = {
      name, ward, houseNo: String(body.houseNo || '').slice(0, 32), voterId: String(body.voterId || '').slice(0, 32), aadhaarLast4, at: nowIso(),
    };
    refreshVerification(v);
    if (v.verification !== 'verified') {
      v.verification = 'pending';
      v.verifyReason = null;
    }
    store.audit(`villager:${v.id}`, 'verify.claim', 'villager', v.id, { ward, name });
    store.touch();
    return { villager: publicVillager(v) };
  }

  function userRow(v, role) {
    const requests = D().requests.filter((r) => r.villagerId === v.id && r.status === 'confirmed').length;
    const votes = D().votes.filter((x) => x.villagerId === v.id).length;
    const phone = role === 'secretary' ? (decPhone(v.phoneEnc || '') || v.phoneMasked) : (v.phoneList || v.phoneMasked);
    return {
      id: v.id, name: v.name || '—', phone, ward: v.ward, verification: v.verification || 'none',
      verifyReason: v.verifyReason || null, claim: v.claim || null,
      createdAt: v.createdAt, requests, votes,
    };
  }

  function listUsers({ q, ward, status, role }) {
    let rows = D().villagers.filter((v) => !v.deletedAt);
    if (ward) rows = rows.filter((v) => Number(v.ward) === Number(ward));
    if (status) rows = rows.filter((v) => (v.verification || 'none') === status);
    rows = rows.map((v) => userRow(v, role));
    if (q) {
      const s = String(q).toLowerCase();
      rows = rows.filter((v) => [v.name, v.phone, v.ward, v.verification].join(' ').toLowerCase().includes(s));
    }
    rows.sort((a, b) => (a.verification === 'pending' ? 0 : 1) - (b.verification === 'pending' ? 0 : 1) || String(b.createdAt).localeCompare(String(a.createdAt)));
    const audit = D().audit.filter((a) => /verify\.|users\.|residents\./.test(a.action)).slice(-40).reverse();
    return { users: rows, audit, pending: D().villagers.filter((v) => !v.deletedAt && v.verification === 'pending').length };
  }

  function decideUser(id, { decision, reason }, actor) {
    const v = store.get('villagers', id);
    if (!v || v.deletedAt) throw err(404, 'NOT_FOUND');
    const whyText = String(reason || '').trim().slice(0, 200);
    if (!whyText) throw err(400, 'REASON_REQUIRED');
    if (decision === 'approve') {
      v.name = v.name || (v.claim && v.claim.name) || 'Resident';
      const phone = decPhone(v.phoneEnc || '');
      if (phone && v.ward) {
        addResident({
          name: v.name, phone, ward: v.ward,
          houseNo: v.claim && v.claim.houseNo, voterId: v.claim && v.claim.voterId, aadhaarLast4: v.claim && v.claim.aadhaarLast4,
        });
      }
      v.verification = 'verified';
      v.verifiedAt = nowIso();
      v.verifyReason = whyText;
    } else if (decision === 'reject') {
      v.verification = 'rejected';
      v.verifyReason = whyText;
      v.verifiedAt = null;
    } else throw err(400, 'BAD_DECISION');
    store.audit(actor, `verify.${decision}`, 'villager', v.id, { reason: whyText });
    store.touch();
    return userRow(v, 'secretary');
  }

  function usersCsv(role) {
    const rows = listUsers({ role }).users;
    const head = 'name,phone,ward,verification,signed_up,requests,votes';
    const body = rows.map((u) => [u.name, u.phone, u.ward, u.verification, u.createdAt, u.requests, u.votes].map(csvCell).join(','));
    return `${head}\n${body.join('\n')}\n`;
  }
  const csvCell = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  function advanceNeed(id, { stage, note, photo, assignee, workDate }, actor) {
    const g = store.get('groups', id);
    if (!g) throw err(404, 'NOT_FOUND');
    const who = String(assignee || '').trim().slice(0, 80);
    const when = workDate || null;
    const deny = (message) => { throw Object.assign(err(400, 'BAD_STAGE'), { message }); };
    if (stage === 'verified') {
      if (!['open', 'on_agenda'].includes(g.status) || g.verifiedAt) deny('This need is already verified, or it is past that step.');
      g.verifiedAt = nowIso();
      g.history.push({ status: 'verified', at: g.verifiedAt });
      const u = publishUpdate(g.id, { template: 'ST-01', note: note || 'The panchayat verified this need.' }, actor);
      store.audit(actor, 'need.verified', 'group', g.id);
      return { group: groupView(g), update: u };
    }
    if (stage === 'in_progress') {
      if (g.status !== 'approved') deny('Approve this need in the Gram Sabha before starting work.');
      g.work = { assignee: who || null, expected: when, at: nowIso() };
      if (who || when) writePromise(g, { due: when, lead: who || null, commitment: note || null }, actor);
      const line = note || (who ? `Work has started. ${who} is doing it.` : 'Work has started.');
      const u = publishUpdate(id, { template: 'ST-05', note: line, workDate: when }, actor);
      store.audit(actor, 'need.in_progress', 'group', g.id, g.work);
      return { group: groupView(g), update: u };
    }
    if (stage === 'done') {
      if (g.status !== 'in_progress') deny('Start the work before marking it done.');
      if (photo) saveProof(g, photo);
      const u = publishUpdate(id, { template: 'ST-06', note: note || 'The work is complete.' }, actor);
      store.audit(actor, 'need.done', 'group', g.id, { proof: Boolean(g.proof) });
      return { group: groupView(g), update: u, proof: g.proof || null };
    }
    if (stage === 'back') {
      const order = ['on_agenda', 'approved', 'in_progress', 'done'];
      const idx = order.indexOf(g.status);
      if (idx <= 0) deny('This need cannot move back from here.');
      const template = { on_agenda: 'ST-02', approved: 'ST-03', in_progress: 'ST-05' }[order[idx - 1]];
      const u = publishUpdate(id, { template, note: note || 'Moved back one step.' }, actor);
      store.audit(actor, 'need.back', 'group', g.id, { to: g.status });
      return { group: groupView(g), update: u };
    }
    if (stage === 'reject') {
      if (!['on_agenda', 'approved', 'in_progress', 'inspect', 'deferred'].includes(g.status)) deny('Only a need on the agenda, or one already approved, can be rejected.');
      const out = decide(id, { decision: 'reject', note: note || 'Not taken up for now.' }, actor);
      store.audit(actor, 'need.reject', 'group', g.id);
      return out;
    }
    throw err(400, 'BAD_STAGE');
  }

  function saveProof(g, dataUrl) {
    const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(dataUrl || '');
    if (!m) throw err(400, 'BAD_PHOTO');
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > 1500000) throw err(413, 'TOO_LARGE');
    const ext = m[1].includes('png') ? 'png' : 'jpg';
    g.proof = { url: store.saveBuffer(`${g.id}-proof.${ext}`, buf), at: nowIso() };
  }

  function similarNeed(v, object, slots) {
    if (!object) return null;
    const wantsGuard = ((slots && slots.asks) || []).some((a) => a.key === 'guardrail');
    const titled = (g) => /guardrail|రేలింగ్|रेलिंग/i.test(`${g.title.en} ${g.title.te} ${g.title.hi}`);
    const hit = ranked({ status: 'open', ward: v.ward }).find((g) => {
      if (g.object !== object) return false;
      if (wantsGuard) return titled(g);
      if (object === 'road' && titled(g)) return false;
      return true;
    });
    if (!hit) return null;
    return { groupId: hit.id, title: hit.title, ward: hit.ward, object: hit.object, people: hit.why.D, votes: hit.why.Y };
  }

  async function sahayakTurn(v, body) {
    assertVerified(v);
    const lang = LANGS.includes(body.lang) ? body.lang : v.lang;
    if (body.action === 'join') {
      const cast = vote(v, { groupId: body.groupId, value: 'yes', channel: 'app' });
      return { step: 'done', joined: true, vote: cast, say: { en: 'Your voice is added to this need.', te: 'మీ మాట ఈ అవసరానికి కలిసింది.', hi: 'आपकी बात इस ज़रूरत में जुड़ गई।' }[lang], clips: ['VP-13'], captions: true };
    }
    if (body.action === 'split' || body.action === 'file') {
      const slots = body.slots || {};
      const parts = body.action === 'split' ? (slots.parts || []) : [body.which === 'first' && slots.parts ? slots.parts[0] : null].filter(Boolean);
      const jobs = parts.length ? parts : [null];
      const tickets = [];
      for (const part of jobs) {
        const transcript = part
          ? (part.excerpt || slots.problem || '')
          : [slots.problem, slots.landmark, slots.since, slots.howMany, slots.crop].filter(Boolean).join('. ');
        const object = (part && part.object) || slots.object;
        const draft = await createDraft(v, {
          transcript, lang, topicPicture: object,
          idempotencyKey: body.idempotencyKey || `sahayak-${v.id}-${object || 'need'}-${String(transcript).slice(0, 48)}`,
        });
        tickets.push(draft.status === 'confirmed' ? draft : await confirm(v, draft.id, {}));
      }
      const sent = tickets[0];
      const nums = tickets.map((t) => t.number).join(', ');
      const say = tickets.length > 1
        ? { en: `Sent two requests. Your numbers are ${nums}.`, te: `రెండు విన్నపాలు పంపించాము. మీ సంఖ్యలు ${nums}.`, hi: `दो अर्ज़ियाँ भेज दीं। आपके नंबर ${nums} हैं।` }[lang]
        : { en: `Sent. Your request number is ${sent.number}.`, te: `పంపించాము. మీ సంఖ్య ${sent.number}.`, hi: `भेज दिया। आपका नंबर ${sent.number} है।` }[lang];
      return { step: 'done', ticket: sent, tickets, say, clips: catalog.clips.sent(sent.number, sent.others || 0) };
    }
    const spoken = await sahayak.turn({ lang, ward: v.ward, transcript: body.transcript, slots: body.slots, step: body.step });
    if (spoken.step === 'confirm') spoken.duplicate = similarNeed(v, spoken.slots && spoken.slots.object, spoken.slots);
    return spoken;
  }

  function viewSettings() {
    const gp = D().gp || {};
    return {
      settings: settingsLib.merge(D().settings),
      gp: {
        nameEn: gp.name && gp.name.en, district: gp.district, state: gp.state,
        officeEn: gp.office || (gp.nextMeeting && gp.nextMeeting.place && gp.nextMeeting.place.en) || 'Panchayat office',
        meetingDate: gp.nextMeeting && gp.nextMeeting.date, meetingTime: gp.nextMeeting && gp.nextMeeting.time,
        wards: (gp.wards || []).map((w) => ({ n: w.n, en: w.name && w.name.en })),
      },
      staff: (D().staff || []).map((s) => ({ username: s.username, name: s.name, role: s.role })),
      smsConfigured: Boolean((process.env.SMS_WEBHOOK_URL || '').trim()),
      voiceProvider: ai.status().sarvam ? 'Sarvam Bulbul' : 'Recorded clips',
    };
  }
  function updateSettings(patch, role, actor) {
    D().settings = settingsLib.save(D().settings, patch.settings || {}, role);
    const gp = D().gp;
    const p = patch.gp || {};
    if (p.nameEn) gp.name = { ...gp.name, en: String(p.nameEn).slice(0, 60) };
    if (p.district) gp.district = String(p.district).slice(0, 40);
    if (p.state) gp.state = String(p.state).slice(0, 40);
    if (p.officeEn && gp.nextMeeting) gp.nextMeeting.place = { ...(gp.nextMeeting.place || {}), en: String(p.officeEn).slice(0, 80) };
    if (gp.nextMeeting && (p.meetingDate || p.meetingTime)) {
      if (p.meetingDate) gp.nextMeeting.date = String(p.meetingDate).slice(0, 10);
      if (p.meetingTime) gp.nextMeeting.time = String(p.meetingTime).slice(0, 5);
    }
    if (Array.isArray(p.wards)) {
      for (const w of p.wards) {
        const row = (gp.wards || []).find((x) => x.n === Number(w.n));
        if (row && w.en) row.name = { ...row.name, en: String(w.en).slice(0, 40) };
      }
    }
    store.audit(actor, 'settings.save', 'gp', gp.id, { role });
    store.touch();
    return viewSettings();
  }
  function changeStaffPassword(username, current, nextPassword) {
    const staff = (D().staff || []).find((s) => s.username === username);
    if (!staff || !verifyPassword(current || '', staff.passwordHash)) throw Object.assign(err(401, 'BAD_LOGIN'), { message: 'That current password is not right.' });
    if (String(nextPassword || '').length < 8) throw Object.assign(err(400, 'WEAK_PASSWORD'), { message: 'Use at least 8 characters.' });
    staff.passwordHash = hashPassword(nextPassword);
    store.audit(`staff:${username}`, 'password.change', 'staff', staff.id);
    store.touch();
    return { ok: true };
  }
  function addStaffAccount({ username, name, role, password }, actor, callerRole) {
    const user = String(username || '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9-]{2,20}$/.test(user)) throw Object.assign(err(400, 'BAD_USERNAME'), { message: 'Username should be 3–21 letters, starting with a letter.' });
    if ((D().staff || []).some((s) => s.username === user)) throw Object.assign(err(409, 'TAKEN'), { message: 'That username is already in use.' });
    if (!['sarpanch', 'secretary'].includes(role)) throw Object.assign(err(400, 'BAD_ROLE'), { message: 'Role must be sarpanch or secretary.' });
    if (role === 'sarpanch' && callerRole !== 'sarpanch') throw Object.assign(err(403, 'FORBIDDEN'), { message: 'Only the sarpanch can add another sarpanch.' });
    if (String(password || '').length < 8) throw Object.assign(err(400, 'WEAK_PASSWORD'), { message: 'Use at least 8 characters.' });
    const row = store.insert('staff', {
      id: store.id('st'), username: user, name: String(name || user).slice(0, 60), role,
      passwordHash: hashPassword(password), phone: '', initials: user.slice(0, 2).toUpperCase(), title: role === 'sarpanch' ? 'Sarpanch' : 'Secretary',
    });
    store.audit(actor, 'staff.add', 'staff', row.id, { role });
    return { username: row.username, name: row.name, role: row.role };
  }
  function revokeSessions() {
    D().sessions = [];
    store.touch();
    return { ok: true };
  }
  function briefingSnapshot() {
    const gp = D().gp || {};
    const open = ranked({ status: 'open' });
    const board = promiseBoard();
    return {
      village: (gp.name && gp.name.en) || 'Kondapur',
      wards: (gp.wards || []).map((w) => ({ n: w.n, name: w.name && w.name.en })),
      issues: open.map((g) => ({
        rank: g.rank, id: g.id, title: g.title && g.title.en, ward: g.ward, topic: g.topic, object: g.object,
        people: g.why.D, score: g.why.score, urgency: g.why.urgency,
      })),
      promises: board.items.map((p) => ({
        title: p.title && p.title.en, ward: p.ward, state: p.state, due: p.due, lead: p.lead,
        daysOverdue: p.daysOverdue, commitment: p.commitment,
      })),
    };
  }

  function briefing(text) {
    const query = typeof text === 'string' ? text.slice(0, 400) : '';
    const answer = answerBriefing(query, briefingSnapshot());
    return { ...answer, voice: ai.status().sarvam ? 'sarvam' : 'browser', fallback: 'browser-speech' };
  }

  function mandalView() {
    const open = ranked({ status: 'open' });
    const all = ranked({ status: 'all' });
    const board = promiseBoard();
    const topics = { water: 0, roads: 0, sanitation: 0, power: 0 };
    for (const g of open) {
      const key = bucket(g.topic, g.object);
      if (key) topics[key] += 1;
    }
    const gp = D().gp || {};
    return buildMandal({
      name: (gp.name && gp.name.en) || 'Kondapur',
      open: open.length,
      resolved: all.filter((g) => g.status === 'done').length,
      overdue: board.summary.overdue,
      voices: summary().peopleHeard,
      topics,
    });
  }

  const DEMO_PHONES = { 1: '9700000101', 2: '9700000102', 3: '9876500012', 4: '9700000104' };

  function demoLine(body) {
    const src = body && typeof body === 'object' ? body : {};
    const sample = DEMO_LINES.find((s) => s.id === src.id);
    return {
      transcript: sample ? sample.transcript : (typeof src.transcript === 'string' ? src.transcript.slice(0, 500) : ''),
      lang: sample ? sample.lang : (['te', 'hi', 'en'].includes(src.lang) ? src.lang : 'en'),
      ward: sample ? sample.ward : (Number(src.ward) || 3),
      label: sample ? sample.label : 'Custom',
      id: sample ? sample.id : null,
    };
  }

  function demoSpeaker(ward, lang) {
    const phone = DEMO_PHONES[ward] || DEMO_PHONES[3];
    if (phone !== '9876500012') {
      const h = phoneHash(phone);
      const have = (D().residents || []).find((r) => r.phoneHash === h && Number(r.ward) === Number(ward));
      if (!have) addResident({ name: 'Demo speaker', phone, ward, houseNo: `${ward}-demo` });
    }
    const session = ensureVillager({ phone, lang, ward });
    const v = villagerByToken(session.token);
    if (!hasConsent(v, 'intake')) recordConsent(v, { purpose: 'intake', granted: true, method: 'tap', lang });
    return v;
  }

  async function demoPreview(body) {
    const line = demoLine(body);
    const u = await pipeline.understand({ lang: line.lang, ward: line.ward, browserTranscript: line.transcript });
    const open = ranked({ status: 'open', ward: line.ward }).map((g) => ({
      id: g.id, ward: g.ward, object: g.object, topic: g.topic, title: g.title,
      summary: `${(g.title && g.title.en) || ''} ${(g.title && g.title.te) || ''}`,
      people: g.why.D, votes: g.why.Y,
    }));
    const similar = insight.findSimilar(open, {
      ward: u.ward, object: u.object, topic: u.topic, transcript: u.transcript, translation: u.translation, summary: u.summary,
    });
    return {
      id: line.id, label: line.label, lang: line.lang, ward: line.ward, transcript: line.transcript,
      understanding: insight.buildUnderstanding({ ...u, lang: line.lang }),
      similar, engine: 'offline-rules',
    };
  }

  async function demoFile(body) {
    const line = demoLine(body);
    const v = demoSpeaker(line.ward, line.lang);
    const draft = await createDraft(v, {
      transcript: line.transcript, lang: line.lang,
      idempotencyKey: `demo-${v.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    });
    const wantSupport = Boolean(body && (body.support || body.supportGroupId));
    const groupId = (body && body.supportGroupId) || (draft.similar && draft.similar[0] && draft.similar[0].groupId);
    if (wantSupport && groupId) {
      const joined = supportExisting(v, draft.id, groupId);
      return { filed: 'support', ...joined, understanding: draft.understanding };
    }
    const sent = await confirm(v, draft.id, { separate: Boolean(body && body.separate) });
    return { filed: 'request', request: sent };
  }

  function setPrefs(v, prefs) {
    const body = prefs || {};
    v.prefs = {
      textSize: ['sm', 'md', 'lg'].includes(body.textSize) ? body.textSize : ((v.prefs && v.prefs.textSize) || 'md'),
      speed: Math.round(Math.min(1.4, Math.max(0.8, Number(body.speed) || (v.prefs && v.prefs.speed) || 1)) * 10) / 10,
      replayIntro: body.replayIntro !== false,
      notifySpoken: body.notifySpoken !== false,
      theme: ['light', 'dark', 'system'].includes(body.theme) ? body.theme : ((v.prefs && v.prefs.theme) || 'system'),
      contrast: body.contrast == null ? Boolean(v.prefs && v.prefs.contrast) : Boolean(body.contrast),
    };
    if (['te', 'hi', 'en'].includes(body.lang)) v.lang = body.lang;
    store.touch();
    return { villager: publicVillager(v) };
  }

  return {
    registerVillager, ensureVillager, voterCardLogin, setProfile, logoutVillager, villagerByToken, publicVillager, recordConsent, declined, hasConsent,
    viewSettings, updateSettings, changeStaffPassword, addStaffAccount, revokeSessions, setPrefs,
    addResident, importResidents, editResident, submitClaim, listUsers, decideUser, usersCsv, advanceNeed, sahayakTurn,
    createDraft, confirm, discard, setPicture, editDraft, requestView, myRequests, myUpdates, openNeeds, vote, deleteMe, markHeard,
    ranked, groupView, groupDetail, addToAgenda, removeFromAgenda, agenda, decide, previewUpdate, publishUpdate,
    reviewQueue, recategorise, mergeRequest, restoreRequest, splitRequest, mergeGroups, moderate, summary, recentUpdates, exportCsv, logEvent, audienceOf,
    supportExisting, setPromise, promiseBoard, agendaSheet, saveMinutes, saveInspection,
    briefing, mandalView, demoPreview, demoFile, demoLines: () => DEMO_LINES,
    _phone: { phoneHash, encPhone, decPhone, maskPhone },
  };
}

module.exports = { createService, OPEN, DECIDED };
