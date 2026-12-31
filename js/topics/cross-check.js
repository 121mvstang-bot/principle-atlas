// 原理圖鑑｜Corolla Cross 7.1 行車前檢查（五油三水）：機油尺、雨刷水箱、檢查點的圈，和「少了會怎樣」的三個剖開示意
// 機油尺照實際順序：拔出（油痕被抹花，不準）→ 擦乾 → 插到底 → 再拔（油痕＝油面）。兩刻度之間 1.5 L 是估計值
import * as THREE from 'three';
import { tank } from './cross-kit.js?v=1480';
import { merge, at, alongY, turned, tubeAlong, block, tube, rod, spring } from './part-geo.js?v=1480';

export const ITEMS = [   // k：1 自己查、2 保養廠查、0 這台沒有
  { g: 0, t: '機油', k: 1, a: ['eng.dip'], d: '引擎旁邊有一支帶黃色拉環的油尺，拔出來就看得到油痕。換油連濾芯約 4.2 公升。' },
  { g: 0, t: '變速箱油', k: 2, a: ['tr.fill'], d: '變速驅動裡約 3.6 公升，沒有油尺（推測），保養的時候請技師檢查。' },
  { g: 0, t: '煞車油', k: 1, a: ['brake.res'], d: '駕駛這一側靠近擋風玻璃的半透明小壺，液面要在兩條刻線中間。' },
  { g: 0, t: '方向機油', k: 0, a: ['steer.motor'], d: '這台沒有。以前靠油壓幫忙轉方向，現在換成轉向柱上的這顆馬達（位置是推測）。', shot: { c: [5.6, 7.6, 2.2], w: 17, h: 11, dir: [-0.8, 0.8, 0.9] } },
  { g: 0, t: '汽油', k: 1, a: ['fuel.cap'], d: '看儀表就知道。油箱 36 公升，加油口在車尾側邊（左右邊是推測）。', shell: ['solid', { flap: 1 }], shot: { c: [25.2, 7.4, 8], w: 13, h: 8.4, dir: [0.42, 0.28, 1] } },
  { g: 1, t: '水箱水', k: 1, a: ['cool.engTank', 'cool.invTank'], d: '有兩個副桶，一個給引擎，一個給變頻器。冷車的時候看液面，兩桶都要看。' },
  { g: 1, t: '電瓶水', k: 0, a: ['lv.batt'], d: '現在的電瓶多半是免加水的，不用補。順便看接頭有沒有鬆、有沒有長白色粉末。' },
  { g: 1, t: '雨刷水', k: 1, a: ['washer.cap'], d: '蓋子上畫著擋風玻璃和水柱。日規的容量是 4.8 公升，少了自己加就好。' },
];
const A = new THREE.Vector3(-3.95, 8.0, -1.35), Bt = new THREE.Vector3(-2.35, 2.2, -1.35), DIR = A.clone().sub(Bt).normalize(), LEN = A.distanceTo(Bt), OUT = LEN + 0.55;
const MK = { low: 0.32, full: 0.56 };   // 刻度離尺尖的距離（單位）：相距 24 mm
export const OIL = { full: 4.2, low: 2.7 }, film = L => Math.max(0, MK.low + (L - OIL.low) / (OIL.full - OIL.low) * (MK.full - MK.low));

export function createCrossCheck(kit) {
  const M = kit.M, dip = kit.group('chk.dip'), wash = kit.group('chk.washer'), mark = kit.group('chk.mark'), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), DIR);
  // ---------- 機油尺：導管、扁鋼尺、刻度、拉環、油膜、抹布 ----------
  const guide = new THREE.Group(); guide.position.copy(Bt); guide.quaternion.copy(q); dip.add(guide);
  guide.add(M(merge(alongY(tube(0.075, 0.11, LEN * 0.42, LEN - 0.12, 0.01)), alongY(tube(0.075, 0.16, LEN - 0.2, LEN - 0.04, 0.02))), '#8b96a3'));
  const stick = new THREE.Group(); stick.position.copy(Bt); stick.quaternion.copy(q); dip.add(stick);
  const bw = 0.1, bt = 0.026; stick.add(M(at(block(bw, LEN, bt, 0.03, 0.005), 0, LEN / 2, 0), '#d8dee6'));
  stick.add(M(merge(...[MK.low, MK.full].map(y => at(alongZ_(new THREE.CylinderGeometry(0.022, 0.022, bt + 0.012, 16)), 0, y, 0)), ...Array.from({ length: 5 }, (_, i) => new THREE.BoxGeometry(bw * 0.7, 0.007, bt + 0.008).toNonIndexed().translate(0, MK.low + 0.045 + i * 0.0375, 0))), '#3b434d', { line: false }));
  kit.name(stick, '機油尺', 'Oil Dipstick', '下端有兩個記號，油痕要落在中間。'); stick.add(M(merge(at(new THREE.TorusGeometry(0.26, 0.055, 8, 22).toNonIndexed(), 0, LEN + 0.36, 0), at(alongY(rod(0.1, -0.06, 0.16, 0.02)), 0, LEN, 0)), '#f2b705'));
  const oilM = new THREE.MeshStandardMaterial({ color: '#8a4b08', roughness: 0.16, metalness: 0, transparent: true, opacity: 0.88 }), filmM = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.012, 1, bt + 0.014).translate(0, 0.5, 0), oilM), smear = [[0.02, 0.7, 0.8], [-0.022, 0.86, 0.35], [0.03, 1.02, 0.25]].map(([x, h, w]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw * w, h, bt + 0.012).translate(x, h / 2, 0), oilM); stick.add(m); return m; });
  for (const m of [filmM, ...smear]) { m.raycast = () => {}; m.userData.keep = true; } stick.add(filmM);
  const cloth = M(at(merge(block(0.34, 0.3, 0.13, 0.08, 0.05), at(block(0.2, 0.22, 0.2, 0.06, 0.05), 0.1, -0.05, 0.03)), 0, 0, 0), '#e9ecef'); cloth.userData.keep = true; stick.add(cloth);
  const lo = new THREE.Object3D(), fu = new THREE.Object3D(), tip = new THREE.Object3D(); lo.position.set(0.1, MK.low, 0); fu.position.set(0.1, MK.full, 0); tip.position.set(0, 0.45, 0); stick.add(lo, fu, tip);
  const D = { at: 0, to: 0, film: 'wet', phase: 'in', wipe: 0 };   // film：wet 抹花｜clean 乾淨｜read 可以讀
  function act(a) { if (a === 'pull') { if (D.phase === 'in') { D.to = 1; D.phase = 'out'; if (D.film === 'clean') D.film = 'read'; } } else if (a === 'wipe') { if (D.phase === 'out') { D.wipe = 1; } } else if (a === 'push') { if (D.phase === 'out') { D.to = 0; D.phase = 'in'; if (D.film !== 'clean') D.film = 'wet'; } } else { D.to = D.at = 0; D.phase = 'in'; D.film = 'wet'; D.wipe = 0; } }

  // ---------- 雨刷水箱 ----------
  const W = tank(kit, { c: [-6.2, 4.4, -6.5], w: 1.3, h: 2.9, d: 1.3, color: '#4aa8e8', cap: '#1c6fb8', capR: 0.34, neck: 0.55, lo: 0.15, hi: 0.9 }); wash.add(W.g);

  // ---------- 檢查點的圈 ----------
  const mR = new THREE.MeshBasicMaterial({ color: '#e8590c', transparent: true, depthTest: false }), rings = [0, 1].map(() => { const g = new THREE.Group(), r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 10, 48), mR), r2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 48), mR); r.renderOrder = r2.renderOrder = 9; r.raycast = r2.raycast = () => {}; g.add(r, r2); g.userData = { r2 }; mark.add(g); return g; });
  let item = null; const pick = i => { item = i == null ? null : ITEMS[i]; if (item) mR.color.set(item.k === 1 ? '#e8590c' : item.k === 2 ? '#1971c2' : '#868e96'); };

  // ---------- 少了會怎樣：剖開示意（只在第 3 小步出現） ----------
  const demo = { oil: new THREE.Group(), water: new THREE.Group(), brake: new THREE.Group() }; for (const g of Object.values(demo)) mark.add(g);
  const bub = (parent, n, r, c = '#ffffff') => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, transparent: true, opacity: 0.85 }), n); m.raycast = () => {}; m.frustumCulled = false; parent.add(m); return m; }, O = new THREE.Object3D(), put = (m, i, p, s) => { O.position.copy(p); O.scale.setScalar(Math.max(1e-4, s)); O.updateMatrix(); m.setMatrixAt(i, O.matrix); };
  const gauge = (p, r, ry) => { const g = new THREE.Group(); g.position.set(...p); g.rotation.y = ry; g.add(M(merge(alongZ_(new THREE.CylinderGeometry(r, r, 0.22, 30)), at(alongZ_(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.12, 30)), 0, 0, -0.05)), '#e9ecef')); const tk = Array.from({ length: 9 }, (_, i) => new THREE.BoxGeometry(0.03, r * 0.16, 0.02).toNonIndexed().translate(0, r * 0.8, 0.125).rotateZ(2.2 - i / 8 * 4.4)); g.add(M(merge(...tk), '#3b434d', { line: false }));
    const nd = M(merge(new THREE.BoxGeometry(0.05, r * 0.78, 0.03).toNonIndexed().translate(0, r * 0.34, 0.15), alongZ_(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 16)).translate(0, 0, 0.14)), '#e03131', { line: false }); g.add(nd); let v = 0; return { g, set(k, dt) { v += (Math.max(0, Math.min(1, k)) - v) * (1 - Math.exp(-dt * 5)); nd.rotation.z = 2.2 - v * 4.4; } }; };
  // 機油：油底殼剖開、濾網、吸油管、機油泵、壓力表
  const S0 = { x: -2.0, y: 1.9, z: -2.7, w: 2.3, h: 1.35, d: 3.5 }, pan = kit.level(block(S0.w - 0.16, S0.h - 0.1, S0.d - 0.16, 0.2, 0.05).translate(S0.x, S0.y + S0.h / 2, S0.z), '#c47a12', S0.y + 0.06, S0.y + 1.0);
  demo.oil.add(pan.mesh, M(merge(at(block(S0.w, 0.1, S0.d, 0.24, 0.03), S0.x, S0.y, S0.z), at(block(0.1, S0.h, S0.d, 0.04, 0.02), S0.x + S0.w / 2, S0.y + S0.h / 2, S0.z), at(block(S0.w, S0.h, 0.1, 0.04, 0.02), S0.x, S0.y + S0.h / 2, S0.z + S0.d / 2), at(block(S0.w, S0.h, 0.1, 0.04, 0.02), S0.x, S0.y + S0.h / 2, S0.z - S0.d / 2)), '#8b96a3'));
  const PK = S0.y + 0.42, pts = [[-2.0, PK + 0.1, -2.5], [-2.0, 2.9, -2.6], [-2.0, 3.5, -3.6], [-2.0, 3.77, -4.35]];
  demo.oil.add(M(at(alongY(turned([[0, 0], [0.42, 0], [0.42, 0.05], [0.16, 0.22], [0.11, 0.3], [0, 0.3]], 0.01, { n: 36 })), -2.0, PK, -2.5), '#c9d1da'), M(tubeAlong(pts, 0.12, 30, 10), '#c9d1da', { op: 0.32 }), M(at(merge(alongZ_(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 40)), alongZ_(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 20))), -2.03, 3.77, -4.5), '#3f63c9'));
  const g1 = gauge([-3.4, 4.7, -5.9], 0.55, -Math.PI / 2 + 0.1); demo.oil.add(g1.g, M(tubeAlong([[-2.3, 3.8, -4.8], [-2.9, 4.2, -5.3], [-3.3, 4.6, -5.8]], 0.05, 20, 8), '#c9d1da')); const oc = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), oF = kit.flow(pts, { r: 0.075, gap: 0.32, color: '#8a4b08', parent: demo.oil }), oB = bub(demo.oil, 16, 0.06);
  // 水：水箱、副桶、引擎水套的一圈，加溫度計
  const loop = [[-7.1, 6.4, -1.6], [-5.2, 7.0, -2.2], [-3.1, 6.9, -2.7], [-2.0, 6.3, -2.7], [-2.0, 4.6, -2.7], [-3.2, 4.0, -3.4], [-5.4, 3.0, -2.4], [-7.1, 3.1, -1.6], [-7.1, 6.4, -1.6]], wF = kit.flow(loop, { r: 0.16, gap: 0.7, parent: demo.water }), wC = new THREE.Color();
  demo.water.add(M(tubeAlong(loop, 0.24, 90, 10), '#8fb6c4', { op: 0.2 }));
  const th = new THREE.Group(); th.position.set(1.0, 4.4, -2.7); demo.water.add(th); th.add(M(merge(alongY(tube(0.19, 0.24, 0, 2.9, 0.02)), new THREE.SphereGeometry(0.4, 18, 12).toNonIndexed().translate(0, -0.2, 0)), '#e9ecef', { op: 0.42 })); const merc = M(new THREE.CylinderGeometry(0.17, 0.17, 1, 20).translate(0, 0.5, 0), '#e03131', { line: false }); th.add(merc, M(new THREE.SphereGeometry(0.34, 16, 10).translate(0, -0.2, 0), '#e03131', { line: false }), M(merge(...Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.02, 0.03, i % 2 ? 0.14 : 0.24).toNonIndexed().translate(-0.25, 0.3 + i * 0.4, 0))), '#3b434d', { line: false }));
  const st = bub(demo.water, 14, 0.2, '#f1f3f5');
  // 煞車：油壺、剖開的主缸、推桿與踏板、往車輪的油管
  const Y = 7.55, Z = 4.0, X0 = 2.5, X1 = 4.7, bT = tank(kit, { c: [3.4, 8.1, Z], w: 1.5, h: 0.9, d: 0.8, color: '#e9c46a', capR: 0.24, face: [-1, 0] }); demo.brake.add(bT.g);
  const half = { n: 30, a0: Math.PI * 0.5, a1: Math.PI * 1.5 };   // 朝駕駛側外面剖開
  demo.brake.add(M(turned([[0.3, X0], [0.46, X0], [0.46, X1], [0.3, X1]], 0.01, half).translate(0, Y, Z), '#aeb9c6'), M(rod(0.46, X0 - 0.14, X0, 0.02).translate(0, Y, Z), '#aeb9c6'), M(alongY(tube(0.06, 0.12, 0, 0.3, 0.01)).translate(3.1, Y + 0.3, Z), '#dfe8ee'));
  const pis = new THREE.Group(); demo.brake.add(pis); pis.add(M(merge(rod(0.29, 0, 0.34, 0.02), rod(0.08, 0.3, 3.0, 0.01)).translate(0, Y, Z), '#8fb1f5'), M(tube(0.26, 0.3, 0.08, 0.15, 0.005).translate(0, Y, Z), '#2c323a', { line: false }));
  const flM = new THREE.MeshStandardMaterial({ color: '#e9c46a', transparent: true, opacity: 0.8, roughness: 0.3 }), fl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1, 32).rotateZ(Math.PI / 2).translate(0.5, 0, 0), flM); fl.position.set(X0, Y, Z); fl.raycast = () => {}; demo.brake.add(fl);
  const ped = new THREE.Group(); ped.position.set(7.0, 9.3, Z); demo.brake.add(ped); ped.add(M(merge(at(block(0.16, 3.6, 0.3, 0.06, 0.03), 0, -1.8, 0), at(block(0.2, 0.7, 1.0, 0.1, 0.05), 0.02, -3.7, 0), alongZ_(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 24))), '#59636f'));
  demo.brake.add(M(tubeAlong([[X0 - 0.1, Y, Z], [1.7, 7.3, 4.6], [1.4, 5.4, 5.8], [0.9, 3.8, 6.6]], 0.07, 40, 10), '#d6453d')); const bB = bub(demo.brake, 9, 0.085), g3 = gauge([1.2, 8.7, 4.4], 0.62, -0.25); demo.brake.add(g3.g);
  const v = new THREE.Vector3(), seed = Array.from({ length: 16 }, (_, i) => [((i * 0.618) % 1), ((i * 0.377) % 1), ((i * 0.733) % 1)]);
  const R = { oil: 0, press: 0, travel: 0, bar: 0 };

  function update(s) {
    const F = s.flags, dt = Math.min(0.05, Math.max(0, s.t - (update.t || 0))); update.t = s.t; const c1 = s.sec === '7.1', view = c1 && s.sub === 1 && F.look2 === 'oil', d3 = c1 && s.sub === 2 ? F.lack : null;
    // 機油尺
    if (!view && D.phase === 'out') act('reset'); D.at += (D.to - D.at) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(D.to - D.at) < 1e-3) D.at = D.to; s.dip = D.at; stick.position.copy(Bt).addScaledVector(DIR, OUT * D.at);
    if (D.wipe) { D.wipe = Math.max(0, D.wipe - dt / 1.6); if (!D.wipe) D.film = 'clean'; } cloth.visible = D.wipe > 0; cloth.position.y = 0.1 + D.wipe * 1.3; const cut = D.wipe > 0 ? cloth.position.y : 9;   // 抹布由上往下擦，擦過的地方變乾淨
    filmM.visible = view && D.film === 'read' || view && D.film === 'wet'; filmM.scale.y = Math.max(0.001, D.wipe && D.film === 'read' ? Math.min(film(F.oilL), cut) : D.film === 'read' ? film(F.oilL) : Math.min(0.5, cut)); smear.forEach((m, i) => { m.visible = view && D.film === 'wet'; m.scale.y = Math.min(1, cut / [0.7, 0.86, 1.02][i]); });
    W.set(s.lv.washer);
    // 檢查點
    const on = c1 && s.sub === 0 && item; rings.forEach((g, i) => { g.visible = !!on && i < item.a.length; if (g.visible) { g.position.copy(kit.anchor(item.a[i])); g.quaternion.copy(F.cam); const k = (s.t * 0.8) % 1; g.userData.r2.scale.setScalar(1 + k * 0.9); } });
    // 少了會怎樣
    for (const k in demo) demo[k].visible = d3 === k; const L = F.lackL; if (!d3) return;
    if (d3 === 'oil') { pan.set(L); const dry = pan.y < PK + 0.02, air = Math.max(0, Math.min(1, (PK + 0.16 - pan.y) / 0.16)); R.oil = 300 * (1 - air); oF.k = dry ? 0.5 : 1.6; oF.mesh.visible = air < 1; g1.set(R.oil / 400, dt); for (let i = 0; i < 16; i++) { const a = (seed[i][0] + s.t * 0.45) % 1; oc.getPointAt(a, v); v.x += (seed[i][1] - 0.5) * 0.08; v.z += (seed[i][2] - 0.5) * 0.08; put(oB, i, v, i / 16 < air ? 0.7 + seed[i][1] : 0); } oB.instanceMatrix.needsUpdate = true; }
    else if (d3 === 'water') { const T = R.T || 88, to = 88 + Math.max(0, 0.45 - L) / 0.45 * 42; R.T = T + (to - T) * (1 - Math.exp(-dt * 0.9)); wF.k = L > 0.45 ? 4 : 0.5 + 3.5 * L / 0.45; wF.mesh.material.color.copy(wC.set('#1c9fb3')).lerp(new THREE.Color('#e03131'), Math.max(0, Math.min(1, (R.T - 90) / 28))); merc.scale.y = Math.max(0.02, (R.T - 60) / 70 * 2.6); const k = Math.max(0, (R.T - 112) / 18); for (let i = 0; i < 14; i++) { const a = (seed[i][0] + s.t * 0.35) % 1; v.set(-6.0 + (seed[i][1] - 0.5) * 0.8, 8.6 + a * 1.9, -4.4 + (seed[i][2] - 0.5) * 0.8); put(st, i, v, k * (0.6 + a) * (1 - a)); } st.instanceMatrix.needsUpdate = true; }
    else { bT.set(L); const air = Math.max(0, Math.min(1, (0.3 - L) / 0.3)), ph = (Math.sin(s.t * 1.7 - 1.3) + 1) / 2, st0 = 0.19 + air * 0.38, x = X1 - 0.7 - ph * st0; R.travel = 40 + air * 80; R.bar = 80 * (1 - air * 0.85); pis.position.x = x; fl.scale.x = Math.max(0.02, x - X0); flM.opacity = 0.8 - 0.25 * air; g3.set(ph * R.bar / 100, dt); ped.rotation.z = Math.asin((x + 3.0 - 7.0) / 1.75); for (let i = 0; i < 9; i++) { v.set(X0 + 0.1 + seed[i][0] * Math.max(0.05, x - X0 - 0.2), Y + 0.05 + seed[i][1] * 0.14, Z + (seed[i][2] - 0.5) * 0.2); put(bB, i, v, i / 9 < air ? (0.8 + seed[i][2]) * (1 - 0.45 * ph) : 0); } bB.instanceMatrix.needsUpdate = true; }
  }
  return { parts: { 'chk.dip': dip, 'chk.washer': wash, 'chk.mark': mark }, anchors: { 'washer.cap': W.cap, 'eng.dip': A.clone().addScaledVector(DIR, 0.4).toArray(), 'chk.pick': [-2.0, PK, -2.5], 'chk.pump': [-2.03, 4.3, -4.6], 'chk.gauge': [-3.4, 5.4, -5.9], 'chk.th': [1.0, 7.5, -2.7], 'chk.rad': [-7.3, 5.2, -3.6], 'chk.eng': [-1.4, 5.6, -4.6], 'chk.mc': [3.6, 7.0, 4.0], 'chk.ped': [6.9, 5.6, 4.0], 'chk.gauge3': [1.2, 9.45, 4.4] },
    update, act, pick, dipState: D, read: R, points: { low: lo, full: fu }, tipAt: () => Bt.clone().addScaledVector(DIR, OUT + 0.45) };
}
function alongZ_(g) { return (g.index ? g.toNonIndexed() : g).rotateX(Math.PI / 2); }
