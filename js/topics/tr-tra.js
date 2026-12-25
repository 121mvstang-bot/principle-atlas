// 原理圖鑑｜曳引機 2.3 燃油管線整理（12/22 幫手 tra）
// 使用者：「燃油的管線很亂，可以稍微脫離真實照片，但是把它整理一下。」→ 全部燃油管改成示意走線（非實車走線）：
//   低壓供油（黃）：油箱出油開關 → 右後方三管並排往下 → 泵下方往前 → 輸油泵 → 右後方往上 → 缸頭後端上方橫到左側 → 雙聯柴油濾清器（後 → 前）
//                   → 沿左側往後 → 缸頭後端上方橫回右側 → 噴油泵後端進油接頭。三條低壓管在右後方以管夾夾成一束，平行、不交叉。
//   高壓（洋紅）：噴油泵每缸一個出油閥座（正對剖窗裡的柱塞）→ 直上 → 斜向缸頭 → 由上方接噴油嘴；4 支同形、依序排開。
//   回油（綠）：4 個噴油嘴頂上的回油接頭串成一條回油管 → 前端往上回油箱。
// 原模型（GLB）的 4 支高壓油管與其他長油管（fuel × Noir 的長條連通塊）丟掉。座標：+x 車頭、+y 上、+z 右側（車身座標）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FUEL_COL = { lp: '#e3a812', hp: '#c2337f', ret: '#2f9a5c' };   // 低壓供油、高壓、回油（實際外觀的管色；分色外觀仍是燃油系統色）
export const INJ_X = [-2.91, -3.46, -4.01, -4.56];                          // 噴油嘴（原模型，1–4 缸由前往後）
export const PLG_X = [-3.15, -3.38, -3.61, -3.84];                          // 噴油泵柱塞（tractor-model.js injCut），出油閥座正上方
const ZR = 1.62, YT = 0.57;                                                 // 右側管束所在平面 z、缸頭上方橫越高度
const XA = -5.27, XB = -5.37, XC = -5.47;   // 在油箱後托架（x −5.21～−5.09）後面、電瓶（x < −5.6）前面                                   // 右後方三管（前 → 後）：濾清器 → 噴油泵、油箱 → 輸油泵、輸油泵 → 濾清器
const ZL = -1.6;                                                            // 左側管所在平面 z（雙聯濾清器接頭 z）
export const TANK_TAP = [XB, 0.72, 1.0];                                     // 油箱底出油開關（示意位置）
export const FUEL_ROUTE = {
  // 油箱 → 輸油泵後端接頭（輸油泵 LIFT：x −3.42～−3.12、接頭 y −1.325、z 1.74）
  lp1: [[XB, 0.64, 1.0], [XB, YT, 1.0], [XB, YT, ZR], [XB, -1.62, ZR], [-3.62, -1.62, ZR], [-3.62, -1.325, 1.74], [-3.47, -1.325, 1.74]],
  // 輸油泵前端接頭 → 右後方往上 → 缸頭後端上方 → 左側 → 濾清器後接頭（x −4.795）
  lp2: [[-3.09, -1.36, 1.74], [-3.09, -1.78, 1.74], [-3.3, -1.78, ZR], [XC, -1.78, ZR], [XC, YT, ZR], [XC, YT, ZL], [XC, -0.75, ZL], [-4.98, -0.75, ZL], [-4.98, -0.98, ZL], [-4.8, -0.98, ZL]],   // 左後方下段往前讓開排氣管彎頭,
  // 濾清器前接頭（x −3.125）→ 沿左側往後 → 缸頭後端上方 → 右側 → 噴油泵後端進油接頭
  lp3: [[-3.12, -0.98, ZL], [-2.96, -0.98, ZL], [-2.96, -0.5, ZL], [XA, -0.5, ZL], [XA, YT, ZL], [XA, YT, ZR], [XA, -0.88, ZR], [-4.45, -0.88, ZR], [-4.45, -0.88, 1.32], [-4.2, -0.88, 1.32]],
  hp: PLG_X.map((x, i) => [[x, -0.52, 1.42], [x, -0.22, 1.42], [INJ_X[i], 0.4, 0.82], [INJ_X[i], 0.4, 0.57], [INJ_X[i], 0.24, 0.57]]),
  ret: [[INJ_X[3], 0.3, 0.75], [-2.6, 0.3, 0.75], [-2.6, 0.65, 0.75]],   // 回油管在噴油嘴外側（搖臂蓋 |z| < 0.5），前端在油箱前托架（x −2.81～−2.69）前面往上
};
// 折線 → 圓角管路：每個轉角以同一個彎曲半徑 R（短段時縮小）的圓弧近似（二次貝茲），直段保持直
export function filletCurve(pts, R = 0.09) {
  const P = pts.map(p => new THREE.Vector3(...p)), path = new THREE.CurvePath();
  let cur = P[0].clone();
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], c = P[i], n = P[i + 1], la = c.distanceTo(a), ln = c.distanceTo(n);
    const d = Math.min(R, la * 0.45, ln * 0.45), p0 = c.clone().add(a.clone().sub(c).setLength(d)), p1 = c.clone().add(n.clone().sub(c).setLength(d));
    if (cur.distanceTo(p0) > 1e-4) path.add(new THREE.LineCurve3(cur, p0));
    path.add(new THREE.QuadraticBezierCurve3(p0, c.clone(), p1)); cur = p1;
  }
  path.add(new THREE.LineCurve3(cur, P[P.length - 1]));
  return path;
}
const tube = (pts, r, R) => { const c = filletCurve(pts, R); return new THREE.TubeGeometry(c, Math.max(24, Math.ceil(c.getLength() / 0.03)), r, 8); };
const mat = (name, color) => Object.assign(new THREE.MeshStandardMaterial({ color: new THREE.Color(color) }), { name });
// 回傳要放進 liftpump 群組的網格（順序：低壓 1、2、3 接在 tractor-model 原本 fpipes 的位置；其餘接在後面，名稱見 tractor-lab PART_NAMES.liftpump）
export function fuelLines() {
  const LP = mat('FuelLP', FUEL_COL.lp), HP = mat('FuelHP', FUEL_COL.hp), RT = mat('FuelRet', FUEL_COL.ret), STL = mat('cHROME', '#c9cdd1'), CLP = mat('Clip', '#3a3d42');
  const F = FUEL_ROUTE;
  const lp = ['lp1', 'lp2', 'lp3'].map(k => new THREE.Mesh(tube(F[k], 0.026, 0.1), LP));
  const hp = new THREE.Mesh(mergeGeometries(F.hp.map(p => tube(p, 0.02, 0.08))), HP);
  const retG = [tube(F.ret, 0.016, 0.07)];
  for (const x of INJ_X) retG.push(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8).scale(1, 1.6, 1).rotateX(Math.PI / 2).translate(x, 0.3, 0.65));   // 每支噴油嘴到回油管的短接管
  const ret = new THREE.Mesh(mergeGeometries(retG), RT);
  // 接頭：出油閥座（六角，噴油泵頂）、噴油嘴進油螺帽、回油接頭、噴油泵進油空心螺栓、油箱出油開關
  const fit = [];
  for (const x of PLG_X) fit.push(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6).translate(x, -0.6, 1.42), new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6).translate(x, -0.52, 1.42));
  for (const x of INJ_X) fit.push(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6).translate(x, 0.26, 0.57), new THREE.SphereGeometry(0.03, 10, 8).translate(x, 0.3, 0.75));
  fit.push(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10).rotateZ(Math.PI / 2).translate(-4.16, -0.88, 1.32));
  { // 出油開關：圓座貼著箱底後緣的圓角（圓角中心 x −5.2、y 0.99、半徑 0.3），閥身垂直往下。都停在箱皮外面 0.006，不插進油箱（開窗會看到）
    const [tx, , tz] = TANK_TAP, dx = tx + 0.02 + 5.2, n = new THREE.Vector3(dx, -Math.sqrt(0.09 - dx * dx), 0).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    fit.push(new THREE.CylinderGeometry(0.05, 0.062, 0.06, 14).applyQuaternion(q).translate(-5.2 + n.x * 0.336, 0.99 + n.y * 0.336, tz), new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10).translate(tx, 0.645, tz), new THREE.BoxGeometry(0.14, 0.025, 0.03).translate(tx + 0.06, 0.64, tz)); }
  fit.push(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 6).translate(-2.6, 0.657, 0.75));   // 回油接頭：頂 0.682，箱底 0.69
  const fits = new THREE.Mesh(mergeGeometries(fit), STL);
  // 管夾：右後方三管一束、左側兩處、泵下方一處（深灰色橡膠墊鋼片，示意）
  const clip = [];
  const bundle = (x0, x1, y, z, axis) => { const L = Math.abs(x1 - x0) + 0.09, cx = (x0 + x1) / 2;
    clip.push(axis === 'y' ? new THREE.BoxGeometry(L, 0.05, 0.075).translate(cx, y, z) : new THREE.BoxGeometry(L, 0.075, 0.05).translate(cx, y, z)); };
  for (const y of [0.1, -0.6, -1.2]) bundle(XA, XC, y, ZR, 'y');          // 右後方直立段
  for (const z of [1.2, -0.6, 0.6]) clip.push(new THREE.BoxGeometry(Math.abs(XA - XC) + 0.09, 0.05, 0.075).translate((XA + XC) / 2, YT, z));   // 缸頭上方橫越段
  for (const x of [-3.6, -4.4]) clip.push(new THREE.BoxGeometry(0.05, 0.075, 0.075).translate(x, -0.5, ZL));       // 左側
  for (const x of [-4.2, -4.8]) clip.push(new THREE.BoxGeometry(0.05, 0.24, 0.075).translate(x, -1.7, ZR));         // 泵下方兩管一夾
  const clips = new THREE.Mesh(mergeGeometries(clip), CLP);
  return { lp, rest: [hp, ret, fits, clips] };
}
// 丟掉原模型的長油管：fuel 群組 Noir 材質（tractor-lab 改銀色）網格裡，外框任一邊 > 0.35 的連通塊（4 支高壓油管與 3 條長管），小接頭保留
export function dropGlbFuelPipes(root) {
  const grp = root.getObjectByName('fuel'); if (!grp) return;
  grp.traverse(o => {
    if (!o.isMesh || o.material.name !== 'Noir') return;
    const g = o.geometry, pa = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: pa.count }, (_, i) => i), key = i => `${Math.round(pa.getX(i) * 1e4)},${Math.round(pa.getY(i) * 1e4)},${Math.round(pa.getZ(i) * 1e4)}`;
    const id = new Map(), par = [], vid = new Int32Array(pa.count);
    for (let i = 0; i < pa.count; i++) { const k = key(i); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } vid[i] = id.get(k); }
    const f = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < idx.length; t += 3) { const r0 = f(vid[idx[t]]); par[f(vid[idx[t + 1]])] = r0; par[f(vid[idx[t + 2]])] = r0; }
    const bb = new Map(), v = new THREE.Vector3();
    o.updateMatrixWorld(true); const M4 = root.matrixWorld.clone().invert().multiply(o.matrixWorld);
    for (let i = 0; i < pa.count; i++) { const r0 = f(vid[i]); let b = bb.get(r0); if (!b) bb.set(r0, b = new THREE.Box3()); b.expandByPoint(v.fromBufferAttribute(pa, i).applyMatrix4(M4)); }
    const big = r0 => { const s = bb.get(r0).getSize(v); return Math.max(s.x, s.y, s.z) > 0.35; };
    const keep = []; for (let t = 0; t < idx.length; t += 3) if (!big(f(vid[idx[t]]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    g.setIndex(keep); g.computeBoundingBox(); g.computeBoundingSphere();
  });
}

// 反轉三角形繞向（剖開半殼的內壁：從開口看進去看得到）
const flip = g => { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } const n = g.attributes.normal; for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i]; return g; };
// ======================================================================================================
// 2.5 起動馬達剖面（12/22 幫手 tra）：剖切開著時，馬達本體與電磁開關朝外側（+z）剖開一半，看得到
//   磁場線圈（field coil）繞在磁極（pole shoe）上、電樞（armature）與其槽內繞組、整流子（commutator）與碳刷（brush）、
//   電磁開關（solenoid）的線圈、柱塞（plunger）與主接點、撥叉（shift fork）推小齒輪。尺寸為示意比例（推測）。
// 起動時：柱塞被吸往後（+x）→ 撥叉另一端把小齒輪往前推（−x）咬住齒圈 → 主接點接通 → 電樞轉。座標：starter 群組（x 沿馬達軸，起點 = 飛輪齒圈面）
export function buildStarterDetail({ M, starter, STM, PO, solA, PIN_OUT, cylX, GREY_ST, STEEL }) {
  const RED = '#c22a2a', CU = '#b8733a', IRON2 = '#6f757c', INNER = '#d9c27a', CARBON = '#2a2a2c';
  const X0 = 0.24, X1 = 0.24 + STM.len, R = STM.r, names = [], cut = [];
  const add = (m, sub, par = starter) => { par.add(m); m.userData.cutOnly = true; m.visible = false; names.push([m, 'starter', sub]); cut.push(m); return m; };
  const halfX = (r, len, open = true) => new THREE.CylinderGeometry(r, r, len, 28, 1, open, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);   // 沿 x 的半圓殼，留 z < 0 那半
  // 本體：完整外殼只在不剖切時顯示；剖切時換成半殼（外殼灰黑、內壁淺黃）＋紅色切口
  starter.children[0].userData.cutCloser = true;
  add(M(halfX(R, STM.len).translate((X0 + X1) / 2, 0, 0), GREY_ST, 'electric'), '起動馬達外殼（剖面）');
  add(M(flip(halfX(R - 0.025, STM.len - 0.01)).translate((X0 + X1) / 2, 0, 0), INNER, 'electric', { outline: false }), '起動馬達外殼（剖面）');
  const rim = []; for (const s of [-1, 1]) rim.push(new THREE.BoxGeometry(STM.len, 0.03, 0.02).translate((X0 + X1) / 2, s * (R - 0.012), 0));
  add(M(mergeGeometries(rim), RED, 'electric', { outline: false }), '起動馬達外殼（剖面）');
  // 磁極與磁場線圈：上、下兩極（剖開後看得到的半邊；實機 4 極，推測）
  const pole = [], coil = [];
  for (const s of [-1, 1]) {
    pole.push(new THREE.BoxGeometry(0.42, 0.05, 0.2).translate(0.62, s * 0.2, -0.1));
    for (const dx of [-0.23, 0.23]) coil.push(new THREE.BoxGeometry(0.05, 0.05, 0.2).translate(0.62 + dx, s * 0.205, -0.1));
    coil.push(new THREE.BoxGeometry(0.46, 0.05, 0.04).translate(0.62, s * 0.205, -0.21));
  }
  add(M(mergeGeometries(pole), IRON2, 'electric'), '磁極');
  add(M(mergeGeometries(coil), CU, 'electric'), '磁場線圈');
  // 電樞＋整流子＋軸：一起轉（只在起動時）
  const arm = new THREE.Group(); arm.position.set(0, 0, 0); starter.add(arm);
  add(M(cylX(0.145, 0.46, 24).translate(0.62, 0, 0), IRON2, 'electric'), '電樞鐵芯', arm);
  const bars = []; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; bars.push(new THREE.BoxGeometry(0.5, 0.028, 0.028).translate(0.62, 0.147 * Math.cos(a), 0.147 * Math.sin(a))); }
  add(M(mergeGeometries(bars), CU, 'electric', { outline: false }), '電樞繞組', arm);
  add(M(cylX(0.085, 0.1, 24).translate(0.93, 0, 0), CU, 'electric'), '整流子', arm);
  const seg = []; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; seg.push(new THREE.BoxGeometry(0.1, 0.012, 0.012).translate(0.93, 0.087 * Math.cos(a), 0.087 * Math.sin(a))); }
  add(M(mergeGeometries(seg), '#3b2a1e', 'electric', { outline: false }), '整流子', arm);
  add(M(cylX(0.03, X1 - 0.12, 10).translate((0.12 + X1) / 2, 0, 0), STEEL, 'electric'), '電樞軸', arm);
  // 碳刷（上下兩支壓在整流子上）＋刷握
  const br = [], bh = []; for (const s of [-1, 1]) { br.push(new THREE.BoxGeometry(0.05, 0.06, 0.05).translate(0.93, s * 0.115, 0)); bh.push(new THREE.BoxGeometry(0.07, 0.04, 0.07).translate(0.93, s * 0.17, 0)); }
  add(M(mergeGeometries(br), CARBON, 'electric'), '碳刷'); add(M(mergeGeometries(bh), '#9aa0a6', 'electric'), '刷握');
  // 電磁開關：外殼剖開（朝外）、線圈、柱塞（會動）、主接點銅片（會動）、兩個接線柱
  const sy = (R + 0.11) * Math.sin(solA), sz = (R + 0.11) * Math.cos(solA), SX0 = 0.25, SX1 = 0.75;
  starter.children[3].userData.cutCloser = true;
  const halfS = (r, len) => new THREE.CylinderGeometry(r, r, len, 20, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate((SX0 + SX1) / 2, sy, sz);
  add(M(halfS(0.11, SX1 - SX0), GREY_ST, 'electric'), '電磁開關外殼（剖面）');
  add(M(flip(halfS(0.1, SX1 - SX0 - 0.01)), INNER, 'electric', { outline: false }), '電磁開關外殼（剖面）');
  add(M(mergeGeometries([-1, 1].map(s => new THREE.BoxGeometry(SX1 - SX0, 0.025, 0.02).translate((SX0 + SX1) / 2, sy + s * 0.1, sz))), RED, 'electric', { outline: false }), '電磁開關外殼（剖面）');
  add(M(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 20, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(0.5, sy, sz), CU, 'electric', { outline: false }), '電磁開關線圈');
  const plunger = add(M(cylX(0.05, 0.26, 14).translate(0.37, 0, 0), STEEL, 'electric'), '電磁開關柱塞'); plunger.position.set(0, sy, sz);
  const disc = add(M(cylX(0.075, 0.02, 18).translate(0.7, 0, 0), CU, 'electric'), '主接點銅片'); disc.position.set(0, sy, sz);
  add(M(mergeGeometries([-1, 1].map(s => cylX(0.022, 0.1, 8).translate(SX1 + 0.05, sy + s * 0.05, sz))), '#d0b060', 'electric'), '電磁開關接線柱（電瓶 ＋ ／ 馬達）');
  // 撥叉：一根槓桿，上端掛柱塞前端、下端撥小齒輪後面的套環；支點在中間（每幀依兩端點擺）
  const fork = add(M(new THREE.BoxGeometry(1, 0.035, 0.05), '#8a6d3b', 'electric'), '撥叉');
  const collar = add(M(cylX(0.065, 0.05, 16), STEEL, 'electric'), '小齒輪套環（單向離合器）');
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), XA = new THREE.Vector3(1, 0, 0);
  let spin = 0;
  return {
    names,
    tick(pinX, cranking, run) {
      const e = Math.max(0, Math.min(1, (PIN_OUT - pinX) / PIN_OUT));   // 0 = 小齒輪退回、1 = 完全咬合
      plunger.position.x = 0.07 * e; disc.position.x = 0.03 * e;
      collar.position.set(pinX + 0.08, PO.y, PO.z);
      A.set(0.24 + 0.07 * e, sy - 0.02, sz); B.set(pinX + 0.08, PO.y + 0.04, PO.z);
      D.subVectors(B, A); fork.position.addVectors(A, B).multiplyScalar(0.5); fork.scale.set(D.length(), 1, 1); fork.quaternion.setFromUnitVectors(XA, D.normalize());
      if (cranking && e > 0.9) { spin += 0.35; arm.rotation.x = spin; }   // 主接點接通後電樞才轉；發動後小齒輪退回、電樞停（單向離合器）
      stSeq(cranking ? (e < 0.9 ? 1 : 2) : e > 0.05 ? 3 : run ? 4 : 0);
      return e;
    },
  };
}

// ======================================================================================================
// 2.4 水泵與節溫器剖面（12/22 幫手 tra）：剖切開著時，原模型的水泵殼與節溫器座（cooling 的 Laiton.001、Noir 網格）藏起來，
// 換成朝右（+z）剖開一半的殼：水泵蝸殼裡的離心葉輪（impeller，和風扇同軸同轉速）、節溫器座裡的蠟式節溫器（wax thermostat：
// 蠟丸受熱膨脹、頂著固定的頂桿把閥片往下推離閥座，開度跟 2.4 的暖機模擬）。位置依原模型外框，內部尺寸為示意（推測）。座標：車身座標（P 群組）
export const WP = { x0: -2.27, x1: -1.78, y: -0.63, z: 0, r: 0.3 };     // 水泵蝸殼（軸線同風扇：y −0.62、z 0）
export const TH = { x: -2.15, y0: -0.22, y1: 0.4, z: 0, r: 0.12, seat: 0.12 };   // 節溫器座（直立；上端接銀色上水管彎管 y 0.36）
export function buildCoolDetail({ M, P, cylX }) {
  const BR = '#6e4632', RED = '#c22a2a', INNER = '#d9c27a', WATER = '#7fc8e8', STEEL = '#c3c9d1', CU = '#b8733a', names = [];
  const add = (m, sub, par = P) => { par.add(m); m.userData.cutOnly = true; m.visible = false; names.push([m, 'radiator', sub]); return m; };
  const L = WP.x1 - WP.x0, cx = (WP.x0 + WP.x1) / 2;
  const half = (r, len, open = true) => new THREE.CylinderGeometry(r, r, len, 32, 1, open, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);
  add(M(half(WP.r, L).translate(cx, WP.y, WP.z), BR, 'cooling'), '水泵殼（剖面）');
  add(M(flip(half(WP.r - 0.03, L - 0.02)).translate(cx, WP.y, WP.z), INNER, 'cooling', { outline: false }), '水泵殼（剖面）');
  add(M(new THREE.CircleGeometry(WP.r, 32, Math.PI / 2, Math.PI).rotateY(Math.PI / 2).translate(WP.x0 + 0.005, WP.y, WP.z), BR, 'cooling', { outline: false }), '水泵殼（剖面）');   // 後壁（貼缸體）
  add(M(mergeGeometries([-1, 1].map(s => new THREE.BoxGeometry(L, 0.035, 0.02).translate(cx, WP.y + s * (WP.r - 0.015), 0.005))), RED, 'cooling', { outline: false }), '水泵殼（剖面）');
  // 葉輪：輪轂＋背板＋ 6 片後彎葉片（繞 x 軸轉）
  const imp = new THREE.Group(); imp.position.set(-2.06, WP.y, WP.z); P.add(imp);
  const vg = [cylX(0.06, 0.12, 16), cylX(0.24, 0.025, 32).translate(-0.07, 0, 0)];
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; vg.push(new THREE.BoxGeometry(0.1, 0.17, 0.025).translate(0, 0.14, 0).rotateX(0.35).rotateX(a)); }
  add(M(mergeGeometries(vg), '#9aa3ab', 'cooling'), '水泵葉輪', imp);
  add(M(cylX(0.035, 0.62, 12).translate(-1.98, WP.y, WP.z), STEEL, 'cooling'), '水泵軸');
  // 節溫器座：直立半管（往右剖開）＋下方接缸頭的橫向半管
  const hv = (r, len) => new THREE.CylinderGeometry(r, r, len, 24, 1, true, Math.PI / 2, Math.PI);   // 沿 y 的半管，留 z < 0 那半
  const hL = TH.y1 - TH.y0, hy = (TH.y0 + TH.y1) / 2;
  add(M(hv(TH.r, hL).translate(TH.x, hy, TH.z), BR, 'cooling'), '節溫器座（剖面）');
  add(M(flip(hv(TH.r - 0.025, hL - 0.01)).translate(TH.x, hy, TH.z), INNER, 'cooling', { outline: false }), '節溫器座（剖面）');
  add(M(half(0.1, 0.24).translate(-2.33, -0.1, 0), BR, 'cooling'), '節溫器座（剖面）');
  add(M(mergeGeometries([...[-1, 1].map(s => new THREE.BoxGeometry(0.02, hL, 0.02).translate(TH.x + s * (TH.r - 0.012), hy, 0.005)),
    ...[-1, 1].map(s => new THREE.BoxGeometry(0.24, 0.02, 0.02).translate(-2.33, -0.1 + s * 0.09, 0.005))]), RED, 'cooling', { outline: false }), '節溫器座（剖面）');
  // 節溫器：閥座環（固定）、閥片（隨開度上移）、蠟丸（銅色，閥片下方）、彈簧、上方橫樑
  const SY = TH.seat;
  add(M(new THREE.TorusGeometry(0.085, 0.015, 8, 24).rotateX(Math.PI / 2).translate(TH.x, SY, TH.z), STEEL, 'cooling'), '節溫器閥座');
  add(M(new THREE.BoxGeometry(0.2, 0.02, 0.03).translate(TH.x, SY + 0.12, TH.z), STEEL, 'cooling'), '節溫器橫樑');
  const valve = new THREE.Group(); valve.position.set(TH.x, SY, TH.z); P.add(valve);
  add(M(new THREE.CylinderGeometry(0.08, 0.08, 0.018, 24), '#aeb4ba', 'cooling'), '節溫器閥片', valve);
  add(M(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 14).translate(0, -0.07, 0), CU, 'cooling'), '節溫器蠟丸', valve);
  // 彈簧：閥片與下橫樑之間（閥片往下開時被壓縮）；頂桿固定在上橫樑，蠟膨脹時把蠟丸連閥片往下推離閥座
  add(M(new THREE.BoxGeometry(0.16, 0.02, 0.03).translate(TH.x, SY - 0.17, TH.z), STEEL, 'cooling'), '節溫器下橫樑');
  const sp = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2 * 4; sp.push(new THREE.Vector3(0.06 * Math.cos(a), i / 80 * 0.16, 0.06 * Math.sin(a))); }
  const spring = add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 120, 0.008, 5), '#8d9196', 'cooling', { outline: false }), '節溫器彈簧');
  spring.position.set(TH.x, SY - 0.17, TH.z);
  add(M(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 8).translate(TH.x, SY + 0.055, TH.z), STEEL, 'cooling'), '節溫器頂桿');
  return {
    names, parts: { valve },
    tick(fanAng, open) {
      imp.rotation.x = fanAng;
      const lift = 0.05 * Math.max(0, Math.min(1, open));      // 閥片升程（示意；實機約 8 mm）
      valve.position.y = SY - lift; spring.scale.y = (0.16 - lift) / 0.16;
    },
  };
}
// 原模型的水泵殼、節溫器座：剖切時藏起來（換成上面的剖面），駕駛模式或不剖切時顯示
export function coolGlbCut(root) {
  for (const n of ['mesh_7_5', 'mesh_7_6', 'mesh_7_7']) { const o = root.getObjectByName(n); if (o) o.userData.cutCloser = true; }
}

// 2.4／2.5 的近看鏡頭（車身座標 [鏡頭位置, 目標]；tractor-lab 的 data-tra-shot 按鈕呼叫 flyShot）
export const TRA_SHOTS = { th: [[-1.35, 0.55, 1.6], [-2.15, 0.08, 0]], wp: [[-1.2, -0.45, 1.9], [-2.05, -0.65, 0]], st: [[-4.6, -1.1, 3.4], [-5.4, -1.5, 1.2]], bat: [[-3.2, 4.4, 6.0], [-6.5, 1.1, 0]] };
export const shotBtn = (k, label) => `<button type="button" class="tool-btn" data-tra-shot='${JSON.stringify(TRA_SHOTS[k])}'>${label}</button>`;
// 2.5 起動順序（目前這一步加粗、變色；tick 依小齒輪位置與引擎狀態判斷）
const ST_STEPS = ['鑰匙轉到起動，電磁開關通電，把柱塞吸進去，撥叉跟著把小齒輪推向齒圈', '柱塞到底，銅片接通電瓶的大電流，電樞開始轉，小齒輪帶動飛輪齒圈',
  '柴油著火，放開鑰匙，線圈斷電，彈簧把柱塞和小齒輪拉回來', '引擎自己運轉，起動馬達停下'];
export const stSeqHtml = () => `<ol class="simple small" id="tra-stseq">${ST_STEPS.map((t, i) => `<li data-k="${i + 1}">${t}</li>`).join('')}</ol>`;
let stLast = -1, stOl = null;
function stSeq(k) {
  const ol = document.getElementById('tra-stseq'); if (!ol || (k === stLast && ol === stOl)) return; stLast = k; stOl = ol;
  ol.querySelectorAll('li').forEach(li => { const on = +li.dataset.k === k; li.style.fontWeight = on ? '700' : ''; li.style.color = on ? '#c2410c' : ''; });
}
