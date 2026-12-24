// 原理圖鑑｜液壓頁的零件庫（hydraulic-lab.js、hyd-types.js 使用）
// 畫法：油路排在 z = 0 的平面上，殼體用 lab.setCut 切掉前半，看得到裡面的油、活塞與閥。
//   zone(參考壓力)：一個壓力區；set(p) 依壓力換色（藍 = 低壓、黃橘 = 中、紅 = 高）
//   oil(幾何, zone)：油的實體；net()：油粒，位置用「體積座標」記錄，流進多少就流出多少，粒子疏密固定
//   lathe、pipe、cyl、check、pump、gauge、weight、arrow：車削件、油管、缸筒、單向閥、齒輪泵、壓力表、重物、力箭頭
import * as THREE from 'three';
import { profile, pair, radii, meshPhase } from './gear-geo.js?v=1390';
import { lathe, turned, tubeT, rodT, merge, rbox, roundShape, slab, hexTube, nutG, placed, machine } from './lab-parts.js?v=1390';

export const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
export const C = { steel: '#c9d1da', body: '#aeb9c6', dark: '#8b96a3', ink: '#5a5f68', pist: '#8fb1f5', valve: '#e0b04a', spool: '#dfe5ec', spr: '#4dab8c', force: '#e8590c', load: '#7c8794', grab: '#e8590c', tank: '#b9c4cf' };
const RAMP = [[0, '#4f9fe6'], [0.1, '#6fb9d6'], [0.19, '#a9d284'], [0.32, '#f5c84c'], [0.62, '#f5842b'], [1, '#d92b14']].map(([k, c]) => [k, new THREE.Color(c)]);
export const rampCss = 'linear-gradient(90deg, #4f9fe6 0%, #6fb9d6 10%, #a9d284 19%, #f5c84c 32%, #f5842b 62%, #d92b14 100%)';
export function ramp(k, out = new THREE.Color()) { k = clamp(k, 0, 1); let i = 1; while (i < RAMP.length - 1 && k > RAMP[i][0]) i++; const [a, A] = RAMP[i - 1], [b, B] = RAMP[i]; return out.lerpColors(A, B, clamp((k - a) / (b - a), 0, 1)); }

// ---------- 幾何 ----------
export { lathe };
export const ringG = (r0, r1, y0, y1, o) => lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], o);
export const rodG = (r, y0, y1, o) => lathe([[0, y0], [r, y0], [r, y1], [0, y1]], o);
// 平面折線加圓角
export function round(all, R = 0.45) {
  const pts = all.filter((p, i) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-6);
  const out = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const [px, py] = pts[i - 1], [x, y] = pts[i], [qx, qy] = pts[i + 1], a = Math.hypot(px - x, py - y), b = Math.hypot(qx - x, qy - y), r = Math.min(R, a * 0.49, b * 0.49);
    const A = [x + (px - x) / a * r, y + (py - y) / a * r], B = [x + (qx - x) / b * r, y + (qy - y) / b * r]; for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * x + t * t * B[0], u * u * A[1] + 2 * u * t * y + t * t * B[1]]); } }
  out.push(pts[pts.length - 1]); return out;
}
// 沿平面路徑的管（rIn = 0 是實心），兩端封閉
export function pipeG(pts, rOut, rIn = 0, n = 18) {
  const N = pts.length, F = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0], p[1], -(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const pos = [], nor = [], v = (i, r, t) => { const [x, y, nx, ny] = F[i]; return [x + nx * Math.cos(t) * r, y + ny * Math.cos(t) * r, Math.sin(t) * r]; }, m = (i, t, s) => { const [, , nx, ny] = F[i]; return [s * nx * Math.cos(t), s * ny * Math.cos(t), s * Math.sin(t)]; };
  const tri = (a, b, c, A, B, D) => { pos.push(...a, ...b, ...c); nor.push(...A, ...B, ...D); };
  for (const [r, s] of rIn ? [[rOut, 1], [rIn, -1]] : [[rOut, 1]]) for (let i = 0; i < N - 1; i++) for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, q = [v(i, r, a), v(i + 1, r, a), v(i + 1, r, b), v(i, r, b)], w = [m(i, a, s), m(i + 1, a, s), m(i + 1, b, s), m(i, b, s)]; for (const [x, y, z] of s > 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]]) tri(q[x], q[y], q[z], w[x], w[y], w[z]); }
  for (const [i, s] of [[0, -1], [N - 1, 1]]) { const [, , nx, ny] = F[i], d = [ny * s, -nx * s, 0]; for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, q = [v(i, rIn, a), v(i, rOut, a), v(i, rOut, b), v(i, rIn, b)]; for (const [x, y, z] of s > 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) tri(q[x], q[y], q[z], d, d, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
export function springG(r, turns, w, len = 1) { const P = [], n = turns * 16; for (let i = 0; i <= n; i++) { const a = i / 16 * TAU; P.push(new THREE.Vector3(Math.cos(a) * r, len * i / n, Math.sin(a) * r)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, w, 7); }

let dotTex = null;
function dot() { if (dotTex) return dotTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const q = g.createRadialGradient(26, 24, 2, 32, 32, 29); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.45, 'rgba(255,255,255,.92)'); q.addColorStop(0.8, 'rgba(255,255,255,.55)'); q.addColorStop(0.93, 'rgba(24,36,50,.42)'); q.addColorStop(1, 'rgba(24,36,50,0)'); g.fillStyle = q; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); dotTex = new THREE.CanvasTexture(c); return dotTex; }

export function hydKit(lab) {
  const { mesh, scene } = lab, MC = machine(lab), { cast, bolts, weight, small } = MC;
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const at = (m, x, y, z = 0) => { m.position.set(x, y, z); return m; };
  const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ---------- 油 ----------
  function zone(ref = 150) {
    const F = new THREE.MeshPhongMaterial({ color: '#4f9fe6', shininess: 40, specular: '#444444' }), B = new THREE.MeshPhongMaterial({ side: THREE.BackSide, shininess: 70, specular: '#8a8a8a' });
    lab.cutExtra(F); lab.cutExtra(B); const z = { p: null, ref, F, B, set(p) { if (p === z.p) return; z.p = p; ramp(p / z.ref, F.color); B.color.copy(F.color); F.emissive.copy(F.color).multiplyScalar(0.34); B.emissive.copy(F.color).multiplyScalar(0.42); } }; z.set(0); return z;
  }
  function oil(g, z, parent) { const m = new THREE.Mesh(g, z.B), f = new THREE.Mesh(g, z.F); m.raycast = f.raycast = () => {}; m.add(f); parent.add(m); return m; }

  // 油粒。seg：path(id, 折線, 半徑, { S 等效截面 })、chamber(id, 起點, 方向, 半徑)（長度 len 由外部更新，起點 = 油口側）
  // step(dt, 流動)：流動 = { id: [流量, 往下一段, 往上一段] }；下一段寫 'id'（從頭進）、'id-'（從尾進）、[['id', 權重]…]、null（回油箱）
  // src：[['id' 或 'id-', 流量]…]：油箱往這一段補油
  function net(parent, { dens = 30, size = 0.13, max = 1400, lat = 0.74 } = {}) {
    const seg = {}, P = [], pos = new Float32Array(max * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot(), size: size * 5.4, transparent: true, opacity: 0.86, alphaTest: 0.06, depthWrite: false })); pts.frustumCulled = false; pts.raycast = () => {}; pts.renderOrder = 3; parent.add(pts);
    const acc = {}, rnd = Math.random;
    const N = { seg, pts, P,
      path(id, p, r, { S, z = 0, off = lat } = {}) { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); seg[id] = { p, L, len: L[L.length - 1], r, S: S || Math.PI * r * r, z, off, on: true }; return seg[id]; },
      chamber(id, c, d, r, r0 = 0) { seg[id] = { c, d, r, r0, len: 0.01, S: Math.PI * (r * r - r0 * r0), z: 0, off: 0.88, on: true }; return seg[id]; },
      fill(ids) { P.length = 0; for (const id of ids) { const s = seg[id], n = Math.round(dens * s.S * s.len); for (let i = 0; i < n && P.length < max; i++) P.push(mk(id, (i + rnd()) / n * s.S * s.len)); } N.draw(); },
      step(dt, flow, src = []) {
        for (const [k, q] of src) { acc[k] = (acc[k] || 0) + q * dt * dens; while (acc[k] >= 1) { acc[k]--; if (P.length < max) { const end = k.endsWith('-'), id = end ? k.slice(0, -1) : k, s = seg[id], u = rnd() * q * dt; P.push(mk(id, end ? s.S * s.len + u : -u)); } } }   // 先放在入口外，再和其他油粒一起往前移
        for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; let f = flow[q.s]; if (!f || !f[0]) continue; q.u += f[0] * dt;
          for (let g = 0; g < 8; g++) { const s = seg[q.s], W = s.S * s.len; if (q.u >= 0 && q.u <= W) break; const over = q.u > W, ex = over ? q.u - W : -q.u, nx = pick(f && (over ? f[1] : f[2])); if (!nx) { P.splice(i, 1); break; }
            const end = nx.endsWith('-'), id = end ? nx.slice(0, -1) : nx, t = seg[id]; if (!t) { P.splice(i, 1); break; } q.s = id; q.u = end ? t.S * t.len - ex : ex; f = flow[id]; if (!f || !f[0]) { q.u = clamp(q.u, 0, t.S * t.len); break; } } }
      },
      draw() { let n = 0; for (const q of P) { const s = seg[q.s]; if (!s.on) continue; const l = clamp(q.u / s.S, 0, s.len); let x, y, nx, ny;
          if (s.p) { let i = 1; while (i < s.L.length - 1 && s.L[i] < l) i++; const k = (l - s.L[i - 1]) / Math.max(1e-6, s.L[i] - s.L[i - 1]), a = s.p[i - 1], b = s.p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; x = lerp(a[0], b[0], k); y = lerp(a[1], b[1], k); nx = -(b[1] - a[1]) / d; ny = (b[0] - a[0]) / d; }
          else { const e = Math.min(0.09, s.len / 2), m = clamp(l, e, s.len - e); x = s.c[0] + s.d[0] * m; y = s.c[1] + s.d[1] * m; nx = -s.d[1]; ny = s.d[0]; }
          const w = s.r0 ? Math.sign(q.a) * lerp(s.r0 + 0.08, s.r - 0.08, Math.abs(q.a)) : q.a * s.r * s.off;
          pos[3 * n] = x + nx * w; pos[3 * n + 1] = y + ny * w; pos[3 * n + 2] = s.z - Math.sqrt(1 - q.a * q.a) * q.b * s.r * s.off + 0.02; n++; }
        geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; },
    };
    const mk = (s, u) => ({ s, u, a: rnd() * 2 - 1, b: rnd() });
    const pick = t => { if (!Array.isArray(t)) return t; let k = rnd(); for (const [id, w] of t) { if ((k -= w) <= 0) return id; } return t[t.length - 1][0]; };
    return N;
  }

  // ---------- 零件 ----------
  const PW = 0.07;   // 油管壁厚
  function pipe(parent, pts, r, z, { R = 0.5, col = '#c3cad3' } = {}) { const p = round(pts, R); mesh(pipeG(p, r + PW, r), col, { parent, cut: true }); const o = oil(pipeG(p, r - 0.004), z, parent); return { pts: p, oil: o, r }; }
  // 管接頭：六角螺帽＋套環；rot = 0 沿 y、Math.PI / 2 沿 x
  function unions(parent, list, r = 0.2) { small(mesh(merge(list.flatMap(([x, y, q = 0]) => [hexTube(r + PW + 0.003, r + 0.2, 0.3), tubeT(r + PW + 0.003, r + 0.15, 0.15, 0.24, 0.02, { n: 24 })].map(g => (q ? g.rotateZ(Math.PI / 2) : g).translate(x, y, 0)))), '#b9a06a', { parent, cut: true })); }   // list：[x, y, 1 = 沿 x]
  // 油缸：缸筒＋下蓋＋上蓋（cap = 桿徑：有銅襯套、油封、刮塵環；0 = 敞口套環）＋兩側拉桿。r 內半徑、y0–y1 油室
  const CB = '#8d99a6', BRONZE = '#c8953a', SEAL = '#2f343a';
  function cylinder(parent, x, { r, y0, y1, hole = 0.2, w = 0.14, bot = 0.34, cap = 0, top = 0.36, boss = 0.16, ties = true }) {
    const g = grp(parent, x, 0, 0), R = r + w + 0.2; mesh(tubeT(r, r + w, y0, y1, 0.02), '#c3cad3', { parent: g, cut: true });
    cast(turned([[hole, y0 - bot - boss], [hole + 0.24, y0 - bot - boss], [hole + 0.24, y0 - bot], [R, y0 - bot], [R, y0 + 0.1], [r + w, y0 + 0.1, 0], [r + w, y0, 0], [hole, y0]], 0.04), CB, { parent: g, cut: true });
    if (cap) { cast(turned([[cap + 0.08, y1], [r + w, y1, 0], [r + w, y1 - 0.1, 0], [R, y1 - 0.1], [R, y1 + top * 0.6], [cap + 0.34, y1 + top * 0.6], [cap + 0.26, y1 + top], [cap + 0.08, y1 + top]], 0.035), CB, { parent: g, cut: true }); small(mesh(tubeT(cap + 0.006, cap + 0.078, y1 + 0.005, y1 + top * 0.5, 0.01), BRONZE, { parent: g, cut: true, line: false })); small(mesh(merge([tubeT(cap + 0.002, cap + 0.078, y1 + top * 0.53, y1 + top * 0.76, 0.02), tubeT(cap + 0.002, cap + 0.078, y1 + top * 0.82, y1 + top + 0.05, 0.02)]), SEAL, { parent: g, cut: true, line: false })); }
    else mesh(tubeT(r + w - 0.002, R, y1 - 0.26, y1 + 0.02, 0.04), CB, { parent: g, cut: true });
    if (ties) { const q = R - 0.1, yt = cap ? y1 + top * 0.6 : y1 + 0.02, yb = y0 - bot; mesh(merge([-q, q].flatMap(X => [rodT(0.05, yb, yt, 0.01, { n: 16 }).translate(X, 0, -0.13), placed(nutG(0.075), [[X, yt, -0.13], [X, yb, -0.13, 0, -1, 0]])])), '#9aa4b0', { parent: g }); }
    return g; }
  // 活塞：兩道槽（油封、銅耐磨環）、上面內凹；rod：桿徑，加上固定螺帽
  function piston(parent, r, h, col, rod = 0) { const e = r - 0.012, g = grp(parent); mesh(turned([[0, 0], [e, 0], [e, h * 0.2], [e - 0.06, h * 0.2], [e - 0.06, h * 0.42], [e, h * 0.42], [e, h * 0.58], [e - 0.05, h * 0.58], [e - 0.05, h * 0.82], [e, h * 0.82], [e, h], [r * 0.8, h], [r * 0.74, h - 0.08], [0, h - 0.08]], 0.018), col, { parent: g }); small(mesh(tubeT(e - 0.07, r - 0.003, h * 0.215, h * 0.405, 0.03), SEAL, { parent: g, line: false })); small(mesh(tubeT(e - 0.06, r - 0.005, h * 0.595, h * 0.805, 0.012), BRONZE, { parent: g, line: false })); if (rod) mesh(hexTube(rod - 0.02, rod + 0.13, 0.17), '#9aa4b0', { parent: g }).position.y = h + 0.01; return g; }
  const chrome = (parent, r, y0, y1, o) => mesh(rodT(r, y0, y1, 0.05, o), '#dde3ea', { parent });
  // 載物盤：下面是錐形輪轂，盤緣有一圈凸邊；重物放在 y
  const plateau = (parent, y, R, hub = 0.4) => mesh(turned([[0, y - 0.5], [hub, y - 0.5], [hub + 0.08, y - 0.24], [R - 0.12, y - 0.13], [R, y - 0.1], [R, y + 0.07], [R - 0.1, y + 0.07], [R - 0.14, y], [0, y]], 0.03), '#aab4c0', { parent });
  const colG = r => rodG(r - 0.006, 0, 1);   // 單位高的油柱，用 scale.y
  function arrow(color, parent, r = 0.09) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > r * 6; }; return g; }
  // 壓力表：max 滿刻度（bar）
  function gauge(parent, x, y, { max = 200, step = 50, r = 0.72, stem = 0.45, unit = 'bar' } = {}) {
    const g = grp(parent, x, y, 0), c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'), a = v => (0.75 + 1.5 * v / max) * Math.PI; q.fillStyle = '#fff'; q.beginPath(); q.arc(128, 128, 126, 0, 7); q.fill(); q.strokeStyle = '#1c2a3a'; q.fillStyle = '#1c2a3a'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '600 30px "IBM Plex Mono", monospace';
    for (let v = 0; v <= max + 1e-6; v += step / 5) { const big = Math.abs(v / step - Math.round(v / step)) < 1e-6, t = a(v), R = big ? 98 : 108; q.lineWidth = big ? 5 : 2.5; q.beginPath(); q.moveTo(128 + Math.cos(t) * R, 128 + Math.sin(t) * R); q.lineTo(128 + Math.cos(t) * 118, 128 + Math.sin(t) * 118); q.stroke(); if (big) q.fillText(String(Math.round(v)), 128 + Math.cos(t) * 74, 128 + Math.sin(t) * 74); }
    q.font = '24px "IBM Plex Mono", monospace'; q.fillStyle = '#5b6573'; q.fillText(unit, 128, 190); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const h = grp(g, 0, stem + r, -0.1); mesh(merge([hexTube(0.02, 0.2, 0.2).translate(0, stem * 0.3, 0), rodT(0.09, 0, stem + 0.1, 0.02), hexTube(0.02, 0.17, 0.12).translate(0, stem * 0.72, 0)]), C.valve, { parent: g }).position.z = -0.1;
    mesh(turned([[0, -0.3], [r * 0.82, -0.3], [r + 0.04, -0.2], [r + 0.04, -0.02], [r + 0.1, -0.02], [r + 0.1, 0.13], [r, 0.13], [r - 0.03, 0.03, 0], [0, 0.03]], 0.03, { axis: 'z' }), '#3f4853', { parent: h }); mesh(tubeT(r - 0.005, r + 0.055, 0.1, 0.15, 0.015, { axis: 'z' }), '#d5dbe2', { parent: h, line: false });
    const f = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ map: tx })); f.position.z = 0.04; f.raycast = () => {}; h.add(f);
    { const sh = new THREE.Shape(); sh.absarc(0, 0, r * 0.95, 0.5, 2.5, false); sh.quadraticCurveTo(-r * 0.1, r * 0.35, r * 0.83, r * 0.45); const gl = new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false })); gl.position.z = 0.11; gl.raycast = () => {}; h.add(gl); }
    const n = grp(h, 0, 0, 0.07), s = new THREE.Shape(); s.moveTo(-0.16, -0.035); s.lineTo(r * 0.78, 0); s.lineTo(-0.16, 0.035); s.closePath(); const nm = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#d92b14' })); nm.raycast = () => {}; n.add(nm); mesh(rodT(0.07, 0, 0.05, 0.015, { axis: 'z' }), C.ink, { parent: n, line: false });
    let cur = 0; g.set = (p, k = 1) => { cur = lerp(cur, clamp(p, 0, max * 1.03), k); n.rotation.z = -(0.75 + 1.5 * cur / max) * Math.PI; }; g.set(0); g.top = pt(h, 0, r + 0.2, 0); return g;
  }
  // 單向閥：原點在進口、往 +y 流，長 1.3；open(k) 0–1；z0 進口側、z1 出口側的壓力區
  function check(parent, x, y, rot, z0, z1, { r = 0.17, R = 0.4, col = C.valve } = {}) {
    const g = grp(parent, x, y, 0); g.rotation.z = rot; const E = 1.3, w = 0.16, rb = 0.27, ys = 0.34 + Math.sqrt(rb * rb - r * r);
    mesh(merge([turned([[r, 0], [r + PW + 0.03, 0], [r + PW + 0.03, 0.12], [R + w, 0.12], [R + w, E - 0.12], [r + PW + 0.03, E - 0.12], [r + PW + 0.03, E], [r, E], [r, E - 0.2, 0], [R, E - 0.2, 0], [R, 0.52, 0], [r, 0.34, 0]], 0.03), hexTube(R + w + 0.003, R + w + 0.13, 0.46).translate(0, 0.72, 0), ...[0.03, E - 0.03].map(q => hexTube(r + PW + 0.033, r + PW + 0.15, 0.2).translate(0, q, 0))]), col, { parent: g, cut: true });
    oil(rodG(r - 0.004, 0, 0.36), z0, g); oil(lathe([[0, 0.35], [r + 0.01, 0.35], [R - 0.004, 0.525], [R - 0.004, E - 0.2], [r, E - 0.2], [r - 0.004, E], [0, E]]), z1, g);
    const ball = mesh(new THREE.SphereGeometry(rb, 26, 18), C.spool, { parent: g }), sp = mesh(springG(0.17, 4, 0.028), C.spr, { parent: g }); let k = 0;
    g.open = (v, e = 1) => { k = lerp(k, v, e); const yb = ys + k * 0.16; ball.position.y = yb; sp.position.y = yb + rb - 0.02; sp.scale.y = Math.max(0.05, E - 0.2 - yb - rb + 0.02); }; g.open(0); g.pts = [[0, 0], [0, E]].map(([a, b]) => [x - Math.sin(rot) * b, y + Math.cos(rot) * b]); g.ball = ball; g.mid = pt(g, 0, 0.7, 0); return g;
  }
  // 球閥：原點在中心、油路沿 x（rot 轉向）；set(1) 開
  function tap(parent, x, y, rot, z, r = 0.17) { const g = grp(parent, x, y, 0); g.rotation.z = rot; mesh(merge([tubeT(0.34, 0.54, -0.42, 0.42, 0.04, { axis: 'x' }), ...[-0.42, 0.42].map(q => hexTube(0.24, 0.43, 0.2, { axis: 'x' }).translate(q, 0, 0))]), C.valve, { parent: g, cut: true }); const b = grp(g); mesh(new THREE.SphereGeometry(0.36, 28, 20), C.steel, { parent: b, cut: true }); const o = oil(rodG(r, -0.35, 0.35, { axis: 'x' }), z, b); o.position.z = 0.004;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.7, r * 2), new THREE.MeshBasicMaterial({ color: '#4f9fe6' })); face.position.z = 0.012; face.raycast = () => {}; b.add(face); const h = grp(g); mesh(slab([[-0.2, -0.13, 0.12], [0.1, -0.13, 0.05], [0.3, -0.08, 0.05], [1.05, -0.08, 0.08], [1.05, 0.08, 0.08], [0.3, 0.08, 0.05], [0.1, 0.13, 0.05], [-0.2, 0.13, 0.12]], 0.09, { bevel: 0.02 }), '#aab3bd', { parent: h }).position.z = 0.52; mesh(rbox(0.68, 0.24, 0.17, 0.08), C.force, { parent: h }).position.set(0.78, 0, 0.475); mesh(rodT(0.09, 0, 0.44, 0.02, { axis: 'z' }), '#8b96a3', { parent: h }); mesh(nutG(0.085).rotateX(Math.PI / 2), '#9aa4b0', { parent: h }).position.z = 0.52; let k = 0; g.set = (v, e = 1) => { k = lerp(k, v, e); b.rotation.z = h.rotation.z = (1 - k) * Math.PI / 2; face.material.color.copy(z.F.color); }; g.set(0); return g; }

  // 外嚙合齒輪泵：左進右出；turn(φ) 下齒輪逆時針轉 φ；tint(進口壓力, 出口壓力)。放大示意，排量 D（場景體積／轉）由畫出來的齒間空間算
  function pump(parent, x, y, { m = 0.16, z = 10, b = 0.8, ref = 150, hp = 0.22 } = {}) {
    const g = grp(parent, x, y, 0), a = pair(m, z, z).a, { ra, rf } = radii(m, z), Rc = ra + 0.03, Xp = Rc + 0.32, ph = meshPhase(z), off = 20 * Math.PI / 180, arc = (cy, t0, t1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(t0, t1, i / n); return new THREE.Vector2(Math.cos(t) * Rc, cy + Math.sin(t) * Rc); }), v2 = (p, q) => new THREE.Vector2(p, q);
    const W = Rc + 0.2, H = a / 2 + Rc + 0.36, A_ = '#b4bdc8', half = s => { const up = arc(0, Math.PI + off, -off).map(p => [p.x, s * (a / 2 + p.y), 0]); return roundShape([[Xp, s * hp, 0], [Xp, s * (hp + 0.32), 0.1], [W + 0.02, s * (hp + 0.42), 0.12], [W, s * H, 0.42], [-W, s * H, 0.42], [-W - 0.02, s * (hp + 0.42), 0.12], [-Xp, s * (hp + 0.32), 0.1], [-Xp, s * hp, 0], ...up]); };   // 前蓋拆掉：上下兩半是同一塊殼，中間是進出油道
    for (const s of [1, -1]) cast(slab(half(s), b + 0.1, { bevel: 0.035 }).translate(0, 0, 0.012), A_, { parent: g, rough: 0.42 }); cast(slab([[-Xp, -H - 0.06, 0.45], [Xp, -H - 0.06, 0.45], [Xp, H + 0.06, 0.45], [-Xp, H + 0.06, 0.45]], 0.4, { bevel: 0.07 }).translate(0, 0, -b - 0.06), '#7f8b98', { parent: g });
    { const q = [[W - 0.24, H - 0.26], [-W + 0.24, H - 0.26], [0, H - 0.17], [W - 0.24, -H + 0.26], [-W + 0.24, -H + 0.26], [0, -H + 0.17]]; mesh(merge(q.flatMap(([X, Z]) => [rodT(0.055, -0.1, 0.2, 0.02, { axis: 'z', n: 16 }).translate(X, Z, 0), tubeT(0.056, 0.1, 0.0, 0.028, 0.012, { axis: 'z', n: 20 }).translate(X, Z, 0)])), '#8b96a3', { parent: g }); }   // 前蓋的雙頭螺栓
    const flat = zz => { const mt = new THREE.MeshBasicMaterial(); return (geo, par) => { const o = new THREE.Mesh(geo.translate(0, 0, zz), mt); o.raycast = () => {}; par.add(o); return mt; }; };
    const quad = s => new THREE.Shape([v2(0, a / 2), v2(s * Rc * Math.cos(off), a / 2 - Rc * Math.sin(off)), v2(s * Xp, hp), v2(s * Xp, -hp), v2(s * Rc * Math.cos(off), -a / 2 + Rc * Math.sin(off)), v2(0, -a / 2)]);
    const mi = flat(-0.3)(new THREE.ShapeGeometry(quad(-1)), g), mo = flat(-0.3)(new THREE.ShapeGeometry(quad(1)), g);
    const gs = new THREE.Shape(profile(m, z)), ho = new THREE.Path(); ho.absarc(0, 0, m * 1.55, 0, TAU, true); gs.holes.push(ho); const gg = slab(gs, b, { bevel: 0.014, seg: 16, bs: 1 }); gg.userData.flatFront = true;
    const gear = [-1, 1].map(s => { const o = grp(g, 0, s * a / 2, 0); mesh(gg, s < 0 ? C.pist : '#f2b25a', { parent: o }); mesh(turned([[0, -b], [m * 1.5, -b], [m * 1.5, 0.05], [m * 1.12, 0.05], [m * 1.12, 0.2], [0, 0.2]], 0.02, { axis: 'z', n: 24 }), '#dde3ea', { parent: o }); mesh(rbox(m * 1.1, m * 0.62, 0.06, 0.02).translate(m * 1.5, 0, 0.0), C.ink, { parent: o, line: false }); mesh(tubeT(m * 1.16, m * 1.4, 0.05, 0.075, 0.01, { axis: 'z', n: 40 }), '#3f4853', { parent: o, line: false });
      { const g1 = merge(Array.from({ length: z }, (_, i) => new THREE.RingGeometry(rf * 0.86, Rc - 0.012, 5, 1, i * TAU / z, TAU / z))).translate(0, 0, -0.07), n = g1.attributes.position.count, k = new THREE.BufferAttribute(new Float32Array(n * 3), 3); g1.setAttribute('color', k); const s1 = new THREE.Mesh(g1, new THREE.MeshBasicMaterial({ vertexColors: true })); s1.raycast = () => {}; o.add(s1); o.sec = Array.from({ length: z }, (_, i) => [{ set: c => { for (let q = i * n / z; q < (i + 1) * n / z; q++) k.setXYZ(q, c.r, c.g, c.b); k.needsUpdate = true; } }, (i + 0.5) * TAU / z]); } return o; });
    const tc = new THREE.Color(); let phi = 0; const P = { g, a, Rc, Xp, Rm: (ra + rf) / 2, gear, H, W, D: Math.PI * (ra * ra - rf * rf) * 0.92 * b, get phi() { return phi; },
      turn(f) { phi = f; gear[0].rotation.z = Math.PI / 2 + f; gear[1].rotation.z = Math.PI / 2 + ph - f; },
      tint(p0, p1) { ramp(p0 / ref, mi.color); ramp(p1 / ref, mo.color); gear.forEach((o, i) => o.sec.forEach(([mt, t]) => { let w = (o.rotation.z + t) % TAU; if (i === 0) w = -w; w = ((w * 180 / Math.PI) % 360 + 360) % 360;   // 上齒輪的角度；下齒輪上下鏡像
        const k = w <= 200 ? clamp(((200 - w) / 220 - 0.72) / 0.2, 0, 1) : w > 270 ? 1 : 0; mt.set(ramp(lerp(p0, p1, k) / ref, tc)); })); },
      lanes(n, a0, a1) { const S = P.D / (4 * Math.PI * P.Rm), L = s => Array.from({ length: 25 }, (_, i) => { const t = lerp(200, -20, i / 24) * Math.PI / 180; return [x + Math.cos(t) * P.Rm * 1.05, y + s * (a / 2 + Math.sin(t) * P.Rm * 1.05)]; }); n.path(a0, L(1), 0.16, { S, z: 0.03 }); n.path(a1, L(-1), 0.16, { S, z: 0.03 }); } };
    P.turn(0); P.tint(0, 0); return P;
  }
  // 敞口油箱：x0–x1、y0–y1，深 d；level 油面高度
  function tank(parent, x0, x1, y0, y1, zn, d = 1.7) { const g = grp(parent), w = 0.07, L = 0.2, s = roundShape([[x0 - w, y0 - w, 0.14], [x1 + w, y0 - w, 0.14], [x1 + w, y1 - w, 0.03], [x1 + L, y1 - w, 0.03], [x1 + L, y1, 0.03], [x1, y1, 0.05], [x1, y0, 0.08], [x0, y0, 0.08], [x0, y1, 0.05], [x0 - L, y1, 0.03], [x0 - L, y1 - w, 0.03], [x0 - w, y1 - w, 0.03]]), cx = (x0 + x1) / 2;   // 折彎鈑金：兩側與後方都有翻邊
    mesh(new THREE.ExtrudeGeometry(s, { depth: d + 0.1, bevelEnabled: false }).translate(0, 0, -d), C.tank, { parent: g, cut: true }); mesh(merge([rbox(x1 - x0 + 2 * w, y1 - y0 + w, 0.08, 0.03).translate(cx, (y0 + y1 - w) / 2, -d - 0.04), rbox(x1 - x0 + 2 * L, w, 0.3, 0.02).translate(cx, y1 - w / 2, -d - 0.12)]), C.tank, { parent: g }); mesh(merge([x0 + 0.5, x1 - 0.5].flatMap(q => [0.35, d - 0.35].map(z => turned([[0, -0.2], [0.16, -0.2], [0.24, 0], [0, 0]], 0.02, { n: 16 }).translate(q, y0 - w, -z)))), '#3a3f46', { parent: g });
    const o = oil(boxG(x1 - x0 - 0.03, 1, d + 0.07).translate((x0 + x1) / 2, 0.5, -d / 2 + 0.065), zn, g); o.position.y = y0 + 0.015; g.level = y => { o.scale.y = Math.max(0.02, y - y0); }; g.level(lerp(y0, y1, 0.7)); return g; }
  return { ...MC, V, grp, pt, at, boxG, zone, oil, net, pipe, unions, cylinder, piston, chrome, plateau, colG, arrow, weight, gauge, check, tap, pump, tank, PW };
}
