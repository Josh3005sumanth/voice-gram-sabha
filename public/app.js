/*
 * Voice Gram Sabha — villager app.
 * Flow: language -> phone + ward -> big mic -> spoken confirmation -> send.
 * Tabs: 🎤 speak · 🗳️ vote · 📢 updates · 📞 simulated missed call.
 * Every screen speaks; text is kept to a few words or icons.
 */
(function () {
  'use strict';
  const { I18N, Voice } = window;
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = 'vgs.user';

  // Phrases a villager can tap when the browser can't do speech recognition.
  const SAMPLES = {
    hi: ['हमारे वार्ड का हैंडपंप दो महीने से खराब है', 'तीन महीने से पेंशन नहीं आई', 'स्कूल की सड़क में बड़े गड्ढे हैं', 'राशन कार्ड अभी तक नहीं मिला'],
    te: ['మా వార్డులో బోరు పంపు పాడైపోయింది', 'మూడు నెలలుగా పింఛన్ రాలేదు', 'రోడ్డు మీద గుంతలు ఉన్నాయి', 'ఆసుపత్రిలో డాక్టర్ లేరు'],
    ta: ['எங்கள் வார்டில் கை பம்பு பழுது', 'மூன்று மாதமாக ஓய்வூதியம் வரவில்லை', 'சாலையில் பெரிய பள்ளம் உள்ளது'],
    mr: ['आमच्या वार्डातील हातपंप खराब आहे', 'तीन महिने पेन्शन मिळाली नाही', 'रस्ता खूप खराब आहे'],
    bn: ['আমাদের ওয়ার্ডের নলকূপ নষ্ট', 'তিন মাস পেনশন পাইনি', 'রাস্তায় বড় গর্ত'],
    en: ['The handpump in our ward has been broken for two months', 'My old-age pension has not come for three months', 'The road to the school has big potholes'],
  };

  const state = Object.assign(
    { lang: null, phone: '', ward: null, gender: null, literate: null, config: null, pending: null, voteBusy: false },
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

  const say = (key, vars) => Voice.speak(I18N.prompt(state.lang || 'en', key, vars), state.lang || 'en');
  const vibrate = (ms = 30) => navigator.vibrate && navigator.vibrate(ms);

  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
    const tabbed = ['s-speak', 's-vote', 's-updates', 's-call'].includes(id);
    $('tabbar').hidden = !tabbed;
    document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
    window.scrollTo(0, 0);
  }

  function refreshHeader() {
    const info = I18N.langInfo(state.lang || 'en');
    $('cur-lang').textContent = state.lang ? info.name : '—';
    $('cur-ward').textContent = state.ward || '—';
    document.documentElement.lang = state.lang || 'en';
  }

  // ---------- 1. language ----------
  function renderLangs() {
    const grid = $('lang-grid');
    grid.innerHTML = '';
    for (const l of I18N.LANGS) {
      const b = document.createElement('button');
      b.className = 'lang-tile' + (state.lang === l.code ? ' selected' : '');
      b.setAttribute('aria-label', `${l.english} ${l.name}`);
      b.innerHTML = `<span class="flag">${l.flag}</span><span class="glyph">${l.glyph}</span><span class="name">${l.name}</span>`;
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
  function renderWards() {
    const grid = $('ward-grid');
    grid.innerHTML = '';
    for (const w of (state.config?.wards || [1, 2, 3, 4].map((id) => ({ id, name: '' })))) {
      const b = document.createElement('button');
      b.className = 'ward-btn';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(state.ward === w.id));
      b.setAttribute('aria-label', `Ward ${w.id} ${w.name}`);
      b.innerHTML = `🏘️ ${w.id}<small>${w.name}</small>`;
      b.onclick = () => {
        state.ward = w.id;
        vibrate();
        renderWards();
        Voice.speak(`${I18N.WARD_WORD[state.lang] || 'Ward'} ${w.id}`, state.lang);
      };
      grid.appendChild(b);
    }
    document.querySelectorAll('.opt-btn').forEach((b) => b.setAttribute('aria-pressed', String(state[b.dataset.opt] === b.dataset.val)));
  }

  async function goLogin() {
    show('s-login');
    $('phone').value = state.phone || '';
    renderWards();
    await say('enterPhone');
    await say('pickWard');
  }

  async function login(phone = $('phone').value, ward = state.ward) {
    phone = String(phone).replace(/\D/g, '');
    if (phone.length !== 10) { vibrate(120); $('phone').focus(); return say('enterPhone'); }
    if (!ward) { vibrate(120); return say('pickWard'); }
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
  let session = null; // { listener, recorder, timer }

  function speakView(view) {
    $('speak-idle').hidden = view !== 'idle';
    $('speak-confirm').hidden = view !== 'confirm';
    $('speak-sent').hidden = view !== 'sent';
    $('fallback').hidden = !(view === 'idle' && (!Voice.canListen || state.forceFallback));
  }

  function renderSamples() {
    const list = $('samples');
    list.innerHTML = '';
    for (const text of SAMPLES[state.lang] || SAMPLES.en) {
      const b = document.createElement('button');
      b.className = 'sample';
      b.innerHTML = `<span>🔊</span><span></span>`;
      b.lastChild.textContent = text;
      b.onclick = () => confirmNeed(text, null);
      list.appendChild(b);
    }
  }

  function goSpeak() {
    show('s-speak');
    speakView('idle');
    renderSamples();
    $('live-text').textContent = '';
    say('tapToSpeak');
    loadVotes(true);
  }

  async function startRecording() {
    Voice.stopSpeaking();
    vibrate(40);
    const mic = $('mic');
    mic.classList.add('listening');
    mic.querySelector('.mic-icon').textContent = '⏹️';
    $('live-text').textContent = '…';
    const recorder = await Voice.startRecorder();
    let listener = Voice.listen(state.lang, { onInterim: (t) => { $('live-text').textContent = t; } });
    if (!listener && recorder && !state.config?.ai?.sarvam) {
      // No browser STT and no server STT: still capture the clip, then pick a phrase.
      state.forceFallback = true;
    }
    session = { listener, recorder, timer: setTimeout(stopRecording, 30000) };
    if (!listener && !recorder) { resetMic(); state.forceFallback = true; speakView('idle'); toast('🎤 ✗ → 💬'); }
  }

  function resetMic() {
    const mic = $('mic');
    mic.classList.remove('listening', 'busy');
    mic.querySelector('.mic-icon').textContent = '🎤';
  }

  async function stopRecording() {
    if (!session) return;
    const { listener, recorder, timer } = session;
    session = null;
    clearTimeout(timer);
    vibrate(40);
    $('mic').classList.remove('listening');
    $('mic').classList.add('busy');
    let text = '';
    if (listener) {
      listener.stop();
      try { text = await listener.done; } catch (e) {
        state.forceFallback = true;
        toast(`🎤 ${e.code || e.message} → 💬`);
      }
    }
    const clip = recorder ? await recorder.stop() : null;
    resetMic();
    if (!text && clip && state.config?.ai?.sarvam) return sendNeed('', clip.dataUrl); // server-side STT
    if (!text) {
      state.pendingClip = clip;
      speakView('idle');
      $('live-text').textContent = '🔁';
      return say('didNotHear');
    }
    confirmNeed(text, clip);
  }

  async function confirmNeed(text, clip) {
    state.pending = { text, clip: clip || state.pendingClip || null };
    state.pendingClip = null;
    $('heard').textContent = `“${text}”`;
    speakView('confirm');
    await say('gotIt', { text });
    await say('pressTick');
  }

  async function sendNeed(text = state.pending?.text, audio = state.pending?.clip?.dataUrl, source = 'app') {
    $('send').disabled = true;
    try {
      const out = await api('/api/requests', {
        method: 'POST',
        body: { phone: state.phone, lang: state.lang, ward: state.ward, transcript: text, audio, source },
      });
      state.pending = null;
      state.forceFallback = false;
      $('sent-count').textContent = out.group.people;
      speakView('sent');
      vibrate([30, 60, 30]);
      await say('sent', { n: out.group.people });
      return out;
    } catch (e) {
      toast(`⚠️ ${e.message}`);
      if (e.status === 422) { speakView('idle'); say('didNotHear'); }
      return null;
    } finally {
      $('send').disabled = false;
    }
  }

  // ---------- 4. voting ----------
  async function loadVotes(badgeOnly = false) {
    if (!state.phone) return [];
    try {
      const { items } = await api(`/api/agenda?lang=${state.lang}&phone=${state.phone}`);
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
    return `<div class="bars">
      <div>👍 ${item.yes}</div><div class="bar"><i style="width:${(item.yes / total) * 100}%"></i></div>
      <div>👎 ${item.no}</div><div class="bar no"><i style="width:${(item.no / total) * 100}%"></i></div></div>`;
  }

  function renderVotes(items) {
    const list = $('vote-list');
    list.innerHTML = '';
    if (!items.length) { list.innerHTML = '<div class="empty">🗳️ ∅</div>'; return; }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="card-head">
          <span class="card-icon">${item.icon}</span>
          <div class="card-text">${escapeHtml(I18N.itemLabel(item.object, state.lang))}<div class="card-sub">🏘️ ${item.ward}</div></div>
          <button class="play" aria-label="Play question">🔊</button>
        </div>
        <div class="vote-row">
          <button class="v-voice" aria-label="Answer by voice">🎤</button>
          <button class="v-yes ${item.myVote === 'yes' ? 'v-picked' : ''}" aria-label="Yes">✓</button>
          <button class="v-no ${item.myVote === 'no' ? 'v-picked' : ''}" aria-label="No">✗</button>
        </div>
        ${item.myVote ? bars(item) : ''}`;
      const [play] = card.querySelectorAll('.play');
      play.onclick = () => Voice.speak(item.prompt, state.lang);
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
    await Voice.speak(item.prompt, state.lang);
    await Voice.beep(990, 200);
    const listener = Voice.listen(state.lang, { continuous: false });
    if (!listener) { toast('🎤 ✗ → ✓ / ✗'); return; }
    const guard = setTimeout(() => listener.stop(), 6000);
    let heard = '';
    try { heard = await listener.done; } catch (e) { /* ignore */ }
    clearTimeout(guard);
    const vote = I18N.parseYesNo(heard);
    if (!vote) { toast(`🎤 “${heard || '…'}” ?`); return say('didNotHear'); }
    toast(vote === 'yes' ? `👍 “${heard}”` : `👎 “${heard}”`);
    return castVote(item, vote, heard);
  }

  async function goVote() {
    show('s-vote');
    const items = await loadVotes();
    const next = items.find((i) => !i.myVote);
    if (!items.length) return say('noVotes');
    if (next) Voice.speak(next.prompt, state.lang);
  }

  // ---------- 5. updates ----------
  let updates = [];
  async function goUpdates() {
    show('s-updates');
    try {
      ({ items: updates } = await api(`/api/updates?lang=${state.lang}&ward=${state.ward || ''}`));
    } catch (e) { updates = []; }
    const list = $('update-list');
    list.innerHTML = '';
    if (!updates.length) { list.innerHTML = '<div class="empty">📢 ∅</div>'; return say('noUpdates'); }
    for (const u of updates) {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `<div class="card-head"><span class="card-icon">${u.icon}</span>
        <div class="card-text"></div><button class="play" aria-label="Play update">▶️</button></div>`;
      card.querySelector('.card-text').textContent = u.text;
      if (u.lang !== state.lang) card.querySelector('.card-text').insertAdjacentHTML('beforeend', ' <span class="lang-flag">🌐 EN</span>');
      card.querySelector('.play').onclick = () => Voice.speak(u.text, u.lang);
      list.appendChild(card);
    }
    say('updatesIntro');
  }

  async function playAllUpdates() {
    await say('updatesIntro');
    for (const u of updates.slice(0, 5)) await Voice.speak(u.text, u.lang);
  }

  // ---------- 6. simulated missed call (IVR) ----------
  let call = null;
  const step = (html) => {
    const d = document.createElement('div');
    d.className = 'call-step';
    d.textContent = html;
    $('call-steps').appendChild(d);
  };

  async function ivrListen() {
    $('call-status').textContent = '🎙️';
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
      const pool = SAMPLES[state.lang] || SAMPLES.en;
      heard = pool[Math.floor(Math.random() * pool.length)];
      step(`🧪 ${heard}`);
    } else step(`🗣️ ${heard}`);
    return heard;
  }

  async function startCall() {
    if (call) return;
    call = { heard: '' };
    $('call-steps').innerHTML = '';
    $('call-start').hidden = true;
    $('call-end').hidden = false;
    $('call-status').textContent = '📳';
    step('📞 → ☎️ 1800-120-4567');
    await Voice.beep(440, 300); await Voice.beep(440, 300);
    step('↩️ ☎️ → 📱');
    $('call-status').textContent = '🔊';
    await say('ivrWelcome');
    if (!call) return;
    await ivrRecord();
  }

  async function ivrRecord() {
    call.heard = await ivrListen();
    if (!call) return;
    $('call-status').textContent = '🔊';
    await say('gotIt', { text: call.heard });
    await say('ivrPress');
    $('keypad').hidden = false;
  }

  async function ivrKey(key) {
    if (!call) return;
    vibrate(30);
    await Voice.beep(1200 + Number(key) * 80, 120);
    if (key === '1') {
      $('keypad').hidden = true;
      const out = await sendNeed(call.heard, null, 'missed-call');
      if (out) step(`✅ 👥 ${out.group.people}`);
      show('s-call');
      await say('ivrBye');
      endCall();
    } else if (key === '2') {
      $('keypad').hidden = true;
      step('🔁');
      await ivrRecord();
    } else if (key === '3') {
      const { items } = await api(`/api/updates?lang=${state.lang}&ward=${state.ward || ''}`);
      step('📢');
      for (const u of items.slice(0, 2)) await Voice.speak(u.text, u.lang);
    }
  }

  function endCall() {
    call = null;
    Voice.stopSpeaking();
    $('keypad').hidden = true;
    $('call-start').hidden = false;
    $('call-end').hidden = true;
    $('call-status').textContent = '☎️';
  }

  // ---------- wiring ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function bind() {
    $('btn-lang').onclick = () => { show('s-lang'); Voice.speak('भाषा चुनिए. Choose your language.', 'hi'); };
    $('btn-me').onclick = goLogin;
    $('login-go').onclick = () => login();
    $('phone').addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
    document.querySelectorAll('.opt-btn').forEach((b) => {
      b.onclick = () => { state[b.dataset.opt] = state[b.dataset.opt] === b.dataset.val ? null : b.dataset.val; persist(); renderWards(); vibrate(); };
    });
    document.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => say(b.dataset.say); });
    $('mic').onclick = () => (session ? stopRecording() : startRecording());
    $('redo').onclick = () => { state.pending = null; speakView('idle'); $('live-text').textContent = ''; say('tapToSpeak'); };
    $('send').onclick = () => sendNeed();
    $('heard-play').onclick = () => say('gotIt', { text: state.pending?.text || '' });
    $('sent-again').onclick = goSpeak;
    $('type-form').onsubmit = (e) => { e.preventDefault(); const v = $('type-input').value.trim(); if (v) { $('type-input').value = ''; confirmNeed(v, null); } };
    $('updates-all').onclick = playAllUpdates;
    $('call-start').onclick = startCall;
    $('call-end').onclick = endCall;
    document.querySelectorAll('#keypad button').forEach((b) => { b.onclick = () => ivrKey(b.dataset.key); });
    const tabs = { 's-speak': goSpeak, 's-vote': goVote, 's-updates': goUpdates, 's-call': () => show('s-call') };
    document.querySelectorAll('.tabbar button').forEach((b) => { b.onclick = () => { Voice.stopSpeaking(); tabs[b.dataset.tab](); }; });
  }

  async function boot() {
    bind();
    renderLangs();
    refreshHeader();
    try {
      state.config = await api('/api/config');
      Voice.setServerTts(state.config.ai.sarvam);
    } catch (e) { toast('📶 ✗'); }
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
      const mic = $('mic');
      mic.classList.add('listening');
      mic.querySelector('.mic-icon').textContent = '⏹️';
      const words = text.split(' ');
      for (let i = 1; i <= words.length; i++) {
        $('live-text').textContent = words.slice(0, i).join(' ');
        await new Promise((r) => setTimeout(r, 260));
      }
      resetMic();
      return confirmNeed(text, null);
    },
    voteByVoice: async (item, heard) => {
      await Voice.speak(item.prompt, state.lang);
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
