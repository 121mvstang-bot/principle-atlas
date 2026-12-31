// 原理圖鑑｜引擎種類：轉子引擎（Wankel，單轉子；轉子平面 = x–y，偏心軸沿 z，讀者在 +z）
// 殼體是鑄件：外旋輪線內壁、一圈冷卻水道、水道之間的拉緊螺栓、前後側板。尺寸為示意比例（生成半徑 1、偏心距 0.15）。
import * as THREE from 'three';
import { COL, lathe, merge } from './engine-parts.js?v=1500';
import { cad } from './engines-recip.js?v=1500';
import { putCast } from './engines-two.js?v=1500';
import { TAU, DEG, PH, partKit, gasMat, flow, tube, curve, mod, box, cylZ, G } from './engines-models.js?v=1500';

const ext = (s, d, { b = 0.012, z = 0, seg = 24 } = {}) => new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: seg }).translate(0, 0, z - d / 2 + b);
const shp = P => { const s = new THREE.Shape(); P.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p.x ?? p[0], p.y ?? p[1])); s.closePath(); return s; };
const path = P => { const s = new THREE.Path(); P.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p.x ?? p[0], p.y ?? p[1])); s.closePath(); return s; };
const circ = (x, y, r) => new THREE.Path().absarc(x, y, r, 0, TAU, true);
const lw = (p, o) => lathe(p.map(([r, y]) => [r * 20, y * 20]), o), lz = (p, o) => lw(p, o).rotateX(Math.PI / 2);   // 旋轉體（單位 = 場景單位），lz：軸沿 z

export function rotary(kit, set = null) {
  const cast = set && (set.cad || set.own), isCad = !!(set && set.cad);   // cast：剖開的鑄件（engine-cast-rotary.js，1 單位 = 100 mm）；沒有就用下面的程序幾何
  const P = partKit(kit), M = (g, pk, c, o) => P.M(g, pk, COL[c] || c, o), group = new THREE.Group(), R = 1.0, e = 0.15, D = 0.6, B = 0.3, HD = D + 0.04;
  const troch = al => new THREE.Vector2(e * Math.cos(3 * al) + R * Math.cos(al), e * Math.sin(3 * al) + R * Math.sin(al));
  const off = (al, d) => { const p = troch(al), q = troch(al + 1e-3), t = q.sub(p).normalize(); return new THREE.Vector2(p.x + t.y * d, p.y - t.x * d); };   // 內壁往外偏移 d
  const ring = (d, n = 200) => Array.from({ length: n }, (_, i) => off(i / n * TAU, d));
  const BOLT = [0, 24, 46, 68, 112, 134, 156, 180, 204, 226, 254, 286, 314, 336].map(d => d * DEG);
  const front = new THREE.Group(); group.add(front);
  const ALL = new THREE.Group(), keepAll = isCad ? /rportx|rbackx/ : /^$/, CUT = new THREE.Group(), FULL = new THREE.Group(), PK = { rhousex: 'housing', rwaterx: 'wj', rfrontx: 'side', rbackx: 'side', rboltx: 'tbolt', rportx: 'rport' }; for (const g of [ALL, CUT, FULL]) { g.scale.setScalar(0.2); group.add(g); } let done = false;
  if (cast) for (const [k, pk] of Object.entries(PK)) putCast(P, cast, k, pk, keepAll.test(k) ? ALL : CUT, { outline: !/bolt|port|water/.test(k) });
  const buildFull = own => { if (done || !own) return; done = true; for (const [k, pk] of Object.entries(PK)) if (!keepAll.test(k)) for (const q of ['', 'Q']) putCast(P, own, k + q, pk, FULL, { outline: !/bolt|port|water/.test(k) }).forEach(m => { if (m.userData.sec) m.visible = false; }); setCut(cut); };
  if (!cast) {
  // 中間殼體
  const hs = shp(ring(0.36)); hs.holes.push(path(ring(0).reverse()));
  const skip = d => (d > 68 && d < 112) || (d > 226 && d < 254) || (d > 286 && d < 314), wet = [];   // 火星塞、排氣口、進氣口附近不開水道
  BOLT.forEach((a, i) => { let b = BOLT[(i + 1) % BOLT.length]; if (b < a) b += TAU; const m = (a + b) / 2 / DEG % 360; if (skip(m)) return; const g = 5.5 * DEG, n = 14, o = [], q = []; for (let k = 0; k <= n; k++) { const t = a + g + (b - a - 2 * g) * k / n; o.push(off(t, 0.285)); q.push(off(t, 0.095)); } const loop = o.concat(q.reverse()); wet.push(loop); hs.holes.push(path(loop.slice().reverse())); });
  for (const a of BOLT) { const p = off(a, 0.2); hs.holes.push(circ(p.x, p.y, 0.05)); }
  group.add(M(ext(hs, HD, { b: 0.014 }), 'housing', '#8e98a3'));
  const liner = shp(ring(0.03)); liner.holes.push(path(ring(0).reverse())); group.add(M(ext(liner, HD + 0.004, { b: 0 }), 'housing', '#dfe4e9', { outline: false }));   // 鍍鉻的滑動面
  const wm = new THREE.MeshBasicMaterial({ color: COL.water }); wm.userData.pk = 'wj'; const wj = new THREE.Mesh(merge(wet.map(p => new THREE.ShapeGeometry(shp(p)))), wm); wj.userData.pk = 'wj'; wj.position.z = 0.12; group.add(wj);
  // 後側板（一直顯示）、前側板（不剖切時）、拉緊螺栓
  const plate = holeR => { const s = shp(ring(0.39)); s.holes.push(circ(0, 0, holeR)); return s; };
  const back = M(ext(plate(0.2), 0.16, { z: -HD / 2 - 0.08 }), 'side', 'head'), backFace = M(new THREE.ShapeGeometry(plate(0.2)).translate(0, 0, -HD / 2 + 0.003), 'side', '#aeb8c3', { outline: false }); group.add(back, backFace);
  front.add(M(ext(plate(0.17), 0.16, { z: HD / 2 + 0.08 }), 'side', 'head'), M(lz([[0.17, 0.46], [0.46, 0.46], [0.46, 0.5], [0.36, 0.53], [0.34, 0.62], [0.17, 0.62]], { seg: 48 }), 'side', 'head'));
  { const ribs = []; for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, g = box(0.5, 0.05, 0.09).translate(0.66, 0, 0.5).rotateZ(a); ribs.push(g); } front.add(M(merge(ribs), 'side', 'head')); }
  const bh = (z, s) => merge(BOLT.map(a => { const p = off(a, 0.2); return merge([cylZ(0.062, 0.05, 6).translate(p.x, p.y, z + s * 0.035), cylZ(0.078, 0.016, 18).translate(p.x, p.y, z)]); }));
  front.add(M(bh(HD / 2 + 0.168, 1), 'tbolt', 'spring', { outline: false })); group.add(M(merge(BOLT.map(a => { const p = off(a, 0.2); return cylZ(0.036, HD + 0.06, 14).translate(p.x, p.y, 0); })), 'tbolt', 'steel', { outline: false }));
  }
  // 轉子：前面看得到內齒圈，後面是軸承
  const rotG = new THREE.Group(); group.add(rotG);
  const apexAng = [0, 120, 240].map(d => d * DEG), ap = apexAng.map(t => new THREE.Vector2(R * Math.cos(t), R * Math.sin(t)));
  const flankPts = ap.map((p0, k) => { const p1 = ap[(k + 1) % 3], mid = p0.clone().add(p1).multiplyScalar(0.5), n = mid.clone().normalize(), cp = mid.clone().add(n.multiplyScalar(B)), pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector2((1 - t) ** 2 * p0.x + 2 * t * (1 - t) * cp.x + t * t * p1.x, (1 - t) ** 2 * p0.y + 2 * t * (1 - t) * cp.y + t * t * p1.y)); } return pts; });   // 轉子座標下每個面的曲線（面 k：頂點 k → k+1）
  const body = f => shp(flankPts.flatMap(p => p.slice(0, -1)).map(p => p.clone().multiplyScalar(f))), gearR = 3 * e, RD = D - 0.04;   // 內齒圈節圓 = 3e，固定齒輪 = 2e（齒數比 3:2）
  if (isCad) { const g = new THREE.Group(); g.scale.setScalar(0.2); rotG.add(g); putCast(P, cast, 'rotorx', 'rotor', g); }
  else {
  { const a = body(0.995), c = body(0.995); a.holes.push(circ(0, 0, 0.545)); c.holes.push(circ(0, 0, 0.42));
    for (const t of apexAng) { const x = 0.71 * Math.cos(t), y = 0.71 * Math.sin(t), h = new THREE.Path(), P3 = [0, 1, 2].map(k => [x + 0.105 * Math.cos(t + k * TAU / 3), y + 0.105 * Math.sin(t + k * TAU / 3)]); P3.forEach((p, i) => { const q = P3[(i + 1) % 3], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (!i) h.moveTo((P3[2][0] + p[0]) / 2, (P3[2][1] + p[1]) / 2); h.quadraticCurveTo(p[0], p[1], m[0], m[1]); }); a.holes.push(h); }
    rotG.add(M(ext(a, 0.2, { z: RD / 2 - 0.1, b: 0.014 }), 'rotor', '#d9dee4'), M(ext(c, RD - 0.2, { z: -0.1, b: 0.006 }), 'rotor', '#c3cad2')); }
  for (let k = 0; k < 3; k++) { const p = flankPts[k].slice(2, -2).map(q => { const l = q.length(); return new THREE.Vector3(q.x * (1 - 0.075 / l), q.y * (1 - 0.075 / l), RD / 2 + 0.002); }); rotG.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 30, 0.009, 6), 'sseal', 'ring', { outline: false })); }
  { const S = [], C = []; for (const [i, p] of ap.entries()) { const t = apexAng[i]; S.push(box(0.12, 0.05, D - 0.02).translate(-0.06, 0, 0).rotateZ(t).translate(p.x * 1.0, p.y * 1.0, 0)); C.push(cylZ(0.045, RD + 0.012, 18).translate(p.x * 0.885, p.y * 0.885, 0)); } rotG.add(M(merge(S), 'apex', '#e8590c'), M(merge(C), 'sseal', 'steel', { outline: false })); }
  }
  // 齒輪：漸尖的齒
  const gear = (rp, n, h, internal) => { const P = []; for (let i = 0; i < n; i++) for (const [f, k] of [[0, -1], [0.18, -0.9], [0.36, 0.9], [0.64, 0.9], [0.82, -0.9]]) { const t = (i + f) / n * TAU, r = rp + (internal ? -1 : 1) * k * h / 2; P.push([r * Math.cos(t), r * Math.sin(t)]); } return P; };
  // 內齒圈轉半齒，齒頂才會對到固定齒輪的齒谷
  if (!isCad) { const s = new THREE.Shape(); s.absarc(0, 0, 0.543, 0, TAU); s.holes.push(path(gear(gearR, 36, 0.05, true).reverse())); rotG.add(M(ext(s, 0.17, { z: RD / 2 - 0.095, b: 0.004 }).rotateZ(Math.PI / 36), 'ring', 'cam')); rotG.add(M(lz([[0.36, -0.27], [0.42, -0.27], [0.42, 0.07], [0.36, 0.07]], { seg: 48 }), 'rbear', 'brass', { outline: false })); }
  const statG = new THREE.Group(); group.add(statG); if (isCad) { const g = new THREE.Group(); g.scale.setScalar(0.2); statG.add(g); putCast(P, cast, 'rgearx', 'stat', g); } else { const s = shp(gear(2 * e, 24, 0.05, false)); s.holes.push(circ(0, 0, 0.165)); statG.add(M(ext(s, 0.2, { z: RD / 2 - 0.08, b: 0.004 }), 'stat', '#b8792a')); if (cast) { statG.add(M(lz([[0.165, 0.28], [0.228, 0.28], [0.228, 0.345], [0.165, 0.345]], { seg: 40 }), 'stat', '#b8792a')); statG.add(M(lz([[0.152, 0.35], [0.181, 0.35], [0.181, 0.625], [0.152, 0.625]], { seg: 40 }), 'main', 'brass', { outline: false })); } else statG.add(M(lz([[0.165, 0.27], [0.24, 0.27], [0.24, 0.5], [0.165, 0.5]], { seg: 36 }), 'stat', '#b8792a')); }
  // 偏心軸、後端
  const shG = new THREE.Group(); group.add(shG);
  shG.add(M(lz([[0, 0.84], [0.1, 0.84], [0.12, 0.82], [0.12, isCad ? 0.66 : 0.54], [isCad ? 0.179 : 0.15, isCad ? 0.64 : 0.52], [isCad ? 0.179 : 0.15, 0.08], [0, 0.08]], { seg: 36 }), 'eshaft', 'crank'), M(cylZ(0.355, 0.33, 48).translate(e, 0, -0.1), 'eshaft', 'crank'), M(lz([[0, -0.27], [0.18, -0.27], [0.18, -0.72], [0.12, -0.74], [0.12, -1.24], [0.1, -1.26], [0, -1.26]], { seg: 36 }), 'eshaft', 'crank'));
  if (cast) { const g = new THREE.Group(); g.scale.setScalar(0.2); shG.add(g); putCast(P, cast, 'rflyx', 'flywheel', g); }   // 平衡重飛輪跟著偏心軸轉
  shG.add(M(cylZ(0.05, 0.004, 20).translate(e + 0.2, 0, 0.068), 'eshaft', 'brass', { outline: false }));
if (!cast) {
  { const s = new THREE.Shape(); s.absarc(0, 0, 0.62, 200 * DEG, 340 * DEG); s.absarc(0, 0, 0.24, -10 * DEG, 190 * DEG); s.closePath(); shG.add(M(ext(s, 0.16, { z: -0.62 }).rotateZ(-Math.PI / 2), 'eshaft', 'cw')); }   // 配重：在偏心的另一側
  shG.add(M(lz([[0.12, -1.16], [0.2, -1.16], [0.22, -1.1], [0.36, -1.1], [0.36, -1.16], [0.44, -1.16], [0.44, -1.12], [0.37, -1.04], [0.44, -0.96], [0.44, -0.92], [0.36, -0.92], [0.36, -0.98], [0.22, -0.98], [0.2, -0.9], [0.12, -0.9]], { seg: 48 }), 'eshaft', 'steel'));
  } else shG.add(M(cylZ(0.024, 0.16, 16).scale(1, 1.4, 1).translate(0, 0.108, 0.74), 'eshaft', 'steel', { outline: false }));   // 前端只留軸頭與鍵，看得到後面的齒輪
  // 火星塞（上方短軸兩側）
  // CAD 版：火星塞軸線往外傾 11°、12°，塞座離內壁 37 mm（塞座在火星塞本地 y = 20 mm）
  const PLUGS = isCad ? [81, 100.5] : cast ? [82, 101] : [79, 101], wall = d => { const p = troch(d * DEG), t = (d < 90 ? 90 - 11 : 90 + 12) * DEG; return new THREE.Vector2(p.x + Math.cos(t) * 0.17, p.y + Math.sin(t) * 0.17); };
  for (const d of PLUGS) { const p = isCad ? wall(d) : off(d * DEG, cast ? 0.13 : 0.05), g = new THREE.Group(); g.position.set(p.x, p.y, 0); if (isCad) g.rotation.z = (d < 90 ? -11 : 12) * DEG; else if (cast) { const q = off(d * DEG, 1); g.rotation.z = Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2; } else g.rotation.z = (90 - d) * DEG * -0.55; for (const q of cad('plug')) { const m = M(q.g, 'rplug', q.c, { hull: q.hull, outline: q.ol }); m.scale.setScalar(isCad ? 0.952 : 0.92); g.add(m); } group.add(g); }
  const sparks = PLUGS.map(d => { const p = troch(d * DEG), s = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe066' })); s.position.set(p.x, p.y - 0.05, 0.28); s.raycast = () => {}; group.add(s); return s; });
  // 進氣管（右下）、排氣管（左下），用凸緣鎖在殼體上
  const pi = troch(-60 * DEG), pe = troch(-120 * DEG), side = s => { const p = s > 0 ? pi : pe; if (cast) return s > 0 ? [[0.5, -0.4, -0.26], [0.64, -0.5, -0.44], [0.95, -0.55, -0.5], [1.5, -0.55, -0.5], ...(isCad ? [[1.86, -0.42, -0.5], [2.04, -0.02, -0.5], [2.1, 0.4, -0.5]] : [])] : [[-0.5, -0.72, 0], [-0.72, -0.92, 0], [-1.06, -1.16, 0], [-1.45, -1.5, 0], [-1.72, -1.62, 0], [-2.3, -1.64, 0]]; return [[p.x + s * 0.01, p.y + 0.02, 0], [p.x + s * 0.12, p.y - 0.34, 0], [p.x + s * 0.17, p.y - 0.62, 0], [p.x + s * 0.17, p.y - 0.86, 0]]; }, inPts = side(1), exPts = side(-1);
  if (!cast) {
  group.add(M(tube(inPts, 0.12), 'inport', 'vin', { outline: false }), M(tube(exPts, 0.12), 'export', 'vex', { outline: false }));
  { const F = []; for (const s of [1, -1]) { const p = side(s), a = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]); const q = [p[0][0] + Math.cos(a) * 0.4, p[0][1] + Math.sin(a) * 0.4], sh = shp([[-0.15, -0.24], [0.15, -0.24], [0.2, -0.12], [0.2, 0.12], [0.15, 0.24], [-0.15, 0.24], [-0.2, 0.12], [-0.2, -0.12]]); sh.holes.push(circ(0, 0, 0.115)); F.push(ext(sh, 0.06).rotateX(Math.PI / 2).rotateZ(a + Math.PI / 2).translate(q[0], q[1], 0)); const E = p[3], c = new THREE.Shape(); c.absarc(0, 0, 0.19, 0, TAU); c.holes.push(circ(0, 0, 0.115)); F.push(ext(c, 0.05).rotateX(Math.PI / 2).translate(E[0], E[1] + 0.02, 0)); } group.add(M(merge(F), 'side', 'steel')); }
  // 支架：兩隻鑄鐵腳接到底座
  { const S = [], yb = -1.98; for (const s of [-1, 1]) for (const z of [-0.36, 0.2]) { const q = shp([[s * 0.98, -0.62], [s * 1.2, -0.5], [s * 1.36, -0.5], [s * 1.42, -0.9], [s * 1.34, yb + 0.1], [s * 1.12, yb + 0.1], [s * 1.14, -1.0]].sort(() => 0)); S.push(ext(q, 0.1, { z })); } const bs = shp([[-1.62, -0.56], [1.62, -0.56], [1.7, -0.48], [1.7, 0.4], [1.62, 0.48], [-1.62, 0.48], [-1.7, 0.4], [-1.7, -0.48]]), h = path([[-0.95, -0.32], [-0.95, 0.24], [0.95, 0.24], [0.95, -0.32]]); bs.holes.push(h); S.push(ext(bs, 0.12, { b: 0.02 }).rotateX(-Math.PI / 2).translate(0, yb + 0.05, 0)); group.add(M(merge(S), 'stand', 'stand'));
    group.add(M(merge([-1.52, 1.52].flatMap(x => [-0.36, 0.3].map(z => new THREE.CylinderGeometry(0.06, 0.06, 0.06, 6).translate(x, yb + 0.14, z)))), 'stand', 'steel', { outline: false })); }
  }
  const fin = flow(group, curve([...inPts].reverse().concat([[pi.x - 0.2, pi.y + 0.25, 0.2]])), '#1971c2', 6, 0.05), fex = flow(group, curve([[pe.x + 0.2, pe.y + 0.25, 0.2], ...exPts, ...(cast ? [] : [[exPts[3][0], exPts[3][1] - 0.25, 0]])]), '#495057', 7, 0.05);
  // 三個工作室（殼體弧 + 轉子面）
  const chMats = [0, 1, 2].map(() => { const m = gasMat(PH.in, { side: THREE.DoubleSide }); m.userData.pk = 'chamber'; return m; });
  const chambers = chMats.map(m => { const g = new THREE.BufferGeometry(), N = 25, ix = []; for (let i = 0; i < N - 1; i++) { const a = 2 * i; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: N * 6 }, (_, i) => i % 3 === 2 ? 1 : 0), 3)); g.setIndex(ix); const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.userData.pk = 'chamber'; me.position.z = 0.16; group.add(me); return me; });
  const phase = beta => ['in', 'comp', 'pow', 'ex'][Math.floor(mod(beta - 270 * DEG, TAU) / (Math.PI / 2)) % 4], faceBeta = (k, th) => th / 3 + apexAng[k] + Math.PI / 3;   // 面 k 的中線方向：θ/3 + 頂點角 + 60°
  const names = [['冷卻水道', -1.17, 0.62, 0.3], ['鍍鉻的滑動面', 0.98, -0.44, 0.31], ['前側殼（剖開）', 0.5, -0.86, 0.58], ['排氣管', -1.72, -1.24, 0.1], ...(isCad ? [['進氣管', 2.1, -0.2, -0.5]] : []), ['頂封', 0, 0, 0], ['固定齒輪座', 0.1, -0.44, 0.6]].filter(a => a[0] !== '頂封').map(([t, x, y, z]) => { const o = new THREE.Object3D(); o.position.set(x, y, z); group.add(o); return { obj: o, text: t, name: true }; });
  // 展示座：前後兩支橫樑托著腳座，排氣管從中間往左穿出去
  if (cast) { const rr = (a, b, q) => shp([[-a + q, -b], [a - q, -b], [a, -b + q], [a, b - q], [a - q, b], [-a + q, b], [-a, b - q], [-a, -b + q]]), L = [ext(rr(1.62, 0.95, 0.1), 0.12, { b: 0.018 }).rotateX(-Math.PI / 2).translate(0, -2.03, -0.05)];
    for (const z of [0.46, -0.46]) { L.push(ext(rr(1.3, 0.2, 0.03), 0.07, { b: 0.012 }).rotateX(-Math.PI / 2).translate(0, -1.538, z), ext(rr(1.3, 0.2, 0.03), 0.07, { b: 0.012 }).rotateX(-Math.PI / 2).translate(0, -1.94, z)); for (const x of [-0.92, 0.92]) L.push(ext(rr(0.13, 0.17, 0.03), 0.36, { b: 0.01 }).translate(x, -1.74, z)); } group.add(M(merge(L), 'stand', '#3e4854')); }
  // 排氣管尾端：焊上圓凸緣，三支螺栓準備接消音器；管子由底座上的管夾托住（管中心 x −1.735、y −1.65，外半徑 0.215）
  if (isCad) { const yc = -1.65, xe = -1.735, X = (g, x = 0) => g.rotateY(Math.PI / 2).translate(x, yc, 0), lathX = (p, x) => lz(p, { seg: 56 }).rotateY(Math.PI / 2).translate(x, yc, 0);
    group.add(M(lathX([[0.187, -0.045], [0.33, -0.045], [0.34, -0.035], [0.34, 0.035], [0.33, 0.045], [0.245, 0.045], [0.215, 0.085], [0.187, 0.085]], xe), 'rport', 'steel'));
    group.add(M(merge([90, 210, 330].flatMap(d => { const y = 0.285 * Math.sin(d * DEG), z = 0.285 * Math.cos(d * DEG); return [X(cylZ(0.026, 0.17, 14), xe - 0.02).translate(0, y, z), X(cylZ(0.046, 0.04, 6), xe + 0.065).translate(0, y, z)]; })), 'rport', 'spring', { outline: false }));
    const S = shp([[-0.34, -1.985], [0.34, -1.985], [0.34, -1.94], [0.25, -1.9], [0.25, yc], ...Array.from({ length: 17 }, (_, i) => [0.218 * Math.cos(-i / 16 * Math.PI), yc + 0.218 * Math.sin(-i / 16 * Math.PI)]), [-0.25, yc], [-0.25, -1.9], [-0.34, -1.94]]), B = shp([...Array.from({ length: 17 }, (_, i) => [0.25 * Math.cos(i / 16 * Math.PI), yc + 0.25 * Math.sin(i / 16 * Math.PI)]), [-0.36, yc], [-0.36, yc + 0.0], ...Array.from({ length: 17 }, (_, i) => [-0.218 * Math.cos(i / 16 * Math.PI), yc + 0.218 * Math.sin(i / 16 * Math.PI)])]);
    group.add(M(ext(S, 0.12, { b: 0.01 }).rotateY(Math.PI / 2).translate(-1.45, 0, 0), 'stand', '#3e4854'), M(ext(B, 0.09, { b: 0.006 }).rotateY(Math.PI / 2).translate(-1.45, 0, 0), 'stand', 'steel')); }
  let cut = true; function setCut(on) { cut = on; front.visible = !on; if (cast) { if (!on && !done) set.full().then(buildFull); const c = on || !done; CUT.visible = c; FULL.visible = !c; } chambers.forEach(c => { c.visible = on; }); }
  const tmp = new THREE.Color(), pc = new THREE.Color(PH.pow), pc2 = new THREE.Color('#ffc078');
  function update(th, dt) {
    const cx = e * Math.cos(th), cy = e * Math.sin(th), rot = th / 3, cs = Math.cos(rot), sn = Math.sin(rot); rotG.position.set(cx, cy, 0); rotG.rotation.z = rot; shG.rotation.z = th; let fire = false;
    // 殼體弧與轉子面之間的帶狀面：頂點數固定，每幀只改位置，不重建幾何
    for (let k = 0; k < 3; k++) { const a0 = rot + apexAng[k], fl = flankPts[k], at = chambers[k].geometry.attributes.position, A = at.array; for (let i = 0; i < 25; i++) { const o = troch(a0 + i / 24 * (TAU / 3)), q = fl[i], j = i * 6; A[j] = o.x; A[j + 1] = o.y; A[j + 3] = cx + q.x * cs - q.y * sn; A[j + 4] = cy + q.x * sn + q.y * cs; } at.needsUpdate = true;
      const b = faceBeta(k, th), ph = phase(b); if (ph === 'pow') { const q = mod(b - 90 * DEG, TAU) / (Math.PI / 2); chMats[k].color.copy(tmp.copy(pc).lerp(pc2, q)); if (q < 0.12) fire = true; } else chMats[k].color.set(PH[ph]); }
    sparks.forEach(s => { s.visible = cut && fire; });
    fin.on = [0, 1, 2].some(k => phase(faceBeta(k, th)) === 'in' && mod(faceBeta(k, th), TAU) > 280 * DEG); fex.on = [0, 1, 2].some(k => phase(faceBeta(k, th)) === 'ex' && mod(faceBeta(k, th), TAU) > 200 * DEG); fin.tick(dt); fex.tick(dt);
  }
  setCut(true); update(0, 0);
  return { group, update, setCut, rows: ['A', 'B', 'C'].map((l, k) => ({ label: '面 ' + l, k })), phaseAt: (row, th) => phase(faceBeta(row.k, th)), span: 1080, labels: cast ? names : [], legend: ['in', 'comp', 'pow', 'ex'], bounds: new THREE.Box3().setFromObject(group), mats: P.mats, plane: true, ...(cast ? { view: [0.42, 0.24, 1], focus: { c: new THREE.Vector3(0.1, -0.42, -0.1), r: 2.36 } } : {}) };
}
