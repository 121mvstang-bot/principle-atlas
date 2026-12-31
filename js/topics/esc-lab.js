// 原理圖鑑｜無人機 4 電子調速器原理
// 同一組 3D 模型（單顆電變＋馬達，第 7 步切換為四合一電變＋飛控堆疊）。換步驟只移動鏡頭、開關圖層：
// 電流路徑粒子、三相橋電路卡、訊號線上的 DShot 位元、MOSFET 溫度。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as EM from './motor-em.js?v=1500';
import * as PG from './part-geo.js?v=1500';
import * as MG from './motor-geo.js?v=1500';
import { droneKit, plastic, lamMat } from './drone-kit.js?v=1500';
import { pcb, addPcb, PACK, PCB } from './pcb-geo.js?v=1500';
import { BC, place, flat, ecap, solder, lead, xt60, jstHeader, jstPlug, silk, pour } from './board-kit.js?v=1500';
import { escHand } from './esc-hand.js?v=1500';
import { limitZoom } from './zoom-limit.js?v=1500';
import { pt as P } from './explain.js?v=1500';
import { step3, guide, refs, list, legend, chart, dress } from './p2-step.js?v=1500';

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

// ---------- 渲染器與材質（攝影棚光、描邊、投影在 drone-kit.js） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 60);
camera.position.set(1.6, 1.6, 2.6);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 8;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const FLOOR = -0.24, { M, outlineMat, lamp, shade } = droneKit(renderer, scene, { c: [0.3, 0, 0], r: 1.6, y: FLOOR, w: 4.4, d: 1.7, opacity: 0.5 });
const COL = { fet: '#262b32', mcu: '#22272e', I: '#ffd43b', steel: '#c3cad3' };
const PH = EM.PH_COL;   // A 橘、B 綠、C 紫（與馬達頁相同）
const { merge, at, poly, rect, circle } = PG;

// ---------- 單顆電變（板長沿 x；電池端在 −x、馬達端在 +x），綁在碳纖機臂上 ----------
const single = new THREE.Group(); scene.add(single);
const YT = 0.02, FX = [0.06, 0.26, 0.46], ZH = -0.145, ZL = 0.145, ZW = [-0.17, 0, 0.17];   // 板面高度；MOSFET：三相 × 上臂／下臂；三相出線
const K = 3.05;                                                           // 晶片尺寸倍率
// 板子：防焊漆、銅面、焊墊、被動元件
const cer = (x, z, r = 0) => ['c', x, -z, 0, 3, r], rs = (x, z, r = 0) => ['r', x, -z, 0, 2.6, r];
const bd = pcb({ w: 1.2, h: 0.6, t: 0.04, r: 0.03, tw: 0.012,
  pads: [], traces: [[[-0.17, -0.09], [-0.1, -0.09], [-0.06, -0.05]], [[-0.17, -0.12], [-0.08, -0.12]], [[-0.17, -0.15], [-0.08, -0.15]], [[-0.24, -0.04], [-0.24, 0.04]], [[-0.28, -0.04], [-0.28, 0.04]], [[-0.2, -0.04], [-0.2, 0.04]], [[-0.31, -0.12], [-0.38, -0.12], [-0.42, -0.2], [-0.47, -0.24]], [[-0.31, 0.12], [-0.4, 0.12]], [[-0.17, 0.12], [-0.1, 0.12], [-0.05, 0.1]], [[-0.17, 0.09], [-0.1, 0.09]]],
  parts: [cer(-0.36, -0.22), cer(-0.31, -0.22), cer(-0.05, -0.23, Math.PI / 2), cer(-0.05, -0.18, Math.PI / 2), rs(-0.13, -0.04), rs(-0.13, 0), rs(-0.13, 0.04), rs(-0.3, 0), cer(-0.36, 0.04), cer(-0.36, 0.0), rs(-0.35, 0.2), rs(-0.3, 0.22), ['xtal', -0.25, -0.235, 0, 2], cer(-0.05, 0.24, Math.PI / 2), cer(-0.05, 0.19, Math.PI / 2), ['soic', -0.4, 0.105, 6, 1.9, Math.PI / 2],
    rs(0.16, 0), rs(0.36, 0), rs(-0.05, 0.0, Math.PI / 2)] });
const bdG = addPcb(single, bd, M); bdG.rotation.x = -Math.PI / 2; bdG.position.y = YT;
{ const cu = plastic('#2f7d62', { roughness: 0.4 }), y = YT + 0.0004;   // 銅面：+V 一片、0 V 一片、三相各一片
  single.add(M(merge(pour([[-0.58, -0.28], [0.58, -0.28], [0.58, -0.215], [-0.09, -0.215], [-0.09, -0.27], [-0.44, -0.27], [-0.44, -0.02], [-0.58, -0.02]], y), pour([[-0.58, 0.01], [-0.44, 0.01], [-0.44, 0.27], [-0.09, 0.27], [-0.09, 0.215], [0.58, 0.215], [0.58, 0.285], [-0.58, 0.285]], y), FX.map((x, p) => pour([[x - 0.075, -0.07], [x + 0.075, -0.07], [x + 0.075, 0.07], [x - 0.075, 0.07]], y))), cu, false));
  const pad = (w, d, x, z) => flat(rect(w, d, 0.014, x, -z), y, y + 0.004, { b: 0 });
  single.add(M(merge(pad(0.13, 0.13, -0.515, -0.12), pad(0.13, 0.13, -0.515, 0.07), pad(0.07, 0.035, -0.55, 0.19), pad(0.07, 0.035, -0.55, 0.24), ZW.map(z => pad(0.1, 0.12, 0.545, z))), BC.gold, false)); }
silk(single, 1.2, 0.6, YT + 0.0032, g => { g.txt('+', -0.425, -0.12, 0.09); g.txt('−', -0.425, 0.05, 0.09); 'ABC'.split('').forEach((c, i) => g.txt(c, 0.575, ZW[i] + (i ? (i > 1 ? -0.085 : -0.08) : 0.085), 0.045)); g.txt('SIG', -0.475, 0.19, 0.032); g.txt('GND', -0.475, 0.24, 0.032); g.strokeRect(-0.325, 0.035, 0.17, 0.17); g.strokeRect(-0.325, -0.205, 0.17, 0.17); });
// 六顆功率 MOSFET：每顆自己的材質，通電時變橘、發燙時變紅
const fets = [];                                                         // [相][0 上臂, 1 下臂]
const fetTin = [], fetDot = [];
for (let p = 0; p < 3; p++) { fets.push([]); for (const [k, z] of [[0, ZH], [1, ZL]]) { const F = PACK.fet(K), put = g => g.rotateX(-Math.PI / 2).rotateY(k ? Math.PI : 0).translate(FX[p], YT, z), mat = plastic(COL.fet, { roughness: 0.55 }); const f = M(put(F.body), mat); single.add(f); fetTin.push(put(F.tin)); fetDot.push(put(F.silk)); fets[p].push({ mesh: f, mat }); } }
single.add(M(merge(fetTin), BC.tin, false), M(merge(fetDot), plastic('#c9d0d7'), false));
// 處理器與閘極驅動晶片
const mcuMat = plastic(COL.mcu, { roughness: 0.55 }), chip = (x, z, w, mat) => { const Q = PACK.qfn(w, 8, 1), put = g => g.rotateX(-Math.PI / 2).translate(x, YT, z), m = M(put(Q.body), mat); single.add(m, M(put(Q.tin), BC.tin, false), M(put(Q.silk), plastic('#c9d0d7'), false)); m.geometry.computeBoundingBox(); return m; };
const mcu = chip(-0.24, 0.12, 0.13, mcuMat), drv = chip(-0.24, -0.12, 0.13, plastic('#2a3038', { roughness: 0.5 }));
// 電源輸入的低阻抗電容：躺在板子旁邊，兩支腳彎進焊墊
const FP = {};   // 說明欄要指給人看的零件
{ const g = FP.cap = place(single, M, ecap(0.115, 0.4), { pos: [-0.62, 0.075, -0.44], rotY: Math.PI });
  single.add(M(merge(G2([[-0.6, 0.1, -0.47], [-0.53, 0.1, -0.46], [-0.5, 0.09, -0.36], [-0.5, YT + 0.03, -0.14]]), G2([[-0.6, 0.05, -0.41], [-0.56, 0.05, -0.4], [-0.555, 0.11, -0.3], [-0.55, 0.13, -0.1], [-0.545, 0.1, 0.02], [-0.54, YT + 0.03, 0.06]])), BC.tin, false)); }
function G2(pts) { return PG.tubeAlong(pts, 0.0095, 26, 8); }
// 焊點
single.add(M(merge([[-0.505, -0.12, 0.06], [-0.505, 0.07, 0.06], ...ZW.map(z => [0.55, z, 0.05])].map(([x, z, r]) => at(solder(r, 0.05, r * 0.95), x, YT, z)), [0.19, 0.24].map(z => at(solder(0.026, 0.022, 0.017), -0.545, YT, z))), BC.solder, false));
// 電線：電源線接到 XT60，訊號線接到小插頭
const wires = (pts, r, c, o) => { const w = lead(pts, r, o), m = M(w.skin, plastic(c)); m.userData.curve = w.curve; if (w.copper) m.add(M(w.copper, BC.copper, false)); single.add(m); return m; };
FP.red = wires([[-0.5, 0.045, -0.12], [-0.62, 0.05, -0.12], [-0.95, 0.02, -0.12], [-1.3, 0.0, -0.13]], 0.042, BC.red, { a: 0.07 });
FP.blk = wires([[-0.5, 0.045, 0.07], [-0.62, 0.05, 0.07], [-0.95, 0.02, 0.04], [-1.3, 0.0, 0.03]], 0.042, BC.black, { a: 0.07 });
place(single, M, Object.fromEntries(Object.entries(xt60(0.0222)).map(([k, g]) => [k, g.rotateX(Math.PI / 2)])), { pos: [-1.38, 0, -0.05], rotY: Math.PI });
// 電池那一頭的插頭：第 1 步可以拔開（黃色插頭往左抽）
const plug = new THREE.Group(); single.add(plug); place(plug, M, Object.fromEntries(Object.entries(xt60(0.0222)).map(([k, g]) => [k, g.rotateX(Math.PI / 2)])), { pos: [-1.62, 0, -0.05] });
for (const [z, c] of [[-0.09, BC.red], [-0.01, BC.black]]) { const w = lead([[-1.7, 0, z], [-1.85, 0, z], [-2.1, -0.03, z * 1.6], [-2.5, -0.06, z * 2]], 0.042, { a: 0.02 }); plug.add(M(w.skin, plastic(c))); }
const wSig = wires([[-0.545, 0.03, 0.19], [-0.66, 0.05, 0.2], [-0.95, 0.05, 0.34], [-1.32, 0.0, 0.42]], 0.014, BC.white, { a: 0.03 });
wires([[-0.545, 0.03, 0.24], [-0.66, 0.045, 0.25], [-0.95, 0.04, 0.38], [-1.32, 0.0, 0.46]], 0.014, BC.black, { a: 0.03 });
place(single, M, jstPlug(2, 0.04), { pos: [-1.46, -0.06, 0.44] });
// 碳纖機臂、泡棉膠、束帶
const ARM = [-0.075, -0.205], MOT = new THREE.Vector3(1.7, ARM[0] + 0.12, 0);
{ const s = poly([[-0.78, -0.3, -0.05], [0.95, -0.3, -0.2], [1.36, -0.36, -0.2], [1.7, -0.4, -0.3], [2.06, -0.3, -0.25], [2.1, 0, -0.2], [2.06, 0.3, -0.25], [1.7, 0.4, -0.3], [1.36, 0.36, -0.2], [0.95, 0.3, -0.2], [-0.78, 0.3, -0.05]], 0.05), bolts = [0, 1, 2, 3].map(k => [1.7 + Math.cos(Math.PI / 4 + k * TAU / 4) * 0.17, Math.sin(Math.PI / 4 + k * TAU / 4) * 0.17]);
  single.add(M(flat(s, ARM[1], ARM[0], { b: 0.012, seg: 2, holes: [circle(0.07, 1.7, 0, 28), rect(0.34, 0.2, 0.08, 1.12, 0), ...bolts.map(([x, z]) => circle(0.016, x, z, 14))] }), plastic(BC.carbon, { roughness: 0.42 })));
  single.add(M(flat(rect(1.08, 0.5, 0.03), ARM[0], -0.021, { b: 0.004 }), plastic(BC.foam, { roughness: 0.95 }), false));
  single.add(M(merge(bolts.map(([x, z]) => at(PG.alongY(PG.flipX(MG.small(q => PG.capScrew(0.03 * q)))), x, ARM[1], -z))), BC.tin, false)); }
// 馬達：外殼與磁鐵剖掉朝鏡頭的一半，看得到繞好線的定子；線圈顏色＝接的那一相
const OR = MG.outrunner(0.335, 0.15), CUTZ = new THREE.Plane(new THREE.Vector3(-0.18, 0, -1).normalize(), MOT.x * 0.18 / Math.hypot(0.18, 1));
const motor = new THREE.Group(); motor.position.copy(MOT); single.add(motor);
motor.add(M(OR.core, lamMat('#aeb8c4', 0.15 / 14)));
const coilMats = EM.windTeeth(12, 7).map(w => { const mat = M(OR.coil, PH[w.x], false); mat.rotation.y = w.phi; motor.add(mat); return { mesh: mat, m: mat.material, x: w.x, base: PH[w.x] }; });
{ const b = M(OR.base, '#7d8794'); b.position.y = -0.12; motor.add(b); for (const y of [0.05, -0.11]) for (const [k, c] of [['steel', '#cfd6de'], ['cage', '#c59a35']]) { const q = M(OR.bearing[k], c, false); q.position.y = y; motor.add(q); } }
const bellG = new THREE.Group(); motor.add(bellG);
for (const s of [0, 1]) bellG.add(M(merge(Array.from({ length: 7 }, (_, k) => OR.magnet.clone().rotateY((k * 2 + s) * Math.PI / 7))), s ? EM.N_COL : EM.S_COL, true, { planes: [CUTZ] }));
bellG.add(M(OR.bell, '#4d5763', true, { planes: [CUTZ] }));
for (const [g, c, y] of [[OR.shaft, '#a7b0ba', 0.02], [OR.nut, '#8d96a3', 0.16]]) { const q = M(g, c, false); q.position.y = y; bellG.add(q); }
bellG.add(M(at(flat(rect(0.1, 0.03, 0.01, 0.105, 0), 0.187, 0.193, { b: 0 }), 0, 0, 0), plastic('#f6c445'), false));   // 螺帽旁的漆點：看得出在轉
// 三條馬達線：從焊點到線圈
const motorWires = ZW.map((z, p) => { const w = wires([[0.55, 0.045, z], [0.68, 0.05, z], [0.95, -0.02, z * 0.85], [1.25, -0.035, z * 0.6], [1.5, 0.0, z * 0.45]], 0.032, PH[p], { a: 0.06 }); return w; });

// 對調 A、C 兩條之後的樣子（第 6 步）
const swapW = (p, q, lift) => { const z = ZW[p], y = ZW[q], w = wires([[0.55, 0.045, z], [0.68, 0.05, z], [0.98, -0.01 + lift, z * 0.5 + y * 0.35], [1.28, -0.02 + lift * 0.4, y * 0.62], [1.5, 0.0, y * 0.45]], 0.032, PH[p], { a: 0.06 }); w.visible = false; return w; }, swapA = swapW(0, 2, 0.09), swapC = swapW(2, 0, -0.02);

// ---------- 四合一電變＋飛控堆疊（第 7 步） ----------
const stack = new THREE.Group(), fc = new THREE.Group(); stack.visible = false; scene.add(stack); stack.add(fc); let ribbon = null;   // fc：飛控那一層，可以掀起來
const fets4 = [], K4 = 1.55, HOL = [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]];
{ const quad = f => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([sx, sz]) => f(sx, sz));
  const b4 = FP.b4 = addPcb(stack, pcb({ w: 0.82, h: 0.82, t: 0.036, r: 0.06, holes: HOL.map(([x, z]) => [x, -z, 0.034]), tw: 0.006, parts: [['qfn', 0, 0, 0.11], ...quad((sx, sz) => [['qfn', sx * 0.1, -sz * 0.1, 0.055], ['c', sx * 0.2, -sz * 0.06, 0, 1.6], ['c', sx * 0.17, -sz * 0.06, 0, 1.6], ['r', sx * 0.24, -sz * 0.06, 0, 1.5], ['c', sx * 0.05, -sz * 0.14, 0, 1.6, Math.PI / 2]])], traces: quad((sx, sz) => [[[sx * 0.06, -sz * 0.03], [sx * 0.08, -sz * 0.07]], [[sx * 0.13, -sz * 0.12], [sx * 0.15, -sz * 0.14]]]) }), M, { mask: PCB.maskDark, trace: '#39424d' }); b4.rotation.x = -Math.PI / 2; b4.position.y = 0.02;
  const tin = []; quad((sx, sz) => { for (let i = 0; i < 6; i++) { const F = PACK.fet(K4), put = g => g.rotateX(-Math.PI / 2).rotateY(sz > 0 ? Math.PI : 0).translate(sx * (0.11 + (i % 3) * 0.083 - (i > 2 ? 0 : 0.012)), 0.02, sz * (0.19 + Math.floor(i / 3) * 0.105)), mat = plastic(COL.fet, { roughness: 0.55 }); if (i === 5) continue; const fm = M(put(F.body), mat, false); stack.add(fm); tin.push(put(F.tin)); fets4.push({ mat, i, mesh: fm }); } return []; });
  stack.add(M(merge(tin), BC.tin, false));
  stack.add(M(merge(quad((sx, sz) => [0, 1, 2].map(p => flat(rect(0.05, 0.05, 0.008, sx * 0.38, -sz * (0.06 + p * 0.075)), 0.0204, 0.024, { b: 0 }))), [-0.09, 0.09].map(x => flat(rect(0.1, 0.07, 0.01, x, -0.37), 0.0204, 0.024, { b: 0 }))), BC.gold, false));
  silk(stack, 0.82, 0.82, 0.0226, g => { g.txt('+', -0.17, 0.37, 0.055); g.txt('−', 0.17, 0.37, 0.055); quad((sx, sz) => { g.txt('M' + (sx > 0 ? (sz < 0 ? 1 : 4) : (sz < 0 ? 3 : 2)), sx * 0.3, sz * 0.05, 0.035); return []; }); }, 900);
  // 銅柱、橡膠墊、螺絲
  const so = PG.alongY(PG.turned([[0.02, 0.05], [0.05, 0.05], [0.05, 0.12], [0.04, 0.13], [0.04, 0.24], [0.05, 0.25], [0.05, 0.31], [0.02, 0.31]], 0.006, { n: 6, fold: 0.2 })), gum = PG.alongY(PG.turned([[0.022, -0.045], [0.056, -0.045], [0.056, -0.018], [0.036, -0.012], [0.036, 0.014], [0.056, 0.02], [0.056, 0.05], [0.022, 0.05]], 0.008, { n: 24 })), sc = MG.small(q => PG.alongY(PG.capScrew(0.04 * q)));
  stack.add(M(merge(HOL.map(([x, z]) => at(so, x, 0, z))), '#c9a24a'), M(merge(HOL.map(([x, z]) => at(gum, x, 0, z))), plastic('#d9632b'), true), M(merge(HOL.map(([x, z]) => at(sc, x, 0.358, z))), '#8d96a3', false));
  // 飛控
  const YF = 0.345, f = addPcb(fc, pcb({ w: 0.8, h: 0.8, t: 0.034, r: 0.06, holes: HOL.map(([x, z]) => [x, -z, 0.034]), tw: 0.006, parts: [['qfn', 0, 0.02, 0.2], ['qfn', 0.2, 0.05, 0.07], ['qfn', -0.21, 0.08, 0.08], ['soic', 0.18, -0.17, 8, 1.9], ['soic', -0.18, -0.18, 8, 1.7, Math.PI / 2], ['xtal', 0.14, 0.14, 0, 1.6], ...[-0.06, -0.02, 0.02, 0.06].flatMap(x => [['c', x, -0.14, 0, 1.6, Math.PI / 2], ['r', x, 0.18, 0, 1.5, Math.PI / 2]]), ['c', -0.13, 0.02, 0, 1.6], ['c', -0.13, -0.02, 0, 1.6]], traces: [[[0.11, 0.04], [0.16, 0.04]], [[0.11, 0], [0.15, -0.05], [0.18, -0.09]], [[-0.11, 0.06], [-0.16, 0.08]], [[-0.04, -0.09], [-0.04, -0.13]], [[0.04, 0.13], [0.04, 0.17]]], pads: [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12].flatMap(v => [[0.375, v], [-0.375, v]]) }), M); f.rotation.x = -Math.PI / 2; f.position.y = YF;
  place(fc, M, { tin: at(PG.slab(PG.rect(0.2, 0.075, 0.034, 0, 0.037), 0, 0.16, { b: 0.004, holes: [PG.rect(0.176, 0.05, 0.024, 0, 0.037)] }), 0, 0, -0.41) }, { pos: [0, YF, 0] });   // USB 座
  // 排線：四合一 ↔ 飛控
  for (const y of [0.02, YF]) { const g = y === YF ? fc : stack; place(g, M, jstHeader(8, 0.026), { pos: [-0.33, y, 0], rotY: Math.PI }); place(g, M, jstPlug(8, 0.026), { pos: [-0.36, y, 0], rotY: Math.PI }); }
  const rm = [M(new THREE.BufferGeometry(), plastic(BC.black), false), M(new THREE.BufferGeometry(), plastic(BC.red), false)]; stack.add(...rm);
  ribbon = u => { const rib = []; for (let i = 0; i < 8; i++) { const z = (i - 3.5) * 0.026; rib.push(PG.tubeAlong([[-0.47, 0.06, z], [-0.55, 0.065, z], [-0.6, 0.14, z], [-0.6, 0.29 + u, z], [-0.55, 0.38 + u, z], [-0.47, 0.385 + u, z]], 0.0105, 26, 7)); } rm.forEach((m, k) => { m.geometry.dispose(); m.geometry = k ? rib[7] : merge(rib.slice(0, 7)); }); }; ribbon(0);
  // 電源線、XT60、電容
  const pw = (x, c) => { const w = lead([[x, 0.045, 0.37], [x, 0.05, 0.46], [x * 0.9, 0.02, 0.62], [x * 0.5, 0.0, 0.82]], 0.036, { a: 0.06 }), sk = M(w.skin, plastic(c)); (FP.pw ||= []).push(sk); stack.add(sk, M(w.copper, BC.copper, false)); }; pw(-0.09, BC.red); pw(0.09, BC.black);
  stack.add(M(merge([-0.09, 0.09].map(x => at(solder(0.05, 0.045), x, 0.02, 0.37))), BC.solder, false)); place(stack, M, Object.fromEntries(Object.entries(xt60(0.0132)).map(([k, g]) => [k, g.rotateX(Math.PI / 2)])), { pos: [0, 0, 0.9], rotY: -Math.PI / 2 });
  place(stack, M, ecap(0.09, 0.34), { pos: [0.3, 0.02, 0.52], rotY: -Math.PI / 2 }); stack.add(M(merge(PG.tubeAlong([[0.33, 0.04, 0.53], [0.32, 0.05, 0.47], [0.2, 0.05, 0.42], [0.11, 0.045, 0.385]], 0.008, 20, 7), PG.tubeAlong([[0.27, 0.0, 0.53], [0.26, 0.03, 0.49], [0.1, 0.1, 0.45], [-0.07, 0.045, 0.385]], 0.008, 20, 7)), BC.tin, false)); }

// ---------- 圖層：電流路徑粒子 ----------
const H = 0.1;                                      // 粒子高度（元件上方）
const NPRT = 36, prtGeo = new THREE.SphereGeometry(0.014, 10, 8), prtMat = new THREE.MeshBasicMaterial({ color: COL.I });
const prts = Array.from({ length: NPRT }, (_, i) => { const m = new THREE.Mesh(prtGeo, prtMat); m.userData.s = i / NPRT; m.visible = false; single.add(m); return m; });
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
const bitMat = new THREE.MeshBasicMaterial({ color: '#d9480f' }), bits = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), bitMat.clone()); m.visible = false; single.add(m); return m; });

// ---------- 圖層：電路卡（三相橋＋馬達繞組），立在板子後方 ----------
const cardCv = document.createElement('canvas'); cardCv.width = 1600; cardCv.height = 900;
const cardTex = new THREE.CanvasTexture(cardCv); cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.anisotropy = 4;
const card = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
card.position.set(0.95, 0.6, -0.72); card.rotation.x = -0.32; card.scale.setScalar(0.86); card.renderOrder = 3; scene.add(card);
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
  for (let p = 0; p < 3; p++) { const x = xs[p], hi = on[p] === 1 || st.sc === p, lo = on[p] === -1 || (st.free && st.hp === p) || st.sc === p;
    wire([[x, yT], [x, yT + 40]], hi ? hot : ink, 2.5); sw(x, yT + 74, hi, 'Q' + (p + 1) + 'H'); wire([[x, yT + 108], [x, yB - 108]], ink, 2.5);
    sw(x, yB - 74, lo, 'Q' + (p + 1) + 'L'); wire([[x, yB - 40], [x, yB]], lo ? hot : ink, 2.5);
    const live = (hi || lo) && (st.flow || st.free) && st.sc == null; wire([[x, yM], [600, yM - 60 + p * 60]], live ? PH[p] : off, live ? 4 : 2.5);
    g.fillStyle = PH[p]; g.beginPath(); g.arc(x, yM, 6, 0, TAU); g.fill(); g.fillStyle = PH[p]; g.font = '700 18px "IBM Plex Mono", monospace'; g.fillText(EM.PH[p], x - 26, yM - 10); }
  // 馬達三相 Y 接
  const cx = 700, cy = yM; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 78, 0, TAU); g.stroke();
  for (let p = 0; p < 3; p++) { const y0 = yM - 60 + p * 60, a = -Math.PI / 2 + p * TAU / 3 + Math.PI / 3, ex = cx + Math.cos(a) * 50, ey = cy + Math.sin(a) * 50, act = (on[p] !== 0) && (st.flow || st.free) && st.sc == null;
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
const btns = a => `<div class="ctl-row">${a.map(([id, t]) => `<button type="button" class="tool-btn" id="${id}">${t}</button>`).join('')}</div>`;
const STEPS = [
  { t: '電池與馬達之間', flow: true, html: () => { const o = ops(); return step3({
    take: '電池只給直流電，無刷馬達需要三條線輪流通電。電子調速器負責轉換，也決定馬達轉多快。',
    p: `<b>電子調速器</b>（electronic speed controller, ESC）簡稱電變。左邊的${P('bat', '紅黑粗線', '#d6322a')}接電池，${P('sig', '白色細線', '#9aa6b4')}接飛控，接收油門指令。中間六顆${P('fets', 'MOSFET', '#d9480f')}是電子開關，把電輪流送進${P('out', '三條馬達線', PH[1])}。${P('mcu', '處理器', '#5b6573')}決定什麼時候換哪一條。`,
    todo: [{ do: '把左邊的電池插頭拔開', see: '電流消失，馬達停下來。' }, { do: '把插頭插回去', see: '開關重新輪流打開（亮橘色），馬達又開始轉。' }],
    act: btns([['e-plug', '拔掉／插回電池']]),
    out: res([['r-ih', '懸停電流（每顆）'], ['r-if', '滿油門電流（每顆）']]),
    why: ['為什麼不能把電池直接接到馬達', `無刷馬達的線圈固定不動，要靠外面切換電流，磁場才會轉。電池的電壓方向不變，直接接上去，磁場就停在同一個位置，外殼被吸住，線圈卻一直通過大電流，很快就燒毀。電變每秒切換幾千次，磁場才能一直走在磁鐵前面。磁場怎麼帶動外殼，見${`<a href="#motor" data-goto="motor:5">六步換相</a>`}。`],
    calc: res([['r-v', '電池電壓', '標稱；懸停時的端電壓'], ['r-a', '額定電流', `可以一直用；峰值 ${PE.peak} A 只能撐 ${PE.peakS} 秒`]]) + list(['電流 = 馬達扭矩 ÷ K<sub>t</sub> + 空載電流，扭矩由無人機頁目前的槳與轉速算出。']),
    notes: list(['板子上有六顆功率開關、推動開關的驅動晶片、一顆小處理器，還有輸入端的電容。', '有些電變會把轉速、電壓、電流和溫度傳回飛控。無人機頁用的 BLHeli_S 原版韌體不會回傳。']) + PIC([['esc-single', '實物：單顆電變'], ['esc-4in1', '實物：四合一電變'], ['esc-4', '整條動力鏈']]), src: ESC_REFS }); } },
  { t: '六個電子開關', card: true, flow: true, html: () => { const o = ops(); return step3({
    take: '六顆開關分成三組，每組管一條馬達線。每次只開一顆上面的和另一組一顆下面的。',
    p: `${P('hi', '後排三顆', '#d9480f')}接電池正極，${P('lo', '前排三顆', '#5b6573')}接負極，這種電子開關叫 <b>MOSFET</b>。電流從正極經過一顆上面的開關進入${P('motor', '馬達', '#4d5763')}，再從另一組下面的開關回到電池。黃色小點和右後方的電路圖顯示電流走的路。`,
    todo: [{ do: '按「下一段」', see: '停在一種接法，只有兩顆開關亮橘色，第三條線空著。' }, { do: '再按五次，走完六段', see: '六種組合輪完一次，磁場剛好轉一圈。' }, { do: '按「Q1H、Q1L 同時開」', see: '電流不經過馬達，電池直接短路，開關燒紅冒煙。' }],
    act: `<div class="ctl-row"><button type="button" class="tool-btn" id="e-pause" aria-pressed="${es.paused}">${es.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="e-next">下一段</button><button type="button" class="tool-btn" id="e-short">Q1H、Q1L 同時開</button></div>`,
    out: `<table class="steps six" id="t-six"><tr><th>段</th><th>上面開</th><th>下面開</th><th>電流</th></tr>${ROWS.map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>Q${r.p + 1}H</td><td>Q${r.n + 1}L</td><td>${EM.PH[r.p]} → ${EM.PH[r.n]}</td></tr>`).join('')}</table>`,
    why: ['為什麼同一組不能同時打開', '同一組的上下兩顆直接串在電池的正負極之間。兩顆都打開，電路上只剩幾毫歐姆的電阻，電流會衝到幾百安培。開關從打開到完全關閉需要一點時間，所以每次切換，處理器會先讓兩顆都關閉一小段時間，叫死區（dead time），再打開另一顆。'],
    calc: fx('V<sub>線</sub> = V<sub>dc</sub>（通電的兩條線之間）', 'c-vl') + gloss([['V<sub>dc</sub>', '電池送到電變的電壓（V）。'], ['QxH／QxL', '第 x 條線上面／下面的 MOSFET。']]),
    notes: list(['六種組合輪完一次，磁場剛好轉一圈。這種做法叫六步換相。', '每次切換中間會故意空一小段兩顆都關的時間，叫死區（dead time），約幾十到幾百奈秒，用來避免短路。', '黃色粒子是電流的路，和右邊的電路圖同步。']), src: ESC_REFS }); } },
  { t: '佔空比', card: true, flow: true, html: () => { const o = ops(); return step3({
    take: '電變用快速開關來調整電壓。開著的時間占一半，馬達得到的平均電壓就是一半。',
    p: `上排的${P('hi', '開關', '#d9480f')}每秒開關兩萬多次，開著的時間比例叫<b>佔空比</b>（duty cycle）。圖上的橘線是電壓，只有 0 和電池電壓兩種。藍線是電流，因為${P('coil', '線圈', PH[0])}會阻止電流突然改變，所以只有小幅起伏。動畫放慢了很多。`,
    todo: [{ do: '佔空比加到 80%', see: '平均電壓從 10.9 增加到 17.5 V，馬達轉得更快。' }, { do: '切換頻率改成 96 kHz', see: '脈波變密，電流起伏從 4.9 降到 1.2 A。' }, { do: '佔空比降到 0%', see: '開關一直關著，馬達停住。' }],
    act: ctl('e-duty', '佔空比', 0, 100, 1) + seg('e-fsw', [[24, '24 kHz'], [48, '48 kHz'], [96, '96 kHz']], es.fsw),
    out: res([['r-vavg', '平均電壓'], ['r-rip', '電流起伏']]) + chart('cv-pwm', 150, '電壓與電流波形') + legend([['#d9480f', '電壓'], ['#3b8fd6', '電流']]),
    why: ['為什麼不用電阻降壓', '串一個電阻也能降低電壓，可是多出來的能量全部變成熱。開關完全打開時，電阻只有幾毫歐姆；完全關閉時，沒有電流通過。兩種狀態都幾乎不發熱，所以快速切換的效率很高。線圈把一段一段的電壓磨成平滑的電流，馬達不會感覺到停頓。'],
    calc: fx(`V<sub>平均</sub> = ${T('e-duty', 'D', '調整佔空比')} · V<sub>dc</sub>`, 'c-vavg') + fx(`ΔI = V<sub>dc</sub> · D(1 − D) / (L · ${T('e-fsw', 'f<sub>sw</sub>', '切換頻率')})`, 'c-ripple') + res([['r-tsw', '開關一次的時間'], ['r-ton', '其中開著']]) + gloss([['D', '佔空比。'], ['f<sub>sw</sub>', '切換頻率（Hz）。'], ['L', `馬達線圈的電感，${EST.L * 1e6} µH（估計值）。`]]),
    notes: list(['關掉的瞬間，電流會改走同一條線下面那顆開關繞回來，叫續流。', 'BLHeli_S 原版韌體固定 24 kHz，要 48 或 96 kHz 得換韌體。', '動畫放慢了很多。']), src: ESC_REFS }); } },
  { t: '換相的時機', flow: true, html: () => { const o = ops(); return step3({
    take: '電變從空著的那條線判斷轉子的位置，再決定什麼時候換下一段。猜錯了，馬達就會停住。',
    p: `${P('motor', '磁鐵', EM.N_COL)}掃過${P('coil', '線圈', PH[0])}時，空著的那條${P('out', '馬達線', PH[1])}會<a href="#magnet" data-goto="magnet:3">感應出電壓</a>。電壓從正翻到負的瞬間，位置就確定了，電變再等 30° 換下一段。轉速高時要提早換，提早的角度叫<b>超前角</b>（timing advance）。`,
    todo: [{ do: '超前角加到 15°', see: '圖上的電流提早切換，平均扭矩從 95% 降到 92%。' }, { do: '加到 30°', see: '平均扭矩只剩 83%，曲線的凹陷更深。' }, { do: '按住馬達外殼 2 秒', see: '轉子變慢，電變猜錯位置，馬達抖動後停住。' }],
    act: ctl('e-beta', '超前角', 0, 30, 1) + btns([['e-hold', '按住馬達 3 秒']]),
    out: res([['r-tq4', '平均扭矩'], ['r-hzc', '懸停時每秒換相']]) + '<canvas id="cv-wv" class="em-wave" style="height:170px" aria-label="感應電壓、電流與扭矩"></canvas>' + legend([['#9aa6b4', '感應電壓', 1], [PH[0], '電流'], ['#d9480f', '扭矩']]),
    why: ['既然會損失扭矩，為什麼要超前', '線圈的電流需要時間上升。轉速越高，每一段的時間越短，等到轉子就定位才切換，電流還沒升上來就要換下一段，扭矩反而更小。提早切換可以補回這段延遲。提早太多，轉子又突然變慢，電變會錯過電壓翻轉的時刻，這種情況叫去同步（desync）。'],
    calc: fx(`θ<sub>換相</sub> = θ<sub>翻轉</sub> + 30° − ${T('e-beta', 'δ', '調整超前角')}`, 'c-tm') + res([['r-dt', '每段時間'], ['r-adv', '提早的時間']]) + gloss([['θ', '電氣角。7 對磁極的馬達轉一圈，電氣角走 7 圈。'], ['δ', '超前角（°）。']]),
    notes: list(['感應電壓叫反電動勢，翻轉的那一刻叫過零點（zero crossing）。', '跟丟轉子叫去同步（desync），在猛推油門時最容易發生。', '有些高階電變改用磁場導向控制（FOC），電流是平滑的弦波，扭矩比較順。', '圖上的曲線沒有算電感造成的延遲（估計值）。']), src: ESC_REFS }); } },
  { t: '油門訊號', sig: true, html: () => { const o = ops(); return step3({
    take: '數位訊號把油門寫成數字，還附上檢查碼。傳錯的資料會被丟掉，馬達不會跟著亂轉。',
    p: `飛控用一條${P('sig', '訊號線', '#9aa6b4')}告訴${P('mcu', '處理器', '#d9480f')}油門多大。早期的 PWM 用脈波的長度表示，1 ms 是停，2 ms 是全開。<b>DShot</b> 改送 16 個 0 和 1，高電位維持久一點是 1，短一點是 0，最後 4 個是檢查碼（CRC）。`,
    todo: [{ do: '抓住訊號線晃動幾下', see: 'PWM 的脈波長度被干擾，馬達忽快忽慢。' }, { do: '格式換成 DShot600', see: '更新間隔從 2,500 µs 縮短到 26.7 µs。' }, { do: '再晃一次訊號線', see: '紅色的位元傳錯，整筆丟掉，馬達維持原來的轉速。' }],
    act: seg('e-proto', [['pwm', 'PWM'], ['os125', 'OneShot'], ['dshot300', 'DShot300'], ['dshot600', 'DShot600']], es.proto) + ctl('e-thr', '油門', 0, 100, 1) + btns([['e-shake', '晃動訊號線']]),
    out: res([['r-frame', '更新間隔'], ['r-rate', '每秒最多送']]) + chart('cv-sig', 140, '訊號波形') + legend([['#d9480f', '訊號線上的電壓']]),
    why: ['檢查碼怎麼發現錯誤', '飛控先用前面 12 個位元算出 4 個位元的檢查碼，再一起送出。電變收到後用同樣的方法再算一次，兩個結果不同，就知道中途有位元變了，於是沿用上一筆油門。下一筆資料不到 0.1 ms 就會到，所以馬達感覺不出來。PWM 沒有檢查碼，長度變了也只能照做。'],
    calc: fx(`值 = 48 + 1999 · ${T('e-thr', 'u', '調整油門')}`, 'c-dv') + res([['r-res', '分得出幾階'], ['r-crc', '檢查碼']]) + gloss([['u', '油門（0–1）。'], ['值', 'DShot 的油門值。0 是停，1–47 留給設定指令，48–2047 才是油門。']]),
    notes: list(['16 個位元裡，11 個是油門，1 個問要不要回報，4 個是檢查碼（CRC）。', '雙向 DShot 會在同一條線上把轉速送回飛控，飛控拿來濾掉槳的振動。', '3D 模型裡，線上的橘點就是正在送的位元。']), src: ESC_REFS }); } },
  { t: '韌體', html: () => { const o = ops(); return step3({
    take: '馬達的轉向由三條線的通電順序決定。改韌體設定或對調任兩條線，效果相同。',
    p: `${P('mcu', '處理器', '#d9480f')}裡的程式叫<b>韌體</b>（firmware），決定換相的時機、開關的頻率和通電的順序。順序是 A→B→C，磁場往一個方向轉；改成 A→C→B，磁場就反過來轉。${P('motor', '馬達', '#4d5763')}永遠跟著磁場走。`,
    todo: [{ do: '轉向改成「反轉」', see: '通電順序變成 A → C → B，馬達反過來轉。' }, { do: '對調 A、C 兩條馬達線', see: '順序又被倒一次，馬達回到正轉。' }],
    act: seg('e-dir', [[1, '正轉'], [-1, '反轉']], es.dir) + btns([['e-swap', '對調 A、C 兩條線']]),
    out: res([['r-seq', '電變送出的順序']]),
    why: ['無人機為什麼需要兩種轉向', '馬達推動螺旋槳旋轉時，機身會受到方向相反的扭矩。四顆都朝同一邊轉，機身就會一直打轉。所以兩顆正轉、兩顆反轉，互相抵銷。裝好以後發現轉錯方向，用電腦連上飛控改設定就可以，不必重新焊線。'],
    calc: fx('反轉：A→B→C 改成 A→C→B', 'c-dir'),
    notes: '<table class="steps"><tr><th>韌體</th><th>處理器</th><th>特點</th></tr><tr><td>BLHeli_S</td><td>8 位元</td><td>便宜的電變常見，不能回報轉速</td></tr><tr><td>Bluejay</td><td>8 位元</td><td>裝在 BLHeli_S 的板子上，多了雙向 DShot 和 48、96 kHz</td></tr><tr><td>BLHeli_32</td><td>32 位元</td><td>2024 年 6 月停止更新，舊的還能用</td></tr><tr><td>AM32</td><td>32 位元</td><td>開源，現在的主要替代</td></tr></table>' + list(['通常不用拆電變，電腦接飛控就能改設定、換韌體。', `無人機頁那台用的是 ${PE.fw}。`]), src: ESC_REFS }); } },
  { t: '單顆與四合一', stack: true, html: () => { const o = ops(); return step3({
    take: '單顆電變散熱好，壞了只換一顆。四合一重量輕、接線少，但是一顆燒掉就要整塊更換。',
    p: `單顆的${P('card', '電變', '#2f7d62')}綁在機臂上，每顆都要拉兩條${P('bat', '電源線', '#d6322a')}。四合一把四顆做在同一塊板子上，疊在飛控下面，電源只接一次。飛控可以往上掀開來看。`,
    todo: [{ do: '點一顆 MOSFET，讓它燒掉', see: '只有這一支機臂的馬達停住，換這一顆就好。' }, { do: '換成「四合一＋飛控」', see: '四路的熱集中在一塊板子，滿油門共約 40 W。' }, { do: '再點一顆 MOSFET', see: '整塊板子變紅，四顆馬達一起停，要全部更換。' }],
    act: seg('e-layout', [['single', '單顆'], ['stack', '四合一＋飛控']], es.layout, false) + btns([['e-burn', '燒掉一顆／復原']]),
    out: res([['r-sgl', '單顆的發熱'], ['r-heat', '四合一的發熱']]),
    why: ['兩種各適合什麼機器', '單顆電變在槳的正下方，風直接吹過，可以承受比較大的電流，8 吋以上的長機臂常用。5 吋以下的機器機身小，重量每少一克都有差別，四合一省掉六條電源線和許多焊點，所以幾乎都用它。選四合一時，額定電流要留多一點餘裕，因為中間的風比較弱。'],
    calc: res([['r-per', '每顆用掉額定的幾成'], ['r-tot', '四顆加起來，電池要給']]) + list(['都以滿油門計算，已算進電池壓降。發熱用第 8 步的模型（估計值）。']),
    notes: list(['四合一標的電流是「每一路」的電流。四路加起來，還要看電源線和焊盤受不受得了。']) + PIC([['esc-single', '單顆電變'], ['esc-4in1', '四合一電變']]), src: ESC_REFS }); } },
  { t: '發熱與選型', heat: true, html: () => { const o = ops(); return step3({
    take: '電流加倍，開關的發熱變成將近 4 倍。電變要看能長時間使用的持續電流，不能看峰值。',
    p: `${P('fets', 'MOSFET', '#e03131')}打開時還有幾毫歐姆的電阻，電流通過就發熱，顏色越紅表示越熱。每次切換也會損失一點能量，所以頻率越高越熱。${P('cap', '電容', '#5b6573')}吸收切換時的電壓尖峰。推桿和滑桿都能調整電流。`,
    todo: [{ do: '電流降到 20 A', see: '溫度只上升 11 °C。' }, { do: '加倍到 40 A', see: '溫度上升 41 °C，將近 4 倍，還在額定以內。' }, { do: `加到 50 A，等幾秒`, see: `超過額定的 ${PE.A} A，熱來不及散掉，開關燒掉冒煙。` }],
    act: ctl('e-I', '電流', 0, 60, 0.5) + seg('e-fsw2', [[24, '24 kHz'], [48, '48 kHz'], [96, '96 kHz']], es.fsw2),
    out: res([['r-dT', '溫度上升'], ['r-tot8', '全部發熱']]) + chart('cv-loss', 150, '發熱對電流') + legend([['#3b8fd6', '電阻發熱'], ['#d9480f', '全部發熱'], ['#9aa6b4', '懸停、滿油門', 1]]),
    why: ['持續電流和峰值差在哪裡', `電阻的熱和電流平方成正比，MOSFET 本身很小，幾秒內就會升到上限。持續電流是熱能及時散掉的最大值，這顆是 ${PE.A} A。峰值 ${PE.peak} A 只靠零件暫時吸熱，最多撐 ${PE.peakS} 秒。這台滿油門約 ${fmt(o.If)} A，用 ${PE.A} A 的電變還有餘裕。`],
    calc: fx(`P<sub>電阻</sub> = ${T('e-I', 'I', '調整電流')}² · 2R<sub>DS(on)</sub>`, 'c-pc') + fx(`P<sub>切換</sub> = ½ · V<sub>dc</sub> · I · t<sub>sw</sub> · ${T('e-fsw2', 'f<sub>sw</sub>', '切換頻率')}`, 'c-ps') + fx('ΔT = (P<sub>電阻</sub> + P<sub>切換</sub>) · R<sub>θ</sub>', 'c-dt') + res([['r-eta', '電變效率'], ['r-mh', '懸停用掉額定的'], ['r-mf', '滿油門用掉額定的'], ['r-pc', '電阻發熱'], ['r-ps', '切換發熱'], ['r-po', '其他發熱']]) + gloss([['R<sub>DS(on)</sub>', `開關打開時的電阻，${EST.rds * 1000} mΩ（估計值）；電流一次經過兩顆。`], ['t<sub>sw</sub>', `每次切換的過渡時間，${EST.tsw * 1e9} ns（估計值）。`], ['R<sub>θ</sub>', `每瓦發熱會升高幾度，${EST.Rth} K/W（估計值，含槳吹的風）。`]]),
    notes: list(['長電源線在開關切換時會產生電壓尖峰，所以輸入端要並聯一顆低阻抗電容。', '無人機頁算馬達用的 85 mΩ 是整條線路加上模型誤差的等效值，不能直接拿來算電變效率。市售電變實測多在 90–97%（經驗值）。', '下圖的四合一電變因為焊接不良，燒掉一顆 MOSFET，電容也鼓起來了。']) + PIC([['esc-4in1', '燒毀的 MOSFET 與鼓脹的電容']]), src: ESC_REFS }); } },
];

// ---------- 鏡頭 ----------
// 每步：注視點 t、視線方向 d、需要放得下的水平半寬 r（依畫面比例算距離）
const SHOT = [
  { t: [-0.16, 0.02, 0], d: [0.12, 0.66, 0.74], r: 2.36 },
  { t: [0.62, 0.36, -0.3], d: [0, 0.42, 1], r: 1.42 },
  { t: [0.62, 0.36, -0.3], d: [0, 0.42, 1], r: 1.42 },
  { t: [1.1, 0, 0], d: [0.1, 0.85, 0.55], r: 1.05 },
  { t: [0.15, 0, 0.2], d: [-0.05, 0.7, 0.72], r: 1.95 },
  { t: [0.55, 0, 0], d: [0.12, 0.72, 0.72], r: 1.55 },
  { t: [0.02, 0.1, 0.3], d: [0.62, 0.55, 0.62], r: 0.98 },
  { t: [0.0, 0.02, 0.04], d: [0.12, 0.82, 0.6], r: 1.1 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[es.step]; lamp.fit(s.t, s.r * 1.15); const tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.62 / tn, s.r / (tn * camera.aspect)) * 1.05;   // r = 水平半寬
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, k: 0 };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['MOSFET ×6', [0.26, 0.12, -0.27]], ['微控制器 MCU', [-0.24, 0.05, 0.3]], ['閘極驅動器', [-0.24, 0.1, -0.28]], ['輸入電容', [-0.82, 0.24, -0.44]], ['接電池（XT60）', [-1.3, 0.2, -0.3]], ['訊號線（來自飛控）', [-1.2, 0.1, 0.5]], ['三相輸出 A／B／C', [0.95, 0.06, 0.24]], ['無刷馬達（外殼剖開）', [MOT.x, 0.3, -0.3]]],
  () => [], () => [],
  () => [['A', [1.05, 0.12, ZW[0]], 'acc'], ['B', [1.05, 0.12, ZW[1]], 'lift'], ['C', [1.05, 0.12, ZW[2]], 'v']],
  () => [['訊號線', [-1.0, 0.13, 0.42]], ['MCU', [-0.24, 0.07, 0.2]]],
  () => [['MCU（執行韌體）', [-0.24, 0.05, 0.3], 'acc'], [es.dir * HD.H.swap > 0 ? '正轉' : '反轉', [MOT.x, 0.3, 0], 'acc']],
  () => es.layout === 'stack' ? [['飛控', [0.42, 0.42, -0.1]], ['四合一電變', [0.44, 0.0, 0.1]], ['堆疊銅柱', [0.36, 0.2, 0.34]], ['輸入電容', [0.42, 0.06, 0.72]]] : [['單顆電變（每支機臂一顆）', [0, 0.1, -0.32]]],
  () => [['MOSFET（顏色 = 溫度）', [0.26, 0.1, -0.24], 'drag']],
];

// ---------- 說明欄 ----------
function render() {
  const k = es.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'esc', here: '電子調速器', steps: STEPS.map(s => s.t), k, go, prev: ['motor', '馬達', { type: 'brushed', step: 0 }], next: ['battery', '電池'] });
  bind([['e-duty', 'duty'], ['e-thr', 'thr'], ['e-beta', 'beta'], ['e-I', 'I']], es, update);
  segBind('e-fsw', es, 'fsw', update); segBind('e-fsw2', es, 'fsw2', update); segBind('e-proto', es, 'proto', update, false); segBind('e-dir', es, 'dir', update); segBind('e-layout', es, 'layout', () => { HD.H.burn = null; HD.H.burnT = 0; update(); }, false);
  const on = (id, f) => { const e = q(id); if (e) e.addEventListener('click', () => { f(HD.H, e); update(); }); };   // 3D 上抓得到的動作，這裡也有按鈕
  on('e-plug', H => { H.snap = H.snap ? 0 : 0.7; }); on('e-short', () => { HD.short(0); }); on('e-hold', H => { H.held = true; setTimeout(() => { H.held = false; }, 3000); }); on('e-shake', H => { H.noise = 1; }); on('e-swap', H => { H.swap *= -1; }); on('e-burn', H => { H.burn = H.burn ? null : es.layout; });
  const pb = q('e-pause'); if (pb) pb.addEventListener('click', e => { es.paused = !es.paused; HD.H.short = HD.H.goal = null; e.currentTarget.setAttribute('aria-pressed', es.paused); e.currentTarget.textContent = es.paused ? '播放' : '暫停'; });
  const nb = q('e-next'); if (nb) nb.addEventListener('click', () => { es.paused = true; const b = q('e-pause'); if (b) { b.setAttribute('aria-pressed', true); b.textContent = '播放'; }
    const d = Math.PI / 3; HD.H.short = HD.H.goal = null; es.ang = (Math.floor(es.ang / d + 1e-6) + 1.5) * d; es.n6 = (es.n6 || 0) + 1; update(); });
  if (GD) GD.reset(); bindTerms(); info.scrollTop = 0; update();
}
function resync() { for (const [id, key] of [['e-duty', 'duty'], ['e-thr', 'thr'], ['e-beta', 'beta'], ['e-I', 'I']]) { const e = q(id); if (e) e.value = es[key]; } const d = q('e-dir'); if (d) d.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.v === es.dir)); update(); }
function go(k) { es.step = Math.max(0, Math.min(STEPS.length - 1, k)); enter(); if (HD) HD.reset(); render(); goShot(); }
function enter() { const k = es.step; es.n6 = 0; es.paused = false; Object.assign(es, k === 2 ? { duty: 50, fsw: 24 } : k === 3 ? { beta: 0 } : k === 4 ? { proto: 'pwm', thr: 30 } : k === 5 ? { dir: 1 } : k === 6 ? { layout: 'single' } : k === 7 ? { fsw2: 24, I: Math.round(ops().If * 2) / 2 } : {}); if (k < 4) es.dir = 1; }   // 每一步都從同樣的設定開始

function update() {
  const o = ops(), k6 = Math.floor((((es.ang * es.dir) % TAU) + TAU) % TAU / (Math.PI / 3)) % 6, r = ROWS[k6];
  put('r-v', `${o.Vn.toFixed(1)} V（懸停 ${o.V.toFixed(1)} V）`); put('r-ih', fmt(o.Ih, 1) + ' A'); put('r-if', fmt(o.If, 1) + ' A', o.If > PE.A); put('r-a', PE.A + ' A');
  info.querySelectorAll('#t-six tr[data-k]').forEach(t => t.classList.toggle('on', HD.H.short == null && +t.dataset.k === k6));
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
  put('r-tq4', fmt(EM.ripple('six', es.beta * Math.PI / 180).avg * 100) + '%'); put('r-hzc', fmt(6 * fe) + ' 次/s'); put('r-dt', fmt(segT * 1e6) + ' µs'); put('r-adv', fmt(es.beta / 360 / fe * 1e6, 1) + ' µs');
  const cw = q('cv-wv'); if (cw && cw.offsetParent) EM.drawWaves(cw, { thM: es.ang / 7, mode: 'six', beta: es.beta * Math.PI / 180, p: 7 });
  // 協定
  const P = PROTO[es.proto], db = dshotBits(es.thr);
  put('o-e-thr', es.thr + '%');
  const ft = P.bit ? 16 * P.bit : P.frame(es.thr);
  put('c-dv', P.bit ? `= 48 + 1999 · ${(es.thr / 100).toFixed(2)} = <b>${db.val}</b>（CRC = ${db.crc.toString(2).padStart(4, '0')}）` : `類比：脈寬 = <b>${fmt(P.frame(es.thr), 1)} µs</b>`);
  put('r-frame', fmt(P.bit ? ft : P.period, 1) + ' µs'); put('r-rate', P.bit ? fmt(1e6 / ft / 1000, 1) + ' kHz' : fmt(1e6 / P.period) + ' Hz'); put('r-res', P.res); put('r-crc', P.crc);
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
  put('r-pc', L.cond.toFixed(2) + ' W'); put('r-ps', L.sw.toFixed(2) + ' W'); put('r-tot8', L.tot.toFixed(1) + ' W'); put('r-dT', L.dT.toFixed(0) + ' °C', L.dT > 60); put('r-eta', (L.eta * 100).toFixed(1) + '%'); put('r-po', L.other.toFixed(2) + ' W');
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
let GD = null, pwmT = 0, sigT = 0, last = 0, spinV = 0, flowT = 0;
const HD = escHand({ renderer, scene, camera, active, reduce: reduceMotion, es, plastic, M, resync, ROWS, PE, W: { FX, single, stack, fets, bellG, MOT, mcu, sigWire: wSig, swapA, swapB: swapC, motorWires, fc, fets4, plug, ribbon: u => ribbon(u), update, pauseBtn: () => { const b = q('e-pause'); if (b) { b.setAttribute('aria-pressed', true); b.textContent = '播放'; } update(); } } });
function tick(dt) {
  const S = STEPS[es.step], o = ops(), slow = reduceMotion ? 0.3 : 1;
  // 換相角：第 2、3 步慢速、可暫停；其他步依「油門」轉動馬達
  // 轉速跟著這一步的設定走：第 3 步 ∝ 佔空比；第 4 步按住外殼會變慢，提早太多就跟丟、只剩抖動；第 5 步類比訊號受干擾時忽快忽慢，DShot 錯的那筆直接丟掉
  const X = HD.H, analog = !PROTO[es.proto].bit, thr = es.thr / 100 * (analog ? 1 + X.noise * (Math.random() - 0.5) * 2.4 : 1), dead = X.short != null || (es.step === 6 && X.burn) || (es.step === 7 && X.over >= 1);
  const want = dead || X.turn ? 0 : es.step === 0 ? (X.plug > 0.05 ? 0 : 2.2) : es.step === 1 ? (es.paused ? 0 : 0.9) : es.step === 2 ? es.duty / 100 * 1.8 : es.step === 3 ? 0.9 * (1 - 0.5 * X.load) * (1 - X.stall) : es.step === 4 ? thr * 9 : es.step === 7 ? 6 : 4;
  spinV += (want - spinV) * Math.min(1, dt * (es.step === 4 ? 9 : 4)); es.ang += dt * spinV * slow; if (X.stall > 0.5) es.ang += Math.sin(performance.now() / 26) * 0.09;
  if (X.goal != null) { let e = (X.goal - es.ang) % TAU; if (e > Math.PI) e -= TAU; if (e < -Math.PI) e += TAU; es.ang += e * Math.min(1, dt * 7); }
  bellG.rotation.y = -es.dir * X.swap * es.ang / 7 * (es.step <= 3 ? 7 : 1);
  // 第 4 步：超前角讓 MOSFET 比轉子位置提早切換（電氣角）
  const adv = es.step === 3 ? es.beta * Math.PI / 180 : 0;
  const k6 = Math.floor((((es.ang * es.dir + adv) % TAU) + TAU) % TAU / (Math.PI / 3)) % 6, r = ROWS[k6];
  // PWM 開關（放慢成 2 Hz 方便觀察）
  pwmT = (pwmT + dt * 0.8 * slow) % 1; const pwmOn = es.step !== 2 || pwmT < es.duty / 100;
  // MOSFET 顏色：導通亮橘；第 8 步依溫度
  const L8 = losses(es.I, es.fsw2, o.V);
  for (let p = 0; p < 3; p++) for (let s = 0; s < 2; s++) {
    let on = false; if (S.flow) on = s === 0 ? (p === r.p && pwmOn) : (p === r.n || (es.step === 2 && !pwmOn && p === r.p));
    if (S.heat) { const hk = Math.min(1, Math.sqrt(L8.dT / 90)); fets[p][s].mat.color.copy(tmp.set(COL.fet).lerp(new THREE.Color('#e03131'), hk)); }
    else if (X.short === p) fets[p][s].mat.color.copy(tmp.set('#d9480f').lerp(new THREE.Color('#ff1a00'), 0.5 + 0.5 * Math.sin(performance.now() / 70))); else if (X.burn && es.step === 6) fets[p][s].mat.color.set(p === 1 && !s ? '#ff3d0c' : COL.fet); else fets[p][s].mat.color.copy(on && X.short == null && !(es.step === 0 && X.plug > 0.05) ? fetOn : fetBase);
  }
  mcuMat.color.set(es.step === 5 || es.step === 4 ? '#d9480f' : COL.mcu);
  // 電流粒子
  const showP = !!S.flow && stack.visible === false && !(es.step === 0 && X.plug > 0.05) && !(es.step === 2 && es.duty < 1);
  if (showP) { const key = X.short != null ? 'x' + X.short : `${r.p}${r.n}${pwmOn ? 1 : 0}`; if (key !== prtKey) { prtKey = key; prtPath = X.short != null ? [[-0.54, H, -0.1], [FX[X.short], H, ZH], [FX[X.short], H, ZL], [-0.54, H, 0.05]].map(p => new THREE.Vector3(...p)) : pathFor(r.p, r.n, !pwmOn); prtPath.L = polyLen(prtPath); } }
  prts.forEach(m => { m.visible = showP; if (!showP) return; m.userData.s = (m.userData.s + dt * (X.short != null ? 1.3 : 0.18) * slow) % 1; m.position.copy(polyAt(prtPath, prtPath.L, m.userData.s)); });
  // 訊號位元
  const showB = !!S.sig, P = PROTO[es.proto], db = dshotBits(es.thr); sigT = (sigT + dt * 0.25 * slow) % 1;
  bits.forEach((m, i) => { m.visible = showB && (P.bit ? true : i < 2 + es.thr / 100 * 12); if (!m.visible) return; const bad = X.noise > 0.12 && (P.bit ? (i * 7 + Math.floor(performance.now() / 260)) % 5 === 0 : true); m.material.color.set(bad ? '#e5484d' : '#d9480f'); const s = 1 - ((sigT + i * 0.035) % 1);
    m.position.copy(wSig.userData.curve.getPointAt(s)); m.position.y += 0.04 + (bad ? Math.sin(performance.now() / 30 + i * 2) * 0.05 * X.noise : 0); const big = P.bit ? db.b[i] !== (bad ? 1 : 0) : 1; m.scale.setScalar(big ? 1 : 0.5); });
  // 電路卡與四合一圖層
  vis.card = S.card ? ease(vis.card, 1, dt) : 0; card.material.opacity = vis.card; card.visible = vis.card > 0.01;
  if (card.visible && (last += dt) > 0.05) { last = 0; const on = [0, 0, 0]; if (X.short == null) { on[r.p] = pwmOn ? 1 : 0; on[r.n] = -1; }
    drawCard({ on, sc: X.short, hp: r.p, flow: pwmOn, free: es.step === 2 && !pwmOn, title: X.short != null ? `Q${X.short + 1}H、Q${X.short + 1}L 同時導通：短路` : es.step === 2 ? (pwmOn ? `PWM 導通：Q${r.p + 1}H、Q${r.n + 1}L` : `PWM 關閉：電流經 Q${r.p + 1}L 續流`) : `第 ${k6 + 1} 段：Q${r.p + 1}H、Q${r.n + 1}L 導通` }); cardTex.needsUpdate = true; }
  const wantStack = es.step === 6 && es.layout === 'stack'; single.visible = !wantStack; stack.visible = wantStack; shade.scale.set(wantStack ? 1.7 : 4.4, 1.7, 1); shade.position.x = wantStack ? 0 : 0.3; shade.position.y = wantStack ? -0.1 : FLOOR;
  if (wantStack) fets4.forEach((f, i) => f.mat.color.set(X.burn ? (i === 15 ? '#ff3d0c' : '#8a4a40') : f.i === k6 % 5 ? '#d9480f' : COL.fet));   // 燒掉一顆，整塊都要換
  if ((tick.t = (tick.t || 0) + dt) > 0.1 && (es.step === 1 || es.step === 2 || es.step === 3)) { tick.t = 0; update(); }
}

// ---------- 說明欄：零件、即時結果句、打勾 ----------
const near = (a, b, e) => Math.abs(a - b) <= e, allF = fets.flat().map(f => f.mesh);
const GDfind = id => ({ fets: es.step === 6 && es.layout === 'stack' ? fets4.map(f => f.mesh) : allF, q1h: [fets[0][0].mesh], q1l: [fets[0][1].mesh], hi: fets.map(l => l[0].mesh), lo: fets.map(l => l[1].mesh), mcu: [mcu], drv: [drv], cap: [FP.cap], bat: es.layout === 'stack' && es.step === 6 ? FP.pw : [FP.red, FP.blk], sig: [wSig], out: motorWires, A: [motorWires[0]], C: [motorWires[2]],
  motor: [bellG], coil: coilMats.map(c => c.mesh), plug: [plug], fc: [fc], b4: [FP.b4], card: es.layout === 'stack' ? [FP.b4] : [single] })[id];
GD = guide({ info, step: () => es.step, find: GDfind,
  say: [
    () => HD.H.plug > 0.05 ? '電池拔掉了，<b>沒有電流</b>，馬達停住。' : `電池的直流電經過開關，輪流送進三條馬達線。懸停時每顆 <b>${fmt(ops().Ih, 1)} A</b>。`,
    () => { const H = HD.H; if (H.short != null) return `Q${H.short + 1}H 和 Q${H.short + 1}L 同時打開，電流不經過馬達，<b>電池直接短路</b>。`; const k6 = Math.floor((((es.ang * es.dir) % TAU) + TAU) % TAU / (Math.PI / 3)) % 6, r = ROWS[k6]; return `第 ${k6 + 1} 段：電流從 ${EM.PH[r.p]} 線進馬達，從 <b>${EM.PH[r.n]} 線</b>回來，${EM.PH[r.f]} 線空著。`; },
    () => es.duty < 1 ? '開關一直關著，<b>馬達沒有電壓</b>。' : `每次開關 ${(1000 / es.fsw).toFixed(1)} µs，其中開著 ${(es.duty / 100 * 1000 / es.fsw).toFixed(1)} µs，平均電壓 <b>${(es.duty / 100 * ops().V).toFixed(1)} V</b>。`,
    () => { const H = HD.H; return H.stall > 0.4 ? '電變猜錯轉子的位置，<b>馬達跟丟了</b>，只剩抖動。' : H.load > 0.4 ? '負載變重，馬達變慢，電變跟著延後換相。' : `感應電壓翻轉後，再等 <b>${30 - es.beta}°</b> 就換下一段。`; },
    () => { const H = HD.H, P = PROTO[es.proto]; return H.noise > 0.12 ? (P.bit ? '有幾個位元傳錯，檢查碼對不上，電變<b>丟掉這一筆</b>，轉速不受影響。' : '脈波長度被干擾，電變照單全收，<b>馬達忽快忽慢</b>。') : P.bit ? `油門 ${es.thr}% 寫成數字 <b>${dshotBits(es.thr).val}</b>，用 16 個位元送出。` : `油門 ${es.thr}% 用 <b>${fmt(P.frame(es.thr), 1)} µs</b> 長的脈波表示。`; },
    () => { const s = HD.H.swap < 0; return `${es.dir > 0 ? '韌體設定正轉' : '韌體設定反轉'}，A、C 兩條線${s ? '對調' : '沒有對調'}，馬達<b>${es.dir * HD.H.swap > 0 ? '正轉' : '反轉'}</b>。`; },
    () => { const st = es.layout === 'stack'; return HD.H.burn ? (st ? '一顆開關燒掉，<b>整塊板子都要換</b>，四顆馬達一起停。' : '一顆開關燒掉，<b>只要換這一支機臂上的電變</b>。') : st ? `四顆電變做在同一塊${P('b4', '板子', '#39424d')}上，疊在${P('fc', '飛控', '#2f7d62')}下面，熱集中在機身中央。` : '單顆電變綁在機臂上，槳的風直接吹過。'; },
    () => { const L = losses(es.I, es.fsw2, ops().V); return HD.H.over >= 1 ? '超過額定太久，<b>MOSFET 燒掉了</b>。' : es.I > PE.A ? `超過額定 ${PE.A} A，熱來不及散掉，<b>正在過熱</b>。` : `每顆電變發熱 ${L.tot.toFixed(1)} W，MOSFET 比周圍熱 <b>${L.dT.toFixed(0)} °C</b>。`; },
  ],
  done: [
    T => { const out = HD.H.plug > 0.3; if (out) T.out = true; return [out, T.out && HD.H.plug < 0.05 && spinV > 0.8]; },
    () => [es.n6 >= 1, es.n6 >= 6, HD.H.short != null && HD.H.burnT > 0.5],
    () => [near(es.duty, 80, 2), es.fsw === 96 && near(es.duty, 80, 2), es.duty < 1],
    () => [near(es.beta, 15, 1), es.beta >= 29, es.beta >= 29 && HD.H.stall > 0.6],
    T => { const bit = !!PROTO[es.proto].bit; return [!bit && HD.H.noise > 0.2, es.proto === 'dshot600', es.proto === 'dshot600' && HD.H.noise > 0.2]; },
    () => [es.dir < 0, es.dir < 0 && HD.H.swap < 0],
    () => [es.layout === 'single' && HD.H.burnT > 0.5, es.layout === 'stack', es.layout === 'stack' && HD.H.burnT > 0.5],
    () => [near(es.I, 20, 0.5), near(es.I, 40, 0.5), es.I > 48 && HD.H.over > 0.6],
  ] });

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); }
new ResizeObserver(resize).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('esc'); if (p) { es.ctx = p.from ? p : null; if (p.step != null) es.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  enter(); HD.reset(); render(); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
window.ESC_LAB = { es, HD, renderer, camera, find: id => GDfind(id) };   // 測試用
render(); goShot(true); takeLink();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt); HD.tick(dt); GD.tick(dt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[es.step]());
});
