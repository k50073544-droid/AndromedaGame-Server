/* 🎟️ Промокоды в админке: создать, включить/выключить, удалить неиспользованный.
   Права проверяет сервер (promo_admin_*): только два создателя. Вкладка видна тем, у кого есть право. */
window.PROMO = (function () {
  'use strict';
  const CREATORS = ['301cca55-cdd0-4b65-9df7-c29c714b2d64', '6d39e6a7-2a6f-4b35-966b-ad4aeef926f1'];
  const S = { codes: null, busy: false, who: '' };
  const $ = id => document.getElementById(id), num = n => Number(n || 0).toLocaleString('ru-RU'), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const can = () => { try { return !!(currentUser && CREATORS.includes(currentUser.id)); } catch (e) { return false; } };
  const btn = () => { const b = $('admin-tab-btn-promo'); if (b) b.style.display = can() ? '' : 'none'; };
  const css = document.createElement('style');
  css.textContent = '.pa-r{display:flex;gap:6px}.pa-r input{flex:1;min-width:0;text-transform:uppercase}.pa-sum{font-size:12.5px;line-height:1.45;color:var(--text-main);background:rgba(255,255,255,.04);border:1px solid var(--glass-border);border-radius:9px;padding:9px 11px;margin-bottom:10px}.pa-sum.bad{color:var(--danger)}'
    + '.pa-it{border:1px solid var(--glass-border);background:rgba(255,255,255,.035);border-radius:11px;padding:10px 11px;margin-bottom:8px}.pa-it.off{opacity:.62}.pa-it.new{border-color:var(--glow-cyan);box-shadow:0 0 14px rgba(34,211,238,.25)}'
    + '.pa-h{display:flex;align-items:center;gap:8px}.pa-h b{flex:1;min-width:0;font-size:15px;letter-spacing:.5px;overflow-wrap:anywhere;color:var(--text-main)}.pa-st{flex:0 0 auto;font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:99px;background:rgba(34,197,94,.16);color:var(--success)}.pa-st.x{background:rgba(255,255,255,.08);color:var(--text-dim)}.pa-st.e{background:rgba(239,68,68,.16);color:var(--danger)}'
    + '.pa-d{font-size:12.5px;line-height:1.5;color:var(--text-dim);margin:5px 0 8px}.pa-d em{font-style:normal;font-weight:700;color:var(--star-gold)}.pa-d i{font-style:normal;font-weight:700;color:var(--glow-cyan)}.pa-a{display:flex;gap:6px}.pa-a .btn{flex:1;justify-content:center;white-space:nowrap}#admin-panel .pa-a .btn{padding-left:6px;padding-right:6px}';
  document.head.appendChild(css);

  const prize = (b, g) => [g > 0 ? '<em>✨ ' + num(g) + ' золотых</em>' : '', b > 0 ? '<i>★ ' + num(b) + ' синих</i>' : ''].filter(Boolean).join(' + ');
  function form() {
    const int = id => { const v = $(id).value.trim(); return v === '' ? null : /^\d+$/.test(v) ? +v : NaN; };
    const f = { code: $('pa-code').value.trim().toUpperCase(), gold: int('pa-gold') ?? 0, blue: int('pa-blue') ?? 0, max: int('pa-max') };
    f.err = !f.code ? 'Придумай код или нажми 🎲' : !/^[A-ZА-ЯЁ0-9_-]{3,32}$/.test(f.code) ? 'Код: от 3 до 32 символов, только буквы, цифры, «-» и «_»'
      : (S.codes || []).some(c => c.code.trim().toUpperCase() === f.code) ? 'Такой промокод уже есть'
      : [f.gold, f.blue].some(n => isNaN(n) || n > 1e8) ? 'Звёзд может быть от 0 до 100 000 000' : !f.gold && !f.blue ? 'Укажи награду: золотые или синие звёзды'
      : f.max !== null && (isNaN(f.max) || f.max < 1 || f.max > 1e6) ? 'Активаций может быть от 1 до 1 000 000' : '';
    return f;
  }
  function sum() {
    const f = form(), s = $('pa-sum'), empty = !f.code && !f.gold && !f.blue; s.classList.toggle('bad', !!f.err && !empty);
    s.innerHTML = f.err ? esc(f.err) : 'Каждый, кто введёт <b>' + esc(f.code) + '</b>, получит ' + prize(f.blue, f.gold).replace(/<\/?(em|i)>/g, m => m[1] === '/' ? '</b>' : '<b>') + '. ' + (f.max ? 'Сработает у первых ' + num(f.max) + '.' : 'Без ограничения по числу игроков.') + (f.blue ? ' Гости получают только золотые' + (f.gold ? '' : ', поэтому им этот код ничего не даст') + '.' : '');
    $('pa-go').disabled = S.busy || !!f.err; $('pa-go').textContent = S.busy ? 'Создаю…' : '🎟️ Создать промокод';
  }
  function build() {
    const p = $('admin-tab-promo'); if (!p || $('pa-code')) return;
    p.innerHTML = '<div class="admin-section-title">🎟️ Новый промокод</div>'
      + '<div class="form-group"><label>Код</label><div class="pa-r"><input type="text" id="pa-code" maxlength="32" placeholder="NEWYEAR2027" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn" id="pa-rnd" type="button" title="Случайный код" aria-label="Случайный код">🎲</button></div></div>'
      + '<div class="form-row"><div class="form-group"><label>✨ Золотые звёзды</label><input type="text" inputmode="numeric" id="pa-gold" placeholder="0" maxlength="9" autocomplete="off"></div><div class="form-group"><label>★ Синие звёзды</label><input type="text" inputmode="numeric" id="pa-blue" placeholder="0" maxlength="9" autocomplete="off"></div></div>'
      + '<div class="form-group"><label>Сколько игроков могут активировать</label><input type="text" inputmode="numeric" id="pa-max" placeholder="пусто: без ограничения" maxlength="7" autocomplete="off"></div>'
      + '<div class="pa-sum" id="pa-sum"></div><button class="btn primary" id="pa-go" type="button" style="width:100%;justify-content:center;margin-bottom:14px"></button>'
      + '<div class="admin-section-title">Все промокоды <span id="pa-n"></span></div><div id="pa-list">Загрузка...</div>';
    p.addEventListener('input', e => { if (/^pa-(gold|blue|max)$/.test(e.target.id)) { const v = e.target.value.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; } sum(); });
    $('pa-rnd').onclick = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint32Array(8)); $('pa-code').value = [...r].map(n => A[n % A.length]).join(''); sum(); };
    $('pa-go').onclick = create;
    $('pa-list').addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (!b) return; const c = S.codes[+b.dataset.i]; if (!c) return; if (b.dataset.pa === 'copy') copy(c.code); else if (b.dataset.pa === 'tog') act('promo_admin_toggle', { p_code: c.code, p_active: !c.active }, c.active ? '⏸ ' + c.code + ' выключен' : '▶ ' + c.code + ' включён'); else if (confirm('Удалить промокод ' + c.code + '?')) act('promo_admin_delete', { p_code: c.code }, '🗑 ' + c.code + ' удалён'); });
    sum();
  }
  function list() {
    const L = $('pa-list'); if (!L || !S.codes) return; $('pa-n').textContent = '(' + S.codes.length + ')';
    L.innerHTML = S.codes.map((c, i) => {
      const full = c.max != null && c.uses >= c.max, st = c.broken ? ['e', 'не сработает'] : !c.active ? ['x', 'выключен'] : full ? ['x', 'закончился'] : ['', 'работает'];
      return '<div class="pa-it' + (st[0] ? ' off' : '') + (c.code === S.fresh ? ' new' : '') + '"><div class="pa-h"><b>' + esc(c.code) + '</b><span class="pa-st ' + st[0] + '">' + st[1] + '</span></div><div class="pa-d">' + (prize(c.blue, c.gold) || 'без награды') + '<br>Активировали: ' + num(c.uses) + (c.max != null ? ' из ' + num(c.max) : ', без ограничения') + ' · ' + new Date(c.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
        + (c.broken ? '<br>В коде есть маленькие буквы, поэтому сайт его не принимает. Удали и создай заново.' : '') + '</div><div class="pa-a"><button class="btn small" type="button" data-pa="copy" data-i="' + i + '">Копировать</button>' + (c.broken ? '' : '<button class="btn small" type="button" data-pa="tog" data-i="' + i + '">' + (c.active ? 'Выключить' : 'Включить') + '</button>') + (c.uses ? '' : '<button class="btn small danger" type="button" data-pa="del" data-i="' + i + '">Удалить</button>') + '</div></div>';
    }).join('') || '<div class="pa-d">Промокодов пока нет</div>';
  }
  async function act(fn, args, ok) {
    if (S.busy) return false; S.busy = true; sum(); let done = false;
    try { const { data: r, error } = await sb.rpc(fn, args || {}); if (error) throw error; if (!r || !r.ok) throw new Error(r && r.err || 'Сервер не ответил'); S.codes = r.codes || []; done = true; if (ok) showToast(ok); list(); }
    catch (e) { showToast('❌ ' + (e && e.message || e)); if (!S.codes) $('pa-list').textContent = 'Не загрузилось: ' + (e && e.message || e); }
    S.busy = false; sum(); return done;
  }
  async function create() {
    const f = form(); if (f.err || S.busy) return; const big = f.gold >= 1e5 || f.blue >= 1e5;
    if (big && !confirm('Большая награда: ' + [f.gold ? num(f.gold) + ' золотых' : '', f.blue ? num(f.blue) + ' синих' : ''].filter(Boolean).join(' и ') + ' каждому. Всё верно?')) return;
    S.fresh = f.code;
    if (await act('promo_admin_create', { p_code: f.code, p_blue: f.blue, p_gold: f.gold, p_max: f.max }, '🎟️ Промокод ' + f.code + ' создан')) { for (const i of ['code', 'gold', 'blue', 'max']) $('pa-' + i).value = ''; sum(); }
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (_) {} a.remove(); } showToast('📋 Скопировано: ' + t); }
  async function open() { btn(); if (!can()) return; build(); await act('promo_admin_list'); }
  return { open, btn, can };
})();
