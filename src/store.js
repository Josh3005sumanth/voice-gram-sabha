'use strict';
/*
 * Tiny JSON-file database. No native modules, so `docker compose up`
 * never fails on a compiler. Writes are atomic (temp file + rename) and
 * batched so bursts of votes don't hammer slow disks.
 */
const fs = require('fs');
const path = require('path');

const EMPTY = () => ({ users: [], requests: [], groups: [], agenda: [], votes: [], updates: [], seq: {} });

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.audioDir = path.join(dir, 'audio');
    fs.mkdirSync(this.audioDir, { recursive: true });
    this.data = EMPTY();
    this.loaded = false;
    this._timer = null;
    if (fs.existsSync(this.file)) {
      try {
        this.data = { ...EMPTY(), ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
        this.loaded = true;
      } catch (err) {
        console.warn(`[store] could not read ${this.file}, starting fresh:`, err.message);
      }
    }
  }

  get isEmpty() {
    return this.data.requests.length === 0;
  }

  reset() {
    this.data = EMPTY();
    for (const f of fs.readdirSync(this.audioDir)) fs.unlinkSync(path.join(this.audioDir, f));
  }

  nextId(prefix) {
    this.data.seq[prefix] = (this.data.seq[prefix] || 0) + 1;
    return `${prefix}${this.data.seq[prefix]}`;
  }

  insert(table, row) {
    this.data[table].push(row);
    this.save();
    return row;
  }

  find(table, pred) {
    return this.data[table].find(pred);
  }

  filter(table, pred) {
    return this.data[table].filter(pred);
  }

  save() {
    if (this._timer) return;
    this._timer = setTimeout(() => this.flush(), 150);
  }

  flush() {
    clearTimeout(this._timer);
    this._timer = null;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  /** Save a base64 data URL (from MediaRecorder) as a file; returns public URL. */
  saveAudio(id, dataUrl) {
    const m = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.+)$/.exec(dataUrl || '');
    if (!m) return null;
    const ext = m[1].includes('ogg') ? 'ogg' : m[1].includes('mp4') || m[1].includes('aac') ? 'm4a' : m[1].includes('wav') ? 'wav' : 'webm';
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3 * 1024 * 1024) return null;
    const name = `${id}.${ext}`;
    fs.writeFileSync(path.join(this.audioDir, name), buf);
    return { url: `/audio/${name}`, buffer: buf, mime: m[1] };
  }
}

module.exports = { Store };
