// Captures BUG-01 evidence (header over the game after "Play Now") on a given site, at 1142x686.
//   node tools/rush-before.js https://gridlightarcade.games/ docs/rush-arena before
const { chromium } = require('playwright-core');
(async () => {
  const [base, out, tag] = process.argv.slice(2);
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1142, height: 686 } }); const p = await ctx.newPage();
  await p.route(/googlesyndication|doubleclick|adtrafficquality|fundingchoices/, r => r.abort());
  await p.goto(base + 'games/neon-dodge/index.html'); await p.waitForTimeout(500);
  const y0 = await p.evaluate(() => scrollY);
  await p.click('[data-play]');
  const f = await (await p.waitForSelector('[data-player] iframe')).contentFrame();
  await f.waitForSelector('#playBtn'); await p.waitForTimeout(800);
  const y1 = await p.evaluate(() => scrollY);
  await f.click('#playBtn'); await p.waitForTimeout(600);
  const info = await p.evaluate(() => {
    const fr = document.querySelector('[data-player] iframe').getBoundingClientRect(), hdr = document.querySelector('.site-header').getBoundingClientRect();
    const pb = document.querySelector('[data-player] iframe').contentDocument.getElementById('pauseBtn').getBoundingClientRect();
    const cx = fr.left + pb.left + pb.width / 2, cy = fr.top + pb.top + pb.height / 2, top = document.elementFromPoint(cx, cy);
    return { frameTop: Math.round(fr.top), frameBottom: Math.round(fr.bottom), headerBottom: Math.round(hdr.bottom), pauseCenterY: Math.round(cy),
      elementAtPause: top ? top.tagName + (top.textContent ? ' "' + top.textContent.trim().slice(0, 20) + '"' : '') : null, vh: innerHeight };
  });
  console.log(JSON.stringify({ scrollBefore: y0, scrollAfterPlayNow: y1, ...info }));
  await p.screenshot({ path: `${out}/${tag}-1142x686-playing.png` });
  await b.close();
})();
