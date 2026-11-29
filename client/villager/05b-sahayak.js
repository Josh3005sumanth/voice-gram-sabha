
  /* ---------------- Sahayak: spoken back-and-forth ---------------- */
  SCREENS.sahayak = {
    n: 'S',
    render: function () {
      var box = S.sahayak || { say: t('sahayak'), step: 'problem' };
      var speaking = A.state().speaking;
      var dup = box.duplicate;
      var actions = '';
      if (box.step === 'done' && box.ticket) {
        actions = '<p class="pnote" data-testid="sahayak-number">Request ' + esc(box.ticket.number) + '</p>' + btn('home', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('ok'));
      } else if (dup && box.step === 'confirm') {
        actions = '<div class="v-card"><b style="font-family:' + fontOf(L()) + '">' + esc((dup.title && (dup.title[L()] || dup.title.en)) || '') + '</b><p>' + esc(t('ward_n', { n: dup.ward })) + ' · ' + esc(t('people', { n: dup.people })) + '</p></div>' +
          btn('join', 'v-btn--xl v-btn--yes', I('users-round', 22, 2.2), t('sahayak_join'), ' data-testid="sahayak-join"') +
          btn('file', 'v-btn--xl v-btn--outline', I('plus', 22, 2.2), t('sahayak_new'), ' data-testid="sahayak-new"');
      } else if (box.step === 'confirm') {
        actions = btn('file', 'v-btn--xl v-btn--yes', I('check', 24, 3), t('yes'), ' data-testid="sahayak-file"');
      }
      return '<div class="sahayak-screen">' + back('Sahayak', h('sahayak')) +
        '<div class="sahayak' + (speaking ? ' is-speaking' : '') + '" data-testid="sahayak-avatar" aria-hidden="true"><div class="face"><i></i><i></i><b></b></div><span class="ring"></span><span class="ring r2"></span></div>' +
        '<p class="captions" data-testid="sahayak-caption" style="font-family:' + fontOf(L()) + '">' + esc(box.say || '') + '</p>' +
        (box.step === 'done' ? '' : '<div class="sayrow"><input id="sahayak-say" data-testid="sahayak-say" placeholder="' + esc(t('listening')) + '">' +
          '<button class="v-mic v-mic--sm" data-act="mic" aria-label="Speak">' + I('mic', 28, 2.2) + '</button>' +
          '<button class="v-btn v-btn--yes" data-act="send" data-testid="sahayak-send">' + esc(t('ok')) + '</button></div>') +
        actions + '</div>' + homeInd();
    },
    enter: function () {
      S.sahayak = S.sahayak || { step: 'problem', slots: {}, say: '' };
      var off = A.on(function () { if (cur.name === 'sahayak') { var el = document.querySelector('.sahayak'); if (el) el.classList.toggle('is-speaking', A.state().speaking); } });
      if (!S.sahayak.say) ask('');
      else speakLine(S.sahayak);
      return function () { off(); };
    },
    prompt: function () { return ['VP-06']; },
    act: {
      send: function () { var el = document.getElementById('sahayak-say'); ask(el ? el.value : ''); if (el) el.value = ''; },
      file: function () { ask('', 'file'); },
      join: function () { ask('', 'join'); },
      home: function () { show('home'); },
      mic: function () { listenLine(); },
    },
  };

  function speakLine(box) {
    var items = (box.clips || ['VP-06']).slice();
    if (box.say) items.push({ text: box.say, lang: L() });
    speak(items);
  }
  function ask(text, action) {
    var body = { transcript: text || '', step: (S.sahayak && S.sahayak.step) || 'problem', slots: (S.sahayak && S.sahayak.slots) || {}, lang: L() };
    if (action) body.action = action;
    if (action === 'join' && S.sahayak && S.sahayak.duplicate) body.groupId = S.sahayak.duplicate.groupId;
    if (action === 'file' && S.sahayak) body.slots = S.sahayak.slots;
    return api('/api/sahayak', { body: body, timeout: 25000 }).then(function (r) {
      S.sahayak = { step: r.step, slots: r.slots || body.slots, say: r.say, clips: r.clips, duplicate: r.duplicate || null, ticket: r.ticket || null, joined: r.joined };
      if (cur.name === 'sahayak') rerender();
      speakLine(S.sahayak);
      if (r.ticket) { myReqs = null; }
    }).catch(failed);
  }
  function listenLine() {
    if (!R.support().media) { var el = document.getElementById('sahayak-say'); if (el) el.focus(); return; }
    R.start().then(function () {
      document.body.classList.add('is-recording');
      setTimeout(function () {
        R.stop().then(function (rec) {
          document.body.classList.remove('is-recording');
          var typed = (document.getElementById('sahayak-say') || {}).value || '';
          ask(rec.transcript || typed);
        }).catch(function () { document.body.classList.remove('is-recording'); });
      }, 2500);
    }).catch(function () { var el = document.getElementById('sahayak-say'); if (el) el.focus(); });
  }
