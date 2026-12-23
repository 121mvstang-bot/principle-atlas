// 原理圖鑑｜無人機 7 感測器原理
// 飛控板（Pixhawk 6C Mini，1 單位 = 10 mm）放在原點；右側依序排著放大的 MEMS 加速度計、MEMS 陀螺儀、氣壓計剖面，
// 左側是 GPS 磁力計與電源線。換步驟只移動鏡頭、開關圖層。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1380';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { group as quadGroup } from '../drone/quad-model.js?v=1380';
import { limitZoom } from './zoom-limit.js?v=1380';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1380';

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
evenLights(scene);   // 四面均勻打光（mach-light.js）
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

// ---------- 飛控外殼：和無人機頁同一個模型（js/drone/quad-model.js），拆下來放在電路板旁 ----------
const caseG = new THREE.Group(); caseG.position.set(0, 0.7, -4.9); caseG.visible = false; fcRoot.add(caseG);
let caseTried = false;
function loadCase() {
  if (caseTried) return; caseTried = true;
  setTimeout(() => {
    try {
      const src = quadGroup(), ms = [], hold = new THREE.Group(); src.traverse(o => { if (o.isMesh && o.userData.kase) ms.push(o); });
      ms.forEach(o => { hold.add(o); o.material = toon('#' + o.material.color.getHexString()); if (o.userData.line) o.add(new THREE.Mesh(o.geometry, outlineMat)); });
      hold.scale.setScalar(100); hold.position.y = -3.2; hold.rotation.y = -Math.PI / 2; caseG.add(hold);   // m → 1 單位 = 10 mm；機頭（−z）轉到機體 x
    } catch (e) { console.warn('外殼模型建立失敗', e); }
  }, 50);
}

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
const REFS = refs(['TDK InvenSense, ICM-42688-P Datasheet, DS-000347；TE Connectivity, MS5611-01BA03 Datasheet.', 'V. Kaajakari, <i>Practical MEMS</i>, Small Gear Publishing, 2009, Ch. 19–20（加速度計、陀螺儀）。', 'R. Mahony, T. Hamel, J.-M. Pflimlin, “Nonlinear Complementary Filters on the Special Orthogonal Group,” <i>IEEE TAC</i>, 53(5), 2008.', 'PX4 User Guide, “Sensor and Estimator Tuning,” “Filter/Control Latency Tuning.”']);
const STEPS = [
  { t: '板子上的感測器', html: () => step({
    p: ['拆開飛控的外殼，電路板上有幾顆米粒大的黑色晶片。它們每秒量上千次，告訴處理器機身斜了多少、轉多快、飛多高。',
      '陀螺儀量轉多快，加速度計量往哪邊歪，兩個做在同一顆晶片裡，叫 <b>IMU</b>。旁邊貼黃色泡棉的是氣壓計，用氣壓猜高度。指北用的磁力計放在 GPS 模組裡，離電源線遠一點才準。'],
    notes: '<table class="steps"><tr><th>感測器</th><th>型號</th><th>量什麼</th></tr><tr><td>陀螺儀、加速度計</td><td>ICM-42688-P、BMI055</td><td>轉多快、往哪邊歪</td></tr><tr><td>氣壓計</td><td>MS5611</td><td>氣壓，換算成高度</td></tr><tr><td>磁力計</td><td>IST8310</td><td>地球磁場，換算成方向</td></tr></table>' + list(['IMU 有兩顆，廠牌不同。一顆壞掉或被振動弄亂時，飛控可以改信另一顆。', '泡棉擋住槳吹來的風和光線，MS5611 照到光讀數會跑掉。', '紅、綠、藍箭頭是機身的前、右、下，飛控裡的角度都照這三個方向算。']), src: REFS }) },
  { t: '加速度計', html: () => step({
    p: ['手上提一個用橡皮筋吊著的重物，走路一加速，重物就往後甩。加速度計裡面也有這樣一小塊，用矽做的細彈簧撐著，兩旁有一排梳子狀的電極，專門量它偏了多少。',
      '把板子傾斜看看。重力把小方塊往低的一邊拉，偏的量就對應傾斜的角度，所以靜止的時候，它能分辨哪邊是下面。飛機加速時多了別的力，光靠它就會看錯。'],
    act: ctl('s-tilt', '傾斜角度', -90, 90, 1),
    out: res([['r-fx', '讀到的加速度'], ['r-x', '小方塊偏了']]),
    calc: fx(`x = f ÷ ω<sub>0</sub>²，f<sub>x</sub> = g · sin ${T('s-tilt', 'θ')}`, 'c-ax') + fx('ΔC ÷ C<sub>0</sub> ≈ 2x ÷ d，θ = atan2(f<sub>x</sub>, −f<sub>z</sub>)', 'c-dc') + res([['r-dc', '電容變化'], ['r-res', '分得出的最小值']]) + gloss([['f', '比力（specific force，m/s²）：加速度減去重力。靜止時讀到 1 g 朝上。'], ['ω<sub>0</sub>', `彈簧和小方塊的共振頻率，2π × ${MEMS.fa / 1000} kHz（估計值）。`], ['d', `電極的間隙，${MEMS.gap * 1e6} µm（估計值）。`], ['C', '電極之間的電容，間隙改變時跟著變。']]),
    notes: list(['真正的位移只有幾奈米，畫面放大了約一億倍。', '這種在矽晶片上刻出來、會動的小零件叫 MEMS。', '藍箭頭是重力，紅箭頭是讀到的值，兩個方向相反。']), src: REFS }) },
  { t: '陀螺儀', html: () => step({
    p: ['老式的陀螺儀裡有個高速旋轉的輪子，晶片裡沒有。它讓一小塊矽一直來回抖動，每秒兩萬多次。機身一轉，抖動中的小塊會被推向側面，轉得快就推得多。',
      '拉動轉速，藍色那塊開始往旁邊擺，紅色箭頭就是推它的力，叫<b>科氏力</b>（Coriolis force）。站在旋轉的遊樂設施上往前走，身體會被帶歪，也是這個力。量側面擺多大，就知道機身轉多快。'],
    act: ctl('s-rate', '機身轉多快', -500, 500, 5),
    out: res([['r-fc', '側推的力'], ['r-y', '往旁邊擺了']]),
    calc: fx(`F = −2m (${T('s-rate', 'Ω')} × v)，v<sub>最大</sub> = 2π f<sub>d</sub> A<sub>d</sub>`, 'c-cor') + fx('y = F ÷ k，k = m (2π f<sub>s</sub>)²', 'c-y') + res([['r-v', '抖動的最高速度'], ['r-gres', '分得出的最小值']]) + gloss([['m', `小塊的質量，${MEMS.m} kg（估計值）。`], ['f<sub>d</sub>', `抖動頻率，${MEMS.fd / 1000} kHz（估計值）。`], ['A<sub>d</sub>', `抖動幅度，${MEMS.Ad * 1e6} µm（估計值）。`], ['f<sub>s</sub>', `側面的共振頻率，${MEMS.fs / 1000} kHz（估計值）。`]]),
    notes: list(['側面只擺零點幾奈米。晶片把兩個方向的頻率調得接近，利用共振把訊號放大。', `最快量到每秒 ${IMU.gFS} 度，特技翻滾可以超過每秒 1000 度。`]), src: REFS }) },
  { t: '漂移', html: () => step({
    p: ['板子放在桌上沒有動，陀螺儀的讀數卻常常不是零，可能每秒多出 0.3 度。這點誤差叫<b>偏差</b>（bias）。飛控把轉速一直加起來算角度，過了一分鐘，就以為自己已經斜了 18 度。',
      '左邊的板子其實完全沒動，歪掉的是它自己的想像。加速度計剛好相反，不會一直累積，可是一有振動就亂跳。飛控得兩個一起用，下一步來看怎麼合。'],
    act: ctl('s-bias', '陀螺儀的偏差', 0, 1, 0.01) + ctl('s-aoff', '加速度計的偏差', 0, 50, 1),
    out: chart('cv-drift', 160, '角度誤差隨時間累積') + legend([['#d9480f', '偏差累積出來的角度'], ['#8e6bd8', '雜訊的範圍', 1]]),
    calc: fx(`θ<sub>誤差</sub>(t) = ${T('s-bias', 'b')} · t ± 3 N √t`, 'c-drift') + fx(`δθ = asin(${T('s-aoff', 'b<sub>a</sub>')} ÷ g)`, 'c-aoff') + res([['r-d60', '60 秒後的誤差'], ['r-arw', '其中雜訊'], ['r-atilt', '加速度計看錯的角度']]) + gloss([['N', `雜訊密度，${IMU.gN} °/s/√Hz。`], ['b<sub>a</sub>', '加速度計的偏差，單位 mg（千分之一的重力）。']]),
    notes: list([`規格書寫的最大偏差：陀螺儀 ±${IMU.zro} °/s、加速度計 ±${IMU.aOff * 1000} mg。`, '偏差會隨溫度變。飛控開機時要放平不動，就是在量這個偏差，飛行中還會繼續修。', '3D 畫面把角度放大 3 倍。']), src: REFS }) },
  { t: '合起來猜角度', html: () => step({
    p: ['陀螺儀反應快，但是時間久了會跑掉。加速度計短時間亂跳，長時間平均下來卻是對的。飛控主要聽陀螺儀，每次再往加速度計的答案靠過去一點點，這種做法叫<b>互補濾波</b>。',
      '圖上的灰線是加速度計，紫線是陀螺儀，橘線是合起來的結果，幾乎貼著真正的角度。把權重往 1 拉，它更相信陀螺儀，曲線平滑，可是偏差也修得慢。'],
    act: ctl('s-alpha', '多相信陀螺儀', 0.9, 0.999, 0.001) + ctl('s-an', '振動有多大', 0, 10, 0.5),
    out: chart('cv-fuse', 180, '三種角度比較') + legend([['#17202b', '真正的角度'], ['#ced4da', '加速度計'], ['#8e6bd8', '陀螺儀'], ['#d9480f', '合起來']]),
    calc: fx(`θ<sub>新</sub> = ${T('s-alpha', 'α')} (θ<sub>舊</sub> + ω Δt) + (1 − α) θ<sub>加速度計</sub>`, 'c-cf') + fx('τ = α Δt ÷ (1 − α)', 'c-tau') + res([['r-rfu', '合起來平均差'], ['r-racc', '只用加速度計'], ['r-rgy', '只用陀螺儀'], ['r-tau', '時間常數 τ']]) + gloss([['ω', '陀螺儀量到的轉速。'], ['Δt', '更新一次的時間，這裡每秒 250 次。'], ['τ', '比 τ 慢的變化信加速度計，比 τ 快的信陀螺儀。']]),
    notes: list(['陀螺儀的偏差用上一步的設定。', '真的飛控用卡爾曼濾波器，把 GPS、氣壓、磁力也一起合進來，並且自動決定該相信誰，見<a class="lk" href="#control" data-goto="control:7">飛行控制</a>。']), src: REFS }) },
  { t: '用氣壓猜高度', html: () => step({
    p: ['坐高鐵進隧道或搭電梯，耳朵會悶，因為外面的氣壓變了。氣壓計裡也有一片小耳膜，是蓋在真空小盒上的矽薄膜。氣壓高，薄膜就被壓得彎一點，邊緣的電阻跟著改變。',
      '往上拉高度，薄膜慢慢彈回來。在平地每升高 1 公尺，氣壓只少 0.12 hPa，晶片還是分得出十幾公分的差別。天氣一變氣壓也會變，所以起飛前先把當時的高度當成零。'],
    act: ctl('s-h', '海拔高度', 0, 3000, 10),
    out: res([['r-p', '氣壓'], ['r-dpm', '每升高 1 m 少了']]),
    calc: fx(`p = p<sub>0</sub> (1 − ${T('s-h', 'h')} ÷ 44330)<sup>5.255</sup>`, 'c-p') + fx('Δh ≈ −Δp ÷ (ρ g)', 'c-dh') + res([['r-rho', '空氣密度'], ['r-hres', '分得出的高度']]) + gloss([['p<sub>0</sub>', '海平面的標準氣壓，1013.25 hPa。'], ['ρ', '空氣密度（kg/m³）。']]),
    notes: list(['槳吹的風、飛得快、靠近地面，都會讓讀數跑掉，所以要貼泡棉、外殼的孔也要挑位置。', '晶片同時量溫度，用來修正電阻受熱的變化。']), src: REFS }) },
  { t: '指北的敵人', html: () => step({
    p: ['磁力計像指南針，靠地球的磁場找北邊。電線通了電，<a href="#magnet" data-goto="magnet:1">周圍也會冒出磁場</a>，大電流的電池線靠近一點，指針就被拉歪，飛控以為機頭偏了，會往錯的方向修。',
      '把電線拉近、把電流調大，看紫色箭頭怎麼偏。改成正負線並排，兩條線的磁場方向相反，大半互相抵消。所以 GPS 和磁力計要離電源線遠遠的，紅黑線也要貼在一起走。'],
    act: ctl('s-I', '電線的電流', 0, 120, 1) + ctl('s-r', '離磁力計多遠', 2, 30, 1) + `<div class="ctl"><label>走線</label>${seg('s-pair', [[0, '只有一條'], [1, '正負並排']], ss.pair)}</div>`,
    out: res([['r-psi', '方向最多偏'], ['r-bw', '電線的磁場']]),
    calc: fx(`B<sub>一條</sub> = μ<sub>0</sub> ${T('s-I', 'I')} ÷ (2π ${T('s-r', 'r')})，B<sub>並排</sub> ≈ μ<sub>0</sub> I d ÷ (2π r²)`, 'c-bw') + fx('ψ = atan(B<sub>線</sub> ÷ H<sub>地</sub>)', 'c-psi') + res([['r-ratio', '和地磁的比例']]) + gloss([['μ<sub>0</sub>', '4π × 10⁻⁷ T·m/A。'], ['d', '正負線相距 5 mm。'], ['H<sub>地</sub>', `地磁的水平部分，臺灣約 ${HEARTH * 1e6} µT（估計值）。`]]),
    notes: list(['藍箭頭是地磁，橘箭頭是電線的磁場，紫箭頭是兩個加起來的結果。', '機身上的鐵螺絲也會影響，不過大小固定，起飛前拿著飛機轉幾圈校正就能扣掉。電流造成的干擾會隨油門變，校正抓不到。']), src: REFS }) },
  { t: '振動與濾波', html: () => step({
    p: ['馬達和槳轉起來，整台飛機都在抖，感測器也跟著抖。抖動的頻率很固定，懸停時每秒一百多次。飛控會把太快的變化削掉，叫低通濾波，再對準馬達的頻率挖一個洞，叫<b>陷波</b>（notch）。',
      '把截止頻率往下拉，振動變乾淨了，可是訊號也變慢，飛控會晚一點才知道機身歪了。所以先從減振做起，用軟墊托住飛控、換掉缺角的槳，濾波就可以少用一點。'],
    act: ctl('s-fc', '低通截止頻率', 10, 200, 1) + `<div class="ctl"><label>陷波</label>${seg('s-notch', [[0, '關'], [1, '開']], ss.notch)}</div>` + `<div class="ctl"><label>減振軟墊</label>${seg('s-damp', [[0, '無'], [1, '有']], ss.damp)}</div>`,
    top: true, out: chart('cv-vib', 170, '振動頻譜') + legend([['#ced4da', '原來的振動'], ['#d9480f', '濾過之後'], ['#2f9e44', '控制用得到的範圍', 1]]),
    calc: fx(`|H| = 1 ÷ √(1 + (f ÷ ${T('s-fc', 'f<sub>c</sub>')})⁴)，φ = atan2(√2 x, 1 − x²)`, 'c-lp') + fx('f<sub>馬達</sub> = n ÷ 60，f<sub>槳葉</sub> = 2 f<sub>馬達</sub>', 'c-fm') + res([['r-fm', '懸停馬達頻率'], ['r-att', '馬達振動剩下'], ['r-lag', '訊號晚了'], ['r-ph', '10 Hz 時的相位延遲']]) + gloss([['f<sub>c</sub>', '截止頻率；PX4 參數 IMU_GYRO_CUTOFF，預設 40 Hz。'], ['x', 'f ÷ f<sub>c</sub>。'], ['φ', '相位延遲（°）。']]),
    notes: list(['馬達轉速一直在變，陷波要跟著移動。電變如果能回報轉速，就能對得很準。', '軟墊只隔得掉快的振動，慢的反而會放大。圖中軟墊共振頻率取 30 Hz（估計值）。', '陷波最深取 −30 dB（估計值）。']), src: REFS }) },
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
  () => [['Pixhawk 6C Mini 外殼', [0, 1.75, -4.9]], ['拆開後的電路板（示意）', [-2.4, 0.5, 1.9]], ['STM32H743 處理器', wp(mcu, 0, 0.1, 0)], ['ICM-42688-P', wp(icm, 0, 0.1, 0)], ['BMI055', wp(bmi, 0, 0.1, 0)], ['MS5611 氣壓計', wp(foam, 0, 0.15, 0)], ['x 前', wp(fc, 2.4, 0.3, 0), 'x'], ['y 右', wp(fc, 0, 0.3, 2.0)], ['z 下', wp(fc, 0, -1.0, 0)]],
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
  const k = ss.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'sensor', here: '感測器', steps: STEPS.map(s => s.t), k, go, prev: ['pm', '分電板', { step: 5 }], next: ['control', '飛行控制'] });
  bind([['s-tilt', 'tilt'], ['s-rate', 'rate'], ['s-bias', 'bias'], ['s-aoff', 'aoff'], ['s-alpha', 'alpha'], ['s-an', 'an'], ['s-h', 'h'], ['s-I', 'I'], ['s-r', 'r'], ['s-fc', 'fc']], ss, update);
  segBind('s-pair', ss, 'pair', update); segBind('s-notch', ss, 'notch', update); segBind('s-damp', ss, 'damp', update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { ss.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); }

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
