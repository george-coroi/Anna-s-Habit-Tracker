'use strict';
/* Habit Tracker: habits (with flexible schedules), a monthly completion table, and sleep tracking.
   Everything is saved in this browser (localStorage); cloud.js keeps a copy in a Google account if signed in. No build step. */

/* ================= storage ================= */
const KEY = 'habit-tracker-v1';
const fresh = () => ({ v: 1, yn: 1, habits: [], checks: {}, half: {}, counts: {}, mins: {}, tally: {}, sleep: {}, naps: [], plans: {}, off: {}, late: {}, none: {}, tests: [], dates: [], days: {}, focus: {}, settings: { theme: 'system', palette: 'night', margin: 15, marginHours: 15, goodDay: 80, group: 'off', parts: 'off', hello: 'on', goalBed: '22:30', goalWake: '07:00', goalHours: 480, bank: 'on' } });
/* ---- a saved copy can come from a file or the account, so nothing in it is taken on trust: what is not the kind of value
   it should be is left out. Without this a tampered backup could put its own code on the page, or a date the app loops on ---- */
const is = {
  text: (v, n = 400) => typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' ? String(v) : '',
  num: (v, a, b, none = null) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : none,
  int: (v, a, b, none = null) => { const n = is.num(v, a, b); return n == null ? none : Math.round(n); },
  day: v => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && ymd(parse(v)) === v ? v : null,
  time: v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '',
  id: v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v) && !(v in {}) ? v : null,
  colour: v => typeof v === 'string' && /^(#[0-9a-f]{3,8}|var\(--h[0-7]\))$/i.test(v) ? v : '#007AFF',
  list: v => Array.isArray(v) ? v : [],
  obj: v => v && typeof v === 'object' && !Array.isArray(v) ? v : {},
  words: v => [...new Set(is.list(v).map(x => is.text(x, 80).trim()).filter(Boolean))].slice(0, 60),
  one: (v, l, none = l[0]) => l.includes(v) ? v : none,
};
/* what is kept for each day: entries with a real date and something left once checked */
const byDay = (o, f, key = is.day) => { const out = {}; for (const [d, v] of Object.entries(is.obj(o))) if (key(d)) { const x = f(v); if (x != null) out[d] = x; } return out; };
/* the checked fields go over the rest of the entry, so anything a newer version has added is carried along */
const trim = o => { for (const k in o) if (o[k] == null) delete o[k]; return o; };
function checkedFreq(f) {
  f = is.obj(f); const n = is.int(f.n, 1, 31, 1), days = [...new Set(is.list(f.days).filter(d => Number.isInteger(d) && d >= 0 && d < 7))].sort();
  const total = is.int(f.total, 0, 10080), time = is.int(f.time, 0, 1440), count = is.int(f.count, 0, MOST), timed = time ? { time } : count ? { count } : {};   // the goals of a timed habit, in time.js
  if (total) return { type: 'weekly', n: 7, total };
  if (f.type === 'weekly' || f.type === 'monthly') return { type: f.type, n: f.type === 'weekly' ? Math.min(n, 7) : n, ...timed };
  if (f.type === 'days' && days.length) return { type: 'days', days, ...timed };
  if (f.type === 'interval') return { type: 'interval', every: is.int(f.every, 1, 365, 2), ...timed };
  return { type: 'daily', ...timed };
}
function checked(s) {
  s = is.obj(s); const t = today(), items = (l, f) => { const seen = new Set(); return is.list(l).filter(x => x && typeof x === 'object' && is.id(x.id) && !seen.has(x.id) && seen.add(x.id)).map(f).filter(Boolean); }, ids = v => { const l = [...new Set(is.list(v).filter(is.id))]; return l.length ? l : null; };
  const st = is.obj(s.settings), goal = (v, none) => is.time(v) || none, set = { ...st };
  for (const [k, f] of Object.entries({
    theme: v => is.one(v, ['system', 'light', 'dark']), palette: v => ['night', 'sunset', 'mint', 'ember', 'sakura'].includes(v) || Object.hasOwn(PICTURES, v) ? v : 'night',
    margin: v => is.int(v, 0, 240, 15), marginHours: v => is.int(v, 0, 240, 15), goodDay: v => is.int(v, 10, 100, 80), goodWas: v => is.list(v).filter(w => is.day(w?.to) && is.int(w.v, 10, 100)).map(w => ({ to: w.to, v: is.int(w.v, 10, 100) })).sort((a, b) => a.to < b.to ? -1 : 1), group: v => is.one(v, ['off', 'on']), parts: v => is.one(v, ['off', 'on']), hello: v => is.one(v, ['on', 'off']), bank: v => is.one(v, ['on', 'off']),
    goalBed: v => goal(v, '22:30'), goalWake: v => goal(v, '07:00'), goalHours: v => is.int(v, 30, 1200, 480),
  })) if (k in st) set[k] = f(st[k]);
  const night = e => { e = is.obj(e); return { ...e, score: is.num(e.score, 0, 100), asleep: is.num(e.asleep, 0, 1440), gHours: is.num(e.gHours, 0, 1440), tBed: is.time(e.tBed), tWake: is.time(e.tWake), aBed: is.time(e.aBed), aWake: is.time(e.aWake), tags: is.words(e.tags), note: is.text(e.note) }; };
  const out = { ...s, settings: set,
    habits: items(s.habits, h => { const name = is.text(h.name, 120).trim(); return name && { ...h, name, color: is.colour(h.color), kind: h.kind === 'reduce' ? 'reduce' : 'build', topic: is.text(h.topic, 60) || null, part: is.one(h.part, ['am', 'pm', 'eve'], null), unit: is.text(h.unit, 20).trim() || null, late: h.late === true, lateAt: is.time(h.lateAt), lateFrom: is.day(h.lateFrom), freq: h.kind === 'reduce' ? { type: 'daily' } : checkedFreq(h.freq), start: is.day(h.start) || t, end: is.day(h.end), archived: is.day(h.archived),
      was: Array.isArray(h.was) && h.was.length ? h.was.filter(w => is.day(w?.to)).map(w => ({ to: w.to, freq: checkedFreq(w.freq) })).sort((a, b) => a.to < b.to ? -1 : 1) : undefined,
      pauses: items(h.pauses, p => is.day(p.from) && is.day(p.to) && p.from <= p.to && p) }; }).map(h => { for (const k of ['was', 'pauses']) if (!h[k]?.length) delete h[k]; for (const k of ['part', 'unit', 'late', 'lateAt', 'lateFrom']) if (!h[k]) delete h[k]; return h; }),
    checks: byDay(s.checks, ids), half: byDay(s.half, ids), late: byDay(s.late, ids), counts: byDay(s.counts, v => { const o = {}; for (const [k, n] of Object.entries(is.obj(v))) if (is.id(k) && Number.isFinite(n)) o[k] = n; return Object.keys(o).length ? o : null; }),
    mins: byDay(s.mins, v => { const o = {}; for (const [k, l] of Object.entries(is.obj(v))) if (is.id(k)) { const x = items(l, e => { const m = is.int(e.m, 0, 1440); return m && trim({ ...e, m, s: is.text(e.s, 60).trim() || null }); }); if (x.length) o[k] = x; } return Object.keys(o).length ? o : null; }),
    tally: byDay(s.tally, v => { const o = {}; for (const [k, n] of Object.entries(is.obj(v))) { const x = is.id(k) && is.int(n, 0, MOST); if (x) o[k] = x; } return Object.keys(o).length ? o : null; }),
    sleep: byDay(s.sleep, night), plans: byDay(s.plans, p => { p = is.obj(p); return { ...p, tBed: is.time(p.tBed), tWake: is.time(p.tWake), gHours: is.num(p.gHours, 0, 1440) }; }),
    naps: items(s.naps, n => is.day(n.d) && { ...n, start: is.time(n.start), end: is.time(n.end), mins: is.int(n.mins, 0, 1440, 0) }),
    off: byDay(s.off, v => is.text(v, 60) || 'Day off'), none: byDay(s.none, v => v ? 1 : null), tests: items(s.tests, x => is.day(x.start) && { ...x, name: is.text(x.name, 120) }),
    dates: items(s.dates, x => { const start = is.day(x.start), end = is.day(x.end) || start; return start && end >= start && { ...x, name: is.text(x.name, 120), type: is.id(x.type) || undefined, start, end: dayDiff(start, end) > 400 ? addDays(start, 400) : end, lead: is.int(x.lead, 0, 120, undefined), after: is.int(x.after, 0, 120, undefined), t1: is.time(x.t1), t2: is.time(x.t2), note: is.text(x.note), yearly: !!x.yearly, off: !!x.off }; }),
    days: byDay(s.days, x => { x = is.obj(x); const o = trim({ ...x, k: is.words(x.k), main: is.text(x.main, 80) || null, went: is.one(x.went, ['yes', 'part', 'no'], null), better: is.words(x.better), well: is.words(x.well), missed: is.words(x.missed), alc: is.int(x.alc, 0, 3) }); for (const k in o) if (Array.isArray(o[k]) && !o[k].length) delete o[k]; return Object.keys(o).length ? o : null; }),
    focus: byDay(s.focus, x => { x = is.obj(x); const felt = {}; for (const [k, v] of Object.entries(is.obj(x.felt))) if (is.id(k)) felt[k] = is.one(v, ['easy', 'right', 'much'], 'right');
      return { ...x, felt, seen: x.seen ? 1 : undefined, list: items(x.list, y => { const own = y.t === 'own'; return is.one(y.t, ['habit', 'cut', 'topic', 'bed', 'hours', 'kind', 'own'], null) && (y.t !== 'bed' || is.time(y.at)) && trim({ ...y, h: is.id(y.h), at: is.time(y.at) || null, topic: is.text(y.topic, 60) || null, k: is.text(y.k, 80) || null, name: is.text(y.name, 120) || null, n: own ? null : is.int(y.n, 1, 31, 1), state: is.int(y.state, 0, 2) }); }).slice(0, 3) }; }, m => is.day(`${m}-01`)) };
  return out;
}
/* a saved copy from any version, with whatever it lacks filled in */
function adopt(s) {
  const f = fresh(); s = checked(s);
  f.settings.marginHours = s.settings?.margin ?? f.settings.marginHours;   // one setting used to cover the times and the hours
  if (!s.yn) s = { ...s, counts: yesNo(s) };
  return { ...f, ...s, v: 1, yn: 1, half: s.half || {}, counts: s.counts || {}, mins: s.mins || {}, tally: s.tally || {}, naps: s.naps || [], plans: s.plans || {}, off: s.off || {}, late: s.late || {}, none: s.none || {}, tests: s.tests || [], dates: s.dates || [], days: s.days || {}, focus: s.focus || {}, settings: { ...f.settings, ...(s.settings || {}) } };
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
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    const s = JSON.parse(raw);
    if (s && s.v) { const x = adopt(s); last = raw; return x; }
  } catch (e) { if (raw) try { localStorage.removeItem('habit-tracker-sync'); localStorage.setItem(`${KEY}-unread`, raw); } catch (x) { /* storage blocked */ } }   // the next save would write over it, so a copy is kept
  return fresh();
}
/* what is kept beside the store: when each finding was first seen, and a copy that could not be read. Goes when the data does */
const forget = () => { for (const k of ['habits-found', `${KEY}-unread`]) try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } };
let edits = 0;   // goes up with every save, so patterns.js knows when to work things out again
/* the text this tab last read or wrote. If the saved copy is no longer that, another tab has saved since, so its changes are
   joined with the ones here rather than written over */
let last = null;
function store() {
  edits++;
  try {
    const now = localStorage.getItem(KEY);
    if (last && now && now !== last) try { S = merge(JSON.parse(last), JSON.parse(now), S); } catch (e) { /* the other copy cannot be read: this one stands */ }
    const text = JSON.stringify(S);
    try { localStorage.setItem(KEY, text); } catch (e) { localStorage.removeItem('habit-tracker-base'); localStorage.setItem(KEY, text); }   // short of room: the copy kept for syncing goes first
    last = text;
  } catch (e) { toast('Could not save: storage is full or blocked'); }
}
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
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h9M18 7h1M5 17h1M10 17h9"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z"/></svg>',
};

/* ---- two copies that were changed apart, joined by looking at what both started from (`was`). What only one side changed is
   taken from that side, deletions included. Where both changed the same thing, `mine` wins. With no `was` everything is kept ---- */
const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x);
function same(a, b) {
  a ??= null; b ??= null; if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length)) return false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) return false;
  return true;
}
/* path: the key at each level. A schedule is one choice, and a night one was deleted from is not brought back in pieces */
function join(was, theirs, mine, path = []) {
  if (same(mine, was) || same(theirs, mine)) return theirs;
  if (same(theirs, was)) return mine;
  const key = path.at(-1), whole = ['sleep', 'plans'].includes(path[0]) && path.length === 2;
  if (key === 'freq' || key === 'was' || (whole && (mine == null || theirs == null))) return mine ?? theirs;
  const like = mine ?? theirs, both = [mine, theirs].every(x => x == null || (typeof x === 'object' && Array.isArray(x) === Array.isArray(like)));
  if (!both) return mine ?? theirs;
  if (Array.isArray(like)) {
    const id = x => isMap(x) ? x.id : x, [W, T, M] = [was, theirs, mine].map(l => new Map((Array.isArray(l) ? l : []).map(x => [id(x), x]))), order = m => [...m.keys()].filter(k => W.has(k) && T.has(k) && M.has(k));
    const [a, b] = !W.size || !same(order(M), order(W)) ? [M, T] : [T, M], out = [];
    for (const k of new Set([...a.keys(), ...b.keys()])) { if (T.has(k) && M.has(k)) out.push(isMap(M.get(k)) ? join(W.get(k), T.get(k), M.get(k), [...path, k]) : k); else if (!W.has(k)) out.push(M.get(k) ?? T.get(k)); }
    return out;
  }
  const out = {};
  for (const k of new Set([...Object.keys(theirs || {}), ...Object.keys(mine || {})])) { const v = join(was?.[k], theirs?.[k], mine?.[k], [...path, k]); if (v !== undefined) out[k] = v; }
  return out;
}
function merge(was, theirs, mine) {
  const tidy = x => x && adopt(JSON.parse(JSON.stringify(x))); was = tidy(was); const s = join(was || undefined, tidy(theirs), tidy(mine)), live = new Set(s.habits.map(h => h.id)), gone = new Set((was?.habits || []).map(h => h.id).filter(id => !live.has(id)));
  // a habit deleted on one side takes its ticks from the other side with it, and done beats partly done
  for (const d in s.checks) s.checks[d] = s.checks[d].filter(id => !gone.has(id));
  for (const d in s.half) s.half[d] = s.half[d].filter(id => !gone.has(id) && !s.checks[d]?.includes(id));
  for (const d in s.late) s.late[d] = s.late[d].filter(id => live.has(id) && (s.checks[d]?.includes(id) || s.half[d]?.includes(id)));   // late only means something on a day it was done
  for (const o of [s.counts, s.mins, s.tally]) for (const d in o) for (const id of gone) delete o[d][id];
  return adopt(s);
}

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
const running = (h, s) => s >= h.start && (!h.end || s <= h.end) && (!h.archived || s < h.archived);
/* h.pauses holds the breaks from one habit, first and last day included. Nothing is due in one and the streak is kept.
   A day with something logged on it is never paused, so what was done always counts */
const pausedOn = (h, s) => { const p = h.pauses?.find(p => s >= p.from && s <= p.to); return p && !(isReduce(h) ? did(h, s) != null : amount(h, s)) ? p : null; };
const active = (h, s) => running(h, s) && !pausedOn(h, s);
/* the pause a habit is in, or the next one coming */
const pauseOf = h => (h.pauses || []).filter(p => p.to >= today()).sort((a, b) => a.from < b.from ? -1 : 1)[0] || null;
const dayName = d => d === addDays(today(), 1) ? 'tomorrow' : d === today() ? 'today' : `${fmtDay(d)}${Math.abs(dayDiff(today(), d)) > 180 ? ` ${d.slice(0, 4)}` : ''}`;
/* why a habit is not on Today: it has not started, or it is paused. Empty for the rest */
const waiting = h => { const t = today(), p = pausedOn(h, t), l = lastDay(h); return l && l < t ? '' : h.start > t ? `Starts ${dayName(h.start)}` : !p ? '' : l && p.to >= l ? `Paused until it ends ${dayName(l)}` : `Paused, back ${dayName(addDays(p.to, 1))}`; };
/* the last day a habit runs (its end date, or the day before it was archived), or null */
const lastDay = h => { const x = h.archived ? addDays(h.archived, -1) : null; return h.end && (!x || h.end < x) ? h.end : x; };
const upTo = h => { const t = today(), l = lastDay(h); return l && l < t ? l : t; };
/* S.checks holds the habits done each day and S.half the ones partly done, which count as half. An id is in one or neither. */
const isDone = (h, s) => amount(h, s) === 1;
const isHalf = (h, s) => { const x = amount(h, s); return x > 0 && x < 1; };
/* the share of a day's worth that was done. Ticked habits: 1, a half or 0. Timed and counted ones: how much of the goal, up to 1 */
function amount(h, s) {
  const f = freqAt(h, s), g = timeOf(f);
  if (f.count) return Math.min(1, tallyOn(h, s) / f.count);
  if (!g) return (S.checks[s] || []).includes(h.id) ? 1 : (S.half[s] || []).includes(h.id) ? 0.5 : 0;
  const m = minsOn(h, s); if (!m) return 0;
  return m >= g || (f.total && minsIn(h, weekStart(s), s) >= f.total) ? 1 : m / g;
}
/* to the half below, so that nearly done never reads as done */
const halves = n => { const k = Math.floor(n * 2 + 1e-6) / 2; return k % 1 ? `${Math.floor(k) || ''}½` : `${k}`; };
function scheduled(h, s) {
  const f = freqAt(h, s);
  if (f.type === 'daily') return true;
  if (f.type === 'days') return f.days.includes(dow(s));
  if (f.type === 'interval') { const d = dayDiff(h.start, s); return d >= 0 && d % f.every === 0; }
  return false;
}
/* S.off holds the days off, by date, with the reason. Nothing is due on one, but anything done still counts. */
/* A date saved with "count these as days off" makes its days off as well (safeDays, in days.js). */
const isOff = s => !!(S.off[s] || safeDays()[s]);
const offIn = (a, b, h) => {
  const l = new Set(Object.keys({ ...S.off, ...safeDays() }).filter(d => d >= a && d <= b));
  for (const p of h?.pauses || []) for (let d = p.from > a ? p.from : a; d <= p.to && d <= b; d = addDays(d, 1)) if (pausedOn(h, d)) l.add(d);
  return l.size;
};
/* nothing is asked of this habit on this day: a day off, or it is paused */
const skipped = (h, d) => isOff(d) || !!pausedOn(h, d);
/* what a habit's schedule was on a day. Taking a suggestion in the month review changes it from that day on and keeps the
   old one in `was`, so the days before are still judged by the goal they had */
const freqAt = (h, s) => h.was?.find(w => s <= w.to)?.freq || h.freq;
function period(h, s) {
  if (h.freq.type === 'weekly') { const a = weekStart(s); return [a, addDays(a, 6)]; }
  return [monthStart(s), monthEnd(s)];
}
function countIn(h, a, b) {
  if (h.freq.total) { const g = freqAt(h, b).total; return g ? minsIn(h, a, b) / g * 7 : 0; }   // in shares of the week, and past seven when it goes over
  const own = h.freq.time || h.freq.count || h.was; let n = 0;
  for (const d in S.checks) if (d >= a && d <= b && S.checks[d].includes(h.id) && !(own && measuredOn(h, d))) n++;
  for (const d in S.half) if (d >= a && d <= b && S.half[d].includes(h.id) && !(own && measuredOn(h, d))) n += 0.5;
  if (own) for (const d in S.mins) if (d >= a && d <= b && S.mins[d][h.id] && timedOn(h, d)) n += amount(h, d);
  if (own) for (const d in S.tally) if (d >= a && d <= b && S.tally[d][h.id] && countedOn(h, d)) n += amount(h, d);
  return n;
}
function describe(h) {
  const f = h.freq;
  if (f.total) return `${dur(f.total)} a week`;
  if (f.time) return `${describe({ freq: { ...f, time: 0 } })}, ${dur(f.time)}`;
  if (f.count) return `${describe({ freq: { ...f, count: 0 } })}, ${f.count}${h.unit ? ` ${h.unit}` : ' each time'}`;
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
/* v is 1 done, 0.5 partly done, 0 neither */
function setAmount(h, s, v) {
  if (countedOn(h, s)) return putTally(h, s, Math.ceil(countOf(h, s) * v));
  if (!v) putLate(h, s, false); else if (!amount(h, s) && lateNow(h, s)) putLate(h, s, true);
  for (const [k, on] of [['checks', v === 1], ['half', v === 0.5]]) {
    const list = (S[k][s] || []).filter(x => x !== h.id);
    if (on) list.push(h.id);
    if (list.length) S[k][s] = list; else delete S[k][s];
  }
  save();
}
function toggle(h, s) { const on = !isDone(h, s); setAmount(h, s, on ? 1 : 0); return on; }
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
/* ---- parts of the day: a habit can belong to one. Only used while Settings > Parts of the day is on ---- */
const PARTS = { am: 'Morning', pm: 'Afternoon', eve: 'Evening' };
const partNow = (h = new Date().getHours()) => h < 4 ? 'eve' : h < 12 ? 'am' : h < 18 ? 'pm' : 'eve';
const partOrder = d => { const all = Object.keys(PARTS), i = all.indexOf(partNow()); return d === today() ? [all[i], '', ...all.slice(i + 1), ...all.slice(0, i)] : [...all, '']; };
/* ---- topics: one per habit, picked from these or typed in; anything typed is remembered because a habit uses it ---- */
const TOPICS = ['Exercise', 'Mental', 'Health', 'Study', 'Home', 'Food', 'Social'];
const allTopics = () => [...new Set([...TOPICS, ...S.habits.map(h => h.topic).filter(Boolean)])];
const topicTag = h => h.topic ? `<b class="topic">${esc(h.topic)}</b>` : '';
function streak(h) {
  const t = today();
  if (!isFlex(h)) {
    let n = 0;
    for (let d = upTo(h), i = 0; i < 1500 && d >= h.start; i++, d = addDays(d, -1)) {
      if (!scheduled(h, d)) continue;
      if (isDone(h, d)) n++; else if (d !== t && !isHalf(h, d) && !skipped(h, d)) break;   // a day off or partly done keeps a streak going without adding to it
    }
    return n;
  }
  let n = 0, [a, b] = period(h, upTo(h));
  for (let i = 0; i < 300 && b >= h.start; i++) {
    const got = countIn(h, a, b); if (got >= freqAt(h, b).n - 1e-6) n++; else if (i > 0 && !offIn(a, b, h) && !(got && timeOf(h.freq))) break;   // any time at all keeps a timed one going
    [a, b] = period(h, addDays(a, -1));
  }
  return n;
}
const streakLen = (h, n) => { const u = { daily: 'day', weekly: 'week', monthly: 'month' }[h.freq.type]; return u ? `${n} ${u}${n === 1 ? '' : 's'}` : `${n} in a row`; };
function streakText(h) {
  const n = streak(h);
  if (!n) return '';
  const u = h.freq.type === 'weekly' ? 'week' : h.freq.type === 'monthly' ? 'month' : h.freq.type === 'daily' ? 'day' : null;
  return u ? `${n}-${u} streak` : `${n} in a row`;
}
function nextDue(h, s) {
  const p = pausedOn(h, addDays(s, 1)); if (h.start > s) s = addDays(h.start, -1); else if (p) s = p.to;
  for (let i = 1; i <= 62; i++) { const d = addDays(s, i); if (active(h, d) && scheduled(h, d) && !isOff(d)) return d; }
  return null;
}
/* how a habit stands on one day: what group it falls in on the Today view */
function standing(h, s) {
  if (!isFlex(h)) return { group: scheduled(h, s) ? 'due' : 'rest' };
  const [a, b] = period(h, s);
  const got = countIn(h, a, b), before = got - (h.freq.total ? countIn(h, s, s) : amount(h, s));
  const need = freqAt(h, b).n;
  return { group: before < need - 1e-6 ? 'due' : 'met', got, need };
}
/* the share of a habit done across a range of days, up to today. Fixed schedules: done on due days / due days.
   Flexible ones: ticks against the target, pro rata for the part of the range that has passed. */
function score(h, a, b) {
  const t = today(), end = b < t ? b : t;
  const from = a > h.start ? a : h.start;
  const l = lastDay(h), to = l && l < end ? l : end;
  if (to < from) return null;
  /* a goal that was changed part way through is counted in two halves, each against the goal it had */
  const cut = h.was?.find(w => w.to >= from && w.to < to);
  if (cut) { const x = score(h, from, cut.to), y = score(h, addDays(cut.to, 1), to); if (!x || !y) return x || y; const num = x.num + y.num, den = x.den + y.den; return { num, den, pct: Math.min(1, num / den), done: x.done + y.done }; }
  const f = freqAt(h, to);
  if (f.type !== 'weekly' && f.type !== 'monthly') {
    let due = 0, done = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (scheduled(h, d) && (!skipped(h, d) || amount(h, d))) { due++; done += amount(h, d); }
    return due ? { num: done, den: due, pct: done / due, done } : null;
  }
  const days = dayDiff(from, to) + 1 - offIn(from, to, h);
  if (days < 1) return null;
  const done = countIn(h, from, to);
  const target = f.n * days / (f.type === 'weekly' ? 7 : dim(from));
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
  const { margin: m, marginHours: mh } = S.settings;
  const onBed = bedOff != null && Math.abs(bedOff) <= m, onWake = wakeOff != null && Math.abs(wakeOff) <= m;
  const onHours = asleep != null && asleep >= goal - mh;
  return { asleep, bedOff, wakeOff, goal, vsGoal: asleep != null ? asleep - goal : null, onBed, onWake, onHours, hits: onBed + onWake + onHours };
}
const goalRule = () => { const { margin: m, marginHours: mh } = S.settings; return `A time counts as hit within ${m} min of the plan, or of your usual goal on nights with no plan. Hours count ${mh ? `when no more than ${dur(mh, true)} under the goal` : 'once they reach the goal'}.`; };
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
const usedTags = () => { const n = Object.create(null); for (const d in S.sleep) for (const x of S.sleep[d].tags || []) n[x] = (n[x] || 0) + 1; return n; };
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
const V = { tab: 'today', day: today(), month: monthStart(today()), week: weekStart(today()), hist: 7, tag: null, range: 30, month_: 'summary', sleep_: 'night', ins_: '', one: null, how: 'done', chart: 'plan', open: {} };
const app = $('#app');

/* Update the page in place: only what changed is touched, so glass panels that did not change keep their layers
   (no repaint of the blur) and a tick animates on the same element. A different screen is swapped whole. */
function morph(a, b) {
  if (a.nodeType !== 1 || a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) { a.replaceWith(b); return; }
  if ('roll' in a.dataset && 'roll' in b.dataset) { roll(a, b.textContent); return; }
  if (a.classList.contains('glass')) for (const k of ['--px', '--py']) { const v = a.style.getPropertyValue(k); if (v) b.style.setProperty(k, v); }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  const bc = [...b.childNodes];
  [...a.childNodes].forEach((n, i) => { if (!n.isEqualNode(bc[i])) morph(n, bc[i]); });
}
/* a number changes digit by digit, up for more and down for less; anything but digits just changes */
function roll(el, to) {
  const from = el.now ?? el.textContent; if (from === to) return;
  el.now = to; clearTimeout(el.rolling);
  const digit = c => /[\d½]/.test(c), num = t => parseFloat(t.replace('½', '.5').replace(/^\./, '0.')) || 0, off = to.length - from.length;
  const parts = [...to].map((c, i) => { const was = from[i - off] ?? ''; return was === c ? esc(c) : digit(c) && (!was || digit(was)) ? `<span class="dg">${was ? `<span class="was" aria-hidden="true">${was}</span>` : ''}<span>${c}</span></span>` : null; });
  if (parts.includes(null)) { el.textContent = to; return; }
  el.style.setProperty('--way', num(to) < num(from) ? -1 : 1);
  el.innerHTML = parts.join('');
  el.rolling = setTimeout(() => { el.textContent = to; }, 700);
}
/* two screens that open from another one: its tab stays lit, and they have a way back */
const UNDER = { month: 'insights', settings: 'today' };
const backBtn = (to, name) => `<button type="button" class="back" data-act="goto" data-v="${to}">${ICON.left}${name}</button>`;
function render() {
  const fn = { today: renderToday, month: renderMonth, sleep: renderSleep, insights: renderInsights, settings: renderSettings }[V.tab];
  const next = document.createElement('div');
  next.className = 'view'; next.dataset.tab = V.tab;
  next.innerHTML = fn();
  const cur = app.firstElementChild, strip = $('#strip'), left = strip?.scrollLeft;
  if (cur && cur.dataset.tab === V.tab) morph(cur, next); else app.replaceChildren(next);
  $$('.tab').forEach((b, i) => {
    const on = b.dataset.tab === (UNDER[V.tab] || V.tab);
    b.setAttribute('aria-current', on ? 'page' : 'false');
    if (on) $('#tabbar').style.setProperty('--i', i);
    b.classList.toggle('ask', b.dataset.tab === 'today' && !on && !!askBack());   // a dot while a day is waiting to be looked back on
  });
  // a day with more or fewer cards redraws the whole view: keep the strip where it was
  if (strip && !strip.isConnected && $('#strip')) $('#strip').scrollLeft = left;
  afterRender();
}
function go(tab) {
  if (tab === V.tab) { if (tab === 'today' && V.day !== today()) { V.day = today(); render(); } window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  V.tab = tab;
  if (tab === 'settings') window.Cloud?.warm();
  history.replaceState(null, '', '#' + tab);
  window.scrollTo(0, 0);
  render();
}

/* ================= Shared pieces =================
   Screens stay short: a segmented control splits a tab into views, fine print sits behind an (i), long lists fold
   away, and a row opens a sheet with everything about it. */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const segs = (key, opts, cls = '') => `<div class="seg kind ${cls}" role="group">${opts.map(([v, l]) => `<button type="button" data-act="view" data-k="${key}" data-v="${v}" aria-pressed="${V[key] === v}">${l}</button>`).join('')}</div>`;
const cardTop = (title, right = '', key, note) => `<div class="card-top"><h2>${title}${key ? `<button type="button" class="ibtn" data-act="open" data-k="${key}" aria-expanded="${!!V.open[key]}" aria-label="About ${title.replace(/<.*/, '')}">i</button>` : ''}</h2>${String(right).startsWith('<') ? right : right ? `<span class="muted">${right}</span>` : ''}</div>${key && V.open[key] ? `<p class="small muted note">${note}</p>` : ''}`;
const li = (label, sub, val, cls = '') => `<div class="set-row"><span class="l">${label}${sub ? `<small>${sub}</small>` : ''}</span><b class="val ${cls}">${val}</b></div>`;
const ringSvg = (pct, inner, cls = '', col = '') => `<div class="ring ${cls}"${col ? ` style="--ring:${col}"` : ''}><svg viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="37"/><circle class="val" cx="42" cy="42" r="37" stroke-dasharray="${2 * Math.PI * 37}" stroke-dashoffset="${2 * Math.PI * 37 * (1 - pct)}"/></svg><div class="pct"><span${/</.test(inner) ? '' : ' data-roll'}>${inner}</span></div></div>`;
/* with a picture theme the day is shown by its picture instead of a ring */
const picture = () => PICTURES[S.settings.palette];
const isDark = () => document.documentElement.dataset.theme === 'dark';
const markSvg = (pct, pic = picture()) => `<svg viewBox="0 0 84 84" aria-hidden="true">${pic.mark(pct, isDark())}</svg>`;
/* the share of the habits due on a day that were done, or null when nothing was due */
const dayShare = d => { const c = dayCount(d); return c && c.done / c.due; };
function dayCount(d) {
  if (isOff(d)) return null;
  let due = 0, done = 0, more = 0, any = 0;
  for (const h of builds()) {
    if (!active(h, d)) continue;
    const n = amount(h, d);
    if (isFlex(h) && n && measuredOn(h, d)) { more += n; any++; }   // no set day, so a little only ever adds to the day
    else if (isFlex(h) ? n : scheduled(h, d)) { due++; done += n; }
  }
  return due ? { done: done + more, due: due + more } : any ? { done: more, due: any } : null;
}

/* ================= Today ================= */
/* seven days a page, the last page ending today, swiped sideways; goes back further when an older day is open */
const stripPage = d => Math.floor(Math.round((parse(today()) - parse(d)) / 864e5) / 7);
/* the same share the card under it shows for that day */
const stripShare = d => { const due = builds().filter(h => active(h, d) && standing(h, d).group === 'due'); return due.length ? sum(due.map(h => amount(h, d))) / due.length : null; };
function dayStrip() {
  let out = '';
  for (let p = Math.max(4, stripPage(V.day)); p >= 0; p--) {
    out += `<div class="wk">${Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today(), i - 6 - 7 * p), j = judge(d, true), x = j && j.share, n = x == null ? 0 : Math.round(x * 100), say = x == null ? '' : j.points == null ? `, ${n}% done` : `, ${n} points`;
      const off = isOff(d) ? ', day off' : '', dim = off ? ' data-off' : '';
      if (picture()) return `<button type="button" class="pic"${dim} data-act="pick-day" data-d="${d}" aria-pressed="${d === V.day}" aria-label="${esc(fmtLong(d))}${say}${off}"><span>${DOW[dow(d)]}</span>${markSvg(x || 0)}<b>${Number(d.slice(8))}</b></button>`;
      return `<button type="button"${dim} data-act="pick-day" data-d="${d}" aria-pressed="${d === V.day}" aria-label="${esc(fmtLong(d))}${say}${off}"><span>${DOW[dow(d)]}</span><i style="--p:${n}" class="${j?.good ? 'good' : ''}"><b>${Number(d.slice(8))}</b></i></button>`;
    }).join('')}</div>`;
  }
  return `<div class="strip" id="strip">${out}</div>`;
}
function renderToday() {
  const s = V.day;
  const all = S.habits.filter(h => active(h, s));
  const list = all.filter(h => !isReduce(h)), cuts = all.filter(isReduce);
  const head = `
    <header class="head">
      <div><p class="eyebrow">${(x => x ? `${esc(fmtDay(s))}${x}` : esc(fmtLong(s)))(soonLine(s))}</p><h1>${esc(relDay(s))}</h1></div>
      <div class="head-actions"><button class="btn glassy icon-btn" data-act="goto" data-v="settings" aria-label="Settings">${ICON.settings}</button></div>
    </header>`;
  if (!S.habits.length) {
    return head + `<section class="glass card empty"><h2>No habits yet</h2>
      <p>Add something you want to do more often, or something you want to cut back on.</p>
      <button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;
  }
  const groups = { due: [], met: [], rest: [] };
  for (const h of list) groups[standing(h, s).group].push(h);
  const flagged = groups.due.filter(h => focusNote(h, s)); groups.due = [...flagged, ...groups.due.filter(h => !flagged.includes(h))];   // this month's focuses come first
  const due = groups.due.length, done = sum(groups.due.map(h => amount(h, s))), left = groups.due.filter(h => !isDone(h, s)).length;
  const v = judge(s, true), pct = due ? v.share : 1, pts = !!v && v.points != null;
  const off = S.off[s] || safeDays()[s], extra = sum([...groups.met, ...groups.rest].map(h => amount(h, s)));
  const good = !!v?.good;
  const msg = off ? `${off}. Nothing counts as missed` : !due ? 'Nothing due. A rest day.' : done === due ? 'All done. Lovely work.' : good ? `A good day already${v.busy ? ', on a busy day' : ''}. ${left} left if you want` : `${v.need} more for a good day`;
  const sumUp = `${picture() ? `<div class="mark">${markSvg(pct)}</div>` : ringSvg(pct, `${Math.round(pct * 100)}${pts ? '' : '%'}`, good ? 'good' : '')}
      <div><div class="big" data-roll>${off ? 'Day off' : pts ? plural(v.points, 'point') : due ? `${halves(done)} of ${due} done` : 'Free day'}</div><div class="muted">${picture() && due && done !== due && !off && !pts ? `<span data-roll>${Math.round(pct * 100)}%</span>. ` : ''}${esc(msg)}${extra ? `, plus ${halves(extra)} extra` : ''}</div></div>`;
  const summary = v?.rows ? `<section class="glass card flush"><button type="button" class="summary" data-act="open" data-k="pts" aria-expanded="${!!V.open.pts}">${sumUp}<span class="chev">${ICON.right}</span></button>${pointRows(v)}</section>` : `<section class="glass card summary">${sumUp}</section>`;
  const card = (title, right, body) => `<section class="glass card flush"><div class="card-top"><h2>${title}</h2><span class="muted" data-roll>${right}</span></div>${body}</section>`;
  const rows = (arr, rest, grouped) => arr.map(h => habitRow(h, s, rest, grouped)).join('');
  /* with grouping on, Due is split under its topics, in the order they come up, with untagged habits last */
  const byTopic = [...new Set(groups.due.map(h => h.topic || ''))].sort((p, q) => !p - !q);
  const grouped = S.settings.group === 'on' && groups.due.some(h => h.topic);
  /* parts of the day, if switched on: today opens at the part it is now, then what is still to come, then what has gone by */
  const split = S.settings.parts === 'on' && !off && groups.due.some(h => h.part);
  const dueSec = due && split ? partOrder(s).map(k => { const l = groups.due.filter(h => (h.part || '') === k), n = l.filter(h => !isDone(h, s)).length; return l.length ? card(k ? PARTS[k] : 'Any time', n ? `${n} left` : 'All done', rows(l)) : ''; }).join('') : due ? card(off ? 'Only if you want to' : 'Due', done === due ? 'All done' : off ? `${halves(done)} done` : `${left} left`, grouped
    ? byTopic.map(x => `<h3 class="sub">${x ? esc(x) : 'No topic'}</h3>${rows(groups.due.filter(h => (h.topic || '') === x), false, true)}`).join('') : rows(groups.due)) : '';
  const cutSec = cuts.length ? card('Cutting back', `${cuts.filter(h => did(h, s) === false).length} of ${cuts.length} avoided`, cuts.map(h => reduceRow(h, s)).join('')) : '';
  const offRow = `<section class="glass card flush"><button type="button" class="set-row" data-act="dayoff" data-d="${s}"><span class="l">Day off<small>${off ? `${esc(off)}, tap to change` : 'ill, away or resting, with streaks kept'}</small></span><span class="chev">${ICON.right}</span></button></section>`;
  const weekly = s === today() && dow(s) === 6 ? `<section class="glass card flush"><button type="button" class="set-row" data-act="round-up"><span class="l">Weekly round-up<small>how this week went, and one thing to try next</small></span><span class="chev">${ICON.right}</span></button></section>` : '';
  /* everything that is not needed on most days, behind one row */
  const part = (title, arr, rest) => arr.length ? `<section class="glass card flush"><h3 class="sub">${title}</h3>${rows(arr, rest)}</section>` : '', now = s === today();
  const n = groups.met.length + groups.rest.length + (now ? S.habits.filter(waiting).length : 0);
  const more = `<section class="glass card flush">${foldRow('more', 'More', n ? plural(n, 'habit') : '')}</section>${V.open.more ? part('Target met', groups.met) + part('Not due today', groups.rest, true) + (now ? waitCard() : '') + (off ? '' : offRow) : ''}`;
  return head + dayStrip() + summary + dayCard(s) + (now ? askCard() : '') + (off ? offRow : '') + (now ? reviewRow() + catchCard() : '') + weekly + dueSec + cutSec + nightRow(s) + more;
}
/* habits that are paused or have not started yet, so none of them goes missing */
function waitCard() {
  const l = S.habits.filter(waiting); if (!l.length) return '';
  const p = l.filter(h => h.start <= today()).length;
  return `<section class="glass card flush">${foldRow('waiting', !p ? 'Starting later' : p === l.length ? 'Paused' : 'Paused or starting later', l.length)}${V.open.waiting ? l.map(h => `<button type="button" class="set-row" data-act="info" data-id="${h.id}">${gdot(hc(h))}<span class="l grow">${esc(h.name)}<small>${esc(waiting(h))}</small></span><span class="chev">${ICON.right}</span></button>`).join('') : ''}</section>`;
}
const foldRow = (key, title, n) => `<button type="button" class="set-row fold" data-act="open" data-k="${key}" aria-expanded="${!!V.open[key]}"><h2>${title}</h2><span class="muted">${n}</span><span class="chev">${ICON.right}</span></button>`;
function reduceRow(h, s) {
  const v = did(h, s), wk = didIn(h, weekStart(s), s).did;
  const sub = s === today() && clearRun(h) ? runText(clearRun(h)) : wk ? `${plural(wk, 'day')} this week` : 'Not this week';
  const opt = (x, l) => `<button type="button" class="yn ${x ? 'yes' : 'no'}" data-act="did" data-id="${h.id}" data-d="${s}" data-v="${x}" aria-pressed="${v === !!x}" aria-label="${esc(h.name)}: ${l}">${l}</button>`;
  return `<div class="hrow rrow">
    <button type="button" class="hinfo" data-act="info" data-id="${h.id}"><span class="tx">${esc(h.name)}</span><small>${sub}</small></button>
    <div class="ynbox" role="group" aria-label="${esc(h.name)}">${opt(0, 'Didn’t')}${opt(1, 'Did it')}</div>
  </div>`;
}
/* one quiet line each; everything else about the habit is in its sheet */
function habitRow(h, s, rest, grouped) {
  const done = isDone(h, s), half = isHalf(h, s), st = standing(h, s), n = streak(h), slip = !done && s === today() && slips()[h.id];
  let sub = isFlex(h) ? `${halves(st.got)} of ${st.need} this ${h.freq.type === 'weekly' ? 'week' : 'month'}` : describe(h);
  if (rest && !isFlex(h)) { const x = nextDue(h, s); if (x) sub = `Next ${relDay(x) === 'Tomorrow' ? 'tomorrow' : fmtDay(x)}`; }
  const focus = !rest && focusNote(h, s);
  if (timedOn(h, s)) return timeRow(h, s, focus ? `${FLAG}${esc(focus)}. ` : grouped ? '' : topicTag(h));
  if (countedOn(h, s)) return tallyRow(h, s, focus ? `${FLAG}${esc(focus)}. ` : grouped ? '' : topicTag(h));
  return `<div class="hrow${done ? ' done' : ''}" style="--c:${hc(h)}">
    <button class="check" style="--c:${hc(h)}" aria-pressed="${half ? 'mixed' : done}" data-act="tick" data-id="${h.id}" data-d="${s}" aria-label="${esc(h.name)}: ${done ? 'done' : half ? 'partly done' : 'not done'}">${ICON.check}</button>
    <button type="button" class="hinfo" data-act="info" data-id="${h.id}"><span class="tx">${esc(h.name)}</span><small>${focus ? `${FLAG}${esc(focus)}` : `${grouped ? '' : topicTag(h)}${h.late && wasLate(h, s) && (done || half) ? `${half ? 'Partly done' : 'Done'} late` : half ? 'Partly done' : slip ? `<b class="slip">${esc(slip)}</b>` : esc(sub)}`}</small></button>
    ${n ? `<span class="end" aria-label="${streakText(h)}">${streakLen(h, n)}</span>` : ''}
  </div>${lateRow(h, s)}`;
}
/* everything about one habit */
function habitInfo(id) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const t = today(), day = V.tab === 'today' ? V.day : t, cut = isReduce(h), a = addDays(weekStart(t), -21), m = monthStart(t);
  const cells = Array.from({ length: 28 }, (_, i) => {
    const d = addDays(a, i); let cls = 'dot', inner = '';
    if (d <= t && running(h, d)) {
      if (cut) { const v = did(h, d); cls = v == null ? 'off' : v ? 'did' : 'done'; } else cls = cellState(h, d, t) + timeCell(h, d);
      inner = cls.startsWith('done') ? ICON.check : cls === 'did' ? ICON.cross : '';
    }
    return `<i class="cell ${cls}"${timeShade(h, d, cls)} title="${esc(fmtDay(d))}${cls.includes(' time') ? `, ${loggedText(h, d)}` : ''}">${inner}</i>`;
  }).join('');
  const rows = [];
  if (cut) { const x = didIn(h, m, t), run = clearRun(h); rows.push(li('This week', '', plural(didIn(h, weekStart(t), t).did, 'day')), li('Avoided this month', '', x.n ? `${Math.round((1 - x.did / x.n) * 100)}%` : '–'), li('Days without it', 'since the last time', run)); }
  else {
    const x = score(h, m, t), st = standing(h, t), nx = !isFlex(h) && nextDue(h, t);
    rows.push(li('Streak', '', streak(h) ? streakLen(h, streak(h)) : 'None yet'), li('Done this month', x ? (timeOf(h.freq) ? dur(minsIn(h, m, t)) : isFlex(h) ? `${halves(x.done)} ${x.done === 1 ? 'time' : 'times'}` : `${halves(x.num)} of ${x.den} due`) : '', x ? `${Math.round(x.pct * 100)}%` : '–'));
    if (timeOf(h.freq)) rows.push(li('Time this week', h.freq.total ? `goal ${dur(h.freq.total)}` : '', dur(minsIn(h, weekStart(t), t))));
    if (h.late) { const l = Object.keys(S.late).filter(d => d >= m && d <= t && wasLate(h, d)).length; rows.push(li('Late this month', h.lateAt ? `after ${esc(h.lateAt)}` : '', plural(l, 'time'))); }
    if (h.freq.count) rows.push(li('In total this month', '', `${tallyIn(h, m, t).toLocaleString('en-GB')}${h.unit ? ` ${esc(h.unit)}` : ''}`));
    if (isFlex(h) && !h.freq.total) rows.push(li(h.freq.type === 'weekly' ? 'This week' : 'This month', '', `${halves(st.got)} of ${st.need}`));
    rows.push(li('Strength', 'climbs with each one done', `${strength(h)} of 100`));
    if (nx) rows.push(li('Next due', '', esc(relDay(nx))));
  }
  rows.push(li(h.start > t ? 'Starts' : 'Started', '', esc(dayName(h.start))));
  const pz = pauseOf(h), ran = !lastDay(h) || lastDay(h) >= t;
  if (pz && ran) rows.push(li(pausedOn(h, t) ? 'Paused' : 'Pause', `${esc(dayName(pz.from))} to ${esc(dayName(pz.to))}`, `Back ${esc(dayName(addDays(pz.to, 1)))}`));
  if (h.end) rows.push(li(h.end < t ? 'Ended' : 'Ends', '', esc(fmtDay(h.end))));
  const finds = findings().filter(f => f.h === h || f.also === h).slice(0, 3);
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">${cut ? 'Cutting back' : 'Habit'}</h3><button type="button" class="btn sm" data-go="edit">Edit</button></header>
    <div class="sheet-body" style="--c:${hc(h)}">
      <p class="night-of">${esc(h.name)}<small>${topicTag(h)}${cut ? 'Did it or didn’t, each day' : esc(describe(h))}</small></p>
      ${cut ? `<div class="group">${cutBody(h)}</div>` : active(h, day) && timedOn(h, day) ? `<button type="button" class="btn block" data-time style="margin-bottom:12px">${esc(relDay(day))}: ${dur(minsOn(h, day))}. Add time</button>` : active(h, day) && countedOn(h, day) ? `<button type="button" class="btn block" data-count style="margin-bottom:12px">${esc(relDay(day))}: ${loggedText(h, day)}. Change</button>` : active(h, day) ? `<div class="group"><div class="gt">${esc(relDay(day))}</div><div class="seg kind" role="group" aria-label="${esc(relDay(day))}">${[[0, 'Not done'], [0.5, 'Partly'], [1, 'Done']].map(([v, l]) => `<button type="button" data-amount="${v}" aria-pressed="${amount(h, day) === v}">${l}</button>`).join('')}</div>${lateRow(h, day)}</div>` : ''}
      <div class="group"><div class="gt">Last 4 weeks</div><div class="cal"${cut ? ' style="--c:var(--good)"' : ''}><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>${cells}</div></div>
      <div class="group list">${rows.join('')}</div>
      <button type="button" class="btn block" data-with style="margin-bottom:12px">What goes with it</button>
      ${ran ? `<button type="button" class="btn block" data-pause style="margin-bottom:12px">${pz ? 'Change or end the pause' : 'Pause this habit'}</button>` : ''}
      ${finds.length ? `<div class="group list"><div class="gt">Patterns</div>${finds.map(f => `<button type="button" class="set-row" data-f="${esc(f.id)}"><span class="l grow">${f.say}</span>${chip(f.sure)}</button>`).join('')}</div>` : ''}
    </div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-go]').onclick = () => habitSheet(id);
    $('[data-with]', root).onclick = () => { closeSheet(); V.one = id; V.ins_ = 'habits'; V.tab === 'insights' ? (window.scrollTo(0, 0), render()) : go('insights'); };
    $$('.lt [data-v]', root).forEach(b => b.onclick = () => { putLate(h, day, b.dataset.v === '1'); save(); buzz(8); render(); habitInfo(id); });
    if ($('[data-pause]', root)) $('[data-pause]', root).onclick = () => pauseSheet(id);
    if ($('[data-time]', root)) $('[data-time]', root).onclick = () => timeSheet(id, day);
    if ($('[data-count]', root)) $('[data-count]', root).onclick = () => tallySheet(id, day);
    $$('[data-f]', root).forEach(b => b.onclick = () => findingSheet(b.dataset.f));
    $$('[data-amount]', root).forEach(b => b.onclick = () => { setAmount(h, day, +b.dataset.amount); buzz(8); render(); habitInfo(id); $(`[data-amount="${b.dataset.amount}"]`, root).focus({ preventScroll: true }); });
  });
}

/* ================= Month ================= */
/* a day of a timed or counted habit is shaded by how much of the goal was done */
const timeCell = (h, d) => !isReduce(h) && loggedOn(h, d) ? ' time' : '';
const timeShade = (h, d, cls) => cls.includes(' time') ? ` style="--c:${hc(h)};--p:${Math.round(15 + amount(h, d) * 60)}%"` : '';
function cellState(h, d, t) {
  if (!running(h, d)) return 'pre';
  if (pausedOn(h, d)) return d > t ? 'future off' : 'off';
  const done = isDone(h, d);
  if (done) return 'done';
  if (isHalf(h, d)) return 'half';
  if (isFlex(h)) return d > t ? 'future open' : 'open';
  if (!scheduled(h, d) || isOff(d)) return d > t ? 'future off' : 'off';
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
      <div>${backBtn('insights', 'Progress')}<h1>${esc(fmtMonth(a))}</h1></div>
      <div class="head-actions">
        <button class="btn glassy icon-btn" data-act="month" data-n="-1" aria-label="Previous month">${ICON.left}</button>
        ${monthStart(t) > a ? `<button class="btn glassy icon-btn" data-act="month" data-n="1" aria-label="Next month">${ICON.right}</button>` : ''}
      </div>
    </header>${segs('month_', [['summary', 'Summary'], ['table', 'Table'], ['pics', 'Pictures']], 'top')}`;
  if (!habits.length && !cuts.length && !nights.length) return head + `<section class="glass card empty"><h2>Nothing to show for ${esc(fmtMonth(a))}</h2><p>Habits and sleep goals appear here as a table, one row each, with a mark for every day.</p><button class="btn primary" data-act="new-habit">${ICON.plus} Add a habit</button></section>`;

  if (V.month_ === 'pics') return head + monthPics(a);
  const days = Array.from({ length: n }, (_, i) => addDays(a, i));
  const past = days.filter(d => d <= t);
  /* building */
  const sc = habits.map(h => ({ h, s: score(h, a, b) }));
  const num = sum(sc.map(x => x.s ? x.s.num : 0)), den = sum(sc.map(x => x.s ? x.s.den : 0));
  const buildPct = den ? num / den : null;
  const goodDays = past.filter(goodOn).length;
  /* cutting back: the share of answered days without it, and the month so far against the same days last month */
  let inDays = 0, allDays = 0;
  for (const h of cuts) for (const d of past) if (active(h, d) && did(h, d) != null) { allDays++; if (!did(h, d)) inDays++; }
  const cutPct = allDays ? inDays / allDays : null;
  const prevA = monthStart(addDays(a, -1)), span = past.length;
  const cutNow = sum(cuts.map(h => didIn(h, a, past[past.length - 1] || a).did));
  const cutBoth = cuts.map(h => [didIn(h, a, past[past.length - 1] || a), didIn(h, prevA, addDays(prevA, Math.min(span, dim(prevA)) - 1))]).filter(x => x[1].n), cutBy = span ? sum(cutBoth.map(([p, q]) => p.did - q.did)) : 0;   // one added this month has nothing to be compared with
  /* sleep goals */
  const ms = rangeStats(a, b);
  const sleepPct = ms.nights ? ms.hits / ms.goals : null;
  const parts = [buildPct, cutPct, sleepPct].filter(x => x != null);
  const overall = parts.length ? avg(parts) : null;
  const best = habits.map(h => ({ h, n: streak(h) })).sort((p, q) => q.n - p.n)[0];
  const share = (name, x, sub) => x == null ? '' : li(name, sub, `${Math.round(x * 100)}%`);
  const cutSub = !cutBy ? `did it ${plural(cutNow, 'time')}` : `did it ${plural(cutNow, 'time')}, ${Math.abs(cutBy)} ${cutBy < 0 ? 'fewer' : 'more'} than last month${cutBoth.length < cuts.length ? ' for the same ones' : ''}`;
  const stats = `
    <section class="glass card flush overall">
      <div class="hero">${ringSvg(overall || 0, overall == null ? '–' : `${Math.round(overall * 100)}%`, 'xl')}<div class="big">All goals together</div></div>
      ${share('Habits done', buildPct, `${plural(goodDays, 'good day')}, ${goalSay(a, b)}`)}
      ${share('Cutting back, avoided', cutPct, cutSub)}
      ${share('Sleep goals hit', sleepPct, `${ms.hits} of ${ms.goals}, ${dur(ms.asleep)} asleep on average`)}
      ${best && best.n ? li('Best streak', esc(best.h.name), streakLen(best.h, best.n)) : ''}
    </section>`;
  if (V.month_ === 'summary') {
    const ranked = sc.filter(x => x.s).sort((p, q) => q.s.pct - p.s.pct);
    const bar = (tag, attrs, c, name, right, pct) => `<${tag} class="hbar" ${attrs} style="--c:${c}"><div class="top"><span>${name}</span><span>${right}</span></div><div class="tr"><span style="width:${pct}%"></span></div></${tag}>`;
    return head + stats + focusRows(a)
      + (habits.length ? `<section class="glass card">${cardTop('Building')}<div class="bars">${ranked.map(({ h, s }) => bar('button', `type="button" data-act="info" data-id="${h.id}"`, hc(h), esc(h.name), `${Math.round(s.pct * 100)}%`, s.pct * 100)).join('') || '<p class="muted">No days have passed yet.</p>'}</div></section>` : '')
      + (cuts.length ? `<section class="glass card flush">${cardTop('Cutting back')}${cuts.map(h => { const v = trendOf(h); return `<button type="button" class="set-row" data-act="info" data-id="${h.id}"><span class="l">${esc(h.name)}<small>${runText(clearRun(h)) || 'Did it last time'}</small></span><span class="trend ${v[0]}">${v[1]}</span><span class="chev">${ICON.right}</span></button>`; }).join('')}</section>` : '')
      + (ms.nights ? `<section class="glass card">${cardTop('Sleep goals', '', 'sgoals', goalRule())}<div class="bars">${SLEEP_GOALS.map(([l, k, c]) => bar('div', '', c, l, `${ms[k]} of ${ms.nights}, ${Math.round(ms[k] / ms.nights * 100)}%`, ms[k] / ms.nights * 100)).join('')}</div></section>` : '')
      + `<section class="glass card flush"><button type="button" class="set-row" data-act="month-pic"><span class="l">Month picture<small>one picture of the month to keep or send</small></span><span class="chev">${ICON.right}</span></button></section>`;
  }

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
        return `<td${tdc(d)}><button class="cell ${st}${timeCell(h, d)}"${timeShade(h, d, timeCell(h, d)) || ` style="--c:${hc(h)}"`} data-act="cell" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}, ${esc(fmtDay(d))}: ${timeCell(h, d) ? `${dur(minsOn(h, d))}, ` : ''}${{ done: 'done', half: 'partly done', open: 'not done', off: 'not due', due: 'due', miss: 'missed' }[st]}">${st === 'done' ? ICON.check : ''}</button></td>`;
      }).join('');
      row(gdot(hc(h)), esc(h.name), s ? `<b>${Math.round(s.pct * 100)}%</b> ${timeOf(h.freq) ? dur(minsIn(h, a, b)) : isFlex(h) ? `${halves(s.done)} ${s.done === 1 ? 'time' : 'times'}` : `${halves(s.num)} of ${s.den}`}` : esc(describe(h)), cells);
    }
    row('', 'Each day', 'green for a good day', days.map(d => d > t ? null : judge(d)).map((x, i) => `<td${tdc(days[i])}>${!x ? '' : `<div class="daybar${x.good ? ' good' : ''}" title="${Math.round(x.share * 100)}${x.points == null ? '%' : ' points'}"><span style="height:${Math.max(8, x.share * 100)}%"></span></div>`}</td>`).join(''));
  }
  if (cuts.length) {
    group('Cutting back');
    for (const h of cuts) {
      const cells = days.map(d => {
        if (!running(h, d) || d > t) return still(d);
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
        ${habits.length ? `<span><i class="cell half" style="--c:var(--good)"></i>Partly done</span>` : ''}${habits.some(h => timeOf(h.freq) || h.freq.count) ? '<span><i class="cell half time" style="--c:var(--good);--p:45%"></i>Timed or counted: stronger means nearer the goal</span>' : ''}
        <span><i class="cell miss"></i>Missed</span>
        <span><i class="cell due"></i>Due today</span>
        <span><i class="cell off"></i>Nothing due or logged</span>
        ${cuts.length ? `<span><i class="cell did">${ICON.cross}</i>Did it</span>` : ''}
      </div>
    </section>`;

  return head + table;
}
const trendOf = h => {
  const tr = reduceTrend(h), r = x => `${x.did} of ${x.n} days`, vs = `Did it on ${r(tr.recent)} in the last 4 weeks, ${r(tr.before)} in the 4 before`;
  return { down: ['down', '▼ Reducing', vs], up: ['up', '▲ Increasing', vs], clear: ['down', 'Not once', 'Not once in the last 8 weeks'],
    steady: ['steady', tr.enough ? '● Steady' : 'Too early', tr.enough ? vs : 'A trend shows after about 5 weeks of answers'] }[tr.verdict];
};
function cutBody(h) {
  const tr = reduceTrend(h), v = trendOf(h);
  const max = 7;   // days in a week
  const W = 300, H = 92, bw = 24, gap = (W - 8 * bw) / 7;
  const bars = tr.weeks.map((w, i) => {
    const x = i * (bw + gap), hh = w.n == null ? 0 : Math.max(w.n ? 4 : 2, (w.n / max) * (H - 30));
    const cur = i === 7 && upTo(h) === today();
    return `<rect x="${x}" y="${H - 16 - hh}" width="${bw}" height="${hh}" rx="6" fill="${hc(h)}" opacity="${cur ? 0.55 : 0.9}"/>`
      + (w.n != null ? `<text class="bv" x="${x + bw / 2}" y="${H - 21 - hh}" font-size="10" text-anchor="middle">${w.n}</text>` : '')
      + `<text x="${x + bw / 2}" y="${H - 3}" font-size="9" text-anchor="middle">${cur ? 'now' : Number(w.a.slice(8)) + '/' + Number(w.a.slice(5, 7))}</text>`;
  }).join('');
  return `<div class="cut-head"><div class="gt">Days you did it each week</div><span class="trend ${v[0]}">${v[1]}</span></div>
    <div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Days it was done in each of the last 8 weeks">${bars}</svg></div>
    <p class="small muted" style="margin:8px 0 0">${esc(v[2])}</p>`;
}

/* ================= Sleep ================= */
function renderSleep() {
  const t = today();
  const last = S.sleep[t] ? t : Object.keys(S.sleep).sort().pop();
  const head = `
    <header class="head">
      <div><h1>Sleep</h1></div>
      <div class="head-actions"><button class="btn primary" data-act="log-menu">${ICON.plus} Log</button></div>
    </header>`;
  if (!last) {
    return head + `<section class="glass card empty"><h2>No nights logged yet</h2>
      <p>Each morning, add your score and time asleep from Apple Health, and when you went to sleep and woke up.</p>
      <button class="btn primary" data-act="sleep-log" data-d="${t}">${ICON.plus} Log last night</button></section>` + tonightCard() + (S.naps.length ? weekNav() + napBlock() : '');
  }
  const views = { night: () => nightCard(last) + tonightCard(), week: weekBlock, trends: () => hillsBlock() + reasonBlock() + spreadBlock() + trendBlock() + historyBlock() };
  return head + segs('sleep_', [['night', last === t ? 'Last night' : 'Latest'], ['week', 'Week'], ['trends', 'Trends']], 'top') + views[V.sleep_]();
}
function tonightCard() {
  const d = tonight(), p = S.plans[d], g = S.settings;
  const row = (act, title, sub, val) => `<button type="button" class="set-row" data-act="${act}"><span class="l">${title}<small>${sub}</small></span><b class="val">${val}</b><span class="chev">${ICON.right}</span></button>`;
  return `<section class="glass card flush">
    ${row('plan', 'Tonight', p ? `${esc(fmtNight(d))}, ${dur(p.gHours)} asleep` : 'No plan, using your usual goals', p ? `${esc(p.tBed)} to ${esc(p.tWake)}` : 'Plan')}
    ${row('goals', 'Usual goals', `${dur(g.goalHours)} asleep`, `${esc(g.goalBed)} to ${esc(g.goalWake)}`)}
  </section>`;
}
function hoursTile(c) {
  const cls = c.vsGoal == null ? '' : c.onHours ? 'ontime' : 'late';
  return `<div class="dev" style="--c:var(--hours)"><div class="k"><i></i>Hours</div><div class="v ${cls}">${hoursText(c)}</div><div class="s">${c.asleep != null ? `${dur(c.asleep)} vs ${dur(c.goal)} goal` : ''}</div></div>`;
}
const hoursText = c => c.vsGoal == null ? '–' : Math.abs(c.vsGoal) < 1 ? 'on goal' : `${dur(c.vsGoal, true)} ${c.vsGoal > 0 ? 'over' : 'under'}`;
function devTile(label, colour, off, actual, planned, word = 'planned') {
  const cls = off == null ? '' : Math.abs(off) <= S.settings.margin ? 'ontime' : off > 0 ? 'late' : 'early';
  return `<div class="dev" style="--c:${colour}"><div class="k"><i></i>${label}</div><div class="v ${cls}">${esc(offText(off))}</div><div class="s">${actual ? `${actual} vs ${planned || '–'} ${word}` : ''}</div></div>`;
}
const planWord = e => e.planned === false ? 'goal' : 'planned';
/* one night: used on the first view and in the sheet that opens from a list */
function nightBody(d) {
  const e = S.sleep[d], c = calc(e), w = planWord(e);
  const goal = (name, hit, val, sub) => `<div class="set-row"><i class="cell ${hit ? 'done' : 'miss'}" style="--c:var(--good)">${hit ? ICON.check : ''}</i><span class="l grow">${name}<small>${sub}</small></span><b class="val">${val}</b></div>`;
  return `<div class="hero">${ringSvg((e.score || 0) / 100, `${e.score ?? '–'}<small>score</small>`, 'xl', scoreColour(e.score))}
      <div class="big">${dur(c.asleep, true)} asleep</div><div class="muted">${esc(fmtNight(d))}</div></div>
    ${goal('Bedtime', c.onBed, esc(e.aBed), `${esc(offText(c.bedOff))}, ${w} ${esc(e.tBed || '–')}`)}
    ${goal('Wake time', c.onWake, esc(e.aWake), `${esc(offText(c.wakeOff))}, ${w} ${esc(e.tWake || '–')}`)}
    ${goal('Hours', c.onHours, dur(c.asleep), `${hoursText(c)}, goal ${dur(c.goal)}`)}
    ${(e.tags || []).length ? `<div class="tags still">${e.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
    ${e.note ? `<p class="small muted note in">${esc(e.note)}</p>` : ''}`;
}
const nightCard = d => `<section class="glass card flush"><button type="button" class="btn sm corner" data-act="sleep-log" data-d="${d}">Edit</button>${nightBody(d)}</section>`;
function nightSheet(d) {
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Night</h3><button type="button" class="btn sm" data-go="edit">Edit</button></header><div class="sheet-body"><div class="group list">${nightBody(d)}</div></div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-go]').onclick = () => sleepSheet(d);
  });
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
  return `<section class="glass card flush">${cardTop('Naps', `${dur(tot)} in total`, 'naps', `${dur(tot / list.length, true)} on average. Naps are kept separate from your nights and do not count towards the sleep goals.`)}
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
  return `${nav}
    <section class="glass card">${segs('chart', [['plan', 'Early or late'], ['hours', 'Hours'], ['nights', 'Nights']])}${V.chart === 'plan' ? devChart(a) : V.chart === 'hours' ? durChart(a) : nightBars(a)}</section>
    <div class="stats">
      <div class="glass stat"><div class="k">Average score</div><div class="v">${Math.round(w.score)}<small>/100</small></div>${delta(w.score, p.score, x => Math.round(x))}</div>
      <div class="glass stat"><div class="k">Average sleep</div><div class="v">${dur(w.asleep)}</div>${delta(w.asleep, p.asleep, x => dur(x))}</div>
    </div>
    <section class="glass card flush">${cardTop('On average', plural(w.nights, 'night'))}
      ${li('Went to sleep', `planned ${w.tBed != null ? fromNight(w.tBed) : '–'}${w.sd != null ? `, varies by ±${dur(w.sd, true)}` : ''}`, w.bed != null ? fromNight(w.bed) : '–')}
      ${li('Bedtime vs plan', `a typical miss is ${dur(w.bedAbs, true)}`, esc(offText(w.bedOff)), offClass(w.bedOff))}
      ${li('Woke up', `planned ${w.tWake != null ? tstr(w.tWake) : '–'}`, w.wake != null ? tstr(w.wake) : '–')}
      ${li('Wake time vs plan', `a typical miss is ${dur(w.wakeAbs, true)}`, esc(offText(w.wakeOff)), offClass(w.wakeOff))}
      ${li('Sleep vs goal', `whole week, against ${dur(w.goal)} a night`, w.debt == null ? '–' : `${dur(w.debt, true)} ${w.debt < 0 ? 'short' : 'over'}`, w.debt < 0 ? 'late-t' : 'ok-t')}
    </section>
    <section class="glass card">${cardTop('Goals hit', `${w.hits} of ${w.goals}`, 'wgoals', `Three separate goals a night. ${goalRule()}${p.nights ? ` The week before: ${p.hits} of ${p.goals}, with bedtime ${p.onBed}, wake ${p.onWake} and hours ${p.onHours} of ${p.nights}.` : ''}`)}
      <div class="bars">${SLEEP_GOALS.map(([l, k, c]) => `<div class="hbar" style="--c:${c}"><div class="top"><span>${l}</span><span>${w[k]} of ${w.nights}</span></div><div class="tr"><span style="width:${w[k] / w.nights * 100}%"></span></div></div>`).join('')}</div></section>
    ${napBlock()}`;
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
  return `<div class="chart"><svg viewBox="0 0 ${W + 22} ${H}" role="img" aria-label="Bar chart of hours asleep each night this week">${g}${bars}</svg>
    <div class="chart-key"><span><i style="--c:var(--hours)"></i>Goal met</span><span><i class="dim" style="--c:var(--hours)"></i>Under goal</span><span><i class="dash"></i>Hours goal</span></div>
  </div>`;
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
  return `<div class="drows">${rows}</div>
    <div class="axis-lbl"><span></span><div><span>← earlier</span><span>on time</span><span>later →</span></div><span></span></div>
    <div class="chart-key"><span><i style="--c:var(--bed)"></i>Bedtime</span><span><i style="--c:var(--wake)"></i>Wake time</span><span>Bars stop at 1 h 30 min</span></div>`;
}
function reasonBlock() {
  const all = V.range === 0, r = reasonStats(all ? '' : addDays(today(), -29));
  const seg = `<div class="seg" role="group" aria-label="Period">${[[30, '30 days'], [0, 'All']].map(([v, l]) => `<button type="button" data-act="range" data-v="${v}" aria-pressed="${V.range === v}">${l}</button>`).join('')}</div>`;
  const cmp = x => {
    if (x.score == null) return '';
    const s = Math.round(x.score), z = x.asleep == null ? null : Math.round(x.asleep);
    return `Score ${s ? `${Math.abs(s)} ${s > 0 ? 'higher' : 'lower'}` : 'the same'}${z == null ? '' : z ? `, ${dur(z, true)} ${z > 0 ? 'more' : 'less'} sleep` : ', same sleep'} than other nights`;
  };
  return `<section class="glass card">${cardTop('Common reasons', seg, 'rinfo', 'Tap a reason to list its nights. A difference shows what happened together, not what caused it, and needs a few nights to compare.')}
    ${r.list.length ? `<div class="bars">${r.list.slice(0, V.open.reasons ? 99 : 4).map(x => `
      <button class="hbar" data-act="tag" data-v="${esc(x.name)}" style="--c:var(--accent)"><div class="top"><span>${esc(x.name)}</span><span>${x.n} of ${plural(r.nights, 'night')}</span></div><div class="tr"><span style="width:${x.n / r.nights * 100}%"></span></div>${cmp(x) ? `<div class="small muted">${cmp(x)}</div>` : ''}</button>`).join('')}
    </div>${r.list.length > 4 ? `<button type="button" class="btn sm block" data-act="open" data-k="reasons" style="margin-top:14px">${V.open.reasons ? 'Show fewer' : `Show all ${r.list.length}`}</button>` : ''}`
    : '<p class="small muted" style="margin:0">Pick what affected your sleep when you log a night, such as Caffeine or Late revision, and the most common ones are counted here.</p>'}
  </section>`;
}
function trendBlock() {
  const t = weekStart(today());
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const a = addDays(t, -7 * i), s = rangeStats(a, addDays(a, 6));
    if (!s.nights && i > 0) continue;
    rows.push(`<button type="button" class="set-row" data-act="goto-week" data-week="${a}"><span class="l">${i === 0 ? 'This week' : `Week of ${esc(fmtDay(a).slice(4))}`}${s.nights ? `<span class="muted">, ${plural(s.nights, 'night')}</span>` : ''}<small>${s.nights ? `Bed ${offShort(s.bedOff)}, wake ${offShort(s.wakeOff)}, goals ${Math.round(s.hits / s.goals * 100)}%` : 'No nights yet'}</small></span>${s.nights ? `<b class="val">${dur(s.asleep)}<small>score ${Math.round(s.score)}</small></b>` : ''}<span class="chev">${ICON.right}</span></button>`);
  }
  const shown = V.open.weeks ? rows : rows.slice(0, 4);
  return `<section class="glass card flush">${cardTop('Week by week', '', 'winfo', 'Averages for each week. Bed and wake are the minutes early (−) or late (+) against the plan. Goals is the share of bedtime, wake and hours goals hit. Tap a week to open it.')}${shown.join('')}
    ${rows.length > 4 ? `<button type="button" class="set-row more-row" data-act="open" data-k="weeks">${V.open.weeks ? 'Show fewer' : `Show all ${rows.length}`}</button>` : ''}</section>`;
}
function historyBlock() {
  const used = usedTags(), names = Object.keys(used).sort((p, q) => used[q] - used[p]);
  if (V.tag && !used[V.tag]) V.tag = null;
  const keys = Object.keys(S.sleep).filter(d => !V.tag || (S.sleep[d].tags || []).includes(V.tag)).sort().reverse();
  const chips = names.length ? `<div class="tags pick">${names.map(x => `<button type="button" data-act="tag" data-v="${esc(x)}" aria-pressed="${V.tag === x}">${esc(x)} <span>${used[x]}</span></button>`).join('')}</div>` : '';
  const shown = keys.slice(0, V.hist);
  const rows = shown.map(d => {
    const e = S.sleep[d], c = calc(e);
    return `<button class="lrow" data-act="night" data-d="${d}">
      <span class="sc" style="--c:${scoreColour(e.score)}">${e.score ?? '–'}</span>
      <span><div class="t1">${esc(fmtDay(d))}</div><div class="t2">${dur(c.asleep)} asleep, ${c.hits} of 3 goals</div></span>
      <span class="chev">${ICON.right}</span>
    </button>`;
  }).join('');
  return `<section class="glass card flush" id="nights">${cardTop(V.tag ? `Nights with ${esc(V.tag)}` : 'All nights', keys.length)}${chips}${rows}${keys.length > V.hist ? '<button type="button" class="set-row more-row" data-act="more-hist">Show more</button>' : ''}</section>
`;
}

/* ================= Settings ================= */
const PALETTES = [
  ['night', 'Night', 'linear-gradient(135deg,#C5F157,#F67AA9 50%,#5C1D44)'],
  ['sunset', 'Sunset', 'linear-gradient(180deg,#FFD27A,#FF7A1F 50%,#7E2758)'],
  ['mint', 'Mint', 'linear-gradient(180deg,#DDFBA0,#2ED6A0 45%,#053F35)'],
  ['ember', 'Ember', 'linear-gradient(0deg,#3D1C4F,#D6406A 40%,#F7D37B 75%)'],
  ['sakura', 'Sakura', 'linear-gradient(180deg,#FFD6EA,#FF5FA8 45%,#6E0A3C)'],
];
/* the pictures, in groups that fold; the one in use is open to begin with */
const LOOKS = [['flowers', 'Flowers', ['meadow', 'lavender', 'peach', 'bluebell', 'sprout']], ['orchids', 'Orchids', ['moth', 'vanda', 'slipper', 'dancing', 'blackorchid', 'glasshouse', 'beeorchid']], ['night', 'Night skies', ['phases', 'hills', 'trails', 'fireflies', 'lake']], ['woods', 'Woods and mountains', ['mist', 'clearing', 'dawn']], ['biology', 'Biology', ['butterflies', 'microscope', 'dna', 'jellyfish', 'rockpool', 'frogpond', 'honeybees', 'robin']]];
const SCENES = [['sprout', 'Sprout'], ['meadow', 'Wildflower meadow'], ['lavender', 'Lavender meadow'], ['peach', 'Peach and coral meadow'], ['phases', 'Moon phases'], ['hills', 'Moonlit hills'], ['mist', 'Pines in mist'], ['bluebell', 'Bluebell wood'], ['clearing', 'Misty clearing'], ['dawn', 'Mountain sunrise'], ['trails', 'Star trails'], ['fireflies', 'Fireflies and toadstools'], ['lake', 'Fireflies by the lake'],
  ['moth', 'Moth orchids'], ['vanda', 'Blue orchids'], ['slipper', 'Lady’s slipper orchids'], ['dancing', 'Dancing lady orchids'], ['blackorchid', 'Black orchids by moonlight'], ['glasshouse', 'Orchid glasshouse'], ['beeorchid', 'Bee orchids on the downs'],
  ['butterflies', 'Butterflies'], ['microscope', 'Under the microscope'], ['dna', 'DNA'], ['jellyfish', 'Jellyfish'], ['rockpool', 'Rock pool'], ['frogpond', 'Frog pond'], ['honeybees', 'Honeybees'], ['robin', 'Robin’s nest']];
function renderSettings() {
  const st = S.settings;
  const seg = (name, opts, val) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${String(val) === String(v) ? 'checked' : ''} data-set="${name}"><span>${l}</span></label>`).join('')}</div>`;
  const hrow = h => `<button class="set-row" data-act="edit-habit" data-id="${h.id}">${gdot(hc(h))}<span class="l grow">${esc(h.name)}<small>${topicTag(h)}${isReduce(h) ? 'Did it or didn’t, each day' : esc(describe(h))}${!h.archived && waiting(h) ? `. ${esc(waiting(h))}` : ''}${h.archived ? ', archived' : h.end ? `, ${h.end < today() ? 'ended' : 'until'} ${esc(fmtDay(h.end))}` : ''}</small></span><span class="chev">${ICON.right}</span></button>`;
  const addRow = (kind, l) => `<button class="set-row" data-act="new-habit" data-kind="${kind}"><span class="l" style="color:var(--accent-text)">${l}</span><span style="color:var(--accent-text)">${ICON.plus.replace('<svg', '<svg width="20" height="20" style="fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round"')}</span></button>`;
  return `
    <header class="head"><div>${backBtn('today', 'Today')}<h1>Settings</h1></div></header>
    ${accountCard()}
    <section class="glass card flush"><h2 class="ch">Look</h2>
      <div class="set-row"><span class="l">Appearance</span>${seg('theme', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], st.theme)}</div>
      <div class="set-row"><span class="l">Colours<small>${esc(PALETTES.find(p => p[0] === st.palette)?.[1] || 'Plain, with rings')}</small></span><div class="swatch-row">${PALETTES.map(([k, l, g]) => `<button class="pal" style="--g:${g}" aria-label="${l}" aria-pressed="${st.palette === k}" data-act="palette" data-v="${k}"></button>`).join('')}</div></div>
      ${LOOKS.map(([g, title, l]) => { const k = 'look-' + g, on = l.includes(st.palette); V.open[k] ??= on; return `<button type="button" class="set-row look-row" data-act="open" data-k="${k}" aria-expanded="${V.open[k]}"><span class="l">${title}<small>${on ? esc(SCENES.find(p => p[0] === st.palette)[1]) : plural(l.length, 'picture')}</small></span>${V.open[k] ? '' : `<span class="peek" aria-hidden="true">${l.slice(0, 3).map(x => markSvg(1, PICTURES[x])).join('')}</span>`}<span class="chev">${ICON.right}</span></button>${V.open[k] ? `<div class="looks">${l.map(x => { const name = SCENES.find(p => p[0] === x)[1]; return `<button type="button" class="look-pick" data-act="palette" data-v="${x}" aria-pressed="${st.palette === x}"><span class="pal pict" data-scene="${x}">${markSvg(1, PICTURES[x])}</span><span>${esc(name)}</span></button>`; }).join('')}</div>` : ''}`; }).join('')}
      <div class="set-row"><span class="l">Welcome page<small>a greeting and one thing to do when it opens</small></span>${seg('hello', [['off', 'Off'], ['on', 'On']], st.hello)}</div>
    </section>
    <section class="glass card flush"><h2 class="ch">Habits</h2>
      <div class="set-row"><span class="l">A good day<small>points out of 100 that are enough. A change counts from today</small></span><select class="input mini" data-set="goodDay" aria-label="A good day">${[...new Set([50, 55, 60, 65, 70, 75, 80, 90, 100, st.goodDay])].sort((a, b) => a - b).map(v => `<option value="${v}" ${v === st.goodDay ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="set-row"><span class="l">Group by topic<small>puts the habits in Due under their topics</small></span>${seg('group', [['off', 'Off'], ['on', 'On']], st.group)}</div>
      <div class="set-row"><span class="l">Parts of the day<small>${st.parts === 'on' && builds().length && !builds().some(h => h.part) ? 'now choose a part for each habit below' : 'puts habits under morning, afternoon and evening'}</small></span>${seg('parts', [['off', 'Off'], ['on', 'On']], st.parts)}</div>
      ${st.parts === 'on' && builds().length ? `<button class="set-row" data-act="parts"><span class="l">Choose the parts<small>${(n => n ? `${n} of ${builds().length} habits have one` : 'morning, afternoon, evening or any time')(builds().filter(h => h.part).length)}</small></span><span class="chev">${ICON.right}</span></button>` : ''}
      ${S.habits.length > 1 ? `<button class="set-row" data-act="order"><span class="l">Order<small>which habits come first</small></span><span class="chev">${ICON.right}</span></button>` : ''}
      ${foldRow('sbuild', 'Building', builds().length)}${V.open.sbuild ? builds().map(hrow).join('') + addRow('build', 'Add a habit to build') : ''}
      ${foldRow('scut', 'Cutting back', reduces().length)}${V.open.scut ? reduces().map(hrow).join('') + addRow('reduce', 'Add a habit to cut back on') : ''}</section>
    <section class="glass card flush"><h2 class="ch">Sleep</h2>
      <button class="set-row" data-act="goals"><span class="l">Sleep goals<small>Bed ${esc(st.goalBed)}, wake ${esc(st.goalWake)}, ${dur(st.goalHours, true)} asleep</small></span><span class="chev">${ICON.right}</span></button>
      <div class="set-row"><span class="l">Bedtime and wake time<small>on time within this many minutes</small></span>${seg('margin', [[5, '5'], [10, '10'], [15, '15'], [30, '30']], st.margin)}</div>
      <div class="set-row"><span class="l">Hours asleep<small>how far under the goal still counts</small></span><select class="input mini" data-set="marginHours" aria-label="Hours asleep: how far under the goal still counts">${[...new Set([0, 5, 10, 15, 20, 30, 45, 60, 90, st.marginHours])].sort((p, q) => p - q).map(v => `<option value="${v}" ${v === st.marginHours ? 'selected' : ''}>${v ? dur(v, true) : 'None'}</option>`).join('')}</select></div>
    </section>
    <section class="glass card flush"><h2 class="ch">Dates</h2>
      <button class="set-row" data-act="dates"><span class="l">Holidays, exams and travel<small>${S.dates.length ? `${plural(S.dates.length, 'date')} saved` : 'what is coming up, and how it affects you'}</small></span><span class="chev">${ICON.right}</span></button>
      <div class="set-row"><span class="l">Bank holidays<small>England and Wales, and when the clocks change</small></span>${seg('bank', [['off', 'Off'], ['on', 'On']], st.bank)}</div>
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
  const timed = f.time ? 'day' : f.total ? 'week' : ''; if (f.total) d.type = 'daily';
  V.newKind = null;
  const types = [['daily', 'Every day'], ['days', 'Set days'], ['weekly', 'Times a week'], ['monthly', 'Times a month'], ['interval', 'Every few days']];
  openSheet(`
    <form id="hform" autocomplete="off">
      <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${h ? 'Edit habit' : 'New habit'}</h3><button class="btn primary" type="submit">Save</button></header>
      <div class="sheet-body">
        <div class="field"><div class="seg kind">${[['build', 'Build'], ['reduce', 'Cut back']].map(([v, l]) => `<label><input type="radio" name="kind" value="${v}" ${d.kind === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <p class="hint" data-kind="build">Something you want to do more: tick it off when it is done, or hold the tick for partly done.</p>
          <p class="hint" data-kind="reduce">Something you want to do less: each day, say if you did it or didn’t, and see if it is going down.</p></div>
        <label class="field"><span class="fl">Name</span><input type="text" name="name" required maxlength="40" placeholder="e.g. Read 20 pages" value="${esc(d.name)}"></label>
        <div class="field" data-kind="build" id="often"><span class="fl">How often</span><div class="seg wrap">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${d.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        <div class="field" data-for="days"><span class="fl">On these days</span><div class="days">${DOW.map((n, i) => `<button type="button" data-day="${i}" aria-pressed="${d.days.includes(i)}">${n}</button>`).join('')}</div></div>
        <div class="field" data-for="weekly"><span class="fl">Times each week, any days (weeks start on Monday)</span><div class="stepper" data-step="wn" data-min="1" data-max="7"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.wn}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <div class="field" data-for="monthly"><span class="fl">Times each month, any days</span><div class="stepper" data-step="mn" data-min="1" data-max="31"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.mn}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <div class="field" data-for="interval"><span class="fl">Every this many days, counting from the start date</span><div class="stepper" data-step="every" data-min="2" data-max="60"><button type="button" data-d="-1" aria-label="Fewer">−</button><output>${d.every}</output><button type="button" data-d="1" aria-label="More">+</button></div></div>
        <div class="field" data-kind="build"><span class="fl">Track it with</span><div class="seg kind">${[['', 'A tick'], ['count', 'A count'], ['time', 'Time']].map(([v, l]) => `<label><input type="radio" name="by" value="${v}" ${(timed ? 'time' : f.count ? 'count' : '') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        <div class="field" id="count-box"><div class="grid2"><label><span class="fl">Goal each day it’s due</span><input type="number" name="count" min="1" max="${MOST}" inputmode="numeric" value="${f.count || 8}"></label><label><span class="fl">Of what (optional)</span><input type="text" name="unit" maxlength="20" placeholder="e.g. glasses" value="${esc(h?.unit || '')}"></label></div><p class="hint">Tap + on Today for each one. Part of the goal counts as part of the day.</p></div>
        <div class="field" id="goal-box"><span class="fl">Time goal</span><div class="seg kind">${[['day', 'Each day it’s due'], ['week', 'Total for the week']].map(([v, l]) => `<label><input type="radio" name="per" value="${v}" ${(timed || 'day') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <div data-per="day" style="margin-top:10px">${hmPick('gd', f.time || 120, 16, 5)}</div><div data-per="week" style="margin-top:10px">${hmPick('gw', f.total || 600, 80, 15)}<p class="hint">Split it however you like, on any days.</p></div></div>
        <div class="field group" id="late-box"><label class="tickbox"><span>Track if it’s late<small>for things like medication. Late still counts as done</small></span><input type="checkbox" name="late" ${h?.late ? 'checked' : ''}></label>
          <label id="late-at"><span class="fl">Late after (optional)</span><input type="time" name="lateAt" value="${h?.lateAt || ''}"><span class="hint">Tick it after this time and it is marked late for you. You can always change it on Today.</span></label></div>
        ${S.settings.parts === 'on' ? `<div class="field" data-kind="build"><span class="fl">Part of the day</span><div class="seg kind">${[['', 'Any time'], ...Object.entries(PARTS)].map(([v, l]) => `<label><input type="radio" name="part" value="${v}" ${(h?.part || '') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>` : ''}
        <div class="field"><span class="fl">Topic (optional)</span><div class="tags pick" id="topicbox"></div>
          <div class="tag-add"><input type="text" id="newtopic" maxlength="24" placeholder="Add your own" aria-label="Add your own topic" enterkeyhint="done"><button type="button" class="btn" data-act-s="addtopic">Add</button></div></div>
        <button type="button" class="btn block" data-act-s="more" id="more-btn" style="margin-bottom:16px"><i class="gdot" id="cdot" style="--c:${shade(d.color)}"></i>Colour and dates</button>
        <div id="more-box" hidden><div class="field"><span class="fl">Colour</span><div class="colours">${COLOURS.map((c, i) => `<button type="button" data-colour="${c}" style="--c:${shade(c)}" aria-pressed="${c === d.color}" aria-label="${COLOUR_NAMES[i]}"></button>`).join('')}</div></div>
        <label class="field"><span class="fl">Start date</span><input type="date" name="start" value="${d.start}" required></label>
        <div class="field"><span class="fl">End date</span><div class="seg kind">${[['', 'Keeps going'], ['on', 'Ends on a date']].map(([v, l]) => `<label><input type="radio" name="ends" value="${v}" ${!!d.end === !!v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <div id="end-box" style="margin-top:10px"><input type="date" name="end" value="${d.end || addDays(today(), 30)}" aria-label="End date"><p class="hint">The last day it counts. Its history stays in the monthly table.</p></div></div></div>
        ${h ? `<div class="sheet-foot">${!lastDay(h) || lastDay(h) >= today() ? `<button type="button" class="btn" data-act-s="pause">${pauseOf(h) ? 'Paused' : 'Pause'}</button>` : ''}<button type="button" class="btn" data-act-s="archive">${h.archived ? 'Restore' : 'Archive'}</button><button type="button" class="btn danger" data-act-s="delete">Delete</button></div>
        <p class="hint">Pausing gives it a break and brings it back by itself. Archiving stops the habit from today but keeps its history in the monthly table. Deleting removes it and everything logged for it.</p>` : ''}
      </div>
    </form>`, root => {
    const form = $('#hform', root), topics = allTopics();
    const drawTopics = () => { $('#topicbox', form).innerHTML = topics.map(x => `<button type="button" data-topic="${esc(x)}" aria-pressed="${x === d.topic}">${esc(x)}</button>`).join(''); };
    const setColour = c => { d.color = c; $('#cdot', form).style.setProperty('--c', shade(c)); $$('[data-colour]', form).forEach(x => x.setAttribute('aria-pressed', x.dataset.colour === c)); };
    /* a new habit takes the colour its topic usually has, unless one has been chosen by hand */
    const topicPicked = () => { const c = !h && !d.chosen && d.topic && usualColour(d.topic); if (c) setColour(c); };
    const addTopic = () => {
      const box = $('#newtopic', form), x = box.value.trim().replace(/^#/, '');
      if (!x) return;
      d.topic = topics.find(o => o.toLowerCase() === x.toLowerCase()) || x;
      if (!topics.includes(d.topic)) topics.push(d.topic);
      box.value = ''; drawTopics(); topicPicked();
    };
    drawTopics();
    $('#newtopic', form).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTopic(); } });
    const sync = () => {
      const type = form.type.value, kind = form.kind.value;
      const by = kind === 'build' && form.by.value === 'time', week = by && form.per.value === 'week';
      $('#count-box', form).hidden = !(kind === 'build' && form.by.value === 'count'); form.count.disabled = $('#count-box', form).hidden;
      $$('[data-for]', form).forEach(el => { el.hidden = kind === 'reduce' || week || el.dataset.for !== type; });
      $$('[data-kind]', form).forEach(el => { el.hidden = el.dataset.kind !== kind; });
      $('#late-box', form).hidden = kind === 'reduce' || !!form.by.value; $('#late-at', form).hidden = !form.late.checked;
      $('#goal-box', form).hidden = !by; $$('[data-per]', form).forEach(el => { el.hidden = el.dataset.per !== form.per.value; });
      $('#often', form).inert = !!week; $('#often', form).classList.toggle('unused', !!week);   // a weekly total has no set days
      $('#end-box', form).hidden = !form.ends.value;
      form.name.placeholder = kind === 'reduce' ? 'e.g. Scrolling after 23:00' : 'e.g. Read 20 pages';
    };
    sync();
    form.addEventListener('change', e => { if (['type', 'kind', 'ends', 'by', 'per', 'late'].includes(e.target.name)) sync(); if (e.target.name === 'end') d.end = e.target.value; if (e.target.name === 'start' && !d.end && is.day(form.start.value)) form.end.value = addDays(form.start.value > today() ? form.start.value : today(), 30); });
    form.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) return closeSheet();
      if (b.dataset.colour) { d.chosen = true; setColour(b.dataset.colour); }
      if (b.dataset.day) { const i = +b.dataset.day; d.days = d.days.includes(i) ? d.days.filter(x => x !== i) : [...d.days, i]; b.setAttribute('aria-pressed', d.days.includes(i)); }
      const st = b.closest('[data-step]');
      if (st && b.dataset.d) { const k = st.dataset.step; d[k] = clamp(d[k] + +b.dataset.d, +st.dataset.min, +st.dataset.max); $('output', st).textContent = d[k]; }
      if (b.dataset.topic) { d.topic = d.topic === b.dataset.topic ? '' : b.dataset.topic; drawTopics(); topicPicked(); }
      if (b.dataset.actS === 'addtopic') addTopic();
      if (b.dataset.actS === 'more') { $('#more-box', form).hidden = false; b.hidden = true; }
      if (b.dataset.actS === 'delete') {
        if (!confirm(`Delete "${h.name}" and everything logged for it?`)) return;
        const backup = JSON.stringify(S);
        S.habits = S.habits.filter(x => x.id !== h.id);
        for (const o of [S.checks, S.half, S.late]) for (const k in o) { o[k] = o[k].filter(x => x !== h.id); if (!o[k].length) delete o[k]; }
        for (const o of [S.counts, S.mins, S.tally]) for (const k in o) { delete o[k][h.id]; if (!Object.keys(o[k]).length) delete o[k]; }
        save(); closeSheet(); render();
        toast(`Deleted ${h.name}`, 'Undo', () => { S = JSON.parse(backup); save(); render(); });
      }
      if (b.dataset.actS === 'pause') return pauseSheet(h.id);
      if (b.dataset.actS === 'archive') {
        h.archived = h.archived ? null : addDays(today(), 1);
        save(); closeSheet(); render(); toast(h.archived ? `Archived ${h.name}` : `Restored ${h.name}`);
      }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const type = form.type.value, kind = form.kind.value;
      const by = kind === 'build' && form.by.value === 'time' && form.per.value, goal = by === 'week' ? hmRead('gw', form) : by ? hmRead('gd', form) : 0;
      if (by && !goal) { toast('Choose a time for the goal'); return; }
      if (kind === 'build' && by !== 'week' && type === 'days' && !d.days.length) { toast('Pick at least one day'); return; }
      const freq = by === 'week' ? { type: 'weekly', n: 7, total: goal } : type === 'days' ? { type, days: [...d.days].sort() } : type === 'weekly' ? { type, n: d.wn } : type === 'monthly' ? { type, n: d.mn } : type === 'interval' ? { type, every: d.every } : { type };
      if (by === 'day') freq.time = goal;
      const counted = kind === 'build' && form.by.value === 'count'; if (counted) { const n = is.int(+form.count.value, 0, MOST, 0); if (!n) { toast('Choose a number for the goal'); return; } freq.count = n; }
      addTopic();
      const start = is.day(form.start.value) || today(), end = form.ends.value ? form.end.value || null : null;
      if (end && end < start) { toast('The end date is before the start date'); return; }
      const data = { name: form.name.value.trim(), color: d.color, kind, topic: d.topic || null, freq: kind === 'reduce' ? { type: 'daily' } : freq, start, end };
      data.unit = (counted && form.unit.value.trim()) || undefined;
      if (form.part) data.part = (kind === 'build' && form.part.value) || undefined;
      data.late = (kind === 'build' && !form.by.value && form.late.checked) || undefined;
      data.lateAt = (data.late && is.time(form.lateAt.value)) || undefined; data.lateFrom = data.late && (h?.late ? h.lateFrom : h ? today() : start);   // the days before it was switched on do not count as on time
      if (!data.name) return;
      if (h && start > h.start && loggedBefore(h, start) && !confirm(`Everything logged for "${h.name}" before ${fmtDay(start)} will be hidden. To stop for a while and keep it, use Pause instead. Change the start date anyway?`)) return;
      const kept = h ? editHabit(h, data) : ''; if (!h) S.habits.push({ id: uid(), archived: null, ...data });
      save(); closeSheet(); render(); toast(kept || (h ? 'Saved' : `Added ${data.name}${start > today() ? `. It starts ${dayName(start)}` : ''}`));
    });
  });
  setTimeout(() => { if (!h) $('#hform input[name=name]')?.focus(); }, 60);
}

/* the colour most habits in a topic have, the newest winning a tie */
function usualColour(topic) {
  const n = {}; let best = null;
  for (const h of S.habits) if (h.topic === topic) { n[h.color] = (n[h.color] || 0) + 1; if (!best || n[h.color] >= n[best]) best = h.color; }
  return best;
}
/* A change to a time or count goal, or between a tick, time and a count, starts today, so the days gone by keep the goal they had. When the two
   cannot sit in one habit (a weekly total and set days are counted differently) the old one ends and a new one takes over. */
function editHabit(h, data) {
  const t = today(), f = h.freq, g = data.freq, moved = (f.time || 0) !== (g.time || 0) || (f.total || 0) !== (g.total || 0) || (f.count || 0) !== (g.count || 0);
  if (isReduce(h) || data.kind === 'reduce' || !moved || h.start >= t) { if (JSON.stringify(g) !== JSON.stringify(f)) delete h.was; Object.assign(h, data); return ''; }
  const shape = x => x.total ? 'total' : x.type === 'weekly' || x.type === 'monthly' ? x.type : 'set';
  if (shape(f) === shape(g)) { changeFreq(h, g); Object.assign(h, data); return 'Saved. Days before today keep the old goal'; }
  const id = uid(), today_ = S.mins[t]?.[h.id], had = tallyOn(h, t), from = data.start > t ? data.start : t;
  S.habits.splice(S.habits.indexOf(h) + 1, 0, { id, archived: null, ...data, start: from, ...(h.pauses ? { pauses: h.pauses } : {}) });
  h.end = addDays(from, -1);
  if (today_ && from === t) { S.mins[t][id] = today_; delete S.mins[t][h.id]; }
  if (had && from === t) { putTally(S.habits.find(x => x.id === id), t, had); putTally(h, t, 0); }
  return `Saved. It starts fresh ${from === t ? 'from today' : dayName(from)}, and the days before are kept`;
}
const loggedBefore = (h, d) => [S.checks, S.half].some(o => Object.keys(o).some(k => k < d && k >= h.start && o[k].includes(h.id))) || [S.counts, S.mins, S.tally].some(o => Object.keys(o).some(k => k < d && k >= h.start && o[k][h.id] != null));

/* ---- a break from one habit, until a date or for a number of days ---- */
function pauseSheet(id) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const t = today(), p = pauseOf(h), first = p ? p.from : h.start > t ? h.start : t, now = p && p.from <= t;
  openSheet(`<form id="pform" autocomplete="off" novalidate>
    <header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${p ? 'Change pause' : 'Pause'}</h3><button class="btn primary" type="submit">Save</button></header>
    <div class="sheet-body"><p class="night-of">${esc(h.name)}<small>Nothing is due while it is paused, and its streak and history are kept.</small></p>
      <label class="field"><span class="fl">First day of the pause</span><input type="date" name="from" value="${first}"></label>
      <div class="field"><span class="fl">How long</span><div class="seg kind">${[['date', 'Until a date'], ['days', 'Number of days']].map(([v, l], i) => `<label><input type="radio" name="by" value="${v}" ${i ? '' : 'checked'}><span>${l}</span></label>`).join('')}</div></div>
      <label class="field" data-by="date"><span class="fl">Day it starts again</span><input type="date" name="back" value="${addDays(p ? p.to : addDays(first, 6), 1)}"></label>
      <div class="field" data-by="days"><span class="fl">Days</span><div class="tags pick" style="margin-bottom:10px">${[3, 7, 14, 30].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div><input type="text" name="days" inputmode="numeric" maxlength="3" value="${p ? dayDiff(p.from, p.to) + 1 : 7}" aria-label="Number of days"></div>
      <p class="hint" id="psay" role="status"></p>
      ${p ? `<button type="button" class="btn block" data-stop style="margin-top:12px">${now ? 'Start again today' : 'Remove this pause'}</button>` : ''}
    </div></form>`, root => {
    const f = $('#pform', root), n = () => /^\d+$/.test(f.days.value.trim()) ? +f.days.value : 0;
    /* the two ways of saying it follow each other, so changing over never loses what was chosen */
    const read = () => {
      const from = is.day(f.from.value), back = f.by.value === 'date' ? is.day(f.back.value) : from && n() ? addDays(from, n()) : null;
      if (!from) return { bad: 'Choose the first day' };
      if (f.by.value === 'days' && !n()) return { bad: 'Type how many days, from 1' };
      if (!back) return { bad: 'Choose the day it starts again' };
      if (back <= from) return { bad: 'It has to start again after the pause begins' };
      return { from, to: addDays(back, -1), back };
    };
    const draw = () => {
      const x = read(), l = lastDay(h);
      $$('[data-by]', f).forEach(el => { el.hidden = el.dataset.by !== f.by.value; });
      $$('[data-n]', f).forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === n()));
      $('#psay', f).textContent = x.bad || `Paused for ${plural(dayDiff(x.from, x.to) + 1, 'day')}. ${l && x.back > l ? `It ends on ${dayName(l)}, so it will not start again.` : `Back ${dayName(x.back)}.`}${x.from <= t && x.to >= t && active(h, t) && (isReduce(h) ? did(h, t) != null : amount(h, t)) ? ' Today is already logged, so it still counts.' : ''}`;
    };
    draw();
    f.addEventListener('input', e => {
      const from = is.day(f.from.value);
      if (from && e.target.name === 'back' && is.day(f.back.value) > from) f.days.value = dayDiff(from, f.back.value);
      if (from && n() && (e.target.name === 'days' || (e.target.name === 'from' && f.by.value === 'days'))) f.back.value = addDays(from, n());
      if (from && e.target.name === 'from' && f.by.value === 'date' && f.back.value > from) f.days.value = dayDiff(from, f.back.value);
      draw();
    });
    const set = (l, msg) => { if (l.length) h.pauses = l; else delete h.pauses; save(); closeSheet(); render(); toast(msg); }, rest = (h.pauses || []).filter(x => x !== p);
    f.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) return closeSheet();
      if (b.dataset.n) { f.days.value = b.dataset.n; if (is.day(f.from.value)) f.back.value = addDays(f.from.value, n()); draw(); }
      if (b.dataset.stop != null) set(p.from < t ? [...rest, { ...p, to: addDays(t, -1) }] : rest, now ? `${h.name} is back on` : 'Pause removed');
    });
    f.addEventListener('submit', e => {
      e.preventDefault(); const x = read(); if (x.bad) return toast(x.bad);
      set([...rest, { id: p?.id || uid(), from: x.from, to: x.to }].sort((a, b) => a.from < b.from ? -1 : 1), x.from > t ? `${h.name} pauses ${dayName(x.from)}` : x.to < t ? 'Pause saved' : `Paused. Back ${dayName(x.back)}`);
    });
  });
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
/* the + button: everything there is to add, with the day first once it is evening */
function addSheet() {
  const t = today(), e = S.sleep[t], opt = (k, title, sub) => `<button type="button" class="set-row" data-go="${k}"><span class="l">${title}${sub ? `<small>${sub}</small>` : ''}</span><span class="chev">${ICON.right}</span></button>`;
  const day = [opt('back', 'How did today go?', looked(t) ? 'done, tap to change it' : 'a few taps'), opt('kind', 'Kind of day', kindsOf(t).length ? esc(kindsOf(t).join(', ')) : 'what today is like')], sleep = [opt('night', e ? 'Edit last night' : 'Last night’s sleep', esc(fmtNight(t))), opt('nap', 'A nap', ''), opt('plan', 'Plan tonight', '')];
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">Add</h3><span></span></header>
    <div class="sheet-body">${(evening(t) ? [day, sleep] : [sleep, day]).map(l => `<div class="group list">${l.join('')}</div>`).join('')}<div class="group list">${opt('build', 'New habit', 'something to do more')}${opt('reduce', 'New habit to cut back on', 'something to do less')}${opt('off', 'Day off', 'ill, away or resting')}</div></div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    $$('[data-go]', root).forEach(b => b.onclick = () => ({ back: () => backSheet(t), kind: () => focusSheet(t), night: () => sleepSheet(t), nap: () => napSheet(), plan: planSheet, off: () => offSheet(t), build: () => { V.newKind = 'build'; habitSheet(); }, reduce: () => { V.newKind = 'reduce'; habitSheet(); } })[b.dataset.go]());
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
  let tags = [...(v.tags || [])], opts = allTags(), planTouched = false, drink = null, drinkFor = null;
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
        <div id="drink" hidden></div>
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
      const eve = f.date.value && addDays(f.date.value, -1), ask = !!eve && askDrink(eve, x.aBed, x.tBed), box = $('#drink', root);
      if (drinkFor !== eve) { drinkFor = eve; drink = S.days[eve]?.alc ?? null; }
      box.hidden = !ask; box.innerHTML = ask ? drinkField(drink) : '';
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
      if (b.dataset.drink) { drink = drink === +b.dataset.drink ? null : +b.dataset.drink; $$('[data-drink]', root).forEach(x => x.setAttribute('aria-pressed', +x.dataset.drink === drink)); }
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
      if (!$('#drink', root).hidden) setDay(addDays(date, -1), { alc: drink });
      save(); closeSheet();
      V.week = weekStart(date);
      render(); toast(`Night saved, ${calc(entry).hits} of 3 goals hit`);
    });
  });
}
/* ---- days off: one day, or up to a last day ---- */
function offSheet(d) {
  const now = S.off[d]; let why = now || 'Ill', last = d;
  if (now) while (S.off[addDays(last, 1)] === now) last = addDays(last, 1);
  const was = last;
  openSheet(`<form id="oform"><header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">Day off</h3><button class="btn primary" type="submit">Save</button></header>
    <div class="sheet-body"><p class="night-of">${esc(fmtLong(d))}</p>
      <div class="field"><span class="fl">Reason</span><div class="seg kind">${['Ill', 'Away', 'Resting'].map(v => `<label><input type="radio" name="why" value="${v}" ${why === v ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div></div>
      <label class="field"><span class="fl">Last day off</span><input type="date" name="last" value="${last}" min="${d}" max="${addDays(d, 60)}" required></label>
      <p class="hint">Nothing counts as missed on these days and streaks carry on. Anything you tick still counts.</p>
      ${now ? `<button type="button" class="btn block" data-clear>${was > d ? 'End the days off from here' : 'Not a day off'}</button>` : ''}</div></form>`, root => {
    const f = $('#oform', root), clear = () => { for (let x = d; x <= was; x = addDays(x, 1)) delete S.off[x]; };
    const end = msg => { save(); closeSheet(); render(); toast(msg); };
    f.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); if (ev.target.closest('[data-clear]')) { clear(); end('Back to normal'); } });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const to = f.last.value; if (!to || to < d || to > addDays(d, 60)) return;
      if (now) clear();
      for (let x = d; x <= to; x = addDays(x, 1)) S.off[x] = f.why.value;
      end(to > d ? `${dayDiff(d, to) + 1} days off` : 'Day off saved');
    });
  });
}
/* ---- the order habits are listed in: drag the handle, or use the arrows ---- */
function orderSheet() {
  const t = today(), part = (title, l) => l.length ? `<div class="group"><div class="gt">${title}</div><div class="olist">${l.map(h => `<div class="orow" data-id="${h.id}"><span class="grip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg></span>${gdot(hc(h))}<span class="tx">${esc(h.name)}</span>${[[-1, 'up', 'm6 14.5 6-6 6 6'], [1, 'down', 'm6 9.5 6 6 6-6']].map(([n, w, p]) => `<button type="button" data-n="${n}" aria-label="Move ${esc(h.name)} ${w}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg></button>`).join('')}</div>`).join('')}</div></div>` : '';
  const on = l => l.filter(h => !lastDay(h) || lastDay(h) >= t);
  openSheet(`<header class="sheet-head"><span></span><h3 id="sheet-title">Order</h3><button type="button" class="btn primary" data-close>Done</button></header>
    <div class="sheet-body">${part('Building', on(builds()))}${part('Cutting back', on(reduces()))}</div>`, root => {
    const keep = () => { const ids = $$('.orow', root).map(r => r.dataset.id), at = h => { const i = ids.indexOf(h.id); return i < 0 ? 1e6 : i; }; S.habits = [...S.habits].sort((p, q) => at(p) - at(q)); save(); render(); };
    const ends = () => $$('.olist', root).forEach(l => [...l.children].forEach((r, i, a) => { r.querySelector('[data-n="-1"]').disabled = !i; r.querySelector('[data-n="1"]').disabled = i === a.length - 1; }));
    ends();
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('.sheet-body').onclick = ev => {
      const b = ev.target.closest('[data-n]'); if (!b) return;
      const r = b.closest('.orow'), up = b.dataset.n < 0, to = up ? r.previousElementSibling : r.nextElementSibling; if (!to) return;
      up ? to.before(r) : to.after(r); ends(); keep(); buzz(8);
      (b.disabled ? r.querySelector('button:not(:disabled)') : b)?.focus({ preventScroll: true });
    };
    $$('.grip', root).forEach(g => g.onpointerdown = ev => {
      if (ev.button) return;
      ev.preventDefault(); g.setPointerCapture(ev.pointerId);
      const r = g.closest('.orow'), l = r.parentElement; let y0 = ev.clientY; r.classList.add('drag');
      g.onpointermove = e => {
        let dy = e.clientY - y0; const h = r.offsetHeight, p = r.previousElementSibling, n = r.nextElementSibling;
        if (dy < -h / 2 && p) { l.insertBefore(p, r.nextSibling); y0 -= p.offsetHeight; dy = e.clientY - y0; buzz(4); }
        else if (dy > h / 2 && n) { l.insertBefore(n, r); y0 += n.offsetHeight; dy = e.clientY - y0; buzz(4); }
        r.style.transform = `translateY(${dy}px)`;
      };
      g.onpointerup = g.onpointercancel = () => { g.onpointermove = g.onpointerup = g.onpointercancel = null; r.classList.remove('drag'); r.style.transform = ''; ends(); keep(); };
    });
  });
}
/* one place to give every habit its part of the day; each tap is saved as it is made */
function partsSheet() {
  openSheet(`<header class="sheet-head"><span></span><h3 id="sheet-title">Parts of the day</h3><button type="button" class="btn primary" data-close>Done</button></header>
    <div class="sheet-body">${builds().map(h => `<div class="field"><span class="fl">${esc(h.name)}</span><div class="seg kind four">${[['', 'Any time'], ...Object.entries(PARTS)].map(([v, l]) => `<label><input type="radio" name="p-${h.id}" value="${v}" data-id="${h.id}" ${(h.part || '') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`).join('')}</div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    $('.sheet-body', root).onchange = e => { const h = S.habits.find(x => x.id === e.target.dataset.id); if (!h) return; if (e.target.value) h.part = e.target.value; else delete h.part; save(); render(); };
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
$('#tabbar').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  if (!b.dataset.tab) return addSheet();
  if (b.dataset.tab === 'insights') { const top = V.tab === 'insights' && !V.ins_; V.ins_ = ''; if (V.tab === 'insights' && !top) { window.scrollTo(0, 0); return render(); } }   // the tab always goes back to the questions
  go(b.dataset.tab);
});
/* a small tap you can feel. Safari has no vibrate(); there, flipping a hidden iOS switch gives the same tick on versions that allow it */
const buzz = (() => {
  if (navigator.vibrate) return ms => navigator.vibrate(ms);
  const l = document.createElement('label'); l.hidden = true; l.setAttribute('aria-hidden', 'true'); l.innerHTML = '<input type="checkbox" switch tabindex="-1">';
  document.body.append(l);
  return () => l.click();
})();
/* press and hold a tick, or a mark in the month table, for partly done; hold again to clear it. A scroll or a slip cancels. */
let hold = null, held = false;
const endHold = () => { if (hold) { clearTimeout(hold.t); hold.b.classList.remove('holding'); hold = null; } };
app.addEventListener('pointerdown', e => {
  held = false; endHold();
  const b = e.target.closest('[data-act="tick"], [data-act="cell"]'), h = b && !e.button && S.habits.find(x => x.id === b.dataset.id); if (!h || measuredOn(h, b.dataset.d)) return;
  b.classList.add('holding');
  hold = { b, x: e.clientX, y: e.clientY, t: setTimeout(() => {
    endHold(); held = true;
    setAmount(h, b.dataset.d, isHalf(h, b.dataset.d) ? 0 : 0.5);
    buzz(14);
    render();
  }, 450) };
});
app.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) endHold(); }, { passive: true });
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) app.addEventListener(k, endHold);
app.addEventListener('contextmenu', e => { if (e.target.closest('[data-act="tick"], [data-act="cell"]')) e.preventDefault(); });
app.addEventListener('click', e => {
  if (held) { held = false; return; }   // the click that ends a hold
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'time') return timeSheet(b.dataset.id, b.dataset.d);
  if (act === 'more' || act === 'less') { step(b); render(); return; }
  if (act === 'tick' || act === 'cell') {
    const h = S.habits.find(x => x.id === b.dataset.id); if (!h) return;
    if (timedOn(h, b.dataset.d)) return timeSheet(h.id, b.dataset.d);
    if (countedOn(h, b.dataset.d)) return tallySheet(h.id, b.dataset.d);
    const on = toggle(h, b.dataset.d);
    if (on) buzz(8);
    render();
    if (on) $(`[data-act="${act}"][data-id="${h.id}"][data-d="${b.dataset.d}"]`)?.classList.add('pop');
    return;
  }
  if (act === 'late') { const h = S.habits.find(x => x.id === b.dataset.id); if (!h) return; putLate(h, b.dataset.d, b.dataset.v === '1'); save(); buzz(8); render(); return; }
  if (act === 'goto') { if (b.dataset.v === 'insights') V.ins_ = ''; if (V.tab !== b.dataset.v) return go(b.dataset.v); window.scrollTo(0, 0); render(); return; }
  if (act === 'went') { setDay(b.dataset.d, { went: b.dataset.v }); save(); buzz(8); render(); return backSheet(b.dataset.d); }
  if (act === 'not-now') { skipBack(b.dataset.d); render(); return; }
  if (act === 'did' || act === 'rcell') {
    const h = S.habits.find(x => x.id === b.dataset.id); if (!h) return;
    const was = did(h, b.dataset.d), v = act === 'did' ? b.dataset.v === '1' : was == null ? false : was ? null : true;   // in the table: avoided, did it, blank
    setDid(h, b.dataset.d, act === 'did' && was === v ? null : v); buzz(8);
    render();
    return;
  }
  if (act === 'scell') return S.sleep[b.dataset.d] ? nightSheet(b.dataset.d) : sleepSheet(b.dataset.d);
  if (act === 'night') return nightSheet(b.dataset.d);
  if (act === 'info') return habitInfo(b.dataset.id);
  if (act === 'open') { V.open[b.dataset.k] = !V.open[b.dataset.k]; render(); return; }
  if (act === 'view') { V[b.dataset.k] = b.dataset.v; if (['month_', 'sleep_', 'ins_'].includes(b.dataset.k)) window.scrollTo(0, 0); render(); if (b.dataset.k === 'pic') $('.picks [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); return; }
  if (act === 'pick-day') { V.day = b.dataset.d; render(); return; }
  if (act === 'goals') return goalsSheet();
  if (act === 'dayoff') return offSheet(b.dataset.d);
  if (act === 'order') return orderSheet();
  if (act === 'parts') return partsSheet();
  if (act === 'round-up') { V.ins_ = 'now'; return go('insights'); }
  if (act === 'finding') return findingSheet(b.dataset.f);
  if (act === 'test') return testSheet(b.dataset.id);
  if (act === 'topic') return topicSheet(b.dataset.t);
  if (act === 'hashtag') return tagSheet(b.dataset.t);
  if (act === 'date') return b.dataset.id ? dateSheet(b.dataset.id) : dateForm();
  if (act === 'dates') return datesSheet();
  if (act === 'day-focus') return focusSheet(b.dataset.d);
  if (act === 'look-back') return backSheet(b.dataset.d);
  if (act === 'review') return reviewSheet(b.dataset.m);
  if (act === 'focuses') return focusPick(b.dataset.m);
  if (act === 'year') { V.year = (V.year || Number(V.month.slice(0, 4))) + +b.dataset.n; render(); return; }
  if (act === 'catch-up') return catchSheet();
  if (act === 'month-pic') return pictureSheet(V.month);
  if (act === 'month') { const d = parse(V.month); d.setMonth(d.getMonth() + +b.dataset.n); V.month = monthStart(ymd(d)); render(); return; }
  if (act === 'week') { const n = addDays(V.week, 7 * +b.dataset.n); if (n <= today()) { V.week = n; render(); } return; }
  if (act === 'goto-week') { V.week = b.dataset.week; V.sleep_ = 'week'; window.scrollTo(0, 0); render(); return; }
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
    const keep = S.settings; forget(); S = fresh(); S.settings = keep; save(); render(); toast('Everything erased'); return;
  }
});
app.addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (k === 'group' && e.target.value === 'on') S.settings.parts = 'off'; if (k === 'parts' && e.target.value === 'on') S.settings.group = 'off';   // Due is split one way or the other
  if (k === 'goodDay') setGoal(+e.target.value); else if (k) S.settings[k] = ['margin', 'marginHours'].includes(k) ? +e.target.value : e.target.value;
  if (k) { save(); applyLook(); render(); return; }
  if (e.target.id === 'import-file') importData(e.target.files[0]);
});
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (['today', 'month', 'sleep', 'insights', 'settings'].includes(t) && t !== V.tab) go(t); });
/* a new day while the app sits open */
let lastSeen = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = today();
  if (t !== lastSeen) { if (V.day === lastSeen) V.day = t; lastSeen = t; }
  if (!sheet.open) { render(); helloBack(); }   // the evening question turns up without closing the app
});

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  // on a phone the share sheet saves it to Files or sends it on; a Home Screen app cannot always download
  const file = new File([blob], `habits-backup-${today()}.json`, { type: blob.type });
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).then(() => toast('Backup shared'), e => { if (e.name !== 'AbortError') download(blob, file.name); });
    return;
  }
  download(blob, file.name);
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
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
      if (!s || !Array.isArray(s.habits) || !s.checks || !s.sleep || typeof s.checks !== 'object' || typeof s.sleep !== 'object') throw new Error('bad');
      if (!confirm('Replace everything on this device with this backup?')) return;
      S = adopt(s);
      save(); applyLook(); render(); toast('Backup restored');
    } catch (e) { toast('That file is not a backup from this app'); }
  };
  r.readAsText(file);
}

/* ================= sample data ================= */
function loadSample() {
  const t = today(), start = addDays(t, -140);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const TOPIC_OF = { 'Drink 2 litres of water': 'Health', 'Read 20 pages': 'Mental', Gym: 'Exercise', Run: 'Exercise', 'Water the plants': 'Home', 'Deep clean room': 'Home', 'No phone after 22:00': 'Mental', Sketching: 'Hobby', 'Sugary snacks': 'Food' };
  const habits = [
    { name: 'Drink 2 litres of water', color: '#007AFF', freq: { type: 'daily' } },
    { name: 'Read 20 pages', color: '#FF9500', freq: { type: 'daily' } },
    { name: 'Gym', color: '#FF2D55', freq: { type: 'days', days: [0, 2, 4] } },
    { name: 'Run', color: '#34C759', freq: { type: 'weekly', n: 3 } },
    { name: 'Water the plants', color: '#00C7BE', freq: { type: 'interval', every: 3 } },
    { name: 'Deep clean room', color: '#AF52DE', freq: { type: 'monthly', n: 2 } },
    { name: 'No phone after 22:00', color: '#5856D6', freq: { type: 'days', days: [0, 1, 2, 3, 6] } },
    { name: 'Sketching', color: '#FFCC00', freq: { type: 'weekly', n: 2 } },
    { name: 'Scrolling after 23:00', color: '#FF2D55', kind: 'reduce', freq: { type: 'daily' } },
    { name: 'Sugary snacks', color: '#FF9500', kind: 'reduce', freq: { type: 'daily' } },
    { name: 'Hitting snooze', color: '#5856D6', kind: 'reduce', freq: { type: 'daily' } },
  ].map(h => ({ id: uid(), archived: null, start, kind: 'build', topic: TOPIC_OF[h.name] || null, ...h }));
  const checks = {}, counts = {}, sleep = {}, naps = [], [WATER, READ, GYM, RUN, , , , SKETCH, SCROLL, SNACKS] = habits, has = (o, d, h) => !!o[d]?.includes(h.id);
  /* a night, then the day after it. A few things go together, so that Insights has something to find: longer sleep after a run and
     shorter after scrolling, reading on days with a run and more of it from half way through, fewer runs two days in a row,
     sketching at weekends, more snacks after a short night, and a late bedtime with late revision */
  for (let d = start; d <= t; d = addDays(d, 1)) {
    const last = addDays(d, -1), left = dayDiff(d, t), now = !left, age = dayDiff(start, d) / 140, wk = dow(d) >= 5;
    if (now || (left <= 110 && rnd() > 0.12)) {
      const tBed = wk ? '23:30' : (rnd() < 0.5 ? '22:30' : '22:45'), tWake = wk ? '08:30' : '07:00';
      const revise = !now && !wk && rnd() < 0.2, phone = !now && rnd() < (counts[last]?.[SCROLL.id] ? 0.6 : 0.08);
      const bOff = now ? 6 : Math.round((rnd() - 0.45) * 50) + (counts[last]?.[SCROLL.id] ? 12 : 0) + (revise ? 42 : 0), wOff = now ? -4 : Math.round((rnd() - 0.5) * 36);   // a good last night, so the sample shows goals being hit
      const aBed = tstr(tmin(tBed) + bOff), aWake = tstr(tmin(tWake) + wOff), inBed = (tmin(aWake) - tmin(aBed) + 1440) % 1440;
      const asleep = now ? (wk ? 545 : 482) : Math.round(inBed * (0.88 + rnd() * 0.05)) + (has(checks, last, RUN) ? 24 : 0) - (counts[last]?.[SCROLL.id] ? 14 : 0);
      const score = clamp(Math.round(52 + (asleep - 380) / 4 - Math.max(0, bOff) / 4 + rnd() * 14), 35, 98);
      sleep[d] = { score, tBed, tWake, aBed, aWake, asleep, gHours: wk ? 540 : 480, tags: now ? ['Exercise'] : [revise && 'Late revision', phone && 'Phone in bed', rnd() < (score < 72 ? 0.35 : 0.08) && 'Caffeine', rnd() < (left < 30 ? 0.3 : 0.1) && 'Stress'].filter(Boolean), note: '' };
    }
    if (now) break;
    const short = sleep[d] && sleep[d].asleep < sleep[d].gHours - 30;
    if (left <= 60 && left % 5 === 2) { const mins = [25, 40, 20, 75, 30][left % 4], start = ['15:10', '16:30', '14:45', '17:20'][left % 4]; naps.push({ id: uid(), d, start, end: tstr(tmin(start) + mins), mins }); }
    for (const h of [RUN, ...habits.filter(x => x !== RUN)]) {
      if (isReduce(h)) {
        const p = h === SNACKS ? 0.75 - age * 0.45 + (short ? 0.2 : -0.12) : h === SCROLL ? 0.7 - age * 0.45 : 0.2 + age * 0.3;
        (counts[d] || (counts[d] = {}))[h.id] = rnd() < p ? 1 : 0;
        continue;
      }
      const ran = has(checks, d, RUN);
      let p = h === RUN ? (has(checks, last, RUN) ? 0.2 : 0.62) : h.freq.type === 'monthly' ? 0.08 : 0.03;
      if (!isFlex(h) && scheduled(h, d)) p = h === WATER ? 0.98 : h === READ ? (ran ? 0.96 : age < 0.5 ? 0.35 : 0.8) : h === GYM && short ? 0.6 : dow(d) === 5 ? 0.45 : 0.85;
      if (h === SKETCH) p = dow(d) >= 5 ? 0.75 : has(checks, d, GYM) ? 0.03 : 0.18;
      if (rnd() < p) (checks[d] || (checks[d] = [])).push(h.id);
    }
  }
  checks[t] = [WATER.id];
  /* kinds of day and how they went. They follow from the day itself, so that they have something to show */
  const days = {}, share = d => { const due = habits.filter(h => h.kind === 'build' && !isFlex(h) && scheduled(h, d)); return due.length ? due.filter(h => has(checks, d, h)).length / due.length : 1; };
  for (let d = addDays(t, -118), n = 0; d < t; d = addDays(d, 1)) {
    const w = dow(d), p = share(d), late = sleep[addDays(d, 1)] && nightMin(sleep[addDays(d, 1)].aBed) > nightMin('23:35'), short = sleep[d] && sleep[d].asleep < 430, k = [], better = [], well = []; n = (n + 1) % 7;
    if (rnd() < 0.08) continue;
    if ([0, 1, 3].includes(w)) k.push('Lecture day'); else if (w === 2 || (w === 4 && n % 2)) k.push('Study day');
    if (w < 5 && p < 0.65 && rnd() < 0.8) k.push('Busy');
    if (w === 5) k.push(late && rnd() < 0.6 ? 'Night out' : rnd() < 0.5 ? 'Friends' : 'Socialising'); if (w === 6) k.push(p > 0.7 ? 'Rest day' : 'Family');
    if (has(checks, d, SKETCH) && rnd() < 0.7) k.push('Creative'); if (has(checks, d, RUN) && rnd() < 0.4) k.push('Outdoors');
    if (!k.length) k.push('At home');
    days[d] = { k, ...(k.length > 1 && rnd() < 0.7 ? { main: k[0] } : {}) };
    if (rnd() < 0.2) continue;
    if (k.includes('Busy')) better.push(rnd() < 0.75 ? 'Ran out of time' : 'Too much planned'); if (short && rnd() < 0.7) better.push('Too tired'); if (counts[d]?.[SCROLL.id] && rnd() < 0.5) better.push('On my phone'); if (!better.length && p < 0.8 && rnd() < 0.4) better.push('Put it off');
    if (p > 0.85) well.push(rnd() < 0.6 ? 'Stuck to the plan' : 'Got started early'); if (w >= 5) well.push(w === 5 ? 'Saw people' : 'Had proper rest');
    days[d].went = p > 0.7 ? 'yes' : rnd() < 0.5 ? 'part' : 'no';
    if (better.length) days[d].better = better; if (well.length) days[d].well = well; if (p < 0.6 && rnd() < 0.4) days[d].missed = [rnd() < 0.5 ? 'Time outside' : 'Read 20 pages'];
    if (k.includes('Night out')) days[d].alc = 1 + Math.floor(rnd() * 3); else if (w === 5 && late) days[d].alc = 0;
  }
  days[t] = { k: ['Study day', 'Cooking'], main: 'Study day' };
  /* time spent revising, a little more each month, with one subject left behind and an earlier night after a full day of it */
  const REV = { id: uid(), name: 'Revision', color: '#5856D6', kind: 'build', topic: 'Study', freq: { type: 'days', days: [0, 1, 2, 3, 4], time: 90 }, start, end: null, archived: null }, mins = {}; habits.push(REV);
  for (let d = start; d < t; d = addDays(d, 1)) {
    if (rnd() < (dow(d) < 5 ? 0.12 : 0.75)) continue;
    const n = Math.round((35 + rnd() * 75 + dayDiff(start, d) / 5) / 5) * 5, one = rnd() < 0.5 ? 'Biology' : rnd() < 0.7 ? 'Statistics' : 'Chemistry';
    mins[d] = { [REV.id]: n > 80 ? [{ id: uid(), m: n - 40, s: one }, { id: uid(), m: 40, s: one === 'Biology' ? 'Statistics' : 'Biology' }] : [{ id: uid(), m: n, s: one }] };
    if (n >= 90 && sleep[addDays(d, 1)] && addDays(d, 1) < t) sleep[addDays(d, 1)].asleep += 18;
  }
  mins[t] = { [REV.id]: [{ id: uid(), m: 45, s: 'Biology' }] };
  /* vitamins, sometimes late, which go with less revision that day and a later night */
  const VIT = { id: uid(), name: 'Take vitamins', color: '#00C7BE', kind: 'build', topic: 'Health', freq: { type: 'daily' }, start, end: null, archived: null, late: true, lateAt: '09:00', lateFrom: start }, lates = {}; habits.push(VIT);
  for (let d = start; d < t; d = addDays(d, 1)) { const full = has(checks, d, READ), x = rnd(); if (x > (full ? 0.1 : 0.3)) { (checks[d] ||= []).push(VIT.id); if (rnd() < (full ? 0.12 : 0.6)) lates[d] = [VIT.id]; } }
  const month = i => { let m = monthStart(t); for (; i; i--) m = monthStart(addDays(m, -1)); return m; }, foc = (m, ...l) => ({ list: l.map((x, i) => ({ id: `f${m}${i}`, ...x })), felt: {}, seen: 1 }), focus = {};
  focus[month(2).slice(0, 7)] = foc(2, { t: 'habit', h: READ.id, n: 18 }, { t: 'bed', at: '22:45', n: 20 });
  focus[month(1).slice(0, 7)] = foc(1, { t: 'habit', h: READ.id, n: 22 }, { t: 'topic', topic: 'Hobby', n: 8 }, { t: 'hours', n: 16 });
  focus[month(0).slice(0, 7)] = { list: [{ id: 'f00', t: 'habit', h: READ.id, n: 25 }, { id: 'f01', t: 'bed', at: '23:00', n: 18 }, { id: 'f02', t: 'kind', k: 'Rest day', n: 4 }] };
  S = { ...fresh(), habits, checks, late: lates, counts, mins, sleep, naps, days, focus, dates: [{ name: 'Half-term', type: 'holiday', start: addDays(t, -58), end: addDays(t, -50) }, { name: 'Mock exam', type: 'exam', start: addDays(t, -30), end: addDays(t, -30), lead: 14 }, { name: 'Weekend away', type: 'trip', start: addDays(t, -86), end: addDays(t, -84) }, { name: 'Exam period', type: 'examp', start: addDays(t, 24), end: addDays(t, 35), lead: 21, after: 3 }].map(x => ({ id: uid(), ...x })), settings: S.settings };
  save(); V.day = t; V.month = monthStart(t); V.week = weekStart(t); render(); toast('Sample data loaded');
}

/* ================= look ================= */
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const st = S.settings, root = document.documentElement;
  const dark = st.theme === 'dark' || (st.theme === 'system' && darkMq.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.palette = st.palette;
  const pic = PICTURES[st.palette], scene = $('#scene'), key = pic ? st.palette + dark : '';
  root.toggleAttribute('data-picture', !!pic);
  if (scene.dataset.key !== key) { scene.dataset.key = key; scene.innerHTML = pic ? pic.scene(dark) : ''; }
  $('meta[name="theme-color"]').setAttribute('content', getComputedStyle(root).getPropertyValue('--ground-top').trim());
}
darkMq.addEventListener?.('change', () => { if (S.settings.theme === 'system') { applyLook(); render(); } });

/* iPhone text size (Settings > Display & Text Size): Safari gives it through the system body font, 17px at the usual size.
   Text follows it by less than half as much, so a large setting does not fill the screen. */
function typeSize() {
  if (!navigator.maxTouchPoints || !CSS.supports('font', '-apple-system-body')) return;
  const p = document.createElement('span'); p.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; document.body.append(p);
  document.documentElement.style.setProperty('--type', clamp(1 + (parseFloat(getComputedStyle(p).fontSize) / 17 - 1) * 0.4, 0.95, 1.12).toFixed(3)); p.remove();
}
typeSize();
document.addEventListener('visibilitychange', () => { if (!document.hidden) typeSize(); });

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
  if (!w) V.scrolled = null;
  // the day strip opens at the page of the day shown, then stays where it is swiped to
  const st = $('#strip'), wk = stripPage(V.day);
  if (st && V.strip !== wk) { V.strip = wk; st.scrollLeft = $('[aria-pressed="true"]', st).closest('.wk').offsetLeft; }
  if (!st) V.strip = null;
  drawHello();
  checkFinish();
}

/* ================= start ================= */
applyLook();
{ const t = location.hash.slice(1); if (['today', 'month', 'sleep', 'insights', 'settings'].includes(t)) V.tab = t; }
render();
hello();
/* open in two tabs: show what the other one saved. A form that is open finishes first, and store() joins the two */
let stale = false;
const refresh = () => { if (!stale || sheet.open) return; stale = false; S = load(); edits++; applyLook(); render(); };
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { stale = true; refresh(); } });
sheet.addEventListener('close', refresh);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
