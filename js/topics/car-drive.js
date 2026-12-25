// 原理圖鑑｜汽車：Countach LP400 的傳動教學模型（離合器、5 速變速箱與同步器、穿過油底殼的傳動軸、盤形齒輪、差速器）
// 車身座標（同 car-lab.js）：1 單位 = 0.1 m；+x 車頭、+y 上、+z 右；原點 = 後軸中心下方地面。曲軸、變速箱各軸沿 x（縱置），差速器與半軸沿 z。
// 佈局（Wikipedia：Lamborghini Countach）：引擎縱置中置，曲軸前端經離合器直接接變速箱；變速箱在兩個座椅之間；
//   傳動軸從變速箱往後穿過引擎油底殼，到後方的差速器 —— 動力先往前、再折返往後。
// 齒比（lambocars）：2.256／1.769／1.310／0.990／0.775，倒檔 2.134，最終傳動比 4.091；離合器 Fichtel & Sachs 乾式單片、液壓操作、片徑 241.3 mm。
// 兩軸式（LP400 零件手冊第 16 節：primary shaft ×1、secondary shaft ×1、同步器轂 ×3、同步環 ×6）；檔位是狗腿式，上排 R 2 4、下排 1 3 5。
// 示意（推測）：輸出軸直接往後延伸成傳動軸（手冊另有一對 31／26 齒的傳動齒輪，位置不明，沒有畫）；盤形齒輪無偏置；差速器為限滑式（lambocars、supercarnostalgia），離合器片的片數與排法為示意。
import * as THREE from 'three';
import { gearGeo } from './tractor-drive.js?v=1420';
import * as PG from './part-geo.js?v=1420';
import { merge, box, cyX, cyY, cyZ, seg, pipe, hex } from './car-geo.js?v=1420';

export const GEAR_I = { '1': 2.256, '2': 1.769, '3': 1.310, '4': 0.990, '5': 0.775, R: -2.134, N: 0 };
export const FINAL = 4.091;
export const RW = 3.0;                                          // 3D 後輪心高度 0.30 m（配合車殼模型；計算車速另用 0.32 m，後輪 215/70 VR14，估計值）
export const AX = { x: 0, y: RW };                              // 後軸中心
export const TRACK_R = 15.2;                                    // 後輪距 1,520 mm（lambocars）
export const CR = { y: 4.4 };                                   // 曲軸／輸入軸高度（沿 x，z = 0）
export const OUT = { y: 2.9 };                                  // 輸出軸＝傳動軸高度：從油底殼底部穿過（估計值）
export const EX = 5.0;                                          // 引擎中心（x）；飛輪在 EX + 3.25
const CDG = CR.y - OUT.y;                                       // 變速箱兩軸中心距 1.5
export const XF = EX + 3.25;                                    // 飛輪面
export const GX = { R: 9.5, '5': 10.1, '4': 10.9, '3': 11.5, '2': 12.3, '1': 12.9 };   // 各檔齒輪沿 x
const SLEEVE = { s5R: { x: 9.8, to: { R: 9.62, '5': 9.98 } }, s34: { x: 11.2, to: { '4': 11.02, '3': 11.38 } }, s12: { x: 12.6, to: { '2': 12.42, '1': 12.78 } } };
const X_GB1 = 13.4;                                             // 變速箱前端
const R_CROWN = 1.0, R_PIN = R_CROWN / FINAL, Z_CROWN = 0.3, Z_DIFF = 0;
const pairR = i => { const rI = CDG / (1 + Math.abs(i)); return [rI, CDG - rI]; };   // 輸入軸、輸出軸齒輪節圓半徑（中心距固定）


const TAU = Math.PI * 2, HL = Math.PI, HL1 = TAU;               // 繞 x 軸的件：角 π–2π 是左半（z < 0）
// 繞 x 軸的車削件：pts = [[半徑, x], …]
const latX = (pts, n = 24, o = {}) => PG.turned(pts, 0, { n, ...o });
const latZ = (pts, n = 24, o = {}) => PG.alongZ(latX(pts, n, o));
const ring = (r0, r1, x0, x1, n = 24, o) => latX([[r0, x0], [r1, x0], [r1, x1], [r0, x1]], n, o);
const strip = (p, t) => { const n = p.length, off = p.map((c, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [c[0] - (b[1] - a[1]) / l * t, c[1] + (b[0] - a[0]) / l * t]; }); return [...p, ...off.reverse()]; };
const plateZY = (pts, x0, x1, o = {}) => PG.plate(PG.poly(pts.map(([z, y]) => [-z, y]), o.r || 0), x0, x1, { b: o.b || 0, holes: o.holes });   // 輪廓以 (z, y) 給
const bearing = (r0, r1, w) => { const t = r1 - r0, g = [ring(r0, r0 + t * 0.3, 0, w, 20), ring(r1 - t * 0.3, r1, 0, w, 20)]; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = (r0 + r1) / 2; g.push(new THREE.IcosahedronGeometry(t * 0.26, 0).translate(w / 2, Math.cos(a) * r, Math.sin(a) * r)); } return merge(g); };
// 變速箱齒輪：齒圈＋腹板＋輪轂；dog = ±1 時那一側加接合齒環
const gearX = (r, w, x, { bore = 0.1, dog = 0 } = {}) => { const n = Math.max(12, Math.round(2 * r / 0.052)), g = [PG.plate(PG.teeth(n, r - 0.03, r + 0.028, 0.3, 0.56, 1), -w / 2, w / 2, { b: 0, holes: r > 0.45 ? [PG.circle(r - 0.13, 0, 0, 28)] : [] })];
  if (r > 0.45) g.push(cyX(r - 0.12, -w * 0.2, w * 0.2, 0, 0, 28)); g.push(cyX(Math.min(r * 0.8, bore + 0.13), -w / 2 - 0.03, w / 2 + 0.03, 0, 0, 16));
  if (dog) g.push(PG.plate(PG.teeth(26, 0.255, 0.285, 0.3, 0.6, 1), 0, 0.045, { b: 0 }).translate(dog > 0 ? w / 2 : -w / 2 - 0.045, 0, 0));
  return merge(g).translate(x, 0, 0); };

// mk(geo, kind, 名稱, 零件頁 id, opt) → Mesh；kind：DCOL 的鍵或顏色
export function buildCarDrive(parent, mk) {
  const H = { gears: {}, sleeves: {}, free: {}, forks: {} };
  const grp = (x, y, z = 0, p = parent) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const NL = { outline: false };
  // ==================== 離合器（飛輪 → 摩擦片 → 壓板 → 膜片彈簧 → 蓋；分離軸承從車頭側推） ====================
  const engS = grp(0, CR.y), inS = grp(0, CR.y), X = XF + 0.07;    // X：飛輪的摩擦面
  H.disc = new THREE.Group(); inS.add(H.disc);
  const pads = f => merge(Array.from({ length: 12 }, (_, i) => ring(0.74, 1.2, f, f + 0.028, 72, { a0: i / 12 * TAU + 0.03, a1: (i + 1) / 12 * TAU - 0.03 })));
  H.disc.add(mk(merge(pads(X + 0.004), pads(X + 0.06)), 'disc', '離合器摩擦片', 'clutch'));
  H.disc.add(mk(merge(ring(0.3, 1.16, X + 0.034, X + 0.058, 40), ring(0.1, 0.32, X - 0.02, X + 0.12, 22), ...Array.from({ length: 6 }, (_, i) => cyZ(0.075, -0.15, 0.15, X + 0.046, 0.5, 8).rotateX(i / 6 * TAU))), '#b9c0c8', '摩擦片輪轂與減震彈簧', 'clutch'));
  H.plateG = new THREE.Group(); engS.add(H.plateG);
  H.plateG.add(mk(merge(ring(0.72, 1.22, X + 0.095, X + 0.19, 44), ...[0, 1, 2].map(i => box(0.08, 0.14, 0.2, X + 0.15, 1.24, 0).rotateX(i / 3 * TAU))), 'plate', '壓板', 'clutch'));
  H.dia = new THREE.Group(); H.dia.position.x = X + 0.21; engS.add(H.dia);   // 膜片彈簧：外緣不動，分離時內端往飛輪方向壓（scale.x）
  { const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), at = (r, a, x) => [x, Math.cos(a) * r, Math.sin(a) * r];
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = TAU / 18, w = [[1.12, d * 0.5, 0], [0.84, d * 0.5, 0.05], [0.8, d * 0.4, 0.058], [0.3, d * 0.33, 0.16]]; for (let k = 0; k < 3; k++) { const [r0, h0, x0] = w[k], [r1, h1, x1] = w[k + 1]; for (const [t, s] of [[0.022, 1], [0, -1]]) { const A = at(r0, a - h0, x0 + t), B = at(r0, a + h0, x0 + t), C = at(r1, a + h1, x1 + t), D = at(r1, a - h1, x1 + t); s > 0 ? q(A, D, C, B) : q(A, B, C, D); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); H.dia.add(mk(g, '#6f7f92', '膜片彈簧', 'clutch', NL)); }
  // 離合器蓋：外圈法蘭＋6 段寬腳＋前環，中間留窗
  engS.add(mk(merge(ring(1.24, 1.36, X, X + 0.03, 44), ring(0.62, 1.2, X + 0.33, X + 0.36, 40), ...Array.from({ length: 6 }, (_, i) => ring(1.2, 1.235, X, X + 0.36, 60, { a0: i / 6 * TAU, a1: i / 6 * TAU + 0.5 })), ...Array.from({ length: 12 }, (_, i) => hex([X + 0.03, Math.cos((i + 0.24) / 12 * TAU) * 1.3, Math.sin((i + 0.24) / 12 * TAU) * 1.3], [1, 0, 0], 0.075))), 'static', '離合器蓋', 'clutch'));
  H.bearing = grp(X + 0.46, CR.y); H.bearing.add(mk(merge(ring(0.17, 0.33, -0.05, 0.08, 24), ring(0.15, 0.24, 0.08, 0.3, 20)), '#c9ced5', '分離軸承', 'clutch'));
  // 分離叉與分泵（液壓）：分泵裝在鐘形殼外側，推桿推叉子，叉子推軸承
  H.fork = grp(X + 0.72, CR.y, -1.0); H.fork.add(mk(merge(box(0.09, 0.24, 1.0, -0.06, 0, 0.42), box(0.09, 0.62, 0.12, -0.12, 0, 0.92), box(0.1, 0.2, 0.75, 0, 0, -0.42)), '#7d8894', '分離叉', 'clutch'));
  parent.add(mk(merge(cyX(0.15, X + 0.98, X + 1.55, CR.y, -1.72, 18), cyX(0.05, X + 0.76, X + 1.0, CR.y, -1.72, 8), cyX(0.09, X + 1.55, X + 1.66, CR.y, -1.72, 10), box(0.1, 0.42, 0.34, X + 1.05, CR.y, -1.6)), '#3b4047', '離合器分泵', 'clutch'));
  parent.add(mk(pipe([[X + 1.66, CR.y, -1.72], [X + 2.2, CR.y - 0.1, -1.75], [13.0, 2.2, -1.75], [17.0, 1.9, -1.9], [21.0, 2.4, -2.6], [22.6, 4.3, -2.9]], 0.035, 34, 5), '#2b2f35', '離合器油管（從踏板來）', 'clutch', NL));
  // ==================== 輸入軸、輸出軸（往後延伸穿過油底殼） ====================
  const spline = (r, x0, x1) => PG.plate(PG.teeth(16, r * 0.86, r, 0.42, 0.58, 1), x0, x1, { b: 0 });
  inS.add(mk(merge(spline(0.1, X, X + 0.5), latX([[0, X + 0.4], [0.085, X + 0.4], [0.085, 9.0], [0.14, 9.05], [0.14, X_GB1 - 0.1], [0.1, X_GB1 - 0.08], [0.1, X_GB1 + 0.16], [0, X_GB1 + 0.16]], 20)), 'shaft', '輸入軸', 'gearbox'));
  const outS = grp(0, OUT.y);
  outS.add(mk(merge(latX([[0, X_GB1 + 0.16], [0.1, X_GB1 + 0.16], [0.1, X_GB1 - 0.08], [0.13, X_GB1 - 0.1], [0.13, 9.05], [0.115, 9.0], [0.115, 8.5], [0.18, 8.48], [0.18, 8.32], [0.115, 8.3], [0.115, 1.4], [0.13, 1.3], [0.13, R_CROWN - 0.1], [0, R_CROWN - 0.1]], 20), ...[0, 1, 2, 3, 4, 5].map(i => hex([8.48, Math.cos(i / 6 * TAU) * 0.145, Math.sin(i / 6 * TAU) * 0.145], [1, 0, 0], 0.05)), ...Object.values(SLEEVE).map(k => PG.plate(PG.teeth(20, 0.2, 0.225, 0.45, 0.55, 1), k.x - 0.07, k.x + 0.07, { b: 0 }))), 'shaft', '輸出軸（穿過油底殼往後）', 'gearbox'));
  // ==================== 5 速＋倒檔：輸入軸齒輪固定，輸出軸齒輪空轉，同步器套筒把其中一個鎖到輸出軸 ====================
  const side = { R: 1, '5': -1, '4': 1, '3': -1, '2': 1, '1': -1 };
  for (const k of ['1', '2', '3', '4', '5']) {
    const [rI, rO] = pairR(GEAR_I[k]);
    inS.add(H.gears['i' + k] = mk(gearX(rI, 0.22, GX[k]), 'gear'));
    const f = grp(0, OUT.y); f.add(H.gears['o' + k] = mk(gearX(rO, 0.22, GX[k], { dog: side[k] }), 'gear')); H.free[k] = { g: f, i: GEAR_I[k] };
  }
  const RI = 0.3, RO = RI * Math.abs(GEAR_I.R), RID = 0.25;   // 倒檔：輸入 → 惰輪 → 輸出（多一個惰輪，轉向相反）
  inS.add(H.gears.iR = mk(gearX(RI, 0.22, GX.R), 'gear'));
  const fR = grp(0, OUT.y); fR.add(H.gears.oR = mk(gearX(RO, 0.22, GX.R, { dog: side.R }), 'gear')); H.free.R = { g: fR, i: GEAR_I.R };
  { // 惰輪位置（y-z 平面）：和兩齒輪中心距分別為 RI + RID、RO + RID
    const a = RI + RID, b = RO + RID, t = (a * a - b * b + CDG * CDG) / (2 * CDG), h = Math.sqrt(Math.max(0, a * a - t * t));
    const idl = grp(0, CR.y - t, h); idl.add(H.gears.idR = mk(gearX(RID, 0.22, GX.R, { bore: 0.05 }), 'gear')); idl.add(mk(cyX(0.06, 9.1, GX.R + 0.2, 0, 0, 10), 'shaft', '倒檔惰輪軸', 'gearbox', NL)); H.idlR = idl;
  }
  const RAIL = { s5R: 3.16, s34: 3.4, s12: 3.64 };
  for (const [k, s] of Object.entries(SLEEVE)) {
    const sl = grp(s.x, 0, 0, outS); H.sleeves[k] = sl;
    sl.add(mk(merge(latX([[0.225, -0.09], [0.36, -0.09], [0.36, -0.045], [0.325, -0.04], [0.325, 0.04], [0.36, 0.045], [0.36, 0.09], [0.225, 0.09]], 26)), 'sleeve', '同步器套筒', 'gearbox'));
    outS.add(mk(merge([-1, 1].map(e => ring(0.24, 0.3, e > 0 ? s.x + 0.1 : s.x - 0.125, e > 0 ? s.x + 0.125 : s.x - 0.1, 22))), '#c08a3e', '同步環（銅）', 'gearbox', NL));
    // 撥叉：從左側抱住套筒的溝槽，跟著撥叉軸前後移
    const fk = grp(s.x, 0, 0); H.forks[k] = fk; const y = RAIL[k], arc = Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i / 12 - 0.5) * Math.PI * 1.02; return [Math.cos(a) * 0.335, OUT.y + Math.sin(a) * 0.335]; });
    fk.add(mk(merge(plateZY(strip(arc, 0.1), -0.032, 0.032), plateZY([[-0.42, OUT.y - 0.06], [-0.42, OUT.y + 0.2], [-1.0, y + 0.1], [-1.18, y + 0.1], [-1.18, y - 0.1], [-1.0, y - 0.1]], -0.035, 0.035), ring(0.05, 0.11, -0.16, 0.16, 14).translate(0, y, -1.09)), '#7d8894', '撥叉', 'gearbox'));
    fk.add(mk(cyX(0.052, 9.0 - s.x, 14.0 - s.x, y, -1.09, 10), '#c9ced5', '撥叉軸', 'gearbox', NL));
  }
  // ==================== 殼體（左半）：鐘形殼＋變速箱殼＋軸承座 ====================
  const K = H.case = grp(0, 0), KC = '#aab2ba', sec = [];
  const prof = [[0, 5.42], [-0.6, 5.36], [-0.98, 5.0], [-1.24, 4.5], [-1.36, 3.9], [-1.36, 2.5], [-1.1, 1.95], [-0.6, 1.72], [0, 1.68]], end = prof.concat([[0, OUT.y - 0.26], [-0.26, OUT.y], [0, OUT.y + 0.26], [0, CR.y - 0.26], [-0.26, CR.y], [0, CR.y + 0.26]]);
  const body = [plateZY(strip(prof, 0.075), 9.0, 13.62), plateZY(end, 9.0, 9.12), plateZY(end, 13.5, 13.62)];
  for (let i = 0; i < 6; i++) body.push(plateZY(strip(prof, -0.05), 9.6 + i * 0.68, 9.66 + i * 0.68));
  body.push(plateZY(strip(prof, -0.13), 13.36, 13.5));
  K.add(mk(merge(body), KC, '變速箱殼（左半）', 'gearbox'));
  const bell = latX([[1.56, 8.0], [1.72, 8.0], [1.72, 8.12], [1.6, 8.14], [1.6, 8.75], [1.42, 9.0], [1.3, 9.0], [1.34, 8.94], [1.5, 8.7], [1.5, 8.12]], 44, { a0: HL, a1: HL1 }).translate(0, CR.y, 0);
  K.add(mk(merge(bell, ...[0.12, 0.3, 0.5, 0.7, 0.88].map(f => { const a = HL + f * Math.PI; return hex([8.12, CR.y + Math.cos(a) * 1.66, Math.sin(a) * 1.66], [1, 0, 0], 0.1); }), ...[0.25, 0.42, 0.58, 0.75].map(f => box(0.6, 0.12, 0.05, 8.42, 1.64, 0).rotateX(HL + f * Math.PI).translate(0, CR.y, 0))), KC, '離合器殼（左半）', 'clutch'));
  for (const y of [CR.y, OUT.y]) for (const x of [9.0, 13.5]) K.add(mk(bearing(0.12, 0.26, 0.12).translate(x, y, 0), '#c9ced5', '滾珠軸承', 'gearbox', NL));
  sec.push(box(4.62, 0.075, 0.012, 11.31, 5.383, 0), box(4.62, 0.075, 0.012, 11.31, 1.72, 0), box(0.14, 0.16, 0.012, 8.07, CR.y + 1.64, 0), box(0.6, 0.1, 0.012, 8.44, CR.y + 1.55, 0), box(0.14, 0.16, 0.012, 8.07, CR.y - 1.64, 0), box(0.6, 0.1, 0.012, 8.44, CR.y - 1.55, 0));
  for (const x of [9.06, 13.56]) sec.push(box(0.12, 0.7, 0.012, x, 5.02, 0), box(0.12, 0.98, 0.012, x, (CR.y + OUT.y) / 2, 0), box(0.12, 0.92, 0.012, x, 2.18, 0));
  // ==================== 排檔桿：一檔在左後的狗腿式排列，桿子經選檔指推撥叉軸 ====================
  const GP = { x: 13.0, y: 5.95, dz: 0.24 }; H.GP = GP;
  K.add(mk(merge(cyY(0.34, 5.36, 5.62, GP.x, 0, 18, 0.26), box(0.5, 0.05, 0.8, GP.x, 5.42, -0.05)), '#5b6270', '排檔桿座', 'gearbox'));
  { const T = PG.rect(1.0, 1.3, 0.1); T.holes = [PG.poly([[-0.29, 0.5], [-0.19, 0.5], [-0.19, 0.05], [-0.05, 0.05], [-0.05, 0.5], [0.05, 0.5], [0.05, 0.05], [0.19, 0.05], [0.19, 0.5], [0.29, 0.5], [0.29, -0.5], [0.19, -0.5], [0.19, -0.05], [0.05, -0.05], [0.05, -0.5], [-0.05, -0.5], [-0.05, -0.05], [-0.19, -0.05], [-0.19, -0.5], [-0.29, -0.5]], 0)];
    H.gate = grp(GP.x, GP.y + 0.32); H.gate.add(mk(PG.plate(T, 0, 0.035, { b: 0 }).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1))), '#d6dbe1', '排檔槽板', 'gearbox')); for (const [a, b] of [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.42], [0.55, 0.42]]) K.add(mk(cyY(0.03, 5.36, GP.y + 0.32, GP.x + a, b, 8), '#7d8894', '排檔槽板支柱', 'gearbox', NL)); }
  H.lever = grp(GP.x, 5.6); H.lever.add(mk(merge(cyY(0.045, -0.35, 1.75, 0, 0, 10), new THREE.SphereGeometry(0.1, 12, 8)), '#c9ced5', '排檔桿', 'gearbox'), mk(new THREE.SphereGeometry(0.17, 16, 12).translate(0, 1.82, 0), '#23272c', '排檔頭', 'gearbox'));
  parent.add(mk(merge(box(0.9, 0.08, 0.1, 13.55, 4.98, -0.55), cyX(0.05, 13.2, 14.05, 4.98, -0.55, 8), seg([14.0, 4.98, -0.55], [14.0, 3.7, -1.09], 0.05, 8), box(0.08, 0.7, 0.16, 14.0, 3.4, -1.09)), '#7d8894', '選檔桿與撥指', 'gearbox'));
  // ==================== 盤形齒輪＋小齒輪（轉 90°）與差速器 ====================
  outS.add(H.gears.pin = mk(gearGeo(R_PIN, 0.26, { taper: 0.55, teeth: 11 }).rotateZ(Math.PI / 2).translate(R_CROWN - 0.02, 0, 0), 'gear'));
  const carrier = grp(AX.x, OUT.y, 0); H.carrier = carrier;     // 差速器與盤形齒輪和傳動軸同高（無偏置，示意）
  carrier.add(H.gears.crown = mk(merge(latZ([[0.62, 0.24], [0.98, 0.29], [0.98, 0.38], [0.62, 0.42]], 48), ...Array.from({ length: 45 }, (_, i) => box(0.3, 0.065, 0.07, 0.84, 0, Z_CROWN - 0.07).rotateZ(i / 45 * TAU))), 'gear'));   // 環形，中間套在差速器殼上
  const cg = [latZ([[0.1, 0.44], [0.7, 0.44], [0.7, 0.5], [0.24, 0.52], [0.24, 0.72], [0.1, 0.72]], 32), latZ([[0.1, -0.66], [0.24, -0.66], [0.24, -0.52], [0.52, -0.5], [0.52, -0.44], [0.1, -0.44]], 28), ...[0, 1].map(i => box(0.09, 0.36, 0.92, i ? 0.48 : -0.48, 0, 0)), ...Array.from({ length: 8 }, (_, i) => hex([Math.cos(i / 8 * TAU) * 0.62, Math.sin(i / 8 * TAU) * 0.62, 0.5], [0, 0, 1], 0.1))];
  carrier.add(mk(merge(cg), '#8d96a3', '差速器殼（開窗）', 'diff'));
  // 限滑：兩側各一疊離合器片，外片跟差速器殼、內片跟半軸齒輪（片數示意）
  for (const [col, w, r0, r1] of [['#8c5a34', 0, 0.12, 0.4], ['#c9ced5', 1, 0.12, 0.44]]) carrier.add(mk(merge([-1, 1].flatMap(e => [0, 1, 2].map(i => { const z = e * (0.272 + (2 * i + w) * 0.027); return latZ([[r0, z - 0.011], [r1, z - 0.011], [r1, z + 0.011], [r0, z + 0.011]], 26); }))), col, '限滑離合器片', 'diff', NL));
  const spP = grp(0, 0, Z_DIFF, carrier); H.spiders = [];
  spP.add(mk(cyX(0.045, -0.5, 0.5, 0, 0, 10), 'shaft', '行星齒輪軸', 'diff'));
  for (const s of [-1, 1]) { const sp = grp(s * 0.19, 0, 0, spP); sp.add(mk(gearGeo(0.11, 0.1, { taper: 0.6, teeth: 10 }).rotateX(s > 0 ? 0 : Math.PI).rotateZ(-Math.PI / 2), 'gear', '行星小齒輪', 'diff')); H.spiders.push({ g: sp, s }); }
  // ==================== 半軸：半軸齒輪 → 內側等速萬向節 → 軸 → 外側等速萬向節 → 輪轂 ====================
  H.side = {}; const CVR = 0.36, zi = 1.42, zo = TRACK_R / 2 - 1.55;
  const cup = s => merge(latZ([[0.06, -0.24], [CVR, -0.24], [CVR, 0.1], [CVR - 0.07, 0.14], [CVR - 0.07, -0.05], [0.06, -0.05]], 24), ...Array.from({ length: 6 }, (_, i) => hex([Math.cos(i / 6 * TAU) * 0.27, Math.sin(i / 6 * TAU) * 0.27, -0.24], [0, 0, -1], 0.08))).applyMatrix4(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI));
  const boot = latZ([[0.3, 0.13], [0.33, 0.16], [0.25, 0.2], [0.29, 0.25], [0.2, 0.29], [0.24, 0.34], [0.15, 0.38], [0.17, 0.43], [0.1, 0.46], [0.1, 0.5], [0.06, 0.5], [0.06, 0.13]], 20);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sd = k === 'L' ? '左' : '右', hs = grp(AX.x, OUT.y, 0);
    hs.add(mk(gearGeo(0.16, 0.1, { taper: 0.6, teeth: 14 }).rotateX(Math.PI / 2).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, Z_DIFF + s * 0.2), 'gear', sd + '半軸齒輪', 'diff'));
    hs.add(mk(merge(cyZ(0.08, Math.min(s * 0.25, s * (zi - 0.2)), Math.max(s * 0.25, s * (zi - 0.2)), 0, 0, 14), cup(s).translate(0, 0, s * zi)), '#8d96a3', sd + '內側等速萬向節', 'diff'));
    const a = new THREE.Vector3(AX.x, OUT.y, s * zi), b = new THREE.Vector3(AX.x, AX.y, s * zo), d = b.clone().sub(a), Ln = d.length();
    const outer = grp(a.x, a.y, a.z), spin = grp(0, 0, 0, outer); outer.rotation.x = Math.atan2(-d.y, d.z);   // 本地 +z 指向輪心
    spin.add(mk(latZ([[0, 0.02], [0.075, 0.02], [0.075, 0.9], [0.1, 1.0], [0.1, Ln - 1.0], [0.075, Ln - 0.9], [0.075, Ln - 0.02], [0, Ln - 0.02]], 16), 'shaft', sd + '半軸', 'diff'));
    spin.add(mk(merge(boot.clone(), boot.clone().rotateY(Math.PI).translate(0, 0, Ln)), '#2b2f35', '防塵套', 'diff'));
    const hub = grp(b.x, b.y, b.z); hub.add(mk(merge(cup(-s), cyZ(0.12, Math.min(0, s * 0.7), Math.max(0, s * 0.7), 0, 0, 14)), '#8d96a3', sd + '外側等速萬向節', 'diff'));
    H.side[k] = { hs, spin, hub, s, outer };
  }
  // 差速器外殼（下半，鎖在油底殼後面；上半切開）
  const lo = { a0: Math.PI / 2, a1: Math.PI * 1.5 };
  H.dcase = grp(AX.x, OUT.y, 0); H.dcase.add(mk(merge(latZ([[1.12, -0.42], [1.22, -0.42], [1.22, 0.56], [1.12, 0.56]], 44, lo), latZ([[0.36, -0.72], [0.42, -0.72], [0.46, -0.6], [1.22, -0.5], [1.22, -0.4], [0.46, -0.5], [0.36, -0.5]], 44, lo), latZ([[0.36, 0.86], [0.42, 0.86], [0.46, 0.74], [1.22, 0.64], [1.22, 0.54], [0.46, 0.64], [0.36, 0.64]], 44, lo), latX([[0.2, 1.1], [0.42, 1.1], [0.36, 1.5], [0.36, 1.86], [0.6, 1.88], [0.6, 2.0], [0.2, 2.0]], 28, lo), ...[-0.6, 0, 0.6].map(x => box(0.06, 0.4, 1.0, x, -1.22 + Math.abs(x) * 0.3, 0.07))), '#aab2ba', '差速器外殼（下半）', 'diff'));
  for (const z of [-0.68, 0.66]) H.dcase.add(mk(bearing(0.24, 0.36, 0.14).rotateY(-Math.PI / 2).translate(0, 0, z), '#c9ced5', '差速器軸承', 'diff', NL));
  H.dcase.add(mk(merge(...[-1, 1].map(e => box(0.1, 0.012, 1.0, e * 1.17, 0.004, 0.07)), box(0.9, 0.012, 0.16, 1.55, 0.004, 0.28), box(0.9, 0.012, 0.16, 1.55, 0.004, -0.28)), '#c4604a', '剖切面', 'diff', NL));
  K.add(mk(merge(sec), '#c4604a', '剖切面', 'gearbox', NL));
  Object.assign(H, { engS, inS, outS });
  // 姿態：a* 為角度（rad，正 = 曲軸轉向；沿 x 的軸 rotation.x = a）；車輪前進為 rotation.z 減少
  // 排檔槽 [橫向, 前後]：1 檔左後、R 左前（狗腿式）；車身座標 z < 0 是左，x > 0 是前
  const GATE = { R: [-1, 1], '1': [-1, -1], '2': [0, 1], '3': [0, -1], '4': [1, 1], '5': [1, -1], N: [0, 0] };
  H.pose = ({ aEng, aIn, aOut, aHL, aHR, clutch = 1, gear = 'N', shift = 1 }) => {
    engS.rotation.x = aEng; inS.rotation.x = aIn; outS.rotation.x = aOut;
    for (const f of Object.values(H.free)) f.g.rotation.x = -aIn / f.i;   // 輸出軸空轉齒輪：外嚙合反向；倒檔 i 為負，經惰輪同向
    H.idlR.rotation.x = -aIn * RI / RID;
    const rel = 1 - clutch; H.plateG.position.x = rel * 0.07; H.dia.scale.x = 1 - rel * 0.85; H.bearing.position.x = X + 0.46 - rel * 0.13; H.fork.rotation.y = -rel * 0.13;   // 踩下：軸承往飛輪方向推膜片彈簧內端，外緣把壓板拉開
    for (const [k, s] of Object.entries(SLEEVE)) { const to = s.to[gear] ?? s.x; H.sleeves[k].position.x += (s.x + (to - s.x) * shift - H.sleeves[k].position.x) * 0.25; H.forks[k].position.x = H.sleeves[k].position.x; }
    const [gz, gx] = GATE[gear] || GATE.N, L = H.lever.rotation; L.z += (-gx * 0.5 * shift - L.z) * 0.25; L.x += (gz * 0.33 * shift - L.x) * 0.25;
    carrier.rotation.z = -(aHL + aHR) / 2;
    H.spiders.forEach(sp => { sp.g.rotation.x = -sp.s * (aHL - aHR) / 2 * 0.16 / 0.11; });
    for (const [k, a] of [['L', aHL], ['R', aHR]]) { const S = H.side[k]; S.hs.rotation.z = S.spin.rotation.z = S.hub.rotation.z = -a; }
  };
  // 懸吊動時半軸跟著擺：h = 輪心上移（場景單位）；軸長的變化由萬向節吸收（這裡用 scale.z 表示）
  H.setWheel = (k, h) => { const S = H.side[k]; if (S.h === h) return; S.h = h; const dy = AX.y + h - OUT.y, dz = S.s * (zo - zi), L = Math.hypot(dy, dz); S.hub.position.y = AX.y + h; S.outer.rotation.x = Math.atan2(-dy, dz); S.outer.scale.z = L / Math.hypot(AX.y - OUT.y, dz); };
  H.CDG = CDG;
  return H;
}
