// 原理圖鑑｜共用零件幾何（元件頁、理論頁用）：倒角、鑄件圓角、螺栓、軸承、彈簧、軸承座、馬達、車輪、煞車件、土壤與路面
// 慣例：旋轉件的軸沿 +x、從 x = 0 往右長；要改成沿 z 用 alongZ()、沿 y 用 alongY()。長度單位由呼叫端決定（場景單位）。
// 每個函式回傳 BufferGeometry（封閉實體、非索引、折角法線，可直接給 lab.mesh 描邊與剖切），
// 或 { 名稱: 幾何 }（同一個零件有幾種材料時，例如 cast 鑄件、steel 鋼件、dark 橡膠或塑膠）。同色的零件先 merge 再建網格，少用 draw call。
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, V2 = (x, y) => new THREE.Vector2(x, y), M4 = () => new THREE.Matrix4(), lerp = (a, b, k) => a + (b - a) * k;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ==================== 組合與擺放 ====================
// 合併（可巢狀陣列；略過 null）
export function merge(...a) {
  const l = a.flat(9).filter(Boolean).map(g => g.index ? g.toNonIndexed() : g), n = l.reduce((s, g) => s + g.attributes.position.count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3); let o = 0;
  const k = l.some(g => g.attributes.skip) ? new Uint8Array(n) : null;
  for (const g of l) { p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); if (g.attributes.skip) k.set(g.attributes.skip.array, o / 3); o += g.attributes.position.count * 3; }
  const g = raw(p, q); if (k) g.setAttribute('skip', new THREE.BufferAttribute(k, 1)); return g;
}
function raw(p, q) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p instanceof Float32Array ? p : new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(q instanceof Float32Array ? q : new Float32Array(q), 3)); return g; }
export const at = (g, x = 0, y = 0, z = 0) => g.clone().translate(x, y, z);                                   // 平移複本
export const spin = (g, a) => g.clone().rotateX(a);                                                          // 繞 x 軸轉的複本
export const alongZ = g => g.clone().rotateY(-Math.PI / 2);                                                  // 軸 +x → +z
export const alongY = g => g.clone().rotateZ(Math.PI / 2);                                                   // 軸 +x → +y
export const flipX = g => g.clone().rotateY(Math.PI);                                                        // 軸 +x → −x
export const polar = (g, n, r = 0, a0 = 0) => merge(Array.from({ length: n }, (_, i) => g.clone().translate(0, r, 0).rotateX(a0 + i / n * TAU)));   // 繞 x 軸環狀複製
export const mapParts = (o, f) => Object.fromEntries(Object.entries(o).map(([k, g]) => [k, f(g)]));           // 對多材料零件的每個幾何做同一件事
export const crease = (g, a = 0.6) => { const q = toCreasedNormals(g.index ? g.toNonIndexed() : g, a); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); q.clearGroups(); return q; };

// ==================== 輪廓 ====================
// 封閉折線的每個角切掉 c；點可寫 [x, y, 自訂倒角]，負值＝圓角
export function bevelPts(pts, c = 0.02) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) { const P = pts[i], A = pts[(i + n - 1) % n], B = pts[(i + 1) % n], k = P[2] ?? c, u = [A[0] - P[0], A[1] - P[1]], v = [B[0] - P[0], B[1] - P[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), sn = Math.abs(u[0] * v[1] - u[1] * v[0]) / (lu * lv || 1);
    if (!k || sn < 0.2) { out.push([P[0], P[1]]); continue; } const d = Math.min(Math.abs(k), lu * 0.46, lv * 0.46), a = [P[0] + u[0] / lu * d, P[1] + u[1] / lu * d], b = [P[0] + v[0] / lv * d, P[1] + v[1] / lv * d];
    if (k > 0) out.push(a, b); else for (let j = 0; j <= 4; j++) { const t = j / 4, s = 1 - t; out.push([s * s * a[0] + 2 * s * t * P[0] + t * t * b[0], s * s * a[1] + 2 * s * t * P[1] + t * t * b[1]]); } }
  return out;
}
const toShape = p => new THREE.Shape(p.map(([x, y]) => V2(x, y)));
export const poly = (pts, r = 0.05) => toShape(bevelPts(pts, -r));                                           // 圓角多邊形（THREE.Shape）
export const rect = (w, h, r = 0.05, x = 0, y = 0) => poly([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r);
export const circle = (r, x = 0, y = 0, n = 40) => toShape(Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]));
export const holeRing = (n, r, d, a0 = 0, seg = 18) => Array.from({ length: n }, (_, i) => circle(d, Math.cos(a0 + i / n * TAU) * r, Math.sin(a0 + i / n * TAU) * r, seg));   // 一圈孔
export function teeth(n, r0, r1, top = 0.36, bot = 0.5, sub = 2) {                                            // 方齒／花鍵的輪廓：齒根 r0、齒頂 r1
  const p = [], T = TAU / n; for (let i = 0; i < n; i++) { const c = i * T, arc = (r, a, b) => { for (let k = 0; k <= sub; k++) { const t = c + lerp(a, b, k / sub) * T; p.push([Math.cos(t) * r, Math.sin(t) * r]); } }; arc(r1, -top / 2, top / 2); arc(r0, bot / 2, 1 - bot / 2); } return toShape(p); }
export function keyed(r, w, h, n = 40) { const a = Math.asin(w / 2 / r), p = []; for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + a + (TAU - 2 * a) * i / n; p.push([Math.cos(t) * r, Math.sin(t) * r]); } p.push([w / 2, r + h], [-w / 2, r + h]); return toShape(p); }   // 帶鍵槽的孔
export function tangentPlate(r0, r1, L, n = 20) { const b = Math.asin((r0 - r1) / L), p = []; for (let i = 0; i <= n; i++) { const t = b + (Math.PI - 2 * b) * i / n; p.push([Math.cos(t) * r1, L + Math.sin(t) * r1]); } for (let i = 0; i <= n; i++) { const t = Math.PI - b + (Math.PI + 2 * b) * i / n; p.push([Math.cos(t) * r0, Math.sin(t) * r0]); } return toShape(p); }   // 兩圓加切線（連桿、槓桿），圓心 (0,0)、(0,L)

// ==================== 基本實體 ====================
// 車削件：pts = 封閉輪廓 [半徑, x]，每個角自動倒角 c；a0–a1 不到一圈時補端面
export function turned(pts, c = 0.02, { n = 56, a0 = 0, a1 = TAU, fold = 0.62 } = {}) {
  let q = bevelPts(pts.map(([r, x, k]) => [x, r, r < 1e-5 ? 0 : k]), c), A = 0; q = q.filter((p, i) => { const o = q[(i + q.length - 1) % q.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-6; });
  const m = q.length; for (let i = 0; i < m; i++) A += q[i][0] * q[(i + 1) % m][1] - q[(i + 1) % m][0] * q[i][1]; if (A < 0) q.reverse();
  const N = q.map((p, i) => { const b = q[(i + 1) % m], dx = b[0] - p[0], dr = b[1] - p[1], l = Math.hypot(dx, dr); return [dr / l, -dx / l]; }), cs = Math.cos(fold), P = [], Q = [], full = Math.abs(a1 - a0 - TAU) < 1e-6;
  const mix = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < cs) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; }, seg = Math.max(3, Math.round(n * (a1 - a0) / TAU));
  for (let i = 0; i < m; i++) { const p = q[i], b = q[(i + 1) % m]; if (p[1] < 1e-6 && b[1] < 1e-6) continue; const n0 = mix(N[i], N[(i + m - 1) % m]), n1 = mix(N[i], N[(i + 1) % m]);
    for (let j = 0; j < seg; j++) { const t0 = a0 + (a1 - a0) * j / seg, t1 = full && j === seg - 1 ? a0 : a0 + (a1 - a0) * (j + 1) / seg, put = (o, nn, t) => { P.push(o[0], o[1] * Math.cos(t), o[1] * Math.sin(t)); Q.push(nn[0], nn[1] * Math.cos(t), nn[1] * Math.sin(t)); };
      if (b[1] > 1e-6) { put(p, n0, t0); put(b, n1, t0); put(b, n1, t1); } if (p[1] > 1e-6) { put(p, n0, t0); put(b, n1, t1); put(p, n0, t1); } } }
  if (!full) for (const T of THREE.ShapeUtils.triangulateShape(q.map(p => V2(...p)), [])) for (const [t, s, o] of [[a1, 1, T], [a0, -1, [T[0], T[2], T[1]]]]) for (const i of o) { P.push(q[i][0], q[i][1] * Math.cos(t), q[i][1] * Math.sin(t)); Q.push(0, -Math.sin(t) * s, Math.cos(t) * s); }
  return raw(P, Q);
}
export const tube = (r0, r1, x0, x1, c = 0.02, o) => turned([[r0, x0], [r1, x0], [r1, x1], [r0, x1]], c, o);   // 圓環、套筒、墊圈
export const rod = (r, x0, x1, c = 0.02, o) => turned([[0, x0], [r, x0], [r, x1], [0, x1]], c, { n: 40, ...o });   // 倒角圓桿
export function shaft(steps, { x = 0, c = 0.025, n = 40 } = {}) { const p = [[0, x]]; let u = x; for (const [r, l] of steps) { p.push([r, u], [r, u + l]); u += l; } p.push([0, u]); return turned(p, c, { n }); }   // 階級軸：steps = [[半徑, 長度], …]
export const mark = (r, x0, x1, n = 3, w = 0.09) => polar(turned([[r - 0.02, x0], [r + 0.008, x0], [r + 0.008, x1], [r - 0.02, x1]], 0, { n: 90, a0: -w / 2, a1: w / 2 }), n);   // 圓周上的白色轉動標記（貼著圓面）
// 平板件：shape（x 朝 −z、y 朝上）沿 x 拉伸，holes 為孔的 Shape 陣列，兩面倒角 b
export function plate(shape, x0, x1, { b = 0.02, holes = [], seg = 1, fold = 0.6 } = {}) { const s = shape.clone(); s.holes = [...(s.holes || []), ...holes]; const d = x1 - x0; b = Math.min(b, d * 0.45);
  return noSliver(new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 20 }).translate(0, 0, b).rotateY(Math.PI / 2).translate(x0, 0, 0), fold); }
// 端面三角化會有又長又細的三角形，放大描邊時會翻面成黑線：標上 skip，lab-kit 的 hull() 會略過
function noSliver(g0, fold) { const g = crease(g0, fold), p = g.attributes.position, q = g.attributes.normal, k = new Uint8Array(p.count); for (let i = 0; i < p.count; i += 3) { if (Math.abs(q.getX(i)) < 0.999) continue; const u = [p.getY(i + 1) - p.getY(i), p.getZ(i + 1) - p.getZ(i)], v = [p.getY(i + 2) - p.getY(i), p.getZ(i + 2) - p.getZ(i)], e = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1])), h = Math.abs(u[0] * v[1] - u[1] * v[0]) / e; if (h < e * 0.3) k[i] = k[i + 1] = k[i + 2] = 1; } g.setAttribute('skip', new THREE.BufferAttribute(k, 1)); return g; }
export const slab = (shape, z0, z1, o) => plate(shape, z0, z1, o).rotateY(-Math.PI / 2);                      // 同上，但留在 xy 平面、沿 z 拉伸
export const block = (w, h, d, r = 0.05, b = 0.03) => slab(rect(w, h, r), -d / 2, d / 2, { b, seg: 2 });      // 鑄件方塊：四邊圓角、前後倒角，置中
// 放樣：secs = 一串點數相同的封閉截面 [[x, y, z], …]，補兩端
export function loft(secs, { fold = 0.7, caps = true } = {}) { const p = [], m = secs[0].length, tri = (a, b, c) => p.push(...a, ...b, ...c);
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, A = secs[i][j], B = secs[i][k], C = secs[i + 1][k], D = secs[i + 1][j]; tri(A, B, C); tri(A, C, D); }
  if (caps) for (const [s, f] of [[secs[0], 1], [secs.at(-1), 0]]) { const c = [0, 1, 2].map(i => s.reduce((a, q) => a + q[i], 0) / m); for (let j = 0; j < m; j++) { const a = s[j], b = s[(j + 1) % m]; f ? tri(c, b, a) : tri(c, a, b); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); let v = 0; for (let i = 0; i < p.length; i += 9) v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  if (v < 0) for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = g.attributes.position.array; [t[i + 3 + k], t[i + 6 + k]] = [t[i + 6 + k], t[i + 3 + k]]; } g.computeVertexNormals(); return crease(g, fold); }
export function bar(path, sec, o) { const c = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), n = (o && o.n) || 24, F = c.computeFrenetFrames(n, false), Z = new THREE.Vector3(0, 0, 1);   // 沿平面曲線（xy）的鍛造桿：sec(t) 回傳截面 [[u 面內, v 沿 z], …]
  return loft(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = c.getPointAt(t), N = F.tangents[i].clone().cross(Z).normalize(); return sec(t).map(([u, v]) => [p.x + N.x * u, p.y + N.y * u, p.z + v]); }), o); }
export const iSec = (w, t, web = 0.45, f = 0.24) => { const a = w / 2, b = t / 2, c = a - w * f, d = b * web, k = w * 0.06; return [[-a + k, -b], [-c, -b], [-c + k, -d], [c - k, -d], [c, -b], [a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [c, b], [c - k, d], [-c + k, d], [-c, b], [-a + k, b], [-a, b - k], [-a, -b + k]]; };   // 工字截面（鍛造臂）
export const ovalSec = (w, t, n = 16) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), k = 0.62; return [Math.sign(c) * Math.abs(c) ** k * w / 2, Math.sign(s) * Math.abs(s) ** k * t / 2]; });   // 圓角方截面

// ==================== 螺栓、螺帽、銷 ====================
function hexBody(s, x0, x1, both, bore = 0) { const n = 24, tn = Math.tan(Math.PI / 6), r0 = s * 0.95, P = [], R = i => { const a = ((i / n * 6) % 1 - 0.5) * Math.PI / 3; return s / Math.cos(a); }, pt = (r, i, x) => [x, r * Math.cos(i / n * TAU), r * Math.sin(i / n * TAU)], q = (a, b, c, d) => { P.push(...a, ...b, ...c); if (Math.hypot(d[1] - c[1], d[2] - c[2], d[0] - c[0]) > 1e-3 * s) P.push(...a, ...c, ...d); };
  for (let i = 0; i < n; i++) { const a = R(i), b = R(i + 1), h = r => (r - r0) * tn, lo = both ? r => x0 + h(r) : () => x0, b0 = bore || 1e-4;
    q(pt(a, i, lo(a)), pt(a, i, x1 - h(a)), pt(b, i + 1, x1 - h(b)), pt(b, i + 1, lo(b))); q(pt(a, i, x1 - h(a)), pt(r0, i, x1), pt(r0, i + 1, x1), pt(b, i + 1, x1 - h(b))); q(pt(r0, i, x1), pt(b0, i, x1), pt(b0, i + 1, x1), pt(r0, i + 1, x1));
    if (both) { q(pt(b, i + 1, lo(b)), pt(r0, i + 1, x0), pt(r0, i, x0), pt(a, i, lo(a))); q(pt(r0, i + 1, x0), pt(b0, i + 1, x0), pt(b0, i, x0), pt(r0, i, x0)); } else q(pt(b, i + 1, x0), pt(b0, i + 1, x0), pt(b0, i, x0), pt(a, i, x0)); if (bore) q(pt(b0, i + 1, x0), pt(b0, i + 1, x1), pt(b0, i, x1), pt(b0, i, x0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return crease(flipIfInside(g), 0.35); }
function flipIfInside(g) { const p = g.attributes.position.array; let v = 0; for (let i = 0; i < p.length; i += 9) v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]); if (v < 0) { for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; g.computeVertexNormals(); } return g; }
export const washer = (d, x = 0) => turned([[0, x], [d * 1.05, x], [d * 1.05, x + d * 0.14, 0], [d * 1.01, x + d * 0.17, 0], [0, x + d * 0.17]], 0, { n: 22 });
export const bolt = (d, len = 0) => merge(washer(d), hexBody(d * 0.85, d * 0.17, d * 0.85, false), len ? thread(d / 2, -len, 0) : null);   // 六角螺栓＋墊圈：頭朝 +x、座面在 x = 0、螺桿往 −x（d = 公稱直徑）
export const nut = (d, stud = 0.3) => merge(washer(d), hexBody(d * 0.85, d * 0.17, d * 0.98, true, 0), thread(d / 2, d * 0.9, d * (0.98 + stud)));   // 六角螺帽＋墊圈＋露出的螺牙
export const capScrew = d => merge(turned([[0, 0], [d * 0.78, 0], [d * 0.78, d * 0.45], [0, d * 0.45]], 0, { n: 18 }), plate(circle(d * 0.78, 0, 0, 18), d * 0.45, d, { b: 0, holes: [toShape(Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU) * d * 0.46, Math.sin(i / 6 * TAU) * d * 0.46]))] }));   // 內六角圓頭螺絲
export function thread(r, x0, x1, p = r * 0.34) { const n = Math.max(2, Math.round((x1 - x0) / p)), q = [[0, x0]], h = (x1 - x0) / n; for (let i = 0; i < n; i++) q.push([r * 0.86, x0 + i * h], [r, x0 + (i + 0.5) * h]); q.push([r * 0.86, x1], [0, x1]); return turned(q, 0, { n: 14, fold: 0.3 }); }   // 螺牙（以環狀牙表示）
export const pin = (d, L) => merge(turned([[0, -L / 2 - d * 0.3], [d * 0.75, -L / 2 - d * 0.3], [d * 0.75, -L / 2], [d / 2, -L / 2], [d / 2, L / 2 + d * 0.5], [0, L / 2 + d * 0.5]], d * 0.07, { n: 24 }), washer(d, L / 2), tubeAlong([[L / 2 + d * 0.3, d * 0.85, 0], [L / 2 + d * 0.3, -d * 0.7, 0], [L / 2 + d * 0.55, -d * 0.95, d * 0.1]], d * 0.075, 8, 6));   // 有頭銷＋墊圈＋開口銷（置中）
export function tubeAlong(pts, r, n = 40, m = 10, smooth = true) { const c = smooth ? new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))) : new THREE.CurvePath(); return merge(crease(new THREE.TubeGeometry(c, n, r, m), 1.2), ...[0, 1].map(t => { const p = c.getPointAt(t); return new THREE.SphereGeometry(r, m, 6).translate(p.x, p.y, p.z); })); }   // 沿曲線的圓管（兩端半球封口）

// ==================== 軸承、彈簧、輪轂 ====================
export function bearing(r0, r1, w, balls = 9) { const t = (r1 - r0), m = (r0 + r1) / 2, rb = t * 0.29, g = rb * 0.62, c = w * 0.06;   // 深溝滾珠軸承：{ steel 內外圈與滾珠, cage 保持架 }
  const race = (a, b, s) => turned(s > 0 ? [[a, 0, 0], [b, 0, 0], [b, w * 0.24, 0], [b - g, w * 0.5, 0], [b, w * 0.76, 0], [b, w, 0], [a, w, 0]] : [[b, 0], [a, 0], [a, w * 0.24, 0], [a + g, w * 0.5, 0], [a, w * 0.76, 0], [a, w], [b, w]], c, { n: 32 });
  return { steel: merge(race(r0, r0 + t * 0.3, 1), race(r1 - t * 0.3, r1, -1), polar(new THREE.SphereGeometry(rb, 8, 6).translate(w / 2, 0, 0), balls, m)), cage: tube(m - t * 0.08, m + t * 0.08, w * 0.3, w * 0.7, 0, { n: 28 }) }; }
// 壓縮彈簧：兩端併圈並磨平；L = 自由長（要變長短用 scale.x），r = 平均半徑、w = 線半徑
export function spring(r, L, turns, w, { seg = 26, m = 10 } = {}) { const n = Math.round(turns * seg), P = [], e = 0.9 / turns, k = i => { const t = i / n, s = L - 2 * w * 0.7, h = 2 * w * 0.9; if (t < e) return t / e * h; if (t > 1 - e) return s - (1 - t) / e * h; return h + (t - e) / (1 - 2 * e) * (s - 2 * h); };
  for (let i = 0; i <= n; i++) { const a = i / seg * TAU; P.push(new THREE.Vector3(w * 0.7 + k(i), Math.cos(a) * r, Math.sin(a) * r)); }
  const g = merge(crease(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, w, m), 1.3), ...[P[0], P[n]].map(v => new THREE.SphereGeometry(w, m, 6).translate(v.x, v.y, v.z))), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) for (const [l, s] of [[0, -1], [L, 1]]) if ((p.getX(i) - l) * s > -1e-5) { p.setX(i, l); if (Math.abs(q.getX(i)) > 0.5) q.setXYZ(i, s, 0, 0); } return g; }
// 帶鍵槽的輪轂：外徑 R、孔 r、長 x0–x1、端面有止付螺絲
export const hub = (R, r, x0, x1) => merge(plate(circle(R, 0, 0, 48), x0, x1, { b: R * 0.05, seg: 2, holes: [keyed(r, r * 0.5, r * 0.24)] }), at(alongY(capScrew(r * 0.26)), (x0 + x1) / 2, R - r * 0.1, 0));
export const splineShaft = (r, x0, x1, n = 12) => plate(teeth(n, r * 0.86, r, 0.46, 0.56), x0, x1, { b: r * 0.09 });   // 花鍵軸段
export const snapRing = (r, x, w = 0.05) => { const a = 0.35; return merge(turned([[r * 0.94, x], [r * 1.16, x], [r * 1.16, x + w], [r * 0.94, x + w]], w * 0.15, { n: 40, a0: a, a1: TAU - a }), ...[a, -a].map(t => tube(r * 0.03, r * 0.13, x, x + w, 0.004, { n: 14 }).translate(0, r * 1.12 * Math.cos(t), r * 1.12 * Math.sin(t)))); };   // C 形扣環
// 輪子：rim 輪緣、hub 輪轂，中間為腹板（holes 個減重孔）或輪輻（spokes 支）
export function wheel({ R, w, rim = R * 0.14, hubR = R * 0.24, bore = R * 0.12, web = w * 0.3, holes = 0, spokes = 0, crown = 0 }) { const c = w * 0.06, ri = R - rim, m = w / 2;
  const parts = [turned([[ri, 0], [R, 0], [R + crown, m, 0], [R, w], [ri, w], [ri - rim * 0.3, m + web / 2, -0.03], [ri - rim * 0.3, m - web / 2, -0.03]], c, { n: 80 }), hub(hubR, bore, -w * 0.12, w * 1.12)];
  if (spokes) for (let i = 0; i < spokes; i++) parts.push(loft([[hubR * 0.8, 1.25], [lerp(hubR, ri, 0.35), 1], [ri + rim * 0.2, 0.86]].map(([r, k]) => ovalSec(w * 0.52 * k, R * 0.13 * k, 16).map(([x, z]) => [m + x, r, z]))).rotateX(i / spokes * TAU));
  else { const rm = (hubR + ri) / 2; parts.push(plate(circle(ri + rim * 0.1, 0, 0, 64), m - web / 2, m + web / 2, { b: 0, holes: [circle(bore * 1.05), ...holeRing(holes, rm, Math.min((ri - hubR) * 0.33, rm * Math.PI / Math.max(1, holes) * 0.62), Math.PI / 2, 24)] }));
    if (holes) for (let i = 0; i < holes; i++) parts.push(block(w * 0.62, ri - hubR + rim * 0.2, R * 0.035, 0.01, R * 0.008).translate(m, rm, 0).rotateX((i + 0.5) / holes * TAU)); }
  return merge(parts); }

// ==================== 鑄件：軸承座、底座、馬達 ====================
// 立式軸承座：原點在軸心，底面在 y = −h；bore 軸徑、Ro 外殼半徑、W 底寬（z）、d 厚（x）。{ cast, steel, cage }
export function pedestal({ h, bore = 0.2, Ro = bore * 2.6, W = 1.7, d = 0.55, foot = 0.16 }) {
  const y0 = -h + foot, wb = W * 0.36, L = h - foot, body = []; // 腰身：底寬 wb，切到外殼圓
  const ang = Math.acos(Math.min(1, Ro / Math.hypot(wb, L))) - Math.atan2(L, wb); body.push([-wb, y0], [wb, y0]); for (let i = 0; i <= 26; i++) { const t = ang + (Math.PI - 2 * ang) * i / 26; body.push([Math.cos(t) * Ro, Math.sin(t) * Ro]); }
  const wAt = y => lerp(wb, Math.cos(ang) * Ro, (y - y0) / (Math.sin(ang) * Ro - y0)), e = 0.13 * Math.min(1, W / 1.4), y1 = y0 + 0.14, y2 = -Ro * 1.16, tall = y2 - y1 > 0.35, rB = bore * 1.95, S = toShape(body);
  const win = tall ? poly([[-wAt(y1) + e, y1], [wAt(y1) - e, y1], [wAt(y2) - e, y2], [-wAt(y2) + e, y2]], 0.12) : null, cast = [plate(S, -d / 2, d / 2, { b: 0.035, seg: 2, holes: [circle(rB), ...(win ? [win] : [])] })];
  if (tall) { cast.push(plate(toShape([[-wAt(y1), y1 - 0.1], [wAt(y1), y1 - 0.1], [wAt(y2) * 0.98, y2 + 0.05], [-wAt(y2) * 0.98, y2 + 0.05]].map(([x, y]) => [x * 0.96, y])), -d * 0.11, d * 0.11, { b: 0 }), block(d * 0.72, y2 - y1 + 0.16, 0.1, 0.02, 0.02).translate(0, (y1 + y2) / 2, 0)); }
  cast.push(slab(rect(d * 2.1, foot, 0.04), -W / 2, W / 2, { b: 0.035, seg: 2 }).translate(0, -h + foot / 2, 0));                                                                       // 腳座
  for (const s of [-1, 1]) { cast.push(tube(0, 0.15, 0, 0.05, 0.015, { n: 18 }).rotateZ(Math.PI / 2).translate(d * 0.62, -h + foot, s * W * 0.4), tube(0, 0.15, 0, 0.05, 0.015, { n: 18 }).rotateZ(Math.PI / 2).translate(-d * 0.62, -h + foot, s * W * 0.4));
    cast.push(loft([[d * 0.05, 0], [d * 0.05, 1]].map(([x, k]) => k ? [[-0.05, y0 - 0.02, s * (wb - 0.05)], [0.05, y0 - 0.02, s * (wb - 0.05)], [0.05, y0 + 0.42, s * (wAt(y0 + 0.42) - 0.05)], [-0.05, y0 + 0.42, s * (wAt(y0 + 0.42) - 0.05)]] : [[-0.05, y0 - 0.02, s * W * 0.46], [0.05, y0 - 0.02, s * W * 0.46], [0.05, y0 + 0.03, s * W * 0.46], [-0.05, y0 + 0.03, s * W * 0.46]]))); }
  cast.push(tube(rB, Ro * 0.93, -d * 0.62, d * 0.62, 0.035, { n: 44 }));                                                                                                             // 外殼凸緣
  const steel = [], bl = bearing(bore, rB, d * 0.5, 9);
  for (const s of [1, -1]) { for (let i = 0; i < 4; i++) { const g = at(capScrew(0.075), d * 0.62, (rB + Ro * 0.93) / 2, 0).rotateX((i + 0.5) / 4 * TAU); steel.push(s > 0 ? g : flipX(g)); } steel.push(at(bl.steel, s > 0 ? d * 0.08 : -d * 0.58, 0, 0)); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) steel.push(alongY(bolt(0.15)).translate(x * d * 0.62, -h + foot + 0.05, z * W * 0.4));
  steel.push(alongY(merge(hexBody(0.05, 0, 0.06, false), turned([[0, 0.05], [0.025, 0.05], [0.025, 0.1], [0.036, 0.13], [0.018, 0.17], [0, 0.17]], 0.004, { n: 14 }))).translate(0, Ro - 0.01, 0));                                               // 黃油嘴
  return { cast: merge(cast), steel: merge(steel), cage: merge(at(bl.cage, d * 0.08, 0, 0), at(bl.cage, -d * 0.58, 0, 0)) }; }
// T 槽底座：長 L（x）、寬 W（z）、厚 h，頂面在 y = 0，下方有筋
export function bed(L, W, h = 0.28, slots = 3) { const p = [[-W / 2, -h, 0.05], [-W / 2, -h * 0.35], [-W / 2 + 0.05, 0]]; for (let i = 0; i < slots; i++) { const z = (i - (slots - 1) / 2) * W / (slots + 0.3), a = 0.045, b = 0.09, t = h * 0.26, u = h * 0.55; p.push([z - a, 0, 0.012], [z - a, -t, 0], [z - b, -t, 0], [z - b, -u, 0], [z + b, -u, 0], [z + b, -t, 0], [z + a, -t, 0], [z + a, 0, 0.012]); } p.push([W / 2 - 0.05, 0], [W / 2, -h * 0.35], [W / 2, -h, 0.05]); p.reverse();
  return plate(toShape(bevelPts(p, 0.025)), -L / 2, L / 2, { b: 0.025 }); }
// 墊高座：鑄鐵箱形，四面有凹窗；頂面 y = 0、底面 y = −h
export function riser(w, h, d, foot = 0.12) { const o = [], t = 0.09, f = (a, H) => poly([[-a / 2, -H + foot * 0.5], [a / 2, -H + foot * 0.5], [a / 2 * 0.94, 0], [-a / 2 * 0.94, 0]], 0.03), win = (a, H) => poly([[-a / 2 + 0.17, -H + foot + 0.12], [a / 2 - 0.17, -H + foot + 0.12], [a / 2 * 0.94 - 0.17, -0.17], [-a / 2 * 0.94 + 0.17, -0.17]], 0.1), big = h > 0.55;
  for (const s of [-1, 1]) { o.push(slab(f(w, h), s > 0 ? d / 2 - t : -d / 2, s > 0 ? d / 2 : -d / 2 + t, { b: 0.02, holes: big ? [win(w, h)] : [] }), plate(f(d, h), s > 0 ? w / 2 * 0.94 - t : -w / 2 * 0.94, s > 0 ? w / 2 * 0.94 : -w / 2 * 0.94 + t, { b: 0.02, holes: big ? [win(d, h)] : [] })); }
  o.push(block(w * 0.9, h - 0.1, d * 0.88, 0.03, 0.02).translate(0, -h / 2, 0), slab(rect(w + 0.1, 0.09, 0.03), -d / 2 - 0.05, d / 2 + 0.05, { b: 0.025 }).translate(0, -0.045, 0), slab(rect(w + 0.34, foot, 0.04), -d / 2 - 0.17, d / 2 + 0.17, { b: 0.03 }).translate(0, -h + foot / 2, 0));
  const b = []; for (const x of [-1, 1]) for (const z of [-1, 1]) b.push(alongY(bolt(0.13)).translate(x * (w / 2 + 0.07), -h + foot, z * (d / 2 + 0.06))); return { cast: merge(o), steel: merge(b) }; }
// 感應馬達：軸端面在 x = 0、機身往 −x；r 機身半徑、L 機身長、腳座底面 y = −H。{ body 機身, dark 風罩與接線盒蓋, steel 螺栓 }
export function motor({ r = 1, L = 2, H = r * 1.12 }) { const n = 36, body = [plate(teeth(n, r * 0.88, r, 0.3, 0.5, 1), -L * 0.84, -L * 0.14, { b: 0.01, fold: 0.4 })], steel = [], dark = [];
  body.push(turned([[0, -L * 0.16], [r * 1.01, -L * 0.16], [r * 1.01, -L * 0.07, -0.06], [r * 0.78, -L * 0.02, -0.05], [r * 0.46, 0, -0.04], [r * 0.46, 0.05], [r * 0.24, 0.05], [r * 0.24, -0.06], [0, -0.06]], 0.02, { n: 60 }), tube(0, r * 1.01, -L * 0.9, -L * 0.82, 0.03, { n: 60 }));
  for (let i = 0; i < 8; i++) body.push(loft([[r * 0.42, 0.045], [r * 0.95, -L * 0.055]].map(([q, x]) => [[-L * 0.12, q, -0.03], [x, q, -0.022], [x, q, 0.022], [-L * 0.12, q, 0.03]])).rotateX((i + 0.5) / 8 * TAU));
  steel.push(polar(at(bolt(0.13), -L * 0.05, 0, 0), 4, r * 0.86, Math.PI / 4), rod(r * 0.2, -0.2, 0.12, 0.02));
  dark.push(turned([[r * 0.3, -L * 0.88], [r * 0.99, -L * 0.88], [r * 0.99, -L * 1.0, -0.08], [r * 0.86, -L * 1.07, -0.08], [r * 0.3, -L * 1.07]], 0.02, { n: 56 }), ...[0.4, 0.62].map(k => tube(r * k, r * (k + 0.07), -L * 1.1, -L * 1.06, 0, { n: 32 })));
  for (const z of [-1, 1]) { body.push(slab(poly([[-L * 0.8, -H], [-L * 0.18, -H], [-L * 0.18, -H + 0.12], [-L * 0.24, -r * 0.45], [-L * 0.74, -r * 0.45], [-L * 0.8, -H + 0.12]], 0.04), z * r * 0.72 - 0.05, z * r * 0.72 + 0.05, { b: 0.02 }), block(L * 0.66, 0.13, r * 0.5, 0.03, 0.025).translate(-L * 0.49, -H + 0.065, z * r * 0.86));
    for (const x of [-L * 0.7, -L * 0.28]) steel.push(alongY(bolt(0.13)).translate(x, -H + 0.13, z * r * 0.96)); }
  body.push(block(L * 0.36, r * 0.3, r * 0.72, 0.05, 0.03).translate(-L * 0.5, r * 1.1, 0)); dark.push(block(L * 0.38, 0.09, r * 0.78, 0.04, 0.03).translate(-L * 0.5, r * 1.29, 0), at(alongZ(merge(rod(0.1, 0, 0.16), hexBody(0.11, 0.1, 0.22, true, 0))), -L * 0.5, r * 1.1, r * 0.34));
  for (const x of [-1, 1]) for (const z of [-1, 1]) steel.push(alongY(capScrew(0.05)).translate(-L * 0.5 + x * L * 0.155, r * 1.29 + 0.045, z * r * 0.31));
  return { body: merge(body), dark: merge(dark), steel: merge(steel) }; }
// 凸緣聯軸器：{ paint 兩片凸緣, steel 螺栓 }，中心在 x = 0
export const coupling = (R, r, w = R * 0.95) => ({ paint: merge([1, -1].map(s => { const g = turned([[r, 0.012], [R, 0.012], [R, w * 0.24], [R * 0.56, w * 0.24, -0.04], [R * 0.52, w * 0.5], [r, w * 0.5]], 0.02); return s > 0 ? g : flipX(g); })), steel: merge(polar(at(bolt(R * 0.2), w * 0.24, 0, 0), 6, R * 0.77), polar(flipX(at(nut(R * 0.2), w * 0.24, 0, 0)), 6, R * 0.77)) });

// ==================== 桿件、踏板、管路 ====================
// 鍛造連桿臂（xy 平面、軸沿 z）：從 (0,0) 到 (0,L)，兩端圓頭 r0、r1，中間凹下
export function arm(L, r0, r1, t, { b0 = r0 * 0.5, b1 = r1 * 0.5 } = {}) { const k = (r0 + r1) * 0.55, n = L > k * 2.2 ? poly([[-lerp(r0, r1, 0.25) * 0.5, r0 * 1.25], [lerp(r0, r1, 0.25) * 0.5, r0 * 1.25], [lerp(r0, r1, 0.8) * 0.5, L - r1 * 1.3], [-lerp(r0, r1, 0.8) * 0.5, L - r1 * 1.3]], 0.03) : null, o = tangentPlate(r0 * 0.86, r1 * 0.86, L), H = [circle(b0, 0, 0, 24), circle(b1, 0, L, 24)];
  return merge(slab(o, -t * 0.36, t * 0.36, { b: t * 0.08, seg: 2, holes: [...H, ...(n ? [n] : [])] }), n ? slab(tangentPlate(r0 * 0.7, r1 * 0.7, L), -t * 0.12, t * 0.12, { b: 0, holes: H }) : null, alongZ(tube(b0, r0, -t / 2, t / 2, t * 0.07, { n: 36 })), at(alongZ(tube(b1, r1, -t / 2, t / 2, t * 0.07, { n: 36 })), 0, L, 0)); }
// U 形接頭：銷孔在原點（銷沿 z），叉往 +y 接到半徑 r 的拉桿；{ paint 叉, steel 銷與鎖緊螺帽 }
export function clevis(r, gap) { const t = r * 0.7, w = r * 1.9, l = r * 4.2, c = z => slab(poly([[-w, 0], [-w * 0.7, -w * 0.72], [0, -w], [w * 0.7, -w * 0.72], [w, 0], [w * 0.9, l], [-w * 0.9, l]], w * 0.3), z - t / 2, z + t / 2, { b: t * 0.16, holes: [circle(r * 0.8, 0, 0, 20)] }), z = gap / 2 + t / 2;
  return { paint: merge(c(z), c(-z), slab(rect(w * 1.8, r * 1.6, r * 0.3), -gap / 2 - t, gap / 2 + t, { b: t * 0.16 }).translate(0, l, 0), alongY(rod(r * 1.35, 0, r * 1.4, r * 0.1)).translate(0, l + r * 0.6, 0)), steel: merge(alongZ(pin(r * 1.5, gap + 2 * t)), alongY(hexBody(r * 1.6, 0, r * 1.2, true, 0)).translate(0, l + r * 2.1, 0)) }; }
// 踏板板面：中心在原點、板面法線 +y、寬 w（z）、長 l（x）；{ plate 鋼板, pad 防滑橡膠 }
export const footPad = (l, w, t = 0.1) => ({ plate: merge(alongY(plate(rect(w, l, 0.1), -t / 2, t / 2, { b: t * 0.2 })), alongY(plate(rect(w * 0.5, l * 0.5, 0.06), -t * 1.3, -t * 0.4, { b: t * 0.2 }))), pad: merge(alongY(plate(rect(w * 0.9, l * 0.9, 0.08), t * 0.42, t * 0.8, { b: t * 0.1 })), ...Array.from({ length: 6 }, (_, i) => block(l * 0.075, t * 0.5, w * 0.8, 0.014, 0.014).translate((i - 2.5) * l * 0.145, t * 0.95, 0))) });
// 硬管＋兩端管接頭螺帽；pts = 路徑，{ pipe, steel }
export function pipe(pts, r, n = 48) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), end = (t, s) => { const p = c.getPointAt(t), d = c.getTangentAt(t).multiplyScalar(s), g = merge(hexBody(r * 1.9, 0, r * 2.6, true, 0), rod(r * 1.45, -r * 1.4, 0, r * 0.15, { n: 24 })); return g.applyMatrix4(M4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d), new THREE.Vector3(1, 1, 1))); }; return { pipe: tubeAlong(pts, r, n, 12), steel: merge(end(0, 1), end(1, -1)) }; }

// ==================== 摩擦與煞車 ====================
// 來令片：分塊（溝槽）的摩擦環
export const lining = (r0, r1, x0, x1, n = 12, gap = 0.05) => polar(turned([[r0, x0], [r1, x0], [r1, x1], [r0, x1]], Math.min(0.012, (x1 - x0) * 0.2), { n: 84, a0: gap / 2, a1: TAU / n - gap / 2 }), n);
// 齒片：外齒（卡外筒）或內齒（套花鍵軸）的薄片
export const discPlate = (r0, r1, x0, x1, { out = 0, inn = 0, n = 24, holes = [], b = 0.012 } = {}) => plate(out ? teeth(n, r1, r1 + out, 0.42, 0.5) : circle(r1, 0, 0, 72), x0, x1, { b, holes: [inn ? teeth(n, r0 - inn, r0, 0.44, 0.5) : circle(r0, 0, 0, 48), ...holes] });
// 離合器外筒：外圈加強肋、內側滑槽（n 齒，槽深 slot），x0 端封閉到 rIn，x1 端有凸緣
export function basket({ R, t = 0.18, x0, x1, rIn = 0.2, wall = 0.18, slot = 0.1, n = 24, lip = 0.16 }) { return merge(plate(circle(R + t, 0, 0, 96), x0 + wall * 0.5, x1, { b: 0.02, holes: [teeth(n, R - slot, R, 0.5, 0.44)] }), turned([[rIn, x0 - 0.12], [rIn + 0.3, x0 - 0.12], [rIn + 0.38, x0, -0.05], [R + t * 0.5, x0, 0.05], [R + t, x0 + 0.06], [R + t, x0 + wall], [rIn, x0 + wall]], 0.02, { n: 96 }), turned([[R, x1 - 0.14], [R + t + lip, x1 - 0.14], [R + t + lip, x1], [R, x1]], 0.025, { n: 96 })); }
// 煞車鼓：外圈散熱肋、腹板與輪轂；開口朝 +x
export function drum({ R, w, t = R * 0.09, ribs = 4, hubR = R * 0.32, bore = R * 0.16, bolts = 5 }) { const p = [[R - t, w]], q = w * 0.62; p.push([R + t * 0.9, w], [R + t * 0.9, w * 0.88], [R, w * 0.86]); for (let i = ribs - 1; i >= 0; i--) { const x = w * 0.16 + (i + 0.5) * q / ribs; p.push([R, x + q / ribs * 0.26, 0.008], [R + t * 0.8, x + q / ribs * 0.17, 0.01], [R + t * 0.8, x - q / ribs * 0.17, 0.01], [R, x - q / ribs * 0.26, 0.008]); } p.push([R, w * 0.1, -0.06], [R - t * 1.6, 0, -0.06], [hubR, w * 0.03], [hubR, -w * 0.12], [bore, -w * 0.12], [bore, w * 0.16], [R - t * 1.8, w * 0.16, -0.05], [R - t, w * 0.24, -0.04]);
  return { cast: turned(p, 0.02, { n: 80 }), steel: polar(flipX(at(bolt(R * 0.09), 0, 0, 0)), bolts, (hubR + R * 0.62) / 2) }; }
// 煞車蹄：貼著半徑 R 外側（外抱式）的弧形蹄片，中心在 +y；{ cast 蹄, lining 來令 }
export function shoe(R, w, half = 0.55, t = 0.1) { const o = { n: 90, a0: -half, a1: half }, x0 = -w / 2, x1 = w / 2; return { lining: turned([[R, x0 + 0.03], [R + t, x0 + 0.03], [R + t, x1 - 0.03], [R, x1 - 0.03]], 0.012, { n: 90, a0: -half * 0.94, a1: half * 0.94 }), cast: merge(turned([[R + t, x0], [R + t * 1.9, x0], [R + t * 1.9, x1], [R + t, x1]], 0.02, o), ...[-0.24, 0.24].map(k => plate(poly([[-R * Math.sin(half) * 0.86, R * Math.cos(half * 0.86) + t * 1.3], [R * Math.sin(half) * 0.86, R * Math.cos(half * 0.86) + t * 1.3], [t * 1.3, R + t * 4.9], [-t * 1.3, R + t * 4.9]], 0.09), k * w - 0.04, k * w + 0.04, { b: 0.015, holes: [] })), tube(0, t * 1.25, -w * 0.34, w * 0.34, 0.02, { n: 28 }).translate(0, R + t * 4, 0)) }; }
// 通風碟盤：兩片摩擦環＋彎曲葉片＋帽形輪轂（帽往 +x 凸）；{ cast, steel }
export function ventDisc({ R, ri = R * 0.58, w = R * 0.14, hat = R * 0.3, bolts = 5, vanes = 36, drilled = 0 }) { const f = w * 0.32, h = [circle(ri, 0, 0, 72)]; for (let k = 0; k < drilled; k++) for (const u of [0.2, 0.5, 0.8]) h.push(circle(R * 0.016, Math.cos((k + u * 0.6) / drilled * TAU) * lerp(ri, R, u), Math.sin((k + u * 0.6) / drilled * TAU) * lerp(ri, R, u), 10));
  const ring = (a, b) => plate(circle(R, 0, 0, 96), a, b, { b: w * 0.05, holes: h }), v = loft(Array.from({ length: 6 }, (_, i) => { const u = i / 5, r = lerp(ri * 1.03, R * 0.985, u), a = u * 0.16, s = R * 0.011; return [[f * 0.9, r * Math.cos(a) - s * Math.sin(a), r * Math.sin(a) - s], [w - f * 0.9, r * Math.cos(a), r * Math.sin(a) - s], [w - f * 0.9, r * Math.cos(a), r * Math.sin(a) + s], [f * 0.9, r * Math.cos(a), r * Math.sin(a) + s]]; })), rh = ri * 0.86, t = w * 0.35;
  return { cast: merge(ring(0, f), ring(w - f, w), polar(v, vanes), turned([[ri * 1.04, w - f], [ri * 1.04, w], [rh, w, -0.03], [rh, hat, -0.04], [rh - t, hat], [rh - t, w * 0.9], [rh - t, w - f]], 0.012, { n: 80 }), plate(circle(rh - t * 0.2, 0, 0, 72), hat - t, hat, { b: 0.01, holes: [circle(R * 0.2, 0, 0, 40), ...holeRing(bolts, R * 0.34, R * 0.035, 0.3, 20)] })), steel: polar(at(nut(R * 0.065, 0.8), hat, 0, 0), bolts, R * 0.34, -0.3) }; }
// 浮動式卡鉗：跨在半徑 R、厚 w 的碟盤外緣，中心朝 +y，活塞在 −x 側；{ paint 本體, steel 螺栓與導銷, dark 防塵套, pad 來令, back 背板 }
export function caliper({ R, w, half = 0.5, g = w * 0.35 }) { const t = R * 0.13, r0 = R * 0.6, r1 = R * 1.05, tp = R * 0.055, sec = (a, b, k, o) => turned([[a, o[0]], [b, o[0]], [b, o[1]], [a, o[1]]], 0.02, { n: 90, a0: -half * k, a1: half * k }), xi = -g - tp * 1.6, xo = w + g + tp * 1.6, rp = R * 0.17, ym = (r0 + R) / 2 + R * 0.02;
  const side = (x0, x1, hs) => plate(toShape(bevelPts([...arcPts(r1, half * 0.98, -half * 0.98, 12), ...arcPts(r0, -half * 0.72, half * 0.72, 8)], 0.02)), x0, x1, { b: R * 0.018, seg: 2, holes: hs });
  const paint = [side(xi - t, xi, []), side(xo, xo + t * 0.8, []), sec(r1 - R * 0.02, r1 + t * 0.7, 0.98, [xi - t, xi + tp]), sec(r1 - R * 0.02, r1 + t * 0.7, 0.98, [xo - tp, xo + t * 0.8]), ...[-0.72, 0, 0.72].map(k => sec(r1 + t * 0.02, r1 + t * 0.66, 0.24, [xi, xo]).rotateX(k * half)), turned([[0, xi - t * 2.6], [rp * 0.95, xi - t * 2.6], [rp * 1.3, xi - t * 2.2], [rp * 1.3, xi - t * 0.5], [0, xi - t * 0.5]], 0.03).translate(0, ym, 0), at(rod(R * 0.05, xi - t * 3.1, xi - t * 2.4, 0.01), 0, ym + rp * 0.4, 0)];
  const ear = s => { const a = s * half * 1.12, y = Math.cos(a) * R * 0.86, z = Math.sin(a) * R * 0.86; return { p: at(merge(tube(R * 0.03, R * 0.075, xi - t, xi, 0.012, { n: 28 }), block(t, R * 0.12, R * 0.16, 0.02, 0.02).translate(xi - t / 2, 0, -s * R * 0.09)), 0, y, z), s: at(merge(flipX(at(bolt(R * 0.055), 0, 0, 0)).translate(xi - t, 0, 0), rod(R * 0.028, xi - t, w * 0.4, 0.004, { n: 20 })), 0, y, z), d: at(turned([[R * 0.028, xi], ...[0, 1, 2, 3].flatMap(i => [[R * 0.06, xi + (i + 0.2) * tp * 0.7, 0], [R * 0.045, xi + (i + 0.7) * tp * 0.7, 0]]), [R * 0.028, xi + 4 * tp * 0.7]], 0, { n: 24 }), 0, y, z) }; }, e = [ear(1), ear(-1)];
  const pad = (a, b) => turned([[r0 * 1.06, a], [R * 0.98, a], [R * 0.98, b], [r0 * 1.06, b]], 0.01, { n: 90, a0: -half * 0.68, a1: half * 0.68 });
  return { paint: merge(paint, e.map(x => x.p)), steel: merge(e.map(x => x.s), at(flipX(merge(hexBody(R * 0.035, 0, R * 0.05, false), rod(R * 0.017, 0, R * 0.12, 0.004, { n: 14 }))), xi - t, ym + R * 0.12, R * 0.27)), dark: merge(e.map(x => x.d)), pad: merge(pad(-g, -0.004), pad(w + 0.004, w + g)), back: merge(pad(xi, -g), pad(w + g, xo)), piston: at(tube(rp * 0.6, rp, xi - t * 0.6, xi, 0.012), 0, ym, 0) }; }
const arcPts = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n); return [Math.sin(t) * r, Math.cos(t) * r, 0]; });
// 鑄鐵砝碼（槽碼）：底面 y = 0、半徑 r、高 h，頂面有凹環與提把；{ cast, steel }
export function weight(r, h) { return { cast: alongY(turned([[0, 0], [r * 0.93, 0], [r, h * 0.08, 0], [r, h * 0.86], [r * 0.95, h], [r * 0.8, h], [r * 0.74, h * 0.92, -0.02], [r * 0.44, h * 0.92, -0.02], [r * 0.38, h], [0, h]], r * 0.03)), steel: merge(alongY(shaft([[r * 0.12, h * 0.2], [r * 0.09, r * 0.35]], { x: h, c: r * 0.02, n: 20 })), new THREE.TorusGeometry(r * 0.24, r * 0.065, 12, 32).translate(0, h * 1.2 + r * 0.55, 0)) }; }

// ==================== 車輪與小曳引機 ====================
// 農用胎：軸沿 x、置中；lugs 對人字胎紋、lh 花紋高；{ tyre, rim }
export function agTyre({ r, w, lugs = 16, lh = r * 0.055, rim = r * 0.52, n = 72, seg = 6 }) { const c = r - lh, a = w / 2, prof = [[rim, -a * 0.66], [rim + (c - rim) * 0.2, -a * 0.86], [lerp(rim, c, 0.55), -a], [lerp(rim, c, 0.86), -a * 0.94], [c * 0.985, -a * 0.72], [c, 0], [c * 0.985, a * 0.72], [lerp(rim, c, 0.86), a * 0.94], [lerp(rim, c, 0.55), a], [rim + (c - rim) * 0.2, a * 0.86], [rim, a * 0.66]].map(([q, x]) => [q, x, 0]);
  const top = x => c - (Math.abs(x) / a) ** 3 * (c - rim) * 0.12, L = s => loft(Array.from({ length: seg + 1 }, (_, i) => { const u = i / seg, x = s * lerp(-0.06, 0.97, u) * a, t = u ** 1.1 * TAU / lugs * 0.86, wd = r * lerp(0.034, 0.046, u), b = top(x) - lh * 0.4, h = top(x) + lh * (u > 0.95 ? 0.45 : 1); return [[b, -wd * 1.35], [h, -wd], [h, wd], [b, wd * 1.35]].map(([q, y]) => { const f = t + y / q; return [x, q * Math.cos(f), q * Math.sin(f)]; }); }), { fold: 0.5 });
  const hb = rim * 0.98; return { tyre: merge(turned(n < 50 ? prof.filter((_, i) => i % 5 !== 1) : prof, 0, { n, fold: 0.9 }), polar(L(1), lugs), polar(L(-1), lugs, 0, TAU / lugs / 2)), rim: merge(turned([[hb, -a * 0.72], [hb * 1.09, -a * 0.72], [hb * 1.09, -a * 0.64], [hb, -a * 0.5], [hb, a * 0.5], [hb * 1.09, a * 0.64], [hb * 1.09, a * 0.72], [hb, a * 0.72], [hb * 0.94, a * 0.5], [hb * 0.9, a * 0.12], [hb * 0.62, a * 0.2, -0.03], [hb * 0.55, a * 0.36, -0.02], [hb * 0.2, a * 0.36], [hb * 0.2, a * 0.2], [hb * 0.5, a * 0.2], [hb * 0.58, a * 0.04], [hb * 0.88, -a * 0.04], [hb * 0.94, -a * 0.5]], hb * 0.02, { n: Math.round(n * 0.8) }), polar(n < 50 ? tube(0, hb * 0.1, a * 0.3, a * 0.36 + hb * 0.08, hb * 0.02, { n: 6 }) : at(bolt(hb * 0.12), a * 0.36, 0, 0), 6, hb * 0.38), rod(hb * 0.17, a * 0.1, a * 0.62, hb * 0.03)) }; }
// 小曳引機（車頭朝 −x、兩輪落地面 y = 0、寬度中心 z = 0）：後輪半徑 R，{ paint, dark, seat, steel, wheels: [{ x, y, z, r, tyre, rim }] }
export function miniTractor(R = 0.45) { const k = R / 0.45, q = g => g.scale(k, k, k), hood = slab(poly([[-0.98, 0.42], [-0.08, 0.42], [-0.08, 0.86], [-0.5, 0.85], [-0.9, 0.8], [-0.99, 0.72]], 0.07), -0.16, 0.16, { b: 0.055, seg: 4, fold: 1 }), F = s => turned([[0.475, s > 0 ? 0.17 : -0.4], [0.5, s > 0 ? 0.17 : -0.4], [0.5, s > 0 ? 0.4 : -0.17], [0.475, s > 0 ? 0.4 : -0.17]], 0.008, { n: 72, a0: -0.75, a1: 1.05 }).rotateY(-Math.PI / 2).translate(0.42, 0.45, 0);
  const fender = s => merge(F(s), slab(toShape([...Array.from({ length: 15 }, (_, i) => { const t = lerp(-0.75, 1.05, i / 14); return [0.42 - Math.sin(t) * 0.49, 0.45 + Math.cos(t) * 0.49]; }), [0.1, 0.52], [0.62, 0.6]]), s * 0.17 - 0.012, s * 0.17 + 0.012, { b: 0.005 }));
  const paint = merge(hood, fender(1), fender(-1), slab(poly([[-0.1, 0.44], [0.1, 0.44], [0.1, 0.9], [-0.1, 0.9]], 0.05), -0.13, 0.13, { b: 0.04, seg: 2 }));
  const dark = merge(block(0.62, 0.2, 0.22, 0.03, 0.02).translate(-0.5, 0.36, 0), block(0.1, 0.14, 0.26, 0.02, 0.02).translate(-0.9, 0.36, 0), at(rod(0.085, 0, 0.1), -0.6, 0.36, 0), block(0.7, 0.24, 0.2, 0.05, 0.04).translate(0.18, 0.42, 0), alongZ(rod(0.075, -0.3, 0.3)).translate(0.42, 0.45, 0), ...Array.from({ length: 6 }, (_, i) => block(0.02, 0.02, 0.13, 0.006, 0.004).translate(-0.985, 0.49 + i * 0.038, 0)), ...[-1, 1].flatMap(s => [0, 1, 2, 3].map(i => block(0.075, 0.02, 0.012, 0.004, 0.003).translate(-0.7 + i * 0.12, 0.66, s * 0.161))), block(0.34, 0.04, 0.64, 0.015, 0.01).translate(0.02, 0.34, 0));
  const steel = merge(alongY(shaft([[0.022, 0.16], [0.036, 0.2], [0.022, 0.1]], { c: 0.006, n: 20 })).translate(-0.52, 0.84, 0.06), alongZ(rod(0.035, -0.3, 0.3, 0.008)).translate(-0.72, 0.25, 0), block(0.08, 0.14, 0.1, 0.02, 0.015).translate(-0.72, 0.32, 0), ...[-1, 1].map(s => at(turned([[0, 0], [0.045, 0], [0.05, 0.02], [0.03, 0.06], [0, 0.06]], 0.006, { n: 20 }).rotateY(Math.PI), -0.98, 0.62, s * 0.115)), tubeAlong([[0.06, 0.88, 0], [0.16, 1.0, 0]], 0.012, 4, 8));
  const seat = merge(slab(poly([[0.36, 0.74], [0.66, 0.74], [0.72, 1.02], [0.66, 1.03], [0.6, 0.81], [0.36, 0.8]], 0.025), -0.13, 0.13, { b: 0.03, seg: 3 }), at(alongY(spring(0.04, 0.12, 3, 0.012)), 0.5, 0.62, 0), new THREE.TorusGeometry(0.115, 0.014, 10, 32).rotateX(Math.PI / 2).rotateZ(-0.7).translate(0.165, 1.005, 0));
  const big = agTyre({ r: 0.45, w: 0.2, lugs: 14, n: 40, seg: 3 }), small = agTyre({ r: 0.24, w: 0.13, lugs: 11, n: 30, seg: 2 }), W = (t, x, r, z) => { const s = z > 0 ? 1 : -1, f = g => { const o = g.clone(); if (s < 0) o.rotateY(Math.PI); return q(o.rotateY(-Math.PI / 2)); }; return { x: x * k, y: r * k, z: z * k, r: r * k, tyre: f(t.tyre), rim: f(t.rim) }; };
  return { paint: q(paint), dark: q(dark), seat: q(seat), steel: q(steel), wheels: [W(big, 0.42, 0.45, 0.3), W(big, 0.42, 0.45, -0.3), W(small, -0.72, 0.24, 0.31), W(small, -0.72, 0.24, -0.31)] }; }

// ==================== 地面 ====================
const n3 = (x, y, z) => { const h = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (c) => lerp(lerp(h(i, j, c), h(i + 1, j, c), u), lerp(h(i, j + 1, c), h(i + 1, j + 1, c), u), v); return lerp(m(k), m(k + 1), w) * 2 - 1; };
export const pebble = (r, seed = 1, fine = 1) => { const g = new THREE.IcosahedronGeometry(r, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.26 * n3(x / r * 1.3 + seed * 7, y / r * 1.3, z / r * 1.3); p.setXYZ(i, x * k, y * k * 0.78, z * k); } return crease(g, 0.5); };   // 碎石、土粒
// 土壤塊：頂面 y = 0（可給 top(x, z) 高度），側面是不平整的切口；{ soil, crumbs 土粒, stones 小石 }
export function soil({ L, W, D, top = () => 0, rough = 0.05, nx = 60, nz = 22, ny = 6, crumbs = 46, seed = 3 }) { const R = rng(seed), pos = [], quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const P = (u, v, w) => { const y0 = top((u - 0.5) * L, (w - 0.5) * W), y = lerp(-D, y0, v), eg = v < 1 ? 1 : 0.25, x = (u - 0.5) * L, z = (w - 0.5) * W, sx = u === 0 ? -1 : u === 1 ? 1 : 0, sz = w === 0 ? -1 : w === 1 ? 1 : 0, a = n3(x * 2.1 + 5, y * 3.1, z * 2.1) * 0.65 + n3(x * 6, y * 7 + 3, z * 6) * 0.35; return [x + sx * a * rough * 2.4 * eg, y + (v === 1 ? (n3(x * 3.2, 9, z * 3.2) * 0.6 + n3(x * 9, 4, z * 9) * 0.4) * rough * 0.7 : v === 0 ? a * rough : 0), z + sz * a * rough * 2.4 * eg]; };
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const u = i / nx, U = (i + 1) / nx, w = k / nz, Z = (k + 1) / nz; quad(P(u, 1, w), P(u, 1, Z), P(U, 1, Z), P(U, 1, w)); quad(P(u, 0, w), P(U, 0, w), P(U, 0, Z), P(u, 0, Z)); }
  for (let j = 0; j < ny; j++) { const v = j / ny, Y = (j + 1) / ny; for (let i = 0; i < nx; i++) { const u = i / nx, U = (i + 1) / nx; quad(P(u, v, 1), P(U, v, 1), P(U, Y, 1), P(u, Y, 1)); quad(P(u, v, 0), P(u, Y, 0), P(U, Y, 0), P(U, v, 0)); } for (let k = 0; k < nz; k++) { const w = k / nz, Z = (k + 1) / nz; quad(P(1, v, w), P(1, Y, w), P(1, Y, Z), P(1, v, Z)); quad(P(0, v, w), P(0, v, Z), P(0, Y, Z), P(0, Y, w)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const C = [], S = []; for (let i = 0; i < crumbs; i++) { const s = 0.02 + R() * R() * 0.06, u = R() - 0.5, front = R() < 0.6, x = u * L * 0.98, z = front ? W / 2 * (0.86 + R() * 0.12) : (R() - 0.5) * W * 0.96; C.push(pebble(s * (0.6 + rough * 9), i + 1).rotateY(R() * 6).translate(x, top(x, z) + s * 0.4, z)); }
  for (let i = 0; i < crumbs / 3; i++) { const s = 0.03 + R() * 0.05; S.push(pebble(s * (0.6 + rough * 9), i + 60).rotateY(R() * 6).translate((R() - 0.5) * L * 0.95, -D * (0.2 + R() * 0.7), W / 2 - s * 0.3)); }
  return { soil: crease(g, 0.8), crumbs: C.length ? merge(C) : null, stones: S.length ? merge(S) : null }; }
// 路面塊：瀝青面層＋碎石底層，切口看得到粒料；頂面 y = 0；{ top 面層, base 底層, stones 粒料, line 標線 }
export function road({ L, W, t = 0.1, base = 0.16, stones = 120, dash = 0, seed = 5 }) { const R = rng(seed), a = soil({ L, W, D: t, rough: 0.012, nx: Math.round(L * 10), nz: 4, ny: 2, crumbs: 0 }), b = soil({ L: L * 0.995, W: W * 1.05, D: base, rough: 0.04, nx: Math.round(L * 9), nz: 4, ny: 4, crumbs: 0 }), S = []; for (let i = 0; i < stones; i++) { const s = 0.025 + R() * 0.045, end = R() < 0.14; S.push(pebble(s, i % 9 + 1, 0).rotateY(R() * 6).translate(end ? L / 2 : (R() - 0.5) * L * 0.98, -t - base * (0.12 + R() * 0.8), end ? (R() - 0.5) * W : W * 0.525)); }
  const D = []; if (dash) for (let i = 0; i < Math.floor(L / dash); i++) D.push(block(dash * 0.5, 0.012, 0.07, 0.004, 0.003).translate((i + 0.5) * dash - L / 2, 0.012, 0)); return { top: a.soil, base: b.soil.translate(0, -t + 0.005, 0), stones: merge(S), line: D.length ? merge(D) : null }; }
