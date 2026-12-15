// Bubble Shooter board screenshots during play (roadmap #13): node tools/bubble-shots.js <base url> <out dir> <tag>
// Fires a few shots, then measures the cost of a frame with the CPU slowed 4x. Phone 360x640 and desktop 1280x800 at DPR 2.
const { chromium } = require('playwright-core');
const fs = require('fs');
(async () => {
  const [base, out, tag] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  for (const [name, vp] of [['phone', { width: 360, height: 640 }], ['desk', { width: 1280, height: 800 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { // seeded Math.random (same board before/after) and a timer around each frame callback
      let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      window.__ms = []; const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => raf(t => { const s = performance.now(); cb(t); window.__ms.push(performance.now() - s); });
    });
    await p.goto(base + 'play/bubble-shooter/index.html');
    await p.click('#playBtn');
    for (let i = 0; i < 4; i++) { await p.keyboard.down('ArrowRight'); await p.waitForTimeout(120); await p.keyboard.up('ArrowRight'); await p.keyboard.press('Space'); await p.waitForTimeout(900); }
    await p.screenshot({ path: `${out}/bubble-${tag}-${name}.png` });
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.evaluate(() => { window.__ms = []; }); await p.waitForTimeout(2500);
    const ms = (await p.evaluate(() => window.__ms)).sort((x, y) => x - y);
    console.log(name, 'frames', ms.length, 'median', ms[ms.length >> 1].toFixed(2), 'ms, p95', ms[Math.floor(ms.length * 0.95)].toFixed(2), 'ms (CPU 4x slower)');
    await ctx.close();
  }
  console.log('page errors:', errors.length ? errors : 'none');
  await b.close();
})();
