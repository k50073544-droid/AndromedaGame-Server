/* 🏨 Отель на сайте: парадная карточка в Cosmos Play, Stars и библиотеке + доступ к игре (кому открыта и таймер смены режима).
   Режим хранит и проверяет сервер (game_access_get / game_access_set), менять его могут только два создателя. */
window.GACC = (function () {
  'use strict';
  const HOTEL = '8fc237f9-fa6e-4760-ac61-d14192f708ef', ICON = 'media/hotel-icon.webp?v=1';
  const MODES = {
    admin: { i: '👑', t: 'Только администрация', d: 'видят все, зайти могут только админы', s: 'администрации' },
    booster: { i: '⭐', t: 'Бустеры', d: 'только игроки с аккаунтом', s: 'бустеров' },
    all: { i: '🌍', t: 'Все', d: 'даже гости без аккаунта', s: 'всех' }
  };
  const S = { at: 0, who: null, games: {}, can: false, off: 0, p: null };
  const $ = id => document.getElementById(id);
  const uid = () => { try { return currentUser ? currentUser.id : ''; } catch (e) { return ''; } };
  const now = () => Date.now() + S.off;

  function load(maxAge) {
    const w = uid();
    if (S.who === w && Date.now() - S.at < (maxAge == null ? 15000 : maxAge)) return Promise.resolve(true);
    if (S.p && S.pw === w) return S.p;
    S.pw = w;
    S.p = (async () => {
      try {
        const r = await Promise.race([sb.rpc('game_access_get'), new Promise(q => setTimeout(() => q({ error: 1 }), 8000))]);
        if (r.error || !r.data) return false;
        take(r.data, w); return true;
      } catch (e) { return false; } finally { S.p = null; }
    })();
    return S.p;
  }
  function take(d, w) { S.at = Date.now(); S.who = w; S.games = d.games || {}; S.can = !!d.can; S.off = Date.parse(d.now) - Date.now(); clearTimeout(S.t); const g = S.games[HOTEL]; if (g && g.at) S.t = setTimeout(() => refresh(true), Math.min(2e9, Math.max(500, Date.parse(g.at) - now() + 900))); }
  const get = id => S.who === uid() ? S.games[id] || null : null;
  /* true / false — решил сервер; null — ответа нет, тогда сайт проверяет по-старому */
  async function check(id) { const ok = await load(3000); const g = ok && get(id); return g ? !!g.ok : null; }
  const why = id => { const g = get(id); return g && g.mode === 'booster' ? '⭐ Сейчас отель открыт только для бустеров с аккаунтом' : '🔒 Отель ещё закрыт. Скоро открытие!'; };

  /* ---------- карточка ---------- */
  function tag(g) {
    if (!g) return '';
    if (!g.ok) return g.mode === 'booster' ? '<span class="hx-tag l">⭐ ДЛЯ БУСТЕРОВ</span>' : '<span class="hx-tag l">🔒 СКОРО</span>';
    return g.mode === 'admin' ? '<span class="hx-tag l">👑 ТОЛЬКО АДМИНЫ</span>' : g.mode === 'booster' ? '<span class="hx-tag">⭐ РАННИЙ ДОСТУП</span>' : '<span class="hx-tag">НОВИНКА</span>';
  }
  function decorate() {
    const g = get(HOTEL);
    document.querySelectorAll('[data-gid="' + HOTEL + '"]').forEach(row => {
      if (!row.classList.contains('hx')) { row.classList.add('hx'); row.insertAdjacentHTML('afterbegin', '<i class="hx-f"></i><i class="hx-a"></i><i class="hx-b"></i>'); }
      const ic = row.querySelector('.store-icon,.tig-icon,.stars-thumb');
      if (ic && ic.tagName !== 'IMG') { const m = document.createElement('img'); m.className = ic.className; m.src = ICON; m.alt = ''; ic.replaceWith(m); }
      const nm = row.querySelector('.store-title,.tig-name,.stars-name');
      if (nm) { const o = nm.querySelector('.hx-tag'); if (o) o.remove(); if (!row.classList.contains('stars-row')) nm.insertAdjacentHTML('beforeend', tag(g)); }
      const act = row.querySelector('.store-actions');
      if (act) {
        const go = act.querySelector('.store-act-btn'), lock = !!g && !g.ok;
        if (go) { go.classList.toggle('hx-go', !lock); go.classList.toggle('hx-lock', lock); go.textContent = lock ? '🔒 Закрыто' : '▶ Играть'; }
        act.querySelectorAll('.store-act-btn').forEach(q => { if (q.textContent.includes('Оценить')) q.style.display = lock ? 'none' : ''; });
        let b = act.querySelector('.hx-acc');
        if (S.can && !b) { b = document.createElement('button'); b.className = 'store-act-btn hx-acc'; b.type = 'button'; b.onclick = open; act.appendChild(b); }
        if (b) { if (!S.can) b.remove(); else b.textContent = '🗝 Доступ' + (g && g.at ? ' · ⏱' : ''); }
      }
    });
    admBtn();
  }
  /* та же кнопка в админке, вкладка «Настройки» */
  function admBtn() {
    const t = $('admin-tab-settings'); if (!t) return; let b = $('hx-adm');
    if (!S.can) { if (b) b.remove(); return; }
    if (!b) { t.insertAdjacentHTML('afterbegin', '<div id="hx-adm" style="margin-bottom:14px"><div class="admin-section-title">🏨 Отель</div><button class="btn primary" type="button" style="width:100%"></button></div>'); b = $('hx-adm'); b.querySelector('button').onclick = open; }
    const g = get(HOTEL); b.querySelector('button').textContent = '🗝 Кому открыт отель: ' + (g ? MODES[g.mode].t.toLowerCase() : '…');
  }
  async function refresh(force) { const a = JSON.stringify(S.games); if (await load(force ? 0 : 15000)) { decorate(); if (a !== JSON.stringify(S.games) && $('hxa') && $('hxa').classList.contains('on') && !F.dirty) fill(); } }
  for (const fn of ['loadCosmosStore', 'loadInstalledGames', 'loadStarsGames']) {
    const o = window[fn]; if (typeof o !== 'function') continue;
    window[fn] = async function () { const p = load(); const r = await o.apply(this, arguments); decorate(); p.then(decorate); return r; };
  }
  if (typeof window.switchAdminTab === 'function') { const o = window.switchAdminTab; window.switchAdminTab = function (t) { const r = o.apply(this, arguments); if (t === 'settings') load().then(admBtn); return r; }; }
  setInterval(() => { const t = $('games-tablet-overlay'); if (document.hidden || !t || !t.classList.contains('on') || $('pg-frame')) return; if (Date.now() - S.at > 45000) refresh(); }, 5000);

  /* ---------- окно доступа ---------- */
  const F = { mode: 'admin', timer: false, next: 'all', at: '', dirty: false, busy: false };
  const p2 = n => String(n).padStart(2, '0');
  const loc = ms => { const d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const left = ms => { let s = Math.max(0, Math.round(ms / 1000)); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60; return (d ? d + ' д ' : '') + (d || h ? h + ' ч ' : '') + (d ? m + ' мин' : m + ' мин ' + p2(s) + ' с'); };
  const when = ms => new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  function fill() { const g = get(HOTEL) || { mode: 'admin' }; F.mode = g.mode; F.timer = !!g.at; F.next = g.next || (g.mode === 'admin' ? 'booster' : 'all'); F.at = g.at ? loc(Date.parse(g.at)) : ''; F.dirty = false; paint(); }
  function build() {
    if ($('hxa')) return;
    const w = document.createElement('div'); w.id = 'hxa';
    w.innerHTML = '<div class="bx" role="dialog" aria-modal="true" aria-label="Кому открыт отель"><i class="hx-f"></i><button class="x" type="button" aria-label="Закрыть">✕</button><h3>Кому открыт отель</h3><div class="now"></div>'
      + Object.keys(MODES).map(k => '<button class="o" type="button" data-m="' + k + '"><i>' + MODES[k].i + '</i><span><b>' + MODES[k].t + '</b><small>' + MODES[k].d + '</small></span></button>').join('')
      + '<div class="t"><button class="sw" type="button"><u></u><span>⏱ Сменить режим по таймеру</span></button><div class="tb"><label>Когда время выйдет, открыть для</label><div class="seg">'
      + Object.keys(MODES).map(k => '<button type="button" data-n="' + k + '">' + MODES[k].i + ' ' + MODES[k].t.replace('Только администрация', 'Админы') + '</button>').join('')
      + '</div><label>Дата и время (твоё местное)</label><input type="datetime-local"><label>Или быстро</label><div class="qk">' + [['10 мин', 10], ['1 час', 60], ['3 часа', 180], ['12 часов', 720], ['Сутки', 1440], ['3 дня', 4320]].map(q => '<button type="button" data-q="' + q[1] + '">' + q[0] + '</button>').join('') + '</div></div></div><div class="sum"></div><button class="sv" type="button">Сохранить</button></div>';
    document.body.appendChild(w);
    w.addEventListener('click', e => {
      if (e.target === w || e.target.closest('.x')) return close();
      const o = e.target.closest('.o'), n = e.target.closest('[data-n]'), q = e.target.closest('[data-q]');
      if (o) { F.mode = o.dataset.m; if (F.next === F.mode) F.next = F.mode === 'all' ? 'admin' : 'all'; }
      else if (n) F.next = n.dataset.n;
      else if (q) F.at = loc(Date.now() + q.dataset.q * 60000);
      else if (e.target.closest('.sw')) { F.timer = !F.timer; if (F.timer && !F.at) F.at = loc(Date.now() + 36e5); }
      else if (e.target.closest('.sv')) return save();
      else return;
      F.dirty = true; paint();
    });
    w.querySelector('input').addEventListener('input', e => { F.at = e.target.value; F.dirty = true; paint(true); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && w.classList.contains('on')) close(); });
  }
  function bad() { if (!F.timer) return ''; const t = Date.parse(F.at); if (!F.at || isNaN(t)) return 'Укажи дату и время'; if (t <= now() + 15000) return 'Это время уже прошло'; if (F.next === F.mode) return 'Выбери для таймера другой режим'; return ''; }
  function paint(keep) {
    const w = $('hxa'); if (!w) return;
    w.querySelectorAll('.o').forEach(b => b.classList.toggle('on', b.dataset.m === F.mode));
    w.querySelectorAll('[data-n]').forEach(b => { b.classList.toggle('on', b.dataset.n === F.next); b.disabled = b.dataset.n === F.mode; });
    w.querySelector('.sw').classList.toggle('on', F.timer); w.querySelector('.tb').classList.toggle('on', F.timer);
    if (!keep) w.querySelector('input').value = F.at;
    tick();
  }
  function tick() {
    const w = $('hxa'); if (!w || !w.classList.contains('on')) return;
    const g = get(HOTEL), b = bad(), s = w.querySelector('.sum');
    w.querySelector('.now').innerHTML = g ? 'Сейчас: <b>' + MODES[g.mode].t + '</b>' + (g.at ? ' · через <b>' + left(Date.parse(g.at) - now()) + '</b> → <b>' + MODES[g.next].t + '</b>' : '') : 'Загружаю…';
    s.classList.toggle('bad', !!b);
    s.textContent = b || (F.dirty ? (g && F.mode === g.mode ? 'Сейчас останется открыт для ' : 'Сразу откроется для ') + MODES[F.mode].s + (F.timer ? '. Потом, ' + when(Date.parse(F.at)) + ', сам откроется для ' + MODES[F.next].s : '') + '.' : '');
    const v = w.querySelector('.sv'); v.disabled = F.busy || !!b || !F.dirty || !g; v.textContent = F.busy ? 'Сохраняю…' : F.dirty || !g ? 'Сохранить' : 'Сохранено ✓';
  }
  async function open() { if (!S.can && !(await load(0) && S.can)) { showToast('🔒 Доступ меняют только создатели'); return; } build(); $('hxa').classList.add('on'); fill(); clearInterval(S.iv); S.iv = setInterval(tick, 1000); if (await load(0) && !F.dirty) fill(); decorate(); }
  function close() { const w = $('hxa'); if (w) w.classList.remove('on'); clearInterval(S.iv); }
  async function save() {
    if (F.busy || bad()) return;
    const g = get(HOTEL);
    if (F.mode === 'all' && g && g.mode !== 'all' && !confirm('Открыть отель для всех, даже без аккаунта, прямо сейчас?')) return;
    F.busy = true; tick();
    try {
      const { data: r, error } = await sb.rpc('game_access_set', { p_game: HOTEL, p_mode: F.mode, p_next: F.timer ? F.next : null, p_at: F.timer ? new Date(F.at).toISOString() : null });
      if (error) throw error; if (!r || !r.ok) throw new Error(r && r.err || 'Не сохранилось');
      take(r, uid()); F.busy = false; fill(); decorate(); showToast('🏨 Готово: отель открыт для ' + MODES[F.mode].s);
    } catch (e) { showToast('❌ ' + (e && e.message || e)); }
    F.busy = false; tick();
  }
  load().then(decorate);
  return { load, get, check, why, open, decorate, _S: S };
})();
