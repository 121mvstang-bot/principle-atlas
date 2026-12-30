// 原理圖鑑｜Corolla Cross 頁底盤與高壓電零件共用的幾何工具（1 單位 = 100 mm）
import * as THREE from 'three';
import * as PG0 from './part-geo.js?v=1460';
import * as CG from './car-geo.js?v=1460';
// 整車要一起畫，螺栓螺帽用輕量版（軸向 +x、座面在 x = 0，和 part-geo 相同）
const cyl = (r, a, b, n = 10) => CG.cyX(r, a, b, 0, 0, n), hx = (d, a, b) => new THREE.CylinderGeometry(d, d * 0.99, b - a, 6, 1).toNonIndexed().rotateZ(-Math.PI / 2).translate((a + b) / 2, 0, 0), flatN = g => { g.computeVertexNormals(); return g; };
const bolt = (d, len = 0) => PG0.merge(cyl(d, 0, d * 0.15, 12), flatN(hx(d * 0.95, d * 0.15, d * 0.85)), len ? cyl(d / 2, -len, 0, 8) : null), nut = (d, stud = 0.3) => PG0.merge(cyl(d, 0, d * 0.15, 12), flatN(hx(d * 0.95, d * 0.15, d)), stud ? cyl(d / 2, d, d * (1 + stud), 8) : null);
const PG = { ...PG0, bolt, nut };
export { PG, CG };
export const solo = m => { m.userData.solo = true; return m; };                                           // 薄鈑金：不做簡化，頂點併掉會破
export const fine = m => { m.userData.fine = true; return m; };                                           // 細部：整車遠看時不畫（見 cross-chassis.js）
const q = n => n < 16 ? n : Math.max(14, Math.round(n * 0.72));
export const merge = PG0.merge, TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const C = { steel: '#c9d1da', steel2: '#a3adb8', cast: '#b4bcc6', forged: '#8b95a1', dark: '#3a4049', rubber: '#2b2f35', body: '#c3c9d1', body2: '#aab3bd', line: '#8f9aa6', orange: '#ef7a1a', spring: '#4f7fb8', pad: '#9a6a45', brass: '#c9a13b', alu: '#d5dae0' };
export const lz = (pts, n = 28, c = 0.012, o = {}) => PG.alongZ(PG.turned(pts, c, { n: q(n), ...o }));       // 車削件，軸向 +z：[[r, z], …]
export const ly = (pts, n = 28, c = 0.012, o = {}) => PG.alongY(PG.turned(pts, c, { n: q(n), ...o }));       // 軸向 +y
export const lx = (pts, n = 28, c = 0.012, o = {}) => PG.turned(pts, c, { n: q(n), ...o });                  // 軸向 +x
export const flip = g => { const q = g.index ? g.toNonIndexed() : g.clone(), p = q.attributes.position.array, n = q.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; [n[i + 3 + k], n[i + 6 + k]] = [n[i + 6 + k], n[i + 3 + k]]; } for (let i = 0; i < n.length; i++) n[i] *= -1; return q; };
export const shell = (outer, inner) => merge(outer, flip(inner));                                       // 有壁厚的空殼：外面＋翻面的內腔，剖開時是實心壁
export const box = (w, h, d, x = 0, y = 0, z = 0, r = 0.04, b = 0.02) => PG.slab(PG.rect(w, h, r), -d / 2, d / 2, { b }).translate(x, y, z);
export const cube = CG.box;
// 水平板：輪廓寫 [x, z]，從 y0 長到 y1
export const flat = (pts, y0, y1, { r = 0.05, b = 0.02, holes } = {}) => PG.slab(PG.poly(pts, r), -y1, -y0, { b, holes }).rotateX(Math.PI / 2);
// 沿 x 的型材：輪廓寫 [z, y]
export const alongX = (pts, x0, x1, { r = 0.03, b = 0.01, holes } = {}) => PG.plate(PG.poly(pts.map(([z, y]) => [-z, y]), r), x0, x1, { b, holes });
// 鈑金：折線 [z, y] 加厚 t，沿 x 拉伸
export const sheet = (line, t, x0, x1, o = {}) => alongX(thick(line, t), x0, x1, { r: 0, b: 0, ...o });
export function thick(L, t) { const n = L.length, N = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let k = 1; if (i && i < n - 1) { const d1 = [p[0] - a[0], p[1] - a[1]], d2 = [b[0] - p[0], b[1] - p[1]], c = (d1[0] * d2[0] + d1[1] * d2[1]) / Math.hypot(...d1) / Math.hypot(...d2); k = 1 / Math.max(0.5, Math.sqrt((1 + c) / 2)); } return [-(b[1] - a[1]) / l * t * k, (b[0] - a[0]) / l * t * k]; });
  return [...L, ...L.map((p, i) => [p[0] + N[i][0], p[1] + N[i][1]]).reverse()]; }
// 沿 3D 折線的鍛造／沖壓臂：每一點給截面 [寬, 厚]，寬的方向盡量貼著 up
export function limb(pts, sec, { up = [0, 1, 0], m = 12, n = 0, fold = 0.7 } = {}) {
  let P = pts.map(p => V(...p)), S = sec; if (n) { const c = new THREE.CatmullRomCurve3(P); P = Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n)); S = P.map((_, i) => { const u = i / n * (sec.length - 1), k = Math.min(sec.length - 2, Math.floor(u)); return [0, 1].map(j => lerp(sec[k][j], sec[k + 1][j], u - k)); }); }
  const U = V(...up); return PG.loft(P.map((p, i) => { const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), s = t.clone().cross(U).normalize(), w = s.clone().cross(t).normalize(); return PG.ovalSec(S[i][0], S[i][1], m).map(([a, b]) => [p.x + w.x * a + s.x * b, p.y + w.y * a + s.y * b, p.z + w.z * a + s.z * b]); }), { fold }); }
export const pipe = (pts, r, n = 24, m = 8) => CG.pipe(pts, r, n, m);
export const aim = CG.aim, hex = CG.hex;
export const bush = (R, L, r = R * 0.42) => ({ rub: lz([[r, -L / 2], [R, -L / 2], [R, L / 2], [r, L / 2]], 22, 0.02), st: lz([[0, -L * 0.62], [r, -L * 0.62], [r, L * 0.62], [0, L * 0.62]], 16, 0.01) });   // 橡膠襯套，軸向 z
// 會變形的網格：每次用原形重算，描邊與剖面的幾何一起動。fn(x, y, z, out)
export function flex(mesh, grow = 1.2) { const set = new Set(); mesh.traverse(o => { if (o.geometry) { set.add(o.geometry); o.frustumCulled = false; } }); const R = [...set].map(g => { g.computeBoundingSphere(); g.boundingSphere.radius += grow; return { g, p: g.attributes.position.array.slice(), n: g.attributes.normal.array.slice() }; }), a = [0, 0, 0], b = [0, 0, 0], e = 0.01;
  return fn => { for (const { g, p, n } of R) { const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { fn(p[i], p[i + 1], p[i + 2], a); fn(p[i] + n[i] * e, p[i + 1] + n[i + 1] * e, p[i + 2] + n[i + 2] * e, b); P[i] = a[0]; P[i + 1] = a[1]; P[i + 2] = a[2]; const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; } }; }
// 軟管：原形是沿 z 的直管（z = 0–1），set(點) 之後貼到曲線上
export const hoseGeo = (r, n = 14, m = 8) => lz([...Array.from({ length: n + 1 }, (_, i) => [r, i / n]), [0, 1], [0, 0]], m, 0);
export function hose(mesh) { const f = flex(mesh, 3), N = 28; return pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p))), F = Array.from({ length: N + 1 }, (_, i) => { const t = c.getTangent(i / N), u = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), s = u.clone().cross(t).normalize(); return { p: c.getPoint(i / N), s, w: t.clone().cross(s) }; }); f((x, y, z, o) => { const q = F[Math.round(clamp(z) * N)]; o[0] = q.p.x + q.s.x * x + q.w.x * y; o[1] = q.p.y + q.s.y * x + q.w.y * y; o[2] = q.p.z + q.s.z * x + q.w.z * y; }); }; }
// 蛇腹（防塵套）：兩端半徑 r0、r1，沿 z 長 L，k 折
export const bellows = (r0, r1, L, k, n = 22, t = 0.03) => { const p = []; for (let i = 0; i <= k; i++) { const u = i / k, r = lerp(r0, r1, u); p.push([r, u * L]); if (i < k) p.push([r * 1.14 + 0.03, (u + 0.42 / k) * L], [r * 1.14 + 0.03, (u + 0.58 / k) * L]); } return lz([...p, [r1 - t, L], [r0 - t, 0]], n, 0, { fold: 0.9 }); };
export const nTri = o => { let n = 0; o.traverse(m => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; };

// 遠看用的簡化幾何：把落在同一小格的頂點併成一點，塌掉的三角形丟掉。cell = 0.07 約 7 mm，整車畫面上不到 2 像素
export function coarse(g, cell) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, map = new Map(), S = [], id = new Int32Array(p.count), k = 1 / cell;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = (Math.floor(x * k + 0.37) + 2048) * 16777216 + (Math.floor(y * k + 0.37) + 2048) * 4096 + Math.floor(z * k + 0.37) + 2048; let j = map.get(key); if (j === undefined) { j = S.length / 4; map.set(key, j); S.push(0, 0, 0, 0); } id[i] = j; S[4 * j] += x; S[4 * j + 1] += y; S[4 * j + 2] += z; S[4 * j + 3]++; }
  const pos = new Float32Array(S.length / 4 * 3), I = [], seen = new Set(), m = S.length / 4; for (let j = 0; j < m; j++) for (let a = 0; a < 3; a++) pos[3 * j + a] = S[4 * j + a] / S[4 * j + 3];
  for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(o => id[ix ? ix.getX(i + o) : i + o]); if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), r = lo === a ? [a, b, c] : lo === b ? [b, c, a] : [c, a, b], h = (r[0] * m + r[1]) * m + r[2]; if (seen.has(h)) continue; seen.add(h); I.push(...r); }
  const line = new THREE.BufferGeometry(); line.setAttribute('position', new THREE.BufferAttribute(pos, 3)); line.setIndex(I); line.computeVertexNormals(); return { mesh: PG.crease(line, 0.9), line }; }
// 一個群組準備兩套幾何，near(true/false) 切換。遠看時：細部（fine）不畫、頂點合併、只有大件（bold）留描邊、不畫剖面用的背面
const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); EMPTY.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
export const bold = m => { m.userData.bold = true; return m; };
export function lod(group, cell = 0.12) {
  const L = [], F = [], cache = new Map(); group.traverse(m => { if (m.userData.fine) { F.push(m); return; } if (!m.isMesh || m.userData.line || m.userData.keep || !m.geometry || (m.parent && m.parent.isMesh)) return; L.push(m); });
  const make = m => { const g = m.geometry, same = m.userData.solo || m.frustumCulled === false || m.material.transparent; if (!cache.has(g)) { g.computeBoundingSphere(); cache.set(g, m.userData.far ? m.userData.far : same ? { mesh: g } : coarse(g, Math.min(cell, g.boundingSphere.radius * 0.16))); } const f = cache.get(g);
    return { o: [m, ...m.children], a: [m, ...m.children].map(o => o.geometry), b: [m, ...m.children].map(o => o === m ? f.mesh : o.geometry !== g && m.userData.bold ? f.line || o.geometry : EMPTY) }; };
  let now = true; return near => { if (near === now) return false; now = near; for (const m of F) m.visible = near; for (const m of L) { const e = m.userData.lod || (m.userData.lod = make(m)); e.o.forEach((o, i) => { o.geometry = (near ? e.a : e.b)[i]; }); } return true; }; }
