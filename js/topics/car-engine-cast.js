// 原理圖鑑｜汽車：Countach LP400 V12 的固定件（實體鑄件、進排氣、點火、附件）。buildV12（car-engine.js）最後呼叫。
// 座標：原點在曲軸軸線（E.cast 群組），x 橫向（+ = 車身右側）、y 上、z 沿曲軸（+ = 車尾）。
// 切開方式：曲軸箱與油底殼沿 x = 0 直切、右排沿汽缸中心線斜切，拿掉右半；左排完整蓋著。右側的化油器、排氣歧管放在 E.rightIn、E.rightEx，剖開時可以收起來。
// 位置依據：油底殼有傳動軸穿過、2 個線圈、2 個分電盤、6 具側吸化油器（lambocars、Wikipedia）；化油器平躺在兩排外側、從進排氣凸輪軸中間進氣（Revs Institute、Man of Many）；發電機、水泵、機油濾清器、消音器的位置與外形都是推測。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1410';
import { HALF, CYLS } from './car-engine.js?v=1410';
import { merge, box, cyZ, cyX, cyY, hex, flange, pipe, seg, ext, lathe, loopPath, beltGeo } from './car-geo.js?v=1410';

const S30 = 0.5, C30 = Math.sqrt(3) / 2;
// s = −1 左排、+1 右排；o = 離汽缸中心線的距離（往外為正）、t = 沿汽缸軸線離曲軸中心的距離
const q = (s, o, t) => [s * (S30 * t + C30 * o), C30 * t - S30 * o];
const bx = (s, o, t, w, h, d, z) => { const [x, y] = q(s, o, t); return new THREE.BoxGeometry(w, h, d).rotateZ(-s * Math.PI / 6).translate(x, y, z); };
const strip = (p, t) => { const n = p.length, off = p.map((c, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [c[0] - (b[1] - a[1]) / l * t, c[1] + (b[0] - a[0]) / l * t]; }); return [...p, ...off.reverse()]; };   // 開放折線加厚

export function buildCastings(E, mk, tag) {
  const G = E.cast, { zMin, zMax } = E, Z0 = -3, Z1 = 3, PITCH = 0.96, ALU = '#aeb5bd', IRON = '#8d96a3', DARK = '#3b4047', STEEL = '#c3c9d1', CUT = '#c4604a';
  const add = (geo, col, sys, name, o = {}) => { const m = tag(mk(geo, col, sys, o.line === false ? { outline: false } : {}), name, o.pid); (o.to || G).add(m); return m; };
  const mains = [0, 1, 2, 3, 4, 5, 6].map(j => (j - 3) * PITCH), cylA = [0, 1, 2, 3, 4, 5].map(j => (j - 2.5) * PITCH - 0.11), cylB = cylA.map(z => z + 0.22);
  const bolts = [], cut = [];
  // ==================== 曲軸箱＋缸體 ====================
  const cavity = [[-1, -0.6], [-1, 0], [-0.87, 0.42], [-0.55, 0.75], [0, 0.92]];
  const block = [ext([[0, 1.22], q(-1, -0.61, 2.1), q(-1, 0.61, 2.1), q(-1, 0.61, 1.05), [-1.12, 0.1], [-1.12, -0.5], [-1.28, -0.5], [-1.28, -0.6], ...cavity], Z0, Z1, { r: 0.03, b: 0.02 })];
  for (const z of mains) {
    block.push(bx(-1, 0.63, 1.55, 0.1, 0.95, 0.09, z), box(0.12, 0.62, 0.09, -1.15, -0.2, z));                       // 外側加強肋
    const arc = Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 6; return [-Math.cos(a) * 0.165, Math.sin(a) * 0.165]; });
    block.push(ext([...arc, [0, 0.93], [-0.55, 0.77], [-0.88, 0.43], [-1.01, 0], [-1.01, -0.3], [-0.46, -0.32], [-0.42, -0.45], [0, -0.45]], z - 0.11, z + 0.11, { r: 0, b: 0 }));   // 主軸承座與軸承蓋（左半）
    bolts.push(hex([-0.3, -0.45, z], [0, -1, 0], 0.12)); cut.push(box(0.012, 0.76, 0.2, 0.004, 0.545, z), box(0.012, 0.28, 0.2, 0.004, -0.305, z));
  }
  cylA.forEach(z => block.push(PG.tube(0.41, 0.45, 0, 0.16, 0, { n: 24 }).rotateZ(Math.PI / 2 + Math.PI / 6).translate(...q(-1, 0, 0.9), z)));   // 缸套下緣從曲軸箱頂露出來
  cylA.forEach(z => block.push(cyY(0.41, 0, 0.02, 0, 0, 22).rotateZ(Math.PI / 6).translate(...q(-1, 0, 1.0), z)));
  // 右排內半個缸體：沿汽缸中心線剖開，每缸留半圓的缸壁
  const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(C30, -S30, 0), new THREE.Vector3(S30, C30, 0));
  const half = (r, o0, t0, t1) => { const p = [[Z1, 0], [Z1, o0], [Z0, o0], [Z0, 0]]; for (const z of cylB) for (let i = 0; i <= 10; i++) { const a = Math.PI + Math.PI * i / 10; p.push([z + Math.cos(a) * r, Math.sin(a) * r]); } return ext(p, t0, t1, { r: 0, b: 0 }).applyMatrix4(M); };
  block.push(half(0.42, -0.61, 0.95, 2.1));
  add(merge(block), ALU, 'engine', '曲軸箱與缸體（右半切開）');
  const liner = cylB.map(z => PG.turned([[0.408, 0], [0.424, 0], [0.424, 1.15], [0.408, 1.15]], 0, { n: 28, a0: 0, a1: Math.PI }));
  add(merge(cylB.map((z, i) => liner[i].applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(S30, C30, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(C30, -S30, 0)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI))).translate(...q(1, 0, 0.95), z))), '#d3d8de', 'engine', '缸套（剖開）', { line: false });
  const gaps = [Z0, ...cylB.flatMap(z => [z - 0.42, z + 0.42]), Z1]; for (let i = 0; i < gaps.length; i += 2) cut.push(bx(1, 0.004, 1.525, 0.012, 1.15, gaps[i + 1] - gaps[i], (gaps[i] + gaps[i + 1]) / 2));
  cut.push(box(0.012, 0.3, 6, 0.004, 1.07, 0));
  // ==================== 缸頭 ====================
  const oct = [[-0.63, 2.1], [-0.63, 2.6], [-0.95, 2.86], [-0.95, 2.98], [-0.1, 2.98], [-0.1, 2.84], [0.1, 2.84], [0.1, 2.98], [0.95, 2.98], [0.95, 2.86], [0.63, 2.6], [0.63, 2.1]];
  const head = [ext(oct.map(([o, t]) => q(-1, o, t)), Z0, Z1, { r: 0.03, b: 0.02 }), half(0.38, -0.63, 2.1, 2.19)];
  const wall = [[-0.63, 2.19], [-0.63, 2.62], [-0.82, 2.86], [-0.82, 2.98], [-0.3, 2.98], [-0.24, 2.72], [0.24, 2.72], [0.3, 2.98], [0.82, 2.98], [0.82, 2.86], [0.63, 2.62], [0.63, 2.19]].map(([o, t]) => q(1, o, t));
  for (const z of mains) head.push(ext(wall, z - 0.055, z + 0.055, { r: 0, b: 0 }));
  head.push(bx(1, -0.6, 2.4, 0.06, 0.42, 6, 0));
  add(merge(head), '#c2c8ce', 'valve', '缸頭（右排切開，看得到凸輪軸承座）');
  const caps = [], capB = []; for (const z of mains) for (const o of [-0.52, 0.52]) { caps.push(bx(1, o, 3.045, 0.4, 0.13, 0.13, z)); for (const d of [-0.15, 0.15]) capB.push(hex([...q(1, o + d, 3.11), z], [S30, C30, 0], 0.075)); }
  add(merge(caps), IRON, 'valve', '凸輪軸承蓋'); bolts.push(...capB);
  // 凸輪蓋：左排兩個整蓋（帶散熱肋），右排只留前後兩小段
  const cov = [], dome = (s, o, r, a = 14) => Array.from({ length: a + 1 }, (_, i) => { const f = Math.PI * i / a; return q(s, o + Math.cos(f) * r, 2.98 + Math.sin(f) * r); });
  for (const o of [-0.52, 0.52]) {
    cov.push(ext(dome(-1, o, 0.41), Z0 - 0.02, Z1 + 0.02, { r: 0, b: 0.03 }), ext([[o - 0.44, 2.98], [o + 0.42, 2.98], [o + 0.42, 3.05], [o - 0.44, 3.05]].map(([a, t]) => q(-1, a, t)), Z0 - 0.03, Z1 + 0.03, { r: 0.02, b: 0.01 }));
    for (let k = -2; k <= 2; k++) cov.push(bx(-1, o + k * 0.1, 3.4 - Math.abs(k) ** 2 * 0.013, 0.03, 0.07, 5.4, 0));
    for (let k = 0; k < 7; k++) for (const e of [-0.43, 0.41]) bolts.push(hex([...q(-1, o + e, 3.05), -2.76 + k * 0.92], [-S30, C30, 0], 0.075));
    for (const [a, b] of [[Z0 - 0.02, Z0 + 0.2], [Z1 - 0.2, Z1 + 0.02]]) cov.push(ext([...dome(1, o, 0.41), ...dome(1, o, 0.36).reverse()], a, b, { r: 0, b: 0 }));
  }
  add(merge(cov), DARK, 'valve', '凸輪蓋');
  // ==================== 油底殼：傳動軸從裡面穿過去 ====================
  const ox = -1.5, panP = [[0, -1.95], [-0.75, -1.95], [-0.95, -1.55], [-1.06, -0.72]], pan = [ext(strip(panP, -0.08), Z0, Z1, { r: 0, b: 0.01 }), box(0.32, 0.1, 6, -1.12, -0.65, 0)];
  for (let k = 0; k < 9; k++) pan.push(box(0.7, 0.09, 0.05, -0.36, -1.99, -2.6 + k * 0.65));
  for (const z of [Z0 + 0.035, Z1 - 0.035]) { pan.push(ext([[0, -0.6], [-1.02, -0.6], [-0.9, -1.55], [-0.72, -1.9], [0, -1.9], [0, ox - 0.24], [-0.24, ox], [0, ox + 0.24]], z - 0.035, z + 0.035, { r: 0, b: 0 })); cut.push(box(0.012, 0.66, 0.07, 0.004, -0.93, z)); }
  pan.push(PG.alongZ(PG.turned([[0.2, Z0], [0.25, Z0], [0.25, Z1], [0.2, Z1]], 0, { n: 28, a0: 0, a1: Math.PI })).translate(0, ox, 0));
  for (let k = 0; k < 8; k++) bolts.push(hex([-1.2, -0.7, -2.7 + k * 0.77], [0, -1, 0], 0.09));
  add(merge(pan), '#9aa1a9', 'engine', '油底殼（中間的套管讓傳動軸穿過）');
  for (const y of [ox - 0.225, ox + 0.225, -1.91]) cut.push(box(0.012, y < -1.9 ? 0.08 : 0.05, 6, 0.004, y, 0));
  // 機油濾網與吸油管
  add(merge(cyY(0.2, -1.8, -1.72, -0.5, 1.6, 16), pipe([[-0.5, -1.72, 1.6], [-0.5, -1.1, 1.7], [-0.42, -0.7, 2.4], [-0.35, -0.4, 2.95]], 0.05, 14, 7)), IRON, 'engine', '機油吸入管與濾網', { line: false });
  add(merge(cut), CUT, 'engine', '剖切面', { line: false });
  // ==================== 正時鏈室：左半蓋著、右半打開看鏈條 ====================
  const tc = [[0, -0.42], [-0.4, -0.36], [-0.97, 0.12], [-2.4, 1.94], [-2.52, 2.4], [-2.22, 2.84], [-1.32, 3.36], [-0.84, 3.4], [-0.5, 3.1], [-0.42, 2.8], [-0.16, 2.1], [0, 1.9]], cover = [ext(tc, 3.0, 3.07, { r: 0, b: 0 }), ext(strip(tc, -0.07), 3.05, 3.64, { r: 0, b: 0 }), ext(tc, 3.62, 3.69, { r: 0.04, b: 0.02 })];
  for (const [o, t] of [[0.52, 2.98], [-0.52, 2.98]]) cover.push(cyZ(0.2, 3.68, 3.74, ...q(-1, o, t), 20));
  const tb = []; [[-0.62, -0.15], [-1.02, 0.2], [-1.6, 0.94], [-2.2, 1.7], [-2.44, 2.36], [-1.75, 3.1], [-1.12, 3.36], [-0.5, 2.98], [-0.14, -0.38], [-0.3, 2.42]].forEach(([x, y]) => { cover.push(cyZ(0.075, 3.03, 3.7, x, y, 10)); tb.push(hex([x, y, 3.7], [0, 0, 1], 0.09)); });
  E.tcover = new THREE.Group(); E.acc = new THREE.Group(); G.add(E.tcover, E.acc);   // 2.2 看正時鏈時拿掉：左半鏈室蓋、曲軸皮帶盤與皮帶
  add(merge(cover), ALU, 'valve', '正時鏈室蓋（左半）', { to: E.tcover }); add(merge(tb), STEEL, 'valve', '固定螺栓', { to: E.tcover, line: false });
  // 右側半速齒輪的軸座：切開後留下的一塊端牆，短軸壓在上面
  add(merge(ext([[0, 0.17], [0.42, 0.2], [0.74, 0.34], [0.78, 0.66], [0.6, 0.86], [0.47, 0.84], [0, 0.95]], 2.9, 3.0, { r: 0.04, b: 0 }), lathe([[0.1, 2.98], [0.19, 2.98], [0.17, 3.09], [0.1, 3.09]], 20).translate(HALF[1].x, HALF[1].y, 0)), ALU, 'engine', '半速齒輪軸座');
  // ==================== 皮帶與附件：曲軸皮帶盤 → 水泵、發電機（位置推測） ====================
  const PU = [{ x: 0, y: 0, r: 0.36 }, { x: 1.72, y: 0.42, r: 0.19 }, { x: -1.42, y: 0.05, r: 0.28 }], pul = (r, h = 0.05) => merge(lathe([[h, 3.75], [r + 0.03, 3.75], [r + 0.03, 3.775], [r - 0.02, 3.8], [r - 0.02, 3.83], [r + 0.03, 3.855], [r + 0.03, 3.88], [h, 3.88]], 26, 0), hex([0, 0, 3.88], [0, 0, 1], 0.14));
  E.belt = PU.map((p, i) => { const m = add(pul(p.r), i ? STEEL : IRON, i === 1 ? 'electric' : i ? 'cooling' : 'engine', ['曲軸皮帶盤', '發電機皮帶盤', '水泵皮帶盤'][i], i ? {} : { to: E.acc }); m.position.set(p.x, p.y, 0); return [m, PU[0].r / p.r]; });
  add(beltGeo(loopPath(PU.map(p => ({ ...p, s: 1 }))), 3.785, 3.845, 0.04), '#23272c', 'cooling', '皮帶（帶動水泵與發電機）', { line: false, to: E.acc });
  const alt = lathe([[0, 3.0], [0.24, 3.0], [0.33, 3.08], [0.34, 3.2], [0.32, 3.22], [0.32, 3.42], [0.34, 3.44], [0.34, 3.56], [0.24, 3.66], [0.06, 3.7], [0.06, 3.76], [0, 3.76]], 22, 0);
  add(merge(alt, ...Array.from({ length: 10 }, (_, i) => box(0.05, 0.12, 0.04, Math.cos(i * 0.628) * 0.24, Math.sin(i * 0.628) * 0.24, 3.63))).translate(1.72, 0.42, 0), '#a9b0b8', 'electric', '發電機', { pid: 'starter' });
  add(merge(ext([[0, -0.4], [0.35, -0.42], [1.84, 0.0], [1.84, 0.17], [1.52, 0.15], [0.25, -0.2], [0, -0.2]], 3.08, 3.2, { r: 0.03 }), cyZ(0.07, 3.05, 3.5, 1.72, 0.06, 10)), IRON, 'electric', '發電機支架');
  E.pump = add(merge(lathe([[0, 3.7], [0.22, 3.7], [0.36, 3.74], [0.36, 3.7], [0.12, 3.7]], 8, 0), lathe([[0, 3.09], [0.3, 3.09], [0.33, 3.2], [0.33, 3.45], [0.2, 3.55], [0.1, 3.58], [0.1, 3.75], [0, 3.75]], 24), pipe([[-0.1, 0.1, 3.3], [-0.42, 0.2, 3.3], [-0.6, 0.02, 3.3]], 0.14, 8, 10)).translate(-1.42, 0.05, 0), '#1c9fb3', 'cooling', '水泵');
  E.pumpPos = [-2.07, 0.05, 3.3]; E.hotPos = [0, 2.78, 3.4];
  // ==================== V 谷：出水歧管、機油濾清器、線圈 ====================
  const wm = [pipe([[0, 1.72, -2.5], [0, 1.72, 1.5], [0, 1.85, 2.4], [0, 2.4, 2.92], [0, 2.78, 3.4]], 0.13, 18, 9), lathe([[0, 0.02], [0.24, 0.02], [0.24, 0.12], [0, 0.12]], 18).rotateX(-0.6).translate(0, 2.36, 2.86)];
  cylA.forEach((z, i) => { for (const s of [-1, 1]) { const zz = s < 0 ? z - 0.3 : cylB[i] - 0.3, e = q(s, -0.62, 2.36); wm.push(seg([0, 1.72, zz], [...e, zz], 0.055, 8)); } });
  add(merge(wm), '#9fb6bd', 'cooling', '出水歧管與節溫器座（V 谷中間）');
  add(merge(cyY(0.19, 1.98, 2.62, 0, 0.5, 20), cyY(0.21, 1.93, 2.0, 0, 0.5, 20), cyY(0.12, 1.5, 1.95, 0, 0.5, 12)), '#d9a42b', 'engine', '機油濾清器');
  for (const s of [-1, 1]) add(merge(cyZ(0.15, -2.95, -2.3, s * 0.2, 2.2, 18), cyZ(0.16, -2.75, -2.68, s * 0.2, 2.2, 18), cyZ(0.05, -3.05, -2.95, s * 0.2, 2.2, 10), box(0.06, 0.4, 0.07, s * 0.2, 1.95, -2.71)), '#9a4fbf', 'ignition', '點火線圈', { pid: 'ignition' });
  // ==================== 分電盤（裝在兩支進氣凸輪軸的車頭端）與高壓線 ====================
  E.rotors = []; const leads = [];
  [-1, 1].forEach((s, b) => { const [x, y] = q(s, -0.52, 2.98), z = zMin - 0.05;
    add(lathe([[0.08, z], [0.17, z], [0.17, z - 0.16], [0.22, z - 0.2], [0.22, z - 0.34], [0.2, z - 0.34], [0.2, z - 0.3], [0.08, z - 0.3]], 18, 0).translate(x, y, 0), '#5b6270', 'ignition', '分電盤');
    const zc = z - 0.34, cap = [lathe([[0.19, zc], [0.225, zc], [0.2, zc - 0.17], [0, zc - 0.2], [0, zc - 0.17], [0.17, zc - 0.14]], 22, 0, { a0: 0, a1: Math.PI })];   // 蓋子切掉右半，看得到分火頭
    for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + (CYLS[b * 6 + i].off - 20) / 2 * Math.PI / 180, X = Math.cos(a) * 0.14, Y = Math.sin(a) * 0.14; cap.push(cyZ(0.035, zc - 0.28, zc - 0.13, X, Y, 8));
      const p = E.plugs[b * 6 + i].userData.end, e = [p[0] - 4.4, p[1] - 4.4, p[2]], hx = s * (0.42 + 0.045 * (i % 3)), hy = 2.72 + 0.06 * (i % 2);
      leads.push(pipe([[x + X, y + Y, zc - 0.28], [x + X * 1.4, y + Y * 1.4 + 0.05, zc - 0.42], [hx * 1.1, hy + 0.35, zc - 0.05], [hx, hy, z + 0.6], ...(e[2] > z + 1.6 ? [[hx, hy, (z + e[2]) / 2 + 0.2], [hx, hy, e[2] - 0.35]] : []), e], 0.024, 14, 4)); }
    cap.push(cyZ(0.04, zc - 0.32, zc - 0.17, 0, 0, 8)); leads.push(pipe([[x, y, zc - 0.32], [x * 0.7, y - 0.1, zc - 0.5], [s * 0.2, 2.3, zc - 0.2], [s * 0.2, 2.2, -3.05]], 0.026, 12, 5));
    add(merge(cap).translate(x, y, 0), '#7a2f26', 'ignition', '分電盤蓋');
    const r = add(merge(box(0.05, 0.17, 0.035, 0, 0.06, zc - 0.06), cyZ(0.05, zc - 0.1, zc + 0.05, 0, 0, 10)), '#f1c40f', 'ignition', '分火頭'); r.position.set(x, y, 0); E.rotors.push(r); });
  add(merge(leads), '#2b2f35', 'ignition', '高壓線', { line: false });
  // ==================== 進氣：兩排外側各 3 具側吸雙喉化油器 → 彎過排氣凸輪蓋 → 兩支凸輪軸中間的進氣道 ====================
  E.rightIn = new THREE.Group(); E.rightEx = new THREE.Group(); G.add(E.rightIn, E.rightEx); E.carbs = []; E.throttles = [];
  const CX = 2.62, CY = 3.0, bz = 0.48;
  const carbGeo = open => { const o = open ? { n: 28, a0: Math.PI / 2, a1: Math.PI * 1.5 } : { n: 18 }, g = [];
    for (const z of [-bz, bz]) g.push(PG.turned([[0.18, 0.04], [0.25, 0.04], [0.25, 0.86], [0.18, 0.86]], 0, o).translate(0, 0, z), PG.turned([[0.18, 0.36], [0.135, 0.5], [0.135, 0.56], [0.18, 0.72]], 0, { ...o, fold: 1 }).translate(0, 0, z), box(0.07, 0.62, 0.6, 0.035, 0, z).applyMatrix4(new THREE.Matrix4()));
    g.push(box(0.62, 0.42, 0.42, 0.42, open ? -0.08 : 0, 0), box(0.5, 0.07, 0.48, 0.44, 0.24, 0), cyY(0.12, 0.27, 0.34, 0.36, 0, 14), cyY(0.05, 0.34, 0.41, 0.36, 0, 6), box(0.3, 0.2, 0.3, 0.42, -0.3, 0), cyZ(0.026, -0.86, 0.86, 0.2, 0, 8), box(0.05, 0.3, 0.035, 0.2, 0.08, 0.86));
    return merge(g); };
  const trGeo = open => merge([-bz, bz].map(z => PG.turned([[0.18, 0.86], [0.27, 0.86], [0.27, 0.9], [0.2, 0.93], [0.21, 1.08], [0.31, 1.25], [0.3, 1.265], [0.185, 1.08]], 0, open ? { n: 28, a0: Math.PI / 2, a1: Math.PI * 1.5 } : { n: 18 }).translate(0, 0, z)));
  const thGeo = merge(cyX(0.172, -0.011, 0.011, 0, 0, 18));
  for (const s of [-1, 1]) {
    const to = s < 0 ? G : E.rightIn, cy = s < 0 ? cylA : cylB, run = [], cg = carbGeo(s > 0), tg = trGeo(s > 0);
    for (const z of cy) { const a = q(s, 0, 2.6), b = q(s, 0, 3.2); run.push(pipe([[...a, z], [...b, z], [s * 2.02, 3.13, z], [s * CX, CY, z]], 0.135, 11, 8), flange([...q(s, 0, 2.84), z], [s * S30, C30, 0], 0.17, 0.05, 0, 10), box(0.06, 0.6, 0.6, s * (CX - 0.03), CY, z)); }
    add(merge(run), '#b98a6a', 'fuel', '進氣歧管', { to });
    for (let k = 0; k < 3; k++) { const g = new THREE.Group(); g.position.set(s * CX, CY, (cy[2 * k] + cy[2 * k + 1]) / 2); if (s < 0) g.rotation.y = Math.PI; to.add(g); E.carbs.push(g);
      g.add(tag(mk(cg, '#d2a06a', 'fuel'), '化油器本體'), tag(mk(tg, '#dfe3e7', 'fuel'), '進氣喇叭口'));
      for (const z of [-bz, bz]) { const t = new THREE.Group(); t.position.set(0.2, 0, z); g.add(t); t.add(tag(mk(thGeo, '#1f2328', 'fuel', { outline: false }), '節氣門（蝶形閥）')); E.throttles.push(t); } }
    // 汽油管：沿化油器上方，每具一支分管
    add(merge(pipe([[s * (CX + 0.44), CY + 0.62, -3.2], [s * (CX + 0.44), CY + 0.62, 0], [s * (CX + 0.44), CY + 0.62, 2.0]], 0.035, 8, 7), ...[0, 1, 2].map(k => cyY(0.03, CY + 0.38, CY + 0.62, s * (CX + 0.44), (cy[2 * k] + cy[2 * k + 1]) / 2, 8))), '#c9772f', 'fuel', '汽油管', { to, line: false });
    if (s < 0) add(merge(ext([[-CX - 1.2, 2.52], [-CX - 1.75, 2.62], [-CX - 1.82, 3.1], [-CX - 1.62, 3.46], [-CX - 1.2, 3.5]], -2.95, 2.75, { r: 0.12, b: 0.06 }), ...[-1.9, 0, 1.8].map(z => box(0.05, 0.7, 0.05, -CX - 1.79, 3.0, z))), '#2b3036', 'fuel', '空氣濾清器外殼', { to });
    // ---- 排氣：每缸一支歧管，三支合一，再兩支合一往車尾 ----
    const ex = s < 0 ? G : E.rightEx, pr = [], cl = [];
    cy.forEach((z, i) => { const gk = i < 3 ? 0 : 1, zg = cy[gk * 3 + 2] + 0.6, yc = gk ? 0.42 : -0.1, p = q(s, 0.63, 2.36), j = i % 3 - 1; pr.push(pipe([[...p, z], [s * 2.05, 1.62, z], [s * 2.3, 1.05, z + 0.1], [s * (2.3 + 0.05 * j), yc + 0.12, Math.min(z + 0.6, zg - 0.1)], [s * (2.28 + 0.07 * j), yc, zg]], 0.095, 13, 7), flange([...p, z], [s * C30, -S30, 0], 0.17, 0.05, 0, 10)); });
    for (const gk of [0, 1]) { const zg = cy[gk * 3 + 2] + 0.6, yc = gk ? 0.42 : -0.1; cl.push(cyZ(0.2, zg - 0.06, zg + 0.34, s * 2.28, yc, 16, 0.13)); cl.push(pipe([[s * 2.28, yc, zg + 0.3], [s * 2.28, yc, Math.max(zg + 0.5, 3.4)], [s * 2.24, 0.16, 4.2]], 0.125, 10, 9)); }
    add(merge(pr), '#9c8d80', 'engine', '排氣歧管（每缸一支）', { to: ex, pid: 'v12' });
    add(merge(cl, cyZ(0.24, 4.05, 4.45, s * 2.24, 0.16, 16, 0.17), pipe([[s * 2.24, 0.16, 4.4], [s * 2.2, 0.16, 5.6], [s * 1.9, -0.1, 6.7], [s * 1.9, -0.45, 7.35]], 0.165, 16, 12), flange([s * 2.23, 0.16, 5.1], [0, 0, 1], 0.27, 0.12, 4)), '#8d8f93', 'engine', '排氣管（三合一、二合一）', { to: ex, pid: 'v12' });
  }
  // 消音器與 4 支尾管（位置推測）
  const mf = PG.poly(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [Math.cos(a) * 0.72, Math.sin(a) * 0.42]; }), 0);
  add(merge(PG.plate(mf, -3.1, 3.1, { b: 0.06 }).translate(0, -0.6, 8.0), ...[-2.4, 0, 2.4].map(x => PG.plate(PG.poly(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [Math.cos(a) * 0.75, Math.sin(a) * 0.45]; }), 0), x - 0.06, x + 0.06, { b: 0 }).translate(0, -0.6, 8.0))), '#7d8288', 'engine', '消音器', { pid: 'v12' });
  add(merge(...[-1.15, -0.65, 0.65, 1.15].map(x => merge(pipe([[x, -0.75, 8.6], [x, -0.8, 9.6], [x, -0.72, 12.5]], 0.15, 6, 10), PG.tube(0.15, 0.185, 0, 0.55, 0, { n: 14 }).rotateY(-Math.PI / 2).translate(x, -0.72, 12.45)))), '#c9ced4', 'engine', '尾管', { pid: 'v12' });
  // 引擎腳：左側兩個支架，下墊橡膠（接到車架的縱管）
  for (const z of [-2, 2]) add(merge(ext([[-1.1, 0.0], [-1.1, -0.45], [-1.9, -0.62], [-1.9, -0.5]], z - 0.16, z + 0.16, { r: 0.02 }), cyY(0.17, -0.8, -0.6, -1.75, z, 16)), IRON, 'engine', '引擎支架與橡膠座');
  add(merge(bolts), STEEL, 'engine', '固定螺栓', { line: false });
}
