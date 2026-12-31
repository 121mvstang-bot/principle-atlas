// 原理圖鑑｜無人機 10 機架
// 整機模型（js/drone/quad-model.js）放在原點；x = 40 處是可切換構型的示意機架，x = −40 處是單支機臂的懸臂樑。
// 場景 1 單位 = 0.1 m。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { group as quadModel, driveGeo, matOf } from '../drone/quad-model.js?v=1490';
import { limitZoom } from './zoom-limit.js?v=1490';
import * as PG from './part-geo.js?v=1490';
import { droneKit, plastic } from './drone-kit.js?v=1490';
import { pcb, addPcb } from './pcb-geo.js?v=1490';
import { BC, flat } from './board-kit.js?v=1490';
import { droneGrab, proxy } from './drone-grab.js?v=1490';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1490';

const $ = id => document.getElementById(id);
const canvas = $('frcanvas'), stage = canvas.parentElement, info = $('frinfo');
const active = () => document.body.dataset.view === 'frame';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, G0 = 9.80665;

// ---------- 規格 ----------
const FRAME = { name: 'MARK4 8″', wb: 367, mass: 215, mat: 'T700 碳纖維' };
// 材料：E（GPa）、ρ（kg/m³）；碳纖維板為 0/90 編織板面內模數（估計值）
const MATS = { cf: ['碳纖維板', 60, 1550, '#343a40'], al: ['6061 鋁合金', 69, 2700, '#ced4da'], g10: ['玻纖板 G10', 20, 1850, '#94d82d'], pla: ['PLA 列印', 3.5, 1240, '#74c0fc'], pa: ['尼龍 PA12', 1.7, 1010, '#f1f3f5'] };
const TIP = 0.062;           // 馬達 49 g + 8 吋槳約 13 g（kg，估計值）
const TYPES = {
  x: ['四軸 X', 4], plus: ['四軸 +', 4], h: ['四軸 H', 4], dc: ['死貓 Deadcat', 4], hex: ['六軸 X', 6], y6: ['Y6 共軸', 6], x8: ['X8 共軸', 8] };
const fs = { step: 0, type: 'x', wb: 367, pin: 8, mat: 'cf', L: 160, w: 14, t: 5, shift: 0, aw: 14, dm: 0, ctx: null };
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
function base() { const o = droneOps(); const m = (o && o.mass ? o.mass : 1195) / 1000, Tmax = o && o.Tmax ? o.Tmax : 9.1, n = o ? o.hover.n : 7000, nf = o ? o.full.n : 12600, D = (window.PARTS && window.PARTS.prop && window.PARTS.prop.d) || 8;
  const T40 = o && o.T40 ? o.T40 : 7.1, uhD = o && o.uhD ? o.uhD : 0.30, d40 = o && o.d40 ? o.d40 : 0.6, twrI = o && o.twrIdeal ? o.twrIdeal : 8.0;
  return { m, Tmax, T40, uhD, d40, twrI, n, nf, D, live: !!o }; }

// ---------- 渲染器與材質（攝影棚光、描邊、投影在 drone-kit.js） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.5; controls.maxDistance = 120;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const { M, outlineMat, lamp, shade } = droneKit(renderer, scene, { c: [0, 0, 0], r: 4, y: -0.5, w: 7, d: 7, opacity: 0.4 });
const { merge, at, poly, rect, circle } = PG;
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
function arrow(par, from, len, color, r = 0.05) {
  const g = new THREE.Group(); g.position.set(...from); par.add(g);
  const mat = plastic(color, { roughness: 0.5 }), sh = M(new THREE.CylinderGeometry(r, r, 1, 18), mat, false), hd = M(PG.alongY(PG.turned([[0, -r * 3], [r * 2.5, -r * 3], [0, r * 3.2]], r * 0.25, { n: 24 })), mat, false);
  g.add(sh); g.add(hd); g.userData = { sh, hd, r }; setLen(g, len); return g;
}
function setLen(g, len) { const hl = g.userData.r * 6, L = Math.max(0.001, Math.abs(len) - hl); g.visible = Math.abs(len) > 0.03;
  g.scale.y = len < 0 ? -1 : 1; g.userData.sh.scale.y = L; g.userData.sh.position.y = L / 2; g.userData.hd.position.y = L + hl / 2; }

const HD = { dead: new Set(), fall: 0, yaw: 0, F: 0, ry: 0, rv: 0, hold: false, amp: 0.05, bat: new THREE.Vector3(), bad: false, thr: false, y: 0, v: 0 };   // 用手操作的狀態
// ---------- 整機模型 ----------
const body = new THREE.Group(); scene.add(body);
const MOTORS = []; let battery = null, batHome = null, wbModel = FRAME.wb;
let modelTried = false;
// 第 1 步可以一層一層拿開：電池、槳、馬達往上，電路板從側面抽出來，剩下的就是機架
const LAY = { bat: { g: [], y: 0, max: 1.9 }, prop: { g: [], y: 0, max: 1.5 }, motor: { g: [], y: 0, max: 1.0 }, elec: { g: [], y: 0, max: 2.3, side: true } };
const layerOf = (ud, par) => ud.sys === 'frame' ? null : ud.part === 'battery' ? 'bat' : ud.sys === 'prop' ? 'prop' : ud.part === 'motor' ? 'motor' : 'elec';
function sysOf(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.sys) return n.userData; return {}; }
function loadModel() {   // 整機模型由程式產生（js/drone/quad-model.js）；機頭轉到 −x
  if (modelTried) return; modelTried = true;
  setTimeout(() => { try { build(quadModel({ rotY: Math.PI / 2 })); } catch (e) { console.warn(e); } }, 50);
}
function build(model) {
  model.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.scale.setScalar(10); holder.position.copy(c).multiplyScalar(-10); body.add(holder); holder.add(model);
  const ms = [], mp = [], by = new Map(); model.traverse(o => { if (o.isMesh) ms.push(o); });
  ms.forEach(o => { const ud = sysOf(o); if (ud.part === 'motor' && !ud.wire) mp.push(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
    const lay = layerOf(ud, o.parent); if (lay && o.parent === model) { if (!LAY[lay].g.length) { const s = new THREE.Group(); model.add(s); LAY[lay].g.push(s); } LAY[lay].g[0].add(o); } else if (lay && !LAY[lay].g.includes(o.parent)) LAY[lay].g.push(o.parent);
    const k = [o.parent.uuid, o.material.uuid, o.userData.line ? 1 : 0].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
  for (const l of by.values()) { const o = l[0], par = o.parent; l.forEach(x => par.remove(x)); par.add(M(l.length > 1 ? merge(l.map(x => x.geometry)) : o.geometry, o.material, !!o.userData.line)); }   // 同一群組、同材質併成一個網格
  const groups = {}; mp.forEach(p => { const k = (p.x < c.x ? 'F' : 'B') + (p.z < c.z ? 'R' : 'L'); (groups[k] ||= []).push(p); });
  for (const k of ['FR', 'BL', 'FL', 'BR']) { const g = groups[k]; if (!g) continue; const p = g.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / g.length).sub(c).multiplyScalar(10); MOTORS.push({ k, p }); }
  if (MOTORS.length === 4) { const a = MOTORS.find(m => m.k === 'FR').p, b = MOTORS.find(m => m.k === 'BL').p; wbModel = Math.hypot(a.x - b.x, a.z - b.z) * 100; }
  battery = model.getObjectByName('BATTERY'); if (battery) batHome = battery.position.clone();
  for (const l of Object.values(LAY)) l.g.forEach(g => { g.userData.home = g.position.clone(); });
  if (battery) new THREE.Box3().setFromObject(battery).getCenter(HD.bat).sub(body.position);
  // 推力箭頭與軸距量線
  MOTORS.forEach(m => { m.arrow = arrow(body, [m.p.x, m.p.y + 0.5, m.p.z], 1, '#2f9e44', 0.06); });
  const fr = MOTORS.find(m => m.k === 'FR'), bl = MOTORS.find(m => m.k === 'BL');
  if (fr && bl) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([fr.p.clone().setY(fr.p.y + 0.35), bl.p.clone().setY(bl.p.y + 0.35)]), new THREE.LineDashedMaterial({ color: '#d9480f', dashSize: 0.2, gapSize: 0.12 })); l.computeLineDistances(); body.add(l); wbLine = l; }
  update();
}
let wbLine = null;
const cgMark = new THREE.Group(); body.add(cgMark);
{ const s = new THREE.SphereGeometry(0.16, 16, 12); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6, i * Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: i % 2 ? '#212529' : '#ffd43b', side: THREE.DoubleSide, depthTest: false })); q.renderOrder = 12; cgMark.add(q); } cgMark.add(new THREE.Mesh(s, outlineMat)); }
cgMark.position.y = 0.3;

// ---------- 示意機架（x = 40） ----------
const FX = 40;
const demo = new THREE.Group(); demo.position.set(FX, 0, 0); scene.add(demo);
function layout(type, wb) {
  const R = wb / 2 / 1000, deg = Math.PI / 180, P = [];
  const ring = (n, off, coax) => { for (let i = 0; i < n; i++) { const a = off + i * TAU / n; P.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, coax, dir: i % 2 ? 1 : -1, arm: [0, 0] }); } };
  if (type === 'x') ring(4, 45 * deg); else if (type === 'plus') ring(4, 0); else if (type === 'hex') ring(6, 30 * deg);
  else if (type === 'y6') ring(3, 0, true); else if (type === 'x8') ring(4, 45 * deg, true);
  else if (type === 'h') { for (const [sx, sz, d] of [[1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, -1]]) P.push({ x: sx * R * 0.62, z: sz * R * 0.78, dir: d, arm: [sx * R * 0.62, 0] }); }
  else if (type === 'dc') { P.push({ x: R * 0.5, z: R * 0.87, dir: -1, arm: [0, 0] }, { x: R * 0.5, z: -R * 0.87, dir: 1, arm: [0, 0] }, { x: -R * 0.74, z: R * 0.67, dir: 1, arm: [0, 0] }, { x: -R * 0.74, z: -R * 0.67, dir: -1, arm: [0, 0] }); }
  return P;
}
// 機臂：由機身往外收窄，到馬達座再放寬；中間鏤空、馬達座有軸孔與四個螺絲孔（毫米 → ×0.01）
const U = 0.01, armShape = L => { const h = [[6, -8.5], [Math.min(34, L * 0.4), -8], [L - 34, -6.8], [L - 13, -15], [L + 9, -15.5], [L + 18, -7.5]]; return poly([...h, ...h.slice().reverse().map(([x, y]) => [x, -y])].map(v => v.map(c => c * U)), 0.03); };
const armPlate = L => flat(armShape(L), 0, 0.06, { b: 0.006, holes: [circle(0.04, L * U, 0, 18), ...[0, 1, 2, 3].map(i => circle(0.017, L * U + Math.cos(i * TAU / 4 + TAU / 8) * 0.095, Math.sin(i * TAU / 4 + TAU / 8) * 0.095, 10)), ...(L > 100 ? [rect((L - 86) * U, 0.05, 0.024, (L / 2 + 14) * U, 0)] : [])] });
const PARTS3 = {}, geoOf = () => { if (!PARTS3.m) { const g = driveGeo(), k = f => f.clone().scale(U, U, U); PARTS3.m = Object.fromEntries(Object.entries(g.motor).map(([n, f]) => [n, k(f)])); PARTS3.ccw = k(g.ccw); PARTS3.cw = k(g.cw); PARTS3.mat = {}; } return PARTS3; };
const MM = { gun: 'gun', dark: 'dark', copper: 'copper', bell: 'gun', silver: 'silver', steel: 'steel', nut: 'alu', ring: 'tpu' }, qmat = n => (geoOf().mat[n] ||= matOf({ mat: n }));
const CARB = plastic(BC.carbon, { roughness: 0.4 }), CARB2 = plastic('#383e47', { roughness: 0.45 }), BLADE = plastic('#4a525d', { roughness: 0.35 });
// 機身：下板、主板、鋁柱、上板、飛控堆疊、前方相機（機頭 +x）；lx、lz 是長寬
function hull3(lx, lz) {
  const g = new THREE.Group(), q = (a, b, c) => poly([[-a, -b + c], [-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c]], 0.05), a = lx / 2, b = lz / 2, n = lx > 2 ? 3 : 2;
  const post = Array.from({ length: n * 2 }, (_, i) => [(-1 + (i >> 1) * 2 / (n - 1)) * (a - 0.13), (i % 2 ? 1 : -1) * (b - 0.12)]), hl = post.map(([x, z]) => circle(0.018, x, -z, 12)), slot = lx > 2 ? [-1, 1].map(s => rect(lx * 0.2, lz * 0.4, 0.05, s * lx * 0.24, 0)) : [-1, 1].map(s => rect(0.16, lz * 0.5, 0.05, s * 0.42, 0));
  g.add(M(merge(flat(q(a * 0.86, b * 0.92, 0.14), -0.03, 0, { b: 0.004 }), flat(q(a, b, 0.16), 0.06, 0.09, { b: 0.005, holes: hl })), CARB2), M(flat(q(a, b * 0.82, 0.16), 0.44, 0.465, { b: 0.005, holes: [...slot] }), CARB2));
  g.add(M(merge(post.map(([x, z]) => at(PG.alongY(PG.turned([[0, 0.09], [0.028, 0.09], [0.028, 0.44], [0, 0.44]], 0.005, { n: 16 })), x, 0, z * (0.82 * b - 0.09) / (b - 0.12)))), '#aeb7c2'), M(merge(post.map(([x, z]) => at(PG.alongY(PG.capScrew(0.045)), x, 0.465, z * (0.82 * b - 0.09) / (b - 0.12)))), '#7d8794', false));
  const pb = addPcb(g, pcb({ w: 0.36, h: 0.36, t: 0.016, r: 0.03, parts: [['qfn', 0, 0, 0.1], ['soic', 0.11, 0.08, 8, 1.2], ['soic', -0.11, -0.08, 8, 1.2], ['c', 0.1, -0.1, 0, 1], ['c', -0.1, 0.1, 0, 1]] }), M); pb.rotation.x = -Math.PI / 2; pb.position.y = 0.26;
  const pe = addPcb(g, pcb({ w: 0.42, h: 0.42, t: 0.02, r: 0.03, parts: [-1, 1].flatMap(s => [-0.13, -0.05, 0.05, 0.13].flatMap(x => [['fet', x, s * 0.14, 0, 1.2]])) }), M, { mask: '#1f2a36' }); pe.rotation.x = -Math.PI / 2; pe.position.y = 0.16;
  g.add(M(merge([-1, 1].flatMap(s => [-1, 1].map(t => at(PG.alongY(PG.rod(0.018, 0.09, 0.29, 0.004, { n: 10 })), s * 0.15, 0, t * 0.15)))), '#c9a24a', false));
  // 相機：兩片側板夾住機身，鏡筒與玻璃
  const cx = a + 0.02; g.add(M(merge([-1, 1].map(s => at(PG.block(0.2, 0.34, 0.02, 0.05, 0.004), cx - 0.02, 0.265, s * 0.125)), at(PG.block(0.17, 0.19, 0.19, 0.03, 0.012), cx + 0.02, 0.27, 0), at(PG.turned([[0, 0.1], [0.075, 0.1], [0.075, 0.13], [0.058, 0.135], [0.062, 0.2], [0.045, 0.2], [0.04, 0.17], [0, 0.17]], 0.006, { n: 28 }), cx, 0.27, 0)), plastic('#23272d')), M(at(PG.turned([[0, 0.166], [0.042, 0.166], [0, 0.185]], 0.004, { n: 24 }), cx, 0.27, 0), plastic('#3d6ea8', { roughness: 0.12 }), false));
  // 上板的機頭箭頭
  g.add(M(flat(poly([[a - 0.36, -0.09], [a - 0.24, -0.09], [a - 0.24, -0.17], [a - 0.05, 0], [a - 0.24, 0.17], [a - 0.24, 0.09], [a - 0.36, 0.09]], 0.012), 0.465, 0.472, { b: 0 }), plastic('#c92a2a', { roughness: 0.7, envMapIntensity: 0.3 }), false));
  return g;
}
const spin = [];
function buildDemo() {
  demo.traverse(o => { if (o.geometry) o.geometry.dispose(); }); while (demo.children.length) demo.remove(demo.children[0]); spin.length = 0;
  const P = layout(fs.type, fs.wb), Rp = fs.pin * 0.0254 / 2 * 10, G3 = geoOf(), hh = fs.type === 'h';
  demo.add(hull3(hh ? fs.wb * 0.0062 + 0.42 : fs.type === 'dc' ? 1.7 : 1.36, hh ? 0.62 : 0.86));
  let overlap = false; const arms = [], put = [], hub = [];
  P.forEach((p, i) => {
    const mx = p.x * 10, mz = p.z * 10, ax = p.arm[0] * 10, az = p.arm[1] * 10, L = Math.hypot(mx - ax, mz - az) * 100, an = -Math.atan2(mz - az, mx - ax);
    arms.push(armPlate(L).rotateY(an).translate(ax, 0, az));
    for (const low of p.coax ? [0, 1] : [0]) { const dir = low ? -p.dir : p.dir, y = low ? -0.26 : 0.32, hit = P.some((q, k) => k !== i && Math.hypot((q.x - p.x) * 10, (q.z - p.z) * 10) < 2 * Rp - 1e-6);
      put.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, low ? 0 : 0.06, mz), new THREE.Quaternion().setFromEuler(new THREE.Euler(low ? Math.PI : 0, an, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
      overlap = overlap || hit;                                         // 與相鄰（非同軸）槳盤重疊就標紅
      const c = hit ? '#e03131' : dir > 0 ? '#1c7ed6' : '#f08c00', o = new THREE.Group(); o.position.set(mx, y, mz); demo.add(o); o.userData.i = i; hub.push(o);
      const b = M(dir > 0 ? G3.cw : G3.ccw, BLADE); b.scale.setScalar(fs.pin / 8); b.rotation.y = i * 1.3 + low * 0.8; o.add(b); spin.push({ m: b, s: -dir }); o.userData.b = b; o.userData.px = proxy(new THREE.CylinderGeometry(0.36, 0.36, 0.5, 18), o);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(Rp, 64), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: hit ? 0.3 : 0.16, side: THREE.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2; o.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(Rp, 0.012, 8, 90), new THREE.MeshBasicMaterial({ color: c })); rim.rotation.x = Math.PI / 2; o.add(rim);
      // 轉向箭頭：弧線加箭頭尖（dir < 0 為俯視逆時針）
      const mat = plastic(c, { roughness: 0.5 }), rr = Rp * 0.6, A = Math.PI * 0.55, s = -dir, a0 = 0.5, pt = u => { const a = a0 + s * A * u; return [Math.cos(a) * rr, 0.05, -Math.sin(a) * rr]; }, e = pt(1), t = a0 + s * A;
      o.add(M(PG.tubeAlong([0, 0.2, 0.4, 0.6, 0.8, 1].map(pt), 0.02, 30, 8), mat, false)); const hd = M(PG.turned([[0, -0.02], [0.062, -0.02], [0, 0.16]], 0.006, { n: 20 }), mat, false); hd.position.set(...e); hd.rotation.y = t + s * Math.PI / 2; o.add(hd); } });
  const am = M(merge(arms), CARB); demo.add(am);
  for (const [n, g] of Object.entries(G3.m)) { const line = n === 'bell'; if (line) { put.forEach(m => { const o = M(g, qmat(MM[n])); m.decompose(o.position, o.quaternion, o.scale); demo.add(o); }); continue; }
    const I = new THREE.InstancedMesh(g, qmat(MM[n]), put.length); put.forEach((m, k) => I.setMatrixAt(k, m)); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; demo.add(I); }
  demo.userData = { P, overlap, Rp, hub }; HD.dead.clear(); HD.fall = 0; HD.yaw = 0;
}

// ---------- 單支機臂懸臂樑（x = −40，放大 2 倍）：機臂根部夾在台座上，另一端裝馬達與槳 ----------
const AX = -40, ASC = 20;   // 1 m = 20 單位
const armG = new THREE.Group(); armG.position.set(AX, 0, 0); scene.add(armG);
const jawT = new THREE.Group(), jawB = new THREE.Group(); armG.add(jawT, jawB);
{ const F = 1.25, hb = (x, z) => at(PG.alongY(PG.bolt(0.15, 0)), x, 0.3, z), B4 = [[-0.62, -0.46], [-0.62, 0.46], [-0.2, -0.46], [-0.2, 0.46]];
  jawT.add(M(at(PG.slab(poly([[-0.41, 0], [0.41, 0], [0.41, 0.2], [0.31, 0.3], [-0.31, 0.3], [-0.41, 0.2]], 0.03), -0.66, 0.66, { b: 0.025, seg: 2 }), -0.41, 0, 0), '#9aa4b0'), M(merge(B4.map(([x, z]) => hb(x, z))), '#c9d0d8'));
  jawB.add(M(at(PG.slab(poly([[-0.41, 0], [0.41, 0], [0.41, -0.34], [0.5, -F + 0.2, -0.06], [0.72, -F + 0.12], [0.72, -F], [-0.72, -F], [-0.72, -F + 0.12], [-0.5, -F + 0.2, -0.06], [-0.41, -0.34]], 0.03), -0.66, 0.66, { b: 0.025, seg: 2 }), -0.41, 0, 0), '#7f8a97'));
  jawB.add(M(merge([[-0.99, -0.42], [-0.99, 0.42], [0.19, -0.42], [0.19, 0.42]].map(([x, z]) => at(PG.alongY(PG.bolt(0.12, 0)), x, -F + 0.12, z))), '#c9d0d8', false));
  jawB.add(M(PG.slab(poly([[-1.35, -F], [5.1, -F], [5.1, -F - 0.2], [-1.35, -F - 0.2]], 0.04), -1.0, 1.0, { b: 0.03, seg: 2 }), '#5d6875')); }
const refLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)]), new THREE.LineDashedMaterial({ color: '#8b95a1', dashSize: 0.1, gapSize: 0.07 })); armG.add(refLine);
let beam = null, tipMotor = null, tipArrow = null, tipProp = null;
function buildArm() {
  if (beam) armG.remove(beam.m);
  const L = fs.L / 1000 * ASC, w = fs.w / 1000 * ASC, t = Math.max(0.03, fs.t / 1000 * ASC), pad = Math.max(w * 0.5, 0.32), secs = [], N = 44, c = Math.min(t * 0.16, 0.02);
  for (let i = 0; i <= N; i++) { const x = -0.8 + (L + 1.16) * (i / N) , u = x - (L - 0.62), e = L + 0.36 - x, k = Math.max(0, Math.min(1, u / 0.34)), h = (w / 2 + (pad - w / 2) * k * k * (3 - 2 * k)) * (e < 0.3 ? Math.sqrt(Math.max(0.12, 1 - ((0.3 - e) / 0.3) ** 2)) : 1), y = t / 2; secs.push([[x, -y + c, -h], [x, -y, -h + c], [x, -y, h - c], [x, -y + c, h], [x, y - c, h], [x, y, h - c], [x, y, -h + c], [x, y - c, -h]]); }
  const col = MATS[fs.mat][3], g = PG.loft(secs, { fold: 0.5 }), m = M(g, fs.mat === 'al' ? '#c3cad3' : plastic(col, { roughness: 0.42 })), gs = [m.geometry]; m.traverse(o => { if (o.geometry && !gs.includes(o.geometry)) gs.push(o.geometry); });
  beam = { m, L, gs: gs.map(q => [q, q.attributes.position.array.slice()]) }; armG.add(m); jawT.position.y = t / 2; jawB.position.y = -t / 2;
  refLine.geometry.setFromPoints([new THREE.Vector3(0, 0, 0.4), new THREE.Vector3(L + 0.6, 0, 0.4)]); refLine.computeLineDistances();
  if (!tipMotor) { const G3 = geoOf(); tipMotor = new THREE.Group(); const s = new THREE.Group(); s.scale.setScalar(2); tipMotor.add(s); for (const [n, f] of Object.entries(G3.m)) s.add(M(f, qmat(MM[n]), n === 'bell')); tipProp = M(G3.ccw, BLADE); tipProp.position.y = 0.26; tipProp.rotation.y = 1.15; s.add(tipProp); armG.add(tipMotor); tipArrow = arrow(armG, [0, 0, 0], 1, '#2f9e44', 0.06); }
}
function bendArm(tipY) {   // 懸臂樑受端點集中力的撓曲線
  const L = beam.L, t = Math.max(0.03, fs.t / 1000 * ASC), Y = u => u <= 0 ? 0 : u >= 1 ? tipY + tipY * 1.5 * (u - 1) : tipY * (3 * u * u - u * u * u) / 2;
  for (const [g, o] of beam.gs) { const a = g.attributes.position, p = a.array; for (let i = 0; i < p.length; i += 3) p[i + 1] = o[i + 1] + Y(o[i] / L); a.needsUpdate = true; }
  tipMotor.position.set(L, tipY + t / 2, 0); tipMotor.rotation.z = Math.atan(1.5 * tipY / L); tipArrow.position.set(L, tipY + 0.85, 0);
}

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
function drawLabels(L) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || tween) { el.style.display = 'none'; return; }
    v.set(...it[1]).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = ''; if (el.innerHTML !== it[0]) el.innerHTML = it[0]; el.className = 'slab ' + (it[2] || ''); el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 說明欄共用 ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
const T = (id, txt, tip) => `<span class="term" data-term="#${id}" title="${tip || '到可調整處'}">${txt}</span>`;
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = o.R || 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  const Y2 = o.y2 ? (y => h - B - (y - o.y2[0]) / (o.y2[1] - o.y2[0]) * (h - B - 8)) : null;
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  if (Y2) { g.textAlign = 'left'; o.y2.forEach(v => g.fillText(o.fy2 ? o.fy2(v) : v, w - Rr + 3, Y2(v) + 3)); }
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    const YY = s.ax2 ? Y2 : Y;
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), YY(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    if (s.label) { g.fillStyle = s.c; g.font = '600 10px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(s.label[2], X(s.label[0]) + 4, YY(s.label[1]) - 4); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), YY(y)) : g.moveTo(X(x), YY(y))); g.stroke(); g.setLineDash([]);
  }
}
function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term), box_ = () => tgt && (tgt.closest('.ctl, .viz-row') || tgt);
    t.addEventListener('mouseenter', () => box_() && box_().classList.add('hl')); t.addEventListener('mouseleave', () => box_() && box_().classList.remove('hl'));
    t.addEventListener('click', () => { if (!tgt) return; tgt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const c = box_(); c.classList.add('hl'); clearTimeout(c._hl); c._hl = setTimeout(() => c.classList.remove('hl'), 3000); });
  });
}

// ---------- 力學 ----------
function armCalc() {
  const [nm, E9, rho] = MATS[fs.mat], E = E9 * 1e9, L = fs.L / 1000, w = fs.w / 1000, t = fs.t / 1000;
  const I = w * t ** 3 / 12, EI = E * I, k = 3 * EI / L ** 3, ma = rho * w * t * L, Me = TIP + 0.24 * ma, f1 = Math.sqrt(k / Me) / TAU;
  const B = base(), Th = B.m * G0 / 4, dH = Th / k, dM = B.Tmax / k, sig = B.Tmax * L * (t / 2) / I;
  return { nm, E, rho, I, EI, k, ma, f1, dH, dM, sig, fm: B.n / 60, fmF: B.nf / 60, Th, Tmax: B.Tmax };
}

// ---------- 步驟 ----------
const REFS = refs(['J. M. Gere, B. J. Goodno, <i>Mechanics of Materials</i>, 9th ed., Cengage, 2018, Ch. 9（懸臂樑撓度）。', 'S. S. Rao, <i>Mechanical Vibrations</i>, 6th ed., Pearson, 2017（含端點質量的等效質量）。', 'PX4 User Guide, “Multicopter Airframe Reference”、“Vibration Isolation.”', 'M. Ashby, <i>Materials Selection in Mechanical Design</i>, 5th ed., Elsevier, 2017（比剛度）。']);
const STEPS = [
  { t: '一副骨架', html: () => step({
    p: ['機架把馬達、電池、電路板固定在一起，重量只佔全機兩成左右，卻決定了很多事。馬達離多遠，槳就能裝多大。機臂夠不夠硬，決定振動會不會傳到飛控。',
      '圖上的橘色虛線是<b>軸距</b>，從一顆馬達量到對角那顆，買機架時看的就是這個數字。上下兩片板子夾著機臂，中間用鋁柱撐開，電路板裝在夾層裡，摔機時不容易撞到。'],
    notes: `<table class="steps"><tr><td>軸距</td><td id="t-wb"></td></tr><tr><td>機架重量</td><td>${FRAME.mass} g</td></tr><tr><td>材料</td><td>${FRAME.mat}</td></tr><tr><td>槳</td><td id="t-prop"></td></tr><tr><td>起飛重量</td><td id="t-m"></td></tr></table>` + list(['數字是無人機頁那台的。', 'T700 是一種常見的碳纖維等級，拉不容易斷。']), src: REFS }) },
  { t: '馬達怎麼排', html: () => step({
    p: ['切換看看各種排法。藍色的槳順時針轉，橘色的逆時針，隔壁兩顆一定反著轉，機身才不會跟著打轉。FPV 最常見的是 X，左右和前後一樣靈活。死貓把前臂張開，槳就不會拍進畫面。',
      '四顆馬達壞一顆，飛機就沒辦法穩住，只能摔得輕一點。六顆以上還有機會飛回來，所以載貴重相機的機器常用六軸或八軸。上下疊兩顆可以縮小體積，但是下面那顆吹到的是亂流，比較耗電。'],
    act: seg('f-type', [['x', 'X'], ['plus', '+'], ['h', 'H'], ['dc', '死貓'], ['hex', '六軸'], ['y6', 'Y6'], ['x8', 'X8']], fs.type),
    out: res([['r-n', '馬達'], ['r-red', '壞一顆還能控制嗎']]),
    calc: res([['r-ovl', '槳會不會打到']]),
    notes: '<table class="steps"><tr><th>排法</th><th>特點</th></tr><tr><td>X</td><td>左右、前後對稱，最常見</td></tr><tr><td>+</td><td>早期常用，前方那顆槳會擋鏡頭</td></tr><tr><td>H</td><td>機身長，好裝東西</td></tr><tr><td>死貓</td><td>前臂外張，槳不入鏡</td></tr><tr><td>六軸</td><td>載得重，比較耗電</td></tr><tr><td>Y6、X8</td><td>上下兩顆對轉；下面那顆少約 15–25% 效率（估計值）</td></tr></table>' + list(['換排法時，<a class="lk" href="#control" data-goto="control:6">飛控分配油門</a>的方式也要跟著改。', '六軸要能飛回來，飛控也得支援。']), src: REFS }) },
  { t: '槳能裝多大', html: () => step({
    p: ['大槳比較省電，誰都想裝大一點，可是隔壁兩支槳不能打到。軸距固定時，能裝多大就定了。馬達多的機器，隔壁靠得更近，同樣大小的機架只能用小一點的槳。',
      '拉大槳徑，圓盤碰在一起會變紅。實際上要再留 5 到 10 公釐，因為槳用力時會彎、機臂也會抖。槳太大還有一個麻煩，馬達要加速它比較慢，機身反應跟著變鈍。'],
    act: ctl('f-wb', '軸距', 150, 900, 1) + ctl('f-pin', '槳徑', 3, 20, 0.5),
    out: res([['r-dmax', '最大裝到'], ['r-gap', '槳尖還離多遠']]),
    calc: fx(`D<sub>最大</sub> = ${T('f-wb', 'W')} · sin(180° ÷ n)`, 'c-dmax') + fx('槳盤佔的比例 = n · π (D/2)² ÷ π (W/2 + D/2)²', 'c-area') + res([['r-disk', '槳盤總面積'], ['r-load', '每平方公尺扛多重']]) + gloss([['W', '軸距（mm）。'], ['n', '一圈有幾個馬達位置，上下疊的算一個。']]),
    notes: list(['大槳為什麼省電，見<a class="lk" href="#prop" data-goto="prop:0">螺旋槳</a>。']), src: REFS }) },
  { t: '用什麼材料', html: () => step({
    p: ['拿一把塑膠尺和一把鋼尺，一端壓在桌邊，另一端掛東西，塑膠尺彎得多。機臂也是這樣，馬達往上拉，它就會彎。碳纖維又輕又硬，所以現在的機架幾乎都用它。',
      '換成 PLA 看看，同樣的尺寸，彎得比碳纖維多十幾倍。3D 列印的塑膠適合做腳架、天線座這些小零件，拿來做機臂就太軟。鋁也很硬，重量卻多了快一倍，而且撞彎了回不來。'],
    act: seg('f-mat', [['cf', '碳纖維'], ['al', '鋁'], ['g10', 'G10'], ['pla', 'PLA'], ['pa', '尼龍']], fs.mat),
    out: res([['r-dM', '滿油門時彎了'], ['r-ma', '一支機臂重']]),
    calc: fx('δ = F L³ ÷ (3 E I)，I = w t³ ÷ 12', 'c-def') + fx('一樣硬時，重量 ∝ ρ ÷ E<sup>1/3</sup>', 'c-eq') + res([['r-dH', '懸停時彎了'], ['r-sig', '根部的應力']]) + gloss([['E', '楊氏模數（GPa），材料本身有多硬。'], ['ρ', '密度（kg/m³）。'], ['I', '截面的形狀效果。厚度變兩倍，硬度變八倍。'], ['δ', '機臂末端彎了多少。']]) + '<table class="steps" id="matt"></table>',
    notes: list(['3D 圖的彎曲放大過。', '碳纖維板的硬度跟編織方向有關，大約 40–70 GPa，這裡取 60（估計值）。', 'G10 是玻璃纖維板，不導電，早期機架常用。碳纖維會導電，裸露的焊點碰到它會短路。']), src: REFS }) },
  { t: '機臂會抖', html: () => step({
    p: ['把尺壓在桌邊彈一下，它會用固定的頻率抖動，伸出去長一點，抖得就慢。機臂末端掛著馬達，也有自己的頻率。如果馬達轉動的頻率剛好對上，會像推鞦韆一樣，抖得特別大。',
      '圖上的尖峰是機臂的頻率，兩條橘線是懸停和滿油門時的馬達。把機臂縮短、加厚，尖峰往右跑，靠近橘線就會抖得厲害。太長太軟也不好，尖峰掉得太低，飛控修正姿勢時機臂會跟著甩。'],
    act: ctl('f-L', '長度', 80, 300, 1) + ctl('f-w', '寬度', 6, 30, 0.5) + ctl('f-t', '厚度', 2, 10, 0.5),
    top: true, out: chart('cv-res', 170, '機臂與馬達的頻率') + legend([['#7048e8', '機臂'], ['#f08c00', '馬達（懸停到滿油門）'], ['#e03131', '槳葉通過']]),
    calc: fx(`f = (1 ÷ 2π) √(k ÷ (M + 0.24 m))，k = 3EI ÷ ${T('f-L', 'L')}³`, 'c-f1') + res([['r-f1', '機臂的頻率'], ['r-fm', '懸停馬達頻率'], ['r-ratio', '機臂 ÷ 懸停馬達'], ['r-k', '末端硬度']]) + gloss([['k', '末端推 1 公尺要多少力（N/m）。'], ['M', `末端的馬達和槳，約 ${TIP * 1000} g（估計值）。`], ['m', '機臂自己的重量，折合 0.24 倍掛在末端。']]),
    notes: list(['推鞦韆推得準時會盪得很高，物理上叫共振。', '這裡只算上下彎的抖動。真的機架還會扭，螺絲鬆了頻率也會變（估計值）。', '剩下的振動由飛控濾掉，見<a class="lk" href="#sensor" data-goto="sensor:7">感測器</a>。']), src: REFS }) },
  { t: '重心', html: () => step({
    p: ['電池是整台最重的東西，放偏了，重心就跟著偏。往前移，前面兩顆馬達得多出力才抬得平，後面兩顆輕鬆。懸停時看不出來，猛推油門時，前面那兩顆會先到頂。',
      '拉動電池，看四支綠色箭頭變長變短，黑黃小球是重心。裝電池前用手指托住機身兩側，前後會平衡就對了。上下偏一點倒沒關係，機身不會因為重心低就自己擺正，平衡全靠飛控。'],
    act: ctl('f-shift', '電池往前移', -60, 60, 1),
    out: res([['r-tf', '前面每顆'], ['r-tr', '後面每顆']]),
    calc: fx(`x = m<sub>電池</sub> · ${T('f-shift', 's')} ÷ m`, 'c-cg') + fx('T<sub>前</sub> = W (a + x) ÷ 4a，T<sub>後</sub> = W (a − x) ÷ 4a', 'c-tf') + res([['r-xcg', '重心移了'], ['r-head', '前面馬達的油門']]) + gloss([['a', '馬達到中心的前後距離。'], ['W', '全機重量（N）。']]),
    src: REFS }) },
  { t: '風被機臂擋住', html: () => step({
    p: ['槳往下吹的風，有一部分打在正下方的機臂上，把機臂往下推，剛好抵掉一點推力。藍色是往下吹的風，紅色是被擋住的部分。機臂寬，紅色就寬，推力箭頭跟著變短。',
      '所以槳下面的機臂能窄就窄，寧可做厚一點，一樣夠硬，擋到的風比較少。也有人把馬達倒過來裝在機臂下面，風就不會打到機臂，換成進氣那側被擋一點，損失比較小。'],
    act: ctl('f-aw', '槳下面的機臂多寬', 6, 40, 1),
    out: res([['r-loss', '推力少了（估計值）'], ['r-pw', '懸停多耗電']]),
    calc: fx('擋住的比例 = w · (R − r) ÷ (π R²)', 'c-blk') + fx('推力損失 ≈ 擋住的比例 × 1.0（估計值）', 'c-loss') + res([['r-blk', '擋住的比例']]) + gloss([['w', '機臂寬度（mm）。'], ['R', '槳的半徑（mm）。'], ['r', '槳中心不太出力的部分，取 15 mm。']]),
    notes: list(['這是只看面積的簡化算法。下面的風更快，機臂還有形狀的阻力，實際損失可能更大（推測，需實測）。']), src: REFS }) },
  { t: '推力夠不夠', html: () => step({
    p: ['四顆馬達一起出全力，能舉起幾台自己，這個倍數叫<b>推重比</b>。剛好一倍只能勉強離地，風一吹就沒有餘力修正。平穩拍攝至少要兩倍，玩花式和競速的常在八倍以上。',
      '把機架加重，倍數往下掉，飛行時間也變短，因為一路上都得多花力氣撐著。反過來往左拉，照這台的數字，省下 100 克大約可以多飛一成多，所以飛手對重量斤斤計較。'],
    act: ctl('f-dm', '機架加重', -100, 300, 5),
    out: res([['r-twr', '推重比'], ['r-ft', '飛行時間']]),
    calc: fx('推重比 = n · T ÷ (m g)', 'c-twr') + fx('懸停功率 ∝ m<sup>1.5</sup>', 'c-ph') + res([['r-mt', '全機重量'], ['r-uh', '懸停油門'], ['r-twrp', '瞬間全開的推重比'], ['r-twri', '電池不掉壓時']]) + gloss([['T', '一顆馬達的推力。電池電流限制在 99 A 以內，也算進內阻造成的壓降（估計值）。'], ['n', '馬達數量。']]),
    notes: list(['瞬間全開時電池電流會超過標示，只能撐一下，所以設計時看限制在 99 A 的那個值。', '飛行時間只算懸停耗電的變化。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0, 0], d: [-0.55, 0.62, 0.7], r: 2.95 },
  { t: [FX, 0, 0], d: [0.5, 0.85, 0.6], r: 3.15 },
  { t: [FX, 0, 0], d: [0.1, 1, 0.15], r: 3.65 },
  { t: [AX + 1.75, 0.2, 0], d: [0.2, 0.32, 1], r: 3.05 },
  { t: [AX + 1.75, 0.2, 0], d: [0.2, 0.32, 1], r: 3.05 },
  { t: [0, 0.35, 0], d: [0.05, 0.4, 1], r: 2.8 },
  { t: [0, 0, 0], d: [-0.55, 0.62, 0.7], r: 3.2 },
  { t: [0, 0.35, 0], d: [-0.55, 0.45, 0.7], r: 2.9 },
];
const sizeR = () => Math.max(1.7, 3.65 * (fs.wb / 2 + fs.pin * 12.7) / 285);   // 第 3 步：鏡頭距離跟著軸距與槳徑
let lastR = 3.65;
function followSize() { const r = sizeR(); SHOT[2].r = r; if (fs.step === 2 && !tween && active()) { camera.position.sub(controls.target).multiplyScalar(r / lastR).add(controls.target); shade.scale.set(r * 1.75, r * 1.75, 1); lamp.fit(SHOT[2].t, r * 1.3); } lastR = r; }
let tween = null;
function goShot(instant) {
  const s = SHOT[fs.step], G = s.t[0] > 20 ? [FX, -0.5, s.r * 1.75, s.r * 1.75] : s.t[0] < -20 ? [AX + 1.85, -1.55, 8.5, 4] : [0, -0.62, 6, 6]; shade.position.set(G[0], G[1], 0); shade.scale.set(G[2], G[3], 1); lamp.fit(s.t, s.r * 1.3); const tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const BW = v => body.localToWorld(v.clone()).toArray();
const mLab = f => MOTORS.map(m => [f(m), BW(m.p.clone().add(new THREE.Vector3(0, 0.7, 0)))]);
const LABELS = [
  () => [['軸距 ' + FRAME.wb + ' mm', [0, 0.75, 0]], ['機頭', BW(new THREE.Vector3(-2.3, 0.3, 0))]],
  () => [[TYPES[fs.type][0], [FX, 0.9, 0]], ['機頭', demo.localToWorld(new THREE.Vector3(1.15, 0.45, 0)).toArray()]],
  () => [[`軸距 ${fs.wb} mm、${fs.pin}″ 槳`, [FX, 0.6, 0]]],
  () => [[MATS[fs.mat][0] + ' 機臂', [AX + 1.2, 0.5, 0.4]], ['機身夾持', [AX - 0.4, 0.75, 0]], ['馬達＋槳', [AX + fs.L / 1000 * ASC + 0.6, tipMotor ? tipMotor.position.y + 0.35 : 0.5, 0]]],
  () => [['第一彎曲模態（放大）', [AX + 1.2, 0.8, 0.4]]],
  () => [['重心', cgMark.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.35, 0)).toArray()], ['機頭', BW(new THREE.Vector3(-2.3, 0.3, 0))]],
  () => mLab(() => '槳下機臂'),
  () => [['推重比 ' + fmt(twrNow, 1), [0, 1.2, 0]]],
];

// ---------- 說明欄 ----------
function render() {
  const k = fs.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { update, id: 'frame', here: '機架', steps: STEPS.map(s => s.t), k, go, prev: ['vtx', '圖傳', { step: 3 }], next: ['camera', '相機與雲台'] });
  bind([['f-wb', 'wb'], ['f-pin', 'pin'], ['f-L', 'L'], ['f-w', 'w'], ['f-t', 't'], ['f-shift', 'shift'], ['f-aw', 'aw'], ['f-dm', 'dm']], fs, update);
  segBind('f-type', fs, 'type', () => { update(); }, false); segBind('f-mat', fs, 'mat', () => { update(); }, false);
  bindTerms(); info.scrollTop = 0; update();
}
function go(k) { fs.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); enterHands(); }

let demoKey = '', armKey = '', twrNow = 0, arm = null, thrust = null;
function update() {
  const B = base(), W = B.m * G0;
  // 1
  put("t-wb", `${FRAME.wb} mm`);   /* 12/10：不再並列模型量測值（370 mm），避免同頁兩個數字 */ put('t-prop', `${B.D}″ × ${(window.PARTS && window.PARTS.prop && window.PARTS.prop.p) || 3.8}，${(window.PARTS && window.PARTS.prop && window.PARTS.prop.blades) || 2} 葉`); put('t-m', fmt(B.m * 1000) + ' g' + (B.live ? '' : '（預設）'));
  // 2、3 示意機架
  const dk = [fs.type, fs.wb, fs.pin].join(); if (dk !== demoKey) { buildDemo(); demoKey = dk; followSize(); }
  const P = demo.userData.P || [], nPos = P.length, nMot = TYPES[fs.type][1];
  put('r-n', nMot + ' 顆'); put('r-red', nMot >= 6 ? '可（需容錯混控）' : '不能完整控制', nMot < 6); put('r-ovl', demo.userData.overlap ? '重疊！' : '無', demo.userData.overlap);
  let dmin = Infinity; P.forEach((p, i) => P.forEach((q2, j) => { if (j > i) dmin = Math.min(dmin, Math.hypot(p.x - q2.x, p.z - q2.z) * 1000); }));
  const D = fs.pin * 25.4, nRing = nPos, dmax = fs.wb * Math.sin(Math.PI / nRing);
  put('o-f-wb', fmt(fs.wb) + ' mm'); put('o-f-pin', fmt(fs.pin, 1) + '″（' + fmt(D) + ' mm）');
  put('r-dmax', fmt(Math.min(dmax, dmin)) + ' mm（' + fmt(Math.min(dmax, dmin) / 25.4, 1) + '″）'); put('r-gap', fmt(dmin - D) + ' mm', dmin - D < 5);
  const disk = nPos * Math.PI * (D / 2000) ** 2; put('r-disk', fmt(disk * 1e4) + ' cm²'); put('r-load', fmt(W / disk) + ' N/m²');
  put('c-dmax', `= ${fs.wb} × sin(180° ÷ ${nRing}) = <b>${fmt(dmax)} mm</b>${fs.type === 'h' || fs.type === 'dc' ? '（H、死貓構型以實際最近的兩顆計算）' : ''}`);
  put('c-area', `${nPos} × π × (${fmt(D / 2)} mm)² = <b>${fmt(disk * 1e4)} cm²</b>`);
  // 4、5 機臂
  const ak = [fs.mat, fs.L, fs.w, fs.t].join(); if (ak !== armKey) { buildArm(); armKey = ak; }
  arm = armCalc();
  put('o-f-L', fmt(fs.L) + ' mm'); put('o-f-w', fmt(fs.w, 1) + ' mm'); put('o-f-t', fmt(fs.t, 1) + ' mm');
  const mt = q('matt'); if (mt) { const ref = MATS.cf; mt.innerHTML = '<tr><th>材料</th><th>E（GPa）</th><th>ρ（kg/m³）</th><th>E/ρ</th><th>同剛度相對質量</th></tr>' + Object.entries(MATS).map(([k, [nm, E, r]]) =>
    `<tr class="${k === fs.mat ? 'on' : ''}"><td>${nm}</td><td>${E}</td><td>${r}</td><td>${fmt(E * 1000 / r, 1)}</td><td>${fmt((r / Math.cbrt(E)) / (ref[2] / Math.cbrt(ref[1])), 2)}</td></tr>`).join(''); }
  put('r-dH', fmt(arm.dH * 1000, 2) + ' mm'); put('r-dM', fmt(arm.dM * 1000, 1) + ' mm', arm.dM * 1000 > 5); put('r-ma', fmt(arm.ma * 1000, 1) + ' g'); put('r-sig', fmt(arm.sig / 1e6) + ' MPa');
  put('c-def', `I = ${fs.w} × ${fs.t}³ ÷ 12 = ${fmt(arm.I * 1e12)} mm⁴；δ<sub>懸停</sub> = <b>${fmt(arm.dH * 1000, 2)} mm</b>`);
  put('c-eq', `${arm.nm}：相對碳纖維 <b>${fmt((arm.rho / Math.cbrt(arm.E / 1e9)) / (MATS.cf[2] / Math.cbrt(MATS.cf[1])), 2)} 倍</b>`);
  put('r-f1', fmt(arm.f1) + ' Hz'); put('r-fm', fmt(arm.fm) + ' Hz'); put('r-ratio', fmt(arm.f1 / arm.fm, 2), Math.abs(arm.f1 / arm.fm - 1) < 0.2 || Math.abs(arm.f1 / (2 * arm.fm) - 1) < 0.2); put('r-k', fmt(arm.k) + ' N/m');
  put('c-f1', `k = ${fmt(arm.k)} N/m，M<sub>eff</sub> = ${fmt((TIP + 0.24 * arm.ma) * 1000, 1)} g → <b>${fmt(arm.f1)} Hz</b>`);
  const cr = q('cv-res'); if (cr && cr.offsetParent) { const fx1 = Math.max(400, Math.ceil(2.2 * arm.fmF / 100) * 100), pts = [];
    for (let f = 1; f <= fx1; f += fx1 / 300) { const r = f / arm.f1, z = 0.03; pts.push([f, 20 * Math.log10(1 / Math.sqrt((1 - r * r) ** 2 + (2 * z * r) ** 2))]); }
    plot(cr, [{ pts: [[arm.fm, -40], [arm.fm, 40]], c: '#f08c00', w: 1, dash: [3, 3] }, { pts: [[arm.fmF, -40], [arm.fmF, 40]], c: '#f08c00', w: 1, dash: [3, 3] }, { label: [arm.fm, 34, '懸停'], c: '#f08c00' },
      { pts: [[2 * arm.fm, -40], [2 * arm.fm, 40]], c: '#e03131', w: 1, dash: [3, 3] }, { pts, c: '#7048e8', w: 2 }],
      { x0: 0, x1: fx1, y0: -40, y1: 40, fy: v => v + ' dB', xl: `頻率 0 – ${fx1} Hz：機臂響應（阻尼比 0.03，估計值）`, L: 40 }); }
  // 6 重心
  const mg = (window.PARTS && window.PARTS.battery && window.PARTS.battery.g) || 510, mb = mg / 1000, a = FRAME.wb / 2 / Math.SQRT2 / 1000, xcg = mb * fs.shift / 1000 / B.m, Tf = W * (a + xcg) / (4 * a), Tr = W * (a - xcg) / (4 * a);
  put('o-f-shift', (fs.shift > 0 ? '+' : '') + fmt(fs.shift) + ' mm'); put('r-xcg', fmt(xcg * 1000, 1) + ' mm'); put('r-tf', fmt(Tf, 2) + ' N'); put('r-tr', fmt(Tr, 2) + ' N');
  const dF = B.uhD * Math.sqrt(Tf / (W / 4)); put('r-head', fmt(dF * 100) + '%', dF > 0.8 * B.d40);
  put('c-cg', `= ${fmt(mg)} g × ${fmt(fs.shift)} mm ÷ ${fmt(B.m * 1000)} g = <b>${fmt(xcg * 1000, 1)} mm</b>`);
  put('c-tf', `a = ${fmt(a * 1000)} mm：T<sub>前</sub> = <b>${fmt(Tf, 2)} N</b>，T<sub>後</sub> = <b>${fmt(Tr, 2)} N</b>（差 ${fmt((Tf - Tr) / (W / 4) * 100)}%）`);
  thrust = { Tf, Tr, xcg };
  // 7 遮擋
  const R = B.D * 25.4 / 2, rh = 15, blk = fs.aw * (R - rh) / (Math.PI * R * R), loss = blk;
  put('o-f-aw', fmt(fs.aw) + ' mm'); put('r-blk', fmt(blk * 100, 1) + '%'); put('r-loss', fmt(loss * 100, 1) + '%'); put('r-pw', fmt((Math.pow(1 / (1 - loss), 1.5) - 1) * 100, 1) + '%');
  put('c-blk', `= ${fmt(fs.aw)} × (${fmt(R)} − ${rh}) ÷ (π × ${fmt(R)}²) = <b>${fmt(blk * 100, 1)}%</b>`); put('c-loss', `<b>${fmt(loss * 100, 1)}%</b> 推力`);
  // 8 重量
  const m2 = B.m + fs.dm / 1000, twr = 4 * B.T40 / (m2 * G0), twrP = 4 * B.Tmax / (m2 * G0), twrI = B.twrI * B.m / m2, ft = Math.pow(B.m / m2, 1.5), uh = B.uhD * Math.sqrt(m2 / B.m);
  twrNow = twr;
  put('o-f-dm', (fs.dm > 0 ? '+' : '') + fmt(fs.dm) + ' g'); put('r-mt', fmt(m2 * 1000) + ' g'); put('r-twr', fmt(twr, 2), twr < 2); put('r-twrp', fmt(twrP, 2)); put('r-twri', fmt(twrI, 2));
  put('r-uh', `${fmt(uh * 100)}%（上限 ${fmt(B.d40 * 100)}%）`, uh > 0.8 * B.d40); put('r-ft', (ft >= 1 ? '+' : '') + fmt((ft - 1) * 100, 1) + '%');
  put('c-twr', `= 4 × ${fmt(B.T40, 1)} ÷ (${fmt(m2, 3)} × 9.81) = <b>${fmt(twr, 2)}</b>`); put('c-ph', `功率比 (${fmt(m2 * 1000)}/${fmt(B.m * 1000)})<sup>1.5</sup> = ${fmt(1 / ft, 3)}`);
}

// ---------- 直接用手操作 3D ----------
const G3 = droneGrab({ view: 'frame', renderer, scene, camera, controls, info, active }), V3 = (...p) => new THREE.Vector3(...p), up3 = () => V3(0, 1, 0), wp = o => o.getWorldPosition(V3());
// 1 把東西一層一層拿開
const cenOf = l => { const b = new THREE.Box3(); l.g.forEach(g => b.expandByObject(g)); return b.isEmpty() ? V3() : b.getCenter(V3()); };
for (const [k, l] of Object.entries(LAY)) { let c = V3(); const pick = k === 'prop' || k === 'motor'; const pp = pick ? [0, 1, 2, 3].map(() => proxy(k === 'prop' ? new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20) : new THREE.CylinderGeometry(0.34, 0.34, 0.34, 18), body)) : []; l.px = pp; G3.add(0, { id: '拿開 ' + k, kind: 'lin', objs: () => [...l.g, ...pp], glow: () => l.g, at: () => { if (!l.c && l.g.length) l.c = cenOf(l).add(l.side ? V3(0, 0, -l.y) : V3(0, -l.y, 0)); return c.copy(l.c || c).add(pick && MOTORS.length ? V3(MOTORS[0].p.x, 0, MOTORS[0].p.z) : V3()).add(l.side ? V3(0, 0, l.y) : V3(0, l.y, 0)); }, arrowAt: () => c.clone().add(l.side ? V3(0, 0, 0.8) : V3(0, 0.55, 0)), arrow: k !== 'motor', dir: () => (l.side ? V3(0, 0, 1) : up3()), r: 0.6, start() { l.hold = true; }, move(d) { l.y = Math.max(0, Math.min(l.max, l.y + d)); },
  end() { l.hold = false; const all = Object.values(LAY).every(x => x.y > 0.5); if (all && !HD.bad) { HD.bad = true; G3.ok(body); } if (!all) HD.bad = false; } }); }
// 2 按一顆馬達讓它停：四軸翻掉，六軸以上撐得住
const hubOf = i => (demo.userData.hub || [])[i], coaxN = () => (demo.userData.hub || []).length;
for (let i = 0; i < 8; i++) { const w = () => (hubOf(i) ? wp(hubOf(i)) : V3()), rad = () => { const h = hubOf(i); return h ? V3(h.position.x, 0, h.position.z).normalize() : V3(1, 0, 0); };
  G3.add(1, { id: '停馬達 ' + (i + 1), kind: 'press', on: () => !!hubOf(i), objs: () => (hubOf(i) ? [hubOf(i)] : []), glow: () => (hubOf(i) ? [hubOf(i).userData.b] : []), at: w, dir: up3, start() { const S = HD.dead; S.has(i) ? S.delete(i) : S.add(i); hubOf(i).children.forEach(o => { if (o !== hubOf(i).userData.b && o !== hubOf(i).userData.px) o.visible = !S.has(i); }); if (S.size === 1 && coaxN() >= 6) G3.ok(demo.children[0]); } });
  // 3 抓馬達改軸距，抓槳的圓盤改槳徑
  G3.add(2, { id: '拉軸距 ' + (i + 1), kind: 'lin', on: () => !!hubOf(i), objs: () => (hubOf(i) ? [hubOf(i).userData.px] : []), glow: () => (hubOf(i) ? [hubOf(i).userData.px] : []), at: w, dir: rad, r: 0.75, arrow: i === 1, move(d) { G3.slide('f-wb', d * 200); gapBad(); }, end: gapEnd });
  G3.add(2, { id: '拉槳 ' + (i + 1), kind: 'lin', on: () => !!hubOf(i), objs: () => (hubOf(i) ? [hubOf(i)] : []), glow: () => (hubOf(i) ? [hubOf(i).userData.b] : []), at: w, arrowAt: () => w().add(rad().multiplyScalar(demo.userData.Rp || 1)), dir: rad, r: 0.6, arrow: i === 0, move(d) { G3.slide('f-pin', d * 2 / 0.254); gapBad(); }, end: gapEnd }); }
function gapBad() { if (demo.userData.overlap) HD.bad = true; }
function gapEnd() { const P = demo.userData.P; let m = 1e9; P.forEach((p, i) => P.forEach((r, j) => { if (j > i) m = Math.min(m, Math.hypot(p.x - r.x, p.z - r.z) * 1000); })); const g = m - fs.pin * 25.4; if (HD.bad && g >= 5 && g <= 22) { HD.bad = false; G3.ok(demo); } }
function demoFly(dt, st) { const n = HD.dead.size, bad = st === 1 && n > 0 && (coaxN() < 6 || n > 1); HD.fall += ((bad ? 1 : 0) - HD.fall) * Math.min(1, dt * (bad ? 0.9 : 4)); if (bad) HD.yaw += dt * 3.2 * HD.fall; else HD.yaw *= Math.max(0, 1 - dt * 4);
  const ax = V3(); for (const i of HD.dead) if (hubOf(i)) ax.add(V3(hubOf(i).position.z, 0, -hubOf(i).position.x).normalize()); if (!ax.lengthSq()) ax.set(1, 0, 0); const lean = st === 1 && n && !bad ? 0.05 : 0.75 * HD.fall;
  demo.quaternion.setFromAxisAngle(up3(), (st === 1 ? Math.sin(tt * 0.4) * 0.25 : 0) + HD.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(ax.normalize(), lean)); demo.position.y = -0.35 * HD.fall; }
// 4、5 扳機臂末端，放手讓它彈；按機臂換材料；拉長、加厚
function ring(dt) { const w = TAU * Math.min(3, Math.max(0.5, arm.f1 / 40)), z = 0.05; if (HD.hold) { const x = HD.F * arm.Th / arm.k * ASC * 60; HD.ry = 1.1 * Math.tanh(x / 1.1); HD.rv = 0; return; } for (let i = 0; i < 4; i++) { const h = dt / 4; HD.rv += (-w * w * HD.ry - 2 * z * w * HD.rv) * h; HD.ry += HD.rv * h; } }
const tipAt = () => (tipMotor ? wp(tipMotor) : V3()), beamP = () => (beam ? [beam.m] : []), beamAt = () => V3(AX + (beam ? beam.L * 0.45 : 1), 0.1, 0);
G3.add(3, { id: '扳機臂', kind: 'lin', objs: () => (tipMotor ? [tipMotor] : []), at: tipAt, arrowAt: () => tipAt().add(V3(0.75, 0.2, 0)), dir: up3, r: 0.7, start() { HD.hold = true; HD.F = 0; }, move(d) { HD.F = Math.max(-4, Math.min(4, HD.F + d * 2)); }, end() { HD.hold = false; } });
G3.add(3, { id: '換材料', kind: 'press', objs: beamP, at: beamAt, dir: up3, start() { const k = Object.keys(MATS); G3.pick('f-mat', k[(k.indexOf(fs.mat) + 1) % k.length]); } });
const resBad = () => Math.abs(arm.f1 / arm.fm - 1) < 0.2 || Math.abs(arm.f1 / (2 * arm.fm) - 1) < 0.2, resEnd = () => { if (resBad()) HD.bad = true; else if (HD.bad) { HD.bad = false; if (beam) G3.ok(beam.m); } };
G3.add(4, { id: '拉長機臂', kind: 'lin', objs: () => (tipMotor ? [tipMotor] : []), at: tipAt, arrowAt: () => tipAt().add(V3(0.95, 0, 0)), dir: () => V3(1, 0, 0), r: 0.7, move(d) { G3.slide('f-L', d * 1000 / ASC); if (resBad()) HD.bad = true; }, end: resEnd });
G3.add(4, { id: '加厚機臂', kind: 'lin', pad: 0.4, objs: beamP, at: beamAt, arrowAt: () => beamAt().add(V3(0, 0.25, 0.3)), dir: up3, r: 0.6, move(d) { G3.slide('f-t', d * 5); if (resBad()) HD.bad = true; }, end: resEnd });
// 6 推電池；7 拉寬紅色區；8 往下拉加重，按住馬達給全油門
G3.add(5, { id: '推電池', kind: 'lin', objs: () => (battery ? [battery] : []), at: () => HD.bat.clone().add(V3(-fs.shift / 100, 0, 0)), arrowAt: () => HD.bat.clone().add(V3(-fs.shift / 100, 0.45, 0)), dir: () => V3(-1, 0, 0), r: 0.7, move(d) { G3.slide('f-shift', d * 100); if (Math.abs(fs.shift) > 20) HD.bad = true; }, end() { if (HD.bad && Math.abs(fs.shift) < 5) { HD.bad = false; G3.ok(battery); } } });
for (let i = 0; i < 4; i++) { const it = () => dwG && dwG.userData.items[i], side = () => (it() ? V3(-it().d.z, 0, it().d.x) : up3()); G3.add(6, { id: '拉寬 ' + (i + 1), kind: 'lin', objs: () => (it() ? [it().px] : []), at: () => (it() ? wp(it().strip) : V3()), dir: side, r: 0.55, arrow: i === 1, move(d) { G3.slide('f-aw', d * 45); if (fs.aw > 24) HD.bad = true; }, end() { if (HD.bad && fs.aw <= 10) { HD.bad = false; G3.ok(body); } } }); }
const load = new THREE.Group(); body.add(load); { const g = PG.block(0.5, 0.1, 0.5, 0.03, 0.02); for (let i = 0; i < 6; i++) { const m = M(g, '#8d96a3'); m.position.y = -0.62 - i * 0.115; load.add(m); } }
const holdB = proxy(new THREE.SphereGeometry(1, 18, 12).scale(1.15, 0.62, 0.75), body), motP = [0, 1, 2, 3].map(() => proxy(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 18), body));
motP.forEach((m, i) => G3.add(7, { id: '全油門 ' + (i + 1), kind: 'press', objs: () => [m], glow: () => LAY.motor.g, at: () => wp(m), dir: up3, start() { HD.thr = true; }, end() { HD.thr = false; } }));
G3.add(7, { id: '加重', kind: 'lin', objs: () => [load, holdB], glow: () => [load, ...LAY.bat.g], at: () => body.localToWorld(V3(0, 0, 0)), arrowAt: () => body.localToWorld(V3(0, -0.5, 0.75)), dir: () => V3(0, -1, 0), r: 0.7, move(d) { G3.slide('f-dm', d * 190); } });
function hover(dt, st) { const on = st === 7; for (const [k, dy] of [['prop', 0.28], ['motor', 0]]) LAY[k].px.forEach((m, i) => { m.visible = st === 0; if (MOTORS[i]) m.position.copy(MOTORS[i].p).setY(MOTORS[i].p.y + dy + LAY[k].y); }); load.visible = on; load.children.forEach((m, i) => { m.visible = fs.dm > i * 50 + 2; }); motP.forEach((m, i) => { if (MOTORS[i]) m.position.copy(MOTORS[i].p); });
  if (on && HD.thr) { HD.v += (twrNow - 1) * 1.1 * dt; HD.y += HD.v * dt; if (HD.y > 0.85) { HD.y = 0.85; HD.v = 0; } } else { HD.v = 0; HD.y *= Math.max(0, 1 - dt * (on ? 2.5 : 20)); } body.position.y = on ? HD.y : 0; }
function enterHands() { Object.assign(HD, { fall: 0, yaw: 0, F: 0, ry: 0, rv: 0, hold: false, bad: false, thr: false, y: 0, v: 0 }); if (HD.dead.size) { HD.dead.clear(); buildDemo(); } G3.enter(fs.step); }

// ---------- 每格動畫 ----------
let tt = 0;
let dwG = null;
function buildDownwash() {
  dwG = new THREE.Group(); dwG.userData.items = []; body.add(dwG);
  const colM = new THREE.MeshBasicMaterial({ color: '#4dabf7', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const stM = new THREE.MeshBasicMaterial({ color: '#e03131', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  MOTORS.forEach(m => { const p = m.p.clone(), d = new THREE.Vector3(-p.x, 0, -p.z).normalize();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.85, 2.4, 40, 1, true), colM); col.position.set(p.x, p.y - 1.1, p.z); dwG.add(col);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 1), stM); strip.rotation.y = -Math.atan2(d.z, d.x); dwG.add(strip);
    const px = proxy(new THREE.BoxGeometry(1, 0.12, 1), dwG); px.rotation.copy(strip.rotation); dwG.userData.items.push({ p, d, col, strip, px }); });
}
function tick(dt) {
  tt += dt * (reduceMotion ? 0.3 : 1);
  const st = fs.step, all = !!tween, B = base();
  body.visible = all || [0, 5, 6, 7].includes(st); demo.visible = all || st === 1 || st === 2; armG.visible = all || st === 3 || st === 4;
  if (wbLine) wbLine.visible = st === 0;
  cgMark.visible = st === 5;
  // 重心與電池位置（前 = 模型 −x）
  if (battery && batHome) battery.position.z = batHome.z - (st === 5 ? fs.shift / 1000 : 0);
  for (const l of Object.values(LAY)) { if (st) l.y = 0; else if (!l.hold && l.y < 0.3 && l.y > 0) l.y = Math.max(0, l.y - dt * 1.5); l.g.forEach(g => { const h = g.userData.home; if (!h) return; g.position.y = h.y + (l.side ? 0 : l.y / 10); if (l.side) g.position.x = h.x - l.y / 10; }); }
  if (thrust) cgMark.position.x = -thrust.xcg * 10;
  // 步驟 7 下洗遮擋：槳下方的氣流柱（藍）與被機臂擋住的區域（紅，寬度跟著滑桿）；推力箭頭依損失縮短
  const dwR = B.D * 25.4 / 2, dwLoss = st === 6 ? fs.aw * (dwR - 15) / (Math.PI * dwR * dwR) : 0;
  if (st === 6 && !dwG && MOTORS.length) buildDownwash();
  if (dwG) { dwG.visible = st === 6; if (st === 6) dwG.userData.items.forEach(it => { const r = dwR / 100;
    it.col.scale.set(r, 1, r); it.strip.scale.set((dwR - 15) / 100, 1, fs.aw / 100);
    const off = (15 + (dwR - 15) / 2) / 100; it.strip.position.set(it.p.x + it.d.x * off, it.p.y - 0.25, it.p.z + it.d.z * off); it.px.position.copy(it.strip.position); it.px.scale.set(it.strip.scale.x, 1, Math.max(0.3, it.strip.scale.z)); }); }
  MOTORS.forEach(m => { if (!m.arrow) return; const front = m.k[0] === 'F';
    const T = (st === 7 && HD.thr ? B.T40 : st === 5 && thrust ? (front ? thrust.Tf : thrust.Tr) : B.m * G0 / 4 * (1 + fs.dm / 1000 / B.m)) * (1 - dwLoss);
    setLen(m.arrow, (0.3 + 2.2 * T / B.Tmax * 2) * (st === 7 ? 0.5 : 1)); m.arrow.visible = st === 5 || st === 6 || st === 7; });
  // 機臂：步驟 4 靜態下垂（放大），步驟 5 以第一模態振動（放大、放慢）
  if (arm) { const ex = 0.18 / Math.max(arm.dM, 1e-4) * 0.0012;
    const Qf = r => 1 / Math.sqrt((1 - r * r) ** 2 + (0.06 * r) ** 2), rr = arm.fm / arm.f1, soft = x => 1.25 * Math.tanh(x / 1.25); HD.amp += (Math.min(0.75, Math.max(0.035, 0.07 * Math.max(Qf(rr), 0.5 * Qf(2 * rr)))) - HD.amp) * Math.min(1, dt * 4); ring(dt);
    const tip = HD.ry + (st === 4 ? HD.amp * Math.sin(tt * TAU * Math.min(3, arm.fm / 40)) : soft(arm.dH * ASC * 60));
    bendArm(st === 4 ? tip : tip); setLen(tipArrow, st === 3 ? 0.9 : 0.01); }
  if (demo.visible) spin.forEach((q, i) => { if (st === 1 && HD.dead.has(i)) return; q.m.rotation.y += q.s * dt * (reduceMotion ? 0 : 1.6); });
  demoFly(dt, st); hover(dt, st);
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  loadModel();
  const p = window.LINK.take('frame'); if (p) { fs.ctx = p; if (p.step != null) fs.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  render(); goShot(true); enterHands();
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); goShot(true); takeLink();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt);
  if (tween) { const k = Math.min(1, (performance.now() - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  G3.tick(dt); controls.update(); renderer.render(scene, camera); drawLabels(LABELS[fs.step]());
});
