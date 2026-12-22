/* Insights by group: topics, the hashtags on a night, and stretches of time (weeks, holidays, seasons, big dates).
   The first half works things out in the same way as patterns.js and uses its helpers; the second half draws the cards. */
const MANY = 21;   // there are always a lot of these to compare, so each one has to pass the strictest limit
const enoughOf = (l, n = 6) => Math.min(l.filter(x => x.on).length, l.filter(x => !x.on).length) >= n;
const points = x => `${Math.abs(Math.round(x * 100))} points`;
/* weeks before the app was in use, or left blank, would read as weeks with nothing done */
const inUse = (a, b, share = 0.5) => { let n = 0, all = 0; for (let d = a; d <= b; d = addDays(d, 1)) { all++; n += !!(S.checks[d] || S.half[d] || S.none[d] || isOff(d)); } return n / all >= share; };

/* ================= topics ================= */
const TOPIC_COLOURS = [0, 5, 1, 7, 3, 6, 4, 2];
const topicColour = t => { const i = allTopics().indexOf(t); return i >= 0 && i < 8 ? `var(--h${TOPIC_COLOURS[i]})` : 'var(--text-3)'; };
/* each topic on each of the last SPAN days: `any` is 1 when something in it was done, `v` the share of what was due */
const topics = () => once('topics', () => {
  const g = grid(), names = allTopics().filter(t => buildRows().some(r => r.h.topic === t));
  return names.map(t => {
    const rows = buildRows().filter(r => r.h.topic === t), due = g.days.map((_, i) => rows.map(r => r.v[i]).filter(x => x != null));
    return { t, rows, hs: rows.map(r => r.h), any: due.map(l => l.length ? +l.some(x => x > 0) : null), v: due.map(avg) };
  });
});
const topicTotal = (hs, a, b) => { const l = hs.filter(h => h.freq.type !== 'monthly').map(h => score(h, a, b)).filter(Boolean), den = sum(l.map(x => x.den)); return den ? { p: sum(l.map(x => x.num)) / den, den } : null; };

/* ---- the last four weeks, and the four before ---- */
const topicStats = () => once('topicStats', () => {
  const t = today();
  return topics().map(x => {
    const now = topicTotal(x.hs, addDays(t, -28), addDays(t, -1)), was = inUse(addDays(t, -56), addDays(t, -29)) ? topicTotal(x.hs, addDays(t, -56), addDays(t, -29)) : null;
    return { ...x, p: now?.den >= 4 ? now.p : null, by: now?.den >= 4 && was?.den >= 4 ? now.p - was.p : null };
  }).filter(x => x.p != null).sort((a, b) => a.p - b.p);
});

/* ---- topics on the same day, and topics against the habits to cut back on ---- */
const topicPairs = () => once('topicPairs', () => {
  const g = grid(), l = topics(), sets = [];
  const make = (a, b) => g.days.map((_, i) => i).filter(i => a.any[i] != null && b.v[i] != null && g.seen(i, ...a.rows, ...b.rows)).map(i => ({ on: a.any[i] === 1, y: b.v[i], k: g.k[i] }));
  const few = x => Math.min(x.filter(y => y.on).length, x.filter(y => !y.on).length);
  l.forEach((a, i) => l.slice(i + 1).forEach(b => { const ab = make(a, b), ba = make(b, a); sets.push(few(ab) >= few(ba) ? [a, b, ab] : [b, a, ba]); }));
  const tried = sets.filter(x => few(x[2]) >= 6);
  return { compared: tried.length, found: strongest(tried.map(([a, b, x]) => ({ a, b, c: compare(x, { many: MANY, share: true }) })).filter(x => x.c?.clear).map(({ a, b, c }) => ({
    id: `topics-${[a.t, b.t].sort().join('-')}-${c.d > 0 ? 'up' : 'down'}`, topic: b.t, also: a.t, up: c.d > 0, z: c.z, sure: c.sure, n: c.nOn + c.nOff, same: a.hs.length + b.hs.length === 2,
    title: `${esc(b.t)} and ${esc(a.t)}`, sub: `${esc(b.t)}: ${pct(c.on)} on days with ${esc(a.t)}, ${pct(c.off)} without`,
    say: `You do ${c.d > 0 ? 'more' : 'less'} from ${esc(b.t)} on days with ${esc(a.t)}.`, bars: share2(c, `Days with ${esc(a.t)}`, 'Days without'),
    tip: c.d > 0 ? 'Planning them for the same day may help both.' : 'Try giving them different days.' }))) };
});
const topicCuts = () => once('topicCuts', () => {
  const g = grid(), sets = [];
  for (const x of topics()) for (const r of g.rows) if (isReduce(r.h)) sets.push({ x, r, l: g.days.map((_, i) => i).filter(i => x.any[i] != null && r.v[i] != null && g.seen(i, r, ...x.rows)).map(i => ({ on: x.any[i] === 1, y: r.v[i], k: g.k[i] })) });
  const tried = sets.filter(s => enoughOf(s.l));
  return { compared: tried.length, found: strongest(tried.map(s => ({ ...s, c: compare(s.l, { many: MANY, share: true }) })).filter(s => s.c?.clear).map(({ x, r, c }) => ({
    id: `topiccut-${x.t}-${r.h.id}-${c.d > 0 ? 'up' : 'down'}`, h: r.h, topic: x.t, z: c.z, sure: c.sure, n: c.nOn + c.nOff, same: x.hs.length === 1,
    title: `${esc(r.h.name)} and ${esc(x.t)}`, sub: `${pct(c.on)} of days with ${esc(x.t)}, ${pct(c.off)} without`,
    say: `${q(r.h)} happens ${c.d > 0 ? 'more' : 'less'} often on days with ${esc(x.t)}.`, bars: share2(c, `Days with ${esc(x.t)}`, 'Days without'), tip: '' }))) };
});

/* ---- what a short night costs each topic, and which topics come before a longer night ---- */
const topicShort = () => once('topicShort', () => {
  const g = grid(), short = nightKinds().short.test;
  const tried = topics().map(x => ({ x, l: g.days.map((d, i) => ({ on: S.sleep[d] ? short(S.sleep[d]) : null, y: x.v[i], k: g.k[i], i })).filter(y => y.on != null && y.y != null && g.seen(y.i, ...x.rows)) })).filter(s => enoughOf(s.l));
  const all = tried.map(s => ({ ...s, c: compare(s.l, { many: 7, share: true }) }));
  return { compared: tried.length, same: all.filter(s => !s.c?.clear).map(s => s.x.t), found: all.filter(s => s.c?.clear).sort((a, b) => a.c.d - b.c.d).map(({ x, c }) => ({
    id: `topicshort-${x.t}-${c.d > 0 ? 'up' : 'down'}`, topic: x.t, z: c.z, sure: c.sure, n: c.nOn + c.nOff, same: x.hs.length === 1, title: esc(x.t), sub: `${pct(c.on)} after a short night, ${pct(c.off)} after enough sleep`,
    say: `You do ${c.d > 0 ? 'more' : 'less'} from ${esc(x.t)} after a short night.`, bars: share2(c, 'After a short night', 'After enough sleep'), tip: '' })) };
});
const nightList = () => once('nights', () => grid().days.concat(today()).map((d, i) => ({ d, i, e: S.sleep[d], k: `${weekendDay(d)}${Math.floor(i / 40)}` })).filter(n => n.e));
const topicSleep = () => once('topicSleep', () => {
  const g = grid(), tried = topics().map(x => ({ x, l: nightList().filter(n => n.i && n.e.asleep != null && x.any[n.i - 1] != null && g.seen(n.i - 1, ...x.rows)).map(n => ({ on: x.any[n.i - 1] === 1, y: n.e.asleep, k: n.k })) })).filter(s => enoughOf(s.l));
  const all = tried.map(s => ({ ...s, c: compare(s.l, { many: 7, least: 5 }) }));
  return { compared: tried.length, same: all.filter(s => !s.c?.clear).map(s => s.x.t), found: strongest(all.filter(s => s.c?.clear).map(({ x, c }) => ({
    id: `topicsleep-${x.t}-${c.d > 0 ? 'up' : 'down'}`, topic: x.t, z: c.z, sure: c.sure, n: c.nOn + c.nOff, same: x.hs.length === 1, title: esc(x.t), sub: `${c.sure}. ${plural(c.nOn, 'night')} after it, ${c.nOff} without`,
    val: dur(c.d, true), more: c.d > 0 ? 'more sleep' : 'less sleep', tone: c.d > 0 ? 'ok-t' : 'late-t',
    say: `You sleep ${dur(c.d, true)} ${c.d > 0 ? 'more' : 'less'} after a day with ${esc(x.t)}.`, bars: withBars(c, y => dur(y), 6, 'After a day with it', 'After a day without'), tip: '' }))) };
});

/* ---- topics left alone for much longer than usual. Days with nothing logged at all do not count as leaving it ---- */
const topicGaps = () => once('topicGaps', () => {
  const g = grid(), t = today();
  return topics().map(x => {
    const on = g.days.filter((_, i) => x.any[i] === 1); if (x.hs.some(h => amount(h, t) > 0)) on.push(t);
    const gaps = on.slice(1).map((d, i) => dayDiff(on[i], d)).sort((a, b) => a - b), last = on.at(-1);
    if (gaps.length < 5) return { t: x.t, last };
    const from = g.days.indexOf(last), left = last === t ? 0 : g.days.filter((d, i) => i > from && x.any[i] != null && !isOff(d) && g.seen(i, ...x.rows)).length + 1, usual = middle(gaps);
    return { t: x.t, last, usual, now: left, quiet: left >= Math.max(4, 2 * usual + 1) && left > gaps[Math.floor(gaps.length * 0.9)] };
  });
});

/* ---- whole weeks: what the best have in them, and what goes first in the hardest. Each topic is judged on weeks ranked
   without it ---- */
const topicWeeks = () => once('topicWeeks', () => {
  const ws = weekStart(today()), l = topics().filter(x => x.hs.some(h => h.freq.type !== 'monthly')), all = builds().filter(h => h.freq.type !== 'monthly' && active(h, today()));
  if (l.length < 2) return { topics: l.length, weeks: 0 };
  const weeks = Array.from({ length: 26 }, (_, i) => addDays(ws, -7 * (i + 1))).map(a => ({ a, b: addDays(a, 6) }));
  const rank = x => weeks.map(w => ({ w, r: topicTotal(all.filter(h => !x.hs.includes(h)), w.a, w.b), of: topicTotal(x.hs, w.a, w.b), n: sum(x.hs.map(h => countIn(h, w.a, w.b))) })).filter(y => y.r?.den >= 3 && y.r.p > 0 && y.of).sort((p, r) => r.r.p - p.r.p);
  const rows = l.map(x => ({ x, w: rank(x) })), n = Math.min(...rows.map(r => r.w.length));
  if (n < 9) return { topics: l.length, weeks: n };
  const top = clamp(Math.round(n / 3), 4, 6), many = Math.max(7, l.length);
  return { topics: l.length, weeks: n, top,
    mix: rows.map(({ x, w }) => { const c = compare(w.map((y, i) => ({ on: i < top, y: y.n, k: 0 })), { many, min: 4, least: 0.5 }); return { t: x.t, c, last: sum(x.hs.map(h => countIn(h, addDays(ws, -7), addDays(ws, -1)))) }; }).filter(y => y.c).sort((p, r) => r.c.on - p.c.on),
    slip: rows.map(({ x, w }) => ({ t: x.t, c: compare(w.map((y, i) => ({ on: i >= w.length - top, y: y.of.p, k: 0 })), { many, min: 4, share: true }) })).filter(y => y.c).sort((p, r) => p.c.d - r.c.d) };
});

/* ---- the share done on each weekday, and whether the weekend differs ---- */
const topicDays = () => once('topicDays', () => {
  const g = grid();
  return topics().map(x => {
    const at = g.days.map((d, i) => ({ d, i })).filter(y => y.i >= SPAN - 84 && x.v[y.i] != null), days = Array.from({ length: 7 }, (_, k) => at.filter(y => dow(y.d) === k).map(y => x.v[y.i]));
    return { t: x.t, days: days.map(l => l.length >= 3 ? avg(l) : null), c: compare(at.map(y => ({ on: weekendDay(y.d), y: x.v[y.i], k: 0 })), { many: 7, share: true }) };
  }).filter(x => x.days.filter(y => y != null).length >= 3);
});

/* ================= hashtags on a night ================= */
/* nights in the same period are not separate evidence, so each period counts once, as its average */
const isPeriod = tag => /^(on |my )?period$/i.test(tag.trim());
const hasTag = (e, tag) => (e.tags || []).includes(tag);
function spells(tag, nights) {
  const out = []; for (const n of nights) if (hasTag(n.e, tag)) { const l = out.at(-1); if (l && dayDiff(l.at(-1).d, n.d) <= 2) l.push(n); else out.push([n]); }
  return out;
}
function tagList(tag, nights, f) {
  const l = nights.map(n => ({ n, y: f(n), k: n.k })).filter(x => x.y != null);
  if (!isPeriod(tag)) return l.map(x => ({ on: hasTag(x.n.e, tag), y: x.y, k: x.k }));
  const at = new Map(l.map(x => [x.n, x.y]));
  return [...l.filter(x => !hasTag(x.n.e, tag)).map(x => ({ on: false, y: x.y, k: 0 })), ...spells(tag, nights).map(s => avg(s.map(n => at.get(n)))).filter(y => y != null).map(y => ({ on: true, y, k: 0 }))];
}
const tagMin = tag => isPeriod(tag) ? 3 : 6;
const nightTags = () => [...new Set(nightList().flatMap(n => n.e.tags || []))];

/* ---- hours, score and bedtime with each hashtag ---- */
const tagStats = () => once('tagStats', () => {
  const nights = nightList(), all = nightTags().map(tag => {
    const run = (f, least) => compare(tagList(tag, nights, f), { many: 20, min: tagMin(tag), least });
    return { tag, n: nights.filter(n => hasTag(n.e, tag)).length, asleep: run(n => n.e.asleep, 5), score: run(n => n.e.score, 2), bed: run(n => n.e.aBed ? nightMin(n.e.aBed) : null, 5) };
  });
  const ready = all.filter(x => x.asleep || x.score), clear = ready.filter(x => x.asleep?.clear || x.score?.clear || x.bed?.clear), top = x => Math.max(...['asleep', 'score', 'bed'].map(k => x[k]?.clear ? Math.abs(x[k].z) : 0));
  const words = { asleep: c => `${dur(c.d, true)} ${c.d > 0 ? 'more' : 'less'} sleep`, score: c => `score ${Math.abs(Math.round(c.d))} ${c.d > 0 ? 'higher' : 'lower'}`, bed: c => `asleep ${dur(c.d, true)} ${c.d > 0 ? 'later' : 'earlier'}` };
  return { all, compared: ready.length, clear: clear.sort((a, b) => top(b) - top(a)), words, same: ready.filter(x => !clear.includes(x)).map(x => x.tag), early: all.filter(x => !ready.includes(x)).map(x => x.tag),
    found: clear.map(x => { const k = ['asleep', 'score', 'bed'].filter(y => x[y]?.clear).sort((p, r) => Math.abs(x[r].z) - Math.abs(x[p].z))[0], c = x[k], say = { asleep: `You sleep ${dur(c.d, true)} ${c.d > 0 ? 'more' : 'less'}`, score: `Your score is ${Math.abs(Math.round(c.d))} ${c.d > 0 ? 'higher' : 'lower'}`, bed: `You fall asleep ${dur(c.d, true)} ${c.d > 0 ? 'later' : 'earlier'}` }[k];
      return { id: `tag-${x.tag}-${k}-${c.d > 0 ? 'up' : 'down'}`, tag: x.tag, z: c.z, sure: c.sure, n: c.nOn + c.nOff, title: esc(x.tag), say: `${say} on nights with “${esc(x.tag)}”.`,
        bars: k === 'asleep' ? withBars(c, y => dur(y), 6) : k === 'score' ? withBars(c, Math.round, 1) : withBars(c, fromNight, 9), tip: '' }; }) };
});

/* ---- what goes with a higher or lower score. The hashtags have a card of their own ---- */
const liftScore = () => once('lift', () => strongest(goodNight().all.filter(x => x.s?.clear).map(x => ({
  id: `score-${x.id}-${x.s.d > 0 ? 'up' : 'down'}`, h: x.h, z: x.s.z, sure: x.s.sure, n: x.s.nOn + x.s.nOff, title: x.title, sub: `${x.s.sure}. ${plural(x.s.nOn, 'night')} with, ${x.s.nOff} without${x.b?.clear ? `. Asleep ${dur(x.b.d, true)} ${x.b.d > 0 ? 'later' : 'earlier'}` : ''}`,
  val: `${x.s.d > 0 ? '+' : '−'}${Math.abs(Math.round(x.s.d))}`, more: 'score', tone: x.s.d > 0 ? 'ok-t' : 'late-t', say: `Your score is ${Math.abs(Math.round(x.s.d))} ${x.s.d > 0 ? 'higher' : 'lower'} ${x.how}.`,
  bars: withBars(x.s, Math.round, 1), tip: '' }))));

/* ---- the day after a hashtag, and the day before one ---- */
const tagNext = () => once('tagNext', () => {
  const g = grid(), nights = nightList().filter(n => n.i < SPAN), sets = [];
  const what = [...topics().map(x => ({ id: x.t, name: esc(x.t), topic: x.t, v: x.v, rows: x.rows })), ...g.rows.filter(r => isReduce(r.h)).map(r => ({ id: r.h.id, name: esc(r.h.name), h: r.h, v: r.v, rows: [r] }))];
  if (topics().length !== 1) what.unshift({ id: 'all', name: 'All habits', v: g.days.map(dayShare), rows: [] });
  for (const tag of nightTags()) for (const w of what) { const l = tagList(tag, nights, n => g.seen(n.i, ...w.rows) ? w.v[n.i] : null); if (enoughOf(l, tagMin(tag))) sets.push({ tag, w, l }); }
  return { compared: sets.length, found: strongest(sets.map(s => ({ ...s, c: compare(s.l, { many: MANY, min: tagMin(s.tag), share: true }) })).filter(s => s.c?.clear).map(({ tag, w, c }) => ({
    id: `next-${tag}-${w.id}-${c.d > 0 ? 'up' : 'down'}`, tag, h: w.h, topic: w.topic, z: c.z, sure: c.sure, n: c.nOn + c.nOff, title: `${esc(tag)}, then ${w.name}`, sub: `${pct(c.on)} the day after, ${pct(c.off)} after other nights`,
    say: `${w.h ? `${q(w.h)} happens ${c.d > 0 ? 'more' : 'less'} often` : `You do ${c.d > 0 ? 'more' : 'less'}${w.topic ? ` from ${w.name}` : ' of your habits'}`} the day after a night with “${esc(tag)}”.`, bars: share2(c, `After “${esc(tag)}”`, 'After other nights'), tip: '' }))) };
});
const tagBefore = () => once('tagBefore', () => {
  const g = grid(), nights = nightList().filter(n => n.i), sets = [];
  const what = [...topics().map(x => ({ id: x.t, name: esc(x.t), topic: x.t, v: x.any, rows: x.rows })), ...g.rows.filter(r => isReduce(r.h) || !r.h.topic).map(r => ({ id: r.h.id, name: esc(r.h.name), h: r.h, v: r.v.map(x => x === 0.5 ? null : x), rows: [r] }))];
  for (const tag of nightTags()) if (!isPeriod(tag) && nights.filter(n => hasTag(n.e, tag)).length >= 8) for (const w of what) {
    if (w.name.toLowerCase() === esc(tag).toLowerCase()) continue;
    const l = nights.filter(n => w.v[n.i - 1] != null && g.seen(n.i - 1, ...w.rows)).map(n => ({ on: w.v[n.i - 1] === 1, y: +hasTag(n.e, tag), k: n.k })); if (enoughOf(l)) sets.push({ tag, w, l });
  }
  return { compared: sets.length, found: strongest(sets.map(s => ({ ...s, c: compare(s.l, { many: MANY, share: true }) })).filter(s => s.c?.clear).map(({ tag, w, c }) => ({
    id: `before-${tag}-${w.id}-${c.d > 0 ? 'up' : 'down'}`, tag, h: w.h, topic: w.topic, z: c.z, sure: c.sure, n: c.nOn + c.nOff, title: `${w.name}, then ${esc(tag)}`, sub: `${pct(c.on)} of nights after it, ${pct(c.off)} of nights without`,
    say: `“${esc(tag)}” comes up ${c.d > 0 ? 'more' : 'less'} often after a day with ${w.h ? q(w.h) : w.name}.`, bars: share2(c, `After a day with ${w.name}`, 'After a day without'), tip: '' }))) };
});

/* ---- the ten lowest scores ---- */
const worstNights = () => once('worst', () => {
  const l = nightList().filter(n => n.e.score != null).sort((a, b) => a.e.score - b.e.score); if (l.length < 40) return { nights: l.length };
  const low = new Set(l.slice(0, 10)), what = [...nightTags().map(tag => ({ name: esc(tag), f: n => hasTag(n.e, tag) })), { name: 'A late bedtime', f: n => (calc(n.e).bedOff ?? 0) > S.settings.margin }];
  const rows = what.map(w => ({ ...w, n: [...low].filter(w.f).length, c: compare(l.map(n => ({ on: low.has(n), y: +w.f(n), k: 0 })), { many: what.length, share: true, least: 0.2 }) })).filter(w => w.c?.clear && w.c.d > 0).sort((a, b) => b.n - a.n);
  return { nights: l.length, rows, any: [...low].filter(n => rows.some(w => w.f(n))).length };
});

/* ---- how many nights a hashtag's effect carries on for: over once at least half of the gap has closed ---- */
const tagLasts = () => once('lasts', () => {
  const nights = nightList(), by = Object.fromEntries(nights.map(n => [n.d, n])), out = [];
  for (const x of tagStats().clear) {
    const k = ['asleep', 'score'].filter(y => x[y]?.clear).sort((p, r) => Math.abs(x[r].z) - Math.abs(x[p].z))[0]; if (!k) continue;
    const s = spells(x.tag, nights); if (s.length < 5) continue;
    const near = new Set(s.flatMap(l => [1, 2, 3, 4, 5].map(i => addDays(l.at(-1).d, i)))), usual = avg(nights.filter(n => !hasTag(n.e, x.tag) && !near.has(n.d)).map(n => n.e[k])) ?? avg(nights.filter(n => !hasTag(n.e, x.tag)).map(n => n.e[k])), gap = avg(nights.filter(n => hasTag(n.e, x.tag)).map(n => n.e[k])) - usual;
    const after = i => { const l = s.map(y => by[addDays(y.at(-1).d, i)]).filter(n => n && !hasTag(n.e, x.tag) && n.e[k] != null); return l.length >= 4 ? avg(l.map(n => n.e[k])) - usual : null; };
    let i = 1; for (; i <= 5; i++) { const d = after(i); if (d == null) { i = 0; break; } if (d / gap <= 0.5) break; }
    if (i && usual != null) out.push({ tag: x.tag, n: s.length, i });
  }
  return out.sort((a, b) => b.i - a.i);
});

/* ---- the last 30 nights against the 30 before ---- */
const tagMonth = () => once('tagMonth', () => {
  const t = today(), side = (a, b) => nightList().filter(n => n.d > addDays(t, a) && n.d <= addDays(t, b)), now = side(-30, 0), was = side(-60, -30); if (now.length < 15 || was.length < 15) return null;
  return { now: now.length, was: was.length, rows: nightTags().map(tag => ({ tag, a: now.filter(n => hasTag(n.e, tag)).length, b: was.filter(n => hasTag(n.e, tag)).length })).filter(x => x.a || x.b).sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b) || y.a - x.a) };
});

/* ---- sleep around a period, from the hashtag alone. Nothing is predicted ---- */
const cycle = () => once('cycle', () => {
  const t = today(), tag = nightTags().find(isPeriod); if (!tag) return null;
  const nights = Object.keys(S.sleep).filter(d => d > addDays(t, -400) && d <= t).sort().map(d => ({ d, e: S.sleep[d] }));
  const s = []; for (const l of spells(tag, nights)) if (!s.length || dayDiff(s.at(-1).at(-1).d, l[0].d) > 10) s.push(l); else s.at(-1).push(...l);
  if (s.length < 3) return { n: s.length };
  const part = n => { for (const l of s) { const a = dayDiff(l[0].d, n.d); if (a >= 0 && n.d <= l.at(-1).d) return a < 3 ? 'first' : 'later'; if (a < 0 && a >= -5) return 'before'; } return 'rest'; };
  const group = Object.groupBy ? Object.groupBy(nights, part) : nights.reduce((o, n) => ((o[part(n)] ||= []).push(n), o), {}), rest = group.rest || [];
  const near = (l, k) => s.map(p => avg(l.filter(n => Math.abs(dayDiff(p[0].d, n.d)) <= 12).map(n => n.e[k]))).filter(y => y != null);
  const row = (name, key) => { const l = group[key] || [], run = (k, least) => compare([...near(l, k).map(y => ({ on: true, y, k: 0 })), ...rest.filter(n => n.e[k] != null).map(n => ({ on: false, y: n.e[k], k: 0 }))], { many: 2, min: 3, least }); return l.length ? { name, asleep: avg(l.map(n => n.e.asleep)), score: avg(l.map(n => n.e.score)), a: run('asleep', 5), s: run('score', 2) } : null; };
  return { n: s.length, rows: [row('The five nights before', 'before'), row('First three nights', 'first'), row('The nights after that', 'later')].filter(Boolean), rest: { asleep: avg(rest.map(n => n.e.asleep)), score: avg(rest.map(n => n.e.score)) } };
});

/* ================= time ================= */
/* ---- the week something changed for good: the split that fits best, if a step fits better than a slope ---- */
function turning(l, least) {
  const n = l.length; if (n < 10) return null;
  const y = l.map(x => x.y), miss = v => { const m = avg(v); return sum(v.map(z => (z - m) ** 2)); }; let best = null;
  for (let i = 4; i <= n - 4; i++) { const p = y.slice(0, i), r = y.slice(i), left = miss(p) + miss(r), d = avg(r) - avg(p), z = d / Math.sqrt(Math.max(left, 1e-6) / (n - 2) * (1 / p.length + 1 / r.length)); if (!best || left < best.left) best = { i, left, d, z, was: avg(p), now: avg(r) }; }
  const mx = (n - 1) / 2, my = avg(y), xx = sum(y.map((_, i) => (i - mx) ** 2)), xy = sum(y.map((v, i) => (i - mx) * (v - my)));
  return Math.abs(best.z) >= 4.8 && Math.abs(best.d) >= least && best.left < miss(y) - xy * xy / xx ? { ...best, at: l[best.i].a } : null;
}
const turns = () => once('turns', () => {
  const ws = weekStart(today()), weeks = Array.from({ length: 26 }, (_, i) => addDays(ws, -7 * (26 - i))), out = [];
  const add = (x, l, least, say) => { const c = turning(l, least); if (c) out.push({ ...x, id: `turn-${x.key}-${c.at.slice(0, 7)}-${c.d > 0 ? 'up' : 'down'}`, at: c.at, z: c.z, sure: Math.abs(c.z) >= 6 ? 'Strong' : 'Likely', n: l.length * 7, was: say(c.was), now: say(c.now), up: c.d > 0, sub: `from ${say(c.was)} to ${say(c.now)}, week of ${esc(fmtDay(c.at).slice(4))}`, say: `${x.name} went from ${say(c.was)} to ${say(c.now)} around ${esc(fmtDay(c.at).slice(4))}.`, bars: x.bar(c), tip: 'Did anything else change that week?' }); };
  for (const h of builds()) if (h.freq.type !== 'monthly' && active(h, today())) add({ key: h.id, h, title: esc(h.name), name: q(h), bar: c => [['Since then', pct(c.now), c.now * 100], ['Before', pct(c.was), c.was * 100]] }, weeks.filter(a => h.start <= a && inUse(a, addDays(a, 6))).map(a => ({ a, y: score(h, a, addDays(a, 6))?.pct })).filter(x => x.y != null), 0.25, pct);
  const r = weeks.map(a => ({ a, r: rangeStats(a, addDays(a, 6)) })).filter(x => x.r.nights >= 4), wide = (f, k) => c => [['Since then', f(c.now), c.now / k], ['Before', f(c.was), c.was / k]];
  const put = (key, title, f, k, least) => add({ key, title, name: title, bar: wide(f, k) }, r.map(x => ({ a: x.a, y: x.r[key] })).filter(x => x.y != null), least, f);
  put('asleep', 'Hours asleep', x => dur(x), 6, 20); put('score', 'Sleep score', x => `${Math.round(x)}`, 1, 6); put('bed', 'Bedtime', x => fromNight(x), 9, 25);
  return out.sort((a, b) => b.at.localeCompare(a.at));
});

/* ---- a good Monday against a poor one, and the rest of that week ---- */
const mondays = () => once('mondays', () => {
  const ws = weekStart(today()), l = Array.from({ length: 26 }, (_, i) => { const a = addDays(ws, -7 * (i + 1)), rest = [1, 2, 3, 4, 5, 6].map(n => dayShare(addDays(a, n))).filter(x => x != null); return { m: dayShare(a), y: avg(rest), n: rest.filter(x => x > 0).length, k: Math.floor(i / 9) }; }).filter(x => x.m != null && x.n >= 3);
  if (l.length < 10) return { weeks: l.length };
  const cut = middle(l.map(x => x.m)), at = l.some(x => x.m < cut) ? cut : Math.min(1, cut + 0.01);
  return { weeks: l.length, cut: at, c: compare(l.map(x => ({ on: x.m >= at, y: x.y, k: x.k })), { min: 3, share: true, least: 0.08 }) };
});

/* ---- full, steady and slow days over 12 weeks: how many, the night before, and the weekday they favour ---- */
const dayKinds = () => once('dayKinds', () => {
  const t = today(), g = grid(), days = g.days.slice(-84).map((d, i) => ({ d, y: dayShare(d), ok: g.seen(SPAN - 84 + i) })).filter(x => x.y != null && x.ok), good = S.settings.goodDay / 100, slow = Math.min(0.5, good);
  if (days.length < 28) return { days: days.length };
  const kind = x => x.y >= good ? 0 : x.y >= slow ? 1 : 2, on = d => days.filter(x => dow(x.d) === d);
  const rows = ['Full days', 'Steady days', 'Slow days'].map((name, k) => { const l = days.filter(x => kind(x) === k), p = l.length / days.length, best = [0, 1, 2, 3, 4, 5, 6].map(d => ({ d, p: on(d).length >= 6 ? on(d).filter(x => kind(x) === k).length / on(d).length : 0 })).sort((a, b) => b.p - a.p)[0]; return { name, n: l.length, p, asleep: l.filter(x => S.sleep[x.d]).length >= 5 ? avg(l.map(x => S.sleep[x.d]?.asleep)) : null, day: best.p >= p + 0.2 ? best.d : null }; });
  return { days: days.length, good, slow, rows, c: compare(days.filter(x => S.sleep[x.d]?.asleep != null).map(x => ({ on: kind(x) === 0, y: S.sleep[x.d].asleep, k: `${weekendDay(x.d)}` })), { least: 5 }) };
});

/* ---- one set of days against another: habits, hours, score and bedtime ---- */
function sides(days, test, min = 7) {
  const put = (f, o) => compare(days.map(d => ({ on: test(d), y: f(d), k: 0 })).filter(x => x.y != null), { many: 4, min, ...o }), e = d => S.sleep[d];
  return { habits: put(d => d < today() && (S.checks[d] || S.half[d] || S.none[d]) ? dayShare(d) : null, { share: true, least: 0.08 }), asleep: put(d => e(d)?.asleep, { least: 5 }), score: put(d => e(d)?.score, { least: 2 }), bed: put(d => e(d)?.aBed ? nightMin(e(d).aBed) : null, { least: 5 }) };
}
const firstDay = () => [...Object.keys(S.sleep), ...Object.keys(S.checks)].reduce((a, b) => a < b ? a : b, today());
const pastDays = n => { const t = today(), from = firstDay(), a = from > addDays(t, -n) ? from : addDays(t, -n), l = []; for (let d = a; d <= t; d = addDays(d, 1)) l.push(d); return l; };
const dates = kind => S.dates.filter(x => x.kind === kind).sort((a, b) => a.start.localeCompare(b.start));
const inHoliday = d => S.dates.some(x => x.kind === 'holiday' && d >= x.start && d <= x.end);
const termStats = () => once('term', () => {
  if (!dates('holiday').length) return null;
  const days = pastDays(400), r = sides(days, inHoliday), t = today();
  const hs = builds().filter(h => !isFlex(h)).map(h => { const l = days.filter(d => d < t && active(h, d) && scheduled(h, d) && !isOff(d)), a = l.filter(inHoliday), b = l.filter(d => !inHoliday(d)); return a.length >= 5 && b.length >= 5 ? { h, a: avg(a.map(d => amount(h, d))), b: avg(b.map(d => amount(h, d))), c: compare(l.map(d => ({ on: inHoliday(d), y: amount(h, d), k: 0 })), { many: 20, min: 5, share: true }) } : null; }).filter(x => x?.c?.clear);
  return { r, hs: hs.sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b)).slice(0, 3), any: Object.values(r).some(Boolean) };
});
const nearBig = d => S.dates.some(x => x.kind === 'big' && d <= x.start && d > addDays(x.start, -14));
const bigStats = () => once('big', () => { const past = dates('big').filter(x => x.start <= today()); return past.length ? { n: past.length, r: sides(pastDays(400), nearBig) } : null; });

/* ---- spring, summer, autumn and winter, once there are three of them ---- */
const seasons = () => once('seasons', () => {
  const l = pastDays(400), of = d => Math.floor(Number(d.slice(5, 7)) % 12 / 3);
  const rows = ['Winter', 'Spring', 'Summer', 'Autumn'].map((name, k) => { const days = l.filter(d => of(d) === k), e = days.map(d => S.sleep[d]).filter(Boolean), sh = days.filter(d => d < today()).map(dayShare).filter(x => x != null); return { name, nights: e.length, asleep: avg(e.map(x => x.asleep)), bed: avg(e.filter(x => x.aBed).map(x => nightMin(x.aBed))), habits: sh.length >= 20 ? avg(sh) : null }; }).filter(x => x.nights >= 20);
  return rows.length >= 3 ? rows : null;
});

/* ---- records, with when they were set ---- */
function longestRun(h) {
  const t = today(), end = upTo(h); let n = 0, best = 0, at = null;
  if (!isFlex(h)) { for (let d = h.start; d <= end; d = addDays(d, 1)) { if (!scheduled(h, d)) continue; if (isDone(h, d)) { if (++n >= best) { best = n; at = d; } } else if (d !== t && !isHalf(h, d) && !isOff(d)) n = 0; } return { n: best, at }; }
  for (let [a, b] = period(h, h.start); a <= end; [a, b] = period(h, addDays(b, 1))) { if (countIn(h, a, b) >= h.freq.n) { if (++n >= best) { best = n; at = b < t ? b : t; } } else if (b < t && !offIn(a, b)) n = 0; }
  return { n: best, at };
}
const bests = () => once('bests', () => {
  const t = today(), ws = weekStart(t), out = [], long = h => ({ daily: 1, weekly: 7, monthly: 30, interval: h.freq.every, days: 7 / (h.freq.days?.length || 7) })[h.freq.type];
  const run = builds().map(h => ({ h, ...longestRun(h) })).filter(x => x.n >= 3).sort((a, b) => b.n * long(b.h) - a.n * long(a.h))[0];
  if (run) out.push(['Longest streak', `${esc(run.h.name)}, ${run.at >= addDays(t, -1) ? 'still going' : `to ${esc(fmtDay(run.at))}`}`, streakLen(run.h, run.n)]);
  const all = builds().filter(h => h.freq.type !== 'monthly'), wk = Array.from({ length: 52 }, (_, i) => addDays(ws, -7 * (i + 1))).map(a => ({ a, r: topicTotal(all, a, addDays(a, 6)) })).filter(x => x.r?.den >= 5 && x.r.p > 0).sort((x, y) => y.r.p - x.r.p || y.a.localeCompare(x.a))[0];
  if (wk) out.push(['Best week', `week of ${esc(fmtDay(wk.a).slice(4))}`, pct(wk.r.p)]);
  const ns = Object.keys(S.sleep).sort().map(d => ({ d, e: S.sleep[d] })), top = ns.filter(n => n.e.score != null).sort((a, b) => b.e.score - a.e.score || b.d.localeCompare(a.d))[0];
  if (top && ns.length >= 5) out.push(['Best night', esc(fmtNight(top.d)), `${top.e.score}`]);
  let calm = null; const beds = ns.filter(n => n.e.aBed && n.d > addDays(t, -400)).map(n => ({ d: n.d, y: nightMin(n.e.aBed) }));
  for (let i = 0; i < beds.length; i++) { const l = []; for (let j = i; j < beds.length && dayDiff(beds[i].d, beds[j].d) < 14; j++) l.push(beds[j].y); if (l.length < 10) continue; const m = avg(l), sd = Math.sqrt(avg(l.map(y => (y - m) ** 2))); if (!calm || sd <= calm.sd) calm = { sd, d: beds[i].d }; }
  if (calm) out.push(['Steadiest fortnight', `from ${esc(fmtDay(calm.d))}`, `within ${dur(calm.sd, true)}`]);
  return out;
});

/* the ones that can lead the Latest view. A topic with one habit says what that habit already says, and anything about a
   period stays in its own card */
const groupFindings = () => [topicPairs(), topicCuts(), topicShort(), topicSleep(), tagStats(), tagNext(), tagBefore()].flatMap(x => x.found).concat(liftScore().filter(f => Math.abs(f.z) >= 3.3), turns()).filter(f => !f.same && !(f.tag && isPeriod(f.tag)));

/* ================= cards ================= */
const tdot = t => gdot(topicColour(t));
const names = l => some(l.map(esc));
/* figures for one set of days against another: a row for each clear difference, and one line for the rest */
function sideRows(r, on, off) {
  const all = [['habits', 'Habits done', pct, points, 'higher', 'lower', 1], ['asleep', 'Hours asleep', x => dur(x), d => dur(d, true), 'more', 'less', 1], ['score', 'Sleep score', Math.round, d => Math.round(Math.abs(d)), 'higher', 'lower', 1], ['bed', 'Bedtime', fromNight, d => dur(d, true), 'later', 'earlier', 0]].filter(([k]) => r[k]);
  const same = all.filter(([k]) => !r[k].clear).map(x => x[1].toLowerCase());
  return all.filter(([k]) => r[k].clear).map(([k, n, f, gap, up, down, good]) => { const c = r[k], d = c.on - c.off; return li(n, `${f(c.on)} ${on}, ${f(c.off)} ${off}`, `${gap(d)} ${d > 0 ? up : down}`, (d > 0) === !!good ? 'ok-t' : 'late-t'); }).join('') + foot(same.length ? `About the same: ${some(same)}.` : '');
}
const upDays = (key, rows) => `<div class="hdays"><span></span>${DOW.map(d => `<span class="d">${d[0]}</span>`).join('')}${rows.map(x => `<button type="button" data-act="topic" data-t="${esc(x.t)}">${esc(x.t)}</button>${x.days.map((p, i) => p == null ? '<span class="none"></span>' : `<span class="daybar" role="img" aria-label="${DOW_LONG[i]} ${pct(p)}" style="--accent:${topicColour(x.t)}"><span style="height:${Math.max(6, p * 100).toFixed(0)}%"></span></span>`).join('')}`).join('')}</div>`;

function quietCard() {
  const l = topicGaps().filter(x => x.quiet); if (!l.length) return '';
  return `<section class="glass card flush">${cardTop('Gone quiet', '', 'iquiet', 'Topics with nothing done for much longer than usual. Days off and days that were never filled in are not counted.')}${l.map(x => `<button type="button" class="set-row" data-act="topic" data-t="${esc(x.t)}">${tdot(x.t)}<span class="l grow">${esc(x.t)}<small>usually every ${x.usual === 1 ? 'day' : `${x.usual} days`}</small></span><b class="val">${plural(x.now, 'day')}</b></button>`).join('')}</section>`;
}
const NO_TOPICS = 'Needs a topic on two or more habits';
const TOPIC_CARDS = [
  () => { const l = topicStats(), title = 'Least and most done'; return l.length > 1 ? card(title, 'tleast', 'Each topic over the last four weeks, least done first, and how that compares with the four weeks before. Tap one to see the habits inside it.', capped('tleasts', l.map(x => `<button type="button" class="set-row" data-act="topic" data-t="${esc(x.t)}">${tdot(x.t)}<span class="l grow">${esc(x.t)}<small>${x.by == null ? plural(x.hs.length, 'habit') : Math.abs(x.by) < 0.03 ? 'about the same' : `${x.by > 0 ? 'up' : 'down'} ${points(x.by)}`}</small></span><span class="meter" style="--c:${topicColour(x.t)}" aria-hidden="true"><i style="width:${pct(x.p)}"></i></span><b class="val num">${pct(x.p)}</b></button>`), 8)) : { title, wait: NO_TOPICS }; },
  () => { const l = topicDays(), title = 'Which topic suits which day', end = l.filter(x => x.c?.clear); return l.length ? card(title, 'tdays', 'The fuller the bar, the more was done on that day, over the last 12 weeks.', upDays('tdays', l) + foot(end.length ? end.map(x => `${esc(x.t)} goes better ${x.c.d > 0 ? 'at weekends' : 'in the week'}.`).join(' ') : 'No topic clearly prefers weekdays or weekends.')) : { title, wait: 'Needs each day of the week three times' }; },
  () => listCard('Topics that go together', 'tpair', `${PAIR} ${KIND}`, { ...topicPairs(), found: topicPairs().found.filter(f => f.up) }, topics().length < 2 ? NO_TOPICS : 'Needs 6 days with a topic and 6 without'),
  () => listCard('Topics that crowd each other out', 'tclash', `${PAIR} ${KIND}`, { ...topicPairs(), found: topicPairs().found.filter(f => !f.up) }, topics().length < 2 ? NO_TOPICS : 'Needs 6 days with a topic and 6 without'),
  () => listCard('Topics and cutting back', 'tcut', `How often you do the things you are cutting back on, on days with each topic and days without. ${KIND}`, topicCuts(), 'Needs a topic and something to cut back on'),
  () => { const r = topicShort(), title = 'What a short night costs'; const down = r.found.filter(f => f.z < 0), up = r.found.filter(f => f.z > 0); return down.length ? card(title, 'tshort', `The share of each topic done after nights that missed your hours goal, against nights that hit it. Biggest drop first. ${KIND}`, capped('tshorts', down.map(findRow)) + foot([r.same.length ? `Hardly changes: ${names(r.same)}.` : '', up.length ? `More is done from ${names(up.map(f => f.topic))}.` : ''].filter(Boolean).join(' '))) : { title, wait: r.compared ? 'No topic clearly drops' : 'Needs 6 short nights and 6 full ones' }; },
  () => { const r = topicSleep(), title = 'Which topics help you sleep'; return r.found.length ? card(title, 'tsleep', `Hours asleep after days with something from each topic, against days without. ${KIND}`, capped('tsleeps', r.found.map(findRow)) + foot(r.same.length ? `No clear link: ${names(r.same)}.` : '')) : { title, wait: r.compared ? 'Nothing clear yet' : 'Needs 6 nights after a topic and 6 without' }; },
  () => { const x = topicWeeks(), title = 'The mix in your best weeks', n = v => Number(v.toFixed(1)); if (!x.top) return { title, wait: x.topics < 2 ? NO_TOPICS : `Needs 9 full weeks, ${x.weeks} so far` };
    const clear = x.mix.filter(y => y.c.clear), gone = x.mix.filter(y => !y.last && y.c.on >= 1); return card(title, 'tmix', 'How many times a week each topic is done in your best weeks and in the others, over six months. Each topic is judged on weeks ranked without it.', x.mix.map(y => `<button type="button" class="set-row" data-act="topic" data-t="${esc(y.t)}">${tdot(y.t)}<span class="l grow">${esc(y.t)}<small>${n(y.c.off)} a week in the others</small></span><b class="val ${y.c.clear ? y.c.d > 0 ? 'ok-t' : 'late-t' : ''}">${n(y.c.on)} a week</b></button>`).join('') + foot(`${clear.length ? `Clearly different: ${names(clear.map(y => y.t))}.` : 'No topic is clearly different yet.'}${gone.length ? ` Last week had nothing from ${names(gone.map(y => y.t))}.` : ''}`), `Best ${x.top} of ${x.weeks} weeks`); },
  () => { const x = topicWeeks(), title = 'First to slip', l = x.top ? x.slip.filter(y => y.c.clear && y.c.d < 0) : []; if (!l.length) return { title, wait: x.top ? 'No topic clearly goes first' : x.topics < 2 ? NO_TOPICS : `Needs 9 full weeks, ${x.weeks} so far` };
    const hold = x.slip.at(-1); return card(title, 'tslip', 'How far each topic falls in your hardest weeks, ranked without it. Biggest fall first.', l.map(y => `<button type="button" class="set-row" data-act="topic" data-t="${esc(y.t)}">${tdot(y.t)}<span class="l grow">${esc(y.t)}<small>${pct(y.c.on)} in hard weeks, ${pct(y.c.off)} in the others</small></span><b class="val">${points(y.c.d)} lower</b></button>`).join('') + foot(l.includes(hold) ? '' : `${esc(hold.t)} holds on best.`)); },
];
/* one topic, and the habits inside it */
function topicSheet(t) {
  const x = topics().find(y => y.t === t); if (!x) return;
  const now = today(), a = addDays(now, -28), b = addDays(now, -1), st = topicStats().find(y => y.t === t), gap = topicGaps().find(y => y.t === t), days = topicDays().find(y => y.t === t), full = days?.days.every(y => y != null);
  const best = full ? days.days.indexOf(Math.max(...days.days)) : null, last = h => { let d = now; for (let i = 0; i < 400 && d >= h.start; i++, d = addDays(d, -1)) if (amount(h, d)) return d; return null; };
  const hs = x.hs.map(h => ({ h, s: score(h, a, b), last: last(h) })).sort((p, r) => (r.s?.pct ?? -1) - (p.s?.pct ?? -1)), finds = groupFindings().filter(f => f.topic === t || f.also === t).slice(0, 4);
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Topic</h3><span></span></header>
    <div class="sheet-body"><p class="night-of">${esc(t)}<small>the last four weeks</small></p>
      <div class="group list">${hs.map(y => `<button type="button" class="set-row" data-id="${y.h.id}">${gdot(hc(y.h))}<span class="l grow">${esc(y.h.name)}<small>${y.last ? `last done ${y.last === now ? 'today' : `${plural(dayDiff(y.last, now), 'day')} ago`}` : 'not done yet'}</small></span><span class="meter" style="--c:${hc(y.h)}" aria-hidden="true"><i style="width:${pct(y.s?.pct || 0)}"></i></span><b class="val num">${y.s ? pct(y.s.pct) : '–'}</b></button>`).join('')}</div>
      <div class="group list">${st ? li('All together', st.by == null ? '' : `${pct(clamp(st.p - st.by, 0, 1))} the four weeks before`, pct(st.p)) : ''}${gap?.usual ? li('Usual gap', 'between days with something from it', plural(gap.usual, 'day')) : ''}${full && Math.max(...days.days) - Math.min(...days.days) >= 0.15 ? li('Best day', '', DOW_LONG[best]) : ''}</div>
      ${finds.length ? `<div class="group list"><div class="gt">Patterns</div>${finds.map(f => `<button type="button" class="set-row" data-f="${esc(f.id)}"><span class="l grow">${f.say}</span>${chip(f.sure)}</button>`).join('')}</div>` : ''}</div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    $$('[data-id]', root).forEach(y => y.onclick = () => habitInfo(y.dataset.id));
    $$('[data-f]', root).forEach(y => y.onclick = () => findingSheet(y.dataset.f));
  });
}

const TAG_CARDS = [
  () => { const r = tagStats(), title = 'What each hashtag does'; return r.clear.length ? card(title, 'gtag', `Nights with each hashtag against nights without, for hours, score and bedtime, over four months. Weekend nights are compared with weekend nights. ${KIND}`, capped('gtags', r.clear.map(x => { const k = ['asleep', 'score', 'bed'].filter(y => x[y]?.clear), first = r.words[k[0]](x[k[0]]).split(' '), rest = k.slice(1).map(y => r.words[y](x[y])).join(', '); return `<button type="button" class="set-row" data-act="hashtag" data-t="${esc(x.tag)}"><span class="l grow">${esc(x.tag)}<small>${plural(x.n, 'night')}${rest ? `. ${rest[0].toUpperCase()}${rest.slice(1)}` : ''}</small></span><b class="val ${k[0] === 'bed' ? '' : x[k[0]].d > 0 ? 'ok-t' : 'late-t'}">${k[0] === 'asleep' ? `${dur(x.asleep.d, true)}<small>${x.asleep.d > 0 ? 'more' : 'less'} sleep</small>` : k[0] === 'score' ? `${x.score.d > 0 ? '+' : '−'}${Math.abs(Math.round(x.score.d))}<small>score</small>` : `${dur(x.bed.d, true)}<small>${x.bed.d > 0 ? 'later' : 'earlier'}</small>`}</b></button>`; })) + foot([r.same.length ? `No clear difference: ${names(r.same)}.` : '', r.early.length ? `Too early to say: ${names(r.early)}.` : ''].filter(Boolean).join(' '))) : { title, wait: r.compared ? 'Nothing clear yet' : 'Needs 6 nights with a hashtag and 6 without' }; },
  () => listCard('Hashtags and the next day', 'gnext', `What gets done the day after a night with each hashtag. ${KIND}`, tagNext(), 'Needs 6 nights with a hashtag and 6 without'),
  () => listCard('What comes before a hashtag', 'gbefore', `How often a hashtag comes up after days with something and days without. ${KIND}`, tagBefore(), 'Needs 8 nights with the same hashtag'),
  () => { const x = worstNights(), title = 'Behind your worst nights'; return !x.rows ? { title, wait: `Needs 40 nights with a score, ${x.nights} so far` } : x.rows.length ? card(title, 'gworst', 'What the ten lowest scores of the last four months have in common, when it is much more common there than on other nights.', x.rows.map(w => li(w.name, `${pct(w.c.off)} of the other nights`, `${w.n} of 10`)).join('') + foot(x.rows.length > 1 ? `${x.any} of the 10 had at least one of these.` : '')) : { title, wait: 'Nothing stands out in them' }; },
  () => { const l = tagLasts(), title = 'How long it lasts'; return l.length ? card(title, 'glast', 'How many nights it takes for sleep to get back to usual once the hashtag stops. Needs five separate times.', l.map(x => li(esc(x.tag), `${x.n} separate times`, x.i === 1 ? 'Next night' : x.i > 5 ? 'Over 5 nights' : `${x.i} nights`)).join('')) : { title, wait: 'Needs a hashtag with a clear effect, 5 separate times' }; },
  () => { const x = tagMonth(), title = 'More or fewer this month', l = x ? x.rows.filter(y => Math.abs(y.a - y.b) > 1) : []; return !x ? { title, wait: 'Needs 15 nights in each of the last two months' } : l.length ? card(title, 'gmore', 'How many of the last 30 nights had each hashtag, against the 30 before.', l.map(y => li(esc(y.tag), `${y.b} of ${x.was} nights before`, `${y.a} of ${x.now}`)).join('') + foot(x.rows.length > l.length ? `About the same: ${names(x.rows.filter(y => !l.includes(y)).map(y => y.tag))}.` : '')) : { title, wait: 'Each hashtag is about as common as last month' }; },
];
/* folded away until it is opened, and only there when the Period hashtag is used */
function cycleCard() {
  const x = cycle(); if (!x) return '';
  const row = y => li(y.name, `score ${y.score == null ? '–' : Math.round(y.score)}${y.a?.clear || y.s?.clear ? '' : ', no clear difference'}`, y.asleep == null ? '–' : dur(y.asleep), y.a?.clear ? y.a.d > 0 ? 'ok-t' : 'late-t' : '');
  return `<section class="glass card flush">${foldRow('gcycle', 'Sleep across your cycle', '')}${!V.open.gcycle ? '' : !x.rows ? foot(`Needs three periods marked with the hashtag, ${x.n} so far.`) : x.rows.map(row).join('') + li('Rest of the month', `score ${Math.round(x.rest.score)}`, dur(x.rest.asleep)) + foot(`From ${x.n} periods marked with the hashtag. Each one counts once.`)}</section>`;
}
/* one hashtag: its nights, what comes before and after */
function tagSheet(tag) {
  const x = tagStats().all.find(y => y.tag === tag); if (!x) return;
  const last = tagLasts().find(y => y.tag === tag), m = tagMonth()?.rows.find(y => y.tag === tag), finds = [...tagNext().found, ...tagBefore().found].filter(f => f.tag === tag), fig = (n, c, f, w) => c ? li(n, `${f(even(c)[0])} with, ${f(even(c)[1])} without`, c.clear ? w(c) : 'No clear difference') : '';
  const cap = s => s[0].toUpperCase() + s.slice(1), w = tagStats().words;
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Hashtag</h3><span></span></header>
    <div class="sheet-body"><p class="night-of">${esc(tag)}<small>${plural(x.n, 'night')} in the last four months</small></p>
      <div class="group list">${fig('Hours asleep', x.asleep, y => dur(y), c => `${dur(c.d, true)} ${c.d > 0 ? 'more' : 'less'}`) + fig('Score', x.score, Math.round, c => cap(w.score(c).slice(6))) + fig('Bedtime', x.bed, fromNight, c => `${dur(c.d, true)} ${c.d > 0 ? 'later' : 'earlier'}`)}${last ? li('Back to usual', 'after it stops', last.i === 1 ? 'Next night' : last.i > 5 ? 'Over 5 nights' : `${last.i} nights`) : ''}${m ? li('Last 30 days', `${m.b} in the 30 before`, plural(m.a, 'night')) : ''}</div>
      ${finds.length ? `<div class="group list"><div class="gt">Before and after</div>${finds.map(f => `<button type="button" class="set-row" data-f="${esc(f.id)}"><span class="l grow">${f.say}</span>${chip(f.sure)}</button>`).join('')}</div>` : ''}
      <p class="hint">${KIND}</p><button type="button" class="btn block" data-go>See these nights</button></div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-go]').onclick = () => { closeSheet(); V.sleep_ = 'trends'; V.tag = tag; V.hist = 14; go('sleep'); };
    $$('[data-f]', root).forEach(y => y.onclick = () => findingSheet(y.dataset.f));
  });
}

const DAY_CARDS = [
  () => { const x = dayKinds(), title = 'Your kinds of day'; return !x.rows ? { title, wait: `Needs 28 days, ${x.days} so far` } : card(title, 'dkind', `Full days reach ${pct(x.good)} of what was due, your setting for a good day. Slow days are under ${pct(x.slow)}. Over the last 12 weeks.`, x.rows.filter(r => r.n).map(r => li(r.name, [r.asleep == null ? '' : `after ${dur(r.asleep)} asleep`, r.day == null ? '' : `most often on ${DOW_LONG[r.day]}s`].filter(Boolean).join(', ') || plural(r.n, 'day'), pct(r.p))).join('') + foot(x.c?.clear ? `Full days follow ${x.c.d > 0 ? 'longer' : 'shorter'} nights. ${x.c.sure}.` : '')); },
  () => weekdayStats().days.some(x => x.n) || Object.keys(S.sleep).length ? weekdayCard() : { title: 'Weekdays and weekends', wait: 'Needs a few days of ticks' },
  () => { const x = mondays(), title = 'How Monday sets the week'; return !x.c ? { title, wait: x.weeks < 10 ? `Needs 10 weeks, ${x.weeks} so far` : 'Your Mondays are all much the same' } : card(title, 'dmon', `Splits your Mondays at ${pct(x.cut)} done, then compares the rest of those weeks. ${KIND}`, two([['After a good Monday', pct(x.c.on), x.c.on * 100], ['After a slower one', pct(x.c.off), x.c.off * 100]]) + foot(x.c.clear ? `The rest of the week goes ${x.c.d > 0 ? 'better' : 'worse'} after a good Monday. ${x.c.sure}.` : 'No clear difference. A slow Monday does not decide the week.')); },
  () => { const x = loadStats(), title = 'How many is too many'; return x.c ? card(title, 'iload', 'Compares days with more habits due and days with fewer. It allows for full days having harder habits on them, and weekends are compared with weekends.', two([[`Days with ${x.k} or more due`, pct(x.c.on), x.c.on * 100], ['Days with fewer', pct(x.c.off), x.c.off * 100]]) + foot(!x.c.clear ? 'Full days go about as well as lighter ones.' : x.c.d < 0 ? `Things start to slip at ${x.k} habits a day. ${x.c.sure}.` : `Days with ${x.k} or more go better, not worse. ${x.c.sure}.`)) : { title, wait: x.same ? 'About the same number is due every day' : 'Needs days with different numbers due' }; },
  () => { const l = turns(), title = 'Turning points'; return l.length ? card(title, 'dturn', 'Weeks when something changed and stayed changed, over six months. Slow, steady change is not shown here.', capped('dturns', l.map(f => `<button type="button" class="set-row" data-act="finding" data-f="${esc(f.id)}">${gdot(f.h ? hc(f.h) : 'var(--bed)')}<span class="l grow">${f.title}<small>${f.sub}</small></span>${chip(f.sure)}</button>`))) : { title, wait: 'No sudden change that lasted' }; },
  () => { const x = termStats(), title = 'Term time and holidays'; return x?.any ? card(title, 'dterm', 'Holidays are the dates you add below. Every other day counts as term time.', x.hs.map(y => li(esc(y.h.name), `${pct(y.a)} in holidays, ${pct(y.b)} in term`, `${points(y.a - y.b)} ${y.a > y.b ? 'higher' : 'lower'}`, y.a > y.b ? 'ok-t' : 'late-t')).join('') + sideRows(x.r, 'in holidays', 'in term')) : { title, wait: x ? 'Needs 7 days of each' : 'Add your holidays under Dates' }; },
  () => { const x = bigStats(), title = 'Before a big date'; return x && Object.values(x.r).some(Boolean) ? card(title, 'dbig', 'The two weeks up to each big date against all your other days.', sideRows(x.r, 'before', 'other days'), plural(x.n, 'date')) : { title, wait: x ? 'Needs 7 days logged before one' : 'Add an exam or a trip under Dates' }; },
  () => { const l = seasons(), title = 'Time of year'; return l ? card(title, 'dyear', 'Averages for each season over the last year.', l.map(x => li(x.name, `asleep at ${x.bed == null ? '–' : fromNight(x.bed)}${x.habits == null ? '' : `, ${pct(x.habits)} of habits done`}`, x.asleep == null ? '–' : dur(x.asleep))).join('')) : { title, wait: 'Needs three seasons of nights' }; },
  () => { const l = bests(), title = 'Personal bests'; return l.length ? card(title, 'dbest', 'Your records so far, with when each was set.', l.map(x => li(...x)).join('')) : { title, wait: 'Needs a week of ticks or nights' }; },
];
function datesCard() {
  const t = today(), l = [...S.dates].sort((a, b) => a.start.localeCompare(b.start)), next = l.filter(x => (x.end || x.start) >= t), past = l.filter(x => (x.end || x.start) < t).reverse();
  const row = x => { const n = dayDiff(t, x.start), on = n <= 0 && (x.end || x.start) >= t; return `<button type="button" class="set-row" data-act="date" data-id="${x.id}"><span class="l grow">${esc(x.name)}<small>${x.kind === 'holiday' ? `holiday, ${esc(fmtDay(x.start))} to ${esc(fmtDay(x.end))}` : esc(fmtDay(x.start))}</small></span>${on ? chip(x.kind === 'big' ? 'Today' : 'Now') : n > 0 ? `<b class="val">${plural(n, 'day')}</b>` : `<span class="chev">${ICON.right}</span>`}</button>`; };
  return `<section class="glass card flush">${cardTop('Dates', '<button type="button" class="btn sm" data-act="date">Add</button>', 'ddates', 'Holidays, exams and trips. They are used to compare term time with holidays, and the two weeks before a big date with other days.')}${next.map(row).join('')}${past.length ? foldRow('dpast', 'Past', past.length) + (V.open.dpast ? past.map(row).join('') : '') : ''}${l.length ? '' : foot('Add holidays, exams or trips to see how they change your habits and sleep.')}</section>`;
}
function dateSheet(id) {
  const x = S.dates.find(y => y.id === id), t = today(), kind = x?.kind || 'big';
  openSheet(`<form id="dform" autocomplete="off"><header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${x ? 'Edit date' : 'Add a date'}</h3><button class="btn primary" type="submit">Save</button></header>
    <div class="sheet-body"><div class="field"><span class="fl">Type</span><div class="seg kind">${[['big', 'Big date'], ['holiday', 'Holiday']].map(([v, l]) => `<label><input type="radio" name="kind" value="${v}" ${kind === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
      <label class="field"><span class="fl">Name</span><input type="text" name="name" required maxlength="40" placeholder="e.g. Exam, or Easter holiday" value="${esc(x?.name || '')}"></label>
      <label class="field"><span class="fl" data-one>Date</span><input type="date" name="start" required value="${x?.start || t}"></label>
      <label class="field" data-end><span class="fl">Last day</span><input type="date" name="end" value="${x?.end || x?.start || t}"></label>
      ${x ? '<button type="button" class="btn block danger" data-del>Delete this date</button>' : ''}</div></form>`, root => {
    const f = $('#dform', root), end = msg => { save(); closeSheet(); render(); toast(msg); }, look = () => { const h = f.kind.value === 'holiday'; $('[data-end]', root).hidden = !h; $('[data-one]', root).textContent = h ? 'First day' : 'Date'; f.end.min = f.start.value; if (f.end.value < f.start.value) f.end.value = f.start.value; };
    look(); f.addEventListener('change', look);
    f.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); if (ev.target.closest('[data-del]') && confirm('Delete this date?')) { S.dates = S.dates.filter(y => y !== x); end('Date deleted'); } });
    f.addEventListener('submit', ev => {
      ev.preventDefault(); const name = f.name.value.trim(), big = f.kind.value === 'big', v = { name, kind: f.kind.value, start: f.start.value, end: big ? f.start.value : f.end.value }; if (!name || !v.start || !v.end || v.end < v.start) return;
      if (x) Object.assign(x, v); else S.dates.push({ id: uid(), ...v });
      end('Saved');
    });
  });
}
