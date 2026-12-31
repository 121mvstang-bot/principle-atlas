// 原理圖鑑｜Corolla Cross 底盤的連桿計算：只算位置，不建零件。左右共用「外側為 +z」的座標，右側由骨架鏡像。
import * as THREE from 'three';
import { CAR } from './cross-spec.js?v=1470';
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Z = V(0, 0, 1);
// 硬點（推測，依照麥花臣與扭力樑的常見比例排）
export const F = { hub: V(0, CAR.Rl, 7.8), ball: V(-0.05, 2.25, 7.15), pivot: V(0, 2.35, 3.75), bushF: 0.95, bushR: 3.1, top: V(0.45, 9.0, 5.55), strut: V(0.12, 3.9, 6.2), tie: V(1.4, 3.2, 6.55), rack: V(2.4, 3.2, 3.35), cv: V(0, 3.3, 6.9), perRev: 0.52, lock: 480 };
export const R = { hub: V(26.4, CAR.Rl, 7.85), pivot: V(22.3, 3.15, 5.75), spLo: V(25.1, 2.98, 5.05), spUp: V(25.1, 5.72, 5.05), dLo: V(27.4, 2.75, 5.95), dUp: V(26.9, 7.55, 5.75), beamX: 24.1 };
const tieLen = F.tie.distanceTo(F.rack), cross = (a, b) => a.y * b.z - a.z * b.y, L0 = F.ball.z - F.pivot.z, H0 = F.ball.y - F.pivot.y, a0 = Math.atan2(H0, L0), AL = Math.hypot(L0, H0);
// 前輪一側：h = 車輪上下、dz = 齒條往外側移動多少。回傳轉向節的矩陣、下臂角度、支柱長度…
export function frontCorner(h, dz) {
  const a = Math.asin(Math.max(-1, Math.min(1, (H0 + h) / AL))), arm = a - a0, B = V(F.ball.x, F.pivot.y + AL * Math.sin(a), F.pivot.z + AL * Math.cos(a));
  const u0 = F.top.clone().sub(F.strut), s0 = F.strut.clone().sub(F.ball), f = p => { const u = u0.clone().applyAxisAngle(X, p), s = s0.clone().applyAxisAngle(X, p).add(B); return cross(u, F.top.clone().sub(s)); };
  let p0 = 0, p1 = 0.02, f0 = f(p0), f1 = f(p1); for (let i = 0; i < 6 && Math.abs(f1 - f0) > 1e-12; i++) { const p = p1 - f1 * (p1 - p0) / (f1 - f0); p0 = p1; f0 = f1; p1 = p; f1 = f(p); }   // 支柱軸線一定要通過上座
  const u = u0.clone().applyAxisAngle(X, p1), s = s0.clone().applyAxisAngle(X, p1).add(B), k = (F.top.y - s.y) / u.y, dx = F.top.x - (s.x + u.x * k), Q0 = new THREE.Quaternion().setFromAxisAngle(Z, -dx / (F.top.y - B.y)).multiply(new THREE.Quaternion().setFromAxisAngle(X, p1));
  const axis = F.top.clone().sub(B).normalize(), rack = F.rack.clone(); rack.z += dz; const t0 = F.tie.clone().sub(F.ball).applyQuaternion(Q0), g = w => t0.clone().applyAxisAngle(axis, w).add(B).distanceTo(rack) - tieLen;
  let w0 = 0, w1 = 0.05, g0 = g(w0), g1 = g(w1); for (let i = 0; i < 8 && Math.abs(g1 - g0) > 1e-12; i++) { const w = Math.max(-0.75, Math.min(0.75, w1 - g1 * (w1 - w0) / (g1 - g0))); w0 = w1; g0 = g1; w1 = w; g1 = g(w); }   // 橫拉桿長度不變 → 車輪轉角
  const Q = new THREE.Quaternion().setFromAxisAngle(axis, w1).multiply(Q0), M = new THREE.Matrix4().compose(B.clone().sub(F.ball.clone().applyQuaternion(Q)), Q, V(1, 1, 1)), at = p => p.clone().applyMatrix4(M);
  return { M, Q, arm, steer: w1, camber: p1, rack, tie: at(F.tie), cv: at(F.cv), ball: B, at };
}
export function rearArm(h) { const th = Math.asin(h / (R.hub.x - R.pivot.x)), M = new THREE.Matrix4().makeTranslation(R.pivot.x, R.pivot.y, 0).multiply(new THREE.Matrix4().makeRotationZ(th)).multiply(new THREE.Matrix4().makeTranslation(-R.pivot.x, -R.pivot.y, 0)); return { th, M, at: p => p.clone().applyMatrix4(M) }; }
export const rackTravel = steer => -Math.max(-F.lock, Math.min(F.lock, steer)) / 360 * F.perRev;   // 車身座標 +z（左）為正；左轉時齒條往右
export const ang = (s, k) => k === 'fl' ? s.ang.wl ?? s.ang.wheel : k === 'fr' ? s.ang.wr ?? s.ang.wheel : s.ang.wheel;   // 左右前輪轉彎時不同速
