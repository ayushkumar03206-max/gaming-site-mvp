/* Gummy Grid rules (match-three puzzle) (pure logic). The grid is a flat array of 64 cells, row-major.
 * A cell is {id, c, s}: c = colour 0-5 (-1 for a rainbow gummy), s = null | 'row' | 'col' | 'bomb' | 'rainbow'.
 * swap() plays a whole move, cascades included, and returns the steps so the screen can animate them.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GummyLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var N = 8, CELLS = N * N, MAX_LEVEL = 30;
  // Moves per level. Set from 200 games per level by a simple computer player (see tests/js/gummy-grid.test.js).
  var MOVES = [15, 14, 22, 27, 25, 38, 24, 21, 34, 27, 24, 35, 29, 26, 49, 31, 26, 34, 35, 27, 61, 36, 29, 44, 37, 29, 30, 40, 30, 54];

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** Level goals: 1, 4, 7... score; 2, 5, 8... collect gummies; 3, 6, 9... clear the jelly squares. */
  function levelDef(n) {
    n = clamp(Math.round(n) || 1, 1, MAX_LEVEL);
    var tier = Math.floor((n - 1) / 3), kind = (n - 1) % 3, d = { level: n, colors: n < 4 ? 5 : 6, moves: MOVES[n - 1] || 25, goals: [], jelly: null };
    if (kind === 0) d.goals.push({ type: 'score', need: 1200 + tier * 350 });
    else if (kind === 1) {
      var a = n % d.colors, b = (n + 2) % d.colors;
      d.goals.push({ type: 'collect', color: a, need: 14 + tier * 2 });
      if (tier > 0) d.goals.push({ type: 'collect', color: b, need: 12 + tier * 2 });
    } else {
      var half = clamp(1 + Math.floor(tier / 2), 1, 3); d.jelly = new Array(CELLS).fill(0);
      for (var i = 0; i < CELLS; i++) {
        var r = Math.floor(i / N), c = i % N, dr = Math.min(Math.abs(r - 3), Math.abs(r - 4)), dc = Math.min(Math.abs(c - 3), Math.abs(c - 4));
        var on = tier % 3 === 0 ? dr <= half && dc <= half : tier % 3 === 1 ? dr + dc <= half + 1 : dr === 0 && dc <= half + 1 || dc === 0 && dr <= half + 1;
        if (on) d.jelly[i] = tier >= 5 && dr + dc < 2 ? 2 : 1;
      }
      d.goals.push({ type: 'jelly', need: d.jelly.reduce(function (s, v) { return s + v; }, 0) });
    }
    return d;
  }

  function cell(g, c, s) { return { id: ++g.uid, c: c, s: s || null }; }
  function randColor(g) { return Math.floor(g.rng() * g.colors); }

  function fill(g) {
    do {
      for (var i = 0; i < CELLS; i++) {
        var c;
        do { c = randColor(g); } while ((i % N > 1 && g.grid[i - 1].c === c && g.grid[i - 2].c === c) || (i >= 2 * N && g.grid[i - N].c === c && g.grid[i - 2 * N].c === c));
        g.grid[i] = cell(g, c);
      }
    } while (!findMove(g));
  }

  function createGame(opts) {
    opts = opts || {};
    var d = levelDef(opts.level || 1);
    var g = { level: d.level, colors: d.colors, movesLeft: d.moves, moveLimit: d.moves, goals: d.goals.map(function (o) { return Object.assign({ have: 0 }, o); }),
      jelly: d.jelly ? d.jelly.slice() : null, grid: new Array(CELLS), score: 0, uid: 0, over: false, won: false, stars: 0,
      rng: opts.rng || (opts.seed != null ? mulberry(opts.seed) : Math.random) };
    fill(g);
    return g;
  }

  function adjacent(a, b) { var d = Math.abs(a - b); return d === N || (d === 1 && Math.floor(a / N) === Math.floor(b / N)); }

  /** Every line of three or more in one colour: [{cells, dir}]. */
  function runs(grid) {
    var out = [];
    ['row', 'col'].forEach(function (dir) {
      for (var a = 0; a < N; a++) {
        var line = [];
        for (var b = 0; b <= N; b++) {
          var i = dir === 'row' ? a * N + b : b * N + a, x = b < N ? grid[i] : null;
          if (line.length && x && x.c >= 0 && x.c === grid[line[0]].c) { line.push(i); continue; }
          if (line.length >= 3) out.push({ cells: line, dir: dir });
          line = x && x.c >= 0 ? [i] : [];
        }
      }
    });
    return out;
  }

  /** Does the gummy at i sit in a line of three? Cheaper than runs() for testing swaps. */
  function inLine(grid, i) {
    var c = grid[i].c, col = i % N, k, n; if (c < 0) return false;
    for (n = 1, k = i - 1; k >= 0 && k % N < col && grid[k].c === c; k--) n++;
    for (k = i + 1; k < CELLS && k % N > col && grid[k].c === c; k++) n++;
    if (n >= 3) return true;
    for (n = 1, k = i - N; k >= 0 && grid[k].c === c; k -= N) n++;
    for (k = i + N; k < CELLS && grid[k].c === c; k += N) n++;
    return n >= 3;
  }
  function flip(grid, a, b) { var t = grid[a]; grid[a] = grid[b]; grid[b] = t; }

  /** Is swapping a and b allowed? A swap must make a line, use a rainbow gummy or join two special gummies. */
  function canSwap(g, a, b) {
    if (a < 0 || b < 0 || a >= CELLS || b >= CELLS || !adjacent(a, b)) return false;
    var A = g.grid[a], B = g.grid[b];
    if (A.s === 'rainbow' || B.s === 'rainbow' || (A.s && B.s)) return true;
    flip(g.grid, a, b); var ok = inLine(g.grid, a) || inLine(g.grid, b); flip(g.grid, a, b);
    return ok;
  }
  function moves(g) {
    var out = [];
    for (var i = 0; i < CELLS; i++) {
      if (i % N < N - 1 && canSwap(g, i, i + 1)) out.push([i, i + 1]);
      if (i < CELLS - N && canSwap(g, i, i + N)) out.push([i, i + N]);
    }
    return out;
  }
  function findMove(g) {
    for (var i = 0; i < CELLS; i++) {
      if (i % N < N - 1 && canSwap(g, i, i + 1)) return [i, i + 1];
      if (i < CELLS - N && canSwap(g, i, i + N)) return [i, i + N];
    }
    return null;
  }

  function rowOf(i) { return Math.floor(i / N); }
  function area(i, kind, reach) { // cells hit by a special gummy at i
    var out = [], r = rowOf(i), c = i % N;
    for (var k = 0; k < CELLS; k++) {
      var kr = rowOf(k), kc = k % N;
      if (kind === 'row' ? Math.abs(kr - r) <= reach : kind === 'col' ? Math.abs(kc - c) <= reach : Math.abs(kr - r) <= reach && Math.abs(kc - c) <= reach) out.push(k);
    }
    return out;
  }
  function commonColor(g) { var n = [0, 0, 0, 0, 0, 0]; g.grid.forEach(function (x) { if (x && x.c >= 0) n[x.c]++; }); return n.indexOf(Math.max.apply(null, n)); }

  /** Clears `seed` cells plus everything the special gummies among them set off, then drops and refills. */
  function clearStep(g, seed, made, chain, used) {
    var hit = {}, queue = seed.slice(), blasts = [], gone = [];
    used = used || {};
    while (queue.length) {
      var i = queue.pop(); if (hit[i]) continue; hit[i] = true;
      var x = g.grid[i]; if (!x || !x.s || used[i]) continue;
      if (x.s === 'rainbow') { var col = commonColor(g); g.grid.forEach(function (y, k) { if (y && y.c === col) queue.push(k); }); blasts.push({ i: i, s: 'rainbow' }); }
      else { area(i, x.s, x.s === 'bomb' ? 1 : 0).forEach(function (k) { queue.push(k); }); blasts.push({ i: i, s: x.s }); }
    }
    Object.keys(hit).forEach(function (k) {
      k = +k; var x = g.grid[k]; if (!x) return;
      gone.push({ i: k, cell: x }); g.score += 10 * chain;
      g.goals.forEach(function (o) { if (o.type === 'collect' && o.color === x.c) o.have = Math.min(o.need, o.have + 1); });
      if (g.jelly && g.jelly[k]) { g.jelly[k]--; g.goals.forEach(function (o) { if (o.type === 'jelly') o.have++; }); }
      g.grid[k] = null;
    });
    made.forEach(function (m) { g.grid[m.i] = cell(g, m.s === 'rainbow' ? -1 : m.c, m.s); g.score += 40; });
    for (var c = 0; c < N; c++) { // gravity, then new gummies from the top
      var to = N - 1;
      for (var r = N - 1; r >= 0; r--) { var y = g.grid[r * N + c]; if (y) { g.grid[r * N + c] = null; g.grid[to * N + c] = y; to--; } }
      for (; to >= 0; to--) g.grid[to * N + c] = cell(g, randColor(g));
    }
    g.goals.forEach(function (o) { if (o.type === 'score') o.have = Math.min(o.need, g.score); });
    return { gone: gone, blasts: blasts, made: made, chain: chain, grid: g.grid.slice(), jelly: g.jelly ? g.jelly.slice() : null, score: g.score };
  }

  /** Lines on the board -> cells to clear and special gummies to make. `at` = the two swapped cells, preferred spots. */
  function matches(g, at) {
    var rs = runs(g.grid), seed = {}, made = {}, inRow = {}, inCol = {};
    rs.forEach(function (r) { r.cells.forEach(function (i) { seed[i] = true; (r.dir === 'row' ? inRow : inCol)[i] = true; }); });
    function spot(cells) { for (var k = 0; k < at.length; k++) if (cells.indexOf(at[k]) >= 0) return at[k]; return cells[Math.floor(cells.length / 2)]; }
    var done = {};
    rs.forEach(function (r, n) { if (r.cells.length >= 5) { var i = spot(r.cells); made[i] = { i: i, s: 'rainbow', c: -1 }; done[n] = true; } });
    rs.forEach(function (r, n) {
      if (done[n]) return;
      var cross = r.cells.filter(function (i) { return inRow[i] && inCol[i]; })[0];
      if (cross != null && !made[cross]) { if (r.dir === 'row') made[cross] = { i: cross, s: 'bomb', c: g.grid[cross].c }; return; }
      if (cross == null && r.cells.length === 4) { var i = spot(r.cells); if (!made[i]) made[i] = { i: i, s: r.dir, c: g.grid[i].c }; }
    });
    return { seed: Object.keys(seed).map(Number), made: Object.keys(made).map(function (k) { return made[k]; }) };
  }

  function shuffle(g) {
    var tries = 0;
    do {
      for (var i = CELLS - 1; i > 0; i--) flip(g.grid, i, Math.floor(g.rng() * (i + 1)));
      if (++tries > 200) { fill(g); break; }
    } while (runs(g.grid).length || !findMove(g));
  }

  function finish(g) {
    if (g.goals.every(function (o) { return o.have >= o.need; })) {
      g.over = g.won = true;
      var left = g.movesLeft / g.moveLimit; g.stars = left >= 0.3 ? 3 : left >= 0.12 ? 2 : 1;
      g.bonus = g.movesLeft * 50; g.score += g.bonus;
    } else if (g.movesLeft <= 0) g.over = true;
  }

  /** Plays one move. Returns {ok, steps, shuffled}; steps is empty when the swap is not allowed. */
  function swap(g, a, b) {
    if (g.over || !canSwap(g, a, b)) return { ok: false, steps: [] };
    var A = g.grid[a], B = g.grid[b], steps = [], chain = 1, seed = null, used = {};
    flip(g.grid, a, b); g.movesLeft--;
    if (A.s === 'rainbow' || B.s === 'rainbow') {
      var R = A.s === 'rainbow' ? A : B, O = R === A ? B : A, ri = R === A ? b : a; used[ri] = true;
      if (O.s === 'rainbow') { used[a] = used[b] = true; seed = g.grid.map(function (x, i) { return i; }); }
      else {
        seed = [ri];
        g.grid.forEach(function (x, i) { if (x.c === O.c) { seed.push(i); if (O.s && !x.s) x.s = O.s === 'bomb' ? 'bomb' : i % 2 ? 'row' : 'col'; } });
      }
    } else if (A.s && B.s) { // two specials: a bigger blast centred on the gummy you moved
      used[a] = used[b] = true;
      var bombs = (A.s === 'bomb') + (B.s === 'bomb');
      seed = bombs === 2 ? area(b, 'bomb', 2) : area(b, 'row', bombs).concat(area(b, 'col', bombs));
      seed.push(a, b);
    }
    if (seed) steps.push(clearStep(g, seed, [], chain++, used));
    for (;;) {
      var m = matches(g, steps.length ? [] : [b, a]); if (!m.seed.length) break;
      steps.push(clearStep(g, m.seed, m.made, chain++));
    }
    finish(g);
    var shuffled = false;
    if (!g.over && !findMove(g)) { shuffle(g); shuffled = true; }
    return { ok: true, steps: steps, shuffled: shuffled };
  }

  return { N: N, CELLS: CELLS, MAX_LEVEL: MAX_LEVEL, levelDef: levelDef, createGame: createGame, adjacent: adjacent, runs: runs, canSwap: canSwap, moves: moves, findMove: findMove, matches: matches, swap: swap, shuffle: shuffle, mulberry: mulberry };
});
