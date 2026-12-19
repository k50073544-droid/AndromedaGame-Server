(function () {
  'use strict';
  var HOTEL = [
  ["DPR=Math.min(dprCap,window.devicePixelRatio||1);cv.width=",
   "{const fbo=window.__fb;if(fbo)fbo.uses=true;DPR=Math.min(dprCap,fbo?fbo.realDpr:(window.devicePixelRatio||1))*(fbo?fbo.scale:1);}cv.width="],
  ["  if(state==='play'&&izDone&&raw<0.5){perfN++;",
   "  if(!window.__fb&&state==='play'&&izDone&&raw<0.5){perfN++;"],
  ["const DS=0.5;let ppKey='',ppMap=null,ppPoly=null;",
   "let DS=0.5,dkM=null;let ppKey='',ppMap=null,ppPoly=null;"],
  ["function lightLayer(t){\n  const dw=Math.max(2,Math.round(W*DS)),dh=Math.max(2,Math.round(H*DS));\n",
   "function lightLayer(t){\n  const fq=window.__fb?window.__fb.level:0;DS=[0.5,0.44,0.38,0.32,0.28][fq]||0.5;\n  const dw=Math.max(2,Math.round(W*DS)),dh=Math.max(2,Math.round(H*DS));\n  if(fq>=2&&(frameNo&1)&&dkM===M&&darkC.width===dw&&darkC.height===dh&&!shake){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(darkC,0,0,cv.width,cv.height);ctx.restore();return;}\n  dkM=M;\n"],
  ["  if(!fogA||ADM.nofog||ADM.bright)return false;\n  {const x0=",
   "  if(!fogA||ADM.nofog||ADM.bright||(window.__fb&&window.__fb.level>=4))return false;\n  {const x0="],
  ["  if(fogTick++%(TOUCH?3:1)===0||fogR.m!==M){",
   "  const fqg=window.__fb?window.__fb.level:0;\n  if(fogTick++%(fqg>=3?6:(TOUCH||fqg>=1?3:1))===0||fogR.m!==M){"]
  ];
  var src = null;
  window.injectFpsBoost = async function (html, type) {
    if (type === 'doors2d') {
      for (var k = 0; k < HOTEL.length; k++) {
        var a = HOTEL[k][0], b = HOTEL[k][1];
        var i = html.indexOf(a);
        if (i > -1) html = html.slice(0, i) + b + html.slice(i + a.length);
      }
    }
    if (src === null) {
      try { var r = await fetch('/media/fpsboost.js?v=1'); src = r.ok ? await r.text() : ''; } catch (e) { src = ''; }
    }
    if (!src) return html;
    var tag = '<script>' + src.replace(/<\/script/gi, '<\\/script') + '<\/script>';
    var m = html.match(/<head(\s[^>]*)?>/i) || html.match(/<html(\s[^>]*)?>/i) || html.match(/<!doctype[^>]*>/i);
    if (!m) return tag + html;
    var p = m.index + m[0].length;
    return html.slice(0, p) + tag + html.slice(p);
  };
})();
