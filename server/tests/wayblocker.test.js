'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../src/rooms/roomManager');
const W = require('../src/games/wayblocker');
const C = require('../../games/pathforge/pathforge-core.js');

function setup() {
  let t = 1000;
  const clock = { now: () => t, advance: ms => { t += ms; } };
  return { rm: new RoomManager({ now: clock.now, config: { countdownMs: 3000 } }), clock };
}
function room(rm, clock, options) {
  const a = rm.create({ gameId: 'pathforge', name: 'Asha', options });
  const b = rm.join({ roomId: a.room.id, gameId: 'pathforge', name: 'Ben' });
  assert.ok(a.ok && b.ok);
  rm.setReady(a.room.id, a.player.id, true); rm.setReady(a.room.id, b.player.id, true);
  assert.ok(rm.start(a.room.id, a.player.id).ok); clock.advance(3000);
  return { room: a.room, host: a.player, guest: b.player };
}

test('wayblocker: host chooses the board size; anything else is dropped', () => {
  const { rm, clock } = setup();
  const s = room(rm, clock, { size: 9, evil: '<script>' });
  assert.deepStrictEqual(s.room.options, { size: 9 });
  assert.strictEqual(rm.view(s.room, s.host.id).match.size, 9);
  assert.deepStrictEqual(W.cleanOptions({ size: 'x' }), { size: 7 });
  assert.deepStrictEqual(W.cleanOptions(undefined), { size: 7 });
});

test('wayblocker: turn ownership, legality and block counts are enforced by the server', () => {
  const { rm, clock } = setup();
  const s = room(rm, clock, { size: 7 });
  const m = s.room.match;
  // match 1: host (seat 0) is Cyan and moves first
  assert.strictEqual(W.colorOf(m, 0), 0);
  assert.strictEqual(W.applyAction(m, 1, { type: 'move', to: 3 * 7 + 3 }).reason, 'not-your-turn');
  assert.strictEqual(W.applyAction(m, 0, { type: 'move', to: 0 }).reason, 'illegal', 'not adjacent');
  assert.strictEqual(W.applyAction(m, 0, { type: 'teleport' }).reason, 'bad-action');
  assert.strictEqual(W.applyAction(m, 0, { type: 'block', at: 13 }).reason, 'bad-action', 'a wall needs an orientation');
  assert.strictEqual(W.applyAction(m, 0, { type: 'block', o: 'h', at: 99 }).reason, 'illegal', 'slot outside the board');
  const before = m.game.stock[0];
  assert.ok(W.applyAction(m, 0, { type: 'block', o: 'h', at: 2 * 6 + 3 }).ok);
  assert.strictEqual(m.game.stock[0], before - 1, 'exactly one wall used');
  assert.strictEqual(m.game.hw[2 * 6 + 3], 1, 'wall remembers its owner (player 0 -> 1)');
  assert.strictEqual(W.applyAction(m, 1, { type: 'block', o: 'h', at: 2 * 6 + 2 }).reason, 'illegal', 'overlapping wall refused');
  assert.strictEqual(W.applyAction(m, 0, { type: 'move', to: 5 * 7 + 3 }).reason, 'not-your-turn', 'no double move');
  const pub = W.publicState(m);
  assert.deepStrictEqual(pub.actions, [{ type: 'block', o: 'h', at: 15 }]);
  assert.strictEqual(pub.hw[15], 1); assert.ok(!('blocks' in pub));
  assert.strictEqual(pub.turn, 1);
});

test('wayblocker: a full match ends with the right winner and colours swap on rematch', () => {
  const { rm, clock } = setup();
  const s = room(rm, clock, { size: 7 });
  let m = s.room.match, guard = 0;
  while (!W.result(m) && guard++ < 300) {
    const seat = W.colorOf(m, 0) === m.game.turn ? 0 : 1;
    const a = C.chooseAction(m.game, 'normal', () => 0.3);
    assert.ok(W.applyAction(m, seat, a).ok, JSON.stringify(a));
  }
  const r = W.result(m);
  assert.ok(r && (r.winnerSeat === 0 || r.winnerSeat === 1 || r.winnerSeat === null));
  // replaying the recorded actions from a fresh board reproduces the final state exactly
  let g = C.createState({ size: 7 });
  W.publicState(m).actions.forEach(a => { g = C.apply(g, a); });
  assert.deepStrictEqual(g.pawns, m.game.pawns); assert.deepStrictEqual(g.hw, m.game.hw); assert.deepStrictEqual(g.vw, m.game.vw); assert.strictEqual(g.winner, m.game.winner);
  const next = W.createMatch(2, { size: 7 });
  assert.strictEqual(W.colorOf(next, 0), 1, 'host plays Magenta in match 2');
});

test('wayblocker: leaving forfeits only while the match is on', () => {
  const m = W.createMatch(1, { size: 7 });
  assert.deepStrictEqual(W.forfeit(m, 0, 'opponent left'), { winnerSeat: 1, reason: 'opponent left' });
  assert.strictEqual(W.applyAction(m, 0, { type: 'move', to: 41 }).reason, 'game-over');
});

test('wayblocker: the server accepts erasers, checks them and never refunds the wall', () => {
  const { rm, clock } = setup();
  const s = room(rm, clock, { size: 7 });
  const m = s.room.match;
  assert.ok(W.applyAction(m, 0, { type: 'block', o: 'h', at: 2 * 6 + 3 }).ok);
  assert.strictEqual(W.applyAction(m, 1, { type: 'erase', o: 'v', at: 2 * 6 + 3 }).reason, 'illegal', 'no wall there');
  assert.strictEqual(W.applyAction(m, 1, { type: 'erase', at: 15 }).reason, 'bad-action', 'needs an orientation');
  assert.ok(W.applyAction(m, 1, { type: 'erase', o: 'h', at: 2 * 6 + 3 }).ok, 'rival wall erased');
  const pub = W.publicState(m);
  assert.deepStrictEqual(pub.erasers, [2, 1]);
  assert.deepStrictEqual(pub.stock, [6, 7], 'no refund');
  assert.strictEqual(pub.hw[15], 0);
  assert.deepStrictEqual(pub.actions[1], { type: 'erase', o: 'h', at: 15 });
});

test('wayblocker: the server tracks position history but never sends it to players', () => {
  const { rm, clock } = setup();
  const s = room(rm, clock, { size: 7 });
  const m = s.room.match;
  assert.ok(W.applyAction(m, 0, { type: 'move', to: 5 * 7 + 3 }).ok);
  assert.ok(m.game.hist && Object.keys(m.game.hist).length === 2, 'start + one move');
  assert.ok(!('hist' in W.publicState(m)));
});
