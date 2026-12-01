/* Wayblocker rules engine + AI (file name kept from Pathforge). No DOM. Works in browsers and Node (tests, server).
 *
 * Rules (walls edition, 2026-11-29)
 *  - Square board (7x7 or 9x9). Player 0 (cyan) starts bottom-centre, goal = top row.
 *    Player 1 (magenta) starts top-centre, goal = bottom row.
 *  - A turn is ONE of:
 *      move  : step to an orthogonal neighbour on the board when no wall stands between the two cells.
 *              If the rival stands there, you may vault straight over them onto the cell beyond (on the
 *              board, and no wall between you and the rival or between the rival and that cell).
 *      wall  : place a wall from your stock on the grid lines BETWEEN cells. A wall is two cells long and is
 *              either horizontal (blocks up/down movement across it) or vertical (blocks left/right).
 *              Walls may not overlap or cross another wall, and may never leave either runner without a
 *              route to its goal (runners are ignored for that check).
 *              Action: {type: 'block', o: 'h'|'v', at: slot}. Slot k = r * (size - 1) + c is the grid point
 *              at the bottom-right corner of cell (r, c), 0 <= r, c <= size - 2.
 *              Horizontal at (r, c): between rows r and r+1, under columns c and c+1.
 *              Vertical   at (r, c): between columns c and c+1, beside rows r and r+1.
 *      pass  : only legal when you have no move and no legal wall.
 *  - erase : (2026-11-30) each player has 2 erasers per match. Using one removes ANY wall on the board (yours or
 *              your rival's) and takes your turn. The removed wall is NOT given back to anyone's stock.
 *              Action: {type: 'erase', o: 'h'|'v', at: slot}.
 *  - Walls per player (2026-12-01): 7 on the 7x7 board, 10 on the 9x9 board (wallsFor(size)). Nobody ever holds
 *    more than that starting number (state.maxWalls). Stepping onto a spark gives +1 wall back only when you hold
 *    fewer; with a full hand the spark stays on the board.
 *  - First to reach the goal row wins. After maxPly turns the game is a draw.
 */
(function (root) {
  'use strict';

  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var MAX_WALLS = 10, ERASERS = 2;
  function wallsFor(size) { return size === 9 ? 10 : 7; }

  function createState(opts) {
    opts = opts || {};
    var size = opts.size === 9 ? 9 : 7;
    var mid = (size - 1) >> 1, n = size * size, m = (size - 1) * (size - 1);
    var sparks = new Array(n).fill(0);
    // Sparks are 180°-rotationally symmetric so both sides get the same chances.
    var sp = size === 9 ? [[3, 1], [5, 7], [4, 4], [2, 6], [6, 2]] : [[2, 1], [4, 5], [3, 3]];
    sp.forEach(function (rc) { sparks[rc[0] * size + rc[1]] = 1; });
    var stock = opts.blocks != null ? opts.blocks : wallsFor(size);
    return {
      size: size,
      hw: new Array(m).fill(0),      // horizontal walls by slot: 0 = none, 1 = cyan's, 2 = magenta's
      vw: new Array(m).fill(0),      // vertical walls by slot
      sparks: sparks,
      pawns: [(size - 1) * size + mid, mid],
      goals: [0, size - 1],
      stock: [stock, stock],
      maxWalls: Math.max(stock, 1),
      erasers: [opts.erasers != null ? opts.erasers : ERASERS, opts.erasers != null ? opts.erasers : ERASERS],
      turn: 0,
      winner: null,
      ply: 0,
      maxPly: opts.maxPly || size * size * 3,
      last: null
    };
  }

  function clone(s) {
    return {
      size: s.size, hw: s.hw.slice(), vw: s.vw.slice(), sparks: s.sparks.slice(), pawns: s.pawns.slice(),
      goals: s.goals.slice(), stock: s.stock.slice(), maxWalls: s.maxWalls || MAX_WALLS, erasers: (s.erasers || [0, 0]).slice(), turn: s.turn, winner: s.winner, ply: s.ply,
      maxPly: s.maxPly, last: s.last, hist: s.hist
    };
  }

  function rc(s, i) { return [Math.floor(i / s.size), i % s.size]; }
  function idx(s, r, c) { return r * s.size + c; }
  function inb(s, r, c) { return r >= 0 && c >= 0 && r < s.size && c < s.size; }
  function slot(s, r, c) { return r * (s.size - 1) + c; }

  /** True when a wall stands between orthogonally adjacent cells (r,c) and (r+dr, c+dc). */
  function wallBetween(s, r, c, dr, dc) {
    var m = s.size - 1;
    if (dr !== 0) {                     // vertical step: crosses the line under row min(r, r+dr)
      var rr = dr > 0 ? r : r - 1;
      return (c > 0 && s.hw[rr * m + c - 1] > 0) || (c < m && s.hw[rr * m + c] > 0);
    }
    var cc = dc > 0 ? c : c - 1;        // horizontal step: crosses the line right of column min(c, c+dc)
    return (r > 0 && s.vw[(r - 1) * m + cc] > 0) || (r < m && s.vw[r * m + cc] > 0);
  }

  /* BFS from cell `from` to the goal row of player p. Pawns are ignored.
   * Returns {dist, path} where path excludes the start cell; dist = Infinity when sealed. */
  function bfs(s, p, from) {
    var start = from == null ? s.pawns[p] : from;
    var goal = s.goals[p], size = s.size;
    if (Math.floor(start / size) === goal) return { dist: 0, path: [] };
    var prev = new Array(size * size).fill(-1), seen = new Array(size * size).fill(false);
    var q = [start], head = 0;
    seen[start] = true;
    while (head < q.length) {
      var cur = q[head++], r = Math.floor(cur / size), c = cur % size;
      for (var d = 0; d < 4; d++) {
        var nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        var ni = nr * size + nc;
        if (seen[ni] || wallBetween(s, r, c, DIRS[d][0], DIRS[d][1])) continue;
        seen[ni] = true; prev[ni] = cur;
        if (nr === goal) {
          var path = [ni];
          while (prev[path[0]] !== start) path.unshift(prev[path[0]]);
          return { dist: path.length, path: path };
        }
        q.push(ni);
      }
    }
    return { dist: Infinity, path: [] };
  }

  function dist(s, p) { return bfs(s, p).dist; }

  function moveTargets(s, p) {
    if (p == null) p = s.turn;
    var me = s.pawns[p], opp = s.pawns[1 - p];
    var r0 = Math.floor(me / s.size), c0 = me % s.size, out = [];
    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1], r = r0 + dr, c = c0 + dc;
      if (!inb(s, r, c) || wallBetween(s, r0, c0, dr, dc)) continue;
      var i = idx(s, r, c);
      if (i === opp) {
        var r2 = r + dr, c2 = c + dc;
        if (inb(s, r2, c2) && !wallBetween(s, r, c, dr, dc)) out.push(idx(s, r2, c2));
        continue;
      }
      out.push(i);
    }
    return out;
  }

  /** Can player p place a wall of orientation o ('h'|'v') at slot k? */
  function canWall(s, o, k, p) {
    if (p == null) p = s.turn;
    var m = s.size - 1;
    if (s.winner !== null || s.stock[p] <= 0) return false;
    if ((o !== 'h' && o !== 'v') || !Number.isInteger(k) || k < 0 || k >= m * m) return false;
    var r = Math.floor(k / m), c = k % m;
    if (s.hw[k] || s.vw[k]) return false;                                   // same slot: overlap or cross
    if (o === 'h' && ((c > 0 && s.hw[k - 1]) || (c < m - 1 && s.hw[k + 1]))) return false;   // overlaps a horizontal neighbour
    if (o === 'v' && ((r > 0 && s.vw[k - m]) || (r < m - 1 && s.vw[k + m]))) return false;   // overlaps a vertical neighbour
    var arr = o === 'h' ? s.hw : s.vw;
    arr[k] = p + 1;
    var ok = bfs(s, 0).dist !== Infinity && bfs(s, 1).dist !== Infinity;
    arr[k] = 0;
    return ok;
  }
  /** Kept for callers of the old API: canBlock(s, {o, at}, p). */
  function canBlock(s, w, p) { return !!w && canWall(s, w.o, w.at, p); }

  /** Every legal wall for player p as [{o, at}]. */
  function wallTargets(s, p) {
    var out = [], m = s.size - 1;
    for (var k = 0; k < m * m; k++) {
      if (canWall(s, 'h', k, p)) out.push({ o: 'h', at: k });
      if (canWall(s, 'v', k, p)) out.push({ o: 'v', at: k });
    }
    return out;
  }
  var blockTargets = wallTargets;

  /** Can player p use an eraser on the wall (o, k)? Any wall counts, whoever placed it. */
  function canErase(s, o, k, p) {
    if (p == null) p = s.turn;
    if (s.winner !== null || !s.erasers || s.erasers[p] <= 0) return false;
    if ((o !== 'h' && o !== 'v') || !Number.isInteger(k) || k < 0 || k >= s.hw.length) return false;
    return (o === 'h' ? s.hw : s.vw)[k] > 0;
  }
  function eraseTargets(s, p) {
    if (p == null) p = s.turn;
    var out = [];
    if (!s.erasers || s.erasers[p] <= 0 || s.winner !== null) return out;
    for (var k = 0; k < s.hw.length; k++) { if (s.hw[k]) out.push({ o: 'h', at: k }); if (s.vw[k]) out.push({ o: 'v', at: k }); }
    return out;
  }

  function legalActions(s) {
    if (s.winner !== null) return [];
    var acts = moveTargets(s).map(function (t) { return { type: 'move', to: t }; });
    wallTargets(s).forEach(function (w) { acts.push({ type: 'block', o: w.o, at: w.at }); });
    eraseTargets(s).forEach(function (w) { acts.push({ type: 'erase', o: w.o, at: w.at }); });
    if (!acts.length) acts.push({ type: 'pass' });
    return acts;
  }

  function isLegal(s, a) {
    if (!a || s.winner !== null) return false;
    if (a.type === 'move') return moveTargets(s).indexOf(a.to) >= 0;
    if (a.type === 'block') return canWall(s, a.o, a.at);
    if (a.type === 'erase') return canErase(s, a.o, a.at);
    if (a.type === 'pass') return moveTargets(s).length === 0 && wallTargets(s).length === 0 && eraseTargets(s).length === 0;
    return false;
  }

  function applyTo(n, a, p) {
    if (a.type === 'move') {
      n.pawns[p] = a.to;
      if (n.sparks[a.to] && n.stock[p] < (n.maxWalls || MAX_WALLS)) { n.sparks[a.to] = 0; n.stock[p]++; } // a full hand leaves the spark
      if (Math.floor(a.to / n.size) === n.goals[p]) n.winner = p;
      n.last = { player: p, type: 'move', cell: a.to };
    } else if (a.type === 'block') {
      (a.o === 'h' ? n.hw : n.vw)[a.at] = p + 1; n.stock[p]--;  // remembers who placed it
      n.last = { player: p, type: 'block', o: a.o, at: a.at };
    } else if (a.type === 'erase') {
      var arr = a.o === 'h' ? n.hw : n.vw, was = arr[a.at];
      arr[a.at] = 0; n.erasers[p]--;                              // the wall is gone; nobody gets it back
      n.last = { player: p, type: 'erase', o: a.o, at: a.at, owner: was - 1 };
    } else n.last = { player: p, type: 'pass' };
    n.ply++;
    if (n.winner === null && n.ply >= n.maxPly) n.winner = 'draw';
    n.turn = 1 - p;
    return n;
  }
  /* Returns a NEW state. Throws on illegal actions. */
  /** A key for "the same position": pawns, walls, sparks, stock, erasers and whose turn it is. */
  function posKey(s) {
    return s.pawns[0] + ',' + s.pawns[1] + '|' + s.hw.join('') + '|' + s.vw.join('') + '|' + s.sparks.join('') + '|' +
      s.stock[0] + ',' + s.stock[1] + '|' + (s.erasers ? s.erasers[0] + ',' + s.erasers[1] : '') + '|' + s.turn;
  }
  /** How many times this position has already occurred in the game (state.hist counts every position played). */
  function seenCount(s, key) { return s.hist && s.hist[key] || 0; }
  function apply(s, a) {
    if (!isLegal(s, a)) throw new Error('Illegal action: ' + JSON.stringify(a));
    var n = applyTo(clone(s), a, s.turn);
    // position history (2026-12-01): copied on real moves only, so the AI can avoid going round in circles
    var h = {}, k;
    if (s.hist) for (k in s.hist) h[k] = s.hist[k];
    else h[posKey(s)] = 1;                                   // the starting position counts once
    k = posKey(n); h[k] = (h[k] || 0) + 1;
    n.hist = h;
    return n;
  }
  // search only: the action is already known to be legal
  function applyFast(s, a) { return applyTo(clone(s), a, s.turn); }

  /* ------------------------------ AI ------------------------------ */
  function evaluate(s, me) {
    if (s.winner === me) return 10000 - s.ply;
    if (s.winner === 1 - me) return -10000 + s.ply;
    if (s.winner === 'draw') return 0;
    var dm = dist(s, me), dop = dist(s, 1 - me);
    // Race lead: the side to move effectively gets one step for free.
    var lead = dop - dm + (s.turn === me ? 1 : 0);
    var er = s.erasers ? (s.erasers[me] - s.erasers[1 - me]) * 3 : 0;
    return lead * 10 + (s.stock[me] - s.stock[1 - me]) * 4 + er + (lead > 0 ? 6 : -6);
  }

  /** The (up to 2) wall placements that cut the step between adjacent cells a and b. */
  function wallsCutting(s, a, b) {
    var size = s.size, m = size - 1, ra = Math.floor(a / size), ca = a % size, rb = Math.floor(b / size), cb = b % size, out = [];
    if (ca === cb) {                       // vertical step -> horizontal wall under min row, at column c-1 or c
      var rr = Math.min(ra, rb);
      if (ca > 0) out.push({ o: 'h', at: rr * m + ca - 1 });
      if (ca < m) out.push({ o: 'h', at: rr * m + ca });
    } else {                               // horizontal step -> vertical wall right of min column, at row r-1 or r
      var cc = Math.min(ca, cb);
      if (ra > 0) out.push({ o: 'v', at: (ra - 1) * m + cc });
      if (ra < m) out.push({ o: 'v', at: ra * m + cc });
    }
    return out;
  }

  // Candidate actions: all moves + walls cutting the opponent's shortest route (wide: also steps next to them).
  /** Moves that bring the runner closer to its goal (2026-12-01: no AI level ever steps backward or wastes a turn).
   *  When every forward step is blocked (rival in the way), the moves that lose the least are kept. */
  function goodMoves(s, p) {
    if (p == null) p = s.turn;
    var t = moveTargets(s, p); if (!t.length) return t;
    var dm = distField(s, p), best = Infinity;
    t.forEach(function (x) { if (dm[x] < best) best = dm[x]; });
    return t.filter(function (x) { return dm[x] === best; });
  }
  function candidates(s, wide) {
    var p = s.turn, acts = goodMoves(s).map(function (t) { return { type: 'move', to: t }; });
    if (s.stock[p] > 0) {
      var o = 1 - p, path = [s.pawns[o]].concat(bfs(s, o).path), seen = {};
      var steps = [];
      for (var i = 0; i + 1 < path.length; i++) steps.push([path[i], path[i + 1]]);
      if (wide) {
        var op = s.pawns[o], r0 = Math.floor(op / s.size), c0 = op % s.size;
        DIRS.forEach(function (d) { if (inb(s, r0 + d[0], c0 + d[1])) steps.push([op, idx(s, r0 + d[0], c0 + d[1])]); });
      }
      steps.forEach(function (st) {
        wallsCutting(s, st[0], st[1]).forEach(function (w) {
          var key = w.o + w.at;
          if (!seen[key] && canWall(s, w.o, w.at, p)) { seen[key] = 1; acts.push({ type: 'block', o: w.o, at: w.at }); }
        });
      });
    }
    eraseCandidates(s, 2).forEach(function (e) { acts.push({ type: 'erase', o: e.o, at: e.at }); });
    if (!acts.length) acts = legalActions(s);
    return acts;
  }

  /** Erasers worth considering: walls whose removal shortens MY route by at least TUNE.eraseGain more than the
   *  rival's (an eraser costs a turn, so smaller gains aren't worth it). Best first, at most `max`. */
  function eraseCandidates(s, max) {
    var p = s.turn, o = 1 - p, out = [];
    if (!s.erasers || s.erasers[p] <= 0) return out;
    var d0m = dist(s, p), d0o = dist(s, o);
    eraseTargets(s, p).forEach(function (w) {
      var arr = w.o === 'h' ? s.hw : s.vw, was = arr[w.at];
      arr[w.at] = 0;
      var gain = (d0m - dist(s, p)) - (d0o - dist(s, o));
      arr[w.at] = was;
      if (gain >= TUNE.eraseGain) out.push({ type: 'erase', o: w.o, at: w.at, k: gain });
    });
    out.sort(function (a, b) { return b.k - a.k; });
    return out.slice(0, max);
  }

  function pickBest(scored, rng) {
    var best = -Infinity;
    scored.forEach(function (x) { if (x.v > best) best = x.v; });
    var top = scored.filter(function (x) { return x.v >= best - 1e-9; });
    return top[Math.floor(rng() * top.length)].a;
  }

  /* ---------------------------- Expert AI ----------------------------
   * Iterative-deepening negamax with alpha-beta pruning on a time budget. It sees exactly what a human sees
   * (the public board); nothing is hidden in this game, so there is nothing to cheat with.
   * Candidate actions per node: every move, plus the most damaging legal walls across ANY of the rival's
   * shortest routes (and next to the rival), ranked by how much they lengthen the rival's route versus
   * our own. Evaluation: race lead (route lengths, with tempo), walls in hand, and a small pull toward sparks. */
  function neighbours(s, cur, fn) {
    var size = s.size, r = Math.floor(cur / size), c = cur % size;
    for (var k = 0; k < 4; k++) {
      var nr = r + DIRS[k][0], nc = c + DIRS[k][1];
      if (nr < 0 || nc < 0 || nr >= size || nc >= size || wallBetween(s, r, c, DIRS[k][0], DIRS[k][1])) continue;
      fn(nr * size + nc);
    }
  }
  function distField(s, p) {
    // distance from every cell to player p's goal row (multi-source BFS from the goal row)
    var size = s.size, d = new Array(size * size).fill(Infinity), q = [], head = 0, g = s.goals[p];
    for (var c = 0; c < size; c++) { d[g * size + c] = 0; q.push(g * size + c); }
    while (head < q.length) { var cur = q[head++]; neighbours(s, cur, function (ni) { if (d[ni] === Infinity) { d[ni] = d[cur] + 1; q.push(ni); } }); }
    return d;
  }
  function fromField(s, start) {
    var d = new Array(s.size * s.size).fill(Infinity), q = [start], head = 0;
    d[start] = 0;
    while (head < q.length) { var cur = q[head++]; neighbours(s, cur, function (ni) { if (d[ni] === Infinity) { d[ni] = d[cur] + 1; q.push(ni); } }); }
    return d;
  }
  /** Steps [a, b] that lie on at least one shortest route of player p (pawns ignored, like the rules). */
  function shortestRouteSteps(s, p) {
    var toGoal = distField(s, p), from = fromField(s, s.pawns[p]), D = toGoal[s.pawns[p]], out = [];
    if (D === Infinity) return out;
    for (var a = 0; a < toGoal.length; a++) {
      if (from[a] + toGoal[a] !== D || toGoal[a] === 0) continue;
      neighbours(s, a, function (b) { if (from[b] === from[a] + 1 && toGoal[b] === toGoal[a] - 1) out.push([a, b]); });
    }
    return out;
  }
  /** Cells on at least one shortest route of player p (kept for tests / tooling). */
  function shortestRouteCells(s, p) {
    var toGoal = distField(s, p), from = fromField(s, s.pawns[p]), D = toGoal[s.pawns[p]], out = [];
    if (D === Infinity) return out;
    for (var i = 0; i < toGoal.length; i++) if (i !== s.pawns[p] && from[i] + toGoal[i] === D) out.push(i);
    return out;
  }
  // tuned with tools/tune.js (Expert vs Hard tournaments)
  var TUNE = { lead: 30, stockBase: 45, stockClose: 0, spark: 2, minGain: 1, width7: 7, width9: 6, eraser: 40, eraseGain: 2,
    progress: 3, repeat: 40, repeat3: 5000, margin: 3 };
  function evaluateX(s, me) {
    if (s.winner === me) return 100000 - s.ply;
    if (s.winner === 1 - me) return -100000 + s.ply;
    if (s.winner === 'draw') return 0;
    var dm = dist(s, me), dop = dist(s, 1 - me);
    var lead = dop - dm + (s.turn === me ? 1 : 0);              // the side to move is one step ahead
    var close = Math.max(1, Math.min(dm, dop));                 // walls matter more the closer the race
    var stockV = (s.stock[me] - s.stock[1 - me]) * (TUNE.stockBase + TUNE.stockClose / close);
    var v = lead * TUNE.lead + stockV + (s.erasers ? (s.erasers[me] - s.erasers[1 - me]) * TUNE.eraser : 0);
    var best = Infinity, size = s.size;
    for (var i = 0; i < s.sparks.length; i++) if (s.sparks[i]) {
      var m = Math.abs(Math.floor(i / size) - Math.floor(s.pawns[me] / size)) + Math.abs(i % size - s.pawns[me] % size);
      if (m < best) best = m;
    }
    if (best < 3) v += (3 - best) * TUNE.spark;
    // progress (2026-12-01): when nothing else separates two positions, prefer being closer to the goal, so the
    // AI walks forward instead of stepping back and forth
    v += (s.size * 2 - dm) * TUNE.progress;
    return v;
  }
  function searchCandidates(s, maxWalls) {
    var p = s.turn, o = 1 - p, acts = [];
    moveTargets(s, p).forEach(function (t) { acts.push({ type: 'move', to: t, k: 0 }); });
    if (s.stock[p] > 0 && maxWalls > 0) {
      var steps = shortestRouteSteps(s, o), size = s.size, op = s.pawns[o], seen = {}, scored = [];
      var r0 = Math.floor(op / size), c0 = op % size;
      DIRS.forEach(function (d) { if (inb(s, r0 + d[0], c0 + d[1])) steps.push([op, idx(s, r0 + d[0], c0 + d[1])]); });
      var d0o = dist(s, o), d0m = dist(s, p);
      steps.forEach(function (st) {
        wallsCutting(s, st[0], st[1]).forEach(function (w) {
          var key = w.o + w.at;
          if (seen[key]) return; seen[key] = 1;
          if (!canWall(s, w.o, w.at, p)) return;
          var arr = w.o === 'h' ? s.hw : s.vw;
          arr[w.at] = p + 1;
          var gain = dist(s, o) - d0o - (dist(s, p) - d0m);
          arr[w.at] = 0;
          // a rival 1-2 steps from winning: every wall on its route is worth a look, even one that costs us a step too
          if (gain >= TUNE.minGain || d0o <= 2) scored.push({ type: 'block', o: w.o, at: w.at, k: d0o <= 2 ? Math.max(gain, 1) + 2 : gain });
        });
      });
      scored.sort(function (a, b) { return b.k - a.k; });
      acts = acts.concat(scored.slice(0, maxWalls));
    }
    acts = acts.concat(eraseCandidates(s, 2));
    if (!acts.length) acts = legalActions(s);
    var dm = distField(s, p);
    acts.forEach(function (a) { if (a.type === 'move') a.k = 50 - dm[a.to] * 2; else if (a.type === 'block' || a.type === 'erase') a.k = 20 + a.k * 5; else a.k = -99; });
    acts.sort(function (a, b) { return b.k - a.k; });
    return acts;
  }
  function expertAction(s, opts) {
    opts = opts || {};
    var budget = opts.timeMs || (s.size === 9 ? 900 : 600), deadline = Date.now() + budget;
    var maxDepth = opts.maxDepth || 8, width = opts.width || (s.size === 9 ? TUNE.width9 : TUNE.width7);
    var maxNodes = opts.maxNodes || 0;                       // tournaments: a fixed node budget makes games reproducible
    var rng = opts.rng || Math.random, me = s.turn;
    var nodes = 0, timeUp = false;
    function negamax(n, depth, alpha, beta) {
      if ((++nodes & 255) === 0 && (maxNodes ? nodes > maxNodes : Date.now() > deadline)) timeUp = true;
      if (timeUp) return 0;
      if (n.winner !== null || depth === 0) return evaluateX(n, n.turn);
      var acts = searchCandidates(n, width), best = -Infinity;
      for (var i = 0; i < acts.length; i++) {
        var val = -negamax(applyFast(n, acts[i]), depth - 1, -beta, -alpha);
        if (timeUp) return 0;
        if (val > best) best = val;
        if (val > alpha) alpha = val;
        if (alpha >= beta) break;
      }
      return best;
    }
    // at the root only forward moves are offered (no backward / wasted steps); walls and erasers as usual
    var fwd = goodMoves(s), rootActs = searchCandidates(s, width + 2).filter(function (a) { return a.type !== 'move' || fwd.indexOf(a.to) >= 0; });
    if (!rootActs.length) rootActs = searchCandidates(s, width + 2);
    var bestAct = rootActs[0], bestDepth = 0, bestScores = null;
    // repetition (2026-12-01): a move that recreates an earlier position costs points; making the same position a
    // third time costs a lot, so another move is chosen whenever one exists
    function repPenalty(a) {
      var c = seenCount(s, posKey(applyFast(s, a)));
      return c >= 2 ? TUNE.repeat3 : c * TUNE.repeat;
    }
    var pen = rootActs.map(repPenalty), penOf = function (a) { return pen[rootActs0.indexOf(a)]; }, rootActs0 = rootActs.slice();
    for (var depth = 1; depth <= maxDepth; depth++) {
      var beta = Infinity, cur = null, curVal = -Infinity, scores = [];
      for (var i = 0; i < rootActs.length; i++) {
        // window kept TUNE.margin below the best so far, so every near-best move gets an exact score
        var lo = curVal === -Infinity ? -Infinity : curVal - TUNE.margin - 1;
        var raw = -negamax(applyFast(s, rootActs[i]), depth - 1, -beta, -(lo + penOf(rootActs[i])));
        if (timeUp) break;
        var v = Math.abs(raw) > 50000 ? raw : raw - penOf(rootActs[i]);
        scores.push({ a: rootActs[i], v: v });
        if (v > curVal) { curVal = v; cur = rootActs[i]; }
      }
      if (timeUp) break;
      bestAct = cur; bestDepth = depth; bestScores = scores;
      scores.sort(function (a, b) { return b.v - a.v; });
      rootActs = scores.map(function (x) { return x.a; });
      if (Math.abs(curVal) > 50000) break; // forced win/loss found
    }
    // variety (2026-12-01): pick at random among the moves scoring within TUNE.margin of the best, so Expert does not
    // repeat the same game every time. A forced win is always taken.
    if (bestScores && bestScores.length > 1 && Math.abs(bestScores[0].v) < 50000) {
      var top = bestScores[0].v, near = bestScores.filter(function (x) { return x.v >= top - TUNE.margin; });
      bestAct = near[Math.floor(rng() * near.length)].a;
    }
    expertAction.lastInfo = { depth: bestDepth, nodes: nodes, me: me };
    var a = bestAct;
    return a.type === 'move' ? { type: 'move', to: a.to } : a.type === 'block' || a.type === 'erase' ? { type: a.type, o: a.o, at: a.at } : { type: 'pass' };
  }

  /** Can the player to move win with a single step right now? */
  function winsNow(s) {
    var t = moveTargets(s), g = s.goals[s.turn];
    for (var i = 0; i < t.length; i++) if (Math.floor(t[i] / s.size) === g) return true;
    return false;
  }
  function chooseAction(s, level, rng, opts) {
    rng = rng || Math.random;
    var me = s.turn, acts;
    // Always take an immediate win.
    var moves = moveTargets(s);
    for (var i = 0; i < moves.length; i++) {
      if (Math.floor(moves[i] / s.size) === s.goals[me]) return { type: 'move', to: moves[i] };
    }
    var eo = {}, k; for (k in (opts || {})) eo[k] = opts[k]; eo.rng = rng;
    if (level === 'expert') return expertAction(s, eo);
    // Hard (2026-12-01): the Expert search, but only 3 moves deep and with a shorter budget. Clearly stronger than
    // Normal, clearly weaker than Expert (see tools/wayblocker-tournament.js).
    if (level === 'hard') {
      eo.maxDepth = 3; if (!eo.maxNodes) eo.timeMs = eo.timeMs || (s.size === 9 ? 450 : 300);
      else eo.maxNodes = Math.round(eo.maxNodes / 3);
      return expertAction(s, eo);
    }
    if (level === 'easy') {
      // Easy: always walks a shortest route (never backward), places a wall only now and then and only one that
      // really slows the rival down, never uses erasers. Its weakness is that it hardly defends.
      var fwd = goodMoves(s);
      if (s.stock[me] > 0 && rng() < 0.1) {
        var d0 = dist(s, 1 - me), bl = candidates(s, false).filter(function (a) {
          if (a.type !== 'block') return false;
          var arr = a.o === 'h' ? s.hw : s.vw; arr[a.at] = me + 1; var g = dist(s, 1 - me) - d0; arr[a.at] = 0;
          return g >= 2;
        });
        if (bl.length) return bl[Math.floor(rng() * bl.length)];
      }
      if (fwd.length) return { type: 'move', to: fwd[Math.floor(rng() * fwd.length)] };
      acts = legalActions(s);
      return acts[Math.floor(rng() * acts.length)];
    }
    acts = candidates(s, true);
    // normal: one ply + a little noise so games differ. Basic safety (2026-12-01): never hand the rival a win on its
    // very next move when some other action avoids it.
    var safe = acts.filter(function (a) { var n = applyFast(s, a); return n.winner !== null || !winsNow(n); });
    if (safe.length) acts = safe;
    return pickBest(acts.map(function (a) { return { a: a, v: evaluate(applyFast(s, a), me) + rng() * 2 }; }), rng);
  }

  var api = {
    createState: createState, clone: clone, bfs: bfs, dist: dist, moveTargets: moveTargets, wallBetween: wallBetween,
    canWall: canWall, canBlock: canBlock, goodMoves: goodMoves, canErase: canErase, eraseTargets: eraseTargets, ERASERS: ERASERS, wallTargets: wallTargets, blockTargets: blockTargets, wallsCutting: wallsCutting,
    legalActions: legalActions, isLegal: isLegal, apply: apply, evaluate: evaluate, chooseAction: chooseAction,
    rc: rc, idx: idx, slot: slot, evaluateX: evaluateX, posKey: posKey, seenCount: seenCount, shortestRouteCells: shortestRouteCells, expertAction: expertAction,
    LEVELS: ['easy', 'normal', 'hard', 'expert'], TUNE: TUNE, RULES: 'walls', MAX_WALLS: MAX_WALLS, wallsFor: wallsFor
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PathforgeCore = api;
})(typeof self !== 'undefined' ? self : this);
