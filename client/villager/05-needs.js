
  /* ---------------- screens: village needs + vote, my requests ---------------- */

  function needCard(g) {
    var on = active === g.id && !g.myVote;
    var meta = '<div class="need__meta"><span>' + I('map-pin', 15, 2.4) + esc(t('ward_n', { n: g.ward })) + '</span><span>' + I('users-round', 15, 2.4) + esc(t('people', { n: g.why.D })) + '</span></div>';
    var top = '<div class="need__top">' + ico(g.tone || 'brand', g.icon, 32, 2) + '<div class="need__t"><b style="font-family:' + fontOf(L()) + '">' + esc(g.title[L()] || g.title.en) + '</b>' + meta + '</div>' +
      (on ? '' : '<button class="v-play v-play--sm" data-act="hear" data-id="' + g.id + '" aria-label="' + esc(t('a_hear_need')) + '">' + I('play', 20, 2.6) + '</button>') + '</div>';
    var body;
    if (g.myVote) {
      body = '<div class="res"><div class="res__bar"><i style="width:' + g.votes.yesPct + '%"></i></div><div class="res__row"><span class="mine"><i>' + I('check', 14, 3.2) + '</i><span style="font-family:' + fontOf(L()) + '">' +
        esc(t(g.myVote === 'yes' ? 'my_vote_yes' : 'my_vote_no')) + '</span></span><span class="pct" style="font-family:' + fontOf(L()) + '">' + esc(t('pct_votes', { p: g.votes.yesPct, n: g.votes.total })) + '</span></div></div>';
    } else if (g.canVote === false) {
      var msg = g.block === 'ward' ? t('other_ward', { n: g.ward, mine: S.ward }) : t('cannot_vote');
      body = '<p class="pnote" data-testid="vote-block" data-block="' + esc(g.block || 'unverified') + '" style="margin:12px 0 0">' + esc(msg) + '</p>';
    } else {
      var q = on ? '<div class="q"><button class="v-play v-play--solid v-play--sm" data-act="hear" data-id="' + g.id + '" aria-label="' + esc(t('a_hear_q')) + '">' + I(A.state().speaking ? 'pause' : 'play', 20, 2.6) + '</button>' +
        '<div style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc(t('q_first')) + '</b><small>' + esc(h('q_first')) + '</small></div>' +
        '<span class="eq"><i style="height:10px"></i><i style="height:20px"></i><i style="height:14px"></i><i style="height:22px"></i><i style="height:8px"></i></span></div>' : '';
      body = q + '<div class="votes"' + (on ? '' : ' style="margin-top:14px"') + '>' + btn('vote', 'v-btn--no', I('x', 22, 3), t('no'), ' data-id="' + g.id + '" data-v="no"') +
        btn('vote', 'v-btn--ok', I('check', 22, 3), t('yes'), ' data-id="' + g.id + '" data-v="yes"') + '</div>';
    }
    return '<div class="v-card need' + (on ? ' need--on' : '') + '" data-gid="' + g.id + '">' + top + body + '</div>';
  }

  SCREENS.needs = {
    n: '08',
    render: function () {
      var cards;
      if (!needs) cards = '<div class="v-card need skel"></div><div class="v-card need skel"></div>';
      else if (!needs.length) cards = '<div class="v-card" style="text-align:center;padding:28px"><b style="font:700 20px/1.3 ' + fontOf(L()) + '">' + esc(t('no_needs')) + '</b></div>';
      else cards = needs.map(needCard).join('');
      return back(t('village_h'), h('village_h')) + '<div class="list">' + cards + '</div>' +
        '<div class="dock"><button class="v-mic" data-act="dock" aria-label="' + esc(t('a_dock')) + '">' + I('mic', 32, 2.4) + '</button><div><b style="font-family:' + fontOf(L()) + '">' + esc(t('dock')) + '</b><small>' + esc(h('dock')) + '</small></div><button type="button" class="v-btn v-btn--outline dock__skip" data-act="skip" data-testid="need-skip"><span style="font-family:' + fontOf(L()) + '">' + esc(t('skip')) + '</span></button></div>' + tabbar('needs') + homeInd();
    },
    enter: function () {
      active = null;
      api('/api/votes/open').then(function (r) {
        needs = r.needs;
        var first = needs.filter(function (x) { return !x.myVote; })[0];
        if (first && !active) active = first.id;
        if (cur.name === 'needs') rerender();
        if (SCREENS.needs._introDone) readNextNeed();
      }).catch(failedSoft);
      SCREENS.needs._introDone = false;
    },
    prompt: function () { return ['VP-12i']; },
    afterPrompt: function () { SCREENS.needs._introDone = true; if (needs) readNextNeed(); },
    listen: function () { var g = findNeed(active); if (g && !g.myVote) listenVote(g, true); },
    act: {
      hear: function (el) {
        var g = findNeed(el.getAttribute('data-id'));
        if (!g) return;
        if (active === g.id && A.state().speaking) return A.stop();
        active = g.id;
        rerender();
        speak(g.myVote ? g.needClip : g.question).then(function (f) { if (f && !g.myVote) listenVote(g, false); });
      },
      vote: function (el) { castVote(el.getAttribute('data-id'), el.getAttribute('data-v'), 'tap'); },
      skip: function () { if (active) skipNeed(active); },
      dock: function () {
        var g = findNeed(active) || (needs || []).filter(function (x) { return !x.myVote; })[0];
        if (!g) return;
        active = g.id;
        rerender();
        speak(g.question).then(function (f) { if (f) listenVote(g, true); });
      },
    },
  };
  // Auto-read the next unvoted need aloud in the villager's language, then listen for yes/no.
  function readNextNeed() {
    if (cur.name !== 'needs' || !guideOn()) return;
    var g = findNeed(active);
    if (!g || g.myVote || skipped[g.id]) g = (needs || []).filter(function (x) { return !x.myVote && x.canVote !== false && !skipped[x.id]; })[0];
    if (!g) { if ((needs || []).length) speakGuide(C.guide('needs_done', L())); return; }
    active = g.id;
    rerender();
    var card = $screen.querySelector('[data-gid="' + g.id + '"]');
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }
    guideItems((g.question || []).concat([G('needs_vote2')]), function () { listenVote(g, false); });
  }
  function findNeed(id) { return (needs || []).filter(function (x) { return x.id === id; })[0]; }
  function listenVote(g, force) { listenYesNo(function () { castVote(g.id, 'yes', 'voice'); }, function () { castVote(g.id, 'no', 'voice'); }, { force: force, keys: ['yes', 'no', 'skip'], on: { skip: function () { skipNeed(g.id); } } }); }
  var skipped = {};
  function skipNeed(id) {
    skipped[id] = true; stopListening(); A.stop();
    var nxt = (needs || []).filter(function (x) { return !x.myVote && !skipped[x.id] && x.canVote !== false; })[0];
    active = nxt ? nxt.id : null;
    if (cur.name === 'needs') { rerender(); readNextNeed(); }
  }
  function castVote(id, value, method) {
    if (!S.villager || S.villager.verification !== 'verified') return show('verify');
    stopListening();
    A.stop();
    var g = findNeed(id);
    api('/api/votes', { body: { groupId: id, value: value, channel: 'app', method: method } }).then(function (r) {
      if (g) { g.myVote = value; g.votes = { yes: r.yes, no: r.no, total: r.total, yesPct: r.yesPct }; }
      var nxt = (needs || []).filter(function (x) { return !x.myVote; })[0];
      active = nxt ? nxt.id : null;
      if (cur.name === 'needs') rerender();
      speak(['VP-13']).then(function (f) { if (f && cur.name === 'needs') readNextNeed(); });
    }).catch(failed);
  }

  function dataLink() { return '<button class="datalink" data-act="data">' + I('shield-check', 16, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('my_data')) + '</span>' + (showEn() && L() !== 'en' ? '<small>· My data</small>' : '') + '</button>'; }
  function pillTone(st) { return { 'ST-06': 'ok', 'ST-03': 'ok', 'ST-05': 'info', 'ST-02': 'info', 'ST-04': 'info', 'ST-07': 'warn', 'ST-08': 'no' }[st] || 'brand'; }
  function mySummary() {
    if (!myReqs || !myReqs.length) return [G('my_empty')];
    return [{ text: ticketUpdateLine(myReqs[0]), lang: L() }];
    var st = statusOf(myReqs[0]).st;
    var said = (C.STATUS[st] && (C.STATUS[st][L()] || C.STATUS[st].en)) || '';
    return [G('my_summary', { n: myReqs.length, status: said })];
  }
  function statusOf(r) { return r.timeline.filter(function (s) { return s.state === 'now'; })[0] || r.timeline[0]; }

  SCREENS.my = {
    n: '09',
    render: function () {
      var head = back(t('view_updates'), h('view_updates'));
      if (!myReqs) return head + '<div class="list"><div class="v-card need skel"></div></div>' + homeInd();
      if (!myReqs.length) {
        return head + '<div class="v-card empty">' + ico('brand', 'ticket', 34, 2) + '<h2 style="font-family:' + fontOf(L()) + '">' + esc(t('no_reqs')) + '</h2><p>' + esc(h('no_reqs')) + '</p></div><div style="flex:1"></div>' +
          footer1('mic', I('mic', 24, 2.4), t('home')) + dataLink() + '<div class="v-tabpad"></div>' + tabbar('my') + homeInd();
      }
      var cards = myReqs.map(function (r) {
        var u = r.updates[0];
        var st = statusOf(r);
        var info = C.STATUS[st.st] || { label: { en: '' }, icon: 'inbox' };
        var steps = r.timeline || [];
        var nowAt = steps.indexOf(st);
        var dots = '<ol class="myreq__steps" aria-label="' + esc(t('a_stepof', { n: nowAt + 1, m: steps.length })) + '">' + steps.map(function (x) {
          return '<li class="myreq__dot myreq__dot--' + esc(x.state) + '"></li>';
        }).join('') + '</ol>';
        return '<article class="myreq-card"><button class="myreq__main" data-act="open" data-id="' + r.id + '" data-testid="my-request" data-number="' + esc(r.number || '') + '">' + ico(r.tone, r.icon, 26, 2) +
          '<span class="myreq__t"><b style="font-family:' + fontOf(L()) + '">' + esc((r.groupTitle && r.groupTitle[L()]) || (r.title && (r.title[L()] || r.title.en)) || '') + '</b>' +
          '<span class="myreq__meta">' + I('ticket', 14, 2.4) + esc(r.joined ? t('joined') : t('no_n', { n: r.number })) + '</span></span>' +
          (u && u.new ? '<span class="upd__new">' + esc(t('new')) + '</span>' : '<span class="chev">' + I('chevron-right', 22, 2.4) + '</span>') + '</button>' +
          '<div class="myreq__foot"><span class="st-pill st-pill--' + pillTone(st.st) + '" data-testid="status-pill" data-st="' + esc(st.st || '') + '">' + I(info.icon, 16, 2.6) + '<span style="font-family:' + fontOf(L()) + '">' + esc(info.label[L()] || info.label.en) + '</span></span>' +
          dots + '<span class="myreq__votes" style="font-family:' + fontOf(L()) + '">' + I('users-round', 14, 2.4) + esc(t('n_voted', { n: r.people || 0 })) + '</span>' +
          '<button type="button" class="myreq__hear" data-act="hear" data-id="' + r.id + '" data-testid="hear-update" aria-label="' + esc(t('a_hear_upd')) + '">' + I('volume-2', 20, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('hear_update')) + '</span></button></div></article>';
      }).join('');
      return head + '<div class="list list--my">' + cards + '</div><div style="flex:1"></div>' + dataLink() + '<div class="v-tabpad"></div>' + tabbar('my') + homeInd();
    },
    enter: function () {
      var had = Boolean(myReqs);
      refreshMine().then(function () { if (cur.name !== 'my') return; rerender(); if (!had && guideOn()) speak(mySummary()); });
    },
    prompt: function () { return myReqs ? mySummary() : null; },
    act: {
      open: function (el) { show('req', { id: el.getAttribute('data-id') }); }, mic: function () { show('home'); }, data: function () { show('data'); },
      hear: function (el) {
        var r = (myReqs || []).filter(function (x) { return String(x.id) === el.getAttribute('data-id'); })[0];
        if (!r) return;
        var st = statusOf(r), said = (C.STATUS[st.st] && (C.STATUS[st.st][L()] || C.STATUS[st.st].en)) || '';
        var title = (r.groupTitle && r.groupTitle[L()]) || (r.title && (r.title[L()] || r.title.en)) || '';
        var u = r.updates && r.updates[0];
        speak([{ text: ticketUpdateLine(r), lang: L() }].concat(u && u.note ? updateItems(u) : []));
      },
    },
  };

  SCREENS.inbox = {
    n: '09',
    render: function () {
      var items = (S.inbox || []).filter(function (u) { return u.new; });
      var cards = items.length ? items.map(function (u) {
        var title = (u.title && (u.title[L()] || u.title.en)) || u.text || '';
        return '<button class="v-card need myreq" data-act="open" data-id="' + esc(u.id) + '" data-testid="inbox-item"><div class="need__top"><div class="need__t"><b style="font-family:' + fontOf(L()) + '">' + esc(title) + '</b>' +
          '<div class="need__meta"><span>' + esc((C.STATUS[u.template] || {})[L()] || u.text) + '</span></div></div><span class="upd__new">' + esc(t('new')) + '</span></div>' +
          (u.proof ? '<img class="proof" alt="" src="' + esc(u.proof) + '">' : '') +
          (u.note ? '<p class="upd__note">' + esc(u.note) + '</p>' : '') + '</button>';
      }).join('') : '<div class="v-card empty"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('no_inbox')) + '</h2></div>';
      return back(t('inbox'), h('inbox')) + '<div class="list" data-testid="inbox">' + cards + '</div>' + homeInd();
    },
    enter: function () { refreshMine().then(function () { if (cur.name === 'inbox') rerender(); }); },
    prompt: function () { return ['VP-16']; },
    act: {
      open: function (el) {
        var id = el.getAttribute('data-id');
        var u = (S.inbox || []).filter(function (x) { return x.id === id; })[0];
        if (!u) return;
        var req = (myReqs || []).filter(function (r) { return r.groupId === u.groupId || (r.updates || []).some(function (x) { return x.id === id; }); })[0];
        if (req && !String(req.id).startsWith('vote-')) show('req', { id: req.id });
        else speak(updateItems(u));
      },
    },
  };

  function updateItems(u) {
    var items = (u.clips || []).slice();
    if (u.noteAudio) items.push({ url: u.noteAudio, text: u.note });
    else if (u.note) items.push({ text: u.note, lang: L() }); // dynamic text: live TTS or browser voice
    return items;
  }
  function curReq() { return (myReqs || []).filter(function (x) { return x.id === cur.params.id; })[0]; }
  function wantsSpoken() { var p = S.villager && S.villager.prefs; return !p || p.notifySpoken !== false; }
  function playUpdate(u) { speak(['VP-16'].concat(updateItems(u))).then(function (f) { if (f) { markHeard(u); if (cur.name === 'req') rerender(); } }); }
  function markHeard(u) { if (!u.new) return; u.new = false; api('/api/me/updates/' + u.id + '/heard', { body: {} }).catch(function () { /* ignore */ }); }

  SCREENS.req = {
    n: '09',
    render: function (p) {
      var r = curReq();
      var head = back(t('my_req'), h('my_req'));
      if (!r) return head + '<div class="list"><div class="v-card need skel"></div></div>' + homeInd();
      var u = r.updates[0];
      var upd = u ? '<div class="upd"><div class="upd__top">' + (u.new ? '<span class="upd__new">' + esc(t('new')) + '</span>' : '') + '<span class="upd__who">' + esc(authorName(u.author)) + ' · ' + dateShort(u.ts) + '</span></div>' +
        '<h3 style="font-family:' + fontOf(L()) + '">' + esc((C.STATUS[u.template] || {})[L()] || u.text) + '</h3>' + (u.note ? '<p class="upd__note">' + esc(u.note) + '</p>' : '') +
        (u.proof ? '<img class="proof" data-testid="proof" alt="' + esc(t('a_proof')) + '" src="' + esc(u.proof) + '">' : '') +
        '<div class="v-player"><button class="v-play v-play--solid v-play--sm" data-act="upd" aria-label="' + esc(t('a_play_upd')) + '">' + I('play', 20, 2.6) + '</button><span class="bars">' + wave(31, 30, 6, 26) + '</span><time>' + mmss(seqDur(u.clips)) + '</time></div></div>' : '';
      var tl = r.timeline.map(function (s, i) {
        var st = C.STATUS[s.st] || {};
        var lbl = s.label || st.label || { en: s.key };
        var when = s.at ? dateShort(s.at) : s.plannedAt ? t('from_date', { d: dateShort(s.plannedAt) }) : '';
        return '<li class="' + (s.state === 'now' ? 'now' : s.state === 'next' ? 'next' : '') + '"><span class="dot">' + I(st.icon || 'circle', 22, 2.4) + '</span><span class="lbl"><b style="font-family:' + fontOf(L()) + '">' + esc(lbl[L()] || lbl.en) + '</b><span>' + esc((DEMO && L() !== 'en' ? lbl.en + (when ? ' · ' : '') : '') + when) + '</span></span>' +
          '<button class="v-play v-play--sm' + (s.state === 'now' ? ' v-play--solid' : '') + '" data-act="step" data-i="' + i + '" aria-label="' + esc(t('a_hear', { x: lbl[L()] || lbl.en })) + '">' + I('play', 18, 2.6) + '</button></li>';
      }).join('');
      return head + '<div class="v-card head">' + ico(r.tone, r.icon, 34, 2) + '<div style="flex:1"><b style="font-family:' + fontOf(L()) + '">' + esc((r.groupTitle && r.groupTitle[L()]) || r.title[L()]) + '</b>' +
        '<div class="chips"><span class="v-chip v-chip--sm" style="background:var(--terracotta-100);color:var(--terracotta-800)">' + I('ticket', 15, 2.4) + esc(r.joined ? t('joined') : t('no_n', { n: r.number })) + '</span>' + wardChip(r.ward, true) + '</div></div></div>' +
        '<button type="button" class="hear-upd" data-act="tupd" data-testid="hear-update-detail">' + I('volume-2', 22, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t('hear_update')) + '</span></button>' + upd + '<div class="tlwrap"><ol class="v-tl">' + tl + '</ol></div><div style="flex:1"></div>' + footer1('all', I('list-music', 24, 2.4), t('hear_all')) + homeInd();
    },
    enter: function () {
      var go = function () {
        if (cur.name !== 'req') return;
        rerender();
        var r = curReq();
        if (r && r.updates[0] && r.updates[0].new && wantsSpoken()) playUpdate(r.updates[0]);
        else if (r && !SCREENS.req._spoke) speak(SCREENS.req.prompt());
      };
      SCREENS.req._spoke = Boolean(curReq());
      if (!curReq()) refreshMine().then(go); else setTimeout(function () { var r = curReq(); if (r.updates[0] && r.updates[0].new && wantsSpoken()) playUpdate(r.updates[0]); }, 0);
      var iv = setInterval(function () {
        refreshMine().then(function (ch) {
          if (!ch || cur.name !== 'req') return;
          rerender();
          var r = curReq();
          if (r && r.updates[0] && r.updates[0].new && wantsSpoken()) A.sfx('chime').then(function () { playUpdate(r.updates[0]); });
        });
      }, 5000);
      return function () { clearInterval(iv); };
    },
    prompt: function () {
      var r = curReq();
      if (!r) return null;
      if (r.updates[0] && r.updates[0].new) return null; // enter() plays the new update and marks it heard
      var now = statusOf(r);
      return ['VP-16'].concat(r.updates[0] ? updateItems(r.updates[0]) : [now.st]);
    },
    act: {
      upd: function () { var r = curReq(); if (r && r.updates[0]) playUpdate(r.updates[0]); },
      tupd: function () { hearTicket(curReq()); },
      step: function (el) {
        var r = curReq();
        var s = r.timeline[Number(el.getAttribute('data-i'))];
        var u = r.updates.filter(function (x) { return x.template === s.st; })[0];
        speak(u ? updateItems(u) : (s.st ? [s.st] : [{ text: (s.label && (s.label[L()] || s.label.en)) || s.key, lang: L() }]));
      },
      all: function () {
        var r = curReq();
        var items = ['VP-16'];
        r.updates.slice().reverse().forEach(function (u) { items = items.concat(updateItems(u)); });
        if (!r.updates.length) items.push('ST-01');
        speak(items).then(function (f) { if (f) { r.updates.forEach(markHeard); rerender(); } });
      },
    },
  };
