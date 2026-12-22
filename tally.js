'use strict';
/* Counted habits: glasses of water, press-ups, pages. A tap adds one, and the day is done when the goal is reached.
   The goal is part of the schedule, as it is for a timed habit, so a changed goal keeps the old one for the days before it:
   freq.count is how many for each day it is due, and h.unit is what they are called (optional).
   S.tally, by day and then habit, is how many were done. Going over is shown but counts as done, no more. */
const countOf = (h, d) => freqAt(h, d).count || 0;
const countedOn = (h, d) => countOf(h, d) > 0;
/* worked out from what was logged, by time or by count, rather than ticked */
const measuredOn = (h, d) => timedOn(h, d) || countedOn(h, d);
const tallyOn = (h, d) => S.tally[d]?.[h.id] || 0;
const tallyIn = (h, a, b) => { let n = 0; for (const d in S.tally) if (d >= a && d <= b) n += S.tally[d][h.id] || 0; return n; };
const loggedOn = (h, d) => countedOn(h, d) ? tallyOn(h, d) : timedOn(h, d) ? minsOn(h, d) : 0;
/* what was logged on a day, in words */
const loggedText = (h, d) => countedOn(h, d) ? `${tallyOn(h, d)} of ${countOf(h, d)}` : dur(minsOn(h, d));
const MOST = 9999;
function putTally(h, d, n) {
  n = clamp(Math.round(n) || 0, 0, MOST);
  const day = { ...S.tally[d], [h.id]: n };
  if (!n) delete day[h.id];
  if (Object.keys(day).length) S.tally[d] = day; else delete S.tally[d];
  save();
}
const tallySay = (h, d) => { const n = tallyOn(h, d), g = countOf(h, d), u = h.unit ? ` ${h.unit}` : ''; return !n ? `Aim for ${g}${u}` : n < g ? `${g - n} more${u}` : n > g ? `Goal met, ${n - g} over` : 'Goal met'; };
/* up to twelve show as a piece each; more than that as one bar */
const tallyBar = (h, d) => { const n = tallyOn(h, d), g = countOf(h, d); return g <= 12 ? `<span class="tbar" aria-hidden="true">${Array.from({ length: g }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>` : `<span class="tbar one" aria-hidden="true"><i style="--w:${Math.min(100, n / g * 100).toFixed(1)}%"></i></span>`; };
const tallySteps = (h, d) => `<span class="tsteps" role="group" aria-label="${esc(h.name)}"><button type="button" class="tstep" data-act="less" data-id="${h.id}" data-d="${d}" aria-label="One fewer" ${tallyOn(h, d) ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button><span class="tnum" aria-live="polite"><b data-roll>${tallyOn(h, d)}</b><small>of ${countOf(h, d)}</small></span><button type="button" class="tstep add" data-act="more" data-id="${h.id}" data-d="${d}" aria-label="One more"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button></span>`;
function tallyRow(h, d, note) {
  return `<div class="hrow counted${isDone(h, d) ? ' done' : ''}" style="--c:${hc(h)}"><button type="button" class="hinfo" data-act="info" data-id="${h.id}"><span class="tx">${esc(h.name)}</span><small>${note}${esc(tallySay(h, d))}</small>${tallyBar(h, d)}</button>${tallySteps(h, d)}</div>`;
}
/* one more or one fewer, from a button anywhere */
function step(b) {
  const h = S.habits.find(x => x.id === b.dataset.id), d = b.dataset.d; if (!h || !countedOn(h, d)) return;
  putTally(h, d, tallyOn(h, d) + (b.dataset.act === 'more' ? 1 : -1)); buzz(isDone(h, d) ? 14 : 8);
}
/* any day of a counted habit, from the month table: step it, or type the number */
function tallySheet(id, d) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-go>Details</button><h3 id="sheet-title">${esc(relDay(d))}</h3><button type="button" class="btn primary" data-close>Done</button></header>
    <div class="sheet-body"><div class="group list" id="trow"></div>
      <label class="field"><span class="fl">Or type the number${h.unit ? ` of ${esc(h.unit)}` : ''}</span><input type="number" id="ttype" min="0" max="${MOST}" inputmode="numeric" value="${tallyOn(h, d) || ''}" placeholder="0"></label></div>`, root => {
    const draw = () => { $('#trow', root).innerHTML = tallyRow(h, d, ''); render(); };
    draw();
    $('[data-close]', root).onclick = closeSheet; $('[data-go]', root).onclick = () => habitInfo(id);
    $('#trow', root).onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'info') return habitInfo(id); const act = b.dataset.act; step(b); draw(); $('#ttype', root).value = tallyOn(h, d) || ''; ($(`[data-act="${act}"]:not(:disabled)`, root) || $('[data-act="more"]', root)).focus({ preventScroll: true }); };
    $('#ttype', root).oninput = e => { putTally(h, d, +e.target.value); draw(); };
  });
}
