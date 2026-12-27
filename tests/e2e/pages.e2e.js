// Every page of the site on a phone and a computer: opens without errors, nothing sticks out sideways, all pictures
// load, one main heading, every button and link has a name and is big enough to tap.
// Run: BASE_URL=http://127.0.0.1:8773/ node --test tests/e2e/pages.e2e.js   (works against the live site too)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');
const { ARGS, isAd, close } = require('./no-ads');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8773/').replace(/\/?$/, '/');
let browser, pages;
test.before(async () => {
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: ARGS });
  const xml = await (await fetch(BASE + 'sitemap.xml')).text();
  pages = [...xml.matchAll(/<loc>([^<]+)/g)].map(m => new URL(m[1]).pathname.slice(1)).concat('profile/', 'search/', 'no-such-page/');
});
test.after(() => close(browser));

for (const [name, viewport] of [['phone', { width: 360, height: 640 }], ['computer', { width: 1366, height: 768 }]]) {
  test(`every page is fine on a ${name}`, async () => {
    const ctx = await browser.newContext({ viewport, isMobile: name === 'phone', hasTouch: name === 'phone' }), page = await ctx.newPage(), bad = [];
    let now = '';
    page.on('pageerror', e => bad.push([now, 'error', e.message]));
    page.on('console', m => { if (m.type() === 'error' && !isAd(m.location().url) && !(now === 'no-such-page/' && /404/.test(m.text()))) bad.push([now, 'console', m.text(), m.location().url]); });
    assert.ok(pages.length > 40, 'pages found: ' + pages.length);
    for (now of pages) {
      const res = await page.goto(BASE + now, { waitUntil: 'domcontentloaded' });
      if (res.status() !== (now === 'no-such-page/' ? 404 : 200)) bad.push([now, 'status', res.status()]);
      await page.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; }));
      await page.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 20000 });
      const found = await page.evaluate(() => {
        const out = [], vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
        const over = document.documentElement.scrollWidth - innerWidth; if (over > 0) out.push('sideways ' + over);
        for (const i of document.images) if (!i.naturalWidth) out.push('picture ' + i.src);
        if (document.querySelectorAll('h1').length !== 1) out.push('h1');
        for (const e of document.querySelectorAll('a[href], button, input, select')) {
          if (!vis(e)) continue;
          const label = (e.getAttribute('aria-label') || e.textContent || (e.labels && e.labels[0] && e.labels[0].textContent) || e.placeholder || e.title || '').trim() || [...e.querySelectorAll('img[alt]')].map(i => i.alt).join('');
          if (!label && e.getAttribute('aria-hidden') !== 'true') out.push('no name ' + e.outerHTML.slice(0, 90));
          const r = e.getBoundingClientRect(), text = e.closest('p, li, td, th, dd');   // links inside sentences are exempt (WCAG 2.5.8)
          if (!text && r.width > 1 && (r.width < 24 || r.height < 23.5)) out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${label.slice(0, 30)}`);
        }
        return out;
      });
      found.forEach(f => bad.push([now, f]));
    }
    assert.deepStrictEqual(bad, []);
    await ctx.close();
  });
}
