// 原理圖鑑｜汽車：Lamborghini Countach LP400 的 60° V12 教學模型（程序建立，非實車內構）
// 引擎本地座標：1 單位 = 0.1 m；曲軸沿本地 z，軸線在 C0；曲軸旋轉角 θ（度）以 rotation.z = −θ 表示。
//   car-lab.js 把整組引擎繞 y 轉 −90° 縱置（本地 z → 車身 −x：飛輪與離合器朝車頭、正時鏈朝車尾），本地 x → 車身 z（兩排汽缸分在左右）。
//   方向角 β：從 +y 往 +x 量（d = (sin β, cos β)）。後排（A，1–6 缸）β = −30°、前排（B，7–12 缸）β = +30°，兩排夾 60°。
// 規格（lambocars：Countach LP400）：3,929 cc、82 × 62 mm、10.5:1、375 bhp @ 8,000 rpm、365 N·m @ 5,000 rpm、DOHC 鏈條驅動每缸 2 氣門、6 具 Weber 45 DCOE 雙喉側吸化油器、2 線圈＋2 個 Marelli 分電盤、濕式油底殼。
// 主軸承數查無（本頁畫 7 道，同 Miura 的同系列引擎，推測）。
// 推測／估計值：連桿長 150 mm、缸距 96 mm、曲柄排列（同直列 6 缸：0°、240°、120°、120°、240°、0°）與點火順序 1-7-5-11-3-9-6-12-2-8-4-10、氣門正時與升程、點火提前角。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1390';
import { merge, box, cyZ, cyY, hex, ext, lathe, loopPath } from './car-geo.js?v=1390';
import { buildCastings } from './car-engine-cast.js?v=1390';
const TAU = Math.PI * 2, at_ = PG.at;

export const ENG = { cyl: 12, bore: 0.082, stroke: 0.062, rod: 0.150, vee: 60, kW: 280, rated: 8000, idle: 900, crank: 150, cr: 10.5, Tmax: 365, nTmax: 5000, mains: 7 };   // kW = 375 bhp × 0.7457；idle、crank 為估計值
export const U = m => m * 10;
export const C0 = { x: 4.4, y: 4.4 };                          // 曲軸軸線（x, y）
export const R = U(ENG.stroke / 2), L = U(ENG.rod), BORE = U(ENG.bore);
export const PIN_UP = 0.25, DECK = 2.1, HEAD_T = 2.75, CAM_T = 2.98, COVER_T = 3.34;   // 沿汽缸軸線、從曲軸中心量（場景單位）
export const PITCH = 0.96, ROD_OFF = 0.11;                      // 缸距、同一曲柄銷上兩支連桿的 z 偏移（估計值）
export const PIN_DEG = [0, 240, 120, 120, 240, 0];              // 6 個曲柄銷的相位（推測：常見 60° V12 的配置）
export const BANKS = [{ k: 'A', name: '後排', beta: -30, inner: 1 }, { k: 'B', name: '前排', beta: 30, inner: -1 }];
export const VT = { ivo: 32, ivc: 68, evo: 68, evc: 32, lift: 0.0095, show: 2.5 };     // 氣門正時（°）、最大升程（m）皆估計值；3D 升程放大 2.5 倍
export const FLY_Z = -3.25, FLY_R = 1.27, RING = 140, PINION = 10;   // 飛輪半徑（離合器片直徑 241.3 mm，lambocars）；                    // 飛輪齒圈／起動小齒輪齒數（估計值）
export const D2R = Math.PI / 180;
const SLOT_A = [0, 4, 2, 5, 1, 3];                              // 後排 1–6 缸在 720° 內的點火順位（直列 6 缸的 1-5-3-6-2-4）
// 12 缸：n 是本頁編號（後排 1–6、前排 7–12），OFF 是該缸壓縮上死點（點火）的曲軸角
export const CYLS = [];
BANKS.forEach((bk, b) => PIN_DEG.forEach((pd, j) => {
  const offA = -30 + 120 * SLOT_A[j];
  CYLS.push({ n: b * 6 + j + 1, b, j, bank: bk, pin: pd, z: (j - 2.5) * PITCH + (b ? ROD_OFF : -ROD_OFF), off: (((offA + (b ? 60 : 0)) % 720) + 720) % 720 });
}));
export const ORDER = CYLS.slice().sort((a, b) => ((a.off + 30) % 720) - ((b.off + 30) % 720)).map(c => c.n);   // 1-7-5-11-3-9-6-12-2-8-4-10
export const dirOf = beta => ({ x: Math.sin(beta * D2R), y: Math.cos(beta * D2R) });
export const latOf = beta => ({ x: Math.cos(beta * D2R), y: -Math.sin(beta * D2R) });   // 和汽缸軸線垂直（在 x-y 平面）
export const phaseOf = (c, th) => (((th - c.off) % 720) + 720) % 720;                     // 0 = 壓縮上死點
export const STROKE = ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp';
export const STROKE_TXT = { pow: '動力', ex: '排氣', in: '進氣', comp: '壓縮' };
export const sOf = γ => R * Math.cos(γ) + Math.sqrt(L * L - (R * Math.sin(γ)) ** 2);   // 活塞銷到曲軸中心的距離
export function win(ψ, a, b) { let x = ψ; if (x < a) x += 720; return x >= a && x <= b ? (x - a) / (b - a) : -1; }
export function liftOf(ψ, k) {
  const w = k === 'in' ? win(ψ, 360 - VT.ivo, 540 + VT.ivc) : win(ψ, 180 - VT.evo, 360 + VT.evc);
  return w < 0 ? 0 : Math.sin(Math.PI * w) ** 2;
}
const PEAK = { in: 450 + (VT.ivc - VT.ivo) / 2, ex: 270 + (VT.evc - VT.evo) / 2 };

// 凸輪輪廓：基圓 rb，凸鼻朝本地 +y；凸鼻寬度 = 氣門開啟角 ÷ 2（凸輪軸轉速是曲軸的一半）
function lobeShape(rb, h, halfDeg) {
  const sh = new THREE.Shape(), N = 40;
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, d = Math.atan2(Math.sin(a), Math.cos(a)) / D2R, r = rb + (Math.abs(d) < halfDeg ? h * Math.cos(Math.PI / 2 * d / halfDeg) ** 2 : 0);
    const x = Math.sin(a) * r, y = Math.cos(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y);
  }
  return sh;
}

// 零件的專屬名稱（點選用，car-lab.js carPkTag 讀 userData.pk）：[名稱, 零件頁 id（省略＝依系統）]
const tag = (m, name, pid) => { m.userData.pk = [name, pid || null]; return m; };
export const CAM_LAT = 0.52, VLV_LAT = 0.19;                    // 凸輪軸、氣門頭離汽缸中心線的橫向距離（示意）：氣門往外斜，兩支凸輪軸之間才放得下進氣道
const RCR = 0.22, RCAM = 0.44, NLINK = 104;                     // 正時鏈輪節圓半徑（2 倍 → 凸輪軸半速）、鏈節數（示意）

// mk(geo, color, sys, opt) → Mesh（toon＋描邊，已登錄系統）；ghost(geo, color, sys) → 半透明殼體（含稜線）
export function buildV12(parent, mk, ghost) {
  const E = { root: new THREE.Group(), cast: new THREE.Group(), pistons: [], rods: [], gas: [], sparks: [], valves: [], cams: [], shells: [] };
  parent.add(E.root); E.root.add(E.cast); E.cast.position.set(C0.x, C0.y, 0);
  const at = (m, x, y, z) => { m.position.set(x, y, z); E.root.add(m); return m; };
  const STEEL = '#c3c9d1', IRON = '#8d96a3';
  const zMin = CYLS[0].z - 0.55, zMax = CYLS[11].z + 0.55, zLen = zMax - zMin, zMid = (zMin + zMax) / 2;
  E.zMin = zMin; E.zMax = zMax;
  // ---- 半透明外形（2.1、2.2 的小步單看一缸時才顯示；平常顯示 car-engine-cast.js 的實體鑄件） ----
  E.shells.push(at(ghost(new THREE.BoxGeometry(2.3, 1.75, zLen + 0.3).translate(0, -0.2, 0), '#3f63c9', 'engine'), C0.x, C0.y, zMid));
  for (const bk of BANKS) for (const [h0, h1, w, col] of [[0.95, DECK, 1.22, '#3f63c9'], [DECK, HEAD_T, 1.26, '#9aa4b2'], [HEAD_T, COVER_T, 1.7, '#c8a24a']]) {
    const g = ghost(new THREE.BoxGeometry(w, h1 - h0, zLen).translate(0, (h0 + h1) / 2, 0), col, h0 === HEAD_T ? 'valve' : 'engine');
    g.rotation.z = -bk.beta * D2R; E.shells.push(at(g, C0.x, C0.y, zMid));
  }
  // ---- 曲軸：7 道主軸頸、6 個曲柄銷（每個銷上兩支連桿：左右排各一）、帶配重的曲柄臂 ----
  const crank = new THREE.Group(); at(crank, C0.x, C0.y, 0); E.crank = crank;
  const webPts = []; for (let i = 0; i <= 10; i++) { const a = (-62 + 124 * i / 10) * D2R; webPts.push([Math.sin(a) * 0.62, -Math.cos(a) * 0.62]); }   // 配重：曲柄銷對面的扇形
  webPts.push([0.27, -0.08]); for (let i = 0; i <= 6; i++) { const a = (80 - 160 * i / 6) * D2R; webPts.push([Math.sin(a) * 0.19, R + Math.cos(a) * 0.19]); } webPts.push([-0.27, -0.08]);
  const body = [cyZ(0.16, zMin - 0.1, zMin + 0.12, 0, 0, 24), cyZ(0.16, zMax - 0.12, zMax + 0.1, 0, 0, 24), cyZ(0.12, zMax, zMax + 0.72, 0, 0, 18), cyZ(0.3, FLY_Z + 0.07, zMin - 0.1, 0, 0, 24)], pins = [];
  for (let j = 0; j < 7; j++) body.push(cyZ(0.15, (j - 3) * PITCH - 0.2, (j - 3) * PITCH + 0.2, 0, 0, 22));
  PIN_DEG.forEach((pd, j) => { const zc = (j - 2.5) * PITCH, a = pd * D2R;
    for (const s of [-1, 1]) body.push(ext(webPts, zc + s * 0.27 - 0.045, zc + s * 0.27 + 0.045, { r: 0, b: 0 }).rotateZ(-a));
    pins.push(cyZ(0.105, zc - 0.24, zc + 0.24, Math.sin(a) * R, Math.cos(a) * R, 18)); });
  crank.add(tag(mk(merge(body), IRON, 'engine'), '曲軸（主軸頸與配重）'), tag(mk(merge(pins), '#d6dbe1', 'engine'), '曲柄銷'));
  // ---- 飛輪與齒圈（車頭側） ----
  const fly = new THREE.Group(); at(fly, C0.x, C0.y, FLY_Z); E.fly = fly;
  fly.add(tag(mk(merge(lathe([[0.1, -0.07], [FLY_R - 0.06, -0.07], [FLY_R - 0.06, 0.07], [0.62, 0.07], [0.56, 0.03], [0.4, 0.03], [0.36, 0.09], [0.1, 0.09]], 40, 0), ...Array.from({ length: 8 }, (_, i) => hex([Math.cos(i * Math.PI / 4) * 0.24, Math.sin(i * Math.PI / 4) * 0.24, -0.07], [0, 0, -1], 0.09))), IRON, 'engine'), '飛輪'));
  fly.add(E.flyTeeth = tag(mk(PG.slab(PG.teeth(70, FLY_R - 0.005, FLY_R + 0.07, 0.34, 0.56, 1), -0.05, 0.05, { b: 0, holes: [PG.circle(FLY_R - 0.065, 0, 0, 48)] }), STEEL, 'engine'), '飛輪齒圈'));
  // ---- 活塞、連桿、燃燒室氣體、火星塞與火花 ----
  const gasCol = { in: new THREE.Color('#74c0fc'), comp: new THREE.Color('#4c6ef5'), pow: new THREE.Color('#ff6b35'), ex: new THREE.Color('#9aa1a9') };
  E.gasCol = gasCol;
  const rp = BORE / 2 - 0.01, y1 = PIN_UP, ring = y => [[rp, y], [rp - 0.028, y], [rp - 0.028, y - 0.022], [rp, y - 0.022]];
  const pisGeo = PG.alongY(PG.turned([[0, y1, 0], [rp, y1], ...[0.06, 0.13].flatMap(d => ring(y1 - d).map(p => [...p, 0])), [rp, y1 - 0.44, 0], [rp - 0.05, y1 - 0.44, 0], [rp - 0.05, y1 - 0.2, 0], [0, y1 - 0.2, 0]], 0, { n: 20 }));
  // 連桿：大端（剖分面＋2 支螺栓）、工字桿身、小端
  const I = [[-0.1, -0.055], [-0.05, -0.055], [-0.045, -0.02], [0.045, -0.02], [0.05, -0.055], [0.1, -0.055], [0.1, 0.055], [0.05, 0.055], [0.045, 0.02], [-0.045, 0.02], [-0.05, 0.055], [-0.1, 0.055]], beam = PG.loft([[0.16, 1.15], [L - 0.09, 0.8]].map(([y, k]) => I.map(([u, v]) => [u * k, y, v])), { caps: false });
  const rodGeo = merge(lathe([[0.108, -0.085], [0.18, -0.085], [0.18, 0.085], [0.108, 0.085]], 16, 0), cyZ(0.115, -0.08, 0.08, 0, L, 12), beam, ...[-1, 1].flatMap(s => [box(0.085, 0.2, 0.13, s * 0.19, 0, 0), hex([s * 0.19, -0.1, 0], [0, -1, 0], 0.075)]));
  const plugGeo = merge(cyY(0.035, -0.02, 0.1, 0, 0, 8), cyY(0.075, 0.1, 0.17, 0, 0, 6), cyY(0.045, 0.17, 0.42, 0, 0, 10)), bootGeo = merge(cyY(0.06, 0.34, 0.62, 0, 0, 10, 0.05), cyY(0.075, 0.34, 0.4, 0, 0, 10));
  E.plugs = [];
  for (const c of CYLS) {
    const rod = tag(mk(rodGeo, STEEL, 'engine'), '連桿'); at(rod, 0, 0, c.z); E.rods.push(rod);
    const pis = new THREE.Group(); pis.add(tag(mk(pisGeo, '#d9dde2', 'engine'), '活塞'));
    pis.rotation.z = -c.bank.beta * D2R; at(pis, 0, 0, c.z); E.pistons.push(pis);
    const gm = new THREE.Mesh(new THREE.CylinderGeometry(BORE / 2 - 0.02, BORE / 2 - 0.02, 1, 24).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: gasCol.in, transparent: true, opacity: 0.45, depthWrite: false }));
    const gg = new THREE.Group(); gg.add(gm); gg.rotation.z = -c.bank.beta * D2R; at(gg, 0, 0, c.z); E.gas.push({ g: gg, m: gm });
    // 缸套（半透明，只在小步單看一缸時顯示）
    const ln = ghost(new THREE.CylinderGeometry(BORE / 2 + 0.03, BORE / 2 + 0.03, DECK - 1.0, 24, 1, true).translate(0, (DECK + 1.0) / 2, 0), '#7f93c9', 'engine', { lines: false });
    ln.rotation.z = -c.bank.beta * D2R; E.shells.push(at(ln, C0.x, C0.y, c.z));
    // 火星塞：從 V 內側斜插進燃燒室（位置示意）
    const d = dirOf(c.bank.beta), n = latOf(c.bank.beta), bp = c.bank.beta + c.bank.inner * 52, tip = [C0.x + d.x * (DECK + 0.1) + n.x * c.bank.inner * 0.1, C0.y + d.y * (DECK + 0.1) + n.y * c.bank.inner * 0.1, c.z + 0.24];
    const pg = new THREE.Group(); pg.rotation.z = -bp * D2R; at(pg, ...tip); E.plugs.push(pg);
    pg.add(tag(mk(plugGeo.clone().translate(0, 0.1, 0), '#e9ecef', 'ignition', { outline: false }), '火星塞'), tag(mk(bootGeo.clone().translate(0, 0.1, 0), '#c92a2a', 'ignition', { outline: false }), '高壓線帽'));
    const dp = dirOf(bp); pg.userData.end = [tip[0] + dp.x * 0.7, tip[1] + dp.y * 0.7, tip[2]];
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.9, depthWrite: false }));
    at(sp, C0.x + d.x * (DECK + 0.05), C0.y + d.y * (DECK + 0.05), c.z); E.sparks.push(sp);
  }
  // ---- DOHC：每排 2 支凸輪軸（進氣在 V 內側、排氣在外側），凸輪直接壓桶形挺桿與氣門；氣門斜置 ----
  const RB = 0.14, H = U(VT.lift) * VT.show, zc = zMax + 0.35, stemL = CAM_T - RB - DECK;
  const sprGeo = r => PG.merge(PG.crease(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 31 }, (_, i) => new THREE.Vector3(Math.cos(i / 30 * TAU * 3.5) * r, i / 30, Math.sin(i / 30 * TAU * 3.5) * r))), 30, 0.017, 4), 1.3)), spg = sprGeo(0.085);
  const headGeo = merge(cyY(0.13, 0, 0.03, 0, 0, 14), cyY(0.12, 0.03, 0.12, 0, 0, 14, 0.03), cyY(0.026, 0.1, stemL - 0.05, 0, 0, 5)), buckGeo = merge(cyY(0.12, stemL - 0.2, stemL, 0, 0, 14));
  const sprk = merge(PG.slab(PG.teeth(28, RCAM - 0.045, RCAM + 0.02, 0.3, 0.6, 1), -0.03, 0.03, { b: 0, holes: PG.holeRing(5, 0.27, 0.075, 0.3, 8) }), cyZ(0.14, -0.06, 0.06, 0, 0, 14), hex([0, 0, 0.06], [0, 0, 1], 0.14));
  BANKS.forEach((bk, b) => {
    const d = dirOf(bk.beta), n = latOf(bk.beta);
    for (const [k, side] of [['in', bk.inner], ['ex', -bk.inner]]) {
      const tilt = Math.atan2(CAM_LAT - VLV_LAT, CAM_T - DECK) / D2R, bv = bk.beta + side * tilt, dv = dirOf(bv), t0 = Math.hypot(CAM_LAT - VLV_LAT, CAM_T - DECK) - (CAM_T - DECK);   // 氣門軸線的方向角
      const bx = C0.x + d.x * DECK + n.x * side * VLV_LAT + dv.x * t0, by = C0.y + d.y * DECK + n.y * side * VLV_LAT + dv.y * t0;   // 氣門頭（關閉位置）
      const cam = new THREE.Group(); at(cam, C0.x + d.x * CAM_T + n.x * side * CAM_LAT, C0.y + d.y * CAM_T + n.y * side * CAM_LAT, 0);
      cam.add(tag(mk(merge(cyZ(0.075, zMin - 0.05, zc + 0.05, 0, 0, 14), ...Array.from({ length: 7 }, (_, j) => cyZ(0.1, (j - 3) * PITCH - 0.07, (j - 3) * PITCH + 0.07, 0, 0, 16)), at_(sprk, 0, 0, zc)), STEEL, 'valve'), (k === 'in' ? '進氣' : '排氣') + '凸輪軸與鏈輪'));
      E.cams.push({ g: cam, b, k });
      const half = (k === 'in' ? 180 + VT.ivo + VT.ivc : 180 + VT.evo + VT.evc) / 4, col = k === 'in' ? '#4dabf7' : '#a0714d';
      const lobeGeo = new THREE.ExtrudeGeometry(lobeShape(RB, H, half), { depth: 0.14, bevelEnabled: false }).translate(0, 0, -0.07);
      for (const c of CYLS.filter(c => c.b === b)) {
        const lobe = tag(mk(lobeGeo, col, 'valve'), (k === 'in' ? '進氣' : '排氣') + '凸輪');
        lobe.position.z = c.z; lobe.rotation.z = -(bv + 180 - (c.off + PEAK[k]) / 2) * D2R; cam.add(lobe);
        // 氣門組：原點在氣門頭；沿斜置的氣門軸線往下開
        const vg = new THREE.Group(); vg.rotation.z = -bv * D2R;
        const spr = tag(mk(spg, '#d9a42b', 'valve', { outline: false }), '氣門彈簧');
        vg.add(tag(mk(headGeo, col, 'valve'), k === 'in' ? '進氣門' : '排氣門'), tag(mk(buckGeo, '#7b8fd6', 'valve'), '桶形挺桿'), spr);
        const base = new THREE.Vector3(bx, by, c.z); at(vg, base.x, base.y, base.z);
        E.valves.push({ c, k, vg, base, d: dv, spr, s0: 0.3, s1: stemL - 0.2 });
      }
    }
  });
  // ---- 正時鏈（車尾側）：曲軸鏈輪 → 4 個凸輪軸鏈輪；V 中間的惰輪把鏈條壓進去 ----
  const [aIn, aEx, bIn, bEx] = E.cams.map(cm => cm.g.position), P2 = (p, r, s = 1) => ({ x: p.x, y: p.y, r, s }), idl = { x: C0.x, y: C0.y + 1.95 };
  crank.add(tag(mk(merge(PG.slab(PG.teeth(14, RCR - 0.045, RCR + 0.02, 0.3, 0.6, 1), zc - 0.03, zc + 0.03, { b: 0 }), cyZ(0.15, zMax + 0.1, zc, 0, 0, 16)), STEEL, 'valve'), '曲軸鏈輪'));
  E.chainPath = loopPath([P2(C0, RCR), P2(bEx, RCAM), P2(bIn, RCAM), P2(idl, 0.2, -1), P2(aIn, RCAM), P2(aEx, RCAM)]);
  const link = merge(box(0.075, 0.022, 0.022, 0, 0, 0.035), box(0.075, 0.022, 0.022, 0, 0, -0.035));
  E.chain = new THREE.InstancedMesh(link.scale(E.chainPath.len / NLINK / 0.085, 1.7, 1), new THREE.MeshToonMaterial({ color: '#3f454d' }), NLINK); E.chain.frustumCulled = false; E.chain.userData.reg = 'valve';
  tag(E.chain, '正時鏈'); E.chain.position.z = zc; E.root.add(E.chain);
  E.idler = tag(mk(merge(cyZ(0.18, -0.045, 0.045, 0, 0, 20), cyZ(0.21, -0.07, -0.045, 0, 0, 20), hex([0, 0, 0.045], [0, 0, 1], 0.12)), STEEL, 'valve'), '鏈條惰輪（張緊）'); at(E.idler, idl.x, idl.y, zc);
  // ---- 起動馬達：小齒輪咬飛輪齒圈（下方） ----
  const sa = 135 * D2R, sr = FLY_R + 0.03 + 0.11, st = new THREE.Group(); at(st, C0.x + Math.sin(sa) * sr, C0.y + Math.cos(sa) * sr, FLY_Z); E.starter = st;
  st.add(tag(mk(merge(lathe([[0, 0.98], [0.2, 0.98], [0.26, 0.9], [0.26, 0.42], [0.2, 0.3], [0.17, 0.12], [0, 0.12]], 22), cyZ(0.27, 0.55, 0.6, 0, 0, 22), cyZ(0.27, 0.78, 0.83, 0, 0, 22)), '#4a4f57', 'electric'), '起動馬達'));
  st.add(tag(mk(merge(cyZ(0.13, 0.42, 0.95, 0.12, 0.36, 16), cyZ(0.05, 0.95, 1.03, 0.12, 0.36, 8), box(0.1, 0.2, 0.12, 0.08, 0.22, 0.5)), '#9a4fbf', 'electric'), '起動馬達電磁開關'));
  E.pinion = tag(mk(PG.slab(PG.teeth(10, 0.085, 0.14, 0.3, 0.55, 1), -0.06, 0.06, { b: 0 }), STEEL, 'electric'), '起動馬達小齒輪'); st.add(E.pinion);
  buildCastings(E, mk, tag);
  return E;
}

// 鏈節沿路徑走：曲軸轉 θ，鏈條移動 節圓半徑 × θ（路徑逆時針，曲軸從 +z 看順時針 → 負向）
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _P = new THREE.Vector3(), _S = new THREE.Vector3(1, 1, 1), _Z = new THREE.Vector3(0, 0, 1);
function chainAt(E, th) {
  if (E.chain.userData.th === th) return; E.chain.userData.th = th;
  const u0 = -th * D2R * RCR, p = E.chainPath.len / NLINK;
  for (let i = 0; i < NLINK; i++) { const q = E.chainPath.at(u0 + i * p); _M.compose(_P.set(q.x, q.y, 0), _Q.setFromAxisAngle(_Z, q.a), _S); E.chain.setMatrixAt(i, _M); }
  E.chain.instanceMatrix.needsUpdate = true;
}
// 每幀：依曲軸角 θ（度）擺好活塞、連桿、氣門、凸輪、火花
// o.load：負載 0–1（2.1 滑桿；燃燒氣體顏色變淡）；o.thr：節氣門開度 0–1（2.3 滑桿；蝶形閥轉開）
export function poseV12(E, th, o = {}) {
  const run = o.run !== false, adv = o.adv ?? 30, load = o.load ?? 1;
  if (o.thr !== undefined) { const a = o.thr * 80 * D2R; for (const t of E.throttles) t.rotation.z = a; }
  E.crank.rotation.z = -th * D2R; E.fly.rotation.z = -th * D2R;
  CYLS.forEach((c, i) => {
    const φ = (th + c.pin) * D2R, γ = φ - c.bank.beta * D2R, s = sOf(γ), d = dirOf(c.bank.beta);
    const px = C0.x + Math.sin(φ) * R, py = C0.y + Math.cos(φ) * R, qx = C0.x + d.x * s, qy = C0.y + d.y * s;
    const rod = E.rods[i]; rod.position.set(px, py, c.z); rod.rotation.z = Math.atan2(-(qx - px), qy - py);
    E.pistons[i].position.set(qx, qy, c.z);
    const crown = s + PIN_UP, ψ = phaseOf(c, th), st = STROKE(ψ), G = E.gas[i];
    G.g.position.set(C0.x + d.x * crown, C0.y + d.y * crown, c.z); G.g.scale.y = Math.max(0.01, DECK - crown);
    const col = G.m.material.color;
    if (st === 'pow') { col.copy(E.gasCol.pow).lerp(E.gasCol.ex, Math.min(1, ψ / 150 + (1 - load) * 0.6)); G.m.material.opacity = (0.65 - 0.25 * ψ / 180) * (0.45 + 0.55 * load); }
    else { col.copy(E.gasCol[st]); G.m.material.opacity = st === 'comp' ? 0.35 + 0.3 * (ψ - 540) / 180 : 0.4; }
    const w = win(ψ, 720 - adv, 720 - adv + 22);
    E.sparks[i].visible = !!(run && w >= 0 && o.sparkOn !== false);
    if (E.sparks[i].visible) E.sparks[i].scale.setScalar(0.5 + 0.7 * Math.sin(Math.PI * w));
  });
  for (const cm of E.cams) cm.g.rotation.z = -th / 2 * D2R;
  for (const v of E.valves) { const l = liftOf(phaseOf(v.c, th), v.k) * U(VT.lift) * VT.show; v.vg.position.set(v.base.x - v.d.x * l, v.base.y - v.d.y * l, v.base.z); v.spr.position.y = v.s0 + l; v.spr.scale.y = v.s1 - v.s0 - l; }   // 彈簧下端坐在缸頭上不動，上端跟著挺桿
  if (E.rotors) for (const r of E.rotors) r.rotation.z = -th / 2 * D2R;
  if (E.belt) for (const [m, k] of E.belt) m.rotation.z = -th * k * D2R;
  chainAt(E, th);
  E.pinion.rotation.z = -th * RING / PINION * D2R;
  E.pinion.position.z = o.cranking ? 0 : -0.16;   // 起動時小齒輪推出咬合，運轉後退回
}
