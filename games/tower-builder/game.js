/* Vibe Tower: tap to drop sliding blocks and stack the tallest tower. Solo, or 2-4 players taking turns on one tower. Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, T = window.TowerLogic, $ = K.$;
  K.init('Vibe Tower');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !T) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, S = 1, OX = 0, FH = 1; // FH = floor height in px
  function resize() { view = K.fitCanvas(canvas, ctx); S = Math.min(view.W / T.W, 6); OX = (view.W - T.W * S) / 2; FH = Math.max(20, Math.min(62, view.H / 11.5)); art = null; blocks = {}; }

  var mode = 'title', g = null, cam = 0, falling = [], flashes = [], bits = [], art = null, blocks = {}, best = K.best('gl_tower_best');
  var screens = K.screens(['title', 'over']);
  var pick = K.party.picker($('partyPick'), 'gl_tower_players', 4, syncParty), players = 1, turn = 0, pts = [0, 0, 0, 0];
  function syncParty() { $('partyHint').hidden = pick.get() === 1; $('playBtn').textContent = pick.get() === 1 ? 'Build' : 'Build together'; }

  function hue(i) { return (200 + i * 9) % 360; }
  function syncBest() { $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() + ' points' : ''; }
  function start() {
    g = T.createGame(); cam = 0; falling = []; flashes = []; bits = []; blocks = {};
    players = pick.get(); turn = 0; pts = [0, 0, 0, 0]; K.party.hide();
    mode = 'play'; screens.show(null); $('hud').hidden = false; hud();
    last = performance.now(); try { canvas.focus(); } catch (e) { /* ignore */ }
    K.announce(players > 1 ? players + ' players, one tower. Player 1 drops first.' : 'Tap, click or press Space to drop each block.');
  }
  function hud() {
    $('hFloors').textContent = T.height(g); $('hScore').textContent = players > 1 ? pts[turn] : g.score; $('hStreak').textContent = g.streak > 1 ? '×' + g.streak : '–';
    var t = $('hTurn'); t.hidden = players === 1;
    if (players > 1) { t.textContent = 'P' + (turn + 1) + ' drops'; t.style.background = K.party.COLORS[turn]; }
  }
  function finishParty() {
    mode = 'over';
    var rows = T.partyRank(pts.slice(0, players), turn);
    var top = rows.filter(function (r) { return r.place === 1; });
    K.sound.play('lose'); K.announce('Player ' + (turn + 1) + ' missed.');
    setTimeout(function () {
      if (mode !== 'over') return;
      K.party.results({
        title: top.length > 1 ? top.map(function (r) { return 'P' + (r.player + 1); }).join(' & ') + ' share the win!' : 'Player ' + (top[0].player + 1) + ' wins!',
        rows: rows.map(function (r) { return { player: r.player, place: r.place, value: r.points + ' pts', note: r.out ? 'Missed the tower' : '' }; }),
        again: 'Build again', onAgain: start, back: 'Change players', onBack: function () { mode = 'title'; $('hud').hidden = true; screens.show('title'); }
      });
    }, 900);
  }
  function finish() {
    if (players > 1) return finishParty();
    mode = 'over'; var isBest = best.submit(g.score);
    $('finalScore').textContent = g.score; $('oFloors').textContent = T.height(g); $('oPerfect').textContent = g.perfects; $('oStreak').textContent = g.bestStreak;
    $('overTitle').textContent = isBest && g.score > 0 ? 'New best!' : 'Tower complete';
    $('bestOver').textContent = 'Best: ' + best.get(); syncBest();
    K.sound.play('lose'); K.announce('Missed. ' + T.height(g) + ' floors, ' + g.score + ' points.');
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 900);
  }
  function drop() {
    if (mode !== 'play') return;
    var before = g.score, r = T.drop(g), top = T.height(g);
    if (players > 1) pts[turn] += g.score - before;
    if (r.result === 'perfect') { K.sound.play('coin'); if (r.streak > 1) K.fx.combo(r.streak, OX + (r.kept.x + r.kept.w / 2) * S, blockY(top) - FH * 1.6); else K.fx.text(OX + (r.kept.x + r.kept.w / 2) * S, blockY(top) - FH * 1.6, 'Perfect!', { size: 32, color: '#c6ff3d' }); flashes.push({ floor: top, age: 0 }); puff(r.kept, top, true); K.announce('Perfect! Streak ' + r.streak); }
    else if (r.result === 'cut') { K.sound.play('place'); puff(r.kept, top, false); falling.push({ x: r.cut.x, w: r.cut.w, floor: top, y: 0, vy: 0, vr: (r.cut.x > r.kept.x ? 1 : -1) * 1.5, rot: 0, h: hue(top) }); }
    else if (r.result === 'miss') { falling.push({ x: r.cut.x, w: r.cut.w, floor: top + 1, y: 0, vy: 0, vr: 0.8, rot: 0, h: hue(top + 1) }); K.sound.play('boom'); K.fx.shake(1.4); finish(); }
    if (r.result !== 'miss' && r.result !== 'none' && top % 10 === 0) { K.cheer(top + ' floors!'); K.sound.play('power'); }
    if (players > 1 && r.result !== 'miss' && r.result !== 'none') { turn = (turn + 1) % players; K.announce('Player ' + (turn + 1) + ' next.'); }
    hud();
  }
  $('playBtn').addEventListener('click', start); $('againBtn').addEventListener('click', start);
  K.onRestart(start); K.muteButton();
  canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); drop(); });
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') { e.preventDefault(); if (mode === 'play') drop(); else if (mode === 'over' && e.code === 'Enter') start(); }
  });

  function blockY(floor) { return view.H * 0.72 - (floor - cam) * FH; }
  // ---- art (2026-12-17). Everything static is painted once per size into offscreen canvases; a frame only copies them.
  function layer(w, h, paint, dpr) {
    var c = document.createElement('canvas'), d = dpr || view.DPR;
    c.width = Math.max(1, Math.ceil(w * d)); c.height = Math.max(1, Math.ceil(h * d));
    var x = c.getContext('2d'); x.scale(d, d); paint(x);
    return { c: c, w: c.width / d, h: c.height / d };
  }
  function snap(v) { return Math.round(v * view.DPR) / view.DPR; }
  function hsl(h, s, l) { return 'hsl(' + h + ' ' + s + '% ' + l + '%)'; }
  function grad(c, x0, y0, x1, y1, stops) { var g2 = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g2.addColorStop(s[0], s[1]); }); return g2; }
  var PAD = 4; // room for the roof lip, which sticks out on both sides
  // Sticker-style storeys (2026-12-22): thick ink outline, flat bright walls and a different "room" on every floor.
  var INK = '#1b1030', WALLS = ['#ff6fb1', '#8b5cff', '#35c8ff', '#ffd93b', '#ff8a3d', '#3ddc97'], TRIM = ['#ffe066', '#c6ff3d', '#ff8fc4', '#8b5cff', '#fff3d6', '#ff6fb1'];
  function box(c, x, y, w, h, r, fill, line) {
    r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); }
  }
  function dot(c, x, y, r, fill, line) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } }
  /** One window unit, u wide and h tall, with its top left at 0,0. n picks what is inside. */
  function room(c, u, h, theme, n, ln) {
    var m = u / 2, i;
    if (theme === 0) { // flats: arched windows, some with someone at home
      c.beginPath(); c.moveTo(u * 0.12, h); c.lineTo(u * 0.12, h * 0.42); c.arc(m, h * 0.42, u * 0.38, Math.PI, 0); c.lineTo(u * 0.88, h); c.closePath(); c.fillStyle = n % 3 ? '#fff0b8' : '#3b2a78'; c.fill(); c.lineWidth = ln; c.strokeStyle = INK; c.stroke();
      if (n % 3 === 1) { dot(c, m, h * 0.68, u * 0.24, '#ffb38a', ln * 0.7); K.face(c, m, h * 0.7, u * 0.24, n % 2 ? 'happy' : 'cool'); }
      else if (n % 3 === 0) { c.fillStyle = '#ffd93b'; c.beginPath(); c.arc(m, h * 0.42, u * 0.12, 0, 6.2832); c.fill(); }
      else { c.fillStyle = '#ff6fb1'; c.fillRect(u * 0.16, h * 0.3, u * 0.17, h * 0.68); c.fillRect(u * 0.67, h * 0.3, u * 0.17, h * 0.68); }
    } else if (theme === 1) { // gaming room: RGB screens
      box(c, u * 0.06, h * 0.12, u * 0.88, h * 0.82, u * 0.12, '#241547', ln);
      var col = ['#35f0ff', '#ff5fb0', '#c6ff3d'][n % 3]; c.strokeStyle = col; c.lineWidth = ln * 0.8; c.strokeRect(u * 0.2, h * 0.28, u * 0.6, h * 0.34); c.fillStyle = col; c.globalAlpha = 0.35; c.fillRect(u * 0.2, h * 0.28, u * 0.6, h * 0.34); c.globalAlpha = 1;
      c.fillRect(m - u * 0.05, h * 0.62, u * 0.1, h * 0.12); c.fillRect(u * 0.32, h * 0.74, u * 0.36, h * 0.06);
      c.beginPath(); c.moveTo(m - u * 0.09, h * 0.36); c.lineTo(m + u * 0.12, h * 0.45); c.lineTo(m - u * 0.09, h * 0.54); c.fill();
    } else if (theme === 2) { // cafe: striped awning, cup or cake
      box(c, u * 0.08, h * 0.3, u * 0.84, h * 0.7, u * 0.06, '#fff3d6', ln);
      if (n % 2) { box(c, m - u * 0.15, h * 0.56, u * 0.3, h * 0.34, u * 0.06, '#c98a5a', ln * 0.7); c.fillStyle = INK; [-0.07, 0.07].forEach(function (q) { dot(c, m + q * u, h * 0.8, u * 0.04, INK); }); c.fillRect(m, h * 0.42, u * 0.05, h * 0.16); }
      else { box(c, m - u * 0.2, h * 0.68, u * 0.4, h * 0.22, u * 0.06, '#ff8fc4', ln * 0.7); dot(c, m, h * 0.62, u * 0.08, '#ff3f6c', ln * 0.6); }
      for (i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff4f7b'; c.beginPath(); c.moveTo(u * 0.02 + i * u * 0.24, h * 0.1); c.lineTo(u * 0.26 + i * u * 0.24, h * 0.1); c.lineTo(u * 0.26 + i * u * 0.24, h * 0.32); c.arc(u * 0.14 + i * u * 0.24, h * 0.32, u * 0.12, 0, Math.PI); c.closePath(); c.fill(); c.lineWidth = ln * 0.6; c.strokeStyle = INK; c.stroke(); }
    } else if (theme === 3) { // plant balcony
      box(c, u * 0.14, h * 0.08, u * 0.72, h * 0.8, u * 0.08, '#bdf3ff', ln); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.moveTo(u * 0.24, h * 0.5); c.lineTo(u * 0.5, h * 0.14); c.lineTo(u * 0.62, h * 0.14); c.lineTo(u * 0.32, h * 0.58); c.fill();
      [[0.3, 0.56, 0.16], [0.52, 0.46, 0.19], [0.72, 0.58, 0.15]].forEach(function (k) { dot(c, k[0] * u, k[1] * h, k[2] * u, '#2fbf71', ln * 0.7); }); if (n % 2) dot(c, u * 0.52, h * 0.44, u * 0.07, '#ff6fb1', ln * 0.5);
      box(c, u * 0.02, h * 0.68, u * 0.96, h * 0.26, u * 0.05, '#fff', ln); c.fillStyle = INK; for (i = 1; i < 5; i++) c.fillRect(u * i * 0.2 - ln * 0.3, h * 0.7, ln * 0.6, h * 0.22);
    } else if (theme === 4) { // party floor: round windows
      dot(c, m, h * 0.52, Math.min(u, h) * 0.42, ['#8b5cff', '#ff4f9a', '#35c8ff'][n % 3], ln);
      if (n % 2) { c.fillStyle = '#fff'; c.beginPath(); for (i = 0; i < 10; i++) { var a = i * 0.62832 - 1.5708, r = Math.min(u, h) * (i % 2 ? 0.11 : 0.27); c.lineTo(m + Math.cos(a) * r, h * 0.52 + Math.sin(a) * r); } c.fill(); }
      else { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = ln * 0.7; c.beginPath(); c.arc(m, h * 0.52, Math.min(u, h) * 0.27, 3.4, 4.9); c.stroke(); }
    } else { // cat flat
      box(c, u * 0.08, h * 0.12, u * 0.84, h * 0.82, u * 0.1, n % 2 ? '#3b2a78' : '#fff0b8', ln);
      if (n % 2) { var cy = h * 0.68, cr = u * 0.24; c.fillStyle = '#ffb347'; c.strokeStyle = INK; c.lineWidth = ln * 0.7; [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(m + s * cr * 0.95, cy - cr * 0.2); c.lineTo(m + s * cr * 0.85, cy - cr * 1.5); c.lineTo(m + s * cr * 0.1, cy - cr * 0.8); c.fill(); c.stroke(); }); dot(c, m, cy, cr, '#ffb347', ln * 0.7); K.face(c, m, cy, cr, 'happy'); }
      else { c.fillStyle = '#ff8fc4'; c.beginPath(); c.moveTo(m, h * 0.74); c.bezierCurveTo(m - u * 0.42, h * 0.46, m - u * 0.14, h * 0.22, m, h * 0.42); c.bezierCurveTo(m + u * 0.14, h * 0.22, m + u * 0.42, h * 0.46, m, h * 0.74); c.fill(); c.lineWidth = ln * 0.7; c.strokeStyle = INK; c.stroke(); }
    }
  }
  var SIGNS = ['VIBES', 'GG', 'BOBA', 'CHILL', 'PARTY', 'MEOW'];
  function paintBlock(pw, floor) {
    return layer(pw + PAD * 2, FH + 1, function (c) {
      var th = floor % 6, lobby = floor === 0, wall = lobby ? '#8b5cff' : WALLS[th], ln = Math.max(1.5, FH * 0.055), top = FH * 0.2;
      c.translate(PAD, 0); c.lineJoin = 'round';
      box(c, ln / 2, ln / 2, pw - ln, FH + 1 - ln, FH * 0.1, wall);
      c.save(); c.clip();
      if (th % 2) { c.fillStyle = 'rgba(255,255,255,.16)'; for (var d = FH * 0.2, row = 0; d < FH; d += FH * 0.2, row++) for (var q = (row % 2) * FH * 0.12; q < pw; q += FH * 0.24) { c.beginPath(); c.arc(q, d, FH * 0.03, 0, 6.2832); c.fill(); } }
      else { c.fillStyle = 'rgba(255,255,255,.13)'; for (var s = -FH; s < pw; s += FH * 0.5) { c.beginPath(); c.moveTo(s, FH); c.lineTo(s + FH, 0); c.lineTo(s + FH * 1.2, 0); c.lineTo(s + FH * 0.2, FH); c.fill(); } }
      c.fillStyle = 'rgba(27,16,48,.22)'; c.fillRect(pw - FH * 0.18, 0, FH * 0.2, FH + 1); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(0, 0, FH * 0.1, FH + 1);
      c.restore();
      var u = FH * 0.62, gap = FH * 0.16, room0 = pw - FH * 0.3, n = Math.max(0, Math.floor((room0 + gap) / (u + gap))), x0 = (pw - (n * u + (n - 1) * gap)) / 2;
      var sign = n >= 6 && (lobby || floor % 2 === 0), mid = sign ? Math.floor((n - 3) / 2) : -9;
      for (var i = 0; i < n; i++) {
        if (sign && i >= mid && i < mid + 3) continue;
        c.save(); c.translate(x0 + i * (u + gap), top + FH * 0.05); room(c, u, FH * 0.7, lobby ? 0 : th, floor * 5 + i, ln * 0.8); c.restore();
      }
      if (sign) { // shop sign in the middle, or the front door on the ground floor
        var sx = x0 + mid * (u + gap), sw = u * 3 + gap * 2, sy = top + FH * 0.12, sh = FH * 0.54, txt = lobby ? 'GRIDLIGHT' : SIGNS[th];
        box(c, sx, sy + FH * 0.05, sw, sh, FH * 0.14, INK); box(c, sx, sy, sw, sh, FH * 0.14, '#241547', ln);
        c.strokeStyle = TRIM[th]; c.lineWidth = ln * 0.6; box(c, sx + ln * 1.6, sy + ln * 1.6, sw - ln * 3.2, sh - ln * 3.2, FH * 0.09); c.stroke();
        c.fillStyle = TRIM[th]; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 ' + FH * 0.32 + 'px system-ui, sans-serif'; c.fillText(txt, sx + sw / 2, sy + sh * 0.54, sw - ln * 6);
      }
      if (!n) { c.fillStyle = '#fff0b8'; box(c, pw * 0.28, top + FH * 0.16, pw * 0.44, FH * 0.44, 3, '#fff0b8', ln * 0.6); }
      box(c, ln / 2, ln / 2, pw - ln, FH + 1 - ln, FH * 0.1, null, ln);
      box(c, -PAD + ln / 2, ln / 2, pw + PAD * 2 - ln, top - ln * 0.6, FH * 0.07, TRIM[(floor + 1) % 6], ln); // roof lip
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(FH * 0.1, ln * 1.2, Math.max(0, pw - FH * 0.2), Math.max(1, FH * 0.03));
    });
  }
  function blockArt(w, floor, h) { // the picture is kept until the floor's width changes (a cut)
    var b = blocks[floor];
    if (!b || b.width !== w) { b = blocks[floor] = paintBlock(w * S, floor, h); b.width = w; }
    return b;
  }
  function drawBlock(x, w, floor, h) {
    var b = blockArt(w, floor, h);
    ctx.drawImage(b.c, snap(OX + x * S - PAD), snap(blockY(floor) - FH), b.w, b.h);
  }
  /** The sliding floor hangs from a crane cable (decoration only). */
  function drawCable(x, w, floor) {
    var l = OX + x * S, r = l + w * S, mid = (l + r) / 2, y = blockY(floor) - FH, hy = y - FH * 1.1, inset = Math.min(10, (r - l) * 0.12);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(mid, 0); ctx.lineTo(mid, hy); ctx.moveTo(l + inset, y); ctx.lineTo(mid, hy); ctx.lineTo(r - inset, y); ctx.stroke();
    box(ctx, mid - 11, hy - 17, 22, 19, 6, '#ffd93b', 2.5); K.face(ctx, mid, hy - 8, 9, K.reduceMotion ? 'happy' : 'wow', g.moving.dir);
  }
  /** Dust on a normal landing, gold sparks on a perfect one. */
  function puff(kept, floor, gold) {
    if (K.reduceMotion) return;
    for (var i = 0; i < 14; i++) {
      var side = i % 2 ? 1 : -1;
      bits.push({ x: OX + (side > 0 ? kept.x + kept.w : kept.x) * S, floor: floor, y: 0, vx: side * (20 + Math.random() * 90), vy: -(10 + Math.random() * (gold ? 130 : 45)), age: 0, r: gold ? 1.5 + Math.random() * 1.5 : 2 + Math.random() * 3, gold: gold });
    }
  }

  function update(dt) {
    T.step(g, dt);
    var target = Math.max(0, T.height(g) - 4);
    cam += (target - cam) * Math.min(1, dt * 4);
  }
  // night city: sky art, two skyline layers that sink slowly as the tower grows, and the street
  function makeArt() {
    var W = view.W, H = view.H, r = 7, rnd = function () { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
    var soft = W * H * view.DPR * view.DPR > 5e6 ? 1 : view.DPR, U = Math.min(W, H), base = H * 0.5; // big screens: distant layers at 1x to save memory
    var sky = layer(W, H, function (c) {
      var mx = W * 0.8, my = H * 0.24, mr = U * 0.055, halo = c.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 5);
      for (var i = 0; i < 110; i++) { var big = rnd() > 0.86; c.fillStyle = 'rgba(225,232,255,' + (0.25 + rnd() * 0.6).toFixed(2) + ')'; c.beginPath(); c.arc(rnd() * W, rnd() * H * 0.66, big ? 1.3 : 0.7, 0, 7); c.fill(); }
      halo.addColorStop(0, 'rgba(255,226,190,.26)'); halo.addColorStop(0.45, 'rgba(225,190,235,.09)'); halo.addColorStop(1, 'rgba(210,180,255,0)'); c.fillStyle = halo; c.fillRect(0, 0, W, H);
      var face = c.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr); face.addColorStop(0, '#fffdf2'); face.addColorStop(1, '#e9d9ae');
      c.fillStyle = face; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
      c.fillStyle = 'rgba(160,135,90,.22)'; [[-0.3, 0.1, 0.22], [0.3, -0.25, 0.15], [0.2, 0.4, 0.18]].forEach(function (k) { c.beginPath(); c.arc(mx + k[0] * mr, my + k[1] * mr, k[2] * mr, 0, 7); c.fill(); });
      for (var j = 0; j < 5; j++) { // thin clouds
        var cx = rnd() * W, cy = H * (0.2 + rnd() * 0.35), cw = U * (0.25 + rnd() * 0.3);
        c.save(); c.translate(cx, cy); c.scale(1, 0.11); var cl = c.createRadialGradient(0, 0, 0, 0, 0, cw); cl.addColorStop(0, 'rgba(170,160,225,.20)'); cl.addColorStop(1, 'rgba(170,160,225,0)'); c.fillStyle = cl; c.fillRect(-cw, -cw, cw * 2, cw * 2); c.restore();
      }
    }, soft);
    function skyline(minW, maxW, minH, maxH, top, bottom, winA, step) {
      return layer(W, H * 0.8, function (c) {
        for (var x = -0.01; x < 1; ) {
          var w = minW + rnd() * (maxW - minW), h = (minH + rnd() * (maxH - minH)) * H, bx = x * W, bw = Math.max(22, w * W), y = base - h, roof = rnd();
          c.fillStyle = grad(c, 0, y, 0, base, [[0, top], [1, bottom]]); c.fillRect(bx, y, bw, H);
          if (roof > 0.7) { c.fillRect(bx + bw * 0.25, y - 8, bw * 0.5, 9); c.fillRect(bx + bw / 2 - 1, y - 26, 2, 20); c.fillStyle = 'rgba(255,90,90,.8)'; c.fillRect(bx + bw / 2 - 1.5, y - 28, 3, 3); }
          else if (roof > 0.4) c.fillRect(bx + bw * 0.15, y - 5, bw * 0.3, 6);
          c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(bx, y, 2, H); c.fillRect(bx, y, bw, 1.5);
          for (var wy = y + 8; wy < base + H * 0.25; wy += step * 1.3) for (var wx = bx + 6; wx < bx + bw - 6; wx += step) if (rnd() > 0.62) { c.fillStyle = rnd() > 0.25 ? 'rgba(255,214,130,' + winA + ')' : 'rgba(150,200,255,' + winA + ')'; c.fillRect(wx, wy, step * 0.36, step * 0.5); }
          x += bw / W + 0.004;
        }
      }, soft);
    }
    var post = FH * 1.35, lampH = FH * 3, depth = H * 0.28 + 2;
    var street = layer(W, lampH + depth, function (c) {
      var walk = FH * 0.75, i;
      c.translate(0, lampH);
      function tree(x, s) { c.fillStyle = '#3b2a3a'; c.fillRect(x - 1.5, -s * 0.5, 3, s * 0.5 + 2); [['#173f3a', 0, 0.85, 0.42], ['#1f5a4a', -0.14, 0.95, 0.3], ['#2f7a5c', -0.18, 1.06, 0.17]].forEach(function (k) { c.fillStyle = k[0]; c.beginPath(); c.arc(x + k[1] * s, -s * k[2], s * k[3], 0, 7); c.fill(); }); }
      function lamp(x) {
        var gl = c.createRadialGradient(x, -post, 1, x, -post, FH * 1.5); gl.addColorStop(0, 'rgba(255,222,150,.55)'); gl.addColorStop(1, 'rgba(255,222,150,0)'); c.fillStyle = gl; c.fillRect(x - FH * 1.5, -post - FH * 1.5, FH * 3, FH * 3);
        c.fillStyle = '#5b6484'; c.fillRect(x - 1.5, -post, 3, post + 2); c.fillStyle = '#fff0c0'; c.beginPath(); c.arc(x, -post, 3.5, 0, 7); c.fill();
      }
      for (i = 0; i * 92 < W / 2 + 92; i++) { tree(i * 92 + 14, FH * (1 + (i % 3) * 0.12)); tree(W - i * 92 - 14, FH * (1.1 - (i % 2) * 0.14)); }
      for (i = 0; i * 184 < W / 2; i++) { lamp(i * 184 + 46); lamp(W - i * 184 - 46); }
      c.fillStyle = grad(c, 0, 0, 0, walk, [[0, '#a9afc6'], [0.12, '#7d849f'], [1, '#5c627c']]); c.fillRect(0, 0, W, walk);
      c.fillStyle = 'rgba(20,20,45,.28)'; for (i = 0; i < W; i += 26) c.fillRect(i, 2, 1, walk - 2); // paving
      c.fillStyle = '#c3c8da'; c.fillRect(0, walk, W, 2.5); c.fillStyle = '#23263a'; c.fillRect(0, walk + 2.5, W, 3); // kerb
      c.fillStyle = grad(c, 0, walk, 0, depth, [[0, '#33374a'], [1, '#1b1e2d']]); c.fillRect(0, walk + 5.5, W, depth);
      c.fillStyle = 'rgba(255,214,90,.75)'; for (i = (W % 60) / 2; i < W; i += 60) c.fillRect(i, walk + FH * 1.35, 30, 3);
      for (i = 0; i * 184 < W / 2; i++) [i * 184 + 46, W - i * 184 - 46].forEach(function (x) { c.save(); c.translate(x, walk + FH * 0.9); c.scale(1, 0.28); var p = c.createRadialGradient(0, 0, 0, 0, 0, FH * 2.2); p.addColorStop(0, 'rgba(255,214,140,.22)'); p.addColorStop(1, 'rgba(255,214,140,0)'); c.fillStyle = p; c.fillRect(-FH * 2.2, -FH * 2.2, FH * 4.4, FH * 4.4); c.restore(); });
    });
    return { sky: sky, far: skyline(0.05, 0.11, 0.2, 0.47, '#3a3a78', '#4a3a76', 0.2, 9), near: skyline(0.07, 0.14, 0.1, 0.3, '#1d1f48', '#15163a', 0.5, 10), street: street, lampH: lampH, base: base };
  }
  function drawCity(gy, H) {
    if (!art) art = makeArt();
    var sink = Math.min(H * 0.25, (gy - H * 0.72) * 0.25), y = H * 0.72 - art.base;
    ctx.drawImage(art.sky.c, 0, 0, art.sky.w, art.sky.h);
    ctx.drawImage(art.far.c, 0, y + sink * 0.6, art.far.w, art.far.h);
    ctx.drawImage(art.near.c, 0, y + sink, art.near.w, art.near.h);
    if (gy - art.lampH < H) ctx.drawImage(art.street.c, 0, snap(gy - art.lampH), art.street.w, art.street.h);
  }
  /** The finished tower gets a party hat of its own: a flag and a proud face on the top floor. */
  function rooftop() {
    var i = T.height(g), f = g.floors[i], x = OX + (f.x + f.w / 2) * S, y = blockY(i) - FH, u = FH * 0.5;
    if (i < 1) return;
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - u * 2.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - u * 2.2); ctx.lineTo(x + u * 1.5, y - u * 1.8); ctx.lineTo(x, y - u * 1.3); ctx.closePath(); ctx.fillStyle = '#ff4f9a'; ctx.fill(); ctx.stroke();
    dot(ctx, x, y - u * 0.55, u * 0.6, '#ffd93b', 3); K.face(ctx, x, y - u * 0.55, u * 0.58, 'cool');
  }
  function draw() {
    var H = view.H, sky = ctx.createLinearGradient(0, 0, 0, H * 0.8), lvl = g ? Math.min(1, T.height(g) / 40) : 0;
    sky.addColorStop(0, hsl(256 - lvl * 40, 62, 17 + lvl * 6)); sky.addColorStop(0.6, hsl(282 - lvl * 40, 58, 32 + lvl * 4)); sky.addColorStop(1, hsl(330 - lvl * 50, 72, 56));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, view.W, H);
    var gy = blockY(0);
    drawCity(gy, H);
    if (!g) { drawBlock((T.W - T.START_W) / 2, T.START_W, 0, hue(0)); return; }
    g.floors.forEach(function (f, i) { var y = blockY(i); if (y > -FH && y < H + FH) drawBlock(f.x, f.w, i, hue(i)); else delete blocks[i]; });
    if (mode !== 'play') rooftop();
    if (g.moving && mode === 'play') {
      drawCable(g.moving.x, g.moving.w, g.floors.length);
      drawBlock(g.moving.x, g.moving.w, g.floors.length, hue(g.floors.length));
      if (players > 1) { // outline the sliding block in the colour of the player whose turn it is
        ctx.strokeStyle = K.party.COLORS[turn]; ctx.lineWidth = 3;
        ctx.strokeRect(OX + g.moving.x * S, blockY(g.floors.length) - FH, g.moving.w * S, FH);
      }
    }
    falling.forEach(function (p) {
      var px = OX + p.x * S, pw = p.w * S, py = blockY(p.floor) + p.y;
      if (!p.art) p.art = paintBlock(pw, p.floor, p.h);
      ctx.save(); ctx.translate(px + pw / 2, py - FH / 2); ctx.rotate(p.rot); ctx.drawImage(p.art.c, -pw / 2 - PAD, -FH / 2, p.art.w, p.art.h); ctx.restore();
    });
    flashes.forEach(function (f) {
      var fl = g.floors[f.floor]; if (!fl) return;
      var t = 1 - f.age / 0.5, grow = f.age * 30, x = OX + fl.x * S, y = blockY(f.floor) - FH, w = fl.w * S;
      ctx.fillStyle = 'rgba(255,236,160,' + t * 0.45 + ')'; ctx.fillRect(x, y, w, FH);
      ctx.strokeStyle = 'rgba(255,205,80,' + t * 0.35 + ')'; ctx.lineWidth = 8; ctx.strokeRect(x - grow, y - grow / 3, w + grow * 2, FH + grow * 2 / 3);
      ctx.strokeStyle = 'rgba(255,244,205,' + t + ')'; ctx.lineWidth = 2.5; ctx.strokeRect(x - grow, y - grow / 3, w + grow * 2, FH + grow * 2 / 3);
    });
    bits.forEach(function (b) {
      ctx.fillStyle = (b.gold ? 'rgba(255,214,90,' : 'rgba(214,208,232,') + (1 - b.age / 0.6) * (b.gold ? 1 : 0.5) + ')';
      ctx.beginPath(); ctx.arc(b.x, blockY(b.floor) + b.y, b.gold ? b.r : b.r * (1 + b.age * 2), 0, 7); ctx.fill();
    });
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    for (var i = falling.length - 1; i >= 0; i--) { var p = falling[i]; p.vy += 1600 * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.y > view.H * 1.5) falling.splice(i, 1); }
    for (var j = flashes.length - 1; j >= 0; j--) { flashes[j].age += dt; if (flashes[j].age > 0.5) flashes.splice(j, 1); }
    for (var k = bits.length - 1; k >= 0; k--) { var d = bits[k]; d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.gold) d.vy += 320 * dt; if (d.age > 0.6) bits.splice(k, 1); }
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); syncBest(); syncParty(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = {
    state: function () { return g ? { mode: mode, floors: T.height(g), score: g.score, streak: g.streak, over: g.over, width: g.floors[g.floors.length - 1].w, players: players, turn: turn, points: pts.slice(0, players) } : { mode: mode }; },
    offset: function () { return g && g.moving ? g.moving.x - g.floors[g.floors.length - 1].x : null; } // QA helper for timing drops
  };
  K.ready();
})();
