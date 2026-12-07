/* ============================================================
   Lumi LDK - persistence
   localStorage, wrapped so private browsing never breaks the game.
   Nothing ever leaves the device.
   ============================================================ */
(function (LUMI) {
  'use strict';

  var PREFIX = 'ldk.lumi.';

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  var DEFAULTS = { sound: true, voice: true, color: 'purple', acc: [], looks: {}, name: '', tipsSeen: {}, finishedOn: '' };

  /** `acc` used to be one id ('bow'); now it is a list. Keep only real, wearable ids. */
  function normalizeAcc(acc) {
    var known = (LUMI.ACCESSORIES || []).map(function (a) { return a.id; });
    return [].concat(acc || []).filter(function (id, i, all) {
      return id !== 'none' && known.indexOf(id) >= 0 && all.indexOf(id) === i;
    });
  }

  /** { bow: 'purple', ... } — only looks that exist for that accessory. */
  function normalizeLooks(looks) {
    var out = {};
    if (!looks || typeof looks !== 'object') return out;
    (LUMI.ACCESSORIES || []).forEach(function (a) {
      var id = looks[a.id];
      if ((a.looks || []).some(function (l) { return l.id === id; })) out[a.id] = id;
    });
    return out;
  }

  LUMI.storage = {
    getSettings: function () {
      var saved = read('settings', {}) || {};
      var out = {};
      Object.keys(DEFAULTS).forEach(function (k) { out[k] = saved[k] === undefined ? DEFAULTS[k] : saved[k]; });
      out.acc = normalizeAcc(out.acc);
      out.looks = normalizeLooks(out.looks);
      return out;
    },

    saveSettings: function (patch) {
      var next = this.getSettings();
      Object.keys(patch).forEach(function (k) { next[k] = patch[k]; });
      write('settings', next);
      return next;
    },

    /** Best stars per level id: { 'garden-1': 3, ... } */
    getStars: function () {
      var s = read('stars', {});
      return s && typeof s === 'object' ? s : {};
    },

    /** Keeps the best result; returns true when it improved. */
    saveStars: function (levelId, stars) {
      var all = this.getStars();
      if ((all[levelId] || 0) >= stars) return false;
      all[levelId] = stars;
      write('stars', all);
      return true;
    },

    /** Erases progress, keeps preferences (sound, voice, Lumi's look reset to default). */
    reset: function () {
      write('stars', {});
      var s = this.getSettings();
      write('settings', { sound: s.sound, voice: s.voice, color: s.color, acc: [], looks: s.looks, name: s.name, tipsSeen: {}, finishedOn: '' });
    }
  };

})(window.LUMI = window.LUMI || {});
