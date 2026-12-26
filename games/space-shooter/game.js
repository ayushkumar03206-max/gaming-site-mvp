/* Cosmo Zap: vertical wave shooter with bosses. Canvas 2D, synthesised sounds. */
(function () {
  'use strict';
  var K = window.GLKit, L = window.ShooterLogic, $ = K.$;
  K.init('Cosmo Zap');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !L) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, S = 1, OX = 0, OY = 0;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var top = 52; S = Math.min(view.W / L.W, (view.H - top) / L.H);
    OX = (view.W - L.W * S) / 2; OY = top + (view.H - top - L.H * S) / 2;
  }
  var stars = []; for (var i = 0; i < 90; i++) stars.push({ x: Math.random() * L.W, y: Math.random() * L.H, z: 0.3 + Math.random() * 0.7 });

  var WCOL = { blaster: '#29f0ff', spread: '#b6ff3b', pulse: '#ff3fb4' };
  var PCOL = { blaster: ['#29f0ff', 'B'], spread: ['#b6ff3b', 'S'], pulse: ['#ff3fb4', 'P'], repair: ['#3ddc84', '+'], shield: ['#7aa2ff', 'O'] };
  var ECOL = { drone: '#ff7a3d', zig: '#ffd23f', tank: '#b66dff' };
  var mode = 'title', g = null, keys = {}, drag = null, autoFire = K.load('gl_shooter_autofire', true), fx = [], banner = null;
  var best = K.best('gl_shooter_best'), screens = K.screens(['title', 'paused', 'over']);

  function syncBest() { $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() : ''; }
  function syncAuto() { $('autoBtn').setAttribute('aria-pressed', String(autoFire)); $('autoBtn').textContent = 'Auto-fire: ' + (autoFire ? 'on' : 'off'); }
  $('autoBtn').addEventListener('click', function () { autoFire = !autoFire; K.save('gl_shooter_autofire', autoFire); syncAuto(); });

  function start() {
    g = L.createGame(); chain = 0; freeze = 0; keys = {}; drag = null; fx = []; banner = null;
    mode = 'play'; screens.show(null); $('hud').hidden = false; last = performance.now();
    try { canvas.focus(); } catch (e) { /* ignore */ }
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; keys = {}; drag = null; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function finish() {
    mode = 'over'; var isBest = best.submit(g.score);
    $('finalScore').textContent = g.score; $('oWave').textContent = g.wave; $('oKills').textContent = g.kills;
    $('overTitle').textContent = isBest && g.score > 0 ? 'New best!' : 'Ship destroyed';
    $('bestOver').textContent = 'Best: ' + best.get(); syncBest();
    K.announce('Ship destroyed on wave ' + g.wave + '. Score ' + g.score + '.');
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 900);
  }
  $('playBtn').addEventListener('click', start); $('againBtn').addEventListener('click', start); $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume); $('pauseBtn').addEventListener('click', pause);
  K.onRestart(start); K.autoPause(pause); K.muteButton();

  var KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'fire' };
  window.addEventListener('keydown', function (e) {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; if (e.code !== 'Space') drag = null; e.preventDefault(); }
    if (e.code === 'KeyF' && mode === 'play') { autoFire = !autoFire; K.save('gl_shooter_autofire', autoFire); syncAuto(); K.announce('Auto-fire ' + (autoFire ? 'on' : 'off')); }
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if ((e.code === 'Enter' || e.code === 'KeyR') && mode === 'over') start();
  });
  window.addEventListener('keyup', function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  function world(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S }; }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play') return;
    var p = world(e); drag = { id: e.pointerId, fx: p.x, fy: p.y, sx: g.ship.x, sy: g.ship.y, mouse: e.pointerType === 'mouse' };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = world(e), gain = drag.mouse ? 1 : 1.3;
    drag.tx = drag.sx + (p.x - drag.fx) * gain; drag.ty = drag.sy + (p.y - drag.fy) * gain;
  });
  function endDrag(e) { if (drag && e.pointerId === drag.id) drag = null; }
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

  function boom(x, y, c, n) { n = K.reduceMotion ? Math.ceil(n / 3) : n; for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, sp = K.rand(8, 40); fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: K.rand(0.3, 0.7), c: c }); } }

  var chain = 0, chainAt = 0, freeze = 0; // quick kills in a row; short stop when a boss falls
  function sx(x) { return OX + x * S; }
  function sy(y) { return OY + y * S; }
  function update(dt) {
    if (freeze > 0) { freeze -= dt; return; }
    var input = { firing: autoFire || keys.fire };
    if (drag && drag.tx != null) { input.targetX = drag.tx; input.targetY = drag.ty; }
    else { input.dx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); input.dy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0); }
    var ev = L.step(g, dt, input), shot = false;
    ev.forEach(function (e) {
      if (e.type === 'shoot') shot = true;
      else if (e.type === 'kill') { boom(e.x, e.y, ECOL[e.enemy], 12); K.sound.play('pop'); var t = performance.now(); chain = t - chainAt < 1100 ? chain + 1 : 1; chainAt = t; if (chain > 2) K.fx.combo(chain, sx(e.x), sy(e.y)); }
      else if (e.type === 'boom') { boom(e.x, e.y, '#ff7a3d', 16); K.sound.play('boom'); }
      else if (e.type === 'hurt') { K.sound.play('hit'); K.fx.shake(0.9); }
      else if (e.type === 'shieldBreak') K.sound.play('blip');
      else if (e.type === 'pickup') { K.sound.play('power'); banner = { t: e.kind === 'repair' ? 'Repair +35' : e.kind === 'shield' ? 'Shield up' : e.kind.toUpperCase() + ' Lv ' + g.wlevel, age: 0 }; }
      else if (e.type === 'wave') { banner = { t: e.boss ? 'WAVE ' + e.wave + ' — BOSS' : 'WAVE ' + e.wave, age: 0 }; K.announce(banner.t); if (e.boss) { K.sound.play('boom'); K.fx.shake(1.5); } else if (e.wave > 1) { K.cheer('Wave ' + (e.wave - 1) + ' clear!'); K.sound.play('power'); } }
      else if (e.type === 'bossDown') { boom(e.x, e.y, '#ffd23f', 60); boom(e.x, e.y, '#ff3fb4', 40); K.sound.play('boom'); K.celebrate({ title: 'Boss down!' }); K.fx.shake(2); freeze = 0.9; }
      else if (e.type === 'dead') { boom(g.ship.x, g.ship.y, '#29f0ff', 50); K.sound.play('boom'); K.fx.shake(2); finish(); }
    });
    if (shot && Math.random() < 0.5) K.sound.play('shoot');
    $('hScore').textContent = g.score; $('hWave').textContent = g.wave;
    $('hHp').style.width = (g.ship.hp / L.MAX_HP * 100) + '%';
    $('hWeapon').textContent = g.weapon.charAt(0).toUpperCase() + g.weapon.slice(1) + ' ' + g.wlevel; $('hWeapon').style.background = WCOL[g.weapon];
  }

  function ship(x, y, inv) {
    if (inv > 0 && Math.floor(inv * 20) % 2) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(1.35, 1.35); // drawn larger than the hitbox
    // premium look (2026-12-14, #13): engine glow, shaded hull, darker wings, glass cockpit. Same size as before.
    var flick = Math.random();
    var glow = ctx.createRadialGradient(0, 3.4, 0.2, 0, 3.4, 3.6); glow.addColorStop(0, 'rgba(255,190,80,.9)'); glow.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 3.4, 3.6, 0, 6.283); ctx.fill();
    ctx.fillStyle = flick < 0.5 ? '#ffd25a' : '#ff7a3a'; ctx.beginPath(); ctx.moveTo(-1.2, 2.6); ctx.lineTo(0, 5 + flick * 1.5); ctx.lineTo(1.2, 2.6); ctx.fill();
    ctx.fillStyle = '#0f8ea0'; ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(4, 3.6); ctx.lineTo(0, 2.2); ctx.lineTo(-4, 3.6); ctx.closePath(); ctx.fill();
    var hull = ctx.createLinearGradient(-3.6, 0, 3.6, 0); hull.addColorStop(0, '#7af7ff'); hull.addColorStop(0.5, '#29f0ff'); hull.addColorStop(1, '#0fb5c8');
    ctx.fillStyle = hull; ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(3.6, 3.4); ctx.lineTo(0, 2); ctx.lineTo(-3.6, 3.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.25; ctx.beginPath(); ctx.moveTo(0, -4.3); ctx.lineTo(-3.3, 3.2); ctx.stroke();
    var glass = ctx.createLinearGradient(0, -2.4, 0, 0.8); glass.addColorStop(0, '#ffffff'); glass.addColorStop(1, '#5a7cff');
    ctx.fillStyle = glass; ctx.beginPath(); ctx.ellipse(0, -0.8, 0.9, 1.6, 0, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function shade(c, a) { var g2 = ctx.createLinearGradient(0, -a, 0, a); g2.addColorStop(0, 'rgba(255,255,255,.45)'); g2.addColorStop(0.45, 'rgba(255,255,255,0)'); g2.addColorStop(1, 'rgba(0,0,0,.35)'); return g2; }
  function enemy(e) {
    ctx.save(); ctx.translate(e.x, e.y);
    // premium look (2026-12-14, #13): same shapes and sizes, now with a soft hull glow, top light, dark underside and a glowing core
    var aura = ctx.createRadialGradient(0, 0, e.r * 0.3, 0, 0, e.r * 1.6); aura.addColorStop(0, 'rgba(255,255,255,0)'); aura.addColorStop(0.6, ECOL[e.type] + '33'); aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, e.r * 1.6, 0, 6.283); ctx.fill();
    ctx.beginPath();
    if (e.type === 'drone') { ctx.moveTo(0, e.r); ctx.lineTo(e.r, -e.r * 0.6); ctx.lineTo(-e.r, -e.r * 0.6); ctx.closePath(); }
    else if (e.type === 'zig') { ctx.moveTo(0, e.r); ctx.lineTo(e.r, 0); ctx.lineTo(0, -e.r); ctx.lineTo(-e.r, 0); ctx.closePath(); }
    else ctx.rect(-e.r, -e.r * 0.7, e.r * 2, e.r * 1.4);
    ctx.fillStyle = ECOL[e.type]; ctx.fill(); ctx.fillStyle = shade(ECOL[e.type], e.r); ctx.fill();
    ctx.strokeStyle = K.INK; ctx.lineWidth = 0.55; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineWidth = 0.45; ctx.lineCap = 'round'; // antennae with bobbles
    [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.moveTo(s * e.r * 0.25, -e.r * 0.6); ctx.lineTo(s * e.r * 0.5, -e.r * 1.15); ctx.stroke(); ctx.fillStyle = '#c6ff3d'; ctx.beginPath(); ctx.arc(s * e.r * 0.5, -e.r * 1.15, e.r * 0.15, 0, 6.283); ctx.fill(); ctx.stroke(); });
    if (e.type !== 'drone' && e.type !== 'zig') { ctx.fillStyle = K.INK; ctx.fillRect(-1, e.r * 0.5, 2, e.r * 0.5); }
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.beginPath(); ctx.ellipse(0, -e.r * 0.08, e.r * 0.52, e.r * 0.42, 0, 0, 6.283); ctx.fill();
    K.face(ctx, 0, -e.r * 0.06, e.r * 0.5, e.type === 'drone' ? 'happy' : e.type === 'zig' ? 'wow' : 'angry');
    ctx.restore();
  }
  function bossDraw(b) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.fillStyle = b.phase ? '#ff3f6c' : '#b66dff';
    ctx.beginPath(); ctx.moveTo(-b.r * 1.4, -b.r * 0.4); ctx.lineTo(-b.r * 0.6, -b.r); ctx.lineTo(b.r * 0.6, -b.r); ctx.lineTo(b.r * 1.4, -b.r * 0.4); ctx.lineTo(b.r * 0.8, b.r * 0.8); ctx.lineTo(-b.r * 0.8, b.r * 0.8); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.16)'; for (var i = -3; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * b.r * 0.6, b.r); ctx.lineTo(i * b.r * 0.6 + b.r, -b.r); ctx.lineTo(i * b.r * 0.6 + b.r * 1.25, -b.r); ctx.lineTo(i * b.r * 0.6 + b.r * 0.25, b.r); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = K.INK; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = '#ffd93b'; ctx.beginPath(); [[-0.5, -0.95], [-0.6, -1.5], [-0.25, -1.2], [0, -1.6], [0.25, -1.2], [0.6, -1.5], [0.5, -0.95]].forEach(function (q) { ctx.lineTo(q[0] * b.r, q[1] * b.r); }); ctx.closePath(); ctx.fill(); ctx.stroke(); // crown
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 0.72, b.r * 0.6, 0, 0, 6.283); ctx.fill(); ctx.stroke();
    K.face(ctx, 0, b.r * 0.02, b.r * 0.72, b.phase ? 'angry' : 'cool');
    ctx.restore();
    ctx.fillStyle = '#2b3266'; ctx.fillRect(15, 3, 70, 2.4); ctx.fillStyle = '#ff3f6c'; ctx.fillRect(15, 3, 70 * Math.max(0, b.hp / b.maxHp), 2.4);
  }

  function draw() {
    ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, view.W, view.H);
    ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
    ctx.fillStyle = '#2b2f66'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-1.2, -1.2, L.W + 2.4, L.H + 2.4, 2) : ctx.rect(-1.2, -1.2, L.W + 2.4, L.H + 2.4); ctx.fill(); // frame (2026-12-01)
    ctx.beginPath(); ctx.rect(0, 0, L.W, L.H); ctx.clip();
    ctx.fillStyle = '#070a1c'; ctx.fillRect(0, 0, L.W, L.H);
    // nebula (2026-12-14, #13): two faint colour clouds behind the stars
    var nb = ctx.createRadialGradient(L.W * 0.2, L.H * 0.25, 0, L.W * 0.2, L.H * 0.25, L.W * 0.7); nb.addColorStop(0, 'rgba(122,90,255,.16)'); nb.addColorStop(1, 'rgba(122,90,255,0)');
    ctx.fillStyle = nb; ctx.fillRect(0, 0, L.W, L.H);
    nb = ctx.createRadialGradient(L.W * 0.85, L.H * 0.7, 0, L.W * 0.85, L.H * 0.7, L.W * 0.6); nb.addColorStop(0, 'rgba(41,200,255,.12)'); nb.addColorStop(1, 'rgba(41,200,255,0)');
    ctx.fillStyle = nb; ctx.fillRect(0, 0, L.W, L.H);
    stars.forEach(function (s) { ctx.fillStyle = 'rgba(200,210,255,' + (0.2 + s.z * 0.6) + ')'; ctx.fillRect(s.x, s.y, 0.35 * s.z + 0.15, 0.35 * s.z + 0.15); });
    if (g) {
      g.pickups.forEach(function (p) { var st = PCOL[p.type]; ctx.fillStyle = st[0]; ctx.beginPath(); ctx.arc(p.x, p.y, 2.8, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.5; ctx.stroke(); ctx.fillStyle = K.INK; ctx.font = '900 3.2px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(st[1], p.x, p.y + 0.2); });
      g.enemies.forEach(enemy);
      if (g.boss) bossDraw(g.boss);
      // shots with a soft glow halo and a white-hot core (2026-12-14, #13); hit sizes unchanged (they live in the logic)
      ctx.globalAlpha = 0.35; ctx.fillStyle = WCOL[g.weapon];
      g.bullets.forEach(function (b) { if (b.pierce) { ctx.beginPath(); ctx.arc(b.x, b.y, 2.2, 0, 6.283); ctx.fill(); } else ctx.fillRect(b.x - 1.3, b.y - 2.8, 2.6, 5.6); });
      ctx.globalAlpha = 1;
      g.bullets.forEach(function (b) { if (b.pierce) { ctx.beginPath(); ctx.arc(b.x, b.y, 1.3, 0, 6.283); ctx.fill(); } else ctx.fillRect(b.x - 0.65, b.y - 2.2, 1.3, 4.4); });
      ctx.fillStyle = '#ffffff'; g.bullets.forEach(function (b) { if (b.pierce) { ctx.beginPath(); ctx.arc(b.x, b.y, 0.55, 0, 6.283); ctx.fill(); } else ctx.fillRect(b.x - 0.15, b.y - 1.4, 0.3, 2.8); });
      g.ebullets.forEach(function (b) { ctx.fillStyle = 'rgba(255,77,109,.35)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.8, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffd0d8'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.4, 0, 6.283); ctx.fill(); });
      if (!g.over) { ship(g.ship.x, g.ship.y, g.ship.inv); if (g.ship.shield > 0) { ctx.strokeStyle = 'rgba(122,162,255,.8)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(g.ship.x, g.ship.y, 7.6, 0, 6.283); ctx.stroke(); } }
    }
    fx.forEach(function (q) { ctx.globalAlpha = Math.max(0, 1 - q.age / q.life); ctx.fillStyle = q.c; ctx.fillRect(q.x - 0.4, q.y - 0.4, 0.8, 0.8); });
    ctx.globalAlpha = 1;
    if (banner) { ctx.globalAlpha = Math.max(0, 1 - banner.age / 1.6); ctx.fillStyle = '#fff'; ctx.font = '900 6px system-ui'; ctx.textAlign = 'center'; ctx.fillText(banner.t, L.W / 2, L.H * 0.4); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    stars.forEach(function (s) { s.y += s.z * 10 * dt; if (s.y > L.H) { s.y = 0; s.x = Math.random() * L.W; } });
    for (var i = fx.length - 1; i >= 0; i--) { var q = fx[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.age > q.life) fx.splice(i, 1); }
    if (banner) { banner.age += dt; if (banner.age > 1.6) banner = null; }
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); syncBest(); syncAuto(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = { state: function () { return g ? { mode: mode, wave: g.wave, hp: g.ship.hp, score: g.score, kills: g.kills, x: g.ship.x, weapon: g.weapon } : { mode: mode }; } };
  K.ready();
})();
