// 原理圖鑑｜無人機 5 電池原理
// 同一個 3D 場景，換步驟只移動鏡頭、開關圖層：
//   左：6S1P 軟包電池組（外皮剪開一半）→ 一片軟包電芯攤開的疊層 → 三種外形（圓柱剖面、軟包、方形）→ 右：電極微觀（石墨｜隔離膜｜正極層狀氧化物）
//   微觀區的鋰離子在兩極之間來回遷移，外部電路的電子同步流動；正、負極結構依電池種類切換。
import * as THREE from 'three';
import { droneKit } from './drone-kit.js?v=1500';
import { batteryHand } from './battery-hand.js?v=1500';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1500';
import * as G from './part-geo.js?v=1500';
import { pt as P } from './explain.js?v=1500';
import { step3, guide, live, refs, list, legend, chart, dress } from './p2-step.js?v=1500';

const $ = id => document.getElementById(id);
const canvas = $('bcanvas'), stage = canvas.parentElement, info = $('binfo');
const active = () => document.body.dataset.view === 'battery';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

// ---------- 規格與資料 ----------
// 本機：LiPo 6S1P 3300 mAh（規格在 js/data/parts.js，與無人機頁同步）。
const PB = Object.assign({ cells: 6, chem: 'LiPo', mah: 3300 }, (window.PARTS && window.PARTS.battery) || {});
const CELL = { R: PB.Rcell || 0.006, Rch: 0.03, Imax: PB.Icont || 99 };   // Ω、充電等效阻抗（含極化，估計值）、連續放電上限 A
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
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 14;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const kit = droneKit(renderer, scene, { r: 1.3 }), { toon, M, outlineMat, tint, plastic, lamp } = kit;   // 材質、描邊、燈光和其他無人機元件頁同一套
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const COL = { can: '#c3cad3', wrap: '#2f6fbf', cap: '#e5e8ec', cu: '#d9894a', al: '#c9d1da', graphite: '#495057', sep: '#f1f3f5', li: '#7048e8', e: '#fab005', nickel: '#9aa6b4' };

// ---------- A. 6S1P 軟包電池組（x = −3.6）：和無人機上那一包同樣大小（135 × 44 × 44 mm，1 單位 = 100 mm），外皮剪開一半 ----------
const PX = -3.6, pack = new THREE.Group(); pack.position.set(PX, 0, 0); scene.add(pack);
const flat = (w, d, r, y0, y1, o) => G.slab(G.rect(w, d, r), y0, y1, { b: Math.min(0.012, (y1 - y0) * 0.3), ...o }).rotateX(-Math.PI / 2);   // 平放的薄片（x 長、z 寬）
const addP = (g, geo, col, line = true) => { const m = M(Array.isArray(geo) ? G.merge(geo) : geo, col, line); g.add(m); return m; };
const FP = {};   // 說明欄要指給人看的零件
const cells = [], skins = [], leads = [];   // 每一片電芯、外皮、兩條主電源線（battery-hand.js 會動它們）
const TC = 0.069, yOf = k => (k - 2.5) * (TC + 0.004), XE = 0.655;   // 一片電芯厚 6.9 mm；XE = 極耳那一端
{
  const seal = [], tabA = [], tabC = [], link = [];
  for (let k = 0; k < 6; k++) { const y = yOf(k), s = k % 2 ? 1 : -1;
    const cm = addP(pack, flat(1.27, 0.42, 0.03, -TC / 2, TC / 2, { b: 0.016, seg: 2 }), '#bcc5cf'); cm.position.y = y; cells.push(cm); seal.push(G.at(flat(0.05, 0.4, 0.008, -0.004, 0.004), XE, y, 0));
    tabA.push(G.at(flat(0.09, 0.09, 0.006, -0.004, 0.004), XE + 0.06, y, s * 0.1)); tabC.push(G.at(flat(0.09, 0.09, 0.006, -0.004, 0.004), XE + 0.06, y, -s * 0.1));
    if (k < 5) link.push(G.at(G.block(0.016, TC + 0.02, 0.1, 0.004, 0.003), XE + 0.108, (y + yOf(k + 1)) / 2, -s * 0.1)); }
  addP(pack, seal, '#b9c1ca', false); FP.tabs = [addP(pack, tabA, COL.al), addP(pack, tabC, COL.cu), addP(pack, link, COL.nickel)];
  // 外皮：收縮膜，靠極耳的這一半剪掉，斜斜一刀看得到裡面六片
  const H = TC * 6 + 0.02, skin = (x0, x1, t) => G.slab(G.rect(0.43 + t, H + 0.02 + t, 0.05), x0, x1, { b: 0.004, holes: [G.rect(0.43 + t - 0.016, H + 0.004 + t, 0.045)] }).rotateY(Math.PI / 2);
  skins.push(addP(pack, [skin(-0.66, 0.02, 0), G.at(G.block(0.012, H + 0.02, 0.43, 0.03, 0.004), -0.662, 0, 0)], '#2b3340'), addP(pack, skin(-0.06, 0.0, 0.006), '#e0641f', false), addP(pack, [skin(-0.09, -0.075, 0.006), skin(0.006, 0.014, 0.006)], '#f1f3f5', false));
  const lead = p => { leads.push(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)))); return p; };
  // 主電源線（紅：最上面那片的正極、黑：最下面那片的負極）與 XT60
  const xt = G.poly([[-0.04, -0.08], [0.04, -0.08], [0.04, 0.05], [0.016, 0.08], [-0.016, 0.08], [-0.04, 0.05]], 0.008), xg = [G.slab(xt, 0, 0.16, { b: 0.006 }).rotateY(Math.PI / 2)];
  FP.xt = [addP(pack, G.at(G.merge(xg), 1.36, 0.0, -0.18), '#f0b71e')]; addP(pack, [0.04, -0.04].map(d => G.at(G.rod(0.027, 1.29, 1.37, 0.004, { n: 18 }), 0, d, -0.18)), '#24262a');
  FP.red = addP(pack, G.tubeAlong(lead([[XE + 0.1, yOf(5), 0.1], [0.9, yOf(5) + 0.02, 0.08], [1.08, 0.12, -0.08], [1.2, 0.05, -0.17], [1.32, 0.04, -0.18]]), 0.021, 40, 12), '#d6322a');
  FP.blk = addP(pack, G.tubeAlong(lead([[XE + 0.1, yOf(0), 0.1], [0.92, yOf(0) - 0.01, 0.08], [1.08, -0.13, -0.06], [1.2, -0.05, -0.17], [1.32, -0.04, -0.18]]), 0.021, 40, 12), '#24262a');
}
const balance = new THREE.Group(); pack.add(balance);   // 平衡線：六片的七個接點各拉一條細線到白色插頭
{ const B = [], R = []; for (let k = 0; k < 7; k++) { const y = (yOf(k - 0.5)), s = k % 2 ? 1 : -1, z1 = 0.24 + k * 0.025;
    (k === 6 ? R : B).push(G.tubeAlong([[XE + 0.11, Math.max(yOf(0), Math.min(yOf(5), y)), k === 0 || k === 6 ? 0.12 : s * 0.12], [0.86, y * 0.8 + 0.04, 0.16 + k * 0.012], [1.0, 0.13, z1], [1.16, 0.1, z1]], 0.0075, 30, 8)); }
  addP(balance, B, '#24262a', false); addP(balance, R, '#d6322a', false); addP(balance, G.at(G.block(0.1, 0.06, 0.2, 0.01, 0.006), 1.2, 0.1, 0.315), '#ece3cd'); }

// ---------- A2. 一片軟包電芯攤開（x = −1.7）：每一層往後退一點，看得到疊了什麼；厚度放大 ----------
const LX = -1.75, layers = new THREE.Group(); layers.position.set(LX, 0, 0); scene.add(layers);
const LY = { y: [], x: [] }, LAY = [];   // LAY：由下往上每一層自己一組，可以壓緊、可以抽掉隔離膜
{ const D = 0.62, X0 = -0.62, Lmax = 1.16, sheet = (y, L, t, w = D, x0 = X0) => G.at(flat(L, w, 0.025, -t / 2, t / 2), x0 + L / 2, y, 0), tab = z => G.at(flat(0.2, 0.12, 0.012, -0.006, 0.006), X0 - 0.08, 0, z);
  const add = (kind, y, ...P) => { const g = new THREE.Group(); g.position.y = y; layers.add(g); LAY.push({ kind, y, g, cs: P.map(p => p[1]), ms: P.map(([q, c]) => addP(g, q, c)) }); };
  add('bag', -0.29, [G.at(flat(Lmax + 0.12, D + 0.12, 0.04, -0.012, 0.012), X0 + Lmax / 2, 0, 0), '#aab4bf']); let y = -0.22;
  for (let k = 0; k < 3; k++) { const L = Lmax - k * 0.3, coat = d => [sheet(0.016, L - d, 0.02, D - 0.02), sheet(-0.016, L - d, 0.02, D - 0.02)];
    add('neg', y, [[sheet(0, L, 0.012), tab(0.17)], COL.cu], [coat(0.05), COL.graphite]); LY.x.push(X0 + L); LY.y.push(y); y += 0.075;
    add('sep', y, [sheet(0, L - 0.075, 0.008, D + 0.03), '#fbfcfd']); LY.y.push(y); y += 0.075;
    add('pos', y, [[sheet(0, L - 0.15, 0.012), tab(-0.17)], COL.al], [coat(0.2), '#3b5bdb']); LY.y.push(y); y += 0.075;
    if (k < 2) { add('sep', y, [sheet(0, L - 0.225, 0.008, D + 0.03), '#fbfcfd']); y += 0.075; } }
  LY.top = y; }

// ---------- B. 21700 圓柱電芯剖面（原點，只在比較外形那一步出現） ----------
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
// 抽得出來的極片：從剖口往左拉，看得到它是一條長帶（負極、隔離膜、正極、隔離膜）
const strip = new THREE.Group(); cell.add(strip);
const stripM = [[COL.graphite, 0], [COL.sep, 0.012], ['#3b5bdb', 0.024], [COL.sep, 0.036]].map(([c, dz], j) => { const m = M(G.block(1, HC - 0.16 - j * 0.02, 0.009, 0.004, 0.002).translate(-0.5, 0, 0), c); m.position.z = 0.315 - dz; strip.add(m); return m; });
const unroll = d => stripM.forEach((m, j) => { m.scale.x = Math.max(0.02, 0.24 + d - j * 0.06); m.position.x = 0.02; });
// 其他外形（第 8 步）：軟包（鋰聚合物）與方形
const pouch = new THREE.Group(); pouch.position.set(1.15, -0.05, 0); pouch.visible = false; scene.add(pouch);
addP(pouch, G.block(0.6, 0.96, 0.14, 0.05, 0.05), '#bcc5cf'); addP(pouch, [G.at(G.block(0.66, 0.1, 0.012, 0.02, 0.003), 0, 0.51, 0)], '#b9c1ca');
for (const [x, c] of [[-0.15, COL.al], [0.15, COL.cu]]) addP(pouch, G.at(G.block(0.12, 0.17, 0.012, 0.01, 0.003), x, 0.62, 0), c);
pouch.children.forEach((m, i) => { m.userData.col = ['#bcc5cf', '#b9c1ca', COL.al, COL.cu][i]; });
const prism = new THREE.Group(); prism.position.set(2.15, -0.05, 0); prism.visible = false; scene.add(prism);
addP(prism, G.slab(G.rect(0.62, 0.26, 0.04), -0.48, 0.48, { b: 0.006, holes: [G.rect(0.58, 0.22, 0.03)] }).rotateX(-Math.PI / 2), '#b4bcc6'); addP(prism, G.at(flat(0.6, 0.24, 0.03, 0, 0.02), 0, -0.47, 0), '#b4bcc6', false);   // 鋁殼是空的，極片連著上蓋可以提起來
const stack = new THREE.Group(); prism.add(stack); addP(stack, G.at(G.block(0.6, 0.02, 0.24, 0.008, 0.004), 0, 0.488, 0), '#8f98a3');
for (const [i, c] of [COL.graphite, '#fbfcfd', '#3b5bdb', '#fbfcfd'].entries()) addP(stack, Array.from({ length: 5 }, (_, n) => G.at(G.block(0.54 - (i % 2 ? 0 : 0.02), 0.84 + (i % 2 ? 0.03 : 0), 0.009, 0.01, 0.002), 0, 0.03, -0.095 + (n * 4 + i) * 0.01)), c, i !== 1 && i !== 3);
for (const [x, c] of [[-0.18, '#d6322a'], [0.18, '#24262a']]) addP(stack, G.at(G.alongY(G.merge(G.rod(0.075, 0, 0.02, 0.004), G.rod(0.045, 0.02, 0.07, 0.008))), x, 0.498, 0), c);
addP(stack, G.at(flat(0.13, 0.07, 0.03, 0, 0.008), 0, 0.5, 0), '#dfe3e8');

// ---------- C. 電極微觀（x = +4.2） ----------
const MX = 4.2, micro = new THREE.Group(); micro.position.set(MX, 0, 0); scene.add(micro);
const YH = 0.8, AN = [-1.0, -0.3], CA = [0.3, 1.0];
const cu = M(box(0.06, 1.7, 0.6), COL.cu); cu.position.x = -1.07; micro.add(cu);
const al = M(box(0.06, 1.7, 0.6), COL.al); al.position.x = 1.07; micro.add(al);
const sep = new THREE.Mesh(box(0.1, 1.7, 0.6), toon(COL.sep, { transparent: true, opacity: 0.55 })); micro.add(sep);
const elyte = new THREE.Mesh(box(2.08, 1.7, 0.58), new THREE.MeshBasicMaterial({ color: '#fff3bf', transparent: true, opacity: 0.22, depthWrite: false })); micro.add(elyte);
const sei = M(box(0.025, 1.7, 0.6), '#a9a29a', false); sei.position.x = AN[1] + 0.03; micro.add(sei);
// 外部電路：導線＋負載（馬達）或充電器
const wirePts = [[-1.07, 0.85, 0], [-1.07, 1.3, 0], [-0.3, 1.3, 0], [0.3, 1.3, 0], [1.07, 1.3, 0], [1.07, 0.85, 0]].map(p => new THREE.Vector3(...p));
const wireCurve = new THREE.CatmullRomCurve3(wirePts, false, 'catmullrom', 0.05);
for (const s of [-1, 1]) micro.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.07, 0.85, 0], [1.07, 1.3, 0], [0.5, 1.3, 0], [0.11, 1.3, 0]].map(p => new THREE.Vector3(p[0] * s, p[1], 0)), false, 'catmullrom', 0.05), 50, 0.018, 8), '#2b2f36'));   // 中間斷開，接在負載或充電器兩側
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
  const c = buildElectrode(ch.ca, CA[0], CA[1], ch.ca === 'olivine' ? '#2f9e44' : ch.an === 'spinel' ? '#3b5bdb' : ch.col);
  anG = a.G; caG = c.G; micro.add(anG, caG); anSites = a.sites; caSites = c.sites;
  sei.visible = ch.an !== 'spinel';
  placeIons();
}
// 鋰離子：24 個，SOC = 位於負極的比例
const NION = 24, ionGeo = new THREE.SphereGeometry(0.045, 14, 10), ionMat = new THREE.MeshStandardMaterial({ color: COL.li, emissive: COL.li, emissiveIntensity: 0.45, roughness: 0.6 });
const ions = Array.from({ length: NION }, () => { const m = new THREE.Mesh(ionGeo, ionMat); m.add(new THREE.Mesh(ionGeo, outlineMat)); micro.add(m); return { m, side: 'an', site: 0, fly: null }; });
function placeIons() {
  const nA = Math.round(bs.soc * NION);
  const aFree = anSites.map((_, i) => i), cFree = caSites.map((_, i) => i);
  ions.forEach((o, k) => { o.fly = null; if (k < nA) { o.side = 'an'; o.site = aFree.splice(Math.floor(Math.random() * aFree.length), 1)[0]; o.m.position.copy(anSites[o.site]); }
    else { o.side = 'ca'; o.site = cFree.splice(Math.floor(Math.random() * cFree.length), 1)[0]; o.m.position.copy(caSites[o.site]); } });
}
const elecGeo = new THREE.SphereGeometry(0.026, 10, 8), elecMat = new THREE.MeshStandardMaterial({ color: COL.e, emissive: COL.e, emissiveIntensity: 0.45, roughness: 0.6 });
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

// 直接搬鋰：把負極裡的數目調到 x
function setSoc(x) { const n = Math.round(x * NION); clearElecs(); for (const o of ions) if (o.fly) { o.side = o.fly.to; o.site = o.fly.site; o.fly = null; o.m.position.copy((o.side === 'an' ? anSites : caSites)[o.site]); }
  for (let g = 0; g < NION; g++) { const c = ions.filter(o => o.side === 'an').length; if (c === n) break; const to = c > n ? 'ca' : 'an', from = c > n ? 'an' : 'ca', S = to === 'an' ? anSites : caSites, Q = from === 'an' ? anSites : caSites, occ = occupied(to), near = (a, b) => Math.abs(a.x) - Math.abs(b.x);
    const o = ions.filter(i => i.side === from).sort((a, b) => near(Q[a.site], Q[b.site]))[0], site = S.map((_, i) => i).filter(i => !occ.has(i)).sort((a, b) => near(S[a], S[b]))[0]; o.side = to; o.site = site; o.m.position.copy(S[site]); }
  bs.soc = ions.filter(o => o.side === 'an').length / NION; }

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
const REFS = refs(['Battery University, “BU-205: Types of Lithium-ion” 與 “BU-216: Summary Table of Lithium-based Batteries.”', 'J. B. Goodenough, K.-S. Park, “The Li-Ion Rechargeable Battery: A Perspective,” <i>J. Am. Chem. Soc.</i> 135(4), 2013.', 'M. S. Whittingham, “Lithium Batteries and Cathode Materials,” <i>Chem. Rev.</i> 104(10), 2004.']);
const GR = ['R<sub>cell</sub>', `一片電芯的內阻（Ω）：${CELL.R * 1000} mΩ，含導線與接頭的分攤（估計值）。`];
const STEPS = [
  { t: '一包六片串聯', html: () => step3({
    take: '電池裡是六片電芯串聯。每多串一片，電壓就增加 3.7 V，六片合計 22.2 V。',
    p: `外皮剪開後，看得到六片扁平的${P('cells', '電芯', '#9aa6b4')}疊在一起，用${P('tabs', '極耳', '#d9894a')}一片接一片。粗的${P('lead', '紅黑電源線', '#d6322a')}負責供電，${P('bal', '平衡線', '#c9b98a')}（balance lead）接到每一片，讓充電器逐片檢查。${P('probe', '紅探針', '#d6322a')}可以量不同的位置。`,
    todo: [{ do: '紅探針往下移一格', see: '少串一片，電壓從 22.2 V 降到 18.5 V。' }, { do: '移到第 1 片', see: '只量到一片的電壓，3.7 V。' }, { do: '抓住黑色外皮，往左拔', see: '六片完整露出來。標籤上的 6S 就是六片串聯。' }],
    act: ctl('b-node', '紅探針接到第幾片', 0, 6, 1), out: res([['r-node', '量到的電壓'], ['r-e', '整包的能量']]),
    why: ['為什麼要串這麼多片', '功率等於電壓乘電流。馬達需要的功率固定，電壓越高，電流就越小，電線和電子調速器的發熱跟著減少。串聯之後，每一片流過同樣的電流，但是容量總有一點差異，最弱的一片會最先放光。過度放電會損壞電芯，所以充電時要靠平衡線把六片調到一樣。'],
    calc: fx('V = S · V<sub>cell</sub>，E = V · Q', 'c-pack') + res([['r-vfull', '充飽電壓'], ['r-ch', '懸停電流（全機）'], ['r-chc', '懸停 C 率'], ['r-cf', '滿油門電流（全機）']]) + gloss([['S／P', '串聯片數／並聯組數。6S1P 是六片串聯、沒有並聯。'], ['Q', `容量，${PB.mah / 1000} Ah。`], ['E', '能量（Wh）。'], ['C 率', '電流 ÷ 容量；1C 是一小時剛好放完的電流。']]),
    notes: list(['電流讀的是無人機頁目前的槳、馬達與電池設定，兩頁同步。', '並聯（P）不會提高電壓，只增加容量和能給的電流。']), src: REFS }) },
  { t: '電芯裡的疊層', html: () => step3({
    take: '電芯是很多層薄片疊成的。正極和負極面對面，中間一定要有隔離膜，才不會短路。',
    p: `${P('neg', '負極', '#495057')}是塗了石墨的銅箔，${P('pos', '正極', '#3b5bdb')}是塗了金屬氧化物的鋁箔。中間白色的${P('sepl', '隔離膜', '#b9c1ca')}（separator）有極小的孔，離子能通過，兩邊的塗層碰不到。整疊泡在電解液裡，用${P('bag', '鋁箔袋', '#aab4bf')}封起來。`,
    todo: [{ do: '抓住最上面的極片往下壓到底', see: '疊緊以後還是分得開，隔離膜夾在中間。' }, { do: '抓住白色的隔離膜往外抽', see: '正負極直接碰在一起，整疊短路，發熱變紅。' }],
    act: ctl('b-sp', '疊層的間距', 36, 100, 1) + ctl('b-sep', '抽出隔離膜', 0, 0.78, 0.01),
    why: ['為什麼要做得又薄又多層', '離子只能從兩極面對面的地方通過。面積越大，同一時間通過的離子越多，電池就能提供越大的電流。每一層做薄，離子走的距離短，阻力也小。同樣的厚度裡疊進十幾到二十幾層，面積就大得多。圖中只畫三組，厚度也放大了。'],
    notes: '<table class="steps"><tr><th>部件</th><th>材料</th><th>做什麼</th></tr><tr><td>負極</td><td>銅箔＋石墨</td><td>充電時裝鋰</td></tr><tr><td>正極</td><td>鋁箔＋金屬氧化物</td><td>放電時收鋰，決定電壓</td></tr><tr><td>隔離膜</td><td>多孔塑膠膜</td><td>擋電子、讓離子過</td></tr><tr><td>電解液</td><td>鋰鹽溶在有機溶劑</td><td>載著鋰離子來回</td></tr><tr><td>外袋</td><td>鋁塑膜</td><td>擋水氣</td></tr></table>' + list(['箔很薄、疊很多層，兩極面對面的面積才大，才給得出大電流。', '圖中只畫三組，厚度也放大了。實際一片電芯有十幾到二十幾層。']), src: REFS }) },
  { t: '放電', micro: true, mode: 'dis', html: () => step3({
    take: '放電時，鋰離子在電池內部移動，電子走外面的電線。兩條路要同時通，電流才會持續。',
    p: `${P('li', '鋰離子', '#7048e8')}離開左邊的${P('an', '石墨負極', '#495057')}，穿過${P('sep', '隔離膜', '#b9c1ca')}，進入右邊的${P('ca', '正極', '#3b5bdb')}。${P('el', '電子', '#fab005')}過不了隔離膜，只能繞外面的電線，途中推動${P('load', '馬達', '#59626e')}。電流用 C 表示，1C 是一小時剛好放完，這顆是 ${PB.mah / 1000} A。`,
    todo: [{ do: '放電電流加到 5C', see: '粒子跑得更快，充飽只能用 12 分鐘，原本是 30 分鐘。' }, { do: '加到 10C，等電量降到 12%', see: '端電壓從 4.0 V 降到約 3.3 V。' }, { do: '把馬達往下拔', see: '電線斷開，電子停住，離子也跟著停住。' }],
    act: ctl('b-C', '放電電流', 0.2, 10, 0.1) + `<div class="ctl-row"><button type="button" class="tool-btn" id="b-pause" aria-pressed="${bs.paused}">${bs.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="b-refill">重新充滿</button></div>`,
    out: res([['r-soc', '剩餘電量'], ['r-v', '端電壓'], ['r-tleft', '剩餘時間']]),
    why: ['電線斷了，離子為什麼也停', '鋰離子帶正電，電子帶負電。離子每過去一個，就要有一個電子從外面趕到正極，兩邊的電荷才平衡。電線一斷，正極聚集多出來的正電，把後面的離子推回去，反應馬上停下。因此開關只要切斷外面的電線，就能控制整顆電池。'],
    calc: fx('負極：LiC₆ → C₆ + Li⁺ + e⁻', 'c-an') + fx('正極：Li<sub>1−x</sub>MO₂ + x Li⁺ + x e⁻ → LiMO₂', 'c-ca') + res([['r-i', '電流']]) + gloss([['M', '過渡金屬，NMC 是鎳、錳、鈷。'], ['嵌入', '鋰擠進材料的層與層之間（intercalation），骨架大致不變，所以能反覆充放。']]),
    notes: list(['負極表面那層灰色薄膜叫 SEI，第一次充電時長出來，擋住電解液繼續反應。', '電流的方向照慣例和電子相反。', '動畫放慢了很多，剩餘電量用 24 顆離子的位置算。']), src: REFS }) },
  { t: '充電', micro: true, mode: 'ch', html: () => step3({
    take: '充電把鋰離子推回石墨。電流太大時，鋰來不及鑽進去，會在表面長成細刺，造成短路。',
    p: `${P('chg', '充電器', '#2b8a3e')}把${P('el', '電子', '#fab005')}推回左邊，${P('li', '鋰離子', '#7048e8')}跟著回到${P('an', '石墨', '#495057')}的層間。前段固定電流，電壓慢慢上升；到了 4.2 V 改成固定電壓，電流自己變小，直到充滿。${P('dial', '旋鈕', '#d9480f')}可以調電流。`,
    todo: [{ do: '充電電流降到 0.5C', see: '充滿的時間從 67 分鐘增加到 125 分鐘。' }, { do: '加到 3C，等幾秒', see: '只縮短到 31 分鐘，鋰刺（紫色）刺到隔離膜，短路發熱。' }, { do: '把充電器往下拔', see: '沒有外力推動，鋰離子停住。' }],
    act: ctl('b-Cch', '充電電流', 0.2, 3, 0.1),
    out: res([['r-ttot', '充滿總時間'], ['r-tcc', '固定電流的時間']]) + chart('cv-cccv', 140, '充電時的電壓與電流') + legend([['#d9480f', '電壓'], ['#3b8fd6', '電流']]),
    why: ['為什麼後段要慢慢充', '石墨快裝滿時，空位變少，鋰離子要花更多時間才找得到位置。這時候還用大電流，擠不進去的鋰就變成金屬堆在表面。固定在 4.2 V，電流會隨著空位減少自動變小，剛好配合石墨吸收的速度。LiPo 一般用 1C 充電，低於 0 °C 不要充。鋰刺生長的速度是示意。'],
    calc: fx(`前段：I = ${T('b-Cch', 'C 率', '調整充電電流')} × Q；後段：I = (4.2 − OCV) ÷ R<sub>eq</sub>`, 'c-cc') + res([['r-scc', '前段結束時的電量'], ['r-ich', '充電電流']]) + gloss([['OCV', '沒有電流時的電壓（open-circuit voltage，V）。'], ['R<sub>eq</sub>', `等效阻抗，${CELL.Rch * 1000} mΩ（估計值）。`]]),
    notes: list(['這種充法叫 CC-CV（定電流、定電壓）。電流降到 0.05C 就停。', '天冷時更容易析出鋰，低於 0 °C 不要充電。', '電池標籤有寫更高的充電倍率時，才可以加快。']), src: REFS }) },
  { t: '電壓與剩餘電量', micro: true, mode: 'dis', html: () => step3({
    take: '電壓會隨電量下降，也會被電流拉低。只看電壓猜電量，加油門時就會誤判。',
    p: `灰色虛線是沒接東西時的電壓。剛充飽和快沒電時下降得快，中間一大段很平。${P('an', '負極', '#495057')}裡的${P('li', '鋰離子', '#7048e8')}越少，電量越低；左右拖動${P('ca', '電極', '#3b5bdb')}可以直接改變電量，${P('dial', '旋鈕', '#d9480f')}調整電流。`,
    todo: [{ do: '放電電流拉到 10C', see: '橘線整條下降，內阻吃掉 0.2 V，電量沒有變。' }, { do: '電量降到 10% 以下', see: '進入最後的陡坡，每片低於 3.3 V，很快碰到 3.0 V 的底線。' }, { do: '放電電流回到 1C', see: '壓降只剩 0.02 V，兩條線幾乎重疊。' }],
    act: ctl('b-C2', '放電電流', 0.2, 10, 0.1) + ctl('b-soc', '剩餘電量', 0, 100, 1),
    out: chart('cv-dis', 160, '放電曲線') + legend([['#9aa6b4', '沒接東西時', 1], ['#d9480f', '放電時'], ['#ff7a1a', '現在']]),
    why: ['為什麼要留兩成電', '過了平坦的區段，電壓會突然下降，剩下的電量撐不了多久。電流越大，橘線越低，越早碰到 3.0 V。低於 3.0 V 還一直放，負極的銅箔最後會溶解，電芯就壞了。因此飛手通常剩兩成就降落，飛控也會把電流一起算進去，不會只看電壓。'],
    calc: fx(`V = OCV − ${T('b-C2', 'I', '調整電流')} · R<sub>cell</sub>`, 'c-vdis') + res([['r-vnow', '目前單片電壓'], ['r-sag', '壓降'], ['r-usable', '到 3.0 V 前放得出'], ['r-vpk', '整包電壓']]) + gloss([GR]),
    notes: list([`飛控怎麼估剩餘電量，見<a class="lk" href="#pm" data-goto="pm:5">分電板</a>。`, '曲線只算了內阻，沒有算溫度和反應跟不上的部分，大電流時實際會更低（估計值）。']), src: REFS }) },
  { t: '內阻與壓降', html: () => step3({
    take: '電池有內阻。電流加倍，電壓降加倍，發熱變成 4 倍，所以大電流最傷電池。',
    p: `每片${P('cells', '電芯', '#9aa6b4')}都像串了一個小電阻，叫<b>內阻</b>（internal resistance）。電流經過${P('lead', '電源線', '#d6322a')}流出去時，一部分電壓在內阻上變成熱。${P('meter', '電子負載', '#d9480f')}可以調電流，螢幕顯示端電壓。`,
    todo: [{ do: '電流加到 50 A', see: '端電壓降到 20.3 V 左右，電池發熱 90 W。' }, { do: '加倍到 100 A', see: '發熱變成 360 W，是 4 倍，電芯開始變色。' }, { do: '加到 134 A，滿油門的電流', see: '超過標示的 99 A，發熱 646 W，電芯鼓起。' }],
    act: ctl('b-I', '電池電流', 0, 220, 1),
    out: res([['r-vs', '端電壓（剩一半電時）'], ['r-ps', '發熱']]) + chart('cv-sag', 150, '壓降與發熱') + legend([['#d9480f', '端電壓'], ['#3b8fd6', '發熱'], ['#9aa6b4', '懸停、滿油門', 1]]),
    why: ['為什麼冬天電壓掉得更多', '離子在電解液裡移動，溫度低，移動得慢，內阻就變大。同樣的電流因此吃掉更多電壓，端電壓更早碰到底線，飛控會提前警告。電池用舊了，內阻也會上升。起飛前先把電池保溫，推油門時短時間超過標示電流還可以，持續太久會過熱。'],
    calc: fx(`V = S · (OCV − ${T('b-I', 'I', '調整電流')} · R<sub>cell</sub>)`, 'c-sag') + fx('P<sub>熱</sub> = I² · S · R<sub>cell</sub>', 'c-heat') + res([['r-crate', 'C 率'], ['r-lim', '標示的最大電流'], ['r-hov', '懸停時'], ['r-full', '滿油門時']]) + gloss([GR]),
    notes: list(['標籤上的 30C 是廠商寫的連續放電倍率，乘上容量就是最大電流。各家標法寬鬆，選的時候留點餘裕。', '內阻隨溫度降低而升高，冬天起飛前先把電池保溫。']), src: REFS }) },
  { t: '正極材料', micro: true, mode: 'dis', html: () => step3({
    take: '換正極材料，電壓、重量和壽命都會改變。沒有一種全部占優勢，要看用途選。',
    p: `${P('ca', '右邊的正極', '#3b5bdb')}用什麼材料，就決定這顆電池的名字。NMC 是一層一層的，${P('li', '鋰離子', '#7048e8')}可以在平面上移動。LTO 比較特別，換掉的是${P('an', '左邊的負極', '#495057')}。點一下正極也可以換材料。`,
    todo: [{ do: '材料換成 LFP', see: '正極變成一條一條的通道，曲線又低又平，充放 2,000 次以上。' }, { do: '材料換成 LTO', see: '負極換成立體的骨架，電壓剩 2.4 V，能量密度最低。' }],
    act: seg('b-chem', Object.keys(CHEM).map(k => [k, k]), bs.chem),
    out: res([['r-cn', '標稱電壓'], ['r-cw', '每公斤能量'], ['r-cc', '充放次數']]) + chart('cv-chem', 160, '各種材料的電壓曲線') + legend(Object.entries(CHEM).map(([k, c]) => [c.col, k])),
    why: ['無人機為什麼不用 LFP', '飛機要一直撐住自己的重量，電池越重，需要的電流越大。LFP 每公斤只有 90–120 Wh，NMC 有 150–220 Wh，同樣的能量，LFP 重了一半以上，飛行時間反而變短。露營電源和電動車放在地上或由輪子支撐，重一點影響較小，壽命和安全就更重要。'],
    notes: `<div class="chem-card" id="chem-card"></div><table class="steps chem-t"><tr><th></th><th>電壓</th><th>Wh/kg</th><th>可充放次數</th></tr>${Object.entries(CHEM).map(([k, c]) => `<tr data-k="${k}"><td><b>${k}</b></td><td>${c.nom} V</td><td>${c.wh}</td><td>${c.cyc}</td></tr>`).join('')}</table>` + list(['數字是典型範圍，取自 Battery University BU-216。曲線形狀是示意（估計值）。', 'LTO 換的是負極：用鈦酸鋰代替石墨，電壓低，但很耐充放。']), src: REFS }) },
  { t: '軟包、圓柱與方形', form: true, html: () => step3({
    take: '三種外形裡面都是同樣的疊層，差別在外殼。外殼越輕，保護就越少。',
    p: `${P('cyl', '圓柱電芯', '#2f6fbf')}把長長的${P('strip', '極片', '#495057')}捲起來，裝進鋼殼。${P('pouch', '軟包', '#9aa6b4')}只用一層鋁箔袋，重量最輕，FPV 用的 LiPo 就是這種。${P('prism', '方形電芯', '#8f98a3')}用鋁殼，單顆容量大，多半裝在電動車裡。`,
    todo: [{ do: '抓住圓柱剖口的極片往左拉', see: '拉出一條長帶，由四層疊在一起。' }, { do: '抓住方形的上蓋往上提', see: '極片是一片一片疊的，和軟包一樣。' }, { do: '把鐵釘往下壓，刺進軟包', see: '正負極被刺穿短路，袋子發熱、鼓起、冒煙。' }],
    why: ['刺破為什麼會燒起來', '鐵釘同時碰到正極和負極，電流全部集中在刺穿的地方，溫度快速上升。溫度一高，電解液和正極開始分解，放出更多熱和氣體，反應又更快。這種停不下來的升溫叫熱失控（thermal runaway）。鼓起、摔凹或刺破的電池都不要再用。'],
    notes: '<table class="steps"><tr><th>外形</th><th>外殼</th><th>特點</th></tr><tr><td>軟包</td><td>鋁塑膜</td><td>輕、放電倍率高；易鼓脹</td></tr><tr><td>圓柱（18650、21700）</td><td>鋼殼</td><td>堅固、散熱均勻；排在一起有空隙</td></tr><tr><td>方形</td><td>鋁殼</td><td>不浪費空間、單顆容量大</td></tr></table>' + list(['要放一陣子不用，充到每片約 3.8 V 再收。', '過充、短路或刺破時，內部發熱會讓反應更快，一路升溫到起火，叫熱失控（thermal runaway）。', '21700 指直徑 21 mm、長 70 mm。']) + '<table class="steps"><tr><th>不是鋰的電池</th><th>單芯電壓</th><th>Wh/kg（估計值）</th></tr><tr><td>鉛酸</td><td>2.0 V</td><td>30–50</td></tr><tr><td>鎳氫</td><td>1.2 V</td><td>60–120</td></tr></table>', src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [PX + 0.36, 0, 0.1], d: [0.45, 0.42, 0.8], r: 1.42 },
  { t: [LX - 0.05, 0.02, 0], d: [0.62, 0.62, 0.72], r: 0.98 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [PX + 0.36, 0, 0.1], d: [0.45, 0.42, 0.8], r: 1.42 },
  { t: [MX, 0.3, 0], d: [0, 0.06, 1], r: 1.75 },
  { t: [0.85, 0.12, 0], d: [0.15, 0.35, 0.92], r: 1.95 },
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
  () => [['六片電芯（串聯）', [PX + 0.3, 0.26, 0]], ['外皮（剪開）', [PX - 0.4, 0.26, 0]], ['極耳', [PX + 0.7, 0.3, -0.16]], ['平衡線', [PX + 1.2, 0.2, 0.32]], ['主電源線', [PX + 1.05, -0.2, -0.05]], ['XT60 插頭', [PX + 1.46, 0.13, -0.18]]],
  () => { const X = k => LX + LY.x[k]; return [['負極（銅箔＋石墨）', [X(0) - 0.02, LY.y[0] * HD.H.sp, 0.33]], ['隔離膜', [X(1) - 0.09, LY.y[4] * HD.H.sp, 0.34 + HD.H.sep]], ['正極（鋁箔＋氧化物）', [X(2) - 0.18, LY.y[8] * HD.H.sp + 0.06, 0.1]], ['銅極耳', [LX - 0.74, -0.2, 0.2]], ['鋁極耳', [LX - 0.74, 0.02, -0.17]], ['鋁箔袋', [X(0) + 0.06, -0.33, 0.3]]]; },
  () => microLabels(), () => microLabels(), () => microLabels(),
  () => [['每一片都有內阻', [PX + 0.3, 0.26, 0]]],
  () => microLabels(),
  () => [['圓柱（剖開）', [0, HC / 2 + 0.2, 0]], ['軟包（LiPo）', [1.15, 0.74, 0]], ['方形', [2.15, 0.62, 0]]],
];
function microLabels() {
  const ch = CHEM[bs.chem], P = (x, y) => [MX + x, y, 0.32];
  return [['負極 ' + (ch.an === 'spinel' ? '鈦酸鋰' : '石墨'), P(-0.65, -0.95)], ['隔離膜', P(0, -0.95)], ['正極 ' + ch.f.replace('（負極）', '').split(' ')[0], P(0.65, -0.95)],
    ['銅箔', P(-1.3, 0.66)], ['鋁箔', P(1.3, 0.66)], [bs.mode === 'dis' ? '負載（馬達）' : '充電器', P(0, 1.55)],
    [bs.mode === 'dis' ? 'e⁻ →' : '← e⁻', P(-0.6, 1.45), 'acc'], [bs.mode === 'dis' ? 'Li⁺ →' : '← Li⁺', P(0, 0.88), 'v']];
}

// ---------- 說明欄 ----------
function render() {
  const k = bs.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'battery', here: '電池', steps: STEPS.map(s => s.t), k, go, prev: ['esc', '電子調速器', { step: 7 }], next: ['pm', '分電板'] });
  bind([['b-C', 'C'], ['b-C2', 'C'], ['b-Cch', 'Cch'], ['b-I', 'I']], bs, update);
  segBind('b-chem', bs, 'chem', () => { rebuild(); update(); }, false);
  const pb = q('b-pause'); if (pb) pb.addEventListener('click', e => { bs.paused = !bs.paused; e.currentTarget.setAttribute('aria-pressed', bs.paused); e.currentTarget.textContent = bs.paused ? '播放' : '暫停'; });
  const rf = q('b-refill'); if (rf) rf.addEventListener('click', () => { bs.soc = 1; bs.mode = 'dis'; placeIons(); clearElecs(); update(); });
  const hb = (id, get, set) => { const e = q(id); if (e) { e.value = get(); e.addEventListener('input', () => { set(+e.value); update(); }); } }, H = HD && HD.H;
  if (H) { hb('b-node', () => H.node, v => { H.node = v; }); hb('b-sp', () => H.sp * 100, v => { H.sp = v / 100; }); hb('b-sep', () => H.sep, v => { H.sep = v; }); } hb('b-soc', () => bs.soc * 100, v => setSoc(v / 100));
  if (GD) GD.reset(); bindTerms(); info.scrollTop = 0; update();
}
function resync() { for (const [id, key] of [['b-C', 'C'], ['b-C2', 'C'], ['b-Cch', 'Cch'], ['b-I', 'I']]) { const e = q(id); if (e) e.value = bs[key]; } const e = q('b-chem'); if (e) e.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === bs.chem)); update(); }
function clearElecs() { elecs.forEach(e => micro.remove(e.m)); elecs.length = 0; }
function go(k) {
  bs.step = Math.max(0, Math.min(STEPS.length - 1, k)); const S = STEPS[bs.step];
  if (S.mode) { bs.mode = S.mode; if (S.mode === 'ch' && bs.soc > 0.6) { bs.soc = 0.15; placeIons(); clearElecs(); } if (S.mode === 'dis' && bs.soc < 0.3) { bs.soc = 1; placeIons(); clearElecs(); } }
  if (bs.step === 5) { const o = packOps(); if (o.Ih) bs.I = Math.round(o.Ih); } if ([2, 4].includes(bs.step)) bs.C = 2; if (bs.step === 3) bs.Cch = 1; if (bs.step === 6) { bs.chem = 'NMC'; bs.C = 2; rebuild(); }
  if (HD) HD.reset(); render(); { const s = SHOT[bs.step]; lamp.fit(s.t, s.r); } goShot();
}

function update() {
  const o = packOps(), Q = o.Q;
  put('r-vfull', fmt(o.S * 4.2, 1) + ' V'); put('r-vnom', fmt(o.Vn, 1) + ' V'); put('r-e', fmt(o.Vn * Q, 1) + ' Wh');
  put('c-pack', `= ${o.S} × 3.7 = <b>${fmt(o.Vn, 1)} V</b>；${fmt(o.Vn, 1)} × ${fmt(Q, 1)} = <b>${fmt(o.Vn * Q, 1)} Wh</b>`);
  put('r-ch', o.Ih ? `${fmt(o.Ih, 1)} A` : '開啟無人機頁後帶入'); put('r-chc', o.Ih ? fmt(o.Ih / Q, 1) + 'C' : '—');
  put('r-cf', o.If ? `${fmt(o.If)} A（${fmt(o.If / Q)}C）` : '—', o.If > CELL.Imax);
  // 放電動畫讀值
  const ch = bs.chem, I = bs.C * Q, ocv = ocvOf(ch, bs.soc), V = bs.mode === 'dis' ? ocv - I * CELL.R : ocv + bs.Cch * Q * CELL.Rch;
  put('o-b-C', fmt(bs.C, 1) + 'C · ' + fmt(I, 1) + ' A'); put('o-b-C2', fmt(bs.C, 1) + 'C · ' + fmt(I, 1) + ' A');
  put('r-soc', Math.round(bs.soc * 100) + '%'); put('r-v', fmt(V, 2) + ' V'); put('r-i', fmt(I, 1) + ' A'); put('r-tleft', bs.soc > 0 ? fmt(bs.soc * Q / I * 60, 1) + ' 分鐘' : '—');
  put('c-an', bs.mode === 'dis' ? '鋰離子由負極脫出（deintercalation）' : '充電時反應反向');
  put('c-ca', `本例 M = Ni、Mn、Co；OCV ${fmt(ocv, 2)} V − ${fmt(I, 1)} A × ${CELL.R * 1000} mΩ = <b>${fmt(ocv - I * CELL.R, 2)} V</b>`);
  if (HD) { const H = HD.H; put('r-node', fmt(H.node * 3.7, 1) + ' V'); put('o-b-node', H.node ? `第 ${H.node} 片` : '最下面'); put('o-b-sp', fmt(H.sp * 100) + '%'); put('o-b-sep', fmt(H.sep / 0.78 * 100) + '%'); } put('o-b-soc', Math.round(bs.soc * 100) + '%'); put('r-v5', fmt(6 * V, 1) + ' V');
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
    put('r-cn', c.nom + ' V'); put('r-cw', c.wh + ' Wh'); put('r-cc', /以上/.test(c.cyc) ? c.cyc.replace(' 以上', ' 次以上') : c.cyc + ' 次');
    put('chem-card', `<b>${c.n}</b>　<span class="small">${c.f}</span><br><span class="small">結構：${{ layered: '層狀（二維擴散）', olivine: '橄欖石（一維通道）' }[c.ca]}${c.an === 'spinel' ? '；負極為尖晶石鈦酸鋰（三維），不形成 SEI、不易析鋰' : '；負極為石墨'}　·　用途：${c.use}</span>`);
    info.querySelectorAll('.chem-t tr[data-k]').forEach(r => r.classList.toggle('on', r.dataset.k === ch));
    const cv4 = q('cv-chem'); if (cv4.offsetParent) plot(cv4, Object.entries(CHEM).map(([k, c]) => ({ pts: c.ocv.map((v, i) => [100 - i * 10, v]), c: c.col, w: k === ch ? 3 : 1.2, dash: k === ch ? [] : [3, 3] }))
      .concat(Object.entries(CHEM).map(([k, c]) => ({ label: [2, c.ocv[8], k], c: c.col }))),
      { x0: 0, x1: 100, y0: 1.6, y1: 4.3, fy: v => v.toFixed(1) + ' V', xl: '已放出容量 0 – 100%（開路電壓，典型示意）' }); }
}

// ---------- 每格動畫 ----------
let spawnAcc = 0, uiT = 0;
const sepHot = u => { tint(sep.material, new THREE.Color(COL.sep).lerp(new THREE.Color('#ff2a00'), u)); };
const HD = batteryHand({ renderer, scene, camera, active, reduce: reduceMotion, kit, bs, CELL, resync, oc50: ocvOf('NMC', 0.5), volts: open => { const o = ocvOf(bs.chem, bs.soc), Q = PB.mah / 1000; return open ? o : bs.mode === 'dis' ? o - bs.C * Q * CELL.R : Math.min(CHEM[bs.chem].ocv[10], o + bs.Cch * Q * CELL.Rch); },
  nextChem: () => { const K = Object.keys(CHEM); bs.chem = K[(K.indexOf(bs.chem) + 1) % K.length]; rebuild(); resync(); },
  W: { PX, XE, yOf, pack, skin: skins, cells, leads, layers, LAY, LX, LY, MX, micro, load, charger, electrodes: () => [anG, caG], setSoc, sepHot, cell, pouch, prism, strip, stack, unroll } });
let GD = null;
function tick(dt) {
  const S = STEPS[bs.step], slow = reduceMotion ? 0.3 : 1;
  const showMicro = !!S.micro;
  load.visible = bs.mode === 'dis'; charger.visible = bs.mode === 'ch';
  pouch.visible = prism.visible = !!S.form;
  // 只畫目前看的那一組（鏡頭移動中則全部顯示），減少繪製量
  const st = bs.step, all = !!tween;
  pack.visible = all || st === 0 || st === 5; layers.visible = all || st === 1; cell.visible = all || st === 7; micro.visible = all || showMicro;
  const halt = bs.paused || HD.H.stop;   // 斷路或短路：電子和離子都停
  if (load.visible && !halt && showMicro) loadProp.rotation.y += dt * 4 * bs.C * slow;
  // 鋰離子遷移：速率 ∝ 電流
  if (showMicro && !halt) {
    const rate = (bs.mode === 'dis' ? bs.C : bs.Cch) * 0.9 * slow;
    spawnAcc += dt * rate;
    while (spawnAcc > 1) { spawnAcc -= 1; launch(bs.mode === 'dis' ? 'an' : 'ca', bs.mode === 'dis' ? 'ca' : 'an'); }
  }
  ions.forEach(o => { if (!o.fly) return; o.fly.t += dt * 0.55 * slow * (halt ? 0 : 1);
    const t = Math.min(1, o.fly.t), x = o.fly.curve.getPointAt(t); o.m.position.copy(x);
    if (Math.abs(x.x) < 0.06) o.m.position.y += Math.sin(o.fly.t * 30) * 0.004;   // 穿過隔離膜孔隙
    if (t >= 1) { o.side = o.fly.to; o.site = o.fly.site; o.m.position.copy((o.side === 'an' ? anSites : caSites)[o.site]); o.fly = null; } });
  for (let i = elecs.length - 1; i >= 0; i--) { const e = elecs[i]; if (!halt) e.t += e.dir * dt * 0.7 * slow;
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

// ---------- 說明欄：零件、即時結果句、打勾 ----------
function syncUi() { const H = HD.H; if (bs.step === 0 && syncUi.n !== H.node) { syncUi.n = H.node; update(); } if (bs.step === 1 && syncUi.s !== H.sp + H.sep) { syncUi.s = H.sp + H.sep; update(); } live(info, 'b-node', H.node); live(info, 'b-sp', Math.round(H.sp * 100)); live(info, 'b-sep', +H.sep.toFixed(2)); live(info, 'b-soc', Math.round(bs.soc * 100)); }
const lay = (k, i) => LAY.filter(l => l.kind === k).map(l => i == null ? l.g : l.ms[i]);
const near = (a, b, e) => Math.abs(a - b) <= e, amp = () => bs.C * PB.mah / 1000;
GD = guide({ info, step: () => bs.step,
  find: id => ({ cells, skin: skins, tabs: FP.tabs, bal: [balance], lead: [FP.red, FP.blk], xt: FP.xt, neg: lay('neg'), pos: lay('pos'), sepl: lay('sep'), bag: lay('bag'), cuF: lay('neg', 0), alF: lay('pos', 0),
    an: [anG], ca: [caG], sep: [sep], li: ions.map(o => o.m), el: elecs.map(e => e.m), load: [load], chg: [charger], cyl: [cell], pouch: [pouch], prism: [prism], strip: [strip], stack: [stack] })[id] || HD.find(id),
  say: [
    () => { const n = HD.H.node; return n ? `黑探針接在最下面，紅探針接到第 ${n} 片，中間串了 ${n} 片，量到 <b>${fmt(n * 3.7, 1)} V</b>。` : '兩根探針接在同一點，量到 <b>0 V</b>。'; },
    () => { const H = HD.H; return H.sep > 0.25 ? '隔離膜抽走了，正負極直接接觸，<b>短路發熱</b>。' : H.sp < 0.5 ? '疊緊了。隔離膜夾在每一對正負極中間，兩邊沒有碰到。' : '現在是攤開的樣子，每一層的厚度都放大了。'; },
    () => HD.H.open > 0.05 ? '電路斷開。電子過不去，<b>鋰離子也跟著停下</b>。' : `放電 ${fmt(amp(), 1)} A，剩 <b>${Math.round(bs.soc * 100)}%</b>，端電壓 ${fmt(ocvOf(bs.chem, bs.soc) - amp() * CELL.R, 2)} V。`,
    () => HD.H.open > 0.05 ? '充電器拔掉了，鋰離子停在原地。' : HD.H.short ? '鋰刺碰到對面，<b>電芯內部短路</b>，隔離膜正在發熱。' : HD.H.den > 0.02 ? '鋰離子來不及鑽進石墨，<b>正在表面長成細刺</b>。' : `用 ${fmt(bs.Cch * PB.mah / 1000, 1)} A 充電，鋰離子順利鑽進石墨，已經充到 ${Math.round(bs.soc * 100)}%。`,
    () => { const v = ocvOf(bs.chem, bs.soc), d = amp() * CELL.R; return `沒接東西時 ${fmt(v, 2)} V，內阻吃掉 ${fmt(d, 2)} V，每片剩 <b>${fmt(v - d, 2)} V</b>。`; },
    () => { const p = bs.I ** 2 * 6 * CELL.R; return bs.I > CELL.Imax ? `<b>超過標示的 ${CELL.Imax} A</b>，${fmt(p)} W 的熱來不及散掉，電芯開始鼓起。` : `內阻吃掉 ${fmt(bs.I * 6 * CELL.R, 1)} V，電池本身發熱 <b>${fmt(p)} W</b>。`; },
    () => ({ LCO: '鈷用得多，價格高，現在多半被 NMC 取代。', NMC: '能量密度高，容易燒起來，充放次數中等。', NCA: '能量密度最高，充放次數較少。', LFP: '電壓低、比較重，但是耐用，也<b>不容易燒起來</b>。', LTO: '負極換成鈦酸鋰，<b>電壓只剩 2.4 V</b>，充放次數最多。' })[bs.chem],
    () => { const H = HD.H; return H.burn > 0.25 ? '軟包裡面短路，溫度越升越高，<b>袋子鼓起並冒煙</b>。' : H.lift > 0.3 ? '方形電芯的極片是一整疊，連著上蓋。' : H.roll > 0.4 ? '圓柱電芯的極片是一條長帶，捲了很多圈。' : '三種外形裝的是同樣的四層：負極、隔離膜、正極、隔離膜。'; },
  ],
  done: [
    () => [HD.H.node === 5, HD.H.node === 1, HD.H.wrap > 0.45],
    () => [HD.H.sp <= 0.45, HD.H.sep > 0.25 && HD.H.hot > 0.4],
    () => [near(bs.C, 5, 0.2), bs.C >= 9.5 && bs.soc <= 0.12, HD.H.open > 0.05],
    () => [near(bs.Cch, 0.5, 0.05), bs.Cch >= 2.9 && HD.H.short > 0.5, HD.H.open > 0.05],
    () => [bs.C >= 9.8, bs.soc <= 0.1 && bs.C >= 9.8, near(bs.C, 1, 0.15)],
    () => [near(bs.I, 50, 1), near(bs.I, 100, 1), near(bs.I, 134, 3) && HD.H.puff > 0.1],
    () => [bs.chem === 'LFP', bs.chem === 'LTO'],
    () => [HD.H.roll > 0.4, HD.H.lift > 0.3, HD.H.burn > 0.3],
  ] });
go(bs.step);

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); outlineMat.uniforms.px.value = w < 620 ? 0.5 : 0.8; }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('battery'); if (p) bs.ctx = p;
  go(p && p.step != null ? p.step : bs.step); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
rebuild(); render(); goShot(true); takeLink();
window.BATTERY_LAB = { bs, HD, renderer, camera, skins, load, charger, strip, stack };   // 測試用
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt); HD.tick(dt); syncUi(); GD.tick(dt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[bs.step]());
});
