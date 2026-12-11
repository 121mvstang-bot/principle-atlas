// 原理圖鑑｜無人機 11 相機與雲台
// 原點是機身下方的雲台：偏航（yaw）→ 滾轉（roll）→ 俯仰（pitch）三軸，最內層是相機；相機鏡頭朝 +x。
// 相機前方畫出視野錐（view frustum），遠處放幾棵樹與房子當參考。說明欄的「預覽」是 2D 畫布模擬的相機畫面。
// 1 單位 = 10 mm。換步驟只移動鏡頭、開關圖層。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1200';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1200';

const $ = id => document.getElementById(id);
const canvas = $('camcanvas'), stage = canvas.parentElement, info = $('caminfo');
const active = () => document.body.dataset.view === 'camera';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

// ---------- 規格 ----------
// 感光元件尺寸（mm）：Image sensor format 常用規格
const SENS = { s23: ['1/2.3 吋', 6.17, 4.55], s1: ['1 吋', 13.2, 8.8], s43: ['4/3 吋', 17.3, 13.0], ff: ['全片幅', 36, 24] };
const EV_SCENE = 13;   // 陰天戶外的曝光值（EV100，估計值）
const ss = { step: 0, sens: 's1', f: 9, shut: 'roll', tr: 20, vf: 120, damp: 0, t: 500, iso: 100, N: 4, gon: 1, bp: 15, br: 0, kp: 6, gust: 1, cam: 'air' };

// 每一步的等級、白話與先備（js/core/prereq.js 的 ADV.layer 讀這張表）
if (window.LAYERS) window.LAYERS.camera = [
  { lv: 'b', pre: [], easy: '鏡頭把光聚到感光元件上。感光元件越大、焦距越短，拍到的範圍越寬。' },
  { lv: 'b', pre: [], easy: '多數相機不是一次拍下整張畫面，而是由上往下一列一列讀出。讀的期間相機在抖，每一列就錯開一點，畫面像果凍一樣晃。' },
  { lv: 'b', pre: [], easy: '快門開多久、光圈開多大、感光度調多高，三者一起決定畫面亮度。每一項都有代價：模糊、景深變淺或雜訊。' },
  { lv: 'b', pre: ['step'], easy: '雲台用小感測器量相機歪了多少，再用三顆無刷馬達往反方向轉回去，讓相機一直保持水平。' },
  { lv: 'b', pre: [], easy: 'FPV 相機給飛手即時看，要快；空拍相機負責錄影，要清楚。兩者的取捨完全不同。' },
];

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
evenLights(scene);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 4; controls.maxDistance = 160;
limitZoom(controls, canvas);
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
const cyl = (r, h, n = 28) => new THREE.CylinderGeometry(r, r, h, n);
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
const bar = (par, a, b, r, color) => {   // 兩點之間的方管
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const m = M(box(r, L, r), color); m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); par.add(m); return m;
};

// ---------- 地面與參考物 ----------
const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48), toon('#e9f0e4')); ground.rotation.x = -Math.PI / 2; ground.position.y = -14; scene.add(ground);
const props = new THREE.Group(); scene.add(props);
for (const [x, z, s] of [[36, -14, 1.2], [40, 9, 1.5], [46, -2, 1.1], [33, 18, 1.0], [50, -20, 1.4], [30, -26, 1.1]]) {
  put3(props, M(cyl(0.5 * s, 4 * s, 10), '#8d6e63'), x, -14 + 2 * s, z);
  put3(props, M(new THREE.ConeGeometry(2.4 * s, 6 * s, 14), '#69a35a'), x, -14 + 6.5 * s, z);
}
const house = new THREE.Group(); house.position.set(42, -14, 0); props.add(house);
put3(house, M(box(7, 5, 8), '#f1e3c8'), 0, 2.5, 0);
const roof = M(new THREE.ConeGeometry(6.4, 3.4, 4), '#c0533a'); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.25); put3(house, roof, 0, 6.7, 0);

// ---------- 機身（上方）與雲台 ----------
const bodyG = new THREE.Group(); scene.add(bodyG);
put3(bodyG, M(box(16, 0.7, 12), '#3d4450'), 0, 3.2, 0);
for (const s of [-1, 1]) for (const t of [-1, 1]) { const a = bar(bodyG, [0, 3.2, 0], [s * 13, 3.2, t * 13], 0.9, '#2b2f36');
  put3(bodyG, M(cyl(1.6, 1.6), '#868e96'), s * 13, 4.2, t * 13); }
put3(bodyG, M(box(6, 0.4, 6), '#ced4da'), 0, 1.9, 0);                       // 減震板
for (const [x, z] of [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]]) put3(bodyG, M(new THREE.SphereGeometry(0.55, 14, 10), '#7048e8'), x, 2.5, z);
const yawG = new THREE.Group(); yawG.position.set(0, 1.2, 0); bodyG.add(yawG);
const mot = c => M(cyl(1.2, 1.0), c);
const yawM = put3(yawG, mot('#495057'), 0, 0, 0);
bar(yawG, [0, -0.6, 0], [-4.6, -0.6, 0], 0.7, '#adb5bd'); bar(yawG, [-4.6, -0.6, 0], [-4.6, -4.4, 0], 0.7, '#adb5bd');
const rollG = new THREE.Group(); rollG.position.set(-4.6, -5, 0); yawG.add(rollG);
const rollM = mot('#495057'); rollM.rotation.z = Math.PI / 2; put3(rollG, rollM, 0.3, 0, 0);
bar(rollG, [0.9, 0, 0], [0.9, 0, 3.0], 0.7, '#adb5bd'); bar(rollG, [0.9, 0, 3.0], [4.6, 0, 3.0], 0.7, '#adb5bd');
const pitchG = new THREE.Group(); pitchG.position.set(4.6, 0, 2.5); rollG.add(pitchG);
const pitchM = mot('#495057'); pitchM.rotation.x = Math.PI / 2; pitchG.add(pitchM);
const camG = new THREE.Group(); camG.position.set(0, 0, -2.5); pitchG.add(camG);
put3(camG, M(box(3.2, 2.6, 3.4), '#2b2f36'), 0, 0, 0);
const imuChip = put3(camG, M(box(0.8, 0.2, 0.8), '#f08c00'), -0.6, 1.4, 0);   // 雲台 IMU
const lensG = new THREE.Group(); lensG.position.x = 1.6; camG.add(lensG);
const lens = M(new THREE.CylinderGeometry(1, 1, 1, 28), '#495057'); lens.rotation.z = -Math.PI / 2; lensG.add(lens);
const glass = M(new THREE.CircleGeometry(0.8, 28), toon('#4dabf7', { side: THREE.DoubleSide }), false); glass.rotation.y = Math.PI / 2; lensG.add(glass);
// 光圈葉片（第 3 步）：環的內徑隨 f 值變化
const iris = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.95, 36), toon('#17202b', { side: THREE.DoubleSide })); iris.rotation.y = Math.PI / 2; lensG.add(iris);
let irisN = 0;
// 感光元件（爆炸圖：拉到相機後方並放大 3 倍）
const sensor = M(box(0.12, 1, 1), '#2f9e44'); sensor.position.set(0.45, 4.6, 0); camG.add(sensor);
const sensFrame = M(box(0.05, 1, 1), toon('#d0d7de', { transparent: true, opacity: 0.6 }), false); sensFrame.position.set(0.35, 4.6, 0); camG.add(sensFrame);
const sensLink = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.4, 1.4, 0), new THREE.Vector3(0.4, 3.4, 0)]), new THREE.LineDashedMaterial({ color: '#2f9e44', dashSize: 0.3, gapSize: 0.2 })); sensLink.computeLineDistances(); camG.add(sensLink);

// FPV 相機（第 5 步）：機頭的小方塊，固定上仰 25°
const fpvG = new THREE.Group(); fpvG.position.set(8.6, 3.2, 0); bodyG.add(fpvG);
const fpvTilt = new THREE.Group(); fpvTilt.rotation.z = 25 * D2R; fpvG.add(fpvTilt);
fpvTilt.add(M(box(1.9, 1.9, 1.9), '#e03131'));
const fpvLens = M(cyl(0.7, 0.8), '#2b2f36'); fpvLens.rotation.z = -Math.PI / 2; fpvLens.position.x = 1.2; fpvTilt.add(fpvLens);

// ---------- 視野錐 ----------
const FR = 34;   // 視野錐長度（單位）
function makeFrustum(color) {
  const g = new THREE.Group();
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color })); g.add(lines);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  plane.rotation.y = Math.PI / 2; g.add(plane);
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#2f9e44', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  scan.rotation.y = Math.PI / 2; g.add(scan); scan.visible = false;
  g.userData = { lines, plane, scan, hw: 1, hh: 1 };
  return g;
}
function setFrustum(g, hf, vf, L = FR, x0 = 0) {
  const hw = L * Math.tan(hf / 2), hh = L * Math.tan(vf / 2), a = g.userData.lines.geometry.attributes.position.array;
  const C = [[L, hh, hw], [L, hh, -hw], [L, -hh, -hw], [L, -hh, hw]], P = [];
  C.forEach(c => P.push([x0, 0, 0], c));
  for (let i = 0; i < 4; i++) P.push(C[i], C[(i + 1) % 4]);
  P.forEach((p, i) => a.set(p, i * 3)); g.userData.lines.geometry.attributes.position.needsUpdate = true; g.userData.lines.geometry.computeBoundingSphere();
  g.userData.plane.position.x = L; g.userData.plane.scale.set(2 * hw, 2 * hh, 1);
  g.userData.scan.position.x = L - 0.05; g.userData.scan.scale.set(2 * hw, Math.max(0.15, hh * 0.04), 1);
  Object.assign(g.userData, { hw, hh, L });
}
// 雲台步驟：相機視線（橘）與水平參考線（灰虛線）
const aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(1.8, 0, 0), new THREE.Vector3(16, 0, 0)]), new THREE.LineBasicMaterial({ color: '#d9480f' })); camG.add(aimLine);
const horiz = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-6, 0, 0), new THREE.Vector3(16, 0, 0)]), new THREE.LineDashedMaterial({ color: '#868e96', dashSize: 0.6, gapSize: 0.4 })); horiz.computeLineDistances(); scene.add(horiz);
const frust = makeFrustum('#1c7ed6'); frust.position.x = 2.2; camG.add(frust);
const frustFpv = makeFrustum('#e03131'); frustFpv.position.x = 1.6; fpvTilt.add(frustFpv);

// ---------- 計算 ----------
const fov = (s, f) => { const [, w, h] = SENS[s]; return { h: 2 * Math.atan(w / 2 / f), v: 2 * Math.atan(h / 2 / f), d: Math.hypot(w, h) }; };
const exposure = () => { const evSet = Math.log2(ss.N * ss.N * ss.t) - Math.log2(ss.iso / 100); return { evSet, stops: EV_SCENE - evSet }; };   // t 以 1/秒 輸入
const tSec = () => 1 / ss.t;
const T_OPTS = [8, 15, 30, 60, 125, 250, 500, 1000, 2000, 4000], ISO_OPTS = [100, 200, 400, 800, 1600, 3200, 6400], N_OPTS = [1.8, 2.8, 4, 5.6, 8, 11];
// 雲台模擬：機身姿態（目標＋陣風）→ 理想的馬達角度 → 依剛性 kp 的二階追隨（PD）
const SIM = { body: new THREE.Euler(), joint: [0, 0, 0], jv: [0, 0, 0], hist: [], t: 0 };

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
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
// 以索引滑桿選離散值（快門、ISO、光圈）
function bindIdx(id, opts, key, cb) { const el = q(id); if (!el) return; el.value = Math.max(0, opts.indexOf(ss[key])); el.addEventListener('input', () => { ss[key] = opts[+el.value]; cb(); }); }
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, dpr, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) { g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]); }
}

// ---------- 預覽畫面（2D 模擬） ----------
// 場景以「方位角、仰角（度）」描述，依視角投影到畫布；fish = 等距魚眼（FPV 廣角）
const offs = [0, 1, 2].map(() => document.createElement('canvas'));
function proj(az, el, w, h, H, V, fish) {
  if (fish) return [w / 2 + az * D2R / (H / 2) * w / 2, h / 2 - el * D2R / (V / 2) * h / 2];
  return [w / 2 + Math.tan(az * D2R) / Math.tan(H / 2) * w / 2, h / 2 - Math.tan(el * D2R) / Math.tan(V / 2) * h / 2];
}
function drawBg(g, w, h, H, V, fish) {
  const P = (a, e) => proj(a, e, w, h, H, V, fish);
  const sky = g.createLinearGradient(0, 0, 0, h / 2); sky.addColorStop(0, '#8ec5ff'); sky.addColorStop(1, '#dceeff');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9db4a0'; g.beginPath(); g.moveTo(...P(-85, 0));
  for (let a = -85; a <= 85; a += 3) g.lineTo(...P(a, 2.5 + 2.2 * Math.sin(a * 0.11) + 1.2 * Math.sin(a * 0.31 + 1)));
  g.lineTo(...P(85, 0)); g.closePath(); g.fill();
  const [, hy] = P(0, 0); g.fillStyle = '#b9d38f'; g.fillRect(0, hy, w, h - hy);
  g.strokeStyle = '#8fb26a'; g.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(...P(i * 2.2, 0)); g.lineTo(...P(Math.atan(i * 0.9) / D2R * 1.6, -60)); g.stroke(); }
  for (const [a, s] of [[-34, 0.8], [-27, 0.6], [30, 0.7], [38, 0.9], [-50, 0.7], [52, 0.6]]) {
    const [x0, y0] = P(a, -0.4), [x1, y1] = P(a + 1.6 * s, 5 * s); const r = Math.abs(x1 - x0);
    g.fillStyle = '#6d8f5a'; g.beginPath(); g.arc(x0, y1, r, 0, TAU); g.fill();
    g.fillStyle = '#7a5a48'; g.fillRect(x0 - r * 0.15, y1, r * 0.3, y0 - y1); }
}
function drawFg(g, w, h, H, V, fish, tt, blurPx) {
  const P = (a, e) => proj(a, e, w, h, H, V, fish);
  // 房子
  const [hx0, hy0] = P(-5, -4), [hx1, hy1] = P(5, 3), [rx, ry] = P(0, 7);
  g.fillStyle = '#f1e3c8'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.fillRect(hx0, hy1, hx1 - hx0, hy0 - hy1); g.strokeRect(hx0, hy1, hx1 - hx0, hy0 - hy1);
  g.fillStyle = '#c0533a'; g.beginPath(); g.moveTo(hx0 - 4, hy1); g.lineTo(rx, ry); g.lineTo(hx1 + 4, hy1); g.closePath(); g.fill(); g.stroke();
  const [dx0, dy0] = P(-1, -4), [dx1, dy1] = P(1, -0.5); g.fillStyle = '#7a5a48'; g.fillRect(dx0, dy1, dx1 - dx0, dy0 - dy1);
  // 電線桿（直線最容易看出果凍效應）
  g.strokeStyle = '#495057';
  for (const a of [-18, 15]) { const [x, y0] = P(a, -14), [, y1] = P(a, 12); g.lineWidth = Math.max(2, w * 0.008); g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
    const [xa, ya] = P(a - 2, 10), [xb] = P(a + 2, 10); g.lineWidth = 2; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, ya); g.stroke(); }
  // 行駛中的車：快門期間的位移畫成多張半透明疊影（動態模糊）
  const az = ((tt * 6) % 90) - 45, n = Math.max(1, Math.min(14, Math.round(blurPx / 2)));
  for (let k = 0; k < n; k++) {
    const off = n > 1 ? (k / (n - 1) - 0.5) * blurPx : 0;
    g.globalAlpha = n > 1 ? Math.min(1, 1.8 / n) : 1;
    const [cx0, cy0] = P(az - 3, -9), [cx1, cy1] = P(az + 3, -6.5);
    g.fillStyle = '#1c7ed6'; g.fillRect(cx0 + off, cy1, cx1 - cx0, cy0 - cy1);
    g.fillStyle = '#17202b'; const r = (cy0 - cy1) * 0.3; for (const fx_ of [0.25, 0.75]) { g.beginPath(); g.arc(cx0 + off + (cx1 - cx0) * fx_, cy0, r, 0, TAU); g.fill(); }
  }
  g.globalAlpha = 1;
}
function preview() {
  const cv = q('cv-prev'); if (!cv || !cv.offsetParent) return;
  const c = prep(cv); if (!c) return; const { g, w, h, dpr } = c;
  const st = ss.step, fpv = st === 4 && ss.cam === 'fpv';
  let H, V; if (fpv) { H = 150 * D2R; V = 110 * D2R; } else { const F = fov(ss.sens, ss.f); H = F.h; V = F.v; }
  const ex = exposure(), bright = st === 2 ? Math.pow(2, ex.stops) : 1;
  const ang = 20 * D2R;   // 車的角速度（rad/s，估計值：20 m/s、距離約 60 m）
  const blurPx = st === 2 ? ang * tSec() / H * w : fpv ? 2 : 0;
  const bgBlur = st === 2 ? Math.min(8, 10 / ss.N) : 0;
  const W = Math.round(w * dpr), Hh = Math.round(h * dpr);
  offs.forEach(o => { if (o.width !== W || o.height !== Hh) { o.width = W; o.height = Hh; } });
  const [ob, of_, oc] = offs.map(o => { const x = o.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); return x; });
  drawBg(ob, w, h, H, V, fpv); drawFg(of_, w, h, H, V, fpv, tt, blurPx);
  oc.setTransform(1, 0, 0, 1, 0, 0);
  const b = Math.max(0.04, Math.min(5, bright));
  oc.filter = `brightness(${b}) blur(${bgBlur * dpr}px)`; oc.drawImage(offs[0], 0, 0);
  oc.filter = `brightness(${b})`; oc.drawImage(offs[1], 0, 0); oc.filter = 'none';
  // ISO 雜訊：感光度越高，隨機亮點越多
  if (st === 2 && ss.iso > 100) { const n = Math.round((ss.iso / 100) * W * Hh / 2200);
    for (let i = 0; i < n; i++) { const v = Math.random() * 255 | 0; oc.fillStyle = `rgba(${v},${v},${v},0.55)`; oc.fillRect(Math.random() * W, Math.random() * Hh, dpr * 1.5, dpr * 1.5); } }
  if (fpv) { oc.fillStyle = 'rgba(255,255,255,0.9)'; oc.font = `${11 * dpr}px IBM Plex Mono, monospace`; oc.fillText('12.4V  ▲ 32m', 8 * dpr, 16 * dpr); oc.strokeStyle = 'rgba(255,255,255,0.85)'; oc.lineWidth = dpr; oc.beginPath(); oc.moveTo(W / 2 - 14 * dpr, Hh / 2); oc.lineTo(W / 2 + 14 * dpr, Hh / 2); oc.stroke(); }
  // 讀出：滾動快門每一列在不同時間曝光；全域快門整張同時
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vib = st === 1, A = vib ? (ss.damp ? 0.012 : 0.06) * w * dpr : 0, band = Math.max(2, Math.round(2 * dpr)), t0 = jt;
  for (let y = 0; y < Hh; y += band) {
    const tRow = ss.shut === 'roll' ? t0 + (y / Hh) * ss.tr / 1000 : t0;
    const dx = A * Math.sin(TAU * ss.vf * tRow);
    g.drawImage(offs[2], 0, y, W, band, dx, y, W, band);
  }
}
let jt = 0;   // 預覽畫面「拍照」的時間

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>Wikipedia, “Image sensor format”（感光元件尺寸表）。</li><li>C.-K. Liang, L.-W. Chang, H. H. Chen, “Analysis and Compensation of Rolling Shutter Effect,” <i>IEEE Trans. Image Processing</i>, 17(8), 2008.</li><li>S. F. Ray, <i>Applied Photographic Optics</i>, 3rd ed., Focal Press, 2002（曝光、景深）。</li><li>M. K. Masten, “Inertially Stabilized Platforms for Optical Imaging Systems,” <i>IEEE Control Systems Magazine</i>, 28(1), 2008.</li><li>ISO 2720:1974（曝光值 EV 的定義）。</li></ul>`;
const prevBox = (lbl) => `<canvas id="cv-prev" class="anim" style="height:190px" aria-label="${lbl}"></canvas>`;
const STEPS = [
  { t: '感光元件與鏡頭', s: '視角', html: () => `
    <p>鏡頭把景物的光聚焦在感光元件（image sensor）上。感光元件的寬度和鏡頭的焦距（focal length）一起決定視角（field of view）。焦距越長，視角越窄，畫面像被放大。</p>
    ${prevBox('相機預覽畫面')}
    <div class="ctl"><label>感光元件尺寸</label>${seg('c-sens', Object.entries(SENS).map(([k, v]) => [k, v[0]]), ss.sens)}</div>
    ${ctl('c-f', '焦距', 2, 50, 0.5)}
    ${res([['r-hfov', '水平視角', '2 atan(w ÷ 2f)'], ['r-eq', '35 mm 等效焦距', 'f × 43.3 ÷ 對角線'], ['r-cov', '離地 100 m 拍到的寬度', '2 × 100 × tan(視角 ÷ 2)'], ['r-vfov', '垂直視角', '2 atan(h ÷ 2f)'], ['r-gsd', '地面解析度（5472 px 寬）', '覆蓋寬度 ÷ 像素數']])}
    ${fx('θ<sub>H</sub> = 2 atan(w ÷ 2f)，f<sub>eq</sub> = f × 43.3 ÷ d', 'c-fov')}
    ${gloss([['感光元件（image sensor，mm）', '把光轉成電訊號的晶片；尺寸寫成寬 w × 高 h。'], ['焦距（focal length，mm）', '鏡頭光學中心到感光元件的距離（對焦在無限遠時）。'], ['視角（field of view，°）', '相機看得到的角度範圍。'], ['等效焦距（35 mm equivalent，mm）', '換算成全片幅（對角線 43.3 mm）時，視角相同的焦距。'], ['地面解析度（ground sample distance，cm/px）', '一個像素對應地面多寬。']])}
    <ul class="simple small"><li>3D 中藍色的錐是視野錐（view frustum）。焦距拉長，錐變窄，鏡筒也變長。</li><li>相機後方綠色方塊是感光元件，放大 3 倍拉出來畫。</li><li>同樣的視角，大的感光元件需要較長的焦距；大元件收光多，暗處雜訊較少。</li><li>空拍相機常見 1 吋元件配約 9 mm 鏡頭，等效約 24 mm 廣角（估計值）。</li></ul>` },
  { t: '快門與果凍效應', s: '果凍', html: () => `
    <p>多數 CMOS 感光元件用滾動快門（rolling shutter）：一列一列由上往下讀出，讀完整張要十幾毫秒。這段時間裡，馬達和槳讓相機高頻振動，每一列拍到的位置不同，直線變成波浪，這叫果凍效應（jello effect）。</p>
    ${prevBox('果凍效應預覽')}
    <div class="ctl"><label>快門型式</label>${seg('c-shut', [['roll', '滾動快門'], ['glob', '全域快門']], ss.shut)}</div>
    ${ctl('c-tr', '整張讀出時間', 2, 33, 1)}
    ${ctl('c-vf', '振動頻率', 20, 250, 5)}
    <div class="ctl"><label>減震球</label>${seg('c-damp', [[0, '無'], [1, '有']], ss.damp)}</div>
    ${res([['r-cyc', '讀出期間振動幾次', 'f × T<sub>r</sub>'], ['r-amp', '最大錯位', '示意，以畫面寬度百分比'], ['r-row', '每列的時間差（3000 列）', 'T<sub>r</sub> ÷ 3000']])}
    ${fx('Δt<sub>列</sub> = T<sub>r</sub> ÷ 列數，波數 = f × T<sub>r</sub>', 'c-rs')}
    ${gloss([['讀出時間（readout time，ms）', '從第一列到最後一列讀完所花的時間。'], ['振動頻率（vibration frequency，Hz）', '主要來自馬達轉速與槳葉通過頻率。'], ['全域快門（global shutter）', '所有像素同時開始與結束曝光，沒有果凍效應。']])}
    <ul class="simple small"><li>3D 中綠色掃描線代表正在讀出的那一列（放慢顯示）；相機的抖動也放大了。</li><li>振動頻率乘上讀出時間大約 1 以上時，一張畫面裡就有完整的波，最明顯。</li><li>對策：減震球隔離高頻振動、平衡槳葉、選讀出較快的感光元件，或用全域快門。</li><li>全域快門仍會讓整張畫面跟著晃，但直線不會彎。</li></ul>` },
  { t: '曝光三要素', s: '曝光', html: () => `
    <p>畫面亮度由三件事決定：快門速度（shutter speed）、光圈（aperture，f 值）、感光度（ISO）。每一項加倍或減半就是一「格」（stop）。三者互相換算，但代價不同：慢快門會讓移動物模糊，大光圈讓背景模糊，高 ISO 會有雜訊。</p>
    ${prevBox('曝光預覽')}
    ${ctl('c-t', '快門速度', 0, T_OPTS.length - 1, 1)}
    ${ctl('c-N', '光圈 f 值', 0, N_OPTS.length - 1, 1)}
    ${ctl('c-iso', '感光度 ISO', 0, ISO_OPTS.length - 1, 1)}
    ${res([['r-ev', '曝光偏差', '相對陰天戶外 EV 13（估計值）'], ['r-blur', '行駛車輛的模糊', '角速度 × 快門時間'], ['r-evset', '目前設定的曝光值 EV', 'log₂(N² ÷ t) − log₂(ISO ÷ 100)']])}
    ${fx('EV = log<sub>2</sub>(N² ÷ t) − log<sub>2</sub>(ISO ÷ 100)', 'c-ev')}
    ${gloss([['快門速度（shutter speed，s）', '感光元件收光的時間。'], ['f 值（f-number，無因次）', '焦距 ÷ 光圈直徑。數字越小光圈越大，每 ×1.4 進光減半。'], ['感光度（ISO，無因次）', '訊號放大倍數；加倍等於亮一格，雜訊也被放大。'], ['曝光值（exposure value，EV）', '設定組合的總量；場景 EV 與設定 EV 相等時曝光正確。']])}
    <ul class="simple small"><li>3D 中鏡頭前的黑色環是光圈；f 值越小，開口越大。視野錐末端的亮度跟著曝光改變。</li><li>空拍常用快門約為影格率的兩倍（例如 30 fps 用 1/60 s），讓動作自然；亮度太高時加 ND 減光鏡（推測：常見做法）。</li><li>小感光元件的景深本來就深，預覽中背景模糊是誇大示意。</li></ul>` },
  { t: '雲台', s: '雲台', html: () => `
    <p>雲台（gimbal）有三軸：偏航（yaw）、滾轉（roll）、俯仰（pitch），各由一顆無刷馬達直接驅動。相機旁的 IMU 量相機姿態，控制器用 PID 算出每顆馬達要出多少力，把相機轉回水平。</p>
    <canvas id="cv-gim" class="anim" style="height:150px" aria-label="機身與相機俯仰角"></canvas>
    <div class="legend-row"><span style="--c:#868e96">機身俯仰</span><span style="--c:#d9480f">相機俯仰</span></div>
    ${ctl('c-bp', '機身俯仰', -30, 30, 1)}
    ${ctl('c-br', '機身滾轉', -30, 30, 1)}
    <div class="ctl"><label>雲台穩定</label>${seg('c-gon', [[1, '開'], [0, '關']], ss.gon)}</div>
    <div class="ctl"><label>陣風擾動</label>${seg('c-gust', [[1, '有'], [0, '無']], ss.gust)}</div>
    ${ctl('c-kp', '控制剛性（比例增益）', 1, 12, 0.5)}
    ${res([['r-cerr', '相機俯仰誤差（最近 4 秒 RMS）', '模擬'], ['r-motor', '俯仰馬達轉角', '機身 + 馬達 ≈ 0'], ['r-bw', '控制頻寬', '≈ kp 的平方根（示意）']])}
    ${fx('τ = K<sub>p</sub> e + K<sub>d</sub> ė，e = 目標角 − 相機角', 'c-pid')}
    ${gloss([['雲台（gimbal）', '讓相機姿態不跟著機身轉的多軸機構。'], ['無刷馬達（brushless motor）', '雲台用低速、大扭力、帶位置感測的直驅馬達，沒有齒輪背隙。'], ['比例增益（proportional gain，K<sub>p</sub>）', '誤差越大，馬達出力越大的比例。'], ['微分增益（derivative gain，K<sub>d</sub>）', '依誤差變化速度給的阻尼，減少來回晃。']])}
    <ul class="simple small"><li>拖動滑桿讓機身傾斜：雲台開啟時，三顆馬達反向轉，相機仍朝前、保持水平。關掉時相機跟著機身歪。</li><li>剛性太低，陣風來時相機跟不上；太高則容易高頻抖動（本頁模擬未計入）。</li><li>偏航軸常設為「跟隨」模式：慢慢跟著機頭轉，只濾掉快的晃動。</li></ul>` },
  { t: 'FPV 相機與空拍相機', s: '比較', html: () => `
    <p>無人機常有兩種相機。FPV 相機（first-person view）裝在機頭，把畫面即時傳給飛手；空拍相機掛在雲台上，負責錄下高畫質影片。兩者在延遲、解析度與快門上的取捨不同。</p>
    ${prevBox('FPV 與空拍預覽')}
    <div class="ctl"><label>預覽</label>${seg('c-cam', [['fpv', 'FPV 相機'], ['air', '空拍相機']], ss.cam)}</div>
    <table class="steps"><tr><th>項目</th><th>FPV 相機</th><th>空拍相機</th></tr>
      <tr><td>用途</td><td>飛手即時操控</td><td>錄影、測繪</td></tr>
      <tr><td>延遲（鏡頭到螢幕）</td><td>類比約 20–40 ms，數位約 25–40 ms（估計值）</td><td>即時畫面約 100–200 ms（估計值），錄影不需即時</td></tr>
      <tr><td>解析度</td><td>類比約 720 × 480；數位 720p–1080p</td><td>4K 以上，元件 1 吋常見</td></tr>
      <tr><td>視角</td><td>約 150° 廣角（魚眼）</td><td>約 80°，可變焦</td></tr>
      <tr><td>快門</td><td>多為滾動快門，靠高影格率與寬動態</td><td>滾動快門為主；測繪機種有全域或機械快門</td></tr>
      <tr><td>安裝</td><td>固定在機頭，上仰約 20–40°</td><td>三軸雲台</td></tr></table>
    <canvas id="cv-lat" class="anim" style="height:120px" aria-label="延遲比較"></canvas>
    ${res([['r-lat', '目前選擇的延遲', '估計值'], ['r-move', '延遲期間飛過的距離（20 m/s）', '速度 × 延遲']])}
    <ul class="simple small"><li>FPV 相機上仰，是因為高速前飛時機身前傾；相機上仰後畫面才看得到前方。3D 中紅色錐是 FPV 視野。</li><li>以 20 m/s 飛行，延遲 30 ms 代表畫面落後實際位置 0.6 m。</li><li>畫面怎麼即時傳回地面，見「圖傳」一頁。</li></ul>
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [14, -3, 0], d: [0.15, 0.4, 1], r: 24 },
  { t: [5, -2, 0], d: [-0.15, 0.15, 1], r: 13 },
  { t: [6, -3, 0], d: [0.6, -0.12, 1], r: 11 },
  { t: [3, -2.5, 0], d: [0.05, 0.1, 1], r: 21 },
  { t: [6, 0, 0], d: [-0.2, 0.5, 1], r: 22 },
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
  () => [['鏡頭', wp(lensG, 0.5, 1.3, 0)], [`感光元件 ${SENS[ss.sens][0]}（放大 3 倍；灰框為全片幅）`, wp(camG, 0.4, 8.6, 0)], [`視野錐：水平 ${fmt(fov(ss.sens, ss.f).h / D2R)}°`, wp(frust, FR * 0.6, frust.userData.hh * 0.6 + 1, 0)]],
  () => [['讀出中的那一列', wp(frust.userData.scan, 0, 0, 0)], ['相機（振動放大）', wp(camG, 0, 2, 0)], ['減震球', wp(bodyG, 2.4, 2.9, 2.4)]],
  () => [[`光圈 f/${ss.N}`, wp(lensG, 0.3, 1.4, 0)], ['感光元件', wp(camG, 0.4, 8.6, 0)]],
  () => [['偏航馬達', wp(yawM, 0, 0.9, 0)], ['滾轉馬達', wp(rollM, 0, 1.4, 0)], ['俯仰馬達', wp(pitchM, 0, 1.4, 0)], ['IMU', wp(imuChip, 0, 0.5, 0)], ['機身', wp(bodyG, 6, 4, 6)], ['相機視線', wp(camG, 14, 0.6, 0)], ['水平', [15, horiz.position.y - 0.8, horiz.position.z]]],
  () => [['FPV 相機', wp(fpvTilt, 0, 1.6, 0)], ['空拍相機（雲台）', wp(camG, 0, -2.2, 0)]],
];

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[ss.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">11 · 相機與雲台</div><h2>相機與雲台</h2><p class="sub">感光元件 · 快門 · 曝光 · 三軸雲台 · FPV</p>
    <div class="stepper" role="tablist" style="grid-template-columns:repeat(5,1fr)">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === ss.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${ss.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="c-prev" ${ss.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="c-fwd">${ss.step < n - 1 ? `下一步：${STEPS[ss.step + 1].t} →` : '回到無人機 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'camera', ss.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('c-prev').addEventListener('click', () => go(ss.step - 1));
  q('c-fwd').addEventListener('click', () => ss.step < n - 1 ? go(ss.step + 1) : back());
  bind([['c-f', 'f'], ['c-tr', 'tr'], ['c-vf', 'vf'], ['c-bp', 'bp'], ['c-br', 'br'], ['c-kp', 'kp']], ss, update);
  bindIdx('c-t', T_OPTS, 't', update); bindIdx('c-N', N_OPTS, 'N', update); bindIdx('c-iso', ISO_OPTS, 'iso', update);
  segBind('c-sens', ss, 'sens', update, false); segBind('c-shut', ss, 'shut', update, false); segBind('c-damp', ss, 'damp', update);
  segBind('c-gon', ss, 'gon', update); segBind('c-gust', ss, 'gust', update); segBind('c-cam', ss, 'cam', update, false);
  info.scrollTop = 0; update();
}
function go(k) { ss.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); }
const back = () => window.LINK && window.LINK.go('drone', {});
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

function update() {
  // 1 視角
  const F = fov(ss.sens, ss.f), [, sw, sh] = SENS[ss.sens], eq = ss.f * 43.27 / F.d, cov = 2 * 100 * Math.tan(F.h / 2);
  put('o-c-f', fmt(ss.f, 1) + ' mm');
  put('r-hfov', fmt(F.h / D2R, 1) + '°'); put('r-vfov', fmt(F.v / D2R, 1) + '°'); put('r-eq', fmt(eq, 0) + ' mm'); put('r-cov', fmt(cov, 0) + ' m'); put('r-gsd', fmt(cov / 5472 * 100, 2) + ' cm/px');
  put('c-fov', `θ<sub>H</sub> = 2 atan(${sw} ÷ (2 × ${fmt(ss.f, 1)})) = <b>${fmt(F.h / D2R, 1)}°</b>；f<sub>eq</sub> = ${fmt(ss.f, 1)} × 43.3 ÷ ${fmt(F.d, 1)} = <b>${fmt(eq, 0)} mm</b>`);
  setFrustum(frust, F.h, F.v, ss.step === 1 || ss.step === 2 ? 12 : FR);
  lens.scale.y = 0.6 + ss.f * 0.09; lens.position.x = lens.scale.y / 2; glass.position.x = lens.scale.y + 0.02; iris.position.x = lens.scale.y + 0.08; frust.position.x = 1.6 + lens.scale.y;
  sensor.scale.set(1, sh * 0.3, sw * 0.3);   // 0.1 單位/mm × 3 倍；灰框是全片幅
  sensFrame.scale.set(1, 24 * 0.3, 36 * 0.3); sensor.position.y = sensFrame.position.y = 4.6;
  // 2 果凍
  put('o-c-tr', fmt(ss.tr) + ' ms'); put('o-c-vf', fmt(ss.vf) + ' Hz');
  const cyc = ss.shut === 'roll' ? ss.vf * ss.tr / 1000 : 0;
  put('r-cyc', fmt(cyc, 2) + ' 次', cyc >= 1); put('r-amp', (ss.damp ? '1.2' : '6') + '%（示意）'); put('r-row', fmt(ss.tr / 3000 * 1000, 1) + ' µs');
  put('c-rs', `波數 = ${fmt(ss.vf)} Hz × ${fmt(ss.tr)} ms = <b>${fmt(ss.vf * ss.tr / 1000, 2)}</b>${ss.shut === 'glob' ? '（全域快門：0）' : ''}`);
  // 3 曝光
  const ex = exposure(), blur = 20 * D2R * tSec() / F.h * 100;
  put('o-c-t', '1/' + ss.t + ' s'); put('o-c-N', 'f/' + ss.N); put('o-c-iso', 'ISO ' + ss.iso);
  put('r-ev', (ex.stops >= 0 ? '+' : '') + fmt(ex.stops, 1) + ' 格' + (Math.abs(ex.stops) < 0.6 ? '（剛好）' : ex.stops > 0 ? '（過亮）' : '（過暗）'), Math.abs(ex.stops) > 1.5);
  put('r-blur', fmt(blur, 1) + '% 畫面寬', blur > 1.5); put('r-evset', fmt(ex.evSet, 1));
  put('c-ev', `= log<sub>2</sub>(${ss.N}² × ${ss.t}) − log<sub>2</sub>(${ss.iso} ÷ 100) = <b>${fmt(ex.evSet, 1)}</b>；場景 EV ${EV_SCENE} → 偏差 <b>${fmt(ex.stops, 1)} 格</b>`);
  if (irisN !== ss.N) { irisN = ss.N; iris.geometry.dispose(); iris.geometry = new THREE.RingGeometry(Math.max(0.08, 0.86 * 1.8 / ss.N), 0.95, 36); }
  frust.userData.plane.material.opacity = ss.step === 2 ? Math.max(0.04, Math.min(0.7, 0.18 * Math.pow(2, ex.stops))) : 0.16;
  frust.userData.plane.material.color.set(ss.step === 2 ? '#ffd43b' : '#1c7ed6');
  // 4 雲台
  put('o-c-bp', fmt(ss.bp) + '°'); put('o-c-br', fmt(ss.br) + '°'); put('o-c-kp', fmt(ss.kp, 1));
  put('r-bw', fmt(Math.sqrt(ss.kp) * 1.2, 1) + ' Hz（示意）');
  // 5 比較
  setFrustum(frustFpv, 150 * D2R * 0.62, 110 * D2R * 0.62, 18);   // 150° 魚眼畫成透視錐時壓到約 93°（示意）
  const lat = ss.cam === 'fpv' ? 30 : 150;
  put('r-lat', `約 ${lat} ms（估計值）`); put('r-move', fmt(20 * lat / 1000, 1) + ' m', lat > 100);
  const cl = q('cv-lat'); if (cl && cl.offsetParent) { const c = prep(cl); if (c) { const { g, w, h, muted } = c, items = [['類比 FPV', 25, '#e03131'], ['數位 FPV', 32, '#f08c00'], ['空拍即時畫面', 150, '#1c7ed6']], L = 92, mx = 200;
    g.font = '12px "Noto Sans TC", sans-serif';
    items.forEach(([n, v, col], i) => { const y = 14 + i * 32; g.fillStyle = muted; g.textAlign = 'right'; g.fillText(n, L - 6, y + 12);
      g.fillStyle = col; g.globalAlpha = (ss.cam === 'fpv') === (i < 2) ? 1 : 0.35; g.fillRect(L, y, (w - L - 50) * v / mx, 16); g.globalAlpha = 1;
      g.fillStyle = muted; g.textAlign = 'left'; g.fillText(v + ' ms', L + (w - L - 50) * v / mx + 4, y + 12); }); } }
  preview();
}

// ---------- 每格動畫 ----------
let tt = 0;
const qBody = new THREE.Quaternion(), qInv = new THREE.Quaternion(), eTmp = new THREE.Euler();
function gimbalStep(dt) {
  // 機身姿態：目標 + 陣風（兩個正弦疊加）
  SIM.t += dt; const g = ss.gust ? 1 : 0;
  const bp = (ss.bp + g * (5 * Math.sin(SIM.t * 2.3) + 3 * Math.sin(SIM.t * 5.7 + 1))) * D2R, br = (ss.br + g * (4 * Math.sin(SIM.t * 1.7 + 2) + 2 * Math.sin(SIM.t * 6.1))) * D2R;
  SIM.body.set(br, 0, bp, 'YXZ');   // x 滾轉、z 俯仰
  qBody.setFromEuler(SIM.body); qInv.copy(qBody).invert();
  eTmp.setFromQuaternion(qInv, 'YXZ');   // 要讓相機水平，馬達角度 = 機身姿態的反轉（分解成 yaw → roll → pitch）
  const ideal = ss.gon ? [eTmp.y, eTmp.x, eTmp.z] : [0, 0, 0];
  const w = TAU * Math.sqrt(ss.kp) * 1.2, z = 0.7, n = 4, h = dt / n;
  for (let s = 0; s < n; s++) for (let i = 0; i < 3; i++) {
    const a = w * w * (ideal[i] - SIM.joint[i]) - 2 * z * w * SIM.jv[i];
    SIM.jv[i] += a * h; SIM.joint[i] += SIM.jv[i] * h;
  }
  bodyG.rotation.copy(SIM.body);
  yawG.rotation.y = SIM.joint[0]; rollG.rotation.x = SIM.joint[1]; pitchG.rotation.z = SIM.joint[2];
  // 相機在世界座標的俯仰角
  const qc = new THREE.Quaternion(); camG.getWorldQuaternion(qc); const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(qc);
  const cp = Math.asin(Math.max(-1, Math.min(1, fwd.y))) / D2R;
  SIM.hist.push([SIM.t, bp / D2R, cp]); while (SIM.hist.length && SIM.hist[0][0] < SIM.t - 6) SIM.hist.shift();
}
let gimT = 0;
function tick(dt) {
  const k = reduceMotion ? 0.3 : 1; tt += dt * k;
  const st = ss.step;
  fpvG.visible = st === 4; frustFpv.visible = st === 4; frust.visible = st !== 3 && !(st === 4 && ss.cam === 'fpv');
  sensor.visible = sensFrame.visible = sensLink.visible = st === 0 || st === 2;
  aimLine.visible = horiz.visible = st === 3; if (st === 3) { const p = new THREE.Vector3(); camG.getWorldPosition(p); horiz.position.copy(p); } iris.visible = st === 2; props.visible = st !== 3;
  frust.userData.scan.visible = st === 1;
  if (st === 3) gimbalStep(dt * k);
  else { bodyG.rotation.set(0, 0, 0); yawG.rotation.set(0, 0, 0); rollG.rotation.set(0, 0, 0); pitchG.rotation.set(0, 0, 0); }
  // 果凍：相機振動（放慢、放大示意）＋掃描線
  if (st === 1) { const A = ss.damp ? 0.04 : 0.22; camG.position.y = A * Math.sin(tt * TAU * ss.vf / 20); camG.position.z = -2.5 + A * 0.6 * Math.cos(tt * TAU * ss.vf / 27);
    const u = frust.userData, ph = ss.shut === 'roll' ? (tt * 0.5) % 1 : 0.5;
    u.scan.position.y = u.hh - ph * 2 * u.hh; u.scan.scale.y = ss.shut === 'roll' ? Math.max(0.2, u.hh * 0.05) : 2 * u.hh; u.scan.material.opacity = ss.shut === 'roll' ? 0.85 : 0.25 + 0.2 * Math.sin(tt * 6); }
  else { camG.position.set(0, 0, -2.5); }
  jt = tt * 0.37;   // 預覽每次重畫都是「新拍的一張」，振動相位不同，果凍波形跟著變
  if (st === 3) { gimT += dt; if (gimT > 0.05) { gimT = 0; const cv = q('cv-gim');
      if (cv && cv.offsetParent && SIM.hist.length > 2) { const t1 = SIM.t, b = SIM.hist.map(p => [p[0] - t1 + 6, p[1]]), c = SIM.hist.map(p => [p[0] - t1 + 6, p[2]]);
        plot(cv, [{ pts: b, c: '#868e96', w: 1.6 }, { pts: c, c: '#d9480f', w: 2.2 }], { x0: 0, x1: 6, y0: -40, y1: 40, fy: v => v + '°', xl: '最近 6 秒' });
        const rec = SIM.hist.filter(p => p[0] > t1 - 4), rms = Math.sqrt(rec.reduce((s, p) => s + p[2] * p[2], 0) / rec.length);
        put('r-cerr', fmt(rms, 1) + '°', rms > 3); put('r-motor', fmt(SIM.joint[2] / D2R, 1) + '°'); } } }
  else { pv += dt; if (pv > 0.1) { pv = 0; preview(); } }
}
let pv = 0;

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('camera'); if (p && p.step != null) ss.step = Math.max(0, Math.min(STEPS.length - 1, p.step));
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
