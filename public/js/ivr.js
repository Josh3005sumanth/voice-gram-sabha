/* Missed-call simulator. Keypad only: 1 Telugu/yes/send, 2 Hindi/retry/no, 3 English/vote, 9 replay. */
(function () {
  'use strict';
  var A = window.VGSAudio;
  var R = window.VGSRecorder;
  var cap = document.getElementById('cap');
  var status = document.getElementById('status');
  var keys = document.getElementById('keys');
  var callSid = null;
  var state = null;
  var recording = null;

  var LABELS = {
    1: 'తెలుగు / yes', 2: 'हिंदी / no', 3: 'English',
    4: '', 5: '', 6: '', 7: '', 8: '', 9: 'again', 0: '',
  };
  keys.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(function (n) {
    return '<button type="button" data-k="' + n + '" aria-label="Key ' + n + '">' + n + (LABELS[n] ? '<small>' + LABELS[n] + '</small>' : '') + '</button>';
  }).join('');

  function setCap(t) { cap.textContent = t || ''; }
  function setStatus(t) { status.textContent = t || ''; }

  function playList(list) {
    var seq = (list || []).map(function (p) {
      return { url: '/audio/' + (p.lang || 'te') + '/' + p.id + '.mp3', text: p.id };
    });
    if (!seq.length) return Promise.resolve(true);
    return A.setLang((list[0] && list[0].lang) || 'te').then(function () { return A.play(seq); });
  }

  function apply(res) {
    state = res;
    callSid = res.callSid || callSid;
    var note = res.simulated ? 'No speech was captured, so a sample handpump sentence was used. Say it yourself next time, or just press a key.' : '';
    if (res.request && res.request.number) note = 'Request number ' + res.request.number + (res.request.others ? '. ' + res.request.others + ' others raised this.' : '.');
    if (res.vote) note = 'Vote recorded: ' + res.vote.value + '. ' + res.vote.yes + ' yes, ' + res.vote.no + ' no.';
    setStatus(note);
    var captions = {
      lang: 'Press 1 for Telugu, 2 for Hindi, 3 for English. 9 repeats.',
      record: 'After the beep, tell us your need. Press any key when you are done.',
      confirm: 'Press 1 if this is right. Press 2 to say it again. 9 repeats.',
      after: 'Press 3 to hear the top need and vote. 9 repeats your number.',
      vote: 'Press 1 for yes, 2 for no. 9 repeats the question.',
      bye: 'Thank you. You can close the call.',
    };
    setCap(captions[res.step] || 'Listen…');
    return playList(res.play).then(function () {
      if (res.record) return startRec();
    });
  }

  function startRec() {
    if (!R.support().media) { setStatus('No microphone here. Press any key and a sample sentence is sent.'); return; }
    return R.start({ lang: 'te-IN', webSpeech: R.hasWebSpeech, maxMs: 20000, silenceMs: 2500, noSpeechMs: 12000, onTick: function (ms) { setStatus('Recording ' + Math.round(ms / 1000) + 's… press a key when done'); } })
      .then(function (s) { recording = s; });
  }

  function post(digits, extra) {
    extra = extra || {};
    return fetch('/api/ivr/webhook/flow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ callSid: callSid, digits: String(digits) }, extra)) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.code) || 'IVR'); return j; }); })
      .then(apply);
  }

  function onKey(n) {
    A.unlock().then(function () {
      if (!callSid) {
        return fetch('/api/ivr/webhook/missed-call', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ CallFrom: '9811100123', CallType: 'incomplete' }) })
          .then(function (r) { return r.json(); }).then(apply).then(function () { if (state && state.step === 'lang') return post(n); });
      }
      if (state && state.step === 'record' && recording) {
        var rec = recording; recording = null;
        setStatus('Sending…');
        return rec.stop().then(function (res) {
          return R.blobToDataUrl(res.blob).then(function (dataUrl) {
            return post(n, { audio: dataUrl, transcript: res.transcript || '', durationS: Math.round(res.durationMs / 100) / 10 });
          });
        });
      }
      return post(n);
    }).catch(function (e) { setStatus(e.message || 'The line dropped. Tap a key to call again.'); callSid = null; });
  }

  keys.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    onKey(b.getAttribute('data-k'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key >= '0' && e.key <= '9') onKey(e.key);
  });
})();
