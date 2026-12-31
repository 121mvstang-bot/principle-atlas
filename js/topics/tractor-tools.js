// 曳引機：農具（犁、旋耕機、割草機）。田區場景、翻土與割草效果在 tractor-field.js
// 農具座標：原點在兩支下拉桿末端的中點，-x 往後、+y 上；h0 = 舉升最低時下拉桿末端離地高度（場景單位，1 單位 = 0.1535 m）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTools } from './tools-loader.js?v=1500';

// 農具幾何：自製 CAD（3D Builds，js/data/tools-cad.js），第一次裝農具才下載；載入失敗時 buildTool 退回下面的程序化農具
let CAD = null;
export const loadCad = () => loadTools().then(c => { CAD = c; }, e => { console.warn('農具 CAD 載入失敗，改用程序化農具', e); });
const SMALL = Math.min(innerWidth, innerHeight) < 600;   // 手機：省掉鏈條與螺栓

const U = m => m / 0.1535;
// ---- 犁的鏵數與牽引阻力（估計值）----
// 1. 鏵數（12/10 改為 Fiat 311R）：約 30 hp（22 kW）@ 2,200 rpm（同系列 312R；和 tractor-lab.js 的 ENG 一致）。
//    中等土壤每個 14 吋（356 mm）犁鏵約需 15–20 hp（經驗值，估計值）→ 2 鏵。
//    本頁駕駛模型的後輪抓地上限 F = μ × 後輪荷重比 × m × g = 0.7 × 0.65 × 1,420 kg × 9.81 m/s² ≈ 6.3 kN（估計值）；
//    3 鏵阻力約 6.7 kN 會超過抓地上限 → 選 2 鏵 14 吋。
// 2. 牽引阻力 D = k × d × w（比阻力 × 耕深 × 耕寬）：
//    k = 35 kPa（砂質壤土，估計值；黏重土可達 70–100 kPa）、d = 0.18 m、w = 2 × 0.356 m = 0.71 m → D = 35,000 × 0.18 × 0.71 ≈ 4.5 kN。
//    3 檔約 6.2 km/h（1.7 m/s）時牽引功率 ≈ 4.5 kN × 1.7 m/s ≈ 7.6 kW，約為引擎額定 22 kW 的三分之一。
const PLOW = { n: 2, bw: 0.356, d: 0.18, k: 35000 };
PLOW.w = PLOW.n * PLOW.bw; PLOW.draft = Math.round(PLOW.k * PLOW.d * PLOW.w);
export const TOOLS = {
  plow:   { name: '犁（雙鏵鏵式犁）', en: 'moldboard plow', width: +PLOW.w.toFixed(2), depth: PLOW.d, draft: PLOW.draft, pto: false, field: 'soil', gearMax: 3, bottoms: PLOW.n,
            calc: `D = k·d·w = ${PLOW.k / 1000} kPa × ${PLOW.d} m × ${PLOW.w.toFixed(2)} m（估計值）` },
  tiller: { name: '旋耕機', en: 'rotary tiller', width: 1.49, depth: 0.12, draft: 1200, pto: true, field: 'soil', power: 12, gearMax: 1 },   // 12/10：30 hp 機型，吸收功率改 12 kW（估計值）
  mower:  { name: '割草機', en: 'rotary mower', width: 1.37, depth: -0.06, draft: 300, pto: true, field: 'grass', power: 6, gearMax: 4 },   // 12/22 trb：改 6 前進檔後，犁 3 檔（6.2 km/h）、割草機 4 檔（9.4 km/h），車速和原本 4 檔時的 2、3 檔相近
};
const cyl = (r, h, n = 16) => new THREE.CylinderGeometry(r, r, h, n);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

// ---------- 犁用的幾何工具 ----------
const V0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1), Y_ = new THREE.Vector3(0, 1, 0);
// 靜態零件依顏色合併成一個網格（每色一個 Mesh＋一層描邊）：三鏵犁約 200 個零件 → 約 10 個 draw call
function batcher() {
  const by = new Map(), m4 = new THREE.Matrix4();
  const add = (geo, col, pos, quat) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (pos || quat) g.applyMatrix4(m4.compose(pos || V0, quat || Q0, V1));
    if (!by.has(col)) by.set(col, []); by.get(col).push(g); };
  const flush = (mk, par) => { for (const [col, gs] of by) par.add(mk(gs.length > 1 ? mergeGeometries(gs) : gs[0], col)); by.clear(); };
  return { add, flush };
}
// 曲面 S(u, v) 往背面加厚 t 的實體：正面、背面（共用頂點 → 平滑法線）＋四周側邊（側邊中段往外凸 0.35 t，看起來像倒角）
function sheetSolid(Sf, u0, u1, v0, v1, nu, nv, t) {
  const F = [], Nn = [], e = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
    F.push(Sf(u, v, new THREE.Vector3())); Sf(u + e, v, a).sub(Sf(u - e, v, b)); Sf(u, v + e, c).sub(Sf(u, v - e, d)); Nn.push(c.clone().cross(a).normalize()); }   // 法線 = ∂S/∂v × ∂S/∂u（朝向土壤那一面）
  const ctr = F.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(F.length), pos = [], idx = [], W = nu + 1, nf = F.length;
  const push = p => { pos.push(p.x, p.y, p.z); return pos.length / 3 - 1; };
  F.forEach(p => push(p)); F.forEach((p, k) => push(p.clone().addScaledVector(Nn[k], -t)));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = j * W + i, B = A + 1, C = A + W, D = C + 1;
    idx.push(A, C, B, B, C, D, nf + A, nf + B, nf + C, nf + B, nf + D, nf + C); }
  const loop = []; for (let i = 0; i <= nu; i++) loop.push(i); for (let j = 1; j <= nv; j++) loop.push(j * W + nu);
  for (let i = nu - 1; i >= 0; i--) loop.push(nv * W + i); for (let j = nv - 1; j >= 1; j--) loop.push(j * W);
  const ring = loop.map(k => { const f = F[k], n = Nn[k], o = f.clone().sub(ctr); o.addScaledVector(n, -o.dot(n)).normalize();
    return [f, f.clone().addScaledVector(n, -t / 2).addScaledVector(o, t * 0.35), f.clone().addScaledVector(n, -t)]; });
  for (let q = 0; q < ring.length; q++) { const r0 = ring[q], r1 = ring[(q + 1) % ring.length], o = r0[1].clone().sub(ctr);
    for (let s = 0; s < 2; s++) { const p0 = r0[s], p1 = r1[s], p2 = r0[s + 1], p3 = r1[s + 1], flip = p1.clone().sub(p0).cross(p2.clone().sub(p0)).dot(o) < 0;
      const i0 = push(p0), i1 = push(p1), i2 = push(p2), i3 = push(p3);
      if (flip) idx.push(i0, i2, i1, i1, i2, i3); else idx.push(i0, i1, i2, i1, i3, i2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 曲面的單層薄片（有 uv）：犁壁磨損亮面；off = 沿法線往外推的距離
function sheetOpen(Sf, u0, u1, v0, v1, nu, nv, off) {
  const pos = [], uv = [], idx = [], e = 1e-3, p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
    Sf(u + e, v, a).sub(Sf(u - e, v, b)); Sf(u, v + e, c).sub(Sf(u, v - e, d)); const n = c.cross(a).normalize(); Sf(u, v, p).addScaledVector(n, off);
    pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = j * (nu + 1) + i, B = A + 1, C = A + nu + 1, D = C + 1; idx.push(A, C, B, B, C, D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 犁壁曲面 S(u, v)（u 沿翼部、v 往上；原點＝鏵尖、溝底）：CAD、程序化犁、翻土帶（tractor-field.js）共用同一個式子
const MB_A0 = 25 * Math.PI / 180, MB_A1 = 100 * Math.PI / 180, MB_L = U(0.40) * (MB_A1 - MB_A0) / (Math.cos(MB_A0) - Math.cos(MB_A1)), MB_W = U(0.356), MB_U = U(0.56);
export function moldboard(u, v, o) { const al = MB_A0 + (MB_A1 - MB_A0) * v, k = MB_L / (MB_A1 - MB_A0), xd = -k * (Math.sin(al) - Math.sin(MB_A0)), yd = k * (Math.cos(MB_A0) - Math.cos(al));
  const th = (38 + 22 * Math.max(0, v) ** 1.5 + 10 * u * v) * Math.PI / 180, sx = u * MB_U * (1 + 0.2 * v);
  return o.set(xd - sx * Math.cos(th), yd * (1 + 0.22 * u * u), -MB_W / 2 + sx * Math.sin(th) + 0.16 * v * v * u); }
let _wearTex = null;
function wearTex() {   // 犁壁磨損亮面：中間亮、邊緣漸淡，沿土流方向的細刮痕
  if (_wearTex) return _wearTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(54, 40, 4, 64, 32, 64); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(240,244,248,0.6)'); gr.addColorStop(1, 'rgba(240,244,248,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 60; i++) { const y = Math.random() * 64; g.strokeStyle = `rgba(150,160,172,${0.15 + Math.random() * 0.25})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(Math.random() * 40, y); g.lineTo(60 + Math.random() * 68, y + (Math.random() - 0.5) * 6); g.stroke(); }
  _wearTex = new THREE.CanvasTexture(c); _wearTex.colorSpace = THREE.SRGBColorSpace; return _wearTex;
}

// 三鏵懸掛式鏵式犁（右翻）。工具座標：原點 = 兩個下掛點中點，-x 往後、+z 右側；yG = 地面
// 規格（估計值）：14 吋（356 mm）犁鏵 × 3、耕深 18 cm、犁體縱向間距 0.80 m、犁樑下淨高 0.66 m、圓盤犁刀直徑 46 cm、限深輪直徑 46 cm
// 顏色：犁架、犁柱、連接板漆紅；犁壁、犁鏵、犁脛是亮鋼色（犁鏵與犁壁下半部被土磨亮）；犁托鑄鐵深灰
function buildPlow(res, T, yG, mk) {
  const g = res.g, RED = '#b8322a', MB = '#aab3bd', SHARE = '#dfe4e9', SHIN = '#c9d0d7', LAND = '#8b939c', FROG = '#3d4248', BOLT = '#4a5057', PIN = '#9aa2ab', TIRE = '#2a2d31';
  const V = (x, y, z) => new THREE.Vector3(x, y, z), B = batcher();
  const D = U(T.depth), yB = yG - D, wC = U(0.356), H = U(0.40), L0 = U(0.56), Sb = U(0.80), yBeam = yG + U(0.66), x0 = -3.4, z0 = 1.9, n = T.bottoms || 3;
  // 兩點之間的方管（斷面 w × h）
  const qd = new THREE.Quaternion(), tube = (b0, a, b2, w = 0.28, h = w, col = RED) => { const d = b2.clone().sub(a), L = d.length();
    b0.add(new RoundedBoxGeometry(w, L, h, 2, Math.min(w, h) * 0.18), col, a.clone().addScaledVector(d, 0.5), qd.setFromUnitVectors(Y_, d.normalize()).clone()); };
  const rod = (b0, a, b2, r, col = PIN, seg = 10) => { const d = b2.clone().sub(a); b0.add(cyl(r, d.length(), seg), col, a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(Y_, d.normalize())); };
  // 螺栓：沿 axis 穿過，兩端六角頭／螺帽
  const bolt = (b0, p, axis, len = 0.8, r = 0.05) => { const q = new THREE.Quaternion().setFromUnitVectors(Y_, axis.clone().normalize());
    b0.add(cyl(r, len, 8), PIN, p, q); for (const s of [-1, 1]) b0.add(cyl(r * 2, 0.08, 6), BOLT, p.clone().addScaledVector(axis, s * len / 2), q); };
  // ---- 犁壁曲面：導線—母線法 ----
  // 導線（directrix）：犁脛前緣的側視曲線，從犁鏵處仰角 25° 彎到頂端 100°（略往前翻），弧長 Ld，讓頂端高度 = H
  // 母線（generatrix）：每個高度一條水平直線，與行進方向夾角 θ 隨高度變大（38° → 約 70°）→ 下方切土抬升、上方把土垡往右翻
  const S = moldboard;
  const Ssh = (u, v, o) => { S(u, v, o); const k = (1 - Math.min(1, u)) ** 3; o.x += 0.5 * k * (1 - v * 2.5); o.y -= 0.12 * k; return o; };   // 犁鏵：鏵尖往前、往下伸（入土角）
  const nrm = (u, v) => { const a = S(u + 1e-3, v, V()).sub(S(u - 1e-3, v, V())), c = S(u, v + 1e-3, V()).sub(S(u, v - 1e-3, V())); return c.cross(a).normalize(); };
  // 每個犁體共用的幾何（局部座標：鏵尖在原點附近，地面 y = D）
  const G = {
    share: sheetSolid(Ssh, 0, 1.02, 0, 0.2, 26, 4, 0.09),           // 犁鏵（可更換）
    shin: sheetSolid(S, 0, 0.1, 0.205, 1, 3, 14, 0.12),              // 犁脛（可更換的前緣）
    mold: sheetSolid(S, 0.105, 1, 0.205, 1, 30, 18, 0.07),           // 犁壁本體
    wear: sheetOpen(S, 0.11, 0.62, 0.21, 0.5, 14, 8, 0.012),         // 磨損亮面
  };
  const frogSh = new THREE.Shape(); frogSh.moveTo(-1.5, -wC / 2); frogSh.lineTo(-2.3, -wC / 2); frogSh.lineTo(-2.3, -0.25); frogSh.closePath();
  G.frog = new THREE.ExtrudeGeometry(frogSh, { depth: 1.95, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 2.1, 0);   // 犁托（平面三角形往下擠出）
  const matW = new THREE.MeshLambertMaterial({ color: '#ffffff', map: wearTex(), transparent: true, depthWrite: false });
  res.cuts = []; res.discs = [];   // cuts：每個犁體的鏵尖位置（y = 溝底），tractor-field.js 從這裡切溝、長出翻土帶、鋪土壟
  // ---- 掛架（headstock）：下掛點橫軸＋插銷、兩片 A 字側板（上拉桿三個孔）、橫樑、斜撐 ----
  B.add(cyl(0.11, 3.9).rotateX(Math.PI / 2), PIN);
  for (const s of [-1, 1]) { B.add(new THREE.SphereGeometry(0.2, 12, 8), PIN, V(0, 0, s * 1.7));                       // 下拉桿球頭
    B.add(new THREE.TorusGeometry(0.12, 0.025, 6, 12), BOLT, V(0, 0, s * 1.98)); B.add(cyl(0.025, 0.32, 6), PIN, V(0, -0.1, s * 1.98)); }   // 插銷環（linch pin）
  const top = V(-0.5, 3.2, 0); res.top = top;
  const aSh = new THREE.Shape(); aSh.moveTo(0.3, -0.3); aSh.lineTo(-1.35, -0.2); aSh.lineTo(-1.35, 3.0); aSh.lineTo(-0.95, 3.75); aSh.lineTo(-0.1, 3.75); aSh.closePath();
  for (const y of [2.85, 3.2, 3.55]) aSh.holes.push(new THREE.Path().absarc(-0.5, y, 0.08, 0, Math.PI * 2, true));   // 上拉桿掛點三個孔（調整犁的前後傾）
  const aGeo = new THREE.ExtrudeGeometry(aSh, { depth: 0.1, bevelEnabled: false, curveSegments: 10 });
  for (const s of [-1, 1]) B.add(aGeo, RED, V(0, 0, s * 0.42 - 0.05));
  rod(B, V(top.x, top.y, -0.6), V(top.x, top.y, 0.6), 0.075);                                                       // 上拉桿插銷
  B.add(new THREE.TorusGeometry(0.1, 0.022, 6, 12), BOLT, V(top.x, top.y, 0.62));
  // 主樑：直線斜放，穿過每支犁柱頂；dir = 往後一個犁體間距、往左一個耕寬
  const dir = V(-Sb, 0, -wC).normalize(), SbD = Math.hypot(Sb, wC), LT = k => V(x0 - k * Sb - 1.4, yBeam, z0 - k * wC - 0.86);
  const Pf = LT(0).addScaledVector(dir, -3.0), Pr = LT(n - 1).addScaledVector(dir, 1.4), beamAt = x => LT(0).addScaledVector(dir, (x - LT(0).x) / dir.x);
  tube(B, Pf, Pr, 0.62, 0.62);
  const Cl = V(-0.95, yBeam, -1.55), crossAt = z => Cl.clone().lerp(Pf, (z - Cl.z) / (Pf.z - Cl.z));
  tube(B, Cl, Pf, 0.55, 0.55);                                                                                      // 橫樑（掛架 → 主樑前端）
  for (const s of [-1, 1]) tube(B, V(-0.1, 0.05, s * 1.5), crossAt(s * 1.3), 0.26);                                 // 下斜撐
  tube(B, V(-0.6, 3.5, 0), beamAt(-6.5).add(V(0, 0.25, 0)), 0.24);                                                  // 上斜撐
  tube(B, Cl, LT(1).addScaledVector(dir, -0.8), 0.3);                                                               // 加強斜撐
  // 可調犁架：橫樑上的第一鏵耕寬調整螺桿＋曲柄
  const sc0 = crossAt(-1.3).add(V(0.15, 0.45, 0)), sc1 = crossAt(1.6).add(V(0.15, 0.45, 0));
  rod(B, sc0, sc1, 0.05); for (const p of [sc0, sc1]) B.add(box(0.2, 0.4, 0.2), RED, p.clone().add(V(0, -0.2, 0)));
  rod(B, sc0, sc0.clone().add(V(0, 0, -0.5)), 0.04); rod(B, sc0.clone().add(V(0, 0, -0.5)), sc0.clone().add(V(0.5, 0, -0.5)), 0.035); rod(B, sc0.clone().add(V(0.5, 0, -0.5)), sc0.clone().add(V(0.5, 0, -0.8)), 0.06, BOLT);
  // ---- 犁體 × n ----
  for (let k = 0; k < n; k++) {
    const xk = x0 - k * Sb, zk = z0 - k * wC, o = V(xk, yB, zk), L = p => p.clone().add(o);
    B.add(G.share, SHARE, o); B.add(G.shin, SHIN, o); B.add(G.mold, MB, o); B.add(G.frog, FROG, o);
    B.add(new RoundedBoxGeometry(3.47, 0.75, 0.1, 2, 0.03), LAND, L(V(-1.65, 0.4, -wC / 2 - 0.06)));                 // 犁側板（landside）
    B.add(new RoundedBoxGeometry(0.45, 0.14, 0.22, 1, 0.03), BOLT, L(V(-3.3, 0.07, -wC / 2 - 0.02)));                 // 犁踵
    for (const [u, v] of [[0.3, 0.1], [0.7, 0.1], [0.05, 0.45], [0.05, 0.8], [0.35, 0.33], [0.6, 0.68], [0.88, 0.5]]) {   // 埋頭螺栓
      const nn = nrm(u, v); B.add(cyl(0.075, 0.03, 10), BOLT, L(S(u, v, V()).addScaledVector(nn, 0.012)), new THREE.Quaternion().setFromUnitVectors(Y_, nn)); }
    const wm = mk(G.wear, matW, { outline: false }); wm.position.copy(o); g.add(wm);
    // 犁壁撐桿：犁壁背面上緣 → 犁柱
    rod(B, L(S(0.82, 0.78, V()).addScaledVector(nrm(0.82, 0.78), -0.12)), L(V(-1.3, 3.0, -0.78)), 0.07, BOLT);
    // 犁柱（鵝頸形扁鋼，0.42 × 0.26）：犁托頂 → 主樑
    const lt = LT(k), p0 = L(V(-1.9, 1.7, -0.85)), p1 = L(V(-1.3, 3.3, -0.86)), p2 = lt.clone().add(V(0, -0.1, 0));
    tube(B, p0, p1, 0.42, 0.26); tube(B, p1, p2, 0.42, 0.26);
    // 連接板：兩片夾住主樑與犁柱頂，四支螺栓
    const pd = V(-dir.z, 0, dir.x), yaw = new THREE.Quaternion().setFromAxisAngle(Y_, Math.atan2(-dir.z, dir.x));
    for (const s of [-1, 1]) B.add(new RoundedBoxGeometry(1.0, 1.15, 0.06, 1, 0.02), RED, lt.clone().addScaledVector(pd, s * 0.35).add(V(0, -0.2, 0)), yaw);
    for (const [a, h] of [[-0.38, -0.6], [0.38, -0.6], [-0.38, 0.22], [0.38, 0.22]]) bolt(B, lt.clone().addScaledVector(dir, a).add(V(0, h, 0)), pd, 0.9);
    res.cuts.push({ x: xk, y: yB, z: zk });
    // 圓盤犁刀：碟形刀盤（中間厚、刃口薄）、輪轂、叉架、立柱、夾座與支架
    const cx = xk + 1.35, cz = zk - wC / 2 + 0.12, rC = U(0.23), cy = yG - 0.5 * D + rC;
    const dg = new THREE.LatheGeometry([[0.001, 0.02], [0.25, 0.02], [rC * 0.7, -0.01], [rC * 0.98, -0.03], [rC, -0.005], [rC * 0.7, 0.03], [0.25, 0.07], [0.001, 0.08]].map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateX(Math.PI / 2);   // 點的順序決定法線朝外
    const disc = new THREE.Group(); disc.position.set(cx, cy, cz); g.add(disc); const DB = batcher();
    DB.add(dg, SHARE); DB.add(cyl(0.2, 0.3, 12).rotateX(Math.PI / 2), BOLT); for (let b = 0; b < 4; b++) DB.add(cyl(0.035, 0.34, 6).rotateX(Math.PI / 2), PIN, V(Math.cos(b * 1.57) * 0.12, Math.sin(b * 1.57) * 0.12, 0));
    DB.flush(mk, disc); res.discs.push(disc);
    const yk = V(cx - 0.2, cy + 1.75, cz);
    for (const s of [-1, 1]) tube(B, V(cx, cy, cz + s * 0.2), yk.clone().add(V(0, 0, s * 0.2)), 0.14, 0.08, FROG);   // 叉架
    tube(B, yk.clone().add(V(0, 0, -0.24)), yk.clone().add(V(0, 0, 0.24)), 0.16, 0.16, FROG);
    const beamP = beamAt(Math.min(cx - 0.2, Pf.x - 0.3)); rod(B, yk, V(yk.x, yBeam + 0.2, cz), 0.09);              // 立柱
    tube(B, V(yk.x, yBeam, cz), V(yk.x, yBeam, beamP.z), 0.3, 0.3); B.add(box(0.4, 0.5, 0.4), RED, V(yk.x, yBeam, cz));   // 支架、夾座
  }
  // ---- 限深輪：輪胎（花紋）、輪圈、輪轂、搖臂、調整螺桿與手輪；跑在左側未耕地上 ----
  const xL = x0 - (n - 1) * Sb, zL = z0 - (n - 1) * wC, rW = U(0.23), wx = xL + 1.2, wy = yG + rW, wz = zL - wC / 2 - 1.1;
  const w = new THREE.Group(); w.position.set(wx, wy, wz); g.add(w); const WB = batcher();
  WB.add(new THREE.LatheGeometry([[rW - 0.45, -0.42], [rW - 0.12, -0.45], [rW - 0.02, -0.3], [rW - 0.02, 0.3], [rW - 0.12, 0.45], [rW - 0.45, 0.42]].map(([r, y]) => new THREE.Vector2(r, y)), 32).rotateX(Math.PI / 2), TIRE);
  for (let t = 0; t < 16; t++) { const a3 = t / 16 * Math.PI * 2; WB.add(box(0.2, 0.12, 0.75), TIRE, V(Math.cos(a3) * (rW - 0.01), Math.sin(a3) * (rW - 0.01), 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a3)); }
  WB.add(cyl(rW - 0.44, 0.6, 24).rotateX(Math.PI / 2), RED); WB.add(cyl(0.2, 0.8, 12).rotateX(Math.PI / 2), PIN);
  for (let t = 0; t < 5; t++) { const a3 = t / 5 * Math.PI * 2; WB.add(cyl(0.05, 0.66, 6).rotateX(Math.PI / 2), BOLT, V(Math.cos(a3) * 0.45, Math.sin(a3) * 0.45, 0)); }
  WB.flush(mk, w); res.wheel = w; res.rW = rW;
  const bw = beamAt(wx + 0.6), kb = V(wx + 0.6, yBeam, wz + 0.7);
  tube(B, bw, kb, 0.36, 0.36); tube(B, kb.clone().add(V(0, -0.1, 0)), V(wx, wy, wz + 0.55), 0.3, 0.16);               // 支臂、搖臂
  rod(B, V(wx, wy, wz + 0.4), V(wx, wy, wz + 0.75), 0.12);                                                          // 輪軸
  rod(B, kb.clone().add(V(-0.1, 0.3, 0)), kb.clone().add(V(-0.4, 1.5, 0)), 0.06); B.add(box(0.3, 0.35, 0.3), RED, kb.clone().add(V(-0.08, 0.35, 0)));   // 調整螺桿與螺座
  B.add(new THREE.TorusGeometry(0.24, 0.05, 6, 16).rotateX(Math.PI / 2), BOLT, kb.clone().add(V(-0.4, 1.52, 0)));   // 手輪
  // ---- 停放腳架：卸下時撐地，掛上後往後收起（安裝動畫轉動 res.stand） ----
  const sp = Cl.clone().add(V(-0.1, -0.25, 0.25)), st = new THREE.Group(); st.position.copy(sp); g.add(st); const SB = batcher(), sL = sp.y - yG;
  SB.add(new RoundedBoxGeometry(0.22, sL, 0.22, 1, 0.04), RED, V(0, -sL / 2, 0)); SB.add(box(0.6, 0.06, 0.6), BOLT, V(0, -sL + 0.03, 0)); SB.add(cyl(0.07, 0.4, 8).rotateX(Math.PI / 2), PIN);
  SB.flush(mk, st); res.stand = st;
  B.flush(mk, g);
  res.work = { x: x0 - (n - 1) / 2 * Sb - 1.6, z: z0 - 0.525 * wC - (n - 3) * wC / 2 };
}

// mk(geo, color) → Mesh（含描邊）；回傳 { g, spin, input, work: {x, z}, kind }
export function buildTool(kind, h0, mk) {
  if (CAD) { const res = CAD.build(kind, mk, SMALL ? { skip: ['mow_chain_rear', 'til_blade_bolts'] } : {});
    if (kind === 'plow') { const T = TOOLS.plow, yB = -h0 - U(T.depth); res.cuts = [];   // 磨損亮面、鏵尖位置（同 CAD 的犁體排列）
      const wear = sheetOpen(moldboard, 0.11, 0.62, 0.21, 0.5, 14, 8, 0.012), mat = new THREE.MeshLambertMaterial({ color: '#ffffff', map: wearTex(), transparent: true, depthWrite: false });
      for (let k = 0; k < T.bottoms; k++) { const x = -3.4 - k * U(0.80), z = 1.9 - k * U(0.356), w = mk(wear, mat, { outline: false }); w.position.set(x, yB, z); res.g.add(w); res.cuts.push({ x, y: yB, z }); }
      res.work = { x: -3.4 - (T.bottoms - 1) / 2 * U(0.80) - 1.6, z: 1.9 - 0.525 * U(0.356) + U(0.356) / 2 }; }
    if (res.caster && res.tail) res.caster.attach(res.tail);   // 尾輪跟著腳輪架轉向
    return res; }
  const T = TOOLS[kind], g = new THREE.Group(), yG = -h0, put = (geo, col, x, y, z, par = g) => { const m = mk(geo, col); m.position.set(x, y, z); par.add(m); return m; };
  const STEEL = '#8a929c', DARK = '#3a3f45';
  // 共用：兩個下掛點銷、A 字形立架（上拉桿接點）
  for (const s of [-1, 1]) put(cyl(0.09, 0.5).rotateX(Math.PI / 2), STEEL, 0, 0, s * 1.7);
  const res = { g, kind, spin: null, input: null, work: { x: 0, z: 0 } };
  if (kind === 'plow') buildPlow(res, T, yG, mk);   // 三鏵懸掛式鏵式犁（右翻）
  if (kind === 'tiller') {
    const C = '#2f62a8', R = U(0.22), yR = yG - U(T.depth) + R, W = U(T.width);
    const xR = -3.2;
    put(box(1.4, 0.35, 3.6), C, -0.6, 0, 0);                                        // 掛架
    put(box(0.25, 3.2, 0.25), C, -0.5, 1.5, 0);
    const hood = mk(new THREE.CylinderGeometry(R + 0.35, R + 0.35, W, 24, 1, true, Math.PI * 0.5, Math.PI * 1.05).rotateX(Math.PI / 2), C); hood.material.side = THREE.DoubleSide;
    hood.position.set(xR, yR, 0); g.add(hood);                                       // 護罩
    for (const s of [-1, 1]) put(new THREE.CircleGeometry(R + 0.35, 24, Math.PI * 0.5, Math.PI), C, xR, yR, s * W / 2).material.side = THREE.DoubleSide;   // 側板
    put(box(0.25, 0.25, W), C, xR + 1.0, yR + R + 0.4, 0);                          // 橫樑
    put(box(2.2, 0.25, 0.25), C, (xR + 1.0 - 0.6) / 2 - 0.2, (yR + R + 0.4) / 2, 0.0).rotation.z = 0.5;
    const gb = put(box(1.1, 1.0, 0.9), DARK, xR + 0.3, yR + R + 1.0, 0);             // 中央齒輪箱
    const flap = put(box(0.08, R * 1.6, W), C, xR - R - 0.6, yR - 0.1, 0); flap.rotation.z = -0.35;   // 後擋板
    const rot = new THREE.Group(); rot.position.set(xR, yR, 0); g.add(rot);
    rot.add(mk(cyl(0.12, W - 0.2).rotateX(Math.PI / 2), STEEL));
    const nF = 9;
    for (let f = 0; f < nF; f++) { const z = -W / 2 + 0.4 + f * (W - 0.8) / (nF - 1);
      for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + f * 0.7, b = mk(box(0.12, R, 0.06).translate(0, R / 2, 0), '#c8ccd2');
        b.rotation.z = a; b.position.z = z; rot.add(b);
        const tip = mk(box(0.35, 0.1, 0.06), '#c8ccd2'); tip.position.set(Math.cos(a + Math.PI / 2) * R * 0.98, Math.sin(a + Math.PI / 2) * R * 0.98, z + (k % 2 ? 0.12 : -0.12)); tip.rotation.z = a; rot.add(tip); } }
    res.spin = { g: rot, axis: 'z', k: -1 }; res.input = new THREE.Vector3(xR + 0.85, yR + R + 1.0, 0); res.work = { x: xR, z: 0 }; res.gb = gb;
  }
  if (kind === 'mower') {
    const C = '#d9a514', Rd = U(T.width / 2), yD = yG + U(0.16), xD = -0.9 - Rd;
    put(box(1.2, 0.35, 3.6), C, -0.5, 0, 0);
    put(box(0.25, 3.2, 0.25), C, -0.4, 1.5, 0);
    put(box(xD + 0.6, 0.3, 0.3), C, (xD - 0.4) / 2, (yD + 0.4) / 2, 0).rotation.z = Math.atan2(-yD + 0.4, xD + 0.6) * 0.0;
    const deck = mk(new THREE.CylinderGeometry(Rd, Rd, 0.5, 40, 1, true), C); deck.material.side = THREE.DoubleSide; deck.position.set(xD, yD + 0.25, 0); g.add(deck);   // 刀盤外罩
    put(new THREE.CylinderGeometry(Rd, Rd, 0.08, 40), C, xD, yD + 0.5, 0);
    put(box(1.0, 0.8, 1.0), DARK, xD, yD + 0.95, 0);                                 // 齒輪箱
    for (const s of [-1, 1]) put(box(1.6, 0.25, 0.15), STEEL, xD, yG + 0.12, s * (Rd - 0.3));   // 滑橇
    put(box(1.6, 0.6, 0.15), STEEL, xD, yD + 0.15, 0).visible = false;
    const blade = new THREE.Group(); blade.position.set(xD, yG + U(0.06), 0); g.add(blade);
    blade.add(mk(cyl(0.3, 0.1), STEEL));
    for (const s of [-1, 1]) { const bl = mk(box(Rd * 0.9, 0.06, 0.45), '#e8eaed'); bl.position.x = s * Rd * 0.5; blade.add(bl); }
    res.spin = { g: blade, axis: 'y', k: 1 }; res.input = new THREE.Vector3(xD + 0.5, yD + 0.95, 0); res.work = { x: xD, z: 0, r: Rd };
  }
  return res;
}
