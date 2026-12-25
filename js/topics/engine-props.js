// 原理圖鑑｜引擎頁給手操作的小道具：注油針筒、卡住活塞的插銷、拉繩把手。和其他零件一樣登錄在舞台上，按在上面就能拖
import * as THREE from 'three';
import { u, COL, cyl, at, merge, lathe, box } from './engine-parts.js?v=1410';
Object.assign(COL, { grip: '#e8590c', gasoline: '#f0b429' });
const lx = (p, o) => lathe(p, { seg: 28, ...o }).rotateZ(Math.PI / 2);   // 旋轉體，軸向 −x：輪廓 [r, 往左的距離]
export const SYR = { x: -64, len: 34, y: 186, z: 4 };                     // 針筒：油從左往右推進罐子
export function regProps(stage) {
  const { pk } = stage, reg = (n, spec, from) => stage.reg(n, pk.make(n, spec), stage.root, from), S = SYR;
  reg('syrB', [{ g: lx([[0, -22], [2.2, -22], [2.2, -4], [8, -1], [8, 0], [0, 0]]), c: 'brass' }, { g: lx([[7.2, 0], [8.2, 0], [8.2, 44], [7.2, 44]]), c: 'glass', o: { glass: true } }, { g: merge([lx([[7.4, 43], [9.6, 43], [9.6, 46], [3, 46], [3, 43.500]]), lx([[8.200, 0], [9.200, 0], [9.200, 2], [8.200, 2]])]), c: 'steel' }], [-90, 0, 0]);
  reg('syrF', [{ g: lx([[0, 0], [7.1, 0], [7.1, 1], [0, 1]]), c: 'gasoline', o: { outline: false } }], [-90, 0, 0]);
  reg('syrP', [{ g: lx([[0, 0], [7.1, 0], [7.1, 4], [2.4, 4], [2.4, 40], [0, 40]]), c: 'plug' }, { g: at(box(5, 26, 9), -42, 0, 0), c: 'grip' }], [-90, 0, 0]);
  for (const n of ['syrB', 'syrF', 'syrP']) stage.state[n].home.set(u(S.x), u(S.y), u(S.z));
  // mg = 已經推進罐子的油（6–30）
  stage.syringe = mg => { const L = (30 - mg) / 24 * S.len + 1; stage.parts.syrF.scale.x = L; stage.state.syrP.home.x = u(S.x - L); return S.x - L - 42; };
  // 插銷：從右邊穿過缸壁頂住活塞
  reg('lock', [{ g: at(cyl(4.2, 38, 'x', 20), 21, 0, 0), c: 'steel' }, { g: merge([at(cyl(9, 5, 'x', 24), 40, 0, 0), at(cyl(5.500, 14, 'x', 20), 49, 0, 0)]), c: 'grip' }], [90, 0, 0]); stage.state.lock.home.set(u(52), u(140), u(6));
  // 拉繩：把手＋繩子（繩長隨拉的距離）
  reg('rope', [{ g: at(cyl(5, 44, 'y', 20), 0, 0, 0), c: 'grip' }, { g: at(cyl(3, 9, 'x', 14), -7, 0, 0), c: 'steel' }], [90, 0, 0]); reg('cord', [{ g: at(cyl(1.300, 1, 'x', 10), 0.5, 0, 0), c: 'ring', o: { outline: false } }], [0, 0, 0]);
  const R = { x: 134, y: 62, z: -92 }; stage.rope = d => { const a = [40, 126, R.z], b = [R.x + 26 + d, R.y - d * 0.12, R.z + 44], w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), c = stage.parts.cord; stage.state.rope.home.set(u(b[0]), u(b[1]), u(b[2])); stage.state.cord.home.set(u(a[0]), u(a[1]), u(a[2])); c.quaternion.setFromUnitVectors(X1, V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()); c.scale.x = w - 10; return b; };
}
const X1 = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3();
