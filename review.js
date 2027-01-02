/* Focuses for a month, and the short review at the end of one that picks the next month's.
   S.focus, by month ('2026-12'): list (up to three focuses), felt (how each one was, by its id) and seen (reviewed or
   skipped). A focus is { id, t, n } with n its target and t what it counts: habit, cut, topic, bed, hours, kind or own.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */

const monthKey = d => d.slice(0, 7);
const nextMonth = a => addDays(monthEnd(a), 1);
const lastMonth = a => monthStart(addDays(a, -1));
const monthName = a => MONTHS[Number(a.slice(5, 7)) - 1];
const focusList = a => S.focus[monthKey(a)]?.list || [];
const setMonth = (a, v) => { S.focus[monthKey(a)] = { ...S.focus[monthKey(a)], ...v }; save(); };

/* how many times a habit is asked for in a month, without its days off */
function askedFor(h, a) {
  const b = monthEnd(a), n = monthDays(a).filter(d => active(h, d) && !isOff(d)).length; if (h.maybe) return n;
  if (isFlex(h)) return Math.max(1, Math.round(freqAt(h, b).n * (h.freq.type === 'weekly' ? n / 7 : 1)));
  let k = 0; for (const d of monthDays(a)) if (active(h, d) && scheduled(h, d) && !isOff(d)) k++;
  return k;
}
const goalFor = (h, a) => { const n = askedFor(h, a); return Math.max(1, h.maybe ? Math.min(n, 8) : isFlex(h) ? n : Math.round(n * S.settings.goodDay / 100)); };
/* one focus in its month: how far it got, where it is heading, and whether it was met (2), nearly (1) or not yet (0) */
function focusStat(x, a) {
  const t = today(), b = monthEnd(a), end = b < t ? b : t, h = x.h && S.habits.find(y => y.id === x.h); if ((x.t === 'habit' || x.t === 'cut') && !h) return null;
  const days = end < a ? [] : monthDays(a).filter(d => d <= end), nights = days.map(d => S.sleep[d]).filter(Boolean), over = b < t, n = x.n;
  if (x.t === 'own') return { name: x.name, own: true, done: 0, n: 0, state: x.state ?? null, fig: x.state == null ? '' : MET[x.state], colour: 'var(--accent)' };
  const [name, done, colour] = {
    habit: () => [h.name, countIn(h, a, end), hc(h)], cut: () => [h.name, didIn(h, a, end).did, hc(h)],
    topic: () => [x.topic, days.filter(d => S.habits.some(y => y.topic === x.topic && !isReduce(y) && amount(y, d))).length, topicColour(x.topic)],
    bed: () => [`Asleep by ${x.at}`, nights.filter(e => e.aBed && nightMin(e.aBed) <= nightMin(x.at)).length, 'var(--bed)'],
    hours: () => [`${dur(S.settings.goalHours)} asleep`, nights.filter(e => calc(e).onHours).length, 'var(--hours)'],
    kind: () => [x.k, days.filter(d => kindsOf(d).includes(x.k)).length, kindColour(x.k)],
  }[x.t]();
  const heading = over || days.length < 4 ? null : Math.round(done / days.length * dim(a));
  const state = x.t === 'cut' ? (done <= n ? 2 : done <= n * 1.3 + 1 ? 1 : 0) : done >= n ? 2 : done >= n * 0.7 ? 1 : 0;
  return { name, done, n, colour, end: heading, over, state, fig: x.t === 'cut' ? `${done}, limit ${n}` : h ? `${much(h, done)} of ${much(h, n)}` : `${halves(done)} of ${n}` };
}
/* a focus's target in words: 20 days, or 40h for a habit with a weekly total */
const aimOf = x => { const h = x.t === 'habit' && S.habits.find(y => y.id === x.h); return h && h.freq.total ? much(h, x.n) : `${x.n} ${unitOf(x)}`; };
const MET = ['Not yet', 'Nearly', 'Met'];
const unitOf = x => ({ habit: 'times', cut: 'days at most', topic: 'days', bed: 'nights', hours: 'nights', kind: 'days' })[x.t] || '';
/* the flag on a habit in Today: its own focus, or its topic's */
function focusNote(h, d) {
  const l = focusList(d); if (!l.length) return '';
  const x = l.find(y => y.h === h.id) || l.find(y => y.t === 'topic' && y.topic === h.topic), s = x && focusStat(x, monthStart(d));
  return s ? `${monthName(d)} focus${x.t === 'topic' ? `: ${x.topic}` : ''}, ${s.fig}` : '';
}
const stateDot = k => k == null ? '' : `<i class="met m${k}" aria-hidden="true">${k === 2 ? ICON.check : ''}</i>`;
/* the month's focuses in Month, Summary, with the way in to the review */
function focusRows(a) {
  const t = today(), l = focusList(a).map(x => ({ x, s: focusStat(x, a) })).filter(y => y.s), now = a === monthStart(t), over = monthEnd(a) <= t, chev = `<span class="chev">${ICON.right}</span>`;
  const rows = l.map(({ x, s }) => `<div class="set-row">${over && !s.own ? stateDot(s.state) : FLAG}<span class="l grow">${esc(s.name)}${x.t === 'own' ? '' : `<small>${over ? MET[s.state] : x.t === 'cut' ? `${x.n} days at most` : `goal ${aimOf(x)}`}</small>`}</span><b class="val">${esc(s.fig)}</b></div>`).join('');
  const choose = now ? `<button type="button" class="set-row" data-act="focuses" data-m="${monthKey(a)}"><span class="l">${l.length ? 'Change the focuses' : `Choose focuses for ${monthName(a)}`}<small>${l.length ? 'up to three' : 'up to three things that matter most this month'}</small></span>${chev}</button>` : '';
  const review = over && a >= monthStart(firstDay()) ? `<button type="button" class="set-row" data-act="review" data-m="${monthKey(a)}"><span class="l">Review of ${monthName(a)}<small>four short steps</small></span>${chev}</button>` : '';
  return rows || choose || review ? `<section class="glass card flush">${cardTop(`${monthName(a)}’s focuses`)}${rows}${choose}${review}</section>` : '';
}
/* Pictures, Focuses: a row for each month */
function focusMonths() {
  const l = Object.keys(S.focus).filter(k => S.focus[k].list?.length && k <= monthKey(today())).sort().reverse(), title = 'Focuses, month by month';
  if (!l.length) return chartCard(title, foot('Each month’s focuses and whether they were met build up here. Choose the first ones in Summary.'));
  return chartCard(title, l.slice(0, V.open.fm ? 99 : 6).map(k => { const a = `${k}-01`, over = monthEnd(a) < today(); return `<div class="ladder"><b>${monthName(a).slice(0, 3)}</b><div>${S.focus[k].list.map(x => focusStat(x, a)).filter(Boolean).map(s => `<span>${s.state == null ? FLAG : stateDot(s.state)}<em>${esc(s.name)}</em><i>${esc(s.fig)}</i></span>`).join('')}</div>${over ? '' : '<small>so far</small>'}</div>`; }).join('') + `<div class="chart-key pad"><span>${stateDot(2)}Met</span><span>${stateDot(1)}Nearly</span><span>${stateDot(0)}Not yet</span></div>`);
}

/* ================= what happened in the month ================= */
/* rows of [title, note, figure], the clearest first */
const monthFacts = a => once(`facts${a}`, () => {
  const t = today(), b = monthEnd(a) < t ? monthEnd(a) : t, pa = lastMonth(a), span = dayDiff(a, b), pb = addDays(pa, Math.min(span, dim(pa) - 1)), was = inUse(pa, pb, 0.4), well = [], better = [], hard = strain(a, b);
  const by = topics().length ? topics().map(x => ({ name: x.t, now: topicTotal(x.hs, a, b), was: was && topicTotal(x.hs, pa, pb) })) : builds().map(h => ({ name: h.name, now: score(h, a, b), was: was && score(h, pa, pb) })).map(x => ({ ...x, now: x.now && { p: x.now.pct, num: x.now.num, den: x.now.den }, was: x.was && { p: x.was.pct, num: x.was.num, den: x.was.den } }));
  const moved = by.filter(x => x.now?.den >= 4 && x.was?.den >= 4).map(x => ({ ...x, d: x.now.p - x.was.p })).sort((x, y) => y.d - x.d);
  for (const x of moved.filter(x => x.d >= 0.08).slice(0, 2)) well.push([x.name, `${pct(x.was.p)} the month before`, `Up ${points(x.d)}`]);
  const days = monthDays(a).filter(d => d <= b && d < t || d === b), full = days.filter(goodOn).length;
  if (full) well.push(['Good days', goalSay(a, b), `${full}`]);
  const s = rangeStats(a, b), p = rangeStats(pa, pb), sl = s.asleep != null && p.asleep != null && s.nights >= 10 && p.nights >= 10 ? Math.round(s.asleep - p.asleep) : 0;
  if (sl >= 10) well.push(['Sleep', `${dur(s.asleep)} on average`, `${dur(sl, true)} more`]);
  for (const h of reduces()) { const n = didIn(h, a, b), q = didIn(h, pa, pb); if (n.n >= 10 && q.n >= 10 && q.did - n.did >= 3) well.push([h.name, `${days_(q.did)} the month before`, `${halves(q.did - n.did)} fewer`]); }
  const top = key => Object.entries(countWords(key, a, b)).filter(([, n]) => n > 1).sort((x, y) => y[1] - x[1]);
  for (const [w, n] of top('well').slice(0, 2)) well.push([w, 'your own words', plural(n, 'day')]);
  for (const [w, n] of top('better').slice(0, 2)) { const x = behindWords().find(y => y.w === w); better.push([w, x ? `mostly ${x.best.say}` : 'your own words', plural(n, 'day')]); }
  for (const x of by.filter(x => x.now?.den >= 4 && x.now.p < 0.6).sort((x, y) => x.now.p - y.now.p).slice(0, 1)) better.push([x.name, 'least done', pct(x.now.p)]);
  for (const x of moved.filter(x => x.d <= -0.1 && x.now.num < x.was.num && !better.some(y => y[0] === x.name)).reverse().slice(0, 1)) better.push([x.name, `${pct(x.was.p)} the month before`, `Down ${points(x.d)}`]);
  if (s.nights >= 10 && s.onBed / s.nights < 0.6) better.push(['Bedtime', s.bedOff > 5 ? `${dur(s.bedOff, true)} late on average` : 'hit or miss', `${s.onBed} of ${s.nights}`]);
  if (sl <= -10) better.push(['Sleep', `${dur(s.asleep)} on average`, `${dur(sl, true)} less`]);
  const left = top('missed')[0]; if (left) better.push([left[0], 'missed most, in your words', plural(left[1], 'day')]);
  return { well: well.slice(0, 4), better: better.slice(0, 4), s, full, hard, days: days.length };
});

/* ================= ideas ================= */
/* change how often a habit is due from today on; the days before keep the schedule they had */
function changeFreq(h, freq) {
  const t = today(), was = JSON.stringify({ f: h.freq, w: h.was });
  if (h.start < t) { const y = addDays(t, -1); if (!h.was?.some(w => w.to === y)) h.was = [...(h.was || []), { to: y, freq: h.freq }]; }
  h.freq = freq;
  return () => { const x = JSON.parse(was), y = S.habits.find(z => z.id === h.id); if (!y) return; y.freq = x.f; if (x.w) y.was = x.w; else delete y.was; };
}
const dayNames = l => { const n = [...l].sort((a, b) => a - b).map(i => DOW[i]); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0] || ''; };
/* Suggestions for the month after `a`, each with its reason. Days near an exam, a trip or an illness are left out, and
   nothing gets harder when there is one of those in the month to come. */
function ideasFor(a) {
  const t = today(), b = monthEnd(a) < t ? monthEnd(a) : t, days = monthDays(a).filter(d => d <= b && !isOff(d) && !(touched()[d] && HARD.includes(typeOf(touched()[d].x)))), m = nextMonth(a), busy = strain(m, monthEnd(m)), out = [], seen = new Set(focusList(m).map(focusKey));
  const back = [], inM = `in ${monthName(a)}`; for (let d = b, i = 0; i < 56; i++, d = addDays(d, -1)) if (d < t && !isOff(d) && !(touched()[d] && HARD.includes(typeOf(touched()[d].x)))) back.push(d);
  const rate = weekdayStats().days.map(x => x.n >= 3 ? x.p : 0), habit = (h, title, why, freq) => { for (const k of ['time', 'count']) if (h.freq[k]) freq = { ...freq, [k]: h.freq[k] }; out.push({ id: `${h.id}-${JSON.stringify(freq)}`, title, why, h, freq }); };
  if (days.length >= 10) for (const h of builds()) {
    if (!active(h, t) || h.start > a || h.was?.some(w => w.to >= addDays(a, 7))) continue;   // changed lately: give it a month first
    const f = h.freq, n = h.name;
    if (f.type === 'weekly') {
      const wk = []; for (let [p, r] = period(h, a); r <= b; [p, r] = period(h, addDays(r, 1))) if (p >= a && !offIn(p, r, h)) wk.push(countIn(h, p, r)); if (wk.length < 3) continue;
      const hit = wk.filter(x => x >= f.n - 1e-6).length, times = k => k === 1 ? 'once a week' : `${k} times a week`;
      if (f.total) {   // a weekly total moves by the hour
        const to = hit === wk.length && !busy.n ? f.total + 60 : hit <= 1 ? Math.max(60, Math.round(avg(wk) * f.total / 7 / 60) * 60) : 0;
        if (to && to !== f.total && (to > f.total) === (hit === wk.length)) habit(h, `${n} ${dur(to)} a week`, `${dur(f.total)} was met in ${hit} of ${wk.length} weeks`, { type: 'weekly', n: 7, total: to });
        continue;
      }
      if (hit === wk.length && f.n < 6 && !busy.n) habit(h, `${n} ${times(f.n + 1)}`, `hit in all ${wk.length} full weeks`, { type: 'weekly', n: f.n + 1 });
      else if (f.n > 1 && hit <= 1) { const k = clamp(Math.round(avg(wk)), 1, f.n - 1); habit(h, `${n} ${times(k)}`, `${times(f.n)} was hit in ${hit} of ${wk.length} weeks`, { type: 'weekly', n: k }); }
      continue;
    }
    if (f.type === 'monthly') continue;
    if (h.maybe) continue;
    const due = days.filter(d => d < t && active(h, d) && scheduled(h, d)), done = sum(due.map(d => amount(h, d))); if (due.length < 4) continue;
    const p = done / due.length, on = Array.from({ length: 7 }, (_, w) => back.filter(d => dow(d) === w && active(h, d) && scheduled(h, d))).map(l => ({ n: l.length, p: l.length ? avg(l.map(d => amount(h, d))) : null }));
    if (f.type === 'days' && f.days.length < 7) {
      const worst = [...f.days].filter(w => on[w].n >= 3).sort((x, y) => on[x].p - on[y].p)[0], rest = f.days.filter(w => w !== worst && on[w].n >= 3), free = [0, 1, 2, 3, 4, 5, 6].filter(w => !f.days.includes(w)).sort((x, y) => rate[y] - rate[x])[0];
      if (worst != null && on[worst].p <= 0.45 && rest.length && avg(rest.map(w => on[w].p)) >= on[worst].p + 0.25) { habit(h, `Move ${n} from ${DOW_LONG[worst]} to ${DOW_LONG[free]}`, `missed on ${on[worst].n - Math.round(on[worst].p * on[worst].n)} of ${on[worst].n} ${DOW_LONG[worst]}s`, { type: 'days', days: [...f.days.filter(w => w !== worst), free].sort() }); continue; }
    }
    if (p < 0.5) {
      if (f.type === 'interval') habit(h, `${n} every ${f.every + 1} days`, `done ${halves(done)} of ${due.length} times`, { type: 'interval', every: f.every + 1 });
      else { const have = f.type === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : f.days, k = clamp(Math.round(p * have.length) + 1, 1, have.length - 1); if (k >= 1 && have.length > 1) { const best = [...have].sort((x, y) => (on[y].p ?? 0) - (on[x].p ?? 0)).slice(0, k).sort(); habit(h, `${n} on ${best.length === 1 ? `${DOW_LONG[best[0]]}s` : dayNames(best)} only`, `done ${halves(done)} of ${due.length} times${best.some(w => on[w].p > p) ? ', best on those days' : ''}`, { type: 'days', days: best }); } }
    } else if (p >= 0.95 && !busy.n) {
      if (f.type === 'interval') habit(h, `${n} ${f.every === 2 ? 'every day' : f.every === 3 ? 'every other day' : `every ${f.every - 1} days`}`, `done ${halves(done)} of ${due.length} times`, f.every === 2 ? { type: 'daily' } : { type: 'interval', every: f.every - 1 });
      else if (f.type === 'days' && f.days.length < 6) { const add = [0, 1, 2, 3, 4, 5, 6].filter(w => !f.days.includes(w)).sort((x, y) => rate[y] - rate[x])[0]; habit(h, `${n} on ${DOW_LONG[add]}s as well`, `done ${halves(done)} of ${due.length} times`, { type: 'days', days: [...f.days, add].sort() }); }
    }
  }
  const change = out.splice(0).slice(0, 3), s = rangeStats(a, b), focus = (x, title, why) => { if (!seen.has(focusKey(x))) out.push({ id: focusKey(x), title, why, focus: x }); }, scale = n => clamp(n, 2, dim(m) - 2);
  const bed = S.settings.goalBed, by = s.rows.filter(r => r.e.aBed), hit = by.filter(r => nightMin(r.e.aBed) <= nightMin(bed)).length;
  if (by.length >= 10 && hit / by.length < 0.6) { const n = scale(Math.round(hit / by.length * dim(m)) + 4); focus({ t: 'bed', at: bed, n }, `Asleep by ${bed} on ${n} nights`, `${hit} of ${by.length} nights ${inM}`); }
  else if (s.nights >= 10 && s.onHours / s.nights < 0.6) { const n = scale(Math.round(s.onHours / s.nights * dim(m)) + 4); focus({ t: 'hours', n }, `${dur(S.settings.goalHours, true)} asleep on ${n} nights`, `${s.onHours} of ${s.nights} nights ${inM}`); }
  const low = topics().map(x => ({ t: x.t, n: days.filter(d => x.hs.some(h => amount(h, d))).length, p: topicTotal(x.hs, a, b) })).filter(x => x.p?.den >= 3 && x.p.p < 0.75 && x.n < days.length * 0.6).sort((x, y) => x.p.p - y.p.p)[0];
  if (low) focus({ t: 'topic', topic: low.t, n: scale(low.n + 2) }, `Something from ${low.t} on ${scale(low.n + 2)} days`, `${plural(low.n, 'day')} ${inM}, your least done topic`);
  const cut = reduces().filter(h => active(h, t)).map(h => ({ h, n: didIn(h, a, b).did })).filter(x => x.n >= 5).sort((x, y) => y.n - x.n)[0];
  if (cut) { const n = Math.max(1, Math.round(cut.n * 0.75)); focus({ t: 'cut', h: cut.h.id, n }, `${cut.h.name} on ${n} days at most`, `${days_(cut.n)} ${inM}`); }
  const filled = days.filter(d => kindsOf(d).length).length, rest = days.filter(d => kindsOf(d).includes('Rest day')).length;
  if (filled >= 12 && rest < 4) focus({ t: 'kind', k: 'Rest day', n: 4 }, 'Keep 4 rest days', rest ? `${rest} ${inM}` : `none picked ${inM}`);
  return { list: [...change, ...out.slice(0, 6 - change.length)], busy, few: days.length < 10 };
}
const focusKey = x => [x.t, x.h, x.topic, x.t === 'bed' ? x.at : '', x.k, x.name].filter(Boolean).join('-');

/* ================= the review ================= */
/* the month waiting to be looked back on: from its last day until it is done or skipped, or ten days have gone */
function reviewDue() {
  const t = today(), a = t === monthEnd(t) ? monthStart(t) : Number(t.slice(8)) <= 10 ? lastMonth(monthStart(t)) : null;
  if (!a || S.focus[monthKey(a)]?.seen) return null;
  return monthDays(a).filter(d => filledIn(d) || S.sleep[d]).length >= 10 ? a : null;
}
const reviewRow = () => { const a = reviewDue(); return a ? `<section class="glass card flush"><button type="button" class="set-row" data-act="review" data-m="${monthKey(a)}">${FLAG}<span class="l grow">${monthName(a)} review<small>four short steps, then ${monthName(nextMonth(a))}’s focuses</small></span><span class="chev">${ICON.right}</span></button></section>` : ''; };
const FELT = [['easy', 'Easy'], ['right', 'About right'], ['much', 'Too much']], DO = [['keep', 'Keep it'], ['harder', 'Harder'], ['easier', 'Easier'], ['stop', 'Leave it']];
const shift = (x, way, a) => { const cut = x.t === 'cut', up = way === 'harder' ? !cut : cut, d = Math.max(1, Math.round((x.n || 0) * 0.2)), most = x.t === 'habit' ? askedFor(S.habits.find(h => h.id === x.h), a) : dim(a); return way === 'keep' || !x.n ? x.n : clamp(x.n + (up ? d : -d), 1, most); };
function reviewSheet(key) {
  const a = `${key}-01`, m = nextMonth(a), facts = monthFacts(a), had = focusList(a).filter(x => focusStat(x, a)), felt = { ...S.focus[key]?.felt }, todo = {}, added = {}, undo = {};
  let step = 0, list = focusList(m).map(x => ({ ...x }));
  const ideas = ideasFor(a), rows = l => `<div class="group list">${l.map(([n, w, v]) => li(esc(n), esc(w), esc(v))).join('')}</div>`, none = '<p class="hint">Nothing stood out.</p>', part = (t, l) => `<p class="pickset"><span class="fl">${t}</span></p>${l.length ? rows(l) : none}`;
  const say = facts.hard.n >= 7 ? `<p class="hint">${esc(facts.hard.name)} affected ${plural(facts.hard.n, 'day')} of it, so take the numbers lightly.</p>` : '';
  const well = () => part('Went well', facts.well), better = () => part('Could be better', facts.better) + say;
  const check = () => had.map(x => { const s = focusStat(x, a), f = felt[x.id], w = todo[x.id]; return `<div class="group"><div class="focus-top">${s.own ? '' : stateDot(s.state)}<b>${esc(s.name)}</b><span>${s.own ? '' : `${esc(s.fig)}, ${MET[s.state].toLowerCase()}`}</span></div>
      ${s.own ? `<div class="seg kind">${[2, 1, 0].map(v => `<button type="button" data-met="${x.id}" data-v="${v}" aria-pressed="${s.state === v}">${MET[v]}</button>`).join('')}</div>` : ''}
      <span class="fl">How did it feel?</span><div class="seg kind">${FELT.map(([v, l]) => `<button type="button" data-felt="${x.id}" data-v="${v}" aria-pressed="${f === v}">${l}</button>`).join('')}</div>
      ${f ? `<span class="fl">For ${monthName(m)}</span><div class="seg kind">${DO.filter(([v]) => !s.own || v === 'keep' || v === 'stop').map(([v, l]) => `<button type="button" data-todo="${x.id}" data-v="${v}" aria-pressed="${w === v}">${l}</button>`).join('')}</div>${w && w !== 'stop' && !s.own ? `<p class="hint">${aimOf({ ...x, n: shift(x, w, m) })}</p>` : ''}` : ''}</div>`; }).join('');
  const think = () => `${ideas.busy.n ? `<p class="hint" style="margin:0 4px 12px">${esc(ideas.busy.name)} ${ideas.busy.n > 20 ? 'affects most of' : `affects ${plural(ideas.busy.n, 'day')} of`} ${monthName(m)}, so nothing here gets harder.</p>` : ''}${ideas.list.length ? `<div class="group list">${ideas.list.map((x, i) => `<div class="set-row"><span class="l grow">${esc(x.title)}<small>${esc(x.why)}</small></span><button type="button" class="btn sm" data-idea="${i}" aria-pressed="${!!added[x.id]}">${added[x.id] ? 'Added' : 'Add'}</button></div>`).join('')}</div>` : `<p class="hint">${ideas.few ? 'Too much of the month was affected by something else to suggest changes.' : 'Nothing to change. Your goals look about right.'}</p>`}<p class="hint">Adding one to a habit changes its days from today. The days before keep their old goal.</p>`;
  const STEPS = had.length ? [[`${monthName(a)}’s focuses`, check], ['Looking back', () => well() + better()], ['Ideas', think], [`Focuses for ${monthName(m)}`, pick]] : [['What went well', () => well()], ['What could be better', () => better()], ['Ideas', think], [`Focuses for ${monthName(m)}`, pick]];
  function pick() { return focusEditor(list, m); }
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-back></button><h3 id="sheet-title">${monthName(a)}</h3><button type="button" class="btn primary" data-next></button></header><div class="sheet-body"></div>`, root => {
    const box = $('.sheet-body', root), back = $('[data-back]', root), next = $('[data-next]', root);
    const draw = () => { box.innerHTML = `<div class="steps" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div><p class="night-of">${esc(STEPS[step][0])}<small>${step + 1} of 4</small></p>${STEPS[step][1]()}${step ? '' : '<button type="button" class="btn block plain" data-skip>Skip this month</button>'}`; back.textContent = step ? 'Back' : 'Close'; next.textContent = step === 3 ? 'Done' : 'Next'; };
    const put = x => { if (list.some(y => focusKey(y) === focusKey(x))) return true; if (list.length >= 3) { toast('Three focuses at most. Take one off first'); return false; } list.push({ id: uid(), ...x }); return true; };
    draw();
    back.onclick = () => { if (!step) return closeSheet(); step--; draw(); sheet.scrollTop = 0; };
    next.onclick = () => {
      if (step < 3) { step++; draw(); sheet.scrollTop = 0; return; }
      setMonth(a, { felt, seen: 1 }); setMonth(m, { list }); closeSheet(); render(); toast(list.length ? `${plural(list.length, 'focus').replace('focuss', 'focuses')} for ${monthName(m)}` : 'Review done');
    };
    box.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return; const s = b.dataset;
      if ('skip' in s) { setMonth(a, { seen: 1 }); closeSheet(); render(); return; }
      if (s.met) { const x = focusList(a).find(y => y.id === s.met); x.state = +s.v; save(); }
      if (s.felt) { felt[s.felt] = s.v; const x = had.find(y => y.id === s.felt), k = focusStat(x, a).state; todo[s.felt] = x.t === 'own' ? 'keep' : s.v === 'easy' ? (k === 2 ? 'harder' : 'keep') : s.v === 'much' ? 'easier' : 'keep'; }
      if (s.todo) todo[s.todo] = s.v;
      if (s.felt || s.todo) { const x = had.find(y => y.id === (s.felt || s.todo)), w = todo[x.id], i = list.findIndex(y => focusKey(y) === focusKey(x)); if (i >= 0) list.splice(i, 1); if (w !== 'stop') { const { id, state, ...rest } = x; if (!put({ ...rest, n: shift(x, w, m) })) todo[x.id] = 'stop'; } }
      if (s.idea) {
        const x = ideas.list[s.idea];
        if (added[x.id]) { if (x.focus) list = list.filter(y => focusKey(y) !== focusKey(x.focus)); else { undo[x.id](); save(); render(); } added[x.id] = false; }
        else if (x.focus) added[x.id] = put(x.focus);
        else { const h = S.habits.find(y => y.id === x.h.id); if (h) { undo[x.id] = changeFreq(h, x.freq); added[x.id] = true; save(); render(); } }
      }
      if (focusTap(b, list, m)) buzz(4); else if (s.pickf || s.addown != null) buzz(8);
      draw(); if (s.v) $(`[data-${s.met ? 'met' : s.felt ? 'felt' : 'todo'}="${s.met || s.felt || s.todo}"][data-v="${s.v}"]`, box)?.focus({ preventScroll: true });
    };
    box.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.matches('[data-own]')) { ev.preventDefault(); $('[data-addown]', box).click(); } };
  });
}
/* the chosen focuses with their targets, then what else there is to choose from. Shared by the review and Month */
function focusEditor(list, m) {
  const has = x => list.some(y => focusKey(y) === focusKey(x)), g = S.settings, all = focusChoices(m).filter(x => !has(x)), show = V.open.fmore ? all : all.slice(0, 8), name = x => x.t === 'bed' ? `Asleep by ${x.at}` : x.t === 'hours' ? `${dur(g.goalHours)} asleep` : x.t === 'cut' ? `Less ${S.habits.find(h => h.id === x.h).name}` : x.h ? S.habits.find(h => h.id === x.h).name : x.topic ? `${x.topic} (topic)` : x.k || x.name;
  return `${list.length ? `<div class="group list">${list.map((x, i) => `<div class="set-row focus-row"><span class="l grow">${esc(name(x))}<small>${x.t === 'own' ? 'you say whether it was met' : aimOf(x)}</small></span>${x.t === 'own' ? '' : `<span class="stepper"><button type="button" data-n="${i}" data-by="-1" aria-label="Fewer">−</button><button type="button" data-n="${i}" data-by="1" aria-label="More">+</button></span>`}<button type="button" class="ibtn x" data-drop="${i}" aria-label="Take off ${esc(name(x))}">${ICON.cross}</button></div>`).join('')}</div>` : `<p class="hint" style="margin:0 4px 12px">Up to three things that matter most in ${monthName(m)}. One is enough.</p>`}
    ${list.length < 3 ? `<div class="pickset"><span class="fl">Choose from</span><div class="tags pick">${show.map(x => `<button type="button" data-pickf="${esc(focusKey(x))}">${esc(name(x))}</button>`).join('')}${all.length > show.length ? '<button type="button" class="more" data-moref>More</button>' : ''}</div><div class="tag-add"><input type="text" data-own maxlength="40" placeholder="Something else, in your own words" aria-label="Something else, in your own words" enterkeyhint="done"><button type="button" class="btn" data-addown>Add</button></div></div>` : '<p class="hint">That is three. Fewer focuses are easier to keep.</p>'}`;
}
/* habits that run at some point in a month, so one that is paused or yet to start can still be chosen for later */
const onIn = (h, m) => monthDays(m).some(d => active(h, d));
const focusChoices = m => [...builds().filter(h => onIn(h, m)).map(h => ({ t: 'habit', h: h.id, n: goalFor(h, m) })), { t: 'bed', at: S.settings.goalBed, n: Math.round(dim(m) / 2) }, { t: 'hours', n: Math.round(dim(m) / 2) }, ...allTopics().filter(t => builds().some(h => h.topic === t && onIn(h, m))).map(t => ({ t: 'topic', topic: t, n: 8 })), ...reduces().filter(h => onIn(h, m)).map(h => ({ t: 'cut', h: h.id, n: 8 })), ...['Rest day', 'Friends', 'Time alone', 'Outdoors', 'Creative'].map(k => ({ t: 'kind', k, n: 4 }))];
/* a tap in the editor; gives back true when it was one */
function focusTap(b, list, m) {
  const s = b.dataset;
  if (s.by) { const x = list[s.n]; x.n = clamp(x.n + +s.by, 1, x.t === 'habit' ? Math.max(askedFor(S.habits.find(h => h.id === x.h), m), 1) : dim(m)); return true; }
  if (s.drop) { list.splice(+s.drop, 1); return true; }
  if ('moref' in s) { V.open.fmore = true; return true; }
  if (s.pickf) { const x = focusChoices(m).find(y => focusKey(y) === s.pickf); if (x && list.length < 3) list.push({ id: uid(), ...x }); return true; }
  if ('addown' in s) { const v = $('[data-own]', sheet).value.trim(); if (v && list.length < 3) list.push({ id: uid(), t: 'own', name: v }); return true; }
  return false;
}
/* choosing or changing this month's focuses without the review */
function focusPick(key) {
  const m = `${key}-01`, list = focusList(m).map(x => ({ ...x }));
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${monthName(m)}’s focuses</h3><button type="button" class="btn primary" data-save>Save</button></header><div class="sheet-body"></div>`, root => {
    const box = $('.sheet-body', root), draw = () => { box.innerHTML = focusEditor(list, m); };
    draw();
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-save]').onclick = () => { setMonth(m, { list }); closeSheet(); render(); toast('Saved'); };
    box.onclick = ev => { const b = ev.target.closest('button'); if (b && focusTap(b, list, m)) { buzz(8); draw(); } };
    box.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.matches('[data-own]')) { ev.preventDefault(); $('[data-addown]', box).click(); } };
  });
}

/* ================= the month on one page ================= */
function wrapUp(a) {
  const f = monthFacts(a), s = f.s, t = today(), over = monthEnd(a) < t, days = monthDays(a), sc = builds().map(h => score(h, a, monthEnd(a))).filter(Boolean), den = sum(sc.map(x => x.den)), p = den ? sum(sc.map(x => x.num)) / den : null, l = focusList(a).map(x => focusStat(x, a)).filter(Boolean);
  if (p == null && !s.nights) return chartCard(fmtMonth(a), foot('Nothing was logged in this month.'));
  const kinds = kindsIn(days).slice(0, 2), found = dated().find(x => x.since >= a && x.since <= monthEnd(a)), one = (n, v) => v ? `<div class="set-row"><span class="l">${n}</span><b class="val wide">${v}</b></div>` : '', big = (v, n) => `<div><b>${v}</b><span>${n}</span></div>`;
  return `<section class="glass card flush wrap"><div class="wrap-top"><h2>${esc(fmtMonth(a))}</h2>${p == null ? '' : picture() ? `<div class="mark">${markSvg(p)}</div>` : ''}</div>
    <div class="big3">${p == null ? '' : big(pct(p), over ? 'habits done' : 'done so far')}${big(f.full, f.full === 1 ? 'good day' : 'good days')}${s.asleep == null ? '' : big(dur(s.asleep), 'average sleep')}</div>
    ${l.length ? `<h3 class="sub">Focuses</h3>${l.map(x => `<div class="set-row">${x.state == null ? FLAG : over || x.state === 2 ? stateDot(x.state) : FLAG}<span class="l grow">${esc(x.name)}</span><b class="val">${esc(x.fig)}</b></div>`).join('')}<h3 class="sub">The month</h3>` : ''}
    ${one('Mostly', kinds.map(k => `${esc(k)}, ${plural(days.filter(d => kindsOf(d).includes(k)).length, 'day')}`).join('<br>'))}${one('Went well', f.well[0] && `${esc(f.well[0][0])}, ${esc(f.well[0][2][0].toLowerCase() + f.well[0][2].slice(1))}`)}${one('Could be better', f.better[0] && `${esc(f.better[0][0])}, ${esc(f.better[0][2][0].toLowerCase() + f.better[0][2].slice(1))}`)}${one('Found out', found?.title)}
    <button type="button" class="set-row" data-act="month-pic"><span class="l">Save a picture<small>the days of the month, with no habit names on it</small></span><span class="chev">${ICON.right}</span></button></section>`;
}
