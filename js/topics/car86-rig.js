// 原理圖鑑｜AE86 底盤的連桿計算：前麥花臣、整體式後軸。只算位置，不建零件。硬點都是推測，照常見比例排
import * as THREE from 'three';
import { CAR } from './car86-names.js?v=1490';
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Z = V(0, 0, 1), hy = CAR.hub, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 前：支柱軸線通過下臂球接頭，轉向時整支跟著轉。齒條在前軸前面，拉桿接轉向節往前伸的短臂
export const F = { hub: V(0, hy, 6.85), ball: V(-0.05, 2.0, 6.12), pivot: V(0, 2.2, 2.9), top: V(0.35, 7.75, 4.7), tie: V(-1.35, 2.5, 6.5), rack: V(-1.5, 2.45, 2.9), perRev: 0.56, lock: 540 };
const ax0 = F.top.clone().sub(F.ball).normalize(); F.strut = F.ball.clone().addScaledVector(ax0, 1); export const AX = ax0, LT = F.top.distanceTo(F.ball);
const tieLen = F.tie.distanceTo(F.rack), cr = (a, b) => a.y * b.z - a.z * b.y, L0 = F.ball.z - F.pivot.z, H0 = F.ball.y - F.pivot.y, a0 = Math.atan2(H0, L0), AL = Math.hypot(L0, H0);
// h 車輪上下、dz 齒條往外側移動多少（左右共用「外側為 +z」的座標）
export function frontCorner(h, dz) {
  const a = Math.asin(clamp((H0 + h) / AL, -1, 1)), arm = a - a0, B = V(F.ball.x, F.pivot.y + AL * Math.sin(a), F.pivot.z + AL * Math.cos(a)), dir = F.top.clone().sub(B);
  const Q0 = new THREE.Quaternion().setFromUnitVectors(AX, dir.clone().normalize()), axis = dir.normalize(), rack = F.rack.clone(); rack.z += dz;
  const t0 = F.tie.clone().sub(F.ball).applyQuaternion(Q0), g = w => t0.clone().applyAxisAngle(axis, w).add(B).distanceTo(rack) - tieLen;
  let w0 = 0, w1 = 0.05, g0 = g(w0), g1 = g(w1); for (let i = 0; i < 9 && Math.abs(g1 - g0) > 1e-12; i++) { const w = clamp(w1 - g1 * (w1 - w0) / (g1 - g0), -0.8, 0.8); w0 = w1; g0 = g1; w1 = w; g1 = g(w); }
  const Q = new THREE.Quaternion().setFromAxisAngle(axis, w1).multiply(Q0), M = new THREE.Matrix4().compose(B.clone().sub(F.ball.clone().applyQuaternion(Q)), Q, V(1, 1, 1)), at = p => p.clone().applyMatrix4(M);
  return { M, Q, arm, steer: w1, rack, tie: at(F.tie), ball: B, at, len: B.distanceTo(F.top) };
}
export const rackTravel = st => clamp(st, -F.lock, F.lock) / 360 * F.perRev;                             // 左轉為正，齒條往左（+z）
export const wheelDeg = st => frontCorner(0, rackTravel(st)).steer * 57.2958;
// 後：一整根軸。hl、hr＝左右輪相對車身的上下；pan＝橫拉桿還在；push＝沒有橫拉桿時被推到旁邊多少
export const R = { c: V(CAR.wb, hy, 0), hubZ: 6.85, lowB: V(17.8, 2.5, 4.7), lowA: V(23.7, 2.35, 4.9), upB: V(19.4, 4.2, 3.5), upA: V(23.8, 4.0, 3.0), spA: V(23.95, 3.62, 4.0), spB: V(23.95, 6.75, 4.0), dA: V(25.0, 2.55, 4.7), dB: V(24.75, 7.7, 4.2), panB: V(25.35, 3.65, -5.1), panA: V(25.35, 3.35, 4.3), nose: V(22.2, 3.05, 0) };
const PL = R.panA.distanceTo(R.panB);
export function rearAxle(hl, hr, pan = true, push = 0) {
  const roll = -Math.atan((hl - hr) / (2 * CAR.z)), y = (hl + hr) / 2, Q = new THREE.Quaternion().setFromAxisAngle(X, roll), p = R.panA.clone().sub(R.c).applyQuaternion(Q).add(R.c); let dz = push;
  if (pan) { const dy = p.y + y - R.panB.y; dz = Math.sqrt(PL * PL - dy * dy) + R.panB.z - p.z; }
  const M = new THREE.Matrix4().compose(R.c.clone().sub(R.c.clone().applyQuaternion(Q)).add(V(0, y, dz)), Q, V(1, 1, 1));
  return { M, Q, roll, dz, at: v => v.clone().applyMatrix4(M) };
}
