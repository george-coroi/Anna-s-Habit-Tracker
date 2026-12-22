/* Insights: what the ticks and the nights say when they are put side by side.
   Loaded before app.js, whose helpers and saved data (S) it reads when the tab is opened. */

/* The gap between the averages of two lists. `clear` means it is bigger than chance would usually make: at least
   2.3 times its standard error, which matters because many habits are compared at once. */
const ENOUGH = 6;
function gap(on, off) {
  if (on.length < ENOUGH || off.length < ENOUGH) return null;
  const spread = a => { const m = avg(a); return sum(a.map(x => (x - m) ** 2)) / (a.length - 1) / a.length; };
  const d = avg(on) - avg(off);
  return { d, clear: Math.abs(d) > 2.3 * Math.sqrt(spread(on) + spread(off)) };
}
const weekendNight = d => dow(d) >= 5;   // the nights that end on a Saturday or Sunday morning

/* Sleep on the nights after a habit was done against the nights after it was due and not done, over 90 days.
   Weekend nights are longer anyway, so each night is measured against its own kind of night first. */
function sleepLinks() {
  const from = addDays(today(), -89), nights = Object.keys(S.sleep).filter(d => d >= from && S.sleep[d].asleep != null);
  const usual = Object.fromEntries([true, false].map(w => { const n = nights.filter(d => weekendNight(d) === w).map(d => S.sleep[d]); return [w, { asleep: avg(n.map(e => e.asleep)), score: avg(n.map(e => e.score)) }]; }));
  const rel = (d, k) => S.sleep[d][k] == null ? null : S.sleep[d][k] - usual[weekendNight(d)][k];
  return S.habits.filter(h => active(h, today())).map(h => {
    const on = [], off = [];
    for (const d of nights) {
      const day = addDays(d, -1); if (!active(h, day)) continue;
      if (isReduce(h)) { const v = did(h, day); if (v != null) (v ? on : off).push(d); continue; }
      if (isOff(day) || !(isFlex(h) || scheduled(h, day))) continue;
      const n = amount(h, day); if (n === 1) on.push(d); else if (!n) off.push(d);
    }
    const pick = (l, k) => l.map(d => rel(d, k)).filter(x => x != null);
    return { h, on: on.length, off: off.length, asleep: gap(pick(on, 'asleep'), pick(off, 'asleep')), score: gap(pick(on, 'score'), pick(off, 'score')) };
  });
}
function linkCard() {
  const all = sleepLinks(), found = all.filter(x => x.asleep?.clear && Math.abs(x.asleep.d) >= 5).sort((p, q) => Math.abs(q.asleep.d) - Math.abs(p.asleep.d));
  const names = l => l.map(x => esc(x.h.name)).join(', '), rest = all.filter(x => x.asleep && !found.includes(x)), early = all.filter(x => !x.asleep);
  return `<section class="glass card flush">${cardTop('Habits and sleep', '', 'ilink', 'Compares the nights after you did something with the nights after you didn’t, over the last 90 days. Weekend nights are compared with weekend nights. A habit is listed only when the gap is bigger than chance would usually make. It shows what happened together, not what caused it.')}
    ${found.map(x => { const s = x.score && Math.round(x.score.d); return `<button type="button" class="set-row" data-act="info" data-id="${x.h.id}">${gdot(hc(x.h))}<span class="l grow">${esc(x.h.name)}<small>${plural(x.on, 'night')} after it, ${x.off} without${s ? `. Score ${Math.abs(s)} ${s > 0 ? 'higher' : 'lower'}` : ''}</small></span><b class="val ${x.asleep.d > 0 ? 'ok-t' : 'late-t'}">${dur(x.asleep.d, true)}<small>${x.asleep.d > 0 ? 'more' : 'less'} sleep</small></b></button>`; }).join('')}
    <p class="small muted foot">${[found.length ? '' : rest.length ? 'Nothing stands out yet.' : '', rest.length ? `No clear link: ${names(rest)}.` : '', early.length ? `Too early to say: ${names(early)}. Each needs ${ENOUGH} nights with it and ${ENOUGH} without.` : ''].filter(Boolean).join(' ') || (all.length ? '' : 'Add a habit to compare it with your sleep.')}</p></section>`;
}

/* ---- the week in one card: this week on a Sunday, otherwise the one that has finished ---- */
const roundWeek = () => dow(today()) === 6 ? weekStart(today()) : addDays(weekStart(today()), -7);
function roundup(a) {
  const b = addDays(a, 6), pa = addDays(a, -7), pb = addDays(a, -1);
  const hs = builds().filter(h => h.freq.type !== 'monthly').map(h => ({ h, now: score(h, a, b), was: score(h, pa, pb) })).filter(x => x.now);
  const total = k => { const v = hs.map(x => x[k]).filter(Boolean), den = sum(v.map(x => x.den)); return den ? sum(v.map(x => x.num)) / den : null; };
  const change = x => x.was ? x.now.pct - x.was.pct : 0;
  const best = hs.filter(x => x.now.pct >= 0.6).sort((p, q) => q.now.pct - p.now.pct || change(q) - change(p) || q.now.den - p.now.den)[0] || null;
  const slip = hs.filter(x => x !== best && x.now.pct < 0.8 && (x.now.pct < 0.5 || change(x) <= -0.2)).sort((p, q) => change(p) - change(q) || p.now.pct - q.now.pct)[0] || null;
  const cuts = reduces().map(h => ({ now: didIn(h, a, b), was: didIn(h, pa, pb) }));
  return { a, b, now: total('now'), was: total('was'), best, slip, sleep: rangeStats(a, b), before: rangeStats(pa, pb),
    cut: { n: sum(cuts.map(x => x.now.n)), now: sum(cuts.map(x => x.now.did)), was: sum(cuts.map(x => x.was.did)), wasN: sum(cuts.map(x => x.was.n)) } };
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
  if (r.slip) {
    const h = r.slip.h, d = hardDay(h, r.b), n = esc(h.name);
    return isFlex(h) ? `Choose the days for “${n}” now, before the week fills up.` : d != null ? `“${n}” is missed most on ${DOW_LONG[d]}s. Pick a time for it on ${DOW_LONG[d]}.` : `Do “${n}” straight after something you already do every day.`;
  }
  if (r.sleep.nights >= 3 && r.sleep.bedOff > S.settings.margin) return `Bedtime was ${dur(r.sleep.bedOff, true)} late on average. Start getting ready that much earlier.`;
  return 'Nothing slipped, so keep the same plan.';
}
const doneOf = x => isFlex(x.h) ? (x.now.done > x.h.freq.n ? `${plural(x.now.done, 'time')}, goal ${x.h.freq.n}` : `${halves(x.now.done)} of ${x.h.freq.n}`) : `${halves(x.now.num)} of ${x.now.den}`;
function roundCard() {
  const r = roundup(roundWeek()), s = r.sleep, title = cardTop('Weekly round-up', `${esc(fmtDay(r.a).slice(4))} to ${esc(fmtDay(r.b).slice(4))}`);
  if (r.now == null && !s.nights) return `<section class="glass card">${title}<p class="small muted" style="margin:0">Nothing was logged in that week. The next round-up is on Sunday.</p></section>`;
  const vs = (x, y, f) => { if (x == null || y == null) return 'no week before to compare'; const t = f(Math.abs(x - y)); return /^0\b/.test(t) ? 'same as the week before' : `${t} ${x > y ? 'more' : 'less'} than the week before`; };
  return `<section class="glass card flush">${title}
    ${r.now == null ? '' : li('Habits done', vs(r.now * 100, r.was == null ? null : r.was * 100, x => `${Math.round(x)} points`), `${Math.round(r.now * 100)}%`)}
    ${r.best ? li('Went well', esc(r.best.h.name), doneOf(r.best), 'ok-t') : ''}
    ${r.slip ? li('Slipped', esc(r.slip.h.name), doneOf(r.slip), 'late-t') : ''}
    ${r.cut.n ? li('Cutting back', r.cut.wasN ? `did it ${plural(r.cut.was, 'time')} the week before` : 'no week before to compare', `Did it ${plural(r.cut.now, 'time')}`) : ''}
    ${s.asleep == null ? '' : li('Average sleep', `${vs(s.asleep, r.before.asleep, x => dur(x, true))}, goals hit ${s.hits} of ${s.goals}`, dur(s.asleep))}
    <div class="tip"><b>Next week</b><p>${nextStep(r)}</p></div></section>`;
}

/* ---- the days of the week, over the last 12 weeks ---- */
function weekdayStats() {
  const t = today(), days = Array.from({ length: 7 }, () => []), nights = { true: [], false: [] };
  for (let i = 0; i < 84; i++) {
    const d = addDays(t, -i), x = i ? dayShare(d) : null;   // today is still going
    if (x != null) days[dow(d)].push(x);
    if (S.sleep[d]) nights[weekendNight(d)].push(S.sleep[d]);
  }
  const side = l => ({ n: l.length, bed: avg(l.filter(e => e.aBed).map(e => nightMin(e.aBed))), wake: avg(l.filter(e => e.aWake).map(e => tmin(e.aWake))), asleep: avg(l.map(e => e.asleep)) });
  return { days: days.map(l => ({ n: l.length, p: avg(l) })), week: side(nights.false), end: side(nights.true) };
}
function weekdayCard() {
  const w = weekdayStats(), full = w.days.every(x => x.n >= 3), ranked = w.days.map((x, i) => ({ ...x, i })).sort((p, q) => q.p - p.p), hi = ranked[0], lo = ranked[6];
  const W = 340, H = 128, base = H - 20, cw = W / 7, bw = 28;
  const bars = w.days.map((x, i) => { const cx = i * cw + cw / 2, h = x.p == null ? 0 : Math.max(3, x.p * (base - 22)); return `${x.p == null ? `<circle cx="${cx}" cy="${base - 4}" r="2" fill="var(--text-3)"/>` : `<rect x="${cx - bw / 2}" y="${base - h}" width="${bw}" height="${h}" rx="7" fill="var(--accent)"/><text class="bv" x="${cx}" y="${base - h - 6}" font-size="11" text-anchor="middle">${Math.round(x.p * 100)}%</text>`}<text x="${cx}" y="${H - 4}" font-size="11" text-anchor="middle">${DOW[i]}</text>`; }).join('');
  const say = !full ? 'A best and worst day show once each day has come round three times.' : hi.p - lo.p < 0.1 ? 'Your days are all much the same.' : `${DOW_LONG[hi.i]} goes best. ${DOW_LONG[lo.i]} is the hardest, ${Math.round((hi.p - lo.p) * 100)} points lower.`;
  const row = (name, k, f, up, down) => { const x = w.week[k], y = w.end[k]; if (x == null || y == null) return ''; const d = Math.round(y - x); return li(name, `${f(x)} in the week, ${f(y)} at weekends`, Math.abs(d) < 1 ? 'The same' : `${dur(d, true)} ${d > 0 ? up : down}`); };
  const sleep = w.week.n >= 3 && w.end.n >= 3 ? row('Bedtime', 'bed', fromNight, 'later', 'earlier') + row('Wake time', 'wake', tstr, 'later', 'earlier') + row('Hours asleep', 'asleep', x => dur(x), 'more', 'less') : '';
  return `<section class="glass card flush">${cardTop('Weekdays and weekends', '', 'iweek', 'The share of habits done on each day of the week, over the last 12 weeks. Days off are left out. Weekend nights are Friday and Saturday night.')}
    ${w.days.some(x => x.n) ? `<div class="chart pad"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of habits done: ${w.days.map((x, i) => `${DOW_LONG[i]} ${x.p == null ? 'none yet' : Math.round(x.p * 100) + '%'}`).join(', ')}">${bars}</svg></div><p class="small muted foot">${say}</p>` : '<p class="small muted foot">Tick off some habits and the days of the week are compared here.</p>'}${sleep}</section>`;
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
      for (let i = 0; i < (wk ? 4 : 2); i++) { [p, q] = period(h, addDays(p, -1)); if (p >= h.start && !offIn(p, q)) spans.push(countIn(h, p, q)); }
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
  const { seen, list } = checkIns();
  return `<section class="glass card flush">${cardTop('Goal check-in', '', 'icheck', 'Looks at the last four weeks, or two months for monthly habits. A goal hit nearly every time could be harder, and one missed most of the time could be easier. Tap one to change it.')}
    ${list.map(x => `<button type="button" class="set-row" ${x.h ? `data-act="edit-habit" data-id="${x.h.id}"` : 'data-act="goals"'}>${gdot(x.h ? hc(x.h) : 'var(--bed)')}<span class="l grow">${x.h ? esc(x.h.name) : 'Bedtime'}<small>${x.why} ${x.tip}</small></span><span class="trend ${x.up ? 'down' : ''}">${x.up ? 'Harder' : 'Easier'}</span></button>`).join('')}
    ${list.length ? '' : `<p class="small muted foot">${seen ? 'Your goals look about right. None are hit nearly every time or missed most of the time.' : 'This needs about four weeks of ticks.'}</p>`}</section>`;
}

function renderInsights() {
  const head = '<header class="head"><div><h1>Insights</h1></div></header>';
  if (!S.habits.length && !Object.keys(S.sleep).length) return head + `<section class="glass card empty"><h2>Nothing to compare yet</h2><p>Tick off habits and log your nights, and what goes together shows up here.</p><button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;
  return head + roundCard() + linkCard() + weekdayCard() + checkCard();
}
