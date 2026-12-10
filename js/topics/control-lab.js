// 原理圖鑑｜無人機 8 飛行控制
// 沿用無人機頁的整機 CAD 模型（使用者提供的 STEP 轉檔）。滾轉軸的串級 PID 以 1 kHz 數值模擬，
// 3D 機體依模擬結果滾轉，四顆馬達上方的箭頭長度即推力。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { limitZoom } from './zoom-limit.js?v=1120';

const $ = id => document.getElementById(id);
const canvas = $('ctcanvas'), stage = canvas.parentElement, info = $('ctinfo');
const active = () => document.body.dataset.view === 'control';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180, G0 = 9.80665;

// ---------- 參數 ----------
// 增益單位與 PX4 相同：角速度環輸出為正規化力矩（−1…1），角度環輸出為角速度設定值。預設值 = PX4 多旋翼預設參數。
const cs = { step: 0, kp: 0.15, ki: 0.2, kd: 0.003, kang: 6.5, delay: 2, dist: 0.15, dT: 1.0,
  mT: 0.5, mR: 0, mP: 0, mY: 0, sb: 0.5, sa: 0.3, ctx: null };
const TM = 0.035;            // 馬達＋槳的推力時間常數（s，估計值，8 吋槳）
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
let ARM = 0.13;              // 馬達到滾轉軸的距離（m）；載入模型後由馬達位置量出
function plant() {
  const o = droneOps(), m = (o && o.mass ? o.mass : ((window.PARTS && window.PARTS.mass) || 1138)) / 1000, Th = m * G0 / 4, Tmax = o && o.Tmax ? o.Tmax : 2.6 * Th;
  const J = 4 * 0.075 * ARM * ARM + Math.max(0.2, m - 0.3) * 0.045 * 0.045;       // 馬達與槳視為點質量，其餘集中在中心（估計值）
  const tmax = 4 * ARM * Math.max(0.1, Math.min(Tmax - Th, Th));                     // 一側加、一側減，受懸停餘裕限制
  return { m, Th, Tmax, J, tmax, live: !!o };
}

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2.2, 1.6); scene.add(sun);
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = 40;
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
function arrow(par, from, len, color, r = 0.05) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g);
  const sh = M(new THREE.CylinderGeometry(r, r, 1, 10), color, false), hd = M(new THREE.ConeGeometry(r * 2.6, r * 6, 14), color, false);
  g.add(sh); g.add(hd); g.userData = { sh, hd, r }; setLen(g, len); return g;
}
function setLen(g, len) { const hl = g.userData.r * 6, L = Math.max(0.001, Math.abs(len) - hl); g.visible = Math.abs(len) > 0.03;
  g.scale.y = len < 0 ? -1 : 1; g.userData.sh.scale.y = L; g.userData.sh.position.y = L / 2; g.userData.hd.position.y = L + hl / 2; }

// ---------- 機體：整機 CAD（1 單位 = 0.1 m） ----------
const world = new THREE.Group(); scene.add(world);
const body = new THREE.Group(); world.add(body);
const SYS_COL = { frame: '#5c6773', motor: '#f08c00', prop: '#ced4da', power: '#e03131', fc: '#343a40', comms: '#1c7ed6', guard: '#dee2e6', screw: '#868e96' };
const ground = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.06 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -1.6; world.add(ground);
const MOT = [];              // { id, pos, fwd, right, arrow, label }
// PX4 四旋翼 X 型馬達編號：M1 右前 CCW、M2 左後 CCW、M3 左前 CW、M4 右後 CW
const MIX = { M1: [-1, 1, 1], M2: [1, -1, 1], M3: [1, 1, -1], M4: [-1, -1, -1] };   // [滾轉, 俯仰, 偏航] 係數
let modelTried = false, modelOK = false;
function loadModel() {
  if (modelTried) return; modelTried = true;
  if (!window.DRONE_GLB_B64) { if (window.ASSET) ASSET.drone().then(() => { modelTried = false; loadModel(); }, () => fallbackModel()); else fallbackModel(); return; }   // 模型資料按需下載（js/core/asset-load.js）
  setTimeout(() => {
    try {
      const bin = atob(window.DRONE_GLB_B64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      new GLTFLoader().parse(u.buffer, '', gltf => { buildFrom(gltf.scene); }, () => fallbackModel());
    } catch (e) { fallbackModel(); }
  }, 50);
}
function sysOf(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.sys) return n.userData; return {}; }
function buildFrom(model) {
  model.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(model), c = bb.getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.scale.setScalar(10); holder.position.set(-c.x * 10, -c.y * 10, -c.z * 10); body.add(holder); holder.add(model);
  const ms = [], motorPts = [];
  model.traverse(o => { if (o.isMesh) ms.push(o); });
  ms.forEach(o => { const ud = sysOf(o), sys = ud.sys || 'frame', tex = o.material && o.material.map;
    o.material = tex ? new THREE.MeshBasicMaterial({ map: tex, transparent: true }) : toon(SYS_COL[sys] || '#868e96');
    if (sys === 'prop') { o.material = toon('#ced4da', { transparent: true, opacity: 0.55 }); }
    else if (!tex && o.geometry.attributes.position.count > 30) o.add(new THREE.Mesh(o.geometry, outlineMat));
    if (ud.part === 'motor' && !ud.wire) { const b = new THREE.Box3().setFromObject(o); motorPts.push(b.getCenter(new THREE.Vector3()).sub(c)); } });
  // 依前（−x）／右（−z）分成四組，取平均當馬達位置
  const groups = {};
  motorPts.forEach(p => { const k = (p.x < 0 ? 'F' : 'B') + (p.z < 0 ? 'R' : 'L'); (groups[k] ||= []).push(p); });
  const ids = { FR: 'M1', BL: 'M2', FL: 'M3', BR: 'M4' };
  let lat = 0, n = 0;
  for (const k of Object.keys(ids)) { const g = groups[k]; if (!g) continue;
    const p = g.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / g.length);
    lat += Math.abs(p.z); n++;
    addMotor(ids[k], p.multiplyScalar(10)); }
  if (n === 4) ARM = lat / n; else { fallbackMotors(); }
  modelOK = true; update();
}
function addMotor(id, p) {
  const a = arrow(body, [p.x, p.y + 0.45, p.z], 1, '#2f9e44', 0.06);
  MOT.push({ id, pos: p, arrow: a });
}
function fallbackMotors() { [['M1', 1.3, -1.3], ['M2', -1.3, 1.3], ['M3', 1.3, 1.3], ['M4', -1.3, -1.3]].forEach(([id, f, l]) => addMotor(id, new THREE.Vector3(-f, 0.3, l))); }
function fallbackModel() {
  body.add(M(new THREE.BoxGeometry(1.2, 0.3, 0.9), '#5c6773'));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const arm = M(new THREE.BoxGeometry(1.9, 0.08, 0.12), '#5c6773'); arm.position.set(x * 0.65, 0, z * 0.65); arm.rotation.y = Math.atan2(-z, x); body.add(arm); }
  fallbackMotors(); modelOK = true;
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
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 54, B = 16, Rr = o.R || 8;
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

// ---------- 滾轉軸模擬（1 kHz） ----------
const DCUT = 20;   // Hz，PX4 IMU_DGYRO_CUTOFF 預設（二階）
// 角速度環：u = Kp·e + Ki∫e − Kd·dω/dt（微分取量測值，經 20 Hz 二階低通，IMU_DGYRO_CUTOFF 預設），u 限制在 ±1，力矩 = u · τ_max
// 馬達：一階延遲 TM；量測：延遲 delay ms（濾波器與通訊）；角度環：ω_sp = K_ang (θ_sp − θ)，限制 ±220 °/s
function simulate(o) {
  const P = plant(), dt = 0.001, N = Math.round(o.T / dt), dN = Math.max(0, Math.round(o.delay / 1000 / dt));
  let th = 0, w = 0, ta = 0, I = 0, dF = 0, dV = 0, wPrev = 0; const buf = [], out = [];
  const wD = TAU * DCUT;   // D 項二階巴特沃斯低通（IMU_DGYRO_CUTOFF）
  for (let k = 0; k <= N; k++) {
    const t = k * dt; buf.push(w); const wm = buf.length > dN ? buf[buf.length - 1 - dN] : 0;
    const thSp = o.mode === 'ang' && t >= 0.1 ? o.sp * D2R : 0;
    let wSp = o.mode === 'ang' ? Math.max(-220 * D2R, Math.min(220 * D2R, o.kang * (thSp - th))) : (t >= 0.1 ? o.sp * D2R : 0);
    const e = wSp - wm; I = Math.max(-0.3, Math.min(0.3, I + o.ki * e * dt));
    const dRaw = (wm - wPrev) / dt; wPrev = wm; dV += (wD * wD * (dRaw - dF) - Math.SQRT2 * wD * dV) * dt; dF += dV * dt;
    const u = Math.max(-1, Math.min(1, o.kp * e + I - o.kd * dF));
    ta += (u * P.tmax - ta) * dt / TM;
    const td = t >= o.tDist ? o.dist : 0;
    w += (ta + td) / P.J * dt; th += w * dt;
    if (k % 5 === 0) out.push({ t, th: th / D2R, w: w / D2R, wSp: wSp / D2R, thSp: thSp / D2R, u, ta });
  }
  return out;
}
function metrics(data, key, sp, t0 = 0.1) {
  let t10 = null, t90 = null, pk = -1e9, ts = t0; const tol = Math.abs(sp) * 0.05;
  for (const d of data) { if (d.t < t0) continue; const y = d[key];
    if (t10 === null && y >= 0.1 * sp) t10 = d.t; if (t90 === null && y >= 0.9 * sp) t90 = d.t; pk = Math.max(pk, y);
    if (Math.abs(y - sp) > tol) ts = d.t; }
  const fin = data[data.length - 1][key];
  return { tr: t10 !== null && t90 !== null ? (t90 - t10) * 1000 : null, os: Math.max(0, (pk - sp) / sp * 100), ts: (ts - t0) * 1000, ess: sp - fin };
}
// 角速度環開迴路頻率響應 → 交越頻率與相位裕度
function margin(o) {
  const P = plant(); let prev = null;
  for (let f = 0.5; f < 400; f *= 1.01) {
    const w = TAU * f, jw = { re: 0, im: w };
    // C(jw) = Kp + Ki/jw − Kd·jw·LPF ；這裡把微分也當作作用在誤差上（線性化）
    const x = w / (TAU * DCUT), lp = 1 / Math.hypot(1 - x * x, Math.SQRT2 * x), lpPh = -Math.atan2(Math.SQRT2 * x, 1 - x * x);
    const Cim = -o.ki / w + o.kd * w * lp * Math.cos(lpPh);
    const Cre2 = o.kp + o.kd * w * lp * Math.sin(-lpPh);
    const Cmag = Math.hypot(Cre2, Cim), Cph = Math.atan2(Cim, Cre2);
    const mag = Cmag * P.tmax / (P.J * w * Math.hypot(1, w * TM)), ph = Cph - Math.PI / 2 - Math.atan(w * TM) - w * o.delay / 1000;
    if (prev && prev.mag >= 1 && mag < 1) return { fc: f, pm: 180 + ph / D2R };
    prev = { mag };
  }
  return { fc: null, pm: null };
}

// ---------- 混控 ----------
function mixer(T, R, Pp, Y) {
  const ids = ['M1', 'M2', 'M3', 'M4'];
  const raw = ids.map(id => T + R * MIX[id][0] + Pp * MIX[id][1] + Y * MIX[id][2]);
  // 1) 滾轉、俯仰優先：先放入 R、P，超出範圍就縮小 R、P；2) 平移油門讓四顆都落在 0…1（airmode）；3) 偏航最後加入，放不下就縮小
  let rp = ids.map(id => R * MIX[id][0] + Pp * MIX[id][1]), span = Math.max(...rp) - Math.min(...rp), k = span > 1 ? 1 / span : 1;
  rp = rp.map(v => v * k);
  let t = Math.min(Math.max(T, -Math.min(...rp)), 1 - Math.max(...rp));
  let yw = ids.map(id => Y * MIX[id][2]), room = Math.min(...rp.map((v, i) => yw[i] > 0 ? (1 - t - v) / yw[i] : yw[i] < 0 ? (t + v) / -yw[i] : Infinity)), ky = Math.max(0, Math.min(1, room));
  const outp = ids.map((id, i) => t + rp[i] + yw[i] * ky);
  return { ids, raw, out: outp, kRP: k, kY: ky, tShift: t - T };
}

// ---------- 1D 卡爾曼濾波（高度） ----------
let kseed = 3; const krnd = () => { kseed = (kseed * 16807) % 2147483647; return kseed / 2147483647; };
const kn = () => { const u = Math.max(1e-9, krnd()), v = krnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
function kalman() {
  kseed = 3; const dt = 0.02, N = 15 / dt, out = { tr: [], z: [], x: [], K: [] }; let h = 0, v = 0;
  let x = [0, 0], Pm = [[1, 0], [0, 1]]; const q = cs.sa * cs.sa, r = cs.sb * cs.sb; let e2 = 0, z2 = 0;
  for (let k = 0; k <= N; k++) {
    const t = k * dt, a = t < 3 ? 0 : t < 5 ? 1.5 : t < 7 ? -1.5 : t < 10 ? 0 : t < 11 ? -2 : t < 12 ? 2 : 0;
    v += a * dt; h += v * dt + 0.5 * a * dt * dt;
    const am = a + cs.sa * kn(), z = h + cs.sb * kn();
    // 預測：x = F x + B a；P = F P Fᵀ + Q（Q 由加速度計雜訊推得）
    x = [x[0] + x[1] * dt + 0.5 * am * dt * dt, x[1] + am * dt];
    const d4 = dt ** 4 / 4, d3 = dt ** 3 / 2, d2 = dt * dt;
    Pm = [[Pm[0][0] + dt * (Pm[1][0] + Pm[0][1]) + d2 * Pm[1][1] + d4 * q, Pm[0][1] + dt * Pm[1][1] + d3 * q], [Pm[1][0] + dt * Pm[1][1] + d3 * q, Pm[1][1] + d2 * q]];
    // 更新：K = P Hᵀ (H P Hᵀ + R)⁻¹，H = [1 0]
    const S = Pm[0][0] + r, K = [Pm[0][0] / S, Pm[1][0] / S], y = z - x[0];
    x = [x[0] + K[0] * y, x[1] + K[1] * y];
    Pm = [[(1 - K[0]) * Pm[0][0], (1 - K[0]) * Pm[0][1]], [Pm[1][0] - K[1] * Pm[0][0], Pm[1][1] - K[1] * Pm[0][1]]];
    if (k % 2 === 0) { out.tr.push([t, h]); out.z.push([t, z]); out.x.push([t, x[0]]); out.K.push([t, K[0]]); }
    e2 += (x[0] - h) ** 2; z2 += (z - h) ** 2;
  }
  out.rmsX = Math.sqrt(e2 / (N + 1)); out.rmsZ = Math.sqrt(z2 / (N + 1)); out.Kss = out.K[out.K.length - 1][1]; return out;
}

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">延伸閱讀</h3>
  <ul class="refs"><li>PX4 User Guide, “Controller Diagrams,” “Multicopter PID Tuning Guide,” “Control Allocation.”</li><li>R. Mahony, V. Kumar, P. Corke, “Multirotor Aerial Vehicles,” <i>IEEE Robotics &amp; Automation Magazine</i>, 19(3), 2012.</li><li>K. J. Åström, R. M. Murray, <i>Feedback Systems</i>, 2nd ed., Princeton Univ. Press, 2021, Ch. 10–11.</li><li>G. Welch, G. Bishop, “An Introduction to the Kalman Filter,” UNC TR 95-041.</li></ul>`;
const A = (x, l) => window.ADV ? window.ADV.box(x, l) : x;
const rows = r => r.map(x => `<tr>${x.map((c, i) => `<td${i === 3 ? ' class="adv-col"' : ''}>${c}</td>`).join('')}</tr>`).join('');
const STEPS = [
  { t: '控制架構', e: 'Control Architecture', s: '架構', lv: 'b', pre: [], easy: '無人機像騎腳踏車，要一直小幅修正才不會倒。控制器一層管一層：外層決定「要往哪裡傾」，內層負責「轉得多快」。', html: () => `
    <p>多旋翼本身不穩定：沒有控制器，任何擾動都會讓它翻倒。PX4 把控制拆成一層包一層的串級迴路（cascade control），外層算出內層的目標，越內層越快。</p>
    <table class="steps"><tr><th>迴路</th><th>輸入 → 輸出</th><th>頻率</th><th class="adv-col">PX4 模組</th></tr>
      ${rows([['位置', '位置誤差 → 速度目標', '50 Hz', 'mc_pos_control'], ['速度', '速度誤差 → 推力向量（傾角＋油門）', '50 Hz', 'mc_pos_control'], ['角度', '角度誤差 → 角速度目標', '250 Hz', 'mc_att_control'], ['角速度', '角速度誤差 → 力矩', '400 Hz（預設，IMU_GYRO_RATEMAX 可設到 2 kHz）', 'mc_rate_control'], ['混控', '力矩＋推力 → 四顆馬達', '同角速度環', 'control_allocator'], ['電變', '油門 → 馬達轉速', '同角速度環（DShot 每次更新送一個訊框）', 'dshot']])}</table>
    ${gloss([['串級控制', '外環輸出當作內環的設定值。內環要比外環快 3–10 倍，外環才能把內環視為「立即達成」。'], ['設定值', '控制目標（setpoint），例如期望的滾轉角。']])}
    <ul class="simple small"><li>本頁以滾轉軸為例；俯仰軸相同，偏航軸靠槳的反扭矩，力矩小很多。</li><li>左側 3D 為無人機頁的整機模型，綠色箭頭是各馬達的推力。</li></ul>
    ${A(`${gloss([['uORB', 'PX4 模組之間傳遞資料的發布／訂閱（publish/subscribe）機制。']])}<ul class="simple small"><li>手動「自穩模式」（Stabilized）只用到角度環以內；「定點模式」（Position）才用到全部迴路。</li></ul>`, '進階：PX4 模組與飛行模式')}` },
  { t: '動力學模型', e: 'Rigid-Body Dynamics', s: '動力學', lv: 'b', pre: ['torque'], easy: '推力一邊多、一邊少，機體就開始轉，而且越轉越快，不會自己停下來。這就是為什麼一定要有控制器。', html: () => `
    <p>控制器要先知道被控體怎麼反應。滾轉時，一側馬達加推力、另一側減推力，產生力矩；機體以轉動慣量抵抗角加速度。這就是控制器面對的「受控體」（plant）。</p>
    ${ctl('c-dT', '每顆推力差 δ', 0, 4, 0.05)}
    ${res([['r-alpha', '角加速度', 'τ ÷ J'], ['r-t20', '傾斜 20° 所需時間', '√(2θ ÷ φ̈)']])}
    ${A(`${fx(`J φ̈ = τ，τ = 4 · l · ${T('c-dT', 'δ')}`, 'c-dyn')}
    ${fx('T(s) = T<sub>cmd</sub>(s) ÷ (τ<sub>m</sub> s + 1)', 'c-lag')}
    ${gloss([['J', '滾轉轉動慣量（moment of inertia，kg·m²）：馬達與槳視為點質量，其餘集中在中心（估計值）。'], ['l', '馬達到滾轉軸的距離（m）：由 3D 模型的馬達位置量出。'], ['δ', '每顆馬達的推力增減量（N）：左側兩顆 +δ、右側兩顆 −δ。'], ['τ<sub>m</sub>', `馬達＋槳的推力時間常數（s）：${TM}（估計值）。`]])}
    ${res([['r-m', '全機質量', '無人機頁設定'], ['r-l', '力臂 l', '模型量測'], ['r-J', '轉動慣量 J', '估計值'], ['r-tmax', '最大滾轉力矩', '4 l × 推力餘裕']])}
    <ul class="simple small"><li>推力餘裕 = 單顆最大推力 − 懸停推力；滿載或低電壓時餘裕變小，控制力也變弱。</li></ul>`)}
    <ul class="simple small"><li>角加速度 φ̈ 是「角速度每秒增加多少」：力矩一給，角速度就持續增加，不會自己停，所以多旋翼需要回饋控制。</li></ul>` },
  { t: '比例控制', e: 'Proportional Control', s: 'P', mode: 'p', lv: 'b', pre: ['step'], easy: '偏多少就修多少：差得越多，出力越大。增益 K<sub>p</sub> 決定「每差一點要出多少力」。', html: () => `
    <p>最簡單的回饋：誤差越大，力矩越大。角速度環的比例增益決定反應快慢；太小反應遲鈍，太大時馬達延遲會讓它來回超調甚至震盪。</p>
    ${ctl('c-kp', '比例增益 K<sub>p</sub>', 0.02, 0.6, 0.005)}
    <canvas id="cv-p" class="anim" style="height:180px" aria-label="角速度步階響應"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">設定值 60 °/s</span><span style="--c:#d9480f">實際角速度</span><span style="--c:#2f9e44">輸出 u（右軸）</span></div>
    ${res([['r-tr', '上升時間', '10%→90%'], ['r-os', '超調量', '峰值超過設定值的比例']])}
    <ul class="simple small"><li><b>機體一直轉是正常的。</b>這一步只有內層的角速度環，目標是「每秒轉 60°」而不是「轉到某個角度」，所以 1.5 秒內會一路轉到約 85°。這就是 PX4 特技模式（Acro）的手感；步驟 5 加上角度環，才會停在指定角度。動畫在模擬結束後會慢慢轉回水平再重播。</li><li>把 K<sub>p</sub> 往右拉：反應變快，但開始衝過頭、來回晃。</li></ul>
    ${A(`${fx(`u = ${T('c-kp', 'K<sub>p</sub>')} · (ω<sub>sp</sub> − ω)，τ = u · τ<sub>max</sub>`, 'c-pf')}
    ${gloss([['u', '正規化力矩指令（−1…1）。'], ['ω<sub>sp</sub>', '角速度設定值（°/s）。'], ['K<sub>p</sub>', 'PX4 參數 MC_ROLLRATE_P，預設 0.15。']])}
    ${res([['r-ts', '穩定時間', '進入 ±5%'], ['r-pm', '相位裕度', '開迴路交越頻率處']])}
    <ul class="simple small"><li>相位裕度（phase margin）是離震盪還有多少相位延遲的空間；一般希望大於 45°（見本節步驟 6）。</li><li>3D 機體依模擬結果滾轉，每 2.5 秒重播一次。</li></ul>`)}` },
  { t: 'PID 與擾動', e: 'PID & Disturbance', s: 'PID', mode: 'pid', lv: 'b', pre: ['integral'], easy: 'P 看「現在差多少」，I 看「已經差了多久」並慢慢補足，D 看「變化有多快」並提前煞車。', html: () => `
    <p>只有比例項時，持續的外力（例如重心偏、側風）會留下穩態誤差。積分項把誤差累加起來慢慢補足；微分項看角速度變化率，提前踩煞車，減少超調。</p>
    ${ctl('c-kp', 'K<sub>p</sub>', 0.02, 0.6, 0.005)}${ctl('c-ki', 'K<sub>i</sub>', 0, 1, 0.01)}${ctl('c-kd', 'K<sub>d</sub>', 0, 0.01, 0.0002)}
    ${ctl('c-dist', '0.8 s 時加入擾動力矩', -0.4, 0.4, 0.01)}
    <canvas id="cv-pid" class="anim" style="height:180px" aria-label="PID 響應與擾動"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">設定值</span><span style="--c:#d9480f">實際角速度</span><span style="--c:#2f9e44">u（右軸）</span></div>
    ${res([['r-dip', '擾動造成的最大偏差', '0.8 s 之後'], ['r-ess2', '擾動後恢復時間', '回到目標 ±5% 並保持']])}
    <ul class="simple small"><li>機體一直轉是正常的：這裡控制的仍是角速度（每秒 60°），不是角度，原因見上一步。</li><li>把 K<sub>i</sub> 拉到 0：擾動後角速度永遠回不到設定值。</li><li>擾動一來，P 先頂住；接著積分慢慢接手，把剩下的誤差補回來，所以恢復要一點時間。K<sub>i</sub> 越大越快補回，但太大會來回晃。</li></ul>
    ${A(`${fx(`u = ${T('c-kp', 'K<sub>p</sub>')} e + ${T('c-ki', 'K<sub>i</sub>')} ∫e dt − ${T('c-kd', 'K<sub>d</sub>')} dω/dt`, 'c-pidf')}
    ${gloss([['K<sub>i</sub>', 'MC_ROLLRATE_I，預設 0.2；積分量限制 ±0.3。'], ['K<sub>d</sub>', 'MC_ROLLRATE_D，預設 0.003；微分作用在量測值上，避免設定值跳動時產生尖峰，並經 20 Hz 二階低通（IMU_DGYRO_CUTOFF，PX4 目前預設；舊版為 30 Hz）。'], ['擾動', `外加力矩（N·m）。`]])}
    ${res([['r-os2', '超調量', '步階響應'], ['r-pm2', '相位裕度', '開迴路'], ['r-ti', '積分時間 T<sub>i</sub>', 'K<sub>p</sub> ÷ K<sub>i</sub>；約 3 T<sub>i</sub> 才補回']])}
    <ul class="simple small"><li>K<sub>d</sub> 太大會放大感測器雜訊（見第 7 節振動與濾波），馬達發燙。</li></ul>`)}` },
  { t: '串級：角度環', e: 'Cascaded Attitude Loop', s: '串級', mode: 'ang', lv: 'b', pre: ['timeconst'], easy: '飛手要的是「傾 20°」；角度環把它翻譯成「每秒要轉多快」，交給內層的角速度環去做。', html: () => `
    <p>飛手推桿要的是角度，不是角速度。角度環用比例控制，把角度誤差換成角速度目標，交給內層的角速度環。因為內環很快，外環只需要一個 P。</p>
    ${ctl('c-kang', '角度增益 K<sub>ang</sub>', 1, 15, 0.1)}
    <canvas id="cv-ang" class="anim" style="height:190px" aria-label="角度步階響應"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">目標 20°</span><span style="--c:#d9480f">滾轉角</span><span style="--c:#8e6bd8">角速度（右軸）</span></div>
    ${res([['r-tr3', '上升時間', '10%→90%'], ['r-os3', '超調量', '']])}
    ${A(`${fx(`ω<sub>sp</sub> = ${T('c-kang', 'K<sub>ang</sub>')} (φ<sub>sp</sub> − φ)，|ω<sub>sp</sub>| ≤ 220 °/s`, 'c-angf')}
    ${gloss([['K<sub>ang</sub>', 'MC_ROLL_P（1/s），預設 6.5：每 1° 誤差要求 6.5 °/s。'], ['220 °/s', 'MC_ROLLRATE_MAX，自穩模式的角速度上限。']])}
    ${res([['r-ts3', '穩定時間', '±5%'], ['r-wpk', '角速度峰值', '']])}
    <ul class="simple small"><li>外環近似一階系統，時間常數約 1/K<sub>ang</sub>；K<sub>ang</sub> 太大時外環追上內環的速度，兩層互相干擾而震盪。</li></ul>`)}` },
  { t: '延遲與穩定', e: 'Delay & Stability', s: '延遲', mode: 'ang', lv: 'b', pre: ['phase'], easy: '修正來得太晚，就會修過頭、來回晃。延遲越多（例如第 7 節的濾波截止頻率設得越低），同一組增益越容易震盪。', html: () => `
    <p>回饋路上每一點延遲都會吃掉相位裕度：陀螺儀低通濾波、通訊、電變與馬達加速。延遲到一定程度，同一組增益就會開始震盪。這也是第 7 節裡濾波截止頻率不能太低的原因。</p>
    ${ctl('c-delay', '量測延遲', 0, 20, 0.5)}
    <canvas id="cv-del" class="anim" style="height:180px" aria-label="延遲對響應的影響"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">目標 20°</span><span style="--c:#d9480f">滾轉角</span><span style="--c:#ced4da">無延遲時</span></div>
    ${res([['r-pm3', '相位裕度', '含延遲'], ['r-os4', '角度超調量', '']])}
    ${A(`${fx(`∠L(jω<sub>c</sub>) 多減 ω<sub>c</sub> · ${T('c-delay', 'T<sub>d</sub>')}，PM = 180° + ∠L(jω<sub>c</sub>)`, 'c-pmf')}
    ${gloss([['T<sub>d</sub>', '純延遲（ms）。'], ['ω<sub>c</sub>', '交越頻率（crossover frequency）：開迴路增益等於 1 的頻率。'], ['PM', '相位裕度（°）。']])}
    ${res([['r-fc', '交越頻率', '角速度環'], ['r-lost', '延遲吃掉的相位', 'ω<sub>c</sub> T<sub>d</sub>']])}
    <ul class="simple small"><li>40 Hz 二階低通在 10 Hz 的相位延遲約 20.7°，等效約 5.7 ms；加上動態陷波約 6 ms（第 7 節步驟 8）。本頁預設 2 ms 只代表其餘延遲，可自行加大比較。</li><li>調參順序：先把濾波與硬體延遲降到最低，再提高增益。</li></ul>`)}` },
  { t: '混控', e: 'Control Allocation', s: '混控', lv: 'b', pre: [], easy: '控制器只會說「往右滾一點、往前俯一點、轉頭一點」；混控把這些翻成四顆馬達各自要轉多快。', html: () => `
    <p>控制器輸出的是三軸力矩和總推力，混控（mixer，PX4 稱 control allocation）把它們分配到四顆馬達。輸出超過 0–100% 時，必須決定先犧牲誰：PX4 先保滾轉、俯仰，再平移油門，最後才縮小偏航。</p>
    ${ctl('c-mT', '油門 T', 0, 1, 0.01)}${ctl('c-mR', '滾轉 R', -0.6, 0.6, 0.01)}${ctl('c-mP', '俯仰 P', -0.6, 0.6, 0.01)}${ctl('c-mY', '偏航 Y', -0.6, 0.6, 0.01)}
    <table class="steps" id="mixt"></table>
    ${gloss([['M1–M4', 'PX4 四旋翼 X 型編號：M1 右前（逆時針）、M2 左後（逆時針）、M3 左前（順時針）、M4 右後（順時針）。']])}
    <ul class="simple small"><li>3D 箭頭為各馬達輸出；偏航時對角兩顆一起變化，所以偏航力矩最弱、最先被犧牲。</li></ul>
    ${A(`${fx(`u<sub>i</sub> = ${T('c-mT', 'T')} + ${T('c-mR', 'R')} r<sub>i</sub> + ${T('c-mP', 'P')} p<sub>i</sub> + ${T('c-mY', 'Y')} y<sub>i</sub>`, 'c-mixf')}
    ${gloss([['r<sub>i</sub>, p<sub>i</sub>, y<sub>i</sub>', '各馬達的滾轉、俯仰、偏航係數（±1）：滾轉右傾時左側加速；偏航靠反扭矩，同轉向的兩顆一起加速。'], ['airmode', '油門很低時仍保留姿態控制力：允許平移油門。']])}
    ${res([['r-krp', '滾轉／俯仰縮放', '1 = 未飽和'], ['r-ky', '偏航縮放', '1 = 未犧牲'], ['r-shift', '油門平移', 'airmode']])}`, '進階：混控公式與飽和處理')}` },
  { t: '狀態估計：卡爾曼濾波', e: 'Kalman Filter', s: '估計', lv: 'a', pre: ['noise', 'matrix'], easy: '加速度計反應快但會越積越偏，氣壓計不會偏但讀值很吵。卡爾曼濾波依兩者的可信度，自動決定各聽多少。', html: () => `
    <p>控制器用的高度、速度都是估計值。卡爾曼濾波（Kalman filter）每一步先用加速度計預測，再用氣壓計修正；修正的比例（卡爾曼增益）由兩者的雜訊大小自動決定。PX4 的 EKF2 是同一個想法的多維、非線性版本。</p>
    ${ctl('c-sb', '氣壓計雜訊 σ<sub>z</sub>', 0.05, 2, 0.05)}${ctl('c-sa', '加速度計雜訊 σ<sub>a</sub>', 0.02, 2, 0.02)}
    <canvas id="cv-kf" class="anim" style="height:190px" aria-label="卡爾曼濾波高度估計"></canvas>
    <div class="legend-row"><span style="--c:#ced4da">氣壓計量測</span><span style="--c:#17202b">真實高度</span><span style="--c:#d9480f">卡爾曼估計</span><span class="dash" style="--c:#2f9e44">增益 K（右軸）</span></div>
    ${res([['r-rz', '氣壓計 RMS 誤差', '15 s 模擬'], ['r-rx', '估計 RMS 誤差', '15 s 模擬']])}
    <ul class="simple small"><li>把氣壓計雜訊拉大：增益 K 變小，濾波器更相信加速度計的預測。</li></ul>
    ${A(`${fx('預測：x̂⁻ = F x̂ + B a，P⁻ = F P Fᵀ + Q', 'c-kf1')}
    ${fx(`更新：K = P⁻Hᵀ (H P⁻ Hᵀ + R)⁻¹，x̂ = x̂⁻ + K (z − H x̂⁻)`, 'c-kf2')}
    ${gloss([['x̂', '估計狀態 [高度, 垂直速度]。'], ['P', '估計誤差的共變異數矩陣。'], ['Q', `製程雜訊：由加速度計雜訊 ${'σ<sub>a</sub>'} 推得。`], ['R', '量測雜訊：σ<sub>z</sub>²。'], ['K', '卡爾曼增益：0 表示完全相信預測，1 表示完全相信量測。']])}
    ${res([['r-kss', '穩態增益 K', '高度分量']])}
    <ul class="simple small"><li>模擬：3 s 起爬升再減速，10 s 起下降再減速。</li><li>EKF2 估計 24 個狀態（姿態、速度、位置、陀螺與加速度計偏差、地磁、風速），融合 IMU、GPS、氣壓計、磁力計、光流等。</li></ul>`)}
    ${REFS}` },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0, 0], d: [0.7, 0.55, 0.6], r: 3.6 },
  { t: [0, 0, 0], d: [1, 0.25, 0.08], r: 3.4 },
  { t: [0, 0, 0], d: [1, 0.25, 0.08], r: 3.4 },
  { t: [0, 0, 0], d: [1, 0.25, 0.08], r: 3.4 },
  { t: [0, 0, 0], d: [1, 0.25, 0.08], r: 3.4 },
  { t: [0, 0, 0], d: [1, 0.25, 0.08], r: 3.4 },
  { t: [0, 0.2, 0], d: [0.45, 1, 0.35], r: 3.3 },
  { t: [0, -0.2, 0], d: [0.6, 0.35, 1], r: 4.2 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[cs.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const mLab = (extra) => MOT.map(m => { const v = m.pos.clone().add(new THREE.Vector3(0, 0.6, 0)); body.localToWorld(v); return [m.id + (extra ? extra(m) : ''), v.toArray()]; });
const LABELS = [
  () => [...mLab(m => ({ M1: ' 右前', M2: ' 左後', M3: ' 左前', M4: ' 右後' })[m.id]), ['機頭', body.localToWorld(new THREE.Vector3(-2.2, 0.2, 0)).toArray()]],
  () => [['滾轉軸', body.localToWorld(new THREE.Vector3(-2.4, 0, 0)).toArray()], ...mLab()],
  () => [...mLab(), ['角速度模式：目標每秒轉 60°，轉不停是正常的（第 5 步才會停住）', body.localToWorld(new THREE.Vector3(0, 1.3, 0)).toArray()]],
  () => [...mLab(), ['角速度模式：目標每秒轉 60°，轉不停是正常的（第 5 步才會停住）', body.localToWorld(new THREE.Vector3(0, 1.3, 0)).toArray()]],
  () => mLab(), () => mLab(),
  () => mLab(m => ' ' + Math.round((mixOut[m.id] || 0) * 100) + '%'),
  () => [['高度估計', body.localToWorld(new THREE.Vector3(0, 0.8, 0)).toArray()]],
];

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[cs.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">8 · 飛行控制</div><h2>飛行控制 Flight Control</h2><p class="sub">PX4 · 串級 PID · 混控 · EKF2</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === cs.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-kr"><div class="step-k">步驟 ${cs.step + 1}／${n}</div>${window.ADV ? window.ADV.level(S.lv) + window.ADV.toggle() : ''}</div><h3>${S.t}<span class="en">${S.e}</span></h3>
    ${S.easy ? `<p class="easy">${S.easy}${S.lv === 'a' ? `<br><small>這一步屬於進階，第一次讀可以先跳到${cs.step === n - 1 ? '下一節' : '下一步'}。</small>` : ''}</p>` : ''}${window.ADV ? window.ADV.pre(S.pre) : ''}${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="c-prev" ${cs.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="c-fwd">${cs.step < n - 1 ? `下一步：${STEPS[cs.step + 1].t} →` : '下一節：9 通訊與定位原理 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'control', cs.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('c-prev').addEventListener('click', () => go(cs.step - 1));
  q('c-fwd').addEventListener('click', () => cs.step < n - 1 ? go(cs.step + 1) : window.LINK && window.LINK.go('comms', { step: 0 }));
  bind([['c-dT', 'dT'], ['c-kp', 'kp'], ['c-ki', 'ki'], ['c-kd', 'kd'], ['c-dist', 'dist'], ['c-kang', 'kang'], ['c-delay', 'delay'], ['c-mT', 'mT'], ['c-mR', 'mR'], ['c-mP', 'mP'], ['c-mY', 'mY'], ['c-sb', 'sb'], ['c-sa', 'sa']], cs, update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { cs.step = Math.max(0, Math.min(STEPS.length - 1, k)); replay = 0; render(); goShot(); }
const back = () => window.LINK && window.LINK.go('drone', { open: 'fc:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); });

let SIM = null, KF = null, mixOut = {}, replay = 0;
const ms_ = v => v == null ? '—' : fmt(v) + ' ms';
function update() {
  const P = plant();
  // 2 動力學
  const tau = 4 * ARM * cs.dT, al = tau / P.J, t20 = Math.sqrt(2 * 20 * D2R / Math.max(al, 1e-6));
  put('o-c-dT', fmt(cs.dT, 2) + ' N'); put('r-m', fmt(P.m * 1000) + ' g' + (P.live ? '' : '（預設）')); put('r-l', fmt(ARM * 1000) + ' mm'); put('r-J', fmt(P.J * 1e4, 1) + ' × 10⁻⁴ kg·m²');
  put('r-alpha', fmt(al / D2R) + ' °/s²'); put('r-t20', fmt(t20 * 1000) + ' ms'); put('r-tmax', fmt(P.tmax, 2) + ' N·m');
  put('c-dyn', `τ = 4 × ${fmt(ARM, 3)} × ${fmt(cs.dT, 2)} = <b>${fmt(tau, 3)} N·m</b>；φ̈ = τ ÷ J = <b>${fmt(al / D2R)} °/s²</b>`);
  put('c-lag', `懸停推力 ${fmt(P.Th, 2)} N／顆，最大 ${fmt(P.Tmax, 1)} N／顆；τ<sub>m</sub> = ${TM} s（估計值）`);
  // 模擬
  const S = STEPS[cs.step];
  put('o-c-kp', fmt(cs.kp, 3)); put('o-c-ki', fmt(cs.ki, 2)); put('o-c-kd', fmt(cs.kd, 4)); put('o-c-dist', fmt(cs.dist, 2) + ' N·m'); put('o-c-kang', fmt(cs.kang, 1)); put('o-c-delay', fmt(cs.delay, 1) + ' ms');
  if (S.mode === 'p') {
    SIM = simulate({ mode: 'rate', sp: 60, kp: cs.kp, ki: 0, kd: 0, kang: 0, delay: cs.delay, dist: 0, tDist: 9, T: 1.5 });
    const mt = metrics(SIM, 'w', 60), mg = margin({ kp: cs.kp, ki: 0, kd: 0, delay: cs.delay });
    put('r-tr', ms_(mt.tr)); put('r-os', fmt(mt.os, 1) + '%', mt.os > 25); put('r-ts', ms_(mt.ts)); put('r-pm', mg.pm == null ? '—' : fmt(mg.pm) + '°', mg.pm != null && mg.pm < 30);
    put('c-pf', `1.5 s 時誤差 <b>${fmt(mt.ess, 1)} °/s</b>：力矩到角速度本身是積分，純比例也能收斂；但有持續擾動時會留下誤差（下一步）`);
    rplot('cv-p', 'w', 'wSp', 1.5, -20, 120, '°/s');
  } else if (cs.step === 3) {
    SIM = simulate({ mode: 'rate', sp: 60, kp: cs.kp, ki: cs.ki, kd: cs.kd, kang: 0, delay: cs.delay, dist: cs.dist, tDist: 0.8, T: 4 });
    const mt = metrics(SIM.filter(d => d.t < 0.8), 'w', 60), mg = margin({ kp: cs.kp, ki: cs.ki, kd: cs.kd, delay: cs.delay });
    let dip = 0; SIM.forEach(d => { if (d.t >= 0.8) dip = Math.max(dip, Math.abs(d.w - 60)); });
    put('r-os2', fmt(mt.os, 1) + '%', mt.os > 25); put('r-dip', fmt(dip, 1) + ' °/s'); // 擾動後回到 ±5%（±3 °/s）並保持的時間；積分時間 T_i = K_p / K_i 決定恢復快慢
    let tRec = 0.8; SIM.forEach(d => { if (d.t >= 0.8 && Math.abs(d.w - 60) > 3) tRec = d.t; });
    const eEnd = 60 - SIM[SIM.length - 1].w, rec = Math.abs(eEnd) <= 3;
    put('r-ess2', rec ? fmt((tRec - 0.8) * 1000) + ' ms' : `4 s 內回不去（仍差 ${fmt(Math.abs(eEnd), 1)} °/s）`, !rec);
    put('r-ti', cs.ki > 0 ? fmt(cs.kp / cs.ki, 2) + ' s' : '∞（無積分）');
    put('r-pm2', mg.pm == null ? '—' : fmt(mg.pm) + '°', mg.pm != null && mg.pm < 30);
    put('c-pidf', `擾動 ${fmt(cs.dist, 2)} N·m ≈ 最大力矩的 ${fmt(Math.abs(cs.dist) / P.tmax * 100)}%`);
    rplot('cv-pid', 'w', 'wSp', 4, -20, 120, '°/s', 0.8);
  } else if (S.mode === 'ang') {
    const base = { mode: 'ang', sp: 20, kp: cs.kp, ki: cs.ki, kd: cs.kd, kang: cs.kang, dist: 0, tDist: 9, T: 1.5 };
    SIM = simulate(Object.assign({}, base, { delay: cs.step === 5 ? cs.delay : 2 }));
    const mt = metrics(SIM, 'th', 20);
    if (cs.step === 4) {
      put('r-tr3', ms_(mt.tr)); put('r-os3', fmt(mt.os, 1) + '%', mt.os > 15); put('r-ts3', ms_(mt.ts)); put('r-wpk', fmt(Math.max(...SIM.map(d => d.w))) + ' °/s');
      put('c-angf', `初始誤差 20° → ω<sub>sp</sub> = ${fmt(cs.kang, 1)} × 20 = <b>${fmt(Math.min(220, cs.kang * 20))} °/s</b>；時間常數 ≈ <b>${fmt(1000 / cs.kang)} ms</b>`);
      rplot('cv-ang', 'th', 'thSp', 1.5, -5, 30, '°', null, 'w');
    } else {
      const mg = margin({ kp: cs.kp, ki: cs.ki, kd: cs.kd, delay: cs.delay }), ref = simulate(Object.assign({}, base, { delay: 0 }));
      put('r-fc', mg.fc == null ? '—' : fmt(mg.fc, 1) + ' Hz'); put('r-pm3', mg.pm == null ? '—' : fmt(mg.pm) + '°', mg.pm != null && mg.pm < 30);
      put('r-os4', fmt(mt.os, 1) + '%', mt.os > 15); put('r-lost', mg.fc == null ? '—' : fmt(TAU * mg.fc * cs.delay / 1000 / D2R, 1) + '°');
      put('c-pmf', mg.fc == null ? '' : `ω<sub>c</sub> = 2π × ${fmt(mg.fc, 1)} Hz，延遲 ${fmt(cs.delay, 1)} ms 吃掉 <b>${fmt(TAU * mg.fc * cs.delay / 1000 / D2R, 1)}°</b>，PM = <b>${fmt(mg.pm)}°</b>`);
      const c = q('cv-del'); if (c && c.offsetParent) plot(c, [{ pts: [[0, 20], [1.5, 20]], c: '#9aa6b4', w: 1, dash: [4, 3] }, { pts: ref.map(d => [d.t, d.th]), c: '#ced4da', w: 1.6 }, { pts: SIM.map(d => [d.t, d.th]), c: '#d9480f', w: 2 }],
        { x0: 0, x1: 1.5, y0: -5, y1: 35, fy: v => v + '°', xl: '時間 0 – 1.5 s' });
    }
  } else SIM = null;
  // 7 混控
  const mx = mixer(cs.mT, cs.mR, cs.mP, cs.mY); mixOut = {}; mx.ids.forEach((id, i) => mixOut[id] = mx.out[i]);
  ['mT', 'mR', 'mP', 'mY'].forEach(k => put('o-c-' + k, fmt(cs[k], 2)));
  const mt_ = q('mixt'); if (mt_) mt_.innerHTML = '<tr><th>馬達</th><th>r<br><small>+ 右傾</small></th><th>p<br><small>+ 抬頭</small></th><th>y<br><small>+ 機頭右轉</small></th><th>直接相加</th><th>混控輸出</th></tr>' + mx.ids.map((id, i) => `<tr><td>${id}</td><td>${MIX[id][0] > 0 ? '+' : '−'}</td><td>${MIX[id][1] > 0 ? '+' : '−'}</td><td>${MIX[id][2] > 0 ? '+' : '−'}</td><td class="${mx.raw[i] > 1 || mx.raw[i] < 0 ? 'warn' : ''}">${fmt(mx.raw[i] * 100)}%</td><td><b>${fmt(mx.out[i] * 100)}%</b></td></tr>`).join('');
  put('r-krp', fmt(mx.kRP, 2), mx.kRP < 1); put('r-ky', fmt(mx.kY, 2), mx.kY < 1); put('r-shift', (mx.tShift >= 0 ? '+' : '') + fmt(mx.tShift * 100) + '%');
  put('c-mixf', `M1 = ${fmt(cs.mT, 2)} − ${fmt(cs.mR, 2)} + ${fmt(cs.mP, 2)} + ${fmt(cs.mY, 2)} = <b>${fmt(mx.raw[0] * 100)}%</b> → 輸出 <b>${fmt(mx.out[0] * 100)}%</b>`);
  // 8 卡爾曼
  put('o-c-sb', fmt(cs.sb, 2) + ' m'); put('o-c-sa', fmt(cs.sa, 2) + ' m/s²');
  if (cs.step === 7) { KF = kalman(); put('r-kss', fmt(KF.Kss, 3)); put('r-rz', fmt(KF.rmsZ * 100) + ' cm'); put('r-rx', fmt(KF.rmsX * 100) + ' cm');
    put('c-kf2', `穩態 K = <b>${fmt(KF.Kss, 3)}</b>：每次只採信氣壓計 ${fmt(KF.Kss * 100, 1)}% 的修正`);
    const c = q('cv-kf'); if (c && c.offsetParent) { const lo = Math.min(...KF.z.map(p => p[1])), hi = Math.max(...KF.z.map(p => p[1]));
      plot(c, [{ pts: KF.z, c: '#ced4da', w: 1 }, { pts: KF.tr, c: '#17202b', w: 2.2 }, { pts: KF.x, c: '#d9480f', w: 1.8 }, { pts: KF.K, c: '#2f9e44', w: 1, dash: [4, 3], ax2: true }],
        { x0: 0, x1: 15, y0: Math.floor(lo), y1: Math.ceil(hi), y2: [0, 1], fy: v => v + ' m', fy2: v => v.toFixed(1), xl: '時間 0 – 15 s', R: 26 }); } }
}
function rplot(id, key, spKey, T, y0, y1, unit, distT, key2) {
  const c = q(id); if (!c || !c.offsetParent || !SIM) return;
  const s = [{ pts: SIM.map(d => [d.t, d[spKey]]), c: '#9aa6b4', w: 1, dash: [4, 3] }, { pts: SIM.map(d => [d.t, d[key]]), c: '#d9480f', w: 2 }];
  if (key2) s.push({ pts: SIM.map(d => [d.t, d[key2]]), c: '#8e6bd8', w: 1.4, ax2: true });
  else s.push({ pts: SIM.map(d => [d.t, d.u]), c: '#2f9e44', w: 1.2, ax2: true });
  if (distT) s.push({ pts: [[distT, y0], [distT, y1]], c: '#ced4da', w: 1, dash: [2, 3] }, { label: [distT, y1 * 0.92, '擾動'], c: '#868e96' });
  plot(c, s, { x0: 0, x1: T, y0, y1, y2: key2 ? [-50, 250] : [-1, 1], fy: v => v + ' ' + unit, fy2: key2 ? (v => v + '°/s') : (v => v.toFixed(0)), xl: `時間 0 – ${T} s`, R: 34 });
}

// ---------- 每格動畫 ----------
let tt = 0;
function tick(dt) {
  tt += dt * (reduceMotion ? 0.3 : 1); replay += dt;
  const P = plant(); let roll = 0, dT = 0, hy = 0;
  if (SIM && cs.step >= 2 && cs.step <= 5) {
    // 3D 只重播前 1.5 s（再長會轉超過半圈）；第 4 步的完整恢復過程看右側曲線
    const iEnd = Math.min(SIM.length - 1, Math.round(1.5 / 0.005)), loop = 2.5, tr = replay % loop, i = Math.min(iEnd, Math.floor(tr / 0.005)), d = SIM[i];
    roll = d.th * D2R; dT = d.ta / (4 * ARM);
    // 模擬只有 1.5 s；之後 1 s 平順轉回水平再重播（僅動畫，不是模擬的一部分）
    const tEnd = SIM[iEnd].t; if (tr > tEnd) { const k = Math.min(1, (tr - tEnd) / (loop - tEnd - 0.15)); roll *= 0.5 + 0.5 * Math.cos(Math.PI * k); dT = 0; }
  } else if (cs.step === 1) { roll = Math.sin(tt * 1.2) * 0.25; dT = Math.cos(tt * 1.2) * cs.dT; }
  else if (cs.step === 7 && KF) { const i = Math.floor(((tt % 15) / 15) * KF.tr.length); hy = (KF.tr[i] ? KF.tr[i][1] : 0) * 0.25; }
  body.rotation.x = -roll; body.position.y = hy + (cs.step === 0 ? Math.sin(tt * 1.6) * 0.04 : 0);
  // 推力箭頭：懸停推力為基準長度
  MOT.forEach(m => { let T;
    if (cs.step === 6) T = (mixOut[m.id] || 0) * P.Tmax; else { const left = m.pos.z > 0 ? 1 : -1; T = P.Th + left * dT; }
    setLen(m.arrow, 0.25 + 1.1 * T / Math.max(P.Tmax, 1e-3) * 2); });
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
  const p = window.LINK.take('control'); if (p) { cs.ctx = p; if (p.step != null) cs.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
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
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[cs.step]());
});
