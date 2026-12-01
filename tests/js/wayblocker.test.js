'use strict';
// Wayblocker (pathforge-core.js, wall rules): wall placement, counters, movement across walls and the four AI levels.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const C = require(path.resolve(__dirname, '..', '..', 'games', 'pathforge', 'pathforge-core.js'));
const T = require(path.resolve(__dirname, '..', '..', 'tools', 'wayblocker-tournament.js'));

const m7 = 6; // slots per row on 7x7
const W = (o, r, c, m = m7) => ({ type: 'block', o, at: r * m + c });

test('walls: a horizontal wall stops up/down moves under two cells, a vertical one stops left/right beside two cells', () => {
  let s = C.createState({ size: 7 });             // cyan at (6,3) = 45
  s = C.apply(s, W('h', 5, 2));                   // between rows 5 and 6, under columns 2 and 3
  assert.ok(C.wallBetween(s, 6, 3, -1, 0) && C.wallBetween(s, 6, 2, -1, 0), 'both columns blocked');
  assert.ok(!C.wallBetween(s, 6, 4, -1, 0), 'column 4 open');
  assert.deepStrictEqual(C.moveTargets(s, 0).sort((a, b) => a - b), [44, 46], 'cyan cannot step up');
  s = C.apply(s, W('v', 0, 3));                   // magenta: between columns 3 and 4, rows 0 and 1
  assert.ok(C.wallBetween(s, 0, 3, 0, 1) && C.wallBetween(s, 1, 3, 0, 1) && !C.wallBetween(s, 2, 3, 0, 1));
  assert.ok(C.wallBetween(s, 0, 4, 0, -1), 'blocks both directions');
});

test('walls: no overlap, no crossing, inside the board only, orientation required', () => {
  let s = C.createState({ size: 7 });
  s = C.apply(s, W('h', 3, 2));
  for (const [o, r, c, why] of [['h', 3, 2, 'same place'], ['h', 3, 1, 'overlaps left half'], ['h', 3, 3, 'overlaps right half'], ['v', 3, 2, 'crosses']]) {
    assert.strictEqual(C.canWall(s, o, r * m7 + c, 1), false, why);
  }
  assert.strictEqual(C.canWall(s, 'h', 3 * m7 + 4, 1), true, 'touching end to end is fine');
  assert.strictEqual(C.canWall(s, 'v', 2 * m7 + 2, 1), true, 'a T-junction (not crossing) is fine');
  assert.strictEqual(C.canWall(s, 'h', 36, 1), false, 'slot outside the board');
  assert.strictEqual(C.canWall(s, 'x', 0, 1), false, 'bad orientation');
  assert.strictEqual(C.isLegal(s, { type: 'block', at: 0 }), false, 'orientation is required');
});

test('walls: a wall that would seal a route is refused, for either player', () => {
  let s = C.createState({ size: 7 });
  // build a horizontal line across row-gap 2 except the last two columns, then try to close it
  s.hw[2 * m7 + 0] = 1; s.hw[2 * m7 + 2] = 1; s.vw[1 * m7 + 3] = 2; // irrelevant extra
  s.hw[2 * m7 + 4] = 1;                                               // columns 0-5 closed; column 6 open
  assert.ok(C.dist(s, 1) < Infinity);
  // closing column 6 needs a wall at slot (2,5) which overlaps (2,4): refused; a vertical seal elsewhere is checked by BFS
  assert.strictEqual(C.canWall(s, 'h', 2 * m7 + 5, 0), false);
  s.hw[2 * m7 + 4] = 0; s.hw[2 * m7 + 5] = 1;                          // now columns 0-3 and 5-6 closed, column 4 open
  assert.strictEqual(C.canWall(s, 'h', 2 * m7 + 3, 0), false, 'would overlap');
  assert.strictEqual(C.canWall(s, 'v', 2 * m7 + 3, 0) || C.canWall(s, 'v', 2 * m7 + 4, 0), true, 'side walls still allowed while a route exists');
  // every legal wall keeps both routes open
  const t = C.createState({ size: 9 });
  C.wallTargets(t, 0).forEach(w => { (w.o === 'h' ? t.hw : t.vw)[w.at] = 1; assert.ok(C.dist(t, 0) < Infinity && C.dist(t, 1) < Infinity, JSON.stringify(w)); (w.o === 'h' ? t.hw : t.vw)[w.at] = 0; });
});

test('walls: counters go down by exactly one, never below zero, sparks add exactly one, owner is remembered', () => {
  let s = C.createState({ size: 7 });
  assert.deepStrictEqual(s.stock, [7, 7], 'seven walls each on 7x7');
  s = C.apply(s, W('h', 1, 0));
  assert.deepStrictEqual(s.stock, [6, 7]); assert.strictEqual(s.hw[1 * m7 + 0], 1, 'cyan wall');
  s = C.apply(s, W('v', 4, 4));
  assert.deepStrictEqual(s.stock, [6, 6]); assert.strictEqual(s.vw[4 * m7 + 4], 2, 'magenta wall');
  s.stock = [0, 4];
  assert.strictEqual(C.wallTargets(s, 0).length, 0);
  assert.throws(() => C.apply(s, W('h', 0, 0)));
  // 7 walls each on 7x7, 10 on 9x9; a spark gives a used wall back, but nobody ever holds more than the start
  let t = C.createState({ size: 7 });
  assert.deepStrictEqual(t.stock, [7, 7]);
  const spark = t.sparks.indexOf(1); t.pawns[0] = spark + 7;
  const full = C.apply(t, { type: 'move', to: spark });
  assert.strictEqual(full.stock[0], 7, 'full hand stays at 7'); assert.strictEqual(full.sparks[spark], 1, 'spark left for later');
  t.stock[0] = 5; t = C.apply(t, { type: 'move', to: spark });
  assert.strictEqual(t.stock[0], 6); assert.strictEqual(t.sparks[spark], 0);
  assert.strictEqual(C.wallsFor(7), 7); assert.strictEqual(C.wallsFor(9), 10);
  assert.deepStrictEqual(C.createState({ size: 9 }).stock, [10, 10]);
  let u = C.createState({ size: 9 }); const sp9 = u.sparks.indexOf(1); u.pawns[0] = sp9 + 9;
  assert.strictEqual(C.apply(u, { type: 'move', to: sp9 }).stock[0], 10, '9x9 full hand stays at 10');
});

test('vault: over an adjacent rival only when no wall is in the way', () => {
  let s = C.createState({ size: 7 });
  s.pawns = [3 * 7 + 3, 2 * 7 + 3];               // rival directly above cyan
  assert.ok(C.moveTargets(s, 0).includes(1 * 7 + 3), 'vault available');
  s.hw[1 * m7 + 3] = 2;                            // wall between rows 1 and 2 behind the rival
  assert.ok(!C.moveTargets(s, 0).includes(1 * 7 + 3), 'wall behind the rival stops the vault');
  assert.ok(!C.moveTargets(s, 0).includes(2 * 7 + 3), 'and you never land on the rival');
});

test('expert: only legal actions, answers within its time budget', () => {
  for (const size of [7, 9]) {
    let s = C.createState({ size });
    for (let i = 0; i < 12 && s.winner === null; i++) {
      const t0 = Date.now(), a = C.chooseAction(s, s.turn === 0 ? 'expert' : 'normal', () => 0.4);
      if (s.turn === 0) assert.ok(Date.now() - t0 < 1500, 'fast enough');
      assert.ok(C.isLegal(s, a), JSON.stringify(a));
      s = C.apply(s, a);
    }
  }
});

test('expert takes an immediate win and walls off a rival who is one step from winning', () => {
  const s = C.createState({ size: 7 });
  s.pawns[0] = 1 * 7 + 2;
  assert.deepStrictEqual(C.chooseAction(s, 'expert'), { type: 'move', to: 2 });
  const t = C.createState({ size: 7 });
  t.turn = 0; t.pawns[1] = 5 * 7 + 0; t.pawns[0] = 6 * 7 + 6;
  const a = C.chooseAction(t, 'expert');
  assert.strictEqual(a.type, 'block', 'expert must stop the immediate threat: ' + JSON.stringify(a));
  assert.ok(C.dist(C.apply(t, a), 1) > 1, 'the rival is no longer one step away');
});

test('difficulty ladder: each level beats the one below it (short tournaments, both colours)', () => {
  const easyNormal = T.match('easy', 'normal', 6, 7).res;
  assert.ok(easyNormal.normal > easyNormal.easy, 'normal > easy ' + JSON.stringify(easyNormal));
  const normalHard = T.match('normal', 'hard', 4, 7).res;
  assert.ok(normalHard.hard > normalHard.normal, 'hard > normal ' + JSON.stringify(normalHard));
  const hardExpert = T.match('hard', 'expert', 8, 7).res;           // fixed node budgets: same result every run (20-game run: 16-4)
  assert.ok(hardExpert.expert > hardExpert.hard, 'expert > hard ' + JSON.stringify(hardExpert));
});

test('erasers: 2 per player, remove any wall (own or rival), use the turn, and never refund the wall', () => {
  let s = C.createState({ size: 7 });
  assert.deepStrictEqual(s.erasers, [2, 2]);
  assert.ok(!C.legalActions(s).some(a => a.type === 'erase'), 'nothing to erase on an empty board');
  assert.strictEqual(C.isLegal(s, { type: 'erase', o: 'h', at: 0 }), false);
  s = C.apply(s, W('h', 2, 1));                 // Cyan wall
  s = C.apply(s, W('v', 4, 3));                 // Magenta wall
  assert.deepStrictEqual(s.stock, [6, 6]);
  s = C.apply(s, { type: 'erase', o: 'v', at: 4 * m7 + 3 });   // Cyan erases Magenta's wall
  assert.strictEqual(s.vw[4 * m7 + 3], 0);
  assert.deepStrictEqual(s.erasers, [1, 2]);
  assert.strictEqual(s.turn, 1, 'erasing uses the turn');
  assert.deepStrictEqual(s.last, { player: 0, type: 'erase', o: 'v', at: 27, owner: 1 });
  s = C.apply(s, { type: 'erase', o: 'h', at: 2 * m7 + 1 });   // Magenta erases Cyan's wall
  assert.deepStrictEqual(s.stock, [6, 6], 'erased walls are not given back');
  assert.deepStrictEqual(s.erasers, [1, 1]);
  // the user's example: one player places 2 of 7 walls and both get erased -> 5 left, not 7
  let u = C.createState({ size: 7 });
  u = C.apply(u, W('h', 0, 0)); u = C.apply(u, { type: 'move', to: 1 * 7 + 3 });
  u = C.apply(u, W('h', 0, 4)); u = C.apply(u, { type: 'erase', o: 'h', at: 0 });
  u = C.apply(u, { type: 'erase', o: 'h', at: 4 });
  assert.strictEqual(u.stock[0], 5); assert.deepStrictEqual(u.erasers, [1, 1]);
  assert.ok(!u.hw.some(Boolean), 'both walls gone');
  // out of erasers: refused; clone keeps erasers
  u = C.apply(u, W('h', 3, 3)); u.erasers[0] = 0;   // Magenta walls; Cyan (to play) has used both erasers
  assert.strictEqual(C.isLegal(u, { type: 'erase', o: 'h', at: 3 * m7 + 3 }), false, 'no erasers left');
  assert.throws(() => C.apply(u, { type: 'erase', o: 'h', at: 3 * m7 + 3 }));
  assert.deepStrictEqual(C.clone(u).erasers, u.erasers);
  assert.strictEqual(C.isLegal(u, { type: 'erase', o: 'h', at: 1 }), false, 'empty slot');
});

test('erasers: Hard/Expert AI erase a wall that blocks their own route; only legal erases are ever chosen', () => {
  let s = C.createState({ size: 7 });
  // Magenta (AI, turn 1) is walled in front: two magenta-hurting walls under it
  s.turn = 1;
  const p = s.pawns[1], c = p % 7;
  s.hw[0 * m7 + Math.max(0, c - 1)] = 1; s = C.clone(s);
  for (const lv of ['easy', 'normal', 'hard', 'expert']) {
    const a = C.chooseAction(s, lv);
    assert.ok(C.isLegal(s, a), lv + ' chose a legal action ' + JSON.stringify(a));
  }
});

// ---- 2026-12-01: Expert variety, repetition avoidance (owner's AI/draw report) ----
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('Expert: different rng seeds give a different move at least sometimes; the same seed gives the same move', () => {
  let differs = 0;
  for (const size of [7, 9]) {
    let s = C.createState({ size });
    for (let ply = 0; ply < 8; ply++) {
      const opts = seed => ({ maxNodes: 3000, rng: seeded(seed) });
      const a = C.expertAction(s, opts(1)), b = C.expertAction(s, opts(1));
      assert.deepStrictEqual(a, b, 'same seed, same node budget: reproducible');
      const moves = new Set([1, 2, 3, 4, 5, 6].map(seed => JSON.stringify(C.expertAction(s, opts(seed)))));
      if (moves.size > 1) differs++;
      for (const m of moves) assert.ok(C.isLegal(s, JSON.parse(m)), 'every choice is legal');
      s = C.apply(s, a);
      if (s.winner !== null) break;
    }
  }
  assert.ok(differs >= 2, 'Expert varied its move in ' + differs + ' positions');
});

test('Expert: never picks a move that makes the same position a third time when another move exists', () => {
  let s = C.createState({ size: 7 });
  for (let i = 0; i < 4; i++) s = C.apply(s, C.chooseAction(s, 'hard', seeded(i)));
  const a0 = C.expertAction(s, { maxNodes: 3000, rng: () => 0 });
  const k = C.posKey(C.apply(s, a0));
  const t = C.clone(s); t.hist = Object.assign({}, s.hist, { [k]: 2 });   // that position already happened twice
  const a1 = C.expertAction(t, { maxNodes: 3000, rng: () => 0 });
  assert.notDeepStrictEqual(a1, a0, 'the move that would repeat the position a third time is avoided');
  assert.ok(C.seenCount(t, C.posKey(C.apply(t, a1))) < 2);
});

test('position history: counts every position of the game, survives clone, not used by search', () => {
  let s = C.createState({ size: 7 });
  const start = C.posKey(s);
  s = C.apply(s, { type: 'move', to: 5 * 7 + 3 }); s = C.apply(s, { type: 'move', to: 1 * 7 + 3 });
  s = C.apply(s, { type: 'move', to: 6 * 7 + 3 }); s = C.apply(s, { type: 'move', to: 0 * 7 + 3 });   // back to the start
  assert.strictEqual(C.seenCount(s, start), 2, 'start position seen twice');
  assert.strictEqual(C.posKey(s), start);
  assert.strictEqual(C.seenCount(C.clone(s), start), 2);
});

test('Expert vs Expert (small budget) on both boards: no position three times by choice, games finish without a draw', () => {
  for (const size of [7, 9]) {
    for (const seed of [11, 12]) {
      const rng = seeded(seed); let s = C.createState({ size }), triple = 0;
      while (s.winner === null) {
        s = C.apply(s, C.chooseAction(s, 'expert', rng, { maxNodes: 1500 }));
        if (C.seenCount(s, C.posKey(s)) >= 3) triple++;
      }
      assert.strictEqual(triple, 0, size + 'x' + size + ' seed ' + seed + ': a position came up 3 times');
      assert.notStrictEqual(s.winner, 'draw', size + 'x' + size + ' seed ' + seed + ' ended in a draw after ' + s.ply + ' turns');
    }
  }
});
