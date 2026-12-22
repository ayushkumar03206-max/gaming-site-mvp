// Render the cover (thumbnail) of every published game from the game itself.
// Each game runs its own code; we only arrange a lively position, freeze it and photograph it.
// Usage: node tools/make-covers.js <base url of a local build> [slug ...]   -> writes <source_dir>/cover.webp (960x600)
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const games = require('../data/games.json').games.filter(g => g.status === 'published');
const W = 960, H = 600;

// setup: runs inside the game's own closure (after its start button). clip: [x, y, width] in CSS px, height = width * 0.625.
// stage: photograph this element and show it tilted on a blurred backdrop (for square boards).
const PORTRAIT = { width: 600, height: 900 }, WIDE = { width: 800, height: 500 };
const SCENES = {
  'brick-breaker': { vp: PORTRAIT, clip: '[OX, OY + 83 * S, 100 * S]', setup: `
    g = B.createGame({ level: 6 }); g.bricks.forEach(b => { b.y += 70; }); g.bricks = g.bricks.filter((b, i) => ![9, 22, 23, 31, 36, 37].includes(i));
    g.paddle.x = 58; g.paddle.w = 26; g.fx.wide = 0;
    g.balls = [[66, 127], [30, 124], [49, 119]].map(p => ({ x: p[0], y: p[1], vx: 30, vy: -60, r: B.BALL_R || 1.6, stuck: false }));
    g.drops = [{ type: 'multi', x: 18, y: 128 }, { type: 'life', x: 84, y: 124 }];
    trails = []; [[66, 127, 1], [30, 124, -1], [49, 119, 1]].forEach(p => { for (let i = 1; i < 9; i++) trails.push({ x: p[0] - p[2] * i * 1.1, y: p[1] + i * 1.3, r: 1.6, age: i * 0.016 }); });
    particles = []; for (let i = 0; i < 34; i++) { const a = i * 2.4, d = 2 + (i % 7) * 1.1; particles.push({ x: 49 + Math.cos(a) * d, y: 113 + Math.sin(a) * d, vx: 0, vy: 0, s: 0.9, age: 0.1, life: 1, c: ['#ffd23f', '#ff7a3d', '#ff5d8f'][i % 3] }); }` },
  'bubble-shooter': { vp: PORTRAIT, clip: '[OX, OY + (B.SHOOTER.y - 57.8) * S, 100 * S]', setup: `
    g = B.createGame({ level: 3 }); g.ceil = 9; for (let r = 0; r < 4; r++) for (let c = 0; c < g.grid[0].length; c++) g.grid[r][c] = (Math.floor((c + r * 0.5) / 2) + r) % 5;
    for (let r = 4; r < g.grid.length; r++) g.grid[r] = g.grid[r].map(() => null);
    g.grid[3][4] = g.grid[3][5] = null; g.current = 0; g.next = 3; angle = 0.42;` },
  'car-parking': { vp: PORTRAIT, clip: '[OX + 23 * S, OY + 47 * S, 57 * S]', setup: `begin(0); g.time = 6;
    const ob = (x, y, a) => ({ x, y, w: 5.2, h: 9.6, a, parked: true });
    g.def = Object.assign({}, g.def, { obstacles: [ob(29, 55, 0), ob(38, 55, 0), ob(56, 55, 0), ob(65, 55, 0), ob(74, 55, 0), ob(29, 79, 0), ob(74, 79, 0), ob(65, 79, 0)] });
    g.bay = Object.assign({}, g.bay, { x: 47, y: 55, a: 0 }); lotKey = ''; Object.assign(g.car, { x: 49.5, y: 70, a: -0.32, steer: -0.35 });` },
  'fruit-slice': { vp: WIDE, setup: `
    const K2 = F.KINDS, u = 5; g.time = 41; g.score = 120; g.items = []; g.halves = [];
    const put = (k, x, y, r, rot) => g.items.push({ id: ++g.uid, bomb: false, kind: K2[k], x, y, r, vx: 0, vy: 0, rot, vr: 0, delay: 0 });
    put(0, 175, 165, 74, 0.4); put(1, 640, 150, 62, 0.2); put(4, 330, 385, 46, 0.5); put(5, 480, 95, 44, 0.2); put(3, 90, 385, 50, 0.3);
    g.items.push({ id: ++g.uid, bomb: true, kind: null, x: 700, y: 380, r: 48, vx: 0, vy: 0, rot: 0.3, vr: 0, delay: 0 });
    [[2, 400, 250, 70]].forEach(q => [-1, 1].forEach(s => g.halves.push({ x: q[1], y: q[2], r: q[3], kind: K2[q[0]], side: s, ang: -0.45, rot: 0, age: 0.16, vx: 0, vy: 0 })));
    drops = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 60 + (i % 6) * 13; drops.push({ x: 400 + Math.cos(a) * d * 1.3, y: 250 + Math.sin(a) * d, r: 3 + i % 5, c: i % 2 ? '#fff1c9' : '#ff5a6e', age: 0.1, vx: 0, vy: 0 }); }
    trail = []; for (let i = 0; i <= 16; i++) trail.push({ x: 190 + i * 27, y: 352 - i * 13, age: 0.17 * (1 - i / 16) });` },
  'highway-rush': { vp: { width: 560, height: 900 }, clip: '[0, view.H - 372, 560]', setup: `
    run.x = 1; run.time = 20; run.dist = 420; floats = [];
    run.traffic = [{ lane: 0, y: 0.45, hue: 1 }, { lane: 2, y: 0.2, hue: 3 }, { lane: 3, y: 0.55, hue: 4 }].map(c => Object.assign({ passed: false }, c));
    run.pickups = [{ lane: 1, y: 1.0 }, { lane: 3, y: -0.5 }]; $('pad').hidden = true;` },
  'rush-arena': { vp: WIDE, clip: '[170, 85, 480]', setup: `
    run.t = 40; run.level = 3; run.player.x = run.w * 0.5; run.player.y = run.h * 0.6; run.things = []; trail = [];
    [[38, 25, 26], [92, 21, 24], [66, 37, 18], [106, 46, 22], [36, 57, 18]].forEach(b => run.things.push({ k: 'bar', x: b[0], y: b[1], w: b[2], h: 2.6, vy: 20 }));
    [[52, 45], [108, 64], [84, 29]].forEach(s => run.things.push({ k: 'shard', x: s[0], y: s[1], vx: 20, vy: 4, r: 2.6, a: 0.6, va: 3 }));
    [[98, 56], [58, 67]].forEach(s => run.things.push({ k: 'core', x: s[0], y: s[1], vy: 14, r: 1.8, a: 0 }));
    run.things.push({ k: 'laser', horiz: true, pos: 73, warn: 0.5, life: 0.95, age: 0.6, th: 2.2 });` },
  'snake-arena': { vp: { width: 700, height: 900 }, clip: '[ox + 3 * cell, oy + 4.5 * cell, 15.5 * cell]', setup: `
    const p = []; const add = (x, y) => p.push({ x, y });
    for (let y = 8; y <= 9; y++) add(13, y); for (let x = 12; x >= 5; x--) add(x, 9); for (let y = 10; y <= 13; y++) add(5, y); for (let x = 6; x <= 16; x++) add(x, 13); for (let y = 12; y >= 6; y--) add(16, y); 
    g.body = p; g.dir = 'up'; g.food = { x: 13, y: 5 }; g.bonus = { x: 9, y: 11, ttl: 40 }; prevBody = null; acc = 0; $('pad').hidden = true;` },
  'space-shooter': { vp: PORTRAIT, clip: '[OX, OY + (L.H - 64) * S, 100 * S]', setup: `
    const y0 = L.H - 64; g.wave = 5; g.weapon = 'spread'; g.wlevel = 3; g.waveDelay = 9; banner = null; g.ship.x = 42; g.ship.y = y0 + 54;
    g.boss = { x: 54, y: y0 + 14, ty: y0 + 14, hp: 90, maxHp: 130, r: 11, t: 1, fire: 1, phase: 0 };
    g.enemies = [['drone', 14, 12], ['zig', 26, 26], ['tank', 88, 14], ['drone', 76, 31], ['zig', 90, 36]].map((e, i) => ({ type: e[0], x: e[1], y: y0 + e[2], hp: 3, r: L.ENEMY && L.ENEMY[e[0]] ? L.ENEMY[e[0]].r : 4, vy: 0, phase: i, fire: 9 }));
    g.bullets = []; for (let k = 0; k < 4; k++) for (let i = -3; i <= 3; i++) g.bullets.push({ x: 42 + i * (2 + k * 2.4), y: y0 + 46 - k * 8 + Math.abs(i), vx: i * 12, vy: -90, dmg: 1, hit: [] });
    g.ebullets = [[34, 33], [58, 36], [66, 48], [22, 46]].map(b => ({ x: b[0], y: y0 + b[1], vx: 0, vy: 20, r: 1.3 })); fx = []; boom(27, y0 + 27, '#ffd23f', 24); boom(76, y0 + 31, '#ff7a3d', 22); fx.forEach(f => { f.x += f.vx * 0.12; f.y += f.vy * 0.12; });` },
  'gummy-grid': { vp: { width: 640, height: 900 }, clip: '[OX, OY + 0.5 * S, 8 * S]', setup: `
    const rows = ['04213504', '31520413', '25304152', '40132540', '13250431', '52413025', '04152304', '31024153'];
    g.jelly = null; g.grid = rows.join('').split('').map((c, i) => ({ id: 1000 + i, c: +c, s: null }));
    [[11, 'row'], [20, 'bomb'], [37, 'col'], [33, 'bomb'], [14, 'col']].forEach(q => { g.grid[q[0]].s = q[1]; }); [27, 43].forEach(i => { g.grid[i].c = -1; g.grid[i].s = 'rainbow'; });
    shown.grid = g.grid.slice(); shown.jelly = null; pieces = {}; fx = [{ text: '+240', x: 5.6, y: 1.9, age: 0, life: 1 }]; snap();` },
  'tower-builder': { vp: WIDE, setup: `
    for (let i = 0; i < 15; i++) { g.moving.x = g.floors[g.floors.length - 1].x + [0, 0, 2.6, 0, 0, 0, -2.4, 0, 0, 2, 0, 0, 0, -1.8, 0][i]; T.drop(g); }
    cam = T.height(g) - 3.6; const top = g.floors[g.floors.length - 1]; g.moving.x = top.x + top.w * 0.55; falling = []; flashes = [];` },
  'chess': { vp: { width: 760, height: 900 }, stage: '#board', setup: `g = C.newGame('r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8'); render();` },
  'tic-tac-toe': { vp: { width: 600, height: 800 }, stage: '#board', setup: `g.board = ['X', 'O', 'O', null, 'X', 'O', null, null, 'X']; g.winner = 'X'; g.line = [0, 4, 8]; render();` },
  'tile-fusion': { vp: { width: 600, height: 800 }, stage: '#board', setup: `g.grid = [2048, 512, 128, 16, 256, 64, 32, 8, 64, 16, 4, 2, 8, 2, 0, 4]; render();` },
  'chroma-shift': { vp: { width: 600, height: 850 }, stage: '#board', start: false, setup: `startLevel(16);` },
  'memory-match': { vp: { width: 620, height: 800 }, stage: '#board', setup: `
    const by = {}; g.cards.forEach((c, i) => { (by[c.pair] = by[c.pair] || []).push(i); }); [0, 1, 2].forEach(p => by[p].forEach(i => { g.cards[i].state = 'up'; })); g.cards[by[3][0]].state = 'up'; render();` },
  'wayblocker': { vp: { width: 600, height: 900 }, stage: '#board', setup: `
    const s = Core.createState({ size: 7 }); const a = (r, c) => r * 6 + c; s.pawns = [4 * 7 + 2, 2 * 7 + 4]; s.hw[a(1, 3)] = 1; s.hw[a(3, 1)] = 2; s.hw[a(3, 3)] = 2; s.vw[a(4, 4)] = 2; s.vw[a(2, 2)] = 1; s.vw[a(0, 1)] = 1; s.hw[a(5, 1)] = 2;
    startWith(s);` }
};

(async () => {
  const [base, ...only] = process.argv.slice(2);
  if (!base) { console.error('usage: node tools/make-covers.js <base url> [slug ...]'); process.exit(1); }
  const b = await chromium.launch({ channel: 'chrome' });
  let failed = 0;
  for (const game of games) {
    const sc = SCENES[game.slug];
    if (!sc || (only.length && !only.includes(game.slug))) continue;
    const ctx = await b.newContext({ viewport: sc.vp, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log(game.slug, 'page error:', e.message));
    await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => (window.__freeze ? 0 : raf(t => { if (!window.__freeze) f(t); })); });
    // give this tool (only) access to the game's closure
    await p.route(/\/game\.js(\?.*)?$/, async r => {
      const res = await r.fetch(); const js = await res.text(); const at = js.lastIndexOf('})();');
      await r.fulfill({ response: res, body: js.slice(0, at) + ';window.__in = function (code) { return eval(code); };\n' + js.slice(at) });
    });
    try {
      await p.goto(base.replace(/\/$/, '') + '/' + game.entry.replace(/^\//, ''), { waitUntil: 'load' });
      await p.waitForFunction(() => window.__in);
      if (sc.start !== false) { const btn = p.locator('[data-start]:visible, #start:visible, #playBtn:visible, .big:visible').first(); await btn.click(); await p.waitForTimeout(150); }
      // for canvas scenes: freeze before arranging and draw once, so the game never steps the arranged position
      await p.evaluate(([code, still]) => { if (still) window.__freeze = true; window.__in('(function () {' + code + '\n})()'); if (still) window.__in('draw(performance.now())'); }, [sc.setup, !sc.stage]);
      let img;
      if (sc.stage) {
        await p.waitForTimeout(900);
        img = 'data:image/png;base64,' + (await p.locator(sc.stage).first().screenshot()).toString('base64');
      } else {
        await p.addStyleTag({ content: '#hud,.hud,#pad,.pad,button{visibility:hidden!important}' });
        const [x, y, w] = sc.clip ? await p.evaluate(c => window.__in(c), sc.clip) : [0, 0, sc.vp.width];
        const cx = Math.max(0, x), cy = Math.max(0, y), cw = Math.min(w, sc.vp.width - cx), ch = Math.min(cw * H / W, sc.vp.height - cy);
        img = 'data:image/png;base64,' + (await p.screenshot({ clip: { x: cx, y: cy, width: cw, height: ch } })).toString('base64');
      }
      const s = await ctx.browser().newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      await s.setContent(sc.stage
        ? `<body style="margin:0;overflow:hidden;background:#0b0d1a"><div style="position:absolute;inset:-60px;background:url('${img}') center/cover;filter:blur(38px) brightness(.5) saturate(1.5)"></div>
           <div style="position:absolute;inset:0;display:grid;place-items:center;perspective:1500px"><img src="${img}" style="height:570px;border-radius:26px;transform:rotateX(22deg) rotateZ(-7deg) scale(1.04);box-shadow:0 40px 80px rgba(0,0,0,.65),0 0 0 2px rgba(255,255,255,.08)"></div></body>`
        : `<body style="margin:0;overflow:hidden"><img src="${img}" style="width:${W}px;height:${H}px;object-fit:cover;display:block"><div style="position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(0,0,0,.35)"></div></body>`);
      await s.waitForTimeout(120);
      const shot = (await s.screenshot()).toString('base64');
      const webp = await s.evaluate(async d => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.82).split(',')[1]; }, shot);
      const out = path.join(ROOT, game.source_dir, 'cover.webp');
      fs.writeFileSync(out, Buffer.from(webp, 'base64')); await s.close();
      console.log(game.slug, Math.round(fs.statSync(out).size / 1024) + ' KB');
    } catch (e) { failed++; console.log('FAILED', game.slug, e.message.split('\n')[0]); }
    await ctx.close();
  }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
