'use strict';
/* The welcome page: good morning, afternoon or evening over the theme in use, with one thing to do. It shows when the app is
   opened, and again after two hours away. Settings > Welcome page switches it off. */
const HELLO = { on: false, i: 0, day: '', key: '', did: new Set(), left: 0, turn: 0 };
const AWAY = 2 * 60 * 60 * 1000;

/* small things that are not on any list. [what, why], by part of the day; the first list fits any time */
const SMALL = {
  any: [['Drink a glass of water', 'Fill it up again while you are there.'], ['Stretch for two minutes', 'Neck, shoulders, then back.'], ['Message someone you miss', 'One line is plenty.'], ['Tidy one surface', 'Just the one.'], ['Take five slow breaths', 'In for four, out for six.'], ['Put on a song you love', 'Do nothing else until it ends.'], ['Write down one good thing', 'However small it is.'], ['Do the job you keep putting off', 'Only the first five minutes of it.'], ['Tell someone thank you', 'Say what it was for.'], ['Look out of the window', 'Find something you have not noticed before.']],
  am: [['Open the curtains', 'Daylight early helps you sleep tonight.'], ['Make your bed', 'One thing done already.'], ['Pick the one thing that matters today', 'The rest can fit around it.'], ['Eat something before you start', 'Even if it is only toast.'], ['Leave your phone for ten minutes', 'Let the morning be quiet.']],
  pm: [['Step outside for five minutes', 'Any weather counts.'], ['Take the long way round', 'A few more steps, and a change of view.'], ['Look away from the screen', 'Rest your eyes on something far off.'], ['Have a piece of fruit', 'Before anything from a packet.'], ['Clear three things off your list', 'Start with the quickest.']],
  eve: [['Put your phone down for the night', 'Leave it charging in another room if you can.'], ['Get tomorrow’s things ready', 'Clothes, bag, keys.'], ['Read a few pages', 'Paper is easier on your eyes.'], ['Turn the big light off', 'Softer light helps you wind down.'], ['Think of the best part of today', 'Keep hold of that one.']],
};

/* what there is to do now, most useful first. Each is { id, t: title, s: why, b: button, go } or has picks: [[label, fn, pressed]] */
function helloAsks() {
  const t = today(), hour = new Date().getHours(), part = partNow(), late = hour < 4 || hour >= 22, mainly = [], x = dayOf(t);
  if (!S.habits.length) mainly.push({ id: 'first', t: 'Add your first habit', s: 'Something you want to do more often, or less.', b: 'Add a habit', go: () => habitSheet() });
  if (part !== 'eve') {
    if (!S.sleep[t] && Object.keys(S.sleep).length) mainly.push({ id: 'sleep', t: 'How did you sleep?', s: 'Log last night while you still remember it.', b: 'Log last night', go: () => sleepSheet(t) });
    if (S.habits.length && !kindsOf(t).length) {
      const usual = usualKinds(t), l = [...new Set([...usual, ...wordList('k', ['Study day', 'Rest day', 'Busy'])])].slice(0, 3);
      mainly.push({ id: 'kind', t: 'What kind of day is it?', s: usual.length ? `Usually ${usual[0]} on a ${DOW_LONG[dow(t)]}.` : 'Pick the one that fits best.', picks: [...l.map(k => [k, () => setKind(t, k)]), ['More', () => focusSheet(t)]] });
    }
  }
  /* habits due and not done. One set for a later part of the day waits for it */
  const parts = S.settings.parts === 'on', order = Object.keys(PARTS), can = h => !parts || !h.part || order.indexOf(h.part) <= order.indexOf(part);
  const due = isOff(t) || hour < 4 ? [] : builds().filter(h => active(h, t) && standing(h, t).group === 'due'), left = due.filter(h => !isDone(h, t)), done = sum(due.map(h => amount(h, t)));
  const need = judge(t, true)?.need ?? 0, rank = h => (parts && h.part === part ? 4 : 0) + (focusNote(h, t) ? 2 : 0) + (isFlex(h) ? 0 : 1) + Math.min(streak(h), 99) / 100;
  const habits = left.filter(can).sort((a, b) => rank(b) - rank(a)).map(h => {
    const n = streak(h), focus = focusNote(h, t), id = 'h' + h.id, why = need === 1 && !isHalf(h, t) && !measuredOn(h, t) ? 'This one makes it a good day.' : slips()[h.id] ? `${slips()[h.id]}, so give it a go now.` : focus ? `${focus}.` : isFlex(h) ? `${streakLen2(h)}.` : n > 1 ? `${streakLen(h, n)} so far.` : h.topic ? `${h.topic}, ${describe(h).toLowerCase()}.` : `${describe(h)}.`;
    if (countedOn(h, t)) return { id, t: h.name, s: `${tallyOn(h, t)} of ${countOf(h, t)}${h.unit ? ` ${h.unit}` : ''} so far.`, b: 'Add 1', go: () => putTally(h, t, tallyOn(h, t) + 1), more: ['Other number', () => tallySheet(h.id, t)] };
    if (!timedOn(h, t)) return { id, t: h.name, s: why, b: 'Tick it off', go: () => { setAmount(h, t, 1); } };
    return { id: id + minsOn(h, t), t: `15 minutes of ${h.name}`, s: `${timeFig(h, t).say}.`, b: 'Add 15 min', go: () => putMins(h, t, [...(S.mins[t]?.[h.id] || []), { id: uid(), m: 15 }]), more: ['Other time', () => timeSheet(h.id, t)] };
  });
  const back = [];
  if (part === 'eve' && hour >= 4 && S.habits.length) {
    const main = mainOf(t);
    if (main && !x.went) back.push({ id: 'went', t: 'Did today go to plan?', s: `You had it down as ${main}.`, picks: [['Yes', 'yes'], ['Partly', 'part'], ['No', 'no']].map(([l, v]) => [l, () => { setDay(t, { went: v }); save(); }]) });
    else if (!x.better && !x.well) back.push({ id: 'back', t: 'How did today go?', s: 'A few taps, and you can look back on it later.', b: 'Look back', go: () => backSheet(t) });
    for (const h of reduces().filter(h => active(h, t) && did(h, t) == null).slice(0, 2)) back.push({ id: 'c' + h.id, t: h.name, s: 'Did you do this today?', picks: [['Didn’t', () => setDid(h, t, 0)], ['Did it', () => setDid(h, t, 1)]] });
  }
  const y = askBack(); if (y && y !== t) back.push({ id: 'back-y', t: 'How did yesterday go?', s: 'A few taps while you still remember it.', b: 'Look back', go: () => backSheet(y) });
  const night = [];
  if (part === 'eve' && Object.keys(S.sleep).length && !S.plans[tonight()]) night.push({ id: 'plan', t: 'When do you want to be asleep?', s: `Your usual goal is ${S.settings.goalBed}.`, b: 'Plan tonight', go: () => planSheet() });
  mainly.push(...(late ? [...night, ...back, ...habits] : part === 'eve' ? [...back.slice(0, 1), ...habits.slice(0, 2), ...back.slice(1), ...night, ...habits.slice(2)] : [...habits.slice(0, 1), ...back, ...habits.slice(1)]));
  /* a different few each day, one after every two from the lists above */
  const seed = [...`${t}${part}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7), mix = l => l.map((v, i) => [((seed ^ (i * 2654435761)) >>> 0) % 9973, v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const own = mix(SMALL[part]), any = late ? [] : mix(SMALL.any), small = own.flatMap((v, i) => any[i] ? [v, any[i]] : [v]).concat(any.slice(own.length)).map(([a, b]) => ({ id: 's' + a, t: a, s: b, b: 'Done', go: () => {} }));
  const out = []; while (mainly.length || small.length) { out.push(...mainly.splice(0, 2)); if (small.length) out.push(small.shift()); }
  return out.filter(a => !HELLO.did.has(a.id));
}
const streakLen2 = h => { const s = standing(h, today()); return `${halves(s.got)} of ${s.need} this ${h.freq.type === 'monthly' ? 'month' : 'week'}`; };
const setKind = (d, k) => { setDay(d, { k: [k] }); save(); };

/* the line under the greeting */
function helloLine() {
  const t = today(), part = partNow(), e = S.sleep[t], n = soon(t), due = builds().filter(h => active(h, t) && standing(h, t).group === 'due'), done = sum(due.map(h => amount(h, t))), share = due.length ? done / due.length : null, out = [];
  if (!S.habits.length) return 'A quiet place to keep track of your days.';
  if (part === 'am' && e?.asleep) out.push(`You slept ${dur(e.asleep, true)}.`);
  const off = S.off[t] || safeDays()[t];
  if (off) out.push('A day off, so nothing counts as missed.');
  else if (!due.length) out.push('Nothing is due today.');
  else if (done === due.length) out.push(`All ${due.length} done.`);
  else if (!done) out.push(`${due.length} ${due.length === 1 ? 'thing is' : 'things are'} due today.`);
  else out.push(`${halves(done)} of ${due.length} done${judge(t, true)?.good ? ', a good day already' : ''}.`);
  if (out.length < 2 && n) out.push(`${n.name} ${n.start > t ? 'is ' : ''}${whenText(n)}.`);
  return out.join(' ');
}

/* drawn again after anything changes, since render() calls it. The buttons keep their place, so a tap does not lose focus */
function drawHello() {
  const el = $('#hello'); if (!HELLO.on) return;
  const t = today(); if (HELLO.day !== t) { HELLO.day = t; HELLO.did.clear(); HELLO.i = 0; }
  const asks = helloAsks(), a = HELLO.ask = asks.length ? asks[HELLO.i % asks.length] : null, day = judge(t, true), share = day?.share || 0;
  const greet = `Good ${{ am: 'morning', pm: 'afternoon', eve: 'evening' }[partNow()]}`, more = asks.length > 1 ? '<button type="button" class="btn plain" data-hello="else">Something else</button>' : '';
  const next = document.createElement('section');
  /* some themes have a scene of their own here (scenes.js), drawn once and left alone after that */
  const pal = S.settings.palette, night = document.documentElement.dataset.theme === 'dark', own = VIEWS.count(pal) > 0, key = own ? `${pal}${night}${HELLO.turn % VIEWS.count(pal)}` : '';
  document.documentElement.toggleAttribute('data-vista', own);
  next.innerHTML = `${own ? `<div class="vista" aria-hidden="true"></div>` : ''}<header><p class="day">${esc(fmtLong(t))}</p><h1>${greet}</h1><p class="say">${esc(helloLine())}</p></header>
    <div class="art">${picture() ? markSvg(share) : ringSvg(share, `${Math.round(share * 100)}${day?.points == null ? '%' : ''}`, day?.good ? 'good' : '')}</div>
    <div>${a ? `<section class="glass card ask" aria-live="polite"><div class="txt"><h2>${esc(a.t)}</h2><p>${esc(a.s)}</p></div><div class="btns">${a.picks ? a.picks.map(([l], i) => `<button type="button" class="btn pick" data-hello="pick" data-i="${i}">${esc(l)}</button>`).join('') : `<button type="button" class="btn primary" data-hello="do">${esc(a.b)}</button>${a.more ? `<button type="button" class="btn pick" data-hello="more">${esc(a.more[0])}</button>` : ''}`}${more}</div></section>` : ''}
    <button type="button" class="btn glassy block on" data-hello="close">Open Today</button></div>`;
  if (el.children.length === next.children.length) [...el.children].forEach((n, i) => { const m = next.children[i]; if (!m.matches('.vista') && !n.isEqualNode(m)) n.innerHTML = m.innerHTML; });
  else el.replaceChildren(...next.children);
  const vista = $('.vista', el); if (vista && vista.dataset.key !== key) { vista.dataset.key = key; vista.innerHTML = VIEWS.draw(pal, night, HELLO.turn); }
}
/* a theme with more than one scene shows the next one each time, on this device */
function nextTurn() {
  let n = 0; try { n = (+localStorage.getItem('habits-view') || 0) % 1000; localStorage.setItem('habits-view', n + 1); } catch (e) { n = Math.floor(Math.random() * 1000); }   // storage blocked
  return n;
}
function hello() {
  if (S.settings.hello === 'off' || HELLO.on || sheet.open) return;
  const el = $('#hello'); HELLO.on = true; HELLO.i = 0; HELLO.turn = nextTurn();
  V.day = today(); if (V.tab !== 'today') { V.tab = 'today'; history.replaceState(null, '', '#today'); }
  el.replaceChildren(); el.hidden = false; el.classList.remove('leaving'); el.scrollTop = 0;
  document.documentElement.classList.add('greeting'); for (const x of ['#app', '#tabbar']) $(x).inert = true;
  render();
}
function helloClose() {
  const el = $('#hello'); if (!HELLO.on) return;
  HELLO.on = false; el.classList.add('leaving');
  document.documentElement.classList.remove('greeting'); for (const x of ['#app', '#tabbar']) $(x).inert = false;
  setTimeout(() => { if (!HELLO.on) { el.hidden = true; el.replaceChildren(); } }, 230);
  window.scrollTo(0, 0); $('#app').focus({ preventScroll: true });
}
/* back in the app: greet again after a long enough break */
document.addEventListener('visibilitychange', () => { if (document.hidden) HELLO.left = Date.now(); });
function helloBack() { if (HELLO.left && Date.now() - HELLO.left > AWAY) hello(); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-hello]'), a = HELLO.ask; if (!b || !HELLO.on) return;
  const k = b.dataset.hello;
  if (k === 'close') return helloClose();
  if (k === 'else') HELLO.i++;
  else if (a) {
    const fn = k === 'pick' ? a.picks[b.dataset.i][1] : k === 'more' ? a.more[1] : a.go;
    fn();
    if (sheet.open) return;   // it carries on in the sheet, and this page is drawn again once that has saved
    buzz(8); HELLO.did.add(a.id); HELLO.i = 0;
  }
  render();
  $('#hello .ask .btn')?.focus({ preventScroll: true });
});
