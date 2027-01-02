/* What a day was like: its kinds, how it went, and the dates around it (exams, holidays, travel).
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed.

   S.days, by date: k (the kinds of day picked), main (the main focus when there is more than one kind), went ('yes', 'part'
   or 'no': whether the day went to it), better, missed and well (words picked when looking back), alc (0 none to 3 drunk).
   Nothing here has to be filled in, and a day with nothing picked is left out of everything below. */

/* ================= words ================= */
const KINDS = [
  ['Work and study', ['Lecture day', 'Study day', 'Exam or deadline', 'Life admin', 'Errands', 'Shopping', 'Cleaning', 'Cooking']],
  ['People', ['Socialising', 'Friends', 'Family', 'Night out', 'Time alone']],
  ['Time for me', ['Time for me', 'Exercise', 'Creative', 'Outdoors', 'Rest day']],
  ['How full, and where', ['Busy', 'Quiet', 'Nothing planned', 'At home', 'Out all day', 'Travel', 'Ill']],
];
const BETTER = ['Ran out of time', 'Too much planned', 'Late start', 'Plans changed', 'Put it off', 'Too tired', 'Low mood', 'Stressed', 'Not enough rest', 'Skipped a meal', 'On my phone', 'Distracted', 'Work took longer', 'No time outside', 'No time for me', 'Did not see anyone', 'Room left messy'];
const WELL = ['Got started early', 'Stayed focused', 'Good energy', 'Saw people', 'Had proper rest', 'Ate well', 'Got outside', 'Stuck to the plan', 'Calm evening'];
const DRINK = ['No', 'A little', 'Tipsy', 'Drunk'];
const PLACE = KINDS[3][1];   // how full a day was and where, asked on its own
const ALL_KINDS = KINDS.flatMap(x => x[1]);
/* short names for narrow columns, and the colour each kind likes best */
const SHORT = { __proto__: null, 'Lecture day': 'Lecture', 'Study day': 'Study', 'Exam or deadline': 'Exam', 'Life admin': 'Admin', Socialising: 'Social', 'Time alone': 'Alone', 'Time for me': 'Me', 'Rest day': 'Rest', 'Nothing planned': 'Free', 'At home': 'Home', 'Out all day': 'Out' };
const LIKES = { __proto__: null, 'Lecture day': 5, 'Study day': 1, 'Exam or deadline': 0, 'Life admin': 6, Errands: 2, Shopping: 2, Cleaning: 7, Cooking: 1, Socialising: 3, Friends: 4, Family: 2, 'Night out': 7, 'Time alone': 6, 'Time for me': 6, Exercise: 0, Creative: 7, Outdoors: 3, 'Rest day': 6, Busy: 0, Quiet: 4, 'Nothing planned': 5, 'At home': 2, 'Out all day': 1, Travel: 4, Ill: 7 };
const shortKind = k => SHORT[k] || k;

const dayOf = d => S.days[d] || {};
const kindsOf = d => dayOf(d).k || [];
const mainOf = d => { const x = dayOf(d); return x.main || (x.k?.length === 1 ? x.k[0] : null); };
/* change part of a day; anything left empty is dropped, and so is a day with nothing in it */
function setDay(d, v) {
  const x = { ...S.days[d], ...v };
  for (const k in x) if (x[k] == null || x[k] === '' || (Array.isArray(x[k]) && !x[k].length)) delete x[k];
  if (x.main && !x.k?.includes(x.main)) delete x.main;
  if (Object.keys(x).length) S.days[d] = x; else delete S.days[d];
}
const countWords = (key, from = '', to = '9999') => { const n = Object.create(null); for (const d in S.days) if (d >= from && d <= to) for (const w of S.days[d][key] || []) n[w] = (n[w] || 0) + 1; return n; };
/* the list to pick from: what is used most first, then the rest, with any words added by hand */
const wordList = (key, base) => { const n = countWords(key); return [...new Set([...Object.keys(n).sort((a, b) => n[b] - n[a]), ...base])]; };
const ownKinds = () => Object.keys(countWords('k')).filter(k => !ALL_KINDS.includes(k));

/* The eight kinds used most keep one colour each everywhere; the rest are grey. Each takes the colour it likes best that is
   still free, in the order of the list, so a colour does not move about from day to day. */
const kindColours = () => once('kindColours', () => {
  const n = countWords('k'), order = [...ALL_KINDS, ...ownKinds()], top = Object.keys(n).sort((a, b) => n[b] - n[a] || order.indexOf(a) - order.indexOf(b)).slice(0, 8).sort((a, b) => order.indexOf(a) - order.indexOf(b)), left = [0, 1, 2, 3, 4, 5, 6, 7], out = Object.create(null);
  for (const k of top) if (left.includes(LIKES[k])) { out[k] = LIKES[k]; left.splice(left.indexOf(LIKES[k]), 1); }
  for (const k of top) out[k] ??= left.shift();
  return out;
});
const kindColour = k => { const i = kindColours()[k]; return i == null ? 'var(--text-3)' : `var(--h${i})`; };

/* what a day is usually: kinds picked on at least three of the last five of the same weekday, and any that a date brings */
function usualKinds(d) {
  const same = []; for (let i = 7; same.length < 5 && i <= 70; i += 7) { const k = kindsOf(addDays(d, -i)); if (k.length) same.push(k); }
  const n = Object.create(null); for (const l of same) for (const k of l) n[k] = (n[k] || 0) + 1;
  const near = datesOn(d).map(x => TYPES[typeOf(x)]?.[3]).filter(Boolean);
  return [...new Set([...near, ...Object.keys(n).filter(k => n[k] >= 3).sort((a, b) => n[b] - n[a])])].slice(0, 4);
}

/* ================= alcohol =================
   Asked only when a night is logged, and only when it fits: after a night out, or when a day with other people ended in a late bedtime. It is never on a
   picture and never among the leading findings. */
const OUT = ['Socialising', 'Friends', 'Family'];
function askDrink(d, bed, plan) {
  const x = dayOf(d), k = x.k || []; if (x.alc != null || k.includes('Night out')) return true;
  if (!k.some(y => OUT.includes(y))) return false;
  const e = S.sleep[addDays(d, 1)], at = bed || e?.aBed, goal = plan || e?.tBed || S.settings.goalBed;
  return at ? nightMin(at) >= Math.max(nightMin(goal) + 45, nightMin('23:30')) : d === today() && new Date().getHours() >= 22;
}
const drinkField = v => `<div class="field"><span class="fl">Any alcohol that evening?</span><div class="seg kind four" role="group" aria-label="Any alcohol that evening?">${DRINK.map((l, i) => `<button type="button" data-drink="${i}" aria-pressed="${v === i}">${l}</button>`).join('')}</div></div>`;

/* ================= Today ================= */
const kindChips = (d, n = 3) => { const m = mainOf(d), k = [...kindsOf(d)].sort((a, b) => (b === m) - (a === m)); return k.slice(0, n).map(x => `<span class="${x === m && k.length > 1 ? 'main' : ''}"><i style="--c:${kindColour(x)}"></i>${esc(x)}</span>`).join('') + (k.length > n ? `<span class="n">+${k.length - n}</span>` : ''); };
const evening = d => d < today() || new Date().getHours() >= 16;
const looked = d => { const x = dayOf(d); return !!(x.better || x.well || x.missed); };
/* ---- asking how a day went: today from late afternoon, and yesterday until then if it was missed. Not now puts it off for
   that day, on this device ---- */
const SKIPPED = 'habits-skip';
const skipBack = d => { try { localStorage.setItem(SKIPPED, d); } catch (e) { V.skip = d; } };
const skipWas = () => { try { return localStorage.getItem(SKIPPED) || V.skip; } catch (e) { return V.skip; } };
function askBack() {
  const t = today(), y = addDays(t, -1), d = evening(t) ? t : y; if (!S.habits.length || looked(d) || skipWas() === d) return null;
  return d === t || filledIn(y) || S.days[y] ? d : null;
}
/* what is still to be earned by answering */
const backLeft = d => d < POINTS_FROM ? 0 : (dayOf(d).went ? 0 : BONUS.focus) + (looked(d) ? 0 : BONUS.back);
const WENT = [['yes', 'Yes'], ['part', 'Partly'], ['no', 'No']];
/* last night, asked about until it is logged or put off for the day. Only once sleep is something that gets logged */
const SKIP_NIGHT = 'habits-skip-night';
const nightOff = () => { try { return localStorage.getItem(SKIP_NIGHT) || V.skipNight; } catch (e) { return V.skipNight; } };
const askNight = () => { const t = today(); return !S.sleep[t] && new Date().getHours() >= 4 && Object.keys(S.sleep).length > 0 && nightOff() !== t; };
const nightCard2 = () => !askNight() ? '' : `<section class="glass card asks"><h2>How did you sleep?</h2><p class="muted">Last night is not logged yet. Worth up to ${3 * BONUS.sleep} points.</p><div class="btns"><button type="button" class="btn primary" data-act="sleep-log" data-d="${today()}">Log last night</button><button type="button" class="btn plain" data-act="not-now" data-k="night" data-d="${today()}">Not now</button></div></section>`;
function askCard() {
  const d = askBack(); if (!d) return '';
  if (d !== today() && askNight()) return '';   // one question at a time in the morning: the night first, then yesterday
  const m = mainOf(d), day = d === today() ? 'today' : 'yesterday', n = backLeft(d), q = m && !dayOf(d).went;
  return `<section class="glass card asks"><h2>How did ${day} go?</h2><p class="muted">${q ? `You had it down as ${esc(m)}. Did it go to plan?` : 'A few taps, and you can see later what good days share.'}${n ? ` Worth up to ${n} points.` : ''}</p><div class="btns">${q ? WENT.map(([v, l]) => `<button type="button" class="btn" data-act="went" data-d="${d}" data-v="${v}">${l}</button>`).join('') : `<button type="button" class="btn primary" data-act="look-back" data-d="${d}">Look back on ${day}</button>`}<button type="button" class="btn plain" data-act="not-now" data-d="${d}">Not now</button></div></section>`;
}
/* one card between the points and Due: the kind of day, and how it went once that is known or can be asked. While the card
   that asks about the same day is showing, it has no row of its own here */
function dayCard(d) {
  if (d > today()) return '';
  const x = dayOf(d), now = d === today(), k = kindsOf(d), usual = k.length ? [] : usualKinds(d), back = [...(x.well || []), ...(x.better || []), ...(x.missed || [])], chev = `<span class="chev">${ICON.right}</span>`, day = now ? 'today' : DOW_LONG[dow(d)], asked = now && askBack() === d;
  return `<section class="glass card flush slim"><button type="button" class="set-row" data-act="day-focus" data-d="${d}" aria-label="${esc(k.length ? `Kind of day: ${k.join(', ')}` : `What ${now ? 'is' : 'was'} ${day} like?`)}">${k.length ? `<span class="kinds">${kindChips(d)}</span>` : `<span class="l one">What ${now ? 'is' : 'was'} ${day} like?${usual.length ? `<span class="muted">Usually ${esc(usual[0])}</span>` : ''}</span>`}${chev}</button>${!asked && (evening(d) || back.length || x.went) ? `<button type="button" class="set-row" data-act="look-back" data-d="${d}"><span class="l one">${back.length ? esc(back.join(', ')) : x.went ? `Main focus: ${{ yes: 'yes', part: 'partly', no: 'no' }[x.went]}` : 'How did it go?'}</span>${chev}</button>` : ''}</section>`;
}
/* the night before, lower down */
function nightRow(d) {
  if (d > today()) return '';
  const e = S.sleep[d]; if (d === today() && askNight()) return '';   // the card that asks is showing
  return `<section class="glass card flush"><button type="button" class="set-row" data-act="${e ? 'night' : 'sleep-log'}" data-d="${d}"><span class="l">${d === today() ? 'Last night' : 'The night before'}<small>${e ? `${dur(e.asleep, true)} asleep, ${calc(e).hits} of 3 goals` : 'not logged yet'}</small></span><span class="chev">${ICON.right}</span></button></section>`;
}
/* chips to pick from, with a box for your own words */
const chips = (key, l, on, dot) => l.map(x => `<button type="button" data-pick="${key}" data-v="${esc(x)}" aria-pressed="${on.includes(x)}">${dot && kindColours()[x] != null ? `<i style="--c:${kindColour(x)}"></i>` : ''}${esc(x)}</button>`).join('');
const addBox = (key, label) => `<div class="tag-add"><input type="text" data-new="${key}" maxlength="24" placeholder="Add your own" aria-label="${label}" enterkeyhint="done"><button type="button" class="btn" data-addnew="${key}">Add</button></div>`;
const dayNav = d => `<div class="day-nav"><button type="button" class="btn icon-btn" data-move="-1" aria-label="The day before">${ICON.left}</button><p class="night-of">${esc(d >= addDays(today(), -1) ? relDay(d) : DOW_LONG[dow(d)])}<small>${esc(fmtDay(d))}</small></p><button type="button" class="btn icon-btn" data-move="1" aria-label="The day after" ${d >= today() ? 'disabled' : ''}>${ICON.right}</button></div>`;
/* both sheets below save each tap as it is made, so closing one never loses anything */
function daySheet(d, title, body, extra = () => {}) {
  openSheet(`<header class="sheet-head"><span></span><h3 id="sheet-title">${title}</h3><button type="button" class="btn primary" data-close>Done</button></header><div class="sheet-body"></div>`, root => {
    const box = $('.sheet-body', root), seen = {}, draw = () => { box.innerHTML = dayNav(d) + body(d, seen); }, keep = () => { save(); render(); };
    const put = (key, w) => { const l = dayOf(d)[key] || [], on = !l.includes(w); setDay(d, { [key]: on ? [...l, w] : l.filter(x => x !== w) }); keep(); };
    const add = key => { const i = $(`[data-new="${key}"]`, box), w = i.value.trim(); if (!w) return; const l = seen[key] || [], same = l.find(x => x.toLowerCase() === w.toLowerCase()) || w; if (!l.includes(same)) (seen[key] ||= []).push(same); if (!(dayOf(d)[key] || []).includes(same)) put(key, same); draw(); };
    root.querySelector('[data-close]').onclick = closeSheet;
    draw();
    box.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.dataset.new) { ev.preventDefault(); add(ev.target.dataset.new); } };
    box.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const s = b.dataset, again = sel => $(sel, box)?.focus({ preventScroll: true });
      if (s.move) { const to = addDays(d, +s.move); if (to > today()) return; d = to; for (const k in seen) delete seen[k]; draw(); return again(`[data-move="${s.move}"]`); }
      if (s.pick) { put(s.pick, s.v); buzz(8); draw(); return again(`[data-pick="${s.pick}"][data-v="${CSS.escape(s.v)}"]`); }
      if (s.addnew) return add(s.addnew);
      if (s.more) { V.open[s.more] = true; return draw(); }
      if (s.main) { setDay(d, { main: dayOf(d).main === s.main ? null : s.main }); keep(); draw(); return again(`[data-main="${CSS.escape(s.main)}"]`); }
      if (s.went) { setDay(d, { went: dayOf(d).went === s.went ? null : s.went }); keep(); draw(); return again(`[data-went="${s.went}"]`); }
      extra(s, d, draw);
    };
  });
}
/* the six to offer first: what this weekday usually is, then what is picked most, then a few to start from */
function topKinds(d) {
  const n = countWords('k', addDays(d, -90), addDays(d, -1)), most = Object.keys(n).sort((a, b) => n[b] - n[a]);
  return [...new Set([...usualKinds(d), ...most, 'Study day', 'Socialising', 'Time for me', 'Lecture day', 'Cleaning', 'Rest day'])].filter(k => !PLACE.includes(k)).slice(0, 6);
}
const mostly = d => { const on = kindsOf(d), main = mainOf(d); return on.length < 2 ? '' : `<div class="group"><div class="gt">Which was it mostly?</div><div class="tags pick">${on.map(x => `<button type="button" data-main="${esc(x)}" aria-pressed="${main === x}">${esc(x)}</button>`).join('')}</div></div>`; };
function focusSheet(d) {
  daySheet(d, 'Kind of day', (d, seen) => {
    /* what is shown is settled when the day is opened, so nothing moves under a finger */
    const on = kindsOf(d), top = seen.top ||= [...new Set([...topKinds(d), ...on.filter(k => !PLACE.includes(k))])], rest = [...new Set([...ALL_KINDS, ...ownKinds(), ...(seen.k || [])])].filter(k => !top.includes(k) && !PLACE.includes(k)), open = V.open.kinds;
    seen.k = [...new Set([...(seen.k || []), ...ownKinds()])];
    return `<div class="pickset"><span class="fl">Your usual ones</span><div class="tags pick">${chips('k', top, on, true)}</div></div>
      ${open ? `<div class="pickset"><span class="fl">The rest</span><div class="tags pick">${chips('k', rest, on, true)}</div>${addBox('k', 'Add your own kind of day')}</div>` : ''}
      <div class="pickset"><span class="fl">How full, and where</span><div class="tags pick">${chips('k', PLACE, on, true)}</div></div>
      ${mostly(d)}
      <button type="button" class="btn block" data-fold="kinds" style="margin-bottom:10px">${open ? 'Show fewer' : `Show the other ${rest.length}, or add your own`}</button>
      <button type="button" class="btn block" data-back>How did it go?</button>`;
  }, (s, d, draw) => { if (s.fold) { V.open[s.fold] = !V.open[s.fold]; draw(); } if ('back' in s) backSheet(d); });
}
/* habits that were due and not ticked, to pick the ones that mattered from */
const unticked = d => builds().filter(h => active(h, d) && !isFlex(h) && scheduled(h, d) && !amount(h, d)).map(h => h.name);
/* three short questions, with how far along it is at the top */
function backSheet(d) {
  daySheet(d, 'How did it go?', (d, seen) => {
    const x = dayOf(d), k = kindsOf(d), main = mainOf(d), steps = [!!main, !!x.went, looked(d)], n = steps.filter(Boolean).length, got = d < POINTS_FROM ? 0 : ({ yes: BONUS.focus, part: BONUS.focus / 2 }[x.went] || 0) + (looked(d) ? BONUS.back : 0);
    const part = (key, title, l, sub = '', n = 6) => { seen[key] ||= l; const on = x[key] || [], all = [...new Set([...seen[key], ...on])], open = V.open[`b${key}`], show = open ? all : all.filter((w, i) => i < n || on.includes(w)); return `<div class="pickset"><span class="fl">${title}${sub ? `<small>${sub}</small>` : ''}</span><div class="tags pick">${chips(key, show, on)}${open ? '' : `<button type="button" class="more" data-more="b${key}">${show.length < all.length ? 'More' : 'Add your own'}</button>`}</div>${open ? addBox(key, `Add your own to ${title}`) : ''}</div>`; };
    const miss = [...new Set([...unticked(d), ...Object.keys(countWords('missed')).filter(w => !S.habits.some(h => h.name === w))])];
    seen.top ||= [...new Set([...k, ...topKinds(d)])].slice(0, Math.max(6, k.length)); seen.start ??= !k.length;   // the kind is only asked here when it had not been picked
    return `<div class="howfar" role="status"><div aria-hidden="true">${steps.map(y => `<i class="${y ? 'on' : ''}"></i>`).join('')}</div><span>${n === 3 ? 'All done' : `${n} of 3 answered`}${got ? `, +${got} points` : ''}</span></div>
      ${seen.start ? `<div class="pickset"><span class="fl">What kind of day was it?</span><div class="tags pick">${chips('k', seen.top, k, true)}<button type="button" class="more" data-kind>More</button></div></div>` : ''}${main ? '' : mostly(d)}
      ${main ? `<div class="group"><div class="gt">Did the day go to its focus? <span class="muted">${esc(main)}</span></div><div class="seg kind" role="group" aria-label="Did the day go to its focus?">${WENT.map(([v, l]) => `<button type="button" data-went="${v}" aria-pressed="${x.went === v}">${l}</button>`).join('')}</div></div>` : ''}
      ${part('well', 'What went well?', wordList('well', WELL))}
      ${part('better', 'What got in the way?', wordList('better', BETTER))}
      ${miss.length || x.missed ? part('missed', 'Wish you had fitted it in?', miss, 'What was not ticked. Only pick the ones that mattered') : ''}
      <button type="button" class="btn primary block" data-end>Done</button>${seen.start ? '' : '<button type="button" class="btn plain block" data-kind>Change the kind of day</button>'}`;
  }, (s, d) => { if ('kind' in s) focusSheet(d); if ('end' in s) closeSheet(); });
}

/* ================= dates =================
   S.dates: { id, name, type, start, end, lead and after (how many days either side it affects), yearly, off (count as days
   off), t1 and t2 (times), note }. Dates from before there were types only have a kind, 'holiday' or 'big'. */
const TYPES = {   // name, days before it is felt, days after, the kind of day it suggests, an example
  examp: ['Exam period', 21, 3, 'Exam or deadline', 'January exams'], exam: ['Exam', 14, 1, 'Exam or deadline', 'Statistics exam'], deadline: ['Deadline', 7, 1, 'Exam or deadline', 'Essay due'],
  holiday: ['Holiday', 0, 0, '', 'Christmas break'], trip: ['Trip or travel', 3, 2, 'Travel', 'Train home'], term: ['Term', 0, 0, '', 'Spring term'], work: ['Work or placement', 0, 0, 'Busy', 'Placement'],
  event: ['Event', 3, 1, 'Socialising', 'Concert'], birthday: ['Birthday', 0, 0, '', 'Birthday'], visit: ['Visitors', 0, 1, 'Family', 'Family staying'], ill: ['Ill or recovering', 0, 3, 'Ill', 'A cold'], other: ['Something else', 0, 0, '', 'Moving house'],
};
const typeOf = x => TYPES[x.type] ? x.type : x.kind === 'holiday' ? 'holiday' : /exam|mock/i.test(x.name) ? 'exam' : 'event';
const leadOf = x => x.lead ?? (x.type ? TYPES[typeOf(x)][1] : x.kind === 'big' ? 14 : 0);
const afterOf = x => x.after ?? (x.type ? TYPES[typeOf(x)][2] : 0);
const lastOf = x => x.end || x.start;

/* England and Wales. A bank holiday at a weekend moves to the next working day */
function bankDays(y) {
  const at = (m, d) => `${y}-${pad(m)}-${pad(d)}`, firstMon = m => addDays(at(m, 1), (7 - dow(at(m, 1))) % 7), lastOn = (m, w) => { const e = monthEnd(at(m, 1)); return addDays(e, -((dow(e) - w + 7) % 7)); };
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114, easter = at(Math.floor(n / 31), n % 31 + 1);
  const x = at(12, 25), box = at(12, 26), out = [['New Year’s Day', at(1, 1)], ['Good Friday', addDays(easter, -2)], ['Easter Monday', addDays(easter, 1)], ['Early May bank holiday', firstMon(5)], ['Spring bank holiday', lastOn(5, 0)], ['Summer bank holiday', lastOn(8, 0)], ['Christmas Day', x], ['Boxing Day', box]];
  if (dow(at(1, 1)) >= 5) out.push(['New Year bank holiday', firstMon(1)]);
  if (dow(x) >= 5) out.push(['Christmas bank holiday', at(12, 27)]);
  if (dow(box) >= 5) out.push(['Boxing Day bank holiday', at(12, 28)]);
  return out.map(([name, start]) => ({ id: `bank-${start}`, name, type: 'bank', start, end: start })).concat([['Clocks go forward', lastOn(3, 6)], ['Clocks go back', lastOn(10, 6)]].map(([name, start]) => ({ id: `clock-${start}`, name, type: 'clock', start, end: start }))).sort((p, q) => p.start.localeCompare(q.start));
}
/* every date there is, with the ones that come round each year written out for each year */
const allDates = () => once('allDates', () => {
  const y = Number(today().slice(0, 4)), out = [], move = (d, n) => { const [a, m, k] = d.split('-').map(Number); return ymd(new Date(a + n, m - 1, k, 12)); };
  for (const x of S.dates) {
    const from = Number(x.start.slice(0, 4));
    if (!x.yearly) { out.push({ ...x, end: lastOf(x), src: x }); continue; }
    for (let n = Math.max(0, y - 2 - from); from + n <= Math.max(y + 1, from); n++) out.push({ ...x, start: move(x.start, n), end: move(lastOf(x), n), src: x });
  }
  if (S.settings.bank !== 'off') for (const n of [y - 1, y, y + 1]) out.push(...bankDays(n));
  return out.sort((a, b) => a.start.localeCompare(b.start));
});
const mine = x => x.type !== 'bank' && x.type !== 'clock';
const datesOn = d => allDates().filter(x => d >= x.start && d <= x.end);
/* days off that come from a date. Asked for a lot, so it is kept until something is saved */
let safeFor = -1, safeList = {};
function safeDays() {
  if (safeFor === edits) return safeList;
  safeFor = edits; safeList = {};
  if (S.dates.some(x => x.off)) for (const x of allDates()) if (x.off) for (let d = x.start; d <= x.end; d = addDays(d, 1)) safeList[d] = x.name;
  return safeList;
}
/* the days a date is felt on: the run-up, the days themselves and a while after. Terms and birthdays are ordinary days */
const touched = () => once('touched', () => {
  const m = Object.create(null);
  for (const x of allDates()) { if (!mine(x) || ['term', 'birthday'].includes(typeOf(x))) continue; const a = addDays(x.start, -leadOf(x)), b = addDays(x.end, afterOf(x)); if (typeOf(x) === 'other' && a === x.start && b === x.end) continue; for (let d = a; d <= b; d = addDays(d, 1)) if (!m[d] || d >= x.start) m[d] = { x, at: d < x.start ? 'before' : d > x.end ? 'after' : 'during' }; }
  return m;
});
const isTouched = d => touched()[d] ? 'x' : '';
const inHoliday = d => allDates().some(x => mine(x) && typeOf(x) === 'holiday' && d >= x.start && d <= x.end) || (() => { const l = allDates().filter(x => mine(x) && typeOf(x) === 'term'); return l.length > 0 && d >= l[0].start && !l.some(x => d >= x.start && d <= x.end); })();
const nearBig = d => allDates().some(x => mine(x) && leadOf(x) && d <= x.start && d > addDays(x.start, -leadOf(x)));
/* a stretch that is mostly run-up, exams or illness is not a fair one to judge a goal by */
const HARD = ['examp', 'exam', 'deadline', 'ill', 'trip'];
const strain = (a, b) => { const n = Object.create(null); let k = 0; for (let d = a; d <= b; d = addDays(d, 1)) { const y = touched()[d]; if (y && HARD.includes(typeOf(y.x))) { k++; n[y.x.name] = (n[y.x.name] || 0) + 1; } } return { n: k, name: Object.keys(n).sort((p, q) => n[q] - n[p])[0] || '' }; };

/* what is on or close enough to matter, for the line under the date on Today */
function soon(d) {
  const far = x => mine(x) ? Math.max(leadOf(x), ['term', 'birthday', 'other', 'holiday'].includes(typeOf(x)) ? 7 : 14) : 7;
  const l = allDates().filter(x => typeOf(x) !== 'term' || !mine(x) || x.start > d), on = l.filter(x => d >= x.start && d <= x.end).sort((a, b) => mine(b) - mine(a) || dayDiff(a.start, a.end) - dayDiff(b.start, b.end))[0];
  if (on) return on;
  return l.filter(x => x.start > d && dayDiff(d, x.start) <= far(x)).sort((a, b) => a.start.localeCompare(b.start) || mine(b) - mine(a))[0] || null;
}
const whenText = (x, d = today()) => { const n = dayDiff(d, x.start), all = dayDiff(x.start, x.end) + 1; return n > 1 ? `in ${n} days` : n === 1 ? 'tomorrow' : d > x.end ? (dayDiff(x.end, d) === 1 ? 'yesterday' : `${dayDiff(x.end, d)} days ago`) : all > 1 ? `day ${1 - n} of ${all}` : 'today'; };
const soonLine = d => { const x = d === today() && soon(d); return x ? `<button type="button" class="soon" data-act="date" data-id="${esc(x.id)}"><span>${esc(x.name)}</span> ${whenText(x, d)}${x.t1 && d === x.start && x.start === x.end ? `, ${esc(x.t1)}` : ''}</button>` : ''; };
const spanText = x => `${esc(fmtDay(x.start))}${x.end > x.start ? ` to ${esc(fmtDay(x.end))}` : ''}${x.t1 ? `, ${esc(x.t1)}${x.t2 ? ` to ${esc(x.t2)}` : ''}` : ''}`;
const typeName = x => x.type === 'bank' ? 'Bank holiday' : x.type === 'clock' ? 'Clock change' : TYPES[typeOf(x)][0];

/* ---- before, during and after, next to ordinary days: for one date, or for every past one like it ---- */
function around(l) {
  const t = today(), first = firstDay(), days = { before: [], during: [], after: [] }, usual = pastDays(400).filter(d => !isTouched(d) && !inHoliday(d));
  for (const x of l) for (let d = addDays(x.start, -leadOf(x)); d <= addDays(x.end, afterOf(x)) && d <= t; d = addDays(d, 1)) if (d >= first) days[d < x.start ? 'before' : d > x.end ? 'after' : 'during'].push(d);
  const of = l => { const n = l.map(d => S.sleep[d]).filter(Boolean), h = l.filter(d => d < t && filledIn(d)).map(dayShare).filter(y => y != null); return { n: Math.max(n.length, h.length), habits: h.length ? avg(h) : null, asleep: avg(n.map(e => e.asleep)), bed: avg(n.filter(e => e.aBed).map(e => nightMin(e.aBed))) }; };
  return { usual: of(usual), before: of(days.before), during: of(days.during), after: of(days.after) };
}
/* the biggest change from usual, in words */
function aroundSay(r, when) {
  const u = r.usual, out = []; if (u.n < 7) return '';
  for (const [k, w] of [['before', when.before], ['during', when.during], ['after', when.after]]) { const x = r[k]; if (x.n < 3) continue; const s = [], a = x.asleep != null && u.asleep != null ? Math.round(x.asleep - u.asleep) : 0, h = x.habits != null && u.habits != null ? x.habits - u.habits : 0; if (Math.abs(a) >= 10) s.push(`slept ${dur(a, true)} ${a > 0 ? 'more' : 'less'}`); if (Math.abs(h) >= 0.08) s.push(`did ${points(h)} ${h > 0 ? 'more' : 'fewer'} of your habits`); if (s.length) out.push(`${w} you ${s.join(' and ')} than usual.`); }
  return out.join(' ');
}
const aroundTable = r => { const rows = [['Ordinary days', r.usual], ['Before', r.before], ['During', r.during], ['After', r.after]].filter(x => x[1].n); return rows.length < 2 ? '' : lookTable(rows.map(([n, x]) => [esc(n), x.habits == null ? '–' : pct(x.habits), x.asleep == null ? '–' : dur(x.asleep), x.bed == null ? '–' : fromNight(x.bed)]), ['Habits', 'Asleep', 'Bedtime']); };
const lookTable = (rows, heads) => `<div class="look" role="table" style="--n:${heads.length}"><div role="row" class="hd"><span role="columnheader"></span>${heads.map(h => `<span role="columnheader">${h}</span>`).join('')}</div>${rows.map(([n, ...v]) => `<div role="row"><span role="rowheader">${n}</span>${v.map((x, i) => `<span role="cell"${i ? '' : ' class="b"'}>${x}</span>`).join('')}</div>`).join('')}</div>`;

function dateSheet(id) {
  const all = allDates(), t = today(), x = [...all].reverse().find(y => y.id === id && y.start <= t && y.end >= t) || all.find(y => y.id === id && y.end >= t) || all.findLast(y => y.id === id); if (!x) return;
  const own = mine(x), like = all.filter(y => y.start <= t && (own ? mine(y) && typeOf(y) === typeOf(x) : y.type === x.type)), one = x.start <= t ? [x] : like, r = around(one), nights = r.before.n + r.during.n + r.after.n, lead = leadOf(x), after = afterOf(x), past = x.end < t;
  const say = aroundSay(r, x.start <= t ? { before: 'Before it', during: 'During it', after: 'After it' } : { before: 'In the run-up last time', during: 'On the days themselves', after: 'Just after' });
  const clash = own && !past && all.filter(y => y !== x && mine(y) && y.start <= x.end && y.end >= x.start && typeOf(y) !== 'term');
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">${typeName(x)}</h3>${own ? '<button type="button" class="btn sm" data-edit>Edit</button>' : '<span></span>'}</header>
    <div class="sheet-body"><p class="night-of">${esc(x.name)}<small>${spanText(x)}</small></p>
      <div class="group list">${li(past ? 'It was' : x.start <= t ? 'Now' : 'Coming up', x.yearly ? 'comes round every year' : '', `${whenText(x)[0].toUpperCase()}${whenText(x).slice(1)}`)}${lead ? li('Run-up', `from ${esc(fmtDay(addDays(x.start, -lead)))}`, plural(lead, 'day')) : ''}${after ? li('Getting back to normal', `until ${esc(fmtDay(addDays(x.end, after)))}`, plural(after, 'day')) : ''}${x.off ? li('Days off', 'nothing counts as missed', 'Yes') : ''}${clash?.length ? li('At the same time', '', esc(clash.map(y => y.name).join(', '))) : ''}</div>
      ${x.type === 'clock' ? `<p class="hint">${/forward/.test(x.name) ? 'The night is an hour shorter. Going to bed 15 minutes earlier for a few nights before makes it easier.' : 'The night is an hour longer. Keeping your usual bedtime makes the most of it.'}</p>` : ''}
      ${nights >= 3 && aroundTable(r) ? `<div class="group"><div class="gt">${x.start <= t ? 'How it changes things' : `From ${plural(like.length, 'earlier one', )}`}</div>${aroundTable(r)}</div>${say ? `<p class="hint">${say}</p>` : ''}` : own ? `<p class="hint">${past ? 'Too few days were logged around it to compare.' : 'Your habits, sleep and bedtime before, during and after it will show here.'}</p>` : ''}
      ${x.note ? `<p class="hint">${esc(x.note)}</p>` : ''}
      ${lead || after ? '<p class="hint">The days it affects are only compared with each other, and goals are not judged by them.</p>' : ''}</div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    if (own) root.querySelector('[data-edit]').onclick = () => dateForm(id);
  });
}
const EITHER = [[0, 'Not at all'], [1, '1 day'], [2, '2 days'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [21, '3 weeks'], [28, '4 weeks'], [42, '6 weeks']];
function dateForm(id, last) {
  const x = S.dates.find(y => y.id === id), type = x ? typeOf(x) : last?.type || 'exam', from = x?.start || last?.start || today(), sel = (name, v) => `<select class="input" name="${name}">${(EITHER.some(e => e[0] === v) ? EITHER : [...EITHER, [v, plural(v, 'day')]].sort((a, b) => a[0] - b[0])).map(([n, l]) => `<option value="${n}" ${n === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const yes = (name, on, label, sub) => `<label class="set-row"><span class="l">${label}<small>${sub}</small></span><input type="checkbox" class="switch" name="${name}" ${on ? 'checked' : ''}></label>`;
  openSheet(`<form id="dform" autocomplete="off"><header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${x ? 'Edit date' : 'Add a date'}</h3><button class="btn primary" type="submit">Save</button></header>
    <div class="sheet-body"><label class="field"><span class="fl">What kind of date</span><select class="input" name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label class="field"><span class="fl">Name</span><input type="text" name="name" maxlength="40" placeholder="${TYPES[type][4]}" value="${esc(x?.name || '')}"></label>
      <div class="grid2" style="margin-bottom:12px"><label class="field"><span class="fl">First day</span><input type="date" name="start" value="${from}" required></label><label class="field"><span class="fl">Last day</span><input type="date" name="end" value="${x ? lastOf(x) : from}" min="${from}" required></label></div>
      <div class="group"><div class="gt">How long does it affect you?</div><div class="grid2"><label class="field"><span class="fl">Before</span>${sel('lead', x ? leadOf(x) : TYPES[type][1])}</label><label class="field"><span class="fl">After</span>${sel('after', x ? afterOf(x) : TYPES[type][2])}</label></div></div>
      <details class="group list" ${x && (x.t1 || x.note || x.yearly || x.off) ? 'open' : ''}><summary class="set-row"><span class="l">More<small>times, every year, days off, a note</small></span><span class="chev">${ICON.right}</span></summary>
        <div class="grid2 in"><label class="field"><span class="fl">Starts at</span><input type="time" name="t1" value="${x?.t1 || ''}"></label><label class="field"><span class="fl">Ends at</span><input type="time" name="t2" value="${x?.t2 || ''}"></label></div>
        ${yes('yearly', x?.yearly, 'Every year', 'comes back on the same date')}${yes('off', x?.off, 'Count as days off', 'nothing is missed and streaks carry on')}
        <label class="field in"><span class="fl">Note</span><textarea name="note" maxlength="200">${esc(x?.note || '')}</textarea></label></details>
      ${x ? '<button type="button" class="btn block danger" data-del>Delete this date</button>' : '<button type="submit" class="btn block" data-more>Save and add another</button>'}</div></form>`, root => {
    const f = $('#dform', root), end = msg => { save(); closeSheet(); render(); toast(msg); }; let set = !!x, open = !!x && lastOf(x) !== x.start;
    f.addEventListener('change', ev => {
      const n = ev.target.name;
      if (n === 'lead' || n === 'after') set = true;
      if (n === 'end') open = true;
      if (n === 'type') { const T = TYPES[f.type.value]; f.name.placeholder = T[4]; if (!set) { f.lead.value = T[1]; f.after.value = T[2]; } if (!x) f.yearly.checked = f.type.value === 'birthday'; }
      if (n === 'start') { f.end.min = f.start.value; if (!open || f.end.value < f.start.value) f.end.value = f.start.value; }
    });
    f.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) closeSheet(); if (ev.target.closest('[data-del]') && confirm('Delete this date?')) { S.dates = S.dates.filter(y => y !== x); end('Date deleted'); } });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const type = f.type.value, v = { name: f.name.value.trim() || TYPES[type][0], type, kind: type === 'holiday' ? 'holiday' : 'big', start: f.start.value, end: f.end.value, lead: +f.lead.value, after: +f.after.value, yearly: f.yearly.checked, off: f.off.checked, t1: f.t1.value, t2: f.t2.value, note: f.note.value.trim() };
      if (!v.start || !v.end || v.end < v.start) return toast('The last day is before the first');
      if (dayDiff(v.start, v.end) > 400) return toast('That is longer than a year');
      if (x) Object.assign(x, v); else S.dates.push({ id: uid(), ...v });
      if (ev.submitter?.dataset.more != null) { save(); render(); dateForm(null, v); toast(`${v.name} added`); } else end('Saved');
    });
  });
}
const dateRow = x => `<button type="button" class="set-row" data-act="date" data-id="${esc(x.id)}"><span class="l grow">${esc(x.name)}<small>${spanText(x)}</small></span><b class="val soft">${whenText(x)}</b><span class="chev">${ICON.right}</span></button>`;
function dateLists() {
  const t = today(), all = allDates(), next = all.filter(x => x.end >= t && dayDiff(t, x.start) <= 370), seen = new Set();
  return { next: next.filter(x => mine(x) && !seen.has(x.id) && seen.add(x.id)), bank: next.filter(x => !mine(x)), past: all.filter(x => x.end < t && mine(x)).reverse() };
}
const ADD_DATE = '<button type="button" class="btn sm" data-act="date">Add</button>';
/* the next few in Insights, and all of them in a sheet */
function datesCard() {
  const { next, bank, past } = dateLists(), l = [...next, ...bank.slice(0, 1)].sort((a, b) => a.start.localeCompare(b.start));
  return `<section class="glass card flush">${cardTop('Dates', ADD_DATE, 'ddates', 'Exams, holidays, trips and anything else that changes your days. Tap one to see your habits and sleep before, during and after it.')}${l.slice(0, 4).map(dateRow).join('')}${past.length ? foldRow('dpast', 'Past', past.length) + (V.open.dpast ? past.map(dateRow).join('') : '') : ''}${l.length > 4 ? `<button type="button" class="set-row more" data-act="dates">Show all ${next.length + bank.length}</button>` : ''}${l.length || past.length ? '' : foot('Add exams, holidays or trips to see how they change your habits and sleep.')}</section>`;
}
function datesSheet() {
  const { next, bank, past } = dateLists(), list = (t, l) => l.length ? `<div class="group list"><div class="gt">${t}</div>${l.map(dateRow).join('')}</div>` : '';
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Dates</h3><button type="button" class="btn primary" data-add>Add</button></header>
    <div class="sheet-body">${next.length ? '' : '<p class="hint" style="margin:0 4px 12px">Add your exam period, holidays, trips, deadlines or term dates. You choose how long before and after each one affects you, and the app allows for it.</p>'}${list('Coming up', next)}${list('Bank holidays', bank.slice(0, 10))}${list('Past', past)}</div>`, root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('[data-add]').onclick = () => dateForm();
    $$('[data-id]', root).forEach(b => b.onclick = () => dateSheet(b.dataset.id));
  });
}

/* ================= what the kinds of day show ================= */
/* the last SPAN days with a kind picked; `top` is every kind on six of them or more */
const kindGrid = () => once('kindGrid', () => {
  const g = grid(), at = g.days.map((d, i) => i).filter(i => kindsOf(g.days[i]).length), n = {};
  for (const i of at) for (const k of kindsOf(g.days[i])) n[k] = (n[k] || 0) + 1;
  return { at, n, top: Object.keys(n).filter(k => n[k] >= 6).sort((a, b) => n[b] - n[a]), has: (i, k) => kindsOf(g.days[i]).includes(k) };
});
/* how far a of n is above b of m, in standard errors with half a day taken off. Several things are tried at once in the cards
   below, so each asks for about 2.6 or more: on random days they then stay almost empty */
const above = (a, n, b, m) => { const p = (a + b) / (n + m), se = Math.sqrt(p * (1 - p) * (1 / n + 1 / m)); return n && m && se ? (a / n - b / m - (1 / n + 1 / m) / 2) / se : 0; };
const PICK_KINDS = 'Needs the same kind of day picked 6 times';

/* ---- topics on each kind of day against the other days ---- */
const kindTopics = () => once('kindTopics', () => {
  const g = grid(), m = kindGrid(), sets = [];
  for (const k of m.top) for (const x of topics()) if (x.t !== k) sets.push({ k, x, l: m.at.filter(i => x.v[i] != null).map(i => ({ on: m.has(i, k), y: x.v[i], k: g.k[i] })) });
  const tried = sets.filter(s => enoughOf(s.l));
  return { compared: tried.length, found: strongest(tried.map(s => ({ ...s, c: compare(s.l, { many: MANY, share: true }) })).filter(s => s.c?.clear)) };
});
/* the average for each topic on each of the kinds used most, for the table of bars */
const kindHeat = () => once('kindHeat', () => { const m = kindGrid(), ks = m.top.slice(0, 5); return { ks, rows: topics().map(x => ({ t: x.t, days: ks.map(k => { const l = m.at.filter(i => m.has(i, k) && x.v[i] != null); return l.length >= 3 ? avg(l.map(i => x.v[i])) : null; }) })).filter(r => r.days.some(p => p != null)) }; });

/* ---- the habit that goes first on each kind of day ---- */
const missedFirst = () => once('missedFirst', () => {
  const m = kindGrid(), rows = buildRows().filter(r => !isFlex(r.h) && !r.h.maybe);
  return m.top.map(k => ({ k, r: rows.map(r => { const l = m.at.filter(i => r.v[i] != null), on = l.filter(i => m.has(i, k)), off = l.filter(i => !m.has(i, k)), miss = q => q.filter(i => !r.v[i]).length; return { h: r.h, n: on.length, m: miss(on), p: miss(on) / on.length, usual: off.length ? miss(off) / off.length : 0, off: off.length, z: above(miss(on), on.length, miss(off), off.length) }; }).filter(x => x.n >= 5 && x.off >= 5 && x.p >= 0.3 && x.p >= x.usual + 0.15 && x.z >= 2.7).sort((a, b) => b.p - b.usual - (a.p - a.usual))[0] || null }));
});

/* ---- each of the last seven days next to others of the same kind ---- */
const likeThat = () => once('likeThat', () => {
  const t = today(), g = grid(), m = kindGrid(), share = m.at.map(i => ({ d: g.days[i], y: dayShare(g.days[i]) })).filter(x => x.y != null);
  return [1, 2, 3, 4, 5, 6, 7].map(n => addDays(t, -n)).map(d => { const k = mainOf(d) || kindsOf(d).find(x => m.top.includes(x)), y = dayShare(d); if (!k || y == null) return null; const l = share.filter(x => x.d !== d && kindsOf(x.d).includes(k)); return l.length >= 5 ? { d, k, y, usual: avg(l.map(x => x.y)), n: l.length } : null; }).filter(Boolean);
});

/* ---- kinds of day and topics that have not come up for much longer than usual ---- */
const GOOD_FOR = ['Friends', 'Family', 'Socialising', 'Time alone', 'Time for me', 'Exercise', 'Creative', 'Outdoors', 'Rest day'];
const leftOut = () => once('leftOut', () => {
  const g = grid(), m = kindGrid(), t = today(), filled = m.at.filter(i => i >= SPAN - 30).length, out = [];
  if (filled >= 14) for (const k of [...GOOD_FOR, ...ownKinds()]) {
    const l = m.at.filter(i => m.has(i, k)); if (l.length < 4 || kindsOf(t).includes(k)) continue;
    const gaps = l.slice(1).map((i, j) => i - l[j]).sort((a, b) => a - b), usual = middle(gaps), now = SPAN - l.at(-1);
    if (now >= Math.max(7, 2 * usual + 1)) out.push({ name: k, now, usual });
  }
  for (const x of topicGaps()) if (x.quiet && !out.some(y => y.name === x.t)) out.push({ name: x.t, now: x.now, usual: x.usual, topic: true });
  return { filled, list: out.sort((a, b) => b.now / b.usual - a.now / a.usual), quiet: g.days.length };
});

/* ================= what looking back shows ================= */
const backDays = () => once('backDays', () => { const t = today(); return Object.keys(S.days).filter(d => d > addDays(t, -SPAN) && d <= t && ['better', 'missed', 'well'].some(k => S.days[d][k])).sort(); });
const wordsOn = d => dayOf(d).better || [];
const commonWords = () => once('commonWords', () => {
  const t = today(), l = backDays(), now = l.filter(d => d > addDays(t, -30)), was = l.filter(d => d <= addDays(t, -30) && d > addDays(t, -60)), count = key => { const a = countWords(key, addDays(t, -29), t), b = countWords(key, addDays(t, -59), addDays(t, -30)); return Object.keys(a).map(w => ({ w, a: a[w], b: b[w] || 0 })).sort((x, y) => y.a - x.a); };
  return { now: now.length, was: was.length, better: count('better'), missed: count('missed'), well: count('well') };
});
/* ---- the word that comes up most on the days a topic was missed ---- */
const whyMissed = () => once('whyMissed', () => {
  const g = grid(), i = Object.fromEntries(g.days.map((d, j) => [d, j])), l = backDays().filter(d => i[d] != null);
  return topics().map(x => {
    const miss = l.filter(d => x.v[i[d]] != null && x.v[i[d]] < 0.5), rest = l.filter(d => x.v[i[d]] >= 0.5); if (miss.length < 4) return null;
    const n = Object.create(null); for (const d of miss) for (const w of wordsOn(d)) n[w] = (n[w] || 0) + 1;
    /* a word that is on every day says nothing about this topic, so it has to come up more often than when it was done */
    const top = Object.keys(n).map(w => ({ w, n: n[w], up: above(n[w], miss.length, rest.filter(d => wordsOn(d).includes(w)).length, rest.length) })).filter(y => y.n >= 3 && y.up >= 2.6).sort((a, b) => b.n - a.n || b.up - a.up)[0];
    return { t: x.t, n: miss.length, top };
  }).filter(Boolean);
});
/* ---- the word that stands out on each kind of day ---- */
const wrongOn = () => once('wrongOn', () => {
  const l = backDays().filter(d => kindsOf(d).length), n = {}; for (const d of l) for (const k of kindsOf(d)) n[k] = (n[k] || 0) + 1;
  return Object.keys(n).filter(k => n[k] >= 4).sort((a, b) => n[b] - n[a]).map(k => { const on = l.filter(d => kindsOf(d).includes(k)), off = l.filter(d => !kindsOf(d).includes(k)), c = {}; for (const d of on) for (const w of wordsOn(d)) c[w] = (c[w] || 0) + 1; const top = Object.keys(c).map(w => ({ w, n: c[w], up: above(c[w], on.length, off.filter(d => wordsOn(d).includes(w)).length, off.length) })).filter(x => x.n >= 3 && x.up >= 2.6).sort((a, b) => b.n - a.n || b.up - a.up)[0]; return { k, n: on.length, top }; }).filter(x => x.top);
});
/* ---- whether the day went to its main focus ---- */
const wentTo = () => once('wentTo', () => {
  const t = today(), l = Object.keys(S.days).filter(d => d > addDays(t, -SPAN) && S.days[d].went && mainOf(d)), put = q => ({ n: q.length, yes: q.filter(d => S.days[d].went === 'yes').length, part: q.filter(d => S.days[d].went === 'part').length }), n = Object.create(null);
  for (const d of l) (n[mainOf(d)] ||= []).push(d);
  return { ...put(l), rows: Object.entries(n).filter(([, q]) => q.length >= 3).map(([k, q]) => ({ k, ...put(q) })).sort((a, b) => b.n - a.n), c: compare(l.filter(d => d < t && dayShare(d) != null).map(d => ({ on: S.days[d].went === 'yes', y: dayShare(d), k: `${weekendDay(d)}` })), { share: true, least: 0.08 }) };
});
/* ---- what the days with a word have in common, when it is much rarer on the others ---- */
const behindWords = () => once('behindWords', () => {
  const l = backDays(), due = d => builds().filter(h => active(h, d) && !isFlex(h) && scheduled(h, d)).length, many = Math.max(3, Math.round(avg(l.map(due)) || 0) + 1), short = nightKinds().short.test, late = nightKinds().late.test, m = kindGrid();
  const what = [[`days with ${many} or more due`, d => due(d) >= many], ['after a short night', d => S.sleep[d] ? !!short(S.sleep[d]) : null], ['after a late bedtime', d => S.sleep[d] ? !!late(S.sleep[d]) : null], ['weekends', d => dow(d) >= 5], ['near an exam or a deadline', d => !!touched()[d] && ['examp', 'exam', 'deadline'].includes(typeOf(touched()[d].x))], ...m.top.map(k => [`${k} picked`, d => kindsOf(d).length ? kindsOf(d).includes(k) : null, k])];
  const n = Object.create(null); for (const d of l) for (const w of wordsOn(d)) n[w] = (n[w] || 0) + 1;
  return Object.keys(n).filter(w => n[w] >= 4).sort((a, b) => n[b] - n[a]).map(w => {
    const best = what.map(([say, f]) => { const on = l.filter(d => wordsOn(d).includes(w)).map(f).filter(x => x != null), off = l.filter(d => !wordsOn(d).includes(w)).map(f).filter(x => x != null), a = on.filter(Boolean).length; return { say, n: a, of: on.length, up: above(a, on.length, off.filter(Boolean).length, off.length) }; }).filter(x => x.of >= 4 && x.n / x.of >= 0.5 && x.up >= 2.8).sort((a, b) => b.up - a.up)[0];
    return { w, days: n[w], best };
  }).filter(x => x.best).slice(0, 4);
});
/* ---- habits, the night after and bedtime for each kind of day ---- */
const kindLooks = () => once('kindLooks', () => { const g = grid(), m = kindGrid(); return m.top.slice(0, 7).map(k => { const l = m.at.filter(i => m.has(i, k)).map(i => g.days[i]), n = l.map(d => S.sleep[addDays(d, 1)]).filter(Boolean); return { k, n: l.length, p: avg(l.map(dayShare)), asleep: n.length >= 3 ? avg(n.map(e => e.asleep)) : null, bed: n.filter(e => e.aBed).length >= 3 ? avg(n.filter(e => e.aBed).map(e => nightMin(e.aBed))) : null }; }); });
/* ---- the night and the day after each amount of alcohol ---- */
const drinkStats = () => once('drinks', () => {
  const l = Object.keys(S.days).filter(d => S.days[d].alc != null && d < today()); if (!l.length) return null;
  return { n: l.length, rows: DRINK.map((name, i) => { const q = l.filter(d => S.days[d].alc === i), e = q.map(d => S.sleep[addDays(d, 1)]).filter(Boolean); return { name, n: q.length, asleep: avg(e.map(x => x.asleep)), bed: avg(e.filter(x => x.aBed).map(x => nightMin(x.aBed))), next: avg(q.map(d => addDays(d, 1)).filter(d => d < today()).map(dayShare)) }; }).filter(x => x.n) };
});

/* ================= cards ================= */
const kdotI = k => gdot(kindColour(k));
const KIND_CARDS = [
  () => { const l = kindLooks(), title = 'What each kind of day looks like'; return l.length ? card(title, 'klook', 'Averages over four months: the habits done that day, then the hours asleep and the bedtime that night. A day with two kinds counts in both.', lookTable(l.map(x => [`${kdotI(x.k)}${esc(x.k)}`, x.p == null ? '–' : pct(x.p), x.asleep == null ? '–' : dur(x.asleep), x.bed == null ? '–' : fromNight(x.bed)]), ['Habits', 'Asleep', 'Bedtime'])) : { title, wait: PICK_KINDS }; },
  () => { const r = kindTopics(), title = 'Which topics suit which day'; return r.found.length ? card(title, 'kfit', `Topics that go clearly better or worse on one kind of day than on your other days. ${KIND}`, capped('kfits', r.found.map(({ k, x, c }) => `<div class="set-row">${tdot(x.t)}<span class="l grow">${esc(x.t)}<small>${esc(k)}: ${pct(even(c)[0])}, other days ${pct(even(c)[1])}</small></span><b class="val ${c.d > 0 ? 'ok-t' : 'late-t'}">${points(c.d)}<small>${c.d > 0 ? 'better' : 'worse'}</small></b></div>`))) : { title, wait: r.compared ? 'No topic clearly prefers one yet' : PICK_KINDS }; },
  () => { const l = missedFirst(), title = 'What gets missed first', some = l.filter(x => x.r); return some.length ? card(title, 'kmiss', 'The habit that is missed much more on each kind of day than on your other days.', some.map(({ k, r }) => `<button type="button" class="set-row" data-act="info" data-id="${r.h.id}">${kdotI(k)}<span class="l grow">${esc(r.h.name)}<small>${esc(k)}: missed ${r.m} of ${r.n}</small></span><span class="meter" style="--c:var(--bad)" aria-hidden="true"><i style="width:${pct(r.p)}"></i></span><b class="val num">${pct(r.p)}</b></button>`).join('') + foot(some.length < l.length ? `Nothing in particular: ${names(l.filter(x => !x.r).map(x => x.k))}.` : '')) : { title, wait: l.length ? 'Nothing in particular goes first' : PICK_KINDS }; },
  () => { const l = likeThat(), title = 'Good for a day like that'; return l.length ? card(title, 'klike', 'Each of your last seven days next to the average for its kind, so a busy day is not judged like a quiet one.', l.map(x => { const d = x.y - x.usual; return li(esc(relDay(x.d)), `${esc(x.k)}, usually ${pct(x.usual)}`, `${pct(x.y)}<small>${Math.abs(d) < 0.08 ? 'as usual' : d > 0 ? 'good for one' : 'below usual'}</small>`, d >= 0.08 ? 'ok-t' : ''); }).join('')) : { title, wait: 'Needs a kind of day picked this week and 5 like it' }; },
  () => { const x = leftOut(), title = 'What has been left out'; return x.list.length ? card(title, 'kleft', 'Kinds of day and topics that have not come up for much longer than usual.', capped('klefts', x.list.map(y => li(esc(y.name), `usually every ${y.usual === 1 ? 'day' : `${y.usual} days`}`, plural(y.now, 'day'))))) : { title, wait: x.filled >= 14 ? 'Nothing has been left out' : `Needs 14 days with a kind picked this month, ${x.filled} so far` }; },
];
const NO_BACK = 'Needs a few days under How did it go?';
const BACK_CARDS = [
  () => { const x = commonWords(), title = 'What comes up most', rows = (l, n) => l.slice(0, n).filter(y => y.a > 1).map(y => li(esc(y.w), x.was >= 10 ? `${plural(y.b, 'day')} the month before` : '', plural(y.a, 'day'))).join(''), b = rows(x.better, 4), w = rows(x.well, 3), m = rows(x.missed, 2); return x.now >= 7 && (b || w) ? card(title, 'bmost', `From the ${x.now} days you looked back on in the last 30.`, (b ? `<h3 class="sub">Got in the way</h3>${b}` : '') + (m ? `<h3 class="sub">Missed</h3>${m}` : '') + (w ? `<h3 class="sub">Went well</h3>${w}` : '')) : { title, wait: `Needs 7 days looked back on this month, ${x.now} so far` }; },
  () => { const l = behindWords(), title = 'What sits behind it'; return l.length ? card(title, 'bbehind', `What the days with each word have in common, when it is much rarer on your other days. ${KIND}`, l.map(({ w, best }) => `<div class="behind"><div class="top"><span>${esc(w)}<small>${best.of - best.n ? 'mostly ' : ''}${esc(best.say)}</small></span><b>${best.n} of ${best.of}</b></div><div class="segm" aria-hidden="true">${Array.from({ length: Math.min(best.of, 20) }, (_, i) => `<i class="${i < Math.round(best.n / best.of * Math.min(best.of, 20)) ? 'on' : ''}"></i>`).join('')}</div></div>`).join('')) : { title, wait: backDays().length ? 'Nothing clear yet' : NO_BACK }; },
  () => { const l = whyMissed().filter(x => x.top), title = 'Why each topic is missed'; return l.length ? card(title, 'bwhy', 'The word that comes up most on days when a topic was missed, and more often than on days when it was done.', l.map(x => `<button type="button" class="set-row" data-act="topic" data-t="${esc(x.t)}">${tdot(x.t)}<span class="l grow">${esc(x.t)}<small>${esc(x.top.w)}</small></span><b class="val">${x.top.n} of ${x.n}</b></button>`).join('')) : { title, wait: whyMissed().length ? 'No word stands out for any topic' : 'Needs a topic missed on 4 days you looked back on' }; },
  () => { const l = wrongOn(), title = 'What goes wrong on which day'; return l.length ? card(title, 'bwrong', 'The word that comes up more on each kind of day than on your other days.', l.map(x => `<div class="set-row">${kdotI(x.k)}<span class="l grow">${esc(x.k)}<small>${esc(x.top.w)}</small></span><b class="val">${x.top.n} of ${x.n}</b></div>`).join('')) : { title, wait: 'Needs the same kind of day looked back on 4 times' }; },
  () => { const x = wentTo(), title = 'Did the day go to its focus?'; return x.n >= 7 ? card(title, 'bwent', 'From your answers when looking back. Partly counts on its own.', li('Yes', `partly on ${x.part}, no on ${x.n - x.yes - x.part}`, `${x.yes} of ${x.n}`) + x.rows.slice(0, 5).map(y => li(`${kdotI(y.k)} ${esc(y.k)}`, '', `${y.yes} of ${y.n}`)).join('') + foot(x.c?.clear ? `You do ${points(x.c.d)} ${x.c.d > 0 ? 'more' : 'less'} of your habits when it does. ${x.c.sure}.` : '')) : { title, wait: `Needs 7 answers, ${x.n} so far` }; },
];
/* folded away, and only there once the question has been answered */
function drinkCard() {
  const x = drinkStats(); if (!x) return '';
  return `<section class="glass card flush">${foldRow('gdrink', 'Alcohol and sleep', '')}${!V.open.gdrink ? '' : x.n < 6 ? foot(`Shows after 6 answers, ${x.n} so far.`) : lookTable(x.rows.map(y => [`${y.name}<small>${plural(y.n, 'evening')}</small>`, y.asleep == null ? '–' : dur(y.asleep), y.bed == null ? '–' : fromNight(y.bed), y.next == null ? '–' : pct(y.next)]), ['Asleep', 'Bedtime', 'Next day']) + foot(`Averages for the night, and the habits done the day after. ${KIND}`)}</section>`;
}
