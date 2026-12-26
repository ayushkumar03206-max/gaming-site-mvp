/* Noodle Snek: classic grid snake with speed-up, bonus food and walls. Solo, or 2 players on one device
 * (two snakes, one arena: WASD vs arrows, or a pad in each bottom corner on touch screens). Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, S = window.SnakeLogic, $ = K.$;
  K.init('Noodle Snek');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !S) { K.fail('Your browser could not start the game canvas.'); return; }

  var view = { W: 1, H: 1 }, cell = 10, ox = 0, oy = 0, N = 16; // N x N lawn (was 20 x 20): bigger snake and apples
  var speed = K.load('gl_snake_speed', 'classic'), mode = 'title', g = null, acc = 0, prevBody = null, deadFlash = 0;
  var bests = {}; Object.keys(S.SPEEDS).forEach(function (k) { bests[k] = K.best('gl_snake_best_' + k); });
  var screens = K.screens(['title', 'paused', 'over']);
  var pick = K.party.picker($('partyPick'), 'gl_snake_players', 2, syncParty), vs = false, wins = [0, 0], prevBodies = null;
  var PC = [K.party.COLORS[0], K.party.COLORS[1]];
  function syncParty() { $('partyHint').hidden = pick.get() === 1; $('bestTitle').hidden = pick.get() > 1; wins = [0, 0]; }

  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var pad = document.getElementById(vs ? 'vpad1' : 'pad'), padH = 0;
    if (K.isTouch && pad) { var wasHidden = pad.hidden; pad.hidden = false; padH = pad.getBoundingClientRect().height + 20; pad.hidden = wasHidden; }
    var top = 56, bottom = K.isTouch ? Math.max(padH, 72) : 12;
    var avail = Math.min(view.W - 16, view.H - top - bottom);
    cell = Math.max(5, Math.floor(avail / N));
    ox = Math.floor((view.W - cell * N) / 2); oy = top + Math.max(0, Math.floor((view.H - top - bottom - cell * N) / 2));
  }
  function syncTitle() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-speed]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-speed') === speed)); });
    var b = bests[speed].get(); $('bestTitle').textContent = b ? 'Best on ' + speed + ': ' + b : '';
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-speed]'), function (b) { b.addEventListener('click', function () { speed = b.getAttribute('data-speed'); K.save('gl_snake_speed', speed); syncTitle(); }); });

  function start() {
    vs = pick.get() === 2; K.party.hide();
    g = vs ? S.createMatch({ speed: speed, cols: N, rows: N }) : S.createGame({ speed: speed, cols: N, rows: N }); acc = -1.2; prevBody = null; prevBodies = null; deadFlash = 0; // short "get ready" pause
    mode = 'play'; screens.show(null); $('hud').hidden = false;
    $('pad').hidden = vs; $('vpad1').hidden = $('vpad2').hidden = !vs; resize(); hud();
    last = performance.now(); try { canvas.focus(); } catch (e) { /* ignore */ }
    K.announce(vs ? 'Two players. Player 1 is blue at the top left, Player 2 orange at the bottom right. Go!' : 'Go! Moving right.');
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }
  function toTitle() { mode = 'title'; $('hud').hidden = true; $('pad').hidden = true; $('vpad1').hidden = $('vpad2').hidden = true; syncTitle(); screens.show('title'); }
  function finishVs() {
    mode = 'over'; deadFlash = 0.5; $('vpad1').hidden = $('vpad2').hidden = true;
    var w = g.winner; if (w !== 'draw') wins[w]++;
    K.sound.play(w === 'draw' ? 'lose' : 'win');
    var title = w === 'draw' ? 'Draw! Both snakes crashed' : 'Player ' + (w + 1) + ' wins the round!';
    K.announce(title);
    setTimeout(function () {
      if (mode !== 'over') return;
      var order = w === 1 ? [1, 0] : [0, 1];
      K.party.results({
        title: title,
        rows: order.map(function (p) { var s = g.snakes[p]; return { player: p, place: w === 'draw' || p === w ? 1 : 2, value: s.alive ? 'Survived' : 'Crashed', note: 'Length ' + s.body.length + ' · rounds won: ' + wins[p] }; }),
        again: 'Next round', onAgain: start, back: 'Change players or speed', onBack: toTitle
      });
    }, 600);
  }
  function finish(won) {
    mode = 'over'; deadFlash = won ? 0 : 0.5;
    var isBest = bests[speed].submit(g.score);
    $('finalScore').textContent = g.score; $('oLen').textContent = g.body.length; $('oFood').textContent = g.eaten;
    $('overTitle').textContent = won ? 'You filled the arena!' : isBest && g.score > 0 ? 'New best!' : 'Game over';
    $('bestOver').textContent = 'Best on ' + speed + ': ' + bests[speed].get();
    K.sound.play(won ? 'win' : 'lose'); K.announce($('overTitle').textContent + ' Score ' + g.score + '.');
    $('pad').hidden = true;
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 600);
  }
  function hud() {
    $('hP1').hidden = $('hP2').hidden = !vs;
    $('hScore').parentNode.hidden = $('hLen').parentNode.hidden = vs;
    if (vs) { $('hP1').textContent = 'P1 · ' + g.snakes[0].body.length; $('hP2').textContent = 'P2 · ' + g.snakes[1].body.length; $('hSpeed').textContent = S.tickRateMatch(g); return; }
    $('hScore').textContent = g.score; $('hLen').textContent = g.body.length; $('hSpeed').textContent = S.tickRate(g);
  }

  $('playBtn').addEventListener('click', start); $('againBtn').addEventListener('click', start); $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume); $('pauseBtn').addEventListener('click', pause);
  $('menuBtn').addEventListener('click', toTitle); $('menuBtn2').addEventListener('click', toTitle);
  K.onRestart(start); K.autoPause(pause); K.muteButton();

  var KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', function (e) {
    if (KEYS[e.code]) {
      e.preventDefault();
      if (mode === 'play') { if (vs) S.turnP(g, e.code.indexOf('Key') === 0 ? 0 : 1, KEYS[e.code]); else S.turn(g, KEYS[e.code]); }
    }
    if (e.code === 'KeyP' || e.code === 'Escape' || (e.code === 'Space' && mode !== 'title')) { e.preventDefault(); if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    if ((e.code === 'Enter' || e.code === 'KeyR') && mode === 'over') start();
  });
  K.swipe(canvas, function (d) { if (mode === 'play' && !vs) S.turn(g, d); }, 18);
  Array.prototype.forEach.call(document.querySelectorAll('.vpad [data-d]'), function (b) {
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); if (mode === 'play' && vs) S.turnP(g, +b.getAttribute('data-p'), b.getAttribute('data-d')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-dir]'), function (b) {
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); if (mode === 'play') S.turn(g, b.getAttribute('data-dir')); });
  });

  /** Sparks and points where the head just ate. */
  function yum(c, t, col) { var x = ox + (c.x + 0.5) * cell, y = oy + (c.y + 0.5) * cell; K.fx.burst(x, y, { n: 12, color: col, size: 0.9 }); K.fx.text(x, y - cell, t, { color: '#ffe978' }); }
  function updateVs(dt) {
    acc += dt;
    var step = 1 / S.tickRateMatch(g);
    while (acc >= step && mode === 'play') {
      acc -= step; prevBodies = g.snakes.map(function (s) { return s.body.map(function (c) { return { x: c.x, y: c.y }; }); });
      var ev = S.tickMatch(g);
      for (var i = 0; i < ev.length; i++) {
        if (ev[i].type === 'eat') { K.sound.play('coin'); yum(g.snakes[ev[i].player].body[0], '+1', PC[ev[i].player]); }
        else if (ev[i].type === 'crash') { K.sound.play('boom'); K.fx.shake(1.2); }
        else if (ev[i].type === 'over') finishVs();
      }
      hud();
    }
  }
  function update(dt) {
    if (vs) return updateVs(dt);
    acc += dt;
    var step = 1 / S.tickRate(g);
    while (acc >= step && mode === 'play') {
      acc -= step; prevBody = g.body.map(function (c) { return { x: c.x, y: c.y }; });
      var ev = S.tick(g);
      for (var i = 0; i < ev.length; i++) {
        if (ev[i].type === 'eat') { K.sound.play('coin'); yum(g.body[0], '+10', '#ff6b6b'); if (g.eaten % 10 === 0) { K.cheer(g.eaten + ' apples!'); K.sound.play('power'); } }
        else if (ev[i].type === 'bonus') { K.sound.play('power'); yum(g.body[0], '+50', '#ffd93b'); K.cheer('Golden bite!'); K.announce('Bonus! Plus 50.'); }
        else if (ev[i].type === 'crash') { K.sound.play('boom'); K.fx.shake(1.4); finish(false); }
        else if (ev[i].type === 'win') finish(true);
      }
      hud();
    }
  }

  function draw() {
    ctx.fillStyle = '#081210'; ctx.fillRect(0, 0, view.W, view.H);
    var size = cell * N;
    // board (2026-12-01): a two-tone lawn checkerboard inside a rounded hedge frame
    var fr = Math.max(4, cell * 0.45);
    ctx.fillStyle = deadFlash > 0 ? '#ff4d6d' : '#1f5a45'; ctx.beginPath(); roundRect(ox - fr, oy - fr, size + fr * 2, size + fr * 2, fr * 1.6); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); roundRect(ox - fr * 0.4, oy - fr * 0.4, size + fr * 0.8, size + fr * 0.8, fr); ctx.fill();
    ctx.fillStyle = '#153a2c'; ctx.fillRect(ox, oy, size, size);
    ctx.fillStyle = '#1a4535';
    for (var y = 0; y < N; y++) for (var x = (y % 2); x < N; x += 2) ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    var lv = ctx.createRadialGradient(ox + size / 2, oy + size / 2, size * 0.2, ox + size / 2, oy + size / 2, size * 0.75);
    lv.addColorStop(0, 'rgba(255,255,255,.03)'); lv.addColorStop(1, 'rgba(0,0,0,.25)'); ctx.fillStyle = lv; ctx.fillRect(ox, oy, size, size);
    if (!g) return;
    if (vs) return drawVs(size);
    // interpolate head position for smooth motion between ticks
    var tFrac = mode === 'play' ? Math.max(0, Math.min(1, acc * S.tickRate(g))) : 1;
    if (mode === 'play' && acc < 0) {
      ctx.fillStyle = 'rgba(238,240,255,.85)'; ctx.font = '800 ' + Math.round(cell * 1.2) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Get ready…', ox + size / 2, oy + size * 0.3);
    }
    if (g.food) {
      var fx = ox + (g.food.x + 0.5) * cell, fy = oy + (g.food.y + 0.5) * cell;
      drawApple(fx, fy);
    }
    if (g.bonus) { var pulse = 0.38 + 0.06 * Math.sin(performance.now() / 120); ctx.fillStyle = g.bonus.ttl < 12 && Math.floor(performance.now() / 150) % 2 ? 'rgba(255,210,63,.4)' : '#ffd23f'; var bx = ox + (g.bonus.x + 0.5) * cell, by = oy + (g.bonus.y + 0.5) * cell; ctx.beginPath(); for (var bi = 0; bi < 10; bi++) { var ba = bi * 0.62832 - 1.5708, br = cell * pulse * (bi % 2 ? 0.75 : 1.4); ctx.lineTo(bx + Math.cos(ba) * br, by + Math.sin(ba) * br); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(1.5, cell * 0.07); ctx.lineJoin = 'round'; ctx.stroke(); K.face(ctx, bx, by, cell * 0.34, 'happy'); }
    var n = g.body.length, pts = [];
    for (var i = 0; i < n; i++) {
      var c = g.body[i], px = c.x, py = c.y;
      if (prevBody && prevBody[i] && mode === 'play' && !K.reduceMotion) { px = prevBody[i].x + (c.x - prevBody[i].x) * tFrac; py = prevBody[i].y + (c.y - prevBody[i].y) * tFrac; if (Math.abs(c.x - prevBody[i].x) > 1 || Math.abs(c.y - prevBody[i].y) > 1) { px = c.x; py = c.y; } }
      pts.push({ gx: px, gy: py, x: ox + (px + 0.5) * cell, y: oy + (py + 0.5) * cell });
    }
    drawTube(pts);
    if (n) {
      // head (2026-12-14, #13): glossy head with white eyes that look the way the snake is going
      var h = pts[0], d = S.DIRS[g.dir], hg = ctx.createRadialGradient(h.x - cell * 0.14, h.y - cell * 0.16, cell * 0.05, h.x, h.y, cell * 0.5);
      hg.addColorStop(0, '#eaffb0'); hg.addColorStop(0.45, '#b6ff3b'); hg.addColorStop(1, '#5fae12');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(h.x, h.y, cell * 0.56, 0, 6.283); ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(1.5, cell * 0.08); ctx.stroke();
      var ex = h.x + d.x * cell * 0.14, ey = h.y + d.y * cell * 0.14;
      for (var s = -1; s <= 1; s += 2) {
        var cx = ex + d.y * cell * 0.19 * s, cy = ey + d.x * cell * 0.19 * s;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, cell * 0.13, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#081210'; ctx.beginPath(); ctx.arc(cx + d.x * cell * 0.05, cy + d.y * cell * 0.05, cell * 0.07, 0, 6.283); ctx.fill();
      }
    }
  }
  // Snake body as one rounded tube (2026-12-14, #13): shadow, dark rim, body colour fading to the tail, top sheen.
  // A jump across a wrap-around edge breaks the tube instead of drawing a line across the board.
  function drawTube(pts) {
    var n = pts.length; if (n < 2) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var passes = [
      { w: 0.8, dx: 0.06, dy: 0.12, col: function () { return 'rgba(0,0,0,.28)'; } },
      { w: 0.8, dx: 0, dy: 0, col: function () { return K.INK; } },
      { w: 0.64, dx: 0, dy: 0, col: function (t) { return 'hsl(' + Math.round(82 + 250 * t) + ' 95% 62%)'; /* lime to pink, like a gradient sticker */ } },
      { w: 0.18, dx: -0.06, dy: -0.12, col: function () { return 'rgba(255,255,255,.28)'; } }
    ];
    passes.forEach(function (p) {
      ctx.lineWidth = cell * p.w;
      for (var i = n - 1; i > 0; i--) {
        var a = pts[i], b = pts[i - 1];
        if (Math.abs(a.gx - b.gx) > 1.01 || Math.abs(a.gy - b.gy) > 1.01) continue;
        ctx.strokeStyle = p.col(i / (n - 1));
        ctx.beginPath(); ctx.moveTo(a.x + p.dx * cell, a.y + p.dy * cell); ctx.lineTo(b.x + p.dx * cell, b.y + p.dy * cell); ctx.stroke();
      }
    });
    ctx.restore();
  }
  // Apple (2026-12-14, #13): shaded fruit with a stem, a leaf, a highlight and a soft ground shadow.
  function drawApple(fx, fy) {
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(fx + cell * 0.06, fy + cell * 0.32, cell * 0.3, cell * 0.1, 0, 0, 6.283); ctx.fill();
    var ag = ctx.createRadialGradient(fx - cell * 0.12, fy - cell * 0.1, cell * 0.04, fx, fy, cell * 0.42);
    ag.addColorStop(0, '#ff9fb0'); ag.addColorStop(0.45, '#ff2d55'); ag.addColorStop(1, '#a3102f');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(fx, fy + cell * 0.03, cell * 0.42, 0, 6.283); ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(1.5, cell * 0.07); ctx.stroke();
    ctx.strokeStyle = '#6b3a1f'; ctx.lineWidth = Math.max(1.5, cell * 0.07); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx, fy - cell * 0.28); ctx.lineTo(fx + cell * 0.04, fy - cell * 0.44); ctx.stroke();
    ctx.fillStyle = '#3ddc84'; ctx.beginPath(); ctx.ellipse(fx + cell * 0.16, fy - cell * 0.38, cell * 0.14, cell * 0.07, -0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(fx - cell * 0.2, fy - cell * 0.2, cell * 0.06, cell * 0.09, 0.7, 0, 6.283); ctx.fill(); K.face(ctx, fx, fy + cell * 0.06, cell * 0.36, 'happy');
  }
  function drawVs(size) {
    var tFrac = mode === 'play' ? Math.max(0, Math.min(1, acc * S.tickRateMatch(g))) : 1;
    if (mode === 'play' && acc < 0) {
      ctx.fillStyle = 'rgba(238,240,255,.85)'; ctx.font = '800 ' + Math.round(cell * 1.2) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Get ready…', ox + size / 2, oy + size * 0.5);
    }
    if (g.food) drawApple(ox + (g.food.x + 0.5) * cell, oy + (g.food.y + 0.5) * cell);
    g.snakes.forEach(function (s, p) {
      var n = s.body.length, prev = prevBodies && prevBodies[p];
      for (var i = n - 1; i >= 0; i--) {
        var c = s.body[i], px = c.x, py = c.y;
        if (prev && prev[i] && mode === 'play' && !K.reduceMotion) { px = prev[i].x + (c.x - prev[i].x) * tFrac; py = prev[i].y + (c.y - prev[i].y) * tFrac; }
        ctx.globalAlpha = s.alive ? 1 - i / Math.max(n, 1) * 0.4 : 0.35;
        ctx.fillStyle = PC[p];
        var pad = i === 0 ? 0.04 : 0.14;
        ctx.beginPath(); roundRect(ox + (px + pad) * cell, oy + (py + pad) * cell, cell * (1 - pad * 2), cell * (1 - pad * 2), cell * 0.28); ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = Math.max(1, cell * 0.07); ctx.stroke();
        if (i === 0) { ctx.fillStyle = '#081210'; ctx.font = '900 ' + Math.round(cell * 0.55) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(p + 1), ox + (px + 0.5) * cell, oy + (py + 0.54) * cell); }
      }
      ctx.globalAlpha = 1;
    });
  }
  function roundRect(x, y, w, h, r) { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (mode === 'play') update(dt);
    if (deadFlash > 0) deadFlash -= dt;
    draw();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  syncParty(); resize(); syncTitle(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = { state: function () {
    if (!g) return { mode: mode };
    if (vs) return { mode: mode, versus: true, over: g.over, winner: g.winner, wins: wins.slice(), snakes: g.snakes.map(function (s) { return { alive: s.alive, length: s.body.length, dir: s.dir, head: s.body[0] }; }) };
    return { mode: mode, score: g.score, length: g.body.length, dir: g.dir, head: g.body[0], food: g.food, over: g.over };
  } };
  K.ready();
})();
