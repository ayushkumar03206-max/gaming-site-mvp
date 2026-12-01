/* Wayblocker (formerly Pathforge) UI. Rules and AI live in pathforge-core.js (also used by the multiplayer server).
 * Modes: vs AI (easy/normal/hard/expert), 2 players on one device, online (via GLMP, server-authoritative).
 * Every finished match keeps ONE replay for this browser tab (sessionStorage): watch it, download it as a video
 * or as a replay file. Closing the tab removes it. */
(function () {
  'use strict';
  var K = window.GLKit, Core = window.PathforgeCore, $ = function (id) { return document.getElementById(id); };
  var NAME = 'Wayblocker';
  if (K) K.init(NAME);
  function post(m) { try { if (window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* ignore */ } }
  if (!Core || !K) { post({ type: 'gl:error', message: 'Game files are missing.' }); return; }

  // ------------------------------------------------------------------ settings + records (kept from Pathforge)
  var STORE = 'gl_pathforge_v1', REPLAY_KEY = 'gl_wayblocker_replay';
  var data = K.load(STORE, {}) || {};
  data.settings = data.settings || { opp: 'normal', size: 7 };
  if (['easy', 'normal', 'hard', 'expert', 'human'].indexOf(data.settings.opp) < 0) data.settings.opp = 'normal';
  data.record = data.record || {};
  function save() { K.save(STORE, data); }
  // optional on-device profile (no login, never sent anywhere): name + social handles for shared videos
  data.profile = data.profile || { name: '', ig: '', sc: '', yt: '' };
  function cleanHandle(v) { v = String(v || '').trim().replace(/^https?:\/\/[^/]+\//, '').replace(/[^\w.@-]/g, ''); return v && v[0] !== '@' ? '@' + v : v; }
  [['pfName', 'name'], ['pfIg', 'ig'], ['pfSc', 'sc'], ['pfYt', 'yt']].forEach(function (f) {
    var el = document.getElementById(f[0]); if (!el) return;
    el.value = data.profile[f[1]] || '';
    el.addEventListener('change', function () {
      data.profile[f[1]] = f[1] === 'name' ? el.value.trim().slice(0, 20) : cleanHandle(el.value);
      el.value = data.profile[f[1]]; save(); videoCache = null;
      document.getElementById('pfSaved').textContent = 'Saved on this device.';
    });
  });
  function byline() { var pf = data.profile; return pf.ig || pf.yt || pf.sc || pf.name || ''; }
  var LEVEL_NAME = { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' };

  // ------------------------------------------------------------------ state
  var state = null, history = [], actions = [], forge = false, hint = false, cursor = -1, busy = false, aiTimer = null;
  var mode = 'menu';             // menu | play | over | replay
  var match = { kind: 'ai', level: 'normal', names: ['You', 'AI'] };  // kind: ai | local | online
  var online = null, myColor = 0, sending = false, clockOffset = 0, startTimer = null;
  var cells = [], prevStock = null, freshBlock = -1, moveLock = 0, lastReplay = null, rp = null, resultFrom = null;
  var board = $('board');

  function isAI() { return match.kind === 'ai'; }
  function isOnline() { return match.kind === 'online'; }
  function humanTurn() {
    if (!state || mode !== 'play' || state.winner !== null || busy) return false;
    if (isAI()) return state.turn === 0;
    // server clock, not this device's: phones and PCs are often a few minutes off
    if (isOnline()) return online && online.status === 'playing' && state.turn === myColor && !sending && Date.now() + clockOffset >= (online.startsAt || 0);
    return true;
  }
  function activeMatch() { return mode === 'play' && state && state.winner === null && (actions.length > 0 || isOnline()); }
  function colorName(p) { return p === 0 ? 'Cyan' : 'Magenta'; }

  // ------------------------------------------------------------------ menu
  function syncMenu() {
    document.querySelectorAll('[data-opp]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.opp === data.settings.opp)); });
    document.querySelectorAll('[data-size]').forEach(function (b) { b.setAttribute('aria-checked', String(+b.dataset.size === data.settings.size)); });
    var r = data.record, parts = [];
    ['easy', 'normal', 'hard', 'expert'].forEach(function (k) { if (r[k]) parts.push(LEVEL_NAME[k] + ' ' + r[k].w + 'W/' + r[k].l + 'L'); });
    $('record').textContent = parts.length ? 'Your record vs AI · ' + parts.join(' · ') : '';
    lastReplay = loadReplay();
    $('lastReplay').hidden = !lastReplay;
  }
  document.querySelectorAll('[data-opp]').forEach(function (b) { b.addEventListener('click', function () { data.settings.opp = b.dataset.opp; save(); syncMenu(); }); });
  document.querySelectorAll('[data-size]').forEach(function (b) { b.addEventListener('click', function () { data.settings.size = +b.dataset.size; save(); syncMenu(); }); });

  function showMenu() {
    clearTimeout(aiTimer); stopReplay(); busy = false; mode = 'menu'; online = null; match.kind = 'ai';
    ['result', 'confirmLeave'].forEach(function (id) { $(id).hidden = true; });
    $('game').hidden = true; $('menu').hidden = false; $('oppOff').hidden = true;
    syncMenu(); try { $('start').focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ layout (PF-01 / PF-02)
  function layout() {
    if (!state) return;
    var n = state.size, wrap = $('boardWrap');
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var bw = Math.max(200, Math.floor(Math.min(w, h)));
    var pad = Math.round(Math.max(6, Math.min(14, bw * 0.024)));
    var gap = Math.round(Math.max(7, Math.min(16, bw * 0.027))); // walls sit in these channels, so they must be clearly visible
    var cell = Math.floor((bw - 2 * pad - (n - 1) * gap) / n);
    bw = cell * n + gap * (n - 1) + 2 * pad;
    var root = document.documentElement.style;
    root.setProperty('--n', n); root.setProperty('--cell', cell + 'px'); root.setProperty('--gap', gap + 'px');
    root.setProperty('--pad', pad + 'px'); root.setProperty('--bw', bw + 'px');
    layout.cell = cell; layout.gap = gap;
    placePawns(viewState());
  }
  if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe($('boardWrap'));
  window.addEventListener('resize', layout);

  function cellXY(i, n) { var step = layout.cell + layout.gap; return [(i % n) * step, Math.floor(i / n) * step]; }
  function placePawns(s) {
    if (!s || !layout.cell) return;
    for (var p = 0; p < 2; p++) {
      var xy = cellXY(s.pawns[p], s.size), el = $('pawn' + p);
      el.style.transform = 'translate(' + xy[0] + 'px,' + xy[1] + 'px)';
      el.classList.toggle('active', mode === 'play' && s.winner === null && s.turn === p);
      el.classList.toggle('win', s.winner === p);
    }
  }

  // ------------------------------------------------------------------ board + render
  function buildBoard(n) {
    var wrap = $('cells'); wrap.innerHTML = ''; cells = [];
    for (var i = 0; i < n * n; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.dataset.i = i; b.setAttribute('role', 'gridcell'); b.tabIndex = -1;
      wrap.appendChild(b); cells.push(b);
    }
    prevStock = null;
  }
  function viewState() { return mode === 'replay' && rp ? rp.states[rp.idx] : state; }

  function owner(v) { return v === 2 ? 1 : 0; } // walls store owner+1
  var wallO = 'h', wallSlot = -1, freshWall = '', lastPointer = 'mouse';
  var erasing = false, eraseT = null;   // eraser tool: the wall it would remove ({o, at}) or null
  /** Pixel box of a wall (orientation o, slot k) inside the board's inner area: centred on the grid point
   *  between four cells, two cells long, lying in the gap between rows (h) or columns (v). */
  function wallBox(o, k, n) {
    var m = n - 1, r = Math.floor(k / m), c = k % m, step = layout.cell + layout.gap;
    var th = Math.max(5, Math.round(layout.gap * 0.62)), len = 2 * layout.cell + layout.gap - 6; // thinner than the channel: it never covers a cell
    var cx = (c + 1) * step - layout.gap / 2, cy = (r + 1) * step - layout.gap / 2;
    return o === 'h' ? { x: cx - len / 2, y: cy - th / 2, w: len, h: th } : { x: cx - th / 2, y: cy - len / 2, w: th, h: len };
  }
  function wallHtml(o, k, n, cls) {
    var b = wallBox(o, k, n);
    return '<span class="wall ' + o + ' ' + cls + '" style="left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px"></span>';
  }
  function renderWalls(s) {
    if (!layout.cell) return;
    var n = s.size, m = n - 1, html = '';
    for (var k = 0; k < m * m; k++) {
      var doomH = erasing && eraseT && eraseT.o === 'h' && eraseT.at === k, doomV = erasing && eraseT && eraseT.o === 'v' && eraseT.at === k;
      if (s.hw[k]) html += wallHtml('h', k, n, 'w' + owner(s.hw[k]) + (freshWall === 'h' + k ? ' fresh' : '') + (doomH ? ' doomed' : ''));
      if (s.vw[k]) html += wallHtml('v', k, n, 'w' + owner(s.vw[k]) + (freshWall === 'v' + k ? ' fresh' : '') + (doomV ? ' doomed' : ''));
    }
    if (forge && !erasing && wallSlot >= 0 && humanTurn()) {
      var ok = Core.canWall(state, wallO, wallSlot);
      html += wallHtml(wallO, wallSlot, n, 'preview w' + state.turn + (ok ? ' ok' : ' bad'));
    }
    var key = html + '|' + layout.cell + '|' + layout.gap;
    var layer = $('walls');
    if (layer._key !== key) { layer.innerHTML = html; layer._key = key; }
  }
  function wallCount(s) { var c = 0; for (var k = 0; k < s.hw.length; k++) { if (s.hw[k]) c++; if (s.vw[k]) c++; } return c; }

  function render() {
    var s = viewState(); if (!s) return;
    var n = s.size, me = humanTurn() ? state.turn : -1;
    var targets = me >= 0 && !forge ? Core.moveTargets(s) : [];
    var path = hint && me >= 0 && !forge ? Core.bfs(s, s.turn).path : [];
    for (var i = 0; i < cells.length; i++) {
      var el = cells[i], r = Math.floor(i / n), col = i % n, cls = 'cell';
      if (r === s.goals[0]) cls += ' goal0';
      if (r === s.goals[1]) cls += ' goal1';
      if (s.sparks[i]) cls += ' spark';
      if (targets.indexOf(i) >= 0) cls += ' target';
      if (path.indexOf(i) >= 0) cls += ' path';
      if (el.className !== cls) el.className = cls;
      var label = 'Row ' + (r + 1) + ', column ' + (col + 1) + (s.sparks[i] ? ', spark' : '');
      if (s.pawns[0] === i) label += ', cyan runner';
      if (s.pawns[1] === i) label += ', magenta runner';
      el.setAttribute('aria-label', label);
    }
    board.classList.toggle('forge', forge && !erasing);
    board.classList.toggle('erasing', forge && erasing);
    board.classList.toggle('replaying', mode === 'replay');
    var mine = isOnline() ? myColor : (state ? state.turn : 0);
    document.documentElement.style.setProperty('--mine', mine === 1 ? 'var(--c1)' : 'var(--c0)');
    placePawns(s); renderWalls(s);
    // HUD: exact counters (the number is the number of blockers that player can still place)
    for (var p = 0; p < 2; p++) {
      var side = $('hud' + p), st = side.querySelector('.stock');
      side.classList.toggle('active', s.turn === p && s.winner === null && mode !== 'over');
      st.querySelector('.n').textContent = String(s.stock[p]);
      st.setAttribute('aria-label', s.stock[p] + (s.stock[p] === 1 ? ' wall' : ' walls') + ' available');
      var er = s.erasers ? s.erasers[p] : 0, ers = side.querySelector('.ers');
      ers.querySelector('.n').textContent = String(er); ers.setAttribute('aria-label', er + (er === 1 ? ' eraser' : ' erasers') + ' available');
      if (prevStock && prevStock[p] !== s.stock[p]) {
        st.classList.remove('bump', 'drop'); void st.offsetWidth; st.classList.add(s.stock[p] > prevStock[p] ? 'bump' : 'drop');
      }
    }
    prevStock = s.stock.slice();
    var t = $('turn');
    t.classList.toggle('over', s.winner !== null);
    if (mode === 'replay') t.textContent = 'Replay';
    else if (s.winner !== null) t.textContent = s.winner === 'draw' ? 'Draw' : 'Game over';
    else if (isAI()) t.textContent = s.turn === 0 ? 'Your turn' : 'AI thinking…';
    else if (isOnline()) t.textContent = online && online.status !== 'playing' ? 'Waiting…' : s.turn === myColor ? 'Your turn' : "Opponent's turn";
    else t.textContent = colorName(s.turn) + ' to play';
    // controls (PF-04: everything that can't be used now is disabled)
    // tray: the walls and erasers of the player whose turn it is (online: always yours)
    var tp = isOnline() ? myColor : s.turn, ht = humanTurn() && mode === 'play';
    var nw = s.stock[tp], ne = s.erasers ? s.erasers[tp] : 0;
    // ONE shared wall count: the two pieces are the same walls, just turned (7 in total on 7x7, not 7 + 7)
    $('wallsLeft').textContent = nw; $('wallsWord').textContent = nw === 1 ? 'wall left' : 'walls left';
    $('erasersLeft').textContent = ne; $('erasersWord').textContent = ne === 1 ? 'eraser' : 'erasers';
    $('pieceH').disabled = !ht || nw <= 0; $('pieceV').disabled = !ht || nw <= 0;
    // the eraser looks ready from the start; with no wall on the board yet it only explains when it can be used
    var noWalls = wallCount(s) === 0;
    $('pieceE').disabled = !ht || ne <= 0;
    $('pieceE').classList.toggle('waiting', noWalls);
    $('pieceH').setAttribute('aria-pressed', String(forge && !erasing && wallO === 'h'));
    $('pieceV').setAttribute('aria-pressed', String(forge && !erasing && wallO === 'v'));
    $('pieceE').setAttribute('aria-pressed', String(forge && erasing));
    $('pieceH').setAttribute('aria-label', 'Horizontal wall, ' + nw + ' left'); $('pieceV').setAttribute('aria-label', 'Vertical wall, ' + nw + ' left');
    $('pieceE').setAttribute('aria-label', 'Eraser, ' + ne + ' left' + (noWalls ? '. Usable once a wall is on the board' : ''));
    $('pieceE').title = noWalls ? 'Erases any wall once one is on the board' : 'Drag onto any wall to erase it';
    $('trayTip').textContent = !ht ? '' : forge ? (erasing ? 'Tap a wall to erase it · Esc cancels' : 'Tap between cells · Esc cancels') : (K.isTouch ? 'Drag onto the board, or tap' : 'Drag onto the board');
    $('tray').hidden = mode === 'replay';
    $('hint').disabled = !humanTurn();
    $('hint').setAttribute('aria-pressed', String(hint && humanTurn()));
    $('undo').disabled = !canUndo();
  }
  function say(t) { $('msg').textContent = t || ''; }

  function effects(before, after, a) {
    if (!a || !layout.cell) return;
    if (a.type === 'move' && before.sparks[a.to] && !after.sparks[a.to]) {
      var xy = cellXY(a.to, after.size), fx = document.createElement('span');
      fx.className = 'burst plus'; fx.style.transform = 'translate(' + xy[0] + 'px,' + xy[1] + 'px)';
      $('fx').appendChild(fx); setTimeout(function () { fx.remove(); }, 900);
      K.sound.play('coin');
    } else if (a.type === 'block') { var fk = a.o + a.at; freshWall = fk; K.sound.play('place'); setTimeout(function () { if (freshWall === fk) freshWall = ''; }, 600); }
    else if (a.type === 'erase') K.sound.play('pop');
    else if (a.type === 'move') K.sound.play('blip');
  }

  // ------------------------------------------------------------------ game flow
  function newGame() {
    clearTimeout(aiTimer); stopReplay();
    var opp = data.settings.opp;
    match = opp === 'human' ? { kind: 'local', names: ['Cyan', 'Magenta'] } : { kind: 'ai', level: opp, names: ['You', 'AI · ' + LEVEL_NAME[opp]] };
    startWith(Core.createState({ size: data.settings.size }));
    say(isAI() ? 'Your move. Reach the top row.' : 'Cyan starts (WASD). Magenta uses the arrow keys.');
  }
  function startWith(s) {
    state = s; history = []; actions = []; forge = false; erasing = false; eraseT = null; hint = false; cursor = -1; busy = false; freshBlock = -1; freshWall = ''; wallSlot = -1;
    mode = 'play';
    ['menu', 'result', 'confirmLeave'].forEach(function (id) { $(id).hidden = true; });
    $('game').hidden = false; $('controls').hidden = false; $('replayBar').hidden = true;
    setNames(match.names);
    buildBoard(s.size); layout(); render(); focusBoard();
  }
  function setNames(names) { $('hud0').querySelector('.who').textContent = names[0]; $('hud1').querySelector('.who').textContent = names[1]; }
  function focusBoard() { try { board.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }

  function act(a) {
    if (!humanTurn() && !(isAI() && state.turn === 1 && busy === 'ai')) return false;
    if (isOnline()) return sendOnline(a);
    if (!Core.isLegal(state, a)) return false;
    var before = state;
    history.push({ state: state, n: actions.length });
    state = Core.apply(state, a); actions.push(a);
    forge = false; erasing = false; eraseT = null; cursor = -1;
    effects(before, state, a);
    if (a.type === 'erase') say(colorName(before.turn) + ' erased a wall. ' + state.erasers[before.turn] + (state.erasers[before.turn] === 1 ? ' eraser' : ' erasers') + ' left.');
    if (a.type === 'move' && before.sparks[a.to]) say(state.sparks[a.to] ? colorName(before.turn) + ' already has all ' + state.maxWalls + ' walls, so the spark stays.' : colorName(before.turn) + ' grabbed a spark: +1 wall!');
    render();
    if (state.winner !== null) { finish(); return true; }
    var acts = Core.legalActions(state);
    if (acts.length === 1 && acts[0].type === 'pass') { say(colorName(state.turn) + ' has no legal action. Turn passes.'); state = Core.apply(state, acts[0]); actions.push(acts[0]); render(); }
    if (state.winner !== null) { finish(); return true; }
    if (isAI() && state.turn === 1) aiTurn();
    else if (match.kind === 'local' && a.type !== 'erase' && !(a.type === 'move' && before.sparks[a.to])) say(colorName(state.turn) + ' to play (' + (state.turn === 0 ? 'WASD' : 'arrow keys') + ').');
    return true;
  }

  function aiTurn() {
    busy = 'ai'; render();
    aiTimer = setTimeout(function () {
      if (mode !== 'play' || state.winner !== null) { busy = false; return; }
      var a = Core.chooseAction(state, match.level);
      act(a); busy = false; render();
      if (state.winner === null && mode === 'play') say(a.type === 'block' ? 'AI placed a wall. Your move.' : a.type === 'erase' ? 'AI erased a wall. Your move.' : 'Your move.');
    }, 380);
  }

  function canUndo() { return !isOnline() && mode === 'play' && state && state.winner === null && history.length > 0 && !busy; }
  function undo() {
    if (!canUndo()) return;
    clearTimeout(aiTimer);
    var h = history.pop();
    while (isAI() && h.state.turn !== 0 && history.length) h = history.pop();
    state = h.state; actions.length = h.n; forge = false; erasing = false; eraseT = null; cursor = -1; freshBlock = -1; freshWall = ''; wallSlot = -1;
    render(); say('Move undone.'); focusBoard();
  }

  /** Pick a tool from the tray: 'h' / 'v' wall, 'e' eraser, null = none. Picking the active tool again puts it down. */
  function pickTool(t, keep) {
    if (!humanTurn()) return;
    var cur = !forge ? null : erasing ? 'e' : wallO;
    if (t === cur && !keep) t = null;
    if (t === 'e') {
      if (!state.erasers || state.erasers[state.turn] <= 0) { say('No erasers left (2 per match).'); return; }
      if (!wallCount(state)) { say('Eraser: removes any wall, yours or your rival\'s. There are no walls on the board yet, so save it for later.'); return; }
      forge = true; erasing = true; eraseT = null;
      if (wallSlot < 0) wallSlot = 0;
      say(K.isTouch ? 'Eraser: tap a wall to aim, tap again to erase it. Any wall, yours or your rival\'s.' : 'Eraser: click any wall (yours or your rival\'s) to remove it.');
      render(); return;
    }
    erasing = false; eraseT = null;
    if (t === null) { forge = false; wallSlot = -1; say(''); render(); return; }
    wallO = t;
    if (!forge) toggleForge(true); else render();
  }
  function toggleForge(on) {
    if (!humanTurn()) return;
    if (on === undefined) on = !forge;
    erasing = false; eraseT = null;
    if (on && state.stock[state.turn] <= 0) { say('No walls left. Step on a ✦ spark to earn one back.'); return; }
    forge = on;
    if (forge) {                                    // start the preview next to the rival
      var n = state.size, m = n - 1, rv = state.pawns[1 - state.turn];
      wallSlot = Math.min(m - 1, Math.max(0, Math.floor(rv / n) - (state.turn === 0 ? 0 : 1))) * m + Math.min(m - 1, rv % n);
    } else wallSlot = -1;
    say(forge ? (K.isTouch ? 'Wall: tap between cells to aim, tap again to place. A wall covers two cells.' : 'Wall: point between cells and click to place. A wall covers two cells. R turns it.') : '');
    render();
  }
  function rotateWall() { wallO = wallO === 'h' ? 'v' : 'h'; render(); say(wallO === 'h' ? 'Horizontal wall: stops moves up and down.' : 'Vertical wall: stops moves left and right.'); }
  /** The grid point (wall slot) nearest to a point on screen. */
  function slotFromPoint(x, y) {
    var rect = $('cells').getBoundingClientRect(), step = layout.cell + layout.gap, m = state.size - 1;
    var c = Math.round((x - rect.left + layout.gap / 2) / step) - 1, r = Math.round((y - rect.top + layout.gap / 2) / step) - 1;
    return Math.max(0, Math.min(m - 1, r)) * m + Math.max(0, Math.min(m - 1, c));
  }
  function whyNotWall(o, k) {
    var m = state.size - 1, r = Math.floor(k / m), c = k % m, hw = state.hw, vw = state.vw;
    if (hw[k] || vw[k] || (o === 'h' && ((c > 0 && hw[k - 1]) || (c < m - 1 && hw[k + 1]))) || (o === 'v' && ((r > 0 && vw[k - m]) || (r < m - 1 && vw[k + m])))) return 'Walls cannot overlap or cross.';
    return 'Not allowed: that wall would seal off a route to a goal.';
  }
  /** The placed wall nearest to a point on screen (within about one cell), or null. */
  function wallFromPoint(x, y) {
    var rect = $('cells').getBoundingClientRect(), n = state.size, best = null, bd = Infinity, lim = (layout.cell + layout.gap) * 0.9;
    for (var k = 0; k < state.hw.length; k++) for (var oi = 0; oi < 2; oi++) {
      var o = oi ? 'v' : 'h'; if (!(oi ? state.vw : state.hw)[k]) continue;
      var b = wallBox(o, k, n), cx = rect.left + b.x + b.w / 2, cy = rect.top + b.y + b.h / 2;
      // distance to the wall's segment, not just its centre
      var dx = Math.max(Math.abs(x - cx) - b.w / 2, 0), dy = Math.max(Math.abs(y - cy) - b.h / 2, 0), d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; best = { o: o, at: k }; }
    }
    return bd <= lim ? best : null;
  }
  /** Keyboard eraser aim: the wall at the current grid point (horizontal first, then vertical). */
  function wallAtSlot(k, prefer) {
    if (k < 0) return null;
    var hs = state.hw[k] ? { o: 'h', at: k } : null, vs = state.vw[k] ? { o: 'v', at: k } : null;
    return prefer === 'v' ? vs || hs : hs || vs;
  }
  function eraseWall(t) {
    if (!t) { say('Aim at a wall to erase it.'); return; }
    if (!act({ type: 'erase', o: t.o, at: t.at })) say('That wall cannot be erased now.');
  }
  function placeWall() {
    if (wallSlot < 0) return;
    if (!act({ type: 'block', o: wallO, at: wallSlot })) say(whyNotWall(wallO, wallSlot));
  }

  // ------------------------------------------------------------------ end of match (PF-04) + replay record
  function finish() {
    mode = 'over'; forge = false; hint = false; busy = false;
    var w = state.winner, title = $('result-title'), text = $('result-text');
    title.className = '';
    if (w === 'draw') { title.textContent = 'Draw'; text.textContent = 'The turn limit was reached.'; }
    else if (isAI()) {
      var k = match.level, rec = data.record[k] = data.record[k] || { w: 0, l: 0 };
      if (w === 0) { rec.w++; title.textContent = 'You win!'; title.className = 'win'; text.textContent = 'You beat the ' + LEVEL_NAME[k] + ' AI. Record: ' + rec.w + 'W / ' + rec.l + 'L.'; }
      else { rec.l++; title.textContent = 'AI wins'; title.className = 'lose'; text.textContent = 'Tip: save blockers for when the AI is close to its goal. Record: ' + rec.w + 'W / ' + rec.l + 'L.'; }
      save();
    } else if (isOnline()) {
      var you = w === myColor;
      title.textContent = you ? 'You win!' : 'You lose'; title.className = you ? 'win' : 'lose';
      text.textContent = GLMP.resultText() || (colorName(w) + ' reached the goal.');
    } else {
      title.textContent = colorName(w) + ' wins!'; title.className = w === 0 ? 'win' : 'lose';
      text.textContent = 'Swap seats and go again?';
    }
    say(w === 'draw' ? 'Game over: draw.' : 'Game over: ' + colorName(w) + ' reached the goal.');
    K.sound.play(w === 'draw' ? 'pop' : (isAI() && w === 1) || (isOnline() && w !== myColor) ? 'lose' : 'win');
    keepReplay();
    $('again').textContent = isOnline() ? 'Back to the room' : 'Play again';
    $('result-menu').textContent = isOnline() ? 'Leave online play' : 'Back to menu';
    render();
    setTimeout(function () { if (mode === 'over') showResult(); }, 650);
  }
  function showResult() { $('result').hidden = false; $('dlStatus').textContent = ''; $('shareLinks').hidden = true; $('shareVideo').textContent = 'Share video · Instagram, YouTube, Snapchat'; try { $('again').focus(); } catch (e) { /* ignore */ } }

  function keepReplay() {
    lastReplay = {
      format: 'wayblocker-replay', v: 4, rules: 'walls+erasers', walls: state.maxWalls, size: state.size, kind: match.kind, level: match.level || null,
      names: match.names.slice(), actions: actions.slice(), winner: state.winner, ply: state.ply, date: new Date().toISOString()
    };
    try { sessionStorage.setItem(REPLAY_KEY, JSON.stringify(lastReplay)); } catch (e) { /* replay still works for this page */ }
  }
  function loadReplay() { try { return validReplay(JSON.parse(sessionStorage.getItem(REPLAY_KEY) || 'null')); } catch (e) { return null; } }
  /** Rebuilds every position by re-applying the recorded actions with the real rules; rejects anything that doesn't add up. */
  function replayStates(rec) {
    // v2/v3 replays were recorded with 10 walls on both boards; v4 stores the number
    var s = Core.createState({ size: rec.size, blocks: rec.v >= 4 ? rec.walls : 10 }), out = [s];
    rec.actions.forEach(function (a) { s = Core.apply(s, a); out.push(s); });
    return out;
  }
  function validReplay(rec) {
    // v2 = wall rules (2026-11-29), v3 = walls + erasers (2026-11-30; v2 games never erase, so they still replay).
    // Older cell-blocker replays can't be replayed with today's rules.
    if (!rec || rec.format !== 'wayblocker-replay' || [2, 3, 4].indexOf(rec.v) < 0 || (rec.v >= 4 && rec.walls !== Core.wallsFor(rec.size)) || (rec.size !== 7 && rec.size !== 9) || !Array.isArray(rec.actions) || rec.actions.length > 2000) return null;
    try { var st = replayStates(rec); if (st[st.length - 1].winner !== rec.winner) return null; } catch (e) { return null; }
    return rec;
  }

  // ------------------------------------------------------------------ replay viewer
  function openReplay(rec, from) {
    if (!rec) return;
    clearTimeout(aiTimer);
    resultFrom = from;
    rp = { rec: rec, states: replayStates(rec), idx: 0, timer: null };
    mode = 'replay';
    ['menu', 'result', 'confirmLeave'].forEach(function (id) { $(id).hidden = true; });
    $('game').hidden = false; $('controls').hidden = true; $('replayBar').hidden = false;
    setNames(rec.names || ['Cyan', 'Magenta']);
    buildBoard(rec.size); layout();
    $('rpTime').max = String(rp.states.length - 1);
    rpShow(0); rpPlay(true);
  }
  function rpShow(i) {
    if (!rp) return;
    rp.idx = Math.max(0, Math.min(rp.states.length - 1, i));
    var s = rp.states[rp.idx], a = rp.idx ? rp.rec.actions[rp.idx - 1] : null;
    freshWall = a && a.type === 'block' ? a.o + a.at : '';
    if (a && rp.idx) effects(rp.states[rp.idx - 1], s, a);
    $('rpTime').value = String(rp.idx);
    $('rpPos').textContent = 'Move ' + rp.idx + ' / ' + (rp.states.length - 1);
    render();
    var who = a ? colorName(rp.states[rp.idx - 1].turn) : '';
    say(!a ? 'Start of the match.' : a.type === 'move' ? who + ' moved.' : a.type === 'block' ? who + ' placed a blocker.' : who + ' passed.');
    if (s.winner !== null) say(s.winner === 'draw' ? 'Final: draw.' : 'Final: ' + colorName(s.winner) + ' wins.');
  }
  function rpPlay(on) {
    if (!rp) return;
    clearInterval(rp.timer); rp.timer = null;
    if (on && rp.idx >= rp.states.length - 1) rpShow(0);
    if (on) rp.timer = setInterval(function () { if (rp.idx >= rp.states.length - 1) { rpPlay(false); return; } rpShow(rp.idx + 1); }, 750);
    $('rpPlay').textContent = on ? '❚❚' : '▶'; $('rpPlay').setAttribute('aria-label', on ? 'Pause' : 'Play');
  }
  function stopReplay() { if (rp) { clearInterval(rp.timer); rp = null; } }
  function exitReplay() {
    stopReplay();
    if (resultFrom === 'result' && state && state.winner !== null) { mode = 'over'; $('replayBar').hidden = true; $('controls').hidden = false; buildBoard(state.size); setNames(match.names); layout(); render(); showResult(); }
    else showMenu();
  }
  $('rpPlay').addEventListener('click', function () { rpPlay(!(rp && rp.timer)); });
  $('rpRestart').addEventListener('click', function () { rpPlay(false); rpShow(0); });
  $('rpBack').addEventListener('click', function () { rpPlay(false); rpShow(rp.idx - 1); });
  $('rpFwd').addEventListener('click', function () { rpPlay(false); rpShow(rp.idx + 1); });
  $('rpTime').addEventListener('input', function () { rpPlay(false); rpShow(+this.value); });
  $('rpExit').addEventListener('click', exitReplay);

  // ------------------------------------------------------------------ downloads
  function stamp() { var d = new Date(), p = function (x) { return ('0' + x).slice(-2); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }
  function download(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function downloadData() {
    if (!lastReplay) return;
    download(new Blob([JSON.stringify(lastReplay, null, 1)], { type: 'application/json' }), 'wayblocker-replay-' + stamp() + '.json');
    $('dlStatus').textContent = 'Replay file saved. Open it later from the menu ("Open a replay file").';
  }
  function videoMime() {
    var M = window.MediaRecorder; if (!M || !M.isTypeSupported) return null;
    var list = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) if (M.isTypeSupported(list[i])) return list[i];
    return null;
  }
  /** Draws one replay position onto the video canvas (independent of the page layout, so every video looks the same). */
  function drawFrame(g, s, info) {
    var W = 720, H = 840, n = s.size, pad = 30, top = 120, size = W - pad * 2, gap = n === 9 ? 6 : 8, cell = (size - 24 - gap * (n - 1)) / n;
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1d1b4f'); bg.addColorStop(1, '#070915');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.font = 'italic 900 46px system-ui, sans-serif';
    var w1 = g.measureText('Way').width, w2 = g.measureText('blocker').width, x0 = W / 2 - (w1 + w2) / 2;
    g.textAlign = 'left'; g.fillStyle = '#29f0ff'; g.fillText('Way', x0, 64); g.fillStyle = '#fff'; g.fillText('blocker', x0 + w1, 64); g.textAlign = 'center';
    g.font = '700 22px system-ui, sans-serif'; g.fillStyle = '#a3a9d6';
    g.fillText(info.title, W / 2, 98);
    // board
    g.fillStyle = '#0b0d26'; roundRect(g, pad, top, size, size, 22); g.fill();
    g.strokeStyle = '#4a4fb0'; g.lineWidth = 2; g.stroke();
    var ox = pad + 12, oy = top + 12;
    for (var i = 0; i < n * n; i++) {
      var r = Math.floor(i / n), c = i % n, x = ox + c * (cell + gap), y = oy + r * (cell + gap);
      g.fillStyle = r === s.goals[0] ? 'rgba(41,240,255,.32)' : r === s.goals[1] ? 'rgba(255,63,180,.32)' : '#1a1f48';
      roundRect(g, x, y, cell, cell, cell * 0.16); g.fill();
      if (s.sparks[i]) {
        g.fillStyle = '#ffd23f'; g.shadowColor = '#ffd23f'; g.shadowBlur = 14; star(g, x + cell / 2, y + cell / 2, cell * 0.22); g.shadowBlur = 0;
      }
    }
    // walls: glowing bars in the gaps, two cells long
    var m = n - 1, th = Math.max(7, gap + 3);
    for (var k = 0; k < m * m; k++) for (var oi = 0; oi < 2; oi++) {
      var wv = oi ? s.vw[k] : s.hw[k]; if (!wv) continue;
      var wr = Math.floor(k / m), wc = k % m, gx = ox + (wc + 1) * (cell + gap) - gap / 2, gy = oy + (wr + 1) * (cell + gap) - gap / 2, len = 2 * cell + gap - 6;
      var wcol = owner(wv) ? '#ff3fb4' : '#29f0ff';
      g.shadowColor = wcol; g.shadowBlur = 16; g.fillStyle = wcol;
      if (oi) roundRect(g, gx - th / 2, gy - len / 2, th, len, th / 2); else roundRect(g, gx - len / 2, gy - th / 2, len, th, th / 2);
      g.fill(); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.8)';
      if (oi) g.fillRect(gx - 1, gy - len / 2 + 6, 2, len - 12); else g.fillRect(gx - len / 2 + 6, gy - 1, len - 12, 2);
    }
    for (var p = 0; p < 2; p++) {
      var pi = s.pawns[p], px = ox + (pi % n) * (cell + gap) + cell / 2, py = oy + Math.floor(pi / n) * (cell + gap) + cell / 2;
      var gr = g.createRadialGradient(px - cell * 0.12, py - cell * 0.14, 2, px, py, cell * 0.38);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, p ? '#ff3fb4' : '#29f0ff'); gr.addColorStop(1, p ? '#6a0b46' : '#065862');
      g.shadowColor = p ? '#ff3fb4' : '#29f0ff'; g.shadowBlur = 22; g.fillStyle = gr;
      g.beginPath(); g.arc(px, py, cell * 0.36, 0, 6.283); g.fill(); g.shadowBlur = 0;
    }
    // footer
    g.font = '800 24px system-ui, sans-serif'; g.textAlign = 'left';
    var er = s.erasers || [0, 0];
    g.fillStyle = '#29f0ff'; g.fillText(info.names[0] + '  ▬ ' + s.stock[0] + '  ✎ ' + er[0], pad, H - 46);
    g.textAlign = 'right'; g.fillStyle = '#ff3fb4'; g.fillText('✎ ' + er[1] + '  ▬ ' + s.stock[1] + '  ' + info.names[1], W - pad, H - 46);
    g.textAlign = 'center'; g.fillStyle = s.winner !== null ? '#b6ff3b' : '#a3a9d6';
    g.fillText(info.status, W / 2, H - 14);
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function star(g, cx, cy, R) { g.beginPath(); for (var k = 0; k < 8; k++) { var rr = k % 2 ? R * 0.4 : R, an = k * Math.PI / 4 - Math.PI / 2; g.lineTo(cx + rr * Math.cos(an), cy + rr * Math.sin(an)); } g.closePath(); g.fill(); }

  var making = false, videoCache = null;
  function videoName(ext) { return 'wayblocker-replay-' + stamp() + '.' + ext; }
  function downloadVideo() {
    makeVideo(function (blob, ext) {
      download(blob, videoName(ext));
      $('dlStatus').textContent = 'Video saved (' + ext.toUpperCase() + ').' + (ext === 'webm' ? ' Your browser records WebM; it plays in Chrome, Firefox and VLC.' : '');
    });
  }
  /** Builds the replay video (or reuses the one already made for this match) and hands it to done(blob, ext). */
  function makeVideo(done) {
    if (!lastReplay || making) return;
    if (videoCache && videoCache.rec === lastReplay) { done(videoCache.blob, videoCache.ext); return; }
    var mime = videoMime(), canvas = $('videoCanvas');
    if (!mime || !canvas.captureStream) { $('dlStatus').textContent = "This browser can't record video. Saving the replay file instead."; downloadData(); return; }
    making = true; $('dlVideo').disabled = true; $('shareVideo').disabled = true;
    var g = canvas.getContext('2d'), states = replayStates(lastReplay), rec = lastReplay;
    var by = byline();
    var info = { names: rec.names, title: (rec.kind === 'ai' ? 'vs ' + rec.names[1] : rec.kind === 'online' ? 'Online match' : '2 players') + ' · ' + rec.size + '×' + rec.size + (by ? ' · ' + by : ''), status: '' };
    var stream = canvas.captureStream(30), chunks = [], mr;
    try { mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 }); } catch (e) { making = false; $('dlVideo').disabled = false; downloadData(); return; }
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      stream.getTracks().forEach(function (t) { t.stop(); });
      var type = mime.split(';')[0], ext = type === 'video/mp4' ? 'mp4' : 'webm', blob = new Blob(chunks, { type: type });
      making = false; $('dlVideo').disabled = false; $('shareVideo').disabled = false;
      videoCache = { rec: rec, blob: blob, ext: ext };
      done(blob, ext);
    };
    var idx = 0, frameMs = 650, last = states.length - 1;
    function statusFor(i) {
      var s = states[i];
      if (s.winner !== null) return s.winner === 'draw' ? 'Draw' : colorName(s.winner) + ' wins!';
      return 'Move ' + i + ' / ' + last + ' · ' + colorName(s.turn) + ' to play';
    }
    mr.start(500);
    var started = performance.now();
    (function tick() {
      var t = performance.now() - started, want = Math.min(last, Math.floor(t / frameMs));
      if (want !== idx || t < 50) idx = want;
      info.status = statusFor(idx);
      drawFrame(g, states[idx], info);
      $('dlStatus').textContent = 'Making the video… ' + Math.round(100 * idx / Math.max(1, last)) + '%';
      if (t < last * frameMs + 2200) setTimeout(tick, 80); else mr.stop();
    })();
  }

  // ------------------------------------------------------------------ share the video (Instagram / YouTube / Snapchat)
  // A website can't post to these apps by itself (they don't allow it without their own approval), so we use the
  // phone's share sheet: it opens the app's own post screen with the video attached, and you write the caption there.
  function caption() {
    var rec = lastReplay, w = rec.winner, by = byline();
    var res = w === 'draw' ? 'played a draw' : rec.kind === 'ai' ? (w === 0 ? 'beat the ' + rec.names[1] : 'lost to the ' + rec.names[1]) : rec.names[w] + ' won';
    return 'Wayblocker: ' + res + '! Race across, wall off your rival.' + (by ? ' ' + by : '') +
      '\nPlay free: https://gridlightarcade.games/games/wayblocker/\n#Wayblocker #GridlightArcade #BrowserGames';
  }
  function copyText(t) { try { return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; }); } catch (e) { return Promise.resolve(false); } }
  function shareFallback(blob, ext, why) {
    download(blob, videoName(ext));
    copyText(caption()).then(function (ok) {
      $('dlStatus').textContent = (why ? why + ' ' : '') + 'The video is saved' + (ok ? ' and the caption is copied' : '') +
        '. Open Instagram, YouTube or Snapchat, pick the video from your gallery' + (ok ? ' and paste the caption.' : '.');
    });
    $('shareLinks').hidden = false;
  }
  function shareVideo() {
    if (videoCache && videoCache.rec === lastReplay) return shareNow(videoCache.blob, videoCache.ext);
    // making the video takes a few seconds; browsers only open the share sheet straight after a tap, so we ask for a second tap
    makeVideo(function () {
      $('shareVideo').textContent = 'Video ready · tap to share';
      $('dlStatus').textContent = 'Video ready. Tap Share again to choose Instagram, YouTube, Snapchat…';
    });
  }
  function shareNow(blob, ext) {
    var file = null;
    try { file = new File([blob], videoName(ext), { type: blob.type }); } catch (e) { file = null; }
    if (!file || !navigator.canShare || !navigator.canShare({ files: [file] })) { shareFallback(blob, ext, 'This browser has no share sheet for videos.'); return; }
    navigator.share({ files: [file], title: 'Wayblocker', text: caption() }).then(function () {
      $('dlStatus').textContent = 'Shared. Finish your post in the app.';
    }, function (e) {
      if (e && e.name === 'AbortError') $('dlStatus').textContent = 'Share cancelled.';
      else shareFallback(blob, ext, 'Sharing was blocked here.');
    });
  }

  // ------------------------------------------------------------------ online play (server-authoritative)
  function startOnline() {
    GLMP.open({
      gameId: 'pathforge', title: NAME,
      howTo: 'The host plays Cyan in the first match; colours swap every rematch. The server checks every move and every blocker.',
      roomOptions: function () { return { size: data.settings.size }; },
      describeOptions: function (o) { return 'Board ' + o.size + ' × ' + o.size; },
      onMatch: onlineMatch,
      onExit: function () { online = null; showMenu(); }
    });
  }
  function onlineMatch(room) {
    var m = room.match; if (!m) return;
    var first = !online || online.matchNo !== room.matchNo;
    var prev = state;
    online = room; myColor = m.colors[room.you.seat]; sending = false;
    if (room.serverTime) clockOffset = room.serverTime - Date.now();
    clearTimeout(startTimer);
    var wait = (room.startsAt || 0) - (Date.now() + clockOffset);
    if (room.status === 'playing' && wait > 0) startTimer = setTimeout(function () { render(); }, wait + 30); // unlock the controls when the countdown ends
    var names = ['', ''];
    room.players.forEach(function (p) { names[m.colors[p.seat]] = p.id === room.you.id ? 'You' : p.name; });
    match = { kind: 'online', names: names };
    var s = { size: m.size, hw: m.hw, vw: m.vw, sparks: m.sparks, pawns: m.pawns, goals: m.goals, stock: m.stock, maxWalls: m.maxWalls || Core.wallsFor(m.size), erasers: m.erasers || [0, 0], turn: m.turn, winner: m.winner, ply: m.ply, maxPly: m.maxPly, last: m.last };
    if (room.status === 'finished' && s.winner === null) s.winner = room.result && room.result.winnerSeat !== null ? m.colors[room.result.winnerSeat] : 'draw';
    if (first) {
      startWith(s); actions = m.actions.slice();
      say('Online match. You are ' + colorName(myColor) + (myColor === 0 ? ' (bottom, reach the top).' : ' (top, reach the bottom).'));
    } else {
      var a = m.actions[m.actions.length - 1];
      if (prev && m.actions.length > actions.length) effects(prev, s, a);
      state = s; actions = m.actions.slice(); forge = false; erasing = false; eraseT = null;
      if (mode !== 'over') mode = 'play';
      render();
    }
    $('oppOff').hidden = GLMP.opponentConnected();
    if (room.status === 'finished' && mode === 'play') finish();
    else if (state.winner === null) say(state.turn === myColor ? 'Your turn.' : "Opponent's turn.");
  }
  function sendOnline(a) {
    if (!Core.isLegal(state, a)) return false;   // quick local check; the server decides
    sending = true; forge = false; render();
    GLMP.act(a).then(function (r) { if (!r.ok) { sending = false; say(r.message || 'Move not accepted.'); render(); } });
    return true;
  }
  $('onlineBtn').addEventListener('click', startOnline);
  // opened from an invite link, or reloaded during an online match: go straight back into the room
  if (window.GLMP) GLMP.wireButton($('onlineBtn'), 'pathforge', function () { if (GLMP.inviteCode() || GLMP.hasSession('pathforge')) startOnline(); });

  // ------------------------------------------------------------------ leaving (PF-05)
  function askLeave() {
    if (mode === 'replay') { exitReplay(); return; }
    if (!activeMatch()) { leaveNow(); return; }
    $('confirm-text').textContent = isOnline() ? 'Leaving gives the win to your opponent.' : 'The current match will be lost.';
    $('confirmLeave').hidden = false; try { $('stay').focus(); } catch (e) { /* ignore */ }
  }
  function leaveNow() { $('confirmLeave').hidden = true; if (isOnline()) GLMP.exit(); else showMenu(); }
  $('stay').addEventListener('click', function () { $('confirmLeave').hidden = true; focusBoard(); });
  $('leave').addEventListener('click', leaveNow);

  // ------------------------------------------------------------------ input
  $('cells').addEventListener('pointerdown', function (ev) { lastPointer = ev.pointerType || 'mouse'; });
  $('cells').addEventListener('pointermove', function (ev) {
    if (!forge || ev.pointerType === 'touch' || !humanTurn() || drag) return;
    if (erasing) { var t = wallFromPoint(ev.clientX, ev.clientY); if (JSON.stringify(t) !== JSON.stringify(eraseT)) { eraseT = t; renderWalls(state); } return; }
    var k = slotFromPoint(ev.clientX, ev.clientY);
    if (k !== wallSlot) { wallSlot = k; renderWalls(state); }
  });
  $('cells').addEventListener('click', function (ev) {
    if (!humanTurn()) return;
    if (forge && erasing) {
      var et = wallFromPoint(ev.clientX, ev.clientY);
      if (!et) { say('Tap right on a wall to erase it.'); return; }
      if (lastPointer === 'touch' && JSON.stringify(et) !== JSON.stringify(eraseT)) { eraseT = et; render(); say('Tap the red wall again to erase it.'); return; }
      eraseWall(et); return;
    }
    if (forge) {
      var k = slotFromPoint(ev.clientX, ev.clientY);
      // touch: the first tap aims (shows the preview), a second tap on the same spot places
      if (lastPointer === 'touch' && k !== wallSlot) { wallSlot = k; render(); say('Tap again to place the wall here, or tap elsewhere to move it.'); return; }
      wallSlot = k; placeWall(); return;
    }
    var c = ev.target.closest('.cell'); if (!c) return;
    if (!act({ type: 'move', to: +c.dataset.i })) say('Move to a highlighted cell, or drag a wall from the tray.');
  });
  $('hint').addEventListener('click', function () { hint = !hint; render(); focusBoard(); });

  // tray: drag a piece onto the board (mouse, pen or finger), or tap it to pick it and then tap the board
  var drag = null;
  function overBoard(x, y) { var r = $('cells').getBoundingClientRect(), mg = layout.gap * 2; return x >= r.left - mg && x <= r.right + mg && y >= r.top - mg && y <= r.bottom + mg; }
  function dragAim(x, y) {
    if (!overBoard(x, y)) { if (erasing) eraseT = null; else wallSlot = -1; renderWalls(state); return; }
    if (erasing) eraseT = wallFromPoint(x, y); else wallSlot = slotFromPoint(x, y);
    renderWalls(state);
  }
  function showGhost(tool, x, y) {
    var g = $('dragGhost');
    if (!g._tool || g._tool !== tool) { g.innerHTML = tool === 'e' ? '<span class="rub"></span>' : '<span class="bar ' + tool + '"></span>'; g._tool = tool; }
    g.hidden = false; g.style.left = x + 'px'; g.style.top = (y - 26) + 'px'; // a little above the finger so the spot stays visible
  }
  document.querySelectorAll('.piece').forEach(function (pc) {
    pc.addEventListener('pointerdown', function (ev) {
      if (pc.disabled || ev.button > 0) return;
      drag = { tool: pc.dataset.tool, x: ev.clientX, y: ev.clientY, moved: false, id: ev.pointerId };
      try { pc.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    });
    pc.addEventListener('pointermove', function (ev) {
      if (!drag || drag.id !== ev.pointerId) return;
      if (!drag.moved && Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) < 8) return;
      if (!drag.moved) { drag.moved = true; pickTool(drag.tool, true); if (!forge) { drag = null; return; } }
      showGhost(drag.tool, ev.clientX, ev.clientY);
      dragAim(ev.clientX, ev.clientY - (ev.pointerType === 'touch' ? 26 : 0));
    });
    function endDrag(ev, cancel) {
      if (!drag || drag.id !== ev.pointerId) return;
      var d = drag; drag = null; $('dragGhost').hidden = true;
      if (!d.moved) return;                         // a tap: the click handler picks the tool
      pc._noClick = true; setTimeout(function () { pc._noClick = false; }, 0);
      var y = ev.clientY - (ev.pointerType === 'touch' ? 26 : 0);
      if (cancel || !overBoard(ev.clientX, y)) { pickTool(null); say('Dropped outside the board. Nothing placed.'); return; }
      if (erasing) { var t = wallFromPoint(ev.clientX, y); if (t) eraseWall(t); else { say('Drop the eraser right on a wall.'); render(); } }
      else { wallSlot = slotFromPoint(ev.clientX, y); placeWall(); }
      focusBoard();
    }
    pc.addEventListener('pointerup', function (ev) { endDrag(ev, false); });
    pc.addEventListener('pointercancel', function (ev) { endDrag(ev, true); });
    pc.addEventListener('click', function () { if (pc._noClick) return; pickTool(pc.dataset.tool); focusBoard(); });
  });
  $('undo').addEventListener('click', undo);
  $('tomenu').addEventListener('click', askLeave);
  $('start').addEventListener('click', newGame);
  $('again').addEventListener('click', function () { if (isOnline()) { $('result').hidden = true; GLMP.showLobby(); } else newGame(); });
  $('result-menu').addEventListener('click', function () { if (isOnline()) GLMP.exit(); else showMenu(); });
  $('viewReplay').addEventListener('click', function () { openReplay(lastReplay, 'result'); });
  $('dlVideo').addEventListener('click', downloadVideo);
  $('shareVideo').addEventListener('click', shareVideo);
  $('dlData').addEventListener('click', downloadData);
  $('lastReplay').addEventListener('click', function () { openReplay(loadReplay(), 'menu'); });
  $('replayFile').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    if (f.size > 200000) { $('record').textContent = 'That file is too large to be a Wayblocker replay.'; return; }
    f.text().then(function (txt) {
      var rec = null; try { rec = validReplay(JSON.parse(txt)); } catch (e) { rec = null; }
      if (!rec) { $('record').textContent = "That isn't a valid Wayblocker replay file."; return; }
      lastReplay = rec; openReplay(rec, 'menu');
    });
  });

  // keyboard (PF-03): arrows never scroll the page while the game is open; one move per key press
  var P0KEYS = { KeyW: [-1, 0], KeyS: [1, 0], KeyA: [0, -1], KeyD: [0, 1] };
  var P1KEYS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  document.addEventListener('keydown', function (ev) {
    if (!$('confirmLeave').hidden) { if (ev.code === 'Escape') { $('confirmLeave').hidden = true; focusBoard(); } return; }
    if ($('game').hidden || !$('result').hidden || ($('mpOverlay') && !$('mpOverlay').hidden)) return;
    if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && ev.target.type !== 'range') return;
    var d0 = P0KEYS[ev.code], d1 = P1KEYS[ev.code], d = d0 || d1;
    if (d || ev.code === 'Space') ev.preventDefault();
    if (mode === 'replay') {
      if (ev.code === 'ArrowRight' || ev.code === 'KeyD') { rpPlay(false); rpShow(rp.idx + 1); }
      else if (ev.code === 'ArrowLeft' || ev.code === 'KeyA') { rpPlay(false); rpShow(rp.idx - 1); }
      else if (ev.code === 'Space') rpPlay(!rp.timer);
      else if (ev.code === 'Escape') exitReplay();
      return;
    }
    if (d) {
      if (ev.repeat || !humanTurn()) return;
      // two players on one keyboard: Cyan = WASD, Magenta = arrows; otherwise both sets move you
      if (match.kind === 'local' && ((state.turn === 0 && !d0) || (state.turn === 1 && !d1))) { say(colorName(state.turn) + ' plays with ' + (state.turn === 0 ? 'W A S D' : 'the arrow keys') + '.'); return; }
      var now = Date.now(); if (now < moveLock) return; // ignore accidental double presses
      var n = state.size;
      if (forge) {                                   // keys move the wall preview (or the eraser) between grid points
        var m = n - 1, wr = Math.floor(wallSlot / m) + d[0], wc = wallSlot % m + d[1];
        if (wr >= 0 && wc >= 0 && wr < m && wc < m) { wallSlot = wr * m + wc; if (erasing) eraseT = wallAtSlot(wallSlot, eraseT && eraseT.o); render(); }
        return;
      }
      var me = state.pawns[state.turn], r0 = Math.floor(me / n) + d[0], c0 = me % n + d[1];
      if (r0 < 0 || c0 < 0 || r0 >= n || c0 >= n) return;
      var to = r0 * n + c0;
      if (to === state.pawns[1 - state.turn]) {
        var r2 = r0 + d[0], c2 = c0 + d[1];
        if (r2 < 0 || c2 < 0 || r2 >= n || c2 >= n) return;
        to = r2 * n + c2;
      }
      moveLock = now + 160;
      if (!act({ type: 'move', to: to })) say("Can't move there.");
      return;
    }
    if (ev.code === 'KeyF' || ev.code === 'KeyB') { if (forge && erasing) pickTool(wallO, true); else toggleForge(); }
    else if (ev.code === 'KeyE') pickTool('e');
    else if (ev.code === 'Escape') { if (forge) pickTool(null); }
    else if (ev.code === 'KeyR' && forge && erasing && humanTurn()) { eraseT = wallAtSlot(wallSlot, eraseT && eraseT.o === 'h' ? 'v' : 'h'); render(); }
    else if (ev.code === 'KeyR' && forge && humanTurn()) rotateWall();
    else if ((ev.code === 'Enter' || ev.code === 'Space') && forge && humanTurn()) { ev.preventDefault(); if (erasing) eraseWall(eraseT || wallAtSlot(wallSlot)); else placeWall(); }
    else if (ev.code === 'KeyH' && humanTurn()) { hint = !hint; render(); }
    else if (ev.code === 'KeyU') undo();
  });
  // when the page hands focus back to this frame (after Share / Restart / Fullscreen), keys work again at once
  window.addEventListener('focus', function () { if (mode === 'play' && $('result').hidden) focusBoard(); });

  window.addEventListener('message', function (ev) {
    if (!ev.data || ev.data.type !== 'gl:restart') return;
    if (isOnline()) { say('Restart is not available in an online match. Use Menu to leave.'); return; }
    if (mode === 'play' || mode === 'over') newGame(); else showMenu();
  });

  showMenu();
  window.GLDebug = {
    state: function () {
      var s = viewState();
      return { mode: mode, kind: match.kind, level: match.level || null, turn: s && s.turn, winner: s ? s.winner : null, stock: s && s.stock.slice(),
        pawns: s && s.pawns.slice(), blocks: s ? wallCount(s) : 0, walls: s ? wallCount(s) : 0, wallO: wallO, wallSlot: wallSlot, sparks: s ? s.sparks.filter(Boolean).length : 0,
        actions: actions.length, forge: forge, erasing: erasing, eraseT: eraseT, erasers: s && s.erasers ? s.erasers.slice() : null, myColor: isOnline() ? myColor : null, replayIdx: rp ? rp.idx : null };
    },
    core: function () { return state; },
    replay: function () { return lastReplay; },
    cellSizes: function () { return cells.map(function (c) { var r = c.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }); }
  };
  K.ready(); // tells the site player the game loaded (gl:ready)
})();
