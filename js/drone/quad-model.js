// 原理圖鑑｜FPV 四旋翼整機模型（無人機頁、首頁封面、感測器／飛控／通訊／機架原理頁共用）
// 全部用程式畫出來，沒有模型檔要下載。單位 mm：右 +x、上 +y、機頭 −z；機臂底面 y = 0。輸出時縮成公尺。
// 機架（8 吋、軸距 367 mm）、馬達 2807、槳 8×3.8、飛控、數傳、接收機沿用原本的尺寸與位置；其餘是一般 FPV 機的通用零件，不代表特定廠牌。
import * as THREE from 'three';
import * as G from '../topics/part-geo.js?v=1410';

const { merge, at, poly, rect, circle, slab, turned, rod, tube, alongY, alongZ, loft, plate } = G;
const TAU = Math.PI * 2, DEG = Math.PI / 180;
// 實際外觀的顏色 [顏色, 粗糙度, 金屬度]
const C = {
  carbon: ['#2a2d32', .55, .15], edge: ['#3b3f46', .7, .1], black: ['#1d1f23', .5, .1], dark: ['#33373e', .5, .2], rubber: ['#24262a', .85, 0], tpu: ['#e0641f', .7, 0],
  steel: ['#c3c9d0', .35, .75], alu: ['#9aa2ac', .4, .6], gun: ['#454b54', .38, .6], copper: ['#c47a3d', .4, .5], gold: ['#d8ab3f', .35, .6], pcb: ['#17402f', .55, .1], pcbk: ['#20242b', .5, .1],
  ivory: ['#ece3cd', .6, 0], white: ['#f1f1ec', .6, 0], red: ['#c8281f', .5, 0], wire: ['#1c1d20', .5, 0], yellow: ['#f0b71e', .5, 0], blue: ['#2f62b5', .5, .05], glass: ['#16264a', .1, .3], prop: ['#4a515b', .45, 0],
  pack: ['#2b3340', .45, .05], label: ['#e9ecef', .5, 0], ceramic: ['#d9c7a0', .6, 0], silver: ['#dfe3e8', .3, .7], ic: ['#26292e', .4, .1], cap: ['#2d3f73', .4, .1],
};
const DIM = { motor: { M1: [138.7, -120.2], M2: [-138.7, 120.2], M3: [-138.7, -120.2], M4: [138.7, 120.2] }, dir: { M1: 1, M2: 1, M3: -1, M4: -1 }, armTop: 6, prop: 27.6, cam: [0, 27, -86] };

// ---- 小工具 ----
const flat = (shape, y0, y1, o) => slab(shape, y0, y1, { b: 0.25, ...o }).rotateX(-Math.PI / 2);          // 水平板：輪廓寫 (右, 前)
const box = (x0, x1, y0, y1, z0, z1, r = 0.4) => slab(rect(x1 - x0, y1 - y0, Math.min(r, (x1 - x0) / 3, (y1 - y0) / 3), (x0 + x1) / 2, (y0 + y1) / 2), z0, z1, { b: Math.min(r * 0.6, (z1 - z0) / 4) });
const sym = p => [...p, ...p.slice().reverse().map(([x, y, r]) => (r === undefined ? [-x, y] : [-x, y, r]))];
const yaw = (g, a) => g.clone().rotateY(a);
const aim = (g, p, d) => g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...d).normalize()), new THREE.Vector3(1, 1, 1)));   // 軸 +x → d，起點移到 p
const cube = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed();   // 看不清楚的小件用的簡單方塊
const wire = (pts, r, n = 26, m = 7) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); return merge(new THREE.TubeGeometry(c, n, r, m), ...[0, 1].map(t => { const p = c.getPointAt(t); return new THREE.SphereGeometry(r, m, 4).translate(p.x, p.y, p.z); })); };
const up = (g, x, y, z) => at(alongY(g), x, y, z), down = (g, x, y, z) => at(alongY(G.flipX(g)), x, y, z);
const screw = d => turned([[0, 0], [d * 0.8, 0], [d * 0.8, d, -d * 0.12], [d * 0.44, d], [d * 0.44, d * 0.5], [0, d * 0.5]], 0, { n: 12, fold: 0.6 });   // 內六角圓頭螺絲（孔畫成圓的，省面數）
// 線條字（印刷字樣，薄薄一層）
const FONT = { 6: [[1, 1.7], [.7, 2], [.3, 2], [0, 1.7], [0, .3], [.3, 0], [.7, 0], [1, .3], [1, .8], [.7, 1.1], [0, 1]], S: [[1, 1.7], [.7, 2], [.3, 2], [0, 1.7], [0, 1.3], [.3, 1.05], [.7, .95], [1, .7], [1, .3], [.7, 0], [.3, 0], [0, .3]], 3: [[0, 1.8], [.3, 2], [.7, 2], [1, 1.7], [1, 1.3], [.7, 1.05], [.35, 1.05], [.7, 1.05], [1, .75], [1, .3], [.7, 0], [.3, 0], [0, .2]], 0: [[.5, 2], [.15, 1.8], [0, 1.4], [0, .6], [.15, .2], [.5, 0], [.85, .2], [1, .6], [1, 1.4], [.85, 1.8], [.5, 2]] };
function text(s, h, t) {   // 在 xy 平面、朝 +z，左下角在原點，厚 t
  const k = h / 2, w = h * 0.085, o = []; let x = 0;
  for (const c of s) { if (c === ' ') { x += h * 0.4; continue; } const p = FONT[c].map(([u, v]) => [x + u * k * 0.95, v * k]);
    for (let i = 0; i < p.length - 1; i++) { const [a, b] = p[i], [c2, d] = p[i + 1], l = Math.hypot(c2 - a, d - b), g = cube(-l / 2 - w * 0.7, l / 2 + w * 0.7, -w, w, 0, t); o.push(g.rotateZ(Math.atan2(d - b, c2 - a)).translate((a + c2) / 2, (b + d) / 2, 0)); }
    x += k * 0.95 + h * 0.24; }
  return merge(o);
}

let L = null;   // 目前的零件清單
const PLAIN = new Set(['steel', 'label', 'white', 'blue', 'gold', 'silver', 'copper', 'ic', 'ivory', 'glass', 'rubber']);   // 小零件、字樣、細線不描邊：省面數，也比較乾淨
const add = (sys, part, mat, geo, o = {}) => L.push({ sys, part, mat, line: !PLAIN.has(mat), geo: Array.isArray(geo) ? merge(geo) : geo, ...o });

// ==================== 機架 ====================
function frame() {
  const arms = [], armScrew = [];
  for (const [x, z] of Object.values(DIM.motor)) {
    const a = Math.atan2(-z, x), R = Math.hypot(x, z);
    const s = poly([[13, -8.5, -2], [40, -8.5], [60, -7.5], [R - 34, -7.5, -10], [R - 14, -16.5, -8], [R + 9, -17, -10], [R + 19, -8, -8], [R + 19, 8, -8], [R + 9, 17, -10], [R - 14, 16.5, -8], [R - 34, 7.5, -10], [60, 7.5], [40, 8.5], [13, 8.5, -2]], 3);
    const hole = [circle(4, R, 0, 18), ...[0, 1, 2, 3].map(i => circle(1.7, R + Math.cos(i * TAU / 4 + TAU / 8) * 9.5, Math.sin(i * TAU / 4 + TAU / 8) * 9.5, 10)), rect(13, 5.5, 2.4, R - 27, 0)];
    arms.push(yaw(flat(s, 0, 6, { holes: hole, b: 0.35 }), a));
    armScrew.push(...[0, 1, 2, 3].map(i => yaw(down(screw(3), R + Math.cos(i * TAU / 4 + TAU / 8) * 9.5, 0, Math.sin(i * TAU / 4 + TAU / 8) * 9.5), a)));
  }
  const m3 = (x, z, r = 1.7) => circle(r, x, -z, 10), stack = [[15.25, 15.25], [-15.25, 15.25], [15.25, -15.25], [-15.25, -15.25]], root = [[18.5, 27], [-18.5, 27], [18.5, -27], [-18.5, -27]];
  const post = [[10, 99], [-10, 99], [10, 36], [-10, 36], [10, -36], [-10, -36], [16, -83], [-16, -83]];
  const main = flat(poly(sym([[14, 103, -4], [20.5, 92, -5], [20.5, 66, -8], [25, 46, -8], [25, -46, -8], [20.5, -64, -8], [20.5, -90, -5], [14, -104, -4]]), 4), 6, 9, { b: 0.35, holes: [circle(6.5, 0, 0, 24), rect(9, 26, 3, 0, 62), rect(9, 30, 3, 0, -66), rect(3.2, 12, 1.4, 21.5, 0), rect(3.2, 12, 1.4, -21.5, 0), ...post.map(p => m3(...p))] });
  const lower = flat(poly(sym([[13, 42, -5], [25, 33, -6], [25, 20, -4], [17, 9, -6], [17, -9, -6], [25, -20, -4], [25, -33, -6], [13, -42, -5]]), 3), -3, 0, { b: 0.35, holes: [circle(6.5, 0, 0, 24)] });
  const top = flat(poly(sym([[13, 97, -4], [20, 89, -4], [20, 74, -5], [17.5, 64, -6], [20, 52, -6], [20, -52, -6], [17.5, -66, -6], [20, -78, -5], [20, -92, -4], [13.5, -104, -4]]), 3), 44, 46, { b: 0.3, holes: [rect(14, 22, 4, 0, 66), rect(14, 34, 4, 0, -62), circle(9, 0, 0, 28), ...post.map(p => m3(...p))] });
  const brace = [1, -1].map(s => flat(poly([[s * 119, 113, -5], [s * 133, 113, -5], [s * 133, 98, -6], [s * 130.5, 88, -8], [s * 130.5, -88, -8], [s * 133, -98, -6], [s * 133, -113, -5], [s * 119, -113, -5], [s * 119, -98, -6], [s * 121.5, -88, -8], [s * 121.5, 88, -8], [s * 119, 98, -6]].slice(...(s > 0 ? [0] : [0])), 3), -2, 0, { b: 0.25, holes: [rect(3.6, 70, 1.7, s * 126, 44), rect(3.6, 70, 1.7, s * 126, -44)] }));
  add('frame', 'frame', 'carbon', [...arms, main, lower, top, ...brace.map(g => g.clone().scale(0.977, 1, 0.977))]);
  // 鋁柱（滾花兩段）、螺絲
  const so = turned([[0, 9], [2.7, 9], [2.7, 17], [2.2, 17.6], [2.2, 35.4], [2.7, 36], [2.7, 44], [0, 44]], 0.25, { n: 14 });
  add('frame', 'frame', 'gun', post.map(([x, z]) => at(alongY(so), x, 0, z)));
  add('frame', 'frame', 'steel', [...post.map(([x, z]) => up(screw(3), x, 46, z)), ...post.map(([x, z]) => down(screw(3), x, 6, z)).slice(0, 2), ...post.map(([x, z]) => down(screw(3), x, 6, z)).slice(6), ...root.map(([x, z]) => up(screw(3), x, 9, z)), ...root.map(([x, z]) => down(screw(3), x, -3, z)), ...armScrew,
    ...[[123.1, 103.6], [123.1, -103.6], [-123.1, 103.6], [-123.1, -103.6]].map(([x, z]) => down(screw(3), x, -2, z))]);
  // 落地墊：套在馬達座底下的 TPU 腳
  const foot = turned([[7.2, 0], [15.5, 0], [15.5, 2], [13, 5, -2], [9.5, 11, -1.5], [7.2, 11]], 0.7, { n: 26 });
  add('frame', 'frame', 'tpu', Object.values(DIM.motor).map(([x, z]) => at(alongY(foot.clone().rotateY(Math.PI)), x, 0, z)));
}

// ==================== 馬達 2807 與螺旋槳 8038 ====================
function motorGeo() {
  const o = {};
  // 底座：四支腳＋軸承座
  const leg = poly([[-3.6, 0, 0], [3.6, 0, 0], [3.4, 11.5, 2], [-3.4, 11.5, 2]], 0);
  o.gun = [tube(3.2, 7.4, 0, 3.4, 0.35, { n: 32 }), ...[0, 1, 2, 3].map(i => plate(leg, 0, 2.6, { b: 0.3, holes: [circle(1.6, 0, 9.5, 10)] }).rotateX(i * TAU / 4 + TAU / 8)), tube(10.4, 13.4, 2.6, 4, 0.25, { n: 40 }), tube(3.2, 6, 3.4, 15, 0.3, { n: 24 })];
  // 定子：12 齒矽鋼片＋漆包線
  const tooth = i => { const a = i * TAU / 12; return merge(cube(6, 12.2, 5.4, 13, -1.1, 1.1), cube(12, 13.7, 5.2, 13.2, -3, 3)).rotateY(a); };
  o.dark = [tube(5.8, 7.6, 5.2, 13.2, 0.2, { n: 32 })];
  const teeth = Array.from({ length: 12 }, (_, i) => tooth(i));
  const coil = []; for (let i = 0; i < 12; i++) { const c = loft([7.9, 9.2, 10.5, 11.7].map((x, k) => G.ovalSec(4.2 + k * 0.35, 10.4 + (k % 2) * 0.35, 10).map(([u, v]) => [x, v + 9.2, u]))); coil.push(c.rotateY(i * TAU / 12)); }
  o.copper = coil;
  const Y = { gun: o.gun.map(alongY), dark: [...o.dark.map(alongY), ...teeth], copper: coil };
  // 轉子：磁鐵環、散熱孔輻條、軸、自鎖螺帽
  const bell = [tube(14.9, 16.4, 6.2, 19.2, 0.45, { n: 40 })];
  const cut = Array.from({ length: 6 }, (_, i) => { const p = [], a0 = i * TAU / 6 + 0.17, a1 = a0 + TAU / 6 - 0.34; for (let k = 0; k <= 6; k++) { const a = a0 + (a1 - a0) * k / 6; p.push([Math.cos(a) * 13.4, Math.sin(a) * 13.4]); } for (let k = 4; k >= 0; k--) { const a = a0 + 0.12 + (a1 - a0 - 0.1) * k / 4; p.push([Math.cos(a) * 6.4, Math.sin(a) * 6.4]); } return poly(p, 0); });
  bell.push(plate(circle(16.2, 0, 0, 40), 18.6, 21, { b: 0.6, holes: cut }), tube(2.4, 5.4, 20.6, 22, 0.3, { n: 28 }));
  const mag = Array.from({ length: 14 }, (_, i) => cube(14.1, 15, 6.6, 18.4, -2.7, 2.7).rotateY(i * TAU / 14));
  Y.bell = bell.map(alongY); Y.silver = mag;
  Y.ring = [alongY(tube(16.3, 16.75, 8.6, 9.9, 0.12, { n: 48 }))];
  Y.steel = [alongY(merge(rod(2.5, 2, 28, 0.3, { n: 18 }), rod(2.45, 28, 35, 0.4, { n: 14 })))];
  Y.nut = [at(alongY(merge(G.nut(5, 0.02))), 0, 29.6 - 0.2, 0)];
  return Object.fromEntries(Object.entries(Y).map(([k, v]) => [k, merge(v)]));
}
function propGeo(ccw) {   // 兩葉、直徑 203、螺距 96.5；槳面中心在 y = 0，俯視逆時針（ccw）
  const R = 101.6, P = 96.5, prof = [[0.05, 7.5], [0.1, 9.5], [0.16, 13], [0.24, 17], [0.34, 19.6], [0.46, 20.2], [0.58, 19.4], [0.7, 17.4], [0.8, 14.9], [0.88, 12], [0.94, 9], [0.975, 6.2], [0.995, 3.2]], n = 9;
  const blade = prof.map(([q, c]) => { const r = q * R, th = Math.min(Math.atan(P / (TAU * r)), 34 * DEG), tc = 0.19 - 0.11 * Math.min(1, q * 1.4), s = [], sweep = -2.2 * Math.sin(q * Math.PI) + 5 * q * q * q;
    const pt = (u, side) => { const yt = 5 * tc * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * c, yc = 0.055 * 4 * u * (1 - u) * c, x = (u - 0.4) * c, y = yc + side * yt; return [r, y * Math.cos(th) - x * Math.sin(th), x * Math.cos(th) + y * Math.sin(th) + sweep]; };
    for (let i = 0; i <= n; i++) s.push(pt((1 - Math.cos(i / n * Math.PI)) / 2, 1)); for (let i = n - 1; i > 0; i--) s.push(pt((1 - Math.cos(i / n * Math.PI)) / 2, -1)); return s; });
  const b = loft(blade, { fold: 0.9 }), hub = alongY(turned([[2.55, -4], [7.6, -4], [7.6, 2.2], [6.2, 3.6], [2.55, 3.6]], 0.5, { n: 36 }));
  let g = merge(b, b.clone().rotateY(Math.PI), hub);
  if (!ccw) { g = g.scale(1, 1, -1); for (const k of ['position', 'normal']) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) [a[i + 3 + j], a[i + 6 + j]] = [a[i + 6 + j], a[i + 3 + j]]; } }
  return g;
}
function drive() {
  const m = motorGeo(), mat = { gun: 'gun', dark: 'dark', copper: 'copper', bell: 'gun', silver: 'silver', steel: 'steel', nut: 'alu', ring: 'tpu' }, cc = propGeo(true), cw = propGeo(false);
  for (const [id, [x, z]] of Object.entries(DIM.motor)) {
    const a = Math.atan2(-z, x);
    for (const k of ['gun', 'dark', 'copper', 'silver', 'bell', 'ring', 'steel', 'nut']) add('motor', 'motor', mat[k], at(yaw(m[k], a), x, DIM.armTop, z), { id, line: k === 'bell' || k === 'nut' });
    add('prop', 'prop', 'prop', at(yaw(DIM.dir[id] > 0 ? cc : cw, a + (DIM.dir[id] > 0 ? 0.5 : -0.5)), x, DIM.prop + 4.4, z), { id });
  }
}

// ==================== 電變 ×4、馬達線、訊號線 ====================
function escs() {
  for (const [id, [x, z]] of Object.entries(DIM.motor)) {
    const a = Math.atan2(-z, x), T = g => yaw(g, a), sx = Math.sign(x), rear = z > 0;
    const body = T(slab(rect(16, 6.6, 1.8, 0, 9.7), 74, 112, { b: 1, seg: 2 }).rotateY(Math.PI / 2)), y1 = 13;
    add('motor', 'esc', 'black', [body, T(box(110, 115, 7.2, 12, -6.6, 6.6, 0.6))], { id });
    add('motor', 'esc', 'label', [T(flat(rect(22, 9, 1, 93, 0), y1 - 0.1, y1 + 0.12, { b: 0 }))], { id });
    add('motor', 'esc', 'blue', [T(flat(rect(5, 9, 0.8, 84.5, 0), y1 + 0.05, y1 + 0.25, { b: 0 })), ...[0, 1, 2].map(i => T(flat(rect(9 - i * 2, 0.9, 0.2, 96, 2.4 - i * 2.2), y1 + 0.05, y1 + 0.25, { b: 0 })))], { id });
    // 束帶：把電變綁在機臂上
    const tie = x0 => slab(rect(18.6, 15.2, 2, 0, 6.4), x0, x0 + 3, { b: 0.3, holes: [rect(17, 13.4, 1.6, 0, 6.4)] }).rotateY(Math.PI / 2);
    add('motor', 'esc', 'white', [T(tie(77)), T(tie(106)), T(box(77, 80, 12.8, 15.2, 2, 5, 0.4)), T(box(106, 109, 12.8, 15.2, 2, 5, 0.4))], { id });
    // 三條馬達線：貼著機臂走進馬達座
    add('motor', 'esc', 'wire', [-1, 0, 1].map(i => T(wire([[113, 9.6, i * 4], [122, 8.2, i * 4], [140, 7.6, i * 3.4], [160, 7.6, i * 3.6], [172, 9, i * 3.4], [179, 11.4, i * 2.6]], 1.25, 13, 6))), { wire: 1 });
    // 電源線：分電板四角 → 電變
    const cx = 16.5 * sx, cz = 16.5 * Math.sign(z), pw = s => { const n = [-Math.sin(a) * s * 3, 0, -Math.cos(a) * s * 3], e = [Math.cos(a), 0, -Math.sin(a)], q = (r, y) => [e[0] * r + n[0], y, e[2] * r + n[2]]; return [[cx * 0.9 + n[0] * 0.8, 15.2, cz * 0.9 + n[2] * 0.8], q(29, 14.8), q(37, 11.6), q(50, 8.4), q(64, 8.6), q(76, 9.6)]; };
    add('motor', 'esc', 'red', wire(pw(1), 1.45, 22, 8), { wire: 1 }); add('motor', 'esc', 'wire', wire(pw(-1), 1.45, 22, 8), { wire: 1 });
    // 訊號線（訊號＋地）：飛控前緣的輸出 → 電變
    const e = [Math.cos(a), -Math.sin(a)], tail = [[e[0] * 40, 13.6, e[1] * 40], [e[0] * 56, 11.4, e[1] * 56], [e[0] * 76, 11.4, e[1] * 76]];
    const head = rear ? [[13 * sx, 31.5, -30], [20 * sx, 28, -31], [24 * sx, 22.8, -22], [24.4 * sx, 21.8, 2], [25.6 * sx, 18.6, 18]] : [[7 * sx, 31.5, -30], [12 * sx, 27, -32], [21 * sx, 18.5, -29]];
    add('fc', '', rear ? 'white' : 'yellow', wire([...head, ...tail], 0.6, 40, 6), { wire: 1, line: false });
    add('fc', '', 'wire', wire([...head, ...tail].map(([p, q, r]) => [p + 0.2 * sx, q - 1.15, r + 0.3]), 0.6, 40, 6), { wire: 1, line: false });
  }
}

// ==================== 中央：分電板、減震柱、飛控 ====================
const jst = (n, d = 4) => { const w = n * 1.25 + 2.4; return merge(slab(rect(w, 4.2, 0), 0, d, { b: 0, holes: [rect(w - 1.5, 2.8, 0)] }), cube(-w / 2 + 0.5, w / 2 - 0.5, -1.6, 1.6, 0, 1)); };   // 白色小接頭，開口朝 +z
const plugAt = (n) => { const w = n * 1.25 + 0.7; return box(-w / 2, w / 2, -1.25, 1.25, 1.2, 5.4, 0.3); };
function stack() {
  const S = [[15.25, 15.25], [-15.25, 15.25], [15.25, -15.25], [-15.25, -15.25]];
  add('fc', 'fc', 'steel', S.flatMap(([x, z]) => [up(rod(1.45, -5, 22, 0.2, { n: 14 }), x, 0, z), up(screw(3), x, 22.2, z), down(screw(3), x, -3, z)]));
  add('fc', 'fc', 'rubber', S.flatMap(([x, z]) => [up(turned([[1.5, 0], [3.3, 0], [3.3, 1.8], [2.3, 2.4], [2.3, 3.2], [3.3, 3.8], [3.3, 5.2], [1.5, 5.2]], 0.35, { n: 18 }), x, 9, z), up(turned([[1.5, 0], [2.9, 0], [2.9, 1.2], [2.1, 1.6], [2.1, 2.4], [2.9, 2.8], [2.9, 4.2], [1.5, 4.2]], 0.3, { n: 18 }), x, 16, z)]));
  // 分電板（36 × 36）
  const y = 14.2, t = 1.7;
  add('power', 'pm', 'pcb', flat(rect(36, 36, 3), y, y + t, { b: 0.15, holes: S.map(([x, z]) => circle(1.7, x, z, 12)) }));
  add('power', 'pm', 'gold', [...S.flatMap(([x, z]) => [-1, 1].map(s => { const u = x > 0 ? 1 : -1, v = z > 0 ? 1 : -1; return flat(rect(5, 3.2, 0.6, s > 0 ? x - u * 5.6 : x + u * 0.4, -(s > 0 ? z + v * 0.6 : z - v * 5.6)), y + t - 0.05, y + t + 0.25, { b: 0 }); })), flat(rect(4, 6, 0.6, 15.6, 4.6), y + t - 0.05, y + t + 0.3, { b: 0 }), flat(rect(4, 6, 0.6, 15.6, -4.6), y + t - 0.05, y + t + 0.3, { b: 0 })]);
  add('power', 'pm', 'ic', [box(-6.5, 0.5, y + t, y + t + 3, -4, 3, 0.4), box(3, 7, y + t, y + t + 1.1, -9, -5, 0.2), box(-13, -9.5, y + t, y + t + 1, -3, 1, 0.2), ...[-8, -5, -2].map(x => cube(x, x + 1.8, y + t, y + t + 0.8, -11.5, -10.4))]);
  add('power', 'pm', 'silver', [box(3, 9, y + t, y + t + 1, -2, 2, 0.2), ...[6, 8.4].map(z => cube(3.6, 5.4, y + t, y + t + 1, z, z + 1.2))]);
  add('power', 'pm', 'ivory', at(jst(6), -4, y + t + 2.1, 13.6));
  add('power', 'pm', 'dark', at(plugAt(6), -4, y + t + 2.1, 13.6));
  // 飛控底板與泡棉膠
  add('fc', 'fc', 'carbon', flat(rect(39, 40, 4), 20.2, 22.2, { holes: [rect(14, 14, 3)] }));
  add('fc', 'fc', 'rubber', box(-13, 13, 22.2, 24.2, -12, 12, 0.6));
  // 飛控外殼 39 × 53 × 15.6
  const K = { kase: 1 }, b0 = 24.2, by = 34, b1 = 39.6, sh = (w, d) => rect(w, d, 2.4);
  add('fc', 'fc', 'dark', [flat(sh(39, 53), b0, by, { b: 0.6, seg: 2 })], K);
  add('fc', 'fc', 'black', [flat(sh(39, 53), by + 0.35, b1, { b: 1, seg: 2 }), flat(sh(38, 52), by - 0.2, by + 0.6, { b: 0 })], K);
  add('fc', 'fc', 'white', [flat(poly([[0, 20], [6, 11.5], [2.2, 11.5], [2.2, 5], [-2.2, 5], [-2.2, 11.5], [-6, 11.5]], 0.5), b1 - 0.05, b1 + 0.15, { b: 0 }), flat(rect(20, 1, 0.3, 0, -3), b1 - 0.05, b1 + 0.15, { b: 0 }), flat(rect(13, 1, 0.3, 0, -6), b1 - 0.05, b1 + 0.15, { b: 0 }), ...[-12, -4, 4, 12].map(x => flat(rect(5.5, 0.7, 0.2, x, -22.6), b1 - 0.05, b1 + 0.15, { b: 0 }))], K);
  add('fc', 'fc', 'yellow', flat(circle(1.3, 14, 20, 16), b1 - 0.05, b1 + 0.25, { b: 0 }), K);
  const rearP = [[-12.4, 28.6, 5], [-2.6, 28.6, 6], [8.4, 28.6, 6], [-11, 36.4, 4], [-1.5, 36.4, 6], [10, 36.4, 6]];
  add('fc', 'fc', 'ivory', [...rearP.map(([x, py, n]) => at(jst(n, 1.8), x, py, 25.4)), ...[[-6, 28.8, 5], [7, 28.8, 4]].map(([z, py, n]) => at(jst(n, 1.8).rotateY(-Math.PI / 2), -18.4, py, z)), at(jst(5, 1.8).rotateY(Math.PI / 2), 18.4, 28.8, -5)], K);
  add('fc', 'fc', 'silver', [at(slab(rect(9, 3.4, 1.6), 0, 1.2, { b: 0.1, holes: [rect(7.8, 2.2, 1.05)] }).rotateY(-Math.PI / 2), -18.9, 28.8, -17), ...Array.from({ length: 8 }, (_, i) => cube(-12.25 + i * 3.5 - 0.32, -12.25 + i * 3.5 + 0.32, 31.2, 31.84, -31, -26))], K);
  add('fc', 'fc', 'ic', box(-15, 15, 29.6, 33.4, -28.4, -26, 0.3), K);
  add('fc', 'fc', 'dark', [-13, -7, 7, 13].map(x => box(x - 2, x + 2, 29.9, 33.1, -32.6, -28.4, 0.3)));
  add('fc', '', 'dark', [[-12.4, 28.6, 5], [-2.6, 28.6, 6], [-11, 36.4, 4]].map(([x, py, n]) => at(plugAt(n), x, py, 24.4)).concat(at(plugAt(5).rotateY(Math.PI / 2), 17.4, 28.8, -5)), { wire: 1 });
  // 分電板 → 飛控的電源／量測線
  add('power', 'pm', 'wire', [-1.6, 0, 1.6].map(d => wire([[-4 + d, 18, 19], [-4 + d, 18.4, 24], [-3.6 + d, 20.5, 31.4], [-2.9 + d, 26, 32.6], [-2.6 + d, 28.6, 29.6]], 0.6, 16, 6)), { wire: 1, line: false });
}

// ==================== 電池、電源線、電容 ====================
function battery() {
  const w = 44, h = 44, y0 = 47.4, z0 = -62, z1 = 73, cy = y0 + h / 2, sec = (k, r) => rect(w * k, h * k, r, 0, cy);
  add('frame', 'frame', 'rubber', box(-17, 17, 46, 47.5, -48, 48, 0.5));
  add('power', 'battery', 'pack', [slab(sec(1, 5.5), z0 + 3, z1 - 3, { b: 1.2, seg: 3 }), slab(sec(0.95, 5), z0, z1, { b: 2, seg: 2 })]);
  // 標籤：側面與頂面色帶
  const band = (a, b, o = 0.18) => slab(rect(w + o * 2, h + o * 2, 5.6, 0, cy), a, b, { b: 0, holes: [rect(w - 1, h - 1, 5, 0, cy)] });
  add('power', 'battery', 'label', [band(-48, -44.5), band(54, 57), ...[1, -1].map(s => at(text('6S', 11, 0.3).rotateY(s * Math.PI / 2), s * (w / 2 + 0.05), cy - 4, s > 0 ? -23 : -35.4)), ...[1, -1].map(s => at(text('3300', 6, 0.3).rotateY(s * Math.PI / 2), s * (w / 2 + 0.05), cy - 4, s > 0 ? 12.6 : -3.6)), ...[1, -1].flatMap(s => [[-35.6, -22.6], [-3.8, 12.8]].map(([a, b]) => cube(s > 0 ? w / 2 : -w / 2 - 0.3, s > 0 ? w / 2 + 0.3 : -w / 2, cy - 8.6, cy - 7.4, a, b)))]);
  add('power', 'battery', 'tpu', band(-44, -37));
  // 兩條魔鬼氈束帶：繞過上板底下
  const strap = z => merge(slab(rect(w + 3, h + 7.4, 6.4, 0, 43 + (h + 7.4) / 2 - 0.6), z - 7, z + 7, { b: 0.35, holes: [rect(w + 0.5, h + 4.9, 5.6, 0, 43.7 + (h + 4.9) / 2 - 0.1)] }), box(-9, 13, y0 + h + 1.4, y0 + h + 2.9, z - 7, z + 7, 0.5));
  add('power', 'battery', 'rubber', [strap(-14), strap(23)]);
  add('power', 'battery', 'steel', [-14, 23].map(z => at(slab(rect(18, 5, 1.6), 0, 1.6, { b: 0.3, holes: [rect(14.6, 2, 0.8)] }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), -9, y0 + h + 2.4, z)));
  // 平衡線：從後端繞回上面，用橡皮圈壓住
  add('power', 'battery', 'wire', Array.from({ length: 7 }, (_, i) => i).filter(i => i !== 6).map(i => wire([[-9 + i * 1.5, 80, 67], [-9 + i * 1.5, 82, 78], [-9 + i * 1.5, 89.5, 79], [-9 + i * 1.5, 92.6, 71], [-9 + i * 1.5, 92.3, 60], [-9 + i * 1.5, 92.4, 52.5]], 0.7, 20, 6)), { wire: 1, line: false });
  add('power', 'battery', 'red', wire([[0, 80, 67], [0, 82, 78], [0, 89.5, 79], [0, 92.6, 71], [0, 92.3, 60], [0, 92.4, 52.5]], 0.7, 20, 6), { wire: 1, line: false });
  add('power', 'battery', 'ivory', [box(-11.4, 2.4, 91.4, 96, 42.5, 53, 0.5), ...[-9, -6, -3, 0].map(x => box(x - 0.5, x + 0.5, 95.6, 96.6, 44, 50, 0.2))]);
  add('power', 'battery', 'rubber', slab(rect(w + 1.2, h + 1.8, 6, 0, cy + 0.35), 60, 64, { b: 0.3, holes: [rect(w + 0.05, h + 0.7, 5.6, 0, cy + 0.25)] }));
  // 主電源線與 XT60：母頭在電池端、公頭束在上板右緣
  const X = 24.7, Y = 45, body = (a, b) => slab(poly([[-4, -8], [4, -8], [4, 5], [1.6, 8], [-1.6, 8], [-4, 5]], 0.7), a, b, { b: 0.5, seg: 2 });
  add('power', 'battery', 'yellow', [at(body(78, 94), X, Y, 0), at(slab(rect(6.6, 14.6, 1), 94, 98, { b: 0.3 }), X, Y, 0)]);
  add('power', 'battery', 'black', [4, -4].map(d => at(alongZ(rod(2.7, 97.6, 104, 0.4, { n: 16 })), X, Y + d, 0)), { wire: 1 });
  add('power', 'battery', 'red', wire([[11, 70, 66], [11.6, 70.3, 79], [16, 69, 95], [21, 61, 109], [24.4, 51.5, 112], [X, 49, 104]], 2.1, 34, 10), { wire: 1 });
  add('power', 'battery', 'wire', wire([[13, 62, 66], [13.6, 62, 79], [17.5, 59.5, 92], [21.5, 52, 105], [24.4, 43.5, 110.5], [X, 41, 104]], 2.1, 34, 10), { wire: 1 });
  add('power', 'battery', 'rubber', [[11, 70], [13, 62]].map(([x, y]) => at(alongZ(rod(3.4, 70, 75.4, 0.8, { n: 20 })), x, y, 0)));
  add('power', '', 'yellow', at(body(61, 77.4), X, Y, 0));
  add('power', '', 'black', [...[4, -4].map(d => at(alongZ(rod(2.7, 54.5, 61, 0.4, { n: 16 })), X, Y + d, 0))]);
  add('power', '', 'white', [slab(rect(16, 18.2, 2, 21, 45), 67.6, 70.4, { b: 0.3, holes: [rect(14.4, 16.6, 1.4, 21, 45)] }), box(12.2, 15, 46.4, 49, 67.4, 70.6, 0.4)]);
  add('power', '', 'red', wire([[X, 49, 56], [25, 47.5, 49], [25.4, 38, 40], [24.6, 25, 32], [22, 19.6, 20], [18, 17.8, 9], [15.2, 16.8, 4.8]], 2.1, 36, 10), { wire: 1 });
  add('power', '', 'wire', wire([[X, 41, 56], [24.6, 39, 49], [24.2, 30, 40], [23.8, 19.6, 28], [22.5, 16.4, 14], [19.5, 17.2, 0], [15.2, 16.8, -4.6]], 2.1, 36, 10), { wire: 1 });
  // 低阻抗電容：躺在底板左緣，焊在分電板的電源端
  const cx = -26, cz = -11;
  add('power', 'pm', 'cap', at(alongZ(turned([[0, 0], [5, 0], [5, 20], [4.5, 21], [0, 21]], 0.5, { n: 28 })), cx, 14.1, cz));
  add('power', 'pm', 'silver', at(alongZ(merge(rod(4.1, -0.25, 0.2, 0, { n: 24 }))), cx, 14.1, cz));
  add('power', 'pm', 'label', at(alongZ(turned([[4.9, 1], [5.08, 1], [5.08, 20], [4.9, 20]], 0, { n: 28, a0: 0.5, a1: 1.3 })), cx, 14.1, cz));
  add('power', 'pm', 'white', at(alongZ(tube(5.05, 5.7, 4, 6.6, 0.2, { n: 28 })), cx, 14.1, cz));
  add('power', 'pm', 'red', wire([[cx + 1.6, 14.4, 9.6], [cx + 3, 15.4, 12.8], [-20, 16.8, 11.5], [-15.6, 16.6, 9.6]], 0.9, 14, 7), { wire: 1 });
  add('power', 'pm', 'wire', wire([[cx - 1, 13.6, 9.6], [cx + 1.6, 13.8, 14.4], [-20.5, 15.2, 14], [-15.6, 16.4, 12.2]], 0.9, 14, 7), { wire: 1 });
}

// ==================== 通訊與定位 ====================
function comms() {
  // 接收機（43 × 24 × 15）：橫放在飛控前方、底板上
  const rx = (x0, x1, y0, y1, z0, z1, r) => box(x0, x1, y0, y1, z0, z1, r);
  add('comms', 'rx', 'rubber', rx(-13, 13, 9, 10.2, -61, -45, 0.4));
  add('comms', 'rx', 'dark', rx(-21.5, 21.5, 10.2, 17, -65, -41.4, 1.4));
  add('comms', 'rx', 'black', [rx(-21.5, 21.5, 17.35, 24.6, -65, -41.4, 1.4), rx(-20.8, 20.8, 16.6, 17.6, -64.4, -42, 0.3)]);
  add('comms', 'rx', 'label', [flat(rect(25, 14, 1, -3, 53.2), 24.55, 24.8, { b: 0 })]);
  add('comms', 'rx', 'blue', [flat(rect(25, 3.4, 0.6, -3, 58), 24.75, 24.95, { b: 0 }), ...[0, 1, 2].map(i => flat(rect(17 - i * 4, 0.9, 0.2, -4.6 - i * 2, 54 - i * 2.4), 24.75, 24.95, { b: 0 }))]);
  add('comms', 'rx', 'ic', rx(20.6, 22.4, 11.6, 23, -63.4, -43, 0.3));
  add('comms', 'rx', 'gold', Array.from({ length: 8 }, (_, i) => [13.6, 17.2, 20.8].map(y => cube(21.8, 25.4, y - 0.32, y + 0.32, -61.6 + i * 2.6 - 0.32, -61.6 + i * 2.6 + 0.32))).flat());
  add('comms', 'rx', 'dark', rx(22.4, 27, 12.2, 22.2, -44.6, -42, 0.3), { wire: 1 });
  add('comms', 'rx', 'white', wire([[26.6, 14, -43.3], [28.4, 15.5, -40], [27.6, 21, -26], [25.6, 27.2, -11], [22.4, 28.8, -5]], 0.6, 22, 6), { wire: 1, line: false });
  add('comms', 'rx', 'red', wire([[26.6, 17.2, -43.3], [28.8, 18.4, -39], [27.8, 23, -25], [25.6, 28.4, -9.6], [22.4, 28.8, -4]], 0.6, 22, 6), { wire: 1, line: false });
  add('comms', 'rx', 'wire', wire([[26.6, 20.4, -43.3], [29, 21, -38], [27.9, 24.6, -24], [25.6, 29.4, -8.4], [22.4, 28.8, -3]], 0.6, 22, 6), { wire: 1, line: false });
  // 兩支接收天線：套管斜插在前柱的 TPU 座上，互成 V 字
  for (const s of [-1, 1]) {
    const b = [s * 19.5, 48.4, -83], d = [s * 0.5, 0.85, -0.14], at2 = k => b.map((v, i) => v + d[i] / Math.hypot(...d) * k);
    add('comms', 'rx', 'tpu', [box(s > 0 ? 11 : -23, s > 0 ? 23 : -11, 46, 49, -88.4, -77.6, 1.2), aim(tube(1.55, 3.3, -1, 11, 0.4, { n: 20 }), b, d)]);
    add('comms', 'rx', 'white', aim(tube(1.05, 1.6, 0, 62, 0.15, { n: 14 }), b, d));
    add('comms', 'rx', 'red', aim(turned([[1, 62], [1.9, 61.6], [1.9, 66], [0, 66.6]], 0.3, { n: 14 }), b, d));
    add('comms', 'rx', 'wire', wire([[s * 9, 14 + (s > 0 ? 6 : 0), -64.6], [s * 11, 15 + (s > 0 ? 6 : 0), -69], [s * 20.5, 24, -73], [s * 23.4, 38, -77], [s * 24, 44.8, -80.6], [s * 21.6, 46.6, -82.8], at2(4)], 0.65, 28, 6), { wire: 1, line: false });
  }
  // 數傳（28 × 54 × 11）：後段底板上，天線從兩支後柱中間伸出
  add('comms', 'telem', 'rubber', box(-10, 10, 9, 10.4, 48, 88, 0.4));
  add('comms', 'telem', 'dark', slab(rect(28, 11.2, 2, 0, 16), 41, 95, { b: 0.9, seg: 2 }));
  add('comms', 'telem', 'black', [slab(rect(28.3, 1, 0.4, 0, 16), 41.6, 94.4, { b: 0.1 })]);
  add('comms', 'telem', 'label', flat(rect(19, 26, 1, 0, -70), 21.5, 21.75, { b: 0 }));
  add('comms', 'telem', 'blue', [flat(rect(19, 5, 0.8, 0, -59.6), 21.7, 21.95, { b: 0 }), ...[0, 1, 2].map(i => flat(rect(13 - i * 3, 1, 0.2, -2 - i * 1.4, -68 - i * 3.4), 21.7, 21.95, { b: 0 }))]);
  add('comms', 'telem', 'ivory', at(jst(6, 1.6).rotateY(Math.PI), -7, 16, 41.4));
  add('comms', 'telem', 'silver', at(slab(rect(7.4, 2.9, 0.8), 0, 1, { b: 0.1, holes: [rect(6.2, 1.8, 0.5)] }).rotateY(Math.PI), 6, 16, 41.2));
  add('comms', 'telem', 'dark', at(plugAt(6).rotateY(Math.PI), -7, 16, 42.4), { wire: 1 });
  add('comms', 'telem', 'wire', [-1.8, 0, 1.8].map((d, i) => wire([[-12.4 + d, 28.6, 29.4], [-14.6 + d * 0.5, 27, 34], [-16.6 + d * 0.3, 21.6, 37.4 - i * 0.3], [-13.6 + d * 0.8, 16.8, 37.2], [-7 + d, 16, 37.6]], 0.6, 18, 6)), { wire: 1, line: false });
  add('comms', 'telem', 'gold', aim(merge(rod(3.1, 0, 9, 0.3, { n: 20 }), G.thread(3.05, 3, 10)), [0, 16, 95], [0, 0, 1]));
  add('comms', 'telem', 'black', [aim(turned([[0, 0], [4.6, 0], [4.6, 8.5], [3.8, 10], [3.8, 13], [0, 13]], 0.4, { n: 28 }), [0, 16, 103], [0, 0, 1]), aim(turned([[0, -4], [4.4, -4], [4.4, 5], [4.9, 7], [4.4, 50], [3.7, 86], [2.9, 89], [0, 89.6]], 0.5, { n: 28 }), [0, 16, 117.5], [-0.62, 0.78, 0.06]), at(alongZ(rod(1.6, -5.4, 5.4, 0.3, { n: 14 })), 0, 16, 117.5)]);
  // GPS：上板後端的小圓盤
  add('comms', 'gps', 'tpu', flat(rect(26, 25, 5, 0, -89.5), 46, 48.6, { b: 0.5, holes: [rect(12, 6, 2, 0, -89.5)] }));
  add('comms', 'gps', 'black', [up(turned([[0, 0], [11.6, 0], [11.9, 4.6], [9.4, 7.6, -1.4], [0, 8.8]], 0.5, { n: 40 }), 0, 48.4, 89.5)]);
  add('comms', 'gps', 'white', [at(flat(poly([[0, 6.4], [3.2, 1.6], [0, 2.9], [-3.2, 1.6]], 0.2), 0, 0.3, { b: 0 }), 0, 57, 90.4)]);
  add('comms', 'gps', 'blue', at(alongY(tube(11.7, 12.05, 1.2, 2, 0.05, { n: 40 })), 0, 48.4, 89.5));
  add('comms', 'gps', 'wire', [0, 1.3, 2.6].map(d => wire([[-12.6 + d, 36.4, 29.4], [-14.4 + d * 0.5, 37.2, 35], [-18.2 + d * 0.4, 39.4, 48 + d], [-21.8, 42.4 + d * 0.5, 62 + d], [-22.2, 46.6 + d * 0.5, 74 + d], [-17.4, 50 + d * 0.3, 84 + d], [-11.2, 50.6, 88 + d * 0.8]], 0.6, 30, 6)), { wire: 1, line: false });
}

// ==================== 影像：FPV 相機、圖傳 ====================
function video() {
  const [, py, pz] = DIM.cam;
  // 左右相機側板：卡在上下板之間，弧形槽讓相機可以調仰角
  const arc = (r0, r1, a0, a1) => { const p = []; for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = 8; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 8; p.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return p; };
  // 輪廓寫在 (前, 上)，以相機轉軸為原點
  const side = slab(poly([[-14, 9 - py], [13, 9 - py], [15.5, 15 - py], [14.5, 27 - py], [10, 38 - py], [4, 44 - py], [-14, 44 - py]], 2), -1, 1, { b: 0.25, holes: [circle(1.3, 0, 0, 12), poly(arc(6.6, 9.4, Math.PI - 0.95, Math.PI + 0.42), 0.6)] }).rotateY(Math.PI / 2);
  add('frame', 'frame', 'carbon', [-1, 1].map(s => at(side, s * 11.6, py, pz)));
  // 可轉動的相機（以轉軸為原點，鏡頭朝 −z）
  const O = { cam: 1 }, cam = (m, g) => add('fpv', 'cam', m, g, O);
  cam('black', [slab(rect(19, 19, 1.6), -7.5, 7, { b: 0.7, seg: 2 }), at(alongZ(G.flipX(turned([[0, 0], [8.4, 0], [8.4, 2.6], [7.2, 3.2], [7.2, 10.4], [7.9, 10.8], [7.9, 13.4], [5.6, 13.4], [4.8, 12], [0, 12]], 0.35, { n: 40 }))), 0, 0, -7)]);
  cam('dark', [slab(rect(18, 18, 1.4), 7, 9.4, { b: 0.4 }), at(alongZ(G.flipX(tube(7.1, 7.5, 5, 6, 0.05, { n: 40 }))), 0, 0, -7), at(alongZ(G.flipX(tube(7.1, 7.5, 7.4, 8.4, 0.05, { n: 40 }))), 0, 0, -7)]);
  cam('glass', at(alongZ(G.flipX(turned([[0, 11.6], [5.2, 11.6], [4.4, 12.6], [2.4, 13.2], [0, 13.4]], 0, { n: 32, fold: 1 }))), 0, 0, -7));
  cam('alu', [-1, 1].flatMap(s => [aim(rod(2.2, 9.3, 10.6, 0.2, { n: 16 }), [0, 0, 0], [s, 0, 0]), aim(at(screw(2), 12.6), [0, 0, 0], [s, 0, 0]), aim(at(screw(2), 12.6), [0, 0, 8], [s, 0, 0]), aim(rod(1.6, 9.3, 10.6, 0.2, { n: 14 }), [0, 0, 8], [s, 0, 0])]));
  cam('ivory', at(jst(3, 2), 0, -4, 9));
  // 相機線 → 圖傳：沿左側繞過飛控
  add('fpv', 'vtx', 'yellow', wire([[-1, 22.6, -72.6], [-4, 25, -70], [-14, 30, -64], [-21.8, 32.6, -46], [-22.4, 33, -24], [-22.4, 33, 10], [-22, 33.6, 30], [-18.4, 36, 44], [-12, 37.6, 54]], 0.65, 44, 6), { wire: 1, line: false });
  add('fpv', 'vtx', 'wire', wire([[0.4, 22.6, -72.6], [-3, 26, -69], [-13.6, 31.2, -63.4], [-21.8, 34, -45], [-22.4, 34.3, -24], [-22.4, 34.3, 10], [-22, 34.9, 30], [-18, 37.2, 44.6], [-11, 37.8, 54]], 0.65, 44, 6), { wire: 1, line: false });
  // 圖傳：四根銅柱吊在上板底下，散熱片朝下通風
  const V = [[11, 55], [-11, 55], [11, 80], [-11, 80]];
  add('fpv', 'vtx', 'gold', V.map(([x, z]) => up(rod(1.9, 38.8, 44, 0.2, { n: 6 }), x, 0, z)));
  add('fpv', 'vtx', 'steel', V.map(([x, z]) => up(screw(2), x, 46, z)));
  add('fpv', 'vtx', 'pcbk', flat(rect(29, 32, 2, 0, -67.5), 37.4, 38.9, { b: 0.15 }));
  add('fpv', 'vtx', 'ic', [box(-6, 6, 38.9, 40.6, 60, 70, 0.3), box(7.5, 11.5, 38.9, 40, 62, 66, 0.2)]);
  add('fpv', 'vtx', 'ivory', at(jst(5, 3.4).rotateY(Math.PI), -9, 40, 54.8));
  add('fpv', 'vtx', 'alu', [box(-13, 13, 35.2, 37.5, 54, 81, 0.3), ...Array.from({ length: 9 }, (_, i) => cube(-12.6 + i * 3.05, -11.8 + i * 3.05, 27.4, 35.4, 54.6, 80.4))]);
  // 後座（TPU）：夾在兩支後柱上，固定天線接頭
  const D = [0.42, 0.72, 0.55], B = [4, 34, 102.5];
  add('fpv', 'vtx', 'tpu', [slab(poly([[-14.5, 10], [14.5, 10], [14.5, 30], [12.5, 42], [-12.5, 42], [-14.5, 30]], 3), 95.6, 102.6, { b: 0.9, seg: 2, holes: [circle(5.6, 0, 16, 28), rect(12, 5, 2, -4, 34)] }), aim(turned([[0, -4], [6.2, -4], [6.2, 5], [5.4, 6], [0, 6]], 0.6, { n: 6 }), B, D)]);
  const q = k => B.map((v, i) => v + D[i] / Math.hypot(...D) * k);
  add('fpv', 'vtx', 'gold', aim(merge(rod(3.1, 5, 11, 0.3, { n: 20 }), G.thread(3.05, 6, 11)), B, D));
  add('fpv', 'vtx', 'black', [aim(turned([[0, 9], [4.1, 9], [4.1, 16], [3.2, 17.4], [1.7, 19], [1.7, 48], [0, 48]], 0.3, { n: 22 }), B, D)]);
  add('fpv', 'vtx', 'red', aim(turned([[0, 46], [3, 46], [8.4, 49, -1.5], [8.8, 57, -1.5], [6.4, 62, -2.5], [0, 63.4]], 0.6, { n: 36, fold: 0.9 }), B, D));
  add('fpv', 'vtx', 'wire', wire([[9.5, 39.6, 80], [10.6, 40.4, 85], [8.6, 38.4, 92], q(-3)], 0.85, 16, 7), { wire: 1 });
}

// ==================== 輸出 ====================
let cache = null;
const STAGES = [frame, drive, escs, stack, battery, comms, video];
const run = (f, my) => { const n = my.length; L = my; f(); const out = my.slice(n); for (const p of out) { p.geo.deleteAttribute('skip'); p.geo.scale(0.001, 0.001, 0.001); } return out; };
export function parts() { if (!cache) { const my = []; for (const f of STAGES) run(f, my); cache = my; } return cache; }
// 分段建模型：每做完一段就讓畫面更新一次，each(這一段的零件, 進度 0–1)。做完後 group() 直接拿現成的
export async function prepare(each) {
  const my = [], next = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
  for (let i = 0; i < STAGES.length; i++) { const out = cache ? [] : run(STAGES[i], my); if (each) each(out, (i + 1) / STAGES.length); await next(); }
  if (!cache) cache = my;
}
export const matOf = p => { const [c, r, m] = C[p.mat]; return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); };
// 整機群組：每個網格帶 userData.sys／part（同舊模型），螺旋槳叫 PROP_M1…、電池在 BATTERY 群組、相機在 FPV_CAM（原點 = 仰角轉軸）
export function group({ rotY = 0 } = {}) {
  const g = new THREE.Group(), mats = {}, sub = {}, mm = v => v.map(x => x / 1000);
  const node = (name, pos) => { if (!sub[name]) { const n = sub[name] = new THREE.Group(); n.name = name; if (pos) n.position.set(...pos); g.add(n); } return sub[name]; };
  for (const p of parts()) {
    const mat = mats[p.mat] ||= matOf(p), o = new THREE.Mesh(p.geo, mat);
    o.userData = { sys: p.sys, part: p.part, wire: p.wire ? 1 : 0, id: p.id || '', line: p.line, kase: p.kase };
    if (p.sys === 'prop') node('PROP_' + p.id).add(o); else if (p.cam) node('FPV_CAM', mm(DIM.cam)).add(o); else if (p.part === 'battery') node('BATTERY').add(o); else g.add(o);
  }
  g.rotation.y = rotY; g.updateMatrixWorld(true); return g;
}
// 單色用（首頁線稿、原理頁）：同系統同零件併成一個網格，userData.hull 是描邊用的幾何（沒有就不描邊）
export function simple(opt) {
  const g = group(opt), by = new Map();
  g.traverse(o => { if (!o.isMesh) return; const u = o.userData, k = [o.parent.uuid, u.sys, u.part, u.wire, u.kase, u.id].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
  for (const l of by.values()) { const par = l[0].parent, m = new THREE.Mesh(merge(l.map(o => o.geometry)), l[0].material), h = l.filter(o => o.userData.line).map(o => o.geometry);
    m.userData = { ...l[0].userData, hull: h.length ? merge(h) : null }; l.forEach(o => par.remove(o)); par.add(m); }
  return g;
}
// 單顆馬達與槳的幾何（毫米，軸 +y，底座在 y = 0；槳面中心在 y = 0），機架頁排構型用
export const driveGeo = () => ({ motor: motorGeo(), ccw: propGeo(true), cw: propGeo(false) });
export { DIM };
