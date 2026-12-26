/* Flip Twins: card-pair memory game, solo or 2-4 players taking turns on one device. DOM + inline SVG symbols. */
(function () {
  'use strict';
  var K = window.GLKit, M = window.MemoryLogic, $ = K.$;
  K.init('Flip Twins');
  if (!M) { K.fail('Flip Twins could not start.'); return; }

  // 15 original symbols, each with its own shape AND colour so colour alone is never needed.
  var SHAPES = [
    ['#e63956', 'circle', '<circle cx="50" cy="50" r="34"/>'],
    ['#1f7ae0', 'square', '<rect x="18" y="18" width="64" height="64" rx="8"/>'],
    ['#2e9e4f', 'triangle', '<path d="M50 14 88 84H12z"/>'],
    ['#e08a00', 'diamond', '<path d="M50 10 88 50 50 90 12 50z"/>'],
    ['#8b3fe0', 'star', '<path d="M50 8l11 27 29 2-22 19 7 29-25-16-25 16 7-29-22-19 29-2z"/>'],
    ['#0aa5a5', 'hexagon', '<path d="M50 10l35 20v40L50 90 15 70V30z"/>'],
    ['#d63384', 'heart', '<path d="M50 86S12 62 12 36a19 19 0 0 1 38-6 19 19 0 0 1 38 6c0 26-38 50-38 50z"/>'],
    ['#5a5fd6', 'moon', '<path d="M62 12a38 38 0 1 0 26 54A30 30 0 1 1 62 12z"/>'],
    ['#e0b000', 'bolt', '<path d="M58 8 22 56h24l-6 36 38-50H54z"/>'],
    ['#c2410c', 'ring', '<circle cx="50" cy="50" r="30" fill="none" stroke-width="14"/>'],
    ['#334155', 'cross', '<path d="M24 14 50 40 76 14 86 24 60 50 86 76 76 86 50 60 24 86 14 76 40 50 14 24z"/>'],
    ['#0284c7', 'drop', '<path d="M50 8C50 8 20 46 20 62a30 30 0 0 0 60 0C80 46 50 8 50 8z"/>'],
    ['#15803d', 'leaf', '<path d="M18 82C18 40 44 16 86 14c0 42-24 68-68 68zM18 82 60 40" stroke="#fff" stroke-width="4"/>'],
    ['#be123c', 'plus', '<path d="M40 12h20v28h28v20H60v28H40V60H12V40h28z"/>'],
    ['#7c3aed', 'wave', '<path d="M8 60c14-24 28-24 42 0s28 24 42 0v26H8z"/>']
  ];
  // each symbol is shaded from a lighter top-left to a darker bottom-right (2026-12-17)
  function mix(hex, to, k) { return '#' + [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16); return ('0' + Math.round(v + (to - v) * k).toString(16)).slice(-2); }).join(''); }
  function shade(i) { var c = SHAPES[i][0]; return '<linearGradient id="mm' + i + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + mix(c, 255, 0.34) + '"/><stop offset="1" stop-color="' + mix(c, 0, 0.04) + '"/></linearGradient>'; }
  function paint(i) { return 'fill="url(#mm' + i + ')" stroke="url(#mm' + i + ')"'; }
  // sticker faces (2026-12-22): [x, y, scale] of the face on each shape; the ring wears it in the middle
  var FACE_AT = [[50, 50, 1], [50, 50, 1.05], [50, 62, 0.8], [50, 50, 0.85], [50, 50, 0.7], [50, 50, 1], [50, 48, 1], [32, 56, 0.62], [46, 44, 0.5], [50, 50, 0.62], [50, 50, 0.62], [50, 60, 0.85], [48, 52, 0.75], [50, 50, 0.75], [50, 70, 0.62]];
  function FACE(i) {
    var f = FACE_AT[i], ink = i === 10 ? '#fff' : '#1b1030', hi = i === 10 ? '#334155' : '#fff';
    return '<g stroke="none" transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')"><g fill="' + ink + '"><ellipse cx="-11" cy="-4" rx="4.6" ry="6.4"/><ellipse cx="11" cy="-4" rx="4.6" ry="6.4"/><path d="M-8 6q8 14 16 0z"/></g><g fill="' + hi + '"><circle cx="-12.5" cy="-6.5" r="2"/><circle cx="9.5" cy="-6.5" r="2"/></g></g>';
  }
  var defs = document.createElement('div'); // one shared set of gradients for every card
  defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; defs.setAttribute('aria-hidden', 'true');
  defs.innerHTML = '<svg width="0" height="0"><defs>' + SHAPES.map(function (s, i) { return shade(i); }).join('') + '</defs></svg>';
  document.body.appendChild(defs);
  function symbol(pair) {
    var i = pair % SHAPES.length;
    return '<svg viewBox="0 0 100 100" aria-hidden="true" ' + paint(i) + '>' + SHAPES[i][2] + FACE(i) + '</svg>';
  }

  // video of the game for "Post on social media" / download (GLKit.clip), 2026-12-01
  var SYM_IMG = SHAPES.map(function (sh, i) {
    var im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" ' + paint(i) + '><defs>' + shade(i) + '</defs>' + sh[2] + FACE(i) + '</svg>');
    return im;
  });
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawMemory(c, st, x, y, size) {
    var gap = size * 0.02, cw = Math.min((size - gap * (st.cols - 1)) / st.cols, ((size - gap * (st.rows - 1)) / st.rows) * 0.75), ch = cw / 0.75;
    var ox = x + (size - (cw * st.cols + gap * (st.cols - 1))) / 2, oy = y + (size - (ch * st.rows + gap * (st.rows - 1))) / 2;
    st.cards.forEach(function (cd, i) {
      var cx = ox + (i % st.cols) * (cw + gap), cy = oy + Math.floor(i / st.cols) * (ch + gap), r = cw * 0.1;
      if (cd[1] === 'd') {
        c.fillStyle = '#2c1f6e'; rrect(c, cx, cy, cw, ch, r); c.fill();
        c.strokeStyle = 'rgba(214,196,255,.45)'; c.lineWidth = Math.max(1, cw * 0.02); rrect(c, cx + cw * 0.08, cy + cw * 0.08, cw * 0.84, ch - cw * 0.16, r * 0.6); c.stroke();
        c.save(); c.translate(cx + cw / 2, cy + ch / 2); c.rotate(Math.PI / 4); c.fillStyle = '#ffb74a'; var d = cw * 0.24; c.fillRect(-d / 2, -d / 2, d, d); c.restore();
      } else {
        c.fillStyle = cd[1] === 'm' ? '#e6fff1' : '#ffffff'; rrect(c, cx, cy, cw, ch, r); c.fill();
        if (cd[1] === 'm') { c.strokeStyle = '#3ddc84'; c.lineWidth = Math.max(2, cw * 0.04); rrect(c, cx, cy, cw, ch, r); c.stroke(); }
        var im = SYM_IMG[cd[0] % SYM_IMG.length], sz = cw * 0.7;
        if (im.complete) c.drawImage(im, cx + (cw - sz) / 2, cy + (ch - sz) / 2, sz, sz);
      }
    });
  }
  function clipSnap() { if (g) K.clip.snap({ cols: g.cols, rows: g.rows, cards: g.cards.map(function (cd) { return [cd.pair, cd.state === 'down' ? 'd' : cd.state === 'up' ? 'u' : 'm']; }) }); }
  var level = K.load('gl_memory_level', 'easy'), players = Math.max(1, Math.min(4, K.load('gl_memory_players', 1) | 0 || 1));
  var PCOL = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'];
  var g = null, mode = 'title', t0 = 0, elapsed = 0, timer = null, focusIdx = 0, settleTimer = null;
  var bests = {}; Object.keys(M.LEVELS).forEach(function (k) { bests[k] = K.best('gl_memory_best_' + k); });
  var screens = K.screens(['title', 'menu', 'over']);

  function segSync() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-level]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-level') === level)); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-players]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-players') === players)); });
    var b = bests[level].get();
    $('bestTitle').textContent = players === 1 && b ? 'Best on ' + level + ': ' + b : '';
    $('partyHint').hidden = players === 1;
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-level]'), function (b) { b.addEventListener('click', function () { level = b.getAttribute('data-level'); K.save('gl_memory_level', level); segSync(); }); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-players]'), function (b) { b.addEventListener('click', function () { players = +b.getAttribute('data-players'); K.save('gl_memory_players', players); segSync(); }); });

  function fmt(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function tick() { if (mode === 'play' && t0) { elapsed = (performance.now() - t0) / 1000; $('hTime').textContent = fmt(elapsed); } }

  function layout() {
    if (!g) return;
    var board = $('board'), r = board.getBoundingClientRect();
    var cw = (r.width - (g.cols - 1) * 8) / g.cols, ch = (r.height - (g.rows - 1) * 8) / g.rows;
    var w = Math.max(30, Math.min(cw, ch * 0.75, 260));
    board.style.gridTemplateColumns = 'repeat(' + g.cols + ', ' + w + 'px)';
  }

  function deal() {
    clearTimeout(settleTimer); hits = 0;
    g = M.createGame(level, { players: players });
    mode = 'play'; t0 = 0; elapsed = 0; focusIdx = 0;
    $('app').hidden = false; screens.show(null);
    $('pTime').hidden = players > 1; $('turn').hidden = players === 1;
    for (var p = 0; p < 4; p++) $('pP' + (p + 1)).hidden = p >= players || players === 1;
    var board = $('board'); board.innerHTML = '';
    g.cards.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'card'; b.setAttribute('data-i', i); b.tabIndex = i === 0 ? 0 : -1; b.style.setProperty('--d', (i % g.cols + Math.floor(i / g.cols)) * 22 + 'ms');
      b.innerHTML = '<span class="in"><span class="face back"></span><span class="face front">' + symbol(c.pair) + '</span></span>';
      b.addEventListener('click', function () { focusIdx = i; tap(i); });
      board.appendChild(b);
    });
    layout(); render();
    K.clip.start(drawMemory, { stepMs: 600, endText: function () { return $('overTitle').textContent || 'All pairs found!'; } }); clipSnap();
    K.announce((players > 1 ? players + ' players. Player 1 starts. ' : '') + g.pairs + ' pairs dealt.');
  }

  function render() {
    var nodes = $('board').children;
    g.cards.forEach(function (c, i) {
      var n = nodes[i];
      n.classList.toggle('up', c.state === 'up'); n.classList.toggle('matched', c.state === 'matched');
      n.setAttribute('aria-label', c.state === 'down' ? 'Card ' + (i + 1) + ', face down' : 'Card ' + (i + 1) + ', ' + SHAPES[c.pair % SHAPES.length][1] + (c.state === 'matched' ? ', matched' : ''));
      n.setAttribute('aria-disabled', String(c.state !== 'down'));
    });
    $('hMoves').textContent = g.moves;
    for (var p = 0; p < 4; p++) { $('hP' + (p + 1)).textContent = g.scores[p] || 0; $('pP' + (p + 1)).classList.toggle('on', players > 1 && g.turn === p); }
    $('turn').textContent = 'Player ' + (g.turn + 1) + "'s turn"; $('turn').style.color = PCOL[g.turn];
  }

  var hits = 0; // pairs found in a row
  function tap(i) {
    if (mode !== 'play') return;
    if (!t0) t0 = performance.now();
    var r = M.flip(g, i);
    if (!r.ok) return;
    K.sound.play('blip');
    render(); clipSnap();
    if (r.result === 'match') {
      hits++;
      g.cards.forEach(function (c, k) { if (c.pair === r.pair) { var p = K.fx.at($('board').children[k]); K.fx.burst(p.x, p.y, { n: 14 }); if (k === i) { if (hits > 1) K.fx.combo(hits, p.x, p.y); else K.fx.text(p.x, p.y, 'Match!', { color: '#c6ff3d' }); } } });
      K.sound.play('coin'); K.announce('Match! ' + SHAPES[r.pair % SHAPES.length][1] + (players > 1 ? '. Player ' + (g.turn + 1) + ' goes again.' : ''));
      if (r.over) setTimeout(finish, 450);
    } else if (r.result === 'miss') {
      hits = 0; K.sound.play('hit'); K.announce('No match.');
      settleTimer = setTimeout(function () { M.settle(g); render(); clipSnap(); if (players > 1) K.announce('Player ' + (g.turn + 1) + "'s turn"); }, K.reduceMotion ? 700 : 900);
    }
  }

  function finish() {
    mode = 'over'; tick();
    $('oMoves').textContent = g.moves; $('oTime').textContent = fmt(elapsed); $('oStreak').textContent = g.streak;
    $('rank').hidden = players === 1; $('finalWrap').hidden = players > 1;
    if (players > 1) {
      var w = M.winner(g), r = M.ranking(g), top = r.filter(function (x) { return x.place === 1; });
      $('overTitle').textContent = w === 'draw' ? (top.length === players ? "It's a draw!" : top.map(function (x) { return 'P' + (x.player + 1); }).join(' & ') + ' share the win!') : 'Player ' + (w + 1) + ' wins!';
      $('rank').innerHTML = r.map(function (x) { return '<li style="--pc:' + K.party.COLORS[x.player] + '"><span class="pos">' + x.place + '</span><b>Player ' + (x.player + 1) + '</b><span class="val">' + x.pairs + (x.pairs === 1 ? ' pair' : ' pairs') + '</span></li>'; }).join('');
      $('stars').textContent = ''; $('bestOver').textContent = ''; $('oTime').parentNode.hidden = true;
    } else {
      var sc = M.score(g, elapsed), st = M.stars(g), isBest = bests[level].submit(sc);
      $('overTitle').textContent = isBest ? 'New best!' : 'All pairs found!';
      $('finalScore').textContent = sc; $('finalUnit').textContent = 'points';
      $('stars').textContent = '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st); $('stars').setAttribute('aria-label', st + ' of 3 stars');
      $('bestOver').textContent = 'Best on ' + level + ': ' + bests[level].get(); $('oTime').parentNode.hidden = false;
    }
    K.sound.play('win'); K.announce($('overTitle').textContent);
    screens.show('over'); segSync();
  }

  function openMenu() { if (mode !== 'play') return; mode = 'menu'; screens.show('menu'); }
  function resume() { if (mode !== 'menu') return; mode = 'play'; screens.show(null); }
  function toTitle() { mode = 'title'; $('app').hidden = true; segSync(); screens.show('title'); }
  $('playBtn').addEventListener('click', deal); $('againBtn').addEventListener('click', deal); $('redealBtn').addEventListener('click', deal);
  $('menuBtn').addEventListener('click', openMenu); $('resumeBtn').addEventListener('click', resume);
  $('toTitleBtn').addEventListener('click', toTitle); $('toTitleBtn2').addEventListener('click', toTitle);
  K.onRestart(deal); K.muteButton();

  // keyboard: roving focus across the grid
  $('board').addEventListener('keydown', function (e) {
    if (!g) return;
    var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -g.cols, ArrowDown: g.cols }[e.key];
    if (d) {
      e.preventDefault();
      var n = focusIdx + d; if (n < 0 || n >= g.cards.length) return;
      var nodes = $('board').children; nodes[focusIdx].tabIndex = -1; focusIdx = n; nodes[n].tabIndex = 0; nodes[n].focus();
    }
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (mode === 'play') openMenu(); else if (mode === 'menu') resume(); } });
  window.addEventListener('resize', layout);
  timer = setInterval(tick, 250);
  segSync(); screens.show('title');
  window.GLDebug = {
    state: function () { return g ? { mode: mode, moves: g.moves, matched: g.matched, pairs: g.pairs, turn: g.turn, scores: g.scores.slice(), over: g.over } : { mode: mode }; },
    pairsOf: function () { return g ? g.cards.map(function (c) { return c.pair; }) : []; } // QA helper: lets tests play a full board
  };
  K.ready();
})();
