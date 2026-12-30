// 原理圖鑑｜Corolla Cross 電動助力轉向：方向盤、柱式馬達與蝸桿、萬向接頭、齒條。沒有任何油壓零件。馬達裝在轉向柱上是推測
import * as THREE from 'three';
import { C, PG, TAU, V, bellows, box, clamp, cube, fine, hex, limb, lx, ly, lz, merge } from './cross-geo.js?v=1460';
import { F } from './cross-rig.js?v=1460';
import { grp } from './cross-susp.js?v=1460';
const UP = V(0, 1, 0), q = d => new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
export const COL = { w: V(9.7, 9.35, 3.75), u1: V(5.7, 7.5, 3.75), u2: V(3.25, 4.25, 2.85), pin: V(2.4, 3.2, 2.35) };
const fork = (r, up) => merge([-1, 1].map(s => box(r * 0.8, r * 1.7, r * 0.42, 0, r * 0.75, s * r * 0.82, r * 0.3, 0.01)), ly([[0, r * 1.4], [r * 1.05, r * 1.4], [r * 0.8, r * 2.3], [0, r * 2.3]], 16, 0.01)).rotateY(up ? Math.PI / 2 : 0);
export function createSteer(kit) {
  const gc = kit.group('steer.col'), gr = kit.group('steer.rack'), M = (g, c, o) => kit.M(g, c, o), d = COL.w.clone().sub(COL.u1).normalize(), L = COL.w.distanceTo(COL.u1), at = u => COL.u1.clone().addScaledVector(d, u);
  // 沿轉向柱軸線的座標：+y 朝駕駛，原點在上萬向接頭
  const fix = grp(gc), rot = grp(gc); for (const g of [fix, rot]) { g.position.copy(COL.u1); g.quaternion.copy(q(d)); }
  const R0 = 1.86, rim = new THREE.TorusGeometry(R0, 0.155, 9, 44).rotateX(Math.PI / 2).translate(0, L, 0), T = (a, r, y) => [Math.sin(a) * r, L + y, Math.cos(a) * r];
  // 盤面朝駕駛；下方一支、左右各一支輻
  const dn = Math.PI * 1.5, spokes = merge([0, Math.PI, dn].map(a => limb([T(a, 0.5, -0.2), T(a, 1.1, -0.12), T(a, R0, 0)], [[0.12, a === dn ? 0.42 : 0.6], [0.1, 0.34], [0.12, 0.4]], { up: [0, 1, 0] })));
  const pad = PG.slab(PG.rect(1.35, 1.15, 0.36), 0, 0.3, { b: 0.09, seg: 3 }).rotateX(-Math.PI / 2).translate(0.12, L - 0.18, 0);
  rot.add(M(rim, C.rubber), M(merge(spokes, ly([[0, L - 0.55], [0.34, L - 0.55], [0.5, L - 0.2], [0, L - 0.2]], 24, 0.03)), C.dark), M(pad, C.rubber), M(ly([[0, 0.1], [0.11, 0.1], [0.11, L - 0.5], [0, L - 0.5]], 16, 0.01), C.steel));
  // 蝸輪在柱上（黃銅色），蝸桿接馬達
  const yw = 1.02, wg = M(PG.alongY(PG.plate(PG.teeth(36, 0.5, 0.57, 0.4, 0.5, 1), -0.11, 0.11, { b: 0.015, holes: [PG.circle(0.11, 0, 0, 16)] })).translate(0, yw, 0), C.brass, { line: false }); rot.add(fine(wg));
  const worm = M(merge(lz([[0, -0.75], [0.08, -0.75], [0.08, 0.75], [0, 0.75]], 14, 0.01), lz([[0, -0.42], ...Array.from({ length: 9 }, (_, i) => [[0.09, -0.42 + i * 0.094], [0.14, -0.38 + i * 0.094]]).flat(), [0.09, 0.43], [0, 0.43]], 12, 0)), C.steel, { line: false }); fine(worm).position.set(-0.68, yw, 0); fix.add(worm);
  const hOut = merge(ly([[0.17, yw - 0.3], [0.68, yw - 0.3], [0.72, yw - 0.2], [0.72, yw + 0.24], [0.62, yw + 0.32], [0.34, yw + 0.4], [0.34, 3.3], [0.17, 3.3], [0.17, yw + 0.24], [0.62, yw + 0.2], [0.62, yw - 0.2], [0.17, yw - 0.2]], 36, 0.02, { a0: -0.55, a1: Math.PI * 1.32 }));
  const motor = merge(lz([[0, 0.62], [0.24, 0.62], [0.3, 0.7], [0.44, 0.74], [0.48, 0.82], [0.48, 1.7], [0.42, 1.78], [0, 1.78]], 30, 0.02).translate(-0.68, yw, 0), Array.from({ length: 10 }, (_, i) => cube(0.05, 0.03, 0.8, 0, 0.485, 1.26).rotateZ(i / 10 * TAU).translate(-0.68, yw, 0)));
  const ecu = merge(box(0.95, 0.9, 0.34, -0.68, yw, 2.0, 0.08, 0.03), [0, 1, 2, 3, 4].map(i => cube(0.05, 0.8, 0.07, -1.02 + i * 0.17, yw, 2.2)));
  fix.add(M(hOut, C.cast), M(motor, C.steel2), M(ecu, C.dark), M(merge(ly([[0.12, 3.25], [0.26, 3.25], [0.26, L - 0.7], [0.12, L - 0.7]], 22, 0.02), box(0.7, 0.5, 0.9, 0, 2.9, 0, 0.08, 0.03)), C.dark));
  // 固定座：上下兩處鎖在儀表橫樑
  fix.add(M(merge([1.9, 3.1].map(y => merge(box(0.12, 0.5, 1.5, 0.42, y, 0, 0.05, 0.02), [-0.55, 0.55].map(z => hex([0.48, y, z], [1, 0, 0], 0.17))))), C.steel2));
  // 中間軸與兩個十字接頭
  const mid = grp(gc), dm = COL.u1.clone().sub(COL.u2), Lm = dm.length(); mid.position.copy(COL.u2); mid.quaternion.copy(q(dm)); mid.add(M(merge(fork(0.2, true), fork(0.2, false).rotateX(Math.PI).translate(0, Lm, 0), ly([[0, 0.4], [0.11, 0.4], [0.11, Lm * 0.62], [0, Lm * 0.62]], 14, 0.01), ly([[0.1, Lm * 0.5], [0.17, Lm * 0.5], [0.17, Lm - 0.4], [0.1, Lm - 0.4]], 18, 0.02)), C.steel));
  const cross = () => merge(lz([[0, -0.2], [0.06, -0.2], [0.06, 0.2], [0, 0.2]], 10, 0.01), lx([[0, -0.2], [0.06, -0.2], [0.06, 0.2], [0, 0.2]], 10, 0.01));
  const pinG = grp(gr), dp = COL.u2.clone().sub(COL.pin), Lp = dp.length(); pinG.position.copy(COL.pin); pinG.quaternion.copy(q(dp));
  pinG.add(M(merge(fork(0.2, false).rotateX(Math.PI).translate(0, Lp, 0), ly([[0, -0.3], [0.05, -0.3], [0.05, -0.18], [0.09, -0.18], [0.09, 0.22], [0.075, 0.22], [0.075, Lp - 0.35], [0, Lp - 0.35]], 14, 0.005), PG.alongY(PG.plate(PG.teeth(7, 0.068, 0.108, 0.3, 0.55), -0.18, 0.2, { b: 0.008 }))), C.brass));
  for (const p of [COL.u1, COL.u2]) { const m = M(cross(), C.steel2, { line: false }); m.position.copy(p); gc.add(fine(m)); }
  rot.add(M(fork(0.2, false), C.steel));
  // 齒條與外殼（小齒輪一段開窗）
  const zt = 0.0747, N = 26, teeth = Array.from({ length: N }, (_, i) => { const z = 2.35 + (i - (N - 1) / 2) * zt; return PG.loft([[-0.09, z], [0.09, z]].map(([x]) => [[x, 0.1, z - 0.031], [x, 0.1, z + 0.031], [x, 0.155, z + 0.013], [x, 0.155, z - 0.013]]), { fold: 0.3 }); });
  const rack = grp(gr, M(merge(lz([[0, -3.35], [0.12, -3.35], [0.12, 3.35], [0, 3.35]], 18, 0.01), ...teeth), C.steel)); rack.position.set(F.rack.x, F.rack.y, 0);
  const tb = (a, b) => lz([[0.13, a], [0.215, a], [0.215, b], [0.13, b]], 26, 0.02), open = lz([[0.14, 1.65], [0.235, 1.65], [0.235, 3.02], [0.14, 3.02]], 32, 0.01, { a0: Math.PI * 0.62, a1: Math.PI * 1.75 });
  const hs = merge(tb(-3.05, 1.66), tb(2.98, 3.1), open, [-3.0, 1.62, 2.98].map(z => lz([[0.2, z - 0.05], [0.27, z - 0.05], [0.27, z + 0.05], [0.2, z + 0.05]], 26, 0.015))).translate(F.rack.x, F.rack.y, 0), foot = merge([-2.55, 1.35].map(z => merge(limb([[F.rack.x + 0.1, 3.12, z], [F.rack.x + 0.45, 2.98, z], [F.rack.x + 0.62, 2.9, z]], [[0.26, 0.36], [0.2, 0.36], [0.2, 0.4]]), limb([[F.rack.x - 0.1, 3.12, z], [F.rack.x - 0.45, 2.98, z], [F.rack.x - 0.62, 2.9, z]], [[0.26, 0.36], [0.2, 0.36], [0.2, 0.4]]))));
  const collar = ly([[0.12, 0.3], [0.24, 0.3], [0.24, 0.52], [0.16, 0.6], [0.12, 0.6]], 24, 0.02).applyQuaternion(q(dp)).translate(COL.pin.x, COL.pin.y, COL.pin.z);
  gr.add(M(merge(hs, foot, collar), C.cast), M(merge([-2.55, 1.35].flatMap(z => [-0.6, 0.6].map(x => hex([F.rack.x + x, 2.99, z], [0, 1, 0], 0.18)))), C.steel2, { line: false }));
  kit.name(rot, '方向盤與轉向柱', 'Steering column', '方向盤轉動，柱上的扭力感測器先量出你用了多少力，再決定馬達幫多少。'); kit.name(fix, '轉向馬達與蝸輪', 'EPS motor', '馬達帶蝸桿推柱上的蝸輪，直接幫忙轉軸，不需要油泵、油壺和方向機油。'); kit.name(rack, '齒條', 'Rack', '小齒輪把轉動變成左右移動，方向盤一圈約推 52 mm（估計值）。'); kit.name(pinG, '小齒輪', 'Pinion', '接在轉向軸最下端，和齒條嚙合。');
  // 橫拉桿、球接頭、伸縮防塵套
  const TL = F.tie.distanceTo(F.rack), tie = {}, bG = bellows(0.25, 0.13, 1, 7, 20, 0.02), rodG = ly([[0, 0], [0.09, 0], [0.09, TL - 0.75], [0.075, TL - 0.7], [0.075, TL - 0.2], [0, TL - 0.2]], 14, 0.01), endG = merge(ly([[0.07, TL - 0.72], [0.12, TL - 0.72], [0.12, TL - 0.2], [0.07, TL - 0.2]], 6, 0.01), PG.alongY(PG.nut(0.15, 0)).translate(0, TL - 0.86, 0));
  for (const [k, s] of [['fl', 1], ['fr', -1]]) { const side = grp(gr); side.scale.z = s; const rod = grp(side, M(merge(rodG, endG, new THREE.SphereGeometry(0.13, 14, 10)), C.steel)), boot = M(bG, C.rubber); side.add(boot);
    const end = M(merge(ly([[0, -0.16], [0.16, -0.16], [0.19, -0.08], [0.19, 0.1], [0.13, 0.17], [0, 0.17]], 20, 0.015), ly([[0, 0.1], [0.06, 0.1], [0.06, 0.62], [0, 0.62]], 12, 0.005).rotateX(Math.PI), PG.alongY(PG.nut(0.12, 0.05)).rotateX(Math.PI).translate(0, -0.16, 0)), C.steel2); side.add(end); kit.name(rod, '橫拉桿', 'Tie rod', '把齒條的左右移動傳到轉向節後方的短臂，長度可調，用來校正前束。'); tie[k] = { rod, boot, end }; }
  const hEnd = V(F.rack.x, F.rack.y, 3.08), z1 = V(0, 0, 1);
  return { rot, fix, update(s, st) { const a = clamp(s.steer, -F.lock, F.lock) * Math.PI / 180; rot.rotation.set(0, 0, 0); rot.quaternion.copy(q(d)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, a)); mid.quaternion.copy(q(dm)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, a)); pinG.quaternion.copy(q(dp)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, a)); worm.rotation.z = a * 18;
    rack.position.z = -clamp(s.steer, -F.lock, F.lock) / 360 * F.perRev;
    for (const k of ['fl', 'fr']) { const o = tie[k], c = st[k], v = c.tie.clone().sub(c.rack).normalize(); o.rod.position.copy(c.rack); o.rod.quaternion.copy(q(v)); o.end.position.copy(c.tie).y += 0.28; const e = c.rack.clone().addScaledVector(v, 0.85), b = e.sub(hEnd); o.boot.position.copy(hEnd); o.boot.scale.z = b.length(); o.boot.quaternion.setFromUnitVectors(z1, b.normalize()); } } };
}
