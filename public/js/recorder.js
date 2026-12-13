/*
 * Recorder: MediaRecorder for the audio file, an AnalyserNode for the live
 * waveform and silence auto-stop, and (optionally) the browser's Web Speech
 * recogniser for a free transcript when no server STT key is set.
 */
(function (root) {
  'use strict';
  var SR = root.SpeechRecognition || root.webkitSpeechRecognition;
  var isAndroid = /Android/i.test(navigator.userAgent || '');

  function pickMime() {
    if (!root.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'];
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported(list[i])) return list[i];
    return '';
  }

  function support() {
    return {
      secure: root.isSecureContext !== false,
      media: Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      recorder: Boolean(root.MediaRecorder),
      speech: Boolean(SR),
    };
  }

  function permission() {
    if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('prompt');
    return navigator.permissions.query({ name: 'microphone' }).then(function (p) { return p.state; }).catch(function () { return 'prompt'; });
  }

  var shared = null; // keep the stream between recordings (fewer permission prompts on iOS)
  function getStream() {
    if (shared && shared.getTracks().some(function (t) { return t.readyState === 'live'; })) return Promise.resolve(shared);
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then(function (s) { shared = s; return s; });
  }
  function release() { if (shared) { shared.getTracks().forEach(function (t) { t.stop(); }); shared = null; } }

  /**
   * start(opts) -> Promise<session>. session.stop() -> Promise<result>.
   * opts: lang (bcp-47), maxMs, silenceMs, noSpeechMs, webSpeech (bool), onLevel(level 0..1), onTick(ms), onAutoStop(reason)
   * result: { blob, mime, durationMs, transcript, heardSpeech, levels[] }
   */
  function start(opts) {
    opts = opts || {};
    var maxMs = opts.maxMs || 60000;
    var silenceMs = opts.silenceMs || 2200;
    var noSpeechMs = opts.noSpeechMs || 7000;
    return getStream().then(function (stream) {
      var mime = pickMime();
      var rec = null;
      var chunks = [];
      try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); } catch (e) { rec = new MediaRecorder(stream); }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

      var AC = root.AudioContext || root.webkitAudioContext;
      var ctx = root.__vgsCtx && root.__vgsCtx.state !== 'closed' ? root.__vgsCtx : new AC();
      root.__vgsCtx = ctx;
      if (ctx.state === 'suspended') ctx.resume();
      var src = ctx.createMediaStreamSource(stream);
      var an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      var buf = new Float32Array(an.fftSize);

      var t0 = performance.now();
      var floor = 0, floorN = 0, thresh = 0.02;
      var heard = false, loudSince = 0, lastLoud = 0, lastResult = 0;
      var levels = [];
      var stopped = false, raf = 0, resolveStop, stopReason = 'tap';
      var finals = [], interim = '';
      var recog = null;

      if (opts.webSpeech && SR) {
        try {
          recog = new SR();
          recog.lang = opts.lang || 'te-IN';
          recog.continuous = true;
          recog.interimResults = true;
          recog.maxAlternatives = 1;
          recog.onresult = function (e) {
            interim = '';
            for (var i = e.resultIndex; i < e.results.length; i++) {
              var r = e.results[i];
              if (r.isFinal) finals.push(r[0].transcript); else interim += r[0].transcript;
            }
            lastResult = performance.now();
            heard = true;
          };
          recog.onerror = function () { /* network/no-speech: the audio file is still kept */ };
          recog.onend = function () { if (!stopped && recog && !isAndroid) { try { recog.start(); } catch (e) { /* ignore */ } } };
          recog.start();
        } catch (e) { recog = null; }
      }
      rec.start(250);

      function tick() {
        if (stopped) return;
        an.getFloatTimeDomainData(buf);
        var sum = 0;
        for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        var rms = Math.sqrt(sum / buf.length);
        var now = performance.now();
        var t = now - t0;
        if (t < 400) { floor += rms; floorN++; thresh = Math.max(0.012, Math.min(0.08, (floor / floorN) * 2.6)); }
        if (rms > thresh) {
          if (!loudSince) loudSince = now;
          if (now - loudSince > 250) heard = true;
          lastLoud = now;
        } else loudSince = 0;
        var level = Math.min(1, rms / Math.max(thresh * 4, 0.08));
        levels.push(level);
        if (opts.onLevel) opts.onLevel(level, rms > thresh);
        if (opts.onTick) opts.onTick(t);
        var activity = Math.max(lastLoud, lastResult);
        if (t >= maxMs) return finish('max');
        if (!heard && t > noSpeechMs) return finish('no_speech');
        if (heard && activity && now - activity > silenceMs && t > 1500) return finish('silence');
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
      // Background tabs pause rAF; keep the timer honest.
      var guard = setInterval(function () { if (!stopped && performance.now() - t0 > maxMs + 500) finish('max'); }, 1000);

      var done = new Promise(function (r) { resolveStop = r; });
      function finish(reason) {
        if (stopped) return;
        stopped = true;
        stopReason = reason;
        cancelAnimationFrame(raf);
        clearInterval(guard);
        if (reason !== 'tap' && opts.onAutoStop) opts.onAutoStop(reason);
        var durationMs = performance.now() - t0;
        if (recog) { try { recog.stop(); } catch (e) { /* ignore */ } }
        rec.onstop = function () {
          try { src.disconnect(); } catch (e) { /* ignore */ }
          // Give the recogniser a moment to deliver its last final result.
          setTimeout(function () {
            var blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] });
            var transcript = (finals.join(' ') + ' ' + interim).replace(/\s+/g, ' ').trim();
            resolveStop({ blob: blob, mime: blob.type, durationMs: durationMs, transcript: transcript, heardSpeech: heard || transcript.length > 0, levels: compact(levels, 30), reason: stopReason });
          }, recog ? 450 : 0);
        };
        try { rec.stop(); } catch (e) { rec.onstop(); }
      }
      return { stop: function () { finish('tap'); return done; }, done: done, cancel: function () { finish('cancel'); } };
    });
  }

  function compact(arr, n) {
    if (!arr.length) return [];
    var out = [];
    var step = arr.length / n;
    for (var i = 0; i < n; i++) {
      var s = Math.floor(i * step), e = Math.max(s + 1, Math.floor((i + 1) * step)), m = 0;
      for (var j = s; j < e && j < arr.length; j++) m = Math.max(m, arr[j]);
      out.push(Math.round(m * 100) / 100);
    }
    return out;
  }

  /** Short yes/no listen. Resolves 'yes' | 'no' | null. */
  function listenAnswer(opts) {
    opts = opts || {};
    var ms = opts.ms || 4500;
    if (SR && !opts.serverStt) {
      return new Promise(function (resolve) {
        var r;
        var settled = false;
        function done(v) { if (settled) return; settled = true; try { r.stop(); } catch (e) { /* ignore */ } resolve(v); }
        try {
          r = new SR(); r.lang = opts.lang || 'te-IN'; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
          r.onresult = function (e) {
            for (var i = 0; i < e.results.length; i++) {
              for (var k = 0; k < e.results[i].length; k++) {
                var a = root.VGS.matchAnswer(e.results[i][k].transcript);
                if (a) return done(a);
              }
            }
          };
          r.onerror = function () { done(null); };
          r.onend = function () { done(null); };
          r.start();
          setTimeout(function () { done(null); }, ms);
          if (opts.onStart) opts.onStart();
        } catch (e) { done(null); }
      });
    }
    if (!opts.serverStt) return Promise.resolve(null);
    return start({ maxMs: ms, silenceMs: 1100, noSpeechMs: 3500 }).then(function (s) {
      if (opts.onStart) opts.onStart();
      return s.done;
    }).then(function (res) {
      if (!res.heardSpeech) return null;
      return blobToDataUrl(res.blob).then(function (d) {
        return fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: d, lang: opts.code || 'te' }) })
          .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.answer; });
      });
    }).catch(function () { return null; });
  }

  // v2.23 conversational turn: resolve the full spoken text (Web Speech, else server STT), or null.
  function listenText(opts) {
    opts = opts || {};
    var ms = opts.ms || 6000;
    if (SR && !opts.serverStt) {
      return new Promise(function (resolve) {
        var r, settled = false, best = '';
        function done(v) { if (settled) return; settled = true; try { r.stop(); } catch (e) { /* ignore */ } resolve(v || null); }
        try {
          r = new SR(); r.lang = opts.lang || 'te-IN'; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
          r.onresult = function (e) {
            var alts = [], fin = false;
            for (var i = 0; i < e.results.length; i++) {
              for (var k = 0; k < e.results[i].length; k++) alts.push(e.results[i][k].transcript);
              if (e.results[i].isFinal) fin = true;
            }
            best = alts.join(' | ');
            if (opts.accept && opts.accept(best)) return done(best);
            if (fin) done(best);
          };
          r.onerror = function () { done(best); };
          r.onend = function () { done(best); };
          r.start();
          setTimeout(function () { done(best); }, ms);
          if (opts.onStart) opts.onStart();
        } catch (e) { done(null); }
      });
    }
    if (!opts.serverStt) return Promise.resolve(null);
    return start({ maxMs: ms, silenceMs: 1300, noSpeechMs: 4000 }).then(function (s) {
      if (opts.onStart) opts.onStart();
      return s.done;
    }).then(function (res) {
      if (!res.heardSpeech) return null;
      return blobToDataUrl(res.blob).then(function (d) {
        return fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: d, lang: opts.code || 'te' }) })
          .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return (j && j.transcript) || null; });
      });
    }).catch(function () { return null; });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  root.VGSRecorder = { start: start, support: support, permission: permission, listenAnswer: listenAnswer, listenText: listenText, blobToDataUrl: blobToDataUrl, release: release, hasWebSpeech: Boolean(SR), isAndroid: isAndroid };
})(typeof self !== 'undefined' ? self : this);
