/* Lakshmi's story: reset the sample, then run the live loop against the API. */
(function () {
  'use strict';
  var stepsEl = document.getElementById('steps');
  var log = [];

  var STEPS = [
    ['Reset', 'Put Kondapur back to the sample: Lakshmi’s handpump request is number 12, Ward 3, ranked first.'],
    ['The ranking', 'The console’s top need, and why it is number one. The same numbers come back after every reset.'],
    ['A neighbour speaks', 'A new person in Ward 3 says the handpump is broken, in Telugu. No API key is required.'],
    ['She gets a number', 'The read-back is confirmed. She hears a request number and how many others raised it.'],
    ['On the agenda', 'The sarpanch adds the handpump group. Villagers can vote.'],
    ['The Gram Sabha decides', 'Approved, with work dated for Monday. A spoken update is posted in Telugu, Hindi and English.'],
    ['She hears it', 'The same person’s timeline now has the panchayat’s words.'],
  ];

  function paint() {
    stepsEl.innerHTML = STEPS.map(function (s, i) {
      var done = log[i] ? '<div class="out">' + log[i] + '</div>' : '';
      return '<div class="step" id="s' + i + '"><b>' + (i + 1) + '. ' + s[0] + '</b><p>' + s[1] + '</p>' + done + '</div>';
    }).join('');
  }
  function say(i, html) { log[i] = html; paint(); var el = document.getElementById('s' + i); if (el) el.scrollIntoView({ block: 'nearest' }); }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    return fetch(path, { credentials: 'include', method: opts.method || (opts.body ? 'POST' : 'GET'), headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.code) || ('HTTP ' + r.status)); return j; }); });
  }

  function monday() {
    var d = new Date();
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
    return d.toISOString().slice(0, 10);
  }

  async function run() {
    log = []; token = null; session = null; paint();
    await api('/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    var reset = await api('/api/demo/reset', { body: {} });
    say(0, reset.requests + ' requests · ' + reset.groups + ' groups · ' + reset.villagers + ' villagers. Sample, not a real village.');
    await api('/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    var groups = await api('/api/admin/groups?status=open');
    var top = groups.groups[0];
    say(1, '#' + top.rank + ' ' + top.title.en + ' · score ' + top.why.score + '. ' + top.why.text);

    var phone = '90000' + String(Date.now()).slice(-5);
    await api('/api/admin/residents', { body: { name: 'Neighbour', phone: phone, ward: 3, houseNo: '3-20' } });
    var otp = await api('/api/auth/otp', { body: { phone: phone } });
    await api('/api/auth/otp/verify', { body: { phone: phone, otp: otp.otp, lang: 'te', ward: 3 } });
    await api('/api/consents', { body: { purpose: 'intake', granted: true, method: 'voice', lang: 'te' } });
    await api('/api/consents', { body: { purpose: 'voice_share', granted: true, method: 'voice', lang: 'te' } });
    var draft = await api('/api/requests', { body: { transcript: 'మా ఇంటి దగ్గర చేతి పంపు రెండు నెలల నుంచి పని చేస్తలేదు', lang: 'te', idempotencyKey: 'demo-' + phone } });
    say(2, 'Heard as “' + (draft.need && draft.need.en) + '”, Ward ' + draft.ward + '. Confidence ' + Math.round(draft.confidence * 100) + '%.');

    var sent = await api('/api/requests/' + draft.id + '/confirm', { body: {} });
    say(3, 'Request number ' + sent.number + '. ' + (sent.others || 0) + ' others had already raised this.');

    await api('/api/admin/agenda', { body: { groupId: sent.groupId } });
    var again = await api('/api/admin/groups?status=open');
    var row = again.groups.find(function (g) { return g.id === sent.groupId; });
    say(4, (row ? row.title.en : 'The group') + ' is on the agenda' + (row ? ', still rank #' + row.rank + ' at ' + row.why.score : '') + '.');

    var decision = await api('/api/admin/agenda/' + sent.groupId + '/decision', { body: { decision: 'approve', note: 'Approved, work starts Monday', workDate: monday() } });
    say(5, 'Decision: approved. Spoken update queued for ' + decision.update.audience + ' people. Telugu: ' + decision.update.text.te);

    var mine = await api('/api/me/requests');
    var req = mine.requests.find(function (r) { return r.id === sent.id; });
    var upd = req && req.updates && req.updates[0];
    say(6, upd ? ('Timeline: ' + upd.text + (upd.note ? ' Note: ' + upd.note : '')) : 'Update is on the timeline.');
  }

  document.getElementById('play').addEventListener('click', function () {
    document.getElementById('play').disabled = true;
    run().catch(function (e) { say(log.length, 'Stopped: ' + e.message); }).then(function () { document.getElementById('play').disabled = false; });
  });
  document.getElementById('reset').addEventListener('click', function () {
    api('/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } }).then(function () {
      return api('/api/demo/reset', { body: {} });
    }).then(function (r) {
      log = [];
      say(0, 'Reset. ' + r.requests + ' requests, ' + r.groups + ' groups. Run the story again for the same ranking.');
    }).catch(function (e) { say(0, e.message || 'Reset needs the sarpanch.'); });
  });
  paint();
})();
