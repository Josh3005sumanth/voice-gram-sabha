'use strict';
/* Free-LLM provider chain: OpenRouter/OpenAI key > local Ollama (if reachable) > keyword classifier. */
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_MODEL']) delete process.env[k];
const ai = require('../src/ai');
const I18N = require('../shared/i18n');
const { classifyLocal } = require('../src/classify');

/** A tiny stand-in for Ollama's API that answers like qwen3 (with a <think> block). */
function fakeOllama() {
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen3:8b' }] }));
      if (req.url === '/v1/chat/completions') {
        seen.push(JSON.parse(body));
        const reply = '<think>The villager says the handpump is broken.</think>\n```json\n{"topic":"water","ward":4,"urgency":"high","summary":"Handpump in Ward 4 broken for two months","translation":"The handpump in our ward 4 has been broken for two months"}\n```';
        return res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }));
      }
      res.statusCode = 404;
      res.end('{}');
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}` })));
}

test('no keys and no Ollama -> keyword classifier, app still works', async () => {
  assert.equal(ai.llmConfig(), null);
  assert.equal(await ai.llmClassify('handpump broken', { lang: 'en', ward: 1 }), null);
  assert.equal(ai.status().provider, 'keywords');
});

test('unreachable Ollama falls back quickly without throwing', async () => {
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:9'; // nothing listens here
  const t0 = Date.now();
  assert.equal(await ai.probeOllama(true), false);
  assert.ok(Date.now() - t0 < 2500);
  assert.equal(ai.llmConfig(), null);
  assert.equal(ai.status().ollama.up, false);
  delete process.env.OLLAMA_BASE_URL;
});

test('local Ollama (qwen3) is used when reachable, <think> output is parsed', async () => {
  const fake = await fakeOllama();
  process.env.OLLAMA_BASE_URL = fake.url;
  try {
    assert.equal(await ai.probeOllama(true), true);
    const cfg = ai.llmConfig();
    assert.equal(cfg.name, 'ollama');
    assert.equal(cfg.model, 'qwen3:8b');
    const out = await ai.llmClassify('हमारे वार्ड 4 का हैंडपंप दो महीने से खराब है', { lang: 'hi', ward: 4 });
    assert.equal(out.topic, 'water');
    assert.equal(out.urgency, 'high');
    assert.equal(out.engine, 'ollama:qwen3:8b');
    assert.match(fake.seen[0].messages.at(-1).content, /\/no_think/);
    assert.equal(ai.status().provider, 'ollama');
  } finally {
    delete process.env.OLLAMA_BASE_URL;
    fake.server.close();
  }
});

test('an OpenRouter key wins over Ollama and defaults to a free model', () => {
  process.env.OPENROUTER_API_KEY = 'sk-or-test';
  try {
    const cfg = ai.llmConfig();
    assert.equal(cfg.name, 'openrouter');
    assert.match(cfg.model, /:free$/);
  } finally {
    delete process.env.OPENROUTER_API_KEY;
  }
});

test('placeholder keys from .env.example are ignored', () => {
  process.env.OPENROUTER_API_KEY = 'your-openrouter-api-key-here';
  try { assert.equal(ai.llmConfig(), null); } finally { delete process.env.OPENROUTER_API_KEY; }
});

test('parseLlmJson tolerates think blocks, fences and chatter', () => {
  assert.deepEqual(ai.parseLlmJson('<think>x {y}</think> Sure! {"a":1} hope that helps'), { a: 1 });
  assert.throws(() => ai.parseLlmJson('<think>only thinking</think>'));
});

test('every illustrated topic chip phrase is understood in all 6 languages', () => {
  for (const key of I18N.CHIPS) {
    for (const { code } of I18N.LANGS) {
      const r = classifyLocal(I18N.CHIP_PHRASES[key][code], { lang: code, ward: 2 });
      assert.equal(r.object, key, `${key}/${code}`);
    }
  }
});

test('every language has bottom-tab labels', () => {
  for (const { code } of I18N.LANGS) assert.deepEqual(Object.keys(I18N.TABS[code]).sort(), ['call', 'news', 'speak', 'vote']);
});
