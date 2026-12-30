// 原理圖鑑｜路由與麵包屑（網址表在 js/data/topics.js 的 VIEWS）
(function () {
  const TODO = {
  };
  // 網址、別名、名稱、層級都登錄在 js/data/topics.js
  const REG = window.TOPIC_REG, VIEWS = Object.keys(REG.VIEWS), REDIRECT = REG.REDIRECT;
  // 陸上動力頁：#machinery = 曳引機、#car = 同一頁切到汽車（模型存在 body[data-model]）
  const ALIAS = Object.fromEntries(VIEWS.filter(v => REG.VIEWS[v].section).map(v => [v, REG.VIEWS[v].section]));
  // 12/11：曳引機／汽車的模型下拉選單已移除，兩頁由首頁卡片、目錄、#machinery／#car 連結進入
  const mtitle = document.getElementById('mach-title');
  function toast(msg) {
    let t = document.getElementById('route-toast');
    if (!t) { t = document.createElement('div'); t.id = 'route-toast'; t.className = 'route-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3600);
  }
  window.SITE_TOAST = toast;
  function go() {
    let h = (location.hash || '#home').slice(1);
    const raw = decodeURIComponent(h), base = raw.split(':')[0].toLowerCase();
    if (REDIRECT[base] !== undefined && !VIEWS.includes(base)) {
      if (/:\d/.test(raw) || base === 'engines') try { sessionStorage.setItem('link:' + base, JSON.stringify({ step: +raw.split(':')[1] || (base === 'engines' && !/:/.test(raw) ? 3 : 0) })); } catch (e) {}   // #engines:6 這類舊章節網址
      history.replaceState(null, '', '#' + REDIRECT[base]); h = REDIRECT[base]; }
    else if (!VIEWS.includes(h) && !TODO[h]) {
      if (VIEWS.includes(base)) { h = base;   // #tyre:3 這類章節網址：換成現在的頁面與步驟
        if (/:(\d+(\.\d+)?|[a-z]+)$/.test(raw)) { const [v, st] = window.LINK.at(base + raw.slice(base.length)); h = v; try { sessionStorage.setItem('link:' + v, JSON.stringify({ step: Number.isInteger(+st) ? +st : 0 })); } catch (e) {} history.replaceState(null, '', '#' + v); } }
      else { toast(`找不到「#${raw}」這個頁面，已回到首頁。`); history.replaceState(null, '', '#home'); h = 'home'; }
    }
    const view = TODO[h] ? 'todo' : (ALIAS[h] || h);
    if (view === 'machinery') { const m = h === 'car' ? 'car' : 'tractor'; document.body.dataset.model = m; if (mtitle) mtitle.textContent = m === 'car' ? '汽車' : '曳引機'; }
    document.body.dataset.view = view;
    document.querySelectorAll('.view').forEach(v => v.hidden = v.dataset.view !== view);
    document.querySelectorAll('[data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === h ? 'page' : 'false'));
    document.querySelectorAll('.navdd').forEach(d => d.open = false);
    if (TODO[h]) { const [k, t, d, items] = TODO[h];
      document.getElementById('todo-k').textContent = k; document.getElementById('todo-t').textContent = t;
      document.getElementById('todo-d').textContent = d || '這個專題還在製作中。';
      document.getElementById('todo-list').innerHTML = items.map(i => `<div class="card dis"><span class="st">待製作</span><b>${i}</b></div>`).join(''); }
    crumbs(h);
    window.dispatchEvent(new Event('resize'));
  }
  // 麵包屑：首頁 / 系統｜元件｜理論（無人機的元件頁：無人機）/ 本頁；層級連到首頁的那一區。從別頁的連結過來時，最前面多一顆「← 回到曳引機 3.2」
  function crumbs(v) {
    const V = REG.VIEWS[v]; if (!V || !V.layer) return;
    const sec = document.querySelector(`.view[data-view="${V.section || v}"]`), tt = sec && sec.querySelector('.stage-title'); if (!tt) return;
    let nav = tt.querySelector('.crumbs');
    if (!nav) { nav = document.createElement('nav'); nav.className = 'crumbs'; nav.setAttribute('aria-label', '目前位置'); tt.prepend(nav); }
    const o = window.LINK.origin(v), L = REG.layer(V.layer), sep = '<span aria-hidden="true">/</span>', P = V.parent && REG.VIEWS[V.parent];
    nav.innerHTML = `${o ? `<button type="button" class="lk back" data-back>← 回到${o.label}</button>` : ''}<span class="cr">${[`<a href="#home">首頁</a>`, P ? `<a href="#${V.parent}">${P.name}</a>` : `<a href="#home" data-layer="${L.id}">${L.name}</a>`, `<span aria-current="page" class="cur">${V.name}</span>`].join(sep)}</span>`;
  }
  // 層級連結：回首頁並捲到那一區
  document.addEventListener('click', e => { const a = e.target.closest('a[data-layer]'); if (!a) return; e.preventDefault(); location.hash = 'home';
    setTimeout(() => { const t = document.getElementById('layer-' + a.dataset.layer); if (t) t.scrollIntoView({ block: 'start' }); }, 60); });
  addEventListener('hashchange', go); go();

  // 字體大小：改根元素字級（版面多用 rem，會一起縮放），存在 localStorage
  const fs = document.getElementById('font-size');
  if (fs) {
    let cur = 100; try { cur = JSON.parse(localStorage.getItem('lmal.font')) || 100; } catch (e) {}
    if (cur !== 100 && cur !== 115) { cur = 100; document.documentElement.style.fontSize = ''; }
    const mark = () => fs.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.f === cur));
    fs.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; cur = +b.dataset.f;
      document.documentElement.style.fontSize = cur === 100 ? '' : cur + '%';
      try { localStorage.setItem('lmal.font', JSON.stringify(cur)); } catch (e) {}
      mark(); window.dispatchEvent(new Event('resize')); });
    mark();
  }

})();
