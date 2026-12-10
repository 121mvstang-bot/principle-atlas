// 原理圖鑑｜無人機 7 感測器原理
// 飛控板（Pixhawk 6C Mini，1 單位 = 10 mm）放在原點；右側依序排著放大的 MEMS 加速度計、MEMS 陀螺儀、氣壓計剖面，
// 左側是 GPS 磁力計與電源線。換步驟只移動鏡頭、開關圖層。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { limitZoom } from './zoom-limit.js?v=1120';

const $ = id => document.getElementById(id);
const canvas = $('scanvas'), stage = canvas.parentElement, info = $('sninfo');
const active = () => document.body.dataset.view === 'sensor';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180, G0 = 9.80665;

// ---------- 規格（TDK ICM-42688-P、TE MS5611 規格書；其餘標註估計值） ----------
const IMU = { gN: 0.0028, aN: 70e-6, gFS: 2000, aFS: 16, odr: 8000, zro: 0.5, aOff: 0.02 };   // °/s/√Hz、g/√Hz、°/s、g、Hz、°/s、g
const MEMS = { m: 1e-9, fa: 5000, gap: 2e-6, fd: 25000, Ad: 10e-6, fs: 26000 };             // 估計值：質量 kg、共振頻率、間隙、驅動頻率與振幅
const BARO = { res: 0.012 };                                                                 // hPa（OSR 4096）
const HEARTH = 35e-6;                                                                        // 臺灣地磁水平分量（T，估計值）
const MU0 = 4 * Math.PI * 1e-7;
const ss = { step: 0, tilt: 20, rate: 200, bias: 0.3, aoff: 20, alpha: 0.98, an: 3, h: 100, I: 9, r: 10, pair: 1, fc: 40, notch: 1, damp: 1, ctx: null };
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
function hoverI() { const o = droneOps(); return o ? o.hover.Ibat : null; }   // 懸停電池電流（共用工作點）
const hoverRpm = () => { const o = droneOps(); return o ? o.hover.n : null; };

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2.2, 1.6); scene.add(sun);
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 40;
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
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
function arrow(par, from, dir, len, color, r = 0.04) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g);
  const sh = M(new THREE.CylinderGeometry(r, r, 1, 10), color, false); g.add(sh);
  const hd = M(new THREE.ConeGeometry(r * 2.6, r * 6, 14), color, false); g.add(hd);
  g.userData = { sh, hd, r };
  setArrow(g, dir, len); return g;
}
function setArrow(g, dir, len) {
  const d = new THREE.Vector3(...dir).normalize(), hl = g.userData.r * 6, L = Math.max(0.001, len - hl);
  g.visible = len > 0.02; g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  g.userData.sh.scale.y = L; g.userData.sh.position.y = L / 2; g.userData.hd.position.y = L + hl / 2;
}

// ---------- 飛控板（x 前、z 右、y 上） ----------
const fcRoot = new THREE.Group(); scene.add(fcRoot);
const fc = new THREE.Group(); fcRoot.add(fc);
const YB = 0.08, YC = YB + 0.06;
fc.add(M(box(5.3, 0.16, 3.9), '#1f4d3a'));
const mcu = put3(fc, M(box(1.4, 0.12, 1.4), '#2b2f36'), -0.2, YC, 0);
const icm = put3(fc, M(box(0.3, 0.1, 0.3), '#2b2f36'), 1.3, YC - 0.01, -1.0);
const bmi = put3(fc, M(box(0.45, 0.1, 0.3), '#2b2f36'), 1.3, YC - 0.01, 1.0);
const ms = put3(fc, M(box(0.5, 0.1, 0.3), '#ced4da'), -1.7, YC - 0.01, 1.1);
const foam = put3(fc, M(box(0.9, 0.25, 0.7), toon('#ffd43b', { transparent: true, opacity: 0.55 }), false), -1.7, YC + 0.12, 1.1);
for (let i = 0; i < 5; i++) put3(fc, M(box(0.3, 0.2, 0.55), '#f1f3f5'), -2.45, YC + 0.04, -1.5 + i * 0.75);
for (let i = 0; i < 4; i++) put3(fc, M(box(0.5, 0.18, 0.25), '#f1f3f5'), -0.9 + i * 0.75, YC + 0.03, -1.75);
// 機體座標軸（FRD：x 前、y 右、z 下）
const AX = [arrow(fc, [0, 0.3, 0], [1, 0, 0], 2.3, '#e03131'), arrow(fc, [0, 0.3, 0], [0, 0, 1], 1.9, '#2f9e44'), arrow(fc, [0, 0.3, 0], [0, -1, 0], 1.3, '#1c7ed6')];
// 減震球與下方機架板（第 8 步）
const damp = new THREE.Group(); fcRoot.add(damp);
for (const [x, z] of [[2.2, 1.5], [2.2, -1.5], [-2.2, 1.5], [-2.2, -1.5]]) put3(damp, M(new THREE.SphereGeometry(0.22, 18, 12), '#7048e8'), x, -0.3, z);
put3(damp, M(box(6.2, 0.12, 4.8), '#495057'), 0, -0.58, 0);

// ---------- 實機外殼：沿用無人機頁的 Pixhawk 6C Mini CAD（使用者提供的 STEP 轉檔），拆開放在電路板上方 ----------
const caseG = new THREE.Group(); caseG.position.set(0, 0.7, -4.9); caseG.visible = false; fcRoot.add(caseG);
let caseTried = false;
function loadCase() {
  if (caseTried) return;
  if (!window.DRONE_GLB_B64) { if (window.ASSET && !loadCase.wait) { loadCase.wait = true; ASSET.drone().then(loadCase, () => {}); } return; }   // 模型資料按需下載（js/core/asset-load.js）
  caseTried = true;
  setTimeout(() => {
    try {
      const bin = atob(window.DRONE_GLB_B64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      new GLTFLoader().parse(u.buffer, '', gltf => {
        const src = gltf.scene.getObjectByName('MOVE_R02_10_PIXHAWK_supplied'); if (!src) return;
        src.removeFromParent(); src.position.set(0, 0, 0); src.quaternion.identity(); src.scale.setScalar(100);   // m → 1 單位 = 10 mm
        const rx = new THREE.Group(); rx.rotation.x = Math.PI / 2; rx.add(src);                                  // 頂面（−z）朝上
        const ry = new THREE.Group(); ry.rotation.y = CASE_YAW; ry.add(rx); caseG.add(ry);                       // 長邊對齊機體 x
        const ms = []; src.traverse(o => { if (o.isMesh) ms.push(o); });
        ms.forEach(o => { const mt = o.material, tex = mt && mt.map;
          o.material = tex ? new THREE.MeshBasicMaterial({ map: tex, transparent: true }) : toon(mt && mt.color && mt.color.getHSL({}).l > 0.12 ? '#' + mt.color.getHexString() : '#3d4450');
          if (!tex) o.add(new THREE.Mesh(o.geometry, outlineMat)); });
      }, e => console.warn('外殼模型載入失敗', e));
    } catch (e) { console.warn('外殼模型載入失敗', e); }
  }, 50);
}
const CASE_YAW = Math.PI / 2;

// ---------- MEMS 加速度計（放大示意，x = 12） ----------
const AXG = new THREE.Group(); AXG.position.set(12, 0, 0); scene.add(AXG);
const axTilt = new THREE.Group(); AXG.add(axTilt);
axTilt.add(M(box(4.4, 0.12, 3.2), '#adb5bd'));
for (const x of [-1.95, 1.95]) put3(axTilt, M(box(0.3, 0.3, 0.5), '#868e96'), x, 0.2, 0);
const proof = new THREE.Group(); proof.position.y = 0.3; axTilt.add(proof);
proof.add(M(box(1.8, 0.14, 1.0), '#74c0fc'));
const FING = 7;
for (let i = 0; i < FING; i++) { const x = -0.75 + i * 0.25; for (const s of [-1, 1]) proof.add(put3(new THREE.Group(), M(box(0.07, 0.1, 0.45), '#74c0fc'), x, 0, s * 0.72)); }
for (const s of [-1, 1]) { put3(axTilt, M(box(2.2, 0.16, 0.18), '#f08c00'), 0, 0.3, s * 1.2);
  for (let i = 0; i < FING + 1; i++) put3(axTilt, M(box(0.07, 0.1, 0.45), '#f08c00'), -0.875 + i * 0.25, 0.3, s * 0.9); }
// 折疊彈簧（左右各一，隨質量塊伸縮）
function zig(n, len, amp) { const pts = []; for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3(i / n * len, 0, i === 0 || i === n ? 0 : (i % 2 ? amp : -amp))); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), n * 8, 0.025, 6); }
const springs = [-1, 1].map(s => { const g = new THREE.Group(); g.add(M(zig(8, 1, 0.22), '#495057', false)); g.position.set(s * 1.8, 0.3, 0); g.rotation.y = s > 0 ? Math.PI : 0; axTilt.add(g); return { g, s }; });
const gArrow = arrow(AXG, [0, 1.8, 0], [0, -1, 0], 1.1, '#1c7ed6', 0.05);
const fArrow = arrow(axTilt, [0, 0.55, 0], [1, 0, 0], 1, '#e03131', 0.05);

// ---------- MEMS 陀螺儀（x = 24） ----------
const GYG = new THREE.Group(); GYG.position.set(24, 0, 0); scene.add(GYG);
const gyPlat = new THREE.Group(); GYG.add(gyPlat);
gyPlat.add(M(box(4.4, 0.12, 3.6), '#adb5bd'));
const drive = new THREE.Group(); drive.position.y = 0.3; gyPlat.add(drive);
for (const [w, d, x, z] of [[2.4, 0.14, 0, -0.95], [2.4, 0.14, 0, 0.95], [0.14, 1.9, -1.15, 0], [0.14, 1.9, 1.15, 0]]) put3(drive, M(box(w, 0.14, d), '#f08c00'), x, 0, z);
const sense = put3(drive, M(box(1.5, 0.14, 1.0), '#74c0fc'), 0, 0, 0);
for (const s of [-1, 1]) { put3(gyPlat, M(box(0.25, 0.3, 0.9), '#868e96'), s * 1.95, 0.2, 0); put3(gyPlat, M(box(0.9, 0.3, 0.22), '#868e96'), 0, 0.2, s * 1.6); }
const vArrow = arrow(drive, [0, 0.3, 0], [1, 0, 0], 1, '#f08c00', 0.05);
const cArrow = arrow(drive, [0, 0.3, 0], [0, 0, 1], 1, '#e03131', 0.05);
const omRing = new THREE.Group(); omRing.position.set(0, 1.6, 0); GYG.add(omRing);
omRing.add(M(new THREE.TorusGeometry(0.55, 0.035, 8, 40, Math.PI * 1.5), '#7048e8', false)); omRing.children[0].rotation.x = Math.PI / 2;
const omHead = M(new THREE.ConeGeometry(0.09, 0.22, 12), '#7048e8', false); omHead.position.set(0, 0, -0.55); omHead.rotation.z = Math.PI / 2; omRing.add(omHead);
omRing.add(put3(new THREE.Group(), M(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), '#7048e8', false), 0, -0.3, 0));

// ---------- 氣壓計剖面（x = 36）：真空腔上方的矽薄膜 ----------
const BAG = new THREE.Group(); BAG.position.set(36, 0, 0); scene.add(BAG);
BAG.add(put3(new THREE.Group(), M(box(3.2, 0.4, 2.4), '#868e96'), 0, -0.6, 0));
for (const [w, d, x, z] of [[0.6, 2.4, -1.3, 0], [0.6, 2.4, 1.3, 0], [3.2, 0.5, 0, -0.95]]) put3(BAG, M(box(w, 0.8, d), '#adb5bd'), x, 0, z);
const memGeo = new THREE.PlaneGeometry(2.0, 1.9, 24, 24); memGeo.rotateX(-Math.PI / 2);
const mem0 = memGeo.attributes.position.array.slice();
const memb = M(memGeo, toon('#74c0fc', { side: THREE.DoubleSide }), false); memb.position.y = 0.4; BAG.add(memb);
for (const [x, z] of [[-0.95, 0], [0.95, 0], [0, -0.9], [0, 0.85]]) put3(BAG, M(box(0.14, 0.04, 0.14), '#e03131'), x, 0.43, z);
const pArrows = [-0.6, 0, 0.6].flatMap(x => [-0.4, 0.4].map(z => arrow(BAG, [x, 1.6, z], [0, -1, 0], 0.8, '#1c7ed6', 0.035)));

// ---------- 磁力計（x = −14）：GPS 天線盒、電源線、磁場 ----------
const MGG = new THREE.Group(); MGG.position.set(-14, 0, 0); scene.add(MGG);
MGG.add(M(box(4.5, 0.1, 3.0), '#495057'));
const PY = 2.2;
put3(MGG, M(new THREE.CylinderGeometry(0.05, 0.05, PY, 10), '#adb5bd'), 0, PY / 2, 0);
const puck = put3(MGG, M(new THREE.CylinderGeometry(0.8, 0.85, 0.3, 32), '#343a40'), 0, PY + 0.15, 0);
const needle = new THREE.Group(); needle.position.set(0, PY + 0.32, 0); MGG.add(needle);
needle.add(put3(new THREE.Group(), M(new THREE.ConeGeometry(0.1, 0.6, 4), '#e03131', false), 0, 0, 0)); needle.children[0].rotation.z = -Math.PI / 2; needle.children[0].position.x = 0.3;
needle.add(put3(new THREE.Group(), M(new THREE.ConeGeometry(0.1, 0.6, 4), '#f1f3f5', false), 0, 0, 0)); needle.children[1].rotation.z = Math.PI / 2; needle.children[1].position.x = -0.3;
const wireG = new THREE.Group(); MGG.add(wireG);
const wires = [M(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 10), '#e03131', false), M(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 10), '#2b2f36', false)];
wires.forEach(w => { w.rotation.z = Math.PI / 2; wireG.add(w); });
const rings = [0.25, 0.45, 0.7].map(r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 48), new THREE.MeshBasicMaterial({ color: '#f08c00', transparent: true, opacity: 0.6 })); m.rotation.y = Math.PI / 2; wireG.add(m); return m; });
const eArrow = arrow(MGG, [0, PY + 0.7, 0], [1, 0, 0], 1.4, '#1c7ed6', 0.04);
const wArrow = arrow(MGG, [0, PY + 0.7, 0], [0, 0, 1], 0.5, '#f08c00', 0.04);
const tArrow = arrow(MGG, [0, PY + 0.7, 0], [1, 0, 0], 1.4, '#7048e8', 0.05);

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
const wp = (obj, dx = 0, dy = 0, dz = 0) => { const v = new THREE.Vector3(dx, dy, dz); obj.localToWorld(v); return v.toArray(); };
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

// ---------- 模擬 ----------
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const randn = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const truth = t => 15 * Math.sin(0.8 * t) + 6 * Math.sin(2.3 * t);
const truthD = t => 15 * 0.8 * Math.cos(0.8 * t) + 6 * 2.3 * Math.cos(2.3 * t);
function fusion() {
  seed = 11; const dt = 0.004, out = { tr: [], acc: [], gy: [], fu: [] }; let gy = 0, fu = 0, e = [0, 0, 0];
  for (let k = 0, n = 20 / dt; k <= n; k++) {
    const t = k * dt, th = truth(t), w = truthD(t) + ss.bias + 0.3 * randn();
    const a = th + ss.an * randn();
    gy += w * dt; fu = ss.alpha * (fu + w * dt) + (1 - ss.alpha) * a;
    if (k % 10 === 0) { out.tr.push([t, th]); out.acc.push([t, a]); out.gy.push([t, gy]); out.fu.push([t, fu]); }
    e[0] += (a - th) ** 2; e[1] += (gy - th) ** 2; e[2] += (fu - th) ** 2;
  }
  const n = 20 / dt + 1; out.rms = e.map(v => Math.sqrt(v / n)); return out;
}
// 2 階巴特沃斯低通與陷波（頻率響應）
const lpf = (f, fc) => { const x = f / fc; return 1 / Math.sqrt(1 + x ** 4); };
const lpfPh = (f, fc) => { const x = f / fc; return Math.atan2(Math.SQRT2 * x, 1 - x * x) / D2R; };
// 陷波：理想陷波在中心頻率為 0（−∞ dB）；動態陷波有追蹤誤差與有限深度，這裡限制最深 −30 dB（估計值）
const notchH = (f, f0, bw) => { const a = f * f - f0 * f0; return Math.max(0.0316, Math.abs(a) / Math.sqrt(a * a + (f * bw) ** 2)); };
const dampT = (f, fn = 30, z = 0.15) => { const r = f / fn; return Math.sqrt((1 + (2 * z * r) ** 2) / ((1 - r * r) ** 2 + (2 * z * r) ** 2)); };

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>TDK InvenSense, ICM-42688-P Datasheet, DS-000347；TE Connectivity, MS5611-01BA03 Datasheet.</li><li>V. Kaajakari, <i>Practical MEMS</i>, Small Gear Publishing, 2009, Ch. 19–20（加速度計、陀螺儀）。</li><li>R. Mahony, T. Hamel, J.-M. Pflimlin, “Nonlinear Complementary Filters on the Special Orthogonal Group,” <i>IEEE TAC</i>, 53(5), 2008.</li><li>PX4 User Guide, “Sensor and Estimator Tuning,” “Filter/Control Latency Tuning.”</li></ul>`;
const STEPS = [
  { t: '角色與配置', e: 'Role & Layout', s: '配置', html: () => `
    <p>飛控（flight controller）每秒數千次讀取感測器，推算機體的姿態、高度與航向，再交給控制器修正。感測器全部以機體座標表示：PX4 採 FRD 慣例，x 向前、y 向右、z 向下。</p>
    <table class="steps"><tr><th>感測器</th><th>型號</th><th>量什麼</th><th>介面</th></tr>
      <tr><td>陀螺儀（gyroscope）</td><td>ICM-42688-P、BMI055</td><td>角速度（°/s）</td><td>SPI</td></tr>
      <tr><td>加速度計（accelerometer）</td><td>同上兩顆 IMU</td><td>比力（g），靜止時讀到 1 g 向上（與重力相反）</td><td>SPI</td></tr>
      <tr><td>氣壓計（barometer）</td><td>MS5611</td><td>氣壓 → 高度</td><td>SPI</td></tr>
      <tr><td>磁力計（magnetometer）</td><td>IST8310（用 GPS 天線盒內那顆；飛控板上也有一顆，通常停用，因為離電源線太近）</td><td>地磁 → 航向</td><td>I²C</td></tr></table>
    ${gloss([['IMU', '慣性量測單元（inertial measurement unit）：陀螺儀與加速度計做在同一顆晶片。'], ['MEMS', '微機電系統（micro-electro-mechanical systems）：在矽晶片上蝕刻出可動的微結構。'], ['FRD', '前-右-下（forward-right-down）機體座標，PX4 的慣例。']])}
    <ul class="simple small"><li>兩顆不同廠牌的 IMU 互為備援，一顆故障或振動飽和時，飛控的姿態估計程式（EKF2，見第 8 節飛行控制第 8 步）可以切換到另一顆。</li><li>氣壓計上方的黃色泡棉擋住螺旋槳下洗氣流與光線（MS5611 對光敏感）。</li><li>磁力計放在 GPS 天線桿上，是為了遠離電源線與馬達的磁場（步驟 7）。</li></ul>` },
  { t: 'MEMS 加速度計', e: 'MEMS Accelerometer', s: '加速度', html: () => `
    <p>加速度計是一塊用彈簧懸吊的質量塊（proof mass）。機體加速或傾斜時，質量塊因慣性相對外框偏移，兩側梳狀電極的間距跟著改變，量電容差就得到加速度。它量的是比力（specific force）：靜止時讀到 1 g 向上，因此可以從重力方向推算傾角。</p>
    ${ctl('s-tilt', '俯仰傾角', -90, 90, 1)}
    ${fx(`x = f ÷ ω<sub>0</sub>²，f<sub>x</sub> = g · sin ${T('s-tilt', 'θ')}`, 'c-ax')}
    ${fx('ΔC ÷ C<sub>0</sub> ≈ 2x ÷ d，θ = atan2(f<sub>x</sub>, −f<sub>z</sub>)', 'c-dc')}
    ${gloss([['x', '質量塊位移（m）。'], ['f', '比力（specific force，m/s²）：加速度減去重力加速度。FRD 座標的 z 向下，靜止時讀到 f<sub>z</sub> = −g，所以算傾角時取 −f<sub>z</sub>。'], ['ω<sub>0</sub>', `機械共振角頻率（rad/s）：2π × ${MEMS.fa / 1000} kHz（估計值）。`], ['d', `電極間隙（gap，m）：${MEMS.gap * 1e6} µm（估計值）。`], ['ΔC／C<sub>0</sub>', '差動電容的相對變化（無因次）。']])}
    ${res([['r-fx', '沿 x 的比力', 'g sin θ'], ['r-x', '質量塊位移', 'f ÷ ω₀²'], ['r-dc', '電容相對變化', '2x ÷ d'], ['r-res', '解析度（1 kHz 頻寬）', `${IMU.aN * 1e6} µg/√Hz × √1000`]])}
    <ul class="simple small"><li>畫面中的位移放大了約一億倍；實際只有幾奈米，比原子間距大不了多少。</li><li>藍色箭頭是重力，紅色箭頭是讀到的比力。質量塊往低的一側偏，所以讀值方向相反。</li><li>機體加速飛行時，比力不只來自重力，單用加速度計算傾角會出錯（步驟 5）。</li></ul>` },
  { t: 'MEMS 陀螺儀', e: 'MEMS Gyroscope', s: '陀螺儀', html: () => `
    <p>MEMS 陀螺儀沒有旋轉的轉子。它讓一塊質量以固定頻率來回振動（驅動模態）；機體旋轉時，科氏力（Coriolis force）把質量推向與振動垂直的方向（感測模態），推力大小與角速度成正比。</p>
    ${ctl('s-rate', '角速度 Ω', -500, 500, 5)}
    ${fx(`F<sub>c</sub> = −2m (${T('s-rate', 'Ω')} × v)，v<sub>max</sub> = 2π f<sub>d</sub> A<sub>d</sub>`, 'c-cor')}
    ${fx('y = F<sub>c</sub> ÷ k<sub>s</sub>，k<sub>s</sub> = m (2π f<sub>s</sub>)²', 'c-y')}
    ${gloss([['m', `振動質量（kg）：${MEMS.m} kg（估計值）。`], ['f<sub>d</sub>', `驅動頻率（drive frequency，Hz）：${MEMS.fd / 1000} kHz（估計值）。`], ['A<sub>d</sub>', `驅動振幅（m）：${MEMS.Ad * 1e6} µm（估計值）。`], ['f<sub>s</sub>', `感測模態頻率（Hz）：${MEMS.fs / 1000} kHz（估計值）。`], ['Ω', '機體角速度（°/s）。']])}
    ${res([['r-v', '驅動速度峰值', '2π f_d A_d'], ['r-fc', '科氏力峰值', '2 m Ω v'], ['r-y', '感測位移', 'F ÷ k_s'], ['r-gres', '角速度雜訊（1 kHz 頻寬）', `${IMU.gN} °/s/√Hz × √1000`]])}
    <ul class="simple small"><li>橘色外框沿 x 驅動振動，藍色感測質量多了一個 z 方向的擺動，紅色箭頭是科氏力，和驅動速度同步變號。</li><li>感測位移只有零點幾奈米。晶片把感測頻率調得接近驅動頻率，利用共振放大訊號（估計值未計入）。</li><li>量測範圍 ±${IMU.gFS} °/s；飛行中翻滾可超過 1000 °/s。</li></ul>` },
  { t: '誤差：偏差與雜訊', e: 'Bias & Noise', s: '誤差', html: () => `
    <p>陀螺儀讀值積分可得角度，但讀值裡有固定的偏差（bias）和隨機雜訊（noise）。偏差積分後線性累積，雜訊積分後形成隨機漫步（random walk），角度誤差隨時間越來越大。</p>
    ${ctl('s-bias', '陀螺儀偏差', 0, 1, 0.01)}
    ${ctl('s-aoff', '加速度計偏差（mg = 千分之一 g）', 0, 50, 1)}
    <canvas id="cv-drift" class="anim" style="height:160px" aria-label="陀螺儀積分漂移"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">偏差累積</span><span class="dash" style="--c:#8e6bd8">雜訊 ±3σ</span></div>
    ${fx(`θ<sub>err</sub>(t) = ${T('s-bias', 'b')} · t ± 3 N √t`, 'c-drift')}
    ${fx(`δθ<sub>acc</sub> = asin(${T('s-aoff', 'b<sub>a</sub>')} ÷ g)`, 'c-aoff')}
    ${gloss([['b', '陀螺儀零點偏差（zero-rate offset，°/s）：靜止時讀值不為零的部分。'], ['N', `角度隨機漫步係數（angle random walk，°/√s）：即雜訊密度 ${IMU.gN} °/s/√Hz。`], ['b<sub>a</sub>', '加速度計零點偏差（mg）。']])}
    ${res([['r-d60', '60 秒後角度誤差', 'b × 60 s'], ['r-arw', '60 秒雜訊（3σ）', '3 N √60'], ['r-atilt', '加速度計造成的傾角誤差', 'asin(b<sub>a</sub>/g)'], ['r-spec', '規格書最大值', `陀螺 ±${IMU.zro} °/s、加速度 ±${IMU.aOff * 1000} mg`]])}
    <ul class="simple small"><li>左側 3D：板子其實完全沒動，但只靠陀螺儀積分時，偏差會讓估計的傾角一直增加（標籤顯示累積角度，畫面放大 3 倍）。</li><li>偏差會隨溫度改變，飛控開機時靜止校正一次，飛行中再由 EKF2 持續估計。</li><li>陀螺儀雜訊很小，主要誤差是偏差；加速度計則長期準確，但短時間受振動與機動加速度干擾。兩者互補（步驟 5）。</li></ul>` },
  { t: '姿態估計：互補濾波', e: 'Attitude Estimation', s: '融合', html: () => `
    <p>互補濾波（complementary filter）高頻信任陀螺儀、低頻信任加速度計：每一步先用陀螺儀積分，再往加速度計算出的角度拉回一點點。α 越接近 1，越信任陀螺儀，等效的時間常數越長。</p>
    ${ctl('s-alpha', '權重 α', 0.9, 0.999, 0.001)}
    ${ctl('s-an', '加速度計雜訊', 0, 10, 0.5)}
    <canvas id="cv-fuse" class="anim" style="height:190px" aria-label="姿態估計比較"></canvas>
    <div class="legend-row"><span style="--c:#17202b">真實</span><span style="--c:#ced4da">加速度計</span><span style="--c:#8e6bd8">陀螺儀積分</span><span style="--c:#d9480f">融合</span></div>
    ${fx(`θ̂<sub>k</sub> = ${T('s-alpha', 'α')} (θ̂<sub>k−1</sub> + ω Δt) + (1 − α) θ<sub>acc</sub>`, 'c-cf')}
    ${fx('τ = α Δt ÷ (1 − α)', 'c-tau')}
    ${gloss([['θ̂', '估計的傾角（°）。'], ['ω', '陀螺儀角速度（°/s），含偏差與雜訊。'], ['Δt', '更新週期（s）：此處 250 Hz。'], ['τ', '交越時間常數（time constant，s）：比 τ 慢的變化信加速度計，比 τ 快的信陀螺儀。']])}
    ${res([['r-tau', '時間常數 τ', 'αΔt/(1−α)'], ['r-racc', '只用加速度計 RMS 誤差', '20 s 模擬'], ['r-rgy', '只用陀螺儀 RMS 誤差', '20 s 模擬'], ['r-rfu', '融合後 RMS 誤差', '20 s 模擬']])}
    <ul class="simple small"><li>模擬條件：陀螺偏差取步驟 4 的設定、雜訊 0.3 °/s；左側 3D 飛控板依真實角度滾轉。</li><li>PX4 實際使用擴展卡爾曼濾波器 EKF2（extended Kalman filter），同時估計姿態、速度、位置與感測器偏差，並依各感測器的雜訊大小自動決定權重；互補濾波是它最容易理解的簡化版。</li></ul>` },
  { t: '氣壓計', e: 'Barometer', s: '氣壓', html: () => `
    <p>MEMS 氣壓計是一片蓋在真空腔上的矽薄膜。外面的氣壓把薄膜往下壓彎，邊緣的壓阻（piezoresistor）受拉伸而改變電阻，惠斯登電橋量出電壓差。高度越高、氣壓越低，薄膜彎得越少。</p>
    ${ctl('s-h', '海拔高度', 0, 3000, 10)}
    ${fx(`p = p<sub>0</sub> (1 − ${T('s-h', 'h')} ÷ 44330)<sup>5.255</sup>`, 'c-p')}
    ${fx('Δh ≈ −Δp ÷ (ρ g)', 'c-dh')}
    ${gloss([['p<sub>0</sub>', '海平面標準氣壓 1013.25 hPa。'], ['ρ', '空氣密度（kg/m³）：隨高度變化。'], ['h', '海拔高度（m），國際標準大氣（ISA）模型。']])}
    ${res([['r-p', '氣壓', '標準大氣'], ['r-rho', '空氣密度', 'p ÷ (R T)'], ['r-dpm', '每升高 1 m 氣壓變化', 'ρ g'], ['r-hres', '高度解析度', `${BARO.res} hPa ÷ ρg`]])}
    <ul class="simple small"><li>天氣變化一天可讓氣壓改變數 hPa，相當於數十公尺，所以氣壓計只適合量相對高度，起飛時歸零。</li><li>螺旋槳下洗、高速飛行的動壓、接近地面的地面效應都會造成高度誤差，泡棉與機殼開孔位置可以減輕。</li><li>MS5611 同時量溫度，用來補償壓阻的溫度漂移。</li></ul>` },
  { t: '磁力計與干擾', e: 'Magnetometer', s: '磁力', html: () => `
    <p>磁力計量地球磁場的水平分量來求航向。但電池線的大電流也會產生磁場，疊加後指向偏掉。磁場隨距離衰減，正負線並排時兩者磁場大致抵消，這就是 GPS 天線盒要架高、電源線要並排或絞線的原因。</p>
    ${ctl('s-I', '電源線電流', 0, 120, 1)}
    ${ctl('s-r', '與磁力計距離', 2, 30, 1)}
    <div class="ctl"><label>走線</label>${seg('s-pair', [[0, '單線'], [1, '正負並排 5 mm']], ss.pair)}</div>
    ${fx(`B<sub>單線</sub> = μ<sub>0</sub> ${T('s-I', 'I')} ÷ (2π ${T('s-r', 'r')})，B<sub>並排</sub> ≈ μ<sub>0</sub> I d ÷ (2π r²)`, 'c-bw')}
    ${fx('ψ<sub>err</sub> = atan(B<sub>線</sub> ÷ H<sub>地</sub>)', 'c-psi')}
    ${gloss([['μ<sub>0</sub>', '真空磁導率 4π × 10⁻⁷ T·m/A。'], ['d', '正負線中心距（m）：5 mm。'], ['H<sub>地</sub>', `地磁水平分量（T）：臺灣約 ${HEARTH * 1e6} µT（估計值）。`]])}
    ${res([['r-bw', '電源線磁場', '單位 µT'], ['r-ratio', '與地磁水平分量比', 'B ÷ H'], ['r-psi', '最大航向誤差', 'atan(B/H)']])}
    <ul class="simple small"><li>藍色箭頭是地磁（指北），橘色是電源線磁場，紫色是磁力計實際量到的合成方向，指針跟著它轉。</li><li>機上固定的鐵件造成定值偏移（硬鐵，hard iron），讓磁場扭曲的造成軟鐵（soft iron）誤差；這兩種由起飛前轉機體做校正。電流造成的干擾隨油門變化，校正抓不到，PX4 可設 CAL_MAG_COMP_TYP（配合 CAL_MAGx_XCOMP 等係數）依電流補償。</li><li>電流預設帶入懸停電流。</li></ul>` },
  { t: '振動與濾波', e: 'Vibration & Filtering', s: '濾波', html: () => `
    <p>馬達轉子不平衡與槳葉通過造成的振動，出現在固定頻率：馬達轉速頻率與其倍數。這些振動會進入陀螺儀與加速度計。飛控用低通濾波器（low-pass filter）削掉高頻，並用陷波濾波器（notch filter）對準馬達頻率；硬體上再用減震球隔離。</p>
    ${ctl('s-fc', '陀螺儀低通截止頻率', 10, 200, 1)}
    <div class="ctl"><label>動態陷波</label>${seg('s-notch', [[0, '關'], [1, '開']], ss.notch)}</div>
    <div class="ctl"><label>減震球</label>${seg('s-damp', [[0, '無'], [1, '有']], ss.damp)}</div>
    <canvas id="cv-vib" class="anim" style="height:190px" aria-label="振動頻譜"></canvas>
    <div class="legend-row"><span style="--c:#ced4da">原始振動</span><span style="--c:#d9480f">濾波後</span><span class="dash" style="--c:#2f9e44">控制頻寬 10 Hz</span></div>
    ${fx(`|H<sub>LP</sub>| = 1 ÷ √(1 + (f ÷ ${T('s-fc', 'f<sub>c</sub>')})⁴)，φ = atan2(√2 x, 1 − x²)`, 'c-lp')}
    ${fx('f<sub>m</sub> = n ÷ 60，f<sub>bp</sub> = 2 f<sub>m</sub>（2 葉槳）', 'c-fm')}
    ${gloss([['f<sub>c</sub>', '截止頻率（cutoff frequency，Hz）：PX4 參數 IMU_GYRO_CUTOFF，預設 40 Hz。'], ['f<sub>m</sub>', '馬達轉速頻率（Hz）。'], ['f<sub>bp</sub>', '槳葉通過頻率（blade-pass frequency，Hz）。'], ['φ', '濾波器相位延遲（°）。'], ['x', 'f ÷ f<sub>c</sub>（無因次）。']])}
    ${res([['r-fm', '懸停馬達頻率', 'n ÷ 60'], ['r-att', '馬達頻率衰減', '低通 × 陷波 × 減震'], ['r-ph', '10 Hz 相位延遲', '低通（2 階巴特沃斯）＋ 陷波'], ['r-lag', '等效時間延遲', 'φ ÷ (360 × 10 Hz)']])}
    <ul class="simple small"><li>截止頻率越低，濾得越乾淨，但相位延遲越大，控制器反應變慢，增益調不高。這是濾波與控制之間的取捨。</li><li>動態陷波以電變回傳的轉速（雙向 DShot）或頻譜分析追蹤馬達頻率，只削窄頻帶，延遲很小。實際陷波深度受追蹤誤差限制，本頁取最深 −30 dB（估計值）。</li><li>減震球的共振頻率取 30 Hz、阻尼比 0.15（估計值）；高於約 42 Hz 才開始隔振，低頻反而放大。</li></ul>
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0.4, -2.45], d: [0.8, 1.0, 0.5], r: 5.0 },
  { t: [12, 0.3, 0], d: [0.25, 0.9, 1], r: 2.7 },
  { t: [24, 0.4, 0], d: [0.25, 1, 0.9], r: 2.8 },
  { t: [0.6, 0.2, -0.3], d: [0.5, 1, 0.6], r: 2.0 },
  { t: [0, 0, 0], d: [1, 0.45, 0.25], r: 3.0 },
  { t: [36, 0.3, 0], d: [0.15, 0.55, 1], r: 2.1 },
  { t: [-14, 1.5, 0], d: [0.75, 0.45, 1], r: 2.8 },
  { t: [0, -0.15, 0], d: [0.35, 0.3, 1], r: 3.6 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ss.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['Pixhawk 6C Mini 外殼（實機 CAD）', [0, 1.75, -4.9]], ['拆開後的電路板（示意）', [-2.4, 0.5, 1.9]], ['STM32H743 處理器', wp(mcu, 0, 0.1, 0)], ['ICM-42688-P', wp(icm, 0, 0.1, 0)], ['BMI055', wp(bmi, 0, 0.1, 0)], ['MS5611 氣壓計', wp(foam, 0, 0.15, 0)], ['x 前', wp(fc, 2.4, 0.3, 0), 'x'], ['y 右', wp(fc, 0, 0.3, 2.0)], ['z 下', wp(fc, 0, -1.0, 0)]],
  () => [['質量塊', wp(proof, 0, 0.12, 0)], ['彈簧', wp(springs[0].g, 0.4, 0.15, 0)], ['固定電極', wp(axTilt, 0, 0.45, 1.25)], ['重力 g', [12, 1.3, 0.1]], ['比力讀值', wp(axTilt, 0.6, 0.75, 0)]],
  () => [['驅動框（x 振動）', wp(drive, 0, 0.15, -0.95)], ['感測質量', wp(sense, 0, 0.12, 0)], ['科氏力', wp(drive, 0, 0.45, 0.6)], ['機體角速度 Ω', [24, 2.3, 0]]],
  () => [['ICM-42688-P', wp(icm, 0, 0.1, 0)], ['BMI055', wp(bmi, 0, 0.1, 0)], [`只靠陀螺儀算出的傾角：${driftDeg.toFixed(1)}°（實際 0°，示意放大 3 倍）`, wp(fc, 0, 0.9, 0)]],
  () => [['滾轉 θ', wp(fc, 0, 0.5, 1.9)]],
  () => [['矽薄膜', [36, 0.6, -0.4]], ['真空腔', [36, -0.05, 0.7]], ['壓阻', [36.95, 0.55, 0]], ['大氣壓力', [36, 1.8, 0.4]]],
  () => [['GPS／磁力計', [-14, PY + 0.45, 0.8]], ['電源線', [-15.6, wireG.position.y + 0.15, 0]], ['地磁（北）', [-12.8, PY + 0.9, 0]], ['合成場', wp(tArrow, 0, 1.2, 0)]],
  () => [['減震球', wp(damp.children[0], 0, 0.25, 0)], ['機架', [2.8, -0.5, 2.2]], ['IMU', wp(icm, 0, 0.1, 0)]],
];

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[ss.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">7 · 感測器原理</div><h2>飛控感測器 Sensors</h2><p class="sub">Pixhawk 6C Mini · ICM-42688-P · BMI055 · MS5611 · IST8310</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === ss.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${ss.step + 1}／${n}</div><h3>${S.t}<span class="en">${S.e}</span></h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="s-prev" ${ss.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="s-fwd">${ss.step < n - 1 ? `下一步：${STEPS[ss.step + 1].t} →` : '下一節：8 飛行控制 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'sensor', ss.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('s-prev').addEventListener('click', () => go(ss.step - 1));
  q('s-fwd').addEventListener('click', () => ss.step < n - 1 ? go(ss.step + 1) : window.LINK && window.LINK.go('control', { step: 0 }));
  bind([['s-tilt', 'tilt'], ['s-rate', 'rate'], ['s-bias', 'bias'], ['s-aoff', 'aoff'], ['s-alpha', 'alpha'], ['s-an', 'an'], ['s-h', 'h'], ['s-I', 'I'], ['s-r', 'r'], ['s-fc', 'fc']], ss, update);
  segBind('s-pair', ss, 'pair', update); segBind('s-notch', ss, 'notch', update); segBind('s-damp', ss, 'damp', update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { ss.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); }
const back = () => window.LINK && window.LINK.go('drone', { open: 'fc:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

let FU = null, fuseKey = '';
function update() {
  // 2 加速度計
  const fx_ = G0 * Math.sin(ss.tilt * D2R), w0 = TAU * MEMS.fa, xm = fx_ / (w0 * w0), dC = 2 * xm / MEMS.gap;
  put('o-s-tilt', fmt(ss.tilt) + '°'); put('r-fx', fmt(fx_, 2) + ' m/s²（' + fmt(fx_ / G0, 3) + ' g）'); put('r-x', fmt(xm * 1e9, 2) + ' nm'); put('r-dc', fmt(dC * 100, 3) + '%');
  put('r-res', fmt(IMU.aN * Math.sqrt(1000) * 1000, 2) + ' mg');
  put('c-ax', `f<sub>x</sub> = 9.81 × sin ${fmt(ss.tilt)}° = ${fmt(fx_, 2)} m/s²；x = ${fmt(fx_, 2)} ÷ (2π × ${MEMS.fa})² = <b>${fmt(xm * 1e9, 2)} nm</b>`);
  put('c-dc', `ΔC/C<sub>0</sub> = 2 × ${fmt(xm * 1e9, 2)} nm ÷ ${MEMS.gap * 1e6} µm = <b>${fmt(dC * 100, 3)}%</b>`);
  // 3 陀螺儀
  const Om = ss.rate * D2R, v = TAU * MEMS.fd * MEMS.Ad, Fc = 2 * MEMS.m * Math.abs(Om) * v, ks = MEMS.m * (TAU * MEMS.fs) ** 2, yy = Fc / ks;
  put('o-s-rate', fmt(ss.rate) + ' °/s'); put('r-v', fmt(v, 2) + ' m/s'); put('r-fc', fmt(Fc * 1e9, 2) + ' nN'); put('r-y', fmt(yy * 1e12, 0) + ' pm');
  put('r-gres', fmt(IMU.gN * Math.sqrt(1000), 3) + ' °/s');
  put('c-cor', `F<sub>c</sub> = 2 × ${MEMS.m} kg × ${fmt(Math.abs(Om), 3)} rad/s × ${fmt(v, 2)} m/s = <b>${fmt(Fc * 1e9, 2)} nN</b>`);
  put('c-y', `k<sub>s</sub> = ${fmt(ks, 1)} N/m；y = <b>${fmt(yy * 1e12, 0)} pm</b>（${fmt(yy * 1e9, 3)} nm）`);
  // 4 誤差
  const arw = 3 * IMU.gN * Math.sqrt(60), atilt = Math.asin(Math.min(1, ss.aoff / 1000)) / D2R;
  put('o-s-bias', fmt(ss.bias, 2) + ' °/s'); put('o-s-aoff', fmt(ss.aoff) + ' mg');
  put('r-d60', fmt(ss.bias * 60, 1) + '°', ss.bias * 60 > 10); put('r-arw', fmt(arw, 3) + '°'); put('r-atilt', fmt(atilt, 2) + '°'); put('r-spec', '');
  put('c-drift', `60 s：${fmt(ss.bias, 2)} × 60 = <b>${fmt(ss.bias * 60, 1)}°</b>，雜訊 ±<b>${fmt(arw, 3)}°</b>`);
  put('c-aoff', `= asin(${fmt(ss.aoff)} mg ÷ 1 g) = <b>${fmt(atilt, 2)}°</b>`);
  const cd = q('cv-drift'); if (cd && cd.offsetParent) { const b = [], up = [], dn = []; for (let t = 0; t <= 60; t += 1) { b.push([t, ss.bias * t]); const s3 = 3 * IMU.gN * Math.sqrt(t) * 40; up.push([t, ss.bias * t + s3]); dn.push([t, ss.bias * t - s3]); }
    const top = Math.max(5, Math.ceil(ss.bias * 60 / 5) * 5);
    plot(cd, [{ pts: up, c: '#8e6bd8', w: 1, dash: [4, 3] }, { pts: dn, c: '#8e6bd8', w: 1, dash: [4, 3] }, { pts: b, c: '#d9480f' }], { x0: 0, x1: 60, y0: -2, y1: top, fy: v => v + '°', xl: '時間 0 – 60 s（雜訊帶放大 40 倍以便看見）' }); }
  // 5 融合
  const key = [ss.alpha, ss.an, ss.bias].join();
  if (key !== fuseKey) { FU = fusion(); fuseKey = key; }
  const tau = ss.alpha * 0.004 / (1 - ss.alpha);
  put('o-s-alpha', fmt(ss.alpha, 3)); put('o-s-an', fmt(ss.an, 1) + '°');
  put('r-tau', fmt(tau, 2) + ' s'); put('r-racc', fmt(FU.rms[0], 2) + '°'); put('r-rgy', fmt(FU.rms[1], 2) + '°', FU.rms[1] > 2); put('r-rfu', fmt(FU.rms[2], 2) + '°');
  put('c-tau', `= ${fmt(ss.alpha, 3)} × 0.004 ÷ ${fmt(1 - ss.alpha, 3)} = <b>${fmt(tau, 2)} s</b>`); put('c-cf', `融合 RMS 誤差 <b>${fmt(FU.rms[2], 2)}°</b>`);
  const cf = q('cv-fuse'); if (cf && cf.offsetParent) plot(cf, [{ pts: FU.acc, c: '#ced4da', w: 1 }, { pts: FU.gy, c: '#8e6bd8', w: 1.6 }, { pts: FU.tr, c: '#17202b', w: 2.2 }, { pts: FU.fu, c: '#d9480f', w: 1.8 }],
    { x0: 0, x1: 20, y0: -30, y1: 30, fy: v => v + '°', xl: '時間 0 – 20 s' });
  // 6 氣壓
  const p = 1013.25 * Math.pow(1 - ss.h / 44330, 5.255), Tk = 288.15 - 0.0065 * ss.h, rho = p * 100 / (287.05 * Tk), dpm = rho * G0;
  put('o-s-h', fmt(ss.h) + ' m'); put('r-p', fmt(p, 2) + ' hPa'); put('r-rho', fmt(rho, 3) + ' kg/m³'); put('r-dpm', fmt(dpm, 1) + ' Pa/m'); put('r-hres', fmt(BARO.res * 100 / dpm * 100, 1) + ' cm');
  put('c-p', `= 1013.25 × (1 − ${fmt(ss.h)} ÷ 44330)<sup>5.255</sup> = <b>${fmt(p, 2)} hPa</b>`);
  put('c-dh', `ρg = ${fmt(rho, 3)} × 9.81 = <b>${fmt(dpm, 1)} Pa/m</b>；${BARO.res} hPa → <b>${fmt(BARO.res * 100 / dpm * 100, 1)} cm</b>`);
  memDef = 0.18 + 0.32 * p / 1013.25;
  // 7 磁力
  const r = ss.r / 100, Bw = ss.pair ? MU0 * ss.I * 0.005 / (TAU * r * r) : MU0 * ss.I / (TAU * r), psi = Math.atan(Bw / HEARTH) / D2R;
  put('o-s-I', fmt(ss.I) + ' A'); put('o-s-r', fmt(ss.r) + ' cm');
  put('r-bw', fmt(Bw * 1e6, 2) + ' µT'); put('r-ratio', fmt(Bw / HEARTH * 100, 1) + '%'); put('r-psi', fmt(psi, 1) + '°', psi > 5);
  put('c-bw', `= 4π×10⁻⁷ × ${fmt(ss.I)} ${ss.pair ? '× 0.005 ÷ (2π × ' + fmt(r, 2) + '²)' : '÷ (2π × ' + fmt(r, 2) + ')'} = <b>${fmt(Bw * 1e6, 2)} µT</b>`);
  put('c-psi', `= atan(${fmt(Bw * 1e6, 2)} ÷ ${HEARTH * 1e6}) = <b>${fmt(psi, 1)}°</b>`);
  magPsi = psi; magB = Bw;
  // 8 振動
  const n = hoverRpm() || 6000, fm = n / 60, bw = 20;
  const H = f => lpf(f, ss.fc) * (ss.notch ? notchH(f, fm, bw) * notchH(f, 2 * fm, bw) : 1) * (ss.damp ? dampT(f) : 1);
  const attDb = 20 * Math.log10(Math.max(1e-6, H(fm))), ph = lpfPh(10, ss.fc) + (ss.notch ? Math.abs(Math.atan2(10 * bw, fm * fm - 100) / D2R) : 0);
  put('o-s-fc', fmt(ss.fc) + ' Hz'); put('r-fm', `${fmt(fm)} Hz（${fmt(n)} rpm）`); put('r-att', fmt(attDb, 1) + ' dB'); put('r-ph', fmt(ph, 1) + '°', ph > 30); put('r-lag', fmt(ph / 360 / 10 * 1000, 1) + ' ms');
  put('c-lp', `f = 10 Hz、f<sub>c</sub> = ${fmt(ss.fc)} Hz：|H| = ${fmt(lpf(10, ss.fc), 3)}，φ = <b>${fmt(lpfPh(10, ss.fc), 1)}°</b>`);
  put('c-fm', `${fmt(n)} ÷ 60 = <b>${fmt(fm)} Hz</b>，f<sub>bp</sub> = <b>${fmt(2 * fm)} Hz</b>`);
  const cv = q('cv-vib'); if (cv && cv.offsetParent) {
    const fmax = Math.max(400, Math.ceil(3.5 * fm / 100) * 100), raw = [], fil = [];
    const S = f => { const pk = (f0, a, w = 4) => a * Math.exp(-(((f - f0) / w) ** 2) / 2); return 0.02 + (f < 15 ? 0.5 : 0) + pk(fm, 1) + pk(2 * fm, 0.6) + pk(3 * fm, 0.25) + pk(4 * fm, 0.12); };
    for (let f = 1; f <= fmax; f += fmax / 400) { const s = S(f), db = 20 * Math.log10(s); raw.push([f, db]); fil.push([f, 20 * Math.log10(Math.max(1e-6, s * H(f)))]); }
    plot(cv, [{ pts: raw, c: '#ced4da', w: 1.4 }, { pts: fil, c: '#d9480f', w: 1.8 }, { pts: [[10, -80], [10, 10]], c: '#2f9e44', w: 1, dash: [4, 3] }],
      { x0: 0, x1: fmax, y0: -80, y1: 10, fy: v => v + ' dB', xl: `頻率 0 – ${fmax} Hz（振幅以 dB 表示，示意）`, L: 42 }); }
}
let memDef = 0.45, magPsi = 0, magB = 0;

// ---------- 每格動畫 ----------
let tt = 0;
let driftDeg = 0;
function tick(dt) {
  const k = reduceMotion ? 0.3 : 1; tt += dt * k;
  const st = ss.step, all = !!tween;
  fcRoot.visible = all || [0, 3, 4, 7].includes(st); AXG.visible = all || st === 1; GYG.visible = all || st === 2; BAG.visible = all || st === 5; MGG.visible = all || st === 6;
  damp.visible = st === 7; foam.visible = st !== 3; caseG.visible = st === 0;
  AX.forEach(a => a.visible = st === 0);
  // 姿態：步驟 5 依真實角度滾轉；步驟 8 振動
  // 步驟 4：板子靜止不動，但陀螺儀偏差積分出「假」的傾斜（偏差 × 時間，20 s 重播；放大 3 倍示意）
  driftDeg = st === 3 ? ss.bias * (tt % 20) : 0;
  fc.rotation.x = st === 4 ? -truth(tt % 20) * D2R : st === 3 ? -driftDeg * 3 * D2R : 0;
  fc.position.y = st === 7 ? (ss.damp ? 0.012 : 0.05) * Math.sin(tt * TAU * 9) : 0;
  // 加速度計：整組隨俯仰傾斜，質量塊往低處偏（放大示意）
  axTilt.rotation.z = ss.tilt * D2R; const dx = -0.32 * Math.sin(ss.tilt * D2R);
  proof.position.x = dx;
  springs[0].g.scale.x = 0.9 + dx; springs[1].g.scale.x = 0.9 - dx;
  { const sn = Math.sin(ss.tilt * D2R); setArrow(fArrow, [sn >= 0 ? 1 : -1, 0, 0], 1.2 * Math.abs(sn)); }
  // 陀螺儀：驅動振動 + 科氏力擺動（放慢到 1 Hz 示意）
  const ph = tt * TAU * 1.0, vx = -Math.sin(ph), cor = ss.rate / 500;
  drive.position.x = 0.3 * Math.cos(ph); sense.position.z = -0.22 * cor * vx;
  setArrow(vArrow, [Math.sign(vx) || 1, 0, 0], 0.9 * Math.abs(vx)); setArrow(cArrow, [0, 0, -Math.sign(cor * vx) || 1], 1.0 * Math.abs(cor * vx));
  gyPlat.rotation.y += dt * k * ss.rate * D2R * 0.05; omRing.rotation.y = gyPlat.rotation.y; omRing.scale.y = ss.rate < 0 ? -1 : 1;
  // 氣壓計薄膜
  const a = memGeo.attributes.position, arr = a.array;
  for (let i = 0; i < arr.length; i += 3) { const x = mem0[i] / 1.0, z = mem0[i + 2] / 0.95; arr[i + 1] = mem0[i + 1] - memDef * Math.max(0, (1 - x * x) * (1 - z * z)); }
  a.needsUpdate = true; memGeo.computeVertexNormals();
  pArrows.forEach(g => setArrow(g, [0, -1, 0], 0.3 + 0.55 * (memDef - 0.18) / 0.32));
  // 磁力計
  wireG.position.y = PY - (0.25 + ss.r * 0.06); wires[0].position.z = ss.pair ? -0.05 : -0.5; wires[1].position.z = ss.pair ? 0.05 : 0.5;
  rings.forEach((m, i) => { m.position.z = wires[0].position.z; m.material.opacity = Math.min(0.8, ss.I / 60) * (ss.pair ? 0.35 : 1); });
  const wl = Math.min(1.6, 1.4 * magB / HEARTH);
  setArrow(wArrow, [0, 0, 1], wl); const tl = Math.hypot(1.4, wl), ang = Math.atan2(wl, 1.4);
  setArrow(tArrow, [Math.cos(ang), 0, Math.sin(ang)], tl); needle.rotation.y = -ang;
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  loadCase();
  const p = window.LINK.take('sensor'); if (p) { ss.ctx = p; if (p.step != null) ss.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  const I = hoverI(); if (I) ss.I = Math.round(I);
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
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[ss.step]());
});
