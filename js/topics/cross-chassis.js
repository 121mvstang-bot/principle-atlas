// 原理圖鑑｜Corolla Cross 底盤總成（#cross）：懸吊、轉向、煞車、車輪、半軸外端、車身底部、油箱、排氣後段。介面見 docs/CROSS_API.md
import * as THREE from 'three';
import { ang, F, R, frontCorner, rackTravel, rearArm } from './cross-rig.js?v=1500';
import { createSusp, follow } from './cross-susp.js?v=1500';
import { createSteer } from './cross-steer.js?v=1500';
import { ACT, MC, createBrake } from './cross-brake.js?v=1500';
import { tyreCut, wheelParts } from './cross-wheel.js?v=1500';
import { lod } from './cross-geo.js?v=1500';
import { createBody, createExhaust, createHalf, createTank } from './cross-under.js?v=1500';
const P = (x, y, z, d) => new THREE.Plane(new THREE.Vector3(x, y, z), d);
// 哪一節要看哪些群組的細部
const CLOSE = { 2.3: /^(fuel|exh)/, 3.4: /^(tr\.half|wheel\.f)/, 5.1: /^(steer|wheel\.f)/, 5.2: /^brake/, 5.3: /^brake/, 6.1: /^(susp\.front|steer\.rack|body\.sub|wheel\.f)/, 6.2: /^(susp\.rear|wheel\.r)/, 6.3: /^wheel\.f/ }, NEAR = (sec, n) => !!(CLOSE[sec] && CLOSE[sec].test(n));
export function createCrossChassis(kit) {
  const names = ['body.floor', 'body.sub', 'susp.front', 'susp.rear', 'steer.col', 'steer.rack', 'brake.front', 'brake.rear', 'brake.master', 'brake.lines', 'brake.abs', 'wheel.fl', 'wheel.fr', 'wheel.rl', 'wheel.rr', 'tr.half', 'fuel.tank', 'exh.rear'], parts = Object.fromEntries(names.map(n => [n, kit.group(n)]));
  createBody(kit); const susp = createSusp(kit), steer = createSteer(kit), brake = createBrake(kit), half = createHalf(kit), tank = createTank(kit); createExhaust(kit);
  // 車輪
  const wp = wheelParts(kit), W = {}; let cutTyre = null;
  for (const [k, s] of [['fl', 1], ['fr', -1], ['rl', 1], ['rr', -1]]) { const g = parts['wheel.' + k], side = new THREE.Group(), kn = new THREE.Group(), spin = wp.make(); side.scale.z = s; g.add(side); side.add(kn); kn.add(spin); spin.position.copy(k[0] === 'f' ? F.hub : R.hub); kit.name(spin.userData.tyre, '輪胎', 'Tyre', '225/50 R18：胎寬 225 mm，胎側高是寬度的 50%，裝在 18 吋圈上。'); kit.name(spin, '鋁圈', 'Alloy wheel', '五顆螺帽把它壓緊在輪轂上，靠接觸面的摩擦傳力。'); if (k === 'fl') { cutTyre = tyreCut(kit); spin.add(cutTyre); kit.name(cutTyre, '輪胎', 'Tyre', '225/50 R18：胎寬 225 mm，胎側高是寬度的 50%，裝在 18 吋圈上。'); } W[k] = { kn, spin }; }
  const st = {}, hc = F.hub.y, LOD = Object.entries(parts).map(([n, g]) => [n, g, lod(g, n.startsWith('wheel') ? 0.15 : 0.12)]);
  return { parts, ref: { steer, brake, W, cutTyre },
    anchors: { 'brake.res': [MC.x - 1.6, MC.y + 1.6, MC.z], 'brake.absL': [ACT.x, ACT.y + 0.9, ACT.z + 0.5], 'brake.fl': [-1.3, hc + 0.5, 7.5], 'brake.rl': [27.6, hc + 0.6, 7.4], 'brake.pedal': [6.9, 5.4, MC.z], 'fuel.cap': tank.cap.toArray(), 'fuel.tankL': [20.4, 2.4, -2],
      'rack.l': F.rack.toArray(), 'rack.r': [F.rack.x, F.rack.y, -F.rack.z], 'rack.mid': [F.rack.x, F.rack.y + 0.3, -0.8], pinion: [2.4, 3.2, 2.35], 'steer.wheel': [9.8, 11.2, 3.75], 'steer.motor': [6.1, 8.5, 5.2],
      'susp.fTop': [0.45, 9.4, 5.55], 'susp.fArm': [0.9, 2.3, 5.3], 'susp.fBar': [3.35, 3.0, 0.6], 'susp.rBeam': [R.beamX, 3.4, 0], 'susp.rArm': [24.2, 3.1, 5.7], 'susp.rSpring': [25.1, 4.5, 5.05], 'wheel.top': [0, 6.75, 7.8], 'wheel.foot': [0, 0.05, 7.8], muffler: [30.5, 4.4, 0] },
    // 剖切（clipIntersection：同時落在每一片平面負側的部分才會被拿掉）
cuts: { strut: [P(0, 0, -1, 5.9)], caliper: [P(0, -1, 0, 3.58)], joint: [P(1, 0, 0, 0)], master: [P(0, 0, -1, MC.z)], tank: [P(0, 0, -1, -1.0)], exhaust: [P(0, -1, 0, 3.55)] },
    update(s) {
      const dz = rackTravel(s.steer);
      st.fl = frontCorner(s.susp.fl, dz); st.fr = frontCorner(s.susp.fr, -dz); st.rl = rearArm(s.susp.rl); st.rr = rearArm(s.susp.rr);
      for (const k of ['fl', 'fr', 'rl', 'rr']) { follow(W[k].kn, st[k].M); W[k].spin.rotation.z = ang(s, k); }
      susp.update(s, st); steer.update(s, st); brake.update(s, st); half.update(s, st); tank.update(s);
for (const [n, g, set] of LOD) if (set(NEAR(s.sec, n) && !(s.sec === '5.3' && !s.park) && g.userData.on !== false)) kit.dirty();   // 遠看或沒被選到的系統用簡化幾何
      const off = s.sec === '5.2' || s.sec === '5.3' && s.park > 0; if (W.off !== off) { W.off = off; W.fl.spin.visible = W.rl.spin.visible = !off; }   // 煞車兩節把左側兩輪拿掉，看得到碟盤和卡鉗
      const c = s.sec === '6.3'; if (cutTyre.visible !== c) { cutTyre.visible = c; W.fl.spin.userData.tyre.visible = !c; W.a0 = ang(s, 'fl'); }
      if (c) W.fl.spin.rotation.z = 1.85;   // 剖開的一段轉到上面
    }, state: st };
}
