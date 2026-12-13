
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
        '<button class="v-mic" data-act="go" aria-label="' + esc(t('a_start')) + '">' + I('volume-2', 64, 2.2) + '</button></div>' +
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
      var sug = suggestLang();
      var sel = S.lang || S.pendingLang || sug;
      var order = [sug].concat(C.LANGS.filter(function (l) { return l !== sug; }));
      var tiles = order.map(function (l) {
        var li = C.LANG_INFO[l], on = l === sel;
        return '<button class="lang' + (on ? ' lang--on' : '') + '" data-act="pick" data-lang="' + l + '" data-testid="lang-' + l + '" aria-pressed="' + on + '">' + (on ? '<span class="check">' + I('check', 18, 3) + '</span>' : '') +
          (l === sug ? '<span class="soon lang__sug">' + I('map-pin', 12, 2.6) + '</span>' : '') +
          '<span class="lang__glyph" style="font-family:' + fontOf(l) + '">' + li.glyph + '</span><span class="lang__spk">' + I('volume-2', 22, 2.2) + '</span>' +
          '<span><span class="lang__name" style="font-family:' + fontOf(l) + '">' + li.name + '</span><div class="lang__en">' + langName(l) + (l === sug ? ' · ' + esc(t('suggested')) : '') + '</div></span></button>';
      }).join('');
      return appbar() + trail(1) + title('lang_q', { style: 'margin:18px 0 10px' }) + talkOrb() + '<div class="lang-grid" style="margin-top:14px">' + tiles + '</div><div style="flex:1"></div>' + homeInd();
    },
    enter: function () { S.pendingLang = S.lang || suggestLang(); },
    prompt: function () {
      var sug = suggestLang();
      return [{ text: C.guide('lang_ask', sug), lang: sug }].concat(C.LANGS.filter(function (l) { return l !== sug; }).map(function (l) { return { text: C.t('lang_q', l), lang: l }; }));
    },
    afterPrompt: function () { SCREENS.lang.listen(false); },
    listen: function (force) {
      converse(['te', 'hi', 'en'], function (intent) { if (intent) { chooseLang(intent); return true; } return false; }, { force: force, lang: S.pendingLang || suggestLang() });
    },
    act: {
      pick: function (el) { chooseLang(el.getAttribute('data-lang')); },
      ok: function () { chooseLang(S.pendingLang || suggestLang()); },
    },
  };
  // Choosing a language switches every label and the voice at once, then moves on (Step 2 -> Step 3).
  function chooseLang(l) {
    if (C.LANGS.indexOf(l) < 0) return;
    stopListening(); A.stop();
    S.lang = l; S.pendingLang = l;
    document.documentElement.lang = l;
    save();
    track('lang_pick', { lang: l });
    A.setLang(l).then(function () {
      if (S.authed) {
        api('/api/me', { body: { lang: l } }).catch(function () { /* keep going */ });
        return show(!S.ward ? 'ward' : S.detailsOk ? 'home' : 'details');
      }
      show('voter');
    });
  }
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
        '<div class="v-prompt" aria-label="' + esc(t('a_consent')) + '"><span class="v-prompt__ic">' + I('volume-2', 20, 2.4) + '</span><span class="bars">' + wave(7, 34, 6, 24) + '</span><time>0:00 / ' + mmss(A.clipDur(prompt)) + '</time></div>' +
        '<div style="height:16px"></div>' + sayhint(share ? 'say_yn' : 'say_yes') +
        '<div class="v-footer">' + btn('no', 'v-btn--xl v-btn--no', I('x', 26, 3), t('no_thanks'), ' style="flex:.8"') + btn('yes', 'v-btn--xl v-btn--ok', I('check', 26, 3), t('yes')) + '</div>' + homeInd();
    },
    prompt: function (p) { return [p.step === 'share' ? 'VP-03a' : 'VP-03']; },
    afterPrompt: function () { consentListen(false); },
    listen: function () { consentListen(true); },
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
        if (k === 'del') return '<button class="key key--fn" data-act="del" aria-label="' + esc(t('a_delete')) + '">' + I('delete', 30, 2.2) + '</button>';
        if (k === 'ok') return '<button class="key key--ok" data-act="ok" aria-label="' + esc(t('a_ok')) + '"' + (d.length === 10 ? '' : ' disabled') + '>' + I('check', 32, 3) + '</button>';
        return '<button class="key num" data-act="key" data-k="' + k + '">' + k + '</button>';
      }).join('');
      return back(t('phone'), h('phone')) + trail(2) +
        '<div class="phone-ico">' + I('phone', 34, 2.2) + '</div>' +
        '<div class="pdigits num" aria-live="polite" aria-label="' + esc(d.join(' ')) + '">' + boxes + '</div>' +
        '<p class="pnote">' + I('lock', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('privacy_note')) + '</span></p>' +
        '<button type="button" class="fill-lakshmi fill-lakshmi--pill" data-act="filllakshmi" data-testid="phone-fill-lakshmi">' + I('zap', 18, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('fill_lakshmi')) + '</span><small class="num">98765 00012</small></button>' +
        '<div style="flex:1"></div>' +
        '<div class="keypad">' + keys + '</div>' + homeInd();
    },
    enter: function () {
      if (!S.typing && S.phone) { S.typing = S.phone; rerender(); }
    },
    prompt: function () { return ['VP-04']; },
    act: {
      // Demo: fill Lakshmi's roll number (Ward 3) and send the code; the OTP screen is pre-filled, so OK is one tap.
      filllakshmi: function () {
        S.typing = '9876500012';
        rerender();
        track('fill_lakshmi', { via: 'phone' });
        setTimeout(function () { if (cur.name === 'phone') SCREENS.phone.act.ok(document.querySelector('.key--ok')); }, 450);
      },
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
        if (k === 'del') return '<button class="key key--fn" data-act="del" aria-label="' + esc(t('a_delete')) + '">' + I('delete', 30, 2.2) + '</button>';
        if (k === 'ok') return '<button class="key key--ok" data-act="ok" data-testid="otp-ok" aria-label="' + esc(t('a_ok')) + '"' + (d.length === 6 ? '' : ' disabled') + '>' + I('check', 32, 3) + '</button>';
        return '<button class="key num" data-act="key" data-k="' + k + '">' + k + '</button>';
      }).join('');
      var demo = S.demoOtp ? '<p class="pnote" data-testid="demo-otp" data-code="' + esc(S.demoOtp) + '">' + I('info', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('otp_note', { code: S.demoOtp })) + '</span></p>' : '<p class="pnote">' + I('phone', 14, 2.4) + ' <span style="font-family:' + fontOf(L()) + '">' + esc(t('otp_sms')) + '</span></p>';
      var left = Math.max(0, 20 - Math.floor((Date.now() - (S.otpSentAt || Date.now())) / 1000));
      var resend = left
        ? '<p class="pnote" data-testid="otp-wait">' + esc(t('resend_in', { n: left })) + '</p>'
        : '<div class="v-footer" style="padding-top:0"><button class="v-btn v-btn--outline" data-act="resend" data-testid="otp-resend" type="button"><span style="font-family:' + fontOf(L()) + '">' + esc(t('resend')) + '</span></button></div>';
      return back(t('otp_title'), h('otp_title')) + trail(2) +
        '<div class="phone-ico">' + I('shield-check', 34, 2.2) + '</div>' +
        '<div class="pdigits num" aria-label="' + esc(t('otp_title')) + '">' + boxes + '</div>' + demo + resend +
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
          if (S.ward) return postConsents().then(function () { show(S.detailsOk ? 'home' : 'details'); });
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
        finishProfile().then(function () { show(S.detailsOk ? 'home' : 'details'); }).catch(function (e) { el.disabled = false; failed(e); });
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
        '<input class="auth" id="v-name" data-testid="verify-name" placeholder="' + esc(t('ph_name')) + '" value="' + esc(v.name || '') + '">' +
        '<input class="auth" id="v-house" data-testid="verify-house" placeholder="' + esc(t('ph_house')) + '">' +
        '<input class="auth" id="v-voter" data-testid="verify-voter" placeholder="' + esc(t('ph_voter')) + '">' +
        '<input class="auth" id="v-aadhaar" data-testid="verify-aadhaar" inputmode="numeric" maxlength="4" placeholder="' + esc(t('ph_aadhaar')) + '">' +
        '<p class="pnote">' + esc(t('verify_last4')) + '</p>' +
        btn('send', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('verify_send'), ' data-testid="verify-send"');
      return back(t('verify_head'), '') +
        '<div class="v-card verify-card" data-testid="verify-card" data-state="' + esc(state) + '"><b style="font-family:' + fontOf(L()) + '">' + esc(t(key)) + '</b><p>' + esc(h(key)) + '</p>' +
        (v.verifyReason ? '<p>' + esc(v.verifyReason) + '</p>' : '') +
        '<p class="pnote">' + esc(t('ward_n', { n: S.ward || '–' })) + ' · ' + esc(v.phone || '') + '</p></div>' + form +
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
