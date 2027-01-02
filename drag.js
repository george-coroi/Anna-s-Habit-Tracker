/* Press and hold a habit on Today to move it up or down in its section, or a section's heading to move the whole section.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */
const DRAG = { on: false, el: null, t: 0, redraw: false };

/* what a press would pick up: a heading moves its section, the name of a habit moves the habit */
function dragOf(target) {
  const head = target.closest('.tgroup > h3, [data-sec] .card-top'); if (head) return head.closest(head.matches('h3') ? '.tgroup' : '[data-sec]');
  return target.closest('.check, .ynbox, .tsteps, .lt') ? null : target.closest('.hold');
}
const dragKin = el => [...el.parentElement.children].filter(x => x.matches(el.matches('.hold') ? '.hold' : el.matches('.tgroup') ? '.tgroup' : '[data-sec]'));
function dragStart(e) {
  clearTimeout(DRAG.t); if (DRAG.on || e.button) return;
  const el = dragOf(e.target); if (!el || dragKin(el).length < 2) return;
  const x = e.clientX, y = e.clientY; DRAG.el = el; DRAG.x = x; DRAG.y = y; DRAG.at = y;
  DRAG.t = setTimeout(() => {
    DRAG.on = true; held = true; el.classList.add('lifted'); document.documentElement.classList.add('dragging'); buzz(14);
    try { app.setPointerCapture(e.pointerId); } catch (x) { /* the finger has gone */ }
    requestAnimationFrame(dragScroll);
  }, 420);
}
function dragMove(e) {
  if (!DRAG.on) { if (DRAG.el && Math.hypot(e.clientX - DRAG.x, e.clientY - DRAG.y) > 9) { clearTimeout(DRAG.t); DRAG.el = null; } return; }
  DRAG.at = e.clientY; dragPlace();
}
function dragPlace() {
  const el = DRAG.el, l = dragKin(el), i = l.indexOf(el), p = l[i - 1], n = l[i + 1]; let dy = DRAG.at - DRAG.y;
  const swap = (other, way) => { const was = el.offsetTop; way < 0 ? other.before(el) : other.after(el); DRAG.y += el.offsetTop - was; dy = DRAG.at - DRAG.y; buzz(4); };
  if (p && dy < -p.offsetHeight / 2) swap(p, -1); else if (n && dy > n.offsetHeight / 2) swap(n, 1);
  el.style.transform = `translateY(${dy}px) scale(1.02)`;
}
/* near the top or bottom of the screen the page moves along */
function dragScroll() {
  if (!DRAG.on) return;
  const by = DRAG.at < 90 ? -7 : DRAG.at > innerHeight - 130 ? 7 : 0;
  if (by) { const was = scrollY; scrollBy(0, by); DRAG.y -= scrollY - was; if (scrollY !== was) dragPlace(); }
  requestAnimationFrame(dragScroll);
}
function dragEnd() {
  clearTimeout(DRAG.t); const el = DRAG.el; DRAG.el = null; if (!DRAG.on) return;
  DRAG.on = false; el.classList.remove('lifted'); el.style.transform = ''; document.documentElement.classList.remove('dragging');
  const l = dragKin(el);
  if (el.matches('.hold')) orderHabits(l.map(x => x.dataset.id)); else if (el.matches('.tgroup')) orderTopics(l.map(x => x.dataset.topic)); else S.settings.cutFirst = l[0].dataset.sec === 'cut';
  save(); render();
}
/* these habits swap places among themselves; every other one stays where it was */
function orderHabits(ids) {
  const by = new Map(S.habits.map(h => [h.id, h])), next = ids.filter(id => by.has(id)), set = new Set(next); let i = 0;
  S.habits = S.habits.map(h => set.has(h.id) ? by.get(next[i++]) : h); S.settings.ownOrder = true;   // from now on a month's focuses stay where they are put
}
/* topics not on screen today keep their place after the ones that are */
function orderTopics(l) { S.settings.topics = [...l.filter(Boolean), ...(S.settings.topics || []).filter(t => !l.includes(t))]; S.settings.topicless = l.indexOf('') >= 0 ? l.indexOf('') : undefined; if (S.settings.topicless == null) delete S.settings.topicless; }
const topicsSorted = l => {
  const own = S.settings.topics || [], at = t => { const i = own.indexOf(t); return i < 0 ? 999 : i; }, named = l.filter(Boolean).map((t, i) => [t, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(x => x[0]);
  if (l.includes('')) named.splice(Math.min(S.settings.topicless ?? named.length, named.length), 0, ''); return named;
};
/* a scroll must not start once something has been picked up */
document.addEventListener('touchmove', e => { if ((DRAG.on || SWIPE.on) && e.cancelable) e.preventDefault(); }, { passive: false });
