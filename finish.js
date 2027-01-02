'use strict';
/* The moment a day is finished: the last habit is ticked, the theme's own picture fills from empty to full, and something
   that belongs to the theme drifts across. A tap ends it. Every theme has its own; plain colours use confetti in theirs. */
const PETAL_SHAPE = 'M10 1C16 5 18 12 10 19C2 12 4 5 10 1Z', LEAF_SHAPE = 'M3 17C2 7 8 2 18 2C18 12 13 18 3 17ZM3 17L12 8', STAR_SHAPE = 'M10 0Q11.500 8.500 20 10Q11.500 11.500 10 20Q8.500 11.500 0 10Q8.500 8.500 10 0Z';
const one = d => `<path d="${d}" fill="currentColor"/>`, soft = '<circle cx="10" cy="10" r="10" fill="currentColor" opacity=".2"/><circle cx="10" cy="10" r="6" fill="currentColor" opacity=".45"/><circle cx="10" cy="10" r="2.600" fill="#FFFBD6"/>';
const BUMBLE = '<ellipse cx="8" cy="5.500" rx="5" ry="3.400" fill="#fff" opacity=".85" transform="rotate(20 8 5.500)"/><ellipse cx="9.500" cy="11.500" rx="7" ry="5" fill="#F4B936"/><path d="M8 6.700v9.600M12 7.200v8.600" stroke="#3A2414" stroke-width="2.200"/><circle cx="16.200" cy="11" r="2.800" fill="#3A2414"/>';
const DANCER = '<path d="M9-0L10 6L11 0M4 3L9 7M16 3L11 7" stroke="#A8481C" stroke-width="1.800" fill="none" stroke-linecap="round"/><path d="M8 6C2 5-1 11 1 16Q4 19 7 17Q10 21 13 17Q16 19 19 16C21 11 18 5 12 6Z" fill="currentColor"/><circle cx="10" cy="6.500" r="2.200" fill="#A8481C"/>';
const FLUTTER = '<path d="M10 10C7 1 1 2 1 6Q1 10 10 10ZM10 10C13 1 19 2 19 6Q19 10 10 10ZM10 10C3 10 3 17 6 17Q9 17 10 10ZM10 10C17 10 17 17 14 17Q11 17 10 10Z" fill="currentColor"/><path d="M10 6V15" stroke="#33202A" stroke-width="1.8" stroke-linecap="round"/>';
/* how it moves (fall, rise or burst), what it is, and its colours */
const FINISH = {
  sprout: ['burst', one(LEAF_SHAPE), ['#5FB043', '#85CB62', '#FFC933']], meadow: ['fall', one(PETAL_SHAPE), ['#E8482E', '#FFFFFF', '#FFC53A', '#5B86E8']], lavender: ['fall', one(PETAL_SHAPE), ['#9C7AE0', '#C9B1F7', '#FFFFFF']], peach: ['fall', one(PETAL_SHAPE), ['#FF8D6E', '#FFB79A', '#FFF6EA']], bluebell: ['fall', one('M6 1Q10-1 14 1C15 8 16 12 19 17Q15 15 13 19Q10 15 7 19Q5 15 1 17C4 12 5 8 6 1Z'), ['#5670D0', '#8296E8', '#A9B8FF']],
  phases: ['burst', one(STAR_SHAPE), ['#F7EDCB', '#FFFFFF', '#C9B8FF']], hills: ['burst', one(STAR_SHAPE), ['#BFE6F2', '#FFFFFF', '#FFE2A8']], trails: ['burst', one(STAR_SHAPE), ['#FFC9DC', '#FFE2A8', '#A9D8FF']], fireflies: ['rise', soft, ['#FFE66B', '#FFD04A']], lake: ['rise', soft, ['#FFE66B', '#FFC37A']],
  mist: ['fall', one(LEAF_SHAPE), ['#34806A', '#7CA698', '#A5E3CB']], clearing: ['rise', '<circle cx="10" cy="10" r="6" fill="currentColor"/>', ['#FFFFFF', '#F6EBD8', '#E8604F']], dawn: ['burst', one('M9 0H11L12.500 14L10 20L7.500 14Z'), ['#FFC46A', '#F08A3C', '#FFE6B0']],
  moth: ['fall', one(PETAL_SHAPE), ['#FFFFFF', '#F7C3D8', '#E04C8E']], vanda: ['fall', one(PETAL_SHAPE), ['#5648C8', '#8A8CF4', '#C9D2F2']], slipper: ['rise', '<circle cx="10" cy="10" r="8" fill="currentColor"/><ellipse cx="7" cy="7" rx="2.200" ry="3" fill="#fff" opacity=".6"/>', ['#F2B91E', '#FFDC62', '#B8607A']], dancing: ['fall', DANCER, ['#F7B90F', '#FFD84E']], blackorchid: ['burst', one(STAR_SHAPE), ['#F0A8C0', '#FFE9C8', '#C0507E']], glasshouse: ['burst', one(PETAL_SHAPE), ['#FFA384', '#CE2F58', '#6BB08A']], beeorchid: ['rise', BUMBLE, ['#F4B936']],
  butterflies: ['rise', FLUTTER, ['#F58A2E', '#FFB04A', '#FF9EB4']], microscope: ['rise', '<circle cx="10" cy="10" r="8" fill="currentColor"/><circle cx="10" cy="10" r="4" fill="#fff" opacity=".5"/>', ['#F2849C', '#F4BE4A', '#5CB89C', '#7CB8E4']], dna: ['burst', '<path d="M7 2V18M13 2V18M7 5H13M7 10H13M7 15H13" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>', ['#FF9C8C', '#8CA8FF', '#FFC46A']],
  jellyfish: ['rise', soft, ['#F08CD0', '#FFC0E8', '#8C8CF8']], rockpool: ['burst', one(STAR_SHAPE), ['#F47A4C', '#FFD0A8', '#7CD0D4']], frogpond: ['fall', one(PETAL_SHAPE), ['#FF9EC0', '#FFC4DA', '#86D070']], honeybees: ['rise', BUMBLE, ['#F4B936']], robin: ['fall', one(LEAF_SHAPE), ['#F0683C', '#8DBB74', '#8CD4E0']],
};
const DONE = { last: null, waiting: false, raf: 0, end: 0 };
/* called after every drawing. Only a tap that finishes the day sets it off, never a sync or opening the app */
function checkFinish() {
  const t = today(), p = isOff(t) ? null : stripShare(t), was = DONE.last; DONE.last = { t, p };
  if (p !== 1) { DONE.waiting = false; return; }
  if (was && was.t === t && was.p != null && was.p < 1 && navigator.userActivation?.isActive !== false) { if (sheet.open) DONE.waiting = true; else finish(); }
}
function finishBits() {
  const [way, shape, cols] = FINISH[S.settings.palette] || ['burst', '<rect x="4" y="2" width="12" height="16" rx="3" fill="currentColor"/>', ['var(--accent)', 'var(--bed)', 'var(--wake)', 'var(--hours)']], r = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  return `<div class="bits" aria-hidden="true">${Array.from({ length: way === 'burst' ? 34 : 28 }, (_, i) => { const a = i / 34 * Math.PI * 2, far = 150 + Math.random() * 190; return `<svg class="bit ${way}" viewBox="0 0 20 20" style="color:${cols[i % cols.length]};--x:${way === 'burst' ? `${(Math.cos(a) * far).toFixed(0)}px` : `${r(-60, 60)}px`};--y:${(Math.sin(a) * far).toFixed(0)}px;--l:${r(0, 100)}%;--s:${r(12, 26)}px;--t:${r(2.2, 3.8)}s;--d:${way === 'burst' ? r(1.2, 1.4) : r(0, 1.3)}s;--r:${way === 'rise' ? r(-20, 20) : r(-300, 300)}deg">${shape}</svg>`; }).join('')}</div>`;
}
function finish() {
  DONE.waiting = false; finishEnd(true);
  const el = $('#finish'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, n = builds().filter(h => active(h, today()) && standing(h, today()).group === 'due').length;
  const bits = still ? '' : finishBits(); el.dataset.good = 1; el.classList.remove('sofar');
  el.innerHTML = `${bits}<div class="full" aria-hidden="true"></div><p class="t">All done</p><p class="s">${n === 1 ? 'That was the only one' : `All ${n} habits`} for today.</p>${evening(today()) && !looked(today()) ? '<button type="button" class="btn primary" data-back>How did today go?</button>' : ''}`;
  growTo(el, 1, still);
  DONE.end = setTimeout(finishEnd, (still ? 2600 : 4300) + ($('[data-back]', el) ? 2500 : 0));
}
/* the picture grows from nothing to p, with a number beside it that counts up if there is one */
function growTo(el, p, still, count) {
  el.hidden = false; el.classList.remove('leaving');
  const box = $('.full', el), num = $('[data-count]', el), draw = k => { box.innerHTML = picture() ? markSvg(k * p) : ringSvg(k * p, `${Math.round(k * p * 100)}${count == null ? '%' : ''}`, el.dataset.good ? 'good' : ''); if (num) num.textContent = Math.round(k * count); };
  if (still) return draw(1);
  let from = 0; draw(0); box.classList.remove('pop');
  const time = 700 + 550 * p, go = now => { from ||= now; const k = Math.min(1, (now - from) / time), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; draw(k === 1 ? 1 : Math.round(e * 100) / 100); if (k < 1) DONE.raf = requestAnimationFrame(go); else { box.classList.add('pop'); buzz(20); } };
  DONE.raf = requestAnimationFrame(go);
}
/* the same for a day part way through: tapping the points plays it up to where the day has got to */
function growDay(v) {
  DONE.waiting = false; finishEnd(true);
  const el = $('#finish'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, got = v.points ?? Math.round(v.share * 100), good = v.good;
  el.dataset.good = good ? 1 : ''; el.classList.add('sofar');
  el.innerHTML = `${good && !still ? finishBits() : ''}<div class="full" aria-hidden="true"></div><p class="t"><span data-count>${got}</span>${v.points == null ? '%' : ` point${got === 1 ? '' : 's'}`}</p><p class="s">${good ? got >= 100 ? 'As high as it goes.' : 'A good day already.' : v.need ? `${v.need} more for a good day.` : 'Every one counts.'}</p>`;
  growTo(el, v.share, still, got); DONE.end = setTimeout(finishEnd, still ? 2600 : 3800);
}
function finishEnd(now) {
  const el = $('#finish'); clearTimeout(DONE.end); cancelAnimationFrame(DONE.raf);
  if (now === true) { el.hidden = true; el.innerHTML = ''; return; }
  el.classList.add('leaving'); DONE.end = setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, 300);
}
document.getElementById('finish').addEventListener('click', e => { finishEnd(); if (e.target.closest('[data-back]')) backSheet(today()); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#finish').hidden) finishEnd(); });
document.getElementById('sheet').addEventListener('close', () => { if (DONE.waiting) finish(); });
