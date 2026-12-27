// "Post on social media" + ⬇ download on the end screen (GLKit.share), in the real site page + game iframe.
// Covers both kinds of video: a real canvas recording (Car Parking, Rush Arena) and a move-by-move video built
// from the game's positions (Tic Tac Toe, Chess, Memory Match). The phone share sheet is stubbed: a test browser
// has no Instagram app. Run: BASE_URL=http://localhost:8765/ node --test tests/e2e/share.e2e.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE_URL || 'http://localhost:8765/';
let browser;
test.before(async () => { browser = await chromium.launch({ channel: 'chrome', args: require('./no-ads').ARGS }); });
test.after(() => require('./no-ads').close(browser));

async function openGame(slug) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  await ctx.route(/googlesyndication|doubleclick|adtrafficquality|fundingchoices|google-analytics|googletagmanager|withgoogle/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + 'games/' + slug + '/index.html');
  await page.click('[data-play]');
  const f = await (await page.waitForSelector('[data-player] iframe')).contentFrame();
  await f.waitForFunction(() => !!window.GLKit && !!window.GLKit.share);
  return { ctx, page, f };
}
const PLAY = {
  'tic-tac-toe': async f => { await f.click('[data-opp="local"]'); await f.click('#playBtn'); for (const i of [0, 3, 1, 4, 2]) { await f.click(`#board > :nth-child(${i + 1})`).catch(() => {}); await f.waitForTimeout(600); } },
  chess: async f => { await f.click('[data-opp="local"]'); await f.click('#playBtn');
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) { await f.click(`[data-sq="${a}"]`); await f.click(`[data-sq="${b}"]`); await f.waitForTimeout(200); } },
  'memory-match': async f => { await f.click('#playBtn'); const pairs = await f.evaluate(() => GLDebug.pairsOf()), seen = {};
    pairs.forEach((p, i) => { (seen[p] = seen[p] || []).push(i); });
    for (const k of Object.keys(seen)) { await f.click(`[data-i="${seen[k][0]}"]`); await f.click(`[data-i="${seen[k][1]}"]`); await f.waitForTimeout(120); } },
  'car-parking': async f => { await f.click('.lv >> nth=0'); await f.page().keyboard.down('ArrowUp'); await f.waitForTimeout(2000); await f.page().keyboard.up('ArrowUp'); await f.evaluate(() => GLDebug.finish(true)); },
  'rush-arena': async f => { await f.click('#playBtn'); await f.waitForTimeout(2500); await f.evaluate(() => RushDebug.crash()); }
};

for (const slug of Object.keys(PLAY)) {
  test(`${slug}: end screen offers Post on social media + download; the download is a real video`, async () => {
    const { ctx, page, f } = await openGame(slug);
    await f.evaluate(() => GLKit.profile.set(''));
    await PLAY[slug](f);
    const box = await f.waitForSelector('[data-share]:not([hidden])', { timeout: 20000 });
    assert.ok(await box.isVisible(), 'share buttons visible on the end screen');
    assert.match(await f.textContent('[data-share-post]'), /Post on social media/);
    assert.strictEqual(await f.getAttribute('[data-share-dl]', 'aria-label'), 'Download gameplay video');
    // optional profile name, saved once for every game
    await f.click('[data-share-profile]'); await f.fill('[data-share-name] input', 'Asha'); await f.click('[data-share-name] button[type=submit]');
    assert.match(await f.textContent('[data-share-profile]'), /Posting as Asha/);
    // ⬇ downloads the last game's video
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), f.click('[data-share-dl]')]);
    assert.match(dl.suggestedFilename(), /\.(mp4|webm)$/);
    assert.ok(fs.statSync(await dl.path()).size > 5000, 'video has content');
    // Post: the same video goes to the share sheet with a caption that names the player
    await f.evaluate(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = d => { window.__shared = { type: d.files[0].type, size: d.files[0].size, text: d.text }; return Promise.resolve(); }; });
    await f.click('[data-share-post]');
    await f.waitForFunction(() => !!window.__shared);
    const sh = await f.evaluate(() => window.__shared);
    assert.match(sh.type, /^video\//); assert.ok(sh.size > 5000); assert.match(sh.text, /by Asha/); assert.match(sh.text, /#GridlightArcade/);
    await ctx.close();
  });
}
