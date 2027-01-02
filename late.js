/* Doing a habit late, and what goes with one habit: on the days it was done, done late or missed.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed.

   h.late says a habit keeps track of it, h.lateFrom since when, and h.lateAt the time it is late after (optional).
   S.late holds the habits done late each day, by date. Late still counts as done everywhere: only the insights use it. */

const wasLate = (h, d) => !!S.late[d]?.includes(h.id);
function putLate(h, d, on) {
  const l = (S.late[d] || []).filter(x => x !== h.id); if (on) l.push(h.id);
  if (l.length) S.late[d] = l; else delete S.late[d];
}
/* ticked just now, after the time it is late after. A day filled in afterwards says nothing about when it was done */
const lateNow = (h, d) => { const n = new Date(); return !!h.late && !!h.lateAt && d === today() && n.getHours() * 60 + n.getMinutes() > tmin(h.lateAt); };
/* On time or Late, under a habit once it is ticked */
const lateRow = (h, d) => !h.late || isReduce(h) || measuredOn(h, d) || !amount(h, d) ? '' : `<div class="lt" role="group" aria-label="${esc(h.name)}: on time or late">${[[0, 'On time'], [1, 'Late']].map(([v, l]) => `<button type="button" data-act="late" data-id="${h.id}" data-d="${d}" data-v="${v}" aria-pressed="${wasLate(h, d) === !!v}">${l}</button>`).join('')}</div>`;

/* ================= what goes with one habit ================= */
/* how: 'done' (against not done), 'miss' (the same the other way round) or 'late' (against on time, on days it was done) */
const oneHabit = (h, how) => once(`one-${h.id}-${how}`, () => {
  const g = grid(), r = g.rows.find(x => x.h === h), sets = []; if (!r) return { on: 0, off: 0, found: [], same: [], early: true };
  const days = g.days.map((d, i) => ({ d, i, v: r.v[i], k: g.k[i] })).filter(x => how === 'late' ? x.v === 1 && x.d >= (h.lateFrom || h.start) : x.v === 1 || x.v === 0).map(x => ({ ...x, on: how === 'late' ? wasLate(h, x.d) : how === 'done' ? x.v === 1 : x.v === 0 }));
  const add = (x, f, o) => { const l = days.map(n => ({ on: n.on, y: f(n), k: n.k })).filter(y => y.y != null); if (enoughOf(l)) sets.push({ ...x, l, o }); };
  /* the habit's own tick shows a day was filled in, so late against on time needs nothing else logged. Against days without it, something else has to be */
  const filled = (n, ...but) => how === 'late' || g.seen(n.i, r, ...but);
  const share = { share: true }, night = n => S.sleep[addDays(n.d, 1)], kept = k => n => { const e = night(n), c = e && calc(e); return !c || (k === 'onBed' ? c.bedOff : k === 'onWake' ? c.wakeOff : c.asleep) == null ? null : +c[k]; };
  for (const x of g.rows) if (x !== r) add({ h: x.h, name: esc(x.h.name) }, n => filled(n, x) ? x.v[n.i] : null, share);
  const rest = buildRows().filter(x => x !== r);
  if (rest.length > 1) add({ name: 'Your other habits', note: 'the share of them done' }, n => filled(n) ? avg(rest.filter(x => x.v[n.i] || !x.h.maybe).map(x => x.v[n.i])) : null, { share: true, least: 0.08 });
  add({ name: 'Bedtime on plan', note: 'that night' }, kept('onBed'), share); add({ name: 'Wake time on plan', note: 'the next morning' }, kept('onWake'), share); add({ name: 'Hours asleep on goal', note: 'that night' }, kept('onHours'), share);
  add({ name: 'The day going to its focus' }, n => { const w = dayOf(n.d).went; return w ? +(w === 'yes') : null; }, share);
  const all = sets.map(s => ({ ...s, c: compare(s.l, { many: sets.length, ...s.o }) }));
  return { on: days.filter(x => x.on).length, off: days.filter(x => !x.on).length, found: strongest(all.filter(x => x.c?.clear).map(x => ({ ...x, z: x.c.z }))), same: all.filter(x => !x.c?.clear).map(x => x.name), early: !all.length };
});
function oneHabitCard() {
  const t = today(), l = S.habits.filter(h => running(h, t)).sort((a, b) => !!b.late - !!a.late); if (!l.length) return '';
  const h = l.find(x => x.id === V.one) || l[0], cut = isReduce(h), open = V.open.ones || l.length <= 7, shown = open ? l : l.filter((x, i) => i < 6 || x === h);
  const how = V.how === 'late' && !h.late ? 'done' : V.how, r = oneHabit(h, how), says = { done: cut ? ['did it', 'Did it', 'Didn’t'] : ['did it', 'Done', 'Not done'], late: ['did it late', 'Late', 'On time'], miss: cut ? ['did not do it', 'Didn’t', 'Did it'] : ['missed it', 'Missed', 'Done'] }[how];
  const wait = how === 'late' ? `Needs 6 late days and 6 on time. So far: ${r.on} late, ${r.off} on time.` : 'Needs 6 days with it and 6 without.';
  return `<section class="glass card flush">${cardTop('Choose a habit', '', 'ione', `Sets the days you did it against the days you did not, over four months. A link only shows when it is too big to be luck, and weekends are compared with weekends. ${KIND}`)}
      <div class="tags pick">${shown.map(x => `<button type="button" data-act="view" data-k="one" data-v="${x.id}" aria-pressed="${x === h}">${esc(x.name)}</button>`).join('')}${open ? '' : '<button type="button" class="more" data-act="open" data-k="ones">More</button>'}</div>
      <div class="segpad">${segs('how', [['done', cut ? 'Did it' : 'Done'], ...(h.late ? [['late', 'Late']] : []), ['miss', cut ? 'Didn’t' : 'Missed']]).replace(`data-v="${how}" aria-pressed="false"`, `data-v="${how}" aria-pressed="true"`)}</div>
      ${h.late || cut || isTimed(h) ? '' : `<button type="button" class="set-row" data-act="edit-habit" data-id="${h.id}"><span class="l">Does it matter if it is late?<small>tick Track if it’s late when you edit it</small></span><span class="chev">${ICON.right}</span></button>`}</section>
    <section class="glass card flush">${cardTop(`On days you ${says[0]}`, r.early ? '' : `${r.on} against ${r.off}`)}
      ${r.found.length ? r.found.slice(0, V.open.onef ? 99 : 6).map(x => `<div class="goes"><p><b class="${(x.c.d > 0) === !(x.h && isReduce(x.h)) ? 'ok-t' : 'late-t'}">${x.c.d > 0 ? 'More likely' : 'Less likely'}</b> ${x.name}${x.note ? `<small>${x.note}</small>` : ''}</p>${two(share2(x.c, says[1], says[2]))}</div>`).join('') + (r.found.length > 6 ? `<button type="button" class="set-row more" data-act="open" data-k="onef">${V.open.onef ? 'Show fewer' : `Show all ${r.found.length}`}</button>` : '') : foot(r.early ? wait : 'Nothing is clearly different on those days yet.')}
      ${r.same.length ? foot(`No clear link: ${some(r.same)}.`) : ''}${r.found.length ? foot(KIND) : ''}</section>`;
}
const isTimed = h => !!(h.freq.time || h.freq.total || h.freq.count);
