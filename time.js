/* Timed habits: how long was spent on each, against a goal for each due day or for the whole week.
   The goal is part of the schedule, so a changed goal keeps the old one for the days before it: freq.time is the minutes
   for each due day; freq.total is the minutes for a week, kept as a weekly habit of seven even shares.
   S.mins, by day and then habit: [{ id, m, s }], m minutes and s what they were spent on (optional).
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */

/* the minutes that make a full day, or 0 for a habit that is ticked */
const timeOf = f => f.time || (f.total || 0) / 7;
const timedOn = (h, d) => timeOf(freqAt(h, d)) > 0;
const minsOn = (h, d) => sum((S.mins[d]?.[h.id] || []).map(x => x.m));
function minsIn(h, a, b) { let n = 0; for (const d in S.mins) if (d >= a && d <= b && S.mins[d][h.id]) n += minsOn(h, d); return n; }
/* a count of a habit in words: a weekly total is counted in shares, and read as time */
const much = (h, n) => h.freq.total ? dur(n * h.freq.total / 7) : halves(n);
/* on how many days something was done, for a weekly total; the usual count for the rest */
const timesIn = (h, a, b) => h.freq.total ? Object.keys(S.mins).filter(d => d >= a && d <= b && S.mins[d][h.id]).length : countIn(h, a, b);
/* was anything filled in for a day? */
const filledIn = d => !!(S.checks[d] || S.half[d] || S.mins[d] || S.tally[d] || S.none[d]);
/* what the time was spent on: everything used for this habit before, latest first */
function subjectsOf(h) { const l = new Set(); for (const d of Object.keys(S.mins).sort().reverse()) for (const x of S.mins[d][h.id] || []) if (x.s) l.add(x.s); return [...l]; }
function putMins(h, d, list) {
  const day = { ...S.mins[d], [h.id]: list.filter(x => x.m > 0) };
  if (!day[h.id].length) delete day[h.id];
  if (Object.keys(day).length) S.mins[d] = day; else delete S.mins[d];
  save();
}
/* where a day stands: [time, goal, what is left in words]. A weekly total shows its week */
function timeFig(h, d) {
  const f = freqAt(h, d), total = f.total, a = weekStart(d), m = total ? minsIn(h, a, addDays(a, 6)) : minsOn(h, d), g = total || f.time, left = g - m;
  return { m, g, p: clamp(m / g, 0, 1), say: !m ? `Aim for ${dur(g)}${total ? ' this week' : ''}` : left > 0 ? `${dur(left)} to go${total ? ' this week' : ''}` : left < 0 ? `${dur(-left)} over` : 'Goal met', on: total ? minsOn(h, d) : null };
}
const timeRing = p => `<svg viewBox="0 0 34 34" aria-hidden="true"><circle class="t" cx="17" cy="17" r="14.5"/><circle class="v" cx="17" cy="17" r="14.5" pathLength="100" stroke-dasharray="${(p * 100).toFixed(1)} 100"${p ? '' : ' opacity="0"'}/>${p >= 1 ? '<path class="k" d="M11.5 17.5l4 4 7.5-8.5"/>' : p ? '' : '<path class="a" d="M17 12v10M12 17h10"/>'}</svg>`;
function timeRow(h, d, note) {
  const x = timeFig(h, d), say = `${x.say}${x.on ? `, ${dur(x.on)} ${d === today() ? 'today' : 'that day'}` : ''}`;
  return `<button type="button" class="hrow timed${x.p >= 1 ? ' done' : ''}" style="--c:${hc(h)}" data-act="time" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}: ${dur(x.m)} of ${dur(x.g)}. ${esc(say)}. Add time">
    <span class="tring${x.p >= 1 ? ' full' : ''}">${timeRing(x.p)}</span>
    <span class="hinfo"><span class="tx">${esc(h.name)}</span><small>${note}${esc(say)}</small></span>
    <span class="end"><b>${dur(x.m)}</b><small>of ${dur(x.g)}</small></span></button>`;
}

/* hours and minutes as two pickers; a figure between the steps is added to the list so it is never rounded */
function hmPick(key, m, max, step) {
  const h = Math.floor(m / 60), r = m % 60, opt = (l, on, u) => l.map(v => `<option value="${v}"${v === on ? ' selected' : ''}>${v} ${u}</option>`).join('');
  const mins = Array.from({ length: 60 / step }, (_, i) => i * step); if (!mins.includes(r)) mins.push(r);
  return `<div class="grid2"><select class="input" id="${key}h" aria-label="Hours">${opt(Array.from({ length: Math.max(max, h) + 1 }, (_, i) => i), h, 'h')}</select><select class="input" id="${key}m" aria-label="Minutes">${opt(mins.sort((a, b) => a - b), r, 'min')}</select></div>`;
}
const hmRead = (key, root) => +$(`#${key}h`, root).value * 60 + +$(`#${key}m`, root).value;

/* add time to one day of a habit. `back` is where Done goes, when it was opened from another sheet */
function timeSheet(id, d, back) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const subs = subjectsOf(h); let cur = '', mine = null;   // the subject chosen, and the entry this sheet is adding to
  const list = () => S.mins[d]?.[h.id] || [], total = () => minsOn(h, d);
  const shut = () => { if (back) back(); else closeSheet(); };
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-go="info">Details</button><h3 id="sheet-title">${esc(relDay(d))}</h3><button type="button" class="btn primary" data-go="shut">Done</button></header>
    <div class="sheet-body timing" style="--c:${hc(h)}">
      <div class="tnow" role="status"><span id="tring"></span><div><p>${esc(h.name)}</p><b id="tnow"></b><small id="tsay"></small></div></div>
      <div class="group"><div class="gt">What was it? (optional)</div><div class="tags pick" id="tsubs"></div>
        <div class="tag-add"><input type="text" id="newsub" maxlength="30" placeholder="${subs.length ? 'Add another' : 'e.g. a subject'}" aria-label="Add what it was" enterkeyhint="done"><button type="button" class="btn" data-go="sub">Add</button></div></div>
      <div class="group"><div class="gt">Add time</div><div class="tplus">${[15, 30, 45, 60].map(n => `<button type="button" class="btn" data-plus="${n}">+${n} min</button>`).join('')}</div></div>
      <div class="group"><div class="gt">Or set the total, in minutes</div><input type="number" class="input" id="ttotal" min="0" max="1440" inputmode="numeric" enterkeyhint="done" placeholder="0" aria-label="Total in minutes"></div>
      <div id="tlist"></div>
    </div>`, root => {
    /* only the parts that change are drawn again, so a control in use is left alone */
    const draw = () => {
      const x = timeFig(h, d), m = total(), by = new Map(); for (const y of list()) by.set(y.s || '', (by.get(y.s || '') || 0) + y.m);
      $('#tring', root).innerHTML = `<span class="tring big${x.p >= 1 ? ' full' : ''}">${timeRing(x.p)}</span>`;
      $('#tnow', root).textContent = dur(m); $('#tsay', root).textContent = x.on == null ? x.say : `${dur(x.m)} of ${dur(x.g)} this week`;
      $('#tsubs', root).innerHTML = subs.map(s => `<button type="button" data-sub="${esc(s)}" aria-pressed="${s === cur}">${esc(s)}</button>`).join(''); $('#tsubs', root).hidden = !subs.length;
      $('#ttotal', root).value = m || '';
      $('#tlist', root).innerHTML = by.size ? `<div class="group list">${[...by].map(([s, n]) => `<div class="set-row"><span class="l grow">${esc(s || 'Nothing chosen')}</span><b class="val">${dur(n)}</b><button type="button" class="ibtn x" data-off="${esc(s)}" aria-label="Take off ${dur(n)} of ${esc(s || 'time')}">${ICON.cross}</button></div>`).join('')}</div>` : '';
    };
    const add = n => {
      n = Math.min(n, 1440 - total()); if (n <= 0) return;
      const l = list().map(x => ({ ...x })), e = l.find(x => x.id === mine && (x.s || '') === cur);
      if (e) e.m += n; else { mine = uid(); l.push({ id: mine, m: n, ...(cur ? { s: cur } : {}) }); }
      putMins(h, d, l);
    };
    const take = n => { const l = list().map(x => ({ ...x })); for (let i = l.length - 1; i >= 0 && n > 0; i--) { const k = Math.min(n, l[i].m); l[i].m -= k; n -= k; } putMins(h, d, l); };
    /* choosing a subject also names the time just added, if it has none yet */
    const pick = s => { cur = cur === s ? '' : s; const l = list().map(x => ({ ...x })), e = cur && l.find(x => x.id === mine && !x.s); if (e) { e.s = cur; putMins(h, d, l); } };
    const typed = () => { const i = $('#newsub', root), s = i.value.trim(); if (!s) return; const had = subs.find(x => x.toLowerCase() === s.toLowerCase()) || s; if (!subs.includes(had)) subs.unshift(had); i.value = ''; if (cur !== had) pick(had); };
    /* the total is read once typing ends, as a half-typed figure would take time off. Left empty, nothing changes */
    const setTotal = () => { const v = $('#ttotal', root).value; if (v === '') return; const n = clamp(Math.round(+v), 0, 1440) - total(); if (n > 0) add(n); else if (n) take(-n); };
    const done = () => { draw(); render(); };
    draw();
    root.onclick = null;
    $('.sheet-head', root).addEventListener('click', ev => { const b = ev.target.closest('[data-go]'); if (!b) return; setTotal(); typed(); render(); if (b.dataset.go === 'shut') shut(); else habitInfo(id); });
    const body = $('.sheet-body', root);
    body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; const x = b.dataset; setTotal();
      if (x.plus) { add(+x.plus); buzz(8); } else if (x.sub != null) pick(x.sub); else if (x.go === 'sub') typed(); else if (x.off != null) putMins(h, d, list().filter(y => (y.s || '') !== x.off)); else return;
      done(); if (x.sub != null) $$('[data-sub]', body).find(y => y.dataset.sub === x.sub)?.focus({ preventScroll: true });
    });
    /* drawing makes the sheet taller and moves its buttons, so when a tap is what ended the typing, let it land first */
    body.addEventListener('change', ev => {
      if (ev.target.id !== 'ttotal') return; setTotal();
      const later = () => setTimeout(() => { if (body.isConnected) done(); }, 60);
      if (root.matches(':active')) addEventListener('mouseup', later, { once: true }); else later();
    });
    $('#ttotal', root).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
    $('#newsub', root).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); typed(); done(); } });
  });
}

/* ================= Insights, Habits: one timed habit at a time ================= */
const timedHabits = () => builds().filter(h => running(h, today()) && timeOf(h.freq));
function timeBars(cols, c, label) {
  const { T, R, dash, svg, fit } = CH, H = 150, base = 126, top = 22, cw = 320 / cols.length, w = Math.min(28, cw - 14), most = Math.max(1, ...cols.map(x => Math.max(x.m, x.g || 0))), y = m => base - m / most * (base - top);
  return svg(H, cols.map((x, i) => { const at = i * cw + cw / 2; return (x.m ? R(at - w / 2, y(x.m), w, Math.max(3, base - y(x.m)), 5, c, x.g && x.m < x.g ? 'opacity=".5"' : '') : '') + (x.g ? dash(at - cw / 2 + 2, y(x.g), at + cw / 2 - 2, y(x.g)) : '') + (x.m ? T(at, Math.min(y(x.m), x.g && Math.abs(y(x.g) - y(x.m) + 6) < 9 ? y(x.g) : 999) - 6, fit(dur(x.m), cw + 4), cols.length > 6 ? 'b sm' : 'b', 'middle') : '') + T(at, 144, x.n, 'm', 'middle'); }).join(''), `${label}: ${cols.map(x => `${x.n} ${dur(x.m)}`).join(', ')}`);
}
const shortDate = d => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const TIME_CARDS = [
  h => {
    const t = today(), total = h.freq.total, title = total ? 'Each day' : 'Each day against the goal', cols = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)).map(d => ({ d, n: DOW[dow(d)], m: minsOn(h, d), g: !active(h, d) || isOff(d) || !(isFlex(h) || scheduled(h, d)) ? 0 : freqAt(h, d).time || 0 }));
    if (!cols.some(x => x.m)) return { title, wait: 'Nothing added in the last 7 days' };
    const due = isFlex(h) ? cols.filter(x => x.m) : cols.filter(x => x.g && (x.d < t || x.m >= x.g)), met = due.filter(x => x.m >= x.g).length;
    return card(title, 'tday', total ? 'The last seven days, ending today.' : 'The last seven days, ending today. The dashed line is the goal, and paler bars are short of it.', timeBars(cols, hc(h), title), total ? `${dur(sum(cols.map(x => x.m)))} in 7 days` : `met ${met} of ${due.length}`);
  },
  h => {
    const ws = weekStart(today()), title = 'Hours each week', cols = Array.from({ length: 6 }, (_, i) => addDays(ws, 7 * (i - 5))).filter(a => addDays(a, 6) >= h.start).map(a => ({ n: a === ws ? 'This' : shortDate(a), m: minsIn(h, a, addDays(a, 6)), g: freqAt(h, addDays(a, 6)).total || 0 }));
    if (!cols.some(x => x.m)) return { title, wait: 'Nothing added in the last 6 weeks' };
    const [p, l] = cols.slice(-3), by = cols.length > 2 ? l.m - p.m : null;
    return card(title, 'tweek', `Each week starts on a Monday.${h.freq.total ? ' The dashed line is the goal, and paler bars are short of it.' : ''}`, timeBars(cols, hc(h), title) + (by == null || !(l.m || p.m) ? '' : foot(`Last week was ${dur(l.m)}, ${by ? `${dur(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than` : 'the same as'} the week before.`)));
  },
  h => {
    const t = today(), a = addDays(t, -27), n = new Map(), at = {}, title = 'Time for each subject';
    for (const d of Object.keys(S.mins).sort()) for (const x of S.mins[d][h.id] || []) { const s = x.s || ''; if (d >= a && d <= t) n.set(s, (n.get(s) || 0) + x.m); else if (s && d < a && d >= addDays(a, -28) && !n.has(s)) n.set(s, 0); at[`-${s}`] = d; }
    const l = [...n].filter(([s]) => s).sort((x, y) => y[1] - x[1]), rest = n.get('') || 0; if (!l.length) return { title, wait: 'Choose what it was when you add time' };
    const most = Math.max(rest, l[0][1], 1), ago = s => { const k = dayDiff(at[`-${s}`], t); return k <= 0 ? 'today' : k === 1 ? 'yesterday' : `${k} days ago`; };
    const bar = (s, m, sub, c) => `<div class="hbar" style="--c:${c}"><div class="top"><span>${s}</span><span>${dur(m)}</span></div><div class="tr"><span style="width:${(m / most * 100).toFixed(1)}%"></span></div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
    return card(title, 'tsubj', 'The last four weeks, most time first, with when each was last done.', `<div class="bars pad">${l.map(([s, m]) => bar(esc(s), m, `last done ${ago(s)}`, hc(h))).join('')}${rest ? bar('Nothing chosen', rest, '', 'var(--text-3)') : ''}</div>${l.length > 1 && l.at(-1)[1] < l[0][1] ? foot(`${esc(l.at(-1)[0])} had the least time.`) : ''}`);
  },
  h => {
    const g = grid(), title = `${esc(h.name)} and sleep`, me = buildRows().find(r => r.h === h), days = g.days.map((d, i) => ({ d, i, e: S.sleep[addDays(d, 1)] })).filter(x => active(h, x.d) && x.e?.asleep != null && timedOn(h, x.d) && g.seen(x.i, me)).map(x => ({ ...x, m: minsOn(h, x.d), a: amount(h, x.d) }));
    const c = compare(days.map(x => ({ on: x.a >= 1, y: x.e.asleep, k: g.k[x.i] })), { many: 2, least: 5 });
    if (!c) return { title, wait: 'Needs 6 nights after a full day of it and 6 without' };
    const rows = [[h.freq.total ? `${dur(timeOf(h.freq))} or more` : 'Goal met', x => x.a >= 1], ['Less than that', x => x.m && x.a < 1], ['None', x => !x.m]].map(([n, f]) => { const l = days.filter(f), beds = l.filter(x => x.e.aBed); return { n, k: l.length, asleep: avg(l.map(x => x.e.asleep)), bed: beds.length ? avg(beds.map(x => nightMin(x.e.aBed))) : null }; });
    return card(title, 'tsleept', `The night after each day, over four months. Weekend nights are compared with weekend nights. ${KIND}`, rows.map(r => li(r.n, r.k < 5 ? `${plural(r.k, 'night')}, too few to say` : `${plural(r.k, 'night')}${r.bed == null ? '' : `, asleep at ${fromNight(r.bed)}`}`, r.k < 5 ? '–' : dur(r.asleep))).join('') + foot(c.clear ? `You slept about ${dur(Math.abs(c.d), true)} ${c.d > 0 ? 'longer' : 'less'} after a full day of it. ${c.sure}.` : 'No clear difference yet.'));
  },
];
function timePart(part) {
  const l = timedHabits(); if (!l.length) return '';
  const h = l.find(x => x.id === V.timed) || l[0];
  return `${l.length > 1 ? `<div class="picks" role="group" aria-label="Timed habit">${l.map(x => `<button type="button" data-act="view" data-k="timed" data-v="${x.id}" aria-pressed="${x === h}">${esc(x.name)}</button>`).join('')}</div>` : ''}${part(TIME_CARDS.map(f => () => f(h)), 'waitu')}`;
}
