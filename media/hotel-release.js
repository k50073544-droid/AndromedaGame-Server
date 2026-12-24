/* 🏨 Отель на сайте: парадная карточка в Cosmos Play, Stars и библиотеке + доступ к игре (кому открыта и до двух дат смены режима).
   Режим хранит и проверяет сервер (game_access_get / game_access_plan), менять его могут только два создателя. */
window.GACC = (function () {
  'use strict';
  const HOTEL = '8fc237f9-fa6e-4760-ac61-d14192f708ef', ICON = 'media/hotel-icon.webp?v=1';
  const MODES = {
    admin: { i: '👑', t: 'Только администрация', d: 'видят все, зайти могут только админы', s: 'администрации' },
    booster: { i: '⭐', t: 'Бустеры', d: 'забеги — игрокам с аккаунтом, гостям — меню и обучение', s: 'бустеров' },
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
  function take(d, w) { S.at = Date.now(); S.who = w; S.games = d.games || {}; S.can = !!d.can; S.off = Date.parse(d.now) - Date.now(); clearTimeout(S.t); const q = steps(S.games[HOTEL])[0]; if (q) S.t = setTimeout(() => refresh(true), Math.min(2e9, Math.max(500, q.at - now() + 700 + (S.can ? 0 : Math.random() * 900)))); }
  /* ближайшие смены режима: [{mode, at}] */
  const steps = g => (g && g.steps || []).map(q => ({ mode: q.mode, at: Date.parse(q.at) })).sort((a, b) => a.at - b.at);
  const get = id => S.who === uid() ? S.games[id] || null : null;
  /* true / false — решил сервер; null — ответа нет, тогда сайт проверяет по-старому */
  async function check(id) { const ok = await load(3000); const g = ok && get(id); return g ? !!g.ok : null; }
  /* гостю в режиме бустеров открыты меню и обучение, а сам забег нет */
  const demo = id => { const g = get(id); return !!g && !g.ok && g.mode === 'booster'; };
  const why = id => { const g = get(id), q = steps(g).find(x => x.at > now() && x.mode === 'all'), w = q ? ' Для всех откроется ' + when(q.at) : ''; return g && g.mode === 'booster' ? '⭐ Сейчас отель открыт только для бустеров с аккаунтом.' + w : '🔒 Отель ещё закрыт.' + (w || ' Скоро открытие!'); };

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
        const dm = lock && g.mode === 'booster';
        if (go) { go.classList.toggle('hx-go', !lock); go.classList.toggle('hx-lock', lock && !dm); go.textContent = dm ? '🛎 Заглянуть' : lock ? '🔒 Закрыто' : '▶ Играть'; }
        act.querySelectorAll('.store-act-btn').forEach(q => { if (q.textContent.includes('Оценить')) q.style.display = lock ? 'none' : ''; });
        let b = act.querySelector('.hx-acc');
        if (S.can && !b) { b = document.createElement('button'); b.className = 'store-act-btn hx-acc'; b.type = 'button'; b.onclick = open; act.appendChild(b); }
        if (b) { if (!S.can) b.remove(); else b.textContent = '🗝 Доступ' + (steps(g).length ? ' · ⏱' : ''); }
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
  const F = { mode: 'admin', s: [{ on: false, next: 'all', at: '' }, { on: false, next: 'booster', at: '' }], dirty: false, busy: false };
  const DAY = 864e5, p2 = n => String(n).padStart(2, '0');
  const loc = ms => { const d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const left = ms => { let s = Math.max(0, Math.round(ms / 1000)); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60; return (d ? d + ' д ' : '') + (d || h ? h + ' ч ' : '') + (d ? m + ' мин' : m + ' мин ' + p2(s) + ' с'); };
  function when(ms) { return new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); }
  /* что произойдёт в эту дату, словами */
  const turns = (from, to) => to === 'all' ? 'откроется для всех' : to === 'admin' ? 'закроется, останется только администрация' : from === 'all' ? 'закроет забеги для гостей: им останутся меню и обучение' : 'откроется для бустеров';
  const other = (m, was) => m !== was ? m : was === 'all' ? 'booster' : 'all';
  function fix() { const [a, b] = F.s; a.next = other(a.next, F.mode); b.next = other(b.next, a.next); if (!a.on) b.on = false; }
  function fill() {
    const g = get(HOTEL) || { mode: 'admin' }, q = steps(g); F.mode = g.mode;
    F.s[0] = q[0] ? { on: true, next: q[0].mode, at: loc(q[0].at) } : { on: false, next: 'all', at: '' };
    F.s[1] = q[1] ? { on: true, next: q[1].mode, at: loc(q[1].at) } : { on: false, next: 'booster', at: '' };
    fix(); F.dirty = false; paint();
  }
  const Q = [[['10 мин', 10], ['1 час', 60], ['3 часа', 180], ['12 часов', 720], ['Сутки', 1440], ['3 дня', 4320]], [['+1 день', 1440], ['+3 дня', 4320], ['+неделя', 10080], ['+2 недели', 20160], ['+месяц', 43200]]];
  function build() {
    if ($('hxa')) return;
    const w = document.createElement('div'); w.id = 'hxa';
    const step = i => '<div class="t" data-i="' + i + '"><button class="sw" type="button"><u></u><span>' + (i ? '⏱ Вторая дата: сменить ещё раз' : '⏱ Первая дата: сменить режим') + '</span></button><div class="tb"><label>' + (i ? 'Потом переключить на' : 'Когда время выйдет, переключить на') + '</label><div class="seg">'
      + Object.keys(MODES).map(k => '<button type="button" data-n="' + k + '">' + MODES[k].i + ' ' + MODES[k].t.replace('Только администрация', 'Админы') + '</button>').join('')
      + '</div><label>Дата и время (твоё местное)</label><input type="datetime-local"><label>' + (i ? 'Или после первой даты' : 'Или быстро') + '</label><div class="qk">' + Q[i].map(q => '<button type="button" data-q="' + q[1] + '">' + q[0] + '</button>').join('') + '</div></div></div>';
    w.innerHTML = '<div class="bx" role="dialog" aria-modal="true" aria-label="Кому открыт отель"><i class="hx-f"></i><button class="x" type="button" aria-label="Закрыть">✕</button><h3>Кому открыт отель</h3><div class="now"></div>'
      + Object.keys(MODES).map(k => '<button class="o" type="button" data-m="' + k + '"><i>' + MODES[k].i + '</i><span><b>' + MODES[k].t + '</b><small>' + MODES[k].d + '</small></span></button>').join('')
      + step(0) + step(1) + '<div class="sum"></div><button class="sv" type="button">Сохранить</button><button class="pv" type="button">▶ Посмотреть заставку открытия</button></div>';
    document.body.appendChild(w);
    w.addEventListener('click', e => {
      if (e.target === w || e.target.closest('.x')) return close();
      const o = e.target.closest('.o'), n = e.target.closest('[data-n]'), q = e.target.closest('[data-q]'), t = e.target.closest('.t'), i = t ? +t.dataset.i : 0, x = F.s[i];
      if (o) F.mode = o.dataset.m;
      else if (n) x.next = n.dataset.n;
      else if (q) x.at = loc((i ? Date.parse(F.s[0].at) || Date.now() : Date.now()) + q.dataset.q * 60000);
      else if (e.target.closest('.sw')) { x.on = !x.on; if (x.on && !x.at) x.at = loc(i ? (Date.parse(F.s[0].at) || Date.now()) + 7 * DAY : Date.now() + 36e5); }
      else if (e.target.closest('.sv')) return save();
      else if (e.target.closest('.pv')) return preview();
      else return;
      fix(); F.dirty = true; paint();
    });
    w.querySelectorAll('input').forEach((p, i) => p.addEventListener('input', e => { F.s[i].at = e.target.value; F.dirty = true; paint(true); }));
    addEventListener('keydown', e => { if (e.key === 'Escape' && w.classList.contains('on')) close(); });
  }
  function bad() {
    const [a, b] = F.s; if (!a.on) return ''; const t = Date.parse(a.at), u = Date.parse(b.at);
    if (!a.at || isNaN(t)) return 'Укажи первую дату и время'; if (t <= now() + 15000) return 'Первая дата уже прошла'; if (a.next === F.mode) return 'Первая дата должна включать другой режим';
    if (!b.on) return ''; if (!b.at || isNaN(u)) return 'Укажи вторую дату и время'; if (u <= t) return 'Вторая дата должна быть позже первой'; if (b.next === a.next) return 'Вторая дата должна включать другой режим'; return '';
  }
  function paint(keep) {
    const w = $('hxa'); if (!w) return;
    w.querySelectorAll('.o').forEach(b => b.classList.toggle('on', b.dataset.m === F.mode));
    w.querySelectorAll('.t').forEach((t, i) => {
      const x = F.s[i], was = i ? F.s[0].next : F.mode; t.style.display = i && !F.s[0].on ? 'none' : '';
      t.querySelectorAll('[data-n]').forEach(b => { b.classList.toggle('on', b.dataset.n === x.next); b.disabled = b.dataset.n === was; });
      t.querySelector('.sw').classList.toggle('on', x.on); t.querySelector('.tb').classList.toggle('on', x.on);
      if (!keep) t.querySelector('input').value = x.at;
    });
    tick();
  }
  function tick() {
    const w = $('hxa'); if (!w || !w.classList.contains('on')) return;
    const g = get(HOTEL), b = bad(), s = w.querySelector('.sum'), q = steps(g);
    w.querySelector('.now').innerHTML = g ? 'Сейчас: <b>' + MODES[g.mode].t + '</b>' + (q[0] ? '<br>Через <b>' + left(q[0].at - now()) + '</b> ' + turns(g.mode, q[0].mode) : '') + (q[1] ? '<br><b>' + when(q[1].at) + '</b> ' + turns(q[0].mode, q[1].mode) : '') : 'Загружаю…';
    s.classList.toggle('bad', !!b);
    s.textContent = b || (F.dirty ? (g && F.mode === g.mode ? 'Сейчас останется открыт для ' : 'Сразу откроется для ') + MODES[F.mode].s + '.' + (F.s[0].on ? ' ' + when(Date.parse(F.s[0].at)) + ' ' + turns(F.mode, F.s[0].next) + '.' : '') + (F.s[1].on ? ' ' + when(Date.parse(F.s[1].at)) + ' ' + turns(F.s[0].next, F.s[1].next) + '.' : '') : '');
    const v = w.querySelector('.sv'); v.disabled = F.busy || !!b || !F.dirty || !g; v.textContent = F.busy ? 'Сохраняю…' : F.dirty || !g ? 'Сохранить' : 'Сохранено ✓';
    w.querySelector('.pv').style.display = window.HLAUNCH ? '' : 'none';
  }
  async function open() { if (!S.can && !(await load(0) && S.can)) { showToast('🔒 Доступ меняют только создатели'); return; } build(); $('hxa').classList.add('on'); fill(); clearInterval(S.iv); S.iv = setInterval(tick, 1000); if (await load(0) && !F.dirty) fill(); decorate(); }
  function close() { const w = $('hxa'); if (w) w.classList.remove('on'); clearInterval(S.iv); }
  /* показать заставку только себе */
  function preview() { if (!window.HLAUNCH) return; close(); try { closeGamesTablet(); } catch (e) {} try { if ($('admin-panel').classList.contains('open')) toggleAdminPanel(); } catch (e) {} HLAUNCH.demo(); }
  async function save() {
    if (F.busy || bad()) return;
    const g = get(HOTEL);
    if (F.mode === 'all' && g && g.mode !== 'all' && !confirm('Открыть отель для всех, даже без аккаунта, прямо сейчас?')) return;
    F.busy = true; tick();
    try {
      const { data: r, error } = await sb.rpc('game_access_plan', { p_game: HOTEL, p_mode: F.mode, p_steps: F.s.filter(x => x.on).map(x => ({ mode: x.next, at: new Date(x.at).toISOString() })) });
      if (error) throw error; if (!r || !r.ok) throw new Error(r && r.err || 'Не сохранилось');
      const n = F.s.filter(x => x.on).length; take(r, uid()); F.busy = false; fill(); decorate(); showToast('🏨 Готово: ' + (n ? (n > 1 ? 'обе даты сохранены' : 'дата сохранена') : 'отель открыт для ' + MODES[F.mode].s));
    } catch (e) { showToast('❌ ' + (e && e.message || e)); }
    F.busy = false; tick();
  }
  load().then(decorate);
  return { load, get, check, demo, why, open, decorate, refresh, steps, now, uid, HOTEL, _S: S };
})();
