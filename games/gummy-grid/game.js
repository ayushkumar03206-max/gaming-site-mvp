/* Gummy Grid: match-three puzzle with 30 levels. Canvas 2D on top of gummy-logic.js. */
(function () {
  'use strict';
  var K = window.GLKit, G = window.GummyLogic, $ = K.$;
  K.init('Gummy Grid');
  var canvas = $('c'), ctx = canvas.getContext('2d');
  if (!ctx || !G) { K.fail('Your browser could not start the game canvas.'); return; }

  // every gummy has its own colour AND its own shape, so colour is never the only cue
  var KIND = [
    { name: 'round', c: ['#ff9db8', '#ff3f6c', '#c4164a'], mood: 'happy' },
    { name: 'square', c: ['#a5ecff', '#29b6ff', '#1173c9'], mood: 'cool' },
    { name: 'triangle', c: ['#b4ffcb', '#2fd07a', '#128a4c'], mood: 'wow' },
    { name: 'star', c: ['#fff3a8', '#ffd21f', '#e08e00'], mood: 'happy' },
    { name: 'diamond', c: ['#dcc2ff', '#a45cff', '#6a25cc'], mood: 'sleepy' },
    { name: 'heart', c: ['#ffd0a3', '#ff8a2b', '#cf5200'], mood: 'happy' }
  ];
  var N = G.N, view = { W: 1, H: 1 }, S = 1, OX = 0, OY = 0, GY = 0, sprites = {}, back = null;
  function resize() {
    view = K.fitCanvas(canvas, ctx);
    var top = 58, goals = 58, pad = 14;
    S = Math.max(20, Math.min((view.W - pad * 2) / N, (view.H - top - goals - pad - 6) / N, 150));
    OX = (view.W - S * N) / 2; OY = Math.max(top + goals, top + goals + (view.H - top - goals - pad - S * N) * 0.35); GY = OY - goals / 2 - 6;
    sprites = {}; back = null;
    if (g && !busy) snap();
  }

  var SAVE = 'gl_gummy_progress', prog = K.load(SAVE, null);
  if (!prog || typeof prog !== 'object' || !prog.stars) prog = { unlocked: 1, stars: {} };
  var mode = 'title', g = null, busy = false, pieces = {}, fx = [], shown = null, sel = -1, cur = 27, keyboard = false, picked = false, drag = null, hint = null, idle = 0, queue = [], wait = 0;
  var screens = K.screens(['title', 'paused', 'over']);
  function level() { return Math.min(prog.unlocked, G.MAX_LEVEL); }

  function home() {
    mode = 'title'; g = null; $('hud').hidden = true;
    var total = 0; Object.keys(prog.stars).forEach(function (k) { total += prog.stars[k]; });
    $('bestTitle').textContent = total ? 'Stars: ' + total + ' / ' + G.MAX_LEVEL * 3 : '';
    $('playBtn').textContent = level() > 1 ? 'Continue: level ' + level() : 'Play';
    var box = $('levels'); box.innerHTML = '';
    for (var i = 1; i <= G.MAX_LEVEL; i++) {
      var b = document.createElement('button'), st = prog.stars[i] || 0;
      b.type = 'button'; b.className = 'lv' + (i === level() ? ' cur' : ''); b.disabled = i > prog.unlocked; b.dataset.level = i;
      b.innerHTML = i + '<small>' + '★★★'.slice(0, st) + '</small>';
      b.setAttribute('aria-label', 'Level ' + i + (b.disabled ? ', locked' : st ? ', ' + st + ' stars' : ''));
      box.appendChild(b);
    }
    screens.show('title');
  }
  function goalText(o) { return o.type === 'score' ? 'Score ' + o.need + ' points' : o.type === 'jelly' ? 'Clear the jelly squares' : 'Collect ' + o.need + ' ' + KIND[o.color].name + ' gummies'; }
  function start(n) {
    g = G.createGame({ level: n }); mode = 'play'; busy = false; queue = []; fx = []; sel = -1; picked = false; drag = null; hint = null; idle = 0; wait = 0;
    shown = { grid: g.grid.slice(), jelly: g.jelly && g.jelly.slice(), score: 0, have: g.goals.map(function () { return 0; }) };
    pieces = {}; snap(true); screens.show(null); $('hud').hidden = false; hud(); last = performance.now();
    K.announce('Level ' + n + '. ' + g.goals.map(goalText).join('. ') + '. ' + g.movesLeft + ' moves.');
  }
  function hud() { $('hLevel').textContent = g.level; $('hMoves').textContent = g.movesLeft; $('hScore').textContent = shown.score; }
  function pause() { if (mode !== 'play') return; mode = 'paused'; drag = null; screens.show('paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; screens.show(null); last = performance.now(); }

  /** Put every gummy at its square (drop = start above the board and fall in). */
  function snap(drop) {
    var next = {};
    shown.grid.forEach(function (x, i) {
      var c = i % N, r = Math.floor(i / N), old = pieces[x.id];
      next[x.id] = old || { x: c, y: drop && !K.reduceMotion ? r - N - 1 : r, v: 0 };
      next[x.id].cell = x; next[x.id].tx = c; next[x.id].ty = r; if (!drop) { next[x.id].x = c; next[x.id].y = r; }
    });
    pieces = next;
  }
  function applyGrid(grid) {
    var next = {}, fresh = new Array(N).fill(0);
    grid.forEach(function (x) { if (!pieces[x.id]) fresh[grid.indexOf(x) % N]++; });
    grid.forEach(function (x, i) {
      var c = i % N, r = Math.floor(i / N), p = pieces[x.id];
      if (!p) p = { x: c, y: x.s ? r : r - fresh[c], v: 0, pop: x.s ? 0.25 : 0 };
      p.cell = x; p.tx = c; p.ty = r; next[x.id] = p;
    });
    pieces = next; shown.grid = grid;
  }

  function trySwap(a, b) {
    if (mode !== 'play' || busy) return;
    sel = -1; picked = false; hint = null; idle = 0;
    var c1 = g.grid[a], c2 = g.grid[b]; if (!c1 || !c2 || !G.adjacent(a, b)) return;
    var p1 = pieces[c1.id], p2 = pieces[c2.id], res = G.swap(g, a, b);
    if (!res.ok) { // wobble back
      if (!K.reduceMotion) { p1.x += (p2.tx - p1.tx) * 0.35; p1.y += (p2.ty - p1.ty) * 0.35; p2.x -= (p2.tx - p1.tx) * 0.35; p2.y -= (p2.ty - p1.ty) * 0.35; }
      K.sound.play('blip'); return;
    }
    var tx = p1.tx, ty = p1.ty; p1.tx = p2.tx; p1.ty = p2.ty; p2.tx = tx; p2.ty = ty;
    K.sound.play('place'); $('hMoves').textContent = g.movesLeft;
    busy = true; queue = res.steps.slice(); wait = 0.16; endShuffle = res.shuffled;
  }
  var endShuffle = false;
  var YUM = ['', '', 'Sweet!', 'Juicy!', 'Yummy!', 'Sugar rush!', 'Gummy storm!'];
  function runStep() {
    var st = queue.shift();
    if (st) {
      if (st.chain > 1) { K.cheer(YUM[Math.min(st.chain, YUM.length - 1)], { quiet: st.chain < 3 }); }
      if (st.blasts.length) { K.fx.shake(1.2); st.blasts.forEach(function (b) { K.fx.burst(OX + (b.i % N + 0.5) * S, OY + (Math.floor(b.i / N) + 0.5) * S, { n: 18, size: 1.5 }); }); }
      st.gone.forEach(function (o) {
        var c = o.i % N + 0.5, r = Math.floor(o.i / N) + 0.5, col = o.cell.c >= 0 ? KIND[o.cell.c].c[1] : '#ffffff';
        fx.push({ ring: true, x: c, y: r, c: col, age: 0, life: 0.3 });
        if (!K.reduceMotion) for (var k = 0; k < 4; k++) { var a = Math.random() * 6.283; fx.push({ x: c, y: r, vx: Math.cos(a) * 3.2, vy: Math.sin(a) * 3.2 - 1, c: col, age: 0, life: 0.45 }); }
        g.goals.forEach(function (q, n) { if (q.type === 'collect' && q.color === o.cell.c) shown.have[n] = Math.min(q.need, shown.have[n] + 1); });
      });
      st.blasts.forEach(function (b) { fx.push({ blast: b.s, x: b.i % N, y: Math.floor(b.i / N), age: 0, life: 0.32 }); });
      var gained = st.score - shown.score, mid = st.gone[Math.floor(st.gone.length / 2)];
      if (mid) fx.push({ text: '+' + gained, x: K.clamp(mid.i % N + 0.5, 1, N - 1), y: Math.floor(mid.i / N) + 0.5, age: 0, life: 0.9 });
      shown.score = st.score; shown.jelly = st.jelly;
      g.goals.forEach(function (q, n) {
        if (q.type === 'score') shown.have[n] = Math.min(q.need, st.score);
        if (q.type === 'jelly') shown.have[n] = q.need - st.jelly.reduce(function (s, v) { return s + v; }, 0);
      });
      applyGrid(st.grid); hud();
      K.sound.play(st.blasts.length ? 'boom' : st.chain >= 4 ? 'power' : st.chain > 1 ? 'coin' : 'pop', st.blasts.length || st.chain >= 4 ? 0 : st.chain * 2 - 2);
      wait = K.reduceMotion ? 0.2 : 0.42; return;
    }
    busy = false;
    if (endShuffle) { endShuffle = false; applyGrid(g.grid.slice()); fx.push({ text: 'Shuffle!', x: N / 2, y: N / 2, age: 0, life: 1.1 }); K.announce('No moves left on the board, so it was shuffled.'); }
    if (g.over) finish(); else K.announce('Score ' + g.score + ', ' + g.movesLeft + ' moves left.');
  }
  function finish() {
    mode = 'over'; var n = g.level, won = g.won, lastLevel = n >= G.MAX_LEVEL;
    if (won) { prog.stars[n] = Math.max(prog.stars[n] || 0, g.stars); prog.unlocked = Math.max(prog.unlocked, Math.min(G.MAX_LEVEL, n + 1)); K.save(SAVE, prog); }
    $('overTitle').textContent = won ? (lastLevel ? 'All 30 levels cleared!' : 'Level ' + n + ' cleared!') : 'Out of moves';
    $('overStars').innerHTML = '★★★'.slice(0, g.stars) + '<span>' + '★★★'.slice(g.stars) + '</span>'; $('overStars').setAttribute('aria-label', g.stars + ' of 3 stars');
    $('finalScore').textContent = g.score;
    $('overMsg').textContent = won ? (g.bonus ? g.movesLeft + ' moves left: +' + g.bonus + ' bonus.' : 'You did it on the very last move.') : 'You needed: ' + g.goals.filter(function (o) { return o.have < o.need; }).map(function (o) { return (o.need - o.have) + ' more ' + (o.type === 'score' ? 'points' : o.type === 'jelly' ? 'jelly layers' : KIND[o.color].name + ' gummies'); }).join(' and ') + '.';
    $('againBtn').textContent = won && !lastLevel ? 'Next level' : 'Try again'; $('retryBtn').hidden = !won || lastLevel;
    K.sound.play(won ? 'win' : 'lose'); K.announce($('overTitle').textContent + ' Score ' + g.score + '.');
    var run = g; setTimeout(function () { if (mode === 'over' && g === run) screens.show('over'); }, 700);
  }
  function showHint() { if (mode === 'play' && !busy) { var m = G.moves(g); hint = m.length ? m[Math.floor(Math.random() * m.length)] : null; } }

  // ---- input ----
  function cellAt(e) { var b = canvas.getBoundingClientRect(), c = Math.floor((e.clientX - b.left - OX) / S), r = Math.floor((e.clientY - b.top - OY) / S); return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c; }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play' || busy) return;
    var i = cellAt(e); keyboard = false; if (i < 0) { sel = -1; return; }
    if (sel >= 0 && G.adjacent(sel, i)) { trySwap(sel, i); return; }
    sel = i; idle = 0; hint = null; drag = { i: i, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || mode !== 'play') return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < S * 0.35) return;
    var i = drag.i; drag = null; step(i, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0, Math.abs(dx) > Math.abs(dy) ? 0 : (dy > 0 ? 1 : -1), true);
  });
  canvas.addEventListener('pointerup', function () { drag = null; }); canvas.addEventListener('pointercancel', function () { drag = null; });
  function step(i, dx, dy, doSwap) {
    var c = i % N + dx, r = Math.floor(i / N) + dy; if (c < 0 || r < 0 || c >= N || r >= N) return;
    if (doSwap) trySwap(i, r * N + c); else cur = r * N + c;
  }
  var DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  window.addEventListener('keydown', function (e) {
    if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); return; }
    if (mode !== 'play') return;
    if (DIR[e.code]) { e.preventDefault(); keyboard = true; if (busy) return; var from = cur; if (picked) { step(from, DIR[e.code][0], DIR[e.code][1], true); picked = false; } step(from, DIR[e.code][0], DIR[e.code][1], false); }
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); keyboard = true; picked = !picked; K.announce((picked ? 'Picked ' : 'Put down ') + label(cur)); }
    else if (e.code === 'KeyH') showHint();
  });
  function label(i) { var x = g.grid[i]; return (x.c < 0 ? 'rainbow' : KIND[x.c].name) + ' gummy, row ' + (Math.floor(i / N) + 1) + ', column ' + (i % N + 1); }

  $('levels').addEventListener('click', function (e) { var b = e.target.closest('.lv'); if (b && !b.disabled) start(+b.dataset.level); });
  $('playBtn').addEventListener('click', function () { start(level()); });
  $('againBtn').addEventListener('click', function () { start(g.won ? Math.min(G.MAX_LEVEL, g.level + 1) : g.level); });
  $('retryBtn').addEventListener('click', restart); $('restartBtn').addEventListener('click', restart);
  function restart() { start(g ? g.level : level()); }
  $('menuBtn').addEventListener('click', home); $('menuBtn2').addEventListener('click', home); $('resumeBtn').addEventListener('click', resume);
  $('hintBtn').addEventListener('click', function () { resume(); showHint(); }); $('pauseBtn').addEventListener('click', pause);
  K.onRestart(restart); K.autoPause(pause); K.muteButton();

  // ---- drawing: every gummy is painted once per size, then only copied ----
  function rr(x, X, Y, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function poly(x, pts, r) { // rounded polygon
    x.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, l1 / 2, l2 / 2);
      x.lineTo(b[0] + (a[0] - b[0]) / l1 * k, b[1] + (a[1] - b[1]) / l1 * k); x.quadraticCurveTo(b[0], b[1], b[0] + (c[0] - b[0]) / l2 * k, b[1] + (c[1] - b[1]) / l2 * k);
    }
    x.closePath();
  }
  function shape(x, k) {
    if (k === 0) { x.beginPath(); x.arc(0, 0, 0.84, 0, 6.2832); }
    else if (k === 1) rr(x, -0.78, -0.78, 1.56, 1.56, 0.34);
    else if (k === 2) poly(x, [[0, -1.02], [1.02, 0.78], [-1.02, 0.78]], 0.42);
    else if (k === 3) { var p = []; for (var i = 0; i < 10; i++) { var a = i * 0.62832 - 1.5708, r = i % 2 ? 0.62 : 1.04; p.push([Math.cos(a) * r, Math.sin(a) * r + 0.04]); } poly(x, p, 0.2); }
    else if (k === 4) poly(x, [[0, -1.04], [0.96, 0], [0, 1.04], [-0.96, 0]], 0.34);
    else { x.beginPath(); x.moveTo(0, 0.94); x.bezierCurveTo(-1.5, -0.1, -0.86, -1.3, 0, -0.5); x.bezierCurveTo(0.86, -1.3, 1.5, -0.1, 0, 0.94); x.closePath(); }
  }
  function paint(x, c, s) {
    x.lineJoin = x.lineCap = 'round';
    if (s === 'rainbow') { // sprinkle doughnut
      var rg = x.createLinearGradient(-0.9, -0.9, 0.9, 0.9); KIND.forEach(function (k, i) { rg.addColorStop(i / 5, k.c[1]); });
      x.fillStyle = 'rgba(20,8,45,.35)'; x.beginPath(); x.arc(0, 0.14, 0.9, 0, 6.2832); x.fill();
      x.fillStyle = rg; x.beginPath(); x.arc(0, 0, 0.88, 0, 6.2832); x.fill(); x.strokeStyle = K.INK; x.lineWidth = 0.13; x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 0.56, 0, 6.2832); x.fill(); x.lineWidth = 0.09; x.stroke(); K.face(x, 0, 0.02, 0.56, 'wow');
      x.fillStyle = '#fff'; for (var q = 0; q < 8; q++) { x.save(); x.rotate(q * 0.785 + 0.2); x.fillRect(0.68, -0.035, 0.12, 0.07); x.restore(); } return;
    }
    var k = KIND[c];
    x.save(); x.translate(0, 0.13); shape(x, c); x.fillStyle = 'rgba(20,8,45,.35)'; x.fill(); x.restore();
    shape(x, c); var gr = x.createLinearGradient(0, -1, 0, 1); gr.addColorStop(0, k.c[0]); gr.addColorStop(0.45, k.c[1]); gr.addColorStop(1, k.c[2]); x.fillStyle = gr; x.fill();
    x.save(); x.clip();
    if (s === 'row' || s === 'col') { x.fillStyle = 'rgba(255,255,255,.85)'; [-0.72, 0.48].forEach(function (o) { if (s === 'row') x.fillRect(-1.2, o, 2.4, 0.24); else x.fillRect(o, -1.2, 0.24, 2.4); }); }
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(-0.34, -0.52, 0.26, 0.13, -0.5, 0, 6.2832); x.fill(); x.restore();
    shape(x, c); x.strokeStyle = K.INK; x.lineWidth = 0.13; x.stroke();
    if (s === 'bomb') { x.save(); x.scale(0.8, 0.8); shape(x, c); x.strokeStyle = '#fff'; x.lineWidth = 0.13; x.setLineDash([0.22, 0.24]); x.stroke(); x.restore(); }
    K.face(x, 0, c === 2 ? 0.26 : c === 5 ? -0.02 : 0.1, c === 2 || c === 3 ? 0.55 : 0.66, s ? 'cool' : k.mood);
  }
  function sprite(cell) {
    var key = cell.c + '|' + cell.s; if (sprites[key]) return sprites[key];
    var D = view.DPR, px = Math.max(8, Math.ceil(S * 1.1 * D)), cv = document.createElement('canvas'); cv.width = cv.height = px;
    var x = cv.getContext('2d'); x.translate(px / 2, px / 2); x.scale(S * D * 0.44, S * D * 0.44); paint(x, cell.c, cell.s);
    return (sprites[key] = cv);
  }
  function put(cell, x, y, k) { var w = S * 1.1 * (k || 1); ctx.drawImage(sprite(cell), x - w / 2, y - w / 2, w, w); }
  function backdrop() {
    if (back) return back;
    var D = view.DPR, W = view.W, H = view.H, cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = canvas.height;
    var x = cv.getContext('2d'); x.scale(D, D);
    var sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#5a2bb0'); sky.addColorStop(0.55, '#a63aa8'); sky.addColorStop(1, '#ff7d8f'); x.fillStyle = sky; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.07)'; for (var s = -H; s < W; s += 90) { x.beginPath(); x.moveTo(s, H); x.lineTo(s + H, 0); x.lineTo(s + H + 40, 0); x.lineTo(s + 40, H); x.fill(); }
    var rnd = G.mulberry(5); for (var i = 0; i < 26; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.08) + ')'; x.beginPath(); x.arc(rnd() * W, rnd() * H, 6 + rnd() * 26, 0, 6.2832); x.fill(); }
    var bw = N * S; x.fillStyle = K.INK; rr(x, OX - 11, OY - 11, bw + 22, bw + 28, 22); x.fill(); x.fillStyle = '#ffd93b'; rr(x, OX - 8, OY - 8, bw + 16, bw + 16, 19); x.fill(); x.fillStyle = '#2c1760'; rr(x, OX - 3, OY - 3, bw + 6, bw + 6, 14); x.fill();
    for (i = 0; i < G.CELLS; i++) { x.fillStyle = (i + Math.floor(i / N)) % 2 ? '#3d2380' : '#472b92'; rr(x, OX + i % N * S + 1.5, OY + Math.floor(i / N) * S + 1.5, S - 3, S - 3, S * 0.2); x.fill(); }
    return (back = cv);
  }
  function goalsBar() {
    var items = g.goals, w = items.length * 132, x0 = view.W / 2 - w / 2;
    items.forEach(function (o, n) {
      var x = x0 + n * 132 + 4, done = shown.have[n] >= o.need;
      ctx.fillStyle = K.INK; rr(ctx, x, GY - 18, 124, 40, 16); ctx.fill(); ctx.fillStyle = done ? '#c6ff3d' : '#fff'; rr(ctx, x + 3, GY - 15, 118, 31, 13); ctx.fill();
      var ix = x + 22;
      if (o.type === 'collect') { var sp = sprite({ c: o.color, s: null }); ctx.drawImage(sp, ix - 15, GY - 15, 30, 30); }
      else if (o.type === 'jelly') { ctx.fillStyle = '#ff8fc4'; rr(ctx, ix - 10, GY - 10, 21, 21, 6); ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = 2; ctx.stroke(); }
      else { ctx.fillStyle = '#e08e00'; ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', ix, GY + 1); }
      ctx.fillStyle = K.INK; ctx.font = '900 ' + (o.type === 'score' ? 14 : 16) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(done ? 'Done!' : o.type === 'score' ? shown.have[n] + ' / ' + o.need : String(o.need - shown.have[n]) + ' left', x + 75, GY + 1);
    });
  }
  function ringCell(i, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; rr(ctx, OX + i % N * S + 2, OY + Math.floor(i / N) * S + 2, S - 4, S - 4, S * 0.2); ctx.stroke(); }
  function draw(now) {
    ctx.drawImage(backdrop(), 0, 0, view.W, view.H);
    if (!g) { // menu: a few gummies peeking from behind the panel
      KIND.forEach(function (k, i) { put({ c: i, s: null }, view.W * (i % 2 ? 0.9 : 0.1), view.H * (0.18 + Math.floor(i / 2) * 0.3), 1.2); }); return;
    }
    goalsBar();
    if (shown.jelly) shown.jelly.forEach(function (v, i) {
      if (!v) return; ctx.fillStyle = v > 1 ? '#ff6fb1' : 'rgba(255,143,196,.62)'; rr(ctx, OX + i % N * S + 1.5, OY + Math.floor(i / N) * S + 1.5, S - 3, S - 3, S * 0.2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
    ctx.save(); ctx.beginPath(); ctx.rect(OX - 3, OY - 3, N * S + 6, N * S + 6); ctx.clip();
    var wig = K.reduceMotion ? 0.06 : 0.06 + 0.06 * Math.sin((now || 0) / 130);
    Object.keys(pieces).forEach(function (id) {
      var p = pieces[id], i = p.ty * N + p.tx, k = 1 + (p.pop || 0);
      if (hint && (hint[0] === i || hint[1] === i)) k += wig; if (sel === i || (picked && cur === i)) k += 0.1;
      put(p.cell, OX + (p.x + 0.5) * S, OY + (p.y + 0.5) * S, k);
    });
    fx.forEach(function (q) {
      var t = Math.min(1, q.age / q.life); ctx.globalAlpha = 1 - t;
      if (q.blast) {
        ctx.fillStyle = '#fff'; var h = S * 0.5 * (1 - t);
        if (q.blast === 'row') ctx.fillRect(OX, OY + (q.y + 0.5) * S - h / 2, N * S, h); else if (q.blast === 'col') ctx.fillRect(OX + (q.x + 0.5) * S - h / 2, OY, h, N * S);
        else { ctx.beginPath(); ctx.arc(OX + (q.x + 0.5) * S, OY + (q.y + 0.5) * S, S * (0.5 + t * (q.blast === 'bomb' ? 1.2 : 3)), 0, 6.2832); ctx.globalAlpha *= 0.6; ctx.fill(); }
      } else if (q.ring) { ctx.strokeStyle = q.c; ctx.lineWidth = 1 + 5 * (1 - t); ctx.beginPath(); ctx.arc(OX + q.x * S, OY + q.y * S, S * (0.25 + t * 0.35), 0, 6.2832); ctx.stroke(); }
      else if (!q.text) { ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(OX + q.x * S, OY + q.y * S, S * 0.09, 0, 6.2832); ctx.fill(); }
    });
    ctx.globalAlpha = 1; ctx.restore();
    if (sel >= 0) ringCell(sel, '#fff', 3); if (keyboard) ringCell(cur, picked ? '#c6ff3d' : '#ffd93b', 4);
    fx.forEach(function (q) { if (!q.text) return; ctx.globalAlpha = Math.max(0, 1 - q.age / q.life); ctx.font = '900 ' + Math.round(S * 0.5) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = K.INK; ctx.lineWidth = 7; ctx.strokeText(q.text, OX + q.x * S, OY + (q.y - q.age * 0.7) * S); ctx.fillStyle = '#c6ff3d'; ctx.fillText(q.text, OX + q.x * S, OY + (q.y - q.age * 0.7) * S); });
    ctx.globalAlpha = 1;
  }
  function update(dt) {
    Object.keys(pieces).forEach(function (id) {
      var p = pieces[id]; if (p.pop) p.pop = Math.max(0, p.pop - dt);
      if (K.reduceMotion) { p.x = p.tx; p.y = p.ty; return; }
      if (p.y < p.ty - 0.001 && Math.abs(p.x - p.tx) < 0.01) { p.v += 42 * dt; p.y = Math.min(p.ty, p.y + p.v * dt); if (p.y === p.ty) p.v = 0; }
      else { p.v = 0; var k = Math.min(1, dt * 16); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
    });
    for (var i = fx.length - 1; i >= 0; i--) { var q = fx[i]; q.age += dt; if (q.vx != null) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 9 * dt; } if (q.age > q.life) fx.splice(i, 1); }
    if (mode !== 'play') return;
    if (busy) { wait -= dt; if (wait <= 0) runStep(); } else { idle += dt; if (idle > 9 && !hint) showHint(); }
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (g && mode !== 'paused') update(dt);
    draw(now); requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  resize(); home(); requestAnimationFrame(frame);
  // Read-only state and a level finisher for automated QA (tests/e2e).
  window.GLDebug = {
    state: function () { return g ? { mode: mode, level: g.level, movesLeft: g.movesLeft, score: g.score, busy: busy, over: g.over, won: g.won, goals: g.goals.map(function (o) { return { type: o.type, have: o.have, need: o.need }; }) } : { mode: mode }; },
    move: function () { return g && G.findMove(g); }, cell: function (i) { return { x: OX + (i % N + 0.5) * S, y: OY + (Math.floor(i / N) + 0.5) * S }; }
  };
  K.ready();
})();
