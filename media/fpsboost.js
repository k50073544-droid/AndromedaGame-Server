(function () {
  'use strict';
  var W = window;
  if (W.__fb) return;
  var LV = [1, 1, 1, 0.85, 0.72];
  var fb = W.__fb = {
    ver: 1, level: 0, scale: 1, max: LV.length - 1,
    realDpr: +W.devicePixelRatio || 1, hz: 60, fps: 60,
    dprRead: false, uses: false, frozen: false, floor: 0
  };
  try {
    Object.defineProperty(W, 'devicePixelRatio', {
      configurable: true,
      get: function () { fb.dprRead = true; return fb.realDpr * fb.scale; }
    });
  } catch (e) {}
  var HZ = [30, 48, 60, 72, 90, 100, 120, 144, 165, 240];
  function snap(h) {
    var b = HZ[0], d = 1e9;
    for (var i = 0; i < HZ.length; i++) { var x = Math.abs(HZ[i] - h); if (x < d) { d = x; b = HZ[i]; } }
    return b;
  }
  function apply(l) {
    l = Math.max(0, Math.min(fb.max, l));
    if (l === fb.level) return;
    fb.level = l;
    fb.scale = LV[l];
    if (fb.dprRead || fb.uses) { try { W.dispatchEvent(new Event('resize')); } catch (e) {} }
  }
  fb.set = apply;
  var raf = W.requestAnimationFrame.bind(W);
  var last = 0, acc = [], wStart = 0, t00 = 0;
  var bad = 0, good = 0, skip = 0, lastChange = 0, upAt = 0, upTo = -1;
  var before = 0, noGain = 0;
  function evaluate(ts) {
    var n = acc.length, sum = 0, i;
    for (i = 0; i < n; i++) sum += acc[i];
    var fps = 1000 * n / sum;
    var s = acc.slice().sort(function (a, b) { return a - b; });
    var est = snap(1000 / Math.max(2, s[Math.floor(n * 0.1)]));
    if (est > fb.hz) fb.hz = est;
    fb.fps = Math.round(fps);
    acc.length = 0;
    wStart = ts;
    if (ts - t00 < 2500) return;
    if (skip > 0) { skip--; return; }
    var tgt = Math.min(fb.hz, 60);
    var nx = fb.level + 1;
    if (!fb.uses) while (nx < fb.max && LV[nx] === fb.scale) nx++;
    var resDrop = LV[Math.min(fb.max, nx)] < fb.scale;
    if (fps < tgt * (resDrop ? 0.82 : 0.92)) {
      good = 0; bad++;
      var worst = fps < tgt * 0.6;
      if ((bad >= 2 || worst) && fb.level < fb.max && !fb.frozen && ts - lastChange > 1500) {
        if (before && fb.level > 0 && lastChange && fps < before * 1.06) {
          noGain++;
          if (noGain >= 2) { fb.frozen = true; apply(fb.level - 1); lastChange = ts; skip = 1; bad = 0; return; }
        } else noGain = 0;
        if (upTo === fb.level && ts - upAt < 15000) fb.floor = fb.level;
        before = fps;
        apply(fps < tgt * 0.4 ? nx + 1 : nx);
        lastChange = ts; skip = 1; bad = 0;
      }
    } else {
      bad = 0;
      if (fb.level > 0 && !fb.frozen && fb.level > fb.floor && fps >= Math.min(fb.hz, 120) * 0.96) {
        good++;
        if (good >= 7 && ts - lastChange > 9000) {
          upTo = fb.level; upAt = ts;
          var pv = fb.level - 1;
          if (!fb.uses) while (pv > 0 && LV[pv] === fb.scale) pv--;
          apply(pv);
          lastChange = ts; skip = 1; good = 0; before = 0;
        }
      } else good = 0;
    }
  }
  function tick(ts) {
    // Пока открыто досье, игра стоит, а кадры занимает анимация книги: замеры fps тут ложные и вызывали resize посреди анимации.
    if (document.body && document.body.classList.contains('reading')) {
      last = 0; acc.length = 0; wStart = 0; skip = 1;
      raf(tick); return;
    }
    if (!t00) { t00 = ts; wStart = ts; }
    if (!last) wStart = ts;
    if (last) {
      var d = ts - last;
      if (d < 250) acc.push(d); else { acc.length = 0; wStart = ts; }
    }
    last = ts;
    if (ts - wStart >= 1000 && acc.length >= 8) { try { evaluate(ts); } catch (e) {} }
    raf(tick);
  }
  raf(tick);
  try {
    document.addEventListener('visibilitychange', function () { last = 0; acc.length = 0; wStart = 0; skip = 1; });
  } catch (e) {}
})();
