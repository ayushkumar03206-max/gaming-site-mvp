// Board screenshots for Chess during play (roadmap #13): node tools/chess-shots.js <base url> <out dir> <tag>
// Plays 1.e4 (the computer answers), then selects the g1 knight so legal-move markers and the last move show.
// Phone 360x640 and desktop 1280x800, both at devicePixelRatio 2 to check high-DPI sharpness.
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
    await p.goto(base + 'play/chess/index.html');
    await p.click('[data-opp="ai"]'); await p.click('[data-level="1"]'); await p.click('[data-color="w"]');
    await p.click('#playBtn');
    await p.click('[data-sq="e2"]'); await p.click('[data-sq="e4"]');
    await p.waitForFunction(() => /White to move/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
    await p.click('[data-sq="g1"]');
    await p.waitForTimeout(500);
    const box = await p.$eval('#board', el => { const r = el.getBoundingClientRect(); return { w: r.width, sq: r.width / 8 }; });
    await p.screenshot({ path: `${out}/chess-${tag}-${name}.png` });
    console.log(name, 'board', Math.round(box.w), 'px, square', Math.round(box.sq), 'px');
    await ctx.close();
  }
  console.log('page errors:', errors.length ? errors : 'none');
  await b.close();
})();
