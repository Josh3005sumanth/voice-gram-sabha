#!/usr/bin/env node
'use strict';
// Concatenates client/<app>/*.js (one closure split into readable parts) into public/js/<app>.js.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const apps = { villager: 'app.js', admin: 'admin.js' };
for (const [dir, out] of Object.entries(apps)) {
  const d = path.join(root, 'client', dir);
  if (!fs.existsSync(d)) continue;
  const parts = fs.readdirSync(d).filter((f) => f.endsWith('.js')).sort();
  const js = parts.map((f) => fs.readFileSync(path.join(d, f), 'utf8')).join('');
  new Function(js); // syntax check
  fs.writeFileSync(path.join(root, 'public', 'js', out), `/* Built from client/${dir}/ by scripts/build-client.js. Do not edit directly. */\n${js}`);
  console.log(`public/js/${out}: ${parts.length} parts, ${js.length} bytes`);
}
