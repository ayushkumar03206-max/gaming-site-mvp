// AI tournament for WAYBLOCKER (Pathforge core): node tools/wayblocker-tournament.js levelA levelB games size [--time]
// Expert searches a fixed number of nodes here (EXPERT_NODES, about its in-game strength), so the same seeds give the
// same games. --time uses the real 600/900 ms clock like the browser (then results vary with machine load).
'use strict';
const C = require('../games/pathforge/pathforge-core.js');
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const USE_CLOCK = process.argv.includes('--time');
const EXPERT_NODES = { 7: 9000, 9: 9000 };
function play(lv0, lv1, size, seed) {
  const rng = mulberry(seed); let s = C.createState({ size }); let think = [0, 0], moves = [0, 0];
  while (s.winner === null) {
    const lv = s.turn === 0 ? lv0 : lv1, t0 = Date.now();
    const a = C.chooseAction(s, lv, rng, lv === 'expert' && !USE_CLOCK ? { maxNodes: EXPERT_NODES[size] } : undefined);
    think[s.turn] += Date.now() - t0; moves[s.turn]++;
    s = C.apply(s, a);
  }
  return { winner: s.winner, ply: s.ply, avgMs: [think[0] / Math.max(1, moves[0]), think[1] / Math.max(1, moves[1])] };
}
function match(a, b, games, size) {
  // each pairing plays both colours equally
  const same = a === b, res = same ? { cyan: 0, magenta: 0, draw: 0 } : { [a]: 0, [b]: 0, draw: 0 };
  let ms = { [a]: 0, [b]: 0 }, n = { [a]: 0, [b]: 0 }, plies = 0, maxPlies = 0, colour = { cyan: 0, magenta: 0 };
  for (let g = 0; g < games; g++) {
    const swap = g % 2 === 1, l0 = swap ? b : a, l1 = swap ? a : b;
    const r = play(l0, l1, size, 1000 + g);
    if (r.winner === 'draw') res.draw++;
    else { colour[r.winner === 0 ? 'cyan' : 'magenta']++; if (!same) res[r.winner === 0 ? l0 : l1]++; }
    if (same && r.winner !== 'draw') res[r.winner === 0 ? 'cyan' : 'magenta']++;
    plies += r.ply; maxPlies = Math.max(maxPlies, r.ply);
    ms[l0] += r.avgMs[0]; ms[l1] += r.avgMs[1]; n[l0]++; n[l1]++;
  }
  return { res, winsByColour: colour, avgTurns: +(plies / games).toFixed(1), maxTurns: maxPlies,
    avgMs: { [a]: +(ms[a] / n[a]).toFixed(1), [b]: +(ms[b] / n[b]).toFixed(1) } };
}
if (require.main === module) {
  const [a, b, games, size] = process.argv.slice(2).filter(x => x !== '--time');
  console.log(a, 'vs', b, size + 'x' + size, JSON.stringify(match(a, b, +games || 20, +size || 7)));
}
module.exports = { play, match };
