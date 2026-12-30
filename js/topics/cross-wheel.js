// 原理圖鑑｜Corolla Cross 車輪：225/50 R18 輻射層輪胎、鋁圈、6.3 用的剖開胎。座標：車輪中心為原點、+z 朝外
import * as THREE from 'three';
import { bold, C, PG, fine, TAU, limb, lerp, lz, merge } from './cross-geo.js?v=1460';
export const T = { R: 3.41, w: 2.25, rim: 2.286, tread: 0.08 };                                          // 外徑 682 mm、胎寬 225 mm、18 吋圈、花紋深 8 mm
const h = T.w / 2, RB = T.rim;
// 胎側外輪廓（一半，從胎唇到胎肩）
const side = [[RB - 0.02, 0.86], [RB + 0.1, 0.96], [RB + 0.24, 1.0], [RB + 0.42, 1.08], [RB + 0.62, h], [RB + 0.8, 1.1], [RB + 0.95, 1.03], [3.29, 0.94]];
const crown = z => T.R - 0.035 * (z / 0.9) ** 2;                                                         // 胎面微凸
function tyreGeo(n = 56) {
  const g = [[-0.56, 0.055], [-0.19, 0.06], [0.19, 0.06], [0.56, 0.055]], top = [[3.29, -0.94], [3.325, -0.76]], d = T.tread;   // 四條縱溝
  for (const [z, w] of g) top.push([crown(z - w) - (z === -0.56 ? d : 0), z - w, 0], ...(z === -0.56 ? [] : [[crown(z) - d, z - w * 0.7, 0]]), [crown(z) - d, z + w * 0.7, 0], [crown(z + w), z + w, 0]);
  top.push([crown(0.7) - d, 0.68, 0], [3.325, 0.76], [3.29, 0.94]);
  const out = [...side.slice(0, -1).map(([r, z]) => [r, -z]), ...top.filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-3), ...side.slice(0, -1).reverse()];
  const inn = [[RB + 0.02, 0.62], [RB + 0.5, 0.92], [3.12, 0.8], [3.2, 0.3], [3.2, -0.3], [3.12, -0.8], [RB + 0.5, -0.92], [RB + 0.02, -0.62]];
  const lug = [], N = 40; for (let i = 0; i < N; i++) for (const s of [-1, 1]) lug.push(shoulder(s).rotateZ((i + (s > 0 ? 0.5 : 0)) / N * TAU));   // 胎肩花紋塊
  return { body: lz([...out, ...inn], n, 0.008), lugs: merge(lug), line: lz([...[-1, 1].flatMap(s => (s < 0 ? side : [...side].reverse()).map(([r, z]) => [r, z * s])), [RB - 0.02, 0.6], [RB - 0.02, -0.6]].map(([r, z]) => [r + (Math.abs(z) < 0.95 && r > 3.2 ? 0.11 : 0), z]), n, 0) };
}
const shoulder = s => PG.loft([[0.665, 3.24, 3.375], [0.82, 3.24, 3.365], [0.975, 3.2, 3.3], [1.03, 3.12, 3.18]].map(([z, a, b]) => { const w = (T.R * TAU / 40 - 0.055) / 2; return [[-w, a, z * s], [w, a, z * s], [w, b, z * s], [-w, b, z * s]]; }), { fold: 0.4 });
function rimGeo(n = 52) {
  const t = 0.05, barrel = lz([[RB + 0.12, -0.99], [RB + 0.13, -0.93], [RB + 0.02, -0.86], [RB, -0.62], [RB - 0.22, -0.42], [RB - 0.24, 0.3], [RB, 0.55], [RB + 0.02, 0.84], [RB + 0.13, 0.92], [RB + 0.12, 1.0], [RB + 0.02, 0.98], [RB - t, 0.9], [RB - t - 0.04, 0.55], [RB - 0.3, 0.34], [RB - 0.3, -0.45], [RB - t - 0.02, -0.64], [RB - t, -0.94]], n, 0.012);
  const sp = [], S = (a0, a1) => limb([[0.42, a0 * 0.42, 0.62], [0.9, a0 * 0.95, 0.72], [1.55, lerp(a0, a1, 0.5) * 1.55, 0.82], [2.06, a1 * 2.06, 0.8], [2.27, a1 * 2.27, 0.74]], [[0.36, 0.3], [0.26, 0.26], [0.22, 0.2], [0.24, 0.17], [0.32, 0.2]], { up: [0, 1, 0], m: 8 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) sp.push(S(s * 0.17, s * 0.27).rotateZ(i / 5 * TAU + Math.PI / 2));          // 五組雙輻
  const hub = lz([[0.31, 0.4], [0.78, 0.4], [0.82, 0.5], [0.74, 0.7], [0.62, 0.78], [0.36, 0.8], [0.31, 0.72]], 36, 0.02), cap = lz([[0, 0.66], [0.3, 0.66], [0.3, 0.8], [0.24, 0.84], [0, 0.85]], 24, 0.012);
  const valve = PG.alongZ(PG.rod(0.035, 0, 0.32, 0.01, { n: 10 })).rotateX(0.5).translate(0, 2.05, 0.62);
  return { rim: merge(barrel, ...sp, hub), cap, valve };
}
// 整車遠看用的車輪：另外畫一組簡單的，不用合併頂點（會讓輪圈內側破掉）
function farWheel() { const t = T.tread * 1.2, top = [[3.29, -0.96], [3.36, -0.82]]; for (const z of [-0.52, 0, 0.52]) top.push([crown(z), z - 0.1, 0], [crown(z) - t, z - 0.05, 0], [crown(z) - t, z + 0.05, 0], [crown(z), z + 0.1, 0]); top.push([3.36, 0.82], [3.29, 0.96]);
  const sd = [[RB + 0.02, 0.9], [RB + 0.42, 1.08], [RB + 0.7, h]], m = s => sd.map(([r, z]) => [r, z * s]), tyre = lz([...m(-1), ...top, ...m(1).reverse()], 48, 0), line = lz([...m(-1), [3.37, -0.9], [T.R, 0], [3.37, 0.9], ...m(1).reverse()], 48, 0);
  const barrel = lz([[RB + 0.08, -0.95], [RB - 0.02, -0.7], [RB - 0.02, 0.8], [RB + 0.13, 0.95], [RB + 0.1, 1.0], [RB - 0.06, 0.88], [RB - 0.26, 0.34], [RB - 0.26, -0.45], [RB - 0.06, -0.93]], 44, 0), sp = []; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) sp.push(limb([[0.42, s * 0.07, 0.62], [1.3, s * 0.27, 0.78], [2.22, s * 0.59, 0.76]], [[0.36, 0.3], [0.24, 0.22], [0.28, 0.2]], { m: 6 }).rotateZ(i / 5 * TAU + Math.PI / 2));
  return { tyre: { mesh: tyre, line }, rim: { mesh: merge(barrel, sp, lz([[0.3, 0.42], [0.78, 0.42], [0.76, 0.68], [0.36, 0.8], [0.3, 0.74]], 24, 0)) } }; }
export const lugNuts = z => merge(Array.from({ length: 5 }, (_, i) => { const a = (i + 0.5) / 5 * TAU + Math.PI / 2; return merge(PG.alongZ(PG.nut(0.12, 0.2))).translate(Math.cos(a) * 0.57, Math.sin(a) * 0.57, z); }));
export function wheelParts(kit) {
  const ty = tyreGeo(), ri = rimGeo(), nuts = lugNuts(0.79), far = farWheel();
  return { make(full = true) { const g = new THREE.Group(), tyre = new THREE.Group(); tyre.add(bold(kit.M(ty.body, C.rubber, { hull: ty.line })), fine(kit.M(ty.lugs, C.rubber, { line: false }))); g.add(tyre, kit.M(ri.rim, C.alu), kit.M(merge(ri.cap, ri.valve), C.dark, { line: false }), fine(kit.M(nuts, C.steel2, { line: false }))); g.userData.tyre = tyre; tyre.children[0].userData.far = far.tyre; g.children[1].userData.far = far.rim; return g; } };
}
// 6.3：同一條胎剖開，一層一層退出來（由外到內：胎面、無縫冠帶、兩層鋼絲帶束、胎體簾布、內襯；胎唇有鋼絲圈）
export function tyreCut(kit) {
  const g = new THREE.Group(), n = 72, arc = (pts, a0, a1, col, line = true) => g.add(kit.M(lz(pts, n, 0, { a0, a1, fold: 0.9 }), col, { line }));
  const E = TAU * 0.95, half = (r, a, t) => [[r, -a], [r + t, -a * 0.98], [r + t + 0.012, 0], [r + t, a * 0.98], [r, a]];
  const cas = (o, t) => { const m = [[RB + 0.1, 0.8], [RB + 0.34, 0.95], [RB + 0.6, 1.04], [RB + 0.84, 0.99], [3.17, 0.8], [3.215, 0.4], [3.225, 0]], f = (d, s) => m.map(([r, z], i) => { const k = i < 4 ? 1 : 0.15; return [r + d * (1 - k), (z + d * k) * s]; }); return [...f(o, -1), ...f(o, 1).reverse().slice(1), ...f(o - t, 1).slice(0, -1), ...f(o - t, -1).reverse()]; };
  // 橡膠外層：整圈的四分之三
  const out = [...side.map(([r, z]) => [r, -z]), [3.325, -0.78], [3.4, -0.7], [T.R, 0], [3.4, 0.7], [3.325, 0.78], ...[...side].reverse()], inn = cas(0.02, 0).slice(0, 13).reverse();
  arc([...out, ...inn], 0, TAU * 0.62, C.rubber);
  for (const z of [-0.56, -0.19, 0.19, 0.56]) arc([[T.R - 0.08, z - 0.05], [T.R + 0.004, z - 0.06], [T.R + 0.004, z + 0.06], [T.R - 0.08, z + 0.05]], 0, TAU * 0.62, '#15181c', false);
  arc(half(3.315, 0.84, 0.02), 0, TAU * 0.68, '#d9a441');                                                  // 冠帶（尼龍）
  arc(half(3.28, 0.8, 0.028), 0, TAU * 0.75, C.steel2); arc(half(3.245, 0.86, 0.028), 0, TAU * 0.82, C.steel);  // 帶束
  arc(cas(0.0, 0.035), 0, TAU * 0.89, '#b9835a'); arc(cas(-0.06, 0.025), 0, E, '#4a5059');                 // 簾布、氣密內襯
  for (const s of [-1, 1]) arc(Array.from({ length: 10 }, (_, i) => [RB + 0.12 + Math.cos(i / 10 * TAU) * 0.075, s * (0.79 + Math.sin(i / 10 * TAU) * 0.06)]), 0, E, C.brass, false);
  // 露出來的帶束上畫鋼絲方向：兩層左右交叉，簾布則是從胎唇到胎唇的徑向
  const cord = (r, a, s, t0, t1, m, col) => { const L = []; for (let i = 0; i < m; i++) { const P = []; for (let j = 0; j <= 3; j++) { const t = lerp(t0, t1, j / 3), z = lerp(-a, a, (i + 0.5) / m) + s * (t - (t0 + t1) / 2) * r * 0.42; if (Math.abs(z) < a) P.push([-Math.sin(t) * r, Math.cos(t) * r, z]); } if (P.length > 1) L.push(PG.tubeAlong(P, 0.012, 3, 5)); } g.add(kit.M(merge(L), col, { line: false })); };
  cord(3.312, 0.78, 1, TAU * 0.69, TAU * 0.745, 13, C.steel); cord(3.277, 0.84, -1, TAU * 0.76, TAU * 0.815, 13, C.steel2);
  g.add(kit.M(merge(Array.from({ length: 9 }, (_, i) => PG.tubeAlong(Array.from({ length: 5 }, (_, j) => { const z = lerp(-0.78, 0.78, j / 4), t = TAU * (0.83 + i * 0.0068), r = 3.232 - 0.03 * (z / 0.78) ** 4; return [-Math.sin(t) * r, Math.cos(t) * r, z]; }), 0.011, 5, 5))), '#8a5a38', { line: false }));
  g.visible = false; return g;
}
