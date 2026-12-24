// 原理圖鑑｜「進階」框、陸上動力頁說明欄整理、手機抽屜與 3D 標籤防撞（全站共用）
// 用法：進階內容包在 <details class="adv">（ADV.box 產生）；曳引機與汽車每節畫好後呼叫 ADV.layer。
(function () {
  const LS = 'yl-adv';
  const advOn = () => { try { return localStorage.getItem(LS) === '1'; } catch (e) { return false; } };
  window.ADV = {
    on: advOn,
    set(v) { try { localStorage.setItem(LS, v ? '1' : '0'); } catch (e) {} document.documentElement.classList.toggle('adv-on', !!v); document.querySelectorAll('details.adv').forEach(d => { d.open = v; }); document.querySelectorAll('[data-adv-toggle]').forEach(b => { b.setAttribute('aria-pressed', String(v)); }); },
    // 產生 HTML 片段（各頁可直接呼叫）
    box: (inner, label) => `<details class="adv"><summary><span class="adv-tag">進階</span>${(label || '進階：公式、符號與更多數字').replace(/^進階：/, '')}</summary><div class="adv-in">${inner}</div></details>`,
    toggle: () => '',   // 12/11：取消全站「進階內容」開關；進階內容一律收在標明內容的「進階」框裡
  };

  // 陸上動力頁（曳引機、汽車）每一步畫好之後呼叫：把公式、符號表與第 keep 張以後的結果卡移進「進階」。
  const FORMULA = /[=·×÷√²³∫Σπ∠∝]|\^|<sub>|<sup>| \/ | \+ /;   // 12/11：加 ∝、^、半形「 + 」（例：「功率 ∝ 推力^1.5」、「IVO + EVC」）
  window.ADV.FORMULA = FORMULA;   // 無人機頁說明欄（js/drone/panel.js）共用同一規則
  window.ADV.layer = function (root, key) {
    const body = root && root.querySelector('.step-body'); if (!body) return;
    const sp = root.querySelector('.stepper'), cur = sp && sp.querySelector('[aria-selected="true"]'); if (sp && cur && sp.scrollWidth > sp.clientWidth) sp.scrollLeft = cur.offsetLeft - sp.clientWidth / 2 + cur.offsetWidth / 2;
    // 結果卡下的小字若是公式，基礎模式不顯示（html.adv-on 時才顯示）；「建議 ≥ 2」這類說明照常顯示
    body.querySelectorAll('.res .how').forEach(h => { if (FORMULA.test(h.innerHTML)) h.classList.add('how-f'); });
    if (body.dataset.layered) return; body.dataset.layered = '1';
    const tidy = TIDY.has(key);
    if (tidy) gearIntoLab(root, body);
    const after = tidy ? tidyTop(body) : null;
    // 手機（說明欄只有下半螢幕）：共用原理標記移到操作框之後；「顯示設定」移到正文之後，首屏是標題 → 首段 → 本節操作
    if (tidy && MOB()) {
      const sb = after && body.querySelector(':scope > .shared-badge'); if (sb) after.after(sb);
      const disp = root.querySelector(':scope > .tr-disp'), nav = root.querySelector(':scope > .step-nav'); if (disp && nav) nav.before(disp);
    }
    if (window.MSHEET) window.MSHEET.shown();   // 所有頁（含無人機原理頁）：收在 peek 時換步驟，拉回 half
    const move = [];
    // 沒有公式的步驟，符號表就是一般名詞解釋，留在基礎內容
    const sel = body.querySelector('.fx') ? ':scope .fx, :scope table.gloss, :scope .adv-only' : ':scope .adv-only';
    // 清單裡個別標 adv-only 的項目，集中成一個清單再移進進階
    const liAdv = [...body.querySelectorAll(':scope li.adv-only')]; if (liAdv.length) { const ul = document.createElement('ul'); ul.className = 'simple small'; liAdv.forEach(li => ul.appendChild(li)); body.appendChild(ul); ul.classList.add('adv-only'); }
    body.querySelectorAll('ul.simple').forEach(u => { if (!u.children.length) u.remove(); });
    body.querySelectorAll(sel).forEach(e => { if (!e.closest('details.adv') && !(e.parentElement && e.parentElement.closest('.adv-only'))) move.push(e); });
    const keep = tidy ? 2 : 3, extra = [];   // 陸上動力頁：結果卡只留最重要的 2 張（一列），其餘在進階
    body.querySelectorAll(':scope .res').forEach(r => { if (r.closest('details.adv')) return; const c = [...r.children]; if (c.length > keep) { const g = document.createElement('div'); g.className = 'res'; c.slice(keep).forEach(x => g.appendChild(x)); extra.push(g); } });
    // 12/11：結果卡下的公式小字（how-f）不留在正文，集中到進階框的「計算方式」清單（標出是哪一個數字的算法）
    const how = [];
    body.querySelectorAll('.res .how-f').forEach(h => { if (h.closest('details.adv')) return; const card = h.parentElement, lab = card && card.querySelector('span'); how.push(`<li><b>${lab ? lab.textContent : ''}</b>：${h.innerHTML}</li>`); h.remove(); });
    if (move.length || extra.length || how.length) {
      // 進階框的標題直接列出裡面有什麼，不必展開或重讀正文才知道多了哪些
      const parts = [];
      if (how.length) parts.push('計算方式');
      if (move.some(e => e.classList && e.classList.contains('fx'))) parts.push('公式');
      if (move.some(e => e.matches && e.matches('table.gloss'))) parts.push('符號表');
      if (extra.length) parts.push('更多數字');
      if (move.some(e => e.classList && e.classList.contains('adv-only') && !e.classList.contains('fx'))) parts.push('補充');
      const tmp = document.createElement('div'); tmp.innerHTML = window.ADV.box('', '進階：' + (parts.join('、') || '更多內容')); const det = tmp.firstElementChild, inn = det.querySelector('.adv-in');
      if (how.length) inn.insertAdjacentHTML('beforeend', `<div class="adv-how"><div class="adv-h">計算方式</div><ul class="simple small">${how.join('')}</ul></div>`);
      move.forEach(e => inn.appendChild(e)); extra.forEach(g => inn.appendChild(g));
      const refs = body.querySelector('.refs-h'); if (refs && !tidy) body.insertBefore(det, refs); else body.appendChild(det);
    }
    if (tidy) tidyEnd(body);
  };
  // ---------- 陸上動力頁（曳引機、汽車）的說明欄版面：比照無人機各節的層次 ----------
  // 標題 → 首段（p.lead，一兩句專業定義）→ 本節操作＋即時結果（最多 3 張卡）→ 正文 → 收合：補充說明、進階（公式、符號、更多數字）、來源
  const TIDY = new Set(['machinery', 'car']);
  const MOB = () => matchMedia('(max-width: 860px)').matches;
  function tidyTop(body) {
    const kids = () => [...body.children];
    const lead = kids().find(e => e.tagName === 'P' && !e.classList.contains('small') && !e.classList.contains('easy') && !e.classList.contains('tr-ctl-src'));
    if (lead) lead.classList.add('lead');
    const lab = body.querySelector(':scope > .tr-ctl-lab');
    // 操作提示小字：緊接在操作框前或後的 p.small
    const isTip = e => e && e.tagName === 'P' && e.classList.contains('small') && !e.classList.contains('tr-ctl-src') && e !== lead;
    const tip = lab && (isTip(lab.nextElementSibling) ? lab.nextElementSibling : isTip(lab.previousElementSibling) ? lab.previousElementSibling : null);
    const res = [...body.querySelectorAll(':scope > .res')];
    // 第一組結果卡跟著操作框；其他組移進進階
    // 首段以冒號結尾、緊接著表格或清單時，兩者是同一段：操作框放在表格之後
    let at = lead && /[：:]\s*$/.test(lead.textContent) && lead.nextElementSibling && /^(TABLE|OL|UL)$/.test(lead.nextElementSibling.tagName) ? lead.nextElementSibling : lead;
    at = at || body.querySelector(':scope > h3');
    // 順序：操作框 → 即時結果 → 操作提示小字
    if (lab && at) { at.after(lab); at = lab; if (res.length) { lab.after(res[0]); at = res[0]; } if (tip) { at.after(tip); at = tip; } }
    res.slice(1).forEach(r => r.classList.add('adv-only'));
    return lab ? at : null;   // 操作區塊（操作框、結果、提示）的最後一個元素
  }
  // 汽車台架節的檔位列（.tr-gearbar，原在說明欄頁首）移進「本節操作」框最上面；沒有操作框的節（1.2）建一個
  function gearIntoLab(root, body) {
    const gb = root.querySelector(':scope > .tr-gearbar'); if (!gb) return;
    let lab = body.querySelector(':scope > .tr-ctl-lab');
    if (!lab) { lab = document.createElement('div'); lab.className = 'tr-ctl-lab'; lab.innerHTML = '<div class="tr-ctl-h">本節操作<span>選檔位；後輪在台架上空轉，車子不會移動</span></div>'; body.appendChild(lab); }
    lab.querySelector('.tr-ctl-h').after(gb);
  }
  function tidyEnd(body) {
    const det = (cls, label, nodes) => { if (!nodes.length) return null; const d = document.createElement('details'); d.className = 'more ' + cls;
      d.innerHTML = `<summary>${label}</summary>`; const box = document.createElement('div'); box.className = 'more-in'; nodes.forEach(n => box.appendChild(n)); d.appendChild(box); return d; };
    const notes = [...body.querySelectorAll(':scope > ul.simple.small, :scope > ul.note')];
    const srcs = [...body.querySelectorAll(':scope > .tr-ctl-src, :scope > .refs-h, :scope > ul.refs')];
    const adv = body.querySelector(':scope > details.adv');
    const n = det('more-notes', '補充說明', notes); if (n) { if (adv) body.insertBefore(n, adv); else body.appendChild(n); }
    // 來源：「來源：」字樣改成收合標題
    srcs.forEach(s => { if (s.classList.contains('tr-ctl-src')) s.innerHTML = s.innerHTML.replace(/^來源：/, ''); });
    const s = det('more-src', '來源', srcs); if (s) body.appendChild(s);
  }

  // ---------- 手機：陸上動力頁（曳引機、汽車）的說明欄是可拖曳的下方面板（bottom sheet） ----------
  // 三段高度：peek（只露出章節列，3D 幾乎全螢幕）、half（預設，約一半）、full（3D 只留上方一條）。
  // 拖曳說明欄頂端的把手，放開時吸附到最近的一段；點一下把手在 half ↔ full 間切換（peek 時回到 half）；鍵盤 ↑／↓ 也可。
  // 用 grid-template-rows 改 3D 與說明欄的分配，3D 畫面靠各頁的 ResizeObserver 自動調整。狀態存 localStorage。
  // 12/02 起全站共用：曳引機／汽車（section.trlab）、無人機各原理頁（section.mlab，說明欄一直開著）、無人機整機頁（section.hero，點零件才打開）。
  // 狀態全站一個（lmal.msheet），換頁時沿用。
  (function sheet() {
    const secs = [...document.querySelectorAll('section.view.mlab, section.view.hero')].filter(s => s.querySelector(':scope > aside.info'));
    if (!secs.length) return;
    const KEY = 'lmal.msheet', root = document.documentElement, SNAP = ['peek', 'half', 'full'];
    let st = 'half'; try { st = localStorage.getItem(KEY) || 'half'; } catch (e) {}
    if (!SNAP.includes(st)) st = 'half';
    // 說明欄需點開才出現的頁（曳引機、汽車、無人機整機）看 .open；無人機原理頁說明欄常駐
    const needsOpen = sec => sec.classList.contains('trlab') || sec.classList.contains('hero');
    const C = secs.map(sec => {
      const panels = [...sec.querySelectorAll(':scope > aside.info')];
      const handles = panels.map(a => { const h = document.createElement('button'); h.type = 'button'; h.className = 'msheet';
        h.innerHTML = '<i aria-hidden="true"></i>'; a.prepend(h); return h; });
      return { sec, panels, handles };
    });
    const cur = c => c.panels.find(a => !a.hidden && a.offsetParent !== null);
    // peek：把手＋頁首（.ph：標題與節號列），最多佔 40%
    const peekH = c => { const a = cur(c); if (!a) return 120; const ph = a.querySelector('.ph'), hd = a.querySelector('.msheet');
      return Math.round(Math.min(c.sec.clientHeight * 0.4, (hd ? hd.offsetHeight : 0) + (ph ? ph.offsetHeight : 90) + 2)); };
    const hOf = (c, s) => { const H = c.sec.clientHeight; return s === 'peek' ? peekH(c) : s === 'full' ? Math.round(Math.max(H * 0.6, H - 128)) : Math.round(H * 0.52); };
    const active = c => MOB() && (!needsOpen(c.sec) || c.sec.classList.contains('open')) && !root.classList.contains('pfold') && !!cur(c);
    function apply1(c) {
      c.sec.dataset.sheet = st;
      c.handles.forEach(h => { const t = st === 'full' ? '縮小說明欄（可上下拖曳）' : '放大說明欄（可上下拖曳）'; h.setAttribute('aria-label', t); h.title = t; });
      // msheet-on 只在改變時才切換（同值也會觸發 MutationObserver，避免無限迴圈）
      const on = active(c); if (c.sec.classList.contains('msheet-on') !== on) c.sec.classList.toggle('msheet-on', on);
      if (!on) { c.sec.style.removeProperty('grid-template-rows'); return; }
      c.sec.style.setProperty('grid-template-rows', `minmax(0, 1fr) ${hOf(c, st)}px`, 'important');
    }
    const apply = () => C.forEach(apply1);
    function set(s) { st = s; try { localStorage.setItem(KEY, s); } catch (e) {} apply(); }
    C.forEach(c => {
      let drag = null, dragged = false;
      c.handles.forEach(h => {
        h.addEventListener('pointerdown', e => { if (!active(c)) return; drag = { y0: e.clientY, h0: hOf(c, st), cur: hOf(c, st), moved: false }; dragged = false; try { h.setPointerCapture(e.pointerId); } catch (er) {} });
        h.addEventListener('pointermove', e => { if (!drag) return; const dy = e.clientY - drag.y0; if (Math.abs(dy) > 6) drag.moved = true; if (!drag.moved) return;
          drag.cur = Math.min(c.sec.clientHeight - 64, Math.max(peekH(c), drag.h0 - dy)); c.sec.style.setProperty('grid-template-rows', `minmax(0, 1fr) ${drag.cur}px`, 'important'); });
        const end = () => { if (!drag) return; const d = drag; drag = null; if (!d.moved) return; dragged = true;
          // 吸附到最近的一段；拖得夠遠（> 48 px）時至少換一段，不會彈回原位
          let s = SNAP.map(k => [k, Math.abs(hOf(c, k) - d.cur)]).sort((a, b) => a[1] - b[1])[0][0];
          const i0 = SNAP.indexOf(st); if (s === st && Math.abs(d.cur - d.h0) > 48) s = SNAP[Math.max(0, Math.min(2, i0 + (d.cur > d.h0 ? 1 : -1)))];
          set(s); };
        h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
        h.addEventListener('click', () => { if (dragged) { dragged = false; return; } set(st === 'half' ? 'full' : 'half'); });
        h.addEventListener('keydown', e => { const i = SNAP.indexOf(st);
          if (e.key === 'ArrowUp') { set(SNAP[Math.min(2, i + 1)]); e.preventDefault(); } else if (e.key === 'ArrowDown') { set(SNAP[Math.max(0, i - 1)]); e.preventDefault(); } });
      });
    });
    const mo = new MutationObserver(() => apply());
    C.forEach(c => { mo.observe(c.sec, { attributes: true, attributeFilter: ['class', 'hidden'] }); c.panels.forEach(a => mo.observe(a, { attributes: true, attributeFilter: ['hidden'] })); });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-model', 'data-view'] });
    addEventListener('resize', apply);
    // 換頁（hash）後頁面才顯示：等版面就緒再算一次 peek 高度
    addEventListener('hashchange', () => requestAnimationFrame(apply));
    // 各節畫好時（ADV.layer）呼叫：收在 peek 時換節，自動拉回 half 讓內容看得到
    window.MSHEET = { shown() { if (st === 'peek' && C.some(active)) set('half'); else apply(); }, set, get: () => st };
    apply();
  })();

  document.documentElement.classList.remove('adv-on');
  // 3D 標籤避讓（各原理頁共用）：標籤互相重疊時依序往下推開，並限制在 3D 區域內。
  // 每幀在各頁 drawLabels 之後呼叫；els 為標籤元素，w、h 為畫布大小。
  const TR = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/;
  window.fixLabels = function (els, w, h) {
    const it = [];
    els.forEach(el => { if (el.style.display === 'none' || !el.isConnected) return; const m = TR.exec(el.style.transform); if (!m) return;
      it.push({ el, x: +m[1], y: +m[2], bw: el.offsetWidth, bh: el.offsetHeight }); });
    if (!it.length) return;
    it.sort((a, b) => a.y - b.y || a.x - b.x);
    const placed = [], gap = 2;
    for (const L of it) {
      // .slab 的 margin 為 -10px 0 0 6px：實際方框左上角 = (x + 6, y − 10)
      L.x = Math.min(Math.max(L.x, -6 + 2), w - L.bw - 6 - 2); L.y = Math.min(Math.max(L.y, 10 + 2), h - L.bh + 10 - 2);
      for (let k = 0; k < 8; k++) {
        const hit = placed.find(P => L.x + 6 < P.x + 6 + P.bw + gap && P.x + 6 < L.x + 6 + L.bw + gap && L.y - 10 < P.y - 10 + P.bh + gap && P.y - 10 < L.y - 10 + L.bh + gap);
        if (!hit) break;
        const down = hit.y + hit.bh + gap; L.y = down + L.bh - 10 - 2 > h ? hit.y - L.bh - gap : down;
      }
      placed.push(L); L.el.style.transform = `translate(${L.x}px, ${L.y}px)`;
    }
  };
  document.addEventListener('click', e => { const t = e.target.closest('[data-adv-toggle]'); if (t) window.ADV.set(t.getAttribute('aria-pressed') !== 'true'); });
})();
