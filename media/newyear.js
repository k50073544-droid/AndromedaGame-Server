/* =====================================================================
   🎄 «Новый год» — то, что нельзя нарисовать одним CSS
   · еловая гирлянда над шапкой  (#ny-top)
   · отсчёт до Нового года внизу экрана  (#ny-count), а после полуночи — «С Новым годом!»
   · колпак Деда Мороза для Извилины в лавке  (window.NY_HAT — его подхватывает izvSvg в index.html)
   Все цвета и формы — в newyear.css. Тема включается классом ny-on на <html>, переключатель — в ⚙️ Настройках.
   Здесь нет ни одной анимации на JS: только таймер раз в секунду, и только пока тема включена.
   ===================================================================== */
(function () {
  'use strict';
  var R = document.documentElement;

  /* ---------- колпак для Извилины ----------
     Координаты те же, что у самой Извилины (изображение 200×200, голова — круг с центром 100,92).
     Колпак рисуется поверх головы и ушей, поэтому антенны под ним прячутся. Включается стилем .izv .ny-hat в newyear.css. */
  var O = '#170f1f';
  window.NY_HAT =
    '<g class="ny-hat" transform="rotate(-7 100 64)">' +
      '<path d="M63 69C61 43 79 21 106 17C127 14 143 27 149 46C151 55 146 62 139 70Z" fill="#e0364f" stroke="' + O + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M69 66C70 46 83 28 103 22C88 33 82 48 83 66Z" fill="#ff7d91" opacity=".6"/>' +
      '<path d="M122 68C127 56 128 44 123 31C133 36 141 46 142 60C142 64 141 67 139 70Z" fill="#8a0d28" opacity=".45"/>' +
      '<rect x="53" y="60" width="96" height="17" rx="8.5" fill="#fff" stroke="' + O + '" stroke-width="2.6"/>' +
      '<path d="M60 72q4 3 8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0" fill="none" stroke="#c9dcf0" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' +
      '<circle cx="150" cy="49" r="10" fill="#fff" stroke="' + O + '" stroke-width="2.6"/>' +
      '<circle cx="146.5" cy="45.5" r="3" fill="#dbeafe"/>' +
    '</g>';

  /* ---------- сезон и «сегодня» ----------
     Для проверки без ожидания декабря можно открыть сайт с ?ny_now=2026-12-31T23:59:30 — отсчёт пойдёт от этого момента. */
  var skew = 0;
  try {
    var q = /[?&]ny_now=([^&]+)/.exec(location.search);
    if (q) { var t = new Date(decodeURIComponent(q[1])).getTime(); if (isFinite(t)) skew = t - Date.now(); }
  } catch (e) {}
  function now() { return new Date(Date.now() + skew); }

  /* Отсчёт показываем с 1 декабря по 14 января, в остальное время его нет */
  function state() {
    var d = now(), m = d.getMonth(), day = d.getDate(), y = d.getFullYear();
    if (m === 0 && day <= 14) return { done: true, year: y };
    if (m === 11) return { done: false, left: new Date(y + 1, 0, 1, 0, 0, 0).getTime() - d.getTime() };
    return null;
  }
  function plural(n, a) { var k = n % 100, j = n % 10; return (k > 10 && k < 20) ? a[2] : j === 1 ? a[0] : (j > 1 && j < 5) ? a[1] : a[2]; }
  function two(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- элементы ---------- */
  var garland, cnt, last = '';
  function build() {
    if (document.getElementById('ny-top')) return;
    garland = document.createElement('div');
    garland.id = 'ny-top'; garland.setAttribute('aria-hidden', 'true');
    garland.innerHTML = '<i></i><i></i>';
    var tb = document.getElementById('topbar');
    (tb || document.body).insertBefore(garland, (tb || document.body).firstChild);

    cnt = document.createElement('div');
    cnt.id = 'ny-count'; cnt.hidden = true; cnt.setAttribute('role', 'status');
    document.body.appendChild(cnt);
  }

  function paint() {
    if (!cnt) return;
    if (!R.classList.contains('ny-on')) return;
    var s = state();
    if (!s) { if (!cnt.hidden) cnt.hidden = true; return; }
    var html, cls = '';
    if (s.done) {
      html = 'С Новым ' + s.year + ' годом!'; cls = 'ny-done';
    } else {
      var sec = Math.max(0, Math.floor(s.left / 1000)), d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), c = sec % 60;
      if (d >= 1) {
        html = '<span class="ny-long">До Нового года</span> <b>' + d + '</b> ' + plural(d, ['день', 'дня', 'дней']) + ' <b>' + h + '</b> ч <b>' + two(m) + '</b> мин';
      } else {
        html = '<span class="ny-long">До Нового года</span> <b>' + two(h) + ':' + two(m) + ':' + two(c) + '</b>';
      }
      html = '🎄 ' + html;
    }
    if (html !== last) { cnt.innerHTML = html; cnt.className = cls; last = html; }
    if (cnt.hidden) cnt.hidden = false;
  }

  function start() {
    build();
    paint();
    setInterval(function () { if (!document.hidden) paint(); }, 1000);
    /* сменили вид в настройках — сразу показываем/прячем отсчёт */
    try { new MutationObserver(paint).observe(R, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
