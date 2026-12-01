// Load + idle cost of every game page, on a simulated mid-range phone (4x CPU slowdown).
//   node tools/perf-all.js http://localhost:8765/ [--play] [slug ...]   (--play: measure while a game is running)
// Reports: bytes transferred, DOMContentLoaded and load time, main-thread busy share and frames per second
// while the game's first screen sits idle for 4 seconds (a menu should cost almost nothing).
const { chromium } = require('playwright-core');
const games = require('../data/games.json').games.filter(g => g.status === 'published');
(async () => {
  const args = process.argv.slice(2), play = args.includes('--play'), [base, ...only] = args.filter(a => a !== '--play');
  const b = await chromium.launch({ channel: 'chrome' });
  const rows = [];
  for (const g of games) {
    if (only.length && !only.includes(g.slug)) continue;
    const ctx = await b.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable'); await cdp.send('Performance.enable');
    let bytes = 0; cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    await p.goto(base + g.entry, { waitUntil: 'load' });
    const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd }; });
    await p.waitForTimeout(500);
    if (play) {                                        // start a game and keep the controls busy while measuring
      const btn = await p.$('[data-start]:visible, #start:visible, #playBtn:visible, .big:visible');
      if (btn) await btn.click().catch(() => {});
      await p.waitForTimeout(300);
      const box = await p.evaluate(() => { const c = document.querySelector('canvas:not([hidden])') || document.body; const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.7 }; });
      p.__wiggle = (async () => { for (let i = 0; i < 16; i++) { await p.mouse.move(box.x + (i % 2 ? 40 : -40), box.y, { steps: 5 }).catch(() => {}); await p.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight').catch(() => {}); await p.waitForTimeout(200); } })();
    }
    await p.evaluate(() => { window.__f = 0; (function c() { window.__f++; requestAnimationFrame(c); })(); });
    const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    await p.waitForTimeout(4000);
    const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const frames = await p.evaluate(() => window.__f);
    if (p.__wiggle) await p.__wiggle;
    const wall = m1.Timestamp - m0.Timestamp;
    rows.push({ slug: g.slug, kB: Math.round(bytes / 1024), dcl: Math.round(nav.dcl), load: Math.round(nav.load),
      busy: Math.round(100 * (m1.TaskDuration - m0.TaskDuration) / wall) + '%', fps: Math.round(frames / wall), heapMB: +(m1.JSHeapUsedSize / 1048576).toFixed(1) });
    await ctx.close();
  }
  console.table(rows);
  await b.close();
})();
