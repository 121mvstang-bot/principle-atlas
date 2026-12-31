// 原理圖鑑｜無人機 7 感測器原理
// 飛控板（Pixhawk 6C Mini，1 單位 = 10 mm）放在原點；右側依序排著放大的 MEMS 加速度計、MEMS 陀螺儀、氣壓計剖面，
// 左側是 GPS 磁力計與電源線。換步驟只移動鏡頭、開關圖層。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { group as quadGroup } from '../drone/quad-model.js?v=1500';
import { limitZoom } from './zoom-limit.js?v=1500';
import * as PG from './part-geo.js?v=1500';
import { droneKit, plastic } from './drone-kit.js?v=1500';
import { pcb, addPcb, PACK } from './pcb-geo.js?v=1500';
import { BC, place, flat, block, lead, jstHeader, silk } from './board-kit.js?v=1500';
import { droneGrab } from './drone-grab.js?v=1500';
import { step3, guide, refs, list, legend, chart, dress } from './p2-step.js?v=1500';
import { pt as P } from './explain.js?v=1500';
import { inOrder } from './ex-seq.js?v=1500';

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

// ---------- 渲染器與材質（攝影棚光、描邊、投影在 drone-kit.js） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 40;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const { M, outlineMat, lamp, shade } = droneKit(renderer, scene, { c: [0, 0, 0], r: 4, y: -0.1, w: 10, d: 10, opacity: 0.45 });
const { merge, at, poly, rect, circle } = PG, HP = Math.PI / 2;
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
function arrow(par, from, dir, len, color, r = 0.04) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g); const mat = plastic(color, { roughness: 0.5 });
  const sh = M(new THREE.CylinderGeometry(r, r, 1, 18), mat, false); g.add(sh);
  const hd = M(PG.alongY(PG.turned([[0, -r * 3], [r * 2.5, -r * 3], [0, r * 3.2]], r * 0.25, { n: 24 })), mat, false); g.add(hd);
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
const YB = 0.08, FH = [[-2.42, -1.72], [2.42, -1.72], [-2.42, 1.72], [2.42, 1.72]];
{ const c = (x, z, r = 0, k = 5.5) => ['c', x, -z, 0, k, r], r_ = (x, z, r = 0, k = 5) => ['r', x, -z, 0, k, r], ring = [];   // 處理器四周的去耦電容
  for (let i = -3; i <= 3; i++) { ring.push(c(-0.2 + i * 0.2, -0.92, HP), c(-0.2 + i * 0.2, 0.92, HP)); if (Math.abs(i) < 3) ring.push(c(-1.12, i * 0.2), c(0.72, i * 0.2)); }
  const im = (x, z) => [c(x + 0.34, z - 0.1, HP, 4.5), c(x + 0.34, z + 0.12, HP, 4.5), r_(x - 0.36, z + 0.05, HP, 4)];
  const b = addPcb(fc, pcb({ w: 5.3, h: 3.9, t: 0.16, r: 0.32, tw: 0.022, holes: FH.map(([x, z]) => [x, -z, 0.13]), parts: [...ring, ...im(1.3, -0.95), ...im(1.3, 1.0), ['xtal', -1.35, 0.72, 0, 8, HP], ['soic', 2.05, 0.95, 8, 6.5], ['soic', 0.25, -1.48, 8, 5.5, HP], ['qfn', 2.0, -1.05, 0.3, 1], ['qfn', -0.75, -1.45, 0.26, 1], r_(2.35, -0.6), r_(2.35, -0.45), c(1.75, -0.35), c(1.75, 0.35), c(0.72, 1.45), r_(0.72, 1.6), r_(-0.35, 1.5), r_(-0.35, 1.35)],
    traces: [[[0.55, 0.28], [0.86, 0.28], [1.12, 0.6], [1.12, 0.78]], [[0.55, 0.22], [0.9, 0.22], [1.2, 0.52], [1.2, 0.78]], [[0.55, 0.16], [0.94, 0.16], [1.28, 0.46], [1.28, 0.78]], [[0.55, -0.28], [0.86, -0.28], [1.12, -0.6], [1.12, -0.82]], [[0.55, -0.22], [0.9, -0.22], [1.2, -0.52], [1.2, -0.82]], [[0.55, -0.16], [0.94, -0.16], [1.28, -0.46], [1.28, -0.82]], [[-0.9, -0.5], [-1.2, -0.8], [-1.45, -0.95]], [[-0.9, -0.43], [-1.24, -0.72], [-1.5, -0.8]], [[0.5, 0.05], [1.9, 0.05], [2.1, 0.02]], [[0.5, -0.02], [1.9, -0.02], [2.1, -0.02]], [[-0.9, 0.3], [-1.6, 0.3], [-1.8, 0.1]], [[-0.9, 0.36], [-1.7, 0.36], [-1.9, 0.2]]] }), M); b.rotation.x = -HP; b.position.y = YB; }
const chip = (x, z, w, h, k, name, size, col = '#262b32', d = w) => { const Q = PACK.qfn(1, h, k), H = 0.014 * k, g = put3(fc, new THREE.Group(), x, YB, z), f = q => q.rotateX(-HP).scale(w / k, 1, d / k);
  g.add(M(f(Q.body), plastic(col, { roughness: 0.55 })), M(f(Q.tin), BC.tin, false)); silk(g, w, d, H + 0.007, c => { c.fillStyle = col === '#262b32' ? '#aeb6bf' : '#4b525c'; c.beginPath(); c.arc(-w * 0.38, d * 0.36, w * 0.035, 0, TAU); c.fill(); name.split('|').forEach((s, i, a) => c.txt(s, 0, (i - (a.length - 1) / 2) * size * 1.25, size)); }, 900 / Math.max(w, 0.7)); return g; };
const mcu = chip(-0.2, 0, 1.4, 22, 9, 'STM32|H743', 0.2), icm = chip(1.3, -0.95, 0.32, 5, 7, 'ICM|42688', 0.06), bmi = chip(1.3, 1.0, 0.45, 6, 7, 'BMI055', 0.075, '#262b32', 0.3);
const ms = chip(-1.6, 1.05, 0.5, 4, 7, '', 0.05, '#c9ced4', 0.32);   // 氣壓計：金屬蓋上有通氣孔
fc.add(M(at(flat(circle(0.045, 0, 0, 20), 0, 0.004, { b: 0 }), -1.5, YB + 0.0995, 1.05), '#23272d', false));
const foam = put3(fc, M(flat(rect(0.86, 0.68, 0.09), -0.13, 0.17, { b: 0.05, seg: 3 }), plastic('#8b8f95', { transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }), false), -1.6, YB + 0.13, 1.05);
// 接頭：後緣三個六芯、左緣四個四芯、前緣 USB-C
const jst = (n, x, z, a) => place(fc, M, jstHeader(n, 0.115), { pos: [x, YB, z], rotY: a });
for (const z of [-1.0, -0.06, 0.88]) if (z < 0.5) jst(6, -2.33, z, Math.PI); jst(4, -2.33, 0.75, Math.PI);
for (let i = 0; i < 4; i++) jst(4, -1.25 + i * 0.86, -1.6, HP);
place(fc, M, { tin: merge(PG.slab(rect(0.9, 0.32, 0.155, 0, 0.17), 0, 0.72, { b: 0.012, holes: [rect(0.8, 0.22, 0.11, 0, 0.17)] }).rotateY(HP), [-1, 1].flatMap(s => [0.15, 0.5].map(x => at(block(0.14, 0.05, 0.12, 0.01, 0.006), x, 0.03, s * 0.47)))), rubber: at(block(0.5, 0.07, 0.66, 0.03, 0.01), 0.38, 0.17, 0), back: at(block(0.04, 0.28, 0.84, 0.01, 0.006), 0.03, 0.17, 0) }, { pos: [2.03, YB, 0], map: { back: '#aab2bb' } });
silk(fc, 5.2, 3.8, YB + 0.003, g => { g.lineWidth = 0.018; g.strokeRect(0.86, -1.2, 0.92, 0.56); g.strokeRect(0.86, 0.68, 0.92, 0.64); g.txt('IMU 1', 1.32, -0.55, 0.11); g.txt('IMU 2', 1.32, 1.45, 0.11); g.txt('BARO', -1.6, 1.57, 0.11); g.txt('USB', 2.35, 0.62, 0.1); ['GPS', 'CAN', 'PWM', 'RC'].forEach((s, i) => g.txt(s, -1.25 + i * 0.86, -1.33, 0.09)); g.beginPath(); g.moveTo(2.0, 1.55); g.lineTo(2.2, 1.45); g.lineTo(2.0, 1.35); g.closePath(); g.fill(); }, 330);
// 機體座標軸（FRD：x 前、y 右、z 下）
const AX = [arrow(fc, [0, 0.6, 0], [1, 0, 0], 2.9, '#e03131'), arrow(fc, [0, 0.6, 0], [0, 0, 1], 2.4, '#2f9e44'), arrow(fc, [0, 1.75, 0], [0, -1, 0], 1.1, '#1c7ed6')];
// 減震球與下方機架板（第 8 步）
const damp = new THREE.Group(); fcRoot.add(damp);
{ const ball = PG.alongY(PG.turned([[0.07, -0.5], [0.24, -0.5], [0.24, -0.44], [0.13, -0.4], [0.13, -0.35], [0.24, -0.3, -0.05], [0.29, -0.2, -0.08], [0.24, -0.1, -0.05], [0.13, -0.05], [0.13, 0.12], [0.22, 0.14], [0.2, 0.2], [0.07, 0.2]], 0.015, { n: 32, fold: 1.1 }));
  damp.add(M(merge(FH.map(([x, z]) => at(ball, x, 0, z))), plastic('#7a63cf', { roughness: 0.85 }))); damp.userData.ball = damp.children[0];
  const cut = [poly([[-1.5, -0.35], [1.5, -0.35], [1.5, 0.35], [-1.5, 0.35]], 0.3), rect(1.4, 0.34, 0.16, 0, 1.35), rect(1.4, 0.34, 0.16, 0, -1.35), ...FH.map(([x, z]) => circle(0.13, x, -z, 24)), ...[-1, 1].flatMap(s => [-1, 1].map(t => circle(0.09, s * 2.95, t * 1.0, 18)))];
  damp.add(M(flat(poly([[-3.3, -1.5], [-2.7, -2.2], [2.7, -2.2], [3.3, -1.5], [3.3, 1.5], [2.7, 2.2], [-2.7, 2.2], [-3.3, 1.5]], 0.3), -0.64, -0.44, { b: 0.025, seg: 2, holes: cut }), plastic(BC.carbon, { roughness: 0.4 })), M(merge([-1, 1].flatMap(s => [-1, 1].map(t => at(PG.alongY(PG.capScrew(0.16)), s * 2.95, -0.44, t * 1.0)))), '#8d96a3')); }

// ---------- 飛控外殼：和無人機頁同一個模型（js/drone/quad-model.js），拆下來放在電路板旁 ----------
const caseG = new THREE.Group(); caseG.position.set(0, 0, -4.9); caseG.visible = false; fcRoot.add(caseG);
let caseTried = false;
function loadCase() {
  if (caseTried) return; caseTried = true;
  setTimeout(() => {
    try {
      const src = quadGroup(), ms = [], hold = new THREE.Group(); src.traverse(o => { if (o.isMesh && o.userData.kase) ms.push(o); });
      ms.forEach(o => { const m = M(o.geometry, plastic('#' + o.material.color.getHexString(), { roughness: 0.6 }), !!o.userData.line); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); hold.add(m); });
      hold.scale.setScalar(100); hold.rotation.y = -Math.PI / 2; hold.updateMatrixWorld(true); hold.position.y = -0.08 - new THREE.Box3().setFromObject(hold).min.y; caseG.add(hold);   // m → 1 單位 = 10 mm；機頭（−z）轉到機體 x；底面貼地
    } catch (e) { console.warn('外殼模型建立失敗', e); }
  }, 50);
}

// ---------- 矽結構共用：晶片基板、錨點、帶蝕刻孔的質量塊、彎折梁 ----------
const SI = '#7d8a9c', SI2 = '#98a4b4', MASS = '#5fb0f2', ELEC = '#ee8a10', T0 = 0.24, T1 = 0.38;                // 懸浮結構層的上下面高度
const holes = (w, d, nx, nz, s) => Array.from({ length: nx * nz }, (_, i) => rect(s, s, s * 0.2, (i % nx - (nx - 1) / 2) * w, (Math.floor(i / nx) - (nz - 1) / 2) * d));
const layer = (s, o) => flat(s, T0, T1, { b: 0.012, ...o }), foot = (w, d, x, z) => at(flat(rect(w, d, 0.03), 0.06, T1, { b: 0.014 }), x, 0, z);
function die(par, w, d) {   // 矽基板＋氧化層＋外圈封蓋的接合環
  par.add(M(flat(rect(w, d, 0.06), -0.3, 0, { b: 0.02 }), plastic(SI, { roughness: 0.35, metalness: 0.35 })), M(flat(rect(w - 0.08, d - 0.08, 0.05), 0, 0.03, { b: 0 }), plastic('#5d5a86', { roughness: 0.3, metalness: 0.2 }), false), M(flat(rect(w - 0.12, d - 0.12, 0.08), 0.03, 0.11, { b: 0.01, holes: [rect(w - 0.42, d - 0.42, 0.06)] }), plastic(SI2, { roughness: 0.35, metalness: 0.35 }), true)); }
const wire2 = (pts, w = 0.06) => merge(pts.slice(1).map((q, i) => { const p = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return flat(rect(L + w, w, 0.02), 0.03, 0.042, { b: 0 }).rotateY(-Math.atan2(q[1] - p[1], q[0] - p[0])).translate((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2); }));
function meander(n, amp, w) { const o = [], h = T1 - T0, X = i => i / n; for (let i = 0; i < n; i++) { const a = i % 2 ? -1 : 1, x = X(i + 0.5); o.push(at(block(1 / n + w, h, w, 0.004, 0.004), x, 0, i === 0 || i === n - 1 ? 0 : a * amp)); if (i < n - 1) { const z0 = i === 0 ? 0 : a * amp, b = i + 1 === n - 1 ? 0 : -a * amp; o.push(at(block(w, h, Math.abs(b - z0) + w, 0.004, 0.004), X(i + 1), 0, (b + z0) / 2)); } } return merge(o); }

// ---------- MEMS 加速度計（放大示意，x = 12） ----------
const AXG = new THREE.Group(); AXG.position.set(12, 0, 0); scene.add(AXG);
const axTilt = new THREE.Group(); AXG.add(axTilt); die(axTilt, 5.0, 3.6);
const proof = new THREE.Group(); axTilt.add(proof);
let axElec, drvFrame, piezo; const FP = 0.44;                                                                                               // 梳齒間距
{ const f = [-2, -1, 0, 1, 2].flatMap(i => [-1, 1].map(s => layer(rect(0.07, 0.62, 0.02, i * FP, s * 0.79)))); proof.add(M(merge(layer(rect(2.1, 1.04, 0.04), { holes: holes(0.28, 0.27, 7, 3, 0.1) }), f), plastic(MASS, { roughness: 0.4, metalness: 0.15 }))); }
{ const g = []; for (const s of [-1, 1]) { g.push(at(flat(rect(2.75, 0.2, 0.04), 0.06, T1, { b: 0.014 }), 0, 0, s * 1.32)); for (let i = -3; i < 3; i++) g.push(layer(rect(0.07, 0.6, 0.02, (i + 0.5) * FP, s * 0.95))); } axElec = M(merge(g), plastic(ELEC, { roughness: 0.45 })); axTilt.add(axElec); }
axTilt.add(M(merge(foot(0.36, 0.62, -1.98, 0), foot(0.36, 0.62, 1.98, 0)), plastic(SI2, { roughness: 0.35, metalness: 0.35 })), M(merge(wire2([[1.3, 1.32], [1.72, 1.32], [1.98, 1.1]]), wire2([[1.3, -1.32], [1.72, -1.32], [1.98, -1.1]]), wire2([[1.98, 0.3], [1.98, 0.62]]), [1.0, -1.0, 0.68].map(z => flat(rect(0.3, 0.26, 0.03, 1.98, z), 0.03, 0.05, { b: 0 }))), BC.gold, false));
// 折疊彈簧（左右各一，隨質量塊伸縮）
const springs = [-1, 1].map(s => { const g = new THREE.Group(); g.add(M(meander(7, 0.3, 0.05), plastic(SI2, { roughness: 0.35, metalness: 0.35 }), true)); g.position.set(s * 1.8, (T0 + T1) / 2, 0); g.rotation.y = s > 0 ? Math.PI : 0; axTilt.add(g); return { g, s }; });
const gArrow = arrow(AXG, [0, 2.0, 0], [0, -1, 0], 1.2, '#1c7ed6', 0.05);
const fArrow = arrow(axTilt, [0, 0.62, 0], [1, 0, 0], 1, '#e03131', 0.05);

// ---------- MEMS 陀螺儀（x = 24） ----------
const GYG = new THREE.Group(); GYG.position.set(24, 0, 0); scene.add(GYG);
const gyPlat = new THREE.Group(); GYG.add(gyPlat); die(gyPlat, 5.0, 4.2);
const drive = new THREE.Group(); gyPlat.add(drive);
const siM = plastic(SI2, { roughness: 0.35, metalness: 0.35 }), GC = [-2, -1, 0, 1, 2];
drive.add(drvFrame = M(merge(layer(rect(2.44, 2.04, 0.05), { holes: [rect(2.12, 1.72, 0.04)] }), [-1, 1].flatMap(s => GC.map(i => layer(rect(0.44, 0.06, 0.02, s * 1.43, i * 0.22))))), plastic(ELEC, { roughness: 0.45 })));
const sense = new THREE.Group(); drive.add(sense); sense.add(M(layer(rect(1.4, 1.0, 0.04), { holes: holes(0.2, 0.2, 6, 4, 0.085) }), plastic(MASS, { roughness: 0.4, metalness: 0.15 })));
gyPlat.add(M(merge([-1, 1].flatMap(s => [foot(0.28, 1.3, s * 2.05, 0), ...[-1, 0, 1, 2].map(i => layer(rect(0.44, 0.06, 0.02, s * 1.71, (i - 0.5) * 0.22)))]), [-1, 1].flatMap(s => [-1, 1].map(t => foot(0.42, 0.2, s * 0.85, t * 1.62)))), siM));
gyPlat.add(M(merge([-1, 1].flatMap(t => [-1, 1].map(s => merge(wire2([[s * 0.85, t * 1.62], [s * 1.5, t * 1.62], [s * 1.7, t * 1.62]]), flat(rect(0.3, 0.2, 0.03, s * 1.85, t * 1.62), 0.03, 0.05, { b: 0 }))))), BC.gold, false));
// 細梁：一端固定、另一端跟著質量塊走（撓性方向：驅動沿 x、感測沿 z）
const beamG = block(1, T1 - T0, 0.035, 0.004, 0.003).translate(0.5, 0, 0), beams = [];
const beam = (par, a, b, axis) => { const m = M(beamG, siM, false); m.position.set(a[0], (T0 + T1) / 2, a[1]); par.add(m); beams.push({ m, a, b, axis }); };
for (const s of [-1, 1]) for (const t of [-1, 1]) { for (const o of [-0.1, 0.1]) beam(gyPlat, [s * 0.85 + o, t * 1.54], [s * 0.85 + o, t * 1.0], 'x'); for (const o of [0.32, 0.42]) beam(drive, [s * 1.08, t * o], [s * 0.68, t * o], 'z'); }
const setBeams = (dx, dz) => beams.forEach(q => { const x = q.b[0] + (q.axis === 'x' ? dx : 0) - q.a[0], z = q.b[1] + (q.axis === 'z' ? dz : 0) - q.a[1]; q.m.rotation.y = -Math.atan2(z, x); q.m.scale.x = Math.hypot(x, z); });
const vArrow = arrow(drive, [0, 0.62, 0], [1, 0, 0], 1, '#f08c00', 0.05);
const cArrow = arrow(drive, [0, 0.62, 0], [0, 0, 1], 1, '#e03131', 0.05);
const omRing = new THREE.Group(); omRing.position.set(0, 1.7, 0); GYG.add(omRing);
{ const m = plastic('#7048e8', { roughness: 0.5 }), a = M(new THREE.TorusGeometry(0.55, 0.035, 12, 60, Math.PI * 1.5), m, false); a.rotation.x = HP; const h = M(PG.turned([[0, 0.12], [0.1, -0.12], [0, -0.12]], 0.01, { n: 22 }), m, false); h.position.set(0, 0, -0.55); h.rotation.y = 0; omRing.add(a, h, M(at(new THREE.CylinderGeometry(0.028, 0.028, 1.2, 14), 0, -0.3, 0), m, false)); }

// ---------- 氣壓計剖面（x = 36）：真空腔上方的矽薄膜，沿 z = ZC 剖開 ----------
const BAG = new THREE.Group(); BAG.position.set(36, 0, 0); scene.add(BAG);
const ZC = 0.3, CZ = [new THREE.Plane(new THREE.Vector3(0, 0, -1), ZC)], cutO = { planes: CZ };
BAG.add(M(flat(rect(3.3, 2.5, 0.05), -0.78, -0.4, { b: 0.02 }), '#a9bccb', true, cutO), M(flat(rect(3.3, 2.5, 0.05), -0.4, 0.4, { b: 0.02, holes: [rect(2.0, 1.9, 0.05)] }), '#8f9bab', true, cutO));   // 玻璃底座、矽框
const memGeo = new THREE.BoxGeometry(2.04, 0.075, 1.94, 28, 1, 26), mem0 = memGeo.attributes.position.array.slice();
const memMat = plastic(MASS, { roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide }); memMat.clippingPlanes = CZ;
const memb = M(memGeo, memMat, false); memb.position.y = 0.3625; BAG.add(memb);
const lipGeo = new THREE.BoxGeometry(2.04, 0.075, 0.012, 28, 1, 1), lip0 = lipGeo.attributes.position.array.slice(), lip = M(lipGeo, plastic('#e8703a', { roughness: 0.6 }), false); lip.position.set(0, 0.3625, ZC); BAG.add(lip);
// 壓阻：貼在薄膜邊緣、彎彎折折的電阻條；金線路接到焊墊，再打線到封裝底板
{ const zr = [], L = 0.2; for (let i = 0; i < 4; i++) { zr.push(at(block(L, 0.016, 0.028, 0.006, 0.003), 0, 0, (i - 1.5) * 0.062)); if (i < 3) zr.push(at(block(0.028, 0.016, 0.09, 0.006, 0.003), (i % 2 ? -1 : 1) * L / 2, 0, (i - 1) * 0.062)); }
  const r = merge(zr); BAG.add(piezo = M(merge(at(r, -0.86, 0.41, -0.15), at(r, 0.86, 0.41, -0.15), at(r.clone().rotateY(HP), 0, 0.41, -0.84)), plastic('#e03131', { roughness: 0.5 }), false));
  const y = 0.37, w = pts => wire2(pts, 0.045).translate(0, y, 0), P = [[-1.42, -0.15], [1.42, -0.15], [-0.6, -1.1], [0.6, -1.1], [-1.42, -0.8], [1.42, -0.8]];
  BAG.add(M(merge(w([[-0.98, -0.15], [-1.42, -0.15]]), w([[0.98, -0.15], [1.42, -0.15]]), w([[-0.05, -0.96], [-0.05, -1.1], [-0.6, -1.1]]), w([[0.05, -0.96], [0.05, -1.1], [0.6, -1.1]]), w([[-1.42, -0.15], [-1.42, -0.8]]), w([[1.42, -0.15], [1.42, -0.8]]), P.map(([x, z]) => flat(rect(0.2, 0.18, 0.03, x, -z), 0.4, 0.418, { b: 0 }))), BC.gold, false));
  const pk = [[-2.15, -0.15], [2.15, -0.15], [-0.75, -1.72], [0.75, -1.72], [-2.15, -0.95], [2.15, -0.95]];
  BAG.add(M(merge(P.map(([x, z], i) => { const [u, v] = pk[i]; return PG.tubeAlong([[x, 0.42, z], [x + (u - x) * 0.12, 0.72, z + (v - z) * 0.12], [x + (u - x) * 0.55, 0.62, z + (v - z) * 0.55], [u, -0.77, v]], 0.018, 24, 8); }), P.map(([x, z]) => at(PG.alongY(PG.turned([[0, 0], [0.05, 0], [0.045, 0.03], [0, 0.05]], 0.008, { n: 14 })), x, 0.418, z)), pk.map(([x, z]) => flat(rect(0.3, 0.26, 0.04, x, -z), -0.8, -0.775, { b: 0 }))), BC.gold, false));
  BAG.add(M(flat(rect(5.2, 4.2, 0.18), -1.02, -0.8, { b: 0.03, seg: 2 }), plastic('#4d5662', { roughness: 0.6 })), M(flat(rect(3.6, 1.75, 0.06, 0, 0.55), -0.8, -0.785, { b: 0 }), '#b99a55', false)); }
const pArrows = [-0.6, 0, 0.6].flatMap(x => [-0.55, 0.05].map(z => arrow(BAG, [x, 1.6, z], [0, -1, 0], 0.8, '#1c7ed6', 0.035)));

// ---------- 磁力計（x = −14）：GPS 天線盒、電源線、磁場 ----------
const MGG = new THREE.Group(); MGG.position.set(-14, 0, 0); scene.add(MGG);
const PY = 2.2;
{ const bolts = [-1, 1].flatMap(s => [-1, 1].map(t => [s * 1.95, t * 1.2])), scr = PG.alongY(PG.capScrew(0.16));
  MGG.add(M(flat(poly([[-2.3, -1.1], [-1.9, -1.55], [1.9, -1.55], [2.3, -1.1], [2.3, 1.1], [1.9, 1.55], [-1.9, 1.55], [-2.3, 1.1]], 0.2), -0.1, 0.06, { b: 0.02, seg: 2, holes: [rect(0.5, 1.6, 0.2, 1.25, 0), rect(0.5, 1.6, 0.2, -1.25, 0)] }), plastic(BC.carbon, { roughness: 0.4 })), M(merge(bolts.map(([x, z]) => at(scr, x, 0.06, z)), [0, 1, 2].map(k => at(PG.alongY(PG.capScrew(0.11)), Math.cos(k * TAU / 3) * 0.33, 0.13, Math.sin(k * TAU / 3) * 0.33))), '#8d96a3', false));
  // 支桿：底座、束環、鋁管；天線盒：上下蓋、接縫、三顆螺絲
  MGG.add(M(PG.alongY(PG.turned([[0, 0.06], [0.48, 0.06], [0.48, 0.13], [0.24, 0.15], [0.17, 0.3, -0.03], [0.17, 0.5], [0, 0.5]], 0.015, { n: 48 })), plastic('#2b2f36')), M(PG.alongY(PG.tube(0.05, 0.095, 0.3, PY - 0.02, 0.01, { n: 30 })), '#c3cad3'), M(PG.alongY(PG.tube(0.09, 0.165, 0.5, 0.62, 0.02, { n: 30 })), '#8d96a3'));
  MGG.add(M(PG.alongY(PG.turned([[0, PY - 0.12], [0.17, PY - 0.12], [0.2, PY - 0.02], [0.72, PY - 0.02], [0.86, PY + 0.05, -0.04], [0.86, PY + 0.14], [0, PY + 0.14]], 0.015, { n: 72 })), plastic('#343a42', { roughness: 0.6 })), M(PG.alongY(PG.turned([[0, PY + 0.155], [0.86, PY + 0.155], [0.86, PY + 0.24, -0.04], [0.8, PY + 0.3], [0, PY + 0.3]], 0.015, { n: 72 })), plastic('#3b424b', { roughness: 0.6 }))); }
silk(MGG, 1.6, 1.6, PY + 0.304, g => { g.lineWidth = 0.012; g.beginPath(); g.arc(0, 0, 0.72, 0, TAU); g.stroke(); for (let i = 0; i < 36; i++) { const a = i * TAU / 36, l = i % 9 ? (i % 3 ? 0.04 : 0.07) : 0.1; g.beginPath(); g.moveTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); g.lineTo(Math.cos(a) * (0.72 - l), Math.sin(a) * (0.72 - l)); g.stroke(); } g.txt('N', 0.53, 0, 0.15, HP); g.txt('S', -0.53, 0, 0.12, HP); g.txt('E', 0, 0.53, 0.12, HP); g.txt('W', 0, -0.53, 0.12, HP); }, 420);
const needle = new THREE.Group(); needle.position.set(0, PY + 0.36, 0); MGG.add(needle);
for (const [s, c] of [[1, '#e03131'], [-1, '#e9ecef']]) needle.add(M(flat(poly([[0, -0.1], [s * 0.62, 0], [0, 0.1]].slice()[s > 0 ? 'slice' : 'reverse'](), 0.004), -0.02, 0.02, { b: 0.012 }), plastic(c, { roughness: 0.4 })));
needle.add(M(PG.alongY(PG.turned([[0, -0.06], [0.05, -0.06], [0.05, 0.03], [0.03, 0.055], [0, 0.055]], 0.008, { n: 22 })), BC.gold, false));
const wireG = new THREE.Group(); MGG.add(wireG);
const wires = [BC.red, BC.black].map(c => { const w = lead([[-2.35, 0, 0], [-1, 0, 0], [1, 0, 0], [2.35, 0, 0]], 0.085, { a: 0.16, b: 0.16, n: 20, m: 16 }), m = M(w.skin, plastic(c)); m.add(M(w.copper, BC.copper, false)); wireG.add(m); return m; });
const rings = [0.25, 0.45, 0.7].map(r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 60), new THREE.MeshBasicMaterial({ color: '#f08c00', transparent: true, opacity: 0.6 })); m.rotation.y = Math.PI / 2; wireG.add(m); return m; });
const eArrow = arrow(MGG, [0, PY + 0.75, 0], [1, 0, 0], 1.4, '#1c7ed6', 0.04);
const wArrow = arrow(MGG, [0, PY + 0.75, 0], [0, 0, 1], 0.5, '#f08c00', 0.04);
const tArrow = arrow(MGG, [0, PY + 0.75, 0], [1, 0, 0], 1.4, '#7048e8', 0.05);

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
  { t: '板子上的感測器', html: () => step3({
    take: `飛控不會直接知道機身的姿態。它靠幾顆晶片每秒量上千次，再算出傾斜、轉速和高度。`,
    p: `${P('imu', '兩顆 IMU')}（慣性測量單元）各含一個陀螺儀和一個加速度計，量轉速和傾斜。${P('baro', '氣壓計')}蓋著泡棉，用氣壓換算高度。讀數送進中間的${P('mcu', '處理器')}計算。量方向的磁力計放在 GPS 模組裡，不在這塊板子上。`,
    todo: [{ do: `在 3D 裡抓住板子，快速轉動`, see: `兩顆 IMU 亮起來。轉得愈快，愈亮。` }, { do: `把後面的外殼拖過來，蓋回板子上`, see: `外殼上的箭頭指向機頭。裝反了，角度會全部算錯。` }],
    why: [`為什麼 IMU 要兩顆`, `每顆晶片都可能故障，也可能被振動干擾。只有一顆時，飛控沒有辦法知道讀數是錯的。兩顆互相比較，差距太大就能發現問題，改用比較穩定的那一顆。兩顆的廠牌不同，同時出錯的機會更低。`],
    notes: '<table class="steps"><tr><th>感測器</th><th>型號</th><th>量什麼</th></tr><tr><td>陀螺儀、加速度計</td><td>ICM-42688-P、BMI055</td><td>轉多快、往哪邊歪</td></tr><tr><td>氣壓計</td><td>MS5611</td><td>氣壓，換算成高度</td></tr><tr><td>磁力計</td><td>IST8310</td><td>地球磁場，換算成方向</td></tr></table>' + list(['IMU 有兩顆，廠牌不同。一顆壞掉或被振動弄亂時，飛控可以改信另一顆。', '泡棉擋住槳吹來的風和光線，MS5611 照到光讀數會跑掉。', '紅、綠、藍箭頭是機身的前、右、下，飛控裡的角度都照這三個方向算。']), src: REFS }) },
  { t: '加速度計', html: () => step3({
    take: `加速度計量的是一小塊矽被推偏了多少。靜止時只有重力，所以能換算成傾斜角。`,
    p: `藍色的${P('proof', '質量塊', '#5fb0f2')}掛在兩側的${P('spr', '彈簧', '#98a4b4')}上，可以左右移動。它伸出的梳齒插在${P('elec', '固定電極', '#ee8a10')}之間。質量塊一偏，間隙改變，電容（capacitance）跟著改變，晶片量的就是這個電容。`,
    todo: [{ do: `傾斜角度調到 30°`, see: `讀到 4.90 m/s²，剛好是半個重力。質量塊偏向低的一側。` }, { do: `調到 90°`, see: `讀到 9.81 m/s²，整個重力都落在這個方向。` }, { do: `在 3D 裡把質量塊推開再放手`, see: `它來回晃幾次才停。晃動的時候量到的值不能用。` }],
    why: [`飛行時為什麼會看錯`, `晶片分不出重力和加速度，兩者都會推動質量塊。飛機往前加速時，質量塊往後偏，讀數和機頭上仰時一樣。所以加速度計只在平穩飛行時可靠，要和陀螺儀一起用。`],
    act: ctl('s-tilt', '傾斜角度', -90, 90, 1),
    out: res([['r-fx', '讀到的加速度'], ['r-x', '小方塊偏了']]),
    calc: fx(`x = f ÷ ω<sub>0</sub>²，f<sub>x</sub> = g · sin ${T('s-tilt', 'θ')}`, 'c-ax') + fx('ΔC ÷ C<sub>0</sub> ≈ 2x ÷ d，θ = atan2(f<sub>x</sub>, −f<sub>z</sub>)', 'c-dc') + res([['r-dc', '電容變化'], ['r-res', '分得出的最小值']]) + gloss([['f', '比力（specific force，m/s²）：加速度減去重力。靜止時讀到 1 g 朝上。'], ['ω<sub>0</sub>', `彈簧和小方塊的共振頻率，2π × ${MEMS.fa / 1000} kHz（估計值）。`], ['d', `電極的間隙，${MEMS.gap * 1e6} µm（估計值）。`], ['C', '電極之間的電容，間隙改變時跟著變。']]),
    notes: list(['真正的位移只有幾奈米，畫面放大了約一億倍。', '這種在矽晶片上刻出來、會動的小零件叫 MEMS。', '藍箭頭是重力，紅箭頭是讀到的值，兩個方向相反。']), src: REFS }) },
  { t: '陀螺儀', html: () => step3({
    take: `晶片裡沒有轉動的輪子。它讓一小塊矽一直來回振動，機身一轉，這塊矽就會往側面偏。`,
    p: `橘色的${P('drv', '驅動框', '#ee8a10')}帶著藍色的${P('sen', '感測塊', '#5fb0f2')}沿一個方向振動，每秒約 25,000 次（估計值）。機身旋轉時，感測塊受到側向的<b>科氏力</b>（Coriolis force），往垂直的方向擺動。擺幅和轉速成正比。`,
    todo: [{ do: `轉速調到 0`, see: `感測塊只跟著驅動框來回，側推的力是 0。` }, { do: `調到 500 °/s`, see: `側推的力增加到 27 nN，藍色塊明顯往側面擺。` }, { do: `在 3D 裡用手轉動底座`, see: `轉速讀數跟著手的快慢改變，放手後慢慢停下來。` }],
    why: [`科氏力從哪裡來`, `旋轉的平台上，離中心愈遠，移動得愈快。感測塊往外振動時，原本的側向速度跟不上新的位置，就落在後面；往內時則超前。從平台上看，就像有力把它推向側面。平台不轉，這個力就消失。`],
    act: ctl('s-rate', '機身轉多快', -500, 500, 5),
    out: res([['r-fc', '側推的力'], ['r-y', '往旁邊擺了']]),
    calc: fx(`F = −2m (${T('s-rate', 'Ω')} × v)，v<sub>最大</sub> = 2π f<sub>d</sub> A<sub>d</sub>`, 'c-cor') + fx('y = F ÷ k，k = m (2π f<sub>s</sub>)²', 'c-y') + res([['r-v', '抖動的最高速度'], ['r-gres', '分得出的最小值']]) + gloss([['m', `小塊的質量，${MEMS.m} kg（估計值）。`], ['f<sub>d</sub>', `抖動頻率，${MEMS.fd / 1000} kHz（估計值）。`], ['A<sub>d</sub>', `抖動幅度，${MEMS.Ad * 1e6} µm（估計值）。`], ['f<sub>s</sub>', `側面的共振頻率，${MEMS.fs / 1000} kHz（估計值）。`]]),
    notes: list(['側面只擺零點幾奈米。晶片把兩個方向的頻率調得接近，利用共振把訊號放大。', `最快量到每秒 ${IMU.gFS} 度，特技翻滾可以超過每秒 1000 度。`]), src: REFS }) },
  { t: '漂移', html: () => step3({
    take: `陀螺儀有一點固定的誤差。飛控把轉速累加成角度，誤差也跟著累加，時間愈長偏得愈多。`,
    p: `這塊板子其實靜止不動，半透明的框是它真正的位置。3D 裡歪掉的是只靠${P('imu', '陀螺儀')}算出來的角度，放大 3 倍。這個誤差叫<b>偏差</b>（bias），單位是每秒幾度。`,
    todo: [{ do: `陀螺儀的偏差調到 1 °/s`, see: `60 秒後誤差到 60°，飛控會以為機身快翻了。` }, { do: `在 3D 裡按 IMU 晶片，做一次校正`, see: `偏差歸零，角度不再偏離。飛控開機時要靜置，就是在做這件事。` }],
    why: [`加速度計為什麼不會累加`, `角度是轉速乘上時間一筆一筆加起來的，每一筆的誤差都留在總和裡。加速度計直接由重力方向算角度，每次都重新量，誤差不會留到下一次。它的缺點是短時間內會隨振動亂跳。兩種感測器的缺點剛好不同，下一步把它們合起來。`],
    act: ctl('s-bias', '陀螺儀的偏差', 0, 1, 0.01),
    out: chart('cv-drift', 160, '角度誤差隨時間累積') + legend([['#d9480f', '偏差累積出來的角度'], ['#8e6bd8', '雜訊的範圍', 1]]) + res([['r-d60', '60 秒後的誤差']]),
    calc: fx(`θ<sub>誤差</sub>(t) = ${T('s-bias', 'b')} · t ± 3 N √t`, 'c-drift') + fx(`δθ = asin(${T('s-aoff', 'b<sub>a</sub>')} ÷ g)`, 'c-aoff') + ctl('s-aoff', '加速度計的偏差', 0, 50, 1) + res([['r-d60b', '60 秒後的誤差'], ['r-arw', '其中雜訊'], ['r-atilt', '加速度計看錯的角度']]) + gloss([['N', `雜訊密度，${IMU.gN} °/s/√Hz。`], ['b<sub>a</sub>', '加速度計的偏差，單位 mg（千分之一的重力）。']]),
    notes: list([`規格書寫的最大偏差：陀螺儀 ±${IMU.zro} °/s、加速度計 ±${IMU.aOff * 1000} mg。`, '偏差會隨溫度變。飛控開機時要放平不動，就是在量這個偏差，飛行中還會繼續修。', '3D 畫面把角度放大 3 倍。']), src: REFS }) },
  { t: '合起來猜角度', html: () => step3({
    take: `短時間相信陀螺儀，長時間靠加速度計修正。兩個合起來，比單獨用任何一個都準。`,
    p: `三支桿子是三種算法的角度：${P('b0', '灰桿', '#adb5bd')}只用加速度計，一直抖；${P('b1', '紫桿', '#8e6bd8')}只用陀螺儀，慢慢偏掉；${P('b2', '橘桿', '#d9480f')}是<b>互補濾波</b>（complementary filter）合起來的結果。板子的傾斜是真正的角度。陀螺儀的偏差設為每秒 0.3°。`,
    todo: [{ do: `振動調到 10`, see: `灰線散得很開，誤差約 10°。橘線的誤差只有 1° 左右。` }, { do: `權重調到 0.999`, see: `橘線變平滑，但陀螺儀的偏差修得慢，誤差反而變大。` }, { do: `在 3D 裡抓住板子左右搖`, see: `四條線跟著手動。灰線抖、紫線偏，橘線最接近。` }],
    why: [`權重為什麼不能調到 1`, `每次更新，結果大部分來自陀螺儀，小部分往加速度計的答案靠。權重 0.98 時，約 0.2 秒就把誤差拉回來。權重愈接近 1，拉回來的速度愈慢；等於 1 就完全不修正，和只用陀螺儀一樣。實際的飛控會自動調整這個比例，見<a class="lk" href="#control" data-goto="control:7">飛行控制</a>。`],
    act: ctl('s-alpha', '多相信陀螺儀', 0.9, 0.999, 0.001) + ctl('s-an', '振動有多大', 0, 10, 0.5),
    out: chart('cv-fuse', 180, '三種角度比較') + legend([['#17202b', '真正的角度'], ['#ced4da', '加速度計'], ['#8e6bd8', '陀螺儀'], ['#d9480f', '合起來']]) + res([['r-rfu', '合起來的誤差'], ['r-racc', '只用加速度計'], ['r-rgy', '只用陀螺儀']]),
    calc: fx(`θ<sub>新</sub> = ${T('s-alpha', 'α')} (θ<sub>舊</sub> + ω Δt) + (1 − α) θ<sub>加速度計</sub>`, 'c-cf') + fx('τ = α Δt ÷ (1 − α)', 'c-tau') + res([['r-tau', '時間常數 τ']]) + gloss([['ω', '陀螺儀量到的轉速。'], ['Δt', '更新一次的時間，這裡每秒 250 次。'], ['τ', '比 τ 慢的變化信加速度計，比 τ 快的信陀螺儀。']]),
    notes: list(['陀螺儀的偏差用上一步的設定。', '真的飛控用卡爾曼濾波器，把 GPS、氣壓、磁力也一起合進來，並且自動決定該相信誰，見<a class="lk" href="#control" data-goto="control:7">飛行控制</a>。']), src: REFS }) },
  { t: '用氣壓猜高度', html: () => step3({
    take: `愈高氣壓愈低。氣壓計量薄膜彎了多少，再換算成高度，分得出十幾公分的差別。`,
    p: `${P('mem', '矽薄膜', '#5fb0f2')}蓋在抽真空的小腔上，上面是大氣。氣壓把薄膜往下壓彎，邊緣紅色的${P('pz', '壓阻', '#e03131')}（piezoresistor）跟著變形，電阻改變。${P('arr', '藍色箭頭', '#1c7ed6')}的長短代表氣壓大小。這是剖開的樣子。`,
    todo: [{ do: `高度從 100 調到 1,000 m`, see: `氣壓從 1,001 降到 899 hPa，薄膜彈回來一些。` }, { do: `調到 3,000 m`, see: `氣壓剩 701 hPa。每升高 1 m 的變化也從 12 縮小到 9 Pa。` }],
    why: [`高處為什麼比較不準`, `氣壓是頭頂上空氣的重量。愈往上空氣愈稀，走同樣的 1 m，少掉的重量就比較少，氣壓變化也小。晶片能分辨的最小氣壓固定，換算成高度就變粗。天氣變化也會改變氣壓，所以起飛前要先把當時的高度設成零。`],
    act: ctl('s-h', '海拔高度', 0, 3000, 10),
    out: res([['r-p', '氣壓'], ['r-dpm', '每升高 1 m 少了']]),
    calc: fx(`p = p<sub>0</sub> (1 − ${T('s-h', 'h')} ÷ 44330)<sup>5.255</sup>`, 'c-p') + fx('Δh ≈ −Δp ÷ (ρ g)', 'c-dh') + res([['r-rho', '空氣密度'], ['r-hres', '分得出的高度']]) + gloss([['p<sub>0</sub>', '海平面的標準氣壓，1013.25 hPa。'], ['ρ', '空氣密度（kg/m³）。']]),
    notes: list(['槳吹的風、飛得快、靠近地面，都會讓讀數跑掉，所以要貼泡棉、外殼的孔也要挑位置。', '晶片同時量溫度，用來修正電阻受熱的變化。']), src: REFS }) },
  { t: '指北的敵人', html: () => step3({
    take: `電線通電就有磁場。大電流的電源線靠近磁力計，飛控就會算錯機頭的方向。`,
    p: `${P('ndl', '指針', '#e03131')}代表磁力計讀到的方向，下面是電池的${P('wire', '電源線')}。藍箭頭是地球磁場，橘箭頭是電線的磁場，兩個相加成紫箭頭，指針就跟著紫箭頭走。`,
    todo: [{ do: `走線改成「只有一條」，電流調到 60 A`, see: `指針偏掉七十幾度，方向完全錯了。` }, { do: `改成「正負並排」`, see: `兩條線的磁場大半抵消，偏差降到 10° 左右。` }, { do: `在 3D 裡把電線往下拖，拉到 20 cm`, see: `偏差剩不到 3°。` }],
    why: [`正負並排為什麼有效`, `兩條線的電流大小相同、方向相反，產生的<a href="#magnet" data-goto="magnet:1">磁場</a>也相反。兩條線靠得愈近，到磁力計的距離愈接近，抵消得愈乾淨。剩下的磁場隨距離平方減弱，單獨一條線只隨距離減弱，所以並排以後再拉遠，效果特別好。`],
    act: ctl('s-I', '電線的電流', 0, 120, 1) + ctl('s-r', '離磁力計多遠', 2, 30, 1) + `<div class="ctl"><label>走線</label>${seg('s-pair', [[0, '只有一條'], [1, '正負並排']], ss.pair)}</div>`,
    out: res([['r-psi', '方向最多偏'], ['r-bw', '電線的磁場']]),
    calc: fx(`B<sub>一條</sub> = μ<sub>0</sub> ${T('s-I', 'I')} ÷ (2π ${T('s-r', 'r')})，B<sub>並排</sub> ≈ μ<sub>0</sub> I d ÷ (2π r²)`, 'c-bw') + fx('ψ = atan(B<sub>線</sub> ÷ H<sub>地</sub>)', 'c-psi') + res([['r-ratio', '和地磁的比例']]) + gloss([['μ<sub>0</sub>', '4π × 10⁻⁷ T·m/A。'], ['d', '正負線相距 5 mm。'], ['H<sub>地</sub>', `地磁的水平部分，臺灣約 ${HEARTH * 1e6} µT（估計值）。`]]),
    notes: list(['藍箭頭是地磁，橘箭頭是電線的磁場，紫箭頭是兩個加起來的結果。', '機身上的鐵螺絲也會影響，不過大小固定，起飛前拿著飛機轉幾圈校正就能扣掉。電流造成的干擾會隨油門變，校正抓不到。']), src: REFS }) },
  { t: '振動與濾波', html: () => step3({
    take: `濾波可以去掉振動，但會讓訊號變慢。先減少振動，濾波才能用得少。`,
    p: `馬達轉動時整塊板子都在抖，${P('imu', 'IMU')}也跟著抖。下面四顆${P('damp', '減振球', '#7a63cf')}把板子和機架隔開。<b>低通濾波</b>去掉所有太快的變化，<b>陷波</b>（notch filter）只在馬達的頻率挖一個洞。`,
    todo: [{ do: `關掉陷波`, see: `圖上馬達頻率的尖峰變高，振動多留下來。` }, { do: `在 3D 裡按減振球，換成沒有`, see: `板子抖得更厲害，尖峰變高。` }, { do: `兩樣都裝回來，截止頻率調到 15 Hz`, see: `振動壓得更低，但訊號慢了 16 ms。調回 80 Hz，只慢 3 ms。` }],
    why: [`慢幾毫秒有什麼關係`, `低通濾波要參考前後一段時間的數值，才能分辨快慢，所以輸出一定比輸入晚。飛控根據過時的角度修正，等動作做出來，機身已經又偏了一些，修正就容易過頭，嚴重時會來回振盪。`],
    act: ctl('s-fc', '低通截止頻率', 10, 200, 1) + `<div class="ctl"><label>陷波</label>${seg('s-notch', [[0, '關'], [1, '開']], ss.notch)}</div>` + `<div class="ctl"><label>減振軟墊</label>${seg('s-damp', [[0, '無'], [1, '有']], ss.damp)}</div>`,
    top: true, out: chart('cv-vib', 170, '振動頻譜') + legend([['#ced4da', '原來的振動'], ['#d9480f', '濾過之後'], ['#2f9e44', '控制用得到的範圍', 1]]) + res([['r-att', '馬達振動剩下'], ['r-lag', '訊號晚了']]),
    calc: fx(`|H| = 1 ÷ √(1 + (f ÷ ${T('s-fc', 'f<sub>c</sub>')})⁴)，φ = atan2(√2 x, 1 − x²)`, 'c-lp') + fx('f<sub>馬達</sub> = n ÷ 60，f<sub>槳葉</sub> = 2 f<sub>馬達</sub>', 'c-fm') + res([['r-fm', '懸停馬達頻率'], ['r-ph', '10 Hz 時的相位延遲']]) + gloss([['f<sub>c</sub>', '截止頻率；PX4 參數 IMU_GYRO_CUTOFF，預設 40 Hz。'], ['x', 'f ÷ f<sub>c</sub>。'], ['φ', '相位延遲（°）。']]),
    notes: list(['馬達轉速一直在變，陷波要跟著移動。電變如果能回報轉速，就能對得很準。', '軟墊只隔得掉快的振動，慢的反而會放大。圖中軟墊共振頻率取 30 Hz（估計值）。', '陷波最深取 −30 dB（估計值）。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0.3, -2.4], d: [0.8, 1.0, 0.5], r: 5.0 },
  { t: [12, 0.35, 0], d: [0.25, 0.9, 1], r: 2.9 },
  { t: [24, 0.45, 0], d: [0.25, 1, 0.9], r: 3.0 },
  { t: [0.4, 0.2, 0], d: [0.5, 1, 0.6], r: 2.5 },
  { t: [0, 0, 0], d: [1, 0.55, 0.35], r: 3.2 },
  { t: [36, 0.2, -0.3], d: [0.15, 0.6, 1], r: 2.45 },
  { t: [-14, 1.4, 0], d: [0.75, 0.55, 1], r: 2.8 },
  { t: [0, -0.15, 0], d: [0.35, 0.42, 1], r: 3.7 },
];
const GROUND = [[0, -0.1, -2.4, 9.5, 12], [12, -1.35, 0, 7.5, 6], [24, -0.32, 0, 9, 9], [0, -0.95, 0, 8.5, 7], [0, -2.0, 0, 8.5, 7], [36, -1.04, 0, 8, 7], [-14, -0.12, 0, 7, 5.5], [0, -0.66, 0, 9.5, 7]];   // 接觸陰影：每步的位置與大小
let tween = null;
function goShot(instant) {
  const s = SHOT[ss.step], f = GROUND[ss.step]; shade.position.set(f[0], f[1], f[2]); shade.scale.set(f[3], f[4], 1); lamp.fit(s.t, s.r * 1.25); const tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['Pixhawk 6C Mini 外殼', [0, 1.75, -4.9]], ['拆開後的電路板（示意）', [-2.4, 0.5, 1.9]], ['STM32H743 處理器', wp(mcu, 0.75, 0.1, -0.55)], ['ICM-42688-P', wp(icm, 0, 0.1, 0)], ['BMI055', wp(bmi, 0, 0.1, 0)], ['MS5611 氣壓計', wp(foam, 0, 0.15, 0)], ['x 前', wp(fc, 2.9, 0.75, 0), 'x'], ['y 右', wp(fc, 0, 0.75, 2.2)], ['z 下', wp(fc, 0, 1.85, 0)]],
  () => [['質量塊', wp(proof, -0.55, 0.45, 0.3)], ['彈簧', wp(springs[0].g, 0.5, 0.1, 0.45)], ['固定電極', wp(axTilt, 0, 0.3, 1.5)], ['重力 g', [12, 1.3, 0.1]], ['比力讀值', wp(axTilt, 0.6, 0.75, 0)]],
  () => [['驅動框（x 振動）', wp(drive, 0, 0.45, -1.1)], ['梳狀電極', wp(gyPlat, 2.05, 0.45, 0.7)], ['感測質量', wp(sense, -0.4, 0.45, 0.3)], ['科氏力', wp(drive, 0, 0.45, 0.6)], ['機體角速度 Ω', [24, 2.3, 0]]],
  () => [['ICM-42688-P', wp(icm, 0, 0.1, 0)], ['BMI055', wp(bmi, 0, 0.1, 0)], [`只靠陀螺儀算出的傾角：${driftDeg.toFixed(1)}°（實際 0°，示意放大 3 倍）`, wp(fc, 0, 0.9, 0)]],
  () => [['滾轉 θ', wp(fc, 0, 0.5, 1.9)]],
  () => [['矽薄膜', [35.5, 0.45, -0.5]], ['真空腔', [36, -0.1, 0.3]], ['壓阻', [36.95, 0.55, -0.15]], ['玻璃底座', [36, -0.6, 0.3]], ['金線', [38.0, 0.5, -0.5]], ['大氣壓力', [36, 1.8, 0.4]]],
  () => [['GPS／磁力計', [-14, PY + 0.45, 0.8]], ['電源線', [-15.6, wireG.position.y + 0.15, 0]], ['地磁（北）', [-12.8, PY + 0.9, 0]], ['合成場', wp(tArrow, 0, 1.2, 0)]],
  () => [['減震球', wp(damp, 2.42, -0.2, 2.0)], ['機架', [2.8, -0.5, 2.2]], ['IMU', wp(icm, 0, 0.1, 0)]],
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
function go(k) { ss.step = Math.max(0, Math.min(STEPS.length - 1, k)); if (ss.step === 4 && ss.bias < 0.1) ss.bias = 0.3;   // 上一步校正成 0，這一步就看不出陀螺儀會偏
  render(); goShot(); enter3(); }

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
  put('r-d60', fmt(ss.bias * 60, 1) + '°', ss.bias * 60 > 10); put('r-d60b', fmt(ss.bias * 60, 1) + '°'); put('r-arw', fmt(arw, 3) + '°'); put('r-atilt', fmt(atilt, 2) + '°'); put('r-spec', '');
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
  memDef = 0.1 + 0.44 * (p - 695) / 318;   // 變形放大：0–3,000 m 看得出薄膜彈回來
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
// ---------- 直接用手操作 3D ----------
const H = { kase: 0, tw: [0, 0], tv: 0, push: 0, pv: 0, hand: false, roll: 0, live: null, cal: 0, bob: 0, bv: 0, spin: 0, was: null };
const G3 = droneGrab({ view: 'sensor', renderer, scene, camera, controls, info, active }), W3 = (o, x = 0, y = 0, z = 0) => () => o.localToWorld(new THREE.Vector3(x, y, z)), AXV = (x, y, z) => () => new THREE.Vector3(x, y, z), glowM = new Map();
const lit = (g, a, c = '#ff922b') => g.traverse(m => { if (!m.isMesh || !m.material.emissive) return; if (!glowM.has(m)) { m.material = m.material.clone(); glowM.set(m, 1); } m.material.emissive.set(c); m.material.emissiveIntensity = a; });
// 5：三根指示桿——灰＝加速度計、紫＝陀螺儀、橘＝合起來（顏色同說明欄）
const bars = [['#adb5bd', 2.35], ['#8e6bd8', 2.6], ['#d9480f', 2.85]].map(([c, x]) => { const g = new THREE.Group(); g.position.set(x, 0.1, 0); g.add(M(at(block(0.09, 0.09, 5.4, 0.03, 0.02), 0, 0, 0), plastic(c, { roughness: 0.5 }))); g.visible = false; fcRoot.add(g); return g; });
const ghost = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.16, 3.9), new THREE.MeshBasicMaterial({ color: '#7f8b99', transparent: true, opacity: 0.22, depthWrite: false })); ghost.position.y = YB - 0.08; ghost.raycast = () => {}; ghost.visible = false; ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry), new THREE.LineBasicMaterial({ color: '#5b6573' }))); fcRoot.add(ghost);
// ---------- 說明欄 v3：零件、即時結果句、打勾 ----------
const PARTS = { imu: () => [icm, bmi], baro: () => [ms, foam], mcu: () => [mcu], proof: () => [proof], spr: () => springs.map(s => s.g), elec: () => [axElec], drv: () => [drvFrame], sen: () => [sense], b0: () => [bars[0]], b1: () => [bars[1]], b2: () => [bars[2]], mem: () => [memb, lip], pz: () => [piezo], arr: () => pArrows, ndl: () => [needle], wire: () => wires, damp: () => [damp.userData.ball] };
const seq = inOrder(info), n1 = v => fmt(v, 1), txt = id => (q(id) || {}).textContent || '';
const GD = guide({ info, find: id => (PARTS[id] || (() => []))(), step: () => ss.step,
  say: [
    () => H.kase > 0.9 ? '外殼蓋好了，箭頭朝前。' : H.tv > 0.25 ? '板子在轉，兩顆 IMU 都量得到。' : '板子靜止，IMU 沒有量到轉動。',
    () => `傾斜 ${fmt(ss.tilt)}°，讀到重力的 <b>${fmt(Math.abs(Math.sin(ss.tilt * D2R)) * 100)}%</b>。`,
    () => Math.abs(ss.rate) < 3 ? '機身沒有轉，感測塊不往側面偏。' : `機身每秒轉 <b>${fmt(Math.abs(ss.rate))}°</b>，感測塊往側面擺。`,
    () => ss.bias < 0.005 ? '偏差是 0，角度停在正確的位置。' : `過了 ${Math.floor((tt - (H.t0 || 0)) % 20)} 秒，算出來歪了 <b>${n1(ss.bias * Math.floor((tt - (H.t0 || 0)) % 20))}°</b>，實際是 0°。`,
    () => H.live ? '現在顯示的是你搖出來的角度。' : `合起來平均差 <b>${txt('r-rfu')}</b>。`,
    () => `高度 ${fmt(ss.h)} m，氣壓是海平面的 <b>${fmt(100 * Math.pow(1 - ss.h / 44330, 5.255))}%</b>。`,
    () => magPsi > 30 ? '方向完全錯了，飛機會往別處飛。' : magPsi > 5 ? '方向偏掉，飛行路線會彎。' : '方向的誤差很小，可以使用。',
    () => `馬達的振動剩下原來的 <b>${fmt(100 * 10 ** (parseFloat(txt('r-att')) / 20), 2)}%</b>，訊號慢了 <b>${txt('r-lag')}</b>。`],
  done: [
    T => seq(T, [() => H.tv > 0.5, () => H.kase > 0.9]),
    T => seq(T, [() => Math.abs(Math.abs(ss.tilt) - 30) <= 2, () => Math.abs(ss.tilt) >= 88, () => { if (H.held && Math.abs(H.push) > 0.05) T.p = 1; return T.p && !H.held; }]),
    T => seq(T, [() => Math.abs(ss.rate) < 3, () => Math.abs(ss.rate) >= 480, () => H.hand && Math.abs(H.w || 0) > 0.6]),
    T => seq(T, [() => ss.bias >= 0.95, () => ss.bias < 0.005]),
    T => seq(T, [() => ss.an >= 9.5, () => ss.alpha >= 0.9985, () => { if (H.live) { T.lo = Math.min(T.lo ?? 0, H.roll); T.hi = Math.max(T.hi ?? 0, H.roll); } return H.live && T.hi - T.lo > 15; }]),
    T => seq(T, [() => Math.abs(ss.h - 1000) <= 60, () => ss.h >= 2950]),
    T => seq(T, [() => !ss.pair && ss.I >= 58, () => !!ss.pair && ss.I >= 58, () => !!ss.pair && ss.r >= 19.5]),
    T => seq(T, [() => !ss.notch, () => !ss.damp, () => ss.damp && ss.notch && ss.fc <= 16])] });
function enter3() { GD.reset(); Object.assign(H, { tw: [0, 0], tv: 0, push: 0, pv: 0, hand: false, roll: 0, live: null, bob: 0, bv: 0, spin: 0, was: null }); G3.enter(ss.step); }
G3.add(0, { kind: 'free', objs: () => [fc], at: W3(fc, 0.6, 0.5, 0), dir: AXV(1, 0, 0), r: 0.9, id: '轉動板子', move(d, s, dx, dy) { H.tw[0] = Math.max(-0.9, Math.min(0.9, H.tw[0] + dy * 0.008)); H.tw[1] = Math.max(-1.2, Math.min(1.2, H.tw[1] + dx * 0.008)); H.tv = Math.min(1, H.tv + (Math.abs(dx) + Math.abs(dy)) * 0.03); } });
G3.add(0, { kind: 'lin', objs: () => [caseG], at: W3(caseG, 0, 1.0, 0), dir: AXV(0, 0, 1), r: 0.9, id: '蓋回去', move(d) { H.kase = Math.max(0, Math.min(1, H.kase + d / 4.9)); }, end() { H.snap = H.kase > 0.55 ? 1 : 0; if (H.snap) G3.ok(caseG); } });
G3.add(1, { kind: 'lin', objs: () => [proof], at: W3(proof, 0, 0.4, 0), dir: () => new THREE.Vector3(1, 0, 0).applyQuaternion(axTilt.quaternion), r: 0.55, id: '推一下再放開', start() { H.held = true; }, move(d) { H.push = Math.max(-0.17, Math.min(0.17, H.push + d)); }, end() { H.held = false; } });
G3.add(1, { kind: 'rot', objs: () => [axTilt], at: W3(AXG, 0, 0.1, 1.9), dir: AXV(0, 0, 1), r: 1.5, id: '傾斜晶片', move(d) { G3.slide('s-tilt', d / D2R); } });
G3.add(2, { kind: 'rot', objs: () => [gyPlat], at: W3(GYG, 0, 0.3, 0), dir: AXV(0, 1, 0), r: 2.2, id: '用手轉', start() { H.hand = true; H.spin = 0; }, move(d) { gyPlat.rotation.y += d; H.spin += d; }, end() { H.hand = false; H.coast = true; } });
G3.add(3, { kind: 'press', objs: () => [icm], at: W3(icm, 0, 0.1, 0), dir: AXV(0, 1, 0), pad: 0.42, id: '按一下校正', start() { G3.set('s-bias', 0); H.t0 = tt; G3.ok(fc); } });
G3.add(3, { kind: 'rot', objs: () => [fc], at: W3(fcRoot, 0, 0.1, 0), arrowAt: W3(fcRoot, 1.4, 0.25, 0), dir: AXV(-1, 0, 0), r: 1.0, id: '拉歪它', move(d) { G3.slide('s-bias', d * 0.35); } });
G3.add(4, { kind: 'rot', objs: () => [fc, ...bars], glow: () => [fc], at: W3(fcRoot, 0, 0.1, 0), arrowAt: W3(fcRoot, 1.4, 0.25, 0), dir: AXV(-1, 0, 0), r: 1.0, id: '自己搖板子', start() { if (!H.live) { H.roll = truth(tt % 20); H.live = { t: 0, gy: H.roll, fu: H.roll, a: H.roll, L: { tr: [], acc: [], gy: [], fu: [] }, last: H.roll, n: 0 }; } }, move(d) { H.roll = Math.max(-60, Math.min(60, H.roll + d / D2R)); } });
G3.add(5, { kind: 'lin', objs: () => pArrows, at: W3(BAG, 0, 1.45, 0), dir: AXV(0, 1, 0), r: 0.7, pad: 0.75, id: '往上飛', move(d) { G3.slide('s-h', d * 1500); } });
G3.add(6, { kind: 'lin', objs: () => wires, at: W3(wireG, 0.9, 0, 0.3), dir: AXV(0, 1, 0), r: 0.55, pad: 0.4, id: '拖電線', move(d) { G3.slide('s-r', -d / 0.06); }, end() { if (magPsi < 2) G3.ok(needle); } });
G3.add(6, { kind: 'press', objs: () => rings, at: W3(wireG, -1.4, 0, 0.6), dir: AXV(0, 1, 0), pad: 0.3, id: '並排／分開', on: () => ss.r < 24, start() { G3.pick('s-pair', ss.pair ? 0 : 1); if (ss.pair && magPsi < 2) G3.ok(needle); } });
G3.add(7, { kind: 'press', objs: () => [damp], at: W3(damp, 2.42, -0.15, 1.72), dir: AXV(0, 1, 0), pad: 0.45, id: '換軟墊', start() { G3.pick('s-damp', ss.damp ? 0 : 1); } });
G3.add(7, { kind: 'lin', objs: () => [fc], at: W3(fc, 0, 0.3, 0), dir: AXV(0, 1, 0), r: 0.6, id: '往上拉再放開', start() { H.held = true; }, move(d) { H.bob = Math.max(-0.12, Math.min(0.5, H.bob + d)); }, end() { H.held = false; H.bv = 0; } });
const spring = (x, v, dt, w, z) => { for (let i = 0; i < 4; i++) { const h = dt / 4; v += (-w * w * x - 2 * z * w * v) * h; x += v * h; } return [x, v]; };
function live(dt) { const L = H.live, w = (H.roll - L.last) / Math.max(dt, 1e-3) + ss.bias, m = 4; L.last = H.roll; L.t += dt; for (let i = 0; i < m; i++) { L.a = H.roll + ss.an * randn(); L.gy += w * dt / m; L.fu = ss.alpha * (L.fu + w * dt / m) + (1 - ss.alpha) * L.a; } if (++L.n % 2) return; const T = L.t; for (const [k, y] of [['tr', H.roll], ['acc', L.a], ['gy', L.gy], ['fu', L.fu]]) { L.L[k].push([T, y]); while (L.L[k][0][0] < T - 10) L.L[k].shift(); }
  const cf = q('cv-fuse'); if (cf && cf.offsetParent) { const x0 = Math.max(0, T - 10); plot(cf, [{ pts: L.L.acc, c: '#ced4da', w: 1 }, { pts: L.L.gy, c: '#8e6bd8', w: 1.6 }, { pts: L.L.tr, c: '#17202b', w: 2.2 }, { pts: L.L.fu, c: '#d9480f', w: 1.8 }], { x0, x1: x0 + 10, y0: -60, y1: 60, fy: v => v + '°', xl: '' }); } }
let driftDeg = 0;
function tick(dt) {
  const k = reduceMotion ? 0.3 : 1; tt += dt * k;
  const st = ss.step, all = !!tween;
  fcRoot.visible = all || [0, 3, 4, 7].includes(st); AXG.visible = all || st === 1; GYG.visible = all || st === 2; BAG.visible = all || st === 5; MGG.visible = all || st === 6;
  damp.visible = st === 7; foam.visible = st !== 3; caseG.visible = st === 0;
  AX.forEach(a => a.visible = st === 0);
  // 姿態：步驟 5 依真實角度滾轉；步驟 8 振動
  // 步驟 4：板子靜止不動，但陀螺儀偏差積分出「假」的傾斜（偏差 × 時間，20 s 重播；放大 3 倍示意）
  driftDeg = st === 3 ? ss.bias * ((tt - (H.t0 || 0)) % 20) : 0;
  if (st === 4 && H.live) live(dt); { const i = Math.min(499, Math.floor((tt % 20) / 0.04)), e = H.live ? [H.live.a, H.live.gy, H.live.fu] : FU ? [FU.acc[i][1], FU.gy[i][1], FU.fu[i][1]] : [0, 0, 0]; bars.forEach((b, j) => { b.visible = st === 4; b.rotation.x = -e[j] * D2R; }); } ghost.visible = st === 3;
  if (st === 0) { if (!G3.dragging) { H.tw[0] *= Math.exp(-dt * 3); H.tw[1] *= Math.exp(-dt * 3); if (H.snap != null) { H.kase += (H.snap - H.kase) * (1 - Math.exp(-dt * 9)); } } H.tv *= Math.exp(-dt * 4); for (const c of [icm, bmi]) lit(c, H.tv * 1.6); const k_ = Math.min(1, H.kase * 1.15), y_ = 2.4 * Math.sin(Math.PI * k_); caseG.position.set(0, y_ * (1 - k_ * 0.2), -4.9 * (1 - H.kase)); fc.rotation.z = -H.tw[0] * (H.kase > 0.5 ? 0 : 1); fc.rotation.y = H.tw[1] * (H.kase > 0.5 ? 0 : 1); } else { fc.rotation.z = fc.rotation.y = 0; }
  fc.rotation.x = st === 4 ? (H.live ? -H.roll * D2R : -truth(tt % 20) * D2R) : st === 3 ? -driftDeg * 3 * D2R : 0;
  if (st === 7 && !H.held) [H.bob, H.bv] = spring(H.bob, H.bv, dt, ss.damp ? 11 : 34, ss.damp ? 0.16 : 0.03); fc.position.y = st === 7 ? H.bob + (ss.damp ? 0.01 : 0.06) * Math.sin(tt * TAU * 9) : 0; if (st === 7) lit(icm, (ss.damp ? 0.1 : 0.9) * Math.abs(Math.sin(tt * TAU * 9)));
  // 加速度計：整組隨俯仰傾斜，質量塊往低處偏（放大示意）
  axTilt.rotation.z = ss.tilt * D2R; if (!H.held) [H.push, H.pv] = spring(H.push, H.pv, dt, 26, 0.07); const dx = Math.max(-0.19, Math.min(0.19, -0.14 * Math.sin(ss.tilt * D2R) + (st === 1 ? H.push : 0)));
  proof.position.x = dx;
  springs[0].g.scale.x = 0.77 + dx; springs[1].g.scale.x = 0.77 - dx;
  { const sn = Math.sin(ss.tilt * D2R); setArrow(fArrow, [sn >= 0 ? 1 : -1, 0, 0], 1.2 * Math.abs(sn)); }
  // 陀螺儀：驅動振動 + 科氏力擺動（放慢到 1 Hz 示意）
  if (st === 2) { if (H.hand) { const w = H.spin / Math.max(dt, 1e-3); H.spin = 0; H.w = (H.w || 0) + (w - (H.w || 0)) * 0.12; G3.set('s-rate', H.w / D2R); } else if (H.coast) { H.w *= Math.exp(-dt * 0.35); G3.set('s-rate', H.w / D2R); if (Math.abs(H.w) < 0.12) { H.coast = false; H.w = 0; G3.set('s-rate', 0); } } }
  const ph = tt * TAU * 1.0, vx = -Math.sin(ph), cor = ss.rate / 500;
  drive.position.x = 0.17 * Math.cos(ph); sense.position.z = -0.2 * cor * vx; setBeams(drive.position.x, sense.position.z);
  setArrow(vArrow, [Math.sign(vx) || 1, 0, 0], 0.9 * Math.abs(vx)); setArrow(cArrow, [0, 0, -Math.sign(cor * vx) || 1], 1.0 * Math.abs(cor * vx));
  if (!H.hand) gyPlat.rotation.y += dt * k * ss.rate * D2R * (H.coast ? 1 : 0.05); omRing.rotation.y = gyPlat.rotation.y; omRing.scale.y = ss.rate < 0 ? -1 : 1;
  // 氣壓計薄膜
  for (const [g, o, z0] of [[memGeo, mem0, 0], [lipGeo, lip0, ZC]]) { const a = g.attributes.position, arr = a.array;
    for (let i = 0; i < arr.length; i += 3) { const x = Math.min(1, Math.abs(o[i])), z = Math.min(1, Math.abs(o[i + 2] + z0) / 0.95), u = 1 - x * x, v = 1 - z * z; arr[i + 1] = o[i + 1] - memDef * u * u * v * v; }   // 四邊夾持的薄板
    a.needsUpdate = true; g.computeVertexNormals(); }
  pArrows.forEach(g => setArrow(g, [0, -1, 0], 0.3 + 0.55 * (memDef - 0.1) / 0.44));
  // 磁力計
  wireG.position.y = PY - (0.25 + ss.r * 0.06); wires[0].position.z = ss.pair ? -0.19 : -0.6; wires[1].position.z = ss.pair ? 0.19 : 0.6;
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
  controls.update(); G3.tick(dt); GD.tick(dt); renderer.render(scene, camera); drawLabels(LABELS[ss.step]());
});
