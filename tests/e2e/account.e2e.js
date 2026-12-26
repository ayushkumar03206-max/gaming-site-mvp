// Optional login and player profile, with a stand-in for Google Firebase (no real account or network is used).
// Build: python scripts/build_static_site.py --base-url http://127.0.0.1:8773 --base-path // --mp-server= --demo-login --out <dir>
// Run:   BASE_URL=http://127.0.0.1:8773/ node --test tests/e2e/account.e2e.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8773/';
let browser;
test.before(async () => { browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: require('./no-ads').ARGS }); });
test.after(async () => { if (browser) await browser.close(); });

const APP = 'export const initializeApp = c => c;';
const AUTH = `const K = '__auth'; const get = () => { const u = localStorage.getItem(K); return u ? { uid: u } : null; };
  const au = { get currentUser() { return get(); }, authStateReady: async () => {} };
  export const getAuth = () => au; export class GoogleAuthProvider { setCustomParameters() {} }
  export const signInWithPopup = async () => { const r = await window.__pick(); if (r.error) throw Object.assign(new Error(r.error), { code: r.error }); localStorage.setItem(K, r.uid); return { user: { uid: r.uid } }; };
  export const reauthenticateWithPopup = signInWithPopup; export const signOut = async () => localStorage.removeItem(K); export const deleteUser = async () => localStorage.removeItem(K);`;
const DB = `export const getFirestore = () => ({}); export const doc = (s, c, id) => c + '/' + id; export const serverTimestamp = () => 'now';
  export const runTransaction = async (s, f) => f({ get: async r => { const d = await window.__db('get', r); return { exists: () => !!d, data: () => d }; }, set: (r, d) => window.__db('set', r, d) });
  export const deleteDoc = r => window.__db('del', r);`;

/** One device = one browser context. cloud = {docs, pick, down, loads} is shared between devices. */
async function device(cloud, saves, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1100, height: 800 } }); const errors = [];
  await ctx.route(/googlesyndication|doubleclick|adtrafficquality|fundingchoices/, r => r.abort());
  await ctx.route(/gstatic\.com\/firebasejs/, r => { cloud.loads = (cloud.loads || 0) + 1; const u = r.request().url(); return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: /auth/.test(u) ? AUTH : /firestore/.test(u) ? DB : APP }); });
  await ctx.exposeFunction('__pick', () => cloud.pick);
  await ctx.exposeFunction('__db', (op, ref, d) => { if (cloud.down) throw new Error('offline'); if (op === 'get') return cloud.docs[ref] || null; if (op === 'del') delete cloud.docs[ref]; else { cloud.docs[ref] = d; cloud.writes = (cloud.writes || 0) + 1; } });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto(BASE + 'faq/'); await page.evaluate(s => Object.keys(s).forEach(k => (k === 'gl_sound_muted' ? localStorage : sessionStorage).setItem(k, JSON.stringify(s[k]))), saves || {});
  return { ctx, page, errors, ls: k => page.evaluate(x => JSON.parse(localStorage.getItem(x)), k), login: async () => { await page.goto(BASE + 'profile/'); await page.click('[data-login]:not([disabled])'); } };
}
const status = (p, re) => p.waitForFunction(s => new RegExp(s).test(document.querySelector('[data-status]').textContent), re.source, { timeout: 20000 });
const stored = (cloud, uid) => JSON.parse(cloud.docs['profiles/' + uid].data);

test('guest: nothing is loaded from Google outside the Profile page, scores stay in this visit', async () => {
  const cloud = { docs: {}, pick: {} }, d = await device(cloud, { gl_brick_best: 700 });
  await d.page.goto(BASE); assert.strictEqual(await d.page.textContent('[data-profile-link]'), 'Log in');
  await d.page.waitForTimeout(1800); assert.strictEqual(cloud.loads || 0, 0);
  await d.page.goto(BASE + 'profile/'); assert.ok(await d.page.isVisible('[data-login]')); assert.ok(await d.page.isHidden('[data-member]'));
  assert.match(await d.page.textContent('[data-scores]'), /Grumpy Bricks.*700/); assert.deepStrictEqual(cloud.docs, {}); assert.deepStrictEqual(d.errors, []);
  await d.ctx.close();
});

test('two devices: guest scores join the profile, the best of both appears on each, name follows', async () => {
  const cloud = { docs: {}, pick: { uid: 'asha' } };
  const a = await device(cloud, { gl_brick_best: 700, gl_gummy_progress: { unlocked: 3, stars: { 1: 3, 2: 1 } } });
  await a.login(); await status(a.page, /You are logged in/); assert.strictEqual(stored(cloud, 'asha').gl_brick_best, 700);
  await a.page.fill('[data-name]', 'Asha'); await a.page.click('[data-name-form] button'); await status(a.page, /Name saved/);
  assert.strictEqual(await a.page.textContent('[data-profile-link]'), 'Asha');
  const b = await device(cloud, { gl_brick_best: 450, gl_tower_best: 21, gl_gummy_progress: { unlocked: 2, stars: { 1: 1, 2: 3 } } }, { width: 375, height: 740 });
  await b.login(); await status(b.page, /You are logged in/);
  assert.strictEqual(await b.ls('gl_brick_best'), 700); assert.deepStrictEqual((await b.ls('gl_gummy_progress')).stars, { 1: 3, 2: 3 }); assert.strictEqual(await b.page.textContent('[data-hello]'), 'Asha');
  assert.strictEqual(await b.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'no sideways scroll on a phone');
  await a.page.reload(); await a.page.waitForFunction(() => localStorage.getItem('gl_tower_best') === '21');
  assert.deepStrictEqual([...a.errors, ...b.errors], []); await a.ctx.close(); await b.ctx.close();
});

test('playing while logged in: a score saved by a game reaches the profile by itself, and no endless saving follows', async () => {
  const cloud = { docs: {}, pick: { uid: 'asha' } }, d = await device(cloud);
  await d.login(); await status(d.page, /You are logged in/);
  await d.page.goto(BASE + 'games/snake-arena/'); await d.page.click('[data-play]');
  const f = await (await d.page.waitForSelector('[data-player] iframe')).contentFrame(); await f.waitForFunction(() => !!window.GLKit);
  await f.evaluate(() => GLKit.save('gl_snake_best_classic', 88));
  for (let i = 0; i < 40 && stored(cloud, 'asha').gl_snake_best_classic !== 88; i++) await d.page.waitForTimeout(300);
  const s = stored(cloud, 'asha'); assert.strictEqual(s.gl_snake_best_classic, 88); assert.strictEqual(s.gl_plays_v1['snake-arena'].n, 1);
  const w = cloud.writes; await d.page.waitForTimeout(5000); assert.strictEqual(cloud.writes, w);
  assert.deepStrictEqual(d.errors, []); await d.ctx.close();
});

test('log out: device starts fresh, the profile keeps everything, another person does not inherit it', async () => {
  const cloud = { docs: {}, pick: { uid: 'asha' } }, d = await device(cloud, { gl_brick_best: 700, gl_sound_muted: true });
  await d.login(); await status(d.page, /You are logged in/); await d.page.click('[data-logout]'); await status(d.page, /logged out/);
  assert.strictEqual(await d.ls('gl_brick_best'), null); assert.strictEqual(await d.ls('gl_sound_muted'), true); assert.strictEqual(stored(cloud, 'asha').gl_brick_best, 700);
  cloud.pick = { uid: 'ravi' }; await d.page.click('[data-login]'); await status(d.page, /You are logged in/); assert.strictEqual(stored(cloud, 'ravi').gl_brick_best, undefined);
  await d.page.click('[data-logout]'); await status(d.page, /logged out/);
  cloud.pick = { uid: 'asha' }; await d.page.click('[data-login]'); await status(d.page, /You are logged in/); assert.strictEqual(await d.ls('gl_brick_best'), 700);
  assert.deepStrictEqual(d.errors, []); await d.ctx.close();
});

test('problems are honest: closed window, blocked window, no internet at log out loses nothing', async () => {
  const cloud = { docs: {}, pick: { error: 'auth/popup-closed-by-user' } }, d = await device(cloud, { gl_brick_best: 700 });
  await d.login(); await d.page.waitForTimeout(400); assert.strictEqual(await d.page.textContent('[data-status]'), ''); assert.ok(await d.page.isVisible('[data-login]'));
  cloud.pick = { error: 'auth/popup-blocked' }; await d.page.click('[data-login]:not([disabled])'); await status(d.page, /Allow pop-ups/);
  cloud.pick = { uid: 'asha' }; await d.page.click('[data-login]'); await status(d.page, /You are logged in/);
  cloud.down = true; await d.page.click('[data-logout]'); await status(d.page, /did not work/);
  assert.strictEqual(await d.ls('gl_brick_best'), 700); assert.ok(await d.page.isVisible('[data-logout]')); assert.match(await d.page.textContent('[data-saved]'), /not in your profile yet/);
  assert.deepStrictEqual(d.errors, []); await d.ctx.close();
});

test('delete my profile erases the stored copy and this device', async () => {
  const cloud = { docs: {}, pick: { uid: 'asha' } }, d = await device(cloud, { gl_brick_best: 700 });
  await d.login(); await status(d.page, /You are logged in/); await d.page.click('[data-delete]'); await status(d.page, /has been deleted/);
  assert.deepStrictEqual(cloud.docs, {}); assert.strictEqual(await d.ls('gl_brick_best'), null); assert.ok(await d.page.isVisible('[data-login]')); assert.deepStrictEqual(d.errors, []);
  await d.ctx.close();
});

test('closing the site: a logged-in player keeps everything, and after log out the next visit starts from zero', async () => {
  const cloud = { docs: {}, pick: { uid: 'asha' } }, d = await device(cloud, { gl_snake_best_classic: 88, gl_gummy_progress: { unlocked: 4, stars: { 1: 3 } } });
  const visit = async () => {
    const p = await d.ctx.newPage(); await p.goto(BASE + 'games/snake-arena/'); await p.click('[data-play]');
    const f = await (await p.waitForSelector('[data-player] iframe')).contentFrame(); await f.waitForFunction(() => !!window.GLKit);
    const v = await f.evaluate(() => [GLKit.load('gl_snake_best_classic', null), GLKit.load('gl_gummy_progress', null)]); await p.close(); return v;
  };
  assert.deepStrictEqual(await visit(), [null, null]);                    // another visit of a guest sees nothing
  await d.login(); await status(d.page, /You are logged in/);
  assert.deepStrictEqual(await visit(), [88, { unlocked: 4, stars: { 1: 3 } }]);
  await d.page.click('[data-logout]'); await status(d.page, /logged out/); assert.deepStrictEqual(await visit(), [null, null]);
  assert.strictEqual(stored(cloud, 'asha').gl_snake_best_classic, 88); assert.deepStrictEqual(d.errors, []); await d.ctx.close();
});
