/* TheAndrameda Universe — зимний снег с физикой.
   Снег не просто идёт поверх сайта: он ложится на верхние края кнопок, карточек, окон, планшета и его вкладок,
   копится сугробами, сползает с краёв, взлетает от пальца/курсора и падает ниже.
   Подключение: <script src="media/snow.js" defer></script>. Настройки появляются в ⚙️ Настройки сайта. */
(function () {
  'use strict';
  if (window.SNOW) return;

  /* ---------- хранилище и настройки ---------- */
  var LS = {
    g: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    s: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var rmq = null; try { rmq = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  var on = LS.g('snow_on'); on = on === null ? !(rmq && rmq.matches) : on === '1';
  var level = +LS.g('snow_lv'); if (!(level >= 1 && level <= 3)) level = 2;
  var stick = LS.g('snow_st') !== '0' && document.documentElement.dataset.quality==='high';

  var root = document.documentElement;
  var coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) {}
  var cores = navigator.hardwareConcurrency || 4;
  var weak = coarse || cores <= 4;

  /* ---------- холсты ---------- */
  var cvF, cvP, cf, cp, vw = 0, vh = 0, dpr = 1;
  function mkCanvas(z) {
    var c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;pointer-events:none;z-index:' + z + ';display:none';
    c.setAttribute('aria-hidden', 'true');
    return c;
  }
  function mount() {
    if (cvF) return;
    cvP = mkCanvas(2147482990); cvF = mkCanvas(2147483000);
    cvP.id = 'snow-piles'; cvF.id = 'snow-flakes';
    document.body.appendChild(cvP); document.body.appendChild(cvF);
    cp = cvP.getContext('2d'); cf = cvF.getContext('2d');
    resize();
  }
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, root.dataset.quality==='balanced' ? 1 : weak ? 1.25 : 1.5) * (Q < 0.6 ? 0.8 : 1);
    if (!cvF) return;
    [cvF, cvP].forEach(function (c) { c.width = Math.max(2, Math.round(vw * dpr)); c.height = Math.max(2, Math.round(vh * dpr)); });
    pileDirty = true; gridDirty = true;
  }

  /* ---------- спрайты: настоящие снежинки-кристаллы, мягкие точки, боке, искры ---------- */
  var spr = [];
  function rnd(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  function crystal(seed) {
    var s = 72, c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'), h = s / 2, rr = rnd(seed), L = s * 0.4, i, k;
    g.translate(h, h); g.lineCap = 'round'; g.lineJoin = 'round';
    var b1 = 0.34 + rr() * 0.14, b2 = 0.62 + rr() * 0.1, bl1 = 0.26 + rr() * 0.12, bl2 = 0.16 + rr() * 0.1, tri = rr() < 0.4, plate = rr() < 0.5, ba = 0.75 + rr() * 0.3;
    var glow = g.createRadialGradient(0, 0, 0, 0, 0, h);
    glow.addColorStop(0, 'rgba(210,235,255,.42)'); glow.addColorStop(0.5, 'rgba(190,225,255,.12)'); glow.addColorStop(1, 'rgba(190,225,255,0)');
    g.fillStyle = glow; g.fillRect(-h, -h, s, s);
    if (plate) { g.beginPath(); for (i = 0; i < 6; i++) { var a0 = i * Math.PI / 3; g.lineTo(Math.cos(a0) * L * 0.3, Math.sin(a0) * L * 0.3); } g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); }
    g.shadowColor = 'rgba(170,220,255,.95)'; g.shadowBlur = s * 0.07;
    g.strokeStyle = 'rgba(255,255,255,.98)';
    for (i = 0; i < 6; i++) {
      g.save(); g.rotate(i * Math.PI / 3);
      g.lineWidth = s * 0.062; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke();
      g.lineWidth = s * 0.042;
      [[b1, bl1], [b2, bl2]].forEach(function (br) {
        for (k = -1; k <= 1; k += 2) { g.beginPath(); g.moveTo(L * br[0], 0); g.lineTo(L * br[0] + Math.cos(ba) * L * br[1], k * Math.sin(ba) * L * br[1]); g.stroke(); }
      });
      if (tri) { g.beginPath(); g.moveTo(L * 0.88, -L * 0.07); g.lineTo(L, 0); g.lineTo(L * 0.88, L * 0.07); g.stroke(); }
      g.restore();
    }
    g.shadowBlur = 0; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, s * 0.045, 0, 6.3); g.fill();
    return c;
  }
  function blob(s, soft) {
    var c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'), h = s / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,' + (soft ? 0.55 : 1) + ')'); gr.addColorStop(soft ? 0.3 : 0.4, 'rgba(255,255,255,' + (soft ? 0.38 : 0.85) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s); return c;
  }
  function sparkleSpr() {
    var s = 48, c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'), h = s / 2;
    var gr = g.createRadialGradient(h, h, 0, h, h, h * 0.5); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(200,230,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath(); g.moveTo(h, 1); g.quadraticCurveTo(h + 1.6, h - 1.6, s - 1, h); g.quadraticCurveTo(h + 1.6, h + 1.6, h, s - 1); g.quadraticCurveTo(h - 1.6, h + 1.6, 1, h); g.quadraticCurveTo(h - 1.6, h - 1.6, h, 1); g.fill();
    return c;
  }
  function mkSprites() {
    for (var i = 0; i < 6; i++) spr.push(crystal(101 + i * 37));   /* 0..5 — кристаллы */
    spr.push(blob(16, false));                                       /* 6 — маленькая точка */
    spr.push(blob(32, false));                                       /* 7 — точка побольше */
    spr.push(blob(64, true));                                        /* 8 — размытое боке (ближний план) */
    spr.push(sparkleSpr());                                          /* 9 — искорка на сугробе */
  }

  /* ---------- снежинки (массивы для скорости) ---------- */
  var MAX = 560, n = 0, amb = 0, Q = 1;
  var X = new Float32Array(MAX), Y = new Float32Array(MAX), VX = new Float32Array(MAX), VY = new Float32Array(MAX),
    R = new Float32Array(MAX), PH = new Float32Array(MAX), FR = new Float32Array(MAX), SW = new Float32Array(MAX),
    SP = new Float32Array(MAX), AL = new Float32Array(MAX), TTL = new Float32Array(MAX),
    ROT = new Float32Array(MAX), OM = new Float32Array(MAX), TB = new Float32Array(MAX), TBF = new Float32Array(MAX),
    K = new Uint8Array(MAX), LY = new Uint8Array(MAX), SPR = new Uint8Array(MAX);
  var LV = [{ amb: 70, gain: 1.0 }, { amb: 130, gain: 1.5 }, { amb: 240, gain: 2.3 }];

  function targetAmb() {
    var area = Math.min(1.25, Math.max(0.45, (vw * vh) / (1280 * 800)));
    return Math.round(LV[level - 1].amb * area * (weak ? 0.75 : 1) * Q);
  }
  function addAmb(fresh) {
    if (n >= MAX) return;
    var i = n++, q = Math.random(), kind = q < 0.5 ? 1 : 0;
    K[i] = kind; LY[i] = 0;
    if (kind === 1) {                                   /* ближние — крупные снежинки-кристаллы, падают на уступы */
      R[i] = 1.9 + Math.random() * 1.5; SP[i] = 36 + Math.random() * 30; AL[i] = 0.92; SPR[i] = (Math.random() * 6) | 0;
      var z = Math.random(); LY[i] = z < 0.5 ? 0 : z < 0.8 ? 1 : 2;
    } else if (q < 0.58) {                              /* редкие размытые «боке» на переднем плане */
      R[i] = 5 + Math.random() * 5; SP[i] = 100 + Math.random() * 70; AL[i] = 0.16 + Math.random() * 0.12; SPR[i] = 8;
    } else if (q < 0.8) {                               /* дальние мелкие кристаллы */
      R[i] = 1.3 + Math.random() * 0.8; SP[i] = 20 + Math.random() * 18; AL[i] = 0.62; SPR[i] = (Math.random() * 6) | 0;
    } else {                                            /* дальняя пыль */
      R[i] = 0.7 + Math.random() * 0.7; SP[i] = 18 + Math.random() * 18; AL[i] = 0.5; SPR[i] = Math.random() < 0.5 ? 6 : 7;
    }
    X[i] = Math.random() * (vw + 60) - 30; Y[i] = fresh ? Math.random() * vh : -12 - Math.random() * 40;
    VX[i] = 0; VY[i] = SP[i];
    PH[i] = Math.random() * 6.28; FR[i] = 0.6 + Math.random() * 1.3; SW[i] = 6 + Math.random() * 16; TTL[i] = 0;
    ROT[i] = Math.random() * 6.28; OM[i] = (Math.random() - 0.5) * 1.6; TB[i] = Math.random() * 6.28; TBF[i] = 0.8 + Math.random() * 1.6;
    amb++;
  }
  function addDebris(x, y, vx, vy, r) {
    if (n >= MAX) return;
    var i = n++;
    K[i] = 2; LY[i] = 0; R[i] = r; SP[i] = 55; AL[i] = 0.95; SPR[i] = r > 1.7 ? (Math.random() * 6) | 0 : 7;
    X[i] = x; Y[i] = y; VX[i] = vx; VY[i] = vy; PH[i] = Math.random() * 6.28; FR[i] = 1 + Math.random(); SW[i] = 4; TTL[i] = 7;
    ROT[i] = Math.random() * 6.28; OM[i] = (Math.random() - 0.5) * 6; TB[i] = Math.random() * 6.28; TBF[i] = 2 + Math.random() * 3;
  }
  var puffLeft = 0;
  function addPuff(x, y, vx) {                          /* лёгкое облачко снежной пыли при приземлении */
    if (n >= MAX || puffLeft <= 0) return; puffLeft--;
    var i = n++;
    K[i] = 3; LY[i] = 0; R[i] = 0.9 + Math.random() * 0.9; SP[i] = 0; AL[i] = 0.8; SPR[i] = 7;
    X[i] = x; Y[i] = y; VX[i] = vx + (Math.random() - 0.5) * 34; VY[i] = -14 - Math.random() * 26; PH[i] = 0; FR[i] = 1; SW[i] = 0; TTL[i] = 0.5 + Math.random() * 0.35;
    ROT[i] = 0; OM[i] = 0; TB[i] = 0; TBF[i] = 0;
  }
  function kill(i) {
    if (K[i] < 2) amb--;
    var l = --n;
    if (i !== l) {
      X[i] = X[l]; Y[i] = Y[l]; VX[i] = VX[l]; VY[i] = VY[l]; R[i] = R[l]; PH[i] = PH[l]; FR[i] = FR[l]; SW[i] = SW[l];
      SP[i] = SP[l]; AL[i] = AL[l]; TTL[i] = TTL[l]; K[i] = K[l]; LY[i] = LY[l];
      ROT[i] = ROT[l]; OM[i] = OM[l]; TB[i] = TB[l]; TBF[i] = TBF[l]; SPR[i] = SPR[l];
    }
  }

  /* ---------- уступы (края интерфейса, где лежит снег) ---------- */
  var CW = 5;                     /* ширина столбика сугроба, px */
  var ledges = [];                /* активные уступы */
  var byEl = new Map();
  var grid = new Map(), gridDirty = true, pileDirty = true;
  var SKIP = { HTML: 1, BODY: 1, HEAD: 1, SCRIPT: 1, STYLE: 1, CANVAS: 1, IMG: 1, VIDEO: 1, IFRAME: 1, SVG: 1, PATH: 1, LINK: 1, META: 1, BR: 1, HR: 1, OPTION: 1, NOSCRIPT: 1, AUDIO: 1 };
  var passNo = 0, passList = [], passPos = 0, passActive = false, lastPassEnd = 0, rescanAt = 0;
  var fastFrames = 0;

  function alphaOf(c) {
    if (!c || c === 'transparent') return 0;
    var m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return 1;
    var p = m[1].split(/[ ,\/]+/).filter(Boolean);
    return p.length > 3 ? parseFloat(p[3]) : 1;
  }
  function radiusOf(v, w) {
    if (!v) return 0; var f = parseFloat(v); if (!isFinite(f)) return 0;
    return /%/.test(v) ? f / 100 * w : f;
  }
  function qualify(el) {
    if (SKIP[el.tagName] || el === cvF || el === cvP) return null;
    /* на самой ёлке снег не лежит: её аура, остров и игрушки не считаются уступами */
    if (el.closest && el.closest('#nyt-layer')) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 38 || r.height < 16 || r.top < 5 || r.top > vh - 22 || r.right < 8 || r.left > vw - 8) return null;
    if (r.width > vw * 0.93 && r.height > vh * 0.8) return null;
    var cs = getComputedStyle(el), w = r.width, rs = cs;
    if (cs.visibility !== 'visible' || +cs.opacity < 0.35) return null;
    var pe = cs.pointerEvents === 'none';
    var bfOf = function (c) { return (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none'); };
    var vis = alphaOf(cs.backgroundColor) >= 0.05 || (cs.backgroundImage && cs.backgroundImage !== 'none') || bfOf(cs);
    var surf = vis ||
      (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) > 0.1) ||
      (cs.boxShadow && cs.boxShadow !== 'none');
    /* стеклянное оформление: «стекло» часто нарисовано псевдоэлементом ::before/::after */
    if (!surf && w >= 80 && r.height >= 24) {
      for (var pi = 0; pi < 2 && !surf; pi++) {
        var pc = getComputedStyle(el, pi ? '::after' : '::before');
        if (pc.content !== 'none' && pc.content !== 'normal' && (pc.position === 'absolute' || pc.position === 'fixed') &&
          (alphaOf(pc.backgroundColor) >= 0.05 || (pc.backgroundImage && pc.backgroundImage !== 'none') || bfOf(pc)) &&
          parseFloat(pc.width) >= w * 0.6) { surf = true; vis = true; rs = pc; }
      }
    }
    if (!surf) return null;
    if (pe && !vis) return null;                    /* чисто декоративные слои без заливки пропускаем */
    var hit = el;
    if (pe) { hit = el.parentElement; while (hit && getComputedStyle(hit).pointerEvents === 'none') hit = hit.parentElement; if (!hit) hit = el; }
    return { r: r, hit: hit, rL: Math.min(radiusOf(rs.borderTopLeftRadius, w), w / 2, r.height / 2, 26), rR: Math.min(radiusOf(rs.borderTopRightRadius, w), w / 2, r.height / 2, 26) };
  }
  function computeOff(L) {
    for (var i = 0; i < L.n; i++) {
      var dx = (i + 0.5) * L.cw, o = 0, rl = L.rL, rr = L.rR, t;
      if (rl > 1 && dx < rl) { t = rl - dx; o = rl - Math.sqrt(Math.max(0, rl * rl - t * t)); }
      var dx2 = L.w - dx;
      if (rr > 1 && dx2 < rr) { t = rr - dx2; var o2 = rr - Math.sqrt(Math.max(0, rr * rr - t * t)); if (o2 > o) o = o2; }
      L.off[i] = o;
    }
  }
  function mkLedge(el, q) {
    var r = q.r, nn = Math.max(2, Math.ceil(r.width / CW));
    var L = {
      el: el, hit: q.hit || el, x0: r.left, x1: r.right, top: r.top, w: r.width, n: nn, cw: r.width / nn, rL: q.rL, rR: q.rR,
      h: new Float32Array(nn), off: new Float32Array(nn), vis: new Uint8Array(nn), depth: 0, seen: passNo,
      total: 0, act: false, hide: false, visAt: 0, cap: 8
    };
    L.cap = capOf(L); computeOff(L);
    var p = el.parentElement;
    while (p) { var P = byEl.get(p); if (P) { L.depth = Math.min(2, P.depth + 1); break; } p = p.parentElement; }
    return L;
  }
  function capOf(L) { return Math.max(5, Math.min(weak ? 13 : 17, 4 + L.w * 0.03)); }
  function resizeCols(L, w) {
    var nn = Math.max(2, Math.ceil(w / CW)), h2 = new Float32Array(nn);
    for (var i = 0; i < nn; i++) { var s = Math.min(L.n - 1, Math.floor(i / nn * L.n)); h2[i] = L.h[s]; }
    L.h = h2; L.n = nn; L.cw = w / nn; L.off = new Float32Array(nn); L.vis = new Uint8Array(nn); L.w = w; L.cap = capOf(L);
    computeOff(L); L.visAt = 0;
  }
  function overlapDup(q, el) {
    var r = q.r;
    for (var i = 0; i < ledges.length; i++) {
      var L = ledges[i];
      if (Math.abs(L.top - r.top) < 6) {
        var ov = Math.min(L.x1, r.right) - Math.max(L.x0, r.left);
        if (ov > 0.6 * Math.min(L.w, r.width) && L.el !== el) return true;
      }
    }
    return false;
  }
  function removeLedge(L, quiet) {
    var i = ledges.indexOf(L); if (i >= 0) ledges.splice(i, 1);
    byEl.delete(L.el);
    if (!quiet && L.total > 2) releasePile(L);
    gridDirty = true; pileDirty = true;
  }
  function releasePile(L) {
    var made = 0, step = Math.max(1, Math.floor(L.n / 7));
    for (var i = 0; i < L.n && made < 8; i += step) {
      if (L.h[i] > 1.2 && L.vis[i]) {
        addDebris(L.x0 + (i + 0.5) * L.cw, L.top + L.off[i] - L.h[i], (Math.random() - 0.5) * 30, 5, 1.4 + Math.min(1.3, L.h[i] * 0.12)); made++;
      }
    }
  }

  /* постепенный обход всех элементов страницы: ищем, где может лежать снег */
  function startPass() {
    passList = Array.prototype.slice.call(document.body.getElementsByTagName('*'));
    passPos = 0; passActive = true; passNo++;
  }
  function stepPass(budget) {
    if (!passActive) return;
    var end = Math.min(passList.length, passPos + budget);
    for (; passPos < end; passPos++) {
      var el = passList[passPos], L = byEl.get(el);
      if (!el.isConnected) continue;
      var q = qualify(el);
      if (!q) continue;
      if (L) { L.seen = passNo; continue; }
      if (ledges.length >= (weak ? 90 : 150)) continue;
      if (overlapDup(q, el)) continue;
      L = mkLedge(el, q); ledges.push(L); byEl.set(el, L); gridDirty = true;
    }
    if (passPos >= passList.length) {
      passActive = false; lastPassEnd = performance.now();
      for (var i = ledges.length - 1; i >= 0; i--) {
        var Lg = ledges[i];
        if (Lg.seen < passNo || !Lg.el.isConnected) removeLedge(Lg);
      }
      passList = [];
    }
  }

  /* положение уступов и видимость (не закрыт ли край другим окном) */
  function syncRects() {
    for (var i = ledges.length - 1; i >= 0; i--) {
      var L = ledges[i];
      if (!L.el.isConnected) { removeLedge(L); continue; }
      var r = L.el.getBoundingClientRect();
      if (r.width < 8 || r.height < 6) { L.hide = true; continue; }
      var hid = r.top < 2 || r.top > vh - 8 || r.right < 0 || r.left > vw;
      if (hid !== L.hide) { L.hide = hid; pileDirty = true; }
      if (Math.abs(r.left - L.x0) > 0.4 || Math.abs(r.top - L.top) > 0.4 || Math.abs(r.width - L.w) > 0.6) {
        if (Math.abs(r.width - L.w) > 0.6) resizeCols(L, r.width);
        L.x0 = r.left; L.x1 = r.right; L.top = r.top; L.w = r.width; gridDirty = true; pileDirty = true;
      }
    }
  }
  function updVis(L) {
    var el = L.hit, ng = Math.ceil(L.n / 8), changed = false;
    for (var g = 0; g < ng; g++) {
      var c0 = g * 8, c1 = Math.min(L.n, c0 + 8), cm = (c0 + c1) >> 1;
      var x = L.x0 + (cm + 0.5) * L.cw, y = L.top + L.off[cm] + 3, v = 0;
      if (!L.hide && x > 0 && x < vw && y > 0 && y < vh) {
        var hit = document.elementFromPoint(x, y);
        v = hit && (hit === el || el.contains(hit)) ? 1 : 0;
      }
      for (var c = c0; c < c1; c++) { if (L.vis[c] !== v) { L.vis[c] = v; changed = true; } }
    }
    if (changed) pileDirty = true;
    L.visAt = performance.now();
  }
  var visRR = 0;
  function stepVis(budget, force) {
    var now = performance.now(), done = 0, cnt = ledges.length;
    for (var k = 0; k < cnt && done < budget; k++) {
      visRR = (visRR + 1) % cnt; var L = ledges[visRR];
      if (force || now - L.visAt > (fastFrames > 0 ? 160 : 900)) { updVis(L); done++; }
    }
  }

  function buildGrid() {
    grid.clear();
    for (var i = 0; i < ledges.length; i++) {
      var L = ledges[i], a = Math.floor((L.x0 - 2) / 96), b = Math.floor((L.x1 + 2) / 96);
      for (var c = a; c <= b; c++) { var l = grid.get(c); if (!l) grid.set(c, l = []); l.push(L); }
    }
    gridDirty = false;
  }

  /* ---------- сугробы: добавить, осесть, осыпаться ---------- */
  function addSnow(L, c, vol) {
    var h = L.h, nn = L.n;
    h[c] += vol * 0.5;
    if (c > 0) h[c - 1] += vol * 0.25; else h[c] += vol * 0.25;
    if (c < nn - 1) h[c + 1] += vol * 0.25; else h[c] += vol * 0.25;
    L.act = true; L.total += vol; pileDirty = true;
  }
  var SLOPE = 2.4;
  function settle(L) {
    var h = L.h, nn = L.n, cap = L.cap, moved = false, i, d, t;
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < nn - 1; i++) {
        d = h[i] - h[i + 1];
        if (d > SLOPE) { t = (d - SLOPE) * 0.3; h[i] -= t; h[i + 1] += t; moved = true; }
        else if (d < -SLOPE) { t = (-d - SLOPE) * 0.3; h[i + 1] -= t; h[i] += t; moved = true; }
      }
    }
    for (i = 0; i < nn; i++) {
      if (h[i] > cap) {
        var ex = h[i] - cap; h[i] = cap;
        if (i > 0 && i < nn - 1) { h[i - 1] += ex * 0.5; h[i + 1] += ex * 0.5; }
        else if (i === 0 && nn > 1) h[1] += ex * 0.5;
        else if (nn > 1) h[nn - 2] += ex * 0.5;
        moved = true;
      }
    }
    /* на краю сугроб свешивается и падает вниз */
    var ec = cap * 0.55, side;
    for (side = 0; side < 2; side++) {
      var e = side ? nn - 1 : 0;
      if (h[e] > ec) {
        t = (h[e] - ec) * 0.6; h[e] -= t; moved = true;
        if (t > 0.5 && L.vis[e] && Math.random() < 0.3)
          addDebris((side ? L.x1 + 2 : L.x0 - 2) + (Math.random() - 0.5) * 6, L.top + L.off[e] - h[e], (side ? 1 : -1) * (6 + Math.random() * 14), 8, 1.2 + Math.random() * 1.0);
      }
    }
    var tot = 0; for (i = 0; i < nn; i++) { if (h[i] < 0) h[i] = 0; tot += h[i]; }
    L.total = tot; L.sum = tot;
    L.act = moved; if (moved) pileDirty = true;
  }

  /* ---------- удаление снега пальцем / курсором ---------- */
  var debLeft = 0;
  function wipe(x0, y0, x1, y1, vx, vy) {
    if (!stick || !ledges.length) return;
    var len = Math.hypot(x1 - x0, y1 - y0); if (len < 1.5) return;
    var steps = Math.max(1, Math.ceil(len / 8)), spd = Math.min(1600, Math.hypot(vx, vy));
    var rad = 15 + Math.min(20, spd * 0.018);
    for (var s = 0; s <= steps; s++) {
      var px = x0 + (x1 - x0) * s / steps, py = y0 + (y1 - y0) * s / steps;
      var lst = grid.get(Math.floor(px / 96)); if (!lst) continue;
      for (var k = 0; k < lst.length; k++) {
        var L = lst[k]; if (L.hide || px < L.x0 - rad * 0.5 || px > L.x1 + rad * 0.5) continue;
        var cc = Math.floor((px - L.x0) / L.cw); if (cc < 0) cc = 0; if (cc >= L.n) cc = L.n - 1;
        var base = L.top + L.off[cc], topY = base - L.h[cc];
        if (py < topY - 14 || py > base + 10) continue;
        var rc = Math.ceil(rad / L.cw), removed = 0;
        for (var c = Math.max(0, cc - rc); c <= Math.min(L.n - 1, cc + rc); c++) {
          if (!L.vis[c]) continue;
          var fall = 1 - Math.abs(c - cc) / (rc + 1), take = L.h[c] * (0.5 + 0.45 * fall);
          if (take > 0.05) { L.h[c] -= take; removed += take; }
        }
        if (removed > 0.1) {
          L.act = true; pileDirty = true;
          var cnt = Math.min(7, Math.ceil(removed / 1.6));
          for (var d = 0; d < cnt && debLeft > 0; d++) {
            debLeft--;
            addDebris(px + (Math.random() - 0.5) * rad, Math.min(py, base) - 1 - Math.random() * 4,
              vx * 0.3 + (Math.random() - 0.5) * 70, -20 + vy * 0.18 - Math.random() * 70, 1.1 + Math.random() * 1.5);
          }
        }
      }
    }
  }
  function shake(target) {
    if (!stick) return;
    for (var i = 0; i < ledges.length; i++) {
      var L = ledges[i]; if (L.hide || !L.el.contains(target)) continue;
      var any = false;
      for (var c = 0; c < L.n; c++) {
        if (!L.vis[c] || L.h[c] < 0.4) continue;
        var take = L.h[c] * (0.35 + Math.random() * 0.3); L.h[c] -= take; any = true;
        if (Math.random() < 0.28 && debLeft > 0) {
          debLeft--; addDebris(L.x0 + (c + 0.5) * L.cw, L.top + L.off[c] - L.h[c] - 1, (Math.random() - 0.5) * 60, -30 - Math.random() * 50, 1.2 + Math.random() * 1.4);
        }
      }
      if (any) { L.act = true; pileDirty = true; }
    }
  }
  function blow(x, y, vx, vy) {
    var sp = Math.min(900, Math.hypot(vx, vy)); if (sp < 120) return;
    for (var i = 0; i < n; i++) {
      var dx = X[i] - x, dy = Y[i] - y, d2 = dx * dx + dy * dy;
      if (d2 < 6400) { var f = (1 - Math.sqrt(d2) / 80) * 0.14; VX[i] += Math.max(-150, Math.min(150, vx * f)); VY[i] += Math.max(-60, Math.min(60, vy * f)); }
    }
  }
  var lx = null, ly = 0, lt = 0;
  function pmove(x, y) {
    var now = performance.now();
    if (lx !== null) {
      var dt = Math.max(8, now - lt), vx = (x - lx) / dt * 1000, vy = (y - ly) / dt * 1000;
      wipe(lx, ly, x, y, vx, vy); blow(x, y, vx, vy);
    }
    lx = x; ly = y; lt = now;
  }
  function bindInput() {
    window.addEventListener('pointermove', function (e) {
      if (!on || paused || e.pointerType === 'touch') return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (evs && evs.length > 1) for (var i = 0; i < evs.length; i++) pmove(evs[i].clientX, evs[i].clientY); else pmove(e.clientX, e.clientY);
    }, { passive: true, capture: true });
    window.addEventListener('touchmove', function (e) {
      if (!on || paused || !e.touches.length) return; pmove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true, capture: true });
    function reset() { lx = null; }
    window.addEventListener('touchend', reset, { passive: true, capture: true });
    window.addEventListener('touchcancel', reset, { passive: true, capture: true });
    window.addEventListener('pointerleave', reset, { passive: true });
    window.addEventListener('touchstart', function (e) { if (on && !paused && e.touches.length) { lx = null; shake(e.target); } }, { passive: true, capture: true });
    window.addEventListener('mousedown', function (e) { if (on && !paused) shake(e.target); }, { passive: true, capture: true });
  }

  /* ---------- рисование сугробов ---------- */
  function drawRun(L, i, j) {
    var h = L.h, cw = L.cw, k, x, ys = [], xs = [], bs = [];
    for (k = i; k < j; k++) {
      var a = k > i ? h[k - 1] : 0, b = k < j - 1 ? h[k + 1] : 0;
      var hs = (a + 2 * h[k] + b) / 4;
      xs.push(L.x0 + (k + 0.5) * cw);
      var base = L.top + L.off[k] + 1.6;
      bs.push(base); ys.push(base - hs);
    }
    var m = xs.length, x0 = L.x0 + i * cw, x1 = L.x0 + j * cw;
    var minY = 1e9, maxB = -1e9; for (k = 0; k < m; k++) { if (ys[k] < minY) minY = ys[k]; if (bs[k] > maxB) maxB = bs[k]; }
    var gr = cp.createLinearGradient(0, minY, 0, maxB + 1);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#f1f7fe'); gr.addColorStop(0.75, '#d6e6f6'); gr.addColorStop(1, '#a9c4e0');
    cp.beginPath();
    cp.moveTo(x0, bs[0]);
    cp.lineTo(xs[0], ys[0]);
    for (k = 1; k < m; k++) cp.quadraticCurveTo(xs[k - 1], ys[k - 1], (xs[k - 1] + xs[k]) / 2, (ys[k - 1] + ys[k]) / 2);
    cp.quadraticCurveTo(xs[m - 1], ys[m - 1], x1, bs[m - 1]);
    for (k = m - 1; k >= 0; k--) cp.lineTo(xs[k], bs[k]);
    cp.closePath();
    cp.fillStyle = gr; cp.fill();
    cp.beginPath(); cp.moveTo(x0, bs[0]); cp.lineTo(xs[0], ys[0]);
    for (k = 1; k < m; k++) cp.quadraticCurveTo(xs[k - 1], ys[k - 1], (xs[k - 1] + xs[k]) / 2, (ys[k - 1] + ys[k]) / 2);
    cp.quadraticCurveTo(xs[m - 1], ys[m - 1], x1, bs[m - 1]);
    cp.save(); cp.strokeStyle = 'rgba(170,215,255,.28)'; cp.lineWidth = 4; cp.lineJoin = 'round'; cp.stroke(); cp.restore();
    cp.strokeStyle = 'rgba(255,255,255,1)'; cp.lineWidth = 1.4; cp.stroke();
  }
  function drawPiles() {
    cp.setTransform(dpr, 0, 0, dpr, 0, 0); cp.clearRect(0, 0, vw, vh);
    if (!stick) return;
    for (var q = 0; q < ledges.length; q++) {
      var L = ledges[q]; if (L.hide || !(L.sum > 0.25)) continue;
      var i = 0;
      while (i < L.n) {
        if (!L.vis[i] || L.h[i] < 0.12) { i++; continue; }
        var j = i; while (j < L.n && L.vis[j] && L.h[j] >= 0.12) j++;
        drawRun(L, i, j); i = j;
      }
    }
    pileDirty = false;
  }

  /* ---------- главный цикл ---------- */
  var raf = 0, tPrev = 0, tWind = 0, gust = 0, gustAt = 4, tSet = 0, tPile = 0, frame = 0, slowT = 0, fastT = 0, ema = 16;
  var paused = false, running = false, pcx = 0, pcy = 0, panUntil = 0;

  function loop(ts) {
    raf = 0; if (!on || paused) { running = false; return; }
    if(root.dataset.quality==='balanced' && tPrev && ts-tPrev<32){raf=requestAnimationFrame(loop);return;}
    if (!tPrev) tPrev = ts;
    var dt = Math.min(0.05, (ts - tPrev) / 1000); tPrev = ts; if (dt <= 0) dt = 0.016;
    frame++;
    /* автоподстройка под слабое устройство */
    ema = ema * 0.94 + dt * 1000 * 0.06;
    if (ema > 27) { slowT += dt; fastT = 0; if (slowT > 3 && Q > 0.35) { Q = Math.max(0.35, Q * 0.82); slowT = 0; if (Q < 0.6) resize(); } }
    else if (ema < 19) { fastT += dt; slowT = 0; if (fastT > 8 && Q < 1) { Q = Math.min(1, Q * 1.1); fastT = 0; } }
    else { slowT = 0; fastT = 0; }

    var now = performance.now();
    /* ветер */
    tWind += dt; gustAt -= dt;
    if (gustAt <= 0) { gust = (Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 60); gustAt = 7 + Math.random() * 14; }
    gust *= Math.exp(-dt / 2.4);
    var wind = Math.sin(tWind * 0.13) * 14 + Math.sin(tWind * 0.37 + 1) * 8 + gust;

    /* пока двигают карту — не сканируем страницу (это тормозит перетаскивание) */
    try { if (cam.x !== pcx || cam.y !== pcy) { pcx = cam.x; pcy = cam.y; panUntil = now + 450; } } catch (e) {}
    var panning = now < panUntil;
    /* уступы */
    if (stick) {
      if (!panning) {
        if (!passActive && now - lastPassEnd > 2500 || (rescanAt && now >= rescanAt && !passActive)) { startPass(); rescanAt = 0; }
        stepPass(weak ? 110 : 170);
      }
      if (fastFrames > 0 || frame % (panning ? 8 : 3) === 0) syncRects();
      if (fastFrames > 0) fastFrames--;
      stepVis(weak ? 4 : 7, false);
      if (gridDirty) buildGrid();
      if (now - tSet > 70) {
        tSet = now;
        for (var a = 0; a < ledges.length; a++) { var Lg = ledges[a]; if (Lg.act || Lg.sum === undefined) settle(Lg); }
      }
    }
    debLeft = 14;

    /* число снежинок */
    var want = targetAmb();
    while (amb < want && n < MAX - 40) addAmb(false);
    var gain = LV[level - 1].gain;

    cf.setTransform(dpr, 0, 0, dpr, 0, 0); cf.clearRect(0, 0, vw, vh);
    puffLeft = 10; var fancy = Q >= 0.45, swirl = tWind * 0.6;
    for (var i = n - 1; i >= 0; i--) {
      var kind = K[i], x = X[i], y = Y[i], r = R[i], a;
      PH[i] += dt * FR[i];
      if (kind === 2) {
        VY[i] += 240 * dt; if (VY[i] > 95) VY[i] += (95 - VY[i]) * Math.min(1, dt * 4);
        VX[i] += (wind * 0.5 - VX[i]) * Math.min(1, dt * 1.2);
        TTL[i] -= dt; ROT[i] += OM[i] * dt;
      } else if (kind === 3) {
        VY[i] += 40 * dt; VX[i] *= 1 - Math.min(1, dt * 2.2); TTL[i] -= dt;
      } else {
        var vxT = wind * (kind ? 1 : 0.6) + Math.sin(PH[i]) * SW[i] + Math.sin(y * 0.011 + swirl + X[i] * 0.004) * 11;
        VX[i] += (vxT - VX[i]) * Math.min(1, dt * 1.5);
        VY[i] += (SP[i] + Math.cos(PH[i] * 0.7) * 6 - VY[i]) * Math.min(1, dt * 1.8);
        ROT[i] += (OM[i] + VX[i] * 0.004) * dt;
      }
      var ny = y + VY[i] * dt, nx = x + VX[i] * dt;
      if ((kind === 1 || kind === 2) && stick && ledges.length) {
        var lst = grid.get(Math.floor(nx / 96)), landed = false;
        if (lst) {
          var ly0 = LY[i];
          for (var k = 0; k < lst.length; k++) {
            var L = lst[k];
            if (L.hide || L.depth < ly0 || nx < L.x0 || nx > L.x1) continue;
            var c = Math.floor((nx - L.x0) / L.cw); if (c < 0) c = 0; else if (c >= L.n) c = L.n - 1;
            if (!L.vis[c]) continue;
            var sy = L.top + L.off[c] - L.h[c];
            if (y <= sy + 0.6 && ny >= sy) {
              if (L.h[c] < L.cap * 0.98) addSnow(L, c, r * r * 0.75 * gain);
              else {
                var dir = (c * 2 < L.n) ? -1 : 1, cc = c;
                for (var s2 = 0; s2 < 6; s2++) { cc += dir; if (cc < 0 || cc >= L.n) break; if (L.h[cc] < L.cap * 0.9) { addSnow(L, cc, r * r * 0.75 * gain); break; } }
              }
              if (fancy && Math.random() < 0.45) { addPuff(nx, sy - 0.5, VX[i] * 0.3); if (Math.random() < 0.5) addPuff(nx, sy - 0.5, VX[i] * 0.3); }
              landed = true; break;
            }
          }
        }
        if (landed) { if (kind === 2) { kill(i); continue; } X[i] = Math.random() * (vw + 60) - 30; Y[i] = -8; VX[i] = 0; VY[i] = SP[i]; continue; }
      }
      X[i] = nx; Y[i] = ny;
      if (ny > vh + 14 || nx < -50 || nx > vw + 50 || (kind > 1 && TTL[i] <= 0)) {
        if (kind > 1) { kill(i); continue; }
        if (amb > want) { kill(i); continue; }
        X[i] = Math.random() * (vw + 60) - 30; Y[i] = -10 - Math.random() * 20; VX[i] = 0; VY[i] = SP[i]; continue;
      }
      a = AL[i];
      var si = SPR[i], sz;
      if (kind === 3) { a *= Math.max(0, TTL[i] / 0.5); if (a > 0.8) a = 0.8; sz = r * 2.6; }
      else if (si <= 5) {
        sz = r * (kind === 1 ? 6.2 : 6.6);
        if (kind === 1) a *= 0.82 + 0.18 * Math.sin(PH[i] * 2.3);                  /* мерцание граней */
      } else if (si === 8) sz = r * 2.2; else sz = r * 2.6;
      cf.globalAlpha = a;
      if (si <= 5 && fancy) {                                                         /* кристалл вращается и кувыркается */
        var co = Math.cos(ROT[i]), sn = Math.sin(ROT[i]), sy2 = 0.42 + 0.58 * Math.abs(Math.cos(TB[i] + PH[i] * TBF[i] * 0.5));
        cf.setTransform(dpr * co, dpr * sn, -dpr * sn * sy2, dpr * co * sy2, dpr * nx, dpr * ny);
        cf.drawImage(spr[si], -sz / 2, -sz / 2, sz, sz);
        cf.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else cf.drawImage(spr[si <= 5 ? 7 : si], nx - sz / 2, ny - sz / 2, sz, sz);
    }
    /* искорки на сугробах */
    if (stick && fancy && ledges.length) {
      cf.globalCompositeOperation = 'lighter';
      var tt = now * 0.001, cntS = 0;
      for (var q = 0; q < ledges.length && cntS < 28; q++) {
        var Ls = ledges[q]; if (Ls.hide || !(Ls.sum > 3)) continue;
        for (var m = 0; m < 2; m++) {
          var ph = Math.sin(tt * (0.7 + m * 0.37) + q * 1.9 + m * 3.1), tw = ph * ph * ph * ph; if (tw < 0.2) continue;
          var cs = (((q * 7 + m * 13 + Math.floor((tt * (0.7 + m * 0.37) + q * 1.9 + m * 3.1) / 3.14159)) * 37) % Ls.n + Ls.n) % Ls.n | 0;
          if (!Ls.vis[cs] || Ls.h[cs] < 1.2) continue;
          var spx = Ls.x0 + (cs + 0.5) * Ls.cw, spy = Ls.top + Ls.off[cs] - Ls.h[cs] * 0.8, ss = 6 + tw * 9;
          cf.globalAlpha = tw * 0.9; cf.drawImage(spr[9], spx - ss / 2, spy - ss / 2, ss, ss); cntS++;
        }
      }
      cf.globalCompositeOperation = 'source-over';
    }
    cf.globalAlpha = 1;
    if (pileDirty && now - tPile > (weak ? 70 : 40)) { tPile = now; drawPiles(); }
    raf = requestAnimationFrame(loop);
  }
  function start() {
    mount(); if (!spr.length) mkSprites();
    cvF.style.display = cvP.style.display = '';
    pileDirty = true; gridDirty = true;
    if (!running) { running = true; tPrev = 0; raf = requestAnimationFrame(loop); }
  }
  function stop() {
    running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (cvF) { cvF.style.display = cvP.style.display = 'none'; cf.clearRect(0, 0, cvF.width, cvF.height); cp.clearRect(0, 0, cvP.width, cvP.height); }
  }
  function apply() {
    if (on && !paused) { if (!cvF) mount(); start(); }
    else stop();
  }

  /* ---------- пауза (игры в iframe, бой с богом, анимации выключены) ---------- */
  function shouldPause() {
    if (document.hidden || root.dataset.quality==='eco' || root.classList.contains('rf-paused') || root.classList.contains('fx-off')) return true;
    if (document.fullscreenElement) return true;
    if (document.getElementById('gev-fight')) return true;
    try {
      var e = document.elementFromPoint(vw / 2, vh / 2);
      if (e && e.tagName === 'IFRAME') { var r = e.getBoundingClientRect(); if (r.width > vw * 0.6 && r.height > vh * 0.5) return true; }
    } catch (err) {}
    return false;
  }
  setInterval(function () {
    if (!on) return;
    var p = shouldPause();
    if (p !== paused) { paused = p; apply(); }
  }, 700);

  /* ---------- настройки в ⚙️ ---------- */
  function css() {
    if (document.getElementById('snow-css')) return;
    var s = document.createElement('style'); s.id = 'snow-css';
    s.textContent =
      '#snow-set{display:flex;flex-direction:column;gap:8px;padding-top:10px;margin-top:2px;border-top:1px solid var(--glass-border,rgba(255,255,255,.12))}' +
      '#snow-set .sn-h{font-size:10px;color:var(--text-dim,#94a3b8);letter-spacing:.4px}' +
      '.sn-sw{display:flex;align-items:center;justify-content:flex-start;gap:10px;margin:0;padding:0;width:100%;text-align:left;cursor:pointer;font-size:12px;color:var(--text-main,#e2e8f0);user-select:none;-webkit-tap-highlight-color:transparent}' +
      '.sn-sw input{position:absolute;opacity:0;pointer-events:none}' +
      '.sn-sw i{flex:0 0 36px;height:20px;border-radius:12px;background:rgba(148,163,184,.3);position:relative;transition:background .2s}' +
      '.sn-sw i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.4)}' +
      '.sn-sw input:checked+i{background:linear-gradient(135deg,#67e8f9,#3b82f6)}' +
      '.sn-sw input:checked+i::after{transform:translateX(16px)}' +
      '.sn-sw input:focus-visible+i{outline:2px solid #67e8f9;outline-offset:2px}' +
      '#sn-lv{display:flex;gap:4px;background:rgba(255,255,255,.05);border:1px solid var(--glass-border,rgba(255,255,255,.12));border-radius:10px;padding:3px}' +
      '#sn-lv button{flex:1;border:0;background:transparent;color:var(--text-dim,#94a3b8);font:inherit;font-size:11px;padding:6px 2px;border-radius:7px;cursor:pointer}' +
      '#sn-lv button[aria-checked=true]{background:rgba(103,232,249,.2);color:#ecfeff;box-shadow:inset 0 0 0 1px rgba(103,232,249,.5)}' +
      '#snow-set.off #sn-lv,#snow-set.off #sn-stw{opacity:.4;pointer-events:none}' +
      '#snow-set .sn-n{font-size:10px;color:var(--text-dim,#94a3b8);line-height:1.35}';
    document.head.appendChild(s);
  }
  function syncUI() {
    var w = document.getElementById('snow-set'); if (!w) return;
    w.classList.toggle('off', !on);
    var a = document.getElementById('sn-on'); if (a) a.checked = on;
    var b = document.getElementById('sn-st'); if (b) b.checked = stick;
    var bs = w.querySelectorAll('#sn-lv button');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-checked', +bs[i].dataset.l === level ? 'true' : 'false');
  }
  function buildUI() {
    if (document.getElementById('snow-set')) return true;
    var pop = document.getElementById('settings-popup'); if (!pop) return false;
    css();
    var w = document.createElement('div'); w.id = 'snow-set';
    w.innerHTML =
      '<div class="sn-h">❄️ ЗИМА</div>' +
      '<label class="sn-sw"><input type="checkbox" id="sn-on"><i></i><span>Снегопад</span></label>' +
      '<div id="sn-lv" role="radiogroup" aria-label="Сила снегопада"><button type="button" role="radio" data-l="1">Лёгкий</button><button type="button" role="radio" data-l="2">Обычный</button><button type="button" role="radio" data-l="3">Метель</button></div>' +
      '<label class="sn-sw" id="sn-stw"><input type="checkbox" id="sn-st"><i></i><span>Оседает на интерфейсе</span></label>' +
      '<button class="btn small" type="button" id="sn-clr" style="width:100%">🧹 Стряхнуть весь снег</button>' +
      '<div class="sn-n">Снег ложится на кнопки, окна и вкладки планшета. Смахни его пальцем или курсором.</div>';
    var anchor = document.getElementById('ui-style');
    if (anchor && anchor.parentNode === pop) anchor.insertAdjacentElement('afterend', w);
    else pop.insertBefore(w, pop.firstChild ? pop.firstChild.nextSibling : null);
    w.querySelector('#sn-on').addEventListener('change', function (e) { setOn(e.target.checked); });
    w.querySelector('#sn-st').addEventListener('change', function (e) { setStick(e.target.checked); });
    w.querySelector('#sn-clr').addEventListener('click', function () { clearSnow(true); });
    w.querySelector('#sn-lv').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setLevel(+b.dataset.l); });
    syncUI();
    return true;
  }

  /* ---------- API ---------- */
  function setOn(v) { on = !!v; LS.s('snow_on', on ? '1' : '0'); paused = on ? shouldPause() : false; apply(); syncUI(); }
  function setLevel(l) { level = Math.max(1, Math.min(3, l | 0)); LS.s('snow_lv', String(level)); syncUI(); }
  function setStick(v) { stick = !!v; LS.s('snow_st', stick ? '1' : '0'); if (!stick) clearSnow(false); pileDirty = true; syncUI(); }
  function clearSnow(fly) {
    for (var i = 0; i < ledges.length; i++) { var L = ledges[i]; if (fly && L.sum > 2) releasePile(L); L.h.fill(0); L.sum = 0; L.total = 0; L.act = false; }
    pileDirty = true;
  }
  window.SNOW = { setOn: setOn, setLevel: setLevel, setStick: setStick, clear: clearSnow, get on() { return on; }, get level() { return level; }, get stats() { return { flakes: n, ledges: ledges.length, Q: Q, ema: ema }; }, _L: ledges };

  /* ---------- запуск ---------- */
  function init() {
    mount(); mkSprites(); bindInput();
    function syncPause(){
      const p=shouldPause();if(p!==paused){paused=p;apply();}
    }
    window.addEventListener('qualitychange',function(){
      stick=root.dataset.quality==='high'&&LS.g('snow_st')!=='0';
      if(!stick)clearSnow(false);
      resize();syncUI();syncPause();
    });
    document.addEventListener('visibilitychange',syncPause);
    new MutationObserver(syncPause).observe(root,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize', function () { resize(); fastFrames = 40; rescanAt = performance.now() + 200; }, { passive: true });
    window.addEventListener('orientationchange', function () { setTimeout(resize, 250); }, { passive: true });
    var bump = function () { if(!stick||!on||paused)return; fastFrames = 40; for (var i = 0; i < ledges.length; i++) ledges[i].visAt = 0; };
    window.addEventListener('scroll', bump, { passive: true, capture: true });
    ['transitionrun', 'transitionend', 'animationstart', 'animationend'].forEach(function (t) { document.addEventListener(t, bump, { passive: true, capture: true }); });
    var mt = 0;
    try {
      new MutationObserver(function () {
        if(!stick||!on||paused)return;
        var now = performance.now(); if (now - mt < 350) return; mt = now;
        fastFrames = 30; if (!rescanAt) rescanAt = now + 250;
        for (var i = 0; i < ledges.length; i++) ledges[i].visAt = 0;
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
    } catch (e) {}
    /* окно настроек появляется не сразу — подождём */
    var tries = 0, t = setInterval(function () { if (buildUI() || ++tries > 60) clearInterval(t); }, 500);
    buildUI();
    if (!on) stop(); else { paused = shouldPause(); apply(); }
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
