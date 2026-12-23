/* The only file that talks to Google Firebase (login + profile storage). Loaded only on the Profile page, or for a
 * player who has already logged in. Nothing here runs for guests elsewhere on the site. */
const V = 'https://www.gstatic.com/firebasejs/12.7.0/firebase-';
export async function connect(config) {
  const [app, auth, db] = await Promise.all([import(V + 'app.js'), import(V + 'auth.js'), import(V + 'firestore-lite.js')]);
  const a = app.initializeApp(config), au = auth.getAuth(a), store = db.getFirestore(a);
  const ref = uid => db.doc(store, 'profiles', uid);
  const google = () => { const p = new auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
  return {
    /** Resolves the signed-in user id, or null. */
    user: () => au.authStateReady().then(() => au.currentUser ? au.currentUser.uid : null),
    signIn: () => auth.signInWithPopup(au, google()).then(r => r.user.uid),
    signOut: () => auth.signOut(au),
    /** Reads the stored profile, lets `change(stored)` return the new one (or null = nothing to save), in one transaction. */
    update: (uid, change) => db.runTransaction(store, async t => {
      const snap = await t.get(ref(uid));
      let old = null;
      if (snap.exists()) {
        const d = snap.data();
        old = { name: String(d.name || ''), data: {} };
        try { old.data = JSON.parse(d.data); } catch (e) { /* damaged copy: start from this device */ }
      }
      const next = change(old);
      if (next) t.set(ref(uid), { v: 1, name: next.name, data: JSON.stringify(next.data), updated: db.serverTimestamp() });
    }),
    /** Asks Google to confirm it is the same person, then deletes the stored profile and the login itself. */
    remove: async uid => {
      await auth.reauthenticateWithPopup(au.currentUser, google());
      await db.deleteDoc(ref(uid));
      await auth.deleteUser(au.currentUser);
    }
  };
}
