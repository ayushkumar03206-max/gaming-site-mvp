/* Rush Arena (formerly Neon Dodge): rendering, input, screens and sound. The simulation lives in neon-logic.js.
 * The best score keeps its old storage key, so existing records (e.g. 798) carry over. */
(function () {
  'use strict';
  var K = window.GLKit, L = window.NeonLogic, $ = function (id) { return document.getElementById(id); };
  var NAME = 'Rush Arena';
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
    if (isBest && s > 0) K.markBest();
    $('finalScore').textContent = s; $('oBest').textContent = best; $('oTime').textContent = fmt(run.t);
    $('oLevel').textContent = run.level; $('oCores').textContent = run.cores;
    $('overTitle').textContent = isBest && s > 0 ? 'New best!' : 'Game over';
    $('bestOver').textContent = isBest && s > 0 ? 'You beat your best score!' : '';
    syncBest();
    K.sound.play('boom'); setTimeout(function () { K.sound.play('lose'); }, 250);
    say('Game over. Score ' + s + '. Best ' + best + '.');
    setTimeout(function () { if (mode === 'over') K.endScreen(function () { if (mode !== 'over') return; show('over'); $('over').classList.add('gl-pop'); try { $('againBtn').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }); }, 650);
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
      if (e.type === 'core') { burst(e.x, e.y, '#ffd23f', 16); floats.push({ t: '+' + L.CORE_BONUS, x: e.x, y: e.y, age: 0 }); K.sound.play('coin'); K.fx.burst(X(e.x), X(e.y), { n: 8, color: '#ffd93b', size: 0.8 }); }
      else if (e.type === 'level') { K.cheer('Level ' + e.level + '!'); floats.push({ t: 'LEVEL ' + e.level, x: run.w / 2, y: run.h * 0.32, age: 0, big: true }); K.sound.play('power'); say('Level ' + e.level); var lc = $('hLevel').parentNode; lc.classList.remove('up'); void lc.offsetWidth; lc.classList.add('up'); }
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
  // Everything that glows is painted once per screen size into small offscreen canvases (sprites) and then copied:
  // canvas shadows are slow, copies are cheap. Shapes keep the sizes neon-logic.js uses for hits.
  var backdrop = null, gridTile = null, sprites = null;
  function offscreen(w, h, paint) { // w, h in CSS pixels; painted at device pixels
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * DPR)); c.height = Math.max(1, Math.ceil(h * DPR));
    var b = c.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0); paint(b, w, h);
    return { c: c, w: c.width / DPR, h: c.height / DPR };
  }
  function glowSpot(b, x, y, r, rgb, a) {
    var g = b.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(0.45, 'rgba(' + rgb + ',' + a * 0.32 + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    b.fillStyle = g; b.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function poly(b, pts) { b.beginPath(); for (var i = 0; i < pts.length; i++) b.lineTo(pts[i][0], pts[i][1]); b.closePath(); }
  function buildBackdrop() {
    var big = Math.max(W, H), f;
    backdrop = offscreen(W, H, function (b) {
      var g = b.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#15123f'); g.addColorStop(0.55, '#0a0b25'); g.addColorStop(1, '#05060f');
      b.fillStyle = g; b.fillRect(0, 0, W, H);
      glowSpot(b, W * 0.16, H * 0.2, big * 0.42, '122,60,255', 0.26);
      glowSpot(b, W * 0.88, H * 0.34, big * 0.36, '255,63,180', 0.15);
      glowSpot(b, W * 0.5, H * 1.02, big * 0.5, '20,150,220', 0.22);
    });
    f = offscreen(W, H, function (b) { // vignette and arena frame, drawn above the moving floor
      var v = b.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.35, W / 2, H / 2, big * 0.72);
      v.addColorStop(0, 'rgba(2,3,10,0)'); v.addColorStop(1, 'rgba(2,3,10,.62)'); b.fillStyle = v; b.fillRect(0, 0, W, H);
      b.strokeStyle = 'rgba(41,240,255,.3)'; b.lineWidth = 2; b.shadowColor = '#29f0ff'; b.shadowBlur = 12 * DPR; b.strokeRect(1, 1, W - 2, H - 2);
      var k = 7 * S, q = 1.5; b.strokeStyle = '#7df6ff'; b.lineWidth = 3; b.lineCap = 'round'; // bright corner brackets
      [[q, q, 1, 1], [W - q, q, -1, 1], [q, H - q, 1, -1], [W - q, H - q, -1, -1]].forEach(function (c) {
        b.beginPath(); b.moveTo(c[0] + c[2] * k, c[1]); b.lineTo(c[0], c[1]); b.lineTo(c[0], c[1] + c[3] * k); b.stroke();
      });
    });
    var gs = 8 * S;
    gridTile = offscreen(W, H + gs, function (b) { // floor plates: one screen plus one row, so it can scroll by a row
      for (var y = 0; y * gs < H + gs; y++) for (var x = 0; x * gs < W; x++) {
        var n = (x * 7 + y * 13 + x * y * 3) % 11; if (n < 2) { b.fillStyle = n ? 'rgba(122,125,255,.035)' : 'rgba(41,240,255,.04)'; b.fillRect(x * gs, y * gs, gs, gs); }
      }
      b.strokeStyle = 'rgba(134,138,255,.13)'; b.lineWidth = 1; b.beginPath();
      for (var gx = 0; gx < W; gx += gs) { b.moveTo(gx, 0); b.lineTo(gx, H + gs); }
      for (var gy = 0; gy <= H + gs; gy += gs) { b.moveTo(0, gy); b.lineTo(W, gy); }
      b.stroke(); b.fillStyle = 'rgba(160,190,255,.3)';
      for (gx = 0; gx < W; gx += gs) for (gy = 0; gy <= H + gs; gy += gs) b.fillRect(gx - 1, gy - 1, 2, 2);
    });
    sprites = { frame: f, bars: {}, shard: shardSprite(2.6 * S), core: coreSprite(1.8 * S), orb: orbSprite(2.4 * S), beam: null };
  }
  // a neon tube in a dark metal holder; one sprite per width (whole pixels)
  function barSprite(w, h) {
    var key = Math.round(w), pad = h * 1.6;
    if (sprites.bars[key]) return sprites.bars[key];
    var o = offscreen(key + pad * 2, h + pad * 2, function (b) {
      var x = pad, y = pad, r = h / 2, i = h * 0.2, cap = h * 0.95;
      b.shadowColor = '#ff3fb4'; b.shadowBlur = h * 1.1 * DPR; b.fillStyle = '#ff3fb4'; roundRect(x, y, key, h, r, b); b.fill(); b.shadowBlur = 0;
      var m = b.createLinearGradient(0, y, 0, y + h); m.addColorStop(0, '#ff9ad8'); m.addColorStop(0.5, '#e0218f'); m.addColorStop(1, '#8a0a55');
      b.fillStyle = m; roundRect(x, y, key, h, r, b); b.fill();
      var t = b.createLinearGradient(0, y + i, 0, y + h - i); t.addColorStop(0, '#ffc4e8'); t.addColorStop(0.45, '#fff4fb'); t.addColorStop(1, '#ff63c3');
      b.fillStyle = t; roundRect(x + cap, y + i, key - cap * 2, h - i * 2, r, b); b.fill();
      b.fillStyle = 'rgba(70,4,44,.6)'; b.fillRect(x + cap * 0.72, y + h * 0.12, h * 0.13, h * 0.76); b.fillRect(x + key - cap * 0.72 - h * 0.13, y + h * 0.12, h * 0.13, h * 0.76);
      b.fillStyle = 'rgba(255,255,255,.55)'; roundRect(x + r, y + h * 0.09, key - h, h * 0.09, h * 0.05, b); b.fill();
    });
    o.pad = pad; sprites.bars[key] = o; return o;
  }
  function shardSprite(r) { // an ember crystal: four facets, two lit and two in shade
    return offscreen(r * 5, r * 5, function (b, w) {
      b.translate(w / 2, w / 2); glowSpot(b, 0, 0, r * 2.4, '255,120,40', 0.5);
      var t = [0, -r * 1.3], e = [r, 0], d = [0, r * 1.3], l = [-r, 0], c = [-r * 0.12, -r * 0.18];
      [[t, e, '#ffb36b'], [e, d, '#c94a12'], [d, l, '#f0701f'], [l, t, '#ffe0b8']].forEach(function (q) { b.fillStyle = q[2]; poly(b, [q[0], q[1], c]); b.fill(); });
      b.strokeStyle = '#fff0dc'; b.lineWidth = Math.max(1, r * 0.09); b.lineJoin = 'round'; poly(b, [t, e, d, l]); b.stroke();
      K.face(b, 0, 0.1 * r, r * 0.62, 'angry');
    });
  }
  function coreSprite(r) { // a cut gold gem
    return offscreen(r * 7, r * 7, function (b, w) {
      b.translate(w / 2, w / 2); glowSpot(b, 0, 0, r * 3.4, '255,205,60', 0.5);
      var out = [], inn = [], shade = ['#f0a514', '#c97a06', '#e39510', '#ffd955', '#fff0a6', '#ffe06a'];
      for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; out.push([Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15]); inn.push([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62]); }
      for (i = 0; i < 6; i++) { var j = (i + 1) % 6; b.fillStyle = shade[i]; poly(b, [out[i], out[j], inn[j], inn[i]]); b.fill(); }
      var g = b.createLinearGradient(-r * 0.5, -r * 0.6, r * 0.5, r * 0.6); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, '#ffc832'); b.fillStyle = g; poly(b, inn); b.fill();
      b.strokeStyle = '#fff3b8'; b.lineWidth = Math.max(1, r * 0.09); poly(b, out); b.stroke(); K.face(b, 0, 0, r * 0.62, 'happy');
    });
  }
  function orbSprite(r) { // the player: a glass ball with a lit core
    return offscreen(r * 7, r * 7, function (b, w) {
      b.translate(w / 2, w / 2); glowSpot(b, 0, 0, r * 3.4, '41,240,255', 0.6);
      var g = b.createRadialGradient(r * 0.1, r * 0.25, r * 0.05, 0, 0, r); g.addColorStop(0, '#d8ffff'); g.addColorStop(0.35, '#4df3ff'); g.addColorStop(0.75, '#0fa9c9'); g.addColorStop(1, '#063f63');
      b.fillStyle = g; b.beginPath(); b.arc(0, 0, r, 0, 7); b.fill();
      b.strokeStyle = 'rgba(190,255,255,.9)'; b.lineWidth = Math.max(1, r * 0.09); b.beginPath(); b.arc(0, 0, r * 0.95, 0, 7); b.stroke();
      b.fillStyle = 'rgba(255,255,255,.9)'; b.beginPath(); b.ellipse(-r * 0.36, -r * 0.62, r * 0.26, r * 0.12, -0.6, 0, 7); b.fill(); K.face(b, 0, r * 0.1, r * 0.82, 'cool');
    });
  }
  // cross-section of the firing laser, stretched along the arena
  function beamSprite(th) {
    if (sprites.beam && sprites.beam.th === th) return sprites.beam;
    sprites.beam = offscreen(4, th * 5, function (b, w, h) {
      var g = b.createLinearGradient(0, 0, 0, h), e = 0.5 - 0.5 * th / h, c = '255,60,70';
      g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(e * 0.6, 'rgba(' + c + ',.16)'); g.addColorStop(e - 0.01, 'rgba(' + c + ',.5)');
      g.addColorStop(e, '#ff3b48'); g.addColorStop(0.44, '#ffb0b0'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.56, '#ffb0b0'); g.addColorStop(1 - e, '#ff3b48');
      g.addColorStop(1 - e + 0.01, 'rgba(' + c + ',.5)'); g.addColorStop(1 - e * 0.6, 'rgba(' + c + ',.16)'); g.addColorStop(1, 'rgba(' + c + ',0)');
      b.fillStyle = g; b.fillRect(0, 0, w + 1, h);
    });
    sprites.beam.th = th; return sprites.beam;
  }
  function stamp(sp, x, y) { ctx.drawImage(sp.c, x - sp.w / 2, y - sp.h / 2, sp.w, sp.h); }
  function X(u) { return u * S; }
  function draw(now) {
    ctx.save();
    if (shake > 0 && !reduce) ctx.translate((Math.random() - 0.5) * S * shake * 8, (Math.random() - 0.5) * S * shake * 8);
    ctx.drawImage(backdrop.c, 0, 0, backdrop.w, backdrop.h);
    var tt = run ? run.t : now / 1000, gs = 8 * S;
    ctx.drawImage(gridTile.c, 0, (tt * 12 * S) % gs - gs, gridTile.w, gridTile.h); // moving floor
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i], y = (st.y * H + tt * 8 * S * st.z) % H, sz = 1.5 * st.z + 0.5;
      ctx.fillStyle = 'rgba(200,210,255,' + (0.2 + st.z * 0.5) + ')';
      ctx.fillRect(st.x * W, y, sz, sz);
    }
    ctx.drawImage(sprites.frame.c, 0, 0, sprites.frame.w, sprites.frame.h);
    if (run) {
      for (var k = 0; k < run.things.length; k++) drawThing(run.things[k], now);
      if (mode !== 'over' || shake > 0.25) drawPlayer(now);
    }
    for (var p = 0; p < particles.length; p++) {
      var q = particles[p];
      ctx.globalAlpha = Math.max(0, 1 - q.age / q.life); ctx.fillStyle = q.c;
      var pr = S * 0.65 * (1 - 0.6 * q.age / q.life);
      ctx.beginPath(); ctx.arc(X(q.x), X(q.y), pr, 0, Math.PI * 2); ctx.fill();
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
      var bs = barSprite(X(o.w), X(o.h));
      ctx.drawImage(bs.c, X(o.x) - bs.pad, X(o.y) - bs.pad, bs.w, bs.h);
    } else if (o.k === 'shard') {
      if (!reduce) { // fading tail behind the direction of flight
        var sl = Math.sqrt(o.vx * o.vx + o.vy * o.vy) || 1, tx = -o.vx / sl, ty = -o.vy / sl, sr = X(o.r), sx = X(o.x), sy = X(o.y);
        var sg = ctx.createLinearGradient(sx, sy, sx + tx * sr * 5, sy + ty * sr * 5); sg.addColorStop(0, 'rgba(255,138,61,.4)'); sg.addColorStop(1, 'rgba(255,138,61,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(sx - ty * sr * 0.8, sy + tx * sr * 0.8); ctx.lineTo(sx + tx * sr * 5, sy + ty * sr * 5); ctx.lineTo(sx + ty * sr * 0.8, sy - tx * sr * 0.8); ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.translate(X(o.x), X(o.y)); ctx.rotate(o.a); stamp(sprites.shard, 0, 0); ctx.restore();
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
        var th = X(o.th), bm = beamSprite(th), len = o.horiz ? W : H, er = th * 0.95;
        if (o.horiz) ctx.translate(0, pos); else { ctx.translate(pos, 0); ctx.rotate(Math.PI / 2); }
        ctx.drawImage(bm.c, 0, 0, 1, bm.c.height, 0, -bm.h / 2, len, bm.h);
        for (var en = 0; en < 2; en++) { // the two emitters
          var ex = en ? len : 0;
          ctx.fillStyle = '#ff9a9a'; ctx.beginPath(); ctx.arc(ex, 0, er, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, 0, er * 0.55, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    } else if (o.k === 'core') {
      var cs = 1 + 0.12 * Math.sin(o.a);
      ctx.save(); ctx.translate(X(o.x), X(o.y)); ctx.scale(cs, cs); ctx.rotate(o.a * 0.5); stamp(sprites.core, 0, 0); ctx.restore();
    }
  }
  function tri(x, y, dx, dy) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx + dy * 0.8, y + dy + dx * 0.8); ctx.lineTo(x + dx - dy * 0.8, y + dy - dx * 0.8); ctx.closePath(); ctx.fill(); }
  function roundRect(x, y, w, h, r, b) { r = Math.max(0, Math.min(r, w / 2, h / 2)); b.beginPath(); b.moveTo(x + r, y); b.arcTo(x + w, y, x + w, y + h, r); b.arcTo(x + w, y + h, x, y + h, r); b.arcTo(x, y + h, x, y, r); b.arcTo(x, y, x + w, y, r); b.closePath(); }
  function drawPlayer(now) {
    var p = run.player, px = X(p.x), py = X(p.y), r = X(p.r) * 1.35; // drawn larger than the hitbox: easier to see, and still forgiving
    // light trail
    for (var i = 0; i < trail.length; i++) {
      var a = (i + 1) / trail.length;
      ctx.globalAlpha = a * 0.25; ctx.fillStyle = '#29f0ff';
      ctx.beginPath(); ctx.arc(X(trail[i].x), X(trail[i].y), r * (0.4 + a * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    stamp(sprites.orb, px, py);
    // shield ring in three arcs; it turns slowly (still with reduced motion)
    var spin = reduce ? 0 : now / 700;
    ctx.strokeStyle = 'rgba(182,255,59,' + (0.6 + (reduce ? 0 : 0.25 * Math.sin(now / 160))) + ')'; ctx.lineWidth = Math.max(1.5, r * 0.13); ctx.lineCap = 'round';
    for (var ar = 0; ar < 3; ar++) { ctx.beginPath(); ctx.arc(px, py, r * 1.45, spin + ar * 2.094, spin + ar * 2.094 + 1.5); ctx.stroke(); }
    ctx.lineCap = 'butt';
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
