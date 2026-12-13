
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
      var hint = '<div class="vc__hint">' +
        '<svg class="vc__hint-art" width="64" height="48" viewBox="0 0 64 48" aria-hidden="true"><rect x="6" y="30" width="52" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="18" cy="37" r="3" fill="currentColor"/><path d="M26 35h20M26 40h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
        '<rect x="20" y="2" width="24" height="20" rx="4" fill="none" stroke="var(--terracotta-600)" stroke-width="2.6"/><path d="M32 23v4" stroke="var(--terracotta-600)" stroke-width="2.2" stroke-dasharray="2 2"/></svg>' +
        '<span style="font-family:' + fontOf(lang) + '">' + esc(t('voter_tip')) + '</span></div>';
      return back(t('voter_title'), h('voter_title')) + trail(2) +
        '<div class="vc" data-testid="voter-card">' +
        '<div class="vc__frame" data-state="' + esc(vc.state) + '">' +
        '<video class="vc__video" playsinline muted autoplay aria-label="Camera"></video>' + sampleCard() +
        '<span class="vc__c vc__c--tl"></span><span class="vc__c vc__c--tr"></span><span class="vc__c vc__c--bl"></span><span class="vc__c vc__c--br"></span><span class="vc__scan"></span></div>' +
        '<p class="vc__pill" data-testid="voter-status" role="status" aria-live="polite" data-state="' + esc(vc.state) + '">' + SVG_CARD + '<span style="font-family:' + fontOf(lang) + '">' + esc(t(vc.noCam ? 'voter_nocam' : 'voter_place')) + '</span></p>' +
        hint + '</div>' +
        '<div class="v-footer vc__actions">' +
        '<button class="v-btn v-btn--xl v-btn--primary" data-act="scan" data-testid="voter-scan"><span class="v-btn__ic">' + SVG_CAMERA + '</span><span style="font-family:' + fontOf(lang) + '">' + esc(t('voter_scan')) + '</span></button>' +
        btn('demo', 'v-btn--outline vc__demo', SVG_CARD, t('voter_demo'), ' data-testid="voter-demo" type="button"') +
        '<label class="vc__photo v-btn v-btn--outline"><input type="file" accept="image/*" capture="environment" data-testid="voter-photo" hidden><span class="v-btn__ic">' + SVG_CAMERA + '</span><span style="font-family:' + fontOf(lang) + '">' + esc(t('voter_photo')) + '</span></label>' +
        '<details class="vc__manual"><summary style="font-family:' + fontOf(lang) + '">' + I('keyboard', 18, 2.2) + ' ' + esc(t('voter_type')) + '</summary>' +
        '<div class="vc__manual-row"><input class="auth num" id="vc-epic" data-testid="voter-epic" autocapitalize="characters" maxlength="12" placeholder="ABC1234567" aria-label="Voter ID number">' +
        '<button class="v-btn v-btn--ok" type="button" data-act="epic" data-testid="voter-epic-ok">' + I('check', 22, 3) + '</button></div></details>' +
        '<button class="vc__link" type="button" data-act="usephone" data-testid="voter-use-phone">' + I('phone', 16, 2.4) + '<span style="font-family:' + fontOf(lang) + '">' + esc(t('voter_phone')) + '</span></button>' +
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
