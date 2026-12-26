// Rush Arena (slug "neon-dodge") in the real site page + iframe:
//   BASE_URL=http://localhost:8765/ node --test tests/e2e/rush-arena.e2e.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');

const BASE = (process.env.BASE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
const CHANNEL = process.env.PW_CHANNEL || 'chrome';
const AD_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(googlesyndication\.com|doubleclick\.net|adtrafficquality\.google|google\.com\/recaptcha|googleadservices\.com|gstatic\.com|withgoogle\.com)\//;
const AD_CONSOLE = /Framing 'https:\/\/www\.google\.com\/'|googlesyndication|adsbygoogle/; // messages from Google's ad frames, not from the site
const SIZES = [[1920, 1080], [1366, 768], [1280, 720], [1142, 686], [1024, 768], [768, 1024], [390, 844], [360, 800]];

let browser;
test.before(async () => { browser = await chromium.launch({ channel: CHANNEL, args: require('./no-ads').ARGS }); });
test.after(async () => { if (browser) await browser.close(); });

async function open(opts = {}) {
  const [w, h] = opts.size || [1366, 768], touch = w < 700;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  if (opts.best != null) await ctx.addInitScript(b => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('gl_neon_dodge_best', String(b)); sessionStorage.setItem('seeded', '1'); } } catch (e) { /* ignore */ } }, opts.best);
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !require('./no-ads').isAd(m.location().url) && !AD_CONSOLE.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('requestfailed', r => { if (!AD_HOSTS.test(r.url())) problems.push('requestfailed: ' + r.url()); });
  await page.goto(BASE + 'games/rush-arena/index.html');
  await page.click('[data-play]');
  const f = await (await page.waitForSelector('[data-player] iframe')).contentFrame();
  // asked from the page: a wait started inside the frame can get lost while the frame is still loading
  await page.waitForFunction(() => { const i = document.querySelector('[data-player] iframe'); return !!(i && i.contentWindow.RushDebug); });
  return { ctx, page, f, problems };
}
const st = f => f.evaluate(() => RushDebug.state());
async function play(page, f) { await f.click('#playBtn'); await f.waitForFunction(() => RushDebug.state().mode === 'play'); await page.waitForTimeout(150); }
/** Geometry of the game box and its Pause button in page coordinates, plus what the page shows at the Pause button. */
const layout = page => page.evaluate(() => {
  const fr = document.querySelector('[data-player] iframe').getBoundingClientRect(), hdr = document.querySelector('.site-header').getBoundingClientRect();
  const doc = document.querySelector('[data-player] iframe').contentDocument, pb = doc.getElementById('pauseBtn').getBoundingClientRect(), sc = doc.getElementById('hScore').getBoundingClientRect();
  const at = document.elementFromPoint(fr.left + pb.left + pb.width / 2, fr.top + pb.top + pb.height / 2);
  return { frameTop: fr.top, frameBottom: fr.bottom, frameLeft: fr.left, frameRight: fr.right, headerBottom: document.querySelector('.is-pseudo-fs') ? 0 : hdr.bottom, /* phones: the game view covers the page */ vw: innerWidth, vh: innerHeight,
    pauseVisible: pb.width > 0, scoreTop: fr.top + sc.top, atPause: at && at.tagName, overflowX: document.documentElement.scrollWidth - innerWidth };
});

test('branding: Rush Arena on the site page, page title and in the game; no visible "Neon Dodge"', async () => {
  const { ctx, page, f, problems } = await open();
  assert.match(await page.textContent('h1'), /Rush Arena/);
  assert.strictEqual(await f.title(), 'Rush Arena');
  assert.match(await f.textContent('.logo'), /Rush\s*Arena/);
  assert.doesNotMatch(await page.textContent('main'), /Neon Dodge/i, 'the old name is gone from the page');
  assert.doesNotMatch(await f.textContent('body'), /Neon Dodge|NEON/i);
  assert.match(await page.title(), /Rush Arena/);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

for (const size of SIZES) {
  test(`BUG-01 / layout ${size[0]}x${size[1]}: after Play the whole game is visible under the header, Pause clickable`, async () => {
    const { ctx, page, f, problems } = await open({ size });
    await page.waitForTimeout(700); // the page settles (no scroll jump)
    await play(page, f);
    const g = await layout(page);
    assert.ok(g.frameTop >= g.headerBottom - 1, `game top ${g.frameTop} under header ${g.headerBottom}`);
    assert.ok(g.frameBottom <= g.vh + 1, `game bottom ${g.frameBottom} inside viewport ${g.vh}`);
    assert.ok(g.frameLeft >= 0 && g.frameRight <= g.vw + 1 && g.overflowX <= 0, 'no horizontal overflow');
    assert.ok(g.scoreTop >= g.headerBottom, 'score visible');
    assert.strictEqual(g.atPause, 'IFRAME', 'the Pause button is not covered by the site header');
    // the Pause button really works by pointer
    await f.click('#pauseBtn');
    assert.strictEqual((await st(f)).mode, 'paused');
    await f.click('#resumeBtn');
    assert.strictEqual((await st(f)).mode, 'play');
    // website navigation still works and is not covered by the game
    if (await page.isVisible('[data-exit-fs]')) await page.click('[data-exit-fs]');
    await page.waitForTimeout(200); await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const navOk = await page.evaluate(() => { const a = document.querySelector('.site-header a'); const r = a.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return a.contains(top) || top === a; });
    assert.ok(navOk, 'site navigation stays on top and clickable');
    assert.deepStrictEqual(problems, []);
    await ctx.close();
  });
}

test('keyboard: WASD and arrows move at the same speed in every direction, release stops, no page scroll, latency measured', async () => {
  const { ctx, page, f, problems } = await open({ size: [1366, 768] });
  await play(page, f);
  const y0 = await page.evaluate(() => scrollY);
  async function hold(keys, ms) {
    const a = await st(f);
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(ms);
    for (const k of keys) await page.keyboard.up(k);
    const b = await st(f);
    return Math.hypot(b.x - a.x, b.y - a.y);
  }
  const straight = await hold(['KeyD'], 300), diag = await hold(['ArrowUp', 'ArrowLeft'], 300);
  assert.ok(straight > 5, 'moved with D: ' + straight);
  assert.ok(diag / straight < 1.2, `diagonal ${diag.toFixed(1)} vs straight ${straight.toFixed(1)} (was ~1.41x)`);
  await page.waitForTimeout(250);
  const a = await st(f); await page.waitForTimeout(300); const b = await st(f);
  assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 0.5, 'no drift after releasing the keys');
  assert.strictEqual(await page.evaluate(() => scrollY), y0, 'arrow keys did not scroll the page');
  const perf = await f.evaluate(() => RushDebug.perf());
  assert.ok(perf.inputLatencyMs.length >= 2, 'latency samples recorded');
  assert.ok(Math.max(...perf.inputLatencyMs) < 100, 'key to visible movement under 100 ms: ' + perf.inputLatencyMs.map(x => x.toFixed(0)).join(','));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('pause / resume / restart / menu: P and Esc toggle, buttons work, keys keep working after resume and restart', async () => {
  const { ctx, page, f, problems } = await open();
  await play(page, f);
  await page.keyboard.press('KeyP'); assert.strictEqual((await st(f)).mode, 'paused');
  const t1 = (await st(f)).t; await page.waitForTimeout(400);
  assert.strictEqual((await st(f)).t, t1, 'time stops while paused');
  await page.keyboard.press('Escape'); assert.strictEqual((await st(f)).mode, 'play');
  await page.keyboard.press('Escape'); assert.strictEqual((await st(f)).mode, 'paused');
  await f.click('#restartBtn');
  let s = await st(f); assert.strictEqual(s.mode, 'play'); assert.ok(s.t < 0.5, 'fresh run');
  const x0 = s.x; await page.keyboard.down('KeyA'); await page.waitForTimeout(250); await page.keyboard.up('KeyA');
  assert.ok((await st(f)).x < x0 - 3, 'keys work after restart');
  await page.keyboard.press('KeyP'); await f.click('#menuBtn');
  assert.ok(await f.isVisible('#title')); assert.strictEqual((await st(f)).mode, 'title');
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('score + best: existing best 798 is kept; game over shows score, best, time, level; Enter and R play again', async () => {
  const { ctx, page, f, problems } = await open({ best: 798 });
  assert.match(await f.textContent('#bestTitle'), /798/);
  await play(page, f);
  await page.waitForTimeout(1300);
  await f.evaluate(() => RushDebug.crash());
  await f.waitForSelector('#over:not([hidden])');
  const s = await st(f);
  assert.strictEqual(+await f.textContent('#finalScore'), s.score);
  assert.ok(s.score >= 10 && s.score < 798, 'short run');
  assert.strictEqual(await f.textContent('#oBest'), '798');
  assert.match(await f.textContent('#oTime'), /^0:0[1-3]$/);
  assert.strictEqual(await f.textContent('#oLevel'), '1');
  assert.strictEqual(await f.evaluate(() => sessionStorage.getItem('gl_neon_dodge_best')), '798', 'best score not overwritten');
  await page.keyboard.press('Enter');
  assert.strictEqual((await st(f)).mode, 'play', 'Enter plays again');
  await f.evaluate(() => RushDebug.crash()); await f.waitForSelector('#over:not([hidden])');
  await page.keyboard.press('KeyR');
  assert.strictEqual((await st(f)).mode, 'play', 'R plays again');
  // after a page refresh the best is still there
  await page.reload(); await page.click('[data-play]');
  const f2 = await (await page.waitForSelector('[data-player] iframe')).contentFrame(); await f2.waitForFunction(() => !!window.RushDebug);
  assert.match(await f2.textContent('#bestTitle'), /798/);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('score + best: a higher score replaces the best and says so', async () => {
  const { ctx, page, f, problems } = await open({ best: 5 });
  await play(page, f); await page.waitForTimeout(1200);
  await f.evaluate(() => RushDebug.crash()); await f.waitForSelector('#over:not([hidden])');
  const s = await st(f);
  assert.match(await f.textContent('#overTitle'), /New best/);
  assert.strictEqual(await f.evaluate(() => sessionStorage.getItem('gl_neon_dodge_best')), String(s.score));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('bonus: an energy core gives +50 once; restarting right after leaves no "+50" or old score behind', async () => {
  const { ctx, page, f, problems } = await open();
  await play(page, f);
  await f.evaluate(() => { const r = RushDebug.run(); r.things.push({ k: 'core', x: r.player.x, y: r.player.y, vy: 0, r: 1.8, a: 0 }); });
  await f.waitForFunction(() => RushDebug.state().bonus === 50);
  await page.waitForTimeout(100);
  let s = await st(f);
  assert.strictEqual(s.cores, 1); assert.strictEqual(s.bonus, 50); assert.ok(s.floats >= 1, '+50 shown');
  await page.keyboard.press('KeyP'); await f.click('#restartBtn');
  s = await st(f);
  assert.strictEqual(s.floats, 0, 'no +50 carried into the new run');
  assert.strictEqual(s.bonus, 0); assert.ok(s.score < 5);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('resize: objects keep their place relative to the arena; the orb stays inside', async () => {
  const { ctx, page, f, problems } = await open({ size: [1366, 768] });
  await play(page, f); await page.waitForTimeout(2500);
  const rel = () => f.evaluate(() => { const r = RushDebug.run(); return { p: [r.player.x / r.w, r.player.y / r.h], t: r.things.map(o => o.k === 'laser' ? o.pos / (o.horiz ? r.h : r.w) : [o.x / r.w, o.y / r.h]), w: r.w, h: r.h }; });
  await page.keyboard.press('KeyP');
  const a = await rel();
  await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(400);
  const b = await rel();
  assert.notStrictEqual(a.w.toFixed(2), b.w.toFixed(2), 'arena size changed');
  assert.ok(Math.abs(a.p[0] - b.p[0]) < 0.03 && Math.abs(a.p[1] - b.p[1]) < 0.03, 'orb at the same relative spot');
  a.t.forEach((v, i) => { const w = b.t[i]; if (Array.isArray(v)) assert.ok(Math.abs(v[0] - w[0]) < 1e-6 && Math.abs(v[1] - w[1]) < 1e-6); else assert.ok(Math.abs(v - w) < 1e-6); });
  const s = await st(f);
  assert.ok(s.x >= 0 && s.x <= s.w && s.y >= 0 && s.y <= s.h);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('mouse: click-and-drag steers; plain mouse movement does not move the orb', async () => {
  const { ctx, page, f, problems } = await open({ size: [1366, 768] });
  await play(page, f);
  const box = await (await page.$('[data-player] iframe')).boundingBox();
  const a = await st(f);
  await page.mouse.move(box.x + 200, box.y + 200); await page.mouse.move(box.x + 400, box.y + 300); await page.waitForTimeout(200);
  const b = await st(f);
  assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 0.5, 'hover alone does not move the orb');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2, { steps: 8 }); await page.waitForTimeout(200);
  await page.mouse.up();
  assert.ok((await st(f)).x < b.x - 5, 'drag left moved the orb left');
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('touch (emulated phone): dragging moves the orb', async () => {
  const { ctx, page, f, problems } = await open({ size: [390, 844] });
  await f.tap('#playBtn'); await f.waitForFunction(() => RushDebug.state().mode === 'play');
  const a = await st(f);
  const cdp = await ctx.newCDPSession(page);
  const box = await (await page.$('[data-player] iframe')).boundingBox();
  const x0 = box.x + box.width / 2, y0 = box.y + box.height * 0.6;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + i * 12, y: y0 - i * 10 }] }); await page.waitForTimeout(16); }
  await page.waitForTimeout(200);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const b = await st(f);
  assert.ok(b.x > a.x + 3 && b.y < a.y - 3, `moved right and up: ${JSON.stringify([a.x, a.y, b.x, b.y])}`);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('sound: nothing plays before the player starts; mute and music toggles work and are remembered', async () => {
  const { ctx, page, f, problems } = await open();
  assert.strictEqual(await f.evaluate(() => !!window.RushDebug.run()), false);
  await f.click('#musicBtn');
  assert.match(await f.textContent('#musicBtn'), /Music off/);
  await f.click('#musicBtn');
  await play(page, f);
  await f.click('#muteBtn');
  assert.strictEqual(await f.getAttribute('#muteBtn', 'aria-label'), 'Sound off');
  assert.strictEqual(await f.evaluate(() => localStorage.getItem('gl_sound_muted')), 'true');
  await f.click('#muteBtn');
  assert.strictEqual(await f.getAttribute('#muteBtn', 'aria-label'), 'Sound on');
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('fullscreen and share: keys still reach the game afterwards', async () => {
  const { ctx, page, f, problems } = await open();
  await play(page, f);
  for (let sel of ['[data-share]', '[data-fullscreen]', 'exit']) {
    if (sel === 'exit') sel = (await page.isVisible('[data-exit-fs]')) ? '[data-exit-fs]' : '[data-fullscreen]';
    await page.click(sel); await page.waitForTimeout(300);
    if ((await st(f)).mode === 'paused') await page.keyboard.press('KeyP'); // the game pauses itself when it loses focus
    const a = await st(f);
    await page.keyboard.down('KeyD'); await page.waitForTimeout(200); await page.keyboard.up('KeyD');
    assert.ok((await st(f)).x > a.x + 2, 'D moved the orb after ' + sel);
  }
  assert.deepStrictEqual(problems.filter(p => !/share|clipboard/i.test(p)), []);
  await ctx.close();
});

test('stability: 60 s of play at rising levels keeps a steady frame rate and bounded object count', async () => {
  const { ctx, page, f, problems } = await open({ size: [1366, 768] });
  await play(page, f);
  // a bot that steers away from the nearest danger keeps the run going; the test only watches health numbers
  let maxThings = 0;
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(1000);
    const s = await st(f);
    maxThings = Math.max(maxThings, s.things);
    if (s.mode !== 'play') { await page.keyboard.press('Enter'); await f.waitForFunction(() => RushDebug.state().mode === 'play'); }
  }
  const perf = await f.evaluate(() => RushDebug.perf());
  assert.ok(perf.fps >= 45, 'fps ' + perf.fps);
  assert.ok(perf.frameWorkMsP95 < 8, 'p95 frame work ' + perf.frameWorkMsP95.toFixed(2) + ' ms');
  assert.ok(maxThings < 80, 'objects stay bounded: ' + maxThings);
  console.log('# perf', JSON.stringify({ fps: perf.fps, workAvg: +perf.frameWorkMsAvg.toFixed(2), workP95: +perf.frameWorkMsP95.toFixed(2), maxThings }));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});
