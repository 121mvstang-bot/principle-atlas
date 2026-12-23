// 原理圖鑑｜汽車：四輪懸吊、輪轂與碟煞、齒條轉向、踏板與油管、鋼管車架。車身座標：+x 車頭、+y 上、+z 右；1 單位 = 0.1 m
// 依據（lambocars、Wikipedia）：鋼管車架；前輪不等長雙 A 臂；後輪上橫向連桿＋下反向 A 臂＋縱向臂、每側兩組彈簧避震器、前後防傾桿（conceptcarz）；40 mm 圓鋼管車架（lambocars）；四輪碟煞 267 mm、單一真空助力器、前後兩路（lambocars、supercarnostalgia）；齒條齒輪、滿舵 3.1 圈。
// 管子的走法、樞軸位置、臂長、碟盤厚度與卡鉗尺寸、踏板與主缸位置都是推測（照這種形式的常見做法畫）。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1380';
import { merge, box, cyX, cyY, cyZ, seg, pipe, hex } from './car-geo.js?v=1380';
import { DIM, SW } from './car-body.js?v=1380';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), F0 = DIM.WB;
const latZ = (pts, n = 24, o = {}) => PG.alongZ(PG.turned(pts, 0, { n, ...o }));
const latY = (pts, n = 20) => PG.alongY(PG.turned(pts, 0, { n }));
const ball = (p, r = 0.15) => new THREE.SphereGeometry(r, 12, 8).translate(...p);
const mirZ = p => [p[0], p[1], -p[2]];
const STEEL = '#aab2ba', DARK = '#3b4047', ARM = '#ccd2d9', FRAME = '#59626e', GOLD = '#d9a42b';

// 樞軸表（右側；左側取 −z）。in：車身上的樞軸，out：直立架上的球接頭（相對輪心）
const PF = { up: [[23.5, 4.6, 4.5], [25.5, 4.6, 4.5]], upO: [0, 1.22, -0.85], lo: [[23.1, 1.75, 3.6], [25.9, 1.75, 3.6]], loO: [0, -1.25, -0.8], top: [F0, 6.35, 4.75], dk: 0.62 };
const PR = { up: [0, 4.5, 3.4], upO: [0, 1.3, -1.0], lo: [0, 1.75, 2.5], loO: [[-0.75, -1.25, -0.95], [0.75, -1.25, -0.95]], trU: [[3.3, 4.2, 3.95], [0.45, 1.15, -1.05]], trL: [[3.3, 1.85, 3.55], [0.8, -1.1, -1.1]], dpO: [[-0.95, -0.85, -1.35], [0.95, -0.85, -1.35]], top: [[-0.95, 6.55, 4.75], [0.95, 6.55, 4.75]] };

export function buildRig(parent, mk0) {
  const mk = (to, geo, col, sys, name, o) => { const m = mk0(geo, col, sys, o); m.userData.pk = [name, null]; to.add(m); return m; }, NL = { outline: false };
  const G = new THREE.Group(); parent.add(G); const R = { root: G, corner: {}, frame: { L: new THREE.Group(), R: new THREE.Group() } }; G.add(R.frame.L, R.frame.R);
  const span = (m, a, b) => { const d = b.clone().sub(a), L = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(Y, d.divideScalar(L || 1)); m.scale.set(1, L, 1); };
  // ==================== 避震器（單位長的彈簧、筒身、活塞桿，每幀依兩端點擺放） ====================
  const LS = 3.4, springGeo = (r, w, n) => { const P = []; for (let i = 0; i <= n * 14; i++) { const a = i / 14 * TAU; P.push(V(Math.cos(a) * r, i / (n * 14), Math.sin(a) * r)); } return PG.merge(PG.crease(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n * 14, w, 5), 1.3)); };
  const spF = springGeo(0.36, 0.05, 7), spR = springGeo(0.33, 0.05, 7);
  const damper = (to, side, rear) => { const d = {}; d.body = mk(to, merge(latY([[0, 0.1], [0.2, 0.1], [0.2, 1.75], [0, 1.75]], 16), latY([[0.2, 0.42], [0.46, 0.42], [0.46, 0.5], [0.2, 0.5]], 18), cyX(0.13, -0.16, 0.16, 0, 0, 12), cyY(0.07, 0, 0.14, 0, 0, 8)), DARK, 'susp', side + '避震器筒（含彈簧下座）'); d.rod = mk(to, merge(cyY(0.075, -2.6, 0, 0, 0, 10), latY([[0.07, -0.5], [0.44, -0.5], [0.44, -0.42], [0.07, -0.42]], 18), cyX(0.12, -0.16, 0.16, 0.1, 0, 12)), STEEL, 'susp', side + '避震器活塞桿（含彈簧上座）'); d.spr = mk(to, rear ? spR : spF, GOLD, 'susp', side + '螺旋彈簧'); return d; };
  const setDamper = (d, lo, hi) => { const u = hi.clone().sub(lo), L = u.length(); u.divideScalar(L); const q = new THREE.Quaternion().setFromUnitVectors(Y, u); for (const m of [d.body, d.rod, d.spr]) m.quaternion.copy(q); d.body.position.copy(lo); d.rod.position.copy(hi); d.spr.position.copy(lo).addScaledVector(u, 0.5); d.spr.scale.set(1, L - 1.0, 1); };
  // A 臂：以內側樞軸線（沿 x）為原點建幾何，整支繞 x 轉
  const aArm = (ins, out, r) => { const o = V(...ins[0]).setX(0), P = ins.map(p => [p[0], 0, 0]), q = [out[0], out[1] - o.y, out[2] - o.z], mid = f => P.map(p => p.map((v, i) => v + (q[i] - v) * f)), [m0, m1] = mid(0.42); return { geo: merge(...P.map(p => seg(p, q, r, 10)), seg(m0, m1, r * 0.7, 8), ...P.map(p => cyX(r * 1.7, p[0] - 0.24, p[0] + 0.24, 0, 0, 14)), ball(q, 0.2)), org: o, ref: Math.atan2(q[1], q[2]), len: Math.hypot(q[1], q[2]) }; };
  const bush = ins => merge(...ins.flatMap(p => [box(0.07, 0.5, 0.42, p[0] - 0.29, p[1] - 0.04, p[2]), box(0.07, 0.5, 0.42, p[0] + 0.29, p[1] - 0.04, p[2]), hex([p[0] + 0.33, p[1], p[2]], [1, 0, 0])]));
  // ==================== 輪轂、碟盤、卡鉗、直立架 ====================
  const RD = 1.335, zD = -0.42, wD = 0.2;                                       // 碟盤直徑 267 mm（lambocars、supercarnostalgia）、離輪心（往內）與厚度為估計值
  const discGeo = (() => { const g = [latZ([[0.78, zD - wD / 2], [RD, zD - wD / 2], [RD, zD - wD / 2 + 0.065], [0.78, zD - wD / 2 + 0.065]], 40), latZ([[0.78, zD + wD / 2 - 0.065], [RD, zD + wD / 2 - 0.065], [RD, zD + wD / 2], [0.78, zD + wD / 2]], 40), latZ([[0.3, 0.02], [0.68, 0.02], [0.8, zD + wD / 2 - 0.02], [0.74, zD + wD / 2 - 0.02], [0.62, -0.06], [0.3, -0.06]], 28)];
    for (let i = 0; i < 24; i++) g.push(box(0.5, 0.03, wD * 0.5, 1.07, 0, zD).rotateZ(i / 24 * TAU)); return merge(g); })();
  const hubGeo = merge(latZ([[0, -0.62], [0.2, -0.62], [0.2, -0.1], [0.44, -0.08], [0.44, 0.06], [0.24, 0.08], [0.2, 0.42], [0, 0.42]], 24), ...[0, 1, 2, 3, 4].map(i => cyZ(0.05, 0.05, 0.28, Math.cos(i / 5 * TAU) * 0.34, Math.sin(i / 5 * TAU) * 0.34, 8)));
  const calGeo = (() => { const a0 = -0.42, a1 = 0.42, n = 72, o = { a0: a0 + Math.PI / 2, a1: a1 + Math.PI / 2 }, sec = (r0, r1, z0, z1) => latZ([[r0, z0], [r1, z0], [r1, z1], [r0, z1]], n, o);
    const g = [sec(0.82, 1.5, zD - 0.42, zD - 0.17), sec(0.82, 1.5, zD + 0.17, zD + 0.36), sec(1.4, 1.55, zD - 0.2, zD + 0.2)]; for (const t of [-0.2, 0.2]) g.push(cyZ(0.2, zD - 0.52, zD - 0.4, Math.cos(Math.PI + t) * 1.14, Math.sin(Math.PI + t) * 1.14, 16)); g.push(cyZ(0.05, zD - 0.6, zD - 0.42, -1.4, 0.2, 8)); return merge(g).rotateZ(0); })();
  const padGeo = merge([-1, 1].map(e => latZ([[0.86, zD + e * 0.125], [1.33, zD + e * 0.125], [1.33, zD + e * 0.165], [0.86, zD + e * 0.165]].sort((a, b) => 0), 72, { a0: Math.PI / 2 - 0.33, a1: Math.PI / 2 + 0.33 })));
  const upF = merge(PG.loft([[-1.25, 0.2, 0.3], [-0.7, 0.34, 0.34], [-0.2, 0.42, 0.34], [0.3, 0.42, 0.34], [0.8, 0.3, 0.3], [1.22, 0.18, 0.26]].map(([y, a, b]) => PG.ovalSec(a * 2, b, 12).map(([u, v]) => [u, y, -0.78 + v]))), cyZ(0.36, -0.92, -0.6, 0, 0, 20));
  const upR = merge(PG.loft([[-1.2, 0.95, 0.24], [-0.85, 0.9, 0.3], [-0.3, 0.5, 0.36], [0.35, 0.46, 0.36], [0.9, 0.4, 0.3], [1.3, 0.24, 0.26]].map(([y, a, b]) => PG.ovalSec(a * 2, b, 12).map(([u, v]) => [u, y, -0.86 + v]))), cyZ(0.44, -1.02, -0.64, 0, 0, 22), ...PR.dpO.map(p => cyX(0.12, p[0] - 0.25, p[0] + 0.25, p[1], p[2], 10)), ...PR.dpO.map(p => box(0.12, 0.2, 0.5, p[0], p[1], p[2] + 0.25)));
  const armTip = [1.15, 0.25, -1.05];                                          // 轉向臂端點（相對輪心，右輪）
  const steerArm = merge(seg([0.25, 0.1, -0.85], armTip, 0.12, 8, 0.08), ball(armTip, 0.13));
  for (const [k, x, s] of [['FL', F0, -1], ['FR', F0, 1], ['RL', 0, -1], ['RR', 0, 1]]) {
    const fr = k[0] === 'F', sd = (s < 0 ? '左' : '右') + (fr ? '前' : '後'), flip = g => (s > 0 ? g.clone() : g.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)));   // 左側＝右側繞 y 轉 180°（前後對調，零件前後對稱）
    const C = { s, fr, wheel: new THREE.Group(), spin: new THREE.Group(), arms: new THREE.Group() }; G.add(C.wheel, C.arms); C.wheel.add(C.spin); R.corner[k] = C;
    mk(C.spin, flip(discGeo), '#c5cbd2', 'wheel', sd + '碟盤（通風式）'); mk(C.spin, flip(hubGeo), STEEL, 'wheel', sd + '輪轂');
    const cal = flip(calGeo), pad = flip(padGeo), turn = s > 0 ? 0 : Math.PI; mk(C.wheel, cal.rotateZ(turn), '#b03a2e', 'wheel', sd + '卡鉗'); mk(C.wheel, pad.rotateZ(turn), '#4a4038', 'wheel', sd + '來令片', NL);
    mk(C.wheel, flip(fr ? upF : upR), ARM, 'susp', sd + '直立架');
    const m3 = p => (s > 0 ? p : mirZ(p)), W = p => { const q = m3(p); return [x + q[0], DIM.rW + q[1], s * (fr ? DIM.trackF : DIM.trackR) / 2 + q[2]]; };
    if (fr) {
      mk(C.wheel, merge(seg(m3([0.25, 0.1, -0.85]), m3(armTip), 0.12, 8, 0.08), ball(m3(armTip), 0.13)), ARM, 'steer', sd + '轉向臂');
      C.up = aArm(PF.up.map(m3), W(PF.upO), 0.11); C.lo = aArm(PF.lo.map(m3), W(PF.loO), 0.14);
      C.up.m = mk(C.arms, C.up.geo, ARM, 'susp', sd + '上 A 臂'); C.lo.m = mk(C.arms, C.lo.geo, ARM, 'susp', sd + '下 A 臂');
      mk(C.arms, bush([...PF.up, ...PF.lo].map(m3)), DARK, 'susp', sd + ' A 臂樞軸座', NL); C.dp = [damper(C.arms, sd, false)]; C.top = [V(...m3(PF.top))]; C.dk = PF.dk;
    } else {
      const u = W(PR.upO), l = PR.loO.map(W), ui = m3(PR.up), li = m3(PR.lo);
      C.up = aArm([ui, ui], u, 0.11); C.up.geo = merge(seg([0, 0, 0], [0, u[1] - ui[1], u[2] - ui[2]], 0.12, 10), cyX(0.2, -0.24, 0.24, 0, 0, 14), ball([0, u[1] - ui[1], u[2] - ui[2]], 0.19));
      const q = l.map(p => [p[0], p[1] - li[1], p[2] - li[2]]); C.lo = { org: V(0, li[1], li[2]), ref: Math.atan2(q[0][1], q[0][2]), len: Math.hypot(q[0][1], q[0][2]) }; const ap = [[-0.12, 0, 0], [0.12, 0, 0]], md = f => q.map((e, i) => e.map((v, j) => ap[i][j] + (v - ap[i][j]) * f)), [a0, a1] = md(0.6);
      C.lo.geo = merge(seg(ap[0], q[0], 0.13, 10), seg(ap[1], q[1], 0.13, 10), seg(a0, a1, 0.09, 8), cyX(0.23, -0.3, 0.3, 0, 0, 14), ball(q[0], 0.18), ball(q[1], 0.18));
      C.up.m = mk(C.arms, C.up.geo, ARM, 'susp', sd + '上橫向連桿'); C.lo.m = mk(C.arms, C.lo.geo, ARM, 'susp', sd + '下 A 臂（尖端在車身側）');
      mk(C.arms, bush([ui, li]), DARK, 'susp', sd + '連桿樞軸座', NL);
      C.tr = [PR.trU, PR.trL].map(([a, b], i) => { const m = mk(C.arms, merge(cyY(0.09, 0, 1, 0, 0, 10)), ARM, 'susp', sd + (i ? '下縱向臂' : '上縱向臂')); return { m, a: V(...m3(a)), b }; });
      mk(C.arms, merge(...[PR.trU, PR.trL].map(([a]) => ball(m3(a)))), STEEL, 'susp', '縱向臂球接頭', NL);
      C.dp = [damper(C.arms, sd, true), damper(C.arms, sd, true)]; C.top = PR.top.map(p => V(...m3(p)));
    }
  }
  // ==================== 前後防傾桿：中段橫過車身，兩端的臂經短連桿接到懸吊；左右輪不同步時才扭 ====================
  R.arb = [[F0 + 2.1, 2.45, 4.0, 1.35, 5.0, true], [-2.05, 2.55, 3.4, 1.15, 6.15, false]].map(([x, y, zb, len, zl, fr]) => { const o = { x, y, len, zl, fr, side: {} };
    for (const s of [-1, 1]) { const to = s < 0 ? R.frame.L : R.frame.R; mk(to, merge(cyZ(0.11, Math.min(0, s * zl), Math.max(0, s * zl), x, y, 12), box(0.3, 0.34, 0.2, x, y - 0.05, s * zb * 0.72), hex([x, y + 0.12, s * zb * 0.72], [0, 1, 0], 0.12)), '#4f8fc0', 'susp', (fr ? '前' : '後') + '防傾桿');
      const k = (fr ? 'F' : 'R') + (s < 0 ? 'L' : 'R'), C = R.corner[k], d = fr ? -1 : 1, arm = new THREE.Group(); C.arms.add(arm); arm.position.set(x, y, s * zl); mk(arm, merge(seg([0, 0, 0], [d * len, 0, 0], 0.11, 10, 0.08), ball([0, 0, 0], 0.12), ball([d * len, 0, 0], 0.13)), '#4f8fc0', 'susp', (fr ? '前' : '後') + '防傾桿臂');
      const link = mk(C.arms, cyY(0.06, 0, 1, 0, 0, 8), STEEL, 'susp', '防傾桿連桿'); C.arb = { o, arm, link, d, s }; } return o; });
  // ==================== 齒條轉向 ====================
  const ST = R.steer = new THREE.Group(); G.add(ST);
  const A = V(...SW.a).normalize(), RK = { x: 25.65, y: 3.25, half: 3.3, zp: SW.c[2] + 0.6 }, c0 = V(...SW.c), P1 = c0.clone().addScaledVector(A, -2.6), P2 = V(RK.x - 0.1, RK.y + 0.75, RK.zp), dn = [RK.x - 0.02, RK.y + 0.02, RK.zp], ax = P2.clone().sub(P1).normalize();
  const tb = merge(seg(c0.clone().addScaledVector(A, -0.5).toArray(), P1.toArray(), 0.2, 14), seg(c0.clone().addScaledVector(A, -1.3).toArray(), c0.clone().addScaledVector(A, -1.45).toArray(), 0.3, 14));
  mk(ST, tb, DARK, 'steer', '轉向柱外管');
  const inter = new THREE.Group(); inter.position.copy(P1); inter.quaternion.setFromUnitVectors(Y, ax); ST.add(inter); R.inter = new THREE.Group(); inter.add(R.inter); const Li = P2.distanceTo(P1);
  const uj = y => merge(cyY(0.17, y - 0.24, y - 0.1, 0, 0, 12), cyY(0.17, y + 0.1, y + 0.24, 0, 0, 12), box(0.09, 0.3, 0.24, 0.13, y - 0.02, 0), box(0.09, 0.3, 0.24, -0.13, y - 0.02, 0), cyX(0.05, -0.2, 0.2, y, 0, 8), cyZ(0.05, -0.2, 0.2, 0, y, 8));
  mk(R.inter, merge(cyY(0.09, 0.2, Li - 0.2, 0, 0, 12), uj(0.05), uj(Li - 0.05)), '#9aa3ad', 'steer', '轉向中間軸（兩端萬向節）');
  R.pin = new THREE.Group(); R.pin.position.set(...dn); ST.add(R.pin);          // 小齒輪軸直立（示意）：咬齒條前側
  mk(R.pin, merge(PG.alongY(PG.plate(PG.teeth(8, 0.16, 0.25, 0.3, 0.6, 1), -0.24, 0.24, { b: 0 })), cyY(0.09, -0.4, 0.78, 0, 0, 12)), GOLD, 'steer', '轉向小齒輪');
  R.rack = new THREE.Group(); R.rack.position.set(RK.x + 0.36, RK.y, 0); ST.add(R.rack);
  mk(R.rack, merge(cyZ(0.14, -RK.half, RK.half, 0, 0, 14), ...Array.from({ length: 17 }, (_, i) => box(0.09, 0.26, 0.07, -0.14, 0, RK.zp + (i - 8) * 0.16)), ball([0, 0, -RK.half], 0.16), ball([0, 0, RK.half], 0.16)), '#c9ced5', 'steer', '齒條');
  const hx = RK.x + 0.36, z0 = RK.zp - 0.75, z1 = RK.zp + 0.75, tubeZ = (a, b) => latZ([[0.2, a], [0.27, a], [0.27, b], [0.2, b]], 20).translate(hx, RK.y, 0);
  mk(ST, merge(tubeZ(-2.95, z0), tubeZ(z1, 2.95), latZ([[0.2, z0], [0.27, z0], [0.27, z1], [0.2, z1]], 20, { a0: Math.PI * 0.5, a1: Math.PI * 1.5 }).translate(hx, RK.y, 0), ...[-2.2, 2.2].flatMap(z => [box(0.62, 0.1, 0.3, hx, RK.y - 0.32, z), cyZ(0.33, z - 0.13, z + 0.13, hx, RK.y, 18), hex([hx - 0.24, RK.y - 0.27, z], [0, 1, 0], 0.13), hex([hx + 0.24, RK.y - 0.27, z], [0, 1, 0], 0.13)])), STEEL, 'steer', '齒條殼（切開看得到小齒輪）');
  const bg = Array.from({ length: 7 }, (_, i) => [[0.27 - i * 0.012, i / 7], [0.2 - i * 0.01, (i + 0.5) / 7]]).flat(); R.boot = {}; R.tie = {};
  for (const [k, s] of [['FL', -1], ['FR', 1]]) { R.boot[k] = mk(ST, latY([...bg.map(([r, y]) => [r, y]), [0.1, 1], [0.06, 1], [0.06, 0]], 16), '#23272c', 'steer', '防塵套'); R.tie[k] = mk(ST, merge(cyY(0.075, 0, 1, 0, 0, 10)), ARM, 'steer', (s < 0 ? '左' : '右') + '轉向拉桿'); }
  // ==================== 踏板、主缸、煞車油管 ====================
  const PD = R.pedals = new THREE.Group(); G.add(PD); const px = 22.1, py = 5.35, pedal = (z, w, name, long) => { const g = new THREE.Group(); g.position.set(px, py, z); PD.add(g); mk(g, merge(pipe([[0, 0, 0], [0.12, -0.8, 0], [-0.1, -1.6, 0], [-0.25, long, 0]], 0.065, 12, 8), box(0.07, 0.42, w, -0.3, long, 0).rotateZ(0), cyZ(0.1, -0.12, 0.12, 0, 0, 12)), '#4a4f57', 'steer', name); return g; };
  R.clutch = pedal(-4.3, 0.42, '離合器踏板', -2.25); R.brake = pedal(-3.5, 0.5, '煞車踏板', -2.25); R.gas = pedal(-2.9, 0.26, '油門踏板', -2.3);
  mk(PD, merge(cyZ(0.05, -4.55, -2.65, px, py, 10), box(0.12, 1.2, 2.2, px + 0.62, py - 0.45, -3.55), box(0.7, 0.06, 0.12, px + 0.3, py + 0.1, -4.55), box(0.7, 0.06, 0.12, px + 0.3, py + 0.1, -2.62)), '#7d8894', 'steer', '踏板座與防火牆');
  const zS = -3.5, my = py - 0.62;   // 煞車：踏板推桿 → 真空助力器 → 串聯主缸（前後兩路）
  const mc = z => merge(cyX(0.16, px + 0.68, px + 1.6, py - 0.62, z, 16), cyX(0.05, px + 0.1, px + 0.7, py - 0.62, z, 8), box(0.1, 0.4, 0.4, px + 0.72, py - 0.62, z), cyX(0.1, px + 1.6, px + 1.7, py - 0.62, z, 8), cyY(0.07, py - 0.5, py - 0.3, px + 1.1, z, 8));
  mk(PD, mc(-4.3), STEEL, 'steer', '離合器主缸');
  mk(PD, merge(PG.turned([[0, 0.68], [0.4, 0.68], [0.5, 0.76], [0.52, 0.86], [0.55, 0.88], [0.55, 0.93], [0.5, 0.95], [0.44, 1.1], [0.2, 1.16], [0, 1.16]], 0, { n: 28 }).translate(px, my, zS), cyX(0.05, px + 0.1, px + 0.7, my, zS, 8), cyY(0.05, my + 0.5, my + 0.66, px + 1.0, zS + 0.05, 8)), '#23282e', 'steer', '真空助力器');
  mk(PD, merge(cyX(0.17, px + 1.14, px + 2.1, my, zS, 16), cyX(0.22, px + 1.14, px + 1.2, my, zS, 6), cyY(0.07, my + 0.12, my + 0.34, px + 1.4, zS, 8), cyY(0.07, my + 0.12, my + 0.34, px + 1.85, zS, 8)), STEEL, 'steer', '煞車主缸（前後兩路）');
  mk(PD, merge(...[[px + 1.1, -4.3], [px + 1.4, zS], [px + 1.85, zS]].flatMap(([x, z]) => [cyY(0.16, py - 0.3, py + 0.08, x, z, 14), cyY(0.17, py + 0.08, py + 0.14, x, z, 14)])), '#e8e4d8', 'steer', '油壺');
  const zf = DIM.trackF / 2 - 1.5, zr = DIM.trackR / 2 - 1.6, x1 = px + 1.8, y1 = my - 0.15, L = 0.032;
  mk(PD, merge(pipe([[x1, y1, zS], [x1 + 0.1, y1 - 0.3, zS - 0.3], [F0 - 0.9, 2.6, -4.2], [F0 - 1.3, 3.4, -zf]], L, 14, 5), pipe([[x1, y1, zS], [x1 + 0.1, y1 - 0.5, zS + 0.4], [23.6, 2.0, -2.6], [23.6, 1.95, 2.6], [F0 - 0.9, 2.6, 4.2], [F0 - 1.3, 3.4, zf]], L, 26, 5)), '#c0392b', 'steer', '前煞車油管', NL);
  mk(PD, merge(pipe([[px + 1.4, y1, zS], [px + 1.35, y1 - 0.6, zS + 0.3], [21.4, 2.0, -3.0], [16, 1.95, -2.3], [9, 1.95, -2.2], [7.5, 1.95, -3.1], [2.2, 1.95, -3.05], [-1.35, 1.95, -2.9], [-1.35, 2.6, -4.2], [-1.25, 3.2, -zr]], L, 50, 5), pipe([[-1.35, 1.95, -2.9], [-1.4, 1.9, 0], [-1.35, 1.95, 2.9], [-1.35, 2.6, 4.2], [-1.25, 3.2, zr]], L, 24, 5)), '#8e44ad', 'steer', '後煞車油管', NL);
  // ==================== 鋼管車架 ====================
  const T = (a, b, r = 0.2) => [a, b, r], n = { r1: [-1.7, 1.75, 2.6], r2: [-1.7, 5.4, 3.7], t1: [0, 1.75, 2.62], t2: [-1.25, 6.7, 4.75], t3: [1.25, 6.7, 4.75], m1: [2.7, 1.75, 3.3], m2: [2.7, 5.4, 4.0], f1: [8.3, 1.75, 4.0], f2: [8.3, 6.3, 4.7], c1: [9.4, 1.75, 7.0], c2: [9.4, 3.4, 7.2], d1: [20.4, 1.75, 7.0], d2: [20.4, 3.4, 7.2], b1: [21.2, 1.75, 3.6], b2: [21.2, 5.7, 4.6], a1: [23.1, 1.55, 3.45], a2: [25.9, 1.55, 3.45], a3: [23.1, 4.55, 4.3], a4: [25.9, 4.55, 4.3], w1: [23.8, 6.45, 4.75], w2: [25.2, 6.45, 4.75], e1: [29.8, 1.9, 3.4], e2: [29.8, 3.6, 3.6] };
  const S = [T(n.r1, n.t1), T(n.t1, n.m1), T(n.m1, n.f1), T(n.r2, n.m2), T(n.m2, n.f2), T(n.r1, n.r2), T(n.m1, n.m2), T(n.f1, n.f2), T(n.r2, n.t2, 0.12), T(n.m2, n.t3, 0.12), T(n.t2, n.t3), T(n.r1, n.m2, 0.11), T(n.m1, n.f2, 0.11), T(n.r2, [0, 4.5, 3.1], 0.12), T([0, 4.5, 3.1], n.m2, 0.12),
    T(n.f1, n.c1), T(n.f2, n.c2), T(n.c1, n.d1), T(n.c2, n.d2), T(n.c1, n.c2), T(n.d1, n.d2), T(n.c1, [13, 3.38, 7.18], 0.1), T([13, 3.38, 7.18], [16.7, 1.77, 7.0], 0.1), T([16.7, 1.77, 7.0], n.d2, 0.1), T(n.d1, n.b1), T(n.d2, n.b2),
    T(n.b1, n.b2), T(n.b1, n.a1), T(n.a1, n.a2), T(n.b2, n.a3), T(n.a3, n.a4), T(n.a1, n.a3), T(n.a2, n.a4), T(n.a3, n.w1, 0.12), T(n.a4, n.w2, 0.12), T(n.w1, n.w2), T(n.b2, n.w1, 0.11), T(n.a2, n.e1), T(n.a4, n.e2), T(n.e1, n.e2), T(n.a2, n.e2, 0.1),
    T([4.7, 1.8, 3.5], [4.7, 1.8, 8.1], 0.12), T([7.3, 1.8, 3.8], [7.3, 1.8, 8.1], 0.12), T([2.8, 4.6, 3.9], [2.85, 4.9, 6.6], 0.08), T([5.95, 5.95, 4.35], [5.95, 5.9, 6.8], 0.08), T([5.95, 5.9, 4.35], [5.95, 5.0, 6.7], 0.08)], half = (p, r = 0.2) => T([p[0], p[1], 0], p, r);
  const X = [half(n.r1), half(n.f1), half(n.b1), half(n.b2), half(n.a1), half(n.a2), half(n.e1), half(n.e2), half([9.4, 1.6, 4.9], 0.12), T([13.6, 1.6, 0], [13.6, 1.72, 7.0]), T([26.05, 2.8, 2.2], [25.9, 1.6, 2.2], 0.09), T([25.9, 1.55, 0], [25.9, 1.55, 3.4])];
  for (const [k, s] of [['L', -1], ['R', 1]]) { const m = p => (s > 0 ? p : mirZ(p)), g = [...S, ...X].map(([a, b, r]) => seg(m(a), m(b), r, 8));
    for (const p of [[-1.2, 6.7, 4.75], [-0.95, 6.72, 4.75], [0.95, 6.72, 4.75], [F0, 6.5, 4.75]].slice(1)) g.push(cyY(0.42, p[1] - 0.06, p[1] + 0.02, p[0], s * p[2], 14));
    for (const x of [3, 7]) g.push(seg([x, 1.75, s * 3.35], [x, 3.48, s * 1.75], 0.12, 8), cyY(0.22, 3.44, 3.52, x, s * 1.75, 12));   // 引擎腳的托架
    mk(R.frame[k], merge(g), FRAME, 'susp', '鋼管車架（走法推測）'); }
  mk(R.frame.L, merge(...[6.4, 8.1].flatMap(x => [seg([x, 5.93 + (x - 6.4) * 0.16, -4.5], [x, 5.84, -4.8], 0.08, 8), seg([x, 5.84, -4.8], [x, 5.84, -6.55], 0.08, 8)])), FRAME, 'susp', '電瓶托架');

  // ==================== 每幀 ====================
  const _e = new THREE.Euler(), rotArm = (a, y) => { const s = Math.sign(Math.cos(a.ref)) || 1, h = Math.max(-0.98, Math.min(0.98, (y - a.m.position.y) / a.len)), t = s > 0 ? Math.asin(h) : Math.PI - Math.asin(h); a.m.rotation.x = -(t - a.ref); };
  // o = { wheels, rack（齒條位移，+ = 往 +z）, pinA（小齒輪轉角 rad）, dy（車身下沉）, clutch、brake、gas（踏板 0–1）, armR（右側的臂與車架顯示） }
  R.update = o => {
    const dy = o.dy || 0; R.frame.L.position.y = R.frame.R.position.y = PD.position.y = dy; R.frame.R.visible = !!o.armR;
    R.clutch.rotation.z = -0.32 * (o.clutch || 0); R.brake.rotation.z = -0.26 * (o.brake || 0); R.gas.rotation.z = -0.24 * (o.gas || 0);
    for (const [k, C] of Object.entries(R.corner)) {
      const w = o.wheels[k]; if (!w) continue; const p = w.steer.position, x0 = C.fr ? F0 : 0, zc = C.s * (C.fr ? DIM.trackF : DIM.trackR) / 2;
      C.wheel.position.copy(p); C.wheel.rotation.y = w.steer.rotation.y; C.spin.rotation.z = w.spin.rotation.z; C.arms.visible = C.s < 0 || !!o.armR;
      if (!C.arms.visible) continue; const h = p.y - DIM.rW;
      const yu = DIM.rW + (C.fr ? PF.upO[1] : PR.upO[1]) + h, yl = DIM.rW + (C.fr ? PF.loO[1] : PR.loO[0][1]) + h;
      C.up.m.position.copy(C.up.org); C.up.m.position.y += dy; C.lo.m.position.copy(C.lo.org); C.lo.m.position.y += dy; rotArm(C.up, yu); rotArm(C.lo, yl);
      { const { o: B, arm, link, d, s } = C.arb, zi0 = Math.abs(C.lo.org.z), zo0 = Math.abs(zc) - 0.95, f = (B.zl - zi0) / (zo0 - zi0), yp = C.lo.m.position.y + (yl - C.lo.m.position.y) * f + 0.12, yt = Math.max(-0.9, Math.min(0.9, (yp + (B.fr ? 0.55 : 0.5) - B.y - dy) / B.len)); arm.position.y = B.y + dy; arm.rotation.z = d * Math.asin(yt); const c = Math.cos(Math.asin(yt)); span(link, V(B.x + d * B.len * c, yp, s * B.zl), V(B.x + d * B.len * c, B.y + dy + yt * B.len, s * B.zl)); }
      if (C.fr) { const O = [x0, yl, zc + C.s * PF.loO[2]], lm = V(x0, C.lo.m.position.y + (O[1] - C.lo.m.position.y) * C.dk + 0.2, C.lo.org.z + (O[2] - C.lo.org.z) * C.dk); setDamper(C.dp[0], lm, C.top[0].clone().setY(C.top[0].y + dy)); }
      else { C.dp.forEach((d, i) => { const q = PR.dpO[i]; setDamper(d, V(q[0], DIM.rW + q[1] + h, zc + C.s * q[2]), C.top[i].clone().setY(C.top[i].y + dy)); });
        for (const t of C.tr) span(t.m, t.a.clone().setY(t.a.y + dy), V(t.b[0], DIM.rW + t.b[1] + h, zc + C.s * t.b[2])); }
    }
    ST.position.y = 0; R.inter.rotation.y = o.pinA; R.pin.rotation.y = o.pinA; R.rack.position.z = o.rack;
    for (const [k, s] of [['FL', -1], ['FR', 1]]) { const w = o.wheels[k]; if (!w) continue; const e = V(...(s > 0 ? armTip : mirZ(armTip))).applyEuler(_e.set(0, w.steer.rotation.y, 0)).add(w.steer.position), r0 = V(hx, RK.y, s * RK.half + o.rack); span(R.tie[k], r0, e); span(R.boot[k], V(hx, RK.y, s * 2.95), r0.clone().lerp(e, 0.14)); }
  };
  return R;
}
