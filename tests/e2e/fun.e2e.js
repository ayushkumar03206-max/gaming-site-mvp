// Party effects shared by the games (GLKit.fx, GLKit.celebrate): the end screen waits for the party, a tap skips it,
// starting again cancels it, and "reduce motion" shows no flying pieces.
// Run: BASE_URL=http://localhost:8765/ node --test tests/e2e/fun.e2e.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
let browser;
test.before(async () => { browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: require('./no-ads').ARGS }); });
test.after(async () => { if (browser) await browser.close(); });

async function open(slug, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 900, height: 620 } }, opts)), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + 'play/' + slug + '/'); await page.waitForFunction(() => !!window.GLKit && !!document.querySelector('#title:not([hidden])'));
  return { ctx, page, errors };
}
async function winMemory(page) {
  await page.click('#playBtn');
  const seen = {}; (await page.evaluate(() => GLDebug.pairsOf())).forEach((p, i) => { (seen[p] = seen[p] || []).push(i); });
  for (const k of Object.keys(seen)) { await page.click(`[data-i="${seen[k][0]}"]`); await page.click(`[data-i="${seen[k][1]}"]`); }
  await page.waitForSelector('.gl-win.txt:not([hidden])');
}

test('a win: banner and fireworks first, then the end screen by itself', async () => {
  const { ctx, page, errors } = await open('memory-match');
  await winMemory(page);
  assert.ok(await page.$eval('#over', e => e.hidden), 'end screen waits for the party');
  assert.ok(await page.evaluate(() => GLKit.fx.count()) > 20, 'confetti and fireworks fly');
  await page.waitForSelector('#over:not([hidden])', { timeout: 6000 });
  assert.ok(await page.$eval('.gl-win', e => e.hidden), 'banner is gone');
  await page.waitForFunction(() => GLKit.fx.count() === 0, null, { timeout: 12000 });
  assert.ok(await page.$eval('[data-fx]', e => e.hidden), 'nothing keeps drawing afterwards');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('a tap skips the party; a restart during the party never shows the old result', async () => {
  const { ctx, page, errors } = await open('memory-match');
  await winMemory(page); await page.waitForTimeout(650); await page.mouse.click(4, 300);
  assert.ok(!(await page.$eval('#over', e => e.hidden)), 'shown at once after a tap');
  await page.click('#againBtn').catch(() => page.click('#over .big'));
  await page.evaluate(() => { GLKit.celebrate({}); window.postMessage({ type: 'gl:restart' }, '*'); });
  await page.waitForTimeout(2600);
  assert.ok(await page.$eval('#over', e => e.hidden), 'new game keeps running');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('reduce motion: the banner shows, nothing flies', async () => {
  const { ctx, page } = await open('memory-match', { reducedMotion: 'reduce' });
  await winMemory(page);
  assert.strictEqual(await page.evaluate(() => GLKit.fx.count()), 0);
  await page.waitForSelector('#over:not([hidden])', { timeout: 4000 });
  await ctx.close();
});
