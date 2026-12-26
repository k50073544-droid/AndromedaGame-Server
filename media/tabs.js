/* Живая подложка вкладок.
   Подложка выбранной вкладки — отдельный элемент: плавно переезжает за выбором, а если её зажать, поднимается каплей-линзой
   и едет за пальцем или мышью; отпустил — встаёт на ближайшую вкладку. Работает во всех оформлениях. */
(() => {
'use strict';
const R = document.documentElement, has = c => R.classList.contains(c), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GROUPS = [['.us-seg', 'button'], ['#quality>div', 'button'], ['#sn-lv', 'button'], ['.cz-btns', 'button'], ['.modal-tabs', '.modal-tab'], ['.bg-type-tabs', '.bg-type-tab'], ['.stars-tabs', '.stars-tab'],
  ['.lv-tabs', '.lv-tab'], ['.lv-seg', 'button'], ['.ml-tabs', 'button'], ['.ml-seg', 'button'], ['.am-tabs', 'button'], ['.admin-tabs', '.admin-tab'], ['.seg', 'button'], ['.rd-modes', 'button']];
const ACT = e => e.classList.contains('active') || e.classList.contains('on') || e.getAttribute('aria-checked') === 'true' || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true';
const theme = () => has('god-theme') ? 'd' : has('lg-on') ? 'g' : has('ny-on') ? 'n' : 'c';
const still = () => { if (has('fx-off')) return true; try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const AK = () => { const v = parseFloat(R.style.getPropertyValue('--ak')); return isFinite(v) && v > 0 ? v : 1; };
const live = new Set(), last = new Map(); let raf = 0, tPrev = 0, drag = null, swallow = 0, tapAt = 0, tapIn = null;

const items = g => [...g.el.children].filter(c => c !== g.pill && c.matches(g.sel) && c.offsetParent !== null);
const box = e => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight });
function radius(b) { const t = theme(); const h = b.h; return t === 'c' ? 9 : t === 'n' ? 12 : t === 'd' ? 11 : h > 42 && b.w < h * 1.9 ? 17 : h / 2; }

function make(el, sel) {
  const p = document.createElement('i'); p.className = 'tp'; p.setAttribute('aria-hidden', 'true');
  const g = { el, sel, pill: p, s: { x: 0, y: 0, w: 0, h: 0 }, v: { x: 0, y: 0, w: 0, h: 0 }, t: null, lift: 0, liftV: 0, liftT: 0, cur: null, ok: false };
  g.key = [...el.children].filter(c => c.matches(sel)).map(c => (c.textContent || '').replace(/[\d\s()✓]+/g, '')).join('|'); el.__tp = g;
  /* слушатель только на самих вкладках, чтобы не замедлять прокрутку сайта */
  el.addEventListener('touchmove', e => { if (drag && drag.on && e.cancelable) e.preventDefault(); }, { passive: false });
  sync(g, true);
}
/* где сейчас выбранная вкладка */
function sync(g, first) {
  if (!g.el.isConnected) { live.delete(g); return; }
  /* окно закрыто: вкладок не видно, но подложку не снимаем — иначе при новом открытии она пропадала */
  if (g.ok && !g.el.offsetWidth) { g.hid = true; return; } if (g.hid) { g.hid = false; g.snap = true; }
  const it = items(g), on = it.filter(ACT);
  if (it.length < 2 || on.length !== 1) { if (g.ok) { g.ok = false; g.el.classList.remove('tp-on'); g.pill.remove(); it.forEach(e => { e.removeAttribute('data-tp'); e.removeAttribute('data-tph'); }); } if (it.length) g.cur = null; live.add(g); return; }
  if (!g.ok) { g.ok = true; g.el.classList.add('tp-on'); g.el.appendChild(g.pill); g.snap = true; } else if (g.pill.parentNode !== g.el) g.el.appendChild(g.pill);
  it.forEach(e => { if (!e.hasAttribute('data-tp')) e.setAttribute('data-tp', ''); });
  live.add(g); const b = box(on[0]); if (!b.w) return; const moved = g.cur && g.cur !== on[0]; g.cur = on[0];
  if (first && last.has(g.key)) { const o = last.get(g.key); if (performance.now() - o.t < 900 && it.length === o.n) { Object.assign(g.s, o.b); g.snap = false; } }
  if (!drag || drag.g !== g) { g.t = b; mark(g, on[0]); if (moved && tapIn === g.key && performance.now() - tapAt < 700) { g.liftT = .75; useLens(g); } }
  g.n = it.length; g.r = radius(b); g.el.style.setProperty('--tpr', g.r + 'px');
  if (g.snap || still()) { g.snap = false; Object.assign(g.s, b); g.v = { x: 0, y: 0, w: 0, h: 0 }; g.lift = g.liftT = 0; paint(g); } else run();
}
function mark(g, el) { for (const e of g.el.children) if (e.hasAttribute('data-tph') && e !== el) e.removeAttribute('data-tph'); if (el && !el.hasAttribute('data-tph')) el.setAttribute('data-tph', ''); }

/* капля-линза: одна на всю страницу, лежит поверх надписей — они преломляются под ней */
let lens = null, lensG = null, LW = 0, LH = 0;
function useLens(g) {
  if (lensG === g && lens && lens.style.visibility !== 'hidden') return; if (!lens) { lens = document.createElement('i'); lens.className = 'tp-lens'; lens.setAttribute('aria-hidden', 'true'); document.body.appendChild(lens); }
  lensG = g; const b = g.cur ? box(g.cur) : g.t; const w = Math.round((b.w * .5 + g.s.w * .5) / 2) * 2, h = Math.round(b.h / 2) * 2; g.lw = w; LW = Math.min(w + 12, Math.round(w * 1.16) + 4); LH = Math.round(h * 1.2) + 4;
  const r = theme() === 'g' ? (h > 42 && w < h * 1.9 ? 21 : LH / 2) : g.r + 4; lens.className = 'tp-lens t-' + theme();
  lens.style.cssText = 'width:' + LW + 'px;height:' + LH + 'px;border-radius:' + r + 'px;opacity:0';
  if (window.GLASS) GLASS.drop(lens, LW, LH, r + 'px', theme());
}
function paint(g) {
  const s = g.s, p = g.pill.style; p.width = s.w.toFixed(1) + 'px'; p.height = s.h.toFixed(1) + 'px'; p.transform = 'translate(' + s.x.toFixed(2) + 'px,' + s.y.toFixed(2) + 'px)';
  const L = clamp(g.lift, 0, 1.15); p.opacity = L > .02 && lensG === g ? clamp(1 - L * 1.5, 0, 1).toFixed(3) : '1';
  if (lensG === g && lens) {
    if (L <= .015 && !g.liftT) { lens.style.opacity = '0'; lens.style.visibility = 'hidden'; lensG = null; return; }
    const r = g.el.getBoundingClientRect(), k = r.width / (g.el.offsetWidth || 1), vx = clamp(g.v.x / 2600, -.24, .24), vy = clamp(g.v.y / 2600, -.2, .2);
    const cx = r.left + (g.el.clientLeft + s.x + s.w / 2) * k, cy = r.top + (g.el.clientTop + s.y + s.h / 2) * k;
    const base = .86 + .14 * L, sx = s.w / (g.lw || s.w) * base * (1 + Math.abs(vx) - Math.abs(vy) * .5), sy = base * (1 + Math.abs(vy) - Math.abs(vx) * .5);
    lens.style.visibility = 'visible'; lens.style.opacity = clamp(L * 2.4, 0, 1).toFixed(3);
    lens.style.transform = 'translate(' + (cx - LW / 2).toFixed(2) + 'px,' + (cy - LH / 2).toFixed(2) + 'px) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
  }
}
function run() { if (!raf) { tPrev = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(now) {
  raf = 0; const ak = AK(); let dt = clamp((now - tPrev) / 1000, .001, .05) / ak, busy = false; tPrev = now;
  for (const g of live) {
    if (!g.ok || !g.t || !g.el.isConnected) { if (!g.el.isConnected) { live.delete(g); if (lensG === g) { lensG = null; lens.style.opacity = '0'; } } continue; }
    const dr = drag && drag.g === g && drag.on, K = dr ? 900 : 330, C = dr ? 48 : 30; let d = 0;
    for (let n = Math.ceil(dt / .008), h = dt / n; n--;) for (const a of ['x', 'y', 'w', 'h']) { g.v[a] += (K * (g.t[a] - g.s[a]) - C * g.v[a]) * h; g.s[a] += g.v[a] * h; }
    for (const a of ['x', 'y', 'w', 'h']) d = Math.max(d, Math.abs(g.t[a] - g.s[a]), Math.abs(g.v[a]) * .02);
    if (!dr && g.liftT && d < Math.max(3, g.s.w * .12)) g.liftT = 0;
    const lk = g.liftT > g.lift ? 620 : 300, lc = g.liftT > g.lift ? 38 : 30; for (let n = Math.ceil(dt / .008), h = dt / n; n--;) { g.liftV += (lk * (g.liftT - g.lift) - lc * g.liftV) * h; g.lift = Math.max(0, g.lift + g.liftV * h); }
    if (d < .25 && Math.abs(g.liftT - g.lift) < .012 && !dr) { Object.assign(g.s, g.t); g.v = { x: 0, y: 0, w: 0, h: 0 }; g.lift = g.liftT; g.liftV = 0; paint(g); } else { busy = true; paint(g); }
  }
  if (busy) run();
}

/* ---------- зажать и перетащить ---------- */
const nearest = (g, x, y) => { let b = null, m = 1e9; for (const e of items(g)) { if (e.disabled) continue; const o = box(e), d = Math.hypot(x - (o.x + o.w / 2), (y - (o.y + o.h / 2)) * 1.4); if (d < m) { m = d; b = e; } } return b; };
const local = (g, e) => { const r = g.el.getBoundingClientRect(), k = r.width / (g.el.offsetWidth || 1) || 1; return { x: (e.clientX - r.left) / k - g.el.clientLeft, y: (e.clientY - r.top) / k - g.el.clientTop }; };
function start(e) {
  const D = drag; if (!D || D.on) return; const g = D.g; D.on = true; clearTimeout(D.tm); useLens(g); g.liftT = 1; g.w0 = g.s.w; g.h0 = g.s.h;
  const p = D.p; D.dx = D.own ? clamp(g.s.x + g.s.w / 2 - D.p0.x, -g.s.w / 2, g.s.w / 2) : 0; D.dy = D.own ? g.s.y + g.s.h / 2 - D.p0.y : 0;
  g.el.classList.add('tp-drag'); try { g.el.setPointerCapture(D.id); } catch (_) {} move(p);
}
function move(p) {
  const D = drag, g = D.g, it = items(g).map(box); if (!it.length) return; const w = g.w0, h = g.h0;
  const x0 = Math.min(...it.map(b => b.x)), x1 = Math.max(...it.map(b => b.x + b.w)), y0 = Math.min(...it.map(b => b.y)), y1 = Math.max(...it.map(b => b.y + b.h));
  /* за край капля тянется чуть-чуть, как резинка */
  const soft = (v, a, b) => v < a ? a - Math.min(9, (a - v) * .12) : v > b ? b + Math.min(9, (v - b) * .12) : v;
  const cx = soft(p.x + D.dx, x0 + w / 2, x1 - w / 2), cy = soft(p.y + D.dy, y0 + h / 2, y1 - h / 2);
  g.t = { x: cx - w / 2, y: cy - h / 2, w, h }; const n = nearest(g, cx, cy); if (n) { D.near = n; mark(g, n); } run();
}
document.addEventListener('pointerdown', e => {
  if (e.button > 0 || !e.target.closest) return; const el = e.target.closest('.tp-on'); if (!el || !el.__tp) return; const g = el.__tp, b = e.target.closest('[data-tp]'); if (!b || b.parentElement !== el || b.disabled) return;
  tapAt = performance.now(); tapIn = g.key; if (still()) return; const p = local(g, e);
  drag = { g, id: e.pointerId, p, p0: p, sx: e.clientX, sy: e.clientY, own: b === g.cur, on: false, near: null };
  drag.tm = setTimeout(() => start(), drag.own ? 90 : 190);
}, { capture: true, passive: true });
document.addEventListener('pointermove', e => {
  const D = drag; if (!D || e.pointerId !== D.id) return; D.p = local(D.g, e); if (D.on) { move(D.p); return; }
  const dx = Math.abs(e.clientX - D.sx), dy = Math.abs(e.clientY - D.sy); if (dx > 5 && dx > dy) start(); else if (dy > 10) { clearTimeout(D.tm); drag = null; }
}, { capture: true, passive: true });
function end(ok) {
  const D = drag; if (!D) return; drag = null; clearTimeout(D.tm); if (!D.on) return; const g = D.g; g.el.classList.remove('tp-drag'); swallow = performance.now(); tapAt = 0;
  const n = ok ? D.near : null; if (n && n !== g.cur && n.isConnected) { const c = g.cur; g.t = box(n); last.set(g.key, { b: Object.assign({}, g.s), t: performance.now(), n: items(g).length }); swallow = 0; n.click(); swallow = performance.now(); setTimeout(() => { if (g.cur === c) sync(g); }, 60); } else { g.t = g.cur && box(g.cur); mark(g, g.cur); }
  g.liftT = 0; run();
}
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) end(true); }, true);
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) end(false); }, true);
addEventListener('blur', () => end(false));
document.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); }, true);
document.addEventListener('click', e => { if (e.isTrusted && swallow && performance.now() - swallow < 350 && e.target.closest && e.target.closest('.tp-on')) { e.stopPropagation(); e.preventDefault(); } swallow = 0; }, true);

/* ---------- слежение ---------- */
const mo = new MutationObserver(rs => { const s = new Set(); for (const r of rs) { if (r.type === 'attributes' && (r.target.__tp || r.target.classList.contains('tp'))) continue; const el = r.target.__tp ? r.target : r.target.parentElement; if (el && el.__tp && !(r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(n => n.classList && n.classList.contains('tp')))) s.add(el.__tp); } for (const g of s) sync(g); });
const ro = new ResizeObserver(es => { for (const e of es) { const g = e.target.__tp; if (g && !(drag && drag.g === g)) { const b = g.cur && g.cur.isConnected && box(g.cur); if (!b || !b.w || g.hid || !g.ok || !g.t || b.w !== g.t.w || b.x !== g.t.x || b.y !== g.t.y || b.h !== g.t.h) { g.snap = !g.liftT; sync(g); } } } });
let pend = 0;
function scan() { pend = 0;
  for (const g of live) if (!g.el.isConnected) { if (g.ok && g.s.w && g.n) last.set(g.key, { b: Object.assign({}, g.s), t: performance.now(), n: g.n }); live.delete(g); }
  for (const [c, i] of GROUPS) document.querySelectorAll(c).forEach(el => { if (el.__tp) return; make(el, i); mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-checked', 'aria-pressed', 'aria-selected', 'style'] }); ro.observe(el); }); }
/* вкладки, которые перерисовываются вместе с содержимым: новая подложка стартует с места старой */
const later = () => { if (!pend) pend = requestAnimationFrame(scan); };
document.addEventListener('click', later); new MutationObserver(rs => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.firstElementChild) { later(); return; } }).observe(document.body, { childList: true, subtree: true });
let was = ''; new MutationObserver(() => { const t = theme(); if (t !== was) { was = t; setTimeout(() => { for (const g of live) { g.snap = true; sync(g); } }, 30); } }).observe(R, { attributes: true, attributeFilter: ['class'] });
was = theme(); scan(); window.TABPILL = { scan, live };
})();
