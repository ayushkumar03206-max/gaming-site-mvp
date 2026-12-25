/* Game player: lazy iframe, loading/error states, restart, fullscreen, share.
 *
 * Host <-> game protocol (window.postMessage, same origin):
 *   game -> host  {type:'gl:ready'}                 game finished loading
 *   game -> host  {type:'gl:error', message:'...'}  game failed (before ready = load failure)
 *   host -> game  {type:'gl:restart'}               restart the current run
 *
 * Failure detection (a failure is always shown, never hidden):
 *   - gl:error before gl:ready                          -> error state + Retry
 *   - iframe finished loading but no gl:ready within LOAD_GRACE ms
 *     (e.g. wrong path served a 404 page, script blocked) -> error state + Retry
 *   - nothing at all within TIMEOUT ms (very slow / hung) -> error state + Retry
 *   - gl:error AFTER gl:ready (runtime error mid-game) -> visible notice with Restart, game kept
 */
(function () {
  'use strict';
  var el = document.querySelector('[data-player]');
  if (!el) return;
  var src = el.getAttribute('data-src'), slug = el.getAttribute('data-slug'), title = el.getAttribute('data-title');
  var poster = el.querySelector('.player-poster');
  var loading = el.querySelector('[data-state="loading"]'), error = el.querySelector('[data-state="error"]');
  var notice = el.querySelector('[data-notice]');
  var exitFs = el.querySelector('[data-exit-fs]'), bar = el.querySelector('[data-play-bar]'), barFs = el.querySelector('[data-bar-fs]');
  /** Phones (upright or sideways): the game takes the whole screen as soon as Play is pressed. */
  function isPhone() { return !!window.matchMedia && window.matchMedia('(max-width: 640px), (max-height: 500px) and (pointer: coarse)').matches; }
  var restartBtn = document.querySelector('[data-restart]'), fsBtn = document.querySelector('[data-fullscreen]');
  var shareBtn = document.querySelector('[data-share]'), shareMsg = document.querySelector('[data-share-msg]');
  var frame = null, timer = null, graceTimer = null, ready = false;
  var TIMEOUT = 20000, LOAD_GRACE = 4000;

  function show(state) {
    poster.hidden = state !== 'idle';
    loading.hidden = state !== 'loading';
    error.hidden = state !== 'error';
    if (notice && state !== 'none') notice.hidden = true;
  }
  function clearTimers() { clearTimeout(timer); clearTimeout(graceTimer); }
  function fail(msg) {
    clearTimers();
    var m = error.querySelector('[data-error-msg]'); if (m && msg) m.textContent = msg;
    show('error');
    if (restartBtn) restartBtn.disabled = true;
    if (frame) { frame.remove(); frame = null; }
    var retry = error.querySelector('[data-retry]'); if (retry) retry.focus();
  }
  function start() {
    clearTimers();
    if (frame) frame.remove();
    ready = false;
    el.classList.add('is-on'); document.documentElement.classList.add('is-playing'); // full-height game box, header no longer sticky
    show('loading');
    if (restartBtn) restartBtn.disabled = true;
    frame = document.createElement('iframe');
    frame.title = title + ' game';
    frame.setAttribute('allow', 'fullscreen; autoplay; web-share; clipboard-write');
    frame.setAttribute('allowfullscreen', '');
    frame.addEventListener('load', function () {
      if (ready) return;
      graceTimer = setTimeout(function () {
        if (!ready) fail("The game files didn't start. The game may be missing or blocked. Try again, or reload the page.");
      }, LOAD_GRACE);
    });
    frame.src = src;
    el.appendChild(frame);
    if (isPhone()) setPseudo(true); else revealPlayer();
    timer = setTimeout(function () { if (!ready) fail('The game is taking too long to load. Check your connection and try again.'); }, TIMEOUT);
    if (window.GLRecordPlay) window.GLRecordPlay(slug);
  }
  // preventScroll: focusing the frame must not make the browser scroll the page by itself. That jump ignored the
  // sticky site header, which then covered the top of the game (score, Pause button): RUSH ARENA audit BUG-01.
  function focusGame() { try { if (frame) { frame.focus({ preventScroll: true }); frame.contentWindow.focus(); } } catch (e) { /* ignore */ } }
  /** If the game box is not fully visible, scroll once so it fills the window (the header scrolls away while playing). */
  function revealPlayer() {
    var r = el.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= window.innerHeight) return;            // already fully in view: don't move anything
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: r.top - 8, behavior: reduce ? 'auto' : 'smooth' });
  }
  function onReady() {
    ready = true; clearTimers(); show('none');
    if (restartBtn) restartBtn.disabled = false;
    focusGame();
  }

  window.addEventListener('message', function (ev) {
    if (!frame || ev.source !== frame.contentWindow) return;
    var d = ev.data || {};
    if (d.type === 'gl:ready') onReady();
    else if (d.type === 'gl:error') {
      if (!ready) fail(d.message || 'The game hit an error while starting.');
      else if (notice) {
        notice.querySelector('[data-notice-msg]').textContent = 'Something went wrong in the game. If it stops responding, press Restart.';
        notice.hidden = false;
      }
    }
  });

  el.querySelector('[data-play]').addEventListener('click', start);
  el.querySelector('[data-retry]').addEventListener('click', start);
  if (notice) notice.querySelector('[data-notice-close]').addEventListener('click', function () { notice.hidden = true; focusGame(); });
  function restart() {
    if (notice) notice.hidden = true;
    if (frame && frame.contentWindow && ready) { frame.contentWindow.postMessage({ type: 'gl:restart' }, '*'); focusGame(); }
    else start();
  }
  if (restartBtn) restartBtn.addEventListener('click', restart);
  if (notice) notice.querySelector('[data-notice-restart]').addEventListener('click', restart);

  // Fullscreen: real Fullscreen API where available; otherwise (e.g. iPhone Safari) a CSS "pseudo fullscreen".
  function inFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement) || el.classList.contains('is-pseudo-fs'); }
  var pushed = false; // the phone's Back button closes the game view instead of leaving the page
  function setPseudo(on) {
    if (on === el.classList.contains('is-pseudo-fs')) return;
    el.classList.toggle('is-pseudo-fs', on);
    document.documentElement.classList.toggle('no-scroll', on);
    if (bar) bar.hidden = !on;
    if (on && !pushed) { try { history.pushState({ glPlay: 1 }, ''); pushed = true; } catch (e) { /* ignore */ } }
    else if (!on && pushed) { pushed = false; history.back(); }
    syncFsBtn();
    focusGame();
  }
  window.addEventListener('popstate', function () { if (pushed) { pushed = false; setPseudo(false); } });
  function syncFsBtn() { if (fsBtn) fsBtn.setAttribute('aria-pressed', String(inFs())); }
  function realFs() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function leaveReal() { var ex = document.exitFullscreen || document.webkitExitFullscreen; if (ex) try { var p = ex.call(document); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ } }
  function exitFullscreen() {
    if (el.classList.contains('is-pseudo-fs') && realFs()) leaveReal();
    if (el.classList.contains('is-pseudo-fs')) { setPseudo(false); return; }
    leaveReal();
  }
  function enterFullscreen() {
    if (!frame) start();
    if (isPhone()) { setPseudo(true); return; }
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { setPseudo(true); return; }
    try {
      var p = req.call(el);
      if (p && p.then) p.then(focusGame, function () { setPseudo(true); });
      else focusGame();
    } catch (e) { setPseudo(true); }
  }
  if (fsBtn) fsBtn.addEventListener('click', function () { if (inFs()) exitFullscreen(); else enterFullscreen(); });
  if (exitFs) exitFs.addEventListener('click', exitFullscreen);
  var barRestart = el.querySelector('[data-bar-restart]'); if (barRestart) barRestart.addEventListener('click', restart);
  if (barFs) { // hides the browser's own bars too, where the browser allows it
    var canFs = el.requestFullscreen || el.webkitRequestFullscreen; barFs.hidden = !canFs;
    barFs.addEventListener('click', function () {
      if (realFs()) leaveReal(); else try { var p = canFs.call(el); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
      focusGame();
    });
  }
  // leaving fullscreen (button or Esc) hands the keyboard back to the game, so arrow keys don't scroll the page
  document.addEventListener('fullscreenchange', function () { syncFsBtn(); focusGame(); });
  document.addEventListener('webkitfullscreenchange', function () { syncFsBtn(); focusGame(); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !realFs() && el.classList.contains('is-pseudo-fs')) setPseudo(false); });

  if (shareBtn) shareBtn.addEventListener('click', function () {
    var url = location.href.split('#')[0];
    var data = { title: title, text: 'Play ' + title + ' free in your browser', url: url };
    function said(t) { if (shareMsg) { shareMsg.textContent = t; setTimeout(function () { shareMsg.textContent = ''; }, 5000); } focusGame(); }
    focusGame(); // don't leave the keyboard on the Share button (arrow keys would scroll the page)
    if (navigator.share) { navigator.share(data).then(focusGame, focusGame); return; }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(function () { said('Link copied to clipboard.'); }, function () { said('Copy this link: ' + url); });
    } else said('Copy this link: ' + url);
  });
})();
