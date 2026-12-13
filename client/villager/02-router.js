
  /* ---------------- router ---------------- */
  var SCREENS = {};
  function show(name, params, opts) {
    opts = opts || {};
    if (cur.leave) { try { cur.leave(); } catch (e) { /* ignore */ } }
    stopListening();
    cur = { name: name, params: params || {}, leave: null };
    talkSt.state = 'tap'; talkSt.heard = '';
    if (S.authed) liveStream();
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
    if (prompt && !opts.silent && replay && guideOn()) {
      if (!A.isUnlocked()) promptPending = true;
      speak(prompt, sc.afterPrompt).then(function (f) { if (f) promptPending = false; });
    }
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
    // v2.23 voice-first order: location -> language -> voter/address card -> details -> listen-or-create hub.
    if (!S.area) return show('location', {}, { replace: true });
    if (!S.lang) return show('lang', {}, { replace: true });
    if (!S.authed) return show(name === 'phone' ? 'phone' : 'voter', {}, { replace: true });
    if (!S.ward) return show('ward', {}, { replace: true });
    if (!S.detailsOk) return show('details', {}, { replace: true });
    var allowed = ['home', 'needs', 'my', 'req', 'offline', 'data', 'lang', 'verify', 'sahayak', 'settings', 'inbox', 'details'];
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
      var parent = { needs: 'home', my: 'home', req: 'my', data: 'my', voter: 'lang', lang: 'location', details: 'home', phone: 'voter', otp: 'phone', ward: 'phone', offline: 'home', mic: 'home', verify: 'home', sahayak: 'home', settings: 'home', inbox: 'home' }[cur.name] || 'home';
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
  // v2.23: every yes/no question is a conversational turn (auto-listen after the prompt, no mic gate).
  function listenYesNo(onYes, onNo, opts) {
    opts = opts || {};
    return converse(opts.keys || ['yes', 'no'], function (intent) {
      if (intent === 'yes') { onYes(); return true; }
      if (intent === 'no') { onNo(); return true; }
      if (intent && opts.on && opts.on[intent]) { opts.on[intent](); return true; }
      return false;
    }, { force: opts.force });
  }
  function listenYesNoOld(onYes, onNo, opts) {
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
