/* The Progress tab, which asks five questions. Insights: cards for what patterns.js finds. Each card gives back { title, html }, or { title, wait } when it has
   nothing to show yet; those are listed together at the bottom so the screen stays short. */

const KIND = 'It shows what happened together, not what caused it.';
const chip = (x, cls = '') => x ? `<span class="trend ${cls}">${x}</span>` : '';
const findRow = f => `<button type="button" class="set-row" data-act="finding" data-f="${esc(f.id)}">${f.h ? gdot(hc(f.h)) : f.topic ? tdot(f.topic) : ''}<span class="l grow">${f.title}<small>${f.sub}</small></span>${f.val ? `<b class="val ${f.tone}">${f.val}<small>${f.more}</small></b>` : chip(f.sure)}</button>`;
/* long lists stop at five until they are opened */
const capped = (key, rows, n = 5) => rows.length <= n + 1 ? rows.join('') : rows.slice(0, V.open[key] ? rows.length : n).join('') + `<button type="button" class="set-row more" data-act="open" data-k="${key}" aria-expanded="${!!V.open[key]}">${V.open[key] ? 'Show fewer' : `Show all ${rows.length}`}</button>`;
const some = (l, n = 6) => l.slice(0, n).join(', ') + (l.length > n ? ` and ${l.length - n} more` : '');
const foot = x => x ? `<p class="small muted foot">${x}</p>` : '';
const card = (title, key, note, body, right = '') => ({ title, html: `<section class="glass card flush">${cardTop(title, right, key, note)}${body}</section>` });
const two = bars => `<div class="bars pad">${bars.map(([l, v, w], i) => `<div class="hbar" style="--c:${i ? 'var(--text-3)' : 'var(--accent)'}"><div class="top"><span>${l}</span><span>${v}</span></div><div class="tr"><span style="width:${clamp(w, 0, 100).toFixed(0)}%"></span></div></div>`).join('')}</div>`;
/* upright bars for shares from 0 to 1; `hi` picks one out */
function barChart(items, label, hi = null) {
  const W = 340, H = 128, base = H - 20, cw = W / items.length, bw = Math.min(28, cw - 14);
  return `<div class="chart pad"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}: ${items.map(([n, p]) => `${n} ${p == null ? 'none yet' : pct(p)}`).join(', ')}">${items.map(([n, p], i) => { const x = i * cw + cw / 2, h = p == null ? 0 : Math.max(3, p * (base - 22)); return `${p == null ? `<circle cx="${x}" cy="${base - 4}" r="2" fill="var(--text-3)"/>` : `<rect x="${x - bw / 2}" y="${base - h}" width="${bw}" height="${h}" rx="7" fill="var(--accent)"${hi != null && hi !== i ? ' opacity=".5"' : ''}/><text class="bv" x="${x}" y="${base - h - 6}" font-size="11" text-anchor="middle">${pct(p)}</text>`}<text x="${x}" y="${H - 4}" font-size="11" text-anchor="middle">${n}</text>`; }).join('')}</svg></div>`;
}

/* everything about one finding */
function findingSheet(id) {
  const f = dated().find(x => x.id === id) || liftScore().find(x => x.id === id); if (!f) return;
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Pattern</h3><span></span></header>
    <div class="sheet-body"><p class="night-of">${f.say}</p>
      <div class="group">${two(f.bars)}</div>
      <div class="group list">${li('How sure', { Strong: 'very unlikely to be chance', Likely: 'probably not chance', Early: 'few days so far, so it may change' }[f.sure], f.sure)}${li('Days compared', '', f.n)}${f.since ? li('First seen', '', esc(relDay(f.since))) : ''}</div>
      <p class="hint">${f.tip ? `${f.tip} ` : ''}${KIND}</p>
      ${f.h ? `<button type="button" class="btn block" data-go>Open ${q(f.h)}</button>` : ''}</div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    if (f.h) root.querySelector('[data-go]').onclick = () => habitInfo(f.h.id);
  });
}

/* ================= Latest ================= */
function leadCard() {
  const all = dated(), f = all[0];
  if (!f) return `<section class="glass card">${cardTop('Patterns')}<p class="small muted" style="margin:0">Nothing clear yet. Most patterns need 6 to 10 weeks of ticks and nights, and only show when the difference is too big to be luck.</p></section>`;
  const next = all.slice(1).filter(x => x.fresh).slice(0, 2);
  return `<section class="glass card flush">${cardTop(f.fresh ? 'Newest finding' : 'Latest finding', chip(f.sure), 'isure', `Strong is very unlikely to be chance, Likely is probably not, and Early has few days behind it. ${KIND}`)}
    <button type="button" class="lead" data-act="finding" data-f="${esc(f.id)}">${f.fresh ? '<b class="new">New</b> ' : ''}${f.say}</button>${two(f.bars)}
    ${next.map(x => `<button type="button" class="set-row" data-act="finding" data-f="${esc(x.id)}"><span class="l grow"><b class="new">New</b> ${x.say}</span>${chip(x.sure)}</button>`).join('')}</section>`;
}
/* ================= Habits ================= */
const listCard = (title, key, note, r, wait) => r.found.length ? card(title, key, note, capped(key + 's', r.found.map(findRow)) + (r.same?.length ? foot(`No clear difference: ${some(r.same.map(h => esc(h.name)))}.`) : '')) : { title, wait: r.compared ? 'Nothing clear yet' : wait };
const PAIR = 'Compares days when both were due, over four months. The more pairs there are, the bigger a difference has to be to show here.';
const HABIT_CARDS = [
  () => { const l = strengths(); return l.length ? card('Habit strength', 'istr', 'Climbs towards 100 each time a habit is done and drops a little after a miss, so one bad day does not take it back to nothing. A daily habit is about half way after two weeks in a row.', capped('istrs', l.map(({ h, now, by }) => `<button type="button" class="set-row" data-act="info" data-id="${h.id}">${gdot(hc(h))}<span class="l grow">${esc(h.name)}<small>${by ? `${by > 0 ? 'up' : 'down'} ${Math.abs(by)} this week` : 'the same as last week'}</small></span><span class="meter" style="--c:${hc(h)}" aria-hidden="true"><i style="width:${now}%"></i></span><b class="val num">${now}</b></button>`))) : { title: 'Habit strength', wait: 'Shows after a habit’s first week' }; },
  () => listCard('Habits that go together', 'ipair', `${PAIR} ${KIND}`, { ...pairs(), found: pairs().found.filter(f => f.up) }, 'Needs two habits with 6 days done and 6 not'),
  () => listCard('Habits that get in each other’s way', 'iclash', `${PAIR} ${KIND}`, { ...pairs(), found: pairs().found.filter(f => !f.up) }, 'Needs two habits with 6 days done and 6 not'),
  () => listCard('Two days in a row', 'irun', 'Compares the day after you did something with the day after you did not. Habits on set days need two of them next to each other.', runs(), 'Needs a habit with 6 days done and 6 not'),
  () => { const l = comebacks(); return l.length ? card('After a miss', 'imiss', 'How long each habit usually takes to come back, counted in the days it was due, over four months. Slowest first.', capped('imisss', l.map(x => `<button type="button" class="set-row" data-act="info" data-id="${x.h.id}">${gdot(hc(x.h))}<span class="l grow">${esc(x.h.name)}<small>straight back ${x.first} of ${plural(x.n, 'time')}</small></span><b class="val ${x.mid > 2 ? 'late-t' : ''}">${x.mid === 1 ? `Next ${x.h.freq.type === 'daily' ? 'day' : 'time'}` : `After ${x.mid} ${x.h.freq.type === 'daily' ? 'days' : 'misses'}`}</b></button>`))) : { title: 'After a miss', wait: 'Needs three misses of the same habit' }; },
  () => { const l = habitDays(); return l.length ? card('Best days for each habit', 'idays', 'The fuller the bar, the more often it was done on that day, over the last 12 weeks. A dot means it is not due that day, or there are too few to say.', `<div class="hdays"><span></span>${DOW.map(d => `<span class="d">${d[0]}</span>`).join('')}${(V.open.idayss ? l : l.slice(0, 8)).map(x => `<button type="button" data-act="info" data-id="${x.h.id}">${esc(x.h.name)}</button>${x.days.map((p, i) => p == null ? '<span class="none"></span>' : `<span class="daybar" role="img" aria-label="${DOW_LONG[i]} ${pct(p)}" style="--accent:${hc(x.h)}"><span style="height:${Math.max(6, p * 100).toFixed(0)}%"></span></span>`).join('')}`).join('')}</div>${l.length > 8 ? `<button type="button" class="set-row more" data-act="open" data-k="idayss" aria-expanded="${!!V.open.idayss}">${V.open.idayss ? 'Show fewer' : `Show all ${l.length}`}</button>` : ''}`) : { title: 'Best days for each habit', wait: 'Needs each day of the week three times' }; },
  () => { const x = bestWeeks(), title = 'What your best weeks share'; return !x.top ? { title, wait: `Needs 9 full weeks, ${x.weeks} so far` } : x.found.length ? card(title, 'ibest', 'Sets your best weeks, by habits done, against the other weeks of the last six months. Each habit is judged on weeks ranked without it.', x.found.slice(0, 5).map(f => li(f.title, `${f.say(f.c.off)} in the others`, f.say(f.c.on))).join(''), `Best ${x.top} of ${x.weeks} weeks`) : { title, wait: 'Nothing sets them apart yet' }; },
];

/* ================= Sleep ================= */
const SLEEP_CARDS = [
  () => keptCard(),
  () => steadyCard(),
  () => helpsCard(),
  () => planNextCard(),
  () => { const r = goodNight(), title = 'What makes a good night'; return r.found.length ? card(title, 'igood', `Everything that goes with longer or shorter nights over four months: habits the day before, naps, bedtime and the weekend. Hashtags have their own card. Weekend nights are compared with weekend nights. ${KIND}`, capped('igoods', r.found.map(findRow)) + foot([r.same.length ? `No clear link: ${some(r.same)}.` : '', r.early.length ? `Too early to say: ${some(r.early)}.` : ''].filter(Boolean).join(' '))) : { title, wait: r.same.length ? 'Nothing clear yet' : 'Needs 6 nights with something and 6 without' }; },
  () => { const x = sweetSpot(), title = 'Hours that suit you'; return x.cols.length ? card(title, 'isweet', 'The share of habits done the day after each amount of sleep. An amount needs five nights to show.', barChart(x.cols.map(c => [`${c.h} to ${c.h + 1} h`, c.p]), 'Habits done the next day', x.best == null ? null : x.cols.findIndex(c => c.h === x.best)) + foot(x.best == null ? 'No amount stands out yet.' : `Your best days come after ${x.best} to ${x.best + 1} hours. ${x.sure}.`)) : { title, wait: 'Needs five nights at two different lengths' }; },
  () => steadyBand(),
  () => { const x = steadyWeeks(), title = 'What steady bedtimes do'; return x.c ? card(title, 'isteady', 'Sorts your weeks by how much bedtime moved about, then compares the average time asleep. A week needs four nights.', two([[`Bedtime within about ${dur(x.cut, true)}`, dur(x.c.on), x.c.on / 6], ['Moved about more', dur(x.c.off), x.c.off / 6]]) + foot(!x.c.clear ? 'No clear difference yet.' : `${x.c.d > 0 ? 'Steady' : 'Less steady'} weeks have ${dur(x.c.d, true)} more sleep a night. ${x.c.sure}.`)) : { title, wait: `Needs 8 weeks of nights, ${x.weeks} so far` }; },
  () => { const x = napNights(), title = 'Naps and that night', one = (l, r) => li(l, plural(r.n, 'night'), !r.c ? 'Too early' : r.c.clear ? `Asleep ${dur(r.c.d, true)} ${r.c.d > 0 ? 'later' : 'earlier'}` : 'No clear difference'); return x.late.c || x.early.c ? card(title, 'inap', 'Your bedtime after a nap, against days with no nap. A late nap ends after 16:00.', one('After a late nap', x.late) + one('After an earlier nap', x.early)) : { title, wait: 'Needs 4 nights after a nap, early or late' }; },
];
const SCORE_CARDS = [
  () => { const l = liftScore(), title = 'What lifts your score'; return l.length ? card(title, 'ilift', `Habits, naps, bedtime and the weekend against your sleep score, biggest difference first. ${KIND}`, capped('ilifts', l.map(findRow))) : { title, wait: goodNight().all.length ? 'Nothing clear yet' : 'Needs 6 nights with something and 6 without' }; },
];
const AFTER_CARDS = [
  () => flowCard(),
  () => rippleCard(),
  () => listCard('After a good night', 'iafter', `Compares the days after a night that hit 2 or 3 sleep goals, or had more hours, with the other days. ${KIND}`, afterGood(), 'Needs 6 better nights and 6 worse ones'),
  () => listCard('After a late bedtime', 'ilate', `A late night is more than ${S.settings.margin} minutes after the plan, or your usual goal.`, afterLate(), 'Needs 6 late nights and 6 on time'),
  () => listCard('Tired days and cutting back', 'itired', 'Compares the days after nights that missed your hours goal with the days after nights that hit it.', afterShort(), 'Needs 6 short nights and 6 full ones'),
];

/* ================= the older cards ================= */
/* ---- the week in one card: this week on a Sunday, otherwise the one that has finished ---- */
const roundWeek = () => dow(today()) === 6 ? weekStart(today()) : addDays(weekStart(today()), -7);
function roundup(a) {
  const b = addDays(a, 6), pa = addDays(a, -7), pb = addDays(a, -1);
  const hs = builds().filter(h => h.freq.type !== 'monthly').map(h => ({ h, now: score(h, a, b), was: score(h, pa, pb) })).filter(x => x.now);
  const total = (a, b) => { const v = builds().filter(h => h.freq.type !== 'monthly').map(h => score(h, a, b)).filter(Boolean), den = sum(v.map(x => x.den)); return den ? { num: sum(v.map(x => x.num)), den } : null; };
  const change = x => x.was ? x.now.pct - x.was.pct : 0;
  const best = hs.filter(x => x.now.pct >= 0.6).sort((p, q) => q.now.pct - p.now.pct || change(q) - change(p) || q.now.den - p.now.den)[0] || null;
  const slip = hs.filter(x => x !== best && x.now.pct < 0.8 && (x.now.pct < 0.5 || change(x) <= -0.2)).sort((p, q) => change(p) - change(q) || p.now.pct - q.now.pct)[0] || null;
  const cuts = reduces().map(h => ({ now: didIn(h, a, b), was: didIn(h, pa, pb) }));
  const newer = cuts.filter(x => x.now.n && !x.was.n).length;   // cutting back on more things is not doing worse
  return { a, b, now: total(a, b), was: total(pa, pb), best, slip, sleep: rangeStats(a, b), before: rangeStats(pa, pb),
    cut: { newer, n: sum(cuts.map(x => x.now.n)), now: sum(cuts.map(x => x.now.did)), was: sum(cuts.map(x => x.was.did)), wasN: sum(cuts.map(x => x.was.n)) } };
}
/* the weekday a habit is missed on most in the 8 weeks to b, when one stands out */
function hardDay(h, b) {
  if (isFlex(h)) return null;
  const miss = Array.from({ length: 7 }, () => [0, 0]);
  for (let i = 0; i < 56; i++) { const d = addDays(b, -i); if (d < today() && active(h, d) && scheduled(h, d) && !isOff(d)) { const m = miss[dow(d)]; m[1]++; if (!amount(h, d)) m[0]++; } }
  const r = miss.map(([m, n], i) => ({ i, m, p: n >= 3 ? m / n : 0 })).sort((p, q) => q.p - p.p);
  return r[0].m >= 2 && r[0].p >= r[1].p + 0.15 ? r[0].i : null;
}
function nextStep(r) {
  const n = addDays(r.b, 1), hard = strain(n, addDays(n, 6)); if (hard.n >= 4) return `${esc(hard.name)} affects most of it. Keep the two or three habits that help most and let the rest go.`;
  if (r.slip) {
    const h = r.slip.h, d = hardDay(h, r.b), n = esc(h.name);
    return isFlex(h) ? `Choose the days for “${n}” now, before the week fills up.` : d != null ? `“${n}” is missed most on ${DOW_LONG[d]}s. Pick a time for it on ${DOW_LONG[d]}.` : `Do “${n}” straight after something you already do every day.`;
  }
  if (r.sleep.nights >= 3 && r.sleep.bedOff > S.settings.margin) return `Bedtime was ${dur(r.sleep.bedOff, true)} late on average. Start getting ready that much earlier.`;
  return 'Nothing slipped, so keep the same plan.';
}
const doneOf = x => x.h.freq.total ? `${much(x.h, x.now.done)} of ${dur(x.h.freq.total)}` : isFlex(x.h) ? (x.now.done > x.h.freq.n ? `${plural(x.now.done, 'time')}, goal ${x.h.freq.n}` : `${halves(x.now.done)} of ${x.h.freq.n}`) : `${halves(x.now.num)} of ${x.now.den}`;
function roundCard() {
  const r = roundup(roundWeek()), s = r.sleep, title = cardTop('Weekly round-up', `${esc(fmtDay(r.a).slice(4))} to ${esc(fmtDay(r.b).slice(4))}`);
  if (r.now == null && !s.nights) return `<section class="glass card">${title}<p class="small muted" style="margin:0">Nothing was logged in that week. The next round-up is on Sunday.</p></section>`;
  const vs = (x, y, f) => { if (x == null || y == null) return 'no week before to compare'; const t = f(Math.abs(x - y)); return /^0\b/.test(t) ? 'same as the week before' : `${t} ${x > y ? 'more' : 'less'} than the week before`; };
  return `<section class="glass card flush">${title}
    ${r.now == null ? '' : (x => li('Habits done', x.say, x.val, x.up ? 'ok-t' : ''))(r.was ? fair(r.now, r.was, 'the week before') : { val: pct(r.now.num / r.now.den), say: 'no week before to compare' })}
    ${r.best ? li('Went well', esc(r.best.h.name), doneOf(r.best), 'ok-t') : ''}
    ${r.slip ? li('Slipped', esc(r.slip.h.name), doneOf(r.slip), 'late-t') : ''}
    ${r.cut.n ? li('Cutting back', r.cut.wasN ? `did it ${plural(r.cut.was, 'time')} the week before${r.cut.newer ? `, with ${r.cut.newer} fewer to cut back on` : ''}` : 'no week before to compare', `Did it ${plural(r.cut.now, 'time')}`) : ''}
    ${s.nights ? li('Kept to the sleep plan', `bedtime ${s.onBed}, wake time ${s.onWake} and hours ${s.onHours} of ${plural(s.nights, 'night')}`, `${s.hits} of ${s.goals}`) : ''}
    ${s.asleep == null ? '' : li('Average sleep', vs(s.asleep, r.before.asleep, x => dur(x, true)), dur(s.asleep))}
    ${(h => h.n >= 3 ? foot(`${esc(h.name)} affected ${plural(h.n, 'day')} of it.`) : '')(strain(r.a, r.b))}
    <div class="tip"><b>Next week</b><p>${nextStep(r)}</p></div></section>`;
}

/* ---- the days of the week, over the last 12 weeks ---- */
function weekdayStats() {
  const t = today(), days = Array.from({ length: 7 }, () => []), nights = { true: [], false: [] };
  for (let i = 0; i < 84; i++) {
    const d = addDays(t, -i), x = i ? dayShare(d) : null;   // today is still going
    if (x != null) days[dow(d)].push(x);
    if (S.sleep[d]) nights[weekendDay(d)].push(S.sleep[d]);
  }
  const side = l => ({ n: l.length, bed: avg(l.filter(e => e.aBed).map(e => nightMin(e.aBed))), wake: avg(l.filter(e => e.aWake).map(e => tmin(e.aWake))), asleep: avg(l.map(e => e.asleep)) });
  return { days: days.map(l => ({ n: l.length, p: avg(l) })), week: side(nights.false), end: side(nights.true) };
}
function weekdayCard() {
  const w = weekdayStats(), full = w.days.every(x => x.n >= 3), ranked = w.days.map((x, i) => ({ ...x, i })).sort((p, q) => q.p - p.p), hi = ranked[0], lo = ranked[6];
  const say = !full ? 'A best and worst day show once each day has come round three times.' : hi.p - lo.p < 0.1 ? 'Your days are all much the same.' : `${DOW_LONG[hi.i]} goes best. ${DOW_LONG[lo.i]} is the hardest, ${Math.round((hi.p - lo.p) * 100)} points lower.`;
  const row = (name, k, f, up, down) => { const x = w.week[k], y = w.end[k]; if (x == null || y == null) return ''; const d = Math.round(y - x); return li(name, `${f(x)} in the week, ${f(y)} at weekends`, Math.abs(d) < 1 ? 'The same' : `${dur(d, true)} ${d > 0 ? up : down}`); };
  const sleep = w.week.n >= 3 && w.end.n >= 3 ? row('Bedtime', 'bed', fromNight, 'later', 'earlier') + row('Wake time', 'wake', tstr, 'later', 'earlier') + row('Hours asleep', 'asleep', x => dur(x), 'more', 'less') : '';
  return { title: 'Weekdays and weekends', html: `<section class="glass card flush">${cardTop('Weekdays and weekends', '', 'iweek', 'The share of habits done on each day of the week, over the last 12 weeks. Days off are left out. Weekend nights are Friday and Saturday night.')}
    ${w.days.some(x => x.n) ? `${barChart(w.days.map((x, i) => [DOW[i], x.p]), 'Share of habits done on each day')}<p class="small muted foot">${say}</p>` : '<p class="small muted foot">Tick off some habits and the days of the week are compared here.</p>'}${sleep}</section>` };
}

/* ---- goals that look too easy or too hard after four weeks ---- */
function checkIns() {
  const t = today(), a = addDays(t, -28), out = [];
  const add = (h, up, why, tip) => out.push({ h, up, why, tip });
  let seen = 0;
  for (const h of builds()) {
    if (!active(h, t) || h.start > a) continue;
    const f = h.freq;
    if (f.type === 'weekly' || f.type === 'monthly') {
      const wk = f.type === 'weekly', word = wk ? 'week' : 'month', spans = [];
      let [p, q] = period(h, t);
      for (let i = 0; i < (wk ? 4 : 2); i++) { [p, q] = period(h, addDays(p, -1)); if (p >= h.start && !offIn(p, q, h)) spans.push(countIn(h, p, q)); }
      if (spans.length < (wk ? 3 : 2)) continue;
      seen++;
      const hit = spans.filter(n => n >= f.n).length, times = n => wk && n >= 7 ? 'every day' : `${n === 1 ? 'once' : `${n} times`} a ${word}`, why = `Hit in ${hit} of the last ${spans.length} ${word}s.`;
      if (hit === spans.length && !(wk && f.n >= 7)) add(h, true, why, `Try ${times(f.n + 1)}.`);
      else if (f.n > 1 && hit <= (wk ? 1 : 0)) add(h, false, why, `Try ${times(clamp(Math.round(avg(spans)), 1, f.n - 1))}.`);
      continue;
    }
    const x = score(h, a, addDays(t, -1)); if (!x || x.den < 4) continue;
    seen++;
    const why = `Done ${halves(x.num)} of ${x.den} times in 4 weeks.`;
    if (x.pct >= 0.95) add(h, true, why, f.type === 'daily' ? 'Try a slightly bigger version of it.' : f.type === 'interval' ? `Try ${f.every === 2 ? 'every day' : f.every === 3 ? 'every other day' : `every ${f.every - 1} days`}.` : 'Try adding a day.');
    else if (x.pct < 0.5) { const n = Math.max(1, Math.round(x.num / 4)); add(h, false, why, f.type === 'daily' ? `Try ${n === 1 ? 'once' : `${n} times`} a week, on any days.` : f.type === 'interval' ? `Try every ${f.every + 1} days.` : f.days.length > 1 ? 'Try one day fewer.' : 'Try a smaller version of it.'); }
  }
  const s = rangeStats(a, t);
  if (s.nights >= 14) {
    seen++;
    const late = s.bedOff, share = s.onBed / s.nights;
    if (share < 0.4 && late > S.settings.margin) add(null, false, `Bedtime hit on ${s.onBed} of ${s.nights} nights, ${dur(late, true)} late on average.`, `Try ${tstr(Math.round((tmin(S.settings.goalBed) + late / 2) / 5) * 5)} first, then move it earlier.`);
  }
  return { seen, list: out };
}
function checkCard() {
  const { seen, list } = checkIns(), hard = strain(addDays(today(), -28), addDays(today(), -1));
  if (hard.n >= 10) return `<section class="glass card flush">${cardTop('Goal check-in')}${foot(`Waiting. ${esc(hard.name)} affected ${plural(hard.n, 'day')} of the last four weeks, so it would not be fair to judge your goals by them.`)}</section>`;
  return `<section class="glass card flush">${cardTop('Goal check-in', '', 'icheck', 'Looks at the last four weeks, or two months for monthly habits. A goal hit nearly every time could be harder, and one missed most of the time could be easier. Tap one to change it.')}
    ${list.map(x => `<button type="button" class="set-row" ${x.h ? `data-act="edit-habit" data-id="${x.h.id}"` : 'data-act="goals"'}>${gdot(x.h ? hc(x.h) : 'var(--bed)')}<span class="l grow">${x.h ? esc(x.h.name) : 'Bedtime'}<small>${x.why} ${x.tip}</small></span><span class="trend ${x.up ? 'down' : ''}">${x.up ? 'Harder' : 'Easier'}</span></button>`).join('')}
    ${list.length ? '' : `<p class="small muted foot">${seen ? 'Your goals look about right. None are hit nearly every time or missed most of the time.' : 'This needs about four weeks of ticks.'}</p>`}</section>`;
}

/* ================= two-week test ================= */
function testCard() {
  const all = [...S.tests].sort((a, b) => b.start.localeCompare(a.start)), x = all[0], info = ['itest', 'Pick one change and keep to it for two weeks. Your sleep and habits are then set against the two weeks before.'];
  const start = '<button type="button" class="btn sm" data-act="test">Start one</button>';
  if (!x) return `<section class="glass card flush">${cardTop('Two-week test', start, ...info)}${foot('Try one change, such as no phone after 22:00, and see if your sleep is different.')}</section>`;
  const r = testStats(x), min = d => dur(d, true);
  /* name, figures, how a figure reads, how a gap reads, the words for more and less, and whether more is better */
  const row = (n, y, f, gap, up, down, better) => {
    if (y.was == null || y.now == null) return '';
    const d = y.now - y.was, clear = r.over && y.c?.clear;
    return li(n, `${f(y.was)} before, ${f(y.now)} ${r.over ? 'during' : 'so far'}`, clear ? `${gap(Math.abs(d))} ${d > 0 ? up : down}` : r.over ? 'No clear change' : '', !clear ? '' : (d > 0) === better ? 'ok-t' : 'late-t');
  };
  const rows = row('Hours asleep', r.asleep, y => dur(y), min, 'more', 'less', true)
    + row('Bedtime', r.bed, y => fromNight(y), min, 'later', 'earlier', false) + row('Habits done', r.habits, pct, d => `${Math.round(d * 100)} points`, 'higher', 'lower', true) + row('Score', r.score, Math.round, Math.round, 'higher', 'lower', true);
  return `<section class="glass card flush">${cardTop('Two-week test', r.over ? start : `Day ${r.day} of 14`, ...info)}
    <button type="button" class="set-row" data-act="test" data-id="${x.id}"><span class="l grow">${esc(x.name)}<small>${r.over ? `finished ${esc(fmtDay(addDays(x.start, 13)))}` : `until ${esc(fmtDay(addDays(x.start, 13)))}`}</small></span><span class="chev">${ICON.right}</span></button>
    ${r.over ? '' : `<div class="bars pad"><div class="hbar" style="--c:var(--accent)"><div class="tr"><span style="width:${(r.day / 14 * 100).toFixed(0)}%"></span></div></div></div>`}
    ${r.over ? verdict(r) || rows : rows || foot('Log your nights and the comparison builds up here.')}
    ${all.length > 1 ? foldRow('tests', 'Earlier tests', all.length - 1) + (V.open.tests ? all.slice(1).map(y => { const z = testStats(y).asleep; return `<button type="button" class="set-row" data-act="test" data-id="${y.id}"><span class="l grow">${esc(y.name)}<small>from ${esc(fmtDay(y.start))}</small></span><b class="val">${z.c?.clear ? `${dur(z.now - z.was, true)} ${z.now > z.was ? 'more' : 'less'} sleep` : 'No clear change'}</b></button>`; }).join('') : '') : ''}</section>`;
}
function testSheet(id) {
  const x = S.tests.find(y => y.id === id), t = today(), on = S.tests.find(y => y.id !== id && addDays(y.start, 13) >= t);
  if (!x && on) { toast('One test at a time, so the result means something'); return; }
  openSheet(`<form id="tform" autocomplete="off"><header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${x ? 'Edit test' : 'Two-week test'}</h3><button class="btn primary" type="submit">${x ? 'Save' : 'Start'}</button></header>
    <div class="sheet-body"><label class="field"><span class="fl">The one thing you will change</span><input type="text" name="name" required maxlength="50" placeholder="e.g. No phone after 22:00" value="${esc(x?.name || '')}"></label>
      <label class="field"><span class="fl">First day</span><input type="date" name="start" required max="${t}" min="${addDays(t, -180)}" value="${x?.start || t}"></label>
      <p class="hint">Keep everything else as normal. It runs for 14 days and is compared with the 14 days before.</p>
      ${x ? '<button type="button" class="btn block danger" data-del>Delete this test</button>' : ''}</div></form>`, root => {
    const f = $('#tform', root), end = msg => { save(); closeSheet(); render(); toast(msg); };
    f.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); if (ev.target.closest('[data-del]') && confirm('Delete this test?')) { S.tests = S.tests.filter(y => y !== x); end('Test deleted'); } });
    f.addEventListener('submit', ev => {
      ev.preventDefault(); const name = f.name.value.trim(), start = f.start.value; if (!name || !start || start > t) return;
      if (x) Object.assign(x, { name, start }); else S.tests.push({ id: uid(), name, start });
      end(x ? 'Saved' : 'Test started');
    });
  });
}

/* ================= catch up ================= */
function catchCard() {
  const l = blankDays(); if (!l.length) return '';
  const n = l.map(d => DOW[dow(d)]);
  return `<section class="glass card flush"><button type="button" class="set-row" data-act="catch-up"><span class="l">Catch up<small>${l.length < 4 ? `nothing filled in for ${n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]}` : `${l.length} days with nothing filled in`}</small></span><span class="chev">${ICON.right}</span></button></section>`;
}
function catchSheet(list = blankDays(), i = 0) {
  const d = list[i]; if (!d) return;
  const hs = S.habits.filter(h => active(h, d) && !isReduce(h) && (isFlex(h) || scheduled(h, d))), cuts = reduces().filter(h => active(h, d)), last = i === list.length - 1;
  const body = () => `<p class="night-of">${esc(fmtLong(d))}</p>
    ${hs.length ? `<div class="group list">${hs.map(h => habitRow(h, d)).join('')}</div>` : ''}${cuts.length ? `<div class="group list">${cuts.map(h => reduceRow(h, d)).join('')}</div>` : ''}
    <p class="hint">Leave a habit blank if it was not done.</p>
    <div class="sheet-foot">${S.sleep[d] ? '' : '<button type="button" class="btn" data-do="sleep">Log sleep</button>'}<button type="button" class="btn" data-do="kind">Kind of day</button><button type="button" class="btn" data-do="off">Day off</button></div>`;
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">${list.length > 1 ? `Day ${i + 1} of ${list.length}` : 'Catch up'}</h3><button type="button" class="btn primary" data-next>${last ? 'Done' : 'Next'}</button></header><div class="sheet-body">${body()}</div>`, root => {
    const draw = () => { $('.sheet-body', root).innerHTML = body(); render(); };
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-next]').onclick = () => {
      if (!S.checks[d] && !S.half[d] && !S.mins[d] && !S.tally[d] && !S.counts[d]) { S.none[d] = 1; save(); }   // looked at, and nothing was done
      render(); if (last) { closeSheet(); toast('All caught up'); } else catchSheet(list, i + 1);
    };
    $('.sheet-body', root).onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.do) return { off: offSheet, sleep: sleepSheet, kind: focusSheet }[b.dataset.do](d);
      const id = b.dataset.id || b.closest('.hrow')?.querySelector('[data-id]').dataset.id, h = S.habits.find(x => x.id === id); if (!h) return;
      if (b.dataset.act === 'late') { putLate(h, d, b.dataset.v === '1'); save(); buzz(8); draw(); return; }
      if (b.dataset.act === 'time') return timeSheet(id, d, () => catchSheet(list, i));
      if (countedOn(h, d)) { if (!['more', 'less'].includes(b.dataset.act)) return; const act = b.dataset.act; step(b); draw(); ($(`[data-id="${id}"][data-act="${act}"]:not(:disabled)`, root) || $(`[data-id="${id}"][data-act="more"]`, root))?.focus({ preventScroll: true }); return; }
      if (isReduce(h)) { if (b.dataset.act !== 'did') return; const v = b.dataset.v === '1'; setDid(h, d, did(h, d) === v ? null : v); } else toggle(h, d);
      buzz(8); draw(); $(`[data-id="${id}"]${b.dataset.v ? `[data-v="${b.dataset.v}"]` : ''}`, root)?.focus({ preventScroll: true });
    };
  });
}

/* the questions on the first page, each with what is behind it */
const ASKS = [['now', 'How was my week?', 'the round-up, goals on track and what to try next'], ['habits', 'What goes with a habit?', 'the days you did it, did it late or missed it'], ['sleep', 'What helps me sleep?', 'bedtime, wake time and hours against the plan'], ['days', 'Which days go best?', 'kinds of day, weekdays, topics and dates'], ['month', 'How is my month?', 'the summary, the table and the pictures']];
function renderInsights() {
  const q = ASKS.find(x => x[0] === V.ins_) || (V.ins_ === 'all' && ['all', 'All insights']), head = `<header class="head"><div>${q ? backBtn('insights', 'Progress') : ''}<h1>${q ? q[1] : 'Progress'}</h1></div></header>`;
  if (!S.habits.length && !Object.keys(S.sleep).length) return head + `<section class="glass card empty"><h2>Nothing to compare yet</h2><p>Tick off habits and log your nights, and what goes together shows up here.</p><button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;
  if (!q) return head + leadCard() + `<section class="glass card flush">${ASKS.map(([v, l, s]) => `<button type="button" class="set-row" data-act="${v === 'month' ? 'goto' : 'view'}" data-k="ins_" data-v="${v}"><span class="l">${l}<small>${s}</small></span><span class="chev">${ICON.right}</span></button>`).join('')}</section>` + testCard() + `<section class="glass card flush"><button type="button" class="set-row" data-act="view" data-k="ins_" data-v="all"><span class="l">All insights<small>every card there is, in one list</small></span><span class="chev">${ICON.right}</span></button></section>`;
  /* what has something to show, then one fold for what is still waiting */
  const part = (list, key) => { const all = list.map(f => f()), wait = all.filter(x => x.wait); return all.map(x => x.html || '').join('') + (wait.length ? `<section class="glass card flush">${foldRow(key, 'Still looking', wait.length)}${V.open[key] || wait.length === all.length ? wait.map(x => `<div class="set-row"><span class="l">${x.title}<small>${x.wait}</small></span></div>`).join('') : ''}</section>` : ''); };
  /* a heading that folds, so a view opens with one group rather than twenty cards */
  const group = (title, key, body, first) => { const k = first ? `shut_${key}` : `show_${key}`, on = first ? !V.open[k] : !!V.open[k]; return `<section class="glass card flush part-card"><button type="button" class="set-row fold" data-act="open" data-k="${k}" aria-expanded="${on}"><h2>${title}</h2><span class="chev">${ICON.right}</span></button></section>${on ? body() : ''}`; };
  const all = V.ins_ === 'all', picked = kindGrid().top.length > 0, VIEW = {
    now: () => roundCard() + trackCard() + quietCard() + checkCard(),
    habits: () => { const time = timePart(part); return (all ? '' : oneHabitCard()) + (time ? group('Time spent', 'time', () => time) : '') + group('Every habit', 'every', () => part(HABIT_CARDS, 'wait')); },
    sleep: () => (all ? group('Your nights', 'nights', () => part(SLEEP_CARDS, 'wait')) : part(SLEEP_CARDS, 'wait')) + group('The next day', 'after', () => part(AFTER_CARDS, 'waitn')) + group('Hashtags', 'tags', () => part(TAG_CARDS, 'waitg') + cycleCard() + drinkCard()) + group('Apple sleep score', 'score', () => scoreCard() + part(SCORE_CARDS, 'waits')),
    days: () => group('Kinds of day', 'kinds', () => part(KIND_CARDS, 'waitk'), !all && picked) + group('Weeks and records', 'weeks', () => part(DAY_CARDS, 'waitd'), !all && !picked) + group('Looking back', 'back', () => part(BACK_CARDS, 'waitb')) + group('Topics', 'going', () => part(TOPIC_CARDS, 'waitt')) + group('Topics together', 'with', () => part(MIX_CARDS, 'waitm')) + group('Dates', 'dates', () => datesCard() + part(DATE_CARDS, 'waitx')),
  };
  return head + (all ? group('Your week', 'week', VIEW.now) + group('One habit', 'onehabit', oneHabitCard) + VIEW.habits() + VIEW.sleep() + VIEW.days() : VIEW[V.ins_]());
}
