// FPS + main-thread cost of the game page while playing, for a fair old-vs-new comparison.
//   node tools/rush-perf.js <base url> <label> [seconds]
const { chromium } = require('playwright-core');
(async () => {
  const [base, label, secs = '15'] = process.argv.slice(2);
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.route(/googlesyndication|doubleclick|adtrafficquality|fundingchoices/, r => r.abort());
  await p.goto(base + 'play/neon-dodge/index.html');
  await p.waitForFunction(() => !!(window.RushDebug || window.NeonDodgeDebug));
  const cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable');
  await p.click('#playBtn');
  // count real animation frames inside the game
  await p.evaluate(() => { window.__f = []; (function c(t) { window.__f.push(t); requestAnimationFrame(c); })(performance.now()); });
  const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const until = Date.now() + secs * 1000; let restarts = 0;
  while (Date.now() < until) {
    // wiggle left/right so the run lasts a bit; restart when it ends
    await p.keyboard.down('KeyA'); await p.waitForTimeout(250); await p.keyboard.up('KeyA');
    await p.keyboard.down('KeyD'); await p.waitForTimeout(250); await p.keyboard.up('KeyD');
    const mode = await p.evaluate(() => (window.RushDebug || window.NeonDodgeDebug).state().mode);
    if (mode === 'over') { restarts++; await p.waitForTimeout(700); await p.keyboard.press('Enter'); }
  }
  const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const f = await p.evaluate(() => { const a = window.__f, d = []; for (let i = 1; i < a.length; i++) d.push(a[i] - a[i - 1]); d.sort((x, y) => x - y); return { frames: a.length, p50: d[d.length >> 1], p95: d[Math.floor(d.length * .95)], max: d[d.length - 1] }; });
  const dur = +secs;
  console.log(JSON.stringify({ label, fps: +(f.frames / dur).toFixed(1), frameMsP50: +f.p50.toFixed(1), frameMsP95: +f.p95.toFixed(1), worstFrameMs: +f.max.toFixed(1),
    scriptMsPerSec: +((m1.ScriptDuration - m0.ScriptDuration) * 1000 / dur).toFixed(1), taskMsPerSec: +((m1.TaskDuration - m0.TaskDuration) * 1000 / dur).toFixed(1), heapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1), restarts }));
  await b.close();
})();
