// 原理圖鑑｜汽車頁程序零件的輕量幾何（三角形少，整車一起畫才跑得動）。需要細緻倒角的件用 part-geo.js（PG）。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1360';
export const merge = PG.merge;
const V = p => new THREE.Vector3(...p), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// 沿 z 的圓柱：r0 在 z0 端、r1 在 z1 端
export const cyZ = (r, z0, z1, x = 0, y = 0, n = 20, r1 = r, open = false) => new THREE.CylinderGeometry(r1, r, z1 - z0, n, 1, open).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2);
export const cyX = (r, x0, x1, y = 0, z = 0, n = 20, r1 = r, open = false) => new THREE.CylinderGeometry(r1, r, x1 - x0, n, 1, open).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, z);
export const cyY = (r, y0, y1, x = 0, z = 0, n = 20, r1 = r, open = false) => new THREE.CylinderGeometry(r1, r, y1 - y0, n, 1, open).translate(x, (y0 + y1) / 2, z);
// 把 +y 轉到 dir、原點移到 p
export const aim = (g, p, dir) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, V(dir).normalize())).translate(...p);
export const seg = (a, b, r, n = 12, r1 = r) => { const A = V(a), d = V(b).sub(A), L = d.length(); return aim(new THREE.CylinderGeometry(r1, r, L, n).translate(0, L / 2, 0), a, d.toArray()); };
// 圓滑管路（端面用小圓片封住）
export const pipe = (pts, r, n = 20, m = 8, tension = 0.5) => { const c = new THREE.CatmullRomCurve3(pts.map(V), false, 'catmullrom', tension), cap = t => { const p = c.getPointAt(t), d = c.getTangentAt(t).multiplyScalar(t ? 1 : -1); return aim(new THREE.CircleGeometry(r, m).rotateX(-Math.PI / 2), p.toArray(), d.toArray()); }; return merge(new THREE.TubeGeometry(c, n, r, m), cap(0), cap(1)); };
// 六角螺栓頭：座面在 p、朝 dir；d = 對邊
export const hex = (p, dir, d = 0.1, h = d * 0.6) => { const g = new THREE.CylinderGeometry(d * 0.58, d * 0.58, h, 6, 1).translate(0, h / 2, 0).toNonIndexed(); g.computeVertexNormals(); return aim(g, p, dir); };
// 法蘭：圓盤＋螺栓（dir 為管子方向）
export const flange = (p, dir, R, t = 0.07, nb = 0, n = 18) => { const g = [new THREE.CylinderGeometry(R, R, t, n).translate(0, t / 2, 0)]; for (let i = 0; i < nb; i++) { const a = i / nb * Math.PI * 2; g.push(hex([Math.cos(a) * R * 0.76, t, Math.sin(a) * R * 0.76], [0, 1, 0], R * 0.22)); } return aim(merge(g), p, dir); };
// 折線輪廓沿 z 拉伸（r：圓角、b：前後倒角）
export const ext = (pts, z0, z1, { r = 0.05, b = 0.02, holes } = {}) => PG.slab(PG.poly(pts, r), z0, z1, { b, holes });
// 車削件沿 z：pts = [[半徑, z], …]
export const lathe = (pts, n = 24, c = 0.012, o = {}) => PG.alongZ(PG.turned(pts, c, { n, ...o }));
// 皮帶／鏈條路徑：pulleys = [{ x, y, r, s }]，s = +1 輪子在行進方向左側（逆時針繞）、−1 在右側。回傳 { pts, len, at(u) }
export function loopPath(P, da = 0.2) {
  const n = P.length, T = P.map((a, i) => { const b = P[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), th = Math.atan2(dy, dx) - Math.asin((b.r * b.s - a.r * a.s) / L); return th; });
  const pts = []; P.forEach((c, i) => { const t0 = T[(i + n - 1) % n]; let d = T[i] - t0; const s = c.s; while (d * s < 0) d += s * Math.PI * 2; while (d * s > Math.PI * 2) d -= s * Math.PI * 2;
    const k = Math.max(1, Math.ceil(Math.abs(d) / da)); for (let j = 0; j <= k; j++) { const t = t0 + d * j / k; pts.push([c.x + Math.sin(t) * c.r * s, c.y - Math.cos(t) * c.r * s]); } });
  const S = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; S.push(S[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = S[pts.length];
  return { pts, len, at(u) { u = ((u % len) + len) % len; let lo = 0, hi = pts.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; S[m] <= u ? lo = m : hi = m; } const a = pts[lo], b = pts[(lo + 1) % pts.length], k = (u - S[lo]) / (S[lo + 1] - S[lo] || 1); return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; } };
}
// 平皮帶：沿 loopPath 的封閉帶子（厚 t、寬 z0–z1）
export function beltGeo(path, z0, z1, t = 0.05) { const p = path.pts, n = p.length, P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  const nr = p.map((c, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = p[i], b = p[j], A = [a[0] + nr[i][0] * t, a[1] + nr[i][1] * t], B = [b[0] + nr[j][0] * t, b[1] + nr[j][1] * t];
    q([...A, z0], [...B, z0], [...B, z1], [...A, z1]); q([...b, z0], [...a, z0], [...a, z1], [...b, z1]); q([...a, z1], [...A, z1], [...B, z1], [...b, z1]); q([...A, z0], [...a, z0], [...b, z0], [...B, z0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return PG.crease(g, 0.5); }
