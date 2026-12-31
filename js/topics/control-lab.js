// 原理圖鑑｜無人機 8 飛行控制
// 沿用無人機頁的整機模型（js/drone/quad-model.js）。滾轉軸的串級 PID 以 1 kHz 數值模擬，
// 3D 機體依模擬結果滾轉，四顆馬達上方的箭頭長度即推力。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1490';
import { droneKit } from './drone-kit.js?v=1490';
import { realQuad, helipad, lat as lathe, SPIN } from './drone-scene.js?v=1490';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1490';
import { droneGrab, proxy } from './drone-grab.js?v=1490';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1490';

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
  const o = droneOps(), m = (o && o.mass ? o.mass : ((window.PARTS && window.PARTS.mass) || 1195)) / 1000, Th = m * G0 / 4, Tmax = o && o.Tmax ? o.Tmax : 2.6 * Th;
  const J = 4 * 0.075 * ARM * ARM + Math.max(0.2, m - 0.3) * 0.045 * 0.045;       // 馬達與槳視為點質量，其餘集中在中心（估計值）
  const tmax = 4 * ARM * Math.max(0.1, Math.min(Tmax - Th, Th));                     // 一側加、一側減，受懸停餘裕限制
  return { m, Th, Tmax, J, tmax, live: !!o };
}

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = 40;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const K = droneKit(renderer, scene, { c: [0, 0, 0], r: 3.6 }), { M, outlineMat } = K;
// 推力箭頭：圓桿＋圓錐頭，長度可變
const SHG = new THREE.CylinderGeometry(1, 1, 1, 22).translate(0, 0.5, 0).toNonIndexed(), HDG = lathe([[0, 0], [1, 0], [0.1, 0.96], [0, 1]], 0.03, 30);
function arrow(par, from, len, color, r = 0.05) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g); const m = K.toon(color), sh = M(SHG, m, true, { shadow: false }), hd = M(HDG, m, true, { shadow: false });
  sh.scale.set(r, 1, r); hd.scale.set(r * 2.7, r * 5.6, r * 2.7); g.add(sh, hd); g.userData = { sh, hd, r }; setLen(g, len); return g;
}
function setLen(g, len) { const hl = g.userData.r * 5.6, L = Math.max(0.001, Math.abs(len) - hl); g.visible = Math.abs(len) > 0.03;
  g.scale.y = len < 0 ? -1 : 1; g.userData.sh.scale.y = L; g.userData.hd.position.y = L - 0.01; }
// 弧形箭頭（繞 +y 從角 a0 畫到 a1，箭頭在 a1）
function arcArrow(par, r, a0, a1, w, color) {
  const n = 40, s = Math.sign(a1 - a0), e = a1 - s * w * 4.6 / r, P = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (e - a0) * i / n; return [Math.cos(a) * r, 0, -Math.sin(a) * r]; }), c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))), g = new THREE.Group(), m = K.toon(color);
  g.add(M(PG.merge(new THREE.TubeGeometry(c, n, w, 10), new THREE.CircleGeometry(w, 10).rotateY(Math.PI / 2 * -1).rotateY(a0 + Math.PI / 2 * (s > 0 ? 1 : 1)).translate(...P[0])), m, true, { shadow: false }));
  const h = M(HDG, m, true, { shadow: false }); h.scale.set(w * 2.7, w * 5.4, w * 2.7); h.position.set(...P[n]); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin((e + a1) / 2) * s, 0, -Math.cos((e + a1) / 2) * s)); g.add(h); par.add(g); return g;
}

// ---------- 機體：整機模型（1 單位 = 0.1 m） ----------
const world = new THREE.Group(); scene.add(world);
const body = new THREE.Group(); world.add(body);
const ground = helipad(K, 3.1); ground.position.y = -1.5; world.add(ground);
const MOT = [];              // { id, pos, fwd, right, arrow, label }
// PX4 四旋翼 X 型馬達編號：M1 右前 CCW、M2 左後 CCW、M3 左前 CW、M4 右後 CW
const MIX = { M1: [-1, 1, 1], M2: [1, -1, 1], M3: [1, 1, -1], M4: [-1, -1, -1] };   // [滾轉, 俯仰, 偏航] 係數
let modelTried = false, modelOK = false, RQ = null;
const CX = 0.55;   // 模型高度中心（機身座標）
function loadModel() {   // 整機模型由程式產生（js/drone/quad-model.js）；機頭轉到 −x
  if (modelTried) return; modelTried = true;
  setTimeout(() => { RQ = realQuad(K, { skip: p => p.part === 'motor' && /copper|silver|dark/.test(p.mat) || (p.mat === 'steel' && p.sys !== 'motor'), paint: p => (p.part === 'rx' && p.mat === 'white' ? '#3d444d' : null) });
    RQ.root.rotation.y = Math.PI; RQ.root.position.y = -CX; body.add(RQ.root);
    for (const id of ['M1', 'M2', 'M3', 'M4']) { const q = RQ.props[id].position, p = new THREE.Vector3(q.z * 10, q.y * 10 - CX, -q.x * 10); addMotor(id, p); }   // 模型（機頭 −z、右 +x）→ 機身（機頭 −x、右 −z）
    ARM = MOT.reduce((a, m) => a + Math.abs(m.pos.z), 0) / 40; modelOK = true; update(); }, 50);
}
function addMotor(id, p) {
  const a = arrow(body, [p.x, p.y + 0.12, p.z], 1, '#2f9e44', 0.055), d = SPIN[id], spin = arcArrow(body, 1.12, d > 0 ? -0.5 : 0.5, d > 0 ? 0.9 : -0.9, 0.03, '#1c7ed6'); spin.position.set(p.x, p.y + 0.02, p.z); spin.rotation.y = Math.atan2(-p.z, p.x);
  MOT.push({ id, pos: p, arrow: a, spin }); motorHand(MOT[MOT.length - 1]);
}
// 滾轉方向（第 2–6 步）：機頭前方的弧形箭頭，跟著機身轉的方向
const rollA = new THREE.Group(); world.add(rollA); { const a = arcArrow(rollA, 1.55, -0.85, 0.85, 0.04, '#e8590c'); a.rotation.set(0, 0, Math.PI / 2); rollA.position.set(-1.5, 0.05, 0); }
// 高度尺（第 8 步）：每格 1 m（3D 縮成 0.25），橘色游標跟著飛機
const ruler = new THREE.Group(); ruler.position.set(-2.5, -1.5, 0.75); world.add(ruler);
ruler.add(M(PG.block(0.16, 2.9, 0.06, 0.03, 0.01).translate(0, 1.46, 0), K.plastic('#eef1f4', { roughness: 0.6 })), M(PG.merge(...Array.from({ length: 11 }, (_, i) => new THREE.BoxGeometry(i % 5 ? 0.07 : 0.13, 0.014, 0.012).translate(i % 5 ? -0.035 : 0, 0.3 + i * 0.25, 0.034).toNonIndexed())), '#2b3037', false), M(lathe([[0, 0], [0.24, 0], [0.24, 0.05], [0.1, 0.09], [0, 0.09]], 0.012, 28), '#4b535e'));
const mark = M(PG.slab(PG.poly([[0.08, 0], [0.26, 0.09], [0.26, -0.09]], 0.01), 0.02, 0.07, { b: 0.008 }), '#e8590c'); ruler.add(mark);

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
const REFS = refs(['PX4 User Guide, “Controller Diagrams,” “Multicopter PID Tuning Guide,” “Control Allocation.”', 'R. Mahony, V. Kumar, P. Corke, “Multirotor Aerial Vehicles,” <i>IEEE Robotics &amp; Automation Magazine</i>, 19(3), 2012.', 'K. J. Åström, R. M. Murray, <i>Feedback Systems</i>, 2nd ed., Princeton Univ. Press, 2021, Ch. 10–11.', 'G. Welch, G. Bishop, “An Introduction to the Kalman Filter,” UNC TR 95-041.']);
const STEPS = [
  { t: '一層管一層', html: () => step({
    p: ['把一根掃把立在手心，手得一直動才不會倒。四旋翼也站不穩，放著不管，一陣風就翻了。飛控每秒看好幾百次機身的狀態，馬上調四顆馬達的轉速。',
      '它把工作分成幾層。最外層管飛到哪裡，往內決定要傾斜多少，再往內決定轉多快，最裡面才分配給馬達。裡面的更新得比外面快，這種排法叫<b>串級控制</b>（cascade control）。'],
    notes: `<table class="steps"><tr><th>哪一層</th><th>收到什麼、送出什麼</th><th>每秒</th></tr>${[['位置', '差多遠 → 要飛多快', '50 次'], ['速度', '快慢差多少 → 要傾多少', '50 次'], ['角度', '歪多少 → 要轉多快', '250 次'], ['轉速', '轉得夠不夠快 → 出多少力', '400 次'], ['混控', '出多少力 → 四顆馬達各多少', '400 次']].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>` + list(['綠色箭頭是每顆馬達的推力。本頁都拿左右滾轉當例子，前後俯仰的道理一樣。', '表中是 PX4 的預設值，轉速那一層最快可以設到每秒 2000 次。', '飛特技時只留最裡面兩層，飛手的搖桿直接指揮轉多快。']), src: REFS }) },
  { t: '推力差讓機身轉', html: () => step({
    p: ['左邊兩顆推得多一點，右邊兩顆少一點，機身就往右倒。推力差得多，倒得就快。只要差還在，機身會一直加速轉下去，不會自己停。',
      '拉拉看每顆差多少。只差 1 牛頓，傾斜 20 度用不到十分之二秒，人的手根本來不及救。重的東西集中在中間，機身轉起來比較靈活；電池掛在兩端就會變笨重。'],
    act: ctl('c-dT', '每顆差多少推力', 0, 4, 0.05),
    out: res([['r-t20', '傾斜 20° 要花'], ['r-alpha', '角加速度']]),
    calc: fx(`J φ̈ = τ，τ = 4 · l · ${T('c-dT', 'δ')}`, 'c-dyn') + fx('T = T<sub>指令</sub> ÷ (τ<sub>m</sub> s + 1)', 'c-lag') + res([['r-J', '轉動慣量 J'], ['r-l', '力臂 l'], ['r-m', '全機質量'], ['r-tmax', '最大力矩']]) + gloss([['J', '轉動慣量（kg·m²）：東西離中心多遠、多重，決定多難轉（估計值）。'], ['l', '馬達到中線的距離，由 3D 模型量出。'], ['δ', '每顆馬達多推或少推的力（N）。'], ['τ<sub>m</sub>', `馬達改變轉速要花的時間，${TM} s（估計值）。`]]),
    notes: list(['力乘上距離叫力矩，見<a class="lk" href="#torque" data-goto="torque:0">力矩與傳動比</a>。', '馬達離滿油門還有多少空間，決定能出多大的力矩。電池快沒電時空間變小，機身會變得沒力。']), src: REFS }) },
  { t: '差多少，修多少', mode: 'p', html: () => step({
    p: ['最直覺的修法是差得多就用力修，差得少就輕輕修，這叫<b>比例控制</b>。比例的大小由 K<sub>p</sub> 決定。這一步要求機身每秒轉 60 度，看橘線多快追上虛線。',
      '把 K<sub>p</sub> 往右拉，追得快，可是會衝過頭再彈回來，太大就晃個不停。往左拉很安穩，卻慢吞吞。畫面裡的機身一直轉是正常的，因為這一層只管轉多快，不管轉到哪裡。'],
    act: ctl('c-kp', 'K<sub>p</sub>', 0.02, 0.6, 0.005),
    out: chart('cv-p', 180, '轉速追上目標的過程') + legend([['#9aa6b4', '要求每秒 60°', 1], ['#d9480f', '實際轉速'], ['#2f9e44', '出多少力']]),
    calc: fx(`u = ${T('c-kp', 'K<sub>p</sub>')} · (ω<sub>目標</sub> − ω)，τ = u · τ<sub>最大</sub>`, 'c-pf') + res([['r-tr', '追上要花'], ['r-os', '衝過頭'], ['r-ts', '穩下來要花'], ['r-pm', '相位裕度']]) + gloss([['u', '出力的比例，−1 到 1。'], ['ω', '機身轉速（°/s）。'], ['K<sub>p</sub>', 'PX4 參數 MC_ROLLRATE_P，預設 0.15。']]),
    notes: list(['相位裕度是離晃動還有多少距離，通常希望大於 45°。', '畫面每 2.5 秒重播一次，中間會慢慢轉回水平。']), src: REFS }) },
  { t: '加上 I 和 D', mode: 'pid', html: () => step({
    p: ['在 0.8 秒的時候，有人往機臂推了一把。只有 P 的話，它頂住了大部分，卻一直留著一點差距。<b>I</b> 會記得已經差了多久，差得久就慢慢多出一點力，把剩下的補齊。',
      '<b>D</b> 看的是變化有多快，快到目標時先踩煞車，免得衝過頭。把 K<sub>i</sub> 拉到 0，就一直差那麼一點。再把 K<sub>d</sub> 調大，晃動會變小，但是太大會把感測器的雜訊也放大，馬達變燙。'],
    act: ctl('c-ki', 'K<sub>i</sub>', 0, 1, 0.01) + ctl('c-kd', 'K<sub>d</sub>', 0, 0.01, 0.0002) + ctl('c-dist', '推多大力', -0.4, 0.4, 0.01),
    top: true, out: chart('cv-pid', 180, '被推一把之後的反應') + legend([['#9aa6b4', '目標', 1], ['#d9480f', '實際轉速'], ['#2f9e44', '出多少力']]),
    calc: fx(`u = ${T('c-kp', 'K<sub>p</sub>')} e + ${T('c-ki', 'K<sub>i</sub>')} ∫e dt − ${T('c-kd', 'K<sub>d</sub>')} dω/dt`, 'c-pidf') + res([['r-dip', '最多被推離'], ['r-ess2', '恢復要花'], ['r-os2', '衝過頭'], ['r-pm2', '相位裕度'], ['r-ti', 'K<sub>p</sub> ÷ K<sub>i</sub>']]) + gloss([['e', '目標減實際。'], ['K<sub>i</sub>', 'MC_ROLLRATE_I，預設 0.2。'], ['K<sub>d</sub>', 'MC_ROLLRATE_D，預設 0.003；只看量到的轉速，並先濾掉 20 Hz 以上。']]),
    notes: list(['三個字母是比例（proportional）、積分（integral）、微分（derivative）。', 'I 累積的量有上限（±0.3），免得飛機卡在地上時一直累積，一離地就翻。', '重心偏一點、側風一直吹，都要靠 I 來補。']), src: REFS }) },
  { t: '要角度，不要轉速', mode: 'ang', html: () => step({
    p: ['一般飛的時候，飛手推搖桿想要的是傾 20 度。外面這一層先看還差幾度，差得多就叫裡面轉快一點，快到了就放慢，剛好停在 20 度。真正出力的事交給裡面那層。',
      `把增益調高，機身反應變快。調過頭時，外層下指令的速度追上了內層，兩邊互相搶，機身就開始晃。內層要比外層快三倍以上，兩層才配合得好。`],
    act: ctl('c-kang', '角度增益', 1, 25, 0.5),
    out: chart('cv-ang', 190, '角度追上目標的過程') + legend([['#9aa6b4', '目標 20°', 1], ['#d9480f', '傾斜角度'], ['#8e6bd8', '轉速']]),
    calc: fx(`ω<sub>目標</sub> = ${T('c-kang', 'K')} (φ<sub>目標</sub> − φ)，最多 220 °/s`, 'c-angf') + res([['r-tr3', '追上要花'], ['r-os3', '衝過頭'], ['r-ts3', '穩下來要花'], ['r-wpk', '最高轉速']]) + gloss([['K', 'MC_ROLL_P，預設 6.5：差 1 度就要求每秒轉 6.5 度。'], ['220 °/s', 'MC_ROLLRATE_MAX，轉速的上限。']]),
    src: REFS }) },
  { t: '慢半拍的後果', mode: 'ang', html: () => step({
    p: ['洗澡時調水溫，轉了龍頭，水過幾秒才變熱，很容易轉過頭，一下太燙一下太冷。飛控也怕慢。感測器要濾波，馬達加速要時間，它看到的都是一小段時間以前的機身。',
      '增益都不動，只把延遲往上加。接近 30 毫秒，曲線開始抖；再多幾毫秒，晃動一路放大，停不下來。這時調低增益只是治標，先減少濾波、換反應快的電變，才有空間調高。'],
    act: ctl('c-delay', '晚了多久', 0, 40, 1),
    out: chart('cv-del', 180, '延遲對反應的影響') + legend([['#9aa6b4', '目標 20°', 1], ['#d9480f', '傾斜角度'], ['#ced4da', '沒有延遲時']]),
    calc: fx(`相位裕度少了 ω<sub>c</sub> · ${T('c-delay', 'T<sub>d</sub>')}`, 'c-pmf') + res([['r-pm3', '相位裕度'], ['r-os4', '衝過頭'], ['r-fc', '交越頻率'], ['r-lost', '延遲吃掉的相位']]) + gloss([['T<sub>d</sub>', '延遲（ms）。'], ['ω<sub>c</sub>', '交越頻率：內層還跟得上的最快變化。']]),
    notes: list(['<a class="lk" href="#sensor" data-goto="sensor:7">感測器的濾波</a>就會造成約 6 毫秒的延遲。預設的 2 毫秒只代表其他部分。']), src: REFS }) },
  { t: '分配給四顆馬達', html: () => step({
    p: ['控制器算出來的是往右滾一點、機頭低一點這類要求，馬達聽不懂。最後一步把它們換成四顆各自的油門，叫<b>混控</b>（mixing）。往右滾，左邊兩顆加、右邊兩顆減。',
      '把油門拉到底，再要求滾轉。馬達已經沒辦法更快，總得犧牲一樣。飛控先顧滾轉和俯仰，寧可把總推力降一點，最後才顧機頭的方向，因為方向偏了不會摔，翻過去就會。'],
    act: '<table class="steps" id="mixt"></table>' + ctl('c-mT', '油門', 0, 1, 0.01) + ctl('c-mR', '滾轉', -0.6, 0.6, 0.01) + ctl('c-mP', '俯仰', -0.6, 0.6, 0.01) + ctl('c-mY', '偏航', -0.6, 0.6, 0.01),
    calc: fx(`u<sub>i</sub> = ${T('c-mT', 'T')} + ${T('c-mR', 'R')} r<sub>i</sub> + ${T('c-mP', 'P')} p<sub>i</sub> + ${T('c-mY', 'Y')} y<sub>i</sub>`, 'c-mixf') + res([['r-krp', '滾轉、俯仰留下'], ['r-ky', '偏航留下'], ['r-shift', '油門平移']]) + gloss([['r<sub>i</sub>、p<sub>i</sub>、y<sub>i</sub>', '每顆馬達的正負號（±1）。']]),
    notes: list(['M1 右前、M2 左後（都逆時針），M3 左前、M4 右後（都順時針）。', '偏航靠槳轉動的反作用力，把同方向轉的兩顆一起加快。力道最弱，所以轉頭總是比較慢。']), src: REFS }) },
  { t: '估計高度', html: () => step({
    p: ['飛控要知道自己多高、上升多快。加速度計反應快，累積久了會偏；氣壓計不會偏，讀數卻一直跳。<b>卡爾曼濾波</b>（Kalman filter）先用加速度計猜下一刻的高度，再拿氣壓計對答案。',
      '猜的和量的對不上時，它看誰比較可靠，就往誰那邊靠。把氣壓計的雜訊拉大，綠色虛線會掉下來，代表它不太理會氣壓計了。橘色的結果比灰色的量測平穩很多，也貼著真正的高度。'],
    act: ctl('c-sb', '氣壓計有多吵', 0.05, 2, 0.05) + ctl('c-sa', '加速度計有多吵', 0.02, 2, 0.02),
    out: chart('cv-kf', 190, '高度的估計') + legend([['#ced4da', '氣壓計'], ['#17202b', '真正的高度'], ['#d9480f', '估計'], ['#2f9e44', '多聽氣壓計', 1]]),
    calc: list(['猜：x⁻ = F x + B a，P⁻ = F P Fᵀ + Q']) + fx('修：K = P⁻Hᵀ (H P⁻ Hᵀ + R)⁻¹，x = x⁻ + K (z − H x⁻)', 'c-kf2') + res([['r-rx', '估計平均差'], ['r-rz', '氣壓計平均差'], ['r-kss', '穩定後的 K']]) + gloss([['x', '估計的狀態：高度和上升速度。'], ['P', '對自己的估計有多沒把握。'], ['Q、R', '加速度計和氣壓計的雜訊大小。'], ['K', '0 是完全相信自己猜的，1 是完全相信量到的。']]),
    notes: list(['PX4 的 EKF2 做同樣的事，只是一次估二十幾個量，把 GPS、磁力計也合進來。', '模擬裡 3 秒開始爬升，10 秒開始下降。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, -0.15, 0], d: [0.78, 0.6, 0.62], r: 3.6 },
  { t: [0, -0.15, 0], d: [-1, 0.32, 0.42], r: 3.5 },
  { t: [0, -0.15, 0], d: [-1, 0.32, 0.42], r: 3.5 },
  { t: [0, -0.15, 0], d: [-1, 0.32, 0.42], r: 3.5 },
  { t: [0, -0.15, 0], d: [-1, 0.32, 0.42], r: 3.5 },
  { t: [0, -0.15, 0], d: [-1, 0.32, 0.42], r: 3.5 },
  { t: [0, -0.1, 0], d: [0.5, 1, 0.38], r: 3.3 },
  { t: [-0.1, 0.2, 0], d: [-0.45, 0.24, 1], r: 3.9 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[cs.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  K.lamp.fit(s.t, 3.6);
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const mLab = (extra) => MOT.map(m => { const v = m.pos.clone().add(new THREE.Vector3(Math.sign(m.pos.x) * 0.12, 0.42, Math.sign(m.pos.z) * 0.5)); body.localToWorld(v); return [m.id + (extra ? extra(m) : ''), v.toArray()]; });
const LABELS = [
  () => [...mLab(m => ({ M1: ' 右前', M2: ' 左後', M3: ' 左前', M4: ' 右後' })[m.id]), ['機頭', body.localToWorld(new THREE.Vector3(-1.9, 0.1, 0)).toArray()]],
  () => [['滾轉', [-1.5, 1.95, 0]], ...mLab()],
  () => [...mLab(), ['角速度模式：目標每秒轉 60°，轉不停是正常的（第 5 步才會停住）', [0, 2.15, 0]]],
  () => [...mLab(), ['角速度模式：目標每秒轉 60°，轉不停是正常的（第 5 步才會停住）', [0, 2.15, 0]]],
  () => mLab(), () => mLab(),
  () => mLab(m => ' ' + Math.round((mixOut[m.id] || 0) * 100) + '%'),
  () => [['高度估計', body.localToWorld(new THREE.Vector3(0, 1.15, 0)).toArray()], ['高度尺（一格 1 m）', [-2.5, 1.75, 0.75]]],
];

// ---------- 說明欄 ----------
function render() {
  const k = cs.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'control', here: '飛行控制', steps: STEPS.map(s => s.t), k, go, prev: ['sensor', '感測器', { step: 7 }], next: ['comms', '通訊與定位'] });
  bind([['c-dT', 'dT'], ['c-kp', 'kp'], ['c-ki', 'ki'], ['c-kd', 'kd'], ['c-dist', 'dist'], ['c-kang', 'kang'], ['c-delay', 'delay'], ['c-mT', 'mT'], ['c-mR', 'mR'], ['c-mP', 'mP'], ['c-mY', 'mY'], ['c-sb', 'sb'], ['c-sa', 'sa']], cs, update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { cs.step = Math.max(0, Math.min(STEPS.length - 1, k)); replay = 0; render(); goShot(); enter3(); }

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

// ---------- 直接用手操作 3D：抓住任何一顆馬達往上、往下扳，放手後由同一套控制器自己修回來 ----------
const G3 = droneGrab({ view: 'control', renderer, scene, camera, controls, info, active }), LV = { on: false, hold: false, idle: 0, ax: null, h: null, okd: false };
const axis = () => ({ th: 0, w: 0, ta: 0, I: 0, dF: 0, dV: 0, wp: 0, buf: [] });
function axStep(a, o, P, dt) {   // simulate() 的一格（1 ms）：目標、增益、延遲都相同
  a.buf.push(a.w); const dN = Math.round(o.delay); while (a.buf.length > dN + 1) a.buf.shift(); const wm = a.buf[0], wSp = o.ang ? Math.max(-3.84, Math.min(3.84, o.kang * (o.sp - a.th))) : 0, e = wSp - wm, wD = TAU * DCUT;
  a.I = Math.max(-0.3, Math.min(0.3, a.I + o.ki * e * dt)); const dr = (wm - a.wp) / dt; a.wp = wm; a.dV += (wD * wD * (dr - a.dF) - Math.SQRT2 * wD * a.dV) * dt; a.dF += a.dV * dt;
  const u = Math.max(-1, Math.min(1, o.kp * e + a.I - o.kd * a.dF)); a.ta += (u * P.tmax - a.ta) * dt / TM; if (o.free) { a.w += a.ta / P.J * dt; a.th += a.w * dt; } else a.w = 0; }
function enter3() { Object.assign(LV, { on: false, hold: false, idle: 0, ax: null, h: null, okd: false }); G3.enter(cs.step); }
const LIVE = [0, 2, 3, 4, 5];
function motorHand(m) {
  const px = proxy(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 20), body); px.position.set(m.pos.x, m.pos.y + 0.1, m.pos.z); const main = m.id === 'M3', at = () => body.localToWorld(m.pos.clone().add(new THREE.Vector3(0, 0.35, 0))), up = () => new THREE.Vector3(0, 1, 0);
  const obj = () => [px, m.arrow], gl = () => [m.arrow, ...(RQ ? [RQ.props[m.id]] : [])], s = m.pos.z > 0 ? 1 : -1, f = m.pos.x < 0 ? 1 : -1, com = { kind: 'lin', objs: obj, glow: gl, at, dir: up, r: 0.6, arrow: main };
  G3.add(LIVE, { id: '扳 ' + m.id, ...com, start() { if (!LV.on) { LV.ax = [axis(), axis()]; LV.ax[0].th = -body.rotation.x; LV.on = true; } LV.hold = true; LV.okd = false; }, move(d) { const L = LV.ax, k = 0.9 / Math.abs(m.pos.z); L[0].th = Math.max(-1.1, Math.min(1.1, L[0].th + s * d * k)); if (cs.step === 0) L[1].th = Math.max(-0.7, Math.min(0.7, L[1].th + f * d * k)); }, end() { LV.hold = false; LV.idle = 0; } });
  G3.add(1, { id: '拉箭頭 ' + m.id, ...com, move(d) { G3.slide('c-dT', s * d * 1.6); } });
  G3.add(6, { id: '油門 ' + m.id, ...com, move(d) { const [r, p, y] = MIX[m.id], k = d * 0.22; G3.slide('c-mT', k); G3.slide('c-mR', k * r); G3.slide('c-mP', k * p); G3.slide('c-mY', k * y); } });
}
// 第 8 步：用手把飛機拿高、放低，看氣壓計（灰）和估計（橘）怎麼跟
const markZ = M(PG.slab(PG.poly([[0.08, 0], [0.26, 0.09], [0.26, -0.09]], 0.01), 0.02, 0.07, { b: 0.008 }), '#9aa4af'); ruler.add(markZ);
const hold8 = proxy(new THREE.SphereGeometry(1.0, 16, 12).scale(1.6, 0.5, 1.6), body);
G3.add(7, { id: '拿高放低', kind: 'lin', objs: () => [hold8], glow: () => (RQ ? [RQ.root] : []), at: () => body.localToWorld(new THREE.Vector3(0, 0.3, 0)), arrowAt: () => body.localToWorld(new THREE.Vector3(0, 0.75, 0)), dir: () => new THREE.Vector3(0, 1, 0), r: 0.7, start() { if (!LV.h) { const y = body.position.y / 0.25; LV.h = { y, v: 0, py: y, x: [y, 0], P: [[1, 0], [0, 1]], t: 0, z: y, L: { tr: [], z: [], x: [], K: [] }, n: 0 }; } }, move(d) { LV.h.y = Math.max(-1, Math.min(6.5, LV.h.y + d / 0.25)); } });
function live8(dt) { const L = LV.h, v = (L.y - L.py) / Math.max(dt, 1e-3), a = (v - L.v) / Math.max(dt, 1e-3); L.v = v; L.py = L.y; L.t += dt; const am = a + cs.sa * kn(), z = L.z = L.y + cs.sb * kn(), q_ = cs.sa * cs.sa + 0.02, r = cs.sb * cs.sb, x = L.x, p = L.P, d2 = dt * dt;
  L.x = [x[0] + x[1] * dt + 0.5 * am * d2, x[1] + am * dt]; const P = [[p[0][0] + dt * (p[1][0] + p[0][1]) + d2 * p[1][1] + d2 * d2 / 4 * q_, p[0][1] + dt * p[1][1] + d2 * dt / 2 * q_], [p[1][0] + dt * p[1][1] + d2 * dt / 2 * q_, p[1][1] + d2 * q_]], S = P[0][0] + r, k0 = P[0][0] / S, k1 = P[1][0] / S, e = z - L.x[0];
  L.x = [L.x[0] + k0 * e, L.x[1] + k1 * e]; L.P = [[(1 - k0) * P[0][0], (1 - k0) * P[0][1]], [P[1][0] - k1 * P[0][0], P[1][1] - k1 * P[0][1]]]; for (const [k, y] of [['tr', L.y], ['z', z], ['x', L.x[0]], ['K', k0]]) { L.L[k].push([L.t, y]); while (L.L[k][0][0] < L.t - 10) L.L[k].shift(); }
  const c = q('cv-kf'); if (c && c.offsetParent && ++L.n % 2) { const x0 = Math.max(0, L.t - 10); plot(c, [{ pts: L.L.z, c: '#ced4da', w: 1 }, { pts: L.L.tr, c: '#17202b', w: 2.2 }, { pts: L.L.x, c: '#d9480f', w: 1.8 }, { pts: L.L.K, c: '#2f9e44', w: 1, dash: [4, 3], ax2: true }], { x0, x1: x0 + 10, y0: -3, y1: 8, y2: [0, 1], fy: v => v + ' m', fy2: v => v.toFixed(1), xl: '', R: 26 }); } }
function liveStep(dt, P) {   // 半速播放，扳動與修正看得清楚
  const st = cs.step, ang = st === 0 || st >= 4, sp = st >= 4 ? 20 * D2R : 0, o = { ang, kp: cs.kp, ki: st === 2 ? 0 : cs.ki, kd: st === 2 ? 0 : cs.kd, kang: st === 0 ? 6.5 : cs.kang, delay: st === 5 ? cs.delay : 2, free: !LV.hold };
  const n = Math.max(1, Math.round(dt * 500)); LV.ax.forEach((a, i) => { for (let k = 0; k < n; k++) axStep(a, { ...o, sp: i ? 0 : sp }, P, 0.001); a.th = Math.max(-1.4, Math.min(1.4, a.th)); }); if (LV.hold) return; LV.idle += dt; const a = LV.ax[0], b = LV.ax[1], still = Math.abs(a.w) + Math.abs(b.w) < 0.06 && (!ang || Math.abs(a.th - sp) + Math.abs(b.th) < 0.07);
  if (still && !LV.okd && LV.idle > 0.25 && LV.idle < 2.6 && ang && RQ) { LV.okd = true; G3.ok(RQ.root); } if (LV.idle > 5 && st !== 0) { LV.on = false; replay = 0; } }

// ---------- 每格動畫 ----------
let tt = 0;
function tick(dt) {
  tt += dt * (reduceMotion ? 0.3 : 1); replay += dt;
  const P = plant(); let roll = 0, dT = 0, hy = 0, hx = 0, hz = 0;
  if (LV.on) { liveStep(dt, P); roll = LV.ax[0].th; dT = LV.ax[0].ta / (4 * ARM); }
  else if (SIM && cs.step >= 2 && cs.step <= 5) {
    // 3D 只重播前 1.5 s（再長會轉超過半圈）；第 4 步的完整恢復過程看右側曲線
    const iEnd = Math.min(SIM.length - 1, Math.round(1.5 / 0.005)), loop = 2.5, tr = replay % loop, i = Math.min(iEnd, Math.floor(tr / 0.005)), d = SIM[i];
    roll = d.th * D2R; dT = d.ta / (4 * ARM);
    // 模擬只有 1.5 s；之後 1 s 平順轉回水平再重播（僅動畫，不是模擬的一部分）
    const tEnd = SIM[iEnd].t; if (tr > tEnd) { const k = Math.min(1, (tr - tEnd) / (loop - tEnd - 0.15)); roll *= 0.5 + 0.5 * Math.cos(Math.PI * k); dT = 0; }
  } else if (cs.step === 1) { const al = 4 * ARM * cs.dT / P.J, T1 = al > 1e-3 ? Math.min(3, Math.sqrt(2 * 1.15 / al) * 6) : 3, t = replay % (T1 + 1.1); dT = t < T1 ? cs.dT : 0; roll = t < T1 ? 0.5 * al * (t / 6) ** 2 : 0.5 * al * (T1 / 6) ** 2 * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t - T1 - 0.35) / 0.6))); }   // 推力差留著，機身就一直加速（放慢 6 倍）
  else if (cs.step === 7 && LV.h) { live8(dt); hy = LV.h.y * 0.25; hx = LV.h.x[0] * 0.25; hz = LV.h.z * 0.25; }
  else if (cs.step === 7 && KF) { const i = Math.min(KF.tr.length - 1, Math.floor(((tt % 15) / 15) * KF.tr.length)); hy = KF.tr[i][1] * 0.25; hx = KF.x[i][1] * 0.25; hz = KF.z[i][1] * 0.25; }
  { const rl = cs.step >= 1 && cs.step <= 5; const w = (roll - (tick.r || 0)) / Math.max(dt, 1e-3); if (Math.abs(w) > 0.06) { rollA.rotation.y = w > 0 ? 0 : Math.PI; tick.q = tt; } rollA.visible = rl && tt - (tick.q ?? -9) < 0.25;   // 停住時不畫
    ground.position.y = rl ? -2.15 : -1.5;   // 滾轉的小節機身會轉到接近垂直，起降台往下讓 tick.r = roll;
    ruler.visible = cs.step === 7; mark.position.set(0, 1.5 + hx, 0); markZ.position.set(0, 1.5 + hz, -0.01); MOT.forEach(m => { m.spin.visible = cs.step === 0 || cs.step === 6; });
    if (RQ && !reduceMotion) for (const [id, p] of Object.entries(RQ.props)) p.rotation.y += SPIN[id] * dt * 16; }
  const mixS = cs.step === 6; body.rotation.x = -roll - (mixS ? cs.mR * 0.5 : 0); body.rotation.z = LV.on ? -LV.ax[1].th : mixS ? -cs.mP * 0.5 : 0; body.rotation.y = mixS ? body.rotation.y - cs.mY * dt * 1.2 : 0; body.position.y = hy + (cs.step === 0 ? Math.sin(tt * 1.6) * 0.04 : 0);
  // 推力箭頭：懸停推力為基準長度
  MOT.forEach(m => { let T;
    if (cs.step === 6) T = (mixOut[m.id] || 0) * P.Tmax; else { const left = m.pos.z > 0 ? 1 : -1; T = Math.max(0, P.Th + left * dT + (LV.on ? (m.pos.x < 0 ? 1 : -1) * LV.ax[1].ta / (4 * ARM) : 0)); }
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
  render(); goShot(true); enter3();
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); goShot(true); takeLink(); enter3();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt);
  if (tween) { const k = Math.min(1, (performance.now() - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  controls.update(); G3.tick(dt); renderer.render(scene, camera); drawLabels(LABELS[cs.step]());
});
