// Corner-safety study for RUSH ARENA: a player who never moves, placed at different spots, legacy vs current spawning.
//   node tools/rush-corners.js [runs]
'use strict';
const L = require('../games/neon-dodge/neon-logic.js');
const runs = +process.argv[2] || 60, CAP = 120, W = 160, H = 100;
const spots = { 'bottom-left corner': [3, 97], 'bottom-right corner': [157, 97], 'bottom centre': [80, 97], 'centre': [80, 50], 'start spot': [80, 75], 'top-left corner': [3, 3] };
function survive(legacy, x, y, seed) {
  const s = L.createRun({ w: W, h: H, seed, legacy });
  s.player.x = x; s.player.y = y;
  while (!s.over && s.t < CAP) L.step(s, 1 / 60, { tx: x, ty: y });
  return { t: s.t, by: s.crashedBy };
}
for (const legacy of [true, false]) {
  console.log(legacy ? '\nLEGACY (Neon Dodge spawning)' : '\nRUSH ARENA (fixed spawning)');
  for (const [name, [x, y]] of Object.entries(spots)) {
    const r = []; const by = {};
    for (let i = 0; i < runs; i++) { const o = survive(legacy, x, y, 1000 + i); r.push(o.t); by[o.by || 'none'] = (by[o.by || 'none'] || 0) + 1; }
    r.sort((a, b) => a - b);
    const avg = r.reduce((a, b) => a + b) / r.length;
    console.log(`  ${name.padEnd(20)} avg ${avg.toFixed(1)}s  median ${r[r.length >> 1].toFixed(1)}s  killed by ${JSON.stringify(by)}`);
  }
}
