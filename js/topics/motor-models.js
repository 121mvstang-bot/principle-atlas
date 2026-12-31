// 原理圖鑑｜馬達頁的四個 3D 模型：有刷直流（教學用）、無刷外轉子 12N14P、RC 伺服、NEMA 17 步進。
// 零件幾何在 motor-geo.js，材質與描邊在 drone-kit.js；動作與說明欄在 motor-lab.js。
import * as THREE from 'three';
import { plastic, lamMat } from './drone-kit.js?v=1500';
import * as MG from './motor-geo.js?v=1500';
import * as PG from './part-geo.js?v=1500';
import * as EM from './motor-em.js?v=1500';
import { sectionMat } from './lab-look.js?v=1500';
import { pcb, addPcb } from './pcb-geo.js?v=1500';

export const C = { N: '#e5484d', S: '#3b8fd6', steel: '#c3cad3', dark: '#5b6573', copper: '#e39b4f', shaft: '#a7b0ba', yellow: '#f6c445', white: '#f4f6f8', orange: '#ff8a3d' };
export const DCC = { B: '#7048e8', I: '#ffd43b', F: '#2f9e44', wire: '#8d5b3e' };
export const RW = 0.335, LAM = 0.15 / 14;   // 剖面圖的半徑；矽鋼片每片的厚度（畫在材質上）

export function motorModels({ toon, M, outlineMat }) {
// ---------- 模型 ----------
const models = {};
// 1) 無刷外轉子 12N14P。尺寸與 EM.drawSection 的剖面完全一致（RW = 剖面圖的 R），
//    剖面步驟時在 y = 0 切開，切面上貼同一張剖面圖，所以 3D 與電磁圖是同一顆馬達。
//    角度慣例與剖面圖相同：俯視時逆時針為正，世界座標 (r cos a, y, −r sin a)。
const CUT = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10), BA = Math.PI * 1.21, HALF = new THREE.Plane(new THREE.Vector3(Math.sin(BA), 0, Math.cos(BA)), 0);   // HALF：外殼剖掉朝鏡頭的一半
const OR = MG.outrunner(RW, 0.15);
models.bldc = (() => {
  const g = new THREE.Group(), coils = [], add = (geo, c, x, y, z, o, p = g) => { const m = M(geo, c, o !== false); m.position.set(x || 0, y || 0, z || 0); p.add(m); return m; };
  const core = add(OR.core, lamMat('#aeb8c4', LAM));
  const W = EM.windTeeth(12, 7);
  for (let k = 0; k < 12; k++) { const base = EM.PH_COL[W[k].x], mat = toon(base), c = add(OR.coil, mat, 0, 0, 0, false); c.rotation.y = W[k].phi; coils.push({ mesh: c, mat, x: W[k].x, s: W[k].s, base }); }   // 線圈繞在齒頸上（剖面圖中的 ⊙ ⊗ 就是它的兩邊）
  add(OR.base, '#7d8794', 0, -0.12); for (const y of [0.05, -0.11]) { add(OR.bearing.steel, '#cfd6de', 0, y, 0, false); add(OR.bearing.cage, '#c59a35', 0, y, 0, false); }
  const leads = OR.leads.map((l, i) => [add(l.skin, plastic(EM.PH_COL[i]), 0, -0.12), add(l.tip, C.copper, 0, -0.12, 0, false)]).flat();
  // 轉子：磁鐵、外殼（剖掉一半，剖口固定朝向預設鏡頭）、軸、槳螺帽，一起轉
  const rotor = new THREE.Group(), mw = Math.PI / 7; g.add(rotor);
  const mag = [0, 1].map(s => M(PG.merge(Array.from({ length: 7 }, (_, k) => OR.magnet.clone().rotateY((k * 2 + s) * mw))), s ? EM.N_COL : EM.S_COL)); rotor.add(...mag);
  const bell = M(OR.bell, C.dark, true, { planes: [HALF, CUT] }); rotor.add(bell); const shaft = add(OR.shaft, C.shaft, 0, 0.02, 0, true, rotor); add(OR.nut, '#8d96a3', 0, 0.16, 0, false, rotor); add(OR.clip, '#5b6573', 0, -0.15, 0, false, rotor);
  // 剖面卡：EM.drawSection 畫在離屏畫布，貼在切面上
  const cv = document.createElement('canvas'); cv._css = { w: 420, h: 420, dpr: 2.4 }; cv.width = cv.height = 1008;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const S = 420 / (210 - 6) * RW, card = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
  card.rotation.x = -Math.PI / 2; card.position.y = 0.002; card.renderOrder = 4; g.add(card);
  // 描邊在剖面步驟中隱藏
  const outlines = [], under = [...leads]; g.traverse(o => { if (!o.material || o === card) return; if (o.userData.outline) outlines.push(o); else if (!o.material.clippingPlanes) { o.material.clippingPlanes = [CUT]; o.material.clipShadows = true; } });
  return { group: g, rotor, coils, parts: { core: [core], mag, bell: [bell], shaft: [shaft], coil: coils.map(c => c.mesh), wire: leads }, ang: 0, card, cv, tex, outlines, under, floor: -0.125 };
})();

// 2) 伺服（RC 舵機）：前壁剖掉，看得到馬達、兩級齒輪、電位器與控制板
models.servo = (() => {
  const g = new THREE.Group(), S = MG.servo(), add = (geo, c, x, y, z, o, p = g) => { const m = M(geo, c, o !== false); m.position.set(x || 0, y || 0, z || 0); p.add(m); return m; }, CASE = '#4a5a6e', WH = '#eceff2';
  // 平面圖的 (x, y) 對到 (x, −z)：後壁在 −z、開口朝 +z
  add(S.wall, plastic(CASE)); add(S.floor, plastic(CASE)); add(S.ears, plastic(CASE)); { const m = new THREE.Mesh(S.cut, sectionMat({ side: THREE.DoubleSide, color: '#dea698' })); g.add(m); }
  const can = add(S.can, C.steel, -0.24, -0.055, 0.02); add(S.canDark, '#39424e', -0.24, -0.055, 0.02, false); add(S.tabs, C.copper, -0.24, -0.055, 0.02, false);
  const gears = []; [[-0.24, 0.105, C.yellow], [-0.08, 0.105, WH], [-0.08, 0.142, C.yellow], [0.13, 0.142, WH]].forEach(([x, y, c], i) => { const grp = new THREE.Group(); grp.position.set(x, y, 0.02); grp.add(M(S.gears[i], plastic(c))); g.add(grp); gears.push({ grp }); });
  add(S.pin, C.shaft, -0.08, 0.09, 0.02, false);
  const pot = add(S.pot, plastic(C.orange), 0.13, -0.13, 0.02); add(S.potPins, C.copper, 0.13, -0.13, 0.02, false); add(S.potShaft, C.shaft, 0.13, 0.0, 0.02, false);
  // 控制板：直立在後壁前
  const bd = pcb({ w: 0.3, h: 0.17, t: 0.012, holes: [[-0.13, 0.065], [0.13, 0.065]], parts: [['soic', -0.05, 0.0, 8], ['soic', 0.06, 0.0, 8], ['r', -0.12, -0.05], ['r', -0.12, -0.02], ['c', 0.12, -0.05], ['c', 0.12, -0.02], ['r', 0.0, 0.06], ['r', 0.03, 0.06]], pads: [[-0.1, -0.072], [-0.075, -0.072], [-0.05, -0.072], [0.05, -0.072], [0.08, -0.072]], traces: [[[-0.1, -0.072], [-0.1, -0.03], [-0.07, 0]], [[0.05, -0.072], [0.05, -0.03]], [[-0.02, 0.0], [0.03, 0.0]]] }); const board = addPcb(g, bd, M); board.position.set(-0.03, -0.06, -0.155);
  const out = new THREE.Group(); out.position.set(0.13, 0.17, 0.02); add(S.boss, C.shaft, 0, 0.02, 0, true, out); add(S.spline, C.shaft, 0, 0.01, 0, false, out); add(S.horn, plastic(C.white), 0, 0.0, 0, true, out); add(S.hornScrew, '#8d96a3', 0, 0, 0, false, out); g.add(out);
  return { group: g, gears, out, parts: { can: [can], pot: [pot], gears: gears.map(x => x.grp), out: [out], board: [board] }, angle: 0, target: 0, motorAng: 0, floor: -0.226 };
})();
// 3) 步進（NEMA 17 混合式，200 步）：軸朝上，俯視即為剖面。角度慣例同無刷模型。
//    定子 8 極（A：0、2、4、6；B：1、3、5、7），極面各 5 齒；轉子兩片 50 齒齒盤（上 N、下 S）錯開半齒距。
models.stepper = (() => {
  const g = new THREE.Group(), P = 2 * Math.PI / 50, H = 0.26, S = MG.stepper(H, P), add = (geo, c, x, y, z, o, p = g) => { const m = M(geo, c, o !== false); m.position.set(x || 0, y || 0, z || 0); p.add(m); return m; }, LP = H / 20;
  add(S.yoke, lamMat('#98a3af', LP)); add(S.flange, '#c6ccd4'); add(S.screws, '#4d5763', 0, 0.001, 0, false);
  for (const y of [-H / 2 - 0.06]) { add(S.bearing.steel, '#cfd6de', 0, y, 0, false); add(S.bearing.cage, '#c59a35', 0, y, 0, false); }
  const poles = [];
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, ph = k % 2 ? 'B' : 'A', sign = (k % 4 < 2) ? 1 : -1;
    const fmat = lamMat(C.steel, LP), sp = add(S.pole, fmat); sp.rotation.y = a; add(S.bobbin, plastic('#eef0f2'), 0, 0, 0, false).rotation.y = a;
    const base = ph === 'A' ? EM.PH_COL[0] : EM.PH_COL[1], cmat = toon(base), coil = add(S.coil, cmat, 0, 0, 0, false); coil.rotation.y = a;
    poles.push({ k, coil, ph, sign, fmat, cmat, base, a });
  }
  add(S.plug, plastic('#eef0f2'), 0.345, -0.13, 0); add(S.pins, '#d9b24a', 0.345, -0.13, 0, false);
  const rotor = new THREE.Group(); g.add(rotor);
  const disc = (col, y, off) => { const m = add(S.disc, lamMat(col, 0.0125), 0, y, 0, true, rotor); m.rotation.y = -0.35 * P + off; return m; };
  const teeth = [disc('#ef8f92', 0.015, 0), disc('#7fb2e3', -0.115, P / 2)];
  add(S.magnet, '#4b5563', 0, 0, 0, false, rotor); add(S.shaft, C.shaft, 0, 0, 0, true, rotor); add(S.flat, C.yellow, 0, 0, 0, false, rotor);   // 黃色標記在軸的平面上，看轉了多少
  return { group: g, rotor, poles, parts: { teeth, rotor: [rotor], A: poles.filter(p => p.ph === 'A').map(p => p.coil), B: poles.filter(p => p.ph === 'B').map(p => p.coil) }, phase: 0, P, floor: -H / 2 - 0.092 };
})();
// 4) 教學用有刷直流：一對磁鐵、可換成單匝線圈或三組線圈、換向器、電刷、電池
function label(text, color = '#17202b', size = 0.09) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.font = 'bold 84px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 64, 68);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true })); sp.scale.set(size, size, 1); sp.renderOrder = 5; return sp;
}
function arrowMesh(color) {
  const g = new THREE.Group(), mat = toon(color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 16), mat), head = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.07, 24), mat);
  shaft.add(new THREE.Mesh(shaft.geometry, outlineMat)); head.add(new THREE.Mesh(head.geometry, outlineMat));
  g.add(shaft, head);
  g.userData.set = (len) => { const L = Math.max(0.001, len - 0.07); shaft.scale.y = L; shaft.position.y = L / 2; head.position.y = L + 0.035; g.visible = len > 0.02; };
  return g;
}
const UP = new THREE.Vector3(0, 1, 0);
function aim(arrow, from, dir, len) { arrow.position.copy(from); arrow.quaternion.setFromUnitVectors(UP, dir.clone().normalize()); arrow.userData.set(len); }
const tubeX = (r, len) => { const g = new THREE.CylinderGeometry(r, r, len, 12); g.rotateZ(Math.PI / 2); return g; };
models.dc = (() => {
  const g = new THREE.Group(), RC = 0.2, LZ = 0.56, ZC = 0.4;
  // 磁鐵、磁軛底座（螺栓鎖磁鐵座）、兩端的軸承架
  const slab = (w, h, d, b = 0.012) => PG.slab(PG.rect(w, h, 0.02), -d / 2, d / 2, { b, seg: 2 });
  const magN = M(slab(0.12, 0.6, 0.66), C.N); magN.position.set(-0.42, 0.005, 0); g.add(magN);
  const magS = M(slab(0.12, 0.6, 0.66), C.S); magS.position.set(0.42, 0.005, 0); g.add(magS);
  { const sh = PG.poly([[-0.48, -0.33], [0.48, -0.33], [0.48, 0.33], [0.075, 0.33], [0.075, 0.6], [-0.075, 0.6], [-0.075, 0.33], [-0.48, 0.33]], 0.03), win = [-1, 1].map(s => PG.rect(0.2, 0.34, 0.04, s * 0.2, 0)); g.add(M(MG.up(sh, -0.345, -0.297, { b: 0.006, seg: 2, holes: win }).rotateY(Math.PI), '#97a1ac'));
    const cl = []; for (const x of [-1, 1]) { cl.push(PG.slab(PG.poly([[x * 0.355, -0.297], [x * 0.355, -0.262], [x * 0.31, -0.297]], 0.004), -0.26, 0.26, { b: 0.003 })); } g.add(M(PG.merge(cl), '#97a1ac'));
    const B = MG.small(s => PG.alongY(PG.bolt(0.034 * s))); g.add(M(PG.merge([-1, 1].flatMap(x => [-0.29, 0.29].map(z => B.clone().translate(x * 0.32, -0.297, z)))), '#6b7683', false));
    for (const z of [-0.5, 0.55]) { const s0 = PG.poly([[-0.075, -0.297], [0.075, -0.297], [0.03, -0.24], [0.036, -0.03], [0.036, 0.02], [0.018, 0.038], [-0.018, 0.038], [-0.036, 0.02], [-0.036, -0.03], [-0.03, -0.24]], 0.014); if (z < 0) g.add(M(MG.up(PG.poly([[-0.09, 0.3], [0.09, 0.3], [0.09, 0.56], [-0.09, 0.56]], 0.02), -0.345, -0.297, { b: 0.006 }), '#97a1ac')); g.add(M(PG.slab(s0, z - 0.018, z + 0.018, { b: 0.004, holes: [PG.circle(0.023, 0, 0, 24)] }), '#7d8794')); const br = PG.mapParts(MG.small(s => PG.bearing(0.0145 * s, 0.0235 * s, 0.03 * s, 7)), PG.alongZ); g.add(M(br.steel.translate(0, 0, z - 0.015), '#cfd6de', false)); } }
  const lN = label('N', '#ffffff', 0.13); lN.position.set(-0.42, 0, 0.34); g.add(lN);
  const lS = label('S', '#ffffff', 0.13); lS.position.set(0.42, 0, 0.34); g.add(lS);
  // 磁力線 N → S
  const field = new THREE.Group(), flow = [], fmat = new THREE.MeshBasicMaterial({ color: DCC.B, transparent: true, opacity: 0.45 });
  const cmat = new THREE.MeshStandardMaterial({ color: DCC.B, roughness: 0.5 });
  for (const y of [-0.15, 0, 0.15]) for (const z of [-0.22, 0, 0.22]) {
    const ln = new THREE.Mesh(tubeX(0.004, 0.72), fmat); ln.position.set(0, y, z); field.add(ln);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 10), cmat); c.rotation.z = -Math.PI / 2; c.position.set(0, y, z); c.userData.off = k / 3; field.add(c); flow.push(c); }
  }
  g.add(field);
  // 轉子：軸、單匝線圈、三組線圈、兩種換向器
  const rotor = new THREE.Group(); g.add(rotor);
  const shaft = M(PG.alongZ(PG.rod(0.014, -0.55, 0.6, 0.003)), C.shaft); rotor.add(shaft);
  const coil1 = new THREE.Group(), cu = DCC.wire;
  coil1.add(M(MG.bent([[0.05, 0, ZC], [0.05, 0, LZ / 2], [RC, 0, LZ / 2], [RC, 0, -LZ / 2], [-RC, 0, -LZ / 2], [-RC, 0, LZ / 2], [-0.05, 0, LZ / 2], [-0.05, 0, ZC]], 0.016, 0.036), cu));   // 一條銅線彎成的單匝線圈，兩端接到換向片
  rotor.add(coil1);
  const coil3 = new THREE.Group();
  for (let k = 0; k < 3; k++) { const a = new THREE.Group(); a.rotation.z = k * 2 * Math.PI / 3;
    const x = RC * 0.92, z = LZ * 0.45; for (const [dx, dz, w] of [[0, 0, 0.009], [0.017, 0.017, 0.009], [-0.017, -0.017, 0.009]]) a.add(M(MG.bent([[x + dx, 0, -z - dz], [x + dx, 0, z + dz], [-x - dx, 0, z + dz], [-x - dx, 0, -z - dz]], w, 0.03, { closed: true, m: 9 }), cu, false));
    coil3.add(a); }
  rotor.add(coil3);
  // 換向器（單匝 2 片、三組 3 片）：縫隙放在線圈平面轉到垂直時剛好經過電刷
  const comm1 = [], comm3 = [], seg3 = (a0, a1) => { const o = [], n = 14; for (let i = 0; i <= n; i++) o.push([0.06, a0 + (a1 - a0) * i / n]); for (let i = n; i >= 0; i--) o.push([0.032, a0 + (a1 - a0) * i / n]); return MG.up(new THREE.Shape(o.map(([r, a]) => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)))), 0, 0.08, { b: 0.003 }); };
  { const core = M(PG.alongZ(PG.turned([[0.014, ZC - 0.052], [0.034, ZC - 0.052], [0.034, ZC + 0.052], [0.014, ZC + 0.052]], 0.003)), '#3d4652', false); rotor.add(core); comm1.core = core; }   // 換向片之間的絕緣套
  for (let k = 0; k < 2; k++) { const mat = toon('#c99a6e'); const s = M(seg3(-Math.PI / 2 + k * Math.PI + 0.12, Math.PI / 2 + k * Math.PI - 0.12), mat);
    s.rotation.set(Math.PI / 2, 0, 0); s.position.z = ZC - 0.04; rotor.add(s); comm1.push({ mesh: s, mat }); }
  for (let k = 0; k < 3; k++) { const mat = toon(C.copper), a0 = k * 2 * Math.PI / 3 - Math.PI / 3; const s = M(seg3(a0 + 0.1, a0 + 2 * Math.PI / 3 - 0.1), mat);
    s.rotation.set(Math.PI / 2, 0, 0); s.position.z = ZC - 0.04; rotor.add(s); comm3.push({ mesh: s, mat }); }
  // 電流小點（沿單匝線圈的路徑）
  const path = [[RC, 0, -LZ / 2], [RC, 0, LZ / 2], [0.05, 0, LZ / 2], [-0.05, 0, LZ / 2], [-RC, 0, LZ / 2], [-RC, 0, -LZ / 2], [RC, 0, -LZ / 2]].map(p => new THREE.Vector3(...p));
  const dots = [], dmat = new THREE.MeshBasicMaterial({ color: DCC.I }), dgeo = new THREE.ConeGeometry(0.029, 0.072, 14);
  for (let k = 0; k < 12; k++) { const d = new THREE.Mesh(dgeo, dmat); d.add(new THREE.Mesh(dgeo, outlineMat)); d.userData.s = k / 12; d.renderOrder = 3; coil1.add(d); dots.push(d); }
  // 電刷、電池、導線（固定不轉）
  const brushes = new THREE.Group(), brush = [[], []];
  for (const sx of [1, -1]) { const q = [], col = sx > 0 ? C.N : '#3d4652';
    const b = M(PG.plate((() => { const p = [[-0.022, -0.016], [0.022, -0.016], [0.022, 0.016], [-0.022, 0.016]]; return PG.poly(p, 0.003); })(), 0.0612, 0.105, { b: 0.002 }), '#2f353d'); if (sx < 0) b.rotation.y = Math.PI; b.position.z = ZC; brushes.add(b); brush[sx > 0 ? 0 : 1].push(b);   // 碳刷，外面套黃銅刷握，彈簧從後面頂
    const h = M(PG.merge(PG.plate(PG.rect(0.062, 0.05, 0.006), 0.082, 0.15, { b: 0.003, holes: [PG.rect(0.046, 0.034, 0.003)] }), PG.plate(PG.rect(0.062, 0.05, 0.006), 0.15, 0.158, { b: 0.002 })), '#b8923c'); if (sx < 0) h.rotation.y = Math.PI; h.position.z = ZC; brushes.add(h); brush[sx > 0 ? 0 : 1].push(h);
    brushes.add(M(MG.bent([[sx * 0.158, 0, ZC], [sx * 0.215, 0, ZC], [sx * 0.215, -0.42, ZC], [sx * 0.17, -0.42, ZC]], 0.009, 0.035), plastic(col))); }
  { const bat = M(PG.turned([[0, -0.15], [0.052, -0.15], [0.052, 0.09, 0], [0, 0.09, 0]], 0.007, { n: 48 }), '#4d5763'); bat.position.set(0, -0.42, ZC); brushes.add(bat);
    const cap = M(PG.merge(PG.turned([[0, 0.09, 0], [0.052, 0.09, 0], [0.052, 0.15], [0, 0.15]], 0.007, { n: 48 })), C.N); cap.position.set(0, -0.42, ZC); brushes.add(cap); const tp = M(PG.merge(PG.rod(0.018, 0.15, 0.163, 0.003), PG.rod(0.034, -0.156, -0.15, 0.002)), '#d5dbe2', false); tp.position.set(0, -0.42, ZC); brushes.add(tp); }
  const lp = label('+', C.N, 0.08); lp.position.set(0.27, -0.42, ZC + 0.06); brushes.add(lp);
  const lm = label('−', '#17202b', 0.08); lm.position.set(-0.27, -0.42, ZC + 0.06); brushes.add(lm);
  g.add(brushes);
  // 受力箭頭（世界座標，方向永遠垂直）
  const forces = Array.from({ length: 6 }, () => { const a = arrowMesh(DCC.F); g.add(a); return a; });
  // 力臂
  const arm = new THREE.Mesh(tubeX(0.005, 2 * RC), new THREE.MeshBasicMaterial({ color: '#17202b', transparent: true, opacity: 0.5 })); rotor.add(arm);
  return { group: g, rotor, mags: [magN, magS], shaft, field, flow, coil1, coil3, comm1, comm3, dots, path, brushes, brush, forces, arm, RC, LZ, ZC, ang: 0, floor: -0.475 };
})();
models.brushed = models.dc; delete models.dc;

return { models, CUT, OR, aim, UP };
}
