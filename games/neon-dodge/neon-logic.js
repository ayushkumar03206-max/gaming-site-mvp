/* RUSH ARENA (formerly Neon Dodge): the whole simulation, no DOM, so it can be tested and measured in Node.
 *
 * Units: positions and sizes are in "u" = 1% of the arena's short side, so the arena is w x h u (e.g. 160 x 100
 * on a 16:10 screen). The renderer multiplies by pixels-per-u. Because the world is in u, a window resize only
 * has to rescale positions (resize()); sizes and speeds stay the same and collisions stay exact.
 *
 * Rules kept from Neon Dodge: one hit ends the run; pink bars fall from the top; orange shards fly in from level 2
 * (15 s); lasers with a flashing warning from level 3 (30 s); 10 points per second + 50 per energy core; a new
 * level every 15 s.
 * Corrections (2026-11-30, see docs/RUSH_ARENA_REPORT.md):
 *  - keyboard diagonal movement is normalised (it was ~1.41x faster than straight movement);
 *  - bars can cover the left/right edges as often as the middle, and shards can reach the lower arena, so the
 *    bottom corners are no longer a safe spot (measured with tools/rush-corners.js);
 *  - bar speed is capped (it grew without limit) and the laser warning never drops below 0.75 s.
 */
(function (root) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /* Circle (cx,cy,r) vs axis-aligned rect (x,y,w,h). */
  function circleRect(cx, cy, r, x, y, w, h) {
    var nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h);
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }
  function circleCircle(ax, ay, ar, bx, by, br) {
    var dx = ax - bx, dy = ay - by, rr = ar + br;
    return dx * dx + dy * dy < rr * rr;
  }
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  var BAR_SPEED_MAX = 92;   // u/s, reached at level 12 (~2:45); was unbounded
  var LASER_WARN_MIN = 0.75; // s; was 0.65
  var PLAYER_SPEED = 62;    // u/s with the keyboard, in any direction
  var CORE_BONUS = 50;

  /* Difficulty curve. t = seconds survived. */
  function difficulty(t) {
    var level = 1 + Math.floor(t / 15);
    return {
      level: level,
      barEvery: Math.max(0.2, 0.95 - 0.075 * (level - 1)),   // seconds between bars
      barSpeed: Math.min(BAR_SPEED_MAX, 26 + 6 * (level - 1)), // u per second
      shards: level >= 2,
      shardEvery: Math.max(0.9, 3.2 - 0.3 * (level - 2)),
      lasers: level >= 3,
      laserEvery: Math.max(1.6, 5.5 - 0.45 * (level - 3)),
      laserWarn: Math.max(LASER_WARN_MIN, 1.2 - 0.05 * (level - 3)),
      coreEvery: 4.5
    };
  }
  function score(t, bonus) { return Math.floor(t * 10) + (bonus | 0); }

  /** A new run. opts: {w, h} arena size in u, rng or seed, legacy (true = the old Neon Dodge spawning, for comparisons). */
  function createRun(opts) {
    opts = opts || {};
    var w = opts.w || 160, h = opts.h || 100;
    return {
      w: w, h: h, t: 0, bonus: 0, cores: 0, level: 1, over: false, crashedBy: null, legacy: !!opts.legacy,
      rng: opts.rng || (opts.seed != null ? mulberry(opts.seed) : Math.random),
      player: { x: w / 2, y: h * 0.75, vx: 0, vy: 0, r: 2.4 },
      things: [], timers: { bar: 0.6, shard: 2, laser: 3, core: 2.5 }
    };
  }
  function rnd(s, a, b) { return a + s.rng() * (b - a); }

  function spawnBar(s, d) {
    var w = rnd(s, 12, 30), x;
    // legacy: start in [-0.3w, W-0.7w], so a point at the left/right edge was covered ~30% as often as the middle.
    // now: start in [-w, W]: every x across the arena is covered equally often.
    x = s.legacy ? rnd(s, -w * 0.3, s.w - w * 0.7) : rnd(s, -w, s.w);
    s.things.push({ k: 'bar', x: x, y: -4, w: w, h: 2.6, vy: d.barSpeed * rnd(s, 0.85, 1.15) });
  }
  function barInterval(s, d) {
    // the wider spawn range spreads the same number of bars over more space; spawn a little more often so the
    // middle of the arena keeps the old density and the edges catch up
    return s.legacy ? d.barEvery : d.barEvery * (s.w - 0.4 * 21) / (s.w + 21);
  }
  function spawnShard(s, d) {
    var left = s.rng() < 0.5, sp = d.barSpeed * 0.9;
    var y = s.legacy ? rnd(s, 0.1, 0.7) * s.h : rnd(s, 0.08, 0.92) * s.h;  // legacy never started in the lower 30 %
    s.things.push({ k: 'shard', x: left ? -4 : s.w + 4, y: y, vx: left ? sp : -sp, vy: rnd(s, -0.2, 0.35) * sp * (s.legacy ? 1 : 0.6), r: 2.6, a: 0, va: rnd(s, 3, 6) });
  }
  function spawnLaser(s, d) {
    var horiz = s.rng() < 0.6, p = s.player;
    // aimed near the player so lasers matter, never exactly on them
    var pos = horiz ? clamp(p.y + rnd(s, -18, 18), 4, s.h - 4) : clamp(p.x + rnd(s, -18, 18), 4, s.w - 4);
    s.things.push({ k: 'laser', horiz: horiz, pos: pos, warn: d.laserWarn, life: d.laserWarn + 0.45, age: 0, th: 2.2 });
  }
  function spawnCore(s) { s.things.push({ k: 'core', x: rnd(s, 0.1, 0.9) * s.w, y: -3, vy: 14, r: 1.8, a: 0 }); }

  /**
   * Advance the run by dt seconds. inp: {ax, ay} keyboard direction (-1..1 each) or {tx, ty} a drag target in u.
   * Returns events: {type:'level', level} | {type:'core', x, y} | {type:'laserWarn'} | {type:'crash', by}.
   */
  function step(s, dt, inp) {
    var ev = [];
    if (s.over || !(dt > 0)) return ev;   // no time passes on a zero/negative step
    inp = inp || {};
    var d = difficulty(s.t);
    s.t += dt;
    var lv = difficulty(s.t).level;
    if (lv !== s.level) { s.level = lv; ev.push({ type: 'level', level: lv }); }
    var p = s.player;
    if (inp.tx != null) {
      p.x += (inp.tx - p.x) * Math.min(1, dt * 18);
      p.y += (inp.ty - p.y) * Math.min(1, dt * 18);
      p.vx = p.vy = 0;
    } else {
      var ax = inp.ax || 0, ay = inp.ay || 0, len = Math.sqrt(ax * ax + ay * ay);
      if (len > 1) { ax /= len; ay /= len; }               // same speed in every direction
      p.vx += (ax * PLAYER_SPEED - p.vx) * Math.min(1, dt * 12);
      p.vy += (ay * PLAYER_SPEED - p.vy) * Math.min(1, dt * 12);
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    p.x = clamp(p.x, p.r, s.w - p.r);
    p.y = clamp(p.y, p.r, s.h - p.r);

    var T = s.timers;
    T.bar -= dt; if (T.bar <= 0) { spawnBar(s, d); T.bar = barInterval(s, d) * rnd(s, 0.7, 1.3); }
    if (d.shards) { T.shard -= dt; if (T.shard <= 0) { spawnShard(s, d); T.shard = d.shardEvery * rnd(s, 0.7, 1.3); } }
    if (d.lasers) { T.laser -= dt; if (T.laser <= 0) { spawnLaser(s, d); ev.push({ type: 'laserWarn' }); T.laser = d.laserEvery * rnd(s, 0.8, 1.2); } }
    T.core -= dt; if (T.core <= 0) { spawnCore(s); T.core = d.coreEvery * rnd(s, 0.8, 1.3); }

    var hitR = p.r * 0.82; // slightly forgiving hitbox (unchanged)
    for (var i = s.things.length - 1; i >= 0; i--) {
      var o = s.things[i], dead = false;
      if (o.k === 'bar') {
        o.y += o.vy * dt; dead = o.y > s.h + 10;
        if (circleRect(p.x, p.y, hitR, o.x, o.y, o.w, o.h)) return crash(s, ev, 'bar');
      } else if (o.k === 'shard') {
        o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
        dead = o.x < -10 || o.x > s.w + 10 || o.y > s.h + 10 || o.y < -10;
        if (circleCircle(p.x, p.y, hitR, o.x, o.y, o.r * 0.85)) return crash(s, ev, 'shard');
      } else if (o.k === 'laser') {
        o.age += dt; dead = o.age >= o.life;
        if (o.age >= o.warn) {
          var dd = o.horiz ? Math.abs(p.y - o.pos) : Math.abs(p.x - o.pos);
          if (dd < o.th / 2 + hitR) return crash(s, ev, 'laser');
        }
      } else if (o.k === 'core') {
        o.y += o.vy * dt; o.a += dt * 4; dead = o.y > s.h + 5;
        if (circleCircle(p.x, p.y, p.r * 1.3, o.x, o.y, o.r)) { s.bonus += CORE_BONUS; s.cores++; ev.push({ type: 'core', x: o.x, y: o.y }); dead = true; }
      }
      if (dead) s.things.splice(i, 1);
    }
    return ev;
  }
  function crash(s, ev, by) { s.over = true; s.crashedBy = by; ev.push({ type: 'crash', by: by }); return ev; }

  /** The arena changed size (window resize, rotation, fullscreen): keep every object at the same relative place. */
  function resize(s, w, h) {
    if (!(w > 0 && h > 0) || (w === s.w && h === s.h)) return;
    var sx = w / s.w, sy = h / s.h;
    s.player.x *= sx; s.player.y *= sy;
    s.things.forEach(function (o) {
      if (o.k === 'laser') o.pos *= o.horiz ? sy : sx;
      else { o.x *= sx; o.y *= sy; }
    });
    s.w = w; s.h = h;
    s.player.x = clamp(s.player.x, s.player.r, w - s.player.r);
    s.player.y = clamp(s.player.y, s.player.r, h - s.player.r);
  }

  var api = {
    clamp: clamp, circleRect: circleRect, circleCircle: circleCircle, difficulty: difficulty, score: score, mulberry: mulberry,
    createRun: createRun, step: step, resize: resize,
    PLAYER_SPEED: PLAYER_SPEED, BAR_SPEED_MAX: BAR_SPEED_MAX, LASER_WARN_MIN: LASER_WARN_MIN, CORE_BONUS: CORE_BONUS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NeonLogic = api;
})(typeof self !== 'undefined' ? self : this);
