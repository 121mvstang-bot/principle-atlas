// 原理圖鑑｜汽車：引擎周邊（左右水箱與電動風扇、水管、油箱與汽油泵、電瓶與電線）。車身座標：+x 車頭、+y 上、+z 右；1 單位 = 0.1 m
// 依據：水箱在引擎左右兩側、電動風扇（Wikipedia）。水箱尺寸、管路走向、油箱與電瓶位置都是推測。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1370';
import { merge, box, cyZ, cyX, cyY, hex, flange, pipe, seg, lathe } from './car-geo.js?v=1370';

const tag = (m, name, pid) => { m.userData.pk = [name, pid || null]; return m; };
// 水管：curves[2k] = 熱水（引擎 → 水箱）、[2k + 1] = 冷水（水箱 → 水泵）；k = 0 左、1 右
export function buildCooling(parent, mk, reg, { hot, pump }) {
  const g = new THREE.Group(); parent.add(g); const right = new THREE.Group(), rightH = new THREE.Group(); g.add(right); right.add(rightH); const fans = [], curves = [], V3 = (x, y, z) => new THREE.Vector3(x, y, z), TILT = 0.35;
  const add = (to, geo, col, name, o) => { const m = tag(mk(geo, col, 'cooling', o), name); to.add(m); return m; };
  for (const s of [-1, 1]) {
    const sd = s < 0 ? '左' : '右', r = new THREE.Group(); r.position.set(4.4, 5.6, s * 7.0); r.rotation.x = s * TILT; const G = s > 0 ? right : g; G.add(r);   // 水箱本地：+x 車頭、+y 沿水箱往上、−s·z 朝引擎
    const tank = y => PG.plate(PG.rect(0.5, 0.36, 0.1), -1.42, 1.42, { b: 0.04 }).translate(0, y, 0);
    add(r, merge(tank(1.08), tank(-1.08), ...[-1, 1].flatMap(e => [box(0.07, 1.9, 0.38, e * 1.36, 0, 0), box(0.2, 0.12, 0.3, e * 1.5, 0.6, 0), box(0.2, 0.12, 0.3, e * 1.5, -0.6, 0)]), cyY(0.16, 1.2, 1.36, 0.9, 0, 14)), '#2f3a42', sd + '水箱（上下水室）');
    const core = []; for (let k = 0; k < 15; k++) core.push(box(0.05, 1.8, 0.26, -1.26 + k * 0.18, 0, 0)); for (let k = 0; k < 12; k++) core.push(box(2.64, 0.016, 0.22, 0, -0.83 + k * 0.151, 0));
    add(r, merge(core), '#7f8d96', sd + '水箱散熱管與散熱片', { outline: false });
    const sh = PG.slab(PG.rect(2.6, 1.86, 0.12), 0, 0.05, { b: 0, holes: [PG.circle(0.86, 0, 0, 32)] }).translate(0, 0, -s * 0.3 - 0.025), ring = lathe([[0.86, 0], [0.91, 0], [0.91, 0.32], [0.86, 0.32]], 32, 0).translate(0, 0, s < 0 ? 0.3 : -0.62);
    const arms = [0, 1, 2].map(i => { const a = i * 2.0944 + 0.5; return seg([0, 0, -s * 0.6], [Math.cos(a) * 0.88, Math.sin(a) * 0.88, -s * 0.6], 0.035, 6); });
    add(r, merge(sh, ring, ...arms), '#3b4047', sd + '風扇罩');
    add(r, merge(cyZ(0.2, Math.min(-s * 0.56, -s * 0.9), Math.max(-s * 0.56, -s * 0.9), 0, 0, 18)), '#6a7480', sd + '風扇馬達');
    const hub = new THREE.Group(); hub.position.z = -s * 0.46; r.add(hub); fans.push(hub);
    add(hub, merge(cyZ(0.2, -0.07, 0.07, 0, 0, 16), ...Array.from({ length: 6 }, (_, i) => box(0.24, 0.64, 0.025).rotateY(0.55).translate(0, 0.5, 0).rotateZ(i * Math.PI / 3))), '#1f2429', sd + '電動風扇葉片');
    const c = Math.cos(TILT), n = Math.sin(TILT), W = (x, y, z) => V3(4.4 + x, 5.6 + y * c - z * s * n, s * 7.0 + y * s * n + z * c), up = W(-1.1, 1.08, -s * 0.25), dn = W(0.4, -1.08, -s * 0.25);
    const ho = new THREE.CatmullRomCurve3([hot.clone(), ...(s < 0 ? [V3(1.1, 7.05, -0.9), V3(0.8, 6.6, -3.0), V3(2.0, 6.55, -5.2)] : [V3(1.0, 6.9, 0.7), V3(0.55, 5.9, 2.1), V3(1.1, 5.4, 4.2), V3(2.3, 6.0, 5.6)]), up.clone().add(V3(-0.05, 0, -s * 0.45)), up]);
    const co = new THREE.CatmullRomCurve3(s < 0 ? [dn, V3(4.75, 4.42, -5.9), V3(3.7, 4.55, -4.4), V3(1.9, 4.55, -2.9), pump] : [dn, V3(4.75, 4.42, 5.9), V3(3.5, 4.4, 4.2), V3(1.6, 2.9, 2.4), V3(0.9, 2.5, -0.6), V3(1.5, 3.9, -2.4), pump]);
    [[ho, '#f08c3a', '出水管（熱水往水箱）'], [co, '#4dabf7', '回水管（冷水回水泵）']].forEach(([cv, col, nm]) => { const G = s > 0 ? rightH : g; add(G, new THREE.TubeGeometry(cv, 44, 0.13, 8), col, sd + nm); curves.push(cv);
      add(G, merge([0.015, 0.985].map(t => { const p = cv.getPointAt(t), d = cv.getTangentAt(t); return flange(p.toArray(), d.toArray(), 0.155, 0.09, 0, 12); })), '#c3c9d1', '水管束環', { outline: false }); });
  }
  const NDOT = 8, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.165, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), NDOT * curves.length);
  g.add(dots); reg('cooling', dots, dots.material, null, 'fx');
  return { root: g, right, rightH, fans, curves, dots, NDOT, len: curves.reduce((a, c) => a + c.getLength(), 0) / 2, u: 0 };
}
// 油箱（引擎兩旁）、汽油泵、油管；電瓶與電線。right：剖開時要收起來的右側零件
export function buildTanks(parent0, mk) {
  const parent = new THREE.Group(); parent0.add(parent);
  const right = new THREE.Group(); parent.add(right);
  const add = (to, geo, col, sys, name, pid, o) => { const m = tag(mk(geo, col, sys, o), name, pid); to.add(m); return m; };
  const tankR = new THREE.Group(); parent.add(tankR);
  for (const s of [-1, 1]) { const sd = s < 0 ? '左' : '右', to = s < 0 ? parent : tankR;
    // 60 L 一個，在門檻後端、引擎兩旁（octane、supercarnostalgia）；L 形是為了讓開水箱（外形推測）
    const L = PG.slab(PG.poly([[3.7, 1.98], [8.35, 1.98], [8.35, 5.75], [6.1, 5.75], [6.1, 4.15], [3.7, 4.15]], 0.22), s < 0 ? -8.2 : 4.25, s < 0 ? -4.25 : 8.2, { b: 0.1, seg: 2 });
    add(to, merge(L, cyY(0.24, 5.72, 5.95, 7.2, s * 7.4, 16), cyY(0.3, 5.95, 6.03, 7.2, s * 7.4, 16)), '#a9b0b8', 'fuel', sd + '油箱（60 L）');
    add(to, merge(...[[4.7, 4.15], [7.3, 5.75]].flatMap(([x, y]) => [box(0.18, 0.03, 4.0, x, y + 0.012, s * 6.225), box(0.18, 0.03, 4.0, x, 1.965, s * 6.225), box(0.18, y - 1.96, 0.03, x, (y + 1.97) / 2, s * 8.215), box(0.18, y - 1.96, 0.03, x, (y + 1.97) / 2, s * 4.235)])), '#3b4047', 'fuel', '油箱束帶', null, { outline: false });
    add(to, merge(cyX(0.2, 8.75, 9.4, 2.5, s * 4.7, 16), cyX(0.08, 8.33, 8.75, 2.5, s * 4.7, 8), cyY(0.12, 2.66, 2.85, 9.05, s * 4.7, 6)), '#8d5a3a', 'fuel', sd + '電動汽油泵（Bendix）');
    add(s < 0 ? parent : right, pipe([[9.05, 2.85, s * 4.7], [9.1, 3.9, s * 4.4], [9.0, 6.3, s * 3.8], [8.7, 7.75, s * 3.2], [8.2, 8.02, s * 3.06]], 0.04, 16, 6), '#c9772f', 'fuel', '汽油管', null, { outline: false }); }
  const bx = 7.3, by = 6.68, bz = -5.7;
  add(parent, merge(PG.plate(PG.rect(1.7, 1.5, 0.08), -1.15, 1.15, { b: 0.04 }).translate(bx, by, bz), box(2.36, 0.12, 1.74, bx, by + 0.62, bz)), '#23282e', 'electric', '電瓶（位置推測）');
  add(parent, merge(...[-0.8, 0.8].map(d => cyY(0.09, by + 0.75, by + 0.92, bx + d, bz + 0.5, 12)), ...[0, 1, 2, 3, 4, 5].map(i => cyY(0.1, by + 0.68, by + 0.74, bx - 0.9 + i * 0.36, bz - 0.35, 10))), '#c3c9d1', 'electric', '電瓶樁頭', null, { outline: false });
  add(parent, merge(box(2.7, 0.08, 1.9, bx, by - 0.8, bz), box(0.12, 0.35, 0.12, bx - 1, by - 0.97, bz), box(0.12, 0.35, 0.12, bx + 1, by - 0.97, bz), box(0.1, 0.06, 1.9, bx, by + 0.79, bz)), '#5b6270', 'electric', '電瓶座', null, { outline: false });
  add(parent, pipe([[bx + 0.8, by + 0.92, bz + 0.5], [8.55, by + 0.6, bz + 1.0], [8.75, 5.2, -4.0], [8.7, 3.6, -3.4], [7.8, 2.25, -2.0], [7.2, 2.2, 0.6], [7.0, 3.1, 1.3], [7.25, 3.8, 1.09]], 0.055, 34, 6), '#c0392b', 'electric', '電瓶正極線（到起動馬達）', null, { outline: false });
  add(parent, pipe([[bx - 0.8, by + 0.92, bz + 0.5], [bx - 1.0, by + 0.7, bz + 1.2], [6.2, 4.6, -3.7], [6.6, 3.8, -2.7], [6.9, 3.7, -1.95]], 0.05, 18, 6), '#23282e', 'electric', '電瓶負極線（接引擎本體）', null, { outline: false });
  return { root: parent, right, tankR };
}
