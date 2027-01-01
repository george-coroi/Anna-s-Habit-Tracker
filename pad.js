/* Logging a night with a number pad: four boxes that fill one after another, with the plan, what affected it, alcohol and a
   note under them. Loaded before app.js, whose helpers and saved data (S) it reads when they are needed. */

/* One more digit in a box. kind: 'time' (four digits), 'dur' (hours then two of minutes) or 'score'. Gives back the new text,
   and done when nothing more can follow, so the next box can take over. Null when it cannot be right */
function padType(kind, was, n) {
  let t = was + n;
  if (kind === 'time') { if (t.length === 1 && +t > 2) t = '0' + t; if (+t.slice(0, 2) > 23 || (t.length > 2 && +t[2] > 5) || t.length > 4) return null; return { t, done: t.length === 4 }; }
  if (kind === 'score') return +t > 100 ? null : { t: `${+t}`, done: t.length > 1 && t !== '10' };   // 10 could still be 100
  if (t.length > 4 || (t.length === 4 && (+t.slice(0, 2) > 23 || +t[2] > 5)) || (t.length > 1 && t[0] !== '1' && +t[1] > 5) || (t.length === 3 && t[0] === '1' && +t[1] > 5 && +t.slice(0, 2) > 19)) return null;
  return { t, done: t.length === 4 || (t.length === 3 && t[0] !== '1') };   // 1 could be the start of 10 hours or more
}
/* what a box holds: 'hh:mm', minutes or a score. Null while it is not finished */
function padRead(kind, t) {
  if (kind === 'time') return t.length === 4 ? `${t.slice(0, 2)}:${t.slice(2)}` : null;
  if (kind === 'score') return t === '' ? null : +t;
  if (!t) return null; const m = t.length < 3 ? 0 : +t.slice(-2), h = t.length < 3 ? +t : +t.slice(0, -2); return m > 59 || h > 23 ? null : h * 60 + m;
}
const padText = (kind, v) => v == null || v === '' ? '' : kind === 'time' ? v.replace(':', '') : kind === 'score' ? `${v}` : `${Math.floor(v / 60)}${pad(v % 60)}`;
/* the box as it looks, with what is still to come in grey */
function padLook(kind, t) {
  const g = (i, s = t) => s[i] ?? '<i>0</i>';
  if (kind === 'time') return `${g(0)}${g(1)}:${g(2)}${g(3)}`;
  if (kind === 'score') return t || '<i>00</i>';
  const long = t.length === 4, h = long ? t.slice(0, 2) : t[0], m = long ? t.slice(2) : t.slice(1); return `${h ?? '<i>0</i>'}h ${g(0, m)}${g(1, m)}m`;
}
const NIGHT_BOXES = { aBed: ['Went to sleep', 'time'], aWake: ['Woke up', 'time'], asleep: ['Time asleep', 'dur'], score: ['Sleep score', 'score'] }, PLAN_BOXES = { tBed: ['Bedtime', 'time'], tWake: ['Wake time', 'time'], gHours: ['Hours asleep', 'dur'] }, PAD_BOXES = { ...NIGHT_BOXES, ...PLAN_BOXES };

function sleepSheet(d) {
  const e = S.sleep[d], g = S.settings, usual = { tBed: g.goalBed, tWake: g.goalWake, gHours: g.goalHours };
  /* with no plan, the night keeps the usual goals as they stood when it was logged */
  const base = e && e.planned === false ? { tBed: e.tBed, tWake: e.tWake, gHours: goalHours(e) } : usual;
  let date = d, had = e ? e.planned !== false : !!S.plans[d], at = e ? '' : 'aBed', fresh_ = true, touched_ = false, tags = [...(e?.tags || [])], drink = S.days[addDays(d, -1)]?.alc ?? null, moreTags = false, note = e?.note || '', noteOn = !!note, dateOn = false;
  const from = o => Object.fromEntries(Object.entries(PAD_BOXES).map(([k, [, kind]]) => [k, padText(kind, o[k])])), first = e || S.plans[d] || usual, t = from({ ...(e || {}), tBed: first.tBed, tWake: first.tWake, gHours: first.gHours || g.goalHours });
  const used = usedTags(), opts = allTags().sort((a, b) => (used[b] || 0) - (used[a] || 0)), read = k => padRead(PAD_BOXES[k][1], t[k]);
  const plan = () => had ? { tBed: read('tBed') || '', tWake: read('tWake') || '', gHours: read('gHours') || g.goalHours } : base;
  openSheet(`<form id="sform" autocomplete="off"><header class="sheet-head"><button type="button" class="btn plain" data-close>Cancel</button><h3 id="sheet-title">${e ? 'Edit night' : d === today() ? 'Log last night' : 'Log a night'}</h3><button class="btn primary" type="submit">Save</button></header><div class="sheet-body"></div></form>`, root => {
    const f = $('#sform', root), box = $('.sheet-body', root);
    const asks = () => askDrink(addDays(date, -1), read('aBed'), plan().tBed);
    const draw = focus => {
      const x = { ...plan(), planned: had, aBed: read('aBed'), aWake: read('aWake'), asleep: read('asleep') }, c = calc(x), w = planWord(x);
      const sub = { aBed: [c.bedOff == null ? `${w} ${x.tBed || '–'}` : offText(c.bedOff, false), offClass(c.bedOff)], aWake: [c.wakeOff == null ? `${w} ${x.tWake || '–'}` : offText(c.wakeOff, false), offClass(c.wakeOff)], asleep: [c.vsGoal == null ? `goal ${dur(c.goal)}` : hoursText(c), c.vsGoal == null ? '' : c.onHours ? 'ok-t' : 'late-t'], score: ['from Apple Health', ''] };
      const boxes = l => Object.entries(l).map(([k, [name, kind]]) => `<button type="button" data-at="${k}" aria-pressed="${at === k}" aria-label="${name}: ${t[k] ? esc(String(kind === 'dur' ? dur(read(k), true) : read(k) ?? 'not finished')) : 'empty'}"><small>${name}</small><b>${padLook(kind, t[k])}</b>${sub[k] ? `<small class="${sub[k][1]}">${esc(sub[k][0])}</small>` : ''}</button>`).join('');
      const keys = l => !(at in l) ? '' : `<div class="npad" role="group" aria-label="Number pad for ${PAD_BOXES[at][0].toLowerCase()}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" class="w" data-del aria-label="Delete">Delete</button><button type="button" data-n="0">0</button><button type="button" class="w" data-next>Next</button></div>`;
      const show = moreTags ? opts : opts.filter((y, i) => i < 6 || tags.includes(y));
      box.innerHTML = `<div class="night-line"><p class="night-of">${esc(fmtNight(date))}</p><button type="button" class="btn sm" data-date aria-expanded="${dateOn}">Change date</button></div>
        ${dateOn ? `<label class="field"><span class="fl">Morning you woke up</span><input type="date" name="date" value="${date}" max="${today()}" required></label>` : ''}
        <div class="nboxes">${boxes(NIGHT_BOXES)}</div>${keys(NIGHT_BOXES)}
        <div class="group" style="--c:var(--text-3)"><div class="gt"><i></i>Did you plan this night?</div><div class="seg kind" role="group" aria-label="Did you plan this night?">${[[0, 'No plan'], [1, 'I had a plan']].map(([v, l]) => `<button type="button" data-had="${v}" aria-pressed="${had === !!v}">${l}</button>`).join('')}</div>
          ${had ? `<p class="hint">What you meant to do. Tap a box if the plan changed.</p><div class="nboxes three">${boxes(PLAN_BOXES)}</div>${keys(PLAN_BOXES)}` : `<p class="hint">Compared with your usual goals: bed ${esc(base.tBed)}, up ${esc(base.tWake)}, ${dur(base.gHours, true)} asleep.</p>`}</div>
        <div class="pickset"><span class="fl">What affected your sleep? Pick any that fit</span><div class="tags pick">${show.map(y => `<button type="button" data-tag="${esc(y)}" aria-pressed="${tags.includes(y)}">${esc(y)}</button>`).join('')}${moreTags ? '' : '<button type="button" class="more" data-tags>More, or add your own</button>'}</div>${moreTags ? '<div class="tag-add"><input type="text" id="newtag" maxlength="24" placeholder="Add your own" aria-label="Add your own reason" enterkeyhint="done"><button type="button" class="btn" data-addtag>Add</button></div>' : ''}</div>
        ${asks() ? drinkField(drink) : ''}
        ${noteOn ? `<label class="field"><span class="fl">Note</span><textarea name="note" maxlength="300" placeholder="Anything else about the night">${esc(note)}</textarea></label>` : '<button type="button" class="btn block" data-note>Add a note</button>'}
        ${e ? '<div class="sheet-foot"><button type="button" class="btn danger" data-delete>Delete this night</button></div>' : ''}`;
      if (focus) $(focus, box)?.focus({ preventScroll: true });
    };
    const pick = k => { at = k; fresh_ = true; };
    /* on to the next box that is empty, among the ones it is in. With none left the pad goes away */
    const next = () => { const l = Object.keys(at in PLAN_BOXES ? PLAN_BOXES : NIGHT_BOXES), i = l.indexOf(at); pick(at in PLAN_BOXES ? l[i + 1] || '' : l.slice(i + 1).concat(l.slice(0, i)).find(k => read(k) == null) || ''); };
    const type = n => { if (!at) return; const x = padType(PAD_BOXES[at][1], fresh_ ? '' : t[at], `${n}`); if (!x) { buzz(20); toast(PAD_BOXES[at][1] === 'score' ? 'The score goes up to 100' : 'That does not make a time'); return; } if (at in PLAN_BOXES) touched_ = true; t[at] = x.t; fresh_ = false; buzz(6); if (x.done) next(); };
    const del = () => { if (!at) return; if (at in PLAN_BOXES) touched_ = true; t[at] = t[at].slice(0, -1); fresh_ = false; };
    const addTag = () => { const i = $('#newtag', box), x = i?.value.trim().replace(/^#/, ''); if (!x) return; const same = opts.find(o => o.toLowerCase() === x.toLowerCase()) || x; if (!opts.includes(same)) opts.push(same); if (!tags.includes(same)) tags.push(same); i.value = ''; };
    draw();
    f.addEventListener('input', ev => {
      if (ev.target.name === 'note') note = ev.target.value;
      if (ev.target.name === 'date' && is.day(ev.target.value) && ev.target.value <= today()) {
        date = ev.target.value; drink = S.days[addDays(date, -1)]?.alc ?? null;
        if (!e && !touched_) { const p = S.plans[date]; had = !!p; Object.assign(t, Object.fromEntries(Object.entries(from({ ...usual, ...p })).filter(([k]) => k in PLAN_BOXES))); }
        draw('[name="date"]');
      }
    });
    f.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; const s = b.dataset;
      if ('close' in s) return closeSheet();
      if (s.at) { pick(at === s.at ? '' : s.at); return draw(`[data-at="${s.at}"]`); }
      if (s.n) { type(s.n); return draw(at ? `[data-n="${s.n}"]` : ''); }
      if ('del' in s) { del(); return draw('[data-del]'); }
      if ('next' in s) { next(); return draw(at ? '[data-next]' : ''); }
      if (s.had) { had = s.had === '1'; touched_ = true; if (!had && at in PLAN_BOXES) pick(''); return draw(`[data-had="${s.had}"]`); }
      if ('date' in s) { dateOn = !dateOn; return draw('[name="date"]'); }
      if (s.tag) { tags = tags.includes(s.tag) ? tags.filter(y => y !== s.tag) : [...tags, s.tag]; buzz(6); return draw(`[data-tag="${CSS.escape(s.tag)}"]`); }
      if ('tags' in s) { moreTags = true; return draw(); }
      if ('addtag' in s) { addTag(); return draw('#newtag'); }
      if ('note' in s) { noteOn = true; return draw('[name="note"]'); }
      if (s.drink) { drink = drink === +s.drink ? null : +s.drink; return draw(`[data-drink="${s.drink}"]`); }
      if ('delete' in s) { const old = S.sleep[d]; delete S.sleep[d]; save(); closeSheet(); render(); toast('Night deleted', 'Undo', () => { S.sleep[d] = old; save(); render(); }); }
    });
    /* a real keyboard types into the boxes too */
    f.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && ev.target.id === 'newtag') { ev.preventDefault(); addTag(); return draw('#newtag'); }
      if (ev.target.matches('input, textarea') || ev.ctrlKey || ev.metaKey || ev.altKey || !at) return;
      if (/^\d$/.test(ev.key)) { ev.preventDefault(); type(ev.key); draw(at && `[data-at="${at}"]`); } else if (ev.key === 'Backspace') { ev.preventDefault(); del(); draw(`[data-at="${at}"]`); }
    });
    f.addEventListener('submit', ev => {
      ev.preventDefault(); addTag();
      const miss = Object.keys(NIGHT_BOXES).concat(had ? Object.keys(PLAN_BOXES) : []).find(k => read(k) == null);
      if (miss) { pick(miss); draw(`[data-at="${miss}"]`); toast(`Fill in ${miss in PLAN_BOXES ? 'the planned ' : ''}${PAD_BOXES[miss][0][miss in PLAN_BOXES ? 'toLowerCase' : 'toString']()} first`); return; }
      if (date !== d && S.sleep[date] && !confirm(`${fmtDay(date)} already has a night logged. Replace it?`)) return;
      const entry = { score: read('score'), ...plan(), planned: had, aBed: read('aBed'), aWake: read('aWake'), asleep: read('asleep'), tags, note: note.trim() };
      if (date !== d) delete S.sleep[d];
      S.sleep[date] = { ...(date === d ? e : {}), ...entry }; delete S.plans[date];
      if (asks()) setDay(addDays(date, -1), { alc: drink });
      save(); closeSheet(); V.week = weekStart(date); render(); toast(`Night saved, ${calc(entry).hits} of 3 goals hit`);
    });
  });
}
