'use strict';
const C = require('../games/pathforge/pathforge-core.js'); const T = require('./wayblocker-tournament.js');
const variants = JSON.parse(process.argv[2]); const games = +process.argv[3] || 10;
for (const v of variants) {
  Object.assign(C.TUNE, { lead: 30, stockBase: 45, stockClose: 0, spark: 2, minGain: 1, width7: 7, width9: 6 }, v);
  const sizes = (process.argv[4] || '7,9').split(',').map(Number); const R = {}; for (const z of sizes) R[z] = T.match('hard', 'expert', games, z);
  console.log(JSON.stringify(v), Object.entries(R).map(([z, r]) => z + 'x' + z + ' ' + JSON.stringify(r.res) + ' ' + r.avgMs.expert + 'ms').join(' | '));
}
