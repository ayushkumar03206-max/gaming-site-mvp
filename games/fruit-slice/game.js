/* Splat Salad: swipe to slice tossed fruit in a 60-second round. Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, F = window.SliceLogic, $ = K.$;
  K.init('Splat Salad');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !F) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 };
  function resize() { view = K.fitCanvas(canvas, ctx); sprites = {}; if (g) F.resize(g, view.W, view.H); }

  var mode = 'title', g = null, trail = [], down = false, lastPt = null, splats = [], pops = [], drops = [], flash = 0, sprites = {};
  var best = K.best('gl_fruit_best'), screens = K.screens(['title', 'paused', 'over']);
  function syncBest() { $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() : ''; }

  function start() {
    g = F.createGame(view.W, view.H); trail = []; splats = []; pops = []; drops = []; down = false; lastPt = null; flash = 0;
    mode = 'play'; screens.show(null); $('hud').hidden = false; last = performance.now();
    K.announce('Round started. 60 seconds.');
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; down = false; lastPt = null; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function finish() {
    mode = 'over'; var isBest = best.submit(g.score);
    $('finalScore').textContent = g.score; $('oSliced').textContent = g.sliced; $('oCombo').textContent = g.bestCombo; $('oBombs').textContent = g.bombs;
    $('overTitle').textContent = isBest && g.score > 0 ? 'New best!' : "Time's up!";
    $('bestOver').textContent = 'Best: ' + best.get(); syncBest();
    K.sound.play(isBest && g.score > 0 ? 'win' : 'done'); if (!isBest) K.fx.confetti(40); K.announce("Time's up. Score " + g.score + '.');
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 400);
  }
  $('playBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);
  $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume);
  $('pauseBtn').addEventListener('click', pause);
  K.onRestart(start); K.autoPause(pause); K.muteButton();
  window.addEventListener('keydown', function (e) {
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if ((e.code === 'Enter' || e.code === 'KeyR') && mode === 'over') start();
  });

  function pt(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function swipeTo(p) {
    if (lastPt) handle(F.slice(g, lastPt.x, lastPt.y, p.x, p.y));
    lastPt = p; trail.push({ x: p.x, y: p.y, age: 0 });
  }
  canvas.addEventListener('pointerdown', function (e) { if (mode !== 'play') return; down = true; lastPt = null; canvas.setPointerCapture(e.pointerId); swipeTo(pt(e)); });
  canvas.addEventListener('pointermove', function (e) { if (mode === 'play' && down) swipeTo(pt(e)); });
  function up() { down = false; lastPt = null; }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  function handle(ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'slice') {
        K.sound.play('slice');
        splash(e);
        if (e.combo > 2) K.fx.combo(e.combo, e.x, e.y - 50);
        pops.push({ x: e.x, y: e.y, t: e.combo > 1 ? '+' + e.pts + '  x' + e.combo : '+' + e.pts, age: 0 });
      } else if (e.type === 'bomb') {
        K.sound.play('boom'); K.fx.burst(e.x, e.y, { n: 28, color: '#ff8a3d', size: 1.8 }); K.fx.shake(2); flash = K.reduceMotion ? 0.15 : 0.35;
        pops.push({ x: e.x, y: e.y, t: '-' + F.BOMB_PENALTY + 's', age: 0, bad: true });
        K.announce('Bomb! Minus ' + F.BOMB_PENALTY + ' seconds');
      } else if (e.type === 'timeUp') finish();
    }
  }

  /** Juice: a stain of overlapping blobs on the wood, plus a few drops that fly off (fewer with reduced motion). */
  function splash(e) {
    var r = K.rand(14, 24), blobs = [[0, 0, r * 0.8]], i, a, d;
    for (i = 0; i < 9; i++) { a = i * 0.7 + K.rand(0, 0.5); d = r * K.rand(0.5, 1.7); blobs.push([Math.cos(a) * d, Math.sin(a) * d, r * (d > r ? K.rand(0.08, 0.2) : K.rand(0.3, 0.5))]); }
    splats.push({ x: e.x, y: e.y, c: e.color, age: 0, blobs: blobs });
    for (i = 0; i < (K.reduceMotion ? 0 : 9) && drops.length < 90; i++) { a = K.rand(0, 6.283); d = K.rand(70, 260); drops.push({ x: e.x, y: e.y, vx: Math.cos(a) * d, vy: Math.sin(a) * d - 80, r: K.rand(1.5, 4), c: e.color, age: 0 }); }
  }

  function update(dt) {
    handle(F.step(g, dt));
    $('hScore').textContent = g.score; $('hTime').textContent = Math.ceil(g.time);
    $('hTime').parentNode.classList.toggle('warn', g.time <= 10);
    $('hCombo').textContent = g.comboTimer > 0 && g.combo > 1 ? 'x' + g.combo : '–';
  }

  // Fruit art (2026-12-16): every fruit, half and bomb is drawn once per size into an offscreen sprite and reused.
  // The skin turns with the fruit; the light (shade sprite) stays at the top left, so it reads as a solid ball.
  function sprite(key, r, paint) {
    var id = key + Math.round(r * 8);
    if (!sprites[id]) {
      var R = r * 1.6, c = document.createElement('canvas'); c.width = c.height = Math.max(2, Math.ceil(R * 2 * view.DPR));
      var x = c.getContext('2d'); x.setTransform(c.width / (R * 2) * r, 0, 0, c.width / (R * 2) * r, c.width / 2, c.height / 2); // 1 unit = r
      x.lineCap = x.lineJoin = 'round'; paint(x); sprites[id] = c;
    }
    return sprites[id];
  }
  function stamp(img, x, y, r, rot) {
    var R = r * 1.6;
    if (!rot) { ctx.drawImage(img, x - R, y - R, R * 2, R * 2); return; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(img, -R, -R, R * 2, R * 2); ctx.restore();
  }
  function disc(x, cx, cy, r, fill) { x.fillStyle = fill; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill(); }
  function oval(x, cx, cy, rx, ry, rot, fill) { x.fillStyle = fill; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 6.2832); x.fill(); }
  function radial(x, cx, cy, r0, r1, stops) { var g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  var SKIN = { // [light, main, deep]
    melon: ['#6fe08a', '#2fae5d', '#14713a'], orange: ['#ffc457', '#ff9a1f', '#d96400'], apple: ['#ff7d7d', '#ee2b45', '#9c0f2c'],
    lime: ['#d2f56a', '#97d92c', '#578f0c'], plum: ['#b98aff', '#7f3fe0', '#431a8f'], star: ['#fff0a0', '#ffd23f', '#e59a0a']
  };
  function starPath(x, r, inner) {
    x.beginPath();
    for (var i = 0; i < 5; i++) { // rounded ribs, like a real star fruit seen end on
      var a = i * 1.25664 - 1.5708, b = a + 0.62832;
      if (!i) x.moveTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r); else x.lineTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r);
      x.quadraticCurveTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08, Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r);
      x.lineTo(Math.cos(b) * r * inner, Math.sin(b) * r * inner);
    }
    x.closePath();
  }
  function paintSkin(x, k) {
    var c = SKIN[k], i, j, a;
    if (k === 'star') {
      starPath(x, 1, 0.52); x.fillStyle = radial(x, 0, 0, 0.1, 1.05, [[0, c[0]], [0.55, c[1]], [1, c[2]]]); x.fill();
      x.strokeStyle = K.INK; x.lineWidth = 0.09; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 0.06; x.beginPath();
      for (i = 0; i < 5; i++) { a = i * 1.25664 - 1.5708; x.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2); x.lineTo(Math.cos(a) * 0.85, Math.sin(a) * 0.85); }
      x.stroke(); return;
    }
    disc(x, 0, 0, 1, c[1]);
    x.save(); x.beginPath(); x.arc(0, 0, 1, 0, 6.2832); x.clip();
    if (k === 'melon') {                                                        // dark wavy stripes from pole to pole
      x.strokeStyle = c[2]; x.lineWidth = 0.15;
      for (i = -3; i <= 3; i++) {
        x.beginPath();
        for (j = 0; j <= 16; j++) { var t = j / 16 * Math.PI, w = Math.sin(t); x.lineTo(i * 0.31 * w + (j % 2 ? 0.045 : -0.045), -Math.cos(t)); }
        x.stroke();
      }
    } else if (k === 'orange' || k === 'lime') {                                // pores in the peel
      for (i = 0; i < 70; i++) { a = i * 2.39996; j = Math.sqrt(i / 70) * 0.97; disc(x, Math.cos(a) * j, Math.sin(a) * j, 0.022, i % 2 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.2)'); }
    } else if (k === 'apple') {                                                 // yellow blush near the stem and fine streaks
      x.fillStyle = radial(x, 0, -0.9, 0.05, 1, [[0, 'rgba(255,214,90,.85)'], [1, 'rgba(255,214,90,0)']]); x.fillRect(-1, -1, 2, 2);
      x.strokeStyle = 'rgba(120,0,24,.22)'; x.lineWidth = 0.03;
      for (i = -5; i <= 5; i++) { x.beginPath(); x.moveTo(i * 0.06, -0.85); x.quadraticCurveTo(i * 0.24, -0.1, i * 0.14, 0.8); x.stroke(); }
    } else {                                                                    // plum: the crease and a pale bloom
      x.strokeStyle = 'rgba(40,10,90,.55)'; x.lineWidth = 0.06; x.beginPath(); x.moveTo(0, -1); x.quadraticCurveTo(0.45, 0, 0.05, 1); x.stroke();
      oval(x, -0.3, 0.1, 0.4, 0.6, 0.3, 'rgba(225,205,255,.16)');
    }
    x.restore(); inkRing(x);
    if (k === 'lime') { disc(x, 0, -0.98, 0.14, c[1]); disc(x, 0, -1.02, 0.07, c[2]); return; }
    if (k === 'orange') { disc(x, 0, -0.86, 0.13, '#3c7a2a'); disc(x, 0, -0.86, 0.06, '#c9d98a'); return; }
    oval(x, 0, -0.9, 0.26, 0.09, 0, 'rgba(0,0,0,.3)');                          // dimple, stem, leaf
    x.strokeStyle = k === 'melon' ? '#5f8f3a' : '#6b4424'; x.lineWidth = 0.1; x.beginPath(); x.moveTo(0, -0.9); x.quadraticCurveTo(0.02, -1.15, 0.12, -1.27); x.stroke();
    if (k !== 'melon') {
      x.fillStyle = '#3fae4d'; x.beginPath(); x.moveTo(0.05, -1.05); x.quadraticCurveTo(0.3, -1.42, 0.68, -1.2); x.quadraticCurveTo(0.42, -0.92, 0.05, -1.05); x.fill();
      x.strokeStyle = 'rgba(10,70,25,.6)'; x.lineWidth = 0.03; x.beginPath(); x.moveTo(0.08, -1.06); x.quadraticCurveTo(0.35, -1.18, 0.6, -1.19); x.stroke();
    }
  }
  function paintShade(x) {
    disc(x, 0, 0, 1, radial(x, -0.35, -0.4, 0.1, 1.42, [[0, 'rgba(255,255,255,.3)'], [0.35, 'rgba(255,255,255,0)'], [0.6, 'rgba(0,0,0,.04)'], [1, 'rgba(20,0,20,.58)']]));
    x.strokeStyle = 'rgba(255,225,180,.25)'; x.lineWidth = 0.05; x.beginPath(); x.arc(0, 0, 0.95, 0.5, 1.9); x.stroke(); // light bounced off the wood
    oval(x, -0.4, -0.46, 0.27, 0.16, -0.75, 'rgba(255,255,255,.62)'); disc(x, -0.66, -0.12, 0.05, 'rgba(255,255,255,.5)');
  }
  function paintShadow(x) { disc(x, 0, 0, 1.25, radial(x, 0, 0, 0.5, 1.25, [[0, 'rgba(0,0,0,.5)'], [0.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']])); }
  /** Lower half of a fruit: the skin bowl below and the cut face as an ellipse on top. */
  function paintHalf(x, k) {
    var c = SKIN[k], i, a;
    x.save(); x.beginPath(); x.rect(-1.6, 0, 3.2, 1.6); x.clip();
    if (k === 'star') paintSkin(x, k);
    else {
      paintSkin(x, k);
      disc(x, 0, 0, 1, radial(x, -0.3, 0.1, 0.2, 1.15, [[0, 'rgba(255,255,255,.18)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(20,0,20,.5)']]));
    }
    x.restore();
    var f = k === 'star' ? 0.8 : 1;
    x.save(); x.scale(f, 0.36 * f);                                            // cut face, squashed circle
    disc(x, 0, 0, 1, c[2]); disc(x, 0, 0, 0.95, k === 'melon' ? '#d9f5c4' : k === 'plum' ? '#8a48d8' : k === 'apple' ? '#ffdf9a' : k === 'star' ? c[1] : '#fff6dc');
    var flesh = { melon: ['#ff8a8f', '#f2384f'], orange: ['#ffc766', '#ff9a1f'], apple: ['#fffbe9', '#ffedbd'], lime: ['#eaffa8', '#b4e645'], plum: ['#ffd9a0', '#f7a24e'], star: ['#fff9cf', '#ffe67a'] }[k];
    disc(x, 0, 0, 0.84, radial(x, 0, 0, 0.1, 0.84, [[0, flesh[0]], [1, flesh[1]]]));
    if (k === 'orange' || k === 'lime') {
      x.strokeStyle = 'rgba(255,253,235,.95)'; x.lineWidth = 0.07; x.beginPath();
      for (i = 0; i < 8; i++) { a = i * 0.7854 + 0.2; x.moveTo(0, 0); x.lineTo(Math.cos(a) * 0.86, Math.sin(a) * 0.86); }
      x.stroke(); disc(x, 0, 0, 0.1, '#fffbe6');
    } else if (k === 'melon') {
      for (i = 0; i < 9; i++) { a = i * 0.6981 + 0.3; oval(x, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.05, 0.1, a + 1.57, '#3a0d16'); }
    } else if (k === 'apple') {
      oval(x, 0, 0, 0.3, 0.3, 0, 'rgba(214,170,90,.45)'); oval(x, -0.13, 0, 0.07, 0.18, 0.2, '#5a2f14'); oval(x, 0.13, 0, 0.07, 0.18, -0.2, '#5a2f14');
    } else if (k === 'plum') { disc(x, 0, 0, 0.36, '#7a3d1c'); oval(x, -0.08, -0.1, 0.16, 0.12, 0, '#b06a38'); } else {
      for (i = 0; i < 5; i++) { a = i * 1.25664 + 0.3; oval(x, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.05, 0.13, a + 1.57, '#8a5a10'); }
    }
    oval(x, -0.35, -0.4, 0.35, 0.16, -0.2, 'rgba(255,255,255,.35)');            // wet shine
    x.restore();
  }
  function paintBomb(x) {
    disc(x, 0, 0, 1, radial(x, -0.35, -0.4, 0.05, 1.4, [[0, '#6d7390'], [0.35, '#2b2e42'], [1, '#07080f']]));
    x.strokeStyle = '#ff4d6d'; x.lineWidth = 0.12; x.beginPath(); x.arc(0, 0, 0.95, 0, 6.2832); x.stroke();
    x.lineWidth = 0.2; x.strokeStyle = 'rgba(60,0,15,.8)'; x.beginPath(); x.moveTo(-0.32, -0.26); x.lineTo(0.32, 0.38); x.moveTo(0.32, -0.26); x.lineTo(-0.32, 0.38); x.stroke();
    x.strokeStyle = '#ff5c7a'; x.beginPath(); x.moveTo(-0.32, -0.32); x.lineTo(0.32, 0.32); x.moveTo(0.32, -0.32); x.lineTo(-0.32, 0.32); x.stroke();
    oval(x, -0.42, -0.52, 0.22, 0.11, -0.7, 'rgba(255,255,255,.55)'); x.strokeStyle = '#fff'; x.lineWidth = 0.09; x.beginPath(); x.moveTo(-0.58, -0.62); x.lineTo(-0.2, -0.46); x.moveTo(0.58, -0.62); x.lineTo(0.2, -0.46); x.stroke();
  }
  function paintFuse(x) {
    x.fillStyle = '#4b5068'; x.fillRect(-0.24, -1.14, 0.48, 0.24); x.fillStyle = '#8d93ad'; x.fillRect(-0.24, -1.14, 0.48, 0.07);
    x.strokeStyle = '#7d5c30'; x.lineWidth = 0.13; x.beginPath(); x.moveTo(0, -1.1); x.quadraticCurveTo(0.3, -1.5, 0.7, -1.36); x.stroke();
    x.strokeStyle = '#e0bd85'; x.lineWidth = 0.05; x.stroke();
  }
  function paintGlow(x) { disc(x, 0, 0, 1.5, radial(x, 0, 0, 0.7, 1.5, [[0, 'rgba(255,60,95,.55)'], [1, 'rgba(255,60,95,0)']])); }

  var FACES = { melon: 'cool', orange: 'happy', apple: 'happy', lime: 'wow', plum: 'sleepy', star: 'cool' };
  function inkRing(x) { x.strokeStyle = K.INK; x.lineWidth = 0.09; x.beginPath(); x.arc(0, 0, 0.97, 0, 6.2832); x.stroke(); }
  function drawFruit(x, y, r, kind, rot) {
    var k = kind.k;
    stamp(sprite('shadow', r, paintShadow), x + r * 0.16, y + r * 0.24, r, 0);
    stamp(sprite(k, r, function (c) { paintSkin(c, k); }), x, y, r, rot);
    if (k !== 'star') stamp(sprite('shade', r, paintShade), x, y, r, 0);
    stamp(sprite('face-' + k, r, function (c) { K.face(c, 0, k === 'star' ? 0.04 : 0.12, k === 'star' ? 0.55 : 0.72, FACES[k]); }), x, y, r, Math.sin(rot) * 0.18); // faces stay upright
  }
  function drawBomb(x, y, r, rot) {
    stamp(sprite('glow', r, paintGlow), x, y, r, 0);
    stamp(sprite('fuse', r, paintFuse), x, y, r, rot);
    stamp(sprite('bomb', r, paintBomb), x, y, r, 0);                            // the cross stays upright so a bomb is easy to spot
    var a = rot - 1.095, sx = x + Math.cos(a) * r * 1.53, sy = y + Math.sin(a) * r * 1.53, f = r * (K.reduceMotion ? 0.2 : K.rand(0.15, 0.3));
    disc(ctx, sx, sy, f * 2, 'rgba(255,140,40,.3)'); disc(ctx, sx, sy, f, '#ffb02e'); disc(ctx, sx, sy, f * 0.5, '#fffbe0');
  }
  function drawHalf(q) {
    var gap = q.side * q.r * 0.6 * Math.min(1, q.age * 5); // the halves part across the cut
    var k = q.kind.k; // the cut starts along the swipe, then each half tumbles its own way (q.rot also holds the old spin)
    stamp(sprite('half-' + k, q.r, function (c) { paintHalf(c, k); }), q.x - Math.sin(q.ang) * gap, q.y + Math.cos(q.ang) * gap, q.r, q.ang + (q.side > 0 ? 0 : Math.PI) + q.side * 3 * q.age);
  }

  // backdrop (2026-12-01): a dark wooden plank wall with grain and a soft spotlight, drawn once per size and reused
  var wall = null;
  function woodWall(W, H) {
    var D = view.DPR;
    if (wall && wall.width === Math.round(W * D) && wall.height === Math.round(H * D)) return wall;
    var c = document.createElement('canvas'); c.width = Math.round(W * D); c.height = Math.round(H * D); var x = c.getContext('2d'); x.scale(D, D);
    var pw = Math.max(60, Math.round(W / 9)), seed = 3, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (var px = 0, i = 0; px < W; px += pw, i++) {
      var l = 18 + rnd() * 6, gr = x.createLinearGradient(px, 0, px + pw, 0);
      gr.addColorStop(0, 'hsl(24 40% ' + (l - 3) + '%)'); gr.addColorStop(0.5, 'hsl(24 42% ' + l + '%)'); gr.addColorStop(1, 'hsl(24 40% ' + (l - 4) + '%)');
      x.fillStyle = gr; x.fillRect(px, 0, pw, H);
      x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1;
      for (var k = 0; k < 7; k++) {                                   // grain
        var gx = px + 6 + rnd() * (pw - 12), amp = 2 + rnd() * 4;
        x.beginPath(); x.moveTo(gx, 0);
        for (var y = 0; y <= H; y += 40) x.lineTo(gx + Math.sin(y / 90 + k) * amp, y);
        x.stroke();
      }
      if (rnd() < 0.6) { x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(px + pw * (0.3 + rnd() * 0.4), rnd() * H, 5, 9, 0, 0, 6.283); x.fill(); } // knot
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(px, 0, 3, H);         // gap between planks
      x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(px + 3, 0, 1, H);
    }
    var v = x.createRadialGradient(W / 2, H * 0.4, Math.min(W, H) * 0.15, W / 2, H * 0.5, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(255,220,170,.10)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
    wall = c; return c;
  }
  function draw() {
    var W = view.W, H = view.H;
    ctx.drawImage(woodWall(Math.round(W), Math.round(H)), 0, 0, W, H);
    splats.forEach(function (s) { ctx.globalAlpha = Math.max(0, 0.5 - s.age * 0.167); ctx.fillStyle = s.c; ctx.beginPath(); s.blobs.forEach(function (b) { ctx.moveTo(s.x + b[0] + b[2], s.y + b[1]); ctx.arc(s.x + b[0], s.y + b[1], b[2], 0, 6.283); }); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (g) {
      g.halves.forEach(drawHalf);
      g.items.forEach(function (it) { if (it.delay > 0) return; if (it.bomb) drawBomb(it.x, it.y, it.r, it.rot); else drawFruit(it.x, it.y, it.r, it.kind, it.rot); });
    }
    drops.forEach(function (d) { ctx.globalAlpha = Math.max(0, 1 - d.age / 0.6); disc(ctx, d.x, d.y, d.r, d.c); });
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2 && trail.length > 1; pass++) {                  // blade: a blue glow, then a white edge
      for (var i = 1; i < trail.length; i++) {
        var a = trail[i - 1], b = trail[i], life = 1 - b.age / 0.18;
        if (life <= 0) continue;
        ctx.strokeStyle = pass ? 'rgba(245,253,255,' + life + ')' : 'rgba(90,200,255,' + life * 0.4 + ')'; ctx.lineWidth = pass ? 1 + 6 * life : 5 + 15 * life;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    pops.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.9); ctx.fillStyle = p.bad ? '#ff8fa5' : '#c6ff3d';
      ctx.font = '900 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = K.INK; ctx.lineWidth = 8; ctx.strokeText(p.t, p.x, p.y - p.age * 40); ctx.fillText(p.t, p.x, p.y - p.age * 40);
    });
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.7, flash * 2) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    for (var i = trail.length - 1; i >= 0; i--) { trail[i].age += dt; if (trail[i].age > 0.18) trail.splice(i, 1); }
    for (var j = splats.length - 1; j >= 0; j--) { splats[j].age += dt; if (splats[j].age > 3) splats.splice(j, 1); }
    for (var k = pops.length - 1; k >= 0; k--) { pops[k].age += dt; if (pops[k].age > 0.9) pops.splice(k, 1); }
    for (var m = drops.length - 1; m >= 0; m--) { var d = drops[m]; d.age += dt; d.vy += 700 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.age > 0.6) drops.splice(m, 1); }
    if (flash > 0) flash -= dt;
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); syncBest(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = { state: function () { return g ? { mode: mode, score: g.score, time: g.time, items: g.items.length, sliced: g.sliced } : { mode: mode }; } };
  K.ready();
})();
