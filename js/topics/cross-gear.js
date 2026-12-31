// 原理圖鑑｜Corolla Cross 變速驅動的齒輪：斜齒漸開線、可指定轉位（含內齒），任意中心距都咬得準
// 單位跟著模數 m（端面模數）；齒輪軸沿 z。外齒：第 0 齒的中心線在 +x；內齒：第 0「齒槽」的中心線在 +x。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1480';
const A = 20 * Math.PI / 180, inv = a => Math.tan(a) - a, TAU = Math.PI * 2;
// 齒形參數：ra 齒頂、rf 齒根（內齒：ra 較小、rf 較大）；bl = 每側齒隙（m 的倍數）
export const spec = (m, z, x = 0, o = {}) => ({ m, z, x, r: m * z / 2, rb: m * z / 2 * Math.cos(A), ra: o.ra ?? m * (z / 2 + 1 + x), rf: o.rf ?? m * (z / 2 - 1.25 + x), inner: !!o.inner, bl: o.bl ?? 0.02 });
const half = (g, R) => Math.PI / (2 * g.z) + 2 * g.x * Math.tan(A) / g.z + inv(A) - inv(Math.acos(Math.min(1, g.rb / R))) + (g.inner ? 1 : -1) * g.bl * g.m / g.r;
// 一圈輪廓 [[r, 角度], …]，逆時針
export function outline(g, n = 3) {
  const { z, ra, rf, rb } = g, p = [], pitch = Math.PI / z, r0 = Math.max(rb, g.inner ? ra : rf), r1 = g.inner ? rf : ra;
  const s = Array.from({ length: n + 1 }, (_, i) => { const R = r0 + (r1 - r0) * (i / n) ** 1.25; return [R, Math.max(half(g, R), 0.0004)]; });
  if (!g.inner && r0 > rf + 1e-6) s.unshift([rf, s[0][1] * 1.02]);
  for (let k = 0; k < z; k++) { const c = k * 2 * pitch; for (const [R, h] of s) p.push([R, c - Math.min(h, pitch * 0.97)]); for (const [R, h] of s.slice().reverse()) p.push([R, c + Math.min(h, pitch * 0.97)]); }
  return p;
}
// 齒圈實體：z0–z1；rim = 齒圈另一側的半徑（外齒給內孔、內齒給外圓）；twist = 每單位長度的轉角（斜齒）；兩端齒頂倒角 c
export function gearRim(g, z0, z1, rim, { twist = 0, c = 0.012, n = 3 } = {}) {
  const o = outline(g, n), N = o.length, P = [], Q = [], zs = c ? [z0, z0 + c, z1 - c, z1] : [z0, z1], s = g.inner ? -1 : 1, lim = g.ra - s * c, last = zs.length - 1;
  const pts = zs.map((z, k) => o.map(([R, a]) => { const q = c && (k === 0 || k === last) ? (g.inner ? Math.max(R, lim) : Math.min(R, lim)) : R, t = a + twist * (z - (z0 + z1) / 2); return [q * Math.cos(t), q * Math.sin(t), z]; }));
  const tri = (a, b, d) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w); if (l < 1e-12) return; P.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) Q.push(w[0] / l, w[1] / l, w[2] / l); };
  const quad = (a, b, d, e) => { if (s > 0) { tri(a, b, d); tri(a, d, e); } else { tri(a, d, b); tri(a, e, d); } };
  for (let k = 0; k < last; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; quad(pts[k][i], pts[k][j], pts[k + 1][j], pts[k + 1][i]); }
  const rm = p => { const a = Math.atan2(p[1], p[0]); return [rim * Math.cos(a), rim * Math.sin(a), p[2]]; };
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = pts[0], b = pts[last]; quad(rm(a[i]), rm(a[j]), a[j], a[i]); quad(b[i], b[j], rm(b[j]), rm(b[i])); }
  const K = 44; for (let i = 0; i < K; i++) { const f = (j, z) => [rim * Math.cos(j / K * TAU), rim * Math.sin(j / K * TAU), z]; quad(f(i + 1, z0), f(i, z0), f(i, z1), f(i + 1, z1)); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); return PG.crease(G, 0.5);
}
// 咬合：齒輪 1 的角度 t1、連心線方向 phi（1 → 2）時，齒輪 2 的角度
export const meshExt = (z1, z2, t1, phi) => phi + Math.PI + (Math.PI - z1 * (t1 - phi)) / z2;

// ==================== 平行軸的齒輪（中心距單位 100 mm；齒數有出處，模數、轉位、螺旋角是推測）；行星組見 planet-geo.js ====================
export const MOD = { psd: 0.014, cd: 0.02, fin: 0.025 }, HELIX = { cd: 24 * Math.PI / 180, fin: 24 * Math.PI / 180 };
export const DIST = { ringCounter: (65 + 53) / 2 * MOD.cd, mg2Counter: (17 + 53) / 2 * MOD.cd, final: (21 + 73) / 2 * MOD.fin };   // 1.18、0.70、1.175
export function gearSet() { const c = MOD.cd, f = MOD.fin, x = 0.1; return { ringOut: spec(c, 65, x), counter: spec(c, 53, -x), mg2: spec(c, 17, x), final: spec(f, 21, x), diff: spec(f, 73, -x) }; }   // 小齒輪略為正轉位、大齒輪負轉位，中心距不變
// 由環齒輪的角度算出後面每一根軸的角度；任何轉速、正反轉都咬得準。ax = 各軸位置
export function angles(ring, ax) {
  const dir = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]), counter = meshExt(65, 53, ring, dir(ax.input, ax.counter));
  return { ring, counter, mg2: meshExt(53, 17, counter, dir(ax.counter, ax.mg2)), diff: meshExt(21, 73, counter, dir(ax.counter, ax.diff)) };
}
