/* Grumpy Bricks: paddle-and-ball arcade game. Canvas 2D, synthesised sounds. */
(function () {
  'use strict';
  var K = window.GLKit, B = window.BrickLogic, $ = K.$;
  K.init('Grumpy Bricks');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !B) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, S = 1, OX = 0, OY = 0;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var topPad = 52; // room for the HUD
    S = Math.min(view.W / (B.W + 3.2), (view.H - topPad) / (B.H + 3.2)); arena = null; sprites = {}; // 1.6 units each side keep the frame on screen
    OX = (view.W - B.W * S) / 2; OY = topPad + (view.H - topPad - B.H * S) / 2;
  }

  var POWER_STYLE = { wide: ['#29f0ff', 'W'], multi: ['#b6ff3b', 'M'], slow: ['#b66dff', 'S'], life: ['#ff5d8f', '♥'] };
  var mode = 'title', g = null, particles = [], keys = {}, pointerX = null, arena = null, sprites = {}, trails = [];
  var best = K.best('gl_brick_best'), screens = K.screens(['title', 'paused', 'clear', 'over']);

  function syncBest() { $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() : ''; }
  function hud() {
    $('hScore').textContent = g.score; $('hLevel').textContent = (g.level + 1) + '/' + B.LEVELS.length;
    $('hLives').textContent = g.lives > 0 ? new Array(g.lives + 1).join('♥') : '–';
  }
  function start() {
    g = B.createGame(); particles = []; trails = []; keys = {}; pointerX = null;
    mode = 'play'; screens.show(null); $('hud').hidden = false; hud();
    last = performance.now(); try { canvas.focus(); } catch (e) { /* ignore */ }
    K.announce('Level 1. Press space or tap to launch.');
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; keys = {}; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function launch() { if (mode === 'play' && g) B.launch(g); }
  function finish() {
    mode = 'over'; var isBest = best.submit(g.score);
    $('finalScore').textContent = g.score;
    $('overTitle').textContent = g.won ? 'You cleared every level!' : (isBest && g.score > 0 ? 'New best!' : 'Game over');
    $('overMsg').textContent = g.won ? 'All ' + B.LEVELS.length + ' levels done with ' + g.lives + ' lives left.' : 'You reached level ' + (g.level + 1) + '.';
    $('bestOver').textContent = 'Best: ' + best.get(); syncBest();
    K.sound.play(g.won ? 'win' : 'lose'); K.announce($('overTitle').textContent + ' Score ' + g.score + '.');
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 500);
  }

  $('playBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);
  $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume);
  $('pauseBtn').addEventListener('click', pause);
  $('nextBtn').addEventListener('click', function () { B.nextLevel(g); mode = 'play'; screens.show(null); hud(); last = performance.now(); K.announce('Level ' + (g.level + 1)); });
  K.onRestart(start); K.autoPause(pause); K.muteButton();

  window.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.l = true; pointerX = null; e.preventDefault(); }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.r = true; pointerX = null; e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'ArrowUp') { if (mode === 'play') { launch(); e.preventDefault(); } }
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = false;
  });
  function worldX(cx) { return (cx - OX) / S; }
  canvas.addEventListener('pointermove', function (e) { if (mode === 'play') pointerX = worldX(e.clientX); });
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play') return;
    pointerX = worldX(e.clientX);
    if (e.pointerType === 'mouse') launch(); else { canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointerup', function (e) { if (mode === 'play' && e.pointerType !== 'mouse') launch(); });

  function burst(x, y, c) { for (var i = 0; i < (K.reduceMotion ? 4 : 10); i++) { var a = Math.random() * 6.28, sp = K.rand(10, 40); particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: K.rand(0.3, 0.6), s: K.rand(0.6, 1.5), c: i % 3 ? c : '#fff3d0' }); } }

  var inRow = 0; // bricks since the ball last touched the paddle
  function update(dt) {
    var dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    var ev = B.step(g, dt, dir ? { dir: dir } : { targetX: pointerX });
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'break') { burst(e.x, e.y, '#ffb020'); K.sound.play('pop'); inRow++; if (inRow > 2) K.fx.combo(inRow, OX + e.x * S, OY + e.y * S); }
      else if (e.type === 'hit' || e.type === 'steel') K.sound.play('blip');
      else if (e.type === 'paddle') { inRow = 0; K.sound.play('place'); }
      else if (e.type === 'power') { K.sound.play('power'); K.announce('Power-up: ' + e.power); }
      else if (e.type === 'lifeLost' && !g.over) { inRow = 0; K.sound.play('boom'); K.fx.shake(1.3); K.announce(g.lives + ' lives left'); }
      else if (e.type === 'gameOver') { finish(); }
      else if (e.type === 'levelClear') {
        if (e.won) finish();
        else { mode = 'clear'; K.sound.play('win'); $('clearTitle').textContent = 'Level ' + (g.level + 1) + ' cleared!'; $('clearMsg').textContent = 'Score ' + g.score + ' · ' + g.lives + ' lives'; setTimeout(function () { screens.show('clear'); }, 300); }
      }
    }
    hud();
  }

  // Board art (2026-12-16): the arena and every brick, drop and ball are painted once per size into offscreen canvases
  // in world units, then reused each frame.
  function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function vgrad(x, y0, y1, stops) { var gr = x.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function sprite(key, w, h, pad, paint) { // a w x h picture with room around it for shadow or glow
    var s = sprites[key];
    if (!s) {
      var c = document.createElement('canvas'), k = S * view.DPR;
      c.width = Math.max(1, Math.ceil((w + pad * 2) * k)); c.height = Math.max(1, Math.ceil((h + pad * 2) * k));
      var x = c.getContext('2d'); x.setTransform(k, 0, 0, k, pad * k, pad * k); paint(x, w, h);
      s = sprites[key] = { c: c, pad: pad, w: c.width / k, h: c.height / k };
    }
    return s;
  }
  function put(s, x, y) { ctx.drawImage(s.c, x - s.pad, y - s.pad, s.w, s.h); }
  function paintArena() {
    var c = document.createElement('canvas'), D = view.DPR; c.width = canvas.width; c.height = canvas.height;
    var x = c.getContext('2d'), i, j, seed = 11, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    x.scale(D, D); x.fillStyle = vgrad(x, 0, view.H, [[0, '#14102e'], [1, '#07060f']]); x.fillRect(0, 0, view.W, view.H);
    x.translate(OX, OY); x.scale(S, S);
    x.fillStyle = vgrad(x, -1.6, B.H + 1.6, [[0, '#8f9bff'], [0.12, '#4a4fae'], [0.6, '#2a2c68'], [1, '#191a42']]); rr(x, -1.6, -1.6, B.W + 3.2, B.H + 3.2, 2.2); x.fill(); // metal rim
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 0.2; rr(x, -1.4, -1.4, B.W + 2.8, B.H + 2.8, 2); x.stroke();
    x.fillStyle = '#060512'; rr(x, -0.5, -0.5, B.W + 1, B.H + 1, 1.2); x.fill();
    x.beginPath(); x.rect(0, 0, B.W, B.H); x.clip();
    x.fillStyle = vgrad(x, 0, B.H, [[0, '#241c58'], [0.45, '#15123a'], [1, '#0b0920']]); x.fillRect(0, 0, B.W, B.H);
    [[22, 30, 46, '90,70,255'], [84, 62, 44, '255,60,150'], [40, 118, 50, '30,170,255']].forEach(function (n) {   // soft coloured light
      var gr = x.createRadialGradient(n[0], n[1], 0, n[0], n[1], n[2]); gr.addColorStop(0, 'rgba(' + n[3] + ',.16)'); gr.addColorStop(1, 'rgba(' + n[3] + ',0)'); x.fillStyle = gr; x.fillRect(0, 0, B.W, B.H);
    });
    x.strokeStyle = 'rgba(150,160,255,.07)'; x.lineWidth = 0.18; x.beginPath();                                  // hexagon floor
    for (j = 0; j * 6.06 < B.H + 8; j++) for (i = 0; i * 7 < B.W + 8; i++) {
      var hx = i * 7 + (j % 2 ? 3.5 : 0), hy = j * 6.06;
      x.moveTo(hx, hy - 4.04); x.lineTo(hx + 3.5, hy - 2.02); x.lineTo(hx + 3.5, hy + 2.02); x.lineTo(hx, hy + 4.04);
    }
    x.stroke();
    for (i = 0; i < 46; i++) { x.fillStyle = 'rgba(215,225,255,' + (0.1 + rnd() * 0.3).toFixed(2) + ')'; x.beginPath(); x.arc(rnd() * B.W, rnd() * B.H, 0.12 + rnd() * 0.22, 0, 6.283); x.fill(); }
    [[0, 0, 4, 0], [B.W, 0, B.W - 4, 0], [0, 0, 0, 5]].forEach(function (e) {                                    // the walls shade the floor
      var gr = x.createLinearGradient(e[0], e[1], e[2], e[3]); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, B.W, B.H);
    });
    return c;
  }
  var BRICK = { 1: ['#9be8ff', '#35c8ff', '#1487c4'], 2: ['#fff0a0', '#ffd93b', '#dd9a0c'], 3: ['#ffb0d6', '#ff5fae', '#c4246f'], power: ['#eaffb0', '#a6ee2e', '#5b9406'], steel: ['#dfe6f7', '#8791b3', '#48506e'] };
  function paintBrick(kind, cracked) {
    var c = BRICK[kind];
    return function (x, w, h) {
      if (kind === 'power') { x.fillStyle = 'rgba(182,255,59,.12)'; rr(x, -1, -1, w + 2, h + 2, 1.7); x.fill(); x.fillStyle = 'rgba(182,255,59,.2)'; rr(x, -0.5, -0.5, w + 1, h + 1, 1.3); x.fill(); }
      x.fillStyle = 'rgba(0,0,0,.45)'; rr(x, 0.25, 0.6, w, h, 0.8); x.fill();
      x.fillStyle = vgrad(x, 0, h, [[0, c[0]], [0.3, c[1]], [1, c[2]]]); rr(x, 0, 0, w, h, 0.8); x.fill();             // bevel
      x.fillStyle = vgrad(x, 0.6, h - 0.6, [[0, c[1]], [0.5, c[1]], [1, c[2]]]); rr(x, 0.6, 0.6, w - 1.2, h - 1.2, 0.5); x.fill(); // raised face
      x.fillStyle = vgrad(x, 0.6, h * 0.55, [[0, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,.06)']]); rr(x, 0.8, 0.7, w - 1.6, h * 0.36, 0.4); x.fill(); // gloss
      x.strokeStyle = K.INK; x.lineWidth = 0.42; rr(x, 0.21, 0.21, w - 0.42, h - 0.42, 0.75); x.stroke();
      if (kind === 1 || kind === 2 || kind === 3) K.face(x, w / 2 + (cracked ? 2 : 0), h / 2 + 0.05, h * 0.46, ['', 'sleepy', 'happy', 'angry'][kind]); // mood = hits left
      if (kind === 'steel') {
        x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 0.3; x.beginPath(); for (var i = 3; i < 7; i += 1.1) { x.moveTo(i + 0.7, 0.9); x.lineTo(i - 0.7, h - 0.9); } x.stroke(); // brushed metal
        [1.4, w - 1.4].forEach(function (rx) { x.fillStyle = '#2b3048'; x.beginPath(); x.arc(rx, h / 2, 0.55, 0, 6.283); x.fill(); x.fillStyle = '#cfd7ee'; x.beginPath(); x.arc(rx - 0.12, h / 2 - 0.15, 0.25, 0, 6.283); x.fill(); });
      }
      if (kind === 'power') { x.fillStyle = '#24400a'; x.beginPath(); for (var k = 0; k < 10; k++) { var a = k * 0.62832 - 1.5708, r = k % 2 ? 0.55 : 1.25; x.lineTo(w / 2 + Math.cos(a) * r, h / 2 + 0.1 + Math.sin(a) * r); } x.fill(); } // star: always drops a power-up
      if (cracked) {
        [['rgba(255,255,255,.4)', 0.16], ['rgba(30,5,10,.75)', 0]].forEach(function (p) {
          x.strokeStyle = p[0]; x.lineWidth = 0.26; x.beginPath(); x.moveTo(2 + p[1], 0.3 + p[1]); x.lineTo(3.6 + p[1], 1.7 + p[1]); x.lineTo(2.9 + p[1], 2.6 + p[1]); x.lineTo(4 + p[1], h - 0.3); x.moveTo(3.6 + p[1], 1.7 + p[1]); x.lineTo(5.6 + p[1], 2.1 + p[1]); x.lineTo(6.6 + p[1], 1.2 + p[1]); x.stroke();
        });
      }
    };
  }
  function brickSprite(b) {
    var kind = b.steel ? 'steel' : b.power ? 'power' : Math.min(3, b.hp), cracked = !b.steel && b.maxHp > 1 && b.hp < b.maxHp;
    return sprite('b' + kind + cracked, b.w, b.h, 1.2, paintBrick(kind, cracked));
  }
  function paintDrop(st) {
    return function (x, w, h) {
      x.globalAlpha = 0.22; x.fillStyle = st[0]; rr(x, -0.8, -0.8, w + 1.6, h + 1.6, 2.6); x.fill(); x.globalAlpha = 1;
      x.fillStyle = st[0]; rr(x, 0, 0, w, h, h / 2); x.fill();
      x.fillStyle = vgrad(x, 0, h, [[0, 'rgba(255,255,255,.65)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.35)']]); x.fill();
      x.strokeStyle = K.INK; x.lineWidth = 0.42; rr(x, 0.1, 0.1, w - 0.2, h - 0.2, h / 2 - 0.1); x.stroke(); x.fillStyle = K.INK; x.font = '900 3px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(st[1], w / 2, h / 2 + 0.15);
    };
  }
  function paintPaddle(x, w, h) {
    x.fillStyle = 'rgba(255,170,60,.1)'; rr(x, -1.6, -1.4, w + 3.2, h + 2.8, 2.6); x.fill(); x.fillStyle = 'rgba(255,170,60,.16)'; rr(x, -0.8, -0.7, w + 1.6, h + 1.4, 2); x.fill(); // glow
    x.fillStyle = vgrad(x, 0, h, [[0, '#ffc2e2'], [0.3, '#ff6fb1'], [1, '#c4246f']]); rr(x, 0, 0, w, h, h / 2); x.fill();
    x.save(); x.clip();
    [0, w - 3.4].forEach(function (cx) { x.fillStyle = vgrad(x, 0, h, [[0, '#f1ffc2'], [0.4, '#c6ff3d'], [1, '#7fb010']]); x.fillRect(cx, 0, 3.4, h); });                    // steel caps
    x.fillStyle = 'rgba(60,20,0,.5)'; x.fillRect(3.4, 0, 0.25, h); x.fillRect(w - 3.65, 0, 0.25, h); x.restore();
    x.fillStyle = 'rgba(255,255,255,.7)'; rr(x, 1.6, 0.4, w - 3.2, 0.5, 0.25); x.fill();
    x.strokeStyle = K.INK; x.lineWidth = 0.42; rr(x, 0.1, 0.1, w - 0.2, h - 0.2, h / 2 - 0.1); x.stroke(); K.face(x, w / 2, h / 2 + 0.1, h * 0.52, 'cool');
  }
  function paintBall(x, w) {
    var r = w / 2, gl = x.createRadialGradient(r, r, r * 0.7, r, r, r * 2.4); gl.addColorStop(0, 'rgba(140,215,255,.5)'); gl.addColorStop(1, 'rgba(140,215,255,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(r, r, r * 2.4, 0, 6.283); x.fill();
    var bg = x.createRadialGradient(r * 0.65, r * 0.6, r * 0.1, r, r, r); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.55, '#dcebff'); bg.addColorStop(1, '#7fa6e8');
    x.fillStyle = bg; x.beginPath(); x.arc(r, r, r, 0, 6.283); x.fill(); x.strokeStyle = K.INK; x.lineWidth = r * 0.16; x.beginPath(); x.arc(r, r, r * 0.92, 0, 6.283); x.stroke(); K.face(x, r, r, r * 0.85, 'happy');
  }
  /** Short light trail behind each moving ball (drawing only; kept apart from the game state). */
  function trailStep(dt) {
    trails.forEach(function (t) { t.age += dt; });
    trails = trails.filter(function (t) { return t.age < 0.16; });
    if (g && mode === 'play' && !K.reduceMotion) g.balls.forEach(function (b) { if (!b.stuck) trails.push({ x: b.x, y: b.y, r: b.r, age: 0 }); });
  }
  function draw() {
    if (!arena) arena = paintArena();
    ctx.drawImage(arena, 0, 0, view.W, view.H);
    ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
    if (g) {
      g.bricks.forEach(function (b) { put(brickSprite(b), b.x, b.y); });
      ctx.fillStyle = '#7fd0ff';
      trails.forEach(function (t) { var k = 1 - t.age / 0.16; ctx.globalAlpha = k * 0.22; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * (0.3 + 0.65 * k), 0, 6.283); ctx.fill(); });
      ctx.globalAlpha = 1;
      g.drops.forEach(function (d) { put(sprite('d' + d.type, 6.6, 4, 1, paintDrop(POWER_STYLE[d.type])), d.x - 3.3, d.y - 2); });
      var p = g.paddle; put(sprite('p' + p.w, p.w, B.PADDLE_H, 1.8, paintPaddle), p.x - p.w / 2, B.PADDLE_Y);
      g.balls.forEach(function (b) { put(sprite('ball', b.r * 2, b.r * 2, b.r * 1.5, paintBall), b.x - b.r, b.y - b.r); });
      if (mode === 'play' && g.balls.length === 1 && g.balls[0].stuck) {
        ctx.fillStyle = 'rgba(238,240,255,.75)'; ctx.font = '700 3.6px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(K.isTouch ? 'Tap to launch' : 'Click or press Space to launch', B.W / 2, B.PADDLE_Y - 12);
      }
      if (g.fx.wide > 0 || g.fx.slow > 0) {
        ctx.font = '700 3px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#a3a9d6';
        ctx.fillText((g.fx.wide > 0 ? 'WIDE ' + Math.ceil(g.fx.wide) + 's  ' : '') + (g.fx.slow > 0 ? 'SLOW ' + Math.ceil(g.fx.slow) + 's' : ''), 2, B.H - 3);
      }
    }
    particles.forEach(function (q) { ctx.globalAlpha = Math.max(0, 1 - q.age / q.life); ctx.fillStyle = q.c; ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); });
    ctx.globalAlpha = 1; ctx.restore();
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    for (var i = particles.length - 1; i >= 0; i--) { var q = particles[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.age > q.life) particles.splice(i, 1); }
    trailStep(dt);
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); syncBest(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = { state: function () { return g ? { mode: mode, level: g.level, lives: g.lives, score: g.score, bricks: B.remaining(g), balls: g.balls.length } : { mode: mode }; } };
  K.ready();
})();
