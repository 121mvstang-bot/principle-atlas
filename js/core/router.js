// 原理圖鑑｜路由：#home / #drone / #motor / #prop / #esc / #machinery / 待製作頁
(function () {
  const TODO = {
  };
  const VIEWS = ['home', 'drone', 'motor', 'prop', 'esc', 'battery', 'pm', 'sensor', 'control', 'comms', 'frame', 'machinery', 'car'];
  // 陸上動力頁：#machinery = 曳引機、#car = 同一頁切到汽車（模型存在 body[data-model]）
  const ALIAS = { car: 'machinery' };
  const pick = document.getElementById('mach-model'), mtitle = document.getElementById('mach-title');
  if (pick) pick.addEventListener('change', () => { location.hash = pick.value === 'car' ? 'car' : 'machinery'; });
  function go() {
    let h = (location.hash || '#home').slice(1);
    if (!VIEWS.includes(h) && !TODO[h]) h = 'home';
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
