// Screenshot every game's board while a game is running: node tools/board-shots.js <base url> <out dir> [slug ...]
const { chromium } = require('playwright-core');
const fs = require('fs');
const games = require('../data/games.json').games.filter(g => g.status === 'published');
(async () => {
  const [base, out, ...only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome' });
  for (const g of games) {
    if (only.length && !only.includes(g.slug)) continue;
    for (const [tag, vp] of [['desk', { width: 1000, height: 720 }], ['phone', { width: 390, height: 780 }]]) {
      const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
      await p.goto(base + g.entry); await p.waitForTimeout(400);
      const btn = await p.$('[data-start]:visible, #start:visible, #playBtn:visible, .big:visible');
      if (btn) await btn.click().catch(() => {});
      await p.waitForTimeout(250);
      // a few moves so the board isn't empty
      for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight']) await p.keyboard.press(k).catch(() => {});
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${out}/${g.slug}-${tag}.png` });
      await p.close();
    }
  }
  await b.close();
})();
