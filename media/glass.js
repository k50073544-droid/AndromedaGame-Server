/* Окна и стекло.
   LIQ   — окно вырастает из кнопки, которую нажали, и уходит обратно в неё же (все окна, все оформления).
   GLASS — жидкое стекло: край окна преломляет то, что под ним, по закону Снелла; блик считается от формы края. */
(() => {
'use strict';
const R = document.documentElement;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const has = c => R.classList.contains(c);
const glassOn = () => has('lg-on') && !has('god-theme');
const quality = () => R.dataset.quality || 'balanced';
const ultra = () => R.hasAttribute('data-ultra');

/* ======================= GLASS ======================= */
const GLASS = (() => {
  const ua = navigator.userAgent, dpr = 2;
  let can = false;
  try { can = /Chrom(e|ium)\/\d+/.test(ua) && CSS.supports('backdrop-filter', 'url(#a)'); } catch (e) {}
  const theme = () => has('god-theme') ? 'd' : has('lg-on') ? has('lg-light') ? 'l' : 'g' : has('ny-on') ? 'n' : 'c';
  /* цвета кромки: основа, свет сверху-слева, отражение снизу-справа, мягкое свечение внутри, тёмная линия толщины */
  const PAL = {
    g: { b: [255, 255, 255], ba: .2, h: [255, 255, 255], l: [226, 224, 255], ha: .85, la: .6, sf: .2, dk: .13 },
    l: { b: [255, 255, 255], ba: .6, h: [255, 255, 255], l: [255, 255, 255], ha: .4, la: .4, sf: .34, dk: .1 },
    c: { b: [96, 214, 245], ba: .42, h: [214, 252, 255], l: [205, 170, 255], ha: .75, la: .8, sf: .3, dk: .1 },
    n: { b: [190, 224, 255], ba: .4, h: [255, 255, 255], l: [255, 214, 130], ha: .75, la: .8, sf: .3, dk: .08 },
    d: { b: [255, 255, 255], ba: .3, h: [255, 255, 255], l: [214, 206, 255], ha: .95, la: .5, sf: .13, dk: 0 }
  };
  const WIN = '.modal,.ml-box,.sk-box,#radio-win .rd-box,#settings-popup,.planet-dialog-inner,.item-float-panel,.tablet-shell,.lk-msheet,#admin-panel';
  const BTN = '#bottom-left .hd-orb,.hd-pad,#comm-btn .lk-orb,#topbar-right';
  let box = null, seq = 0, slow = false;
  /* если телефон не успевает рисовать преломление, окна сами переходят на обычное размытие (на сутки) */
  try { slow = Date.now() - (+localStorage.getItem('lg_slow') || 0) < 864e5; } catch (e) {}
  let wn = 0, wl = 0, wb = [], bad = 0;
  const watch = () => { if (slow || wn || ultra() || !has('lg-win') || document.hidden) return; wn = 30; wl = 0; wb = []; requestAnimationFrame(wt); };
  const wt = t => { if (wl) wb.push(t - wl); wl = t; if (--wn > 0) { requestAnimationFrame(wt); return; } wn = 0; wb.sort((a, b) => a - b); const m = wb[wb.length >> 1]; bad = m > 25 ? bad + 1 : Math.max(0, bad - 1);
    if (bad >= 3 && level()) { slow = true; try { localStorage.setItem('lg_slow', String(Date.now())); } catch (e) {} refresh(); } };
  addEventListener('scroll', watch, { capture: true, passive: true }); addEventListener('pointermove', watch, { capture: true, passive: true });
  const maps = new Map(), rims = new Map(), filters = new Map();

  /* насколько стекло сдвигает картинку на расстоянии t от края (0 — край, 1 — где стекло уже плоское) */
  const PROF = (() => {
    const n = 64, a = new Float32Array(n + 1); let mx = 0;
    const h = t => Math.pow(1 - Math.pow(1 - t, 4), .25);
    for (let i = 0; i <= n; i++) {
      const t = clamp(i / n, .012, .999), s = (h(t + .001) - h(t - .001)) / .002 * .62;
      const len = Math.hypot(s, 1), cos = 1 / len, eta = 1 / 1.5, k = 1 - eta * eta * (1 - cos * cos);
      const c = eta * cos - Math.sqrt(k), rx = c * (-s / len), rz = -eta + c * cos;
      a[i] = Math.abs(rx / rz) * (.55 + h(t)); mx = Math.max(mx, a[i]);
    }
    for (let i = 0; i <= n; i++) a[i] /= mx;
    return t => { t = clamp(t, 0, 1) * n; const i = Math.min(n - 1, t | 0); return lerp(a[i], a[i + 1], t - i); };
  })();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* карта преломления: считаются только углы, стороны растягиваются */
  function map(w, h, r, bz) {
    const key = w + 'x' + h + '_' + r + '_' + bz; let u = maps.get(key); if (u) return u;
    const q = Math.ceil(Math.max(r, bz)) + 1, T = q * 2 + 2, tc = canvas(T, T), tx = tc.getContext('2d'), im = tx.createImageData(T, T), D = im.data;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const px = x + .5, py = y + .5, ax = px < q ? px - q : px > T - q ? px - (T - q) : 0, ay = py < q ? py - q : py > T - q ? py - (T - q) : 0;
      const l = Math.hypot(ax, ay), d = q - l, m = l > 0 && d < bz ? PROF(d / bz) : 0, i = (y * T + x) * 4;
      D[i] = Math.round(127.5 - (l ? ax / l : 0) * m * 127); D[i + 1] = Math.round(127.5 - (l ? ay / l : 0) * m * 127); const e = clamp(1 - d / (bz * 1.02), 0, 1); D[i + 2] = Math.round(255 * Math.min(1, e * e * (3 - 2 * e) * 1.7)); D[i + 3] = 255;
    }
    tx.putImageData(im, 0, 0);
    const c = canvas(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const X = [[0, q, 0, q], [q, 2, q, w - q * 2], [q + 2, q, w - q, q]], Y = [[0, q, 0, q], [q, 2, q, h - q * 2], [q + 2, q, h - q, q]];
    for (const a of X) for (const b of Y) if (a[3] > 0 && b[3] > 0) g.drawImage(tc, a[0], b[0], a[1], b[1], a[2], b[2], a[3], b[3]);
    u = c.toDataURL(); if (maps.size > 30) maps.delete(maps.keys().next().value); maps.set(key, u); return u;
  }

  /* блик по кромке: свет сверху слева, отражение — в противоположном углу */
  function rim(r, bz, small, th, big) {
    const P = PAL[th || 'g'], key = r + '_' + bz + (small ? 's' : '') + (th || 'g') + (big ? 'L' : ''); let o = rims.get(key); if (o) return o;
    const q = Math.ceil(Math.max(r, small ? 8 : 20)) + 1, T = (q * 2 + 2) * dpr, c = canvas(T, T), g = c.getContext('2d'), im = g.createImageData(T, T), D = im.data;
    const lx = -.55, ly = -.835, S = q * 2 + 2, soft = big ? bz * 1.1 : small ? bz * .5 : 16, lw = big ? 1.7 : 1.15;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const px = (x + .5) / dpr, py = (y + .5) / dpr;
      /* расстояние до края берём по настоящему скруглению */
      const bx = px < r ? px - r : px > S - r ? px - (S - r) : 0, by = py < r ? py - r : py > S - r ? py - (S - r) : 0, bl = Math.hypot(bx, by);
      const d = bx && by ? r - bl : Math.min(px, py, S - px, S - py); if (d < -.6) continue;
      let nx, ny; if (bx && by) { nx = bx / bl; ny = by / bl; } else { const m = Math.min(px, py, S - px, S - py); nx = m === px ? -1 : m === S - px ? 1 : 0; ny = nx ? 0 : m === py ? -1 : 1; }
      const dot = nx * lx + ny * ly, hi = Math.pow(Math.max(0, dot), 3), lo = Math.pow(Math.max(0, -dot), 3), dd = Math.max(0, d);
      const line = Math.exp(-Math.pow(dd / lw, 2)), in2 = Math.exp(-Math.pow((dd - 2.6) / 1.1, 2));
      const gl = Math.exp(-dd / (soft * .38)) * (.05 + P.sf * hi + (big ? P.sf * 1.9 : P.sf * .85) * lo);
      const wb = line * P.ba, wh = line * P.ha * hi + in2 * .12 * hi, wl = line * P.la * lo + in2 * .1 * lo, w = wb + wh + wl + gl;
      /* у толстого стекла за светлой линией идёт тонкая тёмная — видно, что у края есть толщина */
      const dk = Math.exp(-Math.pow((dd - 4.2) / 1.7, 2)) * P.dk * (1 - .55 * (hi + lo));
      const a = clamp(w + dk, 0, 1), i = (y * T + x) * 4, k = w / Math.max(.001, w + dk), cover = clamp(d + .5, 0, 1);
      const tint = Math.exp(-Math.pow((dd - 3) / 2, 2)) * .22, cx = nx * .8 - ny * .3;
      const sh = hi / Math.max(.001, hi + lo), mix = n => { const g0 = P.h[n] * sh + P.l[n] * (1 - sh); return (P.b[n] * wb + g0 * (wh + wl) + (hi + lo > .02 ? g0 : P.b[n]) * gl) / Math.max(.001, w); };
      D[i] = clamp(mix(0) * k * (1 - tint * Math.max(0, -cx)), 0, 255); D[i + 1] = clamp(mix(1) * k * (1 - tint * .35 * Math.max(0, cx)), 0, 255); D[i + 2] = mix(2) * Math.min(1, k + .06); D[i + 3] = 255 * a * cover;
    }
    g.putImageData(im, 0, 0); o = { u: 'url(' + c.toDataURL() + ')', s: q * dpr, w: q }; rims.set(key, o); return o;
  }

  const ns = 'http://www.w3.org/2000/svg';
  function filter(w, h, r, bz, sc, blur, sat, split) {
    const key = [w, h, r, bz, sc, blur, sat, split].join('_'); let id = filters.get(key);
    if (id) { filters.delete(key); filters.set(key, id); return id; }
    if (!box) { box = document.createElementNS(ns, 'svg'); box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none'; document.body.appendChild(box); }
    id = 'lgf' + (++seq); const f = document.createElementNS(ns, 'filter');
    for (const [k, v] of Object.entries({ id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, v);
    const src = (blur >= 3 || !blur) ? 'SourceGraphic' : 'b', dis = (s, res) => '<feDisplacementMap in="' + src + '" in2="m" scale="' + s.toFixed(1) + '" xChannelSelector="R" yChannelSelector="G" result="' + res + '"/>';
    const ch = (i, res, m) => '<feColorMatrix in="' + i + '" values="' + m + '" result="' + res + '"/>';
    /* у окон середина матовая, а кромка — прозрачная линза: видно, как под ней изгибается космос */
    const two = blur >= 3, fine = two ? 0 : blur; /* у окон — меньше проходов: резкая кромка берётся прямо из картинки */
    f.innerHTML = '<feImage href="' + map(w, h, r, bz) + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/>'
      + (fine ? '<feGaussianBlur in="SourceGraphic" stdDeviation="' + fine + '" edgeMode="duplicate" result="b"/>' : '')
      + (split ? dis(sc * 1.09, 'd1') + dis(sc, 'd2') + dis(sc * .91, 'd3') + ch('d1', 'c1', '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch('d2', 'c2', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch('d3', 'c3', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0')
        + '<feBlend in="c1" in2="c2" mode="screen" result="e"/><feBlend in="e" in2="c3" mode="screen" result="d"/>' : dis(sc, 'd'))
      + (two ? '<feGaussianBlur in="SourceGraphic" stdDeviation="' + blur + '" edgeMode="duplicate" result="fr"/>' + ch('m', 'k', '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0')
        + '<feComposite in="d" in2="k" operator="in" result="ed"/><feMerge result="d"><feMergeNode in="fr"/><feMergeNode in="ed"/></feMerge>' : '')
      + '<feColorMatrix in="d" type="saturate" values="' + sat + '"/>';
    box.appendChild(f); filters.set(key, id);
    if (filters.size > 28) { const [k0, i0] = filters.entries().next().value; filters.delete(k0); const o = document.getElementById(i0); if (o) o.remove(); }
    return id;
  }
  /* «Баланс» на телефоне: кнопки без живого размытия — оно пересчитывалось каждый кадр даже на пустой карте */
  const btnLevel = () => quality() === 'eco' || (has('rf-lite') && quality() === 'balanced') ? 0 : level();
  const level = () => { const q = quality(); return !can || q === 'eco' || (slow && !ultra()) ? 0 : ultra() || (q === 'high' && !has('rf-lite')) ? 2 : 1; };
  const clear = () => { if (!glassOn()) return .3; const v = parseFloat(R.style.getPropertyValue('--lg-t')); return isFinite(v) ? v : .55; };
  function radius(el, w, h) { const v = getComputedStyle(el).borderTopLeftRadius; let n = parseFloat(v) || 0; if (/%/.test(v)) n = n / 100 * Math.min(w, h); return Math.round(Math.min(n, w / 2, h / 2)); }

  function apply(el, win) {
    if (!el.isConnected) return; const th = theme();
    const w = el.offsetWidth, h = el.offsetHeight; if (w < 12 || h < 12) return;
    let lv = win ? level() : btnLevel(); if (lv === 2 && w * h > 260000 && !ultra()) lv = 1; /* большим окнам радужная кромка не нужна — она втрое дороже */
    const r = radius(el, w, h), t = clear(), side = Math.min(w, h);
    const bz = Math.round(win ? Math.min(30, side * .3) : side * .42), blur = win ? Math.round(lerp(15, 3, t) * 2) / 2 : Math.round(lerp(3, .6, t) * 2) / 2;
    const sig = [w, h, r, lv, blur, th].join('_'); if (el.__lgx === sig) return; el.__lgx = sig;
    const o = rim(r, bz, !win, th), s = el.style;
    s.setProperty('--lg-rim', o.u); s.setProperty('--lg-rs', o.s); s.setProperty('--lg-rw', o.w + 'px');
    if (lv) s.setProperty('--lg-ref', 'url(#' + filter(w, h, r, bz, win ? 58 : Math.round(side * .62), blur, win ? 1.7 : 1.6, lv === 2) + ')'); else s.removeProperty('--lg-ref');
    el.classList.add(win ? 'lgx-w' : 'lgx-b'); el.classList.toggle('lgx-r', !!lv);
  }
  /* капля переключателя вкладок: линза, под которой надписи выгибаются */
  function drop(n, w, h, r, th) {
    th = th === 'g' || !th ? theme() : th; const lv = level(); w = Math.round(w); h = Math.round(h); if (w < 12 || h < 12) return;
    const rr = Math.round(Math.min(parseFloat(r) || 0, w / 2, h / 2)), id = lv && filter(w, h, rr, Math.round(h * .46), Math.round(h * .62), 0, 1.25, lv === 2), o = rim(rr, Math.round(h * .5), true, th, true);
    n.classList.add('lgx-d'); if (id) n.style.setProperty('--lg-ref', 'url(#' + id + ')'); n.style.setProperty('--lg-rim', o.u); n.style.setProperty('--lg-rs', o.s); n.style.setProperty('--lg-rw', o.w + 'px');
  }
  const seen = new WeakSet(); let ro = null, pend = new Set(), tm = 0;
  const flush = () => { tm = 0; for (const el of pend) { if (el.classList.contains('lg-fly')) continue; apply(el, el.matches(WIN)); } pend.clear(); };
  const later = (el, ms) => { pend.add(el); clearTimeout(tm); tm = setTimeout(flush, ms || 140); };
  function scan() {
    if (!ro) ro = new ResizeObserver(es => { for (const e of es) later(e.target); });
    document.querySelectorAll(WIN + ',' + BTN).forEach(el => { if (seen.has(el)) return; seen.add(el); ro.observe(el); });
  }
  function refresh() { scan(); document.querySelectorAll(WIN + ',' + BTN).forEach(el => later(el, 60)); }
  let was = '';
  new MutationObserver(() => { const s = theme() + quality() + ultra() + clear() + has('rf-lite'); if (s !== was) { was = s; refresh(); } }).observe(R, { attributes: true, attributeFilter: ['class', 'data-quality', 'data-ultra', 'style'] });
  refresh(); setInterval(scan, 2500);
  return { apply, drop, refresh, level, isWin: el => el.matches(WIN) };
})();

/* ======================= LIQ ======================= */
const LIQ = (() => {
  const rm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const on = () => !has('fx-off') && !rm() && !!Element.prototype.animate;
  const AK = () => { const v = parseFloat(getComputedStyle(R).getPropertyValue('--ak')); return isFinite(v) && v > 0 ? v : 1; };
  const CTRL = '.hd-chip,.hd-orb,.hd-pad,#comm-btn,#user-badge,#streak-btn,button,a,[onclick],[role=button],.ml-row,.lk-m';
  let tap = null;
  document.addEventListener('pointerdown', e => { const el = e.target && e.target.closest ? e.target.closest(CTRL) : null; tap = { x: e.clientX, y: e.clientY, t: performance.now(), el }; }, { capture: true, passive: true });
  function rectOf(el) { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < -20 || r.top > innerHeight + 20 || r.right < -20 || r.left > innerWidth + 20) return null; let q = 12; try { q = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0; if (/%/.test(getComputedStyle(el).borderTopLeftRadius)) q = Math.min(r.width, r.height) / 2; } catch (e) {} return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, q: Math.min(q, r.width / 2, r.height / 2), el }; }
  function origin(win) {
    if (!tap || performance.now() - tap.t > 1500) return null;
    const el = tap.el;
    if (el && el.isConnected && !win.contains(el)) { const o = rectOf(el); if (o && o.w <= 300 && o.h <= 170) return o; }
    return { x: tap.x, y: tap.y, w: 40, h: 40, q: 20, el: null };
  }
  const vis = e => e.style.display !== 'none' && getComputedStyle(e).display !== 'none', cls = c => e => e.classList.contains(c);
  const W = [
    ['#settings-popup', null, cls('open')], ['#ml-win', '.ml-box', cls('on')], ['#games-tablet-overlay', '.tablet-shell', cls('on')],
    ['#admin-panel', null, cls('open')], ['#sk-win', '.sk-box', cls('on')], ['#sk-rw', '.sk-box', cls('on')],
    ['#radio-win', '.rd-box', cls('on')], ['.modal-overlay', '.modal', vis], ['#planet-dialog', '.planet-dialog-inner', vis],
    ['#lv-sheet', '.lv-card', cls('on')], ['#lk-menu', '.lk-msheet', cls('on')],
    ['#nyt-sheet', '.nyt-card', cls('on')], ['#item-float-panel', null, cls('visible')]
  ];
  const BIG = '#ml-win,#admin-panel,.modal-overlay,#sk-win,#radio-win,#games-tablet-overlay';
  const OPEN = '#planet-dialog,#settings-popup,#ml-win,#games-tablet-overlay,#admin-panel,#sk-win,#sk-rw,#radio-win,.modal-overlay,#nyt-sheet';
  const boxOf = el => { const m = el.__liq; return m && m.box ? el.querySelector(m.box) : el; };
  const mo = new MutationObserver(recs => { const s = new Set(); for (const r of recs) { if (s.has(r.target)) continue; s.add(r.target); check(r.target); } });
  function attach() {
    for (const [sel, box, fn] of W) document.querySelectorAll(sel).forEach(el => { if (el.__liq) return; el.__liq = { box, fn, shown: false }; try { el.__liq.shown = !!fn(el); } catch (e) {} mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'] }); });
    /* страховка: кнопка не может остаться невидимой, если её окно закрыто */
    document.querySelectorAll('.lg-gone').forEach(b => { const w = b.__lgw; if (!w || !w.isConnected || !w.__liq || (!w.__liq.shown && !w.__liq.cA)) b.classList.remove('lg-gone'); });
  }
  function check(el) { const m = el.__liq; if (!m || m.lock) return; let now = false; try { now = !!m.fn(el); } catch (e) {} if (now === m.shown) return; m.shown = now; let any = false; document.querySelectorAll(OPEN).forEach(w => { if (w.__liq && w.__liq.shown) any = true; }); R.classList.toggle('lg-win', any); if (now) opened(el); else closed(el); }

  /* кнопка и окно — одно целое: пока окно открыто, кнопки на месте нет */
  const hide = (el, win) => { el.__lgw = win; el.classList.add('lg-gone'); };
  function back(el, k) {
    if (!el || !el.isConnected) return; el.classList.remove('lg-gone');
    try { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90 * k, easing: 'ease-out' }); el.animate([{ scale: '.9' }, { scale: '1.07 .97', offset: .45 }, { scale: '1' }], { duration: 260 * k, easing: 'ease-out' }); } catch (e) {}
    el.classList.remove('lg-src'); void el.offsetWidth; el.classList.add('lg-src'); clearTimeout(el.__lgs); el.__lgs = setTimeout(() => el.classList.remove('lg-src'), 800);
  }

  function geo(b, o) {
    const s = b.style, pt = s.transition, ptf = s.transform; s.transition = 'none'; s.transform = 'none';
    const r = b.getBoundingClientRect(); s.transform = ptf; let q = 0; try { q = parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0; } catch (e) {}
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { pt, r, cx, cy, q, base: ptf, f: o || { x: cx, y: cy + 24, w: Math.min(90, r.width * .3), h: Math.min(70, r.height * .3), q: 18 } };
  }
  /* пружина: быстро разгоняется, чуть-чуть проскакивает и встаёт */
  const spring = p => { p = clamp(p, 0, 1); const e = 1 - Math.exp(-7.4 * p) * (Math.cos(4.6 * p) + 7.4 / 4.6 * Math.sin(4.6 * p)); return p >= 1 ? 1 : e; };
  const slip = p => { p = clamp(p, 0, 1); return p < .5 ? 4 * p * p * p * .92 + p * .08 : 1 - Math.pow(-2 * p + 2, 3) / 2 * .98 - (1 - p) * .02; };
  const px = v => v.toFixed(2) + 'px';
  /* окно в полёте: видимая часть — прямоугольник между кнопкой и окном, содержимое уменьшено целиком, без искажений */
  function frame(G, e, eL) {
    const { r, f } = G, hor = Math.abs(f.x - G.cx) > Math.abs(f.y - G.cy), eW = hor ? eL : e, eH = hor ? e : eL;
    const w = Math.max(6, lerp(f.w, r.width, eW)), h = Math.max(6, lerp(f.h, r.height, eH)), s = Math.max(w / r.width, h / r.height);
    const ix = Math.max(0, (r.width - w / s) / 2), iy = Math.max(0, (r.height - h / s) / 2), q = Math.min(lerp(f.q, G.q, clamp(e, 0, 1)), w / 2, h / 2) / s;
    return { transform: 'translate(' + px(lerp(f.x, G.cx, e) - G.cx) + ',' + px(lerp(f.y, G.cy, e) - G.cy) + ') scale(' + s.toFixed(4) + ')', clipPath: 'inset(' + px(iy) + ' ' + px(ix) + ' round ' + px(q) + ')' };
  }
  const N = 18;
  function opened(el) {
    const m = el.__liq; if (m.cA) stop(el);
    const b = boxOf(el); if (!b) return;
    m.org = origin(b); el.style.visibility = '';
    if (GLASS.level() && !ultra() && el.matches(BIG)) R.classList.add('rf-paused');
    if (!on()) { if (GLASS.isWin(b)) GLASS.apply(b, true); return; }
    const G = geo(b, m.org); if (!G.r.width || !G.r.height) { b.style.transition = G.pt; return; }
    const k = AK(), kf = [], pto = b.style.transformOrigin;
    for (let i = 0; i <= N; i++) { const p = i / N, o = frame(G, spring(p), spring(p * 1.13)); o.offset = p; o.opacity = clamp(p * 9, 0, 1); kf.push(o); }
    b.style.transformOrigin = '50% 50%'; b.classList.add('lg-mi', 'lg-fly'); el.classList.add('lg-opening');
    if (m.org && m.org.el) hide(m.org.el, el);
    const a = b.animate(kf, { duration: 300 * k }); m.oA = a;
    const done = () => { if (m.oA !== a) return; m.oA = null; b.style.transition = G.pt; b.style.transformOrigin = pto; if (GLASS.isWin(b)) GLASS.apply(b, true); b.classList.remove('lg-mi', 'lg-fly'); el.classList.remove('lg-opening'); };
    a.onfinish = done; a.oncancel = done;
  }
  function closed(el) {
    const m = el.__liq, src = m.org && m.org.el; if (!on()) { if (src) src.classList.remove('lg-gone'); return; }
    if (m.oA) { const a = m.oA; try { a.cancel(); a.oncancel && a.oncancel(); } catch (e) {} }
    let t = src && src.isConnected ? rectOf(src) : null; const real = !!t; if (!t && m.org) t = Object.assign({}, m.org, { el: null });
    el.classList.add('lg-closing'); const b = boxOf(el);
    if (!b) { el.classList.remove('lg-closing'); if (src) back(src, 1); return; }
    const G = geo(b, t); if (!G.r.width || !G.r.height) { b.style.transition = G.pt; el.classList.remove('lg-closing'); if (src) back(src, 1); return; }
    const k = AK(), kf = []; for (let i = 0; i <= N; i++) { const p = i / N, e = 1 - slip(p), o = frame(G, e, 1 - slip(p * 1.08)); o.offset = p; o.opacity = p < .8 ? 1 : 1 - (p - .8) / .2 * .95; kf.push(o); }
    m.cP = { pt: G.pt, pto: b.style.transformOrigin, tf: b.style.transform }; b.style.transformOrigin = '50% 50%'; b.classList.add('lg-mo', 'lg-fly'); m.cB = b;
    const sh = el.querySelector(':scope>.ml-shade,:scope>.sk-shade,:scope>.rd-shade,:scope>.lk-mshade'); m.cS = null;
    if (sh) try { m.cS = sh.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190 * k, fill: 'forwards' }); } catch (e) {}
    const a = b.animate(kf, { duration: 220 * k, fill: 'forwards' }); m.cA = a;
    if (src) m.cT = setTimeout(() => { if (m.cA === a) back(src, k); }, (real ? 178 : 60) * k);
    a.onfinish = () => { if (m.cA === a) stop(el); };
  }
  function stop(el) {
    const m = el.__liq, a = m.cA, b = m.cB; m.cA = null; clearTimeout(m.cT); if (!a) return;
    if (!m.shown) { el.style.visibility = 'hidden'; requestAnimationFrame(() => requestAnimationFrame(() => { if (!m.shown) el.style.visibility = ''; })); if (m.org && m.org.el) m.org.el.classList.remove('lg-gone'); }
    if (b) { b.classList.remove('lg-fly', 'lg-mo'); if (m.cP) { b.style.transition = m.cP.pt; b.style.transformOrigin = m.cP.pto; } }
    el.classList.remove('lg-closing'); try { a.cancel(); } catch (e) {} if (m.cS) try { m.cS.cancel(); } catch (e) {} m.cS = m.cB = null;
  }
  attach(); setInterval(attach, 2500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  /* окна, которые создаются на лету */
  new MutationObserver(rs => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && (n.id || n.classList.contains('modal-overlay'))) { attach(); if (n.__liq && n.__liq.shown) { n.__liq.shown = false; check(n); } return; } }).observe(document.body, { childList: true });
  return { attach, _W: W };
})();
window.GLASS = GLASS; window.LIQ = LIQ;
})();
