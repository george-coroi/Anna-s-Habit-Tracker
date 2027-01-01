/* Sleep against the plan: bedtime, wake time and hours, how steady they are and what helps to keep them.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */

/* the last 14 nights logged, from the last two months, oldest first */
const lastNights = () => once('lastNights', () => { const from = addDays(today(), -60); return Object.keys(S.sleep).filter(d => d > from && d <= today()).sort().slice(-14).map(d => ({ d, e: S.sleep[d], c: calc(S.sleep[d]) })); });
const PLAN_GOALS = [['Bedtime', 'onBed', 'bedOff', 'bed'], ['Wake time', 'onWake', 'wakeOff', 'wake'], ['Hours asleep', 'onHours', 'vsGoal', 'hours']];
/* how far a set of times spreads out around its own average, in minutes */
const spread = l => { const m = avg(l); return l.length > 1 ? Math.sqrt(avg(l.map(x => (x - m) ** 2))) : null; };

function keptCard() {
  const l = lastNights(), title = 'Keeping to the plan'; if (l.length < 3) return { title, wait: `Needs 3 nights logged, ${l.length} so far` };
  return card(title, 'ikept', `The last ${l.length} nights you logged. ${goalRule()}`, `<div class="bars pad">${PLAN_GOALS.map(([name, hit, off, c]) => {
    const q = l.filter(n => n.c[off] != null), n = q.filter(x => x.c[hit]).length, m = avg(q.map(x => x.c[off])); if (!q.length) return '';
    return `<div class="hbar" style="--c:var(--${c})"><div class="top"><span>${name}</span><span>${n} of ${q.length}</span></div><div class="tr"><span style="width:${n / q.length * 100}%"></span></div><div class="small muted">${hit === 'onHours' ? `${dur(avg(q.map(x => x.c.asleep)), true)} a night, ${Math.abs(m) < 1 ? 'on goal' : `${dur(m, true)} ${m > 0 ? 'over' : 'under'} the goal`}` : `${offText(m)}${Math.abs(Math.round(m)) ? '' : ','} on average`}</div></div>`; }).join('')}</div>`, `last ${l.length} nights`);
}
/* a dot for each night, and a band for the times that count as on plan */
function steadyCard() {
  const l = lastNights(), title = 'How steady you are', m = Math.max(5, S.settings.margin); if (l.length < 5) return { title, wait: `Needs 5 nights logged, ${l.length} so far` };
  return card(title, 'isteadyd', `Each dot is a night. The band is within ${S.settings.margin} min of the plan, or of your usual goal. Higher is earlier and lower is later. Varies by is how far your times usually sit from their own average.`, PLAN_GOALS.slice(0, 2).map(([name, hit, off, c]) => {
    const at = c === 'bed' ? l.filter(n => n.e.aBed).map(n => nightMin(n.e.aBed)) : l.filter(n => n.e.aWake).map(n => tmin(n.e.aWake)), q = l.filter(n => n.c[off] != null), n = q.filter(x => x.c[hit]).length, sd = spread(at);
    return `<div class="set-row"><span class="l">${name}</span><span class="small muted">${sd == null ? '' : `varies by ±${dur(sd, true)}`}</span></div><div class="dots" style="--c:var(--${c})" role="img" aria-label="${name}: ${n} of ${q.length} nights on plan">${l.map(x => x.c[off] == null ? '<i class="no"></i>' : `<i class="${x.c[hit] ? '' : 'out'}" style="--y:${clamp(50 + x.c[off] / m * 16.7, 7, 93).toFixed(1)}%"></i>`).join('')}</div>`; }).join('') + `<div class="dots-x"><span>${esc(fmtDay(l[0].d))}</span><span>${esc(fmtDay(l.at(-1).d))}</span></div>`);
}
/* ---- what goes with keeping each goal: habits that day, a nap, and the hashtags on the night ---- */
const planHelps = () => once('planHelps', () => {
  const g = grid(), nights = nightList().filter(n => n.i), sets = [], what = g.rows.map(r => ({ id: r.h.id, h: r.h, title: esc(r.h.name), on: n => { const v = r.v[n.i - 1]; return v == null || (v > 0 && v < 1) || !g.seen(n.i - 1, r) ? null : v === 1; } }));
  if (S.naps.length) what.push({ id: 'nap', title: 'A nap that day', on: n => S.naps.some(x => x.d === addDays(n.d, -1)) });
  for (const tag of nightTags()) if (!isPeriod(tag)) what.push({ id: `tag-${tag}`, title: esc(tag), on: n => hasTag(n.e, tag) });
  for (const w of what) for (const [name, hit, off] of PLAN_GOALS) { const l = nights.map(n => ({ on: w.on(n), c: calc(n.e), k: n.k })).filter(x => x.on != null && x.c[off] != null).map(x => ({ on: x.on, y: +x.c[hit], k: x.k })); if (enoughOf(l)) sets.push({ w, name, l }); }
  const best = {}; for (const s of sets) { const c = compare(s.l, { many: sets.length, share: true }); if (c?.clear && !(Math.abs(best[s.w.id]?.z) >= Math.abs(c.z))) best[s.w.id] = { ...s, c, z: c.z }; }
  return { compared: sets.length, found: strongest(Object.values(best)) };
});
function helpsCard() {
  const r = planHelps(), title = 'What helps you keep the plan';
  return r.found.length ? card(title, 'ihelps', `Habits that day, naps and hashtags, against how often bedtime, wake time and hours were on plan that night. Each one shows the goal it goes with most. Weekend nights are compared with weekend nights. ${KIND}`, capped('ihelpss', r.found.map(({ w, name, c }) => `<${w.h ? `button type="button" data-act="info" data-id="${w.h.id}"` : 'div'} class="set-row">${w.h ? gdot(hc(w.h)) : ''}<span class="l grow">${w.title}<small>${name} on plan ${pct(even(c)[0])} of nights with, ${pct(even(c)[1])} without</small></span><b class="val ${c.d > 0 ? 'ok-t' : 'late-t'}">${points(c.d)}<small>${c.d > 0 ? 'more often' : 'less often'}</small></b></${w.h ? 'button' : 'div'}>`))) : { title, wait: r.compared ? 'Nothing clear yet' : 'Needs 6 nights with something and 6 without' };
}
/* ---- the day after a night that hit all three goals ---- */
const planNext = () => once('planNext', () => { const g = grid(), l = nightList().filter(n => n.i < SPAN && g.seen(n.i)).map(n => ({ on: calc(n.e).hits === 3, y: dayShare(n.d), k: g.k[n.i] })).filter(x => x.y != null); return { on: l.filter(x => x.on).length, off: l.filter(x => !x.on).length, c: compare(l, { share: true, least: 0.08 }) }; });
function planNextCard() {
  const x = planNext(), title = 'The day after'; if (!x.c) return { title, wait: `Needs 6 nights that hit all three goals and 6 that did not, ${x.on} and ${x.off} so far` };
  return card(title, 'iplann', `The share of your habits done the day after a night that hit bedtime, wake time and hours, against the day after other nights. ${KIND}`, two(share2(x.c, 'After keeping all three', 'After other nights')) + foot(x.c.clear ? `You do ${points(x.c.d)} ${x.c.d > 0 ? 'more' : 'less'} of your habits. ${x.c.sure}.` : 'No clear difference yet.'));
}
/* the score keeps a place of its own, folded at the end */
function scoreCard() {
  const l = lastNights().filter(n => n.e.score != null), on = l.filter(n => n.c.hits === 3), m = l.length ? avg(l.map(n => n.e.score)) : null;
  return m == null ? '' : `<section class="glass card flush">${cardTop('Your average', `last ${plural(l.length, 'night')}`)}${li('Apple sleep score', '', Math.round(m))}${on.length > 2 && on.length < l.length ? li('When all three goals were hit', plural(on.length, 'night'), Math.round(avg(on.map(n => n.e.score)))) : ''}</section>`;
}
