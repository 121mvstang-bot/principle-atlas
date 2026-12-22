// 原理圖鑑｜無人機 3 馬達原理（有刷、無刷、伺服、步進）
// 四種馬達的程序化 3D 模型 + 互動說明欄。風格與無人機頁一致：卡通明暗 + 描邊。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1200';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as EM from './motor-em.js?v=1200';
import { limitZoom } from './zoom-limit.js?v=1200';
import { initExplode } from './motor-explode.js?v=1210';   // 12/14：3.2 無刷馬達爆炸圖

const $ = id => document.getElementById(id);
const canvas = $('mcanvas'), stage = canvas.parentElement, info = $('minfo');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const active = () => document.body.dataset.view === 'motor';

// ---------- 渲染器與共用材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
evenLights(scene);   // 四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
camera.position.set(1.15, 0.95, 1.45);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 5;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
controls.target.set(0, 0.05, 0);
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 1.0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `uniform float px; uniform vec2 res;
    void main() { vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 vn = normalize(normalMatrix * normal); vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
      clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip; }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});
const C = { N: '#e5484d', S: '#3b8fd6', steel: '#c3cad3', dark: '#5b6573', copper: '#e39b4f', shaft: '#a7b0ba', yellow: '#f6c445',
  A: '#e5484d', B: '#46b450', Cc: '#3b8fd6', house: '#dfe3e8', white: '#f4f6f8', orange: '#ff8a3d' };
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap });
function M(geom, color, outline = true) {
  const m = new THREE.Mesh(geom, typeof color === 'string' ? toon(color) : color);
  if (outline) { const h = new THREE.Mesh(geom, outlineMat); m.add(h); }
  return m;
}
const dim = (mat, base, on, k = 0.45) => { const c = new THREE.Color(base); mat.color.copy(on ? c : c.lerp(new THREE.Color('#d6dbe1'), k)); };
// 形狀工具
function sector(r1, r2, a0, a1, seg = 18) {
  const s = new THREE.Shape();
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; const p = [Math.cos(a) * r2, Math.sin(a) * r2]; i ? s.lineTo(...p) : s.moveTo(...p); }
  for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * i / seg; s.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
  return s;
}
function gearShape(n, r, depth, hole = 0) {
  const s = new THREE.Shape(), step = 2 * Math.PI / n;
  for (let i = 0; i < n; i++) {
    const a = i * step, pts = [[a, r - depth], [a + step * 0.2, r], [a + step * 0.5, r], [a + step * 0.7, r - depth]];
    pts.forEach(([ang, rr], j) => { const p = [Math.cos(ang) * rr, Math.sin(ang) * rr]; (i === 0 && j === 0) ? s.moveTo(...p) : s.lineTo(...p); });
  }
  s.closePath();
  if (hole) { const hp = new THREE.Path(); hp.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(hp); }
  return s;
}
const extrude = (shape, depth) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 }); g.rotateX(-Math.PI / 2); return g; };
const cyl = (r, h, seg = 32) => new THREE.CylinderGeometry(r, r, h, seg);

// ---------- 模型 ----------
const models = {};
// 1) 無刷外轉子 12N14P。尺寸與 EM.drawSection 的剖面完全一致（RW = 剖面圖的 R），
//    剖面步驟時在 y = 0 切開，切面上貼同一張剖面圖，所以 3D 與電磁圖是同一顆馬達。
//    角度慣例與剖面圖相同：俯視時逆時針為正，世界座標 (r cos a, y, −r sin a)。
const RW = 0.335, CUT = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
models.bldc = (() => {
  const g = new THREE.Group(), coils = [], TW = 2 * Math.PI / 12, tw = TW * 0.42, half = TW * 0.13, H = 0.15;
  const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const yoke = M(new THREE.CylinderGeometry(0.30 * RW, 0.30 * RW, H, 48), C.steel); g.add(yoke);
  // 齒：與剖面圖同一個輪廓（齒頸＋齒靴）
  const tooth = new THREE.Shape(); tooth.moveTo(...pol(0.29 * RW, -half * 1.1)); tooth.lineTo(...pol(0.66 * RW, -half)); tooth.lineTo(...pol(0.66 * RW, -tw));
  tooth.lineTo(...pol(0.72 * RW, -tw)); for (let i = 1; i <= 10; i++) tooth.lineTo(...pol(0.72 * RW, -tw + 2 * tw * i / 10));
  tooth.lineTo(...pol(0.66 * RW, tw)); tooth.lineTo(...pol(0.66 * RW, half)); tooth.lineTo(...pol(0.29 * RW, half * 1.1)); tooth.closePath();
  const toothGeo = extrude(tooth, H);
  const W = EM.windTeeth(12, 7);
  // 線圈：繞在齒頸上的一圈銅線（剖面圖中的 ⊙ ⊗ 就是它的兩邊）
  // 集中繞組：繞著齒頸的一圈矩形線圈（軸向為徑向），切開後兩邊正好落在槽內
  const cw = 2 * 0.5 * RW * Math.sin(TW * 0.30) + 0.09 * RW, nw = 2 * 0.45 * RW * Math.sin(half) + 0.006, ch = H + 0.03;
  const cs = new THREE.Shape(); cs.moveTo(-cw / 2, -ch / 2); cs.lineTo(cw / 2, -ch / 2); cs.lineTo(cw / 2, ch / 2); cs.lineTo(-cw / 2, ch / 2); cs.closePath();
  const ho = new THREE.Path(); ho.moveTo(-nw / 2, -H / 2); ho.lineTo(-nw / 2, H / 2); ho.lineTo(nw / 2, H / 2); ho.lineTo(nw / 2, -H / 2); ho.closePath(); cs.holes.push(ho);
  const coilGeo = new THREE.ExtrudeGeometry(cs, { depth: 0.26 * RW, bevelEnabled: false }); coilGeo.rotateY(Math.PI / 2); coilGeo.translate(0.37 * RW, 0, 0);
  for (let k = 0; k < 12; k++) {
    const a = W[k].phi;
    const t = M(toothGeo, C.steel); t.position.y = -H / 2; t.rotation.y = a; g.add(t);
    const base = EM.PH_COL[W[k].x], mat = toon(base); const c = M(coilGeo, mat); c.rotation.y = a; g.add(c);
    coils.push({ mat, x: W[k].x, s: W[k].s, base });
  }
  const rotor = new THREE.Group(), mw = Math.PI / 7;
  for (let k = 0; k < 14; k++) {
    const a = k * mw, m = M(extrude(sector(0.79 * RW, 0.89 * RW, a - mw * 0.46, a + mw * 0.46, 8), H + 0.02), k % 2 ? EM.N_COL : EM.S_COL);
    m.position.y = -(H + 0.02) / 2; rotor.add(m);
  }
  // 外殼（轉子背鐵）：3D 視角時剖開一半，看得到裡面；剖口固定朝向預設鏡頭（實際外殼與磁鐵一起轉）
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.96 * RW, 0.96 * RW, H + 0.05, 64, 1, true, Math.PI * 0.71, Math.PI), new THREE.MeshToonMaterial({ color: C.dark, gradientMap, side: THREE.DoubleSide }));
  g.add(bell);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.89 * RW, 0.89 * RW, H + 0.05, 64, 1, true, Math.PI * 0.71, Math.PI), new THREE.MeshToonMaterial({ color: C.dark, gradientMap, side: THREE.DoubleSide }));
  g.add(inner);
  const sh = M(cyl(0.07 * RW, 0.5), C.shaft); sh.position.y = 0.06; g.add(sh);
  g.add(rotor);
  // 剖面卡：EM.drawSection 畫在離屏畫布，貼在切面上
  const cv = document.createElement('canvas'); cv._css = { w: 420, h: 420, dpr: 2.4 }; cv.width = cv.height = 1008;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const S = 420 / (210 - 6) * RW, card = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
  card.rotation.x = -Math.PI / 2; card.position.y = 0.002; card.renderOrder = 4; g.add(card);
  // 描邊（自訂 shader 不支援裁切）在剖面步驟中隱藏
  const outlines = []; g.traverse(o => { if (!o.material || o === card) return; if (o.material === outlineMat) outlines.push(o); else o.material.clippingPlanes = [CUT]; });
  return { group: g, rotor, coils, ang: 0, card, cv, tex, outlines };
})();

// 2) 有刷直流：2 極定子、3 槽電樞、換向器
models.brushed = (() => {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 64, 1, true, 0, Math.PI * 1.4), new THREE.MeshToonMaterial({ color: C.steel, gradientMap, side: THREE.DoubleSide }));
  g.add(housing);
  const magN = M(extrude(sector(0.25, 0.32, Math.PI * 0.2, Math.PI * 0.8), 0.26), C.N); magN.position.y = -0.13; g.add(magN);
  const magS = M(extrude(sector(0.25, 0.32, Math.PI * 1.2, Math.PI * 1.8), 0.26), C.S); magS.position.y = -0.13; g.add(magS);
  const rotor = new THREE.Group(), coils = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2 * Math.PI / 3, arm = new THREE.Group(); arm.rotation.y = -a;
    arm.add(M(new THREE.BoxGeometry(0.17, 0.2, 0.05), C.steel)); arm.children[0].position.x = 0.1;
    const shoe = M(extrude(sector(0.2, 0.235, -0.6, 0.6), 0.2), C.steel); shoe.position.y = -0.1; arm.add(shoe);
    const mat = toon(C.copper); const coil = M(new THREE.BoxGeometry(0.09, 0.17, 0.1), mat); coil.position.x = 0.12; arm.add(coil);
    coils.push({ mat }); rotor.add(arm);
  }
  // 換向器（3 片）
  const segs = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2 * Math.PI / 3; const mat = toon(C.copper);
    const s = M(extrude(sector(0.045, 0.07, a + 0.12, a + 2 * Math.PI / 3 - 0.12, 10), 0.08), mat); s.position.y = -0.3; rotor.add(s); segs.push(mat);
  }
  const sh = M(cyl(0.02, 0.75), C.shaft); sh.position.y = -0.08; rotor.add(sh);
  g.add(rotor);
  // 電刷（固定）
  const brushes = [];
  for (const sx of [1, -1]) {
    const mat = toon(sx > 0 ? C.N : C.S);
    const b = M(new THREE.BoxGeometry(0.07, 0.05, 0.04), mat); b.position.set(sx * 0.105, -0.26, 0); g.add(b);
    const spring = M(new THREE.BoxGeometry(0.06, 0.012, 0.012), C.dark); spring.position.set(sx * 0.165, -0.26, 0); g.add(spring);
    brushes.push(b);
  }
  return { group: g, rotor, coils, segs, ang: 0 };
})();
// 3) 伺服（RC 舵機）
models.servo = (() => {
  const g = new THREE.Group();
  const base = M(new THREE.BoxGeometry(0.8, 0.04, 0.4), C.house); base.position.y = -0.2; g.add(base);
  const back = M(new THREE.BoxGeometry(0.8, 0.4, 0.03), C.house); back.position.set(0, 0, -0.185); g.add(back);
  const side = M(new THREE.BoxGeometry(0.03, 0.4, 0.4), C.house); side.position.set(-0.385, 0, 0); g.add(side);
  const ear = M(new THREE.BoxGeometry(1.0, 0.03, 0.4), C.house); ear.position.y = 0.08; ear.visible = false; g.add(ear);
  const motor = M(cyl(0.075, 0.26), C.steel); motor.position.set(-0.24, -0.04, 0.02); g.add(motor);
  const gears = [];
  const mk = (n, r, x, z, y, col) => { const m = M(extrude(gearShape(n, r, r * 0.12, 0.012), 0.03), col); const grp = new THREE.Group(); grp.position.set(x, y, z); grp.add(m); g.add(grp); gears.push({ grp, n }); return grp; };
  mk(10, 0.04, -0.24, 0.02, 0.09, C.yellow);   // 馬達小齒輪
  mk(40, 0.13, -0.08, 0.02, 0.09, C.white);
  mk(12, 0.045, -0.08, 0.02, 0.125, C.yellow);
  mk(36, 0.12, 0.13, 0.02, 0.125, C.white);
  const pot = M(cyl(0.06, 0.08), C.orange); pot.position.set(0.13, -0.13, 0.02); g.add(pot);
  const potShaft = M(cyl(0.012, 0.24), C.shaft); potShaft.position.set(0.13, 0.0, 0.02); g.add(potShaft);   // 輸出軸同軸帶動電位器
  const out = new THREE.Group(); out.position.set(0.13, 0.17, 0.02);
  out.add(M(cyl(0.035, 0.08), C.shaft));
  const horn = M(new THREE.BoxGeometry(0.42, 0.025, 0.06), C.white); horn.position.y = 0.05; out.add(horn);
  const hole = M(cyl(0.015, 0.03), C.dark); hole.position.set(0.18, 0.05, 0); out.add(hole);
  g.add(out);
  return { group: g, gears, out, angle: 0, target: 0, motorAng: 0 };
})();
// 4) 步進（NEMA 17 混合式，200 步）：軸朝上，俯視即為剖面。角度慣例同無刷模型。
//    定子 8 極（A：0、2、4、6；B：1、3、5、7），極面各 5 齒；轉子兩片 50 齒齒盤（上 N、下 S）錯開半齒距。
models.stepper = (() => {
  const g = new THREE.Group(), P = 2 * Math.PI / 50, H = 0.26, pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const yoke = M(extrude(sector(0.27, 0.31, 0, Math.PI * 2, 64), H), C.steel); yoke.position.y = -H / 2; g.add(yoke);
  const flange = M(new THREE.BoxGeometry(0.66, 0.04, 0.66), C.dark); flange.position.y = -H / 2 - 0.03; g.add(flange);
  // 極：齒頸 + 極靴，極靴內緣 5 個小齒（齒距與轉子相同 7.2°）
  const shoe = new THREE.Shape(), nh = 0.035, rf = 0.158, rv = 0.168, ro = 0.205;
  shoe.moveTo(...pol(0.275, -nh / 0.275)); shoe.lineTo(...pol(ro, -nh / ro)); shoe.lineTo(...pol(ro, -2.6 * P)); shoe.lineTo(...pol(rv, -2.6 * P));
  for (let j = -2; j <= 2; j++) { const c = j * P; shoe.lineTo(...pol(rv, c - 0.22 * P)); shoe.lineTo(...pol(rf, c - 0.22 * P)); shoe.lineTo(...pol(rf, c + 0.22 * P)); shoe.lineTo(...pol(rv, c + 0.22 * P)); }
  shoe.lineTo(...pol(rv, 2.6 * P)); shoe.lineTo(...pol(ro, 2.6 * P)); shoe.lineTo(...pol(ro, nh / ro)); shoe.lineTo(...pol(0.275, nh / 0.275)); shoe.closePath();
  const shoeGeo = extrude(shoe, H);
  const cw = 0.11, ch = H + 0.03, cs = new THREE.Shape(); cs.moveTo(-cw / 2, -ch / 2); cs.lineTo(cw / 2, -ch / 2); cs.lineTo(cw / 2, ch / 2); cs.lineTo(-cw / 2, ch / 2); cs.closePath();
  const hp = new THREE.Path(); hp.moveTo(-nh, -H / 2); hp.lineTo(-nh, H / 2); hp.lineTo(nh, H / 2); hp.lineTo(nh, -H / 2); hp.closePath(); cs.holes.push(hp);
  const coilGeo = new THREE.ExtrudeGeometry(cs, { depth: 0.055, bevelEnabled: false }); coilGeo.rotateY(Math.PI / 2); coilGeo.translate(0.212, 0, 0);
  const poles = [];
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, ph = k % 2 ? 'B' : 'A', sign = (k % 4 < 2) ? 1 : -1;
    const fmat = toon(C.steel), sp = M(shoeGeo, fmat); sp.position.y = -H / 2; sp.rotation.y = a; g.add(sp);
    const base = ph === 'A' ? EM.PH_COL[0] : EM.PH_COL[1], cmat = toon(base), c = M(coilGeo, cmat); c.rotation.y = a; g.add(c);
    poles.push({ k, ph, sign, fmat, cmat, base, a });
  }
  const rotor = new THREE.Group(); g.add(rotor);
  const disc = (col, y, off) => { const m = M(extrude(gearShape(50, 0.152, 0.012, 0.03), 0.1), col); m.position.y = y; m.rotation.y = -0.45 * P + off; rotor.add(m); };
  disc('#ef8f92', 0.015, 0); disc('#7fb2e3', -0.115, P / 2);
  const mag = M(cyl(0.11, 0.03), C.dark); rotor.add(mag);
  const sh = M(cyl(0.025, 0.42), C.shaft); sh.position.y = 0.06; rotor.add(sh);
  const flat = M(new THREE.BoxGeometry(0.05, 0.08, 0.02), C.yellow); flat.position.set(0.026, 0.22, 0); rotor.add(flat);
  return { group: g, rotor, poles, phase: 0, P };
})();
// 5) 教學用有刷直流：一對磁鐵、可換成單匝線圈或三組線圈、換向器、電刷、電池
const DCC = { B: '#7048e8', I: '#ffd43b', F: '#2f9e44', wire: '#8d5b3e' };
function label(text, color = '#17202b', size = 0.09) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.font = 'bold 84px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 64, 68);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true })); sp.scale.set(size, size, 1); sp.renderOrder = 5; return sp;
}
function arrowMesh(color) {
  const g = new THREE.Group(), mat = new THREE.MeshToonMaterial({ color, gradientMap });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 10), mat), head = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.07, 14), mat);
  shaft.add(new THREE.Mesh(shaft.geometry, outlineMat)); head.add(new THREE.Mesh(head.geometry, outlineMat));
  g.add(shaft, head);
  g.userData.set = (len) => { const L = Math.max(0.001, len - 0.07); shaft.scale.y = L; shaft.position.y = L / 2; head.position.y = L + 0.035; g.visible = len > 0.02; };
  return g;
}
const UP = new THREE.Vector3(0, 1, 0);
function aim(arrow, from, dir, len) { arrow.position.copy(from); arrow.quaternion.setFromUnitVectors(UP, dir.clone().normalize()); arrow.userData.set(len); }
const tubeZ = (r, len) => { const g = new THREE.CylinderGeometry(r, r, len, 12); g.rotateX(Math.PI / 2); return g; };
const tubeX = (r, len) => { const g = new THREE.CylinderGeometry(r, r, len, 12); g.rotateZ(Math.PI / 2); return g; };
models.dc = (() => {
  const g = new THREE.Group(), RC = 0.2, LZ = 0.56, ZC = 0.4;
  // 磁鐵與底座
  const magN = M(new THREE.BoxGeometry(0.12, 0.62, 0.66), C.N); magN.position.x = -0.42; g.add(magN);
  const magS = M(new THREE.BoxGeometry(0.12, 0.62, 0.66), C.S); magS.position.x = 0.42; g.add(magS);
  const yoke = M(new THREE.BoxGeometry(0.96, 0.05, 0.66), '#c3cad3'); yoke.position.y = -0.335; g.add(yoke);
  const lN = label('N', '#ffffff', 0.13); lN.position.set(-0.42, 0, 0.34); g.add(lN);
  const lS = label('S', '#ffffff', 0.13); lS.position.set(0.42, 0, 0.34); g.add(lS);
  // 磁力線 N → S
  const field = new THREE.Group(), flow = [], fmat = new THREE.MeshBasicMaterial({ color: DCC.B, transparent: true, opacity: 0.45 });
  const cmat = new THREE.MeshToonMaterial({ color: DCC.B, gradientMap });
  for (const y of [-0.15, 0, 0.15]) for (const z of [-0.22, 0, 0.22]) {
    const ln = new THREE.Mesh(tubeX(0.004, 0.72), fmat); ln.position.set(0, y, z); field.add(ln);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 10), cmat); c.rotation.z = -Math.PI / 2; c.position.set(0, y, z); c.userData.off = k / 3; field.add(c); flow.push(c); }
  }
  g.add(field);
  // 轉子：軸、單匝線圈、三組線圈、兩種換向器
  const rotor = new THREE.Group(); g.add(rotor);
  rotor.add(M(tubeZ(0.014, 1.1), C.shaft));
  const coil1 = new THREE.Group(), cu = DCC.wire;
  for (const sx of [1, -1]) { const s = M(tubeZ(0.018, LZ), cu); s.position.x = sx * RC; coil1.add(s); }
  const back = M(tubeX(0.018, 2 * RC), cu); back.position.z = -LZ / 2; coil1.add(back);
  for (const sx of [1, -1]) { const f = M(tubeX(0.018, RC - 0.05), cu); f.position.set(sx * (RC + 0.05) / 2, 0, LZ / 2); coil1.add(f);
    const lead = M(tubeZ(0.012, ZC - LZ / 2 + 0.01), cu); lead.position.set(sx * 0.05, 0, (LZ / 2 + ZC) / 2); coil1.add(lead); }
  rotor.add(coil1);
  const coil3 = new THREE.Group();
  for (let k = 0; k < 3; k++) { const a = new THREE.Group(); a.rotation.z = k * 2 * Math.PI / 3;
    for (const sx of [1, -1]) { const s = M(tubeZ(0.013, LZ * 0.9), cu); s.position.x = sx * RC * 0.92; a.add(s); }
    const b = M(tubeX(0.013, 2 * RC * 0.92), cu); b.position.z = -LZ * 0.45; a.add(b); const f = M(tubeX(0.013, 2 * RC * 0.92), cu); f.position.z = LZ * 0.45; a.add(f);
    coil3.add(a); }
  rotor.add(coil3);
  // 換向器（單匝 2 片、三組 3 片）：縫隙放在線圈平面轉到垂直時剛好經過電刷
  const comm1 = [], comm3 = [];
  for (let k = 0; k < 2; k++) { const mat = toon('#c99a6e'); const s = M(extrude(sector(0.035, 0.06, -Math.PI / 2 + k * Math.PI + 0.12, Math.PI / 2 + k * Math.PI - 0.12, 12), 0.08), mat);
    s.rotation.set(Math.PI / 2, 0, 0); s.position.z = ZC - 0.04; rotor.add(s); comm1.push({ mesh: s, mat }); }
  for (let k = 0; k < 3; k++) { const mat = toon(C.copper), a0 = k * 2 * Math.PI / 3 - Math.PI / 3; const s = M(extrude(sector(0.035, 0.06, a0 + 0.1, a0 + 2 * Math.PI / 3 - 0.1, 10), 0.08), mat);
    s.rotation.set(Math.PI / 2, 0, 0); s.position.z = ZC - 0.04; rotor.add(s); comm3.push({ mesh: s, mat }); }
  // 電流小點（沿單匝線圈的路徑）
  const path = [[RC, 0, -LZ / 2], [RC, 0, LZ / 2], [0.05, 0, LZ / 2], [-0.05, 0, LZ / 2], [-RC, 0, LZ / 2], [-RC, 0, -LZ / 2], [RC, 0, -LZ / 2]].map(p => new THREE.Vector3(...p));
  const dots = [], dmat = new THREE.MeshBasicMaterial({ color: DCC.I }), dgeo = new THREE.ConeGeometry(0.036, 0.09, 12);
  for (let k = 0; k < 12; k++) { const d = new THREE.Mesh(dgeo, dmat); d.add(new THREE.Mesh(dgeo, outlineMat)); d.userData.s = k / 12; d.renderOrder = 3; coil1.add(d); dots.push(d); }
  // 電刷、電池、導線（固定不轉）
  const brushes = new THREE.Group();
  for (const sx of [1, -1]) { const b = M(new THREE.BoxGeometry(0.06, 0.04, 0.05), '#3d4652'); b.position.set(sx * 0.09, 0, ZC); brushes.add(b);
    const w1 = M(tubeX(0.008, 0.08), sx > 0 ? C.N : '#3d4652'); w1.position.set(sx * 0.16, 0, ZC); brushes.add(w1);
    const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 8), toon(sx > 0 ? C.N : '#3d4652')); w2.position.set(sx * 0.2, -0.2, ZC); brushes.add(w2); }
  const bat = M(tubeX(0.05, 0.3), '#5b6573'); bat.position.set(0, -0.4, ZC); brushes.add(bat);
  const cap = M(tubeX(0.052, 0.04), C.N); cap.position.set(0.15, -0.4, ZC); brushes.add(cap);
  const lp = label('+', C.N, 0.08); lp.position.set(0.24, -0.4, ZC + 0.06); brushes.add(lp);
  const lm = label('−', '#17202b', 0.08); lm.position.set(-0.24, -0.4, ZC + 0.06); brushes.add(lm);
  g.add(brushes);
  // 受力箭頭（世界座標，方向永遠垂直）
  const forces = Array.from({ length: 6 }, () => { const a = arrowMesh(DCC.F); g.add(a); return a; });
  // 力臂
  const arm = new THREE.Mesh(tubeX(0.005, 2 * RC), new THREE.MeshBasicMaterial({ color: '#17202b', transparent: true, opacity: 0.5 })); rotor.add(arm);
  return { group: g, rotor, field, flow, coil1, coil3, comm1, comm3, dots, path, brushes, forces, arm, RC, LZ, ang: 0 };
})();
models.brushed = models.dc; delete models.dc;

for (const m of Object.values(models)) { m.group.visible = false; scene.add(m.group); }

// ---------- 說明欄共用 ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - 8), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - 8, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), Y(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]);
  }
}
function header(num, name, sub, spec, tabs) {
  return `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">${num} · 馬達原理</div><h2>${name}</h2><p class="sub">${sub}</p>
    <div class="spec-line">代表 <span class="code">${spec}</span></div>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join('')}</div></div>`;
}
const tabState = {};
function bindTabs(type) {
  const show = t => { tabState[type] = t;
    info.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    info.querySelectorAll('.page').forEach(p => p.hidden = p.dataset.page !== t); TYPES[type].update(); };
  info.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  show(tabState[type] || info.querySelector('[data-tab]').dataset.tab);
}

// 步驟式小節共用：標題、步驟列、上一步／下一步
function stepsHTML(num, name, sub, STEPS, k, lastLabel) {
  const n = STEPS.length, S = STEPS[k];
  return `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">${num} · 馬達原理</div><h2>${name}</h2><p class="sub">${sub}</p>
    <div class="stepper" role="tablist" style="grid-template-columns:repeat(${n},1fr)">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === k}" title="${s.t}"><span>${i + 1}</span>${s.s || s.t}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${k + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="dc-prev" ${k ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="dc-next">${k < n - 1 ? `下一步：${STEPS[k + 1].t} →` : lastLabel}</button></div>`;
}
function wireSteps(T, state, n, last) {
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => T.go(+b.dataset.s)));
  q('dc-prev').addEventListener('click', () => T.go(state.step - 1));
  q('dc-next').addEventListener('click', () => state.step < n - 1 ? T.go(state.step + 1) : last());
}
// 說明中的名詞：點擊捲到可調整處並亮 3 秒
function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term), box = () => tgt && (tgt.closest('.ctl, .viz-row') || tgt);
    t.addEventListener('mouseenter', () => box() && box().classList.add('hl')); t.addEventListener('mouseleave', () => box() && box().classList.remove('hl'));
    t.addEventListener('click', () => { if (!tgt) return; tgt.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (tgt.focus) tgt.focus({ preventScroll: true });
      const c = box(); c.classList.add('hl'); clearTimeout(c._hl); c._hl = setTimeout(() => c.classList.remove('hl'), 3000); });
  });
}

// ---------- A2 無刷：循序漸進 7 步 ----------
const PM = (window.PARTS && window.PARTS.motor) || { model: 'EMAX ECOII 2807', kv: 1300, R: 0.058, I0: 1.3, Imax: 52, mass: 47.6 };
const bl = { lay: { cur: false, label: false, flux: false, force: true, float: false }, step: 0, spd: 30, kv: PM.kv, cells: 6, I: 10, load: 70, mode: 'foc', beta: 0, only: -1, paused: false, ctx: null };
const TYPES = {};
const droneOps = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };
const seg2 = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
// 剖面圖例與圖層開關：預設只顯示極性、線圈與受力；電流方向、字母、氣隙磁通需要時再開
const LAY_DEF = [null, { label: true, force: false }, { force: true }, { force: true, float: true }, { force: true }];
const LAYS = [['cur', '電流方向 ⊙⊗'], ['label', '相別與極性字母'], ['flux', '氣隙磁通'], ['force', '受力箭頭']];
const SEC = () => `<div class="legend-row"><span style="--c:${EM.PH_COL[0]}">A 相線圈</span><span style="--c:${EM.PH_COL[1]}">B 相</span><span style="--c:${EM.PH_COL[2]}">C 相</span><span style="--c:${EM.N_COL}">N 極</span><span style="--c:${EM.S_COL}">S 極</span><span style="--c:#2f9e44">磁鐵受力</span></div>
    <div class="lay-chips" id="b-lay" role="group" aria-label="剖面顯示項目"><span>顯示</span>${LAYS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${!!bl.lay[k]}">${l}</button>`).join('')}</div>
    <p class="small sec-hint">實心線圈＝通電中，空心＝未通電；齒的紅、藍代表它此刻是 N 或 S 極的電磁鐵。綠色箭頭是各齒對磁鐵的拉力，外圈黑箭頭為合成轉向。</p>`;
const PLAY = (extra = '') => `<div class="ctl-row"><button type="button" class="tool-btn" id="b-pause" aria-pressed="${bl.paused}">${bl.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="b-step">${extra || '+10° 電氣角'}</button></div>`;
const T = (id, txt, tip) => `<span class="term" data-term="#${id}" title="${tip || '到可調整處'}">${txt}</span>`;
// 六步各段：哪相接 +、哪相接 −、哪相浮接
const sixRows = () => Array.from({ length: 6 }, (_, k) => { const th = (k + 0.5) * Math.PI / 3, c = EM.currents(th, 'six', 1, 0);
  return { p: EM.PH[c.findIndex(v => v > 0.1)], n: EM.PH[c.findIndex(v => v < -0.1)], f: EM.PH[c.findIndex(v => Math.abs(v) < 0.1)] }; });
const BL_STEPS = [
  { t: '從有刷到無刷', e: 'Brushed → Brushless DC', s: '有刷→無刷', mode: 'foc', html: () => `
    <p>有刷馬達以<b>換向器</b>（commutator）與電刷在轉動中機械式切換電流方向。無刷直流馬達（brushless DC motor, BLDC）把兩者的位置對調：永久磁鐵裝在轉子上（本例為外轉子，即外殼），線圈固定在定子，換向改由<b>電子調速器</b>（electronic speed controller, ESC）的六顆 MOSFET 完成。</p>
    <table class="steps"><tr><th></th><th>有刷</th><th>無刷</th></tr>
      <tr><td>轉動部件</td><td>線圈（電樞）</td><td>永久磁鐵</td></tr><tr><td>換向方式</td><td>換向器＋電刷</td><td>電子調速器（6 顆 MOSFET）</td></tr>
      <tr><td>轉子位置資訊</td><td>不需要，由機械結構決定</td><td>需要，用以決定換相時機</td></tr><tr><td>磨耗件</td><td>電刷、換向器</td><td>僅軸承</td></tr></table>
    <ul class="simple small"><li>外圈紅、藍為 14 顆磁鐵，內側 12 個齒各繞一組線圈。</li><li>線圈顏色代表所屬相別（A、B、C），亮度代表當下電流大小。</li><li>外殼剖去一半以便觀察內部。</li></ul>
    <div class="ph-row">${window.photoThumb ? window.photoThumb('motor-outrunner', '實物：外轉子無刷馬達') : ''}${window.photoThumb ? window.photoThumb('esc-single', '驅動它的電子調速器') : ''}</div>` },
  { t: '三相繞組', e: 'Three-Phase Winding', s: '三相繞組', cut: true, mode: 'foc', html: () => `
    <p>12 個齒分為三相，每相 4 齒，相鄰兩齒反向繞線（標 −）。轉子有 14 顆磁鐵，即 7 對極（pole pairs）：轉子每轉一圈，每相電流須完成 7 個電氣週期。</p>
    ${SEC()}
    ${seg2('b-only', [[-1, '全部'], [0, 'A 相'], [1, 'B 相'], [2, 'C 相']], bl.only)}
    ${fx('θ<sub>e</sub> = p · θ<sub>m</sub>，f<sub>e</sub> = p · n / 60', 'c-fe')}
    ${gloss([['p', '極對數（pole pairs，無因次）：本例為 7。'], ['θ<sub>e</sub>', '電氣角（electrical angle，°）：三相電流波形所在的相位。'], ['θ<sub>m</sub>', '機械角（mechanical angle，°）：轉子實際轉過的角度。'], ['f<sub>e</sub>', '電氣頻率（electrical frequency，Hz）：每相電流每秒的週期數。'], ['⊙ ⊗', '線圈導線中的電流方向：⊙ 流出紙面、⊗ 流入紙面（在「顯示」中開啟）。'], ['N／S', '齒通電後成為電磁鐵，與相鄰磁鐵相吸、相斥，產生切向力推動外殼。']])}
    ${ctl('b-spd', '轉速（動畫）', 0, 100, 1)}` },
  { t: '六步換相', e: 'Six-Step Commutation', s: '六步換相', cut: true, mode: 'six', html: () => `
    <p>最基本的驅動方式：任一時刻只有兩相導通（一相接 +、一相接 −），第三相浮接（floating）。電氣角每經過 60° 切換一次組合，一個電氣週期共 6 段，故稱六步換相（six-step commutation），又稱梯形波驅動（trapezoidal drive）。</p>
    ${SEC()}
    ${PLAY('下一段 +60°')}
    <table class="steps six" id="t-six"><tr><th>段</th><th>接 +</th><th>接 −</th><th>浮接</th><th>電氣角</th></tr>
      ${sixRows().map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>${r.p}</td><td>${r.n}</td><td>${r.f}</td><td>${k * 60}–${k * 60 + 60}°</td></tr>`).join('')}</table>
    ${fx('換相次數 = 6 · p · n / 60', 'c-six')}
    <ul class="simple small"><li>每個電氣週期換相 6 次，本例 7 對極，所以轉子轉一圈要換相 42 次。</li><li class="adv-only">每圈換相次數 = 6 × p = 6 × 7 = 42。</li><li>浮接相沒有電流，其端電壓即為反電動勢，可用於偵測轉子位置（下一步）。</li></ul>` },
  { t: '反電動勢與轉子位置', e: 'Back-EMF & Rotor Position', s: '反電動勢', cut: true, mode: 'six', html: () => `
    <p>電子調速器必須知道轉子位置才能決定換相時機。無感測器（sensorless）驅動量測<b>浮接相</b>的反電動勢（back-EMF）：反電動勢過零點（zero crossing）後再經 30° 電氣角，即為下一次換相時機。</p>
    <canvas id="cv-wave" class="em-wave" aria-label="反電動勢與相電流"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">反電動勢 e</span><span style="--c:${EM.PH_COL[0]}">相電流 i</span><span style="--c:#d9480f">扭力</span></div>
    ${res([['r-float', '目前浮接相', '六步表中本段不導通的一相'], ['r-zc', '距下一次換相', '60° − (θ<sub>e</sub> mod 60°)']])}
    ${fx('e = K<sub>e</sub> · ω', 'c-bemf')}
    ${gloss([['e', '反電動勢（back-EMF，V）：磁鐵掃過線圈所感應的電壓，方向與外加電壓相反。'], ['K<sub>e</sub>', '反電動勢常數（back-EMF constant，V·s/rad）。'], ['ω', '轉子角速度（angular velocity，rad/s）。']])}
    <ul class="simple small"><li>低速時 ω 小，反電動勢過弱而難以量測，因此無感測器馬達起動時會抖動。</li><li>需要低速平順的應用（雲台、機械手臂）會加裝霍爾感測器（Hall sensor）或編碼器（encoder）。</li></ul>` },
  { t: '磁場導向控制', e: 'Field-Oriented Control, FOC', s: 'FOC', cut: true, mode: 'foc', html: () => `
    <p>六步換相的相電流為方波，扭力每 60° 電氣角出現一次凹陷。<b>磁場導向控制</b>（field-oriented control, FOC）令三相電流隨轉子角度作正弦變化，使合成電流向量恆與磁鐵磁場垂直（q 軸），在理想正弦反電動勢、不計齒槽轉矩（cogging torque）時，扭力平順、沒有扭力漣波（torque ripple）；實際馬達的反電動勢諧波與齒槽轉矩仍會留下少量漣波。</p>
    ${seg2('b-mode', [['foc', 'FOC 正弦'], ['six', '六步方波']], bl.mode)}
    ${SEC()}
    <canvas id="cv-dq" class="em-dq" aria-label="dq 空間向量圖"></canvas>
    <canvas id="cv-wave" class="em-wave" aria-label="相電流與扭力"></canvas>
    ${ctl('b-beta', '超前角 β', -30, 60, 1)}
    ${fx(`τ = <sup>3</sup>⁄<sub>2</sub> · p · λ<sub>m</sub> · i<sub>q</sub>，i<sub>q</sub> = |i| cos ${T('b-beta', 'β', '調整超前角')}`, 'c-dq')}
    ${gloss([['λ<sub>m</sub>', '磁鐵磁鏈（permanent-magnet flux linkage，Wb）。'], ['i<sub>d</sub>', 'd 軸電流（direct-axis current，A）：與磁鐵磁場同向的分量，不產生扭力。'], ['i<sub>q</sub>', 'q 軸電流（quadrature-axis current，A）：與磁場垂直的分量，產生扭力。'], ['β', `${T('b-beta', '超前角')}（advance angle，°）：電流向量領先 q 軸的角度。`]])}
    ${res([['r-rip', '扭力漣波', '(τ<sub>max</sub> − τ<sub>min</sub>) / τ<sub>平均</sub>'], ['r-rip2', '另一模式漣波', '相同 RMS 電流下比較'], ['r-id', 'i<sub>d</sub> / |i|', '−sin β'], ['r-iq', 'i<sub>q</sub> / |i|', 'cos β']])}
    <ul class="simple small"><li>兩種模式以相同 RMS 電流（相同銅損）比較。</li><li>β > 0 時 i<sub>d</sub> 為負，削弱磁鐵磁場以換取更高轉速，稱為弱磁控制（field weakening）。</li></ul>` },
  { t: '轉速與扭力常數', e: 'Speed & Torque Constants', s: '常數', mode: 'foc', html: () => `
    ${fx(`n<sub>0</sub> = ${T('b-kv', 'K<sub>V</sub>', '調整 KV')} · V`, 'c-n0')}
    ${fx('K<sub>t</sub> = K<sub>e</sub> = 60 / (2π K<sub>V</sub>)', 'c-kt')}
    ${fx('K<sub>m</sub> = K<sub>t</sub> / √R', 'c-km')}
    ${gloss([['K<sub>V</sub>', `${T('b-kv', '速度常數')}（velocity constant，rpm/V）：每伏特對應的空載轉速。`], ['V', `電池標稱電壓（V）：${T('b-cells', '電池節數')} × 3.7 V；充飽時 4.2 V/芯，空載轉速隨電量從 K<sub>V</sub>·4.2S 降到 K<sub>V</sub>·3.0S。`], ['K<sub>t</sub>', '扭力常數（torque constant，N·m/A）：每安培產生的扭力；SI 單位下與 K<sub>e</sub> 數值相同，故 K<sub>V</sub> 越高，轉速越高、單位電流扭力越小。'], ['K<sub>m</sub>', '馬達常數（motor constant，N·m/√W）：單位銅損所能產生的扭力，與繞線匝數無關，適合比較不同馬達。'], ['R', `線間電阻（line-to-line resistance，Ω）：${PM.R * 1000} mΩ（EMAX 原廠手冊）。`]])}
    ${ctl('b-kv', 'K<sub>V</sub>', 300, 3000, 50)}${ctl('b-cells', '電池節數', 1, 6, 1)}${ctl('b-I', '電流 I', 0, 60, 0.5)}
    <canvas id="cv-kv" style="height:140px" aria-label="KV 與空載轉速、扭力的取捨"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">空載轉速（目前電池）</span><span style="--c:#3b8fd6">扭力（目前電流）</span></div>
    ${res([['r-n0', '空載轉速', 'K<sub>V</sub> · V'], ['r-kt', 'K<sub>t</sub>', '60 / (2π K<sub>V</sub>)'], ['r-tq', '扭力 τ', 'K<sub>t</sub> · I'], ['r-km', 'K<sub>m</sub>', 'K<sub>t</sub> / √R'], ['r-pcu', '銅損', 'I² · R'], ['r-stall', '堵轉扭力', 'K<sub>t</sub> · V / R（理想電壓源、不限流）；BLHeli_S 沒有電流感測、不會限流，堵轉時靠韌體偵測停機']])}` },
  { t: '損耗與效率', e: 'Losses & Efficiency', s: '效率', mode: 'foc', html: () => `
    <canvas id="cv-eff" class="em-eff" aria-label="效率地圖"></canvas>
    <div class="bands">${EM.EFF_BANDS.map((b, k) => `<span style="--c:${['#efeff0', '#f4f2ed', '#f6e2d3', '#f3c9a8', '#efae7c', '#e98f4f', '#e0702b', '#c4520f'][k]}">${b}</span>`).join('')}</div>
    ${fx('η = τω / (τω + I²R + τ<sub>0</sub>ω)', 'c-eta')}
    ${gloss([['I²R', '銅損（copper loss，W）：與扭力平方成正比，主導低轉速、大扭力區。'], ['τ<sub>0</sub>ω', `鐵損與摩擦損（iron and friction loss，W）：以空載電流估算，I<sub>0</sub> = ${PM.I0} A（估計值）。`], ['n<sub>max</sub>', '電壓極限（voltage limit，rpm）：黑色實線，n ≤ K<sub>V</sub>(V − IR)。'], ['τ<sub>槳</sub>', '螺旋槳負載曲線（propeller load，N·m）：黑色虛線，τ ∝ n²，與無人機頁同步。']])}
    ${res([['r-eh', '懸停效率', 'P<sub>out</sub> / P<sub>in</sub>，於懸停工作點'], ['r-ih2', '懸停電流', 'τ / K<sub>t</sub> + I<sub>0</sub>'], ['r-ef', '滿油門效率', 'P<sub>out</sub> / P<sub>in</sub>，於滿油門工作點'], ['r-if', '滿油門電流', 'τ / K<sub>t</sub> + I<sub>0</sub>']])}
    <h3 class="refs-h">本機工作點</h3>
    <p class="small">以下數值讀取無人機頁目前的螺旋槳、電池與馬達設定，兩頁同步。</p>
    ${res([['r-sk', '本機 K<sub>V</sub>', '馬達規格'], ['r-sc', '電池', 'S 數 × 3.7 V（標稱）'], ['r-sh', '懸停轉速', '推力 = 重量 / 4 時的 n'], ['r-sq', '懸停扭力', 'P<sub>軸</sub> / ω'], ['r-sfe', '懸停電氣頻率', 'p · n / 60'], ['r-sm', '滿油門轉速', 'K<sub>V</sub> · V 與槳負載的交點；V 已扣除電池內阻壓降（估計值）']])}
    <div class="ctl-row"><button type="button" class="tool-btn" id="b-apply">套用本機的 K<sub>V</sub> 與電池</button></div>
    <h3 class="refs-h">延伸閱讀</h3>
    <ul class="refs"><li>D. Hanselman, <i>Brushless Permanent Magnet Motor Design</i>, 2nd ed., Magna Physics, 2006.</li><li>R. Krishnan, <i>Permanent Magnet Synchronous and Brushless DC Motor Drives</i>, CRC Press, 2010.</li><li>J. R. Hendershot, T. J. E. Miller, <i>Design of Brushless Permanent-Magnet Machines</i>, Motor Design Books, 2010.</li></ul>` },
];

TYPES.bldc = {
  label: '無刷', num: '3.2',
  render() {
    const n = BL_STEPS.length, S = BL_STEPS[bl.step], ctx = bl.ctx;
    info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">3.2 · 馬達原理</div><h2>無刷馬達</h2><p class="sub">${PM.model} · ${bl.kv} KV · 12N14P 外轉子</p>
      <div class="stepper s4" role="tablist">${BL_STEPS.map((s, k) => `<button type="button" role="tab" data-s="${k}" aria-selected="${k === bl.step}" title="${s.t}"><span>${k + 1}</span>${s.s}</button>`).join('')}</div></div>
      ${ctx ? `<div class="from-sys"><span>來自無人機 ${ctx.from || ''}：${bl.kv} KV · ${bl.cells}S</span></div>` : ''}
      <div class="step-body"><div class="step-k">步驟 ${bl.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
      <div class="step-nav"><button type="button" class="tool-btn" id="dc-prev" ${bl.step ? '' : 'disabled'}>← 上一步</button>
      ${bl.step < n - 1 ? `<button type="button" class="tool-btn primary" id="dc-next">下一步：${BL_STEPS[bl.step + 1].t} →</button>` : `<button type="button" class="tool-btn primary" id="dc-next">下一節：3.3 伺服馬達 →</button>`}</div>`;
    window.ADV && window.ADV.layer(info, 'bldc', bl.step);
    info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => this.go(+b.dataset.s)));
    q('dc-prev').addEventListener('click', () => this.go(bl.step - 1));
    q('dc-next').addEventListener('click', () => bl.step < n - 1 ? this.go(bl.step + 1) : select('servo'));
    bind([['b-spd', 'spd'], ['b-kv', 'kv'], ['b-cells', 'cells'], ['b-I', 'I'], ['b-beta', 'beta']], bl, () => this.update());
    const segBind = (id, key, num) => { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; bl[key] = num ? +b.dataset.v : b.dataset.v;
      el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); this.update(); }); };
    segBind('b-mode', 'mode'); segBind('b-only', 'only', true);
    const lc = q('b-lay'); if (lc) lc.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; bl.lay[b.dataset.k] = !bl.lay[b.dataset.k]; b.setAttribute('aria-pressed', bl.lay[b.dataset.k]); });
    const pb = q('b-pause'); if (pb) pb.addEventListener('click', e => { bl.paused = !bl.paused; e.currentTarget.setAttribute('aria-pressed', bl.paused); e.currentTarget.textContent = bl.paused ? '播放' : '暫停'; });
    const sb = q('b-step'); if (sb) sb.addEventListener('click', () => { bl.paused = true; const b = q('b-pause'); if (b) { b.setAttribute('aria-pressed', true); b.textContent = '播放'; }
      const m = models.bldc, d = bl.step === 2 ? Math.PI / 3 : Math.PI / 18, thE = m.ang * 7; m.ang = (bl.step === 2 ? (Math.floor(thE / d + 1e-6) + 1.5) * d : thE + d) / 7; this.update(); });
    const ab = q('b-apply'); if (ab) ab.addEventListener('click', () => { const o = droneOps(); if (!o) return; bl.kv = o.kv; bl.cells = o.cells; this.render(); });
    tabState.bldc = String(bl.step);
    bindTerms(); info.scrollTop = 0;
    this.update();
  },
  go(k) { bl.step = Math.max(0, Math.min(BL_STEPS.length - 1, k)); bl.mode = BL_STEPS[bl.step].mode; if (bl.step !== 1) bl.only = -1;
    bl.lay = Object.assign({ cur: false, label: false, flux: false, force: true, float: false }, LAY_DEF[bl.step] || {}); this.render(); goShot(); },
  labels() { const P = (r, a, y) => [r * RW * Math.cos(a), y, -r * RW * Math.sin(a)]; return bl.step === 0 ? [['永久磁鐵（轉子）', P(0.96, -0.6, 0.09)], ['定子線圈', P(0.55, -1.0, 0.1)], ['定子鐵芯', P(0.22, 2.5, 0.08)], ['外殼（剖開）', P(0.97, 2.0, 0.11)]] : []; },
  shot() { return BL_STEPS[bl.step].cut ? { top: true, r: 0.43, t: [0, 0, 0] } : { p: [1.15, 0.95, 1.45], t: [0, 0.03, 0] }; },
  st() { const m = models.bldc; return { thM: m.ang, mode: bl.mode, I: bl.load / 100, beta: bl.beta * Math.PI / 180, p: 7, slots: 12, only: bl.only >= 0 ? bl.only : null, L: bl.lay }; },
  update() {
    const m = models.bldc, thM = m.ang, thE = ((thM * 7) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), beta = bl.beta * Math.PI / 180, st = this.st(), deg = v => fmt(v * 180 / Math.PI);
    put('o-b-spd', `${bl.spd}%`); put('o-b-kv', `${bl.kv} rpm/V`); put('o-b-cells', `${bl.cells}S · ${(bl.cells * 3.7).toFixed(1)} V`); put('o-b-I', `${bl.I} A`); put('o-b-beta', `${bl.beta}°`);
    const cd = q('cv-dq'); if (cd && cd.offsetParent) EM.drawPhasor(cd, st);
    const cw = q('cv-wave'); if (cw && cw.offsetParent) EM.drawWaves(cw, st);
    const o0 = droneOps(), nh = o0 ? o0.hover.n : 6909;
    put('c-fe', `θ<sub>e</sub> = 7 × ${deg(((thM % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI))}° → <b>${deg(thE)}°</b>；懸停 ${fmt(nh)} rpm → f<sub>e</sub> = 7 × ${fmt(nh)} / 60 = <b>${fmt(nh * 7 / 60)} Hz</b>`);
    put('c-six', `懸停 = 6 × 7 × ${fmt(nh)} / 60 = <b>${fmt(42 * nh / 60)} 次/s</b>`);
    // 六步表格
    const k6 = Math.floor(((thE - beta) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 3)) % 6;
    info.querySelectorAll('#t-six tr[data-k]').forEach(r => r.classList.toggle('on', +r.dataset.k === k6));
    const rows = sixRows(); put('r-float', `${rows[k6].f} 相`); put('r-zc', `${fmt(60 - (((thE - beta) * 180 / Math.PI) % 60 + 60) % 60)}° 電氣角`);
    put('c-bemf', `浮接相 ${rows[k6].f}：e = <b>${EM.emf(thE)[EM.PH.indexOf(rows[k6].f)].toFixed(2)}</b>（以峰值為 1）`);
    if (q('r-rip')) { const r = EM.ripple(bl.mode, beta), o = EM.ripple(bl.mode === 'foc' ? 'six' : 'foc', beta), v = EM.dq(thE, bl.mode, beta), mag = Math.hypot(v.ia[0], v.ia[1]) || 1;
      put('r-rip', r.pct.toFixed(1) + '%', r.pct > 5); put('r-rip2', o.pct.toFixed(1) + '%'); put('r-id', (v.id / mag).toFixed(2), v.id / mag < -0.05); put('r-iq', (v.iq / mag).toFixed(2));
      put('c-dq', `β = ${bl.beta}° → i<sub>q</sub> = |i| · cos ${bl.beta}° = <b>${Math.cos(beta).toFixed(3)} |i|</b>`); }
    if (q('c-n0')) { const V = bl.cells * 3.7, n0 = bl.kv * V, kt = 60 / (2 * Math.PI * bl.kv), km = kt / Math.sqrt(PM.R);
      put('c-n0', `= ${bl.kv} · ${V.toFixed(1)} = <b>${fmt(n0)} rpm</b>`); put('c-kt', `= 60 / (2π · ${bl.kv}) = <b>${kt.toFixed(5)} N·m/A</b>`);
      put('c-km', `= ${kt.toFixed(5)} / √${PM.R} = <b>${km.toFixed(4)} N·m/√W</b>`);
      put('r-n0', fmt(n0) + ' rpm'); put('r-kt', kt.toFixed(5) + ' N·m/A'); put('r-tq', fmt(kt * bl.I * 1000) + ' mN·m'); put('r-km', km.toFixed(4) + ' N·m/√W');
      put('r-pcu', fmt(bl.I * bl.I * PM.R, 1) + ' W', bl.I * bl.I * PM.R > 60); put('r-stall', `${fmt(kt * V / PM.R * 1000)} mN·m（電流 ${fmt(V / PM.R)} A，實際會燒毀）`);
      // 12/11：KV 取捨小圖：橫軸 KV，橘線空載轉速、藍線扭力，圓點為目前 KV；三個滑桿都看得到圖形變化（縱軸以滑桿範圍的最大值為 100%）
      const ck = q('cv-kv'); if (ck && ck.offsetParent) { const nMax = 3000 * 6 * 3.7, tMax = 60 / (2 * Math.PI * 300) * 60, a = [], b = [];
        for (let k = 300; k <= 3000; k += 50) { a.push([k, k * V / nMax]); b.push([k, 60 / (2 * Math.PI * k) * bl.I / tMax]); }
        plot(ck, [{ pts: a, c: '#d9480f' }, { pts: b, c: '#3b8fd6' }, { dot: [bl.kv, n0 / nMax], c: '#d9480f' }, { dot: [bl.kv, kt * bl.I / tMax], c: '#3b8fd6' }], { x0: 300, x1: 3000, y0: 0, y1: 1, xl: 'KV 300 → 3000 rpm/V', fy: v => v ? '最大' : '0', L: 34 }); } }
    if (q('cv-eff') || q('r-sk')) {
      const o = droneOps(), V = bl.cells * 3.7, mdl = { kv: bl.kv, V, R: PM.R, I0: PM.I0, Imax: PM.Imax, pts: [] };
      if (o) { mdl.load = { n: o.hover.n, q: o.hover.q }; mdl.pts.push({ n: o.hover.n, q: o.hover.q, label: '懸停' }, { n: o.full.n, q: o.full.q, label: '滿油門' }); }
      const ce = q('cv-eff'); if (ce && ce.offsetParent) { EM.drawEffMap(ce, mdl);
        const eh = o && EM.effAt(mdl, o.hover.n, o.hover.q), ef = o && EM.effAt(mdl, o.full.n, o.full.q);
        put('r-eh', eh ? (eh.eta * 100).toFixed(1) + '%' : '—'); put('r-ih2', eh ? eh.I.toFixed(1) + ' A' : '—');
        put('r-ef', ef ? (ef.eta * 100).toFixed(1) + '%' : '超出範圍', !ef); put('r-if', ef ? ef.I.toFixed(1) + ' A' : '—');
        put('c-eta', eh ? `懸停：${fmt(eh.Pout)} W / ${fmt(eh.Pin)} W = <b>${(eh.eta * 100).toFixed(1)}%</b>（銅損 ${fmt(eh.Pcu, 1)} W）` : '開啟一次無人機頁即可帶入工作點'); }
      if (o && q('r-sk')) { put('r-sk', o.kv + ' rpm/V'); put('r-sc', `${o.cells}S · ${(o.cells * 3.7).toFixed(1)} V`); put('r-sh', fmt(o.hover.n) + ' rpm'); put('r-sq', fmt(o.hover.q * 1000) + ' mN·m');
        put('r-sfe', fmt(o.hover.n / 60 * 7) + ' Hz'); put('r-sm', fmt(o.full.n) + ' rpm'); }
    }
  },
  tick(dt) {
    const m = models.bldc;
    if (!bl.paused) m.ang += dt * bl.spd / 100 * (reduceMotion ? 0.3 : 1.6) * (bl.step === 2 || bl.step === 3 ? 0.35 : 1);
    m.rotor.rotation.y = m.ang;
    const thE = m.ang * 7, cur = EM.currents(thE, bl.mode, bl.load / 100, bl.beta * Math.PI / 180);
    m.coils.forEach(c => { const F = (bl.only >= 0 && c.x !== bl.only) ? 0 : Math.min(1, Math.abs(c.s * cur[c.x]) * 1.15), col = new THREE.Color(c.base); c.mat.color.copy(col.lerp(new THREE.Color('#d6dbe1'), 0.85 * (1 - F))); });
    // 剖面：切面高度與剖面卡透明度漸變
    const want = BL_STEPS[bl.step].cut ? 1 : 0; m.cutK = (m.cutK || 0) + Math.sign(want - (m.cutK || 0)) * Math.min(Math.abs(want - (m.cutK || 0)), dt / 0.6);
    CUT.constant = m.cutK > 0.001 ? 0.12 * (1 - m.cutK) + 0.0005 : 10;
    m.card.material.opacity = Math.max(0, (m.cutK - 0.4) / 0.6); m.card.visible = m.cutK > 0.4;
    m.outlines.forEach(o => { o.visible = m.cutK < 0.02; });
    if (m.card.visible) { EM.drawSection(m.cv, Object.assign(this.st(), { solid: true })); m.tex.needsUpdate = true; }
    if (!bl.paused && bl.step >= 1 && bl.step <= 4) this.update();
  },
};

// ---------- 2) 有刷：循序漸進 6 步 ----------
const br = { V: 12, load: 20, R: 1.2, K: 0.01 };
const dc = { step: 0, B: 1, I: 1, th: 0, w: 0, free: false, flips: 0, lastSign: 1 };
const f1 = th => Math.abs(Math.cos(th));
const f3 = th => { let s = 0; for (let k = 0; k < 3; k++) { const c = Math.cos(th + k * 2 * Math.PI / 3); if (Math.abs(c) > 0.25) s += Math.abs(c); } return s / 2; };
const DC_STEPS = [
  { t: '磁場', e: 'Magnetic Field', html: () => `
      <p>永久磁鐵周圍存在磁場，磁力線由 <b class="cN">N</b> 極出發、進入 <b class="cS">S</b> 極。兩塊磁鐵之間的磁場近似均勻，以磁通密度 <i>B</i> 表示。</p>
      ${ctl('dc-B', '磁鐵強度 B', 20, 100, 1)}
      ${gloss([['B', `${T('dc-B', '磁通密度')}（magnetic flux density，T）：單位面積通過的磁通量，磁力線越密越大。`]])}
      <ul class="simple small"><li>紫色線為磁力線（field lines），箭頭為磁場方向。</li><li>此處 B 以最大值的百分比表示（相對值）。</li></ul>` },
  { t: '通電導線受力', e: 'Lorentz Force on a Wire', html: () => `
      <p>載流導線置於磁場中會受到勞侖茲力（Lorentz force），方向同時垂直於電流與磁場。</p>
      ${fx('F = B · I · L', 'c-F')}
      ${gloss([['F', '受力（force，N）：綠色箭頭。'], ['B', '磁通密度（magnetic flux density，T）：紫色。'], ['I', `${T('dc-I', '電流')}（current，A）：黃色箭頭，沿導線流動。`], ['L', '有效長度（effective length，m）：導線位於磁場中的長度。']])}
      ${ctl('dc-I', '電流 I（負值 = 反向）', -100, 100, 1)}
      <ul class="simple small"><li>方向以右手定則（right-hand rule）判斷：四指沿電流 I，彎向磁場 B，拇指即為 F。</li><li>線圈兩邊電流方向相反，因此一邊受力向上、另一邊向下。</li></ul>` },
  { t: '力變成扭力', e: 'Force to Torque', html: () => `
      <p>線圈兩邊方向相反的力對轉軸形成力偶，即扭力（torque）。力的方向始終垂直於磁場，但力臂（moment arm）隨線圈角度改變。</p>
      ${fx('τ = 2 · F · r · cos θ', 'c-tau')}
      <canvas id="cv-dct" class="anim" style="height:150px" aria-label="扭力對角度"></canvas>
      ${ctl('dc-th', '線圈角度 θ', 0, 180, 1)}
      <div class="ctl-row"><button type="button" class="tool-btn" id="dc-free">放開線圈</button><button type="button" class="tool-btn" id="dc-reset">回到 0°</button></div>
      ${gloss([['τ', '扭力（torque，N·m）。'], ['r', '線圈半徑（coil radius，m）：導線至轉軸的距離。'], ['θ', `${T('dc-th', '線圈角度')}（coil angle，°）：線圈平面與磁場的夾角。`]])}
      <ul class="simple small"><li>θ = 90° 時力臂為零，稱為<b>死點</b>（dead point）。</li><li>越過死點後扭力反向；放開線圈，它會在 90° 附近擺動後停止，無法持續轉動。</li></ul>` },
  { t: '換向器與電刷', e: 'Commutator & Brushes', html: () => `
      <p>若要持續轉動，須在每次經過死點時將線圈電流反向。線圈兩端接至兩片半圓銅片（<b>換向器</b>，commutator），由固定的<b>電刷</b>（brush）壓接供電；線圈轉過死點時，兩片銅片恰好交換所接觸的電刷。</p>
      ${fx('τ = 2 · F · r · |cos θ|', 'c-tau2')}
      <canvas id="cv-dct" class="anim" style="height:150px" aria-label="扭力對角度"></canvas>
      ${res([['r-dir', '線圈電流方向', 'cos θ ≥ 0 為正向'], ['r-flip', '已換向次數', '每經過一次死點加 1']])}
      <ul class="simple small"><li>換向器上紅色的一片接 +，深色的一片接 −。</li><li>單匝線圈在死點的扭力仍為零；若恰好停在死點，將無法自行起動。</li></ul>` },
  { t: '多組線圈', e: 'Multiple Coils', html: () => `
      <p>實際馬達使用三組以上錯開排列的線圈，並配置相同片數的換向片。任何角度下都有線圈位於力臂較大的位置，扭力較平順，且不存在死點。</p>
      <canvas id="cv-dct" class="anim" style="height:150px" aria-label="單匝與三組線圈扭力比較"></canvas>
      <div class="legend-row"><span style="--c:#b8bfc8">單匝</span><span style="--c:${DCC.F}">三組線圈</span></div>
      ${res([['r-r1', '單匝：最低扭力', 'min |cos θ|'], ['r-r3', '三組：最低扭力', '三組中通電線圈 |cos| 之和 / 2 的最小值']])}
      <ul class="simple small"><li>發亮的線圈正在通電；正在換向的一組暫時斷電。</li><li>扭力以單匝最大值為 1（相對值）。</li></ul>` },
  { t: '反電動勢', e: 'Back-EMF', html: () => `
      <p>線圈在磁場中轉動時本身也會感應電壓，方向與電源相反，稱為<b>反電動勢</b>（back-EMF）。轉速越高，抵消的電壓越多，電流隨之減小。</p>
      ${fx('V = I · R + K<sub>e</sub> · ω', 'c-v')}
      ${fx('τ = K<sub>t</sub> · (I − I<sub>0</sub>)', 'c-t')}
      ${ctl('d-V', '電壓 V', 0, 12, 0.1)}${ctl('d-load', '負載扭力', 0, 100, 1)}
      ${gloss([['V', `${T('d-V', '電源電壓')}（supply voltage，V）。`], ['R', `電樞電阻（armature resistance，Ω）：${br.R} Ω（估計值）。`], ['K<sub>e</sub>、K<sub>t</sub>', `反電動勢常數與扭力常數（V·s/rad、N·m/A）：SI 單位下數值相同，${br.K}（估計值）。`], ['ω', '角速度（angular velocity，rad/s）。'], ['I<sub>0</sub>', '空載電流（no-load current，A）：克服軸承摩擦與鐵損所需的電流，不產生輸出扭力；0.08 A（估計值）。']])}
      ${res([['r-rpm', '轉速', 'ω = (V − IR) / K<sub>e</sub>'], ['r-I', '電流', 'I = τ / K<sub>t</sub> + I<sub>0</sub>'], ['r-pout', '輸出功率', 'τ · ω'], ['r-eff', '效率', 'τω / (V · I)']])}
      <canvas id="cv-dc" class="anim" style="height:180px" aria-label="轉速與扭力曲線"></canvas>
      <div class="legend-row"><span style="--c:#3b8fd6">轉速</span><span style="--c:#e5484d">電流</span><span style="--c:#46b450">效率</span><span style="--c:#ff7a1a">工作點</span></div>
      <ul class="simple small"><li>空載時轉速最高、電流最小。</li><li>堵轉（stall）時沒有反電動勢，電流最大，線圈最容易過熱。</li><li>數值為 12 V 小型有刷馬達的示意值（估計值）。</li></ul>
      <h3 class="refs-h">實際應用</h3>
      <p class="small">微型四旋翼（約 100 g 以下）多用空心杯有刷馬達，飛控直接調壓驅動，不需要電子調速器；較大的機體則改用無刷馬達（3.2）。</p>
      <div class="ph-row">${window.photoThumb ? window.photoThumb('motor-coreless', '微型四旋翼的空心杯有刷馬達') : ''}</div>` },
];
TYPES.brushed = {
  label: '有刷', num: '3.1',
  render() {
    const n = DC_STEPS.length, st = DC_STEPS[dc.step];
    info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">3.1 · 馬達原理</div><h2>有刷直流馬達</h2><p class="sub">最基本的電動機：磁場、電流、受力，加上換向器。</p>
      <div class="stepper" role="tablist">${DC_STEPS.map((s, k) => `<button type="button" role="tab" data-s="${k}" aria-selected="${k === dc.step}"><span>${k + 1}</span>${s.t}</button>`).join('')}</div></div>
      <div class="step-body"><div class="step-k">步驟 ${dc.step + 1}／${n}</div><h3>${st.t}</h3>${st.html()}</div>
      <div class="step-nav"><button type="button" class="tool-btn" id="dc-prev" ${dc.step ? '' : 'disabled'}>← 上一步</button>
      ${dc.step < n - 1 ? `<button type="button" class="tool-btn primary" id="dc-next">下一步：${DC_STEPS[dc.step + 1].t} →</button>` : `<button type="button" class="tool-btn primary" id="dc-next">下一節：3.2 無刷馬達 →</button>`}</div>`;
    window.ADV && window.ADV.layer(info, 'brushed', dc.step);
    info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => this.go(+b.dataset.s)));
    q('dc-prev').addEventListener('click', () => this.go(dc.step - 1));
    q('dc-next').addEventListener('click', () => dc.step < n - 1 ? this.go(dc.step + 1) : select('bldc'));
    const ui = { B: dc.B * 100, I: dc.I * 100, th: Math.round(dc.th * 180 / Math.PI) };
    bind([['dc-B', 'B'], ['dc-I', 'I'], ['dc-th', 'th']], ui, () => { dc.B = ui.B / 100; dc.I = ui.I / 100; dc.th = ui.th * Math.PI / 180; dc.free = false; dc.w = 0; this.update(); });
    bind([['d-V', 'V'], ['d-load', 'load']], br, () => this.update());
    const fb = q('dc-free'); if (fb) fb.addEventListener('click', () => { dc.free = true; dc.w = 0; if (Math.abs(dc.th - Math.PI / 2) < 0.05) dc.th = 0.3; });
    const rb = q('dc-reset'); if (rb) rb.addEventListener('click', () => { dc.free = false; dc.th = 0; dc.w = 0; const s = q('dc-th'); if (s) s.value = 0; this.update(); });
    bindTerms(); info.scrollTop = 0;
    this.update();
  },
  go(k) { dc.step = Math.max(0, Math.min(DC_STEPS.length - 1, k)); dc.free = false; dc.w = 0; if (dc.step === 1 || dc.step === 2) dc.th = 0; if (dc.I <= 0 && dc.step >= 3) dc.I = 1; this.render(); goShot(); },
  shot() { return { p: [0.55, 0.95, 2.15], t: [0, -0.17, 0] }; },
  calc() {
    const stall = br.K * br.V / br.R, tau = stall * br.load / 100, I = tau / br.K + 0.08, w = Math.max(0, (br.V - I * br.R) / br.K);
    return { stall, tau, I, w, rpm: w * 60 / (2 * Math.PI), pout: tau * w, pin: br.V * I };
  },
  update() {
    const k = dc.step, deg = v => (v * 180 / Math.PI);
    put('o-dc-B', Math.round(dc.B * 100) + '%'); put('o-dc-I', (dc.I > 0 ? '+' : '') + Math.round(dc.I * 100) + '%'); put('o-dc-th', fmt(deg(dc.th)) + '°');
    put('c-F', `= ${dc.B.toFixed(2)} · ${dc.I.toFixed(2)} · L → 每邊 <b>${(dc.B * Math.abs(dc.I)).toFixed(2)}</b>（相對值），方向 ${dc.I >= 0 ? '右邊向上、左邊向下' : '右邊向下、左邊向上'}`);
    const th = ((dc.th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    put('c-tau', `θ = ${fmt(deg(th))}° → τ ∝ cos θ = <b>${Math.cos(th).toFixed(2)}</b>${Math.abs(Math.cos(th)) < 0.05 ? '（死點）' : Math.cos(th) < 0 ? '（反向，往回拉）' : ''}`);
    put('c-tau2', `θ = ${fmt(deg(th))}° → |cos θ| = <b>${f1(th).toFixed(2)}</b>`);
    put('r-dir', Math.cos(th) >= 0 ? '正向' : '反向（已換向）'); put('r-flip', String(dc.flips));
    put('r-r1', '0（死點）'); put('r-r3', (Math.min(...Array.from({ length: 360 }, (_, i) => f3(i * Math.PI / 180))) / 1).toFixed(2) + '（無死點）');
    const cv = q('cv-dct');
    if (cv && cv.offsetParent) {
      const pts = [], pts3 = [];
      for (let i = 0; i <= 120; i++) { const a = i / 120 * 2 * Math.PI; pts.push([deg(a), k === 2 ? Math.cos(a) : f1(a)]); pts3.push([deg(a), f3(a)]); }
      const series = k === 4 ? [{ pts, c: '#b8bfc8', w: 1.5 }, { pts: pts3, c: DCC.F }, { dot: [deg(th), f3(th)], c: DCC.F }]
        : [{ pts, c: DCC.F }, { dot: [deg(th), k === 2 ? Math.cos(th) : f1(th)], c: DCC.F }];
      plot(cv, series, { x0: 0, x1: 360, y0: k === 2 ? -1 : 0, y1: 1.1, xl: '角度 θ：0 – 360°', fy: v => v.toFixed(1) });
    }
    if (k === 5) {
      const s = this.calc();
      put('o-d-V', br.V.toFixed(1) + ' V'); put('o-d-load', br.load + '%（堵轉的）');
      put('c-v', `${br.V.toFixed(1)} = ${s.I.toFixed(2)}·${br.R} + ${br.K}·${fmt(s.w)} rad/s`);
      put('c-t', `= ${br.K} · (${s.I.toFixed(2)} − 0.08) = <b>${fmt(s.tau * 1000, 1)} mN·m</b>`);
      put('r-rpm', fmt(s.rpm) + ' rpm'); put('r-I', s.I.toFixed(2) + ' A', s.I > 6); put('r-pout', s.pout.toFixed(1) + ' W'); put('r-eff', (s.pin ? s.pout / s.pin * 100 : 0).toFixed(0) + '%');
      const c2 = q('cv-dc');
      if (c2 && c2.offsetParent) {
        const pts = [], cur = [], eff = []; const wMax = br.V / br.K;
        for (let i = 0; i <= 50; i++) { const t = s.stall * i / 50, I = t / br.K + 0.08, w = Math.max(0, (br.V - I * br.R) / br.K);
          pts.push([t * 1000, w / (wMax || 1)]); cur.push([t * 1000, I / (br.V / br.R + 0.08)]); eff.push([t * 1000, br.V ? t * w / (br.V * I) : 0]); }
        plot(c2, [{ pts, c: '#3b8fd6' }, { pts: cur, c: '#e5484d' }, { pts: eff, c: '#46b450' }, { dot: [s.tau * 1000, s.w / (wMax || 1)], c: '#ff7a1a' }],
          { x0: 0, x1: Math.max(1, s.stall * 1000), y0: 0, y1: 1, xl: `扭力 0 – ${fmt(s.stall * 1000)} mN·m`, fy: v => (v * 100).toFixed(0) + '%' });
      }
    }
  },
  tick(dt) {
    const m = models.brushed, k = dc.step, slow = reduceMotion ? 0.3 : 1;
    // 顯示哪些部件
    m.rotor.visible = k >= 1; m.coil1.visible = k >= 1 && k <= 3; m.coil3.visible = k >= 4;
    m.comm1.forEach(c => c.mesh.visible = k === 3); m.comm3.forEach(c => c.mesh.visible = k >= 4);
    m.brushes.visible = k >= 3; m.arm.visible = k === 2;
    m.field.children.forEach(o => { if (o.material) o.material.opacity = o.geometry.type === 'CylinderGeometry' ? 0.18 + 0.4 * dc.B : 1; });
    // 轉子動態
    const prev = dc.th;
    if (k === 2 && dc.free) { const tq = 9 * dc.B * dc.I * Math.cos(dc.th) - 0.9 * dc.w; dc.w += tq * dt; dc.th += dc.w * dt; }
    else if (k === 3 || k === 4) { const f = k === 3 ? f1(dc.th) : f3(dc.th), tq = 9 * dc.B * Math.max(0.2, dc.I) * f - 2.4 * dc.w; dc.w += tq * dt * slow; dc.th += dc.w * dt * slow;
      if (k === 3 && dc.w < 0.05 && Math.abs(Math.cos(dc.th)) < 0.02) dc.th += 0.05; }
    else if (k === 5) { const s = this.calc(); dc.th += dt * Math.min(s.w, 1200) / 1200 * 9 * slow; }
    if (k === 1) dc.th = 0;
    if (k === 3 && Math.sign(Math.cos(prev)) !== Math.sign(Math.cos(dc.th))) dc.flips++;
    m.rotor.rotation.z = dc.th;
    // 電流符號（右邊那條導線的電流方向）
    const sgn = k === 1 || k === 2 ? dc.I : (Math.cos(dc.th) >= 0 ? 1 : -1) * Math.max(0.2, Math.abs(dc.I));
    // 電流小點
    const P = m.path, segL = []; let tot = 0; for (let i = 0; i < P.length - 1; i++) { const l = P[i].distanceTo(P[i + 1]); segL.push(l); tot += l; }
    m.dots.forEach(d => { d.userData.s = ((d.userData.s + sgn * dt * 0.35 * slow) % 1 + 1) % 1; let x = d.userData.s * tot, i = 0; while (i < segL.length - 1 && x > segL[i]) { x -= segL[i]; i++; }
      d.position.lerpVectors(P[i], P[i + 1], Math.min(1, x / segL[i])); d.visible = Math.abs(sgn) > 0.02;
      d.quaternion.setFromUnitVectors(UP, P[i + 1].clone().sub(P[i]).normalize().multiplyScalar(Math.sign(sgn) || 1)); });
    // 換向片：接 + 的亮紅
    m.comm1.forEach((c, i) => { const plus = (Math.cos(dc.th) >= 0) === (i === 0); c.mat.color.set(plus ? C.N : '#5b6573'); });
    m.comm3.forEach((c, i) => { const a = (((-dc.th - (i * 2 * Math.PI / 3 - Math.PI / 3)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), onP = a < 2 * Math.PI / 3;
      const b = (((Math.PI - dc.th - (i * 2 * Math.PI / 3 - Math.PI / 3)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), onN = b < 2 * Math.PI / 3; c.mat.color.set(onP ? C.N : onN ? '#5b6573' : C.copper); });
    // 三組線圈：通電的發亮
    m.coil3.children.forEach((grp, i) => { const c = Math.cos(dc.th + i * 2 * Math.PI / 3), on = Math.abs(c) > 0.25;
      grp.traverse(o => { if (o.material && o.material.isMeshToonMaterial) o.material.color.set(on ? DCC.I : DCC.wire); }); });
    // 受力箭頭：方向永遠上下
    m.forces.forEach(a => a.visible = false);
    const sideF = (i, x, y, s) => { const len = 0.26 * dc.B * Math.abs(s); if (len < 0.02) return; aim(m.forces[i], new THREE.Vector3(x, y, 0.16), new THREE.Vector3(0, Math.sign(s), 0), len); };
    if (k >= 1 && k <= 3) { const c = Math.cos(dc.th), s = Math.sin(dc.th); sideF(0, m.RC * c, m.RC * s, sgn); sideF(1, -m.RC * c, -m.RC * s, -sgn); }
    if (k === 4) for (let i = 0; i < 3; i++) { const a = dc.th + i * 2 * Math.PI / 3, c = Math.cos(a), on = Math.abs(c) > 0.25 ? Math.sign(c) : 0, r = m.RC * 0.92;
      sideF(2 * i, r * c, r * Math.sin(a), on); sideF(2 * i + 1, -r * c, -r * Math.sin(a), -on); }
    // 磁力線流動
    m.flow.forEach(c => { c.userData.off = (c.userData.off + dt * 0.25 * dc.B * slow) % 1; c.position.x = -0.34 + c.userData.off * 0.68; });
    if ((k === 2 && dc.free) || k === 3 || k === 4) { const s = q('dc-th'); if (s) s.value = Math.round(((dc.th * 180 / Math.PI) % 360 + 360) % 360 % 180); if ((m.t = (m.t || 0) + dt) > 0.08) { m.t = 0; this.update(); } }
  },
};
// ---------- 3) 伺服：循序漸進 4 步 ----------
// 參數（估計值）：馬達堵轉 15 mN·m、空載 12,000 rpm；齒輪效率 0.7。類比伺服每個 20 ms 輸入週期才更新一次驅動量。
const SVM = { tm: 0.015, n0: 12000, eta: 0.7 };
const sv = { step: 0, pw: 1500, kp: 6, load: 20, ratio: 270, rate: 50, angle: 0, hold: 0, tAcc: 0 };
const svHist = [];
const svCalc = () => { const tOut = SVM.tm * sv.ratio * SVM.eta, w0 = 360 * SVM.n0 / 60 / sv.ratio, K = sv.kp / 90, Ts = 1 / sv.rate, L = sv.load / 100;
  return { tOut, w0, K, Ts, L, g: Ts * w0 * K, ess: L / K, tgt: (sv.pw - 1500) / 1000 * 90 }; };
const SV_STEPS = [
  { t: '構造', e: 'Anatomy', s: '構造', shot: { p: [0.95, 0.9, 1.35], t: [0, 0.02, 0] }, html: () => `
    <p>伺服馬達（servo motor）是一個完整的位置控制系統：小型有刷直流馬達經多級減速齒輪帶動輸出軸，輸出軸同軸連接電位器（potentiometer）量測實際角度，控制電路比較目標角與實際角後驅動馬達。</p>
    <table class="steps"><tr><th>部件</th><th>功能</th></tr>
      <tr><td>直流馬達</td><td>提供轉動，高轉速、低扭力</td></tr>
      <tr><td>減速齒輪（gear train）</td><td>降低轉速、放大扭力</td></tr>
      <tr><td>電位器</td><td>輸出軸角度感測器，構成回授（feedback）</td></tr>
      <tr><td>控制電路</td><td>解讀 PWM 指令，依誤差驅動馬達正反轉</td></tr></table>
    <ul class="simple small"><li>無人機上的應用：相機雲台、可變傾角機構、投放機構；固定翼與直升機則用於舵面與螺距控制。</li><li>模型為 RC 舵機的剖開示意，僅畫兩級齒輪。</li><li class="adv-only">組成速記：伺服馬達 = 小直流馬達 + 減速齒輪 + 位置感測器（電位器）+ 控制電路。</li></ul>
    <div class="ph-row">${window.photoThumb ? window.photoThumb('motor-servo', '實物：伺服打開外殼') : ''}${window.photoThumb ? window.photoThumb('motor-servo-2', '微型伺服 SG90') : ''}</div>` },
  { t: '控制訊號', e: 'PWM Command Signal', s: '訊號', shot: { p: [0.55, 1.05, 1.15], t: [0.1, 0.08, 0] }, html: () => `
    <p>伺服以脈波寬度調變（pulse-width modulation, PWM）傳遞目標角度：每 20 ms（50 Hz）送出一個脈衝，脈衝的高電位時間決定角度，與佔空比（duty cycle）無關。</p>
    ${ctl('s-pw', '脈寬 t<sub>high</sub>', 500, 2500, 10)}
    <canvas id="cv-pwm" class="anim" style="height:130px" aria-label="PWM 波形"></canvas>
    ${fx(`θ<sub>目標</sub> = (${T('s-pw', 't<sub>high</sub>', '調整脈寬')} − 1500 µs) / 1000 µs · 90°`, 'c-ang')}
    ${gloss([['t<sub>high</sub>', `${T('s-pw', '脈寬')}（pulse width，µs）：1500 µs 為中立位置。`], ['θ<sub>目標</sub>', '目標角（commanded angle，°）：本例 500–2500 µs 對應 −90° 至 +90°。']])}
    <ul class="simple small"><li>不同廠牌的脈寬範圍與對應角度不同，常見為 1000–2000 µs。</li><li>無人機飛控以相同訊號格式輸出至伺服與電子調速器。</li></ul>` },
  { t: '閉迴路控制', e: 'Closed-Loop Proportional Control', s: '閉迴路', shot: { p: [1.1, 0.6, 1.35], t: [0.03, -0.02, 0] }, html: () => `
    <p>控制電路以比例控制（proportional control, P control）驅動馬達：誤差越大，驅動越強；角度到達後誤差為零，馬達停止。輸出軸承受負載時，必須保留一定誤差才能產生抵抗負載的扭力，此即穩態誤差（steady-state error）。</p>
    ${seg2('s-rate', [[50, '類比 50 Hz'], [330, '數位 330 Hz']], sv.rate)}
    ${ctl('s-pw', '脈寬 t<sub>high</sub>', 500, 2500, 10)}${ctl('s-kp', '比例增益 K<sub>p</sub>', 1, 40, 0.5)}${ctl('s-load', '負載扭力（佔堵轉扭力）', 0, 90, 1)}
    <canvas id="cv-sv" class="anim" style="height:150px" aria-label="角度響應"></canvas>
    <div class="legend-row"><span class="dash" style="--c:#9aa6b4">目標</span><span style="--c:#d9480f">實際</span></div>
    ${fx(`u = ${T('s-kp', 'K<sub>p</sub>', '調整增益')} · (θ<sub>目標</sub> − θ) / 90°`, 'c-p')}
    ${gloss([['u', '驅動量（duty command，−1 至 1）：馬達電壓佔電源電壓的比例。'], ['K<sub>p</sub>', `${T('s-kp', '比例增益')}（proportional gain，無因次）：誤差 90° 時的驅動量。`], ['θ', '實際角（measured angle，°）：電位器量得的輸出軸角度。'], ['T<sub>s</sub>', `更新週期（update period，s）：${T('s-rate', '類比伺服')}每個輸入脈衝更新一次（20 ms），數位伺服約 3 ms。`]])}
    ${res([['r-ess', '穩態誤差', 'e<sub>ss</sub> = 90° · τ<sub>L</sub> / (K<sub>p</sub> · τ<sub>stall</sub>)'], ['r-g', '迴路增益', 'T<sub>s</sub> · ω<sub>0</sub> · K<sub>p</sub> / 90°'], ['r-st', '響應', '迴路增益 < 1 單調；1–2 振盪後收斂；> 2 發散'], ['r-w0', '輸出最高角速度', 'ω<sub>0</sub> = 360° · n<sub>0</sub> / 60 / N']])}
    <ul class="simple small"><li>提高 K<sub>p</sub> 可縮小穩態誤差，但迴路增益超過 1 後出現過衝與抖動。</li><li>數位伺服更新頻率高，可使用較大的 K<sub>p</sub>，因此保持力（holding stiffness）較強。</li><li>模型忽略馬達電氣與機械時間常數（約數毫秒），只保留取樣延遲。</li></ul>` },
  { t: '減速齒輪', e: 'Gear Reduction', s: '齒輪', shot: { p: [-0.02, 1.6, 0.5], t: [-0.04, 0.05, 0.02] }, html: () => `
    <p>小型直流馬達轉速高、扭力小，經減速比 N 的齒輪組後，扭力放大約 N 倍（扣除齒輪損失），轉速降為 1/N。</p>
    ${fx(`τ<sub>out</sub> = τ<sub>m</sub> · ${T('s-ratio', 'N', '調整減速比')} · η，ω<sub>out</sub> = ω<sub>m</sub> / N`, 'c-g')}
    ${gloss([['N', `${T('s-ratio', '減速比')}（gear ratio，無因次）：馬達轉 N 圈，輸出軸轉 1 圈。`], ['τ<sub>m</sub>', `馬達堵轉扭力（motor stall torque，N·m）：${SVM.tm * 1000} mN·m（估計值）。`], ['η', `齒輪效率（gear efficiency，無因次）：${SVM.eta}（估計值）。`]])}
    ${ctl('s-ratio', '減速比 N', 20, 500, 5)}
    <canvas id="cv-ratio" style="height:140px" aria-label="減速比與輸出扭力、轉速的取捨"></canvas>
    <div class="legend-row"><span style="--c:#d9480f">輸出扭力</span><span style="--c:#3b8fd6">輸出轉速</span></div>
    ${res([['r-tout', '輸出堵轉扭力', 'τ<sub>m</sub> · N · η'], ['r-tq2', '換算 kg·cm', 'τ<sub>out</sub> / 9.81 × 100'], ['r-wout', '0→60° 時間', '60° / ω<sub>0</sub>'], ['r-w0b', '輸出最高角速度', '360° · n<sub>0</sub> / 60 / N']])}
    <ul class="simple small"><li>規格表常以「kg·cm」標示扭力，即 1 cm 力臂可舉起的質量。</li><li>模型兩級齒輪為 40:10 與 36:12（共 12:1），實際舵機約 4–5 級。</li></ul>
    <h3 class="refs-h">延伸閱讀</h3>
    <ul class="refs"><li>K. Ogata, <i>Modern Control Engineering</i>, 5th ed., Prentice Hall, 2010.</li><li>G. F. Franklin, J. D. Powell, M. L. Workman, <i>Digital Control of Dynamic Systems</i>, 3rd ed., Addison-Wesley, 1998.</li></ul>` },
];
TYPES.servo = {
  label: '伺服', num: '3.3',
  render() {
    const n = SV_STEPS.length, S = SV_STEPS[sv.step];
    info.innerHTML = stepsHTML('3.3','伺服馬達', '直流馬達、減速齒輪與電位器回授組成的位置控制系統', SV_STEPS, sv.step, '下一節：3.4 步進馬達 →');
    window.ADV && window.ADV.layer(info, 'servo', sv.step);
    wireSteps(this, sv, n, () => select('stepper'));
    bind([['s-pw', 'pw'], ['s-kp', 'kp'], ['s-load', 'load'], ['s-ratio', 'ratio']], sv, () => this.update());
    const sr = q('s-rate'); if (sr) sr.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; sv.rate = +b.dataset.v; sr.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); this.update(); });
    bindTerms(); info.scrollTop = 0; this.update();
  },
  go(k) { sv.step = Math.max(0, Math.min(SV_STEPS.length - 1, k)); this.render(); goShot(); },
  shot() { return SV_STEPS[sv.step].shot; },
  labels() { return sv.step === 0 ? [['直流馬達', [-0.24, -0.12, 0.12]], ['減速齒輪', [-0.08, 0.13, 0.17]], ['電位器（角度感測）', [0.13, -0.16, 0.1]], ['輸出臂', [0.3, 0.24, 0.02]]] : []; },
  update() {
    const s = svCalc();
    put('o-s-pw', sv.pw + ' µs'); put('o-s-kp', sv.kp.toFixed(1)); put('o-s-load', sv.load + '%'); put('o-s-ratio', sv.ratio + ' : 1');
    put('c-p', `= ${sv.kp} · (${s.tgt.toFixed(0)}° − ${sv.angle.toFixed(1)}°) / 90° = <b>${Math.max(-1, Math.min(1, s.K * (s.tgt - sv.angle))).toFixed(2)}</b>`);
    put('c-ang', `= (${sv.pw} − 1500) / 1000 · 90° = <b>${s.tgt.toFixed(0)}°</b>`);
    put('r-ess', s.L ? fmt(Math.min(s.ess, 180), 1) + '°' : '0°', s.ess > 10); put('r-g', s.g.toFixed(2), s.g > 1);
    put('r-st', s.g < 1 ? '單調趨近' : s.g < 2 ? '振盪後收斂' : '發散（抖動）', s.g >= 1); put('r-w0', fmt(s.w0) + ' °/s');
    put('c-g', `= ${SVM.tm * 1000} mN·m · ${sv.ratio} · ${SVM.eta} = <b>${s.tOut.toFixed(2)} N·m</b>`);
    put('r-tout', s.tOut.toFixed(2) + ' N·m'); put('r-tq2', (s.tOut / 9.81 * 100).toFixed(1) + ' kg·cm'); put('r-wout', (60 / s.w0).toFixed(2) + ' s'); put('r-w0b', fmt(s.w0) + ' °/s');
    // 12/11：減速比取捨小圖：橫軸 N，橘線輸出扭力（∝ N）、藍線輸出轉速（∝ 1/N），圓點為目前 N（縱軸以滑桿範圍的最大值為 100%）
    const cr = q('cv-ratio'); if (cr && cr.offsetParent) { const a = [], b = []; for (let N = 20; N <= 500; N += 5) { a.push([N, N / 500]); b.push([N, 20 / N]); }
      plot(cr, [{ pts: a, c: '#d9480f' }, { pts: b, c: '#3b8fd6' }, { dot: [sv.ratio, sv.ratio / 500], c: '#d9480f' }, { dot: [sv.ratio, 20 / sv.ratio], c: '#3b8fd6' }], { x0: 20, x1: 500, y0: 0, y1: 1, xl: '減速比 N：20 → 500', fy: v => v ? '最大' : '0', L: 34 }); }
    const cp = q('cv-pwm');
    if (cp && cp.offsetParent) { const c = prep(cp); if (c) { const { g, w, h, ink, muted } = c, L = 10, R = w - 10, X = us => L + us / 40000 * (R - L), top = 24, bot = h - 26;
      g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(L, bot);
      for (const s0 of [0, 20000]) { g.lineTo(X(s0), bot); g.lineTo(X(s0), top); g.lineTo(X(s0 + sv.pw), top); g.lineTo(X(s0 + sv.pw), bot); }
      g.lineTo(R, bot); g.stroke(); g.fillStyle = ink; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(sv.pw + ' µs', X(sv.pw) + 4, top + 10);
      g.fillStyle = muted; g.textAlign = 'center'; g.fillText('0', X(0) + 4, h - 8); g.fillText('20 ms', X(20000), h - 8); g.fillText('40 ms', X(40000) - 14, h - 8); } }
  },
  tick(dt) {
    const m = models.servo, s = svCalc(), prev = sv.angle;
    // 取樣保持：每 T_s 依誤差更新一次驅動量，期間馬達以 ω = ω0 (u − 負載) 轉動
    const h = 1 / 600; let left = Math.min(dt, 0.05) * (reduceMotion ? 0.5 : 1);
    while (left > 0) { const d = Math.min(h, left); left -= d; sv.tAcc += d;
      if (sv.tAcc >= s.Ts) { sv.tAcc -= s.Ts; sv.hold = Math.max(-1, Math.min(1, s.K * (s.tgt - sv.angle))); }
      const w = s.w0 * (sv.hold - s.L);
      sv.angle = Math.max(-120, Math.min(120, sv.angle + w * d)); }
    const dA = (sv.angle - prev) * Math.PI / 180;
    m.out.rotation.y = -sv.angle * Math.PI / 180;
    // 齒輪：模型兩級 40:10、36:12 → 輸出 1、中間軸 3、馬達小齒輪 12
    const r = [12, -3, -3, 1]; m.gears.forEach((gr, i) => { gr.grp.rotation.y -= dA * r[i]; });
    svHist.push([performance.now() / 1000, s.tgt, sv.angle]); while (svHist.length && svHist[0][0] < performance.now() / 1000 - 3) svHist.shift();
    if ((m.t = (m.t || 0) + dt) > 0.06) { m.t = 0;
      const cv = q('cv-sv'); if (cv && cv.offsetParent && svHist.length > 2) { const t0 = svHist[svHist.length - 1][0] - 3;
        plot(cv, [{ pts: svHist.map(r => [r[0] - t0, r[1]]), c: '#9aa6b4', dash: [4, 3] }, { pts: svHist.map(r => [r[0] - t0, r[2]]), c: '#d9480f' }], { x0: 0, x1: 3, y0: -100, y1: 100, xl: '近 3 秒', fy: v => v + '°' }); }
      put('c-p', `= ${sv.kp} · (${s.tgt.toFixed(0)}° − ${sv.angle.toFixed(1)}°) / 90° = <b>${sv.hold.toFixed(2)}</b>`); }
  },
};

// ---------- 4) 步進：循序漸進 4 步 ----------
// 規格（以常見 NEMA 17 為例，估計值）：保持扭力 0.40 N·m、額定電流 1.7 A、相電阻 1.5 Ω、相電感 2.8 mH
const STM = { hold: 0.40, I: 1.7, R: 1.5, L: 0.0028 };
const st = { step: 0, mode: 1, rate: 200, load: 30, V: 24, paused: false };
const stCalc = () => { const sa = 1.8 / st.mode, rpm = st.rate * 1.8 / 6, fe = st.rate / 4, Z = Math.hypot(STM.R, 2 * Math.PI * fe * STM.L), I = Math.min(STM.I, st.V / Z),
  avail = STM.hold * I / STM.I, load = STM.hold * st.load / 100;
  return { sa, rpm, fe, Z, I, avail, load, slip: load > avail, inc: STM.hold * Math.sin(Math.PI / 2 / st.mode), pulse: st.rate * st.mode }; };
const tauAt = (rpm, V) => { const fe = rpm * 6 / 1.8 / 4; return STM.hold * Math.min(STM.I, V / Math.hypot(STM.R, 2 * Math.PI * fe * STM.L)) / STM.I; };
const ST_STEPS = [
  { t: '構造', e: 'Hybrid Stepper Anatomy', s: '構造', shot: { p: [0.95, 1.05, 1.25], t: [0, 0, 0] }, html: () => `
    <p>混合式步進馬達（hybrid stepper motor）的定子有 8 個磁極，分屬 A、B 兩相；轉子由軸向充磁的永久磁鐵夾在兩片齒盤之間，每片 50 齒，兩片錯開半個齒距，一片為 N、一片為 S。</p>
    ${fx('θ<sub>s</sub> = 360° / (2 · m · N<sub>r</sub>)', 'c-sa0')}
    ${gloss([['θ<sub>s</sub>', '步距角（step angle，°）：每一個全步轉動的角度。'], ['m', '相數（number of phases，無因次）：本例為 2。'], ['N<sub>r</sub>', '轉子齒數（rotor teeth，無因次）：本例為 50。']])}
    <ul class="simple small"><li>每次切換線圈電流，轉子就轉到磁阻最小（齒對齒）的下一個位置。</li><li>不需要位置感測器即可依步數得知轉角，屬開迴路（open-loop）定位。</li><li>上方齒盤為 N、下方為 S，兩片錯開半個齒距（3.6°）。</li><li>相差 90° 的兩個 A 相極（12.5 個齒距）恰好錯開半齒，因此一極吸 N 齒盤、另一極吸 S 齒盤。</li></ul>
    <div class="ph-row">${window.photoThumb ? window.photoThumb('motor-stepper', '實物：NEMA 17 步進馬達') : ''}${window.photoThumb ? window.photoThumb('motor-stepper-2', '轉子的細齒') : ''}${window.photoThumb ? window.photoThumb('motor-stepper-4', '驅動器與控制板') : ''}</div>` },
  { t: '全步相序', e: 'Full-Step Sequence', s: '全步', shot: { top: true, r: 0.42, t: [0, 0, 0] }, html: () => `
    <p>依 A+ → B+ → A− → B− 的順序輪流通電，定子磁場每次轉 90° 電氣角，轉子前進一個全步（1.8°）。四步為一個電氣週期，等於轉子前進一個齒距（7.2°）。</p>
    ${PLAY_ST()}
    <table class="steps six" id="t-fs"><tr><th>步</th><th>A 相</th><th>B 相</th><th>電氣角</th></tr>
      <tr data-k="0"><td>1</td><td>+</td><td>0</td><td>0°</td></tr><tr data-k="1"><td>2</td><td>0</td><td>+</td><td>90°</td></tr>
      <tr data-k="2"><td>3</td><td>−</td><td>0</td><td>180°</td></tr><tr data-k="3"><td>4</td><td>0</td><td>−</td><td>270°</td></tr></table>
    ${ctl('t-rate', '步進頻率（全步）', 0, 400, 5)}
    ${fx(`n = ${T('t-rate', 'f<sub>s</sub>', '調整步進頻率')} · θ<sub>s</sub> / 6`, 'c-rpm')}
    ${gloss([['f<sub>s</sub>', `${T('t-rate', '步進頻率')}（step rate，steps/s）：每秒的全步數。`], ['n', '轉速（rotational speed，rpm）。']])}
    <ul class="simple small"><li>極面紅色為 N、藍色為 S；線圈橘色為 A 相、綠色為 B 相，未通電者變淡。</li><li>俯視可見：與上方 N 齒盤對齊的是 S 極的極面小齒。</li><li>實際驅動器多讓兩相同時通電，扭力比單相通電大約四成，停的位置錯開半步。</li><li class="adv-only">兩相同時通電的順序為 A+B+ → B+A− …；兩相磁場互相垂直，合成扭力約為單相的 √2 ≈ 1.41 倍。</li></ul>` },
  { t: '半步與微步', e: 'Half-Stepping & Microstepping', s: '微步', shot: { top: true, r: 0.42, t: [0, 0, 0] }, html: () => `
    <p>讓兩相電流依正弦、餘弦比例分配，合成磁場即可停在兩個全步之間。每個全步細分為 m 個微步（microstep），轉動更平順、振動與噪音更小。</p>
    <div class="seg seg3" id="st-mode"><button type="button" data-m="1">全步</button><button type="button" data-m="2">半步</button><button type="button" data-m="16">1/16 微步</button></div>
    <canvas id="cv-ph" class="anim" style="height:120px" aria-label="線圈電流"></canvas>
    <div class="legend-row"><span style="--c:#e5484d">I<sub>A</sub></span><span style="--c:#3b8fd6">I<sub>B</sub></span></div>
    ${fx('I<sub>A</sub> = I cos θ<sub>e</sub>，I<sub>B</sub> = I sin θ<sub>e</sub>', 'c-seq')}
    ${fx('τ<sub>inc</sub> = τ<sub>hold</sub> · sin(90° / m)', 'c-inc')}
    ${gloss([['m', `${T('st-mode', '細分數', '切換細分')}（microstep division，無因次）：全步 1、半步 2、1/16 微步 16。`], ['θ<sub>e</sub>', '電氣角（electrical angle，°）：每個全步 90°。'], ['τ<sub>inc</sub>', '增量扭力（incremental torque，N·m）：轉子從上一個微步移到下一個微步時，可克服的最大負載。']])}
    ${res([['r-sa', '步距角', '1.8° / m'], ['r-spr', '每圈步數', '200 · m'], ['r-inc', '增量扭力', 'τ<sub>hold</sub> · sin(90° / m)'], ['r-res', 'GT2 皮帶每步', '20 齒 × 2 mm / (200 · m)']])}
    <ul class="simple small"><li>細分越多，解析度越高，但每一微步的增量扭力越小：負載稍大時轉子會落後，實際定位精度不隨細分無限提升。</li></ul>` },
  { t: '轉速與失步', e: 'Pull-Out Torque & Missed Steps', s: '失步', shot: { p: [0.95, 1.05, 1.25], t: [0, 0, 0] }, html: () => `
    <p>轉速越高，每一步的時間越短；線圈電感使電流來不及升到額定值，可用扭力隨之下降。負載扭力超過該轉速的可用扭力（pull-out torque）時，轉子跟不上磁場，發生失步（missed steps），而開迴路控制無從察覺。</p>
    <div class="seg" id="t-V" role="group" style="grid-template-columns:repeat(2,1fr)"><button type="button" data-v="12">電源 12 V</button><button type="button" data-v="24">電源 24 V</button></div>
    ${ctl('t-rate2', '步進頻率（全步）', 0, 5000, 10)}${ctl('t-load', '負載扭力', 0, 100, 1)}
    <canvas id="cv-tn" class="anim" style="height:170px" aria-label="扭力對轉速"></canvas>
    <div class="legend-row"><span style="--c:#3b8fd6">可用扭力</span><span class="dash" style="--c:#e5484d">負載</span><span style="--c:#ff7a1a">工作點</span></div>
    ${fx(`I = min(I<sub>r</sub>, ${T('t-V', 'V', '切換電源電壓')} / √(R² + (2π f<sub>e</sub> L)²))`, 'c-iz')}
    ${fx('τ = τ<sub>hold</sub> · I / I<sub>r</sub>', 'c-tn')}
    ${gloss([['f<sub>e</sub>', '電氣頻率（electrical frequency，Hz）：步進頻率 / 4。'], ['R、L', `相電阻（phase resistance）${STM.R} Ω、相電感（phase inductance）${STM.L * 1000} mH（估計值）。`], ['I<sub>r</sub>', `額定相電流（rated current，A）：${STM.I} A，由驅動器限流。`], ['τ<sub>hold</sub>', `保持扭力（holding torque，N·m）：${STM.hold} N·m（估計值）。`]])}
    ${res([['r-rpm2', '轉速', 'f<sub>s</sub> · 1.8° / 6'], ['r-I', '可達電流', 'min(I<sub>r</sub>, V / |Z|)'], ['r-avail', '可用扭力', 'τ<sub>hold</sub> · I / I<sub>r</sub>'], ['r-state', '狀態', '負載 > 可用扭力 → 失步']])}
    <ul class="simple small"><li>提高電源電壓可讓電流更快建立，高速扭力因此提升；這是 3D 列印機常用 24 V 的原因之一。</li><li>此模型忽略反電動勢與驅動器的電流衰減模式，實際高速扭力更低（估計值）。</li></ul>
    <h3 class="refs-h">延伸閱讀</h3>
    <ul class="refs"><li>T. Kenjo, A. Sugawara, <i>Stepping Motors and Their Microprocessor Controls</i>, 2nd ed., Oxford, 1994.</li><li>P. P. Acarnley, <i>Stepping Motors: A Guide to Theory and Practice</i>, 4th ed., IET, 2002.</li></ul>` },
];
const PLAY_ST = () => `<div class="ctl-row"><button type="button" class="tool-btn" id="t-pause" aria-pressed="${st.paused}">${st.paused ? '播放' : '暫停'}</button><button type="button" class="tool-btn" id="t-one">下一步</button></div>`;
TYPES.stepper = {
  label: '步進', num: '3.4',
  render() {
    const n = ST_STEPS.length;
    if (st.step === 1) st.mode = 1;
    if (st.step === 3 && st.rate <= 400) st.rate = 4000; if (st.step === 1 && st.rate > 400) st.rate = 200;
    info.innerHTML = stepsHTML('3.4','步進馬達', '兩相線圈依序通電，轉子逐步轉動；不需回授即可依步數定位', ST_STEPS, st.step, '下一節：四種馬達比較 →');
    window.ADV && window.ADV.layer(info, 'stepper', st.step);
    wireSteps(this, st, n, () => select('compare'));
    bind([['t-rate', 'rate'], ['t-rate2', 'rate'], ['t-load', 'load']], st, () => this.update());
    info.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { st.mode = +b.dataset.m; this.update(); }));
    const tv = q('t-V'); if (tv) tv.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; st.V = +b.dataset.v; this.update(); });
    const pb = q('t-pause'); if (pb) pb.addEventListener('click', e => { st.paused = !st.paused; e.currentTarget.setAttribute('aria-pressed', st.paused); e.currentTarget.textContent = st.paused ? '播放' : '暫停'; });
    const ob = q('t-one'); if (ob) ob.addEventListener('click', () => { st.paused = true; const b = q('t-pause'); if (b) { b.setAttribute('aria-pressed', true); b.textContent = '播放'; } const m = models.stepper; m.phase = Math.floor(m.phase + 1e-6) + 1; });
    bindTerms(); info.scrollTop = 0; this.update();
  },
  go(k) { st.step = Math.max(0, Math.min(ST_STEPS.length - 1, k)); this.render(); goShot(); },
  shot() { return ST_STEPS[st.step].shot; },
  labels() { const P = (r, a, y) => [r * Math.cos(a), y, -r * Math.sin(a)]; return st.step === 0 ? [['A 相線圈', P(0.24, -Math.PI / 2, 0.16)], ['B 相線圈', P(0.24, -Math.PI / 4, 0.16)], ['轉子 N 齒盤', P(0.12, -2.4, 0.14)], ['定子', P(0.3, -1.1, 0.13)]] : []; },
  update() {
    const s = stCalc();
    info.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === st.mode));
    info.querySelectorAll('#t-V [data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === st.V));
    put('o-t-rate', st.rate + ' 步/s'); put('o-t-rate2', fmt(st.rate) + ' 步/s · ' + fmt(s.rpm) + ' rpm'); put('o-t-load', fmt(s.load * 1000) + ' mN·m');
    put('c-sa0', `= 360° / (2 · 2 · 50) = <b>1.8°</b>，每圈 200 步`);
    put('c-rpm', `= ${st.rate} · 1.8 / 6 = <b>${fmt(s.rpm, 1)} rpm</b>`);
    put('c-seq', st.mode === 1 ? '全步：θ<sub>e</sub> 每步 90°，兩相輪流 ±I' : st.mode === 2 ? '半步：θ<sub>e</sub> 每步 45°，單相、雙相交替通電' : '1/16 微步：θ<sub>e</sub> 每步 5.625°，電流近似正弦');
    put('c-inc', `= ${STM.hold} · sin(90° / ${st.mode}) = <b>${fmt(s.inc * 1000)} mN·m</b>`);
    put('r-sa', s.sa.toFixed(3) + '°'); put('r-spr', fmt(200 * st.mode)); put('r-inc', fmt(s.inc * 1000) + ' mN·m'); put('r-res', (40 / (200 * st.mode)).toFixed(3) + ' mm');
    put('c-iz', `f<sub>e</sub> = ${fmt(s.fe)} Hz，|Z| = ${s.Z.toFixed(2)} Ω → <b>I = ${s.I.toFixed(2)} A</b>`);
    put('c-tn', `= ${STM.hold} · ${s.I.toFixed(2)} / ${STM.I} = <b>${fmt(s.avail * 1000)} mN·m</b>`);
    put('r-rpm2', fmt(s.rpm) + ' rpm'); put('r-I', s.I.toFixed(2) + ' A'); put('r-avail', fmt(s.avail * 1000) + ' mN·m'); put('r-state', s.slip ? '失步' : '正常', s.slip);
    const cv = q('cv-tn');
    if (cv && cv.offsetParent) { const pts = []; for (let n = 0; n <= 1500; n += 10) pts.push([n, tauAt(n, st.V) * 1000]);
      const other = []; for (let n = 0; n <= 1500; n += 10) other.push([n, tauAt(n, st.V === 24 ? 12 : 24) * 1000]);
      plot(cv, [{ pts: other, c: '#b8bfc8', w: 1.2 }, { pts, c: '#3b8fd6' }, { pts: [[0, s.load * 1000], [1500, s.load * 1000]], c: '#e5484d', dash: [4, 3], w: 1.5 }, { dot: [Math.min(1500, s.rpm), s.avail * 1000], c: s.slip ? '#e5484d' : '#ff7a1a' }],
        { x0: 0, x1: 1500, y0: 0, y1: 420, xl: `0 – 1500 rpm · 灰線 = ${st.V === 24 ? 12 : 24} V`, fy: v => v.toFixed(0) + ' mN·m', L: 58 }); }
  },
  tick(dt) {
    const m = models.stepper, s = stCalc();
    const vis = Math.min(st.rate, 240) * (reduceMotion ? 0.3 : 1);     // 動畫最多每秒 240 全步，避免殘影
    if (s.slip && st.step === 3) m.phase += Math.sin(performance.now() / 30) * 0.02;   // 失步：原地抖動
    else if (!st.paused) m.phase += vis * dt * st.mode;
    const th = st.mode === 16 ? m.phase / st.mode * Math.PI / 2 : Math.floor(m.phase + 1e-6) / st.mode * Math.PI / 2;
    const IA = Math.cos(th), IB = Math.sin(th);
    m.rotor.rotation.y = m.P / 2 + th / (2 * Math.PI) * m.P;          // θr = p/2 + θe/(2π)·p（見模型註解）
    m.poles.forEach(p => { const I = (p.ph === 'A' ? IA : IB) * p.sign, on = Math.abs(I) > 0.15;
      dim(p.fmat, I > 0 ? C.N : C.S, on, 0.85); dim(p.cmat, p.base, on, 0.8); });
    const k4 = ((Math.round(th / (Math.PI / 2)) % 4) + 4) % 4; info.querySelectorAll('#t-fs tr[data-k]').forEach(r => r.classList.toggle('on', +r.dataset.k === k4));
    if ((m.t = (m.t || 0) + dt) > 0.08) { m.t = 0;
      const cv = q('cv-ph'); if (cv && cv.offsetParent) { const pa = [], pb = [];
        for (let i = 0; i <= 160; i++) { const ph = (m.phase - 4 * st.mode) + i / 160 * 4 * st.mode; const t2 = st.mode === 16 ? ph / st.mode * Math.PI / 2 : Math.floor(ph) / st.mode * Math.PI / 2;
          pa.push([i, Math.cos(t2)]); pb.push([i, Math.sin(t2)]); }
        plot(cv, [{ pts: pa, c: '#e5484d' }, { pts: pb, c: '#3b8fd6' }], { x0: 0, x1: 160, y0: -1.1, y1: 1.1, xl: '近 4 個全步', fy: v => v.toFixed(0) }); } }
  },
};

// ---------- 比較 ----------
TYPES.compare = {
  label: '比較', num: '',
  render() {
    info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">3 · 馬達原理 · 總覽</div><h2>四種馬達比較</h2><p class="sub">依需求選擇：轉速與效率、角度，或開迴路定位。</p></div>
      <div class="pages"><div class="ph-row">${window.photoThumb ? window.photoThumb('motor-coreless', '有刷（空心杯）') : ''}${window.photoThumb ? window.photoThumb('motor-outrunner', '無刷（外轉子）') : ''}${window.photoThumb ? window.photoThumb('motor-servo', '伺服') : ''}${window.photoThumb ? window.photoThumb('motor-stepper', '步進') : ''}</div><table class="steps cmp">
        <tr><th></th><th>有刷直流</th><th>無刷直流</th><th>伺服</th><th>步進</th></tr>
        <tr><td>控制輸入</td><td>直流電壓</td><td>三相電流（電子調速器）</td><td>PWM 脈寬</td><td>步進脈衝</td></tr>
        <tr><td>位置回授</td><td>無</td><td>反電動勢或霍爾感測器</td><td>電位器</td><td>無（開迴路）</td></tr>
        <tr><td>優點</td><td>構造簡單、成本低</td><td>效率高、轉速高、壽命長</td><td>直接指定角度</td><td>低速扭力大、定位重複性高</td></tr>
        <tr><td>限制</td><td>電刷磨耗、火花</td><td>須搭配電子調速器</td><td>行程有限（常見 180°）</td><td>高速扭力下降、可能失步</td></tr>
        <tr><td>典型應用</td><td>玩具、雨刷</td><td>無人機、電動載具</td><td>雲台、舵面</td><td>3D 列印機、CNC</td></tr>
      </table>
      <p class="small">點選畫面下方的類型，可檢視各自的 3D 模型與逐步說明。</p></div>
      <div class="step-nav"><span></span><button type="button" class="tool-btn primary" data-goto="esc:0">下一節：4 電子調速器 →</button></div>`;
  },
  shot() { return TYPES[this.base || 'bldc'].shot(); },
  update() {}, tick(dt) { const b = TYPES[this.base || 'bldc']; if (b && b.tick) b.tick(dt); },
};

// ---------- 切換與鏡頭 ----------
let cur = null;
let XP = null;   // 爆炸圖（motor-explode.js），在工具列建立後初始化
// 鏡頭：每個小節、每個步驟一個預設視角；換步驟時平滑移過去，拖曳時取消
let tween = null;
function shotVec() {
  if (XP && XP.on) return XP.shot();
  const T = TYPES[cur], s = T && T.shot ? T.shot() : { p: [1.15, 0.95, 1.45], t: [0, 0.05, 0] };
  if (s.top) { // 俯視剖面：依畫面比例讓剖面卡剛好放得下，略微傾斜以看出是 3D 切面
    const t = Math.tan(camera.fov * Math.PI / 360), d = Math.max(s.r / t, s.r / (t * camera.aspect)) * 1.04, dir = new THREE.Vector3(0, 0.95, 0.31).normalize();
    return { p: dir.multiplyScalar(d), t: new THREE.Vector3(...s.t) };
  }
  return { p: new THREE.Vector3(...s.p), t: new THREE.Vector3(...s.t) };
}
function goShot(instant) {
  const v = shotVec();
  if (instant) { camera.position.copy(v.p); controls.target.copy(v.t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p: v.p, t: v.t, k: 0 };
}
controls.addEventListener('start', () => { tween = null; });
const VIEW = { brushed: [0.55, 0.95, 2.15, -0.17], compare: [1.15, 0.95, 1.45, 0.05] };
function select(type) {
  if (XP) XP.onSelect(type);
  if (type === 'compare') { for (const [k, m] of Object.entries(models)) m.group.visible = k === (cur && cur !== 'compare' ? cur : 'bldc'); }
  else for (const [k, m] of Object.entries(models)) m.group.visible = k === type;
  if (type !== 'compare') cur = type; else { TYPES.compare.base = cur && cur !== 'compare' ? cur : 'bldc'; cur = type; }
  try { localStorage.setItem('motor.type', type); } catch {}
  document.querySelectorAll('#mtypes [data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === type));
  const t = $('mtitle'); if (t) t.textContent = { bldc: '無刷馬達', brushed: '有刷馬達', servo: '伺服馬達', stepper: '步進馬達', compare: '四種馬達比較' }[type];
  TYPES[type].render();
  goShot(true);
  mleg.hidden = type !== 'brushed';
}
document.querySelectorAll('#mtypes [data-t]').forEach(b => b.addEventListener('click', () => select(b.dataset.t)));
const mleg = document.createElement('div'); mleg.className = 'mlegend';
mleg.innerHTML = `<span style="--c:${DCC.B}">磁場 B</span><span style="--c:${DCC.I}">電流 I</span><span style="--c:${DCC.F}">受力 F</span><span style="--c:${DCC.wire}">導線</span><span style="--c:#e03131">N 極／接 +</span><span style="--c:#1971c2">S 極</span>`;
stage.appendChild(mleg);
// 零件標籤（HTML，跟著 3D 位置）
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
function drawLabels() {
  const T = TYPES[cur], L = (XP && XP.on) ? [] : (T && T.labels ? T.labels() : []), w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || tween) { el.style.display = 'none'; return; }
    v.set(...it[1]).project(camera); if (v.z > 1) { el.style.display = 'none'; return; }
    el.style.display = ''; if (el.textContent !== it[0]) el.textContent = it[0]; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}
// 重設視角
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
// 爆炸圖：只在 3.2 無刷出現；開啟時隱藏剖面模型，右側改為零件表
XP = initExplode({ scene, camera, canvas, stage, info, tools, M, toon, C, RW, EM, extrude, sector, cyl, reduceMotion,
  canExplode: () => cur === 'bldc', busy: () => !!tween, goShot: () => goShot(),
  hideMain: h => { models.bldc.group.visible = !h && (cur === 'bldc' || (cur === 'compare' && TYPES.compare.base === 'bldc')); },
  restore: () => { if (cur === 'bldc') TYPES.bldc.render(); } });
// 學習順序：有刷 → 無刷 → 伺服 → 步進 → 比較
{ const box = $('mtypes'); ['brushed', 'bldc', 'servo', 'stepper', 'compare'].forEach((t, i) => { const b = box.querySelector(`[data-t="${t}"]`); if (b) { box.appendChild(b); if (i < 4) b.innerHTML = `<small>3.${i + 1} </small>${b.textContent}`; } }); }
let start = 'brushed'; try { start = localStorage.getItem('motor.type') || 'brushed'; } catch {}
select(TYPES[start] ? start : 'brushed');
// 從系統頁跳來：LINK.go('motor', { type, from, step })
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('motor'); if (!p) return;
  if (p.from) { const o = droneOps(); if (o) { bl.kv = o.kv; bl.cells = o.cells; } bl.ctx = p; } else bl.ctx = null;
  const ty = p.type || 'bldc', S = { bldc: [bl, BL_STEPS], brushed: [dc, DC_STEPS], servo: [sv, SV_STEPS], stepper: [st, ST_STEPS] }[ty];
  if (p.step != null && S) S[0].step = Math.max(0, Math.min(S[1].length - 1, p.step));
  if (ty === 'bldc') bl.mode = BL_STEPS[bl.step].mode;
  select(ty);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0)); takeLink();

function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); }
new ResizeObserver(resize).observe(stage); resize();
// 每個馬達小節左上都有「回到無人機」：開回無人機頁的馬達說明欄
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) window.LINK && window.LINK.go('drone', { open: 'motor:' + ((bl.ctx && bl.ctx.from) || 'M1') }); });
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  if (cur && TYPES[cur].tick) TYPES[cur].tick(dt);
  if (XP) XP.tick(dt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels();
});
