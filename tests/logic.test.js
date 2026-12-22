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
    S.settings.margin = 15; S.settings.marginHours = 15; S.settings.goalHours = 480;
    let c = calc({ tBed: '22:30', aBed: '00:10', tWake: '07:00', aWake: '06:45', asleep: 400, gHours: 480 });
    eq('bedtime 100 min late across midnight', c.bedOff, 100);
    eq('wake 15 min early', c.wakeOff, -15);
    eq('wake within margin counts as hit', c.onWake, true);
    eq('400 min asleep misses an 8 h goal', c.onHours, false);
    eq('hours vs goal', c.vsGoal, -80);
    const near = { tBed: '22:30', aBed: '22:50', tWake: '07:00', aWake: '07:20', asleep: 460, gHours: 480 }, hit = () => { const x = calc(near); return [x.onBed, x.onWake, x.onHours]; };
    eq('20 min out misses all three at 15 min', hit(), [false, false, false]);
    S.settings.marginHours = 30; eq('the hours limit moves only the hours goal', hit(), [false, false, true]);
    S.settings.marginHours = 0; S.settings.margin = 30; eq('the time limit moves only bedtime and wake', hit(), [true, true, false]);
    S.settings.margin = 15; S.settings.marginHours = 15;
    eq('an older save keeps its one limit for both', adopt({ v: 1, yn: 1, settings: { margin: 30 } }).settings.marginHours, 30);
    eq('a newer save keeps its own hours limit', adopt({ v: 1, yn: 1, settings: { margin: 30, marginHours: 5 } }).settings.marginHours, 5);
    c = calc({ tBed: '23:30', aBed: '23:00', tWake: '07:00', aWake: '07:10', asleep: null });
    eq('early bedtime is negative', c.bedOff, -30);
    eq('time asleep is never worked out from the times', c.asleep, null);
    eq('wrap keeps a late wake positive', wrap(tmin('00:30') - tmin('23:50')), 40);
    // cutting back: done on every other day for 4 weeks, then on every fourth, reads as reducing by half; blank days are left out
    const h = { id: 't', kind: 'reduce', start: addDays(today(), -60), name: 'T', color: '#000', freq: { type: 'daily' } };
    S.habits = [h]; S.counts = {};
    for (let i = 0; i < 56; i++) S.counts[addDays(today(), -i)] = { t: i % (i < 28 ? 4 : 2) === 3 % (i < 28 ? 4 : 2) ? 1 : 0 };
    let tr = reduceTrend(h);
    eq('trend compares the last 28 days with the 28 before', [tr.recent, tr.before], [{ n: 28, did: 7 }, { n: 28, did: 14 }]);
    eq('trend verdict', [tr.verdict, tr.pct], ['down', -0.5]);
    eq('days without it since the last time', clearRun(h), 3);
    setDid(h, addDays(today(), -1), null);
    eq('a day with no answer does not count or break the run', clearRun(h), 2);
    const old = adopt({ habits: [{ ...h, start: addDays(today(), -3), limit: 2 }], checks: {}, sleep: {}, counts: { [addDays(today(), -2)]: { t: 3 } } });
    eq('old daily counts become did it or didn’t', [-3, -2, -1, 0].map(i => (old.counts[addDays(today(), i)] || {}).t ?? null), [0, 1, 0, null]);
    S.sleep = { [today()]: { tBed: '22:30', aBed: '22:35', tWake: '07:00', aWake: '08:00', asleep: 480 } };
    eq('the three sleep goals count one by one', (x => [x.hits, x.goals])(rangeStats(today(), today())), [2, 3]);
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
    // partly done: half a point, and a streak is kept but not added to
    const p = { id: 'p', kind: 'build', name: 'P', color: 0, start: addDays(t, -3), freq: { type: 'daily' } }, w = { ...p, id: 'w', start: addDays(t, -40), freq: { type: 'weekly', n: 3 } };
    S.habits = [p]; S.checks = {}; S.half = {};
    for (const [d, v] of [[-3, 1], [-2, 1], [-1, 0.5], [0, 1]]) setAmount(p, addDays(t, d), v);
    eq('partly done counts as half', (({ num, den }) => [num, den])(score(p, addDays(t, -3), t)), [3.5, 4]);
    eq('partly done keeps a streak going without adding to it', streak(p), 3);
    toggle(p, addDays(t, -1)); eq('a tap makes a partly done day done', [isDone(p, addDays(t, -1)), isHalf(p, addDays(t, -1)), S.half], [true, false, {}]);
    S.checks = {}; setAmount(w, t, 0.5); eq('half counts towards a weekly target', [standing(w, t).got, halves(1.5), halves(0.5), halves(2)], [0.5, '1½', '½', '2']);
    // days off: nothing missed, streaks kept, anything done still counts
    const o = { ...p, id: 'o', start: addDays(t, -9) }, f = { ...o, id: 'f', start: addDays(t, -40), freq: { type: 'weekly', n: 2 } };
    S.habits = [o, f]; S.checks = {}; S.half = {}; S.off = {};
    for (let i = 0; i < 10; i++) if (i !== 3 && i !== 4) S.checks[addDays(t, -i)] = ['o'];
    eq('two missed days break a streak', [streak(o), score(o, o.start, t).den], [3, 10]);
    S.off = { [addDays(t, -3)]: 'Ill', [addDays(t, -4)]: 'Ill' };
    eq('two days off do not', [streak(o), score(o, o.start, t).den, score(o, o.start, t).pct], [8, 8, 1]);
    eq('a day off is not a missed day', [cellState(o, addDays(t, -3), t), dayShare(addDays(t, -3))], ['off', null]);
    S.checks[addDays(t, -3)] = ['o']; eq('something done on a day off counts', [streak(o), score(o, o.start, t).den], [9, 9]);
    const wk = weekStart(t); S.checks = {}; S.off = {};
    for (const n of [-21, -20, -7, -6]) S.checks[addDays(wk, n)] = ['f'];
    eq('a missed week ends a weekly streak', streak(f), 1);
    S.off = { [addDays(wk, -10)]: 'Away' }; eq('a week with a day off in it does not', streak(f), 2);
    S.off = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [addDays(wk, i - 14), 'Away'])); eq('a whole week off has nothing to score', score(f, addDays(wk, -14), addDays(wk, -8)), null);
    eq('an old save gets the days off', adopt({ v: 1, yn: 1 }).off, {});
    // insights
    eq('a gap needs six on each side', gap([1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]), null);
    eq('a steady gap is clear and a noisy one is not', [gap([60, 62, 61, 59, 60, 61], [50, 51, 49, 50, 52, 50]).clear, gap([20, 90, 40, 70, 10, 95], [30, 80, 15, 88, 42, 60]).clear], [true, false]);
    S.off = {}; S.checks = {}; S.counts = {}; S.sleep = {}; S.habits = [{ ...o, start: addDays(t, -60) }];
    for (let i = 1; i <= 40; i++) { const d = addDays(t, -i), on = i % 3 === 0; if (on) S.checks[d] = ['o']; S.sleep[addDays(d, 1)] = { score: 70, asleep: 420 + (weekendNight(addDays(d, 1)) ? 60 : 0) + (on ? 30 : 0) + i % 2 }; }
    const lk = sleepLinks()[0]; eq('sleep is compared on the night after the habit', [lk.on, lk.off, lk.asleep.clear, Math.abs(lk.asleep.d - 30) < 4], [13, 27, true, true]);
    S.sleep = {}; S.checks = {};
    const daily = { ...o, id: 'dd', name: 'Daily', start: addDays(t, -60) }, hard = { ...daily, id: 'hh', name: 'Hard' }, fresh1 = { ...daily, id: 'nn', start: addDays(t, -5) };
    S.habits = [daily, hard, fresh1]; for (let i = 0; i <= 60; i++) S.checks[addDays(t, -i)] = i % 4 === 0 ? ['dd', 'hh'] : ['dd'];
    eq('check-in: easy goes up, hard goes down, new is left alone', checkIns().list.map(x => [x.h.id, x.up]), [['dd', true], ['hh', false]]);
    eq('check-in suggests what was managed', /Try 2 times a week/.test(checkIns().list[1].tip), true);
    S.habits = [daily, hard]; const ru = roundup(addDays(wk, -7)); eq('round-up picks the best and the one that slipped', [ru.best.h.id, ru.slip.h.id], ['dd', 'hh']);
    S.habits = [daily]; S.checks = {}; for (let i = 1; i < 84; i++) { const d = addDays(t, -i); if (dow(d) !== 4) S.checks[d] = ['dd']; }
    eq('the hardest weekday is found', [hardDay(daily, addDays(t, -1)), weekdayStats().days[4].p, weekdayStats().days[0].p], [4, 0, 1]);
    loadSample(); V.tab = 'today'; const pairs = [];
    for (const n of [0, 1, 5, 12]) { V.day = addDays(today(), -n); render(); pairs.push([$('#strip [aria-pressed="true"] i').style.getPropertyValue('--p') + '%', (e => e.now ?? e.textContent)($('.summary .pct [data-roll]'))]); }
    eq('the day strip and the card under it show the same share', pairs.map(p => p[0]), pairs.map(p => p[1]));
    V.day = today(); V.strip = null; render(); const end = $('#strip').scrollLeft;
    eq('the day strip stays put when another day is opened', [end > 0, ...[1, 2, 3, 4, 5].map(n => { V.day = addDays(today(), -n); render(); return $('#strip').scrollLeft - end; })], [true, 0, 0, 0, 0, 0]);
    // every picture theme has colours, a scene and a picture for each step, in light and dark
    eq('picture themes draw at every step', SCENES.filter(([k]) => [false, true].some(d => /NaN|undefined/.test(PICTURES[k].scene(d) + [0, .1, .25, .5, .75, .9, 1].map(p => PICTURES[k].mark(p, d)).join('')))), []);
    eq('every tick changes the picture, with up to 30 habits', SCENES.filter(([k]) => [5, 8, 12, 20, 30].some(n => new Set(Array.from({ length: n + 1 }, (_, i) => PICTURES[k].mark(i / n, true))).size <= n)), []);
    eq('a picture changes as the day goes on', SCENES.filter(([k]) => new Set([0, .25, .5, .75, 1].map(p => PICTURES[k].mark(p, true))).size < 5), []);
    return out;
  });
  let bad = 0;
  for (const [n, ok, got, want] of r) { console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); if (!ok) bad++; }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
