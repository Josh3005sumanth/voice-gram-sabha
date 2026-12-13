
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
      return '<div class="sahayak-screen">' + back(t('sahayak_name'), h('sahayak')) +
        '<div class="sahayak' + (speaking ? ' is-speaking' : '') + '" data-testid="sahayak-avatar" aria-hidden="true"><div class="face"><i></i><i></i><b></b></div><span class="ring"></span><span class="ring r2"></span></div>' +
        '<p class="captions" data-testid="sahayak-caption" style="font-family:' + fontOf(L()) + '">' + esc(box.step === 'confirm' ? (box.say || '') : (box.say || '')) + '</p>' +
        '<p class="sahayak-listen" data-testid="sahayak-listening"><i></i><span style="font-family:' + fontOf(L()) + '">' + esc(t('listening')) + ' · ' + esc(t('sahayak_stop')) + '</span></p>' +
        (box.step === 'done' ? '' : '<div class="sayrow"><input id="sahayak-say" data-testid="sahayak-say" placeholder="' + esc(t('listening')) + '">' +
          '<button class="v-mic v-mic--sm" data-act="mic" aria-label="' + esc(t('a_speak')) + '">' + I('mic', 28, 2.2) + '</button>' +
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
