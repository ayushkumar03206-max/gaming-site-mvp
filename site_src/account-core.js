/* Player profile rules (pure logic): which saved values belong to a profile, how two copies are merged, and the
 * profile level. Every value is "best so far", so merging always keeps the higher number and nothing is ever lost. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GLAccountCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // localStorage keys that hold one best score: [key, game slug, label]
  var BESTS = [
    ['gl_neon_dodge_best', 'rush-arena', 'Best score'],
    ['gl_rush_best_easy', 'highway-rush', 'Best, Easy'], ['gl_rush_best_normal', 'highway-rush', 'Best, Normal'], ['gl_rush_best_hard', 'highway-rush', 'Best, Hard'],
    ['gl_brick_best', 'brick-breaker', 'Best score'], ['gl_fruit_best', 'fruit-slice', 'Best score'], ['gl_shooter_best', 'space-shooter', 'Best score'],
    ['gl_memory_best_easy', 'memory-match', 'Best, Easy'], ['gl_memory_best_medium', 'memory-match', 'Best, Medium'], ['gl_memory_best_hard', 'memory-match', 'Best, Hard'],
    ['gl_snake_best_relaxed', 'snake-arena', 'Best, Relaxed'], ['gl_snake_best_classic', 'snake-arena', 'Best, Classic'], ['gl_snake_best_fast', 'snake-arena', 'Best, Fast'],
    ['gl_fusion_best', 'tile-fusion', 'Best score'], ['gl_tower_best', 'tower-builder', 'Best score'], ['gl_bubble_best', 'bubble-shooter', 'Best score']
  ];
  // keys that hold an object of numbers (levels, stars, wins, times played)
  var OBJECTS = ['gl_chroma_shift_v1', 'gl_gummy_progress', 'gl_parking_stars', 'gl_plays_v1', 'gl_pathforge_v1'];
  var KEYS = BESTS.map(function (b) { return b[0]; }).concat(OBJECTS);

  /** Keeps only finite numbers >= 0 in at most three levels of objects; anything else is dropped. */
  function clean(v, depth) {
    if (typeof v === 'number') return isFinite(v) && v >= 0 && v <= 1e15 ? v : undefined;
    if (!v || typeof v !== 'object' || Array.isArray(v) || depth <= 0) return undefined;
    var out = {}, n = 0;
    Object.keys(v).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.length > 40 || n >= 200) return;
      var c = clean(v[k], depth - 1); if (c !== undefined) { out[k] = c; n++; }
    });
    return out;
  }
  function cleanAll(data) {
    var out = {};
    if (!data || typeof data !== 'object') return out;
    BESTS.forEach(function (b) { if (typeof data[b[0]] === 'number') { var c = clean(data[b[0]], 0); if (c !== undefined) out[b[0]] = c; } });
    OBJECTS.forEach(function (k) { if (data[k] && typeof data[k] === 'object') { var c = clean(data[k], 3); if (c && Object.keys(c).length) out[k] = c; } });
    return out;
  }
  function mergeValue(a, b) {
    if (a === undefined) return b; if (b === undefined) return a;
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (typeof a !== typeof b) return a;
    var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) { out[k] = mergeValue(a[k], b[k]); });
    return out;
  }
  function merge(a, b) { return mergeValue(cleanAll(a), cleanAll(b)); }
  /** Same content, whatever the key order. */
  function stable(v) {
    if (!v || typeof v !== 'object') return JSON.stringify(v);
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function same(a, b) { return stable(cleanAll(a)) === stable(cleanAll(b)); }

  /** Read from / write to a localStorage-like store. Wayblocker keeps settings beside its record: only the record moves. */
  function read(store) {
    var out = {};
    KEYS.forEach(function (k) {
      try { var v = JSON.parse(store.getItem(k)); if (k === 'gl_pathforge_v1') v = v && v.record ? { record: v.record } : null; if (v != null) out[k] = v; } catch (e) { /* damaged value: skip it */ }
    });
    return cleanAll(out);
  }
  function parsed(store, k) { try { return JSON.parse(store.getItem(k)) || {}; } catch (e) { return {}; } }
  function write(store, data) {
    data = cleanAll(data);
    Object.keys(data).forEach(function (k) {
      var v = data[k];
      if (k === 'gl_pathforge_v1') { var cur = parsed(store, k); cur.record = v.record || cur.record; v = cur; }
      if (k === 'gl_chroma_shift_v1') v = { unlocked: v.unlocked || 1, levels: v.levels || {} };
      if (k === 'gl_gummy_progress') v = { unlocked: v.unlocked || 1, stars: v.stars || {} };
      store.setItem(k, JSON.stringify(v));
    });
  }
  /** Removes the profile's progress from this device (after signing out). Sound, speed and other settings stay. */
  function clear(store) {
    KEYS.concat(['gl_fusion_save']).forEach(function (k) {
      if (k === 'gl_pathforge_v1') { var cur = parsed(store, k); delete cur.record; delete cur.profile; store.setItem(k, JSON.stringify(cur)); } else store.removeItem(k);
    });
  }

  /** XP: 10 per game started, 20 per star, 30 per best score set. Level n starts at 50 * (n - 1)^2 XP. */
  function summary(data) {
    data = cleanAll(data);
    var add = function (o, f) { var s = 0; Object.keys(o || {}).forEach(function (k) { s += f(o[k]) || 0; }); return s; };
    var chroma = (data.gl_chroma_shift_v1 || {}).levels, gummy = (data.gl_gummy_progress || {}).stars;
    var stars = add(chroma, function (l) { return Math.min(3, l.stars); }) + add(gummy, function (n) { return Math.min(3, n); }) + add(data.gl_parking_stars, function (n) { return Math.min(3, n); });
    var plays = add(data.gl_plays_v1, function (p) { return p.n; }), games = Object.keys(data.gl_plays_v1 || {}).length;
    var bests = BESTS.filter(function (b) { return data[b[0]] > 0; });
    var xp = plays * 10 + stars * 20 + bests.length * 30, level = Math.floor(Math.sqrt(xp / 50)) + 1;
    var rows = bests.map(function (b) { return { slug: b[1], label: b[2], value: data[b[0]] }; });
    var st = function (slug, n, max) { if (n) rows.push({ slug: slug, label: 'Stars', value: n + ' / ' + max }); };
    st('chroma-shift', add(chroma, function (l) { return Math.min(3, l.stars); }), 90); st('gummy-grid', add(gummy, function (n) { return Math.min(3, n); }), 90); st('car-parking', add(data.gl_parking_stars, function (n) { return Math.min(3, n); }), 27);
    return { xp: xp, level: level, from: 50 * (level - 1) * (level - 1), next: 50 * level * level, stars: stars, plays: plays, games: games, rows: rows };
  }
  function cleanName(n) { return String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24); }

  return { KEYS: KEYS, clean: cleanAll, merge: merge, same: same, read: read, write: write, clear: clear, summary: summary, cleanName: cleanName };
});
