// 曳引機：傳動系統教學模型（離合器、變速箱與同步器、差速器、最終減速、煞車）
// 不是實車內構：齒輪比依第 1 節的估計車速反推；外殼用原模型，內部全部程序建立。座標：+x 車頭、+y 上、+z 右，單位同主模型
import * as THREE from 'three';

// ---------- 規格（估計值） ----------
const MOD = 0.03;                                   // 畫齒用的模數（場景單位），只影響外觀
// 12/02 幫手 Y：原本副軸 y −3.15（中心距 0.74），常嚙合副軸齒輪 cin（r 0.44）與 3 檔副軸齒輪下緣到 y −3.6／−3.46，
// 穿出變速箱底（原模型殼內底面 y −3.42，頂面 −1.57、側壁 |z| 0.92，在 x −6.7～−7.7 量得）。
// 副軸抬高到 −2.99（中心距 0.58），常嚙合齒輪等比例縮小（K = 0.44/0.30 不變，副軸轉速讀值不變），cin 下緣 −3.37
export const Y0 = -2.41, YC = -2.99, CD = Y0 - YC;  // 主軸／輸入軸高度、副軸高度、兩軸中心距 0.58
export const R_IN = CD * 15 / 37, R_CM = CD * 22 / 37, K = R_CM / R_IN;   // 常嚙合齒輪：輸入軸 → 副軸（0.235、0.345；比例同原本 0.30 : 0.44）
export const BEVEL = 4, FINAL = 6;                  // 盤形齒輪 ÷ 小齒輪 = 4；最終減速大齒圈 ÷ 小齒輪 = 6
export const GEAR_I = { '1': 7.95, '2': 3.67, '3': 1.99, '4': 1, R: -5.3, N: 0 };   // 變速箱減速比（負號：倒轉）
export const AX_X = -12.83, AX_Y = -2.405;          // 後軸（車輪）中心
// 最終減速（教具照片：右後輪拆下後看得到綠色下垂殼體內的大齒圈）：半軸末端小齒輪 → 輪軸大齒圈，正齒輪外嚙合
// 12/03 幫手 R2（教具影片 walk2_t18–20）：最終減速殼是「下垂式」（drop box）：喇叭管從後橋殼往外、往下接進圓形殼體上方，
// 輪軸凸緣中心比喇叭管（半軸）軸線低約 0.35。原本兩者同高（模型簡化）。車輪中心高度不能變（後輪、擋泥板、地面、農具都以 AX_Y 為準），
// 實車是整個後橋殼（差速器）比車輪中心高；但本模型的後橋殼是原模型網格，差速器上方緊貼舉升器殼（殼頂內面 y ≈ −1.57，
// 盤形齒輪頂已在 −1.685），差速器沒有空間抬高 0.35（試過：盤形齒輪頂穿出殼頂、撞到舉升器殼）。
// 所以差速器、盤形齒輪、主軸錐齒輪都不動（y = AX_Y），改成兩支半軸從差速器往外「微微上斜」TILT（約 5°），
// 到外端小齒輪時比輪軸高 DROP；喇叭管、煞車鼓、蹄片、鼓蓋都沿同一條斜軸。車輪、大齒圈、輪軸凸緣仍在 AX_Y（後輪、擋泥板、地面、農具不變）。
// 差速器仍在車輪前方 0.91（DIFF_X 不變），兩齒輪中心距變成 √(0.91² + 0.35²) ≈ 0.975：小齒輪、大齒圈依 FINAL = 6 等比例放大（減速比不變）。
// （簡化：實車半軸是水平的，差速器比車輪高；斜軸只為了在不改原模型後橋殼的情況下做出下垂式殼體的高低差）
export const DROP = 0.35, HY = AX_Y;                  // DROP：外端小齒輪比輪軸高多少；HY：差速器中心高度（= 輪軸高度）
const HD = 0.91;                                      // 差速器在車輪軸心前方的水平距離（不變）
export const R_FP = Math.hypot(HD, DROP) / (1 + FINAL), R_BULL = R_FP * FINAL;   // 小齒輪 0.139、大齒圈 0.836（場景單位）
export const DIFF_X = AX_X + HD;                      // 差速器與半軸在車輪軸心前方 0.91
const pairR = i => { const rc = CD / (1 + Math.abs(i) / K); return [rc, CD - rc]; };   // 副軸齒輪、主軸齒輪節圓半徑（中心距固定）
const GX = { in: -6.85, '3': -7.7, '2': -8.5, '1': -9.3, R: -10.0 };   // 各齒輪沿 x 的位置
const SLEEVE = { s34: { x: -7.3, to: { '4': -7.07, '3': -7.53 } }, s12: { x: -8.9, to: { '2': -8.67, '1': -9.13 } }, sR: { x: -10.38, to: { R: -10.17 } } };
// PTO（動力輸出軸）：引擎側齒輪 → 變速箱右側的 PTO 傳動軸 → 後方減速齒輪 → 後方花鍵輸出軸
// 實車：引擎 1,970 rpm 時 PTO 540 rpm（TractorData），總減速比 1,970 ÷ 540 ≈ 3.65；額定 2,400 rpm 時 PTO 約 658 rpm。
// 齒輪半徑（場景單位，示意）：rA + rB、rC + rD 是兩對軸的中心距（不變），只調後段比例讓總比 = (rB/rA)(rD/rC) ≈ 3.65
// xF、xR（干涉檢查 12/02）：原本 -6.6、-14.45，齒輪 A/B 正好卡在離合器殼後壁（x -6.62）裡、齒輪 D 的前端面插進後殼壁（x -14.39）；
// 前對移到壁後、常嚙合齒輪前面的空隙（-6.75～-6.63），後對往後 0.02
// z（12/02 幫手 Y）：原本 z 0.75、rB 0.55，齒輪 B 外緣到 z 1.30，穿出變速箱側壁（殼內 |z| 0.92）與底部圓角；齒輪 C 側面碰後方 PTO 箱體。
// 改成 PTO 軸 z 0.45（副軸跟著抬高到 −2.99），半徑由中心距算：前對 rA = rB（1 : 1，各 0.367），後對 rD/rC = 3.65（0.115、0.420），
// 總比仍 3.65；B 外緣 z 0.85、下緣 y −3.39，在殼內
const PTO_Z = 0.45, PTO_OUTY = -2.7, PTO_S1 = 1, PTO_S2 = 3.65 / PTO_S1;
const PTO_DF = Math.hypot(Y0 - YC, PTO_Z), PTO_DR = Math.hypot(PTO_OUTY - YC, PTO_Z);   // 兩對齒輪的中心距
export const PTO = { y: YC, z: PTO_Z, rA: PTO_DF / (1 + PTO_S1), rB: PTO_DF * PTO_S1 / (1 + PTO_S1), rC: PTO_DR / (1 + PTO_S2), rD: PTO_DR * PTO_S2 / (1 + PTO_S2), outY: PTO_OUTY, xF: -6.69, xR: -14.47, xDog: -13.9 };
PTO.i = (PTO.rB / PTO.rA) * (PTO.rD / PTO.rC);
// 後輪距加寬（使用者 11/26 回報：原模型後輪貼著後橋殼，實車後橋喇叭管明顯較長，照片 2a924eca、317d339c、5ad3db7a）：
// 原模型後輪距（輪胎中心）8.4 單位 ≈ 1.29 m，是 Fiat 640 可調範圍 1.30–1.99 m（TractorData）的最小值；
// 教具照片右側拆掉車輪後看得到一段長喇叭管，末端才是下垂式最終減速殼。改成約 1.75 m（估計值）：每側往外 1.5 單位（0.23 m）。
// tractor-model.js 的 dress() 用同一個值把後輪、擋泥板往外移；這裡把最終減速殼、大齒圈、半軸往外移，中間補喇叭管
export const TRACK_DZ = 1.5;
export const CHAIN_Z = 2.3 + TRACK_DZ - 0.35;   // 限位鏈吊耳（殼體內側面外 0.07）
const Z_DRUM = 1.55, Z_HUB = 2.3 + TRACK_DZ, R_CROWN = 0.72, R_PIN = R_CROWN / BEVEL;
export const TILT = Math.asin(DROP / Z_HUB);            // 半軸上斜角（約 5.3°）：沿半軸距差速器 Z_HUB 處正好高 DROP
// 斜軸上的點：沿半軸距差速器 d（帶正負號，+ 右）→ 車身座標；tiltG：沿 z 建好的幾何（以差速器中心為原點）轉到斜軸上
export const onAxle = d => new THREE.Vector3(DIFF_X, AX_Y + Math.abs(d) * Math.sin(TILT), d * Math.cos(TILT));
const tiltG = (g, s) => g.rotateX(-s * TILT).translate(DIFF_X, AX_Y, 0);

// 齒輪幾何：圓柱（或錐台）側面依角度做出方齒；軸向沿 y，呼叫端再轉
export function gearGeo(r, w, { taper = 1, inner = false, teeth } = {}) {
  const N = teeth || Math.max(8, Math.round(2 * r / MOD)), h = 1.1 * MOD;
  const g = new THREE.CylinderGeometry(r, r * taper, w, N * 4, 1, inner);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), rad = Math.hypot(x, z); if (rad < 0.3 * r * Math.min(1, taper)) continue;
    const t = (((Math.atan2(z, x) / (2 * Math.PI)) * N) % 1 + 1) % 1, s = (t < 0.5 ? 1 : -1) * (inner ? -1 : 1) * h / 2 * rad / r;
    p.setX(i, x * (1 + s / rad)); p.setZ(i, z * (1 + s / rad));
  }
  g.computeVertexNormals(); return g;
}
// 兩端點之間的連桿：單位長圓柱，每幀依端點重設位置、方向、長度
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
export function rod(parent, mk, r, kind) {
  const m = mk(new THREE.CylinderGeometry(r, r, 1, 8).translate(0, 0.5, 0), kind); parent.add(m);
  m.set = (a, b) => { _d.subVectors(b, a); m.position.copy(a); m.scale.set(1, _d.length(), 1); m.quaternion.setFromUnitVectors(_up, _d.normalize()); };
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 殼體幾何：outline 是以大齒圈中心為原點的凸形輪廓；win = [a0, a1] 時，該角度範圍內的側壁與外圈面板挖空（剖開窗）
// 12/03 Q1b：教具剖切的切口（紅條）與蓋板。tractor-lab 依「剖開且不在駕駛模式」切換：cutOnly 只在剖開時顯示、cutCloser 只在不剖開時顯示
const cutOnly = m => { m.userData.cutOnly = true; return m; };
const closer = m => { m.userData.cutCloser = true; m.visible = false; return m; };
// only = true（12/03 Q1b）：反過來只留窗內那一段 → 窗的蓋板（駕駛模式、剖切關閉時補上）
const inWin = (a, win) => win && a > win[0] && a < win[1];
function wallGeo(outline, depth, win, only = false) {
  const pts = outline.getSpacedPoints(160), pos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], am = Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2); if (!!inWin(am, win) !== only) continue;
    pos.push(a.x, a.y, -depth / 2, b.x, b.y, -depth / 2, b.x, b.y, depth / 2, a.x, a.y, -depth / 2, b.x, b.y, depth / 2, a.x, a.y, depth / 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function faceGeo(outline, win, holeR = 0.14, rIn = 0.52, flip = false, only = false) {
  const pts = outline.getSpacedPoints(160), pos = [];
  const q = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], aa = Math.atan2(a.y, a.x), ab = Math.atan2(b.y, b.x), am = Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2);
    const [h0x, h0y] = q(aa, holeR), [h1x, h1y] = q(ab, holeR), [m0x, m0y] = q(aa, rIn), [m1x, m1y] = q(ab, rIn);
    const tri = (...v) => pos.push(...(flip ? [...v.slice(0, 3), ...v.slice(6, 9), ...v.slice(3, 6)] : v));
    if (!only) { tri(h0x, h0y, 0, h1x, h1y, 0, m1x, m1y, 0); tri(h0x, h0y, 0, m1x, m1y, 0, m0x, m0y, 0); }   // 內圈（窗內也保留，擋住輪軸軸承）
    if (!!inWin(am, win) !== only) continue;
    tri(m0x, m0y, 0, m1x, m1y, 0, b.x, b.y, 0); tri(m0x, m0y, 0, b.x, b.y, 0, a.x, a.y, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const rotZ = (p, c, a) => { const dx = p.x - c.x, dy = p.y - c.y; return V(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a), p.z); };
// 踏板：共用一根橫軸（變速箱下方），離合器在左、兩個煞車在右；踩下時繞橫軸轉 -0.35 rad
// 橫軸位置對齊原模型踏板的樞軸（x -9.92、y -3.12，由模型外框量得）；曳引機頁用原模型的鍍鉻踏板（opt.modelPedals），這裡只畫橫軸下方的拉臂
export const PED = { piv: V(-9.92, -3.12, 0), pad: V(1.75, 1.1), arm: V(0, -0.35), zC: -1.3, zB: [1.1, 1.3], drumLever: -12.3 + 0.91 };
const alongX = g => g.rotateZ(Math.PI / 2), alongZ = g => g.rotateX(Math.PI / 2);
const shaftX = (r, x0, x1) => alongX(new THREE.CylinderGeometry(r, r, x0 - x1, 12)).translate((x0 + x1) / 2, 0, 0);

// mk(geo, kind) → Mesh；kind：gear（轉動齒輪）、shaft、sleeve、disc（摩擦片）、plate、static（不轉）、shoe（煞車片）
export function buildDrivetrain(parent, mk, opt = {}) {
  const H = { gears: {}, sleeves: {}, shoes: [] };
  const grp = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  // ---- 離合器 ----
  const inS = grp(0, Y0, 0), engS = grp(0, Y0, 0), cnt = grp(0, YC, 0), mainS = grp(0, Y0, 0);
  inS.add(mk(shaftX(0.09, -5.85, -7.05), 'shaft'));
  H.disc = mk(alongX(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 40)).translate(-5.93, 0, 0), 'disc'); inS.add(H.disc);
  H.plateG = new THREE.Group(); engS.add(H.plateG);
  H.plateG.add(mk(alongX(new THREE.CylinderGeometry(0.88, 0.88, 0.1, 40)).translate(-6.03, 0, 0), 'plate'));
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; H.plateG.add(mk(alongX(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8)).translate(-6.16, Math.cos(a) * 0.6, Math.sin(a) * 0.6), 'plate')); }   // 壓板彈簧
  engS.add(mk(alongX(new THREE.CylinderGeometry(0.98, 0.98, 0.04, 40, 1, true)).translate(-6.08, 0, 0), 'static'));   // 離合器蓋（跟飛輪轉）
  H.bearing = mk(alongX(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 16)).translate(-6.4, 0, 0), 'static'); parent.add(H.bearing); H.bearing.position.y = Y0;
  // ---- 變速箱 ----
  const gearX = (r, w, x) => alongX(gearGeo(r, w)).translate(x, 0, 0);
  inS.add(H.gears.in = mk(gearX(R_IN, 0.18, GX.in), 'gear'));
  cnt.add(mk(shaftX(0.06, -6.77, -10.25), 'shaft'));   // 副軸 r 0.06（12/02：中心距縮成 0.58 後，主軸 1 檔齒輪外緣離副軸只剩 0.07）；前端退到 PTO 齒輪 B 後面
  cnt.add(H.gears.cin = mk(gearX(R_CM, 0.18, GX.in), 'gear'));
  H.free = {};
  for (const k of ['3', '2', '1']) { const [rc, rm] = pairR(GEAR_I[k]); cnt.add(H.gears['c' + k] = mk(gearX(rc, 0.18, GX[k]), 'gear'));
    const m = grp(0, Y0, 0); m.add(H.gears['m' + k] = mk(gearX(rm, 0.18, GX[k]), 'gear')); H.free[k] = { g: m, i: GEAR_I[k] }; }
  // 倒檔：副軸齒輪 → 惰輪 → 主軸齒輪（多一個惰輪，轉向相反）
  const RC = 0.115, RM = RC * Math.abs(GEAR_I.R) / K, RI = 0.18;   // RC 0.16 → 0.115（12/02）：中心距 0.58 時 cR + mR 必須 < 0.58 才不互相咬到（現在 0.115 + 0.416）
  cnt.add(H.gears.cR = mk(gearX(RC, 0.18, GX.R), 'gear'));
  const mR = grp(0, Y0, 0); mR.add(H.gears.mR = mk(gearX(RM, 0.18, GX.R), 'gear')); H.free.R = { g: mR, i: GEAR_I.R };
  const d1 = RC + RI, d2 = RM + RI, py = (d1 * d1 - d2 * d2 - CD * CD) / (2 * CD), pz = Math.sqrt(Math.max(0, d2 * d2 - py * py));   // 惰輪位置：和兩齒輪的中心距
  const idl = grp(0, Y0 + py, -pz);   // 惰輪放在左側（-z）：右側有 PTO 軸（12/02 副軸抬高後，放右側會碰到 PTO 軸） idl.add(H.gears.idl = mk(gearX(RI, 0.18, GX.R), 'gear')); idl.add(mk(shaftX(0.05, GX.R + 0.15, GX.R - 0.15), 'shaft'));
  mainS.add(mk(shaftX(0.09, -7.0, DIFF_X + R_CROWN - 0.05), 'shaft'));
  for (const [k, s] of Object.entries(SLEEVE)) {   // 同步器套筒（含花鍵轂），跟主軸轉、沿軸滑動
    const sl = new THREE.Group(); sl.position.x = s.x; mainS.add(sl);
    sl.add(mk(alongX(gearGeo(0.3, 0.14, { teeth: 24 })), 'sleeve'));
    sl.add(mk(alongX(new THREE.TorusGeometry(0.31, 0.035, 8, 32).rotateX(Math.PI / 2)), 'sleeve'));
    H.sleeves[k] = sl;
  }
  // 盤形齒輪與小齒輪（錐齒輪，轉 90°）
  mainS.add(H.gears.pinion = mk(alongX(gearGeo(R_PIN, 0.22, { taper: 0.55, teeth: 12 })).translate(DIFF_X + R_CROWN - 0.02, 0, 0), 'gear'));
  // ---- 差速器 ----
  const carrier = grp(DIFF_X, AX_Y, 0); H.carrier = carrier;
  carrier.add(H.gears.crown = mk(alongZ(gearGeo(R_CROWN, 0.16, { taper: 0.82, teeth: 48 })).rotateY(Math.PI).translate(0, 0, 0.22), 'gear'));   // 盤形齒輪在右側：最終減速外嚙合會反轉一次，這裡再反一次
  carrier.add(mk(alongZ(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 24, 1, true)), 'static'));   // 差速器殼
  const spP = new THREE.Group(); carrier.add(spP); H.spiders = [];
  spP.add(mk(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 8), 'shaft'));   // 十字軸（沿 y）
  for (const s of [-1, 1]) { const sp = new THREE.Group(); sp.position.y = s * 0.2; spP.add(sp); sp.add(mk(gearGeo(0.12, 0.1, { taper: 0.6, teeth: 10 }).rotateX(s > 0 ? 0 : Math.PI), 'gear')); H.spiders.push({ g: sp, s }); }
  H.side = {};
  for (const [k, s] of [['L', -1], ['R', 1]]) {   // 半軸齒輪、半軸、煞車鼓、最終減速（正齒輪）
    const hs = grp(DIFF_X, AX_Y, 0); hs.rotation.x = -s * TILT; H.side[k] = { hs };   // 斜軸：Euler XYZ，每幀設的 rotation.z（半軸轉角）是繞斜過的本地 z 軸轉
    hs.add(mk(alongZ(gearGeo(0.17, 0.1, { taper: 0.6, teeth: 14 })).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, s * 0.2), 'gear'));
    hs.add(mk(alongZ(new THREE.CylinderGeometry(0.07, 0.07, Z_HUB - 0.2, 10)).translate(0, 0, s * (Z_HUB + 0.2) / 2), 'shaft'));
    hs.add(mk(alongZ(new THREE.CylinderGeometry(0.55, 0.55, 0.22, 32, 1, true)).translate(0, 0, s * Z_DRUM), 'gear'));   // 煞車鼓（跟半軸轉）
    hs.add(mk(alongZ(new THREE.RingGeometry(0.07, 0.55, 32)).rotateX(Math.PI / 2).translate(0, 0, s * (Z_DRUM - 0.11)), 'gear'));
    hs.add(H.side[k].fp = H.gears['fp' + k] = mk(alongZ(gearGeo(R_FP, 0.24, { teeth: 9 })).translate(0, 0, s * Z_HUB), 'gear'));   // 最終減速小齒輪（在半軸末端）
    const shoes = new THREE.Group(); shoes.position.copy(onAxle(s * Z_DRUM)); shoes.rotation.x = -s * TILT; parent.add(shoes);   // 煞車蹄片（不轉，踩煞車時向外撐開）
    for (const a of [0, Math.PI]) { const sh = mk(alongZ(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 16, 1, true, a + 0.3, Math.PI - 0.6)), 'shoe'); shoes.add(sh); H.shoes.push({ m: sh, k, a: a + Math.PI / 2 }); }
    // 大齒圈與輪軸（跟車輪轉）：外側灰色輪軸凸緣盤＋8 根螺栓，車輪就鎖在這裡
    const bull = grp(AX_X, AX_Y, s * Z_HUB); H.side[k].bull = bull;
    bull.add(H.gears['bull' + k] = mk(alongZ(gearGeo(R_BULL, 0.22, { teeth: 54 })), 'gear'));
    // 右側大齒圈齒尖漆黃（教具影片 walk2_t18–19：開窗裡的大齒圈齒頂一圈黃色）：同一齒形略放大，只留外圈（半徑 > R_BULL − 0.01）的三角形
    if (k === 'R') { const tg = alongZ(gearGeo(R_BULL + 0.004, 0.226, { teeth: 54 })).toNonIndexed(), tp = tg.attributes.position, keep = [];
      for (let i = 0; i < tp.count; i += 3) { let ok = true; for (let j = 0; j < 3; j++) if (Math.hypot(tp.getX(i + j), tp.getY(i + j)) < R_BULL - 0.01) ok = false; if (ok) for (let j = 0; j < 3; j++) keep.push(tp.getX(i + j), tp.getY(i + j), tp.getZ(i + j)); }
      const tip = new THREE.BufferGeometry(); tip.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); tip.computeVertexNormals();
      bull.add(H.bullTipR = mk(tip, 'tip')); }
    bull.add(mk(alongZ(new THREE.CylinderGeometry(0.5, 0.5, 0.26, 28)), 'gear'));
    bull.add(mk(alongZ(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 12)).translate(0, 0, s * 0.3), 'shaft'));
    // 輪軸凸緣：緊貼殼體外側蓋（0.28）外面，車輪輪心盤內面（原模型量得，Z_HUB + 0.35）直接鎖在凸緣上；螺栓穿過輪心盤
    const FZ = s * 0.32;
    bull.add(mk(alongZ(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 40)).translate(0, 0, FZ), 'flange'));
    bull.add(mk(alongZ(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 28)).translate(0, 0, FZ + s * 0.06), 'flange'));
    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2; bull.add(mk(alongZ(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 6)).translate(Math.cos(a) * 0.6, Math.sin(a) * 0.6, FZ + s * 0.08), 'shaft')); }
    // 下垂式殼體（綠）：包住小齒輪與大齒圈的跑道形外殼；右側和教具一樣在上前方開一個窗
    // 12/03 R2：殼體外徑 Rb 維持 0.95（殼頂 y −1.455，右擋泥板下緣 −1.40 坐在上面）；小齒輪那一端（半徑 Rp）轉到大齒圈中心的前上方 th（下垂式）
    const Rb = 0.95, Rp = R_FP + 0.3, d = R_FP + R_BULL, th = Math.atan2(DROP, HD), px = d * Math.cos(th), py = d * Math.sin(th), t = Math.asin((Rb - Rp) / d);
    const outline = new THREE.Shape();
    outline.absarc(0, 0, Rb, Math.PI / 2 - t + th, 3 * Math.PI / 2 + t + th, false); outline.absarc(px, py, Rp, -Math.PI / 2 + t + th, Math.PI / 2 - t + th, false);
    // 兩側都用這個殼體（加寬後輪距後原模型沒有左側殼體可用）；右側和教具一樣開窗，左側封閉
    const caseG = grp(AX_X, AX_Y, s * Z_HUB); H.side[k].case = caseG;
    caseG.add(mk(new THREE.BoxGeometry(0.2, 0.2, 0.1).translate(-13.1 - AX_X, -2.5 - AX_Y, s * (CHAIN_Z - Z_HUB + 0.03)), 'case'));   // 限位鏈吊耳（tractor-lab HK.CA，推測）
    // 喇叭管（綠，後橋殼 → 最終減速殼）：繞半軸，從煞車鼓外蓋外緣（|z| 1.72）到殼體內側面；靠中間一端擴口接後橋殼。
    // 教具右側喇叭管下半剖開、看得到半軸（照片 2a924eca），這裡右側下方開一道縱向窗＋紅色切面條。管徑由照片比例估計（推測）
    {
      const z0 = 1.72, z1 = Z_HUB - 0.27, prof = [[0.64, z0], [0.64, z0 + 0.06], [0.5, z0 + 0.12], [0.4, z0 + 0.45], [0.36, z0 + 0.75], [0.36, z1 - 0.14], [0.42, z1 - 0.04], [0.42, z1]];
      // 12/03 R2：喇叭管沿半軸的斜軸（tiltG，以差速器中心為原點建好再轉），最後換成殼體群組的本地座標
      const toCase = g => tiltG(g, s).translate(-AX_X, -AX_Y, -s * Z_HUB);
      const ph = k === 'R' ? 0.95 : 0, lath = new THREE.LatheGeometry((s > 0 ? prof : [...prof].reverse()).map(([r, z]) => new THREE.Vector2(r, s * z)), 32, ph, Math.PI * 2 - 2 * ph).rotateX(Math.PI / 2);   // phi = 0 在正下方
      caseG.add(mk(toCase(lath), 'case'));
      if (k === 'R') for (const a of [ph, -ph]) {   // 窗口兩側的切面條
        const zA = z0 + 0.5, zB = z1 - 0.2, y = -Math.cos(a) * 0.37, x = Math.sin(a) * 0.37;
        caseG.add(cutOnly(mk(toCase(new THREE.BoxGeometry(0.05, 0.05, zB - zA).translate(x, y, s * (zA + zB) / 2)), 'cutface')));
      }
      if (k === 'R') caseG.add(closer(mk(toCase(new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, s * z)), 8, -ph, 2 * ph).rotateX(Math.PI / 2)), 'case')));   // 12/03 Q1b：下方縱窗的蓋板
    }
    if (k === 'L') {
      caseG.add(mk(wallGeo(outline, 0.56, null), 'case'));
      caseG.add(mk(faceGeo(outline, null).translate(0, 0, -0.28), 'case'));                   // 外側蓋（法線朝外，-z）
      caseG.add(mk(faceGeo(outline, null, 0.14, 0.52, true).translate(0, 0, 0.28), 'case'));   // 內側（接喇叭管）
    }
    if (k === 'R') {
      // 開窗：角度範圍（rad，從 +x 往上量）。教具照片 0ac49735：窗口在殼體正上方偏前，從前上約 30° 開到正上方再往後一點
      const win = [0.55, 1.95];   // 12/03 R2：影片窗口較大，上緣開到正上方偏後
      caseG.add(mk(wallGeo(outline, 0.56, win), 'case'));
      caseG.add(mk(faceGeo(outline, win, 0.14, 0.52, true).translate(0, 0, 0.28), 'case'));   // 外側蓋（法線朝外）
      caseG.add(mk(faceGeo(outline, null).translate(0, 0, -0.28), 'case'));                   // 內側（接後橋）
      // 窗口兩側的切面漆紅（教具）：外側蓋上一條徑向窄條＋側壁上一條橫跨殼深的窄條
      const op = outline.getSpacedPoints(360), rAt = a => { let best = op[0], bd = 9; for (const p of op) { const d = Math.abs(Math.atan2(p.y, p.x) - a); if (d < bd) { bd = d; best = p; } } return Math.hypot(best.x, best.y); };
      for (const a of win) {
        const ro = rAt(a), c = Math.cos(a), sn = Math.sin(a);
        const strip = cutOnly(mk(new THREE.BoxGeometry(ro - 0.52, 0.045, 0.04).translate((ro + 0.52) / 2, 0, 0).rotateZ(a).translate(0, 0, 0.28), 'cutface')); caseG.add(strip);
        caseG.add(cutOnly(mk(new THREE.BoxGeometry(0.05, 0.05, 0.58).translate(c * ro, sn * ro, 0), 'cutface')));
      }
      // 12/03 Q1b：窗的蓋板（側壁＋外側蓋窗內那一段），駕駛模式、剖切關閉時補上
      caseG.add(closer(mk(wallGeo(outline, 0.56, win, true), 'case')));
      caseG.add(closer(mk(faceGeo(outline, win, 0.14, 0.52, true, true).translate(0, 0, 0.28), 'case')));
    }
  }
  // ---- 撥叉與撥叉軸：跟著同步器套筒滑動（不轉）；排檔桿下端推的就是這些軸 ----
  H.forks = {};
  Object.entries(SLEEVE).forEach(([k, sv], j) => {
    const f = grp(sv.x, 0, 0), rz = (j - 1) * 0.22, FY = -1.65;   // FY：撥叉軸高度（12/02：−1.55 → −1.65，軸頂離殼頂內面 −1.57 留 0.04）
    f.add(mk(shaftX(0.04, 0.9, -0.9).translate(0, FY, rz), 'fork'));                                    // 撥叉軸
    f.add(mk(new THREE.BoxGeometry(0.06, FY - (Y0 + 0.36), 0.06).translate(0, (FY + Y0 + 0.36) / 2, rz), 'fork'));
    f.add(mk(new THREE.TorusGeometry(0.36, 0.03, 6, 20, Math.PI).rotateY(Math.PI / 2).translate(0, Y0, 0), 'fork'));   // 半圈撥叉卡在套筒溝槽
    H.forks[k] = f;
  });
  // ---- PTO ----
  const ptoF = grp(0, PTO.y, PTO.z), ptoR = grp(0, PTO.y, PTO.z), ptoO = grp(0, PTO.outY, 0);
  engS.add(H.gears.ptoA = mk(gearX(PTO.rA, 0.12, PTO.xF), 'gear'));                         // 引擎側（跟飛輪轉）
  ptoF.add(H.gears.ptoB = mk(gearX(PTO.rB, 0.12, PTO.xF), 'gear'));
  ptoF.add(mk(shaftX(0.06, PTO.xF + 0.1, PTO.xDog), 'shaft'));
  ptoR.add(mk(shaftX(0.06, PTO.xDog - 0.02, PTO.xR - 0.1), 'shaft'));
  ptoR.add(H.gears.ptoC = mk(gearX(PTO.rC, 0.14, PTO.xR), 'gear'));
  ptoO.add(H.gears.ptoD = mk(gearX(PTO.rD, 0.14, PTO.xR), 'gear'));
  ptoO.add(mk(shaftX(0.12, PTO.xR + 0.08, -16.3), 'shaft'));                               // 後方輸出軸（伸出後蓋）
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; ptoO.add(mk(new THREE.BoxGeometry(0.6, 0.05, 0.05).translate(-16.0, Math.cos(a) * 0.13, Math.sin(a) * 0.13), 'shaft')); }   // 6 條花鍵
  // 12/03 幫手 S1（影片 walk2_t15–17）：輸出軸從後蓋（x −15.5）伸出的一段套著深色護套，頂上剖開（紅色切口）看得到軸；不轉。尺寸目測（估計值）
  { const pg = grp(0, PTO.outY, 0), GO = 0.6, GX0 = -15.5, GX1 = -15.74, GR = 0.21;
    pg.add(mk(alongX(new THREE.CylinderGeometry(GR, GR, GX0 - GX1, 24, 1, true, Math.PI / 2 + GO, Math.PI * 2 - 2 * GO)).translate((GX0 + GX1) / 2, 0, 0), 'guard'));
    pg.add(mk(alongX(new THREE.LatheGeometry([[0.14, -0.025], [GR + 0.04, -0.025], [GR + 0.04, 0.025], [0.14, 0.025], [0.14, -0.025]].map(([r, y]) => new THREE.Vector2(r, y)), 24)).translate(GX0 - 0.02, 0, 0), 'guard'));   // 後蓋端的凸緣（環，軸 r 0.12 從中間穿過）
    for (const a of [Math.PI / 2 - GO, Math.PI / 2 + GO]) pg.add(cutOnly(mk(new THREE.BoxGeometry(GX0 - GX1, 0.03, 0.03).translate((GX0 + GX1) / 2, GR * Math.sin(a), GR * Math.cos(a)), 'cutface')));
    pg.add(closer(mk(alongX(new THREE.CylinderGeometry(GR, GR, GX0 - GX1, 8, 1, true, Math.PI / 2 - GO, 2 * GO)).translate((GX0 + GX1) / 2, 0, 0), 'guard')));   // 12/03 Q1b：頂上剖口的蓋板
    H.ptoGuard = pg; }
  H.ptoDog = mk(alongX(gearGeo(0.13, 0.14, { teeth: 12 })), 'sleeve'); H.ptoDogG = new THREE.Group(); H.ptoDogG.add(H.ptoDog); ptoF.add(H.ptoDogG); H.ptoDogG.position.x = PTO.xDog + 0.12;
  H.ptoState = { acc: 0, last: null };
  // ---- 煞車鼓外蓋（左側；右側和教具一樣拆開）、兩側背板 ----
  // （12/03 R2：沿半軸的斜軸，見 TILT）
  parent.add(Object.assign(mk(tiltG(alongZ(new THREE.CylinderGeometry(0.64, 0.64, 0.32, 36, 1, true)).translate(0, 0, -Z_DRUM), -1), 'cover')));
  parent.add(mk(tiltG(alongZ(new THREE.CylinderGeometry(0.64, 0.64, 0.03, 36)).translate(0, 0, -Z_DRUM - 0.16), -1), 'cover'));
  for (const s of [-1, 1]) parent.add(mk(tiltG(alongZ(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 36)).translate(0, 0, s * (Z_DRUM - 0.16)), s), 'static'));
  // ---- 差速鎖：右半軸上的撥爪套筒，鎖上時滑向差速器殼，把右半軸和殼鎖在一起 ----
  H.lockG = new THREE.Group(); H.side.R.hs.add(H.lockG);
  H.lockG.add(mk(alongZ(gearGeo(0.16, 0.12, { teeth: 10 })), 'sleeve')); H.lockG.position.z = 0.6;
  H.lockFork = mk(new THREE.BoxGeometry(0.05, 0.5, 0.05).translate(0, 0.33, 0), 'fork'); H.lockFork.position.set(DIFF_X, AX_Y, 0.6); parent.add(H.lockFork);
  // ---- 踏板與連桿 ----
  const pedal = z => { const g = grp(PED.piv.x, PED.piv.y, z);
    if (!opt.modelPedals) {   // 沒有原模型踏板時（首頁封面）：程序畫踏板臂與踏墊
      g.add(mk(new THREE.BoxGeometry(0.08, 1, 0.07).translate(0, 0.5, 0).scale(1, Math.hypot(PED.pad.x, PED.pad.y), 1).rotateZ(-Math.atan2(PED.pad.x, PED.pad.y)), 'pedal'));
      g.add(mk(new THREE.BoxGeometry(0.35, 0.06, 0.28).translate(PED.pad.x, PED.pad.y, 0), 'pedal'));
    }
    g.add(mk(new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(0, -0.2, 0), 'pedal'));
    return g; };
  H.pedC = pedal(PED.zC); H.pedBL = pedal(PED.zB[0]); H.pedBR = pedal(PED.zB[1]);
  parent.add(mk(alongZ(new THREE.CylinderGeometry(0.05, 0.05, PED.zB[1] - PED.zC + 0.3, 10)).translate(PED.piv.x, PED.piv.y, (PED.zB[1] + PED.zC) / 2), 'shaft'));   // 橫軸
  const lev = grp(PED.piv.x, PED.piv.y, -1.62); lev.add(mk(new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(0, -0.2, 0), 'pedal')); H.levBL = lev;   // 左煞車：橫軸帶到左側的臂
  H.rods = { C: rod(parent, mk, 0.03, 'fork'), BL: rod(parent, mk, 0.03, 'fork'), BR: rod(parent, mk, 0.03, 'fork') };
  H.rel = rod(parent, mk, 0.04, 'pedal');   // 離合器分離叉
  Object.assign(H, { inS, engS, cnt, mainS, ptoF, ptoR, ptoO });
  // 姿態更新：a* 為角度（rad）；clutch 0 = 踩下分離、1 = 接合；sleeve：各同步器套筒目前位置（0–1 的插值由呼叫端處理）
  H.pose = ({ aEng, aIn, aMain, aHL, aHR, aWL, aWR, clutch = 1, gear = 'N', shift = 1, brakeL = 0, brakeR = 0, pto = 0, lock = 0 }) => {
    // 踏板角度與連桿
    const pc = -(1 - clutch) * 0.35, pl = -brakeL * 0.22, pr = -brakeR * 0.22;   // 煞車踏板行程 0.22 rad：原本 0.35 時踏板臂（腳踏板下方）會壓進下方的橘色支撐桿（干涉檢查 11/26）
    H.pedC.rotation.z = pc; H.pedBL.rotation.z = pl; H.pedBR.rotation.z = pr; H.levBL.rotation.z = pl;
    const end = (z, a) => rotZ(V(PED.piv.x, PED.piv.y - 0.35, z), V(PED.piv.x, PED.piv.y, z), a);
    const eC = end(PED.zC, pc);
    const fk = rotZ(V(-6.45, -3.55, -1.3), V(-6.45, -2.85, -1.3), (1 - clutch) * 0.25);
    H.rods.C.set(eC, fk); H.rel.set(V(-6.45, -2.85, -1.3), fk);
    const dl = (z, a) => V(PED.drumLever + Math.sin(-a) * 0.2, onAxle(z).y - 0.75, z);   // 煞車臂下端（跟著斜軸上的煞車鼓）
    H.rods.BL.set(end(-1.62, pl), dl(-Z_DRUM, pl)); H.rods.BR.set(end(PED.zB[1], pr), dl(Z_DRUM, pr));
    H.lockG.position.z += ((lock ? 0.36 : 0.6) - H.lockG.position.z) * 0.2; H.lockFork.position.z = H.lockG.position.z;
    const P_ = H.ptoState; if (P_.last === null) P_.last = aEng; const dE = aEng - P_.last; P_.last = aEng;
    if (pto > 0.5) P_.acc += dE;                                                              // 撥爪接合時後段才跟著轉
    ptoF.rotation.x = -aEng * PTO.rA / PTO.rB; ptoR.rotation.x = -P_.acc * PTO.rA / PTO.rB; ptoO.rotation.x = P_.acc / PTO.i;
    H.ptoDogG.position.x += ((pto > 0.5 ? PTO.xDog - 0.05 : PTO.xDog + 0.12) - H.ptoDogG.position.x) * 0.2;
    engS.rotation.x = aEng; inS.rotation.x = aIn; cnt.rotation.x = -aIn / K; mainS.rotation.x = aMain;
    for (const [k, f] of Object.entries(H.free)) f.g.rotation.x = aIn / f.i;     // 沒接合的主軸齒輪：被副軸帶著空轉
    idl.rotation.x = aIn / K * RC / RI;
    H.plateG.position.x = (1 - clutch) * -0.08; H.bearing.position.x = (1 - clutch) * 0.1;
    for (const [k, s] of Object.entries(SLEEVE)) { const to = s.to[gear] ?? s.x; H.sleeves[k].position.x += (s.x + (to - s.x) * shift - H.sleeves[k].position.x) * 0.25; H.forks[k].position.x = H.sleeves[k].position.x; }
    const aC = (aHL + aHR) / 2; carrier.rotation.z = aC;
    H.spiders.forEach(sp => { sp.g.rotation.y = sp.s * (aHL - aHR) / 2 * 0.17 / 0.12; });
    for (const [k, aH, aW] of [['L', aHL, aWL], ['R', aHR, aWR]]) { const S = H.side[k]; S.hs.rotation.z = aH; S.bull.rotation.z = aW; }
    H.shoes.forEach(s => { const b = s.k === 'L' ? brakeL : brakeR; s.m.position.set(Math.cos(s.a) * 0.035 * b, Math.sin(s.a) * 0.035 * b, 0); });
  };
  return H;
}
// 由車輪角度推算各軸角度：forward 時車輪角度為負（和第 1 節的車輪旋轉方向一致）
// 最終減速是外嚙合：半軸（小齒輪）和車輪反向轉；盤形齒輪裝在小齒輪另一側，主軸方向因此和原本相同
export function chain(aWL, aWR) { const aHL = -aWL * FINAL, aHR = -aWR * FINAL; return { aHL, aHR, aMain: (aHL + aHR) / 2 * BEVEL }; }
