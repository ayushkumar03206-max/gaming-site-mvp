/* RUSH ARENA (formerly Neon Dodge): rendering, input, screens and sound. The simulation lives in neon-logic.js.
 * The best score keeps its old storage key, so existing records (e.g. 798) carry over. */
(function () {
  'use strict';
  var K = window.GLKit, L = window.NeonLogic, $ = function (id) { return document.getElementById(id); };
  var NAME = 'RUSH ARENA';
  if (K) K.init(NAME);
  function post(m) { try { if (window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* ignore */ } }
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !L || !K) { post({ type: 'gl:error', message: 'Your browser could not start the game.' }); return; }

  var BEST_KEY = 'gl_neon_dodge_best'; // unchanged on purpose: keeps every player's existing best score
  var best = 0;
  try { best = Math.max(0, Math.floor(+localStorage.getItem(BEST_KEY) || 0)); } catch (e) { best = 0; }

  // ------------------------------------------------------------------ screen <-> world (u units)
  var W = 0, H = 0, DPR = 1, S = 1; // S = pixels per u
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    S = Math.min(W, H) / 100;
    if (run) L.resize(run, W / S, H / S); // keeps the orb and every obstacle at the same relative place
    buildBackdrop();
  }

  // ------------------------------------------------------------------ state
  var mode = 'title', run = null, particles = [], floats = [], shake = 0, flash = 0, lastShown = {}, trail = [];
  var stars = [];
  for (var si = 0; si < 80; si++) stars.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 });

  // ------------------------------------------------------------------ input
  var keys = {}, drag = null, lastKeyAt = 0, latency = [];
  var KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
  function clearInput() { keys = {}; drag = null; }
  window.addEventListener('keydown', function (e) {
    var onButton = document.activeElement && /^(BUTTON|INPUT)$/.test(document.activeElement.tagName);
    if (KEYMAP[e.code] || (e.code === 'Space' && !onButton)) e.preventDefault(); // the page must never scroll while the game has focus
    if (KEYMAP[e.code]) { if (!keys[KEYMAP[e.code]]) lastKeyAt = performance.now(); keys[KEYMAP[e.code]] = true; drag = null; }
    if (e.repeat) return;
    if ((e.code === 'KeyP' || e.code === 'Escape') && (mode === 'play' || mode === 'paused')) togglePause();
    else if (onButton && (e.code === 'Enter' || e.code === 'Space')) return; // the focused button handles it (no double start)
    else if ((e.code === 'Enter' || e.code === 'KeyR') && mode === 'over') start();
    else if ((e.code === 'Enter' || e.code === 'Space') && mode === 'title') start();
  });
  window.addEventListener('keyup', function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  // a key released while the game had no focus would otherwise stay "held" and drift the orb
  window.addEventListener('blur', function () { clearInput(); if (mode === 'play') togglePause(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { clearInput(); if (mode === 'play') togglePause(); } });

  // drag anywhere (mouse or touch): the orb follows the pointer's movement, not its position
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play') return;
    drag = { id: e.pointerId, fx: e.clientX, fy: e.clientY, px: run.player.x, py: run.player.y, gain: e.pointerType === 'mouse' ? 1 : 1.25, tx: null, ty: null };
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.tx = L.clamp(drag.px + (e.clientX - drag.fx) * drag.gain / S, 0, run.w);
    drag.ty = L.clamp(drag.py + (e.clientY - drag.fy) * drag.gain / S, 0, run.h);
  });
  function endDrag(e) { if (drag && e.pointerId === drag.id) drag = null; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  function currentInput() {
    if (drag && drag.tx != null) return { tx: drag.tx, ty: drag.ty };
    return { ax: (keys.r ? 1 : 0) - (keys.l ? 1 : 0), ay: (keys.d ? 1 : 0) - (keys.u ? 1 : 0) };
  }

  // ------------------------------------------------------------------ sound: effects (kit) + light synth music
  var music = { on: K.load('gl_rush_music', true), vol: K.load('gl_rush_volume', 60), ctx: null, gain: null, timer: null, next: 0, step: 0 };
  var NOTES = [57, 57, 64, 57, 60, 57, 67, 64, 53, 53, 60, 53, 57, 53, 64, 60]; // A minor / F loop (MIDI)
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function musicStart() {
    if (!music.on || K.sound.isMuted() || mode !== 'play') return;
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try {
      if (!music.ctx) { music.ctx = new C(); music.gain = music.ctx.createGain(); music.gain.connect(music.ctx.destination); }
      if (music.ctx.state === 'suspended') music.ctx.resume();
    } catch (e) { return; }
    music.gain.gain.value = 0.09 * music.vol / 100;
    if (music.timer) return;
    music.next = music.ctx.currentTime + 0.05;
    music.timer = setInterval(scheduleMusic, 90);
  }
  function musicStop() { clearInterval(music.timer); music.timer = null; }
  function scheduleMusic() {
    var c = music.ctx; if (!c) return;
    var bpm = 112 + Math.min(40, (run ? run.level - 1 : 0) * 4), stepLen = 60 / bpm / 2;
    while (music.next < c.currentTime + 0.25) {
      var n = NOTES[music.step % NOTES.length], t = music.next;
      voice(c, midi(n - 24), t, stepLen * 0.9, 'sawtooth', 0.5, 700);                 // bass
      if (music.step % 2 === 0) voice(c, midi(n + 12), t, stepLen * 0.5, 'square', 0.18, 2600); // arp
      if (music.step % 4 === 2) noiseHat(c, t);
      music.step++; music.next += stepLen;
    }
  }
  function voice(c, f, t, len, type, amp, cutoff) {
    var o = c.createOscillator(), g = c.createGain(), flt = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); flt.type = 'lowpass'; flt.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(flt); flt.connect(g); g.connect(music.gain); o.start(t); o.stop(t + len + 0.02);
  }
  var noiseBuf = null;
  function noiseHat(c, t) {
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 0.05, c.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(music.gain); s.start(t);
  }
  function syncSoundUi() {
    var m = K.sound.isMuted();
    $('muteBtn').textContent = m ? '🔇' : '🔊'; $('muteBtn').setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); $('muteBtn').setAttribute('aria-pressed', String(m));
    $('musicBtn').textContent = music.on ? '🎵 Music on' : '🎵 Music off'; $('musicBtn').setAttribute('aria-pressed', String(music.on));
    $('vol').value = String(music.vol);
  }
  $('muteBtn').addEventListener('click', function () { K.sound.setMuted(!K.sound.isMuted()); if (K.sound.isMuted()) musicStop(); else musicStart(); syncSoundUi(); refocus(); });
  $('musicBtn').addEventListener('click', function () { music.on = !music.on; K.save('gl_rush_music', music.on); if (!music.on) musicStop(); syncSoundUi(); });
  $('vol').addEventListener('input', function () { music.vol = +this.value; K.save('gl_rush_volume', music.vol); if (music.gain) music.gain.gain.value = 0.09 * music.vol / 100; });

  // ------------------------------------------------------------------ flow
  var SCREENS = ['title', 'paused', 'over'];
  function show(id) {
    SCREENS.forEach(function (x) { $(x).hidden = x !== id; });
    $('topbar').hidden = !(mode === 'play' || mode === 'paused');
    // last-game recording + Post on social media / download (GLKit.replay + GLKit.share), 2026-12-01
    if (K && K.replay) K.replay.onScreen(id);
  }
  function refocus() { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function start() {
    run = L.createRun({ w: W / S, h: H / S });
    particles = []; floats = []; trail = []; shake = 0; flash = 0; lastShown = {}; // a new run starts visually clean
    clearInput(); mode = 'play'; show(null); hud(true);
    // Creating the browser's audio engine can block for ~50-100 ms on some PCs: do it now, on the Play click,
    // instead of at the first sound in the middle of the run, and start the run clock only afterwards.
    K.sound.play('__warm'); musicStart(); refocus();
    last = performance.now();
    say('Go! Dodge everything.');
  }
  function togglePause() {
    if (mode === 'play') { mode = 'paused'; clearInput(); musicStop(); show('paused'); try { $('resumeBtn').focus({ preventScroll: true }); } catch (e) { /* ignore */ } say('Paused.'); }
    else if (mode === 'paused') { mode = 'play'; show(null); last = performance.now(); musicStart(); refocus(); say('Resumed.'); }
  }
  function toMenu() { mode = 'title'; run = null; clearInput(); musicStop(); particles = []; floats = []; trail = []; syncBest(); show('title'); try { $('playBtn').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function fmt(t) { var s = Math.floor(t); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function syncBest() { $('bestTitle').textContent = best ? 'Your best: ' + best : ''; }
  function gameOver() {
    mode = 'over'; musicStop();
    var s = L.score(run.t, run.bonus), isBest = s > best;
    if (isBest) { best = s; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
    $('finalScore').textContent = s; $('oBest').textContent = best; $('oTime').textContent = fmt(run.t);
    $('oLevel').textContent = run.level; $('oCores').textContent = run.cores;
    $('overTitle').textContent = isBest && s > 0 ? 'New best!' : 'Game over';
    $('bestOver').textContent = isBest && s > 0 ? 'You beat your best score!' : '';
    syncBest();
    K.sound.play('boom'); setTimeout(function () { K.sound.play('lose'); }, 250);
    say('Game over. Score ' + s + '. Best ' + best + '.');
    setTimeout(function () { if (mode === 'over') { show('over'); try { $('againBtn').focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }, 650);
  }
  function say(t) { var lv = $('live'); if (lv) lv.textContent = t; }
  $('playBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);
  $('restartBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', togglePause);
  $('pauseBtn').addEventListener('click', function () { togglePause(); });
  $('menuBtn').addEventListener('click', toMenu);
  $('menuBtn2').addEventListener('click', toMenu);
  window.addEventListener('message', function (ev) { if (ev.data && ev.data.type === 'gl:restart') start(); });
  // the page hands focus back to the game (after Share / Restart / Fullscreen): keys work straight away
  window.addEventListener('focus', function () { if (mode === 'play') refocus(); });

  // ------------------------------------------------------------------ update
  function update(dt) {
    var ev = L.step(run, dt, currentInput());
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'core') { burst(e.x, e.y, '#ffd23f', 16); floats.push({ t: '+' + L.CORE_BONUS, x: e.x, y: e.y, age: 0 }); K.sound.play('coin'); }
      else if (e.type === 'level') { floats.push({ t: 'LEVEL ' + e.level, x: run.w / 2, y: run.h * 0.32, age: 0, big: true }); K.sound.play('power'); say('Level ' + e.level); var lc = $('hLevel').parentNode; lc.classList.remove('up'); void lc.offsetWidth; lc.classList.add('up'); }
      else if (e.type === 'laserWarn') K.sound.play('blip');
      else if (e.type === 'crash') { burst(run.player.x, run.player.y, '#29f0ff', reduce ? 12 : 40); burst(run.player.x, run.player.y, '#ff3fb4', reduce ? 8 : 30); shake = reduce ? 0 : 0.35; flash = 0.25; K.sound.play('hit'); gameOver(); }
    }
    if (mode === 'play') {
      trail.push({ x: run.player.x, y: run.player.y }); if (trail.length > 10) trail.shift();
      if (lastKeyAt && run.player.vx * run.player.vx + run.player.vy * run.player.vy > 1) { latency.push(performance.now() - lastKeyAt); if (latency.length > 50) latency.shift(); lastKeyAt = 0; }
    }
  }
  var reduce = K.reduceMotion;
  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 10 + Math.random() * 35;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.5, age: 0, c: color });
    }
  }
  function updateFx(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var q = particles[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96;
      if (q.age > q.life) particles.splice(i, 1);
    }
    for (var j = floats.length - 1; j >= 0; j--) { var f = floats[j]; f.age += dt; f.y -= (f.big ? 6 : 20) * dt; if (f.age > (f.big ? 1.2 : 0.8)) floats.splice(j, 1); }
    if (shake > 0) shake -= dt;
    if (flash > 0) flash -= dt;
  }

  // ------------------------------------------------------------------ HUD (DOM; text changes only when the value changes)
  function hud(force) {
    if (!run) return;
    var v = { s: L.score(run.t, run.bonus), b: Math.max(best, L.score(run.t, run.bonus)), l: run.level, t: fmt(run.t) };
    if (force || v.s !== lastShown.s) $('hScore').textContent = v.s;
    if (force || v.b !== lastShown.b) $('hBest').textContent = v.b;
    if (force || v.l !== lastShown.l) $('hLevel').textContent = v.l;
    if (force || v.t !== lastShown.t) $('hTime').textContent = v.t;
    lastShown = v;
  }

  // ------------------------------------------------------------------ draw
  var backdrop = null;
  function buildBackdrop() {
    // static background (gradient + vignette + arena frame) drawn once per size instead of every frame
    backdrop = document.createElement('canvas'); backdrop.width = canvas.width; backdrop.height = canvas.height;
    var b = backdrop.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0);
    var g = b.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0f2b'); g.addColorStop(1, '#04050d');
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    var v = b.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); b.fillStyle = v; b.fillRect(0, 0, W, H);
    b.strokeStyle = 'rgba(41,240,255,.35)'; b.lineWidth = 2; b.shadowColor = '#29f0ff'; b.shadowBlur = 12;
    b.strokeRect(1, 1, W - 2, H - 2);
  }
  function X(u) { return u * S; }
  function draw(now) {
    ctx.save();
    if (shake > 0 && !reduce) ctx.translate((Math.random() - 0.5) * S * shake * 8, (Math.random() - 0.5) * S * shake * 8);
    if (backdrop) ctx.drawImage(backdrop, 0, 0, W, H);
    var tt = run ? run.t : now / 1000;
    // moving grid floor
    ctx.strokeStyle = 'rgba(122,125,255,0.09)'; ctx.lineWidth = 1;
    var gs = 8 * S, off = (tt * 12 * S) % gs;
    ctx.beginPath();
    for (var gx = 0; gx < W; gx += gs) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (var gy = off - gs; gy < H; gy += gs) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i], y = (st.y * H + tt * 8 * S * st.z) % H;
      ctx.fillStyle = 'rgba(200,210,255,' + (0.25 + st.z * 0.5) + ')';
      ctx.fillRect(st.x * W, y, 1.5 * st.z + 0.5, 1.5 * st.z + 0.5);
    }
    if (run) {
      for (var k = 0; k < run.things.length; k++) drawThing(run.things[k], now);
      if (mode !== 'over' || shake > 0.25) drawPlayer(now);
    }
    for (var p = 0; p < particles.length; p++) {
      var q = particles[p];
      ctx.globalAlpha = Math.max(0, 1 - q.age / q.life); ctx.fillStyle = q.c;
      ctx.fillRect(X(q.x) - S * 0.5, X(q.y) - S * 0.5, S, S);
    }
    ctx.globalAlpha = 1;
    for (var f = 0; f < floats.length; f++) {
      var fl = floats[f], life = fl.big ? 1.2 : 0.8;
      ctx.globalAlpha = Math.max(0, 1 - fl.age / life); ctx.fillStyle = fl.big ? '#b6ff3b' : '#ffd23f';
      ctx.font = '900 ' + Math.round((fl.big ? 7 : 4) * S) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(fl.t, X(fl.x), X(fl.y));
    }
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (flash * 1.6) + ')'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  function drawThing(o, now) {
    if (o.k === 'bar') {
      var x = X(o.x), y = X(o.y), w = X(o.w), h = X(o.h), r = h / 2;
      ctx.save(); ctx.shadowColor = '#ff3fb4'; ctx.shadowBlur = 14;
      var g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#ff8fd2'); g.addColorStop(1, '#d4127f');
      ctx.fillStyle = g; roundRect(x, y, w, h, r); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(x + r, y + h * 0.22, Math.max(0, w - 2 * r), Math.max(1, h * 0.14));
      ctx.restore();
    } else if (o.k === 'shard') {
      ctx.save(); ctx.translate(X(o.x), X(o.y)); ctx.rotate(o.a);
      var rr = X(o.r);
      ctx.shadowColor = '#ff8a3d'; ctx.shadowBlur = 16; ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.moveTo(0, -rr * 1.3); ctx.lineTo(rr, 0); ctx.lineTo(0, rr * 1.3); ctx.lineTo(-rr, 0); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#ffd7b8';
      ctx.beginPath(); ctx.moveTo(0, -rr * 0.55); ctx.lineTo(rr * 0.4, 0); ctx.lineTo(0, rr * 0.55); ctx.lineTo(-rr * 0.4, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (o.k === 'laser') {
      var warn = o.age < o.warn, pos = X(o.pos);
      ctx.save();
      if (warn) {
        // warning: flashing dashed line, a fill bar that shows how soon it fires, and markers at both ends
        var frac = o.age / o.warn;
        ctx.globalAlpha = 0.45 + 0.4 * Math.abs(Math.sin(o.age * (10 + frac * 18)));
        ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 2; ctx.setLineDash([2 * S, 1.4 * S]);
        ctx.beginPath(); if (o.horiz) { ctx.moveTo(0, pos); ctx.lineTo(W, pos); } else { ctx.moveTo(pos, 0); ctx.lineTo(pos, H); } ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 0.25 + 0.5 * frac; ctx.fillStyle = '#ff4d4d';
        var band = X(o.th) * (0.3 + frac);
        if (o.horiz) ctx.fillRect(0, pos - band / 2, W * frac, band); else ctx.fillRect(pos - band / 2, 0, band, H * frac);
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffdddd'; var m = 1.6 * S;
        if (o.horiz) { tri(0, pos, m, 0); tri(W, pos, -m, 0); } else { tri(pos, 0, 0, m); tri(pos, H, 0, -m); }
      } else {
        ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = X(o.th); ctx.shadowColor = '#ff4d4d'; ctx.shadowBlur = 24;
        ctx.beginPath(); if (o.horiz) { ctx.moveTo(0, pos); ctx.lineTo(W, pos); } else { ctx.moveTo(pos, 0); ctx.lineTo(pos, H); } ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = X(o.th) * 0.3; ctx.shadowBlur = 0; ctx.stroke();
      }
      ctx.restore();
    } else if (o.k === 'core') {
      var cx = X(o.x), cy = X(o.y), cr = X(o.r) * (1 + 0.12 * Math.sin(o.a));
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.a * 0.5);
      ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18; ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); for (var s6 = 0; s6 < 6; s6++) { var an = s6 * Math.PI / 3; ctx.lineTo(Math.cos(an) * cr * 1.15, Math.sin(an) * cr * 1.15); } ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff6c2'; ctx.beginPath(); ctx.arc(0, 0, cr * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  function tri(x, y, dx, dy) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx + dy * 0.8, y + dy + dx * 0.8); ctx.lineTo(x + dx - dy * 0.8, y + dy - dx * 0.8); ctx.closePath(); ctx.fill(); }
  function roundRect(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawPlayer(now) {
    var p = run.player, px = X(p.x), py = X(p.y), r = X(p.r);
    // light trail
    for (var i = 0; i < trail.length; i++) {
      var a = (i + 1) / trail.length;
      ctx.globalAlpha = a * 0.25; ctx.fillStyle = '#29f0ff';
      ctx.beginPath(); ctx.arc(X(trail[i].x), X(trail[i].y), r * (0.4 + a * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.shadowColor = '#29f0ff'; ctx.shadowBlur = 26;
    var g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#9ffbff'); g.addColorStop(0.75, '#29f0ff'); g.addColorStop(1, '#0a7f8c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(182,255,59,' + (0.35 + 0.25 * Math.sin(now / 160)) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, r * 1.45, 0, Math.PI * 2); ctx.stroke();
  }

  // ------------------------------------------------------------------ loop + FPS meter
  var last = performance.now(), fpsFrames = [], workMs = [], slowLog = [], prevFrame = performance.now();
  function frame(now) {
    // rAF's timestamp can be a little older than the click that started the run: never step backwards in time
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now);
    var w0 = performance.now();
    if (mode === 'play') { update(dt); if (mode === 'play') hud(); }
    updateFx(dt);
    draw(now);
    var work = performance.now() - w0;
    workMs.push(work); if (workMs.length > 240) workMs.shift();
    if (slowLog.length < 40 && (work > 25 || now - prevFrame > 45)) slowLog.push({ gap: Math.round(now - prevFrame), work: Math.round(work), t: run ? +run.t.toFixed(2) : 0, mode: mode });
    prevFrame = now;
    fpsFrames.push(now); while (fpsFrames.length && now - fpsFrames[0] > 1000) fpsFrames.shift();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize(); syncBest(); syncSoundUi(); show('title');
  requestAnimationFrame(frame);

  // Read-only state + QA helpers for automated tests (tests/e2e). They never change normal play.
  window.RushDebug = window.NeonDodgeDebug = {
    state: function () {
      return { mode: mode, t: run ? run.t : 0, score: run ? L.score(run.t, run.bonus) : 0, bonus: run ? run.bonus : 0, cores: run ? run.cores : 0,
        x: run ? run.player.x : 0, y: run ? run.player.y : 0, vx: run ? run.player.vx : 0, vy: run ? run.player.vy : 0,
        w: run ? run.w : W / S, h: run ? run.h : H / S, things: run ? run.things.length : 0, level: run ? run.level : 1,
        floats: floats.length, best: best, keys: Object.keys(keys).filter(function (k) { return keys[k]; }) };
    },
    run: function () { return run; },
    crash: function () { if (mode === 'play') { run.over = true; run.crashedBy = 'test'; gameOver(); } },
    perf: function () {
      var sorted = workMs.slice().sort(function (a, b) { return a - b; });
      return { fps: fpsFrames.length, frameWorkMsAvg: sorted.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, sorted.length), frameWorkMsP95: sorted[Math.floor(sorted.length * 0.95)] || 0, inputLatencyMs: latency.slice(), slowFrames: slowLog.slice() };
    }
  };
  K.ready(); // tells the site player the game loaded (gl:ready)
})();
