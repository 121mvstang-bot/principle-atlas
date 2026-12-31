// 原理圖鑑｜AE86 車身內部的鈑金：地板與中央通道、防火牆、儀表板橫樑、駕駛座。車殼透明或拿掉時才出現（車殼裝著時看的是模型自己的內裝）
// 左半邊剖開：通道左牆、防火牆左段拿掉，切口塗紅，才看得到變速箱、傳動軸和踏板。形狀是照一般鋼板車身示意，尺寸是推測
import * as THREE from 'three';
import { bold, box, C, clamp, cube, fine, hex, lerp, limb, lx, ly, lz, merge, PG, pipe, solo, TAU, thick, V } from './cross-geo.js?v=1490';
export const FLOOR = 2.26, TUN = 4.74, CUTZ = 0.3;                                                // 地板下緣、通道頂板下緣、通道切口的 z
const T = 0.07, RED = '#d9806f', SHEET = C.body, mir = f => merge(f(1), f(-1));
// 沿 x 疊的鈑金：每一站一條 [z, y] 折線，加厚以後放樣
const skin = (st, t = T) => { const S = st.map(([x, L]) => thick(L, t).map(([z, y]) => [x, y, z])), n = S[0].length, cap = (s, e) => { const p = []; for (let i = 0; i < n / 2 - 1; i++) { const [a, b, c, d] = [s[i], s[i + 1], s[n - 2 - i], s[n - 1 - i]], w = ((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) * e; p.push(...(w > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  return merge(PG.loft(S, { fold: 0.55, caps: false }), cap(S[0], -1), cap(S.at(-1), 1)); };   // 薄板兩端一格一格補，不能用放樣的扇形端蓋
// 中央通道右半邊的斷面：底、牆、圓角、頂到切口
const tun = (w, h) => { const r = 0.42, p = [[-w - 0.12, FLOOR], [-w, FLOOR + 0.12]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([-w + 0.16 + r * (1 - Math.cos(a)), h - r + r * Math.sin(a)]); } return [...p, [CUTZ, h]].reverse(); };
// 地板斷面：三道往上壓的加強筋（圓弧過渡），外緣翻上去接門檻
function floorLine(z0, z1, s) { const p = [], n = 32, B = [0.2, 0.5, 0.8]; for (let i = 0; i <= n; i++) { const u = i / n, z = lerp(z0, z1, u); let y = FLOOR; for (const b of B) { const d = Math.abs(u - b) / 0.085; if (d < 1) y += 0.13 * Math.min(1, (0.5 + 0.5 * Math.cos(d * Math.PI)) * 1.5); } p.push([s * z, y]); } p.push([s * (z1 + 0.08), FLOOR + 0.1], [s * (z1 + 0.1), FLOOR + 0.34]); return s > 0 ? p.reverse() : p; }
// 椅墊：沿路徑放樣，兩側凸起，前後端收圓。P：[x, y, 半寬, 厚]
function cushion(P, z0, n = 12) { const m = 24, S = []; for (let i = 0; i <= n; i++) { const u = i / n * (P.length - 1), k = Math.min(P.length - 2, Math.floor(u)), f = u - k, q = [0, 1, 2, 3].map(j => lerp(P[k][j], P[k + 1][j], f)), a = P[Math.max(0, k)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, e = Math.min(1, Math.sqrt(clamp(i / 2.4)) , Math.sqrt(clamp((n - i) / 2.4))), E = 0.55 + 0.45 * e;
  S.push(Array.from({ length: m }, (_, j) => { const t = j / m * TAU, c = Math.cos(t), s = Math.sin(t), w = Math.sign(c) * Math.abs(c) ** 0.55, h = Math.sign(s) * Math.abs(s) ** 0.6, side = clamp((Math.abs(w) - 0.62) / 0.2), th = h > 0 ? h * (0.62 + side * 0.5 + (side < 0.5 ? 0.045 * Math.cos(i / n * Math.PI * 9) : 0)) : h * 0.5; return [q[0] + nx * th * q[3] * E, q[1] + ny * th * q[3] * E, z0 + w * q[2] * (0.86 + 0.14 * e)]; })); }
  return PG.loft(S, { fold: 0.9 }); }
export function createBody86(kit) {
  const M = (q, c, o) => kit.M(q, c, o), sh = (q, c = SHEET) => bold(solo(M(q, c))), p = kit.group('body.pan'), f = kit.group('body.fire');
  // ---------- 中央通道（右半）＋地板 ----------
  const TS = [[4.27, 1.98, 5.5], [5.0, 1.85, 5.32], [6.4, 1.62, 4.95], [7.6, 1.5, TUN], [18.0, 1.5, TUN]], heel = [[16.4, 0], [16.75, 0.12], [17.75, 1.78], [18.15, 2.06], [19.25, 2.14]];
  p.add(sh(skin(TS.map(([x, w, h]) => [x, tun(w, h)]))));
  const fl = s => { const L = floorLine(s > 0 ? 1.75 : 1.6, 6.62, s); return merge(skin([[5.55, L], [16.4, L]]), PG.loft(heel.map(([x, y]) => [[x, FLOOR + y, s * 1.62], [x, FLOOR + y, s * 6.7], [x - 0.05, FLOOR + y + T, s * 6.7], [x - 0.05, FLOOR + y + T, s * 1.62]]), { fold: 0.7 })); };
  p.add(sh(merge(fl(1), fl(-1))));
  // 切口：沿著剖開的邊塗紅
  const strip = (pts, w = 0.1, h = 0.1) => limb(pts, pts.map(() => [w, h]), { m: 6, fold: 0.4 });
  p.add(solo(M(merge(strip(TS.map(([x, , h]) => [x, h + T / 2, CUTZ + 0.01])), strip([[5.55, FLOOR + T / 2, 1.74], [16.4, FLOOR + T / 2, 1.74], [16.75, FLOOR + 0.16, 1.62], [17.75, FLOOR + 1.82, 1.62], [18.15, FLOOR + 2.1, 1.62], [19.2, FLOOR + 2.18, 1.62]])), RED, { line: false })));
  // 地板上面的座椅橫樑、點焊的凸緣
  p.add(solo(M(merge(...[10.6, 14.2].flatMap(x => [1, -1].map(s => limb([[x, FLOOR + 0.2, s * 1.8], [x, FLOOR + 0.24, s * 2.6], [x, FLOOR + 0.24, s * 5.4], [x, FLOOR + 0.2, s * 6.5]], [[0.22, 0.5], [0.34, 0.62], [0.34, 0.62], [0.22, 0.5]], { m: 8, fold: 0.5 })))), C.body2)));
  // 後座前面的橫樑：連桿的前端、煞車油管的接頭都鎖在這附近
  p.add(sh(limb([[19.6, 3.05, -4.75], [19.45, 4.0, -4.55], [19.4, 4.5, -3.9], [19.4, 4.58, 0], [19.4, 4.5, 3.9], [19.45, 4.0, 4.55], [19.6, 3.05, 4.75]], Array.from({ length: 7 }, () => [0.36, 0.5]), { up: [1, 0, 0], m: 8, fold: 0.5, n: 26 }), C.body2));
  kit.name(p, '地板與中央通道', 'Floor Pan & Tunnel', '一整片壓出凹凸的鋼板，凹凸是為了不讓它抖。中間鼓起來的通道讓變速箱和傳動軸通過，這裡把左邊剖開（示意）。');
  // 排檔桿的防塵套
  { const n = 5, q = []; for (let i = 0; i <= n; i++) { const u = i / n, r = lerp(0.72, 0.13, u ** 0.8); q.push([r, u * 1.05]); if (i < n) q.push([r * 0.97 + 0.03, (u + 0.1) * 1.05]); } const b = M(merge(ly([...q, [0.1, 1.05], [0.1, 0]], 24, 0), PG.slab(PG.rect(1.9, 1.62, 0.3), -0.03, 0.05, { b: 0.02 }).rotateX(-Math.PI / 2)), C.rubber); b.position.set(10.1, TUN + T, 0); p.add(solo(b)); kit.name(b, '排檔桿防塵套', 'Shift Boot', '蓋住通道上的洞，灰塵和噪音進不來，排檔桿還是可以動。'); }
  // ---------- 駕駛座（右）；左座拿掉只留滑軌，才不會擋到傳動系統 ----------
  const rail = (z, x0, x1) => merge(PG.slab(PG.poly([[x0, 0], [x1, 0], [x1, 0.2], [x0, 0.2]], 0.05), z - 0.13, z + 0.13, { b: 0.03 }), PG.slab(PG.poly([[x0 + 0.2, 0.2], [x1 - 0.1, 0.2], [x1 - 0.1, 0.34], [x0 + 0.2, 0.34]], 0.04), z - 0.08, z + 0.08, { b: 0.02 })).translate(0, FLOOR + 0.42, 0);
  p.add(solo(M(merge(...[1, -1].flatMap(s => [2.75, 4.65].map(z => rail(s * z, 10.2, 14.8)))), C.dark)));
  const cz = -3.7, seat = M(merge(cushion([[10.3, 3.95, 1.3, 0.8], [11.4, 4.05, 1.38, 1.0], [13.2, 3.82, 1.38, 1.0], [14.7, 3.62, 1.3, 0.85]], cz), cushion([[14.35, 3.8, 1.2, 0.8], [14.75, 5.2, 1.4, 1.0], [15.3, 7.0, 1.42, 0.95], [15.85, 8.7, 1.18, 0.75], [16.05, 9.35, 0.95, 0.55]], cz, 16), cushion([[16.1, 9.55, 0.62, 0.5], [16.2, 10.0, 0.7, 0.6], [16.33, 10.5, 0.58, 0.5]], cz, 7)), '#59636f'); p.add(bold(solo(seat)));
  p.add(solo(M(merge(...[-0.32, 0.32].map(q => pipe([[16.0, 9.0, cz + q], [16.15, 9.9, cz + q]], 0.06, 4, 8)), ...[2.75, 4.65].map(z => PG.slab(PG.poly([[10.8, 2.98], [14.6, 2.98], [15.1, 3.9], [14.6, 4.1], [14.0, 3.55], [11.0, 3.55]], 0.12), -z - 0.05, -z + 0.05, { b: 0.015 })), lz([[0, -0.16], [0.34, -0.16], [0.34, 0.12], [0.26, 0.16], [0, 0.16]], 24, 0.02).translate(14.55, 3.85, cz - 1.42)), C.dark)));
  kit.name(seat, '駕駛座', 'Driver Seat', '左邊那張先拿掉，只留滑軌，才看得到通道裡的零件。');
  // ---------- 防火牆（駕駛側）、門柱、儀表板橫樑 ----------
  const X = 4.2, edge = -2.02, wall = PG.poly([[-edge, 3.55], [6.62, 3.55], [6.7, 6.6], [6.35, 8.15], [-edge, 8.3]], 0.12), hole = (z, y, r) => PG.circle(r, -z, y, 24);
  f.add(sh(merge(PG.plate(wall, X, X + T, { b: 0.012, holes: [hole(-3.6, 5.55, 0.36)] }), skin([[X, [[edge, 3.6], [-6.62, 3.6]]], [X + 0.12, [[edge, 3.42], [-6.62, 3.42]]], [5.35, [[edge, 2.4], [-6.62, 2.4]]], [5.65, [[edge, FLOOR], [-6.62, FLOOR]]]]), skin([[X + 0.75, [[6.62, 2.92], [2.0, 2.92]]], [5.35, [[6.62, 2.4], [2.0, 2.4]]], [5.65, [[6.62, FLOOR], [2.0, FLOOR]]]]),
    limb([[X - 0.1, 8.28, edge], [X - 0.12, 8.26, -4.5], [X - 0.02, 8.0, -6.45]], [[0.24, 0.5], [0.24, 0.5], [0.2, 0.4]], { m: 8, fold: 0.5 }), ...[4.4, 7.35].map(y => limb([[X + 0.05, y, edge - 0.15], [X + 0.05, y, -6.5]], [[0.26, 0.16], [0.26, 0.16]], { m: 8 })))));
  f.add(solo(M(merge(strip([[X + 0.035, 3.55, edge], [X + 0.035, 8.34, edge]]), strip([[X + 0.12, 3.5, edge], [5.35, 2.44, edge], [5.6, FLOOR + 0.04, edge]]), strip([[X + 0.75, 2.95, 6.6], [X + 0.75, 2.95, 2.0]])), RED, { line: false })));
  const post = mir(s => limb([[5.05, 2.4, s * 6.95], [5.0, 4.2, s * 6.9], [5.1, 6.2, s * 6.82], [5.5, 7.6, s * 6.6]], [[0.62, 0.34], [0.6, 0.34], [0.6, 0.32], [0.5, 0.28]], { up: [1, 0, 0], m: 8, fold: 0.5 })), B = V(6.62, 7.23, -3.65);
  f.add(sh(merge(post, mir(s => PG.slab(PG.poly([[5.1, 6.7], [5.5, 6.7], [6.85, 7.0], [6.9, 7.45], [6.5, 7.5], [5.3, 7.5]], 0.1), s * 6.62 - 0.05, s * 6.62 + 0.05, { b: 0.012 }))), C.body2));
  const beam = sh(merge(lz([[0.14, -6.65], [0.22, -6.65], [0.22, 6.65], [0.14, 6.65]], 24, 0.015).translate(B.x, B.y, 0), ...[-0.62, 0.62].map(q => PG.slab(PG.poly([[-0.34, 0.16], [0.3, 0.16], [0.52, -0.55], [0.1, -0.78], [-0.2, -0.66]], 0.1), -0.05, 0.05, { b: 0.012 }).translate(B.x, B.y, B.z + q)), ...[-1.55, 1.55].map(z => limb([[B.x, B.y, z], [B.x + 0.25, 6.0, z * 1.0], [6.95, TUN + 0.2, z * 0.8]], [[0.34, 0.1], [0.34, 0.1], [0.4, 0.1]], { up: [1, 0, 0], m: 6 })).slice(0, 1)), C.forged); f.add(beam);
  kit.name(f, '防火牆', 'Firewall', '隔開引擎室和車室的鋼板。踏板鎖在它後面，煞車的真空倍力器鎖在它前面。左半邊剖開了（示意）。'); kit.name(beam, '儀表板橫樑', 'Dash Cross Beam', '藏在儀表板裡，轉向柱就是吊在它下面。');
  f.add(fine(solo(M(merge(...[-0.62, 0.62].map(q => hex([B.x + 0.05, B.y - 0.62, B.z + q + Math.sign(q) * 0.05], [0, 0, Math.sign(q)], 0.12)), ...[-2.4, -4.95].flatMap(z => [6.05, 7.2].map(y => hex([X + 0.13, y, z], [1, 0, 0], 0.12)))), C.steel, { line: false }))));
  // 轉向軸穿過防火牆的橡膠套
  const gr = M(lx([[0.12, -0.1], [0.44, -0.1], [0.46, 0.0], [0.46, 0.14], [0.3, 0.2], [0.24, 0.34], [0.12, 0.34]], 26, 0.02), C.rubber); gr.rotation.z = Math.atan2(2.35, 5.8); gr.position.set(X, 5.55, -3.6); f.add(solo(gr));
}
