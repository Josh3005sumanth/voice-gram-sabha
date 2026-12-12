'use strict';
/*
 * Spoken briefing for the sarpanch. A short question in English, Hindi,
 * Telugu, Hinglish, or Tenglish becomes a card and a sentence to read aloud.
 * No network. The console speaks it with the browser, or with Sarvam when set.
 */
const DEMO_LINES = [
  { id: 'te', label: 'Telugu', lang: 'te', ward: 3, transcript: 'గుడి దగ్గర చేతి పంపు రెండు నెలలుగా పాడైంది' },
  { id: 'hi', label: 'Hindi', lang: 'hi', ward: 4, transcript: 'मार्केट के पास नाली उफान पर है, बदबू आ रही है' },
  { id: 'hinglish', label: 'Hinglish', lang: 'hi', ward: 2, transcript: 'ward 2 mein pani nahi aa raha hai do mahine se' },
  { id: 'tenglish', label: 'Tenglish', lang: 'te', ward: 1, transcript: 'school daggara roadu gundalu undi, bike vellalem' },
  { id: 'en', label: 'English', lang: 'en', ward: 1, transcript: 'Street lights are off on the school road and children are scared at night' },
];

function intentOf(text) {
  const raw = String(text || '').trim();
  const low = raw.toLowerCase();
  const wardMatch = raw.match(/(?:ward|वार्ड|వార్డు|వార్డ్)\s*(\d{1,2})/i);
  const ward = wardMatch ? Number(wardMatch[1]) : null;
  const overdue = /overdue|promise|promises|late|pending|बाकी|वाद|గడువు|హామీ|over due/i.test(low + raw);
  const top = /top|read|issue|issues|brief|summary|agenda|मुख्य|मुद्द|సమస్య|ముఖ్య|rank/i.test(low + raw);
  let intent = 'top';
  if (ward && overdue) intent = 'ward-overdue';
  else if (overdue) intent = 'overdue';
  else if (ward) intent = 'ward';
  else if (!top && raw) intent = 'top';
  if (!raw) intent = 'help';
  return { intent, ward, heard: raw };
}

function issueLine(g, i) {
  return `${i + 1}. ${g.title}, Ward ${g.ward}, ${g.people} people, score ${g.score}, ${g.urgency} urgency.`;
}

function promiseLine(p) {
  const late = p.daysOverdue ? `, ${p.daysOverdue} days overdue` : '';
  return `${p.title}, Ward ${p.ward}, ${p.lead || 'the panchayat'}, due ${p.due || 'no date'}${late}.`;
}

/**
 * @param {string} query
 * @param {{ village?: string, wards?: object[], issues?: object[], promises?: object[] }} data
 */
function answerBriefing(query, data = {}) {
  const parsed = intentOf(query);
  const village = data.village || 'this village';
  const issues = Array.isArray(data.issues) ? data.issues : [];
  const promises = Array.isArray(data.promises) ? data.promises : [];
  const wardName = (n) => {
    const w = (data.wards || []).find((x) => Number(x.n) === Number(n));
    return w && w.name ? `${w.name}` : `Ward ${n}`;
  };
  if (parsed.intent === 'help') {
    const spoken = `Ask me to read the top village issues, the overdue promises, or a summary for one ward.`;
    return { intent: 'help', title: 'Ask in your own words', spoken, items: [], heard: '', engine: 'rules' };
  }
  if (parsed.intent === 'overdue' || parsed.intent === 'ward-overdue') {
    let rows = promises.filter((p) => p.state === 'overdue');
    if (parsed.ward) rows = rows.filter((p) => Number(p.ward) === parsed.ward);
    const title = parsed.ward ? `Overdue promises in ${wardName(parsed.ward)}` : 'Overdue promises';
    const spoken = rows.length
      ? `${village} has ${rows.length} overdue promise${rows.length === 1 ? '' : 's'}. ${rows.slice(0, 3).map(promiseLine).join(' ')}`
      : `${village} has no overdue promise${parsed.ward ? ` in ${wardName(parsed.ward)}` : ''}.`;
    return { intent: parsed.intent, title, spoken, heard: parsed.heard, ward: parsed.ward, items: rows.slice(0, 6), engine: 'rules' };
  }
  if (parsed.intent === 'ward') {
    const rows = issues.filter((g) => Number(g.ward) === parsed.ward);
    const late = promises.filter((p) => p.state === 'overdue' && Number(p.ward) === parsed.ward);
    const title = `Summary for ${wardName(parsed.ward)}`;
    const head = rows.length
      ? `${wardName(parsed.ward)} has ${rows.length} open need${rows.length === 1 ? '' : 's'}. ${rows.slice(0, 3).map(issueLine).join(' ')}`
      : `${wardName(parsed.ward)} has no open need on the ranked list.`;
    const tail = late.length ? ` Overdue: ${late.map(promiseLine).join(' ')}` : '';
    return { intent: 'ward', title, spoken: head + tail, heard: parsed.heard, ward: parsed.ward, items: rows.slice(0, 5), overdue: late, engine: 'rules' };
  }
  const top = issues.slice(0, 3);
  const spoken = top.length
    ? `The top ${top.length} open needs in ${village} are: ${top.map(issueLine).join(' ')}`
    : `${village} has no open needs on the list.`;
  return { intent: 'top', title: `Top ${top.length || ''} needs`.trim(), spoken, heard: parsed.heard, items: top, engine: 'rules' };
}

module.exports = { answerBriefing, intentOf, DEMO_LINES };
