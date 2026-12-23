// 原理圖鑑｜無人機 6 分電板與電源模組
// 同一塊板子（Holybro PM06 V2 · 35 × 35 mm，比例 1 單位 = 10 mm），換步驟只移動鏡頭、開關圖層：
//   電池線 → 分流電阻 → 中央正極銅面 → 四角 ESC 焊盤；負極走外圈銅環回到電池。
//   板上另有電壓分壓器、電流放大器、5 V 降壓轉換器（BEC）與接往飛控的 6-pin 線。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1360';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1360';

const $ = id => document.getElementById(id);
const canvas = $('pmcanvas'), stage = canvas.parentElement, info = $('pminfo');
const active = () => document.body.dataset.view === 'pm';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

// ---------- 規格 ----------
// PM06 V2（PX4 文件）：PCB 連續 120 A、UBEC 5.1–5.3 V／3 A、V_DIV 18.182、A_PER_V 36.364、35 × 35 × 5 mm、24 g。
const PMS = { Imax: 120, Vout: 5.2, Ibec: 3, VDIV: 18.182, APV: 36.364 };
const PB = Object.assign({ cells: 6, mah: 3300 }, (window.PARTS && window.PARTS.battery) || {});
const RCELL = PB.Rcell || 0.006;                                   // 單芯直流內阻（與第 5 節電池相同，估計值）
const ADC = { bits: 12, vref: 3.3 };                   // 飛控 ADC（示意）
const DIV = { R1: 17.2, R2: 1.0 };                     // kΩ；比值 18.2，符合 V_DIV（電阻值為示意）
const SH = { R: 0.5e-3, G: 55 };                       // 分流電阻 0.5 mΩ × 增益 55 = 27.5 mV/A → 36.36 A/V（拆分為估計值）
const BUCK = { f: 500e3, L: 4.7e-6, eta: 0.9 };        // 開關頻率、電感、效率（估計值）
const RHO = 1.68e-8;                                   // 銅電阻率（Ω·m，20 °C）
const NMC = [3.00, 3.45, 3.55, 3.61, 3.65, 3.69, 3.75, 3.83, 3.92, 4.03, 4.20]; // 與第 5 節電池相同（估計值）
const ocv = s => { const x = Math.max(0, Math.min(1, s)) * 10, i = Math.min(9, Math.floor(x)); return NMC[i] + (NMC[i + 1] - NMC[i]) * (x - i); };
const ps = { step: 0, I: 25, oz: 2, w: 15, lay: 2, Vc: 3.9, Is: 25, Ib: 1.5, Rint: 0, Ve: 3.0, ctx: null };
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
function packI() {   // 讀無人機頁的共用工作點
  const o = droneOps(); return o ? { Ih: o.hover.Ibat, If: o.full.Ibat, Itot: o.hover.Itot, Vt: o.hover.Vt, tMin: o.hover.tMin, Pav: o.hover.Pav } : { Ih: null, If: null };
}

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
evenLights(scene);   // 四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 14;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 1.0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `uniform float px; uniform vec2 res;
    void main() { vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 vn = normalize(normalMatrix * normal); vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
      clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip; }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});
const toon = (c, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap }, o));
function M(geom, color, outline = true) {
  const m = new THREE.Mesh(geom, typeof color === 'string' ? toon(color) : color);
  if (outline) m.add(new THREE.Mesh(geom, outlineMat));
  return m;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const COL = { mask: '#25313f', cuP: '#e0915a', cuN: '#b98a66', pad: '#e8b04a', red: '#e03131', blk: '#2b2f36', ic: '#2b2f36', res: '#3d4650', ind: '#59626e', cap: '#c9a227', gh: '#f1f3f5', cur: '#ffd43b' };

// ---------- 板子 ----------
const board = new THREE.Group(); scene.add(board);
const B = 3.5, TOP = 0.08, Y = TOP + 0.012;
board.add(M(box(B, 0.16, B), COL.mask));
const at = (m, x, y, z) => { m.position.set(x, y, z); board.add(m); return m; };
// 安裝孔 30.5 × 30.5 mm
for (const sx of [-1, 1]) for (const sz of [-1, 1]) { at(M(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), '#cfd4da', false), sx * 1.525, TOP + 0.006, sz * 1.525);
  at(M(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), '#11161c', false), sx * 1.525, TOP + 0.01, sz * 1.525); }
// 正極：中央銅面＋往四角的舌片；負極：外圈銅環（底邊在輸入處斷開，讓正極通過）
const matP = toon(COL.cuP), matN = toon(COL.cuN);
const cuP = [], cuN = [];
const cu = (mat, arr, w, d, x, z, ry = 0) => { const m = new THREE.Mesh(box(w, 0.02, d), mat); m.position.set(x, TOP + 0.004, z); m.rotation.y = ry; board.add(m); arr.push(m); return m; };
cu(matP, cuP, 1.5, 1.5, 0, 0);
const DG = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const d1 = v => v / Math.SQRT2;
const padPos = DG.map(([sx, sz]) => { const dx = d1(sx), dz = d1(sz), px = -dz, pz = dx, r = 1.32, o = 0.17;
  return { dir: [dx, dz], P: [dx * r + px * o, dz * r + pz * o], N: [dx * r - px * o, dz * r - pz * o], sx, sz }; });
padPos.forEach(p => { const ry = Math.atan2(p.dir[0], p.dir[1]);
  // 正極舌片：中央銅面角落 → 正極焊盤
  const c0 = [p.sx * 0.62, p.sz * 0.62], len = Math.hypot(p.P[0] - c0[0], p.P[1] - c0[1]), ang = Math.atan2(p.P[0] - c0[0], p.P[1] - c0[1]);
  cu(matP, cuP, 0.24, len, (c0[0] + p.P[0]) / 2, (c0[1] + p.P[1]) / 2, ang);
  // 負極舌片：負極焊盤 → 外環
  const e = [p.N[0] + p.dir[0] * 0.34, p.N[1] + p.dir[1] * 0.34];
  cu(matN, cuN, 0.24, 0.42, (p.N[0] + e[0]) / 2, (p.N[1] + e[1]) / 2, ry);
  for (const [k, c] of [['P', COL.pad], ['N', COL.pad]]) { const m = M(box(0.26, 0.03, 0.34), c, false); m.position.set(p[k][0], TOP + 0.016, p[k][1]); m.rotation.y = ry; board.add(m); }
});
// 外環（寬 0.22，內緣 1.38）
const RI = 1.38, RW = 0.22, RM = RI + RW / 2;
cu(matN, cuN, 2 * RM + RW, RW, 0, -RM); cu(matN, cuN, RW, 2 * RM + RW, -RM, 0); cu(matN, cuN, RW, 2 * RM + RW, RM, 0);
const RO = RM + RW / 2;
cu(matN, cuN, RO - 0.55, RW, (-RO - 0.55) / 2, RM);      // 底邊左段（B+ 從缺口進入）
cu(matN, cuN, RO + 0.05, RW, (RO - 0.05) / 2, RM);       // 底邊右段（接 B−）
// 電池輸入：B+ 焊盤（經分流電阻接中央銅面）、B− 焊盤（在外環上）
const BP = [-0.3, 1.5], BN = [0.3, 1.5];
cu(matP, cuP, 0.3, 0.3, BP[0], 1.2);   // 分流電阻下方焊盤
at(M(box(0.32, 0.03, 0.3), COL.pad, false), BP[0], TOP + 0.016, BP[1]);
at(M(box(0.32, 0.03, 0.3), COL.pad, false), BN[0], TOP + 0.016, BN[1]);
// 分流電阻（合金片，兩端鍍錫）
const shunt = new THREE.Group(); shunt.position.set(BP[0], Y, 1.0); board.add(shunt);
shunt.add(M(box(0.2, 0.07, 0.26), '#8a7f6e')); for (const z of [-0.17, 0.17]) { const t = M(box(0.22, 0.05, 0.08), '#cfd4da'); t.position.set(0, -0.005, z); shunt.add(t); }
cu(matP, cuP, 0.24, 0.12, BP[0], 0.8);
// 電流放大器（電流感測 IC）與 Kelvin 走線
const amp = at(M(box(0.16, 0.05, 0.12), COL.ic), 0.25, Y + 0.015, 1.0);
for (const z of [0.88, 1.12]) at(M(box(0.5, 0.006, 0.015), '#c9a227', false), -0.02, TOP + 0.016, z);
// 電壓分壓器 R1、R2（0603 電阻）
const rDiv = [at(M(box(0.07, 0.04, 0.13), COL.res), 0.62, Y + 0.01, 0.95), at(M(box(0.07, 0.04, 0.13), COL.res), 0.62, Y + 0.01, 1.15)];
// 降壓轉換器（左側）：IC、電感、輸入輸出電容
const bec = new THREE.Group(); bec.position.set(-1.0, Y, 0); board.add(bec);
const becIC = M(box(0.16, 0.05, 0.16), COL.ic); becIC.position.set(0.02, 0.015, -0.42); bec.add(becIC);
const ind = M(box(0.34, 0.2, 0.34), COL.ind); ind.position.set(0, 0.09, 0.02); bec.add(ind);
const indTop = M(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 20), '#868e96', false); indTop.position.set(0, 0.195, 0.02); bec.add(indTop);
const cIn = M(box(0.1, 0.07, 0.16), '#b08d57'); cIn.position.set(0.02, 0.025, -0.7); bec.add(cIn);
const cOut = [0.4, 0.58].map(z => { const c = M(box(0.1, 0.07, 0.16), '#b08d57'); c.position.set(0.02, 0.025, z); bec.add(c); return c; });
// 上緣：大電容（吸收電變開關突波）
for (const x of [-0.25, 0.25]) { const c = M(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 20), '#212529'); c.position.set(x, Y + 0.14, -1.0); board.add(c);
  const t = M(new THREE.CylinderGeometry(0.1, 0.1, 0.005, 20), '#adb5bd', false); t.position.set(x, Y + 0.283, -1.0); board.add(t); }
// 6-pin GH 接頭與線（往飛控 POWER1）
const gh = at(M(box(0.22, 0.12, 0.6), '#dee2e6'), 1.05, Y + 0.05, 0);
const ghCurve = new THREE.CatmullRomCurve3([[1.16, Y + 0.06, 0], [1.6, Y + 0.08, 0], [2.3, Y + 0.12, 0.1], [3.1, Y + 0.1, 0.0]].map(p => new THREE.Vector3(...p)));
for (let k = 0; k < 6; k++) { const off = (k - 2.5) * 0.04, c = new THREE.CatmullRomCurve3(ghCurve.points.map(p => p.clone().add(new THREE.Vector3(0, 0, off))));
  board.add(M(new THREE.TubeGeometry(c, 30, 0.014, 6), ['#e03131', '#2b2f36', '#2b2f36', '#495057', '#495057', '#2b2f36'][k], false)); }
const fcPlug = at(M(box(0.12, 0.1, 0.3), COL.gh), 3.15, Y + 0.1, 0);
// 線材：電池線（12 AWG）與四組電變線
const wire = (pts, col, r = 0.05) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); board.add(M(new THREE.TubeGeometry(c, 30, r, 10), col)); return c; };
const W_BP = wire([[BP[0], Y + 0.04, BP[1]], [BP[0], Y + 0.1, 2.0], [BP[0] - 0.05, Y + 0.12, 3.1]], COL.red);
const W_BN = wire([[BN[0], Y + 0.04, BN[1]], [BN[0], Y + 0.1, 2.0], [BN[0] + 0.05, Y + 0.12, 3.1]], COL.blk);
const xt60 = at(M(box(0.75, 0.32, 0.4), '#f6c445'), 0, Y + 0.12, 3.3);
const W_E = padPos.map(p => ['P', 'N'].map(k => { const [x, z] = p[k], [dx, dz] = p.dir;
  return wire([[x, Y + 0.03, z], [x + dx * 0.4, Y + 0.12, z + dz * 0.4], [x + dx * 1.3, Y + 0.18, z + dz * 1.3]], k === 'P' ? COL.red : COL.blk, 0.035); }));
const escBoxes = padPos.map(p => { const [dx, dz] = p.dir, m = M(box(0.4, 0.12, 0.7), '#3b5bdb'); m.position.set(p.P[0] * 0.5 + p.N[0] * 0.5 + dx * 1.6, Y + 0.18, p.P[1] * 0.5 + p.N[1] * 0.5 + dz * 1.6); m.rotation.y = Math.atan2(dx, dz); board.add(m); return m; });

// ---------- 電流粒子 ----------
// 每顆電變一條迴路：電池+ → 分流 → 中央 → 正極焊盤 → 電變 → 負極焊盤 → 外環 → 電池−
const LOOPS = padPos.map((p, k) => { const [dx, dz] = p.dir, E = [p.P[0] * 0.5 + p.N[0] * 0.5 + dx * 1.6, p.P[1] * 0.5 + p.N[1] * 0.5 + dz * 1.6];
  // 負極回流：沿外環走到 B−；左下角因 B+ 缺口不通，左側迴路繞上緣
  const C = (x, z) => [x * RM, z * RM];
  const ret = p.sx > 0 ? (p.sz > 0 ? [C(1, 1)] : [C(1, -1), C(1, 1)]) : (p.sz > 0 ? [C(-1, 1), C(-1, -1), C(1, -1), C(1, 1)] : [C(-1, -1), C(1, -1), C(1, 1)]);
  ret.push([BN[0] + 0.2, RM]);
  const y = Y + 0.03, pts = [[BP[0], 3.0], [BP[0], BP[1]], [BP[0], 1.0], [BP[0], 0.7], [0, 0], [p.sx * 0.62, p.sz * 0.62], p.P, [p.P[0] + dx * 1.2, p.P[1] + dz * 1.2], E,
    [p.N[0] + dx * 1.2, p.N[1] + dz * 1.2], p.N, [p.N[0] + dx * 0.3, p.N[1] + dz * 0.3], ...ret, [BN[0], BN[1]], [BN[0], 3.0]];
  return new THREE.CatmullRomCurve3(pts.map(([x, z], i) => new THREE.Vector3(x, y + ((i >= 7 && i <= 9) ? 0.15 : 0), z)), false, 'catmullrom', 0.02); });
const dotGeo = new THREE.SphereGeometry(0.04, 10, 8), dotMat = new THREE.MeshBasicMaterial({ color: COL.cur });
const DOTS = [];
LOOPS.forEach((c, k) => { for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(dotGeo, dotMat); board.add(m); DOTS.push({ m, c, u: i / 16 }); } });

// ---------- HTML 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
function drawLabels(L) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || tween) { el.style.display = 'none'; return; }
    v.set(...it[1]).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = ''; if (el.innerHTML !== it[0]) el.innerHTML = it[0]; el.className = 'slab ' + (it[2] || ''); el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 說明欄共用 ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
const T = (id, txt, tip) => `<span class="term" data-term="#${id}" title="${tip || '到可調整處'}">${txt}</span>`;
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = o.R || 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  const Y2 = o.y2 ? (y => h - B - (y - o.y2[0]) / (o.y2[1] - o.y2[0]) * (h - B - 8)) : null;
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  if (Y2) { g.textAlign = 'left'; o.y2.forEach(v => g.fillText(o.fy2 ? o.fy2(v) : v, w - Rr + 3, Y2(v) + 3)); }
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    const YY = s.ax2 ? Y2 : Y;
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), YY(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    if (s.label) { g.fillStyle = s.c; g.font = '600 10px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(s.label[2], X(s.label[0]) + 4, YY(s.label[1]) - 4); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), YY(y)) : g.moveTo(X(x), YY(y))); g.stroke(); g.setLineDash([]);
  }
}
function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term), box_ = () => tgt && (tgt.closest('.ctl, .viz-row') || tgt);
    t.addEventListener('mouseenter', () => box_() && box_().classList.add('hl')); t.addEventListener('mouseleave', () => box_() && box_().classList.remove('hl'));
    t.addEventListener('click', () => { if (!tgt) return; tgt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const c = box_(); c.classList.add('hl'); clearTimeout(c._hl); c._hl = setTimeout(() => c.classList.remove('hl'), 3000); });
  });
}

// ---------- 電路圖（說明欄小圖） ----------
// ADC 腳電壓長條（0 → 3.3 V），超過量程標紅
function adcBar(g, x, y, hh, va, muted, ink, note, nx, ny) {
  const f = Math.max(0, Math.min(1, va / ADC.vref));
  g.save(); g.strokeStyle = muted; g.lineWidth = 1; g.strokeRect(x - 5, y, 10, hh);
  g.fillStyle = f >= 1 ? '#c92a2a' : '#d9480f'; g.fillRect(x - 5, y + hh * (1 - f), 10, hh * f);
  g.fillStyle = ink; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
  g.fillText(va.toFixed(2) + ' V', x - 9, y + hh * (1 - f)); g.fillStyle = muted; g.fillText(ADC.vref + ' V', x - 9, y + 4);
  if (note) { g.textAlign = 'left'; g.fillStyle = ink; g.fillText(note, nx, ny); }
  g.restore();
}
function schem(cv, kind, val) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted } = c;
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.6; g.font = '11px IBM Plex Mono, monospace'; g.textBaseline = 'middle';
  const L = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  const R = (x, y, vert, lab) => { g.save(); g.fillStyle = '#fff3bf'; g.lineWidth = 1.4; if (vert) { g.fillRect(x - 7, y - 16, 14, 32); g.strokeRect(x - 7, y - 16, 14, 32); } else { g.fillRect(x - 18, y - 7, 36, 14); g.strokeRect(x - 18, y - 7, 36, 14); } g.restore(); g.fillStyle = ink; g.textAlign = 'left'; g.fillText(lab, x + (vert ? 12 : -18), y + (vert ? 0 : -16)); };
  const gnd = (x, y) => { L([[x, y], [x, y + 6]]); L([[x - 9, y + 6], [x + 9, y + 6]]); L([[x - 5, y + 10], [x + 5, y + 10]]); L([[x - 2, y + 14], [x + 2, y + 14]]); };
  const dot = (x, y) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); };
  if (kind === 'div') {
    const x = w * 0.32, y0 = 16, ym = h * 0.52, y1 = h - 22;
    g.textAlign = 'left'; g.fillText('V_bat', x + 8, y0 + 2); L([[x, y0], [x, ym - 34]]); R(x, ym - 18, true, 'R1'); L([[x, ym - 2], [x, ym + 2]]);
    R(x, ym + 18, true, 'R2'); L([[x, ym + 34], [x, y1]]); gnd(x, y1); dot(x, ym);
    const ax = w * 0.68; L([[x, ym], [ax - 26, ym]]);
    g.strokeRect(ax - 26, ym - 18, 56, 36); g.textAlign = 'center'; g.fillText('ADC', ax + 2, ym - 4); g.fillStyle = muted; g.fillText(ADC.bits + ' bit', ax + 2, ym + 9);
    g.fillStyle = '#d9480f'; g.textAlign = 'left'; g.fillText('V_adc', x + 26, ym - 10);
    if (val) adcBar(g, w * 0.9, 14, h - 36, val.va, muted, ink, `${val.vb.toFixed(1)} V`, x + 48, y0 + 2);   // 12/11：ADC 腳電壓即時長條，調單芯電壓看得到變化
  } else if (kind === 'shunt') {
    const y = h * 0.3, x0 = 18, x1 = w - 18, xs = w * 0.3;
    g.textAlign = 'left'; g.fillText('B+', x0, y - 14); L([[x0, y], [xs - 18, y]]); R(xs, y, false, 'R_s'); L([[xs + 18, y], [x1, y]]); g.textAlign = 'right'; g.fillText('→ 電變', x1, y - 14);
    g.fillStyle = '#d9480f'; g.textAlign = 'left'; g.fillText('I', x0 + 30, y + 14); g.fillStyle = ink;
    const ax = w * 0.52, ay = h * 0.68; L([[xs - 22, y], [xs - 22, ay - 9], [ax - 20, ay - 9]]); L([[xs + 22, y], [xs + 22, ay + 9], [ax - 20, ay + 9]]);
    g.beginPath(); g.moveTo(ax - 20, ay - 22); g.lineTo(ax - 20, ay + 22); g.lineTo(ax + 18, ay); g.closePath(); g.stroke();
    g.textAlign = 'center'; g.fillText('×G', ax - 6, ay); dot(xs - 22, y); dot(xs + 22, y);
    const bx = w * 0.82; L([[ax + 18, ay], [bx - 24, ay]]); g.strokeRect(bx - 24, ay - 15, 48, 30); g.fillText('ADC', bx, ay);
    if (val) adcBar(g, w - 10, 14, h * 0.3 - 12, val.va, muted, ink);
    g.fillStyle = '#d9480f'; g.fillText('V_out', (ax + bx) / 2 - 4, ay - 12);
  }
}

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>PX4 User Guide, “Holybro Micro Power Module (PM06)” 與 “Battery Estimation Tuning.”</li><li>IPC-2221B, <i>Generic Standard on Printed Board Design</i>（導體載流與溫升）。</li><li>R. W. Erickson, D. Maksimović, <i>Fundamentals of Power Electronics</i>, 3rd ed., Springer, 2020, Ch. 2.</li><li>Texas Instruments, “Current Sensing Techniques Using Different Amplifiers,” SBOA285.</li></ul>`;
const STEPS = [
  { t: '角色與架構', e: 'Role & Architecture', s: '架構', html: () => `
    <p>分電板（power distribution board, PDB）把電池的大電流分給四顆電子調速器（electronic speed controller, ESC）。本機使用的 PM06 V2 同時是電源模組（power module, PM）：板上還量測電池電壓與電流，並把電池電壓降成 5.2 V 供飛控使用。</p>
    <table class="steps"><tr><th>功能</th><th>板上元件</th><th>輸出</th></tr>
      <tr><td>配電</td><td>中央正極銅面、外圈負極銅環</td><td>電池電壓 → 四顆電變</td></tr>
      <tr><td>電壓量測</td><td>分壓電阻 R1、R2</td><td>類比電壓 → 飛控 ADC</td></tr>
      <tr><td>電流量測</td><td>分流電阻＋電流放大器</td><td>類比電壓 → 飛控 ADC</td></tr>
      <tr><td>穩壓供電</td><td>降壓轉換器（BEC）</td><td>5.2 V、最大 3 A → 飛控</td></tr></table>
    ${fx('I<sub>bat</sub> = Σ I<sub>ESC,k</sub> + I<sub>BEC,in</sub>', 'c-sum')}
    ${gloss([['I<sub>bat</sub>', '電池電流（battery current，A）：流進分電板的總電流。'], ['I<sub>ESC,k</sub>', '第 k 顆電變的直流輸入電流（A）。'], ['BEC', '電池消除電路（battery eliminator circuit）：由主電池降壓供電給電子設備，不必另裝電池。']])}
    ${res([['r-ih', '懸停總電流', '四顆電變 + BEC（電變部分與第 5 節電池相同）'], ['r-iesc', '每顆電變（電池側）', '四顆電功率 ÷ 端電壓 ÷ 4'], ['r-pin', '懸停輸入功率', 'V<sub>端</sub> × I（懸停端電壓）'], ['r-if', '滿油門電流', '已計入電池壓降；是否超過板子 120 A 額定']])}
    <ul class="simple small"><li>黃色粒子為電流方向（慣用電流，由正極出發），粒子越密表示電流越大。</li><li>電流數值讀取無人機頁的槳、馬達設定。</li></ul>` },
  { t: '銅箔配電與發熱', e: 'Copper Distribution & Heating', s: '銅箔', heat: true, html: () => `
    <p>大電流經過的是電路板上的銅箔。銅箔很薄，電阻雖小，電流平方乘上去仍會發熱；板子靠加厚銅箔、加寬銅面與多層並聯來降低電阻與溫升。</p>
    ${ctl('p-I', '電流', 0, 150, 1)}
    <div class="ctl"><label>銅厚（1 oz ≈ 35 µm）</label>${seg('p-oz', [[1, '1 oz'], [2, '2 oz'], [3, '3 oz'], [4, '4 oz']], ps.oz)}</div>
    <div class="ctl"><label>並聯層數</label>${seg('p-lay', [[1, '1'], [2, '2'], [4, '4']], ps.lay)}</div>
    ${ctl('p-w', '銅面寬度', 5, 35, 1)}
    ${fx(`R = ρ · L ÷ (${T('p-w', 'w')} · t · ${T('p-lay', 'n')})，P = ${T('p-I', 'I')}² · R`, 'c-cu')}
    ${fx('ΔT = [ I<sub>層</sub> ÷ (k · A<sup>0.725</sup>) ]<sup>1/0.44</sup>', 'c-dt')}
    ${gloss([['ρ', `銅電阻率（resistivity，Ω·m）：${RHO} Ω·m（20 °C）。`], ['L', '電流路徑長度（m）：本板取 20 mm。'], ['t', '銅厚（thickness，m）：1 oz/ft² ≈ 35 µm。'], ['n', '並聯的銅層數（無因次）。'], ['k', 'IPC-2221 外層係數 0.048（A 以 mil² 計）。'], ['ΔT', '溫升（temperature rise，°C）：相對環境溫度。']])}
    ${res([['r-rcu', '銅箔電阻', 'ρL ÷ (w·t·n)'], ['r-pcu', '銅箔損耗', 'I² · R'], ['r-dt', '溫升（估計值）', 'IPC-2221 經驗式，每層分到 I ÷ n'], ['r-j', '電流密度', 'I ÷ (w·t·n)']])}
    <ul class="simple small"><li>板上的銅面顏色隨溫升由銅色轉紅。</li><li class="adv-only">IPC-2221 經驗式的實驗範圍只到 35 A、400 mil 寬，超出範圍為外插，僅供比較設計（估計值）；實際溫升還受散熱、氣流與相鄰元件影響。</li><li>本板的實際銅厚與層數未公開，滑桿為示意。</li><li class="adv-only">線材與接頭也有電阻：12 AWG 矽膠線約 5.2 mΩ/m，XT60 接頭約 0.5 mΩ（估計值）。</li></ul>` },
  { t: '電壓量測：分壓器', e: 'Voltage Sensing — Divider', s: '電壓', html: () => `
    <p>飛控的類比數位轉換器（analog-to-digital converter, ADC）只能量 0–3.3 V，電池卻有 25 V。分壓器（voltage divider）用兩顆串聯電阻按比例把電壓縮小，飛控再乘回比例得到電池電壓。</p>
    <canvas id="cv-div" class="anim" style="height:150px" aria-label="分壓器電路"></canvas>
    ${ctl('p-Vc', '單芯電壓', 3.0, 4.2, 0.01)}
    ${fx(`V<sub>adc</sub> = V<sub>bat</sub> · R2 ÷ (R1 + R2)`, 'c-vadc')}
    ${fx('N = round(V<sub>adc</sub> ÷ V<sub>ref</sub> · 2<sup>b</sup>)，V<sub>bat</sub> = N · V<sub>ref</sub> ÷ 2<sup>b</sup> · V_DIV', 'c-code')}
    ${gloss([['R1／R2', `分壓電阻（kΩ）：示意值 ${DIV.R1} kΩ／${DIV.R2} kΩ，比值符合 PM06 的 V_DIV。`], ['V_DIV', `分壓比（voltage divider ratio，無因次）：PM06 為 ${PMS.VDIV}，PX4 參數 BAT1_V_DIV。`], ['V<sub>ref</sub>', 'ADC 參考電壓（V）：3.3 V。'], ['b', `ADC 位元數（bits）：此處以 ${ADC.bits} 位元示意。`], ['N', 'ADC 讀值（code，無因次）。']])}
    ${res([['r-vbat', '電池電壓', '6 × 單芯'], ['r-vadc', 'ADC 腳電壓', 'V<sub>bat</sub> ÷ V_DIV'], ['r-code', 'ADC 讀值', '取整數'], ['r-lsb', '解析度（電池端）', 'V<sub>ref</sub> ÷ 2<sup>b</sup> × V_DIV'], ['r-vmax', '可量測上限', 'V<sub>ref</sub> × V_DIV'], ['r-idiv', '分壓器耗電', 'V<sub>bat</sub> ÷ (R1 + R2)']])}
    <ul class="simple small"><li>電阻越大越省電，但 ADC 取樣時需要充電流，太大的電阻會使讀值偏低；實際設計還會在 ADC 腳並一顆小電容濾波。</li><li class="adv-only">可量測上限約 60 V，因此 PM06 標準版只支援到 10S（42 V）以內並保有餘裕。</li><li class="adv-only">電阻有 ±1% 公差，所以飛控需以三用電錶校正 BAT1_V_DIV。</li></ul>` },
  { t: '電流量測：分流電阻', e: 'Current Sensing — Shunt', s: '電流', html: () => `
    <p>分流電阻（shunt resistor）是一片阻值極小、精度很高的合金電阻，串在正極路徑上。電流流過時產生很小的壓降，由電流感測放大器放大後送到飛控 ADC。電阻越小，損耗越低，但訊號也越小，需要更高的放大倍率。</p>
    <canvas id="cv-sh" class="anim" style="height:150px" aria-label="分流電阻電路"></canvas>
    ${ctl('p-Is', '電流', 0, 150, 1)}
    ${fx(`V<sub>out</sub> = ${T('p-Is', 'I')} · R<sub>s</sub> · G，I = V<sub>out</sub> · A_PER_V`, 'c-vs')}
    ${fx('P<sub>shunt</sub> = I² · R<sub>s</sub>', 'c-psh')}
    ${gloss([['R<sub>s</sub>', `分流電阻（shunt resistance，Ω）：${SH.R * 1000} mΩ（估計值）。`], ['G', `放大倍率（gain，V/V）：${SH.G}（估計值；R<sub>s</sub> · G 由 A_PER_V 反推）。`], ['A_PER_V', `每伏特代表的電流（A/V）：PM06 為 ${PMS.APV}，PX4 參數 BAT1_A_PER_V。`]])}
    <canvas id="cv-shp" class="anim" style="height:140px" aria-label="輸出電壓與電流"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">V<sub>out</sub></span><span style="--c:#3b8fd6">分流電阻發熱</span><span class="dash" style="--c:#9aa6b4">ADC 上限 3.3 V</span></div>
    ${res([['r-vsh', '分流電阻壓降', 'I · R<sub>s</sub>'], ['r-vo', '放大後輸出', '× G'], ['r-imeas', '飛控讀到的電流', 'V<sub>out</sub> × A_PER_V'], ['r-psh', '分流電阻發熱', 'I² · R<sub>s</sub>'], ['r-isat', '量測上限', '3.3 V × A_PER_V']])}
    <ul class="simple small"><li class="adv-only">放大器用四線式（Kelvin）接法，只量電阻兩端的壓降，不含焊點與銅箔的電阻。</li><li>量測上限恰好約 120 A，與板子額定一致；超過時讀值會停在上限（飽和）。</li><li class="adv-only">另一種做法是霍爾效應（Hall effect）電流感測器：量導體周圍的磁場，不必串接電阻、損耗趨近於零，但溫漂與零點誤差較大。</li><li class="adv-only">小電流時誤差相對較大，因為放大器有偏移電壓（offset），PX4 另有 BAT1_V_OFFS_CURR 可補償。</li></ul>` },
  { t: '5 V 穩壓：降壓轉換器', e: 'BEC — Buck Converter', s: '穩壓', html: () => `
    <p>飛控與感測器需要穩定的 5 V。最簡單的線性穩壓器（linear regulator）把多出來的電壓全部變成熱；降壓轉換器（buck converter）則用開關快速切換，再以電感、電容濾平，效率可達九成。</p>
    ${ctl('p-Ib', '5 V 輸出電流', 0.1, 3, 0.05)}
    <canvas id="cv-buck" class="anim" style="height:170px" aria-label="降壓轉換器波形"></canvas>
    <div class="legend-row"><span style="--c:#9aa6b4">開關節點電壓</span><span style="--c:#d9480f">電感電流</span></div>
    ${fx('D = V<sub>out</sub> ÷ V<sub>in</sub>，ΔI<sub>L</sub> = (V<sub>in</sub> − V<sub>out</sub>) · D ÷ (L · f)', 'c-d')}
    ${fx(`P<sub>線性</sub> = (V<sub>in</sub> − V<sub>out</sub>) · ${T('p-Ib', 'I<sub>out</sub>')}；P<sub>降壓</sub> = P<sub>out</sub> · (1 ÷ η − 1)`, 'c-lin')}
    ${gloss([['D', '佔空比（duty cycle，無因次）：開關導通時間的比例。'], ['L', `電感（inductance，H）：${BUCK.L * 1e6} µH（估計值）。`], ['f', `開關頻率（switching frequency，Hz）：${BUCK.f / 1000} kHz（估計值）。`], ['η', `轉換效率（efficiency，無因次）：取 ${BUCK.eta}（估計值）。`]])}
    ${res([['r-vin', '輸入電壓', '6S 標稱'], ['r-duty', '佔空比', 'V<sub>out</sub> ÷ V<sub>in</sub>'], ['r-rip', '電感電流漣波', 'ΔI<sub>L</sub>'], ['r-pout', '輸出功率', '5.2 V × I<sub>out</sub>'], ['r-plin', '線性穩壓發熱', '(V<sub>in</sub> − V<sub>out</sub>) · I'], ['r-pbuck', '降壓轉換器發熱', 'P<sub>out</sub> (1/η − 1)'], ['r-iin', '從電池取的電流', 'P<sub>out</sub> ÷ η ÷ V<sub>in</sub>']])}
    <ul class="simple small"><li>開關導通時電感儲能、電流上升；關斷時電感經二極體（或同步整流 MOSFET）放能、電流下降。平均下來輸出電壓等於 D · V<sub>in</sub>。</li><li>PM06 的 BEC 最大 3 A（PX4 文件）；長時間大電流輸出時須注意散熱。</li><li>輸出電流若低於漣波的一半，電感電流會降到零（不連續導通模式），此時公式不完全成立。</li></ul>` },
  { t: '電量估計', e: 'State-of-Charge Estimation', s: '電量', html: () => `
    <p>飛控用兩種方法估計還剩多少電。第一種看電壓：電量越少電壓越低，把電壓換算成百分比。第二種記帳：一直記錄流出多少電流、流了多久，累加起來就是用掉的電量（這就是積分）。兩種方法各有缺點，所以飛控把兩者結合起來。</p>
    <p class="adv-only">飛控用兩種方法估計剩餘電量。電壓法：PX4 把每芯電壓放在「空電」與「滿電」兩個設定值之間做線性內插，不查放電曲線；大電流時電壓下沉，所以再用內阻做負載補償。庫侖計數（coulomb counting）：把電流對時間積分得到已用掉的電量。PX4 開機時以電壓法給初值，飛行中把兩者融合。</p>
    ${ctl('p-R', '每芯內阻補償 BAT1_R_INTERNAL', 0, 0.04, 0.001)}
    ${ctl('p-Ve', '空電電壓 BAT1_V_EMPTY', 2.7, 3.6, 0.05)}
    <canvas id="cv-soc" class="anim" style="height:180px" aria-label="電量估計比較"></canvas>
    <div class="legend-row"><span style="--c:#2f9e44">庫侖計數（實際）</span><span style="--c:#d9480f">電壓法估計</span><span style="--c:#ced4da">電流</span></div>
    ${fx('SOC = 1 − ∫ I dt ÷ Q', 'c-cc')}
    ${fx(`SOC<sub>V</sub> = (V<sub>cell</sub> − ${T('p-Ve', 'V<sub>empty</sub>')}) ÷ (V<sub>charged</sub> − V<sub>empty</sub>)，V<sub>cell</sub> = V<sub>meas</sub> ÷ S + I · ${T('p-R', 'R<sub>int</sub>')}`, 'c-comp')}
    ${gloss([['Q', `電池容量（capacity，Ah）：${PB.mah / 1000} Ah，PX4 參數 BAT1_CAPACITY（mAh）。`], ['V<sub>empty</sub>', '空電電壓（V/芯）：BAT1_V_EMPTY。PX4 文件對 Li-ion 建議：不帶載 3.0 V、帶載實際下限 2.7 V；預設值就是給本機這種 LiPo 用的，改裝 Li-ion 時要改。'], ['V<sub>charged</sub>', '滿電電壓（V/芯）：BAT1_V_CHARGED，建議 4.05 V。'], ['R<sub>int</sub>', '每芯內阻（internal resistance per cell，Ω）：BAT1_R_INTERNAL，PX4 參數說明與程式都以「每芯」計算，不是整組電池；預設 −1 表示飛行中自動估計，0 表示不補償。開啟補償時，PX4 文件建議把 V<sub>empty</sub> 設得接近不帶載的空電電壓。'], ['V<sub>meas</sub>', '飛控量到的電池組電壓（V）。']])}
    ${res([['r-flight', '飛行時間（剩 20% 時）', '0.8 · Q ÷ I<sub>懸停</sub>（含航電，與全站相同）'], ['r-err', '電壓法最大誤差', '與庫侖計數相比'], ['r-rtrue', '每芯實際內阻', `電芯與連接片（估計值）；整組 = 6 × 每芯`]])}
    <ul class="simple small"><li>模擬：懸停電流定值，每 2 分鐘爬升 20 秒（電流 1.8 倍）。內阻補償設 0 時，每次爬升電壓下沉，電量估計就跳低。</li><li>即使補償正確，線性內插也和真實的放電曲線不同：鋰電池中段平坦、尾段陡降，所以中段會高估、接近空電時估計會快速下跌。</li><li class="adv-only">庫侖計數會累積電流量測誤差，也不知道換上去的電池是否充滿，所以兩者要融合。</li><li class="adv-only">電池老化後實際容量變小，需更新 BAT1_CAPACITY。</li></ul>
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0, 0.5], d: [0.2, 1, 0.8], r: 3.6 },
  { t: [0, 0, 0.2], d: [0.3, 1, 0.6], r: 3.1 },
  { t: [0.4, 0.1, 1.05], d: [0.2, 1, 0.7], r: 1.45 },
  { t: [-0.05, 0.1, 1.05], d: [0.15, 1, 0.75], r: 1.45 },
  { t: [-1.0, 0.15, -0.1], d: [0.45, 1, 0.65], r: 1.6 },
  { t: [1.8, 0.1, 0.1], d: [0.15, 1, 0.8], r: 2.1 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ps.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };   // 以實際時間計，慢格也準時結束
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['電池 XT60', [0, 0.45, 3.3]], ['分流電阻', [BP[0] - 0.05, 0.2, 1.0]], ['正極銅面', [0, 0.12, 0]], ['負極銅環', [-RM, 0.12, -0.6]], ['往電變 ×4', [escBoxes[0].position.x, 0.4, escBoxes[0].position.z]], ['降壓轉換器', [-1.0, 0.4, 0]], ['往飛控 POWER1', [3.1, 0.3, 0]]],
  () => [['正極銅面', [0, 0.12, 0]], ['負極銅環', [RM, 0.12, 0.6]], ['分流電阻', [BP[0] - 0.05, 0.2, 1.0]], ['電容（吸收突波）', [0, 0.45, -1.0]]],
  () => [['R1', [0.62, 0.17, 0.9]], ['R2', [0.62, 0.17, 1.2]], ['B−（外環）', [BN[0], 0.13, 1.5]]],
  () => [['分流電阻 R<sub>s</sub>', [BP[0], 0.2, 1.0]], ['電流放大器', [0.25, 0.18, 1.0]], ['Kelvin 走線', [0.05, 0.12, 0.87]], ['B+', [BP[0], 0.13, 1.5]]],
  () => [['降壓 IC', [-0.98, 0.18, -0.42]], ['電感 L', [-1.0, 0.36, 0.02]], ['輸入電容', [-0.98, 0.16, -0.7]], ['輸出電容', [-0.98, 0.16, 0.5]]],
  () => [['6-pin GH：電壓、電流、5 V', [1.05, 0.25, 0]], ['往飛控 POWER1', [3.15, 0.3, 0]]],
];

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[ps.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">6 · 分電板原理</div><h2>分電板與電源模組</h2><p class="sub">Holybro PM06 V2 · 120 A · 5.2 V BEC · 24 g</p>
    <div class="stepper" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === ps.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${ps.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="p-prev" ${ps.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="p-fwd">${ps.step < n - 1 ? `下一步：${STEPS[ps.step + 1].t} →` : '下一節：7 感測器原理 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'pm', ps.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('p-prev').addEventListener('click', () => go(ps.step - 1));
  q('p-fwd').addEventListener('click', () => ps.step < n - 1 ? go(ps.step + 1) : window.LINK && window.LINK.go('sensor', { step: 0 }));
  bind([['p-I', 'I'], ['p-w', 'w'], ['p-Vc', 'Vc'], ['p-Is', 'Is'], ['p-Ib', 'Ib'], ['p-R', 'Rint'], ['p-Ve', 'Ve']], ps, update);
  segBind('p-oz', ps, 'oz', update); segBind('p-lay', ps, 'lay', update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) {
  ps.step = Math.max(0, Math.min(STEPS.length - 1, k));
  const { Ih } = packI(); if (Ih && (ps.step === 1 || ps.step === 3)) { ps.I = ps.Is = Math.round(Ih); }
  render(); goShot();
}
const back = () => window.LINK && window.LINK.go('drone', { open: 'pm:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

// 目前流經板子的電流（動畫用）
const animI = () => ps.step === 1 ? ps.I : ps.step === 3 ? ps.Is : (packI().Ih || 25);
let heat = 0;
function update() {
  const PI = packI(), { Ih, If } = PI, S = PB.cells, Vn = S * 3.7, Q = PB.mah / 1000, Vt = PI.Vt || Vn, Ibec = Ih ? PI.Itot - Ih : 0, Itot = Ih ? PI.Itot : null;
  // 1 架構
  put('r-ih', Ih ? fmt(Itot, 1) + ' A' : '開啟無人機頁後帶入'); put('r-iesc', Ih ? fmt(Ih / 4, 2) + ' A' : '—'); put('r-pin', Ih ? fmt(Vt * Itot) + ' W' : '—');
  put('r-if', If ? `${fmt(If)} A（額定 ${PMS.Imax} A）` : '—', If > PMS.Imax);
  put('c-sum', Ih ? `懸停：4 × ${fmt(Ih / 4, 2)} + ${fmt(Ibec, 2)} = <b>${fmt(Itot, 1)} A</b>（BEC：航電約 ${fmt(PI.Pav || 3.5, 1)} W ÷ 端電壓 ${fmt(Vt, 1)} V，估計值）` : '');
  // 2 銅箔
  const t = ps.oz * 35e-6, w = ps.w * 1e-3, A = w * t * ps.lay, Rcu = RHO * 0.02 / A, Pcu = ps.I * ps.I * Rcu;
  const Amil = (ps.w / 0.0254) * (t / 25.4e-6), dT = Math.pow((ps.I / ps.lay) / (0.048 * Math.pow(Amil, 0.725)), 1 / 0.44);
  heat = Math.min(1, dT / 80);
  put('o-p-I', fmt(ps.I) + ' A'); put('o-p-w', fmt(ps.w) + ' mm');
  put('r-rcu', fmt(Rcu * 1000, 3) + ' mΩ'); put('r-pcu', fmt(Pcu, 2) + ' W'); put('r-dt', (dT > 200 ? '> 200' : fmt(dT)) + ' °C', dT > 40); put('r-j', fmt(ps.I / (A * 1e6)) + ' A/mm²');
  put('c-cu', `R = ${RHO} × 0.02 ÷ (${ps.w} mm × ${ps.oz * 35} µm × ${ps.lay}) = <b>${fmt(Rcu * 1000, 3)} mΩ</b>；P = ${fmt(ps.I)}² × R = <b>${fmt(Pcu, 2)} W</b>`);
  put('c-dt', `每層 ${fmt(ps.I / ps.lay, 1)} A、截面 ${fmt(Amil)} mil² → <b>${dT > 200 ? '> 200' : fmt(dT)} °C</b>`);
  // 3 分壓
  const Vb = S * ps.Vc, Va = Vb / PMS.VDIV, N = Math.round(Va / ADC.vref * (2 ** ADC.bits)), Vr = N * ADC.vref / (2 ** ADC.bits) * PMS.VDIV;
  put('o-p-Vc', fmt(ps.Vc, 2) + ' V'); put('r-vbat', fmt(Vb, 2) + ' V'); put('r-vadc', fmt(Va, 3) + ' V'); put('r-code', fmt(N) + ' / ' + fmt(2 ** ADC.bits));
  put('r-lsb', fmt(ADC.vref / (2 ** ADC.bits) * PMS.VDIV * 1000, 1) + ' mV'); put('r-vmax', fmt(ADC.vref * PMS.VDIV, 1) + ' V'); put('r-idiv', fmt(Vb / (DIV.R1 + DIV.R2), 2) + ' mA');
  put('c-vadc', `= ${fmt(Vb, 2)} × ${DIV.R2} ÷ (${DIV.R1} + ${DIV.R2}) = <b>${fmt(Va, 3)} V</b>`);
  put('c-code', `N = ${fmt(N)} → ${fmt(Vr, 3)} V（誤差 ${fmt((Vr - Vb) * 1000, 1)} mV）`);
  // 4 分流
  const Vsh = ps.Is * SH.R, Vo = Math.min(ADC.vref, Vsh * SH.G), Im = Vo * PMS.APV, Psh = ps.Is * ps.Is * SH.R;
  put('o-p-Is', fmt(ps.Is) + ' A'); put('r-vsh', fmt(Vsh * 1000, 2) + ' mV'); put('r-vo', fmt(Vo, 3) + ' V', Vo >= ADC.vref); put('r-imeas', fmt(Im, 1) + ' A', Vo >= ADC.vref);
  put('r-psh', fmt(Psh, 2) + ' W'); put('r-isat', fmt(ADC.vref * PMS.APV) + ' A');
  put('c-vs', `= ${fmt(ps.Is)} × ${SH.R * 1000} mΩ × ${SH.G} = <b>${fmt(Vo, 3)} V</b>${Vo >= ADC.vref ? '（飽和）' : ''} → ${fmt(Vo, 3)} × ${PMS.APV} = <b>${fmt(Im, 1)} A</b>`);
  put('c-psh', `= ${fmt(ps.Is)}² × ${SH.R * 1000} mΩ = <b>${fmt(Psh, 2)} W</b>`);
  const csh = q('cv-shp'); if (csh && csh.offsetParent) { const vo = [], ph = []; for (let i = 0; i <= 150; i += 2) { vo.push([i, Math.min(ADC.vref, i * SH.R * SH.G)]); ph.push([i, i * i * SH.R]); }
    plot(csh, [{ pts: vo, c: '#d9480f' }, { pts: ph, c: '#3b8fd6', ax2: true }, { pts: [[0, 3.3], [150, 3.3]], c: '#9aa6b4', w: 1, dash: [4, 3] }, { dot: [ps.Is, Vo], c: '#ff7a1a' }],
      { x0: 0, x1: 150, y0: 0, y1: 3.6, y2: [0, 150 * 150 * SH.R], fy: v => v.toFixed(1) + ' V', fy2: v => fmt(v) + ' W', xl: '電流 0 – 150 A', L: 36, R: 30 }); }
  // 5 BEC
  const Vin = Vn, D = PMS.Vout / Vin, rip = (Vin - PMS.Vout) * D / (BUCK.L * BUCK.f), Po = PMS.Vout * ps.Ib, Plin = (Vin - PMS.Vout) * ps.Ib, Pb = Po * (1 / BUCK.eta - 1);
  put('o-p-Ib', fmt(ps.Ib, 2) + ' A'); put('r-vin', fmt(Vin, 1) + ' V'); put('r-duty', fmt(D * 100, 1) + '%'); put('r-rip', fmt(rip, 2) + ' A');
  put('r-pout', fmt(Po, 2) + ' W'); put('r-plin', fmt(Plin, 1) + ' W', Plin > 3); put('r-pbuck', fmt(Pb, 2) + ' W'); put('r-iin', fmt(Po / BUCK.eta / Vin, 3) + ' A');
  put('c-d', `D = 5.2 ÷ ${fmt(Vin, 1)} = <b>${fmt(D * 100, 1)}%</b>；ΔI = (${fmt(Vin, 1)} − 5.2) × ${fmt(D, 3)} ÷ (${BUCK.L * 1e6} µH × ${BUCK.f / 1000} kHz) = <b>${fmt(rip, 2)} A</b>`);
  put('c-lin', `線性 <b>${fmt(Plin, 1)} W</b>，降壓 <b>${fmt(Pb, 2)} W</b>（約 ${fmt(Plin / Math.max(Pb, 1e-6), 0)} 倍差距）`);
  const cb = q('cv-buck'); if (cb && cb.offsetParent) { const T0 = 1 / BUCK.f, sw = [], il = [], lo = ps.Ib - rip / 2;
    for (let k = 0; k <= 300; k++) { const tt = k / 300 * 3 * T0, ph = (tt % T0) / T0, on = ph < D; sw.push([tt * 1e6, on ? Vin : 0]);
      const i = on ? lo + rip * ph / D : lo + rip - rip * (ph - D) / (1 - D); il.push([tt * 1e6, Math.max(0, i)]); }
    plot(cb, [{ pts: sw, c: '#9aa6b4', w: 1.4 }, { pts: il, c: '#d9480f', ax2: true, w: 2.2 }, { pts: [[0, PMS.Vout], [3 * T0 * 1e6, PMS.Vout]], c: '#2f9e44', w: 1, dash: [3, 3] }, { label: [0.05, PMS.Vout, '平均 5.2 V'], c: '#2f9e44' }],
      { x0: 0, x1: 3 * T0 * 1e6, y0: 0, y1: Math.ceil(Vin + 2), y2: [0, Math.max(1, ps.Ib + rip)], fy: v => v + ' V', fy2: v => v.toFixed(1) + ' A', xl: `時間 0 – ${fmt(3 * T0 * 1e6, 0)} µs（3 個開關週期）`, L: 34, R: 32 }); }
  // 6 電量估計
  put('o-p-R', fmt(ps.Rint * 1000) + ' mΩ'); put('o-p-Ve', fmt(ps.Ve, 2) + ' V'); put('r-rtrue', `${fmt(RCELL * 1000)} mΩ（整組 ${fmt(S * RCELL * 1000)} mΩ）`);
  const Ihv = Itot || 25, Rtrue = S * RCELL;
  put('r-flight', fmt(0.8 * Q / Ihv * 60, 1) + ' 分鐘'); put('c-cc', `懸停 ${fmt(Ihv, 1)} A：每分鐘用掉 ${fmt(Ihv / 60 * 1000)} mAh，約 ${fmt(Ihv / 60 / Q * 100, 1)}%`);
  const cs = q('cv-soc');
  if (cs) { const tr = [], est = [], cur = []; let used = 0, maxErr = 0; const dt = 2, tEnd = 0.85 * Q / Ihv * 3600;
    for (let tt = 0; tt <= tEnd; tt += dt) { const climb = (tt % 120) > 100, I = Ihv * (climb ? 1.8 : 1), soc = 1 - used / (Q * 3600);
      const Vm = S * ocv(soc) - I * Rtrue, se = Math.max(0, Math.min(1, (Vm / S + I * ps.Rint - ps.Ve) / (4.05 - ps.Ve)));
      tr.push([tt / 60, soc * 100]); est.push([tt / 60, se * 100]); cur.push([tt / 60, I]); maxErr = Math.max(maxErr, Math.abs(se - soc)); used += I * dt; }
    put('r-err', fmt(maxErr * 100, 1) + '%', maxErr > 0.1);
    put('c-comp', `每芯補償 ${fmt(ps.Rint * 1000)} mΩ（實際約 ${fmt(RCELL * 1000)} mΩ）、V<sub>empty</sub> ${fmt(ps.Ve, 2)} V：最大誤差 <b>${fmt(maxErr * 100, 1)}%</b>`);
    if (cs.offsetParent) plot(cs, [{ pts: cur, c: '#ced4da', w: 1, ax2: true }, { pts: est, c: '#d9480f', w: 1.6 }, { pts: tr, c: '#2f9e44', w: 2.4 }],
      { x0: 0, x1: tEnd / 60, y0: 0, y1: 100, y2: [0, Ihv * 2.2], fy: v => v + '%', fy2: v => fmt(v) + ' A', xl: `時間 0 – ${fmt(tEnd / 60)} 分鐘`, L: 36, R: 34 }); }
  const cd = q('cv-div'); if (cd && cd.offsetParent) schem(cd, 'div', { vb: Vb, va: Va });
  const cs2 = q('cv-sh'); if (cs2 && cs2.offsetParent) schem(cs2, 'shunt', { va: Vo });
}

// ---------- 每格動畫 ----------
const cP = new THREE.Color(COL.cuP), cN = new THREE.Color(COL.cuN), cHot = new THREE.Color('#e5484d');
function tick(dt) {
  const I = animI(), slow = reduceMotion ? 0.3 : 1, sp = 0.02 + 0.0025 * Math.sqrt(Math.max(0, I)) * 6;
  const show = I > 0.5 && ps.step <= 3;
  DOTS.forEach((d, k) => { d.m.visible = show && (k % 16) < Math.max(4, Math.min(16, Math.round(I / 2)));
    if (!show) return; d.u = (d.u + dt * sp * slow) % 1; d.m.position.copy(d.c.getPointAt(d.u)); });
  const h = ps.step === 1 ? heat : 0;
  matP.color.copy(cP).lerp(cHot, h); matN.color.copy(cN).lerp(cHot, h * 0.85);
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('pm'); if (p) { ps.ctx = p; if (p.step != null) ps.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  const { Ih } = packI(); if (Ih) ps.I = ps.Is = Math.round(Ih);
  render(); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); goShot(true); takeLink();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt);
  if (tween) { const k = Math.min(1, (performance.now() - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[ps.step]());
});
