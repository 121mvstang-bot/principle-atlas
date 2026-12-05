// 原理圖鑑｜汽車：車殼與底盤。車殼用 js/data/car-glb.js 的 Countach 模型（loadCarBody）；載不到時用程序建立的示意外形（buildShell 等）。
// 座標同 car-lab.js：1 單位 = 0.1 m；+x 車頭、+y 上、+z 右；原點 = 後軸中心下方地面。
// 外形尺寸（lambocars：Countach LP400）：全長 4,140 mm、全寬 1,890 mm、全高 1,070 mm、軸距 2,450 mm、輪距前 1,500／後 1,520 mm。
// 示意外形的前後懸長度、離地高度、斷面形狀是看照片估計的（估計值）。
// 車殼模型目前是開發期暫用（Sketchfab「1989 Lamborghini Countach 25th Anniversary」，Ddiaz Design，疑似遊戲擷取），正式公開前要換成授權乾淨的模型；
//   換模型時只要重寫 js/data/car-glb.js（window.CAR_GLB_B64），輪胎網格名稱若不同，改 loadCarBody() 的 'Wheel2A_' 比對字串。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const DIM = { L: 41.4, W: 18.9, H: 10.7, WB: 24.5, trackF: 15.0, trackR: 15.2, rW: 3.0, tireW: 2.05, rimR: 1.78, x0: -7.4 };   // rW：3D 輪心高度 0.30 m（配合車殼模型的輪胎；計算車速用 0.32 m）；rimR：14 吋輪圈；前後懸長度估計值
const lerpTab = (tab, x) => { if (x <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i], t = (x - x0) / (x1 - x0), s = t * t * (3 - 2 * t); return y0 + (y1 - y0) * s; } return tab[tab.length - 1][1]; };
// 側面輪廓（估計值，楔形車身）：上緣、下緣、半寬
const TOP = [[-7.4, 7.0], [-6.8, 8.4], [-2, 8.9], [4, 9.4], [8, 10.4], [10.5, 10.7], [13, 10.5], [16, 9.3], [22, 7.3], [28, 5.7], [32.5, 4.5], [34, 3.7]];
const BOT = [[-7.4, 3.0], [-6, 1.5], [-3, 1.3], [30, 1.3], [33, 1.9], [34, 2.8]];
const HW = [[-7.4, 8.3], [-5, 9.35], [0, 9.45], [24, 9.3], [30, 8.6], [34, 6.8]];
const TAPER = [[-7.4, 0.15], [2, 0.22], [7, 0.45], [14, 0.45], [18, 0.25], [34, 0.1]];   // 車頂往內收（座艙玻璃屋）
export function bodyPoint(x, a) {
  const n = 4, c = Math.cos(a), s = Math.sin(a), cz = Math.sign(c) * Math.abs(c) ** (2 / n), cy = Math.sign(s) * Math.abs(s) ** (2 / n);
  const top = lerpTab(TOP, x), bot = lerpTab(BOT, x), mid = (top + bot) / 2, half = (top - bot) / 2;
  return new THREE.Vector3(x, mid + half * cy, lerpTab(HW, x) * cz * (1 - lerpTab(TAPER, x) * Math.max(0, cy) ** 2));
}
function hullGeo() {
  const NX = 90, NA = 48, x1 = DIM.x0 + DIM.L, pos = [], idx = [];
  for (let i = 0; i <= NX; i++) {
    const x = DIM.x0 + (x1 - DIM.x0) * i / NX, end = i === 0 || i === NX;
    for (let j = 0; j < NA; j++) { const p = bodyPoint(x, j / NA * Math.PI * 2); if (end) { const c = bodyPoint(x, 0).add(bodyPoint(x, Math.PI)).multiplyScalar(0.5); p.lerp(c, 0.92); } pos.push(p.x, p.y, p.z); }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA, c = a + NA, d = b + NA; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function hullLines() {   // 線框：縱向特徵線＋幾個斷面
  const pts = [], x1 = DIM.x0 + DIM.L;
  const line = f => { for (let k = 0; k < f.length - 1; k++) pts.push(f[k], f[k + 1]); };
  for (const a of [Math.PI / 2, Math.PI * 0.2, Math.PI * 0.8, 0.02, Math.PI - 0.02, -0.5, Math.PI + 0.5]) { const f = []; for (let i = 0; i <= 80; i++) f.push(bodyPoint(DIM.x0 + 0.15 + (DIM.L - 0.3) * i / 80, a)); line(f); }
  for (const x of [-6.6, -3.3, 3.3, 7, 10.5, 16, 21.2, 27.8, 33]) { const f = []; for (let j = 0; j <= 48; j++) f.push(bodyPoint(x, j / 48 * Math.PI * 2)); line(f); }
  return new THREE.BufferGeometry().setFromPoints(pts);
}
// 車殼（示意）：半透明面＋線框；不進描邊（半透明面的背面描邊會整片變黑）
export function buildShell(parent) {
  const g = new THREE.Group(); parent.add(g);
  g.add(new THREE.Mesh(hullGeo(), new THREE.MeshBasicMaterial({ color: '#c9a227', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })));
  g.add(new THREE.LineSegments(hullLines(), new THREE.LineBasicMaterial({ color: '#8a7330', transparent: true, opacity: 0.55 })));
  return g;
}
// 車輪（示意外形，車殼模型載不到時才用）：LP400 原廠 Michelin XWX 前 205/70、後 215/70 VR14 輪胎＋Campagnolo 14 吋輪圈（前 7.5、後 9.5 吋寬；Wikipedia、Supercar Nostalgia），示意外形前後同尺寸；group 原點在輪心，rotation.z = −角度
export function buildWheel(mk, side) {
  const w = new THREE.Group(), r = DIM.rW, tw = DIM.tireW, ri = DIM.rimR;
  const prof = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; prof.push(new THREE.Vector2(ri + (r - ri) * (0.5 + 0.5 * Math.sin(a) ** 0.35), -tw / 2 + tw * (1 - Math.cos(a)) / 2)); }
  w.add(mk(new THREE.LatheGeometry(prof, 40).rotateX(Math.PI / 2), '#2b2f35', 'wheel'));
  w.add(mk(new THREE.CylinderGeometry(ri, ri, tw * 0.9, 32, 1, true).rotateX(Math.PI / 2), '#b9bdc0', 'wheel'));
  w.add(mk(new THREE.CylinderGeometry(ri * 0.95, ri * 0.95, 0.08, 32).rotateX(Math.PI / 2).translate(0, 0, side * tw * 0.22), '#d3d7db', 'wheel'));
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; const sp = mk(new THREE.BoxGeometry(0.22, ri * 0.8, 0.06).translate(0, ri * 0.5, side * tw * 0.27), '#8d96a3', 'wheel', { outline: false }); sp.rotation.z = a; w.add(sp); }
  w.add(mk(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, side * tw * 0.35), '#e2b13c', 'wheel'));   // 中央快拆螺帽
  return w;
}
// 底盤（示意）：兩側箱形門檻、前後橫樑、座艙隔板、座椅、方向盤（左駕）
export function buildChassis(parent, mk) {
  const g = new THREE.Group(); parent.add(g);
  const box = (sx, sy, sz, x, y, z, col = '#8d96a3', sys = 'chassis') => { const m = mk(new THREE.BoxGeometry(sx, sy, sz), col, sys); m.position.set(x, y, z); g.add(m); return m; };
  for (const s of [-1, 1]) box(20, 1.1, 1.2, 14.0, 1.9, s * 8.0);                          // 門檻（Countach 實為鋼管車架，這裡簡化，示意）
  box(1.0, 0.8, 15.2, 8.0, 1.8, 0); box(1.0, 0.8, 15.2, 23.5, 1.8, 0); box(1.0, 0.8, 15.2, -3.6, 2.0, 0);
  const bh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.4, 13.6), new THREE.MeshBasicMaterial({ color: '#aeb6c1', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));   // 座艙與引擎室之間的隔板（半透明，不擋引擎）
  bh.position.set(7.4, 5.0, 0); g.add(bh); g.userData.bulkhead = bh;
  for (const s of [-1, 1]) {
    box(2.6, 0.5, 3.4, 10.4, 2.2, s * 3.9, '#6b4a2f', 'body'); const back = box(0.5, 3.6, 3.4, 8.9, 4.0, s * 3.9, '#6b4a2f', 'body'); back.rotation.z = 0.5;   // 座椅在變速箱兩側
  }
  const sw = mk(new THREE.TorusGeometry(1.75, 0.12, 8, 32).rotateY(Math.PI / 2).rotateZ(0.45), '#2b2f35', 'body'); sw.position.set(13.6, 6.0, -3.9); g.add(sw);   // 方向盤（左駕）
  return g;
}

// 車殼模型的輪拱校正（loadCarBody）：檔案裡 4 個輪胎（L:Wheel2A_*）的擺位和車殼（c:*）對不上 —— 只用輪胎對齊時，車殼底部貼地（y ≈ −0.3），
//   輪拱圓心只在離地 1.1–1.4、比輪心低約 1.8，前輪也比輪拱中心偏後 0.8；看起來輪子「太低、太外側」。
//   改成以車殼本身的輪拱定位：ARCH = 只用輪胎對齊（舊算法，下稱「原始座標」）時，從側面水平射線量到的輪拱開口圓心（圓擬合；前 R 3.37、後 R 3.45）；
//   前懸吊轉向節（SuspensionF4）外框中心 x 25.35、y ≈ 1.0，和前輪拱圓心一致。
//   FIT：縮放 s 使前後輪拱圓心距 = 軸距 DIM.WB，後輪拱圓心移到 x = 0，車殼抬高 dy 使前後輪拱圓心平均落在輪心高度（前輪心高出圓心 0.07、後輪低 0.07）。
//   結果：車頂約 1,090 mm（規格 1,070）、側裙離地約 160 mm。換車殼模型時要重量 ARCH。
const ARCH = { xF: 25.34, yF: 1.13, xR: 0.56, yR: 1.35 };
export const FIT = { s: DIM.WB / (ARCH.xF - ARCH.xR), x0: ARCH.xR, dy: 1.75 };
const fitPt = (x, y, z) => [FIT.s * (x - FIT.x0), FIT.s * y + FIT.dy, FIT.s * z];   // 原始座標 → 校正後的車身座標
// 方向盤輪圈中心與轉向柱軸（車身座標，指向駕駛）：從車殼模型 SteeringWheel5 量的（輪圈頂點外框中心、PCA 法線；原始座標 [17.81, 5.61, −3.455] 經 FIT 轉換）
export const SW = { c: fitPt(17.81, 5.61, -3.455), a: [-0.96, 0.28, 0] };
// 前軸的程序教學件（5.1、6 節才顯示；示意尺寸，估計值）：
//   steer：轉向柱下段（中間軸）→ 小齒輪 → 齒條（在前軸前方，前置轉向）→ 左右轉向拉桿 → 轉向臂（掛在車輪的轉向樞軸上）
//   susp：左右前輪不等長雙 A 臂＋彈簧避震器（coil-over）＋轉向節；內側樞軸固定在車身（跟著車身下沉 dy），外側球接頭跟著車輪上下（bump）
// mk(geo, col, sys) = car-lab.js 的 M()（toon＋描邊）；系統：轉向件 'steer'、懸吊件 'susp'（car-lab.js 的 SYS）。update() 每幀呼叫。
export function buildFrontRig(parent, mk) {
  const Y = new THREE.Vector3(0, 1, 0), steer = new THREE.Group(), susp = new THREE.Group(); parent.add(steer, susp); steer.visible = susp.visible = false;
  const rod = (r, col, g, seg = 10) => { const m = mk(new THREE.CylinderGeometry(r, r, 1, seg).translate(0, 0.5, 0), col, g === steer ? 'steer' : 'susp'); g.add(m); return m; };   // 單位長、底端在原點
  const span = (m, a, b) => { const d = b.clone().sub(a), L = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(Y, d.divideScalar(L || 1)); m.scale.set(1, L, 1); };
  // ---- 轉向 ----
  const A = new THREE.Vector3(...SW.a).normalize(), RK = { x: 25.6, y: 3.3, half: 3.7, zp: SW.c[2] };
  const P1 = new THREE.Vector3(...SW.c).addScaledVector(A, -3.4), P2 = new THREE.Vector3(RK.x - 0.2, RK.y + 0.45, RK.zp);
  span(rod(0.1, '#9aa3ad', steer), P1, P2);                                                          // 中間軸（方向盤軸下段，示意）
  const pin = new THREE.Group(); pin.position.copy(P2); pin.quaternion.setFromUnitVectors(Y, P2.clone().sub(P1).normalize()); steer.add(pin);
  pin.add(mk(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 16), '#d9a42b', 'steer'));
  for (let k = 0; k < 8; k++) { const t = mk(new THREE.BoxGeometry(0.12, 0.4, 0.14).translate(0.34, 0, 0), '#d9a42b', 'steer', { outline: false }); t.rotation.y = k / 8 * Math.PI * 2; pin.add(t); }
  const rack = new THREE.Group(); rack.position.set(RK.x, RK.y, 0); steer.add(rack);
  rack.add(mk(new THREE.CylinderGeometry(0.15, 0.15, RK.half * 2, 12).rotateX(Math.PI / 2), '#c3c9d1', 'steer'));
  for (let k = 0; k < 14; k++) { const t = mk(new THREE.BoxGeometry(0.1, 0.12, 0.07), '#d9a42b', 'steer', { outline: false }); t.position.set(0, 0.16, RK.zp + (k - 6.5) * 0.17); rack.add(t); }   // 齒條齒（小齒輪附近）
  for (const z of [-2.0, 2.0]) { const h = mk(new THREE.CylinderGeometry(0.27, 0.27, 1.6, 14).rotateX(Math.PI / 2), '#5b6270', 'steer'); h.position.set(RK.x, RK.y, z); steer.add(h); }   // 齒條殼（固定在車身）
  const tie = { FL: rod(0.09, '#8d96a3', steer), FR: rod(0.09, '#8d96a3', steer) }, arm = {};
  for (const k of ['FL', 'FR']) { arm[k] = rod(0.11, '#8d96a3', steer); }
  // ---- 懸吊（兩側；s = −1 左、+1 右；座標相對輪心） ----
  const SU = {};
  const helix = (() => { const pts = [], Lr = 4.4, n = 8; for (let i = 0; i <= n * 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(0.42 * Math.cos(a), Lr * i / (n * 24), 0.42 * Math.sin(a))); }
    return { geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 24, 0.065, 6), Lr }; })();
  for (const [k, s] of [['FL', -1], ['FR', 1]]) {
    const g = new THREE.Group(); susp.add(g);
    const u = { g, s, legs: [rod(0.13, '#8d96a3', g), rod(0.13, '#8d96a3', g), rod(0.14, '#8d96a3', g), rod(0.14, '#8d96a3', g)], up: rod(0.22, '#9aa3ad', g),
      spr: mk(helix.geo, '#d9a42b', 'susp'), dBody: rod(0.22, '#3a3f45', g), dRod: rod(0.09, '#c3c9d1', g),
      // 內側樞軸（車身）、外側球接頭（相對輪心）、避震器上座（車身）
      uIn: [new THREE.Vector3(23.4, 4.75, s * 4.4), new THREE.Vector3(25.6, 4.75, s * 4.4)], lIn: [new THREE.Vector3(23.0, 1.75, s * 3.6), new THREE.Vector3(26.0, 1.75, s * 3.6)],
      uOut: new THREE.Vector3(0, 1.45, -s * 0.3), lOut: new THREE.Vector3(0, -1.5, -s * 0.4), top: new THREE.Vector3(24.5, 6.0, s * 4.9) };   // 外側球接頭在輪圈裡（輪心往內 0.3–0.4；原本往外 0.8–1.0，轉向節露在輪圈面外）
    g.add(u.spr); SU[k] = u;
    // 內側襯套（車身上的樞軸，沿 x）、外側球接頭、避震器上座：看得出臂是「繞哪裡擺」
    u.bush = [...u.uIn, ...u.lIn].map(() => { const b = mk(new THREE.CylinderGeometry(0.24, 0.24, 0.55, 14).rotateZ(Math.PI / 2), '#5b6270', 'susp'); g.add(b); return b; });
    u.ball = [0, 1].map(() => { const b = mk(new THREE.SphereGeometry(0.24, 14, 10), '#c3c9d1', 'susp'); g.add(b); return b; });
    u.cap = mk(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 18), '#5b6270', 'susp'); g.add(u.cap);
  }
  // 雙 A 臂：外側點繞內側樞軸線（沿 x）轉，臂長不變；回傳新的外側點
  const swing = (inn, out0, dy, h) => { const yi = inn.y + dy, r = Math.hypot(out0.y - inn.y, out0.z - inn.z), ry = out0.y + h - yi, rz = Math.sign(out0.z - inn.z) * Math.sqrt(Math.max(0, r * r - ry * ry)); return new THREE.Vector3(out0.x, yi + ry, inn.z + rz); };
  const _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function update(o) {   // o = { wheels: WH, rack: 齒條位移（場景單位，+ = 往 +z）, pinA: 小齒輪轉角 rad, dy: 車身下沉, bump: { FL, FR }（場景單位）, cut: 右半剖開 }
    if (steer.visible) {
      rack.position.z = o.rack; pin.children.forEach(c => { c.rotation.y = (c.userData.a0 ??= c.rotation.y) + o.pinA; });
      for (const k of ['FL', 'FR']) { const w = o.wheels[k]; if (!w) continue; const s = k === 'FL' ? -1 : 1;
        parent.updateMatrixWorld(true); _p.set(1.1, 0.3, -s * 1.1); w.steer.localToWorld(_p); parent.worldToLocal(_p);   // 轉向臂端點（輪心前方、內側）
        _q.set(0, 0, 0); w.steer.localToWorld(_q); parent.worldToLocal(_q); _q.add(new THREE.Vector3(0, 0.3, -s * 0.9));
        span(arm[k], _q, _p); span(tie[k], new THREE.Vector3(RK.x, RK.y, s * RK.half + o.rack), _p); }
    }
    if (susp.visible) for (const [k, u] of Object.entries(SU)) {
      const w = o.wheels[k]; u.g.visible = !(o.cut && u.s > 0); if (!w || !u.g.visible) continue;
      const c = w.c, h = o.bump[k] || 0, dy = o.dy;
      const uo = swing(u.uIn[0], c.clone().add(u.uOut), dy, h), lo = swing(u.lIn[0], c.clone().add(u.lOut), dy, h);
      const sh = v => v.clone().setY(v.y + dy);
      span(u.legs[0], sh(u.uIn[0]), uo); span(u.legs[1], sh(u.uIn[1]), uo); span(u.legs[2], sh(u.lIn[0]), lo); span(u.legs[3], sh(u.lIn[1]), lo);
      span(u.up, lo, uo);
      [...u.uIn, ...u.lIn].forEach((p, i) => u.bush[i].position.copy(sh(p))); u.ball[0].position.copy(uo); u.ball[1].position.copy(lo);
      const lm = sh(u.lIn[0]).setX(c.x).lerp(lo, 0.65), tp = sh(u.top), d = tp.clone().sub(lm), L = d.length(); d.divideScalar(L);
      u.spr.position.copy(lm); u.spr.quaternion.setFromUnitVectors(Y, d); u.spr.scale.set(1, L / helix.Lr, 1); u.cap.position.copy(tp); u.cap.quaternion.copy(u.spr.quaternion);
      span(u.dBody, tp, tp.clone().addScaledVector(d, -L * 0.55)); span(u.dRod, lm, lm.clone().addScaledVector(d, L * 0.6));
    }
  }
  return { steer, susp, update };
}

function loadScript(src) { if (window.ASSET) return window.ASSET.script(src);   // 有讀取進度（js/core/asset-load.js），汽車頁的讀取進度條用
  return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }
const nameOf = o => { let s = ''; for (let n = o; n; n = n.parent) s += ' ' + (n.name || ''); return s; };
// 載入 js/data/car-glb.js（base64 .glb，gltfpack -cc 壓縮 → MeshoptDecoder）並對齊到車身座標：
//   用 4 個輪胎網格（名稱含 Wheel2A_LF／RF／LR／RR）量出前進方向、軸距、輪胎半徑；glTF 為 Y-up，所以 +y 直接當上；右側 = 前進 × 上。
//   縮放到軸距 = DIM.WB（2,450 mm），後軸中心放在 (0, 輪胎半徑, 0)（原始座標）；再用 FIT 改以車殼輪拱對齊，最後把車輪搬進輪拱（見 FIT 的說明）。
// 回傳 { root, meshes, wheels: { LF, RF, LR, RR: { c, steer, spin } }, boot, fit }；找不到檔案或資料為 null 時回傳 null（改用示意外形）。
export async function loadCarBody(parent) {
  if (window.CAR_GLB_B64 === undefined) { try { await loadScript('js/data/car-glb.js?v=0950'); } catch (e) { return null; } }
  if (!window.CAR_GLB_B64) return null;
  const bin = Uint8Array.from(atob(window.CAR_GLB_B64), c => c.charCodeAt(0));
  const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise((ok, bad) => ld.parse(bin.buffer, '', ok, bad));
  const sc = gltf.scene; sc.updateMatrixWorld(true);
  const meshes = []; sc.traverse(o => { if (o.isMesh) meshes.push(o); });
  const boxW = o => new THREE.Box3().setFromObject(o);
  const tire = {}; for (const k of ['LF', 'RF', 'LR', 'RR']) { const ms = meshes.filter(o => nameOf(o).includes('Wheel2A_' + k)); if (!ms.length) return null; const b = new THREE.Box3(); ms.forEach(o => b.union(boxW(o))); tire[k] = b; }
  const cen = b => b.getCenter(new THREE.Vector3()), mid = (a, b) => cen(tire[a]).add(cen(tire[b])).multiplyScalar(0.5);
  // 輪圈（WheelFL6／WheelRL6，左右各一份）在檔案裡停在原點（原本靠實例化擺位，轉檔後遺失）：整組搬到對應輪胎的中心。
  //   本地 x 為正的一份是左輪（輪胎 Wheel2A_L* 也在 +x）。
  const rimG = {};
  for (const o of meshes) { const nm = nameOf(o), m = nm.match(/Wheel([FR])L6/); if (!m || /Wheel2A/.test(nm)) continue;
    const k = (nm.trim().startsWith('c') ? 'c' : '') + m[1]; (rimG[k] ||= []).push(o); }
  for (const ms of Object.values(rimG)) {
    const b = new THREE.Box3(); ms.forEach(o => b.union(boxW(o))); const c = cen(b), fr = /WheelFL6/.test(nameOf(ms[0])) ? 'F' : 'R';
    const off = cen(tire[(c.x >= 0 ? 'L' : 'R') + fr]).sub(c);
    for (const o of ms) { const p = o.getWorldPosition(new THREE.Vector3()).add(off); o.parent.worldToLocal(p); o.position.copy(p); }
  }
  sc.updateMatrixWorld(true);
  const fC = mid('LF', 'RF'), rC = mid('LR', 'RR'), up = new THREE.Vector3(0, 1, 0);
  const f = fC.clone().sub(rC); f.y = 0; const wb = f.length(); f.normalize();
  const right = new THREE.Vector3().crossVectors(f, up).normalize();
  const rT = (tire.LR.max.y - tire.LR.min.y) / 2, k = DIM.WB / wb;
  const R = new THREE.Matrix4().makeBasis(f, up, right).transpose();           // 世界 → 車身方向
  const Mx = new THREE.Matrix4().makeTranslation(0, rT * k, 0).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-rC.x, -rC.y, -rC.z));
  Mx.premultiply(new THREE.Matrix4().makeScale(FIT.s, FIT.s, FIT.s)).premultiply(new THREE.Matrix4().makeTranslation(-FIT.s * FIT.x0, FIT.dy, 0));   // 原始座標 → 以輪拱校正（FIT）
  const root = new THREE.Group(); root.matrixAutoUpdate = false; root.matrix.copy(Mx); root.add(sc); parent.add(root); parent.updateMatrixWorld(true);
  const inv = parent.matrixWorld.clone().invert(), local = o => boxW(o).applyMatrix4(inv);
  const moveBy = (o, d) => { const p = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).add(d).applyMatrix4(parent.matrixWorld); o.parent.worldToLocal(p); o.position.copy(p); };
  // 輪胎＋卡鉗＋輪圈整組搬到輪拱中心：x = 0／DIM.WB，輪心高 = 輪胎半徑（著地），輪距 = DIM.trackF／trackR（LP400 1,500／1,520 mm）；
  //   輪圈外緣對齊輪胎外側面往內 RIM_IN（後輪圈在檔案裡比輪胎外側面凹進約 1.9）。左 = −z。
  const RIM_IN = 0.15;
  for (const kk of ['LF', 'RF', 'LR', 'RR']) {
    const tms = meshes.filter(o => nameOf(o).includes('Wheel2A_' + kk)), tb = new THREE.Box3(); tms.forEach(o => tb.union(local(o)));
    const cur = cen(tb), r = (tb.max.y - tb.min.y) / 2, sz = kk[0] === 'L' ? -1 : 1, fr = kk[1] === 'F';
    const d = new THREE.Vector3(fr ? DIM.WB : 0, r, sz * (fr ? DIM.trackF : DIM.trackR) / 2).sub(cur);
    const rims = meshes.filter(o => /Wheel/.test(nameOf(o)) && !/Wheel2A/.test(nameOf(o)) && cen(local(o)).distanceTo(cur) < r * 0.9);
    for (const o of [...tms, ...meshes.filter(o => nameOf(o).includes('Caliper' + kk)), ...rims]) moveBy(o, d);
    parent.updateMatrixWorld(true);
    if (rims.length) { const rb = new THREE.Box3(), nb = new THREE.Box3(); rims.forEach(o => rb.union(local(o))); tms.forEach(o => nb.union(local(o)));
      const dz = sz > 0 ? (nb.max.z - RIM_IN) - rb.max.z : (nb.min.z + RIM_IN) - rb.min.z; rims.forEach(o => moveBy(o, new THREE.Vector3(0, 0, dz))); parent.updateMatrixWorld(true); }
  }
  // 隱藏式頭燈（cAnimatedHeadLightL5／R5，各 7 個網格）在檔案裡也停在原點附近（父節點的擺位轉檔後遺失，同輪圈），落在車底 y ≈ 0。
  //   網格本身已是「收起」姿態（燈罩頂面斜率 ≈ 車頭鈑金斜率、燈面朝前下），只缺平移：整組搬進前葉子板上的燈槽。
  //   燈槽 = 前葉子板鈑金的開口，車身座標（本函式縮放後）約 x 29.2–30.8、|z| 4.6–8.2；燈罩（CarPaint 那片）中心對到 HL.x、±HL.z，後緣頂面貼齊鈑金 HL.y（由鈑金向下射線量得）。
  //   左右依名稱：L → z < 0（同 car-lab.js 的左＝−z、FenderFL 在 −z）。
  const [hx, hy, hz] = fitPt(30.0, 4.98, 6.4), HL = { x: hx, z: hz, y: hy };   // 原始座標量得 x 30.0、y 4.98、|z| 6.4，經 FIT 轉換
  for (const s of ['L', 'R']) {
    const ms = meshes.filter(o => new RegExp('AnimatedHeadLight' + s).test(nameOf(o))); if (!ms.length) continue;
    const lid = ms.filter(o => /CarPaint/.test((o.material && o.material.name) || '')), bL = new THREE.Box3(); (lid.length ? lid : ms).forEach(o => bL.union(local(o)));
    const d = new THREE.Vector3(HL.x - (bL.min.x + bL.max.x) / 2, HL.y - bL.max.y, (s === 'L' ? -HL.z : HL.z) - (bL.min.z + bL.max.z) / 2);
    for (const o of ms) { const p = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).add(d).applyMatrix4(parent.matrixWorld); o.parent.worldToLocal(p); o.position.copy(p); }
  }
  parent.updateMatrixWorld(true);
  const wc = {}; for (const kk of Object.keys(tire)) { const b = new THREE.Box3(); meshes.filter(o => nameOf(o).includes('Wheel2A_' + kk)).forEach(o => b.union(local(o))); wc[kk] = cen(b); }
  // 車輪：輪胎＋輪圈（名稱含 Wheel）掛到「轉向樞軸 → 滾動樞軸」；卡鉗跟轉向但不滾動
  const wheels = {}, used = new Set(), rr = rT * k;
  for (const [kk, c] of Object.entries(wc)) {
    const steer = new THREE.Group(); steer.position.copy(c); parent.add(steer); const spin = new THREE.Group(); steer.add(spin); parent.updateMatrixWorld(true);
    for (const o of meshes) { if (used.has(o)) continue; const nm = nameOf(o); if (!/Wheel|Caliper/.test(nm)) continue; const b = local(o), cc = cen(b);
      if (cc.distanceTo(c) > rr * 0.9) continue; used.add(o); (/Caliper/.test(nm) ? steer : spin).attach(o); }
    wheels[kk] = { c, steer, spin };
  }
  // 方向盤（SteeringWheel5 是一個網格：輪圈＋輻條、轉向柱護套、撥桿）：只把「輪圈平面附近」的三角形拆成新網格，掛到繞轉向柱軸轉的樞軸；
  //   柱軸方向 SW.a 是從模型量的（輪圈頂點 PCA 的法線），樞軸 = 輪圈頂點的外框中心。樞軸放在網格原本的父節點底下，車身下沉（labApply）時一起動。
  let sw = null; const swM = meshes.find(o => /SteeringWheel/.test(nameOf(o)));
  if (swM && swM.geometry.index) {
    const toCar = inv.clone().multiply(swM.matrixWorld), A = new THREE.Vector3(...SW.a).normalize(), C0 = new THREE.Vector3(...SW.c);
    const pa = swM.geometry.attributes.position, ix = swM.geometry.index.array, v = new THREE.Vector3(), near = new Uint8Array(pa.count);
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(toCar); near[i] = Math.abs(v.sub(C0).dot(A)) < 0.4 ? 1 : 0; }
    const rim = [], rest = []; for (let i = 0; i < ix.length; i += 3) (near[ix[i]] && near[ix[i + 1]] && near[ix[i + 2]] ? rim : rest).push(ix[i], ix[i + 1], ix[i + 2]);
    if (rim.length > 300 * 3) {
      const gR = swM.geometry.clone(); gR.setIndex(rim); const gS = swM.geometry.clone(); gS.setIndex(rest); swM.geometry = gS;
      const rimM = new THREE.Mesh(gR, swM.material); rimM.name = 'SteeringWheelRim'; rimM.position.copy(swM.position); rimM.quaternion.copy(swM.quaternion); rimM.scale.copy(swM.scale);
      swM.parent.add(rimM); parent.updateMatrixWorld(true);
      const bb = new THREE.Box3(); for (let i = 0; i < pa.count; i++) if (near[i]) bb.expandByPoint(v.fromBufferAttribute(pa, i).applyMatrix4(toCar));
      const c = bb.getCenter(new THREE.Vector3()), Pl = swM.parent.matrixWorld.clone().invert().multiply(parent.matrixWorld);
      const pivot = new THREE.Group(); pivot.position.copy(c.clone().applyMatrix4(Pl)); swM.parent.add(pivot); parent.updateMatrixWorld(true); pivot.attach(rimM);
      meshes.push(rimM); sw = { pivot, axis: A.clone().transformDirection(Pl), c };
    }
  }
  // 引擎後蓋（Boot）：鉸鏈在前緣上方
  const bootMs = meshes.filter(o => /Boot/.test(nameOf(o))); let boot = null;
  if (bootMs.length) { const b = new THREE.Box3(); bootMs.forEach(o => b.union(local(o))); boot = new THREE.Group(); boot.position.set(b.max.x, b.max.y, 0); parent.add(boot); parent.updateMatrixWorld(true); bootMs.forEach(o => boot.attach(o)); boot.userData.len = b.max.x - b.min.x; }
  return { root, meshes, wheels, boot, sw, nameOf, fit: { k: k * FIT.s, wb: wc.LF.x - wc.LR.x, rT: wc.LR.y, rTF: wc.LF.y, trackF: wc.LF.distanceTo(wc.RF), trackR: wc.LR.distanceTo(wc.RR), front: f.toArray().map(v => +v.toFixed(3)) } };
}
