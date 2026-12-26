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
  // Progress (best scores, stars, levels, unfinished games) of a guest lives in sessionStorage: it survives a page
  // refresh and is gone when the tab is closed, so every new visit starts from zero. Only a logged-in player's
  // progress is kept (localStorage + profile, see site_src/account.js). Sound, speed and similar settings always stay.
  var PROGRESS = /_best(_|$)|^gl_(parking_stars|gummy_progress|fusion_save|chroma_shift_v1|pathforge_v1)$/;
  function member() { try { var o = JSON.parse(localStorage.getItem('gl_account')); return !!(o && o.uid); } catch (e) { return false; } }
  function storeFor(key) { return PROGRESS.test(key) && !member() ? sessionStorage : localStorage; }
  K.load = function (key, def) {
    try { var v = storeFor(key).getItem(key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  };
  K.save = function (key, val) { try { storeFor(key).setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ } };
  /** Best score helper. better(a,b) defaults to "higher is better". Returns {get, submit(score)->isNewBest}. */
  K.best = function (key, better) {
    better = better || function (a, b) { return a > b; };
    var cur = K.load(key, null);
    return {
      get: function () { return cur; },
      submit: function (s) { if (cur == null || better(s, cur)) { if (s) newBest = true; cur = s; K.save(key, s); return true; } return false; }
    };
  };

  // ---- overlay screens: K.screens(['title','paused','over']).show('title' | null)
  var ENDS = ['over', 'result', 'clear', 'won'];
  K.screens = function (ids) {
    var sc = {
      current: null, wait: null,
      show: function (id) {
        sc.current = id;
        if (sc.wait) { var w = sc.wait; sc.wait = null; cancelWait(); if (w !== id) K.replay.onScreen(w); } // left before the end screen came: finish the recording
        if (id === null || id === 'title') calm();
        if (ENDS.indexOf(id) < 0) return reveal(id);
        ids.forEach(function (x) { var el = K.$(x); if (el) el.hidden = true; });
        sc.wait = id; K.endScreen(function () { sc.wait = null; reveal(id); });
      }
    };
    function reveal(id) {
      K.replay.onScreen(id);
      K.clip.onScreen(id);
      ids.forEach(function (x) { var el = K.$(x); if (el) { el.hidden = x !== id; if (x === id) el.classList.add('gl-pop'); } });
      if (id) { var el = K.$(id), f = el && el.querySelector('[autofocus], .big'); if (f) try { f.focus(); } catch (e) { /* ignore */ } }
    }
    return sc;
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

  // ---- sound: layered effects made in the browser (Web Audio, no audio files). Muted state is remembered per device.
  var actx = null, bus = null, noiseBuf = null, muted = K.load('gl_sound_muted', false);
  function ensureCtx() {
    if (actx || muted) return actx;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try {
      actx = new C();
      var comp = actx.createDynamicsCompressor(), g = actx.createGain(); // many sounds at once must never crackle
      g.gain.value = 0.9; g.connect(comp); comp.connect(actx.destination); bus = g;
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { actx = null; }
    return actx;
  }
  function env(at, len, vol) {
    var g = actx.createGain(), t = actx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(bus); return g;
  }
  function tone(f, to, at, len, type, vol) {
    var o = actx.createOscillator(), t = actx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); if (to && to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    o.connect(env(at, len, vol)); o.start(t); o.stop(t + len + 0.03);
  }
  function hiss(at, len, vol, filter, f, to) {
    var s = actx.createBufferSource(), q = actx.createBiquadFilter(), t = actx.currentTime + at;
    s.buffer = noiseBuf; s.loop = true; q.type = filter; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(q); q.connect(env(at, len, vol)); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.03);
  }
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // a combo climbs these notes
  function up(step) { return Math.pow(2, SCALE[Math.min(step, SCALE.length - 1)] / 12); }
  var SFX = {
    tap: function () { tone(620, 420, 0, 0.05, 'triangle', 0.09); hiss(0, 0.02, 0.04, 'highpass', 4000); },
    blip: function () { tone(560, 700, 0, 0.07, 'triangle', 0.09); },
    place: function () { tone(230, 105, 0, 0.11, 'sine', 0.24); hiss(0, 0.035, 0.09, 'bandpass', 1800); },
    pop: function (n) { var k = up(n); tone(400 * k, 820 * k, 0, 0.09, 'sine', 0.2); tone(800 * k, 1200 * k, 0.03, 0.07, 'triangle', 0.06); hiss(0, 0.03, 0.06, 'highpass', 3000); },
    coin: function (n) { var k = up(n); tone(784 * k, 0, 0, 0.08, 'triangle', 0.13); tone(1175 * k, 0, 0.07, 0.22, 'triangle', 0.13); tone(2350 * k, 0, 0.07, 0.16, 'sine', 0.04); },
    slice: function (n) { hiss(0, 0.13, 0.2, 'bandpass', 5200, 1100); tone(520 * up(n), 900 * up(n), 0.02, 0.09, 'triangle', 0.09); },
    shoot: function () { tone(980, 260, 0, 0.09, 'square', 0.028); hiss(0, 0.03, 0.03, 'highpass', 5000); },
    whoosh: function () { hiss(0, 0.28, 0.14, 'bandpass', 500, 2600); },
    hit: function () { hiss(0, 0.13, 0.22, 'lowpass', 1500, 200); tone(170, 60, 0, 0.18, 'sawtooth', 0.1); },
    boom: function () { hiss(0, 0.6, 0.36, 'lowpass', 1300, 70); tone(130, 34, 0, 0.5, 'sine', 0.34); },
    bang: function () { hiss(0, 0.45, 0.13, 'lowpass', 2600, 260); tone(190, 60, 0, 0.18, 'sine', 0.13); for (var i = 0; i < 5; i++) hiss(0.12 + Math.random() * 0.4, 0.025, 0.05, 'highpass', 5000); },
    fly: function () { tone(420, 1500, 0, 0.42, 'sine', 0.025); },
    power: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0, i * 0.055, 0.16, 'triangle', 0.12); }); hiss(0.1, 0.25, 0.03, 'highpass', 6000); },
    done: function () { [659, 784, 1047].forEach(function (f, i) { tone(f, 0, i * 0.12, 0.35, 'triangle', 0.12); }); },
    star: function (n) { var k = up(n * 2); tone(880 * k, 0, 0, 0.3, 'triangle', 0.13); tone(1760 * k, 0, 0.02, 0.25, 'sine', 0.05); },
    win: function () {
      [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.33], [784, 0.5], [1047, 0.61]].forEach(function (x) { tone(x[0], 0, x[1], 0.22, 'triangle', 0.15); tone(x[0] / 2, 0, x[1], 0.2, 'square', 0.03); });
      [523, 659, 784, 1047, 1319].forEach(function (f) { tone(f, 0, 0.74, 0.95, 'triangle', 0.075); });
      tone(131, 0, 0.74, 0.9, 'sine', 0.2); hiss(0.74, 0.7, 0.05, 'highpass', 5500);
    },
    lose: function () { [392, 349, 294].forEach(function (f, i) { tone(f, f * 0.96, i * 0.17, 0.26, 'triangle', 0.13); }); tone(220, 165, 0.51, 0.5, 'triangle', 0.12); }
  };
  var BUZZ = { pop: 8, coin: 10, place: 8, slice: 8, hit: 35, boom: 70, power: 20, win: [30, 40, 30, 40, 90] };
  var runs = {}, lastPlay = {};
  K.sound = {
    isMuted: function () { return muted; },
    setMuted: function (m) { muted = !!m; K.save('gl_sound_muted', muted); },
    /** Plays an effect. Repeating pop / coin / slice quickly raises the note, so a combo sounds like one. */
    play: function (name, step) {
      var now = performance.now();
      if (name === 'win') K.celebrate({ quiet: true }); else K.hype(name);
      if (muted) return;
      var c = ensureCtx(), f = SFX[name];
      if (!c || !f || now - (lastPlay[name] || -1e9) < 28) return;
      var r = runs[name] = now - (lastPlay[name] || -1e9) < 1400 ? (runs[name] || 0) + 1 : 0;
      lastPlay[name] = now;
      try {
        if (c.state === 'suspended') c.resume();
        f(step == null ? Math.min(r, 10) : step);
        if (K.isTouch && BUZZ[name] && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(BUZZ[name]);
      } catch (e) { /* audio is optional */ }
    }
  };

  /* ---- Party effects shared by every game (2026-12-26): confetti, fireworks, flying words, a big win banner.
   * They are drawn on their own canvas above the game, never take clicks, and stop completely when nothing moves.
   * With "reduce motion" there are no flying pieces, only the banner. x and y are positions in the game window. */
  var FXC = ['#ffd93b', '#ff5fa8', '#3ec9ff', '#c6ff3d', '#a66bff', '#ff8a3d'], MAXP = 340;
  var fxCanvas = null, fxCtx = null, fxDpr = 1, bitsP = [], fxOn = false, fxLast = 0, styled = false;
  function addStyle() {
    if (styled) return; styled = true;
    var s = document.createElement('style');
    s.textContent = '.gl-fx{position:fixed;inset:0;width:100%;height:100%;z-index:58;pointer-events:none;touch-action:auto}' +
      '.gz-hype{position:fixed;z-index:60;left:50%;top:64px;pointer-events:none;opacity:0;transform:translateX(-50%) rotate(-4deg);padding:5px 16px;border-radius:14px;border:3px solid #1b1030;background:#c6ff3d;color:#1b1030;font:900 1.35rem/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 5px 0 #1b1030;white-space:nowrap}' +
      '.gz-hype.lose{background:#ff8fc4}.gz-hype.cheer{background:#ffd93b;font-size:1.7rem;top:18%}.gz-hype.on{animation:gz-hype 1.1s cubic-bezier(.2,1.5,.4,1)}.gz-hype.cheer.on{animation-duration:1.4s}' +
      '@keyframes gz-hype{0%{opacity:0;transform:translateX(-50%) rotate(-14deg) scale(.4)}22%,72%{opacity:1;transform:translateX(-50%) rotate(-4deg) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-14px) rotate(2deg)}}' +
      '.gl-win{position:fixed;inset:0;z-index:57;display:grid;place-items:center;pointer-events:none;overflow:hidden;background:radial-gradient(circle at 50% 42%,rgba(255,217,59,.28),rgba(27,16,48,.42) 62%);opacity:0}.gl-win[hidden]{display:none!important}' +
      '.gl-win i{position:absolute;left:50%;top:42%;width:170vmax;height:170vmax;margin:-85vmax 0 0 -85vmax;background:repeating-conic-gradient(rgba(255,236,150,.17) 0 9deg,transparent 9deg 24deg);-webkit-mask:radial-gradient(circle,#000 10%,transparent 48%);mask:radial-gradient(circle,#000 10%,transparent 48%)}' +
      '.gl-win.txt{z-index:59;background:none}.gl-win b{position:relative;margin-top:-16vh;max-width:94vw;text-align:center;padding:.18em .55em .24em;border-radius:.42em;border:4px solid #1b1030;background:linear-gradient(#ffe978,#ffb52e);color:#1b1030;font:900 clamp(2rem,11vmin,4.4rem)/1.08 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 .13em 0 #1b1030,0 .3em .9em rgba(0,0,0,.45);transform:rotate(-4deg)}' +
      '.gl-win.on{animation:gl-win-bg var(--t) ease-out}.gl-win.on i{animation:gl-win-rays 9s linear infinite}.gl-win.on b{animation:gl-win-b var(--t) cubic-bezier(.2,1.4,.4,1)}' +
      '@keyframes gl-win-bg{0%{opacity:0}10%,82%{opacity:1}100%{opacity:0}}@keyframes gl-win-rays{to{transform:rotate(360deg)}}' +
      '@keyframes gl-win-b{0%{transform:rotate(-24deg) scale(.1)}16%{transform:rotate(3deg) scale(1.22)}26%{transform:rotate(-6deg) scale(.95)}34%,60%{transform:rotate(-4deg) scale(1)}47%{transform:rotate(-1deg) scale(1.06)}84%{transform:rotate(-4deg) scale(1)}100%{transform:rotate(-4deg) scale(.7)}}' +
      '.gl-pop .panel{animation:gl-panel .42s cubic-bezier(.2,1.5,.4,1)}.gl-pop .final,.gl-pop #stars,.gl-pop #resStars,.gl-pop #overStars{animation:gl-panel .5s .22s cubic-bezier(.2,1.8,.4,1) backwards}@keyframes gl-panel{0%{opacity:0;transform:translateY(24px) scale(.72)}100%{opacity:1;transform:none}}' +
      '.big:active,.ghost:active,.icon-btn:active,.seg button:active{transform:scale(.94)}' +
      '@media (prefers-reduced-motion:reduce){.gz-hype.on{animation:gz-still 1.1s linear}.gl-win.on{animation:gz-still var(--t) linear}.gl-win.on i,.gl-win.on b,.gl-pop .panel,.gl-pop .final,.gl-pop #stars,.gl-pop #resStars,.gl-pop #overStars{animation:none}@keyframes gz-still{0%,80%{opacity:1}100%{opacity:0}}}';
    document.head.appendChild(s);
  }
  function fxStart() {
    if (!fxCanvas) {
      addStyle(); fxCanvas = document.createElement('canvas'); fxCanvas.className = 'gl-fx'; fxCanvas.setAttribute('data-fx', ''); fxCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fxCanvas); fxCtx = fxCanvas.getContext('2d');
    }
    if (fxOn) return;
    fxOn = true; fxCanvas.hidden = false; fxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fxCanvas.width = Math.round(window.innerWidth * fxDpr); fxCanvas.height = Math.round(window.innerHeight * fxDpr);
    fxLast = performance.now(); requestAnimationFrame(fxFrame);
  }
  function add(p) { if (bitsP.length >= MAXP && p.k !== 'text') return; p.age = 0; bitsP.push(p); fxStart(); }
  function fxFrame(now) {
    var dt = Math.max(0, Math.min(0.04, (now - fxLast) / 1000)), c = fxCtx, H = window.innerHeight; fxLast = Math.max(now, fxLast);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fxCanvas.width, fxCanvas.height); c.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    for (var i = bitsP.length - 1; i >= 0; i--) {
      var p = bitsP[i]; p.age += dt;
      if (p.age < 0) continue;
      var a = 1 - p.age / p.life;
      if (a <= 0 || (p.k === 'paper' && p.y > H + 20)) { bitsP.splice(i, 1); if (p.k === 'rocket') explode(p.x, p.y); continue; }
      if (p.vx != null) { var drag = Math.pow(p.drag || 1, dt * 60); p.vx *= drag; p.vy = p.vy * drag + (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.k === 'paper') {
        p.r += p.vr * dt; c.save(); c.translate(p.x + Math.sin(p.age * 6 + p.r) * 3, p.y); c.rotate(p.r); c.scale(1, Math.cos(p.age * p.vr * 1.6)); c.globalAlpha = Math.min(1, a * 3); c.fillStyle = p.c; c.fillRect(-p.s / 2, -p.s * 0.32, p.s, p.s * 0.64); c.restore();
      } else if (p.k === 'spark' || p.k === 'rocket') {
        c.globalAlpha = Math.min(1, a * 1.6); c.strokeStyle = p.c; c.lineWidth = p.s; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke();
      } else if (p.k === 'ring') {
        c.globalAlpha = a; c.strokeStyle = p.c; c.lineWidth = 5 * a + 1; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - a * a), 0, 6.2832); c.stroke();
      } else if (p.k === 'text') {
        var z = K.reduceMotion ? 1 : p.age < 0.12 ? 0.4 + p.age / 0.12 * 0.8 : p.age < 0.2 ? 1.2 - (p.age - 0.12) * 2.5 : 1;
        c.save(); c.translate(p.x, p.y - (K.reduceMotion ? 0 : p.age * 46)); c.scale(z, z); c.globalAlpha = Math.min(1, a * 2.5); c.font = '900 ' + p.s + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.strokeStyle = '#1b1030'; c.lineWidth = p.s * 0.28; c.strokeText(p.t, 0, 0); c.fillStyle = p.c; c.fillText(p.t, 0, 0); c.restore();
      }
    }
    c.globalAlpha = 1;
    if (bitsP.length) requestAnimationFrame(fxFrame); else { fxOn = false; fxCanvas.hidden = true; }
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function explode(x, y) {
    var c = pick(FXC), c2 = pick(FXC), n = 34, R = Math.min(window.innerWidth, window.innerHeight) * (0.55 + Math.random() * 0.35);
    add({ k: 'ring', x: x, y: y, c: '#ffffff', s: R * 0.28, life: 0.35 });
    for (var i = 0; i < n; i++) { var a = i / n * 6.2832 + Math.random() * 0.12, v = R * (i % 3 ? 1 : 0.55) * (0.9 + Math.random() * 0.2); add({ k: 'spark', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 170, drag: 0.955, c: i % 3 ? c : c2, s: 3.4, life: 0.9 + Math.random() * 0.5 }); }
    if (!muted && actx) try { SFX.bang(); } catch (e) { /* audio is optional */ }
  }
  var FX = K.fx = {
    /** Sparks and a ring from one spot. opts: {color, n, size}. */
    burst: function (x, y, opts) {
      opts = opts || {}; if (K.reduceMotion) return;
      var n = opts.n || 12, col = opts.color, v = opts.size || 1;
      add({ k: 'ring', x: x, y: y, c: col || '#ffffff', s: 42 * v, life: 0.35 });
      for (var i = 0; i < n; i++) { var a = Math.random() * 6.2832, s = (90 + Math.random() * 230) * v; add({ k: 'spark', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, g: 420, drag: 0.95, c: i % 4 ? col || pick(FXC) : '#ffffff', s: 2.5 + Math.random() * 2, life: 0.35 + Math.random() * 0.35 }); }
    },
    /** A word that pops up and floats away. */
    text: function (x, y, t, opts) {
      opts = opts || {}; var s = opts.size || 26, half = String(t).length * s * 0.3 + 8;
      x = Math.max(half, Math.min(window.innerWidth - half, x)); if (half * 2 > window.innerWidth) x = window.innerWidth / 2;
      add({ k: 'text', x: x, y: Math.max(s + 50, y), t: String(t), c: opts.color || '#ffffff', s: s, life: opts.life || 0.95 });
    },
    /** Paper confetti from both lower corners. */
    confetti: function (n) {
      if (K.reduceMotion) return; n = n || 60; var W = window.innerWidth, H = window.innerHeight;
      for (var i = 0; i < n; i++) { var left = i % 2, a = (left ? -1.05 : -2.09) + (Math.random() - 0.5) * 0.75, v = H * (0.95 + Math.random() * 0.9); add({ k: 'paper', x: left ? -6 : W + 6, y: H * 0.86, vx: Math.cos(a) * v * Math.min(1.1, W / H + 0.25), vy: Math.sin(a) * v, g: H * 0.95, drag: 0.978, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, c: pick(FXC), s: 9 + Math.random() * 8, life: 2.6 }); }
    },
    /** n rockets that fly up and burst. */
    fireworks: function (n) {
      if (K.reduceMotion) return; var W = window.innerWidth, H = window.innerHeight;
      for (var i = 0; i < (n || 4); i++) { var t = 0.42, p = { k: 'rocket', x: W * (0.15 + Math.random() * 0.7), y: H, vx: 0, vy: -H * (0.62 + Math.random() * 0.24) / t, c: '#fff3c4', s: 3, life: t }; add(p); p.age = -i * 0.27; }
      if (!muted && actx) try { SFX.fly(); } catch (e) { /* audio is optional */ }
    },
    /** Shakes the board (or el) for a moment. */
    shake: function (power, el) {
      el = el || document.querySelector('.stage canvas') || K.$('board'); if (K.reduceMotion || !el || !el.animate) return;
      var p = (power || 1) * 7, k = []; for (var i = 0; i < 7; i++) k.push({ transform: i === 6 ? 'none' : 'translate(' + (Math.random() - 0.5) * 2 * p * (1 - i / 7) + 'px,' + (Math.random() - 0.5) * 2 * p * (1 - i / 7) + 'px)' });
      el.animate(k, { duration: 300 });
    },
    /** Middle of an element, for burst() and text(). */
    at: function (el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    /** A growing word for the n-th hit in a row. */
    combo: function (n, x, y) {
      if (n < 2) return; var w = n >= 10 ? 'LEGENDARY' : n >= 7 ? 'AMAZING' : n >= 5 ? 'AWESOME' : n >= 3 ? 'GREAT' : 'NICE';
      FX.text(x, y, w + ' x' + n, { color: FXC[Math.min(n, 11) % FXC.length], size: Math.min(44, 20 + n * 2.4) }); FX.burst(x, y, { n: Math.min(26, 6 + n * 2), color: FXC[n % FXC.length] });
    },
    /** Flying pieces on screen (words not counted). */
    count: function () { return bitsP.filter(function (p) { return p.k !== 'text'; }).length; }
  };

  // Short stop after a win: the end screen waits until the party is over. A tap shows it at once.
  var holdFrom = 0, holdUntil = 0, waiting = null, newBest = false, winEl = null, winTxt = null, winTimer = null, winN = 0;
  function endWait() { var w = waiting; waiting = null; holdUntil = 0; hideWin(); if (w) { clearTimeout(w.timer); w.fn(); } }
  function hideWin() { if (winEl) winEl.hidden = winTxt.hidden = true; }
  function calm() { holdUntil = 0; newBest = false; hideWin(); }
  /** Shows an end screen: a new best score is celebrated first, and a running celebration may finish. */
  K.endScreen = function (fn) { if (newBest) K.celebrate({ title: 'New best!' }); K.whenCalm(fn); };
  function cancelWait() { if (waiting) { clearTimeout(waiting.timer); waiting = null; } }
  /** Runs fn when no celebration is on (at once if there is none). */
  K.whenCalm = function (fn) {
    cancelWait(); var left = holdUntil - performance.now();
    if (left <= 0) { fn(); return; }
    waiting = { fn: fn, timer: setTimeout(endWait, left) };
  };
  window.addEventListener('pointerdown', function () { if (waiting && performance.now() - holdFrom > 500) endWait(); }, true);
  var WINS = ['You win!', 'Big win!', 'Champion!', 'Brilliant!', 'Amazing!'];
  /** The big moment: banner, fireworks, confetti, fanfare. opts: {title, quiet: no fanfare, small: no banner rays wait}. */
  K.celebrate = function (opts) {
    opts = opts || {}; if (!document.body) return; addStyle();
    var title = opts.title || (newBest ? 'New best!' : WINS[winN++ % WINS.length]), ms = K.reduceMotion ? 900 : 1900;
    newBest = false; holdFrom = performance.now(); holdUntil = holdFrom + ms;
    if (!winEl) { winEl = document.createElement('div'); winEl.className = 'gl-win'; winEl.setAttribute('aria-hidden', 'true'); winEl.innerHTML = '<i></i>'; document.body.appendChild(winEl); winTxt = winEl.cloneNode(false); winTxt.innerHTML = '<b></b>'; document.body.appendChild(winTxt); }
    winTxt.firstChild.textContent = title;
    [winEl, winTxt].forEach(function (el, i) { var cls = i ? 'gl-win txt' : 'gl-win'; el.hidden = false; el.className = cls; void el.offsetWidth; el.style.setProperty('--t', ms + 'ms'); el.className = cls + ' on'; });
    clearTimeout(winTimer); winTimer = setTimeout(hideWin, ms);
    if (!opts.quiet) { ensureCtx(); if (!muted && actx) try { SFX.win(); } catch (e) { /* audio is optional */ } }
    FX.confetti(90); FX.fireworks(5);
  };
  /** A smaller cheer in the middle of a game (level up, milestone). The game goes on. */
  K.cheer = function (text, opts) { showHype(text, 'cheer'); hypeAt = performance.now(); if (!(opts && opts.quiet)) FX.confetti(26); };
  K.markBest = function () { newBest = true; };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.big, .ghost, .seg button, .lv, .icon-btn:not([data-mute])'); if (b && !b.disabled) K.sound.play('tap'); }, true);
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
  // A small word sticker for smaller moments. It never takes clicks and sits just under the score bar.
  var HYPE = { power: ['Level up!', 'On fire!', 'Vibes!', 'Let\'s go!'], lose: ['Oof!', 'So close!', 'Run it back!'] }, hypeEl = null, hypeAt = -1e9, hypeN = 0;
  function showHype(text, cls) {
    if (!document.body) return; addStyle();
    if (!hypeEl) { hypeEl = document.createElement('div'); hypeEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(hypeEl); }
    hypeEl.className = 'gz-hype'; void hypeEl.offsetWidth; hypeEl.textContent = text; hypeEl.className = 'gz-hype on ' + cls;
  }
  K.hype = function (kind) {
    var list = HYPE[kind], now = performance.now();
    if (!list || (kind === 'power' && now - hypeAt < 4000)) return;
    hypeAt = now; showHype(list[hypeN++ % list.length], kind);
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
  function findCanvas() { return document.querySelector('.stage canvas') || document.querySelector('canvas:not([data-fx])'); }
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
      ov = document.createElement('div'); ov.className = 'overlay party-ov gl-pop'; ov.id = id; ov.hidden = true;
      ov.setAttribute('role', 'dialog'); ov.innerHTML = '<div class="panel"></div>';
      document.body.appendChild(ov);
    }
    return ov;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** opts: {title, lines: [text], player: index of who plays next, button, onGo} */
  party.handoff = function (opts) { K.endScreen(function () { showHandoff(opts); }); };
  function showHandoff(opts) {
    var ov = partyOverlay('gl-party'), p = ov.querySelector('.panel'), c = party.COLORS[opts.player % 4];
    p.innerHTML = '<h2>' + esc(opts.title) + '</h2>' + (opts.lines || []).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
      '<p class="party-next" style="--pc:' + c + '">Next: <b>' + esc(party.name(opts.player)) + '</b></p>' +
      '<button type="button" class="big" data-go>' + esc(opts.button || party.name(opts.player) + ', start') + '</button>';
    ov.hidden = false; K.replay.onScreen('gl-party');
    var go = p.querySelector('[data-go]');
    go.addEventListener('click', function () { ov.hidden = true; opts.onGo(); });
    try { go.focus(); } catch (e) { /* ignore */ }
    K.announce(opts.title + '. Next: ' + party.name(opts.player));
  }
  /** opts: {title, rows: [{player, value, note}] in ranking order, again, onAgain, back, onBack} */
  party.results = function (opts) { K.endScreen(function () { showResults(opts); }); };
  function showResults(opts) {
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
  }
  party.hide = function () { cancelWait(); ['gl-party', 'gl-party-res'].forEach(function (id) { var o = K.$(id); if (o) o.hidden = true; }); };
  K.party = party;

  K.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  K.rand = function (a, b) { return a + Math.random() * (b - a); };

  root.GLKit = K;
})(typeof self !== 'undefined' ? self : this);
