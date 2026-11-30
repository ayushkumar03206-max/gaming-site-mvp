// Start screen, gameplay and game-over screenshots of the Neon Dodge / RUSH ARENA page (for before/after evidence).
//   node tools/rush-shots.js <base> <outdir> <tag>
const { chromium } = require('playwright-core');
(async () => {
  const [base, out, tag] = process.argv.slice(2);
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.route(/googlesyndication|doubleclick|adtrafficquality|fundingchoices/, r => r.abort());
  await p.goto(base + 'games/neon-dodge/index.html'); await p.click('[data-play]');
  const f = await (await p.waitForSelector('[data-player] iframe')).contentFrame();
  await f.waitForSelector('#playBtn:not([hidden])', { state: 'visible' }); await p.waitForTimeout(500);
  await p.locator('[data-player]').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -80));
  await p.screenshot({ path: `${out}/${tag}-start.png` });
  await f.click('#playBtn'); await p.waitForTimeout(6500);
  await p.screenshot({ path: `${out}/${tag}-play.png` });
  const dbg = await f.evaluate(() => !!(window.RushDebug || window.NeonDodgeDebug));
  if (dbg) await f.evaluate(() => (window.RushDebug || window.NeonDodgeDebug).crash());
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/${tag}-over.png` });
  await b.close();
})();
