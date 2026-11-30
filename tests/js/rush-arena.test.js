'use strict';
// RUSH ARENA (games/neon-dodge/neon-logic.js): movement, scoring, obstacles, resize and fairness.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const L = require(path.resolve(__dirname, '..', '..', 'games', 'neon-dodge', 'neon-logic.js'));

/** A run with nothing spawning (timers pushed far away), to measure pure movement. */
function quietRun(opts) {
  const s = L.createRun(Object.assign({ w: 160, h: 100, seed: 1 }, opts));
  s.timers = { bar: 1e9, shard: 1e9, laser: 1e9, core: 1e9 };
  return s;
}
function travel(ax, ay, opts) {
  const s = quietRun(opts); s.player.x = 80; s.player.y = 50;
  const x0 = s.player.x, y0 = s.player.y;
  for (let i = 0; i < 30; i++) L.step(s, 1 / 60, { ax, ay });           // half a second, well inside the arena
  return Math.hypot(s.player.x - x0, s.player.y - y0);
}

test('movement: diagonal is exactly as fast as straight (it used to be ~1.41x faster)', () => {
  const straight = travel(1, 0), diag = travel(1, -1), up = travel(0, -1);
  assert.ok(Math.abs(diag / straight - 1) < 0.01, `diagonal/straight = ${(diag / straight).toFixed(3)}`);
  assert.ok(Math.abs(up / straight - 1) < 0.01);
});

test('movement: the orb never leaves the arena on any side', () => {
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
    const s = quietRun();
    for (let i = 0; i < 600; i++) L.step(s, 1 / 60, { ax, ay });
    const p = s.player;
    assert.ok(p.x >= p.r - 1e-9 && p.x <= s.w - p.r + 1e-9 && p.y >= p.r - 1e-9 && p.y <= s.h - p.r + 1e-9, JSON.stringify([ax, ay, p.x, p.y]));
  }
});

test('movement: with no input the orb stays still (no drift)', () => {
  const s = quietRun();
  const x0 = s.player.x, y0 = s.player.y;
  for (let i = 0; i < 600; i++) L.step(s, 1 / 60, {});
  assert.strictEqual(s.player.x, x0); assert.strictEqual(s.player.y, y0);
});

test('time: a zero or negative step changes nothing (no score or level going backwards)', () => {
  const s = quietRun();
  L.step(s, -0.02, {}); L.step(s, 0, {});
  assert.strictEqual(s.t, 0); assert.strictEqual(s.level, 1);
});

test('scoring: 10 points per second + 50 per core, each core counted once', () => {
  assert.strictEqual(L.score(12.34, 50), 173);
  assert.strictEqual(L.score(0, 0), 0);
  const s = quietRun();
  s.things.push({ k: 'core', x: s.player.x, y: s.player.y, vy: 0, r: 1.8, a: 0 });
  const ev = L.step(s, 1 / 60, {});
  assert.strictEqual(ev.filter(e => e.type === 'core').length, 1);
  L.step(s, 1 / 60, {});
  assert.strictEqual(s.bonus, 50, 'the same core is not counted twice'); assert.strictEqual(s.cores, 1);
  for (let i = 0; i < 58; i++) L.step(s, 1 / 60, {});
  assert.strictEqual(L.score(s.t, s.bonus), 10 + 50, 'one second + one core');
});

test('obstacles: each type ends the run when it touches the orb; lasers only after the warning', () => {
  for (const [k, thing] of [['bar', { k: 'bar', w: 10, h: 2.6, vy: 0 }], ['shard', { k: 'shard', vx: 0, vy: 0, r: 2.6, a: 0, va: 0 }]]) {
    const s = quietRun();
    Object.assign(thing, { x: s.player.x - (k === 'bar' ? 5 : 0), y: s.player.y - (k === 'bar' ? 1.3 : 0) });
    s.things.push(thing);
    const ev = L.step(s, 1 / 60, {});
    assert.ok(s.over && ev.some(e => e.type === 'crash' && e.by === k), k);
  }
  const s = quietRun();
  s.things.push({ k: 'laser', horiz: true, pos: s.player.y, warn: 0.8, life: 1.25, age: 0, th: 2.2 });
  for (let i = 0; i < 40; i++) L.step(s, 1 / 60, {});                 // 0.67 s: still warning
  assert.strictEqual(s.over, false, 'no damage during the warning');
  for (let i = 0; i < 12; i++) L.step(s, 1 / 60, {});                 // past 0.8 s: the beam is live
  assert.ok(s.over && s.crashedBy === 'laser');
});

test('difficulty: shards from level 2, lasers from level 3, bounded speed, warning never below 0.75 s', () => {
  const a = L.difficulty(0), b = L.difficulty(15), c = L.difficulty(30), z = L.difficulty(1e5);
  assert.ok(!a.shards && !a.lasers); assert.ok(b.shards && !b.lasers); assert.ok(c.shards && c.lasers);
  assert.strictEqual(L.difficulty(14.99).level, 1); assert.strictEqual(L.difficulty(15).level, 2);
  assert.ok(z.barSpeed <= L.BAR_SPEED_MAX && z.laserWarn >= 0.75 && z.barEvery >= 0.2 && z.shardEvery >= 0.9);
});

test('resize: objects keep their relative place and collisions stay correct', () => {
  const s = L.createRun({ w: 160, h: 100, seed: 3 });
  for (let i = 0; i < 400 && !s.over; i++) L.step(s, 1 / 60, { tx: 80, ty: 90 });
  const before = s.things.map(o => o.k === 'laser' ? o.pos / (o.horiz ? s.h : s.w) : [o.x / s.w, o.y / s.h]);
  const px = s.player.x / s.w, py = s.player.y / s.h;
  L.resize(s, 100, 160); // e.g. a phone turned to portrait
  const after = s.things.map(o => o.k === 'laser' ? o.pos / (o.horiz ? s.h : s.w) : [o.x / s.w, o.y / s.h]);
  assert.deepStrictEqual(after.map(v => JSON.stringify(v, (k, x) => typeof x === 'number' ? +x.toFixed(6) : x)), before.map(v => JSON.stringify(v, (k, x) => typeof x === 'number' ? +x.toFixed(6) : x)));
  assert.ok(Math.abs(s.player.x / s.w - px) < 0.02 && Math.abs(s.player.y / s.h - py) < 0.02);
  // a bar moved onto the orb's new position still hits it
  s.things = [{ k: 'bar', x: s.player.x - 5, y: s.player.y - 1.3, w: 10, h: 2.6, vy: 0 }];
  L.step(s, 1 / 60, {}); assert.ok(s.over);
});

test('fairness: bottom corners are no longer safer than the middle (they were ~2x safer)', () => {
  function avgSurvival(legacy, x, y) {
    let sum = 0;
    for (let i = 0; i < 24; i++) {
      const s = L.createRun({ w: 160, h: 100, seed: 500 + i, legacy });
      s.player.x = x; s.player.y = y;
      while (!s.over && s.t < 90) L.step(s, 1 / 30, { tx: x, ty: y });
      sum += s.t;
    }
    return sum / 24;
  }
  const oldCorner = avgSurvival(true, 3, 97), oldMid = avgSurvival(true, 80, 50);
  const newCorner = avgSurvival(false, 3, 97), newMid = avgSurvival(false, 80, 50);
  assert.ok(oldCorner > oldMid * 1.5, `legacy corner advantage reproduced: ${oldCorner.toFixed(1)}s vs ${oldMid.toFixed(1)}s`);
  assert.ok(newCorner < newMid * 1.3, `corner ${newCorner.toFixed(1)}s vs middle ${newMid.toFixed(1)}s`);
});
