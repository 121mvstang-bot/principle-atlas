// 原理圖鑑｜引擎頁給手操作的小道具：注油針筒、卡住活塞的插銷、拉繩把手。和其他零件一樣登錄在舞台上，按在上面就能拖
import * as THREE from 'three';
import { u, COL, cyl, at, merge, lathe, box } from './engine-parts.js?v=1420';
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
// 第 3 章：弧形拉桿（裝在汽缸頂前緣）、油針手輪（進氣道口）、三小瓶汽油
export function regProps3(stage) {
  const { pk } = stage, sec = (r0, r1, a0, a1) => { const s = new THREE.Shape(), P = (r, a) => [u(r * Math.sin(a)), -u(r * Math.cos(a))]; for (let i = 0; i <= 40; i++) s[i ? 'lineTo' : 'moveTo'](...P(r1, a0 + (a1 - a0) * i / 40)); for (let i = 40; i >= 0; i--) s.lineTo(...P(r0, a0 + (a1 - a0) * i / 40)); s.closePath(); return s; }, H = 0.86, flat = (s, t, y) => new THREE.ExtrudeGeometry(s, { depth: u(t), bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, u(y), 0);
  stage.reg('qdB', pk.make('qdB', [{ g: flat(sec(57, 78, -H - 0.1, H + 0.1), 5, -5), c: 'steel' }, { g: flat(sec(65.500, 69.500, -H, H), 0.4, 0.05), c: 'ring', o: { outline: false } }, { g: merge(Array.from({ length: 11 }, (_, i) => { const a = (i / 5 - 1) * H; return flat(sec(71.500, i % 5 ? 74.500 : 77, a - 0.007, a + 0.007), 0.4, 0.05); })), c: 'plug', o: { outline: false } }]), stage.root, [0, 0, 90]);
  stage.reg('qdK', pk.make('qdK', [{ g: at(cyl(3, 14, 'y', 16), 0, 6, 0), c: 'steel' }, { g: merge([at(cyl(7.500, 7, 'y', 24, 6.500), 0, 14, 0), at(cyl(6.500, 3, 'y', 24, 3), 0, 19, 0)]), c: 'grip' }]), stage.root, [0, 0, 90]);
  // k：0–1（左到右），y：高度；回傳把手的位置
  stage.quad = (k, y = 218) => { const a = (k * 2 - 1) * H, p = [67 * Math.sin(a), y, 67 * Math.cos(a)]; stage.state.qdB.home.set(0, u(y), 0); stage.state.qdK.home.set(u(p[0]), u(y), u(p[2])); return [p[0], y + 14, p[2]]; };
  stage.quadMove = d => d / 67 / (2 * H);                                  // 左右拖 d mm = 拉桿走幾成
  // 油針手輪：轉緊（順時針）油多
  const grip = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; grip.push(at(cyl(2.600, 6, 'z', 10), 13 * Math.cos(a), 13 * Math.sin(a), 0)); }
  stage.reg('tapB', pk.make('tapB', [{ g: merge([at(cyl(5, 16, 'z', 20), 0, 0, -9), cyl(3, 26, 'x', 14).rotateZ(-0.62).translate(u(13), u(-9), u(-10))]), c: 'brass' }]), stage.headG, [-90, 0, 0]); stage.reg('tapW', pk.make('tapW', [{ g: merge([cyl(13, 5, 'z', 36), ...grip]), c: 'grip' }, { g: at(box(2.400, 9, 1), 0, 7, 3), c: 'plug', o: { outline: false } }]), stage.headG, [-90, 0, 0]);
  stage.state.tapB.home.set(u(-88), u(66), u(6)); stage.state.tapW.home.set(u(-88), u(66), u(6));
  // 冷卻水開關（4.4）
  stage.reg('wtP', pk.make('wtP', [{ g: merge([at(cyl(6, 40, 'x', 24), 78, 112, -6), at(cyl(9, 12, 'x', 24), 92, 112, -6), at(cyl(5, 18, 'z', 20), 92, 112, 4)]), c: 'brass' }]), stage.root, [90, 0, 0]);
  const w2 = []; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; w2.push(at(cyl(3.200, 13, 'y', 12).rotateZ(-a), 9 * Math.sin(a), 9 * Math.cos(a), 0)); } stage.reg('wtW', pk.make('wtW', [{ g: merge([cyl(5, 7, 'z', 24), ...w2, ...[0, 1, 2, 3].map(i => at(cyl(4.600, 7, 'z', 16), 17 * Math.sin(i * Math.PI / 2), 17 * Math.cos(i * Math.PI / 2), 0))]), c: 'grip' }]), stage.root, [90, 0, 0]); stage.state.wtW.home.set(u(92), u(112), u(15));
  // 汽油瓶：瓶蓋上寫辛烷值
  const lab = (t, c) => { const v = document.createElement('canvas'); v.width = v.height = 128; const g = v.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = '700 74px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 70); const x = new THREE.CanvasTexture(v); x.colorSpace = THREE.SRGBColorSpace; return x; };
  stage.reg('rack', pk.make('rack', [{ g: at(box(34, 5, 92), -68, -2.500, 0), c: 'steel' }]), stage.root, [-90, 0, 0]); stage.state.rack.home.y = u(214);
  [['92', '#868e96'], ['95', '#1971c2'], ['98', '#2f9e44']].forEach(([t, c], i) => { COL['oc' + t] = c; const n = 'oct' + t, G = pk.make(n, [{ g: at(cyl(10.500, 13, 'y', 28), 0, 6.500, 0), c: 'gasoline' }, { g: at(cyl(12, 6, 'y', 28), 0, 16, 0), c: 'oc' + t }]), m = new THREE.MeshBasicMaterial({ map: lab(t, c) }); m.userData.base = 1; const f = new THREE.Mesh(new THREE.CircleGeometry(u(11), 28).rotateX(-Math.PI / 2).translate(0, u(19.200), 0), m); f.userData.part = n; G.add(f); G.userData.mats.push(m); stage.reg(n, G, stage.root, [-90, 0, 0]); stage.state[n].home.set(u(-76), u(214), u((i - 1) * 30)); });
}
const X1 = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3();
