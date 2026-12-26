/* Chess: vs computer (3 levels) or 2 players on one device. DOM board on top of chess-rules.js. */
(function () {
  'use strict';
  var K = window.GLKit, C = window.ChessRules, $ = K.$;
  K.init('Checkmate Club');
  if (!C) { K.fail('Checkmate Club could not start.'); return; }

  // Piece drawings (2026-12-01): drawn as SVG so they look the same on every phone and computer
  // (font chess symbols differ per device and some phones show them as emoji).
  var PIECE_SVG = {
    p: '<path d="M22.5 9.5a4.6 4.6 0 0 0-3.7 7.4 7 7 0 0 0-2.9 5.7c0 2.3 1.1 4.3 2.8 5.6-3.6 1.3-6.2 5.4-6.2 10.8h20c0-5.4-2.6-9.5-6.2-10.8a7 7 0 0 0 2.8-5.6 7 7 0 0 0-2.9-5.7 4.6 4.6 0 0 0-3.7-7.4z"/>',
    r: '<path d="M11 37h23v-3.5H11zM13.5 33.5l1.5-3h15l1.5 3zM15 30.5V18h15v12.5z"/><path d="M12.5 18V12h4v2.5h3.5V12h5v2.5h3.5V12h4v6z" /><path class="ln" d="M14.5 18h16M15 30.5h15"/>',
    n: '<path d="M22 10c10.5 1 16.5 8 16 27H15c0-9 10-6.5 8-21"/><path d="M24 18c.4 2.9-5.5 7.4-8 9-3 2-2.8 4.3-5 4-1-.9 1.4-3 0-3-1 0 .2 1.2-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.9-1.9 2-3.5c-.7-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.8-2 2.5-3c1 0 1 3 1 3"/><circle class="eye" cx="12" cy="20.5" r="1.1"/>',
    b: '<path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-1.9 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/><path class="ln" d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5"/>',
    q: '<path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/><path class="ln" d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"/>',
    k: '<path class="ln" d="M22.5 11.6V6M20 8h5"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path class="ln" d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"/>'
  };
  // sticker faces (2026-12-22): two eyes per piece at [y, half distance, size]; the knight already has one
  var EYES = { n: '' };
  [['p', 15.5, 2, 1.15], ['r', 22.5, 3, 1.5], ['b', 24.2, 2.6, 1.2], ['q', 27.4, 4, 1.4], ['k', 26.6, 7.5, 1.5]].forEach(function (e) {
    EYES[e[0]] = [-1, 1].map(function (d) { var x = 22.5 + d * e[2]; return '<circle class="eye" cx="' + x + '" cy="' + e[1] + '" r="' + e[3] + '"/>'; }).join('');
  });
  function pieceHtml(t) { return '<svg class="pc" viewBox="0 0 45 45" aria-hidden="true">' + PIECE_SVG[t] + EYES[t] + '</svg>'; }
  // 2026-12-14 (#13): shared gradients for the pieces (ivory and ebony with a soft top light), defined once and
  // used by game.css as fill: url(#glPcW) / url(#glPcB). Vector, so pieces stay sharp on high-DPI screens.
  (function pieceGradients() {
    var d = document.createElement('div');
    d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
      '<linearGradient id="glPcW" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fff4fb"/><stop offset="1" stop-color="#ffc9e6"/></linearGradient>' +
      '<linearGradient id="glPcB" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#8b6bff"/><stop offset=".45" stop-color="#4a2fb0"/><stop offset="1" stop-color="#2a1670"/></linearGradient>' +
      '</defs></svg>';
    document.body.appendChild(d.firstChild);
  })();
  var NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  var opp = K.load('gl_chess_opp', 'ai'), level = K.load('gl_chess_level', 2), human = K.load('gl_chess_color', 'w');
  var g = null, mode = 'title', sel = null, targets = [], lastMove = null, flipped = false, aiTimer = null, pendingPromo = null, focusSq = 'e2', resigned = null;
  var screens = K.screens(['title', 'menu', 'promo', 'over']);
  var online = null, shownResultFor = null; // latest server snapshot while playing online (server is authoritative)
  function myColor() { return online ? online.match.colors[online.you.seat] : null; }

  function seg(attr, val) { Array.prototype.forEach.call(document.querySelectorAll('[' + attr + ']'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(val))); }); }
  function syncTitle() { seg('data-opp', opp); seg('data-level', level); seg('data-color', human); $('aiOpts').hidden = opp !== 'ai'; }
  [['data-opp', function (v) { opp = v; K.save('gl_chess_opp', v); }], ['data-level', function (v) { level = +v; K.save('gl_chess_level', level); }], ['data-color', function (v) { human = v; K.save('gl_chess_color', v); }]]
    .forEach(function (p) { Array.prototype.forEach.call(document.querySelectorAll('[' + p[0] + ']'), function (b) { b.addEventListener('click', function () { p[1](b.getAttribute(p[0])); syncTitle(); }); }); });

  var squares = {};
  function buildBoard() {
    var board = $('board'); board.innerHTML = '';
    for (var r = 7; r >= 0; r--) for (var f = 0; f < 8; f++) {
      var rr = flipped ? 7 - r : r, ff = flipped ? 7 - f : f, alg = String.fromCharCode(97 + ff) + (rr + 1);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sq ' + ((rr + ff) % 2 ? 'light' : 'dark');
      b.setAttribute('data-sq', alg); b.tabIndex = alg === focusSq ? 0 : -1;
      if (f === 0) b.setAttribute('data-rank', rr + 1);
      if (r === 0) b.setAttribute('data-file', String.fromCharCode(97 + ff));
      (function (a) { b.addEventListener('click', function () { focusSq = a; tap(a); }); })(alg);
      board.appendChild(b); squares[alg] = b;
    }
  }
  function aiTurn() { return !online && opp === 'ai' && g && !C.status(g).over && !resigned && g.turn !== human; }
  function render() {
    var st = C.status(g), kingInCheck = st.check ? findKing(g.turn) : null;
    Object.keys(squares).forEach(function (a) {
      var p = C.pieceAt(g, a), el = squares[a];
      var want = p || ''; if (el._p !== want) { el.innerHTML = p ? pieceHtml(p.toLowerCase()) : ''; el._p = want; }
      el.classList.toggle('w', !!p && C.color(p) === 'w'); el.classList.toggle('b', !!p && C.color(p) === 'b');
      el.classList.toggle('sel', sel === a);
      el.classList.toggle('tgt', targets.indexOf(a) >= 0); el.classList.toggle('cap', targets.indexOf(a) >= 0 && !!p);
      el.classList.toggle('last', !!lastMove && (lastMove.from === a || lastMove.to === a));
      el.classList.toggle('check', a === kingInCheck);
      el.setAttribute('aria-label', a + ': ' + (p ? (C.color(p) === 'w' ? 'white ' : 'black ') + NAMES[p.toLowerCase()] : 'empty') + (targets.indexOf(a) >= 0 ? ', legal move' : ''));
    });
    var moves = online ? online.match.moves : C.moveList(g), html = '';
    for (var i = 0; i < moves.length; i += 2) html += '<li><span>' + (i / 2 + 1) + '.</span> ' + moves[i] + (moves[i + 1] ? ' &nbsp;' + moves[i + 1] : '') + '</li>';
    $('moves').innerHTML = html || '<li class="muted">No moves yet</li>';
    $('moves').scrollTop = 1e6;
    var who = g.turn === 'w' ? 'White' : 'Black', txt;
    if (online) {
      var opName = (online.players.filter(function (p) { return p.seat !== online.you.seat; })[0] || {}).name || 'Opponent';
      if (online.status === 'finished') txt = GLMP.resultText();
      else txt = (g.turn === myColor() ? 'Your move' : opName + ' to move') + ' (you are ' + (myColor() === 'w' ? 'white' : 'black') + ')' + (st.check ? ' — check!' : '');
      if (online.status === 'playing' && online.match.drawOffer !== null) txt += online.match.drawOffer === online.you.seat ? ' · Draw offered' : ' · ' + opName + ' offers a draw';
    } else if (resigned) txt = (resigned === 'w' ? 'White' : 'Black') + ' resigned.';
    else if (st.over) txt = st.reason === 'checkmate' ? 'Checkmate! ' + (st.result === '1-0' ? 'White' : 'Black') + ' wins.' : 'Draw by ' + st.reason + '.';
    else txt = (aiTurn() ? 'Computer is thinking…' : who + ' to move') + (st.check ? ' — check!' : '');
    $('status').textContent = txt;
    $('undoBtn').disabled = !g.history.length || st.over || !!resigned || aiTurn();
    $('undoBtn').hidden = !!online; $('flipBtn').hidden = false;
    $('drawBtn').hidden = !online || online.status !== 'playing';
    if (online) {
      var offer = online.match.drawOffer;
      $('drawBtn').textContent = offer !== null && offer !== online.you.seat ? 'Accept draw' : 'Offer draw';
      $('drawBtn').disabled = offer === online.you.seat;
      $('resignBtn').disabled = online.status !== 'playing';
    } else $('resignBtn').disabled = false;
    $('oppOff').hidden = !online || online.status !== 'playing' || GLMP.opponentConnected();
  }

  // ---- online play: the board is drawn from the server's FEN; moves are requests the server validates
  function onlineMatch(room) {
    var newMatch = !online || online.matchNo !== room.matchNo;
    online = room; clearTimeout(aiTimer);
    g = C.fromFen(room.match.fen); lastMove = room.match.last; resigned = null;
    if (newMatch) { sel = null; targets = []; flipped = myColor() === 'b'; buildBoard(); }
    else if (g.turn !== myColor()) { sel = null; targets = []; }
    mode = 'play'; $('app').hidden = false; screens.show(null); render();
    if (newMatch) clipStart(); else clipSnap();
    if (newMatch) K.announce('Online game started. You play ' + (myColor() === 'w' ? 'white' : 'black') + '.');
    else if (room.match.moves.length) K.announce(room.match.moves[room.match.moves.length - 1].replace('#', ' checkmate').replace('+', ' check'));
    if (room.status === 'finished' && shownResultFor !== room.matchNo) {
      shownResultFor = room.matchNo; mode = 'over';
      $('overTitle').textContent = GLMP.resultText(); $('overMsg').textContent = room.match.moves.length + ' half-moves played.';
      $('againBtn').textContent = 'Back to the room'; $('toTitleBtn2').textContent = 'Leave online game';
      K.sound.play(room.result.winnerSeat === room.you.seat ? 'win' : room.result.winnerSeat === null ? 'pop' : 'lose');
      setTimeout(function () { screens.show('over'); }, 500);
    }
  }
  function startOnline() {
    GLMP.open({ gameId: 'chess', title: 'Checkmate Club', howTo: 'Colours swap every game. The server checks every move with the full rules, including draws.',
      onMatch: onlineMatch, onExit: function () { online = null; toTitle(); } });
  }
  function findKing(c) { var k = c === 'w' ? 'K' : 'k'; for (var a in squares) if (C.pieceAt(g, a) === k) return a; return null; }

  // video of the game for "Post on social media" / download (GLKit.clip), 2026-12-01
  var PIECE_IMG = {};
  (function () {
    ['w', 'b'].forEach(function (col) {
      Object.keys(PIECE_SVG).forEach(function (t) {
        var fill = col === 'w' ? '#fbf8f2' : '#2a2622', stroke = col === 'w' ? '#25201b' : '#0d0b09', ln = col === 'w' ? '#25201b' : '#d8cfc2';
        var body = PIECE_SVG[t].replace(/class="ln"/g, 'fill="none" stroke="' + ln + '"').replace(/class="eye"/g, 'fill="' + ln + '" stroke="' + ln + '"');
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>';
        var im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); PIECE_IMG[col + t] = im;
      });
    });
  })();
  function drawChess(c, st, x, y, size) {
    var fr = size * 0.03, s8 = (size - fr * 2) / 8, rows = st.fen.split('/');
    c.fillStyle = '#6b4a2f'; c.fillRect(x, y, size, size); c.fillStyle = '#2a1d14'; c.fillRect(x + fr * 0.4, y + fr * 0.4, size - fr * 0.8, size - fr * 0.8);
    for (var r = 0; r < 8; r++) {
      var f = 0;
      for (var k = 0; k < 8; k++) { var dx0 = st.flip ? 7 - k : k, dy0 = st.flip ? 7 - r : r; c.fillStyle = (r + k) % 2 ? '#a97a52' : '#ecd9b8'; c.fillRect(x + fr + dx0 * s8, y + fr + dy0 * s8, s8 + 0.5, s8 + 0.5); }
      for (var i = 0; i < rows[r].length; i++) {
        var ch = rows[r][i];
        if (/\d/.test(ch)) { f += +ch; continue; }
        var alg = String.fromCharCode(97 + f) + (8 - r), dx = st.flip ? 7 - f : f, dy = st.flip ? 7 - r : r;
        if (st.last && (st.last.from === alg || st.last.to === alg)) { c.fillStyle = 'rgba(205,210,60,.45)'; c.fillRect(x + fr + dx * s8, y + fr + dy * s8, s8, s8); }
        var im = PIECE_IMG[(ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase()];
        if (im && im.complete) c.drawImage(im, x + fr + dx * s8 + s8 * 0.07, y + fr + dy * s8 + s8 * 0.07, s8 * 0.86, s8 * 0.86);
        f++;
      }
    }
    if (st.last) [st.last.from].forEach(function (a) { var fx = a.charCodeAt(0) - 97, fy = 8 - +a[1], dx = st.flip ? 7 - fx : fx, dy = st.flip ? 7 - fy : fy; c.fillStyle = 'rgba(205,210,60,.45)'; c.fillRect(x + fr + dx * s8, y + fr + dy * s8, s8, s8); });
  }
  function clipStart() { K.clip.start(drawChess, { stepMs: 800, endText: function () { return $('overTitle').textContent || 'Final position'; } }); clipSnap(); }
  function clipSnap() { K.clip.snap({ fen: C.toFen(g).split(' ')[0], last: lastMove, flip: flipped }); }
  function newGame() {
    clearTimeout(aiTimer); g = C.newGame(); sel = null; targets = []; lastMove = null; resigned = null;
    flipped = opp === 'ai' && human === 'b'; buildBoard();
    mode = 'play'; $('app').hidden = false; screens.show(null); render(); clipStart();
    K.announce(opp === 'ai' ? 'New game. You play ' + (human === 'w' ? 'white' : 'black') + '.' : 'New game. White to move.');
    if (aiTurn()) scheduleAI();
  }
  function scheduleAI() { aiTimer = setTimeout(function () { if (!aiTurn() || mode !== 'play') return; var m = C.aiMove(g, level); if (m) play(m); }, 350); }

  function tap(a) {
    if (mode !== 'play' || aiTurn() || C.status(g).over || resigned) return;
    var p = C.pieceAt(g, a);
    if (sel && targets.indexOf(a) >= 0) {
      var piece = C.pieceAt(g, sel), lastRank = g.turn === 'w' ? '8' : '1';
      if (piece.toLowerCase() === 'p' && a[1] === lastRank) { pendingPromo = { from: sel, to: a }; mode = 'promo'; screens.show('promo'); return; }
      play({ from: sel, to: a }); return;
    }
    var mine = online ? (online.status === 'playing' && g.turn === myColor()) : (opp === 'local' || g.turn === human);
    if (p && C.color(p) === g.turn && mine) {
      sel = a; targets = C.legalMoves(g, C.sq(a)).map(function (m) { return C.name(m.to); }).filter(function (v, i, arr) { return arr.indexOf(v) === i; });
      K.sound.play('blip');
      if (!targets.length) K.announce('That piece has no legal moves.');
    } else { sel = null; targets = []; }
    render();
  }
  function play(m) {
    if (online) {
      sel = null; targets = []; render();
      GLMP.act({ type: 'move', from: m.from, to: m.to, promotion: m.promotion }).then(function (r) { if (!r.ok) K.announce(r.message || 'Move not accepted.'); else K.sound.play('place'); });
      return;
    }
    var r = C.move(g, m);
    if (!r.ok) { K.announce('Illegal move.'); return; }
    sel = null; targets = []; lastMove = { from: r.move.from, to: r.move.to };
    K.sound.play('place');
    if (r.move.captured) { K.sound.play('hit'); var q = document.querySelector('[data-sq="' + r.move.to + '"]'); if (q) { var p = K.fx.at(q); K.fx.burst(p.x, p.y, { n: 16, color: '#ff8a3d' }); K.fx.shake(0.5); } }
    render(); clipSnap();
    var st = C.status(g);
    K.announce(r.move.san.replace('#', ' checkmate').replace('+', ' check') + '.');
    if (st.over) return endGame();
    if (st.check) { K.sound.play('power'); K.cheer('Check!', { quiet: true }); }
    if (aiTurn()) scheduleAI();
  }
  function endGame() {
    var st = C.status(g);
    mode = 'over';
    var title;
    if (resigned) title = (resigned === 'w' ? 'Black' : 'White') + ' wins by resignation';
    else if (st.reason === 'checkmate') title = (st.result === '1-0' ? 'White' : 'Black') + ' wins by checkmate';
    else title = 'Draw: ' + st.reason;
    $('overTitle').textContent = title;
    $('overMsg').textContent = C.moveList(g).length + ' half-moves played.';
    var youWon = opp === 'ai' && ((resigned && resigned !== human) || (st.result === '1-0' && human === 'w') || (st.result === '0-1' && human === 'b'));
    K.sound.play(youWon || opp === 'local' ? 'win' : 'lose');
    K.announce(title);
    setTimeout(function () { if (mode === 'over') screens.show('over'); }, 600);
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-promo]'), function (b) {
    b.addEventListener('click', function () { var m = pendingPromo; pendingPromo = null; mode = 'play'; screens.show(null); if (m) { m.promotion = b.getAttribute('data-promo'); play(m); } });
  });
  $('undoBtn').addEventListener('click', function () {
    if (!g.history.length) return;
    C.undo(g); if (opp === 'ai' && g.turn !== human && g.history.length) C.undo(g);
    var h = g.history[g.history.length - 1]; lastMove = h ? { from: h.rec.from, to: h.rec.to } : null;
    sel = null; targets = []; render(); clipSnap();
  });
  $('flipBtn').addEventListener('click', function () { flipped = !flipped; buildBoard(); render(); });
  $('drawBtn').addEventListener('click', function () {
    if (!online) return;
    var offer = online.match.drawOffer;
    GLMP.act({ type: offer !== null && offer !== online.you.seat ? 'accept-draw' : 'offer-draw' }).then(function (r) { if (!r.ok) K.announce(r.message || 'Not accepted.'); });
  });
  $('resignBtn').addEventListener('click', function () {
    if (online) { if (online.status === 'playing') GLMP.act({ type: 'resign' }); return; }
    if (mode !== 'play' || C.status(g).over) return; resigned = opp === 'ai' ? human : g.turn; render(); endGame(); });
  $('playBtn').addEventListener('click', function () { online = null; newGame(); });
  $('againBtn').addEventListener('click', function () { if (online) { GLMP.showLobby(); return; } newGame(); });
  $('newBtn').addEventListener('click', function () { if (online) { mode = 'play'; screens.show(null); return; } newGame(); });
  $('onlineBtn').addEventListener('click', startOnline);
  if (window.GLMP) GLMP.wireButton($('onlineBtn'), 'chess', function () { if (GLMP.inviteCode()) startOnline(); });
  $('menuBtn').addEventListener('click', function () {
    if (mode !== 'play') return;
    mode = 'menu'; clearTimeout(aiTimer);
    $('newBtn').textContent = online ? 'Back to the game' : 'Restart game';
    $('toTitleBtn').textContent = online ? 'Leave online game' : 'Change opponent';
    screens.show('menu');
  });
  $('resumeBtn').addEventListener('click', function () { mode = 'play'; screens.show(null); if (aiTurn()) scheduleAI(); });
  function toTitle() { clearTimeout(aiTimer); mode = 'title'; $('app').hidden = true; $('againBtn').textContent = 'New game'; $('toTitleBtn2').textContent = 'Change opponent'; syncTitle(); screens.show('title'); }
  function leaveOrTitle() { if (online) { online = null; GLMP.exit(); return; } toTitle(); }
  $('toTitleBtn').addEventListener('click', leaveOrTitle); $('toTitleBtn2').addEventListener('click', leaveOrTitle);
  $('reviewBtn').addEventListener('click', function () { screens.show(null); });
  K.onRestart(function () { if (!online) newGame(); }); K.muteButton();

  // keyboard: arrows move focus across squares (respecting flip), Enter/Space selects
  $('board').addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d) return;
    e.preventDefault();
    var f = focusSq.charCodeAt(0) - 97, r = +focusSq[1] - 1, s = flipped ? -1 : 1;
    f += d[0] * s; r += d[1] * s;
    if (f < 0 || f > 7 || r < 0 || r > 7) return;
    squares[focusSq].tabIndex = -1; focusSq = String.fromCharCode(97 + f) + (r + 1); squares[focusSq].tabIndex = 0; squares[focusSq].focus();
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mode === 'play') $('menuBtn').click(); });

  syncTitle(); screens.show('title');
  window.GLDebug = { state: function () { return g ? { mode: mode, fen: C.toFen(g), turn: g.turn, moves: online ? online.match.moves : C.moveList(g), status: C.status(g), opp: online ? 'online' : opp, human: online ? myColor() : human, roomStatus: online ? online.status : null, result: online ? online.result : null } : { mode: mode }; } };
  K.ready();
})();
