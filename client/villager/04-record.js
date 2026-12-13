
  /* ---------------- screens: home, listening, processing, confirm, sent ---------------- */

  SCREENS.home = {
    n: '03', warm: true,
    render: function () {
      var unheard = (S.inbox || []).filter(function (u) { return u.new; }).length;
      if (!unheard) unheard = (myReqs || []).reduce(function (n, r) { return n + (r.updates || []).filter(function (u) { return u.new; }).length; }, 0);
      var ver = (S.villager && S.villager.verification) || 'none';
      var chip = ver === 'verified' ? t('member_ok') : ver === 'pending' ? t('verify_wait') : ver === 'rejected' ? t('verify_no') : t('verify_title');
      var lang = L(), f = 'font-family:' + fontOf(lang);
      var kicker = { te: 'త్వరిత అంశాలు', hi: 'जल्दी के विषय', en: 'Quick voice topics' }[lang] || 'Quick voice topics';
      var topics = [['water', 'droplet'], ['roads', 'construction'], ['sanitation', 'drain'], ['power', 'zap']].map(function (pair) {
        var topic = C.TOPICS[pair[0]];
        return '<button type="button" class="pulse__chip" data-act="topic" data-topic="' + pair[0] + '">' + I(pair[1], 16, 2.2) + '<span style="' + f + '">' + esc(topic[lang] || topic.en) + '</span></button>';
      }).join('');
      var nNeeds = needs ? needs.length : 0;
      return appbar() +
        '<div class="home-stack">' +
        '<div class="home-hello"><div class="hello">' + I('sun', 20, 2.2) + '<span style="' + f + '">' + esc(t('hello') + ((S.villager && S.villager.name) ? ', ' + personName(S.villager.name) : '')) + '</span></div>' + langChips() + '</div>' +
        '<button class="trust-pill" data-act="verify" data-testid="verify-state" data-state="' + esc(ver) + '">' + I(ver === 'verified' ? 'shield-check' : 'shield', 16, 2.2) + '<span style="' + f + '">' + esc(chip) + (S.ward ? ' · ' + esc(t('ward_n', { n: S.ward })) : '') + '</span></button>' +
        (unheard ? '<button class="trust-pill" data-act="inbox" data-testid="inbox-badge">' + I('bell', 16, 2.2) + '<span style="' + f + '">' + esc(t('inbox')) + ' · ' + unheard + '</span></button>' : '') +
        title('hub_q', { size: 26, style: 'margin:6px 0 0' }) +
        '</div>' +
        '<div class="hub" data-testid="hub">' +
        '<button type="button" class="hub-card hub-card--listen" data-act="needs" data-testid="hub-listen"><span class="hub-card__ic">' + I('volume-2', 30, 2.2) + '</span>' +
        '<span class="hub-card__t"><b style="' + f + '">' + esc(t('hub_listen')) + '</b><small style="' + f + '">' + esc(t('hub_listen_s', { n: nNeeds })) + '</small></span>' + I('chevron-right', 22, 2.4) + '</button>' +
        '<button type="button" class="hub-card hub-card--create" data-act="create" data-testid="hub-create"><span class="hub-card__ic hub-card__ic--mic">' + I('mic', 34, 2.2) + '</span>' +
        '<span class="hub-card__t"><b style="' + f + '">' + esc(t('hub_create')) + '</b><small style="' + f + '">' + esc(t('hub_create_s')) + '</small></span>' + I('chevron-right', 22, 2.4) + '</button>' +
        '</div>' + talkOrb() +
        '<section class="pulse" data-testid="voice-topics"><p class="pulse__k" style="' + f + '">' + esc(kicker) + '</p><div class="pulse__row">' + topics + '</div></section>' +
        '<button class="sahayak-pill" data-act="sahayak" data-testid="sahayak" type="button">' + I('message-circle', 18, 2.2) + '<span style="' + f + '">' + esc(t('sahayak')) + '</span></button>' +
        '<div class="v-tabpad"></div>' + tabbar('home') + homeInd();
    },
    enter: function () {
      refreshMine().then(function () { if (cur.name === 'home') rerender(); });
      var iv = setInterval(function () {
        refreshMine().then(function (changed) { if (changed && cur.name === 'home') { rerender(); A.sfx('chime'); } });
      }, 5000);
      return function () { clearInterval(iv); };
    },
    prompt: function () { return [G('hub_ask')]; },
    afterPrompt: function () { SCREENS.home.listen(false); },
    listen: function (force) {
      converse(['listen', 'create', 'updates'], function (intent) {
        if (intent === 'listen') { show('needs'); return true; }
        if (intent === 'create') { startRecording(); return true; }
        if (intent === 'updates') { show('my'); return true; }
        return false;
      }, { force: force });
    },
    act: {
      setlang: function (el) { switchLang(el.getAttribute('data-lang')); },
      mic: function () { startRecording(); },
      create: function () { startRecording(); },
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
    return '<div class="v-langchips" role="radiogroup" aria-label="' + esc(t('a_language')) + '" data-testid="lang-chips">' + C.LANGS.map(function (l) {
      var on = L() === l;
      return '<button type="button" class="v-langchip' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="setlang" data-lang="' + l + '" aria-label="' + esc(langName(l)) + '" style="font-family:' + fontOf(l) + '">' + short[l] + '</button>';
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
        '<button class="v-mic v-mic--listening" data-act="stop" aria-label="' + esc(t('a_stop')) + '"><span class="stop-sq"></span></button></div></div>' +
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
      '<dl>' + row(t('td_heard'), u.transcript || d.transcript) + row(t('td_lang'), lang) + row(t('td_cat'), cat) + row(t('td_place'), loc) +
      row(t('td_urgency'), pri.formula) + row(t('td_engine'), eng) + '</dl></details></section>';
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
        card += '<hr><div class="mine"><button class="v-play v-play--sm" data-act="mine" aria-label="' + esc(t('a_mine')) + '">' + I('play', 22, 2.6) + '</button><span class="lbl" style="font-family:' + fontOf(L()) + '">' + esc(t('my_voice')) +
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
  function confirmListen(force) { var a = SCREENS.confirm.act; listenYesNo(function () { a.yes(); }, function () { a.again(); }, { force: force, keys: ['yes', 'again', 'no'], on: { again: function () { a.again(); } } }); }
  SCREENS.confirm.listen = function () { confirmListen(true); };

  SCREENS.sent = {
    n: '07',
    render: function () {
      var f = 'font-family:' + fontOf(L());
      var askVote = '<section class="vote-call" data-testid="ask-vote"><div class="vote-call__h"><span class="vote-call__ic">' + I('users-round', 24, 2.4) + '</span><div><b style="' + f + '">' + esc(t('ask_vote_t')) + '</b><p style="' + f + '">' + esc(t('ask_vote_b')) + '</p></div></div>' +
        '<button type="button" class="v-btn v-btn--xl v-btn--primary vote-call__btn" data-act="share" data-testid="share-vote"><span class="v-btn__ic">' + I('send', 22, 2.4) + '</span><span style="' + f + '">' + esc(t('share_btn')) + '</span></button></section>' +
        '<button type="button" class="hear-upd" data-act="hearupd" data-testid="hear-ticket">' + I('volume-2', 22, 2.4) + '<span style="' + f + '">' + esc(t('hear_ticket')) + '</span></button>' + talkOrb();
      var footer = '<div class="v-footer v-footer--stack">' + btn('needs', 'v-btn--xl v-btn--outline', I('volume-2', 22, 2.4), t('hub_listen'), ' data-testid="sent-listen"') + btn('my', 'v-btn--xl v-btn--outline', I('bell', 22, 2.4), t('view_updates'), ' data-testid="see-mine"') + '</div>';
      if (draft && draft.supported) {
        return appbar() + '<div class="done"><span class="h1"></span><span class="h2"></span><span class="c">' + I('check', 52, 3) + '</span></div>' +
          title('joined', { size: 32, style: 'margin:12px 0 16px' }) +
          '<div class="v-card understood" data-testid="supported"><p class="understood__say">' + esc(draft.say || t('joined')) + '</p><p class="dup__meta">' + esc(t('people_on', { n: draft.people || 0 })) + '</p></div>' +
          askVote + footer + homeInd();
      }
      var others = draft && draft.others ? draft.others : 0;
      var lbl = function (k) { return '<b style="' + f + '">' + esc(t(k, { k: others })) + '</b><small>' + esc(h(k, { k: others })) + '</small>'; };
      var faces = ['#C56A40', '#1E7B4A', '#1F5FA8'].slice(0, Math.min(3, Math.max(1, others))).map(function (c) { return '<span style="background:' + c + '">' + I('user', 20, 2.4) + '</span>'; }).join('');
      var crowd = others > 0
        ? '<div class="faces">' + faces + '<span style="background:var(--ink-900);font:700 13px/1 var(--font-num)">+' + others + '</span></div><div>' + lbl('others') + '</div>'
        : '<div class="faces"><span style="background:#C56A40">' + I('user', 20, 2.4) + '</span></div><div>' + lbl('first') + '</div>';
      return appbar() + '<div class="done done--sm"><span class="h1"></span><span class="h2"></span><span class="c">' + I('check', 44, 3) + '</span></div>' +
        title('sent', { size: 30, style: 'margin:8px 0 14px' }) +
        '<div class="v-card v-card--raised ticket"><div class="ticket__top"><div class="ticket__lbl" style="flex:1"><b style="' + f + '">' + esc(t('your_no')) + '</b><span>' + esc(h('your_no')) + '</span></div>' +
        '<div class="ticket__no num" data-testid="req-number">' + esc(draft && draft.number) + '</div><button class="v-play v-play--solid" data-act="num" aria-label="' + esc(t('a_num')) + '">' + I('volume-2', 24, 2.4) + '</button></div>' +
        '<div class="ticket__cut"></div><div class="crowd">' + crowd + '</div></div>' +
        askVote + footer + homeInd();
    },
    enter: function () { myReqs = myReqs || null; },
    prompt: function () {
      if (draft && draft.supported) return [{ text: draft.say || t('joined'), lang: L() }, G('sent_vote'), G('sent_more')];
      var first = draft && draft.sent ? draft.sent : (draft && draft.number ? [G('ticket_no', { n: draft.number })] : ['GEN-02']);
      return first.concat([G('sent_vote'), G('sent_more')]);
    },
    afterPrompt: function () { SCREENS.sent.listen(false); },
    listen: function (force) {
      converse(['share', 'listen', 'updates', 'create'], function (intent) {
        if (intent === 'share') { shareTicket(); return true; }
        if (intent === 'listen') { show('needs'); return true; }
        if (intent === 'updates') { show('my'); return true; }
        if (intent === 'create') { startRecording(); return true; }
        return false;
      }, { force: force });
    },
    act: {
      num: function () { if (draft) A.play(C.clips.number(draft.number)); },
      home: function () { show('home'); }, my: function () { show('my'); }, needs: function () { show('needs'); },
      share: function () { shareTicket(); },
      hearupd: function () {
        refreshMine().then(function () {
          var r = (myReqs || []).filter(function (x) { return draft && x.number === draft.number; })[0] || (myReqs || [])[0];
          hearTicket(r);
        });
      },
    },
  };
