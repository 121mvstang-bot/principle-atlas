// 原理圖鑑｜路由：#home / #drone / #motor / #prop / #esc / #machinery / 待製作頁
(function () {
  const TODO = {
  };
  const VIEWS = ['home', 'drone', 'motor', 'prop', 'esc', 'battery', 'pm', 'sensor', 'control', 'comms', 'frame', 'machinery', 'car'];
  // 陸上動力頁：#machinery = 曳引機、#car = 同一頁切到汽車（模型存在 body[data-model]）
  const ALIAS = { car: 'machinery' };
  const pick = document.getElementById('mach-model'), mtitle = document.getElementById('mach-title');
  if (pick) pick.addEventListener('change', () => { location.hash = pick.value === 'car' ? 'car' : 'machinery'; });
  // 常見的別名／舊網址：自動導向正確的頁面（#pdb → 分電板 #pm、#fc → 飛行控制 #control …）
  const REDIRECT = { pdb: 'pm', fc: 'control', flight: 'control', propeller: 'prop', tractor: 'machinery', uav: 'drone', index: 'home', '': 'home' };
  function toast(msg) {
    let t = document.getElementById('route-toast');
    if (!t) { t = document.createElement('div'); t.id = 'route-toast'; t.className = 'route-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3600);
  }
  window.SITE_TOAST = toast;
  function go() {
    let h = (location.hash || '#home').slice(1);
    const raw = decodeURIComponent(h), base = raw.split(':')[0].toLowerCase();
    if (REDIRECT[base] !== undefined && !VIEWS.includes(base)) { history.replaceState(null, '', '#' + REDIRECT[base]); h = REDIRECT[base]; }
    else if (!VIEWS.includes(h) && !TODO[h]) {
      if (VIEWS.includes(base)) h = base;   // #machinery:3 這類章節網址：先進到主題頁
      else { toast(`找不到「#${raw}」這個頁面，已回到首頁。`); history.replaceState(null, '', '#home'); h = 'home'; }
    }
    const view = TODO[h] ? 'todo' : (ALIAS[h] || h);
    if (view === 'machinery') { const m = h === 'car' ? 'car' : 'tractor'; document.body.dataset.model = m; if (pick) pick.value = m; if (mtitle) mtitle.textContent = m === 'car' ? '汽車' : '曳引機'; }
    document.body.dataset.view = view;
    document.querySelectorAll('.view').forEach(v => v.hidden = v.dataset.view !== view);
    document.querySelectorAll('[data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === h ? 'page' : 'false'));
    document.querySelectorAll('.navdd').forEach(d => d.open = false);
    if (TODO[h]) { const [k, t, d, items] = TODO[h];
      document.getElementById('todo-k').textContent = k; document.getElementById('todo-t').textContent = t;
      document.getElementById('todo-d').textContent = d || '這個專題還在製作中。';
      document.getElementById('todo-list').innerHTML = items.map(i => `<div class="card dis"><span class="st">待製作</span><b>${i}</b></div>`).join(''); }
    window.dispatchEvent(new Event('resize'));
  }
  // 麵包屑：每個主題頁的標題上方加「首頁 / 無人機 / 馬達」路徑（名稱取自各頁的 h1）
  const NAMES = { drone: '無人機', motor: '馬達', prop: '螺旋槳', esc: '電子調速器', battery: '鋰電池', pm: '分電板', sensor: '感測器', control: '飛行控制', comms: '通訊與定位', frame: '機架' };   // 各頁 h1 會隨小節改變，麵包屑用固定名稱
  const DRONE_SUB = ['motor', 'prop', 'esc', 'battery', 'pm', 'sensor', 'control', 'comms', 'frame'];
  function crumbs() {
    document.querySelectorAll('.view[data-view]').forEach(v => {
      const k = v.dataset.view; if (k === 'home' || k === 'todo') return;
      const tt = v.querySelector('.stage-title'); if (!tt || tt.querySelector('.crumbs')) return;
      const h1 = tt.querySelector('h1'), name = NAMES[k] || (h1 ? h1.textContent.trim() : '');
      const nav = document.createElement('nav'); nav.className = 'crumbs'; nav.setAttribute('aria-label', '目前位置');
      const parts = [['#home', '首頁']];
      if (DRONE_SUB.includes(k)) parts.push(['#drone', '無人機']);
      nav.innerHTML = parts.map(([u, t]) => `<a href="${u}">${t}</a>`).join('<span aria-hidden="true">/</span>') + `<span aria-hidden="true">/</span><span aria-current="page" class="cur">${name}</span>`;
      tt.insertBefore(nav, tt.firstChild);
      if (k === 'machinery' && h1) new MutationObserver(() => { nav.querySelector('.cur').textContent = h1.textContent.trim(); }).observe(h1, { childList: true, characterData: true, subtree: true });
    });
  }
  crumbs();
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
