/*
 * Offline outbox (IndexedDB). A recorded need is saved on the phone first,
 * then sent with an idempotency key, so a flaky network never loses it and
 * never creates duplicates.
 */
(function (root) {
  'use strict';
  var DB = 'vgs', STORE = 'outbox';
  var dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!root.indexedDB) return reject(new Error('no idb'));
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var out = fn(t.objectStore(STORE));
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); };
      });
    });
  }
  var memory = []; // fallback when IndexedDB is blocked (private mode)
  var api = {
    put: function (item) { return tx('readwrite', function (s) { return s.put(item); }).catch(function () { memory = memory.filter(function (x) { return x.id !== item.id; }).concat([item]); }); },
    all: function () { return tx('readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }).catch(function () { return memory.slice(); }); },
    remove: function (id) { return tx('readwrite', function (s) { return s.delete(id); }).catch(function () { memory = memory.filter(function (x) { return x.id !== id; }); }); },
    count: function () { return api.all().then(function (a) { return a.length; }); },
  };
  root.VGSOutbox = api;
})(typeof self !== 'undefined' ? self : this);
