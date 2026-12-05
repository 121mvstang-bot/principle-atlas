// 右側說明欄（aside.info）收合：每個有說明欄的頁面，在 3D 畫面靠說明欄那一側加一顆按鈕。
// 收合狀態全站共用（html.pfold），存在 localStorage；3D 畫面靠各頁的 ResizeObserver 自動放大。
(function () {
  const KEY = 'lmal.pfold';
  const root = document.documentElement;
  let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}
  const btns = [];
  function sync() {
    root.classList.toggle('pfold', on);
    btns.forEach(b => {
      b.setAttribute('aria-expanded', String(!on));
      b.setAttribute('aria-label', on ? '展開說明欄' : '收合說明欄');
      b.title = on ? '展開說明欄' : '收合說明欄';
      b.querySelector('span').textContent = on ? '說明' : '';
    });
  }
  function set(v) { on = v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} sync(); }
  window.panelFold = { set, get: () => on };
  document.querySelectorAll('section.view').forEach(sec => {
    const stage = sec.querySelector(':scope > .stage'), aside = sec.querySelector(':scope > aside.info');
    if (!stage || !aside) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pfold-btn';
    b.innerHTML = '<i aria-hidden="true"></i><span></span>';
    b.addEventListener('click', e => { e.stopPropagation(); set(!on); });
    stage.appendChild(b); btns.push(b);
  });
  // 鍵盤：[ 切換（輸入框內不觸發）
  addEventListener('keydown', e => {
    if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    set(!on);
  });
  sync();
})();
