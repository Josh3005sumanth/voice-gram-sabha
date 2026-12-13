/* Built from client/admin/ by scripts/build-client.js. Do not edit directly. */
/* Panchayat console (/admin). Screens 12–17 of the approved design, backed by the live API. */
(function () {
  'use strict';
  var C = window.VGS;
  var I = window.VGSIcon;
  var $app = document.getElementById('app');
  var KEY = 'vgs.admin.v1';
  var S = load();
  var ui = {
    view: 'needs', rolePick: 'sarpanch', pin: '', pinErr: '',
    ward: '', topic: '', status: 'open', q: '', whyId: null,
    groupId: null, reviewTab: 'needs', reviewId: null, reviewChecks: [], meet: 0,
    decision: 'approve', note: '', workDate: nextMonday(), preview: null,
    summary: null, groups: [], agenda: null, detail: null, review: null, updates: null,
    promises: null, sheet: null, minutes: '', inspection: '',
    rev: 0, updatedAt: 0, busy: false, toast: '',
  };
  var DECISIONS = [
    ['approve', 'ST-03', 'check', 'ok', 'Approve', 'ఆమోదం'],
    ['inspect', 'ST-04', 'search', 'info', 'Inspect', 'పరిశీలన'],
    ['defer', 'ST-07', 'clock', 'warn', 'Defer', 'వాయిదా'],
    ['reject', 'ST-08', 'x', 'no', 'Reject', 'వద్దు'],
  ];
  var NAV = [
    ['needs', 'list-ordered', 'Ranked needs', ''],
    ['agenda', 'calendar-check', 'Agenda', 'agenda'],
    ['promises', 'shield-check', 'Promises', 'overdue'],
    ['briefing', 'audio-lines', 'Voice briefing', ''],
    ['mandal', 'landmark', 'Mandal', ''],
    ['meeting', 'presentation', 'Meeting mode', ''],
    ['updates', 'megaphone', 'Spoken updates', ''],
    ['review', 'inbox', 'Review queue', 'review'],
    ['users', 'users-round', 'Users', 'users'],
    ['impact', 'chart-column', 'Impact & inclusion', ''],
    ['settings', 'settings', 'Settings', ''],
  ];

  function load() { return {}; }
  function save() { /* the session is an httpOnly cookie */ }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ico(n, s, w) { return I(n, s || 18, w || 2); }
  var HUMAN = {
    open: 'Open', on_agenda: 'On agenda', decided: 'Decided', done: 'Done', approved: 'Approved',
    in_progress: 'In progress', under_review: 'Under review', rejected: 'Rejected', deferred: 'Deferred',
    inspect: 'Inspecting', received: 'Received', pending: 'Pending', verified: 'Verified', none: 'Not on roll',
    overdue: 'Overdue', resolved: 'Resolved', on_track: 'On track', closed: 'Closed', flagged: 'Flagged',
    reviewed: 'Reviewed', needs: 'Needs review', low_confidence: 'Low confidence', no_transcript: 'No transcript',
    picture_only: 'Picture only', new_ticket: 'New request', spot_check: 'Spot check', restored: 'Restored',
    high: 'High', medium: 'Medium', med: 'Medium', low: 'Low', promise: 'Promised', review: 'Review',
  };
  function humanLabel(s) {
    if (s == null || s === '') return '';
    var key = String(s);
    if (HUMAN[key]) return HUMAN[key];
    if (key.indexOf('_') < 0) return key;
    return key.replace(/_/g, ' ').replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
  }
  function nextMonday() {
    var d = new Date();
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
    return d.toISOString().slice(0, 10);
  }
  function ago(iso) {
    if (!iso) return '';
    var days = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86400000));
    return days === 0 ? 'today' : days === 1 ? '1 day ago' : days + ' days ago';
  }
  function toast(t, undo) {
    ui.toast = t;
    ui.toastUndo = undo || null;
    render();
    var wait = undo ? 8000 : 3200;
    setTimeout(function () { if (ui.toast === t) { ui.toast = ''; ui.toastUndo = null; var el = document.getElementById('toast'); if (el) el.remove(); } }, wait);
  }
  function friendly(e) {
    if (!e || e.code === 'LOGIN' || e.message === 'LOGIN') return null;
    var map = { FORBIDDEN: "You don't have permission for that.", NOT_FOUND: 'That request is no longer in the queue.', BAD_OBJECT: 'Choose a topic from the list.', BAD_ACTION: 'That action is not available.', BAD_MERGE: 'Those groups cannot be merged.' };
    if (map[e.code]) return map[e.code];
    if (e.message && !/^[A-Z0-9_]+$/.test(e.message)) return e.message;
    return 'That did not save. Please try again.';
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    return fetch(path, { credentials: 'include', method: opts.method || (opts.body ? 'POST' : 'GET'), headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        var ct = r.headers.get('content-type') || '';
        var p = ct.indexOf('json') >= 0 ? r.json() : r.text();
        return p.then(function (j) {
          if (r.status === 401) {
            var had = !!(S && S.authed);
            S = {}; if (ui._es) { ui._es.close(); ui._es = null; }
            ui.view = 'login';
            if (had) ui.pinErr = (j && j.error && j.error.message) || 'Your session expired. Please sign in again.';
            render();
            var expired = new Error('LOGIN'); expired.code = 'LOGIN'; throw expired;
          }
          if (!r.ok) {
            var code = (j && j.error && j.error.code) || ('HTTP_' + r.status);
            var e = new Error((j && j.error && j.error.message) || 'Something went wrong. Please try again.');
            e.code = code; e.body = j; e.status = r.status; throw e;
          }
          return j;
        });
      });
  }

  function go(view, id) {
    ui.view = view;
    if (id) ui.groupId = id;
    var hash = '#/' + view + (id ? '/' + id : '');
    if (location.hash !== hash) history.pushState(null, '', hash);
    refresh();
  }
  function parseHash() {
    var m = /^#\/([\w-]+)(?:\/([\w-]+))?/.exec(location.hash || '');
    if (!m) return;
    ui.view = m[1];
    if (m[2]) ui.groupId = m[2];
  }

  /* ---------------- chrome ---------------- */
  function side() {
    var sum = ui.summary || {};
    var counts = { agenda: sum.onAgenda || 0, review: sum.review ? sum.review.needs : 0, users: sum.pendingUsers || 0, overdue: sum.accountability ? sum.accountability.overdue : 0 };
    var links = NAV.map(function (n, i) {
      var cnt = n[3] && counts[n[3]] ? '<span class="cnt' + (n[0] === 'agenda' ? ' cnt--muted' : '') + '">' + counts[n[3]] + '</span>' : '';
      var label = (n[0] === 'updates' ? '<div class="d-nav__label">Operations</div>' : '') +
        '<a href="#/' + n[0] + '" class="' + (ui.view === n[0] ? 'on' : '') + '" data-act="nav" data-v="' + n[0] + '">' + ico(n[1], 18, 2) + esc(n[2]) + cnt + '</a>';
      return label;
    }).join('');
    var ini = S.initials || 'PS';
    return (ui.navOpen ? '<button class="d-backdrop" data-act="menu-close" aria-label="Close menu"></button>' : '') + '<aside class="d-side' + (ui.navOpen ? ' is-open' : '') + '"><div class="d-side__brand"><img src="/img/icon.svg" alt=""><div><b>Voice Gram Sabha</b><span>Panchayat console</span></div></div>' +
      '<div class="d-gp"><b>Kondapur Gram Panchayat</b><span class="te">కొండాపూర్ గ్రామ పంచాయతీ</span><br><span>Siddipet · Telangana · 4 wards</span>' +
      (sum.gp && sum.gp.sample ? '<span class="sample-tag">Sample data</span>' : '') + '</div>' +
      '<div class="d-nav__label">Gram Sabha</div><nav class="d-nav">' + links + '</nav>' +
      '<a class="side-app" href="/app">Open villager app</a>' +
      '<div class="d-side__foot"><div class="d-avatar"' + (S.role === 'secretary' ? ' style="background:#0F7C74"' : '') + '>' + esc(ini) + '</div><div><b>' + esc(S.name || 'Padma') + '</b><span>' + esc(S.title || 'Sarpanch') + '</span></div>' +
      '<button data-act="logout" aria-label="Sign out" style="margin-left:auto;color:#C5CCC6">' + ico('log-out', 18, 2) + '</button></div></aside>';
  }
  function top() {
    var sec = ui.updatedAt ? Math.max(0, Math.round((Date.now() - ui.updatedAt) / 1000)) : 0;
    return '<header class="d-top"><div class="d-top__bar"><button class="d-menu" data-act="menu" type="button" aria-label="Open menu">' + ico('list-ordered', 20, 2) + '</button>' +
      '<strong class="d-top__place">Kondapur</strong>' +
      '<label class="d-search">' + ico('search', 16, 2) +
      '<input id="q" value="' + esc(ui.q) + '" placeholder="Search needs or wards..." aria-label="Search">' +
      '<kbd>/</kbd></label><span class="d-live"><i></i><span class="d-live__txt">Live · updated ' + sec + 's ago</span></span><span class="d-top__sp"></span>' +
      '<div class="d-seg"><button class="on" type="button">EN</button><button class="te" type="button" disabled title="Console copy is English in this release"><span class="seg-long">తెలుగు</span><span class="seg-short">తె</span></button></div>' +
      '<button class="d-btn d-btn--secondary d-btn--demo" data-act="demo-tools" data-testid="demo-tools" type="button">Demo</button>' +
      '<a class="d-btn d-btn--secondary d-top__desk" href="/app" aria-label="Open the villager app">' + ico('smartphone', 18, 2) + '</a>' +
      '<button class="d-btn d-btn--secondary d-top__desk" data-act="nav" data-v="settings" aria-label="Settings">' + ico('settings', 18, 2) + '</button></div></header>';
  }
  function tabbar() {
    var tabs = [['needs', 'list-ordered', 'Needs'], ['agenda', 'calendar-check', 'Agenda'], ['promises', 'shield-check', 'Promises'], ['briefing', 'audio-lines', 'Briefing']];
    return '<nav class="m-tab" aria-label="Panchayat">' + tabs.map(function (t) {
      return '<a href="#/' + t[0] + '" class="' + (ui.view === t[0] ? 'on' : '') + '" data-act="nav" data-v="' + t[0] + '">' + ico(t[1], 20, 2) + '<span>' + t[2] + '</span></a>';
    }).join('') + '<button type="button" data-act="menu"' + (ui.navOpen ? ' class="on"' : '') + '>' + ico('more-horizontal', 20, 2) + '<span>More</span></button></nav>';
  }
  function shell(inner) {
    return '<div class="d-app">' + side() + '<main class="d-main">' + top() + '<div class="d-content">' + inner + '</div>' + tabbar() + '</main></div>' + demoDrawer() + toastEl();
  }
  function toastEl() {
    if (!ui.toast) return '';
    return '<div id="toast" role="status" style="position:fixed;bottom:24px;right:24px;background:var(--inverse-bg);color:var(--inverse-fg);padding:14px 18px;border-radius:14px;font:600 14px/1.4 var(--font-text);z-index:30;max-width:420px;display:flex;gap:12px;align-items:center">' +
      '<span>' + esc(ui.toast) + '</span>' + (ui.toastUndo ? '<button type="button" data-act="toast-undo" style="background:var(--inverse-fg);color:var(--inverse-bg);border-radius:8px;padding:6px 10px;font:600 13px/1 var(--font-text)">Undo</button>' : '') + '</div>';
  }

  /* ---------------- login (screen 12) ---------------- */
  function renderLogin() {
    document.body.dataset.s = '12';
    $app.innerHTML = '<div class="wrap"><section class="brand"><div class="arcs"><i style="inset:0"></i><i style="inset:70px"></i><i style="inset:140px"></i><i style="inset:210px"></i></div>' +
      '<div class="brand__logo"><img src="/img/icon.svg" alt="">Voice Gram Sabha</div>' +
      '<div class="float" style="top:140px;right:56px;width:300px"><span class="ico ico--water" style="width:40px;height:40px;border-radius:10px">' + ico('handpump', 22, 2) + '</span><div><b>23 voices · Handpump, Ward 3</b><span>Ranked #1 · high urgency</span></div></div>' +
      '<div class="float" style="top:226px;right:170px;width:270px"><span class="ico" style="width:40px;height:40px;border-radius:10px;background:var(--ok-50);color:var(--ok-600)">' + ico('megaphone', 20, 2.2) + '</span><div><b>Spoken update sent</b><span>Villagers hear it in their language</span></div></div>' +
      '<h1>Many people,<br>one voice.</h1><div class="te">అందరి మాట, ఒకే గొంతు.</div>' +
      '<p>Every need your villagers speak, grouped and ranked fairly, ready for the Gram Sabha. Decide, and everyone hears back in their own language.</p>' +
      '<div class="stats"><div><b class="num" data-stat="people">…</b><span>villagers heard<br>this month</span></div><div><b class="num" data-stat="women">…</b><span>of voices are<br>women</span></div><div><b class="num">4 / 4</b><span>wards<br>represented</span></div></div></section>' +
      '<section class="form"><div class="box"><div class="gp"><span class="ico ico--brand">' + ico('landmark', 22, 2) + '</span><div><b>Kondapur Gram Panchayat</b><span>Siddipet district · Telangana</span></div></div>' +
      '<h2>Sign in to the panchayat console</h2><p>For the sarpanch and panchayat secretary. Villagers never need to sign in.</p>' +
      '<label class="lbl" for="staff-user">Username or phone</label><input class="auth" id="staff-user" data-testid="staff-user" autocomplete="username" value="' + esc(ui.user || '') + '">' +
      '<label class="lbl" for="staff-pass">Password</label><input class="auth" id="staff-pass" data-testid="staff-pass" type="password" autocomplete="current-password" value="' + esc(ui.pass || '') + '">' +
      (ui.pinErr ? '<div class="hint" style="background:var(--no-50);color:var(--no-700)">' + ico('circle-alert', 16, 2.2) + '<span>' + esc(ui.pinErr) + '</span></div>' : '') +
      '<div class="hint">' + ico('info', 16, 2.2) + '<span>Demo sarpanch <b>padma</b> / <b>padma-demo</b>. Secretary <b>anil</b> / <b>anil-demo</b>.</span></div>' +
      '<div class="fill-row"><button type="button" class="d-btn d-btn--secondary" data-act="fill" data-who="padma">Fill sarpanch</button><button type="button" class="d-btn d-btn--secondary" data-act="fill" data-who="anil">Fill secretary</button></div>' +
      '<button class="d-btn d-btn--primary d-btn--lg" data-act="signin" data-testid="signin" style="width:100%;justify-content:center"' + (ui.busy ? ' disabled' : '') + '>Sign in' + ico('arrow-right', 18, 2.4) + '</button></div>' +
      '<div class="foot"><span>' + ico('shield-check', 14, 2.2) + 'Consent-logged · DPDP Act 2023</span><span>' + ico('lock', 14, 2.2) + 'Locked after 5 wrong tries</span><span>Sample data · Kondapur</span></div></section></div>';
    api('/api/meta').then(function (m) {
      var people = document.querySelector('[data-stat=people]');
      var women = document.querySelector('[data-stat=women]');
      if (people && m.stats) people.textContent = m.stats.peopleHeard;
      if (women && m.stats) women.textContent = m.stats.women + '%';
    }).catch(function () {});
  }
  function roleBtn(role, icon, name, sub) {
    return '<button class="role' + (ui.rolePick === role ? ' on' : '') + '" data-act="role" data-role="' + role + '" type="button"><span class="r">' + ico(icon, 18, 2.2) + '</span><span><b>' + name + '</b><span>' + sub + '</span></span></button>';
  }

  /* ---------------- dashboard (screen 13) ---------------- */
  function renderDash() {
    document.body.dataset.s = '13';
    var s = ui.summary || { newToday: '–', deltaYesterday: 0, peopleHeard: '–', women: '–', onAgenda: '–', wards: [], inclusion: {}, gp: { nextMeeting: {} } };
    var meet = (s.gp && s.gp.nextMeeting) || {};
    var meetDate = meet.date ? new Date(meet.date + 'T00:00:00') : null;
    var maxScore = ui.groups.reduce(function (m, g) { return Math.max(m, g.why.score); }, 1);
    var maxWard = (s.wards || []).reduce(function (m, w) { return Math.max(m, w.people); }, 1);
    var rows = ui.groups.map(function (g) {
      var sel = ui.whyId === g.id;
      var yes = g.why.Y, no = g.why.N, tot = yes + no || 1;
      var urg = g.why.urgency === 'high' ? 'high' : g.why.urgency === 'low' ? 'low' : 'med';
      var urgLabel = urg === 'high' ? 'High' : urg === 'low' ? 'Low' : 'Medium';
      var why = sel ? '<tr class="sel"><td colspan="8" class="why"><div class="whybox" data-testid="why"><b style="color:var(--terracotta-700)">Why #' + g.rank + '</b>' +
        '<span class="k">' + ico('users-round', 13, 2.2) + g.why.D + ' people</span><span class="op">+</span>' +
        '<span class="k">' + ico('vote', 13, 2.2) + '½ × ' + g.why.net + ' net yes</span><span class="op">×</span>' +
        '<span class="k">' + ico('zap', 13, 2.2) + urgLabel + ' urgency ×' + g.why.U + '</span><span class="op">×</span>' +
        '<span class="k">' + ico('timer', 13, 2.2) + (g.why.R > 1 ? 'New this week ×1.2' : 'No new this week ×1.0') + '</span>' +
        '<span class="eq">= ' + g.why.score + '</span></div><div style="font:500 12px/1.4 var(--font-text);color:var(--ink-500);margin-top:6px">' + esc(g.why.text) + '</div></td></tr>' : '';
      return '<tr class="' + (sel ? 'sel' : '') + '" data-id="' + g.id + '"><td class="rk" style="padding-left:16px"><button class="rank' + (g.rank <= 3 ? ' rank--' + g.rank : '') + '" data-act="why" data-id="' + g.id + '" aria-label="Why ranked ' + g.rank + '">' + g.rank + '</button></td>' +
        '<td class="need-cell"><button class="need" data-act="open" data-id="' + g.id + '" style="background:none;text-align:left;width:100%"><span class="ico ico--' + esc(g.tone) + '">' + ico(g.icon, 20, 2) + '</span><span class="need__copy"><span class="need__text"><b>' + esc(g.title.en) + '</b><span class="meta"><span class="te">' + esc(g.title.te) + '</span>' + (g.department ? '<span class="ago"><span class="sep"> · </span>' + esc(g.department.en) + '</span>' : '') + '<span class="ago"><span class="sep"> · </span>' + ago(g.firstAt) + '</span></span></span>' + pipeHtml(g) + '</span></button></td>' +
        '<td>W' + g.ward + '</td><td><span class="ppl">' + g.why.D + '</span></td>' +
        '<td class="vt"><div class="meter"><div class="d-bar"><i style="width:' + Math.round(100 * yes / tot) + '%;background:var(--ok-600)"></i></div><div class="vt__n"><span>' + yes + ' yes</span><span>' + no + ' no</span></div></div></td>' +
        '<td class="urg"><span class="d-chip d-chip--' + urg + '"><span class="dot"></span>' + urgLabel + '</span>' + (g.why.safety ? ' <span class="d-chip d-chip--no">Safety</span>' : '') + '</td>' +
        '<td class="sc"><div class="meter"><b>' + g.why.score + '</b><div class="d-bar"><i style="width:' + Math.round(100 * g.why.score / maxScore) + '%"></i></div></div></td>' +
        '<td class="act">' + ((g.pipeline && g.pipeline.next && (g.pipeline.next.stage === 'in_progress' || g.pipeline.next.stage === 'done'))
          ? '<button class="d-btn d-btn--sm d-btn--primary" data-act="stage" data-stage="' + g.pipeline.next.stage + '" data-id="' + g.id + '" data-testid="quick-step">' + esc(g.pipeline.next.label) + '</button>'
          : '<button class="add' + (g.onAgenda ? ' on' : '') + '" data-act="' + (g.onAgenda ? 'open' : 'add') + '" data-id="' + g.id + '" aria-label="' + (g.onAgenda ? 'On the agenda' : 'Add to agenda') + '">' + ico(g.onAgenda ? 'check' : 'plus', 16, 2.6) + '</button>') +
        '</td></tr>' + why;
    }).join('') || '<tr><td colspan="8" style="padding:28px;color:var(--ink-500)">No needs match these filters.</td></tr>';
    var wards = ['', '1', '2', '3', '4'].map(function (w) {
      return '<button type="button" class="' + (String(ui.ward) === w ? 'on' : '') + '" data-act="ward" data-w="' + w + '">' + (w ? 'Ward ' + w : 'All wards') + '</button>';
    }).join('');
    var topics = '<option value="">All</option>' + Object.keys(C.TOPICS).map(function (k) { return '<option value="' + k + '"' + (ui.topic === k ? ' selected' : '') + '>' + esc(C.TOPICS[k].en) + '</option>'; }).join('');
    var inc = s.inclusion || {};
    var bars = (s.wards || []).map(function (w) {
      var h = Math.max(8, Math.round(52 * w.people / maxWard));
      return '<div><i style="height:' + h + 'px' + (w.n === 3 ? ';background:var(--terracotta-600)' : '') + '"></i>W' + w.n + ' · ' + w.people + '</div>';
    }).join('');
    var delta = s.deltaYesterday || 0;
    $app.innerHTML = shell(
      '<div class="d-pagehead"><div><h1>Ranked needs</h1><p>What Kondapur is asking for, ranked by people, votes and urgency. No hidden boosts.</p></div><span class="sp"></span>' +
      (s.gp && s.gp.sample ? '<span class="d-chip d-chip--brand">Sample data</span>' : '') +
      '<button class="d-btn d-btn--secondary" data-act="csv">' + ico('download', 16, 2.2) + 'Export CSV</button>' +
      '<button class="d-btn d-btn--secondary" data-act="nav" data-v="meeting">' + ico('presentation', 16, 2.2) + 'Meeting mode</button>' +
      '<button class="d-btn d-btn--primary" data-act="nav" data-v="agenda">' + ico('calendar-check', 16, 2.2) + 'Review agenda · ' + (s.onAgenda || 0) + '</button></div>' +
      '<div class="d-kpis">' +
      kpi('inbox', 'New today', s.newToday, 'requests', '<span class="' + (delta >= 0 ? 'up' : '') + '">' + (delta >= 0 ? '▲ ' : '▼ ') + Math.abs(delta) + '</span> vs yesterday · ' + (s.ivrToday || 0) + ' via missed call') +
      kpi('users-round', 'People heard', s.peopleHeard, 'this month', 'One person counted once · ' + (s.wardsCovered || 0) + ' of 4 wards') +
      kpi('venus', "Women's share", (s.women == null ? '–' : s.women + '%'), 'target 50%', '<div class="d-bar" style="height:6px;position:relative;overflow:visible"><i style="width:' + (s.women || 0) + '%;background:var(--clay-500);border-radius:3px"></i><span style="position:absolute;left:50%;top:-3px;width:2px;height:12px;background:var(--ink-900)"></span></div>') +
      kpi('calendar-check', 'On the agenda', s.onAgenda, 'items', 'Gram Sabha ' + (meet.date ? prettyDate(meet.date) : '') + ' · <span class="up">' + (s.votesOpen || 0) + ' votes open</span>') +
      '</div><div class="grid"><section class="d-card" style="overflow:auto"><div class="filters"><div class="wards">' + wards + '</div>' +
      '<label class="d-filter">Topic: <select data-act="topic" aria-label="Topic" style="border:0;background:transparent;font:inherit">' + topics + '</select></label>' +
      '<label class="d-filter">Status: <select data-act="status" aria-label="Status" style="border:0;background:transparent;font:inherit">' +
      [['open', 'Open'], ['on_agenda', 'On agenda'], ['decided', 'Decided'], ['done', 'Done']].map(function (st) { return '<option value="' + st[0] + '"' + (ui.status === st[0] ? ' selected' : '') + '>' + st[1] + '</option>'; }).join('') +
      '</select></label><span style="flex:1"></span><span class="d-filter">' + ico('list-ordered', 14, 2.2) + 'Sort: <b>Score</b></span></div>' +
      '<div class="status-tabs" data-testid="status-tabs">' +
      [['open', 'Open'], ['all', 'All'], ['approved', 'Approved'], ['in_progress', 'In progress'], ['done', 'Done']].map(function (st) {
        return '<button type="button" class="' + (ui.status === st[0] ? 'on' : '') + '" data-act="stab" data-s="' + st[0] + '">' + st[1] + '</button>';
      }).join('') + '</div>' +
      '<table class="d-table t"><thead><tr><th style="width:40px;padding-left:12px">#</th><th>Need</th><th style="width:56px">Ward</th><th style="width:64px">People</th><th style="width:96px">Votes</th><th style="width:104px">Urgency</th><th style="width:68px">Score</th><th style="width:52px"><span class="sr-only">Add</span></th></tr></thead><tbody>' + rows + '</tbody></table></section>' +
      '<aside style="display:flex;flex-direction:column;gap:16px"><section class="d-card"><div class="d-card__head"><h2>Who is being heard</h2><span class="sp"></span><span class="d-chip">30 days</span></div><div class="inc" style="margin-top:8px">' +
      incRow('Women', inc.women, 'var(--clay-500)', 50) + incRow("Can't read (self-reported)", inc.cantRead, 'var(--info-600)') + incRow('Aged 60+', inc.aged60, 'var(--t-pension)') + incRow('Via missed call (basic phone)', inc.ivr, 'var(--ok-600)') +
      '</div><div class="wardbars">' + bars + '</div><div class="note">' + ico('shield-check', 14, 2) + 'Groups under 5 people are hidden to protect privacy.</div></section>' +
      '<button class="d-card gs" data-act="nav" data-v="meeting" style="width:100%;text-align:left"><div class="cal"><span>' + (meetDate ? meetDate.toLocaleString('en', { month: 'short' }).toUpperCase() : '—') + '</span><b>' + (meetDate ? meetDate.getDate() : '') + '</b></div>' +
      '<div style="flex:1"><b style="font:600 14px/1.3 var(--font-text);display:block">Next Gram Sabha</b><span style="font:500 12px/1.4 var(--font-text);color:var(--ink-500)">' + esc(meet.time || '') + ' · ' + esc((meet.place && meet.place.en) || 'Panchayat office') + '</span></div>' +
      '<span style="color:var(--ink-500)">' + ico('chevron-right', 18, 2) + '</span></button></aside></div>');
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { ui.q = q.value; clearTimeout(ui._qt); ui._qt = setTimeout(function () { loadGroups().then(render); }, 200); });
  }
  function kpi(icon, label, value, small, sub) {
    return '<div class="d-card d-kpi"><div class="d-kpi__l">' + ico(icon, 16, 2) + esc(label) + '</div><div class="d-kpi__v num">' + esc(value) + ' <small>' + esc(small) + '</small></div><div class="d-kpi__s">' + sub + '</div></div>';
  }
  function incRow(label, pct, color, target) {
    pct = pct || 0;
    return '<div class="inc__row"><div class="top">' + esc(label) + '<b>' + pct + '%</b></div><div class="d-bar"><i style="width:' + pct + '%;background:' + color + '"></i>' + (target ? '<span class="tgt" style="left:' + target + '%"></span>' : '') + '</div></div>';
  }

  /* ---------------- group detail (screen 14) ---------------- */
  function renderGroup() {
    document.body.dataset.s = '14';
    var g = ui.detail;
    if (!g) return ($app.innerHTML = shell('<p>Loading…</p>'));
    var urg = g.why.urgency === 'high' ? 'High' : g.why.urgency === 'low' ? 'Low' : 'Medium';
    var clips = (g.clips || []).map(function (c, i) {
      return '<div class="clip' + (i === 0 ? ' on' : '') + '"><div class="clip__meta"><button class="d-btn d-btn--sm d-btn--secondary" data-act="play" data-url="' + esc(c.url) + '" aria-label="Play request ' + esc(c.number) + '">' + ico('play', 14, 2.4) + '</button><b>Request ' + esc(c.number) + '</b><span>' + esc(c.lang) + ' · ' + esc(c.channel) + (c.duration ? ' · ' + c.duration + 's' : '') + (c.who && c.who.gender ? ' · ' + (c.who.gender === 'f' ? 'Woman' : 'Man') + (c.who.age ? ', ' + c.who.age : '') : '') + '</span></div>' +
        (c.transcript ? '<p class="clip__tx">' + esc(c.transcript) + '</p>' : '<p class="clip__tx">Audio only · listen</p>') +
        (c.translation ? '<p class="clip__en">' + esc(c.translation) + '</p>' : '') + '</div>';
    }).join('') || '<div class="clip"><p class="clip__en">No shared clips. People who declined voice sharing stay as a count only.</p></div>';
    var who = g.who || {};
    var whoHtml = who.hidden ? '<p style="padding:8px 20px 16px;color:var(--ink-500);font-size:13px">Fewer than 5 people — breakdowns are hidden.</p>' :
      '<div class="who"><div class="who__row"><span>Women</span><div class="d-bar"><i style="width:' + (who.women || 0) + '%;background:var(--clay-500)"></i></div><b>' + (who.women == null ? '–' : who.women + '%') + '</b></div>' +
      '<div class="who__row"><span>App / missed call</span><div class="split"><i style="width:' + (who.people ? Math.round(100 * who.app / who.people) : 0) + '%;background:var(--info-600)"></i><i style="width:' + (who.people ? Math.round(100 * who.ivr / who.people) : 0) + '%;background:var(--ok-600)"></i></div><b>' + (who.app || 0) + '/' + (who.ivr || 0) + '</b></div>' +
      '<div class="who__row"><span>Aged 60+</span><div class="d-bar"><i style="width:' + (who.aged60 || 0) + '%;background:var(--t-pension)"></i></div><b>' + (who.aged60 == null ? '–' : who.aged60 + '%') + '</b></div></div>';
    var reqs = (g.requests || []).slice(0, 8).map(function (r) {
      return '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line);font:500 13px/1.4 var(--font-text)"><span>#' + esc(r.number) + ' · ' + esc(r.lang) + ' · ' + esc(r.channel) + '</span><span style="color:var(--ink-500)">' + esc(r.phone) + '</span></div>';
    }).join('');
    $app.innerHTML = shell('<div class="d-crumb"><a href="#/needs" data-act="nav" data-v="needs">Ranked needs</a>' + ico('chevron-right', 14, 2) + '<span>#' + (g.rank || '–') + '</span></div>' +
      '<div class="hd"><span class="ico ico--' + esc(g.tone) + '">' + ico(g.icon, 32, 2) + '</span><div style="flex:1"><h1>' + esc(g.title.en) + ' <span class="d-chip">#' + (g.rank || '–') + ' of ' + (g.openCount || '') + '</span></h1><div class="te">' + esc(g.title.te) + '</div><div class="chips"><span class="d-chip">' + ico('map-pin', 14, 2) + 'Ward ' + g.ward + '</span>' + (g.department ? '<span class="d-chip">' + esc(g.department.en) + '</span>' : '') + '<span class="d-chip d-chip--' + (g.why.urgency === 'high' ? 'high' : 'med') + '">' + urg + '</span>' + (g.why.safety ? '<span class="d-chip d-chip--no">Safety</span>' : '') + '<span class="d-chip">' + g.why.D + ' people · ' + g.why.Y + ' yes</span></div></div>' +
      '<button class="d-btn d-btn--secondary" data-act="nav" data-v="meeting">Meeting</button>' +
      (g.onAgenda ? '<span class="d-chip d-chip--ok">On the agenda</span>' : '<button class="d-btn d-btn--primary" data-act="add" data-id="' + g.id + '">' + ico('plus', 16, 2.4) + 'Add to agenda</button>') +
      '<button class="d-btn d-btn--primary" data-act="post" data-id="' + g.id + '">' + ico('megaphone', 16, 2.2) + 'Post update</button></div>' +
      '<div class="cols"><div><section class="d-card" style="padding:16px 20px 20px;margin-bottom:16px">' + workflowHtml(g) + (g.proof ? '<p style="margin:12px 0 0"><a href="' + esc(g.proof.url) + '">Photo proof</a></p>' : '') + '</section><section class="d-card"><div class="sum"><div><div class="l">English summary</div><p>' + esc((g.summary && g.summary.en) || g.why.text) + '</p></div><div><div class="l">Telugu</div><p class="te">' + esc((g.summary && g.summary.local) || g.title.te) + '</p></div></div>' +
      '<div class="factors" data-testid="factors"><div><span>People (D)</span><b>' + g.why.D + '</b></div><div><span>Net yes (Y−N)</span><b>' + g.why.net + ' <small>½ = ' + g.why.half + '</small></b></div><div><span>Urgency × recency</span><b>×' + g.why.U + ' <small>×' + g.why.R + '</small></b></div><div class="tot"><span>Score</span><b>' + g.why.score + '</b></div>' +
      '<div class="why-callout" data-testid="why-callout"><span class="why-callout__rank num">#' + (g.rank || '–') + '</span><div><span class="why-callout__k">Why it ranks ' + (g.rank ? '#' + g.rank : 'here') + '</span><p>' + esc(g.why.text || 'Distinct people, net yes votes, urgency and recency. No hidden boosts.') + '</p></div></div></div>' +
      '<div class="d-card__head"><h2>Voice samples</h2><span class="sp"></span><span class="d-chip">' + (g.sharedCount || 0) + ' shared of ' + (g.sampleOf || 0) + '</span></div>' + clips + '</section>' +
      '<section class="d-card" style="margin-top:16px;padding:8px 20px 16px"><div class="d-card__head" style="padding-left:0"><h2>People</h2><span class="sp"></span><span style="font:500 12px/1 var(--font-text);color:var(--ink-500)">' + (S.role === 'secretary' ? 'Full numbers · secretary' : 'Numbers masked · sarpanch') + '</span></div>' + reqs + '</section>' +
      '<section class="d-card" style="margin-top:16px;padding:16px 20px">' + dictateBox('inspection', 'Inspection note', (g.inspection && g.inspection.text) || ui.inspection, 'The drain is overflowing. Sanitation will clean it by Friday.') +
      (g.priority ? '<p class="priority-line" data-testid="priority-lens">Urgency lens, beside the rank: ' + esc(g.priority.formula) + '</p>' : '') +
      '<button class="d-btn d-btn--secondary" data-act="save-inspection" data-id="' + g.id + '" type="button">Save inspection note</button></section></div>' +
      '<aside><section class="d-card"><div class="d-card__head"><h2>Who raised this</h2></div>' + whoHtml + '</section>' +
      (g.updates && g.updates.length ? '<section class="d-card" style="margin-top:16px;padding:16px 20px"><h2 style="margin:0 0 8px;font:600 15px/1.3 var(--font-display)">Latest update</h2><p style="margin:0;font:500 14px/1.5 var(--font-text)">' + esc(g.updates[0].text) + '</p><p style="color:var(--ink-500);font-size:12px">' + esc(g.updates[0].author) + '</p></section>' : '') +
      (g.promise ? '<section class="d-card promise-card" style="margin-top:16px;padding:16px 20px" data-testid="group-promise"><h2 style="margin:0 0 8px;font:600 15px/1.3 var(--font-display)">Promise</h2><p style="margin:0">' + esc(g.promise.commitment || 'No commitment yet') + '</p><p class="dup__meta">' + esc(g.promise.lead || '') + (g.promise.due ? ' · due ' + esc(g.promise.due) : '') + ' · ' + esc(humanLabel(g.promise.state)) + '</p></section>' : '') +
      '</aside></div>');
    bindDictates();
  }

  function dictateBox(id, label, value, placeholder) {
    return '<div class="dictate dictate--studio" data-testid="dictate-' + id + '"><div class="dictate__top"><div class="dictate__title"><span>' + esc(label) + '</span><span class="wispr">Wispr Flow</span></div>' +
      '<button type="button" class="d-btn d-btn--secondary d-btn--sm" data-act="dictate" data-for="' + id + '">' + ico('mic', 14, 2.2) + 'Browser mic</button></div>' +
      '<p class="dictate__cue">Dictate with Wispr Flow, or the browser mic. Commitment, owner, and due date appear below.</p>' +
      '<textarea id="' + id + '" rows="4" placeholder="' + esc(placeholder || '') + '">' + esc(value || '') + '</textarea>' +
      '<div id="' + id + '-actions" class="dictate__actions"></div></div>';
  }
  function actionHtml(r) {
    var items = (r && (r.items || r.actions)) || [];
    if (!items.length) return '<p class="dictate__empty">No action item in that yet.</p>';
    return items.slice(0, 3).map(function (it) {
      return '<p class="dictate__chip"><span><i>Commitment</i>' + esc(it.commitment || '—') + '</span><span><i>Owner</i>' + esc(it.owner || 'Not named') + '</span><span><i>Due</i>' + esc(it.due ? prettyDate(it.due) : 'No date') + '</span></p>';
    }).join('');
  }
  function bindDictates() {
    ['note', 'minutes', 'meet-note', 'inspection'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el._bound) return;
      el._bound = true;
      el.addEventListener('input', function () {
        if (id === 'note' || id === 'meet-note') ui.note = el.value;
        if (id === 'minutes') ui.minutes = el.value;
        if (id === 'inspection') ui.inspection = el.value;
        clearTimeout(el._t);
        el._t = setTimeout(function () {
          api('/api/admin/dictate', { body: { text: el.value } }).then(function (r) {
            var box = document.getElementById(id + '-actions');
            if (box) box.innerHTML = actionHtml(r);
          }).catch(function () { /* a slow extractor must not block the note */ });
        }, 250);
      });
    });
  }
  function startDictation(id) {
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    var el = document.getElementById(id);
    if (!el) return;
    el.focus();
    if (!Rec) { toast('This browser has no mic dictation. Focus the box and use Wispr Flow.'); return; }
    if (ui._rec) { try { ui._rec.stop(); } catch (e) { /* already stopped */ } }
    var rec = new Rec();
    ui._rec = rec;
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    var base = el.value ? el.value.replace(/\s+$/, '') + ' ' : '';
    rec.onresult = function (ev) {
      var said = '';
      for (var i = 0; i < ev.results.length; i++) said += ev.results[i][0].transcript;
      el.value = (base + said).trim();
      el.dispatchEvent(new Event('input'));
    };
    rec.onerror = function () { toast('Mic dictation stopped. The text you already have is kept. Wispr Flow still works in this box.'); };
    try { rec.start(); toast('Listening. Speak the note, then click the mic again to stop.'); }
    catch (e) { toast('Mic dictation did not start. Focus the box and use Wispr Flow.'); }
  }

  function renderPromises() {
    document.body.dataset.s = '13';
    var board = ui.promises || { items: [], summary: {} };
    var sum = board.summary || {};
    var kpis = '<div class="kpi-row" data-testid="promise-summary">' +
      '<article class="kpi kpi--no"><span>Overdue</span><b>' + (sum.overdue || 0) + '</b></article>' +
      '<article class="kpi kpi--track"><span>On track</span><b>' + (sum.onTrack || 0) + '</b></article>' +
      '<article class="kpi kpi--ok"><span>Resolved</span><b>' + (sum.resolved || 0) + '</b></article></div>';
    var rows = (board.items || []).map(function (p) {
      var title = (p.title && p.title.en) || 'Need';
      var active = p.state !== 'resolved' && p.state !== 'closed';
      var editing = ui.promiseEdit === p.groupId;
      var resolved = p.state === 'resolved';
      var late = p.state === 'overdue';
      var third = resolved ? 'Resolved' : late ? ('Overdue ' + (p.daysOverdue || 0) + 'd') : 'On track';
      var thirdCls = resolved ? 'is-done' : late ? 'is-late' : 'is-now';
      var mark = resolved ? '✓' : '';
      var due = '<div class="due-line"><span>Due ' + esc(prettyDate(p.due)) + '</span>' +
        (active ? '<button type="button" class="text-btn" data-act="edit-due" data-id="' + esc(p.groupId) + '">' + (editing ? 'Close' : 'Change date') + '</button>' : '') + '</div>' +
        (editing ? '<label class="due-edit">New date<input class="promise-due" data-id="' + esc(p.groupId) + '" data-orig="' + esc(p.due || '') + '" type="date" value="' + esc(p.due || '') + '" aria-label="Due date"></label><button class="d-btn d-btn--sm d-btn--primary promise-save" data-act="save-promise" data-id="' + esc(p.groupId) + '" type="button" hidden>Save</button>' : '');
      var nudge = late ? '<button type="button" class="d-btn d-btn--secondary d-btn--sm" data-act="nudge" data-id="' + esc(p.groupId) + '">Open and follow up</button>' : '';
      var dept = p.department || p.lead || 'Panchayat';
      return '<article class="promise-row" data-testid="promise-row" data-state="' + esc(p.state) + '"><header><div><b>' + esc(title) + '</b><span class="promise-meta">Ward ' + esc(p.ward) + ' · ' + esc(dept) + '</span></div>' +
        '<span class="d-chip d-chip--' + (late ? 'no' : resolved ? 'ok' : 'med') + '">' + esc(humanLabel(p.state)) + (p.daysOverdue ? ' · ' + p.daysOverdue + 'd' : '') + '</span></header>' +
        '<p>' + esc(p.commitment || 'No commitment written yet.') + '</p>' +
        '<ol class="pstep" data-testid="promise-step"><li class="is-done"><b aria-hidden="true"></b><span>Raised</span></li><li class="is-done"><b aria-hidden="true"></b><span>Promised</span></li><li class="' + thirdCls + '"><b aria-hidden="true">' + mark + '</b><span>' + esc(third) + '</span></li></ol>' +
        due + nudge + '</article>';
    }).join('') || '<p class="empty-note">No promises yet. Approve a need and dictate a due date.</p>';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Promise tracker</h1><p>What the sabha promised, what is late, and what is finished.</p></div><span class="sp"></span>' +
      '<button class="d-btn d-btn--secondary" data-act="nav" data-v="sheet">' + ico('calendar-check', 16, 2) + 'Print agenda</button></div>' +
      kpis + '<div class="promise-list">' + rows + '</div>');
    bindPromiseDates();
  }
  function prettyDate(iso) {
    if (!iso) return 'No date';
    var d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function bindPromiseDates() {
    var nodes = document.querySelectorAll('.promise-due');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].addEventListener('input', function (ev) {
        var input = ev.target;
        var save = input.parentNode && input.parentNode.parentNode && input.parentNode.parentNode.querySelector('[data-act=save-promise]');
        if (!save) save = input.closest('.promise-row') && input.closest('.promise-row').querySelector('[data-act=save-promise]');
        if (save) save.hidden = input.value === (input.getAttribute('data-orig') || '');
      });
    }
  }

  function renderSheet() {
    document.body.dataset.s = 'print';
    var s = ui.sheet || { items: [], overdue: [], signoff: {}, accountability: {} };
    var village = (s.village && (s.village.en || s.village)) || 'Gram Panchayat';
    var place = (s.place && s.place.en) || '';
    var rows = (s.items || []).map(function (g) {
      var title = (g.title && g.title.en) || '';
      var why = String(g.why || '').replace(/\s*=\s*[\d.]+\s*$/, '');
      return '<tr><td>' + g.order + '</td><td><b>' + esc(title) + '</b><div>' + esc(why) + '</div></td><td>Ward ' + esc(g.ward) + '</td><td>' + esc(g.people) + '</td><td>' + esc(g.yes) + ' / ' + esc(g.no) + '</td><td>' + esc(g.score) + '</td></tr>';
    }).join('') || '<tr><td colspan="6">No ranked needs yet.</td></tr>';
    var late = (s.overdue || []).map(function (p) {
      return '<li><b>' + esc((p.title && p.title.en) || '') + '</b> — ' + esc(p.commitment || '') + ' · ' + esc(p.lead || '') + ' · due ' + esc(p.due ? prettyDate(p.due) : 'no date') + ' · ' + esc(p.daysOverdue) + ' days overdue</li>';
    }).join('') || '<li>No overdue commitment from an earlier meeting.</li>';
    var sar = (s.signoff && s.signoff.sarpanch) || {};
    var sec = (s.signoff && s.signoff.secretary) || {};
    $app.innerHTML = '<article class="print-sheet" data-testid="print-sheet"><header class="print-head"><img src="/img/icon.svg" alt=""><div><p class="print-kicker">Gram Sabha agenda</p><h1>' + esc(village) + '</h1><p>' + esc(s.district || '') + (s.state ? ', ' + esc(s.state) : '') + ' · ' + esc(s.date || '') + (s.time ? ' · ' + esc(s.time) : '') + (place ? ' · ' + esc(place) : '') + '</p></div></header>' +
      '<div class="no-print print-actions"><button class="d-btn d-btn--primary" data-act="print" type="button" data-testid="do-print">Print / save PDF</button><button class="d-btn d-btn--secondary" data-act="nav" data-v="agenda" type="button">Back</button></div>' +
      '<h2>Ranked priorities</h2><table class="print-table"><thead><tr><th>#</th><th>Need</th><th>Ward</th><th>Supporters</th><th>Yes / No</th><th>Score</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h2>Overdue commitments from earlier meetings</h2><ul class="print-overdue">' + late + '</ul>' +
      (s.minutes && s.minutes.text ? '<h2>Minutes</h2><p>' + esc(s.minutes.text) + '</p>' : '') +
      '<section class="print-sign"><div><b>Sarpanch</b><span>' + esc(sar.name || 'Sarpanch') + '</span><i></i></div><div><b>Secretary</b><span>' + esc(sec.name || 'Secretary') + '</span><i></i></div><div><b>Date pinned</b><span>' + esc(s.date ? prettyDate(s.date) : '') + '</span><i></i></div></section>' +
      '<p class="print-foot">Pin this sheet on the panchayat notice board. Scores use distinct people, votes, urgency, and recency. Spam is left out of the rank.</p></article>';
  }

  /* ---------------- agenda ---------------- */
  function renderAgenda() {
    document.body.dataset.s = '13';
    var a = ui.agenda || { items: [], meeting: {} };
    var rows = a.items.map(function (g, i) {
      return '<tr><td style="padding-left:16px"><span class="rank' + (i < 3 ? ' rank--' + (i + 1) : '') + '">' + (i + 1) + '</span></td><td><button class="need" data-act="open" data-id="' + g.id + '" style="background:none;text-align:left"><span class="ico ico--' + esc(g.tone) + '">' + ico(g.icon, 20, 2) + '</span><div><b>' + esc(g.title.en) + '</b><span class="meta">Ward ' + g.ward + (g.department ? ' · ' + esc(g.department.en) : '') + ' · score ' + g.why.score + '</span></div></button>' + (g.status && g.status !== 'on_agenda' ? ' <span class="d-chip">' + esc(humanLabel(g.status)) + '</span>' : '') + '</td>' +
        '<td>' + g.why.Y + ' yes / ' + g.why.N + ' no</td><td><button class="d-btn d-btn--sm d-btn--secondary" data-act="focus" data-id="' + g.id + '">Open in meeting</button> ' +
        (g.status === 'on_agenda' ? '<button class="d-btn d-btn--sm d-btn--ghost" data-act="remove" data-id="' + g.id + '">Remove</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td style="padding:24px">Nothing on the agenda yet. Add a need from Ranked needs.</td></tr>';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Agenda</h1><p>' + esc(a.meeting && a.meeting.date ? prettyDate(a.meeting.date) : 'Date not set') + ' · ' + esc((a.meeting && a.meeting.time) || '') + ' · ' + esc(a.meeting && a.meeting.place && a.meeting.place.en) + '. Villagers can vote on these.</p></div><span class="sp"></span>' +
      '<button class="d-btn d-btn--secondary" data-act="nav" data-v="sheet" data-testid="open-print">' + ico('calendar-check', 16, 2) + 'Print agenda</button>' +
      '<button class="d-btn d-btn--primary" data-act="nav" data-v="meeting">' + ico('presentation', 16, 2) + 'Start meeting</button></div>' +
      '<section class="d-card"><table class="d-table"><thead><tr><th style="padding-left:16px">#</th><th>Need</th><th>Votes</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></section>' +
      '<section class="d-card" style="margin-top:16px;padding:16px 20px">' + dictateBox('minutes', 'Meeting minutes', ui.minutes, 'Water department will repair the handpump by 20 December. Roads will fill the school-gate pothole within 7 days.') +
      '<button class="d-btn d-btn--primary" data-act="save-minutes" type="button" style="margin-top:10px">Save minutes</button></section>');
    bindDictates();
  }

  /* ---------------- meeting mode (screen 15) ---------------- */
  function renderMeeting() {
    document.body.dataset.s = '15';
    var items = ((ui.agenda && ui.agenda.items) || []).filter(function (g) { return g.status === 'on_agenda' || g.status === 'approved' || g.status === 'in_progress' || !g.decision; });
    if (!items.length) items = ui.groups.filter(function (g) { return g.onAgenda; });
    if (!items.length) {
      $app.innerHTML = '<div class="mm"><div class="mm__top"><img src="/img/icon.svg" alt=""><div class="mm__title"><b>Gram Sabha · Kondapur</b><span>No open agenda items</span></div><button class="mm__btn" data-act="nav" data-v="needs">' + ico('x', 18, 2.4) + 'Exit</button></div><div class="mm__body"><p>Add a ranked need to the agenda first.</p></div></div>';
      return;
    }
    if (ui.holdId) {
      var held = items.findIndex(function (it) { return it.id === ui.holdId; });
      if (held >= 0) ui.meet = held;
    }
    ui.meet = Math.max(0, Math.min(ui.meet, items.length - 1));
    var g = items[ui.meet];
    if (ui.detail && ui.detail.id === g.id) g = Object.assign({}, g, ui.detail);
    ui.groupId = g.id;
    var segs = items.map(function (_, i) { return '<i class="' + (i === ui.meet ? 'on' : '') + '"></i>'; }).join('');
    var yes = g.why.Y, no = g.why.N, tot = yes + no || 1;
    var womenPct = (g.who && g.who.women != null) ? g.who.women : g.women;
    var clip = (g.clips && g.clips[0]) || null;
    var rail = items.map(function (it, i) {
      return '<button class="ai' + (i === ui.meet ? ' on' : '') + '" data-act="meet" data-i="' + i + '" data-id="' + it.id + '" type="button"><span class="n">' + (i + 1) + '</span><span style="text-align:left"><b>' + esc(it.title.en) + '</b><span>Ward ' + it.ward + ' · ' + it.why.D + ' people</span></span><span class="s' + (i === ui.meet ? ' s--now' : '') + '">' + (i === ui.meet ? 'Now' : it.why.score) + '</span></button>';
    }).join('');
    var elapsed = ui.meetStarted ? mmss(Math.round((Date.now() - ui.meetStarted) / 1000)) : '00:00';
    $app.innerHTML = '<div class="mm"><div class="mm__top"><img src="/img/icon.svg" alt=""><div class="mm__title"><b>Gram Sabha · Kondapur</b><span>' + esc(ui.agenda && ui.agenda.meeting && ui.agenda.meeting.date ? prettyDate(ui.agenda.meeting.date) : '') + ' · Panchayat office</span></div>' +
      '<div class="segs">' + segs + '</div><div class="mm__clock">' + ico('timer', 18, 2.2) + 'Item ' + (ui.meet + 1) + ' of ' + items.length + ' · ' + elapsed + '</div>' +
      '<span class="mchip" style="margin-left:8px">' + esc(S.name || '') + ' · ' + esc(S.role || '') + '</span>' +
      '<button class="mm__btn" data-act="nav" data-v="needs">' + ico('x', 18, 2.4) + 'Exit</button></div><div class="mm__body"><section class="stage">' +
      '<div class="kick">Agenda item ' + (ui.meet + 1) + ' <span class="mchip">' + ico('map-pin', 15, 2.4) + 'Ward ' + g.ward + '</span><span class="mchip">' + ico(C.TOPICS[g.topic].icon, 15, 2.4) + esc(C.TOPICS[g.topic].en) + '</span>' + (g.department ? '<span class="mchip">' + esc(g.department.en) + '</span>' : '') + (g.why.safety ? '<span class="mchip mchip--hi">Safety</span>' : '') + '<span class="mchip' + (g.why.urgency === 'high' ? ' mchip--hi' : '') + '">' + ico('zap', 15, 2.4) + esc(humanLabel(g.why.urgency)) + ' urgency</span></div>' +
      '<h1><span class="icob" style="background:var(--t-' + esc(g.tone) + '-bg);color:var(--t-' + esc(g.tone) + ')">' + ico(g.icon, 44, 1.9) + '</span>' + esc(g.title.en) + '</h1>' +
      '<div class="te">' + esc(g.title.te) + '</div><div class="stats">' +
      '<div class="st"><span>' + ico('users-round', 18, 2.2) + 'People raised it</span><b class="num">' + g.why.D + '</b></div>' +
      '<div class="st"><span>' + ico('vote', 18, 2.2) + 'Villagers\' votes</span><b class="num">' + yes + ' <small>yes</small> · ' + no + ' <small>no</small></b><div class="vbar"><i style="width:' + Math.round(100 * yes / tot) + '%;background:var(--ok-600)"></i><i style="width:' + Math.round(100 * no / tot) + '%;background:#E36A60"></i></div></div>' +
      '<div class="st"><span>' + ico('venus', 18, 2.2) + 'Raised by women</span>' + (womenPct != null ? '<b class="num">' + womenPct + '%</b>' : '<p class="not-recorded">Not recorded</p>') + '</div></div>' +
      (ui.toast ? '<div id="toast" class="toast-meet" role="status">' + esc(ui.toast) + '</div>' : '') +
      (clip ? '<div class="clipbox"><button class="pl" data-act="play" data-url="' + esc(clip.url) + '" aria-label="Play a villager">' + ico('play', 28, 2.6) + '</button><div class="lb"><b>Hear a villager</b><span>Request ' + esc(clip.number) + ' · shared with consent</span></div><span style="font:600 16px/1 var(--font-num);color:rgba(255,244,224,.7)">' + (clip.duration ? Math.round(clip.duration) + 's' : '') + '</span></div>' +
        (clip.translation ? '<blockquote class="meet-quote">“' + esc(clip.translation) + '”<div>Translated · Request ' + esc(clip.number) + '</div></blockquote>' : '')
        : '<div class="clipbox"><div class="lb"><b>Hear a villager</b><span class="muted">No shared voice clip for this need.</span></div></div>') +
      '<div class="meet-decision"><span>Decision</span><span>' + ico('megaphone', 15, 2.2) + 'Spoken to villagers in their language</span></div>' +
      (g.status === 'approved' || g.status === 'in_progress'
        ? workflowHtml(g, true)
        : (S.role === 'sarpanch'
          ? '<div class="decide" style="margin-top:0">' +
            '<button class="dbtn dbtn--ok" data-act="decide" data-d="approve" data-testid="decide-approve">' + ico('check', 26, 3) + 'Approve</button>' +
            '<button class="dbtn dbtn--o" data-act="decide" data-d="inspect">' + ico('search', 22, 2.4) + 'Inspect</button>' +
            '<button class="dbtn dbtn--o" data-act="decide" data-d="defer">' + ico('clock', 22, 2.4) + 'Defer</button>' +
            '<button class="dbtn dbtn--o" data-act="decide" data-d="reject" style="color:#FFB4AB">' + ico('x', 22, 2.6) + 'Reject</button></div>'
          : '<div class="decide-note" data-testid="decide-locked">Only the sarpanch can record the Gram Sabha decision. You\'re signed in as ' + esc(S.name || 'the secretary') + '. <button type="button" data-act="logout">Sign out and sign in as padma</button>.</div>')) +
      '</section>' +
      '<aside class="rail"><h3>Agenda <span>' + items.length + '</span></h3>' + rail +
      '<div class="livevote">' + ico('megaphone', 22, 2.2) + '<div><b>Votes stay open until you decide</b><span>' + yes + ' yes · ' + no + ' no on this item</span></div></div>' +
      dictateBox('meet-note', 'Decision remark', ui.note, 'Approve. Water department will repair it by Friday.') +
      '</aside></div></div>';
    bindDictates();
    if (!ui.meetStarted) ui.meetStarted = Date.now();
  }
  function mmss(s) { return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

  /* ---------------- post update (screen 16) ---------------- */
  function renderUpdate() {
    document.body.dataset.s = '16';
    var g = ui.detail;
    if (!g) return ($app.innerHTML = shell('<p>Loading…</p>'));
    var pv = ui.preview;
    var opts = DECISIONS.map(function (d) {
      return '<button type="button" class="opt' + (ui.decision === d[0] ? ' on' : '') + '" data-act="decision" data-d="' + d[0] + '"><span class="c">' + ico(d[2], 16, 2.4) + '</span><span><b>' + esc(d[4]) + '</b><span>' + esc(d[5]) + '</span></span></button>';
    }).join('');
    var tabs = ['te', 'hi', 'en'].map(function (l) {
      return '<button type="button" class="' + (ui.previewLang === l ? 'on' : '') + '" data-act="pvlang" data-l="' + l + '">' + ({ te: 'తెలుగు', hi: 'हिंदी', en: 'English' })[l] + '</button>';
    }).join('');
    var lang = ui.previewLang || 'te';
    var said = pv ? (pv.text[lang] || '') : '…';
    $app.innerHTML = shell('<div class="d-crumb"><a href="#/group/' + g.id + '" data-act="open" data-id="' + g.id + '">' + esc(g.title.en) + '</a>' + ico('chevron-right', 14, 2) + '<span>Spoken update</span></div>' +
      '<div class="d-pagehead"><div><h1>Record a decision</h1><p>Villagers hear this in the language they used. Fixed phrases are studio recordings. A typed note is spoken when a voice key is set, otherwise it stays on screen.</p></div></div>' +
      '<div class="cols"><section class="d-card" style="overflow:auto"><div class="step"><h3><span class="n">1</span> Decision</h3><div class="opts">' + opts + '</div></div>' +
      '<div class="step"><h3><span class="n">2</span> When work starts <small>optional · spoken as a weekday</small></h3><div class="row2"><label class="field"><span style="display:block;font:600 11px/1 var(--font-text);color:var(--ink-500);letter-spacing:.04em;text-transform:uppercase;margin-bottom:6px">Work date</span><input id="work" type="date" value="' + esc(ui.workDate) + '" style="border:0;font:500 14px/1.3 var(--font-text);width:100%"></label>' +
      dictateBox('note', 'Note for the villager', ui.note, 'Approved. Water department will repair the handpump by Friday.') + '</div></div>' +
      '<div class="step"><h3><span class="n">3</span> Who hears it</h3><div class="aud"><div><span class="l">' + ico('users-round', 14, 2) + 'People</span><b class="num">' + ((pv && pv.audience && pv.audience.total) || g.why.D) + '</b><span>Raisers and voters</span></div>' +
      '<div><span class="l">' + ico('smartphone', 14, 2) + 'In the app</span><b class="num">' + ((pv && pv.audience && pv.audience.channel && pv.audience.channel.app) || '–') + '</b><span>Shows on their timeline</span></div>' +
      '<div><span class="l">' + ico('phone', 14, 2) + 'Missed-call</span><b class="num">' + ((pv && pv.audience && pv.audience.channel && pv.audience.channel.ivr) || 0) + '</b><span>Queued, not dialled in this release</span></div></div></div>' +
      '<div class="step" style="display:flex;justify-content:flex-end;gap:10px;align-items:center">' +
      (S.role === 'sarpanch' ? '' : '<p class="decide-note" data-testid="decide-locked" style="margin:0;flex:1">Only the sarpanch can record this decision. You\'re signed in as ' + esc(S.name || 'the secretary') + '.</p>') +
      '<button class="d-btn d-btn--secondary" data-act="preview">Preview</button><button class="d-btn d-btn--primary d-btn--lg" data-act="send" data-testid="send-update"' + (S.role === 'sarpanch' ? '' : ' disabled') + '>' + ico('megaphone', 16, 2.2) + 'Send spoken update</button></div></section>' +
      '<section class="d-card pv"><div class="d-card__head"><h2>What they hear</h2></div><div class="tabs">' + tabs + '</div>' +
      '<div class="phone"><div class="phone__s"><div class="phone__bar"><img src="/img/icon.svg" alt=""><b>కొండాపూర్ పంచాయతీ</b></div><div class="upd"><div class="t"><span>కొత్త</span> Sarpanch</div><p>' + esc(said) + '</p>' +
      (ui.note ? '<p style="font:500 13px/1.45 var(--font-text);color:rgba(255,244,224,.8)">' + esc(ui.note) + '</p>' : '') +
      '<div class="v-player" style="display:flex;align-items:center;gap:8px"><button class="v-play v-play--sm" data-act="hear" aria-label="Play preview" style="background:#fff;color:var(--ink-900);width:36px;height:36px;border-radius:50%">' + ico('play', 16, 2.4) + '</button><span style="font:500 12px/1 var(--font-text);color:rgba(255,244,224,.7)">Studio phrase' + (ui.note ? ' + note on screen' : '') + '</span></div></div></div></div></section></div>');
    bindInputs();
  }

  /* ---------------- review (screen 17) ---------------- */
  function renderReview() {
    document.body.dataset.s = '17';
    var r = ui.review || { counts: {}, items: [] };
    var tabs = [['needs', 'Needs a listen'], ['low', 'Low confidence'], ['flagged', 'Flagged'], ['reviewed', 'Reviewed today']].map(function (t) {
      return '<a href="#/review" class="' + (ui.reviewTab === t[0] ? 'on' : '') + '" data-act="rtab" data-t="' + t[0] + '" data-testid="rtab-' + t[0] + '">' + t[1] + '<span>' + (r.counts[t[0]] || 0) + '</span></a>';
    }).join('');
    var items = r.items || [];
    ui.reviewChecks = (ui.reviewChecks || []).filter(function (id) { return items.some(function (it) { return it.id === id; }); });
    if (!ui.reviewId || !items.some(function (it) { return it.id === ui.reviewId; })) ui.reviewId = items[0] ? items[0].id : null;
    if (ui.reviewId && ui.reviewChecks.indexOf(ui.reviewId) < 0 && ui.reviewChecks.length === 0) ui.reviewChecks = [ui.reviewId];
    var cur = items.filter(function (x) { return x.id === ui.reviewId; })[0] || null;
    var emptyCopy = { needs: 'Nothing is waiting for a listen.', low: 'No low-confidence requests in this tab.', flagged: 'Nothing is flagged.', reviewed: 'Nothing was marked reviewed today.' };
    var list = items.map(function (it) {
      var on = ui.reviewChecks.indexOf(it.id) >= 0;
      var open = cur && cur.id === it.id;
      return '<div class="qi' + (open ? ' sel' : '') + (on ? ' checked' : '') + '" data-act="ritem" data-id="' + it.id + '" data-testid="review-row" role="button" tabindex="0"><input type="checkbox" class="cb" data-act="rcheck" data-id="' + it.id + '"' + (on ? ' checked' : '') + ' aria-label="Select request ' + esc(it.number) + '"><span class="ico ico--' + esc(it.tone) + '" style="width:36px;height:36px;border-radius:10px">' + ico(it.icon, 18, 2) + '</span><span class="tx"><span class="m"><b>#' + esc(it.number) + '</b> · Ward ' + it.ward + ' · ' + esc(it.lang) + (it.object ? ' · ' + esc(it.object) : '') + '</span><p>' + esc(it.transcript || it.summary || '(no words)') + '</p><p class="en">' + esc(it.translation || '') + '</p></span><span class="conf"><span class="top"><span>Confidence</span><b>' + Math.round((it.confidence || 0) * 100) + '%</b></span><span class="d-bar"><i style="width:' + Math.round((it.confidence || 0) * 100) + '%;background:var(--terracotta-600)"></i></span></span></div>';
    }).join('') || '<p class="review-empty" data-testid="review-empty">' + esc(emptyCopy[ui.reviewTab] || 'Nothing in this queue.') + '</p>';
    var bulk = ui.reviewChecks.length > 1 ? '<div class="review-bulk" data-testid="review-bulk"><b>' + ui.reviewChecks.length + ' selected</b><button class="d-btn d-btn--sm d-btn--ok" data-act="bulk" data-m="approve">Mark reviewed</button><button class="d-btn d-btn--sm d-btn--secondary" data-act="bulk" data-m="flag">Flag</button></div>' : '';
    var panel = '';
    if (cur) {
      var objs = Object.keys(C.OBJECTS).map(function (k) { return '<option value="' + k + '"' + (cur.object === k ? ' selected' : '') + '>' + esc(C.OBJECTS[k].title.en) + '</option>'; }).join('');
      var wards = [1, 2, 3, 4].map(function (n) { return '<option value="' + n + '"' + (cur.ward === n ? ' selected' : '') + '>Ward ' + n + '</option>'; }).join('');
      var sims = (cur.similar || []).map(function (s) {
        return '<div class="mg' + (s.similar >= 70 ? ' best' : '') + '"><span class="ico ico--' + esc(s.tone) + '" style="width:32px;height:32px;border-radius:8px">' + ico(s.icon, 16, 2) + '</span><div style="flex:1"><b style="display:block;font:600 13px/1.3 var(--font-text)">' + esc(s.title.en) + '</b><span style="font:500 12px/1 var(--font-text);color:var(--ink-500)">Ward ' + s.ward + ' · ' + s.people + ' people · ' + s.similar + '% similar</span></div><button class="d-btn d-btn--sm d-btn--secondary" data-act="merge" data-testid="review-merge" data-id="' + cur.id + '" data-into="' + s.id + '">Merge</button></div>';
      }).join('') || '<p style="color:var(--ink-500);font-size:13px">No close group. Split it out, or save a category first.</p>';
      var playing = ui.playingUrl && cur.audio && ui.playingUrl === cur.audio.url;
      var play = cur.audio && cur.audio.url
        ? '<button class="d-btn d-btn--sm d-btn--secondary" data-testid="play-clip" data-act="play" data-url="' + esc(cur.audio.url) + '" data-text="' + esc(cur.transcript || cur.summary || '') + '">' + ico(playing ? 'square' : 'play', 14, 2.4) + (playing ? 'Stop' : 'Play clip') + '</button>'
        : '<button class="d-btn d-btn--sm d-btn--secondary" data-testid="play-clip" data-act="noclip" data-msg="No recording for #' + esc(cur.number) + '. This was filed as a voice note without an audio clip.">' + ico('play', 14, 2.4) + 'Play clip</button>';
      panel = '<section class="d-card panel" data-testid="review-panel"><div class="panel__hd"><b>Request #' + esc(cur.number) + '</b><span class="sp" style="flex:1"></span><span class="d-chip">' + esc(humanLabel((cur.review && cur.review.reason) || 'review')) + '</span></div>' +
        '<div class="sec"><h4>Heard as</h4><p style="margin:0;font:500 15px/1.55 var(--font-te)">' + esc(cur.transcript || cur.summary || 'No words yet. Listen, or pick a topic.') + '</p><div style="margin-top:8px">' + play + '</div>' +
        (ui.clipNote ? '<p class="review-note" data-testid="clip-note">' + esc(ui.clipNote) + '</p>' : '') + '</div>' +
        '<div class="sec"><h4>Put it in the right place</h4><div class="sel2"><label class="dd"><small>Topic</small><select id="robj" data-testid="review-topic" aria-label="Topic">' + objs + '</select></label><label class="dd"><small>Ward</small><select id="rward" data-testid="review-ward" aria-label="Ward">' + wards + '</select></label></div>' +
        '<button class="d-btn d-btn--primary" style="margin-top:10px" data-act="recat" data-testid="review-save" data-id="' + cur.id + '">Save category</button></div>' +
        '<div class="sec"><h4>Merge into</h4>' + sims + '<button class="d-btn d-btn--secondary" data-act="split" data-testid="review-split" data-id="' + cur.id + '">' + ico('split', 14, 2.2) + 'Split into its own group</button></div>' +
        '<div class="sec review-actions"><button class="d-btn d-btn--ok" data-act="mod" data-m="approve" data-testid="review-done" data-id="' + cur.id + '">Mark reviewed</button><button class="d-btn d-btn--secondary" data-act="mod" data-m="flag" data-testid="review-flag" data-id="' + cur.id + '">Flag</button><button class="d-btn d-btn--ghost" data-act="mod" data-m="hide" data-id="' + cur.id + '">Hide clip</button></div></section>';
    } else panel = '<section class="d-card panel"><p class="review-empty">Select a request to review it.</p></section>';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Review queue</h1><p>Sarpanch and secretary can both clear this queue. J and K move, R marks reviewed, F flags. One person still counts once after a merge.</p></div></div><div class="tabs">' + tabs + '</div>' + bulk + '<div class="cols"><section class="d-card q">' + list + '</section>' + panel + '</div>');
  }

  /* ---------------- impact + settings ---------------- */
  function renderImpact() {
    document.body.dataset.s = '13';
    var s = ui.summary || { inclusion: {}, wards: [] };
    var inc = s.inclusion || {};
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Impact & inclusion</h1><p>Shown beside the ranking. These numbers never change the score.</p></div><span class="d-chip">Sample · last 30 days</span></div>' +
      '<div class="d-kpis">' + kpi('users-round', 'People heard', s.peopleHeard || 0, '30 days', 'Distinct phones') + kpi('venus', 'Women', (inc.women || 0) + '%', 'of known', 'Target 50% is a marker, not a weight') + kpi('ear', "Can't read", (inc.cantRead || 0) + '%', 'self-reported', 'Optional, never required') + kpi('phone', 'Missed call', (inc.ivr || 0) + '%', 'of voices', 'Basic-phone share') + '</div>' +
      '<section class="d-card" style="padding:8px 8px 16px"><div class="inc">' + incRow('Women', inc.women, 'var(--clay-500)', 50) + incRow("Can't read", inc.cantRead, 'var(--info-600)') + incRow('Aged 60+', inc.aged60, 'var(--t-pension)') + incRow('Via missed call', inc.ivr, 'var(--ok-600)') + '</div><div class="note">' + ico('shield-check', 14, 2) + 'Groups under 5 people are not broken down.</div></section>');
  }
  function applyLook(a) {
    if (!a) return;
    var theme = a.theme || 'system';
    if (theme !== 'light' && theme !== 'dark') theme = 'system';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('vgs-theme', theme); } catch (e) {}
    document.documentElement.dataset.text = a.textSize || 'md';
    document.documentElement.dataset.contrast = a.contrast ? 'high' : 'off';
  }
  function setField(label, control, help) {
    return '<label class="set-field"><span>' + label + '</span>' + control + (help ? '<small>' + help + '</small>' : '') + '</label>';
  }
  function renderSettings() {
    document.body.dataset.s = '20';
    var pack = ui.settings;
    if (!pack) {
      $app.innerHTML = shell('<div class="d-pagehead"><h1>Settings</h1></div><p>Loading…</p>');
      api('/api/admin/settings').then(function (r) { ui.settings = r; applyLook(r.settings.appearance); render(); });
      return;
    }
    var s = pack.settings, g = pack.gp, role = S.role;
    var nav = [['profile', 'Panchayat'], ['voice', 'Languages and voice'], ['ranking', 'Ranking'], ['verification', 'Verification'], ['notifications', 'Notifications'], ['security', 'Staff and security'], ['appearance', 'Appearance'], ['data', 'Data']];
    var lock = function (who) { return '<span class="set-lock">' + who + ' only</span>'; };
    var wards = (g.wards || []).map(function (w) {
      return setField('Ward ' + w.n, '<input name="ward-' + w.n + '" value="' + esc(w.en || '') + '">');
    }).join('');
    var reasons = (s.verification.reasons || []).join('\n');
    var staff = (pack.staff || []).map(function (p) { return '<li><b>' + esc(p.name) + '</b> <span>' + esc(p.username) + ' · ' + esc(p.role) + '</span></li>'; }).join('');
    var on = function (k) { return (s.notifications.on || []).indexOf(k) >= 0 ? ' checked' : ''; };
    var body = '<div class="settings" data-testid="settings"><nav class="settings-nav">' + nav.map(function (n) {
      return '<a href="#set-' + n[0] + '">' + n[1] + '</a>';
    }).join('') + '</nav><form id="settings-form" class="settings-main">' +
      '<section class="set-card" id="set-profile"><h2>Panchayat profile</h2><p class="desc">Shown on the villager app and the meeting screen. Both roles can edit this.</p><div class="set-grid">' +
      setField('Name', '<input name="nameEn" value="' + esc(g.nameEn || '') + '">') +
      setField('District', '<input name="district" value="' + esc(g.district || '') + '">') +
      setField('State', '<input name="state" value="' + esc(g.state || '') + '">') +
      setField('Office', '<input name="officeEn" value="' + esc(g.officeEn || '') + '">') +
      setField('Gram Sabha date', '<input name="meetingDate" type="date" value="' + esc(g.meetingDate || '') + '">') +
      setField('Gram Sabha time', '<input name="meetingTime" value="' + esc(g.meetingTime || '') + '">') +
      wards + '</div></section>' +
      '<section class="set-card" id="set-voice"><h2>Languages and voice</h2><p class="desc">Default language for new villagers. Voice provider: <b>' + esc(pack.voiceProvider) + '</b>. Keys stay on the server.</p><div class="set-grid">' +
      setField('Default language', '<select name="defaultLang">' + ['te', 'hi', 'en'].map(function (l) { return '<option value="' + l + '"' + (s.voice.defaultLang === l ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select>') +
      setField('Voice speed', '<input name="speed" type="range" min="0.8" max="1.4" step="0.1" value="' + s.voice.speed + '">', '1 is normal. Applies to playback.') +
      '<label class="set-check"><input name="aiVoice" type="checkbox"' + (s.voice.aiVoice ? ' checked' : '') + '> Use AI voice when Sarvam is configured</label>' +
      '<label class="set-check"><input name="lang-te" type="checkbox"' + (s.voice.enabled.indexOf('te') >= 0 ? ' checked' : '') + '> Telugu</label>' +
      '<label class="set-check"><input name="lang-hi" type="checkbox"' + (s.voice.enabled.indexOf('hi') >= 0 ? ' checked' : '') + '> Hindi</label>' +
      '<label class="set-check"><input name="lang-en" type="checkbox"' + (s.voice.enabled.indexOf('en') >= 0 ? ' checked' : '') + '> English</label>' +
      '</div></section>' +
      '<section class="set-card" id="set-ranking"><h2>Ranking ' + lock('Sarpanch') + '</h2><p class="desc">Score = (people + ½ × net yes) × urgency × recency. Defaults reproduce 68.4 for the handpump.</p><div class="set-grid"' + (role === 'sarpanch' ? '' : ' data-locked="1"') + '>' +
      setField('Low urgency', '<input name="urgLow" type="number" min="0.5" max="3" step="0.1" value="' + s.ranking.urgency.low + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      setField('Medium', '<input name="urgMed" type="number" min="0.5" max="3" step="0.1" value="' + s.ranking.urgency.medium + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      setField('High', '<input name="urgHigh" type="number" min="0.5" max="3" step="0.1" value="' + s.ranking.urgency.high + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      setField('Recency window (days)', '<input name="recencyDays" type="number" min="1" max="30" value="' + s.ranking.recencyDays + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      setField('Recency boost', '<input name="recencyBoost" type="number" min="1" max="2" step="0.1" value="' + s.ranking.recencyBoost + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      setField('Minimum yes votes for the agenda', '<input name="minVotes" type="number" min="0" max="100" value="' + s.ranking.minVotesForAgenda + '"' + (role === 'sarpanch' ? '' : ' disabled') + '>') +
      '<label class="set-check"><input name="showUnverified" type="checkbox"' + (s.ranking.showUnverifiedVotes ? ' checked' : '') + (role === 'sarpanch' ? '' : ' disabled') + '> Show unverified votes in the score</label>' +
      '</div></section>' +
      '<section class="set-card" id="set-verification"><h2>Verification</h2><p class="desc">When auto-verify is on, a phone and ward on the roll is verified at sign-in.</p>' +
      '<label class="set-check"><input name="autoVerify" type="checkbox"' + (s.verification.autoVerify ? ' checked' : '') + '> Auto-verify when the roll matches</label>' +
      setField('Required', '<input value="Name, ward, and house number or voter ID" disabled>', 'These stay required.') +
      setField('Rejection reasons', '<textarea name="reasons" rows="4">' + esc(reasons) + '</textarea>', 'One reason per line. Shown when a claim is rejected.') +
      '</section>' +
      '<section class="set-card" id="set-notifications"><h2>Notifications</h2><p class="desc">SMS is ' + (pack.smsConfigured ? 'configured' : 'not configured') + '. Spoken updates still appear on the villager timeline when they are on.</p>' +
      '<label class="set-check"><input name="spoken" type="checkbox"' + (s.notifications.spoken ? ' checked' : '') + '> Spoken updates</label>' +
      '<label class="set-check"><input name="sms" type="checkbox"' + (s.notifications.sms ? ' checked' : '') + (pack.smsConfigured ? '' : ' disabled') + '> SMS' + (pack.smsConfigured ? '' : ' (not configured)') + '</label>' +
      '<div class="set-grid">' + ['approved', 'in_progress', 'done', 'rejected', 'received'].map(function (k) {
        return '<label class="set-check"><input name="note-' + k + '" type="checkbox"' + on(k) + '> Notify on ' + k.replace('_', ' ') + '</label>';
      }).join('') + '</div></section>' +
      '<section class="set-card" id="set-security"><h2>Staff and security</h2><p class="desc">Change your own password. Adding a staff account is secretary-only.</p><ul class="staff-list">' + staff + '</ul><div class="set-grid">' +
      setField('Current password', '<input name="pwCurrent" type="password" autocomplete="current-password">') +
      setField('New password', '<input name="pwNext" type="password" autocomplete="new-password">', 'At least 8 characters.') +
      setField('Session timeout (hours)', '<input name="sessionHours" type="number" min="1" max="72" value="' + s.security.sessionHours + '">') +
      '</div><div class="flow__actions"><button type="button" class="d-btn d-btn--secondary" data-act="change-password">Change password</button>' +
      (role === 'sarpanch' ? '<button type="button" class="d-btn d-btn--secondary" data-act="revoke-sessions">Sign out of all devices</button>' : '<p class="desc">Signing every staff member out is sarpanch-only.</p>') + '</div>' +
      (role === 'secretary' ? '<h3 class="set-sub">Add staff ' + lock('Secretary') + '</h3><div class="set-grid">' + setField('Name', '<input name="staffName">') + setField('Username', '<input name="staffUser">') + setField('Role', '<select name="staffRole"><option value="secretary">Secretary</option><option value="sarpanch">Sarpanch</option></select>') + setField('Password', '<input name="staffPass" type="password">') + '</div><button type="button" class="d-btn d-btn--primary" data-act="add-staff">Add staff</button>' : '<p class="desc">Adding staff is secretary-only.</p>') +
      '</section>' +
      '<section class="set-card" id="set-appearance"><h2>Appearance</h2><p class="desc">System follows this phone. Light stays light even in Night mode. Saved with the panchayat settings.</p><div class="set-grid">' +
      '<div class="set-field"><span>Theme</span><div class="theme-seg" role="radiogroup" aria-label="Theme">' +
      [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) {
        return '<label><input type="radio" name="theme" value="' + t[0] + '"' + (s.appearance.theme === t[0] ? ' checked' : '') + '>' + t[1] + '</label>';
      }).join('') + '</div></div>' +
      setField('Text size', '<select name="textSize">' + [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']].map(function (t) { return '<option value="' + t[0] + '"' + (s.appearance.textSize === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>') +
      '<label class="set-check"><input name="contrast" type="checkbox"' + (s.appearance.contrast ? ' checked' : '') + '> High contrast</label></div></section>' +
      '<section class="set-card" id="set-data"><h2>Data</h2><p class="desc">Export is secretary-only for full numbers. Reset is available in demo mode and needs a confirm.</p><div class="flow__actions">' +
      '<button type="button" class="d-btn d-btn--secondary" data-act="usercsv">Export users CSV</button>' +
      '<button type="button" class="d-btn d-btn--secondary" data-act="csv">Export requests CSV</button>' +
      '<button type="button" class="d-btn d-btn--secondary" data-act="nav" data-v="users">Audit log</button>' +
      '<button type="button" class="d-btn d-btn--danger" data-act="reset" data-confirm="1">Reset demo data</button>' +
      '</div></section></form></div>' +
      '<div class="savebar" data-dirty="' + (ui.settingsDirty ? 'true' : 'false') + '" data-testid="savebar"><span>' + (ui.settingsDirty ? 'Unsaved changes' : 'All changes saved') + '</span><button class="d-btn d-btn--primary" data-act="save-settings" data-testid="save-settings"' + (ui.settingsDirty ? '' : ' disabled') + '>Save</button></div>';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Settings</h1><p>Signed in as ' + esc(S.name || '') + ' · ' + esc(role || '') + '.</p></div></div>' + body);
    var form = document.getElementById('settings-form');
    function markDirty() {
      ui.settingsDirty = true;
      var bar = document.querySelector('.savebar');
      if (bar) { bar.dataset.dirty = 'true'; bar.querySelector('span').textContent = 'Unsaved changes'; var b = bar.querySelector('button'); if (b) b.disabled = false; }
    }
    if (form) {
      form.addEventListener('submit', function (e) { e.preventDefault(); saveSettings(); });
      form.addEventListener('input', markDirty);
      form.addEventListener('change', markDirty);
    }
    if (form && window.matchMedia && matchMedia('(max-width: 800px)').matches) {
      form.querySelectorAll('.set-card').forEach(function (sec, i) {
        var d = document.createElement('details');
        d.className = 'set-card';
        d.id = sec.id;
        d.open = i === 0;
        var sum = document.createElement('summary');
        var h = sec.querySelector('h2');
        if (h) sum.appendChild(h);
        d.appendChild(sum);
        while (sec.firstChild) d.appendChild(sec.firstChild);
        sec.replaceWith(d);
      });
    }
  }
  function renderUpdates() {
    document.body.dataset.s = '13';
    var rows = (ui.updates || []).map(function (u) {
      return '<tr><td style="padding-left:16px">' + esc((u.groupTitle && u.groupTitle.en) || '') + '<div style="color:var(--ink-500);font-size:12px">Ward ' + esc(u.ward) + ' · ' + esc(u.template) + '</div></td><td>' + esc(u.text) + (u.note ? '<div style="color:var(--ink-500)">' + esc(u.note) + '</div>' : '') + '</td><td>' + esc(u.author) + '<div style="color:var(--ink-500);font-size:12px">' + esc((u.ts || '').slice(0, 16).replace('T', ' ')) + '</div></td><td>' + (u.audience || 0) + '</td></tr>';
    }).join('') || '<tr><td style="padding:20px">No spoken updates yet.</td></tr>';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Spoken updates</h1><p>What villagers can hear on their request timeline.</p></div></div><section class="d-card"><table class="d-table"><thead><tr><th style="padding-left:16px">Need</th><th>They hear</th><th>From</th><th>People</th></tr></thead><tbody>' + rows + '</tbody></table></section>');
  }

  function bindInputs() {
    var n = document.getElementById('note');
    var w = document.getElementById('work');
    if (n) n.addEventListener('input', function () { ui.note = n.value; });
    bindDictates();
    if (w) w.addEventListener('change', function () { ui.workDate = w.value; loadPreview(); });
    var q = document.getElementById('q');
    if (q && ui.view !== 'needs') q.addEventListener('input', function () { ui.q = q.value; });
  }

  function pipeHtml(g) {
    var stages = (g.pipeline && g.pipeline.stages) || [];
    var cur = g.pipeline && g.pipeline.current;
    var idx = 0;
    stages.forEach(function (s, i) { if (s.key === cur) idx = i; });
    var label = (stages[idx] && stages[idx].label) || '';
    return '<div class="pipe" data-testid="pipeline-compact">' + stages.map(function (s) { return '<span class="' + (s.key === cur ? 'now' : s.on ? 'on' : '') + '">' + esc(s.label) + '</span>'; }).join('<i></i>') + '<b class="pipe-now">' + esc(label) + ' · ' + (idx + 1) + ' of ' + stages.length + '</b></div>';
  }
  function stepperHtml(g) {
    var stages = (g.pipeline && g.pipeline.stages) || [];
    var cur = g.pipeline && g.pipeline.current;
    return '<ol class="stepper" data-testid="pipeline">' + stages.map(function (s, i) {
      var cls = s.key === cur ? 'is-now' : s.on ? 'is-done' : 'is-next';
      var mark = s.on && s.key !== cur ? '✓' : String(i + 1);
      return '<li class="' + cls + '"><b aria-hidden="true">' + mark + '</b><span>' + esc(s.label) + '</span></li>';
    }).join('') + '</ol>';
  }
  function workflowHtml(g, dark) {
    var p = g.pipeline || {};
    var next = p.next;
    var fields = '';
    if (next && next.stage === 'in_progress') {
      fields = '<div class="flow__fields"><label class="flow-field"><span>Who is doing the work</span><input id="work-who" data-testid="work-who" placeholder="Contractor or ward member" value="' + esc((g.work && g.work.assignee) || '') + '"></label>' +
        '<label class="flow-field"><span>Expected date</span><input id="work-date" data-testid="work-date" type="date" value="' + esc((g.work && g.work.expected) || '') + '"></label></div>';
    } else if (next && next.stage === 'done') {
      fields = '<div class="flow__fields"><label class="flow-field"><span>Note</span><input id="work-note" data-testid="work-note" placeholder="What was finished"></label>' +
        '<label class="flow-field"><span>Photo proof</span><input id="work-photo" data-testid="work-photo" type="file" accept="image/*"></label></div>';
    }
    var primary = next
      ? '<button class="btn-step btn-step--primary" data-act="stage" data-stage="' + next.stage + '" data-id="' + g.id + '" data-testid="next-step">' + esc(next.label) + '</button>'
      : (g.status === 'done' ? '<span class="d-chip d-chip--ok">Done</span>' : '<span class="flow__wait">Approve this in meeting mode. Then Start work appears here.</span>');
    var back = p.back ? '<button class="btn-step btn-step--ghost" data-act="stage" data-stage="back" data-id="' + g.id + '">Move back</button>' : '';
    var reject = p.canReject ? '<button class="btn-step btn-step--danger" data-act="stage" data-stage="reject" data-id="' + g.id + '">Reject</button>' : '';
    return '<section class="flow' + (dark ? ' flow--dark' : '') + '" data-testid="workflow">' + stepperHtml(g) +
      '<p class="flow__who">Sarpanch and secretary can move these steps. People who raised it, and people who voted, hear each change.</p>' +
      fields + '<div class="flow__actions">' + primary + back + reject + '</div></section>';
  }
  function renderUsers() {
    document.body.dataset.s = '19';
    var data = ui.users || { users: [], audit: [], pending: 0 };
    var wards = ['', '1', '2', '3', '4'].map(function (w) {
      return '<button type="button" class="' + (String(ui.userWard || '') === w ? 'on' : '') + '" data-act="uward" data-w="' + w + '">' + (w ? 'Ward ' + w : 'All wards') + '</button>';
    }).join('');
    var statuses = [['', 'All'], ['pending', 'Pending'], ['verified', 'Verified'], ['rejected', 'Rejected'], ['none', 'Not on roll']];
    var rows = (data.users || []).slice(0, 80).map(function (u) {
      var actions = u.verification === 'pending' ? '<span class="u-actions"><button class="d-btn d-btn--sm d-btn--primary" data-act="approve" data-id="' + u.id + '">Approve</button><button class="d-btn d-btn--sm d-btn--secondary" data-act="reject" data-id="' + u.id + '">Reject</button></span>' : '';
      var pill = u.verification === 'verified' ? 'ok' : u.verification === 'rejected' ? 'no' : u.verification === 'pending' ? 'pending' : 'none';
      return '<tr><td>' + esc(u.name) + '</td><td class="num">' + esc(u.phone) + '</td><td>W' + esc(u.ward || '–') + '</td><td><span class="d-chip d-chip--' + pill + '" data-testid="user-status">' + esc(humanLabel(u.verification) || 'Not on roll') + '</span>' +
        (u.verification === 'rejected' && u.verifyReason ? '<div class="meta">' + esc(u.verifyReason) + '</div>' : '') + '</td><td>' + ago(u.createdAt) + '</td><td>' + u.requests + '</td><td>' + u.votes + '</td><td>' + actions + '</td></tr>';
    }).join('') || '<tr><td colspan="8" style="padding:20px">No users match.</td></tr>';
    var audit = (data.audit || []).slice(0, 8).map(function (a) {
      return '<div style="padding:6px 0;border-top:1px solid var(--line);font:500 13px/1.4 var(--font-text)"><b>' + esc(humanLabel(a.action)) + '</b> · ' + esc(a.actor) + (a.detail && a.detail.reason ? ' · ' + esc(humanLabel(a.detail.reason)) : '') + '</div>';
    }).join('');
    var f = ui.roll || {};
    var fe = ui.rollErr || {};
    function rollField(id, label, control, help) {
      return '<label class="roll-field" for="' + id + '"><span>' + label + '</span>' + control +
        (help ? '<small>' + help + '</small>' : '') + '<em class="roll-err">' + esc(fe[id] || '') + '</em></label>';
    }
    var wardOpts = [1, 2, 3, 4].map(function (n) { return '<option value="' + n + '"' + (String(f.ward) === String(n) ? ' selected' : '') + '>Ward ' + n + '</option>'; }).join('');
    var drawer = ui.addOpen ? '<div class="roll-drawer" data-testid="add-resident-panel"><button class="roll-backdrop" data-act="close-add" aria-label="Close"></button>' +
      '<section class="roll-card" role="dialog" aria-labelledby="add-resident-title"><div class="roll-card__head"><div><h2 id="add-resident-title">Add a resident</h2><p>They are verified as soon as this phone and ward are on the roll. A matching sign-in can raise a need and vote.</p></div>' +
      '<button class="d-btn d-btn--secondary" data-act="close-add" aria-label="Close">' + ico('x', 16, 2.2) + '</button></div>' +
      (fe.form ? '<p class="roll-banner">' + esc(fe.form) + '</p>' : '') +
      '<div class="roll-grid">' +
      rollField('r-name', 'Full name', '<input id="r-name" data-testid="roll-name" autocomplete="name" value="' + esc(f.name || '') + '" placeholder="Saritha">', '') +
      rollField('r-phone', 'Mobile number', '<input id="r-phone" data-testid="roll-phone" inputmode="numeric" maxlength="10" value="' + esc(f.phone || '') + '" placeholder="9800002101">', '10 digits. Use a demo number, not a real one.') +
      rollField('r-ward', 'Ward', '<select id="r-ward" data-testid="roll-ward">' + wardOpts + '</select>', 'Must match the ward they live in.') +
      rollField('r-house', 'House number', '<input id="r-house" data-testid="roll-house" value="' + esc(f.house || '') + '" placeholder="1-14">', '') +
      rollField('r-voter', 'Voter ID', '<input id="r-voter" data-testid="roll-voter" value="' + esc(f.voter || '') + '" placeholder="TS12101">', 'House number or voter ID. Either one is enough.') +
      rollField('r-aadhaar', 'Aadhaar, last 4', '<input id="r-aadhaar" data-testid="roll-aadhaar" inputmode="numeric" maxlength="4" value="' + esc(f.aadhaar || '') + '" placeholder="4812">', 'Optional. Never type the full 12-digit number.') +
      '</div><div class="roll-actions"><label class="d-btn d-btn--secondary">Upload CSV<input type="file" accept=".csv,text/csv" data-testid="roll-file" hidden></label>' +
      '<span class="sp"></span><button class="d-btn d-btn--secondary" data-act="close-add">Cancel</button>' +
      '<button class="d-btn d-btn--primary" data-act="addroll" data-testid="add-roll">Add resident</button></div>' +
      '<p class="roll-foot"><a href="/api/admin/residents/template.csv">Download the CSV template</a></p></section></div>' : '';
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Users</h1><p>Ward roll and sign-ins. ' + (S.role === 'secretary' ? 'Full phone numbers are visible to the secretary and written to the audit log.' : 'Phone numbers are masked for the sarpanch.') + '</p></div><span class="sp"></span>' +
      '<button class="d-btn d-btn--secondary" data-act="usercsv">' + ico('download', 16, 2.2) + 'Export users</button>' +
      '<button class="d-btn d-btn--primary" data-act="open-add" data-testid="open-add-resident">' + ico('plus', 16, 2.2) + 'Add resident</button></div>' +
      '<div class="filters"><div class="wards">' + wards + '</div>' +
      statuses.map(function (st) { return '<button type="button" class="d-filter' + (String(ui.userStatus || '') === st[0] ? ' on' : '') + '" data-act="ustatus" data-s="' + st[0] + '">' + st[1] + '</button>'; }).join('') +
      '<input id="uq" data-testid="user-search" placeholder="Search name or phone" value="' + esc(ui.userQ || '') + '"></div>' +
      '<div class="grid users-grid"><section class="d-card" style="overflow:auto"><table class="d-table t" data-testid="users-table"><thead><tr><th>Name</th><th>Phone</th><th>Ward</th><th>Status</th><th>Signed up</th><th>Requests</th><th>Votes</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></section>' +
      '<aside><section class="d-card audit-card"><h2>Audit</h2>' + (audit || '<p>No verification events yet.</p>') + '</section></aside></div>' + drawer);
    var q = document.getElementById('uq');
    if (q) q.addEventListener('input', function () { ui.userQ = q.value; clearTimeout(ui._uqt); ui._uqt = setTimeout(function () { loadUsers().then(render); }, 200); });
    if (ui.addOpen) { var nameEl = document.getElementById('r-name'); if (nameEl) nameEl.focus(); }
    var file = document.querySelector('[data-testid=roll-file]');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      f.text().then(function (csv) { return api('/api/admin/residents/upload', { body: { csv: csv } }); }).then(function (r) { toast('Roll updated. ' + r.added + ' rows.'); loadUsers().then(render); }).catch(function (e) { toast(e.message); });
    });
  }
  function renderBriefing() {
    document.body.dataset.s = '13';
    var asks = [
      ['Read the top 3 village issues', 'Top 3 issues'],
      ['What promises are overdue?', 'Overdue promises'],
      ['Summary for Ward 2', 'Ward 2'],
    ];
    var chips = asks.map(function (a) {
      return '<button type="button" class="d-btn d-btn--secondary brief-ask" data-act="brief-ask" data-q="' + esc(a[0]) + '">' + esc(a[1]) + '</button>';
    }).join('');
    var card = '<section class="d-card brief-empty" data-testid="brief-empty"><span class="brief-empty__orb" aria-hidden="true">' + ico('audio-lines', 28, 2.2) + '</span><div><h2>Ask about your village, out loud</h2><p>Tap the mic and speak in Telugu, Hindi, or English, or tap a prompt above. You get one spoken sentence, then the list. Answers come only from this village&rsquo;s requests and promises.</p><ul><li>&ldquo;Top 3 issues&rdquo;</li><li>&ldquo;Ward 2 lo samasyalu enti?&rdquo;</li><li>&ldquo;Which promises are late?&rdquo;</li></ul></div></section>';
    if (ui.brief) {
      var items = (ui.brief.items || []).map(function (it, i) {
        var title = it.title || '';
        var badge = it.urgency ? '<span class="d-chip d-chip--' + (it.urgency === 'high' ? 'high' : 'med') + '">' + esc(humanLabel(it.urgency)) + '</span>' : (it.state ? '<span class="d-chip d-chip--' + (it.state === 'overdue' ? 'no' : 'ok') + '">' + esc(humanLabel(it.state)) + '</span>' : '');
        var meta = it.people != null
          ? ('Ward ' + it.ward + ' · ' + it.people + ' people · score ' + it.score)
          : ((it.lead || 'Panchayat') + (it.due ? ' · due ' + prettyDate(it.due) : '') + (it.daysOverdue ? ' · ' + it.daysOverdue + ' days late' : ''));
        return '<article class="brief-item"><b>' + esc(it.rank || (i + 1)) + '</b><div><strong>' + esc(title) + '</strong><span>' + esc(meta) + '</span></div>' + badge + '</article>';
      }).join('');
      card = '<section class="d-card brief-card" data-testid="brief-card"><header class="brief-card__head"><h2>' + esc(ui.brief.title) + '</h2>' +
        '<button type="button" class="listen-btn" data-act="brief-hear" data-testid="brief-hear" aria-label="Listen">' + ico('volume-2', 16, 2.2) + '<span>Listen</span><i class="eq" aria-hidden="true"></i><i class="eq" aria-hidden="true"></i><i class="eq" aria-hidden="true"></i></button></header>' +
        '<p class="said">' + esc(ui.brief.spoken) + '</p>' + items + '</section>';
    }
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Voice briefing</h1><p>Ask out loud, or tap a prompt. The answer is one sentence, then the list. Listen sits on the card.</p></div></div>' +
      '<div class="brief-asks" data-testid="brief-asks">' + chips + '</div>' +
      '<form class="cmdbar" data-testid="brief-command"><button type="button" class="cmdbar__mic" data-act="brief-mic" aria-label="Speak a question">' + ico('mic', 18, 2.2) + '</button>' +
      '<input id="brief-q" type="text" placeholder="Ask in Telugu, Hindi, or English" value="' + esc(ui.briefQuery || '') + '" autocomplete="off">' +
      '<button type="button" class="d-btn d-btn--primary" data-act="brief-send" data-testid="brief-send">Ask</button></form>' + card);
  }

  function renderMandal() {
    document.body.dataset.s = '13';
    var m = ui.mandal || { villages: [], heat: [], totals: {}, banner: '' };
    var totals = m.totals || {};
    var heatTotal = (m.heat || []).reduce(function (n, h) { return n + (h.count || 0); }, 0) || 1;
    var heatIcons = { water: 'droplet', roads: 'map-pin', sanitation: 'trash-2', power: 'zap' };
    var heat = (m.heat || []).map(function (h) {
      var pct = Math.round(((h.count || 0) / heatTotal) * 100);
      return '<div class="heat-cell"><span class="heat-ico">' + ico(heatIcons[h.key] || 'landmark', 16, 2) + '</span><span>' + esc(h.label) + '</span><b>' + esc(h.count) + '</b><small>' + pct + '% of these needs</small><span class="bar"><i style="width:' + Math.max(6, h.share || 0) + '%"></i></span></div>';
    }).join('');
    var cards = (m.villages || []).map(function (v) {
      var topics = v.topics || {};
      return '<article class="d-card mandal-card' + (v.live ? ' is-live' : '') + '" data-testid="mandal-' + esc(v.id) + '"><header><b>' + esc(v.name) + '</b><span class="kind' + (v.live ? ' kind--live' : '') + '">' + (v.live ? 'Live village' : 'Sample') + '</span></header>' +
        '<p class="statline">' + esc(v.voices) + ' voices · ' + esc(v.open) + ' open · ' + esc(v.resolved) + ' done · ' + esc(v.overdue) + ' overdue</p>' +
        '<div class="res"><span>' + esc(v.resolution) + '% resolved</span><span class="bar"><i style="width:' + Math.max(0, v.resolution || 0) + '%"></i></span></div>' +
        '<ul><li>Water ' + esc(topics.water || 0) + '</li><li>Roads ' + esc(topics.roads || 0) + '</li><li>Sanitation ' + esc(topics.sanitation || 0) + '</li><li>Power ' + esc(topics.power || 0) + '</li></ul></article>';
    }).join('');
    $app.innerHTML = shell('<div class="d-pagehead"><div><h1>Mandal overview</h1><p>' + esc(totals.villages || 0) + ' panchayats · ' + esc(totals.voices || 0) + ' voices · ' + esc(totals.open || 0) + ' open needs · ' + esc(totals.overdue || 0) + ' overdue promises</p>' +
      '<p class="mandal-note" data-testid="mandal-banner">' + esc(m.banner || '') + '</p></div></div>' +
      '<div class="heat" data-testid="mandal-heat">' + heat + '</div>' +
      '<div class="mandal-grid">' + cards + '</div>');
  }

  function demoDrawer() {
    if (!ui.demoOpen) return '';
    var lines = [['te', 'Telugu'], ['hi', 'Hindi'], ['hinglish', 'Hinglish'], ['tenglish', 'Tenglish'], ['en', 'English']].map(function (l) {
      return '<button type="button" class="d-btn d-btn--secondary" data-act="demo-line" data-id="' + l[0] + '">' + esc(l[1]) + '</button>';
    }).join('');
    var result = '';
    var shown = ui.demoResult;
    if (shown && shown.understanding) {
      var u = shown.understanding;
      var sim = (shown.similar || [])[0];
      result = '<section class="demo-result" data-testid="demo-result"><h3>How we understood this</h3><p class="said">' + esc(shown.transcript) + '</p>' +
        '<dl><div><dt>Language</dt><dd>' + esc(u.language && u.language.label) + '</dd></div>' +
        '<div><dt>Category</dt><dd>' + esc(u.category && u.category.title && u.category.title.en) + '</dd></div>' +
        '<div><dt>Place</dt><dd>' + esc(u.location && u.location.label) + '</dd></div>' +
        '<div><dt>Urgency lens</dt><dd>' + esc(u.priority && u.priority.formula) + '</dd></div>' +
        '<div><dt>Engine</dt><dd>' + esc(u.engine && u.engine.label) + '</dd></div></dl>' +
        (sim ? '<p class="demo-sim">Matches ' + esc(sim.title && sim.title.en) + ' · Ward ' + esc(sim.ward) + ' · ' + esc(sim.people) + ' people</p><button type="button" class="d-btn d-btn--primary" data-act="demo-support">Add support to that need</button>' : '<p class="demo-sim">No open need in this ward is close enough to join.</p>') +
        '<button type="button" class="d-btn d-btn--secondary" data-act="demo-file">File as a separate request</button></section>';
    }
    return '<aside class="demo-drawer" data-testid="demo-drawer"><div class="demo-drawer__top"><b>Demo tools</b><button type="button" data-act="demo-tools" aria-label="Close demo tools">' + ico('x', 18, 2.4) + '</button></div>' +
      '<p>Tap a sample line. It runs the offline understanding, including mixed language, the urgency lens, and a similar open need. Reset puts Kondapur back. Only the sarpanch can reset.</p>' +
      '<div class="brief-asks">' + lines + '</div>' + result +
      '<button type="button" class="d-btn d-btn--danger" data-act="demo-reset" data-testid="demo-reset">Reset demo village</button></aside>';
  }

  function hearBrief(text) {
    var line = String(text || '').slice(0, 500);
    if (!line) return;
    var btn = document.querySelector('[data-testid=brief-hear]');
    if (btn) btn.classList.add('is-playing');
    var stopBars = function () { if (btn) btn.classList.remove('is-playing'); };
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2500);
    fetch('/api/tts?lang=en&text=' + encodeURIComponent(line.slice(0, 280)), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('no-tts');
      return r.blob();
    }).then(function (blob) {
      var audio = new Audio(URL.createObjectURL(blob));
      audio.play().catch(function () { hearLocal(line); });
    }).catch(function () {
      clearTimeout(timer);
      hearLocal(line);
    });
  }
  function hearLocal(line) {
    var synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance !== 'function') return;
    try {
      var utter = new SpeechSynthesisUtterance(line);
      utter.lang = 'en-IN';
      utter.rate = 0.96;
      synth.cancel();
      synth.speak(utter);
    } catch (e) { /* the card already shows the words */ }
  }
  function askBrief(text) {
    ui.briefQuery = text || '';
    api('/api/admin/briefing', { body: { text: ui.briefQuery } }).then(function (r) {
      ui.brief = r;
      if (ui.view !== 'briefing') ui.view = 'briefing';
      render();
      hearBrief(r.spoken);
    }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
  }

  var lastView = null, enterTimer = 0;
  function render() {
    if (!S.authed) return renderLogin();
    var map = { needs: renderDash, group: renderGroup, agenda: renderAgenda, meeting: renderMeeting, update: renderUpdate, review: renderReview, impact: renderImpact, settings: renderSettings, updates: renderUpdates, users: renderUsers, promises: renderPromises, sheet: renderSheet, briefing: renderBriefing, mandal: renderMandal };
    (map[ui.view] || renderDash)();
    if (ui.view !== lastView) {
      lastView = ui.view;
      $app.classList.remove('is-entering'); void $app.offsetWidth; $app.classList.add('is-entering');
      clearTimeout(enterTimer); enterTimer = setTimeout(function () { $app.classList.remove('is-entering'); }, 900);
    }
    var h = document.querySelector('h1');
    if (h && !ui.addOpen) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  /* ---------------- data ---------------- */
  function loadGroups() {
    var qs = new URLSearchParams();
    if (ui.ward) qs.set('ward', ui.ward);
    if (ui.topic) qs.set('topic', ui.topic);
    if (ui.status) qs.set('status', ui.status);
    if (ui.q) qs.set('q', ui.q);
    return api('/api/admin/groups?' + qs.toString()).then(function (r) { ui.groups = r.groups; ui.rev = r.rev; ui.updatedAt = Date.now(); });
  }
  function loadAgenda() { return api('/api/admin/agenda').then(function (r) { ui.agenda = r; }); }
  function loadDetail() {
    if (!ui.groupId) return Promise.resolve();
    return api('/api/admin/groups/' + ui.groupId).then(function (g) { ui.detail = g; if (!g.who) g.who = {}; });
  }
  function loadReview() { return api('/api/admin/review?tab=' + ui.reviewTab).then(function (r) { ui.review = r; }); }
  function loadUpdates() { return api('/api/admin/updates').then(function (r) { ui.updates = r.updates; }); }
  function loadUsers() {
    var qs = new URLSearchParams();
    if (ui.userQ) qs.set('q', ui.userQ);
    if (ui.userWard) qs.set('ward', ui.userWard);
    if (ui.userStatus) qs.set('status', ui.userStatus);
    return api('/api/admin/users?' + qs.toString()).then(function (r) { ui.users = r; });
  }
  function loadPreview() {
    if (!ui.groupId) return Promise.resolve();
    var d = DECISIONS.filter(function (x) { return x[0] === ui.decision; })[0];
    return api('/api/admin/updates/preview', { body: { groupId: ui.groupId, template: d[1], note: ui.note, workDate: ui.workDate || null } }).then(function (p) { ui.preview = p; });
  }
  function live() {
    if (ui._es || !S.authed || !window.EventSource) return;
    var es = new EventSource('/api/admin/stream');
    ui._es = es;
    es.onmessage = function (ev) {
      try {
        var rev = JSON.parse(ev.data).rev;
        if (rev && rev !== ui.rev && !ui.busy) refresh();
      } catch (e) { /* ignore a bad event */ }
    };
  }
  function refresh() {
    if (!S.authed) { render(); return Promise.resolve(); }
    live();
    var jobs = [api('/api/admin/summary').then(function (s) { ui.summary = s; ui.rev = s.rev; ui.updatedAt = Date.now(); })];
    if (ui.view === 'needs' || ui.view === 'impact') jobs.push(loadGroups());
    if (ui.view === 'promises') jobs.push(api('/api/admin/promises').then(function (r) { ui.promises = r; }));
    if (ui.view === 'mandal') jobs.push(api('/api/admin/mandal').then(function (r) { ui.mandal = r; }));
    if (ui.view === 'sheet') jobs.push(api('/api/admin/agenda/sheet').then(function (r) { ui.sheet = r; if (r.minutes) ui.minutes = r.minutes.text || ui.minutes; }));
    if (ui.view === 'agenda' || ui.view === 'meeting') jobs.push(loadAgenda().then(function () {
      if (ui.view !== 'meeting') return null;
      var items = ((ui.agenda && ui.agenda.items) || []).filter(function (g) { return g.status === 'on_agenda' || g.status === 'approved' || g.status === 'in_progress' || !g.decision; });
      if (ui.holdId) {
        var held = items.findIndex(function (it) { return it.id === ui.holdId; });
        if (held >= 0) ui.meet = held;
      }
      var g = items[Math.min(ui.meet, Math.max(0, items.length - 1))] || items[0];
      if (g) { ui.groupId = g.id; return loadDetail(); }
      return null;
    }));
    if (ui.view === 'group' || ui.view === 'update') jobs.push(loadDetail());
    if (ui.view === 'update') jobs.push(loadPreview());
    if (ui.view === 'review') jobs.push(loadReview());
    if (ui.view === 'updates') jobs.push(loadUpdates());
    if (ui.view === 'users') jobs.push(loadUsers());
    if (ui.view === 'settings' && !ui.settings) jobs.push(api('/api/admin/settings').then(function (r) { ui.settings = r; applyLook(r.settings.appearance); }));
    return Promise.all(jobs).then(render).catch(function (e) { if (e.message !== 'LOGIN' && window.console) console.warn(e); });
  }

  function signIn() {
    var userEl = document.getElementById('staff-user');
    var passEl = document.getElementById('staff-pass');
    ui.user = userEl ? userEl.value.trim() : ui.user;
    ui.pass = passEl ? passEl.value : ui.pass;
    if (!ui.user || !ui.pass) { ui.pinErr = 'Enter the username and password.'; renderLogin(); return; }
    ui.busy = true; ui.pinErr = '';
    api('/api/admin/login', { body: { username: ui.user, password: ui.pass } }).then(function (r) {
      S = { authed: true, role: r.role, name: r.name, title: r.title, initials: r.initials };
      ui.pass = ''; ui.pinErr = ''; ui.busy = false; ui.view = 'needs';
      history.replaceState(null, '', '#/needs');
      refresh();
    }).catch(function (e) {
      ui.busy = false;
      ui.pinErr = e.message === 'LOCKED' ? 'Too many attempts. Try again in 15 minutes.' : 'Wrong username or password.';
      renderLogin();
    });
  }

  function decide(which) {
    ui.decision = which;
    var noted = document.getElementById('meet-note');
    if (noted) ui.note = noted.value;
    ui.busy = true;
    api('/api/admin/agenda/' + ui.groupId + '/decision', { body: { decision: which, note: ui.note || '', workDate: ui.workDate || null } }).then(function (r) {
      ui.busy = false;
      ui.holdId = ui.groupId;
      toast((which === 'approve' ? 'Approved. Start work is the next step.' : 'Update sent.') + ' ' + (r.update && r.update.audience || 0) + ' people will hear it.');
      refresh();
    }).catch(function (e) { ui.busy = false; if (e.code !== 'LOGIN') toast(e.message); });
  }

  function val(name) {
    var checked = document.querySelector('[name="' + name + '"]:checked');
    if (checked) return checked.value;
    var el = document.querySelector('[name="' + name + '"]');
    return el ? el.value : '';
  }
  function checked(name) { var el = document.querySelector('[name="' + name + '"]'); return !!(el && el.checked); }
  function saveSettings() {
    var enabled = ['te', 'hi', 'en'].filter(function (l) { return checked('lang-' + l); });
    var reasons = val('reasons').split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var settings = {
      voice: { defaultLang: val('defaultLang'), enabled: enabled.length ? enabled : ['te'], speed: Number(val('speed')), aiVoice: checked('aiVoice') },
      ranking: { urgency: { low: Number(val('urgLow')), medium: Number(val('urgMed')), high: Number(val('urgHigh')) }, recencyDays: Number(val('recencyDays')), recencyBoost: Number(val('recencyBoost')), showUnverifiedVotes: checked('showUnverified'), minVotesForAgenda: Number(val('minVotes')) },
      verification: { autoVerify: checked('autoVerify'), reasons: reasons },
      notifications: { spoken: checked('spoken'), sms: checked('sms'), on: ['approved', 'in_progress', 'done', 'rejected', 'received'].filter(function (k) { return checked('note-' + k); }) },
      security: { sessionHours: Number(val('sessionHours')) },
      appearance: { theme: val('theme'), textSize: val('textSize'), contrast: checked('contrast') },
    };
    var gp = { nameEn: val('nameEn'), district: val('district'), state: val('state'), officeEn: val('officeEn'), meetingDate: val('meetingDate'), meetingTime: val('meetingTime'), wards: [1, 2, 3, 4].map(function (n) { return { n: n, en: val('ward-' + n) }; }) };
    if (S.role !== 'sarpanch') delete settings.ranking;
    api('/api/admin/settings', { body: { settings: settings, gp: gp } }).then(function (r) {
      ui.settings = r; ui.settingsDirty = false; applyLook(r.settings.appearance);
      document.documentElement.dataset.rate = r.settings.voice.speed;
      document.documentElement.dataset.ai = r.settings.voice.aiVoice ? 'on' : 'off';
      toast('Settings saved.');
      render();
    }).catch(function (e) { toast(e.message); });
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.tagName === 'A') e.preventDefault();
    var act = el.getAttribute('data-act');
    if (act === 'fill') {
      var who = el.getAttribute('data-who');
      ui.user = who;
      ui.pass = who === 'anil' ? 'anil-demo' : 'padma-demo';
      ui.pinErr = '';
      renderLogin();
    } else if (act === 'signin') signIn();
    else if (act === 'logout') {
      api('/api/admin/logout', { body: {} }).catch(function () {});
      if (ui._es) { ui._es.close(); ui._es = null; }
      S = {}; ui.view = 'login'; renderLogin();
    }
    else if (act === 'menu') { ui.navOpen = !ui.navOpen; render(); }
    else if (act === 'menu-close') { ui.navOpen = false; render(); }
    else if (act === 'nav') { ui.navOpen = false; go(el.getAttribute('data-v')); }
    else if (act === 'ward') { ui.ward = el.getAttribute('data-w'); loadGroups().then(render); }
    else if (act === 'why') { ui.whyId = ui.whyId === el.getAttribute('data-id') ? null : el.getAttribute('data-id'); render(); }
    else if (act === 'open') go('group', el.getAttribute('data-id'));
    else if (act === 'add') {
      api('/api/admin/agenda', { body: { groupId: el.getAttribute('data-id') } }).then(function () { toast('Added to the agenda. Villagers can vote.'); refresh(); });
    } else if (act === 'remove') {
      api('/api/admin/agenda/' + el.getAttribute('data-id'), { method: 'DELETE' }).then(function () { refresh(); });
    } else if (act === 'focus') { ui.meet = 0; go('meeting'); setTimeout(function () { var items = (ui.agenda && ui.agenda.items) || []; var i = items.findIndex(function (g) { return g.id === el.getAttribute('data-id'); }); if (i >= 0) { ui.meet = i; render(); } }, 300); }
    else if (act === 'meet') { ui.meet = Number(el.getAttribute('data-i')); render(); }
    else if (act === 'decide') decide(el.getAttribute('data-d'));
    else if (act === 'brief-ask') askBrief(el.getAttribute('data-q'));
    else if (act === 'brief-send') askBrief((document.getElementById('brief-q') || {}).value || ui.briefQuery || '');
    else if (act === 'brief-mic') startDictation('brief-q');
    else if (act === 'brief-hear') hearBrief(ui.brief && ui.brief.spoken);
    else if (act === 'edit-due') { var pid = el.getAttribute('data-id'); ui.promiseEdit = ui.promiseEdit === pid ? null : pid; render(); }
    else if (act === 'nudge') go('group', el.getAttribute('data-id'));
    else if (act === 'demo-tools') { ui.demoOpen = !ui.demoOpen; render(); }
    else if (act === 'demo-line') {
      api('/api/admin/demo/preview', { body: { id: el.getAttribute('data-id') } }).then(function (r) {
        ui.demoResult = r; ui.demoOpen = true; render();
      }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'demo-support') {
      if (!ui.demoResult) return;
      api('/api/admin/demo/file', { body: { id: ui.demoResult.id, support: true } }).then(function (r) {
        toast(r.supported ? 'Support added. No second ticket.' : 'Filed.');
        ui.demoOpen = true; refresh();
      }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'demo-file') {
      if (!ui.demoResult) return;
      api('/api/admin/demo/file', { body: { id: ui.demoResult.id, separate: true } }).then(function (r) {
        toast(r.request ? ('Filed as request ' + r.request.number + '.') : 'Filed.');
        refresh();
      }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'demo-reset') {
      api('/api/demo/reset', { body: {} }).then(function () {
        ui.demoResult = null; ui.brief = null;
        toast('Kondapur is back to the sample.');
        refresh();
      }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message || 'Only the sarpanch can reset the demo.'); });
    } else if (act === 'dictate') startDictation(el.getAttribute('data-for'));
    else if (act === 'print') { window.print(); }
    else if (act === 'save-minutes') {
      var mins = (document.getElementById('minutes') || {}).value || ui.minutes || '';
      api('/api/admin/minutes', { body: { text: mins } }).then(function (r) {
        ui.minutes = r.text || mins;
        var box = document.getElementById('minutes-actions');
        if (box) box.innerHTML = actionHtml(r);
        toast('Minutes saved. ' + ((r.actions && r.actions.length) || 0) + ' action items.');
      }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'save-inspection') {
      var noteEl = document.getElementById('inspection');
      api('/api/admin/groups/' + el.getAttribute('data-id') + '/inspection', { body: { text: noteEl ? noteEl.value : '' } }).then(function () { toast('Inspection note saved.'); }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'save-promise') {
      var id = el.getAttribute('data-id');
      var dueEl = document.querySelector('.promise-due[data-id="' + id + '"]');
      api('/api/admin/groups/' + id + '/promise', { body: { due: dueEl ? dueEl.value : null } }).then(function () { toast('Promise updated.'); refresh(); }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
    } else if (act === 'post') { ui.groupId = el.getAttribute('data-id'); ui.previewLang = 'te'; go('update', ui.groupId); }
    else if (act === 'decision') { ui.decision = el.getAttribute('data-d'); loadPreview().then(render); }
    else if (act === 'pvlang') { ui.previewLang = el.getAttribute('data-l'); render(); }
    else if (act === 'preview') { ui.note = (document.getElementById('note') || {}).value || ui.note; loadPreview().then(render); }
    else if (act === 'send') {
      ui.note = (document.getElementById('note') || {}).value || ui.note;
      ui.workDate = (document.getElementById('work') || {}).value || ui.workDate;
      var path = ui.detail && ui.detail.decision ? null : '/api/admin/agenda/' + ui.groupId + '/decision';
      var req = path ? api(path, { body: { decision: ui.decision, note: ui.note, workDate: ui.workDate } })
        : api('/api/admin/updates', { body: { groupId: ui.groupId, template: DECISIONS.filter(function (d) { return d[0] === ui.decision; })[0][1], note: ui.note, workDate: ui.workDate } });
      req.then(function (r) { toast('Spoken update sent to ' + ((r.update && r.update.audience) || r.audience || 0) + ' villagers.'); go('group', ui.groupId); });
    } else if (act === 'play') playReviewClip(el);
    else if (act === 'noclip') { ui.clipNote = el.getAttribute('data-msg') || 'No recording for this request.'; toast(ui.clipNote); }
    else if (act === 'hear') {
      var lang = ui.previewLang || 'te';
      var text = (ui.preview && ui.preview.text[lang]) || '';
      var seq = (ui.preview && ui.preview.clips && ui.preview.clips[lang]) || [];
      var audio = document.getElementById('desk-audio') || Object.assign(document.createElement('audio'), { id: 'desk-audio' });
      document.body.appendChild(audio);
      var i = 0;
      function next() {
        if (i >= seq.length) return;
        audio.src = '/audio/' + lang + '/' + seq[i++] + '.mp3';
        audio.onended = next;
        audio.play().catch(function () { if (window.speechSynthesis && text) speechSynthesis.speak(new SpeechSynthesisUtterance(text)); });
      }
      next();
    } else if (act === 'csv') {
      api('/api/admin/export/requests.csv').then(function (text) {
        var blob = new Blob([text], { type: 'text/csv' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = url; a.download = 'kondapur-requests.csv'; a.click();
        URL.revokeObjectURL(url);
      });
    } else if (act === 'rtab') { ui.reviewTab = el.getAttribute('data-t'); ui.reviewId = null; ui.reviewChecks = []; ui.clipNote = ''; loadReview().then(render); }
    else if (act === 'rcheck') {
      e.preventDefault();
      var cid = el.getAttribute('data-id');
      var has = ui.reviewChecks.indexOf(cid) >= 0;
      ui.reviewChecks = has ? ui.reviewChecks.filter(function (x) { return x !== cid; }) : ui.reviewChecks.concat([cid]);
      ui.reviewId = cid;
      render();
    } else if (act === 'ritem') {
      ui.reviewId = el.getAttribute('data-id');
      ui.reviewChecks = [ui.reviewId];
      ui.clipNote = '';
      render();
    } else if (act === 'recat') reviewRecat(el.getAttribute('data-id'));
    else if (act === 'merge') reviewMerge(el.getAttribute('data-id'), el.getAttribute('data-into'));
    else if (act === 'split') reviewCall(el.getAttribute('data-id'), 'split', {}, 'Split into its own group.');
    else if (act === 'mod') reviewModerate([el.getAttribute('data-id')], el.getAttribute('data-m'));
    else if (act === 'bulk') reviewModerate(ui.reviewChecks.slice(), el.getAttribute('data-m'));
    else if (act === 'toast-undo') reviewUndo();
    else if (act === 'stage') {
      var body = { stage: el.getAttribute('data-stage'), note: (document.getElementById('work-note') || {}).value || '' };
      var who = document.getElementById('work-who');
      var when = document.getElementById('work-date');
      if (who && who.value) body.assignee = who.value;
      if (when && when.value) body.workDate = when.value;
      var photoEl = document.getElementById('work-photo');
      var sendStage = function (payload) {
        api('/api/admin/groups/' + el.getAttribute('data-id') + '/stage', { body: payload }).then(function (r) {
          toast((payload.stage === 'in_progress' ? 'Work started.' : payload.stage === 'done' ? 'Marked done.' : 'Status updated.') + ' People who raised it and voted will hear it.');
          if (ui.view === 'group' || ui.view === 'meeting') { ui.groupId = el.getAttribute('data-id'); }
          refresh();
          return r;
        }).catch(function (e) { if (e.code !== 'LOGIN') toast(e.message); });
      };
      if (photoEl && photoEl.files && photoEl.files[0]) {
        var reader = new FileReader();
        reader.onload = function () { body.photo = reader.result; sendStage(body); };
        reader.readAsDataURL(photoEl.files[0]);
      } else sendStage(body);
    } else if (act === 'stab') { ui.status = el.getAttribute('data-s'); loadGroups().then(render); }
    else if (act === 'uward') { ui.userWard = el.getAttribute('data-w'); loadUsers().then(render); }
    else if (act === 'ustatus') { ui.userStatus = el.getAttribute('data-s'); loadUsers().then(render); }
    else if (act === 'approve' || act === 'reject') {
      var reason = window.prompt(act === 'approve' ? 'Why approve this resident?' : 'Why reject this resident?', act === 'approve' ? 'Lives in this ward' : 'Not on the ward roll');
      if (!reason) return;
      api('/api/admin/users/' + el.getAttribute('data-id') + '/decision', { body: { decision: act, reason: reason } }).then(function () { toast(act === 'approve' ? 'Approved. They can now raise a need and vote.' : 'Rejected.'); loadUsers().then(render); });
    } else if (act === 'open-add') { ui.addOpen = true; ui.rollErr = {}; ui.roll = ui.roll || { ward: '1' }; renderUsers(); }
    else if (act === 'close-add') { ui.addOpen = false; renderUsers(); }
    else if (act === 'addroll') {
      var roll = {
        name: (document.getElementById('r-name').value || '').trim(),
        phone: (document.getElementById('r-phone').value || '').replace(/\D/g, ''),
        ward: document.getElementById('r-ward').value,
        house: (document.getElementById('r-house').value || '').trim(),
        voter: (document.getElementById('r-voter').value || '').trim(),
        aadhaar: (document.getElementById('r-aadhaar').value || '').replace(/\D/g, ''),
      };
      ui.roll = roll;
      var err = {};
      if (roll.name.length < 2) err['r-name'] = 'Enter the name as it should appear on the roll.';
      if (roll.phone.length !== 10) err['r-phone'] = 'Enter a 10-digit mobile number.';
      if (!roll.ward) err['r-ward'] = 'Choose a ward.';
      if (!roll.house && !roll.voter) err['r-house'] = 'Add a house number or a voter ID.';
      if (roll.aadhaar && roll.aadhaar.length !== 4) err['r-aadhaar'] = 'Only the last 4 digits, or leave this blank.';
      ui.rollErr = err;
      if (Object.keys(err).length) { renderUsers(); return; }
      api('/api/admin/residents', { body: { name: roll.name, phone: roll.phone, ward: roll.ward, houseNo: roll.house, voterId: roll.voter, aadhaarLast4: roll.aadhaar } }).then(function () {
        ui.addOpen = false; ui.roll = { ward: '1' }; ui.rollErr = {};
        toast('Added to the roll.');
        loadUsers().then(render);
      }).catch(function (e) { ui.rollErr = { form: e.message || 'Could not add this resident.' }; renderUsers(); });
    } else if (act === 'usercsv') {
      fetch('/api/admin/users.csv', { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (text) {
        var blob = new Blob([text], { type: 'text/csv' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = url; a.download = 'kondapur-users.csv'; a.click();
        URL.revokeObjectURL(url);
      });
    } else if (act === 'save-settings') saveSettings();
    else if (act === 'change-password') {
      var cur = (document.querySelector('[name=pwCurrent]') || {}).value || '';
      var nxt = (document.querySelector('[name=pwNext]') || {}).value || '';
      api('/api/admin/password', { body: { current: cur, next: nxt } }).then(function () { toast('Password changed.'); }).catch(function (e) { toast(e.message); });
    } else if (act === 'add-staff') {
      api('/api/admin/staff', { body: { name: (document.querySelector('[name=staffName]') || {}).value, username: (document.querySelector('[name=staffUser]') || {}).value, role: (document.querySelector('[name=staffRole]') || {}).value, password: (document.querySelector('[name=staffPass]') || {}).value } }).then(function () { toast('Staff account added.'); ui.settings = null; render(); }).catch(function (e) { toast(e.message); });
    } else if (act === 'revoke-sessions') {
      api('/api/admin/sessions/revoke', { body: {} }).then(function () { S = {}; ui.view = 'login'; ui.pinErr = 'Signed out of all devices. Please sign in again.'; renderLogin(); }).catch(function (e) { toast(friendly(e) || e.message); });
    } else if (act === 'reset') {
      if (el.getAttribute('data-confirm') && !window.confirm('Reset Kondapur to the sample? This removes new tickets.')) return;
      api('/api/demo/reset', { body: {} }).then(function () { toast('Sample data restored.'); S = {}; save(); ui.view = 'login'; renderLogin(); }).catch(function (e) { toast(friendly(e) || e.message); });
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.getAttribute('data-act') === 'proof' && e.target.files && e.target.files[0]) {
      var id = e.target.getAttribute('data-id');
      var reader = new FileReader();
      reader.onload = function () {
        api('/api/admin/groups/' + id + '/stage', { body: { stage: 'done', photo: reader.result } }).then(function () { toast('Marked done. The photo is the proof.'); loadDetail().then(render); });
      };
      reader.readAsDataURL(e.target.files[0]);
    }
    if (e.target.getAttribute('data-act') === 'topic') { ui.topic = e.target.value; loadGroups().then(render); }
    if (e.target.getAttribute('data-act') === 'status') { ui.status = e.target.value; loadGroups().then(render); }
  });
  var reviewAudio = null;
  function playReviewClip(el) {
    var url = el.getAttribute('data-url');
    var words = el.getAttribute('data-text') || '';
    if (!url) { ui.clipNote = 'No recording for this request.'; toast(ui.clipNote); return; }
    if (reviewAudio && ui.playingUrl === url && !reviewAudio.paused) {
      reviewAudio.pause(); ui.playingUrl = null; render(); return;
    }
    if (reviewAudio) reviewAudio.pause();
    reviewAudio = new Audio(url);
    ui.playingUrl = url;
    ui.clipNote = '';
    render();
    reviewAudio.play().then(function () {
      reviewAudio.onended = function () { ui.playingUrl = null; if (ui.view === 'review') render(); };
    }).catch(function () {
      ui.playingUrl = null;
      if (window.speechSynthesis && words) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(words));
        ui.clipNote = 'The recording would not play, so the words are being read aloud.';
      } else ui.clipNote = 'This clip could not be played.';
      toast(ui.clipNote);
    });
  }
  function reviewNext(id) {
    var items = (ui.review && ui.review.items) || [];
    var i = items.findIndex(function (x) { return x.id === id; });
    var n = items[i + 1] || items[i - 1];
    return n && n.id !== id ? n.id : null;
  }
  function afterReview(id) {
    ui.reviewId = reviewNext(id);
    ui.reviewChecks = ui.reviewId ? [ui.reviewId] : [];
    return refresh();
  }
  function reviewRecat(id) {
    var topic = document.getElementById('robj');
    var ward = document.getElementById('rward');
    api('/api/admin/requests/' + id + '/recategorise', { body: { object: topic ? topic.value : '', ward: ward ? Number(ward.value) : null } }).then(function () {
      toast('Category saved. It is marked reviewed and the counts moved with it.');
      return afterReview(id);
    }).catch(function (e) { var m = friendly(e); if (m) toast(m); });
  }
  function reviewMerge(id, into) {
    api('/api/admin/requests/' + id + '/merge', { body: { groupId: into } }).then(function (r) {
      ui.undo = r.undo || null;
      toast('Merged. The group now has ' + (r.people || 0) + ' people. That person still counts once.', r.undo);
      return afterReview(id);
    }).catch(function (e) { var m = friendly(e); if (m) toast(m); });
  }
  function reviewUndo() {
    var undo = ui.undo || ui.toastUndo;
    if (!undo) return;
    api('/api/admin/requests/' + undo.requestId + '/restore', { body: { groupId: undo.groupId, review: undo.review } }).then(function () {
      ui.undo = null; ui.toastUndo = null;
      toast('Merge undone. The request is back in the queue.');
      ui.reviewTab = 'needs'; ui.reviewId = undo.requestId; ui.reviewChecks = [undo.requestId];
      return refresh();
    }).catch(function (e) { var m = friendly(e); if (m) toast(m); });
  }
  function reviewCall(id, action, body, message) {
    api('/api/admin/requests/' + id + '/' + action, { body: body || {} }).then(function () {
      toast(message);
      return afterReview(id);
    }).catch(function (e) { var m = friendly(e); if (m) toast(m); });
  }
  function reviewModerate(ids, action) {
    if (!ids.length) return;
    var reason = '';
    if (action === 'flag') {
      reason = window.prompt('Why flag this? Leave it blank to flag without a note.', '');
      if (reason === null) return;
    }
    var messages = { approve: 'Marked reviewed.', flag: 'Flagged.', hide: 'Clip hidden from the shared list.' };
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () { return api('/api/admin/requests/' + id + '/' + action, { body: { reason: reason } }); });
    });
    chain.then(function () { toast(messages[action] || 'Saved.'); return afterReview(ids[0]); }).catch(function (e) { var m = friendly(e); if (m) toast(m); });
  }
  document.addEventListener('keydown', function (e) {
    if (S.authed) {
      var typing = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'SELECT');
      if (e.key === '/' && !typing) {
        var q = document.getElementById('q'); if (q) { e.preventDefault(); q.focus(); }
      }
      if (ui.view === 'review' && !typing) {
        var items = (ui.review && ui.review.items) || [];
        var idx = items.findIndex(function (x) { return x.id === ui.reviewId; });
        if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); if (items[idx + 1]) { ui.reviewId = items[idx + 1].id; ui.reviewChecks = [ui.reviewId]; render(); } }
        else if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); if (items[idx - 1]) { ui.reviewId = items[idx - 1].id; ui.reviewChecks = [ui.reviewId]; render(); } }
        else if (e.key === 'r' && ui.reviewId) { e.preventDefault(); reviewModerate([ui.reviewId], 'approve'); }
        else if (e.key === 'f' && ui.reviewId) { e.preventDefault(); reviewModerate([ui.reviewId], 'flag'); }
      }
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); signIn(); }
  });
  window.addEventListener('popstate', function () { parseHash(); refresh(); });

  parseHash();
  ui.previewLang = 'te';
  api('/api/admin/me').then(function (r) {
    S = { authed: true, role: r.role, name: r.name, title: r.title, initials: r.initials };
    if (!ui.view || ui.view === 'login') ui.view = 'needs';
    api('/api/admin/settings').then(function (pack) {
      ui.settings = pack; applyLook(pack.settings.appearance);
      document.documentElement.dataset.rate = pack.settings.voice.speed;
      document.documentElement.dataset.ai = pack.settings.voice.aiVoice ? 'on' : 'off';
    }).catch(function () {});
    refresh();
  }).catch(function () { S = {}; ui.view = 'login'; renderLogin(); });
  setInterval(function () {
    if (!S.authed || document.hidden) return;
    api('/api/admin/rev').then(function (r) { if (r.rev !== ui.rev) refresh(); else { ui.updatedAt = ui.updatedAt; var live = document.querySelector('.d-live'); if (live) live.lastChild.textContent = 'Live · updated ' + Math.round((Date.now() - ui.updatedAt) / 1000) + 's ago'; } }).catch(function () {});
  }, 4000);
  window.__vgsAdmin = { ui: function () { return ui; }, session: function () { return S; } };
})();
