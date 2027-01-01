/* The infographics. Each is drawn on a canvas 320 wide that scales to the card, in the theme's own colours, with the
   figures that matter written on it. Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */
const CH = (() => {
  const f = n => +Number(n).toFixed(1), A = 'var(--accent)', F = 'var(--fill-2)', M = 'var(--text-3)';
  const T = (x, y, s, c = '', a = '') => `<text x="${f(x)}" y="${f(y)}" class="${c}"${a ? ` text-anchor="${a}"` : ''}>${esc(s)}</text>`;
  const R = (x, y, w, h, r = 4, c = A, e = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}" rx="${r}" fill="${c}" ${e}/>`;
  const O = (x, y, r, c = A, e = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" ${e}/>`;
  const P = (d, c = 'none', s = '', w = 2, e = '') => `<path d="${d}" fill="${c}"${s ? ` stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ''} ${e}/>`;
  const line = (x1, y1, x2, y2, c = 'var(--sep)', w = 1, e = '') => P(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, 'none', c, w, e);
  const dash = (x1, y1, x2, y2, c = 'var(--text)') => line(x1, y1, x2, y2, c, 1.4, 'stroke-dasharray="3 5"');
  const at = (x, y, r, a) => [x + r * Math.sin(a * Math.PI / 180), y - r * Math.cos(a * Math.PI / 180)];
  const arc = (x, y, r, a, b) => { const [p, q] = at(x, y, r, a), [u, v] = at(x, y, r, b); return `M${f(p)} ${f(q)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${f(u)} ${f(v)}`; };
  const wedge = (x, y, r, a, b) => `${arc(x, y, r, a, b)}L${f(x)} ${f(y)}Z`;
  const smooth = p => p.reduce((s, [x, y], i) => { if (!i) return `M${f(x)} ${f(y)}`; const [u, v] = p[i - 1], m = (x + u) / 2; return `${s}C${f(m)} ${f(v)} ${f(m)} ${f(y)} ${f(x)} ${f(y)}`; }, '');
  /* a day as the theme draws it, or a ring with the plain colours */
  const mark = (x, y, w, p) => { const s = picture(); if (s) return `<svg x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(w)}" viewBox="0 0 84 84" overflow="visible">${s.mark(p, isDark())}</svg>`; const r = w * 0.38, c = x + w / 2, k = y + w / 2; return O(c, k, r, 'none', `stroke="${F}" stroke-width="4"`) + (p ? P(arc(c, k, r, 0, Math.min(p, 0.999) * 360), 'none', p * 100 >= S.settings.goodDay ? 'var(--good)' : A, 4) : ''); };
  /* one dot for a day, split between its kinds */
  const kdot = (x, y, r, l) => l.length === 1 ? O(x, y, r, kindColour(l[0])) : l.map((k, i) => P(wedge(x, y, r, i * 360 / l.length - 45, (i + 1) * 360 / l.length - 45.01), kindColour(k))).join('');
  const flag = (x, y, c = A) => P(`M${f(x)} ${f(y)}v-13l9 4l-9 4`, c, c, 1.6);
  const pen = document.createElement('canvas').getContext('2d');
  /* a name cut to fit, since SVG text does not wrap */
  const fit = (s, w, font = '600 12px Nunito, sans-serif') => { pen.font = font; if (pen.measureText(s).width <= w) return s; while (s.length > 1 && pen.measureText(`${s}…`).width > w) s = s.slice(0, -1); return `${s.trim()}…`; };
  const svg = (h, body, label, cls = '') => `<div class="chart pad ${cls}"><svg viewBox="-2 0 324 ${f(h)}" role="img" aria-label="${esc(label)}">${body}</svg></div>`;
  const box = (w, h, body, cls = '') => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
  return { f, A, F, M, T, R, O, P, line, dash, arc, wedge, smooth, mark, kdot, flag, fit, svg, box };
})();
const FLAG = '<svg class="flag" viewBox="0 0 12 14" aria-hidden="true"><path d="M2 13V1.5l8.5 3.6L2 8.7"/></svg>';
const keyRow = l => `<div class="chart-key pad">${l.map(([c, t, x = '']) => `<span><i class="${x}" style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const kindKey = ks => keyRow(ks.map(k => [kindColour(k), esc(k), 'dotk']));
const chartCard = (title, body, right = '', key, note) => `<section class="glass card flush">${cardTop(title, right, key, note)}${body}</section>`;
const empty = t => `<p class="small muted foot">${t}</p>`;
/* the kinds used on some days, most used first; the rest are drawn grey under one name */
const kindsIn = days => { const n = Object.create(null); for (const d of days) for (const k of kindsOf(d)) n[k] = (n[k] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a]); };
const monthDays = a => Array.from({ length: dim(a) }, (_, i) => addDays(a, i));

/* ================= Month, Pictures ================= */
const MONTH_PICS = [['wrap', 'Wrap-up'], ['path', 'Path'], ['kinds', 'Kinds of day'], ['runs', 'Streaks'], ['year', 'Year'], ['focus', 'Focuses']];
function monthPics(a) {
  const on = V.pic || 'wrap';
  return `<div class="picks" role="group" aria-label="Picture">${MONTH_PICS.map(([k, l]) => `<button type="button" data-act="view" data-k="pic" data-v="${k}" aria-pressed="${on === k}">${l}</button>`).join('')}</div>${{ wrap: wrapUp, path: monthPath, kinds: kindMonth, runs: monthRuns, year: yearView, focus: focusMonths }[on](a)}`;
}
/* a path through the month, with the picture for each day on it and its kind underneath */
function monthPath(a) {
  const { P, O, T, f, F, mark, kdot, svg } = CH, t = today(), days = monthDays(a), xy = i => { const r = Math.floor(i / 6), c = i % 6; return [r % 2 ? 292 - c * 53 : 27 + c * 53, 30 + r * 54]; };
  let d = ''; days.forEach((_, i) => { const [x, y] = xy(i), e = Math.floor(i / 6) % 2 ? 36 : -36; d += !i ? `M${x} ${y}` : i % 6 ? `L${x} ${y}` : `C${x + e} ${y - 54} ${x + e} ${y} ${x} ${y}`; });
  const h = 30 + Math.floor((days.length - 1) / 6) * 54 + 34, ks = kindsIn(days);
  const body = P(d, 'none', F, 9) + days.map((day, i) => { const [x, y] = xy(i), s = day > t ? null : judge(day)?.share ?? null, k = kindsOf(day); return (s == null ? O(x, y, 4, 'var(--text-3)') : O(x, y, 18, 'var(--surface)') + mark(x - 16, y - 17, 32, s)) + (k.length ? kdot(x, y + 21, 4.5, k) : T(x, y + 25, i + 1, 'm', 'middle')); }).join('');
  const good = days.filter(x => x <= t && goodOn(x)).length;
  return chartCard('A path through the month', svg(h, body, `${fmtMonth(a)}, a picture for each day. ${plural(good, 'good day')}.`) + (ks.length ? kindKey(ks.slice(0, 6)) : empty('Pick a kind of day on Today and its colour shows under each picture.')));
}
/* the month as a calendar of kinds */
function kindMonth(a) {
  const { T, O, kdot, svg } = CH, days = monthDays(a), ks = kindsIn(days), first = dow(a), t = today();
  if (!ks.length) return chartCard('Kinds of day', empty('Nothing picked this month. Open a day on Today and tap the line under the summary.'));
  const x = i => 22 + (first + i) % 7 * 46, y = i => 34 + Math.floor((first + i) / 7) * 38, h = y(days.length - 1) + 22;
  return chartCard('Kinds of day', svg(h, DOW.map((d, i) => T(22 + i * 46, 11, d, 'm', 'middle')).join('') + days.map((d, i) => { const k = kindsOf(d); return k.length ? kdot(x(i), y(i), 15, k.slice(0, 4)) : O(x(i), y(i), 15, 'none', 'stroke="var(--fill-2)" stroke-width="1.5"') + T(x(i), y(i) + 4, i + 1, d > t ? 'f' : 'm', 'middle'); }).join(''), `Kinds of day in ${fmtMonth(a)}: ${ks.map(k => `${k} ${days.filter(d => kindsOf(d).includes(k)).length}`).join(', ')}`)
    + `<div class="counts">${ks.slice(0, 8).map(k => `<span><i class="gdot" style="--c:${kindColour(k)}"></i>${esc(k)}<b>${days.filter(d => kindsOf(d).includes(k)).length}</b></span>`).join('')}</div>`);
}
/* beads on a string for each habit: a missed day breaks the string, a day off or a part done one does not */
function monthRuns(a) {
  const { O, P, f, line, wedge, M, box } = CH, t = today(), days = monthDays(a), g = 240 / (days.length - 1), hs = builds().filter(h => h.start <= monthEnd(a) && (!lastDay(h) || lastDay(h) >= a));
  if (!hs.length) return chartCard('Streaks', empty('No habits ran in this month.'));
  const row = h => {
    const c = hc(h), st = days.map(d => d > t || !running(h, d) ? null : isDone(h, d) ? 1 : isHalf(h, d) ? 0.5 : skipped(h, d) && (isFlex(h) || scheduled(h, d)) ? 2 : isFlex(h) || !scheduled(h, d) || d === t ? 3 : 0), x = i => 6 + i * g;
    let from = null, to = null, s = ''; const end = () => { if (from != null && to > from) s += line(x(from), 9, x(to), 9, c, 2.5); from = to = null; };
    st.forEach((v, i) => { if (v === 0 || v == null) end(); else if (v !== 3) { from ??= i; to = i; } }); end();
    const run = !isFlex(h) ? Math.max(0, ...st.reduce((l, v) => { if (v === 1) l[l.length - 1]++; else if (v === 0) l.push(0); return l; }, [0])) : 0;
    return `<button type="button" class="string" data-act="info" data-id="${h.id}" aria-label="${esc(h.name)}, done on ${plural(st.filter(v => v === 1).length, 'day')}${run > 1 ? `, longest run ${run}` : ''}"><span>${esc(h.name)}</span>${box(252, 18, s + st.map((v, i) => v == null ? '' : v === 1 ? O(x(i), 9, 3.7, c) : v === 0.5 ? O(x(i), 9, 3.3, 'var(--surface)', `stroke="${c}" stroke-width="1.5"`) + P(wedge(x(i), 9, 3.3, 180, 359.9), c) : v === 2 ? O(x(i), 9, 3.1, 'var(--surface)', `stroke="${M}" stroke-width="1.5"`) : O(x(i), 9, v ? 0.9 : 1.6, M)).join(''))}</button>`;
  };
  return chartCard('Streaks', `<div class="strings">${hs.slice(0, V.open.runs ? 99 : 10).map(row).join('')}</div>${hs.length > 10 ? `<button type="button" class="set-row more" data-act="open" data-k="runs" aria-expanded="${!!V.open.runs}">${V.open.runs ? 'Show fewer' : `Show all ${hs.length}`}</button>` : ''}<div class="chart-key pad bead"><span>${box(12, 12, O(6, 6, 4.5, M))}Done</span><span>${box(12, 12, O(6, 6, 4, 'none', `stroke="${M}" stroke-width="1.6"`) + P(wedge(6, 6, 4, 180, 359.9), M))}Partly</span><span>${box(12, 12, O(6, 6, 4, 'none', `stroke="${M}" stroke-width="1.6"`))}Day off</span><span>${box(12, 12, O(6, 6, 2, M))}Missed</span></div>`, '', 'iruns', 'The string breaks when a day is missed. A day off or one that is partly done keeps it whole.');
}
/* the whole year, a calendar for each month, with holidays outlined and big dates circled */
function yearView(a) {
  const { T, R, O, f, F, A, svg } = CH, y = V.year || Number(a.slice(0, 4)), t = today(), list = allDates().filter(x => mine(x) && x.start <= `${y}-12-31` && x.end >= `${y}-01-01`), hol = {}, big = {};
  for (const x of list) { const k = typeOf(x); if (['holiday', 'trip'].includes(k)) for (let d = x.start; d <= x.end; d = addDays(d, 1)) hol[d] = 1; else if (['exam', 'deadline', 'event', 'birthday'].includes(k)) big[x.start] = 1; }
  const ex = {}; for (const x of list) if (typeOf(x) === 'examp') for (let d = x.start; d <= x.end; d = addDays(d, 1)) ex[d] = 1;
  let body = '', best = null;
  for (let m = 0; m < 12; m++) {
    const s = `${y}-${pad(m + 1)}-01`, X = m % 4 * 81, Y = Math.floor(m / 4) * 88, o = dow(s), sh = [];
    for (let i = 0; i < dim(s); i++) { const d = addDays(s, i), p = d > t ? null : dayShare(d), x = X + (o + i) % 7 * 10.6, yy = Y + 17 + Math.floor((o + i) / 7) * 10.6; if (p != null) sh.push(p); body += (p == null ? R(x, yy, 9.2, 9.2, 2, F, 'opacity=".5"') : R(x, yy, 9.2, 9.2, 2, A, `fill-opacity="${f(0.14 + 0.86 * p)}"`)) + (hol[d] ? R(x, yy, 9.2, 9.2, 2, 'none', 'stroke="var(--text)" stroke-width="1.7"') : ex[d] ? R(x, yy, 9.2, 9.2, 2, 'none', 'stroke="var(--bad)" stroke-width="1.7"') : '') + (big[d] ? O(x + 4.6, yy + 4.6, 7, 'none', 'stroke="var(--text)" stroke-width="1.9"') : ''); }
    const v = sh.length >= 7 ? avg(sh) : null; if (v != null && (!best || v > best.v)) best = { v, m };
    body += T(X, Y + 11, MONTHS[m].slice(0, 3)) + (v == null ? '' : T(X + 72, Y + 11, pct(v), 'm', 'end'));
  }
  const has = o => Object.keys(o).length, first = Number(firstDay().slice(0, 4)), nav = `<span class="year-nav"><button type="button" class="btn sm icon-btn" data-act="year" data-n="-1" aria-label="${y - 1}" ${y <= first ? 'disabled' : ''}>${ICON.left}</button><button type="button" class="btn sm icon-btn" data-act="year" data-n="1" aria-label="${y + 1}" ${y >= Number(t.slice(0, 4)) ? 'disabled' : ''}>${ICON.right}</button></span>`;
  return chartCard(String(y), svg(260, body, `${y} at a glance${best ? `. Best month ${MONTHS[best.m]}, ${pct(best.v)}` : ''}`) + keyRow([[A, 'stronger is better'], ...(has(hol) ? [['var(--text)', 'holiday or trip', 'ringk']] : []), ...(has(ex) ? [['var(--bad)', 'exam period', 'ringk']] : []), ...(has(big) ? [['var(--text)', 'big date', 'ringk round']] : [])]) + `<button type="button" class="set-row" data-act="dates"><span class="l">Holidays and big dates<small>${list.length ? `${plural(new Set(list.map(x => x.id)).size, 'date')} in ${y}` : 'add some to see them here'}</small></span><span class="chev">${ICON.right}</span></button>`, nav);
}

/* ================= Topics ================= */
function heatCard() {
  const by = V.topicBy || 'day', seg = segs('topicBy', [['day', 'By weekday'], ['kind', 'By kind of day']]), l = topicDays(), end = l.filter(x => x.c?.clear), title = 'When each topic gets done', h = kindHeat();
  if (!l.length && !h.rows.length) return { title, wait: 'Needs each day of the week three times' };
  const body = by === 'day' ? (l.length ? upDays('tdays', l) + foot(end.length ? end.map(x => `${esc(x.t)} goes better ${x.c.d > 0 ? 'at weekends' : 'in the week'}.`).join(' ') : 'No topic clearly prefers weekdays or weekends.') : foot('Needs each day of the week three times.'))
    : h.rows.length ? `<div class="hdays kinds5" style="--n:${h.ks.length}"><span></span>${h.ks.map(k => `<span class="d">${esc(shortKind(k))}</span>`).join('')}${h.rows.map(x => `<button type="button" data-act="topic" data-t="${esc(x.t)}">${esc(x.t)}</button>${x.days.map((p, i) => p == null ? '<span class="none"></span>' : `<span class="daybar" role="img" aria-label="${esc(h.ks[i])} ${pct(p)}" style="--accent:${topicColour(x.t)}"><span style="height:${Math.max(6, p * 100).toFixed(0)}%"></span></span>`).join('')}`).join('')}</div>` : foot(`${PICK_KINDS}.`);
  return card(title, 'tdays', 'The fuller the bar, the more was done. By weekday covers 12 weeks, and by kind of day covers four months.', `<div class="segpad">${seg}</div>${body}`);
}
/* a line for each topic over six months, with a flag on the months it was a focus */
function topicTrend() {
  const { P, O, R, line, smooth, flag, box, A } = CH, title = 'Topics over six months', now = monthStart(today()), ms = []; let m = now; for (let i = 0; i < 6; i++) { ms.unshift(m); m = monthStart(addDays(m, -1)); }
  const rows = topics().map(x => ({ t: x.t, v: ms.map(a => inUse(a, monthEnd(a) < today() ? monthEnd(a) : today(), 0.3) ? topicTotal(x.hs, a, monthEnd(a)) : null).map((r, i) => { const z = monthEnd(ms[i]), t = today(); return r && r.den >= 3 ? { p: r.p, rate: r.num / (dayDiff(ms[i], z < t ? z : t) + 1) } : null; }) })).map(r => { const l = r.v.filter(Boolean); return { ...r, v: r.v.map(x => x && x.p), more: l.length > 1 && l.at(-1).rate > l[0].rate }; }).filter(r => r.v.filter(v => v != null).length >= 2);
  if (!rows.length) return { title, wait: 'Needs two months with topics' };
  const had = (t, a) => (S.focus[a.slice(0, 7)]?.list || []).some(y => y.topic === t || S.habits.find(h => h.id === y.h)?.topic === t); let any = false;
  const body = rows.map(r => {
    const x = i => 14 + i * 32, lo = Math.min(...r.v.filter(v => v != null)), hi = Math.max(...r.v.filter(v => v != null)), a = Math.min(lo, hi - 0.3), y = v => 34 - (v - a) / Math.max(0.3, hi - a) * 22, pts = r.v.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean), last = r.v.at(-1) ?? r.v.filter(v => v != null).at(-1), first = r.v.find(v => v != null), d = last - first, on = ms.map((s, i) => had(r.t, s) && r.v[i] != null ? i : -1).filter(i => i >= 0); if (on.length) any = true;
    return `<button type="button" class="trow" data-act="topic" data-t="${esc(r.t)}"><span>${esc(r.t)}</span>${box(188, 40, on.map(i => R(x(i) - 13, 1, 26, 38, 6, A, 'opacity=".16"')).join('') + line(4, 38, 184, 38) + P(smooth(pts), 'none', topicColour(r.t), 2.5) + O(...pts.at(-1), 4.5, topicColour(r.t)) + on.map(i => flag(x(i) - 2, y(r.v[i]) - 4 < 15 ? 15 : y(r.v[i]) - 4)).join(''))}<b>${pct(last)}<small>${Math.abs(d) < 0.03 ? 'the same' : d < 0 && r.more ? 'doing more' : `${d > 0 ? 'up' : 'down'} ${points(d).split(' ')[0]}`}</small></b></button>`;
  }).join('');
  return card(title, 'ttrend', 'The share of each topic that was done in each month. The change is from the first month shown, in points. Doing more means a smaller share of a bigger plan.', `<div class="trows">${body}<div class="trow hd"><span></span><span class="ms">${ms.map(s => `<i>${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)}</i>`).join('')}</span><b></b></div></div>${any ? `<p class="small muted foot">${FLAG}A month when it was one of the focuses</p>` : ''}`);
}

/* ================= On track ================= */
/* a bar for each habit with a mark where it will finish; this month's focuses come first and are drawn larger */
function trackCard() {
  const l = forecasts(), key = today().slice(0, 7), focus = (S.focus[key]?.list || []).map(x => ({ x, s: focusStat(x, monthStart(today())) })).filter(y => y.s && y.s.n);
  if (!l.length && !focus.length) return builds().length && Number(today().slice(8)) < 6 ? `<section class="glass card">${cardTop('On track this month')}<p class="small muted" style="margin:0">A forecast shows once the month is a few days in.</p></section>` : '';
  const bar = (act, c, name, sub, now, all, end, big) => `<button type="button" class="pace${big ? ' big' : ''}" ${act}><span class="top"><span>${big ? FLAG : ''}${name}</span><b>${sub}</b></span><span class="tr" style="--c:${c}" aria-hidden="true"><i style="width:${clamp(now / all * 100, 0, 100).toFixed(1)}%"></i>${end == null ? '' : `<u style="left:${clamp(end / all * 100, 0, 100).toFixed(1)}%"></u>`}</span></button>`;
  const top = focus.map(({ x, s }) => bar(x.h ? `data-act="info" data-id="${x.h}"` : `data-act="focuses" data-m="${key}"`, s.colour, esc(s.name), esc(s.fig), s.done, Math.max(s.n, s.end || 0), s.end, true)).join('');
  const rest = l.filter(y => !focus.some(z => z.x.h === y.h.id)).map(y => bar(`data-act="info" data-id="${y.h.id}"`, hc(y.h), esc(y.h.name), y.met ? `${much(y.h, y.done)} of ${much(y.h, y.target)}` : `${much(y.h, y.done)}, heading for ${much(y.h, y.end)} of ${much(y.h, y.target)}`, y.done, y.target, y.met ? null : y.end)), behind = l.filter(y => !y.ok).length;
  return `<section class="glass card flush">${cardTop('On track this month', behind ? `${behind} behind` : '', 'itrack', `The mark is where each habit will finish if the rest of the month goes like the days so far. Set days are on track at ${S.settings.goodDay}%, the same as a good day.`)}
    ${top ? `<h3 class="sub">This month’s focuses</h3><div class="paces">${top}</div>${rest.length ? '<h3 class="sub">Everything else</h3>' : ''}` : ''}<div class="paces">${rest.slice(0, V.open.tall ? 99 : 4).join('')}</div>${rest.length > 4 ? `<button type="button" class="set-row more" data-act="open" data-k="tall" aria-expanded="${!!V.open.tall}">${V.open.tall ? 'Show fewer' : `Show all ${rest.length}`}</button>` : ''}</section>`;
}

/* ================= Sleep ================= */
/* a bar from falling asleep to waking for each night of the week, over the goal, with the kind of day before it */
function nightBars(a) {
  const { T, R, line, kdot, svg } = CH, days = Array.from({ length: 7 }, (_, i) => addDays(a, i)), g0 = nightMin(S.settings.goalBed), g1 = nightMin(S.settings.goalWake) < g0 ? nightMin(S.settings.goalWake) + 1440 : nightMin(S.settings.goalWake);
  const rows = days.map(d => { const e = S.sleep[d]; if (!e?.aBed || !e.aWake) return { d }; const s = nightMin(e.aBed), w = nightMin(e.aWake); return { d, e, s, w: w < s ? w + 1440 : w }; }), all = rows.filter(r => r.e), lo = Math.floor(Math.min(g0, ...all.map(r => r.s)) / 60) * 60, hi = Math.ceil(Math.max(g1, ...all.map(r => r.w)) / 60) * 60, x = m => 62 + (m - lo) / (hi - lo) * 200, step = hi - lo > 780 ? 180 : 120, ticks = []; for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) ticks.push(m);
  const ks = kindsIn(days.map(d => addDays(d, -1))).slice(0, 6);
  return svg(196, R(x(g0), 20, x(g1) - x(g0), 162, 8, 'var(--good)', 'opacity=".16"') + ticks.map(m => T(x(m), 12, fromNight(m).slice(0, 2), 'm', 'middle') + line(x(m), 20, x(m), 182)).join('') + rows.map((r, i) => { const y = 26 + i * 23, k = kindsOf(addDays(r.d, -1)); return T(0, y + 12, DOW[i]) + (k.length ? kdot(42, y + 8, 6, k.slice(0, 3)) : '') + (r.e ? R(x(r.s), y, x(r.w) - x(r.s), 15, 7.5, dow(r.d) >= 5 ? 'var(--wake)' : 'var(--bed)') + T(320, y + 12, dur(r.e.asleep), 'b', 'end') : T(320, y + 12, '–', 'm', 'end')); }).join(''), `Nights this week: ${all.map(r => `${DOW[dow(r.d)]} ${r.e.aBed} to ${r.e.aWake}`).join(', ')}`, 'flat')
    + `<div class="chart-key"><span><i style="--c:var(--bed)"></i>Week</span><span><i style="--c:var(--wake)"></i>Weekend</span><span><i class="dim" style="--c:var(--good)"></i>Your usual goal</span>${ks.map(k => `<span><i class="dotk" style="--c:${kindColour(k)}"></i>${esc(k)}</span>`).join('')}</div>${ks.length ? '<p class="small muted" style="margin:8px 0 0">The dot is the kind of day before the night.</p>' : ''}`;
}
/* two hills: hours asleep, and the habits done the day after */
function hillsBlock() {
  const { T, P, line, dash, smooth, svg, A } = CH, t = today(), days = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13)), hrs = days.map(d => S.sleep[d]?.asleep ?? null), hab = days.map(d => d === t ? null : dayShare(d)), goal = S.settings.goalHours;
  const have = hrs.filter(h => h != null); if (have.length < 5) return '';
  const lo = Math.min(goal, ...have) - 20, hi = Math.max(goal, ...have) + 20, x = i => 6 + i * 23.7, y = h => 84 - (h - lo) / (hi - lo) * 66, z = v => 182 - v * 62;
  const hill = (l, y, base, c) => { const p = l.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean); return p.length < 2 ? '' : P(`${smooth(p)}V${base}H${p[0][0]}Z`, `color-mix(in srgb, ${c} 30%, transparent)`) + P(smooth(p), 'none', c, 2.5); };
  const min = hrs.indexOf(Math.min(...have)), after = hab[min], usual = avg(hab.filter((v, i) => v != null && i !== min));
  const say = after != null && usual != null ? `${fmtNight(days[min])} was shortest, ${dur(hrs[min], true)}. ${pct(after)} of habits were done the next day, against ${pct(usual)} on the others.` : '';
  return chartCard('Last two weeks', svg(210, hill(hrs, y, 88, 'var(--hours)') + dash(0, y(goal), 320, y(goal)) + T(320, y(goal) - 5, `goal ${dur(goal)}`, 'm', 'end') + hill(hab, z, 186, A) + T(0, 110, 'Habits done that day', 'b') + T(0, 10, 'Hours asleep', 'b') + line(x(min), y(hrs[min]) + 6, x(min), 184, 'var(--text)', 1, 'stroke-dasharray="2 4"') + days.map((d, i) => T(x(i), 204, DOW[dow(d)][0], d === t ? 'b' : 'm', 'middle')).join(''), say || 'Hours asleep and habits done over two weeks') + foot(say));
}
/* every score as a dot, with the nights of one hashtag picked out */
function spreadBlock() {
  const { T, O, line, svg, M } = CH, l = nightList().filter(n => n.e.score != null); if (l.length < 20) return '';
  const tags = tagStats().all.filter(x => x.n >= 3 && !isPeriod(x.tag)).sort((a, b) => b.n - a.n).map(x => x.tag).slice(0, 8), tag = tags.includes(V.spread) ? V.spread : tags[0], bin = s => clamp(Math.floor(s / 5) - 8, 0, 11), cols = Array.from({ length: 12 }, () => [0, 0]);
  for (const n of l) cols[bin(n.e.score)][tag && hasTag(n.e, tag) ? 1 : 0]++;
  const top = Math.max(...cols.map(c => c[0] + c[1])), step = Math.min(11, 118 / top), r = Math.min(4.7, step * 0.45), x = i => 17 + i * 26, base = 16 + top * step, on = l.filter(n => tag && hasTag(n.e, tag)).map(n => n.e.score), off = l.filter(n => !tag || !hasTag(n.e, tag)).map(n => n.e.score);
  return chartCard('Spread of your scores', svg(base + 24, cols.map(([a, b], i) => Array.from({ length: a + b }, (_, j) => O(x(i), base - 6 - j * step, r, j < b ? 'var(--bad)' : M, j < b ? '' : 'opacity=".5"')).join('')).join('') + line(0, base, 320, base) + [0, 4, 8, 11].map(i => T(x(i), base + 16, i === 0 && l.some(n => n.e.score < 40) ? 'under 45' : i === 11 ? '95 up' : 40 + i * 5, 'm', i === 0 ? 'start' : i === 11 ? 'end' : 'middle')).join(''), `Sleep scores over four months${tag ? `. ${tag}: average ${Math.round(avg(on))}, other nights ${Math.round(avg(off))}` : ''}`)
    + (tag ? foot(`${esc(tag)} averages ${Math.round(avg(on))} over ${plural(on.length, 'night')}. Other nights average ${Math.round(avg(off))}.`) + `<div class="picks in" role="group" aria-label="Hashtag to pick out">${tags.map(y => `<button type="button" data-act="view" data-k="spread" data-v="${esc(y)}" data-stay aria-pressed="${y === tag}">${esc(y)}</button>`).join('')}</div>` : foot('Add hashtags to your nights to pick them out here.')), '', 'ispread', 'A dot for each night of the last four months. Pick a hashtag to see where its nights fall.');
}
/* the range of bedtimes each week as a band, with the average through it and the goal */
function steadyBand() {
  const { T, R, O, P, line, smooth, svg } = CH, ws = weekStart(today()), w = Array.from({ length: 8 }, (_, i) => rangeStats(addDays(ws, -7 * (7 - i)), addDays(ws, -7 * (7 - i) + 6)).rows.filter(r => r.e.aBed).map(r => nightMin(r.e.aBed))).map(l => l.length >= 3 ? [Math.min(...l), Math.max(...l), avg(l)] : null), have = w.filter(Boolean), title = 'How steady bedtimes are';
  if (have.length < 4) return { title, wait: `Needs 4 weeks with 3 nights each, ${have.length} so far` };
  const goal = nightMin(S.settings.goalBed), lo = Math.floor(Math.min(goal, ...have.map(x => x[0])) / 60) * 60, hi = Math.ceil(Math.max(goal, ...have.map(x => x[1])) / 60) * 60, y = m => 14 + (m - lo) / (hi - lo) * 122, x = i => 60 + i * 34, step = hi - lo > 300 ? 120 : 60, ticks = []; for (let m = lo; m <= hi; m += step) ticks.push(m);
  const a = w.findIndex(Boolean), b = w.findLastIndex(Boolean), lab = i => T(x(i), Math.min(y(w[i][1]) + 15, 152), dur(w[i][1] - w[i][0]), 'b', 'middle'), d = (w[b][1] - w[b][0]) - (w[a][1] - w[a][0]);
  return card(title, 'ibandi', 'Each bar runs from the earliest bedtime of the week to the latest, with the average through the middle. A shorter bar is a steadier week.', svg(174, ticks.map(m => T(0, y(m) + 4, fromNight(m), 'm') + line(40, y(m), 320, y(m))).join('') + line(40, y(goal), 320, y(goal), 'var(--good)', 2.5, 'stroke-dasharray="5 5"') + w.map((v, i) => v ? R(x(i) - 8, y(v[0]), 16, Math.max(3, y(v[1]) - y(v[0])), 8, 'var(--bed)', 'opacity=".38"') : '').join('') + P(smooth(w.map((v, i) => v && [x(i), y(v[2])]).filter(Boolean)), 'none', 'var(--bed)', 2.5) + w.map((v, i) => v ? O(x(i), y(v[2]), 3.6, 'var(--bed)') : '').join('') + lab(a) + lab(b) + T(40, 170, '7 weeks ago', 'm') + T(180, 170, `goal ${S.settings.goalBed}`, 'm', 'middle') + T(320, 170, 'This week', 'm', 'end'), `Bedtimes ranged over ${dur(w[a][1] - w[a][0], true)} at the start and ${dur(w[b][1] - w[b][0], true)} in the latest week`)
    + foot(Math.abs(d) < 15 ? `Bedtimes spread over about ${dur(w[b][1] - w[b][0], true)}, much the same as before.` : `The latest week spread over ${dur(w[b][1] - w[b][0], true)}, ${dur(d, true)} ${d < 0 ? 'less' : 'more'} than at the start.`));
}
/* hours asleep on the left, the kind of day that followed on the right */
const flowStats = () => once('flow', () => {
  const g = grid(), goal = Math.round(S.settings.goalHours / 60), good = S.settings.goodDay / 100, slow = Math.min(0.5, good), l = g.days.map((d, i) => ({ h: S.sleep[d]?.asleep, y: g.seen(i) ? dayShare(d) : null })).filter(x => x.h != null && x.y != null);
  const n = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const x of l) n[x.h < (goal - 1) * 60 ? 0 : x.h < goal * 60 ? 1 : 2][x.y >= good ? 2 : x.y >= slow ? 1 : 0]++;
  return { all: l.length, n, names: [`Under ${goal - 1} h`, `${goal - 1} to ${goal} h`, `${goal} h or more`] };
});
function flowCard() {
  const { T, R, P, f, svg, M } = CH, x = flowStats(), title = 'Sleep into the next day'; if (x.all < 20) return { title, wait: `Needs 20 nights with a day after them, ${x.all} so far` };
  const c = ['var(--bad)', 'var(--wake)', 'var(--good)'], left = x.n.map(sum), right = [0, 1, 2].map(j => sum(x.n.map(r => r[j]))), u = 146 / x.all, stack = l => { let y = 12; return l.map(n => { const o = y; y += n * u + 16; return o; }); }, L = stack(left), Q = stack(right), out = [...L], inn = [...Q], X = 96, Z = 214, names = ['Slow day', 'Steady day', 'Full day'];
  let bands = ''; x.n.forEach((r, i) => r.forEach((n, j) => { if (!n) return; const w = n * u, a = out[i], b = inn[j], m = (X + Z) / 2; out[i] += w; inn[j] += w; bands += P(`M${X + 10} ${f(a)}C${m} ${f(a)} ${m} ${f(b)} ${Z - 1} ${f(b)}V${f(b + w)}C${m} ${f(b + w)} ${m} ${f(a + w)} ${X + 10} ${f(a + w)}Z`, c[i], '', 0, 'opacity=".36"'); }));
  const p = i => left[i] >= 5 ? x.n[i][2] / left[i] : null, say = p(0) != null && p(2) != null ? `After ${x.names[2]}, ${pct(p(2))} are full days. After ${x.names[0].toLowerCase()}, ${pct(p(0))} are.` : p(1) != null && p(2) != null ? `After ${x.names[2]}, ${pct(p(2))} are full days. After ${x.names[1]}, ${pct(p(1))} are.` : '';
  return card(title, 'iflow', `Each band is a group of nights, joined to how the day after went, over four months. Full days reach ${S.settings.goodDay}% of what was due and slow days are under half. ${KIND}`, svg(200, bands + left.map((n, i) => n ? R(X, L[i], 9, n * u, 3, c[i]) + T(X - 7, L[i] + n * u / 2 + 1, x.names[i], '', 'end') + T(X - 7, L[i] + n * u / 2 + 15, plural(n, 'night'), 'm', 'end') : '').join('') + right.map((n, j) => n ? R(Z, Q[j], 9, n * u, 3, M) + T(Z + 16, Q[j] + n * u / 2 + 1, names[j], 'b') + T(Z + 16, Q[j] + n * u / 2 + 15, `${n} of ${x.all}`, 'm') : '').join(''), say || title) + foot(say));
}
/* the three days before a late night and the four after it, averaged over every separate one */
const rippleStats = () => once('ripple', () => {
  const g = grid(), late = d => { const e = S.sleep[d], o = e && calc(e).bedOff; return o != null && o >= 45; }, at = g.days.filter((d, i) => i > 5 && late(d) && ![1, 2].some(n => late(addDays(d, -n)))), t = today(), off = [-3, -2, -1, 0, 1, 2, 3];
  if (at.length < 5) return { n: at.length };
  const plain = g.days.filter((d, i) => !late(d) && g.seen(i)), base = avg(plain.map(dayShare)), hrs = avg(plain.map(d => S.sleep[d]?.asleep)), put = fn => off.map(o => { const l = at.map(d => addDays(d, o)).filter(d => d < t).map(fn).filter(y => y != null); return l.length >= 4 ? avg(l) : null; });
  return { n: at.length, base, hrs, habits: put(dayShare), asleep: put(d => S.sleep[d]?.asleep) };
});
function rippleCard() {
  const { T, R, O, P, dash, smooth, svg, A } = CH, x = rippleStats(), title = 'What follows a late night'; if (!x.habits || x.habits.includes(null) || x.asleep.includes(null)) return { title, wait: `Needs 5 separate nights 45 minutes late or more, ${x.n} so far` };
  const X = i => 26 + i * 45, plot = (v, base, c, top, bot, least) => { const lo = Math.min(base, ...v), hi = Math.max(base, ...v), sp = Math.max(least, hi - lo), m = (lo + hi) / 2, y = q => (top + bot) / 2 - (q - m) / sp * (bot - top); return [y, dash(0, y(base), 320, y(base)) + P(smooth(v.map((p, i) => [X(i), y(p)])), 'none', c, 3) + v.map((p, i) => O(X(i), y(p), 4.6, c, 'stroke="var(--surface)" stroke-width="2"')).join('')]; };
  const [y, a] = plot(x.habits, x.base, A, 30, 84, 0.2), [z, b] = plot(x.asleep, x.hrs, 'var(--hours)', 130, 176, 45), back = [4, 5, 6].find(i => x.habits[i] >= x.base - 0.03), dip = x.base - x.habits[3];
  const say = `${dip >= 0.05 ? `Habits drop to ${pct(x.habits[3])} the day after, from a usual ${pct(x.base)}.` : `Habits hold up the day after, at ${pct(x.habits[3])}.`} ${x.hrs - x.asleep[3] >= 10 ? `The late night is ${dur(x.hrs - x.asleep[3], true)} shorter.` : ''} ${dip < 0.05 ? '' : back ? `Back to usual after ${plural(back - 2, 'day')}.` : 'Not back to usual within four days.'}`.replace(/\s+/g, ' ').trim();
  return card(title, 'iripple', `The average of ${x.n} separate late nights in four months, each 45 minutes or more after the plan or your usual goal. The dotted line is an ordinary day. ${KIND}`, svg(222, T(0, 12, 'Habits done', 'b') + T(0, 116, 'Hours asleep', 'b') + R(X(3) - 20, 20, 40, 180, 10, 'var(--bad)', 'opacity=".12"') + a + b + T(X(3), x.habits[3] > x.base ? y(x.habits[3]) - 10 : y(x.habits[3]) + 19, pct(x.habits[3]), 'b', 'middle') + T(X(3), z(x.asleep[3]) + 19, dur(x.asleep[3]), 'b', 'middle') + ['', '', 'before', 'after', '2 days', '3 days', '4 days'].map((s, i) => T(X(i), 215, s, 'm', 'middle')).join(''), say) + foot(say));
}
/* hours, bedtime and the next day for each hashtag, as bars either side of a middle line */
const tagWhole = () => once('tagWhole', () => { const g = grid(), nights = nightList().filter(n => n.i < SPAN); return Object.fromEntries(nightTags().map(tag => [tag, compare(tagList(tag, nights, n => g.seen(n.i) ? dayShare(n.d) : null), { many: MANY, min: tagMin(tag), share: true, least: 0.08 })])); });
function tagTable(l) {
  const { R, line, box } = CH, next = tagWhole(), cut = (c, big, text, less) => { const on = c?.clear, w = c ? clamp(Math.abs(c.d) / big, 0.04, 1) * 28 : 0; return `<span class="cut">${box(64, 14, (on ? R(c.d > 0 ? 32 : 32 - w, 2, w, 10, 3, (c.d > 0) === !less ? 'var(--good)' : 'var(--bad)') : '') + line(32, 0, 32, 14, 'var(--text)', 1))}<i>${on ? text(c.d) : c ? 'no change' : 'too few'}</i></span>`; }, sg = (d, s) => `${d > 0 ? '+' : '−'}${s}`;
  return `<div class="tagt"><div class="hd"><span></span><span>Hours</span><span>Bedtime</span><span>Next day</span></div>${l.map(x => `<button type="button" data-act="hashtag" data-t="${esc(x.tag)}"><span>${esc(x.tag)}<small>${plural(x.n, 'night')}</small></span>${cut(x.asleep, 45, d => sg(d, dur(d)))}${cut(x.bed, 60, d => sg(d, dur(d)), true)}${cut(next[x.tag], 0.3, d => sg(d, `${Math.abs(Math.round(d * 100))} pts`))}</button>`).join('')}</div>`;
}

/* ================= two-week test ================= */
/* before and during for each figure, and what it adds up to */
function verdict(r) {
  const { T, O, P, line, svg, M } = CH, rows = [['Asleep', r.asleep, dur, 120, 1], ['Score', r.score, x => Math.round(x), 30, 1], ['Bedtime', r.bed, fromNight, 120, 0], ['Habits', r.habits, pct, 0.6, 1]].filter(x => x[1].was != null && x[1].now != null); if (!rows.length) return '';
  const better = ([, y, , , up]) => y.c?.clear ? ((y.now > y.was) === !!up ? 1 : -1) : 0, ups = rows.filter(x => better(x) > 0).length, downs = rows.filter(x => better(x) < 0).length, say = ups && !downs ? 'Worth keeping' : downs && !ups ? 'Better without it' : ups ? 'Mixed' : 'No clear difference';
  const body = rows.map((x, i) => { const [n, y, fm, span] = x, m = (y.was + y.now) / 2, X = v => 196 + clamp((v - m) / span, -0.5, 0.5) * 200, Y = 26 + i * 40, k = better(x), c = k > 0 ? 'var(--good)' : k < 0 ? 'var(--bad)' : M, a = X(y.was), b = X(y.now), near = Math.abs(a - b) < 46, la = near ? (a + b) / 2 - (a <= b ? 24 : -24) : a, lb = near ? (a + b) / 2 + (a <= b ? 24 : -24) : b; return T(0, Y + 4, n) + line(78, Y, 316, Y) + line(a, Y, b, Y, c, 6, 'opacity=".45"') + O(a, Y, 6, 'var(--surface)', `stroke="${M}" stroke-width="2.5"`) + O(b, Y, 7, c) + T(la, Y - 13, fm(y.was), 'm', 'middle') + T(lb, Y - 13, fm(y.now), 'b', 'middle'); }).join('');
  return `<p class="verdict">${say}</p>${svg(rows.length * 40 + 2, body, `${say}. ${rows.map(([n, y, fm]) => `${n} ${fm(y.was)} before, ${fm(y.now)} during`).join('. ')}`)}<div class="chart-key pad"><span><i class="ringk round" style="--c:var(--text-3)"></i>Before</span><span><i class="dotk" style="--c:var(--good)"></i>During, better</span>${downs ? '<span><i class="dotk" style="--c:var(--bad)"></i>During, worse</span>' : ''}<span><i class="dotk" style="--c:var(--text-3)"></i>No clear change</span></div>`;
}
