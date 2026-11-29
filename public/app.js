/*
 * Voice Gram Sabha — villager app.
 * Flow: language -> phone + ward -> big mic -> spoken confirmation -> send.
 * Tabs: speak · vote · news · simulated missed call.
 * Every screen speaks; text is kept to a few words, numbers or icons.
 */
(function () {
  'use strict';
  const { I18N, Voice } = window;
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = 'vgs.user';
  const ic = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="/icons.svg#${id}"/></svg>`;
  const OBJECT_ICON = { handpump: 'handpump', tank: 'tank', water: 'water', drain: 'drain', streetlight: 'streetlight', road: 'road', pension: 'pension', ration: 'ration', clinic: 'clinic', other: 'other' };
  const objIcon = (o) => OBJECT_ICON[o] || 'other';
  const LANG_COLOR = { hi: '#C2491D', te: '#0E7C6B', ta: '#1E2A78', mr: '#7B3FA0', bn: '#A36A00', en: '#2563A6' };
  const STATUS_ICON = { approved: 'check', inspection: 'people', agenda: 'vote', forwarded: 'news', inprogress: 'spark', done: 'check' };

  // Extra phrases a villager can tap when the browser can't do speech recognition.
  const SAMPLES = {
    hi: ['हमारे वार्ड का हैंडपंप दो महीने से खराब है', 'तीन महीने से पेंशन नहीं आई', 'स्कूल की सड़क में बड़े गड्ढे हैं', 'राशन कार्ड अभी तक नहीं मिला'],
    te: ['మా వార్డులో బోరు పంపు పాడైపోయింది', 'మూడు నెలలుగా పింఛన్ రాలేదు', 'రోడ్డు మీద గుంతలు ఉన్నాయి', 'ఆసుపత్రిలో డాక్టర్ లేరు'],
    ta: ['எங்கள் வார்டில் கை பம்பு பழுது', 'மூன்று மாதமாக ஓய்வூதியம் வரவில்லை', 'சாலையில் பெரிய பள்ளம் உள்ளது'],
    mr: ['आमच्या वार्डातील हातपंप खराब आहे', 'तीन महिने पेन्शन मिळाली नाही', 'रस्ता खूप खराब आहे'],
    bn: ['আমাদের ওয়ার্ডের নলকূপ নষ্ট', 'তিন মাস পেনশন পাইনি', 'রাস্তায় বড় গর্ত'],
    en: ['The handpump in our ward has been broken for two months', 'My old-age pension has not come for three months', 'The road to the school has big potholes'],
  };

  const state = Object.assign(
    { lang: null, phone: '', ward: null, gender: null, literate: null, config: null, pending: null },
    JSON.parse(localStorage.getItem(STORE_KEY) || '{}'),
  );
  const persist = () => localStorage.setItem(STORE_KEY, JSON.stringify({ lang: state.lang, phone: state.phone, ward: state.ward, gender: state.gender, literate: state.literate }));

  // ---------- small helpers ----------
  async function api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || res.statusText), { status: res.status, json });
    return json;
  }

  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }

  const lang = () => state.lang || 'en';
  const say = (key, vars) => Voice.speak(I18N.prompt(lang(), key, vars), lang());
  const vibrate = (ms = 30) => navigator.vibrate && navigator.vibrate(ms);
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Make any button "glow" while its audio plays. */
  async function playing(btn, fn) {
    btn.classList.add('playing');
    try { await fn(); } finally { btn.classList.remove('playing'); }
  }

  let idleHint = null;
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
    const tabbed = ['s-speak', 's-vote', 's-updates', 's-call'].includes(id);
    $('tabbar').hidden = !tabbed;
    document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
    const step = id === 's-lang' ? 0 : id === 's-login' ? 1 : 2;
    const stepIcons = ['globe', 'call', 'mic'];
    document.querySelectorAll('.steps').forEach((el) => {
      el.querySelectorAll('i').forEach((i, n) => {
        i.className = n < step ? 'done' : n === step ? 'on' : '';
        i.innerHTML = n < step ? ic('check') : ic(stepIcons[n]);
      });
      el.querySelectorAll('u').forEach((u, n) => { u.className = n < step ? 'done' : ''; });
    });
    clearTimeout(idleHint);
    window.scrollTo(0, 0);
  }

  function banner(kind, msg) {
    const b = $('banner');
    b.hidden = !kind;
    b.className = `banner ${kind || ''}`;
    b.textContent = msg || '';
  }
  window.addEventListener('offline', () => banner('warn', '📶 ✗  — saved, will retry'));
  window.addEventListener('online', () => { banner(null); toast('📶 ✓'); });

  function refreshHeader() {
    const info = I18N.langInfo(lang());
    $('cur-lang').textContent = state.lang ? info.name : '—';
    $('cur-ward').textContent = state.ward || '—';
    document.documentElement.lang = lang();
    const tabs = (I18N.TABS && I18N.TABS[lang()]) || I18N.TABS.en;
    document.querySelectorAll('[data-tab-label]').forEach((el) => { el.textContent = tabs[el.dataset.tabLabel]; });
  }

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('vgs.theme', t);
    $('btn-theme').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
    document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#0F1129' : '#FBF5EA';
  }

  // ---------- 1. language ----------
  function renderLangs() {
    const grid = $('lang-grid');
    grid.innerHTML = '';
    for (const l of I18N.LANGS) {
      const b = document.createElement('button');
      b.className = 'lang-tile' + (state.lang === l.code ? ' selected' : '');
      b.style.setProperty('--c', LANG_COLOR[l.code]);
      b.setAttribute('aria-label', `${l.english} ${l.name}`);
      b.innerHTML = `<span class="glyph">${l.glyph}</span><span class="name">${l.name}<small>${l.english}</small></span>${ic('speaker', 'spk')}`;
      b.onclick = () => setLang(l.code);
      grid.appendChild(b);
    }
  }

  async function setLang(code) {
    vibrate();
    state.lang = code;
    persist();
    refreshHeader();
    renderLangs();
    await Voice.speak(I18N.langInfo(code).name, code);
    if (Voice.voicesLoaded() && !Voice.hasVoiceFor(code)) toast(`🔈 ${I18N.langInfo(code).english}: device voice missing, using default`);
    if (state.phone && state.ward) goSpeak();
    else goLogin();
  }

  // ---------- 2. phone login (no password) ----------
  function renderNumpad() {
    const pad = $('numpad');
    pad.innerHTML = '';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    for (const k of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      if (k === 'del') { b.className = 'k-del'; b.innerHTML = ic('redo'); b.setAttribute('aria-label', 'Delete'); }
      else if (k === 'ok') { b.className = 'k-ok'; b.innerHTML = ic('check'); b.setAttribute('aria-label', 'Done'); }
      else b.textContent = k;
      b.onclick = () => {
        vibrate(15);
        const input = $('phone');
        if (k === 'del') input.value = input.value.slice(0, -1);
        else if (k === 'ok') { if (input.value.length === 10) Voice.speak(spellDigits(input.value), lang()); }
        else if (input.value.length < 10) input.value += k;
        phoneChanged();
      };
      pad.appendChild(b);
    }
  }
  const spellDigits = (s) => s.split('').join(' ');
  function phoneChanged() {
    const v = $('phone').value.replace(/\D/g, '').slice(0, 10);
    $('phone').value = v;
    $('phone-box').classList.toggle('full', v.length === 10);
    if (v.length === 10 && !state.ward) say('pickWard');
  }

  function renderWards() {
    const grid = $('ward-grid');
    grid.innerHTML = '';
    for (const w of (state.config?.wards || [1, 2, 3, 4].map((id) => ({ id, name: '' })))) {
      const b = document.createElement('button');
      b.className = 'ward-btn';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(state.ward === w.id));
      b.setAttribute('aria-label', `Ward ${w.id} ${w.name}`);
      b.innerHTML = `${ic('house')}<b>${w.id}</b><small>${escapeHtml(w.name || '')}</small>`;
      b.onclick = () => {
        state.ward = w.id;
        vibrate();
        renderWards();
        Voice.speak(`${I18N.WARD_WORD[lang()] || 'Ward'} ${w.id}`, lang());
      };
      grid.appendChild(b);
    }
    document.querySelectorAll('.opt-btn').forEach((b) => b.setAttribute('aria-pressed', String(state[b.dataset.opt] === b.dataset.val)));
  }

  async function goLogin() {
    show('s-login');
    $('phone').value = state.phone || '';
    phoneChanged();
    renderWards();
    await say('enterPhone');
  }

  async function login(phone = $('phone').value, ward = state.ward) {
    phone = String(phone).replace(/\D/g, '');
    if (phone.length !== 10) { vibrate(120); $('phone-box').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 240); return say('enterPhone'); }
    if (!ward) { vibrate(120); $('ward-grid').animate([{ transform: 'scale(1.03)' }, { transform: 'none' }], 300); return say('pickWard'); }
    try {
      const { user } = await api('/api/login', { method: 'POST', body: { phone, lang: state.lang, ward, gender: state.gender, literate: state.literate } });
      Object.assign(state, { phone: user.phone, ward: user.ward });
      persist();
      refreshHeader();
      goSpeak();
    } catch (e) {
      toast(`⚠️ ${e.message}`);
    }
  }

  // ---------- 3. speak a need ----------
  let session = null; // { listener, recorder, tick, timer }

  const PILL = {
    idle: () => `${ic('hand')} ${ic('mic')}`,
    listening: (s = 0) => `<span class="dot"></span> 0:${String(s).padStart(2, '0')} · ${ic('stop')}`,
    processing: () => `${ic('spark')} …`,
    confirm: () => `${ic('check')} / ${ic('redo')}`,
    sent: () => ic('check'),
  };
  function setState(st) {
    $('s-speak').dataset.state = st;
    $('state-pill').innerHTML = PILL[st] ? PILL[st]() : '';
    $('mic-use').setAttribute('href', `/icons.svg#${st === 'listening' ? 'stop' : 'mic'}`);
    $('mic').setAttribute('aria-label', st === 'listening' ? 'Tap to stop' : 'Tap to speak');
  }

  function speakView(view) {
    setState(view);
    $('speak-idle').hidden = !['idle', 'listening', 'processing'].includes(view);
    $('speak-confirm').hidden = view !== 'confirm';
    $('speak-sent').hidden = view !== 'sent';
    $('fallback').hidden = !(view === 'idle' && (!Voice.canListen || state.forceFallback));
  }

  function renderChips() {
    const box = $('chips');
    box.innerHTML = '';
    for (const key of I18N.CHIPS) {
      const b = document.createElement('button');
      b.className = 'topic-chip';
      const phrase = I18N.CHIP_PHRASES[key][lang()] || I18N.CHIP_PHRASES[key].en;
      b.setAttribute('aria-label', phrase);
      b.innerHTML = ic(objIcon(key));
      b.onclick = () => { vibrate(); confirmNeed(phrase, null); };
      box.appendChild(b);
    }
  }

  function renderSamples() {
    const list = $('samples');
    list.innerHTML = '';
    for (const text of SAMPLES[lang()] || SAMPLES.en) {
      const b = document.createElement('button');
      b.className = 'sample';
      b.innerHTML = `${ic('speaker')}<span></span>`;
      b.lastChild.textContent = text;
      b.onclick = () => confirmNeed(text, null);
      list.appendChild(b);
    }
  }

  function goSpeak() {
    show('s-speak');
    speakView('idle');
    renderChips();
    renderSamples();
    $('live-text').textContent = '';
    $('hand').style.display = localStorage.getItem('vgs.seen') ? 'none' : '';
    say('tapToSpeak');
    loadVotes(true);
    // Zero-reading onboarding: if nothing happens, show the pointing hand and repeat the spoken hint.
    idleHint = setTimeout(() => { if (!session && $('s-speak').dataset.state === 'idle' && !$('s-speak').hidden) { $('hand').style.display = ''; say('tapToSpeak'); } }, 9000);
  }

  async function startRecording() {
    Voice.stopSpeaking();
    clearTimeout(idleHint);
    vibrate(40);
    setState('listening');
    $('hand').style.display = 'none';
    $('live-text').textContent = '…';
    localStorage.setItem('vgs.seen', '1');
    const recorder = await Voice.startRecorder();
    if (!recorder && navigator.mediaDevices) banner('warn', '🎤 🚫  — allow microphone');
    const t0 = Date.now();
    const tick = setInterval(() => {
      const sec = Math.floor((Date.now() - t0) / 1000);
      $('mic-wrap').style.setProperty('--p', Math.min(100, ((Date.now() - t0) / 30000) * 100));
      $('state-pill').innerHTML = PILL.listening(sec);
    }, 200);
    const listener = Voice.listen(state.lang, { onInterim: (t) => { $('live-text').textContent = t; } });
    if (!listener && recorder && !state.config?.ai?.sarvam) state.forceFallback = true;
    session = { listener, recorder, tick, timer: setTimeout(stopRecording, 30000) };
    if (!listener && !recorder) { clearInterval(tick); session = null; resetMic(); state.forceFallback = true; speakView('idle'); toast('🎤 ✗ → 💬'); }
  }

  function resetMic() {
    $('mic').classList.remove('busy');
    $('mic-wrap').style.setProperty('--p', 0);
  }

  async function stopRecording() {
    if (!session) return;
    const { listener, recorder, timer, tick } = session;
    session = null;
    clearTimeout(timer);
    clearInterval(tick);
    vibrate(40);
    setState('processing');
    let text = '';
    if (listener) {
      listener.stop();
      try { text = await listener.done; } catch (e) {
        state.forceFallback = true;
        toast(`🎤 ${e.code || e.message} → 💬`);
      }
    }
    const clip = recorder ? await recorder.stop() : null;
    // Sarvam's Indian-language STT is more accurate than the browser's: prefer it when a key is set,
    // keep the browser transcript as the fallback. Either way the villager hears the read-back first.
    if (clip && state.config?.ai?.sarvam) {
      try {
        const out = await api('/api/transcribe', { method: 'POST', body: { audio: clip.dataUrl, lang: state.lang } });
        if (out.transcript) text = out.transcript;
      } catch (e) { /* keep browser text */ }
    }
    resetMic();
    if (!text) {
      state.pendingClip = clip;
      speakView('idle');
      $('hand').style.display = '';
      $('live-text').textContent = '🔁';
      return say('didNotHear');
    }
    confirmNeed(text, clip);
  }

  async function confirmNeed(text, clip) {
    state.pending = { text, clip: clip || state.pendingClip || null };
    state.pendingClip = null;
    $('heard').textContent = `“${text}”`;
    $('heard-ward').textContent = state.ward || '—';
    $('me-avatar').setAttribute('href', `/icons.svg#${state.gender === 'm' ? 'man' : 'woman'}`);
    $('heard-topic').hidden = true;
    speakView('confirm');
    api('/api/preview', { method: 'POST', body: { transcript: text, lang: state.lang, ward: state.ward } })
      .then((p) => { $('heard-topic').innerHTML = ic(objIcon(p.object)); $('heard-topic').hidden = false; })
      .catch(() => {});
    await say('gotIt', { text });
    if (state.pending && state.pending.text === text) await say('pressTick');
  }

  async function sendNeed(text = state.pending?.text, audio = state.pending?.clip?.dataUrl, source = 'app') {
    $('send').disabled = true;
    $('send').classList.add('busy');
    Voice.stopSpeaking();
    try {
      const out = await api('/api/requests', {
        method: 'POST',
        body: { phone: state.phone, lang: state.lang, ward: state.ward, transcript: text, audio, source },
      });
      state.pending = null;
      state.forceFallback = false;
      $('sent-count').textContent = out.group.people;
      speakView('sent');
      celebrate(out.group.people);
      vibrate([30, 60, 30]);
      await say('sent', { n: out.group.people });
      return out;
    } catch (e) {
      toast(`⚠️ ${e.message}`);
      if (e.status === 422) { speakView('idle'); say('didNotHear'); }
      return null;
    } finally {
      $('send').disabled = false;
      $('send').classList.remove('busy');
    }
  }

  /** Confetti + a little crowd of villagers so she sees she is one of many. */
  function celebrate(people) {
    const colors = ['#F4A50F', '#0E7C6B', '#E2673A', '#1E2A78', '#FFD36B'];
    $('confetti').innerHTML = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2;
      const d = 95 + Math.random() * 55;
      return `<i style="--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--r:${Math.random() * 540}deg;background:${colors[i % 5]};animation-delay:${i * 10}ms"></i>`;
    }).join('');
    const faces = ['woman', 'man', 'elder', 'woman', 'man', 'elder'];
    const shown = Math.min(people, 5);
    $('crowd').innerHTML = Array.from({ length: shown }, (_, i) => `<span class="face" style="animation-delay:${i * 90}ms">${ic(faces[i])}</span>`).join('')
      + (people > shown ? `<span class="face more" style="animation-delay:${shown * 90}ms">+${people - shown}</span>` : '');
    const steps = [...document.querySelectorAll('.journey span')];
    steps.forEach((el, i) => { el.classList.toggle('on', i === 0); });
    steps.slice(1).forEach((el, i) => setTimeout(() => el.classList.add('on'), 700 + i * 600));
  }

  // ---------- 4. voting ----------
  let voteItems = [];
  async function loadVotes(badgeOnly = false) {
    if (!state.phone) return [];
    try {
      const { items } = await api(`/api/agenda?lang=${lang()}&phone=${state.phone}`);
      voteItems = items;
      const open = items.filter((i) => !i.myVote).length;
      $('vote-badge').hidden = !open;
      $('vote-badge').textContent = open;
      if (!badgeOnly) renderVotes(items);
      return items;
    } catch (e) {
      return [];
    }
  }

  function bars(item) {
    const total = Math.max(1, item.yes + item.no);
    return `<div class="results"><div class="stack"><i class="y" style="width:${(item.yes / total) * 100}%"></i><i class="n" style="width:${(item.no / total) * 100}%"></i></div>
      <div class="legend"><span class="y">${ic('check')} ${item.yes}</span><span class="n">${item.no} ${ic('cross')}</span></div></div>`;
  }

  function renderVotes(items) {
    const list = $('vote-list');
    list.innerHTML = '';
    if (!items.length) { list.innerHTML = `<div class="empty">${ic('vote')}</div>`; return; }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'card' + (item.myVote ? ' done' : '');
      card.innerHTML = `
        <div class="card-hero">
          <span class="topic-art">${ic(objIcon(item.object))}</span>
          <div><div class="card-title">${escapeHtml(I18N.itemLabel(item.object, lang()))}</div>
            <div class="card-meta"><span class="tag">${ic('house')} ${item.ward}</span><span class="tag">${ic('people')} ${item.yes + item.no}</span></div></div>
          <button class="play-btn" aria-label="Play question">${ic('speaker')}</button>
        </div>
        <div class="vote-row">
          <button class="v-voice" aria-label="Answer by voice">${ic('mic')}</button>
          <button class="v-yes ${item.myVote === 'yes' ? 'v-picked' : item.myVote ? 'v-dim' : ''}" aria-label="Yes">${ic('check')}</button>
          <button class="v-no ${item.myVote === 'no' ? 'v-picked' : item.myVote ? 'v-dim' : ''}" aria-label="No">${ic('cross')}</button>
        </div>
        ${item.myVote ? bars(item) : ''}`;
      const play = card.querySelector('.play-btn');
      play.onclick = () => playing(play, () => Voice.speak(item.prompt, lang()));
      card.querySelector('.v-yes').onclick = () => castVote(item, 'yes');
      card.querySelector('.v-no').onclick = () => castVote(item, 'no');
      card.querySelector('.v-voice').onclick = () => voiceVote(item);
      list.appendChild(card);
    }
  }

  async function castVote(item, vote, transcript) {
    vibrate(40);
    try {
      await api('/api/votes', { method: 'POST', body: { phone: state.phone, agendaId: item.id, vote, transcript } });
      await loadVotes();
      await say('voteThanks');
    } catch (e) {
      if (e.status === 422) return say('didNotHear');
      toast(`⚠️ ${e.message}`);
    }
  }

  async function voiceVote(item) {
    await Voice.speak(item.prompt, lang());
    await Voice.beep(990, 200);
    const listener = Voice.listen(state.lang, { continuous: false });
    if (!listener) { toast('🎤 ✗ → ✓ / ✗'); return; }
    const guard = setTimeout(() => listener.stop(), 6000);
    let heard = '';
    try { heard = await listener.done; } catch (e) { /* ignore */ }
    clearTimeout(guard);
    const vote = I18N.parseYesNo(heard);
    if (!vote) { toast(`🎤 “${heard || '…'}” ?`); return say('didNotHear'); }
    toast(vote === 'yes' ? `✓ “${heard}”` : `✗ “${heard}”`);
    return castVote(item, vote, heard);
  }

  async function goVote() {
    show('s-vote');
    const items = await loadVotes();
    const next = items.find((i) => !i.myVote);
    if (!items.length) return say('noVotes');
    if (next) Voice.speak(next.prompt, lang());
  }

  // ---------- 5. updates ----------
  let updates = [];
  async function goUpdates() {
    show('s-updates');
    try {
      ({ items: updates } = await api(`/api/updates?lang=${lang()}&ward=${state.ward || ''}`));
    } catch (e) { updates = []; }
    const list = $('update-list');
    list.innerHTML = '';
    if (!updates.length) { list.innerHTML = `<div class="empty">${ic('news')}</div>`; return say('noUpdates'); }
    for (const u of updates) {
      const card = document.createElement('div');
      card.className = 'card update-card' + (u.mine ? ' mine' : '');
      card.innerHTML = `<span class="u-icon">${ic(objIcon(u.object))}</span>
        <div><div class="update-text"></div>
          <div class="update-sub"><span class="tag">${ic(STATUS_ICON[u.statusKey] || 'news')}</span><span class="tag">${ic('house')} ${u.ward || '·'}</span><span class="tag">${ago(u.createdAt)}</span>${u.lang !== lang() ? `<span class="tag">${ic('globe')} EN</span>` : ''}</div></div>
        <button class="play-btn" aria-label="Play update">${ic('play')}</button>`;
      card.querySelector('.update-text').textContent = u.text;
      const pb = card.querySelector('.play-btn');
      pb.onclick = () => playing(pb, () => Voice.speak(u.text, u.lang));
      list.appendChild(card);
    }
    say('updatesIntro');
  }

  function ago(iso) {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
  }

  async function playAllUpdates() {
    const btn = $('updates-all');
    await playing(btn, async () => {
      await say('updatesIntro');
      const cards = [...document.querySelectorAll('#update-list .play-btn')];
      for (const [i, u] of updates.slice(0, 5).entries()) {
        cards[i] && cards[i].classList.add('playing');
        await Voice.speak(u.text, u.lang);
        cards[i] && cards[i].classList.remove('playing');
      }
    });
  }

  // ---------- 6. simulated missed call (IVR) ----------
  let call = null;
  function step(text, me) {
    const d = document.createElement('div');
    d.className = 'call-step' + (me ? ' me' : '');
    d.textContent = text;
    $('call-steps').appendChild(d);
    $('call-steps').scrollTop = 1e6;
  }
  function callStatus(icon, ringing) {
    $('call-status').innerHTML = ic(icon);
    $('call-status').classList.toggle('ringing', Boolean(ringing));
  }
  function keysLive(on) {
    document.querySelectorAll('#keypad [data-key]').forEach((b) => { b.disabled = !on; b.classList.toggle('live', on); });
  }

  async function ivrListen() {
    callStatus('mic');
    await Voice.beep(880, 400);
    const listener = Voice.listen(state.lang, { continuous: false });
    let heard = '';
    if (listener) {
      const guard = setTimeout(() => listener.stop(), 12000);
      try { heard = await listener.done; } catch (e) { /* fall back below */ }
      clearTimeout(guard);
    }
    if (!heard) {
      // Demo-safe: without a working mic we use a sample phrase, clearly marked.
      const pool = SAMPLES[lang()] || SAMPLES.en;
      heard = pool[Math.floor(Math.random() * pool.length)];
      step(`🧪 ${heard}`, true);
    } else step(`🗣 ${heard}`, true);
    return heard;
  }

  async function startCall() {
    if (call) return;
    call = { heard: '' };
    $('call-steps').innerHTML = '';
    $('call-start').disabled = true;
    callStatus('call', true);
    step('📞 → 1800-120-4567 (missed call, free)');
    await Voice.beep(440, 300); await Voice.beep(440, 300);
    if (!call) return;
    step('↩ Call back from Gram Sabha');
    callStatus('speaker');
    await say('ivrWelcome');
    if (!call) return;
    await ivrRecord();
  }

  async function ivrRecord() {
    call.heard = await ivrListen();
    if (!call) return;
    callStatus('speaker');
    await say('gotIt', { text: call.heard });
    if (!call) return;
    await say('ivrPress');
    keysLive(true);
  }

  async function ivrKey(key) {
    if (!call) return;
    vibrate(30);
    await Voice.beep(1200 + Number(key) * 80, 120);
    if (key === '1') {
      keysLive(false);
      const out = await sendNeed(call.heard, null, 'missed-call');
      show('s-call');
      if (out) step(`✓ Sent · 👥 ${out.group.people}`);
      await say('ivrBye');
      endCall();
    } else if (key === '2') {
      keysLive(false);
      step('🔁');
      await ivrRecord();
    } else if (key === '3') {
      const { items } = await api(`/api/updates?lang=${lang()}&ward=${state.ward || ''}`);
      step('📢 Updates');
      for (const u of items.slice(0, 2)) await Voice.speak(u.text, u.lang);
    }
  }

  function endCall() {
    call = null;
    Voice.stopSpeaking();
    keysLive(false);
    $('call-start').disabled = false;
    callStatus('call');
  }

  // ---------- wiring ----------
  function bind() {
    $('hello').onclick = () => playing($('hello'), async () => {
      for (const l of I18N.LANGS.slice(0, 5)) await Voice.speak(l.name, l.code);
      await Voice.speak('Choose your language', 'en');
    });
    $('btn-lang').onclick = () => { show('s-lang'); Voice.speak('भाषा चुनिए. Choose your language.', 'hi'); };
    $('btn-me').onclick = goLogin;
    $('btn-theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    $('login-go').onclick = () => login();
    $('phone').addEventListener('input', phoneChanged);
    $('phone').addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
    document.querySelectorAll('.opt-btn').forEach((b) => {
      b.onclick = () => { state[b.dataset.opt] = state[b.dataset.opt] === b.dataset.val ? null : b.dataset.val; persist(); renderWards(); vibrate(); };
    });
    document.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => playing(b, () => say(b.dataset.say)); });
    $('mic').onclick = () => (session ? stopRecording() : startRecording());
    $('redo').onclick = () => { state.pending = null; Voice.stopSpeaking(); speakView('idle'); $('live-text').textContent = ''; say('tapToSpeak'); };
    $('send').onclick = () => sendNeed();
    $('heard-play').onclick = () => playing($('heard-play'), async () => { await say('gotIt', { text: state.pending?.text || '' }); await say('pressTick'); });
    $('sent-again').onclick = goSpeak;
    $('type-form').onsubmit = (e) => { e.preventDefault(); const v = $('type-input').value.trim(); if (v) { $('type-input').value = ''; confirmNeed(v, null); } };
    $('updates-all').onclick = playAllUpdates;
    $('vote-listen').onclick = () => playing($('vote-listen'), async () => {
      const next = voteItems.find((i) => !i.myVote) || voteItems[0];
      return next ? Voice.speak(next.prompt, lang()) : say('noVotes');
    });
    $('call-start').onclick = startCall;
    $('call-end').onclick = endCall;
    document.querySelectorAll('#keypad [data-key]').forEach((b) => { b.onclick = () => ivrKey(b.dataset.key); });
    const tabs = { 's-speak': goSpeak, 's-vote': goVote, 's-updates': goUpdates, 's-call': () => show('s-call') };
    document.querySelectorAll('.tabbar button').forEach((b) => { b.onclick = () => { Voice.stopSpeaking(); tabs[b.dataset.tab](); }; });
    setInterval(() => { const d = new Date(); $('fp-clock').textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }, 10000);
  }

  async function boot() {
    bind();
    setTheme(document.documentElement.dataset.theme || 'light');
    renderNumpad();
    renderLangs();
    refreshHeader();
    try {
      state.config = await api('/api/config');
      Voice.setServerTts(state.config.ai.sarvam);
    } catch (e) { banner('warn', '📶 ✗'); }
    if (!state.lang) show('s-lang');
    else if (!state.phone || !state.ward) goLogin();
    else goSpeak();
  }

  // Hooks used by the scripted demo (demo.html) — same code paths as a real user.
  window.App = {
    state, setLang, login, goSpeak, goVote, goUpdates, confirmNeed, castVote, loadVotes,
    send: () => sendNeed(),
    /** Demo only: animate the mic as if the words were being spoken, then confirm. */
    simulateSpeech: async (text) => {
      goSpeak();
      Voice.stopSpeaking();
      clearTimeout(idleHint);
      setState('listening');
      $('hand').style.display = 'none';
      const words = text.split(' ');
      for (let i = 1; i <= words.length; i++) {
        $('live-text').textContent = words.slice(0, i).join(' ');
        $('mic-wrap').style.setProperty('--p', (i / words.length) * 40);
        $('state-pill').innerHTML = PILL.listening(Math.round(i * 0.4));
        await new Promise((r) => setTimeout(r, 260));
      }
      setState('processing');
      await new Promise((r) => setTimeout(r, 500));
      resetMic();
      return confirmNeed(text, null);
    },
    voteByVoice: async (item, heard) => {
      await Voice.speak(item.prompt, lang());
      await Voice.beep(990, 200);
      toast(`🎤 “${heard}”`);
      return castVote(item, I18N.parseYesNo(heard), heard);
    },
    playAllUpdates,
    reset: () => { localStorage.removeItem(STORE_KEY); Object.assign(state, { lang: null, phone: '', ward: null, gender: null, literate: null }); refreshHeader(); renderLangs(); show('s-lang'); },
    showTab: (id) => show(id),
  };

  boot();
})();
