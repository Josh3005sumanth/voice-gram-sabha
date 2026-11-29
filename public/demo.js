/*
 * Demo mode: drives the real villager app and dashboard (same code paths a
 * user triggers) through the full story, with captions, for the demo video.
 * Lakshmi (Ward 4, can't read) reports the broken handpump -> it ranks #1 ->
 * sarpanch adds it to the agenda -> villagers vote by voice -> spoken update.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const phone = () => $('phone').contentWindow;
  const desk = () => $('desk').contentWindow;
  const LAKSHMI = { phone: '9876501234', ward: 4, text: 'हमारे वार्ड 4 का हैंडपंप दो महीने से खराब है, औरतें दूर से पानी ला रही हैं' };

  async function findHandpump() {
    await desk().Admin.refresh();
    return desk().Admin.issues().find((g) => g.object === 'handpump' && g.ward === 4);
  }

  function scrollDesk(selector, block = 'start') {
    const el = desk().document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: 'smooth', block });
    return Boolean(el);
  }

  const STEPS = [
    {
      title: '1 · Lakshmi picks her language by sound, not text',
      sub: 'She is 58, lives in Ward 4 and cannot read. Every tile speaks its name.',
      run: async () => {
        phone().App.reset();
        desk().Admin.setPin('1234');
        await wait(800);
        await phone().App.setLang('hi');
      },
    },
    {
      title: '2 · Phone-number login, no password',
      sub: 'A big number pad, ward picked with one tap. Optional icons — woman, cannot read — power the inclusion metrics.',
      run: async () => {
        const doc = phone().document;
        for (const d of LAKSHMI.phone) { doc.getElementById('phone').value += d; await wait(90); }
        phone().App.state.gender = 'f';
        phone().App.state.literate = 'no';
        await wait(1200);
        await phone().App.login(LAKSHMI.phone, LAKSHMI.ward);
      },
    },
    {
      title: '3 · She taps the big mic and speaks in Hindi',
      sub: 'The app reads it back in Hindi: "Got it… press ✓ to send or 🔁 to record again."',
      run: async () => { await phone().App.simulateSpeech(LAKSHMI.text); },
    },
    {
      title: '4 · ✓ Sent — and she hears how many others raised it',
      sub: 'Server transcribes → translates → classifies topic, ward, urgency → groups with similar requests.',
      run: async () => { await phone().App.send(); },
    },
    {
      title: '5 · Seconds later: the sarpanch sees it ranked #1',
      sub: 'Score = people × urgency. 7 people, high urgency, Hindi + Telugu + English voices. Play a real villager voice.',
      run: async () => {
        const g = await findHandpump();
        scrollDesk('#issues-sec');
        await wait(1200);
        if (g) await desk().Admin.playSample(g.samples[0]);
        await wait(4500);
      },
    },
    {
      title: '6 · Added to the Gram Sabha agenda in one click',
      sub: 'Every villager now gets a spoken yes/no prompt in their own language.',
      run: async () => {
        const g = await findHandpump();
        if (g && !g.agenda) await desk().Admin.addToAgenda(g.id);
        scrollDesk('#agenda');
        await wait(2000);
      },
    },
    {
      title: '7 · Voting by voice: "हाँ" counts as yes',
      sub: 'Also works with avunu / ledu, ஆம் / இல்லை, haan / nahi — or the big ✓ ✗ buttons.',
      run: async () => {
        await phone().App.goVote();
        await wait(600);
        const items = await phone().App.loadVotes();
        const item = items.find((i) => i.object === 'handpump' && i.ward === 4);
        if (item) await phone().App.voteByVoice(item, 'हाँ');
        await desk().Admin.refresh();
        scrollDesk('#agenda');
        await wait(1500);
      },
    },
    {
      title: '8 · Sarpanch posts a status → spoken in 6 languages',
      sub: '"Approved. Work starts Monday." Lakshmi hears it in Hindi in her Updates tab.',
      run: async () => {
        const g = await findHandpump();
        await desk().Admin.postUpdate(g ? g.id : '', 'approved', '');
        scrollDesk('#updates-sec');
        await phone().App.goUpdates();
        await wait(800);
        await phone().App.playAllUpdates();
      },
    },
    {
      title: '9 · Impact, measured live',
      sub: 'Reach vs. the ~8 who usually speak, % women, % who cannot read, agenda follow-through, time to first voice update.',
      run: async () => { scrollDesk('#impact'); await wait(5000); },
    },
    {
      title: 'Bonus · No smartphone? Give a missed call',
      sub: 'The Call tab simulates the free IVR callback on a feature phone: same spoken steps, keypad 1 = send, 2 = re-record, 3 = updates.',
      run: async () => { phone().App.showTab('s-call'); scrollDesk('#overview'); await wait(4000); },
    },
  ];

  // Render the dashboard at a real desktop width and scale it into the frame.
  function fitDesk() {
    const frame = $('desk');
    const box = frame.parentElement;
    const chrome = box.querySelector('.chrome').offsetHeight;
    const scale = Math.min(1, box.clientWidth / 1440);
    frame.style.width = `${1440}px`;
    frame.style.height = `${(box.clientHeight - chrome) / scale}px`;
    frame.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', fitDesk);
  fitDesk();

  $('dots').innerHTML = STEPS.map(() => '<i></i>').join('');
  let index = -1;
  let running = false;

  async function runStep(i) {
    const s = STEPS[i];
    const [num, ...rest] = s.title.split(' · ');
    $('chap').textContent = /^\d+$/.test(num) ? num.padStart(2, '0') : '★';
    $('caption').innerHTML = `${rest.join(' · ') || s.title}<small>${s.sub}</small>`;
    $('progress').style.width = `${((i + 1) / STEPS.length) * 100}%`;
    [...$('dots').children].forEach((d, n) => { d.className = n < i ? 'done' : n === i ? 'on' : ''; });
    try { await s.run(); } catch (e) { console.error(e); $('caption').querySelector('small').textContent += `  ⚠️ ${e.message}`; }
  }

  async function next() {
    if (running || index >= STEPS.length - 1) return;
    running = true;
    $('next').disabled = true;
    index += 1;
    await runStep(index);
    running = false;
    $('next').disabled = index >= STEPS.length - 1;
    if ($('auto').checked && index < STEPS.length - 1) { await wait(1800); next(); }
    if (index >= STEPS.length - 1) $('start').lastChild.textContent = 'Restart';
  }

  $('start').onclick = async () => {
    // Fresh data so the story is identical every take.
    await fetch('/api/admin/reset', { method: 'POST', headers: { 'x-admin-pin': '1234' } });
    window.speechSynthesis && window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); // unlock audio
    index = -1;
    $('title-card').classList.add('gone');
    $('start').lastChild.textContent = 'Running…';
    next();
  };
  $('next').onclick = next;
  $('intro-start').onclick = () => $('start').click();
  if (new URLSearchParams(location.search).has('skipintro')) $('title-card').classList.add('gone');
})();
