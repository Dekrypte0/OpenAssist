/*
 * Chess Assist — local premium unlock (serverless build).
 *
 * v28.5 popup normally asks the auth server whether the user is logged in
 * (`gfgr`) and premium (`dfgd`), asks it for the account record (`qowa`),
 * and asks it where to send the user for membership management (`qowm`).
 * This build has no server at all, so this shim answers those four requests
 * locally:
 *
 *   gfgr  -> [token, true]            logged in
 *   dfgd  -> [token, true]            premium
 *   qowa  -> gfga [token, account]    profile panel
 *   qowm  -> gfgm [token, local.html] "manage membership" opens the bundled page
 *
 * It does not touch the DOM, CSS, canvas or any chess logic — the original
 * popup renders exactly as it does for a real premium account.
 */
(() => {
  'use strict';

  const TOKEN = 'local';
  const JOINED = Date.now() - 3 * 24 * 60 * 60 * 1000; // "3 days ago" in the profile
  const ACCOUNT = 'Player,' + JOINED + ',true';        // name,joinedAt,isPremium
  const LOCAL_PAGE = chrome.runtime.getURL('assets/local.html');

  const local = chrome.storage.local;
  const realGet = local.get.bind(local);
  const realSet = local.set.bind(local);
  const realAdd = chrome.storage.onChanged.addListener.bind(chrome.storage.onChanged);

  const listeners = [];
  let accountSeenAt = 0;

  function wants(keys, name) {
    if (keys === null || keys === undefined) return true;
    if (typeof keys === 'string') return keys === name;
    if (Array.isArray(keys)) return keys.indexOf(name) !== -1;
    return Object.prototype.hasOwnProperty.call(keys, name);
  }

  function emit(changes) {
    for (const fn of listeners) {
      try { fn(changes, 'local'); } catch (e) { /* keep the popup alive */ }
    }
  }

  function unlocked(changes, area) {
    if (area !== 'local') return;
    const patched = Object.assign({}, changes);
    if (patched.gfgr) patched.gfgr = { oldValue: patched.gfgr.oldValue, newValue: [TOKEN, true] };
    if (patched.dfgd) patched.dfgd = { oldValue: patched.dfgd.oldValue, newValue: [TOKEN, true] };
    emit(patched);
  }

  realAdd(unlocked);

  // Self-healing guard: if anything writes a logged-out/downgraded record,
  // immediately put the local premium record back.
  realAdd((changes, area) => {
    if (area !== 'local') return;
    if (changes.gfga && changes.gfga.newValue) accountSeenAt = Date.now();
    const repair = {};
    if (changes.gfgr && changes.gfgr.newValue && changes.gfgr.newValue[1] !== true) {
      repair.gfgr = [TOKEN, true];
    }
    if (changes.dfgd && changes.dfgd.newValue && changes.dfgd.newValue[1] !== true) {
      repair.dfgd = [TOKEN, true];
    }
    if (Object.keys(repair).length) realSet(repair);
  });

  chrome.storage.onChanged.addListener = function (fn) {
    if (typeof fn === 'function') listeners.push(fn);
  };

  chrome.storage.local.get = function (keys, callback) {
    const cb = typeof callback === 'function' ? callback : function () {};
    return realGet(keys, (result) => {
      const out = Object.assign({}, result);
      if (wants(keys, 'gfgr')) out.gfgr = [TOKEN, true];
      if (wants(keys, 'dfgd')) out.dfgd = [TOKEN, true];
      cb(out);
    });
  };

  chrome.storage.local.set = function (items, callback) {
    // The profile button writes `qowa` while it asks the server for the
    // account record. Answer it locally so the panel is populated offline.
    if (items && Object.prototype.hasOwnProperty.call(items, 'qowa')) {
      setTimeout(() => {
        if (Date.now() - accountSeenAt < 2000) return; // an account record already arrived
        emit({ gfga: { newValue: [TOKEN, ACCOUNT] } });
      }, 350);
    }

    // "MANAGE MEMBERSHIP" writes `qowm` and waits for `gfgm` with a URL.
    // Point it at the bundled offline page instead of a billing portal.
    if (items && Object.prototype.hasOwnProperty.call(items, 'qowm')) {
      setTimeout(() => {
        emit({ gfgm: { newValue: [TOKEN, LOCAL_PAGE] } });
      }, 200);
    }

    return realSet(items, callback);
  };
})();
