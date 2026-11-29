/*
 * Sarpanch dashboard: ranked issues, voice clips, agenda + votes,
 * spoken updates, impact metrics. Polls every few seconds so a villager's
 * new request shows up ranked within seconds.
 */
(function () {
  'use strict';
  const { I18N, Voice } = window;
  const $ = (id) => document.getElementById(id);
  const TOPIC_ICON = { water: '💧', roads: '🛣️', pension: '👵', ration: '🌾', health: '🏥', other: '📌' };
  const POLL_MS = 3000;
  let pin = sessionStorage.getItem('vgs.pin') || '';
  let config = null;
  let knownIssues = null; // Map id -> count, to flash changes
  let knownFeed = null;
  const expanded = new Set();

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const langName = (code) => I18N.langInfo(code).english;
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

  // ---------- stats + impact ----------
  function renderStats(s) {
    const items = [
      ['🗣️', s.requests, 'voice requests'], ['👥', s.people, 'villagers heard'], ['📊', s.issues, 'grouped issues'],
      ['🕐', s.last24h, 'in last 24 h'], ['📞', s.viaMissedCall, 'via missed call'], ['🗳️', s.votes, 'votes cast'],
    ];
    $('stats').innerHTML = items.map(([i, n, l]) => `<div class="stat"><div class="si">${i}</div><div><b>${n}</b><span>${l}</span></div></div>`).join('');
    $('ai-llm').textContent = s.ai.llm ? `🧠 LLM: ${s.ai.llm}` : '🧠 LLM key not set · keyword AI';
    $('ai-llm').className = `pill ${s.ai.llm ? 'on' : 'off'}`;
    $('ai-sarvam').textContent = s.ai.sarvam ? '🗣️ Sarvam: on' : '🗣️ Sarvam key not set · browser voice';
    $('ai-sarvam').className = `pill ${s.ai.sarvam ? 'on' : 'off'}`;
  }

  const donut = (icon, label, value, color) => `<div class="donut"><div class="d" style="--p:${value};--c:${color}"><b>${value}%</b></div><span>${icon} ${label}</span></div>`;
  const mini = (icon, label, value, note) => `<div class="mm"><span>${icon} ${label}${note ? `<small>${note}</small>` : ''}</span><b>${value}</b></div>`;

  function renderImpact(m) {
    const hours = m.speed.avgHoursToFirstUpdate;
    const speed = hours == null ? '—' : hours >= 48 ? `${(hours / 24).toFixed(1)} days` : `${hours} h`;
    const max = Math.max(m.reach.voices, m.reach.baselineSpeakers);
    $('impact').innerHTML = `
      <div class="impact-hero">
        <div><div class="x">${m.reach.multiple}×</div><span class="card-sub">reach</span></div>
        <div class="cmp">
          <div class="us"><span>🎤 ${m.reach.voices} by voice</span><i style="width:${(m.reach.voices / max) * 100}%"></i></div>
          <div><span>🪑 ${m.reach.baselineSpeakers} usually speak</span><i style="width:${(m.reach.baselineSpeakers / max) * 100}%"></i></div>
        </div>
      </div>
      <div class="donuts">
        ${donut('👩', 'Women', m.inclusion.womenPct, 'var(--yellow)')}
        ${donut('📖', "Can't read/write", m.inclusion.nonLiteratePct, 'var(--blue)')}
        ${donut('👵', 'Aged 60+', m.inclusion.elderlyPct, 'var(--orange)')}
        ${donut('🌐', 'Indian languages', m.inclusion.nonEnglishPct, 'var(--green)')}
      </div>
      <div class="mini-metrics">
        ${mini('🗓️', 'Top-5 issues on agenda', `${m.action.topOnAgenda}/${m.action.topIssues}`, `${m.action.resolved} resolved so far`)}
        ${mini('⏱️', 'Time to first voice update', speed, `${m.speed.requestsWithUpdate} requests have heard back`)}
      </div>`;
  }

  // ---------- ranked issues ----------
  function renderIssues(issues) {
    const prev = knownIssues;
    knownIssues = new Map(issues.map((g) => [g.id, g.requests]));
    $('updated-at').textContent = `⟳ updated ${new Date().toLocaleTimeString()}`;
    if (!issues.length) { $('issues').innerHTML = '<div class="empty-desk"><span>🔍</span>No issues match these filters</div>'; return; }
    const maxScore = Math.max(1, ...issues.map((g) => g.score));
    $('issues').innerHTML = issues.map((g, i) => {
      const fresh = prev && prev.get(g.id) !== g.requests;
      const agendaBadge = g.agenda
        ? `<span class="agenda-badge" title="Villager votes">✅ On agenda · 👍 ${g.agenda.yes} · 👎 ${g.agenda.no}</span>`
        : `<button class="btn primary" data-agenda="${g.id}">➕ Add to Gram Sabha agenda</button>`;
      const samples = expanded.has(g.id)
        ? `<div class="samples-box">${g.samples.map((s) => `
            <div class="sample-line"><button class="btn sm" data-clip="${g.id}:${s.id}" aria-label="Play clip">▶️</button>
              <div><div class="card-sub">${s.source === 'missed-call' ? '📞 missed call' : '📱 app'} · <b>${langName(s.lang)}</b> · ${ago(s.createdAt)}${s.audioUrl ? ' · 🎙️ real clip' : ''}</div>
              <div class="orig">“${esc(s.transcript)}”</div><div class="en">🇬🇧 ${esc(s.translation)}</div></div></div>`).join('')}</div>`
        : '';
      const rankCls = i < 3 ? ` r${i + 1}` : '';
      return `<div class="issue u-${g.urgency} ${fresh ? 'fresh' : ''} ${g.status === 'resolved' ? 'resolved' : ''}" style="animation-delay:${Math.min(i, 8) * 40}ms">
        <div class="rank${rankCls}">${i + 1}</div>
        <div class="issue-icon">${(I18N.ITEMS[g.object] || I18N.ITEMS.other).icon}</div>
        <div>
          <div class="issue-title">${esc(g.title)} ${g.status === 'resolved' ? '🎉' : ''}</div>
          <div class="issue-meta">
            ${g.isNew ? '<span class="tag new">🆕 new</span>' : ''}
            <span class="tag urg-${g.urgency}">${g.urgency === 'high' ? '🔴' : g.urgency === 'medium' ? '🟠' : '🟢'} ${g.urgency}</span>
            <span class="tag">🏘️ Ward ${g.ward}</span>
            <span class="tag">${TOPIC_ICON[g.topic] || '📌'} ${g.topic}</span>
            <span class="tag">🌐 ${g.languages.map(langName).join(' · ')}</span>
          </div>
          <div class="scorebar" title="score ${g.score} = people × urgency"><i style="width:${(g.score / maxScore) * 100}%"></i></div>
        </div>
        <div class="issue-side">
          <div class="people">👥 ${g.count}<small>people · score ${g.score}</small></div>
          <div class="issue-actions">
            <button class="btn" data-play="${g.id}" title="Play a villager's voice">▶️ Voice clip</button>
            <button class="btn" data-expand="${g.id}">${expanded.has(g.id) ? '▲' : '▼'} ${g.requests}</button>
            ${agendaBadge}
          </div>
        </div>
        ${samples}
      </div>`;
    }).join('');
    $('issues').issues = issues;
  }

  function findIssue(id) {
    return ($('issues').issues || []).find((g) => g.id === id);
  }

  function playSample(sample) {
    if (!sample) return;
    toast(`▶️ ${langName(sample.lang)}: “${sample.transcript.slice(0, 60)}”`);
    Voice.playClip(sample.audioUrl, sample.transcript, sample.lang);
  }

  // ---------- agenda / updates / feed ----------
  function renderAgenda(items) {
    $('agenda').innerHTML = items.length ? items.map((a) => {
      const total = a.yes + a.no;
      const yp = total ? Math.round((a.yes / total) * 100) : 0;
      return `<div class="agenda-item"><div><b>${a.icon} ${esc(a.title)}</b> <span class="tag">🏘️ ${a.ward}</span></div>
        <div class="card-sub">🔊 “${esc(a.promptEn)}” <button class="btn sm" data-say-agenda="${a.id}" aria-label="Play prompt">▶️</button></div>
        <div class="vote-bar" role="img" aria-label="${a.yes} yes, ${a.no} no">${total ? `<i class="y" style="width:${yp}%">${a.yes ? '👍 ' + a.yes : ''}</i><i class="n" style="width:${100 - yp}%">${a.no ? '👎 ' + a.no : ''}</i>` : ''}</div>
        <div class="vote-meta"><span>👥 ${total} voted</span><span>${total ? yp + '% yes' : 'waiting for votes'}</span></div></div>`;
    }).join('') : '<div class="empty-desk"><span>🗓️</span>Add issues from the ranked list ➕</div>';
    $('agenda').items = items;
  }

  function renderUpdates(items) {
    $('updates').innerHTML = items.slice(0, 5).map((u) => `<div class="feed-item"><span class="e">${u.statusKey ? I18N.STATUS[u.statusKey].icon : '📢'}</span>
      <div style="flex:1">${esc(u.text.en)}<div class="card-sub">${ago(u.createdAt)}</div></div><button class="btn sm" data-say-update="${u.id}" title="Hear it in Hindi">▶️ हिं</button></div>`).join('');
    $('updates').items = items;
  }

  function renderFeed(requests) {
    const prev = knownFeed;
    knownFeed = new Set(requests.map((r) => r.id));
    $('feed').innerHTML = requests.map((r) => `<div class="feed-item ${prev && !prev.has(r.id) ? 'fresh' : ''}"><span class="e">${r.source === 'missed-call' ? '📞' : TOPIC_ICON[r.topic]}</span>
      <div><b>Ward ${r.ward}</b> · ${esc(r.summary)}
      <div class="card-sub">${langName(r.lang)} · ${r.urgency} · ${r.engine} · ${ago(r.createdAt)}</div></div></div>`).join('');
    if (prev && requests.some((r) => !prev.has(r.id))) {
      const r = requests.find((x) => !prev.has(x.id));
      toast(`🆕 New voice request · Ward ${r.ward}: ${r.summary}`);
    }
  }

  function fillIssueSelect(issues) {
    const sel = $('u-issue');
    const keep = sel.value;
    sel.innerHTML = '<option value="">📢 Whole panchayat</option>' + issues.map((g) => `<option value="${g.id}">${(I18N.ITEMS[g.object] || I18N.ITEMS.other).icon} W${g.ward} · ${esc(g.title)}</option>`).join('');
    sel.value = keep;
  }

  // ---------- refresh loop ----------
  async function refresh() {
    if (!pin) return;
    try {
      const qs = `?ward=${$('f-ward').value}&topic=${$('f-topic').value}`;
      const [stats, impact, issues, agenda, feed, updates] = await Promise.all([
        api('/api/admin/stats'), api('/api/admin/impact'), api(`/api/admin/issues${qs}`),
        api('/api/admin/agenda'), api('/api/admin/feed'), api('/api/admin/updates'),
      ]);
      renderStats(stats);
      renderImpact(impact);
      renderIssues(issues.issues);
      renderAgenda(agenda.items);
      renderFeed(feed.requests);
      renderUpdates(updates.items);
      if (!$('u-issue').options.length || $('u-issue').options.length - 1 !== issues.issues.length) fillIssueSelect(issues.issues);
    } catch (e) {
      if (e.message !== 'PIN required') $('updated-at').textContent = `⚠️ ${e.message} — retrying`;
    }
  }

  async function addToAgenda(groupId) {
    await api('/api/admin/agenda', { method: 'POST', body: { groupId } });
    toast('🗓️ Added — villagers will hear the vote prompt');
    await refresh();
  }

  async function postUpdate(groupId, statusKey, text) {
    const out = await api('/api/admin/updates', { method: 'POST', body: { groupId, statusKey, text } });
    $('u-note').textContent = out.note || '✅ Sent · spoken in Hindi, Telugu, Tamil, Marathi, Bengali, English';
    toast('📣 Update sent to villagers');
    await refresh();
    return out.update;
  }

  // ---------- wiring ----------
  function bind() {
    $('pin-form').onsubmit = async (e) => {
      e.preventDefault();
      const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('pin-input').value }) });
      if (!res.ok) { toast('❌ Wrong PIN'); $('pin-input').select(); return; }
      pin = $('pin-input').value;
      sessionStorage.setItem('vgs.pin', pin);
      $('pin').hidden = true;
      refresh();
    };
    $('f-ward').onchange = $('f-topic').onchange = () => { knownIssues = null; refresh(); };
    $('issues').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.agenda) addToAgenda(b.dataset.agenda);
      if (b.dataset.play) playSample(findIssue(b.dataset.play)?.samples[0]);
      if (b.dataset.expand) { expanded.has(b.dataset.expand) ? expanded.delete(b.dataset.expand) : expanded.add(b.dataset.expand); refresh(); }
      if (b.dataset.clip) {
        const [gid, sid] = b.dataset.clip.split(':');
        playSample(findIssue(gid)?.samples.find((s) => s.id === sid));
      }
    };
    $('agenda').onclick = (e) => {
      const id = e.target.closest('button')?.dataset.sayAgenda;
      const a = ($('agenda').items || []).find((x) => x.id === id);
      if (a) Voice.speak(a.promptEn, 'en');
    };
    $('updates').onclick = (e) => {
      const id = e.target.closest('button')?.dataset.sayUpdate;
      const u = ($('updates').items || []).find((x) => x.id === id);
      if (u) Voice.speak(u.text.hi || u.text.en, u.text.hi ? 'hi' : 'en');
    };
    $('update-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await postUpdate($('u-issue').value, $('u-status').value, $('u-text').value);
        $('u-text').value = '';
      } catch (err) { toast(`⚠️ ${err.message}`); }
    };
    $('u-mic').onclick = async () => {
      const l = Voice.listen('en', { continuous: false, onInterim: (t) => { $('u-text').value = t; } });
      if (!l) return toast('🎤 Speech recognition not available in this browser — type instead');
      $('u-mic').textContent = '⏺️';
      try { $('u-text').value = await l.done; } catch (err) { toast(`🎤 ${err.message}`); }
      $('u-mic').textContent = '🎤';
    };
    $('reset').onclick = async () => {
      if (!confirm('Reload the 30 sample requests? New requests will be cleared.')) return;
      await api('/api/admin/reset', { method: 'POST' });
      knownIssues = knownFeed = null;
      toast('♻️ Demo data reloaded');
      refresh();
    };
  }

  async function boot() {
    bind();
    config = await fetch('/api/config').then((r) => r.json());
    Voice.setServerTts(config.ai.sarvam);
    $('f-ward').innerHTML += config.wards.map((w) => `<option value="${w.id}">Ward ${w.id} · ${w.name}</option>`).join('');
    $('f-topic').innerHTML += config.topics.map((t) => `<option value="${t}">${TOPIC_ICON[t]} ${t}</option>`).join('');
    $('u-status').innerHTML += Object.entries(I18N.STATUS).map(([k, s]) => `<option value="${k}">${s.icon} ${s.en}</option>`).join('');
    $('u-status').value = 'approved';
    if (!pin) askPin(); else refresh();
    setInterval(refresh, POLL_MS);
  }

  // Hooks for demo mode (same code paths as clicking).
  window.Admin = { refresh, addToAgenda, postUpdate, playSample, findIssue, setPin: (p) => { pin = p; sessionStorage.setItem('vgs.pin', p); $('pin').hidden = true; } };
  boot();
})();
