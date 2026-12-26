/* Bubble Besties: aim, bounce and pop groups of three. Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, B = window.BubbleLogic, $ = K.$;
  K.init('Bubble Besties');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !B) { K.fail('Your browser could not start the game canvas.'); return; }

  // colours + a symbol each, so colour is never the only cue
  var COLORS = [['#ff4d6d', '●'], ['#29b6ff', '■'], ['#3ddc84', '▲'], ['#ffd23f', '★'], ['#b66dff', '◆'], ['#ff8a3d', '✚']];
  var view = { W: 1, H: 1 }, S = 1, OX = 0, OY = 0;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var top = 52; S = Math.min(view.W / B.W, (view.H - top) / B.H);
    OX = (view.W - B.W * S) / 2; OY = top + (view.H - top - B.H * S) / 2;
    sprites = {}; field = null; // redraw the cached art at the new size
  }
  var mode = 'title', g = null, angle = 0, aiming = false, keys = {}, fx = [], best = K.best('gl_bubble_best');
  var screens = K.screens(['title', 'paused', 'clear', 'over']);

  function syncBest() { $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() : ''; }
  function hud() { $('hScore').textContent = g.score; $('hLevel').textContent = g.level; $('hDrop').textContent = B.MISSES_PER_DROP - g.misses; }
  function start() { g = B.createGame(); fx = []; angle = 0; keys = {}; mode = 'play'; screens.show(null); $('hud').hidden = false; hud(); last = performance.now(); K.announce('Level 1.'); }
  function pause() { if (mode !== 'play') return; mode = 'paused'; keys = {}; aiming = false; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function finish() {
    mode = 'over'; var isBest = best.submit(g.score);
    $('finalScore').textContent = g.score; $('overMsg').textContent = 'You reached level ' + g.level + '.';
    $('overTitle').textContent = isBest && g.score > 0 ? 'New best!' : 'The bubbles reached the line';
    $('bestOver').textContent = 'Best: ' + best.get(); syncBest(); K.sound.play('lose'); K.announce($('overTitle').textContent);
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 600);
  }
  function shoot() { if (mode === 'play' && B.fire(g, angle)) K.sound.play('shoot'); }
  function swap() { if (mode === 'play') { B.swap(g); K.sound.play('blip'); } }

  $('playBtn').addEventListener('click', start); $('againBtn').addEventListener('click', start); $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume); $('pauseBtn').addEventListener('click', pause); $('swapBtn').addEventListener('click', swap);
  $('nextBtn').addEventListener('click', function () { B.nextLevel(g); mode = 'play'; screens.show(null); hud(); K.announce('Level ' + g.level); });
  K.onRestart(start); K.autoPause(pause); K.muteButton();

  window.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.l = true; e.preventDefault(); }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.r = true; e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); shoot(); }
    if (e.code === 'KeyX' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') swap();
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if (e.code === 'Enter' && mode === 'over') start();
  });
  window.addEventListener('keyup', function (e) { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = false; });
  function aimAt(e) {
    var x = (e.clientX - OX) / S, y = (e.clientY - OY) / S;
    var dy = B.SHOOTER.y - y; if (dy < 4) dy = 4;
    angle = Math.max(-1.4, Math.min(1.4, Math.atan2(x - B.SHOOTER.x, dy)));
  }
  function onShooter(e) { var x = (e.clientX - OX) / S, y = (e.clientY - OY) / S; return Math.hypot(x - B.SHOOTER.x - 14, y - B.SHOOTER.y) < 7; }
  canvas.addEventListener('pointermove', function (e) { if (mode === 'play' && (e.pointerType === 'mouse' || aiming)) aimAt(e); });
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play') return;
    if (onShooter(e)) { swap(); return; }
    aimAt(e);
    if (e.pointerType === 'mouse') shoot(); else { aiming = true; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointerup', function (e) { if (aiming && mode === 'play') { aimAt(e); shoot(); } aiming = false; });
  canvas.addEventListener('pointercancel', function () { aiming = false; });

  function update(dt) {
    if (keys.l) angle = Math.max(-1.4, angle - 1.6 * dt);
    if (keys.r) angle = Math.min(1.4, angle + 1.6 * dt);
    var ev = B.step(g, dt), pops = 0, drops = 0, px = 0, py = 0;
    ev.forEach(function (e) {
      if (e.type === 'pop') { pops++; px += e.x; py += e.y; burst(e.x, e.y, COLORS[e.v] ? COLORS[e.v][0] : '#fff'); }
      else if (e.type === 'drop') { drops++; fx.push({ x: e.x, y: e.y, vy: 0, v: e.v, age: 0, drop: true }); }
      else if (e.type === 'bounce') K.sound.play('blip');
      else if (e.type === 'land' && !pops) K.sound.play('place');
      else if (e.type === 'ceiling') { K.sound.play('hit'); K.fx.shake(0.8); K.announce('The ceiling moved down.'); }
      else if (e.type === 'levelClear') { mode = 'clear'; K.sound.play('win'); $('clearTitle').textContent = 'Level ' + g.level + ' cleared!'; $('clearMsg').textContent = 'Score ' + g.score; setTimeout(function () { screens.show('clear'); }, 400); }
      else if (e.type === 'gameOver') finish();
    });
    if (pops) {
      K.sound.play('pop', Math.min(10, pops + drops - 3)); px = OX + px / pops * S; py = OY + py / pops * S;
      if (pops + drops >= 8) { K.sound.play('power'); K.fx.confetti(24); K.fx.shake(0.7); }
      if (pops + drops > 3) K.fx.combo(pops + drops, px, py); else K.fx.burst(px, py, { n: 10 });
    }
    hud();
  }
  function burst(x, y, c) { fx.push({ x: x, y: y, vx: 0, vy: 0, age: 0, life: 0.3, c: c, ring: true }); for (var i = 0; i < (K.reduceMotion ? 3 : 8); i++) { var a = Math.random() * 6.28, sp = K.rand(10, 40); fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 0.45, c: c }); } }

  // ---- look (2026-12-15): glass bubbles and the field are drawn once to offscreen canvases, then only blitted each frame ----
  var sprites = {}, field = null, PAD = 1.32; // PAD leaves room round a sprite for its soft shadow
  function px() { return S * (view.DPR || 1); }
  function mix(hex, to, k) { // blend a #rrggbb colour towards 0 (black) or 255 (white)
    var n = parseInt(hex.slice(1), 16);
    return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { return Math.round(c + (to - c) * k); }).join(',') + ')';
  }
  function sprite(v) {
    if (sprites[v]) return sprites[v];
    var r = B.R * 0.96, half = r * PAD, k = px(), cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(2, Math.ceil(half * 2 * k));
    var x = cv.getContext('2d'), q = cv.width / (half * 2);
    x.scale(q, q); x.translate(half, half);
    function disc(rad, fill, cx, cy) { x.fillStyle = fill; x.beginPath(); x.arc(cx || 0, cy || 0, rad, 0, 6.2832); x.fill(); }
    var sh = x.createRadialGradient(0, r * 0.16, r * 0.7, 0, r * 0.16, r * 1.14); // soft drop shadow
    sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); disc(r * 1.14, sh, 0, r * 0.16);
    var col = COLORS[v] ? COLORS[v][0] : '#3a3f5c', body;
    if (v === 'rainbow') { body = x.createLinearGradient(-r, -r, r, r); COLORS.forEach(function (c, n) { body.addColorStop(n / 5, c[0]); }); }
    else {
      body = x.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
      body.addColorStop(0, mix(col, 255, v === 'bomb' ? 0.25 : 0.42)); body.addColorStop(0.45, col); body.addColorStop(1, mix(col, 0, v === 'bomb' ? 0.75 : 0.38));
    }
    disc(r, body);
    var low = x.createRadialGradient(0, r * 0.95, 0, 0, r * 0.95, r * 0.9); // light caught in the bottom of the glass
    low.addColorStop(0, 'rgba(255,255,255,.34)'); low.addColorStop(1, 'rgba(255,255,255,0)');
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, 6.2832); x.clip(); disc(r * 0.9, low, 0, r * 0.95); x.restore();
    x.strokeStyle = K.INK; x.lineWidth = r * 0.1; x.beginPath(); x.arc(0, 0, r * 0.95, 0, 6.2832); x.stroke();
    if (v === 'bomb') { x.strokeStyle = '#ff4d6d'; x.lineWidth = r * 0.08; x.beginPath(); x.arc(0, 0, r * 0.84, 0, 6.2832); x.stroke(); }
    // the symbol, so colour is never the only cue
    x.font = '900 ' + (r * 0.86).toFixed(2) + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = v === 'bomb' ? '#ff6f88' : 'rgba(27,16,48,.88)';
    x.fillText(v === 'bomb' ? '✹' : v === 'rainbow' ? '?' : (COLORS[v] || ['', '?'])[1], 0, r * 0.38);
    [-0.3, 0.3].forEach(function (ex) { // eyes above, the symbol sits where the mouth would be
      x.fillStyle = v === 'bomb' ? '#fff' : K.INK; x.beginPath(); x.ellipse(ex * r, -r * 0.2, r * 0.13, r * 0.18, 0, 0, 6.2832); x.fill();
      x.fillStyle = v === 'bomb' ? K.INK : '#fff'; x.beginPath(); x.arc((ex - 0.04) * r, -r * 0.27, r * 0.06, 0, 6.2832); x.fill();
    });
    x.save(); x.translate(-r * 0.4, -r * 0.62); x.rotate(-0.55); x.scale(0.8, 0.36); // window highlight
    var hi = x.createLinearGradient(0, -r * 0.36, 0, r * 0.36); hi.addColorStop(0, 'rgba(255,255,255,.95)'); hi.addColorStop(1, 'rgba(255,255,255,.15)');
    disc(r * 0.36, hi); x.restore();
    return (sprites[v] = cv);
  }
  function bubble(x, y, v, r) { var h = (r || B.R * 0.96) * PAD; ctx.drawImage(sprite(v), x - h, y - h, h * 2, h * 2); }

  /** Everything that never moves: page glow, bevelled frame, starry field and the launcher base. */
  function fieldLayer() {
    if (field) return field;
    var d = view.DPR || 1, cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = canvas.height;
    var x = cv.getContext('2d'); x.scale(d, d);
    x.fillStyle = '#0b0a1f'; x.fillRect(0, 0, view.W, view.H);
    var glow = x.createRadialGradient(view.W / 2, view.H * 0.4, 0, view.W / 2, view.H * 0.4, Math.max(view.W, view.H) * 0.7);
    glow.addColorStop(0, 'rgba(74,66,190,.38)'); glow.addColorStop(1, 'rgba(74,66,190,0)'); x.fillStyle = glow; x.fillRect(0, 0, view.W, view.H);
    x.translate(OX, OY); x.scale(S, S);
    function box(a, b, w, h, rad) { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, rad); else x.rect(a, b, w, h); x.fill(); }
    var fr = x.createLinearGradient(0, 0, 0, B.H); fr.addColorStop(0, '#7b83e6'); fr.addColorStop(0.12, '#3a3f8f'); fr.addColorStop(1, '#1e2152');
    x.fillStyle = fr; box(-1.6, -1.6, B.W + 3.2, B.H + 3.2, 2.6);
    x.save(); x.beginPath(); x.rect(0, 0, B.W, B.H); x.clip();
    var bg = x.createLinearGradient(0, 0, 0, B.H); bg.addColorStop(0, '#231f5c'); bg.addColorStop(0.6, '#151238'); bg.addColorStop(1, '#0d0b24'); x.fillStyle = bg; x.fillRect(0, 0, B.W, B.H);
    var rnd = B.mulberry(11);
    for (var i = 0; i < 70; i++) { // fixed star pattern, so it does not jump when the window is resized
      x.fillStyle = 'rgba(200,210,255,' + (0.08 + (i * 37 % 10) / 45) + ')'; x.beginPath(); x.arc(rnd() * B.W, rnd() * B.H, 0.16 + (i % 4) * 0.09, 0, 6.2832); x.fill();
    }
    [[0, 5], [B.W, -5]].forEach(function (e) { var sd = x.createLinearGradient(e[0], 0, e[0] + e[1], 0); sd.addColorStop(0, 'rgba(0,0,0,.38)'); sd.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sd; x.fillRect(Math.min(e[0], e[0] + e[1]), 0, 5, B.H); });
    var base = x.createLinearGradient(0, B.LINE_Y, 0, B.H); base.addColorStop(0, 'rgba(255,77,109,.10)'); base.addColorStop(0.3, 'rgba(255,77,109,0)'); x.fillStyle = base; x.fillRect(0, B.LINE_Y, B.W, B.H - B.LINE_Y);
    // launcher: a metal ring for the current bubble and a smaller one for the next
    [[B.SHOOTER.x, B.R * 1.32], [B.SHOOTER.x + 14, B.R * 0.95]].forEach(function (c) {
      var m = x.createLinearGradient(0, B.SHOOTER.y - c[1], 0, B.SHOOTER.y + c[1]); m.addColorStop(0, '#8f97e8'); m.addColorStop(1, '#2b2f66');
      x.fillStyle = m; x.beginPath(); x.arc(c[0], B.SHOOTER.y, c[1], 0, 6.2832); x.fill();
      x.fillStyle = '#100e2b'; x.beginPath(); x.arc(c[0], B.SHOOTER.y, c[1] - 0.7, 0, 6.2832); x.fill();
    });
    x.restore();
    return (field = cv);
  }
  function ceiling() {
    var h = g.ceil * B.ROW_H; if (!h) return;
    var m = ctx.createLinearGradient(0, 0, 0, h); m.addColorStop(0, '#2c2f6b'); m.addColorStop(1, '#4b52a8');
    ctx.fillStyle = m; ctx.fillRect(0, 0, B.W, h); ctx.fillStyle = '#9aa2f2'; ctx.fillRect(0, h - 0.5, B.W, 0.5);
  }
  function draw() {
    ctx.drawImage(fieldLayer(), 0, 0, view.W, view.H);
    ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
    if (g) {
      ceiling();
      ctx.strokeStyle = 'rgba(255,77,109,.2)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, B.LINE_Y); ctx.lineTo(B.W, B.LINE_Y); ctx.stroke(); // danger line: glow, then dashes
      ctx.strokeStyle = 'rgba(255,110,136,.9)'; ctx.setLineDash([2, 2]); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0, B.LINE_Y); ctx.lineTo(B.W, B.LINE_Y); ctx.stroke(); ctx.setLineDash([]);
      for (var r = 0; r < B.MAX_ROWS; r++) for (var c = 0; c < B.COLS; c++) { var v = g.grid[r][c]; if (v !== null) { var p = B.pos(g, r, c); bubble(p.x, p.y, v); } }
      if (mode === 'play' && !g.shot) aimGuide();
      if (g.shot) bubble(g.shot.x, g.shot.y, g.shot.v);
      bubble(B.SHOOTER.x, B.SHOOTER.y, g.current);
      bubble(B.SHOOTER.x + 14, B.SHOOTER.y, g.next, B.R * 0.7);
      ctx.fillStyle = '#b9bff0'; ctx.font = '700 2.6px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('NEXT · tap to swap', B.SHOOTER.x + 14, B.SHOOTER.y + 7);
    }
    fx.forEach(function (q) {
      if (q.drop) { ctx.globalAlpha = Math.max(0, 1 - q.age); bubble(q.x, q.y, q.v); return; }
      var t = Math.min(1, q.age / q.life); ctx.globalAlpha = 1 - t;
      if (q.ring) { ctx.strokeStyle = q.c; ctx.lineWidth = 0.9 * (1 - t) + 0.1; ctx.beginPath(); ctx.arc(q.x, q.y, B.R * (0.8 + t * 0.9), 0, 6.283); ctx.stroke(); }
      else { ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, 0.75 * (1 - t * 0.6), 0, 6.283); ctx.fill(); }
    });
    ctx.globalAlpha = 1; ctx.restore();
  }
  function touchesBubble(x, y) {
    var lim = (B.D * 0.82) * (B.D * 0.82);
    for (var r = 0; r < B.MAX_ROWS; r++) for (var c = 0; c < B.COLS; c++) {
      if (g.grid[r][c] === null) continue;
      var p = B.pos(g, r, c); if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < lim) return true;
    }
    return false;
  }
  function aimGuide() {
    var x = B.SHOOTER.x, y = B.SHOOTER.y, vx = Math.sin(angle), vy = -Math.cos(angle), len = 0;
    ctx.fillStyle = COLORS[g.current] ? COLORS[g.current][0] : '#fff'; // the guide takes the colour you are about to fire
    for (var i = 0; i < 70 && len < 150; i++) {
      x += vx * 2; y += vy * 2; len += 2;
      if (x < B.R || x > B.W - B.R) vx = -vx;
      if (y < (g.ceil * B.ROW_H) + B.R || touchesBubble(x, y)) break;
      if (i % 2) { ctx.beginPath(); ctx.arc(x, y, 0.7, 0, 6.283); ctx.fill(); }
    }
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    for (var i = fx.length - 1; i >= 0; i--) { var q = fx[i]; q.age += dt; if (q.drop) { q.vy += 200 * dt; q.y += q.vy * dt; if (q.age > 1) fx.splice(i, 1); } else { q.x += q.vx * dt; q.y += q.vy * dt; if (q.age > q.life) fx.splice(i, 1); } }
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); syncBest(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = { state: function () { return g ? { mode: mode, level: g.level, score: g.score, shots: g.shots, bubbles: B.count(g), flying: !!g.shot, angle: angle } : { mode: mode }; } };
  K.ready();
})();
