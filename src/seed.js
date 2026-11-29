'use strict';
/*
 * Demo data: 30 realistic requests across 4 wards in Hindi, Telugu, Tamil,
 * Marathi, Bengali and English, plus agenda items, votes and updates.
 * Every request goes through the same offline classifier + grouping code
 * the live app uses, so the seeded dashboard is an honest preview.
 */
const { classifyLocal } = require('./classify');
const { assignGroup } = require('./grouping');
const I18N = require('../shared/i18n');

const WARDS = [
  { id: 1, name: 'Ramnagar' },
  { id: 2, name: 'Kothapet' },
  { id: 3, name: 'Bazaar Line' },
  { id: 4, name: 'Nehru Colony' },
];

// [ward, lang, transcript, English translation, days ago]
const REQUESTS = [
  // Ward 4 — broken handpump
  [4, 'hi', 'हमारे वार्ड 4 का हैंडपंप दो महीने से खराब है, पीने का पानी नहीं मिल रहा', 'The handpump in our ward 4 has been broken for two months, we are not getting drinking water', 9],
  [4, 'hi', 'नेहरू कॉलोनी में हैंडपंप टूटा पड़ा है, औरतों को एक किलोमीटर दूर से पानी लाना पड़ता है', 'The handpump in Nehru Colony is broken, women have to fetch water from a kilometre away', 8],
  [4, 'te', 'వార్డు 4 లో బోరు పంపు పాడైపోయింది, నీళ్ళు రావడం లేదు', 'In ward 4 the bore pump has broken down, no water is coming', 6],
  [4, 'te', 'మా వీధిలో చేతి పంపు రెండు నెలలుగా పనిచేయడం లేదు', 'The hand pump on our street has not worked for two months', 5],
  [4, 'en', 'Ward 4 handpump still broken, children are drinking pond water and falling sick', 'Ward 4 handpump still broken, children are drinking pond water and falling sick', 3],
  [4, 'hi', 'हैंडपंप ठीक करवा दीजिए, बहुत तकलीफ है', 'Please get the handpump repaired, it is very hard for us', 1],
  // Ward 2 — road to school
  [2, 'hi', 'स्कूल जाने वाली सड़क में बड़े गड्ढे हैं, बारिश में बच्चे गिर जाते हैं', 'The road to the school has big potholes, children fall during the rains', 12],
  [2, 'te', 'కొత్తపేట రోడ్డు మీద గుంతలు ఉన్నాయి, ఆటో రావడం లేదు', 'There are potholes on the Kothapet road, autos do not come', 10],
  [2, 'mr', 'आमच्या वार्डातील रस्ता खूप खराब आहे, चिखल होतो', 'The road in our ward is very bad, it turns to mud', 7],
  [2, 'en', 'Kachha road to the school becomes mud every monsoon, please make it pucca', 'Kachha road to the school becomes mud every monsoon, please make it pucca', 4],
  // Ward 1 — old-age pension
  [1, 'hi', 'तीन महीने से वृद्धावस्था पेंशन नहीं आई, दवाई के पैसे नहीं हैं', 'Old-age pension has not come for three months, I have no money for medicine', 11],
  [1, 'te', 'నాకు మూడు నెలలుగా వృద్ధాప్య పింఛన్ రాలేదు', 'I have not received my old-age pension for three months', 9],
  [1, 'hi', 'मेरी माँ की पेंशन बंद हो गई, बैंक वाले कहते हैं ई-केवाईसी करो', "My mother's pension has stopped, the bank says to do e-KYC", 6],
  [1, 'bn', 'আমার বয়স্ক ভাতা তিন মাস ধরে বন্ধ', 'My old-age allowance has been stopped for three months', 2],
  // Ward 3 — ration
  [3, 'hi', 'राशन की दुकान महीने में सिर्फ दो दिन खुलती है', 'The ration shop opens only two days a month', 13],
  [3, 'te', 'మా కుటుంబానికి ఇంకా రేషన్ కార్డు రాలేదు', 'Our family still has not received a ration card', 8],
  [3, 'hi', 'राशन कार्ड में मेरे बच्चों का नाम नहीं जुड़ा', "My children's names have not been added to the ration card", 5],
  [3, 'en', 'Ration dealer gives less rice than what is written, 5 kg missing each month', 'Ration dealer gives less rice than what is written, 5 kg missing each month', 2],
  // Ward 3 — health centre
  [3, 'hi', 'प्राथमिक स्वास्थ्य केंद्र में डॉक्टर हफ्ते में एक बार आते हैं, बुखार में दवा नहीं मिलती', 'The doctor comes to the primary health centre once a week, we do not get medicine for fever', 7],
  [3, 'ta', 'மருத்துவமனையில் மருத்துவர் இல்லை, காய்ச்சலுக்கு மருந்து இல்லை', 'There is no doctor at the hospital and no medicine for fever', 4],
  [3, 'en', 'Pregnant women in ward 3 have no ambulance, 108 takes two hours to reach us', 'Pregnant women in ward 3 have no ambulance, 108 takes two hours to reach us', 1],
  // Ward 1 — blocked drains
  [1, 'hi', 'नाली जाम है, गंदा पानी घरों में घुस रहा है, मच्छर बहुत हैं', 'The drain is blocked, dirty water is entering homes, there are lots of mosquitoes', 10],
  [1, 'te', 'మురుగు కాలువ నిండిపోయింది, దోమలు ఎక్కువయ్యాయి', 'The sewage drain is overflowing, mosquitoes have increased', 6],
  [1, 'en', 'Open drain near Ramnagar school is overflowing, the smell is unbearable', 'Open drain near Ramnagar school is overflowing, the smell is unbearable', 3],
  // Ward 2 — street lights
  [2, 'hi', 'गली की स्ट्रीट लाइट दस दिन से बंद है', 'The street light in our lane has been off for ten days', 9],
  [2, 'te', 'వీధి దీపాలు వెలగడం లేదు, రాత్రి ఆడవాళ్లకు భయంగా ఉంది', 'Street lights are not working, women feel unsafe at night', 2],
  // Ward 1 — dirty water tank
  [1, 'hi', 'पानी की टंकी से गंदा पानी आ रहा है, बच्चे बीमार पड़ रहे हैं', 'Dirty water is coming from the water tank, children are falling sick', 5],
  [1, 'en', 'Overhead tank in Ramnagar not cleaned for a year, water smells bad', 'Overhead tank in Ramnagar not cleaned for a year, water smells bad', 2],
  // Ward 4 — widow pension
  [4, 'hi', 'विधवा पेंशन का फॉर्म छह महीने पहले भरा था, अभी तक कुछ नहीं हुआ', 'I filled the widow pension form six months ago, nothing has happened yet', 8],
  [4, 'te', 'వితంతు పింఛన్ కోసం దరఖాస్తు చేశాను, ఇంకా మంజూరు కాలేదు', 'I applied for widow pension, it has not been sanctioned yet', 3],
];

const daysAgo = (d, hourOffset = 0) => new Date(Date.now() - d * 864e5 - hourOffset * 36e5).toISOString();
const phoneFor = (i) => `98${String(48000000 + i * 7919).padStart(8, '0')}`;

function seed(store) {
  store.reset();
  REQUESTS.forEach(([ward, lang, transcript, translation, ago], i) => {
    const phone = phoneFor(i);
    // Deterministic demographic mix: ~60% women, ~45% can't read, a third 60+.
    const gender = i % 5 < 3 ? 'f' : 'm';
    const literate = i % 9 < 4 ? 'no' : 'yes';
    store.insert('users', { phone, lang, ward, gender, literate, age60plus: i % 3 === 0, createdAt: daysAgo(ago + 1) });
    const c = classifyLocal(transcript, { lang, ward, translation });
    const req = store.insert('requests', {
      id: store.nextId('r'), phone, lang, transcript, translation,
      translationSource: 'seed', topic: c.topic, object: c.object, ward: c.ward,
      urgency: c.urgency, summary: c.summary, engine: 'keywords', audioUrl: null,
      source: i % 4 === 1 ? 'missed-call' : 'app', notes: [], groupId: null,
      createdAt: daysAgo(ago, i % 7),
    });
    assignGroup(store, req);
  });

  // Agenda items with votes from villagers in that ward.
  const plan = [
    { object: 'road', ward: 2, yes: 12, no: 3, status: 'inspection', ago: 2 },
    { object: 'pension', ward: 1, yes: 15, no: 4, status: 'forwarded', ago: 1 },
    { object: 'clinic', ward: 3, yes: 9, no: 1, status: 'agenda', ago: 0.5 },
  ];
  let voter = 100;
  for (const p of plan) {
    const group = store.find('groups', (g) => g.object === p.object && g.ward === p.ward);
    if (!group) continue;
    group.onAgenda = true;
    const item = store.insert('agenda', { id: store.nextId('a'), groupId: group.id, createdAt: daysAgo(p.ago + 1) });
    for (let k = 0; k < p.yes + p.no; k++) {
      store.insert('votes', { agendaId: item.id, phone: phoneFor(voter++), vote: k < p.yes ? 'yes' : 'no', via: k % 3 ? 'voice' : 'button', createdAt: daysAgo(p.ago) });
    }
    const text = {};
    for (const { code } of I18N.LANGS) {
      text[code] = `${I18N.WARD_WORD[code]} ${p.ward} · ${I18N.itemLabel(p.object, code)}: ${I18N.statusText(p.status, code)}`;
    }
    store.insert('updates', { id: store.nextId('u'), groupId: group.id, ward: p.ward, statusKey: p.status, text, untranslated: [], createdAt: daysAgo(p.ago) });
  }
  store.flush();
  return { requests: store.data.requests.length, groups: store.data.groups.length };
}

module.exports = { seed, WARDS, REQUESTS };
