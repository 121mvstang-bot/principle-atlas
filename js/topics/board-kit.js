// 原理圖鑑｜電路板旁邊的零件（電變、分電板、感測器頁共用）：電解電容、電感、焊點、XT60、小接頭、絞線、絲印
// 板子平放（y 朝上）。每個函式回傳幾何或 { 名稱: 幾何 }；place() 依名稱上色並放進場景。晶片與板面在 pcb-geo.js。
import * as THREE from 'three';
import * as G from './part-geo.js?v=1400';
import { plastic } from './drone-kit.js?v=1400';
const { merge, at, slab, plate, poly, rect, circle, turned, rod, tube, alongY, alongZ } = G, TAU = Math.PI * 2;
export const BC = { sleeve: '#1f2940', stripe: '#c9d2dc', alu: '#ccd3da', score: '#8d96a1', rubber: '#2a2d32', tin: '#d5dbe1', solder: '#dfe4e9', copper: '#c9824a', yellow: '#e9b21c', yellowDark: '#c8940f', gold: '#d9b24a', ivory: '#e9e2cf', red: '#cf3329', black: '#24272c', white: '#eef0f2', ferrite: '#4b525c', carbon: '#2c3036', foam: '#6d747e', cer: '#c9a57a' };
const SHINY = new Set(['alu', 'tin', 'solder', 'copper', 'gold', 'score', 'steel']), OUT = new Set(['sleeve', 'yellow', 'ivory', 'ferrite', 'carbon', 'rubber', 'body']);
// 把 { 名稱: 幾何 } 依 BC 的顏色放進 parent；map 可改某個名稱的顏色或材質
export function place(parent, M, parts, { pos = [0, 0, 0], rotY = 0, map = {}, line = true } = {}) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = rotY; parent.add(g); g.userData.m = {};
  for (const [k, geo] of Object.entries(parts)) { if (!geo) continue; const c = map[k] || BC[k] || '#9aa3ad'; g.add(g.userData.m[k] = M(geo, typeof c !== 'string' || SHINY.has(k) ? c : plastic(c), line && OUT.has(k))); }
  return g;
}
// 俯視形狀（右, 後）→ 平放的板，y0–y1
export const flat = (shape, y0, y1, o) => slab(shape, y0, y1, { b: Math.min(0.006, (y1 - y0) * 0.25), ...o }).rotateX(-Math.PI / 2);
export const block = (w, h, d, r = 0.01, b = 0.004) => slab(rect(w, h, r), -d / 2, d / 2, { b, seg: 2 });
// 電解電容：軸 +x，底（橡膠塞、引線）在 x = 0；套管上有負極色帶，頂面有防爆刻痕
export function ecap(r, L) {
  const c = r * 0.09, o = {};
  o.sleeve = turned([[r * 0.8, 0], [r, 0], [r, L * 0.1, -c], [r * 0.93, L * 0.13, -c], [r, L * 0.17, -c], [r, L], [r * 0.82, L]], c * 0.6, { n: 40 });
  o.alu = turned([[0, L - c * 1.4], [r * 0.83, L - c * 1.4], [r * 0.83, L - c * 0.4], [r * 0.76, L + c * 0.1], [0, L + c * 0.1]], c * 0.2, { n: 40 });
  o.score = merge([0, 1, 2].map(k => plate(rect(r * 0.05, r * 1.15, r * 0.02), L + c * 0.08, L + c * 0.16, { b: 0 }).rotateX(k * Math.PI / 3)));
  o.stripe = turned([[r, L * 0.2], [r * 1.012, L * 0.2], [r * 1.012, L * 0.97], [r, L * 0.97]], 0, { n: 60, a0: 0.35, a1: 1.05 });
  o.rubber = turned([[0, -c * 0.3], [r * 0.8, -c * 0.3], [r * 0.8, c * 1.5], [0, c * 1.5]], c * 0.4, { n: 30 }); return o;
}
// 屏蔽式功率電感：方形磁芯、四角缺口、中央圓蓋、兩側端子
export function inductor(w, h) { const k = w * 0.16, q = w / 2, s = poly([[-q + k, -q], [q - k, -q], [q, -q + k], [q, q - k], [q - k, q], [-q + k, q], [-q, q - k], [-q, -q + k]], w * 0.03);
  return { ferrite: merge(flat(s, 0, h * 0.24, { b: w * 0.012 }), flat(circle(q * 0.86, 0, 0, 40), h * 0.24, h * 0.8, { b: 0 }), flat(s, h * 0.76, h, { b: w * 0.02, seg: 2, holes: [circle(w * 0.33, 0, 0, 32)] })), rubber: flat(circle(w * 0.325, 0, 0, 32), h * 0.7, h * 0.97, { b: w * 0.01 }), tin: merge([-1, 1].map(i => at(block(w * 0.07, h * 0.22, w * 0.42, 0.004, 0.002), i * q, h * 0.11, 0))) }; }
// 焊點：底寬上窄的錫丘，底面在 y = 0
export const solder = (rx, h, rz = rx) => alongY(turned([[0, 0], [1, 0, 0], [0.93, 0.18, -0.05], [0.66, 0.52, -0.1], [0.36, 0.86, -0.08], [0, 1, -0.05]], 0.03, { n: 26, fold: 1.4 })).scale(rx, h, rz);
// 電線：外皮＋兩端露出的絞線（a、b：露出長度）
export function lead(pts, r, { a = 0, b = 0, n = 46, m = 12 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), L = c.getLength(), sub = (u0, u1, k) => Array.from({ length: k + 1 }, (_, i) => c.getPointAt(Math.min(1, u0 + (u1 - u0) * i / k)).toArray()), cu = [];
  for (const [l, u0, u1] of [[a, 0, a / L], [b, 1 - b / L, 1]]) if (l) { const P = sub(u0, u1, 4), t = c.getTangentAt((u0 + u1) / 2), s = new THREE.Vector3(0, 1, 0).cross(t).normalize(), q = t.clone().cross(s); for (let i = 0; i < 7; i++) { const w = i ? r * 0.52 : 0, A = i / 6 * TAU, d = s.clone().multiplyScalar(Math.cos(A) * w).addScaledVector(q, Math.sin(A) * w); cu.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p).add(d))), 5, r * 0.28, 6)); } }
  return { skin: G.tubeAlong(sub(a / L, 1 - b / L, 18), r, n, m), copper: cu.length ? merge(cu) : null, curve: c };
}
// XT60 插頭：軸 +x，電線從 x = 0 進來；k = 1 時高 16、厚 8（單位由 k 決定）
export function xt60(k, { female = true } = {}) { const s = (g, a = 0) => poly([[-4 + g, -8 + g], [4 - g, -8 + g], [4 - g, 5 - a], [1.6 - a * 0.4, 8 - g], [-1.6 + a * 0.4, 8 - g], [-4 + g, 5 - a]], 0.7), ring = [-3.6, 3.6].map(y => circle(2.3, 0, y, 24)), q = g => g.scale(k, k, k);
  return { yellow: q(merge(slab(s(0), 0, 8.5, { b: 0.4, seg: 2 }), slab(s(0.55), 8.5, 16, { b: 0.35, holes: female ? ring : [s(1.5)] }), [2, 4.2, 6.4].flatMap(z => [-4.05, 4.05].map(x => at(block(0.5, 9, 0.8, 0.2, 0.15), x, -1, z)))).rotateY(Math.PI / 2)),
    gold: q(merge([-3.6, 3.6].map(y => at(alongZ(female ? tube(1.35, 1.95, 1, 15, 0.15, { n: 22 }) : rod(1.7, 1, 14.5, 0.4, { n: 22 })), 0, y, 0))).rotateY(Math.PI / 2)), rubber: q(merge([-3.6, 3.6].map(y => at(alongZ(turned([[1.4, -7], [2.2, -7], [2.6, 0.4], [1.4, 0.4]], 0.2, { n: 22 })), 0, y, 0))).rotateY(Math.PI / 2)) }; }
// 小型針座與插頭：n 芯、間距 p。針座開口朝 +x、底面 y = 0；插頭同向（線從 +x 出）
export function jstHeader(n, p) { const w = n * p + p * 1.6, h = p * 3; return { ivory: merge(slab(rect(w, h, p * 0.2, 0, h / 2), 0, p * 3.4, { b: p * 0.08, holes: [rect(w - p, h - p * 0.9, p * 0.15, 0, h / 2)] }).rotateY(Math.PI / 2), at(block(p * 0.6, h * 0.9, w * 0.94, p * 0.1, p * 0.05), p * 0.35, h / 2, 0)), tin: merge(Array.from({ length: n }, (_, i) => at(block(p * 2.9, p * 0.3, p * 0.32, 0.002, 0.001), p * 1.6, h / 2, (i - (n - 1) / 2) * p)), Array.from({ length: n }, (_, i) => at(block(p * 1.1, p * 0.14, p * 0.36, 0.002, 0.001), -p * 0.4, p * 0.1, (i - (n - 1) / 2) * p)), [-1, 1].map(s => at(block(p * 1.2, p * 0.16, p * 0.8, 0.002, 0.001), p * 1.6, p * 0.08, s * (w / 2 + p * 0.25)))) }; }
export function jstPlug(n, p) { const w = n * p + p * 0.45, h = p * 2, cy = p * 1.5; return { ivory: merge(slab(rect(w, h, p * 0.18, 0, cy), 0, p * 4.4, { b: p * 0.1, holes: [] }).rotateY(Math.PI / 2), at(block(p * 2.4, p * 0.35, w * 0.4, p * 0.1, p * 0.08), p * 2.2, cy + h / 2 + p * 0.12, 0)), rubber: merge(Array.from({ length: n }, (_, i) => at(block(p * 0.1, p * 0.9, p * 0.7, p * 0.1, 0.001), p * 4.42, cy, (i - (n - 1) / 2) * p))) }; }
// 絲印：畫在透明貼圖上，貼著板面；draw(g, S) 的單位＝場景單位（右 +x、下 +z，原點在板中心）
export function silk(parent, w, d, y, draw, px = 640) { const cv = document.createElement('canvas'); cv.width = Math.round(w * px); cv.height = Math.round(d * px); const g = cv.getContext('2d'); g.setTransform(px, 0, 0, px, cv.width / 2, cv.height / 2); g.strokeStyle = g.fillStyle = '#eef2f4'; g.lineWidth = 0.006; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.txt = (s, x, z, h = 0.05, a = 0) => { g.save(); g.translate(x, z); g.rotate(a); g.scale(0.01, 0.01); g.font = `600 ${h * 100}px "IBM Plex Mono", "Noto Sans TC", monospace`; g.fillText(s, 0, 0); g.restore(); }; draw(g);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; parent.add(m); return m; }
// 銅面：比板面高一點點的一片（防焊漆底下的銅）
export const pour = (pts, y, r = 0.02) => flat(poly(pts.map(([x, z]) => [x, -z]), r), y, y + 0.0016, { b: 0 });
