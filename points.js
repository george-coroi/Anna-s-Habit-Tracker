'use strict';
/* What makes a good day. A day's points are the share of its habits that were done, out of 100, with a bonus on top for
   sleep goals, the day's focus, cutting back and looking back. The bonus only ever adds.
   Days before POINTS_FROM came before all this, so they keep the mark they had: the plain share, against the goal then. */
const POINTS_FROM = '2026-12-24';
const BONUS = { sleep: 5, focus: 10, cut: 10, back: 5 };   // each sleep goal, the day going to its focus (half for partly), all of the cutting back, looking back

/* settings.goodWas keeps each old goal with the last day it counted for, like a habit's `was` */
const goalAt = d => S.settings.goodWas?.find(w => d <= w.to)?.v ?? S.settings.goodDay;
function setGoal(v) {
  const st = S.settings, y = addDays(today(), -1), was = st.goodWas || [];
  if (v === st.goodDay) return;
  st.goodWas = was.some(w => w.to === y) ? was : [...was, { to: y, v: st.goodDay }];
  st.goodDay = v;
  if (st.goodWas.at(-1).v === v) st.goodWas = st.goodWas.slice(0, -1);   // changed back again on the same day
  if (!st.goodWas.length) delete st.goodWas;
}
/* the goal over some days, in words, when it was the same for all of them */
const goalSay = (a, b) => { const x = goalAt(a), t = today(); return x === goalAt(b < t ? b : t) && !S.settings.goodWas?.some(w => w.to >= a && w.to < b) ? `${x}${b < POINTS_FROM ? '%' : ''} or more` : 'by the goal set for each day'; };

/* what there is to earn on a day: [name, note, points, the most it can give] */
function bonusRows(d) {
  const e = S.sleep[d], hits = e ? calc(e).hits : 0, x = dayOf(d), main = mainOf(d), cuts = reduces().filter(h => active(h, d)), kept = cuts.filter(h => did(h, d) === false).length, out = [];
  out.push(['Sleep goals', e ? `${hits} of 3 hit` : 'log the night before', hits * BONUS.sleep, 3 * BONUS.sleep]);
  out.push(['The day’s focus', !main ? 'pick a kind of day, then say if it went to it' : !x.went ? `${esc(main)}, say if the day went to it` : `${esc(main)}, ${{ yes: 'went to it', part: 'partly', no: 'not this time' }[x.went]}`, { yes: BONUS.focus, part: BONUS.focus / 2 }[x.went] || 0, BONUS.focus]);
  if (cuts.length) out.push(['Cutting back', `${kept} of ${cuts.length} avoided`, Math.round(BONUS.cut * kept / cuts.length), BONUS.cut]);
  const back = !!(x.better || x.missed || x.well); out.push(['Looking back', back ? 'done' : 'say how the day went', back ? BONUS.back : 0, BONUS.back]);
  return out;
}

/* how many habits were due and done. Today and the strip count what is on the list that day; months count a habit with no
   set day only when it was done, as dayShare does */
const listCount = d => once(`list${d}`, () => { const l = builds().filter(h => active(h, d) && standing(h, d).group === 'due'); return { due: l.length, done: sum(l.map(h => amount(h, d))) }; });
/* the usual number due, from the four weeks before. A day with more than that is a busy one */
function usualDue(d, count) {
  const l = []; for (let i = 1; i <= 28; i++) { const x = addDays(d, -i), c = isOff(x) ? null : count(x); if (c?.due) l.push(c.due); }
  return l.length >= 7 ? Math.max(1, Math.round(l.sort((a, b) => a - b)[l.length >> 1])) : Infinity;
}
/* a day's score and whether it was good, or null when nothing was due. On a busy day the usual number is enough */
const judge = (d, list = false) => once(`judge${d}${list}`, () => {
  const count = list ? listCount : dayCount, c = count(d); if (!c?.due) return null;
  const goal = goalAt(d), share = c.done / c.due;
  if (d < POINTS_FROM || isOff(d)) return { ...c, share, goal, good: share * 100 >= goal, need: Math.ceil(c.due * goal / 100 - c.done - 1e-9) };
  const rows = bonusRows(d), bonus = sum(rows.map(r => r[2])), base = Math.min(c.due, usualDue(d, count)), at = n => Math.round(n / base * 100) + bonus >= goal, habits = Math.round(share * 100), score = Math.min(100, habits + bonus);
  let need = 0; while (!at(c.done + need) && c.done + need < c.due) need++;
  return { ...c, share: score / 100, goal, good: at(c.done), need, points: score, habits, bonus, rows, busy: at(c.done) && score < goal };
});
const goodOn = d => !!judge(d)?.good;

/* the way in to where a day's points came from, under its summary */
const pointsCard = v => !v?.rows ? '' : `<section class="glass card flush">${foldRow('pts', 'Points', v.bonus ? `${v.habits} + ${v.bonus} bonus` : 'no bonus yet')}${V.open.pts ? li('Habits', `${halves(v.done)} of ${halves(v.due)} done`, v.habits) + v.rows.map(([n, s, p, most]) => li(n, s, p ? `+${p}` : `<span class="muted">up to ${most}</span>`, p ? 'ok-t' : '')).join('') : ''}</section>`;

/* ---- one stretch of time against another, when they did not ask for the same amount ----
   now and was: { num, den }. With more planned it goes by how many were done, with less by the share, and it only says
   less was done when both have gone down. */
function fair(now, was, before) {
  const p = x => Math.round(x.num / x.den * 100), n = Math.round(now.num) - Math.round(was.num), plan = Math.round(now.den) - Math.round(was.den), d = p(now) - p(was), share = `${p(now)}%`;
  const say = (k, up, down) => k ? `${Math.abs(k)} ${k > 0 ? up : down}` : '';
  if (Math.abs(plan) < Math.max(2, was.den * 0.05)) return { val: share, say: d ? `${say(d, 'points more', 'points less')} than ${before}` : `same as ${before}`, up: d > 0, down: d < 0 };
  const than = `with ${Math.abs(plan)} ${plan > 0 ? 'more' : 'fewer'} planned`;
  if (d > 0) return { val: share, say: `${d} points better, ${than}`, up: true, down: false };
  if (plan > 0) return { val: `${Math.round(now.num)} of ${Math.round(now.den)}`, say: n ? `${say(n, 'more', 'fewer')} than ${before}, ${than}` : `as many as ${before}, ${than}`, up: n > 0, down: n < 0 };
  return { val: share, say: d ? `${-d} points less, ${than}` : `the same share, ${than}`, up: false, down: d < 0 && n < 0 };
}
