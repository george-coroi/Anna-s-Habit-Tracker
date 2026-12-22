/* Self-check for Google sync, against a stand-in for Firebase. Run: node tests/sync.test.js (needs Playwright installed). */
const { chromium } = require('playwright');
const path = require('path');
/* one account document shared by every "device"; the test holds it here */
let cloud = null, down = false;
const fake = () => {
  let cb = () => {}, user = JSON.parse(localStorage.getItem('fake-user'));
  const snap = d => ({ exists: !!d, data: () => d });
  const ref = { get: async () => snap(await fbGet()), delete: () => fbSet(null) };
  const auth = { onAuthStateChanged: f => { cb = f; setTimeout(() => cb(user)); }, signInWithPopup: async () => { user = { uid: 'u1', displayName: 'Test' }; localStorage.setItem('fake-user', JSON.stringify(user)); cb(user); }, signOut: async () => { user = null; localStorage.removeItem('fake-user'); cb(null); } };
  const fs = { collection: () => ({ doc: () => ref }), runTransaction: async f => { let w; await f({ get: () => ref.get(), set: (_, v) => { w = v; } }); await fbSet(w); } };
  window.firebase = { initializeApp: () => ({ auth: () => auth, firestore: () => fs }), auth: { GoogleAuthProvider: class {} } };
};
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };
  const device = async () => {
    const p = await (await b.newContext()).newPage(); p.answer = true;
    p.on('dialog', d => p.answer ? d.accept() : d.dismiss()); p.on('pageerror', e => { bad++; console.log('FAIL  page error: ' + e.message); });
    await p.exposeFunction('fbGet', () => { if (down) throw new Error('unavailable'); return cloud; });
    await p.exposeFunction('fbSet', v => { if (down) throw new Error('unavailable'); cloud = v; });
    await p.addInitScript(fake); await p.route('https://www.gstatic.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await p.goto('file://' + path.resolve(__dirname, '../index.html') + '#settings');
    p.names = () => p.evaluate(() => S.habits.map(h => h.name).sort());
    p.add = n => p.evaluate(n => { S.habits.push({ id: n, name: n, color: '#007AFF', kind: 'build', limit: 0, start: today(), archived: null, freq: { type: 'daily' } }); save(); }, n);
    p.idle = async () => { do await p.waitForTimeout(60); while (await p.evaluate(() => Cloud.status() === 'Syncing')); };   // however slow the machine is
    p.settle = async () => { await p.evaluate(() => Cloud.sync()); await p.idle(); };
    p.signIn = async () => { await p.evaluate(() => Cloud.signIn()); await p.idle(); };
    return p;
  };
  const inCloud = () => cloud && JSON.parse(cloud.data).habits.map(h => h.name).sort();
  const one = await device(), two = await device();
  await one.add('A');
  await one.signIn(); eq('first sign-in uploads what is on the device', inCloud(), ['A']);
  await two.signIn(); eq('an empty second device gets the account copy', await two.names(), ['A']);
  await two.add('B'); await two.settle(); await one.settle();
  eq('a change on one device reaches the other', await one.names(), ['A', 'B']);
  down = true; await one.add('C'); await one.evaluate(() => { S.off['2026-01-01'] = 'Ill'; S.tests.push({ id: 't1', name: 'x', start: '2026-01-01' }); S.dates.push({ id: 'd1', name: 'x', kind: 'big', start: '2026-01-01', end: '2026-01-01' }); S.none['2026-01-03'] = 1; S.days['2026-01-04'] = { k: ['Busy'] }; S.focus['2026-01'] = { list: [] }; S.habits.reverse(); save(); }); await two.evaluate(() => { S.days['2026-01-04'] = { went: 'yes' }; S.focus['2026-02'] = { list: [] }; S.off['2026-01-02'] = 'Away'; S.tests.push({ id: 't2', name: 'y', start: '2026-02-01' }); S.dates.push({ id: 'd2', name: 'y', kind: 'big', start: '2026-02-01', end: '2026-02-01' }); }); await one.settle(); down = false; await two.add('D'); await two.settle();
  eq('no signal: kept on the device, not in the account', [await one.names(), inCloud()], [['A', 'B', 'C'], ['A', 'B', 'D']]);
  await one.settle(); eq('back online: changes on both sides are both kept', [await one.names(), inCloud()], [['A', 'B', 'C', 'D'], ['A', 'B', 'C', 'D']]);
  eq('tests, dates and looked-at days from both sides are kept', await one.evaluate(() => [S.tests.map(x => x.id).sort(), S.dates.map(x => x.id).sort(), S.none]), [['t1', 't2'], ['d1', 'd2'], { '2026-01-03': 1 }]);
  eq('two halves of one day are put together, with the focuses of both', await one.evaluate(() => [S.days['2026-01-04'].k, S.days['2026-01-04'].went, Object.keys(S.focus).sort()]), [['Busy'], 'yes', ['2026-01', '2026-02']]);
  eq('days off from both sides are kept, and the order set last', await one.evaluate(() => [S.off, S.habits.map(h => h.name).join('')]), [{ '2026-01-02': 'Away', '2026-01-01': 'Ill' }, 'CBAD']);
  // changed apart: each side's deletions, unticks and edits carry over, whichever syncs first
  await two.settle(); await one.evaluate(() => { const d = '2026-01-05', [a, b, c] = 'ABD'.split('').map(n => S.habits.find(h => h.name === n)); S.checks[d] = [a.id, b.id, c.id]; S.sleep['2026-01-06'] = { score: 70, asleep: 400, tags: ['Noise'] }; S.sleep['2026-01-07'] = { score: 50 }; S.off['2026-01-08'] = 'Ill'; save(); }); await one.settle(); await two.settle();
  down = true;
  await one.evaluate(() => { const id = n => S.habits.find(h => h.name === n).id, d = id('D'); S.habits = S.habits.filter(h => h.id !== d); for (const k in S.checks) S.checks[k] = S.checks[k].filter(x => x !== d && x !== id('A')); delete S.sleep['2026-01-07']; delete S.off['2026-01-08']; S.dates = S.dates.filter(x => x.id !== 'd1'); S.sleep['2026-01-06'].tags = []; save(); });
  await two.evaluate(() => { const h = n => S.habits.find(h => h.name === n); h('B').freq = { type: 'weekly', n: 2 }; S.checks['2026-01-05'].push(h('C').id); S.checks['2026-01-09'] = [h('D').id]; S.sleep['2026-01-06'].score = 90; save(); });
  down = false; await one.settle(); await two.settle(); await one.settle();
  const seen = () => { const n = id => S.habits.find(h => h.id === id)?.name ?? '?'; return [S.habits.map(h => h.name).sort().join(''), S.checks['2026-01-05'].map(n).sort().join(''), S.checks['2026-01-09'] ?? null, S.sleep['2026-01-06'].score, S.sleep['2026-01-06'].tags, S.sleep['2026-01-07'] ?? null, S.off['2026-01-08'] ?? null, S.dates.map(x => x.id), S.habits.find(h => h.name === 'B').freq.n]; }, want = ['ABC', 'BC', null, 90, [], null, null, ['d2'], 2];
  eq('deleted, unticked and edited apart: all of it carries over', [await one.evaluate(seen), await two.evaluate(seen)], [want, want]);
  await one.add('D'); await one.settle(); await two.settle();
  const three = await device(); await three.add('E'); await three.signIn();
  eq('signing in with data on both sides combines them', [await three.names(), inCloud()], [['A', 'B', 'C', 'D', 'E'], ['A', 'B', 'C', 'D', 'E']]);
  const four = await device(); await four.add('X'); four.answer = false; await four.signIn();
  eq('or uses only the account copy, if chosen', [await four.names(), inCloud()], [['A', 'B', 'C', 'D', 'E'], ['A', 'B', 'C', 'D', 'E']]);
  down = true; await one.add('F'); await one.evaluate(() => Cloud.signOut());
  eq('sign-out with unsaved changes is refused', [(await one.names()).includes('F'), await one.evaluate(() => !!Cloud.user)], [true, true]);
  down = false; await one.evaluate(() => Cloud.signOut());
  eq('sign-out saves, then clears the device', [await one.names(), inCloud().includes('F')], [[], true]);
  await two.settle(); await two.evaluate(() => Cloud.remove());
  eq('deleting the account copy keeps the device copy', [cloud, (await two.names()).length], [null, 6]);
  await three.settle(); await three.waitForTimeout(100);
  eq('other devices are signed out and keep theirs', [cloud, await three.evaluate(() => !!Cloud.user), (await three.names()).length], [null, false, 5]);
  await b.close(); process.exit(bad ? 1 : 0);
})();
