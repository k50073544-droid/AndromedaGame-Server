/* Автоматическая защита от лагов: если сайт стабильно рисуется медленно, сам снижает качество графики. Работает только в режиме «Авто». */
(() => {
  'use strict';
  const root = document.documentElement;
  const KEY = 'cosmos_guard3';
  const ORDER = ['high', 'balanced', 'eco'];
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const auto = () => { const m = get('cosmos_quality'); return !m || m === 'auto'; };
  /* фон не убираем: в «Эко» видео ставится на паузу, но кадр остаётся на месте */
  const st = document.createElement('style');
  st.textContent = 'html[data-guard] #bg-video[src]{display:block!important}';
  document.head.appendChild(st);
  let t0 = performance.now(), last = 0, buf = [], bad = 0, grace = t0 + 7000, lowered = false;

  function level() { return ORDER.indexOf(root.dataset.quality); }
  function apply(q, silent) {
    if (root.dataset.quality === q) return;
    root.dataset.quality = q;
    if (q === 'eco') root.dataset.guard = '1'; else delete root.dataset.guard;
    window.dispatchEvent(new Event('qualitychange'));
    const p = document.querySelector('#quality p'); if (p) p.textContent = 'Авто: сайт сам снизил графику, чтобы не лагало. Можно выбрать режим вручную.';
    if (!silent) { try { showToast('⚡ Графика упрощена автоматически — так сайт идёт плавнее'); } catch {} }
  }
  /* на следующих запусках сразу стартуем с облегчённой графикой (сутки) */
  (() => {
    const v = (get(KEY) || '').split('|');
    if (v.length === 2 && Date.now() - (+v[1]) < 864e5 && auto() && ORDER.includes(v[0])) {
      const start = () => { if (auto() && level() >= 0 && level() < ORDER.indexOf(v[0])) apply(v[0], true); };
      window.addEventListener('DOMContentLoaded', () => setTimeout(start, 400));
      setTimeout(start, 1200);
    }
  })();

  const gameOpen = () => { for (const f of document.querySelectorAll('iframe')) { if (f.offsetParent !== null && f.offsetWidth > 120) return true; } return !!document.fullscreenElement; };

  function judge() {
    if (buf.length < 40) { buf = []; return; }
    const a = buf.slice().sort((x, y) => x - y), med = a[a.length >> 1], p90 = a[Math.floor(a.length * 0.9)];
    buf = [];
    const poor = med > 30 || p90 > 55;
    bad = poor ? bad + 1 : Math.max(0, bad - 1);
    if (bad >= 4 && auto()) {
      const i = level();
      if (i >= 0 && i < ORDER.length - 1) {
        apply(ORDER[i + 1]); set(KEY, ORDER[i + 1] + '|' + Date.now()); lowered = true;
        bad = 0; grace = performance.now() + 6000;
      }
    }
  }
  /* меряем плавность короткими замерами, а не каждый кадр без остановки */
  let seen = 0;
  function tick(ts) {
    const now = performance.now();
    if (!auto() || document.hidden || ++seen > 130) { seen = 0; last = 0; setTimeout(() => requestAnimationFrame(tick), 3500); } else requestAnimationFrame(tick);
    if (document.hidden || root.classList.contains('rf-paused') || now < grace || !auto() || gameOpen()) { last = 0; buf = []; return; }
    if (last) { const d = ts - last; if (d < 250) buf.push(d); }
    last = ts;
    if (buf.length >= 120) judge();
  }
  document.addEventListener('visibilitychange', () => { last = 0; buf = []; grace = performance.now() + 2500; });
  window.addEventListener('qualitychange', () => { last = 0; buf = []; });
  requestAnimationFrame(tick);
  window.PERFGUARD = { state: () => ({ level: root.dataset.quality, bad, lowered }) };
})();
