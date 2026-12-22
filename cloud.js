'use strict';
/* Google sign-in and sync (Firebase). The device always keeps the working copy; the account holds one document per
   person, habits/<uid> = { data: the whole store as JSON, updatedAt }. The Firebase scripts are only fetched when
   someone is signed in or opens Settings, so the app starts as fast as before and still works with no signal. */
if (window.FIREBASE_CONFIG) window.Cloud = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-', META = 'habit-tracker-sync';
  /* uid: whose data is on this device. base: the updatedAt last seen in the account. dirty: changed here since then */
  let meta = { uid: null, base: 0, dirty: false };
  try { meta = { ...meta, ...JSON.parse(localStorage.getItem(META)) }; } catch (e) { /* start clean */ }
  const keep = m => { Object.assign(meta, m); try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) { /* storage blocked */ } };
  let ready = null, fb = null, timer = null, busy = false, again = false, rev = 0, error = '';
  const paint = () => { if (V.tab === 'settings') render(); };
  const hasData = s => !!(s.habits.length || s.naps.length || Object.keys(s.sleep).length);
  const doc = () => fb.firestore().collection('habits').doc(self.user.uid);

  function warm() {
    if (ready) return ready;
    const add = n => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `${SDK}${n}-compat.js`; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('offline')); }; document.head.append(s); });
    ready = add('app').then(() => Promise.all([add('auth'), add('firestore')])).then(() => {
      // a named app, so signing in or out here leaves Orbit (same web address) alone
      fb = firebase.initializeApp(window.FIREBASE_CONFIG, 'habits');
      fb.auth().onAuthStateChanged(u => { self.user = u; paint(); if (u) sync(); });
    }).catch(e => { ready = null; throw e; });
    return ready;
  }

  /* both sides changed: keep everything from both. Where they disagree on one thing, `b` wins.
     ponytail: something deleted on one device while the other was changed offline comes back; add tombstones if that bites */
  function merge(a, b) {
    const byId = (x, y) => [...y, ...x.filter(i => !y.some(j => j.id === i.id))];   // in the order `b` has them
    const checks = { ...a.checks }, half = {}, counts = { ...a.counts };
    for (const d in b.checks) checks[d] = [...new Set([...(checks[d] || []), ...b.checks[d]])];
    // done beats partly done
    for (const d of new Set([...Object.keys(a.half || {}), ...Object.keys(b.half || {})])) { const l = [...new Set([...(a.half?.[d] || []), ...(b.half?.[d] || [])])].filter(x => !checks[d]?.includes(x)); if (l.length) half[d] = l; }
    for (const d in b.counts) counts[d] = { ...counts[d], ...b.counts[d] };
    const days = { ...a.days }; for (const d in b.days) days[d] = { ...days[d], ...b.days[d] };
    return adopt({ ...a, ...b, habits: byId(a.habits, b.habits), naps: byId(a.naps, b.naps), checks, half, counts, sleep: { ...a.sleep, ...b.sleep }, plans: { ...a.plans, ...b.plans }, off: { ...a.off, ...b.off }, none: { ...a.none, ...b.none }, tests: byId(a.tests || [], b.tests || []), dates: byId(a.dates || [], b.dates || []), days, focus: { ...a.focus, ...b.focus } });
  }
  function take(s) { S = s; store(); applyLook(); render(); }

  async function sync() {
    if (!self.user) return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    let fail = '';
    try {
      const snap = await doc().get({ source: 'server' });
      if (sheet.open) { fail = 'wait'; return; }   // a form is open on the current data; carries on when it closes
      const remote = snap.exists ? snap.data() : null, theirs = remote && adopt(JSON.parse(remote.data)), uid = self.user.uid;
      if (meta.uid !== uid) {
        const local = hasData(S);
        if (local && (theirs || meta.uid)) {
          const both = confirm(theirs ? 'Your account already has habits saved.\n\nOK: combine them with what is on this device.\nCancel: use only what is in the account. What is on this device is replaced.'
            : 'This device holds data from another account.\n\nOK: copy it to this account.\nCancel: start this account empty. What is on this device is erased.');
          const next = !both ? theirs || fresh() : theirs ? { ...merge(S, theirs) } : S;
          keep({ uid, base: remote ? remote.updatedAt : 0, dirty: both }); if (!both) forget(); take(next);
        } else {
          keep({ uid, base: remote ? remote.updatedAt : 0, dirty: local });
          if (theirs) take(theirs);
        }
      } else if (!remote && meta.base) {   // deleted from another device
        keep({ uid: null, base: 0, dirty: false }); await fb.auth().signOut();
        toast('The copy in your account was deleted, so you were signed out'); return;
      } else if (remote && remote.updatedAt !== meta.base) {
        const next = meta.dirty ? merge(theirs, S) : theirs;
        keep({ base: remote.updatedAt }); take(next);
      }
      if (meta.dirty) {
        const data = JSON.stringify(S), at = Math.max(Date.now(), meta.base + 1), was = rev;
        if (new Blob([data]).size >= 900000) throw new Error('full');
        await fb.firestore().runTransaction(async tx => {
          const now = await tx.get(doc());
          if ((now.exists ? now.data().updatedAt : 0) !== meta.base) { again = true; throw new Error('stale'); }
          tx.set(doc(), { data, updatedAt: at });
        });
        keep({ base: at, dirty: rev !== was });
        if (rev !== was) again = true;
      }
    } catch (e) { fail = e.message === 'stale' ? '' : e.code || e.message || 'offline'; }
    finally {
      busy = false; error = fail === 'wait' ? '' : fail; paint();
      if (again) { again = false; if (!fail) sync(); }
    }
  }

  const self = {
    user: null, warm: () => { warm().catch(() => {}); }, sync,
    status() {
      if (busy) return 'Syncing';
      if (error === 'permission-denied') return 'Not syncing: the database rules have not been published yet';
      if (error === 'full') return 'Not syncing: there is too much data for one account';
      if (error) return 'Saved on this device. It syncs when you are back online.';
      return meta.dirty ? 'Changes waiting to sync' : 'Everything is synced';
    },
    changed() {
      rev++;
      if (!meta.uid) return;
      keep({ dirty: true });
      clearTimeout(timer); timer = setTimeout(sync, 2000);
    },
    async signIn() {
      try {
        await warm();
        await fb.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider());
        toast('Signed in');
      } catch (e) {
        if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
        toast(e.code === 'auth/popup-blocked' ? 'The sign-in window was blocked. Tap once more.' : e.code === 'auth/unauthorized-domain' ? 'This web address is not allowed to sign in yet' : 'Could not sign in. Check your connection and try again.');
      }
    },
    async signOut() {
      if (!confirm('Sign out? Your data stays in your account and is cleared from this device.')) return;
      if (busy || meta.dirty) { await sync(); while (busy) await new Promise(r => setTimeout(r, 100)); }
      if (meta.dirty || error || meta.uid !== self.user?.uid) { toast('Not signed out: your latest changes are not in your account yet'); return; }
      await fb.auth().signOut();
      keep({ uid: null, base: 0, dirty: false }); forget();
      take({ ...fresh(), settings: { ...fresh().settings, theme: S.settings.theme, palette: S.settings.palette } });
      toast('Signed out');
    },
    async remove() {
      if (!confirm('Delete the copy in your account? What is on this device stays, and you are signed out.')) return;
      try { await doc().delete(); } catch (e) { toast('Could not delete it. Check your connection and try again.'); return; }
      clearTimeout(timer); keep({ uid: null, base: 0, dirty: false });
      await fb.auth().signOut(); toast('Deleted from your account');
    },
  };
  addEventListener('online', () => { if (meta.uid) warm().then(sync, () => {}); });
  document.addEventListener('visibilitychange', () => { if (self.user && (document.visibilityState === 'visible' || meta.dirty)) sync(); });
  sheet.addEventListener('close', () => { if (self.user) sync(); });
  if (meta.uid || V.tab === 'settings') self.warm();
  return self;
})();
if (window.Cloud && V.tab === 'settings') render();
