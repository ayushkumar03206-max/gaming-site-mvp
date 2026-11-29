/* Pathforge rules engine + AI. No DOM. Works in browsers and Node (for tests).
 *
 * Rules
 *  - Square board (7x7 or 9x9). Player 0 (cyan) starts bottom-centre, goal = top row.
 *    Player 1 (magenta) starts top-centre, goal = bottom row.
 *  - A turn is ONE of:
 *      move  : step to an orthogonal neighbour that is on the board and not blocked.
 *              If the rival stands there, you may vault straight over onto the cell
 *              beyond (must be on the board and not blocked).
 *      block : forge a crystal block on an empty cell (not a pawn, not a spark),
 *              using one block from your stock. The block may not leave either
 *              runner without a route to its goal (pawns are ignored for this check).
 *      pass  : only legal when you have no move and no legal block.
 *  - Stepping onto a spark consumes it and gives +1 block.
 *  - First to reach the goal row wins. After maxPly turns the game is a draw.
 */
(function (root) {
  'use strict';

  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function createState(opts) {
    opts = opts || {};
    var size = opts.size === 9 ? 9 : 7;
    var mid = (size - 1) >> 1;
    var n = size * size;
    var blocks = new Array(n).fill(0);
    var sparks = new Array(n).fill(0);
    // Sparks are 180°-rotationally symmetric so both sides get the same chances.
    var sp = size === 9 ? [[3, 1], [5, 7], [4, 4], [2, 6], [6, 2]] : [[2, 1], [4, 5], [3, 3]];
    sp.forEach(function (rc) { sparks[rc[0] * size + rc[1]] = 1; });
    var stock = opts.blocks != null ? opts.blocks : (size === 9 ? 8 : 5);
    return {
      size: size,
      blocks: blocks,
      sparks: sparks,
      pawns: [(size - 1) * size + mid, mid],
      goals: [0, size - 1],
      stock: [stock, stock],
      turn: 0,
      winner: null,
      ply: 0,
      maxPly: opts.maxPly || size * size * 3,
      last: null
    };
  }

  function clone(s) {
    return {
      size: s.size, blocks: s.blocks.slice(), sparks: s.sparks.slice(), pawns: s.pawns.slice(),
      goals: s.goals.slice(), stock: s.stock.slice(), turn: s.turn, winner: s.winner, ply: s.ply,
      maxPly: s.maxPly, last: s.last
    };
  }

  function rc(s, i) { return [Math.floor(i / s.size), i % s.size]; }
  function idx(s, r, c) { return r * s.size + c; }
  function inb(s, r, c) { return r >= 0 && c >= 0 && r < s.size && c < s.size; }

  /* BFS from cell `from` to goal row of player p. Pawns are ignored.
   * Returns {dist, path} where path excludes the start cell; dist=Infinity when sealed. */
  function bfs(s, p, from, blocks) {
    blocks = blocks || s.blocks;
    var start = from == null ? s.pawns[p] : from;
    var goal = s.goals[p], size = s.size;
    if (Math.floor(start / size) === goal) return { dist: 0, path: [] };
    var prev = new Array(size * size).fill(-1);
    var seen = new Array(size * size).fill(false);
    var q = [start], head = 0;
    seen[start] = true;
    while (head < q.length) {
      var cur = q[head++], r = Math.floor(cur / size), c = cur % size;
      for (var d = 0; d < 4; d++) {
        var nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        var ni = nr * size + nc;
        if (seen[ni] || blocks[ni]) continue;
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
      var r = r0 + DIRS[d][0], c = c0 + DIRS[d][1];
      if (!inb(s, r, c)) continue;
      var i = idx(s, r, c);
      if (s.blocks[i]) continue;
      if (i === opp) {
        var r2 = r + DIRS[d][0], c2 = c + DIRS[d][1];
        if (inb(s, r2, c2) && !s.blocks[idx(s, r2, c2)]) out.push(idx(s, r2, c2));
        continue;
      }
      out.push(i);
    }
    return out;
  }

  function canBlock(s, i, p) {
    if (p == null) p = s.turn;
    if (s.winner !== null || s.stock[p] <= 0) return false;
    if (i < 0 || i >= s.blocks.length) return false;
    if (s.blocks[i] || s.sparks[i] || i === s.pawns[0] || i === s.pawns[1]) return false;
    s.blocks[i] = 1;
    var ok = bfs(s, 0).dist !== Infinity && bfs(s, 1).dist !== Infinity;
    s.blocks[i] = 0;
    return ok;
  }

  function blockTargets(s, p) {
    var out = [];
    for (var i = 0; i < s.blocks.length; i++) if (canBlock(s, i, p)) out.push(i);
    return out;
  }

  function legalActions(s) {
    if (s.winner !== null) return [];
    var acts = moveTargets(s).map(function (t) { return { type: 'move', to: t }; });
    blockTargets(s).forEach(function (b) { acts.push({ type: 'block', at: b }); });
    if (!acts.length) acts.push({ type: 'pass' });
    return acts;
  }

  function isLegal(s, a) {
    if (!a || s.winner !== null) return false;
    if (a.type === 'move') return moveTargets(s).indexOf(a.to) >= 0;
    if (a.type === 'block') return canBlock(s, a.at);
    if (a.type === 'pass') return moveTargets(s).length === 0 && blockTargets(s).length === 0;
    return false;
  }

  /* Returns a NEW state. Throws on illegal actions. */
  function apply(s, a) {
    if (!isLegal(s, a)) throw new Error('Illegal action: ' + JSON.stringify(a));
    var n = clone(s), p = s.turn;
    if (a.type === 'move') {
      n.pawns[p] = a.to;
      if (n.sparks[a.to]) { n.sparks[a.to] = 0; n.stock[p]++; }
      if (Math.floor(a.to / n.size) === n.goals[p]) n.winner = p;
    } else if (a.type === 'block') {
      n.blocks[a.at] = p + 1; n.stock[p]--; // remembers who placed it (truthy either way)
    }
    n.last = { player: p, type: a.type, cell: a.type === 'move' ? a.to : a.at };
    n.ply++;
    if (n.winner === null && n.ply >= n.maxPly) n.winner = 'draw';
    n.turn = 1 - p;
    return n;
  }

  /* ------------------------------ AI ------------------------------ */
  function evaluate(s, me) {
    if (s.winner === me) return 10000 - s.ply;
    if (s.winner === 1 - me) return -10000 + s.ply;
    if (s.winner === 'draw') return 0;
    var dm = dist(s, me), dop = dist(s, 1 - me);
    // Race lead: the side to move effectively gets one step for free.
    var lead = dop - dm + (s.turn === me ? 1 : 0);
    return lead * 10 + (s.stock[me] - s.stock[1 - me]) * 4 + (lead > 0 ? 6 : -6);
  }

  // Candidate actions: all moves + blocks on/near the opponent's shortest path.
  function candidates(s, wide) {
    var p = s.turn, acts = moveTargets(s).map(function (t) { return { type: 'move', to: t }; });
    if (s.stock[p] > 0) {
      var path = bfs(s, 1 - p).path, seen = {};
      path.forEach(function (cell) {
        var list = [cell];
        if (wide) {
          var r = Math.floor(cell / s.size), c = cell % s.size;
          DIRS.forEach(function (d) { if (inb(s, r + d[0], c + d[1])) list.push(idx(s, r + d[0], c + d[1])); });
        }
        list.forEach(function (x) { if (!seen[x] && canBlock(s, x)) { seen[x] = 1; acts.push({ type: 'block', at: x }); } });
      });
    }
    if (!acts.length) acts = legalActions(s);
    return acts;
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
   * Candidate actions per node: every move, plus the most damaging legal blocks on ANY of the rival's
   * shortest routes (and next to the rival), ranked by how much they lengthen the rival's route versus
   * our own. Evaluation: race lead (route lengths, with tempo), remaining blocks weighted by how close the
   * race is, and a small pull toward sparks that are on the way. */
  function distField(s, p) {
    // distance from every cell to player p's goal row (multi-source BFS from the goal row)
    var size = s.size, n = size * size, d = new Array(n).fill(Infinity), q = [], head = 0, g = s.goals[p];
    for (var c = 0; c < size; c++) { var gi = g * size + c; if (!s.blocks[gi]) { d[gi] = 0; q.push(gi); } }
    while (head < q.length) {
      var cur = q[head++], r = Math.floor(cur / size), cc = cur % size;
      for (var k = 0; k < 4; k++) {
        var nr = r + DIRS[k][0], nc = cc + DIRS[k][1];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        var ni = nr * size + nc;
        if (s.blocks[ni] || d[ni] !== Infinity) continue;
        d[ni] = d[cur] + 1; q.push(ni);
      }
    }
    return d;
  }
  function fromField(s, start) {
    var size = s.size, d = new Array(size * size).fill(Infinity), q = [start], head = 0;
    d[start] = 0;
    while (head < q.length) {
      var cur = q[head++], r = Math.floor(cur / size), c = cur % size;
      for (var k = 0; k < 4; k++) {
        var nr = r + DIRS[k][0], nc = c + DIRS[k][1];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        var ni = nr * size + nc;
        if (s.blocks[ni] || d[ni] !== Infinity) continue;
        d[ni] = d[cur] + 1; q.push(ni);
      }
    }
    return d;
  }
  /** Cells that lie on at least one shortest route of player p (pawns ignored, like the rules). */
  function shortestRouteCells(s, p) {
    var toGoal = distField(s, p), from = fromField(s, s.pawns[p]), D = toGoal[s.pawns[p]], out = [];
    if (D === Infinity) return out;
    for (var i = 0; i < toGoal.length; i++) if (i !== s.pawns[p] && from[i] + toGoal[i] === D) out.push(i);
    return out;
  }
  // Apply an action already known to be legal (search only: skips the legality BFS).
  function applyFast(s, a) {
    var n = clone(s), p = s.turn;
    if (a.type === 'move') {
      n.pawns[p] = a.to;
      if (n.sparks[a.to]) { n.sparks[a.to] = 0; n.stock[p]++; }
      if (Math.floor(a.to / n.size) === n.goals[p]) n.winner = p;
    } else if (a.type === 'block') { n.blocks[a.at] = p + 1; n.stock[p]--; }
    n.last = { player: p, type: a.type, cell: a.type === 'move' ? a.to : a.at };
    n.ply++;
    if (n.winner === null && n.ply >= n.maxPly) n.winner = 'draw';
    n.turn = 1 - p;
    return n;
  }
  // tuned with tools/tune.js (Expert vs Hard tournaments): a blocker in hand is worth ~1.5 steps of race lead
  var TUNE = { lead: 30, stockBase: 45, stockClose: 0, spark: 2, minGain: 1, width7: 7, width9: 6 };
  function evaluateX(s, me) {
    if (s.winner === me) return 100000 - s.ply;
    if (s.winner === 1 - me) return -100000 + s.ply;
    if (s.winner === 'draw') return 0;
    var dm = dist(s, me), dop = dist(s, 1 - me);
    var lead = dop - dm + (s.turn === me ? 1 : 0);              // the side to move is one step ahead
    var close = Math.max(1, Math.min(dm, dop));                 // blocks matter more the closer the race
    var stockV = (s.stock[me] - s.stock[1 - me]) * (TUNE.stockBase + TUNE.stockClose / close);
    var v = lead * TUNE.lead + stockV;
    // small pull toward a spark that is (almost) on our way
    var best = Infinity, size = s.size;
    for (var i = 0; i < s.sparks.length; i++) if (s.sparks[i]) {
      var m = Math.abs(Math.floor(i / size) - Math.floor(s.pawns[me] / size)) + Math.abs(i % size - s.pawns[me] % size);
      if (m < best) best = m;
    }
    if (best < 3) v += (3 - best) * TUNE.spark;
    return v;
  }
  function searchCandidates(s, maxBlocks) {
    var p = s.turn, o = 1 - p, acts = [];
    moveTargets(s, p).forEach(function (t) { acts.push({ type: 'move', to: t, k: 0 }); });
    if (s.stock[p] > 0 && maxBlocks > 0) {
      var set = {}, list = shortestRouteCells(s, o), size = s.size, op = s.pawns[o];
      var r0 = Math.floor(op / size), c0 = op % size;
      DIRS.forEach(function (d) { var r = r0 + d[0], c = c0 + d[1]; if (inb(s, r, c)) list.push(r * size + c); });
      var d0o = dist(s, o), d0m = dist(s, p), scored = [];
      list.forEach(function (x) {
        if (set[x] || !canBlock(s, x, p)) return; set[x] = 1;
        s.blocks[x] = p + 1;
        var gain = dist(s, o) - d0o - (dist(s, p) - d0m);
        s.blocks[x] = 0;
        if (gain >= TUNE.minGain) scored.push({ type: 'block', at: x, k: gain });
      });
      scored.sort(function (a, b) { return b.k - a.k; });
      acts = acts.concat(scored.slice(0, maxBlocks));
    }
    if (!acts.length) acts = legalActions(s);
    // order: winning/approaching moves first, then the strongest blocks
    var dm = distField(s, p);
    acts.forEach(function (a) { if (a.type === 'move') a.k = 50 - dm[a.to] * 2; else if (a.type === 'block') a.k = 20 + a.k * 5; else a.k = -99; });
    acts.sort(function (a, b) { return b.k - a.k; });
    return acts;
  }
  function expertAction(s, opts) {
    opts = opts || {};
    var me = s.turn, budget = opts.timeMs || (s.size === 9 ? 900 : 600), deadline = Date.now() + budget;
    var maxDepth = opts.maxDepth || 8, width = opts.width || (s.size === 9 ? TUNE.width9 : TUNE.width7);
    var nodes = 0, timeUp = false;
    function negamax(n, depth, alpha, beta) {
      if ((++nodes & 255) === 0 && Date.now() > deadline) { timeUp = true; }
      if (timeUp) return 0;
      if (n.winner !== null || depth === 0) { var v = evaluateX(n, n.turn); return v; }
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
    var rootActs = searchCandidates(s, width + 2), bestAct = rootActs[0], bestDepth = 0;
    for (var depth = 1; depth <= maxDepth; depth++) {
      var alpha = -Infinity, beta = Infinity, cur = null, curVal = -Infinity, scores = [];
      for (var i = 0; i < rootActs.length; i++) {
        var v = -negamax(applyFast(s, rootActs[i]), depth - 1, -beta, -alpha);
        if (timeUp) break;
        scores.push({ a: rootActs[i], v: v });
        if (v > curVal) { curVal = v; cur = rootActs[i]; }
        if (v > alpha) alpha = v;
      }
      if (timeUp) break;
      bestAct = cur; bestDepth = depth;
      // principal variation first at the next depth
      scores.sort(function (a, b) { return b.v - a.v; });
      rootActs = scores.map(function (x) { return x.a; });
      if (Math.abs(curVal) > 50000) break; // forced win/loss found
    }
    expertAction.lastInfo = { depth: bestDepth, nodes: nodes };
    var a = bestAct;
    return a.type === 'move' ? { type: 'move', to: a.to } : a.type === 'block' ? { type: 'block', at: a.at } : { type: 'pass' };
  }

  function chooseAction(s, level, rng, opts) {
    rng = rng || Math.random;
    var me = s.turn, acts;
    // Always take an immediate win.
    var moves = moveTargets(s);
    for (var i = 0; i < moves.length; i++) {
      if (Math.floor(moves[i] / s.size) === s.goals[me]) return { type: 'move', to: moves[i] };
    }
    if (level === 'expert') return expertAction(s, opts);
    if (level === 'easy') {
      var path = bfs(s, me).path, roll = rng();
      if (roll < 0.12 && s.stock[me] > 0) {
        var bl = candidates(s, false).filter(function (a) { return a.type === 'block'; });
        if (bl.length) return bl[Math.floor(rng() * bl.length)];
      }
      if (roll < 0.75 && path.length && moves.indexOf(path[0]) >= 0) return { type: 'move', to: path[0] };
      // fall back to any move that doesn't make things worse, else anything
      acts = moves.length ? moves.map(function (t) { return { type: 'move', to: t }; }) : legalActions(s);
      return acts[Math.floor(rng() * acts.length)];
    }
    acts = candidates(s, level === 'hard');
    if (level === 'hard') {
      var scored = acts.map(function (a) {
        var n = apply(s, a);
        if (n.winner !== null) return { a: a, v: evaluate(n, me) };
        var worst = Infinity, replies = candidates(n, true);
        for (var j = 0; j < replies.length; j++) {
          var v = evaluate(apply(n, replies[j]), me);
          if (v < worst) worst = v;
        }
        return { a: a, v: worst + rng() * 0.5 };
      });
      return pickBest(scored, rng);
    }
    // normal: one ply + a little noise so games differ
    return pickBest(acts.map(function (a) { return { a: a, v: evaluate(apply(s, a), me) + rng() * 2 }; }), rng);
  }

  var api = {
    createState: createState, clone: clone, bfs: bfs, dist: dist, moveTargets: moveTargets,
    canBlock: canBlock, blockTargets: blockTargets, legalActions: legalActions, isLegal: isLegal,
    apply: apply, evaluate: evaluate, chooseAction: chooseAction, rc: rc, idx: idx,
    evaluateX: evaluateX, shortestRouteCells: shortestRouteCells, expertAction: expertAction,
    LEVELS: ['easy', 'normal', 'hard', 'expert'], TUNE: TUNE
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PathforgeCore = api;
})(typeof self !== 'undefined' ? self : this);
