'use strict';
/*
 * JSON-file database: no native modules, so `docker compose up` never needs
 * a compiler or the network. Writes are atomic (temp file + rename) and
 * batched. `rev` increases on every change so dashboards can live-poll.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TABLES = ['villagers', 'consents', 'requests', 'groups', 'votes', 'updates', 'deliveries', 'audit', 'events', 'residents'];
const EMPTY = () => ({ gp: null, counters: { declines: 0 }, seq: {}, rev: 1, sessions: [], staff: [], otps: [], ...Object.fromEntries(TABLES.map((t) => [t, []])) });

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.mediaDir = path.join(dir, 'media');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.data = EMPTY();
    this._timer = null;
    this._subs = new Set();
    if (fs.existsSync(this.file)) {
      try {
        this.data = { ...EMPTY(), ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
      } catch (err) {
        console.warn(`[store] could not read ${this.file}, starting fresh:`, err.message);
      }
    }
  }

  get isEmpty() { return !this.data.gp || this.data.requests.length === 0; }

  reset() {
    this.data = EMPTY();
    for (const f of fs.readdirSync(this.mediaDir)) fs.rmSync(path.join(this.mediaDir, f), { force: true, recursive: true });
  }

  id(prefix) {
    this.data.seq[prefix] = (this.data.seq[prefix] || 0) + 1;
    return `${prefix}${this.data.seq[prefix]}`;
  }

  insert(table, row) { this.data[table].push(row); this.touch(); return row; }
  get(table, id) { return this.data[table].find((r) => r.id === id); }
  find(table, pred) { return this.data[table].find(pred); }
  filter(table, pred) { return this.data[table].filter(pred); }
  remove(table, pred) { this.data[table] = this.data[table].filter((r) => !pred(r)); this.touch(); }

  /** Live listeners (dashboard SSE). Called on every change, before the disk write. */
  subscribe(fn) { this._subs.add(fn); return () => this._subs.delete(fn); }

  /** Mark data changed: bump the live revision and schedule a save. */
  touch() {
    this.data.rev += 1;
    const rev = this.data.rev;
    for (const fn of this._subs) { try { fn(rev); } catch { /* a dropped SSE client must not stop the write */ } }
    if (this._timer) return;
    this._timer = setTimeout(() => this.flush(), 120);
  }

  flush() {
    clearTimeout(this._timer);
    this._timer = null;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  audit(actor, action, entity, entityId, detail) {
    this.note(actor, action, entity, entityId, detail);
    this.touch();
  }

  /** Write an audit row without bumping the live revision (a read must not refresh the page). */
  note(actor, action, entity, entityId, detail) {
    this.data.audit.push({ id: this.id('a'), actor, action, entity, entityId, detail: detail || null, ts: new Date().toISOString() });
    if (this.data.audit.length > 5000) this.data.audit.splice(0, 1000);
    if (!this._timer) this._timer = setTimeout(() => this.flush(), 120);
  }

  /** Save a base64 data URL (MediaRecorder output) under media/. Returns metadata or null. */
  saveAudio(name, dataUrl, maxBytes = 2 * 1024 * 1024) {
    const m = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.+)$/.exec(dataUrl || '');
    if (!m) return null;
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > maxBytes) return null;
    const mime = m[1];
    const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('aac') ? 'm4a' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm';
    const file = `${name}.${ext}`;
    fs.writeFileSync(path.join(this.mediaDir, file), buf);
    return { url: `/media/${file}`, mime, bytes: buf.length, hash: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24), buffer: buf };
  }

  saveBuffer(file, buf) {
    fs.writeFileSync(path.join(this.mediaDir, file), buf);
    return `/media/${file}`;
  }
}

module.exports = { Store, TABLES };
