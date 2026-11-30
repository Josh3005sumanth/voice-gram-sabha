'use strict';
/*
 * Transparent ranking (docs/06 §6, PRD F7):
 *   Score(g) = (D + 0.5 × max(0, Y − N)) × U × R
 *   D  distinct people who raised the need (one per phone)
 *   Y,N distinct yes / no votes (one per phone, latest counts)
 *   U  urgency weight, the MEDIAN of member urgencies (low 1.0, medium 1.5,
 *      high 2.0); any safety report overrides to 2.0
 *   R  1.2 if someone new raised it in the last 7 days, else 1.0
 * Tie-break: higher D, then the oldest first-raised. No hidden boosts.
 */
const { URGENCY_WEIGHT } = require('../shared/catalog');

const DAY = 86400000;
const round1 = (x) => Math.round(x * 10) / 10;

function median(nums) {
  if (!nums.length) return 1;
  const s = [...nums].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * @param {object[]} requests confirmed requests of ONE group
 * @param {object[]} votes votes of that group
 * @param {number} now epoch ms
 */
function breakdown(requests, votes, now = Date.now(), opts = {}) {
  // One person = one count: keep each villager's earliest request.
  const byPerson = new Map();
  for (const r of requests) {
    const prev = byPerson.get(r.villagerId);
    if (!prev || r.createdAt < prev.createdAt) byPerson.set(r.villagerId, r);
  }
  const people = [...byPerson.values()];
  const D = people.length;
  // Latest vote per villager counts.
  const latest = new Map();
  for (const v of [...votes].sort((a, b) => (a.ts < b.ts ? -1 : 1))) latest.set(v.villagerId, v.value);
  let Y = 0; let N = 0;
  for (const val of latest.values()) (val === 'yes' ? Y++ : N++);
  const net = Math.max(0, Y - N);
  const weights = opts.urgency || URGENCY_WEIGHT;
  const windowDays = opts.recencyDays || 7;
  const boost = opts.recencyBoost == null ? 1.2 : opts.recencyBoost;
  const safety = requests.some((r) => r.safety);
  const Umedian = median(people.map((r) => weights[r.urgency] || 1));
  const U = safety ? 2.0 : Umedian;
  const newThisWeek = people.filter((r) => now - Date.parse(r.createdAt) <= windowDays * DAY).length;
  const R = newThisWeek > 0 ? boost : 1.0;
  const score = round1((D + 0.5 * net) * U * R);
  const firstAt = people.reduce((m, r) => (!m || r.createdAt < m ? r.createdAt : m), null);
  const urgency = U >= 2 ? 'high' : U >= 1.5 ? 'medium' : 'low';
  return { D, Y, N, net, half: net * 0.5, U, R, safety, urgency, newThisWeek, score, firstAt, recencyDays: windowDays };
}

/** Sort groups (already annotated with .rank breakdown) by score, then D, then oldest. */
function sortRanked(list) {
  return list.sort((a, b) => b.why.score - a.why.score || b.why.D - a.why.D || String(a.why.firstAt).localeCompare(String(b.why.firstAt)));
}

/** Human sentence used in the UI and in exports: "23 people + ½ × 11 net yes × High ×2 × New this week ×1.2 = 68.4" */
function explain(w) {
  const u = w.U === 2 ? 'High' : w.U === 1.5 ? 'Medium' : w.U === 1 ? 'Low' : 'Mixed';
  const window = w.recencyDays || 7;
  return `${w.D} people + ½ × ${w.net} net yes × ${u} urgency ×${w.U} × ${w.R > 1 ? `new in ${window} days ×${w.R}` : `none in ${window} days ×1.0`} = ${w.score}`;
}

module.exports = { breakdown, sortRanked, explain, median, round1 };
