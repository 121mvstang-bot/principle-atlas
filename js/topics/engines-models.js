// 原理圖鑑｜引擎種類（#engines）的程序化 3D 模型：往復式（單缸／多缸、四行程／二行程）、蒸汽機、轉子引擎
// 每個模型：build(kit) → { group, update(θ, dt), setCut(on), rows（時序圖列）, phaseAt(row, θ), span（時序圖橫軸，度）, labels, cyl（多缸資料） }
// θ = 曲軸（偏心軸）轉角，rad，持續增加。尺寸為示意比例（同一套：曲柄半徑 0.42、連桿 1.45、缸徑 1.0），不是特定引擎的實際尺寸。
import * as THREE from 'three';
import { lookMat } from './lab-look.js?v=1320';

export const TAU = Math.PI * 2, DEG = Math.PI / 180;
// 行程顏色：和曳引機 2.1 相同（進氣、壓縮、動力、排氣）；蒸汽：進汽、膨脹、排汽
export const PH = { in: '#74c0fc', comp: '#4c6ef5', pow: '#ff6b35', ex: '#9aa1a9', scav: '#9cc3e0', st: '#f06595', exp: '#fcc2d7', sx: '#ced4da', idle: '#e9ecef' };
export const PH_NAME = { in: '進氣', comp: '壓縮', pow: '動力', ex: '排氣', scav: '掃氣', st: '進汽', exp: '膨脹', sx: '排汽' };

// 零件名稱與一句話說明（點選 3D 零件時顯示）：[中文, English, 說明]
export const PARTS = {
  piston: ['活塞', 'piston', '承受氣體壓力並在汽缸內往復運動，經活塞銷把力傳給連桿。'],
  rod: ['連桿', 'connecting rod', '把活塞的往復運動轉換成曲軸的旋轉運動。'],
  crank: ['曲軸', 'crankshaft', '曲柄銷偏離主軸頸，把連桿的推力變成扭矩；曲柄銷之間的夾角決定點火間隔。'],
  liner: ['汽缸', 'cylinder', '活塞往復運動的圓筒（此處剖開一半）。'],
  block: ['缸體', 'cylinder block', '包住各汽缸的鑄件，內有冷卻水套。'],
  head: ['汽缸蓋', 'cylinder head', '封住汽缸頂部，裝有氣門、火星塞與進排氣道（剖切時半透明）。'],
  vin: ['進氣門', 'intake valve', '進氣行程時打開，讓新鮮混合氣進入汽缸。'],
  vex: ['排氣門', 'exhaust valve', '排氣行程時打開，讓燃燒後的廢氣排出。'],
  cam: ['凸輪軸', 'camshaft', '以曲軸一半的轉速旋轉，凸輪把氣門頂開（雙頂置凸輪軸，DOHC）。'],
  plug: ['火星塞', 'spark plug', '在壓縮行程末段跳火，點燃混合氣。'],
  gas: ['汽缸內氣體', 'working gas', '顏色代表目前的行程：進氣、壓縮、動力、排氣。'],
  flywheel: ['飛輪', 'flywheel', '以轉動慣量儲存動能，讓兩次動力行程之間的轉速保持平穩。'],
  ccase: ['曲軸箱', 'crankcase', '包住曲軸的箱體，下方油底殼儲存機油（剖切時半透明）。'],
  inport: ['進氣道', 'intake port', '混合氣從這裡流向進氣門。'],
  export: ['排氣道', 'exhaust port', '廢氣從排氣門流出到排氣歧管。'],
  // 二行程
  ex2: ['排氣口', 'exhaust port', '開在汽缸壁上；活塞下行越過它時打開，廢氣衝出。'],
  tr2: ['掃氣道', 'transfer port', '把曲軸箱中預壓的混合氣送進汽缸，同時把廢氣推出（掃氣）。'],
  in2: ['進氣口', 'intake port', '活塞上行時裙部讓出此口，曲軸箱的負壓把混合氣吸入。'],
  cc2: ['曲軸箱（預壓室）', 'crankcase', '二行程的曲軸箱兼作泵：活塞上行時吸入混合氣，下行時把它壓縮。'],
  // 蒸汽機
  boiler: ['鍋爐', 'boiler', '燃料在汽缸外燃燒，把水加熱成高壓蒸汽；燃燒與做功分在兩處，所以稱外燃機。'],
  water: ['鍋爐水', 'boiler water', '被火管加熱沸騰；水面上方是蒸汽空間。'],
  tubes: ['火管', 'fire tubes', '爐膛的熱煙氣流經這些管子，把熱傳給周圍的水。'],
  firebox: ['爐膛', 'firebox', '燃燒煤或木材的地方。'],
  fire: ['火焰', 'flame', '燃燒發生在汽缸外面。'],
  chimney: ['煙囪', 'chimney', '排出燃燒後的煙氣。'],
  spipe: ['蒸汽管', 'steam pipe', '把鍋爐的高壓蒸汽送到汽門室。'],
  chest: ['汽門室', 'steam chest', '裝著滑閥，蒸汽在此分配到汽缸兩端（剖切時半透明）。'],
  slide: ['滑閥', 'slide valve', '由偏心輪帶動，輪流把蒸汽送到活塞兩側，並放出另一側的廢汽。'],
  scyl: ['汽缸', 'cylinder', '雙動式：活塞兩側輪流進汽。'],
  prod: ['活塞桿', 'piston rod', '連接活塞與十字頭，只做直線運動。'],
  xhead: ['十字頭', 'crosshead', '沿導軌直線滑動，承受連桿的側向力。'],
  guide: ['導軌', 'crosshead guide', '引導十字頭直線運動。'],
  ecc: ['偏心輪', 'eccentric', '裝在曲軸上的偏心圓盤，經偏心桿推動滑閥。'],
  exstack: ['排汽管', 'exhaust pipe', '做完功的低壓蒸汽由此排出。'],
  bed: ['機座', 'bed plate', '支撐曲軸軸承與汽缸。'],
  // 轉子
  housing: ['轉子殼體', 'rotor housing', '內面是外旋輪線（epitrochoid）曲面，轉子三個頂點始終貼著它。'],
  side: ['側殼', 'side housing', '夾住轉子兩側；本模型的進、排氣口開在殼體周邊（peripheral port）。'],
  rotor: ['轉子', 'rotor', '近似三角形，一邊繞偏心軸公轉、一邊以三分之一轉速自轉，三個面各自完成四個行程。'],
  apex: ['頂封', 'apex seal', '轉子頂點的密封片，把三個工作室隔開。'],
  eshaft: ['偏心軸', 'eccentric shaft', '轉子推動偏心部，帶動軸旋轉；轉子轉 1 圈，偏心軸轉 3 圈。'],
  ring: ['內齒圈', 'internal gear', '固定在轉子上，與固定齒輪嚙合（齒數比 3:2），只限定轉子相位，不傳遞動力。'],
  stat: ['固定齒輪', 'stationary gear', '固定在側殼上，不轉動。'],
  chamber: ['工作室', 'working chamber', '轉子面與殼體之間的空間；顏色代表目前的行程。'],
  rplug: ['火星塞', 'spark plug', '轉子引擎通常有前導、後隨兩支火星塞（leading / trailing）。'],
};

// ---------- 材質工具 ----------
export function makeKit() {
  const gradientMap = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
  const outlineMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `uniform float px; uniform vec2 res;
      void main() { vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 vn = normalize(normalMatrix * normal); vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
        clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip; }`,
    fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
    side: THREE.BackSide,
  });
  return { gradientMap, outlineMat };
}

// 每個模型一份「零件材質表」：同一種零件共用材質（點選時整組一起亮起）
function partKit(kit) {
  const mats = {};
  const mat = (pk, color, o = {}) => {
    const key = pk + '|' + color + (o.ghost ? '|g' : '') + (o.side ? '|d' : '');
    if (!mats[key]) { const m = lookMat(color, { side: o.side ? THREE.DoubleSide : THREE.FrontSide });
      if (o.ghost) { m.transparent = true; m.opacity = 1; m.userData.ghostable = true; }
      m.userData.pk = pk; mats[key] = m; }
    return mats[key];
  };
  // M：網格＋描邊；pk = 零件 key（PARTS）
  const M = (geom, pk, color, o = {}) => {
    const m = new THREE.Mesh(geom, o.material || mat(pk, color, o));
    m.userData.pk = pk; if (!o.ghost && o.outline !== false) m.castShadow = m.receiveShadow = true;
    if (o.outline !== false) { const ol = new THREE.Mesh(geom, kit.outlineMat); ol.raycast = () => {}; ol.userData.outline = true; m.add(ol); }
    return m;
  };
  return { mats, mat, M };
}

// 氣體：半亮的霧面材質，顏色不被環境光洗掉
const gasMat = (c, o = {}) => { const m = new THREE.MeshLambertMaterial({ color: c, ...o }); m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.6);\n#include <opaque_fragment>'); }; return m; };
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cylX = (r, len, seg = 24) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return g; };   // 軸沿 x
const cylZ = (r, len, seg = 24) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); return g; };   // 軸沿 z
const dirYZ = a => new THREE.Vector3(0, Math.cos(a), Math.sin(a));   // 曲軸（x 軸）截面內的方向：0 = 正上方
const mod = (a, m) => ((a % m) + m) % m;
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), 40, r, 10);
const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');

// 流動光點：沿曲線移動的小球（進氣、排氣、掃氣、蒸汽）
function flow(parent, crv, color, n = 7, r = 0.05) {
  const g = new THREE.SphereGeometry(r, 10, 8), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: true });
  const dots = Array.from({ length: n }, (_, i) => { const d = new THREE.Mesh(g, m); d.raycast = () => {}; d.userData.s = i / n; d.visible = false; parent.add(d); return d; });
  return { crv, dots, on: false, tick(dt, speed = 1) { for (const d of dots) { d.visible = this.on; if (!this.on) continue; d.userData.s = (d.userData.s + dt * 0.55 * speed) % 1; d.position.copy(crv.getPointAt(d.userData.s)); } } };
}

// 共用幾何常數（示意比例）
const G = { r: 0.42, L: 1.45, RB: 0.5, CH: 0.32, PH: 0.55, pitch: 1.2 };
G.tdc = G.r + G.L + G.CH;                  // 上死點時活塞頂高度（沿缸軸）
G.hb = G.tdc + 0.18;                       // 汽缸蓋底面
const slider = psi => G.r * Math.cos(psi) + Math.sqrt(G.L * G.L - (G.r * Math.sin(psi)) ** 2);   // 曲柄連桿：活塞銷到曲軸中心距離

// 四行程：c = 從「點火上死點」起算的曲軸角（0–720°）
function stroke4(c) { const d = c / DEG; return d < 180 ? 'pow' : d < 360 ? 'ex' : d < 540 ? 'in' : 'comp'; }
// 二行程：c = 0–360°；排氣口 105° 開、255° 關，掃氣道 125°–235°，進氣口（活塞裙部控制）300°–60°（估計值）
const T2 = { epo: 105, tpo: 125 };
function stroke2(c) { const d = c / DEG; return d < T2.epo ? 'pow' : d < T2.tpo ? 'ex' : d < 360 - T2.tpo ? 'scav' : d < 360 - T2.epo ? 'in' : 'comp'; }
const lift = (c, center, dur) => { let d = mod(c - center + Math.PI * 2, Math.PI * 4) - Math.PI * 2; d = Math.abs(d); return d < dur / 2 ? (1 + Math.cos(TAU * d / dur)) / 2 : 0; };

// ---------- 往復式引擎（單缸、直列、V 型、水平對臥；四行程或二行程） ----------
// spec.cyls：[{ n 缸號, x 缸軸位置（沿曲軸）, a 缸排角（0 = 正上方）, F 點火時的曲軸角（度）, pin 曲柄銷編號, px 曲柄銷中心 x }]
export function recip(kit, spec) {
  const P = partKit(kit), { M } = P, two = spec.stroke === 2;
  const group = new THREE.Group(), crankG = new THREE.Group(); group.add(crankG);
  const cyls = spec.cyls.map(c => ({ ...c, a: c.a * DEG, F: c.F * DEG }));
  const C = { steel: '#aeb8c3', crank: '#5b80bd', piston: '#bcc4cd', rod: '#4b9c8d', head: '#7f90a3', block: '#97a1ac', liner: '#46525f', cc: '#97a1ac', cam: '#c99a28', fly: '#66707c' };   // 和第 1–4 章同一種零件同一個顏色
  const xs = cyls.map(c => c.x), x0 = Math.min(...xs) - 0.75, x1 = Math.max(...xs) + 0.75;
  // 曲軸：主軸＋每個曲柄銷兩片曲柄臂（含配重）
  const main = M(cylX(0.15, x1 - x0 + 0.9), 'crank', C.crank); main.position.x = (x0 + x1) / 2 + 0.15; crankG.add(main);
  const pins = {};
  for (const c of cyls) { const phi = mod(c.a + c.F, TAU); (pins[c.pin] = pins[c.pin] || { px: c.px, phi, cs: [] }).cs.push(c);
    if (Math.abs(mod(pins[c.pin].phi - phi + Math.PI, TAU) - Math.PI) > 1e-3) console.warn('engines: 曲柄銷相位不一致', spec.id, c.n); }
  for (const k in pins) { const p = pins[k], len = p.cs.length > 1 ? 0.5 : 0.3, th = new THREE.Group(); th.rotation.x = p.phi; th.position.x = p.px; crankG.add(th);
    const pin = M(cylX(0.14, len + 0.04), 'crank', C.crank); pin.position.y = G.r; th.add(pin);
    for (const s of [-1, 1]) { const w = M(box(0.12, G.r + 0.42, 0.44), 'crank', C.crank); w.position.set(s * (len / 2 + 0.06), (G.r + 0.18 - 0.24) / 2, 0); th.add(w);
      const cw = M(box(0.12, 0.26, 0.78), 'crank', C.crank); cw.position.set(s * (len / 2 + 0.06), -0.34, 0); th.add(cw); } }
  // 飛輪（後端）
  const fly = M(cylX(1.0, 0.16, 48), 'flywheel', C.fly); fly.position.x = x1 + 0.35; crankG.add(fly);
  const mark = M(box(0.18, 0.3, 0.12), 'flywheel', '#fab005'); mark.position.set(x1 + 0.45, 0.78, 0); crankG.add(mark);
  const pul = M(cylX(0.36, 0.14, 32), 'crank', C.steel); pul.position.x = x0 - 0.15; crankG.add(pul);
  // 曲軸箱與油底殼（剖切時半透明）
  const boxer = cyls.some(c => Math.abs(Math.abs(c.a) - Math.PI / 2) < 0.01), vee = !boxer && cyls.some(c => Math.abs(c.a) > 0.01);
  const ccW = boxer ? 1.5 : vee ? 2.0 : 1.55, ccH = boxer ? 1.5 : 1.45, ccY = boxer ? 0 : -0.1;
  const ghosts = [];
  const cc = M(box(x1 - x0 + 0.1, ccH, ccW), two ? 'cc2' : 'ccase', C.cc, { ghost: true }); cc.position.set((x0 + x1) / 2, ccY, 0); group.add(cc); ghosts.push(cc);
  const pan = M(box(x1 - x0 - 0.1, 0.4, ccW * 0.8), two ? 'cc2' : 'ccase', C.cc, { ghost: true }); pan.position.set((x0 + x1) / 2, ccY - ccH / 2 - 0.2, 0); group.add(pan); ghosts.push(pan);
  const ccGas = two ? new THREE.Mesh(box(x1 - x0 - 0.05, ccH - 0.05, ccW - 0.05), new THREE.MeshBasicMaterial({ color: PH.in, transparent: true, opacity: 0.25, depthWrite: false })) : null;
  if (ccGas) { ccGas.position.copy(cc.position); ccGas.userData.pk = 'cc2'; group.add(ccGas); }

  const PHt = two ? 0.85 : G.PH;            // 二行程活塞較高（裙部要蓋住排氣口）
  const linerBot = two ? 0.86 : G.L - G.r + G.CH - PHt - 0.05, linerH = G.hb - linerBot;
  const units = [], flows = [], labels = [];
  for (const c of cyls) {
    const u = { c }, cg = new THREE.Group(); cg.position.x = c.x; cg.rotation.x = c.a; group.add(cg); u.g = cg;
    // 活塞（含活塞環、活塞銷）
    const pg = new THREE.Group(); cg.add(pg); u.piston = pg;
    const sk = M(new THREE.CylinderGeometry(G.RB - 0.02, G.RB - 0.02, PHt, 32), 'piston', C.piston); sk.position.y = G.CH - PHt / 2; pg.add(sk);
    for (const y of [G.CH - 0.08, G.CH - 0.16]) { const rg = M(new THREE.CylinderGeometry(G.RB - 0.012, G.RB - 0.012, 0.035, 32), 'piston', '#495057', { outline: false }); rg.position.y = y; pg.add(rg); }
    pg.add(M(cylX(0.08, 0.5), 'piston', C.steel));
    // 汽缸（剖切：半個缸套，開口隨鏡頭轉向）；缸體（不剖切時）
    const ln = M(new THREE.CylinderGeometry(G.RB + 0.03, G.RB + 0.03, linerH, 36, 1, true, Math.PI / 2, Math.PI), 'liner', C.liner, { side: true }); ln.position.y = linerBot + linerH / 2; cg.add(ln); u.liner = ln;
    const bw = Math.abs(c.a) > 0.01 && !boxer ? 1.0 : G.pitch;
    const blk = M(box(bw, G.hb - 0.55, 1.3), 'block', C.block); blk.position.y = (G.hb + 0.55) / 2; cg.add(blk); u.block = blk;
    // 汽缸蓋（剖切時半透明）
    const hd = M(box(bw * 0.98, 0.62, 1.3), 'head', C.head, { ghost: true }); hd.position.y = G.hb + 0.31; cg.add(hd); ghosts.push(hd);
    // 汽缸內氣體
    const gm = gasMat(PH.in); gm.userData.pk = 'gas';
    const gg = new THREE.CylinderGeometry(G.RB - 0.04, G.RB - 0.04, 1, 28); gg.translate(0, 0.5, 0);
    const gas = new THREE.Mesh(gg, gm); gas.userData.pk = 'gas'; cg.add(gas); u.gas = gas; u.gmat = gm;
    // 火星塞與火花
    const pl = M(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 12), 'plug', '#f1f3f5'); pl.position.set(0, G.hb + 0.37, 0); cg.add(pl);
    const nut = M(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 6), 'plug', '#868e96'); nut.position.set(0, G.hb + 0.62, 0); cg.add(nut);
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe066' })); sp.position.y = G.hb - 0.04; sp.raycast = () => {}; cg.add(sp); u.spark = sp;
    if (!two) {
      // 氣門（進氣 +z、排氣 −z）、雙頂置凸輪軸
      u.valves = [];
      for (const [k, z, col] of [['vin', 0.22, '#3f8fdc'], ['vex', -0.22, '#d0622f']]) {
        const vg = new THREE.Group(); vg.position.z = z; cg.add(vg);
        const st = M(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 10), k, col); st.position.y = G.hb + 0.27; vg.add(st);
        const dk = M(new THREE.CylinderGeometry(0.17, 0.09, 0.06, 24), k, col); dk.position.y = G.hb + 0.03; vg.add(dk);
        const spr = M(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12), k, '#adb5bd'); spr.position.y = G.hb + 0.42; vg.add(spr);
        u.valves.push(vg);
        const camG = new THREE.Group(); camG.position.set(0, G.hb + 0.62 + 0.06, z); cg.add(camG);
        camG.add(M(cylX(0.06, bw), 'cam', C.cam));
        const center = k === 'vin' ? 470 * DEG : 260 * DEG;   // 該氣門最大升程時的循環角
        const lobe = M(cylX(0.11, 0.14), 'cam', C.cam); const lp = Math.PI - (c.F + center) / 2;
        lobe.position.copy(dirYZ(lp).multiplyScalar(0.05)); camG.add(lobe); u[k === 'vin' ? 'camIn' : 'camEx'] = camG;
      }
      // 進、排氣道
      const ip = M(tube([[0, G.hb + 0.12, 0.25], [0, G.hb + 0.28, 0.55], [0, G.hb + 0.34, 1.05]], 0.1), 'inport', '#a5d8ff'); cg.add(ip);
      const ep = M(tube([[0, G.hb + 0.12, -0.25], [0, G.hb + 0.28, -0.55], [0, G.hb + 0.3, -1.05]], 0.1), 'export', '#868e96'); cg.add(ep);
      u.fin = flow(cg, curve([[0, G.hb + 0.34, 1.05], [0, G.hb + 0.28, 0.55], [0, G.hb + 0.1, 0.22], [0, G.hb - 0.25, 0.1]]), '#1971c2', cyls.length > 6 ? 4 : 6);
      u.fex = flow(cg, curve([[0, G.hb - 0.25, -0.1], [0, G.hb + 0.1, -0.22], [0, G.hb + 0.28, -0.55], [0, G.hb + 0.3, -1.05]]), '#495057', cyls.length > 6 ? 4 : 6);
      flows.push(u.fin, u.fex);
    } else {
      // 二行程：排氣口（−z）、進氣口（−z 下方，活塞裙部控制）、掃氣道（+z）
      const ye = slider(T2.epo * DEG) + G.CH, yb = G.L - G.r + G.CH, yt = slider(T2.tpo * DEG) + G.CH;
      const ex = M(tube([[0, (ye + yb) / 2, -0.45], [0, (ye + yb) / 2 - 0.05, -0.9], [0, (ye + yb) / 2 - 0.25, -1.5]], (ye - yb) / 2), 'ex2', '#868e96'); cg.add(ex);
      const inY = 1.02;
      const ip = M(tube([[0, inY, -0.45], [0, inY - 0.02, -0.9], [0, inY + 0.05, -1.5]], 0.07), 'in2', '#a5d8ff'); cg.add(ip);
      const trPts = [[0, 0.25, 0.62], [0, 0.7, 0.72], [0, yt - 0.1, 0.72], [0, (yt + yb) / 2, 0.48]];
      const tr = M(tube(trPts, 0.065), 'tr2', '#74c0fc'); cg.add(tr);
      u.fin = flow(cg, curve([[0, inY + 0.05, -1.5], [0, inY, -0.6], [0, 0.75, -0.3], [0, 0.35, 0]]), '#1971c2', 6);
      u.ftr = flow(cg, curve([[0, 0.25, 0.4], ...trPts.slice(1), [0, yt + 0.2, 0.1], [0, yt + 0.45, -0.1]]), '#1971c2', 7);
      u.fex = flow(cg, curve([[0, yt + 0.3, -0.1], [0, (ye + yb) / 2, -0.5], [0, (ye + yb) / 2 - 0.05, -0.9], [0, (ye + yb) / 2 - 0.25, -1.5]]), '#495057', 6);
      flows.push(u.fin, u.ftr, u.fex);
    }
    // 連桿（世界座標：曲柄銷 → 活塞銷）
    const rg = new THREE.Group(); group.add(rg); u.rod = rg; rg.position.x = c.x;
    const body = M(box(0.12, G.L - 0.3, 0.15), 'rod', C.rod); body.position.y = G.L / 2; rg.add(body);
    const be = M(cylX(0.2, 0.14), 'rod', C.rod); rg.add(be);
    const se = M(cylX(0.12, 0.13), 'rod', C.rod); se.position.y = G.L; rg.add(se);
    // 缸號標籤錨點
    const an = new THREE.Object3D(); an.position.y = G.hb + 1.05; cg.add(an); labels.push({ obj: an, text: String(c.n) });
    units.push(u);
  }
  // 剖切
  let cut = true;
  function setCut(on) { cut = on;
    for (const u of units) { u.block.visible = !on; u.liner.visible = on; u.gas.visible = on; }
    for (const g of ghosts) { g.material.opacity = on ? 0.16 : 1; g.material.depthWrite = !on; g.children.forEach(o => { o.visible = !on; }); g.userData.ghost = on; }
    if (ccGas) ccGas.visible = on;
  }
  const tmpC = new THREE.Color(), pc = new THREE.Color(PH.pow), pc2 = new THREE.Color('#ffc078');
  const cycle = two ? TAU : 2 * TAU;
  const camLocal = new THREE.Vector3();
  function update(th, dt, camera) {
    crankG.rotation.x = th;
    let ccFill = 0;
    for (const u of units) { const c = u.c;
      // 曲柄銷相位 φ = a + F；ψ（相對缸軸的曲柄角）= θ + φ − a
      const ps = th + mod(c.a + c.F, TAU) - c.a, sv = slider(ps);
      u.piston.position.y = sv;
      const crown = sv + G.CH; u.gas.position.y = crown; u.gas.scale.y = Math.max(0.02, G.hb - crown);
      const cyc = mod(th - c.F, cycle), ph = two ? stroke2(cyc) : stroke4(cyc);
      if (ph === 'pow') { tmpC.copy(pc).lerp(pc2, Math.min(1, cyc / (two ? T2.epo * DEG : Math.PI))); u.gmat.color.copy(tmpC); } else u.gmat.color.set(PH[ph]);
      const dd = cyc / DEG; u.spark.visible = cut && (dd > (two ? 350 : 710) || dd < 14);
      // 連桿
      const pinP = dirYZ(th + mod(c.a + c.F, TAU)).multiplyScalar(G.r), wr = dirYZ(c.a).multiplyScalar(sv);
      u.rod.position.set(c.x, pinP.y, pinP.z); u.rod.rotation.x = Math.atan2(wr.z - pinP.z, wr.y - pinP.y);
      if (!two) {
        u.valves[0].position.y = -0.1 * lift(cyc, 470 * DEG, 260 * DEG); u.valves[1].position.y = -0.1 * lift(cyc, 260 * DEG, 240 * DEG);
        u.camIn.rotation.x = u.camEx.rotation.x = th / 2;
        u.fin.on = cut && lift(cyc, 470 * DEG, 260 * DEG) > 0.15; u.fex.on = cut && lift(cyc, 260 * DEG, 240 * DEG) > 0.15;
      } else {
        u.fex.on = cut && dd > T2.epo && dd < 360 - T2.epo; u.ftr.on = cut && dd > T2.tpo && dd < 360 - T2.tpo; u.fin.on = cut && (dd > 300 || dd < 60);
        ccFill = Math.max(0, Math.cos(ps));   // 活塞越下方，曲軸箱裡的混合氣被壓得越密（示意）
      }
      // 半個缸套的開口轉向鏡頭
      if (cut && camera) { camLocal.copy(camera.position); u.g.worldToLocal(camLocal); u.liner.rotation.y = Math.atan2(camLocal.x, camLocal.z); }
    }
    if (ccGas) ccGas.material.opacity = 0.18 + 0.22 * (1 - ccFill);
    for (const f of flows) f.tick(dt, 1);
  }
  setCut(true);
  // 時序圖：每缸一列（依點火順序）
  const order = spec.order || cyls.map(c => c.n);
  const rows = order.map(n => ({ label: (two ? '' : '') + n, c: cyls.find(c => c.n === n) }));
  if (two) rows.push({ label: '曲軸箱', cc: true, c: cyls[0] });
  const phaseAt = (row, th) => { const cyc = mod(th - row.c.F, cycle), d = cyc / DEG;
    if (row.cc) return d > 300 || d < 60 ? 'in' : d < T2.tpo ? 'comp' : d < 360 - T2.tpo ? 'scav' : 'idle';
    return two ? stroke2(cyc) : stroke4(cyc); };
  const legend = two ? ['pow', 'ex', 'scav', 'comp', 'in'] : ['in', 'comp', 'pow', 'ex'];
  return { group, update, setCut, rows, phaseAt, span: two ? 360 : 720, labels: cyls.length > 1 ? labels : [], cyls, pins, legend,
    bounds: new THREE.Box3().setFromObject(group), mats: P.mats };
}

// ---------- 蒸汽機（單缸雙動式＋火管鍋爐） ----------
export function steam(kit) {
  const P = partKit(kit), { M } = P, group = new THREE.Group(), crankG = new THREE.Group(); group.add(crankG);
  const r = G.r, L = G.L, Lp = 1.4, R = 0.45, a = Math.PI / 2;   // 缸軸沿 +z
  const zc = L + Lp, z0 = zc - r - 0.22, z1 = zc + r + 0.22;     // 汽缸內部範圍
  const ghosts = [];
  // 機座、軸承座
  const bed = M(box(1.6, 0.18, 4.4), 'bed', '#4e5763'); bed.position.set(0.1, -1.44, 1.5); group.add(bed);
  for (const x of [-0.55, 0.45]) { const b = M(box(0.3, 1.28, 0.6), 'bed', '#4e5763'); b.position.set(x, -0.71, 0); group.add(b); }
  // 曲軸（單曲柄）、飛輪、偏心輪
  { const sh = M(cylX(0.15, 2.2), 'crank', '#5b80bd'); sh.position.x = 0.05; crankG.add(sh); }
  const th0 = new THREE.Group(); crankG.add(th0);
  const pin = M(cylX(0.13, 0.28), 'crank', '#5b80bd'); pin.position.y = r; th0.add(pin);
  for (const s of [-1, 1]) { const w = M(box(0.1, r + 0.4, 0.42), 'crank', '#5b80bd'); w.position.set(s * 0.19, (r + 0.18 - 0.22) / 2, 0); th0.add(w); }
  const fly = new THREE.Group(); fly.position.x = -0.95; crankG.add(fly);
  fly.add(M(new THREE.TorusGeometry(1.15, 0.1, 10, 64).rotateY(Math.PI / 2), 'flywheel', '#66707c'));
  fly.add(M(cylX(0.22, 0.2), 'flywheel', '#66707c'));
  for (let k = 0; k < 6; k++) { const sp = M(box(0.07, 1.1, 0.1), 'flywheel', '#66707c'); const g = new THREE.Group(); g.rotation.x = k * Math.PI / 3; sp.position.y = 0.6; g.add(sp); fly.add(g); }
  const ecc = M(cylX(0.24, 0.1), 'ecc', '#fab005'); ecc.position.set(-0.32, 0.12, 0); crankG.add(ecc);
  // 導軌、十字頭、活塞桿、活塞
  for (const y of [-0.24, 0.24]) { const gd = M(box(0.34, 0.06, 1.25), 'guide', '#adb5bd'); gd.position.set(0, y, (L - r + L + r) / 2); group.add(gd); }
  const xh = M(box(0.3, 0.36, 0.3), 'xhead', '#fab005'); group.add(xh);
  const prod = M(cylZ(0.055, Lp), 'prod', '#c3cad3'); group.add(prod);
  const pis = M(cylZ(R - 0.02, 0.24, 32), 'piston', '#bcc4cd'); group.add(pis);
  // 汽缸（剖切：半筒）、前後缸蓋
  const scyl = M(new THREE.CylinderGeometry(R + 0.04, R + 0.04, z1 - z0, 36, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 'scyl', '#97a1ac', { side: true });
  scyl.position.z = (z0 + z1) / 2; group.add(scyl);
  const scylFull = M(cylZ(R + 0.06, z1 - z0, 36), 'scyl', '#97a1ac'); scylFull.position.z = (z0 + z1) / 2; group.add(scylFull);
  for (const z of [z0 - 0.05, z1 + 0.05]) { const cv = M(cylZ(R + 0.1, 0.1, 36), 'scyl', '#97a1ac'); cv.position.z = z; group.add(cv); }
  const gland = M(cylZ(0.12, 0.16), 'scyl', '#97a1ac'); gland.position.z = z0 - 0.18; group.add(gland);
  // 兩側汽室氣體
  const gmA = gasMat(PH.st), gmB = gasMat(PH.st);
  const gGeo = new THREE.CylinderGeometry(R - 0.04, R - 0.04, 1, 28); gGeo.translate(0, 0.5, 0); gGeo.rotateX(Math.PI / 2);
  const gasH = new THREE.Mesh(gGeo, gmA), gasC = new THREE.Mesh(gGeo, gmB); gasH.userData.pk = gasC.userData.pk = 'gas'; group.add(gasH, gasC);
  // 汽門室、滑閥、通道
  const chest = M(box(0.62, 0.42, 1.3), 'chest', '#7f90a3', { ghost: true }); chest.position.set(0, R + 0.3, zc); group.add(chest); ghosts.push(chest);
  const slide = M(box(0.4, 0.16, 0.42), 'slide', '#fab005'); group.add(slide);
  for (const z of [z0 + 0.12, z1 - 0.12]) { const pt = M(box(0.3, 0.28, 0.12), 'chest', '#7f90a3'); pt.position.set(0, R + 0.04, z); group.add(pt); }
  // 鍋爐（剖切看得到水、火管）、爐膛、火焰、煙囪
  const BX = -2.5, BY = 0.15, BR = 0.82, BZ0 = -0.4, BZ1 = 3.2;
  const shellCut = M(new THREE.CylinderGeometry(BR, BR, BZ1 - BZ0, 40, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 'boiler', '#a94a3c', { side: true });
  shellCut.position.set(BX, BY, (BZ0 + BZ1) / 2); group.add(shellCut);
  const shell = M(cylZ(BR + 0.02, BZ1 - BZ0, 40), 'boiler', '#a94a3c'); shell.position.copy(shellCut.position); group.add(shell);
  for (const z of [BZ0, BZ1]) { const e = M(cylZ(BR + 0.05, 0.08, 40), 'boiler', '#a94a3c'); e.position.set(BX, BY, z); group.add(e); }
  const ws = new THREE.Shape(), wy = 0.22;   // 水：截面為水面以下的圓缺
  const aw = Math.asin(wy / BR); ws.absarc(0, 0, BR - 0.03, aw, Math.PI - aw, true); ws.lineTo(Math.cos(aw) * (BR - 0.03), wy);
  const wg = new THREE.ExtrudeGeometry(ws, { depth: BZ1 - BZ0 - 0.1, bevelEnabled: false, curveSegments: 32 });
  const water = M(wg, 'water', '#74c0fc', { outline: false, ghost: true }); water.material.opacity = 0.45; water.material.depthWrite = false; water.position.set(BX, BY, BZ0 + 0.05); group.add(water);
  for (const [x, y] of [[-0.3, -0.25], [0, -0.25], [0.3, -0.25], [-0.15, 0.02], [0.15, 0.02]]) { const t = M(cylZ(0.08, BZ1 - BZ0 - 0.1, 14), 'tubes', '#e8590c'); t.position.set(BX + x, BY + y, (BZ0 + BZ1) / 2); group.add(t); }
  const fb = M(box(1.5, 0.75, 1.5), 'firebox', '#495057', { ghost: true }); fb.position.set(BX, -1.05, 2.4); group.add(fb); ghosts.push(fb);
  const flames = [];
  for (let k = 0; k < 5; k++) { const f = M(new THREE.ConeGeometry(0.14, 0.5, 10), 'fire', k % 2 ? '#ffa94d' : '#ff6b35', { outline: false }); f.position.set(BX - 0.45 + k * 0.22, -1.15, 2.4 + (k % 2 ? 0.2 : -0.2)); group.add(f); flames.push(f); }
  const ch = M(cylY(0.2, 2.2), 'chimney', '#343a40'); ch.position.set(BX, BY + 1.7, BZ0 + 0.3); group.add(ch);
  const dome = M(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 20), 'boiler', '#a94a3c'); dome.position.set(BX, BY + BR + 0.1, 1.6); group.add(dome);
  const spPts = [[BX, BY + BR + 0.3, 1.6], [BX, 1.55, 1.75], [-1.2, 1.5, 2.3], [-0.2, 1.2, zc], [0, R + 0.5, zc]];
  group.add(M(tube(spPts, 0.08), 'spipe', '#b9803f'));
  const exPts = [[0.2, R + 0.5, zc + 0.3], [0.25, 1.4, zc + 0.35], [0.25, 2.1, zc + 0.35]];
  group.add(M(tube(exPts, 0.09), 'exstack', '#868e96'));
  const flows = [flow(group, curve(spPts), '#c2255c', 9, 0.06), flow(group, curve([[0, R + 0.3, zc], ...exPts.slice(1)]), '#495057', 6, 0.06)];
  // 進汽：汽門室 → 兩端汽口
  const fH = flow(group, curve([[0, R + 0.32, zc], [0, R + 0.2, z1 - 0.3], [0, R + 0.04, z1 - 0.12], [0, 0, z1 - 0.15]]), '#c2255c', 4);
  const fC = flow(group, curve([[0, R + 0.32, zc], [0, R + 0.2, z0 + 0.3], [0, R + 0.04, z0 + 0.12], [0, 0, z0 + 0.15]]), '#c2255c', 4);
  // 煙與蒸汽：上升變淡的圓球
  const puffs = [];
  const puffSrc = [[BX, BY + 2.85, BZ0 + 0.3, '#868e96'], [0.25, 2.15, zc + 0.35, '#f1f3f5']];
  for (const [x, y, z, col] of puffSrc) for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false }));
    m.raycast = () => {}; m.userData = { o: new THREE.Vector3(x, y, z), s: k / 6 }; group.add(m); puffs.push(m); }
  // 連桿
  const rg = new THREE.Group(); group.add(rg);
  const body = M(box(0.12, L - 0.3, 0.15), 'rod', '#4b9c8d'); body.position.y = L / 2; rg.add(body);
  rg.add(M(cylX(0.2, 0.14), 'rod', '#4b9c8d')); const se = M(cylX(0.12, 0.13), 'rod', '#4b9c8d'); se.position.y = L; rg.add(se);

  let cut = true;
  function setCut(on) { cut = on; scyl.visible = on; scylFull.visible = !on; gasH.visible = gasC.visible = on; shellCut.visible = water.visible = on; shell.visible = !on;
    for (const g of ghosts) { g.material.opacity = on ? 0.18 : 1; g.material.depthWrite = !on; g.children.forEach(o => { o.visible = !on; }); g.userData.ghost = on; } }
  const camLocal = new THREE.Vector3(), CUT = 0.62;   // 截汽點：行程的 62%（估計值）
  const sideState = ps => { const q = mod(ps, TAU) / Math.PI; return q < 1 ? (q < CUT ? 'st' : 'exp') : 'sx'; };
  let t = 0;
  function update(th, dt, camera) {
    t += dt; crankG.rotation.x = th;
    const ps = th - a, s = slider(ps), pz = s + Lp;     // 曲柄銷相位 φ = 0
    xh.position.set(0, 0, s); prod.position.set(0, 0, s + Lp / 2); pis.position.set(0, 0, pz);
    const pinP = dirYZ(th).multiplyScalar(r); rg.position.set(0, pinP.y, pinP.z); rg.rotation.x = Math.atan2(s - pinP.z, -pinP.y);
    // 頭端（遠端）：ψ 0 → π 進汽／膨脹；曲柄端相差 π
    const sh = sideState(ps), sc = sideState(ps + Math.PI);
    gasH.position.z = pz + 0.12; gasH.scale.z = Math.max(0.02, z1 - pz - 0.12); gmA.color.set(PH[sh]);
    gasC.position.z = z0; gasC.scale.z = Math.max(0.02, pz - 0.12 - z0); gmB.color.set(PH[sc]);
    slide.position.set(0, R + 0.2, zc - 0.16 * Math.sin(ps + 0.35));
    ecc.position.set(-0.32, 0.12 * Math.cos(th + 1.9), 0.12 * Math.sin(th + 1.9));
    fH.on = cut && sh === 'st'; fC.on = cut && sc === 'st';
    flows.forEach(f => { f.on = true; f.tick(dt, 0.8); }); fH.tick(dt, 1.4); fC.tick(dt, 1.4);
    flames.forEach((f, i) => { f.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(t * 7 + i * 1.7)); });
    for (const m of puffs) { m.userData.s = (m.userData.s + dt * 0.25) % 1; const k = m.userData.s; m.position.copy(m.userData.o); m.position.y += k * 1.6; m.position.z += k * 0.4; m.scale.setScalar(0.6 + k * 1.8); m.material.opacity = 0.55 * (1 - k); }
    if (cut && camera) { for (const [m, cx, cy] of [[scyl, 0, 0], [shellCut, BX, BY]]) { camLocal.copy(camera.position).sub(group.position); m.rotation.z = Math.atan2(camLocal.x - cx, -(camLocal.y - cy)); } }
  }
  setCut(true);
  const rows = [{ label: '頭端', off: 0 }, { label: '曲柄端', off: Math.PI }];
  const phaseAt = (row, th) => sideState(th - a + row.off);
  return { group, update, setCut, rows, phaseAt, span: 360, labels: [], legend: ['st', 'exp', 'sx'], bounds: new THREE.Box3().setFromObject(group), mats: P.mats };
}
function cylY(r, len, seg = 20) { return new THREE.CylinderGeometry(r, r, len, seg); }

// ---------- 轉子引擎（Wankel，單轉子；轉子平面 = x–y，偏心軸沿 z） ----------
export function rotary(kit) {
  const P = partKit(kit), { M } = P, group = new THREE.Group();
  const R = 1.0, e = 0.15, D = 0.6, B = 0.3;   // 生成半徑、偏心距、轉子厚度、轉子面外凸量（示意比例，R/e ≈ 6.7）
  const troch = al => new THREE.Vector2(e * Math.cos(3 * al) + R * Math.cos(al), e * Math.sin(3 * al) + R * Math.sin(al));
  // 殼體：外形圓角矩形，內孔 = 外旋輪線
  const outer = new THREE.Shape(); const W = R + e + 0.32, Hh = R - e + 0.42;
  outer.moveTo(-W, -Hh); outer.lineTo(W, -Hh); outer.lineTo(W, Hh); outer.lineTo(-W, Hh); outer.lineTo(-W, -Hh);
  const hole = new THREE.Path(); for (let k = 0; k <= 160; k++) { const p = troch(k / 160 * TAU); k ? hole.lineTo(p.x, p.y) : hole.moveTo(p.x, p.y); } outer.holes.push(hole);
  const hg = new THREE.ExtrudeGeometry(outer, { depth: D + 0.04, bevelEnabled: false, curveSegments: 4 }); hg.translate(0, 0, -(D + 0.04) / 2);
  group.add(M(hg, 'housing', '#97a1ac'));
  // 後側殼（一直顯示）、前側殼（不剖切時）
  const sideG = new THREE.BoxGeometry(2 * W, 2 * Hh, 0.12);
  const back = M(sideG, 'side', '#7f8c99'); back.position.z = -(D + 0.04) / 2 - 0.06; group.add(back);
  const front = M(sideG, 'side', '#7f8c99'); front.position.z = (D + 0.04) / 2 + 0.06; group.add(front);
  // 轉子
  const rotG = new THREE.Group(); group.add(rotG);
  const apexAng = [90, 210, 330].map(d => d * DEG), ap = apexAng.map(t => new THREE.Vector2(R * Math.cos(t), R * Math.sin(t)));
  const rs = new THREE.Shape(); rs.moveTo(ap[0].x, ap[0].y);
  const flankPts = [];   // 轉子座標下每個面的曲線（面 k：頂點 k → k+1）
  for (let k = 0; k < 3; k++) { const p0 = ap[k], p1 = ap[(k + 1) % 3], mid = p0.clone().add(p1).multiplyScalar(0.5), n = mid.clone().normalize(), cp = mid.clone().add(n.multiplyScalar(B));
    rs.quadraticCurveTo(cp.x, cp.y, p1.x, p1.y);
    const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new THREE.Vector2((1 - u) ** 2 * p0.x + 2 * u * (1 - u) * cp.x + u * u * p1.x, (1 - u) ** 2 * p0.y + 2 * u * (1 - u) * cp.y + u * u * p1.y)); }
    flankPts.push(pts); }
  const gearR = 3 * e;   // 內齒圈節圓半徑 = 3e，固定齒輪 = 2e（齒數比 3:2）
  rs.holes.push(new THREE.Path().absarc(0, 0, gearR + 0.05, 0, TAU, true));
  const rg = new THREE.ExtrudeGeometry(rs, { depth: D - 0.04, bevelEnabled: false, curveSegments: 24 }); rg.translate(0, 0, -(D - 0.04) / 2);
  rotG.add(M(rg, 'rotor', '#bcc4cd'));
  for (const p of ap) { const s = M(box(0.07, 0.07, D - 0.02), 'apex', '#e8590c'); s.position.set(p.x * 0.985, p.y * 0.985, 0); rotG.add(s); }
  const gear = (rp, n, h, internal) => { const s = new THREE.Shape(); for (let i = 0; i <= n * 4; i++) { const t = i / (n * 4) * TAU, q = i % 4, rr = rp + (internal ? -1 : 1) * (q === 1 || q === 2 ? h / 2 : -h / 2); const x = rr * Math.cos(t), y = rr * Math.sin(t); i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; };
  const ringS = new THREE.Shape(); ringS.absarc(0, 0, gearR + 0.06, 0, TAU, false); const inner = gear(gearR, 30, 0.05, true); ringS.holes.push(new THREE.Path(inner.getPoints()));
  const ring = M(new THREE.ExtrudeGeometry(ringS, { depth: 0.16, bevelEnabled: false }), 'ring', '#fab005'); ring.position.z = -(D - 0.04) / 2 - 0.02; rotG.add(ring);
  const stat = M(new THREE.ExtrudeGeometry(gear(2 * e, 20, 0.05, false), { depth: 0.16, bevelEnabled: false }), 'stat', '#f08c00'); stat.position.z = -(D - 0.04) / 2 - 0.02; group.add(stat);
  // 偏心軸
  const shG = new THREE.Group(); group.add(shG);
  const shaft = M(cylZ(0.1, 1.7), 'eshaft', '#5b80bd'); shaft.position.z = -0.4; shG.add(shaft);
  const lobe = M(cylZ(gearR - 0.12, D - 0.2, 32), 'eshaft', '#7a98cb'); lobe.position.set(e, 0, 0.06); shG.add(lobe);
  const pul = M(cylZ(0.42, 0.12, 32), 'eshaft', '#5b80bd'); pul.position.z = -1.0; shG.add(pul);
  const mk = M(box(0.12, 0.12, 0.06), 'eshaft', '#fab005'); mk.position.set(0.32, 0, -1.08); shG.add(mk);
  // 火星塞（上方短軸兩側）、進氣口（右下）、排氣口（左下）
  for (const d of [80, 100]) { const t = d * DEG, p = troch(t), pl = M(cylY(0.05, 0.7, 12), 'rplug', '#f1f3f5'); pl.position.set(p.x * 1.0, p.y + 0.38, 0); pl.rotation.z = (90 - d) * DEG * -0.6; group.add(pl); }
  const sparks = [80, 100].map(d => { const p = troch(d * DEG), s = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe066' })); s.position.set(p.x, p.y - 0.04, 0.2); s.raycast = () => {}; group.add(s); return s; });
  const pi = troch(-62 * DEG), pe = troch(-118 * DEG);
  const inPts = [[pi.x + 0.05, pi.y - 0.02, 0], [pi.x + 0.35, pi.y - 0.45, 0], [pi.x + 0.6, pi.y - 1.0, 0]];
  const exPts = [[pe.x - 0.05, pe.y - 0.02, 0], [pe.x - 0.35, pe.y - 0.45, 0], [pe.x - 0.7, pe.y - 1.0, 0]];
  group.add(M(tube(inPts, 0.13), 'inport', '#a5d8ff'), M(tube(exPts, 0.13), 'export', '#868e96'));
  const fin = flow(group, curve([...inPts].reverse().concat([[pi.x - 0.2, pi.y + 0.25, 0.2]])), '#1971c2', 6, 0.06);
  const fex = flow(group, curve([[pe.x + 0.2, pe.y + 0.25, 0.2], ...exPts]), '#495057', 6, 0.06);
  // 三個工作室：每格重建（殼體弧 + 轉子面）
  const chMats = [0, 1, 2].map(() => { const m = gasMat(PH.in, { side: THREE.DoubleSide }); m.userData.pk = 'chamber'; return m; });
  const chambers = chMats.map(m => { const me = new THREE.Mesh(new THREE.BufferGeometry(), m); me.userData.pk = 'chamber'; me.position.z = 0.02; group.add(me); return me; });
  const phase = beta => { const q = mod(beta - 270 * DEG, TAU) / (Math.PI / 2); return ['in', 'comp', 'pow', 'ex'][Math.floor(q) % 4]; };
  // 面 k 的中線方向（相位）：α_mid = θ/3 + 頂點角 + 60°
  const faceBeta = (k, th) => th / 3 + apexAng[k] + Math.PI / 3;
  let cut = true;
  function setCut(on) { cut = on; front.visible = !on; chambers.forEach(c => { c.visible = on; }); }
  const tmp = new THREE.Color(), pc = new THREE.Color(PH.pow), pc2 = new THREE.Color('#ffc078');
  function update(th, dt) {
    const cx = e * Math.cos(th), cy = e * Math.sin(th), rot = th / 3;
    rotG.position.set(cx, cy, 0); rotG.rotation.z = rot; shG.rotation.z = th;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    let fire = false;
    for (let k = 0; k < 3; k++) {
      const a0 = rot + apexAng[k], pts = [];
      for (let i = 0; i <= 30; i++) pts.push(troch(a0 + i / 30 * (TAU / 3)));
      const fl = flankPts[k]; for (let i = fl.length - 1; i >= 0; i--) { const p = fl[i]; pts.push(new THREE.Vector2(cx + p.x * cs - p.y * sn, cy + p.x * sn + p.y * cs)); }
      chambers[k].geometry.dispose(); chambers[k].geometry = new THREE.ShapeGeometry(new THREE.Shape(pts));
      const b = faceBeta(k, th), ph = phase(b);
      if (ph === 'pow') { const q = mod(b - 90 * DEG, TAU) / (Math.PI / 2); chMats[k].color.copy(tmp.copy(pc).lerp(pc2, q)); if (q < 0.12) fire = true; } else chMats[k].color.set(PH[ph]);
    }
    sparks.forEach(s => { s.visible = cut && fire; });
    // 進、排氣口：對應的面通過時才有流動
    fin.on = [0, 1, 2].some(k => phase(faceBeta(k, th)) === 'in' && mod(faceBeta(k, th), TAU) > 280 * DEG);
    fex.on = [0, 1, 2].some(k => phase(faceBeta(k, th)) === 'ex' && mod(faceBeta(k, th), TAU) > 200 * DEG);
    fin.tick(dt); fex.tick(dt);
  }
  setCut(true);
  const rows = ['A', 'B', 'C'].map((l, k) => ({ label: '面 ' + l, k }));
  const phaseAt = (row, th) => phase(faceBeta(row.k, th));
  return { group, update, setCut, rows, phaseAt, span: 1080, labels: [], legend: ['in', 'comp', 'pow', 'ex'], bounds: new THREE.Box3().setFromObject(group), mats: P.mats, plane: true };
}

// ---------- 各型號的汽缸資料 ----------
const P_ = G.pitch;
const line = (order, n, F) => Array.from({ length: n }, (_, i) => ({ n: i + 1, x: (i - (n - 1) / 2) * P_, a: 0, F: F[i], pin: i + 1, px: (i - (n - 1) / 2) * P_ }));
// 點火時刻 F（度）：由點火順序與點火間隔推得
const Fof = (order, gap) => { const F = {}; order.forEach((n, i) => { F[n] = i * gap; }); return F; };
export const SPECS = {
  single: { id: 'single', cyls: [{ n: 1, x: 0, a: 0, F: 0, pin: 1, px: 0 }] },
  two: { id: 'two', stroke: 2, cyls: [{ n: 1, x: 0, a: 0, F: 0, pin: 1, px: 0 }] },
  i4: (() => { const o = [1, 3, 4, 2], F = Fof(o, 180); return { id: 'i4', order: o, cyls: line(o, 4, [1, 2, 3, 4].map(n => F[n])) }; })(),
  i6: (() => { const o = [1, 5, 3, 6, 2, 4], F = Fof(o, 120); return { id: 'i6', order: o, cyls: line(o, 6, [1, 2, 3, 4, 5, 6].map(n => F[n])) }; })(),
  // V8：90°、十字型曲軸；GM 編號（左排 1-3-5-7、右排 2-4-6-8），點火順序 1-8-4-3-6-5-7-2
  v8: (() => { const o = [1, 8, 4, 3, 6, 5, 7, 2], F = Fof(o, 90), cyls = [];
    for (let k = 0; k < 4; k++) { const px = (k - 1.5) * P_; cyls.push({ n: 2 * k + 1, x: px - 0.16, a: -45, F: F[2 * k + 1], pin: k + 1, px }, { n: 2 * k + 2, x: px + 0.16, a: 45, F: F[2 * k + 2], pin: k + 1, px }); }
    return { id: 'v8', order: o, cyls }; })(),
  // V12：60°；一排 1–6、另一排 7–12，點火順序 1-7-5-11-3-9-6-12-2-8-4-10（同汽車頁，推測）
  v12: (() => { const o = [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], F = Fof(o, 60), cyls = [];
    for (let k = 0; k < 6; k++) { const px = (k - 2.5) * P_; cyls.push({ n: k + 1, x: px - 0.16, a: 30, F: F[k + 1], pin: k + 1, px }, { n: k + 7, x: px + 0.16, a: -30, F: F[k + 7], pin: k + 1, px }); }
    return { id: 'v12', order: o, cyls }; })(),
  // 水平對臥 4 缸：Subaru 編號（1、3 右排，2、4 左排），點火順序 1-3-2-4；每缸一個曲柄銷
  boxer: (() => { const o = [1, 3, 2, 4], F = Fof(o, 180), xs = [-0.95, -0.32, 0.32, 0.95], side = [90, -90, 90, -90];
    return { id: 'boxer', order: o, cyls: [1, 2, 3, 4].map((n, i) => ({ n, x: xs[i], a: side[i], F: F[n], pin: n, px: xs[i] })) }; })(),
};
