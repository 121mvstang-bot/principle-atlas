// 原理圖鑑｜行星齒輪組（#ecvt 與 Corolla Cross 的變速驅動共用）：太陽 30、行星 23（4 顆）、環 78（內齒）。用法見 /home/claude/CROSS_API.md
// 30 + 2 × 23 = 76，比 78 少 2，標準齒輪湊不起來，所以三種齒輪都做轉位（profile shift）：中心距取 27 m（太陽側標準值 26.5 m、環側 27.5 m 的中間）。
//   太陽 x = +0.30、行星 +0.233、環 −0.230；嚙合壓力角 22.7°／16.8°。轉位量怎麼分配與模數是本站設定（推測），齒數有出處（CROSS.md）。
// 裝得進去的條件：(30 + 78) ÷ 4 = 27，整數，4 顆行星可以均分。
// 軸沿 z、齒寬置中在 z = 0，角度逆時針為正、弧度。長度都是模數 m 的倍數再乘上 m。
import * as THREE from 'three';
const AL = 20 * Math.PI / 180, TAU = Math.PI * 2, inv = a => Math.tan(a) - a;
export const PLANET = (() => {
  const zs = 30, zp = 23, zr = 78, n = 4, a = 27, wS = Math.acos((zs + zp) / 2 * Math.cos(AL) / a), wR = Math.acos((zr - zp) / 2 * Math.cos(AL) / a);
  const sum = (inv(wS) - inv(AL)) * (zs + zp) / (2 * Math.tan(AL)), dif = (inv(wR) - inv(AL)) * (zr - zp) / (2 * Math.tan(AL)), xs = 0.3, xp = sum - xs, xr = xp + dif;
  return { zs, zp, zr, n, a, xs, xp, xr, wS, wR, rho: zs / zr, toSun: zs / (zs + zr), toRing: zr / (zs + zr) };   // toSun = 0.278：行星架扭矩分到太陽的比例
})();
// 各圓的半徑（a 中心距；rs、rp 太陽與行星的嚙合節圓；tip 齒頂、root 齒根；環的 tip 在內側）
export function planetRadii(m = 1) { const { zs, zp, zr, a, xs, xp, xr } = PLANET; return { a: a * m, sun: { r: a * zs / (zs + zp) * m, tip: (zs / 2 + 1 + xs) * m, root: (zs / 2 - 1.25 + xs) * m }, planet: { r: a * zp / (zs + zp) * m, tip: (zp / 2 + 1 + xp) * m, root: (zp / 2 - 1.25 + xp) * m }, ring: { r: a * zr / (zr - zp) * m, tip: (zr / 2 - 1 + xr) * m, root: (zr / 2 + 1.25 + xr) * m } }; }

// ---------- 運動：給兩個轉角（或轉速），算其餘的 ----------
// 轉速：30 太陽 + 78 環 = 108 行星架。三個給兩個，第三個填 null
export function planetSpeed({ sun = null, carrier = null, ring = null }) { const { zs, zr } = PLANET; if (sun === null) sun = ((zs + zr) * carrier - zr * ring) / zs; else if (carrier === null) carrier = (zs * sun + zr * ring) / (zs + zr); else if (ring === null) ring = ((zs + zr) * carrier - zs * sun) / zr; return { sun, carrier, ring, planet: carrier - (sun - carrier) * zs / PLANET.zp }; }   // planet：行星齒輪對地的自轉
// 擺姿勢：sun、carrier 是累積轉角。回傳每個網格的 rotation.z；planets[i] = { x, y, rot }（中心位置、對地轉角）。齒會剛好對上
export function planetPose(m, sun, carrier) { const { zs, zp, zr, n, a } = PLANET, ring = ((zs + zr) * carrier - zs * sun) / zr; return { sun, carrier, ring, planets: Array.from({ length: n }, (_, i) => { const f = carrier + i * TAU / n; return { x: a * m * Math.cos(f), y: a * m * Math.sin(f), rot: f + Math.PI - Math.PI / zp + zs / zp * (f - sun) }; }) }; }

// ---------- 齒形：逆時針點列（Vector2） ----------
// 外齒（z 齒、轉位 x）；space = true 時輸出內齒輪的「齒間」輪廓（拿來當環齒輪的內孔）
export function toothRing(m, z, x, { n = 6, space = false } = {}) {
  const r = z / 2, rb = r * Math.cos(AL), ra = r + (space ? 1.25 : 1) + x, rf = r - (space ? 1 : 1.25) + x, lash = (space ? 1 : -1) * 0.022 / r, half = R => Math.PI / (2 * z) + 2 * x * Math.tan(AL) / z + inv(AL) - inv(Math.acos(Math.min(1, rb / R))) + lash, r0 = Math.max(rb * 1.001, rf), S = [], P = [];
  const inS = space ? ra - 0.22 : ra;   // 內齒的齒根做圓角
  for (let i = 0; i <= n; i++) { const R = r0 + (inS - r0) * (i / n) ** 1.3; S.push([R, half(R)]); } const pitch = Math.PI / z, h0 = S[0][1], hr = Math.min(h0 + 0.32 * (pitch - h0), pitch * 0.94), top = S[n][1];
  for (let k = 0; k < z; k++) { const c = TAU * k / z, p = (R, q) => P.push(new THREE.Vector2(R * m * Math.cos(c + q), R * m * Math.sin(c + q)));
    if (!space) { p(rf, -hr); if (rf < r0 - 0.05) p(rf + (r0 - rf) * 0.4, -(h0 + (hr - h0) * 0.3)); } for (const [R, q] of S) p(R, -q); if (space) { p(ra, -top * 0.72); p(ra, top * 0.72); } for (const [R, q] of [...S].reverse()) p(R, q);
    if (!space) { if (rf < r0 - 0.05) p(rf + (r0 - rf) * 0.4, h0 + (hr - h0) * 0.3); p(rf, hr); } }
  return P;
}
// 沿 z 拉伸並扭轉（斜齒），兩端倒角 b；outer、holes 都是點列，twist = 整個齒寬扭轉的弧度
const offset = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return new THREE.Vector2(p.x - y / l * d, p.y + x / l * d); });
const rot = (p, a) => [p.x * Math.cos(a) - p.y * Math.sin(a), p.x * Math.sin(a) + p.y * Math.cos(a)];
export function twistGear({ outer, inner = null, w, b = 0, twist = 0, innerTwist = twist, steps = 4 }) {
  const pos = [], nor = [], put = (A, B, C) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1; pos.push(...A, ...B, ...C); for (let i = 0; i < 3; i++) nor.push(N[0] / l, N[1] / l, N[2] / l); };
  const h = w / 2, L = [[-h, b], ...Array.from({ length: steps + 1 }, (_, i) => [-h + b + (w - 2 * b) * i / steps, 0]), [h, b]]; if (!b) { L.shift(); L.pop(); }
  const wall = (P, tw, s) => { const R = L.map(([z, d]) => (d ? offset(P, s * d) : P).map(p => [...rot(p, tw * z / w), z])); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < P.length; i++) { const k = (i + 1) % P.length; if (s > 0) { put(R[j][i], R[j][k], R[j + 1][k]); put(R[j][i], R[j + 1][k], R[j + 1][i]); } else { put(R[j][i], R[j + 1][k], R[j][k]); put(R[j][i], R[j + 1][i], R[j + 1][k]); } } return R; };
  const O = wall(outer, twist, 1), I = inner ? wall(inner, innerTwist, -1) : null;
  for (const e of [0, O.length - 1]) { const o = O[e].map(p => new THREE.Vector2(p[0], p[1])), i = I ? I[e].map(p => new THREE.Vector2(p[0], p[1])) : null, T = THREE.ShapeUtils.triangulateShape(o, i ? [i.slice().reverse()] : []), all = i ? [...o, ...i.slice().reverse()] : o, z = O[e][0][2]; for (const [p, q, r] of T) { const A = [all[p].x, all[p].y, z], B = [all[q].x, all[q].y, z], C = [all[r].x, all[r].y, z], up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; if (up === (e > 0)) put(A, B, C); else put(A, C, B); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const circ = (r, n) => Array.from({ length: n }, (_, i) => new THREE.Vector2(r * Math.cos(i / n * TAU), r * Math.sin(i / n * TAU)));
// 一整組齒輪的幾何（未合併，各自置中）。helix：斜齒角（度，節圓上），0 = 正齒。bore：太陽孔、行星孔半徑；ringR：環的外半徑，或傳 ringOuter（點列，例如外圈 65 齒）
export function planetSet({ m = 0.1, w = 1, helix = 20, bore = [8, 6].map(v => v * m), ringR = 44 * m, ringOuter = null, b = 0.16 * m, n = 6, steps = 4 } = {}) {
  const { zs, zp, zr, xs, xp, xr } = PLANET, t = Math.tan(helix * Math.PI / 180) * w / m, tw = z => 2 * t / z;
  return { sun: twistGear({ outer: toothRing(m, zs, xs, { n }), inner: circ(bore[0], 48), w, b, twist: tw(zs), innerTwist: 0, steps }), planet: twistGear({ outer: toothRing(m, zp, xp, { n }), inner: circ(bore[1], 40), w, b, twist: -tw(zp), innerTwist: 0, steps }),
    ring: twistGear({ outer: ringOuter || circ(ringR, 120), inner: toothRing(m, zr, xr, { n, space: true }), w: w * 1.08, b, twist: 0, innerTwist: -tw(zr) * 1.08, steps }), radii: planetRadii(m), pose: (s, c) => planetPose(m, s, c) };
}
