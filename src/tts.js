'use strict';
/*
 * Server TTS for DYNAMIC text only (docs/05 §5.1): cached on disk by
 * sha1(lang|text). Fixed prompts never come through here; they are the
 * pre-recorded files in public/audio. Without a Sarvam key (or credits)
 * this returns null and the client falls back to its recorded phrases.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ai = require('./ai');

let disabledUntil = 0; // back off after a quota/credit error

function createTts(store) {
  const dir = path.join(store.mediaDir, 'tts');
  fs.mkdirSync(dir, { recursive: true });
  return async function speak(lang, text) {
    const clean = String(text || '').trim().slice(0, 400);
    if (!clean) return null;
    const key = crypto.createHash('sha1').update(`${lang}|${clean}`).digest('hex');
    const file = path.join(dir, `${key}.mp3`);
    if (fs.existsSync(file)) return file;
    if (!ai.status().sarvam || Date.now() < disabledUntil) return null;
    try {
      const buf = await ai.sarvamSpeak(clean, lang);
      fs.writeFileSync(file, buf);
      return file;
    } catch (e) {
      if (/402|quota|credit/i.test(e.message)) disabledUntil = Date.now() + 10 * 60000;
      console.warn('[tts] failed:', e.message.slice(0, 160));
      return null;
    }
  };
}

module.exports = { createTts };
