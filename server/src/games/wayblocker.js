'use strict';
// Wayblocker (game slug "pathforge"): the server keeps the authoritative match and validates every action with
// the same rules engine the browser uses (games/pathforge/pathforge-core.js).
const C = require('../../../games/pathforge/pathforge-core.js');

/** Seat 0 (room host) plays Cyan (player 0, moves first) in odd matches and Magenta in even matches. */
function colorOf(state, seat) { return (seat + state.matchNo + 1) % 2; }

module.exports = {
  id: 'pathforge',
  title: 'Wayblocker',
  minPlayers: 2,
  maxPlayers: 2,
  model: 'turn-based',

  /** Room settings the host may choose. Anything else is dropped. */
  cleanOptions(o) { return { size: o && Number(o.size) === 9 ? 9 : 7 }; },

  /** opts.size: 7 or 9 (from cleanOptions; defaults to 7). */
  createMatch(matchNo, opts) {
    const size = opts && opts.size === 9 ? 9 : 7;
    return { matchNo, game: C.createState({ size }), actions: [], forfeit: null };
  },

  applyAction(state, seat, action) {
    if (state.forfeit || state.game.winner !== null) return { ok: false, reason: 'game-over' };
    if (colorOf(state, seat) !== state.game.turn) return { ok: false, reason: 'not-your-turn' };
    if (!action || typeof action !== 'object') return { ok: false, reason: 'bad-action' };
    let a;
    if (action.type === 'move' && Number.isInteger(action.to)) a = { type: 'move', to: action.to };
    else if (action.type === 'block' && Number.isInteger(action.at) && (action.o === 'h' || action.o === 'v')) a = { type: 'block', o: action.o, at: action.at };
    else if (action.type === 'erase' && Number.isInteger(action.at) && (action.o === 'h' || action.o === 'v')) a = { type: 'erase', o: action.o, at: action.at };
    else if (action.type === 'pass') a = { type: 'pass' };
    else return { ok: false, reason: 'bad-action' };
    if (!C.isLegal(state.game, a)) return { ok: false, reason: 'illegal' };
    state.game = C.apply(state.game, a);
    state.actions.push(a);
    // a player with no move and no legal block passes automatically
    if (state.game.winner === null) {
      const acts = C.legalActions(state.game);
      if (acts.length === 1 && acts[0].type === 'pass') { state.game = C.apply(state.game, acts[0]); state.actions.push(acts[0]); }
    }
    return { ok: true };
  },

  publicState(state) {
    const g = state.game;
    return {
      size: g.size, hw: g.hw.slice(), vw: g.vw.slice(), sparks: g.sparks.slice(), pawns: g.pawns.slice(), goals: g.goals.slice(),
      stock: g.stock.slice(), maxWalls: g.maxWalls, erasers: (g.erasers || [0, 0]).slice(), turn: g.turn, winner: g.winner, ply: g.ply, maxPly: g.maxPly, last: g.last,
      colors: [colorOf(state, 0), colorOf(state, 1)], actions: state.actions.slice()
    };
  },

  result(state) {
    if (state.forfeit) return state.forfeit;
    const w = state.game.winner;
    if (w === null) return null;
    if (w === 'draw') return { winnerSeat: null, reason: 'turn limit' };
    return { winnerSeat: colorOf(state, 0) === w ? 0 : 1, reason: 'reached the goal row' };
  },

  forfeit(state, seat, reason) {
    if (!this.result(state)) state.forfeit = { winnerSeat: 1 - seat, reason };
    return this.result(state);
  },

  colorOf
};
