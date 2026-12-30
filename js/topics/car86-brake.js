// 原理圖鑑｜AE86 煞車與踏板：前後都是碟煞，沒有 ABS。踏板三支都在這裡（右駕：離合器、煞車、油門由左到右）。尺寸是推測
import * as THREE from 'three';
import { box, C, clamp, cube, fine, hex, hose, hoseGeo, limb, lx, ly, lz, merge, PG, pipe, shell, solo, V } from './cross-geo.js?v=1460';
import { caliper, disc } from './cross-brake.js?v=1460';
import { F, R } from './car86-rig.js?v=1460';
import { follow, grp } from './car86-chassis.js?v=1460';
export const MC = V(4.0, 6.0, -3.6), PZ = { c: -2.6, b: -3.55, a: -4.55 };
const Z1 = V(0, 0, 1), FD = { R: 1.28, w: 0.2, a: -1.32 }, RD = { R: 1.2, w: 0.1, a: -1.1 };
export function createBrake(kit) {
  const M = (g, c, o) => kit.M(g, c, o), K = {}, build = (D, vent, hub, G, list) => { const d = disc(D.R, D.w, vent), c = caliper(D.R, D.w, d.z0, false);
    for (const [k, s] of list) { const side = grp(G); side.scale.z = s; const kn = grp(side), h = grp(kn); h.position.copy(hub); const spin = grp(h, M(d.ring, C.steel2), fine(M(d.hat, C.cast, { line: false })), ...(d.v ? [fine(M(d.v, C.steel2, { line: false }))] : [])), cal = grp(h); cal.rotation.z = D.a;
      cal.add(fine(M(c.bracket, C.forged))); const slide = grp(cal, M(c.body, C.alu), fine(M(c.outB, C.dark, { line: false })), fine(M(c.steel, C.steel, { line: false })), fine(M(c.outP, C.pad, { line: false }))), ps = grp(cal, fine(M(c.pist, C.steel)), fine(M(c.inB, C.dark, { line: false })), fine(M(c.inP, C.pad, { line: false })));
      kit.name(spin, vent ? '前煞車碟' : '後煞車碟', 'Brake Disc', vent ? '跟著輪子轉，被來令片夾住就慢下來。煞車時重量往前移，前面出的力比較多。' : '後輪煞車時變輕，出的力比前面少。'); kit.name(slide, '卡鉗', 'Caliper', '活塞只在內側，反作用力把整個卡鉗往內拉，外側的來令片也跟著夾上。'); kit.name(ps, '活塞與內側來令片', 'Piston & Pad', '煞車油推活塞，活塞推來令片。');
      K[k] = { kn, spin, slide, ps, s, port: c.port.clone().applyAxisAngle(Z1, D.a).add(hub) }; } };
  build(FD, true, F.hub, kit.group('brake.front'), [['fl', 1], ['fr', -1]]); build(RD, false, V(R.c.x, R.c.y, R.hubZ), kit.group('brake.rear'), [['rl', 1], ['rr', -1]]);
  // ---------- 真空倍力器、主缸、油壺 ----------
  const gm = kit.group('brake.master'), T = (g, dx = 0, dy = 0, dz = 0) => g.translate(MC.x + dx, MC.y + dy, MC.z + dz);
  const boo = T(lx([[0, -1.0], [0.35, -1.0], [0.95, -0.82], [1.08, -0.62], [1.14, -0.5], [1.14, -0.42], [1.05, -0.32], [0.8, -0.05], [0.4, 0.05], [0, 0.05]], 44, 0.03)), cyl = T(merge(lx([[0, -2.9], [0.24, -2.9], [0.3, -2.82], [0.3, -1.2], [0.42, -1.12], [0.42, -0.98], [0, -0.98]], 28, 0.02), box(0.14, 0.4, 1.0, -1.06, 0, 0, 0.1, 0.02), [-2.4, -1.7].map(x => ly([[0.04, 0.24], [0.14, 0.24], [0.14, 0.44], [0.04, 0.44]], 16, 0.01).translate(x, 0, 0))));
  const inG = PG.slab(PG.rect(1.02, 0.56, 0.12), -0.3, 0.3, { b: 0.05 }), out = PG.slab(PG.rect(1.1, 0.64, 0.15), -0.34, 0.34, { b: 0.06, seg: 2 }), cap = merge(ly([[0, 1.04], [0.28, 1.04], [0.31, 1.09], [0.31, 1.22], [0.26, 1.26], [0, 1.26]], 24, 0.015).translate(-2.05, 0, 0), Array.from({ length: 12 }, (_, i) => cube(0.03, 0.12, 0.06, 0.315, 1.155, 0).rotateY(i / 12 * Math.PI * 2).translate(-2.05, 0, 0)));
  gm.add(M(boo, C.dark), M(cyl, C.cast), M(T(shell(out, inG.clone()), -2.05, 0.72), '#dfe3dc', { op: 0.55 }), M(T(cap), C.dark)); const lvl = kit.level(T(inG, -2.05, 0.72), '#d9b45a', MC.y + 0.46, MC.y + 0.98); gm.add(lvl.mesh, M(T(merge([0.58, 0.88].map(y => cube(0.34, 0.025, 0.012, -1.8, y, 0.35)))), C.rubber, { line: false }));
  kit.name(gm.children[0], '真空倍力器', 'Brake Booster', '借引擎進氣的真空幫腳推，踏板才不用踩得那麼重。'); kit.name(gm.children[1], '煞車主缸', 'Master Cylinder', '踏板推裡面的活塞，把煞車油擠到四個輪子。');
  // ---------- 踏板 ----------
  const pad = (w, h) => merge(PG.slab(PG.rect(0.12, h, 0.04), -w / 2, w / 2, { b: 0.03 }), Array.from({ length: 5 }, (_, i) => cube(0.05, 0.045, w * 0.86, 0.07, -h * 0.34 + i * h * 0.17, 0))), P = {};
  const mk = (z, w, h, L, t, en, d) => { const o = grp(gm, M(merge(limb([[0, 0, 0], [-0.05, -L * 0.45, 0], [0.25, -L * 0.85, 0], [0.42, -L, 0]], [[0.3, 0.1], [0.34, 0.1], [0.28, 0.1], [0.24, 0.1]], { up: [1, 0, 0], n: 8 }), lz([[0.07, -0.26], [0.15, -0.26], [0.15, 0.26], [0.07, 0.26]], 18, 0.015)), C.dark), M(pad(w, h).rotateZ(-0.45).translate(0.5, -L - 0.08, 0), C.rubber)); o.position.set(5.2, 6.7, z); kit.name(o, t, en, d); return o; };
  P.c = mk(PZ.c, 0.62, 0.55, 3.2, '離合器踏板', 'Clutch Pedal', '左腳踩。踩下去，引擎和變速箱就分開。'); P.b = mk(PZ.b, 0.72, 0.5, 3.2, '煞車踏板', 'Brake Pedal', '踩下去的力先經過槓桿放大，再推主缸。'); P.a = mk(PZ.a, 0.42, 1.25, 3.0, '油門踏板', 'Accelerator Pedal', '拉一條鋼索，打開引擎上的節氣門。');
  gm.add(solo(M(merge(lz([[0, -4.95], [0.065, -4.95], [0.065, -2.2], [0, -2.2]], 12, 0.01).translate(5.2, 6.7, 0), [-2.25, -3.05, -4.1, -4.9].map(z => PG.slab(PG.poly([[4.35, 7.3], [4.35, 6.0], [4.6, 5.9], [5.45, 6.5], [5.45, 7.0], [5.1, 7.3]], 0.1), z - 0.03, z + 0.03, { b: 0.01 }))), C.steel2))); const push = M(ly([[0, 0], [0.055, 0], [0.055, 1], [0, 1]], 12, 0), C.steel, { line: false }); gm.add(push);
  // 手煞車拉桿：在排檔桿後面，用鋼索拉後輪卡鉗
  const hb = grp(gm, M(merge(limb([[0, 0, 0], [0.9, 0.18, 0], [2.1, 0.42, 0]], [[0.2, 0.16], [0.18, 0.16], [0.18, 0.18]], { n: 6 })), C.dark), M(lx([[0, 1.3], [0.13, 1.3], [0.15, 1.4], [0.15, 2.5], [0.1, 2.58], [0, 2.58]], 20, 0.02).rotateZ(0.2), C.rubber)); hb.position.set(12.2, 4.9, 0.0); kit.name(hb, '手煞車', 'Hand Brake', '用鋼索拉後輪的卡鉗，只煞後輪。');
  // ---------- 油管 ----------
  const gl = kit.group('brake.lines'), r = 0.045, J = { fl: V(1.7, 4.7, 4.4), fr: V(1.7, 4.7, -4.4), r: V(21.6, 4.6, -1.0) }, m0 = [MC.x - 2.4, MC.y - 0.3, MC.z], m1 = [MC.x - 1.7, MC.y - 0.3, MC.z];
  gl.add(M(merge(pipe([m0, [m0[0], m0[1] - 0.5, m0[2] - 0.3], [1.7, 5.0, -4.2], J.fr.toArray()], r, 26, 5), pipe([m0, [m0[0], m0[1] - 0.4, m0[2] + 0.2], [3.2, 5.0, -3.2], [4.3, 4.9, -2.0], [4.4, 4.9, 2.0], [3.0, 4.9, 4.2], J.fl.toArray()], r, 60, 5), pipe([m1, [m1[0], m1[1] - 0.6, m1[2]], [4.3, 3.4, -3.4], [6, 2.35, -3.3], [16.5, 2.35, -3.3], [19.2, 3.2, -2.4], [20.8, 4.5, -1.2], J.r.toArray()], r, 80, 5)), C.steel, { line: false }));
  const axL = M(merge([1, -1].map(s => pipe([[23.6, 3.6, -0.6], [23.75, 3.62, s * 1.6], [23.7, 3.6, s * 5.2], [23.9, 3.7, s * 5.9]], r, 30, 5))), C.steel, { line: false }), axG = grp(gl, axL); kit.name(gl, '煞車油管', 'Brake Lines', '前輪各一條，後面一條接到後軸再分左右。會跳動的地方改用軟管。');
  const HS = ['fl', 'fr', 'r'].map(k => { const m = M(hoseGeo(0.06, 14, 7), C.rubber, { line: false }); m.frustumCulled = false; gl.add(m); return { k, set: hose(m) }; }); let key = '';
  return { K, P, hb, lvl, update(s, st) {
    for (const k of ['fl', 'fr', 'rl', 'rr']) { const o = K[k], f = Math.max(s.hyd || 0, k[0] === 'r' ? s.park : 0), g = 0.026 * (1 - clamp(f * 4)); if (k[0] === 'f') follow(o.kn, st[k].M); else { const S = new THREE.Matrix4().makeScale(1, 1, o.s); follow(o.kn, S.clone().multiply(st.ax.M).multiply(S)); } o.spin.rotation.z = s.ang[k]; o.ps.position.z = -g; o.slide.position.z = g; }
    P.b.rotation.z = -clamp(s.brake) * 0.22; P.c.rotation.z = -(1 - clamp(s.clutch)) * 0.3; P.a.rotation.z = -clamp(s.thr) * 0.26; hb.rotation.z = 0.08 + s.park * 0.42; lvl.set(s.lv.brake); follow(axG, st.ax.M);
    const a = V(MC.x + 0.05, MC.y, MC.z), b = V(-0.02, -0.75, 0).applyAxisAngle(Z1, P.b.rotation.z).add(P.b.position); b.z = MC.z; push.position.copy(a); push.scale.y = a.distanceTo(b); push.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize());
    const kk = [s.susp.fl, s.susp.fr, s.susp.rl, s.susp.rr, s.steer].map(x => x.toFixed(3)).join(); if (kk === key) return; key = kk; for (const { k, set } of HS) { if (k === 'r') { set([J.r, V(22.2, 4.8, -0.9), V(23.0, 4.5, -0.7), st.ax.at(V(23.6, 3.6, -0.6))]); continue; } const o = K[k], p = o.port.clone().applyMatrix4(st[k].M); p.z *= o.s; const j = J[k]; set([j, V(j.x + 0.1, j.y - 0.4, j.z * 1.06), V(1.9, 3.7, o.s * 5.2), V(p.x + 0.2, p.y + 0.25, p.z - o.s * 0.3), p]); } } };
}
