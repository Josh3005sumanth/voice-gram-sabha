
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
