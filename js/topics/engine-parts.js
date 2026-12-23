// 原理圖鑑｜引擎頁（#engine）的零件：尺寸表（名稱、樞軸、大小）＋程序化幾何
// 之後 CAD 單缸零件到位時，只要用同名、同樞軸的幾何取代 BUILD[name]，其他程式不用改（交接規格：ENGINE_CAD_REQUEST.md）。
// 座標：曲軸中心 = 原點，曲軸沿 z（+z 朝讀者）、汽缸沿 +y、進氣在 −x、排氣在 +x；剖切面 z = 0，前半（z > 0）拿掉。長度單位 mm，乘 K 變成場景單位。
import * as THREE from 'three';
import { lookMat, sectionMat } from './lab-look.js?v=1370';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const K = 0.05, u = v => v * K;
export const DIM = {
  bore: 80, stroke: 80, rod: 130, r: 40,
  liner: { ro: 47, yb: 86, yt: 218 },            // 汽缸套：外半徑、下緣、上緣（缸頭底面，壓縮比 9 時）
  piston: { ch: 38, belt: 25, skirt: 30, bot: 60, pinR: 10, pinL: 62 },   // 活塞銷中心到活塞頂 38
  rings: [[5, 2], [11.5, 2], [18, 3.4]],         // 環槽：離活塞頂、環高
  crank: { pinR: 21, pinL: 24, jR: 23, webT: 13, cwR: 62 },
  fly: { r: 150, t: 40, z: -92 },
  valve: { in: { x: -19.5, d: 32 }, ex: { x: 20.5, d: 27 }, stem: 3.2, len: 108, lift: 9 },
  plug: { x: 1.5, z: -12.5 },
  cam: { y: 128, rb: 14, lift: 9, w: 13 },       // 凸輪軸中心離缸頭底面 128
  chain: { z: -62, rc: 17, rs: 34 },             // 正時鏈條平面、曲軸與凸輪軸鏈輪節圓半徑（1：2）
};
const V3 = THREE.Vector3;

// ---------- 幾何工具 ----------
// 旋轉體：profile 為封閉多邊形 [[r, y]…]（mm）；a0–a1 為繞 y 軸的角度範圍（0 = +x 方向，逆 z 為正），硬邊保留
export function lathe(profile, { a0 = 0, a1 = Math.PI * 2, seg = 56, open = false, crease = 0.5 } = {}) {
  let P = profile.map(p => [u(p[0]), u(p[1])]);
  let ar = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; ar += a[0] * b[1] - b[0] * a[1]; }
  if (ar < 0) P = P.reverse();
  const n = P.length, E = open ? n - 1 : n, N = [];
  for (let i = 0; i < E; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; N.push([dy / l, -dx / l]); }
  const avg = (i, j) => { const a = N[i], b = N[j]; if (!a || !b) return a || b; const d = a[0] * b[0] + a[1] * b[1]; if (d < Math.cos(crease)) return null; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const pos = [], nor = [], idx = [];
  for (let i = 0; i < E; i++) {
    const a = P[i], b = P[(i + 1) % n]; if (a[0] < 1e-6 && b[0] < 1e-6) continue;
    const na = avg((i - 1 + E) % E, i) || N[i], nb = avg(i, (i + 1) % E) || N[i], base = pos.length / 3;
    for (let s = 0; s <= seg; s++) { const t = a0 + (a1 - a0) * s / seg, c = Math.cos(t), z = -Math.sin(t);
      pos.push(a[0] * c, a[1], a[0] * z, b[0] * c, b[1], b[0] * z); nor.push(na[0] * c, na[1], na[0] * z, nb[0] * c, nb[1], nb[0] * z);
      if (s < seg) { const k = base + s * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}
const shapeOf = pts => { const s = new THREE.Shape(); pts.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](u(p[0]), u(p[1]))); s.closePath(); return s; };
// 後半剖（z < 0）＋剖面蓋（z = 0）
export const halfLathe = (profile, o = {}) => lathe(profile, { a0: 0, a1: Math.PI, seg: 32, ...o });
export const sectionCaps = (...profiles) => mergeGeometries(profiles.flatMap(p => [new THREE.ShapeGeometry(shapeOf(p)), new THREE.ShapeGeometry(shapeOf(p.map(([x, y]) => [-x, y])))]));
export const cyl = (r, len, axis = 'y', seg = 32, r2 = r) => { const g = new THREE.CylinderGeometry(u(r2), u(r), u(len), seg); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); return g; };
export const box = (x, y, z) => new THREE.BoxGeometry(u(x), u(y), u(z));
export const at = (g, x, y, z) => g.translate(u(x), u(y), u(z));
export const merge = list => mergeGeometries(list.map(g => { const h = g.index ? g : g; h.deleteAttribute && h.getAttribute('uv') === undefined && h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(h.getAttribute('position').count * 2), 2)); return h.index ? h.toNonIndexed() : h; }));
export function extrude(shape, depth, { bevel = 0, z = 0, curve = 24 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: u(depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: u(bevel), bevelSize: u(bevel), bevelOffset: -u(bevel), bevelSegments: 2, curveSegments: curve }); g.translate(0, 0, u(z + bevel)); return g;
}
const S = () => new THREE.Shape();
const arcPts = (cx, cy, r, a, b, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });

// ---------- 零件幾何：每一項回傳 [{ g 幾何, c 顏色 key, o 選項 }…]，樞軸寫在註解 ----------
export const COL = { iron: '#97a1ac', rod: '#4b9c8d', inner: '#dfe4e9', bore: '#2b343f', sec: '#cd8f84', alu: '#bcc4cd', aluD: '#9ea8b3', ring: '#2f3843', steel: '#7f90a3', crank: '#5b80bd', cw: '#3f649f', fly: '#66707c', lid: '#7d8ea1', plug: '#d3d8de', brass: '#c59a35', vin: '#3f8fdc', vex: '#d0622f', cam: '#c99a28', spring: '#4d5a68', chain: '#46525f', head: '#7f90a3', oil: '#c9851f', fuel: '#f0b429', water: '#4aa6e0', inj: '#6d8298', stand: '#4e5763' };

export const BUILD = {
  // 汽缸套（後半）；樞軸：原點
  liner() { const { ro, yb, yt } = DIM.liner, R = 40, p = [[R, yb], [R + 3, yb - 2], [ro, yb], [ro, yt - 9], [ro + 9, yt - 9], [ro + 9, yt], [R, yt]];
    return [{ g: halfLathe([[R + 0.6, yb], [ro, yb], [ro, yt - 9], [ro + 9, yt - 9], [ro + 9, yt], [R + 0.6, yt]]), c: 'iron' },
      { g: lathe([[R, yt], [R, yb]].reverse().concat([[R + 0.5, yb], [R + 0.5, yt]]), { a0: 0, a1: Math.PI, seg: 40 }), c: 'bore', o: { outline: false } },
      { g: sectionCaps([[R, yb], [ro, yb], [ro, yt - 9], [ro + 9, yt - 9], [ro + 9, yt], [R, yt]]), c: 'sec', o: { outline: false, flat: true } }]; },
  // 1.1 的短容器（之後換成長汽缸）
  linerS() { const R = 40, p = [[R, 160], [47, 160], [47, 209], [56, 209], [56, 218], [R, 218]];
    return [{ g: halfLathe([[R + 0.6, 160], ...p.slice(1, 5), [R + 0.6, 218]]), c: 'iron' }, { g: lathe([[R + 0.5, 160], [R + 0.5, 218], [R, 218], [R, 160]], { a0: 0, a1: Math.PI, seg: 40 }), c: 'bore', o: { outline: false } }, { g: sectionCaps(p), c: 'sec', o: { outline: false, flat: true } }]; },
  // 1.1 的固定底板；樞軸：底板頂面中心（y = 0）
  floor() { const p = [[0, 0], [39.8, 0], [39.8, -18], [0, -18]]; return [{ g: halfLathe(p), c: 'lid' }, { g: sectionCaps(p), c: 'sec', o: { outline: false, flat: true } }]; },
  // 1.x 的平蓋；樞軸：蓋子底面中心
  lid() { const p = [[7.2, 0], [56, 0], [56, 13], [30, 13], [26, 22], [7.2, 22]]; const bolts = [];
    for (const a of [22, 65, 115, 158]) { const x = 51 * Math.cos(a * Math.PI / 180), z = -51 * Math.sin(a * Math.PI / 180); bolts.push(at(cyl(4.6, 6, 'y', 6), x, 16, z), at(cyl(2.8, 5, 'y', 12), x, 21, z)); }
    return [{ g: halfLathe(p), c: 'lid' }, { g: sectionCaps(p), c: 'sec', o: { outline: false, flat: true } }, { g: merge(bolts), c: 'steel' }]; },
  // 火星塞；樞軸：電極間隙中心的正上方、螺牙底面（= 缸頭底面）
  plug() { return [
      { g: merge([at(cyl(6.6, 22, 'y', 20), 0, 11, 0), at(cyl(10, 9, 'y', 6), 0, 26, 0), at(cyl(8, 3, 'y', 20), 0, 32, 0)]), c: 'steel' },
      { g: lathe([[0, 33], [5.6, 33], [5.6, 40], [4.6, 42], [5.6, 44], [4.6, 46], [5.6, 48], [4.6, 50], [4.4, 60], [0, 60]], { seg: 20, crease: 0.9 }), c: 'plug' },
      { g: at(cyl(2.6, 8, 'y', 14), 0, 64, 0), c: 'brass' },
      { g: merge([at(cyl(1.1, 4, 'y', 10), 0, -1.6, 0), at(box(1.6, 8, 2.4), 5.4, -3, 0), at(box(7, 1.4, 2.4), 2.7, -7, 0)]), c: 'steel', o: { outline: false } }]; },
  // 活塞；樞軸：活塞銷中心
  piston() { const { ch, belt, bot, pinR } = DIM.piston, R = 39.4, pr = [[0, ch], [R - 1.2, ch], [R, ch - 1.2]];
    for (const [d, h] of DIM.rings) pr.push([R, ch - d], [R - 3.6, ch - d], [R - 3.6, ch - d - h], [R, ch - d - h]);
    pr.push([R, ch - belt], [R - 5, ch - belt], [R - 7, ch - belt + 3], [0, ch - belt + 3]);
    const sk = []; for (const s of [0, 1]) sk.push(lathe([[R, ch - belt], [R, ch - bot + 2], [R - 0.8, ch - bot], [R - 4, ch - bot], [R - 4, ch - belt]], { a0: s * Math.PI - 0.92, a1: s * Math.PI + 0.92, seg: 26 }));
    // 裙部側邊與銷座：左右兩片裙部之間用銷座連接，中間看得到連桿小頭
    const boss = []; for (const s of [-1, 1]) { const b = new THREE.Shape(); arcPts(0, 0, pinR + 5, 180, 360).forEach((p, i) => b[i ? 'lineTo' : 'moveTo'](u(p[0]), u(p[1]))); b.lineTo(u(19), u(ch - belt + 1)); b.lineTo(u(-19), u(ch - belt + 1)); b.closePath(); const h = new THREE.Path(); h.absarc(0, 0, u(pinR), 0, Math.PI * 2, true); b.holes.push(h); boss.push(extrude(b, 9, { z: s > 0 ? 12 : -21 })); }
    return [{ g: lathe(pr, { seg: 64 }), c: 'alu' }, { g: merge(sk), c: 'alu' }, { g: merge(boss), c: 'aluD' }]; },
  pin() { return [{ g: cyl(DIM.piston.pinR - 0.2, 46, 'z', 28), c: 'steel' }]; },   // 樞軸：活塞銷中心
  // 三道活塞環（開口朝前方偏右，讀者看得到端隙）；樞軸：活塞銷中心
  rings() { const { ch } = DIM.piston; return DIM.rings.map(([d, h], i) => ({ g: lathe([[36.2, ch - d - h + 0.15], [40.0, ch - d - h + 0.15], [40.0, ch - d - 0.15], [36.2, ch - d - 0.15]], { a0: -1.1 + i * 0.5 + 0.045, a1: -1.1 + i * 0.5 + Math.PI * 2 - 0.045, seg: 72 }), c: 'ring', o: { outline: false } })); },
  // 連桿；樞軸：大端中心，小端在 +y 130
  rod() { const L = DIM.rod, big = S(), cap = S(); const hole = (sh, r, y = 0) => { const h = new THREE.Path(); h.absarc(0, u(y), u(r), 0, Math.PI * 2, true); sh.holes.push(h); };
    big.absarc(0, 0, u(30), 0, Math.PI * 2); hole(big, DIM.crank.pinR + 0.4); const small = S(); small.absarc(0, u(L), u(16), 0, Math.PI * 2); hole(small, DIM.piston.pinR, L);
    const rail = []; for (const s of [-1, 1]) rail.push(shapeOf([[s * 19, 21], [s * 13, 21], [s * 7.5, L - 12], [s * 11.5, L - 12]]));
    const web = shapeOf([[-15, 22], [15, 22], [9, L - 12], [-9, L - 12]]);
    const bolts = [-1, 1].flatMap(s => [at(cyl(4.6, 32, 'y', 16), s * 32, 0, 0), at(cyl(6, 6, 'y', 6), s * 32, -18, 0), at(cyl(5.4, 5, 'y', 16), s * 32, 17, 0)]);
    const ear = shapeOf([[-38, -14], [38, -14], [38, 14], [-38, 14]]); hole(ear, 29);
    return [{ g: merge([extrude(big, 20, { bevel: 1.2, z: -10, curve: 40 }), extrude(small, 20, { bevel: 1, z: -10, curve: 32 })]), c: 'rod' },
      { g: merge([...rail.map(r => extrude(r, 13, { z: -6.5 })), extrude(web, 5, { z: -2.5 })]), c: 'rod' }, { g: extrude(ear, 15, { z: -7.5 }), c: 'rod' }, { g: merge(bolts), c: 'steel' }]; },
  // 曲軸本體（主軸頸、曲柄銷、後曲柄臂）；樞軸：曲軸中心，曲柄銷在 +y 40
  crank() { const { pinR, pinL, jR, webT } = DIM.crank, zw = pinL / 2;
    const web = S(); { const a = 34; web.moveTo(u(30), u(-8)); web.lineTo(u(27), u(40)); web.absarc(0, u(40), u(27), 0, Math.PI, false); web.lineTo(u(-30), u(-8)); web.absarc(0, 0, u(31), Math.PI * 1.09, Math.PI * 1.91, false); web.closePath(); }
    return [{ g: merge([at(cyl(pinR, pinL + 2, 'z', 36), 0, 40, 0), at(cyl(jR, 32, 'z', 36), 0, 0, -(zw + webT + 16)), at(cyl(13, 62, 'z', 28), 0, 0, -(zw + webT + 60)), extrude(web, webT, { bevel: 1.2, z: -zw - webT })]), c: 'crank' }]; },
  // 前曲柄臂與前主軸頸（畫成半透明，避免擋住連桿）
  crankF() { const { pinL, jR, webT } = DIM.crank, zw = pinL / 2, web = S(); web.moveTo(u(30), u(-8)); web.lineTo(u(27), u(40)); web.absarc(0, u(40), u(27), 0, Math.PI, false); web.lineTo(u(-30), u(-8)); web.absarc(0, 0, u(31), Math.PI * 1.09, Math.PI * 1.91, false); web.closePath();
    return [{ g: extrude(web, webT, { bevel: 1.2, z: zw }), c: 'crank', o: { ghost: 0.22 } }, { g: at(cyl(jR, 26, 'z', 36), 0, 0, zw + webT + 13), c: 'crank', o: { ghost: 0.22 } }]; },
  // 平衡重（後片實心、前片半透明）；樞軸：曲軸中心，重心在 −y
  cw() { const { pinL, webT, cwR } = DIM.crank, zw = pinL / 2, s = S(); arcPts(0, 0, cwR, 200, 340, 36).forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](u(p[0]), u(p[1]))); s.lineTo(u(29), u(-9)); arcPts(0, 0, 30.6, 343, 197, 20).forEach(p => s.lineTo(u(p[0]), u(p[1]))); s.closePath();
    return [{ g: extrude(s, webT + 5, { bevel: 1.2, z: -zw - webT - 4 }), c: 'cw' }, { g: extrude(s, webT, { bevel: 1.2, z: zw }), c: 'cw', o: { ghost: 0.22 } }]; },
  // 飛輪（外徑 1 個單位，依滑桿縮放 x、y）；樞軸：曲軸中心、飛輪厚度中央
  fly() { const t = DIM.fly.t, R = 100, sp = []; const rim = S(); rim.absarc(0, 0, u(R), 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, 0, u(R * 0.76), 0, Math.PI * 2, true); rim.holes.push(h);
    const disc = S(); disc.absarc(0, 0, u(R * 0.78), 0, Math.PI * 2); for (let k = 0; k < 6; k++) { const a = (k + 0.5) * Math.PI / 3, p = new THREE.Path(); p.absarc(Math.cos(a) * u(R * 0.5), Math.sin(a) * u(R * 0.5), u(R * 0.155), 0, Math.PI * 2, true); disc.holes.push(p); }
    const tm = shapeOf([[-3, R * 0.8], [3, R * 0.8], [3, R * 0.97], [-3, R * 0.97]]);
    return [{ g: extrude(rim, t, { bevel: 1.5, z: -t / 2, curve: 64 }), c: 'fly' }, { g: extrude(disc, t * 0.42, { z: -t * 0.21, curve: 48 }), c: 'fly' }, { g: at(cyl(R * 0.26, t * 0.8, 'z', 40), 0, 0, 0), c: 'cw' }, { g: extrude(tm, 1.2, { z: t / 2 }), c: 'brass', o: { outline: false } }]; },
  // 曲軸箱（後半殼）；樞軸：原點
  ccase() { const o = [[-47, 90], [-60, 82], [-84, 40], [-84, -62], [-74, -100], [74, -100], [84, -62], [84, 40], [60, 82], [47, 90]], w = 7;
    const i = [[-40.6, 90], [-54, 77], [-77, 37], [-77, -60], [-69, -93], [69, -93], [77, -60], [77, 37], [54, 77], [40.6, 90]];
    const L = [o[0], o[1], o[2], o[3], o[4], [0, -100], [0, -93], i[4], i[3], i[2], i[1], i[0]], Rr = L.map(([x, y]) => [-x, y]);
    const back = shapeOf(o); const bh = new THREE.Path(); bh.absarc(0, 0, u(DIM.crank.jR + 0.6), 0, Math.PI * 2, true); back.holes.push(bh);
    const boss = S(); boss.absarc(0, 0, u(37), 0, Math.PI * 2); const b2 = new THREE.Path(); b2.absarc(0, 0, u(DIM.crank.jR + 0.6), 0, Math.PI * 2, true); boss.holes.push(b2);
    return [{ g: merge([extrude(shapeOf(L), 38, { z: -38 }), extrude(shapeOf(Rr), 38, { z: -38 })]), c: 'iron' }, { g: extrude(back, 7, { z: -45 }), c: 'iron' }, { g: extrude(boss, 9, { z: -53, curve: 40 }), c: 'iron' },
      { g: (() => { const p = shapeOf([...i.slice(0, 10)]), h = new THREE.Path(); h.absarc(0, 0, u(DIM.crank.jR + 0.6), 0, Math.PI * 2, true); p.holes.push(h); return new THREE.ShapeGeometry(p, 32).translate(0, 0, u(-37.6)); })(), c: 'inner', o: { outline: false } },
      { g: merge([shapeOf(L), shapeOf(Rr)].map(s => new THREE.ShapeGeometry(s).translate(0, 0, u(0.15)))), c: 'sec', o: { outline: false, flat: true } }]; },
  // 玻璃缸頭用的整圈缸壁上緣（從上往下看時，前半也看得到汽缸邊界）
  ringF() { return [{ g: lathe([[40.2, 186], [47, 186], [47, 209], [56, 209], [56, 218], [40.2, 218]], { a0: Math.PI, a1: Math.PI * 2, seg: 40 }), c: 'iron' }]; },
  // 從上往下看時用的整圈汽缸：上面的法蘭與缸壁是一整件，沒有前後半的接縫；y = 186 以下仍是後半剖
  linerT() { const R = 40, f = S(); f.absarc(0, 0, u(56), 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, 0, u(R + 0.6), 0, Math.PI * 2, true); f.holes.push(h);
    for (const a of [22, 65, 115, 158, 202, 245, 295, 338]) { const t = a * Math.PI / 180, b = new THREE.Path(); b.absarc(u(51 * Math.cos(t)), u(51 * Math.sin(t)), u(2.6), 0, Math.PI * 2, true); f.holes.push(b); }
    return [{ g: extrude(f, 9, { bevel: 0.7, curve: 72 }).rotateX(-Math.PI / 2).translate(0, u(209), 0), c: 'iron' },
      { g: lathe([[R + 0.6, 186], [47, 186], [47, 209.2], [R + 0.6, 209.2]], { seg: 80 }), c: 'iron' }, { g: halfLathe([[R + 0.6, 86], [46, 86], [47, 87], [47, 186], [R + 0.6, 186]], { seg: 40 }), c: 'iron' },
      { g: merge([lathe([[R + 0.62, 186], [R + 0.62, 217.4], [R, 217.4], [R, 186]], { seg: 80 }), lathe([[R + 0.62, 86], [R + 0.62, 186], [R, 186], [R, 86]], { a0: 0, a1: Math.PI, seg: 40 })]), c: 'bore', o: { outline: false } },
      { g: sectionCaps([[R, 86], [47, 86], [47, 186], [R, 186]]), c: 'sec', o: { outline: false, flat: true } }]; },
  // 試車台的兩座鑄鐵腳座；樞軸：機座底面（y = −100）。中段（userData.leg）依離地高度伸縮
  stand() { return [-1, 1].flatMap(s => { const X = s * 92, slab = (w, d, t, y) => { const r = S(), a = 4; r.moveTo(u(-w / 2 + a), u(-d / 2)); r.lineTo(u(w / 2 - a), u(-d / 2)); r.quadraticCurveTo(u(w / 2), u(-d / 2), u(w / 2), u(-d / 2 + a)); r.lineTo(u(w / 2), u(d / 2 - a)); r.quadraticCurveTo(u(w / 2), u(d / 2), u(w / 2 - a), u(d / 2)); r.lineTo(u(-w / 2 + a), u(d / 2)); r.quadraticCurveTo(u(-w / 2), u(d / 2), u(-w / 2), u(d / 2 - a)); r.lineTo(u(-w / 2), u(-d / 2 + a)); r.quadraticCurveTo(u(-w / 2), u(-d / 2), u(-w / 2 + a), u(-d / 2)); return at(extrude(r, t, { bevel: 0.8 }).rotateX(-Math.PI / 2), X, y, -28); };
      const leg = merge([-50, -28, -6].map(z => at(box(30, 1, 7), X, -0.5, z)).concat([at(box(9, 1, 52), X, -0.5, -28)]));
      return [{ g: slab(40, 66, 7, -7), c: 'stand' }, { g: slab(50, 78, 6, 0), c: 'stand', o: { foot: true } }, { g: leg, c: 'stand', o: { leg: true } }, { g: merge([-58, 2].map(z => at(cyl(4, 4, 'y', 6), X + s * 16, 8, z))), c: 'steel', o: { foot: true } }]; }); },
  ccase2() { return BUILD.ccase(); },   // 二行程曲軸箱：CAD 版多了進氣開口與掃氣通道，程序版沿用同一個
  // 透明前壁（汽缸套的前半，讓讀者知道這裡是封住的）
  glassS() { return [{ g: lathe([[40.4, 160], [47, 160], [47, 218], [40.4, 218]], { a0: Math.PI, a1: Math.PI * 2, seg: 32 }), c: 'glass', o: { glass: true } }]; },
  glass() { const { yb, yt } = DIM.liner; return [{ g: lathe([[40.4, yb], [47, yb], [47, yt], [40.4, yt]], { a0: Math.PI, a1: Math.PI * 2, seg: 32 }), c: 'glass', o: { glass: true } }]; },
};

// ---------- 材質與零件組裝 ----------
export function makePartKit(kit) {
  const mats = new Set();
  const make = (name, spec = BUILD[name]()) => {
    const G = new THREE.Group(); G.name = name; G.userData.mats = [];
    for (const { g, c, o = {} } of spec) {
      let m;
      if (o.glass) m = new THREE.MeshBasicMaterial({ color: '#9ec5ea', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
      else if (o.flat) m = c === 'sec' ? sectionMat({ side: THREE.DoubleSide, color: '#dea698' }) : new THREE.MeshBasicMaterial({ color: COL[c], side: THREE.DoubleSide });
      else m = lookMat(COL[c]);
      if (o.ghost) { m.transparent = true; m.opacity = o.ghost; m.depthWrite = false; }
      m.userData.base = m.opacity; m.userData.c0 = new THREE.Color(m.color); mats.add(m); G.userData.mats.push(m);
      const mesh = new THREE.Mesh(g, m); if (!o.ghost && !o.glass && !o.flat) mesh.castShadow = mesh.receiveShadow = true; mesh.userData.part = name; mesh.userData.foot = o.foot; mesh.userData.leg = o.leg; mesh.userData.ghost = !!(o.ghost || o.glass); if (o.glass || o.ghost) mesh.renderOrder = 6;
      if (o.outline !== false && !o.ghost && !o.glass) { const ol = new THREE.Mesh(o.hull || g, kit.outlineMat); ol.raycast = () => {}; ol.userData.outline = true; mesh.add(ol); }
      if (o.ghost) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), new THREE.LineBasicMaterial({ color: '#4b5b6d', transparent: true, opacity: 0.45 })); e.raycast = () => {}; e.renderOrder = 7; mesh.add(e); }
      G.add(mesh);
    }
    return G;
  };
  return { make, mats };
}
// 整組零件淡化／復原（k = 不透明度 0–1）
export function fade(G, k) { G.traverse(o => { if (!o.isMesh || !o.material.userData || o.material.userData.base === undefined) { if (o.userData.outline) o.visible = k > 0.98; return; } const m = o.material, b = m.userData.base; m.opacity = b * k; const tr = b < 1 || k < 0.999; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.depthWrite = b >= 1 && k > 0.6; }); }
