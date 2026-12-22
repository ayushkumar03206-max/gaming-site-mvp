// Game screenshots during play (roadmap #13): node tools/canvas-shots.js <base url> <out dir> <tag> [slug,slug]
// Seeded Math.random, so before/after show similar scenes. Also measures JavaScript time per frame with the CPU slowed 4x.
// Phone 360x640 and desktop 1280x800 at DPR 2.
const { chromium } = require('playwright-core');
const fs = require('fs');
const PLAY = {
  'fruit-slice': async (p, vp) => {
    const swipe = async y => { await p.mouse.move(10, y); await p.mouse.down(); await p.mouse.move(vp.width - 10, y - 40, { steps: 6 }); await p.mouse.up(); };
    for (let i = 0; i < 40; i++) { // wait until fruit is in the air, then cut through the middle
      await p.waitForTimeout(150);
      if (i > 8) await swipe(vp.height * (0.35 + (i % 4) * 0.1));
      if ((await p.evaluate(() => GLDebug.state())).sliced >= 3) break;
    }
    await swipe(vp.height * 0.45);
  },
  'brick-breaker': async p => { await p.keyboard.press('Space'); await p.waitForTimeout(2600); },
  // 9 drops: mostly perfect, a few off-centre, so the tower shows full floors, cuts and a falling piece
  'tower-builder': async p => {
    for (let i = 0; i < 9; i++) {
      const want = i % 4 === 2 ? 4 : i % 4 === 3 ? -3 : 0;
      await p.evaluate(w => new Promise(done => { (function wait() { const o = GLDebug.offset(); if (o !== null && Math.abs(o - w) < 1.2) { document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); done(); } else setTimeout(wait, 2); })(); }), want);
      await p.waitForTimeout(i === 8 ? 120 : 250);
    }
  },
  // level 9 (Around the block): drive up a little while steering right, so the wheels turn and the headlights show
  'car-parking': async p => {
    await p.click('.lv >> nth=8'); await p.waitForTimeout(200);
    await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(450);
    await p.keyboard.up('ArrowUp'); await p.keyboard.down('Space'); await p.waitForTimeout(600); await p.keyboard.up('Space');
  },
  // one matched pair and one open card, the rest face down
  'memory-match': async p => {
    const pairs = await p.evaluate(() => GLDebug.pairsOf()), a = 1, b = pairs.indexOf(pairs[a], a + 1) < 0 ? pairs.indexOf(pairs[a]) : pairs.indexOf(pairs[a], a + 1);
    await p.click(`.card[data-i="${a}"]`); await p.click(`.card[data-i="${b}"]`);
    const c = pairs.findIndex((x, i) => i !== a && i !== b && i > 4);
    await p.waitForTimeout(500); await p.click(`.card[data-i="${c}"]`); await p.waitForTimeout(700);
  }
};
(async () => {
  const [base, out, tag, only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  for (const slug of only ? only.split(',') : Object.keys(PLAY)) {
    for (const [name, vp] of [['phone', { width: 360, height: 640 }], ['desk', { width: 1280, height: 800 }]]) {
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(slug + ': ' + e.message));
      await p.addInitScript(() => {
        let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        window.__ms = []; const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = cb => raf(t => { const s = performance.now(); cb(t); window.__ms.push(performance.now() - s); });
      });
      await p.goto(`${base}play/${slug}/index.html`);
      if (await p.$('#playBtn')) await p.click('#playBtn');
      await PLAY[slug](p, vp);
      await p.screenshot({ path: `${out}/${slug}-${tag}-${name}.png` });
      const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.evaluate(() => { window.__ms = []; }); await p.waitForTimeout(3000);
      const ms = (await p.evaluate(() => window.__ms)).sort((x, y) => x - y);
      if (!ms.length) console.log(slug, name, 'no frame loop (DOM game)');
      else console.log(slug, name, 'frames', ms.length, 'median', ms[ms.length >> 1].toFixed(2), 'ms, p95', ms[Math.floor(ms.length * 0.95)].toFixed(2), 'ms (CPU 4x slower)');
      await ctx.close();
    }
  }
  console.log('page errors:', errors.length ? errors : 'none');
  process.exit(0); // b.close() can hang here; Playwright stops Chrome on exit
})();
