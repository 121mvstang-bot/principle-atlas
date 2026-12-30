// 原理圖鑑｜Corolla Cross 懸吊：前麥花臣支柱、下臂、轉向節、防傾桿；後扭力樑、彈簧、減震器。位置由 cross-rig.js 算
import * as THREE from 'three';
import { bold, C, PG, TAU, V, aim, box, clamp, fine, solo, flat, flex, hex, lerp, limb, lx, ly, lz, merge } from './cross-geo.js?v=1440';
import { ang, F, R } from './cross-rig.js?v=1440';
const Y = V(0, 1, 0), quat = d => new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize());
export const grp = (parent, ...k) => { const g = new THREE.Group(); for (const o of k) g.add(o); parent.add(g); return g; };
export const follow = (o, M) => { o.matrixAutoUpdate = false; o.matrix.copy(M); o.matrixWorldNeedsUpdate = true; };
const ax = F.top.clone().sub(F.strut).normalize(), S0 = quat(ax), along = d => F.strut.clone().addScaledVector(ax, d), LT = F.top.distanceTo(F.strut);
const ON = (g, d = 0) => { const p = along(d); return g.applyQuaternion(S0).translate(p.x, p.y, p.z); };              // 以支柱軸線為 +y 的零件放回車身座標
export const SEAT = 3.02, SPR = LT - 0.42 - SEAT;                                                                        // 下彈簧座離支柱下端的距離、彈簧長度
export const BAR = { x: 3.35, y: 3.0, link: V(0.86, 4.15, 5.72), up: V(0.72, 5.85, 5.78) };

export function frontGeo() {
  const h = F.hub, P = (x, y, z) => [x, y, z];
  // 轉向節：軸承座、往下接球接頭、往上接支柱、往後的轉向臂、往前的卡鉗耳
  const ring = lz([[0.44, -0.78], [0.72, -0.78], [0.76, -0.6], [0.76, -0.34], [0.7, -0.2], [0.44, -0.2]], 32, 0.03).translate(h.x, h.y, h.z);
  const knuckle = merge(ring, limb([P(0, 2.75, 7.28), P(-0.03, 2.5, 7.22), P(-0.05, 2.33, 7.17)], [[0.62, 0.3], [0.44, 0.3], [0.4, 0.34]], { up: [1, 0, 0] }), ly([[0, 2.16], [0.2, 2.16], [0.2, 2.44], [0, 2.44]], 20, 0.03).translate(-0.05, 0, 7.15),
    limb([P(0.03, 3.88, 7.25), P(0.08, 4.35, 6.95), P(0.13, 4.75, 6.62), P(0.17, 5.25, 6.48)], [[0.7, 0.24], [0.52, 0.24], [0.42, 0.24], [0.42, 0.22]], { up: [1, 0, 0] }),
    limb([P(0.6, 3.25, 7.28), P(1.05, 3.2, 6.95), P(1.4, 3.2, 6.55)], [[0.34, 0.24], [0.24, 0.2], [0.26, 0.26]]), ly([[0.06, 3.06], [0.15, 3.06], [0.15, 3.32], [0.06, 3.32]], 18, 0.02).translate(1.4, 0, 6.55),
    ...[1, -1].map(s => limb([P(-0.6, 3.3 + s * 0.35, 7.26), P(-1.0, 3.3 + s * 0.66, 7.2), P(-1.16, 3.3 + s * 0.8, 7.18)], [[0.26, 0.2], [0.2, 0.18], [0.24, 0.18]])));
  const bearing = merge(lz([[0.3, -0.68], [0.35, -0.68], [0.35, -0.22], [0.3, -0.22]], 28, 0.01), lz([[0.4, -0.68], [0.44, -0.68], [0.44, -0.22], [0.4, -0.22]], 28, 0.01), [-0.56, -0.34].map(z => Array.from({ length: 11 }, (_, i) => new THREE.SphereGeometry(0.05, 7, 5).translate(0.375, 0, z).rotateZ(i / 11 * TAU)))), hubFl = lz([[0.17, -0.62], [0.3, -0.62], [0.3, -0.16], [0.42, -0.1], [0.72, -0.02], [0.72, 0.12], [0.36, 0.14], [0.32, 0.36], [0.17, 0.36]], 32, 0.015);
  // 支柱：外筒、下端夾板與兩顆螺栓、彈簧座、轉向節螺栓
  const tube = ON(merge(ly([[0, 0.28], [0.24, 0.28], [0.27, 0.34], [0.27, 3.5], [0.22, 3.58], [0.12, 3.6], [0.12, 3.42], [0.235, 3.38], [0.235, 0.42], [0, 0.4]], 28, 0.012), ly([[0.27, SEAT - 0.2], [0.42, SEAT - 0.16], [0.84, SEAT - 0.06], [0.88, SEAT + 0.08], [0.85, SEAT + 0.08], [0.8, SEAT], [0.4, SEAT - 0.08], [0.27, SEAT - 0.08]], 36, 0.006)));
  const clampP = [-1, 1].map(s => limb([P(0.14 + s * 0.2, 4.32, 6.28), P(0.16 + s * 0.2, 4.8, 6.34), P(0.18 + s * 0.2, 5.36, 6.26)], [[0.62, 0.05], [0.66, 0.05], [0.46, 0.05]], { up: [0, 0, 1], m: 10 }));
  const lug = limb([P(0.4, 5.85, 5.92), P(0.62, 5.85, 5.84), P(0.74, 5.85, 5.8)], [[0.3, 0.06], [0.24, 0.06], [0.24, 0.06]]);
  const bolts = merge([4.62, 5.12].map(y => aim(merge(PG.alongY(PG.bolt(0.13, 0.62))), [0.45, y, 6.52], [1, 0, 0])), [4.62, 5.12].map(y => aim(PG.alongY(PG.nut(0.13, 0.1)), [-0.1, y, 6.52], [-1, 0, 0])));
  // 上端：活塞桿、上彈簧座、緩衝塊、防塵套、軸承、上座橡膠（原點在上座中心，+y 沿支柱軸線）
  const rod = ly([[0, -3.5], [0.09, -3.5], [0.09, -3.44], [0.23, -3.42], [0.23, -3.32], [0.2, -3.3], [0.2, -3.24], [0.23, -3.22], [0.23, -3.12], [0.11, -3.1], [0.11, -0.2], [0.075, -0.18], [0.075, 0.26], [0, 0.26]], 18, 0.008), seatU = ly([[0.14, -0.3], [0.6, -0.36], [0.84, -0.44], [0.87, -0.38], [0.62, -0.28], [0.3, -0.18], [0.14, -0.18]], 32, 0.006), nutT = PG.alongY(PG.nut(0.15, 0.1)).translate(0, 0.1, 0);
  const bump = ly([[0.12, -0.95], [0.2, -0.95], [0.26, -0.85], [0.2, -0.75], [0.28, -0.63], [0.22, -0.52], [0.3, -0.3], [0.12, -0.3]], 20, 0.01);
  const mount = ly([[0.12, -0.16], [0.5, -0.16], [0.62, -0.06], [0.62, 0.05], [0.34, 0.14], [0.12, 0.14]], 28, 0.02);
  // 下臂：L 形沖壓臂（實際是兩片鋼板對焊，邊緣翻邊）
  const o = [[-0.36, 7.22], [-0.34, 6.72], [0.24, 5.4], [0.62, 4.1], [0.62, 3.46], [1.28, 3.46], [1.36, 4.3], [1.62, 4.62], [2.1, 4.5], [2.66, 3.98], [2.72, 3.42], [3.48, 3.42], [3.52, 4.1], [2.7, 5.3], [1.4, 6.25], [0.42, 7.2], [0.12, 7.46], [-0.18, 7.46]], hole = PG.circle(0.24, 0.9, 5.35, 24), hole2 = PG.circle(0.17, 1.9, 5.05, 20);
  const armG = merge(flat(o, 2.22, 2.4, { r: 0.16, b: 0.045, holes: [hole, hole2] }), limb([P(0.02, 2.42, 6.95), P(0.6, 2.42, 5.9), P(1.35, 2.42, 5.5), P(2.6, 2.42, 4.75), P(3.0, 2.42, 4.1)], [[0.08, 0.16], [0.1, 0.18], [0.1, 0.18], [0.1, 0.18], [0.08, 0.16]], { m: 8 }), lx([[0.13, 0.66], [0.28, 0.66], [0.28, 1.24], [0.13, 1.24]], 24, 0.02).translate(0, 2.35, 3.75), ly([[0.13, 2.14], [0.36, 2.14], [0.36, 2.5], [0.13, 2.5]], 26, 0.02).translate(3.1, 0, 3.75));
  const armRub = merge(lx([[0.1, 0.6], [0.25, 0.6], [0.25, 1.3], [0.1, 1.3]], 22, 0.02).translate(0, 2.35, 3.75), ly([[0.1, 2.1], [0.33, 2.1], [0.33, 2.55], [0.1, 2.55]], 24, 0.02).translate(3.1, 0, 3.75)), ball = merge(ly([[0, 2.02], [0.24, 2.02], [0.27, 2.1], [0.27, 2.26], [0.15, 2.3], [0, 2.3]], 22, 0.02).translate(-0.05, 0, 7.15), [[-0.2, 6.86], [0.18, 6.8]].map(([x, z]) => hex([x, 2.4, z], [0, 1, 0], 0.16)));
  return { knuckle, bearing, hubFl, tube, clampP: merge(clampP, lug), bolts, rod, seatU, nutT, bump, mount, armG, armRub, ball };
}
export function createSusp(kit) {
  const sf = kit.group('susp.front'), sr = kit.group('susp.rear'), G = frontGeo(), sides = {}, M = (g, c, o) => kit.M(g, c, o);
  const spG = PG.alongY(PG.spring(0.66, SPR, 4.4, 0.075, { seg: 15, m: 6 }));
  for (const [k, s] of [['fl', 1], ['fr', -1]]) {
    const side = grp(sf); side.scale.z = s;
    const kn = grp(side, M(G.knuckle, C.cast), M(G.tube, C.dark, { cut: true }), solo(M(G.clampP, C.forged)), fine(M(G.bolts, C.steel, { line: false }))), bearing = fine(M(G.bearing, C.steel2, { line: false })); bearing.position.copy(F.hub); kn.add(bearing);
    const spin = grp(kn, fine(M(G.hubFl, C.steel))); spin.position.copy(F.hub);
    const top = grp(side, M(merge(G.rod, G.nutT), C.steel), solo(M(G.seatU, C.dark)), fine(M(merge(G.bump, G.mount), C.rubber, { line: false }))); top.position.copy(F.top);
    const spr = M(spG, C.spring); side.add(spr);
    const arm = grp(side, M(G.armG, C.forged), fine(M(G.armRub, C.rubber, { line: false })), M(G.ball, C.steel2)); arm.position.set(0, F.pivot.y, F.pivot.z); arm.children.forEach(m => m.position.set(0, -F.pivot.y, -F.pivot.z));
    kit.name(kn.children[0], '轉向節', 'Steering knuckle', '輪軸承裝在中間的孔裡，下面接下臂球接頭，上面鎖支柱，往後伸的短臂接橫拉桿。'); kit.name(kn.children[1], '減震筒', 'Strut tube', '外筒鎖在轉向節上，活塞桿往上伸到車身的上座；彈簧坐在外筒的盤子上。'); kit.name(spr, '前彈簧', 'Coil spring', '撐住前面的車重，輪子跳動時先壓縮它。'); kit.name(top, '上座與活塞桿', 'Strut mount', '橡膠上座鎖在車身，裡面有軸承，轉向時彈簧和支柱一起轉。'); kit.name(arm, '下臂', 'Lower control arm', 'L 形，兩個橡膠襯套接副車架，外端球接頭托住轉向節。');
    sides[k] = { s, kn, spin, top, spr, arm };
  }
  // 防傾桿：一根彈簧鋼桿，左右輪高低不同時被扭轉
  const Bp = [[BAR.link.x, BAR.link.y, BAR.link.z], [1.3, 4.0, 5.72], [2.3, 3.55, 5.62], [3.0, 3.12, 5.3], [BAR.x, BAR.y, 4.7], [BAR.x, BAR.y, 3], [BAR.x, BAR.y, 0]], bar = M(PG.tubeAlong([...Bp, ...Bp.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])], 0.115, 60, 8), C.steel2); sf.add(bar);
  const barF = flex(bar), LB = 3.35 - 0.86, zb = 4.5;
  sf.add(M(merge([-1, 1].map(s => merge(ly([[0.115, -0.2], [0.27, -0.2], [0.27, 0.2], [0.115, 0.2]], 20, 0.03).rotateX(Math.PI / 2).translate(BAR.x, BAR.y, s * 3.1)))), C.rubber, { line: false }), M(merge([-1, 1].map(s => merge(lz([[0.27, -0.13], [0.33, -0.13], [0.33, 0.13], [0.27, 0.13]], 20, 0.01).translate(BAR.x, BAR.y, s * 3.1), box(1.0, 0.07, 0.26, BAR.x, BAR.y - 0.27, s * 3.1), [-0.38, 0.38].map(x => hex([BAR.x + x, BAR.y - 0.23, s * 3.1], [0, 1, 0], 0.17))))), C.steel2));
  kit.name(bar, '前防傾桿', 'Anti-roll bar', '兩端接在左右支柱上。兩輪一起跳它只是轉，一高一低才會被扭，把車身側傾壓下來。');
  const lkG = merge(ly([[0, 0], [0.055, 0], [0.055, 1], [0, 1]], 12, 0));
  for (const k of ['fl', 'fr']) { const g = grp(sides[k].kn.parent), rod = M(lkG, C.steel, { line: false }), ends = [0, 1].map(() => { const m = M(merge(lz([[0, -0.12], [0.1, -0.12], [0.13, 0], [0.1, 0.12], [0, 0.12]], 14, 0.01), PG.alongZ(PG.nut(0.1, 0.1)).translate(0, 0, 0.13)), C.steel2, { line: false }); return m; }); g.add(rod, ...ends); sides[k].link = { rod, ends }; kit.name(g, '防傾桿連桿', 'Drop link', '把支柱的上下動作傳給防傾桿。'); }

  // ---------- 後扭力樑 ----------
  const p = R.pivot, armPath = [[p.x + 0.2, p.y - 0.02, p.z], [23.3, 3.02, 5.62], [24.3, 2.98, 5.66], [25.4, 2.98, 5.8], [26.1, 3.12, 6.0], [26.45, 3.25, 6.12]];
  const armG = merge(limb(armPath, [[0.46, 0.34], [0.6, 0.42], [0.62, 0.42], [0.56, 0.4], [0.6, 0.36], [0.7, 0.3]], { n: 10, m: 12 }), ly([[0.24, -0.26], [0.42, -0.26], [0.42, 0.26], [0.24, 0.26]], 28, 0.02).rotateX(Math.PI / 2).translate(p.x, p.y, p.z),
    flat([[24.5, 5.7], [24.55, 4.45], [25.1, 4.28], [25.65, 4.45], [25.75, 5.75]], 2.9, 3.0, { r: 0.12, b: 0.015 }), lz([[0.14, 0], [0.74, 0], [0.74, 0.08], [0.14, 0.08]], 30, 0.02).translate(26.4, 3.3, 6.2), limb([[26.4, 2.95, 6.05], [27.0, 2.78, 5.98], [27.4, 2.75, 5.95]], [[0.5, 0.2], [0.34, 0.2], [0.28, 0.24]]));
  const spLo = ly([[0.12, 3.0], [0.62, 3.0], [0.66, 3.1], [0.6, 3.12], [0.4, 3.06], [0.38, 3.32], [0.12, 3.34]], 28, 0.012).translate(25.1, 0, 5.05), hubR = lz([[0.17, -1.34], [0.46, -1.34], [0.56, -1.25], [0.56, -0.72], [0.17, -0.72]], 28, 0.03);
  const spL = R.spUp.y - 3.1, sprR = PG.alongY(PG.spring(0.46, spL, 5.6, 0.07, { seg: 13, m: 6 })), dL = R.dUp.distanceTo(R.dLo);
  const dTube = merge(ly([[0, 0.1], [0.2, 0.1], [0.24, 0.16], [0.24, 2.7], [0.18, 2.78], [0, 2.78]], 24, 0.015), lx([[0.09, -0.16], [0.2, -0.16], [0.2, 0.16], [0.09, 0.16]], 20, 0.02).rotateY(Math.PI / 2)), dRod = merge(ly([[0, -3.0], [0.085, -3.0], [0.085, 0.2], [0, 0.2]], 16, 0.01), PG.alongY(PG.nut(0.12, 0.1)).translate(0, 0.14, 0)), dDust = ly([[0.26, -2.35], [0.3, -2.35], [0.3, -0.12], [0.1, -0.08], [0.1, -0.12], [0.26, -0.16]], 24, 0.01), dBush = ly([[0.09, -0.12], [0.3, -0.12], [0.34, 0], [0.3, 0.13], [0.09, 0.13]], 22, 0.02);
  for (const [k, s] of [['rl', 1], ['rr', -1]]) {
    const side = grp(sr); side.scale.z = s; const arm = grp(side, bold(M(armG, C.forged)), M(merge(spLo, lz([[0.08, -0.32], [0.24, -0.32], [0.24, 0.32], [0.08, 0.32]], 24, 0.03).translate(p.x, p.y, p.z)), C.rubber, { line: false }));
    const spin = new THREE.Group(); arm.add(spin); spin.position.copy(R.hub); const hb = M(hubR, C.cast); hb.position.copy(R.hub); arm.add(hb); spin.add(fine(M(G.hubFl, C.steel)));
    const spr = M(sprR, C.spring), lo = grp(side, M(dTube, C.dark)), up = grp(side, M(dRod, C.steel), M(dDust, C.body2), M(dBush, C.rubber, { line: false })); side.add(spr);
    kit.name(arm.children[0], '拖曳臂', 'Trailing arm', '前端橡膠襯套接車身，後端裝輪軸承；中段和扭力樑焊在一起。'); kit.name(spr, '後彈簧', 'Coil spring', '坐在拖曳臂的盤子上，頂著車身縱樑。'); kit.name(lo, '後減震器', 'Shock absorber', '和彈簧分開裝，壓縮、伸長都會消耗能量。'); kit.name(up, '後減震器', 'Shock absorber', '和彈簧分開裝，壓縮、伸長都會消耗能量。');
    sides[k] = { s, arm, spin, spr, lo, up };
  }
  // 扭力樑：開口朝下的 V 形鋼板，抗彎很硬、抗扭較軟；裡面一根防傾桿
  const Vs = [[-0.42, -0.42], [-0.34, -0.42], [-0.08, 0.2], [0.08, 0.2], [0.34, -0.42], [0.42, -0.42], [0.14, 0.3], [-0.14, 0.3]], NB = 20, beamG = PG.loft(Array.from({ length: NB + 1 }, (_, i) => { const z = lerp(-5.62, 5.62, i / NB), k = 1 + 0.35 * clamp((Math.abs(z) - 3.8) / 1.8) ** 2; return Vs.map(([x, y]) => [R.beamX + x * k, 3.12 + y * (0.95 + (k - 1) * 0.4), z]); }), { fold: 0.45 });
  const beam = M(beamG, C.forged), tor = M(lz([...Array.from({ length: 15 }, (_, i) => [0.1, lerp(-5.5, 5.5, i / 14)]), [0, 5.5], [0, -5.5]], 12, 0).translate(R.beamX, 3.0, 0), C.steel2, { line: false }); sr.add(beam, tor); kit.name(beam, '扭力樑', 'Torsion beam', '開口的鋼板樑連住左右拖曳臂。只有一輪抬高時它會被扭轉，另一輪受的影響比較小。'); kit.name(tor, '後防傾桿', 'Anti-roll bar', '焊在扭力樑裡面，和樑一起被扭，增加抗側傾。');
  const bF = flex(beam), tF = flex(tor);
  const up = V(0, 1, 0), d = V(0, 0, 0), putY = (o, a, b, L) => { o.position.copy(a); d.copy(b).sub(a); const l = d.length(); o.quaternion.setFromUnitVectors(up, d.normalize()); if (L) o.scale.set(1, l / L, 1); return l; };
  let key = '';
  return { sides, update(s, st) {
    for (const k of ['fl', 'fr']) { const o = sides[k], c = st[k]; follow(o.kn, c.M); o.spin.rotation.z = ang(s, k); o.arm.rotation.x = -c.arm; const q = c.Q.clone().multiply(S0); o.top.quaternion.copy(q); const lo = c.at(along(SEAT)); o.spr.position.copy(lo); o.spr.quaternion.copy(q); o.spr.scale.y = (lo.distanceTo(F.top) - 0.42) / SPR; }
    for (const k of ['rl', 'rr']) { const o = sides[k], c = st[k]; follow(o.arm, c.M); o.spin.rotation.z = ang(s, k); putY(o.spr, c.at(V(25.1, 3.1, 5.05)), R.spUp, spL); const lo = c.at(R.dLo); putY(o.lo, lo, R.dUp); o.up.position.copy(R.dUp); o.up.quaternion.copy(o.lo.quaternion); }
    // 防傾桿、扭力樑：左右端的轉角不同，中間平均分配
    const kk = [s.susp.fl, s.susp.fr, s.susp.rl, s.susp.rr, s.steer].map(x => x.toFixed(3)).join(); if (kk === key) return; key = kk;
    const phi = ['fl', 'fr'].map(k => { const u = st[k].at(BAR.up), r = LB, hh = BAR.link.y - BAR.y, a0 = Math.atan2(hh, r); return Math.asin(clamp((hh + u.y - BAR.up.y) / Math.hypot(r, hh), -1, 1)) - a0; });
    const tw = (t, x, y, X, Yy, o, z) => { const c = Math.cos(t), n = Math.sin(t), dx = x - X, dy = y - Yy; o[0] = X + dx * c - dy * n; o[1] = Yy + dx * n + dy * c; o[2] = z; };
    barF((x, y, z, o) => tw(-lerp(phi[1], phi[0], clamp((z + zb) / (2 * zb))), x, y, BAR.x, BAR.y, o, z));
    ['fl', 'fr'].forEach((k, i) => { const L = sides[k].link, o = [0, 0, 0]; tw(-phi[i], BAR.link.x, BAR.link.y, BAR.x, BAR.y, o, BAR.link.z); const a = V(...o), b = st[k].at(BAR.up); L.ends[0].position.copy(a); L.ends[1].position.copy(b); putY(L.rod, a, b, 1); });
    const f = (x, y, z, o) => tw(lerp(st.rr.th, st.rl.th, clamp((z + 5.2) / 10.4)), x, y, R.pivot.x, R.pivot.y, o, z); bF(f); tF(f);
  } };
}
