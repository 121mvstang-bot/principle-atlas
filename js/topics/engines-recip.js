// 原理圖鑑｜引擎種類：往復式引擎（單缸、直列、V 型、水平對臥；四行程或二行程）
// 活塞、環、連桿、氣門、彈簧、火星塞、飛輪直接用第 1–4 章那顆單缸引擎的零件（BUILD，有 CAD 就是 CAD），縮小 0.21 倍、轉成曲軸沿 x。
// 幾何都先在 mm 座標（曲軸沿 z、汽缸 +y、進氣 −x）做好，再用 bk() 換到這一章的座標（曲軸沿 x、進氣 +z）。
import * as THREE from 'three';
import { BUILD, COL, u, lathe, halfLathe, sectionCaps, cyl, box, at, merge, extrude } from './engine-parts.js?v=1350';
import { lobeShape, sprocket } from './engine-head.js?v=1350';
import { valveLift } from './engine-core.js?v=1350';
import { TAU, DEG, PH, partKit, gasMat, flow, tube, curve, dirYZ, mod, slider, stroke2, stroke4, T2, G, Q } from './engines-models.js?v=1350';

const SC = Q / 0.05, DECK = 74, CAM = 128, YB = 218;
export const bk = g => { const c = g.clone(); c.rotateY(Math.PI / 2); return c.scale(SC, SC, SC); };
// 圓角多邊形（mm）
const poly = (pts, r = 5) => { const s = new THREE.Shape(), n = pts.length; pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la / 2, lb / 2), P = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], R = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k]; s[i ? 'lineTo' : 'moveTo'](u(P[0]), u(P[1])); s.quadraticCurveTo(u(p[0]), u(p[1]), u(R[0]), u(R[1])); }); s.closePath(); return s; };
export const hole = (s, x, y, r) => { const h = new THREE.Path(); h.absarc(u(x), u(y), u(r), 0, TAU, true); s.holes.push(h); return s; };
const mirror = p => p.concat(p.slice().reverse().map(([x, y]) => [-x, y]));
const hex = (r, h, x, y, z) => at(merge([cyl(r, h, 'y', 6), at(cyl(r * 1.35, 1.4, 'y', 16), 0, -h / 2 + 0.7, 0)]), x, y, z);

// 單缸引擎的零件 → 這一章的座標；同名只轉一次
const store = new Map();
export const cad = name => { const f = BUILD[name], k = store.get(name); if (k && k.f === f) return k.L; const L = f().filter(p => !(p.o && (p.o.ghost || p.o.glass))).map(p => ({ g: bk(p.g), c: p.c, hull: p.o && p.o.hull ? bk(p.o.hull) : null, ol: !(p.o && p.o.outline === false) })); store.set(name, { f, L }); return L; };

// 多缸用的簡化零件（外形相同、面數少）
const lod = {};
const L_ = (k, f) => lod[k] || (lod[k] = f());
const pistonL = () => L_('p', () => bk(merge([lathe([[0, 38], [39.4, 38], [39.4, 33], [36, 33], [36, 31], [39.4, 31], [39.4, 26.5], [36, 26.5], [36, 24.5], [39.4, 24.5], [39.4, 20], [36, 20], [36, 16.6], [39.4, 16.6], [39.4, 13], [30, 13], [0, 16]], { seg: 30 }), ...[0, 1].map(s => lathe([[39.4, 13], [39.4, -20], [36, -20], [36, 13]], { a0: s * Math.PI - 0.92, a1: s * Math.PI + 0.92, seg: 10 })), ...[-1, 1].map(s => at(cyl(14, 9, 'z', 16), 0, 0, s * 17))])));
const ringL = () => L_('r', () => bk(merge([[33, 31], [26.5, 24.5], [20, 16.6]].map(([a, b]) => lathe([[36, b], [40, b], [40, a], [36, a]], { seg: 30 })))));
const rodL = () => L_('d', () => { const b = poly([[-13, 18], [13, 18], [8, 120], [-8, 120]], 1), e = new THREE.Shape(), s = new THREE.Shape(); e.absarc(0, 0, u(31), 0, TAU); hole(e, 0, 0, 21.4); s.absarc(0, u(130), u(16), 0, TAU); hole(s, 0, 130, 10); return bk(merge([extrude(e, 20, { bevel: 1, z: -10, curve: 9 }), extrude(s, 20, { bevel: 1, z: -10, curve: 6 }), extrude(b, 9, { bevel: 1, z: -4.5, curve: 1 }), ...[-1, 1].map(k => at(box(9, 26, 15), k * 32, 0, 0))])); });
const valveL = (x, inl) => L_('v' + x + inl, () => { const r = inl ? 16 : 13.5; return bk(at(lathe([[0, 0], [r, 0], [r, 1.6], [7, 8], [3.2, 22], [3.2, 100], [11, 101], [12.5, 106], [12.5, 114], [0, 114]], { seg: 14 }), x, 0, 0)); });
const springL = x => L_('s' + x, () => { const P = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 4.2 * TAU; P.push(new THREE.Vector3(u(9 * Math.cos(a)), u(1.5 + i / 40 * 23), u(9 * Math.sin(a)))); } return bk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 42, u(1.6), 4).translate(u(x), 0, 0)); });

// 曲柄臂：曲柄銷端圓、另一端展開成扇形平衡重，中間用曲線收
export const webShape = () => { const s = new THREE.Shape(), c = a => [62 * Math.cos(a * DEG), 62 * Math.sin(a * DEG)], [x, y] = c(340); s.moveTo(u(27), u(40)); s.absarc(0, u(40), u(27), 0, Math.PI, false); s.quadraticCurveTo(u(-27), u(6), u(-34), u(-4)); s.quadraticCurveTo(u(-42), u(-15), u(-x), u(y)); s.absarc(0, 0, u(62), 200 * DEG, 340 * DEG, false); s.quadraticCurveTo(u(42), u(-15), u(34), u(-4)); s.quadraticCurveTo(u(27), u(6), u(27), u(40)); return s; };
// 管子：外壁＋內壁＋兩端管口，看進去是深色
const pipe = (P, r, seg = 12) => { const c = curve(P), o = new THREE.TubeGeometry(c, seg, r, 14), i = new THREE.TubeGeometry(c, seg, r * 0.78, 10), L = [o]; { const x = i.index.array; for (let k = 0; k < x.length; k += 3) { const t = x[k]; x[k] = x[k + 1]; x[k + 1] = t; } i.attributes.normal.array.forEach((v, k, a) => { a[k] = -v; }); L.push(i); }
  for (const e of [0, 1]) { const g = new THREE.RingGeometry(r * 0.78, r, 14), t = c.getTangentAt(e).multiplyScalar(e ? 1 : -1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t)); const p = c.getPointAt(e); g.translate(p.x, p.y, p.z); L.push(g); } return merge(L); };
// 正時鏈條：包住兩個鏈輪的環帶
const loop = (r0, x, y, r1, w = 1.8) => { const D = Math.hypot(x, y), t = Math.atan2(y, x), b = Math.acos((r1 - r0) / D), mk = o => { const p = []; for (let i = 0; i <= 24; i++) { const a = t - Math.PI + b + (Math.PI - b) * 2 * i / 24; p.push([x + (r1 + o) * Math.cos(a), y + (r1 + o) * Math.sin(a)]); } for (let i = 0; i <= 14; i++) { const a = t + Math.PI - b + 2 * b * i / 14; p.push([(r0 + o) * Math.cos(a), (r0 + o) * Math.sin(a)]); } return p; };
  const s = new THREE.Shape(), h = new THREE.Path(); mk(w).forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](u(p[0]), u(p[1]))); mk(-w).reverse().forEach((p, i) => h[i ? 'lineTo' : 'moveTo'](u(p[0]), u(p[1]))); s.holes.push(h); return s; };

// spec.cyls：[{ n 缸號, x 缸軸位置（沿曲軸）, a 缸排角（0 = 正上方）, F 點火時的曲軸角（度）, pin 曲柄銷編號, px 曲柄銷中心 x }]
export function recip(kit, spec) {
  const P = partKit(kit), two = spec.stroke === 2, lite = spec.cyls.length > 1, big = spec.cyls.length > 5, vee = spec.cyls.some(c => c.a > 0), M = (g, pk, c, o = {}) => P.M(g, pk, COL[c] || c, big ? { outline: false, ...o } : o);
  const group = new THREE.Group(), crankG = new THREE.Group(); group.add(crankG);
  const cyls = spec.cyls.map(c => ({ ...c, a: c.a * DEG, F: c.F * DEG })), zs = cyls.map(c => c.x / Q), z0 = Math.min(...zs), z1 = Math.max(...zs), n = cyls.length;
  const ghosts = [], solids = [], cutOnly = [], add = (m, list, par = group) => { par.add(m); if (list) list.push(m); return m; };
  const put = (list, par, pk, o = {}) => list.map(p => { const m = M(p.g, pk[p.c] || pk._, p.c, { hull: p.hull, outline: big || o.outline === false ? false : p.ol }); par.add(m); return m; });

  // ---------- 曲軸：主軸頸、曲柄銷、附平衡重的曲柄臂（一次併成一件） ----------
  const pins = {};
  for (const c of cyls) { const phi = mod(c.a + c.F, TAU); (pins[c.pin] = pins[c.pin] || { px: c.px, phi, cs: [] }).cs.push(c);
    if (Math.abs(mod(pins[c.pin].phi - phi + Math.PI, TAU) - Math.PI) > 1e-3) console.warn('engines: 曲柄銷相位不一致', spec.id, c.n); }
  const PL = Object.values(pins).sort((a, b) => a.px - b.px), cg_ = [], half = PL[0].cs.length > 1 ? 23 : 11.5, W = 12, web = webShape(), jz = [];
  const front = z0 - 90, rear = z1 + 86;
  PL.forEach((p, i) => { const z = p.px / Q, L = [at(cyl(21, half * 2 + 3, 'z', lite ? 24 : 36), 0, 40, z)];
    for (const s of [-1, 1]) { const b = z + s * (half + W / 2 + 0.5); L.push(extrude(web, W, { bevel: 1.8, z: b - W / 2, curve: n > 4 ? 9 : lite ? 14 : 20 }), at(cyl(24.5, 1.6, 'z', 20), 0, 40, z + s * (half + 0.2)), at(cyl(27, 2, 'z', 20), 0, 0, b + s * (W / 2 + 0.6))); }
    const e = z - half - W - 0.5, prev = i ? PL[i - 1].px / Q + half + W + 0.5 : null; jz.push(prev == null ? [e - 24, e] : [prev, e]);
    cg_.push(...L.map(g => bk(g).rotateX(p.phi))); });
  { const e = PL[PL.length - 1].px / Q + half + W + 0.5; jz.push([e, e + 24]); }
  const rodZ = (r, a, b, seg = 32) => bk(at(cyl(r, b - a, 'z', seg), 0, 0, (a + b) / 2));
  jz.forEach(([a, b]) => cg_.push(rodZ(23, a - 1, b + 1))); cg_.push(rodZ(13, front - 4, jz[0][0]), rodZ(19, jz[jz.length - 1][1], rear - 14));
  add(M(merge(cg_), 'crank', 'crank'), null, crankG);
  // 前端皮帶盤（有溝）、後端飛輪
  add(M(bk(lathe([[13, -9], [22, -9], [24, -5], [34, -5], [34, -9], [40, -9], [40, -6], [34.5, -1.5], [40, 3], [40, 6], [34, 6], [34, 2], [24, 2], [22, 9], [13, 9]], { seg: 40 }).rotateX(Math.PI / 2).translate(0, 0, u(front))), 'crank', 'steel'), null, crankG);
  add(M(bk(at(merge([cyl(9, 7, 'z', 6), at(cyl(13, 2, 'z', 20), 0, 0, 4)]), 0, 0, front - 12)), 'crank', 'spring', { outline: false }), null, crankG);
  { const k = two ? 1.02 : 1.3; for (const p of cad('fly')) { const m = M(p.g, 'flywheel', p.c, { hull: p.hull, outline: big ? false : p.ol }); m.scale.set(1, k, k); m.position.x = (rear + (two ? -14 : 0)) * Q; crankG.add(m); } }
  // 主軸承座：蓋、螺栓、軸瓦
  { const B = [], S = [], H = [], sh = hole(poly([[-46, -22], [-40, -30], [40, -30], [46, -22], [46, 8], [34, 26], [-34, 26], [-46, 8]], 7), 0, 0, 25.2), sl = new THREE.Shape(); sl.absarc(0, 0, u(25.2), 0, TAU); hole(sl, 0, 0, 23.2);
    for (const [a, b] of jz) { const w = Math.max(6, Math.min(18, b - a - 5)), z = (a + b) / 2; B.push(bk(extrude(sh, w, { bevel: 1, z: z - w / 2, curve: 10 }))); S.push(bk(extrude(sl, w + 1.6, { z: z - w / 2 - 0.8, curve: 10 }))); for (const k of [-1, 1]) H.push(bk(at(cyl(4.4, 5, 'y', 6), k * 36, -32, z))); }
    add(M(merge(B), 'main', 'iron'), cutOnly); add(M(merge(S), 'main', 'brass', { outline: false }), cutOnly); add(M(merge(H), 'main', 'spring', { outline: false }), cutOnly); }

  // ---------- 曲軸箱、油底殼、引擎架 ----------
  const cz0 = z0 - 52, cz1 = z1 + 52, len = cz1 - cz0, gh = (s, a, l, pk, c, o = {}) => add(M(bk(extrude(s, l, { bevel: 1.6, z: a, curve: two ? 24 : 5 })), pk, c, { ghost: true, ...o }), ghosts), ccPk = two ? 'cc2' : 'ccase';
  const ccS = two ? (() => { const s = new THREE.Shape(); s.moveTo(u(92), u(-64)); s.lineTo(u(92), u(-76)); s.lineTo(u(-92), u(-76)); s.lineTo(u(-92), u(-64)); s.lineTo(u(-50), u(-58)); s.absarc(0, 0, u(76), 230 * DEG, -50 * DEG, true); s.lineTo(u(92), u(-64)); return s; })() : poly(mirror([[62, 94], [84, 40], [84, -64], [92, -66], [92, -76]]), 4);
  gh(ccS, two ? -42 : cz0, two ? 84 : len, ccPk, 'iron');
  if (!two) { const pan = poly(mirror([[92, -77.5], [92, -84], [76, -85], [66, -116]]), 7); add(M(bk(extrude(pan, len - 4, { bevel: 1.6, z: cz0 + 2, curve: 5 })), 'pan', 'fly')); add(M(new THREE.PlaneGeometry((len - 16) * Q, 156 * Q).rotateX(-Math.PI / 2).translate((cz0 + cz1) / 2 * Q, -77 * Q, 0), 'oil', '#8a6a2c', { outline: false }), cutOnly); add(M(bk(at(cyl(6, 6, 'x', 6), 72, -100, cz0 + 30)), 'pan', 'steel', { outline: false }));
    const hx = []; for (let z = cz0 + 12; z <= cz1 - 10; z += 24.6) for (const s of [-1, 1]) hx.push(bk(hex(3.6, 5, s * 87, -62, z))); add(M(merge(hx), 'ccase', 'steel', { outline: false }), solids); }
  else { add(M(merge([-1, 1].map(k => bk(extrude(poly([[k * 50, -75.5], [k * 92, -75.5], [k * 92, -64.5], [k * 56, -60]], 3), 84, { bevel: 1.6, z: -42 })))), 'cc2', 'iron')); const hx = []; for (let i = 0; i < 9; i++) { const a = (i / 9 * 250 - 35) * DEG; hx.push(bk(at(cyl(3.4, 4, 'z', 6), 66 * Math.cos(a), 66 * Math.sin(a), -44))); } add(M(merge([bk(at(cyl(60, 5, 'z', 48), 0, 0, -44)), ...hx]), 'cc2', 'steel'), solids); }
  if (!two) { const X = -84, rb = []; for (let z = z0 - 49; z <= z1 + 50; z += 49) for (const k of [-1, 1]) rb.push(at(box(5, 96, 6), k * 86, -14, z)); add(M(merge(rb.map(bk)), 'ccase', 'iron'), solids); if (n > 1) add(M(bk(merge([at(cyl(30, 62, 'x', 36), X - 38, -26, z0 + 60), at(cyl(24, 6, 'x', 36), X - 72, -26, z0 + 60), at(cyl(20, 14, 'x', 28), X - 2, -26, z0 + 60)])), 'filter', 'cam'), solids); }
  const ccGas = two ? new THREE.Mesh(bk(extrude(ccS, 80, { z: -40 })).scale(1, 0.95, 0.95), new THREE.MeshBasicMaterial({ color: PH.in, transparent: true, opacity: 0.25, depthWrite: false })) : null;
  if (ccGas) { ccGas.userData.pk = 'cc2'; group.add(ccGas); }
  { const S = [], zz = two ? [-26, 26] : [cz0 + 22, cz1 - 22]; for (const z of zz) for (const s of [-1, 1]) { const X = s * 96; S.push(at(extrude(poly([[-20, -18], [20, -18], [20, 18], [-20, 18]], 4), 6, { bevel: 0.8, curve: 3 }).rotateX(-Math.PI / 2), X, two ? -83 : -91, z), at(extrude(poly([[-27, -25], [27, -25], [27, 25], [-27, 25]], 5), 7, { bevel: 0.8, curve: 3 }).rotateX(-Math.PI / 2), X, -135, z), at(box(26, 42, 8), X, -108, z), at(box(9, 42, 30), X, -108, z), at(cyl(4, 5, 'y', 6), X + s * 19, -126, z + 16), at(cyl(4, 5, 'y', 6), X + s * 19, -126, z - 16)); } add(M(merge(S.map(bk)), 'stand', 'stand', { outline: !lite })); }

  // 凸輪軸承座：從缸頭長上來的兩支立柱，頂端夾住軸
  const CP = z => [-19.5, 20.5].map(x => bk(extrude(hole(poly([[x - 13, YB + 72], [x + 13, YB + 72], [x + 9, YB + 96], [x + 13, YB + CAM - 8], [x + 13, YB + CAM + 14], [x - 13, YB + CAM + 14], [x - 13, YB + CAM - 8], [x - 9, YB + 96]], 4), x, YB + CAM, 9.6), 10, { z: z - 41.5, curve: 5 })));
  // ---------- 每一排：缸體、缸頭、凸輪軸、正時鏈條、進排氣道 ----------
  const banks = [...new Set(cyls.map(c => c.a))].map((a, bi) => { const B = { a, g: new THREE.Group(), cs: cyls.filter(c => c.a === a) }; B.g.rotation.x = a; group.add(B.g); if (two) return B; const fx = B.fx = vee && a > 0 ? -1 : 1;   // 右排把進排氣左右對調：V 型進氣在夾角中間、對臥進氣朝上
    const zz = B.cs.map(c => c.x / Q), a0 = Math.min(...zz) - 50, l = Math.max(...zz) + 50 - a0, ex = (s, pk, c, list) => { const m = M(bk(extrude(s, l, { bevel: 1.6, z: a0, curve: 6 })), pk, c, list === ghosts ? { ghost: true } : {}); return add(m, list, B.g); };
    ex(poly(mirror([[60, 92], [66, 112], [66, YB - 1]]), 5), 'block', 'iron', solids); ex(poly(mirror([[65, YB + 1], [65, 284], [58, 291]]), 4), 'head', 'head', ghosts); ex(poly(mirror([[62, 292], [62, 299], [55, 300], [55, 350], [42, 372]]), 8), 'cover', 'fly', solids);
    { const rb = []; for (const z of zz) for (const s of [-1, 1]) { rb.push(at(extrude(poly([[0, 100], [5.5, 116], [5.5, 208], [0, 214]], 2), 6, { bevel: 1 }).scale(s, 1, 1), s * 65, 0, z + 46)); } for (const q of rb) if (q.index) q.index = q.index; add(M(merge(rb.map(g => { g.computeVertexNormals(); return bk(g); })), 'block', 'iron', { side: true }), solids, B.g); }
    const pl = [], hx = [], coil = []; for (const z of zz) { for (const s of [-1, 1]) pl.push(at(cyl(13, 4, 'x', 28), s * 66.5, 165, z), at(cyl(9, 5, 'x', 24), s * 66.5, 165, z)); for (const s of [-1, 1]) hx.push(hex(3.4, 5, s * 58.5, 302, z - 24), hex(3.4, 5, s * 58.5, 302, z + 24)); coil.push(at(merge([cyl(12, 9, 'y', 24), at(cyl(7, 8, 'y', 16), 0, 7, 0)]), 0, 376, z)); }
    add(M(merge(pl.map(bk)), 'block', 'steel', { outline: false }), solids, B.g); add(M(merge(hx.map(bk)), 'cover', 'steel', { outline: false }), solids, B.g); add(M(merge(coil.map(bk)), 'plug', 'ring', { outline: false }), solids, B.g); add(M(bk(at(merge([cyl(14, 10, 'y', 28), at(box(24, 5, 6), 0, 7, 0)]), 26, 374, zz[0] - 26)), 'cover', 'ring', { outline: false }), solids, B.g);
    // 凸輪軸：一排一支進氣、一支排氣，凸輪依各缸點火角錯開
    const fz = z0 - 60 - bi * 10, y = YB + CAM, sh = (k, x) => { const g = new THREE.Group(); g.position.set(0, y * Q, -x * Q); B.g.add(g); const s = k === 'in' ? 1 : -1, z9 = Math.max(...zz) + 30;
      const L = [rodZ(7.5, fz - 6, z9, 20), bk(at(sprocket(19.2, 24, 7), 0, 0, fz + 9))].concat(zz.map(z => rodZ(9.5, z - 42, z - 31, 20))); g.add(M(merge(L), 'cam', 'cam'));
      const lo = B.cs.map(c => bk(extrude(lobeShape(k), 13, { z: c.x / Q - 6.5 })).rotateX(s * (c.F / 2 - Math.PI))); g.add(M(merge(lo), 'cam', k === 'in' ? 'vin' : 'vex'));
      if (k === 'in') g.add(M(bk(at(sprocket(34, 36, 7), 0, 0, fz)), 'chain', 'steel')); return g; };
    B.in = sh('in', fx > 0 ? -19.5 : 20.5); B.ex = sh('ex', fx > 0 ? 20.5 : -19.5);
    B.g.add(M(bk(extrude(loop(17, fx > 0 ? -19.5 : 20.5, y, 34), 5.4, { z: fz - 2.7 })), 'chain', 'chain')); crankG.add(M(bk(at(sprocket(17, 18, 7), 0, 0, fz)), 'chain', 'steel'));
    add(M(merge(zz.flatMap(z => CP(z))), 'head', 'head', { outline: false }), cutOnly, B.g);
    const port = (pts, r) => pipe(pts.map(p => [p[0], p[1] * Q, p[2] * Q * fx]), r * Q), IP = [], EP = [], FL = [];
    for (const z of zz) { const X = z * Q; IP.push(port([[X, YB + 8, 20], [X, YB + 22, 25], [X, YB + 40, 44], [X, YB + 48, 66], [X, YB + 50, 104]], 12.5)); EP.push(port([[X, YB + 8, -20.5], [X, YB + 19, -25], [X, YB + 36, -44], [X, YB + 43, -66], [X, YB + 44, -104]], 11));
      for (const [zz_, yy] of [[67 * fx, YB + 48], [-67 * fx, YB + 43]]) FL.push(at(extrude(hole(poly([[-24, -9], [-9, -19], [9, -19], [24, -9], [24, 9], [9, 19], [-9, 19], [-24, 9]], 5), 0, 0, 12), 6, { z: -3, curve: 4 }), z, yy, zz_), ...[-1, 1].map(s => at(cyl(3.6, 5, 'z', 6), z + s * 18, yy, zz_ + Math.sign(zz_) * 5))); }
    const FG = merge(FL).scale(SC, SC, SC); B.g.add(M(FG, 'head', 'steel', { outline: false })); B.g.add(M(merge(IP), 'inport', 'vin', { outline: false })); B.g.add(M(merge(EP), 'export', 'vex', { outline: false })); return B; });

  // ---------- 每一缸 ----------
  const units = [], flows = [], labels = [], PK = { _: 'piston', ring: 'ring1' };
  const sl0 = two ? 82 : 86, fins = []; if (two) for (let y = 160; y < 212; y += 9) fins.push([47, y], [67, y + 1], [67, y + 3], [47, y + 4]);
  const prof = two ? [[40.6, sl0], [47, sl0], ...fins, [47, 214], [58, 214], [58, YB], [40.6, YB]] : [[40.6, sl0], [46, sl0], [47, sl0 + 1.5], [47, 208], [48.4, 209], [48.4, YB], [40.6, YB]], seg = lite ? 20 : 32;
  const sleeve = [[bk(halfLathe(prof, { seg })), 'iron', {}], [bk(lathe([[40.6, sl0], [40.6, YB], [40, YB], [40, sl0]], { a0: 0, a1: Math.PI, seg })), 'bore', { outline: false }], [bk(sectionCaps(prof)), 'sec', { section: true }]];
  if (n > 6) sleeve.splice(1, 1);
  for (const g of sleeve) g[0].rotateY(-Math.PI / 2);   // 開口朝 +z，再由 update 轉向鏡頭
  for (const c of cyls) {
    const fx = vee && c.a > 0 ? -1 : 1, U = { c }, cg = new THREE.Group(); cg.position.x = c.x; cg.rotation.x = c.a; group.add(cg); U.g = cg;
    const pg = new THREE.Group(); cg.add(pg); U.piston = pg; cutOnly.push(pg);
    if (lite) { pg.add(M(pistonL(), 'piston', 'alu'), M(ringL(), 'ring1', 'ring', { outline: false })); } else { put(cad(two ? 'piston2' : 'piston'), pg, PK); put(cad('rings'), pg, { _: 'ring1' }, { outline: false }); put(cad('pin'), pg, PK, { outline: false }); }
    const ln = new THREE.Group(); for (const [g, col, o] of sleeve) ln.add(M(g, 'liner', col, o)); cg.add(ln); U.liner = ln; cutOnly.push(ln);
    // 汽缸內氣體、火星塞、火花
    const gm = gasMat(PH.in); gm.userData.pk = 'gas'; const gas = new THREE.Mesh(new THREE.CylinderGeometry(39.4 * Q, 39.4 * Q, 1, 28).translate(0, 0.5, 0), gm); gas.userData.pk = 'gas'; cg.add(gas); U.gas = gas; U.gmat = gm; cutOnly.push(gas);
    const px = two ? 0 : -12.5 * Q; if (!lite) { const g = new THREE.Group(); g.position.set(px, G.hb, 0); put(cad('plug'), g, { _: 'plug' }); cg.add(g); if (!two) cutOnly.push(g); } else cg.add(M(L_('plug', () => bk(merge([at(cyl(6.6, 22, 'y', 12), 0, 11, 0), at(cyl(10, 9, 'y', 6), 0, 26, 0), at(lathe([[0, 31], [6, 31], [6, 36], [4.6, 39], [5.6, 42], [4.6, 45], [5.6, 48], [4.6, 51], [4.2, 60], [2.6, 61], [2.6, 68], [0, 68]], { seg: 12 }), 0, 0, 0)]))).clone().translate(px, G.hb, 0), 'plug', 'plug', { outline: false }));
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe066' })); sp.position.set(px, G.hb - 0.05, 0); sp.raycast = () => {}; cg.add(sp); U.spark = sp;
    if (!two) {
      U.valves = [['vin', fx > 0 ? -19.5 : 20.5], ['vex', fx > 0 ? 20.5 : -19.5]].map(([k, x]) => { const g = new THREE.Group(); cg.add(g); cutOnly.push(g); if (lite) g.add(M(valveL(x, k === 'vin'), k, k)); else put(cad(k), g, { _: k }); return g; });
      U.spr = [['sprI', fx > 0 ? -19.5 : 20.5], ['sprE', fx > 0 ? 20.5 : -19.5]].map(([k, x]) => { const g = new THREE.Group(); g.position.y = (YB + DECK) * Q; cg.add(g); cutOnly.push(g); g.add(M(lite ? springL(x) : cad(k)[0].g, 'spr', 'spring', { outline: false })); return g; });
      const nf = n > 4 ? 4 : 6, y = v => (YB + v) * Q, Z = p => p.map(q => [q[0], q[1], q[2] * fx]); U.fin = flow(cg, curve(Z([[0, y(50), 1.2], [0, y(50), 0.9], [0, y(6), 0.42], [0, y(-14), 0.24], [0, y(-34), 0.05]])), '#1971c2', nf); U.fex = flow(cg, curve(Z([[0, y(-34), -0.05], [0, y(-14), -0.24], [0, y(6), -0.42], [0, y(44), -0.9], [0, y(44), -1.3]])), '#495057', nf); flows.push(U.fin, U.fex);
    } else {
      // 二行程：排氣口（−z）、進氣口（−z 下方，活塞裙部控制）、掃氣道（+z）；缸頭帶散熱片
      const ye = slider(T2.epo * DEG) + G.CH, yb = G.L - G.r + G.CH, yt = slider(T2.tpo * DEG) + G.CH, ym = (ye + yb) / 2, inY = 1.0;
      const hp = [[7.4, YB]]; hp.push([58, YB], [58, YB + 8]); for (let y = YB + 12; y < YB + 40; y += 9) hp.push([30, y - 2], [60, y], [60, y + 3], [30, y + 5]); hp.push([24, YB + 44], [7.4, YB + 44]);
      add(M(bk(lathe(hp, { seg: 48 })), 'head', 'alu', { ghost: true }), ghosts, cg); add(M(bk(lathe(prof, { seg: 56 })), 'liner', 'iron'), solids, cg);
      add(M(merge([0, 1, 2, 3].map(i => { const a = (i + 0.5) * Math.PI / 2; return bk(hex(4.6, 7, 53 * Math.cos(a), YB + 48, 53 * Math.sin(a))); })), 'head', 'steel', { outline: false }), solids, cg);
      const pp = (p, r, pk, col) => cg.add(M(pipe(p, r), pk, col, { outline: false })), fl = (y, z, r) => cg.add(M(at(extrude(hole(poly([[-r - 12, -r * 0.7], [0, -r - 8], [r + 12, -r * 0.7], [r + 12, r * 0.7], [0, r + 8], [-r - 12, r * 0.7]], 6), 0, 0, r - 1), 6, { bevel: 0.8, z: -3 }), 0, y / Q, z / Q).scale(SC, SC, SC), 'ex2', 'steel', { outline: false }));
      pp([[0, ym, -0.44], [0, ym - 0.03, -0.8], [0, ym - 0.2, -1.25]], (ye - yb) / 2, 'ex2', 'vex'); fl(ym, -0.56, 13); cg.add(M(bk(lathe([[0, -32], [14, -32], [24, -28], [26, -22], [26, 22], [24, 28], [14, 32], [0, 32]], { seg: 32 }).rotateX(Math.PI / 2).rotateY(Math.PI / 2)).translate(0, ym - 0.26, -1.42), 'muff', 'fly'));
      pp([[0, inY, -0.44], [0, inY - 0.02, -0.85], [0, inY + 0.03, -1.3]], 0.085, 'in2', 'vin'); fl(inY, -0.54, 9.5);
      const trPts = [[0, 0.35, 0.6], [0, 0.8, 0.68], [0, yt - 0.1, 0.68], [0, (yt + yb) / 2, 0.44]]; pp(trPts, 0.075, 'tr2', '#74c0fc');
      U.fin = flow(cg, curve([[0, inY + 0.03, -1.5], [0, inY, -0.6], [0, 0.75, -0.3], [0, 0.35, 0]]), '#1971c2', 6); U.ftr = flow(cg, curve([[0, 0.25, 0.4], [0, 0.6, 0.2], [0, yt - 0.02, 0.5], [0, yt + 0.2, 0.1], [0, yt + 0.4, -0.1]]), '#1971c2', 7);
      U.fex = flow(cg, curve([[0, yt + 0.3, -0.1], [0, ym, -0.5], [0, ym - 0.03, -0.9], [0, ym - 0.42, -1.75], [0, ym - 0.5, -2.1]]), '#495057', 6); flows.push(U.fin, U.ftr, U.fex);
    }
    const rg = new THREE.Group(); group.add(rg); U.rod = rg; cutOnly.push(rg); rg.position.x = c.x; if (lite) rg.add(M(rodL(), 'rod', 'rod')); else put(cad('rod'), rg, { _: 'rod' }, {});
    const an = new THREE.Object3D(); an.position.y = two ? G.hb + 0.8 : (YB + CAM + 42) * Q; cg.add(an); labels.push({ obj: an, text: String(c.n) });
    units.push(U);
  }
  let cut = true;
  function setCut(on) { cut = on; for (const m of solids) m.visible = !on; for (const m of cutOnly) m.visible = on;
    for (const g of ghosts) { g.material.opacity = on ? 0.13 : 1; g.material.depthWrite = !on; g.castShadow = g.receiveShadow = !on; g.children.forEach(o => { o.visible = !on; }); g.userData.ghost = on; } if (ccGas) ccGas.visible = on; }
  const tmpC = new THREE.Color(), pc = new THREE.Color(PH.pow), pc2 = new THREE.Color('#ffc078'), camLocal = new THREE.Vector3(), cycle = two ? TAU : 2 * TAU;
  function update(th, dt, camera) {
    crankG.rotation.x = th; let ccFill = 0; for (const B of banks) if (B.in) { B.in.rotation.x = -th / 2; B.ex.rotation.x = th / 2; }
    for (const U of units) { const c = U.c, phi = mod(c.a + c.F, TAU), ps = th + phi - c.a, sv = slider(ps); U.piston.position.y = sv;
      const crown = sv + G.CH; U.gas.position.y = crown; U.gas.scale.y = Math.max(0.02, G.hb - crown);
      const cyc = mod(th - c.F, cycle), dd = cyc / DEG, ph = two ? stroke2(cyc) : stroke4(cyc);
      if (ph === 'pow') U.gmat.color.copy(tmpC.copy(pc).lerp(pc2, Math.min(1, dd / (two ? T2.epo : 180)))); else U.gmat.color.set(PH[ph]);
      U.spark.visible = cut && (dd > (two ? 350 : 710) || dd < 14);
      const pinP = dirYZ(th + phi).multiplyScalar(G.r), wr = dirYZ(c.a).multiplyScalar(sv); U.rod.position.set(c.x, pinP.y, pinP.z); U.rod.rotation.x = Math.atan2(wr.z - pinP.z, wr.y - pinP.y);
      if (!two) { const l = valveLift(mod(dd + 360, 720)), L = [l.in * 1000, l.ex * 1000]; for (const i of [0, 1]) { U.valves[i].position.y = (YB - L[i]) * Q; U.spr[i].scale.y = (26 - L[i]) / 26; } U.fin.on = cut && L[0] > 1.4; U.fex.on = cut && L[1] > 1.4; }
      else { U.fex.on = cut && dd > T2.epo && dd < 360 - T2.epo; U.ftr.on = cut && dd > T2.tpo && dd < 360 - T2.tpo; U.fin.on = cut && (dd > 300 || dd < 60); ccFill = Math.max(0, Math.cos(ps)); }   // 活塞越下方，曲軸箱裡的混合氣被壓得越密（示意）
      if (cut && camera) { camLocal.copy(camera.position); U.g.worldToLocal(camLocal); U.liner.rotation.y = Math.atan2(camLocal.x, camLocal.z); } }
    if (ccGas) ccGas.material.opacity = 0.18 + 0.22 * (1 - ccFill);
    for (const f of flows) f.tick(dt, 1);
  }
  setCut(true); update(0, 0);
  // 時序圖：每缸一列（依點火順序）
  const order = spec.order || cyls.map(c => c.n), rows = order.map(k => ({ label: '' + k, c: cyls.find(c => c.n === k) })); if (two) rows.push({ label: '曲軸箱', cc: true, c: cyls[0] });
  const phaseAt = (row, th) => { const cyc = mod(th - row.c.F, cycle), d = cyc / DEG; if (row.cc) return d > 300 || d < 60 ? 'in' : d < T2.tpo ? 'comp' : d < 360 - T2.tpo ? 'scav' : 'idle'; return two ? stroke2(cyc) : stroke4(cyc); };
  return { group, update, setCut, rows, phaseAt, span: two ? 360 : 720, labels: n > 1 ? labels : [], cyls, pins, legend: two ? ['pow', 'ex', 'scav', 'comp', 'in'] : ['in', 'comp', 'pow', 'ex'], bounds: new THREE.Box3().setFromObject(group), mats: P.mats };
}
