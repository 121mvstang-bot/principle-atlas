// 原理圖鑑｜陸上動力頁（曳引機、汽車）共用：「顯示設定」浮動面板
// 12/10 使用者：顯示設定不該夾在每一節的說明欄裡；雙擊改旋轉中心、遮擋淡出也收進設定。
// 按鈕放在左上「分色／實際外觀／流體」旁邊（窄螢幕放在它下方），點開是一個小面板；內容由各頁的 build(body) 產生、綁定事件。
// o：{ stage（放按鈕與面板的容器）, anchor（外觀切換 #mlook）, key（'t'、'c'，id 前綴）, build(body) }
export function createSettings(o) {
  const wrap = document.createElement('div'); wrap.className = 'mset-wrap mset-' + o.key;
  wrap.innerHTML = `<button type="button" class="tool-btn mset-btn" aria-expanded="false" aria-controls="mset-${o.key}" title="顯示設定：引擎轉速、播放速度、剖切與 3D 操作" aria-label="顯示設定">⚙<span class="mset-lbl"> 顯示設定</span></button>
    <div class="mset" id="mset-${o.key}" role="dialog" aria-label="顯示設定" hidden><div class="mset-h"><b>顯示設定</b><button type="button" class="mset-x" aria-label="關閉顯示設定">×</button></div><div class="mset-b"></div></div>`;
  o.stage.appendChild(wrap);
  const btn = wrap.querySelector('.mset-btn'), box = wrap.querySelector('.mset'), body = wrap.querySelector('.mset-b');
  o.build(body);
  const place = () => {
    const a = o.anchor; if (!a || !a.offsetParent) return;
    const sr = o.stage.getBoundingClientRect(), ar = a.getBoundingClientRect();
    if (innerWidth < 861) { wrap.style.left = 'auto'; wrap.style.right = Math.round(sr.right - ar.right) + 'px'; wrap.style.top = Math.round(ar.bottom - sr.top + 6) + 'px'; wrap.classList.add('narrow'); }
    else { wrap.style.right = 'auto'; wrap.style.left = Math.round(ar.right - sr.left + 8) + 'px'; wrap.style.top = Math.round(ar.top - sr.top) + 'px'; wrap.classList.remove('narrow'); }
  };
  const open = on => { box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) place(); };
  btn.addEventListener('click', () => open(box.hidden));
  wrap.querySelector('.mset-x').addEventListener('click', () => { open(false); btn.focus(); });
  document.addEventListener('pointerdown', e => { if (!box.hidden && !wrap.contains(e.target)) open(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { open(false); btn.focus(); } });
  addEventListener('resize', place); addEventListener('hashchange', () => setTimeout(place, 0));
  if (window.ResizeObserver && o.anchor) new ResizeObserver(place).observe(o.anchor);
  setTimeout(place, 0); setTimeout(place, 800);
  return { body, place, open };
}
