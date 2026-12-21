'use strict';
/* Anna's Habit Tracker: habits (with flexible schedules), a monthly completion table, and sleep tracking.
   Everything is saved in this browser (localStorage); cloud.js keeps a copy in a Google account if signed in. No build step. */

/* ================= storage ================= */
const KEY = 'habit-tracker-v1';
const fresh = () => ({ v: 1, yn: 1, habits: [], checks: {}, counts: {}, sleep: {}, naps: [], plans: {}, settings: { theme: 'system', palette: 'night', margin: 15, goodDay: 80, group: 'off', goalBed: '22:30', goalWake: '07:00', goalHours: 480 } });
/* a saved copy from any version, with whatever it lacks filled in */
function adopt(s) {
  const f = fresh();
  if (!s.yn) s = { ...s, counts: yesNo(s) };
  return { ...f, ...s, v: 1, yn: 1, counts: s.counts || {}, naps: s.naps || [], plans: s.plans || {}, settings: { ...f.settings, ...(s.settings || {}) } };
}
/* habits to cut back on used to be a count a day, where nothing logged meant none. They are now did it (1) or didn't (0),
   so fill in the days gone by to keep the record as it was */
function yesNo(s) {
  const counts = {};
  for (const d in s.counts) for (const id in s.counts[d]) (counts[d] ||= {})[id] = s.counts[d][id] ? 1 : 0;
  for (const h of (s.habits || []).filter(h => h.kind === 'reduce')) for (let d = h.start; d < today(); d = addDays(d, 1)) (counts[d] ||= {})[h.id] ??= 0;
  return counts;
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v) return adopt(s);
  } catch (e) { /* fall through to a fresh store */ }
  return fresh();
}
function store() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: storage is full or blocked'); } }
function save() { store(); window.Cloud?.changed(); }   // cloud.js uploads it when signed in

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const avg = a => { const v = a.filter(x => x != null && !Number.isNaN(x)); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null; };
const sum = a => a.reduce((p, c) => p + (c || 0), 0);

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);   // b minus a, in days
const dow = s => (parse(s).getDay() + 6) % 7;                          // Monday = 0
const weekStart = s => addDays(s, -dow(s));
const monthStart = s => s.slice(0, 8) + '01';
const monthEnd = s => { const d = parse(s); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
const dim = s => Number(monthEnd(s).slice(8));
const fmtDay = s => { const d = parse(s); return `${DOW[dow(s)]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
const fmtLong = s => { const d = parse(s); return `${DOW_LONG[dow(s)]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const fmtMonth = s => { const d = parse(s); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
/* a night is named by both its dates: "Sun 20 to Mon 21 Dec" (s is the morning) */
const fmtNight = s => { const p = addDays(s, -1); return `${p.slice(0, 7) === s.slice(0, 7) ? fmtDay(p).replace(/ \w+$/, '') : fmtDay(p)} to ${fmtDay(s)}`; };
function relDay(s) {
  const n = dayDiff(today(), s);
  if (n === 0) return 'Today';
  if (n === -1) return 'Yesterday';
  if (n === 1) return 'Tomorrow';
  return fmtDay(s);
}

/* times are "HH:MM" strings; minutes since midnight */
const tmin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const tstr = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/* bedtimes are compared on a clock that starts at midday, so 23:30 and 00:30 are an hour apart, not 23 */
const nightMin = t => (tmin(t) - 720 + 1440) % 1440;
const fromNight = m => tstr(m + 720);
const wrap = m => ((m + 720) % 1440 + 1440) % 1440 - 720;              // into -720..719
function dur(min, long) {
  if (min == null) return '–';
  const m = Math.round(Math.abs(min)), h = Math.floor(m / 60), r = m % 60;
  if (long) return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
  return h ? (r ? `${h}h ${pad(r)}m` : `${h}h`) : `${r}m`;
}
/* "25 min late", "1 h 5 min early", "on time" */
function offText(d, long = true) {
  if (d == null) return '–';
  const r = Math.round(d);
  if (r === 0) return 'on time';
  return `${dur(r, long)} ${r > 0 ? 'late' : 'early'}`;
}
const offShort = d => d == null ? '–' : (Math.round(d) === 0 ? '0' : (d > 0 ? '+' : '−') + dur(d));
const offClass = d => d == null ? '' : (Math.abs(d) <= S.settings.margin ? 'ok-t' : d > 0 ? 'late-t' : 'early-t');
const scoreColour = s => s == null ? 'var(--fill-2)' : s >= 80 ? 'var(--good)' : s >= 60 ? 'var(--ok)' : 'var(--bad)';

const ICON = {
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z"/></svg>',
};

let S = load();

/* ================= habits ================= */
const COLOURS = ['#FF2D55', '#FF9500', '#FFCC00', '#34C759', '#00C7BE', '#007AFF', '#5856D6', '#AF52DE'];
const COLOUR_NAMES = ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Indigo', 'Purple'];
/* a habit keeps its colour's place in the list; the theme decides the exact shade (--h0 to --h7 in the CSS) */
const shade = c => { const i = COLOURS.indexOf(c); return i < 0 ? c : `var(--h${i})`; };
const hc = h => shade(h.color);
const gdot = c => `<i class="gdot" style="--c:${c}" aria-hidden="true"></i>`;
const SLEEP_GOALS = [['Bedtime', 'onBed', 'var(--bed)'], ['Wake time', 'onWake', 'var(--wake)'], ['Hours asleep', 'onHours', 'var(--hours)']];

const isFlex = h => h.freq.type === 'weekly' || h.freq.type === 'monthly';
const active = (h, s) => s >= h.start && (!h.end || s <= h.end) && (!h.archived || s < h.archived);
/* the last day a habit runs (its end date, or the day before it was archived), or null */
const lastDay = h => { const x = h.archived ? addDays(h.archived, -1) : null; return h.end && (!x || h.end < x) ? h.end : x; };
const upTo = h => { const t = today(), l = lastDay(h); return l && l < t ? l : t; };
const isDone = (h, s) => (S.checks[s] || []).includes(h.id);
function scheduled(h, s) {
  const f = h.freq;
  if (f.type === 'daily') return true;
  if (f.type === 'days') return f.days.includes(dow(s));
  if (f.type === 'interval') { const d = dayDiff(h.start, s); return d >= 0 && d % f.every === 0; }
  return false;
}
function period(h, s) {
  if (h.freq.type === 'weekly') { const a = weekStart(s); return [a, addDays(a, 6)]; }
  return [monthStart(s), monthEnd(s)];
}
function countIn(h, a, b) {
  let n = 0;
  for (const d in S.checks) if (d >= a && d <= b && S.checks[d].includes(h.id)) n++;
  return n;
}
function describe(h) {
  const f = h.freq;
  switch (f.type) {
    case 'daily': return 'Every day';
    case 'days': {
      const d = [...f.days].sort();
      if (d.length === 5 && d.join() === '0,1,2,3,4') return 'Weekdays';
      if (d.length === 2 && d.join() === '5,6') return 'Weekends';
      return d.map(i => DOW[i]).join(', ');
    }
    case 'weekly': return f.n === 1 ? 'Once a week' : `${f.n} times a week`;
    case 'monthly': return f.n === 1 ? 'Once a month' : `${f.n} times a month`;
    case 'interval': return f.every === 2 ? 'Every other day' : `Every ${f.every} days`;
  }
  return '';
}
function toggle(h, s) {
  const list = S.checks[s] || (S.checks[s] = []);
  const i = list.indexOf(h.id);
  if (i >= 0) list.splice(i, 1); else list.push(h.id);
  if (!list.length) delete S.checks[s];
  save();
  return i < 0;
}
/* ---- habits you are cutting back on: each day is did it (1), didn't (0) or not answered yet ---- */
const isReduce = h => h.kind === 'reduce';
const builds = () => S.habits.filter(h => !isReduce(h));
const reduces = () => S.habits.filter(isReduce);
const did = (h, s) => { const v = S.counts[s]?.[h.id]; return v == null ? null : v > 0; };
function setDid(h, s, v) {
  const day = S.counts[s] || (S.counts[s] = {});
  if (v == null) delete day[h.id]; else day[h.id] = v ? 1 : 0;
  if (!Object.keys(day).length) delete S.counts[s];
  save();
}
/* days answered in a range, and on how many of them it was done */
function didIn(h, a, b) {
  let n = 0, did = 0;
  for (const d in S.counts) { const v = S.counts[d][h.id]; if (d >= a && d <= b && v != null) { n++; if (v) did++; } }
  return { n, did };
}
/* days without it since the last time, counting only days that were answered */
function clearRun(h) {
  let n = 0;
  for (let d = upTo(h), i = 0; i < 1500 && d >= h.start; i++, d = addDays(d, -1)) { const v = did(h, d); if (v) break; if (v === false) n++; }
  return n;
}
const runText = n => n ? `${n} ${n === 1 ? 'day' : 'days'} without it` : '';
/* the last 8 weeks (oldest first), and whether it is happening on a smaller share of days: the last 4 weeks against the 4 before */
function reduceTrend(h) {
  const t = upTo(h), ws = weekStart(t);
  const weeks = Array.from({ length: 8 }, (_, i) => { const a = addDays(ws, -7 * (7 - i)); return { a, n: a >= weekStart(h.start) ? didIn(h, a, addDays(a, 6)).did : null }; });
  const recent = didIn(h, addDays(t, -27), t), before = didIn(h, addDays(t, -55), addDays(t, -28));
  const enough = recent.n >= 7 && before.n >= 7;
  let verdict = 'steady', pct = null;
  if (enough) {
    if (!before.did) verdict = recent.did ? 'up' : 'clear';
    else { pct = recent.did / recent.n / (before.did / before.n) - 1; verdict = pct <= -0.1 ? 'down' : pct >= 0.1 ? 'up' : 'steady'; }
  }
  return { weeks, recent, before, verdict, pct, enough };
}
/* ---- topics: one per habit, picked from these or typed in; anything typed is remembered because a habit uses it ---- */
const TOPICS = ['Exercise', 'Mental', 'Health', 'Study', 'Home', 'Food', 'Social'];
const allTopics = () => [...new Set([...TOPICS, ...S.habits.map(h => h.topic).filter(Boolean)])];
const topicTag = h => h.topic ? `<b class="topic">#${esc(h.topic)}</b>` : '';
function streak(h) {
  const t = today();
  if (!isFlex(h)) {
    let n = 0;
    for (let d = upTo(h), i = 0; i < 1500 && d >= h.start; i++, d = addDays(d, -1)) {
      if (!scheduled(h, d)) continue;
      if (isDone(h, d)) n++; else if (d !== t) break;
    }
    return n;
  }
  let n = 0, [a, b] = period(h, upTo(h));
  for (let i = 0; i < 300 && b >= h.start; i++) {
    if (countIn(h, a, b) >= h.freq.n) n++; else if (i > 0) break;
    [a, b] = period(h, addDays(a, -1));
  }
  return n;
}
function streakText(h) {
  const n = streak(h);
  if (!n) return '';
  const u = h.freq.type === 'weekly' ? 'week' : h.freq.type === 'monthly' ? 'month' : h.freq.type === 'daily' ? 'day' : null;
  return u ? `${n}-${u} streak` : `${n} in a row`;
}
function nextDue(h, s) {
  for (let i = 1; i <= 62; i++) { const d = addDays(s, i); if (active(h, d) && scheduled(h, d)) return d; }
  return null;
}
/* how a habit stands on one day: what group it falls in on the Today view */
function standing(h, s) {
  if (!isFlex(h)) return { group: scheduled(h, s) ? 'due' : 'rest' };
  const [a, b] = period(h, s);
  const got = countIn(h, a, b), before = got - (isDone(h, s) ? 1 : 0);
  return { group: before < h.freq.n ? 'due' : 'met', got, need: h.freq.n };
}
/* the share of a habit done across a range of days, up to today. Fixed schedules: done on due days / due days.
   Flexible ones: ticks against the target, pro rata for the part of the range that has passed. */
function score(h, a, b) {
  const t = today(), end = b < t ? b : t;
  const from = a > h.start ? a : h.start;
  const l = lastDay(h), to = l && l < end ? l : end;
  if (to < from) return null;
  if (!isFlex(h)) {
    let due = 0, done = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (scheduled(h, d)) { due++; if (isDone(h, d)) done++; }
    return due ? { num: done, den: due, pct: done / due, done } : null;
  }
  const days = dayDiff(from, to) + 1;
  const done = countIn(h, from, to);
  const target = h.freq.type === 'weekly' ? h.freq.n * days / 7 : h.freq.n * days / dim(a);
  return { num: Math.min(done, target), den: target, pct: Math.min(1, done / Math.max(target, 0.0001)), done };
}

/* ================= sleep ================= */
/* An entry is keyed by the morning you woke up. Fields: score, tBed, tWake (planned times), aBed, aWake (actual
   times), asleep (minutes, typed in from Apple Health; never worked out from the times), gHours (the hours goal for
   that night, in minutes), tags (what affected it), note, planned (false when no plan was
   made for the night, so its planned times are the usual goals).
   S.plans holds a plan made ahead with Plan tonight, by the same key, until that night is logged. */
const goalHours = e => (e && e.gHours) || S.settings.goalHours;
function calc(e) {
  if (!e) return null;
  const asleep = e.asleep != null ? e.asleep : null;
  const bedOff = e.tBed && e.aBed ? nightMin(e.aBed) - nightMin(e.tBed) : null;
  const wakeOff = e.tWake && e.aWake ? wrap(tmin(e.aWake) - tmin(e.tWake)) : null;
  const goal = goalHours(e);
  const m = S.settings.margin;
  const onBed = bedOff != null && Math.abs(bedOff) <= m, onWake = wakeOff != null && Math.abs(wakeOff) <= m;
  const onHours = asleep != null && asleep >= goal - m;
  return { asleep, bedOff, wakeOff, goal, vsGoal: asleep != null ? asleep - goal : null, onBed, onWake, onHours, hits: onBed + onWake + onHours };
}
function rangeStats(a, b) {
  const rows = [];
  for (let d = a; d <= b; d = addDays(d, 1)) if (S.sleep[d]) rows.push({ d, e: S.sleep[d], c: calc(S.sleep[d]) });
  const nights = rows.length;
  if (!nights) return { nights, rows };
  const beds = rows.filter(r => r.e.aBed).map(r => nightMin(r.e.aBed));
  const bedAvg = avg(beds);
  const sd = beds.length > 1 ? Math.sqrt(avg(beds.map(x => (x - bedAvg) ** 2))) : null;
  const n = k => rows.filter(r => r.c[k]).length;
  return {
    nights, rows,
    score: avg(rows.map(r => r.e.score)),
    asleep: avg(rows.map(r => r.c.asleep)),
    goal: avg(rows.map(r => r.c.goal)),
    vsGoal: avg(rows.map(r => r.c.vsGoal)),
    debt: sum(rows.map(r => r.c.vsGoal)),
    bed: bedAvg, wake: avg(rows.filter(r => r.e.aWake).map(r => tmin(r.e.aWake))),
    tBed: avg(rows.filter(r => r.e.tBed).map(r => nightMin(r.e.tBed))), tWake: avg(rows.filter(r => r.e.tWake).map(r => tmin(r.e.tWake))),
    bedOff: avg(rows.map(r => r.c.bedOff)), wakeOff: avg(rows.map(r => r.c.wakeOff)),
    bedAbs: avg(rows.map(r => r.c.bedOff == null ? null : Math.abs(r.c.bedOff))),
    wakeAbs: avg(rows.map(r => r.c.wakeOff == null ? null : Math.abs(r.c.wakeOff))),
    onBed: n('onBed'), onWake: n('onWake'), onHours: n('onHours'), hits: sum(rows.map(r => r.c.hits)), goals: nights * 3,
    sd,
  };
}

/* what people pick from when a night went well or badly; anything they add is remembered because a night uses it */
const REASONS = ['Late revision', 'Phone in bed', 'Caffeine', 'Stress', 'Late meal', 'Noise', 'Too hot', 'Nap in the day', 'Exercise', 'Ill', 'Travel', 'Period'];
const usedTags = () => { const n = {}; for (const d in S.sleep) for (const x of S.sleep[d].tags || []) n[x] = (n[x] || 0) + 1; return n; };
const allTags = () => [...new Set([...REASONS, ...Object.keys(usedTags())])];
/* how often each reason comes up from a date on, and how those nights compare with the rest */
function reasonStats(from) {
  const rows = Object.keys(S.sleep).filter(d => d >= from).map(d => S.sleep[d]);
  const has = (e, x) => (e.tags || []).includes(x);
  const names = [...new Set(rows.flatMap(e => e.tags || []))];
  return { nights: rows.length, list: names.map(name => {
    const on = rows.filter(e => has(e, name)), off = rows.filter(e => !has(e, name));
    const enough = on.length >= 3 && off.length >= 3;
    return { name, n: on.length, score: enough ? avg(on.map(e => e.score)) - avg(off.map(e => e.score)) : null,
      asleep: enough && on.some(e => e.asleep != null) && off.some(e => e.asleep != null) ? avg(on.map(e => e.asleep)) - avg(off.map(e => e.asleep)) : null };
  }).sort((p, q) => q.n - p.n || p.name.localeCompare(q.name)) };
}
/* naps are kept apart from the nights: they never count towards the night's sleep goals */
const napLen = (a, b) => a && b ? (tmin(b) - tmin(a) + 1440) % 1440 : null;
const napsIn = (a, b) => S.naps.filter(n => n.d >= a && n.d <= b).sort((p, q) => (p.d + p.start).localeCompare(q.d + q.start));
/* the morning that tonight ends on: before 05:00 the night has already begun */
const tonight = () => new Date().getHours() < 5 ? today() : addDays(today(), 1);

/* ================= view state ================= */
const V = { tab: 'today', day: today(), month: monthStart(today()), week: weekStart(today()), hist: 14, tag: null, range: 30 };
const app = $('#app');

/* Update the page in place: only what changed is touched, so glass panels that did not change keep their layers
   (no repaint of the blur) and a tick animates on the same element. A different screen is swapped whole. */
function morph(a, b) {
  if (a.nodeType !== 1 || a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) { a.replaceWith(b); return; }
  if (a.classList.contains('glass')) for (const k of ['--px', '--py']) { const v = a.style.getPropertyValue(k); if (v) b.style.setProperty(k, v); }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  const bc = [...b.childNodes];
  [...a.childNodes].forEach((n, i) => { if (!n.isEqualNode(bc[i])) morph(n, bc[i]); });
}
function render() {
  const fn = { today: renderToday, month: renderMonth, sleep: renderSleep, settings: renderSettings }[V.tab];
  const next = document.createElement('div');
  next.className = 'view'; next.dataset.tab = V.tab;
  next.innerHTML = fn();
  const cur = app.firstElementChild;
  if (cur && cur.dataset.tab === V.tab) morph(cur, next); else app.replaceChildren(next);
  $$('.tab').forEach((b, i) => {
    const on = b.dataset.tab === V.tab;
    b.setAttribute('aria-current', on ? 'page' : 'false');
    if (on) $('#tabbar').style.setProperty('--i', i);
  });
  afterRender();
}
function go(tab) {
  if (tab === V.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  V.tab = tab;
  if (tab === 'settings') window.Cloud?.warm();
  history.replaceState(null, '', '#' + tab);
  window.scrollTo(0, 0);
  render();
}

/* ================= Today ================= */
function renderToday() {
  const s = V.day, t = today();
  const all = S.habits.filter(h => active(h, s));
  const list = all.filter(h => !isReduce(h)), cuts = all.filter(isReduce);
  const head = `
    <header class="head">
      <div><p class="eyebrow">${esc(fmtLong(s))}</p><h1>${esc(relDay(s))}</h1></div>
      <div class="head-actions">
        <button class="btn glassy icon-btn" data-act="day" data-n="-1" aria-label="Previous day">${ICON.left}</button>
        ${s < t ? `<button class="btn glassy icon-btn" data-act="day" data-n="1" aria-label="Next day">${ICON.right}</button>` : ''}
        <button class="btn primary icon-btn" data-act="new-habit" aria-label="Add a habit">${ICON.plus}</button>
      </div>
    </header>`;
  if (!S.habits.length) {
    return head + `<section class="glass card empty"><h2>No habits yet</h2>
      <p>Add habits to build (daily, on set days, a few times a week or month, or every few days) and habits you want to cut back on.</p>
      <button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;
  }
  const groups = { due: [], met: [], rest: [] };
  for (const h of list) groups[standing(h, s).group].push(h);
  const due = groups.due.length, done = groups.due.filter(h => isDone(h, s)).length;
  const pct = due ? done / due : 1;
  const C = 2 * Math.PI * 37;
  const extra = [...groups.met, ...groups.rest].filter(h => isDone(h, s)).length;
  const cutLine = cuts.length ? `<div class="muted">Cutting back: ${cuts.filter(h => did(h, s) === false).length} of ${cuts.length} avoided</div>` : '';
  const goal = S.settings.goodDay, good = due > 0 && pct * 100 >= goal;
  const msg = !due ? 'Nothing due. A rest day.' : done === due ? 'All done. Lovely work.' : good ? `A good day already. ${due - done} left if you want` : `${Math.ceil(due * goal / 100 - 1e-9) - done} more for a good day (${goal}%)`;
  const best = list.map(h => ({ h, n: streak(h) })).sort((a, b) => b.n - a.n)[0];
  const summary = `
    <section class="glass card summary">
      <div class="ring${good ? ' good' : ''}"><svg viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="37"/><circle class="val" cx="42" cy="42" r="37" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><div class="pct">${Math.round(pct * 100)}%</div></div>
      <div>
        <div class="big">${due ? `${done} of ${due} done` : 'Free day'}</div>
        <div class="muted">${esc(msg)}${extra ? `, plus ${extra} extra` : ''}</div>
        ${best && best.n ? `<div class="muted">Best streak: ${esc(best.h.name)}, ${best.n}</div>` : ''}${cutLine}
      </div>
    </section>`;
  const sec = (title, arr, hint) => arr.length ? `
    <section class="glass card flush"><h2 class="ch">${title} <span class="count">${arr.length}</span></h2>${arr.map(h => habitRow(h, s, hint)).join('')}</section>` : '';
  /* with grouping on, Due is split under its topics, in the order they come up, with untagged habits last */
  const byTopic = [...new Set(groups.due.map(h => h.topic || ''))].sort((p, q) => !p - !q);
  const dueSec = S.settings.group !== 'on' || !groups.due.some(h => h.topic) ? sec('Due', groups.due) : `
    <section class="glass card flush"><h2 class="ch">Due <span class="count">${groups.due.length}</span></h2>${byTopic.map(x => `<h3 class="sub">${x ? esc(x) : 'No topic'}</h3>${groups.due.filter(h => (h.topic || '') === x).map(h => habitRow(h, s, false, true)).join('')}`).join('')}</section>`;
  const cutSec = cuts.length ? `
    <section class="glass card flush"><h2 class="ch">Cutting back <span class="count">${cuts.length}</span></h2>${cuts.map(h => reduceRow(h, s)).join('')}</section>` : '';
  return head + summary + dueSec + sec('Target met', groups.met) + cutSec + sec('Not due', groups.rest, true);
}
function reduceRow(h, s) {
  const v = did(h, s), wk = didIn(h, weekStart(s), s).did;
  const bits = [topicTag(h), wk ? `${wk} ${wk === 1 ? 'day' : 'days'} this week` : '', s === today() && runText(clearRun(h)) ? `<span class="streak">${runText(clearRun(h))}</span>` : ''].filter(Boolean);
  const opt = (x, l) => `<button type="button" class="yn ${x ? 'yes' : 'no'}" data-act="did" data-id="${h.id}" data-d="${s}" data-v="${x}" aria-pressed="${v === !!x}" aria-label="${esc(h.name)}: ${l}">${l}</button>`;
  return `<div class="hrow rrow" style="--c:${hc(h)}">
    ${gdot(hc(h))}
    <div class="hmeta"><div class="hname"><span class="tx">${esc(h.name)}</span></div><div class="hsub">${bits.map(b => `<span>${b}</span>`).join('')}</div></div>
    <div class="ynbox" role="group" aria-label="${esc(h.name)}">${opt(0, 'Didn’t')}${opt(1, 'Did it')}</div>
    <button class="more" data-act="edit-habit" data-id="${h.id}" aria-label="Edit ${esc(h.name)}">${ICON.more}</button>
  </div>`;
}
function habitRow(h, s, rest, grouped) {
  const done = isDone(h, s), st = standing(h, s);
  const bits = [grouped ? '' : topicTag(h), esc(describe(h))].filter(Boolean);
  if (isFlex(h)) bits.push(`${st.got} of ${st.need} this ${h.freq.type === 'weekly' ? 'week' : 'month'}`);
  if (rest && !isFlex(h)) { const n = nextDue(h, s); if (n) bits.push(`next ${esc(relDay(n).toLowerCase() === 'tomorrow' ? 'tomorrow' : fmtDay(n))}`); }
  const sk = streakText(h);
  if (sk) bits.push(`<span class="streak">${sk}</span>`);
  let dots = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(s, -i);
    const cls = !active(h, d) ? 'off' : isDone(h, d) ? 'on' : (!isFlex(h) && !scheduled(h, d)) ? 'off' : '';
    dots += `<i class="${cls}" title="${esc(fmtDay(d))}"></i>`;
  }
  return `<div class="hrow${done ? ' done' : ''}" style="--c:${hc(h)}">
    <button class="check" style="--c:${hc(h)}" aria-pressed="${done}" data-act="tick" data-id="${h.id}" data-d="${s}" aria-label="${esc(h.name)}: ${done ? 'done' : 'not done'}">${ICON.check}</button>
    <div class="hmeta"><div class="hname"><span class="tx">${esc(h.name)}</span></div><div class="hsub">${bits.map(b => `<span>${b}</span>`).join('')}</div></div>
    <div class="dots" aria-hidden="true">${dots}</div>
    <button class="more" data-act="edit-habit" data-id="${h.id}" aria-label="Edit ${esc(h.name)}">${ICON.more}</button>
  </div>`;
}

/* ================= Month ================= */
function cellState(h, d, t) {
  if (!active(h, d)) return 'pre';
  const done = isDone(h, d);
  if (done) return 'done';
  if (isFlex(h)) return d > t ? 'future open' : 'open';
  if (!scheduled(h, d)) return d > t ? 'future off' : 'off';
  if (d > t) return 'future due';
  return d === t ? 'due' : 'miss';
}
function renderMonth() {
  const a = V.month, b = monthEnd(a), t = today(), n = dim(a);
  const inMonth = h => h.start <= b && (!lastDay(h) || lastDay(h) >= a);
  const habits = builds().filter(inMonth), cuts = reduces().filter(inMonth);
  const nights = Object.keys(S.sleep).filter(d => d >= a && d <= b);
  const head = `
    <header class="head">
      <div><h1>${esc(fmtMonth(a))}</h1></div>
      <div class="head-actions">
        <button class="btn glassy icon-btn" data-act="month" data-n="-1" aria-label="Previous month">${ICON.left}</button>
        ${monthStart(t) > a ? `<button class="btn glassy icon-btn" data-act="month" data-n="1" aria-label="Next month">${ICON.right}</button>` : ''}
      </div>
    </header>`;
  if (!habits.length && !cuts.length && !nights.length) return head + `<section class="glass card empty"><h2>Nothing to show for ${esc(fmtMonth(a))}</h2><p>Habits and sleep goals appear here as a table, one row each, with a mark for every day.</p><button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;

  const days = Array.from({ length: n }, (_, i) => addDays(a, i));
  const past = days.filter(d => d <= t);
  /* building */
  const sc = habits.map(h => ({ h, s: score(h, a, b) }));
  const num = sum(sc.map(x => x.s ? x.s.num : 0)), den = sum(sc.map(x => x.s ? x.s.den : 0));
  const buildPct = den ? num / den : null;
  const daily = days.map(d => {
    if (d > t) return null;
    let due = 0, done = 0;
    for (const h of habits) {
      if (!active(h, d)) continue;
      const dn = isDone(h, d);
      if (isFlex(h)) { if (dn) { due++; done++; } }
      else if (scheduled(h, d)) { due++; if (dn) done++; }
    }
    return due ? done / due : null;
  });
  const goal = S.settings.goodDay, isGood = x => x != null && x * 100 >= goal;
  const goodDays = daily.filter(isGood).length;
  /* cutting back: the share of answered days without it, and the month so far against the same days last month */
  let inDays = 0, allDays = 0;
  for (const h of cuts) for (const d of past) if (active(h, d) && did(h, d) != null) { allDays++; if (!did(h, d)) inDays++; }
  const cutPct = allDays ? inDays / allDays : null;
  const prevA = monthStart(addDays(a, -1)), span = past.length;
  const cutNow = sum(cuts.map(h => didIn(h, a, past[past.length - 1] || a).did));
  const cutPrev = span ? sum(cuts.map(h => didIn(h, prevA, addDays(prevA, Math.min(span, dim(prevA)) - 1)).did)) : 0;
  /* sleep goals */
  const ms = rangeStats(a, b);
  const sleepPct = ms.nights ? ms.hits / ms.goals : null;
  const parts = [buildPct, cutPct, sleepPct].filter(x => x != null);
  const overall = parts.length ? avg(parts) : null;
  const ov = (name, x, sub) => x == null ? '' : `<div class="ov"><span>${name}<small>${sub}</small></span><b>${Math.round(x * 100)}%</b></div>`;
  const cutSub = !span || cutNow === cutPrev ? `did it ${cutNow} ${cutNow === 1 ? 'time' : 'times'}` : `did it ${cutNow} ${cutNow === 1 ? 'time' : 'times'}, ${Math.abs(cutNow - cutPrev)} ${cutNow < cutPrev ? 'fewer' : 'more'} than last month`;
  const stats = `
    <section class="glass card overall">
      <div class="ring"><svg viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="37"/><circle class="val" cx="42" cy="42" r="37" stroke-dasharray="${2 * Math.PI * 37}" stroke-dashoffset="${2 * Math.PI * 37 * (1 - (overall || 0))}"/></svg><div class="pct">${overall == null ? '–' : Math.round(overall * 100) + '%'}</div></div>
      <div class="ov-list">
        <h2>All goals together</h2>
        ${ov('Habits done', buildPct, `${goodDays} good ${goodDays === 1 ? 'day' : 'days'} (${goal}% or more)`)}
        ${ov('Cutting back, avoided', cutPct, cutSub)}
        ${ov('Sleep goals hit', sleepPct, `${ms.hits} of ${ms.goals}, ${dur(ms.asleep)} asleep on average`)}
      </div>
    </section>`;

  const th = days.map(d => {
    const w = dow(d);
    return `<th class="${d === t ? 'today' : ''}${w > 4 ? ' wkend' : ''}"><span class="wd">${DOW[w][0]}</span><span class="dn">${Number(d.slice(8))}</span></th>`;
  }).join('');
  const tdc = d => d === t ? ' class="today-col"' : '';
  /* two halves side by side, so nothing scrolls under the names and the glass stays clear. Row heights are fixed in the CSS. */
  let names = '', rows = '';
  const group = title => { names += `<div class="mn grp">${title}</div>`; rows += `<tr class="grp"><td colspan="${n}"></td></tr>`; };
  const row = (dot, name, sub, cells) => { names += `<div class="mn"><div class="n">${dot}<span class="tx">${name}</span></div><div class="f">${sub}</div></div>`; rows += `<tr>${cells}</tr>`; };
  const still = d => `<td${tdc(d)}><button class="cell dot" disabled aria-hidden="true"></button></td>`;
  if (habits.length) {
    group('Building');
    for (const { h, s } of sc) {
      const cells = days.map(d => {
        const st = cellState(h, d, t);
        if (st.includes('pre') || st.includes('future')) return still(d);
        return `<td${tdc(d)}><button class="cell ${st}" style="--c:${hc(h)}" data-act="cell" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}, ${esc(fmtDay(d))}: ${{ done: 'done', open: 'not done', off: 'not due', due: 'due', miss: 'missed' }[st]}">${st === 'done' ? ICON.check : ''}</button></td>`;
      }).join('');
      row(gdot(hc(h)), esc(h.name), s ? `<b>${Math.round(s.pct * 100)}%</b> ${isFlex(h) ? `${s.done} ${s.done === 1 ? 'time' : 'times'}` : `${s.num} of ${s.den}`}` : esc(describe(h)), cells);
    }
    row('', 'Each day', `green from ${goal}%`, daily.map((x, i) => `<td${tdc(days[i])}>${x == null ? '' : `<div class="daybar${isGood(x) ? ' good' : ''}" title="${Math.round(x * 100)}%"><span style="height:${Math.max(8, x * 100)}%"></span></div>`}</td>`).join(''));
  }
  if (cuts.length) {
    group('Cutting back');
    for (const h of cuts) {
      const cells = days.map(d => {
        if (!active(h, d) || d > t) return still(d);
        const v = did(h, d);
        return `<td${tdc(d)}><button class="cell ${v == null ? 'off' : v ? 'did' : 'done'}" style="--c:${hc(h)}" data-act="rcell" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}, ${esc(fmtDay(d))}: ${v == null ? 'not answered' : v ? 'did it' : 'avoided'}">${v == null ? '' : v ? ICON.cross : ICON.check}</button></td>`;
      }).join('');
      const m = didIn(h, a, b);
      row(gdot(hc(h)), esc(h.name), m.n ? `<b>${Math.round((1 - m.did / m.n) * 100)}%</b> avoided` : 'nothing yet', cells);
    }
  }
  if (nights.length || S.habits.length) {
    group('Sleep goals');
    for (const [name, key, c] of SLEEP_GOALS) {
      const cells = days.map(d => {
        if (d > t) return still(d);
        const e = S.sleep[d], hit = e && calc(e)[key];
        return `<td${tdc(d)}><button class="cell ${!e ? 'off' : hit ? 'done' : 'miss'}" style="--c:var(--good)" data-act="scell" data-d="${d}" aria-label="${name}, night of ${esc(fmtNight(d))}: ${!e ? 'not logged' : hit ? 'hit' : 'missed'}">${hit ? ICON.check : ''}</button></td>`;
      }).join('');
      row(gdot(c), name, ms.nights ? `<b>${Math.round(ms[key] / ms.nights * 100)}%</b> ${ms[key]} of ${ms.nights}` : 'no nights yet', cells);
    }
  }
  const table = `
    <section class="glass card flush">
      <div class="mgrid">
        <div class="mnames"><div class="mn hd"></div>${names}</div>
        <div class="mscroll" id="mwrap"><table class="mtable"><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table></div>
      </div>
      <div class="legend">
        <span><i class="cell done" style="--c:var(--good)">${ICON.check}</i>Done${cuts.length ? ' or avoided' : ''}</span>
        <span><i class="cell miss"></i>Missed</span>
        <span><i class="cell due"></i>Due today</span>
        <span><i class="cell off"></i>Nothing due or logged</span>
        ${cuts.length ? `<span><i class="cell did">${ICON.cross}</i>Did it</span>` : ''}
      </div>
    </section>`;

  const ranked = sc.filter(x => x.s).sort((p, q) => q.s.pct - p.s.pct);
  const bars = habits.length ? `
    <section class="glass card"><h2>Building</h2><div class="bars">${ranked.map(({ h, s }) => `
      <div class="hbar" style="--c:${hc(h)}"><div class="top"><span>${esc(h.name)}</span><span>${Math.round(s.pct * 100)}%</span></div><div class="tr"><span style="width:${s.pct * 100}%"></span></div></div>`).join('') || '<p class="muted">No days have passed yet.</p>'}
    </div></section>` : '';
  const cutCards = cuts.map(cutCard).join('');
  const sl = ms.nights ? `
    <section class="glass card"><h2>Sleep goals</h2><div class="bars">${SLEEP_GOALS.map(([l, k, c]) => `
      <div class="hbar" style="--c:${c}"><div class="top"><span>${l}</span><span>${ms[k]} of ${ms.nights}, ${Math.round(ms[k] / ms.nights * 100)}%</span></div><div class="tr"><span style="width:${ms[k] / ms.nights * 100}%"></span></div></div>`).join('')}
    </div><p class="small muted" style="margin:12px 0 0">A goal counts as hit when the time is within ${S.settings.margin} min of the plan, or the hours asleep are no more than ${S.settings.margin} min under the goal.</p></section>` : '';
  return head + stats + table + bars + cutCards + sl;
}
function cutCard(h) {
  const tr = reduceTrend(h);
  const max = 7;   // days in a week
  const W = 300, H = 92, bw = 24, gap = (W - 8 * bw) / 7;
  const bars = tr.weeks.map((w, i) => {
    const x = i * (bw + gap), hh = w.n == null ? 0 : Math.max(w.n ? 4 : 2, (w.n / max) * (H - 30));
    const cur = i === 7 && upTo(h) === today();
    return `<rect x="${x}" y="${H - 16 - hh}" width="${bw}" height="${hh}" rx="6" fill="${hc(h)}" opacity="${cur ? 0.55 : 0.9}"/>`
      + (w.n != null ? `<text class="bv" x="${x + bw / 2}" y="${H - 21 - hh}" font-size="10" text-anchor="middle">${w.n}</text>` : '')
      + `<text x="${x + bw / 2}" y="${H - 3}" font-size="9" text-anchor="middle">${cur ? 'now' : Number(w.a.slice(8)) + '/' + Number(w.a.slice(5, 7))}</text>`;
  }).join('');
  const r = x => `${x.did} of ${x.n} days`, vs = `Did it on ${r(tr.recent)} in the last 4 weeks, ${r(tr.before)} in the 4 before`;
  const v = { down: ['down', '▼ Reducing', vs], up: ['up', '▲ Increasing', vs], clear: ['down', 'Not once', 'Not once in the last 8 weeks'],
    steady: ['steady', tr.enough ? '● Holding steady' : 'Too early to say', tr.enough ? vs : 'A trend shows after about 5 weeks of answers'] }[tr.verdict];
  const run = clearRun(h);
  return `<section class="glass card cut" style="--c:${hc(h)}">
    <div class="cut-head"><div class="hname">${gdot(hc(h))}<span class="tx">${esc(h.name)}</span></div><span class="trend ${v[0]}">${v[1]}</span></div>
    <p class="small muted" style="margin:4px 0 8px">${esc(v[2])}</p>
    <div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Days it was done in each of the last 8 weeks">${bars}</svg></div>
    <div class="cut-foot small"><span>Days you did it each week</span><span>${runText(run)}</span></div>
  </section>`;
}

/* ================= Sleep ================= */
function renderSleep() {
  const t = today();
  const last = S.sleep[t] ? t : Object.keys(S.sleep).sort().pop();
  const head = `
    <header class="head">
      <div><h1>${S.sleep[t] ? 'Last night' : 'Sleep log'}</h1></div>
      <div class="head-actions"><button class="btn primary" data-act="log-menu">${ICON.plus} Log</button></div>
    </header>`;
  if (!last) {
    return head + `<section class="glass card empty"><h2>No nights logged yet</h2>
      <p>Each morning, enter your sleep score and time asleep from Apple Health, the times you had planned, and the times you actually went to sleep and woke up. You get the minutes you were early or late, goal hit rates and weekly averages.</p>
      <button class="btn primary" data-act="sleep-log" data-d="${t}">${ICON.plus} Log last night</button></section>` + tonightCard() + goalsCard() + (S.naps.length ? weekNav() + napBlock() : '');
  }
  return head + nightCard(last) + tonightCard() + goalsCard() + weekBlock() + reasonBlock() + trendBlock() + historyBlock();
}
function tonightCard() {
  const d = tonight(), p = S.plans[d];
  return p ? `<section class="glass card tonight"><div><h2>Plan for tonight</h2><div class="small muted">${esc(fmtNight(d))}: bed ${esc(p.tBed)}, up ${esc(p.tWake)}, ${dur(p.gHours, true)} asleep</div></div><button class="btn sm" data-act="plan">Edit</button></section>` : '';
}
function goalsCard() {
  const g = S.settings;
  return `<section class="glass card goals">
    <div class="g">${gdot('var(--bed)')}<div><div class="k">Bedtime goal</div><div class="v num">${esc(g.goalBed)}</div></div></div>
    <div class="g">${gdot('var(--wake)')}<div><div class="k">Wake goal</div><div class="v num">${esc(g.goalWake)}</div></div></div>
    <div class="g">${gdot('var(--hours)')}<div><div class="k">Sleep goal</div><div class="v num">${dur(g.goalHours)}</div></div></div>
    <button class="btn sm" data-act="goals">Edit</button>
  </section>`;
}
function hoursTile(c) {
  const cls = c.vsGoal == null ? '' : c.onHours ? 'ontime' : 'late';
  const txt = c.vsGoal == null ? '–' : Math.abs(c.vsGoal) < 1 ? 'on goal' : `${dur(c.vsGoal, true)} ${c.vsGoal > 0 ? 'over' : 'under'}`;
  return `<div class="dev" style="--c:var(--hours)"><div class="k"><i></i>Hours</div><div class="v ${cls}">${txt}</div><div class="s">${c.asleep != null ? `${dur(c.asleep)} vs ${dur(c.goal)} goal` : ''}</div></div>`;
}
function devTile(label, colour, off, actual, planned, word = 'planned') {
  const cls = off == null ? '' : Math.abs(off) <= S.settings.margin ? 'ontime' : off > 0 ? 'late' : 'early';
  return `<div class="dev" style="--c:${colour}"><div class="k"><i></i>${label}</div><div class="v ${cls}">${esc(offText(off))}</div><div class="s">${actual ? `${actual} vs ${planned || '–'} ${word}` : ''}</div></div>`;
}
const planWord = e => e.planned === false ? 'goal' : 'planned';
function nightCard(d) {
  const e = S.sleep[d], c = calc(e);
  return `
    <section class="glass card">
      <div class="night">
        <div class="score-badge" style="--c:${scoreColour(e.score)}"><div><b>${e.score ?? '–'}</b><span>score</span></div></div>
        <div>
          <div class="ttl">${dur(c.asleep, true)} asleep</div>
          <div class="meta">${esc(fmtNight(d))}, ${esc(e.aBed)} to ${esc(e.aWake)}</div>
          <div class="meta"><b>${c.hits} of 3 goals hit</b></div>
          <div style="margin-top:8px"><button class="btn sm" data-act="sleep-log" data-d="${d}">Edit</button></div>
        </div>
      </div>
      <div class="devs">
        ${devTile('Bedtime', 'var(--bed)', c.bedOff, e.aBed, e.tBed, planWord(e))}
        ${devTile('Wake time', 'var(--wake)', c.wakeOff, e.aWake, e.tWake, planWord(e))}
        ${hoursTile(c)}
      </div>
      ${(e.tags || []).length ? `<div class="tags still">${e.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
      ${e.note ? `<p class="small muted" style="margin:12px 2px 0">${esc(e.note)}</p>` : ''}
    </section>`;
}
function weekNav() {
  const a = V.week, b = addDays(a, 6), t = today();
  const lbl = a === weekStart(t) ? 'This week' : a === addDays(weekStart(t), -7) ? 'Last week' : `${fmtDay(a)} to ${fmtDay(b)}`;
  return `
    <div class="week-nav">
      <button class="btn glassy icon-btn" data-act="week" data-n="-1" aria-label="Previous week">${ICON.left}</button>
      <h2 class="lbl chip">${esc(lbl)}</h2>
      <button class="btn glassy icon-btn" data-act="week" data-n="1" aria-label="Next week" ${b >= t ? 'disabled' : ''}>${ICON.right}</button>
    </div>`;
}
function napBlock() {
  const list = napsIn(V.week, addDays(V.week, 6));
  if (!list.length) return S.naps.length ? '<section class="glass card"><h2>Naps</h2><p class="small muted" style="margin:0">No naps logged in this week.</p></section>' : '';
  const tot = sum(list.map(n => n.mins));
  return `<section class="glass card flush"><h2 class="ch">Naps <span class="count">${list.length}</span></h2>
    <p class="small muted" style="margin:0 16px 6px">${dur(tot, true)} in total, ${dur(tot / list.length, true)} on average. Kept separate from your nights.</p>
    ${list.map(n => `<button class="set-row" data-act="nap" data-id="${n.id}"><span class="l">${esc(fmtDay(n.d))}<small>${esc(n.start)} to ${esc(n.end)}</small></span><b class="num">${dur(n.mins)}</b></button>`).join('')}
  </section>`;
}
function weekBlock() {
  const a = V.week, b = addDays(a, 6), nav = weekNav();
  const w = rangeStats(a, b), p = rangeStats(addDays(a, -7), addDays(a, -1));
  if (!w.nights) return `${nav}<section class="glass card empty"><p style="margin:0">No nights logged in this week.</p></section>${napBlock()}`;
  const delta = (x, y, fmt, goodUp = true) => {
    if (x == null || y == null) return '<div class="d">no week before to compare</div>';
    const d = x - y; if (Math.abs(d) < 0.5) return '<div class="d">same as the week before</div>';
    const up = d > 0; return `<div class="d ${up === goodUp ? 'up' : 'down'}">${up ? '▲' : '▼'} ${fmt(Math.abs(d))} vs week before</div>`;
  };
  const m = S.settings.margin;
  const tiles = `
    <div class="stats">
      <div class="glass stat"><div class="k">Average score</div><div class="v">${Math.round(w.score)}<small>/100</small></div>${delta(w.score, p.score, x => Math.round(x))}</div>
      <div class="glass stat"><div class="k">Average sleep</div><div class="v">${dur(w.asleep)}</div>${delta(w.asleep, p.asleep, x => dur(x))}</div>
      <div class="glass stat"><div class="k">Bedtime vs plan</div><div class="v ${offClass(w.bedOff)}" style="font-size:20px">${esc(offText(w.bedOff))}</div><div class="d">on average; a typical miss is ${dur(w.bedAbs, true)}</div></div>
      <div class="glass stat"><div class="k">Wake time vs plan</div><div class="v ${offClass(w.wakeOff)}" style="font-size:20px">${esc(offText(w.wakeOff))}</div><div class="d">on average; a typical miss is ${dur(w.wakeAbs, true)}</div></div>
      <div class="glass stat"><div class="k">Average bedtime</div><div class="v">${w.bed != null ? fromNight(w.bed) : '–'}</div><div class="d">planned ${w.tBed != null ? fromNight(w.tBed) : '–'}${w.sd != null ? `, varies by ±${dur(w.sd, true)}` : ''}</div></div>
      <div class="glass stat"><div class="k">Average wake time</div><div class="v">${w.wake != null ? tstr(w.wake) : '–'}</div><div class="d">planned ${w.tWake != null ? tstr(w.tWake) : '–'}</div></div>
      <div class="glass stat"><div class="k">Sleep goals hit</div><div class="v">${w.hits}<small>of ${w.goals}</small></div>${delta(w.hits / w.goals * 100, p.nights ? p.hits / p.goals * 100 : null, x => Math.round(x) + ' pts')}</div>
      <div class="glass stat"><div class="k">Sleep vs goal</div><div class="v ${w.debt < 0 ? 'late-t' : 'ok-t'}" style="font-size:20px">${w.debt != null ? `${dur(w.debt, true)} ${w.debt < 0 ? 'short' : 'over'}` : '–'}</div><div class="d">across the week, against ${dur(w.goal)} a night</div></div>
    </div>
    <section class="glass card"><h2>Goals this week</h2><div class="bars">${SLEEP_GOALS.map(([l, k, c]) => `
      <div class="hbar" style="--c:${c}"><div class="top"><span>${l}</span><span>${w[k]} of ${w.nights}${p.nights ? ` <span class="muted small">(${p[k]} of ${p.nights} the week before)</span>` : ''}</span></div><div class="tr"><span style="width:${w[k] / w.nights * 100}%"></span></div></div>`).join('')}
    </div><p class="small muted" style="margin:12px 0 0">Three separate goals a night. A time counts as hit within ${m} min of the plan, or of your usual goal on nights with no plan. Hours count when no more than ${m} min under.</p></section>`;
  return nav + devChart(a) + tiles + durChart(a) + napBlock();
}
function durChart(a) {
  const W = 340, H = 190, top = 26, bot = 30, ch = H - top - bot, cw = W / 7;
  const days = Array.from({ length: 7 }, (_, i) => addDays(a, i));
  const data = days.map(d => S.sleep[d] ? { e: S.sleep[d], c: calc(S.sleep[d]) } : null);
  const maxH = Math.max(10, ...data.filter(Boolean).map(x => Math.ceil((Math.max(x.c.asleep || 0, x.c.goal || 0)) / 60)));
  const y = m => top + ch - (m / (maxH * 60)) * ch;
  let g = '';
  for (let h = 0; h <= maxH; h += 2) g += `<line class="grid" x1="0" x2="${W}" y1="${y(h * 60)}" y2="${y(h * 60)}"/><text x="${W + 4}" y="${y(h * 60) + 4}" font-size="10">${h}h</text>`;
  const bars = data.map((x, i) => {
    const cx = i * cw + cw / 2, bw = 26;
    let s = `<text x="${cx}" y="${H - 10}" font-size="11" text-anchor="middle" font-weight="${days[i] === today() ? 700 : 500}">${DOW[i]}</text>`;
    if (!x) return s + `<circle cx="${cx}" cy="${y(0) - 4}" r="2" fill="var(--text-3)"/>`;
    const v = x.c.asleep || 0, yy = y(v);
    s += `<rect x="${cx - bw / 2}" y="${yy}" width="${bw}" height="${Math.max(2, y(0) - yy)}" rx="7" fill="var(--hours)" class="${x.c.onHours ? '' : 'dim'}"><title>${esc(fmtNight(days[i]))}: ${dur(v, true)} asleep, score ${x.e.score}</title></rect>`;
    s += `<text class="bv" x="${cx}" y="${Math.min(yy, x.c.goal ? y(x.c.goal) : yy) - 7}" font-size="11" text-anchor="middle">${dur(v)}</text>`;
    if (x.c.goal) s += `<line class="goal" x1="${cx - bw / 2 - 5}" x2="${cx + bw / 2 + 5}" y1="${y(x.c.goal)}" y2="${y(x.c.goal)}"/>`;
    return s;
  }).join('');
  return `<section class="glass card chart"><h2>Time asleep each night</h2>
    <svg viewBox="0 0 ${W + 22} ${H}" role="img" aria-label="Bar chart of hours asleep each night this week">${g}${bars}</svg>
    <div class="chart-key"><span><i style="--c:var(--hours)"></i>Goal met</span><span><i class="dim" style="--c:var(--hours)"></i>Under goal</span><span><i class="dash"></i>Hours goal</span></div>
  </section>`;
}
function devChart(a) {
  const lim = 90, days = Array.from({ length: 7 }, (_, i) => addDays(a, i));
  const bar = (off, c) => {
    if (off == null) return `<div class="dtrack"></div>`;
    const v = clamp(off, -lim, lim), w = Math.abs(v) / lim * 50;
    const left = v >= 0 ? 50 : 50 - w;
    return `<div class="dtrack" style="--c:${c}"><span style="left:${left}%;width:${Math.max(w, 1.2)}%"></span></div>`;
  };
  const rows = days.map((d, i) => {
    const e = S.sleep[d];
    if (!e) return `<div class="drow none"><span class="dd">${DOW[i]}</span><div class="tracks">${bar(null)}${bar(null)}</div><div class="vals"><div>–</div><div>–</div></div></div>`;
    const c = calc(e);
    return `<div class="drow"><span class="dd">${DOW[i]}</span><div class="tracks">${bar(c.bedOff, 'var(--bed)')}${bar(c.wakeOff, 'var(--wake)')}</div><div class="vals"><div>${offShort(c.bedOff)}</div><div>${offShort(c.wakeOff)}</div></div></div>`;
  }).join('');
  return `<section class="glass card"><h2>Early or late against your plan</h2>
    <div class="drows">${rows}</div>
    <div class="axis-lbl"><span></span><div><span>← earlier</span><span>on time</span><span>later →</span></div><span></span></div>
    <div class="chart-key"><span><i style="--c:var(--bed)"></i>Bedtime</span><span><i style="--c:var(--wake)"></i>Wake time</span><span>Bars stop at 1 h 30 min</span></div>
  </section>`;
}
function reasonBlock() {
  const all = V.range === 0, r = reasonStats(all ? '' : addDays(today(), -29));
  const seg = `<div class="seg" role="group" aria-label="Period">${[[30, '30 days'], [0, 'All']].map(([v, l]) => `<button type="button" data-act="range" data-v="${v}" aria-pressed="${V.range === v}">${l}</button>`).join('')}</div>`;
  const cmp = x => {
    if (x.score == null) return 'Too few nights to compare yet';
    const s = Math.round(x.score), z = x.asleep == null ? null : Math.round(x.asleep);
    return `Score ${s ? `${Math.abs(s)} ${s > 0 ? 'higher' : 'lower'}` : 'the same'}${z == null ? '' : z ? `, ${dur(z, true)} ${z > 0 ? 'more' : 'less'} sleep` : ', same sleep'} than other nights`;
  };
  return `<section class="glass card"><div class="card-top"><h2>Most common reasons</h2>${seg}</div>
    ${r.list.length ? `<div class="bars">${r.list.slice(0, 8).map(x => `
      <button class="hbar" data-act="tag" data-v="${esc(x.name)}" style="--c:var(--accent)"><div class="top"><span>${esc(x.name)}</span><span>${x.n} of ${r.nights} nights</span></div><div class="tr"><span style="width:${x.n / r.nights * 100}%"></span></div><div class="small muted">${cmp(x)}</div></button>`).join('')}
    </div><p class="small muted" style="margin:12px 0 0">Tap a reason to list its nights. A difference shows what happened together, not what caused it.</p>`
    : '<p class="small muted" style="margin:0">Pick what affected your sleep when you log a night, such as Caffeine or Late revision, and the most common ones are counted here.</p>'}
  </section>`;
}
function trendBlock() {
  const t = weekStart(today());
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const a = addDays(t, -7 * i), s = rangeStats(a, addDays(a, 6));
    if (!s.nights && i > 0) continue;
    rows.push(`<tr data-act="goto-week" data-week="${a}" class="${a === V.week ? 'cur' : ''}"><td>${i === 0 ? 'This week' : esc(fmtDay(a))}</td><td>${s.nights || '–'}</td><td>${s.nights ? Math.round(s.score) : '–'}</td><td>${s.nights ? dur(s.asleep) : '–'}</td><td class="${offClass(s.bedOff)}">${s.nights ? offShort(s.bedOff) : '–'}</td><td class="${offClass(s.wakeOff)}">${s.nights ? offShort(s.wakeOff) : '–'}</td><td>${s.nights ? Math.round(s.hits / s.goals * 100) + '%' : '–'}</td></tr>`);
  }
  return `<section class="glass card"><h2>Weekly averages</h2><div class="table-wrap">
      <table class="wtable"><thead><tr><th>Week from</th><th>Nights</th><th>Score</th><th>Asleep</th><th>Bed</th><th>Wake</th><th>Goals</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    </div><p class="small muted" style="margin:10px 0 0">Bed and wake are the average minutes early (−) or late (+) against the plan. Goals is the share of bedtime, wake and hours goals hit. Tap a week to see it above.</p></section>`;
}
function historyBlock() {
  const used = usedTags(), names = Object.keys(used).sort((p, q) => used[q] - used[p]);
  if (V.tag && !used[V.tag]) V.tag = null;
  const keys = Object.keys(S.sleep).filter(d => !V.tag || (S.sleep[d].tags || []).includes(V.tag)).sort().reverse();
  const chips = names.length ? `<div class="tags pick">${names.map(x => `<button type="button" data-act="tag" data-v="${esc(x)}" aria-pressed="${V.tag === x}">${esc(x)} <span>${used[x]}</span></button>`).join('')}</div>` : '';
  const shown = keys.slice(0, V.hist);
  const rows = shown.map(d => {
    const e = S.sleep[d], c = calc(e);
    return `<button class="lrow" data-act="sleep-log" data-d="${d}">
      <span class="sc" style="--c:${scoreColour(e.score)}">${e.score ?? '–'}</span>
      <span><div class="t1">${esc(fmtDay(d))}</div><div class="t2">${esc(e.aBed)} to ${esc(e.aWake)}, ${dur(c.asleep)} asleep, ${c.hits} of 3 goals</div>${(e.tags || []).length ? `<div class="t2">${esc(e.tags.join(', '))}</div>` : ''}</span>
      <span class="t3"><div class="${offClass(c.bedOff)}">Bed ${offShort(c.bedOff)}</div><div class="${offClass(c.wakeOff)}">Wake ${offShort(c.wakeOff)}</div></span>
    </button>`;
  }).join('');
  return `<section class="glass card flush" id="nights"><h2 class="ch">${V.tag ? `Nights with ${esc(V.tag)}` : 'All nights'} <span class="count">${keys.length}</span></h2>${chips}${rows}</section>
    ${keys.length > V.hist ? `<button class="btn glassy block" data-act="more-hist" style="margin-bottom:14px">Show more</button>` : ''}`;
}

/* ================= Settings ================= */
const PALETTES = [
  ['night', 'Night', 'linear-gradient(135deg,#C5F157,#F67AA9 50%,#5C1D44)'],
  ['sunset', 'Sunset', 'linear-gradient(180deg,#FFD27A,#FF7A1F 50%,#7E2758)'],
  ['mint', 'Mint', 'linear-gradient(180deg,#DDFBA0,#2ED6A0 45%,#053F35)'],
  ['ember', 'Ember', 'linear-gradient(0deg,#3D1C4F,#D6406A 40%,#F7D37B 75%)'],
  ['sakura', 'Sakura', 'linear-gradient(180deg,#FFD6EA,#FF5FA8 45%,#6E0A3C)'],
];
function renderSettings() {
  const st = S.settings;
  const seg = (name, opts, val) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${String(val) === String(v) ? 'checked' : ''} data-set="${name}"><span>${l}</span></label>`).join('')}</div>`;
  const hrow = h => `<button class="set-row" data-act="edit-habit" data-id="${h.id}">${gdot(hc(h))}<span class="l grow">${esc(h.name)}<small>${isReduce(h) ? 'Did it or didn’t, each day' : esc(describe(h))}${h.topic ? `, #${esc(h.topic)}` : ''}${h.archived ? ', archived' : h.end ? `, ${h.end < today() ? 'ended' : 'until'} ${esc(fmtDay(h.end))}` : ''}</small></span><span class="chev">${ICON.right}</span></button>`;
  const addRow = (kind, l) => `<button class="set-row" data-act="new-habit" data-kind="${kind}"><span class="l" style="color:var(--accent-text)">${l}</span><span style="color:var(--accent-text)">${ICON.plus.replace('<svg', '<svg width="20" height="20" style="fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round"')}</span></button>`;
  return `
    <header class="head"><div><h1>Settings</h1></div></header>
    ${accountCard()}
    <section class="glass card flush"><h2 class="ch">Look</h2>
      <div class="set-row"><span class="l">Appearance</span>${seg('theme', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], st.theme)}</div>
      <div class="set-row"><span class="l">Colours<small>${esc(PALETTES.find(p => p[0] === st.palette)?.[1] || '')}</small></span><div class="swatch-row">${PALETTES.map(([k, l, g]) => `<button class="pal" style="--g:${g}" aria-label="${l}" aria-pressed="${st.palette === k}" data-act="palette" data-v="${k}"></button>`).join('')}</div></div>
    </section>
    <section class="glass card flush"><h2 class="ch">Building <span class="count">${builds().length}</span></h2>
      <div class="set-row"><span class="l">A good day<small>the share of due habits that makes a day count as good. It does not have to be all of them.</small></span><select class="input mini" data-set="goodDay" aria-label="A good day">${[50, 60, 70, 80, 90, 100].map(v => `<option value="${v}" ${v === st.goodDay ? 'selected' : ''}>${v}%</option>`).join('')}</select></div>
      <div class="set-row"><span class="l">Group by topic<small>puts the habits in Due under their topics</small></span>${seg('group', [['off', 'Off'], ['on', 'On']], st.group)}</div>
      ${builds().map(hrow).join('')}${addRow('build', 'Add a habit to build')}</section>
    <section class="glass card flush"><h2 class="ch">Cutting back <span class="count">${reduces().length}</span></h2>${reduces().map(hrow).join('')}${addRow('reduce', 'Add a habit to cut back on')}</section>
    <section class="glass card flush"><h2 class="ch">Sleep</h2>
      <button class="set-row" data-act="goals"><span class="l">Sleep goals<small>Bed ${esc(st.goalBed)}, wake ${esc(st.goalWake)}, ${dur(st.goalHours, true)} asleep</small></span><span class="chev">${ICON.right}</span></button>
      <div class="set-row"><span class="l">Counts as on time<small>within this many minutes of the plan</small></span>${seg('margin', [[5, '5'], [10, '10'], [15, '15'], [30, '30']], st.margin)}</div>
    </section>
    <section class="glass card flush"><h2 class="ch">Data</h2>
      <button class="set-row" data-act="export"><span class="l">Export a backup<small>a .json file with all habits, logs and nights</small></span></button>
      <button class="set-row" data-act="import"><span class="l">Restore from a backup<small>replaces what is on this device</small></span></button>
      <button class="set-row" data-act="sample"><span class="l">Load sample data<small>to try the app out; replaces what is here</small></span></button>
      <button class="set-row" data-act="wipe"><span class="l" style="color:var(--bad-ink)">Erase everything</span></button>
      <p class="small muted" style="margin:6px 16px 12px">${window.Cloud?.user ? 'Your data is kept on this device and in your account.' : 'Your data stays in this browser on this device. Export a backup now and then, especially before clearing browser data.'}</p>
    </section>
    <input type="file" id="import-file" accept="application/json,.json" hidden>`;
}

function accountCard() {
  const c = window.Cloud;
  if (!c) return '';
  if (!c.user) return `<section class="glass card flush"><h2 class="ch">Account</h2>
    <button class="set-row" data-act="sign-in"><span class="l" style="color:var(--accent-text)">Sign in with Google<small>keeps your habits and sleep the same on every device</small></span></button></section>`;
  return `<section class="glass card flush"><h2 class="ch">Account</h2>
    <div class="set-row"><span class="l">${esc(c.user.displayName || c.user.email || 'Signed in')}<small>${esc(c.status())}</small></span><button class="btn sm" data-act="sync">Sync now</button></div>
    <button class="set-row" data-act="sign-out"><span class="l">Sign out<small>saves to your account, then clears this device</small></span></button>
    <button class="set-row" data-act="cloud-delete"><span class="l" style="color:var(--bad-ink)">Delete the copy in my account<small>keeps what is on this device and signs you out</small></span></button></section>`;
}

/* ================= sheets ================= */
const sheet = $('#sheet');
function openSheet(html, mount) {
  sheet.classList.remove('closing');
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.focus({ preventScroll: true });
  sheet.scrollTop = 0;
  mount && mount(sheet);
}
function closeSheet() {
  if (!sheet.open) return;
  sheet.classList.add('closing');
  setTimeout(() => { sheet.close(); sheet.classList.remove('closing'); sheet.innerHTML = ''; }, 220);
}
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });

function habitSheet(id) {
  const h = id ? S.habits.find(x => x.id === id) : null;
  const f = h ? { ...h.freq } : { type: 'daily' };
  const d = {
    name: h?.name || '', color: h?.color || COLOURS[Math.floor(Math.random() * COLOURS.length)],
    type: f.type, days: f.days || [0, 2, 4], wn: f.type === 'weekly' ? f.n : 3, mn: f.type === 'monthly' ? f.n : 4,
    every: f.every || 2, start: h?.start || today(), end: h?.end || '', kind: h?.kind || V.newKind || 'build', topic: h?.topic || '',
  };
  V.newKind = null;
  const types = [['daily', 'Every day'], ['days', 'Set days'], ['weekly', 'Times a week'], ['monthly', 'Times a month'], ['interval', 'Every few days']];
  openSheet(`
    <form id="hform" autocomplete="off">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${h ? 'Edit habit' : 'New habit'}</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <div class="field"><div class="seg kind">${[['build', 'Build'], ['reduce', 'Cut back']].map(([v, l]) => `<label><input type="radio" name="kind" value="${v}" ${d.kind === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <p class="hint" data-kind="build">Something you want to do more: tick it off when it is done.</p>
          <p class="hint" data-kind="reduce">Something you want to do less: each day, say if you did it or didn’t, and see if it is going down.</p></div>
        <label class="field"><span class="fl">Name</span><input type="text" name="name" required maxlength="40" placeholder="e.g. Read 20 pages" value="${esc(d.name)}"></label>
        <div class="field"><span class="fl">Topic (optional)</span><div class="tags pick" id="topicbox"></div>
          <div class="tag-add"><input type="text" id="newtopic" maxlength="24" placeholder="Add your own" aria-label="Add your own topic" enterkeyhint="done"><button type="button" class="btn" data-act-s="addtopic">Add</button></div></div>
        <div class="field"><span class="fl">Colour</span><div class="colours">${COLOURS.map((c, i) => `<button type="button" data-colour="${c}" style="--c:${shade(c)}" aria-pressed="${c === d.color}" aria-label="${COLOUR_NAMES[i]}"></button>`).join('')}</div></div>
        <div class="field" data-kind="build"><span class="fl">How often</span><div class="seg wrap">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${d.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        <div class="field" data-for="days"><span class="fl">On these days</span><div class="days">${DOW.map((n, i) => `<button type="button" data-day="${i}" aria-pressed="${d.days.includes(i)}">${n}</button>`).join('')}</div></div>
        <div class="field" data-for="weekly"><span class="fl">Times each week, any days (weeks start on Monday)</span><div class="stepper" data-step="wn" data-min="1" data-max="7"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.wn}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <div class="field" data-for="monthly"><span class="fl">Times each month, any days</span><div class="stepper" data-step="mn" data-min="1" data-max="31"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.mn}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <div class="field" data-for="interval"><span class="fl">Every this many days, counting from the start date</span><div class="stepper" data-step="every" data-min="2" data-max="60"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.every}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <label class="field"><span class="fl">Start date</span><input type="date" name="start" value="${d.start}" max="${today()}" required></label>
        <div class="field"><span class="fl">End date</span><div class="seg kind">${[['', 'Keeps going'], ['on', 'Ends on a date']].map(([v, l]) => `<label><input type="radio" name="ends" value="${v}" ${!!d.end === !!v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <div id="end-box" style="margin-top:10px"><input type="date" name="end" value="${d.end || addDays(today(), 30)}" aria-label="End date"><p class="hint">The last day it counts. Its history stays in the monthly table.</p></div></div>
        ${h ? `<div class="sheet-foot"><button type="button" class="btn" data-act-s="archive">${h.archived ? 'Restore' : 'Archive'}</button><button type="button" class="btn danger" data-act-s="delete">Delete</button></div>
        <p class="hint">Archiving stops the habit from today but keeps its history in the monthly table. Deleting removes it and everything logged for it.</p>` : ''}
      </div>
    </form>`, root => {
    const form = $('#hform', root), topics = allTopics();
    const drawTopics = () => { $('#topicbox', form).innerHTML = topics.map(x => `<button type="button" data-topic="${esc(x)}" aria-pressed="${x === d.topic}">#${esc(x)}</button>`).join(''); };
    const addTopic = () => {
      const box = $('#newtopic', form), x = box.value.trim().replace(/^#/, '');
      if (!x) return;
      d.topic = topics.find(o => o.toLowerCase() === x.toLowerCase()) || x;
      if (!topics.includes(d.topic)) topics.push(d.topic);
      box.value = ''; drawTopics();
    };
    drawTopics();
    $('#newtopic', form).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTopic(); } });
    const sync = () => {
      const type = form.type.value, kind = form.kind.value;
      $$('[data-for]', form).forEach(el => { el.hidden = kind === 'reduce' || el.dataset.for !== type; });
      $$('[data-kind]', form).forEach(el => { el.hidden = el.dataset.kind !== kind; });
      $('#end-box', form).hidden = !form.ends.value;
      form.name.placeholder = kind === 'reduce' ? 'e.g. Scrolling after 23:00' : 'e.g. Read 20 pages';
    };
    sync();
    form.addEventListener('change', e => { if (['type', 'kind', 'ends'].includes(e.target.name)) sync(); });
    form.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) return closeSheet();
      if (b.dataset.colour) { d.color = b.dataset.colour; $$('[data-colour]', form).forEach(x => x.setAttribute('aria-pressed', x === b)); }
      if (b.dataset.day) { const i = +b.dataset.day; d.days = d.days.includes(i) ? d.days.filter(x => x !== i) : [...d.days, i]; b.setAttribute('aria-pressed', d.days.includes(i)); }
      const st = b.closest('[data-step]');
      if (st && b.dataset.d) { const k = st.dataset.step; d[k] = clamp(d[k] + +b.dataset.d, +st.dataset.min, +st.dataset.max); $('output', st).textContent = d[k]; }
      if (b.dataset.topic) { d.topic = d.topic === b.dataset.topic ? '' : b.dataset.topic; drawTopics(); }
      if (b.dataset.actS === 'addtopic') addTopic();
      if (b.dataset.actS === 'delete') {
        if (!confirm(`Delete "${h.name}" and everything logged for it?`)) return;
        const backup = JSON.stringify(S);
        S.habits = S.habits.filter(x => x.id !== h.id);
        for (const k in S.checks) { S.checks[k] = S.checks[k].filter(x => x !== h.id); if (!S.checks[k].length) delete S.checks[k]; }
        for (const k in S.counts) { delete S.counts[k][h.id]; if (!Object.keys(S.counts[k]).length) delete S.counts[k]; }
        save(); closeSheet(); render();
        toast(`Deleted ${h.name}`, 'Undo', () => { S = JSON.parse(backup); save(); render(); });
      }
      if (b.dataset.actS === 'archive') {
        h.archived = h.archived ? null : addDays(today(), 1);
        save(); closeSheet(); render(); toast(h.archived ? `Archived ${h.name}` : `Restored ${h.name}`);
      }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const type = form.type.value, kind = form.kind.value;
      if (kind === 'build' && type === 'days' && !d.days.length) { toast('Pick at least one day'); return; }
      const freq = type === 'days' ? { type, days: [...d.days].sort() } : type === 'weekly' ? { type, n: d.wn } : type === 'monthly' ? { type, n: d.mn } : type === 'interval' ? { type, every: d.every } : { type };
      addTopic();
      const start = form.start.value || today(), end = form.ends.value ? form.end.value || null : null;
      if (end && end < start) { toast('The end date is before the start date'); return; }
      const data = { name: form.name.value.trim(), color: d.color, kind, topic: d.topic || null, freq: kind === 'reduce' ? { type: 'daily' } : freq, start, end };
      if (!data.name) return;
      if (h) Object.assign(h, data); else S.habits.push({ id: uid(), archived: null, ...data });
      save(); closeSheet(); render(); toast(h ? 'Saved' : `Added ${data.name}`);
    });
  });
  setTimeout(() => { if (!h) $('#hform input[name=name]')?.focus(); }, 60);
}

/* the Log button: a night is one a day, a nap is only now and then, a plan is for the night to come */
function logMenu() {
  const t = today(), n = tonight();
  const opt = (act, attrs, title, sub) => `<button type="button" class="set-row" data-go="${act}" ${attrs}><span class="l">${title}<small>${sub}</small></span><span class="chev">${ICON.right}</span></button>`;
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">Log sleep</h3><span></span></header>
    <div class="sheet-body"><div class="group list">
      ${opt('night', '', S.sleep[t] ? 'Edit last night' : 'Last night', `${esc(fmtNight(t))}, the one that has just finished`)}
      ${opt('nap', '', 'A nap', 'start, end and how long you slept')}
      ${opt('plan', '', 'Plan tonight', `${esc(fmtNight(n))}, the one still to come`)}
    </div></div>`, root => {
    root.firstElementChild.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); });
    $('.list', root).addEventListener('click', ev => {
      const b = ev.target.closest('[data-go]'); if (!b) return;
      ({ night: () => sleepSheet(t), nap: () => napSheet(), plan: planSheet })[b.dataset.go]();
    });
  });
}
function napSheet(id) {
  const n = id ? S.naps.find(x => x.id === id) : null;
  const v = n || { d: today(), start: '', end: '', mins: '' };
  let typed = !!n && n.mins !== napLen(n.start, n.end);   // once the length is typed in, the times stop changing it
  openSheet(`
    <form id="nform" autocomplete="off">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${n ? 'Edit nap' : 'Log a nap'}</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <label class="field"><span class="fl">Day</span><input type="date" name="date" value="${v.d}" max="${today()}" required></label>
        <div class="grid2" style="margin-bottom:16px">
          <label class="field"><span class="fl">Started</span><input type="time" name="start" value="${v.start}" required></label>
          <label class="field"><span class="fl">Ended</span><input type="time" name="end" value="${v.end}" required></label>
        </div>
        <label class="field"><span class="fl">Minutes asleep</span><input type="number" name="mins" min="1" max="720" inputmode="numeric" value="${v.mins}" required></label>
        <p class="hint" style="margin:-8px 4px 16px">Filled in from the times. Change it if you were awake for part of it.</p>
        ${n ? `<div class="sheet-foot"><button type="button" class="btn danger" data-act-s="delete">Delete this nap</button></div>` : ''}
      </div>
    </form>`, root => {
    const f = $('#nform', root);
    f.addEventListener('input', ev => {
      if (ev.target.name === 'mins') typed = f.mins.value !== '';
      else if (!typed) f.mins.value = napLen(f.start.value, f.end.value) || '';
    });
    f.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) closeSheet();
      if (b.dataset.actS === 'delete') {
        S.naps = S.naps.filter(x => x.id !== n.id); save(); closeSheet(); render();
        toast('Nap deleted', 'Undo', () => { S.naps.push(n); save(); render(); });
      }
    });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const x = { d: f.date.value, start: f.start.value, end: f.end.value, mins: +f.mins.value }, len = napLen(x.start, x.end);
      if (!len) { toast('The nap needs to end after it starts'); return; }
      if (x.mins > len) { toast(`That is longer than the ${dur(len, true)} between the times`); return; }
      if (n) Object.assign(n, x); else S.naps.push({ id: uid(), ...x });
      V.week = weekStart(x.d);
      save(); closeSheet(); render(); toast(`Nap saved, ${dur(x.mins, true)}`);
    });
  });
}
function planSheet() {
  const d = tonight(), g = S.settings, had = S.plans[d];
  const v = had || { tBed: g.goalBed, tWake: g.goalWake, gHours: g.goalHours };
  openSheet(`
    <form id="pform">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">Plan tonight</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <p class="night-of">${esc(fmtNight(d))}<small>The night still to come. It is filled in for you when you log it in the morning.</small></p>
        <div class="grid2" style="margin-bottom:16px">
          <label class="field"><span class="fl">Go to bed at</span><input type="time" name="tBed" value="${esc(v.tBed)}" required></label>
          <label class="field"><span class="fl">Wake up at</span><input type="time" name="tWake" value="${esc(v.tWake)}" required></label>
        </div>
        <label class="field"><span class="fl">Hours of sleep to aim for</span><select class="input" name="gHours">${hourOptions(v.gHours)}</select></label>
        ${had ? '<div class="sheet-foot"><button type="button" class="btn" data-act-s="clear">Use my usual goals instead</button></div>' : ''}
      </div>
    </form>`, root => {
    const f = $('#pform', root);
    f.addEventListener('click', ev => {
      if (ev.target.closest('[data-close]')) closeSheet();
      if (ev.target.closest('[data-act-s]')) { delete S.plans[d]; save(); closeSheet(); render(); }
    });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      S.plans[d] = { tBed: f.tBed.value, tWake: f.tWake.value, gHours: +f.gHours.value };
      save(); closeSheet(); render(); toast('Plan saved for tonight');
    });
  });
}
function sleepSheet(d) {
  const e = S.sleep[d], g = S.settings, usual = { tBed: g.goalBed, tWake: g.goalWake, gHours: g.goalHours };
  const v = e ? { ...e } : { score: '', aBed: '', aWake: '', asleep: null, note: '', ...(S.plans[d] || usual) };
  const hadPlan = e ? e.planned !== false : !!S.plans[d];
  let tags = [...(v.tags || [])], opts = allTags(), planTouched = false;
  const gh = goalHours(v);
  const ah = v.asleep != null ? Math.floor(v.asleep / 60) : '', am = v.asleep != null ? v.asleep % 60 : '';
  openSheet(`
    <form id="sform" autocomplete="off">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${e ? 'Edit night' : d === today() ? 'Log last night' : 'Log a night'}</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <p class="night-of"><span id="night-of"></span><small>A night that is already over. Its date is the morning you woke up.</small></p>
        <label class="field"><span class="fl">Morning you woke up</span><input type="date" name="date" value="${d}" max="${today()}" required></label>
        <div class="group" style="--c:var(--good)"><div class="gt"><i></i>From Apple Health</div>
          <div class="field"><span class="fl">Sleep score (out of 100)</span><div class="score-in"><input type="range" min="0" max="100" step="1" name="scoreR" value="${v.score === '' ? 75 : v.score}" aria-label="Sleep score slider"><input class="input" type="number" min="0" max="100" inputmode="numeric" name="score" value="${v.score}" placeholder="75" required></div></div>
          <div class="field" style="margin-bottom:0"><span class="fl">Time asleep</span><div class="grid2 hm">
            <label><input class="input" type="number" min="0" max="23" inputmode="numeric" name="ah" value="${ah}" placeholder="7" required aria-label="Hours asleep"><span>h</span></label>
            <label><input class="input" type="number" min="0" max="59" inputmode="numeric" name="am" value="${am}" placeholder="30" aria-label="Minutes asleep"><span>min</span></label>
          </div></div>
        </div>
        <div class="group" style="--c:var(--text-3)"><div class="gt"><i></i>Did you plan this night?</div>
          <div class="seg kind">${[['', 'No plan'], ['on', 'I had a plan']].map(([x, l]) => `<label><input type="radio" name="planned" value="${x}" ${hadPlan === !!x ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <p class="hint" id="plan-of"></p><div id="plan-box" style="margin-top:12px"><div class="grid2">
          <label class="field"><span class="fl">Planned bedtime</span><input type="time" name="tBed" value="${v.tBed || ''}" required></label>
          <label class="field"><span class="fl">Planned wake time</span><input type="time" name="tWake" value="${v.tWake || ''}" required></label>
        </div>
          <div class="field" style="margin:12px 0 0"><span class="fl">Hours of sleep you were aiming for</span><select class="input" name="gHours">${hourOptions(gh)}</select></div>
        </div></div>
        <div class="group" style="--c:var(--accent)"><div class="gt"><i></i>What actually happened</div><div class="grid2">
          <label class="field"><span class="fl">Went to sleep</span><input type="time" name="aBed" value="${v.aBed || ''}" required></label>
          <label class="field"><span class="fl">Woke up</span><input type="time" name="aWake" value="${v.aWake || ''}" required></label>
        </div></div>
        <div class="preview" id="spreview"></div>
        <div class="field"><span class="fl">What affected your sleep? Pick any that fit</span><div class="tags pick" id="tagbox"></div>
          <div class="tag-add"><input type="text" id="newtag" maxlength="24" placeholder="Add your own" aria-label="Add your own reason" enterkeyhint="done"><button type="button" class="btn" data-act-s="addtag">Add</button></div></div>
        <label class="field"><span class="fl">Note (optional)</span><textarea name="note" maxlength="300" placeholder="Anything else about the night">${esc(v.note || '')}</textarea></label>
        ${e ? `<div class="sheet-foot"><button type="button" class="btn danger" data-act-s="delete">Delete this night</button></div>` : ''}
      </div>
    </form>`, root => {
    const f = $('#sform', root);
    /* with no plan, the night keeps the usual goals as they stood when it was logged */
    const base = e && e.planned === false ? { tBed: e.tBed, tWake: e.tWake, gHours: goalHours(e) } : usual;
    const plan = () => f.planned.value ? { tBed: f.tBed.value, tWake: f.tWake.value, gHours: +f.gHours.value } : base;
    const asleepVal = () => (f.ah.value === '' && f.am.value === '') ? null : (+f.ah.value || 0) * 60 + (+f.am.value || 0);
    const drawTags = () => { $('#tagbox', root).innerHTML = opts.map(x => `<button type="button" data-tag="${esc(x)}" aria-pressed="${tags.includes(x)}">${esc(x)}</button>`).join(''); };
    const addTag = () => {
      const box = $('#newtag', root), x = box.value.trim().replace(/^#/, '');
      if (!x) return;
      const same = opts.find(o => o.toLowerCase() === x.toLowerCase()) || x;
      if (!opts.includes(same)) opts.push(same);
      if (!tags.includes(same)) tags.push(same);
      box.value = ''; drawTags();
    };
    const update = () => {
      if (f.date.value) {
        $('#night-of', root).textContent = fmtNight(f.date.value);
        $('#plan-of', root).textContent = f.planned.value ? `The times you meant to keep on the night of ${fmtNight(f.date.value)}.` : `Nothing to fill in. The night is compared with your usual goals: bed ${base.tBed}, up ${base.tWake}, ${dur(base.gHours, true)} asleep.`;
      }
      const on = !!f.planned.value;
      $('#plan-box', root).hidden = !on;
      f.tBed.disabled = f.tWake.disabled = !on;   // hidden and empty must not block saving
      const x = { ...plan(), planned: on, aBed: f.aBed.value, aWake: f.aWake.value, asleep: asleepVal() };
      const c = calc(x);
      $('#spreview', root).innerHTML = devTile('Bedtime', 'var(--bed)', c.bedOff, x.aBed, x.tBed, planWord(x)) + devTile('Wake time', 'var(--wake)', c.wakeOff, x.aWake, x.tWake, planWord(x)) + hoursTile(c);
    };
    update(); drawTags();
    $('#newtag', root).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); addTag(); } });
    f.addEventListener('input', ev => {
      if (['tBed', 'tWake', 'gHours', 'planned'].includes(ev.target.name)) planTouched = true;
      if (ev.target.name === 'date' && !e && !planTouched) { const had = S.plans[f.date.value], p = had || usual; f.planned.value = had ? 'on' : ''; f.tBed.value = p.tBed; f.tWake.value = p.tWake; f.gHours.value = p.gHours; }
      if (ev.target.name === 'scoreR') f.score.value = ev.target.value;
      if (ev.target.name === 'score' && f.score.value !== '') f.scoreR.value = clamp(+f.score.value, 0, 100);
      update();
    });
    f.addEventListener('change', update);
    f.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) closeSheet();
      if (b.dataset.tag) { const x = b.dataset.tag; tags = tags.includes(x) ? tags.filter(y => y !== x) : [...tags, x]; b.setAttribute('aria-pressed', tags.includes(x)); }
      if (b.dataset.actS === 'addtag') addTag();
      if (b.dataset.actS === 'delete') {
        const old = S.sleep[d]; delete S.sleep[d]; save(); closeSheet(); render();
        toast('Night deleted', 'Undo', () => { S.sleep[d] = old; save(); render(); });
      }
    });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const date = f.date.value;
      if (!date) return;
      if (date !== d && S.sleep[date] && !confirm(`${fmtDay(date)} already has a night logged. Replace it?`)) return;
      addTag();
      const entry = { score: clamp(Math.round(+f.score.value), 0, 100), ...plan(), planned: !!f.planned.value, aBed: f.aBed.value, aWake: f.aWake.value, asleep: asleepVal(), tags, note: f.note.value.trim() };
      if (date !== d) delete S.sleep[d];
      S.sleep[date] = entry; delete S.plans[date];
      save(); closeSheet();
      V.week = weekStart(date);
      render(); toast(`Night saved, ${calc(entry).hits} of 3 goals hit`);
    });
  });
}
function hourOptions(sel) {
  let o = '';
  for (let m = 240; m <= 720; m += 15) o += `<option value="${m}" ${m === sel ? 'selected' : ''}>${dur(m, true)}</option>`;
  if (sel % 15) o = `<option value="${sel}" selected>${dur(sel, true)}</option>` + o;
  return o;
}
function goalsSheet() {
  const g = S.settings;
  openSheet(`
    <form id="gform">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">Sleep goals</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <p class="hint" style="margin:0 4px 14px">Your usual times. Each night starts from these, and you can change any one night with Plan tonight.</p>
        <div class="grid2" style="margin-bottom:16px">
          <label class="field"><span class="fl">Bedtime</span><input type="time" name="goalBed" value="${esc(g.goalBed)}" required></label>
          <label class="field"><span class="fl">Wake time</span><input type="time" name="goalWake" value="${esc(g.goalWake)}" required></label>
        </div>
        <label class="field"><span class="fl">Hours of sleep</span><select class="input" name="goalHours">${hourOptions(g.goalHours)}</select></label>
      </div>
    </form>`, root => {
    const f = $('#gform', root);
    f.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      Object.assign(S.settings, { goalBed: f.goalBed.value, goalWake: f.goalWake.value, goalHours: +f.goalHours.value });
      save(); closeSheet(); render(); toast('Sleep goals saved');
    });
  });
}

/* ================= toast ================= */
let toastT;
function toast(msg, action, fn) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn plain" type="button">${esc(action)}</button>` : ''}`;
  if (action) $('button', el).onclick = () => { el.classList.remove('show'); fn(); };
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2200);
}

/* ================= events ================= */
$('#tabbar').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) go(b.dataset.tab); });
app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'tick' || act === 'cell') {
    const h = S.habits.find(x => x.id === b.dataset.id); if (!h) return;
    const on = toggle(h, b.dataset.d);
    if (on && navigator.vibrate) navigator.vibrate(8);
    render();
    if (on) $(`[data-act="${act}"][data-id="${h.id}"][data-d="${b.dataset.d}"]`)?.classList.add('pop');
    return;
  }
  if (act === 'did' || act === 'rcell') {
    const h = S.habits.find(x => x.id === b.dataset.id); if (!h) return;
    const was = did(h, b.dataset.d), v = act === 'did' ? b.dataset.v === '1' : was == null ? false : was ? null : true;   // in the table: avoided, did it, blank
    setDid(h, b.dataset.d, act === 'did' && was === v ? null : v);
    render();
    return;
  }
  if (act === 'scell') return sleepSheet(b.dataset.d);
  if (act === 'goals') return goalsSheet();
  if (act === 'day') { const n = addDays(V.day, +b.dataset.n); V.day = n > today() ? today() : n; render(); return; }
  if (act === 'month') { const d = parse(V.month); d.setMonth(d.getMonth() + +b.dataset.n); V.month = monthStart(ymd(d)); render(); return; }
  if (act === 'week') { const n = addDays(V.week, 7 * +b.dataset.n); if (n <= today()) { V.week = n; render(); } return; }
  if (act === 'goto-week') { V.week = b.dataset.week; render(); return; }
  if (act === 'more-hist') { V.hist += 30; render(); return; }
  if (act === 'new-habit') { V.newKind = b.dataset.kind || null; return habitSheet(); }
  if (act === 'edit-habit') return habitSheet(b.dataset.id);
  if (act === 'sleep-log') return sleepSheet(b.dataset.d);
  if (act === 'log-menu') return logMenu();
  if (act === 'plan') return planSheet();
  if (act === 'nap') return napSheet(b.dataset.id);
  if (act === 'range') { V.range = +b.dataset.v; render(); return; }
  if (act === 'tag') { V.tag = V.tag === b.dataset.v ? null : b.dataset.v; V.hist = 14; render(); if (b.matches('.hbar') && V.tag) $('#nights').scrollIntoView({ behavior: 'smooth' }); return; }
  if (act === 'sign-in') return Cloud.signIn();
  if (act === 'sign-out') return Cloud.signOut();
  if (act === 'sync') return Cloud.sync();
  if (act === 'cloud-delete') return Cloud.remove();
  if (act === 'palette') { S.settings.palette = b.dataset.v; save(); applyLook(); render(); return; }
  if (act === 'export') return exportData();
  if (act === 'import') return $('#import-file').click();
  if (act === 'sample') { if (S.habits.length || Object.keys(S.sleep).length) { if (!confirm('Replace everything on this device with sample data?')) return; } loadSample(); return; }
  if (act === 'wipe') {
    if (!confirm(`Erase all habits, logs and nights from this device${window.Cloud?.user ? ' and from your account' : ''}? This cannot be undone unless you have a backup.`)) return;
    const keep = S.settings; S = fresh(); S.settings = keep; save(); render(); toast('Everything erased'); return;
  }
});
app.addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (k) { S.settings[k] = k === 'margin' || k === 'goodDay' ? +e.target.value : e.target.value; save(); applyLook(); render(); return; }
  if (e.target.id === 'import-file') importData(e.target.files[0]);
});
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (['today', 'month', 'sleep', 'settings'].includes(t) && t !== V.tab) go(t); });
/* a new day while the app sits open */
let lastSeen = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = today();
  if (t !== lastSeen) { if (V.day === lastSeen) V.day = t; lastSeen = t; render(); }
});

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `habits-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Backup downloaded');
}
function importData(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const s = JSON.parse(r.result);
      if (!s || !Array.isArray(s.habits) || typeof s.checks !== 'object' || typeof s.sleep !== 'object') throw new Error('bad');
      if (!confirm('Replace everything on this device with this backup?')) return;
      S = adopt(s);
      save(); applyLook(); render(); toast('Backup restored');
    } catch (e) { toast('That file is not a backup from this app'); }
  };
  r.readAsText(file);
}

/* ================= sample data ================= */
function loadSample() {
  const t = today(), start = addDays(t, -75);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const TOPIC_OF = { 'Drink 2 litres of water': 'Health', 'Read 20 pages': 'Mental', Gym: 'Exercise', Run: 'Exercise', 'Water the plants': 'Home', 'Deep clean room': 'Home', 'No phone after 22:00': 'Mental', 'Sugary snacks': 'Food' };
  const habits = [
    { name: 'Drink 2 litres of water', color: '#007AFF', freq: { type: 'daily' } },
    { name: 'Read 20 pages', color: '#FF9500', freq: { type: 'daily' } },
    { name: 'Gym', color: '#FF2D55', freq: { type: 'days', days: [0, 2, 4] } },
    { name: 'Run', color: '#34C759', freq: { type: 'weekly', n: 3 } },
    { name: 'Water the plants', color: '#00C7BE', freq: { type: 'interval', every: 3 } },
    { name: 'Deep clean room', color: '#AF52DE', freq: { type: 'monthly', n: 2 } },
    { name: 'No phone after 22:00', color: '#5856D6', freq: { type: 'days', days: [0, 1, 2, 3, 6] } },
    { name: 'Scrolling after 23:00', color: '#FF2D55', kind: 'reduce', freq: { type: 'daily' } },
    { name: 'Sugary snacks', color: '#FF9500', kind: 'reduce', freq: { type: 'daily' } },
    { name: 'Hitting snooze', color: '#5856D6', kind: 'reduce', freq: { type: 'daily' } },
  ].map(h => ({ id: uid(), archived: null, start, kind: 'build', topic: TOPIC_OF[h.name] || null, ...h }));
  const checks = {}, counts = {};
  for (let d = start; d < t; d = addDays(d, 1)) {
    const age = dayDiff(start, d) / 75;
    for (const h of habits) {
      if (isReduce(h)) {
        const p = h.name === 'Sugary snacks' ? 0.8 - age * 0.5 : h.name === 'Scrolling after 23:00' ? 0.7 - age * 0.5 : 0.2 + age * 0.3;
        (counts[d] || (counts[d] = {}))[h.id] = rnd() < p ? 1 : 0;
        continue;
      }
      let p = 0;
      if (!isFlex(h)) p = scheduled(h, d) ? 0.78 : 0.03;
      else p = h.freq.type === 'weekly' ? 0.45 : 0.08;
      if (rnd() < p) (checks[d] || (checks[d] = [])).push(h.id);
    }
  }
  checks[t] = [habits[0].id];
  const sleep = {};
  for (let i = 42; i >= 0; i--) {
    if (rnd() < 0.12 && i > 0) continue;
    const d = addDays(t, -i), wk = dow(d) >= 5;
    const tBed = wk ? '23:30' : (rnd() < 0.5 ? '22:30' : '22:45'), tWake = wk ? '08:30' : '07:00';
    const good = i === 0;   // a good last night, so the sample shows goals being hit
    const bOff = good ? 6 : Math.round((rnd() - 0.45) * 50), wOff = good ? -4 : Math.round((rnd() - 0.5) * 36);
    const aBed = tstr(tmin(tBed) + bOff), aWake = tstr(tmin(tWake) + wOff);
    const inBed = (tmin(aWake) - tmin(aBed) + 1440) % 1440;
    const asleep = good ? (wk ? 545 : 482) : Math.round(inBed * (0.9 + rnd() * 0.1));
    const score = clamp(Math.round(52 + (asleep - 380) / 4 - Math.max(0, bOff) / 4 + rnd() * 14), 35, 98);
    sleep[d] = { score, tBed, tWake, aBed, aWake, asleep, gHours: wk ? 540 : 480, tags: good ? ['Exercise'] : ['Late revision', 'Phone in bed', 'Caffeine', 'Stress'].filter((x, k) => rnd() < (score < 72 ? 0.5 : 0.12) - k * 0.05), note: '' };
  }
  const naps = [2, 5, 9, 16, 24].map((n, i) => { const mins = [25, 40, 20, 75, 30][i], start = ['15:10', '16:30', '14:45', '15:20', '16:05'][i]; return { id: uid(), d: addDays(t, -n), start, end: tstr(tmin(start) + mins), mins }; });
  S = { ...fresh(), habits, checks, counts, sleep, naps, settings: S.settings };
  save(); V.day = t; V.month = monthStart(t); V.week = weekStart(t); render(); toast('Sample data loaded');
}

/* ================= look ================= */
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const st = S.settings, root = document.documentElement;
  const dark = st.theme === 'dark' || (st.theme === 'system' && darkMq.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.palette = st.palette;
  $('meta[name="theme-color"]').setAttribute('content', getComputedStyle(root).getPropertyValue('--ground-top').trim());
}
darkMq.addEventListener?.('change', () => { if (S.settings.theme === 'system') applyLook(); });

/* film grain: random specks drawn once at the screen's own pixel size, like ISO 200-400 film */
(function grain() {
  try {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d'), img = x.createImageData(n, n), p = img.data;
    for (let i = 0; i < p.length; i += 4) { const v = Math.random() * 255; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = Math.random() < 0.5 ? 40 : 0; }
    x.putImageData(img, 0, 0);
    const root = document.documentElement.style;
    root.setProperty('--grain-img', `url(${c.toDataURL()})`);
    root.setProperty('--grain-size', `${n / (window.devicePixelRatio || 1)}px`);
    root.setProperty('--grain-op', '0.3');
  } catch (e) { /* the SVG fallback stays */ }
})();

/* ================= pointer light ================= */
/* the light on the glass follows the pointer (it glides, thanks to the registered --px/--py properties) */
let lightQ = null;
document.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  lightQ = [e.clientX, e.clientY];
  requestAnimationFrame(() => {
    if (!lightQ) return;
    const [mx, my] = lightQ; lightQ = null;
    for (const el of $$('.glass')) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      el.style.setProperty('--px', `${mx - r.left}px`);
      el.style.setProperty('--py', `${my - r.top}px`);
    }
  });
}, { passive: true });

function afterRender() {
  // open the month table at today rather than the 1st (once per month shown, so a tick does not move it)
  const w = $('#mwrap'), th = w && $('th.today', w);
  if (th && V.scrolled !== V.month + V.tab) { V.scrolled = V.month + V.tab; w.scrollLeft = th.offsetLeft + th.offsetWidth * 2 - w.clientWidth; }   // mostly past days, one to come
  if (V.tab !== 'month') V.scrolled = null;
}

/* ================= start ================= */
applyLook();
{ const t = location.hash.slice(1); if (['today', 'month', 'sleep', 'settings'].includes(t)) V.tab = t; }
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
