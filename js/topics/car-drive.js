// 原理圖鑑｜汽車：Countach LP400 的傳動教學模型（離合器、5 速變速箱與同步器、穿過油底殼的傳動軸、盤形齒輪、差速器）
// 車身座標（同 car-lab.js）：1 單位 = 0.1 m；+x 車頭、+y 上、+z 右；原點 = 後軸中心下方地面。曲軸、變速箱各軸沿 x（縱置），差速器與半軸沿 z。
// 佈局（Wikipedia：Lamborghini Countach）：引擎縱置中置，曲軸前端經離合器直接接變速箱；變速箱在兩個座椅之間；
//   傳動軸從變速箱往後穿過引擎油底殼，到後方的差速器 —— 動力先往前、再折返往後。
// 齒比（lambocars）：2.256／1.769／1.310／0.990／0.775，倒檔 2.134，最終傳動比 4.091；離合器 Fichtel & Sachs 乾式單片、液壓操作、片徑 241.3 mm。
// 示意（推測）：變速箱畫成兩軸式（輸入軸與曲軸同軸、輸出軸在下方並直接往後延伸成傳動軸）；盤形齒輪無偏置；差速器為一般開放式（型式查無）。
import * as THREE from 'three';
import { gearGeo } from './tractor-drive.js?v=1140';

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
const alongX = g => g.rotateZ(Math.PI / 2), alongZ = g => g.rotateX(Math.PI / 2);
const shaftX = (r, x0, x1, seg = 12) => alongX(new THREE.CylinderGeometry(r, r, Math.abs(x1 - x0), seg)).translate((x0 + x1) / 2, 0, 0);
const shaftZ = (r, z0, z1, seg = 12) => alongZ(new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), seg)).translate(0, 0, (z0 + z1) / 2);
const pairR = i => { const rI = CDG / (1 + Math.abs(i)); return [rI, CDG - rI]; };   // 輸入軸、輸出軸齒輪節圓半徑（中心距固定）

// mk(geo, kind) → Mesh；kind：gear、shaft、sleeve、disc、plate、static
export function buildCarDrive(parent, mk) {
  const H = { gears: {}, sleeves: {}, free: {} };
  const grp = (x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  // ---- 離合器（引擎前端）：飛輪 → 摩擦片 → 壓板；摩擦片帶動變速箱輸入軸 ----
  const engS = grp(0, CR.y), inS = grp(0, CR.y);
  H.disc = mk(alongX(new THREE.CylinderGeometry(1.2, 1.2, 0.06, 40)).translate(XF + 0.12, 0, 0), 'disc'); inS.add(H.disc);
  H.plateG = new THREE.Group(); engS.add(H.plateG);
  H.plateG.add(mk(alongX(new THREE.CylinderGeometry(1.22, 1.22, 0.08, 40)).translate(XF + 0.22, 0, 0), 'plate'));
  engS.add(mk(alongX(new THREE.CylinderGeometry(1.3, 1.3, 0.32, 40, 1, true)).translate(XF + 0.2, 0, 0), 'static'));   // 離合器蓋（跟飛輪轉）
  H.bearing = mk(alongX(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 16)), 'static'); H.bearing.position.set(XF + 0.45, CR.y, 0); parent.add(H.bearing);
  inS.add(mk(shaftX(0.09, XF + 0.05, X_GB1), 'shaft'));
  // ---- 5 速＋倒檔：輸入軸齒輪固定，輸出軸齒輪空轉，同步器套筒把其中一個鎖到輸出軸 ----
  const gx = (r, w, x, o) => alongX(gearGeo(r, w, o)).translate(x, 0, 0);
  const outS = grp(0, OUT.y); outS.add(mk(shaftX(0.1, X_GB1 - 0.3, R_CROWN - 0.1), 'shaft'));   // 輸出軸往後延伸＝穿過油底殼的傳動軸
  for (const k of ['1', '2', '3', '4', '5']) {
    const [rI, rO] = pairR(GEAR_I[k]);
    inS.add(H.gears['i' + k] = mk(gx(rI, 0.22, GX[k]), 'gear'));
    const f = grp(0, OUT.y); f.add(H.gears['o' + k] = mk(gx(rO, 0.22, GX[k]), 'gear')); H.free[k] = { g: f, i: GEAR_I[k] };
  }
  const RI = 0.3, RO = RI * Math.abs(GEAR_I.R), RID = 0.25;   // 倒檔：輸入 → 惰輪 → 輸出（多一個惰輪，轉向相反）
  inS.add(H.gears.iR = mk(gx(RI, 0.22, GX.R), 'gear'));
  const fR = grp(0, OUT.y); fR.add(H.gears.oR = mk(gx(RO, 0.22, GX.R), 'gear')); H.free.R = { g: fR, i: GEAR_I.R };
  { // 惰輪位置（y-z 平面）：和兩齒輪中心距分別為 RI + RID、RO + RID
    const a = RI + RID, b = RO + RID, t = (a * a - b * b + CDG * CDG) / (2 * CDG), h = Math.sqrt(Math.max(0, a * a - t * t));
    const idl = grp(0, CR.y - t, h); idl.add(H.gears.idR = mk(gx(RID, 0.22, GX.R), 'gear')); idl.add(mk(shaftX(0.05, GX.R - 0.15, GX.R + 0.15), 'shaft')); H.idlR = idl;
  }
  for (const [k, s] of Object.entries(SLEEVE)) {
    const sl = new THREE.Group(); sl.position.x = s.x; outS.add(sl);
    sl.add(mk(alongX(gearGeo(0.24, 0.13, { teeth: 22 })), 'sleeve'));
    sl.add(mk(alongX(new THREE.TorusGeometry(0.25, 0.03, 8, 28).rotateX(Math.PI / 2)), 'sleeve'));
    H.sleeves[k] = sl;
  }
  // ---- 盤形齒輪＋小齒輪（轉 90°）：傳動軸末端的小齒輪帶動差速器殼上的盤形齒輪 ----
  outS.add(H.gears.pin = mk(alongX(gearGeo(R_PIN, 0.26, { taper: 0.55, teeth: 11 })).translate(R_CROWN - 0.02, 0, 0), 'gear'));
  const carrier = grp(AX.x, OUT.y, 0); H.carrier = carrier;     // 差速器與盤形齒輪和傳動軸同高（無偏置，示意）；半軸再接到輪心
  carrier.add(H.gears.crown = mk(alongZ(gearGeo(R_CROWN, 0.18, { taper: 0.82, teeth: 45 })).translate(0, 0, Z_CROWN), 'gear'));
  carrier.add(mk(alongZ(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 24, 1, true)).translate(0, 0, Z_DIFF), 'static'));
  const spP = new THREE.Group(); spP.position.z = Z_DIFF; carrier.add(spP); H.spiders = [];
  spP.add(mk(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), 'shaft'));
  for (const s of [-1, 1]) { const sp = new THREE.Group(); sp.position.y = s * 0.19; spP.add(sp); sp.add(mk(gearGeo(0.11, 0.1, { taper: 0.6, teeth: 10 }).rotateX(s > 0 ? 0 : Math.PI), 'gear')); H.spiders.push({ g: sp, s }); }
  H.side = {};
  for (const [k, s] of [['L', -1], ['R', 1]]) {   // 半軸齒輪＋半軸（差速器 → 輪心，等速萬向節吸收高低差）
    const hs = grp(AX.x, OUT.y, 0); H.side[k] = { hs };
    hs.add(mk(alongZ(gearGeo(0.16, 0.1, { taper: 0.6, teeth: 14 })).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, Z_DIFF + s * 0.2), 'gear'));
    const z0 = Z_DIFF + s * 0.25, z1 = s * 1.4;
    hs.add(mk(shaftZ(0.08, z0, z1, 10), 'shaft'));
    H.side[k].cv = mk(new THREE.SphereGeometry(0.17, 14, 10), 'static'); H.side[k].cv.position.set(AX.x, OUT.y, z1); parent.add(H.side[k].cv);
    // 外段半軸：內側萬向節（傳動軸高度）→ 輪心
    const a = new THREE.Vector3(AX.x, OUT.y, z1), b = new THREE.Vector3(AX.x, AX.y, s * (TRACK_R / 2 - 0.9)), d = b.clone().sub(a);
    const outer = mk(new THREE.CylinderGeometry(0.08, 0.08, d.length(), 10), 'shaft'); outer.position.copy(a).add(b).multiplyScalar(0.5);
    outer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(outer);
    const cv2 = mk(new THREE.SphereGeometry(0.17, 14, 10), 'static'); cv2.position.copy(b); parent.add(cv2);
  }
  Object.assign(H, { engS, inS, outS });
  // 姿態：a* 為角度（rad，正 = 曲軸轉向；沿 x 的軸 rotation.x = a）；車輪前進為 rotation.z 減少
  H.pose = ({ aEng, aIn, aOut, aHL, aHR, clutch = 1, gear = 'N', shift = 1 }) => {
    engS.rotation.x = aEng; inS.rotation.x = aIn; outS.rotation.x = aOut;
    for (const f of Object.values(H.free)) f.g.rotation.x = -aIn / f.i;   // 輸出軸空轉齒輪：外嚙合反向；倒檔 i 為負，經惰輪同向
    H.idlR.rotation.x = -aIn * RI / RID;
    H.plateG.position.x = (1 - clutch) * 0.08; H.bearing.position.x = XF + 0.45 + (1 - clutch) * 0.1;
    for (const [k, s] of Object.entries(SLEEVE)) { const to = s.to[gear] ?? s.x; H.sleeves[k].position.x += (s.x + (to - s.x) * shift - H.sleeves[k].position.x) * 0.25; }
    carrier.rotation.z = -(aHL + aHR) / 2;
    H.spiders.forEach(sp => { sp.g.rotation.y = sp.s * (aHL - aHR) / 2 * 0.16 / 0.11; });
    H.side.L.hs.rotation.z = -aHL; H.side.R.hs.rotation.z = -aHR;
  };
  H.CDG = CDG;
  return H;
}
