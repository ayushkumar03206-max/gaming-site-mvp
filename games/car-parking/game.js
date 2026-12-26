/* Bay Boss: top-down parking with steering physics, 9 levels in 3 difficulties. Solo, or 2-4 players
 * taking turns on the same level (fastest clean park wins). Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, P = window.ParkingLogic, $ = K.$;
  K.init('Bay Boss');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !P) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, S = 1, OX = 0, OY = 0;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var top = 52, bottom = K.isTouch ? 96 : 8;
    S = Math.min(view.W / P.W, (view.H - top - bottom) / P.H);
    OX = (view.W - P.W * S) / 2; OY = top + (view.H - top - bottom - P.H * S) / 2;
  }
  var mode = 'title', g = null, keys = {}, hold = {}, levelIdx = 0;
  var progress = K.load('gl_parking_stars', {}); // {levelIndex: stars}
  var screens = K.screens(['title', 'paused', 'result']);
  var pick = K.party.picker($('partyPick'), 'gl_parking_players', 4, syncParty), players = 1, cur = 0, runs = [];
  function syncParty() { $('partyHint').hidden = pick.get() === 1; }
  function carColor() { return players > 1 ? K.party.COLORS[cur] : '#ffb020'; }

  function buildLevelList() {
    var wrap = $('levels'); wrap.innerHTML = '';
    ['easy', 'medium', 'hard'].forEach(function (d) {
      var grp = document.createElement('div'); grp.className = 'lvgrp';
      grp.innerHTML = '<p class="label">' + d + '</p>';
      var row = document.createElement('div'); row.className = 'lvrow';
      P.LEVELS.forEach(function (L, i) {
        if (L.diff !== d) return;
        var b = document.createElement('button'); b.type = 'button'; b.className = 'lv';
        var st = progress[i] || 0;
        b.innerHTML = '<b>' + (i + 1) + '</b><span>' + L.name + '</span><i aria-hidden="true">' + '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st) + '</i>';
        b.setAttribute('aria-label', 'Level ' + (i + 1) + ', ' + L.name + ', ' + d + ', ' + st + ' of 3 stars');
        if (i === 0) b.setAttribute('data-start', '');
        b.addEventListener('click', function () { start(i); });
        row.appendChild(b);
      });
      grp.appendChild(row); wrap.appendChild(grp);
    });
  }

  /** From the level list: a fresh solo run, or a fresh party round on level i. */
  function start(i) { players = pick.get(); cur = 0; runs = []; begin(i); }
  function begin(i) {
    levelIdx = i; g = P.createGame(i); K.party.hide(); keys = {}; hold.left = hold.right = hold.gas = hold.rev = false;
    mode = 'play'; screens.show(null); $('hud').hidden = false; $('pad').hidden = false;
    $('hLevel').textContent = (i + 1) + ' · ' + g.def.name; $('hPar').textContent = g.def.par + 's';
    last = performance.now(); try { canvas.focus(); } catch (e) { /* ignore */ }
    var t = $('hTurn'); t.hidden = players === 1;
    if (players > 1) { t.textContent = 'P' + (cur + 1); t.style.background = carColor(); }
    $('restartBtn').hidden = players > 1; // in a party round every player gets one attempt
    K.announce((players > 1 ? 'Player ' + (cur + 1) + '. ' : '') + 'Level ' + (i + 1) + ': ' + g.def.name + '. Park inside the green bay and stop.');
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; keys = {}; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function toTitle() { mode = 'title'; g = null; $('hud').hidden = true; $('pad').hidden = true; buildLevelList(); screens.show('title'); }
  function partyResult(ok) {
    mode = 'result'; $('pad').hidden = true;
    runs[cur] = { ok: ok, time: g.time };
    K.sound.play(ok ? 'win' : 'boom');
    var line = 'Player ' + (cur + 1) + (ok ? ' parked in ' + g.time.toFixed(1) + 's' : ' crashed');
    setTimeout(function () {
      if (mode !== 'result') return;
      if (cur < players - 1) {
        K.party.handoff({ title: ok ? 'Parked!' : 'Crashed!', lines: [line], player: cur + 1, onGo: function () { cur++; begin(levelIdx); } });
        return;
      }
      var rows = P.partyRank(runs), top = rows.filter(function (r) { return r.place === 1 && r.ok; });
      K.party.results({
        title: !top.length ? 'Everyone crashed!' : top.length > 1 ? top.map(function (r) { return 'P' + (r.player + 1); }).join(' & ') + ' tie!' : 'Player ' + (top[0].player + 1) + ' wins!',
        rows: rows.map(function (r) { return { player: r.player, place: r.place, value: r.ok ? r.time.toFixed(1) + 's' : 'Crashed' }; }),
        again: 'Same level again', onAgain: function () { start(levelIdx); },
        back: 'Level select', onBack: toTitle
      });
    }, ok ? 300 : 700);
  }
  function result(ok) {
    var cx = OX + g.car.x * S, cy = OY + g.car.y * S;
    if (ok) K.fx.burst(cx, cy, { n: 24, color: '#5cf09c', size: 1.6 }); else { K.fx.burst(cx, cy, { n: 26, color: '#ff8a3d', size: 1.5 }); K.fx.text(cx, cy, 'CRASH!', { size: 40, color: '#ff8fa5' }); K.fx.shake(1.8); }
    if (players > 1) return partyResult(ok);
    mode = 'result'; $('pad').hidden = true;
    if (ok) {
      var st = P.stars(g); if (!progress[levelIdx] || st > progress[levelIdx]) { progress[levelIdx] = st; K.save('gl_parking_stars', progress); }
      $('resTitle').textContent = 'Parked!'; $('resStars').textContent = '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st);
      $('resMsg').textContent = 'Time ' + g.time.toFixed(1) + 's (par ' + g.def.par + 's) · ' + P.score(g) + ' points';
      $('nextBtn').hidden = levelIdx >= P.LEVELS.length - 1; K.sound.play('win');
    } else {
      $('resTitle').textContent = 'Crashed!'; $('resStars').textContent = ''; $('resMsg').textContent = 'Touching anything fails the level. Try again.';
      $('nextBtn').hidden = true; K.sound.play('boom');
    }
    K.announce($('resTitle').textContent + ' ' + $('resMsg').textContent);
    setTimeout(function () { if (mode === 'result') screens.show('result'); }, ok ? 300 : 700);
  }

  $('retryBtn').addEventListener('click', function () { start(levelIdx); });
  $('restartBtn').addEventListener('click', function () { begin(levelIdx); });
  $('nextBtn').addEventListener('click', function () { start(levelIdx + 1); });
  $('menuBtn').addEventListener('click', toTitle); $('menuBtn2').addEventListener('click', toTitle);
  $('resumeBtn').addEventListener('click', resume); $('pauseBtn').addEventListener('click', pause);
  K.onRestart(function () { if (g) start(levelIdx); }); K.autoPause(pause); K.holdButtons(hold); K.muteButton();

  var KEYMAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'rev', KeyS: 'rev', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'brake' };
  window.addEventListener('keydown', function (e) {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if (e.code === 'KeyR' && players === 1 && (mode === 'play' || mode === 'result')) start(levelIdx);
  });
  window.addEventListener('keyup', function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });

  function update(dt) {
    var th = (keys.gas || hold.gas ? 1 : 0) - (keys.rev || hold.rev ? 1 : 0);
    var steer = (keys.right || hold.right ? 1 : 0) - (keys.left || hold.left ? 1 : 0);
    input.th = th; input.brake = !!keys.brake;
    var ev = P.step(g, dt, { throttle: th, steer: steer, brake: keys.brake });
    ev.forEach(function (e) { if (e.type === 'crash') { crashAt = performance.now(); result(false); } else if (e.type === 'parked') result(true); });
    $('hTime').textContent = g.time.toFixed(1);
  }

  // ---- look (2026-12-22, roadmap #13): a night car park. Everything that does not move (lot, kerb, markings, barriers,
  // parked cars) is painted once per level and size into an offscreen canvas at device pixels; a frame copies it, then
  // draws the target bay, the player's car (body cached as a sprite per colour) and its lights. Drawing only: the rules,
  // sizes and hit boxes come from parking-logic.js and are unchanged.
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function grad(c, x0, y0, x1, y1, stops) { var g2 = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g2.addColorStop(s[0], s[1]); }); return g2; }
  function shade(hex, k) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
    var n = parseInt(m[1], 16), r = n >> 16, g2 = (n >> 8) & 255, b = n & 255, t = k < 0 ? 0 : 255, a = Math.abs(k);
    return 'rgb(' + Math.round(r + (t - r) * a) + ',' + Math.round(g2 + (t - g2) * a) + ',' + Math.round(b + (t - b) * a) + ')';
  }
  function seeded(n) { var s = (n * 9301 + 49297) % 233280 || 1; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  var grain = null; // 128 px tile of asphalt grit at device pixels (fixed seed, so it never flickers)
  function grainTile() {
    if (grain) return grain;
    var c = canvasOf(128, 128), x = c.getContext('2d'), rnd = seeded(11);
    for (var i = 0; i < 2600; i++) { var v = rnd(); x.fillStyle = v < 0.55 ? 'rgba(0,0,0,.22)' : v < 0.93 ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.13)'; x.fillRect(rnd() * 128, rnd() * 128, v > 0.97 ? 2 : 1, 1); }
    return (grain = c);
  }
  var PARKED = ['#5f86d6', '#c9648f', '#3fa583', '#8a6bd1', '#c9a24a', '#4aa3bf'];
  function bayLines(c, r, col, back) {
    // two side lines + a back line, like painted parking bays (open towards the driver)
    c.save(); c.translate(r.x, r.y); c.rotate(r.a || 0);
    var w = r.w + 1.6, h = r.h + 1.2, lw = 0.55;
    c.fillStyle = col;
    c.fillRect(-w / 2 - lw / 2, -h / 2, lw, h); c.fillRect(w / 2 - lw / 2, -h / 2, lw, h);
    if (back !== false) c.fillRect(-w / 2 - lw / 2, -h / 2, w + lw, lw);
    c.restore();
  }
  function softShadow(c, blur, dx, dy) { var k = S * view.DPR; c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = blur * k; c.shadowOffsetX = dx * k; c.shadowOffsetY = dy * k; }
  function noShadow(c) { c.shadowColor = 'transparent'; c.shadowBlur = c.shadowOffsetX = c.shadowOffsetY = 0; }
  /** Concrete barrier: cast shadow, bevelled top with a ridge, hazard stripes, reflectors at both ends. */
  function barrier(c, o) {
    c.save(); c.translate(o.x, o.y); c.rotate(o.a || 0);
    var w = o.w, h = o.h, horiz = w >= h, t = Math.min(w, h);
    softShadow(c, 1.6, 0.5, 0.9); c.fillStyle = '#6b717c'; rr(c, -w / 2, -h / 2, w, h, Math.min(0.6, t / 3)); c.fill(); noShadow(c);
    c.fillStyle = horiz ? grad(c, 0, -h / 2, 0, h / 2, [[0, '#c3c8d0'], [0.45, '#959ba6'], [1, '#535863']]) : grad(c, -w / 2, 0, w / 2, 0, [[0, '#c3c8d0'], [0.45, '#959ba6'], [1, '#535863']]);
    rr(c, -w / 2, -h / 2, w, h, Math.min(0.6, t / 3)); c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(255,190,0,.9)'; var long = Math.max(w, h), step = 3.2;
    for (var s = -long; s < long; s += step * 2) { c.beginPath(); if (horiz) { c.moveTo(-w / 2 + s, -h / 2); c.lineTo(-w / 2 + s + step, -h / 2); c.lineTo(-w / 2 + s + step - h, h / 2); c.lineTo(-w / 2 + s - h, h / 2); } else { c.moveTo(-w / 2, -h / 2 + s); c.lineTo(-w / 2, -h / 2 + s + step); c.lineTo(w / 2, -h / 2 + s + step - w); c.lineTo(w / 2, -h / 2 + s - w); } c.fill(); }
    // light along the ridge, darker lower face
    c.fillStyle = horiz ? grad(c, 0, -h / 2, 0, h / 2, [[0, 'rgba(255,255,255,.32)'], [0.38, 'rgba(255,255,255,.06)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.38)']]) : grad(c, -w / 2, 0, w / 2, 0, [[0, 'rgba(255,255,255,.32)'], [0.38, 'rgba(255,255,255,.06)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.38)']]);
    c.fillRect(-w / 2, -h / 2, w, h);
    c.restore();
    c.strokeStyle = 'rgba(20,22,28,.65)'; c.lineWidth = 0.22; rr(c, -w / 2, -h / 2, w, h, Math.min(0.6, t / 3)); c.stroke();
    // round reflectors near the ends
    var rad = Math.min(0.45, t * 0.22);
    [-1, 1].forEach(function (e) { var px = horiz ? e * (w / 2 - 1) : 0, py = horiz ? 0 : e * (h / 2 - 1); c.fillStyle = e < 0 ? '#ff5a4d' : '#f2f2f2'; c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(px - rad * 0.3, py - rad * 0.3, rad * 0.35, 0, Math.PI * 2); c.fill(); });
    c.restore();
  }
  /** Car body seen from above, in world units, centred on 0,0 and facing up (no tyres: the front ones steer). */
  function paintBody(c, w, h, body, player) {
    var R = 1.5;
    c.fillStyle = grad(c, -w / 2, 0, w / 2, 0, [[0, shade(body, -0.42)], [0.18, shade(body, -0.05)], [0.5, shade(body, 0.18)], [0.82, shade(body, -0.05)], [1, shade(body, -0.42)]]);
    rr(c, -w / 2, -h / 2, w, h, R); c.fill();
    // bonnet catches the light, boot a little darker
    c.save(); rr(c, -w / 2, -h / 2, w, h, R); c.clip();
    c.fillStyle = grad(c, 0, -h / 2, 0, h / 2, [[0, 'rgba(255,255,255,.18)'], [0.25, 'rgba(255,255,255,0)'], [0.75, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']]); c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-w / 2, -h / 2, w, 0.45); c.fillRect(-w / 2, h / 2 - 0.45, w, 0.45); // bumpers
    c.restore();
    // windscreen and rear window, with a diagonal reflection
    c.fillStyle = grad(c, 0, -h / 2 + 2.1, 0, -h / 2 + 4.2, [[0, '#1d2a44'], [1, '#0b1120']]); rr(c, -w / 2 + 0.65, -h / 2 + 2.1, w - 1.3, 2.15, 0.55); c.fill();
    c.fillStyle = grad(c, 0, h / 2 - 2.9, 0, h / 2 - 1.4, [[0, '#0b1120'], [1, '#1d2a44']]); rr(c, -w / 2 + 0.8, h / 2 - 2.9, w - 1.6, 1.5, 0.4); c.fill();
    c.save(); rr(c, -w / 2 + 0.65, -h / 2 + 2.1, w - 1.3, 2.15, 0.55); c.clip(); c.fillStyle = 'rgba(255,255,255,.22)';
    c.beginPath(); c.moveTo(-w / 2 + 0.9, -h / 2 + 4.3); c.lineTo(-w / 2 + 2.0, -h / 2 + 2.0); c.lineTo(-w / 2 + 2.7, -h / 2 + 2.0); c.lineTo(-w / 2 + 1.6, -h / 2 + 4.3); c.fill(); c.restore();
    // roof with a soft gloss, and side windows as thin dark strips
    c.fillStyle = 'rgba(11,17,32,.75)'; c.fillRect(-w / 2 + 0.45, -h / 2 + 4.4, 0.35, h - 7.5); c.fillRect(w / 2 - 0.8, -h / 2 + 4.4, 0.35, h - 7.5);
    c.fillStyle = grad(c, -w / 2, 0, w / 2, 0, [[0, shade(body, -0.2)], [0.35, shade(body, 0.08)], [1, shade(body, -0.25)]]); rr(c, -w / 2 + 0.9, -h / 2 + 4.4, w - 1.8, h - 7.5, 0.6); c.fill();
    c.fillStyle = 'rgba(255,255,255,.16)'; rr(c, -w / 2 + 1.15, -h / 2 + 4.7, (w - 1.8) * 0.32, h - 8.1, 0.4); c.fill();
    // mirrors (they stay within the car's hit box) and lamps
    c.fillStyle = shade(body, -0.3); rr(c, -w / 2, -h / 2 + 3.7, 0.5, 0.55, 0.2); c.fill(); rr(c, w / 2 - 0.5, -h / 2 + 3.7, 0.5, 0.55, 0.2); c.fill();
    c.fillStyle = player ? '#fff6c2' : 'rgba(225,230,240,.55)'; rr(c, -w / 2 + 0.35, -h / 2 + 0.1, 1.3, 0.65, 0.3); c.fill(); rr(c, w / 2 - 1.65, -h / 2 + 0.1, 1.3, 0.65, 0.3); c.fill();
    c.fillStyle = player ? '#d4343a' : '#7a2a2e'; c.fillRect(-w / 2 + 0.4, h / 2 - 0.6, 1.1, 0.5); c.fillRect(w / 2 - 1.5, h / 2 - 0.6, 1.1, 0.5);
    if (player) { // stripes and a roof sticker for your car
      c.fillStyle = '#fff'; c.fillRect(-0.75, -h / 2 + 0.5, 0.5, 1.5); c.fillRect(0.25, -h / 2 + 0.5, 0.5, 1.5);
      c.fillStyle = '#ffd93b'; c.strokeStyle = K.INK; c.lineWidth = 0.2; c.beginPath(); c.arc(0, 0.7, 1.15, 0, 6.283); c.fill(); c.stroke(); K.face(c, 0, 0.7, 1.1, 'cool');
    } else K.face(c, 0, 0.6, 1, 'sleepy');
    c.strokeStyle = K.INK; c.lineWidth = 0.3; rr(c, -w / 2 + 0.1, -h / 2 + 0.1, w - 0.2, h - 0.2, R); c.stroke();
  }
  function tyres(c, w, h, steer) {
    c.fillStyle = '#0d0f14';
    for (var i = 0; i < 4; i++) {
      var sx = i % 2 ? 1 : -1, sy = i < 2 ? -1 : 1;
      c.save(); c.translate(sx * (w / 2 - 0.15), sy * (h / 2 - 2.2)); if (sy < 0 && steer) c.rotate(steer);
      rr(c, -0.65, -1.25, 1.3, 2.5, 0.4); c.fill(); c.restore();
    }
  }
  function parkedCar(c, o, body) {
    c.save(); c.translate(o.x, o.y); c.rotate(o.a || 0);
    softShadow(c, 1.4, 0.45, 0.85); c.fillStyle = '#000'; rr(c, -o.w / 2, -o.h / 2, o.w, o.h, 1.5); c.fill(); noShadow(c);
    tyres(c, o.w, o.h, 0); paintBody(c, o.w, o.h, body, false);
    c.restore();
  }
  // static picture of the whole canvas for one level (g null = empty lot behind the menus)
  var lot = null, lotKey = '';
  function paintLot() {
    var D = view.DPR, cv = canvasOf(view.W * D, view.H * D), c = cv.getContext('2d');
    c.scale(D, D);
    c.fillStyle = grad(c, 0, 0, 0, view.H, [[0, '#0d1022'], [1, '#080a14']]); c.fillRect(0, 0, view.W, view.H);
    c.save(); c.translate(OX, OY); c.scale(S, S);
    // kerb: dark outer edge, bevelled concrete, joints every 6 units
    softShadow(c, 2.5, 0, 0.6); c.fillStyle = '#5d626c'; c.fillRect(-2.2, -2.2, P.W + 4.4, P.H + 4.4); noShadow(c);
    c.fillStyle = grad(c, 0, -2.2, 0, P.H + 2.2, [[0, '#d5d8de'], [0.5, '#b8bcc4'], [1, '#9ea3ad']]); c.fillRect(-1.6, -1.6, P.W + 3.2, P.H + 3.2);
    c.fillStyle = 'rgba(60,64,74,.45)';
    for (var k = 0; k <= P.W; k += 6) { c.fillRect(k, -1.6, 0.12, 1.6); c.fillRect(k, P.H, 0.12, 1.6); }
    for (k = 0; k <= P.H; k += 6) { c.fillRect(-1.6, k, 1.6, 0.12); c.fillRect(P.W, k, 1.6, 0.12); }
    // asphalt: base tone, repaired patches, oil stains (fixed per level), painted arrows
    var rnd = seeded(7 + (g ? g.level : 99));
    c.fillStyle = '#2f333c'; c.fillRect(0, 0, P.W, P.H);
    for (var i = 0; i < 3; i++) { var pw = 14 + rnd() * 18, ph = 10 + rnd() * 16; c.fillStyle = i % 2 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.045)'; rr(c, rnd() * (P.W - pw), rnd() * (P.H - ph), pw, ph, 2); c.fill(); }
    for (i = 0; i < 7; i++) {
      var sx = rnd() * P.W, sy = rnd() * P.H, sr = 2 + rnd() * 3.5;
      c.save(); c.translate(sx, sy); c.scale(1, 0.6 + rnd() * 0.5);
      var og = c.createRadialGradient(0, 0, 0, 0, 0, sr); og.addColorStop(0, 'rgba(8,9,14,.32)'); og.addColorStop(0.7, 'rgba(8,9,14,.14)'); og.addColorStop(1, 'rgba(8,9,14,0)');
      c.fillStyle = og; c.beginPath(); c.arc(0, 0, sr, 0, Math.PI * 2); c.fill(); c.restore();
    }
    c.fillStyle = 'rgba(235,235,225,.13)';
    for (var y = 20; y < P.H; y += 38) { c.beginPath(); c.moveTo(P.W / 2, y - 5); c.lineTo(P.W / 2 + 3, y); c.lineTo(P.W / 2 + 1.2, y); c.lineTo(P.W / 2 + 1.2, y + 5); c.lineTo(P.W / 2 - 1.2, y + 5); c.lineTo(P.W / 2 - 1.2, y); c.lineTo(P.W / 2 - 3, y); c.fill(); }
    if (g) g.def.obstacles.forEach(function (o) { if (o.parked) bayLines(c, o, 'rgba(236,236,228,.6)'); });
    c.restore();
    // grit over everything painted on the ground, at device pixels so it stays sharp
    c.save(); c.beginPath(); c.rect(OX, OY, P.W * S, P.H * S); c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c.createPattern(grainTile(), 'repeat'); c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(D, 0, 0, D, 0, 0);
    // three warm lamp pools and a vignette
    [[0.2, 0.18], [0.8, 0.5], [0.25, 0.82]].forEach(function (l) {
      var lx = OX + l[0] * P.W * S, ly = OY + l[1] * P.H * S, lr = P.W * S * 0.55;
      var lg = c.createRadialGradient(lx, ly, 0, lx, ly, lr); lg.addColorStop(0, 'rgba(255,214,150,.10)'); lg.addColorStop(1, 'rgba(255,214,150,0)');
      c.fillStyle = lg; c.fillRect(OX, OY, P.W * S, P.H * S);
    });
    var vx = OX + P.W * S / 2, vy = OY + P.H * S / 2, vg = c.createRadialGradient(vx, vy, P.H * S * 0.25, vx, vy, P.H * S * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.34)'); c.fillStyle = vg; c.fillRect(OX, OY, P.W * S, P.H * S);
    c.fillStyle = grad(c, 0, OY, 0, OY + 1.2 * S, [[0, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(OX, OY, P.W * S, 1.2 * S); // kerb shade
    c.restore();
    // barriers and parked cars
    c.save(); c.translate(OX, OY); c.scale(S, S);
    if (g) g.def.obstacles.forEach(function (o, n) { if (o.parked) parkedCar(c, o, PARKED[n % PARKED.length]); else barrier(c, o); });
    c.restore();
    return cv;
  }
  var sprites = {}; // player car body per colour, at the current scale
  function bodySprite(col) {
    var key = col + '|' + S + '|' + view.DPR; if (sprites[key]) return sprites[key];
    var pad = 1, k = S * view.DPR, cw = P.CAR_W || 5.2, chh = P.CAR_L || 9.6, cv = canvasOf((cw + pad * 2) * k, (chh + pad * 2) * k), c = cv.getContext('2d');
    c.scale(k, k); c.translate(cw / 2 + pad, chh / 2 + pad); paintBody(c, cw, chh, col, true);
    sprites[key] = { c: cv, w: cw + pad * 2, h: chh + pad * 2 }; return sprites[key];
  }
  var input = { th: 0, brake: false }, crashAt = 0;
  function playerCar(c, t) {
    var w = c.w, h = c.h, crashed = g.state === 'crashed', col = crashed ? '#ff4d6d' : carColor(), sp = bodySprite(col);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(0,0,0,.42)'; rr(ctx, -w / 2 + 0.35, -h / 2 + 0.8, w, h, 1.6); ctx.fill(); rr(ctx, -w / 2 + 0.15, -h / 2 + 0.45, w + 0.4, h + 0.3, 1.8); ctx.fill();
    tyres(ctx, w, h, c.steer || 0);
    ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    if (!crashed) {
      var beam = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 - 8); beam.addColorStop(0, 'rgba(255,246,194,.26)'); beam.addColorStop(1, 'rgba(255,246,194,0)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(-w / 2 + 0.4, -h / 2); ctx.lineTo(w / 2 - 0.4, -h / 2); ctx.lineTo(w / 2 + 1.8, -h / 2 - 8); ctx.lineTo(-w / 2 - 1.8, -h / 2 - 8); ctx.fill();
      var braking = input.brake || (input.th > 0 && c.speed < -0.3) || (input.th < 0 && c.speed > 0.3), reversing = c.speed < -0.3;
      if (braking) { ctx.fillStyle = 'rgba(255,60,60,.35)'; ctx.beginPath(); ctx.ellipse(0, h / 2 + 0.3, w / 2 + 0.8, 1.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff6b6b'; ctx.fillRect(-w / 2 + 0.4, h / 2 - 0.6, 1.1, 0.5); ctx.fillRect(w / 2 - 1.5, h / 2 - 0.6, 1.1, 0.5); }
      if (reversing) { ctx.fillStyle = '#f4f7ff'; ctx.fillRect(-w / 2 + 1.6, h / 2 - 0.55, 0.6, 0.4); ctx.fillRect(w / 2 - 2.2, h / 2 - 0.55, 0.6, 0.4); var rb = ctx.createLinearGradient(0, h / 2, 0, h / 2 + 4); rb.addColorStop(0, 'rgba(235,242,255,.18)'); rb.addColorStop(1, 'rgba(235,242,255,0)'); ctx.fillStyle = rb; ctx.fillRect(-w / 2, h / 2, w, 4); }
    }
    ctx.restore();
    if (crashed) { // short red shock ring where the car hit (a still ring with reduced motion)
      var k = K.reduceMotion ? 0.5 : Math.min(1, (t - crashAt) / 450);
      ctx.strokeStyle = 'rgba(255,77,109,' + (0.9 * (1 - k * 0.7)).toFixed(2) + ')'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(c.x, c.y, 6 + k * 6, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function targetBay(t) {
    var b = g.bay, ok = g.inBay, pulse = K.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t / 320);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a || 0);
    ctx.fillStyle = ok ? 'rgba(61,220,132,.30)' : 'rgba(61,220,132,' + (0.09 + 0.07 * pulse).toFixed(3) + ')'; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    // P marking on a rounded tile
    ctx.fillStyle = ok ? 'rgba(92,240,156,.35)' : 'rgba(255,255,255,.08)'; rr(ctx, -2.4, -2.4, 4.8, 4.8, 0.9); ctx.fill();
    ctx.fillStyle = ok ? 'rgba(160,255,200,.95)' : 'rgba(255,255,255,.5)'; ctx.font = '900 4.6px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', 0, 0.2);
    ctx.restore();
    ctx.save(); ctx.shadowColor = ok ? '#3ddc84' : 'rgba(120,255,180,.8)'; ctx.shadowBlur = (ok ? 10 : 3 + 6 * pulse) * view.DPR;
    bayLines(ctx, b, ok ? '#5cf09c' : '#f4f4f4'); ctx.restore();
  }
  function draw(t) {
    var key = (g ? g.level : -1) + '|' + view.W + 'x' + view.H + '|' + S + '|' + view.DPR;
    if (key !== lotKey) { lot = paintLot(); lotKey = key; }
    ctx.drawImage(lot, 0, 0, view.W, view.H);
    if (!g) return;
    ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
    targetBay(t);
    playerCar(g.car, t);
    if (g.hold > 0) {
      ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(g.car.x, g.car.y, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.shadowColor = '#3ddc84'; ctx.shadowBlur = 8 * view.DPR; ctx.strokeStyle = '#5cf09c'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(g.car.x, g.car.y, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, g.hold / 0.6)); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  var last = performance.now();
  function frame(now) { var dt = Math.min(0.033, (now - last) / 1000); last = now; if (mode === 'play') update(dt); draw(now); requestAnimationFrame(frame); }
  window.addEventListener('resize', resize);
  resize(); buildLevelList(); syncParty(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = {
    state: function () { return g ? { mode: mode, level: levelIdx, state: g.state, x: g.car.x, y: g.car.y, a: g.car.a, speed: g.car.speed, time: g.time, players: players, cur: cur, runs: runs.slice() } : { mode: mode }; },
    finish: function (ok) { if (mode === 'play') result(ok); } // QA helper: end the current attempt (tests cannot drive real parking reliably)
  };
  K.ready();
})();
