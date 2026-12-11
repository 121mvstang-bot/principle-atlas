// 原理圖鑑｜無人機 5 電池原理
// 同一個 3D 場景，換步驟只移動鏡頭、開關圖層：
//   左：6S1P 電池組 → 中：21700 圓柱電芯剖面（捲繞極片）→ 右：電極微觀（石墨｜隔離膜｜正極層狀氧化物）
//   微觀區的鋰離子在兩極之間來回遷移，外部電路的電子同步流動；正、負極結構依電池種類切換。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1170';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1170';

const $ = id => document.getElementById(id);
const canvas = $('bcanvas'), stage = canvas.parentElement, info = $('binfo');
const active = () => document.body.dataset.view === 'battery';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

// ---------- 規格與資料 ----------
// 本機：鋰離子 21700 6S1P 4000 mAh（與無人機頁同步）。電芯內阻取 21700 高放電電芯實測直流內阻約 18 mΩ（估計值）。
const PB = Object.assign({ cells: 6, chem: 'Li-ion 21700', mah: 4000 }, (window.PARTS && window.PARTS.battery) || {});
const CELL = { R: 0.018, Rch: 0.06, Imax: (window.PARTS && window.PARTS.battery && window.PARTS.battery.Icont) || 40 };   // Ω、充電等效阻抗（含極化，估計值）、原廠標示最大電流 A
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
// 典型開路電壓曲線（SOC 0, 0.1 … 1.0；端點取 Battery University BU-216 的充飽／放完電壓，中段為典型形狀，估計值）
const CHEM = {
  LCO: { n: '鈷酸鋰 LCO', f: 'LiCoO₂', an: 'graphite', ca: 'layered', col: '#1c7ed6', ocv: [3.00, 3.55, 3.65, 3.71, 3.75, 3.79, 3.84, 3.90, 3.98, 4.07, 4.20], nom: '3.60', wh: '150–200', cyc: '500–1000', use: '手機、筆電（早期）' },
  NMC: { n: '鎳錳鈷 NMC', f: 'LiNiMnCoO₂', an: 'graphite', ca: 'layered', col: '#3b5bdb', ocv: [3.00, 3.45, 3.55, 3.61, 3.65, 3.69, 3.75, 3.83, 3.92, 4.03, 4.20], nom: '3.60–3.70', wh: '150–220', cyc: '1000–2000', use: '電動工具、無人機、電動車' },
  NCA: { n: '鎳鈷鋁 NCA', f: 'LiNiCoAlO₂', an: 'graphite', ca: 'layered', col: '#5c7cfa', ocv: [3.00, 3.40, 3.52, 3.59, 3.64, 3.69, 3.76, 3.84, 3.94, 4.05, 4.20], nom: '3.60', wh: '200–260', cyc: '約 500', use: '高能量電動車' },
  LFP: { n: '磷酸鋰鐵 LFP', f: 'LiFePO₄', an: 'graphite', ca: 'olivine', col: '#2f9e44', ocv: [2.50, 3.10, 3.20, 3.24, 3.26, 3.28, 3.29, 3.30, 3.32, 3.36, 3.65], nom: '3.20–3.30', wh: '90–120', cyc: '2000 以上', use: '儲能、電動巴士' },
  LTO: { n: '鈦酸鋰 LTO', f: 'Li₄Ti₅O₁₂（負極）', an: 'spinel', ca: 'layered', col: '#e8590c', ocv: [1.80, 2.15, 2.25, 2.30, 2.33, 2.36, 2.40, 2.44, 2.50, 2.60, 2.85], nom: '2.40', wh: '70–80', cyc: '3000–7000', use: '快充、低溫、長壽命設備' },
};
const ocvOf = (ch, s) => { const t = CHEM[ch].ocv, x = Math.max(0, Math.min(1, s)) * 10, i = Math.min(9, Math.floor(x)); return t[i] + (t[i + 1] - t[i]) * (x - i); };
const bs = { step: 0, mode: 'dis', C: 2, chem: 'NMC', I: 20, Cch: 1, form: 'cyl', paused: false, soc: 1, ctx: null };

// ---------- 渲染器與材質（與馬達、電變頁同一風格） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
evenLights(scene);   // 四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 14;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 1.0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `uniform float px; uniform vec2 res;
    void main() { vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 vn = normalize(normalMatrix * normal); vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
      clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip; }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});
const toon = (c, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap }, o));
function M(geom, color, outline = true) {
  const m = new THREE.Mesh(geom, typeof color === 'string' ? toon(color) : color);
  if (outline) m.add(new THREE.Mesh(geom, outlineMat));
  return m;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const COL = { can: '#c3cad3', wrap: '#2f6fbf', cap: '#e5e8ec', cu: '#d9894a', al: '#c9d1da', graphite: '#495057', sep: '#f1f3f5', li: '#7048e8', e: '#fab005', nickel: '#9aa6b4' };

// ---------- A. 6S1P 電池組（x = −3.6） ----------
const pack = new THREE.Group(); pack.position.set(-3.6, 0, 0); scene.add(pack);
const cellGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.66, 32);
for (let k = 0; k < 6; k++) { const x = (k % 3 - 1) * 0.42, z = (k < 3 ? -0.22 : 0.22);
  const c = M(cellGeo, COL.wrap); c.position.set(x, 0, z); pack.add(c);
  const top = M(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), COL.cap); top.position.set(x, 0.34, z); pack.add(top); }
for (const [x0, x1, z, y] of [[-0.42, 0, -0.22, 0.36], [0.42, 0.42, 0, 0.36], [0, -0.42, 0.22, 0.36], [-0.42, 0.42, -0.22, -0.36], [0, 0.42, 0.22, -0.36]]) {
  const len = Math.hypot(x1 - x0, 0) || 0.44, s = M(box(Math.abs(x1 - x0) || 0.1, 0.012, Math.abs(x1 - x0) ? 0.1 : 0.44), COL.nickel); s.position.set((x0 + x1) / 2, y, z); pack.add(s); }
const balance = new THREE.Group(); pack.add(balance);
for (let k = 0; k < 7; k++) { const w = M(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), k ? '#e03131' : '#2b2f36', false); w.rotation.z = Math.PI / 2; w.position.set(0.95, 0.3 - k * 0.025, 0); balance.add(w); }
const lead = (col, z) => { const w = M(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 12), col); w.rotation.z = Math.PI / 2; w.position.set(-1.0, 0.3, z); pack.add(w); };
lead('#e03131', -0.08); lead('#2b2f36', 0.08);

// ---------- B. 21700 圓柱電芯剖面（原點） ----------
// 實際 Ø21 × 70 mm；比例 1 單位 ≈ 30 mm。外殼與捲繞極片切掉 1/4，可看到內部。
const cell = new THREE.Group(); scene.add(cell);
const RC = 0.35, HC = 1.17, OPEN = Math.PI * 1.5, START = Math.PI * 0.25;
const shell = (r, h, col, op = 1) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 72, 1, true, START, OPEN), toon(col, { side: THREE.DoubleSide, transparent: op < 1, opacity: op }));
cell.add(shell(RC, HC, COL.wrap)); cell.add(shell(RC - 0.012, HC - 0.02, COL.can));
// 捲繞：負極（銅箔＋石墨）、隔離膜、正極（鋁箔＋氧化物）、隔離膜 重複
const LAYERS = [];
for (let k = 0; k < 9; k++) { const r0 = 0.06 + k * 0.03;
  [[COL.graphite, 0], [COL.sep, 0.008], ['#3b5bdb', 0.015], [COL.sep, 0.023]].forEach(([c, dr], j) => { const s = shell(r0 + dr, HC - 0.14, c); cell.add(s); LAYERS.push({ s, j }); }); }
const mandrel = M(new THREE.CylinderGeometry(0.04, 0.04, HC - 0.1, 16), COL.can); cell.add(mandrel);
// 切面：兩個平面上的條紋（看得到層狀結構）
const cutCv = document.createElement('canvas'); cutCv.width = 512; cutCv.height = 64;
{ const g = cutCv.getContext('2d'); for (let x = 0; x < 512; x++) { const r = 0.04 + x / 512 * (RC - 0.05), u = ((r - 0.06) / 0.03) % 1;
    g.fillStyle = r < 0.06 ? COL.can : u < 0.27 ? COL.graphite : u < 0.5 ? COL.sep : u < 0.77 ? '#3b5bdb' : COL.sep; g.fillRect(x, 0, 1, 64); } }
const cutTex = new THREE.CanvasTexture(cutCv); cutTex.colorSpace = THREE.SRGBColorSpace;
for (const a of [START, START + OPEN]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(RC - 0.05, HC - 0.14), new THREE.MeshBasicMaterial({ map: cutTex, side: THREE.DoubleSide }));
  pl.position.set(Math.sin(a) * (RC + 0.04) / 2, 0, Math.cos(a) * (RC + 0.04) / 2); pl.rotation.y = a - Math.PI / 2; cell.add(pl); }
const capTop = M(new THREE.CylinderGeometry(RC, RC, 0.06, 48), COL.cap); capTop.position.y = HC / 2 + 0.03; cell.add(capTop);
const nub = M(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 32), COL.can); nub.position.y = HC / 2 + 0.085; cell.add(nub);
const capBot = M(new THREE.CylinderGeometry(RC, RC, 0.03, 48), COL.can); capBot.position.y = -HC / 2 - 0.015; cell.add(capBot);
const tabP = M(box(0.04, 0.08, 0.01), COL.al); tabP.position.set(0.1, HC / 2 - 0.03, 0); cell.add(tabP);
const tabN = M(box(0.04, 0.08, 0.01), COL.cu); tabN.position.set(-0.1, -HC / 2 + 0.03, 0); cell.add(tabN);
// 其他外形（第 8 步）：軟包（鋰聚合物）與方形
const pouch = new THREE.Group(); pouch.position.set(1.15, -0.05, 0); pouch.visible = false; scene.add(pouch);
pouch.add(M(box(0.62, 0.9, 0.12), '#c9ced6'));
for (const [x, c] of [[-0.15, COL.al], [0.15, COL.cu]]) { const t = M(box(0.12, 0.14, 0.012), c); t.position.set(x, 0.52, 0); pouch.add(t); }
const prism = new THREE.Group(); prism.position.set(2.15, -0.05, 0); prism.visible = false; scene.add(prism);
prism.add(M(box(0.62, 0.95, 0.26), '#adb5bd'));
for (const [x, c] of [[-0.18, '#e03131'], [0.18, '#2b2f36']]) { const t = M(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 16), c); t.position.set(x, 0.5, 0); prism.add(t); }
const vent = M(box(0.14, 0.01, 0.06), '#868e96'); vent.position.set(0, 0.48, 0); prism.add(vent);

// ---------- C. 電極微觀（x = +4.2） ----------
const MX = 4.2, micro = new THREE.Group(); micro.position.set(MX, 0, 0); scene.add(micro);
const YH = 0.8, AN = [-1.0, -0.3], CA = [0.3, 1.0];
const cu = M(box(0.06, 1.7, 0.6), COL.cu); cu.position.x = -1.07; micro.add(cu);
const al = M(box(0.06, 1.7, 0.6), COL.al); al.position.x = 1.07; micro.add(al);
const sep = new THREE.Mesh(box(0.1, 1.7, 0.6), toon(COL.sep, { transparent: true, opacity: 0.55 })); sep.add(new THREE.Mesh(sep.geometry, outlineMat)); micro.add(sep);
const elyte = new THREE.Mesh(box(2.08, 1.7, 0.58), new THREE.MeshBasicMaterial({ color: '#fff3bf', transparent: true, opacity: 0.22, depthWrite: false })); micro.add(elyte);
const sei = M(box(0.025, 1.7, 0.6), '#a9a29a', false); sei.position.x = AN[1] + 0.03; micro.add(sei);
// 外部電路：導線＋負載（馬達）或充電器
const wirePts = [[-1.07, 0.85, 0], [-1.07, 1.3, 0], [-0.3, 1.3, 0], [0.3, 1.3, 0], [1.07, 1.3, 0], [1.07, 0.85, 0]].map(p => new THREE.Vector3(...p));
const wireCurve = new THREE.CatmullRomCurve3(wirePts, false, 'catmullrom', 0.05);
micro.add(M(new THREE.TubeGeometry(wireCurve, 80, 0.018, 8), '#2b2f36'));
const load = new THREE.Group(); load.position.set(0, 1.3, 0); micro.add(load);
load.add(M(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 24), '#59626e'));
const loadProp = M(box(0.5, 0.012, 0.05), '#f6c445'); loadProp.position.y = 0.12; load.add(loadProp);
const charger = new THREE.Group(); charger.position.set(0, 1.3, 0); charger.visible = false; micro.add(charger);
charger.add(M(box(0.36, 0.2, 0.2), '#2b8a3e'));
// 電極結構（依電池種類重建）
let anG = null, caG = null, anSites = [], caSites = [];
function sitesLayered(x0, x1, nGap) { const out = []; for (let g = 0; g < nGap; g++) { const y = -YH + (g + 1) * (2 * YH) / (nGap + 1); for (let i = 0; i < 4; i++) out.push(new THREE.Vector3(x0 + (i + 0.5) * (x1 - x0) / 4, y, 0)); } return out; }
function buildElectrode(kind, x0, x1, col) {
  const G = new THREE.Group(), w = x1 - x0;
  if (kind === 'graphite' || kind === 'layered') {
    // 層狀：片層之間是鋰的位置（二維擴散）
    for (let k = 0; k <= 6; k++) { const y = -YH + k * (2 * YH) / 6 - YH / 6 + YH / 6; const s = M(box(w, 0.05, 0.5), col); s.position.set((x0 + x1) / 2, -YH + k * (2 * YH) / 6, 0); G.add(s); }
    return { G, sites: sitesLayered(x0, x1, 6) };
  }
  if (kind === 'olivine') {
    // 橄欖石：FePO₄ 骨架，鋰只能沿一維通道移動
    for (let k = 0; k <= 6; k++) for (let i = 0; i < 4; i++) { const b = M(box(w / 4 * 0.62, 0.07, 0.5), col); b.position.set(x0 + (i + 0.5) * w / 4, -YH + k * (2 * YH) / 6, 0); G.add(b); }
    for (let k = 0; k < 6; k++) for (let i = 0; i <= 4; i++) { const p = M(box(0.03, (2 * YH) / 6 * 0.55, 0.5), col); p.position.set(x0 + i * w / 4, -YH + (k + 0.5) * (2 * YH) / 6 + 0.0, -0.0); G.add(p); }
    return { G, sites: sitesLayered(x0, x1, 6) };
  }
  // 尖晶石：三維骨架（立方晶格）
  for (let k = 0; k < 7; k++) for (let i = 0; i < 5; i++) { const b = M(box(0.07, 0.07, 0.5), col); b.position.set(x0 + i * w / 4, -YH + k * (2 * YH) / 6, 0); G.add(b); }
  return { G, sites: sitesLayered(x0, x1, 6) };
}
function rebuild() {
  if (anG) micro.remove(anG); if (caG) micro.remove(caG);
  const ch = CHEM[bs.chem];
  const a = buildElectrode(ch.an === 'spinel' ? 'spinel' : 'graphite', AN[0], AN[1], ch.an === 'spinel' ? '#e8590c' : COL.graphite);
  const c = buildElectrode(ch.ca, CA[0], CA[1], ch.ca === 'olivine' ? '#2f9e44' : ch.col);
  anG = a.G; caG = c.G; micro.add(anG, caG); anSites = a.sites; caSites = c.sites;
  sei.visible = ch.an !== 'spinel';
  placeIons();
}
// 鋰離子：24 個，SOC = 位於負極的比例
const NION = 24, ionGeo = new THREE.SphereGeometry(0.045, 14, 10), ionMat = new THREE.MeshBasicMaterial({ color: COL.li });
const ions = Array.from({ length: NION }, () => { const m = new THREE.Mesh(ionGeo, ionMat); m.add(new THREE.Mesh(ionGeo, outlineMat)); micro.add(m); return { m, side: 'an', site: 0, fly: null }; });
function placeIons() {
  const nA = Math.round(bs.soc * NION);
  const aFree = anSites.map((_, i) => i), cFree = caSites.map((_, i) => i);
  ions.forEach((o, k) => { o.fly = null; if (k < nA) { o.side = 'an'; o.site = aFree.splice(Math.floor(Math.random() * aFree.length), 1)[0]; o.m.position.copy(anSites[o.site]); }
    else { o.side = 'ca'; o.site = cFree.splice(Math.floor(Math.random() * cFree.length), 1)[0]; o.m.position.copy(caSites[o.site]); } });
}
const elecGeo = new THREE.SphereGeometry(0.026, 10, 8), elecMat = new THREE.MeshBasicMaterial({ color: COL.e });
const elecs = []; // 正在導線中的電子
function spawnElectron(dir) { const m = new THREE.Mesh(elecGeo, elecMat); m.add(new THREE.Mesh(elecGeo, outlineMat)); micro.add(m); elecs.push({ m, t: dir > 0 ? 0 : 1, dir }); }
function occupied(side) { const s = new Set(); ions.forEach(o => { if (o.side === side && !o.fly) s.add(o.site); if (o.fly && o.fly.to === side) s.add(o.fly.site); }); return s; }
function launch(from, to) {
  const cand = ions.filter(o => o.side === from && !o.fly); if (!cand.length) return false;
  // 優先從靠近隔離膜的位置出發，看起來像由表面脫出
  cand.sort((a, b) => Math.abs((from === 'an' ? anSites : caSites)[a.site].x) - Math.abs((from === 'an' ? anSites : caSites)[b.site].x));
  const o = cand[Math.floor(Math.random() * Math.min(4, cand.length))], occ = occupied(to), S = to === 'an' ? anSites : caSites;
  const free = S.map((_, i) => i).filter(i => !occ.has(i)); if (!free.length) return false;
  free.sort((a, b) => Math.abs(S[a].x) - Math.abs(S[b].x) + (Math.random() - 0.5) * 0.6);
  const site = free[Math.floor(Math.random() * Math.min(3, free.length))], p0 = o.m.position.clone(), p3 = S[site].clone();
  const yMid = (p0.y + p3.y) / 2 + (Math.random() - 0.5) * 0.4;
  const path = [p0, new THREE.Vector3(Math.sign(p0.x) * 0.24, p0.y, 0), new THREE.Vector3(0, yMid, 0), new THREE.Vector3(Math.sign(p3.x) * 0.24, p3.y, 0), p3];
  o.fly = { to, site, curve: new THREE.CatmullRomCurve3(path, false, 'centripetal'), t: 0 };
  spawnElectron(from === 'an' ? 1 : -1);   // 放電：電子由負極經外部電路到正極；充電反向
  return true;
}

// ---------- HTML 標籤 ----------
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
const T = (id, txt, tip) => `<span class="term" data-term="#${id}" title="${tip || '到可調整處'}">${txt}</span>`;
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
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = o.R || 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  const Y2 = o.y2 ? (y => h - B - (y - o.y2[0]) / (o.y2[1] - o.y2[0]) * (h - B - 8)) : null;
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  if (Y2) { g.textAlign = 'left'; o.y2.forEach(v => g.fillText(o.fy2 ? o.fy2(v) : v, w - Rr + 3, Y2(v) + 3)); }
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    const YY = s.ax2 ? Y2 : Y;
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), YY(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    if (s.label) { g.fillStyle = s.c; g.font = '600 10px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(s.label[2], X(s.label[0]) + 4, YY(s.label[1]) - 4); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), YY(y)) : g.moveTo(X(x), YY(y))); g.stroke(); g.setLineDash([]);
  }
}
function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term), box_ = () => tgt && (tgt.closest('.ctl, .viz-row') || tgt);
    t.addEventListener('mouseenter', () => box_() && box_().classList.add('hl')); t.addEventListener('mouseleave', () => box_() && box_().classList.remove('hl'));
    t.addEventListener('click', () => { if (!tgt) return; tgt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const c = box_(); c.classList.add('hl'); clearTimeout(c._hl); c._hl = setTimeout(() => c.classList.remove('hl'), 3000); });
  });
}
const PT = (...ks) => `<div class="ph-row">${ks.map(([k, l]) => window.photoThumb ? window.photoThumb(k, l) : '').join('')}</div>`;

// ---------- 電氣計算 ----------
function packOps() {
  // 電池電流讀無人機頁的共用工作點（js/drone/panels/common.js → droneMotorOps），本頁不另算
  const S = PB.cells, Q = PB.mah / 1000, R = S * CELL.R, Vn = S * 3.7, o = droneOps();
  return { S, Q, R, Vn, Ih: o ? o.hover.Ibat : null, Itot: o ? o.hover.Itot : null, If: o ? o.full.Ibat : null, IfIdeal: o ? 4 * o.full.Iideal : null, Vtf: o ? o.full.Vt : null, live: !!o };
}
// CC-CV 充電模擬（單芯，等效阻抗含極化，估計值）
function ccCv(Crate, chem) {
  const Q = PB.mah / 1000, I0 = Crate * Q, Vmax = CHEM[chem].ocv[10], R = CELL.Rch, out = []; let s = 0.0, t = 0, I = I0;
  while (t < 6 * 3600 && s < 0.999) {
    const ocv = ocvOf(chem, s); let V = ocv + I0 * R;
    if (V >= Vmax) { I = Math.max(0, (Vmax - ocv) / R); V = Vmax; } else I = I0;
    out.push([t / 60, V, I, s]); if (I < 0.05 * Q) break;
    s += I * 10 / 3600 / Q; t += 10;
  }
  return out;
}

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>Battery University, “BU-205: Types of Lithium-ion” 與 “BU-216: Summary Table of Lithium-based Batteries.”</li><li>J. B. Goodenough, K.-S. Park, “The Li-Ion Rechargeable Battery: A Perspective,” <i>J. Am. Chem. Soc.</i> 135(4), 2013.</li><li>M. S. Whittingham, “Lithium Batteries and Cathode Materials,” <i>Chem. Rev.</i> 104(10), 2004.</li><li>AeroEgg Technology, “Batteries — 6S1P 4000mAh”（原廠規格頁）。</li></ul>`;
const STEPS = [
  { t: '角色與規格', e: 'Role & Pack Configuration', s: '規格', html: () => `
    <p>電池（battery）提供全機所有電力。本機使用鋰離子（lithium-ion, Li-ion）21700 圓柱電芯，6 顆串聯（6S1P）：串聯（series, S）提高電壓，並聯（parallel, P）提高容量與可輸出電流。</p>
    ${fx('V<sub>pack</sub> = S · V<sub>cell</sub>，E = V<sub>pack</sub> · Q', 'c-pack')}
    ${gloss([['S／P', '串聯節數／並聯數（series／parallel，無因次）：本機 6S1P。'], ['V<sub>cell</sub>', '單芯電壓（cell voltage，V）：標稱 3.6–3.7 V（本機原廠標示 3.7 V），充飽 4.2 V，放電截止 2.5–3.0 V。'], ['Q', '容量（capacity，Ah）：本機 4.0 Ah。'], ['E', '能量（energy，Wh）。'], ['C 率', '放電倍率（C-rate，1/h）：電流 ÷ 容量；1C 表示一小時放完。']])}
    ${res([['r-vnom', '標稱電壓', '6 × 3.7 V（原廠標示 22.2 V）'], ['r-ch', '懸停電池電流（全機）', '四顆馬達電功率 ÷ 電池端電壓（= 4 × 相電流 × 佔空比）；括號含航電約 3.5 W'], ['r-cf', '滿油門電池電流（全機）', '滿油門平衡點，已計入電池壓降'], ['r-vfull', '充飽電壓', '6 × 4.2 V'], ['r-e', '能量', 'V<sub>標稱</sub> × Q'], ['r-chc', '懸停 C 率', 'I<sub>懸停</sub> ÷ Q']])}
    <ul class="simple small"><li>串聯時每顆電芯流過相同電流，電壓相加；任何一顆過放或過充都會影響整組，因此電池組有平衡線（balance lead）供充電器逐顆監測。</li><li>電流數值讀取無人機頁的槳、馬達設定，兩頁同步。</li></ul>` },
  { t: '電芯構造', e: 'Cell Construction', s: '構造', html: () => `
    <p>圓柱電芯內部是一條長帶捲成的「果凍捲」（jelly roll）：負極（anode）、隔離膜（separator）、正極（cathode）、隔離膜依序疊合後捲起，浸在電解液（electrolyte）中，裝進鋼殼密封。</p>
    <table class="steps"><tr><th>部件</th><th>材料</th><th>功能</th></tr>
      <tr><td>負極</td><td>銅箔塗佈石墨（graphite）</td><td>充電時儲存鋰</td></tr>
      <tr><td>正極</td><td>鋁箔塗佈金屬氧化物（如 NMC）</td><td>放電時接收鋰；決定電壓與容量</td></tr>
      <tr><td>隔離膜</td><td>多孔聚乙烯／聚丙烯薄膜</td><td>阻隔電子、讓離子通過，防止兩極短路</td></tr>
      <tr><td>電解液</td><td>鋰鹽（LiPF₆）溶於有機碳酸酯溶劑</td><td>在兩極之間傳導鋰離子</td></tr>
      <tr><td>頂蓋</td><td>正極端子、安全閥、斷路裝置</td><td>內壓過高時洩壓或斷開電路</td></tr></table>
    ${res([['r-dim', '21700 尺寸', '直徑 21 mm × 長 70 mm'], ['r-cap1', '單芯容量', '本機電池組 1P，單芯即 4.0 Ah'], ['r-wh1', '單芯能量', '3.7 V × 4.0 Ah']])}
    <ul class="simple small"><li>極片很薄（數十 µm），捲起來增加兩極相對的面積，使大電流也能流通。</li><li>模型捲繞層數為示意，實際約 20–30 圈。</li></ul>` },
  { t: '放電：鋰離子遷移', e: 'Discharge — the Li-ion Shuttle', s: '放電', micro: true, mode: 'dis', html: () => `
    <p>放電時，鋰原子在負極石墨層間失去電子，成為鋰離子（Li⁺）。離子穿過電解液與隔離膜到正極，嵌入氧化物的層間；電子不能穿過隔離膜，只能經外部電路流到正極，途中推動馬達。這種鋰在兩極之間來回嵌入、脫出的設計，稱為「搖椅式電池」（rocking-chair battery）。</p>
    <div class="legend-row"><span style="--c:${COL.li}">鋰離子 Li⁺</span><span style="--c:${COL.e}">電子 e⁻</span><span style="--c:${COL.graphite}">石墨（負極）</span><span style="--c:#3b5bdb">氧化物（正極）</span></div>
    <div class="ctl-row"><button type="button" class="tool-btn" id="b-pause" aria-pressed="${bs.paused}">${bs.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="b-refill">重新充滿</button></div>
    ${ctl('b-C', '放電電流（C 率）', 0.2, 10, 0.1)}
    ${fx('負極：LiC₆ → C₆ + Li⁺ + e⁻', 'c-an')}
    ${fx('正極：Li<sub>1−x</sub>MO₂ + x Li⁺ + x e⁻ → LiMO₂', 'c-ca')}
    ${gloss([['M', '過渡金屬（transition metal）：NMC 為鎳、錳、鈷。'], ['嵌入', '嵌入（intercalation）：鋰離子插入宿主材料的層間，晶體結構大致不變，因此可反覆充放。'], ['SOC', '荷電狀態（state of charge，%）：剩餘電量占滿電的比例，等於仍在負極的鋰所占比例。']])}
    ${res([['r-soc', 'SOC（剩餘電量）', '負極中的鋰 ÷ 全部鋰（動畫 24 顆）'], ['r-v', '端電壓', 'V = OCV(SOC) − I·R'], ['r-i', '電流', `${T('b-C', 'C 率', '調整電流')} × Q`], ['r-tleft', '剩餘時間', 'SOC × Q ÷ I']])}
    <ul class="simple small"><li>負極表面的灰色薄層是固體電解質界面膜（solid electrolyte interphase, SEI）：首次充電時電解液分解形成，讓離子通過但阻擋電解液繼續反應。</li><li>動畫速度已大幅放慢；外部導線中電子的實際漂移速度很慢，傳遞的是電場。</li><li>電流方向的慣例與電子相反：放電時電流由正極經外部電路流向負極。</li></ul>` },
  { t: '充電與 CC-CV', e: 'Charging & CC-CV', s: '充電', micro: true, mode: 'ch', html: () => `
    <p>充電器施加比電池更高的電壓，把電子從正極推回負極，鋰離子隨之回到石墨層間。鋰電池以定電流－定電壓（constant current–constant voltage, CC-CV）充電：先以固定電流充到 4.2 V，再維持 4.2 V，電流逐漸下降，降到約 0.05C 時結束。</p>
    ${ctl('b-Cch', '充電電流（C 率）', 0.2, 3, 0.1)}
    <canvas id="cv-cccv" class="anim" style="height:170px" aria-label="CC-CV 充電曲線"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">電壓</span><span style="--c:#3b8fd6">電流</span></div>
    ${fx(`CC：I = ${T('b-Cch', 'C 率', '調整充電電流')} × Q；CV：I = (4.2 − OCV) ÷ R<sub>eq</sub>`, 'c-cc')}
    ${gloss([['R<sub>eq</sub>', `等效阻抗（equivalent resistance，Ω）：含歐姆內阻與極化，${CELL.Rch * 1000} mΩ（估計值）。`], ['OCV', '開路電壓（open-circuit voltage，V）：無電流時的電壓，隨 SOC 變化。']])}
    ${res([['r-tcc', 'CC 階段', '充到 4.2 V 的時間'], ['r-ttot', '充滿總時間', 'CC + CV，電流降到 0.05C'], ['r-scc', 'CC 結束時 SOC', 'CV 開始時已充入的比例'], ['r-ich', '充電電流', 'C 率 × Q']])}
    <ul class="simple small"><li>充電電流越大，CC 階段越短，但壓降越大、越早進入 CV，總時間縮短有限。</li><li>大電流或低溫充電時，鋰離子來不及嵌入石墨，可能在表面析出金屬鋰（lithium plating），形成枝晶（dendrite）刺穿隔離膜而短路。</li><li>同容量 21700 電芯的標準充電電流多為 0.5C（約 2 A），請以原廠充電規格為準（估計值）。</li></ul>` },
  { t: '開路電壓與放電曲線', e: 'OCV & Discharge Curve', s: '放電曲線', micro: true, mode: 'dis', html: () => `
    <p>電池的電壓不是固定值：開路電壓隨 SOC 下降，放電時再扣掉內阻壓降。電流越大，曲線整體越低，越早碰到截止電壓，可用容量也就越少。</p>
    ${ctl('b-C2', '放電電流（C 率）', 0.2, 10, 0.1)}
    <canvas id="cv-dis" class="anim" style="height:180px" aria-label="放電曲線"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">開路電壓 OCV</span><span style="--c:#d9480f">此電流的端電壓</span><span style="--c:#ff7a1a">目前狀態</span></div>
    ${fx(`V = OCV(SOC) − ${T('b-C2', 'I', '調整電流')} · R<sub>cell</sub>`, 'c-vdis')}
    ${gloss([['R<sub>cell</sub>', `單芯直流內阻（DC internal resistance，Ω）：${CELL.R * 1000} mΩ（估計值，21700 高放電電芯實測約此值）。`], ['V<sub>cut</sub>', '放電截止電壓（cut-off voltage，V）：本頁取 3.0 V；再低會損傷電芯。']])}
    ${res([['r-vnow', '目前端電壓（單芯）', 'OCV − I·R'], ['r-sag', '壓降', 'I · R'], ['r-usable', '可用容量', '端電壓降到 3.0 V 時已放出的比例'], ['r-vpk', '電池組電壓', '6 × 單芯']])}
    <ul class="simple small"><li>曲線兩端陡、中段平：快沒電時電壓會快速下滑，因此飛控以電壓設定低電量警告與返航。</li><li>本模型只考慮歐姆內阻，未計極化與溫度；實際大電流下的可用容量更低（估計值）。</li></ul>` },
  { t: '內阻、壓降與發熱', e: 'Internal Resistance, Sag & Heat', s: '內阻', html: () => `
    <p>電流流過電芯內阻時，端電壓立即下降（電壓壓降，voltage sag），損失的能量變成熱。內阻與電流平方成正比的發熱，限制了電池能連續輸出的電流。</p>
    ${ctl('b-I', '電池組電流', 0, 220, 1)}
    <canvas id="cv-sag" class="anim" style="height:160px" aria-label="壓降與發熱"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">電池組端電壓</span><span style="--c:#3b8fd6">發熱</span><span class="dash" style="--c:#9aa6b4">懸停／滿油門</span></div>
    ${fx(`V = S · (OCV − ${T('b-I', 'I', '調整電流')} · R<sub>cell</sub>)`, 'c-sag')}
    ${fx('P<sub>熱</sub> = I² · S · R<sub>cell</sub>', 'c-heat')}
    ${res([['r-vs', '端電壓（SOC 50%）', 'S · (OCV − I·R)'], ['r-ps', '發熱', 'I² · S · R'], ['r-crate', 'C 率', 'I ÷ Q'], ['r-lim', '電芯額定', `最大 ${CELL.Imax} A（原廠標示，10C）`], ['r-hov', '懸停時', '電流與壓降'], ['r-full', '滿油門電流', '計入壓降後的平衡點']])}
    <ul class="simple small"><li>若電壓不下降，滿油門需要約 195 A；實際上電流一大，內阻壓降就讓端電壓掉到約 13 V，馬達轉速與電流都隨之降低，平衡在約 86 A，仍是原廠標示最大電流 40 A 的兩倍多，所以滿油門只能短暫使用。全站的滿油門推力與推重比都已計入這個壓降。</li><li>內阻隨溫度降低而升高、隨老化而增加；冬天飛行時壓降明顯較大。</li><li>電芯內阻與實測值有差異，此處為估計值。</li></ul>` },
  { t: '鋰電池的種類', e: 'Li-ion Chemistries', s: '種類', micro: true, mode: 'dis', html: () => `
    <p>「鋰離子電池」是一個家族：負極多為石墨，正極材料決定了電壓、能量密度、壽命與安全性。右邊的微觀結構會隨選擇切換：層狀氧化物讓鋰在二維平面移動，橄欖石只有一維通道，尖晶石則是三維網路。</p>
    ${seg('b-chem', Object.keys(CHEM).map(k => [k, k]), bs.chem)}
    <div class="chem-card" id="chem-card"></div>
    <canvas id="cv-chem" class="anim" style="height:170px" aria-label="各種類開路電壓"></canvas>
    <table class="steps chem-t"><tr><th></th><th>標稱電壓</th><th>能量密度（Wh/kg）</th><th>循環壽命</th></tr>
      ${Object.entries(CHEM).map(([k, c]) => `<tr data-k="${k}"><td><b>${k}</b></td><td>${c.nom} V</td><td>${c.wh}</td><td>${c.cyc}</td></tr>`).join('')}</table>
    <ul class="simple small"><li>數值為典型範圍，取自 Battery University BU-216；同類電池依廠牌與用途差異很大。</li><li>曲線形狀為典型示意（估計值），端點為各類的充飽與放電截止電壓。</li><li>本機 21700 電芯推測屬 NMC 類：高放電倍率的 21700 多為此類，但原廠未公開電芯型號。</li></ul>` },
  { t: '外形與其他電池', e: 'Form Factors & Other Batteries', s: '外形', form: true, html: () => `
    <p>同樣的化學系統可以做成不同外形。無人機常說的「鋰聚合物電池」（lithium polymer, LiPo）其實仍是鋰離子電池，只是用凝膠狀電解質與鋁塑膜軟包封裝，重量輕、能做成扁平形狀、可輸出大電流，但較不耐撞擊與鼓脹。</p>
    <table class="steps"><tr><th>外形</th><th>外殼</th><th>特點</th><th>常見用途</th></tr>
      <tr><td>圓柱（18650／21700）</td><td>鋼殼</td><td>結構強、散熱均勻、易量產；組合時有空隙</td><td>長航時無人機、電動工具、電動車</td></tr>
      <tr><td>軟包（LiPo）</td><td>鋁塑膜</td><td>輕、形狀自由、放電倍率高；易鼓脹</td><td>FPV、空拍機、手機</td></tr>
      <tr><td>方形</td><td>鋁殼</td><td>空間利用率高、單顆容量大</td><td>電動車、儲能</td></tr></table>
    <h3 class="refs-h">其他電池原理</h3>
    <table class="steps"><tr><th>種類</th><th>單芯電壓</th><th>原理</th><th>能量密度</th></tr>
      <tr><td>鉛酸（lead-acid）</td><td>2.0 V</td><td>鉛與二氧化鉛在硫酸中反應生成硫酸鉛</td><td>30–50 Wh/kg</td></tr>
      <tr><td>鎳氫（NiMH）</td><td>1.2 V</td><td>氫以儲氫合金形式在負極與氫氧化鎳正極間轉移</td><td>60–120 Wh/kg</td></tr>
      <tr><td>固態（solid-state）</td><td>依材料</td><td>以固態電解質取代液態電解液，可搭配鋰金屬負極</td><td>發展中</td></tr></table>
    <ul class="simple small"><li>鋰電池過充、過放、短路或受損時，可能發生熱失控（thermal runaway）：內部反應放熱→溫度升高→反應更快，最後起火。電池管理系統（battery management system, BMS）監測每顆電芯的電壓與溫度，必要時切斷電路。</li><li>保存時充到約 3.8 V／芯（儲存電壓）最不易老化；飛行後勿立即充電，應待冷卻。</li><li>其他電池的數值為典型範圍（估計值）。</li></ul>
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [-3.6, 0, 0], d: [0.4, 0.55, 0.75], r: 1.25 },
  { t: [0, 0.03, 0], d: [0.35, 0.3, 0.9], r: 1.05 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [-3.6, 0, 0], d: [0.4, 0.55, 0.75], r: 1.25 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [1.1, 0, 0], d: [0.15, 0.35, 0.92], r: 1.65 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[bs.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, k: 0 };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['21700 電芯 ×6（串聯）', [-3.6, 0.5, -0.22]], ['平衡線', [-2.65, 0.32, 0]], ['放電線 + / −', [-4.6, 0.42, 0]]],
  () => [['正極端子', [0, HC / 2 + 0.14, 0]], ['鋼殼', [0.25, 0.35, 0.25]], ['負極（石墨）', [-0.22, 0.1, 0.12]], ['隔離膜', [-0.16, -0.18, 0.08]], ['正極（氧化物）', [-0.12, -0.35, 0.05]], ['中心軸', [0, -0.55, 0]]],
  () => microLabels(), () => microLabels(), () => microLabels(),
  () => [['電池組（內阻 = 6 × 單芯）', [-3.6, 0.5, -0.22]]],
  () => microLabels(),
  () => [['圓柱 21700', [0, HC / 2 + 0.2, 0]], ['軟包 LiPo', [1.15, 0.62, 0]], ['方形', [2.15, 0.62, 0]]],
];
function microLabels() {
  const ch = CHEM[bs.chem], P = (x, y) => [MX + x, y, 0.32];
  return [['負極 ' + (ch.an === 'spinel' ? '鈦酸鋰' : '石墨'), P(-0.65, -0.95)], ['隔離膜', P(0, -0.95)], ['正極 ' + ch.f.replace('（負極）', '').split(' ')[0], P(0.65, -0.95)],
    ['銅箔', P(-1.07, 0.98)], ['鋁箔', P(1.07, 0.98)], [bs.mode === 'dis' ? '負載（馬達）' : '充電器', P(0, 1.55)],
    [bs.mode === 'dis' ? 'e⁻ →' : '← e⁻', P(-0.6, 1.45), 'acc'], [bs.mode === 'dis' ? 'Li⁺ →' : '← Li⁺', P(0, 0.88), 'v']];
}

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[bs.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">5 · 電池原理</div><h2>鋰電池</h2><p class="sub">${PB.chem} · ${PB.cells}S1P · ${fmt(PB.mah)} mAh</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === bs.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${bs.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="b-prev" ${bs.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="b-fwd">${bs.step < n - 1 ? `下一步：${STEPS[bs.step + 1].t} →` : '下一節：6 分電板原理 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'battery', bs.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('b-prev').addEventListener('click', () => go(bs.step - 1));
  q('b-fwd').addEventListener('click', () => bs.step < n - 1 ? go(bs.step + 1) : window.LINK && window.LINK.go('pm', { step: 0 }));
  bind([['b-C', 'C'], ['b-C2', 'C'], ['b-Cch', 'Cch'], ['b-I', 'I']], bs, update);
  segBind('b-chem', bs, 'chem', () => { rebuild(); update(); }, false);
  const pb = q('b-pause'); if (pb) pb.addEventListener('click', e => { bs.paused = !bs.paused; e.currentTarget.setAttribute('aria-pressed', bs.paused); e.currentTarget.textContent = bs.paused ? '播放' : '暫停'; });
  const rf = q('b-refill'); if (rf) rf.addEventListener('click', () => { bs.soc = 1; bs.mode = 'dis'; placeIons(); clearElecs(); update(); });
  bindTerms(); info.scrollTop = 0; update();
}
function clearElecs() { elecs.forEach(e => micro.remove(e.m)); elecs.length = 0; }
function go(k) {
  bs.step = Math.max(0, Math.min(STEPS.length - 1, k)); const S = STEPS[bs.step];
  if (S.mode) { bs.mode = S.mode; if (S.mode === 'ch' && bs.soc > 0.6) { bs.soc = 0.15; placeIons(); clearElecs(); } if (S.mode === 'dis' && bs.soc < 0.3) { bs.soc = 1; placeIons(); clearElecs(); } }
  if (bs.step === 5) { const o = packOps(); if (o.Ih) bs.I = Math.round(o.Ih); }
  render(); goShot();
}
const back = () => window.LINK && window.LINK.go('drone', { open: 'battery:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

function update() {
  const o = packOps(), Q = o.Q;
  put('r-vfull', fmt(o.S * 4.2, 1) + ' V'); put('r-vnom', fmt(o.Vn, 1) + ' V'); put('r-e', fmt(o.Vn * Q, 1) + ' Wh');
  put('c-pack', `= ${o.S} × 3.7 = <b>${fmt(o.Vn, 1)} V</b>；${fmt(o.Vn, 1)} × ${fmt(Q, 1)} = <b>${fmt(o.Vn * Q, 1)} Wh</b>`);
  put('r-ch', o.Ih ? `${fmt(o.Ih, 1)} A（含航電 ${fmt(o.Itot || o.Ih, 1)} A）` : '開啟無人機頁後帶入'); put('r-chc', o.Ih ? fmt(o.Ih / Q, 1) + 'C' : '—');
  put('r-cf', o.If ? `${fmt(o.If)} A（${fmt(o.If / Q)}C）` : '—', o.If > CELL.Imax);
  put('r-dim', '21 × 70 mm'); put('r-cap1', fmt(Q, 1) + ' Ah'); put('r-wh1', fmt(3.7 * Q, 1) + ' Wh');
  // 放電動畫讀值
  const ch = bs.chem, I = bs.C * Q, ocv = ocvOf(ch, bs.soc), V = bs.mode === 'dis' ? ocv - I * CELL.R : ocv + bs.Cch * Q * CELL.Rch;
  put('o-b-C', fmt(bs.C, 1) + 'C · ' + fmt(I, 1) + ' A'); put('o-b-C2', fmt(bs.C, 1) + 'C · ' + fmt(I, 1) + ' A');
  put('r-soc', Math.round(bs.soc * 100) + '%'); put('r-v', fmt(V, 2) + ' V'); put('r-i', fmt(I, 1) + ' A'); put('r-tleft', bs.soc > 0 ? fmt(bs.soc * Q / I * 60, 1) + ' 分鐘' : '—');
  put('c-an', bs.mode === 'dis' ? '鋰離子由負極脫出（deintercalation）' : '充電時反應反向');
  put('c-ca', `本例 M = Ni、Mn、Co；OCV ${fmt(ocv, 2)} V − ${fmt(I, 1)} A × ${CELL.R * 1000} mΩ = <b>${fmt(ocv - I * CELL.R, 2)} V</b>`);
  // CC-CV
  put('o-b-Cch', fmt(bs.Cch, 1) + 'C · ' + fmt(bs.Cch * Q, 1) + ' A');
  const cv1 = q('cv-cccv');
  if (cv1) { const d = ccCv(bs.Cch, ch), iCV = d.findIndex(r => r[2] < bs.Cch * Q * 0.999), tEnd = d[d.length - 1][0];
    put('r-tcc', iCV > 0 ? fmt(d[iCV][0]) + ' 分鐘' : '—'); put('r-ttot', fmt(tEnd) + ' 分鐘'); put('r-scc', iCV > 0 ? Math.round(d[iCV][3] * 100) + '%' : '—'); put('r-ich', fmt(bs.Cch * Q, 1) + ' A');
    put('c-cc', `CC：${fmt(bs.Cch, 1)} × ${fmt(Q, 1)} = <b>${fmt(bs.Cch * Q, 1)} A</b>，約 ${iCV > 0 ? fmt(d[iCV][0]) : '—'} 分鐘後轉為 CV`);
    if (cv1.offsetParent) { const vmax = CHEM[ch].ocv[10], vmin = CHEM[ch].ocv[0];
      plot(cv1, [{ pts: d.map(r => [r[0], r[1]]), c: '#d9480f' }, { pts: d.map(r => [r[0], r[2]]), c: '#3b8fd6', ax2: true }],
        { x0: 0, x1: Math.max(30, tEnd), y0: vmin, y1: vmax + 0.05, y2: [0, Math.max(1, bs.Cch * Q * 1.1)], fy: v => v.toFixed(1) + ' V', fy2: v => v.toFixed(0) + ' A', xl: `時間 0 – ${fmt(Math.max(30, tEnd))} 分鐘（單芯）`, L: 40, R: 30 }); } }
  // 放電曲線
  const cv2 = q('cv-dis');
  if (cv2) { const Vc = ch === 'LTO' ? 1.8 : ch === 'LFP' ? 2.5 : 3.0, ocvP = [], vP = []; let usable = 1;
    for (let k = 0; k <= 100; k++) { const used = k / 100, s = 1 - used, oc = ocvOf(ch, s), vv = oc - I * CELL.R; ocvP.push([used * 100, oc]); vP.push([used * 100, vv]); if (vv < Vc && usable === 1) usable = used; }
    const vnow = ocv - I * CELL.R;
    put('r-vnow', fmt(vnow, 2) + ' V', vnow < Vc); put('r-sag', fmt(I * CELL.R * 1000) + ' mV'); put('r-usable', Math.round(usable * 100) + '%'); put('r-vpk', fmt(6 * vnow, 1) + ' V');
    put('c-vdis', `= ${fmt(ocv, 2)} − ${fmt(I, 1)} × ${CELL.R} = <b>${fmt(vnow, 2)} V</b>`);
    if (cv2.offsetParent) plot(cv2, [{ pts: ocvP, c: '#9aa6b4', dash: [4, 3] }, { pts: vP, c: '#d9480f' }, { pts: [[0, Vc], [100, Vc]], c: '#e5484d', w: 1, dash: [2, 3] }, { dot: [(1 - bs.soc) * 100, vnow], c: '#ff7a1a' }],
      { x0: 0, x1: 100, y0: Math.min(Vc, CHEM[ch].ocv[0]) - 0.1, y1: CHEM[ch].ocv[10] + 0.05, fy: v => v.toFixed(1) + ' V', xl: '已放出容量 0 – 100%（紅虛線：截止電壓）' }); }
  // 內阻與發熱
  if (q('cv-sag')) { const R = o.R, oc50 = ocvOf('NMC', 0.5), Vs = o.S * (oc50 - bs.I * CELL.R), Ps = bs.I * bs.I * R;
    put('o-b-I', fmt(bs.I) + ' A'); put('r-vs', fmt(Vs, 1) + ' V'); put('r-ps', fmt(Ps) + ' W', Ps > 100); put('r-crate', fmt(bs.I / Q, 1) + 'C', bs.I > CELL.Imax); put('r-lim', CELL.Imax + ' A');
    put('c-sag', `= 6 × (${fmt(oc50, 2)} − ${fmt(bs.I)} × ${CELL.R}) = <b>${fmt(Vs, 1)} V</b>`); put('c-heat', `= ${fmt(bs.I)}² × 6 × ${CELL.R} = <b>${fmt(Ps)} W</b>`);
    if (o.Ih) { put('r-hov', `${fmt(o.Ih, 1)} A → 壓降 ${fmt(o.Ih * R, 1)} V`); put('r-full', `${fmt(o.If)} A，端電壓 ${fmt(o.Vtf, 1)} V（不計壓降時 ${fmt(o.IfIdeal)} A）`, o.If > CELL.Imax); }
    else { put('r-hov', '開啟無人機頁後帶入'); put('r-full', '—'); }
    const cv3 = q('cv-sag'); if (cv3.offsetParent) { const vp = [], hp = []; for (let i = 0; i <= 220; i += 4) { vp.push([i, o.S * (oc50 - i * CELL.R)]); hp.push([i, i * i * R]); }
      const S2 = [{ pts: vp, c: '#d9480f' }, { pts: hp, c: '#3b8fd6', ax2: true }, { pts: [[CELL.Imax, 14], [CELL.Imax, 23]], c: '#e5484d', w: 1, dash: [2, 3] }, { label: [CELL.Imax, 14.4, `額定 ${CELL.Imax} A`], c: '#e5484d' }, { pts: [[bs.I, 14], [bs.I, 23]], c: '#ff7a1a', w: 1.5 }, { dot: [bs.I, Math.max(14, Vs)], c: '#ff7a1a' }, { dot: [bs.I, Ps], c: '#3b8fd6', ax2: true }];   // 12/11：目前電流的直線＋兩個點（端電壓、發熱），電壓掉出圖外時點停在底線
      if (o.Ih) S2.push({ pts: [[o.Ih, 14], [o.Ih, 23]], c: '#9aa6b4', w: 1, dash: [4, 3] });
      if (o.If && o.If <= 220) S2.push({ pts: [[o.If, 14], [o.If, 23]], c: '#9aa6b4', w: 1, dash: [4, 3] });
      plot(cv3, S2, { x0: 0, x1: 220, y0: 14, y1: 23, y2: [0, 220 * 220 * R], fy: v => v + ' V', fy2: v => fmt(v) + ' W', xl: '電池組電流 0 – 220 A（SOC 50%）', L: 34, R: 42 }); } }
  // 種類
  if (q('chem-card')) { const c = CHEM[ch];
    put('chem-card', `<b>${c.n}</b>　<span class="small">${c.f}</span><br><span class="small">結構：${{ layered: '層狀（二維擴散）', olivine: '橄欖石（一維通道）' }[c.ca]}${c.an === 'spinel' ? '；負極為尖晶石鈦酸鋰（三維），不形成 SEI、不易析鋰' : '；負極為石墨'}　·　用途：${c.use}</span>`);
    info.querySelectorAll('.chem-t tr[data-k]').forEach(r => r.classList.toggle('on', r.dataset.k === ch));
    const cv4 = q('cv-chem'); if (cv4.offsetParent) plot(cv4, Object.entries(CHEM).map(([k, c]) => ({ pts: c.ocv.map((v, i) => [100 - i * 10, v]), c: c.col, w: k === ch ? 3 : 1.2, dash: k === ch ? [] : [3, 3] }))
      .concat(Object.entries(CHEM).map(([k, c]) => ({ label: [2, c.ocv[8], k], c: c.col }))),
      { x0: 0, x1: 100, y0: 1.6, y1: 4.3, fy: v => v.toFixed(1) + ' V', xl: '已放出容量 0 – 100%（開路電壓，典型示意）' }); }
}

// ---------- 每格動畫 ----------
let spawnAcc = 0, uiT = 0;
function tick(dt) {
  const S = STEPS[bs.step], slow = reduceMotion ? 0.3 : 1;
  const showMicro = !!S.micro;
  load.visible = bs.mode === 'dis'; charger.visible = bs.mode === 'ch';
  pouch.visible = prism.visible = !!S.form;
  // 只畫目前看的那一組（鏡頭移動中則全部顯示），減少繪製量
  const st = bs.step, all = !!tween;
  pack.visible = all || st === 0 || st === 5; cell.visible = all || st === 1 || st === 7; micro.visible = all || showMicro;
  if (load.visible && !bs.paused && showMicro) loadProp.rotation.y += dt * 4 * bs.C * slow;
  // 鋰離子遷移：速率 ∝ 電流
  if (showMicro && !bs.paused) {
    const rate = (bs.mode === 'dis' ? bs.C : bs.Cch) * 0.9 * slow;
    spawnAcc += dt * rate;
    while (spawnAcc > 1) { spawnAcc -= 1; launch(bs.mode === 'dis' ? 'an' : 'ca', bs.mode === 'dis' ? 'ca' : 'an'); }
  }
  ions.forEach(o => { if (!o.fly) return; o.fly.t += dt * 0.55 * slow * (bs.paused ? 0 : 1);
    const t = Math.min(1, o.fly.t), x = o.fly.curve.getPointAt(t); o.m.position.copy(x);
    if (Math.abs(x.x) < 0.06) o.m.position.y += Math.sin(o.fly.t * 30) * 0.004;   // 穿過隔離膜孔隙
    if (t >= 1) { o.side = o.fly.to; o.site = o.fly.site; o.m.position.copy((o.side === 'an' ? anSites : caSites)[o.site]); o.fly = null; } });
  for (let i = elecs.length - 1; i >= 0; i--) { const e = elecs[i]; if (!bs.paused) e.t += e.dir * dt * 0.7 * slow;
    if (e.t > 1 || e.t < 0) { micro.remove(e.m); elecs.splice(i, 1); continue; } e.m.position.copy(wireCurve.getPointAt(e.t)); }
  const nA = ions.filter(o => o.side === 'an' && !o.fly).length + ions.filter(o => o.fly && o.fly.to === 'an').length * 0.5 + ions.filter(o => o.fly && o.fly.to === 'ca').length * 0.5;
  bs.soc = nA / NION;
  // 放完／充滿：自動切換方向，動畫持續循環
  if (showMicro && !bs.paused && !ions.some(o => o.fly)) {
    if (bs.mode === 'dis' && bs.soc <= 0.001 && S.mode === 'dis') { bs.soc = 1; placeIons(); }
    if (bs.mode === 'ch' && bs.soc >= 0.999) { bs.soc = 0.15; placeIons(); }
  }
  if ((uiT += dt) > 0.15) { uiT = 0; if (showMicro) update(); }
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('battery'); if (p) { bs.ctx = p; if (p.step != null) { bs.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); } }
  render(); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
rebuild(); render(); goShot(true); takeLink();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[bs.step]());
});
