// 曳引機 3.1 離合器、3.2 變速箱與同步器：精細教學模型（12/22 幫手 trb）
// 由 tractor-drive.js 的 buildDrivetrain() 呼叫；本檔不 import tractor-drive.js（避免循環），需要的工具由參數傳入。
// 座標：+x 車頭、+y 上、+z 右；單位同主模型（1 單位 ≈ 0.154 m）。
//
// 變速箱：教具 Fiat 311R 為 6 前進 2 倒檔（同系列 312R：6F + 2R、2–26 km/h，Koneviesti）。
// 內部排列查無資料，本頁採同年代小型曳引機常見的「3 速主變速 × 高低速副變速」（推測）：
//   輸入軸 ─(高速段 inH／低速段 inL，由副變速套筒選一)→ 副軸 ─(1、2、3 檔或倒檔)→ 主軸 → 小齒輪
// 齒輪比為教學模型估計值（齒數推測）：6 檔總比 1、1 檔 7.93，額定 2,200 rpm 時車速約 2.7–21.4 km/h，幾何級數約 1.5 倍一檔。
// 12/22 CAD：比值一律用齒數相除，齒輪轉幾圈都不會錯開齒；幾何見 tr-cad.js（載入失敗時留用本檔的程序幾何）。
// 2/3 檔畫成同步器（含鎖環、錐面、滑塊），其餘為撥爪套筒（dog clutch）。教具年代推測沒有同步器，本頁用 2/3 檔說明原理。
import * as THREE from 'three';

const CD = 0.58, Y0 = -2.41, YC = -2.99;   // 同 tractor-drive.js：主軸高度、副軸高度、中心距
const pair = i => [CD / (1 + i), CD * i / (1 + i)];   // 主動、從動節圓半徑（i = 從動 ÷ 主動）
// 副變速（輸入軸 → 副軸）：k = 副軸齒輪 ÷ 輸入軸齒輪。低速 1.70（副軸齒輪 0.365，離 PTO 軸只剩 0.02，不能再大）
export const TEETH = { inH: 51, cH: 25, inL: 30, cL: 51, m1: 56, c1: 12, m2: 40, c2: 13, m3: 51, c3: 25, mR: 37, cR: 12, idl: 22 };   // 推測（311R 齒數查無資料）
export const RANGE = { H: TEETH.cH / TEETH.inH, L: TEETH.cL / TEETH.inL };
// 主變速（副軸 → 主軸）：g = 主軸齒輪 ÷ 副軸齒輪；倒檔經惰輪
export const MAIN = { '1': TEETH.m1 / TEETH.c1, '2': TEETH.m2 / TEETH.c2, '3': TEETH.m3 / TEETH.c3, R: TEETH.mR / TEETH.cR };
// 檔位 → [副變速, 主變速]
export const SEL = { '1': ['L', '1'], '2': ['L', '2'], '3': ['L', '3'], '4': ['H', '1'], '5': ['H', '2'], '6': ['H', '3'], R: ['L', 'R'], R2: ['H', 'R'], N: ['L', null] };
export const R_REAR = 0.62;   // 後輪半徑（m）：12.4-28 外徑約 1,245 mm 的一半。車速、推力、煞車力都用這一個；輪胎壓扁後的滾動半徑再小一點，沒有另外計算
export const GEAR_I = { N: 0 };
for (const [g, [r, m]] of Object.entries(SEL)) if (m) GEAR_I[g] = (m === 'R' ? -1 : 1) * RANGE[r] * MAIN[m];
export const GEAR_KEYS = ['1', '2', '3', '4', '5', '6', 'R', 'R2'];
export const GEAR_NAME = { N: '空檔', '1': '1 檔（低速段 1）', '2': '2 檔（低速段 2）', '3': '3 檔（低速段 3）', '4': '4 檔（高速段 1）', '5': '5 檔（高速段 2）', '6': '6 檔（高速段 3）', R: '倒檔（低速）', R2: '倒檔（高速）' };
export const cntRatio = g => RANGE[(SEL[g] || SEL.N)[0]];   // 輸入軸轉速 ÷ 副軸轉速
// 3D 中目前傳力的齒輪（亮橘色）
export function gearPath(g) {
  const s = SEL[g]; if (!s || !s[1]) return [];
  const on = [s[0] === 'H' ? 'inH' : 'inL', s[0] === 'H' ? 'cH' : 'cL'];
  if (s[1] === 'R') on.push('cR', 'idl', 'mR'); else on.push('c' + s[1], 'm' + s[1]);
  return on;
}
// 離合器：踏板行程 → 壓緊力比例（自由行程 15%，之後在 15–55% 之間放開；估計值）
export const CLP = { free: 0.15, off: 0.55 };
export const clampK = ped => Math.max(0, Math.min(1, 1 - (ped - CLP.free) / (CLP.off - CLP.free)));

// 位置（x）
const X = { inH: -6.85, sRg: -7.12, inL: -7.42, m3: -7.75, s23: -8.04, m2: -8.33, m1: -8.75, s1R: -9.06, mR: -9.37, cntEnd: -9.55, mainFront: -7.56 };
// 套筒：中立位置、各檔位置
export const SLV = {
  sRg: { x: X.sRg, to: { H: X.sRg + 0.13, L: X.sRg - 0.13 } },
  s23: { x: X.s23, to: { '3': X.s23 + 0.13, '2': X.s23 - 0.13 } },
  s1R: { x: X.s1R, to: { '1': X.s1R + 0.13, R: X.s1R - 0.13 } },
};
const slvTarget = (k, g) => { const [r, m] = SEL[g] || SEL.N; const s = SLV[k]; return k === 'sRg' ? s.to[r] : s.to[m] ?? s.x; };

// ---------- 小工具 ----------
const alongX = g => g.rotateZ(Math.PI / 2);
const ringX = (r0, r1, w, seg = 40) => alongX(new THREE.CylinderGeometry(r1, r1, w, seg, 1, true));
const discX = (r0, r1, x, seg = 40) => { const g = new THREE.RingGeometry(r0, r1, seg).rotateY(Math.PI / 2); g.translate(x, 0, 0); return g; };
// 繞 x 軸的旋轉體（pts：[半徑, x]）；輪廓自動排成逆時針，法線才會朝外（描邊靠法線）
const lathe = (pts, seg = 40, ph = 0, len = Math.PI * 2) => { let v = pts.map(([r, x]) => new THREE.Vector2(r, -x)); if (!v[0].equals(v[v.length - 1])) v.push(v[0].clone()); let A = 0; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; A += a.x * b.y - b.x * a.y; } if (A < 0) v = v.reverse(); return alongX(new THREE.LatheGeometry(v, seg, ph, len)); };
const annulus = (r0, r1, xa, xb, seg = 40, ph = 0, len = Math.PI * 2) => lathe([[r0, xa], [r1, xa], [r1, xb], [r0, xb], [r0, xa]], seg, ph, len);
export const EX = { clutch: 0, sync: 0, path: false, t: 0 };   // 3.1、3.2 的拆解程度、動力路徑（tr-trb-steps.js 設定）
function merge(list) {   // 簡單合併（同屬性）：減少網格數
  const pos = [], nor = [], idx = []; let base = 0;
  for (const g0 of list) { const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
function helix(r, len, turns, wire, seg = 6) {   // 螺旋彈簧（沿 +x，從 0 到 len）
  const pts = []; const n = turns * 16;
  for (let i = 0; i <= n; i++) { const a = i / 16 * Math.PI * 2; pts.push(new THREE.Vector3(len * i / n, Math.cos(a) * r, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, seg, false);
}

// ======================= 離合器 =======================
// 乾式單片、螺旋彈簧式（1950 年代常見的 Borg & Beck 型，推測）：
//   飛輪（引擎模型）｜摩擦片（兩面來令片＋扭轉減振彈簧＋花鍵轂）｜壓板｜9 支壓緊彈簧｜離合器蓋（鎖在飛輪上）｜3 支分離槓桿｜分離軸承｜分離叉
// 槓桿比：分離軸承前進 d → 壓板後退 0.657 d（槓桿支點到內端 0.35、到外端 0.23）
const CX = { disc: -5.93, plateF: -5.98, plateB: -6.08, coverB: -6.27, lever: -6.32, brg: -6.405, fork: -6.52 };
export const LEVER = { rIn: 0.2, rPiv: 0.55, rOut: 0.78 };
const BRG_TRAVEL = 0.14;
export function buildClutch(parent, mk0, ex = EX) {
  const C = { parts: [], old: [] }, mk = (g, k) => { const m = mk0(g, k); C.old.push(m); return m; };   // old：CAD 載入後要換掉的網格（tr-cad.js）
  const grp = (rotWith, ox, oz) => { const g = new THREE.Group(); g.position.set(0, Y0, 0); parent.add(g); C.parts.push({ g, rotWith, ox, oz }); return g; };
  // 摩擦片（跟輸入軸轉）
  const disc = C.disc = grp('in', 0.35, 2.2);
  disc.add(mk(ringX(0.5, 0.85, 0.012).translate(CX.disc, 0, 0), 'plate'));                  // 鋼片外緣（波形墊片處，簡化）
  disc.add(mk(alongX(new THREE.CylinderGeometry(0.85, 0.85, 0.016, 48)).translate(CX.disc, 0, 0), 'plate'));
  for (const s of [-1, 1]) {                                                                  // 兩面來令片（摩擦材料）＋ 8 道徑向溝
    disc.add(mk(annulus(0.5, 0.85, CX.disc + s * 0.008, CX.disc + s * 0.03, 48), 'disc'));
  }
  const hub = []; hub.push(alongX(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 20)).translate(CX.disc - 0.02, 0, 0));
  hub.push(alongX(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 28)).translate(CX.disc - 0.03, 0, 0));   // 轂盤
  disc.add(mk(merge(hub), 'plate'));
  const dsp = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.26; dsp.push(helix(0.035, 0.16, 4, 0.01, 5).translate(-0.08, 0, 0).rotateY(Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeRotationX(a)).translate(CX.disc - 0.03, Math.cos(a) * 0.26, Math.sin(a) * 0.26)); }
  disc.add(C.damper = mk(merge(dsp), 'fork'));                                                  // 扭轉減振彈簧（沿切線）
  // 壓板（跟飛輪轉，踩下時後退）
  const plate = C.plate = grp('eng', -0.25, 2.2);
  plate.add(mk(annulus(0.45, 0.88, CX.plateB, CX.plateF, 48), 'plate'));
  const lugs = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 6;
    lugs.push(new THREE.BoxGeometry(0.2, 0.1, 0.12).translate(CX.plateB - 0.08, LEVER.rOut, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(a))); }
  plate.add(mk(merge(lugs), 'plate'));
  // 壓緊彈簧 9 支（一個網格，沿 x 縮放：長度 = 壓板背面到蓋背面）
  const spr = C.spr = grp('eng', -0.6, 2.2); const SL = CX.plateB - CX.coverB;
  const sp = []; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; sp.push(helix(0.055, SL, 5, 0.014).translate(0, Math.cos(a) * 0.66, Math.sin(a) * 0.66)); }
  C.springs = mk(merge(sp), 'fork'); C.springs.position.x = CX.coverB; spr.add(C.springs);
  // 離合器蓋：凸緣鎖在飛輪上、側壁、背面（有槓桿窗口）；右前四分之一切開（教具剖切側）
  const cover = C.cover = grp('eng', -0.95, 2.2);
  const GAP = [Math.PI * 0.4, Math.PI * 1.5];   // 朝 +z 偏上留一個缺口（教具剖切側），看得到壓板與彈簧
  cover.add(mk(merge([annulus(0.95, 1.04, -5.93, -5.9, 48, ...GAP), annulus(0.95, 0.98, CX.coverB, -5.93, 48, ...GAP), annulus(0.42, 0.98, CX.coverB - 0.03, CX.coverB, 48, ...GAP)]), 'static'));
  const cups = []; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; cups.push(alongX(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10)).translate(CX.coverB - 0.03, Math.cos(a) * 0.66, Math.sin(a) * 0.66)); }
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 6;                  // 槓桿支點的吊耳螺栓
    cups.push(new THREE.BoxGeometry(0.12, 0.06, 0.08).translate(CX.lever + 0.03, LEVER.rPiv, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(a))); }
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; cups.push(alongX(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 6)).translate(-5.89, Math.cos(a) * 1.0, Math.sin(a) * 1.0)); }   // 凸緣螺栓
  cover.add(mk(merge(cups), 'static'));
  // 分離槓桿 3 支：支點在蓋上，內端被分離軸承往前推、外端把壓板往後拉
  const lev = C.lev = grp('eng', -1.25, 2.2); C.levers = [];
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 6;
    const ga = new THREE.Group(); ga.rotation.x = a; lev.add(ga);
    const gp = new THREE.Group(); gp.position.set(CX.lever, LEVER.rPiv, 0); ga.add(gp);
    gp.add(mk(merge([new THREE.BoxGeometry(0.05, LEVER.rOut - LEVER.rIn, 0.07).translate(0, (LEVER.rIn + LEVER.rOut) / 2 - LEVER.rPiv, 0),
      alongX(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10)).translate(-0.025, LEVER.rIn - LEVER.rPiv, 0)]), 'fork'));
    C.levers.push(gp); }
  // 分離軸承（不轉）：碳環＋軸承座，沿輸入軸套管前後滑
  const brg = C.brg = new THREE.Group(); brg.position.set(0, Y0, 0); parent.add(brg); C.parts.push({ g: brg, rotWith: null, ox: -1.6, oz: 2.2 });
  brg.add(mk(annulus(0.1, 0.21, CX.brg - 0.05, CX.brg + 0.03, 28), 'brass'));   // 碳環
  brg.add(mk(merge([alongX(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 20)).translate(CX.brg - 0.16, 0, 0),
    alongZ(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8)).translate(CX.brg - 0.16, 0, 0)]), 'static'));                         // 軸承座＋兩側耳軸（分離叉推這裡）
  // 輸入軸前段套管（不轉，固定在離合器殼後壁）
  parent.add(C.quill = mk0(alongX(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 16)).translate(CX.brg - 0.33, Y0, 0), 'static'));
  // 分離叉：橫軸（沿 z，在軸承下方）＋叉臂兩支；外側的拉臂由 tractor-drive.js 的 H.rel 畫
  const FK = C.FK = { x: -6.55, y: -2.85 };
  const fork = C.fork = new THREE.Group(); fork.position.set(FK.x, FK.y, 0); parent.add(fork);
  const arm = FK.y - Y0;   // 負值：叉臂往上
  fork.add(mk(merge([alongZ(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 10)).translate(0, 0, -0.55),
    ...[-1, 1].map(s => new THREE.BoxGeometry(0.05, -arm, 0.04).translate(0, -arm / 2, s * 0.17)),
    new THREE.BoxGeometry(0.05, 0.05, 0.38).translate(0, 0.02, 0)]), 'pedal'));
  C.pose = (aEng, aIn, clutch) => {
    const d = (1 - clutch) * BRG_TRAVEL, th = d / (LEVER.rPiv - LEVER.rIn), p = d * (LEVER.rOut - LEVER.rPiv) / (LEVER.rPiv - LEVER.rIn);
    const e = ex.clutch || 0;
    for (const P of C.parts) { P.g.position.set(P.ox * e, Y0 + 0.35 * e, P.oz * e); if (P.rotWith) P.g.rotation.x = P.rotWith === 'eng' ? aEng : aIn; }
    brg.position.x += d; plate.position.x -= p;
    for (const L of C.levers) L.rotation.z = th;
    C.springs.scale.x = (SL - p) / SL;   // 壓板後退 → 彈簧再被壓短（踏板越踩越重）
    fork.rotation.z = -Math.asin(Math.min(0.9, d / -arm));
    fork.visible = e < 0.05;
  };
  C.leverEnd = clutch => { const d = (1 - clutch) * BRG_TRAVEL, th = -Math.asin(Math.min(0.9, d / -arm)); return [FK, th]; };
  return C;
}
const alongZ = g => g.rotateX(Math.PI / 2);

// ======================= 變速箱 =======================
export function buildGearbox(parent, mk0, gearGeo, ex = EX) {
  const G = { gears: {}, sleeves: {}, forks: {}, free: {}, sync: {}, old: [] }, mk = (g, k) => { const m = mk0(g, k); G.old.push(m); return m; };
  const grp = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const gearX = (r, w, x) => alongX(gearGeo(r, w)).translate(x, 0, 0);
  const shaftX = (r, x0, x1) => alongX(new THREE.CylinderGeometry(r, r, x0 - x1, 14)).translate((x0 + x1) / 2, 0, 0);
  const inS = G.inS = grp(0, Y0, 0), cnt = G.cnt = grp(0, YC, 0), mainS = G.mainS = grp(0, Y0, 0);
  inS.add(mk(shaftX(0.09, -5.85, X.mainFront), 'shaft'));
  inS.add(mk(alongX(gearGeo(0.11, 0.3, { teeth: 10 })).translate(CX.disc - 0.02, 0, 0), 'shaft'));   // 輸入軸前端花鍵（摩擦片轂套在上面）
  cnt.add(mk(shaftX(0.06, -6.77, X.cntEnd), 'shaft'));
  // 副變速：輸入軸上兩個空轉齒輪（高速 inH、低速 inL），副軸上兩個固定齒輪
  for (const [k, x] of [['H', X.inH], ['L', X.inL]]) { const [ri, rc] = pair(RANGE[k]);
    const g = grp(0, Y0, 0); g.add(G.gears['in' + k] = mk(gearX(ri, 0.16, x), 'gear'));
    g.add(mk(alongX(gearGeo(0.2, 0.05, { teeth: 16 })).translate(x + (k === 'H' ? -0.1 : 0.1), 0, 0), 'gear'));   // 撥爪齒圈（套筒咬這裡）
    G.free['in' + k] = { g, w: ri, k: RANGE[k] };
    cnt.add(G.gears['c' + k] = mk(gearX(rc, 0.16, x), 'gear')); }
  // 主變速：副軸固定齒輪 c1–c3，主軸空轉齒輪 m1–m3
  for (const k of ['3', '2', '1']) { const [rc, rm] = pair(MAIN[k]); const x = X['m' + k];
    cnt.add(G.gears['c' + k] = mk(gearX(rc, 0.16, x), 'gear'));
    const g = grp(0, Y0, 0); g.add(G.gears['m' + k] = mk(gearX(rm, 0.16, x), 'gear'));
    const side = k === '3' ? -1 : k === '2' ? 1 : -1;   // 撥爪／同步錐面朝向套筒那一側
    g.add(mk(alongX(gearGeo(0.25, 0.05, { teeth: 22 })).translate(x + side * 0.105, 0, 0), 'gear'));
    if (k !== '1') g.add(mk(lathe([[0.15, x + side * 0.13], [0.19, x + side * 0.13], [0.165, x + side * 0.21], [0.15, x + side * 0.21]], 28), 'gear'));   // 同步錐面（cone）
    G.free['m' + k] = { g, main: MAIN[k] }; }
  // 倒檔：副軸齒輪 → 惰輪（左側）→ 主軸齒輪
  const RC = 0.09, RM = RC * 3.12, RI = 0.17;   // 位置用的節圓半徑（3.12 固定，不跟齒數比改；CAD 齒輪依這個中心距設計）
  cnt.add(G.gears.cR = mk(gearX(RC, 0.16, X.mR), 'gear'));
  { const g = grp(0, Y0, 0); g.add(G.gears.mR = mk(gearX(RM, 0.16, X.mR), 'gear')); g.add(mk(alongX(gearGeo(0.2, 0.05, { teeth: 18 })).translate(X.mR + 0.105, 0, 0), 'gear')); G.free.mR = { g, main: -MAIN.R }; }
  const d1 = RC + RI, d2 = RM + RI, py = (d1 * d1 - d2 * d2 - CD * CD) / (2 * CD), pz = Math.sqrt(Math.max(0, d2 * d2 - py * py));
  const idl = G.idl = grp(0, Y0 + py, -pz); idl.add(G.gears.idl = mk(gearX(RI, 0.16, X.mR), 'gear')); idl.add(mk(shaftX(0.045, X.mR + 0.15, X.mR - 0.15), 'shaft'));
  mainS.add(mk(shaftX(0.09, X.mainFront - 0.02, -11.15), 'shaft'));
  mainS.add(mk(alongX(gearGeo(0.11, 0.24, { teeth: 12 })).translate(X.s23, 0, 0), 'shaft'));    // 主軸花鍵（同步器轂）
  mainS.add(mk(alongX(gearGeo(0.11, 0.24, { teeth: 12 })).translate(X.s1R, 0, 0), 'shaft'));
  // 副變速套筒（在輸入軸上）、1/倒檔套筒（撥爪）：跟軸轉、沿軸滑
  const dogSleeve = (par, x) => { const sl = new THREE.Group(); sl.position.x = x; par.add(sl);
    sl.add(mk(alongX(gearGeo(0.27, 0.14, { teeth: 24 })), 'sleeve'));
    sl.add(mk(merge([annulus(0.2, 0.3, 0.025, 0.07, 32), annulus(0.2, 0.3, -0.07, -0.025, 32), annulus(0.2, 0.28, -0.025, 0.025, 32)]), 'sleeve'));   // 撥叉溝
    return sl; };
  G.sleeves.sRg = dogSleeve(inS, X.sRg); G.sleeves.s1R = dogSleeve(mainS, X.s1R);
  // 2/3 檔同步器（Borg-Warner 鎖環式）：轂（花鍵固定在主軸）、套筒（內齒，滑動）、3 個滑塊、兩個鎖環（黃銅，內錐面）
  // 單獨一組（syG）：拆解時整組往 +z 移出殼外並沿 x 展開
  const syG = G.syG = grp(0, Y0, 0); const S = G.sync; S.off = 0;
  S.hub = mk(merge([alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 24)).translate(0, 0, 0), alongX(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 16))]), 'plate');
  S.hubG = new THREE.Group(); S.hubG.add(S.hub); syG.add(S.hubG);
  S.keys = new THREE.Group(); syG.add(S.keys);
  const ks = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; ks.push(new THREE.BoxGeometry(0.16, 0.05, 0.06).translate(0, 0.25, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(a))); }
  S.keys.add(mk(merge(ks), 'fork'));
  S.sleeve = new THREE.Group(); syG.add(S.sleeve);
  S.sleeve.add(mk(merge([annulus(0.25, 0.32, 0.025, 0.07, 40), annulus(0.25, 0.32, -0.07, -0.025, 40), annulus(0.25, 0.285, -0.025, 0.025, 40)]), 'sleeve'));
  S.sleeve.add(mk(alongX(gearGeo(0.255, 0.14, { teeth: 26, inner: true })), 'sleeve'));
  S.ring = {};
  for (const [k, s] of [['3', 1], ['2', -1]]) { const r = new THREE.Group(); syG.add(r);
    r.add(mk(merge([lathe([[0.15, 0.0], [0.17, 0.0], [0.195, 0.075], [0.175, 0.075]].map(([rr, x]) => [rr, s * x]), 28), alongX(gearGeo(0.245, 0.035, { teeth: 26 })).translate(s * 0.012, 0, 0)]), 'brass'));
    S.ring[k] = r; }
  G.sleeves.s23 = S.sleeve;
  // 撥叉軸與撥叉（不轉，跟套筒滑）
  const FY = -1.65;
  Object.entries(SLV).forEach(([k, sv], j) => {
    const f = grp(sv.x, 0, 0), rz = (j - 1) * 0.22;
    f.add(mk(shaftX(0.04, 0.75, -0.75).translate(0, FY, rz), 'fork'));
    f.add(mk(new THREE.BoxGeometry(0.06, FY - (Y0 + 0.31), 0.06).translate(0, (FY + Y0 + 0.31) / 2, rz), 'fork'));
    f.add(mk(new THREE.TorusGeometry(0.31, 0.022, 6, 24, Math.PI).rotateY(Math.PI / 2).translate(0, Y0, 0), 'fork'));
    f.add(mk(new THREE.BoxGeometry(0.08, 0.1, 0.12).translate(0, FY + 0.08, rz), 'fork'));   // 撥叉軸上的換檔塊（排檔桿下端插這裡）
    G.forks[k] = f;
  });
  // 動力路徑（只在 3.2 顯示）：一條半透明橘線＋沿線移動的小球，永遠畫在最上層
  const pathMat = new THREE.MeshBasicMaterial({ color: '#ff5a00', transparent: true, opacity: 0.55, depthTest: false, depthWrite: false });
  const dotMat = new THREE.MeshBasicMaterial({ color: '#ff3d00', depthTest: false, depthWrite: false });
  G.path = new THREE.Group(); G.path.renderOrder = 20; G.path.visible = false; parent.add(G.path);
  G.pathTube = new THREE.Mesh(new THREE.BufferGeometry(), pathMat); G.pathTube.renderOrder = 20; G.path.add(G.pathTube);
  G.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), dotMat, 14); G.dots.renderOrder = 21; G.path.add(G.dots);
  G.path.traverse(o => { o.raycast = () => {}; o.userData.noPick = true; });
  let pathKey = null, pathPts = null, pathLen = 1;
  const PZ = 0.0;
  const pathOf = g => {
    const [r, m] = SEL[g] || SEL.N; if (!m) return null;
    const xr = r === 'H' ? X.inH : X.inL, xm = X['m' + m] ?? X.mR, pts = [[-5.95, Y0], [xr, Y0], [xr, YC], [xm, YC]];
    if (m === 'R') pts.push([xm, Y0 + py, -pz]); pts.push([xm, Y0], [-11.05, Y0]);
    return pts.map(([x, y, z]) => new THREE.Vector3(x, y, z ?? PZ));
  };
  const _m = new THREE.Matrix4(), _v = new THREE.Vector3();
  G.posePath = (g, show, t) => {
    G.path.visible = !!show; if (!show) return;
    if (pathKey !== g) { pathKey = g; pathPts = pathOf(g);
      G.pathTube.geometry.dispose();
      if (pathPts) { const segs = []; for (let i = 0; i < pathPts.length - 1; i++) { const a = pathPts[i], b = pathPts[i + 1], L = a.distanceTo(b); if (L < 1e-4) continue;
          const c = new THREE.CylinderGeometry(0.035, 0.035, L, 8).translate(0, L / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); c.translate(a.x, a.y, a.z); segs.push(c);
          segs.push(new THREE.SphereGeometry(0.035, 8, 6).translate(b.x, b.y, b.z)); }
        G.pathTube.geometry = merge(segs.map(s => s.index ? s : s)); pathLen = 0; for (let i = 0; i < pathPts.length - 1; i++) pathLen += pathPts[i].distanceTo(pathPts[i + 1]);
      } else G.pathTube.geometry = new THREE.BufferGeometry(); }
    if (!pathPts) { G.dots.count = 0; return; }
    G.dots.count = 14;
    for (let i = 0; i < 14; i++) { let s = (((t * 0.9 + i / 14 * pathLen) % pathLen) + pathLen) % pathLen;
      for (let j = 0; j < pathPts.length - 1; j++) { const L = pathPts[j].distanceTo(pathPts[j + 1]); if (s <= L || j === pathPts.length - 2) { _v.lerpVectors(pathPts[j], pathPts[j + 1], L ? Math.min(1, s / L) : 0); break; } s -= L; }
      G.dots.setMatrixAt(i, _m.makeTranslation(_v.x, _v.y, _v.z)); }
    G.dots.instanceMatrix.needsUpdate = true;
  };
  // 姿態：aReq 輸入軸角（只取增量，空檔時用）、aMain 主軸角、gear 目前檔位、shift 0→1 換檔進度、dt 秒、rate 換檔速度（1/s）；回傳輸入軸實際角度
  // 入檔後由主軸角反推副軸、輸入軸：套筒的內齒要對準撥爪齒，所以相位差固定為整數個齒（n × 齒距）。
  // 換檔前 70% 是同步：副軸（或輸入軸）從原本的轉速平滑變到新檔的轉速，同時把齒對齊；之後套筒才滑進撥爪齒
  // 換檔分三段（同步器）：0–0.35 套筒推鎖環碰錐面、0.35–0.7 錐面摩擦讓轉速一致（套筒被鎖環擋住）、0.7–1 套筒穿過鎖環咬住齒輪的撥爪齒
  const ph = s => s < 0.35 ? s / 0.35 * 0.45 : s < 0.7 ? 0.45 : 0.45 + (s - 0.7) / 0.3 * 0.55;
  G.syncPhase = s => s < 0.35 ? 'push' : s < 0.7 ? 'sync' : s < 1 ? 'lock' : 'done';
  const PD = Math.PI * 2 / 30, PS = Math.PI * 2 / 36;               // 撥爪齒 30、同步器齒 36（一齒的角度）
  const L = { aC: 0, aI: 0, req: null, main: null, gear: null, m: null, r: 'L', nM: 0, eM: 0, rM: 0, nR: 0, eR: 0, rR: 0, wC: 0, wI: 0, wM: 0 }, slv = {};
  const err0 = (dw, rate) => Math.max(-9, Math.min(9, -dw * 0.7 / (2 * Math.max(0.3, rate))));   // 起始誤差：讓誤差以平方遞減時，起始轉速正好等於原本的轉速
  G.pose = (aReq, aMain, gear, shift, dt = 0, rate = 3) => {
    const [r, m] = SEL[gear] || SEL.N, k = RANGE[r], s = m === 'R' ? 1 : -1, g = m ? MAIN[m] : 0, pM = m === '2' || m === '3' ? PS : PD;
    const dReq = L.req === null ? 0 : aReq - L.req; L.req = aReq;
    if (L.main !== null && dt > 1e-4) L.wM = (aMain - L.main) / dt; L.main = aMain;
    if (gear !== L.gear) {
      if (m && m !== L.m) { const e = err0(L.wC - s * g * L.wM, rate); L.nM = Math.round((aMain - (L.aC - e) / (s * g)) / pM); L.eM = L.aC - s * g * (aMain - L.nM * pM); }
      else L.eM = L.rM;
      if (r !== L.r) { const wC = m ? s * g * L.wM : L.wC, e = err0(L.wI + k * wC, rate); L.nR = Math.round((L.aI - e + L.aC * k) / PD); L.eR = L.aI + L.aC * k - L.nR * PD; }
      else L.eR = L.rR;
      L.m = m; L.r = r; L.gear = gear;
      for (const key of Object.keys(SLV)) { const to = slvTarget(key, gear), S0 = slv[key] ||= { to, move: false }; S0.move = to !== S0.to || (S0.move && !S0.in); S0.to = to; S0.in = false; }
    }
    const F = shift < 0.7 ? (1 - shift / 0.7) ** 2 : 0, c0 = L.aC, i0 = L.aI; L.rM = L.eM * F; L.rR = L.eR * F;
    if (m) { L.aC = s * g * (aMain - L.nM * pM) + L.rM; L.aI = -L.aC * k + L.nR * PD + L.rR; }
    else { L.aI += dReq; L.aC = -(L.aI - L.nR * PD - L.rR) / k; }
    if (dt > 1e-4) { L.wC = (L.aC - c0) / dt; L.wI = (L.aI - i0) / dt; }
    const aC = L.aC;
    inS.rotation.x = L.aI; cnt.rotation.x = aC; mainS.rotation.x = aMain;
    for (const f of Object.values(G.free)) {
      if (f.k) f.g.rotation.x = -aC * f.k;                            // 輸入軸空轉齒輪：被副軸帶著
      else f.g.rotation.x = f.main > 0 ? -aC / f.main : aC / -f.main; // 主軸空轉齒輪（倒檔經惰輪同向）
    }
    idl.rotation.x = -aC * TEETH.cR / TEETH.idl;
    const e = ex.sync || 0;
    for (const [key, sv] of Object.entries(SLV)) {
      const S0 = slv[key], f = !S0.move ? 1 : key === 's23' ? ph(shift) : shift < 0.7 ? 0 : (shift - 0.7) / 0.3, want = sv.x + (S0.to - sv.x) * f; if (shift >= 1) S0.in = true;
      if (key === 's23') { S.off += (want - sv.x - S.off) * 0.35; G.forks[key].position.x = sv.x + S.off; G.forks[key].visible = e < 0.05; continue; }
      const sl = G.sleeves[key]; sl.position.x += (want - sl.position.x) * 0.35; G.forks[key].position.x = sl.position.x;
    }
    // 同步器組：整組跟主軸轉。推、同步階段：滑塊跟套筒一起把鎖環推向齒輪錐面，鎖環被摩擦帶著稍微轉開（擋住套筒）；之後套筒穿過鎖環咬住撥爪齒
    syG.rotation.x = aMain;
    const to23 = slvTarget('s23', gear), sel = to23 > X.s23 + 1e-3 ? '3' : to23 < X.s23 - 1e-3 ? '2' : null;
    const kOff = Math.sign(S.off) * Math.min(Math.abs(S.off), 0.055);
    S.sleeve.position.x = S.off + 0.22 * e; S.keys.position.x = kOff - 0.22 * e; S.hubG.position.x = 0;
    for (const [k, s] of [['3', 1], ['2', -1]]) { const R = S.ring[k], pushed = sel === k ? Math.min(1, Math.abs(kOff) / 0.055) : 0;
      R.position.x = s * (0.085 + 0.025 * pushed) + s * 0.45 * e;
      R.rotation.x = sel === k && slv.s23.move && shift < 0.7 ? -PS / 2 * pushed : 0; }   // 擋住時錯開半齒
    S.phase = sel ? slv.s23.move ? G.syncPhase(shift) : 'done' : 'idle';
    // 拆解：整組移到 +z（殼外）並抬高，零件沿 x 拉開；主軸上的 2、3 檔齒輪跟著出來
    syG.position.set(X.s23, Y0 + 0.5 * e, 1.9 * e);
    for (const k of ['3', '2']) G.free['m' + k].g.position.set(k === '3' ? 0.9 * e : -0.9 * e, Y0 + 0.5 * e, 1.9 * e);
    return L.aI;
  };
  return G;
}
