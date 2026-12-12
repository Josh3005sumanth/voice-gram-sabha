'use strict';
/*
 * A mandal rollup. Kondapur is computed from the live village.
 * The other panchayats are rounded illustrations so a mentor can see the
 * shape of a block. They are not government records.
 */
const NEIGHBOURS = [
  {
    id: 'ghanpur', name: 'Ghanpur', sample: true,
    open: 9, resolved: 6, overdue: 2, voices: 74,
    topics: { water: 3, roads: 2, sanitation: 2, power: 2 },
  },
  {
    id: 'chinna-kodur', name: 'Chinna Kodur', sample: true,
    open: 7, resolved: 5, overdue: 1, voices: 61,
    topics: { water: 2, roads: 3, sanitation: 1, power: 1 },
  },
  {
    id: 'narsapur', name: 'Narsapur', sample: true,
    open: 8, resolved: 4, overdue: 3, voices: 58,
    topics: { water: 4, roads: 1, sanitation: 2, power: 1 },
  },
];

const TOPIC_LABELS = {
  water: 'Water',
  roads: 'Roads',
  sanitation: 'Sanitation',
  power: 'Power',
};

function bucket(topic, object) {
  const t = `${topic || ''} ${object || ''}`;
  if (/water|handpump|irrigation/.test(t)) return 'water';
  if (/road/.test(t)) return 'roads';
  if (/sanit|drain|garbage/.test(t)) return 'sanitation';
  if (/power|electric|streetlight/.test(t)) return 'power';
  return null;
}

function rate(resolved, open) {
  const done = Number(resolved) || 0;
  const left = Number(open) || 0;
  const total = done + left;
  if (!total) return 0;
  return Math.round((done / total) * 100);
}

function buildMandal(live) {
  const kondapur = {
    id: 'kondapur',
    name: (live && live.name) || 'Kondapur',
    live: true,
    sample: false,
    open: live.open || 0,
    resolved: live.resolved || 0,
    overdue: live.overdue || 0,
    voices: live.voices || 0,
    topics: live.topics || { water: 0, roads: 0, sanitation: 0, power: 0 },
  };
  const villages = [kondapur, ...NEIGHBOURS];
  const heat = {};
  for (const key of Object.keys(TOPIC_LABELS)) {
    heat[key] = villages.reduce((n, v) => n + ((v.topics && v.topics[key]) || 0), 0);
  }
  const max = Math.max(1, ...Object.values(heat));
  return {
    sample: true,
    title: 'Siddipet mandal preview',
    banner: 'Only Kondapur is this app’s live village. Ghanpur, Chinna Kodur, and Narsapur are illustrative samples, not government records.',
    villages: villages.map((v) => ({ ...v, resolution: rate(v.resolved, v.open) })),
    heat: Object.keys(TOPIC_LABELS).map((key) => ({
      key, label: TOPIC_LABELS[key], count: heat[key], share: Math.round((heat[key] / max) * 100),
    })),
    totals: {
      villages: villages.length,
      open: villages.reduce((n, v) => n + v.open, 0),
      resolved: villages.reduce((n, v) => n + v.resolved, 0),
      overdue: villages.reduce((n, v) => n + v.overdue, 0),
      voices: villages.reduce((n, v) => n + v.voices, 0),
    },
  };
}

module.exports = { buildMandal, bucket, NEIGHBOURS, rate };
