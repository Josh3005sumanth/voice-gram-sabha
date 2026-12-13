/*
 * Voice Gram Sabha: villager app (/app). Screens 01-11 of the approved design,
 * plus start, phone, ward, declined, error and my-data screens in the same
 * design language. Every screen speaks; the speaker button replays it.
 * Source: client/villager/*.js, concatenated into public/js/app.js by scripts/build-client.js.
 */
(function () {
  'use strict';
  var C = window.VGS, A = window.VGSAudio, R = window.VGSRecorder, O = window.VGSOutbox, I = window.VGSIcon;
  var $screen = document.getElementById('screen');
  var $live = document.getElementById('live');
  var KEY = 'vgs.villager.v2';

  /* ---------------- state ---------------- */
  var S = load();
  S.meta = null;
  var cur = { name: null, params: {}, leave: null };
  var draft = null;          // current request view from the server
  var mine = null;           // the villager's own recording { url, levels, durationS }
  var needs = null, myReqs = null, active = null;
  var listening = null;      // current yes/no listener

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save() {
    // The session itself is an httpOnly cookie. This only remembers the onboarding choices.
    var keep = { lang: S.lang, villager: S.villager, consent: S.consent, shareVoice: S.shareVoice, phone: S.phone, ward: S.ward, guideOff: Boolean(S.guideOff), area: S.area, coords: S.coords, areaWard: S.areaWard, areaSource: S.areaSource, detailsOk: Boolean(S.detailsOk) };
    try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch (e) { /* private mode */ }
  }
  function L() { return S.lang || S.pendingLang || 'te'; }
  function t(k, v) { return C.t(k, L(), v); }
  // English helper subtitles: on /demo (or ?demo, or inside a frame) and in English. /app stays clean in Telugu/Hindi.
  var DEMO = /^\/demo/.test(location.pathname) || /[?&]demo\b/.test(location.search) || (function () { try { return window.top !== window; } catch (e) { return true; } })();
  function showEn() { return DEMO || L() === 'en'; }
  function h(k, v) { return showEn() ? C.helper(k, v) : ''; }
  // Spoken guide line with no MP3: live TTS, then the phone's own voice (audio.js fallback chain).
  function G(k, v) { return { text: C.guide(k, L(), v), lang: L() }; }
  function guideOn() { return !S.guideOff; }
  /** speakGuide(text, lang): one voice at a time (A.play stops whatever was playing). Respects the Guide toggle. */
  function speakGuide(text, lang, after) {
    if (!guideOn() || !text) return Promise.resolve(false);
    var name = cur && cur.name;
    return A.play([{ text: text, lang: lang || L() }], { key: name }).then(function (f) { if (f && after && cur.name === name) after(); return f; });
  }
  function guideItems(items, after) {
    if (!guideOn()) return Promise.resolve(false);
    var name = cur && cur.name;
    return A.play(items, { key: name }).then(function (f) { if (f && after && cur.name === name) after(); return f; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fontOf(l) { return l === 'hi' ? "'Noto Sans Devanagari'" : l === 'en' ? 'var(--font-display)' : 'var(--font-te)'; }
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function uid() { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var MONTHS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], te: ['జన', 'ఫిబ్ర', 'మార్చి', 'ఏప్రి', 'మే', 'జూన్', 'జులై', 'ఆగ', 'సెప్టెం', 'అక్టో', 'నవం', 'డిసెం'], hi: ['जन', 'फ़र', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'] };
  function dateShort(iso) { if (!iso) return ''; var d = new Date(iso); return d.getDate() + ' ' + (MONTHS[L()] || MONTHS.en)[d.getMonth()]; }
  // Names of languages / places in the current UI language.
  function langName(l) { var m = { te: { te: 'తెలుగు', hi: 'తెలుగు', en: 'Telugu' }, hi: { te: 'హిందీ', hi: 'हिंदी', en: 'Hindi' }, en: { te: 'ఇంగ్లీష్', hi: 'अंग्रेज़ी', en: 'English' } }; return (m[l] && m[l][L()]) || C.LANG_INFO[l].en; }
  function personName(n) { n = String(n || ''); if (L() === 'en' || !n) return n; var map = { Lakshmi: { te: 'లక్ష్మి', hi: 'लक्ष्मी' }, Padma: { te: 'పద్మ', hi: 'पद्मा' }, 'Lakshmi Devi': { te: 'లక్ష్మి దేవి', hi: 'लक्ष्मी देवी' } }; if (map[n]) return map[n][L()]; return n; }
  function authorName(a) { return String(a || '').replace(/^(Sarpanch|Secretary|System|Panchayat)\b/, function (r) { return t('role_' + r.toLowerCase()); }).replace(/\b(Padma|Lakshmi)\b/g, function (n) { return personName(n); }); }
  function seqDur(items) { return (items || []).reduce(function (n, id) { return n + (typeof id === 'string' ? A.clipDur(id) : (id.d || 0)); }, 0); }
  function track(type, props) {
    try { if (navigator.sendBeacon) navigator.sendBeacon('/api/events', new Blob([JSON.stringify({ type: type, props: props || {} })], { type: 'application/json' })); } catch (e) { /* ignore */ }
  }

  /* ---------------- api ---------------- */
  function api(path, opts) {
    opts = opts || {};
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, opts.timeout || 15000);
    var headers = { 'Content-Type': 'application/json' };
    return fetch(path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: headers, credentials: 'include', body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctl && ctl.signal })
      .then(function (r) {
        clearTimeout(timer);
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error((j.error && j.error.code) || 'HTTP_' + r.status); e.status = r.status; e.key = j.error && j.error.message_key; e.body = j; throw e; }
          return j;
        });
      }, function (err) { clearTimeout(timer); var e = new Error('NETWORK'); e.network = true; e.cause = err; throw e; });
  }
