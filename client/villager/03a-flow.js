
  /* ---------------- v2.23 voice-first conversation: speak, then listen, on every screen ---------------- */
  var talkSt = { state: 'tap', heard: '' };
  function talkOrb(big) {
    var st = talkSt.state, lbl = st === 'listen' ? t('talk_listen') : st === 'heard' ? t('talk_heard', { x: talkSt.heard }) : st === 'speak' ? t('talk_speaking') : t('talk_tap');
    return '<button type="button" class="v-talk' + (big ? ' v-talk--big' : '') + '" data-act="talk" data-testid="talk-orb" data-state="' + st + '" aria-label="' + esc(t('talk_tap')) + '">' +
      '<span class="v-talk__orb" aria-hidden="true"><i></i><i></i>' + I('mic', big ? 30 : 20, 2.4) + '</span><span class="v-talk__l" style="font-family:' + fontOf(L()) + '">' + esc(lbl) + '</span></button>';
  }
  function talkState(st, heard) {
    talkSt.state = st; if (heard != null) talkSt.heard = String(heard).slice(0, 40);
    var els = $screen.querySelectorAll('.v-talk');
    for (var i = 0; i < els.length; i++) {
      var big = els[i].classList.contains('v-talk--big');
      els[i].outerHTML = talkOrb(big);
    }
    var hint = $screen.querySelector('.v-sayhint');
    if (hint) hint.classList.toggle('on', st === 'listen');
  }
  function firstAlt(text) { return String(text || '').split(' | ')[0].trim(); }
  /** converse(keys, onIntent): listen for one spoken reply and hand back the matched intent + full text. */
  function converse(keys, onIntent, opts) {
    opts = opts || {};
    if (!opts.force && !guideOn()) return;
    var serverStt = S.meta && S.meta.stt === 'server';
    if (!R.hasWebSpeech && !serverStt) { talkState('tap'); return; }
    stopListening();
    var me = listening = { cancelled: false }, name = cur.name;
    document.body.classList.add('is-listening');
    talkState('listen');
    var lang = opts.lang || L();
    R.listenText({ lang: C.LANG_INFO[lang].bcp, code: lang, serverStt: serverStt, ms: opts.ms || 6500,
      accept: keys && !opts.freeText ? function (x) { return Boolean(C.matchIntent(x, keys)); } : null,
    }).then(function (text) {
      if (me.cancelled || cur.name !== name) return;
      listening = null;
      document.body.classList.remove('is-listening');
      var intent = text && keys ? C.matchIntent(text, keys) : null;
      track('voice_turn', { screen: name, intent: intent || (text ? 'text' : 'none') });
      talkState(text ? 'heard' : 'tap', text ? firstAlt(text) : '');
      if (!text) return;
      var handled = onIntent(intent, text);
      if (!handled && !opts.retried) {
        speakGuide(C.guide('not_heard', L()), L(), function () { converse(keys, onIntent, Object.assign({}, opts, { retried: true })); });
      }
    });
  }
  ACT.talk = function () {
    var sc = SCREENS[cur.name];
    A.stop();
    if (sc && sc.listen) sc.listen(true);
  };
  A.on(function (st) {
    if (st.speaking && talkSt.state !== 'speak' && talkSt.state !== 'listen') talkState('speak');
    else if (!st.speaking && talkSt.state === 'speak') talkState('tap');
  });

  /* ---------------- Step 1: location access + area capture ---------------- */
  var loc = { state: 'ask' };
  function gpOf() { return (S.meta && S.meta.gp) || { name: { en: 'Kondapur' }, district: 'Siddipet', state: 'Telangana', wards: [] }; }
  function villageName() { var g = gpOf(); return (g.name && (g.name[L()] || g.name.en)) || 'Kondapur'; }
  function areaLabel(ward) {
    var g = gpOf();
    var dist = g.district ? (g.district === 'Siddipet' ? t('district_name') : g.district) : ''; var st = g.state ? (g.state === 'Telangana' ? t('state_name') : g.state) : '';
    return villageName() + (ward ? ' · ' + t('ward_n', { n: ward }) : '') + (dist ? ', ' + dist : '') + (st ? ', ' + st : '');
  }
  function suggestLang() {
    var st = String(gpOf().state || '').toLowerCase();
    if (/telangana|andhra/.test(st)) return 'te';
    if (/uttar|bihar|madhya|rajasthan|haryana|delhi|jharkhand|chhattisgarh|himachal|uttarakhand/.test(st)) return 'hi';
    return 'en';
  }
  function wardFrom(text) {
    var m = /(\d{1,2})/.exec(String(text || ''));
    var n = m ? Number(m[1]) : 0;
    var wards = (gpOf().wards || []).map(function (w) { return w.n; });
    return n && (!wards.length || wards.indexOf(n) >= 0) ? n : 0;
  }
  SCREENS.location = {
    n: 'L', warm: true,
    render: function () {
      var f = 'font-family:' + fontOf(L());
      var status = '';
      if (loc.state === 'finding') status = '<p class="loc__status" data-testid="loc-status" data-state="finding">' + I('loader-circle', 18, 2.4) + '<span style="' + f + '">' + esc(t('loc_finding')) + '</span></p>';
      if (loc.state === 'ok') status = '<div class="loc__found" data-testid="loc-status" data-state="ok">' + I('circle-check', 22, 2.4) + '<div><b style="' + f + '">' + esc(t('loc_ok')) + '</b><span data-testid="loc-area">' + esc(S.area || areaLabel()) + '</span></div></div>';
      var chips = '';
      if (loc.state === 'pick') {
        var wards = gpOf().wards && gpOf().wards.length ? gpOf().wards : [1, 2, 3, 4].map(function (n) { return { n: n }; });
        status = '<p class="loc__status" data-testid="loc-status" data-state="pick">' + I('map-pin', 18, 2.4) + '<span style="' + f + '">' + esc(t('loc_pick')) + '</span></p>';
        chips = '<div class="loc__chips" role="radiogroup">' + wards.map(function (w) {
          return '<button type="button" class="loc__chip" data-act="pickward" data-w="' + w.n + '" data-testid="loc-ward">' + I('map-pin', 16, 2.4) + '<span style="' + f + '">' + esc(t('ward_n', { n: w.n })) + '</span></button>';
        }).join('') + '</div>';
      }
      var cta = loc.state === 'ok'
        ? '<div class="v-footer">' + btn('cont', 'v-btn--xl v-btn--primary', I('arrow-right', 24, 2.6), t('loc_continue'), ' data-testid="loc-continue"') + '</div>'
        : loc.state === 'pick' ? '' : '<div class="v-footer"><button class="v-btn v-btn--xl v-btn--primary" data-act="allow" data-testid="loc-allow"' + (loc.state === 'finding' ? ' disabled' : '') + '><span class="v-btn__ic">' + I('map-pin', 24, 2.6) + '</span><span style="' + f + '">' + esc(t('loc_allow')) + '</span></button></div>';
      return appbar() + trail(0) +
        '<div class="loc" data-testid="location-card"><div class="loc__map" aria-hidden="true"><span class="halo halo--2"></span><span class="halo halo--1"></span><span class="loc__pin">' + I('map-pin', 44, 2.2) + '</span></div>' +
        title('loc_title', { style: 'margin:10px 0 6px', helper: t('loc_body') }) + status + chips +
        '<p class="pnote loc__privacy">' + I('lock', 14, 2.4) + ' <span style="' + f + '">' + esc(t('loc_privacy')) + '</span></p></div>' +
        (loc.state === 'ok' || loc.state === 'pick' ? talkOrb() : '') + '<div style="flex:1"></div>' + cta + homeInd();
    },
    prompt: function () {
      if (loc.state === 'ok') return [G('loc_ok', { area: S.area || areaLabel() })];
      if (loc.state === 'pick') return [G('loc_pick')];
      return null;
    },
    afterPrompt: function () { SCREENS.location.listen(false); },
    listen: function (force) {
      converse(['cont', 'yes'], function (intent, text) {
        if (loc.state === 'pick') { var w = wardFrom(text); if (w) { locPicked(w); return true; } return false; }
        if (intent) { show('lang'); return true; }
        return false;
      }, { force: force, freeText: loc.state === 'pick' });
    },
    act: {
      allow: function () {
        S.consent = true; S.consentMethod = 'tap'; save();
        A.unlock().then(function () { flushOutbox(); });
        loc.state = 'finding'; rerender();
        locate(function (coords) {
          if (cur.name !== 'location') return;
          if (coords) {
            S.coords = coords; S.area = areaLabel(); S.areaSource = 'gps'; save();
            loc.state = 'ok'; rerender();
            track('location', { gps: true });
            speak(SCREENS.location.prompt(), function () { if (cur.name === 'location') setTimeout(function () { if (cur.name === 'location') show('lang'); }, 500); });
          } else {
            loc.state = 'pick'; rerender();
            track('location', { gps: false });
            speak(SCREENS.location.prompt(), SCREENS.location.afterPrompt);
          }
        });
      },
      pickward: function (el) { locPicked(Number(el.getAttribute('data-w'))); },
      cont: function () { show('lang'); },
    },
  };
  function locPicked(w) {
    S.areaWard = w; S.area = areaLabel(w); S.areaSource = 'pick'; save();
    loc.state = 'ok'; rerender();
    speak(SCREENS.location.prompt(), function () { if (cur.name === 'location') show('lang'); });
  }
  function locate(cb) {
    var done = false;
    var finish = function (c) { if (done) return; done = true; cb(c); };
    setTimeout(function () { finish(null); }, 5000);
    try {
      if (!navigator.geolocation) return finish(null);
      navigator.geolocation.getCurrentPosition(function (p) {
        finish({ lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 });
      }, function () { finish(null); }, { enableHighAccuracy: false, timeout: 4500, maximumAge: 600000 });
    } catch (e) { finish(null); }
  }

  /* ---------------- Step 4: villager details, by voice ---------------- */
  var NAME_ASK = { te: 'మీ పేరు చెప్పండి.', hi: 'अपना नाम बोलिए।', en: 'Please say your name.' };
  function detailName() { return personName((S.dName != null ? S.dName : (S.villager && S.villager.name)) || ''); }
  function detailWard() { return S.ward || S.areaWard || (S.villager && S.villager.ward) || ''; }
  function detailPlace() { var w = detailWard(); return (w ? t('ward_n', { n: w }) + ' · ' : '') + villageName(); }
  function extractName(text) {
    var s = firstAlt(text).replace(/\d+/g, ' ');
    s = s.replace(/^(my name is|name is|i am|i'm|this is|it is|its|मेरा नाम|नाम|मैं|నా పేరు|పేరు|నేను)\s*/i, '').replace(/\s*(है|हूँ|हूं|ward|వార్డు|वार्ड|and)\s*$/i, '');
    s = s.replace(/[^\p{L}\p{M}\s.'-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 2 || s.length > 40) return '';
    return s.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
  }
  SCREENS.details = {
    n: 'D',
    render: function () {
      var f = 'font-family:' + fontOf(L());
      var v = S.villager || {};
      var row = function (icon, k, val, tid) { return '<div class="vd-row">' + I(icon, 20, 2.4) + '<div><small style="' + f + '">' + esc(t(k)) + '</small><b style="' + f + '" data-testid="' + tid + '">' + esc(val || '—') + '</b></div></div>'; };
      var wards = gpOf().wards && gpOf().wards.length ? gpOf().wards : [1, 2, 3, 4].map(function (n) { return { n: n }; });
      return appbar() + trail(3) +
        '<div class="vd-card" data-testid="details-card">' + talkOrb(true) +
        '<span class="vd-badge" data-testid="member-badge">' + I('shield-check', 16, 2.6) + '<span style="' + f + '">' + esc(t('member_ok')) + '</span></span>' +
        title('details_title', { style: 'margin:8px 0 4px' }) +
        row('user', 'd_name', detailName(), 'd-name') + row('map-pin', 'd_ward', detailPlace(), 'd-place') +
        (v.voterIdMasked ? row('ticket', 'voter_title', v.voterIdMasked, 'd-proof') : '') + '</div>' +
        '<div style="flex:1"></div>' +
        '<div class="v-footer">' + btn('confirm', 'v-btn--xl v-btn--primary', I('check', 24, 3), t('d_confirm'), ' data-testid="details-confirm"') + '</div>' +
        '<details class="vd-edit" data-testid="details-edit"><summary style="' + f + '">' + I('square-pen', 16, 2.4) + esc(t('d_edit')) + '</summary>' +
        '<label class="vd-lbl" for="d-name" style="' + f + '">' + esc(t('d_name')) + '</label><input class="auth" id="d-name" autocomplete="name" value="' + esc(detailName()) + '">' +
        '<label class="vd-lbl" for="d-ward" style="' + f + '">' + esc(t('d_ward')) + '</label><select class="auth" id="d-ward">' + wards.map(function (w) { return '<option value="' + w.n + '"' + (Number(detailWard()) === w.n ? ' selected' : '') + '>' + esc(t('ward_n', { n: w.n })) + '</option>'; }).join('') + '</select>' +
        '<label class="vd-lbl" for="d-phone" style="' + f + '">' + esc(t('d_phone')) + '</label><input class="auth num" id="d-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel">' +
        btn('dsave', 'v-btn--outline', I('check', 20, 3), t('d_save'), ' data-testid="details-save"') + '</details>' + homeInd();
    },
    prompt: function () { return [G('details_ask', { name: detailName(), place: detailPlace() })]; },
    afterPrompt: function () { SCREENS.details.listen(false); },
    listen: function (force) {
      converse(['yes', 'no'], function (intent, text) {
        if (intent === 'yes') { detailsConfirm(); return true; }
        if (intent === 'no') { speakGuide(NAME_ASK[L()] || NAME_ASK.en, L(), function () { SCREENS.details.listen(true); }); return true; }
        var n = extractName(text), w = wardFrom(text);
        if (!n && !w) return false;
        if (n) S.dName = n;
        if (w) S.ward = w;
        rerender();
        var line = C.guide('details_updated', L(), { name: detailName(), place: detailPlace() });
        if (guideOn()) A.play([{ text: line, lang: L() }], { key: 'details' }).then(function () { if (cur.name === 'details') detailsConfirm(); });
        else detailsConfirm();
        return true;
      }, { force: force });
    },
    act: {
      confirm: function (el) { detailsConfirm(el); },
      dsave: function () {
        var n = (document.getElementById('d-name') || {}).value || '';
        var w = Number((document.getElementById('d-ward') || {}).value || 0);
        var p = (document.getElementById('d-phone') || {}).value || '';
        if (n.trim()) S.dName = n.trim();
        if (w) S.ward = w;
        S.dPhone = p;
        detailsConfirm();
      },
    },
  };
  function detailsConfirm(el) {
    if (el) el.disabled = true;
    stopListening();
    var body = { lang: L(), area: S.area || areaLabel(detailWard()) };
    if (S.dName && S.dName !== (S.villager && S.villager.name)) body.name = S.dName;
    if (S.ward && S.villager && Number(S.ward) !== Number(S.villager.ward)) body.ward = S.ward;
    if (S.dPhone) body.contactPhone = S.dPhone;
    var go = function () {
      S.detailsOk = true; S.dName = null; save();
      var line = C.guide('details_ok', L(), { name: detailName(), n: detailWard() });
      if (guideOn()) A.play([{ text: line, lang: L() }], { key: 'details' }).then(function () { if (cur.name === 'details') show('home'); });
      else show('home');
    };
    api('/api/me', { body: body }).then(function (r) { S.villager = r.villager; if (r.villager.ward) S.ward = r.villager.ward; go(); }).catch(function () { go(); });
  }

  /* ---------------- ticket updates by voice + live SSE announcements ---------------- */
  function reqTitle(r) { return (r.groupTitle && (r.groupTitle[L()] || r.groupTitle.en)) || (r.title && (r.title[L()] || r.title.en)) || ''; }
  function reqStatusWord(r) { var st = statusOf(r).st; return (C.STATUS[st] && (C.STATUS[st][L()] || C.STATUS[st].en)) || ''; }
  function ticketUpdateLine(r) { return C.guide('ticket_update', L(), { title: reqTitle(r), status: reqStatusWord(r), n: r.people || 0 }); }
  function hearTicket(r, prefix) {
    if (!r) return Promise.resolve(false);
    var items = (prefix ? [{ text: prefix, lang: L() }] : []).concat([{ text: ticketUpdateLine(r), lang: L() }]);
    return A.play(items, { key: cur.name });
  }
  var liveES = null, liveT = null;
  function statusSnap() { var o = {}; (myReqs || []).forEach(function (r) { o[r.id] = statusOf(r).st + '|' + (r.updates || []).length; }); return o; }
  function liveStream() {
    if (liveES || !S.authed || !window.EventSource) return;
    try { liveES = new EventSource('/api/me/stream'); } catch (e) { liveES = null; return; }
    liveES.onmessage = function () {
      clearTimeout(liveT);
      liveT = setTimeout(function () {
        if (!myReqs) return refreshMine();
        var before = statusSnap();
        refreshMine().then(function () {
          var changed = (myReqs || []).filter(function (r) { return before[r.id] && before[r.id] !== statusSnap()[r.id]; });
          if (!changed.length) return;
          track('live_update', { n: changed.length });
          if (['home', 'my', 'req', 'needs', 'sent'].indexOf(cur.name) >= 0) rerender();
          if (['listen', 'processing', 'confirm'].indexOf(cur.name) >= 0) return;
          A.sfx('chime').then(function () { if (guideOn() && wantsSpoken()) hearTicket(changed[0], C.guide('live_update', L())); });
        });
      }, 900);
    };
    liveES.onerror = function () { if (liveES && liveES.readyState === 2) { liveES = null; setTimeout(liveStream, 10000); } };
  }

  /* ---------------- share: ask neighbours to vote ---------------- */
  function toast(msg) {
    var el = document.createElement('div');
    el.className = 'v-toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 2600);
  }
  function shareTicket() {
    var url = location.origin + '/app#/needs';
    var text = t('ask_vote_t') + (draft && draft.number ? ' · #' + draft.number : '') + ' — ' + t('ask_vote_b');
    var ok = function () { toast(t('shared_ok')); speakGuide(C.guide('shared_ok', L())); track('share_vote', {}); };
    if (navigator.share) return navigator.share({ title: t('gp'), text: text, url: url }).then(ok, function () { /* cancelled */ });
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text + ' ' + url).then(ok, function () { toast(url); });
    toast(url);
  }
