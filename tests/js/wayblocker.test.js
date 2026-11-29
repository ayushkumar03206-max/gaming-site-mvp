'use strict';
// WAYBLOCKER (pathforge-core.js): block counters, owner colours and the four AI levels.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const C = require(path.resolve(__dirname, '..', '..', 'games', 'pathforge', 'pathforge-core.js'));
const T = require(path.resolve(__dirname, '..', '..', 'tools', 'wayblocker-tournament.js'));

test('blocks: count down by exactly one, never below zero, sparks add exactly one, owner is remembered', () => {
  let s = C.createState({ size: 7 });
  assert.deepStrictEqual(s.stock, [5, 5]);
  s = C.apply(s, { type: 'block', at: 2 * 7 + 3 });
  assert.deepStrictEqual(s.stock, [4, 5]); assert.strictEqual(s.blocks[17], 1, 'cyan block');
  s = C.apply(s, { type: 'block', at: 4 * 7 + 3 });
  assert.deepStrictEqual(s.stock, [4, 4]); assert.strictEqual(s.blocks[31], 2, 'magenta block');
  // empty the stock: no further block is legal
  s.stock = [0, 4];
  assert.strictEqual(C.canBlock(s, 0, 0), false); assert.strictEqual(C.blockTargets(s, 0).length, 0);
  assert.throws(() => C.apply(s, { type: 'block', at: 0 }));
  // a spark adds exactly one
  let t = C.createState({ size: 7 });
  const spark = t.sparks.indexOf(1); t.pawns[0] = spark + 7; // stand right below a spark
  const before = t.stock[0]; t = C.apply(t, { type: 'move', to: spark });
  assert.strictEqual(t.stock[0], before + 1); assert.strictEqual(t.sparks[spark], 0);
});

test('blocks: the same counting on 9x9 and route protection still holds for every legal block', () => {
  const s = C.createState({ size: 9 });
  assert.deepStrictEqual(s.stock, [8, 8]);
  C.blockTargets(s, 0).forEach(i => { s.blocks[i] = 1; assert.ok(C.dist(s, 0) < Infinity && C.dist(s, 1) < Infinity, 'no route sealed by ' + i); s.blocks[i] = 0; });
});

test('expert: only legal actions, sees only the public board, answers within its time budget', () => {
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

test('expert takes an immediate win and blocks a rival who is one step from winning', () => {
  const s = C.createState({ size: 7 });
  s.pawns[0] = 1 * 7 + 2; // one step from the top row (magenta stands on column 3 of that row)
  assert.deepStrictEqual(C.chooseAction(s, 'expert'), { type: 'move', to: 2 });
  const t = C.createState({ size: 7 });
  t.turn = 0; t.pawns[1] = 5 * 7 + 0; t.pawns[0] = 6 * 7 + 6; // magenta one step from the bottom row, far from cyan
  const a = C.chooseAction(t, 'expert');
  assert.strictEqual(a.type, 'block', 'expert must stop the immediate threat: ' + JSON.stringify(a));
  const after = C.apply(t, a);
  assert.ok(C.dist(after, 1) > 1, 'the rival is no longer one step away');
});

test('difficulty ladder: each level beats the one below it (short tournaments, both colours)', () => {
  const easyNormal = T.match('easy', 'normal', 6, 7).res;
  assert.ok(easyNormal.normal > easyNormal.easy, 'normal > easy ' + JSON.stringify(easyNormal));
  const normalHard = T.match('normal', 'hard', 4, 7).res;
  assert.ok(normalHard.hard > normalHard.normal, 'hard > normal ' + JSON.stringify(normalHard));
  const hardExpert = T.match('hard', 'expert', 4, 7).res;
  assert.ok(hardExpert.expert > hardExpert.hard, 'expert > hard ' + JSON.stringify(hardExpert));
});
