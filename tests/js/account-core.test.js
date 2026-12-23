'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const A = require(path.resolve(__dirname, '..', '..', 'site_src', 'account-core.js'));
const store = o => { const m = new Map(Object.entries(o || {}).map(([k, v]) => [k, JSON.stringify(v)])); return { m, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), json: k => JSON.parse(m.get(k)) }; };
const phone = { gl_snake_best_classic: 120, gl_brick_best: 900, gl_gummy_progress: { unlocked: 4, stars: { 1: 3, 2: 1, 3: 2 } }, gl_chroma_shift_v1: { unlocked: 3, levels: { 1: { stars: 3, score: 500 }, 2: { stars: 1, score: 200 } } }, gl_plays_v1: { chess: { n: 4, last: 10 } } };
const laptop = { gl_snake_best_classic: 90, gl_tower_best: 33, gl_gummy_progress: { unlocked: 3, stars: { 1: 1, 2: 3 } }, gl_chroma_shift_v1: { unlocked: 2, levels: { 1: { stars: 2, score: 650 } } }, gl_plays_v1: { chess: { n: 2, last: 99 }, 'gummy-grid': { n: 1, last: 5 } } };

test('account: merging two devices keeps the best of both', () => {
  const m = A.merge(phone, laptop);
  assert.strictEqual(m.gl_snake_best_classic, 120); assert.strictEqual(m.gl_brick_best, 900); assert.strictEqual(m.gl_tower_best, 33);
  assert.deepStrictEqual(m.gl_gummy_progress, { unlocked: 4, stars: { 1: 3, 2: 3, 3: 2 } });
  assert.deepStrictEqual(m.gl_chroma_shift_v1.levels[1], { stars: 3, score: 650 });
  assert.deepStrictEqual(m.gl_plays_v1, { chess: { n: 4, last: 99 }, 'gummy-grid': { n: 1, last: 5 } });
});
test('account: merge order does not matter and repeating it changes nothing', () => {
  const m = A.merge(phone, laptop);
  assert.ok(A.same(m, A.merge(laptop, phone))); assert.ok(A.same(m, A.merge(m, phone))); assert.ok(A.same(m, A.merge(m, m)));
  assert.ok(!A.same(m, phone));
});
test('account: damaged or hostile data is dropped, never copied', () => {
  const bad = JSON.parse('{"gl_brick_best":"<b>9</b>","gl_tower_best":-5,"gl_fruit_best":1e99,"evil":5,"gl_consent_v1":{"a":1},"gl_snake_best_fast":{"x":1},"gl_gummy_progress":{"unlocked":"x","stars":{"1":3,"__proto__":{"y":1},"2":[1]}},"gl_parking_stars":7}');
  assert.deepStrictEqual(A.clean(bad), { gl_gummy_progress: { stars: { 1: 3 } } });
  for (const x of [null, undefined, 5, 'x', []]) assert.deepStrictEqual(A.clean(x), {});
  assert.strictEqual({}.y, undefined);
});
test('account: device round trip, Wayblocker settings stay out of the profile', () => {
  const s = store(Object.assign({}, phone, { gl_pathforge_v1: { settings: { size: 9 }, profile: { name: 'Asha' }, record: { hard: 2 } }, gl_sound_muted: true }));
  const d = A.read(s); assert.deepStrictEqual(d.gl_pathforge_v1, { record: { hard: 2 } }); assert.strictEqual(d.gl_sound_muted, undefined);
  const t = store({ gl_pathforge_v1: { settings: { size: 7 } } }); A.write(t, d);
  assert.deepStrictEqual(t.json('gl_pathforge_v1'), { settings: { size: 7 }, record: { hard: 2 } }); assert.ok(A.same(A.read(t), d));
  s.m.set('gl_brick_best', '{broken'); assert.strictEqual(A.read(s).gl_brick_best, undefined);
});
test('account: signing out removes progress from the device but keeps settings', () => {
  const s = store(Object.assign({}, phone, { gl_pathforge_v1: { settings: { size: 9 }, record: { hard: 2 } }, gl_sound_muted: true, gl_fusion_save: { grid: [] } }));
  A.clear(s); assert.deepStrictEqual(A.read(s), {}); assert.strictEqual(s.json('gl_sound_muted'), true); assert.deepStrictEqual(s.json('gl_pathforge_v1'), { settings: { size: 9 } }); assert.strictEqual(s.getItem('gl_fusion_save'), null);
});
test('account: level and XP follow the written rules and never go down after a merge', () => {
  assert.deepStrictEqual([A.summary({}).xp, A.summary({}).level], [0, 1]);
  const p = A.summary(phone); // 4 plays, 6 + 4 stars, 2 best scores
  assert.strictEqual(p.xp, 40 + 200 + 60); assert.strictEqual(p.level, 3); assert.ok(p.from <= p.xp && p.xp < p.next);
  assert.ok(A.summary(A.merge(phone, laptop)).xp >= p.xp);
});
test('account: names are short and carry no markup', () => {
  assert.strictEqual(A.cleanName('  <b>Asha</b>   Rao '), 'bAsha/b Rao'); assert.strictEqual(A.cleanName('x'.repeat(50)).length, 24); assert.strictEqual(A.cleanName(null), '');
});
test('account: every saved best score and progress key of the games is covered', () => {
  const fs = require('fs'), dir = path.resolve(__dirname, '..', '..', 'games'); let src = '';
  for (const g of fs.readdirSync(dir)) { const f = path.join(dir, g, 'game.js'); if (fs.existsSync(f)) src += fs.readFileSync(f, 'utf8'); }
  for (const m of src.matchAll(/K\.best\('([a-z_]+)'( \+)?/g)) assert.ok(m[2] ? A.KEYS.some(k => k.startsWith(m[1])) : A.KEYS.includes(m[1]), m[1]);
});
