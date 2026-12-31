// 原理圖鑑｜引擎 3.3 化油器、3.4 噴油嘴、3.5 三種噴射：剖開的模型、流動粒子、供油的計算（第一次進到這三步才載入模型）
// 模型 js/data/engine-fuel-cad.js（單位 mm × 0.05）。3.3、3.4 是單獨的零件（掛在 root），3.5 接在同一顆單缸引擎的缸頭上（掛在 headG）。
import * as THREE from 'three';
import { u, COL, BUILD } from './engine-parts.js?v=1470';
import { loadSet } from './engine-cad.js?v=1470';
import { G } from './engine-core.js?v=1470';
import { lookMat } from './lab-look.js?v=1470';
import { pcb, addPcb } from './pcb-geo.js?v=1470';

Object.assign(COL, { copper: '#c9793f', copS: '#e8a873', brassS: '#e6cb87', seci: '#c0b3bd', secD: '#69717c', gasket: '#2b2f36' });
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, RND = Math.random, TAU = Math.PI * 2;

// ---------- 化油器的計算：1.6 公升四缸、喉管內徑 28 mm、節氣門 40 mm（示例值） ----------
const P0 = 101300, RHO = 1.2, RF = 740, A_TH = Math.PI / 4 * 0.028 ** 2, VD = 1.6e-3, LIFT = 0.005;       // 油面比噴嘴低 5 mm
const psi = r => { const g = 1.4, k = Math.max(r, 0.528); return Math.sqrt(2 * g / (g - 1) * (k ** (2 / g) - k ** ((g + 1) / g))); };
export function airFlow(thr, rpm) {   // thr 0–1；節氣門的縫隙與引擎吸氣量相等時的歧管壓力
  const a = (6 + 78 * thr) * Math.PI / 180, At = Math.PI / 4 * 0.04 ** 2 * (1 - Math.cos(a) / Math.cos(6 * Math.PI / 180) + 0.006); let lo = 1e4, hi = P0;
  for (let i = 0; i < 40; i++) { const p = (lo + hi) / 2, need = RHO * p / P0 * VD * rpm / 120 * 0.88, give = 0.8 * At * P0 / Math.sqrt(287 * 298) * psi(p / P0); if (give > need) lo = p; else hi = p; }
  const m = RHO * lo / P0 * VD * rpm / 120 * 0.88, v = m / RHO / A_TH; return { m, pm: lo, v, dp: 0.5 * RHO * v * v };
}
const KJ = RHO * A_TH * Math.sqrt(2 / RHO) / Math.sqrt(2 * RF) / 13.1, IDL = airFlow(0.03, 900);          // 主量孔：流量大時空燃比 13.1；怠速量孔：怠速時 12.8
export function carbFuel(f, thr, dLift = 0) { const h = RF * 9.81 * Math.max(-0.004, LIFT + dLift), main = KJ * Math.sqrt(2 * RF * Math.max(0, f.dp - h)), idle = IDL.m / 12.8 * Math.sqrt(Math.max(0, P0 - f.pm) / (P0 - IDL.pm)) * clamp(1 - (thr - 0.05) / 0.3, 0, 1) * 1.05; return { main, idle }; }

// ---------- 噴油嘴的計算：全開每分鐘 250 cc、通電後 1 ms 才打開（估計值） ----------
export const INJ = { q: 250 / 60 * 0.74, dead: 1 };                                                        // mg/ms
export const injMg = ms => Math.max(0, ms - INJ.dead) * INJ.q, airMg = load => 1.18 * G.Vd * 1e6 * 0.86 * load;   // 單缸一次吸進的空氣（mg）

export function fuelBench(X) {
  const { stage } = X, { root, headG } = stage, B = { ready: false, el: 0 }; let job = null;
  // ---------- 粒子：一群同樣的小東西，每顆有自己的位置與方向 ----------
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = V(0, 1), sc = V(0, 0), dv = V(0, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function pool(n, geo, color, basic = false) { const m = basic ? new THREE.MeshBasicMaterial({ color }) : lookMat(color), I = new THREE.InstancedMesh(geo, m, n); I.frustumCulled = false; I.raycast = () => {}; I.visible = false; root.add(I); const P = Array.from({ length: n }, () => ({ on: false })); let k = 0;
    return { I, P, take() { for (let i = 0; i < n; i++) { k = (k + 1) % n; if (!P[k].on) { P[k].on = true; P[k].t = 0; return P[k]; } } return null; }, clear() { P.forEach(p => { p.on = false; }); this.draw(); },
      draw() { P.forEach((p, i) => { if (!p.on) { I.setMatrixAt(i, ZERO); return; } if (p.dx !== undefined) Q.setFromUnitVectors(UP, dv.set(p.dx, p.dy, 0).normalize()); else Q.identity(); const s = p.s || 1; I.setMatrixAt(i, M4.compose(dv.set(u(p.x), u(p.y), u(p.z || 0)), Q, sc.set(s, s * (p.l || 1), s))); }); I.instanceMatrix.needsUpdate = true; } }; }
  let air, drop, glow;
  // 可以改形狀的一塊液體：剖面多邊形（mm）往 −z 拉伸
  function liquid(parent, z0, z1) { const m = new THREE.Mesh(new THREE.BufferGeometry(), lookMat(COL.fuel)); m.raycast = () => {}; parent.add(m); let key = ''; { const at = n => new THREE.BufferAttribute(new Float32Array(n * 3), 3); m.geometry.setAttribute('position', at(96)); m.geometry.setAttribute('normal', at(96)); m.frustumCulled = false; m.userData.noLod = true; }   // 固定大小，油面動的時候只改內容
    m.set = pts => { const k = pts.map(p => p.map(v => v.toFixed(1)).join()).join(';'); if (k === key) return; key = k; const n = pts.length, p = [], tri = (a, b, c) => p.push(...a, ...b, ...c), f = q => [u(q[0]), u(q[1]), u(z1)], b = q => [u(q[0]), u(q[1]), u(z0)]; for (let i = 1; i < n - 1; i++) tri(f(pts[0]), f(pts[i]), f(pts[i + 1])); for (let i = 0; i < n; i++) { const a = pts[i], c = pts[(i + 1) % n]; tri(f(a), b(a), b(c)); tri(f(a), b(c), f(c)); } const P = m.geometry.attributes.position; P.array.fill(0); P.array.set(p.slice(0, 288)); P.needsUpdate = true; m.geometry.setDrawRange(0, Math.min(96, p.length / 3)); m.geometry.computeVertexNormals(); m.geometry.attributes.normal.needsUpdate = true; }; return m; }
  const clipTop = (pts, f) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], da = f(a[0]) - a[1], db = f(b[0]) - b[1]; if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  const tube = (pts, r, c, parent) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(u(p[0]), u(p[1]), u(p[2] || 0)))), 60, u(r), 10), lookMat(c)); m.raycast = () => {}; m.castShadow = true; parent.add(m); const l = new THREE.Mesh(m.geometry, stage.kit.outlineMat); l.userData.outline = true; l.raycast = () => {}; m.add(l); return m; };
  const wrap = (name, build, parent) => { const g = new THREE.Group(); g.userData.mats = []; build(g); g.traverse(o => { if (o.isMesh && o.material && !o.userData.outline) { o.userData.part = name; if (o.material.userData.base === undefined) o.material.userData.base = o.material.opacity; if (!g.userData.mats.includes(o.material)) g.userData.mats.push(o.material); } }); stage.reg(name, g, parent, [0, 0, 0]); return g; };
  const Y3 = 200, Y4 = 205;                                                                                 // 3.3、3.4 的模型擺在舞台的高度（mm）

  B.load = () => job || (job = loadSet('../data/engine-fuel-cad.js?v=1470').then(cad => {
    for (const k of cad.keys) { BUILD[k] = () => cad.spec(k); if (!/^sx/.test(k)) { stage.reg(k, stage.pk.make(k), root, [0, 0, 0]); stage.state[k].home.set(0, u(k[0] === 'c' ? Y3 : Y4), 0); } else if (k !== 'sxInj') stage.reg(k, stage.pk.make(k), headG, [0, 0, 0]); }
    const S = stage.state; S.cbFloat.home.set(u(-19), u(Y3 + 16), 0); S.cbNeedle.home.set(u(-52), u(Y3 + 39), 0); S.cbThr.home.set(u(40), u(Y3 - 36), 0); S.cbChoke.home.set(u(40), u(Y3 + 48), 0);
    wrap('cbFuel', g => { g.bowl = liquid(g, -26.6, -0.5); g.well = liquid(g, -4.4, -0.3); }, root); S.cbFuel.home.set(0, u(Y3), 0);
    // 噴油嘴裡的彈簧
    wrap('ijSpr', g => { const P = []; for (let i = 0; i <= 150; i++) { const a = i / 150 * 7 * TAU; P.push(V(u(3.5 * Math.cos(a)), i / 150, u(3.5 * Math.sin(a)))); } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 220, 1, 6), lookMat(COL.spring)); const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal; for (let i = 0; i < pos.count; i++) { const s = 1 - u(0.62); pos.setXYZ(i, pos.getX(i) - nor.getX(i) * s, pos.getY(i) - nor.getY(i) * s + nor.getY(i) * (u(0.62) / u(34) - u(0.62)), pos.getZ(i) - nor.getZ(i) * s); } m.raycast = () => {}; g.add(m); g.m = m; }, root);
    // 3.5：噴油嘴、油軌、電線、電路板
    for (const n of ['sxInj', 'sxInjD']) { stage.reg(n, stage.pk.make('sxInj'), headG, [0, 0, 0]); }
    const T = 38 * Math.PI / 180; S.sxInj.home.set(u(-84 - Math.sin(T) * 9), u(47.5 + Math.cos(T) * 9), 0); stage.parts.sxInj.rotation.z = T; const D = 72.5 * Math.PI / 180; S.sxInjD.home.set(u(-35), u(5), u(4)); stage.parts.sxInjD.rotation.z = D; B.tip = { port: [-84 + 0.2, 47.5 + 6, 0], di: [-34, 4.6, 4] };
    const at = (p, a, d) => [p[0] - Math.sin(a) * d, p[1] + Math.cos(a) * d], e1 = at([-89.5, 54.6], T, 56), e2 = at([-35, 5], D, 56);
    const rail = (n, p, a) => wrap(n, g => { const q = at(p, a, 6), m = new THREE.Mesh(new THREE.CapsuleGeometry(u(8.5), u(64), 6, 24).rotateX(Math.PI / 2).translate(u(q[0]), u(q[1]), u(-14)), lookMat(COL.steel)); g.add(m); const l = new THREE.Mesh(m.geometry, stage.kit.outlineMat); l.userData.outline = true; l.raycast = () => {}; m.add(l); }, headG); rail('sxRail', e1, T); rail('sxRailD', e2, D);
    B.wires = { maf: [[-263, 90, 0], [-262, 118, 2], [-240, 140, 4], [-206, 140, 0]], o2: [[150, 102, 0], [148, 150, -30], [90, 182, -46], [-30, 190, -46], [-88, 172, -30], [-101, 150, -6]], port: [[-122, 121, -4], [-112, 112, 4], [-108, 100, 4], [-109, 92, 2]], di: [[-122, 121, -4], [-112, 104, 16], [-104, 60, 26], [-84, 38, 16], [-70, 27, 8]] };
    wrap('sxWire', g => { tube(B.wires.maf, 1.5, '#7a5ccf', g); tube(B.wires.o2, 1.5, '#2f9e44', g); }, headG); wrap('sxWireP', g => { tube(B.wires.port, 1.7, '#e8590c', g); }, headG); wrap('sxWireD', g => { tube(B.wires.di, 1.7, '#e8590c', g); }, headG);
    B.pipeK = [[-210, 141, 12], [-206, 152, 12], [-180, 158, 10], [-150, 138, 6], [-136, 122, 2], [-125.5, 101, 0]]; wrap('sxLine', g => { tube(B.pipeK, 2.4, COL.steel, g); }, headG);
    wrap('sxPcb', g => { const b = pcb({ w: 0.41, h: 0.22, t: 0.012, holes: [[-0.185, 0.09], [0.185, 0.09], [-0.185, -0.09], [0.185, -0.09]], parts: [['qfn', -0.05, 0.01], ['soic', 0.09, 0.045, 8], ['soic', 0.09, -0.05, 8], ['c', -0.14, 0.06], ['c', -0.14, 0.03], ['r', -0.14, -0.03], ['r', -0.14, -0.06]], pads: [[-0.05, -0.095], [-0.025, -0.095], [0, -0.095], [0.025, -0.095], [0.05, -0.095]], traces: [[[-0.05, -0.095], [-0.05, -0.03]], [[0, -0.095], [0, -0.06], [0.05, -0.05]], [[-0.02, 0.02], [0.05, 0.045]]] }); const q = addPcb(g, b, (geo, col) => { const m = new THREE.Mesh(geo, typeof col === 'string' ? lookMat(col) : col); m.raycast = () => {}; return m; }); q.position.set(u(-150), u(150), u(-8)); q.scale.setScalar(10); }, headG);
    S.sxThr.home.set(u(-205), u(47.5), 0); S.sxLev.home.set(u(-206), 0, 0); S.sxPlg.home.set(u(-222), 0, 0);
    air = pool(110, new THREE.CapsuleGeometry(u(0.85), u(7), 3, 8), '#4dabf7', true); drop = pool(260, new THREE.SphereGeometry(u(1.45), 10, 8), '#f0a020', true); glow = pool(24, new THREE.SphereGeometry(u(3), 12, 8), '#ffb020', true); B.coilM = stage.parts.ijCoil.userData.mats; B.ready = true; return cad;
  }).catch(e => { job = null; throw e; }));
  B.show = (a, d) => { if (!B.ready) return; air.I.visible = a; drop.I.visible = d; glow.I.visible = false; air.clear(); drop.clear(); glow.clear(); }; B.hide = () => { if (B.ready) { air.I.visible = drop.I.visible = glow.I.visible = false; } };

  // ==================== 化油器 ====================
  const C = B.C = { push: 0, thr: 0.3, rpm: 2500, mode: 'ok', choke: false, t: 0, mf: 0, hist: [], tilt: 0, thrNow: 0.3, spawn: 0, idl: 0, vis: 1 };
  const rBore = y => y > 40 || y < -25 ? 19.5 : y > 9 ? lerp(14, 19.2, ((y - 9) / 31) ** 1.3) : lerp(14, 19.3, ((9 - y) / 34) ** 1.3);
  C.reset = () => { C.hist = []; C.t = 0; C.mf = 0; C.tilt = 0; C.thrNow = C.thr; };
  C.tick = (dt, run) => {
    if (!B.ready) return; const d = run ? dt : 0; C.t += d; const ph = C.t % 4;
    const want = C.mode === 'stab' ? (ph < 2 ? 0.12 : 0.95) : C.thr; C.thrNow += clamp(want - C.thrNow, -d * 6, d * 6); const f = airFlow(C.thrNow, C.rpm), gx = C.mode === 'turn' ? 0.8 * Math.sin(C.t / 4 * TAU) : 0; C.tilt = lerp(C.tilt, gx, 1 - Math.exp(-8 * d));
    const cold = C.mode === 'cold', ck = cold && C.choke, F = carbFuel(f, C.thrNow, C.tilt * 0.0324 - C.push), evap = cold ? 0.55 : 1, boost = ck ? 1.85 : 1, flood = C.push / 0.009 * f.m / 14.7 * 0.7, tgt = (F.main + F.idle) * boost + flood; if (!C.mf) C.mf = tgt; C.mf += (tgt - C.mf) * (1 - Math.exp(-d / 0.32));   // 汽油比空氣重，跟得慢（時間常數 0.32 秒，估計值）
    C.f = f; C.F = F; C.afr = clamp(f.m / Math.max(1e-7, C.mf * evap), 5, 40); if (d) { C.hist.push([C.t, C.afr]); while (C.hist.length > 2 && C.hist[0][0] < C.t - 8) C.hist.shift(); }
    // 姿勢：油面、浮筒、針閥、節氣門、阻風門
    const P = stage.parts, lv = 3 - Math.min(1.6, C.mf * 260) + C.push * 800, slope = C.tilt * 0.9, top = x => lv - slope * (x + 40), bowl = [[-63.6, -33.6], [-16.4, -33.6], [-16.4, 21.8], [-63.6, 21.8]]; P.cbFuel.bowl.set(clipTop(bowl, top));
    const wl = clamp(top(-4) - Math.min(9, f.dp / RF / 9.81 * 1000 * 0.02), -34, 26); P.cbFuel.well.set([[-8.4, -36], [-7.4, -36], [-7.4, wl], [-8.4, wl]]);
    const fl = clamp((top(-41) - 3) / 24 - C.push * 45, -0.5, 0.2); P.cbFloat.rotation.z = -fl; stage.state.cbNeedle.home.y = u(Y3 + 39 + clamp(fl * 30, -4, 0)); P.cbThr.rotation.z = -(6 + 78 * C.thrNow) * Math.PI / 180; P.cbChoke.rotation.z = lerp(P.cbChoke.rotation.z, ck ? -0.12 : -Math.PI / 2 + 0.03, 1 - Math.exp(-8 * dt));
    if (!d) return; const mani = C.mode === 'four', yEnd = mani ? -150 : -66, vis = 26 * Math.sqrt(f.v) + 14;                       // 畫面速度（mm/s）：開根號壓縮，低速看得到動
    C.air = (C.air || 0) + d * clamp(8 + f.v * 0.75, 8, 70); while (C.air > 1) { C.air--; const p = air.take(); if (p) Object.assign(p, { x: 0, y: 74, s0: RND() * 1.76 - 0.88, z: -2 - RND() * 7, l: 1, dx: 0, dy: -1, w: 0, cyl: Math.floor(RND() * 4) }); }
    const open = Math.sin((6 + 78 * C.thrNow) * Math.PI / 180), MX = [-85, -1.5, 81.5, 165];
    const flowTo = (p, sp) => { if (p.y > -84 || !mani) { const r = rBore(p.y), a = (19.5 / r) ** 2, v = sp * a, near = Math.exp(-(((p.y + 36) / 10) ** 2)) * (1 - open); const s = lerp(p.s0, Math.sign(p.s0 || 1) * 0.94, near), x = 40 + s * (r - 1.6); p.dx = x - p.x; p.x = x; p.y -= v * d; p.dy = -Math.max(0.5, v * d); if (Math.abs(p.dx) > 3) p.dx = 0; p.l = clamp(a * 0.8, 0.7, 2.6); if (p.y < -84) p.y = -84 - RND() * 14; } else { const X1 = MX[p.cyl]; if (!p.down) { const s = Math.sign(X1 - p.x) || 1; p.x += s * sp * 1.1 * d; p.dx = s; p.dy = 0; p.l = 1; if ((X1 - p.x) * s < 7 * (p.s0 || 0.1)) p.down = true; } else { p.y -= sp * 1.1 * d; p.dx = 0; p.dy = -1; } } };
    for (const p of air.P) { if (!p.on) continue; if (!p.t) p.down = false; p.t += d; flowTo(p, vis); if (p.y < yEnd) p.on = false; }
    // 油滴：噴嘴（主油路）與節氣門下方的小孔（怠速油路）
    C.spawn += d * clamp((F.main * boost + flood) * 1.5e4, 0, 90); while (C.spawn > 1) { C.spawn--; const p = drop.take(); if (p) Object.assign(p, { k: 'tube', x: -2, y: 8 + RND() * 2 - 1, z: -0.4, s: 0.62 + RND() * 0.5, s0: (RND() + RND() - 1) * 0.62, down: false, dx: undefined, wall: cold && RND() < (ck ? 0.4 : 0.55), cyl: pickCyl() }); }
    C.idl += d * clamp(F.idle * boost * 1.5e4, 0, 24); while (C.idl > 1) { C.idl--; const p = drop.take(); if (p) Object.assign(p, { k: 'idle', x: 12, y: 15, z: -7.6, s: 0.55 + RND() * 0.3, s0: -0.9, down: false, dx: undefined, wall: cold && RND() < 0.4, cyl: pickCyl() }); }
    for (const p of drop.P) { if (!p.on) continue; p.t += d; if (p.k === 'tube') { p.x += d * clamp(vis * 0.7, 20, 90); if (p.x > 38) { p.k = 'air'; p.z = -0.5 - RND() * 5; p.y = 2; p.s0 = (p.x - 40) / 14 + p.s0; } } else if (p.k === 'idle') { p.y -= d * 46; if (p.y < -46) { p.y = -46.5; p.x += d * 60; if (p.x > 22) { p.k = 'air'; p.s0 = -0.85; } } }
      else { if (p.wall && p.y < (p.s0 < 0 ? -4 : -10) && p.y > -84) { p.s0 += (Math.sign(p.s0 || 1) * 0.97 - p.s0) * (1 - Math.exp(-6 * d)); flowTo(p, vis * (Math.abs(p.s0) > 0.9 ? 0.07 : 0.6)); } else flowTo(p, vis * 0.85); if (p.y < yEnd) p.on = false; } p.dx = undefined; }
    air.draw(); drop.draw(); air.I.position.y = drop.I.position.y = u(Y3);
  };
  const pickCyl = () => { const r = RND(); return r < 0.2 ? 0 : r < 0.5 ? 1 : r < 0.8 ? 2 : 3; };
  C.four = () => [1.13, 0.94, 0.94, 1.13].map(k => C.afr * k);                                              // 離得遠的兩缸分到的油少（估計值）

  // ==================== 噴油嘴 ====================
  const I = B.I = { ms: 3, load: 0.4, t: 0, lift: 0, acc: 0 }, SLOW = 20, CYC = 60;                          // 2,000 rpm：每 60 ms 噴一次；畫面放慢 20 倍
  I.mg = () => injMg(I.ms); I.afr = () => airMg(I.load) / Math.max(1e-6, I.mg());
  I.tick = (dt, run) => { if (!B.ready) return; let d = run ? dt : 0; if (I.man != null) { I.man += dt * 1000 / 400; I.t = 30; } else I.t = (I.t + d * 1000 / SLOW) % CYC; const pow = I.man != null || I.t < I.ms, op = I.man != null ? 1 : clamp((I.t - INJ.dead + 0.3) / 0.6, 0, 1) * clamp((I.ms + 0.3 - I.t) / 0.6, 0, 1); I.lift = I.man != null || I.ms > INJ.dead ? op : 0; I.pow = pow;
    stage.state.ijNeedle.home.y = u(Y4 + 3.6 * I.lift); const sp = stage.parts.ijSpr, y0 = 25 + 3.6 * I.lift; sp.m.scale.y = u(62 - y0); stage.state.ijSpr.home.y = u(Y4 + y0); for (const m of B.coilM) if (m.emissive) { m.emissive.set('#ff7a1a'); m.emissiveIntensity = pow ? 0.75 : 0; }
    if (I.man != null && !d) { d = dt; } if (!d) return; I.acc += d * 1000 / (I.man != null ? 60 : SLOW) * INJ.q * 5 * (I.lift > 0.5 ? 1 : 0); while (I.acc > 1) { I.acc--; const p = drop.take(); if (p) { const h = [-1, 0, 1][Math.floor(RND() * 3)], a = h * 0.24 + (RND() - 0.5) * 0.13; Object.assign(p, { x: 2.6 * h, y: -62, z: -1 - RND() * 3, vx: Math.sin(a) * 190, vy: -Math.cos(a) * 190, s: 0.6 + RND() * 0.55 }); } }
    for (const p of drop.P) { if (!p.on) continue; p.t += d; const k = Math.exp(-2.6 * d); p.vx = lerp(70 + 90 * I.load, p.vx, k); p.vy *= Math.exp(-3.4 * d); p.x += p.vx * d; p.y += p.vy * d; if (p.y < -149) { p.y = -149; p.vy = 0; } if (p.x > 124) p.on = false; }
    I.air = (I.air || 0) + d * (8 + 26 * I.load); while (I.air > 1) { I.air--; const p = air.take(); if (p) Object.assign(p, { x: -128, y: -112 + (RND() * 2 - 1) * 35, z: -3 - RND() * 14, dx: 1, dy: 0, l: 1.2 }); } for (const p of air.P) { if (!p.on) continue; p.t += d; p.x += (70 + 110 * I.load) * d; if (p.x > 126) p.on = false; }
    air.draw(); drop.draw(); air.I.position.y = drop.I.position.y = u(Y4); };

  // ==================== 三種噴射 ====================
  // 空氣流量計量少了 8%（髒了，假設值）；氧感知器只分得出濃或稀，電腦一點一點加減，廢氣走到感知器要 0.25 秒（估計值）
  const E = B.E = { man: 1, type: 'port', load: 0.4, now: 0.4, o2: true, trim: 1, t: 0, hist: [], q: [], film: 0.4, acc: 0, ga: 0 };
  E.reset = () => { E.man = 1; E.hist = []; E.q = []; E.t = 0; E.trim = 1; E.now = E.film = E.load; };
  E.ms = () => INJ.dead + airMg(E.now) / 14.7 * 0.92 * E.trim / (INJ.q * (E.type === 'di' ? 2.4 : 1));
  E.tick = (dt, run, c) => { if (!B.ready) return; const d = run ? dt : 0, k = E.type, mech = k === 'mech'; E.t += d; E.now += (E.load - E.now) * (1 - Math.exp(-d / 0.12));
    if (d) { E.film += (E.now - E.film) * (1 - Math.exp(-d / (k === 'di' ? 0.03 : k === 'port' ? 0.16 : 0.3))); const ideal = E.film / E.now, err = mech ? (0.95 + 0.05 * E.now) * 0.93 * E.man : 0.92 * E.trim; E.afr = clamp(14.7 / (ideal * err), 8, 24); E.q.push([E.t, E.afr]); let seen = null; while (E.q.length && E.q[0][0] < E.t - 0.25) seen = E.q.shift()[1]; if (seen != null) E.seen = seen; if (!mech && E.o2 && E.seen) E.trim = clamp(E.trim + (E.seen > 14.7 ? 1 : -1) * 0.075 * d, 0.8, 1.25); if (!E.o2) E.trim = E.man; E.hist.push([E.t, E.afr]); while (E.hist.length > 2 && E.hist[0][0] < E.t - 10) E.hist.shift(); }
    const P = stage.parts, S = stage.state; S.sxThr.home.x = u(mech ? -150 : -205); P.sxThr.rotation.z = -Math.PI / 2 + (8 + 78 * E.now) * Math.PI / 180;
    if (mech) { const a = -0.1 + 0.5 * E.now; P.sxLev.rotation.z = -a; S.sxPlg.home.y = u(5 + 16 * Math.sin(a)); }
    const on = mech ? true : k === 'port' ? c > 560 && c < 560 + 130 * (0.35 + E.now) : c > 60 && c < 60 + 60 * (0.3 + E.now); E.on = on;
    if (d) { const tip = k === 'di' ? B.tip.di : B.tip.port, ang = k === 'di' ? -0.32 : -0.92, rate = mech ? 10 + 22 * E.now : 85; if (on) E.acc += d * rate; while (E.acc > 1) { E.acc--; const p = drop.take(); if (p) { const a = ang + (RND() - 0.5) * (k === 'di' ? 0.8 : 0.4), v = k === 'di' ? 120 : 95; Object.assign(p, { x: tip[0], y: tip[1], z: tip[2] - RND() * 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: k === 'di' ? 0.55 : 0.75, life: k === 'di' ? 0.4 + RND() * 0.2 : 2.4 }); } }
      const open = c < 230; for (const p of drop.P) { if (!p.on) continue; p.t += d; p.x += p.vx * d; p.y += p.vy * d; if (k !== 'di') { const top = p.x < -50 ? 57 : lerp(57, 38, clamp((p.x + 50) / 25, 0, 1)), bot = p.x < -45 ? 36.5 : lerp(36, 9, clamp((p.x + 45) / 12, 0, 1)); if (p.y < bot) { p.y = bot; p.vy = 0; p.vx *= 0.9; } if (p.y > top) p.y = top; if (p.x > -24) { p.x = -24; p.vx = 0; p.vy = -60; if (p.y < 10) { p.y = 10; if (open) p.on = false; } } if (p.vx < 25 && p.x < -30) p.vx = 25; } if (p.t > p.life) p.on = false; }
      E.ga += d * (6 + 26 * E.now); const x0 = mech ? -268 : -318; while (E.ga > 1) { E.ga--; const p = air.take(); if (p) Object.assign(p, mech ? { x: x0 + (RND() * 2 - 1) * 13, y: -52, z: -2 - RND() * 9, dx: 0, dy: 1, l: 0.9, s0: RND() * 2 - 1 } : { x: x0, y: 47.5, z: -2 - RND() * 8, dx: 1, dy: 0, l: 0.9, s0: RND() * 1.7 - 0.85 }); }
      const v = 45 + 75 * E.now; for (const p of air.P) { if (!p.on) continue; if (mech && p.dy === 1 && p.dx === 0) { const e = clamp((p.y + 16) / 54, 0, 1), r = lerp(17, 31, e); if (p.y > -20) { const plate = Math.exp(-(((p.y - 62 * Math.sin(-0.1 + 0.5 * E.now)) / 9) ** 2)), s = lerp(p.s0 * 0.75, Math.sign(p.s0) * 0.95, plate); p.x = -268 + s * r; } p.y += v * d; if (p.y > 47.5 + p.s0 * 13) { p.dx = 1; p.dy = 0; } } else { p.x += v * d * (p.x > -120 ? 1.4 : 1); const r = p.x > -120 ? lerp(17, 12.5, clamp((p.x + 120) / 50, 0, 1)) : 17; p.y = 47.5 + p.s0 * (r - 2); if (p.x > -66) p.on = false; } }
      // 訊號：沿著電線跑的亮點（機械式沒有）
      glow.I.visible = !mech; if (!mech) { E.gl = (E.gl || 0) + d; if (E.gl > 0.45) { E.gl = 0; for (const w of ['maf', ...(E.o2 ? ['o2'] : [])]) { const p = glow.take(); if (p) Object.assign(p, { w, s: 0.9, v: w === 'o2' ? 0.9 : 1.6 }); } } if (on && !E.was) { const p = glow.take(); if (p) Object.assign(p, { w: k, s: 1.15, v: 3 }); } E.was = on; for (const p of glow.P) { if (!p.on) continue; p.t += d * p.v; const L = B.wires[p.w]; if (p.t >= 1 || !L) { p.on = false; continue; } const f = p.t * (L.length - 1), i = Math.floor(f), q = f - i; p.x = lerp(L[i][0], L[i + 1][0], q); p.y = lerp(L[i][1], L[i + 1][1], q); p.z = lerp(L[i][2], L[i + 1][2], q); } }
      air.draw(); drop.draw(); glow.draw(); }
    const y = stage.headG.position.y; air.I.position.y = drop.I.position.y = glow.I.position.y = y; };
  B.clear = () => { if (B.ready) { air.clear(); drop.clear(); glow.clear(); } };
  B.Y3 = Y3; B.Y4 = Y4; return B;
}
