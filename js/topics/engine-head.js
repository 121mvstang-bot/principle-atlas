// 原理圖鑑｜引擎頁的缸頭與配氣：缸頭（後半、剖開進排氣道）、氣門、彈簧、凸輪、正時鏈條；二行程的汽缸與長裙活塞
// 樞軸：缸頭零件 = 缸頭底面中心（跟著 headG）；其餘同 engine-parts.js。
import * as THREE from 'three';
import { u, DIM, BUILD, COL, lathe, halfLathe, sectionCaps, cyl, box, at, merge, extrude } from './engine-parts.js?v=1300';
import { valveLift, VT } from './engine-core.js?v=1300';
const poly = p => { const s = new THREE.Shape(); p.forEach((q, i) => s[i ? 'lineTo' : 'moveTo'](u(q[0]), u(q[1]))); s.closePath(); return s; };
const sm = (pts, n = 14) => new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(n).map(p => [p.x, p.y]);
const VI = DIM.valve.in, VE = DIM.valve.ex, DECK = 74;
// 進排氣道的牆（缸頭底面為 y = 0）：下壁、上壁
const lowI = sm([[VI.x - 15, 0], [VI.x - 13, 8], [VI.x - 15, 19], [VI.x - 26, 30], [-64, 35]]), upI = sm([[VI.x + 15, 0], [VI.x + 13, 8], [VI.x + 11, 24], [VI.x + 4, 38], [VI.x - 12, 49], [-64, 60]]);
const lowE = sm([[VE.x + 12.5, 0], [VE.x + 11, 8], [VE.x + 13, 18], [VE.x + 25, 27], [64, 31]]), upE = sm([[VE.x - 12.5, 0], [VE.x - 11, 8], [VE.x - 9, 22], [VE.x - 3, 36], [VE.x + 13, 46], [64, 54]]);
export const PATHS = { in: [[-104, 52, -8], [-64, 48, -8], [-46, 42, -8], [-30, 32, -8], [-22, 18, -8], [VI.x, 4, -6], [VI.x - 4, -8, -8]], ex: [[104, 45, -8], [64, 43, -8], [46, 38, -8], [31, 28, -8], [22, 15, -8], [VE.x, 4, -6], [VE.x + 3, -8, -8]] };

Object.assign(BUILD, {
  head() {
    const A = [[-64, 0], ...lowI], B = [[64, 0], ...lowE], M = [...upI, [-64, DECK], [-9, DECK], [-9, 34], [-6, 14], [9, 14], [12, 34], [12, DECK], [64, DECK], ...upE.slice().reverse()];
    const all = [A, B, M], back = poly([[-64, 0], [64, 0], [64, DECK], [-64, DECK]]);
    return [{ g: merge(all.map(p => extrude(poly(p), 16, { z: -16 }))), c: 'head' }, { g: extrude(back, 33, { z: -49 }), c: 'head' },
      { g: merge(all.map(p => new THREE.ShapeGeometry(poly(p)).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } },
      { g: merge([VI, VE].map(v => at(halfLathe([[3.3, 36], [6.6, 36], [6.6, DECK + 4], [3.3, DECK + 4]]), v.x, 0, 0))), c: 'brass' },
      { g: merge([VI, VE].map(v => at(sectionCaps([[3.3, 36], [6.6, 36], [6.6, DECK + 4], [3.3, DECK + 4]]), v.x, 0, 0.4))), c: 'brass', o: { outline: false } },
      { g: merge([[...lowI, ...upI.slice().reverse()], [...lowE, ...upE.slice().reverse()]].map(p => new THREE.ShapeGeometry(poly(p)).translate(0, 0, u(-15.9)))), c: 'bore', o: { outline: false } }]; },   // 氣道內壁（深色襯底）
  camP() { return [{ g: merge([VI, VE].map(v => at(box(22, DIM.cam.y - DECK + 10, 12), v.x, (DIM.cam.y + DECK + 10) / 2, -36))), c: 'head' }]; },   // 凸輪軸承座
  vin() { return valve(VI, 'vin'); }, vex() { return valve(VE, 'vex'); },
  sprI() { return [{ g: spring(VI.x), c: 'spring', o: { outline: false } }]; }, sprE() { return [{ g: spring(VE.x), c: 'spring', o: { outline: false } }]; },   // 樞軸：彈簧下座（y = DECK）
  cspr() { return [{ g: sprocket(DIM.chain.rc, 18, 8), c: 'steel' }, { g: merge([-4.6, 4.6].map(z => at(cyl(3, 1, 'z', 16), 0, DIM.chain.rc - 6.5, z))), c: 'brass', o: { outline: false } }]; },   // 曲軸鏈輪；樞軸：曲軸中心、鏈輪平面
  // 水套缸體（第 4 章）：汽缸套外面多一圈冷卻水道
  block() { const w = [[50, 96], [66, 96], [66, 206], [50, 206]], out = [[40.6, 86], [74, 86], [74, 218], [40.6, 218]];
    const S = s => { const p = poly(out.map(([x, y]) => [s * x, y])), h = new THREE.Path(); w.forEach(([x, y], i) => h[i ? 'lineTo' : 'moveTo'](u(s * x), u(y))); h.closePath(); p.holes.push(h); return p; };
    return [{ g: merge([halfLathe([[67, 86], [74, 86], [74, 218], [67, 218]]), halfLathe([[40.6, 86], [49, 86], [49, 218], [40.6, 218]])]), c: 'iron' }, { g: merge([lathe([[40.5, 86], [40.5, 218], [40, 218], [40, 86]], { a0: 0, a1: Math.PI, seg: 40 })]), c: 'bore', o: { outline: false } },
      { g: merge([S(1), S(-1)].map(p => new THREE.ShapeGeometry(p).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } }]; },
  // 供油：化油器（喉管＋浮筒室）與歧管噴射（直管＋噴油嘴），接在進氣道左邊；柴油噴油嘴、預燃室缸頭
  carb() { const t = [[-64, 60], [-84, 60], [-100, 56.5], [-112, 53.5], [-126, 58], [-140, 64], [-176, 64], [-176, 70], [-64, 66]], b = [[-64, 35], [-84, 35], [-100, 38.5], [-112, 41.5], [-126, 37], [-140, 31], [-176, 31], [-176, 25], [-134, 25], [-134, -14], [-92, -14], [-92, 28], [-64, 29]];
    const B = poly(b), h = new THREE.Path(); [[-129, 26], [-129, -8], [-97, -8], [-97, 26]].forEach((q, i) => h[i ? 'lineTo' : 'moveTo'](u(q[0]), u(q[1]))); h.closePath(); B.holes.push(h);
    return [{ g: merge([extrude(poly(t), 14, { z: -14 }), extrude(B, 14, { z: -14 }), extrude(poly([[-64, 29], [-176, 25], [-176, 70], [-64, 66]]), 4, { z: -18 }), extrude(poly([[-134, -14], [-92, -14], [-92, 28], [-134, 28]]), 4, { z: -18 })]), c: 'alu' }, { g: merge([poly(t), B].map(p => new THREE.ShapeGeometry(p).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } },
      { g: at(box(31, 24, 10), -113, 4.5, -7), c: 'fuel' }, { g: merge([at(cyl(1.5, 44, 'y', 10), -112, 24, -5), at(cyl(3, 4, 'y', 10), -112, 46, -5)]), c: 'brass' }]; },
  pfi() { const t = [[-64, 60], [-176, 64], [-176, 70], [-64, 66]], b = [[-64, 35], [-176, 31], [-176, 25], [-64, 29]], tilt = (g, x, y) => g.rotateZ(0.6).translate(u(x), u(y), u(-6));
    return [{ g: merge([extrude(poly(t), 14, { z: -14 }), extrude(poly(b), 14, { z: -14 }), extrude(poly([[-64, 29], [-176, 25], [-176, 70], [-64, 66]]), 4, { z: -18 })]), c: 'alu' }, { g: merge([t, b].map(p => new THREE.ShapeGeometry(poly(p)).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } },
      { g: merge([tilt(cyl(5.5, 26, 'y', 18), -92, 78), tilt(cyl(3, 14, 'y', 14), -82, 63)]), c: 'brass' }, { g: tilt(cyl(7.5, 9, 'y', 18), -99, 89), c: 'ring' }]; },
  inj() { return [{ g: lathe([[0, -2], [2.4, -1.2], [3.4, 2], [3.4, 26], [8, 28], [8, 62], [5, 66], [5, 78], [0, 78]], { seg: 22 }), c: 'inj' }, { g: at(cyl(3, 12, 'y', 14), 0, 84, 0), c: 'brass' }]; },   // 柴油噴油嘴；樞軸：噴孔
  headP() { const c = [22, 27], R = 14, circ = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]; });
    const L = [[-64, 0], [6, 0], [13.5, 15], ...circ(R, 232, 106, 14), [18, 74], [-64, 74]], Rr = [[64, 0], [13, 0], [19, 13.6], ...circ(R, 258, 434, 20), [26, 74], [64, 74]], W = [[[-54, 12], [-46, 9], [-8, 9], [-4, 14], [-4, 58], [-10, 64], [-48, 64], [-54, 58]], [[42, 12], [46, 9], [52, 9], [55, 13], [55, 58], [51, 64], [45, 64], [42, 58]]], cut = (p, w) => { const s = poly(p), h = new THREE.Path(); w.forEach((q, i) => h[i ? 'lineTo' : 'moveTo'](u(q[0]), u(q[1]))); h.closePath(); s.holes.push(h); return s; }, SS = [cut(L, W[0]), cut(Rr, W[1])];
    return [{ g: merge(SS.map(p => extrude(p, 15, { z: -15 }))), c: 'head' }, { g: merge(W.map(p => new THREE.ShapeGeometry(poly(p)).translate(0, 0, u(-9)))), c: 'water', o: { outline: false, flat: true } }, { g: extrude(poly([[-64, 0], [64, 0], [64, 74], [-64, 74]]), 34, { z: -49 }), c: 'head' }, { g: merge(SS.map(p => new THREE.ShapeGeometry(p).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } },
      { g: at(new THREE.CircleGeometry(u(R + 1), 32), c[0], c[1], -14.8), c: 'bore', o: { outline: false } }]; },
  // 二行程：汽缸（右側排氣口、左側掃氣口與掃氣道）、長裙活塞、帶簧片閥的進氣管
  liner2() { const R = 40, ro = 47, x1 = 62, ep = [130, 149], tp = [130, 140.5];
    const wallR = [[[R, 86], [ro, 86], [ro, ep[0]], [R, ep[0]]], [[R, ep[1]], [ro, ep[1]], [ro, 209], [56, 209], [56, 218], [R, 218]]], wallL = [[[R, 100], [ro, 100], [ro, tp[0]], [R, tp[0]]], [[R, tp[1]], [ro + 6, tp[1] + 5], [x1 + 6, tp[1] + 5], [x1 + 6, 209], [56, 209], [56, 218], [R, 218]]];
    const L = wallL.map(w => w.map(([x, y]) => [-x, y])), outerDuct = [[-x1, 74], [-x1 - 6, 70], [-x1 - 6, tp[1] + 5], [-x1 + 4, tp[1] + 5], [-x1, tp[1] - 2]];
    const pipe = [[[47, ep[1]], [100, ep[1] - 4], [100, ep[1] + 2], [47, ep[1] + 6]], [[47, ep[0]], [100, ep[0] - 8], [100, ep[0] - 14], [47, ep[0] - 6]]], secs = [...wallR, ...L, outerDuct, ...pipe], bore = (y0, a0, a1, seg) => lathe([[R + 0.5, y0], [R + 0.5, 218], [R, 218], [R, y0]], { a0, a1, seg });
    return [{ g: halfLathe([[R + 0.6, 86], [ro, 86], [ro, 209], [56, 209], [56, 218], [R + 0.6, 218]]), c: 'iron' },
      { g: merge([bore(86, 0.3, Math.PI - 0.3, 40), bore(ep[1], 0, 0.3, 6), bore(tp[1], Math.PI - 0.3, Math.PI, 6)]), c: 'bore', o: { outline: false } },
      { g: merge([extrude(poly(outerDuct), 14, { z: -14 }), ...pipe.map(p => extrude(poly(p), 14, { z: -14 })), extrude(poly([[47, ep[0] - 6], [100, ep[0] - 14], [100, ep[1] + 2], [47, ep[1] + 6]]), 5, { z: -19 }), extrude(poly([[-40, tp[1] + 5], [-x1 - 6, tp[1] + 5], [-x1 - 6, 70], [-40, 86]]), 5, { z: -19 })]), c: 'iron' },
      { g: merge(secs.map(p => new THREE.ShapeGeometry(poly(p)).translate(0, 0, u(0.2)))), c: 'sec', o: { outline: false, flat: true } }]; },
  piston2() { const { ch, belt } = DIM.piston, R = 39.4, B = 82, g = BUILD.piston(); g[1] = { g: merge([0, 1].map(s => lathe([[R, ch - belt], [R, ch - B + 2], [R - 0.8, ch - B], [R - 4, ch - B], [R - 4, ch - belt]], { a0: s * Math.PI - 0.8, a1: s * Math.PI + 0.8, seg: 24 }))), c: 'alu' }; return g; },
  reed() { return [{ g: merge([extrude(poly([[-84, 6], [-128, 12], [-128, 18], [-84, 12]]), 14, { z: -14 }), extrude(poly([[-84, -26], [-128, -20], [-128, -26], [-84, -32]]), 14, { z: -14 }), extrude(poly([[-84, 6], [-128, 12], [-128, -20], [-84, -26]]), 4, { z: -18 })]), c: 'iron' }]; },
});
function valve(v, c) { const r = v.d / 2; return [{ g: at(lathe([[0, 0], [r, 0], [r, 1.6], [r - 3.4, 5], [7, 9], [4.2, 15], [3.2, 24], [3.2, DIM.valve.len], [0, DIM.valve.len]], { seg: 36, crease: 0.6 }), v.x, 0, 0), c }, { g: merge([at(cyl(11, 4, 'y', 28), v.x, 102, 0), at(cyl(12.5, 6, 'y', 28), v.x, 111, 0)]), c: 'steel' }]; }
function spring(x) { const n = 5.2, P = []; for (let i = 0; i <= 140; i++) { const t = i / 140, a = t * n * Math.PI * 2; P.push(new THREE.Vector3(u(9 * Math.cos(a)), u(1.5 + t * 23.5), u(9 * Math.sin(a)))); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 200, u(1.5), 8).translate(u(x), 0, 0); }
function sprocket(r, n, t) { const s = new THREE.Shape(); for (let i = 0; i < n; i++) for (const [f, d] of [[0, -2.6], [0.22, -2.4], [0.38, 1.6], [0.62, 1.6], [0.78, -2.4]]) { const a = (i + f) / n * Math.PI * 2, x = u(r + d) * Math.sin(a), y = u(r + d) * Math.cos(a); i || f ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return extrude(s, t, { z: -t / 2 }); }
// 凸輪輪廓：平底挺桿在每個角度都剛好貼著、不陷進去（所有挺桿平面圍出來的形狀）。排氣凸輪軸由齒輪帶動、反轉，所以凸輪鼻的角度鏡射
export function lobeShape(kind, vt = VT) { const { rb } = DIM.cam, c0 = kind === 'in' ? (180 + vt.ivc - vt.ivo) / 2 : (540 - vt.evo + 720 + vt.evc) / 2, N = 180, H = [];
  for (let i = 0; i < 360; i++) { const c = c0 + (i - 180) * 2; H.push(rb + valveLift(((c % 720) + 720) % 720, vt)[kind] * 1000); }
  const s = new THREE.Shape(), al = (kind === 'in' ? c0 : -c0) / 2 - 90; for (let j = 0; j < N; j++) { const f = j * 360 / N - 180; let r = 1e9; for (let i = 0; i < 360; i += 2) { const cs = Math.cos((f - (i - 180)) * Math.PI / 180); if (cs > 0.15) r = Math.min(r, H[i] / cs); } const a = (al + f) * Math.PI / 180; s[j ? 'lineTo' : 'moveTo'](u(r * Math.cos(a)), u(r * Math.sin(a))); } s.closePath(); return s; }

// 把缸頭、氣門、凸輪軸、鏈條裝到舞台；回傳 set(c, 升程) 更新姿勢、setTiming(vt) 換凸輪
export function mountHead(stage) {
  const { pk, headG, crankG, root, state, parts, pose } = stage, DC = DIM.cam, CH = DIM.chain, A = {};
  const FROM = { head: [0, 110, 0], camP: [0, 90, 0], vin: [-20, -60, 60], vex: [20, -60, 60], sprI: [0, 60, 60], sprE: [0, 60, 60], camI: [0, 90, 0], camE: [0, 90, 0], chain: [0, 0, -120], cspr: [0, 0, -120], liner2: [0, 0, -120], piston2: [0, -80, 0], reed: [-90, 0, 0] };
  for (const n of ['head', 'camP', 'vin', 'vex', 'sprI', 'sprE']) stage.reg(n, pk.make(n), headG, FROM[n]);
  for (const n of ['sprI', 'sprE']) state[n].home.y = u(DECK);
  stage.reg('cspr', pk.make('cspr'), crankG, FROM.cspr); state.cspr.home.z = u(CH.z);
  stage.reg('block', pk.make('block'), root, [0, 0, -140]);
  for (const n of ['carb', 'pfi', 'inj', 'headP']) stage.reg(n, pk.make(n), headG, { carb: [-120, 0, 0], pfi: [-120, 0, 0], inj: [0, 110, 0], headP: [0, 110, 0] }[n]);
  stage.reg('liner2', pk.make('liner2'), root, FROM.liner2); stage.reg('piston2', pk.make('piston2'), stage.pistonG, FROM.piston2); stage.reg('reed', pk.make('reed'), root, FROM.reed);
  // 凸輪輪廓一律由 lobeShape 依正時產生；軸、齒輪、鏈輪有 CAD 就用 CAD
  const cam = {}, camSpec = (n, kind, cad, vt) => { const lobe = { g: extrude(lobeShape(kind, vt), DC.w, { z: -DC.w / 2 }), c: kind === 'in' ? 'vin' : 'vex' }; if (cad) return [lobe, ...cad.spec(n, cad.names(n).filter(x => !/^lobe_/.test(x)))];
    const spec = [lobe, { g: at(cyl(7.5, 78, 'z', 24), 0, 0, -29), c: 'cam' }, { g: at(sprocket(18.6, 24, 7), 0, 0, -50), c: 'cam' }]; if (kind === 'in') spec.push({ g: at(sprocket(CH.rs, 36, 8), 0, 0, CH.z), c: 'steel' }, { g: merge([-4.6, 4.6].map(z => at(cyl(3.6, 1, 'z', 16), 0, CH.rs - 8, CH.z + z))), c: 'brass', o: { outline: false } }); return spec; };
  const CAMS = [['camI', 'in', VI.x], ['camE', 'ex', VE.x]];
  for (const [n, kind, x] of CAMS) { const inner = pk.make(n, camSpec(n, kind, null)), g = new THREE.Group(); g.add(inner); g.userData.mats = inner.userData.mats; stage.reg(n, g, headG, FROM[n]); state[n].home.set(u(x), u(DC.y), 0); cam[kind] = { inner, lobe: inner.children[0] }; }
  // 鏈條：鏈節沿兩個鏈輪的外公切線與圓弧走
  const NMAX = 160, lm = new THREE.MeshToonMaterial({ color: COL.chain, gradientMap: stage.kit.gradientMap }), lg = new THREE.InstancedMesh(new THREE.BoxGeometry(u(6.6), u(3.4), u(6)), lm, NMAX), cg = new THREE.Group(); lg.frustumCulled = false; lg.raycast = () => {}; lm.userData.base = 1; cg.add(lg); cg.userData.mats = [lm]; stage.reg('chain', cg, root, FROM.chain);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), O = new THREE.Vector3(1, 1, 1);
  function chainPath() { const x = VI.x, y = pose.yHead + DC.y, D = Math.hypot(x, y), t = Math.atan2(y, x), b = Math.acos((CH.rs - CH.rc) / D), s = Math.sqrt(D * D - (CH.rs - CH.rc) ** 2), top = 2 * (Math.PI - b), bot = 2 * b; return { x, y, s, nL: t + Math.PI - b, nR: t - Math.PI + b, top, bot, len: 2 * s + CH.rs * top + CH.rc * bot }; }
  const on = (a, r, x, y) => [x + r * Math.cos(a), y + r * Math.sin(a)];
  function chainAt(P, d) { let q = ((d % P.len) + P.len) % P.len; const run = (p, r) => [p[0] + (r[0] - p[0]) * q / P.s, p[1] + (r[1] - p[1]) * q / P.s, Math.atan2(r[1] - p[1], r[0] - p[0])];
    if (q < P.s) return run(on(P.nL, CH.rc, 0, 0), on(P.nL, CH.rs, P.x, P.y)); q -= P.s;
    if (q < CH.rs * P.top) { const a = P.nL - q / CH.rs; return [...on(a, CH.rs, P.x, P.y), a - Math.PI / 2]; } q -= CH.rs * P.top;
    if (q < P.s) return run(on(P.nR, CH.rs, P.x, P.y), on(P.nR, CH.rc, 0, 0)); q -= P.s;
    const a = P.nR - q / CH.rc; return [...on(a, CH.rc, 0, 0), a - Math.PI / 2]; }
  // 滾子對齒谷：鏈節以「節」為單位前進（曲軸每圈 18 節），曲軸鏈輪、凸輪軸鏈輪兩段圓弧各自對準齒谷，差額（不到半節）攤在兩段直線上
  // 齒谷角度（曲軸角 0° 時，從 +x 起算）：CAD 曲軸 0°＋20°k、凸輪軸 5°＋10°k；程序版相反
  let vly = [10, 0], half = 2.95;
  function mesh(P) { const n = P.n = Math.min(NMAX, Math.round(P.len / (Math.PI * 2 * CH.rc / 18))), p = P.len / n, D = Math.PI / 180, near = (a, v, st) => (Math.round((a / D - v) / st) * st + v) * D, w = x => ((x % p) + p) % p;
    const A1 = P.nL - P.top / 2, d1 = P.s + CH.rs * P.top / 2, A0 = P.nR - P.bot / 2, d0 = 2 * P.s + CH.rs * P.top + CH.rc * P.bot / 2;
    const c1 = w(d1 + (A1 - (near(A1, vly[1], 10) - half / CH.rs)) * CH.rs), c0 = w(d0 + (A0 - (near(A0, vly[0], 20) - half / CH.rc)) * CH.rc); let dl = c1 - c0; if (dl > p / 2) dl -= p; if (dl < -p / 2) dl += p; P.f0 = c0; P.dl = dl; P.p = p; }
  function linkAt(P, k) { const d = ((k * P.p + P.f0) % P.len + P.len) % P.len, a = P.s, b = P.s + CH.rs * P.top, e = b + P.s, f = d < a ? d / a : d < b ? 1 : d < e ? 1 - (d - b) / P.s : 0; return chainAt(P, d + P.dl * f); }
  let vt0 = JSON.stringify(VT), path = null, y0 = null;
  A.setTiming = vt => { const k = JSON.stringify(vt); if (k === vt0) return; vt0 = k; for (const kind of ['in', 'ex']) { const g = extrude(lobeShape(kind, vt), DC.w, { z: -DC.w / 2 }), m = cam[kind].lobe; m.geometry.dispose(); m.geometry = g; m.children.forEach(o => { o.geometry = g; }); } };
  A.set = (c, l) => { state.vin.home.y = -u(l.in * 1000); state.vex.home.y = -u(l.ex * 1000); parts.sprI.scale.y = (26 - l.in * 1000) / 26; parts.sprE.scale.y = (26 - l.ex * 1000) / 26;
    const a = c / 2 * Math.PI / 180; cam.in.inner.rotation.z = -a; cam.ex.inner.rotation.z = a;
    if (parts.chain.visible) { if (y0 !== pose.yHead) { y0 = pose.yHead; path = chainPath(); mesh(path); lg.count = path.n; } for (let i = 0; i < path.n; i++) { const p = linkAt(path, i + c / 20); M4.compose(V.set(u(p[0]), u(p[1]), u(CH.z)), Q.setFromAxisAngle(Z, p[2]), O); lg.setMatrixAt(i, M4); } lg.instanceMatrix.needsUpdate = true; } };
  // 看背面的鏈條時，把曲軸後端裝飛輪的凸緣（z < −65.5）拿掉，才看得到曲軸鏈輪
  const cutGeo = new Map(), cap = pk.make('crankCap', [{ g: at(cyl(13, 1, 'z', 32), 0, 0, -66.6), c: 'crank' }]); cap.visible = false;
  const noFlange = g => { if (!cutGeo.has(g)) { const src = g.index ? g.toNonIndexed() : g, P = src.attributes.position.array, keep = []; for (let i = 0; i < P.length; i += 9) if (Math.max(P[i + 2], P[i + 5], P[i + 8]) > u(-65.5)) keep.push(i / 3); const n = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const S = src.attributes[k].array, a = new Float32Array(keep.length * 9); keep.forEach((v, j) => a.set(S.subarray(v * 3, v * 3 + 9), j * 9)); n.setAttribute(k, new THREE.BufferAttribute(a, 3)); } cutGeo.set(g, n); } return cutGeo.get(g); };
  A.flange = on => { if (!parts.crank) return; if (!on && cap.parent !== parts.crank) parts.crank.add(cap); cap.visible = !on; parts.crank.traverse(o => { if (!o.isMesh || o.parent === cap || o.parent && o.parent.parent === cap) return; o.userData.g0 = o.userData.g0 || o.geometry; o.geometry = on ? o.userData.g0 : noFlange(o.userData.g0); }); };
  A.linkAt = k => linkAt(path, k); A.links = () => path.n;
  // 換成 CAD：凸輪軸、鏈節（其餘零件由 stage.swap 換）
  A.useCad = cad => { for (const [n, kind] of CAMS) { const inner = pk.make(n, camSpec(n, kind, cad, JSON.parse(vt0))), g = parts[n]; inner.rotation.copy(cam[kind].inner.rotation); g.clear(); g.add(inner); g.userData.mats = inner.userData.mats; state[n].a = state[n].gl = undefined; cam[kind] = { inner, lobe: inner.children[0] }; }
    lg.geometry = cad.spec('chain')[0].g; vly = [0, 5]; y0 = null; };
  return A;
}
