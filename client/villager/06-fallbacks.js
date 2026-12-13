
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
      // v2.23: first open asks for location (the tap also unlocks audio); returning villagers tap once to start.
      show(S.area ? 'start' : 'location', {}, { noHash: true });
      if (A.warm) A.warm();
    });
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* ignore */ });
    }
  }
  // Test hooks for the end-to-end suite (read-only views of state).
  window.__vgs = { state: function () { return S; }, audio: A, screen: function () { return cur.name; }, flush: flushOutbox, draft: function () { return draft; }, go: show, showDraft: function (d) { draft = d; show('confirm', {}, { noHash: true }); }, showSent: function (d) { draft = d; myReqs = null; show('sent', {}, { noHash: true }); }, talk: function (st, heard) { talkState(st, heard); } };
  boot();
})();
