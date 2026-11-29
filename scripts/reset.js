#!/usr/bin/env node
'use strict';
/* Wipe data/ and reload the Kondapur sample. Same result every time. */
const path = require('path');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');

const dir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const store = new Store(dir);
const out = seed(store);
store.data.schema = 2;
store.flush();
console.log(`[reset] ${dir}: ${out.villagers} villagers, ${out.requests} requests, ${out.groups} groups`);
