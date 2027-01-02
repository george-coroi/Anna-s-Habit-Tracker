/* Not today: swipe a habit on Today all the way to the left and it is left out of that day. Nothing is asked of it, it costs no
   points and it does not count as missed, and it is back the next day. S.hide holds the habits left out, by date.
   Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */

const isHidden = (h, d) => !!S.hide[d]?.includes(h.id);
function putHidden(h, d, on) { const l = (S.hide[d] || []).filter(x => x !== h.id); if (on) l.push(h.id); if (l.length) S.hide[d] = l; else delete S.hide[d]; }
/* hiding the last one left is not the same as finishing the day, so it does not set off the ending */
function notToday(id, d) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const was = JSON.stringify([S.checks[d], S.half[d], S.late[d], S.counts[d], S.mins[d], S.tally[d]]);
  /* anything logged on it that day goes too, and comes back with Undo */
  if (isReduce(h)) { const c = { ...S.counts[d] }; delete c[h.id]; if (Object.keys(c).length) S.counts[d] = c; else delete S.counts[d]; }
  else { for (const k of ['checks', 'half', 'late']) if (S[k][d]) { S[k][d] = S[k][d].filter(x => x !== id); if (!S[k][d].length) delete S[k][d]; } for (const k of ['mins', 'tally']) if (S[k][d]) { const c = { ...S[k][d] }; delete c[id]; if (Object.keys(c).length) S[k][d] = c; else delete S[k][d]; } }
  putHidden(h, d, true); save(); DONE.last = null; render();
  toast(`${h.name}: not ${d === today() ? 'today' : 'that day'}`, 'Undo', () => { putHidden(h, d, false); const [a, b, c, n, m, t] = JSON.parse(was), put = (k, v, list) => { if (list ? v?.includes(id) : v?.[id] != null) { if (list) S[k][d] = [...(S[k][d] || []), id]; else (S[k][d] ||= {})[id] = v[id]; } }; put('checks', a, 1); put('half', b, 1); put('late', c, 1); put('counts', n); put('mins', m); put('tally', t); save(); DONE.last = null; render(); });
}
/* the ones left out of a day, where they can be put back */
function hiddenCard(d) {
  const l = S.habits.filter(h => isHidden(h, d) && running(h, d) && pausedOn(h, d)); if (!l.length) return '';
  return `<section class="glass card flush">${foldRow('hidden', d === today() ? 'Not today' : 'Not that day', l.length)}${V.open.hidden ? l.map(h => `<div class="set-row">${gdot(hc(h))}<span class="l grow">${esc(h.name)}<small>${d === today() ? 'back tomorrow' : 'left out of this day'}</small></span><button type="button" class="btn sm" data-act="unhide" data-id="${h.id}" data-d="${d}">Put back</button></div>`).join('') : ''}</section>`;
}

/* ---- the swipe ---- */
const SWIPE = { el: null, on: false, busy: false };
function swipeStart(e) {
  if (SWIPE.busy || SWIPE.on) return; SWIPE.el = null; if (e.button || V.day > today()) return;
  const el = e.target.closest('.hold'); if (!el) return;
  Object.assign(SWIPE, { el, x: e.clientX, y: e.clientY, by: 0, t: e.timeStamp, last: [], past: false });
}
function swipeMove(e) {
  const el = SWIPE.el; if (!el || SWIPE.busy || DRAG.on) return;
  const dx = e.clientX - SWIPE.x, dy = e.clientY - SWIPE.y;
  if (!SWIPE.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { SWIPE.el = null; return; }
    if (dx > -10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    SWIPE.on = true; held = true; endHold(); SWIPE.x = e.clientX;
    const bg = document.createElement('div'); bg.className = 'bye'; bg.innerHTML = `<span>${V.day === today() ? 'Not today' : 'Not that day'}</span>`; bg.setAttribute('aria-hidden', 'true');
    const in_ = document.createElement('div'); in_.className = 'slide'; in_.append(...el.childNodes); el.append(bg, in_); el.classList.add('sliding'); SWIPE.bg = bg; SWIPE.in_ = in_;
    try { app.setPointerCapture(e.pointerId); } catch (x) { /* the finger has gone */ }
    return;
  }
  const w = el.offsetWidth; SWIPE.by = Math.min(0, e.clientX - SWIPE.x); SWIPE.last.push([e.timeStamp, e.clientX]); SWIPE.last = SWIPE.last.filter(l => e.timeStamp - l[0] < 90);
  const past = -SWIPE.by > w * 0.42; if (past !== SWIPE.past) { SWIPE.past = past; SWIPE.bg.classList.toggle('past', past); buzz(past ? 14 : 5); }
  SWIPE.in_.style.transform = `translate3d(${SWIPE.by}px,0,0)`; SWIPE.bg.style.opacity = Math.min(1, -SWIPE.by / (w * 0.2));
}
function swipeEnd(cancel) {
  const { el, in_, bg } = SWIPE; if (!SWIPE.on) { SWIPE.el = null; return; }
  const l = SWIPE.last, speed = l.length > 1 ? (l.at(-1)[1] - l[0][1]) / Math.max(1, l.at(-1)[0] - l[0][0]) : 0, w = el.offsetWidth, go = cancel !== true && (SWIPE.past ? speed < 0.35 : speed < -0.45 && -SWIPE.by > 50), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  SWIPE.on = false; SWIPE.busy = true;
  const id = el.dataset.id, d = V.day, end = () => { SWIPE.busy = false; SWIPE.el = null; };
  const back = () => { el.replaceChildren(...in_.childNodes); el.classList.remove('sliding'); el.removeAttribute('style'); end(); render(); };
  const play = (x, frames, ms, ease) => x.animate(frames, { duration: still ? 1 : ms, easing: ease, fill: 'forwards' }).finished;
  const at = `translate3d(${SWIPE.by}px,0,0)`;
  if (!go) { play(bg, [{ opacity: bg.style.opacity }, { opacity: 0 }], 260, 'ease-out'); play(in_, [{ transform: at }, { transform: 'none' }], 380, 'cubic-bezier(0.34,1.35,0.64,1)').then(back, back); return; }
  /* it carries on off the edge at about the speed it was let go, then the ones below close up */
  const ms = clamp((w + SWIPE.by) / Math.max(1.1, -speed), 150, 300), h = el.offsetHeight; bg.classList.add('past'); bg.style.opacity = 1;
  const done = () => { el.getAnimations().forEach(x => x.cancel()); el.replaceChildren(); el.removeAttribute('style'); end(); notToday(id, d); };
  play(in_, [{ transform: at }, { transform: `translate3d(${-w - 20}px,0,0)` }], ms, 'cubic-bezier(0.25,0.6,0.4,1)').then(() => { play(bg.firstChild, [{ opacity: 1 }, { opacity: 0 }], 160, 'linear'); return play(el, [{ height: `${h}px`, opacity: 1 }, { height: `${h}px`, opacity: 1, offset: 0.12 }, { height: '0px', opacity: 0 }], 340, 'cubic-bezier(0.32,0.72,0,1)'); }).then(done, done);
}
