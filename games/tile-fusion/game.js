/* Number Melt: sliding-merge number puzzle with undo, saved game and swipe. DOM grid. */
(function () {
  'use strict';
  var K = window.GLKit, F = window.FusionLogic, $ = K.$;
  K.init('Number Melt');
  if (!F) { K.fail('Number Melt could not start.'); return; }

  var SAVE = 'gl_fusion_save', best = K.best('gl_fusion_best');
  var g = null, mode = 'title', cells = [];
  var screens = K.screens(['title', 'won', 'over']);

  // Original palette: value -> hue walk from blue through violet and pink to gold.
  function colour(v) {
    if (!v) return '';
    var step = Math.log2(v); // 1..
    var hue = (220 + step * 24) % 360, light = Math.max(34, 58 - step * 1.6);
    return 'hsl(' + hue + ' 70% ' + light + '%)';
  }

  // video of the game for "Post on social media" / download (GLKit.clip), 2026-12-01
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawFusion(c, st, x, y, size) {
    var n = Math.round(Math.sqrt(st.grid.length)), gap = size * 0.025, cs = (size - gap * (n + 1)) / n;
    c.fillStyle = '#ffd23f'; rrect(c, x - 4, y - 4, size + 8, size + 8, size * 0.04); c.fill();
    c.fillStyle = '#141838'; rrect(c, x, y, size, size, size * 0.035); c.fill();
    st.grid.forEach(function (v, i) {
      var tx = x + gap + (i % n) * (cs + gap), ty = y + gap + Math.floor(i / n) * (cs + gap);
      c.fillStyle = v ? colour(v) : '#1f2550'; rrect(c, tx, ty, cs, cs, cs * 0.12); c.fill();
      if (v) { c.fillStyle = '#fff'; c.font = '900 ' + Math.round(cs * (v < 100 ? 0.46 : v < 1000 ? 0.36 : 0.28)) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), tx + cs / 2, ty + cs / 2 + cs * 0.02); }
    });
  }
  function clipSnap() { K.clip.snap({ grid: g.grid.slice() }); }
  function clipStart() { K.clip.start(drawFusion, { stepMs: 350, endText: function () { return 'Score ' + g.score + ' · biggest tile ' + F.maxTile(g); } }); clipSnap(); }
  (function build() {
    for (var i = 0; i < 16; i++) { var d = document.createElement('div'); d.className = 'cell'; d.setAttribute('role', 'gridcell'); $('board').appendChild(d); cells.push(d); }
  })();

  function render(info) {
    info = info || {};
    g.grid.forEach(function (v, i) {
      var c = cells[i], len = String(v).length;
      c.textContent = v || '';
      c.className = 'cell' + (len >= 3 ? ' n' + Math.min(len, 5) : '') + (v >= 512 ? ' m4' : v >= 128 ? ' m3' : v >= 16 ? ' m2' : v ? ' m1' : '') + (info.spawned === i ? ' pop' : '') + (info.merged && info.merged.indexOf(i) >= 0 ? ' merge' : '');
      c.style.background = colour(v);
      c.style.boxShadow = v >= 128 ? '0 0 ' + Math.min(24, Math.log2(v) * 2) + 'px ' + colour(v) : '';
      c.setAttribute('aria-label', v ? String(v) : 'empty');
    });
    $('score').textContent = g.score; $('best').textContent = Math.max(best.get() || 0, g.score);
    $('undoLeft').textContent = g.undosLeft;
    $('undoBtn').disabled = !g.history.length || g.undosLeft <= 0; $('undoBtn2').disabled = $('undoBtn').disabled;
  }
  function persist() { K.save(SAVE, g.over ? null : { grid: g.grid, score: g.score, moves: g.moves, won: g.won, keepPlaying: g.keepPlaying, undosLeft: g.undosLeft }); }

  function newGame() { g = F.createGame(); mode = 'play'; screens.show(null); render({ spawned: -1 }); persist(); clipStart(); try { $('board').focus(); } catch (e) { /* ignore */ } K.announce('New game.'); }
  function resumeSaved() {
    var s = K.load(SAVE, null); if (!s) return newGame();
    g = F.createGame(); g.grid = s.grid; g.score = s.score; g.moves = s.moves; g.won = s.won; g.keepPlaying = s.keepPlaying; g.undosLeft = s.undosLeft; g.over = !F.canMove(g);
    mode = 'play'; screens.show(null); render(); clipStart(); try { $('board').focus(); } catch (e) { /* ignore */ }
  }

  function slide(dir) {
    if (mode !== 'play') return;
    var was = F.maxTile(g), r = F.move(g, dir);
    if (!r.moved) { K.sound.play('blip'); return; }
    K.sound.play(r.gained ? 'pop' : 'place', r.gained ? Math.min(10, Math.log2(r.gained) - 2) : 0);
    render(r); juice(r, was); best.submit(g.score); persist(); clipSnap();
    if (r.gained) K.announce('Fused for ' + r.gained + '. Score ' + g.score + '.');
    if (g.won && !g.keepPlaying) { mode = 'won'; K.sound.play('win'); screens.show('won'); K.clip.end($('won')); K.announce('2048 reached!'); }
    else if (g.over) {
      mode = 'over'; K.sound.play('lose');
      $('finalScore').textContent = g.score; $('overMax').textContent = 'Biggest tile: ' + F.maxTile(g);
      $('bestOver').textContent = 'Best: ' + best.get(); screens.show('over'); K.announce('No moves left. Score ' + g.score + '.');
    }
  }
  /** Sparks on every merge; the first 128, 256, 512 and 1024 get a cheer. */
  function juice(r, was) {
    var big = Math.max.apply(null, (r.merged || []).map(function (i) { return g.grid[i]; }).concat(0)); // one number per move: the best merge
    (r.merged || []).forEach(function (i) {
      var p = K.fx.at(cells[i]), v = g.grid[i];
      if (v >= 16) K.fx.burst(p.x, p.y, { color: colour(v), n: Math.min(22, 4 + Math.log2(v) * 2) });
      if (v >= 8 && v === big) K.fx.text(p.x, p.y, '+' + v, { size: Math.min(40, 18 + Math.log2(v) * 2), color: '#ffe978' });
    });
    var top = F.maxTile(g); if (top > was && top >= 128 && top < 2048) { K.cheer(top + ' tile!'); K.sound.play('power'); K.fx.shake(0.6); }
  }
  function undo() {
    if (!F.undo(g)) return;
    mode = 'play'; screens.show(null); render(); persist(); K.announce('Move undone. ' + g.undosLeft + ' undos left.');
  }

  var KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', function (e) {
    if (KEYS[e.code]) { e.preventDefault(); slide(KEYS[e.code]); }
    if (e.code === 'KeyZ' || e.code === 'KeyU') undo();
  });
  K.swipe($('board'), slide, 20);
  $('playBtn').addEventListener('click', newGame); $('newBtn').addEventListener('click', newGame); $('newBtn2').addEventListener('click', newGame); $('againBtn').addEventListener('click', newGame);
  $('resumeSaved').addEventListener('click', resumeSaved);
  $('keepBtn').addEventListener('click', function () { g.keepPlaying = true; mode = 'play'; screens.show(null); persist(); });
  $('undoBtn').addEventListener('click', undo); $('undoBtn2').addEventListener('click', undo);
  K.onRestart(newGame); K.muteButton();

  g = F.createGame(); render();
  $('bestTitle').textContent = best.get() ? 'Your best: ' + best.get() : '';
  $('resumeSaved').hidden = !K.load(SAVE, null);
  screens.show('title');
  window.GLDebug = { state: function () { return { mode: mode, score: g.score, moves: g.moves, max: F.maxTile(g), over: g.over, undosLeft: g.undosLeft, grid: g.grid.slice() }; } };
  K.ready();
})();
