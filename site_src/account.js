/* Optional player login. Guests start from zero on every visit: their scores live in
 * sessionStorage until the tab closes. After "Continue with Google" the
 * same scores, stars and level follow the player to every device. Merging rules: account-core.js. Storage: cloud.js. */
(function () {
  'use strict';
  var CFG = window.GL_ACCOUNT, A = window.GLAccountCore;
  if (!CFG || !A) return;
  var OWNER = 'gl_account', NAME = 'gl_profile_v1', DIRTY = 'gl_account_dirty', SEEN = 'gl_account_seen';
  var root = document.body.getAttribute('data-root') || '', page = document.querySelector('[data-account]');
  var base = new URL(root || './', location.href).href, cloud = null, running = null, again = false, timer = 0;

  function get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
  function owner() { var o = get(OWNER); return o && typeof o.uid === 'string' ? o.uid : null; }
  function store() { return owner() ? localStorage : sessionStorage; }
  /** At login: what the guest did in this visit moves to the kept storage, where sync() finds it. */
  function adopt() {
    try {
      A.write(localStorage, A.merge(A.read(localStorage), A.read(sessionStorage)));
      var half = sessionStorage.getItem('gl_fusion_save'); if (half && !localStorage.getItem('gl_fusion_save')) localStorage.setItem('gl_fusion_save', half);
      A.clear(sessionStorage);
    } catch (e) { /* storage blocked */ }
  }
  function name() { var p = get(NAME); return A.cleanName(p && p.name); }
  function connect() {
    if (!cloud) { cloud = import(base + 'assets/cloud.js').then(function (m) { return m.connect(CFG); }); cloud.catch(function () { cloud = null; }); }
    return cloud;
  }

  /** Merges this device and the stored profile, both ways. rename = a name the player just typed. */
  function sync(rename) {
    if (running) {
      if (rename == null) { again = true; return running; }
      var next = function () { return sync(rename); };
      return running.then(next, next);
    }
    var uid = owner(); if (!uid) return Promise.resolve(false);
    set(DIRTY, null);
    running = connect().then(function (c) {
      return c.user().then(function (now) {
        if (now !== uid) { var e = new Error('signed out'); e.code = 'gl/signed-out'; throw e; }
        var result = null;
        return c.update(uid, function (old) {
          var nm = rename != null ? A.cleanName(rename) : A.cleanName(old && old.name) || name();
          result = { name: nm, data: A.merge(old ? old.data : {}, A.read(localStorage)) };
          return old && old.name === nm && A.same(old.data, result.data) ? null : result;
        }).then(function () {
          if (owner() !== uid) return;                              // logged out while saving
          var here = A.read(localStorage), all = A.merge(result.data, here);   // a game may have saved a new best meanwhile
          if (!A.same(all, here)) A.write(localStorage, all);
          set(NAME, { name: result.name });
          try { sessionStorage.setItem(SEEN, '1'); } catch (e) { /* ignore */ }
        });
      });
    }).then(function () { running = null; draw(); if (again) { again = false; soon(); } return true; },
      function (e) { running = null; again = false; if (owner()) set(DIRTY, 1); draw(); throw e; });
    return running;
  }
  function soon() {
    set(DIRTY, 1); clearTimeout(timer);
    timer = setTimeout(function () { sync().catch(function () { /* stays marked as unsaved; tried again on the next page */ }); }, 4000);
  }
  window.GLAccountChanged = function () { if (owner()) soon(); };
  // games run in an iframe of the same site, so their saves arrive here as storage events
  window.addEventListener('storage', function (e) {
    if (e.key && A.KEYS.indexOf(e.key) >= 0) { if (owner()) soon(); draw(); }
    else if (e.key === OWNER || e.key === NAME) draw();
  });
  window.addEventListener('online', function () { if (owner() && get(DIRTY)) soon(); });

  // ---- Profile page and menu link ----
  function el(sel) { return page.querySelector(sel); }
  function say(t, bad) { if (!page) return; var s = el('[data-status]'); s.textContent = t || ''; s.classList.toggle('is-bad', !!bad); }
  function draw() {
    var link = document.querySelector('[data-profile-link]'), inn = !!owner();
    if (link) link.textContent = inn ? (name() || 'Profile') : 'Log in';
    if (!page) return;
    var s = A.summary(A.read(store())), titles = {};
    (window.GL_GAMES || []).forEach(function (g) { titles[g.slug] = g.title; });
    el('[data-guest]').hidden = inn; el('[data-member]').hidden = !inn;
    if (inn) {
      var input = el('[data-name]'); if (document.activeElement !== input) input.value = name();
      el('[data-hello]').textContent = name() || 'Player'; el('[data-level]').textContent = s.level; el('[data-xp]').textContent = s.xp + ' XP';
      el('[data-next]').textContent = (s.next - s.xp) + ' XP to level ' + (s.level + 1);
      var bar = el('[data-bar]'); bar.max = s.next - s.from; bar.value = s.xp - s.from;
      el('[data-stars]').textContent = s.stars; el('[data-plays]').textContent = s.plays; el('[data-games]').textContent = s.games;
      el('[data-saved]').textContent = get(DIRTY) ? 'Your latest scores are not in your profile yet. They are safe on this device.' : 'Saved to your profile.';
    }
    var body = el('[data-scores]'); body.textContent = '';
    s.rows.forEach(function (r) {
      var tr = document.createElement('tr'), th = document.createElement('th'), a = document.createElement('a');
      th.scope = 'row'; a.href = root + 'games/' + r.slug + '/'; a.textContent = titles[r.slug] || r.slug; th.appendChild(a); tr.appendChild(th);
      [r.label, r.value.toLocaleString('en')].forEach(function (t) { var td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
      body.appendChild(tr);
    });
    el('[data-table]').hidden = !s.rows.length; el('[data-empty]').hidden = !!s.rows.length;
  }
  var TEXT = {
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/user-mismatch': 'That is a different Google account. Choose the one you are logged in with.',
    'gl/signed-out': 'Your login has ended. Log in again to keep saving. Scores on this device are safe.'
  };
  function failed(e) {
    var t = e && TEXT[e.code];
    say(t !== undefined ? t : 'That did not work. Check your internet connection and try again. Your scores on this device are safe.', t !== '');
    if (e && e.code === 'gl/signed-out') { el('[data-guest]').hidden = false; el('[data-member]').hidden = true; }
  }
  function busy(on) { Array.prototype.forEach.call(page.querySelectorAll('button'), function (b) { b.disabled = on; }); }
  function run(label, work) { say(label); busy(true); return work().then(function () { busy(false); }, function (e) { busy(false); failed(e); }); }
  function forget() {
    set(OWNER, null); set(DIRTY, null); set(NAME, null); A.clear(localStorage); clearTimeout(timer);
    try { sessionStorage.removeItem(SEEN); } catch (e) { /* ignore */ }
  }

  if (page) {
    el('[data-login]').addEventListener('click', function () {
      run('Opening Google…', function () {
        return connect().then(function (c) { return c.signIn(); }).then(function (uid) {
          var before = owner();
          if (before && before !== uid) forget();                  // scores of another profile never mix into this one
          set(OWNER, { uid: uid }); adopt(); say('Loading your profile…');
          return sync().then(function () { say('You are logged in. Your scores now follow you to every device.'); el('[data-hello]').focus(); });
        });
      });
    });
    el('[data-name-form]').addEventListener('submit', function (e) {
      e.preventDefault(); var n = A.cleanName(el('[data-name]').value);
      run('Saving…', function () { return sync(n).then(function () { el('[data-name]').value = name(); say('Name saved.'); }); });
    });
    el('[data-logout]').addEventListener('click', function () {
      run('Saving your latest scores…', function () {   // if saving fails, the player stays logged in and nothing is removed
        return sync().then(connect).then(function (c) { return c.signOut(); }).then(function () { forget(); draw(); say('You are logged out. Your scores are safe in your profile, and this device starts fresh.'); });
      });
    });
    el('[data-delete]').addEventListener('click', function () {
      if (!window.confirm('Delete your profile for good? Your saved scores, stars and level are erased from our database and from this device. This cannot be undone.')) return;
      run('Google will ask you to confirm it is you…', function () {
        var uid = owner();
        return connect().then(function (c) { return c.remove(uid); }).then(function () { forget(); draw(); say('Your profile has been deleted.'); });
      });
    });
    // load the login code before the click: browsers only allow the Google window straight after a click
    busy(true);
    connect().then(function () { busy(false); }, function (e) { busy(false); failed(e); });
  }
  draw();
  var seen = null; try { seen = sessionStorage.getItem(SEEN); } catch (e) { /* ignore */ }
  if (owner() && (page || !seen || get(DIRTY))) setTimeout(function () { sync().catch(function (e) { if (page) failed(e); }); }, page ? 0 : 1500);
})();
