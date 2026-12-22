// 原理圖鑑｜漸開線正齒輪產生器（齒數可即時改變的頁面用；固定齒數的曳引機齒輪見 tr-cad.js）
// 壓力角 20°；齒數少於 17 時加正轉位避免根切（undercut），中心距依轉位後的嚙合壓力角計算，所以任兩個齒輪都能正確咬合。
// 軸沿 z、齒寬置中在 z = 0，第 0 齒的中心線朝 +x。
import * as THREE from 'three';
const A = 20 * Math.PI / 180, inv = a => Math.tan(a) - a;
export const shiftOf = z => Math.max(0, (17 - z) / 17);
// 兩齒輪的中心距與嚙合節圓半徑（單位同模數 m）
export function pair(m, z1, z2) {
  const t = 2 * Math.tan(A) * (shiftOf(z1) + shiftOf(z2)) / (z1 + z2) + inv(A); let w = A + 0.01;
  for (let i = 0; i < 20; i++) w -= (inv(w) - t) / Math.tan(w) ** 2;
  const a = m * (z1 + z2) / 2 * Math.cos(A) / Math.cos(w); return { a, r1: a * z1 / (z1 + z2), r2: a * z2 / (z1 + z2) };
}
export const meshPhase = z2 => Math.PI + Math.PI / z2;   // 齒輪 1 角度為 0 時，右邊的齒輪 2 要轉到的角度
export function radii(m, z) { const x = shiftOf(z); return { r: m * z / 2, rb: m * z / 2 * Math.cos(A), ra: m * (z / 2 + 1 + x * 0.85), rf: m * (z / 2 - 1.25 + x) }; }
// 一圈齒形（逆時針點列）
export function profile(m, z, n = 7) {
  const x = shiftOf(z), { r, rb, ra, rf } = radii(m, z), half = R => Math.PI / (2 * z) + 2 * x * Math.tan(A) / z + inv(A) - inv(Math.acos(Math.min(1, rb / R))) - 0.012 * m / r;   // 最後一項：齒隙
  const r0 = Math.max(rb, rf), side = [];
  for (let i = 0; i <= n; i++) { const R = r0 + (ra - r0) * (i / n) ** 1.4; side.push([R, Math.max(0.0005, half(R))]); }
  const h0 = side[0][1], pitch = Math.PI / z, hr = Math.min(h0 + 0.35 * (pitch - h0), pitch * 0.96), pts = [];
  for (let k = 0; k < z; k++) { const c = 2 * Math.PI * k / z, P = (R, a) => pts.push(new THREE.Vector2(R * Math.cos(c + a), R * Math.sin(c + a)));
    P(rf, -hr); if (rf < r0) P(rf + (r0 - rf) * 0.35, -(h0 + (hr - h0) * 0.35));
    for (const [R, a] of side) P(R, -a); for (const [R, a] of [...side].reverse()) P(R, a);
    if (rf < r0) P(rf + (r0 - rf) * 0.35, h0 + (hr - h0) * 0.35); P(rf, hr); }
  return pts;
}
const ext = (s, w) => { const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 40 }); g.translate(0, 0, -w / 2); g.userData.flatFront = true; return g; };
const hole = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
// 齒圈＋腹板＋輪轂（大齒輪腹板內凹、開減重孔）；回傳 { rim, web, hub } 幾何，web 可能是 null
export function gearParts(m, z, w, bore = 0.18) {
  const { rf } = radii(m, z), hubR = Math.min(bore * 2.1, rf * 0.72), rin = rf - Math.max(1.6 * m, rf * 0.13), big = rin > hubR * 1.7;
  const s = new THREE.Shape(profile(m, z)); s.holes.push(hole(0, 0, big ? rin : bore));
  let web = null; if (big) { const d = new THREE.Shape(); d.absarc(0, 0, rin + 0.01, 0, Math.PI * 2, false); d.holes.push(hole(0, 0, bore)); const rm = (rin + hubR) / 2, rh = Math.min((rin - hubR) * 0.34, rm * 0.42);
    if (rh > 0.12) for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * Math.PI * 2; d.holes.push(hole(Math.cos(a) * rm, Math.sin(a) * rm, rh)); } web = ext(d, w * 0.36); }
  const h = new THREE.Shape(); h.absarc(0, 0, hubR, 0, Math.PI * 2, false); h.holes.push(hole(0, 0, bore));
  return { rim: ext(s, w), web, hub: ext(h, w * 1.25) };
}
