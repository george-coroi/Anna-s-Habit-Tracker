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
    const lst = (on, off) => [...on.map(y => ({ on: true, y, k: 0 })), ...off.map(y => ({ on: false, y, k: 0 }))];
    eq('a comparison needs six on each side', compare(lst([1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6])), null);
    eq('a steady gap is clear and a noisy one is not', [compare(lst([60, 62, 61, 59, 60, 61], [50, 51, 49, 50, 52, 50])).clear, compare(lst([20, 90, 40, 70, 10, 95], [30, 80, 15, 88, 42, 60])).clear], [true, false]);
    // weekends differ from weekdays and the habit falls mostly at weekends: that is not the habit's doing
    const mixed = Array.from({ length: 80 }, (_, i) => { const w = i % 4 === 0; return { on: w ? i % 20 !== 0 : i % 20 === 1, y: (w ? 60 : 0) + i % 7, k: `${w}` }; });
    eq('like is compared with like', [compare(mixed).clear, compare(mixed.map(x => ({ ...x, k: 0 }))).clear], [false, true]);
    const D = n => addDays(t, -n), set = (o, n, ids) => { if (ids.length) o[D(n)] = ids; };
    const reset = hs => { Object.assign(S, { habits: hs, checks: {}, half: {}, counts: {}, sleep: {}, off: {}, none: {}, naps: [], tests: [] }); edits++; };
    const H = (id, freq = { type: 'daily' }, x = {}) => ({ id, name: id, kind: 'build', color: '#007AFF', start: D(150), archived: null, freq, ...x });
    reset([H('o')]);
    for (let i = 1; i <= 60; i++) { const d = D(i), on = i % 3 === 0; if (on) S.checks[d] = ['o']; S.sleep[addDays(d, 1)] = { score: 70, asleep: 420 + (weekendDay(addDays(d, 1)) ? 60 : 0) + (on ? 30 : 0) + i % 2, tags: [] }; }
    edits++; const lk = goodNight().found.find(x => x.h); eq('sleep is compared on the night after the habit', [lk.h.id, lk.n, Math.abs(lk.d - 30) < 4], ['o', 60, true]);
    // chance: thirty habits ticked at random should give almost no findings
    let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const noise = [];
    for (let k = 0; k < 24; k++) {
      reset(Array.from({ length: 14 }, (_, i) => H('n' + i)));
      for (let i = 1; i <= 120; i++) { set(S.checks, i, S.habits.filter(() => rnd() < 0.6).map(h => h.id)); S.sleep[D(i)] = { score: Math.round(50 + rnd() * 45), asleep: Math.round(400 + rnd() * 120), tBed: '22:30', aBed: rnd() < .5 ? '22:35' : '23:20', tags: rnd() < .4 ? ['Caffeine'] : [] }; }
      edits++; noise.push(findings().length);
    }
    eq('random ticks give almost no findings (24 lots of 14 habits)', sum(noise) <= 16 || sum(noise), true); sd = 11;   // the same rate as 4 in 6 lots, over enough of them that the day it is run on does not matter
    // late: marked by itself after its time, still counts as done, and goes when the tick does
    { const L = H('med', undefined, { late: true, lateAt: '00:00', lateFrom: D(150) }); reset([L, H('rev'), H('oth')]); S.late = {}; const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      setAmount(L, t, 1); eq('ticking after its time marks it late', wasLate(L, t), nowMin > 0); putLate(L, t, true); eq('late still counts as done', [amount(L, t), streak(L)], [1, 1]);
      setAmount(L, t, 0); eq('taking the tick off takes late off', [wasLate(L, t), S.late], [false, {}]);
      setAmount(L, D(1), 1); eq('a day filled in afterwards is not marked late', wasLate(L, D(1)), false);
      eq('late is kept in a backup, and anything odd in it is dropped', (x => [x.late, x.habits.map(h => [h.late, h.lateAt, h.lateFrom])])(adopt({ v: 1, yn: 1, habits: [L, { ...H('z'), late: 'yes', lateAt: '<b>' }], late: { [D(1)]: ['med'], nope: ['med'], [D(2)]: 'x' } })), [{ [D(1)]: ['med'] }, [[true, '00:00', D(150)], [null, null, null]]]);
      const m0 = { ...fresh(), habits: [L], checks: { [D(3)]: ['med'] } }, m1 = { ...m0, late: { [D(3)]: ['med'] } }, m2 = { ...m0, checks: {} }; eq('late from one device is joined, and goes if the tick has gone', [merge(m0, m1, m0).late, merge(m0, m1, m2).late], [{ [D(3)]: ['med'] }, {}]);
      reset([L, H('rev'), H('oth')]); for (let i = 1; i <= 120; i++) { const late = i % 3 === 0; set(S.checks, i, ['med', (late ? i % 2 : i % 10) && 'rev', i % 2 && 'oth'].filter(Boolean)); if (late) S.late[D(i)] = ['med']; } edits++;
      const o = oneHabit(L, 'late'), f = o.found.find(x => x.h?.id === 'rev'); eq('what goes with a late day is found, and only that', [o.on, o.off, f?.c.d < 0, o.found.some(x => x.h?.id === 'oth')], [40, 80, true, false]);
      L.lateFrom = D(10); edits++; eq('days before it was switched on are not called on time', oneHabit(L, 'late').on + oneHabit(L, 'late').off, 10); S.late = {}; }
    // sleep against the plan
    reset([H('a')]); for (let i = 0; i < 20; i++) S.sleep[D(i)] = { score: 50, asleep: 480, gHours: 480, tBed: '22:30', aBed: i < 4 ? '23:10' : '22:35', tWake: '07:00', aWake: '07:00', tags: [] }; edits++;
    eq('the last 14 nights are set against the plan', PLAN_GOALS.map(([, k]) => lastNights().filter(n => n.c[k]).length), [10, 14, 14]);
    reset([H('a'), H('b')]); for (let i = 1; i <= 119; i++) { set(S.checks, i, i % 2 ? ['a', 'b'] : ['b']); S.sleep[D(i - 1)] = { asleep: 480, gHours: 480, tBed: '22:30', aBed: i % 2 ? '22:30' : '23:30', tWake: '07:00', aWake: '07:00', tags: [] }; } edits++;
    eq('what helps to keep the plan is found', planHelps().found.map(x => [x.w.id, x.name, x.c.d > 0]), [['a', 'Bedtime', true]]);
    // topics, hashtags and stretches of time
    const T = (id, topic, o = {}) => ({ ...H(id), topic, ...o }), day = i => D(i), clean = () => { S.dates = []; S.tests = []; S.naps = []; S.off = {}; S.half = {}; S.none = {}; };
    reset([T('ex', 'Exercise'), T('me', 'Mental'), T('ho', 'Hobby'), T('hp', 'Hobby'), H('x')]); clean();
    for (let i = 1; i <= 120; i++) {
      const ex = i % 2 === 0, tag = i % 5 === 0;   // a tag on the night that ends on day i, and less Mental that day
      set(S.checks, i, ['x', ...(ex ? ['ex'] : []), ...(i > 9 && (ex ? i % 10 === 0 : i % 11 !== 0) ? ['ho', 'hp'] : []), ...(tag ? [] : i % 13 ? ['me'] : [])]);
      S.sleep[day(i)] = { score: (tag ? 58 : 75) + i % 4, asleep: (tag ? 420 : 480) + i % 7 * 3, tBed: '22:30', aBed: tag ? `23:1${i % 6}` : `22:3${i % 6}`, tWake: '07:00', aWake: '07:00', tags: tag ? ['Stress'] : [] };
    }
    edits++;
    eq('topics are ranked from least done', topicStats().map(x => x.t)[0], 'Hobby');
    eq('topics that crowd each other out are found', topicPairs().found.some(f => f.id === 'topics-Exercise-Hobby-down'), true);
    eq('a topic left alone is noticed', topicGaps().filter(x => x.quiet).map(x => [x.t, x.now]), [['Hobby', 10]]);
    const ts0 = tagStats().clear[0]; eq('a hashtag is compared on hours, score and bedtime', [ts0.tag, Math.round(ts0.asleep.d / 10), Math.round(ts0.score.d), ts0.bed.d > 30], ['Stress', -6, -17, true]);
    eq('and on the next day', tagNext().found.some(f => f.id === 'next-Stress-Mental-down'), true);
    eq('the lowest scores share it', worstNights().rows.map(x => [x.name, x.n])[0], ['Stress', 10]);
    eq('sleep is back to usual the next night', tagLasts(), [{ tag: 'Stress', n: 24, i: 1 }]);
    eq('a short night costs one topic', topicShort().found.filter(f => f.z < 0).map(f => f.id), ['topicshort-Mental-down']);
    // a period counts once however many nights it has, and nothing is said before the third
    const per = n => { S.sleep = {}; for (let i = 0; i < 112; i++) { const on = i % 28 < 5 && i < n * 28; S.sleep[day(i)] = { score: on ? 60 : 78, asleep: (on ? 420 : 470) + i % 5, aBed: '22:30', tBed: '22:30', tags: on ? ['Period'] : [] }; } edits++; };
    per(2); eq('two periods are too few', [cycle(), tagStats().clear.length], [{ n: 2 }, 0]);
    per(4); eq('each period counts once', [cycle().n, tagStats().clear[0].asleep.nOn], [4, 4]);
    eq('a period never leads the findings', findings().filter(f => /period/i.test(f.say)).length, 0);
    // weeks: a habit that changed for good, one that climbed slowly, and Mondays that set the tone
    reset([H('step'), H('slope'), H('x')]); clean(); let s3 = 5; const r3 = () => (s3 = s3 * 16807 % 2147483647) / 2147483647;
    for (let i = 1; i <= 190; i++) set(S.checks, i, ['x', ...(r3() < (i > 90 ? .2 : .85) ? ['step'] : []), ...(r3() < 1 - i / 190 ? ['slope'] : [])]);
    S.habits.forEach(h => { h.start = day(190); }); edits++;
    eq('a turning point is found, near the right week', turns().map(f => [f.h.id, f.up, Math.abs(dayDiff(f.at, day(90))) <= 14]), [['step', true, true]]);
    reset([H('a'), H('b'), H('x')]); clean(); for (let i = 1; i <= 120; i++) { const good = dayDiff(weekStart(day(i)), day(0)) % 14 < 7; set(S.checks, i, ['x', ...(good ? ['a', 'b'] : i % 3 ? [] : ['a'])]); } edits++;
    eq('a good Monday goes with a better week', [mondays().c.clear, mondays().c.d > .3], [true, true]);
    eq('days are sorted into kinds that add up', Math.round(sum(dayKinds().rows.map(x => x.p)) * 100), 100);
    // dates
    S.dates = [{ id: 'h', kind: 'holiday', name: 'H', start: day(40), end: day(20) }, { id: 'e', kind: 'big', name: 'E', start: day(60), end: day(60) }]; S.sleep = {};
    for (let i = 0; i < 100; i++) S.sleep[day(i)] = { score: 70 + i % 5, asleep: (i >= 20 && i <= 40 ? 540 : i >= 60 && i < 74 ? 420 : 480) + i % 6, tags: [] }; edits++;
    eq('holidays are set against term time', [termStats().r.asleep.clear, Math.round(termStats().r.asleep.d / 10) > 5], [true, true]);
    eq('the two weeks before a big date are set against the rest', [bigStats().r.asleep.nOn, bigStats().r.asleep.d < 0], [14, true]);
    eq('an old save gets the dates', adopt({ v: 1, yn: 1 }).dates, []);
    S.checks = {}; for (const i of [1, 2, 3, 4, 10, 11, 12, 13, 14, 15, 30]) set(S.checks, i, ['a']); eq('the longest streak is found, with its last day', longestRun(S.habits[0]), { n: 6, at: day(10) });
    // dates of every kind, bank holidays, and the days they affect
    const bh = y => Object.fromEntries(bankDays(y).map(x => [x.name, x.start])), b27 = bh(2027), b28 = bh(2028);
    eq('Easter and the May and August bank holidays', [b27['Good Friday'], b27['Easter Monday'], b27['Early May bank holiday'], b27['Spring bank holiday'], b27['Summer bank holiday']], ['2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30']);
    eq('holidays on a weekend get a substitute', bankDays(2027).filter(x => /bank holiday/.test(x.name) && x.start > '2027-12').map(x => x.start).concat(bankDays(2028).filter(x => /New Year/.test(x.name)).filter(x => x.start < '2028-02').map(x => x.start)), ['2027-12-27', '2027-12-28', '2028-01-01', '2028-01-03']);
    eq('and the clocks change on the last Sundays', bankDays(2027).filter(x => /Clocks/.test(x.name)).map(x => x.start), ['2027-03-28', '2027-10-31']);
    S.settings.bank = 'off'; S.dates = [{ id: 'x', type: 'examp', name: 'Finals', start: day(20), end: day(10), lead: 14, after: 2 }, { id: 'y', type: 'birthday', name: 'B', start: addDays(t, 3 - 365 * 3 - 1), end: addDays(t, 3 - 365 * 3 - 1), yearly: true }, { id: 'z', type: 'holiday', name: 'Rest', start: day(5), end: day(4), off: true }]; edits++;
    eq('an exam period affects the run-up, itself and the days after', [34, 33, 10, 9, 8, 7].map(i => !!isTouched(day(i))), [true, true, true, true, true, false]);
    eq('its days are counted', strain(day(40), day(0)), { n: 27, name: 'Finals' });
    eq('a yearly date comes round again', allDates().filter(x => x.id === 'y').length > 1, true);
    S.off = {}; reset([H('a')]); eq('a holiday can be days off', [6, 5, 4, 3].map(i => isOff(day(i))), [false, true, true, false]);
    clean(); edits++;
    // kinds of day, looking back, and when alcohol is asked about
    const clearDays = () => { S.days = {}; S.focus = {}; edits++; }; reset([H('a'), H('b')]); clearDays();
    setDay(day(3), { k: ['Busy', 'Study day'], main: 'Study day' }); eq('a day has several kinds and one main one', [kindsOf(day(3)).length, mainOf(day(3))], [2, 'Study day']);
    setDay(day(3), { k: ['Busy'] }); eq('the main one goes when its kind does', dayOf(day(3)), { k: ['Busy'] }); setDay(day(3), { k: [] }); eq('an emptied day leaves nothing behind', S.days, {});
    for (let i = 7; i <= 56; i += 7) setDay(day(i), { k: ['Lecture day'] }); edits++; eq('the usual kind for the weekday is offered', usualKinds(t)[0], 'Lecture day');
    clearDays(); S.sleep = {}; setDay(day(2), { k: ['Friends'] }); S.sleep[day(1)] = { aBed: '22:40', tBed: '22:30' }; edits++; const early = askDrink(day(2)); S.sleep[day(1)].aBed = '01:10'; edits++; const lateN = askDrink(day(2)); setDay(day(4), { k: ['Night out'] }); setDay(day(5), { k: ['Study day'] }); S.sleep[day(4)] = { aBed: '02:00', tBed: '22:30' };
    eq('alcohol is asked about after a night out or a late night with people only', [early, lateN, askDrink(day(4)), askDrink(day(5))], [false, true, true, false]);
    // changing a goal keeps the days before as they were
    reset([H('a', { type: 'daily' }, { start: day(60) })]); for (let i = 1; i <= 60; i++) set(S.checks, i, ['a']); edits++; const g0 = score(S.habits[0], day(20), day(1)), undoG = changeFreq(S.habits[0], { type: 'weekly', n: 2 }); changeFreq(S.habits[0], { type: 'weekly', n: 3 }); edits++;
    eq('an easier goal starts today and leaves the past alone', [freqAt(S.habits[0], day(1)).type, freqAt(S.habits[0], t), score(S.habits[0], day(20), day(1)).den, S.habits[0].was.length], ['daily', { type: 'weekly', n: 3 }, g0.den, 1]);
    undoG(); eq('and can be undone', [S.habits[0].freq, S.habits[0].was], [{ type: 'daily' }, undefined]);
    // focuses: counted by the habit, topic, night or kind of day, and met at the end of the month
    const pm = lastMonth(monthStart(t)), pd = monthDays(pm); reset([T('a', 'Hobby', { start: addDays(pm, -40) }), { ...H('c'), kind: 'reduce', start: addDays(pm, -40) }]); clearDays(); S.checks = {}; S.counts = {}; S.sleep = {};
    pd.forEach((d, i) => { S.checks[d] = i < 20 ? ['a'] : []; setDid(S.habits[1], d, i < 9 ? 1 : 0); S.sleep[d] = { aBed: i < 15 ? '22:20' : '23:50', tBed: '22:30', asleep: 460, tags: [] }; if (i < 3) setDay(d, { k: ['Rest day'] }); }); edits++;
    const fs = x => { const s = focusStat({ id: 'q', ...x }, pm); return [s.done, s.state]; };
    eq('focuses are counted and marked', [fs({ t: 'habit', h: 'a', n: 20 }), fs({ t: 'habit', h: 'a', n: 25 }), fs({ t: 'topic', topic: 'Hobby', n: 40 }), fs({ t: 'bed', at: '22:30', n: 15 }), fs({ t: 'kind', k: 'Rest day', n: 4 }), fs({ t: 'cut', h: 'c', n: 8 }), fs({ t: 'cut', h: 'c', n: 9 })], [[20, 2], [20, 1], [20, 0], [15, 2], [3, 1], [9, 1], [9, 2]]);
    eq('a focus whose habit is gone is left out', focusStat({ t: 'habit', h: 'gone', n: 3 }, pm), null);
    S.focus[monthKey(t)] = { list: [{ id: 'q', t: 'topic', topic: 'Hobby', n: 8 }] }; eq('the flag shows on the habit, this month only', [/focus: Hobby, .* of 8/.test(focusNote(S.habits[0], t)), focusNote(S.habits[0], pd[0])], [true, '']);
    // ideas for the next month, each with a reason, and nothing harder before an exam
    reset([H('hard', { type: 'daily' }, { start: addDays(pm, -40) }), H('easy', { type: 'days', days: [0, 2] }, { start: addDays(pm, -40) }), H('wrong', { type: 'days', days: [1, 3, 5] }, { start: addDays(pm, -40) })]); clearDays(); S.checks = {}; S.sleep = {};
    for (let d = addDays(pm, -40), i = 0; d < t; d = addDays(d, 1), i++) S.checks[d] = [...(i % 4 ? [] : ['hard']), 'easy', ...(dow(d) !== 3 ? ['wrong'] : [])].filter(x => x !== 'easy' || [0, 2].includes(dow(d))).filter(x => x !== 'wrong' || [1, 5].includes(dow(d))); edits++;
    const idea = () => ideasFor(pm).list.filter(x => x.h).map(x => [x.h.id, x.freq.type, x.freq.days?.length]).sort((x, y) => x[0] < y[0] ? -1 : 1);
    eq('ideas: easier, harder, and a better day', [idea(), ideasFor(pm).list.find(x => x.h?.id === 'wrong').freq.days.includes(3)], [[['easy', 'days', 3], ['hard', 'days', 3], ['wrong', 'days', 3]], false]);
    S.dates = [{ id: 'x', type: 'examp', name: 'Finals', start: monthEnd(t), end: monthEnd(t), lead: 7, after: 0 }]; edits++; eq('nothing gets harder in a month with exams', [idea().map(x => x[0]), ideasFor(pm).busy.name], [['hard', 'wrong'], 'Finals']);
    clean(); clearDays();
    // kinds of day and what goes with them
    reset([T('ex', 'Exercise'), T('me', 'Mental')]); S.checks = {}; S.sleep = {}; S.counts = {};
    for (let i = 1; i <= 118; i++) { const lec = i % 2 === 0, bad = lec ? i % 5 !== 0 : i % 7 === 0; set(S.checks, i, ['me', ...(bad ? [] : ['ex'])]); setDay(day(i), { k: [lec ? 'Lecture day' : 'Study day'], went: bad ? 'no' : 'yes', ...(bad ? { better: ['Ran out of time'] } : { well: ['Stuck to the plan'] }) }); } edits++;
    eq('a topic that suits one kind of day is found', kindTopics().found.map(f => [f.k, f.x.t, f.c.d > 0]).sort((x, y) => x[0] < y[0] ? -1 : 1), [['Lecture day', 'Exercise', false], ['Study day', 'Exercise', true]]);
    eq('what is missed first on a lecture day', missedFirst().map(x => [x.k, x.r?.h?.id ?? x.r?.[0]?.h.id ?? null]), [['Lecture day', 'ex'], ['Study day', null]]);
    eq('why a topic is missed', whyMissed().map(x => [x.t, x.top?.w]), [['Exercise', 'Ran out of time']]);
    eq('a day that went to its focus has more done', [wentTo().c.clear, wentTo().c.d > 0], [true, true]);
    // and random days say almost nothing
    let odd = 0; const one = l => l[Math.floor(rnd() * l.length)];
    for (let run = 0; run < 6; run++) { clearDays(); reset(Array.from({ length: 8 }, (_, i) => T('n' + i, ['Exercise', 'Mental', 'Health', 'Hobby'][i % 4]))); for (let i = 1; i <= 118; i++) { set(S.checks, i, S.habits.filter(() => rnd() < 0.65).map(h => h.id)); setDay(day(i), { k: [one(['Lecture day', 'Study day', 'Busy', 'Rest day'])], better: [one(BETTER.slice(0, 6))], went: one(['yes', 'no']) }); } edits++; odd += kindTopics().found.length + missedFirst().filter(x => x.r).length + whyMissed().filter(x => x.top).length + wrongOn().filter(x => x.top).length + behindWords().length + !!wentTo().c?.clear; }
    eq('random days give almost no findings (6 lots, 6 cards)', odd <= 4, true);
    clearDays(); S.counts = {};
    // planted patterns are found, the right way round
    reset([H('run'), H('read'), H('study'), H('water'), { ...H('snack'), kind: 'reduce' }]);
    for (let i = 120; i >= 1; i--) {
      const ran = (S.checks[D(i + 1)] || []).includes('run') ? rnd() < .15 : rnd() < .7, late = rnd() < .4;
      S.sleep[D(i)] = { score: late ? 60 : 85, asleep: late ? 390 : 480, gHours: 480, tBed: '22:30', aBed: late ? '23:30' : '22:30', tags: [] };
      set(S.checks, i, [ran && 'run', rnd() < (ran ? .95 : .45) && 'read', rnd() < (ran ? .2 : .85) && 'study', rnd() < (late ? .25 : .9) && 'water'].filter(Boolean)); S.counts[D(i)] = { snack: rnd() < (late ? .85 : .2) ? 1 : 0 };
    }
    edits++; const ids = findings().map(f => f.id);
    eq('planted patterns are found', ['pair-read-run-up', 'pair-run-study-down', 'run-run-down', 'late-water-down', 'short-snack-up'].filter(x => !ids.includes(x)), []);
    eq('each finding says how sure it is', findings().every(f => ['Strong', 'Likely', 'Early'].includes(f.sure)), true);
    // forgotten days are left out rather than counted as misses of everything
    reset([H('a'), H('b')]); for (let i = 1; i <= 120; i++) if (i % 2) set(S.checks, i, ['a', 'b']); edits++;
    eq('days with nothing filled in do not make habits look linked', pairs().found.length, 0);
    // after a miss, strength, forecast
    reset([H('a')]); for (let i = 1; i <= 120; i++) if (i % 10 > 2) set(S.checks, i, ['a']); edits++;
    eq('a habit that comes back after three days', [comebacks()[0].mid, comebacks()[0].first], [3, 1]);
    reset([H('a', undefined, { start: D(13) }), H('w', { type: 'weekly', n: 1 }, { start: addDays(weekStart(t), -56) })]); for (let i = 1; i <= 13; i++) set(S.checks, i, ['a']); edits++;
    eq('strength is half way after 13 days, and a miss takes a little off', [strength(S.habits[0]), (delete S.checks[D(1)], strength(S.habits[0])), strength(S.habits[1])], [50, 45, 0]);
    S.off[D(1)] = 'Ill'; eq('a day off does not weaken it', strength(S.habits[0]), 47);
    reset([H('m', { type: 'monthly', n: 2 }), H('g')]); const m1 = monthStart(t), gone = dayDiff(m1, t); for (let i = 0; i < gone; i++) S.checks[addDays(m1, i)] = i === 0 ? ['g', 'm'] : ['g']; edits++;
    const fc = Object.fromEntries(forecasts().map(x => [x.h.id, x])); eq('the forecast carries the rate on to the end of the month', gone < 5 || [fc.g.end === fc.g.target, fc.g.ok, fc.m.target], gone < 5 || [true, true, 2]);
    // likely to slip today
    reset([H('a'), H('b')]); for (let i = 1; i <= 120; i++) set(S.checks, i, dow(D(i)) === dow(t) ? ['b'] : ['a', 'b']); edits++;
    eq('a habit always missed on this weekday is flagged', slips(), { a: `Often missed on ${DOW_LONG[dow(t)]}s` });
    // two-week test
    reset([H('a')]); for (let i = 0; i < 40; i++) S.sleep[D(i)] = { score: 70, asleep: (i <= 13 ? 480 : 420) + i % 5, tags: [] }; S.tests = [{ id: 'x', name: 'x', start: D(14) }]; edits++;
    const ts = testStats(S.tests[0]); eq('a finished test compares the two weeks before', [ts.over, ts.asleep.c.clear, Math.round((ts.asleep.now - ts.asleep.was) / 10)], [true, true, 6]);
    // catch up
    reset([H('a')]); for (let i = 1; i <= 14; i++) if (i !== 2 && i !== 5) set(S.checks, i, ['a']); S.sleep[D(5)] = { score: 1 };
    eq('days with nothing filled in are offered', blankDays(), [D(5), D(2)]); S.none[D(5)] = 1; S.off[D(2)] = 'Away'; eq('until they are looked at or marked as off', blankDays(), []);
    reset([]); S.off = {};
    const daily = { ...o, id: 'dd', name: 'Daily', start: addDays(t, -60) }, hard = { ...daily, id: 'hh', name: 'Hard' }, fresh1 = { ...daily, id: 'nn', start: addDays(t, -5) };
    S.habits = [daily, hard, fresh1]; for (let i = 0; i <= 60; i++) S.checks[addDays(t, -i)] = i % 4 === 0 ? ['dd', 'hh'] : ['dd'];
    eq('check-in: easy goes up, hard goes down, new is left alone', checkIns().list.map(x => [x.h.id, x.up]), [['dd', true], ['hh', false]]);
    eq('check-in suggests what was managed', /Try 2 times a week/.test(checkIns().list[1].tip), true);
    S.habits = [daily, hard]; const ru = roundup(addDays(wk, -7)); eq('round-up picks the best and the one that slipped', [ru.best.h.id, ru.slip.h.id], ['dd', 'hh']);
    S.habits = [daily]; S.checks = {}; for (let i = 1; i < 84; i++) { const d = addDays(t, -i); if (dow(d) !== 4) S.checks[d] = ['dd']; }
    eq('the hardest weekday is found', [hardDay(daily, addDays(t, -1)), weekdayStats().days[4].p, weekdayStats().days[0].p], [4, 0, 1]);
    loadSample(); V.tab = 'today'; const same = [];
    for (const n of [0, 1, 5, 12]) { V.day = addDays(today(), -n); render(); same.push([$('#strip [aria-pressed="true"] i').style.getPropertyValue('--p') + (addDays(today(), -n) < POINTS_FROM ? '%' : ''), (e => e.now ?? e.textContent)($('.summary .pct [data-roll]'))]); }   // a day with points has no % sign
    eq('the day strip and the card under it show the same share', same.map(p => p[0]), same.map(p => p[1]));
    V.day = today(); V.strip = null; render(); const end = $('#strip').scrollLeft;
    eq('the day strip stays put when another day is opened', [end > 0, ...[1, 2, 3, 4, 5].map(n => { V.day = addDays(today(), -n); render(); return $('#strip').scrollLeft - end; })], [true, 0, 0, 0, 0, 0]);
    // a backup that has been tampered with: nothing in it can reach the page as code, or make the app loop
    const X = '"><img src=x onerror=boom()>', worse = adopt({ v: 1, yn: 1, settings: { palette: X, goalBed: X, goalHours: X, goodDay: X, theme: 'dark' }, habits: [{ id: X, name: 'gone' }, { id: 'ok', name: X, color: X, kind: X, start: '0001-01-01', end: X, freq: { type: 'interval', every: 0 }, was: [{ to: X }] }, null, 5], checks: { [X]: ['ok'], '2026-02-30': ['ok'], '2026-02-01': [X, 'ok', 7] }, counts: { '__proto__': { ok: 1 }, '2026-02-01': { ok: X } }, sleep: { '2026-02-01': { score: X, asleep: 1e99, aBed: X, tags: [X, {}] } }, naps: [{ id: 'n', d: X }], dates: [{ id: 'd', name: 'D', start: '2026-01-01', end: '2099-01-01' }], days: { '2026-02-01': { k: X, went: X, alc: 99 } }, focus: { '2026-02': { list: [{ id: 'f', t: X }, { id: 'g', t: 'habit', h: X, n: X }] }, [X]: {} } });
    eq('a tampered backup is cleaned', [worse.settings.palette, worse.settings.theme, worse.settings.goalBed, worse.settings.goalHours, worse.habits.map(h => [h.id, h.color, h.kind, h.start, h.end, h.freq.every, h.was]), worse.checks, worse.counts, worse.sleep['2026-02-01'].score, worse.sleep['2026-02-01'].asleep, worse.sleep['2026-02-01'].aBed, worse.naps, worse.dates[0].end, worse.days['2026-02-01'], worse.focus['2026-02'].list.length, Object.keys(worse.focus)],
      ['night', 'dark', '22:30', 480, [['ok', '#007AFF', 'build', t, null, 1, undefined]], { '2026-02-01': ['ok'] }, {}, null, 1440, '', [], '2027-02-05', { alc: 3 }, 1, ['2026-02']]);
    eq('and a good one comes through whole', (() => { loadSample(); const flat = o => o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, flat(o[k])]).filter(([, v]) => v != null && v !== '' && v !== false && !(typeof v === 'object' && !Object.keys(v).length))) : o; return JSON.stringify(flat(adopt(JSON.parse(JSON.stringify(S))))) === JSON.stringify(flat(S)); })(), true);
    S.days = {}; for (let i = 1; i < 60; i++) S.days[D(i)] = { k: ['constructor'], went: 'yes', better: ['toString'], well: ['valueOf'] }; edits++; V.tab = 'insights'; V.ins_ = 'days'; V.open = { show_back: 1 };
    eq('any word can be used for a day', (render(), /constructor/.test($('#app').innerText) && !/function|NaN/.test($('#app').innerText)), true); V.open = {}; loadSample();
    // timed habits
    const put = (id, l) => { for (const [i, m, sub] of l) (S.mins[D(i)] ||= {})[id] = [{ id: `e${i}`, m, ...(sub ? { s: sub } : {}) }]; edits++; }, near2 = x => Math.round(x * 1000) / 1000, keepS = JSON.stringify(S);
    const tm = { id: 'tm', name: 'Revision', color: '#007AFF', kind: 'build', topic: null, freq: { type: 'daily', time: 120 }, start: D(6), end: null, archived: null };
    S = adopt({ ...fresh(), habits: [tm] }); let th = S.habits[0]; put('tm', [[6, 120], [5, 30], [4, 60], [3, 150], [2, 105], [1, 180]]);
    eq('a timed day counts the share done, and over the goal is still 100%', [6, 5, 4, 3, 2, 1, 0].map(i => near2(amount(th, D(i)))), [1, .25, .5, 1, .875, 1, 0]);
    eq('the week in the options page scores 77%', Math.round(score(th, D(6), D(1)).pct * 100), 77);
    eq('any time at all keeps a streak, and only a full day adds to it', [streak(th), longestRun(th).n], [3, 3]);
    delete S.mins[D(2)]; edits++; eq('a day with no time ends it', streak(th), 1);
    eq('what it says on the row', [[3, 150], [4, 60], [6, 120], [2, 0]].map(([i]) => timeFig(th, D(i)).say), ['30m over', '1h to go', 'Goal met', 'Aim for 2h']);
    editHabit(th, { ...th, freq: { type: 'daily', time: 60 } });
    eq('a new goal leaves the days before it alone', [near2(amount(th, D(4))), (put('tm', [[0, 30]]), amount(th, D(0))), describe(th)], [.5, .5, 'Every day, 1h']);
    const ticked = { ...tm, id: 'tk', freq: { type: 'daily' } }; S = adopt({ ...fresh(), habits: [ticked], checks: { [D(2)]: ['tk'], [D(1)]: ['tk'] } }); editHabit(S.habits[0], { ...S.habits[0], freq: { type: 'daily', time: 60 } }); edits++;
    eq('a ticked habit changed to time keeps its ticks', [streak(S.habits[0]), timedOn(S.habits[0], D(1)), timedOn(S.habits[0], D(0))], [2, false, true]);
    S = adopt({ ...fresh(), habits: [ticked], checks: { [D(1)]: ['tk'] } }); editHabit(S.habits[0], { ...S.habits[0], freq: { type: 'weekly', n: 7, total: 600 } }); edits++;
    eq('or carries on as a new one when it becomes a weekly total', S.habits.map(h => [h.end, h.start === t, h.freq.total ?? null]), [[D(1), false, null], [null, true, 600]]);
    const wa = addDays(weekStart(t), -7), wd = (i, m) => { S.mins[addDays(wa, i)] = { wk: [{ id: `w${i}`, m }] }; edits++; };
    S = adopt({ ...fresh(), habits: [{ ...tm, id: 'wk', start: addDays(wa, -7), freq: { type: 'weekly', n: 7, total: 600 } }] }); th = S.habits[0]; wd(0, 300); wd(5, 150);
    eq('a weekly total is the time against the goal', [score(th, wa, addDays(wa, 6)).pct, much(th, countIn(th, wa, addDays(wa, 6))), describe(th)], [.75, '7h 30m', '10h a week']);
    wd(6, 210); eq('and going over stays at 100%', [score(th, wa, addDays(wa, 6)).pct, standing(th, addDays(wa, 6)).group, streak(th)], [1, 'due', 1]);
    eq('a little time never lowers a day', (() => { S.habits.push({ ...tm, id: 'a', freq: { type: 'daily' }, start: wa }); S.checks[addDays(wa, 1)] = ['a']; wd(1, 10); return dayShare(addDays(wa, 1)); })(), 1);
    eq('time from both devices is added together', (() => { const w = JSON.parse(JSON.stringify(S)), x = JSON.parse(JSON.stringify(S)), y = JSON.parse(JSON.stringify(S)), d = addDays(wa, 0); x.mins[d].wk.push({ id: 'p', m: 20, s: 'Biology' }); y.mins[d].wk.push({ id: 'q', m: 5 }); return merge(w, x, y).mins[d].wk.map(e => e.m).sort((a, b) => a - b); })(), [5, 20, 300]);
    eq('tampered time is cleaned', adopt({ v: 1, yn: 1, habits: [{ ...tm, freq: { type: 'daily', time: X } }], mins: { [X]: {}, '2026-02-01': { tm: [{ id: 'a', m: X }, { id: 'b', m: 9e9, s: X }, { id: X, m: 5 }], [X]: [] } } }).mins, { '2026-02-01': { tm: [{ id: 'b', m: 1440, s: X }] } });
    S.habits = [['#FF2D55', 'Health'], ['#34C759', 'Health'], ['#34C759', 'Health'], ['#FF9500', 'Food']].map(([color, topic], i) => ({ ...tm, id: `c${i}`, color, topic }));
    eq('a topic knows its usual colour', [usualColour('Health'), usualColour('Food'), usualColour('Home')], ['#34C759', '#FF9500', null]); S = adopt(JSON.parse(keepS)); edits++;
    // starting later, and pausing one habit
    const keepP = JSON.stringify(S), F2 = n => addDays(t, n), hb = (id, x) => ({ id, name: id, color: '#007AFF', kind: 'build', topic: null, freq: { type: 'daily' }, start: D(20), end: null, archived: null, ...x });
    const tick = (id, l) => { for (const i of l) (S.checks[D(i)] ||= []).push(id); edits++; }, upd = () => { edits++; };
    S = adopt({ ...fresh(), habits: [hb('lt', { start: F2(1) })] }); let ph = S.habits[0]; V.tab = 'today'; V.day = t; V.open.more = true; render();
    eq('a habit can start tomorrow, and waits until then', [ph.start, active(ph, t), active(ph, F2(1)), waiting(ph), nextDue(ph, t), score(ph, D(5), t), /Starting later/.test($('#app').innerText)], [F2(1), false, true, 'Starts tomorrow', F2(1), null, true]);
    eq('or in a year', nextDue(hb('x', { start: F2(400) }), t), F2(400));
    habitSheet(); let hf = $('#hform'); hf.name.value = 'Later'; hf.start.value = F2(45); hf.start.dispatchEvent(new Event('change', { bubbles: true }));
    eq('the form takes any start date, and moves the end date after it', [hf.checkValidity(), hf.end.value], [true, F2(75)]); hf.requestSubmit(); eq('and saves it', S.habits.at(-1).start, F2(45));
    S = adopt({ ...fresh(), habits: [hb('pa')] }); ph = S.habits[0]; tick('pa', [9, 8, 7, 2, 1]); eq('four days missed end a streak', streak(ph), 2);
    ph.pauses = [{ id: 'p', from: D(6), to: D(3) }]; upd(); eq('the same four paused keep it', [streak(ph), longestRun(ph).n, score(ph, D(9), D(1)).pct, score(ph, D(9), D(1)).den], [5, 5, 1, 5]);
    eq('a paused day is not missed', [cellState(ph, D(4), t), dayShare(D(4)), unticked(D(4))], ['off', null, []]);
    tick('pa', [4]); eq('a day done in the pause still counts', [streak(ph), active(ph, D(4)), score(ph, D(9), D(1)).den], [6, true, 6]);
    ph.pauses.push({ id: 'q', from: t, to: F2(6) }); upd(); eq('paused now, and back after it', [active(ph, t), active(ph, F2(7)), waiting(ph).startsWith('Paused, back'), nextDue(ph, t), streak(ph)], [false, true, true, F2(7), 6]);
    ph.pauses = [{ id: 'z', from: t, to: F2(200) }]; upd(); eq('the day it is next due is found past a long pause', nextDue(ph, t), F2(201));
    const pw = addDays(weekStart(t), -7), wq = hb('wq', { start: addDays(pw, -14), freq: { type: 'weekly', n: 2 } }); S = adopt({ ...fresh(), habits: [wq] }); ph = S.habits[0];
    for (const d of [addDays(pw, -13), addDays(pw, -12), addDays(pw, -6), addDays(pw, -5)]) S.checks[d] = ['wq']; upd(); const broke = streak(ph); ph.pauses = [{ id: 'p', from: pw, to: addDays(pw, 6) }]; upd();
    eq('a weekly habit keeps its streak over a paused week too', [broke, streak(ph), score(ph, pw, addDays(pw, 6))], [0, 2, null]);
    const run2 = (f, set) => { S = adopt({ ...fresh(), habits: [hb('ui')] }); upd(); render(); pauseSheet('ui'); const q = $('#pform'), say = n => q[n].dispatchEvent(new Event('input', { bubbles: true })); f(q, say); q.requestSubmit(); return S.habits[0].pauses?.map(x => [x.from, x.to]) || null; };
    eq('pausing until a date brings it back that day', run2((q, say) => { q.back.value = F2(10); say('back'); }), [[t, F2(9)]]);
    eq('pausing for a number of days', run2((q, say) => { q.by.value = 'days'; q.days.value = '14'; say('days'); }), [[t, F2(13)]]);
    eq('it can begin later', run2((q, say) => { q.from.value = F2(3); say('from'); q.by.value = 'days'; q.days.value = '2'; say('days'); }), [[F2(3), F2(4)]]);
    eq('a day back before the pause is refused', run2((q, say) => { q.back.value = D(2); say('back'); }), null);
    eq('and so is no number', run2((q, say) => { q.by.value = 'days'; q.days.value = 'abc'; say('days'); }), null);
    S = adopt({ ...fresh(), habits: [hb('st', { pauses: [{ id: 'p', from: D(3), to: F2(3) }] })] }); upd(); pauseSheet('st'); $('[data-stop]').click(); eq('starting again early keeps the days already paused', [S.habits[0].pauses.map(x => [x.from, x.to]), active(S.habits[0], t)], [[[D(3), D(1)]], true]);
    S.habits[0].freq = { type: 'daily', time: 60 }; S.habits[0].pauses = [{ id: 'p', from: t, to: F2(3) }]; upd(); eq('a paused timed habit keeps its charts', TIME_CARDS.map(f => typeof f(S.habits[0])), ['object', 'object', 'object', 'object']);
    eq('tampered pauses are dropped', adopt({ v: 1, yn: 1, habits: [hb('a', { pauses: [{ id: 'a', from: X, to: t }, { id: 'b', from: t, to: D(3) }, { id: X, from: t, to: t }, null] }), hb('b', { pauses: X })] }).habits.map(h => h.pauses ?? null), [null, null]);
    eq('a pause and an edit from two devices are both kept', (() => { const w = { ...fresh(), habits: [hb('m')] }, x = JSON.parse(JSON.stringify(w)), y = JSON.parse(JSON.stringify(w)); x.habits[0].pauses = [{ id: 'p', from: t, to: F2(3) }]; y.habits[0].name = 'New'; const h = merge(w, x, y).habits[0]; return [h.name, h.pauses.length]; })(), ['New', 1]);
    sheet.close(); S = adopt(JSON.parse(keepP)); upd();
    // every picture theme has colours, a scene and a picture for each step, in light and dark
    eq('picture themes draw at every step', SCENES.filter(([k]) => [false, true].some(d => /NaN|undefined/.test(PICTURES[k].scene(d) + [0, .1, .25, .5, .75, .9, 1].map(p => PICTURES[k].mark(p, d)).join('')))), []);
    eq('every tick changes the picture, with up to 30 habits', SCENES.filter(([k]) => [5, 8, 12, 20, 30].some(n => new Set(Array.from({ length: n + 1 }, (_, i) => PICTURES[k].mark(i / n, true))).size <= n)), []);
    eq('a picture changes as the day goes on', SCENES.filter(([k]) => new Set([0, .25, .5, .75, 1].map(p => PICTURES[k].mark(p, true))).size < 5), []);
    // counted habits, and the end of a day
    { const keep = JSON.stringify(S), t = today(), D = i => addDays(t, i), C = (x = {}) => ({ id: 'w', name: 'Water', color: '#007AFF', kind: 'build', topic: null, freq: { type: 'daily', count: 8 }, unit: 'glasses', start: D(-10), end: null, archived: null, ...x }), use = (h, tally = {}) => { S = adopt({ ...fresh(), habits: [h], tally }); edits++; return S.habits[0]; };
      let h = use(C(), { [t]: { w: 5 }, [D(-1)]: { w: 8 }, [D(-2)]: { w: 11 } });
      eq('a count is a share of its goal, and over it is done, no more', [amount(h, t), amount(h, D(-1)), amount(h, D(-2)), amount(h, D(-3))], [0.625, 1, 1, 0]);
      eq('a count in words', [tallySay(h, t), tallySay(h, D(-1)), tallySay(h, D(-2)), tallySay(h, D(-3)), describe(h)], ['3 more glasses', 'Goal met', 'Goal met, 3 over', 'Aim for 8 glasses', 'Every day, 8 glasses']);
      eq('part of a goal keeps the streak without adding to it', streak(h), 2);
      eq('the month counts and totals it', [countIn(h, D(-3), t), tallyIn(h, D(-3), t), dayShare(t)], [2.625, 24, 0.625]);
      step({ dataset: { id: 'w', d: t, act: 'more' } }); eq('a tap adds one', tallyOn(h, t), 6); putTally(h, t, 0); step({ dataset: { id: 'w', d: t, act: 'less' } }); eq('and it never goes below none', [tallyOn(h, t), S.tally[t] ?? null], [0, null]);
      setAmount(h, t, 1); eq('ticking a counted habit fills it', tallyOn(h, t), 8);
      h = use(C(), { [D(-1)]: { w: 8 }, [t]: { w: 9 } }); editHabit(h, { ...C(), freq: { type: 'daily', count: 10 } }); eq('a new goal starts today and keeps the old days', [amount(h, D(-1)), amount(h, t)], [1, 0.9]);
      h = use(C({ freq: { type: 'daily' }, unit: undefined })); S.checks[D(-1)] = ['w']; editHabit(h, { ...C() }); putTally(h, t, 4); eq('changing a tick to a count keeps the ticks', [amount(h, D(-1)), amount(h, t), countIn(h, D(-1), t)], [1, 0.5, 1.5]);
      eq('tampered counts are dropped', (x => [x.tally, x.habits[0].freq, 'unit' in x.habits[0]])(adopt({ v: 1, yn: 1, habits: [C({ freq: { type: 'daily', count: 'x' }, unit: {} })], tally: { [t]: { w: '<b>', '<i>': 3 }, nope: { w: 2 } } })), [{}, { type: 'daily' }, false]);
      eq('counts from two devices are both kept', (() => { const w = { ...fresh(), habits: [C()] }, x = JSON.parse(JSON.stringify(w)), y = JSON.parse(JSON.stringify(w)); x.tally = { [t]: { w: 3 } }; y.tally = { [D(-1)]: { w: 8 } }; return merge(w, x, y).tally; })(), { [t]: { w: 3 }, [D(-1)]: { w: 8 } });
      eq('every theme has an ending', SCENES.map(x => x[0]).filter(k => !FINISH[k]), []); eq('and is in one group', SCENES.map(x => x[0]).filter(k => LOOKS.filter(g => g[2].includes(k)).length !== 1), []);
      S = adopt(JSON.parse(keep)); edits++; }
    // if it happens, and not today
    { const keep = JSON.stringify(S), t = today(), y = addDays(t, -1), B = (id, x = {}) => ({ id, name: id, color: '#007AFF', kind: 'build', freq: { type: 'daily' }, start: addDays(t, -40), ...x }), mk = hs => { S = adopt({ ...fresh(), habits: hs }); edits++; };
      mk([B('a'), B('b'), B('run', { maybe: true })]); S.checks = { [y]: ['a'] }; edits++; const run = S.habits[2], p0 = judge(y, true); eq('one that only counts if it happens costs nothing', [p0.habits, p0.due, judge(y).due], [50, 2, 2]);
      S.checks[y].push('run'); edits++; eq('and adds when it does', [judge(y, true).habits, judge(y, true).due, judge(y).due], [67, 3, 3]);
      eq('it has no misses, no streak and no score', [score(run, addDays(t, -20), t), streak(run), nextDue(run, t), describe(run), unticked(y)], [null, 0, null, 'If it happens', ['b']]);
      eq('days without it are still there to compare', grid().rows.find(r => r.h.id === 'run').v.slice(-3), [0, 0, 1]);
      S.habits[0].topic = S.habits[2].topic = 'Exercise'; S.settings.group = 'on'; V.tab = 'today'; V.day = t; edits++; { const d = document.createElement('div'); d.innerHTML = renderToday(); eq('it sits in its usual section, and is not one of those left', [[...d.querySelectorAll('.tgroup')].map(g => [g.dataset.topic, ...[...g.querySelectorAll('.hold')].map(x => x.dataset.id)]), d.querySelector('[data-sec="due"] .card-top .muted').textContent], [[['Exercise', 'a', 'run'], ['', 'b']], '2 left']); } S.settings.group = 'off';
      const [a, b] = S.habits; S.checks = { [y]: ['a'], [addDays(t, -2)]: ['a', 'b'], [t]: ['b'] }; edits++; eq('a missed day breaks the streak', streak(b), 1); putHidden(b, y, true); edits++;
      eq('not that day leaves it out of the points', [judge(y, true).habits, judge(y, true).due, active(b, y)], [100, 1, false]); eq('and is not a miss', [streak(b), score(b, addDays(t, -2), t).den, grid().rows.find(r => r.h.id === 'b').v.at(-1)], [2, 2, null]);
      S.checks[t] = ['a']; edits++; notToday('a', t); eq('hiding one takes its tick off', [S.checks[t], S.hide[t]], [undefined, ['a']]); $('#toast button').click(); eq('and Undo brings both back', [S.checks[t], S.hide[t]], [['a'], undefined]);
      eq('both are kept in a backup', (x => [x.hide, x.habits[2].maybe])(adopt(JSON.parse(JSON.stringify(S)))), [{ [y]: ['b'] }, true]);
      eq('and sync from two devices', (() => { const w = JSON.parse(JSON.stringify(S)), m = { ...w, hide: { ...w.hide, [t]: ['a'] } }, o = { ...w, checks: { ...w.checks, [addDays(t, -5)]: ['a'] } }, z = merge(w, o, m); return [z.hide[t], z.checks[addDays(t, -5)]]; })(), [['a'], ['a']]);
      S = adopt(JSON.parse(keep)); edits++; }
    // partly, for cutting back; and putting things in an order
    { const keep = JSON.stringify(S), y = addDays(today(), -1), B = (id, x = {}) => ({ id, name: id, color: '#007AFF', kind: 'build', freq: { type: 'daily' }, start: addDays(y, -5), ...x }); S = adopt({ ...fresh(), habits: [B('a', { topic: 'Health' }), B('b', { topic: 'Study' }), B('c', { topic: 'Health' }), B('x', { kind: 'reduce' }), B('z', { kind: 'reduce' }), B('d')] }); edits++; V.tab = 'today'; V.day = today();
      const [x, z] = reduces(); setDid(x, y, 0.5); setDid(z, y, 0); eq('partly counts for half, and as a day it was done', [didIn(x, y, y), did(x, y), clearRun(x), bonusRows(y).find(r => r[0] === 'Cutting back').slice(1, 3)], [{ n: 1, did: 0.5 }, true, 0, ['1½ of 2 avoided', 8]]);
      eq('partly is kept in a backup', adopt(JSON.parse(JSON.stringify(S))).counts[y], { x: 0.5, z: 0 });
      orderHabits(['c', 'a']); eq('habits change places among themselves only', S.habits.map(h => h.id), ['c', 'b', 'a', 'x', 'z', 'd']);
      S.settings.group = 'on'; orderTopics(['Study', '', 'Health']); edits++; const heads = () => { const d = document.createElement('div'); d.innerHTML = renderToday(); return [[...d.querySelectorAll('.tgroup h3')].map(h => h.textContent), [...d.querySelectorAll('[data-sec]')].map(h => h.dataset.sec)]; };
      eq('sections are kept in the order they were put in', heads(), [['Study', 'No topic', 'Health'], ['due', 'cut']]); S.settings.cutFirst = true; eq('cutting back can come first', heads()[1], ['cut', 'due']);
      eq('the order is kept in a backup, and anything odd in it is dropped', (k => [k.topics, k.topicless, k.cutFirst, k.ownOrder])(adopt({ v: 1, yn: 1, settings: { topics: ['A', { a: 1 }, 'B'], topicless: 'x', cutFirst: 'yes', ownOrder: true } }).settings), [['A', 'B'], 60, false, true]);
      S = adopt(JSON.parse(keep)); edits++; }
    // the number pad
    { const go = (kind, s) => { let t = '', done = false; for (const n of s) { const x = padType(kind, t, n); if (!x) return 'no'; t = x.t; done = x.done; } return [padRead(kind, t), done]; };
      eq('a time is four digits, or three when it starts past 2', [go('time', '2251'), go('time', '656'), go('time', '0020'), go('time', '25'), go('time', '127')], [['22:51', true], ['06:56', true], ['00:20', true], 'no', 'no']);
      eq('hours asleep are three digits, or four from ten hours', [go('dur', '802'), go('dur', '1030'), go('dur', '130'), go('dur', '86')], [[482, true], [630, true], [90, false], 'no']);
      eq('a score goes up to 100', [go('score', '80'), go('score', '100'), go('score', '10'), go('score', '101')], [[80, true], [100, true], [10, false], 'no']);
      eq('a box shows what it holds', ['time', 'dur', 'dur', 'score'].map((k, i) => padRead(k, padText(k, ['07:05', 482, 605, 9][i]))), ['07:05', 482, 605, 9]);
      const keep = JSON.stringify(S), d = today(), tap = s => $(`#sform ${s}`).click(); S = adopt({ ...fresh(), plans: { [d]: { tBed: '22:45', tWake: '07:00', gHours: 480 } }, days: { [addDays(d, -1)]: { k: ['Night out'] } } }); edits++;
      sleepSheet(d); for (const n of '225106568028') tap(`[data-n="${n}"]`); tap('[data-n="0"]'); eq('the pad goes once all four are in', !!$('#sform .npad'), false);
      tap('[data-at="tBed"]'); for (const n of '2330') tap(`[data-n="${n}"]`); tap('[data-at="tWake"]'); tap('[data-tag="Caffeine"]'); tap('[data-drink="1"]'); tap('[data-note]'); $('#sform textarea').value = 'hot'; $('#sform textarea').dispatchEvent(new Event('input', { bubbles: true })); $('#sform').requestSubmit();
      eq('a night is saved with everything in it', [S.sleep[d], S.days[addDays(d, -1)].alc, S.plans[d]], [{ score: 80, tBed: '23:30', tWake: '07:00', gHours: 480, planned: true, aBed: '22:51', aWake: '06:56', asleep: 482, tags: ['Caffeine'], note: 'hot' }, 1, undefined]);
      const was = JSON.stringify(S.sleep[d]); sleepSheet(d); $('#sform').requestSubmit(); eq('opening it and saving changes nothing', JSON.stringify(S.sleep[d]), was);
      sleepSheet(d); tap('[data-had="0"]'); $('#sform').requestSubmit(); eq('no plan goes back to the usual goals', [S.sleep[d].planned, S.sleep[d].tBed], [false, '22:30']);
      delete S.sleep[d]; sleepSheet(d); $('#sform').requestSubmit(); eq('nothing is saved while a box is empty', S.sleep[d], undefined); $('#sheet').close(); S = adopt(JSON.parse(keep)); edits++; }
    // asking how a day went
    { const keep = JSON.stringify(S), y = addDays(today(), -1), RD = Date, at = (n, f) => { const b = parse(today()), fixed = new RD(b.getFullYear(), b.getMonth(), b.getDate(), n, 30).getTime(); window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } }; try { return f(); } finally { window.Date = RD; } }; localStorage.removeItem(SKIPPED);
      S = adopt({ ...fresh(), habits: [{ id: 'q', name: 'Q', color: '#007AFF', kind: 'build', freq: { type: 'daily' }, start: addDays(y, -5) }], checks: { [y]: ['q'] } }); edits++; V.day = today(); V.tab = 'today';
      eq('yesterday is asked about in the morning, today from 16:00', [at(9, askBack), at(17, askBack)], [y, today()]);
      setDay(today(), { well: ['Good energy'] }); setDay(y, { better: ['Too tired'] }); eq('and not once it is answered', [at(9, askBack), at(17, askBack)], [null, null]);
      S.days = {}; skipBack(today()); eq('or put off', at(17, askBack), null); localStorage.removeItem(SKIPPED);
      setDay(today(), { k: ['Night out'], main: 'Night out' }); backSheet(today()); eq('alcohol is not asked about when looking back', /alcohol/i.test($('#sheet').innerText), false); eq('the focus is', !!$('#sheet [data-went="yes"]'), true);
      $('#sheet [data-went="yes"]').click(); eq('the answers count up', /2 of 3 answered, \+10 points/.test($('#sheet').innerText), true); sheet.close();
      for (const [tab, sub] of [['today', ''], ['sleep', ''], ['month', ''], ['settings', ''], ...['', 'now', 'habits', 'sleep', 'days', 'all'].map(x => ['insights', x])]) { V.tab = tab; V.ins_ = sub; render(); if (/undefined|NaN|\[object/.test($('#app').innerText)) eq(`${tab} ${sub} reads well`, false, true); }
      V.ins_ = ''; V.tab = 'today'; S = adopt(JSON.parse(keep)); edits++; }
    // parts of the day, and the welcome page
    { const keep = JSON.stringify(S), P = (id, x = {}) => ({ id, name: id, color: '#007AFF', kind: 'build', topic: null, freq: { type: 'daily' }, start: addDays(today(), -5), end: null, archived: null, ...x }), RealDate = Date;
      const atHour = (n, f) => { const base = parse(today()), fixed = new RealDate(base.getFullYear(), base.getMonth(), base.getDate(), n, 30).getTime(); window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } }; try { return f(); } finally { window.Date = RealDate; } };
      eq('the part of the day turns at 4, 12 and 18', [0, 3, 4, 11, 12, 17, 18, 23].map(partNow), ['eve', 'eve', 'am', 'am', 'pm', 'pm', 'eve', 'eve']);
      eq('an older save has parts off and the welcome page on', (x => [x.parts, x.hello])(adopt({ v: 1, yn: 1, settings: {} }).settings), ['off', 'on']);
      eq('a tampered part or switch is dropped', (x => [x.settings.parts, x.settings.hello, 'part' in x.habits[0], x.habits[1].part])(adopt({ v: 1, yn: 1, settings: { parts: '<b>', hello: 3 }, habits: [P('a', { part: '<b>' }), P('b', { part: 'eve' })] })), ['off', 'on', false, 'eve']);
      S = adopt({ ...fresh(), habits: [P('morn', { part: 'am' }), P('late', { part: 'eve' }), P('free')] }); edits++; V.day = today();
      const heads = () => { const d = document.createElement('div'); d.innerHTML = renderToday(); return [...d.querySelectorAll('.card-top h2')].map(x => x.textContent); }, asks = () => { HELLO.did.clear(); return helloAsks().map(a => a.id); };
      eq('with parts off, Due is one list', atHour(9, heads), ['Due']);
      S.settings.parts = 'on'; eq('with parts on, it opens at the part it is now', [atHour(9, heads), atHour(20, heads)], [['Morning', 'Any time', 'Evening'], ['Evening', 'Any time', 'Morning']]);
      eq('an evening habit is not suggested in the morning', [atHour(9, asks).includes('hlate'), atHour(20, asks).includes('hlate')], [false, true]);
      S.settings.parts = 'off'; eq('unless parts are off', atHour(9, asks).includes('hlate'), true);
      setAmount(S.habits[0], today(), 1); eq('a done habit is not suggested', atHour(9, asks).includes('hmorn'), false);
      S.off[today()] = 'Ill'; edits++; eq('nor any habit on a day off', atHour(9, asks).filter(x => x[0] === 'h'), []); delete S.off[today()];
      S.habits.push(P('cut', { kind: 'reduce' })); edits++; eq('cutting back is asked about in the evening only', [atHour(9, asks), atHour(14, asks), atHour(20, asks)].map(l => l.includes('ccut')), [false, false, true]);
      eq('there is always something to suggest, once each', [1, 9, 14, 20, 23].map(n => (l => l.length > 4 && new Set(l).size === l.length)(atHour(n, asks))), [true, true, true, true, true]);
      S = fresh(); edits++; eq('with no habits it starts with adding one', atHour(9, asks)[0], 'first');
      S = adopt({ ...fresh(), habits: [P('"><img src=x>')].map(h => ({ ...h, id: 'x' })) }); edits++; HELLO.on = false; hello(); HELLO.i = 0; eq('a name is never read as code on it', [!!$('#hello').textContent, $$('#hello img').length], [true, 0]);
      {
        const own = [...PALETTES, ...SCENES].map(([k]) => k).filter(k => VIEWS.count(k)), seen = () => $('#hello .vista')?.dataset.key, open = pal => { helloClose(); S.settings.palette = pal; applyLook(); hello(); return seen(); };
        eq('every theme has a scene of its own here', own.join(' '), 'night sunset mint ember sakura sprout meadow lavender peach phases hills mist bluebell clearing dawn trails fireflies lake moth vanda slipper dancing blackorchid glasshouse beeorchid butterflies microscope dna jellyfish rockpool frogpond honeybees robin');
        eq('each of those scenes draws, light and dark', own.filter(k => [true, false].some(d => Array.from({ length: VIEWS.count(k) }, (_, i) => VIEWS.draw(k, d, i)).some(x => /NaN|undefined|null/.test(x)))), []);
        const three = [open('blackorchid'), open('blackorchid'), open('blackorchid')]; eq('black orchids swap scene each time it opens', [three[0] === three[1], three[0] === three[2]], [false, true]);
        const el = $('#hello .vista svg'); $('[data-hello="else"]').click(); eq('Something else leaves the scene alone', $('#hello .vista svg') === el, true);
        S.settings.theme = 'dark'; applyLook(); render(); const night = seen(); S.settings.theme = 'light'; applyLook(); render(); eq('the scene follows light and dark', [/true/.test(night), /false/.test(seen())], [true, true]);
      }
      helloClose(); eq('closing it gives the page back', [HELLO.on, $('#app').inert, document.documentElement.classList.contains('greeting')], [false, false, false]);
      S = adopt(JSON.parse(keep)); edits++; }
    { const keep = JSON.stringify(S), t = today(), old = addDays(POINTS_FROM, -1), H = (id, start = addDays(old, -60)) => ({ id, name: id, color: '#000', kind: 'build', freq: { type: 'daily' }, start, end: null, archived: null }), day = (d = t) => { edits++; return judge(d, true); };
      const set = (n, extra = 0) => { S = fresh(); S.settings.goodDay = 65; S.habits = [...Array.from({ length: n }, (_, i) => H('h' + i)), ...Array.from({ length: extra }, (_, i) => H('x' + i, t))]; };
      set(7); S.checks[t] = ['h0', 'h1', 'h2', 'h3']; eq('points start as the share done', [day().points, day().good, day().need], [57, false, 1]);
      S.sleep[t] = { tBed: '22:30', aBed: '22:30', tWake: '07:00', aWake: '07:00', asleep: 300, gHours: 480 }; S.days[t] = { k: ['Study day'], went: 'yes' };
      eq('sleep goals and the focus add to them', [day().points, day().bonus, day().good], [77, 20, true]);
      S.days[t].went = 'part'; eq('partly is half', day().bonus, 15); S.days[t].went = 'no'; S.sleep = {}; eq('missing them takes nothing away', day().points, 57);
      S.habits.push({ ...H('c0'), kind: 'reduce' }, { ...H('c1'), kind: 'reduce' }); S.counts[t] = { c0: 0, c1: 1 }; S.days[t].well = ['Sleep']; eq('so do cutting back and looking back', [day().bonus, day().points], [10, 67]);
      S.checks[t] = S.habits.map(h => h.id); eq('never past 100', day().points, 100);
      S.checks = {}; S.counts[t] = { c0: 0, c1: 0 }; S.days[t].went = 'yes'; S.sleep[t] = { tBed: '22:30', aBed: '22:30', tWake: '07:00', aWake: '07:00', asleep: 480, gHours: 480 }; S.settings.goodDay = 50; eq('the bonus alone is never a good day', [day().bonus, day().good], [40, false]);
      set(7, 4); S.checks[t] = ['h0', 'h1', 'h2', 'h3', 'h4']; eq('on a busy day the usual number is enough', [day().due, day().points, day().good, day().busy], [11, 45, true, true]);
      S.checks[t].pop(); eq('and one short of it is not', [day().good, day().need], [false, 1]);
      set(7); S.checks[old] = ['h0', 'h1', 'h2', 'h3']; S.sleep[old] = { tBed: '22:30', aBed: '22:30' }; eq('days before points keep the plain share', [day(old).points ?? null, day(old).good, dayShare(old) === 4 / 7], [null, false, true]);
      const y = addDays(t, -1); setGoal(50); eq('a new goal counts from today', [goalAt(y), goalAt(t), S.settings.goodWas], [65, 50, [{ to: y, v: 65 }]]);
      setGoal(55); eq('changed twice in a day, the days before keep theirs', [goalAt(y), goalAt(t), S.settings.goodWas.length], [65, 55, 1]);
      eq('it is still there after a backup', adopt(JSON.parse(JSON.stringify(S))).settings.goodWas, [{ to: y, v: 65 }]); setGoal(65); eq('and changed back leaves nothing behind', S.settings.goodWas ?? null, null);
      const w = (a, b, c, d) => { const x = fair({ num: a, den: b }, { num: c, den: d }, 'the week before'); return [x.val, x.say, x.up, x.down]; };
      eq('a busier week goes by how many', w(39, 58, 30, 40), ['39 of 58', '9 more than the week before, with 18 more planned', true, false]);
      eq('a lighter week goes by the share', w(19, 24, 30, 40), ['79%', '4 points better, with 16 fewer planned', true, false]);
      eq('it only says less when both went down', [w(25, 58, 30, 40)[3], w(12, 24, 30, 40)[3], w(30, 58, 30, 40)[3], w(18, 24, 30, 40)[3]], [true, true, false, false]);
      eq('weeks that asked for the same go by the share', w(28, 40, 30, 40), ['70%', '5 points less than the week before', false, true]);
      const wk = roundWeek(); S = fresh(); S.habits = [H('a', addDays(wk, -30)), H('b', wk), H('c', wk)]; for (let i = -7; i < 7; i++) S.checks[addDays(wk, i)] = i < 0 ? ['a'] : i < 5 ? ['a', 'b'] : ['a']; edits++;
      eq('the round-up does not mark down a week with new habits', /5 more than the week before, with 1?\d+ more planned/.test(roundCard()), dow(t) === 6 || roundup(wk).now.den === 21);
      S = adopt(JSON.parse(keep)); edits++; }
    return out;
  });
  let bad = 0;
  for (const [n, ok, got, want] of r) { console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); if (!ok) bad++; }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
