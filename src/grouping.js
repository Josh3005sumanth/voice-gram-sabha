'use strict';
/*
 * Groups similar requests into "issues" and ranks them for the sarpanch.
 * Same ward + same topic + same concrete object => same issue. For vague
 * "other" requests we fall back to word overlap (Jaccard similarity).
 */
// Legacy helper kept so older scripts can still load. Live ranking is src/ranking.js.
const { OBJECTS } = require('../shared/catalog');

const URGENCY_WEIGHT = { low: 1, medium: 2, high: 3 };
const STOPWORDS = new Set('the a an in of to and is are for our we my me i it on at be has have been not no from with this that please there'.split(' '));

function tokens(text) {
  return new Set(String(text || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOPWORDS.has(w)));
}

function jaccard(a, b) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter += 1;
  return inter / (A.size + B.size - inter);
}

function maxUrgency(a, b) {
  return (URGENCY_WEIGHT[a] || 0) >= (URGENCY_WEIGHT[b] || 0) ? a : b;
}

function titleFor(object) {
  const o = OBJECTS[object];
  return o ? o.title.en : 'Other issue';
}

/** Put a request into an existing open issue, or open a new one. Mutates store. */
function assignGroup(store, req) {
  const open = store.filter('groups', (g) => g.ward === req.ward && g.topic === req.topic && g.status !== 'resolved');
  let group = open.find((g) => g.object === req.object && req.object !== 'other');
  if (!group && req.object === 'other') {
    let best = 0;
    for (const g of open.filter((x) => x.object === 'other')) {
      const members = store.filter('requests', (r) => r.groupId === g.id);
      const sim = Math.max(...members.map((m) => jaccard(m.translation, req.translation)), 0);
      if (sim > best && sim >= 0.25) { best = sim; group = g; }
    }
  }
  if (!group) {
    group = store.insert('groups', {
      id: store.nextId('g'),
      ward: req.ward,
      topic: req.topic,
      object: req.object,
      title: req.object === 'other' ? req.summary : titleFor(req.object),
      urgency: req.urgency,
      status: 'open',
      onAgenda: false,
      createdAt: req.createdAt,
      updatedAt: req.createdAt,
    });
  } else {
    group.urgency = maxUrgency(group.urgency, req.urgency);
    group.updatedAt = req.createdAt;
  }
  req.groupId = group.id;
  store.save();
  return group;
}

function voteCounts(store, agendaId) {
  const votes = store.filter('votes', (v) => v.agendaId === agendaId);
  return { yes: votes.filter((v) => v.vote === 'yes').length, no: votes.filter((v) => v.vote === 'no').length };
}

/** Count items per day for the last `days` days (oldest first) — feeds sparklines. */
function dailyCounts(dates, days = 14) {
  const out = new Array(days).fill(0);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  for (const d of dates) {
    const age = Math.floor((today - new Date(d)) / 864e5);
    if (age >= 0 && age < days) out[days - 1 - age] += 1;
  }
  return out;
}

/** Ranked issue list for the dashboard: score = people × urgency weight. */
function rankGroups(store, { ward, topic } = {}) {
  const now = Date.now();
  return store.data.groups
    .filter((g) => (!ward || String(g.ward) === String(ward)) && (!topic || g.topic === topic))
    .map((g) => {
      const members = store.filter('requests', (r) => r.groupId === g.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const people = new Set(members.map((m) => m.phone)).size;
      const agenda = store.find('agenda', (a) => a.groupId === g.id);
      const latest = members[0]?.createdAt || g.updatedAt;
      return {
        ...g,
        count: people,
        requests: members.length,
        score: people * (URGENCY_WEIGHT[g.urgency] || 1),
        isNew: now - new Date(latest).getTime() < 10 * 60 * 1000,
        latestAt: latest,
        languages: [...new Set(members.map((m) => m.lang))],
        trend: dailyCounts(members.map((m) => m.createdAt)),
        samples: members.slice(0, 4).map((m) => ({
          id: m.id, lang: m.lang, transcript: m.transcript, translation: m.translation,
          audioUrl: m.audioUrl || null, source: m.source, createdAt: m.createdAt,
        })),
        agenda: agenda ? { id: agenda.id, ...voteCounts(store, agenda.id) } : null,
      };
    })
    .sort((a, b) => b.score - a.score || b.latestAt.localeCompare(a.latestAt));
}

module.exports = { assignGroup, rankGroups, voteCounts, jaccard, dailyCounts, URGENCY_WEIGHT };
