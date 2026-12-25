// 原理圖鑑｜無人機 6 分電板與電源模組
// 同一塊板子（Holybro PM06 V2 · 35 × 35 mm，比例 1 單位 = 10 mm），換步驟只移動鏡頭、開關圖層：
//   電池線 → 分流電阻 → 中央正極銅面 → 四角 ESC 焊盤；負極走外圈銅環回到電池。
//   板上另有電壓分壓器、電流放大器、5 V 降壓轉換器（BEC）與接往飛控的 6-pin 線。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1410';
import * as PG from './part-geo.js?v=1410';
import { droneKit, plastic } from './drone-kit.js?v=1410';
import { pcb, addPcb, PACK, PCB } from './pcb-geo.js?v=1410';
import { BC, place, flat, block, ecap, inductor, solder, lead, xt60, jstHeader, jstPlug, silk, pour } from './board-kit.js?v=1410';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1410';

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

// ---------- 渲染器與材質（攝影棚光、描邊、投影在 drone-kit.js） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 20;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const FLOOR = -0.62, { M, outlineMat, lamp } = droneKit(renderer, scene, { c: [0, 0, 0.3], r: 4.4, y: FLOOR, w: 8.6, d: 8.8, opacity: 0.45 });
const COL = { mask: '#1f2a36', cuP: '#d98a4e', cuN: '#9a7458', cur: '#ffd43b' };
const { merge, at, poly, rect, circle } = PG;

// ---------- 板子（四層、2 oz 銅；防焊漆底下的銅面用顏色標出：正極亮、負極暗） ----------
const board = new THREE.Group(); scene.add(board);
const B = 3.5, Y = 0.02, HOLES = [[-1.525, -1.525], [1.525, -1.525], [-1.525, 1.525], [1.525, 1.525]];
const DG = [[1, 1], [-1, 1], [1, -1], [-1, -1]], d1 = v => v / Math.SQRT2;
const padPos = DG.map(([sx, sz]) => { const dx = d1(sx), dz = d1(sz), px = -dz, pz = dx, r = 1.32, o = 0.18;
  return { dir: [dx, dz], P: [dx * r + px * o, dz * r + pz * o], N: [dx * r - px * o, dz * r - pz * o], sx, sz }; });
const BP = [-0.3, 1.5], BN = [0.3, 1.5], RM = 1.52;
const matP = plastic(COL.cuP, { roughness: 0.42, metalness: 0.25 }), matN = plastic(COL.cuN, { roughness: 0.42, metalness: 0.25 });
{ const qc = (x, z, k = 7, r = 0) => ['c', x, -z, 0, k, r], qr = (x, z, k = 6, r = 0) => ['r', x, -z, 0, k, r], H = Math.PI / 2;
  const b = addPcb(board, pcb({ w: B, h: B, t: 0.16, r: 0.24, holes: HOLES.map(([x, z]) => [x, -z, 0.125]), tw: 0.022,
    parts: [qc(-1.0, -0.47, 8), qc(-1.0, 0.44, 8), qc(-1.0, 0.56, 8), qr(-1.2, -0.27, 5, H), qr(-0.83, -0.27, 4, H), ['soic', 0.27, -1.03, 6, 3.4, H], qc(0.27, 0.86, 5), qr(0.09, 1.2, 4), qr(0.44, 1.2, 4), qr(0.62, 0.95, 7, H), qr(0.62, 1.17, 7, H), qr(1.02, 0.5, 5), qr(1.02, 0.6, 5), qc(1.02, -0.5, 5), qc(1.02, -0.6, 5), qr(0.95, -0.72, 5)],
    traces: [[[0.4, -1.05], [0.52, -1.05], [0.52, -1.06], [0.62, -1.06]], [[0.62, -0.83], [0.8, -0.72], [0.86, -0.3], [0.9, -0.2]], [[0.36, -0.95], [0.5, -0.86], [0.8, -0.56], [0.92, -0.5]], [[-1.0, 0.25], [-1.2, 0.18], [-1.29, 0.05], [-1.29, -0.3], [-1.1, -0.44]]] }), M, { mask: COL.mask, trace: '#41505f' });
  b.rotation.x = -Math.PI / 2; b.position.y = Y; }
// 正極：中央銅面＋往四個正極焊墊的舌片；負極：外圈銅環（底邊在 B+ 處斷開）
const strip = (a, c, w) => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L * w / 2, nz = dx / L * w / 2; return pour([[a[0] + nx, a[1] + nz], [a[0] - nx, a[1] - nz], [c[0] - nx, c[1] - nz], [c[0] + nx, c[1] + nz]], Y + 0.001, 0); };
board.add(M(merge(pour([[-0.6, -0.75], [0.6, -0.75], [0.75, -0.6], [0.75, 0.6], [0.6, 0.75], [-0.14, 0.75], [-0.14, 0.84], [-0.46, 0.84], [-0.46, 0.75], [-0.6, 0.75], [-0.75, 0.6], [-0.75, -0.6]], Y + 0.001, 0.05), padPos.map(p => strip([p.sx * 0.6, p.sz * 0.6], p.P, 0.27)), pour([[-0.47, 1.16], [-0.13, 1.16], [-0.13, 1.66], [-0.47, 1.66]], Y + 0.001, 0.03)), matP, false));
const ringG = PG.slab(poly([[-0.04, 1.66], [1.66, 1.66, 0.18], [1.66, -1.66, 0.18], [-1.66, -1.66, 0.18], [-1.66, 1.66, 0.18], [-0.56, 1.66], [-0.56, 1.38], [-0.98, 1.38], [-1.38, 0.98], [-1.38, -0.98], [-0.98, -1.38], [0.98, -1.38], [1.38, -0.98], [1.38, 0.98], [0.98, 1.38], [-0.04, 1.38]].map(([x, z, r]) => r ? [x, -z, -r] : [x, -z]), 0.05), 0, 0.0016, { b: 0 }).rotateX(-Math.PI / 2).translate(0, Y + 0.001, 0);
board.add(M(merge(ringG, padPos.map(p => strip(p.N, [p.N[0] + p.dir[0] * 0.4, p.N[1] + p.dir[1] * 0.4], 0.27))), matN, false));
// 導通孔：把電流帶到底層的銅
{ const v = PG.slab(circle(0.026, 0, 0, 12), 0, 0.001, { b: 0, holes: [circle(0.013, 0, 0, 10)] }).rotateX(-Math.PI / 2), L = []; for (let a = -3; a <= 3; a++) for (const z of [-0.58, -0.46, 0.46, 0.58]) L.push([a * 0.14, z]);
  for (let a = -6; a <= 6; a++) L.push([a * 0.14, -1.52], [-1.52, a * 0.14], [1.52, a * 0.14]); board.add(M(merge(L.map(([x, z]) => at(v, x, Y + 0.0028, z))), BC.gold, false)); }
// 焊墊（沉金）
const padG = (x, z, w, d, a = 0) => flat(rect(w, d, 0.04), 0, 0.006, { b: 0 }).rotateY(a).translate(x, Y + 0.002, z);
board.add(M(merge(padPos.flatMap(p => ['P', 'N'].map(k => padG(...p[k], 0.29, 0.4, Math.atan2(p.dir[0], p.dir[1])))), padG(...BP, 0.38, 0.32), padG(...BN, 0.38, 0.32)), BC.gold, false));
silk(board, 3.4, 3.4, Y + 0.0045, g => { g.txt('B+', -0.73, 1.52, 0.15); g.txt('B−', 0.7, 1.52, 0.15); g.txt('35 × 35', 0, 0, 0.13); g.txt('4 層 · 2 oz', 0, 0.2, 0.09); g.txt('5 V 3 A', -0.64, 0.05, 0.085, -Math.PI / 2); g.txt('U1', 0.27, 0.73, 0.075); g.txt('R1', 0.78, 0.95, 0.075); g.txt('R2', 0.78, 1.17, 0.075); g.txt('FC', 1.12, -0.42, 0.08); g.lineWidth = 0.014; g.strokeRect(-1.26, -0.56, 0.5, 1.2);
  padPos.forEach(p => { const [dx, dz] = p.dir, q = (v, o) => [v[0] - dx * o, v[1] - dz * o]; g.txt('+', ...q(p.P, 0.29), 0.12); g.txt('−', ...q(p.N, 0.29), 0.12); }); for (const x of [-0.3, 0.3]) { g.beginPath(); g.arc(x, -1.05, 0.24, 0, TAU); g.stroke(); } g.txt('+', 0, -1.05, 0.11); }, 420);
// 分流電阻：合金片，兩端鍍錫銅腳，中段微微拱起
place(board, M, { tin: merge([-1, 1].map(k => at(block(0.32, 0.075, 0.12, 0.014, 0.01), 0, 0.04, k * 0.175))), alloy: at(block(0.3, 0.06, 0.25, 0.012, 0.012), 0, 0.066, 0) }, { pos: [BP[0], Y, 1.0], map: { alloy: '#8f8672' } });
{ const s = silk(board, 0.28, 0.2, Y + 0.0975, g => { g.fillStyle = '#2b2a26'; g.txt('R0005', 0, 0, 0.075); }, 700); s.position.x = BP[0]; s.position.z = 1.0; }
// Kelvin 走線：從分流電阻兩端各拉一條細線到放大器
board.add(M(merge([[[-0.18, 0.86], [0.04, 0.86], [0.12, 0.97], [0.2, 0.97]], [[-0.18, 1.14], [0.04, 1.14], [0.12, 1.07], [0.2, 1.07]]].flatMap(L => L.slice(1).map((q, i) => strip(L[i], q, 0.024)))), BC.gold, false));
// 降壓轉換器：IC、電感（輸入輸出電容在上面的零件表裡）
place(board, M, inductor(0.46, 0.24), { pos: [-1.0, Y, 0.11] });
{ const Q = PACK.qfn(0.2, 6, 1), put = g => g.rotateX(-Math.PI / 2).translate(-1.0, Y, -0.27); board.add(M(put(Q.body), plastic(PCB.body)), M(put(Q.tin), BC.tin, false), M(put(Q.silk), plastic('#c9d0d7'), false)); }
// 上緣兩顆貼片電解電容（吸收電變的開關突波）
for (const x of [-0.3, 0.3]) place(board, M, { ...Object.fromEntries(Object.entries(ecap(0.18, 0.4)).map(([k, g]) => [k, PG.alongY(g).translate(0, 0.05, 0)])), body: flat(poly([[-0.2, -0.2], [0.13, -0.2], [0.2, -0.13], [0.2, 0.13], [0.13, 0.2], [-0.2, 0.2]], 0.02), 0, 0.055, { b: 0.01 }), tin: merge([-1, 1].map(k => at(block(0.1, 0.02, 0.07, 0.004, 0.003), k * 0.22, 0.012, 0))) }, { pos: [x, Y, -1.05], map: { sleeve: '#c5ccd4', stripe: '#2b2f36', body: '#23272d' } });
// 尼龍柱與螺絲
{ const so = PG.alongY(PG.turned([[0.06, FLOOR + 0.02], [0.17, FLOOR + 0.02], [0.17, Y - 0.17], [0.06, Y - 0.17]], 0.015, { n: 6, fold: 0.2 })), sc = PG.alongY(PG.capScrew(0.17)), ws = PG.alongY(PG.tube(0.1, 0.27, 0, 0.03, 0.006));
  board.add(M(merge(HOLES.map(([x, z]) => at(so, x, 0, z))), plastic('#2a2e34')), M(merge(HOLES.map(([x, z]) => at(sc, x, Y + 0.03, z))), '#8d96a3'), M(merge(HOLES.map(([x, z]) => at(ws, x, Y + 0.002, z))), '#c3cad3', false)); }
// 六芯小接頭與線（往飛控）
place(board, M, jstHeader(6, 0.088), { pos: [0.95, Y, 0] }); place(board, M, jstPlug(6, 0.088), { pos: [1.07, Y, 0] });
place(board, M, jstPlug(6, 0.088), { pos: [3.45, Y - 0.35, 0.25], rotY: Math.PI });
{ const by = {}; for (let k = 0; k < 6; k++) { const o = (k - 2.5) * 0.088, y = Y + 0.132; (by[['#e03131', '#2b2f36', '#e9ecef', '#e9ecef', '#e9ecef', '#2b2f36'][k]] ||= []).push(PG.tubeAlong([[1.44, y, o], [1.62, y, o * 0.95], [2.05, y - 0.02, o * 0.75 + 0.05], [2.6, y - 0.28, o * 0.75 + 0.16], [2.92, y - 0.35, o * 0.95 + 0.25], [3.08, y - 0.35, o + 0.25]], 0.034, 34, 9)); }
  for (const [c, g] of Object.entries(by)) board.add(M(merge(g), plastic(c), true)); }
// 電線：電池線接到 XT60，四組電變線接到真的電變
const skins = {}, wire = (pts, col, r, o) => { const w = lead(pts, r, o); (skins[col] ||= []).push(w.skin); (skins[BC.copper] ||= []).push(w.copper); return w.curve; };
const W_BP = wire([[BP[0], Y + 0.1, BP[1] - 0.06], [BP[0], Y + 0.14, 1.72], [BP[0] - 0.02, Y - 0.05, 2.25], [BP[0] - 0.005, -0.27, 2.75]], BC.red, 0.125, { a: 0.24 });
const W_BN = wire([[BN[0], Y + 0.1, BN[1] - 0.06], [BN[0], Y + 0.14, 1.72], [BN[0] + 0.02, Y - 0.05, 2.25], [BN[0] + 0.005, -0.27, 2.75]], BC.black, 0.125, { a: 0.24 });
place(board, M, Object.fromEntries(Object.entries(xt60(0.084)).map(([k, g]) => [k, g.rotateX(Math.PI / 2)])), { pos: [0, -0.27, 2.62], rotY: -Math.PI / 2 });
const ER = 3.05, EY = -0.38;                                            // 電變離板中心的距離、板面高度
const W_E = padPos.map(p => ['P', 'N'].map((k, i) => { const [x, z] = p[k], [dx, dz] = p.dir, s = (i ? -1 : 1) * 0.27, e = [dx * (ER - 0.93) - dz * s, dz * (ER - 0.93) + dx * s], e2 = [dx * (ER - 1.25) - dz * s * 0.95, dz * (ER - 1.25) + dx * s * 0.95];
  return wire([[x - dx * 0.06, Y + 0.07, z - dz * 0.06], [x + dx * 0.22, Y + 0.1, z + dz * 0.22], [(x + e2[0]) / 2 + dx * 0.1, (Y + EY) / 2 + 0.12, (z + e2[1]) / 2 + dz * 0.1], [e2[0], EY + 0.1, e2[1]], [e[0], EY + 0.06, e[1]]], i ? BC.black : BC.red, 0.08, { a: 0.17, b: 0.17 }); }));
board.add(M(merge([BP, BN].map(([x, z]) => at(solder(0.17, 0.17, 0.15), x, Y + 0.004, z - 0.03)), padPos.flatMap(p => ['P', 'N'].map(k => at(solder(0.13, 0.12, 0.15), p[k][0], Y + 0.004, p[k][1])))), BC.solder, false));
for (const [c, g] of Object.entries(skins)) board.add(M(merge(g), c === BC.copper ? c : plastic(c), c !== BC.copper));
// 電變：板子、六顆 MOSFET、處理器、三個馬達焊墊（細節在電變頁）
const escBoxes = []; { const e = new THREE.Group(), fr = [], F = 5.6; for (const y of [-0.27, 0.27]) for (const x of [0.02, 0.38, 0.74]) fr.push(['fet', x, y, 0, F, y > 0 ? 0 : Math.PI]);
  const b = addPcb(e, pcb({ w: 2.3, h: 1.16, t: 0.09, r: 0.08, tw: 0.02, parts: [...fr, ['qfn', -0.48, 0.2, 0.26], ['qfn', -0.48, -0.2, 0.26], ['c', -0.25, 0.42, 0, 5, Math.PI / 2], ['c', -0.25, -0.42, 0, 5, Math.PI / 2], ['r', -0.24, 0.05, 0, 4.4], ['r', -0.24, -0.05, 0, 4.4], ['c', -0.7, 0.0, 0, 5], ['c', 0.2, 0, 0, 5], ['c', 0.56, 0, 0, 5]], traces: [[[-0.34, 0.24], [-0.2, 0.24]], [[-0.34, -0.24], [-0.2, -0.24]], [[-0.48, 0.06], [-0.48, -0.06]]] }), M); b.rotation.x = -Math.PI / 2;
  e.add(M(merge([-0.27, 0.27].map(z => flat(rect(0.3, 0.3, 0.04, -0.93, z), 0.001, 0.007, { b: 0 })), [-0.36, 0, 0.36].map(z => flat(rect(0.2, 0.25, 0.04, 1.02, z), 0.001, 0.007, { b: 0 }))), BC.gold, false), M(merge([-0.27, 0.27].map(z => at(solder(0.13, 0.11), -0.93, 0.004, z))), BC.solder, false), M(flat(rect(2.2, 1.06, 0.06), -0.15, -0.09, { b: 0.01 }), plastic(BC.foam), false));
  silk(e, 2.3, 1.16, 0.008, g => { g.txt('+', -0.72, 0.44, 0.14); g.txt('−', -0.72, -0.44, 0.14); }, 260);
  padPos.forEach(p => { const m = e.clone(); m.position.set(p.dir[0] * ER, EY, p.dir[1] * ER); m.rotation.y = -Math.atan2(p.dir[1], p.dir[0]); board.add(m); escBoxes.push(m); }); }

// ---------- 電流粒子 ----------
// 每顆電變一條迴路：電池+ → 分流 → 中央 → 正極焊墊 → 電變 → 負極焊墊 → 外環 → 電池−（電線段沿線身上緣走）
const LOOPS = padPos.map((p, k) => { const [dx, dz] = p.dir, up = (c, u, r) => { const v = c.getPointAt(u); return [v.x, v.z, v.y + r + 0.02]; };
  const C = (x, z) => [x * RM * 0.97, z * RM * 0.97];                 // 左下角因 B+ 缺口不通，左側迴路繞上緣
  const ret = p.sx > 0 ? (p.sz > 0 ? [C(1, 1)] : [C(1, -1), C(1, 1)]) : (p.sz > 0 ? [C(-1, 1), C(-1, -1), C(1, -1), C(1, 1)] : [C(-1, -1), C(1, -1), C(1, 1)]); ret.push([BN[0] + 0.25, RM]);
  const y = Y + 0.05, U = [0.95, 0.75, 0.5, 0.25, 0.08], V = [0.1, 0.35, 0.6, 0.85, 0.98], [wp, wn] = W_E[k], pts = [...U.map(u => up(W_BP, u, 0.125)), [BP[0], 1.0, Y + 0.13], [BP[0], 0.74], [0, 0.3], [p.sx * 0.55, p.sz * 0.55], ...V.map(u => up(wp, u, 0.08)), [dx * (ER - 0.5), dz * (ER - 0.5), EY + 0.12], ...V.slice().reverse().map(u => up(wn, u, 0.08)), [p.N[0] + dx * 0.32, p.N[1] + dz * 0.32], ...ret, ...U.slice().reverse().map(u => up(W_BN, u, 0.125))];
  return new THREE.CatmullRomCurve3(pts.map(([x, z, h]) => new THREE.Vector3(x, h ?? y, z)), false, 'catmullrom', 0.04); });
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
const REFS = refs(['PX4 User Guide, “Holybro Micro Power Module (PM06)” 與 “Battery Estimation Tuning.”', 'IPC-2221B, <i>Generic Standard on Printed Board Design</i>（導體載流與溫升）。', 'R. W. Erickson, D. Maksimović, <i>Fundamentals of Power Electronics</i>, 3rd ed., Springer, 2020, Ch. 2.', 'Texas Instruments, “Current Sensing Techniques Using Different Amplifiers,” SBOA285.']);
const STEPS = [
  { t: '一條電源分四路', html: () => step({
    p: ['電池只有一對電源線，電變卻有四顆。這塊板子負責分配：中間一大片銅接正極，外圈一環接負極，四顆電變分別焊上去，叫<b>分電板</b>（power distribution board）。',
      '它順便做三件小事。右下角量電壓和電流，左邊那顆黑色電感旁邊把電壓降到 5 V，再用一條細排線一起送給飛控。黃色粒子是電流，粒子多就代表電流大。'],
    out: res([['r-ih', '懸停時總電流'], ['r-if', '滿油門總電流']]),
    calc: fx('I<sub>電池</sub> = 四顆電變的電流 + 5 V 供電用掉的', 'c-sum') + res([['r-iesc', '每顆電變'], ['r-pin', '懸停輸入功率']]),
    notes: list(['電流讀的是無人機頁目前的設定。同樣的電流流過內阻會讓電壓下降，見<a class="lk" href="#battery" data-goto="battery:5">電池</a>。', `這塊板子照 PM06 V2 畫，額定 ${PMS.Imax} A。滿油門會短暫超過，所以平常飛行不要一直推到底。`, '用四合一電變的機器，這些功能常常直接做在電變板上，就不必另外裝分電板。']), src: REFS }) },
  { t: '銅箔要多厚', heat: true, html: () => step({
    p: ['電路板上的銅箔只有一張紙的幾分之一厚。電流小的時候看不出問題，電流一大，銅箔本身的電阻就會發熱，顏色由銅色變紅，太燙時焊錫會軟掉。',
      '先把電流拉高，再試試怎麼救。加厚銅箔、放寬銅面，或是多疊幾層一起走，電阻都會變小。大電流的板子常常三種一起用，空間不夠時還會在表面再焊一條銅線。'],
    act: ctl('p-I', '電流', 0, 150, 1) + `<div class="ctl"><label>銅箔厚度</label>${seg('p-oz', [[1, '35 µm'], [2, '70 µm'], [3, '105 µm'], [4, '140 µm']], ps.oz)}</div>` + `<div class="ctl"><label>幾層一起走</label>${seg('p-lay', [[1, '1'], [2, '2'], [4, '4']], ps.lay)}</div>` + ctl('p-w', '銅面寬度', 5, 35, 1),
    out: res([['r-dt', '溫度上升（估計值）'], ['r-pcu', '發熱']]),
    calc: fx(`R = ρ · L ÷ (${T('p-w', 'w')} · t · ${T('p-lay', 'n')})，P = ${T('p-I', 'I')}² · R`, 'c-cu') + fx('ΔT = [ I<sub>層</sub> ÷ (k · A<sup>0.725</sup>) ]<sup>1/0.44</sup>', 'c-dt') + res([['r-rcu', '銅箔電阻'], ['r-j', '電流密度']]) + gloss([['ρ', `銅的電阻率，${RHO} Ω·m。`], ['L', '電流走的長度，取 20 mm。'], ['t', '銅厚。35 µm 在業界叫 1 oz。'], ['n', '並聯的層數。'], ['k', 'IPC-2221 外層係數 0.048（A 以 mil² 計）。']]),
    notes: list(['溫升用 IPC-2221 的經驗式，實驗只做到 35 A，超過的部分是往外推，只適合拿來比較。', '這塊板子真正的銅厚沒有公開，滑桿是示意。', '電線和接頭也有電阻：12 AWG 矽膠線每公尺約 5.2 mΩ，XT60 約 0.5 mΩ（估計值）。']), src: REFS }) },
  { t: '量電壓', html: () => step({
    p: ['飛控的量測腳位最多只能吃 3.3 V，電池卻有 25 V，直接接上去會燒掉。板子上用兩顆電阻接成一串，從中間拉線出來，電壓就照比例縮小，叫<b>分壓器</b>（voltage divider）。',
      '這塊板子縮成十八分之一左右。飛控量到以後再乘回去，就知道電池的電壓。電阻多少有一點誤差，第一次使用要拿電表量一次，把比例填進設定裡。'],
    act: ctl('p-Vc', '每片電芯的電壓', 3.0, 4.2, 0.01),
    out: chart('cv-div', 150, '分壓器電路') + res([['r-vbat', '電池電壓'], ['r-vadc', '飛控腳位看到的']]),
    calc: fx('V<sub>腳位</sub> = V<sub>電池</sub> · R2 ÷ (R1 + R2)', 'c-vadc') + fx('N = V<sub>腳位</sub> ÷ 3.3 · 2<sup>b</sup>，V<sub>電池</sub> = N · 3.3 ÷ 2<sup>b</sup> · V_DIV', 'c-code') + res([['r-code', '讀到的數字 N'], ['r-lsb', '最小分得出'], ['r-vmax', '最高量得到'], ['r-idiv', '電阻自己耗電']]) + gloss([['R1／R2', `示意值 ${DIV.R1} kΩ、${DIV.R2} kΩ。`], ['V_DIV', `縮小的倍數，${PMS.VDIV}；PX4 參數 BAT1_V_DIV。`], ['b', `把電壓變成數字的位元數，這裡用 ${ADC.bits} 位元示意。`]]),
    notes: list(['把電壓變成數字的電路叫類比數位轉換器（ADC）。', '電阻大比較省電，太大又會讓讀值偏低，實際會在腳位旁再加一顆小電容。']), src: REFS }) },
  { t: '量電流', html: () => step({
    p: [`正極的路上串了一小片合金，電阻只有 ${SH.R * 1000} mΩ，叫<b>分流電阻</b>（shunt）。電流流過去，兩端會出現很小的電壓差，量這個差就能算出電流。`,
      '差值只有幾十毫伏，所以旁邊有一顆放大器先放大再送給飛控。把電流拉過 120 A 看看，橘線到頂就不動了，飛控以後讀到的都是 120 A。分流電阻自己也會發熱，電流大時很明顯。'],
    act: ctl('p-Is', '電流', 0, 150, 1),
    out: chart('cv-shp', 150, '放大器輸出與發熱') + legend([['#d9480f', '送給飛控的電壓'], ['#3b8fd6', '分流電阻發熱'], ['#9aa6b4', '上限 3.3 V', 1]]),
    calc: fx(`V<sub>送出</sub> = ${T('p-Is', 'I')} · R<sub>s</sub> · G，I = V<sub>送出</sub> · A_PER_V`, 'c-vs') + fx('P = I² · R<sub>s</sub>', 'c-psh') + res([['r-imeas', '飛控讀到'], ['r-vsh', '電阻兩端'], ['r-vo', '放大後'], ['r-psh', '發熱'], ['r-isat', '最高量得到']]) + gloss([['R<sub>s</sub>', `分流電阻，${SH.R * 1000} mΩ（估計值）。`], ['G', `放大倍率，${SH.G}（估計值）。`], ['A_PER_V', `每 1 V 代表幾安培，${PMS.APV}；PX4 參數 BAT1_A_PER_V。`]]) + chart('cv-sh', 140, '分流電阻電路'),
    notes: list(['放大器只接在合金兩端，不把焊點算進去，這種接法叫四線式（Kelvin）。', '另一種做法是用霍爾感測器量電線周圍的磁場，不必串電阻，但容易受溫度影響。']), src: REFS }) },
  { t: '降到 5 V', html: () => step({
    p: ['飛控和接收機要 5 V，電池卻有二十幾伏。最省事的辦法是把多出來的電壓直接燒成熱，可是輸出 1.5 A 就要燒掉二十幾瓦，小零件受不了。',
      '板子上用的是<b>降壓轉換器</b>（buck converter）。開關每秒切五十萬次，一下接通、一下斷開，再用電感和電容把起伏抹平，剩下就是穩定的 5 V，發熱只有幾十分之一。'],
    act: ctl('p-Ib', '5 V 輸出電流', 0.1, 3, 0.05),
    out: chart('cv-buck', 170, '開關電壓與電感電流') + legend([['#9aa6b4', '開關的電壓'], ['#d9480f', '電感的電流'], ['#2f9e44', '平均 5.2 V', 1]]),
    calc: fx('D = V<sub>出</sub> ÷ V<sub>入</sub>，ΔI = (V<sub>入</sub> − V<sub>出</sub>) · D ÷ (L · f)', 'c-d') + fx(`P<sub>直接燒掉</sub> = (V<sub>入</sub> − V<sub>出</sub>) · ${T('p-Ib', 'I')}；P<sub>降壓</sub> = P<sub>出</sub> · (1 ÷ η − 1)`, 'c-lin') + res([['r-plin', '直接燒掉的做法發熱'], ['r-pbuck', '降壓轉換器發熱'], ['r-duty', '開著的比例'], ['r-rip', '電流起伏'], ['r-pout', '輸出功率'], ['r-iin', '從電池拿的電流'], ['r-vin', '輸入電壓']]) + gloss([['L', `電感，${BUCK.L * 1e6} µH（估計值）。`], ['f', `每秒開關次數，${BUCK.f / 1000} kHz（估計值）。`], ['η', `效率，取 ${BUCK.eta}（估計值）。`]]),
    notes: list(['調整開著的比例來改變平均電壓，跟<a class="lk" href="#esc" data-goto="esc:2">電變的佔空比</a>是同一招。', '直接燒掉多餘電壓的零件叫線性穩壓器，輸出很乾淨，小電流時還是常用。', `這塊板子的 5 V 最多給 ${PMS.Ibec} A。飛手把這一路供電叫 BEC。`]), src: REFS }) },
  { t: '還剩多少電', html: () => step({
    p: ['飛控有兩種辦法猜剩餘電量。一種像記帳，把流出去的電流一直累加，用掉多少很清楚，但是它不知道起飛前電池有沒有充飽。另一種看電壓，電壓低就當作快沒電。',
      '看電壓的那條橘線會亂跳。每次爬升電流變大，電壓往下沉，它就以為電突然少了。把內阻補償拉到 6 mΩ 左右，沉下去的部分補回來，兩條線就靠近了。飛控會把兩種結果合在一起用。'],
    act: ctl('p-R', '內阻補償（每片）', 0, 0.02, 0.001) + ctl('p-Ve', '幾伏當作沒電（每片）', 2.7, 3.6, 0.05),
    out: chart('cv-soc', 180, '兩種電量估計') + legend([['#2f9e44', '記帳（實際）'], ['#d9480f', '看電壓'], ['#ced4da', '電流']]),
    calc: fx('SOC = 1 − ∫ I dt ÷ Q', 'c-cc') + fx(`SOC<sub>V</sub> = (V<sub>片</sub> − ${T('p-Ve', 'V<sub>空</sub>')}) ÷ (V<sub>滿</sub> − V<sub>空</sub>)，V<sub>片</sub> = V<sub>量到</sub> ÷ S + I · ${T('p-R', 'R')}`, 'c-comp') + res([['r-err', '看電壓最多差'], ['r-flight', '飛到剩 20%'], ['r-rtrue', '實際內阻（每片）']]) + gloss([['SOC', '剩餘電量（state of charge，%）。'], ['Q', `容量，${PB.mah / 1000} Ah；PX4 參數 BAT1_CAPACITY。`], ['V<sub>空</sub>／V<sub>滿</sub>', 'PX4 參數 BAT1_V_EMPTY、BAT1_V_CHARGED。'], ['R', 'PX4 參數 BAT1_R_INTERNAL，以每片計算；−1 代表飛行中自動估。']]),
    notes: list(['圖中每 2 分鐘爬升 20 秒，爬升時電流是懸停的 1.8 倍。', '記帳的正式名稱是庫侖計數（coulomb counting）。量電流有一點誤差，飛久了會慢慢累積。', '電壓和電量的關係不是直線，就算補償正確，中段還是會估得偏高。', '電池老了容量會變小，設定裡的容量也要跟著改。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0.1, -0.1, 0.55], d: [0.2, 1, 0.8], r: 4.2 },
  { t: [0, 0, 0.15], d: [0.25, 1, 0.62], r: 2.65 },
  { t: [0.35, 0.1, 1.0], d: [0.2, 1, 0.75], r: 1.3 },
  { t: [-0.02, 0.1, 1.05], d: [0.15, 1, 0.78], r: 1.2 },
  { t: [-0.95, 0.1, -0.1], d: [-0.35, 1, 0.75], r: 1.3 },
  { t: [1.9, -0.05, 0.1], d: [0.15, 1, 0.9], r: 2.1 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ps.step]; lamp.fit(s.t, s.r * 1.2); const tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };   // 以實際時間計，慢格也準時結束
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['電池 XT60', [0.5, -0.1, 3.5]], ['分流電阻', [BP[0] - 0.35, 0.15, 1.0]], ['正極銅面', [0, 0.05, -0.3]], ['負極銅環', [-RM, 0.05, -0.2]], ['往四顆電變', [escBoxes[2].position.x + 0.5, 0, escBoxes[2].position.z + 0.9]], ['降壓轉換器', [-1.05, 0.35, -0.2]], ['往飛控', [3.4, 0.1, 0.2]]],
  () => [['正極銅面', [0, 0.05, -0.3]], ['負極銅環', [RM, 0.05, 0.75]], ['分流電阻', [BP[0] - 0.4, 0.15, 1.0]], ['電容（吸收突波）', [0, 0.5, -1.35]]],
  () => [['R1', [0.8, 0.12, 0.92]], ['R2', [0.8, 0.12, 1.2]], ['B−（外環）', [BN[0] + 0.45, 0.05, 1.5]]],
  () => [['分流電阻 R<sub>s</sub>', [BP[0] - 0.4, 0.15, 0.95]], ['電流放大器', [0.32, 0.12, 0.84]], ['Kelvin 走線', [0.0, 0.05, 1.25]], ['B+', [BP[0] - 0.35, 0.05, 1.5]]],
  () => [['降壓 IC', [-0.78, 0.08, -0.27]], ['電感 L', [-0.68, 0.2, 0.14]], ['輸入電容', [-0.8, 0.08, -0.5]], ['輸出電容', [-0.75, 0.08, 0.5]]],
  () => [['六芯小接頭：電壓、電流、5 V', [1.2, 0.35, -0.35]], ['往飛控', [3.4, -0.05, 0.6]]],
];

// ---------- 說明欄 ----------
function render() {
  const k = ps.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { update, id: 'pm', here: '分電板', steps: STEPS.map(s => s.t), k, go, prev: ['battery', '電池', { step: 7 }], next: ['sensor', '感測器'] });
  bind([['p-I', 'I'], ['p-w', 'w'], ['p-Vc', 'Vc'], ['p-Is', 'Is'], ['p-Ib', 'Ib'], ['p-R', 'Rint'], ['p-Ve', 'Ve']], ps, update);
  segBind('p-oz', ps, 'oz', update); segBind('p-lay', ps, 'lay', update);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) {
  ps.step = Math.max(0, Math.min(STEPS.length - 1, k));
  const { Ih } = packI(); if (Ih && (ps.step === 1 || ps.step === 3)) { ps.I = ps.Is = Math.round(Ih); }
  render(); goShot();
}

// 目前流經板子的電流（動畫用）
const animI = () => ps.step === 1 ? ps.I : ps.step === 3 ? ps.Is : (packI().Ih || 25);
let heat = 0;
function update() {
  const PI = packI(), { Ih, If } = PI, S = PB.cells, Vn = S * 3.7, Q = PB.mah / 1000, Vt = PI.Vt || Vn, Ibec = Ih ? PI.Itot - Ih : 0, Itot = Ih ? PI.Itot : null;
  // 1 架構
  put('r-ih', Ih ? fmt(Itot, 1) + ' A' : '開啟無人機頁後帶入'); put('r-iesc', Ih ? fmt(Ih / 4, 2) + ' A' : '—'); put('r-pin', Ih ? fmt(Vt * Itot) + ' W' : '—');
  put('r-if', If ? `${fmt(If)} A` : '—', If > PMS.Imax);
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
