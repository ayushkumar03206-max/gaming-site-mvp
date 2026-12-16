// Render a 1200x630 JPEG share image (og:image) for every published game from its own thumbnail.
// Social sites (WhatsApp, Facebook, X, LinkedIn) do not show SVG previews, so game pages need a JPEG (kept small: WhatsApp skips big files).
// Usage: node tools/make-og.js [slug ...]   -> writes <source_dir>/og.jpg
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const games = require('../data/games.json').games.filter(g => g.status === 'published');
const site = require('../data/site.json');

(async () => {
  const only = process.argv.slice(2);
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const g of games) {
    if (only.length && !only.includes(g.slug)) continue;
    const dir = path.join(ROOT, g.source_dir);
    const thumb = (g.thumbnail.endsWith('.svg') ? 'data:image/svg+xml;base64,' : 'data:image/webp;base64,') + fs.readFileSync(path.join(dir, g.thumbnail)).toString('base64');
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    await p.setContent(`<!doctype html><html><body style="margin:0;width:1200px;height:630px;overflow:hidden;background:#0b0d1a;font-family:system-ui,'Segoe UI',sans-serif">
      <div style="position:absolute;inset:-40px;background:url('${thumb}') center/cover no-repeat;filter:blur(24px) brightness(.55)"></div>
      <img src="${thumb}" style="position:absolute;inset:0;width:1200px;height:630px;object-fit:cover">
      <div style="position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(180deg,rgba(11,13,26,0),rgba(11,13,26,.92))"></div>
      <div style="position:absolute;left:56px;bottom:48px;color:#fff">
        <div style="font-size:72px;font-weight:900;letter-spacing:-1px;text-shadow:0 4px 18px rgba(0,0,0,.6)">${esc(g.title)}</div>
        <div style="font-size:30px;font-weight:700;color:#b9c0ff;margin-top:6px">Play free in your browser · ${esc(site.name || 'Gridlight Arcade')}</div>
      </div></body></html>`);
    await p.waitForTimeout(150);
    const out = path.join(dir, 'og.jpg');
    await p.screenshot({ path: out, type: 'jpeg', quality: 84 });
    console.log(g.slug, '->', path.relative(ROOT, out), fs.statSync(out).size, 'bytes');
  }
  await b.close();
})();
