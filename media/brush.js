/* TheAndrameda Universe — «Кисть»: рисунки в космосе.
   Бустеры рисуют кистями (неон, мел, спрей, радуга, звёзды, снежинки, каллиграфия, пунктир, блёстки, сердца)
   и подписывают шрифтами. Рисунки общие для всех, живут в космосе, а если начать штрих на планете или
   декорации — липнут к ней и двигаются вместе с ней. Подключение: <script src="media/brush.js" defer></script> */
(function () {
  'use strict';
  if (window.BRUSH) return;

  /* ---------- настройки и справочники ---------- */
  var LS = {
    g: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    s: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var FONTS = [
    ['Pacifico', 'Pacifico'], ['Caveat', 'Caveat'], ['Marck Script', 'Marck Script'], ['Bad Script', 'Bad Script'],
    ['Comfortaa', 'Comfortaa'], ['Lobster', 'Lobster'], ['Russo One', 'Russo One'], ['Amatic SC', 'Amatic SC'],
    ['Rubik Mono One', 'Rubik Mono One'], ['Press Start 2P', 'Press Start 2P']
  ];
  var BRUSHES = [
    ['neon', '💡', 'Неон'], ['marker', '🖊️', 'Маркер'], ['chalk', '🖍️', 'Мел'], ['spray', '🎨', 'Спрей'],
    ['rainbow', '🌈', 'Радуга'], ['stars', '⭐', 'Звёзды'], ['snow', '❄️', 'Снежинки'], ['calli', '✒️', 'Перо'],
    ['dots', '⚪', 'Пунктир'], ['glitter', '✨', 'Блёстки'], ['hearts', '💜', 'Сердца']
  ];
  var BRUSH_IDS = BRUSHES.map(function (b) { return b[0]; });
  var ANIM = { neon: 1, stars: 1, glitter: 1, snow: 1 };
  var PALETTE = ['#ffffff', '#67e8f9', '#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb7185', '#f97316', '#facc15', '#4ade80', '#2dd4bf', '#111827'];
  var DEF = { on: true, alive_b: 40, day_b: 60, alive_a: 200, day_a: 400, inf_a: true, pts: 500, txt: 40, text_b: true, life: 30, gap: 250, cb_on: true, cb_b: 5, cb_a: 30 };

  var cfg = Object.assign({}, DEF);
  var st = {                         /* настройки инструмента игрока */
    brush: LS.g('br_brush') || 'neon', color: LS.g('br_color') || '#67e8f9', size: +LS.g('br_size') || 6,
    cb: LS.g('br_cb') || '', font: LS.g('br_font') || 'Pacifico', fx: LS.g('br_fx') || 'n', text: '', tool: 'draw'     /* draw | text | erase | hand */
  };
  if (BRUSH_IDS.indexOf(st.brush) < 0 && st.brush !== 'custom') st.brush = 'neon';
  if (st.brush === 'custom' && !st.cb) st.brush = 'neon';
  var show = LS.g('br_show') !== '0';                    /* показывать чужие рисунки */
  var active = false;                                    /* панель кисти открыта */

  var SB = function () { return window.__BRUSH_SB || (typeof sb !== 'undefined' ? sb : null); };
  var me = function () { try { return (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null; } catch (e) { return null; } };
  var myRole = function () { try { return (typeof currentProfile !== 'undefined' && currentProfile) ? currentProfile.role : null; } catch (e) { return null; } };
  var isAdmin = function () { return myRole() === 'admin'; };
  var canDraw = function () { var r = myRole(); return !!me() && (r === 'booster' || r === 'admin') && (cfg.on || r === 'admin'); };
  var CAMX = function () { try { return cam.x; } catch (e) { return 0; } };
  var CAMY = function () { try { return cam.y; } catch (e) { return 0; } };
  var ZOOM = function () { try { return CZ || 1; } catch (e) { return 1; } };

  /* ---------- утилиты ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hex2rgb(h) {
    var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [255, 255, 255];
    var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(c, d, t) { return [Math.round(c[0] + (d[0] - c[0]) * t), Math.round(c[1] + (d[1] - c[1]) * t), Math.round(c[2] + (d[2] - c[2]) * t)]; }
  function rgb2hsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) { var d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) { try { if (typeof showToast === 'function') showToast(m); } catch (e) {} }

  /* ---------- хранилище штрихов ---------- */
  var S = new Map();                 /* id -> штрих */
  var mineTmp = 0;

  function fromRow(r) {
    var p = r.pts || [], P = new Float32Array(p.length);
    for (var i = 0; i < p.length; i++) P[i] = p[i] / 4;
    return {
      id: r.id, bid: r.brush_id || null, uid: r.user_id, name: r.username || '', k: r.kind || 's', b: r.brush || 'marker', c: r.color || '#ffffff',
      w: +r.width || 4, P: P, at: r.anchor_type || null, aid: r.anchor_id || null, as: +r.anchor_size || 0,
      txt: r.txt || '', font: r.font || '', fx: r.fx || '', sd: r.seed | 0, ts: r.created_at ? Date.parse(r.created_at) : Date.now(),
      cache: null, bb: null, ph: Math.random() * 6.28
    };
  }
  /* ---------- свои кисти-штампы ---------- */
  var CB = new Map(), cbReq = new Set(), myCB = [], cbLoaded = false, cbRetry = 0, cbMissing = false;
  function addBrush(r) {
    if (!r || !r.id) return null; var b = CB.get(r.id);
    if (b) return b;
    b = { id: r.id, name: r.name || '', uid: r.user_id, tint: !!r.tint, img: r.img, el: new Image(), ready: false, tints: {}, nt: 0 };
    b.el.onload = function () { b.ready = true; invalidateBid(b.id); renderStrip(); preview(); };
    b.el.src = r.img; CB.set(b.id, b); return b;
  }
  function invalidateBid(id) { S.forEach(function (s) { if (s.bid === id) { s.cache = null; } }); if (tmp && tmp.bid === id) tmp.cache = null; dirty = true; ensureLoop(); }
  function tinted(b, col) {
    var t = b.tints[col]; if (t) return t;
    if (b.nt > 10) { b.tints = {}; b.nt = 0; }
    var c = document.createElement('canvas'); c.width = b.el.naturalWidth || 64; c.height = b.el.naturalHeight || 64;
    var g = c.getContext('2d'); g.drawImage(b.el, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
    b.tints[col] = c; b.nt++; return c;
  }
  async function needBrushes() {
    var ids = [];
    cbMissing = false;
    S.forEach(function (s) { if (s.bid && !CB.has(s.bid) && !cbReq.has(s.bid) && ids.indexOf(s.bid) < 0) ids.push(s.bid); });
    for (var i = 0; i < ids.length; i += 30) {
      var part = ids.slice(i, i + 30); part.forEach(function (x) { cbReq.add(x); });
      try {
        var r = await SB().from('cosmos_brushes').select('*').in('id', part);
        if (r && r.data) { r.data.forEach(addBrush); continue; }
      } catch (e) {}
      cbMissing = true;
      part.forEach(function (x) { cbReq.delete(x); });
    }
  }
  async function loadMine() {
    var u = me(); if (!u || cbLoaded || Date.now() < cbRetry) return;
    cbRetry = Infinity;
    try {
      var r = await SB().from('cosmos_brushes').select('*').eq('user_id', u).order('created_at', { ascending: true });
      if (r && r.data && me() === u) { cbLoaded = true; r.data.forEach(addBrush); }
    } catch (e) {} finally { cbRetry = me() === u ? Date.now() + 30000 : 0; }
    syncMine(); renderStrip();
  }
  function syncMine() { var u = me(); myCB = []; CB.forEach(function (b) { if (b.uid === u) myCB.push(b); }); if (st.brush === 'custom' && !CB.has(st.cb)) { st.brush = 'neon'; } }
  function cbLimit() { return isAdmin() ? cfg.cb_a : cfg.cb_b; }
  function addStroke(s) { S.set(s.id, s); dirty = true; ensureLoop(); }
  function delStroke(id) {
    if (syncing) syncing.deleted.add(id);
    if (S.delete(id)) { dirty = true; ensureLoop(); }
  }

  /* ---------- сеть: загрузка, обновления в реальном времени ---------- */
  var rt = null, pollT = 0, syncing = null, loaded = false;
  async function loadCfg() {
    try {
      var r = await SB().from('brush_cfg').select('cfg').eq('id', 1).maybeSingle();
      if (r && r.data && r.data.cfg) cfg = Object.assign({}, DEF, r.data.cfg);
    } catch (e) {}
    refreshUI();
  }
  function loadAll() { return syncStrokes(true); }
  function poll() {
    if (!syncing) return syncStrokes(!loaded);
  }
  // У штрихов есть только создание и удаление. Сверяем id, а точки берём
  // лишь для пропущенных вставок (включая штрихи с одинаковым created_at).
  async function syncStrokes(full) {
    var job = syncing = { deleted: new Set() };
    var before = new Map(S), rows = [], have = new Set(), after = null, total = null;
    try {
      // Если связь с Realtime пропала, между минутными сверками проверяем
      // только число штрихов и последний id. Весь список нужен при расхождении.
      if (!full && !rtReady && Date.now() - lastSync < 60000) {
        var top = await SB().from('cosmos_strokes').select('id', { count: 'exact' }).order('created_at', { ascending: false }).limit(1);
        if (syncing !== job || !top || top.error || !top.data) return;
        var count = 0;
        before.forEach(function (s) { if (!s.tmp) count++; });
        if (top.count === count && (!top.data.length || before.has(top.data[0].id))) return;
      }
      for (;;) {
        var query = SB().from('cosmos_strokes').select(full ? '*' : 'id', after === null ? { count: 'exact' } : undefined).order('id');
        if (after !== null) query = query.gt('id', after);
        var r = await query.limit(1000);
        if (syncing !== job || !r || r.error || !r.data) return;
        r.data.forEach(function (x) { have.add(x.id); if (full) rows.push(x); });
        if (after === null) total = r.count;
        // Лимит строк, настроенный в API, может оказаться меньше 1000.
        if (!r.data.length || (total == null ? r.data.length < 1000 : have.size >= total)) break;
        after = r.data[r.data.length - 1].id;
      }
      if (!full) {
        var missing = [];
        have.forEach(function (id) { if (!S.has(id) && !job.deleted.has(id)) missing.push(id); });
        for (var i = 0; i < missing.length; i += 50) {
          var part = await SB().from('cosmos_strokes').select('*').in('id', missing.slice(i, i + 50));
          if (syncing !== job || !part || part.error || !part.data) return;
          rows = rows.concat(part.data);
        }
      }
      // Применяем только полную сверку. Новые локальные и Realtime-события,
      // пришедшие во время сети, имеют приоритет над ответом запроса.
      var changed = false;
      before.forEach(function (s, id) {
        if (!s.tmp && S.get(id) === s && (full || !have.has(id))) { S.delete(id); changed = true; }
      });
      rows.forEach(function (x) {
        if (!S.has(x.id) && !job.deleted.has(x.id)) { S.set(x.id, fromRow(x)); changed = true; }
      });
      if (rows.length) {
        // Пропущенный штрих может быть старше уже пришедшего по Realtime.
        var ordered = Array.from(S.values()).sort(function (a, b) { return a.ts - b.ts; });
        S.clear(); ordered.forEach(function (s) { S.set(s.id, s); });
      }
      loaded = true; lastSync = job.reconnected ? 0 : Date.now();
      if (changed) { dirty = true; ensureLoop(); }
      if (changed || cbMissing) updateBrushUI();
    } catch (e) {} finally { if (syncing === job) syncing = null; }
  }
  // Под отелем оставляем Realtime, но не рисуем и не запускаем фоновую сверку.
  function hotelOpen() { return document.getElementById('pg-frame')?.hasAttribute('data-hotel'); }
  var pollDeferred = false, uiDeferred = false, rtReady = false, lastSync = 0;
  function updateBrushUI() {
    if (document.hidden || hotelOpen()) { uiDeferred = true; return; }
    uiDeferred = false; loadFontsFor(); needBrushes(); refreshUI();
  }
  function resumeMapBrush() {
    if (document.hidden || hotelOpen()) return;
    dirty = true; ensureLoop();
    if (uiDeferred) updateBrushUI();
    if (pollDeferred) {
      pollDeferred = false;
      poll();
    }
  }
  function startNet() {
    try {
      rt = SB().channel('brush-rt').on('postgres_changes', { event: '*', schema: 'public', table: 'cosmos_strokes' }, function (p) {
        if (p.eventType === 'INSERT' && p.new && !S.has(p.new.id) && !isMyPending(p.new)) { addStroke(fromRow(p.new)); updateBrushUI(); }
        else if (p.eventType === 'DELETE' && p.old && p.old.id) { delStroke(p.old.id); updateBrushUI(); }
      }).subscribe(function (status) {
        rtReady = status === 'SUBSCRIBED';
        // Первая сверка закрывает промежуток до подписки и после переподключения.
        if (rtReady) { lastSync = 0; if (syncing) syncing.reconnected = true; }
      });
    } catch (e) {}
    pollT = setInterval(function () {
      if (hotelOpen() || document.hidden) { pollDeferred = true; return; }
      if (!rtReady || Date.now() - lastSync >= 300000) poll();
    }, 15000);
  }
  function isMyPending(row) { return false && row; }

  /* ---------- шрифты ---------- */
  var fontReq = {};
  function loadFont(f) {
    if (!f || fontReq[f]) return; if (!FONTS.some(function (x) { return x[0] === f; })) return;
    fontReq[f] = 1;
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + f.replace(/ /g, '+') + '&display=swap&subset=cyrillic';
    document.head.appendChild(l);
    try { document.fonts.load('20px "' + f + '"', 'Абв Abc').then(function () { invalidateText(f); }); } catch (e) {}
    setTimeout(function () { invalidateText(f); }, 2500);
  }
  function loadFontsFor() { S.forEach(function (s) { if (s.k === 't' && s.font) loadFont(s.font); }); }
  function invalidateText(f) { S.forEach(function (s) { if (s.k === 't' && s.font === f) { s.cache = null; s.bb = null; } }); dirty = true; ensureLoop(); }

  /* ---------- холст ---------- */
  var cv, cx, vw = 0, vh = 0, dpr = 1, weak = false;
  try { weak = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4; } catch (e) {}
  function mount() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'brush-canvas';
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;pointer-events:none;z-index:5';
    cv.setAttribute('aria-hidden', 'true');
    var pl = document.getElementById('planets-layer');
    if (pl && pl.parentNode) pl.parentNode.insertBefore(cv, pl.nextSibling); else document.body.appendChild(cv);
    cx = cv.getContext('2d'); resize();
  }
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, weak ? 1.5 : 2);
    if (!cv) return; cv.width = Math.max(2, Math.round(vw * dpr)); cv.height = Math.max(2, Math.round(vh * dpr)); dirty = true;
  }

  /* ---------- привязка к планетам и декорациям ---------- */
  var elCache = {}, sizeMap = new Map(), sizeAt = 0;
  function refreshSizes() {
    var now = performance.now(); if (now - sizeAt < 1500) return; sizeAt = now; sizeMap.clear();
    try { if (typeof planetsCache !== 'undefined') planetsCache.forEach(function (p) { sizeMap.set(p.id, +p.size || 0); }); } catch (e) {}
    try { if (typeof decosCache !== 'undefined') decosCache.forEach(function (p) { sizeMap.set(p.id, +p.size || 0); }); } catch (e) {}
  }
  function anchorEl(s) {
    var key = s.at + s.aid, el = elCache[key];
    if (!el || !el.isConnected) {
      el = document.querySelector('[data-' + (s.at === 'p' ? 'planet' : 'deco') + '-id="' + s.aid + '"]'); elCache[key] = el || null;
      // A large attached stroke can still be visible beyond the planet bounds.
      if(el){el.hasDrawing=true;if(el.hidden){el.hidden=false;updateAllPos();}}
    }
    return el;
  }
  var anc = new Map();                                 /* кадр: ключ -> {cx,cy,k} */
  function anchorOf(s) {
    var key = s.at + s.aid, a = anc.get(key); if (a !== undefined) return a;
    a = null;
    var el = anchorEl(s);
    if (el) {
      var im = el.querySelector('img') || el, r = im.getBoundingClientRect();
      var cur = sizeMap.get(s.aid) || (r.width / ZOOM());
      if (r.width > 0 && cur > 0) a = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, k: cur / (s.as || cur), s: cur };
    }
    anc.set(key, a); return a;
  }
  /* матрица штриха: экран = (tx + x*a, ty + y*a) в CSS-пикселях */
  function tf(s) {
    var z = ZOOM();
    if (!s.at) return { a: z, tx: CAMX() * z, ty: CAMY() * z };
    var A = anchorOf(s); if (!A) return null;
    return { a: z * A.k, tx: A.cx, ty: A.cy };
  }
  /* точка страницы -> какая планета/декорация под ней (для привязки) */
  function pickAnchor(x, y) {
    var best = null, list = document.querySelectorAll('[data-planet-id],[data-deco-id]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i], im = el.querySelector('img'); if (!im) continue;
      var r = im.getBoundingClientRect(); if (r.width < 8) continue;
      var rad = Math.max(r.width, r.height) / 2, dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      if (dx * dx + dy * dy <= rad * rad) {
        var pid = el.dataset.planetId, did = el.dataset.decoId, id = pid || did;
        var s0 = (refreshSizes(), sizeMap.get(id)) || (r.width / ZOOM());
        best = { t: pid ? 'p' : 'd', id: id, s: s0, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      }
    }
    return best;
  }

  /* ---------- кисти ---------- */
  function path(c, P) {
    var n = P.length; c.beginPath(); c.moveTo(P[0], P[1]);
    if (n <= 2) { c.lineTo(P[0] + 0.01, P[1]); return; }
    if (n === 4) { c.lineTo(P[2], P[3]); return; }
    for (var i = 2; i < n - 2; i += 2) c.quadraticCurveTo(P[i], P[i + 1], (P[i] + P[i + 2]) / 2, (P[i + 1] + P[i + 3]) / 2);
    c.lineTo(P[n - 2], P[n - 1]);
  }
  /* идём вдоль линии с равным шагом */
  function walk(P, step, cb) {
    var n = P.length / 2; if (n < 1) return;
    cb(P[0], P[1], 0, 0);
    var acc = 0, idx = 1, i = 0;
    for (i = 1; i < n; i++) {
      var x0 = P[i * 2 - 2], y0 = P[i * 2 - 1], x1 = P[i * 2], y1 = P[i * 2 + 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
      if (L < 1e-6) continue;
      var ang = Math.atan2(dy, dx), pos = step - acc;
      while (pos <= L) { cb(x0 + dx * pos / L, y0 + dy * pos / L, ang, idx++); pos += step; }
      acc = L - (pos - step);
    }
  }
  function star(c, x, y, R, rot, pts, inner) {
    c.beginPath();
    for (var i = 0; i < pts * 2; i++) { var r = i % 2 ? R * inner : R, a = rot + i * Math.PI / pts - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath();
  }
  function glowDot(c, x, y, r, col, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function heart(c, x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
    c.moveTo(0, s * 0.35); c.bezierCurveTo(-s * 0.9, -s * 0.2, -s * 0.5, -s * 0.9, 0, -s * 0.4); c.bezierCurveTo(s * 0.5, -s * 0.9, s * 0.9, -s * 0.2, 0, s * 0.35);
    c.closePath(); c.fill(); c.restore();
  }
  var DRAW = {
    neon: function (c, s) {
      var col = hex2rgb(s.c); c.lineCap = c.lineJoin = 'round'; path(c, s.P);
      c.globalCompositeOperation = 'lighter';
      [[3.6, 0.07], [2.5, 0.12], [1.7, 0.2]].forEach(function (g) { c.lineWidth = s.w * g[0]; c.strokeStyle = rgba(col, g[1]); c.stroke(); });
      c.globalCompositeOperation = 'source-over';
      c.lineWidth = s.w; c.strokeStyle = rgba(col, 0.9); c.stroke();
      c.lineWidth = Math.max(1, s.w * 0.42); c.strokeStyle = rgba(mix(col, [255, 255, 255], 0.8), 0.95); c.stroke();
    },
    marker: function (c, s) {
      var col = hex2rgb(s.c); c.lineCap = c.lineJoin = 'round'; path(c, s.P);
      c.lineWidth = s.w; c.strokeStyle = rgba(col, 0.92); c.stroke();
      c.lineWidth = Math.max(0.8, s.w * 0.22); c.strokeStyle = rgba(mix(col, [255, 255, 255], 0.35), 0.5); c.stroke();
    },
    chalk: function (c, s) {
      var col = hex2rgb(s.c), r = rng(s.sd), w = s.w; c.lineCap = c.lineJoin = 'round';
      path(c, s.P); c.lineWidth = w * 0.55; c.strokeStyle = rgba(col, 0.22); c.stroke();
      walk(s.P, Math.max(0.7, w * 0.2), function (x, y) {
        var n = Math.ceil(w / 2.5) + 1;
        for (var i = 0; i < n; i++) {
          var a = r() * 6.283, d = Math.sqrt(r()) * w * 0.55, sz = 0.6 + r() * Math.max(0.8, w * 0.16);
          c.fillStyle = rgba(r() < 0.25 ? mix(col, [255, 255, 255], 0.5) : col, 0.3 + r() * 0.6);
          c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, sz);
        }
      });
    },
    spray: function (c, s) {
      var col = hex2rgb(s.c), r = rng(s.sd), w = s.w;
      walk(s.P, Math.max(0.6, w * 0.12), function (x, y) {
        var n = 3 + Math.round(w * 0.5);
        for (var i = 0; i < n; i++) {
          var a = r() * 6.283, d = (r() + r() + r()) / 3 * w * 1.5, sz = 0.6 + r() * 1.1;
          c.fillStyle = rgba(col, 0.18 + r() * 0.4); c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, sz);
        }
      });
    },
    rainbow: function (c, s) {
      var h0 = rgb2hsl(hex2rgb(s.c))[0]; c.lineCap = 'round'; c.lineWidth = s.w;
      var px = null, py = 0;
      walk(s.P, Math.max(0.8, s.w * 0.5), function (x, y, a, i) {
        if (px !== null) { c.strokeStyle = 'hsl(' + ((h0 + i * 7) % 360) + ',95%,62%)'; c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
        px = x; py = y;
      });
      if (s.P.length <= 4) { c.fillStyle = 'hsl(' + h0 + ',95%,62%)'; c.beginPath(); c.arc(s.P[0], s.P[1], s.w / 2, 0, 6.3); c.fill(); }
    },
    stars: function (c, s) {
      var col = hex2rgb(s.c), r = rng(s.sd), w = s.w;
      walk(s.P, w * 2.3 + 3, function (x, y) {
        var R = w * (0.6 + r() * 0.75), tone = mix(col, r() < 0.5 ? [255, 255, 255] : [255, 240, 150], r() * 0.6);
        c.globalCompositeOperation = 'lighter'; glowDot(c, x, y, R * 2.2, col, 0.35); c.globalCompositeOperation = 'source-over';
        star(c, x, y, R, r() * 1.2, 5, 0.46); c.fillStyle = rgba(tone, 0.96); c.fill();
      });
    },
    snow: function (c, s) {
      var col = mix(hex2rgb(s.c), [255, 255, 255], 0.65), r = rng(s.sd), w = s.w;
      c.lineCap = 'round';
      walk(s.P, w * 2.7 + 4, function (x, y) {
        var R = w * (0.65 + r() * 0.6), rot = r() * 1.05;
        glowDot(c, x, y, R * 1.6, col, 0.28);
        c.strokeStyle = rgba(col, 0.96); c.lineWidth = Math.max(0.8, R * 0.14);
        for (var i = 0; i < 6; i++) {
          var a = rot + i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + ca * R, y + sa * R);
          var bx = x + ca * R * 0.58, by = y + sa * R * 0.58, b = R * 0.32;
          c.moveTo(bx, by); c.lineTo(bx + Math.cos(a + 0.8) * b, by + Math.sin(a + 0.8) * b);
          c.moveTo(bx, by); c.lineTo(bx + Math.cos(a - 0.8) * b, by + Math.sin(a - 0.8) * b); c.stroke();
        }
      });
    },
    calli: function (c, s) {
      var col = hex2rgb(s.c), nx = Math.cos(-0.78) * s.w * 0.55, ny = Math.sin(-0.78) * s.w * 0.55;
      c.fillStyle = rgba(col, 0.96); c.strokeStyle = rgba(col, 0.96); c.lineWidth = 0.6; c.lineJoin = 'round';
      var px = null, py = 0;
      walk(s.P, Math.max(0.5, s.w * 0.12), function (x, y) {
        if (px !== null) { c.beginPath(); c.moveTo(px - nx, py - ny); c.lineTo(px + nx, py + ny); c.lineTo(x + nx, y + ny); c.lineTo(x - nx, y - ny); c.closePath(); c.fill(); c.stroke(); }
        px = x; py = y;
      });
      if (s.P.length <= 4) { c.beginPath(); c.moveTo(s.P[0] - nx, s.P[1] - ny); c.lineTo(s.P[0] + nx, s.P[1] + ny); c.stroke(); }
    },
    dots: function (c, s) {
      var col = hex2rgb(s.c); c.lineCap = 'round'; c.lineJoin = 'round';
      c.setLineDash([0.01, s.w * 2.1]); path(c, s.P);
      c.globalCompositeOperation = 'lighter'; c.lineWidth = s.w * 1.9; c.strokeStyle = rgba(col, 0.2); c.stroke(); c.globalCompositeOperation = 'source-over';
      c.lineWidth = s.w; c.strokeStyle = rgba(col, 0.95); c.stroke();
      c.lineWidth = s.w * 0.4; c.strokeStyle = rgba(mix(col, [255, 255, 255], 0.7), 0.9); c.stroke(); c.setLineDash([]);
    },
    glitter: function (c, s) {
      var col = hex2rgb(s.c), r = rng(s.sd), w = s.w, hs = rgb2hsl(col);
      c.lineCap = c.lineJoin = 'round'; path(c, s.P); c.lineWidth = w * 0.7; c.strokeStyle = rgba(col, 0.3); c.stroke();
      walk(s.P, Math.max(0.8, w * 0.42), function (x, y) {
        if (r() < 0.45) return;
        var a = r() * 6.283, d = r() * w * 0.8, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, R = w * (0.22 + r() * 0.6);
        var tone = r() < 0.4 ? [255, 255, 255] : mix(col, [255, 255, 255], r() * 0.5);
        if (r() < 0.3) tone = hex2rgb('#' + [0, 1, 2].map(function (i) { return Math.round(255 * hslc(hs[0] + (r() - 0.5) * 80, 0.9, 0.7, i)).toString(16).padStart(2, '0'); }).join(''));
        c.globalCompositeOperation = 'lighter'; glowDot(c, X, Y, R * 1.8, tone, 0.35); c.globalCompositeOperation = 'source-over';
        star(c, X, Y, R, 0, 4, 0.2); c.fillStyle = rgba(tone, 0.97); c.fill();
      });
    },
    custom: function (c, s) {
      var b = CB.get(s.bid); if (!b || !b.ready) return;
      var im = b.tint ? tinted(b, s.c) : b.el, iw = im.width || b.el.naturalWidth || 1, ih = im.height || b.el.naturalHeight || 1, size = s.w * 3, k = size / Math.max(iw, ih), dw = iw * k, dh = ih * k;
      walk(s.P, Math.max(2, size * 0.5), function (x, y) { c.drawImage(im, x - dw / 2, y - dh / 2, dw, dh); });
    },
    hearts: function (c, s) {
      var col = hex2rgb(s.c), r = rng(s.sd), w = s.w;
      walk(s.P, w * 2.5 + 4, function (x, y) {
        var R = w * (0.7 + r() * 0.55), tone = mix(col, r() < 0.5 ? [255, 255, 255] : [0, 0, 0], r() * 0.25);
        c.fillStyle = rgba(tone, 0.96); heart(c, x, y, R, (r() - 0.5) * 0.9);
        c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(x - R * 0.3, y - R * 0.32, R * 0.14, 0, 6.3); c.fill();
      });
    }
  };
  function hslc(h, s, l, i) {          /* компонент RGB из HSL (0..1) */
    h = ((h % 360) + 360) % 360 / 360; var a = s * Math.min(l, 1 - l), k = (i === 0 ? 0 : i === 1 ? 8 : 4);
    var kk = (k + h * 12) % 12; return l - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1));
  }
  function textFont(s) { return (s.w | 0) + 'px "' + s.font + '", "Exo 2", sans-serif'; }
  function drawText(c, s) {
    var col = hex2rgb(s.c), size = s.w, x = s.P[0], y = s.P[1];
    c.font = textFont(s); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (s.fx === 'n') {
      c.globalCompositeOperation = 'lighter'; c.shadowColor = rgba(col, 0.95);
      for (var i = 0; i < 3; i++) { c.shadowBlur = size * (0.9 - i * 0.25); c.fillStyle = rgba(col, 0.5); c.fillText(s.txt, x, y); }
      c.shadowBlur = 0; c.globalCompositeOperation = 'source-over';
      c.fillStyle = rgba(mix(col, [255, 255, 255], 0.75), 1); c.fillText(s.txt, x, y);
    } else if (s.fx === 'o') {
      c.lineWidth = Math.max(1.2, size * 0.075); c.strokeStyle = rgba(col, 1); c.strokeText(s.txt, x, y);
    } else {
      c.lineWidth = Math.max(2, size * 0.16); c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(s.txt, x, y);
      c.fillStyle = rgba(col, 1); c.fillText(s.txt, x, y);
    }
  }
  function drawStroke(c, s) {
    c.save();
    if (s.k === 't') drawText(c, s); else (DRAW[s.b] || DRAW.marker)(c, s);
    c.restore();
  }
  var mc = document.createElement('canvas').getContext('2d');
  function bboxOf(s) {
    if (s.bb) return s.bb;
    var P = s.P, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, pad;
    if (s.k === 't') {
      mc.font = textFont(s); var tw = mc.measureText(s.txt).width;
      pad = s.w * 1.4 + 6; x0 = P[0] - tw / 2 - pad; x1 = P[0] + tw / 2 + pad; y0 = P[1] - s.w * 0.8 - pad; y1 = P[1] + s.w * 0.8 + pad;
    } else {
      for (i = 0; i < P.length; i += 2) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; }
      pad = s.w * (s.b === 'neon' ? 2.4 : s.b === 'stars' || s.b === 'snow' || s.b === 'hearts' || s.b === 'glitter' ? 2.4 : 1.7) + 6;
      x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    }
    s.bb = [x0, y0, x1, y1]; return s.bb;
  }

  /* ---------- кадр ---------- */
  var raf = 0, dirty = true, lastSig = '', tick = 0, animCnt = 0, lastT = 0, rebuilds = 0;
  var tmp = null;                                      /* штрих, который рисуется прямо сейчас */
  const nap = f => window.BEAT ? BEAT.next(f) : requestAnimationFrame(f);
  function ensureLoop() { if (!raf && cv && !document.hidden && !hotelOpen()) raf = requestAnimationFrame(frame); }
  function getBmp(s, a, bb) {
    var want = Math.max(0.6, Math.min(2.5, a * dpr)), c = s.cache;
    var w = bb[2] - bb[0], h = bb[3] - bb[1];
    if (c && (want / c.R > 1.7 || want / c.R < 0.45)) c = null;
    if (c) return c;
    if (rebuilds >= 3) return s.cache || null;
    var R = Math.min(want, 4096 / Math.max(w, h), 2.5);
    if (w * R > 1300 || h * R > 1300) { if (w * 0.6 > 1300 || h * 0.6 > 1300) return false; R = Math.min(R, 1300 / Math.max(w, h)); }
    if (R < 0.35) return false;
    var cvs = document.createElement('canvas'); cvs.width = Math.max(1, Math.ceil(w * R)); cvs.height = Math.max(1, Math.ceil(h * R));
    var g = cvs.getContext('2d'); g.setTransform(R, 0, 0, R, -bb[0] * R, -bb[1] * R);
    drawStroke(g, s); rebuilds++;
    return (s.cache = { cvs: cvs, R: R });
  }
  function frame(ts) {
    raf = 0; if (document.hidden || !cv || hotelOpen()) return;
    var paused = false;
    if(!tmp && !active){
      const root=document.documentElement, cl=root.classList;
      /* карта скрыта целиком (полноэкранная игра, планшет) — рисовать нечего */
      if(cl.contains('rf-covered')){raf=nap(frame);return;}
      /* Меню/настройки открыты: планеты ещё доезжают по орбите, пока их анимация не встала на паузу.
         Слой рисунков нельзя замораживать совсем — он отставал от планет и при закрытии меню «прыгал».
         Поэтому на паузе он не стоит, а просто сверяется с планетами 5 раз в секунду, без анимации. */
      paused = cl.contains('rf-paused');
      if(paused && !dirty && ts-lastT<200 && CAMX()===frame.x && CAMY()===frame.y){raf=nap(frame);return;}
      if(!paused && !dirty && root.dataset.quality!=='high' && ts-lastT<20 && CAMX()===frame.x && CAMY()===frame.y){
        raf=nap(frame);return;
      }
    }
    lastT=ts; frame.x=CAMX(); frame.y=CAMY();
    tick++; rebuilds = 0; anc.clear(); refreshSizes();
    var z = ZOOM(), cxm = CAMX(), cym = CAMY();
    var sig = cxm + ',' + cym + ',' + z + ',' + vw + ',' + vh + ',' + themeKey();
    var moving = false, vis = [], i;
    if (!show && !tmp && !ovl()) { if (lastSig !== 'hidden' || dirty) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); } lastSig = 'hidden'; dirty = false; return; }
    /* какие штрихи сейчас видны и где стоят их опоры */
    animCnt = 0;
    S.forEach(function (s) {
      if (!show) return; var T = tf(s); if (!T) return;
      var bb = bboxOf(s), x0 = T.tx + bb[0] * T.a, y0 = T.ty + bb[1] * T.a, x1 = T.tx + bb[2] * T.a, y1 = T.ty + bb[3] * T.a;
      if (x1 < -4 || y1 < -4 || x0 > vw + 4 || y0 > vh + 4) return;
      if ((x1 - x0) < 0.6 && (y1 - y0) < 0.6) return;
      vis.push([s, T, bb]);
      if (s.at) sig += '|' + T.tx.toFixed(1) + ',' + T.ty.toFixed(1) + ',' + T.a.toFixed(3);
      if (ANIM[s.b] || s.k === 't' && s.fx === 'n') animCnt++;
    });
    var animate = animCnt > 0 && animCnt <= 160 && !weak || animCnt > 0 && animCnt <= 70;
    if(paused||document.documentElement.dataset.quality==='eco')animate=false;
    if (tmp) { dirty = true; }
    if (!dirty && !animate && sig === lastSig) { raf = nap(frame); return; }
    if (animate && !dirty && sig === lastSig && (tick & 1)) { raf = requestAnimationFrame(frame); return; }  /* анимация — 30 к/с */
    lastSig = sig; dirty = false;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    var t = ts / 1000;
    for (i = 0; i < vis.length; i++) {
      var s = vis[i][0], T = vis[i][1], bb = vis[i][2], al = 1;
      if (s.tmp) al = 0.75;
      if (animate && (s.b === 'neon' && s.k !== 't' || s.k === 't' && s.fx === 'n')) al *= 0.86 + 0.14 * Math.sin(t * 2.2 + s.ph);
      var bm = getBmp(s, T.a, bb);
      cx.globalAlpha = al;
      if (bm) {
        cx.setTransform(dpr * T.a, 0, 0, dpr * T.a, dpr * T.tx, dpr * T.ty);
        if (animate && (s.b === 'stars' || s.b === 'glitter' || s.b === 'snow') && s.k !== 't') cx.globalAlpha = al * (0.8 + 0.2 * Math.sin(t * 3 + s.ph));
        cx.drawImage(bm.cvs, bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
      } else {
        cx.setTransform(dpr * T.a, 0, 0, dpr * T.a, dpr * T.tx, dpr * T.ty); drawStroke(cx, s);
      }
    }
    cx.globalAlpha = 1;
    if (tmp) {                                          /* штрих в процессе рисования — без кэша */
      var Tt = tf(tmp); if (Tt) { cx.setTransform(dpr * Tt.a, 0, 0, dpr * Tt.a, dpr * Tt.tx, dpr * Tt.ty); drawStroke(cx, tmp); }
    }
    drawAreas();
    cx.setTransform(1, 0, 0, 1, 0, 0);
    if (S.size || tmp || ovl()) raf = !tmp && !active && document.documentElement.dataset.quality !== 'high' ? nap(frame) : requestAnimationFrame(frame);
  }

  /* ---------- области рисования: рисовать можно только внутри своей области (до 300×300, не больше 3 штук на человека) ---------- */
  var AREA_N = 3, AREA_S = 300, AREA_MIN = 24;           /* лимиты по умолчанию; можно переопределить в brush_cfg: area_n, area_s */
  var areas = [], areasUid = null, areaLocal = false, areaSel = null, areaPend = null;   /* areaPend — рамка, ждущая подтверждения ✓ */
  var ADEF = { on: true, s_b: 300, n_b: 3, s_a: 300, n_a: 3, adm: false };   /* настройки областей (админка → Параметры → Кисть) */
  var acfg = Object.assign({}, ADEF);
  function areaN() { var v = +(isAdmin() ? acfg.n_a : acfg.n_b); return v > 0 ? v : AREA_N; }
  function areaS() { var v = +(isAdmin() ? acfg.s_a : acfg.s_b); return v > 0 ? v : AREA_S; }
  function showAreaUI() { return !!acfg.on; }              /* функция областей включена */
  function needArea() { return !!acfg.on && (!isAdmin() || !!acfg.adm); }   /* рисовать можно только внутри области */
  function ovl() { return active && showAreaUI(); }
  async function loadAreaCfg() {
    try {
      var r = await SB().from('brush_area_cfg').select('cfg').eq('id', 1).maybeSingle();
      if (r && r.data && r.data.cfg) acfg = Object.assign({}, ADEF, r.data.cfg);
    } catch (e) {}
    var aw = document.getElementById('brush-admin'); if (aw && aw._fill) aw._fill();
    dirty = true; ensureLoop(); refreshUI();
  }
  function akey() { return 'br_areas_' + areasUid; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function wpt(sx, sy) { return [sx / ZOOM() - CAMX(), sy / ZOOM() - CAMY()]; }
  async function loadAreas() {
    var u = me();
    if (!u) { areasUid = null; areas = []; return; }
    if (areasUid === u || !SB()) return;
    areasUid = u; areas = [];
    try {
      var r = await SB().from('cosmos_brush_areas').select('*').eq('user_id', u).order('created_at', { ascending: true });
      if (r && !r.error && r.data) { areaLocal = false; areas = r.data.map(function (a) { return { id: a.id, x: +a.x, y: +a.y, w: +a.w, h: +a.h }; }); }
      else throw 0;
    } catch (e) {                                          /* таблицы ещё нет (SQL не выполнен) — храним области в браузере */
      areaLocal = true; try { areas = JSON.parse(LS.g(akey()) || '[]') || []; } catch (er) { areas = []; }
    }
    dirty = true; ensureLoop(); refreshUI();
  }
  function areaAt(wx, wy) {
    for (var i = 0; i < areas.length; i++) { var a = areas[i]; if (wx >= a.x && wx <= a.x + a.w && wy >= a.y && wy <= a.y + a.h) return a; }
    return null;
  }
  function clampTo(A, sx, sy) {                           /* точка экрана -> ближайшая точка внутри области */
    var z = ZOOM(), x0 = (A.x + CAMX()) * z, y0 = (A.y + CAMY()) * z;
    return [Math.max(x0, Math.min(x0 + A.w * z, sx)), Math.max(y0, Math.min(y0 + A.h * z, sy))];
  }
  function needAreaMsg() {
    if (!areas.length) { st.tool = 'area'; syncCap(); refreshUI(); toast('▭ Сначала выбери область: коснись места или протяни рамку (до ' + areaS() + '×' + areaS() + ')'); }
    else toast('▭ Рисовать можно только внутри своей области');
  }
  async function saveArea(a) {
    if (areas.length >= areaN()) { toast('▭ Максимум областей: ' + areaN() + '. Удали одну (✕ в панели)'); return; }
    if (areaLocal) {
      areas.push({ id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), x: a.x, y: a.y, w: a.w, h: a.h });
      LS.s(akey(), JSON.stringify(areas));
    } else {
      var r; try { r = await SB().rpc('brush_area_add', { p: a }); } catch (e) { r = { error: e }; }
      var d = r && r.data;
      if (!d || !d.ok) { toast(d && d.err === 'limit' ? '▭ Максимум областей: ' + areaN() : d && d.err === 'size' ? '▭ Область слишком большая' : '❌ Не удалось сохранить область'); return; }
      areas.push({ id: d.id, x: a.x, y: a.y, w: a.w, h: a.h });
    }
    toast('▭ Область сохранена — рисуй внутри неё'); st.tool = 'draw'; syncCap(); refreshUI(); dirty = true; ensureLoop();
  }
  function strokesIn(A) {                                 /* мои рисунки, целиком лежащие внутри области */
    var u = me(), z = ZOOM(), out = [];
    S.forEach(function (x) {
      if (x.tmp || x.uid !== u) return;
      var T = tf(x); if (!T) return; var P = x.P;
      for (var i = 0; i < P.length; i += 2) {
        var wx = (T.tx + P[i] * T.a) / z - CAMX(), wy = (T.ty + P[i + 1] * T.a) / z - CAMY();
        if (wx < A.x - 2 || wx > A.x + A.w + 2 || wy < A.y - 2 || wy > A.y + A.h + 2) return;
      }
      out.push(x);
    });
    return out;
  }
  async function delArea(id) {
    var i = areas.findIndex(function (a) { return String(a.id) === String(id); }); if (i < 0) return;
    var A = areas[i], ss = strokesIn(A);
    if (ss.length && !confirm('Удалить область ' + (i + 1) + ' вместе с твоими рисунками внутри (' + ss.length + ')?')) return;
    areas.splice(i, 1); ss.forEach(function (x) { delStroke(x.id); }); dirty = true; ensureLoop(); refreshUI();
    ss.forEach(function (x) { try { SB().rpc('brush_del', { p_id: x.id }); } catch (e) {} });
    if (ss.length) toast('🧹 Область удалена, стёрто рисунков: ' + ss.length);
    if (areaLocal) { LS.s(akey(), JSON.stringify(areas)); return; }
    var r; try { r = await SB().rpc('brush_area_del', { p_id: String(id) }); } catch (e) { r = { error: e }; }
    if (!r || r.error) { toast('❌ Не удалось удалить область'); areasUid = null; loadAreas(); }
  }
  function areaDown(e) {
    if (areas.length >= areaN()) { toast('▭ Уже ' + areaN() + ' области — сначала удали одну (✕ в панели)'); return; }
    var w = wpt(e.clientX, e.clientY); areaPend = null;
    areaSel = { x0: w[0], y0: w[1], w: 0, h: 0, pid: e.pointerId, sx: e.clientX, sy: e.clientY, mv: 0 }; refreshUI(); dirty = true; ensureLoop();
  }
  function areaMove(e) {
    if (!areaSel || e.pointerId !== areaSel.pid) return;
    var w = wpt(e.clientX, e.clientY), m = areaS();
    areaSel.mv = Math.max(areaSel.mv, Math.hypot(e.clientX - areaSel.sx, e.clientY - areaSel.sy));
    areaSel.w = Math.max(-m, Math.min(m, w[0] - areaSel.x0)); areaSel.h = Math.max(-m, Math.min(m, w[1] - areaSel.y0)); dirty = true; ensureLoop();
  }
  function areaUp() {
    var a = areaSel; areaSel = null; dirty = true; ensureLoop(); if (!a) return;
    var w = Math.abs(a.w), h = Math.abs(a.h), z = ZOOM();
    if (a.mv < 10) {                                      /* тап: квадрат максимального размера вокруг точки (удобно на телефоне) */
      var q = Math.floor(Math.min(areaS(), (vw - 24) / z, (vh - 24) / z));
      areaPend = { x: r1(a.x0 - q / 2), y: r1(a.y0 - q / 2), w: q, h: q };
    } else if (w < AREA_MIN || h < AREA_MIN) { toast('▭ Протяни рамку побольше или просто коснись места (до ' + areaS() + '×' + areaS() + ')'); refreshUI(); return; }
    else areaPend = { x: r1(Math.min(a.x0, a.x0 + a.w)), y: r1(Math.min(a.y0, a.y0 + a.h)), w: r1(w), h: r1(h) };
    refreshUI(); dirty = true; ensureLoop();
  }
  function areaOk() { var a = areaPend; areaPend = null; refreshUI(); dirty = true; if (a) saveArea(a); }
  function areaNo() { areaPend = null; refreshUI(); dirty = true; ensureLoop(); }
  function themeKey() { var c = document.documentElement.classList; return c.contains('god-theme') ? 4 : c.contains('lg-on') ? 1 : c.contains('ny-on') ? 2 : 0; }
  function rrect(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function areaBox(c, x, y, w, h, label, mode, th) {      /* одна рамка в стиле текущего оформления; mode: 0 готовая, 1 тянется, 2 ждёт подтверждения */
    var hot = mode > 0;
    c.save(); c.setLineDash([]); c.lineWidth = 1.5;
    if (th === 1) {                                        /* Liquid Glass: матовое стекло */
      rrect(c, x, y, w, h, 18); c.fillStyle = hot ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.07)'; c.fill();
      c.strokeStyle = hot ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)'; c.lineWidth = hot ? 2 : 1.4; c.stroke();
      rrect(c, x + 3, y + 3, w - 6, h - 6, 15); c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.stroke();
    } else if (th === 2) {                                 /* Новый год: золотая рамка с гирляндой */
      c.fillStyle = hot ? 'rgba(255,210,122,.11)' : 'rgba(255,210,122,.06)'; c.fillRect(x, y, w, h);
      c.strokeStyle = hot ? '#ffe6a3' : 'rgba(255,210,122,.8)'; c.lineWidth = hot ? 2 : 1.4; c.strokeRect(x, y, w, h);
      var cols = ['#ff4d6a', '#ffd166', '#6cc4ff', '#34d399'], per = 2 * (w + h), n = Math.max(8, Math.round(per / 26)), k;
      for (k = 0; k < n; k++) {
        var d = per * k / n, px, py;
        if (d < w) { px = x + d; py = y; } else if (d < w + h) { px = x + w; py = y + d - w; } else if (d < 2 * w + h) { px = x + w - (d - w - h); py = y + h; } else { px = x; py = y + h - (d - 2 * w - h); }
        c.fillStyle = cols[k % 4]; c.shadowColor = cols[k % 4]; c.shadowBlur = 6; c.beginPath(); c.arc(px, py, 2.6, 0, 6.2832); c.fill();
      }
      c.shadowBlur = 0;
    } else if (th === 4) {                                 /* тема бога: тонкая белая линия и риски в углах */
      c.fillStyle = hot ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.035)'; c.fillRect(x, y, w, h);
      c.strokeStyle = hot ? '#fff' : 'rgba(255,255,255,.55)'; c.lineWidth = 1; c.strokeRect(x, y, w, h);
      c.lineWidth = 2; c.strokeStyle = '#fff'; var t = Math.min(14, w / 4, h / 4);
      [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (q) { c.beginPath(); c.moveTo(q[0] + q[2] * t, q[1]); c.lineTo(q[0], q[1]); c.lineTo(q[0], q[1] + q[3] * t); c.stroke(); });
    } else {                                               /* Космос: голубой пунктир с уголками */
      c.fillStyle = hot ? 'rgba(103,232,249,.10)' : 'rgba(103,232,249,.05)'; c.fillRect(x, y, w, h);
      c.setLineDash([7, 5]); c.strokeStyle = hot ? '#e0fbff' : 'rgba(103,232,249,.8)'; c.strokeRect(x, y, w, h); c.setLineDash([]);
      c.lineWidth = 2.4; c.strokeStyle = '#67e8f9'; var t2 = Math.min(12, w / 4, h / 4);
      [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (q) { c.beginPath(); c.moveTo(q[0] + q[2] * t2, q[1]); c.lineTo(q[0], q[1]); c.lineTo(q[0], q[1] + q[3] * t2); c.stroke(); });
    }
    if (label) {                                           /* подпись-«таблетка» */
      c.font = '600 11px "Exo 2",sans-serif'; var tw = c.measureText(label).width + 14, lx = x + 6, ly = y + 6;
      var bg = th === 1 ? 'rgba(40,40,48,.55)' : th === 2 ? 'rgba(20,10,30,.7)' : th === 4 ? 'rgba(0,0,0,.75)' : 'rgba(4,10,30,.7)';
      rrect(c, lx, ly, tw, 18, 9); c.fillStyle = bg; c.fill();
      c.fillStyle = th === 2 ? '#ffe6a3' : th === 1 || th === 4 ? '#fff' : '#a5f3fc'; c.textBaseline = 'middle'; c.fillText(label, lx + 7, ly + 9.5);
    }
    c.restore();
  }
  function drawAreas() {                                  /* рамки областей поверх рисунков, пока открыта панель */
    if (!ovl()) return;
    var z = ZOOM(), th = themeKey();
    cx.save(); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    areas.forEach(function (a, i) { areaBox(cx, (a.x + CAMX()) * z, (a.y + CAMY()) * z, a.w * z, a.h * z, '▭ ' + (i + 1), 0, th); });
    if (areaPend) areaBox(cx, (areaPend.x + CAMX()) * z, (areaPend.y + CAMY()) * z, areaPend.w * z, areaPend.h * z, Math.round(areaPend.w) + '×' + Math.round(areaPend.h) + ' — сохранить?', 2, th);
    if (areaSel && areaSel.mv >= 10) {
      var sx = Math.min(areaSel.x0, areaSel.x0 + areaSel.w), sy = Math.min(areaSel.y0, areaSel.y0 + areaSel.h), aw = Math.abs(areaSel.w), ah = Math.abs(areaSel.h);
      areaBox(cx, (sx + CAMX()) * z, (sy + CAMY()) * z, aw * z, ah * z, Math.round(aw) + '×' + Math.round(ah) + ' из ' + areaS(), 1, th);
    }
    cx.restore();
  }

  /* ---------- рисование ---------- */
  var cap = null, drawing = null;
  function rdp(P, eps) {                                /* упрощение линии (Рамер — Дуглас — Пекер) */
    var n = P.length / 2; if (n < 3) return P;
    var keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; var stack = [[0, n - 1]];
    while (stack.length) {
      var e = stack.pop(), a = e[0], b = e[1], mx = 0, mi = -1;
      var ax = P[a * 2], ay = P[a * 2 + 1], bx = P[b * 2], by = P[b * 2 + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
      for (var i = a + 1; i < b; i++) {
        var d = Math.abs((P[i * 2] - ax) * dy - (P[i * 2 + 1] - ay) * dx) / L;
        if (d > mx) { mx = d; mi = i; }
      }
      if (mx > eps && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    var out = []; for (var j = 0; j < n; j++) if (keep[j]) out.push(P[j * 2], P[j * 2 + 1]);
    return new Float32Array(out);
  }
  function newSeed() { return (Math.random() * 2147483647) | 0; }
  function toLocal(sx, sy) {                            /* экран -> пространство штриха */
    var d = drawing; if (d.anchor) return [(sx - d.anchor.cx) / ZOOM(), (sy - d.anchor.cy) / ZOOM()];
    return [sx / ZOOM() - CAMX(), sy / ZOOM() - CAMY()];
  }
  function startStroke(e) {
    if (!canDraw()) { toast('🖌️ Рисовать могут бустеры'); return; }
    var A = null, px = e.clientX, py = e.clientY;
    if (needArea()) { var w0 = wpt(px, py); A = areaAt(w0[0], w0[1]); if (!A) { needAreaMsg(); return; } }
    var anchor = pickAnchor(px, py);
    drawing = { anchor: anchor, pts: [], pid: e.pointerId, last: null, len: 0, area: A };
    var p = toLocal(px, py);
    drawing.pts.push(p[0], p[1]); drawing.last = [px, py];
    tmp = mk({ P: new Float32Array(drawing.pts), at: anchor ? anchor.t : null, aid: anchor ? anchor.id : null, as: anchor ? anchor.s : 0, tmp: true });
    dirty = true; ensureLoop();
  }
  function mk(o) {
    return Object.assign({ id: 'tmp' + (++mineTmp), uid: me(), name: '', k: 's', b: st.brush, bid: st.brush === 'custom' ? st.cb : null, c: st.color, w: st.size, sd: newSeed(), txt: '', font: '', fx: '', ts: Date.now(), cache: null, bb: null, ph: Math.random() * 6.28 }, o);
  }
  function moveStroke(e) {
    var d = drawing; if (!d || e.pointerId !== d.pid) return;
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
    var minD = 1.6;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i], ex = ev.clientX, ey = ev.clientY;
      if (d.area) { var cl = clampTo(d.area, ex, ey); ex = cl[0]; ey = cl[1]; }   /* линия не выходит за рамку области */
      var dx = ex - d.last[0], dy = ey - d.last[1];
      if (dx * dx + dy * dy < minD * minD) continue;
      if (d.pts.length / 2 >= cfg.pts * 3) break;
      var p = toLocal(ex, ey); d.pts.push(p[0], p[1]); d.last = [ex, ey];
    }
    tmp.P = new Float32Array(d.pts); tmp.bb = null; dirty = true;
  }
  function limitsFor() {
    var a = isAdmin(); return { alive: a ? (cfg.inf_a ? 1e9 : cfg.alive_a) : cfg.alive_b, day: a ? (cfg.inf_a ? 1e9 : cfg.day_a) : cfg.day_b };
  }
  function usage() {
    var u = me(), alive = 0, day = 0, now = Date.now();
    S.forEach(function (s) { if (s.uid === u) { alive++; if (now - s.ts < 864e5) day++; } });
    return { alive: alive, day: day };
  }
  function ints(P) { var o = new Array(P.length); for (var i = 0; i < P.length; i++) o[i] = Math.round(P[i] * 4); return o; }
  async function commit(s) {                           /* отправка на сервер, оптимистично показываем сразу */
    var lim = limitsFor(), u = usage();
    if (u.alive >= lim.alive) { toast('🖌️ Лимит рисунков: ' + lim.alive + '. Сотри старые 🧽'); return false; }
    if (u.day >= lim.day) { toast('🖌️ Лимит за 24 часа: ' + lim.day); return false; }
    s.tmp = true; s.name = (typeof currentProfile !== 'undefined' && currentProfile) ? currentProfile.username : '';
    addStroke(s);
    var body = { k: s.k, b: s.b, bid: s.bid || undefined, c: s.c, w: Math.round(s.w * 10) / 10, p: ints(s.P), sd: s.sd };
    if (s.at) body.a = { t: s.at, id: s.aid, s: Math.round(s.as * 10) / 10 };
    if (s.k === 't') { body.t = s.txt; body.f = s.font; body.x = s.fx; }
    var res;
    try { res = await SB().rpc('brush_add', { p: body }); } catch (e) { res = { error: e }; }
    var d = res && res.data;
    if (!d || !d.ok) {
      delStroke(s.id);
      var er = d && d.err, m = { limit: 'Лимит рисунков исчерпан', day: 'Лимит за 24 часа исчерпан', role: 'Рисовать могут бустеры', off: 'Кисть сейчас выключена', rate: 'Не так быстро 🙂', anchor: 'Эта планета уже исчезла', cb: 'Эта кисть недоступна', ban: 'Рисовать нельзя', auth: 'Войди в аккаунт' }[er];
      toast('🖌️ ' + (m || 'Не удалось сохранить рисунок (нужно выполнить SQL для кисти?)'));
      return false;
    }
    S.delete(s.id); s.id = d.id; s.tmp = false; if (d.created_at) s.ts = Date.parse(d.created_at) || s.ts;
    S.set(s.id, s); refreshUI(); return true;
  }
  function endStroke(e) {
    var d = drawing; if (!d || (e && e.pointerId !== d.pid)) return;
    drawing = null; var s = tmp; tmp = null;
    var P = s.P, eps = 0.5, out = P;
    do { out = rdp(P, eps); eps *= 1.6; } while (out.length / 2 > cfg.pts && eps < 60);
    if (out.length / 2 > cfg.pts) out = out.subarray(0, cfg.pts * 2);
    if (out.length < 4) out = new Float32Array([out[0], out[1], out[0], out[1]]);
    s.P = out; s.bb = null; s.cache = null; dirty = true;
    commit(s);
  }
  /* текст */
  function placeText(e) {
    if (!canDraw()) return;
    var t = (st.text || '').trim().slice(0, cfg.txt);
    if (!t) { toast('🔤 Сначала напиши текст в панели'); var inp = document.getElementById('br-text'); if (inp) inp.focus(); return; }
    if (!cfg.text_b && !isAdmin()) { toast('🔤 Текст сейчас отключён'); return; }
    var A = null;
    if (needArea()) { var w0 = wpt(e.clientX, e.clientY); A = areaAt(w0[0], w0[1]); if (!A) { needAreaMsg(); return; } }
    var anchor = pickAnchor(e.clientX, e.clientY); drawing = { anchor: anchor };
    var p = toLocal(e.clientX, e.clientY); drawing = null;
    loadFont(st.font);
    var s = mk({ k: 't', P: new Float32Array([p[0], p[1]]), txt: t, font: st.font, fx: st.fx, w: Math.max(10, Math.min(120, st.size * 3.2)), at: anchor ? anchor.t : null, aid: anchor ? anchor.id : null, as: anchor ? anchor.s : 0 });
    if (A) {                                             /* надпись целиком должна поместиться в область */
      mc.font = textFont(s); var tw = mc.measureText(s.txt).width / 2, hh = s.w * 0.8, z = ZOOM(), bad = false;
      [[-tw, -hh], [tw, -hh], [-tw, hh], [tw, hh]].forEach(function (c) {
        var lx = p[0] + c[0], ly = p[1] + c[1], wx = anchor ? (anchor.cx + lx * z) / z - CAMX() : lx, wy = anchor ? (anchor.cy + ly * z) / z - CAMY() : ly;
        if (wx < A.x - 1 || wx > A.x + A.w + 1 || wy < A.y - 1 || wy > A.y + A.h + 1) bad = true;
      });
      if (bad) { toast('🔤 Надпись не влезает в область — сделай её меньше или поставь ближе к центру'); return; }
    }
    commit(s);
  }

  /* ---------- ластик ---------- */
  function hit(s, sx, sy, rad) {
    var T = tf(s); if (!T) return false;
    var x = (sx - T.tx) / T.a, y = (sy - T.ty) / T.a, r = rad / T.a + s.w * 0.5, bb = bboxOf(s);
    if (x < bb[0] - rad / T.a || x > bb[2] + rad / T.a || y < bb[1] - rad / T.a || y > bb[3] + rad / T.a) return false;
    if (s.k === 't') return true;
    var P = s.P, n = P.length / 2;
    if (n === 1) return Math.hypot(P[0] - x, P[1] - y) <= r;
    for (var i = 0; i < n - 1; i++) {
      var ax = P[i * 2], ay = P[i * 2 + 1], bx = P[i * 2 + 2], by = P[i * 2 + 3], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      var t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) <= r) return true;
    }
    return false;
  }
  var erasing = false, gone = new Set();
  function eraseAt(x, y) {
    var u = me(), adm = isAdmin(), best = null;
    S.forEach(function (s) { if (s.tmp || gone.has(s.id)) return; if (s.uid !== u && !adm) return; if (hit(s, x, y, 12)) best = s; });
    if (best) {
      gone.add(best.id); delStroke(best.id); refreshUI();
      SB().rpc('brush_del', { p_id: best.id }).then(function (r) { if (r && r.data === false) toast('🧽 Нельзя стереть чужой рисунок'); }).catch(function () {});
    }
  }
  async function undo() {
    var u = me(), last = null; S.forEach(function (s) { if (s.uid === u && !s.tmp && (!last || s.ts > last.ts)) last = s; });
    if (!last) { toast('↩ Нечего отменять'); return; }
    delStroke(last.id); refreshUI();
    try { await SB().rpc('brush_del', { p_id: last.id }); } catch (e) {}
  }

  /* ---------- владелец чистит свои планеты и декорации от чужих рисунков ---------- */
  function mineSet() {
    var u = me(), m = {}; if (!u) return m;
    try { planetsCache.forEach(function (p) { if (p.user_id === u) m['p' + p.id] = 1; }); } catch (e) {}
    try { decosCache.forEach(function (p) { if (p.user_id === u) m['d' + p.id] = 1; }); } catch (e) {}
    return m;
  }
  function atOf(t) { return t === 'planet' ? 'p' : t === 'deco' ? 'd' : t; }
  function foreignOn(t, id) {                         /* сколько чужих рисунков на этой планете/декорации */
    var at = atOf(t), u = me(), n = 0;
    S.forEach(function (x) { if (!x.tmp && x.at === at && String(x.aid) === String(id) && x.uid !== u) n++; });
    return n;
  }
  function foreignMine() {                            /* сколько чужих рисунков на всех моих планетах и декорациях */
    var m = mineSet(), u = me(), n = 0;
    S.forEach(function (x) { if (!x.tmp && x.at && x.uid !== u && m[x.at + x.aid]) n++; });
    return n;
  }
  async function runClean(at, id) {                   /* at/id = null -> все мои планеты и декорации */
    var u = me(), m = at ? null : mineSet(), ids = [];
    S.forEach(function (x) {
      if (x.tmp || !x.at || x.uid === u) return;
      if (at ? (x.at === at && String(x.aid) === String(id)) : m[x.at + x.aid]) ids.push(x.id);
    });
    ids.forEach(delStroke); refreshUI();
    var r; try { r = await SB().rpc('brush_owner_clear', { p_type: at, p_id: id == null ? null : String(id) }); } catch (e) { r = { error: e }; }
    if (!r || r.error || typeof r.data !== 'number') { toast('❌ Не удалось стереть (нужно выполнить SQL brush_owner_clear?)'); await loadAll(); return false; }
    toast('🧹 Стёрто чужих рисунков: ' + r.data); return true;
  }
  async function cleanItem(t, id) {
    var n = foreignOn(t, id); if (!n) { toast('🧹 Чужих рисунков здесь нет'); return false; }
    if (!confirm('Стереть чужие рисунки (' + n + ') с этого объекта? Твои рисунки останутся.')) return false;
    return runClean(atOf(t), id);
  }
  async function cleanMine() {
    var n = foreignMine(); if (!n) { toast('🧹 Чужих рисунков на твоих планетах нет'); return; }
    if (!confirm('Стереть чужие рисунки (' + n + ') со всех твоих планет и декораций? Твои рисунки останутся.')) return;
    await runClean(null, null);
  }
  function mountPanelBtn() {                          /* кнопка в плавающей панели планеты/декорации */
    var p = document.getElementById('item-float-panel'); if (!p || document.getElementById('ifp-clear-btn')) return !!p;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.id = 'ifp-clear-btn'; b.style.display = 'none';
    b.textContent = '🧹 Чужие рисунки';
    b.addEventListener('click', async function () {
      var it; try { it = floatPanelItem; } catch (e) {} if (!it || !it.id) return;
      if (await cleanItem(it.type, it.id)) { try { closeFloatPanel(); } catch (e) {} } else upd();
    });
    var last = p.lastElementChild; if (last) p.insertBefore(b, last); else p.appendChild(b);
    function upd() {
      var it; try { it = floatPanelItem; } catch (e) {}
      var ok = !!(it && it.id) && p.classList.contains('visible') && me() && foreignOn(it.type, it.id) > 0;
      if (ok) { var n = foreignOn(it.type, it.id); b.textContent = '🧹 Чужие рисунки (' + n + ')'; }
      b.style.display = ok ? '' : 'none';
    }
    new MutationObserver(upd).observe(p, { attributes: true, attributeFilter: ['class'] });
    var orig = window.showFloatPanel;                  /* панель могут открыть повторно для другого объекта — класс не меняется */
    if (typeof orig === 'function' && !orig._br) { window.showFloatPanel = function () { var r = orig.apply(this, arguments); try { upd(); } catch (e) {} return r; }; window.showFloatPanel._br = 1; }
    return true;
  }

  /* ---------- слой ввода ---------- */
  function mountCap() {
    if (cap) return;
    cap = document.createElement('div'); cap.id = 'brush-cap';
    cap.style.cssText = 'position:fixed;inset:0;z-index:90;touch-action:none;cursor:crosshair;display:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent';
    document.body.appendChild(cap);
    cap.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      if (e.pointerType === 'touch' && drawing) return;
      try { cap.setPointerCapture(e.pointerId); } catch (er) {}
      e.preventDefault();
      if (st.tool === 'draw') startStroke(e);
      else if (st.tool === 'text') placeText(e);
      else if (st.tool === 'erase') { erasing = true; gone.clear(); eraseAt(e.clientX, e.clientY); }
      else if (st.tool === 'area') areaDown(e);
    });
    cap.addEventListener('pointermove', function (e) {
      if (st.tool === 'draw') moveStroke(e);
      else if (st.tool === 'area') areaMove(e);
      else if (st.tool === 'erase' && erasing) eraseAt(e.clientX, e.clientY);
    });
    var up = function (e) { if (st.tool === 'draw') endStroke(e); else if (st.tool === 'area') areaUp(); erasing = false; };
    cap.addEventListener('pointerup', up); cap.addEventListener('pointercancel', function (e) { if (drawing) { drawing = null; tmp = null; dirty = true; } areaSel = null; erasing = false; });
    cap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cap.addEventListener('wheel', function (e) {          /* колесо не должно «застревать» на слое рисования */
      cap.style.pointerEvents = 'none'; var t = document.elementFromPoint(e.clientX, e.clientY); cap.style.pointerEvents = '';
      if (t) t.dispatchEvent(new WheelEvent('wheel', e));
    }, { passive: true });
  }
  function syncCap() {
    mountCap();
    cap.style.display = active ? '' : 'none';
    cap.style.pointerEvents = active && st.tool !== 'hand' ? 'auto' : 'none';
    cap.style.cursor = st.tool === 'erase' ? 'cell' : st.tool === 'text' ? 'text' : 'crosshair';
  }

  /* ---------- интерфейс ---------- */
  var dock = null, fab = null;
  function css() {
    if (document.getElementById('brush-css')) return;
    var s = document.createElement('style'); s.id = 'brush-css';
    s.textContent =
      '#brush-fab.br-solo{position:fixed;bottom:22px;left:82px;z-index:100;width:48px;height:48px;border-radius:50%;border:1.5px solid rgba(103,232,249,.55);cursor:pointer;display:none;align-items:center;justify-content:center;color:#ecfeff;font-size:22px;padding:0;' +
      'background:radial-gradient(circle at 34% 26%,rgba(103,232,249,.45),rgba(30,41,90,.75) 70%);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 16px rgba(0,0,0,.45),0 0 14px rgba(103,232,249,.25);-webkit-tap-highlight-color:transparent;transition:transform .15s}' +
      '#brush-fab.br-solo:active{transform:scale(.92)}#brush-fab.br-solo.on{box-shadow:0 0 0 3px rgba(103,232,249,.35),0 0 22px rgba(103,232,249,.6)}' +
      '#bottom-left .hd-orb.hd-brush{color:#ecfeff;background:radial-gradient(circle at 34% 26%,#a5f3fc 0%,#22d3ee 26%,#0e7490 58%,#083344 86%,#04141d 100%);box-shadow:0 0 0 1px rgba(165,243,252,.4),0 6px 16px rgba(0,0,0,.5),0 0 18px rgba(34,211,238,.45),inset 0 -7px 12px rgba(139,92,246,.28),inset 0 4px 8px rgba(255,255,255,.2)}' +
      '#bottom-left .hd-orb.hd-brush .hd-ic{width:23px;height:23px;stroke-width:2;filter:drop-shadow(0 1px 3px rgba(0,40,60,.6))}#bottom-left .hd-orb.hd-brush.on{box-shadow:0 0 0 2px #fff,0 0 22px rgba(103,232,249,.85),inset 0 4px 8px rgba(255,255,255,.2)}' +
      'html.lg-on:not(.god-theme) #bottom-left .hd-orb.hd-brush::before{background-color:rgba(34,211,238,calc(var(--lg-ca,.2) + .12))}' +
      '#br-menu{position:fixed;z-index:120;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:18px;min-width:220px;background:rgba(10,14,34,.88);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(14px) saturate(1.6);-webkit-backdrop-filter:blur(14px) saturate(1.6);box-shadow:0 10px 36px rgba(0,0,0,.55);animation:brMenu .18s ease-out}' +
      '@keyframes brMenu{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}' +
      '#br-menu button{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.06);color:#e2e8f0;cursor:pointer;text-align:left;font:inherit;-webkit-tap-highlight-color:transparent}' +
      '#br-menu button:hover{background:rgba(103,232,249,.14);border-color:rgba(103,232,249,.5)}#br-menu i{font-style:normal;font-size:24px}#br-menu span{display:flex;flex-direction:column;gap:1px}#br-menu b{font-size:13px}#br-menu em{font-style:normal;font-size:10.5px;color:#94a3b8}' +
      '#add-content-btn.br-act{box-shadow:0 0 0 2px #fff,0 0 22px rgba(103,232,249,.85)!important}' +
      '#brush-dock{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:110;width:min(560px,calc(100vw - 16px));display:none;flex-direction:column;gap:7px;padding:9px 10px;border-radius:18px;' +
      'background:rgba(10,14,34,.78);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(14px) saturate(1.6);-webkit-backdrop-filter:blur(14px) saturate(1.6);box-shadow:0 10px 36px rgba(0,0,0,.55);color:#e2e8f0;font:12px "Exo 2",system-ui,sans-serif;touch-action:manipulation}' +
      '#brush-dock.on{display:flex}#brush-dock .br-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}' +
      '#brush-dock .br-brushes{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}#brush-dock .br-brushes::-webkit-scrollbar{display:none}' +
      '#brush-dock button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      '.br-b{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:1px;min-width:50px;padding:5px 4px;border-radius:11px;border:1px solid transparent;background:rgba(255,255,255,.06);font-size:10px}' +
      '.br-b i{font-style:normal;font-size:18px;line-height:1.1}.br-b.on{border-color:rgba(103,232,249,.7);background:rgba(103,232,249,.18)}' +
      '.br-sw{width:22px;height:22px;border-radius:50%;border:2px solid rgba(255,255,255,.25);padding:0;flex:0 0 auto}.br-sw.on{border-color:#fff;box-shadow:0 0 0 2px rgba(103,232,249,.7)}' +
      '#br-color{width:30px;height:26px;padding:0;border:0;background:none;border-radius:6px;flex:0 0 auto}' +
      '#br-size{flex:1;min-width:80px;accent-color:#67e8f9}.br-t{flex:0 0 auto;min-width:38px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);font-size:16px;padding:0 8px}' +
      '.br-t.on{border-color:rgba(103,232,249,.8);background:rgba(103,232,249,.22)}.br-t.x{margin-left:auto}' +
      '#br-text,#br-font,#br-fx{height:32px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;padding:0 8px;font:inherit;min-width:0}' +
      '#br-text{flex:1 1 140px}#br-font option,#br-fx option{background:#0b1030;color:#fff}.br-q{font-size:10px;color:#94a3b8;margin-left:4px;white-space:nowrap}' +
      '.br-ar{display:inline-flex;align-items:center;gap:2px;font-size:11px;padding:2px 3px 2px 8px;border-radius:10px;border:1px dashed rgba(103,232,249,.6);color:#ecfeff}.br-ar button{border:0;background:none;color:inherit;cursor:pointer;font-size:11px;padding:2px 5px;border-radius:50%;opacity:.75}.br-ar button:hover{opacity:1;background:rgba(255,255,255,.14)}#brush-dock .br-t.ok{border-color:#4ade80;color:#bbf7d0}' +
      'html.lg-on .br-ar{border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.1);color:#fff}html.god-theme .br-ar{border:1px solid #fff;color:#fff}' +
      '@media (pointer:coarse){.br-ar{padding:3px 4px 3px 10px;font-size:12px}.br-ar button{min-width:30px;min-height:30px;font-size:13px}#br-arearow .br-t{min-width:44px;min-height:40px}}' +
      '.br-b i img{width:22px;height:22px;object-fit:contain;display:block}.br-b{position:relative}.br-b .br-x{display:none;position:absolute;top:-3px;right:-3px;width:16px;height:16px;line-height:15px;text-align:center;border-radius:50%;background:#ef4444;color:#fff;font-size:12px}.br-b.on .br-x{display:block}' +
      '#br-up{position:fixed;inset:0;z-index:2147483200;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:13px "Exo 2",system-ui,sans-serif;color:#e2e8f0}' +
      '.br-upbox{width:min(300px,calc(100vw - 32px));display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:18px;background:rgba(10,14,34,.95);border:1px solid rgba(255,255,255,.18);box-shadow:0 14px 44px rgba(0,0,0,.6)}' +
      '.br-uph{font-weight:700;font-size:15px}#br-upc{align-self:center;width:160px;height:160px;border-radius:12px;background:repeating-conic-gradient(#1e293b 0 25%,#0f172a 0 50%) 0 0/20px 20px}' +
      '#br-upn{height:34px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;padding:0 10px;font:inherit}.br-upbox label{display:flex;gap:8px;align-items:center;cursor:pointer}.br-uprow{display:flex;gap:8px}.br-uprow button{flex:1;color:#fff;cursor:pointer}' +
      '.br-prev{height:26px;flex:1;min-width:70px;border-radius:8px;background:rgba(0,0,0,.35)}' +
      '#brush-set{display:flex;flex-direction:column;gap:8px;padding-top:10px;margin-top:2px;border-top:1px solid var(--glass-border,rgba(255,255,255,.12))}' +
      '#brush-set .bs-h{font-size:10px;color:var(--text-dim,#94a3b8);letter-spacing:.4px}';
    document.head.appendChild(s);
  }
  function refreshUI() {
    var ca = document.getElementById('br-clean-all');
    if (ca) { var cn = me() ? foreignMine() : 0; ca.style.display = me() ? '' : 'none'; ca.style.opacity = cn ? '' : '.55'; ca.textContent = '🧹 Убрать чужие рисунки' + (cn ? ' (' + cn + ')' : ''); }
    var ab = document.getElementById('add-content-btn'), abOk = !!ab && ab.style.display !== 'none' && !ab.disabled;
    if (ab) ab.classList.toggle('br-act', active && canDraw());
    if (fab) fab.style.display = canDraw() && !abOk ? 'flex' : 'none';
    if (!dock) return;
    var nb = document.getElementById('br-new'), want = cbOn(); if (!!nb !== want && !refreshUI._r) { refreshUI._r = 1; renderStrip(); refreshUI._r = 0; return; }
    var q = document.getElementById('br-q');
    if (q) { var l = limitsFor(), u = usage(); q.textContent = '✏️ ' + u.alive + (l.alive < 1e8 ? '/' + l.alive : '') + ' · 24ч ' + u.day + (l.day < 1e8 ? '/' + l.day : ''); }
    var ar = document.getElementById('br-arearow'), na = showAreaUI();
    if (ar) {
      var sg = na ? areas.map(function (a) { return a.id + a.w + a.h; }).join() + '|' + areaN() + '|' + (areaPend ? areaPend.w + 'x' + areaPend.h : '') : '';
      ar.style.display = na ? 'flex' : 'none';
      if (ar._sg !== sg) {
        ar._sg = sg;
        ar.innerHTML = na ? (areaPend ? '<span class="br-q" style="margin:0">▭ ' + Math.round(areaPend.w) + '×' + Math.round(areaPend.h) + ' — сохранить область?</span><button type="button" class="br-t ok" data-arok="1" aria-label="Сохранить область">✓</button><button type="button" class="br-t" data-arno="1" aria-label="Отмена">✕</button><span style="flex-basis:100%;height:0"></span>' : '') + '<span class="br-q" style="margin:0">▭ Области ' + areas.length + '/' + areaN() + '</span>' + areas.map(function (a, i) { return '<span class="br-ar">' + (i + 1) + ' · ' + Math.round(a.w) + '×' + Math.round(a.h) + '<button type="button" data-arx="' + esc(a.id) + '" title="Удалить область (рисунки останутся)" aria-label="Удалить область ' + (i + 1) + '">✕</button></span>'; }).join('') + (areas.length < areaN() && !areaPend ? '<span class="br-q">нажми ▭: коснись места или протяни рамку</span>' : '') : '';
      }
    }
    if (!na && st.tool === 'area') { st.tool = 'draw'; syncCap(); }
    var abt = dock.querySelector('[data-tool="area"]'); if (abt) abt.style.display = na ? '' : 'none';
    var ts = document.getElementById('br-textrow'); if (ts) ts.style.display = st.tool === 'text' ? 'flex' : 'none';
    var tb = document.querySelectorAll('#brush-dock [data-tool]'); for (var i = 0; i < tb.length; i++) tb[i].classList.toggle('on', tb[i].dataset.tool === st.tool);
    var bb = document.querySelectorAll('#brush-dock .br-b'); for (i = 0; i < bb.length; i++) bb[i].classList.toggle('on', bb[i].dataset.b === st.brush && (st.brush !== 'custom' || bb[i].dataset.cb === st.cb));
    var sw = document.querySelectorAll('#brush-dock .br-sw'); for (i = 0; i < sw.length; i++) sw[i].classList.toggle('on', sw[i].dataset.c === st.color);
    var cc = document.getElementById('br-color'); if (cc && cc.value !== st.color) cc.value = st.color;
    var brs = document.getElementById('br-brushes'); if (brs) brs.style.display = st.tool === 'text' ? 'none' : 'flex';
  }
  function buildDock() {
    if (dock) return; css();
    fab = document.createElement('button'); fab.id = 'brush-fab'; fab.type = 'button'; fab.title = 'Кисть (B)'; fab.setAttribute('aria-label', 'Кисть: рисовать в космосе');
    var bl = document.getElementById('bottom-left');
    if (bl) { fab.className = 'hd-orb hd-brush'; fab.innerHTML = '<svg class="hd-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3-.1-.1-3z"/><path d="M8.9 14.7C6.3 14.7 5 16.4 5 18.3c0 1.4-.8 2.3-2 2.7 3.9 1.3 8.6.3 8.6-3.5 0-1.5-1.2-2.8-2.7-2.8z"/></svg>'; bl.appendChild(fab); }
    else { fab.className = 'br-solo'; fab.innerHTML = '🖌️'; document.body.appendChild(fab); }
    fab.addEventListener('click', function () { setActive(!active); });
    dock = document.createElement('div'); dock.id = 'brush-dock'; dock.setAttribute('role', 'toolbar'); dock.setAttribute('aria-label', 'Кисть');
    dock.innerHTML =
      '<div class="br-row br-brushes" id="br-brushes"></div>' +
      '<div class="br-row" id="br-textrow" style="display:none"><input id="br-text" type="text" maxlength="60" placeholder="Текст для космоса…"><select id="br-font">' +
      FONTS.map(function (f) { return '<option value="' + f[0] + '">' + f[1] + '</option>'; }).join('') + '</select><select id="br-fx"><option value="">Обычный</option><option value="n">Неон</option><option value="o">Контур</option></select></div>' +
      '<div class="br-row">' + PALETTE.map(function (c) { return '<button type="button" class="br-sw" data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>'; }).join('') +
      '<input type="color" id="br-color" aria-label="Свой цвет"></div>' +
      '<div class="br-row"><span>✏️</span><input id="br-size" type="range" min="2" max="40" step="1" aria-label="Толщина"><canvas class="br-prev" id="br-prev" width="220" height="52"></canvas></div>' +
      '<div class="br-row" id="br-arearow" style="display:none"></div>' +
      '<div class="br-row"><button type="button" class="br-t" data-tool="draw" title="Рисовать">🖌️</button><button type="button" class="br-t" data-tool="text" title="Текст">🔤</button>' +
      '<button type="button" class="br-t" data-tool="erase" title="Ластик (свои рисунки)">🧽</button><button type="button" class="br-t" data-tool="hand" title="Двигать космос">✋</button><button type="button" class="br-t" data-tool="area" title="Выбрать область рисования">▭</button>' +
      '<button type="button" class="br-t" id="br-undo" title="Отменить">↩</button><span class="br-q" id="br-q"></span><button type="button" class="br-t x" id="br-close" title="Закрыть">✕</button></div>';
    document.body.appendChild(dock);
    renderStrip(); loadMine();
    dock.addEventListener('click', function (e) {
      if (e.target.closest('.br-x')) { var xb = e.target.closest('button'); delBrush(xb && xb.dataset.cb); return; }
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.arx) { delArea(b.dataset.arx); return; }
      if (b.dataset.arok) { areaOk(); return; }
      if (b.dataset.arno) { areaNo(); return; }
      if (b.id === 'br-new') { openUpload(); return; }
      if (b.dataset.b) { st.brush = b.dataset.b; if (st.brush === 'custom') { st.cb = b.dataset.cb; LS.s('br_cb', st.cb); } LS.s('br_brush', st.brush); if (st.tool !== 'draw' && st.tool !== 'text') st.tool = 'draw'; }
      else if (b.dataset.c) { st.color = b.dataset.c; LS.s('br_color', st.color); }
      else if (b.dataset.tool) { st.tool = b.dataset.tool; if (st.tool !== 'area') areaPend = null; syncCap(); }
      else if (b.id === 'br-undo') undo();
      else if (b.id === 'br-close') setActive(false);
      refreshUI(); preview();
    });
    var cc = document.getElementById('br-color'); cc.addEventListener('input', function () { st.color = cc.value; LS.s('br_color', st.color); refreshUI(); preview(); });
    var sz = document.getElementById('br-size'); sz.value = st.size; sz.addEventListener('input', function () { st.size = +sz.value; LS.s('br_size', st.size); preview(); });
    var tx = document.getElementById('br-text'); tx.addEventListener('input', function () { st.text = tx.value; });
    tx.addEventListener('keydown', function (e) { e.stopPropagation(); }); tx.addEventListener('keyup', function (e) { e.stopPropagation(); });
    var fn = document.getElementById('br-font'); fn.value = st.font; fn.addEventListener('change', function () { st.font = fn.value; LS.s('br_font', st.font); loadFont(st.font); });
    var fx = document.getElementById('br-fx'); fx.value = st.fx; fx.addEventListener('change', function () { st.fx = fx.value; LS.s('br_fx', st.fx); });
    loadFont(st.font); refreshUI(); preview();
  }
  function renderStrip() {
    var el = document.getElementById('br-brushes'); if (!el) return;
    var h = BRUSHES.map(function (b) { return '<button type="button" class="br-b" data-b="' + b[0] + '"><i>' + b[1] + '</i>' + b[2] + '</button>'; }).join('');
    h += myCB.map(function (b) { return '<button type="button" class="br-b" data-b="custom" data-cb="' + b.id + '"><i><img src="' + b.img + '" alt=""></i>' + esc(b.name.slice(0, 9)) + '<span class="br-x" title="Удалить кисть">×</span></button>'; }).join('');
    if (cbOn()) h += '<button type="button" class="br-b" id="br-new"><i>➕</i>Своя</button>';
    el.innerHTML = h; refreshUI();
  }
  function cbOn() { return canDraw() && (cfg.cb_on || isAdmin()); }
  async function delBrush(id) {
    if (!id || !confirm('Удалить эту кисть вместе со всеми рисунками, сделанными ею?')) return;
    var r; try { r = await SB().rpc('brush_cb_del', { p_id: id }); } catch (e) {}
    if (r && r.data === true) {
      CB.delete(id); S.forEach(function (s, k) { if (s.bid === id) delStroke(k); }); if (st.cb === id) { st.brush = 'neon'; st.cb = ''; LS.s('br_brush', 'neon'); }
      syncMine(); renderStrip(); preview(); toast('🗑️ Кисть удалена');
    } else toast('❌ Не удалось удалить кисть');
  }
  /* загрузка своей картинки: уменьшаем, чистим фон, сохраняем как штамп */
  function openUpload() {
    if (!cbOn()) { toast('🖼️ Свои кисти сейчас отключены'); return; }
    if (myCB.length >= cbLimit()) { toast('🖼️ Лимит своих кистей: ' + cbLimit() + '. Удали одну (×)'); return; }
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) uploadDialog(f); });
    inp.click();
  }
  function uploadDialog(file) {
    var url = URL.createObjectURL(file), im = new Image();
    im.onerror = function () { URL.revokeObjectURL(url); toast('🖼️ Не удалось открыть картинку'); };
    im.onload = function () {
      URL.revokeObjectURL(url);
      var ov = document.createElement('div'); ov.id = 'br-up';
      ov.innerHTML = '<div class="br-upbox"><div class="br-uph">🖼️ Новая кисть</div><canvas id="br-upc" width="160" height="160"></canvas>' +
        '<input id="br-upn" type="text" maxlength="24" placeholder="Название кисти">' +
        '<label><input type="checkbox" id="br-upbg" checked> Убрать светлый фон</label>' +
        '<label><input type="checkbox" id="br-upt"> Красить в цвет кисти</label>' +
        '<div class="br-uprow"><button type="button" id="br-upok" class="br-t">💾 Сохранить</button><button type="button" id="br-upno" class="br-t">Отмена</button></div></div>';
      document.body.appendChild(ov);
      var $ = function (id) { return document.getElementById(id); }, out = null;
      $('br-upn').value = (file.name || 'Кисть').replace(/\.[^.]+$/, '').slice(0, 24);
      var stop = function (e) { e.stopPropagation(); }; $('br-upn').addEventListener('keydown', stop); $('br-upn').addEventListener('keyup', stop);
      var build = function () {
        var bg = $('br-upbg').checked, tint = $('br-upt').checked, d;
        for (var sz = 96; sz >= 40; sz -= 16) {
          var k = sz / Math.max(im.naturalWidth, im.naturalHeight, 1), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
          var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h);
          if (bg) { var id = g.getImageData(0, 0, w, h), a = id.data; for (var i = 0; i < a.length; i += 4) { var l = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) / 255, f = Math.min(1, Math.max(0, (l - 0.72) / 0.22)); a[i + 3] = Math.round(a[i + 3] * (1 - f)); } g.putImageData(id, 0, 0); }
          d = c.toDataURL('image/png'); if (d.length <= 45000) break;
        }
        out = { img: d, tint: tint };
        var pc = $('br-upc'), pg = pc.getContext('2d'); pg.clearRect(0, 0, 160, 160);
        var t = new Image(); t.onload = function () {
          var iw = t.naturalWidth, ih = t.naturalHeight, kk = 140 / Math.max(iw, ih), src = t;
          if (tint) { var cc = document.createElement('canvas'); cc.width = iw; cc.height = ih; var cg = cc.getContext('2d'); cg.drawImage(t, 0, 0); cg.globalCompositeOperation = 'source-in'; cg.fillStyle = st.color; cg.fillRect(0, 0, iw, ih); src = cc; }
          pg.drawImage(src, 80 - iw * kk / 2, 80 - ih * kk / 2, iw * kk, ih * kk);
        }; t.src = d;
      };
      $('br-upbg').addEventListener('change', build); $('br-upt').addEventListener('change', build); build();
      var close = function () { ov.remove(); };
      $('br-upno').addEventListener('click', close); ov.addEventListener('pointerdown', function (e) { if (e.target === ov) close(); });
      $('br-upok').addEventListener('click', async function () {
        var nm = $('br-upn').value.trim(); if (!nm) { toast('Назови кисть'); return; } if (!out || out.img.length > 60000) { toast('🖼️ Картинка слишком большая'); return; }
        $('br-upok').disabled = true;
        var r; try { r = await SB().rpc('brush_cb_add', { p: { name: nm, img: out.img, tint: out.tint } }); } catch (e) {}
        var d = r && r.data;
        if (d && d.ok) {
          var b = addBrush({ id: d.id, name: nm, user_id: me(), tint: out.tint, img: out.img }); syncMine();
          st.brush = 'custom'; st.cb = b.id; LS.s('br_brush', 'custom'); LS.s('br_cb', b.id); st.tool = 'draw'; syncCap(); renderStrip(); preview(); close(); toast('🖼️ Кисть «' + nm + '» готова!');
        } else {
          $('br-upok').disabled = false;
          var m = { limit: 'Лимит своих кистей исчерпан', off: 'Свои кисти отключены', role: 'Рисовать могут бустеры', bad: 'Картинка не подошла' }[d && d.err];
          toast('🖼️ ' + (m || 'Не удалось сохранить (нужно выполнить SQL для кистей?)'));
        }
      });
    };
    im.src = url;
  }
  function preview() {                                  /* маленький пример кисти в панели */
    var c = document.getElementById('br-prev'); if (!c) return; var g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    var w = Math.min(st.size, 14), P = new Float32Array(26);
    for (var i = 0; i < 13; i++) { P[i * 2] = 14 + i * 16; P[i * 2 + 1] = 26 + Math.sin(i * 0.9) * 11; }
    var s = { k: 's', b: st.brush, c: st.color, w: w, P: P, sd: 7, txt: '', fx: '' };
    if (st.tool === 'text') { s = { k: 't', c: st.color, w: 24, P: new Float32Array([110, 26]), txt: (st.text || 'Текст').slice(0, 14), font: st.font, fx: st.fx }; }
    drawStroke(g, s);
  }
  /* единая кнопка «+»: выбор — планета/декорация или рисование */
  var menu = null, bypass = false;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu(btn) {
    closeMenu(); css();
    var r = btn.getBoundingClientRect();
    menu = document.createElement('div'); menu.id = 'br-menu';
    menu.style.left = Math.max(8, r.left) + 'px'; menu.style.bottom = (window.innerHeight - r.top + 10) + 'px';
    menu.innerHTML = '<button type="button" data-a="add"><i>🪐</i><span><b>Добавить</b><em>планету или декорацию</em></span></button>' +
      '<button type="button" data-a="draw"><i>🖌️</i><span><b>' + (active ? 'Закончить рисование' : 'Рисовать') + '</b><em>кисти, текст и свои штампы</em></span></button>';
    document.body.appendChild(menu);
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a; closeMenu();
      if (a === 'draw') setActive(!active);
      else if (a === 'add') { bypass = true; try { btn.click(); } finally { bypass = false; } }
    });
  }
  function hookAdd() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('#add-content-btn');
      if (menu && !(e.target.closest && e.target.closest('#br-menu')) && !btn) { closeMenu(); return; }
      if (!btn || bypass || !canDraw()) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (menu) closeMenu(); else openMenu(btn);
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  }
  function setActive(v) {
    closeMenu();
    if (v && !canDraw()) { toast('🖌️ Рисовать могут бустеры'); return; }
    active = !!v; buildDock(); dock.classList.toggle('on', active); fab.classList.toggle('on', active);
    if (active) { st.tool = st.tool === 'hand' ? 'draw' : st.tool; } else { drawing = null; tmp = null; areaPend = null; areaSel = null; }
    syncCap(); refreshUI(); preview(); dirty = true; ensureLoop();
  }

  /* ---------- настройки сайта (⚙️): показывать ли рисунки ---------- */
  function buildSettings() {
    if (document.getElementById('brush-set')) return true;
    var pop = document.getElementById('settings-popup'); if (!pop) return false; css();
    var w = document.createElement('div'); w.id = 'brush-set';
    w.innerHTML = '<div class="bs-h">🖌️ РИСУНКИ В КОСМОСЕ</div><label class="sn-sw" style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:12px;width:100%;margin:0;padding:0"><input type="checkbox" id="br-show" style="position:absolute;opacity:0;pointer-events:none"><i></i><span>Показывать рисунки</span></label><button type="button" class="btn small" id="br-clean-all" title="Стереть чужие рисунки со всех твоих планет и декораций" style="display:none;width:100%">🧹 Убрать чужие рисунки</button>';
    var after = document.getElementById('snow-set') || document.getElementById('ui-style');
    if (after && after.parentNode === pop) after.insertAdjacentElement('afterend', w); else pop.appendChild(w);
    w.querySelector('#br-clean-all').addEventListener('click', cleanMine);
    var ck = w.querySelector('#br-show'); ck.checked = show;
    ck.addEventListener('change', function () { show = ck.checked; LS.s('br_show', show ? '1' : '0'); dirty = true; ensureLoop(); });
    if (!document.getElementById('snow-css')) {            /* если снега нет — нужны стили переключателя */
      var s = document.createElement('style'); s.textContent = '.sn-sw i{flex:0 0 36px;height:20px;border-radius:12px;background:rgba(148,163,184,.3);position:relative;transition:background .2s}.sn-sw i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.4)}.sn-sw input:checked+i{background:linear-gradient(135deg,#67e8f9,#3b82f6)}.sn-sw input:checked+i::after{transform:translateX(16px)}';
      document.head.appendChild(s);
    }
    return true;
  }

  /* ---------- админ-панель: лимиты кисти ---------- */
  function buildAdmin() {
    if (document.getElementById('brush-admin')) return true;
    var tab = document.getElementById('admin-tab-params'); if (!tab) return false;
    var w = document.createElement('div'); w.id = 'brush-admin';
    var num = function (id, v, mx) { return '<input type="number" id="' + id + '" value="' + v + '" min="0" max="' + (mx || 9999) + '">'; };
    w.innerHTML =
      '<div class="admin-section-title">🖌️ Кисть (рисунки в космосе)</div>' +
      '<div class="params-grid"><div class="param-card"><div class="param-card-title">Общее</div>' +
      '<div class="param-row"><span>Кисть включена</span><input type="checkbox" id="bra-on"></div>' +
      '<div class="param-row"><span>Точек в штрихе</span>' + num('bra-pts', 500, 3000) + '</div>' +
      '<div class="param-row"><span>Длина текста</span>' + num('bra-txt', 40, 200) + '</div>' +
      '<div class="param-row"><span>Текст бустерам</span><input type="checkbox" id="bra-textb"></div>' +
      '<div class="param-row"><span>Хранить дней (0 = вечно)</span>' + num('bra-life', 30, 3650) + '</div>' +
      '<div class="param-row"><span>Пауза между штрихами (мс)</span>' + num('bra-gap', 250, 10000) + '</div>' +
      '<div class="param-row"><span>Свои кисти (картинки)</span><input type="checkbox" id="bra-cbon"></div></div></div>' +
      '<div class="params-grid"><div class="param-card"><div class="param-card-title">Booster</div>' +
      '<div class="param-row"><span>Рисунков всего</span>' + num('bra-alive-b', 40) + '</div>' +
      '<div class="param-row"><span>За 24 часа</span>' + num('bra-day-b', 60) + '</div>' +
      '<div class="param-row"><span>Своих кистей</span>' + num('bra-cb-b', 5, 500) + '</div></div>' +
      '<div class="param-card"><div class="param-card-title">Admin</div>' +
      '<div class="param-row"><span>Рисунков всего</span>' + num('bra-alive-a', 200) + '</div>' +
      '<div class="param-row"><span>За 24 часа</span>' + num('bra-day-a', 400) + '</div>' +
      '<div class="param-row"><span>Своих кистей</span>' + num('bra-cb-a', 30, 2000) + '</div>' +
      '<div class="param-row"><span>♾️ Бесконечно</span><input type="checkbox" id="bra-inf-a"></div></div></div>' +
      '<button class="btn primary" style="width:100%;margin-bottom:8px" id="bra-save">💾 Сохранить параметры кисти</button>' +
      '<div class="params-grid"><div class="param-card"><div class="param-card-title">▭ Области рисования</div>' +
      '<div class="param-row"><span>Рисовать только в области</span><input type="checkbox" id="bra-ar-on"></div>' +
      '<div class="param-row"><span>Booster: сторона области</span>' + num('bra-ar-sb', 300, 5000) + '</div>' +
      '<div class="param-row"><span>Booster: областей на человека</span>' + num('bra-ar-nb', 3, 50) + '</div>' +
      '<div class="param-row"><span>Admin: сторона области</span>' + num('bra-ar-sa', 300, 5000) + '</div>' +
      '<div class="param-row"><span>Admin: областей</span>' + num('bra-ar-na', 3, 50) + '</div>' +
      '<div class="param-row"><span>Админам тоже только в области</span><input type="checkbox" id="bra-ar-adm"></div></div></div>' +
      '<button class="btn primary" style="width:100%;margin-bottom:8px" id="bra-ar-save">💾 Сохранить области</button>' +
      '<div style="display:flex;gap:6px;margin-bottom:14px"><select id="bra-user" style="flex:1;min-width:0;background:rgba(255,255,255,0.05);border:1px solid var(--glass-border);border-radius:8px;padding:7px 10px;color:var(--text-main);font-size:12px"><option value="">— пользователь —</option></select>' +
      '<button class="btn small danger" id="bra-clear-u">🧹 Его рисунки</button><button class="btn small danger" id="bra-clear-all">🗑️ Все</button></div>';
    tab.appendChild(w);
    var $ = function (id) { return document.getElementById(id); };
    var fill = function () {
      $('bra-on').checked = !!cfg.on; $('bra-pts').value = cfg.pts; $('bra-txt').value = cfg.txt; $('bra-textb').checked = !!cfg.text_b; $('bra-life').value = cfg.life; $('bra-gap').value = cfg.gap;
      $('bra-alive-b').value = cfg.alive_b; $('bra-day-b').value = cfg.day_b; $('bra-alive-a').value = cfg.alive_a; $('bra-day-a').value = cfg.day_a; $('bra-inf-a').checked = !!cfg.inf_a;
      $('bra-cbon').checked = !!cfg.cb_on; $('bra-cb-b').value = cfg.cb_b; $('bra-cb-a').value = cfg.cb_a;
      $('bra-ar-on').checked = !!acfg.on; $('bra-ar-sb').value = acfg.s_b; $('bra-ar-nb').value = acfg.n_b; $('bra-ar-sa').value = acfg.s_a; $('bra-ar-na').value = acfg.n_a; $('bra-ar-adm').checked = !!acfg.adm;
    };
    fill(); w._fill = fill;
    var gi = function (id, d) { var v = parseInt($(id).value); return isFinite(v) && v >= 0 ? v : d; };
    $('bra-ar-save').addEventListener('click', async function () {
      var g = function (id, d, mn) { var v = parseInt($(id).value); return isFinite(v) && v >= mn ? v : d; };
      var p = { on: $('bra-ar-on').checked, s_b: g('bra-ar-sb', 300, 50), n_b: g('bra-ar-nb', 3, 1), s_a: g('bra-ar-sa', 300, 50), n_a: g('bra-ar-na', 3, 1), adm: $('bra-ar-adm').checked };
      var r; try { r = await SB().rpc('brush_area_cfg_set', { p: p }); } catch (e) { r = { error: e }; }
      if (r && r.data === true) { acfg = Object.assign({}, ADEF, p); toast('✅ Области сохранены'); dirty = true; ensureLoop(); refreshUI(); }
      else toast('❌ Не удалось сохранить (выполни brush_areas.sql в Supabase)');
    });
    $('bra-save').addEventListener('click', async function () {
      var p = { on: $('bra-on').checked, pts: Math.max(10, gi('bra-pts', 500)), txt: Math.max(1, gi('bra-txt', 40)), text_b: $('bra-textb').checked, life: gi('bra-life', 30), gap: gi('bra-gap', 250),
        alive_b: gi('bra-alive-b', 40), day_b: gi('bra-day-b', 60), alive_a: gi('bra-alive-a', 200), day_a: gi('bra-day-a', 400), inf_a: $('bra-inf-a').checked, cb_on: $('bra-cbon').checked, cb_b: gi('bra-cb-b', 5), cb_a: gi('bra-cb-a', 30) };
      var r = await SB().rpc('brush_cfg_set', { p: p });
      if (r && r.data === true) { cfg = Object.assign({}, DEF, p); toast('✅ Параметры кисти сохранены'); refreshUI(); } else toast('❌ Не удалось сохранить (нужно выполнить SQL для кисти?)');
    });
    var fillUsers = async function () {
      var sel = $('bra-user'); if (!sel || sel.options.length > 1) return;
      try { var r = await SB().from('profiles').select('id,username,role').order('username'); sel.innerHTML = '<option value="">— пользователь —</option>' + ((r && r.data) || []).map(function (u) { return '<option value="' + u.id + '">@' + esc(u.username) + ' (' + u.role + ')</option>'; }).join(''); } catch (e) {}
    };
    $('bra-user').addEventListener('focus', fillUsers); $('bra-user').addEventListener('mousedown', fillUsers);
    $('bra-clear-u').addEventListener('click', async function () {
      var u = $('bra-user').value; if (!u) { toast('Выбери пользователя'); return; }
      if (!confirm('Стереть все рисунки этого пользователя?')) return;
      var r = await SB().rpc('brush_clear', { p_user: u }); toast(r && !r.error ? '🧹 Готово' : '❌ Не удалось'); await loadAll();
    });
    $('bra-clear-all').addEventListener('click', async function () {
      if (!confirm('Стереть ВСЕ рисунки в космосе? Это нельзя отменить.')) return;
      var r = await SB().rpc('brush_clear', { p_user: null }); toast(r && !r.error ? '🧹 Космос очищен' : '❌ Не удалось'); await loadAll();
    });
    return true;
  }

  /* ---------- API и запуск ---------- */
  var timerUI = 0;
  function init() {
    mount(); css(); buildDock(); mountCap(); hookAdd();
    mountPanelBtn();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('andra-hotel-closed', resumeMapBrush);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pollDeferred = true;
      else resumeMapBrush();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && active) setActive(false);
      else if ((e.key === 'b' || e.key === 'и') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || '')) && canDraw()) setActive(!active);
    });
    var tries = 0;
    timerUI = setInterval(function () {
      if (document.hidden || hotelOpen()) return;
      refreshUI(); buildSettings(); mountPanelBtn(); loadAreas(); if (isAdmin()) buildAdmin(); if (!cbLoaded && me()) loadMine();
      if (++tries > 600) clearInterval(timerUI);
    }, 1000);
    var go = async function () { if (!SB()) { setTimeout(go, 500); return; } await loadCfg(); loadAreaCfg(); await loadAll(); startNet(); ensureLoop(); };
    go();
  }
  window.BRUSH = {
    _areas: function () { return areas; }, _acfg: function () { return acfg; }, _loadAreaCfg: loadAreaCfg, _loadAreas: loadAreas, areaSize: areaS,
    foreign: foreignOn, cleanItem: cleanItem, cleanMine: cleanMine,
    open: function () { setActive(true); }, close: function () { setActive(false); }, reload: loadAll,
    _S: S, _cfg: function () { return cfg; }, _st: st, _frame: function () { dirty = true; ensureLoop(); }, _refresh: refreshUI, _loadCfg: loadCfg, _CB: CB
  };
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
