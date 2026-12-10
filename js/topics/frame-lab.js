// 原理圖鑑｜無人機 10 機架
// 整機 CAD（MARK4 8″ 等使用者提供的 STEP 轉檔）放在原點；x = 40 處是可切換構型的示意機架，x = −40 處是單支機臂的懸臂樑。
// 場景 1 單位 = 0.1 m。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { limitZoom } from './zoom-limit.js?v=1120';

const $ = id => document.getElementById(id);
const canvas = $('frcanvas'), stage = canvas.parentElement, info = $('frinfo');
const active = () => document.body.dataset.view === 'frame';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, G0 = 9.80665;

// ---------- 規格 ----------
const FRAME = { name: 'MARK4 8″', wb: 367, mass: 215, mat: 'T700 碳纖維' };
// 材料：E（GPa）、ρ（kg/m³）；碳纖維板為 0/90 編織板面內模數（估計值）
const MATS = { cf: ['碳纖維板', 60, 1550, '#343a40'], al: ['6061 鋁合金', 69, 2700, '#ced4da'], g10: ['玻纖板 G10', 20, 1850, '#94d82d'], pla: ['PLA 列印', 3.5, 1240, '#74c0fc'], pa: ['尼龍 PA12', 1.7, 1010, '#f1f3f5'] };
const TIP = 0.062;           // 馬達 49 g + 8 吋槳約 13 g（kg，估計值）
const TYPES = {
  x: ['四軸 X', 4], plus: ['四軸 +', 4], h: ['四軸 H', 4], dc: ['死貓 Deadcat', 4], hex: ['六軸 X', 6], y6: ['Y6 共軸', 6], x8: ['X8 共軸', 8] };
const fs = { step: 0, type: 'x', wb: 367, pin: 8, mat: 'cf', L: 160, w: 14, t: 5, shift: 0, aw: 14, dm: 0, ctx: null };
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
function base() { const o = droneOps(); const m = (o && o.mass ? o.mass : 1138) / 1000, Tmax = o && o.Tmax ? o.Tmax : 9.1, n = o ? o.hover.n : 7000, nf = o ? o.full.n : 12600, D = (window.PARTS && window.PARTS.prop && window.PARTS.prop.d) || 8;
  const T40 = o && o.T40 ? o.T40 : 7.1, uhD = o && o.uhD ? o.uhD : 0.30, d40 = o && o.d40 ? o.d40 : 0.6, twrI = o && o.twrIdeal ? o.twrIdeal : 8.0;
  return { m, Tmax, T40, uhD, d40, twrI, n, nf, D, live: !!o }; }

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2.2, 1.6); scene.add(sun);
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 120;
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
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
function arrow(par, from, len, color, r = 0.05) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g);
  const sh = M(new THREE.CylinderGeometry(r, r, 1, 10), color, false), hd = M(new THREE.ConeGeometry(r * 2.6, r * 6, 14), color, false);
  g.add(sh); g.add(hd); g.userData = { sh, hd, r }; setLen(g, len); return g;
}
function setLen(g, len) { const hl = g.userData.r * 6, L = Math.max(0.001, Math.abs(len) - hl); g.visible = Math.abs(len) > 0.03;
  g.scale.y = len < 0 ? -1 : 1; g.userData.sh.scale.y = L; g.userData.sh.position.y = L / 2; g.userData.hd.position.y = L + hl / 2; }

// ---------- 整機 CAD ----------
const body = new THREE.Group(); scene.add(body);
const MOTORS = []; let battery = null, batHome = null, wbModel = FRAME.wb;
const SYS_COL = { frame: '#495057', motor: '#f08c00', prop: '#ced4da', power: '#e03131', fc: '#868e96', comms: '#1c7ed6', guard: '#dee2e6', screw: '#868e96' };
let modelTried = false;
function sysOf(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.sys) return n.userData; return {}; }
function loadModel() {
  if (modelTried) return; modelTried = true;
  if (!window.DRONE_GLB_B64) { if (window.ASSET) ASSET.drone().then(() => { modelTried = false; loadModel(); }, () => {}); return; }   // 模型資料按需下載（js/core/asset-load.js）
  setTimeout(() => {
    try {
      const bin = atob(window.DRONE_GLB_B64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      new GLTFLoader().parse(u.buffer, '', g => build(g.scene), e => console.warn(e));
    } catch (e) { console.warn(e); }
  }, 50);
}
function build(model) {
  model.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.scale.setScalar(10); holder.position.copy(c).multiplyScalar(-10); body.add(holder); holder.add(model);
  const ms = [], mp = []; model.traverse(o => { if (o.isMesh) ms.push(o); });
  ms.forEach(o => { const ud = sysOf(o), sys = ud.sys || 'frame', tex = o.material && o.material.map;
    o.material = tex ? new THREE.MeshBasicMaterial({ map: tex, transparent: true }) : toon(SYS_COL[sys] || '#adb5bd', sys === 'prop' ? { transparent: true, opacity: 0.4 } : {});
    if (!tex && o.geometry.attributes.position.count > 30 && sys !== 'prop') o.add(new THREE.Mesh(o.geometry, outlineMat));
    if (ud.part === 'motor' && !ud.wire) mp.push(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())); });
  const groups = {}; mp.forEach(p => { const k = (p.x < c.x ? 'F' : 'B') + (p.z < c.z ? 'R' : 'L'); (groups[k] ||= []).push(p); });
  for (const k of ['FR', 'BL', 'FL', 'BR']) { const g = groups[k]; if (!g) continue; const p = g.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / g.length).sub(c).multiplyScalar(10); MOTORS.push({ k, p }); }
  if (MOTORS.length === 4) { const a = MOTORS.find(m => m.k === 'FR').p, b = MOTORS.find(m => m.k === 'BL').p; wbModel = Math.hypot(a.x - b.x, a.z - b.z) * 100; }
  battery = model.getObjectByName('MOVE_ALL_Battery_6S'); if (battery) batHome = battery.position.clone();
  // 推力箭頭與軸距量線
  MOTORS.forEach(m => { m.arrow = arrow(body, [m.p.x, m.p.y + 0.5, m.p.z], 1, '#2f9e44', 0.06); });
  const fr = MOTORS.find(m => m.k === 'FR'), bl = MOTORS.find(m => m.k === 'BL');
  if (fr && bl) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([fr.p.clone().setY(fr.p.y + 0.35), bl.p.clone().setY(bl.p.y + 0.35)]), new THREE.LineDashedMaterial({ color: '#d9480f', dashSize: 0.2, gapSize: 0.12 })); l.computeLineDistances(); body.add(l); wbLine = l; }
  update();
}
let wbLine = null;
const cgMark = new THREE.Group(); body.add(cgMark);
{ const s = new THREE.SphereGeometry(0.16, 16, 12); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6, i * Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: i % 2 ? '#212529' : '#ffd43b', side: THREE.DoubleSide })); cgMark.add(q); } cgMark.add(new THREE.Mesh(s, outlineMat)); }
cgMark.position.y = 0.3;

// ---------- 示意機架（x = 40） ----------
const FX = 40;
const demo = new THREE.Group(); demo.position.set(FX, 0, 0); scene.add(demo);
function layout(type, wb) {
  const R = wb / 2 / 1000, deg = Math.PI / 180, P = [];
  const ring = (n, off, coax) => { for (let i = 0; i < n; i++) { const a = off + i * TAU / n; P.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, coax, dir: i % 2 ? 1 : -1, arm: [0, 0] }); } };
  if (type === 'x') ring(4, 45 * deg); else if (type === 'plus') ring(4, 0); else if (type === 'hex') ring(6, 30 * deg);
  else if (type === 'y6') ring(3, 0, true); else if (type === 'x8') ring(4, 45 * deg, true);
  else if (type === 'h') { for (const [sx, sz, d] of [[1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, -1]]) P.push({ x: sx * R * 0.62, z: sz * R * 0.78, dir: d, arm: [sx * R * 0.62, 0] }); }
  else if (type === 'dc') { P.push({ x: R * 0.5, z: R * 0.87, dir: -1, arm: [0, 0] }, { x: R * 0.5, z: -R * 0.87, dir: 1, arm: [0, 0] }, { x: -R * 0.74, z: R * 0.67, dir: 1, arm: [0, 0] }, { x: -R * 0.74, z: -R * 0.67, dir: -1, arm: [0, 0] }); }
  return P;
}
function buildDemo() {
  while (demo.children.length) demo.remove(demo.children[0]);
  const P = layout(fs.type, fs.wb), Rp = fs.pin * 0.0254 / 2 * 10, B = base();
  const plate = M(new THREE.BoxGeometry(fs.type === 'h' ? fs.wb * 0.0062 + 0.3 : 1.4, 0.12, fs.type === 'h' ? 0.9 : 1.0), '#495057'); demo.add(plate);
  let overlap = false;
  P.forEach((p, i) => {
    const mx = p.x * 10, mz = p.z * 10, ax = p.arm[0] * 10, az = p.arm[1] * 10, L = Math.hypot(mx - ax, mz - az);
    const arm = M(new THREE.BoxGeometry(L, 0.08, 0.16), '#343a40'); arm.position.set((mx + ax) / 2, 0, (mz + az) / 2); arm.rotation.y = -Math.atan2(mz - az, mx - ax); demo.add(arm);
    const lv = p.coax ? [0.32, -0.32] : [0.18];
    lv.forEach((y, j) => { const dir = p.coax ? (j ? -p.dir : p.dir) : p.dir;
      put3(demo, M(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 18), '#f08c00'), mx, y - Math.sign(y) * 0.05, mz);
      // 槳盤：與相鄰非同軸槳盤重疊者標紅
      const hit = P.some((q, k) => k !== i && Math.hypot((q.x - p.x) * 10, (q.z - p.z) * 10) < 2 * Rp - 1e-6);
      overlap = overlap || hit;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(Rp, 48), new THREE.MeshBasicMaterial({ color: hit ? '#e03131' : (dir > 0 ? '#1c7ed6' : '#f08c00'), transparent: true, opacity: hit ? 0.35 : 0.22, side: THREE.DoubleSide, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.set(mx, y + 0.08 * Math.sign(y), mz); demo.add(disc);
      const rim = new THREE.Mesh(new THREE.RingGeometry(Rp - 0.02, Rp, 48), new THREE.MeshBasicMaterial({ color: hit ? '#e03131' : '#495057', side: THREE.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.copy(disc.position); demo.add(rim);
      // 轉向箭頭
      const arc = M(new THREE.TorusGeometry(Rp * 0.55, 0.025, 6, 24, Math.PI * 0.8), dir > 0 ? '#1c7ed6' : '#f08c00', false); arc.rotation.x = -Math.PI / 2; arc.rotation.z = dir > 0 ? 0 : Math.PI; arc.position.copy(disc.position).add(new THREE.Vector3(0, 0.02, 0)); demo.add(arc);
    }); });
  put3(demo, M(new THREE.ConeGeometry(0.18, 0.4, 12), '#e03131', false), 1.3, 0.3, 0).rotation.z = -Math.PI / 2;
  demo.userData = { P, overlap, Rp };
}

// ---------- 單支機臂懸臂樑（x = −40，放大 2 倍） ----------
const AX = -40, ASC = 20;   // 1 m = 20 單位
const armG = new THREE.Group(); armG.position.set(AX, 0, 0); scene.add(armG);
const clamp = put3(armG, M(new THREE.BoxGeometry(0.8, 1.4, 1.4), '#868e96'), -0.4, 0, 0);
const SEG = 16; let armSegs = [], tipMotor = null, tipArrow = null, armMat = toon('#343a40');
function buildArm() {
  armSegs.forEach(s => armG.remove(s)); armSegs = [];
  const L = fs.L / 1000 * ASC, w = fs.w / 1000 * ASC, t = Math.max(0.03, fs.t / 1000 * ASC);
  armMat.color.set(MATS[fs.mat][3]);
  for (let i = 0; i < SEG; i++) { const s = M(new THREE.BoxGeometry(L / SEG * 1.02, t, w), armMat); s.position.set((i + 0.5) * L / SEG, 0, 0); armG.add(s); armSegs.push(s); }
  if (!tipMotor) { tipMotor = M(new THREE.CylinderGeometry(0.36, 0.36, 0.42, 24), '#f08c00'); armG.add(tipMotor); tipArrow = arrow(armG, [0, 0, 0], 1, '#2f9e44', 0.06); }
}
function bendArm(tipY) {
  const L = fs.L / 1000 * ASC;
  armSegs.forEach((s, i) => { const x = (i + 0.5) / SEG, y = tipY * (3 * x * x - x * x * x) / 2, d = tipY * (6 * x - 3 * x * x) / 2 / L; s.position.y = y; s.rotation.z = Math.atan(d); });
  tipMotor.position.set(L * 0.95, tipY + 0.3, 0); tipArrow.position.set(L * 0.95, tipY + 0.55, 0);
}

// ---------- 標籤 ----------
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

// ---------- 力學 ----------
function armCalc() {
  const [nm, E9, rho] = MATS[fs.mat], E = E9 * 1e9, L = fs.L / 1000, w = fs.w / 1000, t = fs.t / 1000;
  const I = w * t ** 3 / 12, EI = E * I, k = 3 * EI / L ** 3, ma = rho * w * t * L, Me = TIP + 0.24 * ma, f1 = Math.sqrt(k / Me) / TAU;
  const B = base(), Th = B.m * G0 / 4, dH = Th / k, dM = B.Tmax / k, sig = B.Tmax * L * (t / 2) / I;
  return { nm, E, rho, I, EI, k, ma, f1, dH, dM, sig, fm: B.n / 60, fmF: B.nf / 60, Th, Tmax: B.Tmax };
}

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>J. M. Gere, B. J. Goodno, <i>Mechanics of Materials</i>, 9th ed., Cengage, 2018, Ch. 9（懸臂樑撓度）。</li><li>S. S. Rao, <i>Mechanical Vibrations</i>, 6th ed., Pearson, 2017（含端點質量的等效質量）。</li><li>PX4 User Guide, “Multicopter Airframe Reference”、“Vibration Isolation.”</li><li>M. Ashby, <i>Materials Selection in Mechanical Design</i>, 5th ed., Elsevier, 2017（比剛度）。</li></ul>`;
const STEPS = [
  { t: '角色與規格', e: 'Role & Spec', s: '規格', html: () => `
    <p>機架把所有零件固定在正確的位置：馬達間距決定能用多大的槳，機臂剛性決定振動傳到飛控的多寡，電池位置決定重心。本機使用 ${FRAME.name} 碳纖維機架。</p>
    <table class="steps"><tr><th>項目</th><th>數值</th></tr>
      <tr><td>軸距（對角馬達中心距）</td><td id="t-wb"></td></tr><tr><td>機架重量</td><td>${FRAME.mass} g</td></tr>
      <tr><td>材料</td><td>${FRAME.mat}</td></tr><tr><td>槳</td><td id="t-prop"></td></tr><tr><td>全機起飛重量</td><td id="t-m"></td></tr></table>
    ${gloss([['軸距', '對角兩顆馬達軸心的距離（wheelbase，mm），機架尺寸的通用標示法。'], ['T700', '東麗（Toray）T700 等級碳纖維，拉伸強度高，常用於無人機板材。']])}
    <ul class="simple small"><li>3D 為無人機頁的整機模型，橘色虛線是軸距。</li><li>機架只佔全機約兩成重量，卻決定了其他零件的上限。</li></ul>` },
  { t: '機架構型', e: 'Airframe Types', s: '構型', html: () => `
    <p>同樣是多旋翼，馬達的數量與排列有很多種。藍色槳盤順時針、橘色逆時針，相鄰槳反向轉才能抵消反扭矩。紅色箭頭是機頭。</p>
    <div class="ctl"><label>構型</label>${seg('f-type', [['x', 'X'], ['plus', '+'], ['h', 'H'], ['dc', '死貓'], ['hex', '六軸'], ['y6', 'Y6'], ['x8', 'X8']], fs.type)}</div>
    <table class="steps"><tr><th>構型</th><th>馬達</th><th>特點</th></tr>
      <tr><td>四軸 X</td><td>4</td><td>最常見；滾轉、俯仰對稱，混控最簡單</td></tr>
      <tr><td>四軸 +</td><td>4</td><td>單顆馬達負責一軸，早期飛控常用；前方有槳擋鏡頭</td></tr>
      <tr><td>四軸 H</td><td>4</td><td>機身長、空間大，好裝電池與酬載；滾轉與俯仰慣量不同</td></tr>
      <tr><td>死貓 Deadcat</td><td>4</td><td>前臂外張，槳不入鏡；前後推力需不對稱分配</td></tr>
      <tr><td>六軸 X</td><td>6</td><td>失去一顆馬達仍可能降落；載重大、較耗電</td></tr>
      <tr><td>Y6 共軸</td><td>6</td><td>三臂上下對轉，體積小；下槳在上槳的尾流中，效率較低</td></tr>
      <tr><td>X8 共軸</td><td>8</td><td>四軸尺寸、八顆動力；高備援，但共軸效率損失約 15–25%（估計值）</td></tr></table>
    ${res([['r-n', '馬達數', ''], ['r-red', '單顆失效後', '能否控制偏航以外的姿態'], ['r-ovl', '槳盤干涉', '相鄰槳盤是否重疊']])}
    <ul class="simple small"><li>四軸任一顆馬達失效就無法同時控制三軸力矩，只能盡量迫降；六軸以上有冗餘，但需飛控支援容錯混控。</li><li>改構型時，第 8 節的混控矩陣也要跟著改（PX4 參數 CA_AIRFRAME）。</li></ul>` },
  { t: '軸距與槳尺寸', e: 'Wheelbase & Prop Size', s: '軸距', html: () => `
    <p>槳不能互打：相鄰兩顆馬達的距離決定槳的最大直徑。馬達平均分布在圓上時，相鄰距離等於軸距乘以 sin(180° ÷ n)。實際還要再留 5–10 mm 間隙，避免槳葉變形或振動時碰撞。</p>
    ${ctl('f-wb', '軸距', 150, 900, 1)}${ctl('f-pin', '槳直徑', 3, 20, 0.5)}
    ${fx(`D<sub>max</sub> = ${T('f-wb', 'W')} · sin(180° ÷ n)`, 'c-dmax')}
    ${fx('槳盤面積比 = n · π (D/2)² ÷ π (W/2 + D/2)²', 'c-area')}
    ${gloss([['W', '軸距（mm）。'], ['n', '同一圈上的馬達位置數（共軸算一個位置）。'], ['D<sub>max</sub>', '槳尖剛好相碰的直徑（mm）。']])}
    ${res([['r-dmax', '最大槳徑', ''], ['r-gap', '槳尖間隙', '建議 ≥ 5 mm'], ['r-disk', '總槳盤面積', '面積越大，懸停越省電'], ['r-load', '槳盤負載', '全機重 ÷ 槳盤面積']])}
    <ul class="simple small"><li>動量理論（第 2 節）：同樣推力下，槳盤面積越大，誘導速度越低，懸停功率越小；所以在不互打的前提下，槳越大越省電。</li><li>槳變大，轉動慣量也變大，馬達加減速變慢，控制頻寬（第 8 節）下降。</li></ul>` },
  { t: '材料選擇', e: 'Materials', s: '材料', html: () => `
    <p>機臂要又輕又硬。剛性由楊氏模數決定，重量由密度決定；同樣的截面積，比剛度（E/ρ）越高的材料越好。碳纖維比剛度高、阻尼也好，是主流；列印塑膠便宜好改，但軟很多。</p>
    <div class="ctl"><label>材料</label>${seg('f-mat', [['cf', '碳纖維'], ['al', '鋁'], ['g10', 'G10'], ['pla', 'PLA'], ['pa', '尼龍']], fs.mat)}</div>
    <table class="steps" id="matt"></table>
    ${fx(`δ = F L³ ÷ (3 E I)，I = w t³ ÷ 12`, 'c-def')}
    ${fx('同剛度時質量 ∝ ρ ÷ E<sup>1/3</sup>（只加厚 t）', 'c-eq')}
    ${gloss([['E', '楊氏模數（Young’s modulus，GPa）：材料抵抗變形的能力。'], ['ρ', '密度（kg/m³）。'], ['I', '截面慣性矩（m⁴）：與厚度的三次方成正比，所以加厚比加寬有效。'], ['δ', '機臂端點撓度（m）。']])}
    ${res([['r-dH', '懸停時端點下垂', 'F = 懸停推力'], ['r-dM', '滿油門時端點下垂', 'F = 最大推力'], ['r-ma', '單支機臂質量', 'ρ w t L'], ['r-sig', '根部最大彎曲應力', 'M c ÷ I']])}
    <ul class="simple small"><li>3D 機臂的下垂量放大顯示。碳纖維板的面內模數依編織方式約 40–70 GPa（估計值），本頁取 60 GPa。</li><li>同樣尺寸改成 PLA，下垂約增加 17 倍；要達到相同剛度，厚度需增加約 2.6 倍。</li></ul>` },
  { t: '機臂剛性與共振', e: 'Arm Stiffness & Resonance', s: '共振', html: () => `
    <p>機臂加上末端的馬達，就是一個彈簧＋質量系統，有自己的共振頻率。如果馬達轉速頻率或槳葉通過頻率剛好落在共振附近，振動會被放大，傳進飛控干擾陀螺儀（第 7 節步驟 8）。</p>
    ${ctl('f-L', '機臂長度', 80, 300, 1)}${ctl('f-w', '機臂寬度', 6, 30, 0.5)}${ctl('f-t', '機臂厚度', 2, 10, 0.5)}
    <canvas id="cv-res" class="anim" style="height:170px" aria-label="共振頻率與馬達頻率"></canvas>
    <div class="legend-row"><span style="--c:#7048e8">機臂共振 f₁</span><span style="--c:#f08c00">馬達轉頻（懸停→滿油門）</span><span style="--c:#e03131">槳葉通過頻率</span></div>
    ${fx(`f<sub>1</sub> = (1 ÷ 2π) √(k ÷ (M + 0.24 m<sub>arm</sub>))，k = 3EI ÷ ${T('f-L', 'L')}³`, 'c-f1')}
    ${gloss([['k', '端點彎曲剛度（N/m）。'], ['M', `端點質量（kg）：馬達＋槳約 ${TIP * 1000} g（估計值）。`], ['0.24 m<sub>arm</sub>', '均勻懸臂樑本身質量的等效端點質量（Rayleigh 法）。'], ['f<sub>1</sub>', '第一彎曲模態頻率（Hz）。']])}
    ${res([['r-f1', '機臂共振頻率', ''], ['r-fm', '懸停馬達轉頻', 'n ÷ 60'], ['r-ratio', '共振 ÷ 懸停轉頻', '遠離 1 較安全；但也要高於陀螺儀濾波截止頻率與控制頻寬'], ['r-k', '端點剛度', '3EI ÷ L³']])}
    <ul class="simple small"><li>3D 機臂以放大的振幅示範第一模態。</li><li>實際機架還有扭轉模態、機身板的模態，且馬達座鎖固方式會改變邊界條件；本頁只算最主要的彎曲模態（估計值）。</li><li>機臂越長、越細、越軟，共振頻率越低，越容易落進馬達的工作頻帶。</li></ul>` },
  { t: '重心', e: 'Center of Gravity', s: '重心', html: () => `
    <p>重心不在四顆馬達的中心時，前後（或左右）的馬達必須出不同的推力才能平衡，出力多的那側會先用完餘裕，控制權變少、也更耗電。電池最重，它的位置幾乎決定了重心。</p>
    ${ctl('f-shift', '電池往前移', -60, 60, 1)}
    ${fx(`x<sub>cg</sub> = m<sub>bat</sub> · ${T('f-shift', 's')} ÷ m`, 'c-cg')}
    ${fx('T<sub>前</sub> = W (a + x<sub>cg</sub>) ÷ 4a，T<sub>後</sub> = W (a − x<sub>cg</sub>) ÷ 4a', 'c-tf')}
    ${gloss([['s', '電池相對原位置的前後位移（mm）。'], ['a', '馬達到機身中心的前後距離（mm）：X 型為軸距 ÷ 2√2。'], ['W', '全機重量（N）。']])}
    ${res([['r-xcg', '重心前移', ''], ['r-tf', '前方每顆推力', ''], ['r-tr', '後方每顆推力', ''], ['r-head', '前方馬達懸停油門', '懸停佔空比 × √(T<sub>前</sub> ÷ T<sub>懸停</sub>)，轉速約 ∝ √推力（估計值）']])}
    <ul class="simple small"><li>黑黃圓球為重心，綠色箭頭長度為各馬達推力。</li><li>上下方向的重心位置不影響靜態平衡；「重心越低越穩」的直覺不適用於多旋翼，姿態穩定完全靠控制器。</li></ul>` },
  { t: '下洗遮擋', e: 'Downwash Blockage', s: '遮擋', html: () => `
    <p>螺旋槳往下吹的氣流（下洗，downwash）打到下方的機臂，會產生向下的力抵銷一部分推力。機臂越寬、槳越小，被擋住的比例越高。</p>
    ${ctl('f-aw', '槳下方機臂寬度', 6, 40, 1)}
    ${fx('遮擋比例 = w · (R − r<sub>h</sub>) ÷ (π R²)', 'c-blk')}
    ${fx('推力損失 ≈ 遮擋比例 × 1.0（估計值）', 'c-loss')}
    <p class="small adv-only">係數 1.0 是只看投影面積的簡化估計。槳下方的氣流比槳盤處更快，機臂還有形狀阻力，實際損失可能比這個估計大（推測，需實測確認）。</p>
    ${gloss([['w', '槳正下方機臂寬度（mm）。'], ['R', '槳半徑（mm）。'], ['r<sub>h</sub>', '槳轂半徑（mm）：中心附近幾乎不產生推力，取 15 mm。']])}
    ${res([['r-blk', '遮擋比例', ''], ['r-loss', '推力損失（估計值）', ''], ['r-pw', '懸停多耗功率', '功率 ∝ 推力^1.5']])}
    <ul class="simple small"><li>左側 3D：藍色是槳下方的氣流柱，紅色是被機臂擋住的部分；拉寬機臂，紅色變寬，綠色推力箭頭變短。</li><li>把馬達反裝成推式（pusher，槳在機臂下方）可以避開下洗遮擋，但機臂改成擋進氣，損失較小。</li><li>機臂做成窄而高的截面，同時減少遮擋又維持剛性（I 與厚度三次方成正比）。</li></ul>` },
  { t: '重量與推重比', e: 'Weight Budget', s: '重量', html: () => `
    <p>機架每多 1 克，就要多 1 克的推力把它舉起來。推重比（thrust-to-weight ratio）決定機動餘裕：太低時，風一大就沒有力氣修正姿態。一般建議 2 以上，競速機可達 8 以上。</p>
    ${ctl('f-dm', '機架加重', -100, 300, 5)}
    ${fx('推重比 = n · T<sub>40A</sub> ÷ (m g)', 'c-twr')}
    ${fx('P<sub>hover</sub> ∝ m<sup>1.5</sup>（動量理論）', 'c-ph')}
    ${gloss([['T<sub>40A</sub>', '單顆推力（N）：電池電流限制在原廠上限 40 A 時，由無人機頁的槳與馬達算出，已計入電池內阻壓降（估計值）。'], ['m', '全機質量（kg）。']])}
    ${res([['r-mt', '全機質量', ''], ['r-twr', '推重比（設計值）', '電池 40 A 上限；建議 ≥ 2'], ['r-uh', '懸停油門（佔空比）', '轉速約 ∝ √推力（估計值）'], ['r-ft', '飛行時間變化', '與原設計相比'], ['r-twrp', '推重比（瞬間滿油門）', '超過電池上限，每芯約 2.2 V'], ['r-twri', '推重比（理想）', '不計電池壓降']])}
    <ul class="simple small"><li>推重比有三種算法：理想值不計電池壓降；瞬間滿油門已計入壓降，但電池電流超過原廠上限、每芯掉到約 2.2 V，只能瞬間出現；設計時用電池 40 A 上限的值。</li><li>懸停油門以佔空比表示（馬達端電壓 ÷ 電池端電壓）；括號內是電池 40 A 上限時的佔空比，懸停超過上限的 80% 時標紅，代表控制餘裕不足。</li><li>飛行時間的變化只計入懸停功率，未計入多載電池的情況。</li></ul>
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0, 0], d: [0.6, 0.75, 0.7], r: 3.6 },
  { t: [FX, 0, 0], d: [0.45, 1, 0.55], r: 3.4 },
  { t: [FX, 0, 0], d: [0.1, 1, 0.15], r: 3.8 },
  { t: [AX + 1.8, 0, 0], d: [0.15, 0.35, 1], r: 2.4 },
  { t: [AX + 1.8, 0, 0], d: [0.15, 0.35, 1], r: 2.4 },
  { t: [0, 0, 0], d: [0.05, 0.45, 1], r: 3.4 },
  { t: [0, 0, 0], d: [0.6, 0.75, 0.7], r: 3.6 },
  { t: [0, 0, 0], d: [0.6, 0.5, 0.7], r: 3.6 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[fs.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const BW = v => body.localToWorld(v.clone()).toArray();
const mLab = f => MOTORS.map(m => [f(m), BW(m.p.clone().add(new THREE.Vector3(0, 0.7, 0)))]);
const LABELS = [
  () => [['軸距 ' + FRAME.wb + ' mm', [0, 0.75, 0]], ['機頭', BW(new THREE.Vector3(-2.3, 0.3, 0))]],
  () => [[TYPES[fs.type][0], [FX, 0.9, 0]], ['機頭', [FX + 1.6, 0.5, 0]]],
  () => [[`軸距 ${fs.wb} mm、${fs.pin}″ 槳`, [FX, 0.6, 0]]],
  () => [[MATS[fs.mat][0] + ' 機臂', [AX + 1.2, 0.5, 0.4]], ['機身夾持', [AX - 0.4, 0.9, 0]], ['馬達＋槳', [AX + fs.L / 1000 * ASC, 0.9, 0]]],
  () => [['第一彎曲模態（放大）', [AX + 1.2, 0.8, 0.4]]],
  () => [['重心', cgMark.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.35, 0)).toArray()], ['機頭', BW(new THREE.Vector3(-2.3, 0.3, 0))]],
  () => mLab(() => '槳下機臂'),
  () => [['推重比 ' + fmt(twrNow, 1), [0, 1.2, 0]]],
];

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[fs.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">10 · 機架原理</div><h2>機架 Airframe</h2><p class="sub">${FRAME.name} · ${FRAME.wb} mm · ${FRAME.mat}</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === fs.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${fs.step + 1}／${n}</div><h3>${S.t}<span class="en">${S.e}</span></h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="f-prev" ${fs.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="f-fwd">${fs.step < n - 1 ? `下一步：${STEPS[fs.step + 1].t} →` : '無人機全部完成：回到無人機 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'frame', fs.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('f-prev').addEventListener('click', () => go(fs.step - 1));
  q('f-fwd').addEventListener('click', () => fs.step < n - 1 ? go(fs.step + 1) : back());
  bind([['f-wb', 'wb'], ['f-pin', 'pin'], ['f-L', 'L'], ['f-w', 'w'], ['f-t', 't'], ['f-shift', 'shift'], ['f-aw', 'aw'], ['f-dm', 'dm']], fs, update);
  segBind('f-type', fs, 'type', () => { update(); }, false); segBind('f-mat', fs, 'mat', () => { update(); }, false);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { fs.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); }
const back = () => window.LINK && window.LINK.go('drone', { open: 'frame:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

let demoKey = '', armKey = '', twrNow = 0, arm = null, thrust = null;
function update() {
  const B = base(), W = B.m * G0;
  // 1
  put("t-wb", `${FRAME.wb} mm`);   /* 12/10：不再並列模型量測值（370 mm），避免同頁兩個數字 */ put('t-prop', `${B.D}″ × ${(window.PARTS && window.PARTS.prop && window.PARTS.prop.p) || 3.8}，${(window.PARTS && window.PARTS.prop && window.PARTS.prop.blades) || 2} 葉`); put('t-m', fmt(B.m * 1000) + ' g' + (B.live ? '' : '（預設）'));
  // 2、3 示意機架
  const dk = [fs.type, fs.wb, fs.pin].join(); if (dk !== demoKey) { buildDemo(); demoKey = dk; }
  const P = demo.userData.P || [], nPos = P.length, nMot = TYPES[fs.type][1];
  put('r-n', nMot + ' 顆'); put('r-red', nMot >= 6 ? '可（需容錯混控）' : '不能完整控制', nMot < 6); put('r-ovl', demo.userData.overlap ? '重疊！' : '無', demo.userData.overlap);
  let dmin = Infinity; P.forEach((p, i) => P.forEach((q2, j) => { if (j > i) dmin = Math.min(dmin, Math.hypot(p.x - q2.x, p.z - q2.z) * 1000); }));
  const D = fs.pin * 25.4, nRing = nPos, dmax = fs.wb * Math.sin(Math.PI / nRing);
  put('o-f-wb', fmt(fs.wb) + ' mm'); put('o-f-pin', fmt(fs.pin, 1) + '″（' + fmt(D) + ' mm）');
  put('r-dmax', fmt(Math.min(dmax, dmin)) + ' mm（' + fmt(Math.min(dmax, dmin) / 25.4, 1) + '″）'); put('r-gap', fmt(dmin - D) + ' mm', dmin - D < 5);
  const disk = nPos * Math.PI * (D / 2000) ** 2; put('r-disk', fmt(disk * 1e4) + ' cm²'); put('r-load', fmt(W / disk) + ' N/m²');
  put('c-dmax', `= ${fs.wb} × sin(180° ÷ ${nRing}) = <b>${fmt(dmax)} mm</b>${fs.type === 'h' || fs.type === 'dc' ? '（H、死貓構型以實際最近的兩顆計算）' : ''}`);
  put('c-area', `${nPos} × π × (${fmt(D / 2)} mm)² = <b>${fmt(disk * 1e4)} cm²</b>`);
  // 4、5 機臂
  const ak = [fs.mat, fs.L, fs.w, fs.t].join(); if (ak !== armKey) { buildArm(); armKey = ak; }
  arm = armCalc();
  put('o-f-L', fmt(fs.L) + ' mm'); put('o-f-w', fmt(fs.w, 1) + ' mm'); put('o-f-t', fmt(fs.t, 1) + ' mm');
  const mt = q('matt'); if (mt) { const ref = MATS.cf; mt.innerHTML = '<tr><th>材料</th><th>E（GPa）</th><th>ρ（kg/m³）</th><th>E/ρ</th><th>同剛度相對質量</th></tr>' + Object.entries(MATS).map(([k, [nm, E, r]]) =>
    `<tr class="${k === fs.mat ? 'on' : ''}"><td>${nm}</td><td>${E}</td><td>${r}</td><td>${fmt(E * 1000 / r, 1)}</td><td>${fmt((r / Math.cbrt(E)) / (ref[2] / Math.cbrt(ref[1])), 2)}</td></tr>`).join(''); }
  put('r-dH', fmt(arm.dH * 1000, 2) + ' mm'); put('r-dM', fmt(arm.dM * 1000, 1) + ' mm', arm.dM * 1000 > 5); put('r-ma', fmt(arm.ma * 1000, 1) + ' g'); put('r-sig', fmt(arm.sig / 1e6) + ' MPa');
  put('c-def', `I = ${fs.w} × ${fs.t}³ ÷ 12 = ${fmt(arm.I * 1e12)} mm⁴；δ<sub>懸停</sub> = <b>${fmt(arm.dH * 1000, 2)} mm</b>`);
  put('c-eq', `${arm.nm}：相對碳纖維 <b>${fmt((arm.rho / Math.cbrt(arm.E / 1e9)) / (MATS.cf[2] / Math.cbrt(MATS.cf[1])), 2)} 倍</b>`);
  put('r-f1', fmt(arm.f1) + ' Hz'); put('r-fm', fmt(arm.fm) + ' Hz'); put('r-ratio', fmt(arm.f1 / arm.fm, 2), Math.abs(arm.f1 / arm.fm - 1) < 0.2 || Math.abs(arm.f1 / (2 * arm.fm) - 1) < 0.2); put('r-k', fmt(arm.k) + ' N/m');
  put('c-f1', `k = ${fmt(arm.k)} N/m，M<sub>eff</sub> = ${fmt((TIP + 0.24 * arm.ma) * 1000, 1)} g → <b>${fmt(arm.f1)} Hz</b>`);
  const cr = q('cv-res'); if (cr && cr.offsetParent) { const fx1 = Math.max(400, Math.ceil(2.2 * arm.fmF / 100) * 100), pts = [];
    for (let f = 1; f <= fx1; f += fx1 / 300) { const r = f / arm.f1, z = 0.03; pts.push([f, 20 * Math.log10(1 / Math.sqrt((1 - r * r) ** 2 + (2 * z * r) ** 2))]); }
    plot(cr, [{ pts: [[arm.fm, -40], [arm.fm, 40]], c: '#f08c00', w: 1, dash: [3, 3] }, { pts: [[arm.fmF, -40], [arm.fmF, 40]], c: '#f08c00', w: 1, dash: [3, 3] }, { label: [arm.fm, 34, '懸停'], c: '#f08c00' },
      { pts: [[2 * arm.fm, -40], [2 * arm.fm, 40]], c: '#e03131', w: 1, dash: [3, 3] }, { pts, c: '#7048e8', w: 2 }],
      { x0: 0, x1: fx1, y0: -40, y1: 40, fy: v => v + ' dB', xl: `頻率 0 – ${fx1} Hz：機臂響應（阻尼比 0.03，估計值）`, L: 40 }); }
  // 6 重心
  const mb = 0.43, a = FRAME.wb / 2 / Math.SQRT2 / 1000, xcg = mb * fs.shift / 1000 / B.m, Tf = W * (a + xcg) / (4 * a), Tr = W * (a - xcg) / (4 * a);
  put('o-f-shift', (fs.shift > 0 ? '+' : '') + fmt(fs.shift) + ' mm'); put('r-xcg', fmt(xcg * 1000, 1) + ' mm'); put('r-tf', fmt(Tf, 2) + ' N'); put('r-tr', fmt(Tr, 2) + ' N');
  const dF = B.uhD * Math.sqrt(Tf / (W / 4)); put('r-head', fmt(dF * 100) + '%', dF > 0.8 * B.d40);
  put('c-cg', `= 430 g × ${fmt(fs.shift)} mm ÷ ${fmt(B.m * 1000)} g = <b>${fmt(xcg * 1000, 1)} mm</b>`);
  put('c-tf', `a = ${fmt(a * 1000)} mm：T<sub>前</sub> = <b>${fmt(Tf, 2)} N</b>，T<sub>後</sub> = <b>${fmt(Tr, 2)} N</b>（差 ${fmt((Tf - Tr) / (W / 4) * 100)}%）`);
  thrust = { Tf, Tr, xcg };
  // 7 遮擋
  const R = B.D * 25.4 / 2, rh = 15, blk = fs.aw * (R - rh) / (Math.PI * R * R), loss = blk;
  put('o-f-aw', fmt(fs.aw) + ' mm'); put('r-blk', fmt(blk * 100, 1) + '%'); put('r-loss', fmt(loss * 100, 1) + '%'); put('r-pw', fmt((Math.pow(1 / (1 - loss), 1.5) - 1) * 100, 1) + '%');
  put('c-blk', `= ${fmt(fs.aw)} × (${fmt(R)} − ${rh}) ÷ (π × ${fmt(R)}²) = <b>${fmt(blk * 100, 1)}%</b>`); put('c-loss', `<b>${fmt(loss * 100, 1)}%</b> 推力`);
  // 8 重量
  const m2 = B.m + fs.dm / 1000, twr = 4 * B.T40 / (m2 * G0), twrP = 4 * B.Tmax / (m2 * G0), twrI = B.twrI * B.m / m2, ft = Math.pow(B.m / m2, 1.5), uh = B.uhD * Math.sqrt(m2 / B.m);
  twrNow = twr;
  put('o-f-dm', (fs.dm > 0 ? '+' : '') + fmt(fs.dm) + ' g'); put('r-mt', fmt(m2 * 1000) + ' g'); put('r-twr', fmt(twr, 2), twr < 2); put('r-twrp', fmt(twrP, 2)); put('r-twri', fmt(twrI, 2));
  put('r-uh', `${fmt(uh * 100)}%（上限 ${fmt(B.d40 * 100)}%）`, uh > 0.8 * B.d40); put('r-ft', (ft >= 1 ? '+' : '') + fmt((ft - 1) * 100, 1) + '%');
  put('c-twr', `= 4 × ${fmt(B.T40, 1)} ÷ (${fmt(m2, 3)} × 9.81) = <b>${fmt(twr, 2)}</b>`); put('c-ph', `功率比 (${fmt(m2 * 1000)}/${fmt(B.m * 1000)})<sup>1.5</sup> = ${fmt(1 / ft, 3)}`);
}

// ---------- 每格動畫 ----------
let tt = 0;
let dwG = null;
function buildDownwash() {
  dwG = new THREE.Group(); dwG.userData.items = []; body.add(dwG);
  const colM = new THREE.MeshBasicMaterial({ color: '#4dabf7', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const stM = new THREE.MeshBasicMaterial({ color: '#e03131', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  MOTORS.forEach(m => { const p = m.p.clone(), d = new THREE.Vector3(-p.x, 0, -p.z).normalize();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.85, 2.4, 40, 1, true), colM); col.position.set(p.x, p.y - 1.1, p.z); dwG.add(col);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 1), stM); strip.rotation.y = -Math.atan2(d.z, d.x); dwG.add(strip);
    dwG.userData.items.push({ p, d, col, strip }); });
}
function tick(dt) {
  tt += dt * (reduceMotion ? 0.3 : 1);
  const st = fs.step, all = !!tween, B = base();
  body.visible = all || [0, 5, 6, 7].includes(st); demo.visible = all || st === 1 || st === 2; armG.visible = all || st === 3 || st === 4;
  if (wbLine) wbLine.visible = st === 0;
  cgMark.visible = st === 5;
  // 重心與電池位置（前 = 模型 −x）
  if (battery && batHome) battery.position.x = batHome.x - (st === 5 ? fs.shift / 1000 : 0);
  if (thrust) cgMark.position.x = -thrust.xcg * 10;
  // 步驟 7 下洗遮擋：槳下方的氣流柱（藍）與被機臂擋住的區域（紅，寬度跟著滑桿）；推力箭頭依損失縮短
  const dwR = B.D * 25.4 / 2, dwLoss = st === 6 ? fs.aw * (dwR - 15) / (Math.PI * dwR * dwR) : 0;
  if (st === 6 && !dwG && MOTORS.length) buildDownwash();
  if (dwG) { dwG.visible = st === 6; if (st === 6) dwG.userData.items.forEach(it => { const r = dwR / 100;
    it.col.scale.set(r, 1, r); it.strip.scale.set((dwR - 15) / 100, 1, fs.aw / 100);
    const off = (15 + (dwR - 15) / 2) / 100; it.strip.position.set(it.p.x + it.d.x * off, it.p.y - 0.25, it.p.z + it.d.z * off); }); }
  MOTORS.forEach(m => { if (!m.arrow) return; const front = m.k[0] === 'F';
    const T = (st === 5 && thrust ? (front ? thrust.Tf : thrust.Tr) : B.m * G0 / 4 * (1 + fs.dm / 1000 / B.m)) * (1 - dwLoss);
    setLen(m.arrow, 0.3 + 2.2 * T / B.Tmax * 2); m.arrow.visible = st === 5 || st === 6 || st === 7; });
  // 機臂：步驟 4 靜態下垂（放大），步驟 5 以第一模態振動（放大、放慢）
  if (arm) { const ex = 0.18 / Math.max(arm.dM, 1e-4) * 0.0012;
    const tip = st === 4 ? 0.35 * Math.sin(tt * TAU * Math.min(3, arm.f1 / 40)) : Math.min(1.2, arm.dH * ASC * 60);
    bendArm(st === 4 ? tip : tip); setLen(tipArrow, st === 3 ? 0.9 : 0.01); }
  demo.rotation.y = st === 1 ? Math.sin(tt * 0.4) * 0.25 : 0;
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  loadModel();
  const p = window.LINK.take('frame'); if (p) { fs.ctx = p; if (p.step != null) fs.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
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
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[fs.step]());
});
