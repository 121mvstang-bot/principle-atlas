// 原理圖鑑｜引擎種類（#engines）的程序化 3D 模型：往復式（單缸／多缸、四行程／二行程）、蒸汽機、轉子引擎
// 這裡放共用工具、零件名稱與各型號的汽缸資料；三種模型在 engines-recip.js、engines-rotary.js、engines-steam.js（第一次進第 5 章才載入）。
// 每個模型：build(kit) → { group, update(θ, dt), setCut(on), rows（時序圖列）, phaseAt(row, θ), span（時序圖橫軸，度）, labels, cyl（多缸資料） }
// θ = 曲軸（偏心軸）轉角，rad，持續增加。往復式和第 1–4 章同一顆單缸引擎：曲柄半徑 40 mm = 0.42 單位（1 mm = 0.0105），不是特定引擎的實際尺寸。
import * as THREE from 'three';
import { lookMat, sectionMat } from './lab-look.js?v=1380';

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
  spr: ['氣門彈簧', 'valve spring', '凸輪轉過去之後，把氣門推回去關緊。'],
  ring1: ['活塞環', 'piston ring', '貼著汽缸壁滑動，封住活塞旁邊的縫隙。'],
  chain: ['正時鏈條', 'timing chain', '曲軸轉兩圈，帶凸輪軸轉一圈。'],
  cover: ['氣門室蓋', 'valve cover', '蓋住凸輪軸，擋住飛濺的機油。'],
  main: ['主軸承', 'main bearing', '把曲軸托在曲軸箱裡，軸頸和軸承之間靠油膜隔開。'],
  stand: ['引擎架', 'engine stand', '示意用的支架。'],
  pan: ['油底殼', 'oil pan', '存放機油，機油泵從這裡把油送到各個軸承。'],
  oil: ['機油', 'engine oil', '潤滑軸承與缸壁，再流回油底殼。'],
  filter: ['機油濾清器', 'oil filter', '濾掉機油裡的金屬屑。'],
  fincyl: ['氣冷汽缸', 'finned cylinder', '鋁合金鑄件，裡面鑄入一圈鑄鐵缸套；散熱片、排氣道、掃氣道都是同一塊。'],
  head2: ['缸頭', 'cylinder head', '邊緣一圈壓得很低，叫擠壓帶，把混合氣往中央的燃燒室趕。'],
  gask: ['墊片與油封', 'gaskets, crank seals', '曲軸箱要當打氣筒，每個接合面都不能漏氣。'],
  studs: ['螺柱', 'studs', '四支長螺柱從曲軸箱穿到缸頭，把汽缸夾在中間。'],
  reed: ['簧片閥', 'reed valve', '薄鋼片只往曲軸箱的方向打開，混合氣進得去、回不來。'],
  carb: ['化油器', 'carburettor', '空氣流過時把汽油帶進來，霧化成混合氣。'],
  epipe: ['排氣管（膨脹室）', 'expansion chamber', '中間變粗再收細，把排氣的壓力波反射回來，擋住想溜出去的混合氣。'],
  muff: ['消音器', 'muffler', '讓排氣的壓力波在裡面散掉，聲音變小。'],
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
  side: ['側殼', 'side housing', '夾住轉子兩側；進氣口開在後側殼上，轉子轉過去就把它蓋住。'],
  rotor: ['轉子', 'rotor', '近似三角形，一邊繞偏心軸公轉、一邊以三分之一轉速自轉，三個面各自完成四個行程。'],
  apex: ['頂封', 'apex seal', '轉子頂點的密封片，把三個工作室隔開。'],
  eshaft: ['偏心軸', 'eccentric shaft', '轉子推動偏心部，帶動軸旋轉；轉子轉 1 圈，偏心軸轉 3 圈。'],
  ring: ['內齒圈', 'internal gear', '固定在轉子上，與固定齒輪嚙合（齒數比 3:2），只限定轉子相位，不傳遞動力。'],
  stat: ['固定齒輪', 'stationary gear', '固定在側殼上，不轉動。'],
  chamber: ['工作室', 'working chamber', '轉子面與殼體之間的空間；顏色代表目前的行程。'],
  wj: ['冷卻水道', 'water jacket', '繞著殼體一圈，水從側板的孔流過，把燃燒的熱帶走。'],
  tbolt: ['拉緊螺栓', 'tension bolt', '從前側板一路穿到後側板，把整疊殼體夾緊。'],
  sseal: ['側封與角封', 'side seal, corner seal', '封住轉子側面，不讓氣體從兩側漏掉。'],
  rbear: ['轉子軸承', 'rotor bearing', '轉子套在偏心部上轉，中間隔著這圈軸承。'],
  erod: ['偏心桿', 'eccentric rod', '把偏心輪的擺動傳給滑閥。'],
  gasket: ['墊片', 'gasket', '夾在兩個接合面中間，不讓氣和油漏出來。'],
  rport: ['排氣管與水管接頭', 'exhaust, coolant fittings', '排氣從殼體側面直接排出，冷卻水從側殼進出。'],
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
export function partKit(kit) {
  const mats = {};
  const mat = (pk, color, o = {}) => {
    const key = pk + '|' + color + (o.ghost ? '|g' : '') + (o.side ? '|d' : '') + (o.section ? '|s' + o.section : '');
    if (!mats[key]) { const m = o.section ? sectionMat({ side: THREE.DoubleSide, color: typeof o.section === 'string' ? o.section : '#dea698' }) : lookMat(color, { side: o.side ? THREE.DoubleSide : THREE.FrontSide });
      if (o.ghost) { m.transparent = true; m.opacity = 1; m.userData.ghostable = true; }
      m.userData.pk = pk; mats[key] = m; }
    return mats[key];
  };
  // M：網格＋描邊；pk = 零件 key（PARTS）
  const M = (geom, pk, color, o = {}) => {
    const m = new THREE.Mesh(geom, o.material || mat(pk, color, o));
    m.userData.pk = pk; if (!o.ghost && !o.section && o.shadow !== false) m.castShadow = m.receiveShadow = true;
    if (o.outline !== false && !o.section) { const ol = new THREE.Mesh(o.hull || geom, kit.outlineMat); ol.raycast = () => {}; ol.userData.outline = true; m.add(ol); }
    return m;
  };
  return { mats, mat, M };
}

// 氣體：半亮的霧面材質，顏色不被環境光洗掉
export const gasMat = (c, o = {}) => { const m = new THREE.MeshLambertMaterial({ color: c, ...o }); m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.6);\n#include <opaque_fragment>'); }; return m; };
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const cylX = (r, len, seg = 24) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return g; };   // 軸沿 x
export const cylZ = (r, len, seg = 24) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); return g; };   // 軸沿 z
export const dirYZ = a => new THREE.Vector3(0, Math.cos(a), Math.sin(a));   // 曲軸（x 軸）截面內的方向：0 = 正上方
export const mod = (a, m) => ((a % m) + m) % m;
export const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), 40, r, 10);
export const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');

// 流動光點：沿曲線移動的小球（進氣、排氣、掃氣、蒸汽）
export function flow(parent, crv, color, n = 7, r = 0.05) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), n), s = Array.from({ length: n }, (_, i) => i / n), M = new THREE.Matrix4(), P = Array.from({ length: 61 }, (_, i) => crv.getPointAt(i / 60)), v = new THREE.Vector3(); m.raycast = () => {}; m.frustumCulled = false; m.visible = false; parent.add(m);
  return { on: false, tick(dt, speed = 1) { m.visible = this.on; if (!this.on) return; for (let i = 0; i < n; i++) { s[i] = (s[i] + dt * 0.55 * speed) % 1; const q = s[i] * 60, k = Math.min(59, q | 0); v.lerpVectors(P[k], P[k + 1], q - k); m.setMatrixAt(i, M.makeTranslation(v.x, v.y, v.z)); } m.instanceMatrix.needsUpdate = true; } };
}

// 共用幾何常數：第 1–4 章單缸引擎的尺寸（mm × 0.0105）
export const Q = 0.0105, G = { r: 40 * Q, L: 130 * Q, RB: 40 * Q, CH: 38 * Q, pitch: 98 * Q };
G.tdc = G.r + G.L + G.CH;                  // 上死點時活塞頂高度（沿缸軸）
G.hb = G.tdc + 10 * Q;                     // 汽缸蓋底面
export const slider = psi => G.r * Math.cos(psi) + Math.sqrt(G.L * G.L - (G.r * Math.sin(psi)) ** 2);   // 曲柄連桿：活塞銷到曲軸中心距離

// 四行程：c = 從「點火上死點」起算的曲軸角（0–720°）
export function stroke4(c) { const d = c / DEG; return d < 180 ? 'pow' : d < 360 ? 'ex' : d < 540 ? 'in' : 'comp'; }
// 二行程：c = 0–360°；排氣口 107° 開、253° 關，掃氣口 119°–241°（和 2.5 同一組氣口高度算出來的），進氣口（活塞裙部控制）300°–60°（估計值）
export const T2 = { epo: 107, tpo: 119 };
export function stroke2(c) { const d = c / DEG; return d < T2.epo ? 'pow' : d < T2.tpo ? 'ex' : d < 360 - T2.tpo ? 'scav' : d < 360 - T2.epo ? 'in' : 'comp'; }

// ---------- 各型號的汽缸資料 ----------
const P_ = G.pitch, OFF = 0.12;   // V 型兩支連桿並排在同一個曲柄銷上的前後錯位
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
    for (let k = 0; k < 4; k++) { const px = (k - 1.5) * P_; cyls.push({ n: 2 * k + 1, x: px - OFF, a: -45, F: F[2 * k + 1], pin: k + 1, px }, { n: 2 * k + 2, x: px + OFF, a: 45, F: F[2 * k + 2], pin: k + 1, px }); }
    return { id: 'v8', order: o, cyls }; })(),
  // V12：60°；一排 1–6、另一排 7–12，點火順序 1-7-5-11-3-9-6-12-2-8-4-10（同汽車頁，推測）
  v12: (() => { const o = [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], F = Fof(o, 60), cyls = [];
    for (let k = 0; k < 6; k++) { const px = (k - 2.5) * P_; cyls.push({ n: k + 1, x: px - OFF, a: 30, F: F[k + 1], pin: k + 1, px }, { n: k + 7, x: px + OFF, a: -30, F: F[k + 7], pin: k + 1, px }); }
    return { id: 'v12', order: o, cyls }; })(),
  // 水平對臥 4 缸：Subaru 編號（1、3 右排，2、4 左排），點火順序 1-3-2-4；每缸一個曲柄銷
  boxer: (() => { const o = [1, 3, 2, 4], F = Fof(o, 180), xs = [-0.95, -0.32, 0.32, 0.95], side = [90, -90, 90, -90];
    return { id: 'boxer', order: o, cyls: [1, 2, 3, 4].map((n, i) => ({ n, x: xs[i], a: side[i], F: F[n], pin: n, px: xs[i] })) }; })(),
};
