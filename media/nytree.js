/* 🎄 TheAndrameda Universe — НОВОГОДНЯЯ ЁЛОЧКА.
   Волшебная ёлочка прилетает в космос. Игроки за звёзды вешают на неё игрушки и копят общий фонд на звезду-макушку.
   Когда ёлочка полностью наряжена — всем на Новый год достаются лутбоксы, а ещё их можно покупать.
   Из лутбоксов падают синие и золотые звёзды, билеты, косметика и зелья (усиливают звёзды в мини-играх на время).
   Всё настраивается в админке: 🎄 Ёлочка. Требует установленных ny_* и миграции winter_event.
   Подключение через index.html. */
(function () {
  'use strict';
  if (window.NYT) return;

  /* ---------- мелочи ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Math.round(+n || 0).toLocaleString('ru-RU'); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  function lg(k) { try { return localStorage.getItem('nyt_' + k); } catch (e) { return null; } }
  function ls(k, v) { try { localStorage.setItem('nyt_' + k, v); } catch (e) {} }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function toast(t) { try { showToast(t); } catch (e) { console.log(t); } }
  function SBc() { try { return typeof sb !== 'undefined' ? sb : null; } catch (e) { return null; } }
  function logged() { try { return typeof currentUser !== 'undefined' && !!currentUser; } catch (e) { return false; } }
  /* гость: id берём из текущей сессии или из localStorage (как делает остальной сайт) */
  function gid() { try { var g = typeof currentGuestData !== 'undefined' && currentGuestData && currentGuestData.id; if (g) return g; var s = JSON.parse(localStorage.getItem('na_guest') || 'null'); return s && s.id && !s.local ? s.id : null; } catch (e) { return null; } }
  function whoId() { try { return logged() ? currentUser.id : (gid() ? 'g' + gid() : null); } catch (e) { return null; } }
  var BOSS = ['301cca55-cdd0-4b65-9df7-c29c714b2d64', '6d39e6a7-2a6f-4b35-966b-ad4aeef926f1'];
  function isBoss() { try { return logged() && BOSS.indexOf(currentUser.id) >= 0; } catch (e) { return false; } }
  var GFN = { ny_state: 1, ny_buy_toy: 1, ny_give_star: 1, ny_buy_box: 1, ny_claim_gift: 1, ny_drink: 1, ny_open_box: 1, ny_open_mega: 1, ny_my_prizes: 1 };
  async function rpc(fn, args) {
    var c = SBc(); if (!c) throw new Error('no_sb'); args = args || {};
    if (GFN[fn] && !logged()) { var g = gid(); if (g) args = Object.assign({ p_guest: g }, args); }
    var r = await c.rpc(fn, args); if (r.error) throw r.error; return r.data;
  }
  /* нет ни аккаунта, ни гостя — заводим гостя тем же способом, что и планшет */
  async function ensureWho() {
    if (logged() || gid()) return true;
    try { if (typeof getGuestProfile !== 'function') return false; var g = await getGuestProfile(); if (g && g.id) { try { currentGuestData = g; } catch (e) {} return true; } } catch (e) {}
    return false;
  }

  var ERR = {
    ny_auth: 'Зайди гостем или войди в аккаунт, чтобы участвовать 🎄', ny_closed: 'Сейчас ивент закрыт', ny_slot_taken: 'Это место уже занял другой игрок — выбери другое',
    ny_bad_slot: 'Такого места нет', ny_bad_design: 'Такой игрушки нет', ny_limit: 'Ты уже повесил максимум игрушек', ny_not_enough: 'Не хватает звёзд',
    ny_star_full: 'Звезда уже полностью готова!', ny_star_min: 'Слишком маленький взнос', ny_not_full: 'Сначала нужно полностью нарядить ёлочку',
    ny_box_limit: 'На сегодня лутбоксы закончились — приходи завтра', ny_too_early: 'Подарок появится в Новый год', ny_claimed: 'Ты уже забрал новогодний подарок',
    ny_no_box: 'Лутбоксов больше нет', ny_boost_active: 'Одно зелье уже действует — дождись, пока оно закончится', ny_no_potion: 'Такого зелья нет',
    ny_no_rewards: 'В лутбоксе пока нет наград', ny_no_user: 'Игрок с таким ником не найден', no_rights: 'Нет прав', ny_bad_cfg: 'Неверные настройки',
    ny_too_big: 'Слишком много текста в настройках', ny_no_mega: 'Мега-подарков больше нет'
  };
  function errText(e) {
    var m = String((e && (e.message || e.details)) || e || '');
    for (var k in ERR) if (m.indexOf(k) >= 0) return ERR[k];
    if (/could not find the function|schema cache|PGRST202|does not exist/i.test(m)) return 'Функция ивента недоступна. Проверь миграции Supabase.';
    return m || 'Ошибка';
  }

  /* ---------- состояние ---------- */
  var S = { seq:0, st: null, off: 0, test: false, ready: false, tab: 'tree', open: false, slot: null, design: 'ball_red', busy: false,
    prevToys: null, fullSeen: null, menu: false, mounted: false, vis: false, lastStateAt: 0, loading: 0, adm: null, ad: null, admErr: null,
    amount: '', snd: lg('snd') !== '0', hudSig: '' };
  var CUR = { gold: ['✨', 'золотых звёзд'], blue: ['★', 'синих звёзд'] };
  function cfg() { return (S.st && S.st.cfg) || {}; }
  function me() { return S.st && S.st.me; }
  function now() { return Date.now() + S.off; }
  function ts(k) { var v = cfg()[k]; var t = v ? Date.parse(v) : 0; return isFinite(t) ? t : 0; }
  function phase() { return S.st ? S.st.phase : 'hidden'; }
  function cs() { var m = me(); return CUR[(cfg().currency === 'blue' && !(m && m.guest)) ? 'blue' : 'gold'][0]; }
  function dur(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    if (d > 0) return d + ' д ' + h + ' ч'; if (h > 0) return h + ':' + p2(m) + ':' + p2(x); return m + ':' + p2(x);
  }
  function mins(m) { m = +m || 0; if (m >= 60 && m % 60 === 0) return (m / 60) + ' ч'; if (m > 60) return Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин'; return m + ' мин'; }
  function multTxt(m) { m = +m; return '×' + (Math.round(m * 100) / 100).toString().replace('.', ','); }
  function slotsN() { return Math.max(1, +cfg().toy_count || 50); }
  function isTest() { return !!(S.st && S.st.test); }

  /* ---------- звук (синтез, без файлов) ---------- */
  var AC = null;
  function ac() { try { if (!S.snd) return null; if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC.state === 'running' ? AC : null; } catch (e) { return null; } }
  function tone(f, t0, d, type, vol, f2) {
    var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (t0 || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(t0, d, vol, f0, f1) {
    var a = ac(); if (!a) return; var n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0);
    for (var i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = a.createBufferSource(); s.buffer = b; var f = a.createBiquadFilter(); f.type = 'bandpass'; var t = a.currentTime + (t0 || 0);
    f.frequency.setValueAtTime(f0 || 1200, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    var g = a.createGain(); g.gain.value = vol || 0.1; s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
  }
  var SND = {
    chime: function () { [988, 1319, 1568, 1976].forEach(function (f, i) { tone(f, i * 0.07, 0.5, 'sine', 0.07); }); },
    pop: function () { tone(420, 0, 0.12, 'triangle', 0.12, 760); noise(0, 0.1, 0.05, 3000, 800); },
    tap: function (k) { tone(160 + k * 70, 0, 0.18, 'sine', 0.2, 70); noise(0, 0.12, 0.06 + k * 0.03, 600 + k * 500, 200); },
    riser: function (d) { tone(180, 0, d, 'sawtooth', 0.045, 1400); tone(360, 0, d, 'triangle', 0.04, 2400); },
    boom: function () { tone(90, 0, 0.7, 'sine', 0.3, 30); noise(0, 0.6, 0.22, 2400, 200); },
    fanfare: function (big) { var n = big ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047]; n.forEach(function (f, i) { tone(f, i * 0.09, 0.55, 'triangle', 0.1); tone(f * 2, i * 0.09, 0.4, 'sine', 0.04); }); },
    sparkle: function () { for (var i = 0; i < 6; i++) tone(1500 + Math.random() * 2200, i * 0.05, 0.18, 'sine', 0.03); },
    hang: function (i) { var f = 520 + ((i < 0 ? 0 : i) % 12) * 48; tone(f, 0, .55, 'sine', .1); tone(f * 1.5, .05, .45, 'triangle', .05); tone(f * 2.01, .1, .3, 'sine', .03); noise(0, .08, .04, 4200, 2000); },
    gulp: function () { tone(300, 0, 0.12, 'sine', 0.12, 160); tone(260, 0.14, 0.12, 'sine', 0.1, 140); tone(220, 0.28, 0.15, 'sine', 0.1, 120); }
  };

  /* ---------- стили ---------- */
  var CSS = [
    '#nyt-layer{position:fixed;inset:0;z-index:4;pointer-events:none;overflow:hidden;display:none}#nyt-layer.on{display:block}',
    '.nyt{position:absolute;left:0;top:0;width:400px;height:560px;margin:-300px 0 0 -200px;transform-origin:200px 300px;will-change:transform;touch-action:none}',
    '.nyt-float{position:absolute;inset:0}',
    '.nyt-pop{position:absolute;inset:0;transform-origin:50% 92%}',
    '.nyt-aura{position:absolute;left:-130px;top:-70px;width:660px;height:700px;border-radius:50%;pointer-events:none;background:radial-gradient(closest-side,rgba(120,255,205,.30),rgba(255,214,120,.15) 46%,rgba(90,160,255,.07) 68%,transparent 72%);animation:nytAura 5.5s ease-in-out infinite}',
    '.nyt.full .nyt-aura{background:radial-gradient(closest-side,rgba(255,226,140,.42),rgba(255,160,220,.20) 46%,rgba(120,200,255,.10) 68%,transparent 72%)}',
    '.nyt svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}',
    '.nyt .hit{pointer-events:all;cursor:pointer}',
    '.nyt-ring{transform-origin:200px 300px;animation:nytSpin 40s linear infinite}.nyt-ring.r2{animation-duration:62s;animation-direction:reverse}',
    '.nyt-mote{transform-origin:200px 300px;animation:nytSpin linear infinite}',
    '.nyt-bulb{transform-box:fill-box;transform-origin:center;animation:nytTw 2.4s ease-in-out infinite}',
    '.nyt.full .nyt-bulb{animation-duration:.9s}',
    '.nyt-sp{transform-box:fill-box;transform-origin:center;animation:nytSp 3.2s ease-in-out infinite}',
    '.nyt-toy{transform-origin:0 0}.nyt-sw{transform-origin:0 -14px;animation:nytSwing 4.4s ease-in-out infinite}',
    '.nyt-toy.new{animation:nytToyIn .9s cubic-bezier(.2,1.4,.4,1)}',
    '.nyt-ghost{animation:nytGhost 2.6s ease-in-out infinite}',
    '.nyt-ghost.pick{animation:nytPick 1s ease-in-out infinite}',
    '.nyt-star-g{transform-origin:200px 46px}.nyt-star-g.full{animation:nytStarFull 2.4s ease-in-out infinite}',
    '.nyt-star-g.pulse{animation:nytSquish .6s ease-out}',
    '.nyt-flame{transform-box:fill-box;transform-origin:50% 0;animation:nytFlame .18s ease-in-out infinite alternate}',
    '.nyt.leaving .nyt-float{animation:none}',
    '@keyframes nytAura{0%,100%{opacity:.75;transform:scale(.96)}50%{opacity:1;transform:scale(1.05)}}',
    '@keyframes nytSpin{to{transform:rotate(360deg)}}',
    '@keyframes nytTw{0%,100%{opacity:.5;transform:scale(.8)}50%{opacity:1;transform:scale(1.18)}}',
    '@keyframes nytSp{0%,100%{opacity:0;transform:scale(.3) rotate(0)}50%{opacity:1;transform:scale(1) rotate(45deg)}}',
    '@keyframes nytSquish{0%{transform:scale(1)}30%{transform:scale(1.07,.92)}60%{transform:scale(.97,1.05)}100%{transform:scale(1)}}',
    '@keyframes nytSwing{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}',
    '@keyframes nytToyIn{0%{transform:scale(0) rotate(-120deg);opacity:0}60%{transform:scale(1.5) rotate(10deg);opacity:1}100%{transform:scale(1) rotate(0)}}',
    '@keyframes nytGhost{0%,100%{opacity:.25}50%{opacity:.8}}',
    '@keyframes nytPick{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.35)}}',
    '@keyframes nytStarFull{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.12) rotate(4deg)}}',
    '@keyframes nytFlame{from{transform:scaleY(.8) scaleX(.9);opacity:.8}to{transform:scaleY(1.25) scaleX(1.05);opacity:1}}',
    '@keyframes nytRise{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}',
    /* HUD */
    '#nyt-hud{position:fixed;left:10px;top:var(--nyt-hud-top,74px);z-index:120;width:56px;height:56px;border-radius:50%;border:2px solid rgba(255,214,120,.75);background:radial-gradient(circle at 35% 30%,#1f6b4d,#0a2a22 70%);color:#fff;font-size:26px;display:none;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 0 18px rgba(52,211,153,.45),0 4px 14px rgba(0,0,0,.5);padding:0;-webkit-tap-highlight-color:transparent}',
    '#nyt-hud.on{display:flex}#nyt-hud svg.rg{position:absolute;inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px);transform:rotate(-90deg);pointer-events:none}',
    '#nyt-hud .bd{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;border-radius:11px;background:#ef4444;color:#fff;font:800 12px/22px system-ui;text-align:center;padding:0 5px;border:2px solid #fff}',
    '#nyt-hud .bt{position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);background:#7c3aed;color:#fff;font:800 10px/16px system-ui;border-radius:8px;padding:0 6px;white-space:nowrap;border:1px solid #fff}',
    '#nyt-hud.alert{animation:nytHud 1.2s ease-in-out infinite}',
    '@keyframes nytHud{0%,100%{box-shadow:0 0 14px rgba(52,211,153,.5),0 4px 14px rgba(0,0,0,.5);transform:scale(1)}50%{box-shadow:0 0 30px rgba(255,214,120,.95),0 4px 14px rgba(0,0,0,.5);transform:scale(1.1)}}',
    '#nyt-testbar{position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:130;background:linear-gradient(90deg,#7c3aed,#db2777);color:#fff;font:800 12px/1 system-ui;border-radius:14px;padding:7px 12px;display:none;align-items:center;gap:8px;box-shadow:0 4px 18px rgba(0,0,0,.5);white-space:nowrap}',
    '#nyt-testbar.on{display:flex}#nyt-testbar button{background:rgba(255,255,255,.2);color:#fff;border:1px solid rgba(255,255,255,.6);border-radius:9px;padding:3px 8px;font:700 11px system-ui;cursor:pointer}',
    /* панель */
    '#nyt-sheet{position:fixed;inset:0;z-index:620;display:none;align-items:flex-end;justify-content:center;background:rgba(2,6,18,.58);backdrop-filter:blur(3px)}#nyt-sheet.on{display:flex}',
    '.nyt-card{width:min(580px,100%);max-height:90vh;overflow:auto;background:linear-gradient(180deg,#10224a 0,#0a1632 45%,#070f24 100%);border:1px solid rgba(255,214,120,.4);border-bottom:0;border-radius:24px 24px 0 0;padding:14px 14px 24px;color:#e8f1ff;font-family:"Segoe UI",system-ui,sans-serif;box-shadow:0 -10px 50px rgba(52,211,153,.18);animation:nytRise .35s ease-out;user-select:none}',
    '.nyt-hd{display:flex;align-items:center;gap:10px;margin-bottom:10px}.nyt-hd b{font:800 19px system-ui;flex:1;background:linear-gradient(90deg,#fff3c4,#7dffc6);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.nyt-x{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font-size:18px;cursor:pointer}',
    '.nyt-sec{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:12px;margin-bottom:11px}',
    '.nyt-sec h4{margin:0 0 8px;font:800 14px system-ui;color:#ffe9a8}.nyt-note{font:600 12.5px/1.4 system-ui;color:#9fb4d9}',
    '.nyt-bar{height:14px;border-radius:8px;background:rgba(255,255,255,.1);overflow:hidden;margin:5px 0 3px}.nyt-bar i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#34d399,#ffd27a);transition:width .6s}',
    '.nyt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.nyt-sp2{justify-content:space-between}',
    '.nyt-btn{border:0;border-radius:14px;padding:12px 16px;font:800 15px system-ui;cursor:pointer;color:#fff;background:linear-gradient(180deg,#22c58b,#0e8a5f);box-shadow:inset 0 -3px 0 rgba(0,0,0,.25),0 4px 14px rgba(0,0,0,.35);-webkit-tap-highlight-color:transparent}',
    '.nyt-btn.gold{background:linear-gradient(180deg,#ffd66b,#f59e0b);color:#3a2500}.nyt-btn.pur{background:linear-gradient(180deg,#a78bfa,#6d28d9)}.nyt-btn.big{width:100%;padding:15px;font-size:17px}',
    '.nyt-btn.sm{padding:8px 12px;font-size:13px;border-radius:11px}.nyt-btn:disabled{opacity:.55;filter:grayscale(.9) brightness(.85);cursor:default}',
    '.nyt-des{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 8px;margin:0 -2px}.nyt-des button{flex:0 0 auto;width:54px;height:62px;border-radius:14px;border:2px solid rgba(255,255,255,.15);background:rgba(255,255,255,.06);cursor:pointer;padding:0}',
    '.nyt-des button.on{border-color:#ffd27a;background:rgba(255,214,120,.18);box-shadow:0 0 14px rgba(255,214,120,.5)}.nyt-des svg{width:100%;height:100%}',
    '.nyt-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.nyt-chips button{border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.07);color:#fff;font:700 13px system-ui;padding:7px 10px;cursor:pointer}.nyt-chips button.on{background:#d97706;border-color:#ffd27a}',
    '.nyt-in{width:100%;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.25);border-radius:11px;color:#fff;padding:10px;font:700 15px system-ui;box-sizing:border-box;user-select:text}',
    '.nyt-pot{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;background:rgba(255,255,255,.06);margin-bottom:6px}.nyt-pot svg{width:34px;height:44px;flex:0 0 auto}.nyt-pot b{flex:1;font:800 14px system-ui}',
    '.nyt-act{background:linear-gradient(90deg,rgba(124,58,237,.4),rgba(219,39,119,.35));border:1px solid #c4b5fd;border-radius:14px;padding:11px;margin-bottom:10px;font:800 14px system-ui;text-align:center}',
    '.nyt-top{display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.08);font:700 14px system-ui}.nyt-top b{flex:1}.nyt-top span.m{width:26px;text-align:center}',
    '.nyt-odds{font:600 12.5px/1.6 system-ui;color:#b8c9ea}.nyt-odds div{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dashed rgba(255,255,255,.08)}.nyt-odds .nyt-sub{padding-left:12px;font-weight:500;opacity:.85}',
    '.nyt-sw2{display:flex;align-items:center;gap:8px;font:700 13px system-ui}.nyt-sw2 input{width:20px;height:20px;accent-color:#22c58b}',
    /* лутбокс */
    '#nyt-box{position:fixed;inset:0;z-index:650;display:none;align-items:center;justify-content:center;flex-direction:column;background:radial-gradient(circle at 50% 45%,#16264f 0,#080f26 65%,#03060f 100%);overflow:hidden;user-select:none;-webkit-tap-highlight-color:transparent}#nyt-box.on{display:flex}',
    '#nyt-box .rays{position:absolute;left:50%;top:44%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;background:repeating-conic-gradient(from 0deg,rgba(255,226,150,.0) 0 8deg,rgba(255,226,150,.12) 8deg 16deg);animation:nytSpin 28s linear infinite;-webkit-mask-image:radial-gradient(closest-side,#000,transparent 70%);mask-image:radial-gradient(closest-side,#000,transparent 70%);opacity:.8;transition:opacity .4s}',
    '#nyt-box .glow{position:absolute;left:50%;top:44%;width:520px;height:520px;margin:-260px 0 0 -260px;border-radius:50%;background:radial-gradient(closest-side,var(--rc,#ffd27a),transparent 70%);opacity:.35;transition:opacity .5s,background .5s}',
    '#nyt-box .stage{position:relative;width:min(300px,78vw);height:min(300px,78vw);cursor:pointer;touch-action:manipulation}',
    '#nyt-box .cap{position:relative;margin-top:20px;font:800 17px system-ui;color:#fff;text-align:center;text-shadow:0 2px 10px rgba(0,0,0,.6);min-height:46px;padding:0 20px}',
    '#nyt-box .cap small{display:block;font:600 13px system-ui;color:#a9bde6;margin-top:3px}',
    '#nyt-box .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}',
    '#nyt-box .rw{position:absolute;left:50%;top:42%;width:min(310px,86vw);transform:translate(-50%,-50%) scale(.2);opacity:0;text-align:center;pointer-events:none}',
    '#nyt-box .rw.on{pointer-events:auto}',
    '#nyt-box .btns{display:flex;gap:8px;margin-top:14px}#nyt-box .btns .nyt-btn{flex:1}',
    '#nyt-box .cl{position:absolute;left:14px;top:14px;z-index:3}',
    '@keyframes nytBoxF{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-12px) rotate(1deg)}}',
    '@keyframes nytFlash{0%{opacity:.95}100%{opacity:0}}',
    '@keyframes nytConf{0%{transform:translate(0,0) rotate(0);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot));opacity:0}}',
    '.nyt-conf{position:absolute;left:50%;top:44%;width:10px;height:14px;border-radius:2px;pointer-events:none;animation:nytConf 1.6s cubic-bezier(.1,.7,.3,1) forwards}',
    '.nyt-gt{font:800 9px system-ui;color:#3a2500;background:#ffd27a;border-radius:6px;padding:1px 5px;vertical-align:middle}',
    '.nyt-join{border-color:rgba(255,214,120,.5);background:linear-gradient(180deg,rgba(255,214,120,.12),rgba(255,255,255,.04))}',
    'html.fx-off .nyt *,html.fx-off #nyt-hud{animation:none!important}'
  ].join('\n');
  function injectCSS() { if ($('nyt-css')) return; var s = document.createElement('style'); s.id = 'nyt-css'; s.textContent = CSS; document.head.appendChild(s); }
  /* ---------- праздничная кожа ---------- */
  (function () {
    try { if (!document.getElementById('nyt-font')) { var l = document.createElement('link'); l.id = 'nyt-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Lobster&family=Marck+Script&display=swap'; document.head.appendChild(l); } } catch (e) {}
  })();
  var FNT = '"Lobster","Marck Script","Segoe Script","Comic Sans MS",cursive';
  CSS += '\n' + [
    '.nyt-aur{transform-box:fill-box;transform-origin:50% 50%;animation:nytAur 9s ease-in-out infinite alternate;opacity:.8}.nyt-aur.a2{animation-duration:12s;animation-delay:-4s}.nyt-aur.a3{animation-duration:15s;animation-delay:-8s}',
    '@keyframes nytAur{0%{transform:translateX(-18px) scaleY(.85);opacity:.45}100%{transform:translateX(18px) scaleY(1.12);opacity:.95}}',
    '.nyt-sn{animation:nytSnow linear infinite}@keyframes nytSnow{0%{transform:translate(0,-30px);opacity:0}10%{opacity:.95}100%{transform:translate(var(--sx),600px);opacity:.15}}',
    '.nyt-shoot{animation:nytShoot 11s linear infinite;opacity:0}@keyframes nytShoot{0%,70%{transform:translate(380px,10px);opacity:0}72%{opacity:1}86%{transform:translate(60px,170px);opacity:0}100%{transform:translate(60px,170px);opacity:0}}',
    '.nyt-rays{transform-box:view-box;transform-origin:200px 46px;animation:nytSpin 22s linear infinite}.nyt-star-g.full .nyt-rays{animation-duration:7s}',
    '.nyt-tins{animation:nytTins 1.2s linear infinite}@keyframes nytTins{to{stroke-dashoffset:-10}}',
    '.nyt-lamp{animation:nytLamp 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes nytLamp{0%,100%{opacity:.7;transform:scale(.92)}50%{opacity:1;transform:scale(1.08)}}',
    '.nyt-fw{display:none}.nyt.full .nyt-fw{display:block}.nyt-fwi{transform-box:fill-box;transform-origin:center;animation:nytFw 3s ease-out infinite;opacity:0}',
    '@keyframes nytFw{0%{transform:scale(.1);opacity:0}12%{opacity:1}70%{transform:scale(1);opacity:1}100%{transform:scale(1.25);opacity:0}}',
    '.nyt-sw{transform-origin:0 -17px}.nyt-toy.new{animation:nytHang 1.15s cubic-bezier(.2,.9,.3,1)}',
    '@keyframes nytHang{0%{transform:translateY(-52px) scale(.3) rotate(-50deg);opacity:0}40%{transform:translateY(7px) scale(1.2) rotate(16deg);opacity:1}58%{transform:translateY(-5px) scale(.94) rotate(-11deg)}76%{transform:translateY(2px) rotate(5deg)}100%{transform:none}}',
    '.nyt-toy.pend{animation:nytPend 1.1s ease-in-out infinite;filter:drop-shadow(0 0 5px #ffe9a8)}@keyframes nytPend{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}',
    '.nyt-cring{fill:rgba(255,226,140,.22);stroke:#fff3b0;stroke-width:2.2;opacity:0;transform-box:fill-box;transform-origin:center}.cand .nyt-cring{opacity:1;animation:nytCring .8s ease-in-out infinite}',
    '@keyframes nytCring{0%,100%{transform:scale(.92)}50%{transform:scale(1.22)}}',
    '.nyt.deco .nyt-fs.on .nyt-ghost{fill:rgba(255,226,140,.22);stroke-width:2}.nyt.deco .nyt-aura{opacity:1}',
    '#nyt-hud{background:radial-gradient(circle at 35% 30%,#2a8a62,#0a2a22 70%);overflow:visible}#nyt-hud svg.ico{position:relative;width:34px;height:38px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}',
    '#nyt-tray{position:fixed;left:0;right:0;bottom:0;z-index:630;display:none;padding:26px 8px calc(8px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(6,12,34,0),rgba(6,12,34,.94) 30%);font-family:system-ui,"Segoe UI",sans-serif}#nyt-tray.on{display:block;animation:nytRise .3s ease-out}',
    '.tr-bar{display:flex;align-items:center;gap:8px;max-width:640px;margin:0 auto 6px;padding:8px 10px;border-radius:20px;background:linear-gradient(180deg,#1b3a6e,#0f2247);border:2px solid #f3c969;color:#fff;box-shadow:0 6px 22px rgba(0,0,0,.5)}',
    '.tr-tx{flex:1;min-width:0}.tr-tx b{display:block;font:800 14px system-ui}.tr-tx small{display:block;font:600 11.5px system-ui;color:#b6c8ee}.tr-ico{width:40px;height:46px;flex:0 0 auto}.tr-ico svg{width:100%;height:100%}',
    '.tr-list{display:flex;gap:8px;overflow-x:auto;max-width:640px;margin:0 auto;padding:8px 4px 4px;touch-action:pan-x;-webkit-overflow-scrolling:touch;scrollbar-width:none}.tr-list::-webkit-scrollbar{display:none}',
    '.tr-it{flex:0 0 auto;width:60px;height:72px;border-radius:16px;border:2px solid rgba(255,255,255,.22);background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.14),rgba(20,40,80,.85));padding:3px;touch-action:pan-x;cursor:grab;position:relative;transition:transform .15s,border-color .15s;-webkit-tap-highlight-color:transparent;user-select:none}',
    '.tr-it.on{border-color:#ffd27a;box-shadow:0 0 16px rgba(255,214,120,.75);transform:translateY(-5px)}.tr-it svg{width:100%;height:100%;pointer-events:none}',
    '.nyt-dg{position:fixed;z-index:700;width:70px;height:82px;margin:-82px 0 0 -35px;pointer-events:none;filter:drop-shadow(0 10px 10px rgba(0,0,0,.5));animation:nytDrag .55s ease-in-out infinite alternate;transform-origin:50% 0}.nyt-dg svg{width:100%;height:100%}.nyt-dg.snap{filter:drop-shadow(0 0 12px #ffe9a8) drop-shadow(0 8px 8px rgba(0,0,0,.4))}',
    '@keyframes nytDrag{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}',
    '#nyt-sheet{background:radial-gradient(ellipse at 50% 0,rgba(40,90,170,.5),rgba(2,6,18,.82));overflow:hidden}',
    '.nyt-snowl{position:absolute;inset:0;pointer-events:none;overflow:hidden}.nyt-snowl i,.nb-snow i{position:absolute;top:-24px;color:#fff;opacity:.8;font-style:normal;animation:nytFlake linear infinite}',
    '@keyframes nytFlake{0%{transform:translate(0,0) rotate(0);opacity:0}10%{opacity:.85}100%{transform:translate(28px,110vh) rotate(260deg);opacity:.2}}',
    '.nb-snow{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '@media(min-width:720px){#nyt-sheet.on{align-items:center}}',
    '.nyt-card{position:relative;width:min(600px,100%);max-height:92vh;border:6px solid transparent;border-bottom:0;border-radius:30px 30px 0 0;padding:0 12px 20px;color:#eaf2ff;font-family:system-ui,"Segoe UI",sans-serif;box-shadow:0 -8px 60px rgba(255,214,120,.22),0 0 0 1px rgba(0,0,0,.3);background:radial-gradient(circle at 15% 0,rgba(255,255,255,.1),transparent 38%),linear-gradient(180deg,#173868 0,#0d2150 40%,#08142e 100%) padding-box,repeating-linear-gradient(45deg,#e11d48 0 14px,#fff 14px 28px) border-box;overflow:auto}',
    '@media(min-width:720px){.nyt-card{border-bottom:6px solid transparent;border-radius:30px;box-shadow:0 20px 80px rgba(0,0,0,.6),0 0 60px rgba(255,214,120,.2)}}',
    '.nyt-gar{display:block;width:calc(100% + 24px);height:36px;margin:0 -12px 2px;pointer-events:none}.nyt-gb{animation:nytTw 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 0}',
    '.nyt-hd{margin:0 0 8px}.nyt-ttl{font:400 31px/1.1 ' + FNT + '!important;color:#fff!important;background:none!important;-webkit-text-fill-color:#fff!important;text-shadow:0 2px 0 #b3122f,0 0 20px rgba(255,214,120,.7);letter-spacing:.5px}',
    '.nyt-x{background:linear-gradient(180deg,#ff6b81,#c0143c);border:2px solid #fff;color:#fff;box-shadow:0 3px 8px rgba(0,0,0,.4)}',
    '.nyt-ph{text-align:center;margin:0 0 10px;padding:7px 10px;border-radius:14px;background:rgba(255,255,255,.07)}',
    '.nyt-sec{position:relative;border-radius:22px;border:2px dashed rgba(255,214,120,.5);background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03));padding:14px 12px 12px}',
    '.nyt-sec h4{font:400 22px/1.15 ' + FNT + ';color:#ffe9a8;margin:0 0 8px;text-shadow:0 2px 0 rgba(0,0,0,.35)}.nyt-sec h4:before{content:"❄ ";color:#9fdcff;font-size:.8em}',
    '.nyt-sum{cursor:pointer;font:400 19px ' + FNT + ';color:#ffe9a8}',
    '.nyt-bar{height:20px;border-radius:12px;border:2px solid rgba(255,255,255,.4);background:rgba(0,0,20,.35);margin:6px 0 3px;box-shadow:inset 0 2px 5px rgba(0,0,0,.4)}.nyt-bar i{border-radius:10px;background:repeating-linear-gradient(-45deg,#e11d48 0 10px,#fff 10px 20px);background-size:28px 28px;animation:nytCandy 1s linear infinite}@keyframes nytCandy{to{background-position:28px 0}}',
    '.nyt-bulbs{display:flex;gap:3px;margin:7px 0 2px}.nyt-bulbs i{flex:1;height:20px;border-radius:50% 50% 46% 46%;background:#27345a;border:1px solid rgba(255,255,255,.15);position:relative}.nyt-bulbs i:before{content:"";position:absolute;left:50%;top:-4px;width:5px;height:5px;margin-left:-2.5px;background:#37507a;border-radius:1px}',
    '.nyt-bulbs i.on{animation:nytTw 1.6s ease-in-out infinite;border-color:rgba(255,255,255,.6)}.nyt-bulbs i.c0{background:radial-gradient(circle at 35% 30%,#fff,#ff5d6c 45%,#c4122f);box-shadow:0 0 9px #ff5d6c}.nyt-bulbs i.c1{background:radial-gradient(circle at 35% 30%,#fff,#ffd24a 45%,#d68a00);box-shadow:0 0 9px #ffd24a}.nyt-bulbs i.c2{background:radial-gradient(circle at 35% 30%,#fff,#4fe3ff 45%,#0a86b8);box-shadow:0 0 9px #4fe3ff}.nyt-bulbs i.c3{background:radial-gradient(circle at 35% 30%,#fff,#ff7ad1 45%,#b0227f);box-shadow:0 0 9px #ff7ad1}.nyt-bulbs i.c4{background:radial-gradient(circle at 35% 30%,#fff,#9dff6a 45%,#2f9a1a);box-shadow:0 0 9px #9dff6a}',
    '.nyt-btn{position:relative;overflow:hidden;border:2px solid rgba(255,255,255,.7);border-radius:999px;padding:12px 20px;background:linear-gradient(180deg,#3ee0a0,#0e8a5f);box-shadow:inset 0 -4px 0 rgba(0,0,0,.25),0 5px 0 rgba(0,0,0,.28),0 8px 16px rgba(0,0,0,.35)}',
    '.nyt-btn:after{content:"";position:absolute;left:10%;right:10%;top:3px;height:42%;border-radius:999px;background:linear-gradient(rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none}',
    '.nyt-btn:active:not(:disabled){transform:translateY(3px);box-shadow:inset 0 -2px 0 rgba(0,0,0,.25),0 2px 0 rgba(0,0,0,.28)}',
    '.nyt-btn.big{font:400 22px/1.2 ' + FNT + ';padding:13px 18px;letter-spacing:.4px;text-shadow:0 2px 0 rgba(0,0,0,.28)}',
    '.nyt-btn.big:not(:disabled):before{content:"";position:absolute;top:0;bottom:0;width:36%;left:-60%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);animation:nytShine 3.2s ease-in-out infinite}@keyframes nytShine{0%,55%{left:-60%}100%{left:130%}}',
    '.nyt-btn.red{background:linear-gradient(180deg,#ff6b81,#b3122f)}.nyt-btn.gold{background:linear-gradient(180deg,#ffe58a,#f59e0b)}.nyt-btn.pur{background:linear-gradient(180deg,#c4a8ff,#6d28d9)}',
    '.nyt-act{background:linear-gradient(90deg,rgba(225,29,72,.5),rgba(245,158,11,.4));border:2px solid #ffd27a;border-radius:18px;text-shadow:0 1px 2px rgba(0,0,0,.4)}',
    '.nyt-bal{text-align:center;margin:12px 0 0;font:600 13px system-ui;color:#b6c8ee}.nyt-bal b{color:#ffe9a8;font:400 20px ' + FNT + '}',
    '.nyt-drift{height:22px;margin:12px -12px -20px;background:radial-gradient(ellipse 60px 22px at 30px 100%,#fff 98%,transparent) 0 0/70px 22px repeat-x,radial-gradient(ellipse 50px 16px at 60px 100%,#e8f2ff 98%,transparent) 0 6px/90px 22px repeat-x;opacity:.95;pointer-events:none}',
    '.nyt-deco{background:linear-gradient(180deg,rgba(60,200,140,.16),rgba(255,255,255,.03))}',
    '.nyt-mega{text-align:center;border-style:solid;border-color:#ffd27a;background:radial-gradient(circle at 50% 0,rgba(255,214,90,.3),rgba(255,255,255,.04) 70%)}.mg-art{width:130px;height:130px;margin:-6px auto 0;animation:nytBoxF 3s ease-in-out infinite}.mg-art svg{width:100%;height:100%;overflow:visible}.nyt-mega.locked .mg-art{animation:none;opacity:.85}.nyt-mega h4:before{content:"✨ "}',
    '.nyt-tk{display:flex;align-items:center;gap:10px;margin-bottom:10px;padding:10px;border-radius:18px;background:linear-gradient(100deg,rgba(255,214,90,.28),rgba(255,120,150,.18));border:2px solid #ffd27a;position:relative;overflow:hidden}.nyt-tk.done{filter:saturate(.7)}.nyt-tk:before{content:"";position:absolute;left:-8px;top:50%;width:16px;height:16px;margin-top:-8px;border-radius:50%;background:#0d2150}.nyt-tk:after{content:"";position:absolute;right:92px;top:0;bottom:0;border-left:2px dashed rgba(255,255,255,.35)}',
    '.tk-ic{width:46px;height:46px;flex:0 0 auto}.tk-ic svg{width:100%;height:100%}.tk-tx{flex:1;min-width:0}.tk-tx b{display:block;font:800 14px system-ui}.tk-tx small{display:block;font:600 11px system-ui;color:#c3d3f5}.tk-st{font:800 11px system-ui;color:#ffe9a8}',
    '#nyt-cert{position:fixed;inset:0;z-index:700;display:none;align-items:center;justify-content:center;padding:14px;background:radial-gradient(circle at 50% 30%,#1b3f78,#030816 85%);overflow:auto}#nyt-cert.on{display:flex}',
    '.ct-wrap{margin:auto}',
    '.nyt-conf.st{border-radius:0;clip-path:polygon(50% 0,62% 36%,100% 38%,70% 60%,80% 100%,50% 76%,20% 100%,30% 60%,0 38%,38% 36%);width:15px;height:15px}.nyt-conf.ci{border-radius:50%;width:9px;height:9px}',
    '#nyt-box .mg-res{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;padding:10px 12px;overflow:auto;z-index:2}#nyt-box .mg-res.on{display:flex}.mg-t{font:400 38px/1.1 ' + FNT + ';color:#ffe58a;text-shadow:0 3px 0 #9a5b00,0 0 24px rgba(255,214,90,.8);text-align:center;margin:auto 0 8px;animation:nytRise .5s}.mg-t small{display:block;font:600 14px system-ui;color:#c9d6f5;text-shadow:none}',
    '.mg-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:min(480px,100%)}@media(max-width:420px){.mg-grid{grid-template-columns:repeat(2,1fr)}}',
    '.mg-c{opacity:0;border-radius:18px;padding:10px 6px 8px;text-align:center;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.05)),rgba(8,14,40,.82);border:2.5px solid var(--rc,#a9c4ff);box-shadow:0 0 18px var(--rc,#a9c4ff);animation:nytCardIn .7s cubic-bezier(.2,1.3,.35,1) forwards}',
    '@keyframes nytCardIn{0%{opacity:0;transform:translateY(60px) scale(.3) rotate(-14deg)}100%{opacity:1;transform:none}}',
    '.mg-c .mi{height:62px}.mg-c .mi svg{width:62px;height:62px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.4))}.mg-c b{display:block;font:800 12.5px/1.25 system-ui;color:#fff}.mg-c .mcode{display:block;font:700 10.5px ui-monospace,monospace;color:#ffe58a;margin-top:2px}.mg-c.bonus{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:10px;background:linear-gradient(100deg,rgba(255,214,90,.35),rgba(255,120,150,.2)),rgba(8,14,40,.82)}.mg-c.bonus .mi{height:48px}.mg-c.bonus .mi svg{width:48px;height:48px}.mg-c.bonus b{font-size:15px;flex:none}',
    '.mg-c.man{grid-column:1/-1;border-color:#ffd23a;box-shadow:0 0 30px #ffd23a;animation:nytCardIn .7s cubic-bezier(.2,1.3,.35,1) forwards,nytGlow 1.4s 1s ease-in-out infinite}@keyframes nytGlow{0%,100%{box-shadow:0 0 18px #ffd23a}50%{box-shadow:0 0 44px #ffd23a,0 0 12px #fff}}',
    '#nyt-box .mg-res .btns{display:flex;flex-direction:column;width:min(340px,100%);margin:14px 0 auto}#nyt-box .mg-res .btns .nyt-btn{width:100%}'
  ].join('\n');

    /* ---------- общие градиенты и игрушки ---------- */
  function lin(id, x2, y2, stops) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + x2 + '" y2="' + y2 + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>'; }
  function rad(id, stops, cx, cy, r) { return '<radialGradient id="' + id + '" cx="' + (cx || .35) + '" cy="' + (cy || .3) + '" r="' + (r || .8) + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</radialGradient>'; }
  function ball3(id, a, b, c) { return rad(id, [[0, a], [.5, b], [1, c]]); }
  function defsHTML() {
    return '<svg id="nyt-defs" width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true"><defs>'
      + ball3('nytg-red', '#ffb4b4', '#e11d48', '#7f1029') + ball3('nytg-gold', '#fff4b0', '#ffc83a', '#c77700') + ball3('nytg-blue', '#c4e6ff', '#3b82f6', '#1b3a8a') + ball3('nytg-pink', '#ffd0ec', '#ec4899', '#85154f')
      + ball3('nytg-purple', '#e9d5ff', '#8b5cf6', '#3b1a8a') + ball3('nytg-green', '#d6ffd0', '#22c55e', '#0b5a2a') + ball3('nytg-orange', '#ffe2b0', '#f97316', '#9a3a05') + ball3('nytg-teal', '#c8fff6', '#14b8a6', '#0b5a55')
      + ball3('nytg-brown', '#e8b98a', '#a8683a', '#5c3416') + ball3('nytg-gray', '#f1f5f9', '#94a3b8', '#475569') + ball3('nytg-dark', '#64748b', '#1e293b', '#020617') + ball3('nytg-skin', '#fff0dc', '#ffcfa0', '#e8a070')
      + ball3('nytg-fox', '#ffd9a8', '#f97316', '#b4400a') + ball3('nytg-plan', '#ffe9b0', '#f59e0b', '#9a4a05') + ball3('nytg-plan2', '#e0c8ff', '#8b5cf6', '#3b1a8a') + ball3('nytg-moon', '#fffbe0', '#fde68a', '#d9a520')
      + rad('nytg-snow', [[0, '#ffffff'], [.7, '#e6f4ff'], [1, '#b9d9f5']], .5, .4, .7)
      + rad('nytg-b0', [[0, '#fff'], [.35, '#ff5d6c'], [1, '#c4122f']], .4, .35, .7) + rad('nytg-b1', [[0, '#fff'], [.35, '#ffd24a'], [1, '#d68a00']], .4, .35, .7)
      + rad('nytg-b2', [[0, '#fff'], [.35, '#4fe3ff'], [1, '#0a86b8']], .4, .35, .7) + rad('nytg-b3', [[0, '#fff'], [.35, '#ff7ad1'], [1, '#b0227f']], .4, .35, .7)
      + rad('nytg-b4', [[0, '#fff'], [.35, '#9dff6a'], [1, '#2f9a1a']], .4, .35, .7)
      + lin('nytg-star', 0, 1, [[0, '#fff7b8'], [.5, '#ffc93c'], [1, '#f08a00']]) + lin('nytg-ghost', 0, 1, [[0, '#6d7fb0'], [1, '#2c3a66']])
      + lin('nytg-tier', .12, 1, [[0, '#5eeaa3'], [.42, '#1fb06f'], [1, '#0a5c3d']]) + lin('nytg-tier2', .1, 1, [[0, '#7dffbd'], [.4, '#26c47e'], [1, '#0d6b46']]) + lin('nytg-rim', 1, 0, [[0, '#fff', .34], [.34, '#fff', .07], [.62, '#000', 0], [1, '#001a0c', .34]])
      + lin('nytg-trunk', 1, 0, [[0, '#7a4a22'], [.5, '#a8683a'], [1, '#5c3416']]) + lin('nytg-rock', .2, 1, [[0, '#b9d8ff'], [.45, '#5b7cc0'], [1, '#222f66']])
      + rad('nytg-eye', [[0, '#fff'], [1, '#e7efff']], .5, .4, .7) + rad('nytg-blush', [[0, '#ff8fb1', .85], [1, '#ff8fb1', 0]], .5, .5, .5)
      + rad('nytg-halo', [[0, '#fff', .9], [.4, '#fff', .35], [1, '#fff', 0]], .5, .5, .5)
      + lin('nytg-crys', .3, 1, [[0, '#d9fbff'], [1, '#2cc7e6']]) + lin('nytg-wood', 0, 1, [[0, '#c98a4a'], [1, '#7a4a22']]) + lin('nytg-roof', 0, 1, [[0, '#fb7185'], [1, '#be123c']])
      + lin('nytg-metal', 0, 1, [[0, '#f8fafc'], [.5, '#cbd5e1'], [1, '#64748b']]) + lin('nytg-glass', 0, 1, [[0, '#cffafe'], [1, '#22d3ee']])
      + lin('nytg-wing', 0, 1, [[0, '#ffffff'], [1, '#bfe3ff']]) + lin('nytg-redl', 0, 1, [[0, '#ff6b6b'], [1, '#b91c1c']]) + lin('nytg-wax', 0, 1, [[0, '#fff7e0'], [1, '#f3d9a0']])
      + lin('nytg-aur1', 0, 1, [[0, '#34d399', 0], [.5, '#34d399', .5], [1, '#22d3ee', 0]]) + lin('nytg-aur2', 0, 1, [[0, '#a78bfa', 0], [.5, '#c084fc', .45], [1, '#f472b6', 0]]) + lin('nytg-aur3', 0, 1, [[0, '#60a5fa', 0], [.5, '#38bdf8', .4], [1, '#34d399', 0]])
      + rad('nytg-core', [[0, '#fff8d0', .95], [.5, '#ffd27a', .35], [1, '#ffd27a', 0]], .5, .5, .5)
      + '</defs></svg>';
  }
  var HK = '<path d="M0 -19 V-15" stroke="#f5c842" stroke-width="1.3" stroke-linecap="round"/><circle cx="0" cy="-19.3" r="1.5" fill="none" stroke="#f5c842" stroke-width="1"/>';
  var CAP = '<rect x="-3" y="-16.5" width="6" height="5" rx="1.5" fill="#f5c842"/><rect x="-3" y="-16.5" width="6" height="1.6" rx=".8" fill="#fff3b0" opacity=".8"/><path d="M0 -19.6 V-16.5" stroke="#f5c842" stroke-width="1.2"/><circle cx="0" cy="-19.4" r="1.4" fill="none" stroke="#f5c842" stroke-width="1"/>';
  var SHINE = '<ellipse cx="-4.6" cy="-7.6" rx="3.4" ry="2.1" fill="rgba(255,255,255,.82)" transform="rotate(-30 -4.6 -7.6)"/>';
  function ball(g, deco) { return CAP + '<circle cx="0" cy="-2" r="11.5" fill="url(#' + g + ')"/>' + (deco || '') + SHINE; }
  function eyes(x, y, d, r) { r = r || 1.1; return '<circle cx="' + (x - d) + '" cy="' + y + '" r="' + r + '" fill="#1a1020"/><circle cx="' + (x + d) + '" cy="' + y + '" r="' + r + '" fill="#1a1020"/><circle cx="' + (x - d + .4) + '" cy="' + (y - .4) + '" r=".35" fill="#fff"/><circle cx="' + (x + d + .4) + '" cy="' + (y - .4) + '" r=".35" fill="#fff"/>'; }
  var TOYS = {
    ball_red: ['Красный шар с лентой', function () { return ball('nytg-red', '<path d="M-10.8 -6.4 Q0 -.6 10.8 -6.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M-11 2.6 Q0 8.4 11 2.6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="-5" cy="-.8" r="1" fill="#ffd166"/><circle cx="0" cy="1.4" r="1" fill="#ffd166"/><circle cx="5" cy="-.8" r="1" fill="#ffd166"/>'); }],
    ball_gold: ['Золотой шар-бриллиант', function () { return ball('nytg-gold', '<path d="M0 -13 V9.2 M-10.6 -2 H10.6 M-7.6 -9.6 L7.6 5.6 M7.6 -9.6 L-7.6 5.6" stroke="#b86a00" stroke-width=".9" opacity=".55" fill="none"/><path d="M0 -7 L3 -2 L0 3 L-3 -2Z" fill="#fff3b0" stroke="#b86a00" stroke-width=".7"/>'); }],
    ball_blue: ['Синий шар со снежинкой', function () { return ball('nytg-blue', '<g transform="translate(0 -2)" stroke="#fff" stroke-width="1.5" stroke-linecap="round"><path d="M0 -6.5 V6.5 M-5.6 -3.2 L5.6 3.2 M5.6 -3.2 L-5.6 3.2"/></g><circle cx="0" cy="-2" r="1.5" fill="#fff"/>'); }],
    ball_pink: ['Розовый шар в горошек', function () { return ball('nytg-pink', '<g fill="#fff" opacity=".92"><circle cx="-6" cy="-2" r="1.9"/><circle cx="2" cy="-8.2" r="1.7"/><circle cx="6.4" cy="-1" r="2"/><circle cx="-1.2" cy="2.6" r="2"/><circle cx="-5.6" cy="5.4" r="1.4"/><circle cx="5" cy="6" r="1.5"/></g>'); }],
    bauble: ['Хрустальная капля', function () { return '<rect x="-2.6" y="-17" width="5.2" height="4.6" rx="1.3" fill="#f5c842"/><path d="M0 -19.6 V-17" stroke="#f5c842" stroke-width="1.2"/><path d="M0 -13 C9 -6 10 2 0 15 C-10 2 -9 -6 0 -13Z" fill="url(#nytg-purple)"/><path d="M0 -13 L5.4 -2 L0 15 L-5.4 -2Z" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.55)" stroke-width="1"/><path d="M-8 1 H8 M-5.4 -2 H5.4" stroke="rgba(255,255,255,.45)" stroke-width=".9"/><ellipse cx="-3.4" cy="-3" rx="1.6" ry="4.2" fill="rgba(255,255,255,.6)" transform="rotate(8 -3.4 -3)"/><circle cx="0" cy="15.6" r="1.5" fill="#f5c842"/>'; }],
    bell: ['Колокольчик с бантом', function () { return HK + '<path d="M-9 9 Q-9 -4 0 -6.6 Q9 -4 9 9 Z" fill="url(#nytg-gold)"/><rect x="-10.5" y="8" width="21" height="3.4" rx="1.7" fill="#d99a10"/><circle cx="0" cy="13.8" r="2.8" fill="#a86b00"/><path d="M0 -8 C-7 -17 -10 -8 0 -8 C10 -8 7 -17 0 -8Z" fill="#e11d48"/><circle cx="0" cy="-8" r="1.6" fill="#ff8a9a"/><ellipse cx="-3.6" cy="0" rx="1.9" ry="5" fill="rgba(255,255,255,.55)"/>'; }],
    cane: ['Леденец-трость', function () { return '<path d="M-6 13 V-5 a6 6 0 0 1 12 0" fill="none" stroke="#fff" stroke-width="5.8" stroke-linecap="round"/><path d="M-6 13 V-5 a6 6 0 0 1 12 0" fill="none" stroke="#e11d48" stroke-width="5.8" stroke-linecap="butt" stroke-dasharray="3.4 3.4"/><path d="M-3 -12 L4 -10" stroke="rgba(255,255,255,.7)" stroke-width="1.2" stroke-linecap="round"/><path d="M-6 4 C-12 0 -12 8 -6 4 C0 0 0 8 -6 4Z" fill="#22c55e" stroke="#0b5a2a" stroke-width=".6"/><circle cx="-6" cy="4" r="1.4" fill="#ffd166"/>'; }],
    gift: ['Подарочек с бантом', function () { return HK + '<rect x="-10" y="-5" width="20" height="17" rx="2.5" fill="#3b82f6"/><rect x="-10.6" y="-7" width="21.2" height="6" rx="2" fill="#60a5fa"/><rect x="-2.2" y="-7" width="4.4" height="19" fill="#ffd166"/><rect x="-10" y="3.6" width="20" height="3.2" fill="#ffd166"/><path d="M0 -7 C-9 -17 -11 -6 0 -7 C11 -6 9 -17 0 -7Z" fill="#ffd166" stroke="#e0a21a" stroke-width=".8"/><circle cx="0" cy="-7" r="1.7" fill="#f59e0b"/><circle cx="-6" cy="8.6" r="1" fill="#fff" opacity=".7"/><circle cx="6" cy="9" r="1" fill="#fff" opacity=".7"/>'; }],
    snow: ['Ледяная снежинка', function () { var s = '<circle r="13" fill="rgba(150,210,255,.22)"/>'; [0, 60, 120].forEach(function (a) { s += '<g transform="rotate(' + a + ')"><line y1="-12.5" y2="12.5" stroke="#e6f7ff" stroke-width="2.2" stroke-linecap="round"/><path d="M-3.8 -8 L0 -11.4 L3.8 -8 M-3.8 8 L0 11.4 L3.8 8 M-2.6 -4 L0 -6.4 L2.6 -4 M-2.6 4 L0 6.4 L2.6 4" stroke="#bfe9ff" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>'; }); return '<path d="M0 -19 V-13" stroke="#cfeaff" stroke-width="1.2"/>' + s + '<circle r="2.6" fill="#fff"/><circle r="1.2" fill="#7dd3fc"/>'; }],
    star: ['Золотая звёздочка', function () { return HK + '<path d="M0 -13 L3.6 -4.4 L12.6 -3.8 L5.6 2.2 L8 11 L0 6 L-8 11 L-5.6 2.2 L-12.6 -3.8 L-3.6 -4.4 Z" fill="url(#nytg-gold)" stroke="#e7a000" stroke-width="1" stroke-linejoin="round"/><path d="M0 -9 L2 -3.4 L0 5 L-2 -3.4Z" fill="#fff6c0" opacity=".7"/><circle cx="0" cy="-1" r="2" fill="#fff"/>'; }],
    heart: ['Вышитое сердечко', function () { return HK + '<path d="M0 12 C-16 0 -11 -13 0 -6 C11 -13 16 0 0 12 Z" fill="url(#nytg-red)"/><path d="M0 8.4 C-11 -.4 -8 -8.8 0 -4.2 C8 -8.8 11 -.4 0 8.4 Z" fill="none" stroke="#ffd1d9" stroke-width=".9" stroke-dasharray="1.8 1.6"/><ellipse cx="-5.4" cy="-5" rx="3" ry="1.8" fill="rgba(255,255,255,.72)" transform="rotate(-35 -5.4 -5)"/>'; }],
    cookie: ['Пряничный человечек', function () { return HK + '<circle cx="0" cy="-8" r="5.4" fill="#c4813f"/><path d="M-3 -3 L-11.4 -3 Q-13.6 -3 -13.6 -.4 Q-13.6 2.2 -11.4 2.2 L-5.6 2.2 L-7.8 12 Q-7.8 14.6 -5.4 14.6 L-2.2 14.6 L0 10.6 L2.2 14.6 L5.4 14.6 Q7.8 14.6 7.8 12 L5.6 2.2 L11.4 2.2 Q13.6 2.2 13.6 -.4 Q13.6 -3 11.4 -3 L3 -3 Z" fill="#c4813f"/>' + eyes(0, -8.6, 1.9, .9) + '<path d="M-2.2 -6 Q0 -4.4 2.2 -6" stroke="#fff" stroke-width=".9" fill="none"/><circle cx="0" cy="2.6" r="1.3" fill="#e11d48"/><circle cx="0" cy="6.8" r="1.3" fill="#22c55e"/><path d="M-12.6 -.6 H-9.6 M9.6 -.6 H12.6 M-6.6 12 H-3.4 M3.4 12 H6.6" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/><path d="M-3.6 -3.2 L0 -1.4 L3.6 -3.2 L0 -1.8Z" fill="#e11d48"/>'; }],
    snowman: ['Снеговик в шапке', function () { return HK + '<circle cx="0" cy="7.4" r="7.6" fill="url(#nytg-snow)"/><circle cx="0" cy="-3.2" r="5.6" fill="url(#nytg-snow)"/><rect x="-5.6" y="-12.4" width="11.2" height="2" rx="1" fill="#1f2937"/><rect x="-3.6" y="-17" width="7.2" height="5.4" rx="1" fill="#1f2937"/><rect x="-3.6" y="-13.8" width="7.2" height="1.6" fill="#e11d48"/>' + eyes(0, -4.4, 2, .9) + '<path d="M0 -2.6 L5.2 -1.6 L0 -.8Z" fill="#f97316"/><path d="M-5 1.4 Q0 4.4 5 1.4 L5 3.4 Q0 6.4 -5 3.4Z" fill="#e11d48"/><path d="M3.4 2.6 L5.6 8 L3.2 8.2Z" fill="#e11d48"/><circle cx="0" cy="6" r="1" fill="#334155"/><circle cx="0" cy="10" r="1" fill="#334155"/><path d="M-7.2 4 L-13.4 -.6 M7.2 4 L13.4 -.6" stroke="#7a4a22" stroke-width="1.4" stroke-linecap="round"/>'; }],
    penguin: ['Пингвин в шарфе', function () { return HK + '<ellipse cx="0" cy="-.4" rx="9.2" ry="12.6" fill="url(#nytg-dark)"/><ellipse cx="0" cy="2.6" rx="5.8" ry="8.6" fill="#f8fafc"/><ellipse cx="-9.2" cy="3" rx="2.4" ry="6" fill="#1e293b" transform="rotate(14 -9.2 3)"/><ellipse cx="9.2" cy="3" rx="2.4" ry="6" fill="#1e293b" transform="rotate(-14 9.2 3)"/>' + eyes(0, -6.4, 3.2, 1.3) + '<path d="M-2 -4 L2 -4 L0 -1.6Z" fill="#fb923c"/><path d="M-8.6 -1 Q0 3.4 8.6 -1 L8.6 1.8 Q0 6.2 -8.6 1.8Z" fill="#e11d48"/><path d="M-8.6 .4 Q0 4.8 8.6 .4" stroke="#fff" stroke-width=".8" stroke-dasharray="1.6 1.6" fill="none"/><path d="M4.8 3.6 L7 10 L4.4 10Z" fill="#e11d48"/><path d="M-6.6 12 Q-4.6 15.4 -1.6 12.6 M6.6 12 Q4.6 15.4 1.6 12.6" fill="#fb923c" stroke="#fb923c" stroke-width="2.4" stroke-linecap="round"/>'; }],
    reindeer: ['Олень с красным носом', function () { return HK + '<path d="M-6 -7 L-9 -13 M-9 -13 L-12.6 -12 M-9 -13 L-9.6 -16.4 M6 -7 L9 -13 M9 -13 L12.6 -12 M9 -13 L9.6 -16.4" stroke="#7a4a22" stroke-width="1.8" stroke-linecap="round" fill="none"/><ellipse cx="-8.4" cy="-4.4" rx="3.2" ry="2" fill="#a8683a" transform="rotate(-28 -8.4 -4.4)"/><ellipse cx="8.4" cy="-4.4" rx="3.2" ry="2" fill="#a8683a" transform="rotate(28 8.4 -4.4)"/><path d="M-8 -6 Q-9 6 -3.6 12 Q0 14.4 3.6 12 Q9 6 8 -6 Q0 -10 -8 -6Z" fill="url(#nytg-brown)"/><ellipse cx="0" cy="6" rx="4.4" ry="3.6" fill="#e8c49a"/>' + eyes(0, -2.6, 3.6, 1.3) + '<circle cx="0" cy="6.6" r="3" fill="#ef4444"/><circle cx="-.8" cy="5.6" r=".9" fill="#fff" opacity=".8"/>'; }],
    santa: ['Дед Мороз', function () { return '<path d="M0 -19 V-15" stroke="#f5c842" stroke-width="1.2"/><path d="M-9 -5 Q-9 -16 0 -16.4 Q8 -16 9 -5 Z" fill="url(#nytg-redl)"/><path d="M-9.6 -5.4 Q-14 -2 -11 2" fill="none" stroke="#b91c1c" stroke-width="0"/><rect x="-10" y="-7" width="20" height="4.4" rx="2.2" fill="#fff"/><circle cx="8.4" cy="-15.4" r="2.8" fill="#fff"/><ellipse cx="0" cy="1" rx="7.4" ry="6" fill="url(#nytg-skin)"/><path d="M-8.6 -1 Q-10.4 9 -4 13.4 Q0 16 4 13.4 Q10.4 9 8.6 -1 Q5 5 0 4.4 Q-5 5 -8.6 -1Z" fill="#fff"/><path d="M-3.6 5.6 Q0 3.6 3.6 5.6 Q0 8 -3.6 5.6Z" fill="#fff" stroke="#dfe7f2" stroke-width=".5"/>' + eyes(0, -.4, 3, 1) + '<ellipse cx="0" cy="2.4" rx="1.8" ry="1.4" fill="#f4a08c"/><ellipse cx="-5" cy="2.2" rx="1.6" ry="1" fill="#ff8fb1" opacity=".6"/><ellipse cx="5" cy="2.2" rx="1.6" ry="1" fill="#ff8fb1" opacity=".6"/>'; }],
    mitten: ['Тёплая варежка', function () { return HK + '<path d="M-7 -3 Q-9 -14 -2 -14.4 Q4 -14.4 5 -6 L8 -8 Q11.6 -8.6 10.6 -4.4 L7.4 1 L7.4 6 L-7.4 6 Z" fill="url(#nytg-redl)"/><rect x="-8.4" y="5" width="16.8" height="6.4" rx="2" fill="#fff"/><path d="M-7 8.2 H7" stroke="#dbe6f5" stroke-width=".9" stroke-dasharray="2 1.6"/><path d="M-4 -9 l1.6 1.6 l1.6 -1.6 l1.6 1.6 l1.6 -1.6" stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round" transform="translate(0 4)"/><path d="M-5 -10 L-3 -4" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/><path d="M-3 11.4 Q0 15 3 11.4" stroke="#e11d48" stroke-width="1.4" fill="none"/>'; }],
    sock: ['Новогодний носок', function () { return HK + '<path d="M-5.4 -12 H5.4 V2 Q5.4 4.4 8.4 6.6 Q13 9.6 11 13.4 Q9 15.8 5 14 L-3.6 8.6 Q-5.4 7 -5.4 5 Z" fill="url(#nytg-green)"/><rect x="-6.6" y="-13.4" width="13.2" height="5" rx="2" fill="#fff"/><path d="M-5 -6 H5 M-5 -2 H5 M-4 2 H5" stroke="#ef4444" stroke-width="1.6" opacity=".9"/><path d="M-5.4 6 Q-3 9 -1.6 8" fill="#ef4444" stroke="none"/><path d="M5.6 7.6 Q10.6 10 10.4 13" stroke="#ef4444" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M-3.4 -7 V0" stroke="rgba(255,255,255,.45)" stroke-width="1.4" stroke-linecap="round"/>'; }],
    owl: ['Сова в шапочке', function () { return HK + '<path d="M-8.8 -8 L-6.6 -13 L-2.8 -9.4 Q0 -10.4 2.8 -9.4 L6.6 -13 L8.8 -8 Q10.6 4 6 11 Q0 15.6 -6 11 Q-10.6 4 -8.8 -8Z" fill="url(#nytg-brown)"/><ellipse cx="0" cy="5" rx="5.2" ry="6.4" fill="#f2d3a8"/><path d="M-3 3 l1.4 1.6 l1.6 -1.6 M1 3 l1.4 1.6 l1.6 -1.6 M-3 7.6 l1.4 1.6 l1.6 -1.6 M1 7.6 l1.4 1.6 l1.6 -1.6" stroke="#b9733a" stroke-width=".8" fill="none"/><circle cx="-3.8" cy="-4" r="3.8" fill="#fff"/><circle cx="3.8" cy="-4" r="3.8" fill="#fff"/><circle cx="-3.8" cy="-3.6" r="2" fill="#1a1020"/><circle cx="3.8" cy="-3.6" r="2" fill="#1a1020"/><circle cx="-4.4" cy="-4.4" r=".8" fill="#fff"/><circle cx="3.2" cy="-4.4" r=".8" fill="#fff"/><path d="M-1.4 -1 L1.4 -1 L0 1.8Z" fill="#f59e0b"/><path d="M-6 -11.4 Q0 -19 6 -11.4Z" fill="#e11d48"/><rect x="-6.6" y="-12.6" width="13.2" height="2.2" rx="1.1" fill="#fff"/><circle cx="0" cy="-18" r="1.8" fill="#fff"/><path d="M-3.6 12.4 l-1.4 2.2 M0 13 v2.4 M3.6 12.4 l1.4 2.2" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round"/>'; }],
    fox: ['Лисёнок', function () { return HK + '<path d="M-10 -4 L-8.6 -13 L-3 -8.6 Q0 -9.4 3 -8.6 L8.6 -13 L10 -4 Q10.4 5 3.4 11 Q0 13 -3.4 11 Q-10.4 5 -10 -4Z" fill="url(#nytg-fox)"/><path d="M-8.6 -11 L-6 -7.6 L-8.8 -6Z M8.6 -11 L6 -7.6 L8.8 -6Z" fill="#fff" opacity=".85"/><path d="M-9.4 0 Q-6 7 0 7.4 Q6 7 9.4 0 Q4 3 0 2.6 Q-4 3 -9.4 0Z" fill="#fff6ea"/><path d="M-3.4 7.4 Q0 5.6 3.4 7.4 Q0 12.6 -3.4 7.4Z" fill="#fff6ea"/>' + eyes(0, -2.8, 4, 1.2) + '<ellipse cx="0" cy="6.2" rx="1.8" ry="1.3" fill="#1a1020"/><path d="M-4.6 11 Q0 14.6 4.6 11 L4.6 12.6 Q0 16 -4.6 12.6Z" fill="#22c55e"/><circle cx="0" cy="13.4" r="1.2" fill="#ef4444"/>'; }],
    bear: ['Мишка в шарфике', function () { return HK + '<circle cx="-7.4" cy="-9.4" r="3.8" fill="#8a552a"/><circle cx="7.4" cy="-9.4" r="3.8" fill="#8a552a"/><circle cx="-7.4" cy="-9.4" r="1.8" fill="#e8b98a"/><circle cx="7.4" cy="-9.4" r="1.8" fill="#e8b98a"/><ellipse cx="0" cy="-1.4" rx="10.4" ry="9.6" fill="url(#nytg-brown)"/><ellipse cx="0" cy="2.2" rx="4.8" ry="3.8" fill="#f0cfa2"/>' + eyes(0, -3.6, 4.4, 1.3) + '<ellipse cx="0" cy="1" rx="1.8" ry="1.3" fill="#2a1a10"/><path d="M0 2.2 V3.6 M-2 4.4 Q0 5.6 2 4.4" stroke="#2a1a10" stroke-width=".8" fill="none" stroke-linecap="round"/><path d="M-8.6 8 Q0 13.4 8.6 8 L8.6 11.4 Q0 17 -8.6 11.4Z" fill="#3b82f6"/><path d="M-8.6 9.6 Q0 15 8.6 9.6" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2" fill="none"/><path d="M4 11.6 L6 16.4 L3 16.4Z" fill="#3b82f6"/>'; }],
    rocket: ['Космическая ракета', function () { return HK + '<path d="M-5 11 L-10.6 15.4 L-10.6 6 L-5 2Z M5 11 L10.6 15.4 L10.6 6 L5 2Z" fill="#ef4444"/><path d="M0 -15 Q8 -6 6 11 H-6 Q-8 -6 0 -15Z" fill="url(#nytg-metal)"/><path d="M0 -15 Q5 -10 6.4 -5 H-6.4 Q-5 -10 0 -15Z" fill="#ef4444"/><circle cx="0" cy="1" r="3.6" fill="#1e3a8a" stroke="#cbd5e1" stroke-width="1.2"/><circle cx="0" cy="1" r="2.6" fill="url(#nytg-glass)"/><circle cx="-.8" cy=".2" r=".9" fill="#fff"/><path d="M-4 11 L-3 16.4 L0 12.6 L3 16.4 L4 11Z" fill="#fbbf24"/><path d="M-2 11 L0 15 L2 11Z" fill="#fff7c2"/>'; }],
    planet: ['Планета с кольцом', function () { return HK + '<circle cx="0" cy="-1" r="8.6" fill="url(#nytg-plan)"/><path d="M-7.6 -5 Q0 -2 7.8 -5.4 M-8.4 1 Q0 4 8.4 .8" stroke="#b45309" stroke-width="1.2" fill="none" opacity=".4"/><path d="M-15.6 2 Q-15 -4.6 0 -4.4 Q15 -4.2 15.6 -1.6 Q14 6.6 0 5.4 Q-14 4.4 -15.6 2Z" fill="none"/><ellipse cx="0" cy="-1" rx="15.6" ry="4.4" transform="rotate(-16 0 -1)" fill="none" stroke="#c4b5fd" stroke-width="2.4"/><path d="M-8.4 -4 A8.6 8.6 0 0 1 8.4 -4 L8 -3 A15.6 4.4 -16 0 0 -8 -3Z" fill="url(#nytg-plan)" opacity="0"/><circle cx="-3.4" cy="-5" r="2.4" fill="rgba(255,255,255,.5)"/><circle cx="12" cy="-9" r="1" fill="#fff"/><circle cx="-12" cy="8" r=".8" fill="#fff"/>'; }],
    ufo: ['Летающая тарелка', function () { return HK + '<path d="M-5.6 -2 Q-5.6 -11 0 -11 Q5.6 -11 5.6 -2Z" fill="url(#nytg-glass)" opacity=".9"/><circle cx="0" cy="-5" r="2" fill="#86efac"/><circle cx="-.6" cy="-5.4" r=".5" fill="#1a1020"/><circle cx=".8" cy="-5.4" r=".5" fill="#1a1020"/><ellipse cx="0" cy="0" rx="14" ry="5" fill="url(#nytg-metal)"/><ellipse cx="0" cy="-1" rx="14" ry="3" fill="rgba(255,255,255,.4)"/><circle cx="-8.4" cy="1.2" r="1.5" fill="#fde047"/><circle cx="0" cy="2.6" r="1.5" fill="#f472b6"/><circle cx="8.4" cy="1.2" r="1.5" fill="#34d399"/><path d="M-5 5 L-9 14 H9 L5 5Z" fill="#fde047" opacity=".28"/><path d="M-3 6 L-5 13 M3 6 L5 13" stroke="#fde047" stroke-width=".8" opacity=".6"/>'; }],
    moon: ['Сонная луна', function () { return HK + '<path d="M3.7 -13.5 A14 14 0 1 0 12.3 6.6 A11 11 0 0 1 3.7 -13.5Z" fill="url(#nytg-moon)"/><path d="M-6 -2.6 Q-4.4 -1 -2.8 -2.6 M-5.4 4 Q-3 5.6 -1.4 4" stroke="#7a5a10" stroke-width="1" fill="none" stroke-linecap="round" opacity=".8"/><circle cx="-9" cy="-6" r="1.1" fill="#d9a520" opacity=".5"/><circle cx="12" cy="-5" r="1.6" fill="#fff6a8"/><path d="M12 -8.4 V-1.6 M8.6 -5 H15.4" stroke="#fff6a8" stroke-width=".9" stroke-linecap="round"/><circle cx="10.4" cy="8.4" r="1" fill="#fff"/>'; }],
    tangerine: ['Мандаринка', function () { return '<path d="M0 -19 V-14" stroke="#f5c842" stroke-width="1.2"/><circle cx="0" cy="-1.4" r="11" fill="url(#nytg-orange)"/><path d="M-1 -12.4 Q-8 -17.6 -9 -12.4 Q-4 -9.4 -1 -12.4Z" fill="#22c55e" stroke="#0b5a2a" stroke-width=".6"/><path d="M0 -12 Q2 -15 4.6 -14.6 Q4 -11.6 1 -11.4Z" fill="#16a34a"/><circle cx="-3.6" cy="-5" r=".6" fill="#9a3a05" opacity=".5"/><circle cx="3" cy="2.4" r=".6" fill="#9a3a05" opacity=".5"/><circle cx="5.6" cy="-4" r=".6" fill="#9a3a05" opacity=".5"/><circle cx="-5" cy="3.6" r=".6" fill="#9a3a05" opacity=".5"/>' + SHINE; }],
    pinecone: ['Заснеженная шишка', function () { var s = HK + '<path d="M0 14.6 Q-9.4 8 -8.4 -3 Q-7 -11 0 -12.6 Q7 -11 8.4 -3 Q9.4 8 0 14.6Z" fill="url(#nytg-brown)"/>', r, c, x; for (r = 0; r < 5; r++) { for (c = 0; c < 3 - (r > 3 ? 1 : 0); c++) { x = (c - (3 - (r > 3 ? 1 : 0) - 1) / 2) * 6.2 + (r % 2 ? 0 : 0); s += '<path d="M' + (x - 3.2) + ' ' + (-8 + r * 4.8) + ' Q' + x + ' ' + (-5.4 + r * 4.8) + ' ' + (x + 3.2) + ' ' + (-8 + r * 4.8) + ' Q' + x + ' ' + (-9.8 + r * 4.8) + ' ' + (x - 3.2) + ' ' + (-8 + r * 4.8) + 'Z" fill="#c98a4a" stroke="#5c3416" stroke-width=".6"/>'; } } return s + '<path d="M-7 -6 Q-3 -12 0 -12.6 Q4 -12 7 -6 Q3 -8 0 -7.6 Q-3 -8 -7 -6Z" fill="#fff"/><circle cx="-2" cy="-1" r="1" fill="#fff"/><circle cx="3" cy="5" r="1" fill="#fff"/>'; }],
    candle: ['Свечка', function () { return '<path d="M0 -19 V-15" stroke="#f5c842" stroke-width="1.2"/><path d="M0 -14.6 Q-3.8 -9 0 -6.6 Q3.8 -9 0 -14.6Z" fill="#fbbf24"/><path d="M0 -12.4 Q-1.8 -9.6 0 -8.2 Q1.8 -9.6 0 -12.4Z" fill="#fff7c2"/><circle cx="0" cy="-10" r="7" fill="url(#nytg-core)" opacity=".7"/><rect x="-3.8" y="-6.4" width="7.6" height="14" rx="1.4" fill="url(#nytg-wax)"/><path d="M-2 -6 Q-2.4 -3 -1.2 -2.4 L-.2 -6Z" fill="#fff" opacity=".8"/><path d="M-8 8 Q0 5.4 8 8 L6.6 11 H-6.6Z" fill="url(#nytg-gold)"/><path d="M-6 8.4 Q-7.6 5.4 -5 4.6 M6 8.4 Q7.6 5.4 5 4.6" stroke="#22c55e" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="-6.4" cy="5.6" r="1.4" fill="#ef4444"/><circle cx="6.4" cy="5.6" r="1.4" fill="#ef4444"/><path d="M-7 11.6 H7" stroke="#a86b00" stroke-width="1.6" stroke-linecap="round"/>'; }],
    house: ['Пряничный домик', function () { return HK + '<rect x="-9.6" y="-3" width="19.2" height="15.6" rx="1.4" fill="url(#nytg-wood)"/><path d="M-12 -2 L0 -14 L12 -2Z" fill="url(#nytg-roof)"/><path d="M-12 -2 Q-9 .6 -6 -2 Q-3 .6 0 -2 Q3 .6 6 -2 Q9 .6 12 -2 L12 -4 L-12 -4Z" fill="#fff"/><path d="M-3 -9.4 L0 -12.6 L3 -9.4Z" fill="#fff" opacity=".9"/><rect x="-2.6" y="3.4" width="5.2" height="9.2" rx="2.6" fill="#7f1d1d"/><circle cx="1.2" cy="8.4" r=".6" fill="#fde047"/><rect x="-8" y="1" width="4.6" height="4.4" rx=".8" fill="#fde68a"/><rect x="3.4" y="1" width="4.6" height="4.4" rx=".8" fill="#fde68a"/><path d="M-5.7 1 V5.4 M-8 3.2 H-3.4 M5.7 1 V5.4 M3.4 3.2 H8" stroke="#a8683a" stroke-width=".6"/><circle cx="-6" cy="9.6" r="1" fill="#ef4444"/><circle cx="6" cy="10" r="1" fill="#22c55e"/><path d="M5 -12 V-6 H8 V-9Z" fill="#a8683a"/>'; }],
    angel: ['Ангелочек', function () { return '<path d="M0 -19 V-15" stroke="#f5c842" stroke-width="1.2"/><ellipse cx="0" cy="-16.4" rx="5" ry="1.6" fill="none" stroke="#ffd84a" stroke-width="1.5"/><path d="M-3 2 Q-16 -6 -13 -13 Q-5 -10 -3 -1Z M3 2 Q16 -6 13 -13 Q5 -10 3 -1Z" fill="url(#nytg-wing)" stroke="#bcd9f5" stroke-width=".7"/><path d="M-5.6 3 Q-8.6 14 -9.6 14.6 L9.6 14.6 Q8.6 14 5.6 3 Q0 5.6 -5.6 3Z" fill="#fff" stroke="#dbe6f5" stroke-width=".8"/><path d="M-3 7 V13 M0 7 V13.6 M3 7 V13" stroke="#dbe6f5" stroke-width=".8"/><circle cx="0" cy="-6.6" r="6" fill="url(#nytg-skin)"/><path d="M-5.8 -8 Q0 -14.4 5.8 -8 Q2 -10 0 -9.6 Q-2 -10 -5.8 -8Z" fill="#f2c94c"/>' + eyes(0, -6, 2.4, .9) + '<ellipse cx="-3.6" cy="-4" rx="1.3" ry=".8" fill="#ff8fb1" opacity=".7"/><ellipse cx="3.6" cy="-4" rx="1.3" ry=".8" fill="#ff8fb1" opacity=".7"/><path d="M-1.2 -3.4 Q0 -2.4 1.2 -3.4" stroke="#b04a3a" stroke-width=".8" fill="none" stroke-linecap="round"/>'; }]
  };
  var TOY_KEYS = ['ball_red', 'ball_gold', 'ball_blue', 'ball_pink', 'bauble', 'bell', 'cane', 'gift', 'snow', 'star', 'heart', 'cookie', 'snowman', 'penguin', 'reindeer', 'santa', 'mitten', 'sock', 'owl', 'fox', 'bear', 'rocket', 'planet', 'ufo', 'moon', 'tangerine', 'pinecone', 'candle', 'house', 'angel'];
  function toyIcon(k) { var t = TOYS[k] || TOYS.ball_red; return '<svg viewBox="-17 -21 34 40">' + t[1]() + '</svg>'; }
  function potCol(m) { m = +m; return m <= 1.5 ? '#4ade80' : m <= 2 ? '#22d3ee' : m <= 3 ? '#a78bfa' : m <= 5 ? '#fbbf24' : '#f472b6'; }
  function potionSVG(m, minutes) {
    var c = potCol(m), big = +minutes >= 240 ? 1 : 0, lv = clamp(.35 + Math.log(Math.max(30, +minutes)) / Math.log(960) * .35, .4, .75);
    return '<svg viewBox="0 0 40 52"><rect x="15" y="1.5" width="10" height="7" rx="2" fill="#a16207"/><path d="M16 8 h8 v7 c10 4 12 12 12 20 a16 14 0 0 1 -16 14 a16 14 0 0 1 -16 -14 c0 -8 2 -16 12 -20 z" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.65)" stroke-width="1.4"/>'
      + '<clipPath id="pc' + big + Math.round(m * 10) + '"><path d="M16 8 h8 v7 c10 4 12 12 12 20 a16 14 0 0 1 -16 14 a16 14 0 0 1 -16 -14 c0 -8 2 -16 12 -20 z"/></clipPath>'
      + '<g clip-path="url(#pc' + big + Math.round(m * 10) + ')"><rect x="0" y="' + (49 - 40 * lv) + '" width="40" height="50" fill="' + c + '" opacity=".92"/><ellipse cx="20" cy="' + (49 - 40 * lv) + '" rx="16" ry="2.4" fill="#fff" opacity=".4"/></g>'
      + '<ellipse cx="11.5" cy="34" rx="2.2" ry="6" fill="rgba(255,255,255,.55)"/><circle cx="24" cy="38" r="1.6" fill="rgba(255,255,255,.7)"/><circle cx="28" cy="33" r="1.1" fill="rgba(255,255,255,.7)"/>'
      + '<text x="20" y="43" text-anchor="middle" font-size="10.5" font-weight="800" font-family="system-ui" fill="#06210f" stroke="rgba(255,255,255,.6)" stroke-width=".5">' + multTxt(m) + '</text></svg>';
  }

  /* ---------- дерево ---------- */
  var TIERS = [{ ap: 70, yb: 170, W: 62, n: 4 }, { ap: 120, yb: 250, W: 92, n: 5 }, { ap: 175, yb: 335, W: 122, n: 6 }, { ap: 235, yb: 420, W: 152, n: 7 }, { ap: 300, yb: 495, W: 182, n: 8 }];
  function sparkPath(s) { return 'M0 ' + (-7 * s) + ' Q' + s + ' ' + (-s) + ' ' + (7 * s) + ' 0 Q' + s + ' ' + s + ' 0 ' + (7 * s) + ' Q' + (-s) + ' ' + s + ' ' + (-7 * s) + ' 0 Q' + (-s) + ' ' + (-s) + ' 0 ' + (-7 * s) + 'Z'; }
  function starPath(cx, cy, R, r) { var p = '', i, a, rr; for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; rr = i % 2 ? r : R; p += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return p + 'Z'; }
  var LAY = {};
  function halfW(y) { var m = 0; TIERS.forEach(function (t) { if (y >= t.ap && y <= t.yb + 6) m = Math.max(m, t.W * (y - t.ap) / (t.yb - t.ap)); }); return m; }
  function layout(N) {
    if (LAY[N]) return LAY[N];
    var rnd = rng(20261231 + N * 7), pts = [], r = clamp(.66 * Math.sqrt(78000 / N), 15, 42), tries, x, y, ok, j, hw;
    while (pts.length < N && r > 8.5) {
      pts = []; tries = 0;
      while (tries < 7000 && pts.length < N) {
        tries++; y = 104 + rnd() * 384; x = 200 + (rnd() * 2 - 1) * 190; hw = halfW(y) * .86 - 9;
        if (Math.abs(x - 200) > hw) continue;
        ok = true; for (j = 0; j < pts.length; j++) { if (Math.hypot(pts[j][0] - x, pts[j][1] - y) < r) { ok = false; break; } }
        if (ok) pts.push([x, y]);
      }
      if (pts.length < N) r *= .93;
    }
    pts.sort(function (a, b) { var ra = Math.round(a[1] / 24), rb = Math.round(b[1] / 24); return ra - rb || a[0] - b[0]; });
    return LAY[N] = { p: pts, s: clamp(r / 29, .6, 1.05) };
  }
    function present(x, y, w, h, a, b) {
    return '<g transform="translate(' + x + ' ' + y + ')"><rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + a + '"/><rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + (h * .28) + '" rx="2" fill="rgba(255,255,255,.25)"/>'
      + '<rect x="-2" y="' + (-h) + '" width="4" height="' + h + '" fill="' + b + '"/><rect x="' + (-w / 2) + '" y="' + (-h * .5 - 2) + '" width="' + w + '" height="4" fill="' + b + '"/>'
      + '<path d="M0 ' + (-h) + ' C' + (-w * .5) + ' ' + (-h - 9) + ' ' + (-w * .55) + ' ' + (-h - 1) + ' 0 ' + (-h) + ' C' + (w * .55) + ' ' + (-h - 1) + ' ' + (w * .5) + ' ' + (-h - 9) + ' 0 ' + (-h) + 'Z" fill="' + b + '" stroke="rgba(0,0,0,.2)" stroke-width=".6"/></g>';
  }
  function firework(x, y, d, cols) {
    var s = '<g class="nyt-fw" transform="translate(' + x + ' ' + y + ')"><g class="nyt-fwi" style="animation-delay:' + d + 's">', i, a;
    for (i = 0; i < 12; i++) { a = i * 30; s += '<line x1="6" x2="' + (i % 2 ? 18 : 26) + '" transform="rotate(' + a + ')" stroke="' + cols[i % cols.length] + '" stroke-width="2.4" stroke-linecap="round"/><circle cx="' + (i % 2 ? 24 : 34) + '" cy="0" r="1.8" transform="rotate(' + a + ')" fill="' + cols[(i + 1) % cols.length] + '"/>'; }
    return s + '</g></g>';
  }
  // Ветки растут от ствола к краям. Каждая лапа имеет свою тень, хвою и снежный край.
  function winterFir() {
    const random = rng(364);
    let fir = `<defs>
      <linearGradient id="wf-fir" x2=".28" y2="1">
        <stop stop-color="#032e3c"/><stop offset=".46" stop-color="#035343"/>
        <stop offset=".79" stop-color="#078554"/><stop offset="1" stop-color="#40ba79"/>
      </linearGradient>
      <linearGradient id="wf-cold" x2="0" y2="1">
        <stop stop-color="#06293a"/><stop offset=".68" stop-color="#01463c"/><stop offset="1" stop-color="#056b52"/>
      </linearGradient>
      <linearGradient id="wf-snow" x2="0" y2="1">
        <stop stop-color="white"/><stop offset=".55" stop-color="#d8f6ff"/><stop offset="1" stop-color="#7ebce8"/>
      </linearGradient>
      <radialGradient id="wf-lamp">
        <stop stop-color="#fffddd"/><stop offset=".2" stop-color="#ffdc68"/>
        <stop offset=".44" stop-color="#ffac29" stop-opacity=".55"/><stop offset="1" stop-color="#ff9220" stop-opacity="0"/>
      </radialGradient>
      <path id="wf-leaf" d="M0 -89 C-18 -59 -38 -28 -52 -20 Q-49 -14 -40 -15 Q-47 -4 -55 -2 Q-38 9 -20 2 Q-10 14 0 15 Q13 12 20 4 Q43 11 55 -5 Q46 -5 38 -16 Q49 -14 54 -21 Q26 -33 0 -89Z"/>
      <g id="wf-tip">
        <path d="M-54 -3 Q-45 0 -29 -9 Q-13 -16 0 -10 Q13 -16 28 -12 Q42 -9 55 -6 Q45 10 26 10 Q22 10 21 16 Q19 21 16 11 Q9 12 0 17 Q-9 16 -21 7 Q-43 12 -54 -3" fill="url(#wf-snow)"/>
        <path d="M-45 0 Q-28 -13 -14 -10 M-5 -7 Q10 -16 25 -10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
      </g>
    </defs>`;
    // Additional rows soften the outline between tiers.
    const rows = [[0,70,119,38],[1,89,160,68],[2,133,204,86],[3,158,248,112],
      [4,184,299,129],[5,240,344,147],[6,276,393,161],[7,330,443,181],[8,390,487,195]];
    for (const [i,ap,y,w] of rows.reverse()) {
      const n = Math.round(w / 49);
      fir += `<g class="nyt-tier hit">
        <path d="M200 ${ap-5} Q${200-w*.45} ${y-50} ${200-w} ${y-10} Q200 ${y+52} ${200+w} ${y-10} Q${200+w*.4} ${y-65} 200 ${ap-5}" fill="url(#wf-cold)"/>`;
      for (let j=n;j>=0;j--) {
        for (const dir of j ? [-1,1] : [1]) {
          const t = j / n, x = 200 + dir * (w - Math.min(42,w*.48)) * t;
          const yy = y + 8 - (12 + w*.09) * t*t + random()*5;
          const a = -dir * t * (i===0?16:31);
          const sx = Math.min(.98, w/86 + .1) * (1 - .16*t);
          const sy = (yy-ap)/84 + .09;
          fir += `<g transform="translate(${x.toFixed(1)} ${yy.toFixed(1)}) rotate(${a}) scale(${sx.toFixed(2)} ${sy.toFixed(2)})">
            <use href="#wf-leaf" y="6" fill="#002e49" opacity=".58"/>
            <use href="#wf-leaf" fill="url(#wf-fir)" stroke="#47eac1" stroke-opacity=".23"/>
            <path d="M0 -55 Q-6 -26 -25 -19 L-15 -19 L-25 -9 Q-8 -14 0 -25 Q13 -13 26 -11 L16 -21 L26 -20 Q6 -32 0 -55" fill="#006661" opacity=".48"/>
            <path d="M-33 -20 Q-25 -23 -16 -37 M34 -21 Q27 -23 23 -30 M-9 -6 L-3 -13" stroke="#92ffcb" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".5"/>
            ${(i%2===0 && (t>.4 || i===8)) || (j===n && i!==4) ? '<use href="#wf-tip"/>' : ''}
          </g>`;
        }
      }
      fir += '</g>';
    }
    return fir;
  }

  // Bottom to top. The lights are derived from confirmed decorations only.
  const strings=[[463,175],[405,152],[344,128],[275,109],[201,80],[132,43]];
  function renderLights(fraction){
    const g=$('nyt-lights'), level=Math.floor(fraction*strings.length);
    if(!g||g.childElementCount===level)return;
    while(g.childElementCount>level)g.lastElementChild.remove();
    const lamps=['#ffda67','#ff5968','#fff3bf','#81eeff'];
    for(let row=g.childElementCount;row<level;row++){
      const [y,w]=strings[row];
      let fir='';
      const d = row%2?1:-1, sag=10+w*.07;
      const path = `M${200-w} ${y-10*d} Q200 ${y+2*sag} ${200+w} ${y+10*d}`;
      fir += `<g class="fir-string"><path d="${path}" fill="none" stroke="#3d2430" opacity=".7" stroke-width="3"/><path d="${path}" stroke="#ffc96b" fill="none" stroke-width="1.5"/>`;
      const count = Math.ceil(w/12);
      for (let j=0;j<=count;j++) {
        const u=j/count*2-1;
        fir+=`<g transform="translate(${(200+w*u).toFixed(1)} ${(y+10*d*u+sag*(1-u*u)+2).toFixed(1)})">
          <g class="nyt-bulb" style="animation-delay:-${((row+j)%4)*.5}s">
            <circle r="17" fill="url(#wf-lamp)"/><circle r="4.4" fill="${lamps[(row+j)%4]}"/>
            <circle cx="-1" cy="-1" r="2" fill="#fff"/>
          </g></g>`;
      }
      g.insertAdjacentHTML('beforeend',fir+'</g>');
    }
  }
  function treeSVG() {
    var h = '<svg id="nyt-svg" viewBox="0 0 400 560" xmlns="http://www.w3.org/2000/svg">', i, j, t, k, r = rng(77), x, y;
    /* северное сияние */
    h += '<g class="nyt-aur"><path d="M12 188 C60 70 150 200 225 96 S352 70 388 150 C330 126 285 226 205 152 S60 214 12 188Z" fill="url(#nytg-aur1)"/></g>'
      + '<g class="nyt-aur a2"><path d="M6 250 C50 150 130 270 215 170 S350 150 394 230 C336 214 280 300 195 232 S50 292 6 250Z" fill="url(#nytg-aur2)"/></g>'
      + '<g class="nyt-aur a3"><path d="M30 112 C80 30 160 140 235 60 S350 34 380 96 C330 84 290 160 210 100 S76 150 30 112Z" fill="url(#nytg-aur3)"/></g>';
    /* колечки и огоньки */
    h += '<g class="nyt-ring"><circle cx="200" cy="300" r="258" fill="none" stroke="rgba(255,226,150,.38)" stroke-width="1.6" stroke-dasharray="2 12" stroke-linecap="round"/></g>';
    h += '<g class="nyt-ring r2"><circle cx="200" cy="300" r="226" fill="none" stroke="rgba(130,255,210,.3)" stroke-width="1.4" stroke-dasharray="10 16" stroke-linecap="round"/></g>';
    for (i = 0; i < 9; i++) h += '<g class="nyt-mote" style="animation-duration:' + (16 + i * 5) + 's;animation-delay:-' + (i * 3.7).toFixed(1) + 's"><circle cx="' + (200 + 190 + (i % 4) * 26) + '" cy="300" r="' + (1.6 + (i % 3) * .8) + '" fill="' + (i % 2 ? '#fff3b8' : '#a8ffe0') + '" opacity=".9"/></g>';
    /* падающая звезда */
    h += '<g class="nyt-shoot"><line x1="0" y1="0" x2="-46" y2="-20" stroke="url(#nytg-halo)" stroke-width="3" stroke-linecap="round"/><circle r="3" fill="#fff"/></g>';
    /* остров */
    h += '<g class="nyt-island hit"><g class="nyt-flame"><path d="M186 552 Q200 600 214 552 Z" fill="#7dd3ff" opacity=".85"/></g><g class="nyt-flame" style="animation-delay:-.09s"><path d="M193 552 Q200 582 207 552 Z" fill="#fff" opacity=".9"/></g>'
      + '<path d="M72 526 Q84 560 130 548 Q160 566 200 552 Q240 566 270 548 Q316 560 328 526 Z" fill="url(#nytg-rock)"/>'
      + '<path d="M96 540 L108 566 L120 542 Z M286 540 L296 562 L306 538 Z" fill="url(#nytg-crys)" opacity=".9"/>'
      + '<ellipse cx="200" cy="527" rx="131" ry="20" fill="url(#nytg-snow)"/><ellipse cx="200" cy="531" rx="128" ry="14" fill="#b9d9f5" opacity=".5"/>'
      + '<path d="M80 524 Q100 514 124 524 Q150 510 178 522" fill="none" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>'
      + '<circle cx="96" cy="529" r="4" fill="#fff"/><circle cx="318" cy="527" r="3.4" fill="#fff"/><circle cx="150" cy="535" r="3" fill="#fff"/><circle cx="262" cy="536" r="3.4" fill="#fff"/></g>';
    /* ёлка */
    h += '<g class="nyt-tiers"><rect class="hit" x="184" y="482" width="32" height="50" rx="5" fill="url(#nytg-trunk)"/>' + winterFir();
    h += '<g id="nyt-lights"></g><g id="nyt-slots" class="nyt-sl"></g>';
    /* звезда-макушка */
    h += '<g id="nyt-star" class="nyt-star-g hit" style="display:none" data-star="1"><circle cx="200" cy="46" r="56" fill="url(#nytg-halo)" id="nyt-shalo" opacity="0"/>'
      + '<g class="nyt-rays" id="nyt-rays" opacity="0">';
    for (i = 0; i < 14; i++) h += '<path d="M200 46 L' + (200 + Math.cos(i * Math.PI / 7) * (i % 2 ? 54 : 74)).toFixed(1) + ' ' + (46 + Math.sin(i * Math.PI / 7) * (i % 2 ? 54 : 74)).toFixed(1) + '" stroke="rgba(255,243,176,.75)" stroke-width="' + (i % 2 ? 2 : 3.4) + '" stroke-linecap="round"/>';
    h += '</g><path d="' + starPath(200, 46, 30, 13.5) + '" fill="url(#nytg-ghost)" stroke="#8fa3d6" stroke-width="3" stroke-linejoin="round" opacity=".65"/>'
      + '<clipPath id="nyt-sclip"><rect id="nyt-srect" x="160" y="70" width="80" height="60"/></clipPath>'
      + '<path d="' + starPath(200, 46, 30, 13.5) + '" fill="url(#nytg-star)" stroke="#ffb400" stroke-width="3" stroke-linejoin="round" clip-path="url(#nyt-sclip)"/>'
      + '<path d="M190 30 L196 22" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-linecap="round" id="nyt-shine" opacity="0"/></g>';
    h += '</g>';
    /* подарки, фонарь и друзья у ёлки (не качаются) */
    h += '<g class="nyt-front" style="display:none">'
      + '<g transform="translate(88 526)"><ellipse cx="0" cy="1" rx="14" ry="3" fill="rgba(0,30,80,.25)"/><circle cx="0" cy="-8" r="9" fill="url(#nytg-snow)"/><circle cx="0" cy="-22" r="6.4" fill="url(#nytg-snow)"/><rect x="-6" y="-31" width="12" height="2.4" rx="1" fill="#1f2937"/><rect x="-4" y="-37" width="8" height="6.4" rx="1" fill="#1f2937"/><rect x="-4" y="-34" width="8" height="1.8" fill="#e11d48"/><circle cx="-2.2" cy="-23" r=".9" fill="#1a1020"/><circle cx="2.2" cy="-23" r=".9" fill="#1a1020"/><path d="M0 -21.4 L5 -20.4 L0 -19.6Z" fill="#f97316"/><path d="M-5 -17 Q0 -14.4 5 -17 L5 -15 Q0 -12.4 -5 -15Z" fill="#e11d48"/><path d="M-8 -10 L-15 -15 M8 -10 L15 -15" stroke="#7a4a22" stroke-width="1.6" stroke-linecap="round"/></g>'
      + '<g transform="translate(118 528)"><path d="M0 0 V-24 a5 5 0 0 1 10 0" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/><path d="M0 0 V-24 a5 5 0 0 1 10 0" fill="none" stroke="#e11d48" stroke-width="4.4" stroke-dasharray="3 3"/></g>'
      + present(146, 532, 20, 16, '#3b82f6', '#ffd166') + present(168, 534, 14, 11, '#ec4899', '#fff') + present(232, 534, 16, 12, '#a855f7', '#fde68a') + present(256, 531, 24, 19, '#ef4444', '#ffe08a') + present(282, 535, 12, 9, '#22c55e', '#fff')
      + '<g transform="translate(318 530)"><rect x="-2" y="-52" width="4" height="52" rx="1.6" fill="#334155"/><rect x="-6" y="-4" width="12" height="4" rx="1.6" fill="#334155"/><path d="M-7 -58 L7 -58 L5 -50 L-5 -50Z" fill="#475569"/><circle class="nyt-lamp" cx="0" cy="-64" r="16" fill="url(#nytg-core)"/><rect x="-5" y="-64" width="10" height="12" rx="2.6" fill="#fde68a"/><path d="M-6 -64 L0 -70 L6 -64Z" fill="#334155"/></g>'
      + '</g>';
    /* салют, когда ёлочка наряжена */
    h += firework(40, 120, 0, ['#ffd23a', '#ff7ad1', '#fff']) + firework(360, 150, 1.1, ['#7dffc6', '#6ec8ff', '#fff']) + firework(30, 330, 2.2, ['#ff7ad1', '#ffd23a', '#fff']) + firework(372, 350, .6, ['#ffd23a', '#a78bfa', '#fff']) + firework(200, 4, 1.7, ['#7dffc6', '#ffd23a', '#fff']);
    /* снег и искры */
    for (i = 0; i < 28; i++) h += '<circle class="nyt-sn" cx="' + (r() * 400).toFixed(0) + '" cy="0" r="' + (1 + r() * 2.2).toFixed(1) + '" fill="#fff" style="--sx:' + ((r() - .5) * 60).toFixed(0) + 'px;animation-duration:' + (7 + r() * 8).toFixed(1) + 's;animation-delay:-' + (r() * 14).toFixed(1) + 's"/>';
    for (i = 0; i < 14; i++) h += '<g transform="translate(' + (10 + r() * 380).toFixed(0) + ' ' + (10 + r() * 520).toFixed(0) + ')"><path class="nyt-sp" style="animation-delay:-' + (r() * 3).toFixed(2) + 's;animation-duration:' + (2.4 + r() * 2).toFixed(1) + 's" d="' + sparkPath(.5 + r() * .7) + '" fill="' + (i % 3 ? '#fff6c8' : '#bafff0') + '"/></g>';
    return h + '</svg>';
  }

  /* ---------- монтирование дерева на карту ---------- */
  CSS += '\n.nyt-fl{position:fixed;z-index:140;pointer-events:none;font-size:20px;transform:translate(-50%,-50%);animation:nytFl 1.1s ease-out forwards}@keyframes nytFl{0%{opacity:1;transform:translate(-50%,-50%) scale(.5)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.3)}}'
    + '\n.nyt-trl{position:fixed;z-index:3;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:radial-gradient(circle,#fff,rgba(255,226,150,.8) 40%,transparent 70%);animation:nytTrl .95s ease-out forwards}@keyframes nytTrl{to{opacity:0;transform:scale(.2) translate(var(--dx),var(--dy))}}'
    + '\n.nyt-ring2{position:fixed;z-index:3;pointer-events:none;border-radius:50%;border:4px solid #ffe9a8;box-shadow:0 0 30px #ffe9a8;transform:translate(-50%,-50%);animation:nytRg 1.3s ease-out forwards}@keyframes nytRg{from{width:20px;height:20px;opacity:1}to{width:560px;height:560px;opacity:0}}';
  var L = null, el = {};
  function VWc() { try { return VW(); } catch (e) { return innerWidth; } }
  function VHc() { try { return VH(); } catch (e) { return innerHeight; } }
  function treePos() {
    var c = cfg(), x = +(c.px ?? 1500), y = +(c.py ?? 1000);
    if (c.pauto !== false) {
      try {
        if (typeof mapLimits !== 'undefined' && mapLimits.enabled) return { x: mapLimits.x / 2, y: mapLimits.y / 2 };
        var ps = typeof planetsCache !== 'undefined' ? planetsCache : [];
        if (ps.length) {
          if(S.planets===ps && performance.now()<S.centerUntil)return S.mapCenter;
          S.planets=ps; S.centerUntil=performance.now()+800;
          var a = 1e9, b = -1e9, d = 1e9, e = -1e9; ps.forEach(function (p) { a = Math.min(a, +p.x_pos); b = Math.max(b, +p.x_pos); d = Math.min(d, +p.y_pos); e = Math.max(e, +p.y_pos); }); return S.mapCenter={ x: (a + b) / 2, y: (d + e) / 2 }; }
      } catch (er) {}
    }
    return { x: x, y: y };
  }
  function treeK() {
    // Keep the top star below the site header and leave room for the toy tray.
    const phone=innerWidth<=600 && innerHeight>500;
    const reserve=S.dec ? (phone?284:246) : (phone?328:216);
    const fit=Math.min((innerWidth-24)/410,(innerHeight-reserve)/570);
    return Math.max(.18,Math.min(fit/CZ,S.dec?1.26/CZ:1));
  }
  function goTree() {
    const p=treePos();
    cam.x=VWc()/2-p.x;
    const phone=innerWidth<=600 && innerHeight>500;
    const offset=S.dec ? (phone?30:50) : (phone?24:14);
    cam.y=VHc()/2-p.y-offset/CZ;
    try { clampCam(); updateAllPos(); } catch (_) {}
  }
  function portal() {
    el.portal?.remove();
    const gate=document.createElement('div');
    gate.className='wf-portal';gate.setAttribute('aria-hidden','true');
    gate.innerHTML='<i></i><i></i><i></i>'+Array.from({length:36},(_,i)=>
      '<b style="--spin:'+i*10+'deg;--delay:'+(i%7)*.084+'s;--dist:'+(32+i%5*11)+'vmin"></b>').join('');
    document.body.appendChild(gate);
    el.portal=gate;
    setTimeout(()=>gate.remove(),3400);
  }
  function landing(x,y) {
    const wave=document.createElement('div');
    wave.className='wf-wave';
    wave.style.left=x+'px';wave.style.top=y+'px';
    document.body.appendChild(wave);
    setTimeout(()=>wave.remove(),1300);
    ring(x,y);burst(x,y,['✦','✧','❄'],28);SND.chime();SND.tap(1);
  }
  function arrive() {
    if(!S.mounted || S.dep) return;
    if(S.dec) endDeco();
    closeSheet(); goTree();
    setMenu(false);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    portal(); el.n.classList.add('flying');
    S.arr={t0:performance.now(),dur:3100};
    SND.riser(2.65);
  }
  function shouldShow() { var ph = phase(); return !!(S.st && (ph === 'active' || ph === 'ended')); }

  function mount() {
    if (S.mounted) return; injectCSS();
    if (!$('nyt-defs')) { var d = document.createElement('div'); d.innerHTML = defsHTML(); document.body.appendChild(d.firstChild); }
    L = document.createElement('div'); L.id = 'nyt-layer'; L.className = 'on';
    L.innerHTML = '<div class="nyt" id="nyt" role="button" tabindex="0" aria-label="Меню новогодней ёлки" aria-controls="nyt-dock" aria-expanded="false"><div class="nyt-float" id="nyt-float"><div class="nyt-aura"></div><div class="nyt-pop" id="nyt-pop">' + treeSVG() + '</div></div></div>';
    var eyes = $('rift-eyes'); if (eyes && eyes.parentNode) eyes.parentNode.insertBefore(L, eyes); else document.body.appendChild(L);
    el.n = $('nyt');
    el.n.addEventListener('pointerdown', onDown);
    el.n.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){
        e.preventDefault();
        if(!e.repeat&&!S.dec&&!S.arr&&!S.dep){
          setMenu(!S.menu);
          if(S.menu)requestAnimationFrame(()=>el.dock?.querySelector('button')?.focus({preventScroll:true}));
        }
      }
    });
    el.n.addEventListener('click',e=>{
      if(e.detail===0 && !S.dec&&!S.arr&&!S.dep)setMenu(!S.menu);
    });
    document.addEventListener('pointerdown',outsideTree,true);
    el.dock=document.createElement('div');
    el.dock.id='nyt-dock';
    el.dock.hidden=true;
    document.body.appendChild(el.dock);
    S.controlKey=''; S.dockSig=''; S.menu=false;
    S.mounted = true; S.sig = ''; renderAll();
    if (!S.raf) S.raf = requestAnimationFrame(loop);
  }
  function unmount() {
    el.dock?.remove(); el.portal?.remove();
    document.removeEventListener('pointerdown',outsideTree,true);
    window.removeEventListener('pointermove',onMove);
    window.removeEventListener('pointerup',onUp);
    window.removeEventListener('pointercancel',onUp);
    $('nyt-hud')?.classList.remove('at-tree');
    S.pd=null; S.arr=null; S.menu=false; S.mounted=false; S.dec=false;
    S.pend=null; S.prevToys=null;
    $('nyt-tray')?.classList.remove('on');
    L?.remove(); L=null; el={}; LT.on=false; LT.key=''; LT.cv=null; LT.seq++; LT.busy=0;
  }

  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function trail(x, y, up) { if (!L) return; var s = document.createElement('i'); s.className = 'nyt-trl'; s.style.left = (x + (Math.random() - .5) * 40) + 'px'; s.style.top = (y + (Math.random() - .5) * 40) + 'px'; s.style.setProperty('--dx', ((Math.random() - .5) * 60) + 'px'); s.style.setProperty('--dy', ((up ? 60 : -60) + Math.random() * 30) + 'px'); document.body.appendChild(s); setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1000); }
  function ring(x, y) { var r = document.createElement('i'); r.className = 'nyt-ring2'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 1400); }
  function burst(x, y, list, n) { for (var i = 0; i < (n || 10); i++) { var s = document.createElement('i'); s.className = 'nyt-fl'; s.textContent = pick(list || ['✨', '⭐', '💚', '🎄']); s.style.left = x + 'px'; s.style.top = y + 'px'; var a = Math.random() * 6.28, d = 50 + Math.random() * 110; s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d - 30 + 'px'); document.body.appendChild(s); (function (q) { setTimeout(function () { if (q.parentNode) q.parentNode.removeChild(q); }, 1200); })(s); } }
  function center() { var r = el.n && el.n.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height * .55 } : { x: innerWidth / 2, y: innerHeight / 2 }; }

  /* ---------- лёгкая ёлка ----------
     Живой SVG — это 1700 элементов и до 170 отдельных анимаций, из-за него космос лагал на телефонах.
     Пока ёлку не наряжают, показываем готовую картинку, а огоньки, звезду, снег и салют рисует один холст. */
  const LT={on:false,key:'',busy:0,cv:null,ax:null,g:null,at:null,k:1,t:0,seq:0};
  const LX=-40,LY=-50,LW=480,LH=640,LAMP=['#ffda67','#ff5968','#fff3bf','#81eeff'];
  const liteRnd=(()=>{const q=rng(77);const sn=[],sp=[];for(let i=0;i<28;i++)sn.push({x:q()*400,r:1+q()*2.2,sx:(q()-.5)*60,d:7+q()*8,o:q()*14});for(let i=0;i<14;i++)sp.push({x:10+q()*380,y:10+q()*520,o:q()*3,d:2.4+q()*2,s:.5+q()*.7,c:i%3?0:1});return{sn,sp};})();
  const FWK=[[40,120,0,['#ffd23a','#ff7ad1','#fff']],[360,150,1.1,['#7dffc6','#6ec8ff','#fff']],[30,330,2.2,['#ff7ad1','#ffd23a','#fff']],[372,350,.6,['#ffd23a','#a78bfa','#fff']],[200,4,1.7,['#7dffc6','#ffd23a','#fff']]];
  function liteWant(){return !!(S.mounted&&S.st&&!S.dec&&!S.pend&&!S.td&&window.Path2D);}
  const svgImg=str=>new Promise((ok,no)=>{const u=URL.createObjectURL(new Blob([str],{type:'image/svg+xml'})),i=new Image();i.onload=()=>{ok(i);setTimeout(()=>URL.revokeObjectURL(u),2000);};i.onerror=()=>{URL.revokeObjectURL(u);no(new Error('svg'));};i.src=u;});
  function liteOff(){if(!LT.on)return;LT.on=false;LT.key='';el.n?.classList.remove('lite');}
  async function liteBuild(key,k,swing){
    const seq=++LT.seq;LT.busy=1;
    try{
      const svg=$('nyt-svg'),defs=$('nyt-defs');if(!svg||!defs)return;
      const c=svg.cloneNode(true);c.querySelectorAll('.nyt-sn,.nyt-fw,.nyt-sp,.nyt-aur,.nyt-ring,.nyt-mote,.nyt-shoot,.nyt-flame,#nyt-rays,#nyt-star'+(swing?',.nyt-toy':'')).forEach(e=>e.remove());
      c.removeAttribute('id');c.setAttribute('viewBox',LX+' '+LY+' '+LW+' '+LH);c.setAttribute('width',Math.round(LW*k));c.setAttribute('height',Math.round(LH*k));
      const D=defs.querySelector('defs').outerHTML,head='<svg xmlns="http://www.w3.org/2000/svg" ';
      c.insertAdjacentHTML('afterbegin',D);
      const base=await svgImg(new XMLSerializer().serializeToString(c));
      /* лист спрайтов: звезда, лучи, игрушки, салюты */
      const lay=layout(slotsN()),des=swing?[...new Set((S.st.toys||[]).map(t=>t.d))]:[],cell=56*lay.s,cols=8,W=8*56,rows=Math.ceil(des.length/cols),star=$('nyt-star').cloneNode(true),rays=star.querySelector('#nyt-rays');
      rays.remove();rays.setAttribute('opacity','1');star.style.display='';star.removeAttribute('class');const first=star.querySelector(':scope>path');if(first){first.setAttribute('fill','#273870');first.setAttribute('stroke','#ffed9c');first.setAttribute('opacity','.94');}
      let a='<g transform="translate(-120 34)">'+new XMLSerializer().serializeToString(star)+'</g><g transform="translate(40 34)">'+new XMLSerializer().serializeToString(rays)+'</g>';
      FWK.forEach((f,i)=>{a+='<g transform="translate('+(40+i*80)+' 200)">'+firework(0,0,0,f[3]).replace(/class="[^"]*"/g,'')+'</g>';});
      des.forEach((d,i)=>{a+='<g transform="translate('+((i%cols+.5)*56)+' '+(240+(Math.floor(i/cols)+.5)*56)+')">'+toyG(d)+'</g>';});
      const H=240+rows*56,ak=Math.max(k,.5);
      const atlas=await svgImg(head+'width="'+Math.round(W*ak)+'" height="'+Math.round(H*ak)+'" viewBox="0 0 '+W+' '+H+'">'+D+a+'</svg>');
      if(seq!==LT.seq||!S.mounted||!liteWant())return;
      const pop=$('nyt-pop');
      if(!LT.cv||!LT.cv.isConnected){
        const mk=cls=>{const e=document.createElement('canvas');e.className=cls;pop.appendChild(e);return e;};
        LT.cv=mk('nyt-lt');LT.ax=mk('nyt-lt');const h=document.createElement('i');h.className='nyt-lhit hit';pop.appendChild(h);
      }
      LT.cv.width=Math.round(LW*k);LT.cv.height=Math.round(LH*k);LT.cv.getContext('2d').drawImage(base,0,0,LT.cv.width,LT.cv.height);
      const at=document.createElement('canvas');at.width=Math.round(W*ak);at.height=Math.round(H*ak);at.getContext('2d').drawImage(atlas,0,0,at.width,at.height);
      const fk=Math.min(k,S.lq==='high'?1.8:1.25);LT.ax.width=Math.round(LW*fk);LT.ax.height=Math.round(LH*fk);LT.g=LT.ax.getContext('2d');
      const glow=document.createElement('canvas');glow.width=glow.height=48;const gg=glow.getContext('2d'),gr=gg.createRadialGradient(24,24,0,24,24,24);gr.addColorStop(0,'rgba(255,246,205,.95)');gr.addColorStop(.3,'rgba(255,200,90,.55)');gr.addColorStop(1,'rgba(255,150,40,0)');gg.fillStyle=gr;gg.fillRect(0,0,48,48);
      const lamps=[...$('nyt-lights').querySelectorAll('.fir-string>g')].map((e,i)=>{const m=/translate\(([-\d.]+) ([-\d.]+)\)/.exec(e.getAttribute('transform'))||[0,0,0];return{x:+m[1],y:+m[2],o:(parseFloat(e.firstElementChild.style.animationDelay)||0)};});
      Object.assign(LT,{k,fk,at,ak,glow,lamps,swing,key,des,toys:swing?(S.st.toys||[]).map(t=>({p:lay.p[t.s],i:des.indexOf(t.d),o:(t.s*.37)%4.4,d:3.6+(t.s%5)*.5})).filter(t=>t.p):[],ls:lay.s,on:true,t:0});
      el.n.classList.add('lite');
    }catch(e){LT.fail=(LT.fail||0)+1;}finally{if(seq===LT.seq)LT.busy=0;}
  }
  const sprk=[0,1].map(()=>null);
  function liteDraw(tm){
    const g=LT.g,f=LT.fk,t=tm/1000,full=!!S.st.full,at=LT.at,ak=LT.ak;if(!g)return;
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,LT.ax.width,LT.ax.height);const base=()=>g.setTransform(f,0,0,f,-LX*f,-LY*f);base();
    const spr=(sx,sy,w,h,x,y,rot,sc,al)=>{const c=Math.cos(rot)*sc*f,n=Math.sin(rot)*sc*f;g.globalAlpha=al;g.setTransform(c,n,-n,c,(x-LX)*f,(y-LY)*f);g.drawImage(at,sx*ak,sy*ak,w*ak,h*ak,-w/2,-h/2,w,h);};
    if(LT.swing)for(const q of LT.toys){const a=-Math.cos((t+q.o)/q.d*Math.PI*2)*.087,s=LT.ls,py=-17*s;/* качается вокруг петельки */const x=q.p[0]-Math.sin(a)*(-py)*-1*0+Math.sin(a)*(py),y=q.p[1]+py-Math.cos(a)*py;spr((q.i%8)*56,240+Math.floor(q.i/8)*56,56,56,x,y,a,s,1);}
    base();
    g.globalCompositeOperation='lighter';const per=full?.9:2.4;
    for(const l of LT.lamps){const u=.5-.5*Math.cos((t-l.o)/per*Math.PI*2);if(u<.12)continue;const w=22+u*14;g.globalAlpha=u*.62;g.drawImage(LT.glow,l.x-w/2,l.y-w/2,w,w);}
    g.globalCompositeOperation='source-over';
    if($('nyt-star')?.style.display!=='none'){const u=full?.5-.5*Math.cos(t/2.4*Math.PI*2):0,sc=1+.12*u;const ra=$('nyt-rays');if(ra&&ra.getAttribute('opacity')==='1')spr(160,0,160,160,200,46,t/(full?7:22)*Math.PI*2,sc,1);spr(0,0,160,160,200,46,u*.07,sc,1);}
    if(full)for(let i=0;i<5;i++){const w=FWK[i],u=((t-w[2])/3%1+1)%1;let sc,al;if(u<.7){sc=.1+.9*(1-Math.pow(1-u/.7,2));al=Math.min(1,u/.12);}else{const v=(u-.7)/.3;sc=1+.25*v;al=1-v;}spr(i*80,160,80,80,w[0],w[1],0,sc,al);}
    base();g.fillStyle='#fff';
    for(const n of liteRnd.sn){const u=((t+n.o)/n.d)%1;g.globalAlpha=u<.1?u*9.5:.95-(u-.1)*.89;g.beginPath();g.arc(n.x+n.sx*u,-30+630*u,n.r,0,7);g.fill();}
    if(full)for(const n of liteRnd.sp){const u=.5-.5*Math.cos((t+n.o)/n.d*Math.PI*2);if(u<.05)continue;const z=n.s*(.3+.7*u)*7;g.globalAlpha=u;g.fillStyle=n.c?'#bafff0':'#fff6c8';g.beginPath();g.moveTo(n.x,n.y-z);g.quadraticCurveTo(n.x,n.y,n.x+z,n.y);g.quadraticCurveTo(n.x,n.y,n.x,n.y+z);g.quadraticCurveTo(n.x,n.y,n.x-z,n.y);g.quadraticCurveTo(n.x,n.y,n.x,n.y-z);g.fill();}
    g.globalAlpha=1;
  }
  function liteTick(tm){
    if(!liteWant()||(LT.fail||0)>2){liteOff();return;}
    const R=document.documentElement,q=R.dataset.quality;
    if(tm-(LT.chk||0)>400&&!LT.busy){LT.chk=tm;
      const want=clamp(treeK()*CZ*Math.min(2.2,devicePixelRatio||1),.35,2.2),k=LT.on&&want<LT.k*1.2&&want>LT.k*.62?LT.k:Math.round(want*20)/20,swing=q==='high';S.lq=q;
      const key=[JSON.stringify(S.st.toys||[]).length,(S.st.toys||[]).map(t=>t.s+t.d).join(),k,swing,!!S.st.full,S.st.fund,q].join('|');
      if(key!==LT.key)liteBuild(key,k,swing);
    }
    if(!LT.on||el.n.style.display==='none'||document.hidden||R.classList.contains('rf-paused')||R.classList.contains('rf-covered'))return;
    if(q==='eco'){if(LT.eco!==LT.key){LT.eco=LT.key;liteDraw(tm);}return;}LT.eco='';
    if(!(q==='high'&&R.hasAttribute('data-ultra'))&&tm-LT.t<24)return;LT.t=tm;liteDraw(tm);
  }
  /* куда ткнули на готовой картинке: игрушка или звезда */
  function liteHit(x,y){const r=el.n.getBoundingClientRect(),u=(x-r.left)/r.width*400,v=(y-r.top)/r.height*560;if(Math.hypot(u-200,v-46)<38)return{star:1};
    const lay=layout(slotsN());let b=null,m=18*lay.s+4;for(const t of S.st.toys||[]){const p=lay.p[t.s];if(!p)continue;const d=Math.hypot(p[0]-u,p[1]-v);if(d<m){m=d;b=t;}}return b?{slot:b.s}:{};}

  function loop(t) {
    S.raf = 0; if (!S.mounted || !el.n) return;
    try{liteTick(t);}catch(e){LT.fail=(LT.fail||0)+1;}
    const nap=window.BEAT?f=>BEAT.next(f):requestAnimationFrame;
    if(!S.arr && !S.dep && (B || document.documentElement.classList.contains('rf-covered'))){
      S.raf=nap(loop);return;
    }
    // At rest the tree has no animated pose or gaze to recalculate.
    const last=el.frame;
    if(!S.arr&&!S.dep&&last&&last.st===S.st&&last.cx===cam.x&&last.cy===cam.y&&
       last.zoom===CZ&&last.dec===S.dec&&last.menu===S.menu&&t-last.time<800){
      S.raf=document.documentElement.hasAttribute('data-ultra')?requestAnimationFrame(loop):nap(loop);return;
    }
    el.frame=S.arr||S.dep?null:{time:t,st:S.st,cx:cam.x,cy:cam.y,zoom:CZ,dec:S.dec,menu:S.menu};
    var p = treePos(), k = treeK(), sx = p.x + cam.x, sy = p.y + cam.y, rot = 0, ox = 0, oy = 0, vis = shouldShow() || !!S.dep;
    var tm = performance.now();
    // The flight starts above the visible map, banks over the landing point and settles.
    if(S.arr) {
      const u=clamp((tm-S.arr.t0)/S.arr.dur,0,1);
      const h=VHc(),w=VWc();
      if(u>=1) {
        S.arr=null; el.n.classList.remove('flying');
        const x=sx*CZ, y=sy*CZ;
        landing(x,y);

      } else {
        const f=1-Math.pow(1-u,2.4);
        const swing=Math.sin(u*Math.PI*2);
        ox=w*(-.58*(1-f)+.22*swing*Math.sin(u*Math.PI));
        oy=h*(-.66*(1-f)+.17*Math.sin(2.7*Math.PI*u)*Math.sin(Math.PI*u));
        rot=-40*(1-f)+swing*17;
        k*=.12+.88*back(u);
        if(el.portal)el.portal.style.transform='translate3d('+sx*CZ+'px,'+sy*CZ+'px,0)';
        if(tm-(S.arr.lt||0)>28) {
          S.arr.lt=tm;
          const a=rot*Math.PI/180;
          trail((sx+ox-Math.sin(a)*k*249)*CZ,(sy+oy+Math.cos(a)*k*249)*CZ,false);
        }
      }
    }
    if (S.dep) {
      var d0 = tm - S.dep.t0, lift = (d0 - S.dep.wait) / S.dep.dur;
      if (d0 < S.dep.wait) { if (tm - (S.dep.lt || 0) > 160) { S.dep.lt = tm; var c2 = center(); burst(c2.x + (Math.random() - .5) * 200, c2.y - 120 + Math.random() * 160, ['✨', '⭐', '💫'], 2); } oy = Math.sin(d0 / 60) * 1.5; }
      else if (lift < 1) { var e3 = lift * lift * lift; oy = -e3 * VHc() * 1.4 + Math.sin(d0 / 40) * (1 - lift) * 2; ox = e3 * VWc() * .25; k *= 1 - e3 * .55; rot = e3 * 14; if (tm - (S.dep.lt || 0) > 38) { S.dep.lt = tm; var c3 = center(); trail(c3.x, c3.y + 150, true); } }
      else { S.dep = null; unmount(); renderHud(); return; }
    }
    const x=(sx+ox)*CZ, y=(sy+oy)*CZ;
    const outside=x<0||y<0||x>innerWidth||y>innerHeight;
    const hideDock=!S.menu||S.dec||S.arr||S.dep||!vis||outside;
    if(outside!==el.outside){
      el.outside=outside;
      $('nyt-hud')?.classList.toggle('at-tree',!outside);
    }
    const dockSig=hideDock?'нет':[x,y,k,CZ].join('|');
    if (dockSig!==S.dockSig) {
      S.dockSig=dockSig;
      if(el.dock.hidden!==!!hideDock)el.dock.hidden=!!hideDock;
      if(!hideDock)el.dock.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y+266*k*CZ)+'px,0) translateX(-50%)';
    }

    var sig = sx + '|' + sy + '|' + k + '|' + ox + '|' + oy + '|' + rot + '|' + vis;
    if (sig !== S.sig) {
      S.sig = sig;
      var off = sx + ox < -330 * k || sx + ox > VWc() + 330 * k || sy + oy < -360 * k || sy + oy > VHc() + 360 * k;
      el.n.style.display = (!vis || off) ? 'none' : '';
      el.n.style.transform = 'translate3d(' + (sx + ox).toFixed(1) + 'px,' + (sy + oy).toFixed(1) + 'px,0) rotate(' + rot.toFixed(1) + 'deg) scale(' + k.toFixed(3) + ')';
    }
    S.raf = requestAnimationFrame(loop);
  }

  /* Меню на карте */
  function setMenu(show){
    if(!el.n)return;
    S.menu=!!show; el.frame=null;
    el.n.setAttribute('aria-expanded',String(S.menu));
    if(!show){el.dock.hidden=true;S.dockSig='';return;}
    pollTree(true);
    // Recentre only when the menu would fall outside the screen.
    const r=el.n.getBoundingClientRect(), x=r.left+r.width/2;
    const pad=Math.min(innerWidth/2,innerWidth<=600?160:218);
    if(x<pad||x>innerWidth-pad||r.bottom+70>innerHeight||r.bottom<90)goTree();
    paintDock();
  }
  function outsideTree(e){
    if(!S.menu || S.dec || S.open || B || S.certId)return;
    if(!e.target.closest('#nyt,#nyt-dock,#nyt-tray,#nyt-sheet,#nyt-box,#nyt-hud'))setMenu(false);
  }

  /* касания: перетаскивание карты и нажатия */
  function onDown(e) {
    if(S.arr||S.dep||S.pd||e.button>0)return;
    var tg = e.target; if (!tg || !tg.closest || !tg.closest('.hit')) return;
    S.pd = { id:e.pointerId, x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false, tg: tg };
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  }
  function onMove(e) {
    var p = S.pd; if (!p||p.id!==e.pointerId) return; var dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) > 8) p.moved = true;
    if (p.moved) { if(S.menu&&!S.dec)setMenu(false); cam.x = p.cx + dx / CZ; cam.y = p.cy + dy / CZ; try { clampCam(); } catch (er) {} try { updateAllPos(); } catch (er) {} }
  }
  function onUp(e) {
    if(S.pd && e.pointerId!==S.pd.id)return;
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    var p = S.pd; S.pd = null; if (!p || p.moved || (e && e.type === 'pointercancel')) return;
    if(!S.mounted||S.arr||S.dep||S.busy)return;
    const slot=p.tg.closest('[data-slot]');
    if(!S.dec&&!S.menu){setMenu(true);return;}
    if(LT.on){const h=liteHit(p.x,p.y);if(h.slot!=null)return tapSlot(h.slot,true);if(h.star)return openSheet('star');setMenu(false);return;}
    if(slot)return tapSlot(+slot.dataset.slot,slot.hasAttribute('data-own'));
    if(S.dec)return;
    if(p.tg.closest('[data-star]'))return openSheet('star');
    setMenu(false);
  }
  function tapSlot(i, own) {
    if (S.busy || S.dep || S.arr) return;
    if (own) {
      var t = ((S.st && S.st.toys) || []).filter(function (x) { return x.s === i; })[0];
      if (t) { toast('🎄 ' + (TOYS[t.d] ? TOYS[t.d][0] : 'Игрушка') + ' — повесил(а) ' + t.n); SND.pop(); }
      return;
    }
    if (phase() !== 'active') return toast('Наряжать ёлочку уже нельзя');
    if (S.dec) return setPend(i, S.design);
    startDeco(i);
  }

  /* картинка ёлочки по данным сервера */
  function toyG(d) { return '<g transform="translate(0 3)">' + (TOYS[d] || TOYS.ball_red)[1]() + '</g>'; }
  function renderToys() {
    var g = $('nyt-slots'); if (!g || !S.st) return;
    const key=JSON.stringify([slotsN(),S.st.toys,S.dec,S.pend]);
    if(el.toyKey===key)return;
    el.toyKey=key;
    var N = slotsN(), lay = layout(N), toys = {}, i, h = '', p, t, tr, first = S.prevToys == null, nw = {}, pd = S.pend;
    (S.st.toys || []).forEach(function (x) { toys[x.s] = x; });
    for (i = 0; i < N; i++) {
      p = lay.p[i]; if (!p) continue; t = toys[i]; tr = 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ') scale(' + lay.s.toFixed(2) + ')';
      var sw = 'animation-delay:-' + ((i * .37) % 4.4).toFixed(2) + 's;animation-duration:' + (3.6 + (i % 5) * .5).toFixed(1) + 's';
      if (t) {
        nw[i] = 1;
        h += '<g class="hit" data-slot="' + i + '" data-own="1" transform="' + tr + '"><g class="nyt-toy' + (!first && !S.prevToys[i] ? ' new' : '') + '"><g class="nyt-sw" style="' + sw + '">' + toyG(t.d) + '</g></g></g>';
      } else if (pd && pd.slot === i) {
        h += '<g class="hit cand" data-slot="' + i + '" transform="' + tr + '"><circle r="20" fill="rgba(0,0,0,0)"/><circle class="nyt-cring" r="19"/><g class="nyt-toy pend"><g class="nyt-sw" style="' + sw + '">' + toyG(pd.design) + '</g></g></g>';
      } else if(S.dec) {
        h += '<g class="hit nyt-fs on" data-slot="' + i + '" transform="' + tr + '"><circle r="17" fill="rgba(0,0,0,0)"/><circle class="nyt-cring" r="17"/><circle class="nyt-ghost" r="8.5" fill="rgba(255,226,140,.2)" stroke="#ffe29a" stroke-width="1.7" stroke-dasharray="3 3" style="animation-delay:-' + ((i * .53) % 2.6).toFixed(2) + 's"/><path d="M-3 0H3M0 -3V3" stroke="#ffe29a" stroke-width="1.7" stroke-linecap="round"/></g>';
      }
    }
    const progress=Math.min(1,Object.keys(nw).length/N);
    renderLights(progress);
    el.n.querySelector('.nyt-front').style.display=progress===1?'':'none';
    g.innerHTML = h; S.prevToys = nw;
  }
  function renderStar() {
    var r = $('nyt-srect'); if (!r || !S.st) return;
    var goal = +cfg().star_goal || 1, p = clamp((S.st.fund || 0) / goal, 0, 1), sg = $('nyt-star'), ha = $('nyt-shalo'), ra = $('nyt-rays');
    sg.style.display=p>0?'':'none';
    r.setAttribute('y', (72 - 58 * p).toFixed(1)); r.setAttribute('height', '60');
    if (ha) ha.setAttribute('opacity', (p * .85).toFixed(2));
    if (ra) ra.setAttribute('opacity',p>=1?'1':'0');
    if (sg) { sg.classList.toggle('full', p >= 1); if (S.lastFund != null && S.st.fund > S.lastFund) { sg.classList.remove('pulse'); void sg.getBoundingClientRect(); sg.classList.add('pulse'); } }
    S.lastFund = S.st.fund;
  }
  function renderAll() {
    if (!S.mounted || !S.st) return; renderToys(); renderStar();
    if (el.n) { el.n.classList.toggle('full', !!S.st.full); el.n.classList.toggle('deco', !!S.dec); }
  }
  function celebrate() {
    var c = center(); ring(c.x, c.y); burst(c.x, c.y, ['🎉', '✨', '⭐', '🎄', '💛', '🎁'], 30); SND.fanfare(true); setTimeout(function () { SND.sparkle(); burst(c.x, c.y - 120, ['🎆', '✨', '🎇'], 14); }, 700);
  }
  /* ---------- наряжаем руками: лоток с игрушками, перетаскивание, повесить ---------- */
  function whyNot(preview=false) {
    var c = cfg(), st = S.st, m = me(), N = slotsN(), price = +c.toy_price || 0, lim = +c.toy_limit || 0, free = st ? N - st.toy_n : 0;
    if (phase() !== 'active') return 'Наряжать ёлочку уже нельзя';
    if (free <= 0) return 'Все места заняты';
    if (m && lim && m.my_toys >= lim) return 'Ты повесил максимум игрушек (' + lim + ')';
    if (!preview && !isTest() && m && (+(m.bal && m.bal.cur) || 0) < price) return 'Нужно ещё '+fmt(price-(+m.bal?.cur||0))+' '+cs();
    return '';
  }
  function ensureTray() {
    if ($('nyt-tray')) return; injectCSS();
    var d = document.createElement('div'); d.id = 'nyt-tray';
    d.innerHTML = '<div class="tr-bar" id="tr-bar"></div><div class="tr-list" id="tr-list"></div>';
    document.body.appendChild(d);
    var l = $('tr-list'), s = '';
    TOY_KEYS.forEach(function (k) { s += '<button type="button" class="tr-it" data-k="' + k + '" title="' + esc(TOYS[k][0]) + '" onpointerdown="NYT.trDown(event,\'' + k + '\')" oncontextmenu="return false">' + toyIcon(k) + '</button>'; });
    l.innerHTML = s;
  }
  function renderTray() {
    var t = $('nyt-tray'); if (!t) return; t.classList.toggle('on', !!S.dec);
    var b = $('tr-bar'), pd = S.pend, price = +cfg().toy_price || 0, w = whyNot(), m = me();
    if (pd) b.innerHTML = '<span class="tr-ico">' + toyIcon(pd.design) + '</span><div class="tr-tx"><b>' + esc(TOYS[pd.design][0]) + '</b><small>место №' + (pd.slot + 1) + (w ? ' · ' + esc(w) : '') + '</small></div>'
      + '<button class="nyt-btn gold sm" ' + (w || S.busy ? 'disabled' : 'onclick="NYT.hang()"') + '>' + (S.busy ? '…' : 'Повесить · ' + fmt(price) + ' ' + cs()) + '</button><button class="nyt-btn red sm" onclick="NYT.unpend()">↩</button>';
    else b.innerHTML = '<div class="tr-tx"><b>' + (w ? esc(w) : '👆 Перетащи игрушку на ёлочку') + '</b><small>' + (w ? 'Примерка бесплатна. Звёзды можно заработать в мини-играх' : 'или выбери игрушку, а потом нажми на свободное место · ' + fmt(price) + ' ' + cs()) + '</small></div><button class="nyt-btn sm" onclick="NYT.decEnd()">Готово</button>';
    [].forEach.call(t.querySelectorAll('.tr-it'), function (x) { x.classList.toggle('on', x.getAttribute('data-k') === (pd ? pd.design : S.design)); });
  }
  function startDeco(slot) {
    if(S.arr || S.dep) return;
    pollTree(true);
    if (!me()) return openSheet('join');
    if (whyNot(true)) { toast(whyNot(true)); return openSheet('info'); }
    if (S.mounted === false) return; if (!S.st || phase() !== 'active') return toast('Наряжать ёлочку уже нельзя');
    S.dec = true; closeSheet(); goTree(); ensureTray();
    if (el.n) el.n.classList.add('deco');
    if (slot != null) { S.pend = { slot: slot, design: S.design }; S.slot = slot; }
    renderToys(); renderTray(); SND.sparkle();
  }
  function endDeco() { S.dec = false; S.td=null; trOff(); if(shouldShow()) goTree(); S.pend = null; S.slot = null; killGhost(); if (el.n) el.n.classList.remove('deco'); renderToys(); renderTray(); }
  function setPend(slot, design) { S.pend = { slot: slot, design: design }; S.slot = slot; S.design = design; renderToys(); renderTray(); }
  function unpend() { S.pend = null; S.slot = null; renderToys(); renderTray(); }
  var DG = null, DR = null;
  function killGhost() { if (DG && DG.parentNode) DG.parentNode.removeChild(DG); DG = null; DR = null; [].forEach.call(document.querySelectorAll('#nyt-slots .cand'), function (x) { if (!x.querySelector('.pend')) x.classList.remove('cand'); }); }
  function trDown(e, k) {
    if (e.button > 0) return; if (!S.dec || S.busy) return;
    S.td = { k: k, x: e.clientX, y: e.clientY, id: e.pointerId, mouse: e.pointerType === 'mouse', drag: false };
    window.addEventListener('pointermove', trMove, { passive: false }); window.addEventListener('pointerup', trUp); window.addEventListener('pointercancel', trUp);
  }
  function trOff() { window.removeEventListener('pointermove', trMove); window.removeEventListener('pointerup', trUp); window.removeEventListener('pointercancel', trUp); }
  function slotCache() {
    var out = []; [].forEach.call(document.querySelectorAll('#nyt-slots [data-slot]:not([data-own])'), function (g) { var r = g.getBoundingClientRect(); out.push({ i: +g.getAttribute('data-slot'), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, g: g }); });
    return out;
  }
  function nearSlot(x, y) {
    var best = null, bd = 1e9; DR.forEach(function (s) { var d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } });
    return best && bd < Math.max(46, best.w * 1.7) ? best : null;
  }
  function trMove(e) {
    var d = S.td; if (!d || e.pointerId !== d.id) return; var dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.drag) {
      if (Math.hypot(dx, dy) < 9) return;
      if (!d.mouse && Math.abs(dx) > Math.abs(dy) * 1.1) { S.td = null; trOff(); return; }
      d.drag = true; S.design = d.k; DR = slotCache(); DG = document.createElement('div'); DG.className = 'nyt-dg'; DG.innerHTML = toyIcon(d.k); document.body.appendChild(DG); SND.pop(); renderTray();
    }
    if (e.cancelable) e.preventDefault();
    DG.style.left = e.clientX + 'px'; DG.style.top = (e.clientY - 18) + 'px';
    var s = nearSlot(e.clientX, e.clientY - 46), ci = s ? s.i : null;
    if (ci !== d.cand) {
      if (d.cand != null) { var o = document.querySelector('#nyt-slots [data-slot="' + d.cand + '"]'); if (o && !o.querySelector('.pend')) o.classList.remove('cand'); }
      d.cand = ci; if (s) { s.g.classList.add('cand'); SND.tap(0); }
      DG.classList.toggle('snap', !!s);
    }
  }
  function trUp(e) {
    var d = S.td; if (!d || (e && e.pointerId !== d.id && e.type !== 'pointercancel')) return; trOff(); S.td = null;
    if (!d.drag) { S.design = d.k; if (S.pend) S.pend.design = d.k; else if (S.slot != null) S.pend = { slot: S.slot, design: d.k }; renderToys(); renderTray(); SND.pop(); return; }
    var cand = d.cand, gh = DG; DG = null; DR = null;
    if (cand != null && e.type !== 'pointercancel') {
      var tg = document.querySelector('#nyt-slots [data-slot="' + cand + '"]'), r = tg && tg.getBoundingClientRect();
      if (gh && r) { gh.style.transition = 'left .16s,top .16s,opacity .2s'; gh.style.left = (r.left + r.width / 2) + 'px'; gh.style.top = (r.top + r.height / 2 + 36) + 'px'; gh.style.opacity = '0'; setTimeout(function () { if (gh.parentNode) gh.parentNode.removeChild(gh); }, 220); }
      setPend(cand, d.k); SND.hang(TOY_KEYS.indexOf(d.k));
    } else {
      if (gh) { gh.style.transition = 'transform .25s,opacity .25s'; gh.style.transform = 'scale(.3)'; gh.style.opacity = '0'; setTimeout(function () { if (gh.parentNode) gh.parentNode.removeChild(gh); }, 260); }
      var o = document.querySelector('#nyt-slots .cand'); if (o && !o.querySelector('.pend')) o.classList.remove('cand'); renderTray();
    }
  }
  function hang() {
    var pd = S.pend; if (!pd || S.busy) return; var w = whyNot(); if (w) return toast(w);
    act('ny_buy_toy', { p_slot: pd.slot, p_design: pd.design, p_test: isTest() }, function () {
      var slot = pd.slot, des = pd.design; S.pend = null; S.slot = null; renderToys(); renderTray();
      setTimeout(function () { var p = slotRect(slot); burst(p.x, p.y, ['✨', '💚', '⭐', '❄️'], 12); ring(p.x, p.y); SND.hang(TOY_KEYS.indexOf(des)); }, 120);
      if (whyNot()) endDeco();
    });
  }

  /* ---------- состояние с сервера ---------- */
  function setState(st) {
    if (!st) return; var was = S.st, prevPhase = was ? was.phase : null;
    S.lastStateAt = Date.now(); S.err = null;
    S.st = st; S.off = Date.parse(st.now) - Date.now(); if (!isFinite(S.off)) S.off = 0;
    var ph = st.phase; if (S.dec && ph !== 'active') endDeco();
    if (ph === 'active' || ph === 'ended') {
      if (!S.mounted) {
        mount();
        S.arrivalKey='arr_' + (cfg().start_at || '') + (st.test ? '_t' : '');
        S.awaitArrival=S.enterTest || lg(S.arrivalKey)!=='1';
      } else renderAll();
      if(S.awaitArrival && document.visibilityState!=='hidden') {
        S.awaitArrival=false;
        ls(S.arrivalKey,'1'); arrive();
      }
      if (S.fullSeen === false && st.full) { if(S.dec) endDeco(); celebrate(); }
    } else if (S.mounted && !S.dep) {
      if (ph === 'gone' && !matchMedia('(prefers-reduced-motion: reduce)').matches && prevPhase && prevPhase !== 'gone' && prevPhase !== 'hidden' && el.n && el.n.style.display !== 'none') { closeSheet(); S.dep = { t0: performance.now(), wait: 1150, dur: 3200 }; setMenu(false); el.n.classList.add('leaving'); SND.sparkle(); setTimeout(function () { SND.riser(3); }, 1150); }
      else unmount();
    }
    if (ph === 'active' || ph === 'ended') S.fullSeen = !!st.full;
    renderHud(); if (S.dec) renderTray(); if (S.open && !(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('nyt-in'))) renderSheet();
    paintDock();
    if (isTest() && S.enterTest) { S.enterTest=false; openSheet('tree'); }
    schedule();
  }
  async function load(force=false) {
    if((S.busy && !force) || (B && B.step>0 && B.step<4)) return;
    const seq=++S.seq;
    S.loading = seq; S.lastStateAt = Date.now();
    try { var st = await rpc('ny_state', { p_test: !!S.test }); if(seq!==S.seq) return; S.ready = true; if (st?.test_ok===false && logged()) S.test=false; setState(st); }
    catch (e) { if (seq!==S.seq) return; S.err = e; if (S.enterTest) { S.enterTest=false; toast(errText(e)); } }
    finally { if (S.loading === seq) S.loading = 0; }
  }
  // Только фоновая сверка. Таймеры этапов, зелья и действия игрока вызывают load напрямую.
  function pollTree(interacting = false, resumed = false) {
    if (S.loading || document.visibilityState === 'hidden') return;
    const frequent = interacting || S.open || S.menu || S.dec || S.test || isTest() || !S.ready || S.err;
    const interval = frequent ? 25000 : (phase() === 'active' || phase() === 'ended') ? 50000 : 150000;
    if (Date.now() - S.lastStateAt < interval && !(resumed && S.awaitArrival)) return;
    if (!document.querySelector('#pg-frame[data-hotel]')) load();
  }
  function schedule() {
    clearTimeout(S.schT); var c = cfg(), best = 0, t = now();
    ['start_at', 'end_at', 'leave_at', 'gift_at'].forEach(function (k) { var v = c[k] ? Date.parse(c[k]) : 0; if (v && v > t && (!best || v < best)) best = v; });
    if (best) S.schT = setTimeout(load, Math.min(best - t + 600, 2147000000));
  }
  function refreshBalance() {
    if (isTest()) return;
    try { if (!logged()) { var g = gid(); if (g && typeof guestRow === 'function') guestRow(g).then(function (r) { if (r && r.data) { try { currentGuestData = r.data; } catch (e) {} try { refreshTabletHeader(); } catch (e) {} } }); return; } var c = SBc(); c.from('profiles').select('*').eq('id', currentUser.id).maybeSingle().then(function (r) { if (r && r.data) { try { currentProfile = r.data; } catch (e) {} try { refreshTabletHeader(); } catch (e) {} } }); } catch (e) {}
  }

  /* ---------- HUD, тест-плашка, выбор места ---------- */
  function ensureUI() {
    if ($('nyt-hud')) return; injectCSS();
    var d = document.createElement('div');
    d.innerHTML = '<button id="nyt-hud" type="button" aria-label="Ёлочка" onclick="NYT.open()"></button>'
      + '<div id="nyt-testbar"><span>🧪 ТЕСТ-РЕЖИМ ёлочки</span><button onclick="NYT.test(false)">Выйти</button></div>'
      + '<div id="nyt-sheet" onclick="NYT.close()"></div>'
      + '<div id="nyt-box"></div><div id="nyt-cert" onclick="NYT.certClose()"></div>';
    while (d.firstChild) document.body.appendChild(d.firstChild);
  }
  function overall() { var st = S.st; if (!st) return 0; var N = slotsN(), g = +cfg().star_goal || 1; return clamp((st.toy_n || 0) / N * .5 + clamp((st.fund || 0) / g, 0, 1) * .5, 0, 1); }
  var HUD_ICO = '<svg class="ico" viewBox="0 0 40 46"><path d="M20 1.5l2.6 5.6 6 .6-4.5 4 1.4 6-5.5-3.2-5.5 3.2 1.4-6-4.5-4 6-.6z" fill="#ffd23a" stroke="#f59e0b" stroke-width=".8" transform="translate(0 -1) scale(1 .9) translate(0 0)"/><path d="M20 12L10 24h20z" fill="#22c58b"/><path d="M20 19L7 34h26z" fill="#1fb06f"/><path d="M20 27L4 43h32z" fill="#168a57"/><rect x="17" y="42" width="6" height="4" fill="#8a552a"/><circle cx="16" cy="26" r="1.8" fill="#ff5d6c"/><circle cx="24" cy="31" r="1.8" fill="#ffd23a"/><circle cx="13" cy="38" r="1.8" fill="#4fe3ff"/><circle cx="26" cy="39" r="1.8" fill="#ff7ad1"/><circle cx="20" cy="17" r="1.5" fill="#fff"/></svg>';
  function renderHud() {
    var h = $('nyt-hud'), tb = $('nyt-testbar'); if (!h) return;
    var st = S.st, ph = phase(), m = me(), show = false, pz = st ? (+(m && m.prizes) || +st.my_prizes || 0) : 0;
    if (st) { if (ph === 'active' || ph === 'ended') show = true; else if (ph === 'gone' && ((st.full && !m?.gift_claimed) || (m && (m.boxes > 0 || m.mega > 0 || (m.potions || []).length || m.boost)) || pz > 0)) show = true; else if (st.test_ok || pz>0) show = true; }
    h.classList.toggle('on', show); if (tb) tb.classList.toggle('on', !!(st && st.test));
    if (!show) return;
    var p = overall(), C = 2 * Math.PI * 28, claim = !!(m && st.full && !m.gift_claimed && (st.test || (ts('gift_at') && now() >= ts('gift_at')))), boxes = m ? (m.boxes || 0) + (m.mega || 0) : 0;
    var sig = [p.toFixed(3), boxes, claim, m && m.boost ? Math.floor((Date.parse(m.boost.until) - now()) / 1000) : '', ph, st.test].join('|'); if (sig === S.hudSig) return; S.hudSig = sig;
    h.classList.toggle('alert', claim || boxes > 0);
    h.innerHTML = '<svg class="rg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/><circle cx="32" cy="32" r="28" fill="none" stroke="#ffd27a" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (C * p).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>' + HUD_ICO
      + (boxes > 0 ? '<span class="bd">' + boxes + '</span>' : (claim ? '<span class="bd">🎁</span>' : ''))
      + (m && m.boost ? '<span class="bt">⚡' + multTxt(m.boost.m) + ' ' + dur(Date.parse(m.boost.until) - now()) + '</span>' : '');
  }
  function tick() {
    renderHud();

    var b = $('nyt-bl'), m = me();
    if (b && m && m.boost) { var left = Date.parse(m.boost.until) - now(); if (left > 0) b.textContent = dur(left); }
    var cd = $('nyt-cd'); if (cd) cd.textContent = cd.getAttribute('data-k') ? dur(ts(cd.getAttribute('data-k')) - now()) : '';
    if (m && m.boost && Date.parse(m.boost.until) <= now()) { m.boost = null; load(); }
  }

  /* ---------- панель ---------- */
  var FLAKES = (function () { var s = '', i, r = rng(5); for (i = 0; i < 22; i++) s += '<i style="left:' + (r() * 100).toFixed(1) + '%;font-size:' + (8 + r() * 14).toFixed(0) + 'px;animation-duration:' + (7 + r() * 9).toFixed(1) + 's;animation-delay:-' + (r() * 14).toFixed(1) + 's">' + (i % 4 ? '❄' : '✦') + '</i>'; return s; })();
  // Controls belong to the same point in world space. Keep the buttons legible at low zoom.
  function paintDock() {
    if (!el.dock || !S.st) return;
    const c=cfg(), st=S.st, m=me(), goal=+c.star_goal||1, total=slotsN();
    const boxes=(m?.boxes||0)+(m?.mega||0), finished=phase()==='ended';
    const claim=st.full && !m?.gift_claimed && (isTest() || (ts('gift_at') && now()>=ts('gift_at')));
    const key=[st.toy_n,total,st.fund,goal,boxes,claim,finished,S.snd,isTest()].join(':');
    if(S.controlKey===key) return;
    S.controlKey=key;
    const action=(icon,label,extra,fn,cls)=>`<button class="${cls}" onclick="NYT.${fn}"><span>${toyIcon(icon)}</span><b>${label}</b>${extra}</button>`;
    el.dock.innerHTML=`
      ${action('ball_red',finished?'Игрушки':'Нарядить',`<small>${st.toy_n} / ${total}</small>`,finished?"open('info')":'deco()','wf-main')}
      ${action('star','Звезда',`<small>${Math.min(100,Math.floor(st.fund*100/goal))}%</small>`,"open('star')",'wf-star')}
      ${action('gift',claim?'Забрать':'Подарки',`<small>${claim?'Бесплатно':boxes?'× '+boxes:'Смотреть'}</small>`,"open('gifts')",'wf-gifts')}
      <button class="wf-more" aria-label="Об ивенте" onclick="NYT.open('info')">?</button>`;
  }
  function sound() {
    S.snd=!S.snd; ls('snd',S.snd?'1':'0'); if(S.open) renderSheet(); if(S.snd) SND.chime();
  }
  function sceneKey(e) {
    if(e.key!=='Escape') return;
    if(S.certId)return certClose();
    if(B) return boxClose();
    if(S.open) return closeSheet();
    if(S.dec)return endDeco();
    if(S.menu){setMenu(false);el.n?.focus({preventScroll:true});}
  }

  function openSheet(tab) {
    if(S.dep || B) return;
    pollTree(true);
    ensureUI();
    if(shouldShow() && (!tab || tab==='tree')) {
      closeSheet();
      goTree();
      return;
    }
    if(S.dec) endDeco();
    const archive=!me() && S.st?.my_prizes && (!S.st.test_ok || phase()==='gone');
    S.tab=archive?'prizes':(tab||'gifts');
    const panel=$('nyt-sheet');
    if(!$('nyt-card')) panel.innerHTML='<div class="nyt-card" id="nyt-card" role="dialog" aria-modal="true" onclick="event.stopPropagation()"></div>';
    S.open=true;
    panel.classList.add('on');
    renderSheet();
    panel.querySelector('.nyt-x')?.focus({preventScroll:true});
    if(S.tab==='prizes'||me()?.prizes||S.st?.my_prizes) loadPrizes();
  }
  function closeSheet() { S.open = false; S.focus = null; var sh = $('nyt-sheet'); if (sh) sh.classList.remove('on'); }
  function btn(label, js, cls, dis) { return '<button class="nyt-btn ' + (cls || '') + '"' + (dis ? ' disabled' : ' onclick="' + js + '"') + '>' + label + '</button>'; }
  function phaseInfo() {
    var ph = phase(), t = now(), e = ts('end_at'), l = ts('leave_at') || e, s = '';
    if (isTest()) s = '🧪 Тест-режим: общая репетиция создателей, настоящие звёзды не тратятся и не выдаются.';
    else if (ph === 'active') s = e ? 'Ёлочка в космосе! Наряжать можно ещё <b id="nyt-cd" data-k="end_at">' + dur(e - t) + '</b>' : 'Ёлочка в космосе — наряжай её вместе со всеми!';
    else if (ph === 'ended') s = 'Наряжать уже нельзя, но подарки открываются. Ёлочка улетит через <b id="nyt-cd" data-k="leave_at">' + dur(l - t) + '</b>';
    else if (ph === 'gone') s = 'Ёлочка улетела. Подарки и зелья ещё можно использовать.';
    return s ? '<div class="nyt-note nyt-ph">' + s + '</div>' : '';
  }
  function renderSheet() {
    const card=$('nyt-card'); if(!card||!S.open) return;
    const c=cfg(), m=me(), st=S.st, tab=S.tab, pz=m?.prizes||st?.my_prizes||0;
    const title={star:'Общая звезда',gifts:'Под ёлкой',top:'Участники',prizes:'Мои призы',info:'Как играть',join:'Присоединиться'}[tab]||'Звёздная ёлка';
    let body='';
    if(!st) body=S.err?esc(errText(S.err)):'Загрузка…';
    else if(phase()==='hidden' && pz && !st.test_ok)body=prizesTab();
    else if(phase()==='hidden') {
      body='<div class="nyt-sec">Ёлочка ещё в пути. '+(c.start_at?'Прилёт '+new Date(c.start_at).toLocaleString('ru-RU'):'Дата старта пока не задана.')+'</div>';
      if(st.test_ok) body+=btn('Открыть в тестовом режиме','NYT.test(true)','big gold');
    } else if(tab==='top') body=topTab();
    else if(tab==='prizes') body=prizesTab();
    else if(tab==='info') body=`
      <div class="nyt-sec nyt-note">У всех одна ёлка. Повесь игрушку за <b>${fmt(c.toy_price)} ${cs()}</b> или помоги собрать <b>${fmt(c.star_goal)} ${cs()}</b> на общую звезду. ${+c.toy_limit?'Лимит на игрока — '+c.toy_limit+'.':''}</div>
      <div class="nyt-sec nyt-note">Когда все ${slotsN()} мест заняты и звезда сияет, откроется покупка подарков за <b>${fmt(c.box_price)} ${cs()}</b>${packOf(c)?` (или ${packOf(c).size} штук сразу за <b>${fmt(packOf(c).price)} ${cs()}</b>)`:''}. ${ts('gift_at')?'С '+new Date(c.gift_at).toLocaleString('ru-RU'):'В день раздачи'} каждый сможет бесплатно забрать: ${giftKitTxt(c)}.</div>
      <div class="nyt-sec nyt-note">Зелья хранятся в подарках. Таймер начнётся, когда выпьешь зелье. Оно увеличивает награду за победы и улов.</div>
      <div class="nyt-row">${btn('Участники',"NYT.tab('top')",'sm')}${btn(S.snd?'Звук включён':'Звук выключен','NYT.sound()','sm pur')}</div>
      ${phaseInfo()}${btn('К подаркам',"NYT.tab('gifts')",'big gold')}`;
    else if(tab==='star') body=starPanel();
    else if(!m && pz) body=prizesTab();
    else if(!m) body=login();
    else {
      body=(pz?btn('Мои сертификаты · '+pz,"NYT.tab('prizes')",'pur'):'')+giftsTab();
    }
    const sc=card.dataset.last===tab?card.scrollTop:0;
    const expanded=card.querySelector('details[open]');
    card.dataset.last=tab;
    card.innerHTML=`<div class="nyt-hd"><b class="nyt-ttl">${title}</b><button class="nyt-x" aria-label="Закрыть" onclick="NYT.close()">✕</button></div>
      ${m ? '<div class="nyt-bal">'+(isTest()?'Тест · звёзды не спишутся':'Баланс <b>'+fmt(m.bal?.cur)+' '+cs()+'</b>')+'</div>':''}${body}`;
    if(expanded && card.querySelector('details')) card.querySelector('details').open=true;
    card.scrollTop=sc;
  }
  function starPanel() {
    const st=S.st,c=cfg(),m=me(),goal=+c.star_goal||1,cur=cs(),bal=isTest()?goal:+m?.bal?.cur||0;
    const rem=Math.max(0,goal-st.fund),minv=Math.min(rem,+c.star_min||1);
    let h=`<div class="nyt-sec" id="nyt-sec-star">
      <div style="width:82px;margin:auto">${toyIcon('star')}</div>
      <h4>${fmt(st.fund)} из ${fmt(goal)} ${cur}</h4>
      <div class="nyt-bar"><i style="width:${100*clamp(st.fund/goal,0,1)}%"></i></div>`;
    if(!rem) return h+'<div class="nyt-act">Звезда сияет благодаря вам!</div></div>';
    if(phase()!=='active') return h+'Сбор завершён.</div>';
    if(!m) return h+'</div>'+login();
      var chips = [minv, 500, 1000, 5000, 10000].filter(function (v, i, a) { return v <= rem && a.indexOf(v) === i; }), all = Math.min(bal, rem);
      h += '<div class="nyt-note">Общий фонд: звезду наряжают все вместе. Твой вклад: <b>' + fmt(m.fund) + '</b> ' + cur + '. Минимальный взнос — ' + fmt(minv) + '.</div><div class="nyt-chips">';
      chips.forEach(function (v) { h += '<button class="' + (+S.amount === v ? 'on' : '') + '" onclick="NYT.amt(' + v + ')">' + fmt(v) + '</button>'; });
      h += '<button onclick="NYT.amt(' + all + ')">Всё (' + fmt(all) + ')</button></div><input class="nyt-in" id="nyt-amt" type="number" inputmode="numeric" min="1" placeholder="Сколько подарить?" value="' + esc(S.amount) + '" oninput="NYT.amtIn(this.value)">'
    h += '<div style="margin-top:12px">' + btn('Внести звёзды','NYT.give()','big gold', S.busy || bal < minv) + '</div>';
    return h + '</div>';
  }
  function login() {
    return '<div class="nyt-sec nyt-join"><h4>Присоединяйся к ёлочке!</h4><div class="nyt-note">Наряжать ёлочку и открывать подарки может каждый — даже без аккаунта. Подписку Boosty тоже можно выиграть гостем!</div>'
      + '<div style="margin:10px 0 8px">' + btn(S.busy ? '…' : '👤 Играть гостем', 'NYT.guest()', 'big gold', S.busy) + '</div>'
      + '<div class="nyt-note">Есть аккаунт? Войди — тогда тебе достанутся и синие звёзды, и билеты из лутбоксов.</div><div style="margin-top:8px">' + btn('🔑 Войти в аккаунт', 'NYT.login()', 'sm pur') + '</div></div>';
  }
  async function guestStart() {
    if (S.busy) return; S.busy = true; renderSheet();
    const requested=S.tab;
    let ok=false;
    try {
      if(!logged() && typeof getGuestProfile==='function') {
        const profile=await getGuestProfile();
        if(profile?.id && !logged()){currentGuestData=profile;ok=true;}
      } else ok=await ensureWho();
    }catch(_){}finally{ S.busy=false; }
    if (!ok) { toast(ERR.ny_auth); return renderSheet(); }
    await load();refreshBalance();
    if(S.open && S.tab===requested && requested==='join' && me())return startDeco();
    if(!me())toast('Гостевой профиль не загрузился. Повтори попытку.');
    renderSheet();
  }
  function accLogin() { closeSheet(); try { openModal('auth-modal'); } catch (e) {} }
  function topTab() {
    var st = S.st, a = st.top || [], h = '<div class="nyt-sec"><h4>Кто больше всех наряжал ёлочку</h4>';
    if (!a.length) h += '<div class="nyt-note">Пока никто не вложился — будь первым!</div>';
    a.forEach(function (x, i) { h += '<div class="nyt-top"><span class="m">' + (['🥇', '🥈', '🥉'][i] || (i + 1)) + '</span><b>' + esc(x.n) + (x.guest ? ' <small class="nyt-gt">ГОСТЬ</small>' : '') + '</b><span>' + fmt(x.v) + ' ' + cs() + '</span></div>'; });
    return h + '<div class="nyt-note" style="margin-top:8px">Считаются игрушки и вклад в звезду.</div></div>';
  }
  function rwLine(r) {
    var k = r.k; if (k === 'xp') return 'Синие звёзды ' + fmt(r.min) + '–' + fmt(r.max); if (k === 'gold') return 'Золотые звёзды ' + fmt(r.min) + '–' + fmt(r.max); if (k === 'blue') return 'Синие звёзды ' + fmt(r.min) + '–' + fmt(r.max);
    if (k === 'tickets') return 'Билеты ' + fmt(r.min) + '–' + fmt(r.max); if (k === 'potion') return 'Зелье ' + multTxt(r.mult) + ' на ' + mins(r.min); if (k === 'item') return 'Косметика: ' + (r.name || 'предмет'); if (k === 'cosmetic') return 'Косметика (вторая рулетка)'; return r.label || 'Приз';
  }
  // Gift kit and pack pricing helpers (mirror the server: ny_claim_gift, ny_box_cost).
  function giftMegas(c) { var v = c.gift_megas; return v == null || v === '' ? 1 : Math.max(0, Math.min(12, +v || 0)); }
  function giftKitTxt(c) {
    var m = giftMegas(c), n = +c.gift_boxes || 0, a = [];
    if (m) a.push('мега-подарок' + (m > 1 ? ' × ' + m : ''));
    if (n) a.push('обычные подарки × ' + n);
    return a.join(' и ') || 'подарок';
  }
  function packOf(c) {
    var size = Math.round(+c.box_pack_size || 0), price = Math.round(+c.box_pack_price || 0), single = +c.box_price || 0;
    return size >= 2 && price > 0 && price < size * single ? { size: size, price: price, single: single } : null;
  }
  function boxCost(c, n) {
    var single = +c.box_price || 0, size = Math.round(+c.box_pack_size || 0), pp = Math.round(+c.box_pack_price || 0);
    if (size >= 2 && pp > 0) return Math.floor(n / size) * Math.min(pp, size * single) + (n % size) * single;
    return n * single;
  }
  // Second roulette: which cosmetic drops once the cosmetic slot has won.
  function cosmeticPool(c) { return (c.cosmetics || []).filter(function (x) { return x && x.on !== false && +x.w > 0 && x.item; }); }
  function cosmeticOddsRows(c) {
    var a = cosmeticPool(c), tot = a.reduce(function (t, x) { return t + (+x.w || 0); }, 0), h = '';
    a.forEach(function (x) { h += '<div class="nyt-sub"><span>↳ ' + esc(x.name || 'предмет') + '</span><b>' + percent(100 * (+x.w) / tot) + ' из косметики</b></div>'; });
    return h;
  }
  function giftsTab() {
    var c = cfg(), st = S.st, m = me(), h = ''; if (!m) return login();
    if (m.guest) h += '<div class="nyt-sec"><div class="nyt-note">👤 Ты играешь гостем. Из подарков тебе падают золотые звёзды, зелья, косметика и доступные особые призы. Синие звёзды и билеты достаются только игрокам с аккаунтом.</div></div>';
    if (m.boost) h += '<div class="nyt-act">⚡ Усиление звёзд ' + multTxt(m.boost.m) + ' в мини-играх · ещё <span id="nyt-bl">' + dur(Date.parse(m.boost.until) - now()) + '</span></div>';
    var mg = +(c.mega_gold ?? 3000), mr = +c.mega_rolls || 5;
    const extras=(c.rw||[]).filter(r=>eligible(r,m.guest)&&r.guaranteed&&r.k!=='manual');
    const contents=(mg>0?fmt(mg)+' ✨ · ':'')+mr+(mr===1?' зелье':mr<5?' награды, включая зелье':' наград, включая зелье')+
      (extras.length?'<br>Гарантированно сверх этого — '+extras.map(r=>esc(rwLine(r))).join(', '):'');
    if (m.mega > 0) h += '<div class="nyt-sec nyt-mega"><div class="mg-art">' + megaArt() + '</div><h4>МЕГА-ПОДАРОК × ' + m.mega + '</h4><div class="nyt-note">Внутри — ' + contents + '</div><div style="margin-top:10px">' + btn('✨ Открыть мега-подарок!', 'NYT.openMega()', 'big gold') + '</div></div>';
    else if (!m.gift_claimed && !st.full) h += '<div class="nyt-sec nyt-mega locked"><div class="mg-art">' + megaArt(true) + '</div><h4>Мега-подарок для каждого</h4><div class="nyt-note">Нарядите ёлочку вместе! Каждый получит ' + contents + '</div></div>';
    h += '<div class="nyt-sec"><h4>Лутбоксы</h4><div class="nyt-row nyt-sp2"><span>У тебя</span><b style="font-size:22px">' + m.boxes + '</b></div>'
      + (m.boxes > 0 ? '<div style="margin:8px 0">' + btn('🎁 Открыть лутбокс', 'NYT.openBox()', 'big gold') + '</div>' : '<div class="nyt-note">Лутбоксов пока нет — их дают в подарок на Новый год или можно купить, когда ёлочка наряжена.</div>') + '</div>';
    var gt = ts('gift_at'), n = +c.gift_boxes || 0, h2 = '';
    if (st.test || (gt && now() >= gt)) h2 = btn('🎁 Забрать подарки', 'NYT.claim()', 'big', S.busy) + '<div class="nyt-note" style="margin-top:6px">Внутри: ' + giftKitTxt(c) + '</div>';
    else if(!gt) h2='<div class="nyt-note">Скоро объявим дату раздачи!</div>';
    else h2 = '<div class="nyt-note">Ёлочка наряжена! 🎉 Подарок откроется через <b id="nyt-cd" data-k="gift_at">' + dur(gt - now()) + '</b></div>';
    if (st.full && !m.gift_claimed) h='<div class="nyt-sec"><h4>Новогодний подарок всем</h4>'+h2+'</div>'+h;
    if (phase() === 'active') {
      var price = +c.box_price || 0, lim = +c.box_daily || 0, left = lim ? Math.max(0, lim - (m.box_today || 0)) : 99, bal = +(m.bal && m.bal.cur) || 0, bh = '';
      if (!st.full) bh = '<div class="nyt-note">🔒 Покупать лутбоксы можно будет, когда ёлочка будет полностью наряжена.</div>';
      else { var pk = packOf(c), pn = pk ? pk.size : 5, pc = boxCost(c, pn);
        bh = '<div class="nyt-row">' + btn('Купить 1 · ' + fmt(price) + ' ' + cs(), 'NYT.buyBox(1)', 'gold', S.busy || (!isTest() && bal < price) || left < 1) + btn('×' + pn + ' · ' + fmt(pc) + (pk ? ' <s style="opacity:.6;font-weight:500">' + fmt(price * pn) + '</s>' : ''), 'NYT.buyBox(' + pn + ')', 'gold', S.busy || (!isTest() && bal < pc) || left < pn) + '</div>'
        + (pk ? '<div class="nyt-note" style="margin-top:6px">🎁 Пакет из ' + pk.size + ' лутбоксов выгоднее на <b>' + fmt(price * pk.size - pk.price) + '</b> ' + cs() + '</div>' : '')
        + (lim ? '<div class="nyt-note" style="margin-top:6px">Сегодня можно купить ещё: ' + left + '</div>' : ''); }
      h += '<div class="nyt-sec"><h4>Купить лутбокс</h4>' + bh + '</div>';
    }
    h += '<div class="nyt-sec"><h4>Зелья (' + (m.potions || []).length + ')</h4>';
    if (!(m.potions || []).length) h += '<div class="nyt-note">Зелья выпадают из подарков. Выпей зелье — и в течение времени ты получаешь больше звёзд в мини-играх.</div>';
    (m.potions || []).forEach(function (p) { h += '<div class="nyt-pot">' + potionSVG(p.m, p.min) + '<b>' + multTxt(p.m) + ' звёзд · ' + mins(p.min) + '</b>' + btn('Выпить', 'NYT.drink(' + p.id + ')', 'sm pur', !!m.boost || S.busy) + '</div>'; });
    if (m.boost && (m.potions || []).length) h += '<div class="nyt-note">Новое зелье можно выпить, когда закончится действующее.</div>';
    h += '</div>';
    const rows=c.rw||[];
    h+='<details class="nyt-sec"><summary class="nyt-sum">Шансы за один подарок</summary><div class="nyt-odds"><div><span>Хотя бы один раз</span><b>Обычный · Мега</b></div>';
    if(mg>0)h+='<div><span>Бонус '+fmt(mg)+' ✨</span><b>— · 100%</b></div>';
    for(const r of rows){
      const o=odds(rows,r,mr,m.guest);
      if(o.normal || o.mega){
        h+='<div><span>'+esc(rwLine(r))+'</span><b>'+percent(o.normal)+' · '+percent(o.mega)+'</b></div>';
        if(r.k==='cosmetic')h+=cosmeticOddsRows(c);
      }
    }
    return h + '</div></details>';
  }

  /* ---------- призы  /* ---------- призы и сертификаты ---------- */
  async function loadPrizes() {
    const owner=whoId(), seq=S.prSeq=(S.prSeq||0)+1;
    const prizes=await rpc('ny_my_prizes').catch(()=>null);
    if(owner!==whoId() || seq!==S.prSeq)return;
    S.prizes=prizes || S.prizes || [];
    S.prLoaded = true; if (S.open && S.tab === 'prizes') renderSheet(); if (S.certId != null) certDraw();
  }
  function prDate(x) { try { return new Date(x).toLocaleString('ru-RU'); } catch (e) { return ''; } }
  function prizesTab() {
    var a = S.prizes, h = '<div class="nyt-sec"><h4>Твои призы и сертификаты</h4><div class="nyt-note">Нажми «Показать», чтобы сохранить карточку или отправить код приза администрации.</div></div>';
    if (!a) { return h + '<div class="nyt-note">Загрузка…</div>'; }
    if (!a.length) return h + '<div class="nyt-note">Призов пока нет.</div>';
    a.forEach(function (p) {
      h += '<div class="nyt-tk ' + (p.status === 'done' ? 'done' : '') + '"><div class="tk-ic">' + rwIcon('manual') + '</div><div class="tk-tx"><b>' + esc(p.label) + '</b><small>' + prDate(p.at) + '</small><span class="tk-st">' + (p.status === 'done' ? '✅ Выдано' : '⏳ Ожидает выдачи') + '</span></div>'
        + btn('Показать', 'NYT.cert(' + p.id + ')', 'sm gold') + '</div>';
    });
    if (a.some(function (p) { return p.guest; })) h += '<div class="nyt-sec"><div class="nyt-note">👤 Ты играешь гостем: приз привязан к этому гостю. Не очищай данные браузера и сохрани код восстановления гостя. Код восстановления никому не отправляй. Для выдачи нужен только код приза.</div></div>';
    return h;
  }
  function activePrize() {
    return S.prizes?.find(p=>p.id===S.certId);
  }
  function certDraw() {
    const root=$('nyt-cert'),p=activePrize();
    if(!root || !S.certId)return;
    if(!p){
      root.innerHTML='<div class="ct-wrap" onclick="event.stopPropagation()">Сертификат не загрузился. '+btn('Повторить','NYT.certRefresh()','sm')+btn('Закрыть','NYT.certClose()','sm')+'</div>';
      return;
    }
    const done=p.status==='done';
    root.innerHTML='<div class="ct-wrap" onclick="event.stopPropagation()">'+
      '<div class="ct-poster"></div><div class="ct-tools">'+
      '<div class="ct-pair">'+btn('Сохранить PNG','NYT.savePrize()','gold sm')+
      btn('Поделиться','NYT.sharePrize()','sm')+'</div>'+
      '<details><summary>Для администрации · '+(done?'Выдано':'Ожидает выдачи')+'</summary>'+
      '<p>Сообщи код организатору лично. Публичная картинка подходит для скриншота и не содержит код.</p>'+
      '<b class="ct-private">'+esc(p.code)+'</b><div class="ct-pair">'+
      btn('Скопировать','NYT.copyPrize()','sm')+btn('Поделиться кодом','NYT.sendPrize()','gold sm')+'</div></details>'+
      '<div class="ct-result" role="status"></div><div class="ct-pair">'+btn('Обновить статус','NYT.certRefresh()','sm')+
      btn('Закрыть','NYT.certClose()','sm red')+'</div></div></div>';
    if(!window.NYLoot) {
      root.querySelector('.ct-poster').textContent=p.name+' · '+p.label;
      root.querySelector('.ct-pair').remove();
      return;
    }
    const img=window.NYLoot.certificate(p,Boolean(p.demo));
    img.setAttribute('role','img');img.setAttribute('aria-label',p.name+' · '+p.label);
    root.querySelector('.ct-poster').appendChild(img);
    S.posterFile=null;
    img.toBlob(blob=>{
      if(blob && img.isConnected && typeof File==='function')S.posterFile=new File([blob],'TheAndrameda-prize.png',{type:'image/png'});
    });
  }
  function certMessage(text) {
    const out=$('nyt-cert').querySelector('.ct-result');if(out)out.textContent=text;
  }
  function savePrize() {
    const canvas=$('nyt-cert').querySelector('canvas');if(!canvas)return;
    const link=document.createElement('a');
    link.download='TheAndrameda-prize.png';link.href=canvas.toDataURL();link.click();
    certMessage('На картинке только ник, приз и дата.');
  }
  function prizeMessage(p) {
    return (p.demo?'ДЕМО · ':'')+'TheAndrameda Universe · Звёздная ёлка\n'+p.name+(p.guest?' (гость)':'')+
      ' · '+p.label+' · '+prDate(p.at)+'\nКод приза для проверки: '+p.code;
  }
  async function copyPrize() {
    const p=activePrize(); if(!p)return;
    try{await navigator.clipboard.writeText(prizeMessage(p));certMessage('Данные приза скопированы. Отправь их организатору лично.');}
    catch(_){
      const node=$('nyt-cert').querySelector('.ct-private');
      if(!node)return;
      const selection=getSelection(),range=document.createRange();
      range.selectNodeContents(node);selection.removeAllRanges();selection.addRange(range);
      certMessage('Код выделен. Скопируй его и отправь организатору.');
    }
  }
  async function sharePrize(privateCode=false) {
    const p=activePrize(); if(!p)return;
    const data=privateCode?{text:prizeMessage(p)}:{title:p.label,files:[S.posterFile]};
    const fallback=()=>privateCode?copyPrize():savePrize();
    try{
      if(!navigator.share || (!privateCode && !S.posterFile) || (navigator.canShare && !navigator.canShare(data)))return fallback();
      await navigator.share(data);
    }catch(error){if(error.name!=='AbortError')fallback();}
  }
  function certOpen(id) { ensureUI(); S.certId = id; var c = $('nyt-cert'); c.classList.add('on'); if (!(S.prizes || []).some(function (x) { return x.id === id; })) { c.innerHTML = '<div class="ct-wrap"><div class="nyt-note" style="text-align:center">Загрузка…</div></div>'; } else certDraw(); SND.fanfare(false); loadPrizes(); }
  function certClose() { S.posterFile=null; S.certId = null; var c = $('nyt-cert'); if (c) { c.classList.remove('on'); c.innerHTML = ''; } }

  /* ---------- действия игрока ---------- */
  async function act(fn, args, after) {
    if (S.busy) return;
    if (!(await ensureWho())) return toast(ERR.ny_auth);
    if(S.busy) return; S.busy = true; S.seq++; renderSheet(); renderTray();
    try { var st = await rpc(fn, args); setState(st); if (after) after(st); }
    catch (e) { toast(errText(e)); if (/slot_taken/.test(String(e && e.message))) unpend(); await load(true); }
    S.busy = false; renderSheet(); renderTray(); refreshBalance();
  }
  function slotRect(i) { var g = document.querySelector('#nyt-slots [data-slot="' + i + '"]'); if (!g) return center(); var r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function give() {
    var a=Math.floor(+S.amount||0), rem=+cfg().star_goal-S.st.fund;
    if (a>rem || !Number.isSafeInteger(a)) return toast('До цели осталось '+fmt(rem));
    if (a < Math.min(rem,+cfg().star_min||1)) return toast('Минимальный взнос — '+fmt(Math.min(rem,+cfg().star_min||1))); if (a < 1) return toast('Впиши, сколько подарить звезде');
    act('ny_give_star', { p_amount: a, p_test: isTest() }, function () {
      S.amount = ''; closeSheet();
      setTimeout(function () { var r = $('nyt-star'), b = r && r.getBoundingClientRect(), x = b ? b.left + b.width / 2 : innerWidth / 2, y = b ? b.top + b.height / 2 : 100; burst(x, y, ['⭐', '✨', '🌟'], 14); ring(x, y); SND.chime(); }, 320);
    });
  }
  function buyBox(n) { act('ny_buy_box', { p_n: n, p_test: isTest() }, function () { toast('🎁 Куплено лутбоксов: ' + n); SND.chime(); }); }
  function claim() { act('ny_claim_gift', { p_test: isTest() }, function () { toast('🎁 Новогодний подарок получен!'); SND.fanfare(false);  }); }
  function drink(id) { act('ny_drink', { p_id: id, p_test: isTest() }, function () { SND.gulp(); toast('🧪 Усиление звёзд активно!');  }); }
  function setTest(v) {
    if(S.busy || B) return;
    v = !!v; S.enterTest=v;
    if (S.test === v) { S.enterTest=false; if(v) goTree(); return; } S.test = v; try { v ? sessionStorage.setItem('nyt_test', '1') : sessionStorage.removeItem('nyt_test'); } catch (e) {}
    closeSheet(); S.st=null; renderHud(); S.slot = null; S.pend = null; if (S.dec) endDeco(); redraw(); S.fullSeen = null; S.lastFund = null; S.prevToys = null; S.hudSig = ''; if (S.mounted) { S.dep = null; unmount(); } load();
  }

  /* ---------- лутбокс ---------- */
  /* ---------- иконки наград ---------- */
  function rwIcon(k, o) {
    var s = '<svg viewBox="0 0 64 64">';
    if (k === 'xp') k='blue';
    if (k === 'gold' || k === 'blue') { var cl = k === 'blue' ? ['#d7ecff', '#3b82f6', '#1e3a8a'] : ['#fff6b0', '#ffc83a', '#c77700']; s += '<defs><radialGradient id="ri2' + k + '" cx=".35" cy=".3"><stop offset="0" stop-color="' + cl[0] + '"/><stop offset=".55" stop-color="' + cl[1] + '"/><stop offset="1" stop-color="' + cl[2] + '"/></radialGradient></defs><ellipse cx="32" cy="52" rx="20" ry="5" fill="rgba(0,0,0,.3)"/><ellipse cx="22" cy="46" rx="14" ry="5.6" fill="url(#ri2' + k + ')" stroke="' + cl[2] + '" stroke-width="1.4"/><ellipse cx="42" cy="42" rx="14" ry="5.6" fill="url(#ri2' + k + ')" stroke="' + cl[2] + '" stroke-width="1.4"/><circle cx="30" cy="26" r="14" fill="url(#ri2' + k + ')" stroke="' + cl[2] + '" stroke-width="1.6"/><path d="' + starPath(30, 26, 8.4, 3.8) + '" fill="#fff8d0" stroke="' + cl[2] + '" stroke-width=".8"/><circle cx="52" cy="14" r="2" fill="#fff"/><circle cx="12" cy="20" r="1.6" fill="#fff"/>'; }
    else if (k === 'tickets') s += '<defs><linearGradient id="ri3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs><g transform="rotate(-14 32 32)"><path d="M6 20 H58 V27 a5 5 0 0 0 0 10 V44 H6 V37 a5 5 0 0 0 0 -10Z" fill="url(#ri3)" stroke="#fff" stroke-width="2"/><path d="M42 20 V44" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/><path d="' + starPath(24, 32, 8, 3.6) + '" fill="#fff6b0"/></g>';
    else if (k === 'item') s += '<defs><linearGradient id="ri4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ffbe9"/><stop offset=".5" stop-color="#8b5cf6"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs><circle cx="32" cy="32" r="27" fill="rgba(167,139,250,.22)"/><path d="M32 8 L50 22 L32 56 L14 22Z" fill="url(#ri4)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M14 22 H50 M24 22 L32 8 L40 22 L32 56 L24 22" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1.5" stroke-linejoin="round"/><path d="M20 20 L26 12" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>';
    else if (k === 'potion') return potionSVG(o && o.mult || 2, o && o.minutes || 60);
    else s += '<defs><linearGradient id="ri5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><circle cx="32" cy="32" r="28" fill="rgba(255,214,90,.2)"/><path d="M10 46 L8 20 L22 31 L32 12 L42 31 L56 20 L54 46Z" fill="url(#ri5)" stroke="#c77700" stroke-width="2" stroke-linejoin="round"/><rect x="10" y="46" width="44" height="7" rx="2" fill="#e08a00" stroke="#c77700" stroke-width="1.6"/><circle cx="32" cy="14" r="3.4" fill="#ef4444" stroke="#fff" stroke-width="1"/><circle cx="8" cy="20" r="3" fill="#60a5fa" stroke="#fff" stroke-width="1"/><circle cx="56" cy="20" r="3" fill="#a78bfa" stroke="#fff" stroke-width="1"/><circle cx="32" cy="40" r="4.4" fill="#ef4444" stroke="#fff" stroke-width="1.2"/>';
    return s + '</svg>';
  }
  /* ---------- подарки ---------- */
  const RAR = [{n:'Обычная награда',c:'#a9c4ff'}, {n:'Редкая награда',c:'#46b3ff'}, {n:'Эпическая награда',c:'#c06bff'}, {n:'Легендарная награда',c:'#ffd23a'}];
  function rarity(p) { p = +p; return p >= 20 ? 0 : p >= 6 ? 1 : p >= 1.5 ? 2 : 3; }
  var B = null;
  function bowSVG(c1, c2) { return '<path d="M120 80 C70 14 44 78 120 80Z" fill="url(#' + c1 + ')" stroke="' + c2 + '" stroke-width="2.2"/><path d="M120 80 C170 14 196 78 120 80Z" fill="url(#' + c1 + ')" stroke="' + c2 + '" stroke-width="2.2"/><path d="M120 80 C92 42 80 70 120 80Z" fill="rgba(255,255,255,.28)"/><path d="M120 80 L98 112 L110 112 L120 90 L130 112 L142 112Z" fill="url(#' + c1 + ')" stroke="' + c2 + '" stroke-width="1.8"/><circle cx="120" cy="80" r="10" fill="url(#' + c1 + ')" stroke="' + c2 + '" stroke-width="2.2"/><circle cx="117" cy="77" r="3" fill="#fff" opacity=".8"/>'; }
  // A perspective camera looks at two independent solids. Faces are measured in em
  // so the same projection fits the short side of the viewport.
  function crest() {
    return `<svg viewBox="-110 -85 220 170" class="nb-crest">
      <defs>
        ${lin('nb-foil',.25,1,[[0,'#fffedb'],[.25,'#fff173'],[.46,'#ffb11a'],[.5,'#fff5b1'],[.71,'#ffce17'],[1,'#da5200']])}
        ${lin('nb-ruby',0,1,[[0,'#f8f6ff'],[.31,'#90f4ff'],[.59,'#3c7bff'],[1,'#5510c8']])}
      </defs>
      ${[-1,1].map(d=>`<g transform="scale(${d} 1)" stroke="#341047" stroke-width="4" fill="url(#nb-foil)" stroke-linejoin="round">
        <path d="M17 -12Q63 -14 103 -42Q99 -18 88 -10L99 -12Q91 5 76 9L86 9Q73 30 35 33Z"/>
        <path d="M42 -1Q71 -4 88 -10M48 13L76 9" fill="none" stroke="#ae460b" stroke-width="3"/>
        <path d="M50 -15L95 -34L80 -19" fill="#ffffdd" stroke="none"/>
      </g>`).join('')}
      <path d="M-39 -29L-47 -70L-19 -52L0 -81L19 -52L47 -70L39 -29Z" stroke="#360f43" stroke-width="5" fill="url(#nb-foil)" stroke-linejoin="round"/>
      <path d="M0 -43L46 -25L40 21L0 62L-40 21L-46 -25Z" stroke="#29103d" stroke-linejoin="round" stroke-width="6" fill="url(#nb-foil)"/>
      <path d="M0 -33L36 -19L31 16L0 48L-31 16L-36 -19Z" fill="#271568" stroke="#8c4009" stroke-width="3"/>
      <path d="M0 -29L14 -5L33 2L15 10L0 39L-15 10L-33 2L-14 -5Z" fill="url(#nb-ruby)" stroke="#a8f4ff" stroke-width="3"/>
      <path d="M0 -28L0 4L-31 2L-14 -4Z" fill="#fff"/><path d="M0 4L15 10L0 39Z" fill="#58edff"/>
      <path d="M-22 -19L-19 -13L-13 -10L-19 -8L-22 -1L-24 -8L-31 -10L-24 -13Z" fill="white"/>
    </svg>`;
  }
  function parcel(mega) {
    const badge = `<svg class="nb-seal" viewBox="-54 -54 108 108" aria-hidden="true">
      <defs>
        ${lin('nb-coin',0,1,[[0,'#ffffcd'],[.47,'#ffe843'],[.5,'#ffb300'],[1,'#ff7500']])}
      </defs>
      <circle r="46" fill="#121039" stroke="#180d36" stroke-width="6"/>
      <circle r="41" fill="#392175" stroke="url(#nb-coin)" stroke-width="7"/>
      <image href="media/favicon.png" x="-37" y="-37" width="74" height="74"/></svg>`;
    function solid(lid) {
      const w=lid?2.16:2.02, d=lid?1.82:1.68, h=lid ? .53 : 1.29;
      const wall=(side,width,depth,angle)=>`<i class="nb-face ${side}" style="width:${width}em;height:${h}em;transform:rotateY(${angle}deg) translateZ(${depth/2}em) translate(-50%,-50%)"><i></i></i>`;
      return `<div class="nb-solid ${lid?'nb-lid':'nb-bin'}">
        ${wall('front',w,d,0)}${wall('right',d,w,90)}${wall('back',w,d,180)}${wall('left',d,w,-90)}
        <i class="nb-face roof" style="width:${w}em;height:${d}em;transform:rotateX(90deg) translateZ(${h/2}em) translate(-50%,-50%)"><i></i></i>
        <i class="nb-face base" style="width:${w}em;height:${d}em;transform:rotateX(-90deg) translateZ(${h/2}em) translate(-50%,-50%)"></i>
        ${lid?bow():mega?crest():badge}
      </div>`;
    }
    // Sweep each ribbon around a loop; every short panel has a different normal.
    function bow() {
      let html='<div class="nb-bow">';
      for(const dir of [-1,1]){
        const curve=a=>[dir*(.405-.405*Math.cos(a)), -.25+.25*Math.cos(a)+.21*Math.sin(a)];
        for(let i=0;i<32;i++) {
          const [x,y]=curve(i*Math.PI/16), [x1,y1]=curve((i+1)*Math.PI/16);
          const angle=Math.atan2(y1-y,x1-x);
          const lit=Math.cos(angle)*dir;
          const paint=lit>0?'#d86908':lit>-.32?'#ff9b08':lit>-.8?'#ffd524':'#fff496';
          html+=`<i style="width:${(Math.hypot(x1-x,y1-y)+.008).toFixed(4)}em;background:${paint};transform:translate3d(${x.toFixed(4)}em,${y.toFixed(4)}em,0) rotateZ(${angle.toFixed(4)}rad) rotateX(90deg) translateY(-50%)"></i>`;
        }
      }
      return html+'<b></b></div>';
    }
    return `<div class="nb-shadow"></div><div class="nb-camera"><div class="nb-float"><div class="nb-turn">
      ${solid(false)}${solid(true)}<div class="nb-beam"></div>
      </div></div></div>`;
  }
  function megaArt(locked) {
    return '<svg viewBox="0 0 240 240" class="mgs' + (locked ? ' lk' : '') + '"><defs><linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".55" stop-color="#ffc83a"/><stop offset="1" stop-color="#d98a00"/></linearGradient><linearGradient id="mg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9d5ff"/><stop offset=".5" stop-color="#a78bfa"/><stop offset="1" stop-color="#6d28d9"/></linearGradient><linearGradient id="mg5" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c4b5fd"/></linearGradient></defs>'
      + '<ellipse cx="120" cy="226" rx="86" ry="10" fill="rgba(0,0,0,.35)"/><rect x="48" y="112" width="144" height="110" rx="12" fill="url(#mg1)"/><rect x="107" y="112" width="26" height="110" fill="url(#mg2)"/><rect x="36" y="82" width="168" height="38" rx="10" fill="url(#mg1)"/><rect x="107" y="82" width="26" height="38" fill="url(#mg2)"/><rect x="40" y="86" width="160" height="6" rx="3" fill="rgba(255,255,255,.4)"/>'
      + bowSVG('mg5', '#6d28d9') + '<g fill="#fff6b0"><path d="' + starPath(36, 70, 9, 3.6) + '"/><path d="' + starPath(206, 60, 11, 4.4) + '"/><path d="' + starPath(26, 160, 6, 2.6) + '"/></g>' + (locked ? '<rect x="0" y="0" width="240" height="240" fill="rgba(8,16,40,.55)"/><g transform="translate(120 150)"><rect x="-20" y="-6" width="40" height="32" rx="6" fill="#cbd5e1" stroke="#475569" stroke-width="3"/><path d="M-12 -6 V-16 a12 12 0 0 1 24 0 V-6" fill="none" stroke="#cbd5e1" stroke-width="5"/><circle cx="0" cy="8" r="4" fill="#475569"/></g>' : '') + '</svg>';
  }
  function boxUI(mega) {
    const b=$('nyt-box');
    b.className=mega?'mega':'';
    b.innerHTML=`<div class="nb-light"></div><div class="rays" id="nb-rays"></div><div class="nb-dots"></div>
      <div class="glow" id="nb-glow"></div><div class="nb-snow">${FLAKES}</div>
      <button class="nyt-btn sm cl" id="nb-x" aria-label="Закрыть" onclick="NYT.boxClose()">✕</button>
      <div id="nb-heading">${mega?'Мега-подарок':'Звёздный подарок'}</div>
      <button aria-label="Распаковать" class="stage" id="nb-stage" onclick="NYT.boxTap()">${parcel(mega)}</button>
      <div class="cap" id="nb-cap"></div><div class="rw" id="nb-rw" aria-live="polite"></div>
      <div class="mg-res" id="nb-mg" aria-live="polite"></div><div class="flash" id="nb-flash"></div>`;
    b.classList.add('on');
    b.dropEnd=performance.now()+(mega?920:780);
    $('nb-stage').focus({preventScroll:true});
  }
  function cap(t, s) { var c = $('nb-cap'); if (c) c.innerHTML = t + (s ? '<small>' + s + '</small>' : ''); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function flash(ms) { var f = $('nb-flash'); if (!f) return; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = 'nytFlash ' + (ms || 800) + 'ms ease-out forwards'; }
  function confetti(n, col) {
    var b = $('nyt-box'), cs2 = [col, '#fff', '#ffd23a', '#7dffc6', '#ff7ad1', '#6ec8ff', '#ff5d6c'], i, c;
    for (i = 0; i < n; i++) { c = document.createElement('i'); c.className = 'nyt-conf' + (i % 3 === 0 ? ' st' : i % 3 === 1 ? ' ci' : ''); c.style.background = cs2[i % cs2.length]; var a = Math.random() * 6.283, d = 140 + Math.random() * Math.min(innerWidth, 520) * .6; c.style.setProperty('--dx', Math.cos(a) * d + 'px'); c.style.setProperty('--dy', (Math.sin(a) * d - 80) + 'px'); c.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg'); c.style.animationDelay = (Math.random() * .15) + 's'; b.appendChild(c); (function (q) { setTimeout(function () { if (q.parentNode) q.parentNode.removeChild(q); }, 1900); })(c); }
  }
  function openBox() {
    var m = me(); if (B || !m || m.boxes < 1 || S.busy) return; if (!whoId()) return toast(ERR.ny_auth);
    ensureUI(); closeSheet(); boxUI(false); B = { step: 0, res: null, owner: whoId(), test: isTest(), fast: document.documentElement.dataset.quality==='eco' || matchMedia('(prefers-reduced-motion: reduce)').matches, mega: false };
    $('nyt-box').style.setProperty('--rc', '#ffd27a'); ac();
    cap('Нажми, чтобы открыть', 'Один подарок · одна награда'); SND.sparkle();
  }
  function openMega() {
    var m = me(); if (B || !m || m.mega < 1 || S.busy) return; if (!whoId()) return toast(ERR.ny_auth);
    ensureUI(); closeSheet(); boxUI(true); B = { step: 0, res: null, owner: whoId(), test: isTest(), fast: document.documentElement.dataset.quality==='eco' || matchMedia('(prefers-reduced-motion: reduce)').matches, mega: true };
    $('nyt-box').style.setProperty('--rc', '#ffd23a'); ac();
    $('nb-glow').style.opacity = '.6'; $('nb-rays').style.opacity = '1';
    cap('Нажми, чтобы открыть','Внутри гарантированное зелье'); SND.fanfare(false);
  }
  function tierOf(r) {
    if(r.bonus)return 1;
    if(r.k==='manual')return 3;
    const floor=r.k==='item'?2:r.k==='potion'?(+r.mult>=5?3:+r.mult>=3?2:1):0;
    return Math.max(floor,rarity(r.p));
  }
  function tierFx(tier) {
    const b=$('nyt-box');
    b.dataset.tier=tier;
    b.style.setProperty('--rc',RAR[tier].c);
  }
  function resetBox() {
    const b=$('nyt-box');
    b.className='';b.innerHTML='';delete b.dataset.tier;B=null;
  }
  function boxClose() {
    if(!B || B.step>0 && B.step<4)return;
    resetBox(); load();refreshBalance();
  }
  async function boxTap() {
    if(!B || B.step!==0)return;
    const run=B, b=$('nyt-box');
    run.step=1; S.seq++;
    $('nb-stage').disabled=true;$('nb-x').hidden=true;
    if(!run.fast && performance.now()<b.dropEnd)await wait(b.dropEnd-performance.now());
    if(B!==run)return;
    if(run.owner!==whoId() || run.test!==isTest()){
      resetBox();load();return toast('Профиль изменился. Открой подарок заново.');
    }
    b.classList.add('winding');
    SND.tap(0);
    SND.riser(run.fast ? .2 : 1.1);
    cap(run.mega?'Заряжаем кристалл…':'Лови звезду!');
    // The animation and exactly one server roll start on the same tap.
    try {
      [run.res]=await Promise.all([
        rpc(run.mega?'ny_open_mega':'ny_open_box',{p_test:run.test}),
        wait(run.fast?0:1000)
      ]);
      if(!run.res || (run.mega && !run.res.items?.length))throw Error('Проверь инвентарь подарков');
    }catch(error){run.err=error;return failBox();}
    run.items=run.mega?run.res.items:[run.res];
    const peak=Math.max(...run.items.map(tierOf)), tier=run.mega?Math.max(2,peak):peak;
    run.step=2; tierFx(tier);
    b.classList.add('charged');
    SND.tap(1);
    if(tier>1)SND.sparkle();
    cap(run.mega?'Раскрываем созвездие!':['Готово!','Редкая!','Эпическая!','Легендарная!'][tier]);
    if(!run.fast) {
      await wait(340+120*tier);
      if(tier>=2 || run.mega) {
        b.classList.add('supernova');SND.riser(.48);SND.tap(2);
        await wait(tier===3?615:345);
      }
    }
    run.step=3;b.classList.add('launched');SND.boom();
    if(!run.fast){
      confetti(20+14*tier,RAR[tier].c);
      await wait(230);flash(380);await wait(150);
    }
    b.classList.remove('charged','supernova');
    b.classList.add('revealed');
    if(run.owner!==whoId() || run.test!==isTest()){resetBox();load();return;}
    run.step=4; run.index=-1;
    const m=me(), man=run.items.find(item=>item.prize);
    if(m){
      if(run.mega && run.res.megas!=null)m.mega=run.res.megas;
      if(!run.mega && run.res.boxes!=null)m.boxes=run.res.boxes;
      if(man){S.prizes=null;loadPrizes();m.prizes=(m.prizes||0)+1;}
    }
    renderHud();paintDock();refreshBalance();
    nextLoot();
  }

  const titles={gold:'Золотые звёзды',blue:'Синие звёзды',xp:'Синие звёзды',tickets:'Билеты',
    potion:'Звёздное зелье',item:'Новый образ',manual:'Особый приз'};
  function itemName(r) {
    const o=rwInfo(r);
    if(r.k==='potion')return multTxt(r.mult)+'  ·  '+mins(r.minutes);
    if(r.n!=null)return '+'+fmt(r.n);
    return o.name;
  }
  // Cosmetic previews use the shop's profile renderer, without equipping the prize.
  async function previewLook(container,r) {
    const p=me(), owner=whoId();
    if(!p)return;
    const id=r.item||(cfg().rw||[]).find(d=>d.k==='item' && d.name===r.name)?.item;
    const available=()=>container.isConnected && whoId()===owner;
    const preview=it=>{
      if(!available())return;
      if(window.LAVKA?.rewardCard)container.innerHTML=window.LAVKA.rewardCard(it,p);
      else container.innerHTML='<div class="czp czp-bg"><b>'+esc(p.name)+'</b></div>';
    };
    try {
      const match=i=>id ? String(i.id)===String(id) : !!r.name && i.name===r.name;
      let it=S.shop?.find(match) || (id && window.LAVKA?._L?.byId?.[id]);
      if(!it){
        if(!S.catalog)S.catalog=rpc('shop_catalog').catch(()=>{S.catalog=null;return [];});
        it=(await S.catalog)?.find(match);
      }
      if(!it && !isTest() && available()){
        const inventory=p.guest?await rpc('shop_guest_inv',{p_guest:p.id}):await rpc('shop_my');
        it=inventory?.items?.find(match);
      }
      if(!available())return;
      preview(it);
      if(!it)container.insertAdjacentHTML('beforeend','<small>Оформление пока недоступно для просмотра</small>');
    }catch(_){if(available())container.textContent='Не удалось загрузить примерку';}
  }
  function paintLoot(el,r,thumb=false) {
    if(r.k==='item')return previewLook(el,r);
    if(!window.NYLoot){el.innerHTML=rwIcon(r.k,r);return;}
    const canvas=el.appendChild(document.createElement('canvas'));
    canvas.setAttribute('aria-hidden','true');
    window.NYLoot.show(canvas,r,tierOf(r),B.fast||thumb,thumb);
  }
  function counter(el,n) {
    const start=performance.now();
    function step(t) {
      if(!el.isConnected)return;
      const u=clamp((t-start)/570,0,1);
      el.textContent='+'+fmt(Math.round(n*(1-(1-u)**3)));
      if(u<1)requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function nextLoot(all=false) {
    if(!B || B.step!==4 || B.summary)return;
    const run=B;
    if(run.index>=0 && (!run.mega || (!all && !run.fast && performance.now()-run.shown<270)))return;
    if(all || run.index+1>=run.items.length)return megaFinale();
    const r=run.items[++run.index],o=rwInfo(r),tier=tierOf(r);
    run.shown=performance.now();
    const card=$('nb-rw'), m=me(), len=run.items.length;
    const left=len-run.index-1;
    tierFx(tier);
    const heading=r.k==='item' && r.dupe?'Повторный предмет':titles[r.k]||'Приз';
    const test=isTest()?'Репетиция · без выдачи':r.k==='manual'?'Сертификат в разделе «Мои призы»':o.desc;
    const odds=(Number.isFinite(+r.p)?(+r.p).toLocaleString('ru-RU',{maximumFractionDigits:3})+'%':'')+
      (r.via==='cosmetic' && Number.isFinite(+r.sub_p)?' · внутри косметики '+(+r.sub_p).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%':'');
    const buttons=run.mega
      ? btn(left?'Дальше  ·  '+left:'К итогам','NYT.nextLoot()','gold')+(left?btn('Показать всё','NYT.nextLoot(true)','skip-all'):'')
      : btn('Забрать','NYT.boxClose()')+(r.prize?btn('Сертификат','NYT.boxClose();NYT.cert('+Number(r.prize)+')','gold'):m?.boxes>0?btn('Ещё ('+m.boxes+')','NYT.boxAgain()','gold'):'');
    card.innerHTML='<div class="loot-reveal">'+
      '<div class="loot-band">'+(run.mega?'МЕГА  ·  '+(run.index+1)+' / '+len+'  ✦  ':'')+(r.bonus?'Бонус':RAR[tier].n)+'</div>'+
      '<h2 class="rt">'+heading+'</h2>'+
      '<div class="loot-scene"><i></i><i></i><div class="loot-art '+(r.k==='item'?'loot-look':'')+'"></div></div>'+
      '<div class="loot-count">'+itemName(r)+'</div><div class="loot-note">'+test+'</div>'+
      (!run.mega && odds?'<small class="loot-chance">Шанс выпадения '+odds+'</small>':'')+
      '<div class="btns">'+buttons+'</div></div>';
    card.classList.add('on'); card.scrollTop=0;
    if(!cosmeticReel(run,r,card))paintLoot(card.querySelector('.loot-art'),r);
    if(r.n!=null && !run.fast)counter(card.querySelector('.loot-count'),+r.n);
    if(!run.fast && tier>0){
      confetti(8+tier*8,RAR[tier].c);
      if(tier===3 && run.index>0)flash(260);
    }
    if(tier>1)SND.fanfare(true);else SND.chime();
    if(tier>=2)setTimeout(()=>{if(B===run && run.items[run.index]===r)SND.sparkle();},390);
    card.querySelector('button').focus({preventScroll:true});
  }
  // Second roulette animation: names flip by, then the cosmetic chosen by the server is shown.
  function cosmeticReel(run,r,card) {
    if(r.via!=='cosmetic' || run.fast)return false;
    const names=cosmeticPool(cfg()).map(x=>x.name).filter(Boolean);
    const count=card.querySelector('.loot-count'), note=card.querySelector('.loot-note'), art=card.querySelector('.loot-art');
    if(names.length<2 || !count || !note || !art)return false;
    const finalName=count.innerHTML, finalNote=note.innerHTML, delays=[55,55,55,65,75,90,110,135,165,205,255,320];
    note.textContent='Вторая рулетка…';
    let i=0;
    const alive=()=>B===run && run.items[run.index]===r && card.isConnected;
    const tick=()=>{
      if(!alive())return;
      if(i>=delays.length){
        count.innerHTML=finalName; note.innerHTML=finalNote;
        paintLoot(art,r); SND.chime(); return;
      }
      count.textContent=names[(i*7+3)%names.length];
      SND.tap(0);
      setTimeout(tick,delays[i++]);
    };
    tick();
    return true;
  }
  function megaFinale() {
    const run=B;
    run.summary=true;
    $('nb-rw').classList.remove('on'); $('nb-rw').replaceChildren();
    const g=$('nb-mg'), man=run.items.find(i=>i.prize);
    tierFx(3);
    const singles=run.items.filter(r=>!r.bonus && r.k!=='item');
    const wide=singles.length%2 ? singles.at(-1) : null;
    const cards=run.items.map((r,i)=>{
      const look=r.k==='item';
      return '<div class="mg-c'+(r.bonus?' bonus':'')+(look?' mg-look':r===wide?' mg-wide':'')+'" style="--rc:'+RAR[tierOf(r)].c+';animation-delay:'+i*.055+'s">'+
        '<div class="mi"></div><b>'+(r.bonus?'Бонус · ':'')+rwInfo(r).name+'</b></div>';
    });
    g.innerHTML='<div class="mg-t">Твои награды<small>Мега-подарок  ·  '+run.items.length+'</small></div><div class="mg-grid">'+cards.join('')+
      '</div><div id="nb-mgb" class="btns">'+
      (man?btn('Открыть сертификат','NYT.boxClose();NYT.cert('+Number(man.prize)+')','gold'):'')+
      btn('Забрать всё','NYT.boxClose()','gold')+(me()?.mega>0?btn('Ещё мега-подарок','NYT.megaAgain()'):'')+'</div>';
    g.classList.add('on');
    g.querySelectorAll('.mi').forEach((el,i)=>paintLoot(el,run.items[i],true));
    g.querySelector('button').focus({preventScroll:true});SND.fanfare(true);
  }
  function failBox() {const error=B.err;resetBox();toast(errText(error));load();}
  function boxAgain() {if(B?.step===4){resetBox();openBox();}}
  function megaAgain() {if(B?.step===4){resetBox();openMega();}}

  function rwInfo(r) {
    var o = { name: '', desc: '' };
    if (r.k === 'xp') { o.name = '+' + fmt(r.n) + ' синих звёзд'; o.desc = 'Для повышения уровня'; }
    else if (r.k === 'gold') { o.name = '+' + fmt(r.n) + ' золотых звёзд'; o.desc = 'Уже на твоём счёте'; }
    else if (r.k === 'blue') { o.name = '+' + fmt(r.n) + ' синих звёзд'; o.desc = 'Уже на твоём счёте'; }
    else if (r.k === 'tickets') { o.name = '+' + fmt(r.n) + ' билетов'; o.desc = 'Уже на твоём счёте'; }
    else if (r.k === 'potion') { o.name = 'Зелье ' + multTxt(r.mult) + ' на ' + mins(r.minutes); o.desc = 'Активируй в «Подарках» перед мини-игрой'; }
    else if (r.k === 'item') { o.name = esc(r.name || 'Эксклюзивная косметика'); o.desc = (r.via === 'cosmetic' ? '🎨 Вторая рулетка выбрала этот предмет. ' : '') + (r.dupe ? 'Она у тебя уже есть — держи ' + fmt(r.dupe) + ' ✨ взамен' : (me() && me().guest ? 'Сохранено у гостя. Надеть можно после входа в аккаунт.' : 'В твоей коллекции. Примерка не меняет профиль.')); }
    else { o.name = esc(r.label || 'Особый приз'); o.desc = 'Приз выдаст администратор — он свяжется с тобой'; }
    return o;
  }

  /* ---------- АДМИНКА (вкладка «🎄 Ёлочка» в панели бога) ---------- */
  CSS += '\n.nyt-rwr{border:1px solid rgba(128,128,128,.4);border-radius:12px;padding:8px;margin-bottom:8px}.nyt-rwr.off{opacity:.5}.nyt-g2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}'
    + '.nyt-pc{font:800 13px system-ui;color:#d97706;min-width:58px;text-align:right}.nyt-ata{width:100%;min-height:78px;box-sizing:border-box;border-radius:10px;padding:8px;font:600 13px/1.4 system-ui;resize:vertical}'
    + '.nyt-st{display:grid;grid-template-columns:1fr 1fr;gap:6px}.nyt-st div{border:1px solid rgba(128,128,128,.35);border-radius:10px;padding:6px 8px;font:600 12px system-ui}.nyt-st b{display:block;font:800 16px system-ui}'
    + '.nyt-cos-r{display:grid;grid-template-columns:minmax(0,1fr) 62px 54px auto;gap:6px;align-items:center;margin-top:6px}.nyt-cos-r.off{opacity:.5}.nyt-cos-r select,.nyt-cos-r input[type=number]{width:100%;min-width:0;box-sizing:border-box}.nyt-cos-b{display:flex;gap:4px;align-items:center}.nyt-cos summary{cursor:pointer}'
    + '.nyt-dirty{border:1px solid #f59e0b;background:rgba(245,158,11,.15);border-radius:10px;padding:8px;margin-bottom:8px;font:700 12px system-ui}';
  var KIND = { xp: '🔵 Синие звёзды', gold: '✨ Золотые звёзды', blue: '★ Синие звёзды', tickets: '🎟️ Билеты', potion: '🧪 Зелье', item: '🎨 Косметика', cosmetic: '🎨 Косметика · вторая рулетка', manual: '👑 Ручной приз (Boosty)' };
  var NUMK = ['toy_count', 'toy_price', 'toy_limit', 'star_goal', 'star_min', 'box_price', 'box_daily', 'gift_boxes', 'dupe_stars', 'keep_days', 'mega_gold', 'mega_rolls', 'gift_megas', 'box_pack_size', 'box_pack_price', 'px', 'py'];
  function fixAd() {
    const labels=new Map([['Опыт','Синие звёзды'],['Много опыта','Много синих звёзд'],['Гора опыта','Гора синих звёзд']]);
    for(const r of S.ad.rewards||[]){
      r.mw ??= r.w;
      if(r.k==='xp' && labels.has(r.label))r.label=labels.get(r.label);
    }
    S.ad.mega_rolls ??= 5;
    S.ad.mega_gold ??= 3000;
    S.ad.gift_megas ??= 1;
    S.ad.box_pack_size ??= 0;
    S.ad.box_pack_price ??= 0;
    S.ad.cosmetics=(Array.isArray(S.ad.cosmetics)?S.ad.cosmetics:[]).map(x=>({item:x.item||'',name:x.name||'',w:+x.w>=0?+x.w:1,on:x.on!==false}));
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function dtv(iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return ''; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dtIso(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
  function adSw(on, label, onch, sub) { return '<label class="rfa-sw"><input type="checkbox" ' + (on ? 'checked ' : '') + 'onchange="' + onch + '"><i></i><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>'; }
  function adNum(key, label, hint, step) { var v = S.ad[key]; return '<div class="rfa-f"><label>' + label + '</label><input type="number" inputmode="decimal" ' + (step ? 'step="' + step + '" ' : '') + 'value="' + esc(v == null ? '' : v) + '" oninput="NYT.a.set(\'' + key + '\',this.value)">' + (hint ? '<small>' + hint + '</small>' : '') + '</div>'; }
  function adDt(key, label, hint) { return '<div class="rfa-f"><label>' + label + '</label><div class="rfa-row"><input type="datetime-local" style="flex:1" value="' + dtv(S.ad[key]) + '" onchange="NYT.a.dt(\'' + key + '\',this.value)"><button class="btn small" onclick="NYT.a.dtNow(\'' + key + '\')">Сейчас</button><button class="btn small" onclick="NYT.a.dt(\'' + key + '\',\'\')">✕</button></div>' + (hint ? '<small>' + hint + '</small>' : '') + '</div>'; }
  function eligible(r,guest){
    return r.on!==false && (!guest || ['gold','potion','item','cosmetic','manual'].includes(r.k));
  }
  // Probability of at least one copy per gift, including the final potion.
  function odds(rows,r,count,guest){
    if(!eligible(r,guest))return {normal:0,mega:0};
    const weight=(x,mega)=>Math.max(0,Number(mega?(x.mw??x.w):x.w)||0);
    const n=clamp(Math.round(+count||1),1,12)-1;
    const w=weight(r,false), mw=weight(r,true);
    if(r.k==='manual')return {normal:w,mega:n?mw:0};
    let tot=0,mt=0,pt=0,pct=0,mp=0;
    for(const x of rows){
      if(!eligible(x,guest))continue;
      if(x.k==='manual'){pct+=weight(x,false);mp+=weight(x,true);continue;}
      tot+=weight(x,false);mt+=weight(x,true);
      if(x.k==='potion')pt+=weight(x,true);
    }
    const p=mt?mw/mt:0;
    const missRegular=n?(1-p*Math.max(0,1-mp/100))*Math.pow(1-p,n-1):1;
    const missPotion=r.k==='potion'&&pt?1-mw/pt:1;
    return {normal:tot?w/tot*Math.max(0,100-pct):0,mega:r.guaranteed?100:100*(1-missRegular*missPotion)};
  }
  function percent(p){
    if(p>0&&p<.001)return '‹0,001%';
    if(p<100&&p>99.999)return '›99,999%';
    return (+p.toFixed(3)).toLocaleString('ru-RU')+'%';
  }
  function oddsInfo(r){
    const show=g=>{const o=odds(S.ad.rewards,r,S.ad.mega_rolls,g);return percent(o.normal)+' / '+percent(o.mega);};
    return 'Игрок '+show(false)+' · Гость '+show(true);
  }
  function rwEV() {
    const c=S.ad,cur=c.currency==='blue'?'blue':'gold';
    return (c.rewards||[]).reduce((sum,r)=>sum+(r.k===cur?odds(c.rewards,r,c.mega_rolls,false).normal/100*((+r.min+(+r.max||+r.min))/2):0),0);
  }
  function evText() { var ev = rwEV(), pr = +S.ad.box_price || 0; return 'В среднем лутбокс возвращает <b>' + fmt(ev) + '</b> ' + (S.ad.currency === 'blue' ? '★' : '✨') + ' из ' + fmt(pr) + (pr ? ' (' + Math.round(ev / pr * 100) + '%)' : '') + (ev > pr && pr ? ' — <b style="color:#dc2626">выгоднее, чем цена! звёзды можно «печатать»</b>' : '') + ' <small>(без синих звёзд, билетов, зелий и косметики)</small>'; }
  // ----- Cosmetic pool (second roulette) -----
  function cosPool() { return S.ad.cosmetics || (S.ad.cosmetics = []); }
  function cosShare(i) {
    const a=cosPool(), tot=a.reduce((t,x)=>t+(x.on!==false?Math.max(0,+x.w||0):0),0), x=a[i];
    return x && x.on!==false && tot ? 100*Math.max(0,+x.w||0)/tot : 0;
  }
  function cosmeticPoolHtml() {
    const a=cosPool();
    let h='<div style="grid-column:1/3"><details class="nyt-cos" data-winter="cos"'+(S.expanded&&S.expanded.cos?' open':'')+'><summary><b>🎨 Какая косметика и с каким шансом ('+a.length+')</b></summary>'+
      '<div class="rfa-note" style="margin-top:6px">Когда в подарке выпадает «Косметика», запускается вторая рулетка и выбирает один предмет отсюда по весам. Например, вес 1 и вес 3 дают 25% и 75%. Если предмет уже есть у игрока, он получает золотые звёзды вместо него (настройка «Если косметика уже есть»).</div>';
    a.forEach((x,i)=>{
      const opts=(S.shop||[]).map(it=>'<option value="'+esc(it.id)+'" '+(String(it.id)===String(x.item)?'selected':'')+'>'+esc(it.name||it.id)+(it.kind?' · '+esc(it.kind):'')+'</option>').join('');
      h+='<div class="nyt-cos-r'+(x.on===false?' off':'')+'">'+
        (S.shop?'<select onchange="NYT.a.cosItem('+i+',this)"><option value="">— выбери —</option>'+opts+(x.item&&!(S.shop||[]).some(it=>String(it.id)===String(x.item))?'<option value="'+esc(x.item)+'" selected>'+esc(x.name||x.item)+'</option>':'')+'</select>':'<span>'+esc(x.name||'…')+'</span>')+
        '<input type="number" inputmode="decimal" step="any" min="0" value="'+esc(x.w)+'" title="вес" oninput="NYT.a.cos('+i+',\'w\',this.value)">'+
        '<b class="nyt-pc" id="nyt-cs'+i+'">'+percent(cosShare(i))+'</b>'+
        '<span class="nyt-cos-b"><label title="Включена"><input type="checkbox" '+(x.on!==false?'checked ':'')+'onchange="NYT.a.cos('+i+',\'on\',this.checked)"></label><button class="btn small" aria-label="Убрать предмет" onclick="NYT.a.cosDel('+i+')">🗑</button></span></div>';
    });
    if(!a.length)h+='<div class="rfa-note" style="margin-top:6px">Список пуст — добавь хотя бы один предмет, иначе косметика не сможет выпасть.</div>';
    h+='<div class="rfa-row" style="margin-top:8px">'+(S.shop?'<button class="btn small" onclick="NYT.a.cosAdd()">➕ Добавить предмет</button>':'<button class="btn small" onclick="NYT.a.shop()">Загрузить каталог лавки</button>')+'</div></details></div>';
    return h;
  }
  function rwRow(r, i) {
    const k=r.k;
    let h=`<div class="nyt-rwr${r.on===false?' off':''}"><div class="rfa-row">
      ${adSw(r.on!==false,KIND[k]||esc(k),'NYT.a.rw('+i+',\'on\',this.checked)')}
      <button class="btn small" aria-label="Удалить награду" onclick="NYT.a.rwDel(${i})">🗑</button></div>
      <div class="nyt-pc" id="nyt-pc${i}">${oddsInfo(r)}</div><div class="nyt-g2">`;
    function f(key, label, step) { return '<div class="rfa-f" style="margin:0"><label>' + label + '</label><input type="number" inputmode="decimal" step="' + (step || 1) + '" value="' + esc(r[key] == null ? '' : r[key]) + '" oninput="NYT.a.rw(' + i + ',\'' + key + '\',this.value)"></div>'; }
    if (k === 'xp' || k === 'gold' || k === 'blue' || k === 'tickets') h += f('min', 'от') + f('max', 'до');
    else if (k === 'cosmetic') h += cosmeticPoolHtml();
    else if (k === 'potion') h += f('mult', 'Множитель от 1,5 до 5', .1) + f('min', 'Минут от 1 до 960');
    else if (k === 'item') {
      var opts = (S.shop || []).map(function (it) { return '<option value="' + esc(it.id) + '" ' + (String(it.id) === String(r.item) ? 'selected' : '') + '>' + esc(it.name || it.id) + (it.kind ? ' · ' + esc(it.kind) : '') + '</option>'; }).join('');
      h += '<div class="rfa-f" style="margin:0;grid-column:1/3"><label>Вещь из лавки</label>' + (S.shop ? '<select onchange="NYT.a.rwItem(' + i + ',this)"><option value="">— выбери —</option>' + opts + '</select>' : '<button class="btn small" onclick="NYT.a.shop()">Загрузить каталог лавки</button>') + '<small>id: ' + esc(r.item || '—') + '</small></div>';
    }
    h += '<div class="rfa-f" style="margin:0;grid-column:1/3"><label>Название (видят игроки)</label><input type="text" maxlength="60" value="' + esc(r.label || '') + '" oninput="NYT.a.rw(' + i + ',\'label\',this.value)"></div>' ;
    const unit=k==='manual'?'шанс, %':'вес';
    h+=f('w','Обычный · '+unit,'any')+f('mw','Мега · '+unit,'any')+'</div>';
    if(k!=='manual' && k!=='cosmetic')h+=adSw(!!r.guaranteed,'Гарантировать в мега-подарке',"NYT.a.rw("+i+",'guaranteed',this.checked)",
      eligible({k},true)?'Дополнительная награда даже при нулевом весе':'Только для игроков с аккаунтом');
    h+='</div>';
    return h;
  }
  function prizeRow(p, act) {
    return '<div class="rfa-row" style="margin-bottom:6px;align-items:flex-start"><span style="flex:1"><b>' + esc(p.n) + '</b>' + (p.guest ? ' <small>(гость)</small>' : '') + ' — ' + esc(p.label) + '<br><small>ID ' + esc(p.uid) + ' · код <b>' + esc(p.code) + '</b> · ' + new Date(p.at).toLocaleString('ru-RU') + (p.status === 'done' ? ' · ✅ выдано' : '') + '</small></span>' + (act ? '<button class="btn small" onclick="NYT.a.prize(' + p.id + ')">✅ Выдано</button>' : '') + '</div>';
  }
  function admBody() {
    if (S.admErr) return '<div class="rfa-box"><div class="rfa-note">⚠️ ' + esc(S.admErr) + '<br>Проверь подключение к Supabase и права доступа.</div><button class="btn small" onclick="NYT.a.reload()">Повторить</button></div>';
    if (!S.ad) return '<div class="rfa-box"><div class="rfa-note">Загрузка…</div></div>';
    var c = S.ad, st = S.adm.stats || {}, ph = phase(), N = +c.toy_count || 0, total = N * (+c.toy_price || 0) + (+c.star_goal || 0), cur = c.currency === 'blue' ? '★' : '✨';
    var PHN = { hidden: '🙈 ещё не началась', active: '🔥 идёт', ended: '⏳ завершается (ёлочка ещё в космосе)', gone: '💫 улетела' };
    var h = '';
    h += '<div class="rfa-box rfa-hero"><div class="admin-section-title">🎄 Новогодняя ёлочка</div>'
      + '<div class="nyt-st"><div>Сейчас<b>' + (PHN[ph] || ph) + '</b></div><div>Игрушек<b>' + (st.toys || 0) + ' / ' + N + '</b></div><div>Фонд звезды<b>' + fmt(st.fund) + ' / ' + fmt(c.star_goal) + '</b></div><div>Игроков участвует<b>' + (st.players || 0) + '</b></div>'
      + '<div>Открыто лутбоксов<b>' + (st.boxes_open || 0) + '</b></div><div>Куплено лутбоксов<b>' + (st.boxes_buy || 0) + '</b></div></div>'
      + '<div class="rfa-note" style="margin-top:6px">Вся ёлочка целиком стоит <b>' + fmt(total) + '</b> ' + cur + ' (' + N + ' игрушек × ' + fmt(c.toy_price) + ' + звезда ' + fmt(c.star_goal) + ').</div>'
      + (S.test ? '<button class="btn primary rfa-big rfa-tbig" onclick="NYT.test(false)">🧪 Выйти из тест-режима</button>' : '<button class="btn primary rfa-big rfa-tbig" onclick="NYT.a.testOn()">🧪 Открыть тестовую ёлочку</button>')
      + '</div>';
    if (S.dirty) h += '<div class="nyt-dirty">⚠️ Есть несохранённые изменения</div>';
    h += '<button class="btn primary rfa-big" onclick="NYT.a.save()">💾 Сохранить все настройки ёлочки</button>';
    h += '<div class="rfa-box"><div class="admin-section-title">🧪 Тест-режим</div><div class="rfa-note">У двух создателей общая тестовая ёлочка. Настройки расписания и наград общие с основным событием. В тесте звёзды не списываются, награды не выдаются, зелья не влияют на настоящие игры. Нажми «Открыть тестовую ёлочку» или используй кнопки ниже.</div>'
      + '<div class="rfa-row" style="flex-wrap:wrap;margin-top:6px"><button class="btn small" onclick="NYT.a.tst(\'fill_toys\')">🎀 Развесить все игрушки</button><button class="btn small" onclick="NYT.a.tst(\'fill_star\')">⭐ Наполнить звезду</button><button class="btn small" onclick="NYT.a.tst(\'boxes\')">🎁 +5 лутбоксов</button><button class="btn small" onclick="NYT.a.tst(\'mega\')">🎁✨ +1 мега-подарок</button><button class="btn small" onclick="NYT.a.tst(\'potions\')">🧪 Все зелья</button><button class="btn small" onclick="NYT.a.tst(\'unclaim\')">↩ Сбросить подарок и усиление</button><button class="btn small" onclick="NYT.a.tst(\'wipe\')">🧹 Очистить тест</button><button class="btn small" onclick="NYT.a.arrive()">🚀 Показать прилёт</button><button class="btn small" onclick="NYT.a.leave()">💫 Показать отлёт</button></div>'
      + '<div class="rfa-note" style="margin-top:6px">Тестовых игрушек: ' + (st.test_toys || 0) + ', в звезде: ' + fmt(st.test_fund) + '.</div></div>';
    h += '<div class="rfa-box"><div class="admin-section-title">📅 Расписание</div>'
      + adDt('start_at', '🚀 Ёлочка прилетает', 'до этого момента её видят только админы в тесте')
      + adDt('gift_at', '🎁 Новогодний подарок всем (когда можно забрать)', 'например 1 января 00:00; подарок получают только если ёлочка полностью наряжена')
      + adDt('end_at', '🏁 Конец ивента', 'после этого наряжать и покупать нельзя, но подарки открываются')
      + adDt('leave_at', '💫 Ёлочка улетает', 'сколько она ещё пробудет в космосе после конца — ставь позже конца ивента')
      + adNum('keep_days', 'Сколько дней после отлёта можно открывать лутбоксы и пить зелья', '') + '</div>';
    h += '<div class="rfa-box"><div class="admin-section-title">🎀 Игрушки, звезда и лутбоксы</div>'
      + '<div class="rfa-note">Игроки тратят золотые звёзды ✨.</div>'
      + adNum('toy_count', 'Сколько игрушек на ёлочке (мест)', '1–120') + adNum('toy_price', 'Цена одной игрушки', '') + adNum('toy_limit', 'Сколько игрушек может повесить один игрок', '0 — без ограничений')
      + adNum('star_goal', 'Общий фонд звезды-макушки', 'складываются взносы всех игроков') + adNum('star_min', 'Минимальный взнос в звезду', '')
      + adNum('box_price', 'Цена лутбокса (после полного наряда)', '') + adNum('box_daily', 'Лимит покупок лутбоксов на игрока в день', '0 — без ограничений') + adNum('box_pack_size', 'Пакет лутбоксов: сколько штук', 'например 5. 0 — пакеты выключены') + adNum('box_pack_price', 'Пакет лутбоксов: цена за весь пакет', 'должна быть меньше, чем штуки по отдельности')
      + adNum('gift_megas', 'Сколько мега-подарков получает каждый в Новый год', '0–12') + adNum('gift_boxes', 'Сколько обычных подарков (лутбоксов) получает каждый в Новый год', '') + adNum('dupe_stars', 'Если косметика уже есть — дать золотых звёзд', '') + adNum('mega_gold', 'Мега-подарок: гарантированные золотые звёзды', 'всегда падают первой наградой') + adNum('mega_rolls', 'Мега-подарок: сколько случайных наград внутри', '1–12, включая гарантированное зелье. Подписка Boosty выпадает максимум один раз') + '<div class="rfa-note">Новогодний подарок = мега-подарки + обычные лутбоксы каждому игроку. Его можно забрать только после даты раздачи и если ёлочка полностью наряжена.</div></div>';
    h += '<div class="rfa-box"><div class="admin-section-title">📍 Где ёлочка</div>' + adSw(c.pauto !== false, 'В центре космоса', 'NYT.a.set(\'pauto\',this.checked,1)', 'иначе — там, куда поставите кнопкой ниже')
      + '<div class="rfa-row"><button class="btn small" onclick="NYT.a.here()">📍 Сюда (центр экрана)</button><button class="btn small" onclick="NYT.go()">🎯 Показать, где она</button></div></div>';
    h += '<div class="rfa-box"><div class="admin-section-title">🎁 Награды и шансы</div><div class="rfa-note">Проценты показывают шанс получить награду хотя бы раз за подарок (обычный / мега). Увеличивай вес, чтобы награда выпадала чаще. Ноль отключает случайное выпадение. Для гарантии без повторов поставь вес мега на 0 и включи гарантию.<br><b>Boosty и другие ручные призы</b> задаются в процентах на весь подарок. Разыгрываются один раз, в мега с одним слотом выпадает только зелье.</div><div class="rfa-note" id="nyt-ev">' + evText() + '</div><div style="margin-top:8px">';
    (c.rewards || []).forEach(function (r, i) { h += rwRow(r, i); });
    h += '</div><div class="rfa-row" style="flex-wrap:wrap"><select id="nyt-addk"><option value="xp">🔵 Синие звёзды</option><option value="gold">✨ Золотые звёзды</option><option value="tickets">🎟️ Билеты</option><option value="potion">🧪 Зелье</option><option value="item">🎨 Одна конкретная косметика</option><option value="cosmetic">🎨 Косметика · вторая рулетка</option><option value="manual">👑 Ручной приз</option></select><button class="btn small" onclick="NYT.a.rwAdd()">➕ Добавить</button><button class="btn small" onclick="NYT.a.rwReset()">↺ Как в начале</button></div>'
      + '<div class="rfa-note" style="margin-top:6px">«Ручной приз» (подписка Boosty) выдаётся вручную — игрок попадает в список ниже.</div></div>';
    var pz = S.adm.prizes || [], pnd = pz.filter(function (p) { return p.status !== 'done'; }), dn = pz.filter(function (p) { return p.status === 'done'; });
    h += '<div class="rfa-box"><div class="admin-section-title">👑 Ручные призы (ждут выдачи: ' + pnd.length + ')</div><div class="rfa-note">У каждого приза есть код сертификата — игрок (даже гость) может показать его в любой момент. Впиши код сюда, чтобы проверить.</div>'
      + '<div class="rfa-row" style="margin:8px 0"><input type="text" id="nyt-pf" placeholder="Код, напр. 6D5C-8B81" maxlength="12" style="flex:1;text-transform:uppercase"><button class="btn small" onclick="NYT.a.find()">🔍 Проверить</button></div><div id="nyt-pfr"></div>';
    if (!pnd.length) h += '<div class="rfa-note">Невыданных призов нет.</div>';
    pnd.forEach(function (p) { h += prizeRow(p, true); });
    if (dn.length) h += '<details style="margin-top:8px"><summary><b>Уже выдано (' + dn.length + ')</b></summary>' + dn.map(function (p) { return prizeRow(p, false); }).join('') + '</details>';
    h += '</div><div class="rfa-box"><div class="admin-section-title">🎁 Выдать подарки игроку</div><div class="rfa-note">Ник игрока или гостя. Первое число — лутбоксы, второе — мега-подарки.</div><div class="rfa-row"><input type="text" id="nyt-gn" placeholder="ник" style="flex:2"><input type="number" id="nyt-gc" value="1" min="0" style="flex:1" title="лутбоксы"><input type="number" id="nyt-gm" value="0" min="0" style="flex:1" title="мега-подарки"><button class="btn small" onclick="NYT.a.give()">Выдать</button></div></div>';
    h += '<div class="rfa-box"><div class="admin-section-title">⚠️ Опасная зона</div><div class="rfa-note">Убирает все настоящие игрушки и фонд звезды, а потраченные звёзды возвращает игрокам.</div><button class="btn small" id="nyt-rs" onclick="NYT.a.reset()">🧹 Сбросить ёлочку (с возвратом звёзд)</button></div>';
    var lg2 = S.adm.log || [];
    h += '<details class="rfa-box"><summary><b>📜 Последние действия (' + lg2.length + ')</b></summary><div class="rfa-note" style="margin-top:6px">' + lg2.map(function (l) { return esc(l.n) + ' · ' + esc(l.k) + (l.t ? ' 🧪' : '') + ' · ' + esc(JSON.stringify(l.d || {})).slice(0, 80); }).join('<br>') + '</div></details>';
    h += '<button class="btn primary rfa-big" onclick="NYT.a.save()">💾 Сохранить все настройки ёлочки</button>';
    // Keep the prize editor folded until requested.
    const host=document.createElement('div');
    host.innerHTML=h;
    for (const section of host.querySelectorAll(':scope > div.rfa-box:not(.rfa-hero)')) {
      const title=section.querySelector(':scope > .admin-section-title');
      if(!title) continue;
      const key=title.textContent.split(' (')[0];
      const details=document.createElement('details');
      details.className='rfa-box';
      details.dataset.winter=key;
      details.open=!!S.expanded?.[key];
      const summary=document.createElement('summary');
      summary.textContent=title.textContent;
      title.remove();
      details.append(summary,...section.childNodes);
      section.replaceWith(details);
    }
    return host.innerHTML;
  }
  function redraw() { var b = $('nyt-adm'); if (b) { var sc = document.querySelector('#admin-panel .admin-content'), st = sc ? sc.scrollTop : 0; b.innerHTML = admBody(); if (sc) sc.scrollTop = st; return; } }
  async function admLoad(force) {
    if (S.admBusy || (S.adm && !force)) return; S.admBusy = true;
    const owner=whoId();
    try { var r = await rpc('ny_admin_get');
      if(owner!==whoId()){S.admBusy=false;return;}
      S.adOwner=owner; S.adm = r; if (!S.dirty) { S.ad = clone(r.cfg); fixAd(); } S.admErr = null; } catch (e) { S.admErr = errText(e); }
    S.admBusy = false; redraw(); if(!S.shop && S.ad?.rewards?.some(r=>r.k==='item'||r.k==='cosmetic')) ensureShop();
  }
  function dirty() { if (!S.dirty) { S.dirty = true; var b = $('nyt-adm'); if (b && !b.querySelector('.nyt-dirty')) { var d = document.createElement('div'); d.className = 'nyt-dirty'; d.textContent = '⚠️ Есть несохранённые изменения'; var sv = b.querySelector('.rfa-big:not(.rfa-tbig)'); if (sv) sv.parentNode.insertBefore(d, sv); } } }
  function pcRefresh() {
    S.ad.rewards.forEach((r,i)=>{const e=$('nyt-pc'+i);if(e)e.textContent=oddsInfo(r);});
    const ev=$('nyt-ev');if(ev)ev.innerHTML=evText();
  }
  function cleanCfg() {
    var c = clone(S.ad); NUMK.forEach(function (k) { if (c[k] != null && c[k] !== '') c[k] = Math.round(+c[k] || 0); });
    c.toy_count = clamp(Math.round(c.toy_count || 1), 1, 120);
    if(!(c.mega_rolls>=1 && c.mega_rolls<=12))throw Error('Для мега-подарка укажи от 1 до 12 наград');
    for(const r of c.rewards){
      for(const k of ['w','mw','min','max','mult']){
        if(k==='w'||k==='mw'||r[k]!=null)r[k]=Number(r[k]||0);
      }
      if(r.max!=null && r.max<r.min)throw Error('Максимум награды меньше минимума');
      if(![r.w,r.mw].every(x=>Number.isFinite(x)&&x>=0))throw Error('Проверь веса и проценты');
    }
    const active=c.rewards.filter(r=>r.on!==false && (r.w>0||r.mw>0||r.guaranteed));
    for(const k of ['w','mw'])if(active.reduce((sum,r)=>sum+(r.k==='manual'?r[k]:0),0)>=100)
      throw Error('Суммарный шанс ручных призов должен быть меньше 100%');
    if(!active.some(r=>r.w>0&&eligible(r,true)&&r.k!=='manual'))throw Error('Добавь обычную награду для гостей — звёзды, зелье или косметику');
    if(!active.some(r=>r.k==='potion'&&r.mw>0))throw Error('Укажи вес хотя бы одного зелья в мега-подарке');
    if(active.some(r=>r.k==='potion' && !(r.min>=1 && r.min<=960 && r.mult>=1.5 && r.mult<=5))) throw Error('Проверь длительность и множитель зелий');
    if(active.some(r=>r.k==='item'&&!r.item)) throw Error('Выбери предмет для каждой награды');
    if(!(c.gift_megas>=0 && c.gift_megas<=12))throw Error('Мега-подарков в новогоднем наборе: от 0 до 12');
    if(c.box_pack_size && (c.box_pack_size<2 || c.box_pack_size>50))throw Error('Размер пакета: от 2 до 50 (0 — выключить)');
    if(c.box_pack_size && !(c.box_pack_price>0))throw Error('Укажи цену пакета лутбоксов');
    const pool=[], seen=new Set();
    for(const x of c.cosmetics||[]){
      if(!x.item)throw Error('Выбери предмет в каждой строке косметики');
      if(seen.has(String(x.item)))throw Error('Предмет «'+(x.name||x.item)+'» указан в косметике дважды');
      seen.add(String(x.item));
      const w=Number(x.w);
      if(!Number.isFinite(w)||w<0)throw Error('Проверь веса косметики');
      pool.push({item:String(x.item),name:x.name||'',w:w,on:x.on!==false});
    }
    c.cosmetics=pool;
    if(active.some(r=>r.k==='cosmetic') && !pool.some(x=>x.on&&x.w>0))throw Error('Для награды «Косметика» добавь в список хотя бы один предмет с весом больше нуля');
    if(c.start_at && !(Date.parse(c.end_at)>Date.parse(c.start_at) && Date.parse(c.leave_at)>Date.parse(c.end_at) && Date.parse(c.gift_at)>=Date.parse(c.start_at) && Date.parse(c.gift_at)<Date.parse(c.leave_at))) throw Error('Проверь даты старта, раздачи, конца и отлёта');
    return c;
  }
  var A = {
    set: function (k, v, redo) { S.ad[k] = (k === 'pauto') ? !!v : (k === 'currency' ? v : v); dirty(); if (redo || k === 'toy_count' || k === 'toy_price' || k === 'star_goal' || k === 'currency') { if (k === 'currency' || redo) redraw(); } if (k === 'box_price' || k === 'currency' || k==='mega_rolls') pcRefresh(); },
    dt: function (k, v) { S.ad[k] = dtIso(v); dirty(); redraw(); },
    dtNow: function (k) { S.ad[k] = new Date().toISOString(); dirty(); redraw(); },
    rw: function (i, k, v) { var r = S.ad.rewards[i]; if (!r) return; r[k] = (k === 'on') ? !!v : v; dirty(); if (k === 'on') redraw(); else if (k === 'w' || k==='mw' || k==='guaranteed' || k === 'min' || k === 'max') pcRefresh(); },
    rwDel: function (i) { S.ad.rewards.splice(i, 1); dirty(); redraw(); },
    cos: function (i, k, v) {
      var x = cosPool()[i]; if (!x) return; x[k] = (k === 'on') ? !!v : v; dirty();
      if (k === 'on') { redraw(); return; }
      cosPool().forEach(function (_, j) { var e = $('nyt-cs' + j); if (e) e.textContent = percent(cosShare(j)); });
    },
    cosItem: function (i, sel) {
      var x = cosPool()[i], it = (S.shop || []).filter(function (y) { return String(y.id) === sel.value; })[0]; if (!x) return;
      x.item = sel.value; x.name = it ? (it.name || '') : ''; dirty(); redraw();
    },
    cosAdd: function () { cosPool().push({ item: '', name: '', w: 1, on: true }); dirty(); redraw(); },
    cosDel: function (i) { cosPool().splice(i, 1); dirty(); redraw(); },
    rwAdd: function () {
      var k = ($('nyt-addk') || {}).value || 'xp', r = { id: k + '_' + Date.now().toString(36), k: k, label: KIND[k].replace(/^[^ ]+ /, ''), w: 1, on: true };
      if (k === 'cosmetic' && S.ad.rewards.some(function (x) { return x.k === 'cosmetic'; })) return toast('Награда «Косметика» уже есть — настрой её список ниже');
      if (k === 'potion') { r.mult = 2; r.min = 60; r.label = 'Зелье'; } else if (k === 'cosmetic') { r.label = 'Косметика'; ensureShop(); } else if (k === 'item') { r.label = 'Эксклюзивная косметика'; r.item = ''; r.name = ''; r.w = .5; ensureShop(); } else if (k === 'manual') { r.label = 'Особый приз'; r.w = .2; } else { r.min = 100; r.max = 300; }
      r.mw=r.w; S.ad.rewards.push(r); dirty(); redraw();
    },
    rwItem: function (i, sel) { var r = S.ad.rewards[i], it = (S.shop || []).filter(function (x) { return String(x.id) === sel.value; })[0]; r.item = sel.value; r.name = it ? (it.name || '') : ''; if (it && (!r.label || /косметик/i.test(r.label))) r.label = 'Косметика: ' + (it.name || ''); dirty(); redraw(); },
    rwReset: function () { if (S.adm && S.adm.defaults) { S.ad.rewards = clone(S.adm.defaults.rewards); fixAd(); dirty(); redraw(); toast('Награды сброшены — не забудь сохранить'); } },
    shop: function () { ensureShop(true); },
    here: function () { S.ad.pauto = false; S.ad.px = Math.round(VWc() / 2 - cam.x); S.ad.py = Math.round(VHc() / 2 - cam.y); dirty(); redraw(); toast('📍 Ёлочка будет здесь — сохрани настройки'); },
    save: async function () {
      try { var r = await rpc('ny_admin_set', { p: cleanCfg() }); S.adm = r; S.ad = clone(r.cfg); fixAd(); S.dirty = false; toast('🎄 Сохранено'); redraw(); load(); }
      catch (e) { toast(errText(e)); }
    },
    reload: function () { S.dirty=false; S.admErr = null; S.adm = null; redraw(); admLoad(true); },
    testOn: function () { setTest(true); try { if (typeof adminPanelOpen !== 'undefined' && adminPanelOpen) toggleAdminPanel(); } catch (e) {} redraw(); },
    tst: async function (act) {
      try { var st = await rpc('ny_admin_test', { p_act: act, p_n: 5 }); if (!S.test) setTest(true); else setState(st); if (act === 'wipe') S.prevToys = null; load(); admLoad(true); toast('🧪 Готово'); } catch (e) { toast(errText(e)); }
    },
    arrive: function () { if (!S.mounted) return toast('Сначала включи тест-режим'); try { if (typeof adminPanelOpen !== 'undefined' && adminPanelOpen) toggleAdminPanel(); } catch (e) {} arrive(); },
    leave: function () { if (!S.mounted) return toast('Сначала включи тест-режим'); try { if (typeof adminPanelOpen !== 'undefined' && adminPanelOpen) toggleAdminPanel(); } catch (e) {} closeSheet(); goTree(); S.dep = { t0: performance.now(), wait: 1150, dur: 3200 }; setMenu(false); el.n.classList.add('leaving'); SND.sparkle(); setTimeout(function () { SND.riser(3); }, 1150); setTimeout(load, 9500); },
    prize: async function (id) { try { await rpc('ny_admin_prize_done', { p_id: id }); toast('✅ Отмечено'); admLoad(true); } catch (e) { toast(errText(e)); } },
    find: async function () {
      var v = (($('nyt-pf') || {}).value || '').trim(), o = $('nyt-pfr'); if (!v) return toast('Впиши код сертификата');
      try { var p = await rpc('ny_admin_prize_find', { p_code: v }); if (o) o.innerHTML = p ? '<div class="nyt-dirty" style="border-color:#22c55e;background:rgba(34,197,94,.15)">✅ Код настоящий: <b>' + esc(p.name) + '</b>' + (p.guest ? ' (гость)' : '') + ' · ID ' + esc(p.uid) + ' — ' + esc(p.label) + ' · ' + new Date(p.at).toLocaleString('ru-RU') + ' · ' + (p.status === 'done' ? 'уже выдано' : 'ждёт выдачи') + '</div>' : '<div class="nyt-dirty" style="border-color:#ef4444;background:rgba(239,68,68,.15)">❌ Такого кода нет — сертификат не настоящий</div>'; } catch (e) { toast(errText(e)); }
    },
    give: async function () {
      var n = ($('nyt-gn') || {}).value, c = Math.max(0, +($('nyt-gc') || {}).value || 0), mg = Math.max(0, +($('nyt-gm') || {}).value || 0); if (!n) return toast('Впиши ник игрока'); if (!c && !mg) return toast('Укажи, сколько выдать');
      try { var nm = await rpc('ny_admin_give', { p_name: n, p_boxes: c, p_mega: mg }); toast('🎁 ' + nm + ': +' + c + ' лутбокс(ов), +' + mg + ' мега'); admLoad(true); } catch (e) { toast(errText(e)); }
    },
    reset: async function () {
      var b = $('nyt-rs'); if (!b) return; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Точно? Нажми ещё раз'; setTimeout(function () { if (b) { delete b.dataset.sure; b.textContent = '🧹 Сбросить ёлочку (с возвратом звёзд)'; } }, 4000); return; }
      try { var r = await rpc('ny_admin_reset', { p_refund: true }); S.adm = r; toast('🧹 Ёлочка сброшена, звёзды возвращены'); S.prevToys = null; load(); redraw(); } catch (e) { toast(errText(e)); }
    }
  };
  async function ensureShop(force) {
    if (S.shop && !force) return;
    try { var c = await rpc('shop_catalog'); S.shop = (c || []).filter(function (i) { return i && i.status !== 'removed'; }); } catch (e) { S.shop = []; toast('Не удалось загрузить лавку'); }
    redraw();
  }
  function admHtml() { if (!isBoss()) return '<div class="rfa-box"><div class="rfa-note">🔒 Вкладка ёлочки доступна только weker и TheAndrameda.</div></div>'; setTimeout(function () { if (!S.adm && !S.admBusy && !S.admErr) admLoad(); else if (!S.shop && S.ad && (S.ad.rewards || []).some(function (r) { return r.k === 'item' || r.k === 'cosmetic'; })) ensureShop(); }, 30); return '<div id="nyt-adm">' + admBody() + '</div>'; }
  function sum() {
    if (!isBoss()) return '';
    if (!S.ready) return S.err ? 'нужен SQL' : '…';
    var st = S.st, ph = phase(); if (!st) return '';
    if (ph === 'hidden') return 'ждёт старта'; if (ph === 'gone') return 'улетела'; return (ph === 'ended' ? 'завершается' : 'идёт') + ' · ' + Math.round(overall() * 100) + '%';
  }

  /* ---------- запуск ---------- */
  function init() {
    if (S.inited) return; S.inited = true;
    try { S.test = sessionStorage.getItem('nyt_test') === '1'; } catch (e) {}
    ensureUI();
    document.addEventListener('keydown',sceneKey);
    S.expanded={};
    document.addEventListener('toggle', e=>{
      const key=e.target.dataset?.winter;
      if(key && e.target.isConnected) S.expanded[key]=e.target.open;
    },true);
    window.addEventListener('resize',()=>{el.frame=null;S.sig='';if(S.dec||S.menu)goTree();});
    window.addEventListener('andra-hotel-closed', function () { pollTree(false, true); });
    var tries = 0, last = whoId();
    (function w() {
      if (SBc() && (typeof camCentered==='undefined' || camCentered || tries>=12)) {
        load(); setInterval(function () { tick(); pollTree(); }, 1000);
        setInterval(function () { var id = whoId(); if (id !== last) { last=id;
          S.hudSig=''; S.prizes=null; certClose();
          if(S.adOwner!==id){S.ad=null; S.adm=null; S.dirty=false; S.adOwner=null;}
          if (!isBoss()) { S.test=false; S.enterTest=false; }
          if(S.st?.me && String(S.st.me.id)!==String(id).replace(/^g/,'')) {
            S.st.me=null;
            if(S.dec) endDeco();
            if(S.open) closeSheet();
          }
          load();
         } }, 1500);
      } else if (tries++ < 80) setTimeout(w, 500);
    })();
    document.addEventListener('visibilitychange', function () { if (S.ready) pollTree(false, true); });
  }

  window.NYT = {
    init: init, sound:sound, open: function (t) { openSheet(t); }, close: closeSheet, tab: function (t) { S.tab = t; if (t === 'prizes') loadPrizes(); renderSheet(); },
    design: function (k) { S.design = k; renderSheet(); },
    deco: function (slot, design) { if (design) S.design = design; if (S.dec) { if (design) { if (S.pend) S.pend.design = design; renderTray(); } return; } startDeco(slot); },
    decEnd: endDeco, trDown: trDown, hang: hang, unpend: unpend,
    amt: function (v) { S.amount = v; renderSheet(); }, amtIn: function (v) { S.amount = v; }, give: give,
    buyBox: buyBox, claim: claim, drink: drink, openBox: openBox, openMega: openMega, megaAgain: megaAgain, boxTap: boxTap, nextLoot, boxClose: boxClose, boxAgain: boxAgain,
    cert: certOpen, savePrize, copyPrize, sharePrize, sendPrize:()=>sharePrize(true), certClose: certClose, certRefresh: function () { loadPrizes(); },
    test: setTest,
    go: function () { goTree(); closeSheet(); },
    guest: guestStart, login: accLogin, adm: admHtml, sum: sum, admOpen: function () { admLoad(); }, a: A, S: S
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
