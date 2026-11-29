/*
 * Voice helpers for the browser: speak (TTS), listen (STT), record audio, beep.
 * Uses Sarvam TTS through the server when a key is configured, otherwise
 * the browser's built-in speechSynthesis. Everything degrades gracefully.
 */
(function () {
  'use strict';
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // Inside the demo-mode iframes, speak through the top window so one click
  // on "Start demo" unlocks audio for both the phone and the dashboard.
  const speechWin = (() => { try { return window.top.speechSynthesis ? window.top : window; } catch (e) { return window; } })();
  const synth = speechWin.speechSynthesis;
  const Utterance = speechWin.SpeechSynthesisUtterance;
  let serverTts = false;
  let currentAudio = null;

  const bcp = (lang) => (window.I18N.langInfo(lang) || {}).bcp47 || 'en-IN';

  function pickVoice(lang) {
    if (!synth) return null;
    const voices = synth.getVoices();
    const tag = bcp(lang).toLowerCase();
    return voices.find((v) => v.lang.toLowerCase().replace('_', '-') === tag)
      || voices.find((v) => v.lang.toLowerCase().startsWith(lang))
      || null;
  }

  function stopSpeaking() {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (synth) synth.cancel();
  }

  function speakBrowser(text, lang) {
    return new Promise((resolve) => {
      if (!synth || !text) return resolve(false);
      const u = new Utterance(text);
      u.lang = bcp(lang);
      const voice = pickVoice(lang);
      if (voice) u.voice = voice;
      u.rate = 0.92;
      // Some Android builds never fire onend: resolve on a length-based timer too.
      const guard = setTimeout(() => resolve(true), 1500 + text.length * 90);
      u.onend = u.onerror = () => { clearTimeout(guard); resolve(true); };
      synth.speak(u);
    });
  }

  async function speakServer(text, lang) {
    // Slow village network: give Sarvam a few seconds, then fall back to the phone's own voice.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`/api/tts?lang=${lang}&text=${encodeURIComponent(text)}`, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
    if (!res.ok) throw new Error('tts unavailable');
    const blob = await res.blob();
    return new Promise((resolve) => {
      const audio = new Audio(URL.createObjectURL(blob));
      currentAudio = audio;
      audio.onended = audio.onerror = () => resolve(true);
      audio.play().catch(() => resolve(false));
    });
  }

  /** Speak text in a language. Resolves when finished. */
  async function speak(text, lang) {
    stopSpeaking();
    if (serverTts) {
      try { if (await speakServer(text, lang)) return true; } catch (e) { /* fall through */ }
    }
    return speakBrowser(text, lang);
  }

  function hasVoiceFor(lang) {
    return serverTts || Boolean(pickVoice(lang));
  }

  /** Play a recorded clip URL, or speak the transcript if there's no clip. */
  function playClip(url, fallbackText, lang) {
    stopSpeaking();
    if (!url) return speak(fallbackText, lang);
    return new Promise((resolve) => {
      const audio = new Audio(url);
      currentAudio = audio;
      audio.onended = () => resolve(true);
      audio.onerror = () => speak(fallbackText, lang).then(resolve);
      audio.play().catch(() => speak(fallbackText, lang).then(resolve));
    });
  }

  /**
   * Start listening. Returns { stop(), done: Promise<string> }.
   * Tap once to start, call stop() on the second tap.
   */
  function listen(lang, { onInterim, continuous = true } = {}) {
    if (!SR) return null;
    const rec = new SR();
    rec.lang = bcp(lang);
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    let interim = '';
    const done = new Promise((resolve, reject) => {
      rec.onresult = (e) => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
          else interim += e.results[i][0].transcript;
        }
        if (onInterim) onInterim((finalText + interim).trim());
      };
      rec.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        reject(Object.assign(new Error(e.error), { code: e.error }));
      };
      rec.onend = () => resolve((finalText + interim).trim());
    });
    try { rec.start(); } catch (e) { return null; }
    return { stop: () => { try { rec.stop(); } catch (e) { /* already stopped */ } }, done };
  }

  /** Record the raw audio clip (kept as evidence for the sarpanch). */
  async function startRecorder() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
      const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      // Low bitrate: a 20 s clip is ~40 KB, fine on 2G/3G.
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 16000 } : undefined);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.start();
      return {
        stop: () => new Promise((resolve) => {
          mr.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
            const reader = new FileReader();
            reader.onload = () => resolve({ blob, dataUrl: reader.result });
            reader.readAsDataURL(blob);
          };
          mr.stop();
        }),
      };
    } catch (e) {
      return null;
    }
  }

  let audioCtx = null;
  function beep(freq = 880, ms = 350) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      return new Promise((r) => setTimeout(() => { osc.stop(); r(); }, ms));
    } catch (e) {
      return Promise.resolve();
    }
  }

  if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = () => synth.getVoices();

  window.Voice = {
    canListen: Boolean(SR),
    canSpeak: Boolean(synth),
    setServerTts: (on) => { serverTts = Boolean(on); },
    speak, stopSpeaking, playClip, listen, startRecorder, beep, hasVoiceFor,
    voicesLoaded: () => Boolean(synth && synth.getVoices().length),
  };
})();
