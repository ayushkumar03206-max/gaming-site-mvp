/* Car Parking Challenge: top-down parking with steering physics, 9 levels in 3 difficulties. Solo, or 2-4 players
 * taking turns on the same level (fastest clean park wins). Canvas 2D. */
(function () {
  'use strict';
  var K = window.GLKit, P = window.ParkingLogic, $ = K.$;
  K.init('Car Parking Challenge');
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
    if (players > 1) { t.textContent = 'P' + (cur + 1); t.style.borderColor = t.style.color = carColor(); }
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
    var ev = P.step(g, dt, { throttle: th, steer: steer, brake: keys.brake });
    ev.forEach(function (e) { if (e.type === 'crash') result(false); else if (e.type === 'parked') result(true); });
    $('hTime').textContent = g.time.toFixed(1);
  }

  function rect(r, fill, stroke) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a || 0);
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.6; ctx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h); }
    ctx.restore();
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // ---- look (2026-12-01): asphalt with grain, painted bay lines, concrete barriers, shaded cars with shadows ----
  var asphalt = null;
  function asphaltPattern() {
    if (asphalt) return asphalt;
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    x.fillStyle = '#30343d'; x.fillRect(0, 0, 64, 64);
    for (var i = 0; i < 420; i++) { var v = Math.random(); x.fillStyle = v < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.07)'; x.fillRect(Math.random() * 64, Math.random() * 64, 1, 1); }
    asphalt = ctx.createPattern(c, 'repeat'); return asphalt;
  }
  var PARKED = ['#5d6b85', '#8a5a5a', '#4f7a6a', '#7b6a92', '#9a8a6a', '#5a7f99'];
  function bayLines(r, col, back) {
    // two side lines + a back line, like painted parking bays (open towards the driver)
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a || 0);
    var w = r.w + 1.6, h = r.h + 1.2, lw = 0.55;
    ctx.fillStyle = col;
    ctx.fillRect(-w / 2 - lw / 2, -h / 2, lw, h); ctx.fillRect(w / 2 - lw / 2, -h / 2, lw, h);
    if (back !== false) ctx.fillRect(-w / 2 - lw / 2, -h / 2, w + lw, lw);
    ctx.restore();
  }
  function barrier(o) {
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a || 0);
    var w = o.w, h = o.h;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2 + 0.5, -h / 2 + 0.7, w, h);
    var g2 = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g2.addColorStop(0, '#9aa0ab'); g2.addColorStop(1, '#5f6570');
    ctx.fillStyle = g2; ctx.fillRect(-w / 2, -h / 2, w, h);
    // hazard stripes on the long side
    ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(255,196,0,.85)'; var long = Math.max(w, h), step = 3.2;
    for (var t = -long; t < long; t += step * 2) { ctx.beginPath(); if (w >= h) { ctx.moveTo(-w / 2 + t, -h / 2); ctx.lineTo(-w / 2 + t + step, -h / 2); ctx.lineTo(-w / 2 + t + step - h, h / 2); ctx.lineTo(-w / 2 + t - h, h / 2); } else { ctx.moveTo(-w / 2, -h / 2 + t); ctx.lineTo(-w / 2, -h / 2 + t + step); ctx.lineTo(w / 2, -h / 2 + t + step - w); ctx.lineTo(w / 2, -h / 2 + t - w); } ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 0.25; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function drawCar(c, body, player) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    var w = c.w, h = c.h;
    ctx.fillStyle = 'rgba(0,0,0,.38)'; rr(-w / 2 + 0.5, -h / 2 + 0.9, w, h, 1.4); ctx.fill();              // shadow
    ctx.fillStyle = '#0d0f14'; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {                // tyres
      ctx.save(); ctx.translate(p[0] * (w / 2 - 0.15), p[1] * (h / 2 - 2.2));
      if (player && p[1] < 0) ctx.rotate(c.steer || 0);
      rr(-0.65, -1.25, 1.3, 2.5, 0.4); ctx.fill(); ctx.restore();
    });
    var gb = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    gb.addColorStop(0, shade(body, -0.25)); gb.addColorStop(0.5, shade(body, 0.12)); gb.addColorStop(1, shade(body, -0.25));
    ctx.fillStyle = gb; rr(-w / 2, -h / 2, w, h, 1.5); ctx.fill();
    ctx.fillStyle = 'rgba(15,22,38,.9)';                                                                   // windscreen + rear window
    rr(-w / 2 + 0.7, -h / 2 + 2.1, w - 1.4, 2.1, 0.5); ctx.fill(); rr(-w / 2 + 0.8, h / 2 - 2.9, w - 1.6, 1.5, 0.4); ctx.fill();
    ctx.fillStyle = shade(body, -0.08); rr(-w / 2 + 0.9, -h / 2 + 4.4, w - 1.8, h - 7.5, 0.6); ctx.fill(); // roof
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-w / 2 + 1, -h / 2 + 2.3, w * 0.35, 0.5);         // glass shine
    if (player) {
      ctx.fillStyle = '#fff6c2'; rr(-w / 2 + 0.4, -h / 2 + 0.1, 1.3, 0.7, 0.3); ctx.fill(); rr(w / 2 - 1.7, -h / 2 + 0.1, 1.3, 0.7, 0.3); ctx.fill();
      var beam = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 - 7); beam.addColorStop(0, 'rgba(255,246,194,.22)'); beam.addColorStop(1, 'rgba(255,246,194,0)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(-w / 2 + 0.5, -h / 2); ctx.lineTo(w / 2 - 0.5, -h / 2); ctx.lineTo(w / 2 + 1.5, -h / 2 - 7); ctx.lineTo(-w / 2 - 1.5, -h / 2 - 7); ctx.fill();
    }
    ctx.fillStyle = '#ff4d4d'; ctx.fillRect(-w / 2 + 0.4, h / 2 - 0.6, 1.1, 0.5); ctx.fillRect(w / 2 - 1.5, h / 2 - 0.6, 1.1, 0.5); // tail lights
    ctx.restore();
  }
  function shade(hex, k) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
    var n = parseInt(m[1], 16), r = n >> 16, g2 = (n >> 8) & 255, b = n & 255, t = k < 0 ? 0 : 255, a = Math.abs(k);
    return 'rgb(' + Math.round(r + (t - r) * a) + ',' + Math.round(g2 + (t - g2) * a) + ',' + Math.round(b + (t - b) * a) + ')';
  }
  function draw() {
    ctx.fillStyle = '#0b0d1a'; ctx.fillRect(0, 0, view.W, view.H);
    ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
    // kerb around the lot, then asphalt
    ctx.fillStyle = '#7d828c'; ctx.fillRect(-2.2, -2.2, P.W + 4.4, P.H + 4.4);
    ctx.fillStyle = '#c9ccd2'; ctx.fillRect(-1.2, -1.2, P.W + 2.4, P.H + 2.4);
    ctx.save(); ctx.scale(0.25, 0.25); ctx.fillStyle = asphaltPattern(); ctx.fillRect(0, 0, P.W * 4, P.H * 4); ctx.restore();
    var vg = ctx.createRadialGradient(P.W / 2, P.H / 2, P.H * 0.2, P.W / 2, P.H / 2, P.H * 0.8);
    vg.addColorStop(0, 'rgba(255,255,255,.04)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, P.W, P.H);
    // faded driving arrows down the middle, like a real car park
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (var y = 20; y < P.H; y += 38) { ctx.beginPath(); ctx.moveTo(P.W / 2, y - 5); ctx.lineTo(P.W / 2 + 3, y); ctx.lineTo(P.W / 2 + 1.2, y); ctx.lineTo(P.W / 2 + 1.2, y + 5); ctx.lineTo(P.W / 2 - 1.2, y + 5); ctx.lineTo(P.W / 2 - 1.2, y); ctx.lineTo(P.W / 2 - 3, y); ctx.fill(); }
    if (g) {
      var ok = g.inBay;
      g.def.obstacles.forEach(function (o) { if (o.parked) bayLines(o, 'rgba(240,240,240,.55)'); });
      // target bay: painted lines, tinted floor, a P marking; it glows green while the car is inside
      rect(g.bay, ok ? 'rgba(61,220,132,.30)' : 'rgba(61,220,132,.10)');
      bayLines(g.bay, ok ? '#5cf09c' : '#f4f4f4');
      ctx.save(); ctx.translate(g.bay.x, g.bay.y); ctx.rotate(g.bay.a); ctx.fillStyle = ok ? 'rgba(92,240,156,.85)' : 'rgba(255,255,255,.35)'; ctx.font = '900 5px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', 0, 0); ctx.restore();
      g.def.obstacles.forEach(function (o, i) { if (o.parked) drawCar(o, PARKED[i % PARKED.length]); else barrier(o); });
      drawCar(g.car, g.state === 'crashed' ? '#ff4d6d' : carColor(), true);
      if (g.hold > 0) { ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(g.car.x, g.car.y, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, g.hold / 0.6)); ctx.stroke(); }
    }
    ctx.restore();
  }

  var last = performance.now();
  function frame(now) { var dt = Math.min(0.033, (now - last) / 1000); last = now; if (mode === 'play') update(dt); draw(); requestAnimationFrame(frame); }
  window.addEventListener('resize', resize);
  resize(); buildLevelList(); syncParty(); screens.show('title');
  requestAnimationFrame(frame);
  window.GLDebug = {
    state: function () { return g ? { mode: mode, level: levelIdx, state: g.state, x: g.car.x, y: g.car.y, a: g.car.a, speed: g.car.speed, time: g.time, players: players, cur: cur, runs: runs.slice() } : { mode: mode }; },
    finish: function (ok) { if (mode === 'play') result(ok); } // QA helper: end the current attempt (tests cannot drive real parking reliably)
  };
  K.ready();
})();
