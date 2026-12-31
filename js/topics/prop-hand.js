// 原理圖鑑｜螺旋槳頁的手：1 拉槳尖改槳徑、拉推力箭頭  2 左右拖剖面換位置  3 扳葉片改攻角  4 扳葉片改螺距、按槳轂加葉片  5 拉槳尖、撥快、按槳轂  6 把槳或地面推近
import * as THREE from 'three';
import { grabLab, proxy } from './grab-lab.js?v=1490';
const V = (...p) => new THREE.Vector3(...p), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), O = V(0, 0, 0), r1 = x => Math.round(x * 10) / 10;
export function propHand({ renderer, scene, camera, active, ps, W, resync }) {
  const G = grabLab({ view: 'prop', renderer, scene, camera, active, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }), on = (...a) => () => a.includes(ps.step), IN = 0.127;   // 1 吋槳徑 = 0.127 場景單位的半徑
  const rim = proxy(new THREE.TorusGeometry(1, 0.1, 8, 72).rotateX(Math.PI / 2), scene), disc = proxy(new THREE.CylinderGeometry(0.88, 0.88, 0.05, 48), scene), sec = proxy(new THREE.BoxGeometry(0.02, 1, 1), scene), up = V(0, 1, 0);
  const tip = { kind: 'lin', objs: () => [rim], glow: () => W.blades(), at: () => V(W.R(), 0, 0), arrowAt: () => V(W.R() * 1.02, 0.06, 0), dir: () => V(1, 0, 0), start: () => { tip.D0 = ps.D; }, move: (d, s) => { ps.D = r1(clamp(tip.D0 + s / IN, 4, 14)); resync(); } };
  G.add({ ...tip, on: on(0), r: 0.2 }); G.add({ ...tip, on: on(4), r: 0.36 });
  G.add({ on: on(0), objs: () => [W.aT], at: () => V(0, 0.45 + ps.T * 0.09, 0), arrowAt: () => V(0.24, 0.4 + ps.T * 0.09, 0), dir: () => up, r: 0.2, pad: 0.16, move: d => { ps.T = clamp(ps.T + d / 0.09, 0.5, 10); resync(); } });
  G.add({ on: on(1), objs: () => [sec], glow: () => [W.blades()[0]], at: () => V(ps.rr * W.R(), 0, 0), arrowAt: () => V(ps.rr * W.R() + 0.02, 0.62 * W.c(), 0.1 * W.c()), dir: () => V(0, 0, -1), get r() { return 0.2 * W.c(); }, move: d => { ps.rr = clamp(ps.rr + d / W.c() * 0.4, 0.2, 0.98); resync(); } });
  G.add({ on: on(2), kind: 'rot', objs: () => [sec], glow: () => [W.blades()[0]], at: () => V(ps.rr * W.R() + 0.02, 0, 0), dir: () => V(-1, 0, 0), get r() { return 0.62 * W.c(); }, turn: 1.2, move: d => { ps.alpha = clamp(ps.alpha + d * 57.3, -6, 22); resync(); } });
  G.add({ on: on(3), objs: () => [disc], glow: () => W.blades(), at: () => V(W.R() * 0.7, 0, 0), arrowAt: () => V(W.R() * 1.08, 0.1, 0), dir: () => up, r: 0.18, start: () => { W.hold(true); }, move: d => { ps.P = clamp(ps.P + d * 3.2, 2, 7); resync(); }, end: () => { ps.P = r1(ps.P); W.hold(false); resync(); } });
  G.add({ on: on(3, 4), kind: 'press', objs: () => [W.hub], at: () => O, start: () => { ps.B = ps.B >= 5 ? 2 : ps.B + 1; resync(); } });
  G.add({ on: on(4), kind: 'rot', objs: () => [disc], glow: () => W.blades(), at: () => O, arrowAt: () => V(0, 0.1, 0), dir: () => up, get r() { return W.R() * 0.55; }, turn: 2.4, move: d => { ps.rpm = Math.round(clamp(ps.rpm - d * 2600, 1000, 20000) / 10) * 10; resync(); } });
  G.add({ on: on(5), objs: () => [disc, W.hub, W.bell], glow: () => [...W.blades(), W.hub, W.bell], at: () => O, arrowAt: () => V(W.R() * 1.12, 0, 0), dir: () => up, r: 0.2, move: d => { ps.h = clamp(ps.h + d / W.R(), 0.6, 5); resync(); } });
  G.add({ on: on(5), objs: () => [W.ground], at: () => V(0, -ps.h * W.R(), 0), arrowAt: () => V(1.5, -ps.h * W.R() + 0.2, 1.1), dir: () => V(0, -1, 0), r: 0.2, move: d => { ps.h = clamp(ps.h + d / W.R(), 0.6, 5); resync(); } });
  return { find: id => ({ rim: [rim], disc: [disc] })[id], reset: () => G.reset(), get dragging() { return G.dragging; }, tick(dt) { const R = W.R(), c = W.c(); rim.scale.setScalar(R); disc.scale.set(R, 1, R); sec.scale.set(1, 1.5 * c, 2 * c); sec.position.set(ps.rr * R + 0.01, 0, -0.2 * c); return G.tick(dt); } };
}
