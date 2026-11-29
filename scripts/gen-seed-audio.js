#!/usr/bin/env node
'use strict';
/*
 * Sample villager voice clips for the seed data (public/audio/seed/S*.mp3).
 * These are SYNTHETIC voices (edge-tts neural voices), clearly sample data,
 * used so the dashboard's "Voice samples" and meeting mode have something
 * real to play. Requires `pip install edge-tts` and ffmpeg.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { CLIPS } = require('../src/seed');

const OUT = path.join(__dirname, '..', 'public', 'audio', 'seed');
fs.mkdirSync(OUT, { recursive: true });
const durations = {};
for (const [id, c] of Object.entries(CLIPS)) {
  const raw = path.join(OUT, `${id}.raw.mp3`);
  const out = path.join(OUT, `${id}.mp3`);
  execFileSync('edge-tts', ['--voice', c.voice, '--rate=-5%', '--text', c.text, '--write-media', raw]);
  const filter = c.noise
    ? ['-filter_complex', '[0:a]volume=0.5[v];anoisesrc=color=brown:amplitude=0.35:d=6[n];[v][n]amix=inputs=2:duration=longest,loudnorm=I=-18']
    : ['-af', 'loudnorm=I=-18:TP=-2,apad=pad_dur=0.2'];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, ...filter, '-ac', '1', '-ar', '16000', '-b:a', '24k', out]);
  fs.unlinkSync(raw);
  durations[id] = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString().trim());
  console.log('seed clip', id);
}
fs.writeFileSync(path.join(OUT, 'durations.json'), JSON.stringify(durations));
