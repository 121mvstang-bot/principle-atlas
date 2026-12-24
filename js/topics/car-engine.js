// 原理圖鑑｜汽車：Lamborghini Countach LP400 的 60° V12 教學模型（程序建立，非實車內構）
// 引擎本地座標：1 單位 = 0.1 m；曲軸沿本地 z，軸線在 C0；曲軸旋轉角 θ（度）以 rotation.z = −θ 表示。
//   car-lab.js 把整組引擎繞 y 轉 −90° 縱置（本地 z → 車身 −x：飛輪與離合器朝車頭、正時鏈朝車尾），本地 x → 車身 z（兩排汽缸分在左右）。
//   方向角 β：從 +y 往 +x 量（d = (sin β, cos β)）。後排（A，1–6 缸）β = −30°、前排（B，7–12 缸）β = +30°，兩排夾 60°。
// 規格（lambocars：Countach LP400）：3,929 cc、82 × 62 mm、10.5:1、375 bhp @ 8,000 rpm、365 N·m @ 5,000 rpm、DOHC 齒輪＋兩條鏈驅動、每缸 2 氣門、6 具 Weber 45 DCOE 雙喉側吸化油器、2 線圈＋2 個 Marelli 分電盤、濕式油底殼。
// 主軸承數查無（本頁畫 7 道，同 Miura 的同系列引擎，推測）。
// 推測／估計值：連桿長 150 mm、缸距 96 mm、曲柄排列（同直列 6 缸：0°、240°、120°、120°、240°、0°）與點火順序 1-7-5-11-3-9-6-12-2-8-4-10、氣門正時與升程、點火提前角。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1400';
import { merge, box, cyZ, cyY, hex, ext, lathe, loopPath } from './car-geo.js?v=1400';
import { buildCastings } from './car-engine-cast.js?v=1400';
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
// 正時傳動（Hagerty：曲軸端的小齒輪帶兩個斜齒的半速大齒輪，各帶一個鏈輪、一條鏈，一排缸頭一條；LP400 零件手冊第 2 節：正時鏈 ×2、張緊齒輪 ×2、導鏈板 ×1）
//   減速在齒輪（21：42 齒），鏈輪與凸輪軸鏈輪同齒數（40 齒），所以凸輪軸和半速齒輪同速、同向，和曲軸反向。齒數與各件位置為推測
const RP = 0.23, NP = 21, RG = 2 * RP, NG = 42, AG = 46, RS = 0.37, NS = 40, PC = TAU * RS / NS;   // 小齒輪、大齒輪節圓半徑與齒數；中心連線仰角；鏈輪節圓半徑、齒數；鏈節距
export const HALF = [-1, 1].map(s => ({ s, x: s * Math.cos(AG * Math.PI / 180) * (RP + RG), y: Math.sin(AG * Math.PI / 180) * (RP + RG) }));   // 半速齒輪中心（相對曲軸軸線）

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
  const sprk = merge(PG.slab(PG.teeth(NS, RS - 0.028, RS + 0.018, 0.3, 0.62, 1), -0.03, 0.03, { b: 0, holes: PG.holeRing(5, 0.225, 0.07, 0.3, 8) }), cyZ(0.14, -0.06, 0.06, 0, 0, 14), hex([0, 0, 0.06], [0, 0, 1], 0.14));
  const paths = timingPaths(), phase = (P, c) => { let best = 9, a = 0; for (let k = 0; k < P.n; k++) { const q = P.path.at(k * P.p), e = Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - RS); if (e < best - 1e-4) { best = e; a = Math.atan2(q.y - c.y, q.x - c.x); } } return a + Math.PI / NS; };   // 鏈輪的齒谷對準鏈節
  BANKS.forEach((bk, b) => {
    const d = dirOf(bk.beta), n = latOf(bk.beta);
    for (const [k, side] of [['in', bk.inner], ['ex', -bk.inner]]) {
      const tilt = Math.atan2(CAM_LAT - VLV_LAT, CAM_T - DECK) / D2R, bv = bk.beta + side * tilt, dv = dirOf(bv), t0 = Math.hypot(CAM_LAT - VLV_LAT, CAM_T - DECK) - (CAM_T - DECK);   // 氣門軸線的方向角
      const bx = C0.x + d.x * DECK + n.x * side * VLV_LAT + dv.x * t0, by = C0.y + d.y * DECK + n.y * side * VLV_LAT + dv.y * t0;   // 氣門頭（關閉位置）
      const cam = new THREE.Group(); at(cam, C0.x + d.x * CAM_T + n.x * side * CAM_LAT, C0.y + d.y * CAM_T + n.y * side * CAM_LAT, 0);
      cam.add(tag(mk(merge(cyZ(0.075, zMin - 0.05, zc + 0.05, 0, 0, 14), ...Array.from({ length: 7 }, (_, j) => cyZ(0.1, (j - 3) * PITCH - 0.07, (j - 3) * PITCH + 0.07, 0, 0, 16)), at_(sprk.clone().rotateZ(phase(paths[b], { x: d.x * CAM_T + n.x * side * CAM_LAT, y: d.y * CAM_T + n.y * side * CAM_LAT })), 0, 0, zc)), STEEL, 'valve'), (k === 'in' ? '進氣' : '排氣') + '凸輪軸與鏈輪'));
      E.cams.push({ g: cam, b, k });
      const half = (k === 'in' ? 180 + VT.ivo + VT.ivc : 180 + VT.evo + VT.evc) / 4, col = k === 'in' ? '#4dabf7' : '#a0714d';
      const lobeGeo = new THREE.ExtrudeGeometry(lobeShape(RB, H, half), { depth: 0.14, bevelEnabled: false }).translate(0, 0, -0.07);
      for (const c of CYLS.filter(c => c.b === b)) {
        const lobe = tag(mk(lobeGeo, col, 'valve'), (k === 'in' ? '進氣' : '排氣') + '凸輪');
        lobe.position.z = c.z; lobe.rotation.z = -(bv + 180 + (c.off + PEAK[k]) / 2) * D2R; cam.add(lobe);
        // 氣門組：原點在氣門頭；沿斜置的氣門軸線往下開
        const vg = new THREE.Group(); vg.rotation.z = -bv * D2R;
        const spr = tag(mk(spg, '#d9a42b', 'valve', { outline: false }), '氣門彈簧');
        vg.add(tag(mk(headGeo, col, 'valve'), k === 'in' ? '進氣門' : '排氣門'), tag(mk(buckGeo, '#7b8fd6', 'valve'), '桶形挺桿'), spr);
        const base = new THREE.Vector3(bx, by, c.z); at(vg, base.x, base.y, base.z);
        E.valves.push({ c, k, vg, base, d: dv, spr, s0: 0.3, s1: stemL - 0.2 });
      }
    }
  });
  // ---- 正時傳動（車尾側）：曲軸小齒輪 → 兩個半速齒輪 → 各一條鏈 → 那一排的兩支凸輪軸 ----
  const zg = zMax + 0.14, GW = 0.13, twist = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = k * (p.getZ(i) - zg), x = p.getX(i), y = p.getY(i); p.setXY(i, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)); } g.computeVertexNormals(); return g; }, HX = Math.tan(22 * D2R);   // 斜齒：前後兩面錯開一個角度
  const gearG = (n, r, holes, k) => twist(PG.slab(PG.teeth(n, r - 0.028, r + 0.02, 0.26, 0.58, 1), zg - GW / 2, zg + GW / 2, { b: 0, holes }), k);
  crank.add(tag(mk(merge(gearG(NP, RP, [], HX / RP), cyZ(0.16, zMax + 0.02, zc + 0.03, 0, 0, 18)), '#b9c0c8', 'valve'), '曲軸小齒輪'));
  E.half = HALF.map((h, i) => { const g = new THREE.Group(); at(g, C0.x + h.x, C0.y + h.y, 0);
    const al = Math.atan2(h.y, h.x), T1 = TAU / NP, e = Math.round(al / T1) * T1 - al, ph = al + Math.PI - e / 2 + Math.PI / NG;   // 齒對齒谷
    g.add(tag(mk(merge(gearG(NG, RG, PG.holeRing(6, 0.27, 0.075, 0, 12), -HX / RG).rotateZ(ph), cyZ(0.17, zg - 0.08, zc + 0.05, 0, 0, 20), at_(sprk.clone().rotateZ(phase(paths[i], h)), 0, 0, zc)), '#cdd3da', 'valve'), '半速齒輪與鏈輪'));
    at(tag(mk(merge(lathe([[0, 2.96], [0.1, 2.96], [0.1, zc + 0.09], [0, zc + 0.09]], 18), lathe([[0.1, zc + 0.055], [0.15, zc + 0.055], [0.15, zc + 0.08], [0.1, zc + 0.08]], 18)), '#8d96a3', 'valve'), '半速齒輪的短軸'), C0.x + h.x, C0.y + h.y, 0);
    return g; });
  E.chains = paths; const NLINK = paths[0].n + paths[1].n, link = merge(box(PC * 1.12, 0.036, 0.016, PC / 2, 0, 0.034), box(PC * 1.12, 0.036, 0.016, PC / 2, 0, -0.034), cyZ(0.017, -0.034, 0.034, 0, 0, 6));
  E.chain = new THREE.InstancedMesh(link, new THREE.MeshToonMaterial({ color: '#59616b' }), NLINK); E.chain.frustumCulled = false; E.chain.userData.reg = 'valve';
  for (let i = 0; i < NLINK; i++) E.chain.setColorAt(i, new THREE.Color(i % 2 ? '#ffffff' : '#8c8f94'));   // 內外鏈片交錯
  tag(E.chain, '正時鏈'); E.chain.position.set(C0.x, C0.y, zc); E.root.add(E.chain);
  // 張緊齒輪（鬆邊外側的小鏈輪，法蘭有弧形孔可以調）；導鏈板只有一片，畫在右排的緊邊（位置推測）
  E.tens = paths.map(P => { const g = new THREE.Group(); at(g, C0.x + P.t.x, C0.y + P.t.y, zc); const nt = 17, rt = P.t.r; let bs = 9, a0 = 0; for (let k = 0; k < P.n; k++) { const q = P.path.at(k * P.p), e = Math.abs(Math.hypot(q.x - P.t.x, q.y - P.t.y) - rt); if (e < bs) { bs = e; a0 = Math.atan2(q.y - P.t.y, q.x - P.t.x); } }
    g.add(tag(mk(merge(PG.slab(PG.teeth(nt, rt - 0.026, rt + 0.018, 0.28, 0.62, 1), -0.03, 0.03, { b: 0 }).rotateZ(a0 + Math.PI / nt), cyZ(0.085, -0.05, 0.05, 0, 0, 14)), '#d9a42b', 'valve'), '鏈條張緊齒輪'));
    const w = P.w, fl = PG.slab(PG.poly([[-0.13, -0.17], [0.13, -0.17], [0.17, 0], [0.17, 0.3], [0.1, 0.4], [-0.1, 0.4], [-0.17, 0.3], [-0.17, 0]], 0.06), -0.22, -0.16, { b: 0.008, holes: [PG.rect(0.07, 0.17, 0.034, 0, 0.27)] }).rotateZ(Math.atan2(w.y, w.x) - Math.PI / 2);
    at(tag(mk(merge(fl, cyZ(0.05, -0.4, 0.075, 0, 0, 12), hex([w.x * 0.27, w.y * 0.27, -0.16], [0, 0, 1], 0.12), hex([0, 0, 0.06], [0, 0, 1], 0.1), cyZ(0.045, -0.41, -0.16, w.x * 0.27, w.y * 0.27, 10)), '#8d96a3', 'valve'), '張緊齒輪的調整法蘭'), C0.x + P.t.x, C0.y + P.t.y, zc); return g; });
  { const [p, r] = paths[1].guide, d = [r[0] - p[0], r[1] - p[1]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l], m = [u[1], -u[0]], Q = (t, o) => [C0.x + p[0] + u[0] * t * l + m[0] * o * paths[1].gs, C0.y + p[1] + u[1] * t * l + m[1] * o * paths[1].gs];
    E.root.add(tag(mk(merge(ext([Q(0.2, 0.026), Q(0.8, 0.026), Q(0.83, 0.05), Q(0.8, 0.075), Q(0.2, 0.075), Q(0.17, 0.05)], zc - 0.06, zc + 0.06, { r: 0, b: 0 }), ext([Q(0.24, 0.075), Q(0.76, 0.075), Q(0.7, 0.13), Q(0.3, 0.13)], zc - 0.07, zc - 0.03, { r: 0, b: 0 }), ...[0.32, 0.68].map(t => cyZ(0.045, 2.98, zc + 0.02, ...Q(t, 0.115), 10))), '#9c6b3f', 'valve'), '導鏈板')); }
  // ---- 起動馬達：小齒輪咬飛輪齒圈（下方） ----
  const sa = 135 * D2R, sr = FLY_R + 0.03 + 0.11, st = new THREE.Group(); at(st, C0.x + Math.sin(sa) * sr, C0.y + Math.cos(sa) * sr, FLY_Z); E.starter = st;
  st.add(tag(mk(merge(lathe([[0, 0.98], [0.2, 0.98], [0.26, 0.9], [0.26, 0.42], [0.2, 0.3], [0.17, 0.12], [0, 0.12]], 22), cyZ(0.27, 0.55, 0.6, 0, 0, 22), cyZ(0.27, 0.78, 0.83, 0, 0, 22)), '#4a4f57', 'electric'), '起動馬達'));
  st.add(tag(mk(merge(cyZ(0.13, 0.42, 0.95, 0.12, 0.36, 16), cyZ(0.05, 0.95, 1.03, 0.12, 0.36, 8), box(0.1, 0.2, 0.12, 0.08, 0.22, 0.5)), '#9a4fbf', 'electric'), '起動馬達電磁開關'));
  E.pinion = tag(mk(PG.slab(PG.teeth(10, 0.085, 0.14, 0.3, 0.55, 1), -0.06, 0.06, { b: 0 }), STEEL, 'electric'), '起動馬達小齒輪'); st.add(E.pinion);
  buildCastings(E, mk, tag);
  return E;
}

// 兩條鏈的路徑（相對曲軸軸線）：半速鏈輪 → 外側（排氣）凸輪軸 → 內側（進氣）凸輪軸，兩條都逆時針走。離開主動鏈輪的那一段是鬆邊，張緊齒輪從外側壓進來；壓多深由鏈節數湊成整數決定
function timingPaths() {
  return HALF.map((h, b) => { const bk = BANKS[b], d = dirOf(bk.beta), n = latOf(bk.beta), cam = o => ({ x: d.x * CAM_T + n.x * o * CAM_LAT, y: d.y * CAM_T + n.y * o * CAM_LAT, r: RS, s: 1 });
    const S = { x: h.x, y: h.y, r: RS, s: 1 }, In = cam(bk.inner), Ex = cam(-bk.inner), order = h.s > 0 ? [S, Ex, In] : [S, In, Ex], nx = order[1], pv = order[2];   // 右排往外側上去、左排往內側上去
    const run = (a, c) => { const l = Math.hypot(c.x - a.x, c.y - a.y), u = { x: (c.x - a.x) / l, y: (c.y - a.y) / l }, w = { x: u.y, y: -u.x }; return { u, w, l, a: [a.x + w.x * RS, a.y + w.y * RS], c: [c.x + w.x * RS, c.y + w.y * RS] }; };   // 逆時針：鏈條在行進方向的右側
    const R1 = run(S, nx), R2 = run(pv, S), rt = 17 * PC / TAU, mk1 = q => { const t = { x: S.x + R1.u.x * R1.l * 0.5 + R1.w.x * (RS + rt - q), y: S.y + R1.u.y * R1.l * 0.5 + R1.w.y * (RS + rt - q), r: rt, s: -1 }; return { t, path: loopPath([S, t, nx, pv]) }; };
    let lo = 0.03, hi = 0.2; const len = q => mk1(q).path.len / PC, N = Math.ceil(len(0.05)); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; len(m) < N ? lo = m : hi = m; }
    const o = mk1((lo + hi) / 2), nL = Math.round(o.path.len / PC); return { path: o.path, t: o.t, w: R1.w, n: nL, p: o.path.len / nL, guide: [R2.a, R2.c], gs: 1 }; });
}
// 鏈節沿路徑走：曲軸轉 θ，半速齒輪反向轉 θ ÷ 2，鏈條移動 鏈輪節圓半徑 × θ ÷ 2（從 +z 看逆時針）
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _P = new THREE.Vector3(), _S = new THREE.Vector3(1, 1, 1), _Z = new THREE.Vector3(0, 0, 1);
function chainAt(E, th) {
  if (E.chain.userData.th === th) return; E.chain.userData.th = th; let j = 0;
  for (const g of E.half) g.rotation.z = th / 2 * D2R;
  E.chains.forEach((C, k) => { const u0 = th / 2 * D2R * RS; E.tens[k].rotation.z = -u0 / C.t.r;
    for (let i = 0; i < C.n; i++) { const q = C.path.at(u0 + i * C.p), r = C.path.at(u0 + (i + 1) * C.p); _M.compose(_P.set(q.x, q.y, 0), _Q.setFromAxisAngle(_Z, Math.atan2(r.y - q.y, r.x - q.x)), _S.set(1, 1, i % 2 ? 1 : 0.62)); E.chain.setMatrixAt(j++, _M); } });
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
  for (const cm of E.cams) cm.g.rotation.z = th / 2 * D2R;   // 齒輪反轉一次：凸輪軸和曲軸反向
  for (const v of E.valves) { const l = liftOf(phaseOf(v.c, th), v.k) * U(VT.lift) * VT.show; v.vg.position.set(v.base.x - v.d.x * l, v.base.y - v.d.y * l, v.base.z); v.spr.position.y = v.s0 + l; v.spr.scale.y = v.s1 - v.s0 - l; }   // 彈簧下端坐在缸頭上不動，上端跟著挺桿
  if (E.rotors) for (const r of E.rotors) r.rotation.z = th / 2 * D2R;
  if (E.belt) for (const [m, k] of E.belt) m.rotation.z = -th * k * D2R;
  chainAt(E, th);
  E.pinion.rotation.z = -th * RING / PINION * D2R;
  E.pinion.position.z = o.cranking ? 0 : -0.16;   // 起動時小齒輪推出咬合，運轉後退回
}
