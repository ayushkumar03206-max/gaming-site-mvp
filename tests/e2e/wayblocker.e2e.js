// Wayblocker (slug "pathforge") end-to-end checks in the real site iframe:
//   BASE_URL=http://localhost:8765/ node --test tests/e2e/wayblocker.e2e.js
// Build locally with `--mp-server ""` (online play is covered by tests/e2e/online.e2e.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

const BASE = (process.env.BASE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
const CHANNEL = process.env.PW_CHANNEL || 'chrome';
const AD_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(googlesyndication\.com|doubleclick\.net|adtrafficquality\.google|google\.com\/recaptcha|googleadservices\.com|gstatic\.com|withgoogle\.com)\//;
const AD_CONSOLE = /Framing 'https:\/\/www\.google\.com\/'|googlesyndication|adsbygoogle/; // messages from Google's ad frames, not from the site

let browser;
test.before(async () => { browser = await chromium.launch({ channel: CHANNEL, args: require('./no-ads').ARGS }); });
test.after(async () => { if (browser) await browser.close(); });

async function open(opts = {}) {
  const ctx = opts.ctx || await browser.newContext(Object.assign({ viewport: { width: 1366, height: 768 }, acceptDownloads: true }, opts.ctxOpts || {}));
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !require('./no-ads').isAd(m.location().url) && !AD_CONSOLE.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('requestfailed', r => { if (!AD_HOSTS.test(r.url())) problems.push('requestfailed: ' + r.url()); });
  await page.goto(BASE + 'games/wayblocker/index.html');
  await page.click('[data-play]');
  const f = await (await page.waitForSelector('[data-player] iframe')).contentFrame();
  await f.waitForFunction(() => !!window.GLDebug);
  return { ctx, page, f, problems };
}
const st = f => f.evaluate(() => GLDebug.state());
async function start(f, opp, size = 7) {
  await f.click(`[data-opp="${opp}"]`); await f.click(`[data-size="${size}"]`); await f.click('#start');
  await f.waitForFunction(() => GLDebug.state().mode === 'play');
}
/** Position (relative to #cells) of the grid point at the bottom-right corner of cell (r, c): the centre of wall slot (r, c). */
async function gridPoint(f, r, c) {
  return f.evaluate(([r, c]) => {
    const n = GLDebug.core().size, cs = document.querySelectorAll('.cell'), box = document.getElementById('cells').getBoundingClientRect();
    const a = cs[r * n + c].getBoundingClientRect(), d = cs[(r + 1) * n + c + 1].getBoundingClientRect();
    return { x: (a.right + d.left) / 2 - box.left, y: (a.bottom + d.top) / 2 - box.top };
  }, [r, c]);
}
/** Enter wall mode (if needed), choose the orientation and place a wall at slot (r, c) the way a player would. */
async function placeWall(f, o, r, c, touch) {
  const s0 = await st(f);
  if (!s0.forge || s0.erasing || s0.wallO !== o) await (touch ? f.tap(o === 'h' ? '#pieceH' : '#pieceV') : f.click(o === 'h' ? '#pieceH' : '#pieceV'));
  const position = await gridPoint(f, r, c);
  if (touch) { await f.locator('#cells').tap({ position }); await f.locator('#cells').tap({ position }); } // aim, then place
  else await f.locator('#cells').click({ position });
}
const waitHuman = f => f.waitForFunction(() => { const s = GLDebug.state(); return s.mode !== 'play' || (s.turn === 0 && document.getElementById('turn').textContent === 'Your turn'); }, null, { timeout: 15000 });

test('branding: Wayblocker name on the site page and in the game, four AI levels', async () => {
  const { ctx, page, f, problems } = await open();
  assert.match(await page.textContent('h1'), /Wayblocker/);
  assert.match(await f.textContent('#menu-title'), /Wayblocker/);
  assert.deepStrictEqual(await f.$$eval('[data-opp]', b => b.map(x => x.dataset.opp)), ['easy', 'normal', 'hard', 'expert', 'human']);
  assert.strictEqual(await f.title(), 'Wayblocker');
  assert.doesNotMatch(await page.textContent('body'), /WAYBLOCKER/, 'name written as Wayblocker, not in capitals');
  assert.doesNotMatch(await f.textContent('body'), /WAYBLOCKER/);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

for (const size of [7, 9]) {
  test(`PF-01: every cell is the same square size on ${size}x${size}, also after collecting a spark`, async () => {
    const { ctx, f, problems } = await open();
    await start(f, 'human', size);
    const sizes = () => f.evaluate(() => [...new Set(GLDebug.cellSizes().map(x => x.join('x')))]);
    const s0 = await sizes();
    assert.strictEqual(s0.length, 1, JSON.stringify(s0));
    const [w, h] = s0[0].split('x').map(Number); assert.strictEqual(w, h, 'square');
    // Cyan first uses one wall (a spark only refills used walls, max 10), Magenta replies, then Cyan walks onto a spark
    await placeWall(f, 'v', 0, 0);
    await f.press('#board', 'ArrowRight'); await f.waitForTimeout(200);
    const full = size === 9 ? 10 : 7;
    assert.deepStrictEqual((await st(f)).stock, [full - 1, full]);
    const core = await f.evaluate(() => GLDebug.core());
    const n = core.size, sparkCells = core.sparks.map((v, i) => v ? i : -1).filter(i => i >= 0);
    const target = sparkCells.sort((a, b) => b - a)[0]; // the spark nearest Cyan's side
    let guard = 0;
    while ((await st(f)).sparks === sparkCells.length && guard++ < 30) {
      const s = await f.evaluate(() => GLDebug.core());
      if (s.turn === 0) {
        const p = s.pawns[0], pr = Math.floor(p / n), pc = p % n, tr = Math.floor(target / n), tc = target % n;
        const key = pc < tc ? 'KeyD' : pc > tc ? 'KeyA' : pr > tr ? 'KeyW' : 'KeyS';
        await f.press('#board', key);
      } else {
        const p = s.pawns[1], key = p % n > 0 ? 'ArrowLeft' : 'ArrowRight';
        await f.press('#board', key);
      }
      await f.waitForTimeout(200);
    }
    const after = await st(f);
    assert.strictEqual(after.sparks, sparkCells.length - 1, 'a spark was collected');
    assert.strictEqual(after.stock[0], full, 'collecting a spark gives back exactly one wall (never above the start)');
    assert.deepStrictEqual(await sizes(), s0, 'cells did not change size');
    assert.strictEqual(await f.textContent('#hud0 .stock .n'), String(after.stock[0]), 'counter shows the real number');
    assert.deepStrictEqual(problems, []);
    await ctx.close();
  });
}

test('walls + counter: a 2-cell wall uses exactly one blocker, overlaps are refused, the AI follows the same rules, undo restores', async () => {
  const { ctx, f, problems } = await open();
  await start(f, 'normal', 7);
  await f.click('.cell.target'); await waitHuman(f);
  const before = await st(f);
  assert.strictEqual(await f.$('#mode'), null, 'the old Blocker button is gone');
  assert.strictEqual(await f.textContent('#wallsLeft'), String(before.stock[0]), 'tray shows ONE shared count of walls left');
  assert.strictEqual(await f.$('#pieceH .n'), null, 'no separate number per piece (7 + 7 would look like 14)');
  await f.click('#pieceH');
  assert.ok(await f.$('.wall.preview.h'), 'picking the horizontal wall shows where it will go');
  await f.click('#pieceV');
  assert.strictEqual((await st(f)).wallO, 'v', 'picking the vertical piece turns the wall');
  await placeWall(f, 'h', 2, 1);
  await waitHuman(f);
  const after = await st(f);
  assert.strictEqual(after.stock[0], before.stock[0] - 1);
  assert.strictEqual(await f.textContent('#hud0 .stock .n'), String(after.stock[0]));
  assert.strictEqual(await f.textContent('#hud1 .stock .n'), String(after.stock[1]));
  assert.ok(after.stock.every(x => x >= 0));
  assert.ok(await f.$('.wall.h.w0:not(.preview)'), 'wall drawn horizontally in the placing player colour');
  const core = await f.evaluate(() => GLDebug.core());
  assert.strictEqual(core.hw[2 * 6 + 1], 1, 'cyan wall between rows 2 and 3, columns 1-2');
  // overlapping it (shifted by one cell) or crossing it is refused with a reason
  await placeWall(f, 'h', 2, 2);
  assert.match(await f.textContent('#msg'), /overlap or cross/);
  await placeWall(f, 'v', 2, 1);
  assert.match(await f.textContent('#msg'), /overlap or cross/);
  assert.strictEqual((await st(f)).stock[0], after.stock[0], 'refused walls cost nothing');
  await f.click('#pieceV');                                // tap the active piece again (vertical): put it down
  assert.strictEqual((await st(f)).forge, false);
  await f.click('#undo');
  assert.strictEqual((await st(f)).stock[0], before.stock[0], 'undo gives the blocker back');
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('local 2 players: Cyan uses WASD, Magenta the arrows, one move per key press, correct end state (PF-04)', async () => {
  const { ctx, f, problems } = await open();
  await start(f, 'human', 7);
  assert.match(await f.textContent('#turn'), /Cyan to play/);
  await f.press('#board', 'ArrowUp');                     // Magenta's keys on Cyan's turn: ignored
  assert.strictEqual((await st(f)).actions, 0);
  await f.press('#board', 'KeyW');
  assert.strictEqual((await st(f)).turn, 1, 'turn passed to Magenta');
  await f.press('#board', 'KeyW');                        // Cyan's keys on Magenta's turn: ignored
  assert.strictEqual((await st(f)).actions, 1);
  // race: Cyan straight up; Magenta sidesteps then down
  await f.waitForTimeout(260);                             // the game ignores move keys for 160 ms after a move
  const seq = ['ArrowLeft', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW'];
  for (const k of seq) { await f.press('#board', k); await f.waitForTimeout(260); if ((await st(f)).winner !== null) break; }
  const s = await st(f);
  assert.strictEqual(s.winner, 0, JSON.stringify(s));
  assert.strictEqual(await f.textContent('#turn'), 'Game over');
  assert.match(await f.textContent('#msg'), /Cyan reached the goal/);
  for (const id of ['pieceH', 'pieceV', 'pieceE', 'hint', 'undo']) assert.ok(await f.$eval('#' + id, b => b.disabled), id + ' disabled after the end');
  await f.press('#board', 'ArrowDown');
  assert.strictEqual((await st(f)).actions, s.actions, 'no moves after the end');
  await f.waitForSelector('#result:not([hidden])');
  assert.match(await f.textContent('#result-title'), /Cyan wins/);
  await f.click('#again');
  assert.match(await f.textContent('#turn'), /Cyan to play/);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('PF-05: Menu during a match asks first; Continue keeps the match, Leave ends it', async () => {
  const { ctx, f, problems } = await open();
  await start(f, 'human', 7);
  await f.click('#tomenu');                                // no move yet: nothing to lose, goes straight to the menu
  assert.ok(await f.isVisible('#menu'));
  await f.click('#start'); await f.press('#board', 'KeyW');
  await f.click('#tomenu');
  assert.ok(await f.isVisible('#confirmLeave'));
  assert.match(await f.textContent('#confirmLeave'), /Are you sure you want to leave this match\?/);
  await f.click('#stay');
  assert.strictEqual((await st(f)).actions, 1, 'match kept');
  await f.click('#tomenu'); await f.click('#leave');
  assert.ok(await f.isVisible('#menu'));
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('replay: after a match it can be viewed step by step, downloaded as a file and as a video, and dies with the tab', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  const { page, f, problems } = await open({ ctx });
  // optional profile name (the only profile field): it goes into the caption and the video
  assert.strictEqual(await f.$('#pfIg'), null, 'no Instagram / Snapchat / YouTube fields any more');
  await f.click('.profile summary'); await f.fill('#pfName', '  Asha  K '); await f.press('#pfName', 'Tab');
  assert.strictEqual(await f.inputValue('#pfName'), 'Asha K');
  assert.strictEqual(await f.evaluate(() => GLKit.profile.get()), 'Asha K', 'one name shared by every game');
  await start(f, 'human', 7);
  await placeWall(f, 'v', 0, 0);                         // a wall in the match, so the replay and the video must show it
  await f.press('#board', 'ArrowRight'); await f.waitForTimeout(260);
  for (const k of ['KeyW', 'ArrowLeft', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW', 'ArrowDown', 'KeyW']) { await f.press('#board', k); await f.waitForTimeout(260); }
  await f.waitForSelector('#result:not([hidden])');
  const rec = await f.evaluate(() => GLDebug.replay());
  assert.strictEqual(rec.format, 'wayblocker-replay'); assert.strictEqual(rec.v, 4); assert.strictEqual(rec.walls, 7); assert.strictEqual(rec.winner, 0); assert.ok(rec.actions.length >= 9);
  assert.deepStrictEqual(rec.actions[0], { type: 'block', o: 'v', at: 0 }, 'the wall is in the replay');
  // viewer
  await f.click('#viewReplay');
  await f.waitForFunction(() => GLDebug.state().mode === 'replay');
  await f.click('#rpPlay');                                // pause
  await f.click('#rpRestart');
  assert.strictEqual((await st(f)).replayIdx, 0);
  await f.click('#rpFwd'); await f.click('#rpFwd');
  assert.strictEqual((await st(f)).replayIdx, 2);
  await f.click('#rpBack');
  assert.strictEqual((await st(f)).replayIdx, 1);
  await f.fill('#rpTime', String(rec.actions.length));
  assert.strictEqual((await st(f)).winner, 0, 'last frame shows the real result');
  await f.click('#rpExit');
  await f.waitForSelector('#result:not([hidden])');
  // replay file download
  const [dl1] = await Promise.all([page.waitForEvent('download'), f.click('#dlData')]);
  assert.match(dl1.suggestedFilename(), /^wayblocker-replay-.*\.json$/);
  const saved = JSON.parse(fs.readFileSync(await dl1.path(), 'utf8'));
  assert.deepStrictEqual(saved.actions, rec.actions);
  // ⬇ download next to "Post on social media" (real MediaRecorder recording)
  assert.match(await f.textContent('#shareSlot [data-share-post]'), /Post on social media/);
  assert.match(await f.textContent('#shareSlot [data-share-profile]'), /Posting as Asha K/);
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), f.click('#shareSlot [data-share-dl]')]);
  assert.match(dl2.suggestedFilename(), /^wayblocker-.*\.(mp4|webm)$/);
  assert.ok(fs.statSync(await dl2.path()).size > 10000, 'video has content');
  // share: the same video file goes to the system share sheet (stubbed here: a test browser has no Instagram app)
  await f.evaluate(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = d => { window.__shared = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, text: d.text }; return Promise.resolve(); }; });
  await f.click('#shareSlot [data-share-post]');                       // the video is already made, so one tap posts
  await f.waitForFunction(() => !!window.__shared);
  const sh = await f.evaluate(() => window.__shared);
  assert.match(sh.name, /^wayblocker-.*\.(mp4|webm)$/); assert.match(sh.type, /^video\//); assert.ok(sh.size > 10000);
  assert.match(sh.text, /by Asha K/); assert.match(sh.text, /\/games\/wayblocker\//); assert.match(sh.text, /#GridlightArcade/);
  assert.match(await f.textContent('#shareSlot [data-share-status]'), /caption is copied/);
  // no share sheet (computer): the video downloads and the caption is copied
  await f.evaluate(() => { navigator.canShare = () => false; });
  const [dl3] = await Promise.all([page.waitForEvent('download'), f.click('#shareSlot [data-share-post]')]);
  assert.match(dl3.suggestedFilename(), /\.(mp4|webm)$/);
  assert.match(await f.textContent('#shareSlot [data-share-status]'), /Video saved and caption copied/);
  // same tab: still there after a reload; a new tab (new session) has none
  await page.reload(); await page.click('[data-play]');
  const f2 = await (await page.waitForSelector('[data-player] iframe')).contentFrame(); await f2.waitForFunction(() => !!window.GLDebug);
  assert.ok(await f2.isVisible('#lastReplay'), 'kept for this tab');
  const fresh = await browser.newContext();
  const p3 = await fresh.newPage(); await p3.goto(BASE + 'games/wayblocker/index.html'); await p3.click('[data-play]');
  const f3 = await (await p3.waitForSelector('[data-player] iframe')).contentFrame(); await f3.waitForFunction(() => !!window.GLDebug);
  assert.ok(await f3.isHidden('#lastReplay'), 'a new session starts without a replay');
  assert.strictEqual(await f3.evaluate(() => localStorage.getItem('gl_wayblocker_replay')), null, 'never in permanent storage');
  // the downloaded file opens again from the menu
  await f3.setInputFiles('#replayFile', await dl1.path());
  await f3.waitForFunction(() => GLDebug.state().mode === 'replay');
  await fresh.close();
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});

test('replay file: a tampered file with an illegal move is refused', async () => {
  const { ctx, f } = await open();
  const bad = { format: 'wayblocker-replay', v: 1, size: 7, actions: [{ type: 'move', to: 0 }], winner: null };
  await f.setInputFiles('#replayFile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  await f.waitForFunction(() => /valid Wayblocker replay/.test(document.getElementById('record').textContent));
  assert.strictEqual((await st(f)).mode, 'menu');
  await ctx.close();
});

for (const lvl of ['easy', 'normal', 'hard', 'expert']) {
  test(`AI ${lvl}: a full game ends with a result and the right status`, async () => {
    const { ctx, f, problems } = await open();
    await start(f, lvl, 7);
    for (let i = 0; i < 120; i++) {
      await waitHuman(f);
      if ((await st(f)).mode !== 'play') break;
      const to = await f.evaluate(() => { let best = null; document.querySelectorAll('.cell.target').forEach(c => { if (!best || +c.dataset.i < +best.dataset.i) best = c; }); return best ? +best.dataset.i : -1; });
      if (to < 0) break;
      await f.click(`.cell[data-i="${to}"]`);
    }
    await f.waitForSelector('#result:not([hidden])', { timeout: 15000 });
    assert.match(await f.textContent('#result-title'), /win|Draw/i);
    assert.ok(/Game over|Draw/.test(await f.textContent('#turn')));
    assert.deepStrictEqual(problems, []);
    await ctx.close();
  });
}

test('PF-03: after Share, Restart and Fullscreen the keyboard still drives the game and the page does not scroll', async () => {
  const { ctx, page, f, problems } = await open();
  await start(f, 'human', 7);
  for (let sel of ['[data-share]', '[data-restart]', '[data-fullscreen]', 'exit-fullscreen']) {
    // leaving fullscreen: the ✕ button in pseudo-fullscreen (it covers the page), else the Fullscreen button again
    if (sel === 'exit-fullscreen') sel = (await page.isVisible('[data-exit-fs]')) ? '[data-exit-fs]' : '[data-fullscreen]';
    if (!(await page.$(sel))) continue;
    await page.click(sel); await page.waitForTimeout(250);
    const y0 = await page.evaluate(() => scrollY);
    const s0 = await st(f);
    await page.keyboard.press(s0.turn === 0 ? 'KeyW' : 'ArrowDown');   // the key of whoever's turn it is
    assert.strictEqual((await st(f)).actions, s0.actions + 1, 'key reached the game after ' + sel);
    await page.keyboard.press('ArrowDown');                             // arrow keys scrolled the site in PF-03
    assert.strictEqual(await page.evaluate(() => scrollY), y0, 'page did not scroll after ' + sel);
  }
  assert.deepStrictEqual(problems.filter(p => !/share|clipboard/i.test(p)), []);
  await ctx.close();
});

/** Drag a tray piece and drop it on a grid point, like a player with a mouse. */
async function dragPiece(page, f, sel, r, c) {
  const fr = await (await page.$('iframe')).boundingBox();
  const pb = await f.$eval(sel, e => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  const tgt = await f.evaluate(([r, c]) => {
    const n = GLDebug.core().size, cs = document.querySelectorAll('.cell'), a = cs[r * n + c].getBoundingClientRect(), d = cs[(r + 1) * n + c + 1].getBoundingClientRect();
    return { x: (a.right + d.left) / 2, y: (a.bottom + d.top) / 2 };
  }, [r, c]);
  await page.mouse.move(fr.x + pb.x, fr.y + pb.y);
  await page.mouse.down();
  await page.mouse.move(fr.x + (pb.x + tgt.x) / 2, fr.y + (pb.y + tgt.y) / 2, { steps: 4 });
  await page.mouse.move(fr.x + tgt.x, fr.y + tgt.y, { steps: 4 });
  await page.mouse.up();
}

test('tray drag-and-drop: drop a wall, then erase it with an eraser; erased walls are not refunded; only 2 erasers', async () => {
  const { ctx, page, f, problems } = await open();
  await start(f, 'human', 7);
  assert.deepStrictEqual((await st(f)).erasers, [2, 2]);
  assert.strictEqual(await f.$eval('#pieceE', b => b.disabled), false, 'eraser looks available from the start');
  assert.match(await f.getAttribute('#pieceE', 'aria-label'), /Usable once a wall is on the board/, 'but it says when it can be used');
  await f.click('#pieceE');
  assert.match(await f.textContent('#msg'), /no walls on the board yet/);
  assert.strictEqual((await st(f)).forge, false, 'nothing armed');
  await dragPiece(page, f, '#pieceH', 2, 1);                          // Cyan drags a horizontal wall
  let s = await st(f), core = await f.evaluate(() => GLDebug.core());
  assert.strictEqual(core.hw[2 * 6 + 1], 1, 'dropped where it was released');
  assert.deepStrictEqual(s.stock, [6, 7]);
  await dragPiece(page, f, '#pieceV', 4, 3);                          // Magenta drags a vertical wall
  core = await f.evaluate(() => GLDebug.core());
  assert.strictEqual(core.vw[4 * 6 + 3], 2);
  // Cyan erases Magenta's wall; Magenta erases Cyan's wall
  assert.strictEqual(await f.textContent('#erasersLeft'), '2');
  await dragPiece(page, f, '#pieceE', 4, 3);
  core = await f.evaluate(() => GLDebug.core()); s = await st(f);
  assert.strictEqual(core.vw[4 * 6 + 3], 0, 'rival wall erased');
  assert.deepStrictEqual(s.erasers, [1, 2]);
  assert.deepStrictEqual(s.stock, [6, 6], 'erasing gives nobody a wall back');
  assert.match(await f.textContent('#msg'), /erased a wall/);
  await dragPiece(page, f, '#pieceE', 2, 1);
  core = await f.evaluate(() => GLDebug.core()); s = await st(f);
  assert.strictEqual(core.hw[2 * 6 + 1], 0);
  assert.deepStrictEqual(s.erasers, [1, 1]);
  assert.deepStrictEqual(s.stock, [6, 6], '2 placed, 2 erased: still 6 each, not refunded');
  // tap-to-pick also works: Cyan places, Magenta places, Cyan uses the last eraser by tapping the piece then the wall
  await placeWall(f, 'h', 0, 0); await placeWall(f, 'h', 5, 4);
  await f.click('#pieceE');
  assert.strictEqual((await st(f)).erasing, true);
  const pos = await f.evaluate(() => { const cs = document.querySelectorAll('.cell'), b = document.getElementById('cells').getBoundingClientRect(), a = cs[5 * 7 + 4].getBoundingClientRect(), d = cs[6 * 7 + 5].getBoundingClientRect(); return { x: (a.right + d.left) / 2 - b.left, y: (a.bottom + d.top) / 2 - b.top }; });
  await f.locator('#cells').click({ position: pos });
  s = await st(f);
  assert.deepStrictEqual(s.erasers, [0, 1]);
  assert.ok(await f.$eval('#pieceE', b => b.disabled) === false, 'Magenta still has one');
  await f.press('#board', 'ArrowDown');
  assert.ok(await f.$eval('#pieceE', b => b.disabled), 'Cyan has no erasers left: piece disabled');
  await f.press('#board', 'KeyE');
  assert.match(await f.textContent('#msg'), /No erasers left/);
  assert.deepStrictEqual(problems, []);
  await ctx.close();
});
