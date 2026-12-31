// 原理圖鑑｜無人機 9 圖傳（video transmission, VTX）
// 3D 全部程序化建模（toon＋描邊），與其他原理頁同風格；場景不依比例，距離以平方根壓縮顯示。
// 規格數字來源見頁尾；無官方數字者標「估計值」或「推測」。
import * as THREE from 'three';
import { droneKit } from './drone-kit.js?v=1500';
import { realQuad, liteQuad, pilot as makePilot, turf, farSkip, lat as lathe, SPIN } from './drone-scene.js?v=1500';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1500';
import { droneGrab, proxy } from './drone-grab.js?v=1500';
import { pt as P } from './explain.js?v=1500';
import { step3, guide, refs, list, legend, chart, dress } from './p2-step.js?v=1500';

const $ = id => document.getElementById(id);
// 本頁小畫面版面（只用在 #vtx）
if (!document.getElementById('vx-style')) { const st = document.createElement('style'); st.id = 'vx-style';
  st.textContent = `.vx-pv { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; } .vx-pv.one { grid-template-columns: 1fr; max-width: 360px; }
  .vx-pv figure { margin: 0; }   .vx-pv canvas.anim { height: auto; margin: 0; } .vx-pv canvas { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 4px; border: 1px solid var(--line); background: #111; }
  .vx-pv figcaption { font-size: .78rem; color: var(--muted); margin-top: 3px; text-align: center; }`; document.head.appendChild(st); }
const canvas = $('vxcanvas'), stage = canvas.parentElement, info = $('vxinfo');
const active = () => document.body.dataset.view === 'vtx';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

// ---------- 規格與模型 ----------
// Raceband（R1–R8）中心頻率（MHz），相鄰 37 MHz；5725–5850 MHz 為 ISM 頻段，R1、R2、R7、R8 落在其外。
const RACE = [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917];
const BANDA = [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725];
const OTHERS = [0, 7, 3, 5, 1, 6, 2, 4];   // 其他飛手依序佔用的 Raceband 頻道
const F_GHZ = 5.8;
const fspl = dkm => 20 * Math.log10(Math.max(1e-4, dkm)) + 20 * Math.log10(F_GHZ * 1000) + 32.44;
// 接收靈敏度（估計值）：類比要看得清楚約 −90 dBm；數位低碼率模式約 −95 dBm（推測，各廠未公開一致數字）
const SENS = { a: -90, d: -95 };
const LOSS = 3;   // 線材、接頭、機身遮擋（估計值）
const SYS = {
  analog: { n: '類比 5.8 GHz', c: '#e8590c' },
  hdz: { n: 'HDZero', c: '#2f9e44' },
  o3: { n: 'DJI O3', c: '#1c7ed6' },
  ws: { n: 'Walksnail Avatar', c: '#7048e8' },
};
// 延遲鏈（ms，估計值）：T = 1000 / fps。相機讀出與顯示各約半個畫格；數位系統多了編碼、無線封包與解碼。
function chain(sys, fps) {
  const T = 1000 / fps;
  if (sys === 'analog') { const Ta = 1000 / 60; return [Ta / 2, 0, 0.1, 0, Ta / 2]; }   // NTSC 約 60 圖場/秒，固定
  if (sys === 'hdz') return [T / 2, 1, 1, 1, T / 4];   // 不做整格壓縮，編解碼幾乎不等待（推測）
  if (sys === 'o3') return [T / 2, 8, 6, 6, T / 2];
  return [T / 2, 10, 7, 8, T / 2];
}
const SEGS = [['相機', '#495057'], ['編碼', '#f08c00'], ['無線傳輸', '#1c7ed6'], ['解碼', '#7048e8'], ['顯示', '#2f9e44']];
const ms = { step: 0, dist: 0.8, intf: 0, ch: 4, band: 'R', npil: 3, ant: 'lin', gant: 'patch', gpol: 'lin', roll: 0, pitch: 20, yaw: 0, sys: 'o3', fps: 100, v: 25, ctx: null };

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = 220;
limitZoom(controls, canvas);
const K = droneKit(renderer, scene, { c: [5, 2, 0], r: 9 }), { M, outlineMat } = K;
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };

// ---------- 飛手（頭模＋眼鏡＋遙控器，drone-scene.js）、草地 ----------
const grass = turf(K, { L: 5.6, W: 5.2, D: 0.6 }); grass.position.set(0.5, 0, 0); scene.add(grass);
const P_ = makePilot(K), pilot = P_.root, head = P_.head, gog = P_.gog, gPatch = P_.gPatch, gOmni = P_.gOmni, gMush = P_.mush, gLin = P_.lin; pilot.position.y = 0.05; scene.add(pilot);
const GOG_ANT = P_.ant;   // 眼鏡天線的大概中心（gog 座標）

// ---------- 穿越機（和無人機頁同一架；圖傳天線換成可以切換的直天線／蘑菇頭） ----------
const droneG = new THREE.Group(); scene.add(droneG);   // 位置與航向
const drone = new THREE.Group(); droneG.add(drone);    // 姿態（滾轉、俯仰）
const RQ = realQuad(K, { skip: p => farSkip(p) || (p.part === 'vtx' && (p.mat === 'red' || p.mat === 'black')), paint: p => (p.part === 'rx' && p.mat === 'white' ? '#3d444d' : null) }); drone.add(RQ.root);
{ const cam = new THREE.Group(); cam.position.set(1.1, 0.36, 0); const vtx = new THREE.Group(); vtx.position.set(-0.68, 0.34, 0.2);
  // 天線：後座接頭（quad-model.js 的 B、D；去掉左右偏斜，讓場型對稱），頂端換直天線或蘑菇頭
  const ant = new THREE.Group(); ant.position.set(-1.025, 0.34, 0); ant.rotation.z = 20 * D2R; drone.add(cam, vtx, ant);
  ant.add(M(lathe([[0, 0.02], [0.045, 0.02], [0.045, 0.16], [0.02, 0.2], [0.02, 0.62], [0, 0.62]], 0.004, 16), '#23272c', false));
  const mush = M(lathe([[0, 0.56], [0.04, 0.56], [0.14, 0.61], [0.155, 0.72], [0.11, 0.8], [0, 0.83]], 0.015, 32), '#e03131'), dip = M(lathe([[0, 0.5], [0.042, 0.5], [0.042, 1.06], [0.03, 1.1], [0, 1.11]], 0.008, 18), '#e03131'); ant.add(mush, dip);
  Object.assign(drone.userData, { cam, vtx, ant, mush, dip }); }
const GH = liteQuad(K, '#9aa5b1', { op: 0.4 }), ghost = GH.root; scene.add(ghost);

// 其他飛手的無人機（步驟 2）
const others = OTHERS.map((c, i) => { const L = liteQuad(K, '#868e96'), q = L.root; scene.add(q); return { q, mat: L.mat, c, a: i / OTHERS.length * TAU }; });

// ---------- 鏈路線、極化箭頭、場型、範圍圈、延遲脈衝 ----------
const linkLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: '#2f9e44', dashSize: 0.6, gapSize: 0.35 }));
scene.add(linkLine);
const NARR = 28;
const arrows = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e03131' }));
arrows.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NARR * 2 * 3), 3)); scene.add(arrows);
const helix = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e03131', transparent: true, opacity: 0.5 }));
helix.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(160 * 3), 3)); scene.add(helix);
function patternMesh(color) {
  const geom = new THREE.SphereGeometry(1, 48, 28); geom.userData.dir = geom.attributes.position.array.slice();
  const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  m.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.35 })));
  return m;
}
function shapePattern(m, gainFn, R) {
  const p = m.geometry.attributes.position, d = m.geometry.userData.dir;
  for (let i = 0; i < p.count; i++) { const x = d[3 * i], y = d[3 * i + 1], z = d[3 * i + 2], G = Math.max(-18, gainFn(x, y, z)), r = R * Math.max(0.04, (G + 18) / 28);
    p.setXYZ(i, x * r, y * r, z * r); }
  p.needsUpdate = true; m.geometry.computeBoundingSphere();
}
// 增益（dBi）：輸入為天線座標下的單位方向。偶極與蘑菇頭軸向 = +y；平板的正前方 = +x。
const dipoleG = (x, y) => { const c = y, s = Math.sqrt(Math.max(1e-6, 1 - c * c)); const f = Math.cos(Math.PI / 2 * c) / s; return 2.15 + 10 * Math.log10(Math.max(1e-4, f * f)); };
const mushG = (x, y) => { const s2 = Math.max(1e-4, 1 - y * y); return 1.5 + 10 * Math.log10(Math.max(0.003, Math.pow(s2, 0.8))) + (y > 0 ? -1.5 * y : 0); };
const patchG = x => x > 0 ? 8 + 10 * Math.log10(Math.max(1e-3, Math.pow(x, 3))) : -12;
const dPat = patternMesh('#f08c00'); drone.userData.ant.add(dPat); dPat.position.y = 0.76;
const gPat = patternMesh('#1c7ed6'); gog.add(gPat); gPat.position.copy(GOG_ANT);
// 範圍圈（步驟 4）：以飛手為圓心
// 延遲脈衝（步驟 5）
const pulse = M(new THREE.SphereGeometry(0.22, 16, 12), '#ffd43b'); scene.add(pulse);
const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#868e96', dashSize: 0.3, gapSize: 0.2 })); scene.add(trail);

// 距離壓縮：場景距離 = 4.6 + 5.4 × √km（0.8 km → 9.4）
const SC = km => 4.6 + 5.4 * Math.sqrt(Math.max(0, km));
const HGT = 5.4;

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
function drawLabels(L) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || tween) { el.style.display = 'none'; return; }
    v.set(...it[1]).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = ''; if (el.innerHTML !== it[0]) el.innerHTML = it[0]; el.className = 'slab ' + (it[2] || ''); el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 說明欄共用 ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
const mcol = m => m >= 10 ? '#2f9e44' : m >= 0 ? '#f08c00' : '#e03131';

// ---------- 步驟 ----------
const REFS = refs(['DJI, “DJI Launches O3 Air Unit”（新聞稿）：1080p/100fps、延遲低至 30 ms、H.265 最高 50 Mbps。', 'O. Liang, “FPV System” 與 “What is HDZero Digital FPV System”（oscarliang.com）：各系統的延遲、畫質與收訊變差時的樣子。', 'Raceband 頻率表（R1–R8：5658–5917 MHz，間隔 37 MHz）：FPV 社群通用表。', 'C. A. Balanis, <i>Antenna Theory: Analysis and Design</i>, 4th ed., Wiley, 2016（偶極場型、極化失配）。']);
const STEPS = [
  { t: '類比與數位', html: () => step3({
    take: '飛得越遠，類比的畫面慢慢變差；數位先維持清楚，訊號一不夠就突然停住。',
    p: `<b>圖傳</b>（video transmitter, VTX）把${P('cam', '相機', '#495057')}的畫面變成無線電，從${P('ant', '機上天線', '#e03131')}送到${P('gog', '眼鏡', '#1c7ed6')}。類比直接送出影像，數位先壓縮再送。${P('drone', '飛機', '#4d5763')}可以直接往外拉，虛線的顏色表示數位訊號還剩多少餘裕。`,
    todo: [{ do: '距離拉到 1.5 km', see: '類比開始出現雪花，數位仍然清楚。' }, { do: '拉到 3 km', see: '類比蓋滿雜訊，數位降低畫質，出現方塊。' }, { do: '拉到 5.5 km', see: '數位的餘裕小於 0，畫面停在最後一格，類比只剩雜訊。' }],
    act: ctl('v-dist', '飛多遠', 0.1, 6, 0.05) + ctl('v-intf', '旁邊的干擾', 0, 25, 1),
    top: true, out: '<div class="vx-pv"><figure><canvas id="pv-a" class="anim" aria-label="類比圖傳即時畫面"></canvas><figcaption>類比，餘裕 <b id="r-ma"></b></figcaption></figure><figure><canvas id="pv-d" class="anim" aria-label="數位圖傳即時畫面"></canvas><figcaption>數位，餘裕 <b id="r-md"></b></figcaption></figure></div>',
    why: ['數位為什麼會突然斷掉', '雜訊直接加在類比的影像上，訊號弱一點，畫面就髒一點，兩者一起變化。數位送的是 0 和 1，雜訊不大時可以完全修正，所以看不出影響。錯誤多到修不回來，整格畫面就解不開，螢幕只能停住。類比的雪花等於提早警告，飛手有時間回頭。'],
    calc: fx('P<sub>收</sub> = P<sub>發</sub> + G<sub>機上</sub> + G<sub>眼鏡</sub> − 遮擋 − 路上損耗', 'c-pr0') + res([['r-pr', '收到的功率'], ['r-st', '數位狀態']]) + gloss([['餘裕', '收到的訊號比最低限度強多少（dB）。'], ['P<sub>發</sub>', '這裡取 316 mW。']]),
    notes: '<table class="steps"><tr><th></th><th>類比</th><th>數位</th></tr><tr><td>延遲</td><td>約 10–20 ms</td><td>約 10–45 ms，看系統</td></tr><tr><td>畫質</td><td>約 480 線</td><td>720p–1080p</td></tr><tr><td>訊號變弱</td><td>雪花漸增</td><td>方塊，然後停格</td></tr></table>' + list(['功率、頻率、天線怎麼影響距離，見<a class="lk" href="#comms" data-goto="comms:3">通訊與定位</a>。功率要加到四倍，距離才多一倍。', '5.8 GHz 的電波只有 5 公分長，容易被樹葉和牆擋住，通常比遙控器先斷。', '各國允許的功率不同，比賽常限 25 mW，免得干擾別人。', '靈敏度取類比 −90 dBm（估計值）、數位 −95 dBm（推測）。']), src: REFS }) },
  { t: '頻道與干擾', html: () => step3({
    take: '每個人的圖傳要用不同的頻率，而且要隔得夠開，否則訊號會互相滲透。',
    p: `${P('drone', '你的飛機', '#1c7ed6')}和${P('others', '其他人的飛機', '#868e96')}都用 5.8 GHz 附近的頻率，分成一格一格的<b>頻道</b>（channel）。每個訊號都有寬度，頻譜圖上像一座山。藍色是你的，兩座山重疊的部分會變成畫面上的橫紋。`,
    todo: [{ do: '換到第 6 頻道', see: '離最近的人 74 MHz，沒有重疊，畫面變乾淨。' }, { do: '頻道表換成「Band A」', see: '同樣是第 6 頻道，頻率卻不同，只差 4 MHz，畫面花掉。' }, { do: '換回 Raceband，人數加到 7', see: '第 6 頻道也有人用了，只剩第 5 頻道空著。' }],
    act: `<div class="ctl"><label>頻道表</label>${seg('v-band', [['R', 'Raceband'], ['A', 'Band A']], ms.band)}</div>` + `<div class="ctl"><label>你的頻道</label>${seg('v-ch', [1, 2, 3, 4, 5, 6, 7, 8].map(i => [i, String(i)]), ms.ch)}</div>` + ctl('v-npil', '一起飛的人', 0, 7, 1),
    top: true, out: chart('cv-spec', 104, '5.8 GHz 頻譜') + '<div class="vx-pv" style="align-items:center"><figure><canvas id="pv-x" class="anim" aria-label="受相鄰頻道干擾的類比畫面"></canvas></figure>' + legend([['#1c7ed6', '你'], ['#868e96', '其他人'], ['#e03131', '重疊的部分']]) + '</div>',
    why: ['頻道為什麼有固定的間隔', '一個圖傳訊號大約占 20 MHz 寬，兩個中心頻率靠得比這個近，接收機就分不開。Raceband 每格隔 37 MHz，八個人可以同時飛，所以比賽常用。Band A 只隔 20 MHz，相鄰的兩格會互相干擾。通電前要先問清楚別人用哪一格。'],
    calc: res([['r-f', '你的頻率'], ['r-near', '最近的人離多遠'], ['r-ix', '干擾程度'], ['r-ism', '免執照的範圍']]) + list(['干擾用 exp(−(Δf ÷ 22 MHz)²) 估計，22 MHz 是類比訊號寬度的推測值。']),
    notes: list(['免執照的範圍是 5725–5850 MHz。R1、R2、R7、R8 落在外面，有些地方要業餘無線電執照才能用。', '起飛前先問大家用哪一格再通電，不然會害別人畫面全黑。']), src: REFS }) },
  { t: '天線的方向與極化', html: () => step3({
    take: '天線有方向，電波的振動也有方向。飛機一傾斜，兩端對不上，訊號就會大幅減弱。',
    p: `橘色網子是${P('dpat', '機上天線', '#f08c00')}往各方向送出的強度，頂端和底部是凹的。藍色網子是${P('gpat', '眼鏡天線', '#1c7ed6')}的範圍，平板天線只照前方。中間的線是電波，直天線上下振動；${P('ant', '蘑菇頭', '#e03131')}送出的電波邊走邊旋轉，叫<b>圓極化</b>（circular polarization）。`,
    todo: [{ do: '飛機滾轉到 90°', see: '一直一橫，收到的訊號少 25 dB，距離只剩 5%。' }, { do: '機上和眼鏡都換成「右旋」', see: '同樣側著飛，只少 0.8 dB，幾乎沒有影響。' }, { do: '眼鏡極化換成「左旋」', see: '旋轉方向相反，又少了 17 dB。' }],
    act: `<div class="ctl"><label>機上</label>${seg('v-ant', [['lin', '直天線'], ['rhcp', '右旋蘑菇頭']], ms.ant)}</div>` + `<div class="ctl"><label>眼鏡極化</label>${seg('v-gpol', [['lin', '直'], ['rhcp', '右旋'], ['lhcp', '左旋']], ms.gpol)}</div>` + ctl('v-roll', '飛機滾轉', -90, 90, 1) + ctl('v-pitch', '飛機低頭', 0, 80, 1),
    top: true, out: res([['r-tot', '比最好的時候少'], ['r-plf', '其中因為振動方向']]),
    why: ['旋轉的電波有什麼好處', '直天線只能接收和自己平行的振動，兩端垂直時幾乎收不到。旋轉的電波每個方向都輪流出現，飛機怎麼滾轉，收到的都差不多。另外，電波碰到牆壁反射以後，旋轉方向會倒過來，右旋的天線不容易接收，畫面因此少了很多鬼影。'],
    calc: `<div class="ctl"><label>眼鏡天線</label>${seg('v-gant', [['omni', '全向'], ['patch', '平板']], ms.gant)}</div>` + fx('直天線：G(θ) = 2.15 + 20 log[cos(π/2 · cos θ) ÷ sin θ] dBi', 'c-dip') + fx('直對直：20 log |cos Δψ|；直對旋轉：−3 dB', 'c-plf') + res([['r-gt', '機上天線'], ['r-gr', '眼鏡天線']]) + gloss([['dBi', '和理想的全向天線比，強多少。'], ['θ', '看過去的方向和天線的夾角。'], ['Δψ', '兩根直天線相差的角度。']]),
    notes: list(['少 6 dB，能飛的距離大約剩一半。', '右旋配左旋理論上收不到，實際大約少 15–20 dB（估計值）。', '圓極化還有一個好處。電波碰到牆或地面反射後會改變旋轉方向，收的那端自然不理它，畫面比較乾淨。', '橘色網子是機上天線，藍色是眼鏡天線，箭頭是電波振動的方向。', '高速飛行時機身壓得很低，所以天線常裝成往後斜。']), src: REFS }) },
  { t: '延遲', html: () => step3({
    take: '眼鏡裡的畫面是過去的位置。延遲越長、飛得越快，實際的飛機就超前越多。',
    p: `畫面從${P('cam', '相機', '#495057')}讀出，經過壓縮、${P('ant', '天線', '#e03131')}傳送、還原，最後在${P('gog', '眼鏡', '#1c7ed6')}顯示，每一站都要時間，總和就是<b>延遲</b>（latency）。灰色的${P('ghost', '影子', '#9aa5b1')}是你看到的位置，${P('drone', '真正的飛機', '#4d5763')}已經在前面。影子的距離放大 4 倍畫。`,
    todo: [{ do: '飛行速度加到 40 m/s', see: '影子落後更多，實際超前 1.2 m。' }, { do: '系統換成 HDZero', see: '延遲從 30 降到 10.5 ms，只超前 0.42 m。' }, { do: '每秒畫面降到 30 格', see: '一格要等 33 ms，延遲又增加到 28 ms。' }],
    act: seg('v-sys', [['analog', '類比'], ['hdz', 'HDZero'], ['o3', 'O3'], ['ws', 'Walksnail']], ms.sys) + ctl('v-v', '飛行速度', 5, 40, 1) + ctl('v-fps', '每秒幾格', 30, 120, 1),
    top: true, out: res([['r-lat', '延遲'], ['r-lag', '期間飛行距離']]) + chart('cv-lat', 160, '各系統的延遲') + `<div class="legend-row">${SEGS.map(([n, c]) => `<span style="--c:${c}">${n}</span>`).join('')}</div>`,
    why: ['時間花在哪裡', '壓縮要先收集一整塊畫面才能開始，解壓縮也一樣，所以高壓縮的系統等待比較久。相機和螢幕平均各要等半格，每秒格數越少，等待越長。類比不壓縮，延遲固定而且短。HDZero 邊讀邊送，不等整格到齊，所以數位畫面也能做到接近類比的延遲。'],
    calc: fx('t = t<sub>相機</sub> + t<sub>壓縮</sub> + t<sub>無線</sub> + t<sub>還原</sub> + t<sub>顯示</sub>', 'c-lat') + fx('Δx = v × t', 'c-lag') + res([['r-fpsx', '一格的時間']]),
    notes: list(['每一段的數字是把總延遲拆開的估計值。總延遲參考：O3 官方最低 30 ms，Walksnail 約 20–45 ms，HDZero 和類比約 10–20 ms。', '類比固定每秒約 60 圖場，改每秒幾格不會影響它。', 'HDZero 邊讀邊送，不等整格畫面到齊，所以延遲短而且固定（推測，依廠商說明）。', '畫面裡的影子放大成 4 倍距離，比較看得出來。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: () => [SC(ms.dist) / 2 + 0.4, 3.9, 0], d: [0.32, 0.2, 1], r: () => Math.max(5.6, SC(ms.dist) * 0.62) },
  { t: () => [8.8, 3.6, 0], d: [-0.12, 0.42, 1], r: () => 10.6 },
  { t: () => [4.3, 4.2, 0], d: [0.3, 0.2, 1], r: () => 5.9 },
  { t: () => [5.3, 4.0, 0], d: [0.12, 0.2, 1], r: () => 7 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ms.step], tn = Math.tan(camera.fov * Math.PI / 360), r = s.r(), dist = Math.max(r * 0.75 / tn, r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t()), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const wp = o => o.getWorldPosition(new THREE.Vector3());
const gogW = () => gog.localToWorld(GOG_ANT.clone());
const LABELS = [
  () => [['圖傳（VTX）', wp(drone.userData.vtx).add(new THREE.Vector3(-0.2, -1.1, 0)).toArray()], ['相機', wp(drone.userData.cam).add(new THREE.Vector3(0.6, -0.35, 0)).toArray()], ['圖傳天線', drone.userData.ant.localToWorld(new THREE.Vector3(-0.2, 1.45, 0)).toArray()], ['眼鏡天線', gogW().add(new THREE.Vector3(0, 0.55, 0)).toArray()], ['眼鏡', gog.localToWorld(new THREE.Vector3(1.35, 0, 0)).toArray()], ['遙控器', P_.tx.root.localToWorld(new THREE.Vector3(1.3, -0.1, 0)).toArray()], [fmt(ms.dist, 2) + ' km', linkMid().toArray(), 'dim']],
  () => [['你（第 ' + ms.ch + ' 頻道）', wp(drone).add(new THREE.Vector3(0, 1.9, 0)).toArray()], ...others.filter(o => o.q.visible).map(o => [o.lab, o.q.position.clone().add(new THREE.Vector3(0, 1.25, 0)).toArray(), o.bad ? 'warn' : 'dim'])],
  () => [['機上天線場型', wp(dPat).add(new THREE.Vector3(0, 1.15, 0)).toArray()], ['眼鏡天線場型', wp(gPat).add(new THREE.Vector3(0.4, 1.3, 0)).toArray()]],
  () => [['實際位置', wp(drone).add(new THREE.Vector3(0.5, 1.7, 0)).toArray()], ['眼鏡裡看到', ghost.position.clone().add(new THREE.Vector3(-0.4, -1.7, 0)).toArray(), 'dim'], ['眼鏡', gog.localToWorld(new THREE.Vector3(1.35, 0, 0)).toArray()]],
];
const linkMid = () => wp(drone.userData.ant).add(gogW()).multiplyScalar(0.5);

// ---------- 說明欄 ----------
function render() {
  const k = ms.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { update, id: 'vtx', here: '圖傳', steps: STEPS.map(s => s.t), k, go, prev: ['comms', '通訊與定位', { step: 7 }], next: ['frame', '機架'] });
  bind([['v-dist', 'dist'], ['v-intf', 'intf'], ['v-npil', 'npil'], ['v-roll', 'roll'], ['v-pitch', 'pitch'], ['v-fps', 'fps'], ['v-v', 'v']], ms, update);
  segBind('v-band', ms, 'band', update, false); segBind('v-ch', ms, 'ch', update);
  segBind('v-ant', ms, 'ant', update, false); segBind('v-gant', ms, 'gant', update, false); segBind('v-gpol', ms, 'gpol', update, false);
  segBind('v-sys', ms, 'sys', update, false);
  if (GD) GD.reset(); info.scrollTop = 0; update();
}
const START = { dist: 0.8, intf: 0, ch: 4, band: 'R', npil: 3, ant: 'lin', gant: 'patch', gpol: 'lin', roll: 0, pitch: 20, yaw: 0, sys: 'o3', fps: 100, v: 25 }, OTH0 = OTHERS.slice();   // 每一步都從這裡開始
function go(k) { ms.step = Math.max(0, Math.min(STEPS.length - 1, k)); Object.assign(ms, START); others.forEach((o, i) => { o.c = OTHERS[i] = OTH0[i]; }); enterHands(); render(); goShot(); }

// ---------- 計算 ----------
const P0 = { pt: 25, gt: 2, gr: 2 };
const prAt = (dkm, pt, gr) => pt + 2 + gr - LOSS - fspl(dkm);
const freqOf = (band, ch) => (band === 'A' ? BANDA : RACE)[ch - 1];
function interf() {
  const f = freqOf(ms.band, ms.ch); let best = null;
  for (let i = 0; i < ms.npil; i++) { const fo = RACE[OTHERS[i]], df = Math.abs(fo - f); if (!best || df < best.df) best = { df, fo, i }; }
  const I = best ? Math.exp(-Math.pow(best.df / 22, 2)) : 0;
  return { f, best, I };
}
// 天線幾何：方向向量 → 增益與極化
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function antennaLink() {
  scene.updateMatrixWorld(true);
  const a = drone.userData.ant, aw = wp(a), gw = gogW();
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(a.getWorldQuaternion(_q)).normalize();
  const toG = gw.clone().sub(aw).normalize();
  const cD = axis.dot(toG);
  const Gt = ms.ant === 'lin' ? dipoleG(0, cD) : mushG(0, cD);
  const toD = toG.clone().negate(), gq = gog.getWorldQuaternion(_q);
  const local = toD.clone().applyQuaternion(gq.clone().invert());
  const Gr = ms.gant === 'patch' ? patchG(local.x) : (ms.gpol === 'lin' ? dipoleG(0, local.y) : mushG(0, local.y));
  // 極化
  let plf = 0, dpsi = 0;
  const eD = axis.clone().sub(toG.clone().multiplyScalar(cD)).normalize();
  const gAx = new THREE.Vector3(0, 1, 0).applyQuaternion(gq); const eG = gAx.clone().sub(toG.clone().multiplyScalar(gAx.dot(toG))).normalize();
  if (ms.ant === 'lin' && ms.gpol === 'lin') { const c = Math.abs(eD.dot(eG)); dpsi = Math.acos(Math.min(1, c)) / D2R; plf = Math.max(-25, 20 * Math.log10(Math.max(1e-3, c))); }
  else if (ms.ant === 'lin' || ms.gpol === 'lin') plf = -3;
  else plf = ms.gpol === 'rhcp' ? -0.5 : -17;
  return { Gt, Gr, plf, dpsi, eD, toG, aw, gw };
}

function update() {
  // 1 類比與數位
  const Pr0 = prAt(ms.dist, P0.pt, P0.gr), mA = Pr0 - (SENS.a + ms.intf), mD = Pr0 - (SENS.d + ms.intf);
  put('o-v-dist', fmt(ms.dist, 2) + ' km'); put('o-v-intf', '+' + fmt(ms.intf) + ' dB');
  put('r-pr', fmt(Pr0, 1) + ' dBm'); put('r-ma', fmt(mA, 1) + ' dB', mA < 10); put('r-md', fmt(mD, 1) + ' dB', mD < 10);
  const dState = mD >= 8 ? '清楚（碼率充足）' : mD >= 0 ? '降碼率、出現方塊' : '凍結／斷訊';
  put('r-st', dState, mD < 8);
  put('c-pr0', `= 25 + 2 + 2 − 3 − ${fmt(fspl(ms.dist), 1)} = <b>${fmt(Pr0, 1)} dBm</b>`);
  pv.mA = mA; pv.mD = mD;
  // 2 頻道
  const it = interf();
  put('o-v-npil', fmt(ms.npil) + ' 位');
  put('r-f', fmt(it.f) + ' MHz'); put('r-near', it.best ? `${fmt(it.best.df)} MHz（${fmt(it.best.fo)} MHz）` : '無', it.best && it.best.df < 37);
  put('r-ix', it.I > 0.5 ? '嚴重' : it.I > 0.15 ? '明顯' : it.I > 0.02 ? '輕微' : '幾乎沒有', it.I > 0.15);
  put('r-ism', it.f >= 5725 && it.f <= 5850 ? '在內' : '在外（需確認法規）', !(it.f >= 5725 && it.f <= 5850));
  pv.I = it.I;
  const csp = q('cv-spec'); if (csp && csp.offsetParent) drawSpec(csp, it);
  // 3 天線（3D 姿態先更新，再算幾何）
  put('o-v-roll', fmt(ms.roll) + '°'); put('o-v-pitch', fmt(ms.pitch) + '°'); put('o-v-yaw', fmt(ms.yaw) + '°');
  pose();
  const A = antennaLink(), best = (ms.ant === 'lin' ? 2.15 : 1.5) + (ms.gant === 'patch' ? 8 : ms.gpol === 'lin' ? 2.15 : 1.5);
  const tot = A.Gt + A.Gr + A.plf;
  put('r-gt', fmt(A.Gt, 1) + ' dBi', A.Gt < -3); put('r-gr', fmt(A.Gr, 1) + ' dBi', A.Gr < -3); put('r-plf', fmt(A.plf, 1) + ' dB', A.plf < -6);
  put('r-tot', `${fmt(tot - best, 1)} dB（距離 ×${fmt(Math.pow(10, (tot - best) / 20), 2)}）`, tot - best < -6);
  put('c-dip', `θ = ${fmt(Math.acos(Math.max(-1, Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(drone.userData.ant.getWorldQuaternion(_q)).dot(A.toG)))) / D2R, 0)}° → <b>${fmt(A.Gt, 1)} dBi</b>`);
  put('c-plf', ms.ant === 'lin' && ms.gpol === 'lin' ? `Δψ = ${fmt(A.dpsi, 0)}° → <b>${fmt(A.plf, 1)} dB</b>` : `<b>${fmt(A.plf, 1)} dB</b>`);
  shapePattern(dPat, ms.ant === 'lin' ? dipoleG : mushG, 1.8);
  shapePattern(gPat, ms.gant === 'patch' ? patchG : ms.gpol === 'lin' ? dipoleG : mushG, 1.6);
  dPat.material.color.set(A.Gt < -3 ? '#e03131' : '#f08c00');
  ant.plf = A.plf; ant.lin = ms.ant === 'lin'; ant.rh = ms.ant === 'rhcp';
  drone.userData.mush.visible = ms.ant !== 'lin'; drone.userData.dip.visible = ms.ant === 'lin';
  gPatch.visible = ms.gant === 'patch'; gMush.visible = ms.gant === 'omni' && ms.gpol !== 'lin'; gLin.visible = ms.gant === 'omni' && ms.gpol === 'lin';
  linkMargin = ms.step === 0 ? mD : ms.step === 1 ? (it.I > 0.5 ? -5 : it.I > 0.02 ? 5 : 20) : ms.step === 2 ? (tot - best > -6 ? 20 : tot - best > -15 ? 5 : -5) : 20; HD.gain = tot - best; HD.mD = mD; HD.I = it.I;
  // 4 延遲
  const segs = chain(ms.sys, ms.fps), L = segs.reduce((a, b) => a + b, 0);
  put('o-v-fps', fmt(ms.fps) + ' fps'); put('o-v-v', fmt(ms.v) + ' m/s（' + fmt(ms.v * 3.6) + ' km/h）');
  put('r-lat', fmt(L, 1) + ' ms'); put('r-lag', fmt(ms.v * L / 1000, 2) + ' m', ms.v * L / 1000 > 1); put('r-fpsx', fmt(1000 / (ms.sys === 'analog' ? 60 : ms.fps), 1) + ' ms');
  put('c-lat', `= ${segs.map(x => fmt(x, 1)).join(' + ')} = <b>${fmt(L, 1)} ms</b>（${SYS[ms.sys].n}）`);
  put('c-lag', `= ${fmt(ms.v)} × ${fmt(L / 1000, 3)} = <b>${fmt(ms.v * L / 1000, 2)} m</b>`);
  lat = { segs, L };
  const cl = q('cv-lat'); if (cl && cl.offsetParent) drawLat(cl);
  linkLine.material.color.set(mcol(linkMargin));
}
let linkMargin = 20, lat = { segs: [0, 0, 0, 0, 0], L: 0 };
const ant = { plf: 0, lin: false, rh: true };

// ---------- 3D 姿態 ----------
function dronePos() {
  const st = ms.step;
  if (st === 0) return new THREE.Vector3(SC(ms.dist), HGT, 0);
  if (st === 1) return new THREE.Vector3(7.4, 4.6, 0);
  if (st === 2) return new THREE.Vector3(7.6, 4.6, 0);
  return new THREE.Vector3(9.6, 4.6, 0);
}
function pose() {
  droneG.position.copy(dronePos());
  // 機頭朝 +x（離開飛手）；步驟 3 才套用滑桿姿態，其餘步驟固定前壓 20°
  const r = ms.step === 2 ? ms.roll : 0, p = ms.step === 2 ? ms.pitch : 20;
  drone.rotation.set(r * D2R, 0, -p * D2R, 'XYZ');
  head.rotation.y = (ms.step === 2 ? ms.yaw : 0) * D2R;
}

// ---------- 說明欄小圖 ----------
function drawSpec(cv, it) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 30, B = 18, f0 = 5630, f1 = 5950, X = f => L + (f - f0) / (f1 - f0) * (w - L - 8), Y = v => h - B - v * (h - B - 28);
  g.fillStyle = 'rgba(47,158,68,.08)'; g.fillRect(X(5725), 0, X(5850) - X(5725), h - B);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('ISM 5725–5850', (X(5725) + X(5850)) / 2, 10);
  g.strokeStyle = line; g.beginPath(); g.moveTo(L, h - B); g.lineTo(w - 8, h - B); g.stroke();
  const bump = (fc, col, fill) => { g.beginPath(); for (let f = fc - 45; f <= fc + 45; f += 1) { const v = Math.exp(-Math.pow((f - fc) / 13, 2)); f === fc - 45 ? g.moveTo(X(f), Y(v)) : g.lineTo(X(f), Y(v)); }
    g.strokeStyle = col; g.lineWidth = 2; g.stroke(); if (fill) { g.lineTo(X(fc + 45), Y(0)); g.lineTo(X(fc - 45), Y(0)); g.fillStyle = fill; g.fill(); } };
  for (let i = 0; i < ms.npil; i++) bump(RACE[OTHERS[i]], '#868e96', 'rgba(134,142,150,.12)');
  // 重疊區：min(自己, 他人)
  for (let i = 0; i < ms.npil; i++) { const fo = RACE[OTHERS[i]]; if (Math.abs(fo - it.f) > 60) continue;
    g.beginPath(); g.moveTo(X(Math.min(fo, it.f) - 45), Y(0));
    for (let f = Math.min(fo, it.f) - 45; f <= Math.max(fo, it.f) + 45; f += 1) g.lineTo(X(f), Y(Math.min(Math.exp(-Math.pow((f - it.f) / 13, 2)), Math.exp(-Math.pow((f - fo) / 13, 2)))));
    g.lineTo(X(Math.max(fo, it.f) + 45), Y(0)); g.fillStyle = 'rgba(224,49,49,.55)'; g.fill(); }
  bump(it.f, '#1c7ed6', 'rgba(28,126,214,.18)');
  g.fillStyle = '#1c7ed6'; g.font = '600 11px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.fillText(`${ms.band === 'A' ? 'A' : 'R'}${ms.ch} ${it.f}`, X(it.f), Y(1) - 2);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center';
  RACE.forEach((f, i) => g.fillText('R' + (i + 1), X(f), h - 4));
  g.textAlign = 'left'; g.fillText('MHz', 2, h - 4);
}
function drawLat(cv) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 104, R = 46, top = 6, rows = Object.keys(SYS), rh = (h - top - 22) / rows.length;
  const xmax = 60, X = v => L + v / xmax * (w - L - R);
  g.strokeStyle = line; g.lineWidth = 1; g.font = '10px IBM Plex Mono, monospace'; g.fillStyle = muted; g.textAlign = 'center';
  [0, 20, 40, 60].forEach(v => { g.beginPath(); g.moveTo(X(v), top); g.lineTo(X(v), h - 18); g.stroke(); g.fillText(v + ' ms', X(v), h - 5); });
  rows.forEach((k, i) => { const segs = chain(k, ms.fps), y = top + i * rh + rh * 0.18, bh = rh * 0.64, sel = k === ms.sys;
    g.globalAlpha = sel ? 1 : 0.4; let x = 0;
    segs.forEach((s, j) => { g.fillStyle = SEGS[j][1]; g.fillRect(X(x), y, Math.max(0, X(x + s) - X(x)), bh); x += s; });
    if (sel) { g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.strokeRect(X(0), y, X(x) - X(0), bh); }
    g.globalAlpha = 1; g.fillStyle = sel ? ink : muted; g.font = (sel ? '600 ' : '') + '11px "Noto Sans TC", sans-serif'; g.textAlign = 'right'; g.fillText(SYS[k].n, L - 6, y + bh * 0.7);
    g.textAlign = 'left'; g.font = '10px IBM Plex Mono, monospace'; g.fillText(fmt(x, 1), X(Math.min(x, xmax)) + 4, y + bh * 0.7); });
}

// ---------- FPV 即時畫面（說明欄小畫面） ----------
const pv = { mA: 20, mD: 20, I: 0, t: 0, frozen: null, frozenAt: 0, last: 0 };
const PW = 192, PH = 108;
const src = document.createElement('canvas'); src.width = PW; src.height = PH; const sg = src.getContext('2d', { willReadFrequently: true });
const tiny = document.createElement('canvas'); const tg = tiny.getContext('2d');
function fpvScene(g, t) {
  const roll = Math.sin(t * 0.7) * 0.25, hz = PH * (0.45 + Math.sin(t * 0.4) * 0.06);
  g.save(); g.translate(PW / 2, hz); g.rotate(roll);
  const sky = g.createLinearGradient(0, -PH, 0, 0); sky.addColorStop(0, '#4dabf7'); sky.addColorStop(1, '#d0ebff'); g.fillStyle = sky; g.fillRect(-PW, -PH * 1.5, PW * 2, PH * 1.5);
  g.fillStyle = '#69db7c'; g.fillRect(-PW, 0, PW * 2, PH * 1.5);
  g.strokeStyle = 'rgba(43,138,62,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) { const z = ((i - (t * 2.2) % 1) + 1) / 10, y = 4 / Math.max(0.05, 1 - z * 0.95); if (y > PH * 1.4) continue; g.beginPath(); g.moveTo(-PW, y); g.lineTo(PW, y); g.stroke(); }
  for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(i * 4, 0); g.lineTo(i * 60, PH * 1.4); g.stroke(); }
  // 樹
  for (let i = 0; i < 6; i++) { const x = ((i * 53 - t * 18) % (PW * 1.6)) - PW * 0.8; g.fillStyle = '#2b8a3e'; g.beginPath(); g.moveTo(x, -16); g.lineTo(x - 6, 0); g.lineTo(x + 6, 0); g.fill(); }
  // 賽門：由遠而近
  const k = (t * 0.45) % 1, s = 6 + 120 * k * k, gx = Math.sin(t * 0.3) * 20 * (1 - k);
  g.strokeStyle = '#ff7a1a'; g.lineWidth = Math.max(1.5, s * 0.08); g.strokeRect(gx - s / 2, -s * 0.8, s, s * 0.8);
  g.restore();
}
function drawPreview(cv, mode, now) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
  const t = pv.t;
  if (mode === 'a' || mode === 'x') {
    fpvScene(sg, t);
    const n = mode === 'a' ? Math.pow(Math.max(0, Math.min(1, 1 - (pv.mA + 4) / 20)), 1.6) : 0, I = mode === 'x' ? pv.I : 0;
    const img = sg.getImageData(0, 0, PW, PH), d = img.data, out = sg.createImageData(PW, PH), o = out.data;
    const shiftRow = y => { let s = 0; if (n > 0.45) s += Math.round((Math.random() - 0.5) * 30 * (n - 0.45)); if (I > 0.05) s += Math.round(Math.sin(y * 0.35 + t * 9) * 5 * I); return s; };
    const roll = n > 0.8 ? Math.floor((t * 60) % PH) : -1;
    for (let y = 0; y < PH; y++) { const sh = shiftRow(y), band = I > 0.02 ? 0.5 + 0.5 * Math.sin(y * 0.5 - t * 14) : 0;
      for (let x = 0; x < PW; x++) { const xs = Math.min(PW - 1, Math.max(0, x + sh)), i = (y * PW + xs) * 4, j = (y * PW + x) * 4;
        let r = d[i], gg = d[i + 1], b = d[i + 2]; const lum = 0.3 * r + 0.59 * gg + 0.11 * b, ds = Math.min(1, n * 1.3);
        r += (lum - r) * ds; gg += (lum - gg) * ds; b += (lum - b) * ds;
        const nz = (Math.random() * 255 - lum) * n;
        r += nz; gg += nz; b += nz;
        if (I > 0.02) { const gh = d[(y * PW + ((x + 37) % PW)) * 4 + 1]; r += (band * 220 - r) * I * 0.6; gg += (gh - gg) * I * 0.5; b += (band * 255 - b) * I * 0.35; }
        if (Math.abs(y - roll) < 6) { r *= 0.2; gg *= 0.2; b *= 0.2; }
        o[j] = r; o[j + 1] = gg; o[j + 2] = b; o[j + 3] = 255; } }
    sg.putImageData(out, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(src, 0, 0, cv.width, cv.height);
    osd(g, cv, mode === 'a' ? `RSSI ${fmt(Math.max(0, Math.min(99, 50 + pv.mA * 2.5)))}` : `干擾 ${fmt(I * 100)}%`, n > 0.6 || I > 0.15);
    return;
  }
  // 數位：碼率隨餘裕下降 → 方塊；餘裕 < 0 → 凍結
  const m = pv.mD;
  if (m < 0) {
    if (!pv.frozen) { pv.frozen = document.createElement('canvas'); pv.frozen.width = cv.width; pv.frozen.height = cv.height; pv.frozen.getContext('2d').drawImage(cv, 0, 0); pv.frozenAt = now; }
    g.drawImage(pv.frozen, 0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, cv.width, cv.height);
    osd(g, cv, `凍結 ${fmt((now - pv.frozenAt) / 1000, 1)} s · 訊號弱`, true); return;
  }
  pv.frozen = null;
  const blk = m >= 8 ? 1 : 1 + Math.round((8 - m) * 1.6), skip = m >= 8 ? 1 : m >= 4 ? 2 : 4;
  if (Math.floor(now / 33) % skip === 0 || !pv.last) {
    fpvScene(sg, t);
    tiny.width = Math.max(8, Math.round(PW / blk)); tiny.height = Math.max(5, Math.round(PH / blk));
    tg.imageSmoothingEnabled = true; tg.drawImage(src, 0, 0, tiny.width, tiny.height);
    g.imageSmoothingEnabled = blk === 1; g.drawImage(blk === 1 ? src : tiny, 0, 0, cv.width, cv.height);
    const br = m >= 8 ? 50 : Math.max(4, 50 * m / 8);
    osd(g, cv, `${fmt(br)} Mbps · ${m >= 8 ? '1080p' : m >= 4 ? '720p' : '480p'}`, m < 8);
    pv.last = now;
  }
}
function osd(g, cv, txt, warn) {
  const s = cv.width / 300; g.font = `${Math.round(11 * s)}px IBM Plex Mono, monospace`; g.textAlign = 'left';
  g.fillStyle = 'rgba(0,0,0,.45)'; const tw = g.measureText(txt).width; g.fillRect(4 * s, 4 * s, tw + 8 * s, 16 * s);
  g.fillStyle = warn ? '#ff8787' : '#ffffff'; g.fillText(txt, 8 * s, 16 * s);
}

// ---------- 直接用手操作 3D ----------
const G3 = droneGrab({ view: 'vtx', renderer, scene, camera, controls, info, active }), V3 = (...p) => new THREE.Vector3(...p), HD = { s: 0, y: 0, hold: false, log: [], gain: 0, mD: 20, I: 0, lost: false, bad: false }, U = drone.userData;
const jamL = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(), V3(1, 0, 0)]), new THREE.LineDashedMaterial({ color: '#e03131', dashSize: 0.25, gapSize: 0.25, transparent: true })); scene.add(jamL);   // 別人的圖傳也打進你的眼鏡
const dHold = proxy(new THREE.SphereGeometry(1, 16, 12).scale(1.5, 0.55, 1.5), drone), dG = () => [RQ.root], dAt = () => wp(drone), xp = () => V3(1, 0, 0), yp = () => V3(0, 1, 0), zp = () => V3(0, 0, 1);
// 1 把飛機往外拉、把別人的飛機拉近
G3.add(0, { id: '拉遠飛機', kind: 'lin', objs: () => [dHold], glow: dG, at: dAt, arrowAt: () => dAt().add(V3(0, 1.1, 0)), dir: xp, r: 0.9, start() { HD.s = SC(ms.dist); }, move(d) { HD.s = Math.max(SC(0.1), Math.min(SC(6), HD.s + d)); G3.set('v-dist', ((HD.s - 4.6) / 5.4) ** 2); if (HD.mD < 0) HD.lost = true; }, end() { if (HD.lost && HD.mD >= 8) { HD.lost = false; G3.ok(RQ.root); } goShot(); } });
G3.add(0, { id: '拉近干擾', kind: 'lin', objs: () => [others[0].q], at: () => wp(others[0].q), arrowAt: () => wp(others[0].q).add(V3(0, 0.75, 0)), dir: () => V3(-1, 0, 0), r: 0.8, move(d) { G3.slide('v-intf', d * 25 / 6.6); if (HD.mD < 0) HD.lost = true; } });
// 2 按圖傳換下一個頻道、按別人的飛機請他換到最空的一格
const chOk = () => { if (HD.bad && HD.I < 0.02) G3.ok(RQ.root); HD.bad = HD.I > 0.02; };
G3.add(1, { id: '按自己換頻道', kind: 'press', objs: () => [dHold], glow: dG, at: dAt, dir: yp, start() { HD.bad ||= HD.I > 0.02; G3.pick('v-ch', ms.ch % 8 + 1); chOk(); } });
others.forEach((o, i) => G3.add(1, { id: '請他換 ' + (i + 1), kind: 'press', on: () => i < ms.npil, objs: () => [o.q], at: () => wp(o.q), pad: 1.1, dir: yp, start() { if (i >= ms.npil) return; HD.bad ||= HD.I > 0.02; const me = interf().f, used = OTHERS.slice(0, ms.npil).filter((_, k) => k !== i), room = c => Math.min(Math.abs(RACE[c] - me), ...used.map(u => Math.abs(RACE[c] - RACE[u]))); let b = o.c; for (let c = 0; c < 8; c++) if (c !== o.c && (b === o.c || room(c) > room(b))) b = c; o.c = OTHERS[i] = b; update(); chOk(); } }));
// 3 扳飛機、轉飛手的頭、按天線換一種
const gEnd = () => { if (HD.bad && HD.gain > -3) { HD.bad = false; G3.ok(RQ.root); } }, gMark = () => { if (HD.gain < -8) HD.bad = true; }, capA = proxy(new THREE.CapsuleGeometry(0.26, 0.8, 6, 14).translate(0, 0.75, 0), U.ant), capG = proxy(new THREE.SphereGeometry(0.5, 16, 12), gog), headP = proxy(new THREE.SphereGeometry(1.15, 18, 14).translate(0.35, 0.05, 0), gog); capG.position.copy(GOG_ANT);
G3.add(2, { id: '換機上天線', kind: 'press', objs: () => [capA], glow: () => [U.mush, U.dip], at: () => U.ant.localToWorld(V3(0, 0.8, 0)), dir: yp, start() { gMark(); G3.pick('v-ant', ms.ant === 'lin' ? 'rhcp' : 'lin'); gMark(); gEnd(); } });
const GSET = [['patch', 'lin'], ['patch', 'rhcp'], ['omni', 'rhcp'], ['omni', 'lhcp'], ['omni', 'lin']];
G3.add(2, { id: '換眼鏡天線', kind: 'press', objs: () => [capG], glow: () => [gPatch, gOmni], at: () => gogW(), dir: yp, start() { gMark(); const i = GSET.findIndex(([a, b]) => a === ms.gant && b === ms.gpol), [a, b] = GSET[(i + 1) % GSET.length]; G3.pick('v-gant', a); G3.pick('v-gpol', b); gMark(); gEnd(); } });
for (const id of Object.keys(RQ.props)) { const p = () => wp(RQ.props[id]), s = () => Math.sign(p().z - wp(drone).z) || 1; G3.add(2, { id: '滾轉 ' + id, kind: 'lin', objs: () => [RQ.props[id]], at: p, dir: yp, r: 0.7, arrow: false, move(d) { G3.slide('v-roll', -s() * d * 55); gMark(); }, end: gEnd }); }
G3.add(2, { id: '低頭', kind: 'rot', objs: () => [dHold], glow: dG, at: dAt, dir: zp, r: 1.9, move(d) { G3.slide('v-pitch', -d / D2R); gMark(); }, end: gEnd });
G3.add(2, { id: '轉頭', kind: 'free', objs: () => [headP], glow: () => [gog], at: () => gog.localToWorld(V3(0.4, 0, 0)), dir: yp, r: 1, arrow: false, move(d, s, dx) { ms.yaw = Math.max(-150, Math.min(150, ms.yaw + dx * 0.7)); update(); gMark(); }, end: gEnd });
// 4 拉影子改速度、抓著飛機上下甩，影子慢半拍才跟；按眼鏡換系統
G3.add(3, { id: '拉影子', kind: 'lin', objs: () => [ghost], at: () => wp(ghost), arrowAt: () => wp(ghost).add(V3(0, -1, 0)), pad: 0.9, dir: () => V3(-1, 0, 0), r: 0.8, move(d) { G3.slide('v-v', d * 250 / Math.max(1, lat.L)); }, end: () => lagEnd() });
G3.add(3, { id: '甩飛機', kind: 'lin', objs: () => [dHold], glow: dG, at: dAt, arrowAt: () => dAt().add(V3(0, 0.2, 1.4)), dir: yp, r: 0.9, start() { HD.hold = true; }, move(d) { HD.y = Math.max(-2.6, Math.min(2.2, HD.y + d)); }, end() { HD.hold = false; } });
G3.add(3, { id: '換系統', kind: 'press', objs: () => [headP], glow: () => [gog], at: () => gog.localToWorld(V3(0.4, 0, 0)), dir: yp, start() { const k = Object.keys(SYS); G3.pick('v-sys', k[(k.indexOf(ms.sys) + 1) % k.length]); lagEnd(); } });
function lagEnd() { const l = ms.v * lat.L / 1000; if (l > 0.6) HD.bad = true; else if (HD.bad && l < 0.3) { HD.bad = false; G3.ok(RQ.root); } }
function follow(dt) { if (ms.step || !G3.dragging) return; const s = SHOT[0], tn = Math.tan(camera.fov * Math.PI / 360), r = s.r(), D = Math.max(r * 0.75 / tn, r / (tn * camera.aspect)) * 1.08, t = V3(...s.t()), u = camera.position.clone().sub(controls.target).normalize(), k = Math.min(1, dt * 2.5); controls.target.lerp(t, k); camera.position.lerp(t.addScaledVector(u, D), k); }   // 拉遠時鏡頭跟著退
function enterHands() { Object.assign(HD, { y: 0, hold: false, log: [], lost: false, bad: false }); ms.yaw = 0; G3.enter(ms.step); if (ms.step === 3) lagEnd(); }

// ---------- 每格動畫 ----------
let tt = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function tick(dt, now) {
  tt += dt * (reduceMotion ? 0.3 : 1); pv.t += dt;
  const st = ms.step, all = !!tween;
  pose();
  if (st === 3) { if (!HD.hold) HD.y += -HD.y * Math.min(1, dt * 3); droneG.position.y += HD.y; } droneG.position.y += Math.sin(tt * 1.4) * 0.06;
  for (const [id, p] of Object.entries(RQ.props)) p.rotation.y += SPIN[id] * dt * (reduceMotion ? 0 : 26);
  scene.updateMatrixWorld(true);
  // 鏈路線
  const aw = wp(drone.userData.ant), gw = gogW();
  linkLine.geometry.setFromPoints([aw, gw]); linkLine.computeLineDistances(); linkLine.material.dashOffset = -tt * 2;
  // 其他飛手
  const it = st === 1 ? interf() : null, k0 = ms.intf / 25; jamL.visible = st === 0 && ms.intf > 0;
  others.forEach((o, i) => { const on = st === 1 && i < ms.npil; o.q.visible = on || (st === 0 && i === 0); if (st === 0 && i === 0) { o.q.position.set(10.5 - 6.6 * k0, 2.3 + Math.sin(tt * 1.7) * 0.05, 1.6); o.q.rotation.y = 0.5; K.tint(o.mat, ms.intf > 14 ? '#e03131' : ms.intf > 5 ? '#f08c00' : '#868e96'); if (jamL.visible) { jamL.geometry.setFromPoints([o.q.position, gw]); jamL.computeLineDistances(); jamL.material.opacity = 0.25 + 0.75 * k0; } } if (!on) return;
    const a = o.a + tt * 0.25, r = 2.7 + (i % 3) * 1.3; o.q.position.set(14 + Math.cos(a) * r, 5.4 + (i % 2) * 1.9, Math.sin(a) * r - 1.5); o.q.rotation.y = -a;
    const df = Math.abs(RACE[o.c] - it.f), bad = df < 37; o.bad = bad; o.lab = `R${o.c + 1}${bad ? '（干擾）' : ''}`;
    K.tint(o.mat, df < 20 ? '#e03131' : bad ? '#f08c00' : '#868e96'); });
  // 場型與極化
  const ap = st === 2 && !all; dPat.visible = gPat.visible = ap; arrows.visible = helix.visible = ap;
  if (ap) {
    const A = antennaLink(), N = NARR, pa = arrows.geometry.attributes.position, ph = helix.geometry.attributes.position;
    const L = A.aw.distanceTo(A.gw), dir = A.gw.clone().sub(A.aw).normalize();
    const u = A.eD.lengthSq() > 0.5 ? A.eD : new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(dir, u).normalize();
    const sense = ms.ant === 'rhcp' ? 1 : 0, amp = 0.8, kk = TAU / 2.2, w = tt * 5;
    const E = (s) => { const phs = kk * s - w; return sense ? u.clone().multiplyScalar(Math.cos(phs) * amp).addScaledVector(v, Math.sin(phs) * amp) : u.clone().multiplyScalar(Math.cos(phs) * amp); };
    for (let i = 0; i < N; i++) { const s = (i + 0.5) / N * L; _a.copy(A.aw).addScaledVector(dir, s); _b.copy(_a).add(E(s)); pa.setXYZ(2 * i, _a.x, _a.y, _a.z); pa.setXYZ(2 * i + 1, _b.x, _b.y, _b.z); }
    for (let i = 0; i < 160; i++) { const s = i / 159 * L; _a.copy(A.aw).addScaledVector(dir, s).add(E(s)); ph.setXYZ(i, _a.x, _a.y, _a.z); }
    pa.needsUpdate = ph.needsUpdate = true; arrows.geometry.computeBoundingSphere(); helix.geometry.computeBoundingSphere();
    const col = A.plf > -1 ? '#2f9e44' : A.plf > -6 ? '#f08c00' : '#e03131'; arrows.material.color.set(col); helix.material.color.set(col);
  }
  // 延遲鏈
  const lt = st === 3 && !all; ghost.visible = trail.visible = lt; pulse.visible = lt;
  if (lt) {
    // 實際飛機沿 +z 方向來回飛；幽靈落後 v × 延遲（放大 4 倍顯示）
    const lag = Math.min(6, ms.v * lat.L / 1000 * 4);
    const cam = wp(drone.userData.cam), vtx = wp(drone.userData.vtx);
    HD.log.push([tt, droneG.position.y]); const td = tt - lat.L / 1000 * 12; while (HD.log.length > 2 && HD.log[1][0] < td) HD.log.shift();
    ghost.position.copy(droneG.position).add(new THREE.Vector3(-lag, 0, 0)); ghost.position.y = HD.log[0][1]; ghost.rotation.copy(drone.rotation);
    trail.geometry.setFromPoints([ghost.position, droneG.position.clone()]); trail.computeLineDistances();
    // 光點：相機 → VTX → 天線 → 眼鏡；各段停留時間依延遲比例
    const pts = [cam, vtx, aw, gw, gw], segs = lat.segs, tot = Math.max(1, lat.L), cyc = 2.4, ph = (tt % cyc) / cyc * tot;
    let acc = 0, p = gw.clone();
    for (let j = 0; j < 5; j++) { const s = segs[j]; if (ph <= acc + s) { const k = s > 0 ? (ph - acc) / s : 1; p = pts[j].clone().lerp(pts[Math.min(4, j + 1)], j === 4 ? 0 : k); pulse.material.color.set(SEGS[j][1]); break; } acc += s; }
    pulse.position.copy(p);
  }
  // 飛手轉頭時眼鏡場型跟著轉（gPat 在 gog 底下，自動跟隨）
  dPat.rotation.y = 0;
}

let GD = null;
// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
// 距離或功率改變時鏡頭跟著拉遠（放開滑桿後）
let shotT = 0; info.addEventListener('input', e => { if (e.target.matches('#v-dist, #v-pt, #v-dkm')) { clearTimeout(shotT); if (!G3.dragging) shotT = setTimeout(() => goShot(), 250); } });
info.addEventListener('click', e => { if (e.target.closest('#v-gr, #v-rx')) setTimeout(() => goShot(), 0); });
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('vtx'); if (p) { ms.ctx = p; if (p.step != null) ms.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  go(ms.step); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
// ---------- 說明欄：零件、即時結果句、打勾 ----------
const near = (a, b, e) => Math.abs(a - b) <= e, mute = m => { m.raycast = () => {}; return m; }, dPatP = mute(proxy(dPat.geometry, dPat)), gPatP = mute(proxy(gPat.geometry, gPat)); dPatP.material = dPatP.material.clone(); dPatP.material.color.set('#f08c00');   // 場型本身是半透明網子，另外放一份看不見的來發光
const find = id => ({ drone: [RQ.root], cam: [RQ.cam], ant: [U.mush, U.dip], gog: [gog], others: others.filter(o => o.q.visible).map(o => o.q), dpat: [dPatP], gpat: [gPatP], ghost: [ghost] })[id];
GD = guide({ info, step: () => ms.step, find,
  say: [
    () => { const a = pv.mA >= 8 ? '類比清楚' : pv.mA >= 1 ? '類比有雪花' : pv.mA >= -3 ? '類比蓋滿雜訊' : '類比只剩雜訊'; return `${fmt(ms.dist, 2)} km：${a}，數位${pv.mD >= 8 ? '<b>清楚</b>' : pv.mD >= 0 ? '<b>出現方塊</b>' : '<b>停格</b>'}。`; },
    () => { const it = interf(); return `你在 ${fmt(it.f)} MHz，${it.best ? `最近的人差 <b>${fmt(it.best.df)} MHz</b>，${it.I > 0.5 ? '畫面嚴重受干擾' : it.I > 0.15 ? '看得到橫紋' : it.I > 0.02 ? '只有輕微影響' : '幾乎沒有干擾'}` : '附近沒有其他人'}。`; },
    () => { const g = HD.gain; return `訊號少了 <b>${fmt(Math.abs(g), 1)} dB</b>，能飛的距離剩下 ${fmt(Math.pow(10, Math.min(0, g) / 20) * 100)}%。`; },
    () => `${SYS[ms.sys].n} 延遲 ${fmt(lat.L, 1)} ms，你看到的是飛機 <b>${fmt(ms.v * lat.L / 1000, 2)} m</b> 以前的位置。`,
  ],
  done: [
    () => [near(ms.dist, 1.5, 0.1), near(ms.dist, 3, 0.15), ms.dist >= 5.3],
    () => { const f = ms.ch === 6; return [f && ms.band === 'R' && ms.npil <= 3, f && ms.band === 'A', f && ms.band === 'R' && ms.npil === 7]; },
    () => { const r = Math.abs(ms.roll) >= 87; return [r && ms.ant === 'lin' && ms.gpol === 'lin', r && ms.ant === 'rhcp' && ms.gpol === 'rhcp', ms.ant === 'rhcp' && ms.gpol === 'lhcp']; },
    () => [ms.v >= 39, ms.v >= 39 && ms.sys === 'hdz' && ms.fps > 90, ms.sys === 'hdz' && ms.fps <= 31],
  ] });
window.VTX_LAB = { ms, camera, renderer, find };   // 測試用
go(0); goShot(true); takeLink();
const clock = new THREE.Clock();
let pvAcc = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), now = performance.now();
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt, now); GD.tick(dt);
  if (tween) { const k = Math.min(1, (now - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  follow(dt); G3.tick(dt); controls.update(); renderer.render(scene, camera); drawLabels(LABELS[ms.step]());
  // FPV 小畫面約 30 fps
  pvAcc += dt; if (pvAcc > 1 / 30) { pvAcc = 0;
    if (ms.step === 0) { const a = q('pv-a'), d = q('pv-d'); if (a && a.offsetParent) drawPreview(a, 'a', now); if (d && d.offsetParent) drawPreview(d, 'd', now); }
    else if (ms.step === 1) { const x = q('pv-x'); if (x && x.offsetParent) drawPreview(x, 'x', now); } }
});
