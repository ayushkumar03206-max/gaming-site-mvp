/* Honk Dash: top-down endless traffic racer. Canvas 2D, all graphics drawn in code. */
(function () {
  'use strict';
  var K = window.GLKit, R = window.RushLogic, $ = K.$;
  K.init('Honk Dash');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !R) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, LW = 60, CL = 80, roadX = 0, roadW = 240, playerY = 0;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    roadW = Math.min(view.W * 0.92, view.H * 0.7, 800);
    LW = roadW / R.LANES; CL = LW * 1.35;
    roadX = (view.W - roadW) / 2;
    playerY = view.H - CL * 1.5;
  }

  var CAR_COLORS = ['#35c8ff', '#9b6bff', '#3ddc97', '#ff6fb1', '#fff3d6', '#ffd93b'];
  var mode = 'title', diff = K.load('gl_rush_diff', 'normal'), run = null, scroll = 0, shake = 0, floats = [];
  var bests = { easy: K.best('gl_rush_best_easy'), normal: K.best('gl_rush_best_normal'), hard: K.best('gl_rush_best_hard') };
  var screens = K.screens(['title', 'paused', 'over']);
  var keys = {}, hold = {}, dragX = null;

  function setDiff(d) {
    diff = d; K.save('gl_rush_diff', d);
    Array.prototype.forEach.call(document.querySelectorAll('[data-diff]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-diff') === d)); });
    var b = bests[d].get();
    $('bestTitle').textContent = b ? 'Best on ' + d + ': ' + b : '';
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-diff]'), function (b) { b.addEventListener('click', function () { setDiff(b.getAttribute('data-diff')); }); });

  function start() {
    run = R.createRun(diff, { spawnAhead: Math.ceil(playerY / CL) + 2 });
    keys = {}; hold.left = hold.right = false; dragX = null; floats = []; shake = 0;
    mode = 'play'; screens.show(null); $('hud').hidden = false; $('pad').hidden = false;
    last = performance.now(); try { canvas.focus(); } catch (e) { /* ignore */ }
    K.sound.play('power');
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; keys = {}; hold.left = hold.right = false; dragX = null; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function toMenu() { mode = 'title'; run = null; $('hud').hidden = true; $('pad').hidden = true; setDiff(diff); screens.show('title'); }
  function gameOver() {
    mode = 'over'; shake = K.reduceMotion ? 0 : 0.4; K.sound.play('boom'); K.fx.burst(laneX(run.x), playerY, { n: 30, color: '#ff8a3d', size: 1.8 });
    var s = R.score(run), isBest = bests[diff].submit(s);
    $('finalScore').textContent = s; $('oMeters').textContent = R.meters(run); $('oCoins').textContent = run.coins; $('oNear').textContent = run.nearMisses;
    $('overTitle').textContent = isBest && s > 0 ? 'New best!' : 'Crashed!';
    $('bestOver').textContent = 'Best on ' + diff + ': ' + bests[diff].get();
    K.announce('Crashed after ' + R.meters(run) + ' meters. Score ' + s + '.');
    $('pad').hidden = true;
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 700);
  }

  $('playBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);
  $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume);
  $('pauseBtn').addEventListener('click', pause);
  $('menuBtn').addEventListener('click', toMenu);
  $('menuBtn2').addEventListener('click', toMenu);
  K.onRestart(start);
  K.autoPause(pause);
  K.holdButtons(hold);
  K.muteButton();

  var KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', function (e) {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; dragX = null; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if ((e.code === 'Enter' || e.code === 'KeyR') && mode === 'over') start();
  });
  window.addEventListener('keyup', function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  function laneAt(clientX) { return (clientX - roadX) / LW - 0.5; }
  canvas.addEventListener('pointerdown', function (e) { if (mode !== 'play') return; dragX = laneAt(e.clientX); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) { if (dragX != null && mode === 'play') dragX = laneAt(e.clientX); });
  canvas.addEventListener('pointerup', function () { dragX = null; });
  canvas.addEventListener('pointercancel', function () { dragX = null; });

  function update(dt) {
    var input = { left: keys.left || hold.left, right: keys.right || hold.right, targetX: (keys.left || keys.right || hold.left || hold.right) ? null : dragX };
    var ev = R.step(run, dt, input);
    scroll = (scroll + run.speed * dt * CL) % (CL * 2);
    for (var i = 0; i < ev.length; i++) {
      if (ev[i].type === 'coin') { K.sound.play('coin'); floats.push({ t: '+25', x: laneX(run.x), y: playerY - CL * 0.6, age: 0 }); K.fx.burst(laneX(run.x), playerY - CL * 0.4, { n: 9, color: '#ffd93b', size: 0.8 }); }
      else if (ev[i].type === 'near') { K.sound.play('whoosh'); floats.push({ t: 'close! +5', x: laneX(run.x), y: playerY - CL, age: 0 }); }
      else if (ev[i].type === 'crash') { gameOver(); }
    }
    var mark = Math.floor(R.meters(run) / 500);
    if (mark > (run.mark || 0) && mode === 'play') { run.mark = mark; K.cheer(mark * 500 + ' m!'); K.sound.play('power'); }
    $('hMeters').textContent = R.meters(run); $('hCoins').textContent = run.coins; $('hSpeed').textContent = Math.round(run.speed * 4.5 * 3.6);
  }

  function laneX(l) { return roadX + (l + 0.5) * LW; }
  var roadGrad = null;
  function draw() {
    var W = view.W, H = view.H;
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    // verges (2026-12-01): mown grass stripes, red/white kerbs, a crash barrier and roadside trees, all scrolling
    ctx.fillStyle = '#20452f'; ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.fillStyle = '#27523a';
    for (var y = -CL * 2 + (scroll % (CL * 2)); y < H; y += CL * 2) { ctx.fillRect(-20, y, roadX - 4, CL); ctx.fillRect(roadX + roadW + 24, y, W, CL); }
    var kw = 10, ky0 = -CL + (scroll % (CL / 2));
    for (var ky = ky0, kn = 0; ky < H + CL; ky += CL / 4, kn++) {
      ctx.fillStyle = kn % 2 ? '#e8e8e8' : '#d83a3a';
      ctx.fillRect(roadX - kw, ky, kw, CL / 4); ctx.fillRect(roadX + roadW, ky, kw, CL / 4);
    }
    ctx.fillStyle = '#9aa1ad'; ctx.fillRect(roadX - kw - 9, -20, 4, H + 40); ctx.fillRect(roadX + roadW + kw + 5, -20, 4, H + 40);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(roadX - kw - 5, -20, 2, H + 40); ctx.fillRect(roadX + roadW + kw + 9, -20, 2, H + 40);
    var TS = CL * 1.6, t0 = Math.floor(-scroll / TS) - 1;
    for (var ti = t0; ti * TS + scroll < H + TS; ti++) {
      var ty = ti * TS + scroll, seed = ((ti * 9301 + 49297) % 233280 + 233280) % 233280 / 233280;
      [[roadX - kw - 28 - seed * Math.max(0, roadX - kw - 60), 0], [roadX + roadW + kw + 28 + (1 - seed) * Math.max(0, W - roadX - roadW - kw - 60), 1]].forEach(function (t) {
        if (t[0] < -10 || t[0] > W + 10) return;
        var r = CL * (0.28 + 0.12 * ((seed * 7 + t[1]) % 1));
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(t[0] + r * 0.35, ty + r * 0.4, r, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#1f6b3c'; ctx.beginPath(); ctx.arc(t[0], ty, r, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#2f8f52'; ctx.beginPath(); ctx.arc(t[0] - r * 0.25, ty - r * 0.25, r * 0.6, 0, 6.283); ctx.fill();
      });
    }
    // road: asphalt darker at the edges, white edge lines, lane dashes
    if (!roadGrad || roadGrad._x !== roadX || roadGrad._w !== roadW) {
      roadGrad = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
      roadGrad.addColorStop(0, '#24272f'); roadGrad.addColorStop(0.5, '#323642'); roadGrad.addColorStop(1, '#24272f');
      roadGrad._x = roadX; roadGrad._w = roadW;
    }
    ctx.fillStyle = roadGrad; ctx.fillRect(roadX, -20, roadW, H + 40);
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(roadX + 4, -20, 3, H + 40); ctx.fillRect(roadX + roadW - 7, -20, 3, H + 40);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (var l = 1; l < R.LANES; l++) for (var yy = -CL + (scroll % CL); yy < H; yy += CL) ctx.fillRect(roadX + l * LW - 2, yy, 4, CL * 0.45);
    if (run) {
      run.pickups.forEach(function (p) {
        var py = playerY - p.y * CL, r = LW * 0.17;
        // glow as a soft halo circle: much cheaper than shadowBlur, which re-blurs every frame (perf pass 2026-12-01)
        ctx.fillStyle = 'rgba(255,210,63,.28)'; ctx.beginPath(); ctx.arc(laneX(p.lane), py, r * 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(laneX(p.lane), py, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(2, r * 0.14); ctx.stroke(); K.face(ctx, laneX(p.lane), py, r * 0.9, 'happy');
      });
      run.traffic.forEach(function (c) { car(laneX(c.lane), playerY - c.y * CL, CAR_COLORS[c.hue], false, c.hue); });
      if (mode !== 'over' || shake > 0.2) car(laneX(run.x), playerY, '#ff5d3a', true);
    }
    floats.forEach(function (f) {
      ctx.globalAlpha = Math.max(0, 1 - f.age / 0.9); ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'center';
      ctx.font = '800 ' + Math.round(LW * 0.28) + 'px system-ui, sans-serif'; ctx.fillText(f.t, f.x, f.y);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  /** Roof stickers: smile, heart, star, bolt, flower, sleepy. */
  function sticker(x, y, r, n) {
    ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.lineJoin = 'round'; ctx.fillStyle = ['#ffd93b', '#ff5fae', '#fff', '#c6ff3d', '#fff', '#8fdcff'][n]; ctx.beginPath();
    if (n === 1) { ctx.moveTo(x, y + r * 0.8); ctx.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4); ctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.5, y - r * 0.2, x, y + r * 0.8); }
    else if (n === 2) for (var i = 0; i < 10; i++) { var a = i * 0.62832 - 1.5708, q = i % 2 ? r * 0.48 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    else if (n === 3) [[0.25, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.2], [0.05, -0.2]].forEach(function (p) { ctx.lineTo(x + p[0] * r, y + p[1] * r); });
    else ctx.arc(x, y, r * 0.9, 0, 6.283);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (n === 0 || n === 5) K.face(ctx, x, y, r * 0.85, n ? 'sleepy' : 'happy');
    if (n === 4) { ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.arc(x, y, r * 0.38, 0, 6.283); ctx.fill(); }
  }
  function car(cx, cy, color, isPlayer, hue) {
    var w = LW * 0.58, h = CL * 0.82, x = cx - w / 2, y = cy - h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(x + 3, y + 5, w, h, w * 0.25); ctx.fill();
    // premium look (2026-12-14, #13): same size; dark tyres, side shading, roof highlight and tinted glass with a glint
    ctx.fillStyle = '#111318';
    [0.16, 0.74].forEach(function (f) { ctx.fillRect(x - 2, y + h * f, 3, h * 0.14); ctx.fillRect(x + w - 1, y + h * f, 3, h * 0.14); });
    ctx.fillStyle = color; rr(x, y, w, h, w * 0.25); ctx.fill();
    var sg = ctx.createLinearGradient(x, 0, x + w, 0);
    sg.addColorStop(0, 'rgba(0,0,0,.28)'); sg.addColorStop(0.22, 'rgba(255,255,255,.12)'); sg.addColorStop(0.5, 'rgba(255,255,255,.2)'); sg.addColorStop(0.78, 'rgba(255,255,255,.06)'); sg.addColorStop(1, 'rgba(0,0,0,.32)');
    ctx.fillStyle = sg; rr(x, y, w, h, w * 0.25); ctx.fill();
    if (isPlayer) { ctx.fillStyle = '#fff'; ctx.fillRect(cx - w * 0.17, y, w * 0.11, h); ctx.fillRect(cx + w * 0.06, y, w * 0.11, h); } // racing stripes
    ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(2, w * 0.055); rr(x + 1, y + 1, w - 2, h - 2, w * 0.25); ctx.stroke();
    var gl = ctx.createLinearGradient(0, y, 0, y + h); gl.addColorStop(0, '#2c3a5e'); gl.addColorStop(1, '#10162a');
    ctx.fillStyle = gl;
    rr(x + w * 0.14, y + h * (isPlayer ? 0.2 : 0.58), w * 0.72, h * 0.2, 4); ctx.fill();
    rr(x + w * 0.16, y + h * (isPlayer ? 0.62 : 0.2), w * 0.68, h * 0.14, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fillRect(x + w * 0.2, y + h * (isPlayer ? 0.22 : 0.6), w * 0.18, h * 0.04);
    ctx.fillStyle = isPlayer ? '#fff6c2' : '#ff4d4d';
    ctx.fillRect(x + w * 0.1, isPlayer ? y + 2 : y + h - 5, w * 0.18, 3); ctx.fillRect(x + w * 0.72, isPlayer ? y + 2 : y + h - 5, w * 0.18, 3);
    if (isPlayer) { ctx.fillStyle = '#ffd93b'; ctx.strokeStyle = K.INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, y + h * 0.51, w * 0.2, 0, 6.283); ctx.fill(); ctx.stroke(); K.face(ctx, cx, y + h * 0.51, w * 0.2, 'cool'); }
    else sticker(cx, y + h * 0.46, w * 0.2, hue || 0);
    ctx.restore();
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    else scroll = (scroll + (mode === 'title' ? 6 : 0) * dt * CL) % (CL * 2);
    for (var i = floats.length - 1; i >= 0; i--) { floats[i].age += dt; floats[i].y -= 40 * dt; if (floats[i].age > 0.9) floats.splice(i, 1); }
    if (shake > 0) shake -= dt;
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize(); setDiff(diff); screens.show('title');
  requestAnimationFrame(frame);
  // Read-only state for automated QA (tests/e2e). Does not affect play.
  window.GLDebug = { state: function () { return { mode: mode, diff: diff, score: run ? R.score(run) : 0, meters: run ? R.meters(run) : 0, x: run ? run.x : null, traffic: run ? run.traffic.length : 0 }; } };
  K.ready();
})();
