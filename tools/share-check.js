// Plays a quick game and checks the end screen offers "Post on social media" + download with a real video:
//   node tools/share-check.js <base url> <slug> <script name>
const { chromium } = require('playwright-core');
const SCRIPTS = {
  chess: async f => { await f.click('[data-opp="local"]'); await f.click('#playBtn');
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) { await f.click(`[data-sq="${a}"]`); await f.click(`[data-sq="${b}"]`); await f.waitForTimeout(250); } },
  memory: async f => { await f.click('#playBtn'); const pairs = await f.evaluate(() => GLDebug.pairsOf()); const seen = {};
    pairs.forEach((p, i) => { (seen[p] = seen[p] || []).push(i); });
    for (const k of Object.keys(seen)) { await f.click(`[data-i="${seen[k][0]}"]`); await f.click(`[data-i="${seen[k][1]}"]`); await f.waitForTimeout(150); } },
  fusion: async f => { await f.click('[data-start], #playBtn, .big'); for (let i = 0; i < 24; i++) { await f.keyboard.press(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][i % 4]); await f.waitForTimeout(60); }
    // the board rarely fills up in a short test: end the game the way the kit sees it (the 'over' screen)
    await f.evaluate(() => { document.getElementById('over').hidden = false; GLKit.clip.end(document.getElementById('over')); }); },
  chroma: async f => { await f.click('#continueBtn'); for (let i = 0; i < 30 && await f.isHidden('#result'); i++) { await f.click('#board .tile >> nth=0'); await f.waitForTimeout(120); } },
  parking: async f => { await f.click('.lv >> nth=0');
    await f.keyboard.down('ArrowUp'); await f.waitForTimeout(2500); await f.keyboard.up('ArrowUp'); await f.evaluate(() => GLDebug.finish(true)); },
  rush: async f => { await f.click('#playBtn'); await f.waitForTimeout(2500); await f.evaluate(() => RushDebug.crash && RushDebug.crash()); },
  ttt: async f => { await f.click('#playBtn'); for (const i of [0, 3, 1, 4, 2]) { await f.click(`#board > :nth-child(${i + 1})`).catch(() => {}); await f.waitForTimeout(600); } }
};
(async () => {
  const [base, slug, script] = process.argv.slice(2);
  const b = await chromium.launch({ channel: 'chrome' }); const ctx = await b.newContext({ acceptDownloads: true }); const p = await ctx.newPage();
  await p.addInitScript(() => { const o = URL.createObjectURL; URL.createObjectURL = function (b) { const u = o.call(URL, b); if (b && /^video\//.test(b.type)) window.__lastVideoUrl = u; return u; }; const r = URL.revokeObjectURL; URL.revokeObjectURL = function (u) { if (u !== window.__lastVideoUrl) r.call(URL, u); }; });
  await p.goto(base + 'play/' + slug + '/index.html'); await p.waitForTimeout(500);
  await SCRIPTS[script](p);
  await p.waitForSelector('[data-share]:not([hidden])', { timeout: 20000 });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('[data-share-dl]')]);
  const size = require('fs').statSync(await dl.path()).size;
  console.log(slug, 'download', dl.suggestedFilename(), size, 'bytes', JSON.stringify(await p.evaluate(() => GLKit.share.state())));
  // grab a frame from near the end of the video so a human can check what it shows
  const frame = await p.evaluate(async () => {
    const v = await (async () => { const blob = await new Promise(r => { const st = GLKit.share.state(); r(st); }); return null; })();
    return null;
  });
  const shot = await p.evaluate(async () => new Promise(res => {
    const src = window.__lastVideoUrl; if (!src) return res(null);
    const v = document.createElement('video'); v.muted = true; v.src = src;
    v.onloadeddata = () => { v.currentTime = Math.max(0, (isFinite(v.duration) ? v.duration : 3) - 0.6); };
    v.onseeked = () => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); res(c.toDataURL('image/png')); };
    v.onerror = () => res(null);
  }));
  if (shot) require('fs').writeFileSync((process.argv[5] || 'C:/Users/naren/AppData/Local/Temp/claude/e2b26f3fc25e8e0a/1a3a732d-591a-4c4a-a4bf-76a1c2ad3108/scratchpad/share-' + slug) + '-frame.png', Buffer.from(shot.split(',')[1], 'base64'));
  await p.screenshot({ path: process.argv[5] || ('C:/Users/naren/AppData/Local/Temp/claude/e2b26f3fc25e8e0a/1a3a732d-591a-4c4a-a4bf-76a1c2ad3108/scratchpad/share-' + slug + '.png') });
  await b.close();
})().catch(e => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
