/* GLKit: shared helpers for Gridlight Arcade games (no dependencies).
 *
 * Every game page loads this before its own game.js:
 *   <link rel="stylesheet" href="../_kit/gl-kit.css">
 *   <script src="../_kit/gl-kit.js"></script>
 *
 * It implements the host <-> game protocol used by site_src/player.js:
 *   GLKit.ready()            -> posts {type:'gl:ready'}  (call once the game can be played)
 *   uncaught errors          -> posts {type:'gl:error'}  (automatic, after GLKit.init)
 *   GLKit.onRestart(fn)      <- host sends {type:'gl:restart'}
 *
 * Plus small utilities: overlay screens, local best scores, auto-pause, a live
 * region for screen readers, a DPR-aware canvas fitter, swipe detection and
 * synthesised sound effects (Web Audio, no audio files).
 */
(function (root) {
  'use strict';
  var K = {};
  function post(m) { try { if (window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* ignore */ } }
  K.post = post;
  K.$ = function (id) { return document.getElementById(id); };
  K.reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  K.isTouch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window ||
    !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
  if (K.isTouch) document.documentElement.classList.add('has-touch');

  K.init = function (name) {
    K.name = name;
    window.addEventListener('error', function (ev) { post({ type: 'gl:error', message: name + ' error: ' + (ev.message || 'unknown') }); });
    window.addEventListener('unhandledrejection', function (ev) { post({ type: 'gl:error', message: name + ' error: ' + String(ev.reason) }); });
  };
  K.fail = function (msg) { post({ type: 'gl:error', message: msg }); };
  K.ready = function () { post({ type: 'gl:ready' }); };
  K.onRestart = function (fn) {
    window.addEventListener('message', function (ev) { if (ev.data && ev.data.type === 'gl:restart') fn(); });
  };

  // ---- storage (never throws: private mode / blocked storage just means no saving)
  K.load = function (key, def) {
    try { var v = localStorage.getItem(key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  };
  K.save = function (key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ } };
  /** Best score helper. better(a,b) defaults to "higher is better". Returns {get, submit(score)->isNewBest}. */
  K.best = function (key, better) {
    better = better || function (a, b) { return a > b; };
    var cur = K.load(key, null);
    return {
      get: function () { return cur; },
      submit: function (s) { if (cur == null || better(s, cur)) { cur = s; K.save(key, s); return true; } return false; }
    };
  };

  // ---- overlay screens: K.screens(['title','paused','over']).show('title' | null)
  K.screens = function (ids) {
    return {
      current: null,
      show: function (id) {
        this.current = id;
        K.replay.onScreen(id);
        K.clip.onScreen(id);
        ids.forEach(function (x) { var el = K.$(x); if (el) el.hidden = x !== id; });
        if (id) { var el = K.$(id), f = el && el.querySelector('[autofocus], .big'); if (f) try { f.focus(); } catch (e) { /* ignore */ } }
      }
    };
  };

  /** Calls onPause() when the tab is hidden or the frame loses focus. */
  K.autoPause = function (onPause) {
    document.addEventListener('visibilitychange', function () { if (document.hidden) onPause(); });
    window.addEventListener('blur', onPause);
  };

  K.announce = function (txt) { var el = K.$('live'); if (el) { el.textContent = ''; setTimeout(function () { el.textContent = txt; }, 30); } };

  /** Fits a canvas to its CSS box (or the window) at device pixel ratio. Returns {W,H,U,DPR}. */
  K.fitCanvas = function (canvas, ctx) {
    var DPR = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    var W = Math.max(1, r.width || window.innerWidth), H = Math.max(1, r.height || window.innerHeight);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return { W: W, H: H, U: Math.min(W, H) / 100, DPR: DPR };
  };

  /** Swipe detection: cb('left'|'right'|'up'|'down'). Returns a detach function. */
  K.swipe = function (el, cb, minDist) {
    minDist = minDist || 24;
    var s = null;
    function down(e) { s = { x: e.clientX, y: e.clientY, id: e.pointerId }; }
    function up(e) {
      if (!s || e.pointerId !== s.id) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y; s = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < minDist) return;
      cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', function () { s = null; });
    return function () { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); };
  };

  /** Hold-to-press touch buttons: binds [data-hold="name"] elements to a {name:true} map. */
  K.holdButtons = function (map) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-hold]'), function (b) {
      var k = b.getAttribute('data-hold');
      function on(e) { e.preventDefault(); map[k] = true; b.classList.add('is-down'); }
      function off() { map[k] = false; b.classList.remove('is-down'); }
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
      b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
  };

  // ---- sound: tiny synthesised effects. Muted state is remembered per device.
  var actx = null, muted = K.load('gl_sound_muted', false);
  var SFX = {
    blip: [660, 0.06, 'square', 0.05], hit: [180, 0.12, 'sawtooth', 0.07], coin: [988, 0.09, 'triangle', 0.08, 1319],
    pop: [520, 0.07, 'triangle', 0.08, 780], boom: [90, 0.35, 'sawtooth', 0.1, 40], win: [523, 0.25, 'triangle', 0.08, 1047],
    lose: [330, 0.3, 'triangle', 0.08, 165], slice: [1200, 0.08, 'sawtooth', 0.04, 500], shoot: [880, 0.05, 'square', 0.03, 440],
    place: [392, 0.08, 'triangle', 0.08], power: [440, 0.2, 'square', 0.05, 880]
  };
  function ensureCtx() {
    if (actx || muted) return actx;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { actx = new C(); } catch (e) { actx = null; }
    return actx;
  }
  K.sound = {
    isMuted: function () { return muted; },
    setMuted: function (m) { muted = !!m; K.save('gl_sound_muted', muted); },
    play: function (name) {
      K.hype(name);
      if (muted) return;
      var c = ensureCtx(), d = SFX[name];
      if (!c || !d) return;
      try {
        if (c.state === 'suspended') c.resume();
        var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
        o.type = d[2]; o.frequency.setValueAtTime(d[0], t);
        if (d[4]) o.frequency.exponentialRampToValueAtTime(d[4], t + d[1]);
        g.gain.setValueAtTime(d[3], t); g.gain.exponentialRampToValueAtTime(0.0001, t + d[1]);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d[1] + 0.02);
      } catch (e) { /* audio is optional */ }
    }
  };
  /* ---- sticker look shared by every game (2026-12-22) ---- */
  K.INK = '#1b1030';
  /** Little sticker face on any 2D canvas. mood: happy | cool | angry | wow | sleepy; dx, dy (-1..1) = where it looks. */
  K.face = function (c, x, y, r, mood, dx, dy) {
    c.save(); c.translate(x, y); c.scale(r, r); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = K.INK; c.lineWidth = 0.11;
    dx = (dx || 0) * 0.07; dy = (dy || 0) * 0.07;
    if (mood === 'cool') { // sunglasses with a glint, and a smirk
      c.beginPath(); c.moveTo(-0.72, -0.26); c.lineTo(0.72, -0.26); c.lineTo(0.62, 0.12); c.quadraticCurveTo(0.36, 0.28, 0.1, 0.06); c.lineTo(0.03, -0.1); c.lineTo(-0.03, -0.1); c.lineTo(-0.1, 0.06); c.quadraticCurveTo(-0.36, 0.28, -0.62, 0.12); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(-0.5, 0.04); c.lineTo(-0.34, -0.16); c.moveTo(0.26, 0.04); c.lineTo(0.42, -0.16); c.stroke();
      c.strokeStyle = K.INK; c.lineWidth = 0.11; c.beginPath(); c.moveTo(-0.2, 0.44); c.quadraticCurveTo(0.1, 0.6, 0.32, 0.36); c.stroke(); c.restore(); return;
    }
    [-0.34, 0.34].forEach(function (ex) {
      if (mood === 'sleepy') { c.beginPath(); c.arc(ex, -0.1, 0.15, 0.2, 2.94); c.stroke(); return; }
      c.beginPath(); c.ellipse(ex + dx, -0.1 + dy, 0.14, 0.19, 0, 0, 6.2832); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + dx - 0.04, -0.18 + dy, 0.06, 0, 6.2832); c.fill(); c.fillStyle = K.INK;
      if (mood === 'angry') { c.beginPath(); c.moveTo(ex * 1.75, -0.46); c.lineTo(ex * 0.45, -0.28); c.stroke(); }
    });
    c.beginPath();
    if (mood === 'wow') { c.ellipse(0, 0.36, 0.12, 0.16, 0, 0, 6.2832); c.fill(); }
    else if (mood === 'angry') { c.arc(0, 0.58, 0.24, 3.6, 5.82); c.stroke(); }
    else if (mood === 'sleepy') { c.arc(0, 0.3, 0.1, 0, 6.2832); c.stroke(); }
    else { c.moveTo(-0.24, 0.2); c.quadraticCurveTo(0, 0.62, 0.24, 0.2); c.closePath(); c.fill(); c.fillStyle = '#ff6fa8'; c.beginPath(); c.ellipse(0, 0.35, 0.1, 0.05, 0, 0, 6.2832); c.fill(); }
    if (mood !== 'angry') { c.fillStyle = 'rgba(255,90,150,.45)'; c.beginPath(); c.ellipse(-0.62, 0.16, 0.13, 0.08, 0, 0, 6.2832); c.ellipse(0.62, 0.16, 0.13, 0.08, 0, 0, 6.2832); c.fill(); }
    c.restore();
  };
  // A small word sticker for big moments. It never takes clicks and sits just under the score bar.
  var HYPE = { win: ['Big W!', 'Slay!', 'Ate that!', 'Too good!'], power: ['Level up!', 'On fire!', 'Vibes!', 'Let\'s go!'], lose: ['Oof!', 'So close!', 'Run it back!'] }, hypeEl = null, hypeAt = -1e9, hypeN = 0;
  K.hype = function (kind) {
    var list = HYPE[kind], now = performance.now();
    if (!list || !document.body || (kind === 'power' && now - hypeAt < 4000)) return;
    hypeAt = now;
    if (!hypeEl) { hypeEl = document.createElement('div'); hypeEl.className = 'gz-hype'; hypeEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(hypeEl); }
    hypeEl.className = 'gz-hype'; void hypeEl.offsetWidth; hypeEl.textContent = list[hypeN++ % list.length]; hypeEl.className = 'gz-hype on ' + kind;
  };

  /** Wires a [data-mute] button: label toggles between 🔊 and 🔇. */
  K.muteButton = function () {
    Array.prototype.forEach.call(document.querySelectorAll('[data-mute]'), function (b) {
      function sync() { b.textContent = muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(muted)); b.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on'); }
      b.addEventListener('click', function () { K.sound.setMuted(!muted); sync(); });
      sync();
    });
  };

  /* ---- Last-game replay (canvas games only).
   * Driven by K.screens: show(null) records, 'over'/'result' finishes the run and adds a
   * "Watch replay" button to that screen, 'title' discards, any other screen pauses.
   * The video lives ONLY in this page's memory (Blob URLs): nothing is written to
   * localStorage/IndexedDB, and it is gone when the page is closed or reloaded.
   * Long runs keep only the last SEG_KEEP segments of SEG_MS each, so memory stays bounded
   * (about 1 Mbit/s, i.e. at most ~25 MB for a 3-minute tail). */
  var R = { SEG_MS: 60000, SEG_KEEP: 3, BITRATE: 1000000, FPS: 30, MAX_SIDE: 1280, END_SCREENS: ['over', 'result', 'gl-party', 'gl-party-res'] };
  var rs = { run: null, last: [], ui: null, player: null };
  function pickMime() {
    var M = window.MediaRecorder;
    if (!M || !M.isTypeSupported) return null;
    // MP4 first (2026-12-01): Instagram / YouTube / Snapchat take MP4 uploads; WebM only where MP4 can't be recorded
    var list = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) if (M.isTypeSupported(list[i])) return list[i];
    return null;
  }
  function findCanvas() { return document.querySelector('.stage canvas') || document.querySelector('canvas'); }
  R.supported = function () {
    var c = findCanvas();
    return !!(c && c.captureStream && window.MediaRecorder && pickMime());
  };
  function newSegment(run) {
    var chunks = [], rec;
    try { rec = new MediaRecorder(run.stream, { mimeType: run.mime, videoBitsPerSecond: R.BITRATE }); } catch (e) { return null; }
    var seg = { rec: rec, chunks: chunks, blob: null, done: null };
    seg.done = new Promise(function (res) {
      rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      rec.onstop = function () { seg.blob = chunks.length ? new Blob(chunks, { type: run.mime.split(';')[0] }) : null; chunks.length = 0; res(); };
    });
    rec.start(1000);
    seg.activeMs = 0; seg.since = Date.now();
    return seg;
  }
  /** The recorder films a copy of the game canvas that keeps one size for the whole run. Filming the game canvas itself
   * broke the MP4 when the phone was rotated or the window resized, and very large canvases were too slow to encode. */
  function filmCanvas(src) {
    var k = Math.min(1, R.MAX_SIDE / Math.max(src.width, src.height)), f = document.createElement('canvas');
    f.width = Math.max(2, Math.round(src.width * k / 2) * 2); f.height = Math.max(2, Math.round(src.height * k / 2) * 2);
    return f;
  }
  function film(run) {
    var s = run.src, f = run.film, g = run.filmCtx;
    if (!s.width || !s.height) return;
    var k = Math.min(f.width / s.width, f.height / s.height), w = s.width * k, h = s.height * k;
    if (f.width - w < 3) w = f.width;                         // rounding to even sizes must not leave a hairline
    if (f.height - h < 3) h = f.height;
    g.fillStyle = '#05060e'; g.fillRect(0, 0, f.width, f.height);
    g.drawImage(s, (f.width - w) / 2, (f.height - h) / 2, w, h); // after a rotation the picture is fitted with borders
  }
  function beginRun() {
    var c = findCanvas(), mime = pickMime(), f = filmCanvas(c), g = f.getContext('2d', { alpha: false }), stream;
    if (!g) return;
    try { stream = f.captureStream(R.FPS); } catch (e) { return; }
    var run = { stream: stream, mime: mime, segs: [], paused: false, timer: null, src: c, film: f, filmCtx: g, raf: 0 };
    film(run);
    var seg = newSegment(run);
    if (!seg) { stopTracks(run); return; }
    var lastFilm = 0, gap = 1000 / R.FPS - 4;                 // -4 ms: a 60 Hz screen then films every second frame
    run.raf = requestAnimationFrame(function loop(t) {
      run.raf = requestAnimationFrame(loop);
      if (run.paused || t - lastFilm < gap) return;
      lastFilm = t; film(run);
    });
    run.segs.push(seg);
    run.timer = setInterval(function () { rotate(run); }, 1000);
    rs.run = run;
  }
  function cur(run) { return run.segs[run.segs.length - 1]; }
  function rotate(run) {
    if (run.paused) return;
    var s = cur(run), now = Date.now();
    s.activeMs += now - s.since; s.since = now;
    if (s.activeMs < R.SEG_MS) return;
    try { s.rec.stop(); } catch (e) { /* ignore */ }
    var n = newSegment(run);
    if (n) run.segs.push(n);
    while (run.segs.length > R.SEG_KEEP) run.segs.shift(); // drop the oldest; its blob is never kept
  }
  function stopTracks(run) { try { run.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ } }
  function endRun(keep, screenId) {
    var run = rs.run; rs.run = null;
    if (!run) return;
    clearInterval(run.timer); cancelAnimationFrame(run.raf);
    var s = cur(run);
    if (run.paused && s.rec.state === 'paused') try { s.rec.resume(); } catch (e) { /* ignore */ }
    try { if (s.rec.state !== 'inactive') s.rec.stop(); } catch (e) { /* ignore */ }
    var segs = run.segs.slice();
    Promise.all(segs.map(function (x) { return x.done; })).then(function () {
      stopTracks(run);
      if (!keep) return;
      var blobs = segs.map(function (x) { return x.blob; }).filter(Boolean);
      if (!blobs.length) return;
      release();
      rs.blobs = blobs;
      rs.last = blobs.map(function (b) { return URL.createObjectURL(b); });
      rs.bytes = blobs.reduce(function (a, b) { return a + b.size; }, 0);
      showButton(screenId);
    });
  }
  function release() {
    rs.last.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
    rs.last = []; rs.bytes = 0; rs.blobs = [];
  }
  function showButton(screenId) {
    var ov = K.$(screenId), panel = ov && ov.querySelector('.panel');
    if (!panel || ov.hidden) return;
    var b = panel.querySelector('[data-replay]');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'ghost replay-btn'; b.setAttribute('data-replay', '');
      b.textContent = '▶ Watch replay';
      b.addEventListener('click', openPlayer);
      var big = panel.querySelector('.big');
      if (big && big.nextSibling) panel.insertBefore(b, big.nextSibling); else panel.appendChild(b);
    }
    b.hidden = false;
    // the recording is the share source: the last part (a long run is kept as up to 3 one-minute parts)
    K.share.setSource(function () { var bl = rs.blobs[rs.blobs.length - 1]; return Promise.resolve(bl ? { blob: bl, ext: /mp4/.test(bl.type) ? 'mp4' : 'webm' } : null); });
    K.share.attach(panel, b);
  }
  function hideButtons() { Array.prototype.forEach.call(document.querySelectorAll('[data-replay]'), function (b) { b.hidden = true; }); K.share.hide(); }
  function openPlayer() {
    if (!rs.last.length) return;
    var p = rs.player;
    if (!p) {
      p = document.createElement('div');
      p.className = 'overlay replay-ov'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Last game replay');
      p.innerHTML = '<div class="panel replay-panel"><h2>Last game replay</h2><video playsinline controls muted></video>' +
        '<p class="hint" data-part></p><p class="hint">Saved only on this page. It is removed when you close or reload the site.</p>' +
        '<button type="button" class="big" data-close>Close</button></div>';
      document.body.appendChild(p);
      var v = p.querySelector('video');
      v.addEventListener('ended', function () { if (p.idx < rs.last.length - 1) play(p.idx + 1); });
      v.addEventListener('loadedmetadata', function () {
        // MediaRecorder WebM has no duration header; seeking far ahead makes the browser compute it.
        if (v.duration === Infinity) { v.currentTime = 1e9; v.addEventListener('timeupdate', function f() { v.removeEventListener('timeupdate', f); v.currentTime = 0; }); }
      });
      p.querySelector('[data-close]').addEventListener('click', closePlayer);
      p.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePlayer(); });
      rs.player = p;
    }
    function play(i) {
      p.idx = i;
      var v = p.querySelector('video'); v.src = rs.last[i];
      p.querySelector('[data-part]').textContent = rs.last.length > 1 ? 'Part ' + (i + 1) + ' of ' + rs.last.length + ' (last ' + Math.round(R.SEG_MS * R.SEG_KEEP / 60000) + ' minutes of the run)' : '';
      var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* user can press play */ });
    }
    p.hidden = false; play(0);
    try { p.querySelector('[data-close]').focus(); } catch (e) { /* ignore */ }
  }
  function closePlayer() {
    var p = rs.player; if (!p) return;
    var v = p.querySelector('video'); try { v.pause(); } catch (e) { /* ignore */ }
    v.removeAttribute('src'); try { v.load(); } catch (e) { /* ignore */ }
    p.hidden = true;
    var b = document.querySelector('[data-replay]:not([hidden])'); if (b) try { b.focus(); } catch (e) { /* ignore */ }
  }
  R.onScreen = function (id) {
    if (!R.supported()) return;
    var run = rs.run;
    if (id === null) {
      hideButtons(); closePlayer();
      if (!run) beginRun();
      else if (run.paused) { run.paused = false; var s = cur(run); s.since = Date.now(); try { if (s.rec.state === 'paused') s.rec.resume(); } catch (e) { /* ignore */ } }
    } else if (R.END_SCREENS.indexOf(id) >= 0) {
      if (run) endRun(true, id); else if (rs.last.length) showButton(id);
    } else if (id === 'title') {
      endRun(false);
    } else if (run && !run.paused) {
      run.paused = true; var c = cur(run), now = Date.now(); c.activeMs += now - c.since; c.since = now;
      try { if (c.rec.state === 'recording') c.rec.pause(); } catch (e) { /* ignore */ }
    }
  };
  /** For tests / debugging. */
  R.state = function () {
    return { supported: R.supported(), recording: !!rs.run, paused: !!(rs.run && rs.run.paused), segments: rs.run ? rs.run.segs.length : 0,
      replayParts: rs.last.length, replayBytes: rs.bytes || 0 };
  };
  R.open = openPlayer; R.close = closePlayer;
  window.addEventListener('pagehide', function () { if (rs.run) endRun(false); release(); });
  K.replay = R;

  /* ---- Profile name, "Post on social media" and download (2026-12-01).
   * One optional profile name for every game on this site (localStorage on this device only; never sent to a server).
   * On every end screen: [Post on social media] [⬇]. Post opens the phone's share sheet with the gameplay video
   * attached (Instagram, YouTube, Snapchat, WhatsApp...) and copies a caption to paste there. ⬇ saves the video.
   * A website cannot post by itself or log in to those apps; the share sheet is the way they support. */
  var PROFILE_KEY = 'gl_profile_v1';
  K.profile = {
    get: function () { var p = K.load(PROFILE_KEY, null); return p && typeof p.name === 'string' ? p.name : ''; },
    set: function (n) { n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 24); K.save(PROFILE_KEY, { name: n }); return n; }
  };
  var SH = { source: null, video: null, making: false, ui: null, armed: false };
  function gameTitle() { return (K.name || document.title || 'this game').replace(/\s*\|.*$/, ''); }
  function pageUrl() {
    var u = '';
    try { u = window.parent.location.href; } catch (e) { u = document.referrer || location.href; }
    return u.split('#')[0].split('?')[0];
  }
  function caption() {
    var name = K.profile.get(), url = pageUrl();
    return 'My ' + gameTitle() + ' game' + (name ? ' by ' + name : '') + ' on Gridlight Arcade. Can you beat it?' +
      (/^https?:\/\//.test(url) ? '\nPlay free: ' + url : '') + '\n#GridlightArcade #BrowserGames';
  }
  function fileName(ext) {
    var d = new Date(), z = function (x) { return ('0' + x).slice(-2); };
    return (gameTitle().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game') + '-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.' + ext;
  }
  function say(t) { if (SH.ui) SH.ui.querySelector('[data-share-status]').textContent = t || ''; }
  function saveFile(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  function copyCaption() {
    try { return navigator.clipboard.writeText(caption()).then(function () { return true; }, function () { return false; }); } catch (e) { return Promise.resolve(false); }
  }
  /** Resolves {blob, ext} for the last game, making it first if needed (cached until the next game). */
  function getVideo(progress) {
    if (SH.video) return Promise.resolve(SH.video);
    if (!SH.source || SH.making) return Promise.resolve(null);
    SH.making = true; setBusy(true);
    return SH.source(progress).then(function (v) { SH.making = false; setBusy(false); SH.video = v || null; return SH.video; },
      function () { SH.making = false; setBusy(false); return null; });
  }
  function setBusy(on) { if (SH.ui) Array.prototype.forEach.call(SH.ui.querySelectorAll('button'), function (b) { b.disabled = on; }); }
  function postNow(v) {
    var file = null;
    try { file = new File([v.blob], fileName(v.ext), { type: v.blob.type }); } catch (e) { file = null; }
    copyCaption();                                            // Instagram ignores shared text, so the caption goes to the clipboard
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: gameTitle(), text: caption() }).then(function () {
        say('Choose Instagram, YouTube, Snapchat or any app. The caption is copied: paste it there.');
      }, function (e) {
        if (e && e.name === 'AbortError') say('Not posted.');
        else { saveFile(v.blob, fileName(v.ext)); say('Video saved and caption copied. Open Instagram, YouTube or Snapchat and pick it from your gallery.'); }
      });
    } else {
      saveFile(v.blob, fileName(v.ext));
      say('Video saved and caption copied. Open Instagram, YouTube or Snapchat and upload it from your files.');
    }
  }
  function onPost() {
    if (SH.video) return postNow(SH.video);
    // making the video takes a moment; phones only open the share sheet right after a tap, so we ask for one more tap
    getVideo(function (pc) { say('Making your video… ' + pc + '%'); }).then(function (v) {
      if (!v) { say("Sorry, this browser can't record video."); return; }
      SH.ui.querySelector('[data-share-post]').textContent = 'Video ready · tap to post';
      say('Your video is ready. Tap again to post it.');
    });
  }
  function onDownload() {
    getVideo(function (pc) { say('Making your video… ' + pc + '%'); }).then(function (v) {
      if (!v) { say("Sorry, this browser can't record video."); return; }
      saveFile(v.blob, fileName(v.ext));
      say('Video saved (' + v.ext.toUpperCase() + ').');
    });
  }
  function profileRow() {
    var n = K.profile.get();
    return n ? 'Posting as ' + n + ' · change' : 'Add your profile name (optional)';
  }
  function ensureUi() {
    if (SH.ui) return SH.ui;
    var d = document.createElement('div');
    d.className = 'share-box'; d.setAttribute('data-share', '');
    d.innerHTML = '<div class="share-row"><button type="button" class="ghost share-post" data-share-post>📤 Post on social media</button>' +
      '<button type="button" class="ghost share-dl" data-share-dl aria-label="Download gameplay video" title="Download gameplay video">⬇</button></div>' +
      '<button type="button" class="share-profile" data-share-profile></button>' +
      '<form class="share-name" data-share-name hidden><label>Profile name (optional)<input name="n" maxlength="24" autocomplete="nickname" placeholder="Your name"></label><button type="submit" class="ghost">Save</button></form>' +
      '<p class="hint share-status" data-share-status role="status" aria-live="polite"></p>';
    d.querySelector('[data-share-post]').addEventListener('click', onPost);
    d.querySelector('[data-share-dl]').addEventListener('click', onDownload);
    d.querySelector('[data-share-profile]').addEventListener('click', function () {
      var f = d.querySelector('[data-share-name]'); f.hidden = !f.hidden; f.n.value = K.profile.get(); if (!f.hidden) try { f.n.focus(); } catch (e) { /* ignore */ }
    });
    d.querySelector('[data-share-name]').addEventListener('submit', function (e) {
      e.preventDefault(); K.profile.set(this.n.value); this.hidden = true;
      d.querySelector('[data-share-profile]').textContent = profileRow(); say(K.profile.get() ? 'Saved on this device.' : 'Profile name removed.');
    });
    SH.ui = d; return d;
  }
  K.share = {
    caption: caption,
    /** fn(progress) -> Promise<{blob, ext}|null>: where the last game's video comes from. A new source forgets the old video. */
    setSource: function (fn) { SH.source = fn; SH.video = null; SH.making = false; },
    /** Show the share buttons inside an end-screen panel (after `after`, or at the end). */
    attach: function (panel, after) {
      if (!panel || !SH.source) return;
      var d = ensureUi();
      if (after && after.parentNode === panel) panel.insertBefore(d, after.nextSibling); else if (d.parentNode !== panel) panel.appendChild(d);
      d.hidden = false; setBusy(false);
      d.querySelector('[data-share-post]').textContent = SH.video ? 'Video ready · tap to post' : '📤 Post on social media';
      d.querySelector('[data-share-profile]').textContent = profileRow();
      d.querySelector('[data-share-name]').hidden = true; say('');
    },
    hide: function () { if (SH.ui) SH.ui.hidden = true; },
    state: function () { return { source: !!SH.source, video: SH.video ? { type: SH.video.blob.type, bytes: SH.video.blob.size } : null, shown: !!(SH.ui && !SH.ui.hidden && SH.ui.parentNode) }; }
  };

  /* ---- Move-by-move video for games without a canvas (Chess, Tic Tac Glow, Memory, Number Melt, Mood Tiles).
   * The game calls K.clip.start(draw) when a game starts and K.clip.snap(state) after every move; `draw(ctx, state, x, y, size)`
   * paints one position into a square. At the end the kit plays the positions into a video (about 0.7 s per move). */
  var CL = { draw: null, frames: [], opts: {} };
  function makeClip(progress) {
    var frames = CL.frames.slice(), draw = CL.draw, mime = pickMime();
    if (!frames.length || !draw || !mime || !window.MediaRecorder) return Promise.resolve(null);
    var W = 720, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
    c.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;pointer-events:none';
    document.body.appendChild(c);
    var g = c.getContext('2d'), stream, rec, chunks = [];
    try { stream = c.captureStream(30); rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 }); }
    catch (e) { c.remove(); return Promise.resolve(null); }
    var title = gameTitle(), name = K.profile.get(), step = CL.opts.stepMs || 700, holdMs = 2200, total = frames.length * step + holdMs;
    function paint(i) {
      var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1d1b4f'); bg.addColorStop(1, '#070915');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = '900 44px system-ui, sans-serif'; g.fillText(title, W / 2, 70);
      g.font = '700 24px system-ui, sans-serif'; g.fillStyle = '#a3a9d6';
      g.fillText(name ? 'played by ' + name : 'gridlightarcade.games', W / 2, 106);
      g.save(); draw(g, frames[i], 40, 140, W - 80); g.restore();
      g.textAlign = 'center'; g.font = '700 22px system-ui, sans-serif'; g.fillStyle = i === frames.length - 1 ? '#b6ff3b' : '#a3a9d6';
      g.fillText(i === frames.length - 1 ? (CL.opts.endText ? CL.opts.endText(frames[i]) : 'Final position') : 'Move ' + i + ' / ' + (frames.length - 1), W / 2, H - 60);
      g.fillStyle = '#6f76b5'; g.font = '600 18px system-ui, sans-serif'; g.fillText('gridlightarcade.games', W / 2, H - 24);
    }
    return new Promise(function (res) {
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
        c.remove();
        var type = mime.split(';')[0];
        res(chunks.length ? { blob: new Blob(chunks, { type: type }), ext: /mp4/.test(type) ? 'mp4' : 'webm' } : null);
      };
      rec.start(500);
      var t0 = performance.now(), shown = -1;
      (function tick() {
        var t = performance.now() - t0, i = Math.min(frames.length - 1, Math.floor(t / step));
        if (i !== shown) { paint(i); shown = i; } else paint(i);  // repaint so the stream always has fresh frames
        if (progress) progress(Math.min(100, Math.round(100 * t / total)));
        if (t < total) setTimeout(tick, 60); else rec.stop();
      })();
    });
  }
  K.clip = {
    /** A new game: draw(ctx, state, x, y, size) paints one position. opts: {stepMs, endText(state)}. */
    start: function (draw, opts) { CL.draw = draw; CL.opts = opts || {}; CL.frames = []; K.share.hide(); },
    /** Remember the position after a move (a copy is stored; keep it small). */
    snap: function (state) { if (CL.draw) CL.frames.push(JSON.parse(JSON.stringify(state))); },
    /** The game is over: offer Post / Download in that end-screen panel (or any element). */
    end: function (panel) {
      if (!CL.draw || !CL.frames.length) return;
      K.share.setSource(makeClip);
      K.share.attach(panel && panel.querySelector ? (panel.querySelector('.panel') || panel) : panel);
    },
    onScreen: function (id) {
      if (!CL.draw) return;
      if (id && R.END_SCREENS.indexOf(id) >= 0) K.clip.end(K.$(id));
      else if (id === null) K.share.hide();
    },
    frames: function () { return CL.frames.length; }
  };

  /* ---- Party: several players on ONE device (pass-and-play or shared turns).
   * K.party.picker(el, key, max, onChange)  -> renders "Solo · 2 · 3 · 4" buttons, remembers the choice per game
   * K.party.handoff(opts)                   -> "Pass to Player N" screen between turns
   * K.party.results(opts)                   -> final ranking screen
   * Both screens count as "end of a run" for the replay recorder, so the last player's run can be watched. */
  var party = {
    COLORS: ['#29f0ff', '#ff8a3d', '#b6ff3b', '#ff5d8f'],
    name: function (i) { return 'Player ' + (i + 1); },
    picker: function (el, key, max, onChange) {
      var n = Math.max(1, Math.min(max, K.load(key, 1) | 0 || 1));
      el.innerHTML = '<p class="label">Players</p><div class="seg" role="group" aria-label="Players"></div>';
      var seg = el.querySelector('.seg');
      for (var i = 1; i <= max; i++) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-party', String(i));
        b.textContent = i === 1 ? 'Solo' : i + ' players'; seg.appendChild(b);
      }
      function sync() { Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-party') === n)); }); }
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('[data-party]'); if (!b) return;
        n = +b.getAttribute('data-party'); K.save(key, n); sync(); if (onChange) onChange(n);
      });
      sync();
      return { get: function () { return n; } };
    }
  };
  function partyOverlay(id) {
    var ov = K.$(id);
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'overlay party-ov'; ov.id = id; ov.hidden = true;
      ov.setAttribute('role', 'dialog'); ov.innerHTML = '<div class="panel"></div>';
      document.body.appendChild(ov);
    }
    return ov;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** opts: {title, lines: [text], player: index of who plays next, button, onGo} */
  party.handoff = function (opts) {
    var ov = partyOverlay('gl-party'), p = ov.querySelector('.panel'), c = party.COLORS[opts.player % 4];
    p.innerHTML = '<h2>' + esc(opts.title) + '</h2>' + (opts.lines || []).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
      '<p class="party-next" style="--pc:' + c + '">Next: <b>' + esc(party.name(opts.player)) + '</b></p>' +
      '<button type="button" class="big" data-go>' + esc(opts.button || party.name(opts.player) + ', start') + '</button>';
    ov.hidden = false; K.replay.onScreen('gl-party');
    var go = p.querySelector('[data-go]');
    go.addEventListener('click', function () { ov.hidden = true; opts.onGo(); });
    try { go.focus(); } catch (e) { /* ignore */ }
    K.announce(opts.title + '. Next: ' + party.name(opts.player));
  };
  /** opts: {title, rows: [{player, value, note}] in ranking order, again, onAgain, back, onBack} */
  party.results = function (opts) {
    var ov = partyOverlay('gl-party-res'), p = ov.querySelector('.panel');
    p.innerHTML = '<h2>' + esc(opts.title) + '</h2><ol class="party-rank">' + opts.rows.map(function (r, i) {
      return '<li style="--pc:' + party.COLORS[r.player % 4] + '"><span class="pos">' + (r.place || i + 1) + '</span><b>' + esc(party.name(r.player)) + '</b>' +
        '<span class="val">' + esc(r.value) + '</span>' + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</li>';
    }).join('') + '</ol><button type="button" class="big" data-again>' + esc(opts.again || 'Play again') + '</button>' +
      (opts.onBack ? '<button type="button" class="ghost" data-back>' + esc(opts.back || 'Back') + '</button>' : '');
    ov.hidden = false; K.replay.onScreen('gl-party-res');
    p.querySelector('[data-again]').addEventListener('click', function () { ov.hidden = true; opts.onAgain(); });
    if (opts.onBack) p.querySelector('[data-back]').addEventListener('click', function () { ov.hidden = true; opts.onBack(); });
    try { p.querySelector('[data-again]').focus(); } catch (e) { /* ignore */ }
    K.announce(opts.title);
  };
  party.hide = function () { ['gl-party', 'gl-party-res'].forEach(function (id) { var o = K.$(id); if (o) o.hidden = true; }); };
  K.party = party;

  K.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  K.rand = function (a, b) { return a + Math.random() * (b - a); };

  root.GLKit = K;
})(typeof self !== 'undefined' ? self : this);
