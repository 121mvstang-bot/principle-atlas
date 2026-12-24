// 原理圖鑑｜無人機元件頁（圖傳、相機、通訊、控制）共用的實物模型：FPV 四旋翼（實色）、遠處的簡化四旋翼、飛手頭模＋眼鏡、遙控器、樹、房子、草地
// 場景單位：1 = 0.1 m（四旋翼、頭模、遙控器都照實際大小；樹和房子為了入鏡縮小，示意）。機頭與臉朝 +x。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1390';
import * as QM from '../drone/quad-model.js?v=1390';

const TAU = Math.PI * 2, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const { merge, poly, rect, circle, slab, turned, alongY, alongZ, loft, plate } = PG;
export const up = (shape, y0, y1, o = {}) => slab(shape, y0, y1, { b: 0.02, ...o }).rotateX(-Math.PI / 2);   // 俯視形狀 (x, −z) → 立起來的板
export const lat = (pts, c = 0.02, n = 36, o = {}) => alongY(turned(pts, c, { n, ...o }));                     // 車削件，軸 +y
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
const pipe = (pts, r, n = 26, m = 8) => PG.tubeAlong(pts, r, n, m);

// ---------- FPV 四旋翼（quad-model.js），同材質併成一個網格 ----------
// skip(p) → true 不畫；only 顏色替換 paint(p) → '#hex' | null。回傳 { root, props: { M1… }, cam, add }；1 mm = 0.01
export function realQuad(K, { skip = null, paint = null, line = true } = {}) {
  const root = new THREE.Group(), g = new THREE.Group(), props = {}, nodes = { '': g }, by = new Map(), mats = new Map(); root.add(g); g.scale.setScalar(10); g.rotation.y = -Math.PI / 2;
  const cam = nodes.cam = new THREE.Group(); cam.position.set(...QM.DIM.cam.map(v => v / 1000)); g.add(cam);
  for (const [id, [x, z]] of Object.entries(QM.DIM.motor)) { const o = nodes[id] = props[id] = new THREE.Group(); o.position.set(x / 1000, (QM.DIM.prop + 4.4) / 1000, z / 1000); g.add(o); }
  for (const p of QM.parts()) { if (skip && skip(p)) continue; const col = paint && paint(p), k = [p.sys === 'prop' ? p.id : p.cam ? 'cam' : '', col || p.mat, p.line ? 1 : 0].join('|'); if (!by.has(k)) by.set(k, { p, col, l: [] }); by.get(k).l.push(p.geo); }
  for (const [k, { p, col, l }] of by) { const n = k.split('|')[0], mk = col || p.mat; if (!mats.has(mk)) { const m = col ? K.toon(col) : QM.matOf(p); m.envMapIntensity ??= 1; mats.set(mk, m); }
    let geo = merge(l); if (props[n]) geo = geo.clone().translate(...props[n].position.toArray().map(v => -v)); const m = K.M(geo, mats.get(mk), line && p.line); m.userData.mat = p.mat; nodes[n].add(m); }
  return { root, props, cam, g, mats };
}
export const SPIN = QM.DIM.dir;
const TINY = new Set(['steel', 'copper', 'silver', 'dark', 'label', 'ic', 'white', 'gold']);   // 遠處看不到的小件
export const farSkip = p => TINY.has(p.mat) && p.sys !== 'comms' && p.sys !== 'fpv' || p.wire === 1;

// 遠處或半透明用的簡化四旋翼：整架一個網格（約 3k 面），槳另外一個
let LO = null;
export function liteQuad(K, color, { op = 1 } = {}) {
  if (!LO) { const b = [up(poly([[-1.03, -0.14], [-0.9, -0.2], [0.9, -0.2], [1.03, -0.14], [1.03, 0.14], [0.9, 0.2], [-0.9, 0.2], [-1.03, 0.14]], 0.05), 0.06, 0.1, { b: 0 }), up(poly([[-1.03, -0.14], [-0.9, -0.19], [0.9, -0.19], [1.03, -0.14], [1.03, 0.14], [0.9, 0.19], [-0.9, 0.19], [-1.03, 0.14]], 0.05), 0.44, 0.46, { b: 0 }),
      slab(rect(1.32, 0.44, 0.08, 0, 0.7), -0.22, 0.22, { b: 0.03 }), box(0.5, 0.18, 0.34, 0.02, 0.32, 0), box(0.2, 0.2, 0.2, 0.86, 0.27, 0), alongYx(0.075, 0.1, 0.96, 0.27), pipe([[-1.0, 0.34, 0], [-1.35, 0.72, 0.1]], 0.02, 4, 5), new THREE.SphereGeometry(0.09, 10, 7).scale(1, 0.7, 1).translate(-1.4, 0.8, 0.12).toNonIndexed()], pr = [];
    for (const [id, [x, z]] of Object.entries(QM.DIM.motor)) { const X = -z / 100, Z = x / 100, a = Math.atan2(-Z, X), R = Math.hypot(X, Z);
      b.push(up(poly([[0.1, -0.08], [R - 0.3, -0.075], [R - 0.1, -0.16], [R + 0.16, -0.12], [R + 0.16, 0.12], [R - 0.1, 0.16], [R - 0.3, 0.075], [0.1, 0.08]], 0.03), 0, 0.06, { b: 0 }).rotateY(a), lat([[0, 0.06], [0.12, 0.06], [0.16, 0.12], [0.165, 0.25], [0.13, 0.27], [0, 0.28]], 0, 14).translate(X, 0, Z), lat([[0, 0.28], [0.05, 0.28], [0.05, 0.36], [0, 0.37]], 0, 8).translate(X, 0, Z)); pr.push([X, Z]); }
    LO = { body: merge(b), prop: merge(pr.map(([x, z]) => new THREE.CircleGeometry(1.01, 30).rotateX(-Math.PI / 2).translate(x, 0.32, z).toNonIndexed())) }; }
  const g = new THREE.Group(), mat = K.toon(color, op < 1 ? { transparent: true, opacity: op } : {}), m = K.M(LO.body, mat, true, { shadow: op === 1 });
  const d = new THREE.Mesh(LO.prop, new THREE.MeshBasicMaterial({ color: '#8b95a1', transparent: true, opacity: 0.16 * op + 0.04, depthWrite: false, side: THREE.DoubleSide })); g.add(m, d);
  if (op < 1) m.children[0].visible = true; return { root: g, mat, disc: d };
}
const alongYx = (r, l, x, y) => new THREE.CylinderGeometry(r, r, l, 14).rotateZ(Math.PI / 2).translate(x + l / 2, y, 0).toNonIndexed();

// ---------- 飛手：展示用頭模（只有頭形與肩，沒有五官）＋ FPV 眼鏡；站在圓盤腳座上 ----------
export function pilot(K) {
  const root = new THREE.Group(), SK = '#cfc4b4', M = K.M, add = (to, g, c, l = true) => { const m = M(g, c, l); to.add(m); return m; };
  const oval = (y, x0, x1, w, k = 2.3, n = 26) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), q = v => Math.sign(v) * Math.abs(v) ** (2 / k); return [(x0 + x1) / 2 + q(c) * (x1 - x0) / 2, y, q(s) * w]; });
  const steel = K.toon('#c3c9d1'), body = K.plastic('#39424e', { roughness: 0.8 });
  // 腳座與立柱
  add(root, lat([[0, 0], [1.5, 0], [1.5, 0.1, 0.03], [1.36, 0.17], [0.4, 0.23], [0.3, 0.34], [0, 0.34]], 0.03, 56), '#2f363f'); add(root, lat([[0, 0.3], [0.17, 0.3], [0.17, 1.0], [0, 1.0]], 0.02, 24), steel); add(root, lat([[0.17, 0.86], [0.34, 0.86], [0.34, 1.02], [0.17, 1.02]], 0.03, 28), '#4b535e');
  // 肩與頸（外套＋領子）
  add(root, loft([[0.98, -0.76, 0.66, 1.46], [1.02, -0.82, 0.72, 1.52], [1.4, -0.84, 0.76, 1.74], [1.75, -0.82, 0.74, 1.88], [2.05, -0.74, 0.64, 1.86], [2.3, -0.62, 0.5, 1.5], [2.46, -0.52, 0.4, 1.0], [2.58, -0.46, 0.36, 0.68], [2.72, -0.44, 0.36, 0.6]].map(([y, a, b, w]) => oval(y, a, b, w, 2.5, 34)), { fold: 1 }), body);
  add(root, pipe([[0.74, 1.05, 0], [0.78, 1.5, 0], [0.72, 1.95, 0], [0.5, 2.36, 0], [0.4, 2.7, 0]], 0.022, 14, 6), steel, false);
  add(root, loft([[2.6, -0.5, 0.42, 0.66], [2.72, -0.52, 0.42, 0.65], [2.86, -0.52, 0.38, 0.62], [2.88, -0.5, 0.36, 0.6]].map(([y, a, b, w]) => oval(y, a, b, w, 2.4, 34)), { fold: 1 }), K.plastic('#2c343e', { roughness: 0.85 }));
  add(root, merge(...[-1, 1].map(s => pipe([[0.1, 2.36, s * 1.1], [-0.05, 2.1, s * 1.5], [-0.02, 1.7, s * 1.64], [0.0, 1.03, s * 1.5]].map(([x, y, z]) => [x + 0.62, y, z * 0.8]), 0.012, 16, 5))), '#20262d', false);
  const head = new THREE.Group(); head.position.y = 2.6; root.add(head);
  add(head, loft([[0, -0.44, 0.3, 0.5], [0.45, -0.46, 0.34, 0.47], [0.62, -0.5, 0.62, 0.5], [0.78, -0.56, 0.84, 0.56], [1.0, -0.68, 0.92, 0.65], [1.3, -0.8, 0.94, 0.71], [1.6, -0.88, 0.9, 0.745], [1.9, -0.9, 0.88, 0.755], [2.2, -0.86, 0.8, 0.73], [2.45, -0.74, 0.64, 0.63], [2.62, -0.54, 0.42, 0.46], [2.71, -0.3, 0.16, 0.22]].map(([y, a, b, w]) => oval(y, a, b, w, 2.2)), { fold: 1.2 }), K.plastic(SK, { roughness: 0.62 }));
  for (const s of [-1, 1]) add(head, turned([[0, -0.06], [0.2, -0.06], [0.24, 0.05], [0.2, 0.1], [0.1, 0.07], [0, 0.07]], 0.02, { n: 22 }).rotateZ(Math.PI / 2).scale(0.85, 1.35, 1).rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(0, 0, 0).applyMatrix4(new THREE.Matrix4().makeTranslation(-0.04, 1.38, s * 0.74)), K.plastic(SK, { roughness: 0.62 }));
  // 眼鏡：面罩泡棉、機身、前面板、按鈕、散熱縫、頭帶
  const gog = new THREE.Group(); gog.position.set(0.78, 1.62, 0); head.add(gog);
  const plan = (x0, x1, w, r = 0.16) => poly([[x0, -w, -r], [x1 - 0.12, -w * 0.96, -r], [x1, -w * 0.74, -r], [x1, w * 0.74, -r], [x1 - 0.12, w * 0.96, -r], [x0, w, -r]], r);
  add(gog, up(poly([[-0.5, -0.8], [-0.16, -0.86], [0.04, -0.82], [0.04, 0.82], [-0.16, 0.86], [-0.5, 0.8], [-0.18, 0.5], [-0.12, 0], [-0.18, -0.5]], 0.06), -0.42, 0.42, { b: 0.08, seg: 3 }), K.plastic('#23272c', { roughness: 0.95 }));
  add(gog, up(plan(0, 0.62, 0.9), -0.45, 0.45, { b: 0.1, seg: 4 }), K.plastic('#eef1f4', { roughness: 0.36 }));
  add(gog, up(plan(0.18, 0.67, 0.7, 0.12), -0.33, 0.33, { b: 0.05, seg: 2 }), K.plastic('#14181d', { roughness: 0.16, metalness: 0.2 }));
  add(gog, merge(...[-1, 1].flatMap(s => [0, 1, 2, 3].map(i => box(0.045, 0.02, 0.2, 0.16 + i * 0.08, 0.452, s * 0.5)))), '#2a2f36', false);
  add(gog, merge(...[-0.12, 0.05].map(y => alongZ(PG.rod(0.06, 0.88, 0.93, 0.012, { n: 18 })).translate(0.32, y, 0))), '#e8590c', false);
  const band = (y0, y1, e) => { const P = []; for (let i = 0; i <= 30; i++) { const a = -2.2 + i / 30 * 4.4; P.push([-0.84 - Math.cos(a) * (0.93 + e), Math.sin(a) * (0.79 + e)]); } P[0] = [-0.24, -0.84 - e]; P[30] = [-0.24, 0.84 + e]; return P; };
  const S0 = band(0, 0, 0.03), S1 = band(0, 0, 0.075); add(gog, up(new THREE.Shape([...S1, ...S0.slice().reverse()].map(p => new THREE.Vector2(p[0], p[1]))), -0.2, 0.18, { b: 0.012 }), K.plastic('#31363d', { roughness: 0.9 }));
  add(gog, merge(...[-1, 1].map(s => box(0.12, 0.46, 0.05, -0.2, -0.01, s * 0.875))), '#4b535e');
  // 天線座（SMA）在上緣左右
  const sma = z => merge(lat([[0, 0.42], [0.075, 0.42], [0.075, 0.56], [0, 0.56]], 0.01, 6), lat([[0.02, 0.56], [0.055, 0.56], [0.055, 0.66], [0, 0.66]], 0.005, 18)).translate(0.3, 0, z);
  add(gog, merge(sma(0.5), sma(-0.5)), '#d8ab3f', false);
  const gPatch = new THREE.Group(); gPatch.position.set(0.3, 0.6, 0.5); gog.add(gPatch);
  add(gPatch, merge(lat([[0, 0], [0.05, 0], [0.05, 0.2], [0, 0.2]], 0.01, 14), box(0.12, 0.12, 0.12, 0.02, 0.24, 0)), '#23272c', false);
  add(gPatch, plate(rect(0.78, 0.78, 0.12, 0, 0.62), 0.04, 0.16, { b: 0.035, seg: 2 }), '#1c7ed6'); add(gPatch, plate(rect(0.44, 0.44, 0.05, 0, 0.62), 0.158, 0.172, { b: 0 }), '#dfeaf6', false);
  const gOmni = new THREE.Group(); gOmni.position.set(0.3, 0.6, -0.5); gog.add(gOmni);
  add(gOmni, lat([[0, 0], [0.05, 0], [0.05, 0.12], [0.026, 0.16], [0.026, 0.62], [0, 0.62]], 0.006, 14), '#23272c', false);
  const mush = add(gOmni, lat([[0, 0.58], [0.05, 0.58], [0.17, 0.64], [0.19, 0.76], [0.14, 0.85], [0, 0.88]], 0.02, 30), '#1c7ed6');
  const lin = add(gOmni, lat([[0, 0.5], [0.05, 0.5], [0.05, 1.12], [0.036, 1.16], [0, 1.17]], 0.01, 18), '#1c7ed6');
  // 遙控器：吊帶掛在胸前
  const tx = transmitter(K); tx.root.position.set(1.42, 1.5, 0); tx.root.rotation.z = -0.42; root.add(tx.root);
  add(root, merge(...[-1, 1].map(s => pipe([[0.12, 2.7, s * 0.52], [0.55, 2.42, s * 0.5], [0.95, 1.95, s * 0.3], [1.16, 1.66, s * 0.08]], 0.035, 14, 6))), K.plastic('#22262b', { roughness: 0.9 }), false);
  return { root, head, gog, gPatch, gOmni, mush, lin, tx, ant: V3(0.36, 1.2, 0) };
}

// ---------- 遙控器（雙搖桿、開關、螢幕、天線）；面朝 +y、天線端朝 +x，使用者在 −x ----------
export function transmitter(K) {
  const root = new THREE.Group(), add = (g, c, l = true) => { const m = K.M(g, c, l); root.add(m); return m; }, sz = 0.42;
  const out = poly([[-0.62, -0.5, -0.12], [-0.72, -0.86, -0.18], [-0.42, -1.0, -0.2], [0.3, -0.98, -0.24], [0.52, -0.72, -0.2], [0.56, -0.3, -0.1], [0.56, 0.3, -0.1], [0.52, 0.72, -0.2], [0.3, 0.98, -0.24], [-0.42, 1.0, -0.2], [-0.72, 0.86, -0.18], [-0.62, 0.5, -0.12]], 0.1), dish = [-1, 1].map(s => circle(0.255, 0.06, s * sz, 34));
  add(merge(up(out, -0.22, 0.2, { b: 0.08, seg: 3 }), ...[-1, 1].map(s => loft([[-0.1, 0.16], [-0.34, 0.2], [-0.52, 0.15]].map(([y, r]) => PG.ovalSec(r * 2.6, r * 1.6, 16).map(([u, v]) => [-0.3 + u, y, s * 0.8 + v]))))), K.plastic('#2b3037', { roughness: 0.55 }));
  add(up(poly([[-0.46, -0.72], [0.4, -0.72], [0.46, -0.3], [0.46, 0.3], [0.4, 0.72], [-0.46, 0.72]], 0.1), 0.19, 0.235, { b: 0.015, holes: dish }), K.plastic('#454d57', { roughness: 0.4 }));
  add(merge(...[-1, 1].map(s => lat([[0.2, 0.17], [0.25, 0.24], [0.27, 0.25], [0.27, 0.27], [0.23, 0.27], [0.17, 0.2]], 0.005, 34).translate(0.06, 0, -s * sz))), '#c3c9d1');
  const sticks = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(0.06, 0.16, s * sz); root.add(g); g.add(K.M(merge(new THREE.SphereGeometry(0.15, 22, 9, 0, TAU, 0, 1.1).translate(0, 0, 0).toNonIndexed()), K.plastic('#1c2025', { roughness: 0.5 }), false), K.M(merge(lat([[0, 0.1], [0.035, 0.1], [0.03, 0.42], [0, 0.42]], 0.005, 12), lat([[0, 0.4], [0.07, 0.4], [0.075, 0.5], [0.05, 0.52], [0, 0.5]], 0.012, 14)), '#c3c9d1')); return g; });
  add(up(rect(0.3, 0.44, 0.03, -0.27, 0), 0.232, 0.25, { b: 0.004 }), K.plastic('#0f1720', { roughness: 0.12 }), false); add(up(rect(0.22, 0.34, 0.01, -0.27, 0), 0.249, 0.253, { b: 0 }), new THREE.MeshBasicMaterial({ color: '#7fc4e8' }), false);
  add(merge(...[[0.42, 0.62], [0.42, -0.62], [0.42, 0.42], [0.42, -0.42]].map(([x, z]) => merge(lat([[0, 0.2], [0.06, 0.2], [0.06, 0.27], [0.024, 0.28], [0.03, 0.46], [0, 0.47]], 0.006, 12).translate(x, 0, z)))), '#c3c9d1', false);
  add(merge(...[0.16, -0.16].flatMap(z => [0.3, 0.18].map(x => lat([[0, 0.225], [0.04, 0.225], [0.04, 0.265], [0, 0.27]], 0.008, 14).translate(x, 0, z)))), '#e8590c', false);
  add(merge(pipe([[-0.02, 0.24, -0.07], [-0.02, 0.36, 0], [-0.02, 0.24, 0.07]], 0.018, 12, 6)), '#c3c9d1', false);
  const ant = add(merge(alongZ(PG.rod(0.07, -0.12, 0.12, 0.015, { n: 18 })).translate(0.6, 0.02, 0), lat([[0, 0.02], [0.075, 0.02], [0.075, 0.18], [0.05, 0.24], [0.045, 1.25], [0, 1.27]], 0.012, 18).rotateZ(0.05).translate(0.6, 0, 0)), K.plastic('#1b1f24', { roughness: 0.6 }));
  return { root, sticks, ant, tip: V3(0.55, 1.2, 0) };
}

// ---------- 樹、房子、草地 ----------
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function treeGeo(seed = 1, h = 5) {   // { wood, leaf }：分枝的樹幹＋好幾團樹葉
  const R = rng(seed * 7919), k = h / 5, wood = [], leaf = [], trunk = [[0, 0, 0], [0.08 * (R() - 0.5), 0.9, 0.1 * (R() - 0.5)], [0.3 * (R() - 0.5), 1.9, 0.3 * (R() - 0.5)], [0.3 * (R() - 0.5), 3.0, 0.3 * (R() - 0.5)]], top = trunk[3];
  const taper = (pts, r0, r1, n = 7) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), F = c.computeFrenetFrames(6, false); return loft(Array.from({ length: 7 }, (_, i) => { const t = i / 6, p = c.getPointAt(t), r = r0 + (r1 - r0) * t; return Array.from({ length: n }, (_, j) => { const a = j / n * TAU, v = p.clone().addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r); return v.toArray(); }); }), { fold: 1.2 }); };
  wood.push(taper([[0, -0.1, 0], ...trunk.slice(1)], 0.24, 0.1)); for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(), y = 1.5 + i * 0.3, e = [Math.cos(a) * 1.0, y + 0.9, Math.sin(a) * 1.0]; wood.push(taper([[trunk[2][0] * 0.7, y, trunk[2][2] * 0.7], [e[0] * 0.5, y + 0.35, e[2] * 0.5], e], 0.09, 0.035, 5)); }
  const blob = (x, y, z, r) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, d = V3(0, 0, 0); for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const n = d.clone().normalize(), q = 1 + 0.13 * Math.sin(n.x * 7 + seed) * Math.cos(n.z * 6 - seed) + 0.09 * Math.sin(n.y * 11 + n.x * 5 + r * 9); p.setXYZ(i, d.x * q + x, d.y * q * 0.86 + y, d.z * q + z); } return PG.crease(g, 0.9); };
  leaf.push(blob(top[0], 3.9, top[2], 1.15)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R(), r = 0.95 + R() * 0.25; leaf.push(blob(Math.cos(a) * r, 2.75 + R() * 0.8, Math.sin(a) * r, 0.72 + R() * 0.22)); }
  return { wood: merge(wood).scale(k, k, k), leaf: merge(leaf).scale(k, k, k) };
}
export function house(K) {   // 6 × 5 × 7（寬 x、高、長 z）：屋瓦、門窗框、煙囪、基座
  const g = new THREE.Group(), add = (x, c, l = true) => { const m = K.M(x, c, l); g.add(m); return m; }, W = 3, H = 3.4, D = 3.6, wall = K.plastic('#efe6d3', { roughness: 0.9 }), rf = K.plastic('#a8452f', { roughness: 0.7 });
  add(box(W * 2 + 0.4, 0.4, D * 2 + 0.4, 0, 0.1, 0), '#8d949c'); add(slab(poly([[-W, 0.2], [W, 0.2], [W, H], [0, H + 1.9], [-W, H]], 0), -D, D, { b: 0.03 }), wall);
  const th = Math.atan2(1.9, W), L = Math.hypot(W, 1.9) + 0.55, tiles = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9 * L; tiles.push(box(L / 9 + 0.1, 0.13, D * 2 + 0.9).rotateZ(-0.07).translate(t, 0.12, 0).rotateZ(-th).scale(1, 1, 1).translate(0, H + 1.98, 0).rotateY(s > 0 ? 0 : Math.PI)); } add(merge(tiles), rf); add(alongZ(PG.rod(0.17, -D - 0.45, D + 0.45, 0.04, { n: 14 })).translate(0, H + 2.12, 0), rf, false);
  add(merge(box(0.8, 1.8, 0.8, 1.3, H + 1.7, -1.6), box(1, 0.22, 1, 1.3, H + 2.65, -1.6)), K.plastic('#9a5a44', { roughness: 0.9 }));
  const win = (x, y, z, w, h, side) => { const f = merge(box(0.1, h + 0.24, w + 0.24), box(0.2, 0.12, w + 0.5, 0.04, -h / 2 - 0.14, 0)), p = merge(...[-1, 1].flatMap(a => [-1, 1].map(b => box(0.12, h / 2 - 0.07, w / 2 - 0.07, 0.03, a * h / 4, b * w / 4)))); for (const [q, c, l] of [[f, K.plastic('#fbfbf8'), true], [p, K.plastic('#4b6c85', { roughness: 0.15, metalness: 0.3 }), false]]) add((side ? q.clone().rotateY(side) : q).translate(x, y, z), c, l); };
  for (const s of [-1, 1]) { win(-W - 0.02, 2.0, s * 2.1, 1.1, 1.2, Math.PI); win(s * 1.5, 2.1, D + 0.02, 1, 1.2, -Math.PI / 2); }
  add(merge(box(0.14, 2.2, 1.24, -W - 0.02, 1.3, 0)), K.plastic('#fbfbf8')); add(merge(box(0.14, 2.0, 1.0, -W - 0.07, 1.25, 0)), '#3f6b8e', false); add(box(0.9, 0.16, 1.7, -W - 0.5, 0.28, 0), '#a5acb4'); add(new THREE.SphereGeometry(0.06, 10, 8).translate(-W - 0.17, 1.2, 0.36).toNonIndexed(), '#d8ab3f', false);
  return g;
}
export function turf(K, { L = 6, W = 5, D = 0.5, seed = 3 } = {}) {   // 切下來的一塊草地：上面草、下面土
  const g = new THREE.Group(), q0 = PG.soil({ L, W, D, rough: 0.03, nx: Math.round(L * 4), nz: Math.round(W * 4), ny: 4, crumbs: 0, seed }), s = K.M(merge(q0.soil, q0.stones), K.plastic('#8a6a4c', { roughness: 1 })); g.add(s);
  const R = rng(seed * 31 + 7), P = [], n = Math.round(L * W * 26); for (let i = 0; i < n; i++) { const x = (R() - 0.5) * (L - 0.3), z = (R() - 0.5) * (W - 0.3), a = R() * TAU, h = 0.12 + R() * 0.16, w = 0.035, dx = Math.cos(a) * w, dz = Math.sin(a) * w, bx = (R() - 0.5) * 0.12, bz = (R() - 0.5) * 0.12; P.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + bx, h, z + bz); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.computeVertexNormals(); const N = q.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
  const m = new THREE.Mesh(q, K.plastic('#4f7a38', { roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; g.add(m); const top = new THREE.Mesh(up(rect(L - 0.12, W - 0.12, 0.2), 0.0, 0.05, { b: 0.01 }), K.plastic('#56803f', { roughness: 1 })); top.receiveShadow = true; g.add(top); return g;
}

// ---------- 導航衛星：金色隔熱膜的本體、兩片太陽能板（格子、骨架）、朝地面的天線陣列；朝 +z 看地面 ----------
let SAT = null;
export function satellite(K) {
  if (!SAT) { const cells = [], frame = [], rod = (x0, x1, r = 0.045) => new THREE.CylinderGeometry(r, r, x1 - x0, 8).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, 0, 0).toNonIndexed();
    for (const s of [-1, 1]) { for (let p = 0; p < 3; p++) { const x = s * (1.45 + p * 1.02); frame.push(slab(rect(0.98, 1.36, 0.03, x, 0), -0.03, 0.03, { b: 0.01, holes: [] })); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) cells.push(box(0.205, 0.225, 0.01, x - 0.345 + i * 0.23, -0.5 + j * 0.25, 0.036)); } frame.push(s > 0 ? rod(0.6, 1.0) : rod(-1.0, -0.6)); }
    const helix = Array.from({ length: 12 }, (_, i) => { const r = i < 4 ? 0.17 : 0.42, a = i < 4 ? i / 4 * TAU + 0.4 : (i - 4) / 8 * TAU; return alongZ(turned([[0, 0.7], [0.075, 0.7], [0.06, 1.12], [0, 1.16]], 0.01, { n: 10 })).translate(Math.cos(a) * r, Math.sin(a) * r, 0); });
    SAT = { body: slab(rect(1.1, 1.2, 0.08), -0.62, 0.6, { b: 0.05, seg: 2 }), plate: merge(alongZ(PG.rod(0.62, 0.58, 0.72, 0.03, { n: 30 })), alongZ(turned([[0, -1.0], [0.2, -1.0], [0.13, -0.72], [0.18, -0.6], [0, -0.6]], 0.01, { n: 18 }))), helix: merge(helix), frame: merge(frame), cells: merge(cells) }; }
  const g = new THREE.Group(), add = (x, c, l = true) => g.add(K.M(x, c, l, { shadow: false }));
  add(SAT.body, new THREE.MeshStandardMaterial({ color: '#d2a243', metalness: 0.75, roughness: 0.42, envMapIntensity: 1.2 })); add(SAT.plate, '#c3c9d1'); add(SAT.helix, '#f1f3f5', false); add(SAT.frame, '#8d96a3', false); add(SAT.cells, new THREE.MeshStandardMaterial({ color: '#24418f', metalness: 0.35, roughness: 0.22, envMapIntensity: 1.2 }), false);
  return g;
}
// ---------- 地面站：三腳架（頂端在原點、高 h）＋數傳與天線、器材箱上的筆電 ----------
export function groundStation(K, { h = 4.4, col = '#7048e8' } = {}) {
  const g = new THREE.Group(), add = (x, c, l = true, p = g) => { const m = K.M(x, c, l); p.add(m); return m; }, legs = [], clamps = [], feet = [];
  const seg = (a, b, r) => { const d = V3(...b).sub(V3(...a)), L = d.length(); return new THREE.CylinderGeometry(r, r, L, 14).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())).translate(...a).toNonIndexed(); };
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, P = t => [Math.cos(a) * (0.2 + 1.5 * t), -0.3 - (h - 0.3) * t, Math.sin(a) * (0.2 + 1.5 * t)]; legs.push(seg(P(0), P(0.4), 0.115), seg(P(0.4), P(0.72), 0.09), seg(P(0.72), P(0.97), 0.068)); for (const t of [0.4, 0.72]) clamps.push(seg(P(t - 0.03), P(t + 0.02), 0.15)); feet.push(seg(P(0.955), P(0.997), 0.1)); clamps.push(seg([0, -2.0, 0], P(0.42), 0.035)); }
  add(merge(legs), '#2f363f'); add(merge(clamps, lat([[0, -0.52], [0.3, -0.52], [0.36, -0.42], [0.36, -0.2], [0.26, -0.1], [0, -0.1]], 0.03, 28), lat([[0, -2.12], [0.14, -2.12], [0.14, -0.5], [0, -0.5]], 0.02, 18)), '#c3c9d1'); add(merge(feet), '#23272c', false);
  // 雲台頭、數傳盒、天線
  add(merge(lat([[0, -0.1], [0.16, -0.1], [0.16, 0.06], [0.3, 0.1], [0.3, 0.2], [0, 0.2]], 0.02, 26)), '#4b535e'); add(PG.block(0.62, 1.02, 0.26, 0.09, 0.04).translate(0, 0.73, 0), col); add(PG.block(0.42, 0.56, 0.02, 0.04, 0.004).translate(0, 0.72, 0.135), '#eef1f4', false);
  add(lat([[0, 1.24], [0.085, 1.24], [0.085, 1.42], [0, 1.42]], 0.01, 6), '#d8ab3f', false); add(lat([[0, 1.4], [0.12, 1.4], [0.12, 1.56], [0.09, 1.66], [0.09, 1.95], [0.075, 3.3], [0, 3.34]], 0.02, 22), '#23272c');
  // 器材箱＋筆電
  const c = new THREE.Group(); c.position.set(2.7, -h, 1.3); c.rotation.y = -0.5; g.add(c);
  add(up(rect(3.5, 2.5, 0.3), 0.02, 1.05, { b: 0.06, seg: 2 }), K.plastic('#3a4049', { roughness: 0.75 }), true, c); add(up(rect(3.56, 2.56, 0.32), 1.09, 1.42, { b: 0.07, seg: 2 }), K.plastic('#434a54', { roughness: 0.75 }), true, c);
  add(merge(...[-1.0, 1.0].map(x => PG.block(0.34, 0.5, 0.1, 0.05, 0.02).translate(x, 1.06, 1.3)), ...[-0.55, 0.55].map(x => PG.block(0.12, 0.3, 0.16, 0.03, 0.02).translate(x, 0.74, 1.28)), PG.bar([[-0.55, 0.74, 0], [-0.3, 0.62, 0], [0.3, 0.62, 0], [0.55, 0.74, 0]], () => PG.ovalSec(0.14, 0.12, 8), { n: 10 }).translate(0, 0, 1.4)), '#23272c', true, c);
  const lt = new THREE.Group(); lt.position.set(0, 1.47, 0); c.add(lt);
  add(up(rect(2.5, 1.7, 0.1), 0, 0.1, { b: 0.02 }), '#c3c9d1', true, lt); add(merge(...Array.from({ length: 5 }, (_, r) => Array.from({ length: 13 - (r === 4 ? 6 : 0) }, (_, i) => box(r === 4 && i === 3 ? 0.8 : 0.14, 0.02, 0.12, -1.02 + i * 0.17 + (r === 4 ? (i > 3 ? 0.66 : i === 3 ? 0.33 : 0) : 0), 0.105, -0.5 + r * 0.16))).flat(), box(0.8, 0.012, 0.42, 0, 0.102, 0.56)), '#3a424c', false, lt);
  const sc = new THREE.Group(); sc.position.set(0, 0.08, -0.84); sc.rotation.x = -0.32; lt.add(sc); add(slab(rect(2.5, 1.62, 0.1, 0, 0.82), -0.05, 0.03, { b: 0.015 }), '#aeb5bd', true, sc);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const x = cv.getContext('2d'); x.fillStyle = '#10202e'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#24513c'; x.fillRect(0, 26, 176, 134); x.strokeStyle = '#3b7a5c'; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(i * 24 - 20, 26); x.lineTo(i * 24 + 30, 160); x.stroke(); } x.strokeStyle = '#ffd43b'; x.lineWidth = 3; x.beginPath(); x.moveTo(24, 140); x.lineTo(60, 64); x.lineTo(120, 92); x.lineTo(150, 48); x.stroke(); x.fillStyle = '#e8590c'; x.beginPath(); x.arc(120, 92, 6, 0, 7); x.fill(); x.fillStyle = '#4dabf7'; x.fillRect(186, 34, 60, 30); x.fillStyle = '#8d6e4a'; x.fillRect(186, 64, 60, 24); x.fillStyle = '#9fb3c8'; for (let i = 0; i < 4; i++) x.fillRect(186, 100 + i * 13, 26 + (i * 17) % 32, 5); x.fillStyle = '#e9ecef'; x.fillRect(10, 9, 60, 7);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.42), new THREE.MeshBasicMaterial({ map: tex })); s.position.set(0, 0.83, 0.034); sc.add(s);
  add(pipe([[0.32, 0.4, 0.05], [0.7, 0.2, 0.3], [1.0, -1.6, 0.7], [1.3, -h + 0.12, 0.8], [1.6, -h + 0.5, 0.8], [2.1, -h + 1.56, 0.7]], 0.035, 40, 6), '#23272c', false);
  return { root: g, ant: V3(0, 2.4, 0) };
}
export function landingPad(K, r = 1.7) { const g = new THREE.Group(); g.add(K.M(lat([[0, 0], [r, 0], [r, 0.07], [0, 0.07]], 0.02, 56), '#ffd43b')); const ring = K.M(lat([[r * 0.8, 0.066], [r * 0.88, 0.066], [r * 0.88, 0.082], [r * 0.8, 0.082]], 0, 56), '#e8590c', false), H = K.M(merge(box(0.22, 0.02, 1.3, -0.4, 0.075, 0), box(0.22, 0.02, 1.3, 0.4, 0.075, 0), box(0.8, 0.02, 0.22, 0, 0.075, 0)), '#e8590c', false); g.add(ring, H); return g; }
// 混凝土起降台：圓盤＋外圈黃線＋H；頂面 y = 0
export function helipad(K, r = 3) {
  const g = new THREE.Group(), ring = (a, b) => lat([[a * r, 0], [b * r, 0], [b * r, 0.007], [a * r, 0.007]], 0, 84), bx = (w, d, x) => box(w * r, 0.007, d * r, x * r, 0.0035, 0);
  g.add(K.M(lat([[0, -0.16], [r, -0.16], [r, -0.03], [r - 0.03, 0], [0, 0]], 0.01, 84), K.plastic('#8b929b', { roughness: 1, envMapIntensity: 0.4 })), K.M(merge(ring(0.86, 0.9), ring(0.36, 0.385), bx(0.05, 0.34, -0.11), bx(0.05, 0.34, 0.11), bx(0.19, 0.05, 0)), K.plastic('#c98a12', { roughness: 1, envMapIntensity: 0.3 }), false)); return g;
}
