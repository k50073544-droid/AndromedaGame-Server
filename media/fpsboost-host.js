(function () {
  'use strict';
  var src = null;
  window.injectFpsBoost = async function (html, type) {
    /* Отель сам следит за частотой кадров и чёткостью: второй регулятор ему только мешал (менял размер холста посреди игры) */
    if (type === 'doors2d') return html;
    if (src === null) {
      try { var r = await fetch('/media/fpsboost.js?v=2'); src = r.ok ? await r.text() : ''; } catch (e) { src = ''; }
    }
    if (!src) return html;
    var tag = '<script>' + src.replace(/<\/script/gi, '<\\/script') + '<\/script>';
    var m = html.match(/<head(\s[^>]*)?>/i) || html.match(/<html(\s[^>]*)?>/i) || html.match(/<!doctype[^>]*>/i);
    if (!m) return tag + html;
    var p = m.index + m[0].length;
    return html.slice(0, p) + tag + html.slice(p);
  };
})();
