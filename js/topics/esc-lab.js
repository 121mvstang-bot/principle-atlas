// 原理圖鑑｜無人機 4 電子調速器原理
// 同一組 3D 模型（單顆電變＋馬達，第 7 步切換為四合一電變＋飛控堆疊）。換步驟只移動鏡頭、開關圖層：
// 電流路徑粒子、三相橋電路卡、訊號線上的 DShot 位元、MOSFET 溫度。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1370';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as EM from './motor-em.js?v=1370';
import { limitZoom } from './zoom-limit.js?v=1370';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1370';

const $ = id => document.getElementById(id);
const canvas = $('ecanvas2'), stage = canvas.parentElement, info = $('einfo');
const active = () => document.body.dataset.view === 'esc';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

// ---------- 規格（與無人機頁共用） ----------
const PM = (window.PARTS && window.PARTS.motor) || { kv: 1300, R: 0.058, I0: 1.3 };
const PE = Object.assign({ model: 'LANRC 45A', fw: 'BLHeli_S', A: 45, peak: 55, peakS: 10, count: 4 }, (window.PARTS && window.PARTS.esc) || {});
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
// 估計值：MOSFET 導通電阻、開關切換時間、相電感、熱阻
// 估計值：MOSFET、死區二極體（V_f、死區時間）、銅箔與焊點、MCU 與閘極驅動
const EST = { rds: 0.002, tsw: 40e-9, L: 30e-6, Rth: 6, vf: 0.8, tdead: 300e-9, rpcb: 0.004, pfix: 0.3 };

// ---------- 渲染器與共用材質（與馬達頁同一風格：卡通明暗＋描邊） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
evenLights(scene);   // 四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 60);
camera.position.set(1.6, 1.6, 2.6);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 8;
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
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap });
function M(geom, color, outline = true) {
  const m = new THREE.Mesh(geom, typeof color === 'string' ? toon(color) : color);
  if (outline) m.add(new THREE.Mesh(geom, outlineMat));
  return m;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const COL = { pcb: '#2f7d5b', pcb4: '#2b2f36', fet: '#3d4652', mcu: '#22272e', drv: '#4b5563', cap: '#3b5bdb', capTop: '#c3cad3', pad: '#d4a14a',
  red: '#e03131', black: '#2b2f36', sig: '#f1f3f5', bell: '#59626e', steel: '#c3cad3', I: '#ffd43b', fc: '#1f4e79', copper: '#e39b4f' };
const PH = EM.PH_COL;   // A 橘、B 綠、C 紫（與馬達頁相同）
function tube(pts, r, color) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'); const m = M(new THREE.TubeGeometry(c, 48, r, 10), color); m.userData.curve = c; return m; }

// ---------- 單顆電變（板長沿 x；電池端在 −x、馬達端在 +x） ----------
const single = new THREE.Group(); scene.add(single);
const board = M(box(1.2, 0.04, 0.6), COL.pcb); single.add(board);
const FX = [0.06, 0.26, 0.46], ZH = -0.15, ZL = 0.15, YT = 0.02;            // MOSFET：三相 × 上臂／下臂
const fets = [];                                                         // [相][0 上臂, 1 下臂]
for (let p = 0; p < 3; p++) { fets.push([]); for (const [k, z] of [[0, ZH], [1, ZL]]) {
  const mat = toon(COL.fet), f = M(box(0.13, 0.04, 0.15), mat); f.position.set(FX[p], YT + 0.02, z); single.add(f);
  const tab = M(box(0.13, 0.008, 0.04), COL.steel); tab.position.set(FX[p], YT + 0.004, z + (k ? 0.1 : -0.1)); single.add(tab);
  fets[p].push({ mesh: f, mat }); } }
const mcuMat = toon(COL.mcu), mcu = M(box(0.11, 0.025, 0.11), mcuMat); mcu.position.set(-0.24, YT + 0.0125, 0.12); single.add(mcu);
const drv = M(box(0.14, 0.02, 0.08), COL.drv); drv.position.set(-0.24, YT + 0.01, -0.12); single.add(drv);
for (let i = 0; i < 6; i++) { const c = M(box(0.04, 0.02, 0.025), '#c8a27a'); c.position.set(-0.08 + (i % 3) * 0.05, YT + 0.01, i < 3 ? -0.04 : 0.04); single.add(c); }
// 電源輸入：低 ESR 電解電容（實機額外加裝 50 V 1000 µF）
const capG = new THREE.Group(); capG.position.set(-0.5, 0.13, -0.02); single.add(capG);
const capBody = new THREE.CylinderGeometry(0.1, 0.1, 0.34, 32); capBody.rotateX(Math.PI / 2); capG.add(M(capBody, COL.cap));
const capEnd = new THREE.CylinderGeometry(0.098, 0.098, 0.012, 32); capEnd.rotateX(Math.PI / 2); const ce = M(capEnd, COL.capTop, false); ce.position.z = 0.175; capG.add(ce);
for (const z of [-0.1, 0.05]) { const pad = M(box(0.09, 0.012, 0.09), COL.pad); pad.position.set(-0.54, YT + 0.006, z); single.add(pad); }
const wPlus = tube([[-0.54, 0.04, -0.1], [-0.8, 0.05, -0.1], [-1.15, 0.02, -0.18], [-1.5, 0, -0.25]], 0.035, COL.red);
const wMinus = tube([[-0.54, 0.04, 0.05], [-0.8, 0.05, 0.05], [-1.15, 0.02, 0.0], [-1.5, 0, -0.05]], 0.035, COL.black);
const wSig = tube([[-0.54, 0.03, 0.24], [-0.8, 0.05, 0.3], [-1.15, 0.06, 0.45], [-1.5, 0.05, 0.55]], 0.014, COL.sig);
const wGnd = tube([[-0.54, 0.03, 0.27], [-0.8, 0.04, 0.33], [-1.15, 0.05, 0.48], [-1.5, 0.04, 0.58]], 0.012, COL.black);
single.add(wPlus, wMinus, wSig, wGnd);
// 馬達線與馬達（外轉子，軸朝上）
const MOT = new THREE.Vector3(1.7, -0.05, 0), ZW = [-0.15, 0, 0.15];
const motorWires = ZW.map((z, p) => { const w = tube([[0.6, 0.04, z], [0.9, 0.06, z], [1.2, 0.03, z * 0.8], [1.48, -0.02, z * 0.6]], 0.03, PH[p]); single.add(w); return w; });
const motor = new THREE.Group(); motor.position.copy(MOT); single.add(motor);
const bellG = new THREE.Group(); motor.add(bellG);
bellG.add(M(new THREE.CylinderGeometry(0.3, 0.3, 0.26, 40), COL.bell));
for (let k = 0; k < 7; k++) { const s = M(box(0.05, 0.2, 0.012), k % 2 ? '#e5484d' : '#3b8fd6', false); const a = k / 7 * TAU; s.position.set(Math.cos(a) * 0.304, 0, Math.sin(a) * 0.304); s.rotation.y = -a; bellG.add(s); }
const cap = M(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 24), COL.steel); cap.position.y = 0.155; bellG.add(cap);
const mark = M(box(0.2, 0.02, 0.05), '#f6c445'); mark.position.set(0.1, 0.19, 0); bellG.add(mark);
const base = M(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 32), '#3d4652'); base.position.y = -0.16; motor.add(base);

// ---------- 四合一電變＋飛控堆疊（第 7 步） ----------
const stack = new THREE.Group(); stack.visible = false; scene.add(stack);
const b4 = M(box(0.8, 0.04, 0.8), COL.pcb4); stack.add(b4);
const fets4 = [];
for (let c = 0; c < 4; c++) { const sx = c % 2 ? 1 : -1, sz = c < 2 ? -1 : 1;
  for (let i = 0; i < 6; i++) { const mat = toon(COL.fet), f = M(box(0.07, 0.03, 0.09), mat); f.position.set(sx * (0.12 + (i % 3) * 0.085), 0.035, sz * (0.2 + Math.floor(i / 3) * 0.11)); stack.add(f); fets4.push({ mat }); }
  for (let p = 0; p < 3; p++) { const pad = M(box(0.06, 0.012, 0.05), COL.pad); pad.position.set(sx * 0.37, 0.026, sz * (0.08 + p * 0.1)); stack.add(pad); } }
const mcu4 = M(box(0.1, 0.02, 0.1), COL.mcu); mcu4.position.set(0, 0.03, 0); stack.add(mcu4);
for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const sOff = M(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 12), '#c99a6e'); sOff.position.set(x, 0.17, z); stack.add(sOff); }
const fc = M(box(0.78, 0.035, 0.78), COL.fc); fc.position.y = 0.34; stack.add(fc);
const fcMcu = M(box(0.14, 0.02, 0.14), COL.mcu); fcMcu.position.set(0, 0.368, 0); stack.add(fcMcu);
const cap4 = new THREE.CylinderGeometry(0.09, 0.09, 0.3, 28); cap4.rotateZ(Math.PI / 2); const c4 = M(cap4, COL.cap); c4.position.set(0, 0.0, 0.55); stack.add(c4);
const p4a = tube([[-0.05, 0.03, 0.4], [-0.05, 0.03, 0.75], [-0.1, 0.0, 1.1]], 0.035, COL.red), p4b = tube([[0.05, 0.03, 0.4], [0.05, 0.03, 0.75], [0.1, 0.0, 1.1]], 0.035, COL.black); stack.add(p4a, p4b);
const ribbon = M(box(0.12, 0.17, 0.01), '#f4f6f8'); ribbon.position.set(0, 0.18, -0.36); stack.add(ribbon);

for (const o of [single, stack]) o.traverse(m => { if (m.isMesh) m.renderOrder = 1; });

// ---------- 圖層：電流路徑粒子 ----------
const H = 0.1;                                      // 粒子高度（元件上方）
const NPRT = 36, prtGeo = new THREE.SphereGeometry(0.014, 10, 8), prtMat = new THREE.MeshBasicMaterial({ color: COL.I });
const prts = Array.from({ length: NPRT }, (_, i) => { const m = new THREE.Mesh(prtGeo, prtMat); m.add(new THREE.Mesh(prtGeo, outlineMat)); m.userData.s = i / NPRT; m.visible = false; single.add(m); return m; });
let prtPath = null, prtKey = '';
function pathFor(hp, lp, free) {
  const out = p => [0.62, H, ZW[p]], mot = [MOT.x - 0.32, H, 0];
  const pts = free
    ? [[FX[hp], H, ZL], [FX[hp], H, ZW[hp]], out(hp), mot, out(lp), [FX[lp], H, ZW[lp]], [FX[lp], H, ZL], [FX[hp], H, ZL]]
    : [[-0.54, H, -0.1], [FX[hp], H, ZH], [FX[hp], H, ZW[hp]], out(hp), mot, out(lp), [FX[lp], H, ZW[lp]], [FX[lp], H, ZL], [-0.54, H, 0.05]];
  return pts.map(p => new THREE.Vector3(...p));
}
function polyAt(P, L, s) { let x = s * L.tot, i = 0; while (i < L.seg.length - 1 && x > L.seg[i]) { x -= L.seg[i]; i++; } return new THREE.Vector3().lerpVectors(P[i], P[i + 1], Math.min(1, x / L.seg[i])); }
const polyLen = P => { const seg = []; let tot = 0; for (let i = 0; i < P.length - 1; i++) { const l = P[i].distanceTo(P[i + 1]); seg.push(l); tot += l; } return { seg, tot }; };

// ---------- 圖層：訊號線上的位元 ----------
const bitMat = new THREE.MeshBasicMaterial({ color: '#d9480f' }), bits = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), bitMat); m.visible = false; single.add(m); return m; });

// ---------- 圖層：電路卡（三相橋＋馬達繞組），立在板子後方 ----------
const cardCv = document.createElement('canvas'); cardCv.width = 1600; cardCv.height = 900;
const cardTex = new THREE.CanvasTexture(cardCv); cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.anisotropy = 4;
const card = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0, depthWrite: false }));
card.position.set(0.55, 0.55, -0.75); card.renderOrder = 3; scene.add(card);
function drawCard(st) {
  const g = cardCv.getContext('2d'), W = 800, Hh = 450, s = cardCv.width / W; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, W, Hh);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim() || '#17202b', bg = css.getPropertyValue('--bg').trim() || '#fff', muted = css.getPropertyValue('--muted').trim() || '#5b6573';
  g.fillStyle = bg; g.globalAlpha = 0.94; g.beginPath(); g.roundRect(4, 4, W - 8, Hh - 8, 14); g.fill(); g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
  const yT = 70, yB = 400, xs = [250, 370, 490], yM = 235, on = st.on, hot = '#d9480f', off = 'rgba(140,150,160,.55)';
  const wire = (pts, c, w = 3) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  // 直流母線與電容
  wire([[70, yT], [560, yT]], st.flow ? hot : ink); wire([[70, yB], [560, yB]], st.flow || st.free ? hot : ink);
  g.fillStyle = ink; g.font = '600 18px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText('+V', 30, yT + 6); g.fillText('0 V', 22, yB + 6);
  wire([[110, yT], [110, yM - 14]], ink, 2); wire([[110, yM + 14], [110, yB]], ink, 2); wire([[92, yM - 14], [128, yM - 14]], ink, 3); wire([[92, yM + 14], [128, yM + 14]], ink, 3);
  g.font = '14px "IBM Plex Mono", monospace'; g.fillStyle = muted; g.fillText('C', 136, yM + 5);
  // 三相半橋
  const sw = (x, y, isOn, lab) => { g.strokeStyle = isOn ? hot : off; g.lineWidth = isOn ? 4 : 2.5; g.beginPath(); g.moveTo(x, y - 34); g.lineTo(x, y - 14);
    if (isOn) g.lineTo(x, y + 14); else g.lineTo(x + 16, y + 10); g.moveTo(x, y + 14); g.lineTo(x, y + 34); g.stroke();
    g.fillStyle = isOn ? hot : muted; g.font = '600 15px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText(lab, x + 22, y + 5); };
  for (let p = 0; p < 3; p++) { const x = xs[p], hi = on[p] === 1, lo = on[p] === -1 || (st.free && st.hp === p);
    wire([[x, yT], [x, yT + 40]], hi ? hot : ink, 2.5); sw(x, yT + 74, hi, 'Q' + (p + 1) + 'H'); wire([[x, yT + 108], [x, yB - 108]], ink, 2.5);
    sw(x, yB - 74, lo, 'Q' + (p + 1) + 'L'); wire([[x, yB - 40], [x, yB]], lo ? hot : ink, 2.5);
    const live = (hi || lo) && (st.flow || st.free); wire([[x, yM], [600, yM - 60 + p * 60]], live ? PH[p] : off, live ? 4 : 2.5);
    g.fillStyle = PH[p]; g.beginPath(); g.arc(x, yM, 6, 0, TAU); g.fill(); g.fillStyle = PH[p]; g.font = '700 18px "IBM Plex Mono", monospace'; g.fillText(EM.PH[p], x - 26, yM - 10); }
  // 馬達三相 Y 接
  const cx = 700, cy = yM; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 78, 0, TAU); g.stroke();
  for (let p = 0; p < 3; p++) { const y0 = yM - 60 + p * 60, a = -Math.PI / 2 + p * TAU / 3 + Math.PI / 3, ex = cx + Math.cos(a) * 50, ey = cy + Math.sin(a) * 50, act = (on[p] !== 0) && (st.flow || st.free);
    wire([[600, y0], [640, y0], [ex, ey]], act ? PH[p] : off, act ? 4 : 2.5); wire([[ex, ey], [cx, cy]], act ? PH[p] : off, act ? 4 : 2.5); }
  g.fillStyle = muted; g.font = '14px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('馬達（Y 接）', cx, cy + 104);
  g.fillStyle = ink; g.font = '600 20px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(st.title, 180, 34);
}

// ---------- HTML 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
function drawLabels(L) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || tween) { el.style.display = 'none'; return; }
    v.set(...it[1]).project(camera); if (v.z > 1) { el.style.display = 'none'; return; }
    el.style.display = ''; if (el.innerHTML !== it[0]) el.innerHTML = it[0]; el.className = 'slab ' + (it[2] || ''); el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 說明欄共用（與馬達頁同一套） ----------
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
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - 8), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - 8, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), Y(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    if (s.vline != null) { g.strokeStyle = s.c; g.setLineDash([4, 3]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(s.vline), 6); g.lineTo(X(s.vline), h - B); g.stroke(); g.setLineDash([]); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]);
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

// ---------- 狀態與物理 ----------
const es = { step: 0, ang: 0, paused: false, duty: 50, fsw: 24, proto: 'dshot600', thr: 30, dir: 1, beta: 0, layout: 'single', I: 20, fsw2: 24, ctx: null };
const sixRows = () => Array.from({ length: 6 }, (_, k) => { const th = (k + 0.5) * Math.PI / 3, c = EM.currents(th, 'six', 1, 0);
  return { p: c.findIndex(v => v > 0.1), n: c.findIndex(v => v < -0.1), f: c.findIndex(v => Math.abs(v) < 0.1) }; });
const ROWS = sixRows();
function ops() {
  // 讀無人機頁的共用工作點：相電流、電池端電壓（已計入內阻壓降）
  const o = droneOps(), kv = o ? o.kv : PM.kv, Kt = 60 / (TAU * kv);
  return o ? { V: o.hover.Vt, Vf: o.full.Vt, Vn: o.vnom, kv, Kt, Ih: o.hover.I, If: o.full.I, Ibf: o.full.Ibat, nh: o.hover.n, nf: o.full.n, cells: o.cells, Rl: o.Rloop, live: true }
    : { V: 20.6, Vf: 12.7, Vn: 21.6, kv, Kt, Ih: 7.2, If: 20.7, Ibf: 82.7, nh: 7000, nf: 12600, cells: 6, Rl: 0.143, live: false };
}
// 協定：一個指令訊框的時間（µs）與最高更新率
const PROTO = {
  pwm: { n: '標準 PWM', frame: thr => 1000 + 10 * thr, period: 2500, res: '約 1000 階（類比，需校準）', crc: '無' },
  os125: { n: 'OneShot125', frame: thr => 125 + 1.25 * thr, period: 500, res: '約 1000 階（類比，需校準）', crc: '無' },
  dshot300: { n: 'DShot300', frame: () => 53.33, bit: 3.333, res: '2000 階（數位）', crc: '4 位元 CRC' },
  dshot600: { n: 'DShot600', frame: () => 26.67, bit: 1.667, res: '2000 階（數位）', crc: '4 位元 CRC' },
};
const dshotBits = thr => { const val = Math.round(48 + 1999 * thr / 100), b = []; for (let i = 10; i >= 0; i--) b.push((val >> i) & 1); b.push(0);
  const v12 = val << 1, crc = (v12 ^ (v12 >> 4) ^ (v12 >> 8)) & 0xf; for (let i = 3; i >= 0; i--) b.push((crc >> i) & 1); return { val, b, crc }; };
// 效率 = 輸出 ÷ (輸出 + 損耗)；輸出 = 馬達端電功率 I·V_m，V_m = n/K_V + I·R（相電流 I 對應的懸停→滿油門工作點，n ∝ √(I − I₀)）
function motorV(I) { const o = ops(), r = Math.max(0, (I - PM.I0) / Math.max(o.Ih - PM.I0, 1e-3)), n = o.nh * Math.sqrt(r); return n / o.kv + I * o.Rl; }
function losses(I, fsw, V) { const cond = I * I * 2 * EST.rds, sw = 0.5 * V * I * EST.tsw * fsw * 1000, other = EST.vf * I * 2 * EST.tdead * fsw * 1000 + I * I * EST.rpcb + EST.pfix, tot = cond + sw + other, Po = I * Math.min(V, motorV(I)); return { cond, sw, other, tot, Po, dT: (cond + sw) * EST.Rth, eta: Po > 0 ? Po / (Po + tot) : 1 }; }

// ---------- 步驟 ----------
const ESC_REFS = refs(['N. Mohan, T. M. Undeland, W. P. Robbins, <i>Power Electronics: Converters, Applications, and Design</i>, 3rd ed., Wiley, 2003.', 'R. Krishnan, <i>Permanent Magnet Synchronous and Brushless DC Motor Drives</i>, CRC Press, 2010.', 'Betaflight Documentation, “DSHOT ESC Protocol.”', 'Bluejay（mathiasvr/bluejay）與 AM32（am32-firmware/AM32）原始碼與說明文件，GitHub。', 'ArduPilot Documentation, “BLHeli32, AM32, and BLHeli_S ESCs.”']);
const PIC = a => window.photoThumb ? `<div class="ph-row">${a.map(x => window.photoThumb(...x)).join('')}</div>` : '';
const STEPS = [
  { t: '電池與馬達之間', html: () => { const o = ops(); return step({
    p: ['電池給的是直流電，馬達吃的是三條線輪流來的電。夾在中間這塊小板子負責轉換，叫<b>電子調速器</b>（electronic speed controller, ESC），飛手習慣叫它電變。',
      `左邊兩條粗線接電池，細線接飛控，聽它說油門要多大。右邊三條線接馬達，什麼時候該換哪一條通電，電變自己判斷。無人機頁那台懸停時，每顆只用約 ${fmt(o.Ih, 1)} A，離額定的 ${PE.A} A 還很遠。`],
    out: res([['r-ih', '懸停電流'], ['r-if', '滿油門電流']]),
    calc: res([['r-v', '電池電壓', '標稱；懸停時的端電壓'], ['r-a', '額定電流', `可以一直用；峰值 ${PE.peak} A 只能撐 ${PE.peakS} 秒`]]) + list(['電流 = 馬達扭力 ÷ K<sub>t</sub> + 空載電流，扭力由無人機頁目前的槳與轉速算出。']),
    notes: list(['板子上有六顆功率開關、推動開關的驅動晶片、一顆小處理器，還有輸入端的電容。', '有些電變會把轉速、電壓、電流和溫度傳回飛控。無人機頁用的 BLHeli_S 原版韌體不會回傳。']) + PIC([['esc-single', '實物：單顆電變'], ['esc-4in1', '實物：四合一電變'], ['esc-4', '整條動力鏈']]), src: ESC_REFS }); } },
  { t: '六個電子開關', card: true, flow: true, html: () => step({
    p: ['板子上六顆黑色方塊是電子開關，叫 <b>MOSFET</b>。它們兩顆一組，分給三條馬達線，上面那顆接電池正極，下面那顆接負極。',
      '按「下一段」一格一格看。每次只開一顆上面的、一顆下面的，電流從一條線進馬達，再從另一條出來，第三條空著。同一組的上下兩顆要是同時打開，電池就直接短路了。'],
    act: `<div class="ctl-row"><button type="button" class="tool-btn" id="e-pause" aria-pressed="${es.paused}">${es.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="e-next">下一段</button></div>`,
    out: `<table class="steps six" id="t-six"><tr><th>段</th><th>上面開</th><th>下面開</th><th>電流</th></tr>${ROWS.map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>Q${r.p + 1}H</td><td>Q${r.n + 1}L</td><td>${EM.PH[r.p]} → ${EM.PH[r.n]}</td></tr>`).join('')}</table>`,
    calc: fx('V<sub>線</sub> = V<sub>dc</sub>（通電的兩條線之間）', 'c-vl') + gloss([['V<sub>dc</sub>', '電池送到電變的電壓（V）。'], ['QxH／QxL', '第 x 條線上面／下面的 MOSFET。']]),
    notes: list(['六種組合輪完一次，磁場剛好轉一圈。這種做法叫六步換相。', '每次切換中間會故意空一小段兩顆都關的時間，叫死區（dead time），約幾十到幾百奈秒，用來避免短路。', '黃色粒子是電流的路，和右邊的電路圖同步。']), src: ESC_REFS }) },
  { t: '佔空比', card: true, flow: true, html: () => step({
    p: ['電變沒有辦法把電池電壓調低，它的做法是一直開開關關，每秒兩萬多次。開著的時間佔一半，馬達平均拿到的電壓就剩一半。開著的比例叫<b>佔空比</b>（duty cycle）。',
      '拉動佔空比，看兩條線。橘線在 0 和電池電壓之間跳，藍色的電流卻只有小小的起伏，因為馬達線圈會拖住電流，不讓它突然改變。開關切得快一點，起伏就小一點。'],
    act: ctl('e-duty', '佔空比', 0, 100, 1) + seg('e-fsw', [[24, '24 kHz'], [48, '48 kHz'], [96, '96 kHz']], es.fsw),
    out: chart('cv-pwm', 170, '電壓與電流波形') + legend([['#d9480f', '電壓'], ['#3b8fd6', '電流']]),
    calc: fx(`V<sub>平均</sub> = ${T('e-duty', 'D', '調整佔空比')} · V<sub>dc</sub>`, 'c-vavg') + fx(`ΔI = V<sub>dc</sub> · D(1 − D) / (L · ${T('e-fsw', 'f<sub>sw</sub>', '切換頻率')})`, 'c-ripple') + res([['r-vavg', '平均電壓'], ['r-rip', '電流起伏'], ['r-tsw', '開關一次的時間'], ['r-ton', '其中開著']]) + gloss([['D', '佔空比。'], ['f<sub>sw</sub>', '切換頻率（Hz）。'], ['L', `馬達線圈的電感，${EST.L * 1e6} µH（估計值）。`]]),
    notes: list(['關掉的瞬間，電流會改走同一條線下面那顆開關繞回來，叫續流。', 'BLHeli_S 原版韌體固定 24 kHz，要 48 或 96 kHz 得換韌體。', '動畫放慢了很多。']), src: ESC_REFS }) },
  { t: '換相的時機', flow: true, html: () => step({
    p: ['馬達裡沒有裝感測器，電變靠那條空著的線知道轉子轉到哪裡。磁鐵掃過線圈時會感應出電壓，電壓從正翻到負的那一刻，位置就確定了。電變再等一小段時間，就換下一組開關。',
      '電流在線圈裡爬升需要時間，轉得快的時候等不及，所以會提早一點換，提早的角度叫<b>超前角</b>（timing advance）。提早太多，低速的扭力反而變小，馬達也可能跟丟轉子，抖一下就停住。'],
    act: ctl('e-beta', '超前角', 0, 30, 1),
    out: '<canvas id="cv-wv" class="em-wave" aria-label="感應電壓、電流與扭力"></canvas>' + legend([['#9aa6b4', '感應電壓', 1], [PH[0], '電流'], ['#d9480f', '扭力']]),
    calc: fx(`θ<sub>換相</sub> = θ<sub>翻轉</sub> + 30° − ${T('e-beta', 'δ', '調整超前角')}`, 'c-tm') + res([['r-hzc', '懸停時每秒換相'], ['r-dt', '每段時間'], ['r-adv', '提早的時間']]) + gloss([['θ', '電氣角。7 對磁極的馬達轉一圈，電氣角走 7 圈。'], ['δ', '超前角（°）。']]),
    notes: list(['感應電壓叫反電動勢，翻轉的那一刻叫過零點（zero crossing）。', '跟丟轉子叫去同步（desync），在猛推油門時最容易發生。', '有些高階電變改用磁場導向控制（FOC），電流是平滑的弦波，扭力比較順。', '圖上的曲線沒有算電感造成的延遲（估計值）。']), src: ESC_REFS }) },
  { t: '油門訊號', sig: true, html: () => step({
    p: ['飛控只用一條細線告訴電變油門多大。早期看脈波有多長，1 毫秒是停，2 毫秒是全開。兩邊的時鐘有一點誤差，油門就不準，所以要先校正。',
      '現在多半用 <b>DShot</b>，直接送 16 個 0 和 1。高電位停久一點是 1，停短一點是 0，最後四個用來檢查有沒有傳錯。切換格式，看同一個油門送出去的波形差多少。'],
    act: seg('e-proto', [['pwm', 'PWM'], ['os125', 'OneShot'], ['dshot300', 'DShot300'], ['dshot600', 'DShot600']], es.proto) + ctl('e-thr', '油門', 0, 100, 1),
    out: chart('cv-sig', 150, '訊號波形'),
    calc: fx(`值 = 48 + 1999 · ${T('e-thr', 'u', '調整油門')}`, 'c-dv') + res([['r-frame', '送一次要'], ['r-rate', '每秒最多送'], ['r-res', '分得出幾階'], ['r-crc', '檢查碼']]) + gloss([['u', '油門（0–1）。'], ['值', 'DShot 的油門值。0 是停，1–47 留給設定指令，48–2047 才是油門。']]),
    notes: list(['16 個位元裡，11 個是油門，1 個問要不要回報，4 個是檢查碼（CRC）。', '雙向 DShot 會在同一條線上把轉速送回飛控，飛控拿來濾掉槳的振動。', '3D 模型裡，線上的橘點就是正在送的位元。']), src: ESC_REFS }) },
  { t: '韌體', html: () => step({
    p: ['電變上有一顆小處理器，什麼時候換相、開關切多快，都寫在它的程式裡，這種程式叫<b>韌體</b>（firmware）。程式可以換，同一塊板子刷上新的韌體，就可能多出原本沒有的功能。',
      '裝好馬達才發現轉反了，不必重焊。在設定裡改轉向，電變會把通電的順序倒過來，效果跟對調任兩條馬達線一樣。按按看，馬達會換個方向轉。'],
    act: seg('e-dir', [[1, '正轉'], [-1, '反轉']], es.dir),
    out: res([['r-seq', '通電順序']]),
    calc: fx('反轉：A→B→C 改成 A→C→B', 'c-dir'),
    notes: '<table class="steps"><tr><th>韌體</th><th>處理器</th><th>特點</th></tr><tr><td>BLHeli_S</td><td>8 位元</td><td>便宜的電變常見，不能回報轉速</td></tr><tr><td>Bluejay</td><td>8 位元</td><td>裝在 BLHeli_S 的板子上，多了雙向 DShot 和 48、96 kHz</td></tr><tr><td>BLHeli_32</td><td>32 位元</td><td>2024 年 6 月停止更新，舊的還能用</td></tr><tr><td>AM32</td><td>32 位元</td><td>開源，現在的主要替代</td></tr></table>' + list(['通常不用拆電變，電腦接飛控就能改設定、換韌體。', `無人機頁那台用的是 ${PE.fw}。`]), src: ESC_REFS }) },
  { t: '單顆與四合一', stack: true, html: () => step({
    p: ['單顆電變綁在機臂上，槳往下吹的風可以直接散熱，壞了也只換一顆。缺點是每顆都要拉電源線，焊點多，整理起來比較亂。8 吋這種長機臂的機器常這樣裝。',
      '四合一把四顆做在同一塊板子上，疊在飛控下面，電源只接一次，也比較輕，5 吋以下的 FPV 幾乎都用它。四顆的熱全擠在中間，壞一顆常常要整塊換。'],
    act: seg('e-layout', [['single', '單顆'], ['stack', '四合一＋飛控']], es.layout, false),
    out: res([['r-sgl', '單顆的發熱'], ['r-heat', '四合一的發熱']]),
    calc: res([['r-per', '每顆用掉額定的幾成'], ['r-tot', '四顆加起來，電池要給']]) + list(['都以滿油門計算，已算進電池壓降。發熱用第 8 步的模型（估計值）。']),
    notes: list(['四合一標的電流是「每一路」的電流。四路加起來，還要看電源線和焊盤受不受得了。']) + PIC([['esc-single', '單顆電變'], ['esc-4in1', '四合一電變']]), src: ESC_REFS }) },
  { t: '發熱與選型', heat: true, html: () => { const o = ops(); return step({
    p: ['開關打開時還是有一點點電阻，電流一過就發熱，電流變兩倍，熱變四倍。每開關一次也會漏掉一些能量，所以把頻率調高，板子也比較燙。拉動電流，看方塊的顏色變紅。',
      `挑電變看「持續電流」。這台滿油門時每顆約 ${fmt(o.If)} A，用 ${PE.A} A 的電變還有餘裕。標籤上另一個比較大的數字是峰值，只能撐幾秒，不能拿來當平常的用量。`],
    act: ctl('e-I', '電流', 0, 60, 0.5) + seg('e-fsw2', [[24, '24 kHz'], [48, '48 kHz'], [96, '96 kHz']], es.fsw2),
    out: chart('cv-loss', 160, '發熱對電流') + legend([['#3b8fd6', '電阻發熱'], ['#d9480f', '全部發熱'], ['#9aa6b4', '懸停、滿油門', 1]]),
    calc: fx(`P<sub>電阻</sub> = ${T('e-I', 'I', '調整電流')}² · 2R<sub>DS(on)</sub>`, 'c-pc') + fx(`P<sub>切換</sub> = ½ · V<sub>dc</sub> · I · t<sub>sw</sub> · ${T('e-fsw2', 'f<sub>sw</sub>', '切換頻率')}`, 'c-ps') + fx('ΔT = (P<sub>電阻</sub> + P<sub>切換</sub>) · R<sub>θ</sub>', 'c-dt') + res([['r-dT', '溫度上升'], ['r-eta', '電變效率'], ['r-mh', '懸停用掉額定的'], ['r-mf', '滿油門用掉額定的'], ['r-pc', '電阻發熱'], ['r-ps', '切換發熱'], ['r-po', '其他發熱']]) + gloss([['R<sub>DS(on)</sub>', `開關打開時的電阻，${EST.rds * 1000} mΩ（估計值）；電流一次經過兩顆。`], ['t<sub>sw</sub>', `每次切換的過渡時間，${EST.tsw * 1e9} ns（估計值）。`], ['R<sub>θ</sub>', `每瓦發熱會升高幾度，${EST.Rth} K/W（估計值，含槳吹的風）。`]]),
    notes: list(['長電源線在開關切換時會產生電壓尖峰，所以輸入端要並聯一顆低阻抗電容。', '無人機頁算馬達用的 85 mΩ 是整條線路加上模型誤差的等效值，不能直接拿來算電變效率。市售電變實測多在 90–97%（經驗值）。', '下圖的四合一電變因為焊接不良，燒掉一顆 MOSFET，電容也鼓起來了。']) + PIC([['esc-4in1', '燒毀的 MOSFET 與鼓脹的電容']]), src: ESC_REFS }); } },
];

// ---------- 鏡頭 ----------
// 每步：注視點 t、視線方向 d、需要放得下的水平半寬 r（依畫面比例算距離）
const SHOT = [
  { t: [0.15, 0, 0], d: [0.35, 0.62, 0.75], r: 1.95 },
  { t: [0.5, 0.36, -0.3], d: [0, 0.4, 1], r: 1.4 },
  { t: [0.5, 0.36, -0.3], d: [0, 0.4, 1], r: 1.4 },
  { t: [1.1, 0, 0], d: [0.1, 0.85, 0.55], r: 1.05 },
  { t: [-0.75, 0, 0.25], d: [-0.3, 0.65, 0.75], r: 1.0 },
  { t: [0.55, 0, 0], d: [0.12, 0.72, 0.72], r: 1.55 },
  { t: [0, 0.12, 0.12], d: [0.5, 0.55, 0.7], r: 0.9 },
  { t: [0.05, 0, 0], d: [0.1, 0.82, 0.6], r: 0.95 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[es.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.62 / tn, s.r / (tn * camera.aspect)) * 1.05;   // r = 水平半寬
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, k: 0 };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['MOSFET ×6', [0.26, 0.1, -0.24]], ['微控制器 MCU', [-0.24, 0.07, 0.2]], ['閘極驅動器', [-0.24, 0.06, -0.2]], ['輸入電容', [-0.5, 0.25, -0.02]], ['電池 + / −', [-1.2, 0.08, -0.12]], ['訊號線（來自飛控）', [-1.2, 0.1, 0.5]], ['三相輸出 A／B／C', [1.05, 0.1, 0.2]], ['無刷馬達', [MOT.x, 0.25, 0]]],
  () => [], () => [],
  () => [['A', [1.05, 0.12, ZW[0]], 'acc'], ['B', [1.05, 0.12, ZW[1]], 'lift'], ['C', [1.05, 0.12, ZW[2]], 'v']],
  () => [['訊號線', [-1.0, 0.13, 0.42]], ['MCU', [-0.24, 0.07, 0.2]]],
  () => [['MCU（執行韌體）', [-0.24, 0.07, 0.2], 'acc'], [es.dir > 0 ? '正轉' : '反轉', [MOT.x, 0.3, 0], 'acc']],
  () => es.layout === 'stack' ? [['飛控', [0.42, 0.4, 0]], ['四合一電變', [0.42, 0.06, 0.3]], ['堆疊螺柱', [-0.3, 0.24, 0.3]], ['輸入電容', [0, 0.1, 0.62]]] : [['單顆電變（每支機臂一顆）', [0, 0.1, -0.32]]],
  () => [['MOSFET（顏色 = 溫度）', [0.26, 0.1, -0.24], 'drag']],
];

// ---------- 說明欄 ----------
function render() {
  const k = es.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'esc', here: '電子調速器', steps: STEPS.map(s => s.t), k, go, prev: ['motor', '馬達', { type: 'brushed', step: 0 }], next: ['battery', '電池'] });
  bind([['e-duty', 'duty'], ['e-thr', 'thr'], ['e-beta', 'beta'], ['e-I', 'I']], es, update);
  segBind('e-fsw', es, 'fsw', update); segBind('e-fsw2', es, 'fsw2', update); segBind('e-proto', es, 'proto', update, false); segBind('e-dir', es, 'dir', update); segBind('e-layout', es, 'layout', update, false);
  const pb = q('e-pause'); if (pb) pb.addEventListener('click', e => { es.paused = !es.paused; e.currentTarget.setAttribute('aria-pressed', es.paused); e.currentTarget.textContent = es.paused ? '播放' : '暫停'; });
  const nb = q('e-next'); if (nb) nb.addEventListener('click', () => { es.paused = true; const b = q('e-pause'); if (b) { b.setAttribute('aria-pressed', true); b.textContent = '播放'; }
    const d = Math.PI / 3; es.ang = (Math.floor(es.ang / d + 1e-6) + 1.5) * d; update(); });
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { es.step = Math.max(0, Math.min(STEPS.length - 1, k)); if (es.step === 6) es.layout = es.layout || 'single'; if (es.step === 7) { const o = ops(); es.I = Math.round(o.Ih * 2) / 2; } render(); goShot(); }

function update() {
  const o = ops(), k6 = Math.floor((((es.ang * es.dir) % TAU) + TAU) % TAU / (Math.PI / 3)) % 6, r = ROWS[k6];
  put('r-v', `${o.Vn.toFixed(1)} V（懸停 ${o.V.toFixed(1)} V）`); put('r-ih', fmt(o.Ih, 1) + ' A'); put('r-if', fmt(o.If, 1) + ' A', o.If > PE.A); put('r-a', PE.A + ' A');
  info.querySelectorAll('#t-six tr[data-k]').forEach(t => t.classList.toggle('on', +t.dataset.k === k6));
  put('c-vl', `第 ${k6 + 1} 段：${EM.PH[r.p]}、${EM.PH[r.n]} 之間 = <b>${o.V.toFixed(1)} V</b>`);
  // PWM
  const D = es.duty / 100, f = es.fsw * 1000, rip = o.V * D * (1 - D) / (EST.L * f);
  put('o-e-duty', es.duty + '%'); put('c-vavg', `= ${D.toFixed(2)} · ${o.V.toFixed(1)} = <b>${(D * o.V).toFixed(1)} V</b>`);
  put('c-ripple', `= ${o.V.toFixed(1)} · ${(D * (1 - D)).toFixed(3)} / (${EST.L * 1e6} µH · ${es.fsw} kHz) = <b>${rip.toFixed(1)} A</b>`);
  put('r-vavg', (D * o.V).toFixed(1) + ' V'); put('r-tsw', (1e6 / f).toFixed(1) + ' µs'); put('r-rip', rip.toFixed(1) + ' A', rip > 5); put('r-ton', (D * 1e6 / f).toFixed(1) + ' µs');
  const cp = q('cv-pwm'); if (cp && cp.offsetParent) drawPWM(cp, D, f, o.V, rip);
  // 換相時機
  put('o-e-beta', es.beta + '°');
  const fe = 7 * o.nh / 60, segT = 1 / (6 * fe);
  put('c-tm', `δ = ${es.beta}° → 過零後 <b>${30 - es.beta}°</b> 換相`);
  put('r-hzc', fmt(6 * fe) + ' 次/s'); put('r-dt', fmt(segT * 1e6) + ' µs'); put('r-adv', fmt(es.beta / 360 / fe * 1e6, 1) + ' µs');
  const cw = q('cv-wv'); if (cw && cw.offsetParent) EM.drawWaves(cw, { thM: es.ang / 7, mode: 'six', beta: es.beta * Math.PI / 180, p: 7 });
  // 協定
  const P = PROTO[es.proto], db = dshotBits(es.thr);
  put('o-e-thr', es.thr + '%');
  const ft = P.bit ? 16 * P.bit : P.frame(es.thr);
  put('c-dv', P.bit ? `= 48 + 1999 · ${(es.thr / 100).toFixed(2)} = <b>${db.val}</b>（CRC = ${db.crc.toString(2).padStart(4, '0')}）` : `類比：脈寬 = <b>${fmt(P.frame(es.thr), 1)} µs</b>`);
  put('r-frame', fmt(ft, 1) + ' µs'); put('r-rate', P.bit ? fmt(1e6 / ft / 1000, 1) + ' kHz' : fmt(1e6 / P.period) + ' Hz'); put('r-res', P.res); put('r-crc', P.crc);
  const cs = q('cv-sig'); if (cs && cs.offsetParent) drawSig(cs, P, db);
  // 韌體
  put('r-fw', PE.fw); put('r-seq', es.dir > 0 ? 'A → B → C' : 'A → C → B'); put('c-dir', es.dir > 0 ? '正轉：導通順序 A→B→C' : '反轉：導通順序改為 <b>A→C→B</b>');
  // 四合一
  const Lf = losses(o.If, 24, o.Vf);
  put('r-tot', fmt(o.Ibf, 1) + ' A'); put('r-per', Math.round(o.If / PE.A * 100) + '%', o.If > PE.A * 0.8); put('r-heat', fmt(4 * Lf.tot, 1) + ' W'); put('r-sgl', fmt(Lf.tot, 1) + ' W');
  // 損耗
  const L = losses(es.I, es.fsw2, o.V);
  put('o-e-I', es.I + ' A');
  put('c-pc', `= ${es.I}² · 2 · ${EST.rds * 1000} mΩ = <b>${L.cond.toFixed(2)} W</b>`);
  put('c-ps', `= ½ · ${o.V.toFixed(1)} · ${es.I} · ${EST.tsw * 1e9} ns · ${es.fsw2} kHz = <b>${L.sw.toFixed(2)} W</b>`);
  put('c-dt', `= ${(L.cond + L.sw).toFixed(2)} W · ${EST.Rth} K/W = <b>${L.dT.toFixed(0)} K</b>（溫差 1 K = 1 °C）`);
  put('r-pc', L.cond.toFixed(2) + ' W'); put('r-ps', L.sw.toFixed(2) + ' W'); put('r-dT', L.dT.toFixed(0) + ' °C', L.dT > 60); put('r-eta', (L.eta * 100).toFixed(1) + '%'); put('r-po', L.other.toFixed(2) + ' W');
  put('r-mh', Math.round(o.Ih / PE.A * 100) + '%'); put('r-mf', Math.round(o.If / PE.A * 100) + '%', o.If > PE.A * 0.8);
  const cl = q('cv-loss'); if (cl && cl.offsetParent) { const a = [], b = []; for (let i = 0; i <= 60; i++) { const x = losses(i, es.fsw2, o.V); a.push([i, x.cond]); b.push([i, x.tot]); }
    const ymax = Math.max(4, losses(60, es.fsw2, o.V).tot);
    plot(cl, [{ pts: a, c: '#3b8fd6' }, { pts: b, c: '#d9480f' }, { vline: o.Ih, c: '#9aa6b4' }, { vline: o.If, c: '#9aa6b4' }, { vline: PE.A, c: '#e5484d' }, { dot: [es.I, L.tot], c: '#ff7a1a' }],
      { x0: 0, x1: 60, y0: 0, y1: ymax, xl: `相電流 0 – 60 A · 紅線 = 額定 ${PE.A} A`, fy: v => v.toFixed(0) + ' W', L: 40 }); }
}
function drawPWM(cv, D, f, V, rip) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 36, R = w - 8, N = Math.max(1, Math.round(125e-6 * f)), X = t => L + t / N * (R - L);   // 12/11：固定 125 µs 時窗，切換頻率越高、脈波越密
  const yv0 = h * 0.46, yv1 = 14, yi = h * 0.74, ia = (h * 0.2) * Math.min(1, rip / 8);
  g.strokeStyle = line; g.lineWidth = 1; [yv0, yi].forEach(y => { g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke(); });
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(L, yv0);
  for (let k = 0; k < N; k++) { g.lineTo(X(k), yv0); g.lineTo(X(k), yv1); g.lineTo(X(k + D), yv1); g.lineTo(X(k + D), yv0); } g.lineTo(R, yv0); g.stroke();
  g.setLineDash([4, 3]); g.strokeStyle = muted; g.beginPath(); const ya = yv0 - (yv0 - yv1) * D; g.moveTo(L, ya); g.lineTo(R, ya); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#3b8fd6'; g.lineWidth = 2; g.beginPath();
  for (let k = 0; k < N; k++) { g.lineTo(X(k), yi + ia / 2); g.lineTo(X(k + D), yi - ia / 2); } g.lineTo(R, yi + ia / 2); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(V.toFixed(0) + ' V', L - 4, yv1 + 4); g.fillText('0', L - 4, yv0 + 4); g.fillText('i', L - 4, yi + 4);
  g.textAlign = 'left'; g.fillText(`平均 ${(D * V).toFixed(1)} V（虛線）· 125 µs 內 ${N} 個週期`, L, h - 4);
}
function drawSig(cv, P, db) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, top = 22, bot = h - 34, L = 8, R = w - 8;
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, bot); g.lineTo(R, bot); g.stroke();
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center';
  if (P.bit) { const bw = (R - L) / 16; let x = L; g.moveTo(x, bot);
    db.b.forEach(b => { const hi = bw * (b ? 0.75 : 0.375); g.lineTo(x, top); g.lineTo(x + hi, top); g.lineTo(x + hi, bot); g.lineTo(x + bw, bot); x += bw; }); g.stroke();
    db.b.forEach((b, i) => { g.fillStyle = i < 11 ? ink : i === 11 ? '#3b8fd6' : '#8e6bd8'; g.fillText(b, L + bw * (i + 0.5), top - 8); });
    g.fillStyle = muted; g.fillText('油門 11 位元', L + bw * 5.5, bot + 14); g.fillText('T', L + bw * 11.5, bot + 14); g.fillText('CRC', L + bw * 14, bot + 14);
    g.fillText(`每位元 ${P.bit.toFixed(2)} µs · 1 = 75% 高、0 = 37.5% 高`, (L + R) / 2, h - 4); }
  else { const t = P.frame(es.thr), span = P.period * 2, X = us => L + us / span * (R - L); g.moveTo(L, bot);
    for (let k = 0; k < 2; k++) { const s = k * P.period; g.lineTo(X(s), bot); g.lineTo(X(s), top); g.lineTo(X(s + t), top); g.lineTo(X(s + t), bot); } g.lineTo(R, bot); g.stroke();
    g.fillStyle = ink; g.fillText(fmt(t, 1) + ' µs', X(t / 2), top - 8);
    g.fillStyle = muted; g.fillText('0', X(0) + 4, bot + 14); g.fillText(fmt(P.period) + ' µs', X(P.period), bot + 14); g.fillText(fmt(span) + ' µs', X(span) - 16, bot + 14); }
}

// ---------- 每格動畫 ----------
const vis = { card: 0, stack: 0 };
const ease = (a, b, dt, s = 0.5) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), dt / s);
const fetBase = new THREE.Color(COL.fet), fetOn = new THREE.Color('#d9480f'), tmp = new THREE.Color();
let pwmT = 0, sigT = 0, last = 0;
function tick(dt) {
  const S = STEPS[es.step], o = ops(), slow = reduceMotion ? 0.3 : 1;
  // 換相角：第 2、3 步慢速、可暫停；其他步依「油門」轉動馬達
  const spin = es.step === 1 || es.step === 2 ? (es.paused ? 0 : 0.9) : es.step === 3 ? 0.9 : es.step === 4 ? es.thr / 100 * 9 : es.step === 7 ? 6 : 4;
  es.ang += dt * spin * slow;
  bellG.rotation.y = -es.dir * es.ang / 7 * (es.step >= 1 && es.step <= 3 ? 7 : 1);
  // 第 4 步：超前角讓 MOSFET 比轉子位置提早切換（電氣角）
  const adv = es.step === 3 ? es.beta * Math.PI / 180 : 0;
  const k6 = Math.floor((((es.ang * es.dir + adv) % TAU) + TAU) % TAU / (Math.PI / 3)) % 6, r = ROWS[k6];
  // PWM 開關（放慢成 2 Hz 方便觀察）
  pwmT = (pwmT + dt * 0.8 * slow) % 1; const pwmOn = es.step !== 2 || pwmT < es.duty / 100;
  // MOSFET 顏色：導通亮橘；第 8 步依溫度
  const L8 = losses(es.I, es.fsw2, o.V);
  for (let p = 0; p < 3; p++) for (let s = 0; s < 2; s++) {
    let on = false; if (S.flow) on = s === 0 ? (p === r.p && pwmOn) : (p === r.n || (es.step === 2 && !pwmOn && p === r.p));
    if (S.heat) { const hk = Math.min(1, L8.dT / 80); fets[p][s].mat.color.copy(tmp.set('#3d4652').lerp(new THREE.Color('#e03131'), hk)); }
    else fets[p][s].mat.color.copy(on ? fetOn : fetBase);
  }
  mcuMat.color.set(es.step === 5 || es.step === 4 ? '#d9480f' : COL.mcu);
  // 電流粒子
  const showP = !!S.flow && stack.visible === false;
  if (showP) { const key = `${r.p}${r.n}${pwmOn ? 1 : 0}`; if (key !== prtKey) { prtKey = key; prtPath = pathFor(r.p, r.n, !pwmOn); prtPath.L = polyLen(prtPath); } }
  prts.forEach(m => { m.visible = showP; if (!showP) return; m.userData.s = (m.userData.s + dt * 0.18 * slow) % 1; m.position.copy(polyAt(prtPath, prtPath.L, m.userData.s)); });
  // 訊號位元
  const showB = !!S.sig, P = PROTO[es.proto], db = dshotBits(es.thr); sigT = (sigT + dt * 0.25 * slow) % 1;
  bits.forEach((m, i) => { m.visible = showB && (P.bit ? true : i < 1); if (!m.visible) return; const s = 1 - ((sigT + i * 0.035) % 1);
    m.position.copy(wSig.userData.curve.getPointAt(s)); m.position.y += 0.03; const big = P.bit ? db.b[i] : 1; m.scale.setScalar(big ? 1 : 0.5); });
  // 電路卡與四合一圖層
  vis.card = ease(vis.card, S.card ? 1 : 0, dt); card.material.opacity = vis.card; card.visible = vis.card > 0.01;
  if (card.visible && (last += dt) > 0.05) { last = 0; const on = [0, 0, 0]; on[r.p] = pwmOn ? 1 : 0; on[r.n] = -1;
    drawCard({ on, hp: r.p, flow: pwmOn, free: es.step === 2 && !pwmOn, title: es.step === 2 ? (pwmOn ? `PWM 導通：Q${r.p + 1}H、Q${r.n + 1}L` : `PWM 關閉：電流經 Q${r.p + 1}L 續流`) : `第 ${k6 + 1} 段：Q${r.p + 1}H、Q${r.n + 1}L 導通` }); cardTex.needsUpdate = true; }
  const wantStack = es.step === 6 && es.layout === 'stack'; single.visible = !wantStack; stack.visible = wantStack;
  if (wantStack) fets4.forEach((f, i) => f.mat.color.set(i % 6 === k6 ? '#d9480f' : COL.fet));
  if ((tick.t = (tick.t || 0) + dt) > 0.1 && (es.step === 1 || es.step === 2 || es.step === 3)) { tick.t = 0; update(); }
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); }
new ResizeObserver(resize).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('esc'); if (p) { es.ctx = p.from ? p : null; if (p.step != null) es.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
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
  if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[es.step]());
});
