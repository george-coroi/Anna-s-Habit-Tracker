/* Patterns: the sums that compare days with something to days without it.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed.

   Three things keep chance out of the results:
   - like is compared with like: weekends with weekends, one part of the four months with the same part,
     and days near an exam, a trip or a holiday with each other
   - the more pairs are compared, the bigger a gap has to be before it is shown
   - a day with nothing else logged is left out, because it was probably never filled in */
const SPAN = 120;      // days looked back over
const LEAST = 0.15;    // a smaller difference in how often something is done is not worth showing

/* results are kept until something is saved (app.js counts the saves in `edits`) */
let kept = {}, keptAt = '';
function once(name, fn) {
  const now = `${edits} ${today()}`; if (now !== keptAt) { keptAt = now; kept = {}; }
  return name in kept ? kept[name] : (kept[name] = fn());
}

/* list: [{ on, y, t, k }], y the result, t the result to test if that is not y, k the group it is compared within.
   The gap is averaged over the groups and divided by its standard error (z). `many` is how many things are compared
   at once, `share` says y runs from 0 to 1. Null when there are too few of either. */
function compare(list, { many = 1, min = 6, share = false, least = share ? LEAST : 0 } = {}) {
  const on = list.filter(x => x.on), off = list.filter(x => !x.on);
  if (on.length < min || off.length < min) return null;
  const groups = {}; for (const x of list) (groups[x.k] ||= [[], []])[x.on ? 1 : 0].push(x.t ?? x.y);
  const miss = l => { const m = avg(l); return sum(l.map(x => (x - m) ** 2)); };
  let w = 0, gaps = 0, left = share ? 0.5 : 0, free = list.length - 1;
  for (const [p, q] of Object.values(groups)) {
    free--;
    if (!p.length || !q.length) { left += miss(p.concat(q)); continue; }
    const g = p.length * q.length / (p.length + q.length);
    w += g; gaps += g * (avg(q) - avg(p)); left += miss(p) + miss(q);
  }
  if (!w || free < 4) return null;
  const a = avg(on.map(x => x.y)), b = avg(off.map(x => x.y)), d = gaps / w, se = Math.sqrt(left / free / w);
  const z = se > 1e-9 ? d / se : Math.sign(d) * 99, need = many > 20 ? 3.3 : many > 6 ? 2.9 : 2.5;
  const clear = Math.abs(z) >= need && Math.abs(d) >= least && Math.sign(a - b) === Math.sign(d), few = Math.min(on.length, off.length);
  return { on: a, off: b, d, z, clear, nOn: on.length, nOff: off.length, sure: !clear ? '' : few < 10 ? 'Early' : few >= 12 && Math.abs(z) >= need + 1 ? 'Strong' : 'Likely' };
}
/* the two averages with the groups evened out, so that they differ by the gap that is quoted */
const even = c => { const m = (c.on * c.nOn + c.off * c.nOff) / (c.nOn + c.nOff), p = c.nOff / (c.nOn + c.nOff); return [m + c.d * p, m - c.d * (1 - p)]; };
const withBars = (c, f, k, on = 'With', off = 'Without') => { const [a, b] = even(c); return [[on, f(a), a / k], [off, f(b), b / k]]; };
const weekendDay = d => dow(d) >= 5;   // also the nights that end on a Saturday or Sunday morning

/* every running habit on each of the last SPAN days: 1 done, 0.5 partly, 0 not, null when it was not due or not answered */
const grid = () => once('grid', () => {
  const t = today(), days = Array.from({ length: SPAN }, (_, i) => addDays(t, i - SPAN));
  const list = S.habits.filter(h => running(h, t));
  const rows = list.map(h => {
    const has = days.map(d => isReduce(h) ? did(h, d) != null : amount(h, d) > 0);
    return { h, has, v: days.map((d, i) => !active(h, d) ? null : isReduce(h) ? (has[i] ? didAmt(h, d) : null) : has[i] ? amount(h, d) : isOff(d) || !(isFlex(h) || h.maybe || scheduled(h, d)) ? null : 0) };
  });
  const base = days.map(d => !!S.sleep[d] || !!S.none[d]), n = days.map((_, i) => rows.filter(r => r.has[i]).length);
  /* was the day filled in, going by anything other than the habits being compared? */
  const seen = (i, ...but) => base[i] || n[i] - but.filter(r => r.has[i]).length > 0;
  return { days, rows, seen, k: days.map((d, i) => `${weekendDay(d)}${Math.floor(i / 40)}${isTouched(d)}`), weekend: days.map(d => `${weekendDay(d)}`) };
});
const buildRows = () => grid().rows.filter(r => !isReduce(r.h));
const pct = x => `${Math.round(clamp(x, 0, 1) * 100)}%`;   // averages evened out between weekdays and weekends can land just past the ends
const q = h => `“${esc(h.name)}”`;

/* A finding is one clear result in a form any card can show:
   { id, h, title, sub, val, tone, say, tip, bars, sure, z, n } */
const strongest = l => l.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
const share2 = (c, on, off) => [[on, pct(c.on), c.on * 100], [off, pct(c.off), c.off * 100]];

/* ---- habits done on the same day ---- */
const pairs = () => once('pairs', () => {
  const g = grid(), sets = [];
  g.rows.forEach((a, i) => g.rows.slice(i + 1).forEach(b => {
    if (isReduce(a.h) && isReduce(b.h)) return;
    const both = g.days.map((_, j) => j).filter(j => a.v[j] != null && b.v[j] != null && g.seen(j, a, b));
    const list = (x, y) => both.filter(j => x.v[j] !== 0.5).map(j => ({ on: x.v[j] === 1, y: y.v[j], k: g.k[j] }));
    const few = l => Math.min(l.filter(x => x.on).length, l.filter(x => !x.on).length);
    const ab = list(a, b), ba = list(b, a);
    const first = isReduce(a.h) ? true : isReduce(b.h) ? false : few(ab) >= few(ba);
    if (few(first ? ab : ba) >= 6) sets.push(first ? [a.h, b.h, ab] : [b.h, a.h, ba]);
  }));
  const found = sets.map(([a, b, l]) => ({ a, b, c: compare(l, { many: sets.length, share: true }) })).filter(x => x.c?.clear).map(({ a, b, c }) => ({
    id: `pair-${[a.id, b.id].sort().join('-')}-${c.d > 0 ? 'up' : 'down'}`, up: c.d > 0, h: b, also: a, z: c.z, sure: c.sure, n: c.nOn + c.nOff,
    title: `${esc(b.name)} and ${esc(a.name)}`, sub: `${esc(b.name)}: ${pct(c.on)} on days with ${esc(a.name)}, ${pct(c.off)} without`,
    say: `You do ${q(b)} ${c.d > 0 ? 'more' : 'less'} often on days with ${q(a)}.`, bars: share2(c, `Days with ${esc(a.name)}`, 'Days without'),
    tip: isReduce(a) ? '' : c.d > 0 ? 'Planning them for the same day may help both.' : 'Try giving them different days.' }));
  return { compared: sets.length, found: strongest(found) };
});

/* ---- the day after doing it against the day after not doing it. Grouped by weekend only: short groups would make
   any habit look less likely the second day ---- */
const runs = () => once('runs', () => {
  const g = grid(), sets = g.rows.map(r => ({ h: r.h, l: g.days.map((_, j) => j).filter(j => j && r.v[j] != null && r.v[j - 1] != null && r.v[j - 1] !== 0.5 && g.seen(j, r) && g.seen(j - 1, r)).map(j => ({ on: r.v[j - 1] === 1, y: r.v[j], k: g.weekend[j] })) }));
  const tried = sets.filter(x => Math.min(x.l.filter(y => y.on).length, x.l.filter(y => !y.on).length) >= 6);
  return { compared: tried.length, found: strongest(tried.map(({ h, l }) => ({ h, c: compare(l, { many: tried.length, share: true }) })).filter(x => x.c?.clear).map(({ h, c }) => ({
    id: `run-${h.id}-${c.d > 0 ? 'up' : 'down'}`, h, up: c.d > 0, z: c.z, sure: c.sure, n: c.nOn + c.nOff, rate: c.on,
    title: esc(h.name), sub: `${pct(c.on)} the day after doing it, ${pct(c.off)} the day after not`,
    say: `You are ${c.d > 0 ? 'more' : 'less'} likely to do ${q(h)} the day after doing it.`, bars: share2(c, 'The day after doing it', 'The day after not'),
    tip: isReduce(h) ? '' : c.d > 0 ? 'The first day back matters most.' : 'Leave a rest day between, or plan it for every other day.' }))) };
});

/* ---- how many due days it takes to come back after a miss ---- */
const comebacks = () => once('comebacks', () => buildRows().filter(r => !isFlex(r.h) && !r.h.maybe).map(r => {
  const gaps = []; let n = 0;
  for (const v of r.v) if (v != null) { if (v) { if (n) gaps.push(n); n = 0; } else n++; }
  const mid = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  return { h: r.h, n: gaps.length, first: gaps.filter(x => x === 1).length, mid };
}).filter(x => x.n >= 3).sort((a, b) => b.mid - a.mid || a.first / a.n - b.first / b.n));

/* ---- the share done on each weekday, one row for each habit ---- */
const habitDays = () => once('habitDays', () => { const g = grid(); return buildRows().filter(r => r.h.freq.type !== 'monthly').map(r => {
  const days = Array.from({ length: 7 }, () => []);
  r.v.forEach((v, i) => { if (v != null && i >= SPAN - 84) days[dow(g.days[i])].push(v); });
  return { h: r.h, days: days.map(l => l.length >= 3 ? avg(l) : null) };
}).filter(x => x.days.filter(y => y != null).length >= 3); });

/* ---- light days against full ones. Each day is tested against what the habits due on it usually get, so a full day
   is not marked down for having harder habits on it ---- */
const loadStats = () => once('load', () => {
  const g = grid(), rows = buildRows().filter(r => !isFlex(r.h) && !r.h.maybe), usual = rows.map(r => avg(r.v));
  const days = g.days.map((d, i) => { const due = rows.map((r, j) => [r.v[i], usual[j]]).filter(x => x[0] != null); return { n: due.length, y: avg(due.map(x => x[0])), t: avg(due.map(x => x[0] - x[1])), k: `${weekendDay(d)}`, ok: due.length && !isOff(d) && g.seen(i) }; }).filter(x => x.ok);
  const cuts = [...new Set(days.map(x => x.n))].sort((a, b) => a - b).slice(1).map(k => ({ k, few: Math.min(days.filter(x => x.n >= k).length, days.filter(x => x.n < k).length) })).sort((a, b) => b.few - a.few);
  if (!cuts.length || cuts[0].few < 8) return { days: days.length, same: days.length >= 28 };
  const k = cuts[0].k, c = compare(days.map(x => ({ on: x.n >= k, y: x.y, t: x.t, k: x.k })), { share: true, least: 0.08 });
  return { days: days.length, k, c };
});

/* ---- what happens the day after a kind of night ---- */
const middle = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const nightKinds = () => once('kinds', () => {
  const last = grid().days.map(d => S.sleep[d]).filter(Boolean), sc = middle(last.map(e => e.score).filter(x => x != null)), hr = middle(last.map(e => e.asleep).filter(x => x != null));
  const top = sc == null ? null : Math.round(sc / 5) * 5, long = hr == null ? null : Math.round(hr / 15) * 15;
  return {
    score: { test: e => e.score == null || top == null ? null : e.score >= top, on: `after a score of ${top} or more`, off: 'after a lower score' },
    plan: { test: e => { const c = calc(e); return c.bedOff == null || c.wakeOff == null || c.asleep == null ? null : c.hits >= 2; }, on: 'after hitting 2 or 3 sleep goals', off: 'after hitting fewer' },
    hours: { test: e => e.asleep == null || long == null ? null : e.asleep >= long, on: `after ${dur(long, true)} or more asleep`, off: 'after less' },
    late: { test: e => { const x = calc(e).bedOff; return x == null ? null : x > S.settings.margin; }, on: 'after a late night', off: 'after going to bed on time' },
    short: { test: e => { const c = calc(e); return c.asleep == null ? null : !c.onHours; }, on: 'after a short night', off: 'after enough sleep' },
  };
});
function afterNight(kinds, reduce) {
  return once(`after-${kinds}`, () => {
    const g = grid(), sets = [];
    for (const r of g.rows) if (isReduce(r.h) === !!reduce) for (const kind of kinds) {
      const l = g.days.map((d, i) => ({ i, on: S.sleep[d] && r.v[i] != null ? nightKinds()[kind].test(S.sleep[d]) : null })).filter(x => x.on != null).map(x => ({ on: x.on, y: r.v[x.i], k: g.k[x.i] }));
      if (Math.min(l.filter(x => x.on).length, l.filter(x => !x.on).length) >= 6) sets.push({ h: r.h, kind, l });
    }
    const best = {};
    for (const { h, kind, l } of sets) { const c = compare(l, { many: kinds.length > 1 ? Math.max(sets.length, MANY) : sets.length, share: true }); if (c?.clear && !(Math.abs(best[h.id]?.c.z) >= Math.abs(c.z))) best[h.id] = { h, kind, c }; }
    const found = strongest(Object.values(best).map(({ h, kind, c }) => { const w = nightKinds()[kind]; return {
      id: `${kind}-${h.id}-${c.d > 0 ? 'up' : 'down'}`, h, kind, up: c.d > 0, z: c.z, sure: c.sure, n: c.nOn + c.nOff, rate: c.on, low: c.off,
      title: esc(h.name), sub: `${pct(c.on)} ${w.on}, ${pct(c.off)} ${w.off}`, say: `${isReduce(h) ? `${q(h)} happens` : `You do ${q(h)}`} ${c.d > 0 ? 'more' : 'less'} often ${w.on}.`,
      bars: share2(c, w.on[0].toUpperCase() + w.on.slice(1), w.off[0].toUpperCase() + w.off.slice(1)), tip: '' }; }));
    return { compared: sets.length, found, same: [...new Set(sets.map(x => x.h))].filter(h => !best[h.id]) };
  });
}
const afterGood = () => afterNight(['plan', 'hours']), afterLate = () => afterNight(['late']), afterShort = () => afterNight(['short'], true);

/* ---- hours asleep, and the share of habits done the next day ---- */
const sweetSpot = () => once('sweet', () => {
  const g = grid(), list = g.days.map((d, i) => ({ h: S.sleep[d]?.asleep, y: dayShare(d), k: g.weekend[i] })).filter(x => x.h != null && x.y != null).map(x => ({ ...x, h: Math.floor(x.h / 60) }));
  const cols = [...new Set(list.map(x => x.h))].sort((a, b) => a - b).map(h => ({ h, n: list.filter(x => x.h === h).length, p: avg(list.filter(x => x.h === h).map(x => x.y)) })).filter(x => x.n >= 5);
  if (cols.length < 2) return { cols: [] };
  const best = cols.reduce((a, b) => b.p > a.p ? b : a), c = compare(list.map(x => ({ on: x.h === best.h, y: x.y, k: x.k })), { many: 7, min: 5, share: true, least: 0.05 });
  return { cols, best: c?.clear ? best.h : null, sure: c?.sure };
});

/* ---- weeks when bedtime stayed put against weeks when it moved about, over half a year ---- */
const steadyWeeks = () => once('steady', () => {
  const ws = weekStart(today()), weeks = Array.from({ length: 26 }, (_, i) => rangeStats(addDays(ws, -7 * (i + 1)), addDays(ws, -7 * i - 1))).filter(w => w.nights >= 4 && w.sd != null && w.asleep != null);
  if (weeks.length < 8) return { weeks: weeks.length };
  const cut = middle(weeks.map(w => w.sd));
  return { weeks: weeks.length, cut, c: compare(weeks.map(w => ({ on: w.sd < cut, y: w.asleep, k: 0 })), { min: 4, least: 5 }) };
});

/* ---- the bedtime after a nap ---- */
const napNights = () => once('naps', () => {
  const g = grid(), late = n => tmin(n.end) >= 960 || tmin(n.end) < tmin(n.start);
  const nights = g.days.concat(today()).filter(d => S.sleep[d]?.aBed).map(d => { const l = S.naps.filter(n => n.d === addDays(d, -1) && n.end); return { y: nightMin(S.sleep[d].aBed), k: `${weekendDay(d)}`, nap: !l.length ? 0 : l.some(late) ? 2 : 1 }; });
  const against = v => ({ n: nights.filter(x => x.nap === v).length, c: compare(nights.filter(x => x.nap === v || !x.nap).map(x => ({ ...x, on: x.nap === v })), { many: 2, min: 4, least: 5 }) });
  return { late: against(2), early: against(1) };
});

/* ---- everything that might go with a longer or shorter night, in one list ---- */
const goodNight = () => once('good', () => {
  const g = grid(), t = today(), nights = g.days.slice(1).concat(t).map((d, i) => ({ d, i, e: S.sleep[d], k: `${weekendDay(d)}${Math.floor((i + 1) / 40)}${isTouched(d)}` })).filter(x => x.e?.asleep != null);
  const what = [], add = (id, title, how, on, x = {}) => what.push({ id, title, how, l: nights.map(n => ({ n, on: on(n) })).filter(y => y.on != null), ...x });
  for (const r of g.rows) add(r.h.id, esc(r.h.name), `after ${q(r.h)}`, n => { const v = r.v[n.i]; return v == null || v === 0.5 ? null : v === 1; }, { h: r.h });
  if (S.naps.length) add('nap', 'A nap that day', 'after a nap', n => S.naps.some(x => x.d === addDays(n.d, -1)));
  const beds = nights.filter(n => n.e.aBed).map(n => nightMin(n.e.aBed)), bed = beds.length ? Math.round(middle(beds) / 15) * 15 : null;
  if (bed != null) add('bed', `Asleep by ${fromNight(bed)}`, `when you are asleep by ${fromNight(bed)}`, n => n.e.aBed ? nightMin(n.e.aBed) <= bed : null);
  add('weekend', 'Friday and Saturday nights', 'on Friday and Saturday nights', n => weekendDay(n.d), { k: 0 });
  const enough = x => Math.min(x.l.filter(y => y.on).length, x.l.filter(y => !y.on).length) >= 6, tried = what.filter(enough);
  const all = tried.map(x => {
    const run = key => compare(x.l.filter(y => y.n.e[key] != null).map(y => ({ on: y.on, y: y.n.e[key], k: x.k ?? y.n.k })), { many: tried.length, least: key === 'asleep' ? 5 : 2 });
    const beds = x.id === 'bed' ? null : compare(x.l.filter(y => y.n.e.aBed).map(y => ({ on: y.on, y: nightMin(y.n.e.aBed), k: x.k ?? y.n.k })), { many: tried.length, least: 5 });
    return { ...x, c: run('asleep'), s: run('score'), b: beds };
  });
  const found = strongest(all.filter(x => x.c?.clear).map(x => ({
    id: `good-${x.id}-${x.c.d > 0 ? 'up' : 'down'}`, h: x.h, up: x.c.d > 0, z: x.c.z, sure: x.c.sure, n: x.c.nOn + x.c.nOff, d: x.c.d, title: x.title,
    sub: `${x.c.sure}. ${plural(x.c.nOn, 'night')} with, ${x.c.nOff} without`,
    val: dur(x.c.d, true), more: x.c.d > 0 ? 'more sleep' : 'less sleep', tone: x.c.d > 0 ? 'ok-t' : 'late-t',
    say: `You sleep ${dur(x.c.d, true)} ${x.c.d > 0 ? 'more' : 'less'} ${x.how}.`, bars: withBars(x.c, y => dur(y), 6), tip: '' })));
  return { all, found, same: all.filter(x => !x.c?.clear).map(x => x.title), early: what.filter(x => !enough(x)).map(x => x.title) };
});

/* ---- the best third of the finished weeks against the rest. A habit is judged on weeks ranked without it, or it would
   only be explaining itself ---- */
const bestWeeks = () => once('best', () => {
  const ws = weekStart(today()), hs = builds().filter(h => h.freq.type !== 'monthly' && active(h, today()));
  const weeks = Array.from({ length: 26 }, (_, i) => addDays(ws, -7 * (i + 1))).map(a => { const b = addDays(a, 6); return { a, s: new Map(hs.map(h => [h, score(h, a, b)])), n: new Map(hs.map(h => [h, h.start <= a && offIn(a, b, h) === offIn(a, b) ? countIn(h, a, b) : null])), r: rangeStats(a, b) }; });
  const total = (w, but) => { const l = [...w.s].filter(([h, x]) => x && h !== but).map(x => x[1]), den = sum(l.map(x => x.den)); return den >= 3 && sum(l.map(x => x.done)) ? sum(l.map(x => x.num)) / den : null; };
  const rank = but => weeks.map(w => ({ w, p: total(w, but) })).filter(x => x.p != null).sort((x, y) => y.p - x.p);
  const n = rank().length; if (n < 9) return { weeks: n };
  const top = clamp(Math.round(n / 3), 4, 6);
  const what = hs.map(h => ({ h, title: esc(h.name), of: w => w.n.get(h), say: x => `${h.freq.total ? much(h, x) : Number(x.toFixed(1))} a week`, least: 0.5 })).concat([
    { title: 'Bedtime', of: w => w.r.nights >= 4 ? w.r.bed : null, say: x => fromNight(x), least: 10 }, { title: 'Hours asleep', of: w => w.r.nights >= 4 ? w.r.asleep : null, say: x => dur(x), least: 10 },
    { title: 'Cutting back', of: w => { const l = reduces().map(h => didIn(h, w.a, addDays(w.a, 6))), m = sum(l.map(x => x.n)); return m ? sum(l.map(x => x.did)) / m : null; }, say: x => `did it ${pct(x)} of days`, least: 0.1 }]);
  const found = what.map(x => ({ ...x, c: compare(rank(x.h).map(({ w }, i) => ({ on: i < top, y: x.of(w), k: 0 })).filter(y => y.y != null), { many: what.length, min: 4, least: x.least }) })).filter(x => x.c?.clear);
  return { weeks: n, top, found: strongest(found.map(x => ({ ...x, z: x.c.z }))) };
});

/* ---- habit strength: each due day moves it part of the way to 100 or to 0. A daily habit is half way after 13 days in
   a row; one due less often counts more for each time. Weekly and monthly targets move it once a week or month. ---- */
function strength(h, to = today()) {
  const t = today(), l = lastDay(h); if (l && l < to) to = l;
  const from = h.start > addDays(to, -730) ? h.start : addDays(to, -730), f = h.freq, often = { daily: 1, days: (f.days || []).length / 7, interval: 1 / f.every, weekly: 1 / 7, monthly: 1 / 30 }[f.type];
  const keep = 0.5 ** (1 / Math.max(3, 13 * Math.sqrt(often))); let x = 0;
  if (!isFlex(h)) {
    for (let d = from; d <= to; d = addDays(d, 1)) { const v = amount(h, d); if (!scheduled(h, d) || (!v && (skipped(h, d) || d === t))) continue; x = x * keep + v * (1 - keep); }
    return Math.round(x * 100);
  }
  for (let [a, b] = period(h, from); a <= to; [a, b] = period(h, addDays(b, 1))) {
    const s = score(h, a, b); if (!s) continue;
    const v = b < to ? s.pct : Math.min(1, countIn(h, a, to) / f.n + 1e-6);
    if (b >= to && v < 1) break;   // this week or month is still going
    x = x * keep + v * (1 - keep);
  }
  return Math.round(x * 100);
}
const strengths = () => once('strength', () => builds().filter(h => !h.maybe && active(h, today()) && dayDiff(h.start, today()) >= 7).map(h => { const now = strength(h); return { h, now, by: now - strength(h, addDays(today(), -7)) }; }).sort((a, b) => b.now - a.now));

/* ---- where each habit will finish this month at the rate so far ---- */
const forecasts = () => once('forecast', () => {
  const t = today(), a = monthStart(t), b = monthEnd(t);
  return builds().filter(h => !h.maybe && active(h, t)).map(h => {
    const from = h.start > a ? h.start : a, l = lastDay(h), to = l && l < b ? l : b;
    let done = 0, gone = 0, left = 0, target;
    if (isFlex(h)) {
      const off = offIn(from, to, h), days = dayDiff(from, to) + 1 - off; if (days < 1) return null;
      target = Math.max(1, Math.round(h.freq.type === 'weekly' ? h.freq.n * days / 7 : h.freq.n * days / dim(t)));
      done = countIn(h, from, t); gone = dayDiff(from, t) + 1 - offIn(from, t, h); left = days - gone;
      if (gone < 5) return null;
      const end = h.freq.total ? done + done / gone * left : Math.min(done + left, Math.round(done + done / gone * left));
      return { h, done, target, end, ok: end >= target, met: done >= target };
    }
    for (let d = from; d <= to; d = addDays(d, 1)) { if (!scheduled(h, d) || (skipped(h, d) && !amount(h, d))) continue; const v = amount(h, d); if (d < t || v) { gone++; done += v; } else left++; }
    if (gone < 3) return null;
    const end = Math.round(done + done / gone * left); target = gone + left;
    return { h, done, target, end, ok: end / target * 100 >= S.settings.goodDay, met: !left && done / target * 100 >= S.settings.goodDay };
  }).filter(Boolean).sort((x, y) => x.ok - y.ok || x.end / x.target - y.end / y.target);
});

/* ---- habits due today that are usually missed on a day like this one: at most two, each with the reason. Kept for the
   day, because it only looks at the days before ---- */
let slipFor = '', slipSet = {};
function slips() {
  const t = today(), y = addDays(t, -1), key = JSON.stringify([t, S.sleep[t], S.checks[y], S.mins[y], S.tally[y], S.habits.map(h => h.id + h.start + h.end + h.archived + JSON.stringify([h.freq, h.pauses])), S.settings.margin, Object.keys(S.checks).length, S.off[t]]);
  if (key === slipFor) return slipSet;
  slipFor = key; slipSet = {}; if (isOff(t)) return slipSet;
  const g = grid(), out = [], e = S.sleep[t], add = (h, p, why) => { if (p <= 0.5 && active(h, t) && standing(h, t).group === 'due') out.push({ h, p, why }); };
  for (const r of buildRows()) if (!isFlex(r.h) && !r.h.maybe) {
    const l = g.days.map((d, i) => ({ d, i })).filter(x => r.v[x.i] != null).map(x => ({ on: dow(x.d) === dow(t), y: r.v[x.i], k: 0 })), c = compare(l, { min: 5, share: true, least: 0.25 });
    if (c?.clear && c.d < 0) add(r.h, c.on, `Often missed on ${DOW_LONG[dow(t)]}s`);
  }
  for (const f of runs().found) if (!f.up && !isReduce(f.h) && isDone(f.h, y)) add(f.h, f.rate, 'Often missed the day after doing it');
  if (e) for (const f of [...afterLate().found, ...afterGood().found]) { const was = nightKinds()[f.kind].test(e); if (was != null && was !== f.up) add(f.h, was ? f.rate : f.low, f.kind === 'late' ? 'Often missed after a late night' : 'Often missed after a night like last night'); }
  out.sort((a, b) => a.p - b.p);
  for (const x of out) if (!slipSet[x.h.id] && Object.keys(slipSet).length < 2) slipSet[x.h.id] = x.why;
  return slipSet;
}

/* ---- a two-week test: the 14 days from the start against the 14 before ---- */
function testStats(x) {
  const t = today(), end = addDays(x.start, 13), day = Math.min(14, dayDiff(x.start, t) + 1);
  const nights = (a, b) => rangeStats(a, b).rows, before = nights(addDays(x.start, -13), x.start), during = nights(addDays(x.start, 1), addDays(end, 1));
  const days = (a, b) => { const l = []; for (let d = a; d <= b && d < t; d = addDays(d, 1)) { const y = dayShare(d); if (y != null) l.push({ y, k: `${weekendDay(d)}` }); } return l; };
  const put = (l, on) => l.filter(y => y.y != null).map(y => ({ ...y, on })), pair = (p, r, o) => ({ was: avg(p.map(y => y.y)), now: avg(r.map(y => y.y)), c: compare([...put(p, false), ...put(r, true)], { many: 7, min: 7, ...o }) });
  const of = (l, f) => l.map(r => ({ y: f(r.e), k: `${weekendDay(r.d)}` })).filter(y => y.y != null);
  const on = (f, o) => pair(of(before, f), of(during, f), o);
  return { day, over: t > end, asleep: on(e => e.asleep, { least: 5 }), score: on(e => e.score, { least: 2 }), bed: on(e => e.aBed ? nightMin(e.aBed) : null, { least: 5 }), habits: pair(days(addDays(x.start, -14), addDays(x.start, -1)), days(x.start, end), { share: true, least: 0.08 }) };
}

/* ---- every finding, and the day each was first seen on this device ---- */
const findings = () => once('all', () => [pairs(), runs(), afterGood(), afterLate(), afterShort(), goodNight()].flatMap(x => x.found).concat(groupFindings()).filter(f => !f.id.startsWith('score-')));   // the sleep score has a place of its own under What helps me sleep?
function dated() {
  const KEPT = 'habits-found'; let was = {}; try { was = JSON.parse(localStorage.getItem(KEPT)) || {}; } catch (e) { /* starts again */ }
  const all = findings(), t = today(), before = JSON.stringify(was);
  for (const f of all) was[f.id] ||= t;
  if (JSON.stringify(was) !== before) try { localStorage.setItem(KEPT, JSON.stringify(was)); } catch (e) { /* only the New label is lost */ }
  return all.map(f => ({ ...f, since: was[f.id], fresh: dayDiff(was[f.id], t) < 7 })).sort((a, b) => b.since.localeCompare(a.since) || Math.abs(b.z) - Math.abs(a.z));
}

/* ---- days in the last two weeks with nothing filled in at all ---- */
function blankDays() {
  const t = today(), out = [];
  for (let i = 14; i > 0; i--) {
    const d = addDays(t, -i);
    if (filledIn(d) || S.counts[d] || isOff(d)) continue;
    if (S.habits.some(h => active(h, d) && (isReduce(h) || isFlex(h) || scheduled(h, d)))) out.push(d);
  }
  return out;
}
