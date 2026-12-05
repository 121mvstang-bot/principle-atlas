// 曳引機：農具（犁、旋耕機、割草機）與作業場景（土地、草地）
// 農具座標：原點在兩支下拉桿末端的中點，-x 往後、+y 上；h0 = 舉升最低時下拉桿末端離地高度（場景單位，1 單位 = 0.1535 m）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 外部模型（CC BY 4.0）：先載入，buildTool 時複製一份；原點 = 兩個下掛點中點，+x 往前、+y 上（場景單位）
export const EXT = { tiller: { src: 'js/data/tool-tiller-glb.js?v=0850', key: 'TOOL_TILLER_GLB_B64', credit: 'Rotary cultivator（JarviceOne，Sketchfab，CC BY 4.0）' }, mower: { src: 'js/data/tool-mower-glb.js?v=0830', key: 'TOOL_MOWER_GLB_B64', bottom: 2.82, tail: 10.6, credit: 'Bush Hog（billydiesel，Sketchfab，CC BY 4.0）' } };
const extCache = {};
export function loadExt(kind) {
  const E = EXT[kind]; if (!E) return Promise.resolve(null);
  return extCache[kind] ||= (async () => {
    if (!window[E.key]) await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = E.src; sc.onload = ok; sc.onerror = bad; document.head.appendChild(sc); });
    const bin = Uint8Array.from(atob(window[E.key]), c => c.charCodeAt(0)), ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
    const g = await new Promise((ok, bad) => ld.parse(bin.buffer, '', ok, bad)); return g.scene;
  })();
}

const U = m => m / 0.1535;
// ---- 犁的鏵數與牽引阻力（估計值）----
// 1. 鏵數：Fiat 640 引擎 Fiat 8045.02，64 hp（47.7 kW）@ 2,400 rpm（TractorData、Koneviesti；和 tractor-lab.js 的 ENG 一致）。
//    中等土壤每個 14 吋（356 mm）犁鏵約需 15–20 hp（經驗值，估計值）→ 3–4 鏵。
//    本頁駕駛模型的後輪抓地上限 F = μ × 後輪荷重比 × m × g = 0.7 × 0.65 × 1850 kg × 9.81 m/s² ≈ 8.3 kN（估計值）；
//    4 鏵（耕寬 1.42 m）阻力約 9.0 kN，加上滾動阻力 0.7 kN 會超過抓地上限而打滑 → 選 3 鏵 14 吋。
// 2. 牽引阻力 D = k × d × w（比阻力 × 耕深 × 耕寬）：
//    k = 35 kPa（砂質壤土，估計值；黏重土可達 70–100 kPa）、d = 0.18 m、w = 3 × 0.356 m = 1.07 m → D = 35,000 × 0.18 × 1.07 ≈ 6.7 kN。
//    2 檔約 6.5 km/h（1.8 m/s）時牽引功率 ≈ 6.7 kN × 1.8 m/s ≈ 12 kW，約為引擎額定 47.7 kW 的四分之一；限制鏵數的是抓地力，不是引擎。
//    （實車 2WD 約 2,250 kg 含配重時抓地上限約 10 kN，可拉 4 鏵；本頁駕駛模型用 1,850 kg，估計值）
const PLOW = { n: 3, bw: 0.356, d: 0.18, k: 35000 };
PLOW.w = PLOW.n * PLOW.bw; PLOW.draft = Math.round(PLOW.k * PLOW.d * PLOW.w);
export const TOOLS = {
  plow:   { name: '犁（三鏵鏵式犁）', en: 'moldboard plow', width: +PLOW.w.toFixed(2), depth: PLOW.d, draft: PLOW.draft, pto: false, field: 'soil', gearMax: 2, bottoms: PLOW.n,
            calc: `D = k·d·w = ${PLOW.k / 1000} kPa × ${PLOW.d} m × ${PLOW.w.toFixed(2)} m（估計值）` },
  tiller: { name: '旋耕機', en: 'rotary tiller', width: 1.49, depth: 0.12, draft: 1200, pto: true, field: 'soil', power: 14, gearMax: 1 },
  mower:  { name: '割草機', en: 'rotary mower', width: 1.37, depth: -0.06, draft: 300, pto: true, field: 'grass', power: 6, gearMax: 3 },
};
let _soilTex = null;
function soilTex() {   // 土條貼圖：碎土塊，往後捲動
  if (_soilTex) return _soilTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#5c3d24'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) { g.fillStyle = `hsl(26,${30 + Math.random() * 25}%,${18 + Math.random() * 22}%)`; const r = 1 + Math.random() * 4; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, r, 0, 7); g.fill(); }
  _soilTex = new THREE.CanvasTexture(c); _soilTex.wrapS = _soilTex.wrapT = THREE.RepeatWrapping; _soilTex.repeat.set(3, 1); _soilTex.colorSpace = THREE.SRGBColorSpace; return _soilTex;
}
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
// 曲面的單層薄片（有 uv）：犁壁上的土條、磨損亮面；off = 沿法線往外推的距離
function sheetOpen(Sf, u0, u1, v0, v1, nu, nv, off) {
  const pos = [], uv = [], idx = [], e = 1e-3, p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
    Sf(u + e, v, a).sub(Sf(u - e, v, b)); Sf(u, v + e, c).sub(Sf(u, v - e, d)); const n = c.cross(a).normalize(); Sf(u, v, p).addScaledVector(n, off);
    pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = j * (nu + 1) + i, B = A + 1, C = A + nu + 1, D = C + 1; idx.push(A, C, B, B, C, D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 翻土帶：土垡離開犁壁尾端後，邊往右翻轉（斷面角度 φ0 → φ1）邊往後落到地上；斷面是扁橢圓，uv.x 沿長度（貼圖往後捲動）
function sliceGeo(C0, C1, xs, xe, phi0, phi1, L0c, L1c, b, ns = 16, nk = 12) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= ns; i++) { const s = i / ns, e = s * s * (3 - 2 * s), phi = phi0 + (phi1 - phi0) * e, a = (L0c + (L1c - L0c) * e) / 2, bb = b * (0.6 + 0.4 * s);
    const cy = C0.y + (C1.y - C0.y) * e + 0.5 * Math.sin(Math.PI * s) * (1 - s), cz = C0.z + (C1.z - C0.z) * e, x = xs + (xe - xs) * s;
    const s1 = Math.sin(phi), c1 = Math.cos(phi);
    for (let k = 0; k <= nk; k++) { const t = k / nk * Math.PI * 2, ca = Math.cos(t) * a, sb = Math.sin(t) * bb * (1 + 0.15 * Math.sin(t * 3 + s * 9));
      pos.push(x, cy + s1 * ca + c1 * sb, cz + c1 * ca - s1 * sb); uv.push(s * 2, k / nk); } }
  for (let i = 0; i < ns; i++) for (let k = 0; k < nk; k++) { const A = i * (nk + 1) + k, B = A + 1, C = A + nk + 1, D = C + 1; idx.push(A, C, B, B, C, D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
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
  const a0 = 25 * Math.PI / 180, a1 = 100 * Math.PI / 180, Ld = H * (a1 - a0) / (Math.cos(a0) - Math.cos(a1));
  const S = (u, v, o) => { const al = a0 + (a1 - a0) * v, xd = -Ld / (a1 - a0) * (Math.sin(al) - Math.sin(a0)), yd = Ld / (a1 - a0) * (Math.cos(a0) - Math.cos(al));
    const y = yd * (1 + 0.22 * u * u), th = (38 + 22 * Math.max(0, v) ** 1.5 + 10 * u * v) * Math.PI / 180, sx = u * L0 * (1 + 0.2 * v);
    return o.set(xd - sx * Math.cos(th), y, -wC / 2 + sx * Math.sin(th) + 0.16 * v * v * u); };
  const Ssh = (u, v, o) => { S(u, v, o); const k = (1 - Math.min(1, u)) ** 3; o.x += 0.5 * k * (1 - v * 2.5); o.y -= 0.12 * k; return o; };   // 犁鏵：鏵尖往前、往下伸（入土角）
  const nrm = (u, v) => { const a = S(u + 1e-3, v, V()).sub(S(u - 1e-3, v, V())), c = S(u, v + 1e-3, V()).sub(S(u, v - 1e-3, V())); return c.cross(a).normalize(); };
  // 每個犁體共用的幾何（局部座標：鏵尖在原點附近，地面 y = D）
  const G = {
    share: sheetSolid(Ssh, 0, 1.02, 0, 0.2, 26, 4, 0.09),           // 犁鏵（可更換）
    shin: sheetSolid(S, 0, 0.1, 0.205, 1, 3, 14, 0.12),              // 犁脛（可更換的前緣）
    mold: sheetSolid(S, 0.105, 1, 0.205, 1, 30, 18, 0.07),           // 犁壁本體
    wear: sheetOpen(S, 0.11, 0.62, 0.21, 0.5, 14, 8, 0.012),         // 磨損亮面
    soil: sheetOpen(S, 0, 1, 0, 0.85, 26, 12, 0.1),                  // 犁壁上的土條
  };
  const frogSh = new THREE.Shape(); frogSh.moveTo(-1.5, -wC / 2); frogSh.lineTo(-2.3, -wC / 2); frogSh.lineTo(-2.3, -0.25); frogSh.closePath();
  G.frog = new THREE.ExtrudeGeometry(frogSh, { depth: 1.95, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 2.1, 0);   // 犁托（平面三角形往下擠出）
  // 翻土帶：從犁壁尾端（u = 1）接出，往後 0.43 m 落到右側
  const A0 = S(1, 0.85, V()).addScaledVector(nrm(1, 0.85), 0.1), B0 = S(1, 0, V()).addScaledVector(nrm(1, 0), 0.1), C0 = A0.clone().add(B0).multiplyScalar(0.5), ev = A0.clone().sub(B0);
  const xs = C0.x, xe = xs - 2.8, C1 = V(xe, D + 0.5, 0.9 * wC);
  G.slice = sliceGeo(C0, C1, xs, xe, Math.atan2(ev.y, ev.z), -0.6, Math.hypot(ev.y, ev.z), wC * 1.15, 0.45);
  // 土的材質：兩張貼圖（犁壁上、翻土帶各一張，各自捲動）；作業時淡入淡出
  const texA = soilTex().clone(), texB = soilTex().clone(); texA.needsUpdate = texB.needsUpdate = true; texB.repeat.set(2, 1);
  const soilMat = tex => new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });
  const matA = soilMat(texA), matB = soilMat(texB), matW = new THREE.MeshLambertMaterial({ color: '#ffffff', map: wearTex(), transparent: true, depthWrite: false });
  res.soilTex = [texA, texB]; res.soilMat = [matA, matB]; res.soil = []; res.bottoms = []; res.drops = []; res.discs = [];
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
    // 土條、翻土帶
    const sm = mk(G.soil, matA, { outline: false }); sm.position.copy(o); sm.visible = false; g.add(sm); res.soil.push(sm);
    const sl = mk(G.slice, matB, { outline: false }); sl.position.copy(o); sl.visible = false; g.add(sl); res.soil.push(sl);
    res.bottoms.push({ x: xk + xe, z: zk + 0.9 * wC }); res.drops.push(V(xk + xe + 0.6, yB + D + 0.9, zk + 0.75 * wC));   // 土壟中心線、土塊掉落點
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
  // 作業範圍：最左（最後一鏵的犁溝左緣）到最右（第一鏵的土壟右緣）；面積仍以耕寬 T.width 計
  res.work = { x: x0 - (n - 1) / 2 * Sb - 1.6, z: z0 - 0.525 * wC - (n - 3) * wC / 2 };
  res.paintW = (n + 0.95) * wC; res.furrow = 0.6 / (n + 0.95);
}

// mk(geo, color) → Mesh（含描邊）；回傳 { g, spin, input, work: {x, z}, kind }
export function buildTool(kind, h0, mk, ext) {
  const T = TOOLS[kind], g = new THREE.Group(), yG = -h0, put = (geo, col, x, y, z, par = g) => { const m = mk(geo, col); m.position.set(x, y, z); par.add(m); return m; };
  const STEEL = '#8a929c', DARK = '#3a3f45';
  // 共用：兩個下掛點銷、A 字形立架（上拉桿接點）
  for (const s of [-1, 1]) put(cyl(0.09, 0.5).rotateX(Math.PI / 2), STEEL, 0, 0, s * 1.7);
  const res = { g, kind, spin: null, input: null, work: { x: 0, z: 0 } };
  if (kind === 'plow') buildPlow(res, T, yG, mk);   // 三鏵懸掛式鏵式犁（右翻）
  if (kind === 'tiller' && !ext) {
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
  // 外部模型的網格換成卡通材質（保留顏色與底色貼圖），描邊照舊
  const toonify = root => { const ms = []; root.traverse(o => { if (o.isMesh) ms.push(o); });
    for (const o of ms) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const map = o.material.map || null, c = map ? '#ffffff' : o.material.color ? '#' + o.material.color.getHexString() : '#cccccc', t = mk(o.geometry, c);
      if (map) { t.material.map = map; t.material.needsUpdate = true; }
      t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); o.parent.add(t); o.removeFromParent(); } };
  if (kind === 'tiller' && ext) {   // 外部模型：刀軸節點 rotor 繞自身 z 軸轉；整組上下平移，讓刀尖入土 12 cm
    const m = ext.clone(true); toonify(m);
    const dy = Math.max(-1.2, Math.min(1.2, (yG - U(T.depth)) - (-2.727))); m.position.y = dy; g.add(m);
    const rot = m.getObjectByName('rotor');
    res.spin = rot ? { g: rot, axis: 'z', k: -1 } : null; res.input = new THREE.Vector3(-0.76, 0.83 + dy, 0.2); res.work = { x: -1.83, z: -0.65 };
    return res;
  }
  if (kind === 'mower' && ext) {   // 外部模型：材質換成卡通明暗；尾輪若會陷進地面，整組繞掛點微微抬頭
    const E = EXT.mower, m = ext.clone(true), rz = new THREE.Group(); rz.add(m); g.add(rz);
    toonify(m);
    rz.rotation.z = Math.asin(Math.max(-0.4, Math.min(0.4, (h0 - E.bottom) / E.tail)));
    const blade = new THREE.Group(); blade.position.set(-4.57, -2.17, 0); rz.add(blade);
    blade.add(mk(cyl(0.3, 0.1), STEEL));
    for (const s of [-1, 1]) { const bl = mk(box(3.6, 0.06, 0.45), '#e8eaed'); bl.position.x = s * 2.0; blade.add(bl); }
    res.spin = { g: blade, axis: 'y', k: 1 }; res.input = new THREE.Vector3(2.0, 0.05, 0); res.work = { x: -4.57, z: 0, r: 4.3 }; res.rz = rz;
    return res;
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

// ---------- 作業場景：一張畫布當地面（記錄翻土、割草痕跡），草地另外用實例化草叢 ----------
// 田區：中間是耕地（未耕的殘株地，翻過的土顏色深、對比明顯），四周田埂，外面草地與遠方樹林；天空漸層＋霧讓遠景淡出
// 效能：手機（螢幕窄或核心少）降低畫布解析度、草叢密度、土壟與粒子數；會累積的物件（土壟、土塊、粒子）都是固定大小的環狀緩衝
export const LOW = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 2;
export const FIELD = { x0: -60, x1: 245, z0: -100, z1: 100 };   // 耕地範圍（場景單位，約 47 m × 31 m）
const MARGIN = '#6f9a48';                                         // 田外草地顏色（畫布外圍與遠處地面同色）
const noise2 = (x, z) => Math.max(0, Math.min(1, 0.5 + 0.22 * Math.sin(x * 0.043 + 1.3) * Math.cos(z * 0.051 - 0.7) + 0.16 * Math.sin((x + z) * 0.021 + 2.1) + 0.12 * Math.sin(x * 0.11 - z * 0.093 + 0.4)));   // 0–1 平滑雜訊：草地疏密、顏色分區
let _blobTex = null;
const blobTex = () => { if (_blobTex) return _blobTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (_blobTex = new THREE.CanvasTexture(c)); };
export function createField(scene, groundY) {
  const S = 520, N = LOW ? 768 : 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
  plane.position.y = groundY - 0.01; scene.add(plane);
  const px = (x, z) => [(x + S / 2) / S * N, (z + S / 2) / S * N], k = N / S;
  // 遠處地面：一大片同色平面跟著鏡頭平移（看不出移動），邊緣由霧吃掉
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: MARGIN, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  far.position.y = groundY - 0.3; scene.add(far);
  // 天空：頂點色漸層的球（地平線淡、天頂藍），跟著鏡頭；霧的顏色 = 地平線顏色，遠景自然淡出
  const skyGeo = new THREE.SphereGeometry(330, 24, 12), skyC = new Float32Array(skyGeo.attributes.position.count * 3); skyGeo.setAttribute('color', new THREE.BufferAttribute(skyC, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const fog = new THREE.Fog(0xe4eef4, LOW ? 80 : 110, 320);
  let darkNow = null;
  const paintSky = dark => { darkNow = dark; const top = new THREE.Color(dark ? '#0f1a2b' : '#8fc3ea'), hor = new THREE.Color(dark ? '#2a3a50' : '#e4eef4'), c = new THREE.Color(), p = skyGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { c.copy(hor).lerp(top, Math.pow(Math.max(0, p.getY(i) / 330), 0.6)); skyC[i * 3] = c.r; skyC[i * 3 + 1] = c.g; skyC[i * 3 + 2] = c.b; }
    skyGeo.attributes.color.needsUpdate = true; fog.color.copy(hor); F.clear = hor.getHex(); };
  // 遠方樹林：卡通低面數樹冠＋樹幹（實例化，2 個 draw call），排在田外 25–90 單位
  const NT = LOW ? 40 : 80, trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.8, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#6b4f36' }), NT);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), NT);
  { let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), m = new THREE.Matrix4(), qq = new THREE.Quaternion(), c = new THREE.Color();
    for (let i = 0; i < NT; i++) { const side = i % 4, t = r(), off = 25 + r() * 65;
      const x = side === 0 ? FIELD.x1 + off : side === 1 ? FIELD.x0 - off : FIELD.x0 - 80 + t * (FIELD.x1 - FIELD.x0 + 160), z = side < 2 ? FIELD.z0 - 60 + t * (FIELD.z1 - FIELD.z0 + 120) : side === 2 ? FIELD.z1 + off : FIELD.z0 - off;
      const h = 14 + r() * 12, rc = 7 + r() * 6;
      trunks.setMatrixAt(i, m.compose(new THREE.Vector3(x, groundY, z), qq.identity(), new THREE.Vector3(1.2, h, 1.2)));
      crowns.setMatrixAt(i, m.compose(new THREE.Vector3(x, groundY + h + rc * 0.6, z), qq.setFromAxisAngle(Y_, r() * 6), new THREE.Vector3(rc, rc * 1.25, rc)));
      crowns.setColorAt(i, c.setHSL(0.27 + r() * 0.08, 0.42, 0.26 + r() * 0.1)); } }
  scene.add(trunks, crowns);
  // 田埂：耕地四周一圈隆起的土堤（寬約 0.46 m、高約 0.15 m），頂上長草
  const bund = new THREE.Group(); scene.add(bund);
  { const sh = new THREE.Shape(); sh.moveTo(-1.5, 0); sh.quadraticCurveTo(0, 2.0, 1.5, 0); sh.closePath();
    const mat = new THREE.MeshLambertMaterial({ color: '#86a257' }), Lx = FIELD.x1 - FIELD.x0 + 3, Lz = FIELD.z1 - FIELD.z0 + 3;
    for (const z of [FIELD.z0 - 1.5, FIELD.z1 + 1.5]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: Lx, bevelEnabled: false, curveSegments: 6 }).rotateY(Math.PI / 2), mat); m.position.set(FIELD.x0 - 1.5, groundY - 0.02, z); bund.add(m); }
    for (const x of [FIELD.x0 - 1.5, FIELD.x1 + 1.5]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: Lz, bevelEnabled: false, curveSegments: 6 }), mat); m.position.set(x, groundY - 0.02, FIELD.z0 - 1.5); bund.add(m); } }
  // 圓形軟陰影（貼地的半透明貼片）：比即時陰影便宜很多，卡通風格也比較乾淨；車與農具各一片
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const blobs = [];
  // 草叢：間距 2.6 單位（約 0.4 m；手機 3.4 單位），只鋪在中央 260 × 260 單位
  const G = { S: 260, d: LOW ? 3.4 : 2.6 }; G.n = Math.floor(G.S / G.d);
  const blade = (() => { const b = new THREE.PlaneGeometry(0.28, 1.7, 1, 4).translate(0, 0.85, 0), bp = b.attributes.position; for (let i = 0; i < bp.count; i++) { const t = bp.getY(i) / 1.7; bp.setX(i, bp.getX(i) * (1 - t * 0.9)); bp.setZ(i, t * t * 0.35); } b.computeVertexNormals(); return b; })(), geo = blade.clone().rotateY(Math.PI / 3), geo2 = blade.clone().rotateY(-Math.PI / 3);
  const tuftGeo = mergeGeos([0, 1, 2, 3, 4, 5, 6].map(k => blade.clone().scale(1, 0.75 + (k % 3) * 0.18, 1).rotateY(k * 2.4).translate(Math.cos(k * 2.4) * 0.15, 0, Math.sin(k * 2.4) * 0.15)));   // 一叢 7 片，長短不一、向外彎
  // 草：頂點著色器加上風吹擺動，以及被車輪、車身、農具壓倒（uP 為三個推開中心，xz + 半徑）
  const GU = { uT: { value: 0 }, uP: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] } };
  const gMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  gMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, GU);
    sh.vertexShader = 'uniform float uT; uniform vec4 uP[3];\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = instanceMatrix * vec4(transformed, 1.0); vec4 base = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float h = max(0.0, wp.y - base.y);
      float gust = sin(uT * 1.7 + base.x * 0.21 + base.z * 0.13) * 0.6 + sin(uT * 3.1 + base.x * 0.5) * 0.25;
      wp.x += gust * 0.22 * h; wp.z += cos(uT * 1.3 + base.z * 0.27) * 0.12 * h;
      for (int i = 0; i < 3; i++) { vec2 d = base.xz - uP[i].xy; float dist = length(d);
        float k = uP[i].w > 0.0 ? smoothstep(uP[i].w, uP[i].w * 0.35, dist) : 0.0;
        wp.xz += normalize(d + 1e-4) * k * h * 0.9; wp.y -= k * h * 0.55; }
      vec4 mvPosition = modelViewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); };
  const grass = new THREE.InstancedMesh(tuftGeo, gMat, G.n * G.n);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  const cut = new Uint8Array(G.n * G.n), gx = [], gz = [], gs = [], gk = new Uint8Array(G.n * G.n), gc = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const inField = (x, z, m = 0) => x > FIELD.x0 - m && x < FIELD.x1 + m && z > FIELD.z0 - m && z < FIELD.z1 + m;
  // 疏密分區：雜訊高的地方草密、長得高、顏色深；雜訊低的地方稀疏、露出地面；另有幾塊偏黃的乾草區
  for (let i = 0; i < G.n; i++) for (let j = 0; j < G.n; j++) { const id = i * G.n + j;
    const x = gx[id] = -G.S / 2 + (i + rnd()) * G.d, z = gz[id] = -G.S / 2 + (j + rnd()) * G.d, nz = noise2(x, z), dry = noise2(x * 1.7 + 40, z * 1.7 - 25) < 0.3;
    gk[id] = rnd() < 0.25 + 0.85 * nz ? 1 : 0; gs[id] = (0.55 + 0.75 * nz) * (0.8 + rnd() * 0.4);
    gc[id] = dry ? new THREE.Color().setHSL(0.13 + rnd() * 0.03, 0.45, 0.4 + rnd() * 0.08) : new THREE.Color().setHSL(0.22 + 0.06 * nz + rnd() * 0.02, 0.5, 0.22 + 0.06 * (1 - nz) + rnd() * 0.08);
    grass.setColorAt(id, gc[id]); }
  const hide0 = new THREE.Matrix4().makeScale(0, 0, 0);
  const placeGrass = type => {   // 割草機：整片草地；犁、旋耕機：只有田埂外的草
    for (let id = 0; id < G.n * G.n; id++) { const on = gk[id] && (type === 'grass' || !inField(gx[id], gz[id], 4)); cut[id] = on ? 0 : 1;
      if (!on) { grass.setMatrixAt(id, hide0); continue; }
      q.setFromAxisAngle(Y_, id * 2.4); M4.compose(pos.set(gx[id], groundY, gz[id]), q, sc.set(gs[id], gs[id], gs[id])); grass.setMatrixAt(id, M4); grass.setColorAt(id, gc[id]); }
    grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true; };
  grass.frustumCulled = false; scene.add(grass);
  // 飛起的土塊、草屑：彈道粒子，兩種外形各一個 InstancedMesh（環狀緩衝，數量固定）
  // 土塊：重力、落地彈跳（恢復係數 0.3）、停留 4 s 後縮小消失；草屑：空氣阻力大、邊飄邊翻轉
  const NP = LOW ? 200 : 400, hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const mkPart = geo => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), NP); m.frustumCulled = false;
    for (let i = 0; i < NP; i++) { m.setMatrixAt(i, hide); m.setColorAt(i, col.set('#5a3b22')); } scene.add(m);
    return { m, P: Array.from({ length: NP }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), life: 0, rest: 0, s: 1 })), i: 0 }; };
  const PS = { clod: mkPart(new THREE.DodecahedronGeometry(0.3, 0)), chip: mkPart(new THREE.BoxGeometry(0.55, 0.04, 0.18)) };
  // 翻起的土壟、碎土塊：實例化的 3D 土塊，留在地上（環狀緩衝）
  const NR = LOW ? 2500 : 5000, ridgeGeo = new THREE.IcosahedronGeometry(1, 2);   // 土壟：一節節半埋的凹凸橢球，接起來像翻過來的土條
  const rp = ridgeGeo.attributes.position; for (let i = 0; i < rp.count; i++) { const f = 1 + 0.13 * Math.sin(rp.getX(i) * 9.1 + rp.getZ(i) * 5.3) + 0.07 * Math.sin(rp.getY(i) * 13.7); rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f, rp.getZ(i) * f); } ridgeGeo.computeVertexNormals();
  const ridges = new THREE.InstancedMesh(ridgeGeo, new THREE.MeshLambertMaterial({ color: 0x8a6446, flatShading: true }), NR); ridges.frustumCulled = false; scene.add(ridges);
  const clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.35, 0), new THREE.MeshLambertMaterial({ color: 0x8a6446, flatShading: true }), NR); clods.frustumCulled = false; scene.add(clods);
  for (let i = 0; i < NR; i++) { ridges.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); clods.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); ridges.setColorAt(i, col.set('#4a3020')); clods.setColorAt(i, col.set('#4a3020')); }   // 先建立 instanceColor，著色器才會用到顏色
  let ri = 0, ci = 0;
  const F = { type: null, plane, grass, area: 0, dirty: false, last: 0, GU };
  const eu = new THREE.Euler(0, 0, 0, 'YXZ');
  F.ridge = (x0, z0, x1, z1) => {   // 一段土壟：半圓斷面、沿行進方向，往右傾（翻過來的土垡靠在前一條上），略有起伏
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.05) return;
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    M4.compose(pos.set((x0 + x1) / 2, groundY, (z0 + z1) / 2), q.setFromEuler(eu.set(0.3 + Math.random() * 0.12, yaw, 0)), sc.set(len * 0.85, 0.75 + Math.random() * 0.3, 1.5 + Math.random() * 0.3));   // 寬 1.5–1.8：相鄰土壟互相重疊，看起來是一整片翻過的土
    ridges.setMatrixAt(ri, M4); ridges.setColorAt(ri, col.setHSL(0.07, 0.42, 0.2 + Math.random() * 0.07)); ri = (ri + 1) % NR;
    ridges.instanceMatrix.needsUpdate = true; ridges.instanceColor.needsUpdate = true;
  };
  F.clod = (x, z, w, n = 3) => { for (let k = 0; k < n; k++) { const r = 0.25 + Math.random() * 0.6;
    M4.compose(pos.set(x + (Math.random() - 0.5) * 1.2, groundY + 0.05, z + (Math.random() - 0.5) * w), q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, 0)), sc.set(r, r * 0.6, r));
    clods.setMatrixAt(ci, M4); clods.setColorAt(ci, col.setHSL(0.07, 0.4, 0.17 + Math.random() * 0.1)); ci = (ci + 1) % NR; }
    clods.instanceMatrix.needsUpdate = true; clods.instanceColor.needsUpdate = true; };
  // 地面底圖：田外草地（顏色依雜訊分區、偏黃的乾草區）＋耕地（未耕的殘株地：淺土色、一行行殘株）＋田埂
  function base(type) {
    cx.fillStyle = MARGIN; cx.fillRect(0, 0, N, N);
    const cell = 4, [fx0, fz0] = px(FIELD.x0, FIELD.z0), [fx1, fz1] = px(FIELD.x1, FIELD.z1), soil = type === 'soil';
    for (let i = 0; i < N; i += cell) for (let j = 0; j < N; j += cell) { const x = i / k - S / 2, z = j / k - S / 2, nz = noise2(x, z);
      if (soil && i >= fx0 && i < fx1 && j >= fz0 && j < fz1) cx.fillStyle = `hsl(${32 + nz * 6},${28 + nz * 10}%,${50 - nz * 9}%)`;
      else cx.fillStyle = noise2(x * 1.7 + 40, z * 1.7 - 25) < 0.3 ? `hsl(52,36%,${43 - nz * 3}%)` : `hsl(${88 + nz * 18},${36 + nz * 10}%,${36 - nz * 9}%)`;
      cx.fillRect(i, j, cell, cell); }
    cx.filter = 'blur(3px)'; cx.drawImage(cv, 0, 0); cx.filter = 'none';   // 色塊模糊成平滑的色區，再疊細點
    for (let i = 0; i < (LOW ? 6000 : 10000); i++) { const x = Math.random() * N, y = Math.random() * N, inF = soil && x >= fx0 && x < fx1 && y >= fz0 && y < fz1;
      cx.fillStyle = inF ? `hsla(30,${25 + Math.random() * 15}%,${40 + Math.random() * 10}%,0.6)` : `hsla(${85 + Math.random() * 25},40%,${28 + Math.random() * 10}%,0.6)`; cx.fillRect(x, y, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); }
    if (soil) {
      for (let z = FIELD.z0 + 0.8; z < FIELD.z1; z += 1.6) { const yy = (z + S / 2) * k;   // 殘株行：沿 x 方向的短線
        for (let x = fx0; x < fx1; x += 3 + Math.random() * 4) { cx.fillStyle = Math.random() < 0.6 ? 'rgba(200,178,122,0.55)' : 'rgba(130,105,70,0.5)'; cx.fillRect(x, yy + (Math.random() - 0.5), 1 + Math.random() * 1.5, 0.8); } }
      cx.strokeStyle = '#7d9450'; cx.lineWidth = 3 * k; cx.strokeRect(fx0 - 1.5 * k, fz0 - 1.5 * k, fx1 - fx0 + 3 * k, fz1 - fz0 + 3 * k);   // 田埂腳
    }
    tex.needsUpdate = true;
  }
  F.set = type => {
    const on = !!type; F.type = type; F.area = 0;
    plane.visible = far.visible = sky.visible = trunks.visible = crowns.visible = grass.visible = ridges.visible = clods.visible = on;
    PS.clod.m.visible = PS.chip.m.visible = on; bund.visible = type === 'soil'; blobs.forEach(b => { b.visible = on; });
    scene.fog = on ? fog : null;
    if (on) { for (let i = 0; i < NR; i++) { ridges.setMatrixAt(i, hide); clods.setMatrixAt(i, hide); } ridges.instanceMatrix.needsUpdate = clods.instanceMatrix.needsUpdate = true; ri = ci = 0;
      for (const S2 of Object.values(PS)) { S2.P.forEach(o => { o.life = 0; }); for (let i = 0; i < NP; i++) S2.m.setMatrixAt(i, hide); S2.m.instanceMatrix.needsUpdate = true; } }
    if (!on) return;
    base(type); placeGrass(type);
  };
  // 貼地軟陰影：回傳一片（寬 w、長 l，場景單位），呼叫端放到車或農具下方
  F.blob = (w, l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat); m.scale.set(l, 1, w); m.renderOrder = 1; m.visible = !!F.type; blobs.push(m); return m; };
  // 在地面畫一段作業痕跡：從 (x0,z0) 到 (x1,z1)，寬 w（場景單位）；面積以 areaW 計（犁的畫痕比耕寬寬：含翻到右側的土壟）
  // furrow：犁最左側還開著的犁溝佔畫痕寬的比例（顏色最深）
  F.stroke = (kind, x0, z0, x1, z1, w, areaW = w, furrow = 0) => {
    const [a, b] = px(x0, z0), [c, d] = px(x1, z1), len = Math.hypot(c - a, d - b); if (len < 0.5) return;
    cx.save(); cx.translate((a + c) / 2, (b + d) / 2); cx.rotate(Math.atan2(d - b, c - a)); const W = w * k, L = len + 1, X = -len / 2 - 0.5;
    if (kind === 'plow') { cx.fillStyle = '#5a3b22'; cx.fillRect(X, -W / 2, L, W);
      const sw = U(0.356) * k; for (let r = -W / 2 + furrow * W; r < W / 2; r += sw) { cx.fillStyle = '#432a16'; cx.fillRect(X, r, L, sw * 0.25); cx.fillStyle = '#7a5434'; cx.fillRect(X, r + sw * 0.45, L, sw * 0.3); }   // 一條條翻過來的土垡：陰影面＋受光面
      if (furrow) { cx.fillStyle = '#35220f'; cx.fillRect(X, -W / 2, L, furrow * W); } }   // 開著的犁溝
    else if (kind === 'tiller') { cx.fillStyle = '#4e3420'; cx.fillRect(X, -W / 2, L, W);
      for (let i = 0; i < W * len / 5; i++) { cx.fillStyle = Math.random() < 0.5 ? '#3d2816' : '#6b4a2e'; cx.fillRect(-len / 2 + Math.random() * len, -W / 2 + Math.random() * W, 1.5 + Math.random(), 1.5 + Math.random()); } }   // 碎土
    else if (kind === 'mower') { cx.fillStyle = '#86ad55'; cx.fillRect(X, -W / 2, L, W);
      for (let i = 0; i < W * len / 10; i++) { cx.fillStyle = Math.random() < 0.5 ? '#a8c46c' : '#6f9440'; cx.fillRect(-len / 2 + Math.random() * len, -W / 2 + Math.random() * W, 2.5, 1); } }   // 割下的草屑
    else if (kind === 'track') { cx.fillStyle = F.type === 'grass' ? 'rgba(60,90,40,0.25)' : 'rgba(80,55,35,0.3)'; cx.fillRect(-len / 2, -W / 2, len, W); }
    cx.restore(); F.dirty = true;
    if (kind !== 'track') F.area += Math.hypot(x1 - x0, z1 - z0) * areaW * 0.1535 * 0.1535;
  };
  // 割草：半徑 r 內的草叢壓低、變淡
  F.mow = (x, z, r) => {
    const i0 = Math.max(0, Math.floor((x - r + G.S / 2) / G.d)), i1 = Math.min(G.n - 1, Math.floor((x + r + G.S / 2) / G.d));
    const j0 = Math.max(0, Math.floor((z - r + G.S / 2) / G.d)), j1 = Math.min(G.n - 1, Math.floor((z + r + G.S / 2) / G.d));
    let any = false;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const id = i * G.n + j; if (cut[id] || Math.hypot(gx[id] - x, gz[id] - z) > r) continue;
      cut[id] = 1; any = true; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), id * 2.4); M4.compose(pos.set(gx[id], groundY, gz[id]), q, sc.set(gs[id], gs[id] * 0.18, gs[id])); grass.setMatrixAt(id, M4);
      grass.setColorAt(id, col.setHSL(0.22, 0.45, 0.45)); }
    if (any) { grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true; }
    return any;
  };
  // 噴出粒子：type = 'clod'（土塊）或 'chip'（草屑）；spread = 出生點散布（單位）；size = 大小倍率
  const _v = new THREE.Vector3(), dq = new THREE.Quaternion();
  F.spawn = (p, v, color, n = 2, type = 'clod', spread = 1.5, size = 1) => { const S2 = PS[type] || PS.clod;
    for (let i = 0; i < n; i++) { const o = S2.P[S2.i = (S2.i + 1) % NP]; o.p.copy(p); o.p.x += (Math.random() - 0.5) * spread; o.p.z += (Math.random() - 0.5) * spread;
      o.v.copy(v).add(_v.set((Math.random() - 0.5) * 2.5, Math.random() * 2.5, (Math.random() - 0.5) * 2.5)); o.life = 1; o.rest = 0; o.s = size * (0.6 + Math.random() * 0.8);
      o.q.setFromEuler(eu.set(Math.random() * 6, Math.random() * 6, 0)); o.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(type === 'chip' ? 14 : 8);
      S2.m.setColorAt(S2.i, col.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08)); }
    S2.m.instanceColor.needsUpdate = true; };
  // 粒子運動（全部用 dt，不用幀數）：飛行中重力（土塊 30、草屑 10 單位/s²，示意值）、草屑另有空氣阻力；落地後土塊彈跳，速度小就停住，停留後縮小消失
  const stepPS = (S2, dt, chip) => { let any = false;
    for (let i = 0; i < NP; i++) { const o = S2.P[i]; if (o.life <= 0) continue; any = true;
      if (o.rest > 0) { o.rest -= dt; if (o.rest <= 0) o.life = 0; }
      else { o.life -= dt * 0.2; o.v.y -= (chip ? 10 : 30) * dt; if (chip) o.v.multiplyScalar(Math.exp(-2.5 * dt)); o.p.addScaledVector(o.v, dt);
        const r = o.w.length(); if (r > 0) o.q.multiply(dq.setFromAxisAngle(_v.copy(o.w).divideScalar(r), r * dt));
        const yF = groundY + (chip ? 0.03 : 0.15 * o.s);
        if (o.p.y < yF) { o.p.y = yF;
          if (!chip && o.v.y < -3) { o.v.y *= -0.3; o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.5); }   // 彈跳：恢復係數 0.3、地面摩擦
          else { o.v.set(0, 0, 0); o.w.set(0, 0, 0); o.rest = chip ? 3 : 4; } } }
      const s = o.s * (o.rest > 0 ? Math.min(1, o.rest / 0.6) : 1);
      S2.m.setMatrixAt(i, o.life > 0 ? M4.compose(o.p, o.q, sc.set(s, s, s)) : hide); }
    if (any) S2.m.instanceMatrix.needsUpdate = true; };
  // 每格更新：風、粒子；天空與遠處地面跟著鏡頭；深色模式切換時重畫天空與霧色
  F.update = (dt, cam, dark) => {
    GU.uT.value += dt;
    if (cam) { sky.position.copy(cam); far.position.x = cam.x; far.position.z = cam.z; }
    if (dark !== undefined && !!dark !== darkNow) paintSky(!!dark);
    stepPS(PS.clod, dt, false); stepPS(PS.chip, dt, true);
    F.last += dt; if (F.dirty && F.last > 0.12) { tex.needsUpdate = true; F.dirty = false; F.last = 0; }
  };
  paintSky(false);
  F.set(null);
  return F;
}
function mergeGeos(gs) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g of gs) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); off += p.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx); return out;
}
