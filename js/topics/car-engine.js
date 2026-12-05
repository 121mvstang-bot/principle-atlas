// 原理圖鑑｜汽車：Lamborghini Countach LP400 的 60° V12 教學模型（程序建立，非實車內構）
// 引擎本地座標：1 單位 = 0.1 m；曲軸沿本地 z，軸線在 C0；曲軸旋轉角 θ（度）以 rotation.z = −θ 表示。
//   car-lab.js 把整組引擎繞 y 轉 −90° 縱置（本地 z → 車身 −x：飛輪與離合器朝車頭、正時鏈朝車尾），本地 x → 車身 z（兩排汽缸分在左右）。
//   方向角 β：從 +y 往 +x 量（d = (sin β, cos β)）。後排（A，1–6 缸）β = −30°、前排（B，7–12 缸）β = +30°，兩排夾 60°。
// 規格（lambocars：Countach LP400）：3,929 cc、82 × 62 mm、10.5:1、375 bhp @ 8,000 rpm、365 N·m @ 5,000 rpm、DOHC 鏈條驅動每缸 2 氣門、6 具 Weber 45 DCOE 雙喉側吸化油器、2 線圈＋2 個 Marelli 分電盤、濕式油底殼。
// 主軸承數查無（本頁畫 7 道，同 Miura 的同系列引擎，推測）。
// 推測／估計值：連桿長 150 mm、缸距 96 mm、曲柄排列（同直列 6 缸：0°、240°、120°、120°、240°、0°）與點火順序 1-7-5-11-3-9-6-12-2-8-4-10、氣門正時與升程、點火提前角。
import * as THREE from 'three';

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
  const sh = new THREE.Shape(), N = 72;
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, d = Math.atan2(Math.sin(a), Math.cos(a)) / D2R, r = rb + (Math.abs(d) < halfDeg ? h * Math.cos(Math.PI / 2 * d / halfDeg) ** 2 : 0);
    const x = Math.sin(a) * r, y = Math.cos(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y);
  }
  return sh;
}

// mk(geo, color, sys, opt) → Mesh（toon＋描邊，已登錄系統）；ghost(geo, color, sys) → 半透明殼體（含稜線）
export function buildV12(parent, mk, ghost) {
  const E = { root: new THREE.Group(), pistons: [], rods: [], gas: [], sparks: [], valves: [], cams: [], shells: [] };
  parent.add(E.root);
  const at = (m, x, y, z) => { m.position.set(x, y, z); E.root.add(m); return m; };
  const STEEL = '#c3c9d1', IRON = '#8d96a3', ALU = '#b7bcc2';
  const zMin = CYLS[0].z - 0.55, zMax = CYLS[11].z + 0.55, zLen = zMax - zMin, zMid = (zMin + zMax) / 2;
  // ---- 殼體（半透明）：曲軸箱、兩排缸體、缸頭、凸輪蓋 ----
  E.shells.push(at(ghost(new THREE.BoxGeometry(2.3, 1.75, zLen + 0.3).translate(0, -0.2, 0), '#3f63c9', 'engine'), C0.x, C0.y, zMid));
  E.shells.push(at(ghost(new THREE.BoxGeometry(1.9, 0.5, zLen + 0.1).translate(0, -1.3, 0), '#5a6472', 'engine'), C0.x, C0.y, zMid));   // 油底殼（引擎與變速箱共用機油）
  for (const bk of BANKS) {
    for (const [h0, h1, w, col] of [[0.95, DECK, 1.22, '#3f63c9'], [DECK, HEAD_T, 1.26, '#9aa4b2'], [HEAD_T, COVER_T, 1.05, '#c8a24a']]) {
      const g = ghost(new THREE.BoxGeometry(w, h1 - h0, zLen).translate(0, (h0 + h1) / 2, 0), col, h0 === HEAD_T ? 'valve' : 'engine');
      g.rotation.z = -bk.beta * D2R; E.shells.push(at(g, C0.x, C0.y, zMid));
    }
  }
  // ---- 曲軸：7 道主軸頸、6 個曲柄銷（每個銷上兩支連桿：一前一後排） ----
  const crank = new THREE.Group(); at(crank, C0.x, C0.y, 0); E.crank = crank;
  crank.add(mk(new THREE.CylinderGeometry(0.15, 0.15, zLen + 0.5, 18).rotateX(Math.PI / 2).translate(0, 0, zMid), STEEL, 'engine'));
  PIN_DEG.forEach((pd, j) => {
    const a = pd * D2R, px = Math.sin(a) * R, py = Math.cos(a) * R, zc = (j - 2.5) * PITCH;
    for (const s of [-1, 1]) {
      const web = mk(new THREE.BoxGeometry(0.46, R + 0.36, 0.08).translate(0, R / 2 - 0.04, 0), IRON, 'engine');
      web.position.set(0, 0, zc + s * 0.27); web.rotation.z = -a; crank.add(web);
    }
    const pin = mk(new THREE.CylinderGeometry(0.1, 0.1, 0.48, 14).rotateX(Math.PI / 2), STEEL, 'engine'); pin.position.set(px, py, zc); crank.add(pin);
  });
  // ---- 飛輪與齒圈（左端） ----
  const fly = new THREE.Group(); at(fly, C0.x, C0.y, FLY_Z); E.fly = fly;
  fly.add(mk(new THREE.CylinderGeometry(FLY_R, FLY_R, 0.14, 48).rotateX(Math.PI / 2), IRON, 'engine'));
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.08, 0.1), new THREE.MeshToonMaterial({ color: STEEL }), 72);
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; teeth.setMatrixAt(i, new THREE.Matrix4().makeRotationZ(-a).setPosition(Math.sin(a) * (FLY_R + 0.03), Math.cos(a) * (FLY_R + 0.03), 0)); }
  fly.add(teeth); E.flyTeeth = teeth;
  // ---- 活塞、連桿、燃燒室氣體、火星塞與火花 ----
  const gasCol = { in: new THREE.Color('#74c0fc'), comp: new THREE.Color('#4c6ef5'), pow: new THREE.Color('#ff6b35'), ex: new THREE.Color('#9aa1a9') };
  E.gasCol = gasCol;
  for (const c of CYLS) {
    const rod = mk(new THREE.BoxGeometry(0.11, L, 0.09).translate(0, L / 2, 0), STEEL, 'engine'); at(rod, 0, 0, c.z); E.rods.push(rod);
    const pis = new THREE.Group(); pis.add(mk(new THREE.CylinderGeometry(BORE / 2 - 0.01, BORE / 2 - 0.01, 0.42, 28).translate(0, PIN_UP - 0.21, 0), '#d9dde2', 'engine'));
    pis.rotation.z = -c.bank.beta * D2R; at(pis, 0, 0, c.z); E.pistons.push(pis);
    const gm = new THREE.Mesh(new THREE.CylinderGeometry(BORE / 2 - 0.02, BORE / 2 - 0.02, 1, 24).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: gasCol.in, transparent: true, opacity: 0.45, depthWrite: false }));
    const gg = new THREE.Group(); gg.add(gm); gg.rotation.z = -c.bank.beta * D2R; at(gg, 0, 0, c.z); E.gas.push({ g: gg, m: gm });
    // 缸套（半透明，只畫背面一半，看得到活塞）
    const ln = ghost(new THREE.CylinderGeometry(BORE / 2 + 0.03, BORE / 2 + 0.03, DECK - 1.0, 24, 1, true).translate(0, (DECK + 1.0) / 2, 0), '#7f93c9', 'engine', { lines: false });
    ln.rotation.z = -c.bank.beta * D2R; E.shells.push(at(ln, C0.x, C0.y, c.z));
    const d = dirOf(c.bank.beta);
    const plug = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 10).translate(0, HEAD_T - 0.25 + 0.45, 0), '#e9ecef', 'ignition');
    plug.add(mk(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10).translate(0, HEAD_T + 0.65, 0), '#c92a2a', 'ignition'));   // 高壓線帽
    plug.rotation.z = -c.bank.beta * D2R; at(plug, C0.x, C0.y, c.z);
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.9, depthWrite: false }));
    at(sp, C0.x + d.x * (DECK + 0.05), C0.y + d.y * (DECK + 0.05), c.z); E.sparks.push(sp);
  }
  // ---- DOHC：每排 2 支凸輪軸（進氣在 V 內側、排氣在外側），凸輪直接壓桶形挺桿與氣門 ----
  const RB = 0.14, H = U(VT.lift) * VT.show;
  BANKS.forEach((bk, b) => {
    const d = dirOf(bk.beta), n = latOf(bk.beta);
    for (const [k, side] of [['in', bk.inner], ['ex', -bk.inner]]) {
      const lx = n.x * side * 0.2, ly = n.y * side * 0.2;
      const cam = new THREE.Group(); at(cam, C0.x + d.x * CAM_T + lx, C0.y + d.y * CAM_T + ly, 0);
      cam.add(mk(new THREE.CylinderGeometry(0.07, 0.07, zLen + 0.3, 12).rotateX(Math.PI / 2).translate(0, 0, zMid), STEEL, 'valve'));
      E.cams.push({ g: cam, b, k });
      const half = (k === 'in' ? 180 + VT.ivo + VT.ivc : 180 + VT.evo + VT.evc) / 4;
      const lobeGeo = new THREE.ExtrudeGeometry(lobeShape(RB, H, half), { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06);
      for (const c of CYLS.filter(c => c.b === b)) {
        const lobe = mk(lobeGeo, k === 'in' ? '#4dabf7' : '#a0714d', 'valve');
        lobe.position.z = c.z; lobe.rotation.z = -(bk.beta + 180 - (c.off + PEAK[k]) / 2) * D2R; cam.add(lobe);
        // 氣門組：原點在氣門頭（缸頂面）；桿＋桶形挺桿，沿汽缸軸線往下開
        const vg = new THREE.Group(); vg.rotation.z = -bk.beta * D2R;
        const stemL = CAM_T - RB - DECK;
        vg.add(mk(new THREE.CylinderGeometry(0.025, 0.025, stemL - 0.1, 8).translate(0, (stemL - 0.1) / 2, 0), STEEL, 'valve'));
        vg.add(mk(new THREE.CylinderGeometry(0.13, 0.06, 0.05, 16).translate(0, 0.025, 0), k === 'in' ? '#4dabf7' : '#a0714d', 'valve'));
        vg.add(mk(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 14).translate(0, stemL - 0.06, 0), '#7b8fd6', 'valve'));
        const base = new THREE.Vector3(C0.x + d.x * DECK + lx, C0.y + d.y * DECK + ly, c.z);
        at(vg, base.x, base.y, base.z);
        E.valves.push({ c, k, vg, base, d });
      }
    }
  });
  // ---- 正時鏈（右端）：曲軸鏈輪 → 4 個凸輪軸鏈輪（凸輪鏈輪直徑是曲軸的 2 倍 → 半速） ----
  const zc = zMax + 0.35, rCr = 0.22, rCam = 0.44;
  const crS = mk(new THREE.CylinderGeometry(rCr, rCr, 0.08, 20).rotateX(Math.PI / 2), STEEL, 'valve'); crS.position.z = zc; crank.add(crS);
  const camPts = E.cams.map(cm => { const s = mk(new THREE.CylinderGeometry(rCam, rCam, 0.08, 28).rotateX(Math.PI / 2), STEEL, 'valve'); s.position.z = zc; cm.g.add(s); return cm.g.position; });
  const P = (x, y) => new THREE.Vector3(x, y, zc);
  const [aIn, aEx, bIn, bEx] = camPts;   // 後排進氣、後排排氣、前排進氣、前排排氣（依建立順序）
  const loop = [P(C0.x, C0.y - rCr - 0.02), P(aEx.x - rCam - 0.05, aEx.y), P(aEx.x, aEx.y + rCam + 0.04), P(aIn.x + 0.1, aIn.y + rCam + 0.04), P(C0.x, C0.y + 1.9),
    P(bIn.x - 0.1, bIn.y + rCam + 0.04), P(bEx.x, bEx.y + rCam + 0.04), P(bEx.x + rCam + 0.05, bEx.y)];
  E.root.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 120, 0.03, 6, true), '#5b6270', 'valve', { outline: false }));
  E.shells.push(at(ghost(new THREE.BoxGeometry(4.6, 3.9, 0.12).translate(0, 1.55, 0), '#c8a24a', 'valve'), C0.x, C0.y, zc + 0.16));   // 正時鏈蓋
  // ---- 6 具 Weber 45 DCOE 雙喉側吸化油器（V 內側上方，每排 3 具，喉口水平朝外上方；擺法為示意），12 喉、每喉供一缸 ----
  E.carbs = []; E.throttles = [];
  BANKS.forEach((bk, b) => { for (let k = 0; k < 3; k++) {
    const z = (CYLS[b * 6 + k * 2].z + CYLS[b * 6 + k * 2 + 1].z) / 2, g = new THREE.Group(); at(g, C0.x + (b ? 0.32 : -0.32), C0.y + 2.3, z);
    g.rotation.z = (b ? -1 : 1) * 0.5;
    g.add(mk(new THREE.BoxGeometry(0.5, 0.42, 0.85), '#e2551b', 'fuel'));
    for (const tz of [-0.21, 0.21]) {
      g.add(mk(new THREE.CylinderGeometry(0.17, 0.2, 0.32, 16, 1, true).translate(0, 0.37, tz), '#d3d7db', 'fuel'));   // 進氣喇叭口
      // 節氣門（蝶形閥，throttle butterfly）：關閉時圓片擋住喉口；car-lab.js 2.3 依節氣門開度繞 x 軸轉開
      const tp = new THREE.Group(); tp.position.set(0, 0.22, tz); g.add(tp);
      tp.add(mk(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16), '#1f2328', 'fuel', { outline: false })); E.throttles.push(tp); }
    E.carbs.push(g);
  } });
  // 進氣歧管：化油器兩側 → 兩排進氣口
  for (const c of CYLS) { const d = dirOf(c.bank.beta), n = latOf(c.bank.beta), p = new THREE.Vector3(C0.x + d.x * (HEAD_T - 0.15) + n.x * c.bank.inner * 0.55, C0.y + d.y * (HEAD_T - 0.15) + n.y * c.bank.inner * 0.55, c.z);
    E.root.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(C0.x + (c.b ? 0.25 : -0.25), C0.y + 2.05, c.z), p]), 8, 0.11, 10), '#e8a87c', 'fuel', { outline: false })); }
  // ---- 點火：2 個分電盤（推測：由兩排進氣凸輪軸左端帶動）＋2 個高壓線圈 ----
  E.dist = [];
  E.cams.filter(cm => cm.k === 'in').forEach(cm => {
    const g = new THREE.Group(); g.position.set(0, 0, zMin - 0.35); cm.g.add(g);
    g.add(mk(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 20).rotateX(Math.PI / 2), '#2b2f35', 'ignition'));
    g.add(mk(new THREE.CylinderGeometry(0.25, 0.2, 0.18, 20).rotateX(Math.PI / 2).translate(0, 0, -0.28), '#c92a2a', 'ignition'));
    const rotor = mk(new THREE.BoxGeometry(0.05, 0.2, 0.04).translate(0, 0.1, -0.4), '#f1f3f5', 'ignition'); g.add(rotor);
    E.dist.push(g);
  });
  for (const s of [-1, 1]) at(mk(new THREE.CylinderGeometry(0.2, 0.2, 0.75, 16).rotateX(Math.PI / 2), '#9a4fbf', 'ignition'), C0.x + s * 1.75, C0.y + 2.6, zMin - 0.2);
  // ---- 起動馬達：小齒輪咬飛輪齒圈（前下方） ----
  const sa = 135 * D2R, sr = FLY_R + 0.03 + 0.11;
  const st = new THREE.Group(); at(st, C0.x + Math.sin(sa) * sr, C0.y + Math.cos(sa) * sr, FLY_Z); E.starter = st;
  st.add(mk(new THREE.CylinderGeometry(0.28, 0.28, 0.95, 20).rotateX(Math.PI / 2).translate(0, 0, 0.62), '#9a4fbf', 'electric'));
  E.pinion = mk(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12).rotateX(Math.PI / 2), STEEL, 'electric'); st.add(E.pinion);
  // ---- 水泵（右端前下，由正時鏈帶動，推測） ----
  E.pump = at(mk(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 20).rotateX(Math.PI / 2), '#1c9fb3', 'cooling'), C0.x + 1.1, C0.y - 0.5, zMax + 0.5);
  E.zMin = zMin; E.zMax = zMax;
  return E;
}

// 每幀：依曲軸角 θ（度）擺好活塞、連桿、氣門、凸輪、火花
// o.load：負載 0–1（2.1 滑桿；燃燒氣體顏色變淡）；o.thr：節氣門開度 0–1（2.3 滑桿；蝶形閥轉開）
export function poseV12(E, th, o = {}) {
  const run = o.run !== false, adv = o.adv ?? 30, load = o.load ?? 1;
  if (o.thr !== undefined) { const a = o.thr * 80 * D2R; for (const t of E.throttles) t.rotation.x = a; }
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
  for (const v of E.valves) { const l = liftOf(phaseOf(v.c, th), v.k) * U(VT.lift) * VT.show; v.vg.position.set(v.base.x - v.d.x * l, v.base.y - v.d.y * l, v.base.z); }
  E.pinion.rotation.z = -th * RING / PINION * D2R;
  E.pinion.position.z = o.cranking ? 0 : -0.16;   // 起動時小齒輪推出咬合，運轉後退回
}
