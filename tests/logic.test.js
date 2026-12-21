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
    // an end date is the last day a habit counts
    const t = today(), e = { id: 'e', kind: 'build', start: addDays(t, -9), end: addDays(t, -5), freq: { type: 'daily' } };
    S.checks = {}; for (let i = 5; i <= 9; i++) S.checks[addDays(t, -i)] = ['e'];
    eq('active on the end date, not after', [active(e, e.end), active(e, addDays(e.end, 1))], [true, false]);
    eq('days after the end are not missed', [score(e, addDays(t, -20), t).pct, streak(e)], [1, 5]);
    eq('nothing is due after the end', nextDue(e, e.end), null);
    // naps, night names, reasons
    eq('nap across midnight', napLen('23:50', '00:20'), 30);
    eq('a night is named by both dates', [fmtNight('2026-12-21'), fmtNight('2027-01-01')], ['Sun 20 to Mon 21 Dec', 'Thu 31 Dec to Fri 1 Jan']);
    S.sleep = {}; for (let i = 0; i < 6; i++) S.sleep[addDays(t, -i)] = { score: i < 3 ? 60 : 80, asleep: i < 3 ? 400 : 460, tags: i < 3 ? ['Caffeine'] : i === 3 ? ['Noise'] : [] };
    const rs = reasonStats('');
    eq('reasons are ranked by nights and compared with the rest', rs.list.map(x => [x.name, x.n, x.score, x.asleep]), [['Caffeine', 3, -20, -60], ['Noise', 1, null, null]]);
    eq('an old backup gets the new fields', (({ naps, plans, settings }) => [naps, plans, settings.goodDay, settings.margin])(adopt({ habits: [], checks: {}, sleep: {}, settings: { margin: 5 } })), [[], {}, 80, 5]);
    return out;
  });
  let bad = 0;
  for (const [n, ok, got, want] of r) { console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); if (!ok) bad++; }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
