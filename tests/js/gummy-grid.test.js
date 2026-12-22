'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const G = require(path.resolve(__dirname, '..', '..', 'games', 'gummy-grid', 'gummy-logic.js'));

/** Board from 8 strings of colour digits; 'R' = rainbow. */
function board(level, rows) {
  const g = G.createGame({ level, seed: 1 });
  rows.join('').split('').forEach((ch, i) => { g.grid[i] = { id: ++g.uid, c: ch === 'R' ? -1 : +ch, s: ch === 'R' ? 'rainbow' : null }; });
  return g;
}
const PLAIN = ['01230123', '12301230', '23012301', '30123012', '01230123', '12301230', '23012301', '30123012'];
const withCells = o => { const r = PLAIN.map(s => s.split('')); Object.keys(o).forEach(k => { r[Math.floor(k / 8)][k % 8] = o[k]; }); return r.map(x => x.join('')); };

test('gummy: new boards have no ready lines and at least one move, on every level', () => {
  for (let l = 1; l <= G.MAX_LEVEL; l++) for (let s = 0; s < 5; s++) {
    const g = G.createGame({ level: l, seed: s });
    assert.strictEqual(G.runs(g.grid).length, 0); assert.ok(G.findMove(g)); assert.ok(g.movesLeft >= 10);
  }
});

test('gummy: the same seed gives the same game', () => {
  const play = () => { const g = G.createGame({ level: 4, seed: 9 }); for (let i = 0; i < 8; i++) { const m = G.findMove(g); G.swap(g, m[0], m[1]); } return [g.score, g.grid.map(x => x.c)]; };
  assert.deepStrictEqual(play(), play());
});

test('gummy: swaps that make no line, or are not neighbours, cost nothing', () => {
  const g = board(1, PLAIN), before = JSON.stringify([g.grid, g.movesLeft, g.score]);
  for (const [a, b] of [[0, 1], [0, 2], [7, 8], [0, 9], [-1, 0], [63, 64]]) assert.strictEqual(G.swap(g, a, b).ok, false, a + ',' + b);
  assert.strictEqual(JSON.stringify([g.grid, g.movesLeft, g.score]), before);
});

test('gummy: lines of four and five and crossings make the right special gummy', () => {
  const kind = o => { const g = board(4, withCells(o)); return G.matches(g, []).made.map(m => m.s); };
  assert.deepStrictEqual(kind({ 24: 5, 25: 5, 26: 5 }), []);
  assert.deepStrictEqual(kind({ 24: 5, 25: 5, 26: 5, 27: 5 }), ['row']);
  assert.deepStrictEqual(kind({ 2: 5, 10: 5, 18: 5, 26: 5 }), ['col']);
  assert.deepStrictEqual(kind({ 24: 5, 25: 5, 26: 5, 27: 5, 28: 5 }), ['rainbow']);
  assert.deepStrictEqual(kind({ 24: 5, 25: 5, 26: 5, 34: 5, 42: 5 }), ['bomb']);
});

test('gummy: special gummies clear a row, a column, a 3x3 area or a whole colour', () => {
  const first = (o, special, a, b) => { const g = board(4, withCells(o)); Object.keys(special).forEach(k => { g.grid[k].s = special[k]; }); return G.swap(g, a, b).steps[0].gone.map(x => x.i).sort((p, q) => p - q); };
  // 5s at 24, 25 and 34: swapping 34 with 26 completes the line 24-26
  assert.deepStrictEqual(first({ 24: 5, 25: 5, 34: 5 }, { 24: 'row' }, 34, 26), [24, 25, 26, 27, 28, 29, 30, 31]);
  assert.deepStrictEqual(first({ 24: 5, 25: 5, 34: 5 }, { 24: 'col' }, 34, 26), [0, 8, 16, 24, 25, 26, 32, 40, 48, 56]);
  assert.deepStrictEqual(first({ 24: 5, 25: 5, 34: 5 }, { 25: 'bomb' }, 34, 26), [16, 17, 18, 24, 25, 26, 32, 33, 34]);
  const g = board(4, withCells({ 27: 'R' })), n = g.grid.filter(x => x.c === g.grid[28].c).length;
  assert.strictEqual(G.swap(g, 27, 28).steps[0].gone.length, n + 1);
  const all = board(4, withCells({ 27: 'R', 28: 'R' }));
  assert.strictEqual(G.swap(all, 27, 28).steps[0].gone.length, 64);
});

test('gummy: long random play keeps the board full, unique and playable', () => {
  for (let s = 0; s < 40; s++) {
    const g = G.createGame({ level: 1 + s % 30, seed: s }), rng = G.mulberry(s + 1);
    while (!g.over) {
      const ms = G.moves(g), m = ms[Math.floor(rng() * ms.length)], left = g.movesLeft, score = g.score, r = G.swap(g, m[0], m[1]);
      assert.ok(r.ok && r.steps.length); assert.strictEqual(g.movesLeft, left - 1); assert.ok(g.score > score);
      assert.ok(g.grid.every(x => x && x.c >= -1 && x.c < g.colors)); assert.strictEqual(new Set(g.grid.map(x => x.id)).size, 64);
      if (!g.over) { assert.strictEqual(G.runs(g.grid).length, 0); assert.ok(G.findMove(g)); }
    }
    assert.strictEqual(g.won, g.goals.every(o => o.have >= o.need));
    if (g.jelly) assert.strictEqual(g.goals[0].need - g.goals[0].have, g.jelly.reduce((p, v) => p + v, 0));
  }
});

test('gummy: every level can be won inside its move limit', () => {
  // simple player: takes the biggest visible line, likes specials, never looks at what falls next
  const pick = (g, rng) => {
    let best = null, bs = -1;
    for (const [a, b] of G.moves(g)) {
      const A = g.grid[a], B = g.grid[b]; let s = rng();
      if (A.s === 'rainbow' || B.s === 'rainbow') s += 6; else if (A.s && B.s) s += 8;
      else { g.grid[a] = B; g.grid[b] = A; const m = G.matches(g, [b, a]); s += m.seed.length + m.made.length * 3; for (const i of m.seed) { if (g.jelly && g.jelly[i]) s += 2; if (g.goals.some(o => o.type === 'collect' && o.color === g.grid[i].c && o.have < o.need)) s += 1.5; } g.grid[a] = A; g.grid[b] = B; }
      if (s > bs) { bs = s; best = [a, b]; }
    }
    return best;
  };
  for (let l = 1; l <= G.MAX_LEVEL; l++) {
    let won = 0;
    for (let k = 0; k < 20; k++) { const g = G.createGame({ level: l, seed: 5000 + l * 50 + k }), rng = G.mulberry(k); while (!g.over) { const m = pick(g, rng); G.swap(g, m[0], m[1]); } if (g.won) { won++; assert.ok(g.stars >= 1 && g.stars <= 3); } }
    assert.ok(won >= 7, `level ${l}: won ${won} of 20`);
  }
});
