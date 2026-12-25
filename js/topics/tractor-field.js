// 曳引機駕駛模式：田區場景與作業效果（農具本身在 tractor-tools.js）
// 田面狀態存在一張 RGBA 貼圖（CPU 陣列＋只上傳農具附近的小方塊），草叢、地面高度、顏色都在著色器裡讀同一張圖，所以「作業過的地方」只有一份資料：
//   R 高度（128 = 原地面，±HS 單位）  G 翻動程度（0 原狀 … 255 裸土）  B 色調／草屑（128 中性）  A 植被（255 直立、約 140 壓倒、約 50 割過、0 沒有）
// 座標：場景單位 1 = 0.1535 m；車頭朝 +x、右側 +z。顏色一律寫成螢幕色（sRGB），著色器不再轉換
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { moldboard as board } from './tractor-tools.js?v=1410';

const U = m => m / 0.1535, UNIT = 0.1535;
export const LOW = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 2;
const REG = { x0: -130, z0: -140, w: 430, h: 280 };                      // 有狀態貼圖的範圍（圍籬內全部）
export const FIELD = { x0: -30, x1: 222, z0: -78, z1: 78 };              // 作業田塊，約 38.7 m × 23.9 m
export const BOUND = { x0: -120, x1: 290, z0: -130, z1: 130 };           // 圍籬
export const REACH = { plow: 1.05, tiller: 0.6, mower: 0.75 };               // 農具離作業位置多高以內還在作業（單位）：犁剩 2 cm 深、旋耕刀離土、刀盤高過草茬
const TRACK_Z = 104, TRACK_W = 13;                                       // 農路中心線與寬
const TX = LOW ? 0.4 : 0.25, W = Math.round(REG.w / TX), H = Math.round(REG.h / TX), HS = 1.6;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

// ---------- 可重複的雜訊（256²，四個頻率）：著色器與 CPU 用同一份 ----------
const NS = 256, noise = (() => { const out = new Uint8Array(NS * NS * 4); let sd = 5; const r = () => ((sd = sd * 16807 % 2147483647) / 2147483647);
  [[4, 4], [16, 3], [48, 2], [128, 1]].forEach(([base, oct], c) => { const acc = new Float32Array(NS * NS); let amp = 1, tot = 0;
    for (let o = 0, f = base; o < oct; o++, f *= 2, amp *= 0.5) { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); tot += amp;
      for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const u = x / NS * f, v = y / NS * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * NS + x] += amp * ((g[j * f + i] * (1 - s) + g[j * f + i1] * s) * (1 - t) + (g[j1 * f + i] * (1 - s) + g[j1 * f + i1] * s) * t); } }
    let lo = 9, hi = -9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < acc.length; i++) out[i * 4 + c] = (acc[i] - lo) / (hi - lo) * 255; });
  return out; })();
const ns = (x, z, k, c) => noise[(((z * k * NS) & 255) * NS + ((x * k * NS) & 255)) * 4 + c] / 255;   // 最近點取樣；k 同著色器的 uv 倍率

// ---------- 著色器共用段 ----------
const COMMON = `
uniform sampler2D uS, uN; uniform vec4 uReg, uF; uniform float uSoil, uT, uDark, uFog; uniform vec3 uHaze, uL, uEye; uniform vec4 uLamp;
vec2 suv(vec2 p) { return (p - uReg.xy) * uReg.zw; }
float box(vec2 p, vec4 b) { return step(b.x, p.x) * step(p.x, b.z) * step(b.y, p.y) * step(p.y, b.w); }
`;
// 深色模式＝傍晚：全場景壓暗偏藍，車頭燈與後工作燈照亮前後的地面
const FINISH = `
vec3 finish(vec3 c, vec3 w) {
  if (uDark > 0.5) { vec2 d = w.xz - uLamp.xy; float a = dot(d, uLamp.zw), b = abs(dot(d, vec2(-uLamp.w, uLamp.z)));
    float f = smoothstep(0.0, 14.0, a) * exp(-a / 55.0) * smoothstep(8.0 + a * 0.45, 2.0 + a * 0.2, b) + smoothstep(8.0, 20.0, -a) * exp(a / 32.0) * smoothstep(9.0 - a * 0.5, 3.0 - a * 0.25, b) * 0.8;
    c = c * (vec3(0.36, 0.42, 0.56) + vec3(0.62, 0.52, 0.32) * clamp(f, 0.0, 1.0)); }
  float d = distance(w, uEye) * uFog; return mix(c, uHaze, 1.0 - exp(-d * d)); }
float toon(vec3 n) { float t = dot(n, uL) / uL.y, w = fwidth(t) + 0.03; return 0.68 + 0.32 * smoothstep(0.74 - w, 0.74 + w, t) + 0.10 * smoothstep(1.16 - w, 1.16 + w, t); }
`;

// ---------- 小工具：合併的靜態景物（頂點色） ----------
function sculpt() {
  const gs = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const add = (geo, hex, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, flat = true } = {}) => {
    let g = geo.clone().applyMatrix4(m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz))); if (g.index && flat) g = g.toNonIndexed(); g.deleteAttribute('uv');
    if (flat) g.computeVertexNormals(); const c = rgb(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('hn', new THREE.BufferAttribute(smoothN(g), 3)); if (g.index) g = g.toNonIndexed(); gs.push(g); };
  return { add, done: () => mergeGeometries(gs) };
}
function smoothN(g) {   // 同位置頂點的平均法線：描邊外殼用，硬邊不會斷線
  const p = g.attributes.position, n = g.attributes.normal, by = new Map(), out = new Float32Array(p.count * 3), key = i => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), a = by.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); by.set(k, a); }
  for (let i = 0; i < p.count; i++) { const a = by.get(key(i)), l = Math.hypot(...a) || 1; out.set([a[0] / l, a[1] / l, a[2] / l], i * 3); } return out;
}

// ---------- 遠方地形高度：圍籬外 60 單位起慢慢升成緩丘 ----------
function hill(x, z) { const dx = Math.max(REG.x0 - x, 0, x - REG.x0 - REG.w), dz = Math.max(REG.z0 - z, 0, z - REG.z0 - REG.h), d = Math.hypot(dx, dz);
  const a = sm(60, 950, d); return a * (34 + 38 * Math.sin(x * 0.0043 + 1.1) * Math.cos(z * 0.0051 + 0.4) + 26 * Math.sin((x - z) * 0.0083 + 2)) + a * a * 38; }

// ---------- 犁的翻土帶（工具座標，原點在鏵尖、溝底） ----------
// 土垡沿犁壁流動：入土線（鏵刃）→ 沿犁壁曲面上升 → 離開犁壁尾端 → 翻轉落到右側
const D0 = U(0.18), WC = U(0.356);
const SLICE = (() => { const A = board(1, 0.85, new THREE.Vector3()), B = board(1, 0, new THREE.Vector3()), C0 = A.clone().add(B).multiplyScalar(0.5), ev = A.clone().sub(B); return { A, B, C0, phi0: Math.atan2(ev.y, ev.z), len0: Math.hypot(ev.y, ev.z), dx: ev.x, xe: C0.x - 5.2 }; })();
function sliceGeometry() {
  const N = 88, K = 12, NA = 34, T = SLICE, P = [], F = [], v = new THREE.Vector3();
  const at = (i, k) => { const q = k / K; if (i <= NA) { const t = i / NA; return board(q + (1 - q) * t, 0.85 * (1 - q) * t, new THREE.Vector3()); }
    const s = (i - NA) / (N - NA), e = s * s * (3 - 2 * s), phi = T.phi0 + (0.72 - T.phi0) * e, L = T.len0 + (WC * 1.12 - T.len0) * e, c = (0.5 - q) * L;   // q = 0 是土垡左緣（翻到右上，成為土壟的稜），q = 1 是右緣（鉸點，落在溝邊）
    return v.clone().set(T.C0.x + (T.xe - T.C0.x) * s + T.dx * (0.5 - q) * (1 - e), T.C0.y + (D0 + 0.12 - T.C0.y) * e + 1.5 * Math.sin(Math.PI * s) * (1 - s) - 0.55 * s * s * s, T.C0.z + (WC * 0.72 - T.C0.z) * e).add(v.set(0, Math.sin(phi) * c, Math.cos(phi) * c)); };
  for (let i = 0; i <= N; i++) { const r = []; for (let k = 0; k <= K; k++) r.push(at(i, k)); P.push(r); F.push(i ? F[i - 1] + r[K >> 1].distanceTo(P[i - 1][K >> 1]) : 0); }
  const nrm = (i, k) => { const a = P[Math.min(N, i + 1)][k].clone().sub(P[Math.max(0, i - 1)][k]), b = P[i][Math.min(K, k + 1)].clone().sub(P[i][Math.max(0, k - 1)]); return b.cross(a).normalize(); };   // 朝土垡外側（原地表那一面）
  const O = P.map((r, i) => r.map((p, k) => p.clone().addScaledVector(nrm(i, k), D0 * (0.92 - 0.42 * i / N) * Math.min(1, 0.55 + i / 5)))), I = P.map((r, i) => r.map((p, k) => p.clone().addScaledVector(nrm(i, k), 0.07)));
  // 屬性：aK（面別、沿流動方向的長度、橫向 0–1）、aD（往外的方向，兩面與側邊共用 → 接縫不裂）、aE（兩側邊緣往外的方向，做粗糙邊）
  const pos = [], ak = [], ad = [], ae = [], idx = [], vert = (a, i, k, kind, sg) => { const p = a[i][k], n = nrm(i, k), e = P[i][K].clone().sub(P[i][0]).normalize().multiplyScalar(Math.sign(k / K - 0.5) * Math.pow(Math.abs(2 * k / K - 1), 3)); pos.push(p.x, p.y, p.z); ak.push(kind, F[i], k / K); ad.push(n.x * sg, n.y * sg, n.z * sg); ae.push(e.x, e.y, e.z); };
  const quad = (o, w, flip) => { for (let i = 0; i < N; i++) for (let k = 0; k < w; k++) { const A = o + i * (w + 1) + k, B = A + 1, C = A + w + 1, D = C + 1; flip ? idx.push(A, B, C, B, D, C) : idx.push(A, C, B, B, C, D); } };
  const sheet = (a, kind, sg, flip) => { const o = pos.length / 3; for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) vert(a, i, k, kind, sg); quad(o, K, flip); };
  const side = (k, flip) => { const o = pos.length / 3; for (let i = 0; i <= N; i++) { vert(O, i, k, 0.5, 1); vert(I, i, k, 0.5, -0.35); } quad(o, 1, flip); };
  sheet(O, 1, 1, true); sheet(I, 0, -0.35, false); side(0, false); side(K, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(ad, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(ae, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.len = F[N]; return g;
}

// 畫質等級（drive-quality.js 決定用哪一級）：草叢比例、像素比上限、樹的描邊、近處地面網格粗細。田面資料與著色不變，降級時痕跡不會消失
export const QUALITY = [{ grass: 1, pr: 1.5, hull: true, mesh: 0 }, { grass: 0.72, pr: 1.25, hull: true, mesh: 1 }, { grass: 0.5, pr: 1, hull: true, mesh: 1 }, { grass: 0.32, pr: 1, hull: false, mesh: 2 }];
export function createField(scene, renderer, camera, G) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  // ---- 共用 uniform ----
  const ntex = new THREE.DataTexture(noise, NS, NS); ntex.wrapS = ntex.wrapT = THREE.RepeatWrapping; ntex.magFilter = THREE.LinearFilter; ntex.minFilter = THREE.LinearMipmapLinearFilter; ntex.generateMipmaps = true; ntex.anisotropy = 4; ntex.needsUpdate = true;
  const tex = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H); tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const up = new THREE.DataTexture(tex.image.data, W, H), upBox = new THREE.Box2(), upPos = new THREE.Vector2();   // 部分上傳的來源（和 tex 共用陣列）
  const SUN = new THREE.Vector3(-0.38, 0.62, -0.68).normalize();
  const C = { uS: { value: tex }, uN: { value: ntex }, uReg: { value: new THREE.Vector4(REG.x0, REG.z0, 1 / REG.w, 1 / REG.h) }, uF: { value: new THREE.Vector4(FIELD.x0, FIELD.z0, FIELD.x1, FIELD.z1) },
    uSoil: { value: 1 }, uT: { value: 0 }, uDark: { value: 0 }, uFog: { value: 1 / 1050 }, uHaze: { value: new THREE.Vector3() }, uL: { value: SUN }, uEye: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector4(0, 0, 1, 0) },
    uC: { value: new THREE.Vector2() }, uG: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uSh: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uShS: { value: [new THREE.Vector3(1, 1, 0), new THREE.Vector3(1, 1, 0)] }, uDeck: { value: new THREE.Vector3(0, 0, 0) },
    uFlow: { value: 0 }, uGrow: { value: new THREE.Vector2(0, 0) }, uPc: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uPs: { value: [new THREE.Vector3(1, 1, 99), new THREE.Vector3(1, 1, 99)] }, uBw: { value: 1 } };
  const LOD = { grass: null, n: 0, now: 1, want: 1, hulls: [], near: null, idx: null };
  const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial(Object.assign({ uniforms: C, vertexShader: COMMON + vs, fragmentShader: COMMON + FINISH + fs }, o));

  // ---- 天空：畫一次的貼圖（漸層＋卡通雲；深色模式＝傍晚加星） ----
  const skyCv = document.createElement('canvas'); skyCv.width = 2048; skyCv.height = 512; const sg = skyCv.getContext('2d'), skyTex = new THREE.CanvasTexture(skyCv); skyTex.wrapS = THREE.RepeatWrapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ uniforms: { t: { value: skyTex } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = c.xyww; }',
    fragmentShader: 'uniform sampler2D t; varying vec3 d; void main() { vec3 n = normalize(d); float a = atan(n.z, n.x) / 6.2831853; vec2 u = vec2(a, clamp(asin(n.y) / 1.0, 0.002, 0.998)); gl_FragColor = vec4(textureGrad(t, u, vec2(0.0005), vec2(0.0005)).rgb, 1.0); }' }));
  sky.renderOrder = 4;   // 不透明物體最後才畫天空與地面：被擋住的像素不用算
  sky.frustumCulled = false; root.add(sky);
  const HAZE = { l: '#dbe9ee', d: '#2b3a52' };
  function paintSky(dark) { const w = 2048, h = 512, gr = sg.createLinearGradient(0, h, 0, 0); let sd = 9; const r = () => ((sd = sd * 16807 % 2147483647) / 2147483647);
    (dark ? [[0, HAZE.d], [0.12, '#26344e'], [0.5, '#17223a'], [1, '#0e1728']] : [[0, HAZE.l], [0.1, '#cfe5ef'], [0.35, '#a5d0ea'], [1, '#6fb0de']]).forEach(([p, c]) => gr.addColorStop(p, c)); sg.fillStyle = gr; sg.fillRect(0, 0, w, h);
    if (dark) for (let i = 0; i < 260; i++) { sg.fillStyle = `rgba(235,240,255,${0.25 + r() * 0.6})`; const s = 0.8 + r() * 1.3; sg.fillRect(r() * w, r() * h * 0.75, s, s); }
    for (let i = 0; i < 13; i++) { const cx = (i + 0.2 + r() * 0.6) / 13 * w, cy = h * (0.60 + r() * 0.27), L = 55 + r() * 105, puff = []; const n = 5 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) { const u = (k + 0.5) / n * 2 - 1; puff.push([u * L, (0.32 + (1 - u * u) * (0.5 + r() * 0.5)) * L * 0.36]); }
      for (const ox of [-w, 0, w]) { for (const [f, dy, sc] of dark ? [['#33435e', 0, 1], ['#3d4e6b', -4, 0.9]] : [['#c4dcea', 0, 1], ['#f6fafc', -4, 0.93]]) { sg.save(); sg.beginPath(); sg.rect(cx + ox - L * 1.6, 0, L * 3.2, cy + 2 + dy * 1.4); sg.clip(); sg.fillStyle = f; sg.beginPath(); for (const [x, q] of puff) { sg.moveTo(cx + ox + x + q * sc, cy + dy); sg.ellipse(cx + ox + x, cy + dy, q * sc * 1.25, q * sc, 0, 0, 7); } sg.fill(); sg.restore(); } } }
    skyTex.needsUpdate = true; C.uHaze.value.set(...rgb(dark ? HAZE.d : HAZE.l)); C.uDark.value = dark ? 1 : 0; F.clear = parseInt((dark ? HAZE.d : HAZE.l).slice(1), 16); }

  // ---- 地面：近處細網格（高度真的起伏）＋遠處大網格（田區平面、圍籬外的田塊與緩丘） ----
  const GS = LOW ? 100 : 156, GN = LOW ? 80 : 140, NB = LOW ? 4 : 5, GA = LOW ? 0.02 : 0.12;   // 草叢：範圍、每邊叢數、每叢葉片數
  const PC = LOW ? 0.8 : 0.5, PN = LOW ? 128 : 224, PS = PC * PN;
  const GFS = `
  varying vec3 vW; varying vec3 vNn; uniform vec4 uSh[2]; uniform vec3 uShS[2]; uniform vec2 uC, uG;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float stripe(float x, float w) { float f = fwidth(x), s = abs(fract(x) - 0.5) * 2.0; return mix(smoothstep(w - f * 2.0, w + f * 2.0, s), 1.0 - w, smoothstep(0.25, 0.7, f)); }
  vec3 grassC(vec2 p, float a, float b) { vec3 c = mix(vec3(0.34, 0.53, 0.22), vec3(0.50, 0.65, 0.29), smoothstep(0.3, 0.7, a)); c = mix(c, vec3(0.66, 0.69, 0.35), smoothstep(0.64, 0.8, b) * 0.6); return c; }
  void main() { vec2 p = vW.xz;
    #ifdef FAR
    vec2 e = abs(p - uC); if (max(e.x, e.y) < ${(PS / 2 - 0.4).toFixed(2)}) discard;
    #endif
    vec4 nA = texture2D(uN, p * 0.0037), nB = texture2D(uN, p * 0.012 + 0.3); float n0 = nA.r, n1 = nA.g, n2 = nB.b, n3 = nB.a, px = length(fwidth(p));
    float ins = box(p, vec4(uReg.x, uReg.y, uReg.x + 1.0 / uReg.z, uReg.y + 1.0 / uReg.w)), fld = box(p, uF);
    vec3 col, n = normalize(vNn); float sh = 1.0;
    if (ins > 0.5) {
      vec2 uv = suv(p), t = vec2(${(TX * 1.0).toFixed(3)}); vec4 s = texture2D(uS, uv);
      float hx = 0.0, hz = 0.0; if (s.g > 0.02) { hx = (textureLod(uS, uv + vec2(t.x, 0.0) * uReg.zw, 0.0).r - s.r) * 2.0; hz = (textureLod(uS, uv + vec2(0.0, t.y) * uReg.zw, 0.0).r - s.r) * 2.0; }   // 原狀的地是平的，不用取樣
      float h = (s.r - 0.50196) * ${(HS * 2).toFixed(2)}, w = s.g, near = 1.0 - smoothstep(0.35, 1.4, px);
      vec2 g = vec2(hx, hz) * ${(HS * 2).toFixed(2)} / (2.0 * t);
      float d0 = 0.5; if (w > 0.1 && near > 0.0) { vec2 dq = vec2(0.0016, 0.0); d0 = textureLod(uN, p * 0.021, 0.0).b;   // 碎土的細部起伏（只有翻過的土）
      g += vec2(textureLod(uN, p * 0.021 + dq.xy, 0.0).b - d0, textureLod(uN, p * 0.021 + dq.yx, 0.0).b - d0) * 4.6 * w * near; }
      n = normalize(vec3(-g.x, 1.0, -g.y));
      // 未翻動的地表
      vec3 base = grassC(p, n0 * 0.6 + n1 * 0.4, n1);
      base *= 0.93 + 0.14 * n2;
      float tr = 1.0 - smoothstep(${(TRACK_W / 2 - 1).toFixed(1)}, ${(TRACK_W / 2 + 0.6).toFixed(1)}, abs(p.y - ${TRACK_Z.toFixed(1)}) + (n2 - 0.5) * 2.4);   // 農路：兩道輪轍＋中間草帶
      float rut = smoothstep(3.0, 1.9, abs(abs(p.y - ${TRACK_Z.toFixed(1)}) - 4.0) + (n2 - 0.5));
      base = mix(base, mix(vec3(0.60, 0.62, 0.36), mix(vec3(0.77, 0.68, 0.52), vec3(0.70, 0.60, 0.44), smoothstep(0.55, 0.6, n3)), rut), tr);
      if (uSoil > 0.5) { vec3 st = mix(vec3(0.80, 0.68, 0.43), vec3(0.72, 0.59, 0.37), smoothstep(0.35, 0.65, n1)); st = mix(st, vec3(0.61, 0.48, 0.31), stripe(p.y / 1.6 + 0.5 + (n1 - 0.5) * 0.12, 0.45) * 0.62); st *= 0.94 + 0.12 * n3; base = mix(base, st, fld); }
      else { vec2 gd = abs(p - uG); float fr = smoothstep(${(GS * 0.36).toFixed(1)}, ${(GS * 0.5).toFixed(1)}, max(gd.x, gd.y)); float bl = texture2D(uN, vec2(p.x * 0.05, p.y * 0.02)).b;
        vec3 md = mix(vec3(0.27, 0.44, 0.17), mix(vec3(0.39, 0.57, 0.22), vec3(0.53, 0.68, 0.31), smoothstep(0.3, 0.7, n1 + (bl - 0.5) * 0.7)), 0.25 + 0.75 * fr); base = mix(base, md, fld); }
      float cutG = smoothstep(0.42, 0.30, s.a) * (1.0 - tr) * (1.0 - uSoil * fld);   // 割過：留茬的淺黃綠
      base = mix(base, mix(vec3(0.64, 0.73, 0.37), vec3(0.72, 0.78, 0.45), n2), cutG);
      base = mix(base, base * 0.86, smoothstep(0.8, 0.6, s.a) * smoothstep(0.42, 0.5, s.a) * (1.0 - tr));   // 壓倒的草
      base = mix(base, mix(vec3(0.60, 0.66, 0.31), vec3(0.83, 0.82, 0.52), smoothstep(0.35, 0.6, n3)), smoothstep(0.62, 0.8, s.b) * (1.0 - w) * 0.9);   // 草屑條
      // 翻過的土：溝底濕、稜頂乾；殘株碎屑
      vec3 so = mix(vec3(0.27, 0.17, 0.11), vec3(0.45, 0.30, 0.19), smoothstep(0.1, 0.55, s.b + (d0 - 0.5) * 0.3)); so = mix(so, vec3(0.58, 0.42, 0.28), smoothstep(0.55, 0.85, s.b + (d0 - 0.5) * 0.35));
      so = mix(so, vec3(0.78, 0.66, 0.42), smoothstep(0.93, 0.97, s.b) * near);
      col = mix(base, so, smoothstep(0.25, 0.6, w));
      float lum = toon(n); sh = mix(1.0, lum, max(smoothstep(0.0, 0.3, w), min(1.0, length(g) * 2.0)) ); sh = mix(mix(0.93, 1.0, 1.0 - w), sh, 1.0 - smoothstep(1.2, 3.5, px));
      sh *= 1.0 + clamp(h, -1.4, 0.0) * 0.22;                                                    // 溝底較暗
      float gl = length(vec2(hx, hz)); sh *= 1.0 - 0.45 * smoothstep(0.42, 0.6, gl) * near;       // 溝壁：深色輪廓線
      for (int i = 0; i < 2; i++) { vec2 d = p - uSh[i].xy; vec2 q = abs(vec2(dot(d, uSh[i].zw), dot(d, vec2(-uSh[i].w, uSh[i].z)))) - uShS[i].xy + 2.5; float k = length(max(q, 0.0)); sh *= 1.0 - uShS[i].z * (1.0 - smoothstep(0.0, 5.0, k)); }
    } else {   // 圍籬外：大小不一的田塊
      vec2 q = mat2(0.985, -0.17, 0.17, 0.985) * p; q.x += 40.0 * sin(q.y * 0.004); vec2 cs = vec2(230.0, 150.0); float row = floor(q.y / cs.y); q.x += hash(vec2(row, 3.0)) * 190.0; vec2 c = floor(q / cs), f = fract(q / cs) * cs; float k = hash(c + 7.0);
      vec3 a = k < 0.2 ? vec3(0.86, 0.75, 0.40) : k < 0.4 ? vec3(0.47, 0.64, 0.30) : k < 0.55 ? vec3(0.78, 0.68, 0.46) : k < 0.68 ? vec3(0.50, 0.36, 0.25) : k < 0.8 ? vec3(0.63, 0.73, 0.36) : vec3(0.40, 0.57, 0.27);
      vec2 dr = hash(c + 1.3) < 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0); a *= 1.0 - 0.16 * stripe(dot(q, dr) / 5.0, 0.5); a *= 0.94 + 0.12 * n1;
      float ed = min(min(f.x, cs.x - f.x), min(f.y, cs.y - f.y)); col = mix(vec3(0.38, 0.52, 0.25), a, smoothstep(3.0, 4.0 + px, ed)); col = mix(col, grassC(p, n0, n1), smoothstep(30.0, 0.0, max(max(uReg.x - p.x, p.x - uReg.x - 1.0 / uReg.z), max(uReg.y - p.y, p.y - uReg.y - 1.0 / uReg.w))));
      sh = 0.84 + 0.2 * smoothstep(0.75, 1.2, dot(n, uL) / uL.y); }
    gl_FragColor = vec4(finish(col * sh, vW), 1.0); }`;
  { const near = new THREE.PlaneGeometry(PS, PS, PN, PN).rotateX(-Math.PI / 2); near.deleteAttribute('uv'); near.deleteAttribute('normal');
    { const N1 = PN + 1, id = []; for (let j = 0; j < PN; j += 2) for (let i = 0; i < PN; i += 2) { const a = j * N1 + i, b = a + 2, c = a + 2 * N1, d = c + 2; id.push(a, c, b, b, c, d); } LOD.near = near;
      const mid = [], q0 = PN / 4, q1 = PN * 3 / 4, inn = (i, j) => i >= q0 && i < q1 && j >= q0 && j < q1, at = (i, j) => j * N1 + i;   // 中等：中央一半細、外圈粗；交界的粗格多放中點，接縫不裂
      for (let j = 0; j < PN; j += 2) for (let i = 0; i < PN; i += 2) { if (inn(i, j)) { for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const v = at(i + a, j + b); mid.push(v, v + N1, v + 1, v + 1, v + N1, v + N1 + 1); } continue; }
        const L = inn(i - 2, j), Rr = inn(i + 2, j), T = inn(i, j - 2), B = inn(i, j + 2); if (!(L || Rr || T || B)) { const a = at(i, j), b = a + 2, c = a + 2 * N1; mid.push(a, c, b, b, c, c + 2); continue; }
        const ring = [at(i, j)]; if (L) ring.push(at(i, j + 1)); ring.push(at(i, j + 2)); if (B) ring.push(at(i + 1, j + 2)); ring.push(at(i + 2, j + 2)); if (Rr) ring.push(at(i + 2, j + 1)); ring.push(at(i + 2, j)); if (T) ring.push(at(i + 1, j)); const m = at(i + 1, j + 1); for (let k = 0; k < ring.length; k++) mid.push(m, ring[k], ring[(k + 1) % ring.length]); }
      LOD.idx = [near.index, new THREE.Uint32BufferAttribute(mid, 1), new THREE.Uint32BufferAttribute(id, 1)]; }   // 粗網格：同一批頂點，隔一個取一個
    const m = new THREE.Mesh(near, mat(`varying vec3 vW; varying vec3 vNn; uniform vec2 uC; void main() { vec2 p = position.xz + uC; vec2 e = abs(position.xz); float k = 1.0 - smoothstep(${(PS / 2 - 8).toFixed(1)}, ${(PS / 2 - 0.5).toFixed(1)}, max(e.x, e.y));
      vec2 uv = suv(p); float h = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? (textureLod(uS, uv, 0.0).r - 0.50196) * ${(HS * 2).toFixed(2)} : 0.0;
      vW = vec3(p.x, ${G.toFixed(3)} + h * k, p.y); vNn = vec3(0.0, 1.0, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, GFS)); m.frustumCulled = false; m.renderOrder = 2; root.add(m);
    const ax = (a, b, step) => { const L = [], R = []; let d = 0, s = step; while (d < 1500) { d += s; s *= 1.13; L.unshift(a - d); R.push(b + d); } return [...L, a, b, ...R]; }, xs = ax(REG.x0, REG.x0 + REG.w, 34), zs = ax(REG.z0, REG.z0 + REG.h, 34), pos = [], idx = [];
    for (const z of zs) for (const x of xs) pos.push(x, G + hill(x, z), z); for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const fm = mat('varying vec3 vW; varying vec3 vNn; void main() { vW = position; vNn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', GFS); fm.defines = { FAR: 1 }; const f = new THREE.Mesh(g, fm); f.frustumCulled = false; f.renderOrder = 3; root.add(f); }

  // ---- 景物材質：頂點色＋三階明暗；描邊外殼（寬度固定像素，遠處變細並融進霧色） ----
  const PROP_V = `attribute vec3 color; varying vec3 vC, vW, vNn; void main() { vC = color; vec4 p = vec4(position, 1.0); vec3 n = normal;
    #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * (n / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
    #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
    #endif
    #endif
    vW = (modelMatrix * p).xyz; vNn = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
  const PROP_F = 'varying vec3 vC, vW, vNn; void main() { vec3 n = normalize(vNn); float t = dot(n, uL); float s = 0.70 + 0.18 * step(-0.12, t) + 0.14 * step(0.35, t); gl_FragColor = vec4(finish(vC * s, vW), 1.0); }';
  const propM = mat(PROP_V, PROP_F), hullM = mat(`attribute vec3 hn; varying vec3 vW; uniform vec2 uRes; void main() { vec4 p = vec4(position, 1.0); vec3 n = hn;
    #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
    #endif
    vW = (modelMatrix * p).xyz; vec4 c = projectionMatrix * viewMatrix * vec4(vW, 1.0); vec2 d = normalize((projectionMatrix * vec4(mat3(viewMatrix) * n, 0.0)).xy + 1e-6); c.xy += d * mix(2.0, 1.1, smoothstep(80.0, 500.0, c.w)) / uRes * c.w; gl_Position = c; }`,
    'varying vec3 vW; void main() { gl_FragColor = vec4(finish(mix(vec3(0.13, 0.19, 0.26), uHaze, 0.25 * smoothstep(150.0, 600.0, distance(vW, uEye))), vW), 1.0); }', { side: THREE.BackSide });
  let sd = 23; const rnd = () => ((sd = sd * 16807 % 2147483647) / 2147483647);
  { const S = sculpt(), B = new THREE.BoxGeometry(1, 1, 1), I0 = new THREE.IcosahedronGeometry(1, 0), I1 = new THREE.IcosahedronGeometry(1, 1), Cy = new THREE.CylinderGeometry(1, 1, 1, 12);
    // 圍籬：木樁＋兩道橫桿；農路兩端是柵門
    const post = (x, z) => S.add(B, '#9a7a55', x, G + 2.9, z, { sx: 0.95, sy: 7.6, sz: 0.95 }), rail = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); for (const y of [2.6, 5.2]) S.add(B, '#b39268', (x0 + x1) / 2, G + y, (z0 + z1) / 2, { sx: L, sy: 0.62, sz: 0.3, ry: a }); };
    const run = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 17); for (let i = 0; i <= n; i++) post(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); rail(x0, z0, x1, z1); };
    const b = BOUND, g0 = TRACK_Z - 9, g1 = TRACK_Z + 9; run(b.x0, b.z0, b.x1, b.z0); run(b.x0, b.z1, b.x1, b.z1);
    for (const x of [b.x0, b.x1]) { run(x, b.z0, x, g0); run(x, g1, x, b.z1);
      for (const y of [1.6, 3.2, 4.8, 6.2]) S.add(B, '#d8d3c6', x, G + y, TRACK_Z, { sx: 0.4, sy: 0.5, sz: 16.6 }); for (const s of [-1, 0, 1]) S.add(B, '#d8d3c6', x, G + 3.9, TRACK_Z + s * 8, { sx: 0.5, sy: 5.4, sz: 0.6 }); S.add(B, '#d8d3c6', x, G + 3.9, TRACK_Z, { sx: 0.35, sy: 0.5, sz: 16.6, rx: 0.28 }); }
    // 農舍（倉庫）：磚紅牆、灰瓦斜屋頂、大門、側棚；旁邊圓筒倉與乾草捲
    const X = 352, Z = 44, w = 62, d = 40, h = 24, r = 15;
    S.add(B, '#b5523b', X, G + h / 2, Z, { sx: w, sy: h, sz: d }); const gb = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateX(Math.PI / 2).rotateY(Math.PI / 2);   // 三角山牆柱
    { const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, r); sh.closePath(); S.add(new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2, 0, 0), '#b5523b', X, G + h, Z);
      const a = Math.atan2(r, d / 2), L = Math.hypot(r, d / 2) + 3; for (const s of [-1, 1]) S.add(B, '#5d6b78', X, G + h + r / 2 + 0.4, Z + s * (d / 4 + 0.7), { sx: w + 5, sy: 1.4, sz: L, rx: s * a }); }
    S.add(B, '#efe8d8', X - w / 2 - 0.2, G + 8.5, Z, { sx: 0.6, sy: 17, sz: 17 }); S.add(B, '#7d3a2b', X - w / 2 - 0.6, G + 8, Z, { sx: 0.6, sy: 15, sz: 14.6 }); for (const s of [-1, 1]) S.add(B, '#efe8d8', X - w / 2 - 1, G + 8, Z + s * 3.6, { sx: 0.4, sy: 16, sz: 0.9, rx: s * 0.42 });
    S.add(B, '#efe8d8', X - w / 2 - 0.3, G + h + 4.5, Z, { sx: 0.6, sy: 5.4, sz: 5.4 }); S.add(B, '#33424f', X - w / 2 - 0.6, G + h + 4.5, Z, { sx: 0.6, sy: 3.8, sz: 3.8 });
    S.add(B, '#5d6b78', X - 4, G + 15.5, Z + d / 2 + 9, { sx: w - 14, sy: 1.2, sz: 20, rx: 0.22 }); for (const x of [-26, -4, 18]) S.add(B, '#9a7a55', X + x, G + 6.5, Z + d / 2 + 17.4, { sx: 1.2, sy: 13, sz: 1.2 });
    S.add(Cy, '#c9d0d5', X - 8, G + 21, Z - d / 2 - 15, { sx: 10, sy: 42, sz: 10 }); S.add(new THREE.SphereGeometry(1, 12, 5, 0, 7, 0, Math.PI / 2), '#8d9aa5', X - 8, G + 42, Z - d / 2 - 15, { sx: 10.4, sy: 7, sz: 10.4 }); for (const y of [10, 20, 30]) S.add(Cy, '#a3aeb7', X - 8, G + y, Z - d / 2 - 15, { sx: 10.25, sy: 0.8, sz: 10.25 });
    const bale = (x, z, a) => S.add(Cy, '#dcbf72', x, G + hill(x, z) + 4, z, { sx: 4, sy: 7.6, sz: 4, rx: Math.PI / 2, rz: a });
    for (const [x, z, a] of [[306, 78, 0.2], [309, 88, 1.3], [317, 83, 0.6], [130, 172, 0.4], [142, 178, 1.1], [120, -186, 0.3], [170, -200, 1.2], [60, -210, 0.8], [220, -178, 0.2]]) bale(x, z, a);
    // 樹籬：田塊之間一排圓灌木；圍籬外側兩段
    const hedge = (x0, z0, x1, z1, k = 1) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 8); for (let i = 0; i <= n; i++) { if (rnd() < 0.08) continue; const x = x0 + (x1 - x0) * i / n + rnd() * 3, z = z0 + (z1 - z0) * i / n + rnd() * 3, s = (4.6 + rnd() * 2.6) * k; S.add(rnd() < 0.5 ? I1 : I0, ['#5d8a43', '#4d7a3c', '#6c984b'][Math.floor(rnd() * 3)], x, G + hill(x, z) + s * 0.55, z, { sx: s * 1.25, sy: s, sz: s, ry: rnd() * 6 }); } };
    hedge(-120, -142, 292, -146); hedge(-134, -130, -138, 84); hedge(302, -130, 306, 8); hedge(-120, 146, 210, 150); hedge(420, -230, 560, 120, 1.4); hedge(-60, -300, 330, -330, 1.3); hedge(-40, 310, 380, 290, 1.3); hedge(-330, -220, -300, 220, 1.4);
    // 電線桿沿農路
    for (let i = 0; i < 6; i++) { const x = 330 + i * 95, z = 122 + i * 9, y = G + hill(x, z); S.add(B, '#8a6f52', x, y + 21, z, { sx: 1.3, sy: 42, sz: 1.3 }); S.add(B, '#8a6f52', x, y + 38, z, { sx: 1, sy: 1, sz: 11 }); }
    const geo = S.done(), hm = new THREE.Mesh(geo, hullM), pm = new THREE.Mesh(geo, propM); hm.frustumCulled = pm.frustumCulled = false; root.add(pm, hm); gb.dispose(); }
  // 樹：闊葉樹與白楊各一種外形（實例化）
  const trees = (n, build, place) => { const S = sculpt(); build(S); const g = S.done(), a = new THREE.InstancedMesh(g, propM, n), b = new THREE.InstancedMesh(g, hullM, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const [x, z, s, k = 1] = place(i); m.compose(new THREE.Vector3(x, G + hill(x, z) - 0.5, z), q.setFromAxisAngle(Y, rnd() * 6.28), new THREE.Vector3(s * (0.9 + rnd() * 0.25), s * k, s * (0.9 + rnd() * 0.25))); a.setMatrixAt(i, m); b.setMatrixAt(i, m); const v = 0.88 + rnd() * 0.22; a.setColorAt(i, c.setRGB(v * (0.94 + rnd() * 0.14), v, v * 0.95)); }
    b.instanceMatrix = a.instanceMatrix; a.frustumCulled = b.frustumCulled = false; root.add(a, b); LOD.hulls.push(b); };
  const I1 = new THREE.IcosahedronGeometry(1, 1), I2 = new THREE.IcosahedronGeometry(1, LOW ? 1 : 2), tk = new THREE.CylinderGeometry(0.55, 0.95, 1, 7), wob = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.1 * Math.sin(x * 4 + 1) * Math.sin(y * 4.6) + 0.07 * Math.sin(z * 6 + x * 3); p.setXYZ(i, x * f, y * f, z * f); } return g; }, puff = wob(I2.clone()), puff1 = wob(I1.clone());
  const edge = () => { const t = rnd(), s = Math.floor(rnd() * 4), o = 28 + rnd() * rnd() * 130; return s < 2 ? [REG.x0 - 90 + t * (REG.w + 200), s ? REG.z0 - o : REG.z0 + REG.h + o] : [s === 2 ? REG.x0 - o : REG.x0 + REG.w + 60 + o, REG.z0 - 80 + t * (REG.h + 160)]; };
  const clear = p => { for (let k = 0; k < 9; k++) { const [x, z] = p; if (Math.abs(z - TRACK_Z) > 26 && !(x > 296 && x < 420 && z > -20 && z < 110)) break; p = edge(); } return p; };
  trees(LOW ? 60 : 120, S => { S.add(tk, '#7a5b40', 0, 4.5, 0, { sy: 10 }); S.add(puff, '#5f9446', 0, 14.5, 0, { sx: 7.4, sy: 6.4, sz: 7.2, flat: false }); S.add(puff1, '#6da350', 3.6, 18.2, 1.4, { sx: 4.7, sy: 4.3, sz: 4.6, flat: false }); S.add(puff1, '#548640', -4, 11.6, -1.8, { sx: 4.6, sy: 3.8, sz: 4.4, flat: false }); },
    i => { if (i < (LOW ? 26 : 46)) { const p = clear(edge()); return [...p, 0.85 + rnd() * 0.65]; } const a = rnd() * 6.283, cl = Math.floor(rnd() * 9) * 0.7, d = 420 + rnd() * 620; return [85 + Math.cos(a * 0.35 + cl) * d, Math.sin(a * 0.35 + cl) * d, 1.3 + rnd() * 1.1]; });
  trees(LOW ? 14 : 26, S => { S.add(tk, '#7a5b40', 0, 3, 0, { sy: 7 }); S.add(puff, '#4f8242', 0, 20, 0, { sx: 4, sy: 16, sz: 4, flat: false }); }, i => { const x = 330 + i * 24; return i < (LOW ? 9 : 16) ? [x, TRACK_Z - 24 + (i % 2) * 48 + i * 2.2 * (i % 2 ? 1 : -0.4) + (i < 5 && !(i % 2) ? 999 : 0), 0.85 + rnd() * 0.3] : [-170 - rnd() * 60, -170 + (i - 16) * 34, 0.9 + rnd() * 0.4]; });

  // ---- 植被：一片跟著鏡頭走的草叢（位置以週期 GS 取餘數，所以在世界上不動）。高低、壓倒、割過、換成殘株都由田面貼圖決定，不用逐叢更新矩陣 ----
  
  { const pos = [], at = [], idx = []; for (let b = 0; b < NB; b++) { const a = b * 2.4 + 0.3, ca = Math.cos(a), sa = Math.sin(a), L = 0.72 + (b * 37 % 10) / 10 * 0.42, o = pos.length / 3;
      for (const [t, w] of [[0, 1], [0, -1], [0.55, 0.85], [0.55, -0.85], [1, 0]]) { pos.push(ca * 0.12 - sa * w * 0.17, t * L, sa * 0.12 + ca * w * 0.17); at.push(ca, sa, t); } idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
    const N = GN * GN, o = new Float32Array(N * 4), d = GS / GN; for (let i = 0; i < N; i++) { o[i * 4] = ((i % GN) + rnd()) * d; o[i * 4 + 1] = (Math.floor(i / GN) + rnd()) * d; o[i * 4 + 2] = rnd(); o[i * 4 + 3] = rnd(); } 
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); if (j < i) for (let c = 0; c < 4; c++) { const t = o[i * 4 + c]; o[i * 4 + c] = o[j * 4 + c]; o[j * 4 + c] = t; } }   // 打亂一次順序：只畫前 n 叢就是均勻變疏
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = N; LOD.grass = g; LOD.n = N;
    const m = new THREE.Mesh(g, mat(`attribute vec3 aB; attribute vec4 aO; uniform float uBw; uniform vec2 uG; uniform vec3 uDeck; uniform vec4 uPc[2]; uniform vec3 uPs[2]; varying vec3 vC, vW;
      void main() { vec2 o = aO.xy + floor((uG - aO.xy) / ${GS.toFixed(1)} + 0.5) * ${GS.toFixed(1)}; vec2 e = abs(o - uG); float fade = 1.0 - smoothstep(${(GS * 0.36).toFixed(1)}, ${(GS * 0.5).toFixed(1)}, max(e.x, e.y));
        float fld = box(o, uF), st = fld * uSoil; if (st > 0.5) o.y = (floor(o.y / 1.6) + 0.5) * 1.6 + (aO.w - 0.5) * 0.35;
        vec2 uv = suv(o); vec4 s = textureLod(uS, uv, 0.0); float ok = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? 1.0 : 0.0;
        float n0 = textureLod(uN, o * 0.0037, 0.0).r, n1 = textureLod(uN, o * 0.0037, 0.0).g, g = n0 * 0.5 + n1 * 0.5;
        float cut = step(s.a, 0.33), lay = step(0.33, s.a) * step(s.a, 0.8), weed = step(aO.z, 0.07) * fld * (1.0 - uSoil), lit = step(0.62, s.b) * cut * (1.0 - st);
        float t = aB.z, H = mix(0.75 + 0.5 * n1, 1.7 + 1.0 * g, fld * (1.0 - uSoil)) * (0.75 + 0.5 * aO.w) * (1.0 + 0.45 * weed);   // 田外短草 0.1–0.2 m、割草田 0.26–0.45 m（估計值）
        H = mix(H, 0.55 + 0.2 * aO.w, cut); H = mix(H, 0.62 + 0.35 * aO.w, st);
        vec3 p = position; float wd = mix(1.0, 0.62, st) * mix(1.0, 0.8, cut); p.xz *= wd * uBw * mix(1.0, 1.25, fld * (1.0 - uSoil)); p.y *= H;
        float bend = t * t * mix(0.34, 0.05, st) * H; p.xz += aB.xy * bend;
        float gust = sin(uT * 1.5 + o.x * 0.11 + o.y * 0.07) * 0.6 + sin(uT * 2.9 + o.x * 0.37) * 0.22; p.xz += vec2(gust, gust * 0.4) * 0.11 * t * t * H * (1.0 - cut) * (1.0 - st);
        vec2 dir = normalize(aB.xy + vec2(1.8, 0.3)); p.xz += dir * lay * H * t * 0.85; p.y *= 1.0 - 0.72 * lay;                               // 壓倒：往前倒
        vec2 dd = o - uDeck.xy; float k = uDeck.z > 0.0 ? smoothstep(uDeck.z + 1.6, uDeck.z - 0.4, length(dd)) : 0.0; p.y *= 1.0 - 0.7 * k * (1.0 - cut); p.xz += normalize(dd + 1e-4) * k * t * H * 0.7 * (1.0 - cut);  // 刀盤罩下的草
        for (int i = 0; i < 2; i++) { vec2 q = o - uPc[i].xy, ax = uPc[i].zw, l = vec2(dot(q, ax), dot(q, vec2(-ax.y, ax.x))), e2 = abs(l) - uPs[i].xy; float d = max(e2.x, e2.y), top = max(H, 0.01) * (1.0 - 0.72 * lay);   // 車身與農具底下：草尖壓到底盤以下，外緣一圈往外倒，不會穿出板面
          float in1 = smoothstep(1.5, 0.3, d), f = mix(1.0, min(1.0, uPs[i].z / top), in1); p.y *= f; p.xz += dir * t * (1.0 - f) * H * 0.5 * step(d, 0.0); if (d > 0.0) p.xz += (e2.x > e2.y ? ax * sign(l.x) : vec2(-ax.y, ax.x) * sign(l.y)) * in1 * (1.0 - f) * t * H * 0.6; }
        if (lit > 0.5) { p.xz = mix(aB.xy * 0.12, p.xz, 0.42); p.y = p.y * 0.5 + 0.22 * t; p.xz += aB.xy * t * 0.9; }                                                                // 落下的草屑：橫躺
        p *= fade * ok * step(0.06, s.a); p.y += (s.r - 0.50196) * ${(HS * 2).toFixed(2)};
        vW = vec3(o.x + p.x, ${G.toFixed(3)} + p.y, o.y + p.z);
        vec3 root = mix(vec3(0.24, 0.40, 0.15), vec3(0.32, 0.48, 0.19), g), tip = mix(vec3(0.44, 0.63, 0.25), vec3(0.62, 0.74, 0.35), smoothstep(0.25, 0.75, n1 + (aO.w - 0.5) * 0.5)); tip += gust * 0.035;
        tip = mix(tip, aO.z < 0.022 ? vec3(0.96, 0.84, 0.30) : aO.z < 0.045 ? vec3(0.95, 0.94, 0.88) : vec3(0.66, 0.42, 0.33), weed * step(0.9, t));
        vC = mix(root, tip, t); vC = mix(vC, mix(vec3(0.50, 0.62, 0.28), vec3(0.76, 0.81, 0.47), t), cut); vC = mix(vC, mix(vec3(0.52, 0.60, 0.25), vec3(0.86, 0.85, 0.52), aO.w), lit); vC = mix(vC, vC * vec3(0.92, 0.94, 0.85) + 0.02, lay);
        vC = mix(vC, mix(vec3(0.58, 0.45, 0.25), vec3(0.93, 0.82, 0.52), t * (0.6 + 0.4 * aO.w)), st);
        vC *= 0.94 + 0.12 * step(0.0, dot(aB.xy, uL.xz)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      'varying vec3 vC, vW; void main() { gl_FragColor = vec4(finish(vC, vW), 1.0); }', { side: THREE.DoubleSide })); m.frustumCulled = false; root.add(m); }

  // ---- 翻土帶（掛在犁上）：原地表（殘株）那面翻到底下，濕的溝底面朝上；沿流動方向有裂塊 ----
  const sliceG = sliceGeometry(), SL = sliceG.userData.len;
  // 土塊：隨土流動的不規則格（Worley），越往後裂得越開；每塊高低、明暗、傾斜不同，兩側邊緣參差
  const CLOD = `
  vec2 h2(vec2 i) { i.x = mod(i.x, 311.0); return fract(sin(vec2(dot(i, vec2(12.71, 31.17)), dot(i, vec2(26.95, 18.33)))) * 4375.85); }
  vec4 clods(vec2 p) { vec2 i = floor(p), f = p - i, id = i; float a = 9.0, b = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), r = g + h2(i + g) * 0.86 + 0.07 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = i + g; } else if (d < b) b = d; } return vec4(sqrt(b) - sqrt(a), h2(id + 3.0), h2(id + 9.0).x); }
  vec2 cq(vec3 k, float flow) { float u = k.y - flow, v = k.z * 2.5; return vec2(u * 0.92 + sin(v * 2.1 + u * 0.7) * 0.22, v * 0.92 + sin(u * 1.3) * 0.25); }`;
  const sliceV = body => `attribute vec3 aK, aD, aE; uniform float uFlow; varying vec3 vK, vW, vNn; ${CLOD} ${body}`;
  const sliceDisp = `vec3 p = position; vec2 q = cq(aK, uFlow); float r = smoothstep(1.5, 9.0, aK.y); vec4 k = clods(q), s = clods(q * 2.3 + 5.0); float crack = 1.0 - smoothstep(0.0, 0.26, k.x);
    p += aD * r * ((k.y - 0.45) * 0.62 - crack * 0.55 + (s.y - 0.5) * 0.26 - (1.0 - smoothstep(0.0, 0.3, s.x)) * 0.12); p += aE * r * ((k.z - 0.6) * 0.75 + (s.z - 0.5) * 0.4 - crack * 0.3);`;
  const sliceM = mat(sliceV(`void main() { vK = aK; ${sliceDisp} vW = (modelMatrix * vec4(p, 1.0)).xyz; vNn = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`),
    `varying vec3 vK, vW, vNn; uniform float uFlow; uniform vec2 uGrow; ${CLOD} void main() { if (vK.y > uGrow.y || vK.y < uGrow.x) discard; vec3 n = normalize(vNn), nf = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(nf, uEye - vW) < 0.0) nf = -nf; if (dot(n, nf) < 0.0) n = -n;
      float r = smoothstep(1.5, 9.0, vK.y); vec2 q = cq(vK, uFlow); vec4 k = clods(q), s = clods(q * 2.3 + 5.0), m = clods(q * 5.2 + 11.0); float b = texture2D(uN, q * 0.02).b, a = texture2D(uN, vec2(vK.y - uFlow, vK.z * 2.5) * 0.05).a, px = fwidth(q.x) + fwidth(q.y), fine = 1.0 - smoothstep(0.05, 0.22, px);
      n = normalize(n * 0.5 + nf * 0.8 + r * (vec3(k.y, k.w, k.z) - 0.5) * 0.9 + r * (vec3(s.z, s.y, s.w) - 0.5) * 0.7 + r * fine * (vec3(m.y, m.w, m.z) - 0.5) * 0.6);
      vec3 so = mix(vec3(0.29, 0.18, 0.12), vec3(0.47, 0.32, 0.20), smoothstep(0.25, 0.7, b * 0.5 + k.w * 0.5)), st = mix(vec3(0.80, 0.68, 0.43), vec3(0.64, 0.51, 0.32), smoothstep(0.35, 0.6, a)); so = mix(so, vec3(0.56, 0.40, 0.27), step(0.86, m.y) * r * fine * 0.8);
      float turf = vK.x > 0.75 ? 1.0 - max(step(0.62, b + s.y * 0.25) * r, smoothstep(6.0, 9.5, vK.y + k.y * 4.0)) : 0.0; vec3 c = mix(vK.x > 0.25 && vK.x < 0.75 ? so * 1.1 : so, st, turf);   // 殘株面隨土塊一塊塊翻下去
      c *= 1.0 - 0.55 * r * (1.0 - smoothstep(0.03, 0.16, k.x)); c *= 1.0 - 0.28 * r * (1.0 - smoothstep(0.02, 0.12, s.x));
      gl_FragColor = vec4(finish(c * toon(n), vW), 1.0); }`, { side: THREE.DoubleSide });
  const sliceH = mat(sliceV(`uniform vec2 uRes; void main() { vK = aK; ${sliceDisp} vNn = normal; vW = (modelMatrix * vec4(p, 1.0)).xyz; vec4 c = projectionMatrix * viewMatrix * vec4(vW, 1.0); vec2 d = normalize((projectionMatrix * viewMatrix * modelMatrix * vec4(normal, 0.0)).xy + 1e-6); c.xy += d * 2.0 / uRes * c.w; c.z += 0.0004 * c.w; gl_Position = c; }`),
    'varying vec3 vK, vW, vNn; uniform vec2 uGrow; void main() { if (vK.y > uGrow.y - 0.3 || vK.y < uGrow.x || vK.y < 1.2) discard; gl_FragColor = vec4(finish(vec3(0.15, 0.10, 0.08), vW), 1.0); }', { side: THREE.BackSide });
  const slices = [0, 1, 2].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(sliceG, sliceM), h = new THREE.Mesh(sliceG, sliceH); m.frustumCulled = h.frustumCulled = false; m.raycast = h.raycast = () => {}; g.add(m, h); g.visible = false; return g; });

  // ---- 粒子：土塊（落地後留著，環狀緩衝回收）、草屑、淡淡的揚塵。資料放在型別陣列，不配置物件 ----
  const mkP = (geo, n, m) => { const g = geo; const me = new THREE.InstancedMesh(g, m, n); me.setColorAt(0, new THREE.Color(1, 1, 1)); me.frustumCulled = false; me.instanceMatrix.array.fill(0); root.add(me);
    return { me, n, i: 0, live: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), a: new Float32Array(n * 3), w: new Float32Array(n * 2), s: new Float32Array(n), t: new Float32Array(n), y: new Float32Array(n) }; };
  const white = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  const clod = mkP(white(new THREE.DodecahedronGeometry(0.34, 0).scale(1.1, 0.8, 1)), LOW ? 220 : 520, propM), chip = mkP(white(new THREE.BoxGeometry(0.85, 0.05, 0.13)), LOW ? 160 : 380, propM);
  const dustM = mat(`varying vec2 vU; varying float vA; varying vec3 vW; void main() { vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = instanceMatrix[0].x; vA = instanceMatrix[1].x; vU = position.xy; vW = c.xyz; vec4 v = viewMatrix * vec4(c.xyz, 1.0); v.xy += position.xy * s; gl_Position = projectionMatrix * v; }`,
    'varying vec2 vU; varying float vA; varying vec3 vW; void main() { float r = length(vU); gl_FragColor = vec4(finish(vec3(0.86, 0.77, 0.62), vW), vA * smoothstep(1.0, 0.2, r)); }', { transparent: true, depthWrite: false });
  const dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), dustM, 26); dust.frustumCulled = false; dust.instanceMatrix.array.fill(0); dust.renderOrder = 5; root.add(dust); const DU = { i: 0, p: new Float32Array(26 * 3), v: new Float32Array(26 * 3), t: new Float32Array(26), acc: 0 };
  const M4 = new THREE.Matrix4(), Qq = new THREE.Quaternion(), Eu = new THREE.Euler(), Vp = new THREE.Vector3(), Vs = new THREE.Vector3(), R = Math.random;
  const emit = (P, x, y, z, vx, vy, vz, size, r, g, b, t = 0) => { const i = P.i = (P.i + 1) % P.n, j = i * 3; P.p[j] = x; P.p[j + 1] = y; P.p[j + 2] = z; P.v[j] = vx; P.v[j + 1] = vy; P.v[j + 2] = vz; P.a[j] = R() * 6; P.a[j + 1] = R() * 6; P.a[j + 2] = 0; P.w[i * 2] = (R() - 0.5) * 14; P.w[i * 2 + 1] = (R() - 0.5) * 10; P.s[i] = size; P.t[i] = 1; P.y[i] = t;
    const k = 0.85 + R() * 0.3, c = P.me.instanceColor.array; c[j] = r * k; c[j + 1] = g * k; c[j + 2] = b * k; P.me.instanceColor.needsUpdate = true; };
  // t：1 飛行、2 停住（不再計算）；草屑停住 5 s 後縮小消失（留下的草屑條已畫在田面）
  const stepP = (P, dt, isChip) => { let any = false;
    for (let i = 0; i < P.n; i++) { const st = P.t[i]; if (!st || (st === 2 && !isChip)) continue; any = true; const j = i * 3, p = P.p, v = P.v; let k = 1;
      if (st === 2) { P.s[i] -= dt * 0.25; if (P.s[i] <= 0) { P.t[i] = 0; k = 0; } }
      else { v[j + 1] -= (isChip ? 11 : 34) * dt; if (isChip) { const f = Math.exp(-2.4 * dt); v[j] *= f; v[j + 1] *= f; v[j + 2] *= f; } p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; P.a[j] += P.w[i * 2] * dt; P.a[j + 1] += P.w[i * 2 + 1] * dt;
        const g = G + F.height(p[j], p[j + 2]) + (isChip ? 0.35 : 0.12 * P.s[i]); if (p[j + 1] <= g) { p[j + 1] = g; if (!isChip && v[j + 1] < -4) { v[j + 1] *= -0.25; v[j] *= 0.5; v[j + 2] *= 0.5; } else { P.t[i] = 2; if (isChip) P.a[j] = 0; } } }
      const s = isChip ? Math.min(1, P.s[i]) : P.s[i]; Eu.set(P.a[j], P.a[j + 1], isChip && P.t[i] === 2 ? 0 : P.a[j] * 0.7); M4.compose(Vp.set(p[j], p[j + 1], p[j + 2]), Qq.setFromEuler(Eu), Vs.setScalar(s * k)).toArray(P.me.instanceMatrix.array, i * 16); }
    if (any) P.me.instanceMatrix.needsUpdate = true; };
  const puffDust = (x, y, z, vx, vz) => { const i = DU.i = (DU.i + 1) % 26, j = i * 3; DU.p[j] = x; DU.p[j + 1] = y; DU.p[j + 2] = z; DU.v[j] = vx + (R() - 0.5); DU.v[j + 1] = 0.6 + R() * 0.6; DU.v[j + 2] = vz + (R() - 0.5); DU.t[i] = 1; };
  const stepD = dt => { const a = dust.instanceMatrix.array; let any = false; for (let i = 0; i < 26; i++) { if (DU.t[i] <= 0) continue; any = true; DU.t[i] -= dt * 0.55; const j = i * 3, t = Math.max(0, DU.t[i]), k = i * 16; for (let c = 0; c < 3; c++) { DU.v[j + c] *= Math.exp(-dt); DU.p[j + c] += DU.v[j + c] * dt; }
      a[k] = 1.2 + (1 - t) * 3.4; a[k + 4] = 0.2 * t * Math.min(1, (1 - t) * 6); a[k + 5] = 1; a[k + 10] = 1; a[k + 15] = 1; a[k + 12] = DU.p[j]; a[k + 13] = DU.p[j + 1]; a[k + 14] = DU.p[j + 2]; } dust.visible = any; if (any) dust.instanceMatrix.needsUpdate = true; };

  // ---- 田面資料：耕地與草地各一份，換農具時互換，不會清掉作業過的痕跡 ----
  const SD = {}, fresh = type => { const d = new Uint8Array(W * H * 4); for (let j = 0, k = 0; j < H; j++) { const z = REG.z0 + (j + 0.5) * TX, tr = Math.abs(z - TRACK_Z) < TRACK_W / 2 - 0.3; for (let i = 0; i < W; i++, k += 4) { d[k] = 128; d[k + 2] = 128; d[k + 3] = tr && Math.abs(z - TRACK_Z) > 2 ? 0 : 255; } }
    return { d, done: new Uint8Array(W * H), n: { plow: 0, tiller: 0, mower: 0 }, inN: { plow: 0, tiller: 0, mower: 0 } }; };
  const F = { type: null, root, clear: 0, bump: 0, slices, LOW }; let cur = null, dx0 = 1e9, dx1 = -1, dz0 = 1e9, dz1 = -1, initTex = false;
  F.height = (x, z) => { const i = (x - REG.x0) / TX | 0, j = (z - REG.z0) / TX | 0; return !cur || i < 0 || j < 0 || i >= W || j >= H ? 0 : (cur.d[(j * W + i) * 4] - 128) / 127.5 * HS; };
  // 一段作業痕跡：從 (x0,z0) 到 (x1,z1) 的長條，橫向 qa…qb（右正）；skew：橫向每 1 單位往後落後多少（鏵刃是斜的）；cap：兩端圓頭半徑（割草機刀盤）
  const strip = (op, x0, z0, x1, z1, qa, qb, skew = 0, cap = 0) => { const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-4) return 0; const fx = (x1 - x0) / L, fz = (z1 - z0) / L, m = Math.max(Math.abs(qa), Math.abs(qb)), pad = Math.max(cap, m * (1 + Math.abs(skew))) + 1;
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - pad - REG.x0) / TX)), i1 = Math.min(W - 1, Math.ceil((Math.max(x0, x1) + pad - REG.x0) / TX)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - pad - REG.z0) / TX)), j1 = Math.min(H - 1, Math.ceil((Math.max(z0, z1) + pad - REG.z0) / TX)); if (i1 < i0 || j1 < j0) return 0;
    let n = 0; for (let j = j0; j <= j1; j++) { const z = REG.z0 + (j + 0.5) * TX; for (let i = i0; i <= i1; i++) { const x = REG.x0 + (i + 0.5) * TX, a0 = (x - x0) * fx + (z - z0) * fz, q = -(x - x0) * fz + (z - z0) * fx; if (q < qa || q > qb) continue; const a = a0 + (q - qa) * skew;
      if (cap) { const o = a < 0 ? -a : a > L ? a - L : 0; if (o * o + q * q > cap * cap) continue; } else if (a < -0.35 || a > L + 0.05) continue; n += op(j * W + i, q, a, x, z); } }
    if (i0 < dx0) dx0 = i0; if (i1 > dx1) dx1 = i1; if (j0 < dz0) dz0 = j0; if (j1 > dz1) dz1 = j1; return n; };
  const b8 = v => v < 0 ? 0 : v > 255 ? 255 : v, setH = (k, h) => { cur.d[k] = b8(128 + h / HS * 127.5); };
  const count = (id, x, z, kind, bit) => { if (cur.done[id] & bit) return; cur.done[id] |= bit; cur.n[kind]++; if (x > FIELD.x0 && x < FIELD.x1 && z > FIELD.z0 && z < FIELD.z1) cur.inN[kind]++; };
  let dep = D0, dist = 0, amt = 1;   // 目前這一筆的耕深、累積距離、草屑量
  const OP = {
    cut: (id, q, a, x, z) => { const k = id * 4, n = ns(x, z, 0.02, 2); setH(k, -dep + n * 0.14); cur.d[k + 1] = 255; cur.d[k + 2] = 30 + n * 45; cur.d[k + 3] = 0; count(id, x, z, 'plow', 1); return 1; },
    // 翻過來的土垡：左邊（靠開溝）低，60% 處是稜，右邊靠在前一條上
    lay: (id, q, a, x, z) => { const k = id * 4, r = q / WC + 0.5, n = ns(x, z, 0.012, 2), n2 = ns(x, z, 0.03, 2), f = dep / D0, up = r < 0.6 ? sm(-0.12, 0.6, r) : 1 - 0.62 * sm(0.6, 1.1, r); let h = -0.75 * f + up * 1.72 * f + (n - 0.5) * 0.42 * f + (n2 - 0.5) * 0.22; h -= 0.34 * f * sm(0.7, 0.96, Math.sin((a + dist) * 1.7 + n * 5));
      if (r > 0.82 || r < 0.02) { const old = (cur.d[k] - 128) / 127.5 * HS; if (old > h) return 0; } setH(k, h); cur.d[k + 1] = 255; cur.d[k + 2] = r < 0.2 && n2 > 0.66 ? 246 : b8(26 + (h / f + 0.7) * 82 + n2 * 30); cur.d[k + 3] = 0; return 1; },
    till: (id, q, a, x, z) => { const k = id * 4, n = ns(x, z, 0.03, 2), n2 = ns(x, z, 0.021, 3), e = sm(0.8, 0.1, HW - Math.abs(q)); setH(k, 0.1 + (n - 0.5) * 0.34 + (n2 - 0.5) * 0.22 + e * 0.3); cur.d[k + 1] = 255; cur.d[k + 2] = b8(88 + n * 62 + n2 * 22); cur.d[k + 3] = 0; count(id, x, z, 'tiller', 2); return 1; },
    mow: (id, q, a, x, z) => { const k = id * 4; if (cur.d[k + 3] < 90) return 0; cur.d[k + 3] = 52; count(id, x, z, 'mower', 4); return 1; },
    press: (id, q, a, x, z) => { const k = id * 4; if (cur.d[k + 3] > 150) cur.d[k + 3] = 140; return 1; },
    litter: (id, q, a, x, z) => { const k = id * 4, n = ns(x, z, 0.009, 2) * 0.55 + ns(x, z, 0.03, 2) * 0.45; if (cur.d[k + 1] < 60 && n + amt * 0.3 - Math.abs(q) / HW * 0.42 > 0.5) cur.d[k + 2] = 215; return 1; },
    // 輪胎：壓平翻鬆的土並印上胎紋；草與殘株只是壓倒
    wheel: (id, q, a, x, z) => { const k = id * 4, g = cur.d[k + 1] / 255, s = a + dist; if (cur.d[k + 3] > 150) cur.d[k + 3] = 140; const h = (cur.d[k] - 128) / 127.5 * HS;
      if (g > 0.3) { const lug = Math.sin((s + Math.abs(q) * 0.9) * 2.9) > 0.1 ? 0 : -0.16; setH(k, h * 0.3 - 0.2 * g + lug * g); cur.d[k + 2] = b8(74 + (lug ? -26 : 14)); } else { setH(k, Math.min(h, -0.05)); if (cur.d[k + 1] < 40) cur.d[k + 1] = 40; } return 1; } };
  let HW = 5;
  const flush = () => { if (dx1 < 0) return; upBox.min.set(dx0, dz0); upBox.max.set(dx1 + 1, dz1 + 1); upPos.set(dx0, dz0); renderer.copyTextureToTexture(up, tex, upBox, upPos); dx0 = dz0 = 1e9; dx1 = dz1 = -1; };

  F.set = type => { root.visible = !!type; F.type = type; for (const s of slices) s.visible = false; if (!type) return; cur = SD[type] ||= fresh(type); C.uSoil.value = type === 'soil' ? 1 : 0;
    tex.image.data = up.image.data = cur.d; tex.needsUpdate = true; if (!initTex) { initTex = true; renderer.initTexture(tex); } dx0 = dz0 = 1e9; dx1 = dz1 = -1; for (const P of [clod, chip]) { P.t.fill(0); P.me.instanceMatrix.array.fill(0); P.me.instanceMatrix.needsUpdate = true; } DU.t.fill(0); clearPaths(); };
  F.renew = () => { if (!F.type) return; const t = F.type; delete SD[t]; F.set(t); };
  const STAT = { area: 0, pct: 0 };   // 重用同一個物件
  F.stat = kind => { if (!cur || !kind) return null; STAT.area = cur.n[kind] * TX * TX * UNIT * UNIT; STAT.pct = cur.inN[kind] * TX * TX / ((FIELD.x1 - FIELD.x0) * (FIELD.z1 - FIELD.z0)) * 100; return STAT; };

  // ---- 各接觸點的路徑（世界座標）：走滿 0.5 單位才蓋一筆，低幀率也不會漏 ----
  const PT = {}, pt = k => PT[k] ||= { x: 0, z: 0, on: false, d: 0 }, clearPaths = () => { for (const k in PT) PT[k].on = false; }, _w = new THREE.Vector3();
  const trace = (key, m, lx, lz, active, op, qa, qb, skew, cap) => { const p = pt(key); _w.set(lx, G, lz).applyMatrix4(m); if (!active) { p.on = false; return -1; } if (!p.on) { p.x = _w.x; p.z = _w.z; p.on = true; return -1; }
    const L = Math.hypot(_w.x - p.x, _w.z - p.z); if (L < 0.5) return -1; if (L > 14) { p.x = _w.x; p.z = _w.z; return -1; } dist = p.d; const n = strip(op, p.x, p.z, _w.x, _w.z, qa, qb, skew, cap); p.d += L; p.x = _w.x; p.z = _w.z; return n; };
  const KC = ['c0', 'c1', 'c2'], KY = ['y0', 'y1', 'y2'];
  const st = { crumb: 0, grow: 0, tail: 0, wasIn: false, flow: 0, emit: 0, cutN: 0 }; const tw = new THREE.Matrix4(), _c = new THREE.Vector3(), _s = new THREE.Vector3();

  // c：{ veh, dv（v m/s、psi）, tool, kind, on（已掛好）, rise（離作業位置的高度）, pto, wheelR, wheelF:[x, z] 半輪距 }
  F.step = (dt, c) => { const v = c.v, u = v / UNIT, vm = c.veh.matrixWorld, cs = Math.cos(c.psi), sn = Math.sin(c.psi), fx = cs, fz = -sn, rx = sn, rz = cs;   // fx,fz：車頭方向；rx,rz：右側
    F.bump = Math.max(0, F.bump - dt); if (LOD.now !== LOD.want) thin(dt); C.uT.value += dt; const moving = Math.abs(v) > 0.03, T = c.tool;
    for (let s = -1; s < 2; s += 2) { trace(s < 0 ? 'fl' : 'fr', vm, c.wheelF[0], s * c.wheelF[1], moving, OP.wheel, -0.75, 0.75); trace(s < 0 ? 'rl' : 'rr', vm, c.wheelR[0], s * c.wheelR[1], moving, OP.wheel, -1.25, 1.25); }
    C.uDeck.value.z = 0; const fwd = moving && v > 0.03;
    if (T) { tw.multiplyMatrices(vm, T.g.matrix); const w = T.width;
      if (c.kind === 'plow') { dep = Math.min(D0, D0 - c.rise); const inn = c.on && c.rise < REACH.plow && F.type === 'soil', lay = inn && fwd && st.grow > SL - 0.6, cuts = T.cuts || [];
        for (let k = 0; k < cuts.length; k++) { trace(KC[k], tw, cuts[k].x, cuts[k].z, inn && fwd, OP.cut, -WC / 2, WC / 2, 1.28); trace(KY[k], tw, cuts[k].x + SLICE.xe + 0.9, cuts[k].z + 0.9 * WC, lay, OP.lay, -WC * 0.6, WC * 0.62); }
        if (inn && fwd) { if (!st.wasIn) { st.grow = 0; st.tail = 0; } st.wasIn = true; st.grow = Math.min(SL, st.grow + u * dt); C.uFlow.value += u * dt; st.emit += u * dt; }
        else if (st.wasIn && !inn) { // 抬犁：犁壁上剩下的土落回溝邊，收成一段漸低的土壟
          if (st.grow > SL - 0.6) { const d1 = dep; for (let k = 0; k < cuts.length; k++) { _w.set(cuts[k].x + SLICE.xe + 0.9, G, cuts[k].z + 0.9 * WC).applyMatrix4(tw); for (let i = 0; i < 6; i++) { dep = D0 * (0.92 - i * 0.14); dist = 0; strip(OP.lay, _w.x + fx * i * 1.1, _w.z + fz * i * 1.1, _w.x + fx * (i + 1) * 1.1, _w.z + fz * (i + 1) * 1.1, -WC * 0.6, WC * 0.62); } for (let i = 0; i < 5; i++) emit(clod, _w.x + fx * R() * 6, G + 1.6 + R(), _w.z + fz * R() * 6, rx * 2 * R(), 0, rz * 2 * R(), 0.7 + R() * 0.8, 0.40, 0.27, 0.17); } dep = d1; }
          st.wasIn = false; st.drop = 1; }
        if (!inn && st.grow > 0) { st.tail += Math.max(9, u) * dt; if (st.tail > SL) { st.grow = st.tail = 0; } }
        C.uGrow.value.set(st.tail, st.grow); const vis = st.grow > 0.05; for (let k = 0; k < slices.length; k++) { const s = slices[k], on = vis && k < cuts.length; s.visible = on; if (on) { if (s.parent !== T.g) T.g.add(s); s.position.set(cuts[k].x, cuts[k].y, cuts[k].z); } }
        if (inn && fwd) { st.crumb += u * dt; while (st.crumb > 0.55) { st.crumb -= 0.55; const k = R() * cuts.length | 0, f = R(); if (!cuts[k] || st.grow < SL) break;   // 土垡翻轉時從上緣掉下的碎土
            _w.set(cuts[k].x + SLICE.C0.x - 0.5 - f * 3.6, 0, cuts[k].z + WC * (0.35 + f * 0.75)).applyMatrix4(tw); emit(clod, _w.x, G + 1.9 - f * 0.9, _w.z, rx * (1 + R() * 2.5) + fx * u * 0.25, 0.6 + R() * 1.4, rz * (1 + R() * 2.5) + fz * u * 0.25, 0.14 + R() * R() * 0.5, 0.42, 0.29, 0.18); } }
        if (inn && fwd && st.emit > 3.2) { st.emit = 0; const k = R() * cuts.length | 0; if (cuts[k] && st.grow >= SL) { _w.set(cuts[k].x + SLICE.xe + 1.6, 0, cuts[k].z + WC * 0.8).applyMatrix4(tw); emit(clod, _w.x, G + 1.9, _w.z, rx * (2 + R() * 3) + fx * u * 0.2, 1.5 + R() * 2, rz * (2 + R() * 3) + fz * u * 0.2, 0.55 + R() * 0.8, 0.42, 0.29, 0.18); if (R() < 0.35) puffDust(_w.x, G + 1.2, _w.z, fx * u * 0.15, fz * u * 0.15); } } }
      else { for (const s of slices) s.visible = false; st.grow = 0; st.wasIn = false; }
      if (c.kind === 'tiller') { HW = w / 2; const low = c.on && c.rise < REACH.tiller, inn = low && c.pto && F.type === 'soil'; trace('t', tw, T.work.x, T.work.z, inn && fwd, OP.till, -HW, HW);
        if (inn) { st.emit += dt * c.pto * (moving ? 34 : 7); while (st.emit > 1) { st.emit--; // 旋耕刀往後上方甩土，打到後擋板後在板內落下（inn），再從擋板下緣滾出來；少數從側邊漏出
            const q = (R() - 0.5) * w * 0.94, side = R() < 0.14, box = !side && R() < 0.4; _w.set(T.work.x - (side ? 0.4 : box ? 0.9 : 2.2), 0, T.work.z + (side ? Math.sign(q) * w * 0.49 : q)).applyMatrix4(tw); const b = side ? 0.8 : box ? 0.6 + R() * 0.8 : 1.2 + R() * 2.4; emit(clod, _w.x, G + (box ? 0.5 + R() * 0.7 : 0.3 + R() * 0.3), _w.z, -fx * b + fx * u * 0.5 + (side ? rx * Math.sign(q) * 3 : 0), box || side ? 1 + R() * 2 : 0.6 + R() * 2.2, -fz * b + fz * u * 0.5 + (side ? rz * Math.sign(q) * 3 : 0), 0.28 + R() * 0.5, 0.44, 0.31, 0.20); }
          DU.acc += dt * (moving ? 4.5 : 0.8); if (DU.acc > 1) { DU.acc = 0; _w.set(T.work.x - 3.2, 0, T.work.z + (R() - 0.5) * w).applyMatrix4(tw); puffDust(_w.x, G + 0.8, _w.z, fx * u * 0.2, fz * u * 0.2); } } }
      if (c.kind === 'mower') { HW = w / 2; const low = c.on && c.rise < REACH.mower, spin = low && c.pto > 0.3; if (low) { _w.set(T.work.x, 0, T.work.z).applyMatrix4(tw); C.uDeck.value.set(_w.x, _w.z, HW + 0.2); }
        const n = trace('m', tw, T.work.x, T.work.z, low && moving, spin ? OP.mow : OP.press, -HW, HW, 0, HW); if (n >= 0) st.cutN = spin ? n * TX * TX / w / 0.5 : 0; else if (!moving || !spin) st.cutN = 0;   // cutN：這一段有多少是新割的（1 = 整個刀盤寬）
        st.flow += ((spin && fwd ? Math.min(1, st.cutN) : 0) - st.flow) * Math.min(1, dt * 4); amt = st.flow; trace('l', tw, T.work.x - HW - 0.44, T.work.z, spin && fwd && st.flow > 0.15, OP.litter, -HW, HW);
        if (st.flow > 0.1 && spin) { st.emit += dt * 55 * st.flow; while (st.emit > 1) { st.emit--; const q = (R() - 0.5) * w * 0.8; _w.set(T.work.x - 4.9 + (q / HW) ** 2 * 1.2, 0, T.work.z + q).applyMatrix4(tw); const b = 5 + R() * 7; emit(chip, _w.x, G + 0.7 + R() * 0.8, _w.z, -fx * b + rx * (q * 0.5 + R() - 0.5), 1.5 + R() * 3.5, -fz * b + rz * (q * 0.5 + R() - 0.5), 1 + R() * 0.7, 0.70, 0.80, 0.38); } } } }
    else { for (const s of slices) s.visible = false; st.grow = 0; }
    stepP(clod, dt, false); stepP(chip, dt, true); stepD(dt); flush();
    // 影子：車身與農具各一塊，畫在地面著色器裡，會貼著犁溝起伏
    _c.set(c.wheelF[0] * 0.5 + c.wheelR[0] * 0.5, 0, 0).applyMatrix4(vm); C.uSh.value[0].set(_c.x + 0.8, _c.z + 1.6, fx, fz); C.uShS.value[0].set(12, 7.2, 0.42); C.uPc.value[0].set(_c.x, _c.z, fx, fz); C.uPs.value[0].set(10.5, 6.6, 1.1);
    if (T && T.bb) { T.bb.getCenter(_c).applyMatrix4(tw); T.bb.getSize(_s); C.uPc.value[1].set(_c.x, _c.z, fx, fz); C.uPs.value[1].set(_s.x * 0.5, _s.z * 0.5, Math.max(0.3, (c.kind === 'mower' ? 0.55 : 0.4) + c.rise)); C.uSh.value[1].set(_c.x + 0.4, _c.z + 0.9, fx, fz); C.uShS.value[1].set(_s.x * 0.45, _s.z * 0.45, 0.34 - 0.05 * Math.min(3, Math.max(0, c.rise))); } else { C.uShS.value[1].z = 0; C.uPs.value[1].z = 99; }
    _c.set(c.wheelF[0] + 3, 0, 0).applyMatrix4(vm); C.uLamp.value.set(_c.x, _c.z, fx, fz); };

  F.quality = (q, now) => { LOD.want = q.grass; if (now) LOD.now = q.grass; for (const h of LOD.hulls) h.visible = q.hull; LOD.near.setIndex(LOD.idx[q.mesh]); thin(0); };
  const thin = dt => { const d = LOD.want - LOD.now; LOD.now += Math.abs(d) < dt * 0.35 ? d : Math.sign(d) * dt * 0.35; LOD.grass.instanceCount = Math.round(LOD.n * LOD.now); C.uBw.value = 1 + (1 - LOD.now) * 0.55; };   // 草慢慢變疏、葉片略加寬，看不出跳動
  // 圍籬：車頭或農具尾端碰到就停住；只擋「更往外」的移動，所以可以倒車或轉向離開。回傳 true = 擋住
  const over = (x, z) => Math.max(0, BOUND.x0 - x, x - BOUND.x1, BOUND.z0 - z, z - BOUND.z1);
  F.out = (x, z, psi, front, rear) => { const a = Math.cos(psi), b = -Math.sin(psi); let m = 0; for (let s = -7; s < 8; s += 14) { m += over(x + a * front - b * s, z + b * front + a * s); m += over(x - a * rear - b * s, z - b * rear + a * s); } return m; };
  // 畫面更新：鏡頭、近處網格與草叢的中心（對齊網格，不會游動）
  let darkNow = null; F.view = (cam, target, dark, w, h) => { if (!!dark !== darkNow) paintSky(darkNow = !!dark); sky.position.copy(cam); C.uEye.value.copy(cam); C.uRes.value.set(w, h);
    const dx = cam.x - target.x, dz = cam.z - target.z, L = Math.hypot(dx, dz) || 1, k = Math.min(L * 0.3, PS * 0.2) / L; C.uC.value.set(Math.round((target.x + dx * k) / PC) * PC, Math.round((target.z + dz * k) / PC) * PC); C.uG.value.set(target.x - dx / L * GS * GA, target.z - dz / L * GS * GA); };
  // 車輪下的平均高度：車身跟著地面微微起伏
  F.under = (x, z, r) => (F.height(x, z) + F.height(x + r, z) + F.height(x - r, z) + F.height(x, z + r) + F.height(x, z - r)) / 5;
  paintSky(false); darkNow = false;
  return F;
}
