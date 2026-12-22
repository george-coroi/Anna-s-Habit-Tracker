/* The month as one picture, 1080 by 1920, in the theme in use. No habit is named on it, so it can be sent to anyone. */
async function monthPicture(a) {
  const W = 1080, H = 1920, c = document.createElement('canvas'), x = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim(), dark = isDark(), pic = picture(), t = today(), b = monthEnd(a);
  c.width = W; c.height = H;
  const svg = (w, h, attrs, body) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" ${attrs}>${body}</svg>`); });
  await Promise.all([500, 700, 800].map(n => document.fonts.load(`${n} 40px Nunito`)));
  /* the ground is the last straight gradient of the theme's own */
  const g = x.createLinearGradient(0, 0, 0, H), ground = v('--ground');
  for (const [, col, at] of ground.slice(ground.lastIndexOf('linear-gradient')).matchAll(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))\s+([\d.]+)%/gi)) g.addColorStop(at / 100, col);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (pic) x.drawImage(await svg(W, H, 'viewBox="0 0 390 846" preserveAspectRatio="xMidYMid slice"', pic.scene(dark)), 0, 0);

  const ink = dark ? '#FFFFFF' : v('--text'), soft = dark ? 'rgba(255,255,255,.86)' : 'rgba(20,8,24,.78)', text = (s, px, py, size, weight, col = ink, align = 'left') => { x.font = `${weight} ${size}px Nunito, sans-serif`; x.textAlign = align; x.fillStyle = col; x.fillText(s, px, py); };
  const days = Array.from({ length: dim(a) }, (_, i) => addDays(a, i)), first = dow(a), rows = Math.ceil((first + days.length) / 7), cell = 132, left = 78, tall = 370 + rows * 158, box = { y: (H - tall) / 2, h: tall };
  x.fillStyle = dark ? 'rgba(18,14,34,.72)' : 'rgba(255,255,255,.84)'; x.beginPath(); x.roundRect(50, box.y, W - 100, box.h, 64); x.fill();
  text(fmtMonth(a), 100, box.y + 108, 68, 800);

  const sc = builds().map(h => score(h, a, b)).filter(Boolean), den = sum(sc.map(s => s.den)), shares = days.map(d => d > t ? null : dayShare(d)), good = shares.filter(s => s != null && s * 100 >= S.settings.goodDay).length, sl = rangeStats(a, b);
  [den && ['Habits done', pct(sum(sc.map(s => s.num)) / den)], den && ['Good days', `${good}`], sl.asleep != null && ['Average sleep', dur(sl.asleep)]].filter(Boolean).forEach(([l, n], i) => { text(n, 100 + i * 300, box.y + 206, 56, 800); text(l, 100 + i * 300, box.y + 250, 30, 500, soft); });
  DOW.forEach((d, i) => text(d, left + i * cell + cell / 2, box.y + 330, 28, 700, soft, 'center'));
  const marks = pic ? await Promise.all(shares.map(s => s == null ? null : svg(200, 200, 'viewBox="0 0 84 84" overflow="visible"', pic.mark(s, dark)))) : [];
  days.forEach((d, i) => {
    const n = first + i, cx = left + (n % 7) * cell + cell / 2, cy = box.y + 400 + Math.floor(n / 7) * 158, s = shares[i];
    if (marks[i]) x.drawImage(marks[i], cx - 48, cy - 48, 96, 96);
    else if (s != null) { x.lineWidth = 11; x.lineCap = 'round'; x.strokeStyle = dark ? 'rgba(255,255,255,.2)' : 'rgba(30,10,30,.14)'; x.beginPath(); x.arc(cx, cy, 40, 0, 7); x.stroke(); if (s) { x.strokeStyle = v(s * 100 >= S.settings.goodDay ? '--good' : '--accent'); x.beginPath(); x.arc(cx, cy, 40, -Math.PI / 2, -Math.PI / 2 + s * 2 * Math.PI); x.stroke(); } }
    else { x.fillStyle = soft; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill(); }
    text(`${i + 1}`, cx, cy + 78, 28, 700, d > t ? soft : ink, 'center');
  });
  return new Promise((ok, no) => c.toBlob(o => o ? ok(o) : no(new Error('no picture')), 'image/png'));
}
function pictureSheet(a) {
  openSheet(`<header class="sheet-head"><button type="button" class="btn plain" data-close>Close</button><h3 id="sheet-title">Month picture</h3><button type="button" class="btn primary" data-save disabled>Save</button></header>
    <div class="sheet-body"><img class="pic-out" alt="${esc(fmtMonth(a))}, with a small picture for each day"><p class="hint" style="text-align:center">In the theme you use now. It has no habit names on it.</p></div>`, async root => {
    root.querySelector('[data-close]').onclick = closeSheet;
    const img = $('.pic-out', root), btn = $('[data-save]', root);
    try {
      const blob = await monthPicture(a), file = new File([blob], `habits-${a.slice(0, 7)}.png`, { type: 'image/png' }), url = URL.createObjectURL(blob);
      if (!img.isConnected) return URL.revokeObjectURL(url);
      img.src = url; btn.disabled = false;
      btn.onclick = async () => {
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('Could not open the share menu'); } return; }   // on iPhone this has Save Image
        const l = document.createElement('a'); l.href = url; l.download = file.name; l.click(); toast('Picture saved');
      };
    } catch (e) { if (img.isConnected) { toast('Could not make the picture'); closeSheet(); } }
  });
}
