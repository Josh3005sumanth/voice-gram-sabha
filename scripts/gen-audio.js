#!/usr/bin/env node
'use strict';
/*
 * Pre-record every fixed voice prompt (docs/05 §5.2–5.3) as small MP3s:
 *   public/audio/<lang>/<ID>.mp3  +  public/audio/manifest.json
 *
 *   SARVAM_API_KEY=... node scripts/gen-audio.js [--lang te,hi,en] [--force] [--only RB-]
 *   node scripts/gen-audio.js --engine edge --lang en      (free fallback, no key)
 *
 * Voice: Sarvam Bulbul v3 (speaker "priya"), or the free Microsoft Edge
 * neural voices via the `edge-tts` CLI (pip install edge-tts) when Sarvam is
 * unavailable. The shipped pack uses Bulbul for Telugu and Hindi and
 * edge-tts en-IN-NeerjaNeural for English. ffmpeg then loudness-normalises
 * to about -16 LUFS and re-encodes to mono 22.05 kHz 32 kbps (≈ 4 KB/s).
 * Re-runs are incremental: a clip is regenerated only if its script changed.
 * The generated files are committed, so the app never needs a TTS key to speak.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const os = require('os');
const catalog = require('../shared/catalog');
const ai = require('../src/ai');

const OUT = path.join(__dirname, '..', 'public', 'audio');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const langs = (opt('--lang') || catalog.LANGS.join(',')).split(',');
const only = opt('--only');
const force = args.includes('--force');
const CONCURRENCY = Number(opt('--jobs') || 6);
const ENGINE = opt('--engine') || 'sarvam';
const EDGE_VOICE = { te: 'te-IN-ShrutiNeural', hi: 'hi-IN-SwaraNeural', en: 'en-IN-NeerjaNeural' };

async function speak(text, lang) {
  if (ENGINE === 'sarvam') return ai.sarvamSpeak(text, lang);
  const tmp = path.join(os.tmpdir(), `vgs-edge-${process.pid}-${Math.random().toString(36).slice(2)}.mp3`);
  await new Promise((resolve, reject) => {
    require('child_process').execFile('edge-tts', ['--voice', EDGE_VOICE[lang], '--rate=-8%', '--text', text, '--write-media', tmp], (e) => (e ? reject(e) : resolve()));
  });
  const buf = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  return buf;
}

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const manifestFile = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { langs: {} };

function encode(inputBuf, outFile) {
  const tmp = path.join(os.tmpdir(), `vgs-${process.pid}-${Math.random().toString(36).slice(2)}.mp3`);
  fs.writeFileSync(tmp, inputBuf);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.12',
    '-ac', '1', '-ar', '22050', '-b:a', '32k', outFile]);
  fs.unlinkSync(tmp);
  const d = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', outFile]).toString().trim();
  return Math.round(Number(d) * 100) / 100;
}

async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

async function main() {
  if (ENGINE === 'sarvam' && !process.env.SARVAM_API_KEY) {
    console.error('SARVAM_API_KEY is not set. The committed audio in public/audio is used as is.');
    process.exit(1);
  }
  const jobs = [];
  for (const lang of langs) {
    fs.mkdirSync(path.join(OUT, lang), { recursive: true });
    manifest.langs[lang] = manifest.langs[lang] || {};
    const scripts = catalog.promptScripts(lang);
    for (const [id, text] of Object.entries(scripts)) {
      if (only && !id.startsWith(only)) continue;
      const voice = ENGINE === 'sarvam' ? 'bulbul:v3|priya' : `edge|${EDGE_VOICE[lang]}`;
      const h = hash(`${lang}|${text}|${voice}`);
      const file = path.join(OUT, lang, `${id}.mp3`);
      const prev = manifest.langs[lang][id];
      if (!force && prev && prev.t === text && fs.existsSync(file)) continue;
      jobs.push({ lang, id, text, h, file, voice });
    }
  }
  console.log(`[audio] ${jobs.length} clips to generate`);
  let done = 0;
  const worker = async () => {
    while (jobs.length) {
      const j = jobs.shift();
      try {
        const buf = await withRetry(() => speak(j.text, j.lang));
        const d = encode(buf, j.file);
        manifest.langs[j.lang][j.id] = { h: j.h, d, b: fs.statSync(j.file).size, v: j.voice, t: j.text };
        done++;
        if (done % 20 === 0) { console.log(`[audio] ${done} done`); save(); }
      } catch (e) {
        console.error(`[audio] FAILED ${j.lang}/${j.id}: ${e.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  save();
  // Tones are synthesised locally (no TTS needed).
  for (const [name, f] of [['beep-start', 'sine=frequency=880:duration=0.16'], ['beep-stop', 'sine=frequency=520:duration=0.16'], ['chime', 'sine=frequency=660:duration=0.5']]) {
    const out = path.join(OUT, `${name}.mp3`);
    if (!fs.existsSync(out)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f, '-af', 'afade=t=out:st=0.08:d=0.08,volume=0.6', '-ac', '1', '-ar', '22050', '-b:a', '32k', out]);
  }
  console.log(`[audio] finished: ${done} generated`);
}

function save() {
  manifest.version = hash(JSON.stringify(manifest.langs));
  manifest.generated = new Date().toISOString();
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
}

main().catch((e) => { console.error(e); process.exit(1); });
