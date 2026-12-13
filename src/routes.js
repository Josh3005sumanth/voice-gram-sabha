'use strict';
/*
 * HTTP API v1 (docs/06 §8). JSON over HTTPS. Errors are
 * { error: { code, message_key } } where message_key is a recorded prompt
 * ID, so the villager app always has something to PLAY, never silence.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { send } = require('./http');
const ai = require('./ai');
const catalog = require('../shared/catalog');
const { createTts } = require('./tts');
const { version, build } = require('./version');
const { createIvr } = require('./ivr');
const auth = require('./auth');
const settingsLib = require('./settings');
const insight = require('./insight');

const ROOT = path.join(__dirname, '..');
const audioManifest = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'audio', 'manifest.json'), 'utf8')); } catch { return { langs: {} }; } };

function register(router, { store, svc, reseed, startedAt }) {
  const tts = createTts(store);
  const ivr = createIvr(svc);
  const loginFails = new Map(); // ip -> {n, until}
  const manifest = audioManifest();

  const bearer = (req) => (/^Bearer (.+)$/.exec(req.headers.authorization || '') || [])[1] || req.headers['x-token'] || null;
  const villagerToken = (req) => auth.readCookie(req, 'vgs_villager') || bearer(req);
  function villagerOf(req) {
    const v = svc.villagerByToken(villagerToken(req));
    if (!v) throw Object.assign(new Error('NO_SESSION'), { status: 401, code: 'NO_SESSION', messageKey: 'VP-04' });
    return v;
  }
  function staffToken(req) {
    return auth.readCookie(req, 'vgs_staff') || req.headers['x-session'] || bearer(req) || '';
  }
  function official(req, roles) {
    const h = auth.hashToken(staffToken(req));
    const s = (store.data.sessions || []).find((x) => x.tokenHash === h && x.exp > Date.now());
    if (!s) throw Object.assign(new Error('Your session expired. Please sign in again.'), { status: 401, code: 'LOGIN_REQUIRED' });
    if (roles && !roles.includes(s.role)) {
      const who = s.role === 'secretary' ? 'secretary' : s.role === 'sarpanch' ? 'sarpanch' : s.role;
      const message = roles.length === 1 && roles[0] === 'sarpanch'
        ? `Only the sarpanch can record this decision. You're signed in as ${who}.`
        : roles.length === 1 && roles[0] === 'secretary'
          ? `Only the secretary can do this. You're signed in as ${who}.`
          : `You don't have permission for that. You're signed in as ${who}.`;
      throw Object.assign(new Error(message), { status: 403, code: 'FORBIDDEN' });
    }
    return s;
  }
  const actorOf = (s) => `${s.role}:${s.name}`;
  const staffCookie = (req, token) => auth.sessionCookie(req, 'vgs_staff', token, token ? 12 * 3600 : 0);
  const villagerCookie = (req, token) => auth.sessionCookie(req, 'vgs_villager', token, token ? 12 * 3600 : 0);

  /* ---------- public ---------- */
  router.get('/api/health', (req, res) => {
    const s = ai.status();
    const clips = Object.values(manifest.langs || {}).reduce((n, l) => n + Object.keys(l).length, 0);
    send(res, 200, {
      ok: true, service: 'voice-gram-sabha', version, build, commit: (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local').slice(0, 7),
      uptimeS: Math.round((Date.now() - startedAt) / 1000), rev: store.data.rev,
      providers: { stt: s.sarvam ? 'sarvam:saaras:v4' : 'browser', tts: s.sarvam ? 'sarvam:bulbul:v3 (dynamic only)' : 'recorded phrases', llm: s.llm || 'keywords', sarvam: s.sarvamState },
      capabilities: {
        voice: {
          sarvam: Boolean(s.sarvam),
          stt: s.sarvam ? 'sarvam:saaras:v4' : 'browser',
          tts: s.sarvam ? 'sarvam:bulbul:v3' : 'recorded-phrases',
          wispr: 'field-ready',
          browserMic: true,
        },
        nlu: {
          active: s.llm || 'offline-rules',
          offlineRules: true,
          languages: ['te', 'hi', 'en', 'hinglish', 'tenglish'],
        duplicateDetection: true,
        actionExtraction: true,
        understandingPanel: true,
        briefing: true,
        mandalPreview: true,
        },
        fallbackReady: true,
        timeoutsMs: { stt: Number(process.env.STT_TIMEOUT_MS || 8000), understand: Number(process.env.UNDERSTAND_TIMEOUT_MS || 9000) },
      },
      audio: { version: manifest.version, clips, langs: Object.keys(manifest.langs || {}) },
      data: { requests: store.data.requests.length, groups: store.data.groups.length, sample: Boolean(store.data.gp && store.data.gp.sample) },
    });
  });

  router.get('/api/meta', (req, res) => {
    const gp = store.data.gp;
    const s = ai.status();
    const stats = svc.summary();
    send(res, 200, {
      gp: { id: gp.id, name: gp.name, full: gp.full, district: gp.district, state: gp.state, wards: gp.wards, nextMeeting: gp.nextMeeting, sample: gp.sample, officials: gp.officials },
      stats: { peopleHeard: stats.peopleHeard, women: stats.women },
      stt: s.sarvam ? 'server' : 'browser',
      settings: settingsLib.publicView(store.data.settings),
      providers: { tts: s.sarvam ? 'Sarvam Bulbul' : 'Recorded clips', sarvam: s.sarvamState, sms: Boolean((process.env.SMS_WEBHOOK_URL || '').trim()) },
    }, { 'Cache-Control': 'no-cache' });
  });

  router.get('/api/prompts/:lang/manifest', (req, res, { params }) => {
    const lang = catalog.LANGS.includes(params.lang) ? params.lang : null;
    if (!lang) return send(res, 404, { error: { code: 'NO_LANG', message_key: 'GEN-01' } });
    const clips = Object.fromEntries(Object.entries(manifest.langs[lang] || {}).map(([id, e]) => [id, { url: `/audio/${lang}/${id}.mp3`, d: e.d, h: e.h }]));
    send(res, 200, { lang, version: manifest.version, clips }, { 'Cache-Control': 'public, max-age=300' });
  });

  // Dynamic text only. 503 tells the client to use its recorded fallback.
  router.get('/api/tts', async (req, res, { query }) => {
    const lang = catalog.LANGS.includes(query.get('lang')) ? query.get('lang') : 'te';
    const file = await tts(lang, query.get('text'));
    if (!file) return send(res, 503, { error: { code: 'TTS_UNAVAILABLE', message_key: 'GEN-01' } });
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400', 'Content-Length': fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  });

  // Short STT for spoken yes/no answers. 503 = no server STT; use buttons or browser STT.
  router.post('/api/stt', async (req, res, { body }) => {
    if (!ai.status().sarvam) return send(res, 503, { error: { code: 'STT_UNAVAILABLE', message_key: 'VP-14' } });
    const m = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.+)$/.exec(body.audio || '');
    if (!m) return send(res, 400, { error: { code: 'NO_AUDIO', message_key: 'VP-14' } });
    try {
      const text = await ai.sarvamTranscribe(Buffer.from(m[2], 'base64'), m[1], body.lang || 'te');
      send(res, 200, { transcript: text, answer: catalog.matchAnswer(text) });
    } catch (e) {
      send(res, 503, { error: { code: 'STT_FAILED', message_key: 'VP-14' } });
    }
  });

  router.post('/api/events', (req, res, { body }) => {
    const list = Array.isArray(body.events) ? body.events.slice(0, 20) : [body];
    for (const e of list) if (e && e.type) svc.logEvent(e.type, e.props);
    send(res, 200, { ok: true });
  });

  /* ---------- villager sign-in (phone + OTP) ---------- */
  router.post('/api/auth/otp', async (req, res, { body }) => {
    const { digits, code } = auth.requestOtp(store, body.phone);
    const masked = `${digits.slice(0, 2)}••••••${digits.slice(-2)}`;
    let sms;
    try { sms = await auth.sendSms(digits, `Your Voice Gram Sabha code is ${code}`); }
    catch (e) {
      console.warn('[otp] SMS provider failed:', e.message);
      return send(res, 502, { error: { code: 'SMS_FAILED', message: 'The SMS provider did not accept the code.' } });
    }
    if (sms.sent) return send(res, 200, { sent: true, demo: false, phone: masked });
    if (process.env.DEMO_MODE === 'false') return send(res, 503, { error: { code: 'SMS_NOT_CONFIGURED', message: 'No SMS provider is configured.' } });
    console.log(`[otp] demo code for ${masked} is ${code} (no SMS provider)`);
    send(res, 200, { sent: false, demo: true, otp: code, phone: masked });
  });
  router.post('/api/auth/otp/verify', (req, res, { body }) => {
    let digits;
    try { digits = auth.checkOtp(store, body.phone, body.otp); }
    catch (e) {
      if (e.code === 'OTP_EXPIRED') return send(res, 401, { error: { code: 'OTP_EXPIRED', message: e.message, message_key: 'VP-04' } });
      throw e;
    }
    if (!digits) return send(res, 401, { error: { code: 'BAD_OTP', message: 'That code is wrong. Try again.', message_key: 'VP-04' } });
    const out = svc.ensureVillager({ phone: digits, lang: body.lang, ward: body.ward, channel: body.channel || 'app' });
    send(res, 200, { villager: out.villager }, { 'Set-Cookie': villagerCookie(req, out.token) });
  });
  /* ---------- villager sign-in (Voter ID card scan) ---------- */
  router.post('/api/auth/voter-card', (req, res, { body }) => {
    const out = svc.voterCardLogin(body || {});
    if (!out.ok) return send(res, out.status || 404, { error: out.error });
    send(res, 200, { ok: true, villager: out.villager }, { 'Set-Cookie': villagerCookie(req, out.token) });
  });
  router.post('/api/auth/logout', (req, res) => {
    const token = villagerToken(req);
    const v = svc.villagerByToken(token);
    if (v) svc.logoutVillager(v, token);
    send(res, 200, { ok: true }, { 'Set-Cookie': villagerCookie(req, '') });
  });
  router.get('/api/me', (req, res) => send(res, 200, { villager: svc.publicVillager(villagerOf(req)) }));
  router.post('/api/me', (req, res, { body }) => send(res, 200, svc.setProfile(villagerOf(req), body)));
  router.post('/api/me/prefs', (req, res, { body }) => send(res, 200, svc.setPrefs(villagerOf(req), body)));
  router.post('/api/me/verify', (req, res, { body }) => send(res, 200, svc.submitClaim(villagerOf(req), body)));
  router.post('/api/sahayak', async (req, res, { body }) => send(res, 200, await svc.sahayakTurn(villagerOf(req), body)));
  router.post('/api/consents', (req, res, { body }) => send(res, 200, svc.recordConsent(villagerOf(req), body)));
  router.post('/api/consents/declined', (req, res) => send(res, 200, svc.declined()));
  router.post('/api/requests', async (req, res, { body }) => send(res, 200, await svc.createDraft(villagerOf(req), body)));
  router.post('/api/requests/:id/confirm', async (req, res, { params, body }) => send(res, 200, await svc.confirm(villagerOf(req), params.id, body || {})));
  router.post('/api/requests/:id/support', (req, res, { params, body }) => {
    const groupId = body && (body.groupId || body.group);
    if (!groupId || typeof groupId !== 'string') return send(res, 400, { error: { code: 'BAD_GROUP', message: 'Choose the open need you want to support.' } });
    send(res, 200, svc.supportExisting(villagerOf(req), params.id, groupId));
  });
  router.post('/api/requests/:id/topic', (req, res, { params, body }) => send(res, 200, svc.setPicture(villagerOf(req), params.id, body.object)));
  router.post('/api/requests/:id/text', (req, res, { params, body }) => send(res, 200, svc.editDraft(villagerOf(req), params.id, body.transcript)));
  router.post('/api/requests/:id/discard', (req, res, { params }) => send(res, 200, svc.discard(villagerOf(req), params.id)));
  router.get('/api/me/requests', (req, res) => send(res, 200, { requests: svc.myRequests(villagerOf(req)) }));
  // v2.23: live status stream for the villager's own tickets (same rev signal as the staff stream).
  router.get('/api/me/stream', (req, res) => {
    villagerOf(req);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const write = (rev) => { try { res.write('data: ' + JSON.stringify({ rev }) + '\n\n'); } catch { /* closed */ } };
    write(store.data.rev);
    const unsub = store.subscribe(write);
    const beat = setInterval(() => write(store.data.rev), 25000);
    req.on('close', () => { clearInterval(beat); unsub(); });
  });
  router.get('/api/me/updates', (req, res) => send(res, 200, { updates: svc.myUpdates(villagerOf(req)) }));
  router.post('/api/me/updates/:id/heard', (req, res, { params }) => send(res, 200, svc.markHeard(villagerOf(req), params.id)));
  router.get('/api/votes/open', (req, res) => send(res, 200, { needs: svc.openNeeds(villagerOf(req)) }));
  router.post('/api/votes', (req, res, { body }) => send(res, 200, svc.vote(villagerOf(req), body)));
  router.del('/api/me', (req, res) => send(res, 200, svc.deleteMe(villagerOf(req))));

  /* ---------- officials ---------- */
  router.post('/api/admin/login', (req, res, { body }) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const f = loginFails.get(ip) || { n: 0, until: 0 };
    if (f.until > Date.now()) return send(res, 429, { error: { code: 'LOCKED', message: 'Too many attempts. Try again in 15 minutes.' } });
    const key = String(body.username || body.phone || '').trim().toLowerCase().replace(/\s/g, '');
    const staff = (store.data.staff || []).find((s) => s.username === key || s.phone === key.replace(/\D/g, ''));
    const ok = staff && auth.verifyPassword(body.password || '', staff.passwordHash);
    if (!ok) {
      f.n += 1;
      if (f.n >= 5) { f.until = Date.now() + 15 * 60000; f.n = 0; }
      loginFails.set(ip, f);
      return send(res, 401, { error: { code: 'BAD_LOGIN', message: 'Wrong username or password.' } });
    }
    loginFails.delete(ip);
    const token = crypto.randomBytes(24).toString('base64url');
    store.data.sessions = (store.data.sessions || []).filter((s) => s.exp > Date.now());
    const hours = settingsLib.merge(store.data.settings).security.sessionHours;
    store.data.sessions.push({ tokenHash: auth.hashToken(token), role: staff.role, name: staff.name, title: staff.title, initials: staff.initials, username: staff.username, exp: Date.now() + hours * 3600000 });
    store.audit(`${staff.role}:${staff.name}`, 'login', 'official', staff.role);
    store.touch();
    send(res, 200, { role: staff.role, name: staff.name, title: staff.title, initials: staff.initials, username: staff.username }, { 'Set-Cookie': auth.sessionCookie(req, 'vgs_staff', token, hours * 3600) });
  });
  router.post('/api/admin/logout', (req, res) => {
    const h = auth.hashToken(staffToken(req));
    store.data.sessions = (store.data.sessions || []).filter((s) => s.tokenHash !== h);
    store.touch();
    send(res, 200, { ok: true }, { 'Set-Cookie': staffCookie(req, '') });
  });
  router.get('/api/admin/me', (req, res) => {
    const s = official(req);
    send(res, 200, { role: s.role, name: s.name, title: s.title, initials: s.initials, username: s.username });
  });
  router.get('/api/admin/stream', (req, res) => {
    official(req);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const write = (rev) => { try { res.write(`data: ${JSON.stringify({ rev })}\n\n`); } catch { /* closed */ } };
    write(store.data.rev);
    const unsub = store.subscribe(write);
    const beat = setInterval(() => write(store.data.rev), 25000);
    req.on('close', () => { clearInterval(beat); unsub(); });
  });
  router.get('/api/admin/rev', (req, res) => { official(req); send(res, 200, { rev: store.data.rev }); });
  router.get('/api/admin/summary', (req, res) => { official(req); send(res, 200, svc.summary()); });
  router.get('/api/admin/updates', (req, res) => { official(req); send(res, 200, { updates: svc.recentUpdates() }); });
  router.get('/api/admin/impact', (req, res) => { official(req); send(res, 200, svc.summary()); });
  router.get('/api/admin/groups', (req, res, { query }) => {
    official(req);
    send(res, 200, { groups: svc.ranked({ ward: query.get('ward'), topic: query.get('topic'), status: query.get('status') || 'open', q: query.get('q') }), rev: store.data.rev });
  });
  router.get('/api/admin/groups/:id', (req, res, { params }) => { const s = official(req); send(res, 200, svc.groupDetail(params.id, s.role)); });
  router.post('/api/admin/groups/:id/merge', (req, res, { params, body }) => { const s = official(req, ['secretary']); send(res, 200, svc.mergeGroups(params.id, body.intoId, actorOf(s))); });
  router.get('/api/admin/agenda', (req, res) => { official(req); send(res, 200, svc.agenda()); });
  router.get('/api/admin/agenda/sheet', (req, res) => { official(req); send(res, 200, svc.agendaSheet()); });
  router.get('/api/admin/promises', (req, res) => { official(req); send(res, 200, svc.promiseBoard()); });
  router.post('/api/admin/dictate', (req, res, { body }) => {
    official(req);
    const text = body && typeof body.text === 'string' ? body.text.slice(0, 4000) : '';
    send(res, 200, insight.extractActions(text));
  });
  router.post('/api/admin/briefing', (req, res, { body }) => {
    official(req);
    send(res, 200, svc.briefing(body && body.text));
  });
  router.get('/api/admin/mandal', (req, res) => { official(req); send(res, 200, svc.mandalView()); });
  router.get('/api/admin/demo/lines', (req, res) => { official(req); send(res, 200, { lines: svc.demoLines() }); });
  router.post('/api/admin/demo/preview', async (req, res, { body }) => {
    official(req);
    send(res, 200, await svc.demoPreview(body || {}));
  });
  router.post('/api/admin/demo/file', async (req, res, { body }) => {
    official(req);
    send(res, 200, await svc.demoFile(body || {}));
  });
  router.post('/api/admin/minutes', (req, res, { body }) => {
    const s = official(req);
    send(res, 200, svc.saveMinutes(body && body.text, actorOf(s)));
  });
  router.post('/api/admin/agenda', (req, res, { body }) => { const s = official(req); send(res, 200, svc.addToAgenda(body.groupId, actorOf(s), body.meetingDate)); });
  router.del('/api/admin/agenda/:id', (req, res, { params }) => { const s = official(req); send(res, 200, svc.removeFromAgenda(params.id, actorOf(s))); });
  router.post('/api/admin/agenda/:id/decision', (req, res, { params, body }) => { const s = official(req, ['sarpanch']); send(res, 200, svc.decide(params.id, body, `Sarpanch ${s.name}`)); });
  router.post('/api/admin/updates/preview', (req, res, { body }) => { official(req); send(res, 200, svc.previewUpdate(body.groupId, body)); });
  router.post('/api/admin/updates', (req, res, { body }) => {
    const s = official(req);
    if (['ST-03', 'ST-04', 'ST-07', 'ST-08'].includes(body.template) && s.role !== 'sarpanch') {
      return send(res, 403, { error: { code: 'FORBIDDEN', message: "Only the sarpanch can record a Gram Sabha decision. You're signed in as secretary." } });
    }
    send(res, 200, svc.publishUpdate(body.groupId, body, s.role === 'sarpanch' ? `Sarpanch ${s.name}` : `Secretary ${s.name}`));
  });
  router.get('/api/admin/review', (req, res, { query }) => { official(req); send(res, 200, svc.reviewQueue(query.get('tab') || 'needs')); });
  router.post('/api/admin/requests/:id/recategorise', (req, res, { params, body }) => { const s = official(req); send(res, 200, svc.recategorise(params.id, body, actorOf(s))); });
  router.post('/api/admin/requests/:id/merge', (req, res, { params, body }) => { const s = official(req); send(res, 200, svc.mergeRequest(params.id, body.groupId, actorOf(s))); });
  router.post('/api/admin/requests/:id/restore', (req, res, { params, body }) => { const s = official(req); send(res, 200, svc.restoreRequest(params.id, body, actorOf(s))); });
  router.post('/api/admin/requests/:id/split', (req, res, { params }) => { const s = official(req); send(res, 200, svc.splitRequest(params.id, actorOf(s))); });
  router.post('/api/admin/requests/:id/:action', (req, res, { params, body }) => { const s = official(req); send(res, 200, svc.moderate(params.id, params.action, actorOf(s), body || {})); });
  router.get('/api/admin/export/requests.csv', (req, res) => {
    official(req, ['secretary']);
    send(res, 200, svc.exportCsv(), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="kondapur-requests.csv"' });
  });
  router.get('/api/admin/audit', (req, res) => { official(req, ['secretary']); send(res, 200, { audit: store.data.audit.slice(-100).reverse() }); });
  router.get('/api/admin/users', (req, res, { query }) => {
    const s = official(req);
    if (s.role === 'secretary') store.note(actorOf(s), 'users.reveal', 'villagers', 'list', { q: query.get('q') || '' });
    send(res, 200, svc.listUsers({ q: query.get('q'), ward: query.get('ward'), status: query.get('status'), role: s.role }));
  });
  router.post('/api/admin/users/:id/decision', (req, res, { params, body }) => {
    const s = official(req);
    send(res, 200, svc.decideUser(params.id, body, actorOf(s)));
  });
  router.get('/api/admin/users.csv', (req, res) => {
    const s = official(req);
    store.note(actorOf(s), 'users.export', 'villagers', 'csv', { role: s.role });
    send(res, 200, svc.usersCsv(s.role), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="kondapur-users.csv"' });
  });
  router.get('/api/admin/residents/template.csv', (req, res) => {
    official(req);
    const csv = 'name,phone,ward,voter_id,house_no,aadhaar_last4\nExample Resident,9800000000,1,TS000001,1-1,1234\n';
    send(res, 200, csv, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="resident-roll-template.csv"' });
  });
  router.post('/api/admin/residents', (req, res, { body }) => {
    const s = official(req);
    const row = svc.addResident(body);
    store.audit(actorOf(s), 'residents.add', 'resident', row.id, { ward: row.ward });
    send(res, 200, row);
  });
  router.post('/api/admin/residents/upload', (req, res, { body }) => {
    const s = official(req);
    const out = svc.importResidents(body.csv || '');
    store.audit(actorOf(s), 'residents.upload', 'resident', 'csv', out);
    send(res, 200, out);
  });
  router.post('/api/admin/residents/:id', (req, res, { params, body }) => {
    const s = official(req);
    const row = svc.editResident(params.id, body);
    store.audit(actorOf(s), 'residents.edit', 'resident', row.id);
    send(res, 200, row);
  });
  router.get('/api/admin/settings', (req, res) => { official(req); send(res, 200, svc.viewSettings()); });
  router.post('/api/admin/settings', (req, res, { body }) => {
    const s = official(req);
    if (body.settings && body.settings.ranking && s.role !== 'sarpanch') {
      const current = settingsLib.merge(store.data.settings).ranking;
      const incoming = settingsLib.merge({ ranking: body.settings.ranking }).ranking;
      if (JSON.stringify(current) !== JSON.stringify(incoming)) {
        return send(res, 403, { error: { code: 'FORBIDDEN', message: "Only the sarpanch can change the ranking. You're signed in as secretary." } });
      }
    }
    send(res, 200, svc.updateSettings(body, s.role, actorOf(s)));
  });
  router.post('/api/admin/password', (req, res, { body }) => {
    const s = official(req);
    send(res, 200, svc.changeStaffPassword(s.username, body.current, body.next));
  });
  router.post('/api/admin/staff', (req, res, { body }) => {
    const s = official(req, ['secretary', 'sarpanch']);
    send(res, 200, svc.addStaffAccount(body, actorOf(s), s.role));
  });
  router.post('/api/admin/sessions/revoke', (req, res) => {
    official(req, ['sarpanch']);
    svc.revokeSessions();
    send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(req, 'vgs_staff', '', 0) });
  });
  router.post('/api/admin/groups/:id/promise', (req, res, { params, body }) => {
    const s = official(req);
    send(res, 200, svc.setPromise(params.id, body || {}, actorOf(s)));
  });
  router.post('/api/admin/groups/:id/inspection', (req, res, { params, body }) => {
    const s = official(req);
    send(res, 200, svc.saveInspection(params.id, body && body.text, actorOf(s)));
  });
  router.post('/api/admin/groups/:id/stage', (req, res, { params, body }) => {
    const s = official(req);
    if (body.stage === 'reject' && s.role !== 'sarpanch') {
      return send(res, 403, { error: { code: 'FORBIDDEN', message: "Only the sarpanch can reject a need. You're signed in as secretary." } });
    }
    send(res, 200, svc.advanceNeed(params.id, body, actorOf(s)));
  });

  /* ---------- missed-call / IVR simulator (F5). No telephony vendor in R1. ---------- */
  router.post('/api/ivr/webhook/missed-call', (req, res, { body }) => send(res, 200, ivr.missed(body)));
  router.post('/api/ivr/webhook/flow', async (req, res, { body }) => send(res, 200, await ivr.flow(body)));

  /* ---------- demo ---------- */
  router.post('/api/demo/reset', (req, res) => {
    if (process.env.DEMO_MODE === 'false') return send(res, 403, { error: { code: 'DEMO_OFF', message: 'Demo reset is turned off.' } });
    if (process.env.ALLOW_OPEN_RESET !== 'true') official(req, ['sarpanch']);
    const r = reseed();
    send(res, 200, { ok: true, ...r });
  });
}

module.exports = { register };
