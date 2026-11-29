'use strict';
/*
 * Impact metrics from the Round 1 plan: reach, inclusion, action, speed.
 * Computed live from the store so they move as real requests come in.
 */

// Typical number of people who actually speak at a Gram Sabha (baseline for "reach").
const BASELINE_SPEAKERS = Number(process.env.BASELINE_SPEAKERS || 8);

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

function impactMetrics(store) {
  const { requests, users, groups, agenda, updates } = store.data;
  const voices = new Set(requests.map((r) => r.phone));
  const profiled = users.filter((u) => voices.has(u.phone));
  const withGender = profiled.filter((u) => u.gender);
  const withLiteracy = profiled.filter((u) => u.literate);

  // Action: of the top 5 ranked issues, how many reached the agenda / were resolved.
  const URG = { low: 1, medium: 2, high: 3 };
  const counts = {};
  for (const r of requests) (counts[r.groupId] = counts[r.groupId] || new Set()).add(r.phone);
  const top = groups
    .map((g) => ({ g, score: (counts[g.id]?.size || 0) * URG[g.urgency] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.g);
  const onAgenda = top.filter((g) => agenda.some((a) => a.groupId === g.id)).length;
  const resolved = groups.filter((g) => g.status === 'resolved').length;

  // Speed: average hours from each request to the first voice update on its issue.
  const firstUpdate = {};
  for (const u of updates) {
    if (!u.groupId) continue;
    const t = new Date(u.createdAt).getTime();
    if (!firstUpdate[u.groupId] || t < firstUpdate[u.groupId]) firstUpdate[u.groupId] = t;
  }
  const waits = requests
    .filter((r) => firstUpdate[r.groupId])
    .map((r) => (firstUpdate[r.groupId] - new Date(r.createdAt).getTime()) / 36e5)
    .filter((h) => h >= 0);
  const avgHours = waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null;

  return {
    reach: { voices: voices.size, baselineSpeakers: BASELINE_SPEAKERS, multiple: +(voices.size / BASELINE_SPEAKERS).toFixed(1) },
    inclusion: {
      womenPct: pct(withGender.filter((u) => u.gender === 'f').length, withGender.length),
      nonLiteratePct: pct(withLiteracy.filter((u) => u.literate === 'no').length, withLiteracy.length),
      elderlyPct: pct(profiled.filter((u) => u.age60plus).length, profiled.length),
      missedCallPct: pct(requests.filter((r) => r.source === 'missed-call').length, requests.length),
      nonEnglishPct: pct(requests.filter((r) => r.lang !== 'en').length, requests.length),
      profiled: withGender.length,
    },
    action: { topIssues: top.length, topOnAgenda: onAgenda, topOnAgendaPct: pct(onAgenda, top.length), resolved },
    speed: { avgHoursToFirstUpdate: avgHours == null ? null : +avgHours.toFixed(1), requestsWithUpdate: waits.length },
  };
}

module.exports = { impactMetrics };
