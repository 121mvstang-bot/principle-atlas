// 原理圖鑑｜Corolla Cross 1.8 Hybrid 的變速驅動（P610，四根平行軸）與上面的變頻器
// 軸沿 z；w(毫米) = 從引擎接合面往車子左側量的距離。齒數有出處（cross-spec.js），外形、模數、軸向排列是推測。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import { AXIS } from './cross-spec.js?v=1500';
import { gearSet, gearRim, angles, outline, spec, HELIX, MOD } from './cross-gear.js?v=1500';
import { planetSet, planetPose, planetRadii } from './planet-geo.js?v=1500';
import { pcb, addPcb } from './pcb-geo.js?v=1500';
import { loadSet } from './engine-cad.js?v=1500';
import { sectionMat, lookMat } from './lab-look.js?v=1500';
const { merge, at, poly, rect, circle, slab, turned, alongZ, plate } = PG, TAU = Math.PI * 2, PI = Math.PI, Z0 = -0.35, w = v => Z0 + v / 100, D2 = PI / 180;
// 分色：同一個轉速的零件同一色。sun＝太陽齒輪＋MG1、car＝行星架＋輸入軸（引擎）、ring＝環齒輪
export const TC = { sun: '#e0861a', car: '#3c74c8', ring: '#3d9a5f', planet: '#c9b458', steel: '#b9c1ca', steel2: '#929ca8', dark: '#4a525c', cu: '#c8763a', lam: '#9aa5b1', alu: '#b4bcc5', alu2: '#a7b0ba', N: '#cf4438', S: '#3b6fc4', gold: '#c79a3a' };
const castMat = (c, r = 0.6) => lookMat(c, { metalness: 0.35, roughness: r, envMapIntensity: 0.85 });   // 鋁鑄件：霧面、比鋼亮
const { input: I, counter: C, mg2: E, diff: F } = AXIS, G = gearSet(), PA = planetRadii(MOD.psd).a;
const lz = (pts, c = 0.008, n = 40, o = {}) => alongZ(turned(pts.map(([r, v, k]) => k === undefined ? [r, w(v)] : [r, w(v), k]), c, { n, ...o }));   // 車削件，輪廓 [半徑, 毫米]
const zp = (shape, a, b, o = {}) => slab(shape, w(a), w(b), { b: 0.006, ...o });                                                               // 板件
const ballG = (() => { const g = new THREE.IcosahedronGeometry(1, 0); g.setAttribute('normal', g.attributes.position.clone()); return g; })(),   // 滾珠半徑只有兩個像素左右，法線照球面算就夠圓
  brg = (r0, r1, a, b, n = 11) => { const t = r1 - r0, m = (r0 + r1) / 2, rb = t * 0.29, c = (b - a) * 0.06, y = (a + b) / 2, g = rb * 80, race = (ra, rc, s) => lz([[ra, a], [rc, a], [rc, y - g, 0], [rc + s * rb * 0.35, y, 0], [rc, y + g, 0], [rc, b], [ra, b]], 0, 36);   // 深溝滾珠軸承（輕量；0.3 mm 的倒角看不到，不做）
  const balls = Array.from({ length: n }, (_, i) => ballG.clone().scale(rb, rb, rb).translate(Math.cos(i / n * TAU) * m, Math.sin(i / n * TAU) * m, w(y))); return { steel: merge(race(r0, r0 + t * 0.26, -1), race(r1, r1 - t * 0.26, 1), balls), cage: lz([[m - rb * 0.5, y + g * 0.7], [m + rb * 0.5, y + g * 0.7], [m + rb * 0.5, y + g * 1.05], [m - rb * 0.5, y + g * 1.05]], 0, 36) }; };
const spline = (r, a, b, n = 24) => zp(PG.teeth(n, r * 0.9, r, 0.4, 0.5, 1), a, b, { b: 0.004 });
const ring = (n, r, f, a0 = 0) => merge(Array.from({ length: n }, (_, i) => { const a = a0 + i * TAU / n; return f(a, i).translate(Math.cos(a) * r, Math.sin(a) * r, 0); }));
const helix = (g, k, s) => s * Math.tan(HELIX[k]) / g.r;   // 每單位長度的轉角；咬在一起的外齒輪方向相反、內齒輪相同

// ---------- 髮夾線圈：扁銅線插進槽裡，一端彎成 U 形，另一端扭轉後兩兩焊接 ----------
function strap(p, th, wd) {   // p = [[角度, 半徑, z], …]；th 徑向厚、wd 寬
  const P = p.map(([a, r, z]) => new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z)), V = [], n = P.length, R = P.map((q, i) => { const e = new THREE.Vector3(Math.cos(p[i][0]), Math.sin(p[i][0]), 0), t = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3().crossVectors(e, t).normalize(); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => q.clone().addScaledVector(e, x * th / 2).addScaledVector(s, y * wd / 2)); });
  const f = (a, b, c, d) => [a, b, c, a, c, d].forEach(v => V.push(v.x, v.y, v.z)); for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; f(R[i][j], R[i][k], R[i + 1][k], R[i + 1][j]); } f(R[0][0], R[0][1], R[0][2], R[0][3]); f(R[n - 1][3], R[n - 1][2], R[n - 1][1], R[n - 1][0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals(); return g;
}
// 定子：48 槽疊片（只做 a0–a1 這段，其餘剖掉）＋髮夾線圈；ri 內徑、ro 外徑、za–zb 疊片範圍（毫米）、hd 線圈端部高
function stator(ri, ro, za, zb, hd, a0, a1) {
  const N = 48, p = TAU / N; a1 = a0 + Math.round((a1 - a0) / p) * p;   // 兩個剖面都落在齒的中心
  const rs = ri + 0.016, rd = ri + (ro - ri) * 0.53, sw = 0.019 * ri / 0.585 + 0.001, k0 = 0, k1 = Math.round((a1 - a0) / p) - 1, out = [], inn = [], P = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  // 外緣（含焊道的小凹槽）→ 內緣（槽中心在 (k + 0.5) p）
  for (let i = 0; i <= 48; i++) out.push(P(ro, a0 + (a1 - a0) * i / 48)); inn.push(P(ri, a1));
  for (let k = k1; k >= k0; k--) { const c = a0 + (k + 0.5) * p, o = r => Math.asin(sw / r), q = 0.35; inn.push(P(ri, c + o(ri) * q), P(rs, c + o(rs) * q), P(rs + 0.004, c + o(rs)), P(rd, c + o(rd)), P(rd, c - o(rd)), P(rs + 0.004, c - o(rs)), P(rs, c - o(rs) * q), P(ri, c - o(ri) * q)); } inn.push(P(ri, a0));
  const s = new THREE.Shape([...out, ...inn].map(([x, y]) => new THREE.Vector2(x, y))), iron = slab(s, w(za), w(zb), { b: 0 });
  const nl = 4, th = (rd - rs - 0.008) / nl, R = i => rs + 0.004 + th * (i + 0.5), wd = sw * 1.7, cu = [], za_ = w(za), zb_ = w(zb), H = hd / 100, inside = a => a > a0 + 0.01 && a < a1 - 0.01;
  for (let k = k0; k <= k1; k++) { const c = a0 + (k + 0.5) * p;     for (const l of [0, 2]) { const e = c + 6 * p, m = c + 3 * p; if (inside(e)) cu.push(strap([[c, R(l), za_ - 0.02], [c + 0.15 * p, R(l), za_ - H * 0.28], [m - 0.35 * p, R(l), za_ - H * 0.93], [m, (R(l) + R(l + 1)) / 2, za_ - H], [m + 0.35 * p, R(l + 1), za_ - H * 0.93], [e - 0.15 * p, R(l + 1), za_ - H * 0.28], [e, R(l + 1), za_ - 0.02]], th * 0.86, wd * 0.92)); }   // U 形端
    for (let l = 0; l < nl; l++) { const d = l % 2 ? 1 : -1, e = c + d * 3 * p; if (inside(e)) cu.push(strap([[c, R(l), zb_ + 0.02], [c + d * 0.15 * p, R(l), zb_ + H * 0.25], [e - d * 0.1 * p, R(l), zb_ + H * 0.72], [e, R(l) + (l === 1 ? 0.12 : l === 2 ? -0.12 : 0) * th, zb_ + H * 0.8], [e, R(l) + (l % 2 ? -0.1 : 0.1) * th, zb_ + H]], th * 0.86, wd * 0.92)); } }   // 焊接端
  const cap = merge([a0, a1].map((a, i) => new THREE.PlaneGeometry(ro - ri, zb_ - za_).rotateX(HP()).translate((ro + ri) / 2, (i ? 1 : -1) * 0.0015, (za_ + zb_) / 2).rotateZ(a).toNonIndexed()));
  return { iron, cu: merge(cu), wires: [R(0), R(3), H], cap };
}
const HP = () => PI / 2;
// 轉子：疊片＋每極兩片 V 形磁鐵（8 極），端面看得到磁鐵
function rotor(ri, ro, za, zb) {
  const N = 8, slot = [], mag = { N: [], S: [] }, L = ro * 0.36, t = ro * 0.075;
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = i * TAU / N, V = 0.42, c = [ro * 0.80, s * L * 0.50], f = (len, th, dz) => { const g = rect(len, th, 0).getPoints().map(p => { const u = p.x * Math.sin(V) * 1 + p.y * Math.cos(V), v = s * (p.x * Math.cos(V)) - s * p.y * Math.sin(V), x = c[0] + u, y = c[1] + v; return new THREE.Vector2(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)); }); return new THREE.Shape(g); };
    slot.push(f(L * 1.12, t * 1.12)); mag[i % 2 ? 'S' : 'N'].push(zp(f(L * 0.9, t), za - 0.4, zb + 0.4, { b: 0.003 })); }
  const vent = Array.from({ length: 8 }, (_, i) => circle(ro * 0.07, Math.cos((i + 0.5) * TAU / 8) * (ri + ro * 0.13), Math.sin((i + 0.5) * TAU / 8) * (ri + ro * 0.13), 16));
  return { iron: zp(circle(ro, 0, 0, 64), za, zb, { b: 0.004, holes: [circle(ri, 0, 0, 48), ...slot, ...vent] }), N: merge(mag.N), S: merge(mag.S) };
}
// 直齒傘齒輪：錐頂在原點、軸 +z；d = 節錐角，r0 = 大端節圓半徑，k = 小端比例
function bevel(z, m, d, k, bore) {
  const g = spec(m, z, 0, {}), o = outline(g, 3), r0 = g.r, z0 = r0 / Math.tan(d), cs = Math.cos(d), sn = Math.sin(d), pt = ([R, a], q) => { const h = R - r0, r = (r0 + h * cs) * q, y = (z0 - h * sn) * q; return [r * Math.cos(a), r * Math.sin(a), y]; }, P = [], N = o.length, f = (a, b, c, e) => P.push(...a, ...c, ...b, ...a, ...e, ...c);
  const zb = pt([g.rf, 0], 1)[2] + 0.02, zf = pt([g.rf, 0], k)[2]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = pt(o[i], 1), b = pt(o[j], 1), c = pt(o[j], k), e = pt(o[i], k), B = (p, y) => { const l = Math.hypot(p[0], p[1]); return [p[0] / l * bore, p[1] / l * bore, y]; }; f(a, b, c, e); f(B(a, zb), B(b, zb), b, a); f(e, c, B(c, zf - 0.01), B(e, zf - 0.01)); f(B(b, zb), B(a, zb), B(e, zf - 0.01), B(c, zf - 0.01)); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.computeVertexNormals(); return PG.crease(q, 0.5);
}
// 擺線齒油泵（內 8、外 9 齒，偏心 e）
function gerotor(n, e, inner) { const q = e / 2, N = inner ? n : n + 1, rb = N * e, p = []; for (let i = 0; i < N * 10; i++) { const t = i / (N * 10) * TAU, u = (t * N / TAU * 2) % 2, s = u < 1 ? 1 : -1, k = rb / q + s; p.push([(rb + s * q) * Math.cos(t) - s * q * Math.cos(k * t), (rb + s * q) * Math.sin(t) - q * Math.sin(k * t)]); } return new THREE.Shape(p.map(v => new THREE.Vector2(...v))); }

// 變頻器裡面：兩面夾水冷的功率模組、平滑電容、升壓電感、控制板、接頭
function buildInverter(M, S, sec, g, kit) {
  const nm = (m, ...a) => { kit.name(m, ...a); g.add(m); return m; }, bx = (x0, x1, y0, y1, z0, z1, r = 0.02, b = 0.012) => PG.block(x1 - x0, y1 - y0, z1 - z0, r, b).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), G2 = () => new THREE.Group();
  // 功率模組：扁水管與模組一片一片夾在一起
  const cards = [], tubes = [], pins = [0, 1].map(() => [[], [], []]), N = 11, x0 = -2.72, dx = 0.158; for (let i = 0; i < N; i++) { const x = x0 + i * dx; tubes.push(bx(x - 0.028, x + 0.028, 6.42, 6.86, 0.7, 2.0, 0.02, 0.008)); if (i < N - 1) for (const z of [1.02, 1.66]) { cards.push(bx(x + 0.036, x + dx - 0.036, 6.4, 6.9, z - 0.25, z + 0.25, 0.015, 0.008)); for (let k = 0; k < 3; k++) pins[z > 1.3 ? 1 : 0][i % 3].push(bx(x + 0.066, x + 0.09, 6.894, 7.12, z - 0.2 + k * 0.17, z - 0.1 + k * 0.17, 0.004, 0.002)); } }
  const own = () => new THREE.MeshStandardMaterial({ color: '#a8683a', metalness: 0.55, roughness: 0.4 }), phase = pins.map(q => q.map(l => M(merge(l), own(), S))), pm = G2(); pm.add(M(merge(cards), '#3b424b'), ...phase.flat()); nm(pm, '功率模組', 'Power Modules', '用高速開關把直流切成三相交流，兩面都貼著水管散熱。');
  const wt = G2(); wt.add(M(merge(tubes, [0.95, 1.75].map(z => PG.rod(0.1, -3.42, x0 + (N - 1) * dx + 0.03, 0.02, { n: 28 }).translate(0, 6.62, z)), [0.95, 1.75].flatMap(z => [PG.tube(0.09, 0.118, -3.4, -3.34, 0.01, { n: 28 }).translate(0, 6.62, z)])), '#aeb9c4')); nm(wt, '冷卻水管', 'Coolant Tubes', '變頻器自己的一套水，從這裡進出。');
  // 電容、電感
  const cp = G2(); cp.add(M(merge(bx(-0.78, 0.14, 6.42, 7.12, 0.62, 1.38, 0.06, 0.03)), '#2f363e'), M(merge([-0.6, -0.36, -0.12].map(x => bx(x - 0.06, x + 0.06, 7.1, 7.22, 0.72, 1.28, 0.01, 0.005))), TC.cu, S), M(bx(-0.66, 0.02, 6.6, 6.98, 1.379, 1.386, 0.02, 0.001), '#e3e6ea', S)); nm(cp, '平滑電容', 'Smoothing Capacitor', '把電壓撫平。拔掉電池之後，它還會帶電一段時間。');
  const co = []; for (let i = 0; i < 9; i++) co.push(slab(rect(0.44, 0.5, 0.08), 0, 0.034, { b: 0.008, holes: [rect(0.3, 0.36, 0.05)] }).rotateY(PI / 2).translate(-0.74 + i * 0.042, 6.66, 1.86)); const rc = G2(); rc.add(M(merge(co), TC.cu), M(merge(bx(-0.82, -0.3, 6.5, 6.82, 1.72, 2.0, 0.03, 0.015), bx(-0.9, -0.82, 6.38, 6.94, 1.66, 2.06, 0.03, 0.015), bx(-0.3, -0.22, 6.38, 6.94, 1.66, 2.06, 0.03, 0.015)), '#59616b')); nm(rc, '升壓電感', 'Reactor', '和開關合作，把電池電壓往上推，馬達才轉得快。');
  // 匯流排、馬達三相端子、直流接頭
  const bar = M(merge([0.72, 1.34].map(z => bx(-2.66, -0.5, 7.135, 7.16, z - 0.05, z + 0.05, 0.01, 0.004))), own(), S), bb = G2(); bb.add(bar, M(merge([0, 1, 2].flatMap(i => [bx(-1.7 + i * 0.3, -1.55 + i * 0.3, 6.3, 6.36, 1.2, 1.42, 0.02, 0.008)])), TC.cu, S), M(bx(-1.78, -0.86, 6.24, 6.31, 1.16, 1.46, 0.03, 0.012), '#e3e6ea', S)); nm(bb, '匯流排', 'Busbars', '走大電流的銅排，往下接到兩顆馬達。');
  const dc = G2(); dc.add(M(merge(slab(rect(0.4, 0.3, 0.08), 0, 0.2, { b: 0.02, seg: 2, holes: [rect(0.32, 0.22, 0.06)] }).rotateY(PI / 2).translate(0.3, 6.64, 1.76)), '#e8590c'), M(merge([-0.09, 0.09].map(z => PG.rod(0.035, 0.24, 0.46, 0.01, { n: 16 }).translate(0, 6.64, 1.76 + z))), TC.gold, S)); nm(dc, '高壓直流接頭', 'HV DC Connector', '橘色電纜從電池接到這裡。');
  // 控制板（在電容上方，留半塊看得到下面）
  const b = pcb({ w: 1.0, h: 1.5, t: 0.03, r: 0.05, tw: 0.012, holes: [[-0.44, -0.69, 0.03], [0.44, -0.69, 0.03], [-0.44, 0.69, 0.03], [0.44, 0.69, 0.03]], parts: [['qfn', 0, 0.2, 0.3], ['qfn', -0.2, -0.3, 0.2], ['soic', 0.28, -0.2, 8, 3], ['soic', 0.28, -0.42, 8, 3], ['soic', -0.3, 0.45, 8, 3], ['xtal', 0.28, 0.2, 0, 3], ...[-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].flatMap(x => [['c', x, -0.55, 0, 3], ['r', x, 0.0, 0, 3]])], traces: [[[0.15, 0.2], [0.24, 0.2]], [[-0.1, -0.3], [0.1, -0.3], [0.2, -0.22]], [[-0.15, 0.3], [-0.26, 0.4]]] }), bd = new THREE.Group(); addPcb(bd, b, (q, c, line) => M(q, c, { line: !!line })); bd.rotation.x = -PI / 2; bd.position.set(-0.32, 7.36, 1.36); nm(bd, '控制板', 'Control Board', '決定每一片開關什麼時候開、什麼時候關。');
  return { phase, bar, modules: pm, reactor: rc, cap: cp };
}

export function createCrossTrans(kit) {
  const M = (g, c, o) => { if (typeof c === 'string') return kit.M(g, c, o); const m = kit.M(g, '#aeb5bd', o); m.material = c; return m; }, parts = {}, live = [], grp = n => (parts[n] = kit.group(n)), sub = (par, p, name) => { const g = new THREE.Group(); g.position.set(p[0], p[1], 0); par.add(g); if (name) kit.name(g, ...name); return g; }, S = { line: false };
  const secM = sectionMat({ side: THREE.DoubleSide }), sec = g => { const m = new THREE.Mesh(g, secM); m.raycast = () => {}; m.userData.keep = true; return m; };
  // ===== 輸入減震器（跟著引擎轉） =====
  const psdB = [], leads = [], gd = grp('tr.damper'), dm = sub(gd, I);
  dm.add(M(merge(lz([[0.2, 5], [1.22, 5], [1.22, 12.5], [1.0, 12.5], [0.97, 9.5], [0.34, 9.5], [0.34, 12], [0.2, 12]]), ring(6, 1.1, () => zp(circle(0.045, 0, 0, 6), 12.4, 16, {}))), TC.steel2));
  dm.add(M(merge(zp(circle(0.93, 0, 0, 56), 14, 17, { holes: [circle(0.36, 0, 0, 40), ...Array.from({ length: 5 }, (_, i) => PG.rect(0.42, 0.17, 0.06).clone()).map((s, i) => new THREE.Shape(s.getPoints(4).map(p => { const a = i * TAU / 5, x = 0.64 + p.y, y = p.x; return new THREE.Vector2(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)); })))] }), zp(circle(0.93, 0, 0, 56), 27, 30, { holes: [circle(0.36, 0, 0, 40), ...Array.from({ length: 5 }, (_, i) => new THREE.Shape(PG.rect(0.42, 0.17, 0.06).getPoints(4).map(p => { const a = i * TAU / 5, x = 0.64 + p.y, y = p.x; return new THREE.Vector2(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)); })))] }), ring(10, 0.85, () => lz([[0, 13], [0.035, 13], [0.035, 14], [0.02, 14], [0.02, 30], [0.035, 30], [0.035, 31], [0, 31]], 0, 10), 0.3)), TC.steel));
  dm.add(M(merge(lz([[0.93, 19], [1.12, 19], [1.12, 22], [0.93, 22]]), lz([[0.9, 12.8], [1.12, 12.8], [1.12, 18.6], [0.98, 18.6], [0.98, 17.2], [0.9, 17.2]])), TC.dark, S));
  dm.add(M(ring(5, 0.64, a => { const s = PG.spring(0.062, 0.38, 6.5, 0.013, { seg: 9, m: 5 }); s.computeBoundingBox(); return s.translate(-(s.boundingBox.min.x + s.boundingBox.max.x) / 2, 0, w(22)).rotateZ(a + HP()); }), '#4f6f9f', S));
  dm.add(M(merge(lz([[0.135, 14], [0.21, 14], [0.21, 20], [0.5, 20.5], [0.5, 23.5], [0.21, 24], [0.21, 34], [0.135, 34]])), TC.car));
  kit.name(dm, '輸入減震器', 'Input Damper', '一圈彈簧，把引擎一下一下的扭矩磨平，再送進行星架。');
  // ===== 行星齒輪組 =====
  const gp = grp('tr.psd'), car = sub(gp, I, ['行星架與輸入軸', 'Planet Carrier', '引擎轉動的就是它，四顆行星齒輪裝在上面。']), sun = sub(gp, I, ['太陽齒輪 30 齒', 'Sun Gear', '套在輸入軸外面，和 MG1 同一根空心軸。']), rng = sub(gp, I, ['環齒輪 78 齒', 'Ring Gear', '內側 78 齒接行星齒輪，外圈 65 齒直接推中間軸。']);
  car.add(M(merge(lz([[0, 10], [0.1, 10], [0.1, 14], [0.13, 14], [0.13, 34], [0.12, 36], [0.14, 39], [0.14, 52], [0.2, 54], [0.47, 55.5], [0.47, 61], [0.13, 61], [0.125, 90], [0.125, 104], [0, 104]], 0.006, 48), spline(0.142, 14, 34)), TC.car)); const tail = M(lz([[0, 104], [0.125, 104], [0.115, 180], [0.1, 262], [0.1, 282], [0, 282]], 0.006, 48), TC.car); car.add(tail);
  { const holesP = Array.from({ length: 4 }, (_, i) => circle(0.07, Math.cos(i * HP()) * PA, Math.sin(i * HP()) * PA, 20)), post = Array.from({ length: 4 }, (_, i) => { const a = i * HP() + PI / 4, r0 = 0.39, r1 = 0.462, h = 0.19, p = []; for (let k = 0; k <= 6; k++) { const t = a - h + 2 * h * k / 6; p.push([r1 * Math.cos(t), r1 * Math.sin(t)]); } p.push([r0 * Math.cos(a + h * 0.35), r0 * Math.sin(a + h * 0.35)], [r0 * Math.cos(a - h * 0.35), r0 * Math.sin(a - h * 0.35)]); return zp(poly(p, 0.008), 60.5, 91, { b: 0 }); });
    const backP = M(zp(circle(0.47, 0, 0, 72), 90.5, 94, { holes: [circle(0.235, 0, 0, 40), ...holesP] }), TC.car); const posts = M(merge(post), TC.car); car.add(backP, posts); car.userData.back = backP;
    car.add(M(ring(4, PA, () => lz([[0, 54.8], [0.07, 54.8], [0.07, 94.6], [0.03, 94.6], [0.03, 93.5], [0, 93.5]], 0.004, 22)), TC.steel, S)); car.userData.pins = [posts, car.children.at(-1)]; }
  const pl = sub(gp, I), planet = Array.from({ length: 4 }, (_, k) => { const g = new THREE.Group(); pl.add(g); return g; }), PS = planetSet({ m: MOD.psd, w: 0.25, helix: 20, bore: [0.145, 0.092], ringR: 0.592, n: 3, steps: 2 }), zc = g => g.translate(0, 0, w(76));
  { const pg = zc(PS.planet), nd = merge(ring(14, 0.081, () => lz([[0, 65], [0.0095, 65], [0.0095, 87], [0, 87]], 0, 8)), lz([[0.072, 61.6], [0.13, 61.6], [0.13, 63.4], [0.072, 63.4]], 0.003, 30), lz([[0.072, 88.4], [0.13, 88.4], [0.13, 90], [0.072, 90]], 0.003, 30)); planet.forEach(g => { g.add(M(pg, TC.planet), M(nd, TC.steel2, S)); kit.name(g, '行星齒輪 23 齒', 'Planet Gear', '跟著行星架公轉，自己也在轉，把引擎的力分給太陽和環。'); }); }
  const sunG = M(zc(PS.sun), TC.sun); sun.add(sunG); const stubS = M(lz([[0.145, 89], [0.165, 89], [0.165, 128, 0.02], [0.145, 128]], 0.006, 40), TC.sun); sun.add(stubS);   // 3.2 節收起 MG1，只留一小段空心軸
  const ringIn = M(zc(PS.ring), TC.ring); rng.add(ringIn, M(gearRim(G.ringOut, w(62), w(90), 0.592, { n: 2, twist: helix(G.ringOut, 'cd', 1) }), TC.ring));
  const webR = M(lz([[0.56, 89], [0.6, 89], [0.61, 98.5, 0.03], [0.215, 98.5], [0.215, 133], [0.18, 133], [0.18, 95], [0.54, 95], [0.56, 93]], 0.01, 48), TC.ring); rng.add(webR);
  { const b = brg(0.215, 0.27, 104, 116, 18), c = brg(0.215, 0.27, 120, 132, 18); psdB.push(at2(M(merge(b.steel, c.steel), TC.steel, S), I), at2(M(merge(b.cage, c.cage), TC.gold, S), I)); gp.add(...psdB); }
  function at2(m, p) { m.position.set(p[0], p[1], 0); return m; }
  // ===== 馬達 =====
  const aA = Math.atan2(C[1] - I[1], C[0] - I[0]), aB = Math.atan2(C[1] - E[1], C[0] - E[0]);   // 剖開的範圍和外殼一致
  const MOT = { mg1: { p: I, ri: 0.585, ro: 0.868, za: 176, zb: 222, hd: 21, a0: PI, a1: TAU + aA, rr: [0.3, 0.575], n: ['MG1', '發電機（MG1）', 'Motor-Generator 1', '接太陽齒輪。平常發電、控制引擎轉速，也負責把引擎轉起來。'] }, mg2: { p: E, ri: 0.555, ro: 0.828, za: 182, zb: 244, hd: 21, a0: aB, a1: HP(), rr: [0.27, 0.545], n: ['MG2', '驅動馬達（MG2）', 'Motor-Generator 2', '53 kW、163 Nm。推車子走，煞車時反過來發電。'] } }, rot = {};
  for (const [k, m] of Object.entries(MOT)) { let { a0, a1 } = m; while (a0 > a1) a0 -= TAU; const g = grp('tr.' + k), st = sub(g, m.p, m.n.slice(1)), s = stator(m.ri, m.ro, m.za, m.zb, m.hd, a0, a1); st.add(M(s.iron, TC.lam), M(s.cu, TC.cu, S), sec(s.cap));
    const r = rot[k] = sub(g, m.p, [m.n[1] + '的轉子', 'Rotor', '疊片裡埋了 8 對 V 形排列的磁鐵。']), q = rotor(m.rr[0], m.rr[1], m.za, m.zb); r.add(M(q.iron, k === 'mg1' ? '#8f9aa6' : '#a3adb8'), M(q.N, TC.N, S), M(q.S, TC.S, S)); }
  rot.mg1.add(M(merge(lz([[0.145, 89], [0.165, 89], [0.165, 134], [0.2, 135], [0.2, 153], [0.23, 154], [0.23, 172], [0.3, 172.5], [0.3, 226], [0.24, 226], [0.2, 233], [0.2, 249], [0.13, 249], [0.13, 134], [0.145, 133]], 0.008, 48), lz([[0.3, 172], [0.44, 172], [0.44, 175.6], [0.3, 175.6]], 0.006, 48)), TC.sun));
  rot.mg2.add(M(merge(lz([[0, 48], [0.14, 48], [0.14, 58.5], [0.145, 59], [0.145, 94], [0.18, 96], [0.18, 153], [0.22, 154], [0.22, 178], [0.27, 178.5], [0.27, 249], [0.22, 249], [0.18, 254], [0.18, 270], [0.08, 270], [0.08, 262], [0, 262]], 0.008, 48), lz([[0.27, 178], [0.42, 178], [0.42, 181.6], [0.27, 181.6]], 0.006, 48)), TC.steel));
  const pin2 = M(gearRim(G.mg2, w(60), w(92), 0.12, { n: 2, twist: helix(G.mg2, 'cd', 1) }), TC.steel); rot.mg2.add(pin2); kit.name(pin2, 'MG2 小齒輪 17 齒', 'MG2 Pinion', '推 53 齒的中間齒輪，馬達的扭矩放大約 3 倍。');
  { const b = [brg(0.2, 0.27, 140, 152, 14), brg(0.2, 0.27, 235, 247, 14)]; parts['tr.mg1'].add(at2(M(merge(b.map(x => x.steel)), TC.steel, S), I), at2(M(merge(b.map(x => x.cage)), TC.gold, S), I)); const c = [brg(0.14, 0.2, 49, 59, 12), brg(0.18, 0.26, 136, 148, 12), brg(0.18, 0.26, 255, 268, 12)]; parts['tr.mg2'].add(at2(M(merge(c.map(x => x.steel)), TC.steel, S), E), at2(M(merge(c.map(x => x.cage)), TC.gold, S), E)); }
  // 三相引線：從線圈端部往後上方接到接線箱（接線箱往上就是變頻器）
  { const cu = [], ins = []; for (let i = 0; i < 3; i++) { const z = w(160 + i * 4.5), x = -1.45 + i * 0.09; cu.push(PG.tubeAlong([[I[0] + 0.7 * Math.cos(0.62 - i * 0.05), I[1] + 0.7 * Math.sin(0.62 - i * 0.05), w(168)], [x + 0.02, 4.34, z], [x, 4.7, z], [x, 6.15, z]], 0.026, 30, 8)); ins.push(PG.tubeAlong([[x, 4.75, z], [x, 5.4, z], [x, 6.05, z]], 0.034, 10, 10)); const x2 = -1.02 - i * 0.02; cu.push(PG.tubeAlong([[E[0] + 0.68 * Math.cos(2.75 + i * 0.06), E[1] + 0.68 * Math.sin(2.75 + i * 0.06), w(171)], [-1.1 + i * 0.06, 5.0, z], [-1.14 + i * 0.09, 5.4, z], [-1.14 + i * 0.09, 6.15, z]], 0.026, 30, 8)); ins.push(PG.tubeAlong([[-1.14 + i * 0.09, 5.45, z], [-1.14 + i * 0.09, 5.75, z], [-1.14 + i * 0.09, 6.05, z]], 0.034, 10, 10)); }
    leads.push(M(merge(cu), TC.cu, S), M(merge(ins), '#e8590c', S)); parts['tr.mg2'].add(...leads); }
  // ===== 中間軸 =====
  const gc = grp('tr.counter'), ct = sub(gc, C, ['中間軸', 'Counter Shaft', '53 齒收下環齒輪和 MG2 的力，再由 21 齒的小齒輪交給差速器。']);
  ct.add(M(merge(lz([[0, 49], [0.17, 49], [0.17, 61], [0.25, 61.5], [0.25, 91], [0.2, 92], [0.2, 105], [0.215, 107], [0.215, 138], [0.17, 139], [0.17, 151], [0.07, 151], [0.07, 58], [0, 56]], 0.008, 44), lz([[0.24, 69], [0.41, 71.5, 0.02], [0.41, 80.5, 0.02], [0.24, 83]], 0.006, 48), lz([[0.395, 62.8], [0.46, 62], [0.46, 88], [0.395, 87.2]], 0.006, 48)), TC.steel));
  ct.add(M(gearRim(G.counter, w(62), w(88), 0.45, { n: 2, twist: helix(G.counter, 'cd', -1) }), TC.steel), M(gearRim(G.final, w(108), w(138), 0.2, { n: 2, twist: helix(G.final, 'fin', 1) }), TC.steel2));
  { const b = [brg(0.17, 0.27, 50.5, 61, 10), brg(0.17, 0.28, 139, 150, 10)]; gc.add(at2(M(merge(b.map(x => x.steel)), TC.steel, S), C), at2(M(merge(b.map(x => x.cage)), TC.gold, S), C)); }
  // ===== 停車鎖 =====
  const gk = grp('tr.park'), NP = 16, pg = sub(gk, C, ['停車齒輪', 'Parking Gear', '排 P 檔時，棘爪卡進齒槽，中間軸就轉不動。']); pg.add(M(zp(PG.teeth(NP, 0.345, 0.42, 0.42, 0.5, 2), 94, 103, { b: 0.012, holes: [circle(0.2, 0, 0, 30)] }), '#b58a4e'));
  const PV = [C[0] - 0.62, C[1] + 0.42], pawl = new THREE.Group(); pawl.position.set(PV[0], PV[1], 0); gk.add(pawl); kit.name(pawl, '停車棘爪', 'Parking Pawl', '凸輪桿把它往下壓，齒尖就卡進停車齒輪。');
  { const L = [C[0] - PV[0], C[1] - PV[1]], a = Math.atan2(L[1], L[0]), T = ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; const tip = Math.hypot(...L) - 0.355;
    // 棘爪：樞軸在左上，爪尖從上方伸進齒槽
    const q = [[-0.1, -0.06], [0.12, -0.09], [0.55, 0.42], [0.545, 0.38]]; const s = poly([[-0.09, -0.07], [0.02, -0.1], [0.4, 0.05], [0.56, 0.0], [0.585, -0.055], [0.66, -0.05], [0.67, 0.03], [0.62, 0.13], [0.4, 0.17], [0.05, 0.1], [-0.08, 0.08]], 0.03);
    pawl.add(M(merge(zp(s, 94.5, 102.5, { b: 0.012, holes: [circle(0.045, 0, 0, 18)] })), '#8f9aa6')); gk.add(at2(M(merge(lz([[0, 88], [0.043, 88], [0.043, 112], [0, 112]], 0.006, 18), lz([[0.045, 90], [0.075, 90], [0.075, 94], [0.045, 94]], 0.004, 20)), TC.steel, S), PV)); }
  const cam = new THREE.Group(); gk.add(cam); cam.add(M(merge(lz([[0, 86], [0.022, 86], [0.022, 96], [0.055, 100], [0.055, 107], [0.03, 110], [0.03, 116], [0, 116]], 0.004, 22)), TC.steel, S)); cam.position.set(PV[0] + 0.44, PV[1] + 0.245, 0);
  // ===== 差速器 =====
  const gf = grp('tr.diff'), df = sub(gf, F, ['差速器', 'Differential', '73 齒的大齒輪帶著外殼轉，裡面四顆傘齒輪讓左右輪可以轉不一樣快。']);
  df.add(M(gearRim(G.diff, w(108), w(138), 0.77, { n: 2, twist: helix(G.diff, 'fin', -1) }), TC.steel2));
  df.add(M(merge(lz([[0.6, 116], [0.775, 116], [0.775, 109.5], [0.79, 109], [0.79, 137], [0.775, 136.5], [0.775, 128], [0.6, 128]], 0.008, 48), ring(10, 0.69, () => zp(circle(0.05, 0, 0, 6), 111, 116, {})), ring(10, 0.69, () => lz([[0, 128], [0.028, 128], [0.028, 133], [0, 133]], 0.004, 14))), TC.steel));
  { const wall = [[0.42, 74], [0.5, 84], [0.52, 96], [0.52, 126], [0.47, 134], [0.3, 139]], end = merge(lz([[0.175, 58], [0.3, 58], [0.3, 70], [0.34, 72], [0.44, 78, 0.03], [0.51, 90, 0.05], [0.51, 93], [0.42, 93], [0.4, 88], [0.32, 82], [0.175, 82]], 0.01, 48), lz([[0.175, 153], [0.3, 153], [0.3, 140], [0.38, 137], [0.51, 131, 0.04], [0.61, 128], [0.61, 116], [0.52, 116], [0.42, 120], [0.4, 126], [0.32, 131], [0.175, 131]], 0.01, 48)), side = [0, PI].map(a => lz([[0.42, 92], [0.51, 92], [0.52, 117], [0.42, 121]], 0.004, 48, { a0: a - 0.62, a1: a + 0.62 }));
    const cx = sub(df, [0, 0]), whole = M(merge(end, side), TC.alu), A0 = { a0: -1.15, a1: TAU - 2.9 };   // 3.4 節：殼拿掉一塊，看得到傘齒輪
    const open_ = M(merge(lz([[0.175, 58], [0.3, 58], [0.3, 70], [0.34, 72], [0.44, 78, 0.03], [0.51, 90, 0.05], [0.52, 117], [0.42, 121], [0.42, 93], [0.4, 88], [0.32, 82], [0.175, 82]], 0.01, 60, A0), lz([[0.175, 153], [0.3, 153], [0.3, 140], [0.38, 137], [0.51, 131, 0.04], [0.58, 128], [0.58, 116], [0.52, 116], [0.42, 120], [0.4, 126], [0.32, 131], [0.175, 131]], 0.01, 60, A0), lz([[0.175, 141], [0.298, 141], [0.298, 153], [0.175, 153]], 0.006, 44), lz([[0.175, 58], [0.298, 58], [0.298, 69], [0.175, 69]], 0.006, 44)), TC.alu); cx.add(whole, open_); df.userData.shell = [whole, open_]; const CZ = w(106.5), rs = 14 * 0.042 / 2, d1 = Math.atan(14 / 10), d2 = PI / 2 - d1, sg = bevel(14, 0.042, d1, 0.62, 0.13), pn = bevel(10, 0.042, d2, 0.62, 0.075), spx = [];
    // 左右側齒輪（軸 z）與兩顆行星小齒輪（軸 x）
    const sideG = [1, -1].map(s => { const g = new THREE.Group(); g.position.z = CZ; df.add(g); const m = M(s > 0 ? sg : sg.clone().rotateX(PI), TC.gold); g.add(m); return g; });
    const pinG = [1, -1].map(s => { const g = new THREE.Group(); g.position.z = CZ; g.rotation.y = s * HP(); df.add(g); const h = new THREE.Group(); h.rotation.z = PI / 10; h.add(M(pn, '#d8b25c')); g.add(h); return h; });
    cx.add(M(PG.rod(0.07, -0.515, 0.515, 0.01, { n: 22 }).translate(0, 0, CZ), TC.steel, S)); Object.assign(df.userData, { sideG, pinG }); }
  { const b = [brg(0.3, 0.41, 58, 70, 18), brg(0.3, 0.41, 140, 152, 18)]; gf.add(at2(M(merge(b.map(x => x.steel)), TC.steel, S), F), at2(M(merge(b.map(x => x.cage)), TC.gold, S), F));
    // 半軸內端：花鍵插進側齒輪，外面是接頭座；油封
    const card = ['半軸內端', 'Axle Stub', '花鍵插進差速器的側齒輪，往外接半軸。'], stub = sub(gf, F, card), stubR = sub(gf, F, card); stub.add(M(merge(lz([[0, 112], [0.13, 112], [0.13, 176], [0.16, 178], [0.27, 184], [0.27, 189], [0, 189]], 0.008, 40), spline(0.142, 112, 126, 26)), TC.steel)); stubR.add(M(merge(lz([[0, 101], [0.13, 101], [0.13, 42], [0.16, 40], [0.27, 35], [0.27, 30], [0, 30]], 0.008, 40), spline(0.142, 87, 101, 26)), TC.steel)); df.userData.stub = [stub, stubR];
    df.userData.seal = at2(M(merge(lz([[0.17, 167], [0.345, 167], [0.345, 173], [0.17, 173]], 0.01, 48), lz([[0.17, 41], [0.345, 41], [0.345, 47], [0.17, 47]], 0.01, 48)), TC.dark, S), F); gf.add(df.userData.seal); }
  // ===== 機械油泵（輸入軸末端） =====
  const gu = grp('tr.pump'), pi = sub(gu, I, ['機械油泵', 'Oil Pump', '引擎轉，它就跟著轉，把油送到齒輪和馬達。']), EC = 0.023, po = sub(gu, [I[0] + EC, I[1]]);
  pi.add(M(zp(gerotor(8, EC, true), 265, 279, { b: 0.003, holes: [circle(0.098, 0, 0, 24)] }), TC.car)); po.add(M(zp(circle(0.3, 0, 0, 48), 265.4, 279.4, { b: 0.006, holes: [gerotor(8, EC, false)] }), TC.steel2)); gu.add(at2(M(lz([[0.105, 279.5], [0.345, 279.5], [0.345, 281.5], [0.105, 281.5]], 0.004, 48), TC.steel, S), I));
  // ===== 外殼 =====
  const gs = grp('tr.case'), shell = { full: new THREE.Group(), cut: new THREE.Group(), rear: new THREE.Group(), far: new THREE.Group() }; Object.values(shell).forEach(g => gs.add(g)); kit.name(gs, '變速驅動外殼', 'Transaxle Case', '三塊鋁鑄件用螺栓鎖在一起，裡面裝了齒輪、兩顆馬達和油。');
  let ready = false; Promise.all([loadSet('../data/cross-case.js?v=1500'), import('../data/cross-case.js?v=1500')]).then(([cad, mod]) => { const col = { a: castMat('#a4abb3'), b: castMat('#b2b8bf'), c: castMat('#9ca4ad') }; for (const t of ['full', 'cut', 'rear']) for (const p of ['a', 'b', 'c']) { const n = `${t}_${p}`; shell[t].add(M(cad.geometry(n), col[p])); if (mod.GEOS[n + '_s']) shell[t].add(sec(cad.geometry(n + '_s'))); }
    const X = mod.X, scr = (L, a, d) => merge(L.map(([x, y]) => alongZ(PG.bolt(d)).translate(x, y, w(a)))), above = ([x, y]) => (x < I[0] && y > I[1]) || (x >= I[0] && x < C[0] && y > I[1] + (x - I[0]) * Math.tan(aA)) || (x >= C[0] && x < E[0] && y > C[1] + (x - C[0]) * (E[1] - C[1]) / (E[0] - C[0]));
    for (const [t, f] of [['full', () => true], ['cut', p => !above(p)], ['rear', p => p[0] < F[0]]]) shell[t].add(M(merge(scr(X.B1.filter(f), 110, 0.075), scr(X.B2.filter(f), 254, 0.075)), TC.steel, S)); ready = true; shell.far.add(M(cad.geometry('far'), col.b)); kit.changed && kit.changed(); });
  // ===== 變頻器（疊在變速驅動上面，推測） =====
  const gi = grp('hv.inv'), lid = { full: new THREE.Group(), cut: new THREE.Group() }, core = new THREE.Group(), tray = new THREE.Group(), ifar = new THREE.Group(); gi.add(ifar, lid.full, lid.cut, core, tray); const INV = buildInverter(M, S, sec, core, kit);
  Promise.all([loadSet('../data/cross-inv.js?v=1500'), import('../data/cross-inv.js?v=1500')]).then(([cad, mod]) => { const a = castMat('#b0b7be'), b = castMat('#9fa7b0'), bolts = f => merge(mod.X.B.filter(f).map(([x, z]) => PG.alongY(PG.bolt(0.055)).translate(x, 7.1, z)));
    tray.add(M(cad.geometry('bot'), b)); lid.full.add(M(cad.geometry('top'), a), M(bolts(() => true), TC.steel, S)); lid.cut.add(M(cad.geometry('topc'), a), sec(cad.geometry('topc_s')), M(bolts(p => p[0] > -1.35), TC.steel, S)); ifar.add(M(cad.geometry('far'), a)); kit.changed && kit.changed(); });
  const inner = car.children.filter((c, i) => i > 2 && c !== tail);
  return { parts, hand: { I, C, E, F, w, damper: [dm], carrier: [car, pl], sun: [sun], ring: [rng], mg1: [rot.mg1], mg2: [rot.mg2], counter: [ct, pg], diff: [df], half: df.userData.stub, lid: lid.cut, inv: INV, invG: gi }, anchors: { 'half.l': [F[0], F[1], w(189)], 'half.r': [F[0], F[1], w(30)], 'tr.in': [I[0], I[1] + 1.25, w(20)], 'tr.psdL': [I[0], I[1] + 0.7, w(76)], 'tr.mg1L': [I[0] - 0.3, I[1] + 0.62, w(200)], 'tr.mg2L': [E[0], E[1] + 0.6, w(214)], 'tr.counterL': [C[0] - 0.1, C[1] + 0.56, w(75)], 'tr.diffL': [F[0] + 0.7, F[1] - 0.6, w(123)], 'inv.top': [-1.5, 7.6, 1.36], 'inv.dc': [0.4, 6.64, 1.76], 'inv.wIn': [-3.2, 6.62, 0.95], 'inv.wOut': [-3.2, 6.62, 1.75], 'tr.fill': [1.16, 3.05, w(76)], 'tr.drain': [-0.35, 2.16, w(80)], 'mount.tr': [-0.48, 5.15, 2.6], 'tr.rod': [1.15, 2.7, 1.5], 'inv.out': [-1.27, 6.2, w(166)] },
    update(s) {
      const Q = planetPose(MOD.psd, s.ang.mg1, s.ang.e), T = angles(Q.ring, AXIS), h = s.sec || '', open = h[0] === '3' || !!(s.flags && s.flags.cut), near = h[0] === '3' || h[0] === '4', mode = !open ? near ? 'full' : 'far' : h === '3.4' ? 'rear' : 'cut'; for (const k in shell) shell[k].visible = k === mode;
      for (const k of ['tr.damper', 'tr.psd', 'tr.mg1', 'tr.mg2', 'tr.counter', 'tr.diff', 'tr.pump', 'tr.park']) { const on = open || !ready || (h === '4.2' && (k === 'tr.mg1' || k === 'tr.mg2')); parts[k].children.forEach(c => { c.visible = on; }); }
      dm.rotation.z = car.rotation.z = Q.carrier; pi.rotation.z = Q.carrier; po.rotation.z = Q.carrier * 8 / 9; sun.rotation.z = rot.mg1.rotation.z = Q.sun; rng.rotation.z = Q.ring; Q.planets.forEach((q, k) => { planet[k].position.set(q.x, q.y, 0); planet[k].rotation.z = q.rot; }); ct.rotation.z = pg.rotation.z = T.counter; rot.mg2.rotation.z = T.mg2; df.rotation.z = T.diff; { const dl = ((s.ang.wl || 0) - (s.ang.wr || 0)) / 2, u = df.userData; u.stub[0].rotation.z = T.diff + dl; u.stub[1].rotation.z = T.diff - dl; u.sideG[0].rotation.z = dl; u.sideG[1].rotation.z = -dl; u.pinG.forEach(g => { g.rotation.z = PI / 10 - dl * 1.4; }); }   // 轉彎時左右輪轉速不同，行星小齒輪才會自轉
     
      const iv = h === '4.2'; ifar.visible = !near; tray.visible = near; lid.full.visible = near && !iv; lid.cut.visible = core.visible = iv;
      { const v = h !== '3.1'; if (parts['tr.diff'].userData.on !== false) parts['tr.diff'].traverse(m => { if (m.userData.line && m.visible !== v && m.parent.visible) m.visible = v; }); inner.forEach(c => { c.visible = v; }); df.userData.shell[0].parent.visible = v; df.children[1].visible = v; car.userData.pins.forEach(m => { m.visible = v; }); dm.children.forEach((m, i) => { if (i) m.children.forEach(l => { if (l.userData.line && parts['tr.damper'].userData.on !== false) l.visible = v; }); }); if (!v) parts['tr.diff'].children.slice(1, 3).forEach(c => { c.visible = false; }); }   // 3.1 節：包在裡面看不到的不畫
      const o32 = h === '3.2'; if (o32) parts['tr.mg1'].children.forEach(c => { c.visible = false; }); stubS.visible = o32; webR.visible = tail.visible = !o32; car.userData.back.visible = !o32 && h !== '3.1'; psdB.forEach(m => { m.visible = open && !o32; }); const inPsd = o32 || !!(s.flags && s.flags.all); planet.forEach(g => { g.visible = inPsd; }); sunG.visible = ringIn.visible = inPsd; const inDf = h === '3.4' || !!(s.flags && s.flags.all); df.userData.sideG.concat(df.userData.pinG.map(x => x.parent)).forEach(g => { g.visible = inDf; }); leads.forEach(m => { m.visible = open && h === '4.2'; });
      { const u = df.userData, v = h === '3.4'; u.shell[0].visible = open && !v; u.shell[1].visible = v; u.seal.visible = open && !v; }
      const P = s.flags && s.flags.P !== undefined ? s.flags.P : s.mode === 'charge' ? 1 : 0; pawl.rotation.z = 0.12 * (1 - P) - 0.55; cam.position.z = (1 - P) * -0.1;
    } };
}
