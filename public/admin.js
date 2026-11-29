/*
 * Sarpanch dashboard: KPIs, ranked issues with voice clips, ward heat map,
 * agenda kanban with live voice votes, spoken updates, impact metrics.
 * Polls every few seconds so a villager's new request shows up ranked within seconds.
 */
(function () {
  'use strict';
  const { I18N, Voice } = window;
  const $ = (id) => document.getElementById(id);
  const ic = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="/icons.svg#${id}"/></svg>`;
  const TOPIC_ICON = { water: 'water', roads: 'road', pension: 'pension', ration: 'ration', health: 'clinic', other: 'other' };
  const OBJECT_ICON = { handpump: 'handpump', tank: 'tank', water: 'water', drain: 'drain', streetlight: 'streetlight', road: 'road', pension: 'pension', ration: 'ration', clinic: 'clinic', other: 'other' };
  const STATUS_ICON = { approved: 'check', inspection: 'people', agenda: 'vote', forwarded: 'news', inprogress: 'spark', done: 'check' };
  const LANG_COLOR = { hi: '#C2491D', te: '#0E7C6B', ta: '#1E2A78', mr: '#7B3FA0', bn: '#A36A00', en: '#2563A6' };
  const POLL_MS = 3000;
  let pin = sessionStorage.getItem('vgs.pin') || '';
  let config = null;
  let knownIssues = null; // Map id -> request count, to flash changes
  let knownFeed = null;
  let lastStats = null;
  let allIssues = [];
  let wardFilter = '';
  let statusPick = 'approved';
  const expanded = new Set();

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const langName = (code) => I18N.langInfo(code).english;
  const wardName = (id) => (config?.wards.find((w) => w.id === id) || {}).name || '';
  const objIcon = (o) => OBJECT_ICON[o] || 'other';
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    if (m < 1440) return `${Math.round(m / 60)} h ago`;
    return `${Math.round(m / 1440)} d ago`;
  };

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; }, 2800);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (res.status === 401) { askPin(); throw new Error('PIN required'); }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || res.statusText);
    return json;
  }

  function askPin() {
    $('pin').hidden = false;
    $('pin-input').focus();
  }

  // ---------- tiny SVG charts ----------
  function sparkline(values, { w = 120, h = 34, color = 'var(--indigo)', fill = true } = {}) {
    const max = Math.max(1, ...values);
    const step = w / Math.max(1, values.length - 1);
    const pts = values.map((v, i) => [i * step, h - 3 - (v / max) * (h - 8)]);
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = `${line} L${w} ${h} L0 ${h} Z`;
    const [lx, ly] = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">
      ${fill ? `<path d="${area}" fill="${color}" opacity=".12"/>` : ''}
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${lx}" cy="${ly}" r="3.2" fill="${color}"/></svg>`;
  }

  function ring(pct, color, icon, label) {
    const r = 34;
    const c = 2 * Math.PI * r;
    return `<div class="ring">
      <svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" class="ring-track"/>
        <circle cx="42" cy="42" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"
          stroke-dasharray="${(pct / 100) * c} ${c}" transform="rotate(-90 42 42)"/></svg>
      <b>${pct}%</b><span>${ic(icon)} ${label}</span></div>`;
  }

  // ---------- KPIs ----------
  function renderStats(s) {
    lastStats = s;
    const missedPct = s.requests ? Math.round((s.viaMissedCall / s.requests) * 100) : 0;
    const kpis = [
      { icon: 'mic', label: 'Voice requests', value: s.requests, sub: `+${s.last24h} in last 24 h`, spark: s.daily.requests, color: 'var(--terracotta)' },
      { icon: 'people', label: 'Villagers heard', value: s.people, sub: 'unique phone numbers', spark: null, color: 'var(--indigo)' },
      { icon: 'list', label: 'Grouped needs', value: s.issues, sub: `${s.resolved} resolved`, spark: null, color: 'var(--teal)' },
      { icon: 'vote', label: 'Votes by voice', value: s.votes, sub: `${s.agenda} agenda items`, spark: s.daily.votes, color: 'var(--marigold)' },
      { icon: 'call', label: 'Via missed call', value: s.viaMissedCall, sub: `${missedPct}% — no smartphone needed`, spark: null, color: 'var(--green)' },
    ];
    $('stats').innerHTML = kpis.map((k) => `<div class="kpi">
      <div class="kpi-top"><span class="kpi-ic" style="--c:${k.color}">${ic(k.icon)}</span><span class="kpi-label">${k.label}</span></div>
      <div class="kpi-mid"><b class="kpi-val">${k.value}</b>${k.spark ? sparkline(k.spark, { w: 96, h: 32, color: k.color }) : ''}</div>
      <div class="kpi-sub">${k.sub}</div></div>`).join('');
    renderAi(s.ai);
  }

  function renderAi(ai) {
    const names = { openrouter: 'OpenRouter', openai: 'OpenAI', ollama: 'Ollama (local)', keywords: 'Keyword AI (offline)' };
    const model = ai.llm ? ai.llm.split(':').slice(1).join(':') : '';
    $('ai-llm').innerHTML = `<span class="dot ${ai.provider === 'keywords' ? 'off' : 'on'}"></span>${names[ai.provider] || ai.provider}`;
    $('ai-llm').title = ai.llm || 'Built-in multilingual keyword classifier';
    $('ai-sarvam').innerHTML = `<span class="dot ${ai.sarvam ? 'on' : 'off'}"></span>${ai.sarvam ? 'Sarvam AI' : 'Browser speech'}`;
    const notes = [];
    if (model) notes.push(`Model: ${model}`);
    if (ai.ollama && ai.provider !== 'ollama') notes.push(ai.ollama.up ? 'Ollama reachable' : 'Ollama not running');
    if (ai.provider === 'keywords') notes.push('Runs fully offline — no keys needed');
    $('ai-note').textContent = notes.join(' · ');
  }

  // ---------- ranked issues ----------
  function filteredIssues() {
    const q = $('q').value.trim().toLowerCase();
    return allIssues.filter((g) => !q || `${g.title} ${g.topic} ${wardName(g.ward)} ward ${g.ward} ${g.samples.map((s) => s.translation).join(' ')}`.toLowerCase().includes(q));
  }

  function renderIssues() {
    const issues = filteredIssues();
    const prev = knownIssues;
    knownIssues = new Map(allIssues.map((g) => [g.id, g.requests]));
    $('nav-issues').textContent = allIssues.length;
    if (!issues.length) { $('issues').innerHTML = `<div class="empty-desk">${ic('list')}<span>No needs match these filters</span></div>`; $('issues').issues = issues; return; }
    const maxPeople = Math.max(1, ...issues.map((g) => g.count));
    $('issues').innerHTML = issues.map((g, i) => {
      const fresh = prev && prev.has(g.id) && prev.get(g.id) !== g.requests || (prev && !prev.has(g.id));
      const medal = i < 3 ? ` m${i + 1}` : '';
      const agendaCell = g.status === 'resolved'
        ? `<span class="state done">${ic('check')} Resolved</span>`
        : g.agenda
          ? `<span class="state on" title="Villager votes">${ic('vote')} ${g.agenda.yes}<i>yes</i> · ${g.agenda.no}<i>no</i></span>`
          : `<button class="btn primary sm" data-agenda="${g.id}">${ic('vote')} Add to agenda</button>`;
      const samples = expanded.has(g.id)
        ? `<div class="samples-box">${g.samples.map((s) => `
            <div class="sample-line">
              <button class="play-sm" data-clip="${g.id}:${s.id}" aria-label="Play clip">${ic('play')}</button>
              <div><div class="sample-meta"><span class="lang-dot" style="background:${LANG_COLOR[s.lang]}"></span><b>${langName(s.lang)}</b> · ${s.source === 'missed-call' ? 'missed call' : 'app'} · ${ago(s.createdAt)}${s.audioUrl ? ' · real recording' : ''}</div>
              <div class="orig">“${esc(s.transcript)}”</div><div class="en">${esc(s.translation)}</div></div></div>`).join('')}</div>`
        : '';
      return `<div class="issue u-${g.urgency}${fresh ? ' fresh' : ''}${g.status === 'resolved' ? ' resolved' : ''}" style="animation-delay:${Math.min(i, 8) * 35}ms">
        <div class="rank${medal}">${i + 1}</div>
        <div class="need">
          <span class="need-ic">${ic(objIcon(g.object))}</span>
          <div>
            <div class="issue-title">${esc(g.title)}${g.isNew ? '<span class="new">NEW</span>' : ''}</div>
            <div class="issue-meta">
              <span>${ic('house')} Ward ${g.ward} · ${esc(wardName(g.ward))}</span>
              <span>${ic(TOPIC_ICON[g.topic] || 'other')} ${g.topic}</span>
              <span class="langs">${g.languages.map((l) => `<i style="background:${LANG_COLOR[l]}" title="${langName(l)}">${I18N.langInfo(l).glyph}</i>`).join('')}</span>
            </div>
          </div>
        </div>
        <div class="people"><b>${g.count}</b><span class="bar"><i style="width:${(g.count / maxPeople) * 100}%"></i></span><small>score ${g.score}</small></div>
        <div class="trend">${sparkline(g.trend || [], { w: 110, h: 30, color: g.urgency === 'high' ? 'var(--terracotta)' : 'var(--indigo)' })}</div>
        <div><span class="urg ${g.urgency}">${g.urgency}</span></div>
        <div class="actions">
          <button class="play-sm" data-play="${g.id}" title="Play a villager's voice" aria-label="Play a villager's voice">${ic('play')}</button>
          <button class="btn ghost sm" data-expand="${g.id}" aria-expanded="${expanded.has(g.id)}">${g.requests} voices ${expanded.has(g.id) ? '▴' : '▾'}</button>
          ${agendaCell}
        </div>
        ${samples}
      </div>`;
    }).join('');
    $('issues').issues = issues;
  }

  function findIssue(id) {
    return allIssues.find((g) => g.id === id);
  }

  function playSample(sample) {
    if (!sample) return;
    toast(`▶ ${langName(sample.lang)}: “${sample.transcript.slice(0, 70)}”`);
    Voice.playClip(sample.audioUrl, sample.transcript, sample.lang);
  }

  // ---------- ward heat map ----------
  function renderWardMap(issues) {
    const wards = config.wards.map((w) => {
      const mine = issues.filter((g) => g.ward === w.id && g.status !== 'resolved');
      return { ...w, score: mine.reduce((a, g) => a + g.score, 0), people: mine.reduce((a, g) => a + g.count, 0), top: mine.slice(0, 3), high: mine.filter((g) => g.urgency === 'high').length };
    });
    const max = Math.max(1, ...wards.map((w) => w.score));
    $('ward-map').innerHTML = wards.map((w) => `
      <button class="ward-tile w${w.id}${String(w.id) === wardFilter ? ' sel' : ''}" data-ward="${w.id}" style="--heat:${Math.round((w.score / max) * 55)}%">
        <span class="wt-head"><b>Ward ${w.id}</b><small>${esc(w.name)}</small></span>
        <span class="wt-num">${w.people}<small>people · score ${w.score}</small></span>
        <span class="wt-icons">${w.top.map((g) => `<i title="${esc(g.title)}">${ic(objIcon(g.object))}</i>`).join('')}</span>
        ${w.high ? `<span class="wt-alert">${w.high} urgent</span>` : ''}
      </button>`).join('') + `<div class="map-office">${ic('house')}<span>Panchayat office</span></div>`;
  }

  // ---------- impact ----------
  function renderImpact(m) {
    const hours = m.speed.avgHoursToFirstUpdate;
    const speed = hours == null ? '—' : hours >= 48 ? `${(hours / 24).toFixed(1)} d` : `${hours} h`;
    const max = Math.max(m.reach.voices, m.reach.baselineSpeakers);
    const byLang = Object.entries(lastStats?.byLang || {}).sort((a, b) => b[1] - a[1]);
    const langTotal = byLang.reduce((a, [, n]) => a + n, 0) || 1;
    $('impact-body').innerHTML = `
      <div class="reach">
        <div class="reach-x"><b>${m.reach.multiple}×</b><span>more voices than a typical Gram Sabha</span></div>
        <div class="cmp">
          <div class="cmp-row us"><span>${ic('mic')} ${m.reach.voices} raised a need by voice</span><i style="width:${(m.reach.voices / max) * 100}%"></i></div>
          <div class="cmp-row"><span>${ic('people')} ${m.reach.baselineSpeakers} usually speak at the meeting</span><i style="width:${(m.reach.baselineSpeakers / max) * 100}%"></i></div>
        </div>
      </div>
      <div class="rings">
        ${ring(m.inclusion.womenPct, 'var(--terracotta)', 'woman', 'Women')}
        ${ring(m.inclusion.nonLiteratePct, 'var(--indigo)', 'read-no', "Can't read")}
        ${ring(m.inclusion.elderlyPct, '#8C7BB5', 'elder', 'Aged 60+')}
        ${ring(m.inclusion.missedCallPct, 'var(--teal)', 'call', 'Missed call')}
      </div>
      <div class="lang-bar" title="Requests by language">${byLang.map(([l, n]) => `<i style="flex:${n};background:${LANG_COLOR[l]}" title="${langName(l)}: ${n}"></i>`).join('')}</div>
      <div class="lang-legend">${byLang.map(([l, n]) => `<span><i style="background:${LANG_COLOR[l]}"></i>${langName(l)} ${Math.round((n / langTotal) * 100)}%</span>`).join('')}</div>
      <div class="mini-metrics">
        <div class="mm">${ic('vote')}<div><b>${m.action.topOnAgenda}/${m.action.topIssues}</b><span>top needs on agenda · ${m.action.resolved} resolved</span></div></div>
        <div class="mm">${ic('news')}<div><b>${speed}</b><span>avg. time to first voice update</span></div></div>
      </div>`;
  }

  // ---------- agenda kanban ----------
  function renderKanban(agenda, issues) {
    const byGroup = new Map(issues.map((g) => [g.id, g]));
    const onAgenda = new Set(agenda.map((a) => a.groupId));
    const cols = [
      { key: 'raised', title: 'Raised', icon: 'mic', items: issues.filter((g) => !onAgenda.has(g.id) && g.status !== 'resolved').slice(0, 4).map((g) => ({ g })) },
      { key: 'agenda', title: 'On agenda', icon: 'list', items: agenda.filter((a) => a.status !== 'resolved' && a.yes + a.no === 0).map((a) => ({ a, g: byGroup.get(a.groupId) })) },
      { key: 'voting', title: 'Villagers voting', icon: 'vote', items: agenda.filter((a) => a.status !== 'resolved' && a.yes + a.no > 0).map((a) => ({ a, g: byGroup.get(a.groupId) })) },
      { key: 'done', title: 'Done', icon: 'check', items: issues.filter((g) => g.status === 'resolved').map((g) => ({ g, a: agenda.find((x) => x.groupId === g.id) })) },
    ];
    $('kanban').innerHTML = cols.map((c) => `<div class="col col-${c.key}">
      <div class="col-head">${ic(c.icon)}<b>${c.title}</b><span class="count">${c.items.length}</span></div>
      ${c.items.length ? c.items.map(({ a, g }) => kcard(c.key, a, g)).join('') : `<div class="col-empty">${c.key === 'agenda' ? 'Add a need from the ranked list' : c.key === 'done' ? 'Mark work complete to close the loop' : '—'}</div>`}
    </div>`).join('');
    $('kanban').agenda = agenda;
  }

  function kcard(col, a, g) {
    if (!g && !a) return '';
    const title = (g || a).title;
    const ward = (g || a).ward;
    const object = (g || a).object;
    const total = a ? a.yes + a.no : 0;
    const yp = total ? Math.round((a.yes / total) * 100) : 0;
    const votes = a && total ? `<div class="kvote"><div class="kbar"><i style="width:${yp}%"></i></div><span><b>${a.yes}</b> yes · <b>${a.no}</b> no · ${yp}%</span></div>` : '';
    const actions = col === 'raised'
      ? `<button class="btn primary sm" data-agenda="${g.id}">${ic('vote')} Add to agenda</button>`
      : col === 'done' ? '' : `<button class="btn ghost sm" data-say-agenda="${a.id}" title="Hear the vote prompt">${ic('speaker')}</button><button class="btn ghost sm" data-done="${a.groupId}">${ic('check')} Mark done</button>`;
    return `<div class="kcard">
      <div class="kc-top"><span class="kc-ic">${ic(objIcon(object))}</span><div><b>${esc(title)}</b><small>Ward ${ward}${g ? ` · ${g.count} people` : ''}</small></div></div>
      ${votes}
      ${actions ? `<div class="kc-actions">${actions}</div>` : ''}
    </div>`;
  }

  // ---------- updates / feed ----------
  function renderUpdates(items) {
    $('updates').innerHTML = items.slice(0, 5).map((u) => `<div class="li">
      <span class="li-ic">${ic(STATUS_ICON[u.statusKey] || 'news')}</span>
      <div class="li-body">${esc(u.text.en)}<small>${u.ward ? `Ward ${u.ward} · ` : 'Whole panchayat · '}${ago(u.createdAt)}</small></div>
      <div class="li-langs">${['hi', 'te', 'en'].map((l) => `<button class="lang-play" data-say-update="${u.id}" data-lang="${l}" title="Hear it in ${langName(l)}" style="--c:${LANG_COLOR[l]}">${I18N.langInfo(l).glyph}</button>`).join('')}</div>
    </div>`).join('') || `<div class="empty-desk">${ic('news')}<span>No updates yet</span></div>`;
    $('updates').items = items;
  }

  function renderFeed(requests) {
    const prev = knownFeed;
    knownFeed = new Set(requests.map((r) => r.id));
    $('feed').innerHTML = requests.map((r) => `<div class="li${prev && !prev.has(r.id) ? ' fresh' : ''}">
      <span class="li-ic">${ic(r.source === 'missed-call' ? 'call' : objIcon(r.object))}</span>
      <div class="li-body"><b>Ward ${r.ward}</b> · ${esc(r.summary)}
        <small><span class="lang-dot" style="background:${LANG_COLOR[r.lang]}"></span>${langName(r.lang)} · <span class="urg-t ${r.urgency}">${r.urgency}</span> · ${esc(r.engine)} · ${ago(r.createdAt)}</small></div>
    </div>`).join('');
    if (prev && requests.some((r) => !prev.has(r.id))) {
      const r = requests.find((x) => !prev.has(x.id));
      toast(`New voice request · Ward ${r.ward}: ${r.summary}`);
    }
  }

  function fillIssueSelect(issues) {
    const sel = $('u-issue');
    const keep = sel.value;
    sel.innerHTML = '<option value="">Whole panchayat</option>' + issues.map((g) => `<option value="${g.id}">W${g.ward} · ${esc(g.title)} (${g.count})</option>`).join('');
    sel.value = keep;
  }

  // ---------- refresh loop ----------
  let refreshing = null;
  async function refresh() {
    if (!pin) return;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const qs = `?ward=${wardFilter}&topic=${$('f-topic').value}`;
        const [stats, impact, issues, everything, agenda, feed, updates] = await Promise.all([
          api('/api/admin/stats'), api('/api/admin/impact'), api(`/api/admin/issues${qs}`), api('/api/admin/issues'),
          api('/api/admin/agenda'), api('/api/admin/feed'), api('/api/admin/updates'),
        ]);
        renderStats(stats);
        renderImpact(impact);
        allIssues = issues.issues;
        renderIssues();
        renderWardMap(everything.issues);
        renderKanban(agenda.items, everything.issues);
        renderFeed(feed.requests);
        renderUpdates(updates.items);
        if ($('u-issue').options.length - 1 !== everything.issues.length) fillIssueSelect(everything.issues);
        $('updated-at').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const top = everything.issues[0];
        if (top) $('headline').innerHTML = `${stats.people} villagers have spoken. Top need: <b>${esc(top.title)}</b> in Ward ${top.ward} — ${top.count} people.`;
      } catch (e) {
        if (e.message !== 'PIN required') $('updated-at').textContent = `offline — retrying`;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function addToAgenda(groupId) {
    await api('/api/admin/agenda', { method: 'POST', body: { groupId } });
    toast('Added to the agenda — villagers will hear the vote prompt');
    await refresh();
  }

  async function postUpdate(groupId, statusKey, text) {
    const out = await api('/api/admin/updates', { method: 'POST', body: { groupId, statusKey, text } });
    $('u-note').textContent = out.note || 'Sent · spoken in Hindi, Telugu, Tamil, Marathi, Bengali and English';
    toast('Update sent — villagers will hear it in their language');
    await refresh();
    return out.update;
  }

  function renderWardSeg() {
    $('f-ward').innerHTML = [{ id: '', name: 'All' }, ...config.wards].map((w) => `<button type="button" role="radio" aria-checked="${String(w.id) === wardFilter}" data-ward="${w.id}" title="${esc(w.name)}">${w.id ? `Ward ${w.id}` : 'All wards'}</button>`).join('');
  }
  function setWard(w) {
    wardFilter = String(w);
    renderWardSeg();
    knownIssues = null;
    refresh();
  }

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('vgs.theme', t);
    $('theme').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
  }

  // ---------- wiring ----------
  function bind() {
    $('pin-form').onsubmit = async (e) => {
      e.preventDefault();
      const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('pin-input').value }) });
      if (!res.ok) { toast('Wrong PIN'); $('pin-input').select(); return; }
      pin = $('pin-input').value;
      sessionStorage.setItem('vgs.pin', pin);
      $('pin').hidden = true;
      refresh();
    };
    $('f-topic').onchange = () => { knownIssues = null; refresh(); };
    $('f-ward').onclick = (e) => { const b = e.target.closest('button'); if (b) setWard(b.dataset.ward); };
    $('ward-map').onclick = (e) => {
      const b = e.target.closest('[data-ward]');
      if (!b) return;
      setWard(wardFilter === b.dataset.ward ? '' : b.dataset.ward);
      $('issues-sec').scrollIntoView({ behavior: 'smooth' });
    };
    $('q').oninput = () => renderIssues();
    const clicks = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.agenda) addToAgenda(b.dataset.agenda);
      if (b.dataset.play) playSample(findIssue(b.dataset.play)?.samples[0]);
      if (b.dataset.expand) { expanded.has(b.dataset.expand) ? expanded.delete(b.dataset.expand) : expanded.add(b.dataset.expand); renderIssues(); }
      if (b.dataset.clip) {
        const [gid, sid] = b.dataset.clip.split(':');
        playSample(findIssue(gid)?.samples.find((s) => s.id === sid));
      }
      if (b.dataset.sayAgenda) {
        const a = ($('kanban').agenda || []).find((x) => x.id === b.dataset.sayAgenda);
        if (a) Voice.speak(a.promptEn, 'en');
      }
      if (b.dataset.done) postUpdate(b.dataset.done, 'done', '').catch((err) => toast(err.message));
    };
    $('issues').onclick = clicks;
    $('kanban').onclick = clicks;
    $('updates').onclick = (e) => {
      const b = e.target.closest('button');
      const u = ($('updates').items || []).find((x) => x.id === b?.dataset.sayUpdate);
      if (u) Voice.speak(u.text[b.dataset.lang] || u.text.en, u.text[b.dataset.lang] ? b.dataset.lang : 'en');
    };
    $('u-status').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      statusPick = statusPick === b.dataset.status ? '' : b.dataset.status;
      [...$('u-status').children].forEach((x) => x.setAttribute('aria-checked', String(x.dataset.status === statusPick)));
    };
    $('update-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await postUpdate($('u-issue').value, statusPick, $('u-text').value);
        $('u-text').value = '';
      } catch (err) { toast(err.message); }
    };
    $('u-mic').onclick = async () => {
      const l = Voice.listen('en', { continuous: false, onInterim: (t) => { $('u-text').value = t; } });
      if (!l) return toast('Speech recognition is not available in this browser — type instead');
      $('u-mic').classList.add('rec');
      try { $('u-text').value = await l.done; } catch (err) { toast(err.message); }
      $('u-mic').classList.remove('rec');
    };
    $('reset').onclick = async () => {
      if (!confirm('Reload the 30 sample requests? New requests will be cleared.')) return;
      await api('/api/admin/reset', { method: 'POST' });
      knownIssues = knownFeed = null;
      toast('Demo data reloaded');
      refresh();
    };
    $('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    // Highlight the section in view.
    const links = [...document.querySelectorAll('#side-nav a')];
    const io = new IntersectionObserver((entries) => {
      entries.filter((en) => en.isIntersecting).forEach((en) => {
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${en.target.id}`));
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    links.forEach((a) => { const t = document.querySelector(a.getAttribute('href')); if (t) io.observe(t); });
  }

  async function boot() {
    setTheme(document.documentElement.dataset.theme || 'light');
    bind();
    $('today').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    config = await fetch('/api/config').then((r) => r.json());
    Voice.setServerTts(config.ai.sarvam);
    renderWardSeg();
    $('f-topic').innerHTML += config.topics.map((t) => `<option value="${t}">${t[0].toUpperCase() + t.slice(1)}</option>`).join('');
    $('u-status').innerHTML = Object.entries(I18N.STATUS).map(([k, s]) => `<button type="button" role="radio" data-status="${k}" aria-checked="${k === statusPick}" title="${esc(s.en)}">${ic(STATUS_ICON[k] || 'news')}${esc(s.en.split('.')[0])}</button>`).join('');
    if (!pin) askPin(); else refresh();
    setInterval(refresh, POLL_MS);
  }

  // Hooks for demo mode (same code paths as clicking).
  window.Admin = { issues: () => allIssues, refresh, addToAgenda, postUpdate, playSample, findIssue, setPin: (p) => { pin = p; sessionStorage.setItem('vgs.pin', p); $('pin').hidden = true; } };
  boot();
})();
