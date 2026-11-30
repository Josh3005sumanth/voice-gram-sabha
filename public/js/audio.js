/*
 * Voice engine. The rule: the app is never silent.
 *  1. Every fixed prompt is a pre-recorded MP3 in /audio/<lang>/<ID>.mp3.
 *  2. One shared <audio> element is unlocked on the first tap (mobile autoplay rules),
 *     and every clip is verified by its 'playing' event, not just by play() resolving.
 *  3. If a clip fails: server TTS (/api/tts) -> browser speechSynthesis -> the
 *     recorded "listen to your panchayat" phrase -> a visual pulse plus caption.
 * Emits state to listeners so screens can show "now speaking" and captions.
 */
(function (root) {
  'use strict';
  var C = root.VGS;
  var el = null;
  var unlocked = false;
  var lang = 'te';
  var scripts = {};
  var manifest = {};
  var listeners = [];
  var token = 0;          // increments on stop(); stale sequences abort
  var last = null;        // last sequence, for the replay button
  var state = { speaking: false, caption: '', progress: 0, total: 0, elapsed: 0, source: null };
  var stats = { played: 0, failed: 0, fallbacks: 0 };

  function emit(patch) {
    for (var k in patch) state[k] = patch[k];
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](state); } catch (e) { /* ignore */ } }
  }

  function ensureEl() {
    if (el) return el;
    el = document.createElement('audio');
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.id = 'vgs-voice';
    document.body.appendChild(el);
    el.addEventListener('timeupdate', function () {
      if (!state.speaking) return;
      emit({ elapsed: state.base + (el.currentTime || 0) });
    });
    return el;
  }

  function setLang(l) {
    lang = C.LANGS.indexOf(l) >= 0 ? l : 'te';
    scripts = C.promptScripts(lang);
    return fetch('/api/prompts/' + lang + '/manifest').then(function (r) { return r.json(); })
      .then(function (m) { manifest[lang] = m.clips || {}; }).catch(function () { /* offline: SW cache serves files */ });
  }

  /** Must run inside a user gesture. Plays a silent clip on the shared element. */
  function unlock() {
    ensureEl();
    if (unlocked) return Promise.resolve(true);
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (AC) {
        root.__vgsCtx = root.__vgsCtx || new AC();
        if (root.__vgsCtx.state === 'suspended') root.__vgsCtx.resume();
        var b = root.__vgsCtx.createBuffer(1, 1, 22050);
        var s = root.__vgsCtx.createBufferSource(); s.buffer = b; s.connect(root.__vgsCtx.destination); s.start(0);
      }
    } catch (e) { /* ignore */ }
    if (root.speechSynthesis) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; root.speechSynthesis.speak(u); } catch (e) { /* ignore */ } }
    el.src = '/audio/silence.mp3';
    var p = el.play();
    unlocked = true;
    return (p && p.then ? p : Promise.resolve()).then(function () { return true; }).catch(function () { unlocked = false; return false; });
  }

  function clipUrl(id, l) {
    if (/^(beep-start|beep-stop|chime|silence)$/.test(id)) return '/audio/' + id + '.mp3';
    var m = manifest[l || lang];
    var v = m && m[id] && m[id].h ? '?v=' + m[id].h : '';
    return '/audio/' + (l || lang) + '/' + id + '.mp3' + v;
  }
  function clipDur(id) { var m = manifest[lang]; return (m && m[id] && m[id].d) || 0; }

  /** Play one URL on the shared element; resolves true when it played to the end. */
  function playUrl(url, my) {
    ensureEl();
    return new Promise(function (resolve) {
      var started = false;
      var done = false;
      var startTimer;
      function finish(ok) {
        if (done) return;
        done = true;
        clearTimeout(startTimer);
        el.removeEventListener('playing', onPlaying);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('error', onError);
        resolve(ok);
      }
      function onPlaying() { started = true; clearTimeout(startTimer); }
      function onEnded() { finish(started || el.currentTime > 0); }
      function onError() { finish(false); }
      el.addEventListener('playing', onPlaying);
      el.addEventListener('ended', onEnded);
      el.addEventListener('error', onError);
      el.src = url;
      el.currentTime = 0;
      el.playbackRate = Number(document.documentElement.dataset.rate) || 1;
      var p;
      try { p = el.play(); } catch (e) { finish(false); return; }
      if (p && p.catch) p.catch(function (e) { if (e && e.name === 'NotAllowedError') unlocked = false; finish(false); });
      // 'playing' must arrive; otherwise treat the clip as failed and fall back.
      startTimer = setTimeout(function () { if (!started) finish(false); }, 4000);
      var watch = setInterval(function () {
        if (done) return clearInterval(watch);
        // A newer play() owns the element now. Do not pause it: stop() already did,
        // and pausing here was cutting off the next prompt a moment after it started.
        if (my !== token) { clearInterval(watch); finish(true); }
      }, 120);
    });
  }

  function speakBrowser(text, l, my) {
    return new Promise(function (resolve) {
      var ss = root.speechSynthesis;
      if (!ss || !text) return resolve(false);
      var bcp = C.LANG_INFO[l || lang].bcp;
      var voices = ss.getVoices() || [];
      var v = voices.filter(function (x) { return x.lang && x.lang.replace('_', '-').toLowerCase().indexOf(bcp.slice(0, 2)) === 0; })[0];
      if (!v && (l || lang) !== 'en') return resolve(false); // never read Telugu with an English voice
      var u = new SpeechSynthesisUtterance(text);
      u.lang = bcp; if (v) u.voice = v; u.rate = 0.92;
      var started = false;
      u.onstart = function () { started = true; };
      u.onend = function () { resolve(started); };
      u.onerror = function () { resolve(false); };
      ss.cancel(); ss.speak(u);
      setTimeout(function () { if (!started) { ss.cancel(); resolve(false); } }, 2500);
      var watch = setInterval(function () { if (my !== token) { clearInterval(watch); resolve(true); } }, 150);
    });
  }

  /**
   * Item kinds: 'VP-03' (fixed clip id), {text, lang} (dynamic), {url, text} (recorded file).
   */
  function playItem(item, my) {
    if (typeof item === 'string') {
      var text = scripts[item] || '';
      emit({ caption: text, source: 'clip' });
      return playUrl(clipUrl(item), my).then(function (ok) {
        if (ok || my !== token) { if (ok) stats.played++; return true; }
        stats.failed++;
        return fallback(text, my, item);
      });
    }
    if (item.url) {
      emit({ caption: item.text || '', source: 'file' });
      return playUrl(item.url, my).then(function (ok) { return ok || my !== token ? true : fallback(item.text, my); });
    }
    emit({ caption: item.text || '', source: 'tts' });
    return fallback(item.text, my, null, item.lang);
  }

  function fallback(text, my, id, l) {
    stats.fallbacks++;
    if (!text) return generic(my);
    if (document.documentElement.dataset.ai === 'off') {
      return speakBrowser(text, l, my).then(function (ok2) { return ok2 || my !== token ? true : (id === 'GEN-01' ? pulse(text, my) : generic(my, text)); });
    }
    var url = '/api/tts?lang=' + (l || lang) + '&text=' + encodeURIComponent(text.slice(0, 480));
    return playUrl(url, my).then(function (ok) {
      if (ok || my !== token) return true;
      return speakBrowser(text, l, my).then(function (ok2) { return ok2 || my !== token ? true : (id === 'GEN-01' ? pulse(text, my) : generic(my, text)); });
    });
  }
  function generic(my, caption) {
    return playUrl(clipUrl('GEN-01'), my).then(function (ok) { return ok ? (caption ? pulse(caption, my) : true) : pulse(caption || scripts['GEN-01'], my); });
  }
  // Last resort: no sound possible. Keep the caption up long enough to read.
  function pulse(caption, my) {
    emit({ caption: caption || '', source: 'visual' });
    return new Promise(function (r) { setTimeout(function () { r(my === token); }, Math.min(6000, 1500 + (caption || '').length * 40)); });
  }

  /** Play a sequence. Returns a promise resolving true if it finished (false if interrupted). */
  function play(items, opts) {
    opts = opts || {};
    if (!items || !items.length) return Promise.resolve(true);
    if (!Array.isArray(items)) items = [items];
    stop(true);
    var my = ++token;
    if (!opts.noReplay) last = { items: items, opts: opts };
    var total = items.reduce(function (n, it) { return n + (typeof it === 'string' ? clipDur(it) : (it.d || 0)); }, 0);
    emit({ speaking: true, total: total, elapsed: 0, base: 0, caption: '', key: opts.key || null });
    if (opts.onstart) opts.onstart();
    var i = 0;
    var base = 0;
    function next() {
      if (my !== token) return Promise.resolve(false);
      if (i >= items.length) return Promise.resolve(true);
      var it = items[i++];
      state.base = base;
      return playItem(it, my).then(function () {
        base += typeof it === 'string' ? clipDur(it) : (it.d || 0);
        return next();
      });
    }
    return next().then(function (finished) {
      if (my === token) { emit({ speaking: false, elapsed: total, key: null }); if (opts.onend) opts.onend(finished); }
      return finished && my === token;
    });
  }

  function stop(silent) {
    token++;
    if (el) { try { el.pause(); } catch (e) { /* ignore */ } }
    if (root.speechSynthesis) { try { root.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
    if (!silent) emit({ speaking: false, key: null });
  }

  function replay() { if (last) return play(last.items, last.opts); return Promise.resolve(false); }
  function sfx(name) { ensureEl(); return playUrl('/audio/' + name + '.mp3', token); }

  /** Warm the HTTP/SW cache for clips the next screen will need. */
  function prefetch(ids) {
    (ids || []).forEach(function (id) { if (typeof id === 'string') fetch(clipUrl(id)).catch(function () { /* ignore */ }); });
  }
  /** Cache the whole prompt pack in the background (service worker + HTTP cache). */
  function warm() {
    var ids = Object.keys(manifest[lang] || {});
    var i = 0;
    function next() {
      if (i >= ids.length) return;
      var id = ids[i++];
      fetch(clipUrl(id)).catch(function () { /* ignore */ }).then(next);
    }
    for (var n = 0; n < 3; n++) next();
  }

  root.VGSAudio = {
    unlock: unlock, isUnlocked: function () { return unlocked; }, setLang: setLang, getLang: function () { return lang; },
    play: play, stop: stop, replay: replay, sfx: sfx, prefetch: prefetch, warm: warm, clipUrl: clipUrl, clipDur: clipDur,
    playUrl: function (url, text) { return play([{ url: url, text: text }], { noReplay: true }); },
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
    state: function () { return state; }, stats: function () { return stats; }, text: function (id) { return scripts[id] || ''; },
  };
})(typeof self !== 'undefined' ? self : this);
