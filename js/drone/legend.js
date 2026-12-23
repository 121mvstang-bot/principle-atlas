// 原理圖鑑｜無人機頁：系統目錄（1 簡介、2–10 各零件）與只看單一系統
'use strict';
// ---- 圖例：點一下只看這一組 ----
let isolated = null;
// 系統目錄：點系統只看這一組並展開零件；點零件開說明欄
// n 是內部 key（只看單一系統用，不顯示）；num 是顯示的節號範圍；零件列第 4 欄是零件節號
const GROUPS = [
  { n: 'power-train', num: '2–4', name: '動力系統', sys: ['prop', 'motor'], parts: [['prop:M1', '螺旋槳', null, '2'], ['motor:M1', '馬達', null, '3'], ['esc:M1', '電子調速器', null, '4']] },
  { n: 'power', num: '5–6', name: '電源', sys: ['power'], parts: [['battery:main', '電池', null, '5'], ['pm:main', '分電板', null, '6']] },
  { n: 'fc', num: '7–8', name: '飛控', sys: ['fc'], parts: [['fc:main', '感測器', 'imu', '7'], ['fc:main', '飛行控制', 'loop', '8']] },
  { n: 'comms', num: '9', name: '通訊與定位', sys: ['comms'], parts: [['gps:main', 'GPS', null, '9.1'], ['rx:main', '接收機', null, '9.2'], ['telem:main', '數傳', null, '9.3'], ['#comms', '通訊與定位原理', null, '9'], ['#vtx', '圖傳原理', null, '9.4']] },
  { n: 'frame', num: '10', name: '機架', sys: ['frame'], parts: [['frame:main', '機架', null, '10']] },
];
window.DRONE_GROUPS = GROUPS;
document.getElementById('look').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && craft) setLook(b.dataset.v); });
function buildLegend() {
  const el = document.getElementById('legend');
  el.querySelector('.t').textContent = '無人機 · 系統';
  // 手機版：目錄預設收合，點標題展開（桌機 CSS 不受影響）
  const t = el.querySelector('.t'); t.setAttribute('role', 'button'); t.tabIndex = 0;
  const tg = () => el.classList.toggle('open'); t.addEventListener('click', tg); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
  const rc = document.getElementById('rc'); if (rc) rc.addEventListener('click', e => { if (e.target.closest('.rc-head b')) rc.classList.toggle('open'); });
  const intro = document.createElement('div'); intro.className = 'grp';
  intro.innerHTML = `<button type="button" class="gb" data-open="intro:main"><span class="sw"><i style="background:var(--bg)"></i></span><span class="gn">1</span>無人機簡介</button>`;
  intro.querySelector('button').addEventListener('click', () => { openPanel('intro:main'); if (matchMedia('(max-width: 860px)').matches) el.classList.remove('open'); }); el.appendChild(intro);
  for (const g of GROUPS) {
    const box = document.createElement('div'); box.className = 'grp'; box.dataset.grp = g.n;
    box.innerHTML = `<button type="button" class="gb" aria-pressed="false" aria-expanded="false"><span class="sw">${[...new Set(g.sys.map(k => SYSTEMS[k].color))].map(c => `<i style="background:${c}"></i>`).join('')}</span><span class="gn">${g.num}</span>${g.name}<span class="car">▾</span></button>
      <div class="sub" hidden>${g.parts.map(([key, name, tab, pn]) => `<button type="button" data-open="${key}"${tab ? ` data-tab="${tab}"` : ''}><span class="gn">${pn}</span>${name}${key[0] === '#' ? ' →' : ''}</button>`).join('')}</div>`;
    box.querySelector('.gb').addEventListener('click', () => isolate(isolated === g.n ? null : g.n));
    box.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.open; if (k[0] === '#') { if (window.LINK) window.LINK.go(k.slice(1), {}); else location.hash = k; return; }
      if (b.dataset.tab && typeof activeTabs !== 'undefined') activeTabs[partOfKey(k)] = b.dataset.tab;
      openPanel(k); if (matchMedia('(max-width: 860px)').matches) document.getElementById('legend').classList.remove('open'); }));
    el.appendChild(box);
  }
}
function isolate(k) {
  markDirty();
  isolated = k;
  const g = GROUPS.find(x => x.n === k), keep = g ? g.sys : null;
  for (const [sys, list] of Object.entries(bySystem)) {
    const show = !keep || keep.includes(sys);
    list.forEach(m => { m.visible = show; });
  }
  if (k) wireMeshes.forEach(m => { m.visible = false; });
  propSysVisible = !keep || keep.includes('prop');
  applyBladeVis();
  document.querySelectorAll('#legend .grp[data-grp]').forEach(box => { const on = box.dataset.grp === k;
    box.querySelector('.gb').setAttribute('aria-pressed', on); box.querySelector('.gb').setAttribute('aria-expanded', on); box.querySelector('.sub').hidden = !on; });
  // 隔離某個系統時，在目錄下方提示，並提供「顯示全部」
  const lg = document.getElementById('legend'); let note = lg.querySelector('.iso-note');
  if (!note) { note = document.createElement('div'); note.className = 'iso-note'; lg.appendChild(note); note.addEventListener('click', e => { if (e.target.closest('button')) isolate(null); }); }
  note.hidden = !g; if (g) note.innerHTML = `僅顯示 ${g.num} ${g.name}・<button type="button">顯示全部</button>`;
}

// 等所有 defer 腳本（各零件說明欄、main.js）都執行完才開始建模型，onLoad 才不會用到尚未定義的函式。
// 模型由程式產生（js/drone/quad-model.js），不用下載
let modelStarted = false;
function startModel() {
  if (modelStarted || document.body.dataset.view !== 'drone') return; modelStarted = true;
  // 一段一段出現：機架先畫出來，其他零件陸續裝上去；全部算好後換成可以點選的正式模型
  const bar = document.getElementById('bar'), pre = new THREE.Group(); scene.add(pre);
  grid.position.y = -0.011; controls.target.set(0, 0.046, 0); camera.position.set(-0.38, 0.386, 0.5); controls.update();
  QUAD.prepare((list, k) => {
    for (const p of list) { const m = new THREE.Mesh(p.geo, look === 'real' ? QUAD.matOf(p) : toon((SYSTEMS[p.sys] || SYSTEMS.frame).color)); if (p.cam) m.position.set(...QUAD.DIM.cam.map(v => v / 1000)); pre.add(m); }
    bar.style.width = 85 * k + '%'; markDirty();
  }).then(() => { onLoad(QUAD.group()); scene.remove(pre); }).catch(onFail);
}
// defer 腳本執行時 readyState 已是 interactive，DOMContentLoaded 會在全部 defer 腳本跑完後才觸發
if (document.readyState === 'complete') startModel(); else document.addEventListener('DOMContentLoaded', startModel, { once: true });
addEventListener('hashchange', () => setTimeout(startModel, 0));

