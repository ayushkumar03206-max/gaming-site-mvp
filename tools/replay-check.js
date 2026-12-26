// Replay recorder check: records short Noodle Snek runs at several sizes, including a window resize and a phone
// rotation during the run, and reports how long the replay button takes, the video size and any encoder error.
//   node tools/replay-check.js http://localhost:8765/ <folder for last-frame pictures>
const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path');
const [base, out] = process.argv.slice(2);
const CASES = [['plain', 1, 1280, 860], ['big', 2, 1920, 1080], ['phone', 2, 412, 860], ['resize', 1, 1280, 860, 1000, 700], ['rotate', 2, 412, 860, 860, 412]];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: require('../tests/e2e/no-ads').ARGS });
  for (const [name, dpr, vw, vh, rw, rh] of CASES) {
    const c = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr }), p = await c.newPage(), log = [];
    p.on('console', m => { if (/avc1/.test(m.text())) log.push('avc1 error'); }); p.on('pageerror', e => log.push('page error ' + e));
    await p.goto(base + 'play/snake-arena/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => !!window.GLKit);
    await p.click('[data-start]:visible');
    await p.waitForTimeout(700);
    if (rw) await p.setViewportSize({ width: rw, height: rh });
    await p.waitForSelector('#over:not([hidden])');
    const t = Date.now();
    await p.waitForSelector('[data-replay]:not([hidden])').catch(() => log.push('no replay after 30 s'));
    const wait = Date.now() - t;
    const v = await p.evaluate(async () => {
      const btn = document.querySelector('[data-replay]:not([hidden])'), sleep = ms => new Promise(r => setTimeout(r, ms));
      if (!btn) return null;
      const bytes = GLKit.replay.state().replayBytes;
      btn.click(); await sleep(1500);
      const e = document.querySelector('.replay-ov video'); e.pause();
      e.currentTime = Math.max(0, e.duration - 0.4); await sleep(1200);
      const k = document.createElement('canvas'); k.width = e.videoWidth; k.height = e.videoHeight; k.getContext('2d').drawImage(e, 0, 0);
      return { size: e.videoWidth + 'x' + e.videoHeight, seconds: e.duration, error: e.error && e.error.message, bytes, img: k.toDataURL('image/jpeg', 0.7) };
    });
    if (v) { if (out) fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(v.img.split(',')[1], 'base64')); delete v.img; }
    console.log(name, 'button after', wait, 'ms', JSON.stringify(v), log.join('; '));
    await c.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
