// Guests start from zero on every visit: progress survives a page refresh, is gone in a new tab, and settings stay.
// Run: BASE_URL=http://127.0.0.1:8773/ node --test tests/e2e/visit.e2e.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');
const { ARGS } = require('./no-ads');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8773/';
const { games } = require('../../data/games.json');
let browser;
test.before(async () => { browser = await chromium.launch({ channel: 'chrome', args: ARGS }); });
test.after(async () => { await browser.close(); });
const PROGRESS = { gl_snake_best_classic: 88, gl_neon_dodge_best: 500, gl_parking_stars: { 1: 3, 2: 2 }, gl_gummy_progress: { unlocked: 6, stars: { 1: 3 } },
  gl_chroma_shift_v1: { unlocked: 5, levels: { 1: { stars: 3, score: 900, moves: 2 } } }, gl_fusion_save: { grid: [[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], score: 4, moves: 2, won: false, keepPlaying: false, undosLeft: 3 }, gl_rush_best_easy: 70, gl_memory_best_hard: 9 };
async function start(page, slug) {
  await page.goto(BASE + 'games/' + slug + '/'); await page.click('[data-play]');
  const f = await (await page.waitForSelector('[data-player] iframe')).contentFrame(); await f.waitForFunction(() => !!window.GLKit && document.readyState === 'complete');
  return f;
}
const load = (f, k) => f.evaluate(x => GLKit.load(x, null), k);

test('a guest keeps progress over a refresh and starts from zero in the next visit; settings stay', async () => {
  const ctx = await browser.newContext(); let page = await ctx.newPage();
  let f = await start(page, 'chroma-shift');
  await f.evaluate(p => { Object.keys(p).forEach(k => GLKit.save(k, p[k])); GLKit.save('gl_snake_speed', 'fast'); GLKit.save('gl_sound_muted', true); }, PROGRESS);
  await page.reload(); f = await start(page, 'chroma-shift');
  assert.match(await f.textContent('#continueBtn'), /level 5/); assert.strictEqual(await load(f, 'gl_snake_best_classic'), 88);
  await page.goto(BASE); assert.match(await page.textContent('body'), /Mood Tiles/);
  const left = await page.evaluate(() => Object.keys(localStorage)); assert.deepStrictEqual(left.filter(k => /best|stars|progress|save|chroma|pathforge|plays/.test(k)), []);
  await page.close(); page = await ctx.newPage();                                    // the player closed the game and came back
  f = await start(page, 'chroma-shift');
  assert.strictEqual(await f.$$eval('.lv:not([disabled])', b => b.length), 1, 'only level 1 is open');
  for (const k of Object.keys(PROGRESS)) assert.strictEqual(await load(f, k), null, k);
  assert.strictEqual(await load(f, 'gl_snake_speed'), 'fast'); assert.strictEqual(await load(f, 'gl_sound_muted'), true);
  await ctx.close();
});

test('progress an older version kept on the device is not shown to a guest and is removed', async () => {
  const ctx = await browser.newContext(), page = await ctx.newPage();
  await page.goto(BASE + 'ads.txt');
  await page.evaluate(p => { Object.keys(p).forEach(k => localStorage.setItem(k, JSON.stringify(p[k]))); localStorage.setItem('gl_plays_v1', '{"chess":{"n":4,"last":9}}'); localStorage.setItem('gl_rush_volume', '0.5'); localStorage.setItem('gl_consent_v1', '{"v":1}'); }, PROGRESS);
  const f = await start(page, 'snake-arena');
  assert.strictEqual(await load(f, 'gl_snake_best_classic'), null);
  const left = await page.evaluate(() => Object.keys(localStorage).sort()); assert.ok(left.includes('gl_rush_volume') && left.includes('gl_consent_v1'));
  for (const k of Object.keys(PROGRESS).concat('gl_plays_v1')) assert.ok(!left.includes(k), k);
  await ctx.close();
});

test('Wayblocker: the record is gone in the next visit, the chosen opponent and board size stay', async () => {
  const ctx = await browser.newContext(); let page = await ctx.newPage();
  const chosen = f => f.evaluate(() => ['opp', 'size'].map(k => document.querySelector('[data-' + k + '][aria-checked="true"]').dataset[k]));
  let f = await start(page, 'wayblocker');
  await f.evaluate(() => { document.querySelector('[data-opp="hard"]').click(); document.querySelector('[data-size="9"]').click(); GLKit.save('gl_pathforge_v1', { record: { hard: { w: 2, l: 1 } } }); });
  await page.reload(); f = await start(page, 'wayblocker');
  assert.deepStrictEqual(await chosen(f), ['hard', '9']); assert.match(await f.textContent('#record'), /Hard 2W\/1L/);
  await page.close(); page = await ctx.newPage(); f = await start(page, 'wayblocker');
  assert.deepStrictEqual(await chosen(f), ['hard', '9']); assert.strictEqual(await f.textContent('#record'), '');
  await ctx.close();
});

test('Wayblocker settings and player name saved by an older version are kept, its record is not', async () => {
  const ctx = await browser.newContext(), page = await ctx.newPage();
  await page.goto(BASE + 'ads.txt');
  await page.evaluate(() => localStorage.setItem('gl_pathforge_v1', JSON.stringify({ settings: { opp: 'easy', size: 9 }, profile: { name: 'Asha' }, record: { easy: { w: 5, l: 0 } } })));
  const f = await start(page, 'wayblocker');
  assert.deepStrictEqual(await f.evaluate(() => ['opp', 'size'].map(k => document.querySelector('[data-' + k + '][aria-checked="true"]').dataset[k])), ['easy', '9']);
  assert.strictEqual(await f.textContent('#record'), ''); assert.strictEqual(await f.evaluate(() => GLKit.profile.get()), 'Asha');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('gl_pathforge_v1')), null);
  await ctx.close();
});

test('all games open for a new guest without errors', async () => {
  const ctx = await browser.newContext(), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  for (const g of games) { const f = await start(page, g.slug); assert.ok(await f.evaluate(() => Object.keys(sessionStorage).every(k => k === 'gl_plays_v1' || !/_best/.test(k))), g.slug); }
  assert.deepStrictEqual(errors, []); await ctx.close();
});
