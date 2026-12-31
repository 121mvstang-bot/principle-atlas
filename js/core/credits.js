// 原理圖鑑｜全站「來源與授權」：3D 模型（CC BY 4.0 必須標示作者）、照片、數據來源集中在一處。
// 開啟：任何 [data-credits] 按鈕（設定面板、首頁頁尾、曳引機與汽車說明欄底部）；Esc、×、點背景關閉。照片清單由 window.PHOTOS 自動產生。
(() => {
  const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  const BY4 = A('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0');
  const lic = l => l === '公有領域' ? '公有領域' : l === 'CC0' ? A('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0')
    : A(`https://creativecommons.org/licenses/${l.replace(/^CC /, '').split(' ')[0].toLowerCase()}/${l.split(' ')[2] || '4.0'}/`, l);
  const photos = () => Object.entries(window.PHOTOS || {}).filter(([, p]) => p[4])
    .map(([, p]) => `<li>${p[0]}：${p[2]}，${lic(p[3])}，${A('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p[4]), 'Wikimedia Commons')}</li>`).join('');
  // 曳引機 1.1 發展簡史的照片（直接連結 Commons 縮圖，不在 window.PHOTOS）：[標題, 作者, 授權, Commons 檔名]，與 js/topics/tractor-lab.js 的 TLP 一致
  const TLH = [
    ['曳引機 1.1 發展簡史：Froelich 曳引機（1892）', '作者不詳', '公有領域', 'Froelich-tractor-1892-A.jpg'],
    ['曳引機 1.1 發展簡史：Fordson Model F', 'newhollandag（Flickr）', 'CC BY-SA 2.0', 'Fordon_Tractor_ModelF-crop.jpg'],
    ['曳引機 1.1 發展簡史：Fiat 702', 'New Holland Ag', 'CC BY-SA 2.0', 'Fiat_Tractor_Model_702.jpg'],
    ['曳引機 1.1 發展簡史：Ford 9N（1941）', 'DBinfo', '公有領域', 'Ford_9N_tractor_(1941).jpg'],
    ['曳引機 1.1 發展簡史：Lamborghini DL25（1956）', 'andreboeni', 'CC BY 2.0', 'Lamborghini_DL25_(1956).jpg'],
    ['曳引機 1.1 發展簡史：Yanmar AF220 與防翻架', 'Corpse Reviver', 'CC BY-SA 3.0', 'Yanmar_AF220s.JPG'],
  ].map(([t, who, l, f]) => `<li>${t}：${who}，${lic(l)}，${A('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f), 'Wikimedia Commons')}</li>`).join('');
  const html = () => `<div class="toc-in"><div class="toc-h"><div><div class="h-k">原理圖鑑</div><h2>來源與授權</h2></div><button type="button" class="panel-close" data-credits-close aria-label="關閉來源與授權">×</button></div>
    <section><h3>3D 模型</h3><ul>
      <li>曳引機外觀：${A('https://sketchfab.com/3d-models/tracteur-fiat-someca-640-167ce586488e4cc3b495d6a527a901fd', 'Tracteur Fiat / Someca 640')}，作者 boitaloran，${BY4}。本站已分系統、剖切、減面並重新上色；引擎與傳動內部為依原廠規格建立的教學模型，不是實車內構。</li>
      <li>犁、旋耕機、割草機：本站自行設計的 CAD 零件（3D Builds），外形為示意，非特定廠牌機型。</li>
      <li>汽車車殼：${A('https://sketchfab.com/3d-models/toyota-ae86-sprinter-trueno-zenki-a5737bf3cc9b4179a6e5ebe173ff70d9', 'Toyota AE86 Sprinter Trueno Zenki')}，作者 Martin Trafas，${BY4}。本站已分件、減面、移除字樣與車牌；引擎、傳動與底盤為本站依公開規格建立的教學模型，不是實車內構。</li>
      <li>油電車車殼：${A('https://sketchfab.com/3d-models/2021-toyota-corolla-cross-6412b1bba68848af88169be2c75e10a6', '2021 Toyota Corolla Cross')}，作者 Ddiaz Design，${A('https://creativecommons.org/licenses/by-nc-sa/4.0/', 'CC BY-NC-SA 4.0')}。本站已分件、減面、移除標誌、字樣與車牌，並補上水箱罩的格子；改作後的車殼資料檔（js/data/cross-shell-data.js）同樣以 CC BY-NC-SA 4.0 釋出，限非商業用途。座椅、儀表台、引擎、傳動與底盤為本站建立的教學模型，不是實車內構。</li>
      <li>引擎頁的單缸示範引擎：本站以 CAD 自行設計，外形與尺寸為教學用（推測），不是任何實機。</li>
      <li>無人機與各原理頁的其他 3D 模型由本站程式建立。</li>
      <li>無人機 11 相機與雲台：相機、三軸雲台、FPV 相機的 3D 模型與說明欄的相機預覽畫面，都由本站程式繪製（示意，非特定機型）。</li></ul></section>
    <section><h3>照片</h3>
      <p>曳引機零件卡的照片：本站於 2026-11-25 拍攝的實驗室剖切教具。</p>
      <p>以下照片取自 Wikimedia Commons；點照片放大時，下方也會顯示作者與授權。</p>
      <ul>${photos()}${TLH}</ul></section>
    <section><h3>數據來源</h3><p>各節的規格與文獻來源列在該節說明欄最下方的「來源」收合區。標「估計值」的數字是本站教學模型的假設，標「推測」的敘述尚未查到可靠來源。</p></section>
    <section><h3>聲明</h3><p>本站為教學用途，非官方網站，與 Fiat、Someca、CNH Industrial、Toyota 及 Lamborghini Trattori 無關。</p></section></div>`;
  const box = document.createElement('div'); box.className = 'toc credits'; box.id = 'credits'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '來源與授權');
  document.body.appendChild(box);
  let last = null;
  const open = t => { last = t || document.activeElement; box.innerHTML = html(); box.hidden = false; box.querySelector('[data-credits-close]').focus();
    const st = document.getElementById('settings'); if (st && !st.hidden) { st.hidden = true; const b = document.getElementById('btn-settings'); if (b) b.setAttribute('aria-expanded', 'false'); } };
  const close = () => { box.hidden = true; if (last && last.isConnected && last.focus) last.focus(); };
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-credits]'); if (t) { e.preventDefault(); open(t); return; }
    if (!box.hidden && (e.target === box || e.target.closest('[data-credits-close]'))) close();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);   // 捕獲階段：不讓 Esc 同時關掉說明欄
  window.CREDITS = { open, close };
})();
