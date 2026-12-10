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
  // 12/10：說明欄寬度可調：拖曳說明欄左緣的把手（桌機），寬度存在 localStorage（lmal.pw），全站共用；雙擊把手還原預設
  const PW = 'lmal.pw', MIN = 340, maxW = () => Math.max(MIN, Math.min(860, Math.round(innerWidth * 0.62)));
  const setW = w => { if (w == null) { root.style.removeProperty('--pw'); return; } w = Math.max(MIN, Math.min(maxW(), Math.round(w))); root.style.setProperty('--pw', w + 'px'); };
  let saved = null; try { saved = +localStorage.getItem(PW) || null; } catch (e) {}
  if (saved) setW(saved);
  const keep = () => { try { const v = getComputedStyle(root).getPropertyValue('--pw').trim(); if (v) localStorage.setItem(PW, parseInt(v, 10)); else localStorage.removeItem(PW); } catch (e) {} };
  const fire = () => dispatchEvent(new Event('resize'));
  document.querySelectorAll('section.view > aside.info').forEach(aside => {
    const h = document.createElement('div'); h.className = 'pw-grip'; h.tabIndex = 0; h.setAttribute('role', 'separator'); h.setAttribute('aria-orientation', 'vertical');
    h.setAttribute('aria-label', '調整說明欄寬度（拖曳，或用左右方向鍵；雙擊還原）'); h.title = '拖曳調整說明欄寬度・雙擊還原';
    aside.appendChild(h);
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add('on');
      const right = aside.getBoundingClientRect().right;
      const mv = ev => { setW(right - ev.clientX); fire(); };
      const up = () => { h.classList.remove('on'); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); keep(); };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
    h.addEventListener('dblclick', () => { setW(null); keep(); fire(); });
    h.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
      setW(aside.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 40 : -40)); keep(); fire(); });
  });
  addEventListener('resize', () => { const v = parseInt(getComputedStyle(root).getPropertyValue('--pw'), 10); if (v && v > maxW()) setW(maxW()); });
  // 鍵盤：[ 切換（輸入框內不觸發）
  addEventListener('keydown', e => {
    if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    set(!on);
  });
  sync();
})();
