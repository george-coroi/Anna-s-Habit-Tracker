/* Self-check for the sleep and cutting-back maths. Run: node tests/logic.test.js (needs Playwright installed). */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  const r = await p.evaluate(() => {
    const out = [];
    const eq = (name, got, want) => out.push([name, JSON.stringify(got) === JSON.stringify(want), got, want]);
    S.settings.margin = 15; S.settings.goalHours = 480;
    let c = calc({ tBed: '22:30', aBed: '00:10', tWake: '07:00', aWake: '06:45', asleep: 400, gHours: 480 });
    eq('bedtime 100 min late across midnight', c.bedOff, 100);
    eq('wake 15 min early', c.wakeOff, -15);
    eq('wake within margin counts as hit', c.onWake, true);
    eq('400 min asleep misses an 8 h goal', c.onHours, false);
    eq('hours vs goal', c.vsGoal, -80);
    c = calc({ tBed: '23:30', aBed: '23:00', tWake: '07:00', aWake: '07:10', asleep: null });
    eq('early bedtime is negative', c.bedOff, -30);
    eq('time asleep is never worked out from the times', c.asleep, null);
    eq('wrap keeps a late wake positive', wrap(tmin('00:30') - tmin('23:50')), 40);
    // cutting back: 2 a day for the 4 weeks before, 1 a day for the last 4 weeks reads as reducing by half
    const h = { id: 't', kind: 'reduce', limit: 0, start: addDays(today(), -60), name: 'T', color: '#000', freq: { type: 'daily' } };
    S.habits = [h]; S.counts = {};
    for (let i = 0; i < 56; i++) S.counts[addDays(today(), -i)] = { t: i < 28 ? 1 : 2 };
    const tr = reduceTrend(h);
    eq('trend compares the last 28 days with the 28 before', [tr.recent, tr.before], [28, 56]);
    eq('trend verdict', [tr.verdict, tr.pct], ['down', -0.5]);
    return out;
  });
  let bad = 0;
  for (const [n, ok, got, want] of r) { console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); if (!ok) bad++; }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
