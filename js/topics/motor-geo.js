// 原理圖鑑｜馬達類零件幾何（馬達頁、爆炸圖、電變頁共用）。單位＝馬達頁的場景單位，軸沿 +y。
// 外轉子無刷：R = 剖面圖的半徑（motor-lab.js 的 RW），尺寸比例和 EM.drawSection 的剖面圖一致。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1370';
const TAU = Math.PI * 2, { merge, alongY, turned, plate, circle, poly, at } = PG;
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
// part-geo 的倒角是照 1 單位左右的零件設計的：小零件放大 10 倍做，再縮回來
export const small = f => { const s = g => g.isBufferGeometry ? g.scale(0.1, 0.1, 0.1) : PG.mapParts(g, s); return s(f(10)); };
export const up = (shape, y0, y1, o = {}) => PG.slab(shape, y0, y1, { b: 0.003, ...o }).rotateX(-Math.PI / 2);   // 俯視形狀 → 立起來的板（(x, y) → (x, −z)）
const lathe = (pts, c = 0.002, o) => alongY(turned(pts, c, o));   // [半徑, y]
const ringShape = (r0, r1, n = 48) => { const s = circle(r1, 0, 0, n); s.holes = [circle(r0, 0, 0, n)]; return s; };
const sect = (r0, r1, a0, a1, n = 8, r = 0.004) => { const p = []; for (let i = 0; i <= n; i++) p.push([...pol(r1, a0 + (a1 - a0) * i / n), i % n ? 0 : undefined]); for (let i = n; i >= 0; i--) p.push([...pol(r0, a0 + (a1 - a0) * i / n), i % n ? 0 : undefined]); return poly(p.map(q => q[2] === 0 ? q : [q[0], q[1]]), r); };

// 圓銅線繞成的線圈：w × h 的圓角方框（在 yz 平面），沿 x 排 n 圈、疊 layers 層；線半徑 r
export function coil({ w, h, x0, x1, r, layers = 2, n = 0, seg = 5 }) {
  const N = n || Math.floor((x1 - x0) / (r * 2)), L = [], step = (x1 - x0) / N;
  for (let l = 0; l < layers; l++) for (let k = 0; k < N - (l % 2); k++) { const a = w / 2 + r + l * r * 1.8, b = h / 2 + r + l * r * 1.8, c = r * 2.2 + l * r * 1.4;
    // 圓角方框：八段，角上三點
    const pts = []; for (const [sy, sz, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (const q of [0, 0.5, 1]) { const t = (t0 + q) * Math.PI / 2; pts.push([sy * (b - c) + Math.cos(t) * c, sz * (a - c) + Math.sin(t) * c]); }
    const m = pts.length, x = x0 + (k + 0.5 + (l % 2) * 0.5) * step, V = [], NR = [], I = []; pts.forEach(([y, z], i) => { const A = pts[(i + m - 1) % m], B = pts[(i + 1) % m], ty = B[0] - A[0], tz = B[1] - A[1], d = Math.hypot(ty, tz), ny = tz / d, nz = -ty / d; for (let j = 0; j < seg; j++) { const s = j / seg * TAU, e = Math.cos(s), f = Math.sin(s); V.push(x + f * r, y + ny * e * r, z + nz * e * r); NR.push(f, ny * e, nz * e); const g = i * seg + j, g2 = i * seg + (j + 1) % seg, H = ((i + 1) % m) * seg + j, H2 = ((i + 1) % m) * seg + (j + 1) % seg; I.push(g, g2, H, H, g2, H2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3)); g.setIndex(I); L.push(g); }
  return merge(L);
}
export const wire = (pts, r, n = 28, m = 10) => PG.tubeAlong(pts, r, n, m);
// 圓角折線的線（導線框、線圈）：每個轉角用 c 的圓角
export function bent(pts, r, c = r * 2.5, { closed = false, m = 12 } = {}) { const V = pts.map(p => new THREE.Vector3(...p)), n = V.length, cut = (i, j) => { const d = V[j].clone().sub(V[i]), l = d.length(); return V[i].clone().add(d.multiplyScalar(Math.min(c, l * 0.45) / l)); };
  const G = [], seg = (a, b) => G.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, m)), arc = (a, k, b) => G.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, k, b), 6, r, m)), N = closed ? n : n - 1;
  for (let i = 0; i < N; i++) { const j = (i + 1) % n, a = closed || i > 0 ? cut(i, j) : V[i], b = closed || j < n - 1 ? cut(j, i) : V[j]; seg(a, b); if (closed || j < n - 1) arc(b, V[j], cut(j, (j + 1) % n)); }
  if (!closed) for (const e of [V[0], V[n - 1]]) G.push(new THREE.SphereGeometry(r, m, 8).translate(e.x, e.y, e.z)); return merge(G); }

// ---------- 外轉子無刷馬達（12N14P） ----------
export function outrunner(R, H = 0.15) {
  const T = TAU / 12, tw = T * 0.42, half = T * 0.13, o = {};
  // 外殼：背鐵環（下緣外翻、腰部一圈溝）＋開六個風孔的上蓋＋輪轂
  const holes = Array.from({ length: 6 }, (_, k) => sect(0.36 * R, 0.8 * R, k * TAU / 6 + 0.17, (k + 1) * TAU / 6 - 0.17, 8, 0.012)), cap = plate(circle(0.915 * R, 0, 0, 72), 0.1, 0.124, { b: 0.004, seg: 2, holes: [...holes, circle(0.026, 0, 0, 24)] });
  o.bell = merge(lathe([[0.89 * R, -0.1], [0.96 * R, -0.1], [0.96 * R, -0.066, 0], [0.945 * R, -0.06, 0], [0.945 * R, -0.05, 0], [0.96 * R, -0.044, 0], [0.96 * R, 0.088], [0.91 * R, 0.124, 0], [0.905 * R, 0.1, 0], [0.89 * R, 0.1, 0]], 0.004, { n: 84 }), alongY(cap), lathe([[0.026, 0.118], [0.075, 0.118], [0.066, 0.138], [0.066, 0.16], [0.026, 0.16]], 0.003, { n: 36 }));
  o.magnet = up(sect(0.79 * R, 0.885 * R, -Math.PI / 7 * 0.46, Math.PI / 7 * 0.46, 8, 0.006), -(H + 0.02) / 2, (H + 0.02) / 2, { b: 0.0035 });   // 一片，中心線朝 +x
  const tooth = (() => { const p = [pol(0.27 * R, -half * 1.15), pol(0.6 * R, -half), pol(0.655 * R, -tw * 0.9), pol(0.675 * R, -tw)]; for (let i = 0; i <= 8; i++) p.push(pol(0.72 * R, -tw + 2 * tw * i / 8)); p.push(pol(0.675 * R, tw), pol(0.655 * R, tw * 0.9), pol(0.6 * R, half), pol(0.27 * R, half * 1.15)); return new THREE.Shape(p.map(q => new THREE.Vector2(...q))); })(), t1 = up(tooth, -H / 2, H / 2, { b: 0.0015 });
  o.core = merge(up(ringShape(0.058, 0.3 * R, 60), -H / 2, H / 2, { b: 0.0015 }), Array.from({ length: 12 }, (_, k) => t1.clone().rotateY(k * T)));
  const nw = 2 * 0.45 * R * Math.sin(half) + 0.004; o.coil = coil({ w: nw, h: H, x0: 0.36 * R, x1: 0.6 * R, r: 0.0052, layers: 3 });   // 繞在朝 +x 的齒上
  o.bearing = mapY(small(s => PG.bearing(0.0235 * s, 0.045 * s, 0.03 * s, 8)));                 // y：0–0.03
  o.shaft = merge(lathe([[0, -0.19], [0.0235, -0.19], [0.0235, -0.169, 0], [0.0195, -0.169, 0], [0.0195, -0.161, 0], [0.0235, -0.161, 0], [0.0235, 0.115], [0, 0.115]], 0.004, { n: 28 }), small(s => alongY(PG.thread(0.0225 * s, 0.112 * s, 0.19 * s, 0.0065 * s))));
  o.nut = small(s => alongY(PG.nut(0.055 * s, 0.05)));
  o.clip = small(s => alongY(PG.snapRing(0.0235 * s, 0, 0.008 * s)));
  // 底座：中央座管、四支腳（鎖機臂）、輻條之間挖空
  const win = Array.from({ length: 4 }, (_, k) => sect(0.085, 0.235, k * TAU / 4 - 0.42, k * TAU / 4 + 0.42, 8, 0.016)), bolts = Array.from({ length: 4 }, (_, k) => circle(0.016, ...pol(0.17, Math.PI / 4 + k * TAU / 4), 18));
  o.base = merge(up(circle(0.27, 0, 0, 72), 0, 0.022, { b: 0.004, seg: 2, holes: [circle(0.045, 0, 0, 32), ...win, ...bolts] }), lathe([[0.045, 0.02], [0.078, 0.02], [0.062, 0.04, -0.01], [0.058, 0.05], [0.058, 0.2], [0.045, 0.2]], 0.002, { n: 40 }), Array.from({ length: 4 }, (_, k) => lathe([[0.0165, 0.02], [0.03, 0.02], [0.028, 0.03], [0.0165, 0.03]], 0.002, { n: 20 }).translate(pol(0.17, Math.PI / 4 + k * TAU / 4)[0], 0, pol(0.17, Math.PI / 4 + k * TAU / 4)[1])));
  // 三條相線：絕緣皮＋剝開的銅線頭
  o.leads = [-0.035, 0, 0.035].map(z => { const p = [[-0.12, 0.05, z * 0.6], [-0.25, 0.04, z], [-0.38, 0.016, z * 1.4], [-0.6, -0.002, z * 2]]; return { skin: wire(p, 0.0125), tip: merge([0, 1, 2, 3, 4, 5, 6].map(i => { const [dy, dz] = i ? pol(0.0055, i * TAU / 6) : [0, 0]; return wire([[-0.6, -0.002 + dy, z * 2 + dz], [-0.625, -0.004 + dy * 1.1, z * 2.02 + dz * 1.1], [-0.655, -0.005 + dy * 0.8, z * 2.04 + dz * 0.8]], 0.0028, 4, 5); })) }; });
  return o;
}
const mapY = o => PG.mapParts(o, alongY);

// ---------- 步進（NEMA 17 混合式） ----------
export function stepper(H, P) {
  const o = {}, f = 0.33, c = 0.07, rf = 0.158, rv = 0.168, ro = 0.2, nh = 0.032;
  const sq = (a, k, r) => poly([[a, -a + k], [a, a - k], [a - k, a], [-a + k, a], [-a, a - k], [-a, -a + k], [-a + k, -a], [a - k, -a]], r), scr = Array.from({ length: 4 }, (_, k) => circle(0.016, ...pol(0.385, Math.PI / 4 + k * TAU / 4), 16));
  o.yoke = up(sq(0.315, c, 0.012), -H / 2, H / 2, { b: 0.001, holes: [circle(0.262, 0, 0, 64), ...scr] });
  const pts = [pol(0.27, -nh / 0.27), pol(ro + 0.012, -nh / ro), pol(ro - 0.004, -2.45 * P), pol(rv, -2.6 * P)]; for (let j = -2; j <= 2; j++) { const k = j * P; pts.push(pol(rv, k - 0.24 * P), pol(rf, k - 0.21 * P), pol(rf, k + 0.21 * P), pol(rv, k + 0.24 * P)); } pts.push(pol(rv, 2.6 * P), pol(ro - 0.004, 2.45 * P), pol(ro + 0.012, nh / ro), pol(0.27, nh / 0.27));
  o.pole = up(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), -H / 2, H / 2, { b: 0.001 });
  o.coil = coil({ w: nh * 2 + 0.006, h: H + 0.01, x0: 0.214, x1: 0.256, r: 0.0052, layers: 3 });
  o.bobbin = merge([0.211, 0.258].map(x => plate(PG.rect(0.112, H + 0.05, 0.012), x - 0.002, x + 0.002, { b: 0.0006, holes: [PG.rect(nh * 2 + 0.004, H + 0.004, 0.004)] })));
  // 轉子：50 齒齒盤（疊片）、磁鐵、階級軸（上端銑平）
  const g = []; for (let i = 0; i < 50; i++) for (const [t, r] of [[0.0, 0.14], [0.2, 0.152], [0.5, 0.152], [0.7, 0.14]]) g.push(pol(r, (i + t) * P)); o.disc = up(new THREE.Shape(g.map(q => new THREE.Vector2(...q))), 0, 0.1, { b: 0.0015, holes: [circle(0.026, 0, 0, 24), ...PG.holeRing(6, 0.085, 0.017)] });
  o.magnet = lathe([[0.026, -0.015], [0.118, -0.015], [0.118, 0.015], [0.026, 0.015]], 0.003, { n: 48 });
  o.shaft = merge(lathe([[0, -0.2], [0.026, -0.2], [0.026, 0.13], [0, 0.13]], 0.004, { n: 32 }), up(dShape(0.025, 0.017), 0.128, 0.27, { b: 0.003 })); o.flat = plate(PG.rect(0.026, 0.1, 0.004), 0.0172, 0.0195, { b: 0.0004 }).translate(0, 0.205, 0);
  // 前蓋（鋁鑄件）：四角螺絲、中央凸台；上緣四顆螺絲
  o.flange = merge(up(sq(0.33, c, 0.014), -H / 2 - 0.07, -H / 2 - 0.002, { b: 0.005, seg: 2, holes: [circle(0.05, 0, 0, 32)] }), lathe([[0.05, -H / 2 - 0.09], [0.17, -H / 2 - 0.09], [0.17, -H / 2 - 0.066], [0.05, -H / 2 - 0.066]], 0.004, { n: 48 }));
  o.screws = merge(Array.from({ length: 4 }, (_, k) => { const [x, z] = pol(0.385, Math.PI / 4 + k * TAU / 4); return small(s => alongY(PG.capScrew(0.03 * s))).translate(x, H / 2, z); }));
  o.bearing = mapY(small(s => PG.bearing(0.026 * s, 0.05 * s, 0.03 * s, 8)));
  o.plug = merge(up(PG.rect(0.05, 0.16, 0.006), 0, 0.055, { b: 0.003, holes: [PG.rect(0.03, 0.14, 0.004)] })); o.pins = merge([-0.05, -0.017, 0.017, 0.05].map(z => up(PG.rect(0.007, 0.007, 0.001, 0, z), 0.004, 0.05, { b: 0.0008 })));
  return o;
}
export const dShape = (r, d, n = 28) => { const a = Math.acos(d / r), p = []; for (let i = 0; i <= n; i++) p.push(pol(r, a + (TAU - 2 * a) * i / n)); return new THREE.Shape(p.map(q => new THREE.Vector2(...q))); };   // D 形軸：平面在 +x、離軸心 d

// ---------- 伺服（RC 舵機） ----------
export function servo() {
  const o = {}, W = 0.4, D = 0.2, t = 0.022, r = 0.03;
  // 外殼：圓角方盒，前壁拿掉；切開的兩個斷面另外給剖面色
  const wall = (() => { const p = []; const c = (x, z, a0) => { for (let i = 0; i <= 5; i++) { const a = a0 + i / 5 * Math.PI / 2; p.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } }; p.push([W, -0.02]); c(W - r, D - r, 0); c(-W + r, D - r, Math.PI / 2); p.push([-W, -0.02]); const q = []; q.push([-W + t, -0.02]); const d = (x, z, a0) => { for (let i = 5; i >= 0; i--) { const a = a0 + i / 5 * Math.PI / 2; q.push([x + Math.cos(a) * (r - t * 0.6), z + Math.sin(a) * (r - t * 0.6)]); } }; d(-W + r, D - r, Math.PI / 2); d(W - r, D - r, 0); q.push([W - t, -0.02]); return new THREE.Shape([...p, ...q].map(v => new THREE.Vector2(...v))); })();
  o.wall = up(wall, -0.2, 0.19, { b: 0.0015 }); o.cut = merge([-1, 1].map(s => new THREE.PlaneGeometry(t, 0.386).translate(s * (W - t / 2), -0.005, 0.0206)));
  o.floor = merge(up(PG.rect(W * 2, D * 2, r), -0.225, -0.195, { b: 0.004, seg: 2 }), [-1, 1].map(s => up(PG.rect(0.03, 0.03, 0.008, s * (W - 0.045), D - 0.045), -0.2, 0.18, { b: 0.002, holes: [circle(0.007, s * (W - 0.045), D - 0.045, 12)] })));
  o.ears = merge([-1, 1].map(s => up(poly([[s * W, -0.02], [s * (W + 0.13), -0.02], [s * (W + 0.13), D - 0.03], [s * W, D - 0.03]], 0.014), 0.05, 0.078, { b: 0.003, holes: [circle(0.018, s * (W + 0.075), D - 0.08, 18)] })), [-1, 1].map(s => PG.slab(poly([[s * (W - 0.004), 0.078], [s * (W + 0.09), 0.078], [s * (W - 0.004), 0.13]], 0.004), -0.012, 0.012, { b: 0.002 }).translate(0, 0, -D + 0.04)));
  // 小直流馬達：滾邊鐵殼、散熱孔、塑膠後蓋與端子
  o.can = lathe([[0, -0.115], [0.068, -0.115], [0.075, -0.105], [0.075, 0.115, -0.012], [0.034, 0.13, 0], [0.034, 0.138], [0, 0.138]], 0.004, { n: 48 }); o.canDark = merge(lathe([[0, -0.13], [0.06, -0.13], [0.069, -0.118], [0.069, -0.112], [0, -0.112]], 0.002, { n: 36 }), [0.5, 2.6, 4.7].map(a => up(PG.rect(0.012, 0.03, 0.003), 0, 0.09, { b: 0.0005 }).translate(0, -0.05, 0).rotateY(0).translate(0.069, 0, 0).rotateY(a))); o.tabs = merge([-1, 1].map(s => up(PG.rect(0.004, 0.018, 0.001, 0, s * 0.03), -0.16, -0.125, { b: 0.0005 })));
  const gear = (m, z, w, bore) => small(k => PG.spurGear(m * k, z, w * k, { bore: bore * k, n: 3 }).rotateX(-Math.PI / 2)); o.gears = [gear(0.0064, 10, 0.036, 0.009), gear(0.0064, 40, 0.026, 0.014), gear(0.00875, 12, 0.036, 0.014), gear(0.00875, 36, 0.026, 0.02)]; o.gears[1].rotateY(Math.PI / 40); o.gears[3].rotateY(Math.PI / 36);
  o.pin = lathe([[0, -0.03], [0.014, -0.03], [0.014, 0.085], [0, 0.085]], 0.002, { n: 20 });
  // 電位器：本體、接腳、刻度面
  o.pot = merge(lathe([[0, -0.04], [0.056, -0.04], [0.06, -0.034], [0.06, 0.03], [0.05, 0.04], [0.03, 0.04], [0.03, 0.052], [0, 0.052]], 0.002, { n: 40 })); o.potPins = merge([-1, 0, 1].map(k => bent([[0.055, -0.02, k * 0.022], [0.085, -0.02, k * 0.022], [0.085, -0.055, k * 0.022]], 0.0035, 0.008, { m: 6 })));
  o.potShaft = up(dShape(0.012, 0.008), -0.09, 0.14, { b: 0.0015 });
  o.boss = lathe([[0.02, -0.04], [0.034, -0.04], [0.034, -0.012, 0], [0.034, 0.028], [0.02, 0.028]], 0.002, { n: 36 }); o.spline = up(PG.teeth(25, 0.025, 0.028, 0.4, 0.5, 1), 0.02, 0.05, { b: 0.002 });
  // 舵臂：單邊長臂，一排小孔、中央螺絲
  const horn = PG.tangentPlate(0.052, 0.026, 0.23, 14); o.horn = merge(up(horn, 0.036, 0.058, { b: 0.004, seg: 2, holes: [0.11, 0.145, 0.18, 0.215].map(x => circle(0.0085, 0, x, 14)) }).rotateY(-Math.PI / 2), lathe([[0.029, 0.018], [0.05, 0.018], [0.05, 0.04], [0.029, 0.04]], 0.003, { n: 32 })); o.hornScrew = small(k => alongY(PG.capScrew(0.03 * k))).translate(0, 0.056, 0);
  return o;
}
