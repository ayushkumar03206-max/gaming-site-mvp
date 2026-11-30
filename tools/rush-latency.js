// Key-down to visible orb movement, measured inside the game with real browser key events (CDP input).
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.goto((process.argv[2] || 'http://localhost:8765/') + 'play/neon-dodge/index.html'); await p.waitForFunction(() => !!window.RushDebug);
  await p.click('#playBtn'); await p.waitForTimeout(300);
  for (const k of ['KeyD', 'KeyA', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'KeyD', 'KeyA']) {
    await p.keyboard.down(k); await p.waitForTimeout(120); await p.keyboard.up(k); await p.waitForTimeout(250);
    if ((await p.evaluate(() => RushDebug.state().mode)) !== 'play') { await p.waitForTimeout(700); await p.keyboard.press('Enter'); }
  }
  const l = await p.evaluate(() => RushDebug.perf().inputLatencyMs);
  const s = l.slice().sort((a, b) => a - b);
  console.log(JSON.stringify({ samples: l.length, minMs: +s[0].toFixed(1), medianMs: +s[s.length >> 1].toFixed(1), maxMs: +s[s.length - 1].toFixed(1) }));
  await b.close();
})();
