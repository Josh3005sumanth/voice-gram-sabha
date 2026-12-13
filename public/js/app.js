/* Built from client/villager/ by scripts/build-client.js. Do not edit directly. */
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
    var keep = { lang: S.lang, villager: S.villager, consent: S.consent, shareVoice: S.shareVoice, phone: S.phone, ward: S.ward, guideOff: Boolean(S.guideOff) };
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
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dateShort(iso) { if (!iso) return ''; var d = new Date(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }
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

  /* ---------------- design partials (ui-design/src/build.py) ---------------- */
  var SPEAKER = I('volume-2', 28, 2.2);
  function appbar() {
    var gp = S.meta && S.meta.gp ? S.meta.gp : { name: { en: 'Kondapur' } };
    return '<header class="v-appbar v-appbar--main"><div class="v-appbar__brand"><img src="/img/icon.svg" alt="" width="32" height="32">' +
      '<div class="v-appbar__gp"><b style="font-family:' + fontOf(L()) + '">' + esc(t('gp')) + '</b><span>' + esc(gp.name.en) + ' Gram Panchayat</span></div></div>' +
      '<div class="v-appbar__actions">' + langPill() + guidePill() + replayBtn() +
      '<button class="v-iconbtn v-iconbtn--ghost" data-act="settings" aria-label="Settings">' + I('settings', 22, 2.2) + '</button></div></header>';
  }
  function back(title, helper) {
    return '<header class="v-appbar v-appbar--sub"><button class="v-iconbtn v-iconbtn--back" data-act="back" aria-label="Back">' + I('arrow-left', 24, 2.4) + '</button>' +
      '<div class="v-appbar__gp"><b style="font-family:' + fontOf(L()) + '">' + esc(title) + '</b>' + (helper ? '<span>' + esc(helper) + '</span>' : '') + '</div>' +
      '<div class="v-appbar__actions">' + guidePill() + replayBtn() + '</div></header>';
  }
  // Compact language pill in the app bar: one tap moves to the next language (తె → हिं → EN).
  var LANG_SHORT = { te: 'తె', hi: 'हिं', en: 'EN' };
  function langPill() {
    var l = L(), next = C.LANGS[(C.LANGS.indexOf(l) + 1) % C.LANGS.length];
    return '<button type="button" class="v-langpill" data-act="cyclelang" data-testid="lang-pill" aria-label="Language: ' + esc(C.LANG_INFO[l].en) + '. Tap for ' + esc(C.LANG_INFO[next].en) + '">' +
      I('languages', 16, 2.2) + '<span style="font-family:' + fontOf(l) + '">' + LANG_SHORT[l] + '</span></button>';
  }
  // Native bottom navigation (Material 3 navigation bar / iOS tab bar) on the three main screens.
  var TABS = [
    ['home', 'house', { te: 'హోమ్', hi: 'होम', en: 'Home' }],
    ['needs', 'users-round', { te: 'అవసరాలు', hi: 'ज़रूरतें', en: 'Needs' }],
    ['my', 'ticket', { te: 'విన్నపాలు', hi: 'अर्ज़ियाँ', en: 'Requests' }],
  ];
  function tabbar(active) {
    var toVote = (typeof needs !== 'undefined' && needs ? needs.filter(function (x) { return !x.myVote; }).length : 0);
    return '<nav class="v-tabbar" aria-label="Main" data-testid="tabbar">' + TABS.map(function (tb) {
      var on = tb[0] === active;
      var badge = tb[0] === 'needs' && toVote ? '<em class="v-tab__badge">' + toVote + '</em>' : '';
      return '<button type="button" class="v-tab' + (on ? ' v-tab--on' : '') + '" data-act="tab" data-tab="' + tb[0] + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="v-tab__ind">' + I(tb[1], 22, on ? 2.5 : 2.1) + badge + '</span><span class="v-tab__l" style="font-family:' + fontOf(L()) + '">' + esc(tb[2][L()] || tb[2].en) + '</span></button>';
    }).join('') + '</nav>';
  }
  // Always-visible "Guide ON / Replay" pill: the whole app speaks; tap to mute or unmute the guide.
  function guidePill() {
    var on = guideOn();
    return '<button type="button" class="v-guide' + (on ? ' v-guide--on' : '') + '" data-act="guide" data-testid="guide-pill" aria-pressed="' + on + '" aria-label="Voice guide ' + (on ? 'on' : 'off') + '">' +
      I(on ? 'volume-2' : 'volume-x', 16, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t(on ? 'guide_on' : 'guide_off')) + '</span></button>';
  }
  // Two glyphs the icon set does not have, drawn in the same 24px stroke style.
  var SVG_CAMERA = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var SVG_CARD = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2.2"/><path d="M5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h5M14 14h4"/></svg>';
  function replayBtn() {
    return '<button class="v-iconbtn v-replay' + (A.state().speaking ? ' v-replay--speaking' : '') + '" data-act="replay" aria-label="Hear again">' + SPEAKER + '</button><div class="v-speakbar" aria-hidden="true"><i></i></div>';
  }
  function trail(step) {
    var icons = ['globe', 'hand', 'map-pin', 'mic'];
    return '<div class="v-trail" aria-label="Step ' + (step + 1) + ' of 4">' + icons.map(function (ic, i) {
      var cls = i < step ? ' v-trail__step--done' : i === step ? ' v-trail__step--now' : '';
      var s = '<span class="v-trail__step' + cls + '">' + (i < step ? I('check', 18, 3) : I(ic, 20, 2.2)) + '</span>';
      if (i < 3) s += '<span class="v-trail__line' + (i < step ? ' v-trail__line--done' : '') + '"></span>';
      return s;
    }).join('') + '</div>';
  }
  function title(k, opts) {
    opts = opts || {};
    return '<div class="v-title" style="' + (opts.style || '') + '"><h1 style="font-family:' + fontOf(L()) + (opts.size ? ';font-size:' + opts.size + 'px' : '') + '">' +
      esc(opts.text || t(k)) + '</h1><p>' + esc(opts.helper || h(k)) + '</p></div>';
  }
  function btn(act, cls, icon, label, extra) {
    return '<button class="v-btn ' + cls + '" data-act="' + act + '"' + (extra || '') + '>' + (icon ? '<span class="v-btn__ic">' + icon + '</span>' : '') +
      '<span style="font-family:' + fontOf(L()) + '">' + esc(label) + '</span></button>';
  }
  function ico(tone, icon, size, stroke) { return '<span class="ico ico--' + tone + '">' + I(icon, size, stroke) + '</span>'; }
  function otherIco(size) { return '<span class="ico" style="background:var(--cream-200);color:var(--ink-700)">' + I('more-horizontal', size || 26, 2.4) + '</span>'; }
  function sayhint(k) {
    return '<div class="v-sayhint" data-act="listen" role="button" tabindex="0"><span class="v-sayhint__mic">' + I('mic', 16, 2.4) + '</span><span style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</span></div>';
  }
  function bars(levels, n, lo, hi, played) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var v = levels && levels.length ? levels[Math.floor(i * levels.length / n)] : 0.35 + 0.6 * Math.abs(Math.sin(i * 1.7 + n));
      out += '<i' + (i < (played || 0) ? ' class="p"' : '') + ' style="height:' + Math.round(lo + (hi - lo) * Math.max(0.12, Math.min(1, v))) + 'px"></i>';
    }
    return out;
  }
  function wave(seed, n, lo, hi) {
    var x = seed, out = [];
    for (var k = 0; k < n; k++) {
      x = (x * 9301 + 49297) % 233280;
      out.push((0.55 + 0.45 * Math.abs(Math.sin(k / n * 7.2 + x / 233280))) * (0.45 + 0.55 * x / 233280));
    }
    return bars(out, n, lo, hi);
  }
  function homeInd() { return '<div class="v-home-ind"></div>'; }
  function topicChip(topic) {
    var tp = C.TOPICS[topic] || C.TOPICS.other;
    return '<span class="v-chip" style="background:var(--t-' + tp.tone + '-bg,var(--cream-200));color:var(--t-' + tp.tone + ',var(--ink-700))">' + I(tp.icon, 18, 2.4) +
      '<span style="color:var(--ink-900);font-family:' + fontOf(L()) + '">' + esc(tp[L()]) + '</span></span>';
  }
  function wardChip(n, sm) { return '<span class="v-chip' + (sm ? ' v-chip--sm' : '') + '">' + I('map-pin', sm ? 15 : 18, 2.4) + esc(t('ward_n', { n: n })) + '</span>'; }
  function footer1(act, icon, label) { return '<div class="v-footer">' + btn(act, 'v-btn--xl v-btn--primary', icon, label) + '</div>'; }
  function okFooter(disabled) {
    return '<div class="v-footer"><button class="v-btn v-btn--xl v-btn--primary" data-act="ok"' + (disabled ? ' disabled' : '') + '><span style="font-family:' + fontOf(L()) + '">' + esc(t('ok')) +
      '</span><span class="v-btn__ic">' + I('arrow-right', 24, 2.6) + '</span></button></div>';
  }
  function pictureButtons(big) {
    return C.PICTURES.map(function (p) {
      var o = C.OBJECTS[p.object], tp = C.TOPICS[o.topic];
      var icon = p.object === 'other' ? otherIco(26) : ico(tp.tone, o.icon, big && p.object === 'handpump' ? 28 : 26, p.object === 'handpump' ? 2 : 2.2);
      return '<button class="pic" data-act="pic" data-o="' + p.object + '">' + icon + '<b style="font-family:' + fontOf(L()) + '">' + esc(p[L()]) + '</b></button>';
    }).join('');
  }

  /* ---------------- router ---------------- */
  var SCREENS = {};
  function show(name, params, opts) {
    opts = opts || {};
    if (cur.leave) { try { cur.leave(); } catch (e) { /* ignore */ } }
    stopListening();
    cur = { name: name, params: params || {}, leave: null };
    var sc = SCREENS[name];
    document.body.dataset.s = sc.n;
    document.body.dataset.screen = name;
    document.body.classList.toggle('has-tabbar', ['home', 'needs', 'my'].indexOf(name) >= 0);
    $screen.className = 'v-screen v-enter' + (sc.warm ? ' v-screen--warm' : '');
    $screen.innerHTML = sc.render(cur.params);
    var hash = '#/' + name + (cur.params.id ? '/' + cur.params.id : '');
    if (!opts.noHash && location.hash !== hash) history[opts.replace ? 'replaceState' : 'pushState'](null, '', hash);
    if (sc.enter) cur.leave = sc.enter(cur.params) || null;
    var prompt = sc.prompt ? sc.prompt(cur.params) : null;
    var replay = !(S.villager && S.villager.prefs && S.villager.prefs.replayIntro === false);
    if (prompt && !opts.silent && replay && guideOn()) speak(prompt, sc.afterPrompt);
    var h1 = $screen.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); try { h1.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    window.scrollTo(0, 0);
    track('screen', { name: name, lang: L() });
  }
  function rerender() { var sc = SCREENS[cur.name]; if (sc) $screen.innerHTML = sc.render(cur.params); }
  function speak(items, after) {
    var name = cur.name;
    return A.play(items, { key: name }).then(function (finished) {
      if (finished && after && cur.name === name) after();
      return finished;
    });
  }
  window.addEventListener('popstate', function () { if (A.isUnlocked()) route(true); });

  function route(fromPop) {
    var m = /^#\/([\w-]+)(?:\/([\w-]+))?/.exec(location.hash || '');
    var name = m && SCREENS[m[1]] ? m[1] : null;
    if (!S.lang) return show('lang', {}, { replace: true });
    if (!S.consent) return show('consent', {}, { replace: true });
    if (!S.authed) return show(name === 'phone' ? 'phone' : 'voter', {}, { replace: true });
    if (!S.ward) return show('ward', {}, { replace: true });
    var allowed = ['home', 'needs', 'my', 'req', 'offline', 'data', 'lang', 'verify', 'sahayak', 'settings', 'inbox'];
    if (name && allowed.indexOf(name) >= 0) return show(name, m[2] ? { id: m[2] } : {}, { noHash: fromPop });
    show('home', {}, { replace: true });
  }

  /* ---------------- global actions ---------------- */
  var ACT = {
    replay: function () { if (A.state().speaking) A.stop(); else A.replay(); },
    tab: function (el) { var tb = el.getAttribute('data-tab'); if (tb && tb !== cur.name) show(tb); },
    cyclelang: function () { switchLang(C.LANGS[(C.LANGS.indexOf(L()) + 1) % C.LANGS.length]); },
    guide: function () {
      S.guideOff = !S.guideOff;
      save();
      var pill = $screen.querySelector('.v-guide');
      if (pill) pill.outerHTML = guidePill();
      track('guide', { on: !S.guideOff });
      if (S.guideOff) return A.stop();
      speakGuide(C.guide('guide_on', L())).then(function (f) {
        var sc = SCREENS[cur.name];
        var p = sc && sc.prompt ? sc.prompt(cur.params) : null;
        if (f && p) speak(p, sc.afterPrompt);
      });
    },
    back: function () {
      var parent = { needs: 'home', my: 'home', req: 'my', data: 'my', voter: 'consent', phone: 'voter', otp: 'phone', ward: 'phone', offline: 'home', mic: 'home', verify: 'home', sahayak: 'home', settings: 'home', inbox: 'home' }[cur.name] || 'home';
      if (cur.name === 'req' && myReqs && myReqs.length <= 1) parent = 'home';
      show(parent);
    },
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var name = el.getAttribute('data-act');
    var sc = SCREENS[cur.name];
    var fn = (sc && sc.act && sc.act[name]) || ACT[name];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
  });

  // "Now speaking": replay ring + progress line under the app bar + caption for screen readers.
  A.on(function (st) {
    var b = $screen.querySelector('.v-replay');
    if (b) b.classList.toggle('v-replay--speaking', st.speaking);
    var bar = $screen.querySelector('.v-speakbar');
    if (bar) {
      bar.classList.toggle('on', st.speaking);
      bar.firstChild.style.width = st.total ? Math.min(100, (st.elapsed / st.total) * 100) + '%' : (st.speaking ? '40%' : '0');
    }
    document.body.classList.toggle('is-speaking', st.speaking);
    if (st.caption && st.caption !== $live.textContent) $live.textContent = st.caption;
    var cap = document.getElementById('vcap');
    if (cap) { cap.textContent = st.caption || ''; cap.classList.toggle('on', Boolean(st.speaking && st.source === 'visual')); }
    var p = $screen.querySelector('.v-prompt');
    if (p && st.key === 'consent') {
      var n = p.querySelectorAll('.bars i');
      var played = st.total ? Math.round((st.elapsed / st.total) * n.length) : 0;
      for (var i = 0; i < n.length; i++) n[i].classList.toggle('p', i < played);
      var tm = p.querySelector('time');
      if (tm && st.total) tm.textContent = mmss(st.elapsed) + ' / ' + mmss(st.total);
    }
    var qb = $screen.querySelector('.need--on .q .v-play');
    if (qb) qb.innerHTML = I(st.speaking ? 'pause' : 'play', 20, 2.6);
  });

  /* ---------------- yes/no by voice ---------------- */
  var micGranted = false;
  function stopListening() {
    if (listening) { listening.cancelled = true; listening = null; }
    document.body.classList.remove('is-listening');
  }
  function listenYesNo(onYes, onNo, opts) {
    opts = opts || {};
    if (!micGranted && !opts.force) return;
    var serverStt = S.meta && S.meta.stt === 'server';
    if (!R.hasWebSpeech && !serverStt) return; // buttons only
    stopListening();
    var me = listening = { cancelled: false };
    var hint = $screen.querySelector('.v-sayhint');
    document.body.classList.add('is-listening');
    if (hint) hint.classList.add('on');
    R.listenAnswer({ lang: C.LANG_INFO[L()].bcp, code: L(), serverStt: serverStt, ms: 5000 }).then(function (ans) {
      if (me.cancelled) return;
      listening = null;
      document.body.classList.remove('is-listening');
      if (hint) hint.classList.remove('on');
      track('voice_answer', { screen: cur.name, answer: ans || 'none' });
      if (ans === 'yes') onYes();
      else if (ans === 'no') onNo();
    });
  }
  R.permission().then(function (p) { micGranted = p === 'granted'; });

  /* ---------------- screens: start, language, consent, phone, ward ---------------- */

  // Start: phones need one tap before any sound can play.
  SCREENS.start = {
    n: '00', warm: true,
    render: function () {
      var lines = C.LANGS.map(function (l) {
        var me = l === L();
        return '<div style="font:700 ' + (me ? 26 : 18) + 'px/1.35 ' + fontOf(l) + ';color:' + (me ? 'var(--ink-900)' : 'var(--ink-600)') + '">' + esc(C.t('start', l)) + '</div>';
      }).join('');
      return appbar() +
        '<div class="start">' +
        '<div class="v-mic-wrap"><span class="halo halo--3"></span><span class="halo halo--2"></span><span class="halo halo--1"></span>' +
        '<button class="v-mic" data-act="go" aria-label="Tap to start">' + I('volume-2', 64, 2.2) + '</button></div>' +
        '<div>' + lines + '<p class="start__h">' + esc(h('start')) + '</p>' +
        (S.metaError ? '<p class="pnote" data-testid="reconnect">' + esc(t('reconnect')) + '</p>' : '') + '</div></div>' +
        '<div class="v-footer"><button class="v-btn v-btn--xl v-btn--primary" data-act="go"><span style="font-family:' + fontOf(L()) + '">' + esc(t('start')) +
        '</span><span class="v-btn__ic">' + I('arrow-right', 24, 2.6) + '</span></button></div>' + homeInd();
    },
    act: { go: function () { A.unlock().then(function () { flushOutbox(); route(); }); } },
  };

  SCREENS.lang = {
    n: '01',
    render: function () {
      var sel = S.pendingLang || S.lang || 'te';
      var tiles = C.LANGS.map(function (l) {
        var li = C.LANG_INFO[l], on = l === sel;
        return '<button class="lang' + (on ? ' lang--on' : '') + '" data-act="pick" data-lang="' + l + '" aria-pressed="' + on + '">' + (on ? '<span class="check">' + I('check', 18, 3) + '</span>' : '') +
          '<span class="lang__glyph" style="font-family:' + fontOf(l) + '">' + li.glyph + '</span><span class="lang__spk">' + I('volume-2', 22, 2.2) + '</span>' +
          '<span><span class="lang__name" style="font-family:' + fontOf(l) + '">' + li.name + '</span><div class="lang__en">' + li.en + '</div></span></button>';
      }).join('') + C.SOON_LANGS.map(function (s) {
        var f = "font-family:'" + s.font + "'";
        return '<button class="lang lang--soon" disabled aria-disabled="true"><span class="lang__glyph" style="' + f + '">' + s.glyph + '</span><span class="soon">Soon</span>' +
          '<span><span class="lang__name" style="' + f + ';font-size:24px">' + s.name + '</span><div class="lang__en">' + s.en + '</div></span></button>';
      }).join('');
      return appbar() + trail(0) + title('lang', { style: 'margin:22px 0 22px' }) + '<div class="lang-grid">' + tiles + '</div><div style="flex:1"></div>' + okFooter() + homeInd();
    },
    enter: function () { S.pendingLang = S.lang || S.pendingLang || guessLang(); },
    prompt: function () { return ['VP-02', G('lang_tap')]; },
    act: {
      pick: function (el) {
        var l = el.getAttribute('data-lang');
        S.pendingLang = l;
        document.documentElement.lang = l;
        A.setLang(l).then(function () { rerender(); speak(['VP-01', 'VP-02']); });
      },
      ok: function () {
        S.lang = S.pendingLang || 'te';
        save();
        A.setLang(S.lang);
        if (S.authed) {
          api('/api/me', { body: { lang: S.lang, ward: S.ward } }).catch(function () { /* keep going */ });
          return show(S.ward ? 'home' : 'ward');
        }
        show('consent');
      },
    },
  };
  function guessLang() { return 'te'; }

  SCREENS.consent = {
    n: '02',
    render: function (p) {
      var share = p.step === 'share';
      var fact = function (tone, icon, k) { return '<div class="fact">' + ico(tone, icon, 24, 2.2) + '<b style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</b><span>' + esc(h(k)) + '</span></div>'; };
      var facts = share ? '' : '<div class="facts">' + fact('brand', 'landmark', 'f_only') + fact('water', 'calendar', 'f_year') + fact('health', 'trash-2', 'f_del') + '</div>';
      var prompt = share ? 'VP-03a' : 'VP-03';
      return appbar() + trail(1) +
        '<div class="shield"><span class="bg"></span><span class="bg2"></span><span class="core">' + I(share ? 'headphones' : 'mic', 40, 2.2) + '</span><span class="lock">' + I('shield-check', 24, 2.4) + '</span></div>' +
        title(share ? 'share' : 'consent', { style: 'margin:14px 0 20px' }) + facts + '<div style="flex:1"></div>' +
        '<div class="v-prompt" aria-label="Consent message"><span class="v-prompt__ic">' + I('volume-2', 20, 2.4) + '</span><span class="bars">' + wave(7, 34, 6, 24) + '</span><time>0:00 / ' + mmss(A.clipDur(prompt)) + '</time></div>' +
        '<div style="height:16px"></div>' + sayhint(share ? 'say_yn' : 'say_yes') +
        '<div class="v-footer">' + btn('no', 'v-btn--xl v-btn--no', I('x', 26, 3), t('no_thanks'), ' style="flex:.8"') + btn('yes', 'v-btn--xl v-btn--ok', I('check', 26, 3), t('yes')) + '</div>' + homeInd();
    },
    prompt: function (p) { return [p.step === 'share' ? 'VP-03a' : 'VP-03']; },
    afterPrompt: function () { consentListen(false); },
    act: {
      yes: function (el, e, method) {
        if (cur.params.step === 'share') { S.shareVoice = true; S.consentMethod2 = method || 'tap'; save(); return afterConsent(); }
        S.consent = true; S.consentMethod = method || 'tap'; save();
        show('consent', { step: 'share' }, { noHash: true });
      },
      no: function () {
        if (cur.params.step === 'share') { S.shareVoice = false; save(); return afterConsent(); }
        api('/api/consents/declined', { body: {} }).catch(function () { /* ignore */ });
        show('declined', {}, { noHash: true });
      },
      listen: function () { consentListen(true); },
    },
  };
  function consentListen(force) {
    var a = SCREENS.consent.act;
    listenYesNo(function () { a.yes(null, null, 'voice'); }, function () { a.no(null, null, 'voice'); }, { force: force });
  }

  SCREENS.declined = {
    n: '02',
    render: function () {
      return appbar() + '<div class="shield" style="margin-top:40px"><span class="bg"></span><span class="bg2"></span><span class="core">' + I('hand', 40, 2.2) + '</span></div>' +
        title('declined', { style: 'margin:18px 0 0' }) + '<div style="flex:1"></div>' + footer1('again', I('rotate-ccw', 24, 2.6), t('again_start')) + homeInd();
    },
    prompt: function () { return ['VP-03b']; },
    act: { again: function () { show('consent'); } },
  };

  SCREENS.phone = {
    n: 'P',
    render: function () {
      var d = (S.typing || '').split('');
      var boxes = '';
      for (var i = 0; i < 10; i++) boxes += '<span class="pd' + (i === d.length ? ' pd--now' : '') + (i === 5 ? ' pd--gap' : '') + '">' + (d[i] || '') + '</span>';
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(function (k) {
        if (k === 'del') return '<button class="key key--fn" data-act="del" aria-label="Delete">' + I('delete', 30, 2.2) + '</button>';
        if (k === 'ok') return '<button class="key key--ok" data-act="ok" aria-label="OK"' + (d.length === 10 ? '' : ' disabled') + '>' + I('check', 32, 3) + '</button>';
        return '<button class="key num" data-act="key" data-k="' + k + '">' + k + '</button>';
      }).join('');
      return back(t('phone'), h('phone')) + trail(2) +
        '<div class="phone-ico">' + I('phone', 34, 2.2) + '</div>' +
        '<div class="pdigits num" aria-live="polite" aria-label="' + esc(d.join(' ')) + '">' + boxes + '</div>' +
        '<p class="pnote">' + I('lock', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('privacy_note')) + '</span></p><div style="flex:1"></div>' +
        '<div class="keypad">' + keys + '</div>' + homeInd();
    },
    enter: function () {
      if (!S.typing && S.phone) { S.typing = S.phone; rerender(); }
    },
    prompt: function () { return ['VP-04']; },
    act: {
      key: function (el) {
        var k = el.getAttribute('data-k');
        if ((S.typing || '').length >= 10) return;
        S.typing = (S.typing || '') + k;
        rerender();
        if (S.typing.length === 10) A.play(C.clips.number(S.typing), { noReplay: true });
        else A.play(['N-' + k], { noReplay: true });
      },
      del: function () { S.typing = (S.typing || '').slice(0, -1); rerender(); },
      ok: function (el) {
        if ((S.typing || '').length !== 10) return;
        S.phone = S.typing;
        save();
        if (el) el.disabled = true;
        api('/api/auth/otp', { body: { phone: S.phone } }).then(function (r) {
          S.demoOtp = r.otp || '';
          S.otp = S.demoOtp; // demo: pre-filled so testing is one tap
          S.otpErr = '';
          S.otpSentAt = Date.now();
          show('otp');
        }).catch(function (e) { if (el) el.disabled = false; failed(e); });
      },
    },
  };

  SCREENS.otp = {
    n: 'P',
    render: function () {
      var d = (S.otp || '').split('');
      var boxes = '';
      for (var i = 0; i < 6; i++) boxes += '<span class="pd' + (i === d.length ? ' pd--now' : '') + '">' + (d[i] || '') + '</span>';
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(function (k) {
        if (k === 'del') return '<button class="key key--fn" data-act="del" aria-label="Delete">' + I('delete', 30, 2.2) + '</button>';
        if (k === 'ok') return '<button class="key key--ok" data-act="ok" data-testid="otp-ok" aria-label="OK"' + (d.length === 6 ? '' : ' disabled') + '>' + I('check', 32, 3) + '</button>';
        return '<button class="key num" data-act="key" data-k="' + k + '">' + k + '</button>';
      }).join('');
      var demo = S.demoOtp ? '<p class="pnote" data-testid="demo-otp" data-code="' + esc(S.demoOtp) + '">' + I('info', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('otp_note', { code: S.demoOtp })) + '</span></p>' : '<p class="pnote">' + I('phone', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('otp_sms')) + '</span></p>';
      var left = Math.max(0, 20 - Math.floor((Date.now() - (S.otpSentAt || Date.now())) / 1000));
      var resend = left
        ? '<p class="pnote" data-testid="otp-wait">' + esc(t('resend_in', { n: left })) + '</p>'
        : '<div class="v-footer" style="padding-top:0"><button class="v-btn v-btn--outline" data-act="resend" data-testid="otp-resend" type="button"><span style="font-family:' + fontOf(L()) + '">' + esc(t('resend')) + '</span></button></div>';
      return back(t('otp_title'), h('otp_title')) + trail(2) +
        '<div class="phone-ico">' + I('shield-check', 34, 2.2) + '</div>' +
        '<div class="pdigits num" aria-label="One time code">' + boxes + '</div>' + demo + resend +
        (S.otpErr ? '<p class="pnote" data-testid="otp-err" style="color:var(--no-700)">' + esc(S.otpErr) + '</p>' : '') +
        '<div style="flex:1"></div><div class="keypad">' + keys + '</div>' + homeInd();
    },
    enter: function () {
      S.otp = S.otp || '';
      S.otpSentAt = S.otpSentAt || Date.now();
      var iv = setInterval(function () {
        if (cur.name !== 'otp') return;
        var left = 20 - Math.floor((Date.now() - S.otpSentAt) / 1000);
        var el = document.querySelector('[data-testid=otp-wait]');
        if (left > 0 && el) el.textContent = t('resend_in', { n: left });
        else if (left <= 0 && el) rerender();
      }, 500);
      return function () { clearInterval(iv); };
    },
    prompt: function () { return [G(S.demoOtp && S.otp === S.demoOtp ? 'otp_demo' : 'otp')]; },
    act: {
      key: function (el) {
        if ((S.otp || '').length >= 6) return;
        S.otp = (S.otp || '') + el.getAttribute('data-k');
        rerender();
        A.play(['N-' + el.getAttribute('data-k')], { noReplay: true });
      },
      del: function () { S.otp = (S.otp || '').slice(0, -1); S.otpErr = ''; rerender(); },
      ok: function (el) {
        if ((S.otp || '').length !== 6) return;
        if (el) el.disabled = true;
        api('/api/auth/otp/verify', { body: { phone: S.phone, otp: S.otp, lang: S.lang } }).then(function (r) {
          S.authed = true;
          S.villager = r.villager;
          S.otpErr = '';
          if (r.villager.ward) S.ward = r.villager.ward;
          save();
          if (S.ward) return postConsents().then(function () { show('home'); });
          show('ward');
        }).catch(function (e) {
          if (el) el.disabled = false;
          S.otp = '';
          S.otpErr = e.message === 'OTP_EXPIRED' ? t('otp_expired') : e.message === 'BAD_OTP' ? t('otp_wrong') : t('error');
          rerender();
        });
      },
      resend: function (el) {
        if (el) el.disabled = true;
        api('/api/auth/otp', { body: { phone: S.phone } }).then(function (r) {
          S.demoOtp = r.otp || '';
          S.otp = S.demoOtp;
          S.otpErr = '';
          S.otpSentAt = Date.now();
          rerender();
        }).catch(function (e) { if (el) el.disabled = false; S.otpErr = t('error'); rerender(); });
      },
    },
  };

  SCREENS.ward = {
    n: '01',
    render: function () {
      var wards = (S.meta && S.meta.gp.wards) || [1, 2, 3, 4].map(function (n) { return { n: n, name: { en: '' }, icon: 'map-pin' }; });
      var tiles = wards.map(function (w) {
        var on = S.ward === w.n;
        return '<button class="lang ward' + (on ? ' lang--on' : '') + '" data-act="pick" data-w="' + w.n + '" aria-pressed="' + on + '">' + (on ? '<span class="check">' + I('check', 18, 3) + '</span>' : '') +
          '<span class="lang__glyph num">' + w.n + '</span><span class="lang__spk">' + I(w.icon || 'map-pin', 22, 2.2) + '</span>' +
          '<span><span class="lang__name" style="font-family:' + fontOf(L()) + ';font-size:22px">' + esc(t('ward_n', { n: w.n })) + '</span><div class="lang__en">' + esc((w.name && (w.name[L()] || w.name.en)) || '') + '</div></span></button>';
      }).join('');
      return back(t('ward'), h('ward')) + trail(2) + title('ward', { style: 'margin:18px 0 18px' }) + '<div class="lang-grid">' + tiles + '</div><div style="flex:1"></div>' + okFooter(!S.ward) + homeInd();
    },
    prompt: function () { return ['VP-04b']; },
    act: {
      pick: function (el) { S.ward = Number(el.getAttribute('data-w')); rerender(); A.play(['W-' + S.ward], { noReplay: true }); },
      ok: function (el) {
        if (!S.ward) return;
        el.disabled = true;
        finishProfile().then(function () { show('home'); }).catch(function (e) { el.disabled = false; failed(e); });
      },
    },
  };

  SCREENS.verify = {
    n: 'V',
    render: function () {
      var v = S.villager || {};
      var state = v.verification || 'none';
      var key = state === 'verified' ? 'verify_ok' : state === 'pending' ? 'verify_wait' : state === 'rejected' ? 'verify_no' : 'verify_title';
      var form = (state === 'verified' || state === 'pending') ? '' :
        '<label class="lbl" for="v-name">' + esc(t('phone') ? '' : '') + '</label>' +
        '<input class="auth" id="v-name" data-testid="verify-name" placeholder="Name" value="' + esc(v.name || '') + '">' +
        '<input class="auth" id="v-house" data-testid="verify-house" placeholder="House number">' +
        '<input class="auth" id="v-voter" data-testid="verify-voter" placeholder="Voter ID">' +
        '<input class="auth" id="v-aadhaar" data-testid="verify-aadhaar" inputmode="numeric" maxlength="4" placeholder="Aadhaar last 4 (optional)">' +
        '<p class="pnote">Only the last 4 digits. A full Aadhaar number is never stored.</p>' +
        btn('send', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('verify_send'), ' data-testid="verify-send"');
      return back(t('verify_head'), '') +
        '<div class="v-card verify-card" data-testid="verify-card" data-state="' + esc(state) + '"><b style="font-family:' + fontOf(L()) + '">' + esc(t(key)) + '</b><p>' + esc(h(key)) + '</p>' +
        (v.verifyReason ? '<p>' + esc(v.verifyReason) + '</p>' : '') +
        '<p class="pnote">Ward ' + esc(S.ward || '–') + ' · ' + esc(v.phone || '') + '</p></div>' + form +
        '<div style="flex:1"></div><div class="v-footer">' + btn('home', 'v-btn--xl v-btn--outline', I('house', 22, 2.2), t('hello')) + '</div>' + homeInd();
    },
    prompt: function () { return [G('verify')]; },
    enter: function () {
      var iv = setInterval(function () {
        api('/api/me').then(function (r) {
          var prev = S.villager && S.villager.verification;
          S.villager = r.villager;
          save();
          if (cur.name === 'verify' && r.villager.verification !== prev) rerender();
        }).catch(function () { /* keep the last state */ });
      }, 3000);
      return function () { clearInterval(iv); };
    },
    act: {
      home: function () { show('home'); },
      send: function (el) {
        var name = (document.getElementById('v-name') || {}).value || '';
        var houseNo = (document.getElementById('v-house') || {}).value || '';
        var voterId = (document.getElementById('v-voter') || {}).value || '';
        var aadhaarLast4 = (document.getElementById('v-aadhaar') || {}).value || '';
        if (el) el.disabled = true;
        api('/api/me/verify', { body: { name: name, ward: S.ward, houseNo: houseNo, voterId: voterId, aadhaarLast4: aadhaarLast4 } }).then(function (r) {
          S.villager = r.villager;
          if (r.villager.ward) S.ward = r.villager.ward;
          save();
          rerender();
          speak(['GEN-02']);
        }).catch(function (e) { if (el) el.disabled = false; failed(e); });
      },
    },
  };

  function afterConsent() {
    if (!S.authed) return show('voter');
    if (!S.ward) return show('ward');
    show('home');
  }
  function postConsents() {
    return Promise.all([
      api('/api/consents', { body: { purpose: 'intake', granted: true, method: S.consentMethod || 'tap', lang: S.lang } }),
      api('/api/consents', { body: { purpose: 'voice_share', granted: Boolean(S.shareVoice), method: S.consentMethod2 || 'tap', lang: S.lang } }),
    ]);
  }
  function finishProfile() {
    return api('/api/me', { body: { ward: S.ward, lang: S.lang } }).then(function (r) {
      S.villager = r.villager;
      S.authed = true;
      save();
      return postConsents();
    });
  }

  /* ---------------- screen: Voter ID (EPIC) card scan, the primary sign-in (v2.21) ----------------
     Voice-guided: "place the card flat, hold the phone above it". Live rear camera inside a 3:2 card
     frame; a local steadiness + contrast check auto-captures; a QR/barcode (BarcodeDetector) or a typed
     EPIC number is read when present. With no camera (laptop on stage, permission denied) the sample
     card runs the same POST /api/auth/voter-card, session cookie, audit row and spoken welcome. */
  var EPIC_RE = /[A-Z]{3}\d{7}/;
  var SAMPLE_EPIC = 'TSK1842901';
  var vc = { stream: null, timer: null, busy: false, noCam: false, state: 'place', prev: null, steady: 0, detector: null, scanning: false };
  function vcStop() {
    if (vc.stream) { try { vc.stream.getTracks().forEach(function (x) { x.stop(); }); } catch (e) { /* ignore */ } }
    vc.stream = null;
    if (vc.timer) clearInterval(vc.timer);
    vc.timer = null;
  }
  function vcState(state, text) {
    vc.state = state;
    var f = $screen.querySelector('.vc__frame');
    if (f) f.setAttribute('data-state', state);
    var p = $screen.querySelector('[data-testid=voter-status]');
    if (p) { p.setAttribute('data-state', state); var sp = p.querySelector('span'); if (sp) sp.textContent = text; }
  }
  function sampleCard() {
    return '<div class="vc__sample" aria-hidden="true"><div class="vc__sample-top"><b>ELECTION COMMISSION OF INDIA</b><small>भारत निर्वाचन आयोग · భారత ఎన్నికల సంఘం</small></div>' +
      '<div class="vc__sample-body"><span class="vc__sample-photo">' + I('user', 30, 2) + '</span><div><small>EPIC No.</small><b class="num">' + SAMPLE_EPIC + '</b>' +
      '<small>Name</small><b>Lakshmi</b><small>Kondapur GP · Ward 3</small></div></div></div>';
  }
  function epicFrom(text) { var m = EPIC_RE.exec(String(text || '').toUpperCase().replace(/\s+/g, '')); return m ? m[0] : ''; }

  SCREENS.voter = {
    n: 'VC',
    render: function () {
      var lang = L();
      var f = 'font-family:' + fontOf(lang);
      var tileBtn = function (act, icon, label, testid) {
        return '<button type="button" class="vc__tile" data-act="' + act + '" data-testid="' + testid + '"><span class="vc__tile-ic">' + icon + '</span><span style="' + f + '">' + esc(label) + '</span></button>';
      };
      return back(t('voter_title'), h('voter_title')) + trail(2) +
        '<div class="vc" data-testid="voter-card">' +
        '<div class="vc__stage"><div class="vc__frame" data-state="' + esc(vc.state) + '">' +
        '<video class="vc__video" playsinline muted autoplay aria-label="Camera"></video>' + sampleCard() +
        '<span class="vc__c vc__c--tl"></span><span class="vc__c vc__c--tr"></span><span class="vc__c vc__c--bl"></span><span class="vc__c vc__c--br"></span><span class="vc__scan"></span>' +
        '<p class="vc__pill" data-testid="voter-status" role="status" aria-live="polite" data-state="' + esc(vc.state) + '">' + SVG_CARD + '<span style="' + f + '">' + esc(t(vc.noCam ? 'voter_nocam' : 'voter_place')) + '</span></p></div></div>' +
        '<p class="vc__hint">' + I('smartphone', 18, 2.2) + '<span style="' + f + '">' + esc(t('voter_tip')) + '</span></p></div>' +
        '<div class="v-footer vc__actions">' +
        '<button class="v-btn v-btn--xl v-btn--primary vc__cta" data-act="scan" data-testid="voter-scan"><span class="v-btn__ic">' + SVG_CAMERA + '</span><span style="' + f + '">' + esc(t('voter_scan')) + '</span></button>' +
        '<div class="vc__grid">' +
        tileBtn('demo', SVG_CARD, t('voter_demo'), 'voter-demo') +
        '<label class="vc__tile vc__photo"><input type="file" accept="image/*" capture="environment" data-testid="voter-photo" hidden><span class="vc__tile-ic">' + SVG_CAMERA + '</span><span style="' + f + '">' + esc(t('voter_photo')) + '</span></label>' +
        tileBtn('typeid', I('keyboard', 22, 2.2), t('voter_type'), 'voter-type') +
        tileBtn('usephone', I('phone', 22, 2.2), t('voter_phone'), 'voter-use-phone') +
        '</div>' +
        '<div class="vc__manual" hidden><div class="vc__manual-row"><input class="auth num" id="vc-epic" data-testid="voter-epic" autocapitalize="characters" maxlength="12" placeholder="ABC1234567" aria-label="Voter ID number">' +
        '<button class="v-btn v-btn--ok" type="button" data-act="epic" data-testid="voter-epic-ok" aria-label="OK">' + I('check', 22, 3) + '</button></div></div>' +
        '</div>' + homeInd();
    },
    enter: function () {
      vc.busy = false; vc.noCam = false; vc.steady = 0; vc.prev = null;
      vcState('place', t('voter_place'));
      vcCamera();
      return function () { vcStop(); };
    },
    prompt: function () { return [G('voter_intro')]; },
    afterPrompt: function () { if (vc.noCam && !vc.busy) speakGuide(C.guide('voter_nocam', L())); },
    act: {
      scan: function () { vcCapture(true); },
      demo: function () { vcDemo(); },
      usephone: function () { vcStop(); show('phone'); },
      typeid: function (el) {
        var m = $screen.querySelector('.vc__manual');
        if (!m) return;
        m.hidden = !m.hidden;
        el.setAttribute('aria-expanded', String(!m.hidden));
        el.classList.toggle('vc__tile--on', !m.hidden);
        if (!m.hidden) { var inp = document.getElementById('vc-epic'); if (inp) inp.focus(); }
      },
      epic: function () {
        var v = epicFrom((document.getElementById('vc-epic') || {}).value) || String((document.getElementById('vc-epic') || {}).value || '').trim();
        if (!v) return;
        vcLogin({ voterId: v, scanMode: 'manual' });
      },
    },
  };

  function vcNoCam() {
    vc.noCam = true;
    vcStop();
    vcState('nocam', t('voter_nocam'));
    // The intro may still be speaking; afterPrompt adds the no-camera cue. If it already finished, say it now.
    if (!A.state().speaking && !vc.busy) speakGuide(C.guide('voter_nocam', L()));
  }
  function vcCamera() {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || !window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return vcNoCam();
    md.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (stream) {
      if (cur.name !== 'voter') { stream.getTracks().forEach(function (x) { x.stop(); }); return; }
      vc.stream = stream;
      var video = $screen.querySelector('.vc__video');
      if (video) { video.srcObject = stream; var p = video.play(); if (p && p.catch) p.catch(function () { /* autoplay muted is allowed */ }); }
      var f = $screen.querySelector('.vc__frame');
      if (f) f.classList.add('vc__frame--live');
      try { if (window.BarcodeDetector) vc.detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'pdf417'] }); } catch (e) { vc.detector = null; }
      vc.timer = setInterval(vcTick, 400);
    }).catch(function () { vcNoCam(); });
  }
  // Local frame check: enough contrast (a card is in view) and little change between frames (held steady).
  function vcTick() {
    if (vc.busy || cur.name !== 'voter') return;
    var video = $screen.querySelector('.vc__video');
    if (!video || !video.videoWidth) return;
    var c = document.createElement('canvas'); c.width = 48; c.height = 32;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0, 48, 32);
    var px = g.getImageData(0, 0, 48, 32).data, n = px.length / 4, sum = 0, sq = 0, lum = new Array(n);
    for (var i = 0; i < n; i++) { var l = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]; lum[i] = l; sum += l; sq += l * l; }
    var mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean)), diff = 0;
    if (vc.prev) { for (var k = 0; k < n; k++) diff += Math.abs(lum[k] - vc.prev[k]); diff /= n; } else diff = 99;
    vc.prev = lum;
    if (vc.detector) {
      vc.detector.detect(video).then(function (codes) {
        var epic = (codes || []).map(function (x) { return epicFrom(x.rawValue); }).filter(Boolean)[0];
        if (epic && !vc.busy) vcLogin({ voterId: epic, scanMode: 'barcode' });
      }).catch(function () { /* unsupported format */ });
    }
    var good = sd > 28 && mean > 40 && diff < 7;
    vc.steady = good ? vc.steady + 1 : 0;
    if (good && vc.steady === 1) { vcState('hold', t('voter_hold')); speakGuide(C.guide('voter_hold', L())); }
    if (!good && vc.state === 'hold') vcState('place', t('voter_place'));
    if (vc.steady >= 4) vcCapture(false);
  }
  function vcCapture(manual) {
    if (vc.busy) return;
    if (!vc.stream) { if (manual) return vcDemo(); return; }
    var video = $screen.querySelector('.vc__video');
    var c = document.createElement('canvas');
    c.width = video && video.videoWidth || 640; c.height = video && video.videoHeight || 427;
    try { c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); } catch (e) { /* ignore */ }
    var send = function (epic) { vcLogin(epic ? { voterId: epic, scanMode: 'barcode' } : { sample: true, scanMode: 'camera' }); };
    // No on-device text reader ships with the app (zero dependencies): a QR/barcode gives the EPIC;
    // otherwise the captured card signs in as the demo roll's sample card.
    if (vc.detector) vc.detector.detect(c).then(function (codes) { send((codes || []).map(function (x) { return epicFrom(x.rawValue); }).filter(Boolean)[0]); }, function () { send(''); });
    else send('');
  }
  function vcDemo() {
    if (vc.busy) return;
    vcStop();
    var f = $screen.querySelector('.vc__frame');
    if (f) f.classList.add('vc__frame--demo');
    vcLogin({ voterId: SAMPLE_EPIC, sample: true, scanMode: 'sample' });
  }
  function vcPhoto(file) {
    if (!file || vc.busy) return;
    var done = function (epic) { vcLogin(epic ? { voterId: epic, scanMode: 'photo' } : { sample: true, scanMode: 'photo' }); };
    if (window.BarcodeDetector && window.createImageBitmap) {
      window.createImageBitmap(file).then(function (bmp) {
        return new window.BarcodeDetector().detect(bmp);
      }).then(function (codes) { done((codes || []).map(function (x) { return epicFrom(x.rawValue); }).filter(Boolean)[0]); }, function () { done(''); });
    } else done('');
  }
  document.addEventListener('change', function (e) {
    if (e.target && e.target.matches && e.target.matches('[data-testid=voter-photo]')) vcPhoto(e.target.files && e.target.files[0]);
  });
  function vcLogin(body) {
    if (vc.busy) return;
    vc.busy = true;
    if (vc.timer) { clearInterval(vc.timer); vc.timer = null; }
    vcState('hold', t('voter_hold'));
    speakGuide(C.guide('voter_hold', L()));
    var wait = new Promise(function (r) { setTimeout(r, 1200); });
    var call = api('/api/auth/voter-card', { body: { voterId: body.voterId || '', sample: Boolean(body.sample), scanMode: body.scanMode, lang: L() } });
    Promise.all([call, wait]).then(function (out) {
      var r = out[0];
      vcStop();
      S.authed = true;
      S.villager = r.villager;
      if (r.villager.ward) S.ward = r.villager.ward;
      save();
      var name = r.villager.name || '';
      vcState('ok', t('voter_ok', { name: name, n: r.villager.ward }));
      track('voter_card_login', { mode: body.scanMode });
      A.sfx('chime');
      postConsents().catch(function () { /* consent rows retry on the next screen */ });
      var welcome = C.guide('voter_welcome', L(), { name: name, n: r.villager.ward });
      if (guideOn()) A.play([{ text: welcome, lang: L() }], { key: 'home' });
      else { var lv = document.getElementById('live'); if (lv) lv.textContent = welcome; }
      setTimeout(function () { if (cur.name === 'voter') show('home', {}, { silent: true }); }, 1500);
    }).catch(function (e) {
      vc.busy = false;
      var f = $screen.querySelector('.vc__frame');
      if (f) f.classList.remove('vc__frame--demo');
      if (e && e.status === 404) {
        vcState('err', t('voter_notfound'));
        speakGuide((e.body && e.body.error && e.body.error.message) || C.guide('voter_notfound', L()));
        if (!vc.noCam && !vc.stream) vcCamera();
        return;
      }
      failed(e);
    });
  }

  /* ---------------- screens: home, listening, processing, confirm, sent ---------------- */

  SCREENS.home = {
    n: '03', warm: true,
    render: function () {
      var unheard = (S.inbox || []).filter(function (u) { return u.new; }).length;
      if (!unheard) unheard = (myReqs || []).reduce(function (n, r) { return n + (r.updates || []).filter(function (u) { return u.new; }).length; }, 0);
      var toVote = (needs || []).filter(function (x) { return !x.myVote; }).length;
      var nReq = myReqs ? myReqs.length : 0;
      var ver = (S.villager && S.villager.verification) || 'none';
      var chip = ver === 'verified' ? t('verify_ok') : ver === 'pending' ? t('verify_wait') : ver === 'rejected' ? t('verify_no') : t('verify_title');
      var topNeed = (needs && needs[0] && needs[0].title) ? (needs[0].title[L()] || needs[0].title.en || '') : '';
      var latest = myReqs && myReqs[0];
      var latestTitle = latest ? ((latest.groupTitle && (latest.groupTitle[L()] || latest.groupTitle.en)) || (latest.need && latest.need.en) || '') : '';
      var lang = L();
      var kicker = { te: 'త్వరిత అంశాలు', hi: 'जल्दी के विषय', en: 'Quick voice topics' }[lang] || 'Quick voice topics';
      var pulse = { te: (needs ? needs.length : 0) + ' అవసరాలు' + (toVote ? ' · ' + toVote + ' ఓటు' : ''), hi: (needs ? needs.length : 0) + ' ज़रूरतें' + (toVote ? ' · ' + toVote + ' वोट' : ''), en: (needs ? needs.length : 0) + ' open needs' + (toVote ? ' · ' + toVote + ' to vote' : '') }[lang];
      var topics = [['water', 'droplet'], ['roads', 'construction'], ['sanitation', 'drain'], ['power', 'zap']].map(function (pair) {
        var topic = C.TOPICS[pair[0]];
        return '<button type="button" class="pulse__chip" data-act="topic" data-topic="' + pair[0] + '">' + I(pair[1], 16, 2.2) + '<span style="font-family:' + fontOf(lang) + '">' + esc(topic[lang] || topic.en) + '</span></button>';
      }).join('');
      return appbar() +
        '<div class="home-stack">' +
        '<div class="home-hello"><div class="hello">' + I('sun', 20, 2.2) + '<span style="font-family:' + fontOf(lang) + '">' + esc(t('hello') + ((S.villager && S.villager.name) ? ', ' + S.villager.name : '')) + '</span></div>' + langChips() + '</div>' +
        '<button class="trust-pill" data-act="verify" data-testid="verify-state" data-state="' + esc(ver) + '">' + I(ver === 'verified' ? 'shield-check' : 'shield', 16, 2.2) + '<span style="font-family:' + fontOf(lang) + '">' + esc(chip) + '</span></button>' +
        (unheard ? '<button class="trust-pill" data-act="inbox" data-testid="inbox-badge">' + I('bell', 16, 2.2) + '<span style="font-family:' + fontOf(lang) + '">' + esc(t('inbox')) + ' · ' + unheard + '</span></button>' : '') +
        title('home', { size: 28 }) +
        '</div>' +
        '<div class="mic-zone"><div class="v-mic-wrap"><span class="halo halo--3"></span><span class="halo halo--2"></span><span class="halo halo--1"></span>' +
        '<button class="v-mic" data-act="mic" data-testid="tap-speak" aria-label="Tap to speak">' + I('mic', 64, 2.2) + '</button></div></div>' +
        '<p class="tap-speak" style="font-family:' + fontOf(lang) + '">' + esc(t('tap_speak')) + '</p>' + (h('tap_speak') ? '<p class="tap-speak__h">' + esc(h('tap_speak')) + '</p>' : '') +
        '<button class="sahayak-pill" data-act="sahayak" data-testid="sahayak" type="button">' + I('message-circle', 18, 2.2) + '<span style="font-family:' + fontOf(lang) + '">' + esc(t('sahayak')) + '</span></button>' +
        '<section class="pulse" data-testid="voice-topics"><p class="pulse__k" style="font-family:' + fontOf(lang) + '">' + esc(kicker) + '</p><div class="pulse__row">' + topics + '</div><p class="pulse__live" style="font-family:' + fontOf(lang) + '">' + esc(pulse) + '</p></section>' +
        '<div class="tiles">' +
        '<button class="tile" data-act="my">' + ico('brand', 'ticket', 26, 2.2) + (unheard ? '<span class="badge badge--new"><i>' + I('play', 12, 3) + '</i>' + esc(t('new')) + '</span>' : '') +
        '<b style="font-family:' + fontOf(lang) + '">' + esc(t('my_reqs')) + '</b><small>' + (showEn() ? 'My requests' : '') + (nReq ? (showEn() ? ' · ' : '') + nReq : '') + '</small>' +
        (latestTitle ? '<em class="preview">' + esc(latestTitle) + '</em>' : '') + '</button>' +
        '<button class="tile" data-act="needs">' + ico('sanit', 'users-round', 26, 2.2) + (toVote ? '<span class="badge badge--vote"><i>' + toVote + '</i>' + esc(t('vote')) + '</span>' : '') +
        '<b style="font-family:' + fontOf(lang) + '">' + esc(t('village')) + '</b><small>' + (showEn() ? 'Village needs' : '') + (needs && needs.length ? (showEn() ? ' · ' : '') + needs.length : '') + '</small>' +
        (topNeed ? '<em class="preview">' + esc(topNeed) + '</em>' : '') + '</button></div>' +
        '<div class="v-tabpad"></div>' + tabbar('home') + homeInd();
    },
    enter: function () {
      refreshMine().then(function () { if (cur.name === 'home') rerender(); });
      var iv = setInterval(function () {
        refreshMine().then(function (changed) { if (changed && cur.name === 'home') { rerender(); A.sfx('chime'); } });
      }, 5000);
      return function () { clearInterval(iv); };
    },
    prompt: function () { return ['VP-05', G('home_more')]; },
    act: {
      setlang: function (el) { switchLang(el.getAttribute('data-lang')); },
      mic: function () { startRecording(); },
      my: function () { show('my'); },
      needs: function () { show('needs'); },
      sahayak: function () { if (!verified()) return show('verify'); show('sahayak'); },
      topic: function () { startRecording(); },
      verify: function () { show('verify'); },
      inbox: function () { show('inbox'); },
    },
  };

  function sig() {
    return JSON.stringify([
      (myReqs || []).map(function (r) { return [r.id, (r.updates || []).length, r.groupStatus]; }),
      (needs || []).length,
      (S.inbox || []).map(function (u) { return [u.id, u.new]; }),
      S.villager && S.villager.verification,
    ]);
  }
  function refreshMine() {
    if (!S.authed) return Promise.resolve(false);
    var had = myReqs !== null;
    var before = sig();
    return Promise.all([
      api('/api/me/requests').then(function (r) { myReqs = r.requests; }),
      api('/api/votes/open').then(function (r) { needs = r.needs; }),
      api('/api/me/updates').then(function (r) { S.inbox = r.updates || []; }).catch(function () { S.inbox = S.inbox || []; }),
      api('/api/me').then(function (r) { S.villager = r.villager; if (r.villager.ward) S.ward = r.villager.ward; save(); }),
    ]).then(function () { return had && before !== sig(); }).catch(function (e) {
      if (e.status === 401) { S.authed = false; save(); route(); }
      return false;
    });
  }

  // Visible native language switch in the Home top area: no hunting for the gear icon.
  function langChips() {
    var short = { te: 'తె', hi: 'हिं', en: 'EN' };
    return '<div class="v-langchips" role="radiogroup" aria-label="Language" data-testid="lang-chips">' + C.LANGS.map(function (l) {
      var on = L() === l;
      return '<button type="button" class="v-langchip' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="setlang" data-lang="' + l + '" aria-label="' + C.LANG_INFO[l].en + '" style="font-family:' + fontOf(l) + '">' + short[l] + '</button>';
    }).join('') + '</div>';
  }
  function switchLang(l) {
    if (!l || l === L() || C.LANGS.indexOf(l) < 0) return;
    S.lang = l; S.pendingLang = l;
    document.documentElement.lang = l;
    save();
    if (S.authed) api('/api/me/prefs', { body: Object.assign({}, (S.villager && S.villager.prefs) || {}, { lang: l }) }).then(function (r) { S.villager = r.villager; save(); }).catch(function () { /* local choice still applies */ });
    A.setLang(l).then(function () {
      rerender();
      track('lang_switch', { lang: l, screen: cur.name });
      A.play([{ text: C.guide('lang_switched', l), lang: l }], { key: cur.name });
    });
  }

  /* ---- recording ---- */
  var session = null;
  function verified() { return S.villager && S.villager.verification === 'verified'; }
  function startRecording(opts) {
    opts = opts && typeof opts.retry === 'number' ? opts : { retry: 0 };
    if (!verified()) return show('verify');
    var sup = R.support();
    if (!sup.secure) return show('mic', { insecure: true }, { noHash: true });
    if (!sup.media || !sup.recorder) return show('mic', { unsupported: true }, { noHash: true });
    A.stop();
    show('listen', {}, { silent: true, noHash: true });
    // Web Speech gives a free transcript, but only when the server has no STT of its own
    // (on Android, two consumers of the mic at once can starve the recording).
    var useWeb = R.hasWebSpeech && !(S.meta && S.meta.stt === 'server');
    // Prompt, then the beep, then record, so the prompt itself is not recorded.
    A.play(['VP-06'], { key: 'listen' }).then(function () { return A.sfx('beep-start'); }).then(function () {
      if (cur.name !== 'listen') return null;
      return R.start({
        lang: C.LANG_INFO[L()].bcp, webSpeech: useWeb, maxMs: 60000, silenceMs: 2300, noSpeechMs: 8000,
        onLevel: onLevel, onTick: onTick,
      }).then(function (s) {
        micGranted = true;
        session = s;
        document.body.classList.add('is-recording');
        return s.done;
      }).then(function (res) {
        session = null;
        document.body.classList.remove('is-recording');
        if (cur.name !== 'listen' || res.reason === 'cancel') return;
        A.sfx('beep-stop');
        track('recorded', { s: Math.round(res.durationMs / 1000), reason: res.reason, transcript: Boolean(res.transcript), web: useWeb });
        if (!res.heardSpeech || res.durationMs < 900) {
          // One gentle automatic retry (capped at 1), then back to Home with the recorded hint.
          if (opts.retry < 1) {
            track('record_retry', { reason: res.reason, s: Math.round(res.durationMs / 100) / 10 });
            return A.play([G('retry')], { key: 'listen' }).then(function () { if (cur.name === 'listen') startRecording({ retry: opts.retry + 1 }); });
          }
          return speak(['VP-07']).then(function () { if (cur.name === 'listen') show('home', {}, { silent: true }); });
        }
        submitRecording(res);
      });
    }).catch(function (e) {
      session = null;
      document.body.classList.remove('is-recording');
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'PermissionDeniedError')) return show('mic', {}, { noHash: true });
      if (e && (e.name === 'NotFoundError' || e.name === 'NotReadableError')) return show('mic', { nodevice: true }, { noHash: true });
      failed(e);
    });
  }
  var bars$ = null, levelsLive = [];
  function onLevel(level) {
    if (!bars$) return;
    levelsLive.push(level);
    if (levelsLive.length % 3 !== 0) return;
    var n = bars$.length, tail = levelsLive.slice(-n * 3);
    for (var i = 0; i < n; i++) {
      var v = tail[Math.floor(i * tail.length / n)] || 0;
      bars$[i].style.height = Math.round(8 + 76 * Math.min(1, v * 1.4)) + 'px';
      bars$[i].classList.toggle('q', v < 0.12);
    }
  }
  function onTick(ms) {
    var tm = $screen.querySelector('.timer');
    if (tm) tm.firstChild.nodeValue = mmss(ms / 1000);
    var ring = $screen.querySelector('.v-ring circle:last-child');
    if (ring) ring.setAttribute('stroke-dashoffset', String(703.7 * (1 - Math.min(1, ms / 60000))));
  }

  SCREENS.listen = {
    n: '04',
    render: function () {
      return appbar() + '<div style="display:flex;justify-content:center;margin-top:12px"><span class="rec"><i></i><span style="font-family:' + fontOf(L()) + '">' + esc(t('rec')) + '</span></span></div>' +
        title('listening', { size: 34, style: 'margin-top:14px' }) +
        '<div class="v-wave" style="margin:28px 20px 6px" aria-hidden="true">' + bars(null, 42, 6, 10) + '</div>' +
        '<div style="display:grid;place-items:center;margin-top:8px"><div class="v-mic-wrap" style="width:240px;height:240px">' +
        '<svg class="v-ring" viewBox="0 0 240 240"><circle cx="120" cy="120" r="112" fill="none" stroke="var(--no-100)" stroke-width="10"/><circle cx="120" cy="120" r="112" fill="none" stroke="var(--no-600)" stroke-width="10" stroke-linecap="round" stroke-dasharray="703.7" stroke-dashoffset="703.7"/></svg>' +
        '<button class="v-mic v-mic--listening" data-act="stop" aria-label="Stop recording"><span class="stop-sq"></span></button></div></div>' +
        '<div class="timer num" style="margin-top:22px">0:00<small> / 1:00</small></div>' +
        '<p class="listen-cue" data-testid="listen-cue" style="font-family:' + fontOf(L()) + '">' + esc(t('listening')) + '</p><div style="flex:1"></div>' +
        '<button type="button" class="tapstop" data-act="stop" role="button" data-testid="tap-stop" style="font-family:' + fontOf(L()) + '">' + I('square', 20, 2.6) + esc(t('tap_stop')) + '</button>' +
        '<div class="tapstop__h">' + esc(h('tap_stop')) + '</div>' + homeInd();
    },
    enter: function () {
      levelsLive = [];
      bars$ = $screen.querySelectorAll('.v-wave i');
      return function () { bars$ = null; if (session) session.cancel(); };
    },
    prompt: function () { return ['VP-06']; },
    act: { stop: function () { if (session) session.stop(); else { A.stop(); show('home', {}, { silent: true }); } } },
  };

  function submitRecording(res) {
    var key = uid();
    var item = { id: key, createdAt: new Date().toISOString(), lang: L(), ward: S.ward, blob: res.blob, mime: res.mime, durationS: Math.round(res.durationMs / 100) / 10, transcript: res.transcript, levels: res.levels };
    mine = { url: URL.createObjectURL(res.blob), levels: res.levels, durationS: item.durationS };
    show('processing', {}, { noHash: true });
    var t0 = Date.now();
    // Saved on the phone first: nothing is lost if the network drops now.
    O.put(item).then(function () { return R.blobToDataUrl(res.blob); }).then(function (dataUrl) {
      if (navigator.onLine === false) { var e = new Error('offline'); e.network = true; throw e; }
      return api('/api/requests', { body: { audio: dataUrl, transcript: res.transcript, lang: L(), durationS: item.durationS, idempotencyKey: key, recordedAt: item.createdAt }, timeout: 30000 });
    }).then(function (r) {
      O.remove(key);
      draft = r;
      setTimeout(function () { if (cur.name === 'processing') show('confirm', {}, { noHash: true }); }, Math.max(0, 1600 - (Date.now() - t0)));
    }).catch(function (e) {
      if (e.network) return show('offline', {}, { noHash: true });
      O.remove(key);
      failed(e);
    });
  }

  function step(icon, k, state) {
    return '<div class="st st--' + state + '"><span class="c">' + I(icon, 26, 2.2) + '</span><b style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</b><span>' + esc(h(k)) + '</span></div>';
  }
  SCREENS.processing = {
    n: '05',
    render: function () {
      return appbar() + '<div style="display:grid;place-items:center;margin-top:40px"><div class="v-mic-wrap" style="width:220px;height:220px">' +
        '<svg class="v-ring" viewBox="0 0 220 220"><circle cx="110" cy="110" r="100" fill="none" stroke="var(--info-100)" stroke-width="8"/></svg>' +
        '<svg class="spin" viewBox="0 0 220 220"><circle cx="110" cy="110" r="100" fill="none" stroke="var(--info-600)" stroke-width="8" stroke-linecap="round" stroke-dasharray="160 468" transform="rotate(-60 110 110)"/></svg>' +
        '<div class="v-mic v-mic--processing" style="width:150px;height:150px">' + I('audio-lines', 60, 2.2) + '</div></div></div>' +
        title('moment', { size: 34, style: 'margin:30px 0 34px' }) +
        '<div class="steps">' + step('ear', 's_heard', 'done') + '<span class="ln ln--done"></span>' + step('sparkles', 's_understand', 'now') + '<span class="ln"></span>' + step('map-pin', 's_ward', 'next') + '</div>' +
        '<div style="flex:1"></div><div class="safe"><span class="c">' + I('shield-check', 20, 2.4) + '</span><span style="font-family:' + fontOf(L()) + '">' + esc(t('safe')) + '</span> <small>· saved</small></div><div style="height:58px"></div>' + homeInd();
    },
    enter: function () {
      var tm = setTimeout(function () {
        var s = $screen.querySelectorAll('.st'), l = $screen.querySelectorAll('.ln');
        if (s[2]) { s[1].className = 'st st--done'; s[2].className = 'st st--now'; l[1].className = 'ln ln--done'; }
      }, 900);
      return function () { clearTimeout(tm); };
    },
    prompt: function () { return ['VP-07b']; },
  };

  function understandHtml(d) {
    var u = d && d.understanding;
    if (!u) return '';
    var lang = (u.language && u.language.label) || '';
    var cat = (u.category && u.category.title && (u.category.title[L()] || u.category.title.en)) || '';
    var loc = (u.location && u.location.label) || '';
    var pri = u.priority || {};
    var eng = (u.engine && u.engine.label) || '';
    var row = function (k, v) { return '<dt>' + esc(k) + '</dt><dd>' + esc(v || '—') + '</dd>'; };
    return '<section class="v-card understood" data-testid="understood">' +
      '<b style="font-family:' + fontOf(L()) + '">' + esc(t('understood')) + '</b>' +
      (u.spoken && u.spoken[L()] ? '<p class="understood__say" data-testid="spoken-readback">' + esc(u.spoken[L()]) + '</p>' : '') +
      (u.noisy ? '<p class="understood__noise">' + esc(t('recorded')) + '</p>' : '') +
      '<details class="understood__more" data-testid="understood-details"><summary style="font-family:' + fontOf(L()) + '">' + esc(t('details')) + '</summary>' +
      '<dl>' + row('Heard', u.transcript || d.transcript) + row('Language', lang) + row('Category', cat) + row('Place', loc) +
      row('Urgency lens', pri.formula) + row('Engine', eng) + '</dl></details></section>';
  }
  function sendDraft(el, separate) {
    if (!draft) return;
    if (el) el.disabled = true;
    A.stop(); stopListening();
    var words = (document.getElementById('edit-words') || {}).value;
    var saveWords = words != null ? api('/api/requests/' + draft.id + '/text', { body: { transcript: words } }) : Promise.resolve(draft);
    saveWords.then(function (r) {
      draft = r;
      return api('/api/requests/' + draft.id + '/confirm', { body: separate ? { separate: true } : {} });
    }).then(function (r) { draft = r; myReqs = null; show('sent', {}, { noHash: true }); }).catch(function (e) {
      if (el) el.disabled = false;
      if (e.network) {
        O.put({ id: draft.id + '-c', confirmId: draft.id, createdAt: new Date().toISOString(), lang: L(), ward: draft.ward, durationS: mine && mine.durationS });
        return show('offline', {}, { noHash: true });
      }
      failed(e);
    });
  }
  function supportExisting(el) {
    if (!draft || !(draft.similar && draft.similar[0])) return sendDraft(el, false);
    if (el) el.disabled = true;
    A.stop(); stopListening();
    var groupId = draft.similar[0].groupId;
    api('/api/requests/' + draft.id + '/support', { body: { groupId: groupId } }).then(function (r) {
      draft = r; myReqs = null; show('sent', {}, { noHash: true });
    }).catch(function (e) {
      if (el) el.disabled = false;
      failed(e);
    });
  }

  SCREENS.confirm = {
    n: '06',
    render: function () {
      if (!draft) return appbar();
      var low = draft.lowConfidence;
      var tone = C.TOPICS[draft.topic] ? C.TOPICS[draft.topic].tone : 'brand';
      var card = low
        ? ico('brand', 'audio-lines', 56, 1.9) + '<h2 style="font-family:' + fontOf(L()) + '">' + esc(t('recorded')) + '</h2>' + (DEMO && L() !== 'en' ? '<div class="en">' + esc(C.helper('recorded')) + '</div>' : '') + '<div class="chips">' + wardChip(draft.ward) + '</div>'
        : ico(tone, draft.icon, 56, 1.9) + '<h2 style="font-family:' + fontOf(L()) + '">' + esc(draft.need[L()]) + '</h2>' + (DEMO && L() !== 'en' ? '<div class="en">' + esc(draft.need.en) + '</div>' : '') + '<div class="chips">' + wardChip(draft.ward) + topicChip(draft.topic) + '</div>';
      var rec = mine || (draft.audio ? { url: draft.audio.url, levels: null, durationS: draft.audio.duration } : null);
      if (rec) {
        card += '<hr><div class="mine"><button class="v-play v-play--sm" data-act="mine" aria-label="Play my recording">' + I('play', 22, 2.6) + '</button><span class="lbl" style="font-family:' + fontOf(L()) + '">' + esc(t('my_voice')) +
          '<small>' + esc(h('my_voice')) + '</small></span><span class="bars">' + bars(rec.levels, 22, 6, 28) + '</span><time>' + mmss(rec.durationS) + '</time></div>';
      }
      var words = '<label class="type-need"><span style="font-family:' + fontOf(L()) + '">' + esc(t('your_words')) + '</span><textarea id="edit-words" data-testid="edit-words" rows="3">' + esc(draft.transcript || '') + '</textarea><small>' + esc(h('your_words')) + '</small></label>';
      var pics = (low ? '<div class="or">' + esc(t('pick_or')) + '</div><div class="pics pics--row">' + pictureButtons() + '</div>' : '') + words + '<div style="flex:1;min-height:12px"></div>';
      var understood = understandHtml(draft);
      var match = (draft.similar || [])[0];
      var dup = match ? '<section class="v-card dup" data-testid="similar-need"><b style="font-family:' + fontOf(L()) + '">' + esc(t('same_need')) + '</b><p>' + esc((match.title && (match.title[L()] || match.title.en)) || '') + '</p><p class="dup__meta">' + esc(t('ward_n', { n: match.ward })) + ' · ' + esc(t('people', { n: match.people })) + (showEn() ? ' · ' + Math.round((match.score || 0) * 100) + '%' : '') + '</p>' + (L() === 'en' || DEMO ? '<p class="dup__why">' + esc((match.reasons || []).join(' · ')) + '</p>' : '') +
        '<button class="v-btn v-btn--ok" data-act="support" data-testid="support-existing" type="button">' + I('users-round', 20, 2.2) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('support_btn')) + '</span></button>' +
        '<button class="v-btn v-btn--outline" data-act="separate" data-testid="send-separate" type="button"><span style="font-family:' + fontOf(L()) + '">' + esc(t('separate_btn')) + '</span></button></section>' : '';
      var footer = match
        ? '<div class="v-footer">' + btn('again', 'v-btn--xl v-btn--outline', I('rotate-ccw', 24, 2.6), t('again'), ' style="flex:1"') + '</div>'
        : '<div class="v-footer">' + btn('again', 'v-btn--xl v-btn--outline', I('rotate-ccw', 24, 2.6), t('again'), ' style="flex:.8"') + btn('yes', 'v-btn--xl v-btn--ok', I('check', 26, 3), t('yes')) + '</div>';
      return appbar() + title('confirm', { size: 34, style: 'margin:16px 0 22px' }) + '<div class="v-card v-card--raised rb">' + card + '</div>' + understood + dup + pics + sayhint(match ? 'support_btn' : 'say_yn') +
        footer + homeInd();
    },
    prompt: function () { return draft ? draft.readback : ['GEN-01']; },
    afterPrompt: function () {
      var match = draft && draft.similar && draft.similar[0];
      guideItems([G(match ? 'confirm_support' : 'confirm_next')], function () { confirmListen(false); });
    },
    act: {
      mine: function () { var rec = mine || (draft && draft.audio); if (rec) A.playUrl(rec.url); },
      support: function (el) { supportExisting(el); },
      separate: function (el) { sendDraft(el, true); },
      pic: function (el) {
        api('/api/requests/' + draft.id + '/topic', { body: { object: el.getAttribute('data-o') } }).then(function (r) {
          draft = r; draft.lowConfidence = false; rerender(); speak(draft.readback, SCREENS.confirm.afterPrompt);
        }).catch(failed);
      },
      yes: function (el) {
        var match = draft && draft.similar && draft.similar[0];
        if (match && !el) return supportExisting(null);
        sendDraft(el, false);
      },
      again: function () {
        A.stop(); stopListening();
        if (draft) api('/api/requests/' + draft.id + '/discard', { body: {} }).catch(function () { /* ignore */ });
        draft = null;
        speak(['VP-09']).then(function () { if (cur.name === 'confirm') startRecording(); });
      },
      listen: function () { confirmListen(true); },
    },
  };
  function confirmListen(force) { var a = SCREENS.confirm.act; listenYesNo(function () { a.yes(); }, function () { a.again(); }, { force: force }); }

  SCREENS.sent = {
    n: '07',
    render: function () {
      if (draft && draft.supported) {
        return appbar() + '<div class="done"><span class="h1"></span><span class="h2"></span><span class="c">' + I('check', 52, 3) + '</span></div>' +
          title('joined', { size: 32, style: 'margin:12px 0 16px' }) +
          '<div class="v-card understood" data-testid="supported"><p class="understood__say">' + esc(draft.say || t('joined')) + '</p><p class="dup__meta">' + esc(draft.people || 0) + ' people on this need</p></div>' +
          '<div style="flex:1"></div><div class="v-footer">' + btn('home', 'v-btn--xl v-btn--primary', I('house', 24, 2.4), t('home_btn')) + '</div>' + homeInd();
      }
      var others = draft && draft.others ? draft.others : 0;
      var lbl = function (k) { return '<b style="font-family:' + fontOf(L()) + '">' + esc(t(k, { k: others })) + '</b><small>' + esc(h(k, { k: others })) + '</small>'; };
      var faces = ['#C56A40', '#1E7B4A', '#1F5FA8'].slice(0, Math.min(3, Math.max(1, others))).map(function (c) { return '<span style="background:' + c + '">' + I('user', 20, 2.4) + '</span>'; }).join('');
      var crowd = others > 0
        ? '<div class="faces">' + faces + '<span style="background:var(--ink-900);font:700 13px/1 var(--font-num)">+' + others + '</span></div><div>' + lbl('others') + '</div>'
        : '<div class="faces"><span style="background:#C56A40">' + I('user', 20, 2.4) + '</span></div><div>' + lbl('first') + '</div>';
      var conf = '<span class="conf" style="width:10px;height:10px;background:var(--terracotta-600);top:6px;left:8px;transform:rotate(20deg)"></span><span class="conf" style="width:8px;height:8px;background:var(--warn-500);top:24px;right:-2px;border-radius:50%"></span>' +
        '<span class="conf" style="width:12px;height:5px;background:var(--clay-500);bottom:18px;left:-6px;transform:rotate(-30deg)"></span><span class="conf" style="width:7px;height:7px;background:var(--info-600);bottom:4px;right:16px;border-radius:50%"></span>' +
        '<span class="conf" style="width:11px;height:5px;background:var(--ok-600);top:-4px;right:40px;transform:rotate(40deg)"></span>';
      var path = [['send', 'p_sent', true], ['list-ordered', 'p_rank'], ['vote', 'p_vote'], ['megaphone', 'p_news']].map(function (p, i) {
        return '<div class="p' + (p[2] ? ' p--done' : '') + '"><span class="c">' + I(p[0], 22, 2.2) + '</span><b style="font-family:' + fontOf(L()) + '">' + esc(t(p[1])) + '</b></div>' + (i < 3 ? '<span class="l"></span>' : '');
      }).join('');
      return appbar() + '<div class="done"><span class="h1"></span><span class="h2"></span><span class="c">' + I('check', 52, 3) + '</span>' + conf + '</div>' +
        title('sent', { size: 34, style: 'margin:12px 0 20px' }) +
        (draft && draft.understanding && draft.understanding.spoken ? '<p class="understood__say sent-say" data-testid="spoken-readback">' + esc(draft.understanding.spoken[L()] || '') + '</p>' : '') +
        '<div class="v-card v-card--raised ticket"><div class="ticket__top"><div class="ticket__lbl" style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc(t('your_no')) + '</b><span>' + esc(h('your_no')) + '</span></div>' +
        '<div class="ticket__no num" data-testid="req-number">' + esc(draft && draft.number) + '</div><button class="v-play v-play--solid" data-act="num" aria-label="Hear number again">' + I('volume-2', 24, 2.4) + '</button></div>' +
        '<div class="ticket__cut"></div><div class="crowd">' + crowd + '</div></div>' +
        '<div class="path" style="margin-top:24px">' + path + '</div><div style="flex:1"></div>' +
        '<div class="v-footer">' + btn('my', 'v-btn--xl v-btn--outline', I('ticket', 24, 2.4), t('my_list'), ' data-testid="see-mine"') + btn('home', 'v-btn--xl v-btn--primary', I('house', 24, 2.4), t('home_btn')) + '</div>' + homeInd();
    },
    enter: function () { myReqs = myReqs || null; },
    prompt: function () {
      if (draft && draft.supported) return [{ text: draft.say || t('joined'), lang: L() }, G('joined_next')];
      return (draft && draft.sent ? draft.sent : ['GEN-02']).concat([G('sent_next')]);
    },
    act: { num: function () { if (draft) A.play(C.clips.number(draft.number)); }, home: function () { show('home'); }, my: function () { show('my'); } },
  };

  /* ---------------- screens: village needs + vote, my requests ---------------- */

  function needCard(g) {
    var on = active === g.id && !g.myVote;
    var meta = '<div class="need__meta"><span>' + I('map-pin', 15, 2.4) + esc(t('ward_n', { n: g.ward })) + '</span><span>' + I('users-round', 15, 2.4) + esc(t('people', { n: g.why.D })) + '</span></div>';
    var top = '<div class="need__top">' + ico(g.tone || 'brand', g.icon, 32, 2) + '<div class="need__t"><b style="font-family:' + fontOf(L()) + '">' + esc(g.title[L()] || g.title.en) + '</b>' + meta + '</div>' +
      (on ? '' : '<button class="v-play v-play--sm" data-act="hear" data-id="' + g.id + '" aria-label="Hear this need">' + I('play', 20, 2.6) + '</button>') + '</div>';
    var body;
    if (g.myVote) {
      body = '<div class="res"><div class="res__bar"><i style="width:' + g.votes.yesPct + '%"></i></div><div class="res__row"><span class="mine"><i>' + I('check', 14, 3.2) + '</i><span style="font-family:' + fontOf(L()) + '">' +
        esc(t(g.myVote === 'yes' ? 'my_vote_yes' : 'my_vote_no')) + '</span></span><span class="pct" style="font-family:' + fontOf(L()) + '">' + esc(t('pct_votes', { p: g.votes.yesPct, n: g.votes.total })) + '</span></div></div>';
    } else if (g.canVote === false) {
      var msg = g.block === 'ward' ? t('other_ward', { n: g.ward, mine: S.ward }) : t('cannot_vote');
      body = '<p class="pnote" data-testid="vote-block" data-block="' + esc(g.block || 'unverified') + '" style="margin:12px 0 0">' + esc(msg) + '</p>';
    } else {
      var q = on ? '<div class="q"><button class="v-play v-play--solid v-play--sm" data-act="hear" data-id="' + g.id + '" aria-label="Hear the question">' + I(A.state().speaking ? 'pause' : 'play', 20, 2.6) + '</button>' +
        '<div style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc(t('q_first')) + '</b><small>' + esc(h('q_first')) + '</small></div>' +
        '<span class="eq"><i style="height:10px"></i><i style="height:20px"></i><i style="height:14px"></i><i style="height:22px"></i><i style="height:8px"></i></span></div>' : '';
      body = q + '<div class="votes"' + (on ? '' : ' style="margin-top:14px"') + '>' + btn('vote', 'v-btn--no', I('x', 22, 3), t('no'), ' data-id="' + g.id + '" data-v="no"') +
        btn('vote', 'v-btn--ok', I('check', 22, 3), t('yes'), ' data-id="' + g.id + '" data-v="yes"') + '</div>';
    }
    return '<div class="v-card need' + (on ? ' need--on' : '') + '" data-gid="' + g.id + '">' + top + body + '</div>';
  }

  SCREENS.needs = {
    n: '08',
    render: function () {
      var cards;
      if (!needs) cards = '<div class="v-card need skel"></div><div class="v-card need skel"></div>';
      else if (!needs.length) cards = '<div class="v-card" style="text-align:center;padding:28px"><b style="font:700 20px/1.3 ' + fontOf(L()) + '">' + esc(t('no_needs')) + '</b></div>';
      else cards = needs.map(needCard).join('');
      return back(t('village_h'), h('village_h')) + '<div class="list">' + cards + '</div>' +
        '<div class="dock"><button class="v-mic" data-act="dock" aria-label="Vote by speaking">' + I('mic', 32, 2.4) + '</button><div><b style="font-family:' + fontOf(L()) + '">' + esc(t('dock')) + '</b><small>' + esc(h('dock')) + '</small></div></div>' + tabbar('needs') + homeInd();
    },
    enter: function () {
      active = null;
      api('/api/votes/open').then(function (r) {
        needs = r.needs;
        var first = needs.filter(function (x) { return !x.myVote; })[0];
        if (first && !active) active = first.id;
        if (cur.name === 'needs') rerender();
        if (SCREENS.needs._introDone) readNextNeed();
      }).catch(failedSoft);
      SCREENS.needs._introDone = false;
    },
    prompt: function () { return ['VP-12i']; },
    afterPrompt: function () { SCREENS.needs._introDone = true; if (needs) readNextNeed(); },
    act: {
      hear: function (el) {
        var g = findNeed(el.getAttribute('data-id'));
        if (!g) return;
        if (active === g.id && A.state().speaking) return A.stop();
        active = g.id;
        rerender();
        speak(g.myVote ? g.needClip : g.question).then(function (f) { if (f && !g.myVote) listenVote(g, false); });
      },
      vote: function (el) { castVote(el.getAttribute('data-id'), el.getAttribute('data-v'), 'tap'); },
      dock: function () {
        var g = findNeed(active) || (needs || []).filter(function (x) { return !x.myVote; })[0];
        if (!g) return;
        active = g.id;
        rerender();
        speak(g.question).then(function (f) { if (f) listenVote(g, true); });
      },
    },
  };
  // Auto-read the next unvoted need aloud in the villager's language, then listen for yes/no.
  function readNextNeed() {
    if (cur.name !== 'needs' || !guideOn()) return;
    var g = findNeed(active);
    if (!g || g.myVote) g = (needs || []).filter(function (x) { return !x.myVote && x.canVote !== false; })[0];
    if (!g) { if ((needs || []).length) speakGuide(C.guide('needs_done', L())); return; }
    active = g.id;
    rerender();
    var card = $screen.querySelector('[data-gid="' + g.id + '"]');
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }
    guideItems((g.question || []).concat([G('needs_vote')]), function () { listenVote(g, false); });
  }
  function findNeed(id) { return (needs || []).filter(function (x) { return x.id === id; })[0]; }
  function listenVote(g, force) { listenYesNo(function () { castVote(g.id, 'yes', 'voice'); }, function () { castVote(g.id, 'no', 'voice'); }, { force: force }); }
  function castVote(id, value, method) {
    if (!S.villager || S.villager.verification !== 'verified') return show('verify');
    stopListening();
    A.stop();
    var g = findNeed(id);
    api('/api/votes', { body: { groupId: id, value: value, channel: 'app', method: method } }).then(function (r) {
      if (g) { g.myVote = value; g.votes = { yes: r.yes, no: r.no, total: r.total, yesPct: r.yesPct }; }
      var nxt = (needs || []).filter(function (x) { return !x.myVote; })[0];
      active = nxt ? nxt.id : null;
      if (cur.name === 'needs') rerender();
      speak(['VP-13']).then(function (f) { if (f && cur.name === 'needs') readNextNeed(); });
    }).catch(failed);
  }

  function dataLink() { return '<button class="datalink" data-act="data">' + I('shield-check', 16, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('my_data')) + '</span>' + (showEn() && L() !== 'en' ? '<small>· My data</small>' : '') + '</button>'; }
  function pillTone(st) { return { 'ST-06': 'ok', 'ST-03': 'ok', 'ST-05': 'info', 'ST-02': 'info', 'ST-04': 'info', 'ST-07': 'warn', 'ST-08': 'no' }[st] || 'brand'; }
  function mySummary() {
    if (!myReqs || !myReqs.length) return [G('my_empty')];
    var st = statusOf(myReqs[0]).st;
    var said = (C.STATUS[st] && (C.STATUS[st][L()] || C.STATUS[st].en)) || '';
    return [G('my_summary', { n: myReqs.length, status: said })];
  }
  function statusOf(r) { return r.timeline.filter(function (s) { return s.state === 'now'; })[0] || r.timeline[0]; }

  SCREENS.my = {
    n: '09',
    render: function () {
      var head = back(t('my_reqs_h'), h('my_reqs_h'));
      if (!myReqs) return head + '<div class="list"><div class="v-card need skel"></div></div>' + homeInd();
      if (!myReqs.length) {
        return head + '<div class="v-card empty">' + ico('brand', 'ticket', 34, 2) + '<h2 style="font-family:' + fontOf(L()) + '">' + esc(t('no_reqs')) + '</h2><p>' + esc(h('no_reqs')) + '</p></div><div style="flex:1"></div>' +
          footer1('mic', I('mic', 24, 2.4), t('home')) + dataLink() + '<div class="v-tabpad"></div>' + tabbar('my') + homeInd();
      }
      var cards = myReqs.map(function (r) {
        var u = r.updates[0];
        var st = statusOf(r);
        var info = C.STATUS[st.st] || { label: { en: '' }, icon: 'inbox' };
        var steps = r.timeline || [];
        var nowAt = steps.indexOf(st);
        var dots = '<ol class="myreq__steps" aria-label="Step ' + (nowAt + 1) + ' of ' + steps.length + '">' + steps.map(function (x) {
          return '<li class="myreq__dot myreq__dot--' + esc(x.state) + '"></li>';
        }).join('') + '</ol>';
        return '<article class="myreq-card"><button class="myreq__main" data-act="open" data-id="' + r.id + '" data-testid="my-request" data-number="' + esc(r.number || '') + '">' + ico(r.tone, r.icon, 26, 2) +
          '<span class="myreq__t"><b style="font-family:' + fontOf(L()) + '">' + esc((r.groupTitle && r.groupTitle[L()]) || (r.title && (r.title[L()] || r.title.en)) || '') + '</b>' +
          '<span class="myreq__meta">' + I('ticket', 14, 2.4) + esc(r.joined ? t('joined') : t('no_n', { n: r.number })) + '</span></span>' +
          (u && u.new ? '<span class="upd__new">' + esc(t('new')) + '</span>' : '<span class="chev">' + I('chevron-right', 22, 2.4) + '</span>') + '</button>' +
          '<div class="myreq__foot"><span class="st-pill st-pill--' + pillTone(st.st) + '" data-testid="status-pill" data-st="' + esc(st.st || '') + '">' + I(info.icon, 16, 2.6) + '<span style="font-family:' + fontOf(L()) + '">' + esc(info.label[L()] || info.label.en) + '</span></span>' +
          dots + '<button type="button" class="v-play myreq__play" data-act="hear" data-id="' + r.id + '" aria-label="Hear status">' + I('volume-2', 20, 2.4) + '</button></div></article>';
      }).join('');
      return head + '<div class="list list--my">' + cards + '</div><div style="flex:1"></div>' + dataLink() + '<div class="v-tabpad"></div>' + tabbar('my') + homeInd();
    },
    enter: function () {
      var had = Boolean(myReqs);
      refreshMine().then(function () { if (cur.name !== 'my') return; rerender(); if (!had && guideOn()) speak(mySummary()); });
    },
    prompt: function () { return myReqs ? mySummary() : null; },
    act: {
      open: function (el) { show('req', { id: el.getAttribute('data-id') }); }, mic: function () { show('home'); }, data: function () { show('data'); },
      hear: function (el) {
        var r = (myReqs || []).filter(function (x) { return String(x.id) === el.getAttribute('data-id'); })[0];
        if (!r) return;
        var st = statusOf(r), said = (C.STATUS[st.st] && (C.STATUS[st.st][L()] || C.STATUS[st.st].en)) || '';
        var title = (r.groupTitle && r.groupTitle[L()]) || (r.title && (r.title[L()] || r.title.en)) || '';
        var u = r.updates && r.updates[0];
        speak([{ text: title + '. ' + said, lang: L() }].concat(u ? updateItems(u) : []));
      },
    },
  };

  SCREENS.inbox = {
    n: '09',
    render: function () {
      var items = (S.inbox || []).filter(function (u) { return u.new; });
      var cards = items.length ? items.map(function (u) {
        var title = (u.title && (u.title[L()] || u.title.en)) || u.text || '';
        return '<button class="v-card need myreq" data-act="open" data-id="' + esc(u.id) + '" data-testid="inbox-item"><div class="need__top"><div class="need__t"><b style="font-family:' + fontOf(L()) + '">' + esc(title) + '</b>' +
          '<div class="need__meta"><span>' + esc((C.STATUS[u.template] || {})[L()] || u.text) + '</span></div></div><span class="upd__new">' + esc(t('new')) + '</span></div>' +
          (u.proof ? '<img class="proof" alt="" src="' + esc(u.proof) + '">' : '') +
          (u.note ? '<p class="upd__note">' + esc(u.note) + '</p>' : '') + '</button>';
      }).join('') : '<div class="v-card empty"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('no_inbox')) + '</h2></div>';
      return back(t('inbox'), h('inbox')) + '<div class="list" data-testid="inbox">' + cards + '</div>' + homeInd();
    },
    enter: function () { refreshMine().then(function () { if (cur.name === 'inbox') rerender(); }); },
    prompt: function () { return ['VP-16']; },
    act: {
      open: function (el) {
        var id = el.getAttribute('data-id');
        var u = (S.inbox || []).filter(function (x) { return x.id === id; })[0];
        if (!u) return;
        var req = (myReqs || []).filter(function (r) { return r.groupId === u.groupId || (r.updates || []).some(function (x) { return x.id === id; }); })[0];
        if (req && !String(req.id).startsWith('vote-')) show('req', { id: req.id });
        else speak(updateItems(u));
      },
    },
  };

  function updateItems(u) {
    var items = (u.clips || []).slice();
    if (u.noteAudio) items.push({ url: u.noteAudio, text: u.note });
    else if (u.note) items.push({ text: u.note, lang: L() }); // dynamic text: live TTS or browser voice
    return items;
  }
  function curReq() { return (myReqs || []).filter(function (x) { return x.id === cur.params.id; })[0]; }
  function wantsSpoken() { var p = S.villager && S.villager.prefs; return !p || p.notifySpoken !== false; }
  function playUpdate(u) { speak(['VP-16'].concat(updateItems(u))).then(function (f) { if (f) { markHeard(u); if (cur.name === 'req') rerender(); } }); }
  function markHeard(u) { if (!u.new) return; u.new = false; api('/api/me/updates/' + u.id + '/heard', { body: {} }).catch(function () { /* ignore */ }); }

  SCREENS.req = {
    n: '09',
    render: function (p) {
      var r = curReq();
      var head = back(t('my_req'), h('my_req'));
      if (!r) return head + '<div class="list"><div class="v-card need skel"></div></div>' + homeInd();
      var u = r.updates[0];
      var upd = u ? '<div class="upd"><div class="upd__top">' + (u.new ? '<span class="upd__new">' + esc(t('new')) + '</span>' : '') + '<span class="upd__who">' + esc(u.author) + ' · ' + dateShort(u.ts) + '</span></div>' +
        '<h3 style="font-family:' + fontOf(L()) + '">' + esc((C.STATUS[u.template] || {})[L()] || u.text) + '</h3>' + (u.note ? '<p class="upd__note">' + esc(u.note) + '</p>' : '') +
        (u.proof ? '<img class="proof" data-testid="proof" alt="Photo of the finished work" src="' + esc(u.proof) + '">' : '') +
        '<div class="v-player"><button class="v-play v-play--solid v-play--sm" data-act="upd" aria-label="Play the update">' + I('play', 20, 2.6) + '</button><span class="bars">' + wave(31, 30, 6, 26) + '</span><time>' + mmss(seqDur(u.clips)) + '</time></div></div>' : '';
      var tl = r.timeline.map(function (s, i) {
        var st = C.STATUS[s.st] || {};
        var lbl = s.label || st.label || { en: s.key };
        var when = s.at ? dateShort(s.at) : s.plannedAt ? 'from ' + dateShort(s.plannedAt) : '';
        return '<li class="' + (s.state === 'now' ? 'now' : s.state === 'next' ? 'next' : '') + '"><span class="dot">' + I(st.icon || 'circle', 22, 2.4) + '</span><span class="lbl"><b style="font-family:' + fontOf(L()) + '">' + esc(lbl[L()] || lbl.en) + '</b><span>' + esc((DEMO && L() !== 'en' ? lbl.en + (when ? ' · ' : '') : '') + when) + '</span></span>' +
          '<button class="v-play v-play--sm' + (s.state === 'now' ? ' v-play--solid' : '') + '" data-act="step" data-i="' + i + '" aria-label="Hear: ' + esc(lbl.en) + '">' + I('play', 18, 2.6) + '</button></li>';
      }).join('');
      return head + '<div class="v-card head">' + ico(r.tone, r.icon, 34, 2) + '<div style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc((r.groupTitle && r.groupTitle[L()]) || r.title[L()]) + '</b>' +
        '<div class="chips"><span class="v-chip v-chip--sm" style="background:var(--terracotta-100);color:var(--terracotta-800)">' + I('ticket', 15, 2.4) + esc(r.joined ? t('joined') : t('no_n', { n: r.number })) + '</span>' + wardChip(r.ward, true) + '</div></div></div>' +
        upd + '<div class="tlwrap"><ol class="v-tl">' + tl + '</ol></div><div style="flex:1"></div>' + footer1('all', I('list-music', 24, 2.4), t('hear_all')) + homeInd();
    },
    enter: function () {
      var go = function () {
        if (cur.name !== 'req') return;
        rerender();
        var r = curReq();
        if (r && r.updates[0] && r.updates[0].new && wantsSpoken()) playUpdate(r.updates[0]);
        else if (r && !SCREENS.req._spoke) speak(SCREENS.req.prompt());
      };
      SCREENS.req._spoke = Boolean(curReq());
      if (!curReq()) refreshMine().then(go); else setTimeout(function () { var r = curReq(); if (r.updates[0] && r.updates[0].new && wantsSpoken()) playUpdate(r.updates[0]); }, 0);
      var iv = setInterval(function () {
        refreshMine().then(function (ch) {
          if (!ch || cur.name !== 'req') return;
          rerender();
          var r = curReq();
          if (r && r.updates[0] && r.updates[0].new && wantsSpoken()) A.sfx('chime').then(function () { playUpdate(r.updates[0]); });
        });
      }, 5000);
      return function () { clearInterval(iv); };
    },
    prompt: function () {
      var r = curReq();
      if (!r) return null;
      if (r.updates[0] && r.updates[0].new) return null; // enter() plays the new update and marks it heard
      var now = statusOf(r);
      return ['VP-16'].concat(r.updates[0] ? updateItems(r.updates[0]) : [now.st]);
    },
    act: {
      upd: function () { var r = curReq(); if (r && r.updates[0]) playUpdate(r.updates[0]); },
      step: function (el) {
        var r = curReq();
        var s = r.timeline[Number(el.getAttribute('data-i'))];
        var u = r.updates.filter(function (x) { return x.template === s.st; })[0];
        speak(u ? updateItems(u) : (s.st ? [s.st] : [{ text: (s.label && (s.label[L()] || s.label.en)) || s.key, lang: L() }]));
      },
      all: function () {
        var r = curReq();
        var items = ['VP-16'];
        r.updates.slice().reverse().forEach(function (u) { items = items.concat(updateItems(u)); });
        if (!r.updates.length) items.push('ST-01');
        speak(items).then(function (f) { if (f) { r.updates.forEach(markHeard); rerender(); } });
      },
    },
  };

  /* ---------------- Sahayak: spoken back-and-forth ---------------- */
  SCREENS.sahayak = {
    n: 'S',
    render: function () {
      var box = S.sahayak || { say: t('sahayak'), step: 'problem' };
      var speaking = A.state().speaking;
      var dup = box.duplicate;
      var actions = '';
      if (box.step === 'done' && box.tickets && box.tickets.length > 1) {
        actions = box.tickets.map(function (tk) {
          return '<p class="pnote" data-testid="sahayak-number">Request ' + esc(tk.number) + '</p>';
        }).join('') + btn('home', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('ok'));
      } else if (box.step === 'done' && box.ticket) {
        actions = '<p class="pnote" data-testid="sahayak-number">Request ' + esc(box.ticket.number) + '</p>' + btn('home', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('ok'));
      } else if (box.step === 'split') {
        actions = '<div class="sahayak-actions">' +
          btn('split', 'v-btn--xl v-btn--yes', I('split', 22, 2.2), t('sahayak_both'), ' data-testid="sahayak-split"') +
          btn('one', 'v-btn--xl v-btn--outline', I('plus', 22, 2.2), t('sahayak_one'), ' data-testid="sahayak-one"') +
          '</div>';
      } else if (dup && box.step === 'confirm') {
        actions = '<div class="v-card"><b style="font-family:' + fontOf(L()) + '">' + esc((dup.title && (dup.title[L()] || dup.title.en)) || '') + '</b><p>' + esc(t('ward_n', { n: dup.ward })) + ' · ' + esc(t('people', { n: dup.people })) + '</p></div>' +
          '<div class="sahayak-actions">' +
          btn('join', 'v-btn--xl v-btn--yes', I('users-round', 22, 2.2), t('sahayak_join'), ' data-testid="sahayak-join"') +
          btn('file', 'v-btn--xl v-btn--outline', I('plus', 22, 2.2), t('sahayak_new'), ' data-testid="sahayak-new"') +
          '</div>';
      } else if (box.step === 'confirm') {
        actions = '<div class="sahayak-actions">' + btn('file', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('yes'), ' data-testid="sahayak-file"') + '</div>';
      }
      return '<div class="sahayak-screen">' + back('Sahayak', h('sahayak')) +
        '<div class="sahayak' + (speaking ? ' is-speaking' : '') + '" data-testid="sahayak-avatar" aria-hidden="true"><div class="face"><i></i><i></i><b></b></div><span class="ring"></span><span class="ring r2"></span></div>' +
        '<p class="captions" data-testid="sahayak-caption" style="font-family:' + fontOf(L()) + '">' + esc(box.step === 'confirm' ? (box.say || '') : (box.say || '')) + '</p>' +
        '<p class="sahayak-listen" data-testid="sahayak-listening"><i></i><span style="font-family:' + fontOf(L()) + '">' + esc(t('listening')) + ' · ' + esc(t('sahayak_stop')) + '</span></p>' +
        (box.step === 'done' ? '' : '<div class="sayrow"><input id="sahayak-say" data-testid="sahayak-say" placeholder="' + esc(t('listening')) + '">' +
          '<button class="v-mic v-mic--sm" data-act="mic" aria-label="Speak">' + I('mic', 28, 2.2) + '</button>' +
          '<button class="v-btn v-btn--yes" data-act="send" data-testid="sahayak-send">' + esc(t('ok')) + '</button></div>') +
        actions + '</div>' + homeInd();
    },
    enter: function () {
      S.sahayak = S.sahayak || { step: 'problem', slots: {}, say: '' };
      var off = A.on(function (st) {
        if (cur.name !== 'sahayak') return;
        var el = document.querySelector('.sahayak');
        if (el) el.classList.toggle('is-speaking', st.speaking);
        var cap = document.querySelector('[data-testid=sahayak-caption]');
        if (!cap || !S.sahayak) return;
        if (S.sahayak.step === 'confirm') cap.textContent = S.sahayak.say || '';
      });
      if (!S.sahayak.say) ask('');
      else speakLine(S.sahayak);
      return function () { off(); };
    },
    prompt: function () { return ['VP-06']; },
    act: {
      send: function () { var el = document.getElementById('sahayak-say'); ask(el ? el.value : ''); if (el) el.value = ''; },
      file: function () { ask('', 'file'); },
      split: function () { ask('', 'split'); },
      one: function () { ask('', 'file', 'first'); },
      join: function () { ask('', 'join'); },
      home: function () { show('home'); },
      mic: function () { listenLine(); },
    },
  };

  function speakLine(box) {
    var cap = document.querySelector('[data-testid=sahayak-caption]');
    if (cap) cap.textContent = box.say || '';
    var items = [];
    if (box.step === 'confirm') {
      if (box.say) items.push({ text: box.say, lang: L() });
    } else {
      items = (box.clips || ['VP-06']).slice();
      if (box.say) items.push({ text: box.say, lang: L() });
    }
    if (items.length) speak(items);
  }
  var sahayakListen = null;
  function endListen() {
    sahayakListen = null;
    document.body.classList.remove('is-recording');
  }
  function ask(text, action, which) {
    var body = { transcript: text || '', step: (S.sahayak && S.sahayak.step) || 'problem', slots: (S.sahayak && S.sahayak.slots) || {}, lang: L() };
    if (action) body.action = action;
    if (which) body.which = which;
    if (action === 'join' && S.sahayak && S.sahayak.duplicate) body.groupId = S.sahayak.duplicate.groupId;
    if (action === 'file' && S.sahayak) body.slots = S.sahayak.slots;
    return api('/api/sahayak', { body: body, timeout: 25000 }).then(function (r) {
      S.sahayak = { step: r.step, slots: r.slots || body.slots, say: r.say, clips: r.clips, duplicate: r.duplicate || null, ticket: r.ticket || null, tickets: r.tickets || null, joined: r.joined };
      if (cur.name === 'sahayak') rerender();
      speakLine(S.sahayak);
      if (r.ticket) { myReqs = null; }
    }).catch(failed);
  }
  function listenLine() {
    if (sahayakListen) { sahayakListen.stop(); return; }
    if (!R.support().media) { var el = document.getElementById('sahayak-say'); if (el) el.focus(); return; }
    var useWeb = R.hasWebSpeech && !(S.meta && S.meta.stt === 'server');
    R.start({
      lang: C.LANG_INFO[L()].bcp, webSpeech: useWeb, maxMs: 12000, silenceMs: 1200, noSpeechMs: 7000,
    }).then(function (session) {
      sahayakListen = session;
      document.body.classList.add('is-recording');
      return session.done;
    }).then(function (rec) {
      endListen();
      if (!rec || rec.reason === 'cancel' || cur.name !== 'sahayak') return;
      var typed = (document.getElementById('sahayak-say') || {}).value || '';
      ask(rec.transcript || typed);
    }).catch(function () {
      endListen();
      var field = document.getElementById('sahayak-say');
      if (field) field.focus();
    });
  }

  /* ---------------- villager settings ---------------- */
  function applyPersonal(prefs, pub) {
    prefs = prefs || {};
    var theme = prefs.theme || (pub && pub.appearance && pub.appearance.theme) || 'system';
    if (theme !== 'light' && theme !== 'dark') theme = 'system';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('vgs-theme', theme); } catch (e) {}
    document.documentElement.dataset.text = prefs.textSize || (pub && pub.appearance && pub.appearance.textSize) || 'md';
    document.documentElement.dataset.contrast = prefs.contrast ? 'high' : 'off';
    document.documentElement.dataset.rate = prefs.speed || (pub && pub.voice && pub.voice.speed) || 1;
    var aiOn = pub && pub.voice ? pub.voice.aiVoice !== false : true;
    document.documentElement.dataset.ai = aiOn ? 'on' : 'off';
  }
  var ACT_SETTINGS = {
    settings: function () { if (!S.authed) return show('voter'); show('settings'); },
  };
  var _oldClick = null;
  SCREENS.settings = {
    n: 'S2',
    render: function () {
      var p = (S.villager && S.villager.prefs) || {};
      var v = S.villager || {};
      var speed = p.speed || 1;
      var lw = function (k) { return '<span style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</span>'; };
      return back(t('settings'), h('settings')) +
        '<form id="v-settings" class="v-settings" data-testid="app-settings">' +
        '<section class="v-card setcard"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('s_lang_voice')) + '</h2>' +
        '<span class="set-label">' + lw('s_lang') + '</span><div class="lang-seg" role="radiogroup" aria-label="Language">' + ['te', 'hi', 'en'].map(function (l) {
          return '<button type="button" class="lang-seg__b' + (L() === l ? ' on' : '') + '" data-act="pick-lang" data-lang="' + l + '" role="radio" aria-checked="' + (L() === l) + '">' + esc(C.LANG_INFO[l].name) + '</button>';
        }).join('') + '</div><input type="hidden" name="lang" value="' + esc(L()) + '">' +
        '<span class="set-label">' + lw('s_look') + '</span><div class="theme-seg" role="radiogroup" aria-label="Theme">' +
        [['system', 's_system'], ['light', 's_light'], ['dark', 's_dark']].map(function (o) {
          var cur = p.theme || 'system';
          return '<label><input type="radio" name="theme" value="' + o[0] + '"' + (cur === o[0] ? ' checked' : '') + '>' + lw(o[1]) + '</label>';
        }).join('') + '</div>' +
        '<span class="set-label">' + lw('s_text') + '</span><div class="theme-seg text-seg" role="radiogroup" aria-label="Text size">' + [['sm', 's_sm'], ['md', 's_md'], ['lg', 's_lg']].map(function (o) {
          return '<label><input type="radio" name="textSize" value="' + o[0] + '"' + ((p.textSize || 'md') === o[0] ? ' checked' : '') + '>' + lw(o[1]) + '</label>';
        }).join('') + '</div>' +
        '<label class="set-field">' + lw('s_speed') + '<input name="speed" type="range" min="0.8" max="1.4" step="0.1" value="' + speed + '"></label>' +
        '<label class="set-check"><input name="replayIntro" type="checkbox"' + (p.replayIntro !== false ? ' checked' : '') + '>' + lw('s_replay') + '</label>' +
        '<label class="set-check"><input name="notifySpoken" type="checkbox"' + (p.notifySpoken !== false ? ' checked' : '') + '>' + lw('s_spoken') + '</label></section>' +
        '<section class="v-card setcard"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('s_ward')) + '</h2><p>' + esc(t('ward_n', { n: S.ward || '–' })) + ' · ' + esc(v.phone || '') + (v.voterIdMasked ? ' · ' + esc(v.voterIdMasked) : '') + '</p><p>' + lw('s_verif') + ': <b data-testid="v-verify">' + esc(v.verification || 'none') + '</b></p>' +
        '<button class="datalink" type="button" data-act="mydata">' + I('shield-check', 16, 2.4) + lw('my_data') + '</button></section>' +
        '<div class="v-footer"><button class="v-btn v-btn--yes" type="button" data-act="save-prefs" data-testid="save-prefs">' + lw('save') + '</button>' +
        '<button class="v-btn v-btn--outline" type="button" data-act="signout">' + lw('signout') + '</button></div></form>' + homeInd();
    },
    prompt: function () { return [G('settings')]; },
    act: {
      mydata: function () { show('data'); },
      'pick-lang': function (el) {
        var lang = el.getAttribute('data-lang');
        var f = document.getElementById('v-settings');
        if (f && f.lang) f.lang.value = lang;
        document.querySelectorAll('.lang-seg__b').forEach(function (b) {
          var on = b.getAttribute('data-lang') === lang;
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      },
      'save-prefs': function () {
        var f = document.getElementById('v-settings');
        var body = {
          lang: f.lang.value, textSize: (f.querySelector('[name=textSize]:checked') || {}).value || 'md', speed: Number(f.speed.value),
          replayIntro: f.replayIntro.checked, notifySpoken: f.notifySpoken.checked,
          theme: (f.querySelector('[name=theme]:checked') || {}).value || 'system',
        };
        var before = L();
        api('/api/me/prefs', { body: body }).then(function (r) {
          S.villager = r.villager; S.lang = r.villager.lang; document.documentElement.lang = S.lang; save();
          applyPersonal(r.villager.prefs, S.meta && S.meta.settings);
          var changed = S.lang !== before;
          A.setLang(S.lang).then(function () {
            if (!changed) return show('home');
            show('home', {}, { silent: true });
            A.play([{ text: C.guide('lang_switched', S.lang), lang: S.lang }, 'VP-05'], { key: 'home' });
          });
        }).catch(failed);
      },
      signout: function () {
        api('/api/auth/logout', { body: {} }).catch(function () {}).then(function () {
          S.authed = false; S.villager = null; save(); show('voter');
        });
      },
    },
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act=settings]');
    if (el) ACT_SETTINGS.settings();
  });

  /* ---------------- screens: offline, mic denied, error, my data ---------------- */

  SCREENS.offline = {
    n: '10',
    render: function () {
      var items = cur.params.items || [];
      var q = items.map(function (it) {
        return '<div class="qi">' + ico('brand', 'audio-lines', 28, 2) + '<div style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc(t('recorded_need')) + '</b><small>Ward ' + esc(it.ward) +
          (it.durationS ? ' · ' + mmss(it.durationS) + ' recording' : '') + '</small></div><span class="wait">' + I('hourglass', 16, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t(flushing ? 'sending' : 'waiting')) + '</span></span></div>';
      }).join('');
      return appbar() + '<div style="display:flex;justify-content:center;margin-top:2px"><span class="v-offline">' + I('cloud-off', 20, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('offline')) +
        '</span> <span style="font:500 13px/1 var(--font-text);opacity:.7">' + (navigator.onLine === false ? 'Offline' : 'Weak network') + '</span></span></div>' +
        '<div class="ill"><span class="bg"></span><span class="cloud">' + I('wifi-off', 22, 2.2) + '</span><span class="phone"><div>' + I('audio-lines', 34, 2.2) + '</div></span><span class="ok">' + I('check', 26, 3) + '</span></div>' +
        title('saved_phone', { style: 'margin:16px 0 22px' }) +
        '<div class="v-card queue"><div class="queue__h"><span style="font-family:' + fontOf(L()) + '">' + esc(t('to_send')) + '</span><span>Waiting to send · ' + items.length + '</span></div>' + q +
        '<div class="sync">' + I('refresh-cw', 18, 2.2) + 'Sends by itself when the network returns</div></div><div style="flex:1"></div>' +
        '<div class="v-footer">' + btn('retry', 'v-btn--xl v-btn--outline', I('refresh-cw', 22, 2.6), t('again'), ' style="flex:.8"') + btn('home', 'v-btn--xl v-btn--primary', I('house', 24, 2.4), t('home_btn')) + '</div>' + homeInd();
    },
    enter: function () {
      O.all().then(function (items) { cur.params.items = items; if (cur.name === 'offline') rerender(); });
      var iv = setInterval(function () { flushOutbox(); }, 8000);
      return function () { clearInterval(iv); };
    },
    prompt: function () { return ['VP-30']; },
    act: { retry: function () { flushOutbox(true); }, home: function () { show('home'); } },
  };

  SCREENS.mic = {
    n: '11',
    render: function (p) {
      var k = p.insecure ? 'insecure' : 'mic_allow';
      return appbar() + '<div class="warn"><span class="c">' + I('mic-off', 48, 2.2) + '</span><span class="l">' + I('lock', 20, 2.4) + '</span></div>' +
        title(k, { style: 'margin:14px 0 16px' }) +
        '<div class="v-card guide"><div class="url"><span class="lk">' + I('lock', 15, 2.6) + '</span>' + esc(location.host) + '</div><span style="color:var(--ink-600)">' + I('arrow-right', 20, 2.4) + '</span><div class="tog">' + I('mic', 18, 2.4) + '<span class="sw"></span></div></div>' +
        '<div style="padding:12px 20px 0;display:flex">' + btn('retry', 'v-btn--primary', I('refresh-cw', 22, 2.6), t('try_again')) + '</div>' +
        '<label class="type-need"><span style="font-family:' + fontOf(L()) + '">' + esc(t('type_need')) + '</span><textarea id="type-need" data-testid="type-need" rows="3"></textarea></label>' +
        '<div style="padding:8px 20px 0;display:flex">' + btn('typed', 'v-btn--yes', I('check', 22, 2.6), t('send_words'), ' data-testid="type-send"') + '</div>' +
        '<div class="or">' + esc(t('pick_or')) + '</div><div class="pics">' + pictureButtons(true) + '</div>' + homeInd();
    },
    prompt: function () { return ['VP-31']; },
    act: {
      retry: function () {
        if (!R.support().media) return speak(['VP-31']);
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          s.getTracks().forEach(function (x) { x.stop(); });
          micGranted = true;
          startRecording();
        }).catch(function () { speak(['VP-31']); });
      },
      typed: function () { fileWithoutMic({ transcript: (document.getElementById('type-need') || {}).value || '' }); },
      pic: function (el) { fileWithoutMic({ topicPicture: el.getAttribute('data-o') }); },
    },
  };

  SCREENS.error = {
    n: '11',
    render: function (p) {
      return appbar() + '<div class="warn"><span class="c">' + I('circle-alert', 48, 2.2) + '</span></div>' + title('error', { style: 'margin:14px 0 16px' }) +
        '<div style="flex:1"></div><div class="v-footer">' + btn('home', 'v-btn--xl v-btn--outline', I('house', 24, 2.4), t('home_btn'), ' style="flex:.8"') + btn('retry', 'v-btn--xl v-btn--primary', I('refresh-cw', 22, 2.6), t('try_again')) + '</div>' + homeInd();
    },
    prompt: function (p) { return [p.key && /^VP-\d/.test(p.key) && A.text(p.key) ? p.key : 'VP-32']; },
    act: { retry: function () { startRecording(); }, home: function () { show('home'); } },
  };
  function fileWithoutMic(extra) {
    if (!verified()) return show('verify');
    var text = String(extra.transcript || '').trim();
    if (!extra.topicPicture && text.length < 3) return;
    mine = null;
    var key = uid();
    var item = { id: key, createdAt: new Date().toISOString(), lang: L(), ward: S.ward, transcript: text, topicPicture: extra.topicPicture || null, durationS: 0 };
    show('processing', {}, { noHash: true });
    O.put(item).then(function () {
      if (navigator.onLine === false) { var e = new Error('offline'); e.network = true; throw e; }
      return api('/api/requests', { body: { transcript: text, topicPicture: extra.topicPicture, lang: L(), idempotencyKey: key, recordedAt: item.createdAt }, timeout: 30000 });
    }).then(function (r) {
      O.remove(key);
      draft = r;
      setTimeout(function () { if (cur.name === 'processing') show('confirm', {}, { noHash: true }); }, 700);
    }).catch(function (e) {
      if (e.network) return show('offline', {}, { noHash: true });
      O.remove(key);
      failed(e);
    });
  }
  function failed(e) {
    if (window.console) console.warn('[vgs]', e);
    track('error', { code: e && e.message, screen: cur.name });
    if (e && e.status === 401) { S.authed = false; save(); return route(); }
    show('error', { key: e && e.key }, { noHash: true });
  }
  function failedSoft(e) { if (window.console) console.warn('[vgs]', e); }

  SCREENS.data = {
    n: '09',
    render: function () {
      var v = S.villager || {};
      return back(t('my_data'), 'My data') + '<div class="v-card head">' + ico('brand', 'shield-check', 34, 2) + '<div style="flex:1"><b class="num">' + esc(v.phone || '') + '</b><div class="chips">' + wardChip(S.ward, true) +
        '<span class="v-chip v-chip--sm">' + esc(C.LANG_INFO[L()].name) + '</span></div></div></div>' +
        '<div class="v-card datacard">Your voice notes are kept for 1 year after the work is done. Only panchayat staff can hear them' + (S.shareVoice ? '' : '; the sarpanch sees a summary, not your voice') + '.' +
        '<br><br>Deleting removes your number, your recordings and your words within 7 days.</div>' +
        '<div style="flex:1"></div><div class="v-footer">' + btn('lang', 'v-btn--xl v-btn--outline', I('globe', 24, 2.4), C.LANG_INFO[L()].name, ' style="flex:.7"') +
        btn('out', 'v-btn--xl v-btn--outline', I('log-out', 24, 2.4), t('signout'), ' style="flex:.7"') +
        btn('del', 'v-btn--xl v-btn--no', I('trash-2', 24, 2.4), cur.params.sure ? t('yes') + '?' : t('delete_data')) + '</div>' + homeInd();
    },
    prompt: function () { return [G('data')]; },
    act: {
      lang: function () { show('lang'); },
      out: function () {
        api('/api/auth/logout', { body: {} }).catch(function () { /* cookie cleared or already gone */ }).then(function () {
          S.authed = false; S.villager = null; myReqs = null; needs = null; save();
          show('voter');
        });
      },
      del: function () {
        if (!cur.params.sure) { cur.params.sure = true; rerender(); return speak(['VP-03']); }
        api('/api/me', { method: 'DELETE' }).then(function () {
          var lang = S.lang;
          S = { lang: lang, meta: S.meta }; save(); myReqs = null; needs = null;
          speak(['VP-33']).then(function () { show('lang'); });
        }).catch(failed);
      },
    },
  };

  /* ---------------- offline outbox: auto-send ---------------- */
  var flushing = false;
  function sendItem(it) {
    if (it.confirmId) return api('/api/requests/' + it.confirmId + '/confirm', { body: {} });
    var body = { transcript: it.transcript, lang: it.lang, durationS: it.durationS, idempotencyKey: it.id, recordedAt: it.createdAt, autoConfirm: true, topicPicture: it.topicPicture };
    var p = it.blob ? R.blobToDataUrl(it.blob).then(function (d) { body.audio = d; }) : Promise.resolve();
    return p.then(function () { return api('/api/requests', { body: body, timeout: 30000 }); }).then(function (r) {
      return r.status === 'draft' ? api('/api/requests/' + r.id + '/confirm', { body: {} }) : r;
    });
  }
  function flushOutbox(manual) {
    if (flushing || !S.authed) return Promise.resolve();
    flushing = true;
    return O.all().then(function (items) {
      if (!items.length) return 0;
      if (cur.name === 'offline') rerender();
      var sent = 0;
      return items.reduce(function (chain, it) {
        return chain.then(function () {
          return sendItem(it).then(function () { sent++; return O.remove(it.id); }, function (e) {
            if (e && e.network) throw e; // still offline: stop and retry later
            // A permanent error (e.g. a 400) must not block the queue forever.
            it.fails = (it.fails || 0) + 1;
            return it.fails >= 3 ? O.remove(it.id) : O.put(it);
          });
        });
      }, Promise.resolve()).then(function () { return sent; }, function () {
        if (manual && cur.name === 'offline') speak(['VP-30']);
        return sent;
      });
    }).then(function (n) {
      flushing = false;
      if (n) {
        myReqs = null;
        track('outbox_sent', { n: n });
        A.sfx('chime').then(function () { A.play(['VP-30s'], { noReplay: true }); });
        if (cur.name === 'offline') show('my');
      } else if (cur.name === 'offline') rerender();
    }).catch(function () { flushing = false; });
  }
  window.addEventListener('online', function () { flushOutbox(); });
  window.addEventListener('offline', function () { if (cur.name === 'offline') rerender(); });
  setInterval(function () { if (navigator.onLine !== false) flushOutbox(); }, 30000);

  /* ---------------- boot ---------------- */
  function boot() {
    var lang = S.lang || guessLang();
    S.pendingLang = lang;
    document.documentElement.lang = lang;
    var slow = setTimeout(function () {
      $screen.innerHTML = '<div class="waking"><img src="/img/icon.svg" width="80" height="80" alt=""><p style="font-family:' + fontOf(lang) + '">' + esc(C.t('waking', lang)) + '</p><small>' + esc(C.helper('waking')) + '</small></div>';
    }, 1500);
    function loadMeta(left) {
      return api('/api/meta', { timeout: 20000 }).then(function (m) {
        S.meta = m; S.metaError = false;
        if (typeof applyPersonal === 'function') applyPersonal(S.villager && S.villager.prefs, m.settings);
      }).catch(function () {
        if (left > 0) return new Promise(function (resolve) { setTimeout(resolve, 1500); }).then(function () { return loadMeta(left - 1); });
        S.metaError = true;
      });
    }
    var metaP = loadMeta(3);
    var meP = api('/api/me').then(function (r) {
      S.authed = true;
      S.villager = r.villager;
      if (r.villager.ward) S.ward = r.villager.ward;
      if (r.villager.consent) S.consent = true;
      if (r.villager.shareVoice) S.shareVoice = true;
      if (typeof applyPersonal === 'function') applyPersonal(r.villager.prefs, S.meta && S.meta.settings);
    }).catch(function () { S.authed = false; });
    Promise.all([metaP, A.setLang(lang), meP]).then(function () {
      clearTimeout(slow);
      show('start', {}, { noHash: true });
      if (A.warm) A.warm();
    });
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* ignore */ });
    }
  }
  // Test hooks for the end-to-end suite (read-only views of state).
  window.__vgs = { state: function () { return S; }, audio: A, screen: function () { return cur.name; }, flush: flushOutbox, draft: function () { return draft; }, go: show, showDraft: function (d) { draft = d; show('confirm', {}, { noHash: true }); } };
  boot();
})();
