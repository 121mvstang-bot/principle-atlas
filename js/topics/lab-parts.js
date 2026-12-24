// 原理圖鑑｜元件頁共用的機械零件幾何（外觀標準見 LOOK.md）：倒角車削件、六角螺栓與螺帽、鑄件、圓角板、台座、砝碼、鋼索
//   純幾何：lathe、soft（輪廓自動倒角）、turned、tubeT、rodT、hexTube、boltG、nutG、rbox、roundShape、slab、merge、eyeG、ropeG
//   需要 lab 的：machine(lab) → { cast 鑄件材質, bolts 一次放多顆螺栓, column 立柱, bench 底板, weight 砝碼, … }
// 圓柱類的軸都沿 +y；{ axis: 'x' } 改成 +x、{ axis: 'z' } 改成 +z。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as PG from './part-geo.js?v=1390';
import { lookOf, surface } from './lab-look.js?v=1390';

export const TAU = Math.PI * 2;
const turnAxis = (g, axis) => axis === 'x' ? g.rotateZ(-Math.PI / 2) : axis === 'z' ? g.rotateX(Math.PI / 2) : g;
// 車削件：pts = 封閉輪廓 [半徑, y]；沿圓周平滑、沿輪廓保留折角
export function lathe(pts, { n, axis = 'y' } = {}) {
  if (!n) { const R = Math.max(...pts.map(p => p[0])); n = R < 0.22 ? 24 : R < 0.6 ? 32 : 40; }
  let A = 0; const m = pts.length; for (let i = 0; i < m; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % m]; A += a * d - c * b; }
  const P = A < 0 ? [...pts].reverse() : pts, pos = [], nor = [];
  for (let i = 0; i < m; i++) { const [r0, y0] = P[i], [r1, y1] = P[(i + 1) % m], l = Math.hypot(r1 - r0, y1 - y0); if (l < 1e-6 || (r0 < 1e-6 && r1 < 1e-6)) continue; const nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
    for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, q = [[r0, y0, a], [r1, y1, a], [r1, y1, b], [r0, y0, b]]; for (const t3 of [[0, 1, 2], [0, 2, 3]]) { if ((t3[1] === 1 && r1 < 1e-6) || (t3[1] === 2 && r0 < 1e-6)) continue; const v = t3.map(k => { const [r, y, t] = q[k]; return [r * Math.cos(t), y, -r * Math.sin(t), nr * Math.cos(t), ny, -nr * Math.sin(t)]; });
      const [p, u, w] = v, ax = u[0] - p[0], ay = u[1] - p[1], az = u[2] - p[2], bx = w[0] - p[0], by = w[1] - p[1], bz = w[2] - p[2], s = (ay * bz - az * by) * (p[3] + u[3] + w[3]) + (az * bx - ax * bz) * (p[4] + u[4] + w[4]) + (ax * by - ay * bx) * (p[5] + u[5] + w[5]); for (const e of s < 0 ? [p, w, u] : [p, u, w]) { pos.push(e[0], e[1], e[2]); nor.push(e[3], e[4], e[5]); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return turnAxis(g, axis);
}
// 輪廓的每個轉角切掉 c（軸上的點不動）；第三個數字可以指定那一角的大小，0 = 不倒角
export function soft(pts, c = 0.04) {
  const n = pts.length, out = []; pts.forEach((p, i) => { const k = p[2] ?? c, a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), d = Math.min(k, la * 0.45, lb * 0.45); if (d < 1e-4 || p[0] < 1e-6) return out.push([p[0], p[1]]); out.push([p[0] + (a[0] - p[0]) / la * d, p[1] + (a[1] - p[1]) / la * d], [p[0] + (b[0] - p[0]) / lb * d, p[1] + (b[1] - p[1]) / lb * d]); }); return out;
}
export const turned = (pts, c, o) => lathe(soft(pts, c), o);
export const tubeT = (r0, r1, y0, y1, c = 0.03, o) => turned([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], c, o);
export const rodT = (r, y0, y1, c = 0.03, o) => turned([[0, y0], [r, y0], [r, y1], [0, y1]], c, o);

export function merge(list) { let N = 0; const L = list.map(g => { const q = g.index ? g.toNonIndexed() : g; N += q.attributes.position.count; return q; }), p = new Float32Array(N * 3), n = new Float32Array(N * 3); let k = 0; for (const g of L) { p.set(g.attributes.position.array, k); n.set(g.attributes.normal.array, k); k += g.attributes.position.array.length; } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (L.some(g => g.attributes.skip)) { const s = new Uint8Array(N); k = 0; for (const g of L) { if (g.attributes.skip) s.set(g.attributes.skip.array, k); k += g.attributes.position.count; } o.setAttribute('skip', new THREE.BufferAttribute(s, 1)); } o.userData.flatFront = list.some(g => g.userData.flatFront); return o; }
// 拿掉部分三角形：f(中心 x, y, z, 法線 nx, ny, nz) 為真就不要（埋在另一件裡面的端面、油道開口）
export function drop(g, f) { const p = g.attributes.position.array, n = g.attributes.normal.array, P = [], N = [], a = (q, i, k) => (q[i + k] + q[i + 3 + k] + q[i + 6 + k]) / 3; for (let i = 0; i < p.length; i += 9) if (!f(a(p, i, 0), a(p, i, 1), a(p, i, 2), a(n, i, 0), a(n, i, 1), a(n, i, 2))) { P.push(...p.slice(i, i + 9)); N.push(...n.slice(i, i + 9)); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.userData = { ...g.userData }; return o; }
export const rbox = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
// 多邊形加圓角 → Shape；每點 [x, y, 圓角]
export function roundShape(pts, r = 0.1, T = THREE.Shape) { const s = new T(), n = pts.length; pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(p[2] ?? r, la * 0.49, lb * 0.49); const x0 = p[0] + (a[0] - p[0]) / la * k, y0 = p[1] + (a[1] - p[1]) / la * k; if (i) s.lineTo(x0, y0); else s.moveTo(x0, y0); if (k > 1e-4) s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k); }); s.closePath(); return s; }
export const holeP = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, TAU, true); return p; };
// 板件：z 從 -d 到 0，前後都有倒角
export function slab(shape, d, { bevel = 0.04, holes = [], seg = 12, bs = d < 0.4 ? 1 : 2 } = {}) { const s = Array.isArray(shape) ? roundShape(shape) : shape; s.holes.push(...holes); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bs, curveSegments: seg }).translate(0, 0, -d + bevel); g.userData.flatFront = true; return g; }

// ---------- 六角螺栓、螺帽 ----------
const hexP = (r, T = THREE.Shape) => { const s = new T(); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; };
export const boltG = (r = 0.09) => PG.alongY(PG.bolt(r * 1.35));   // 螺栓頭＋墊圈，底在 y = 0
export const nutG = (r = 0.09) => PG.alongY(PG.nut(r * 1.35, 0.35));   // 螺帽＋墊圈＋露出的螺牙
export function hexTube(r0, R, h, { axis = 'y', bevel = 0.03 } = {}) { const s = hexP(R); s.holes.push(holeP(0, 0, r0)); const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -h / 2 + bevel).rotateX(-Math.PI / 2); return turnAxis(g, axis); }
const UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
export const placed = (g, list) => merge(list.map(([x, y, z, nx = 0, ny = 1, nz = 0]) => g.clone().applyMatrix4(M.compose(new THREE.Vector3(x, y, z), Q.setFromUnitVectors(UP, new THREE.Vector3(nx, ny, nz).normalize()), new THREE.Vector3(1, 1, 1)))));
export const circle = (n, r, a0 = 0, a1 = TAU) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (a1 - a0 >= TAU - 1e-6 ? n : Math.max(1, n - 1)); return [Math.cos(a) * r, Math.sin(a) * r]; });
export const eyeG = (r = 0.17, w = 0.055) => merge([turned([[0, 0], [r * 1.05, 0], [r * 1.05, w * 0.9], [r * 0.6, w * 2.2], [0, w * 2.2]], 0.015, { n: 18 }), new THREE.TorusGeometry(r, w, 10, 24).translate(0, w * 1.6 + r, 0)]);   // 吊環
// 鋼索：三股扭在一起
export function ropeG(curve, r, { seg = 80, turns = 12 } = {}) { const L = [], fr = curve.computeFrenetFrames(seg, false); for (let k = 0; k < 3; k++) { const P = Array.from({ length: seg + 1 }, (_, i) => { const p = curve.getPointAt(i / seg), a = k / 3 * TAU + i / seg * turns * TAU; return p.addScaledVector(fr.normals[i], Math.cos(a) * r * 0.5).addScaledVector(fr.binormals[i], Math.sin(a) * r * 0.5); }); L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), seg * 2, r * 0.56, 6)); } return merge(L); }

// 土塊：上層表土、下層底土；上表面在 y = 0，w × d × h
export function soilG(w, h, d, { top = 0.36, crumbs = 40 } = {}) { const o = { L: w, W: d, rough: 0.09, nx: Math.round(w * 4.5), nz: Math.round(d * 4.5) }, a = PG.soil({ ...o, D: top, ny: 2, crumbs }), b = PG.soil({ ...o, L: w * 0.99, W: d * 0.985, D: h - top, ny: 3, crumbs: 0, seed: 11 }); return { top: PG.merge(a.soil, a.crumbs), sub: b.soil.translate(0, -top + 0.03, 0), stones: a.stones }; }

// 車輪（軸沿 x、置中）：lug = 人字胎紋，否則是縱溝；marks = 白色標記數 → { t 輪胎, r 輪圈, m 標記 }
export function wheelG(R, W, { lug = 0, marks = lug ? 3 : 4, n = 44 } = {}) { const a = W / 2, ri = R * 0.58, A = PG.agTyre({ r: R, w: W, lugs: lug ? 15 : 8, rim: ri, n, seg: 3 }), c = R * 0.965, rib = [-0.52, 0, 0.52].flatMap(k => [[c, (k - 0.2) * a], [R, (k - 0.15) * a], [R, (k + 0.15) * a], [c, (k + 0.2) * a]]);
  return { t: lug ? A.tyre : PG.turned([[ri, -a * 0.68], [ri + (R - ri) * 0.25, -a * 0.9], [ri + (R - ri) * 0.6, -a, -0.1 * R], [c * 0.985, -a * 0.84], ...rib, [c * 0.985, a * 0.84], [ri + (R - ri) * 0.6, a, -0.1 * R], [ri + (R - ri) * 0.25, a * 0.9], [ri, a * 0.68]], R * 0.008, { n: 64 }), r: A.rim, m: PG.polar(PG.turned([[R * 0.96, -a * 0.72], [R * 1.012, -a * 0.72], [R * 1.012, a * 0.72], [R * 0.96, a * 0.72]], 0, { n: 90, a0: -0.06, a1: 0.06 }), marks) }; }

export function machine(lab) {
  const { mesh } = lab, casts = {}, STEEL = '#c3cad3', BOLT = '#9aa4b0';
  // 鑄件：比車削件粗糙；cut = 可以剖開
  function castMat(color, cut, rough = 0.6) { const k = color + cut + rough; if (casts[k]) return casts[k]; const { kind, ...o } = lookOf(color); void kind; const m = surface(new THREE.MeshStandardMaterial({ ...o, roughness: rough, metalness: 0.42, clipShadows: true }), 'paint'); if (cut) lab.cutExtra(m); return casts[k] = m; } 
  const cast = (g, color, o = {}) => { const m = mesh(g, color, o); m.material = castMat(color, !!o.cut, o.rough); return m; };
  const bolts = (parent, list, r = 0.09, { nut = false, col = BOLT } = {}) => small(mesh(placed(nut ? nutG(r) : boltG(r), list), col, { parent }));
  // 立柱：兩端有凸緣的車削件（y0 → y1）
  const columnG = (x, z, y0, y1, r = 0.13) => { const f = r * 1.9, h = Math.min(0.12, (y1 - y0) * 0.2); return turned([[0, y0], [f, y0], [f, y0 + h], [r, y0 + h * 1.8], [r, y1 - h * 1.8], [f, y1 - h], [f, y1 - 0.012], [0, y1 - 0.012]], 0.02, { n: 20 }).translate(x, 0, z); }, columns = (parent, list, col = STEEL) => mesh(merge(list.map(a => columnG(...a))), col, { parent });   // list：[x, z, y0, y1, r]
  const small = m => { m.castShadow = false; return m; };   // 小零件不投影，少畫一次
  // 底板：倒角鋼板＋兩條 T 型槽＋橡膠腳；y = 上表面
  function bench(parent, x0, x1, y, { z0 = -1.6, z1 = 0.9, t = 0.26, col = '#8f9aa7', slots = 3 } = {}) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, g = PG.bed(w, d, t, slots);
    cast(g, col, { parent }).position.set(cx, y, cz); const fx = w / 2 - 0.5, fz = d / 2 - 0.35; mesh(merge([[-fx, -fz], [fx, -fz], [-fx, fz], [fx, fz]].map(([a, b]) => turned([[0, -0.16], [0.2, -0.16], [0.26, 0], [0, 0]], 0.02, { n: 24 }).translate(cx + a, y - t, cz + b))), '#3a3f46', { parent });
    bolts(parent, [[-fx, 0, -fz], [fx, 0, -fz], [-fx, 0, fz], [fx, 0, fz]].map(([a, , b]) => [cx + a, y, cz + b]), 0.08); }
  // 砝碼：鑄鐵、四面拔模、正面凹字框、吊環；底在原點，set(kg) 改大小與字
  function weight(parent, k = 0.105) { const g = new THREE.Group(); parent.add(g); const s = roundShape([[-0.66, 0, 0.05], [0.66, 0, 0.05], [0.66, 0.13, 0.03], [0.6, 0.17, 0.03], [0.47, 0.8, 0.12], [-0.47, 0.8, 0.12], [-0.6, 0.17, 0.03], [-0.66, 0.13, 0.03]]); cast(slab(s, 1.06, { bevel: 0.07 }).translate(0, 0, 0.53), '#5c6672', { parent: g });
    const fr = roundShape([[-0.45, 0.2], [0.45, 0.2], [0.37, 0.66], [-0.37, 0.66]], 0.07); fr.holes.push(roundShape([[-0.4, 0.24], [0.4, 0.24], [0.33, 0.62], [-0.33, 0.62]], 0.05, THREE.Path)); cast(new THREE.ExtrudeGeometry(fr, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 1 }).translate(0, 0, 0.52), '#6d7884', { parent: g }); mesh(eyeG(0.17, 0.055), '#aab3bd', { parent: g }).position.y = 0.79;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'), tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const f = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })); f.position.set(0, 0.43, 0.535); f.raycast = () => {}; g.add(f); let last = '';
    g.top = new THREE.Object3D(); g.top.position.y = 1.35; g.add(g.top); g.set = m => { g.scale.setScalar(k * Math.cbrt(m)); const t = Math.round(m).toLocaleString('en-US'); if (t === last) return; last = t; q.clearRect(0, 0, 256, 128); q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `600 ${t.length > 4 ? 64 : 74}px "IBM Plex Mono", monospace`; q.fillStyle = 'rgba(20,26,34,.75)'; q.fillText(t, 130, 58); q.fillStyle = '#dfe4ea'; q.fillText(t, 127, 55); q.font = '600 40px "IBM Plex Mono", monospace'; q.fillText('kg', 127, 103); tx.needsUpdate = true; }; return g; }
  // 模型都建好之後呼叫一次：小零件的影子幾乎看不到，不畫
  const trim = (root, r = 0.36) => root.traverse(m => { if (m.isMesh && m.castShadow) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius < r) m.castShadow = false; } });
  // 同一個 parent 下不會動的剖切件、油，材質一樣的併成一個，少畫幾次；會動的先標 userData.move
  function fuse(...groups) { const by = {}; for (const G of groups) for (const m of [...G.children]) { if (!m.isMesh || m.userData.move || !m.children.length || !m.children.every(c => c.isMesh)) continue; const cut = m.material.clippingPlanes; if (!cut) continue; const k = [G.uuid, m.material.uuid, ...m.children.map(c => c.material.uuid)].join(); (by[k] || (by[k] = [])).push(m); }
    for (const L of Object.values(by)) { if (L.length < 2) continue; const bake = (m, g) => { m.updateMatrix(); return g.clone().applyMatrix4(m.matrix); }, a = L[0], gs = [a, ...a.children].map((_, i) => merge(L.map(m => bake(m, i ? m.children[i - 1].geometry : m.geometry)))); a.geometry = gs[0]; a.children.forEach((c, i) => { c.geometry = c.userData.line ? gs[i + 1] : gs[0]; }); a.position.set(0, 0, 0); a.rotation.set(0, 0, 0); a.scale.set(1, 1, 1); a.castShadow = L.some(m => m.castShadow); L.slice(1).forEach(m => m.removeFromParent()); } }
  // 剖切面固定在 z = 0 時，前半（z > 0）整塊看不到：先從幾何拿掉
  function halve(...groups) { const v = new THREE.Vector3(), done = new Set(); for (const G of groups) { G.updateWorldMatrix(true, true); G.traverse(m => { if (!m.isMesh || !m.material.clippingPlanes || done.has(m.geometry)) return; const g = m.geometry, p = g.attributes.position, z = Float32Array.from({ length: p.count }, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).z), n = g.index ? g.index.count : p.count, at = i => g.index ? g.index.array[i] : i, keep = []; for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (Math.min(z[a], z[b], z[c]) < 0.02) keep.push(a, b, c); } done.add(g); if (keep.length < n) g.setIndex(keep); }); } }
  return { cast, castMat, bolts, columns, small, trim, fuse, halve, bench, weight, STEEL, BOLT };
}
