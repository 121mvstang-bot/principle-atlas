// 原理圖鑑｜陸上動力頁的「汽車」模型：Lamborghini Countach LP400（和曳引機同一個 section，#car = 切到汽車；js/core/router.js）
// 章節編號和曳引機共用（js/core/chapters.js）：1 整機、2 引擎（2.1–2.6）、3 傳動（3.1–3.3、3.5）；4、3.4、5.2 是曳引機才有；5.1、6–8 製作中。
// 版面、toon 材質＋描邊、步驟面板、fx()／res()／gloss()、駕駛模式照曳引機頁（tractor-lab.js）的寫法。
// 座標與單位：1 場景單位 = 0.1 m；+x 車頭、+y 上、+z 車身右側；原點 = 後軸中心正下方的地面（後軸 x = 0、前軸 x = 24.5）。
//   引擎縱置中置：曲軸沿 x，高 y = 4.4；飛輪與離合器朝車頭（x ≈ 8.25），變速箱在座椅之間（x ≈ 9–13），輸出軸往後穿過油底殼到後軸的盤形齒輪（car-drive.js）。
//   引擎在本地座標建立（car-engine.js，曲軸沿本地 z），整組繞 y 轉 −90° 放進車身。駕駛時整台車（car 群組）移動與轉向。
//   轉速、相位可用慢動作（sf）播放；讀值一律用實際轉速。
// 車殼：js/data/car-glb.js（開發期暫用的 Countach 模型，loadCarBody 自動對齊）；載不到時用程序建立的示意外形。
import * as THREE from 'three';
import { guardLoop } from './loop-guard.js?v=1400';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as EN from './car-engine.js?v=1400';
import { buildCooling, buildTanks } from './car-acc.js?v=1400';
import { buildRig } from './car-rig.js?v=1400';
import * as CD from './car-drive.js?v=1400';
import * as BD from './car-body.js?v=1400';
import * as LOOK from './mach-look.js?v=1400';   // 分色／實際外觀切換（和曳引機共用）
import * as MP from './mach-pick.js?v=1400';     // 零件點選與零件介紹面板（和曳引機共用）
import * as MI from './mach-intro.js?v=1400';    // 讀取進度、就緒淡入、開場運鏡（和曳引機共用）
import * as ML from './mach-light.js?v=1400';   // 12/11：均勻打光、地面陰影
import * as MS from './mach-settings.js?v=1400';   // 12/10：「顯示設定」浮動面板（和曳引機共用）
import * as MO from './mach-orbit.js?v=1400';    // 可改的旋轉中心：雙擊零件、遮擋淡出（和曳引機共用）
import { carFlow } from './car-flow.js?v=1400';   // 「流體」外觀：燃油、進排氣、冷卻水、機油、齒輪油
import * as MT from './mach-tour.js?v=1400';     // 12/11：「自動講解」播放器（和曳引機共用）
import * as TT from './car-tour.js?v=1400';      // 汽車的講解腳本（先做第 1 章：1.1、1.2）
import { createCarEngineSteps } from './car-engine-steps.js?v=1400';   // 12/11：2.1、2.2 一步一步組 V12（小步、曲軸角拖桿、即時小圖；同曳引機 engine-steps.js）

const $ = id => document.getElementById(id);
const canvas = $('carcanvas'), stage = canvas.parentElement, info = $('carinfo');
const sec = canvas.closest('section'), panelEl = $('carpanel'), legend = $('carlegend');
const active = () => document.body.dataset.view === 'machinery' && document.body.dataset.model === 'car';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const { ENG, C0 } = EN;
const CH = window.MACH_CH;
const cs = { step: 0, open: false, rpm: ENG.idle, target: ENG.idle, run: true, crankT: 0, sf: 0.02, body: true, shell: true, cut: true, boot: true, theta: 0, gear: 'N', clutch: false, turn: 0, iso: null, drive: false };

// ---------- 渲染器與材質（同曳引機：toon 三階＋背面外擴描邊；右半邊剖切） ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
ML.evenLights(scene);   // 12/11：四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = innerWidth < 600 ? 220 : 140;
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
const CUT0 = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02), CUT = CUT0.clone(), cutPlanes = [CUT];   // 保留 z < 0.02：拿掉右半車殼（朝向預設鏡頭）
const outlineMat = clip => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `uniform float px; uniform vec2 res;
    #include <clipping_planes_pars_vertex>
    void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec4 clip = projectionMatrix * mvPosition;
      vec2 dir = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-6); clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip;
      #include <clipping_planes_vertex>
    }`,
  fragmentShader: `uniform vec3 color;
    #include <clipping_planes_pars_fragment>
    void main() {
      #include <clipping_planes_fragment>
      gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide, clipping: !!clip, clippingPlanes: clip ? cutPlanes : null,
  polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,   // 同曳引機：深度稍往後，剖開後看到的內壁不會被 hull 搶成黑斑
});
const OUT = outlineMat(false), OUTC = outlineMat(true), outlines = [OUT, OUTC];
const toon = (c, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap }, o));
// 描邊幾何：只留位置、焊接頂點後重算平滑法線（同曳引機 hullGeoOf），硬邊的黑邊才連續
// fix = true（車殼模型零件）：另外統一三角形繞向，見 mach-look.js 的 hullGeo
function hullGeoOf(geo, fix = false) { return LOOK.hullGeo(geo, fix); }

const SYS = {
  body:     { name: '車身與座艙', color: '#d6a62b' },
  chassis:  { name: '底盤與懸吊', color: '#5b6270' },
  engine:   { name: '引擎本體',   color: '#3f63c9' },
  valve:    { name: '配氣機構',   color: '#7b8fd6' },
  fuel:     { name: '化油器與進氣', color: '#e2551b' },
  ignition: { name: '點火',       color: '#c92a2a' },
  cooling:  { name: '冷卻',       color: '#1c9fb3' },
  electric: { name: '啟動',       color: '#9a4fbf' },
  drive:    { name: '傳動',       color: '#3d9a5f' },
  wheel:    { name: '車輪',       color: '#5b6270' },
  steer:    { name: '轉向',       color: '#b5651d' },
  susp:     { name: '懸吊與車架', color: '#d6336c' },   // 6 節的程序雙 A 臂與彈簧避震器（car-body.js buildFrontRig）   // 方向盤、轉向柱下段、小齒輪、齒條、拉桿（5.1）
};
const bySys = {};                 // 系統 → [{ mesh, mat, hull, kind }]；kind：solid（聚焦時換淡灰）、ghost（半透明殼體）、fx（火花、氣體等）
const reg = (sys, mesh, mat, hull, kind = 'solid') => { (bySys[sys] ||= []).push({ mesh, mat, hull, kind }); mesh.userData.sys = sys; mesh.userData.mat0 = mat; };   // mat0：原始 toon 材質（兩種外觀的快取掛在它上面）
// 只在需要時重畫（同曳引機 tractor-lab.js）：迴圈比對動畫狀態，有東西在動才畫；互動事件與 window.__machDirty() 叫醒後 0.6 s 內照常重畫
let dirtyUntil = 0;   // 用實際時間（低幀率時 dt 被限制在 0.05 s，不能用 dt 倒數）
const markDirty = () => { dirtyUntil = performance.now() + 600; };
(window.__machDirtyFns ||= new Set()).add(markDirty);
if (!window.__machDirty || !window.__machDirty.shared) { const prev = window.__machDirty;
  window.__machDirty = Object.assign(() => { window.__machDirtyFns.forEach(f => f()); if (prev) prev(); }, { shared: true }); }
// 分色外觀：車身與底盤退成背景灰（SYS.body 是實際外觀的車漆黃，不能改），其他系統用 SYS 的顏色
const LOOK_SYS = { body: '#d5d9df', chassis: '#c3c8cf' };
const sysCol = sys => LOOK_SYS[sys] || (SYS[sys] || SYS.chassis).color;
const ghostMat = new THREE.MeshBasicMaterial({ color: '#aab4c0', transparent: true, opacity: 0.07, depthWrite: false });
const car = new THREE.Group(); scene.add(car);       // 整台車（駕駛時整組移動與轉向）
const SHADOW = ML.contactShadow(car, { x: 12, y: 0, z: 0, w: 54, d: 26 });   // 12/11：車底柔和陰影，跟著車移動
function M(geo, col, sys, opt = {}) {
  const mat = typeof col === 'string' ? toon(col) : col;
  const m = new THREE.Mesh(geo, mat), hull = opt.outline === false ? null : new THREE.Mesh(hullGeoOf(geo), OUT);
  if (hull) { hull.raycast = () => {}; m.add(hull); }
  if (sys) reg(sys, m, mat, hull);
  return m;
}
function ghost(geo, col, sys, opt = {}) {   // 半透明殼體：淡色面＋稜線（不畫描邊）
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  if (opt.lines !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.7), transparent: true, opacity: 0.55 })));
  reg(sys, m, mat, null, 'ghost');
  return m;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 建立：引擎（縱置）、傳動、冷卻、示意車殼與車輪 ----------
const engG = new THREE.Group(); engG.rotation.y = -Math.PI / 2; engG.position.set(CD.EX, 0, -C0.x); car.add(engG); engG.updateMatrix();
const E = EN.buildV12(engG, M, ghost);
const E2C = (x, y, z) => V3(x, y, z).applyMatrix4(engG.matrix);          // 引擎本地 → 車身座標
E.sparks.forEach(s => reg('ignition', s, s.material, null, 'fx'));
E.gas.forEach(g => reg('engine', g.m, g.m.material, null, 'fx'));
reg('valve', E.chain, E.chain.material, null);
const DCOL = { gear: '#c3c9d1', shaft: '#9aa3ad', sleeve: '#d9a42b', disc: '#7a4a2a', plate: '#8d96a3', static: '#8d96a3' };
const drive = CD.buildCarDrive(car, (geo, kind, name, pid, o) => { const m = M(geo, DCOL[kind] || kind, 'drive', o); if (name) m.userData.pk = [name, pid || null]; return m; });
const gbGhost = drive.case;   // 離合器殼、變速箱殼（左半，實體）
const shell = BD.buildShell(car);
const chassis = BD.buildChassis(car, M);
const RIG = buildRig(car, M);   // 四輪懸吊、輪轂與碟煞、齒條轉向、踏板、鋼管車架（car-rig.js）
const procW = {};
for (const [k, x, s] of [['RL', 0, -1], ['RR', 0, 1], ['FL', BD.DIM.WB, -1], ['FR', BD.DIM.WB, 1]]) {
  const steer = new THREE.Group(); steer.position.set(x, BD.DIM.rW, s * (k[0] === 'F' ? BD.DIM.trackF : BD.DIM.trackR) / 2); car.add(steer);
  const spin = new THREE.Group(); steer.add(spin); spin.add(BD.buildWheel(M, s)); procW[k] = { steer, spin, c: steer.position.clone() };
}
let WH = procW;                                                           // 目前使用的車輪（模型載入後換成模型的輪子）
// 冷卻：兩個水箱在引擎左右兩側（Countach 的側面進氣盒正對它們，Wikipedia：side-mounted radiators），各一個電動風扇；管路走向為示意
const ept = p => E2C(C0.x + p[0], C0.y + p[1], p[2]);
const COOL = buildCooling(car, M, reg, { hot: ept(E.hotPos), pump: ept(E.pumpPos) });
const TANKS = buildTanks(car, M);
const grid = new THREE.GridHelper(80, 40, 0xb8c1cc, 0xdde2e8); grid.position.set(12, 0, 0); scene.add(grid);

// ---------- 車殼模型（js/data/car-glb.js）：toon 重新上色、右半剖切、後蓋可開、車輪可轉可轉向 ----------
const glb = { root: null, boot: null, fit: null };
let bodyTried = false;
function paintOf(nm, mn) {   // 依網格名稱與原材質名稱決定顏色與系統（模型沒有貼圖）
  if (/SteeringWheel/.test(nm)) return ['#3a3f45', 'steer'];   // 方向盤（輪圈拆成可轉的網格，car-body.js）；要在 /Wheel/ 之前判斷；5.1 聚焦轉向時不淡出
  if (/Wheel2A/.test(nm)) return ['#2b2f35', 'wheel'];
  if (/Wheel/.test(nm)) return ['#b9bdc0', 'wheel'];
  if (/Caliper/.test(nm)) return ['#c92a2a', 'wheel'];
  if (/^glass$|Glass_Window|LGlass_.*Clear|GlassOpaque/i.test(mn)) return ['#cfe3ee', 'body', 'glass'];
  if (/LGlass_.*Red/.test(mn)) return ['#c92a2a', 'body'];
  if (/LGlass_.*Orange/.test(mn)) return ['#f08c3a', 'body'];
  if (/Suspension/.test(nm) || /Chassis/.test(mn)) return ['#5b6270', 'chassis'];
  if (/CarPaint/.test(mn)) return [SYS.body.color, 'body'];
  if (/Interior/.test(mn)) return ['#8a6a4a', 'body'];
  if (/Chrome|Nickel|Alumin|chrome|LBucket/.test(mn)) return ['#c3c9d1', 'body'];
  if (/Badge/.test(mn)) return ['#c9a227', 'body'];
  return ['#2b2f35', 'body'];
}
function loadBody() {
  if (bodyTried) return; bodyTried = true;
  const st = $('car-status');
  BD.loadCarBody(car).then(res => {
    if (!res) { const s = $('car-status'); if (s) s.textContent = '車殼模型未載入，顯示示意外形。'; showReady(); return; }
    for (const o of res.meshes) {
      const nm = res.nameOf(o), [col, sys, kind] = paintOf(nm, (o.material && o.material.name) || ''), whl = sys === 'wheel';
      o.userData.nm = nm;   // 零件點選依網格名稱分組（車門、輪胎、卡鉗…）
      if (kind === 'glass') { o.material = toon(col, { transparent: true, opacity: 0.28, depthWrite: false, clippingPlanes: cutPlanes, side: THREE.DoubleSide }); reg('body', o, o.material, null); continue; }
      const mat = toon(col, whl ? {} : { clippingPlanes: cutPlanes, side: THREE.DoubleSide });
      o.material = mat;
      const hull = new THREE.Mesh(hullGeoOf(o.geometry, true), whl ? OUT : OUTC); hull.raycast = () => {}; o.add(hull);
      reg(sys, o, mat, hull);
    }
    glb.root = res.root; glb.boot = res.boot; glb.fit = res.fit; glb.sw = res.sw; glb.suspF = res.meshes.filter(o => /SuspensionF/.test(res.nameOf(o))); WH = {};
    for (const [k, w] of Object.entries(res.wheels)) WH[(w.c.x > BD.DIM.WB / 2 ? 'F' : 'R') + (w.c.z < 0 ? 'L' : 'R')] = w;
    for (const w of Object.values(procW)) w.steer.visible = false;
    shell.visible = false; chassis.visible = false;
    console.info('汽車車殼對齊：', JSON.stringify(res.fit));
    applyFocus(); labApply(); if (cs.open || st) render(); markDirty(); showReady();
  }).catch(e => { console.warn('汽車車殼模型載入失敗，改用示意外形：', e); const s = $('car-status'); if (s) s.textContent = '車殼模型載入失敗，顯示示意外形。'; showReady(); });
}

// ---------- 台架模式的傳動狀態（第 3 節：選檔看齒輪；假設後輪懸空） ----------
const da = { aEng: 0, aIn: 0, wIn: 0, aOut: 0, wOut: 0, aWL: 0, aWR: 0, clutch: 1, shift: 1, lastGear: 'N', wL: 0, wR: 0 };
const GEARS = [['R', '倒檔'], ['N', '空檔'], ['1', '1 檔'], ['2', '2 檔'], ['3', '3 檔'], ['4', '4 檔'], ['5', '5 檔']];
// 車輛參數：整備重 1,065 kg、軸距 2,450 mm、輪距 1,500／1,520 mm、滿舵 3.1 圈（lambocars）；其餘估計值
const VEH = { m: 1065 + 75, r: 0.32, L: 2.45, Bf: 1.50, Br: 1.52, eta: 0.9, crr: 0.015, CdA: 0.42 * 1.7, mu: 1.0, rearShare: 0.58, dMax: 32 * D2R, swTurns: 3.1, aBrake: 8, nMax: 7000, Rmin: 6 };
VEH.swRatio = VEH.swTurns * 360 / 2 / (VEH.dMax / D2R);
const ratioOf = g => CD.GEAR_I[g] * CD.FINAL;
const vAt = (g, n) => ratioOf(g) ? n * TAU / 60 / Math.abs(ratioOf(g)) * VEH.r * 3.6 : 0;   // km/h
// 扭力曲線（估計值）：5,000 rpm 最大 365 N·m；之後降到額定點 280 kW @ 8,000 rpm 對應的 334 N·m，才和宣稱馬力一致
const T_RATED = ENG.kW * 1000 / (ENG.rated * TAU / 60);
const Tof = n => n <= ENG.nTmax ? ENG.Tmax * Math.max(0.55, 1 - ((n - ENG.nTmax) / 5200) ** 2) : ENG.Tmax - (ENG.Tmax - T_RATED) * Math.min(1, (n - ENG.nTmax) / (ENG.rated - ENG.nTmax)) ** 2;
let litGear = null;
function lightGears(g) {
  if (litGear === g) return; litGear = g;
  if (PK) PK.unpaint();                            // 零件點選的高亮先還原，改完齒輪色再塗回
  const m0 = m => m.userData.mat0 || m.material;   // 改原始材質與兩種外觀的快取（mach-look.js tint）
  for (const m of Object.values(drive.gears)) LOOK.tint(m0(m), DCOL.gear);
  const on = g === 'N' ? [] : g === 'R' ? ['iR', 'idR', 'oR', 'pin', 'crown'] : ['i' + g, 'o' + g, 'pin', 'crown'];
  for (const k of on) LOOK.tint(m0(drive.gears[k]), '#e8590c', '#e8590c');
  if (PK) PK.paint();
}
function driveTrain(dt) {
  const dts = reduceMotion ? 0 : dt * cs.sf, gear = cs.drive ? dv.gear : cs.gear, ig = CD.GEAR_I[gear];
  const kPed = labOn(7) ? clK() : 1;   // 3.1 踏板滑桿：壓板退開的比例
  const engaged = cs.run && cs.crankT <= 0 && kPed > 0 && !(cs.drive ? dv.clutch || clutchT > 0 : cs.clutch);
  da.clutch += ((engaged ? kPed : 0) - da.clutch) * Math.min(1, dt * 8);
  da.aEng += cs.rpm / 60 * TAU * dts;
  let wC;
  if (cs.drive) {   // 駕駛：由車速反推（左右輪依偏航角速度分開）
    const vL = dv.v - dv.yaw * VEH.Br / 2, vR = dv.v + dv.yaw * VEH.Br / 2; da.wL = vL / VEH.r; da.wR = vR / VEH.r; wC = (da.wL + da.wR) / 2;
    da.wOut = -wC * CD.FINAL; da.wIn = ig && engaged ? -da.wOut * ig : engaged ? cs.rpm / 60 * TAU : da.wIn * Math.exp(-dt * 0.8);
  } else {          // 台架：後輪懸空，由引擎帶
    if (engaged) da.wIn = cs.rpm / 60 * TAU; else da.wIn *= Math.exp(-dt * 0.8);
    if (ig) da.wOut = -da.wIn / ig; else da.wOut *= Math.exp(-dt * 0.6);
    wC = -da.wOut / CD.FINAL; const k = cs.turn ? Math.sign(cs.turn) * (VEH.Br / 2) / (VEH.Rmin / Math.abs(cs.turn)) : 0;   // 左轉（turn > 0）：左輪在內側較慢
    da.wL = wC * (1 - k); da.wR = wC * (1 + k);
    if (labOn(9) && LAB.muL < DF.muR) { const s = diffCalc(); da.wL = wC * s.kL; da.wR = wC * s.kR; }   // 3.3 左輪壓到低附著路面：開放式差速器打滑時左輪空轉、右輪不動
    if (labOn(13)) { const kb = Math.max(0, 1 - LAB.pedF / 150); da.wL *= kb; da.wR *= kb; }          // 7 煞車：台架上的後輪慢下來（簡化：踏板力 150 N 時煞住）
  }
  da.aIn += da.wIn * dts; da.aOut += da.wOut * dts; da.aWL += da.wL * dts; da.aWR += da.wR * dts;
  if (gear !== da.lastGear) { da.lastGear = gear; da.shift = 0; }
  da.shift = Math.min(1, da.shift + dt * 3);
  drive.pose({ aEng: da.aEng, aIn: da.aIn, aOut: da.aOut, aHL: da.aWL, aHR: da.aWR, clutch: da.clutch, gear, shift: da.shift });
  if (!cs.drive) { if (WH.RL) WH.RL.spin.rotation.z = -da.aWL; if (WH.RR) WH.RR.spin.rotation.z = -da.aWR; }
  lightGears(gear);
  const rpm = w => Math.abs(w) * 60 / TAU, kmh = wC * VEH.r * 3.6;
  put('r-cst', !engaged ? '分離（踩下）' : '接合', false); put('r-ne', `${fmt(cs.rpm)} rpm`); put('r-nin', `${fmt(rpm(da.wIn))} rpm`); put('r-nin2', `${fmt(rpm(da.wIn))} rpm`);
  put('r-nout', ig ? `${fmt(rpm(da.wOut))} rpm${Math.abs(ig) < 1 ? '（比輸入軸快：超速檔）' : ''}` : `${fmt(rpm(da.wOut))} rpm（空檔）`);
  put('r-gear', GEARS.find(x => x[0] === gear)[1]);
  put('r-v', `${fmt(Math.abs(kmh), Math.abs(kmh) < 9.95 ? 1 : 0)} km/h`); put('r-itot', ig ? `${fmt(Math.abs(ratioOf(gear)), 2)} : 1` : '—（空檔）');
  put('r-wn', `${fmt(rpm(wC))} rpm`); put('r-wl', `${fmt(rpm(da.wL))} rpm`); put('r-wr', `${fmt(rpm(da.wR))} rpm`); put('r-wc', `${fmt(rpm(wC))} rpm`);
  put('r-wsp', `${fmt(rpm((da.wL - da.wR) / 2) * 0.16 / 0.11)} rpm`); put('r-Rturn', cs.turn ? `${fmt(VEH.Rmin / Math.abs(cs.turn), 1)} m（${cs.turn > 0 ? '左' : '右'}轉）` : '直行（∞）');
  put('r-Tw', ig ? `${fmt(ENG.Tmax * Math.abs(ratioOf(gear)) * VEH.eta / 2)} N·m` : '0');
  put('r-dir', ig ? (ig > 0 ? '曲軸 → 輸入軸（同軸）→ 輸出軸（反向）→ 盤形齒輪轉 90° → 車輪前進' : '倒檔多一個惰輪：輸出軸和平常反向，車輪倒轉') : '空檔：輸出軸不受力');
  put('c-v', `目前 n = ${fmt(cs.rpm)} rpm、${GEARS.find(x => x[0] === gear)[1]}：v = <b>${fmt(Math.abs(vAt(gear, cs.rpm)), 1)} km/h</b>`);
}

// ---------- 系統聚焦 ----------
const FOCUS = { 0: null, 1: ['engine'], 2: ['valve', 'engine'], 3: ['fuel', 'engine', 'valve'], 4: ['cooling', 'engine', 'valve'], 5: ['electric', 'engine', 'valve'], 6: ['ignition', 'engine', 'valve'], 7: ['drive', 'engine', 'valve'], 8: ['drive'], 9: ['drive', 'wheel'], 10: ['drive', 'engine', 'valve', 'wheel'], 11: ['wheel', 'steer', 'susp'], 12: ['wheel', 'susp', 'drive'], 13: ['wheel', 'steer', 'susp', 'drive'], 14: null, 15: null, 16: null };   // 15 = 1.1（分段鈕可只看一個系統）、16 = 1.2
var bodyBare = false, lodFar = false;
// 遠看時（整台車入鏡）小零件不畫描邊：線擠在一起只會變成一團黑，也省一半三角形
const lodSmall = it => { if (it.small === undefined) { const g = it.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); it.small = !it.mesh.userData.nm && g.boundingSphere.radius < 4.2; } return it.small; };
function lodVis() { const far = camera.position.distanceTo(controls.target) > 34; if (far === lodFar) return; lodFar = far;
  for (const L of Object.values(bySys)) for (const it of L) if (it.hull && lodSmall(it)) it.hull.visible = !far && it.mesh.material !== ghostMat; }
function applyFocus() {
  const f = cs.drive ? null : cs.iso || (cs.open ? FOCUS[cs.step] : null);
  if (PK) PK.unpaint();   // 零件點選的高亮：換材質前還原、換完再塗回
  bodyBare = !!(f && !f.includes('body') && cs.step >= 1 && cs.step <= 13 && LOOK.getLook() !== 'flow');
  for (const [sys, list] of Object.entries(bySys)) {
    const on = !f || f.includes(sys), hide = bodyBare && !on && /^(drive|cooling|fuel|ignition|electric)$/.test(sys);   // 近看的小節：無關的系統整個不畫（淡化後只剩一片霧，也省三角形）
    for (const it of list) {
      if (it.kind === 'ghost') { it.mesh.visible = !!(cs.shell && on && !cs.drive); continue; }
      if (it.kind === 'fx') continue;
      if (/^(drive|cooling|fuel|ignition|electric)$/.test(sys)) it.mesh.visible = !hide;
      it.mesh.material = on ? LOOK.lookMat(it.mat, sysCol(sys)) : ghostMat;
      if (it.hull) it.hull.visible = !!on && !(lodFar && lodSmall(it));
    }
  }
  shell.visible = !!(cs.body && !glb.root);
  if (glb.root) { const bare = bodyBare; const dup = cs.cut && !cs.drive && cs.shell;   // 剖開時改看程序建立的排氣管，車殼模型自己的那一組收起來
    for (const y of ['body', 'chassis', 'wheel']) for (const it of bySys[y] || []) if (it.mesh.userData.nm) it.mesh.visible = (!bare || f.includes(y)) && !(dup && /Exhausts6|Suspension[FR]|Caliper/.test(it.mesh.userData.nm));   // 引擎、傳動的近看小節：淡化的車殼只剩一片霧，整個收起來
    glb.root.visible = !!cs.body; if (glb.boot) glb.boot.visible = !!cs.body; }
  if (PK) PK.paint();
  layVis();
}
LOOK.onLook(() => applyFocus());   // 切換外觀：聚焦淡出照常，未淡出的零件換成目前外觀的快取材質

// ---------- 說明欄共用（同曳引機） ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
const q = id => info.querySelector('#' + id) || document.getElementById(id);   // 12/10：顯示設定移到 3D 畫面上的浮動面板
const put = (id, html, warn) => { const e = q(id); if (e) { if (e.innerHTML !== html) e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
const tr = k => `<a href="#machinery" data-goto="machinery:${k}" title="切換到曳引機這一節">曳引機 ${CH.numOf('tractor', k)}</a>`;   // 同一頁切換模型
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim() }; }

// ---------- 數值 ----------
const Vd = ENG.cyl * Math.PI / 4 * ENG.bore ** 2 * ENG.stroke;
const Trated = ENG.kW * 1000 / (ENG.rated * TAU / 60);
const bmep = 4 * Math.PI * ENG.Tmax / Vd / 1e5;
const TR = { Vd1: Math.PI / 4 * 0.100 ** 2 * 0.110, rated: 2400, stroke: 0.110, cr: 17, Tmax: 215 };   // 曳引機 Fiat 8045.02（TractorData、Koneviesti；Tmax 取 212–219 N·m 之間）
const CARB = { etaV: 0.9, dV: 0.036, rho: 1.2, bsfc: 280, rhoF: 0.74 };                     // 估計值（45 DCOE 的 45 是節氣門口徑 mm）
const CL = { mu: 0.3, F: 7500, n: 2, rm: 0.10 }, Tclutch = CL.mu * CL.F * CL.n * CL.rm;      // 片徑 241.3 mm（lambocars）；其餘估計值
const COOLQ = { eta: 0.28, share: 0.28, dT: 8 };
const advOf = n => 10 + 25 * Math.min(1, Math.max(0, (n - ENG.idle) / 3600));
const SRC = {
  lambo: '<a href="https://www.lambocars.com/countach-lp400-specs-performance/" target="_blank" rel="noopener">lambocars</a>',
  wiki: '<a href="https://en.wikipedia.org/wiki/Lamborghini_Countach" target="_blank" rel="noopener">Wikipedia</a>',
  fer: '<a href="https://en.wikipedia.org/wiki/Ferruccio_Lamborghini" target="_blank" rel="noopener">Wikipedia：Ferruccio Lamborghini</a>',
  trat: '<a href="https://www.lamborghini-tractors.com/en-eu/history" target="_blank" rel="noopener">Lamborghini Trattori 官網</a>',
  gt: '<a href="https://en.wikipedia.org/wiki/Lamborghini_350_GT" target="_blank" rel="noopener">Wikipedia：350 GT</a>',
  hag: '<a href="https://www.hagerty.com/media/magazine-features/lamborghinis-first-v-12-lived-large-for-48-years/" target="_blank" rel="noopener">Hagerty</a>',
  pl: '<a href="https://bullstuff.com/lamborghini-parts-manual/countach-1974-1978-countach-lp400-usa/" target="_blank" rel="noopener">LP400 原廠零件手冊目錄（1974–78 美規，bullstuff）</a>',
  azn: '<a href="https://www.autozine.org/countach/countach_5.htm" target="_blank" rel="noopener">AutoZine</a>',
  sn: '<a href="https://supercarnostalgia.com/blog/lamborghini-countach-lp400" target="_blank" rel="noopener">Supercar Nostalgia</a>',
  scn: '<a href="https://supercarnostalgia.com/blog/lamborghini-countach-lp400-s" target="_blank" rel="noopener">Supercar Nostalgia：LP400 S（LP400 與 S 的輪圈比較）</a>',
};
const REFS = `<div class="refs-h">延伸閱讀與數據來源</div><ul class="refs">
  <li><a href="https://www.lambocars.com/countach-lp400-specs-performance/" target="_blank" rel="noopener">lambocars：Countach LP400 規格（引擎、化油器、點火、離合器、齒比、最終傳動比、尺寸）</a></li>
  <li><a href="https://en.wikipedia.org/wiki/Lamborghini_Countach" target="_blank" rel="noopener">Wikipedia：Lamborghini Countach（變速箱在座椅之間、傳動軸穿過油底殼、側置水箱）</a></li>
  <li>J. B. Heywood, <i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill, 2018.</li></ul>`;

// ---------- 各節專屬控制（同曳引機 tractor-lab.js 的 LAB／updLab）：狀態放 LAB，3D、台架模擬與駕駛模型讀它 ----------
// 數值皆為教學模型的估計值，除非註明來源
const LAB = { m: 75, load: 100, cr: ENG.cr, ivc: EN.VT.ivc, evo: EN.VT.evo, thr: 100, dV: 36, amb: 30, fan: 'auto', vcar: 60,
  vbat: 12.6, tc: 20, advM: 'auto', adv: 30, clPed: 0, clF: CL.F, clMu: CL.mu, nShift: 7000, muL: 1.0, dk: 'lsd', lay: 'cnt', vw11: 'rack', vw12: 'f', vw13: 'd',
  sw: 0, bump: 0, kS: 30, pedF: 0, v0: 100, Cd: 0.42, A: 1.7, sysV: 'all', hcg: 0.45, ay: 0.8 };   // 最後三個：1.1 看一個系統、1.2 重心高度 m、側向加速度 g
const labOn = k => !cs.drive && cs.open && cs.step === k;
// 1.1「看一個系統」：分段鈕 → 只顯示這些系統（同右上目錄點章名；和曳引機 1.1 一樣）
const SYSV = { all: null, engine: ['engine', 'valve', 'fuel', 'cooling', 'electric', 'ignition'], drive: ['drive'], chassis: ['wheel', 'steer', 'susp', 'chassis'], body: ['body'] };
// 1.2 靜態穩定：側滑門檻 μ g、翻車門檻 = 靜態穩定係數 SSF = t ÷ (2 h)（剛體、忽略懸吊側傾，估計值）
function rollCalc() { const t = (VEH.Bf + VEH.Br) / 2, ssf = t / (2 * LAB.hcg), m = mTot(), dN = m * LAB.ay * 9.81 * LAB.hcg / t;
  return { t, ssf, m, dN, N: m * 9.81 / 2, mode: LAB.ay < VEH.mu && LAB.ay < ssf ? 'ok' : VEH.mu <= ssf ? 'slide' : 'roll' }; }
// 1.2 的座標軸（ISO 8855：x 前、y 左、z 上；原點在後軸中心正下方的地面）：只在 1.2 說明欄打開時顯示（updLab 切換）
var AXC = (() => { const g = new THREE.Group(); g.visible = false; car.add(g);
  for (const [d, c] of [[[1, 0, 0], '#e03131'], [[0, 0, -1], '#2f9e44'], [[0, 1, 0], '#1c7ed6']]) {
    const mat = new THREE.MeshBasicMaterial({ color: c, depthTest: false, toneMapped: false }), a = new THREE.Group();
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7, 10).translate(0, 3.5, 0), mat), hd = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 14).translate(0, 7.6, 0), mat);
    sh.renderOrder = hd.renderOrder = 10; a.add(sh, hd); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); g.add(a); }
  return g; })();
const mTot = () => 1065 + LAB.m;                                                   // 整備重 1,065 kg（lambocars）＋乘員與行李
const g0 = 9.81;
const ST = { R: 0.03, k: 0.045, Td: 55, i: EN.RING / EN.PINION, nMin: 80 };       // 起動：迴路電阻 Ω、馬達常數 V·s/rad、20 °C 拖曳扭矩 N·m、減速比、最低著火轉速 rpm（估計值）
const Tdrag = c => ST.Td * (1 + 0.025 * Math.max(0, 20 - c));                       // 低溫機油變黏（估計值）
function crankCalc() { const Tm = Tdrag(LAB.tc) / ST.i, I = Tm / ST.k, w = Math.max(0, (LAB.vbat - I * ST.R) / ST.k), n = w * 60 / TAU / ST.i; return { I, Tm, n, ok: n >= ST.nMin }; }
const advNow = n => LAB.advM === 'auto' ? advOf(n) : LAB.adv;                       // 點火提前角：自動（離心＋真空提前，估計曲線）或手動
const clK = () => Math.max(0, 1 - LAB.clPed / 0.6);                                 // 離合器踏板踩到 60% 時壓板完全退開（估計值）
const COOLA = { ram: 0.12, fan: 1.6, nat: 0.08, eps: 0.6, rho: 1.16, cp: 1006, idle: 27e3, tOn: 92 };   // 側面進氣盒等效面積 m²、兩個風扇風量 m³/s、自然對流、散熱效能、怠速燃料功率 W（≈ 3 L/h）、風扇溫控開關 °C（估計值）
function coolCalc() {   // 用車速算所需軸功率 → 燃料功率 → 冷卻水帶走 28% → 水箱空氣側 Q = ε ρ V̇ c_p (T_水 − T_氣)
  const v = LAB.vcar / 3.6, Pr = (VEH.crr * mTot() * g0 + 0.5 * 1.2 * LAB.Cd * LAB.A * v * v) * v / VEH.eta;
  const Pf = Pr / COOLQ.eta + COOLA.idle, Qc = Pf * COOLQ.share, ram = v * COOLA.ram;
  const Vof = on => ram + (on ? COOLA.fan : 0) + COOLA.nat, Tof_ = on => LAB.amb + Qc / (COOLA.eps * COOLA.rho * Vof(on) * COOLA.cp);
  const on = LAB.fan === 'on' || (LAB.fan === 'auto' && Tof_(false) > COOLA.tOn);
  return { v, Pr, Pf, Qc, ram, on, Vair: Vof(on), Tw: Tof_(on) };
}
// 12/04 W1：暖機模擬（同曳引機 tractor-lab.js CW，估計值）：C dT/dt = Q_冷卻水 − 節溫器開度 × ε ρ V̇ c_p (T − T_氣) − h (T − T_氣)；
// 節溫器 85 °C 開始開、95 °C 全開；熄火沒有熱源、只靠自然散熱。模擬時間比實際快 20 倍，「快轉暖機」再快 10 倍（節溫器打開就自動停）；播放暫停時也停
const CWP = { C: 150e3, h: 30, t0: 85, t1: 95, k: 20, fast: 10 };   // 熱容 J/K（約 17 L 冷卻水＋部分鋁缸體）、自然散熱 W/K（估計值）
const CW = { T: LAB.amb, Tr: LAB.amb, o: 0, fast: false, last: 0 };
const cwOpen = T => Math.max(0, Math.min(1, (T - CWP.t0) / (CWP.t1 - CWP.t0)));
function coolStep() {
  const now = performance.now(), dt = CW.last ? Math.min(0.5, (now - CW.last) / 1000) : 0; CW.last = now;
  if (!dt || cs.sf === 0) return;
  const run = cs.run && cs.crankT <= 0, c = run ? coolCalc() : null, K = c ? COOLA.eps * COOLA.rho * c.Vair * COOLA.cp : 0, A = LAB.amb;
  for (let s = dt * CWP.k * (CW.fast ? CWP.fast : 1); s > 0; s -= 2) {
    const d = Math.min(s, 2); CW.o = cwOpen(CW.T);
    CW.T += ((c ? c.Qc : 0) - CW.o * K * (CW.T - A) - CWP.h * (CW.T - A)) / CWP.C * d;
    CW.Tr += (CW.o * (CW.T - CW.Tr) / 15 + (A - CW.Tr) / (run ? 300 : 1500)) * d;
  }
  CW.o = cwOpen(CW.T);
  if (CW.fast && CW.T >= CWP.t0 + 1) { CW.fast = false; const b = q('cwc-fast'); if (b) b.setAttribute('aria-pressed', 'false'); }
}
const coolTxt = () => (CW.T > 110 ? '過熱：會沸騰' : CW.o <= 0 ? (cs.run ? '暖機中：節溫器關著，水只在引擎內循環' : '熄火：慢慢冷卻') : CW.o < 1 ? `節溫器開 ${fmt(CW.o * 100)}%` : '節溫器全開');
const DF = { muR: 1.0, tbr: 2.5, need: 0.25 };                                       // 右輪乾燥柏油 μ、限滑差速器扭矩偏配比 TBR、起步要的加速度 0.25 g（估計值）
function diffCalc() {
  const N = VEH.rearShare * mTot() * g0 / 2, lsd = LAB.dk === 'lsd', Fopen = 2 * LAB.muL * N, Flsd = Math.min((LAB.muL + DF.muR) * N, LAB.muL * N * (1 + DF.tbr));
  const F = lsd ? Flsd : Fopen, need = DF.need * mTot() * g0, slip = F < need;
  return { N, Fopen, Flsd, F, need, slip, kL: slip ? 2 : 1, kR: slip ? 0 : 1 };
}
// 3.5 佈局：動力總成質量與位置（離後軸的距離 m，往前為正；估計值），其餘車重的重心由「Countach 後軸 58%」反推
const LAYM = { eng: 250, gb: 60, xEng: CD.EX / 10, xGb: { cnt: 1.12, std: -0.45 } };
function layCalc(lay) {
  const m = 1065, xcg0 = VEH.L * (1 - VEH.rearShare), mR = m - LAYM.eng - LAYM.gb, xR = (m * xcg0 - LAYM.eng * LAYM.xEng - LAYM.gb * LAYM.xGb.cnt) / mR;
  const xg = LAYM.xGb[lay], xcg = (mR * xR + LAYM.eng * LAYM.xEng + LAYM.gb * xg) / m;
  return { xcg, rear: 1 - xcg / VEH.L, I: LAYM.eng * (LAYM.xEng - xcg) ** 2 + LAYM.gb * (xg - xcg) ** 2, xg };
}
function steerCalc() {   // 方向盤角 → 平均前輪角（轉向比 = 滿舵圈數換算）→ 理想阿克曼內外輪角
  const d = Math.min(VEH.dMax, Math.abs(LAB.sw) / VEH.swRatio * D2R), Rr = d > 1e-3 ? VEH.L / Math.tan(d) : Infinity;
  return { d, Rr, din: d > 1e-3 ? Math.atan(VEH.L / (Rr - VEH.Bf / 2)) : 0, dout: d > 1e-3 ? Math.atan(VEH.L / (Rr + VEH.Bf / 2)) : 0 };
}
const SU = { mu: 45, kt: 200 };                                                      // 每輪非彈簧質量 kg、輪胎剛度 N/mm（估計值）
const suCalc = () => { const ms = (mTot() - 4 * SU.mu) / 4, k = LAB.kS * 1000; return { ms, k, f: Math.sqrt(k / ms) / TAU, fw: Math.sqrt((k + SU.kt * 1000) / SU.mu) / TAU, sag: ms * g0 / k, dF: k * LAB.bump / 1000 }; };
const BKC = { ped: 4.5, boost: 2, dm: 0.0222, dpF: 0.048, dpR: 0.038, mu: 0.38, rF: 0.11, rR: 0.11, h: 0.45, mDisc: 6, c: 460, front: 0.7 };   // 踏板比、主缸直徑、卡鉗活塞直徑（每側 2 個）、來令 μ、有效半徑 m、重心高、碟盤質量 kg、比熱、前輪吸收比例（估計值）
function brakeCalc() {
  const p = LAB.pedF * BKC.ped * BKC.boost / (Math.PI / 4 * BKC.dm ** 2), Ap = d => 2 * Math.PI / 4 * d * d;
  const Tf = 2 * BKC.mu * p * Ap(BKC.dpF) * BKC.rF, Tr = 2 * BKC.mu * p * Ap(BKC.dpR) * BKC.rR, m = mTot();
  let a = 2 * (Tf + Tr) / VEH.r / m;   // 未鎖死時的減速度
  const Nf = m * g0 * (1 - VEH.rearShare) + m * Math.min(a, g0) * BKC.h / VEH.L, Nr = m * g0 - Nf;   // 減速時重量往前移
  const lockF = 2 * Tf / VEH.r > VEH.mu * Nf, lockR = 2 * Tr / VEH.r > VEH.mu * Nr;
  a = Math.min(2 * Tf / VEH.r, VEH.mu * Nf) / m + Math.min(2 * Tr / VEH.r, VEH.mu * Nr) / m;
  const v = LAB.v0 / 3.6, E = 0.5 * m * v * v;
  return { p, Tf, Tr, a, lockF, lockR, d: a > 0.05 ? v * v / (2 * a) : Infinity, E, dT: E * BKC.front / 2 / (BKC.mDisc * BKC.c) };
}
// 8 性能：極速（功率限制 vs 5 檔 8,000 rpm 限制）、0–100 與 0–200 km/h（逐步積分，7,000 rpm 換檔、每次換檔 0.3 s 沒有動力；估計值）
let perfKey = '', perfRes = null;
function perfCalc() {
  const m = mTot(), CdA = LAB.Cd * LAB.A, key = [m, CdA].join();
  if (key === perfKey) return perfRes;
  const Fres = v => VEH.crr * m * g0 + 0.5 * 1.2 * CdA * v * v, Pw = ENG.kW * 1000 * VEH.eta;
  let lo = 0, hi = 150; for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (Fres(mid) * mid < Pw) lo = mid; else hi = mid; }
  const vRev = vAt('5', ENG.rated) / 3.6, vmax = Math.min(lo, vRev);
  let v = 0, t = 0, g = 1, wait = 0, t100 = null, t200 = null;
  while (t < 60 && (t100 === null || t200 === null)) {
    const i = ratioOf(String(g)), n = Math.max(2500, v / VEH.r * i * 60 / TAU);
    if (n > 7000 && g < 5) { g++; wait = 0.3; continue; }
    const F = wait > 0 ? 0 : Math.min(Tof(Math.min(n, ENG.rated)) * i * VEH.eta / VEH.r, VEH.mu * VEH.rearShare * m * g0);
    wait -= 0.01; v = Math.max(0, v + (F - Fres(v)) / m * 0.01); t += 0.01;
    if (t100 === null && v >= 100 / 3.6) t100 = t; if (t200 === null && v >= 200 / 3.6) t200 = t;
    if (v >= vmax - 0.05 && t200 === null) break;
  }
  perfKey = key; return perfRes = { vPow: lo, vRev, vmax, t100, t200, Fres, Pw, CdA };
}
// 3D：車殼依載重下沉（彈簧剛度見 6.2；放大 3 倍示意）；佈局比較的變速箱與重心標記；前輪轉向角與凸起
let bodyM0 = null, bodyDy = 0;   // bodyDy：車身下沉（場景單位），前懸吊的內側樞軸跟著它
function labApply() {
  if (labOn(15)) { const f = SYSV[LAB.sysV] || null; if (String(f) !== String(cs.iso)) { cs.iso = f; applyFocus(); } }   // 1.1 看一個系統
  EN.VT.ivc = LAB.ivc; EN.VT.evo = LAB.evo;
  VEH.CdA = LAB.Cd * LAB.A;
  const dy = -(LAB.m * g0 / (4 * LAB.kS * 1000)) * 10 * 3;   // 公尺 → 場景單位（× 10），再放大 3 倍
  shell.position.y = dy; bodyDy = dy;
  if (glb.root) { if (!bodyM0) bodyM0 = glb.root.matrix.clone(); glb.root.matrix.copy(bodyM0).premultiply(new THREE.Matrix4().makeTranslation(0, dy, 0)); glb.root.matrixWorldNeedsUpdate = true;
    if (glb.boot) { glb.boot.userData.y0 ??= glb.boot.position.y; glb.boot.position.y = glb.boot.userData.y0 + dy; } }
  layVis(); markDirty();
}
function layVis() {   // applyFocus 之後也要呼叫（它會重設所有半透明殼體的可見性）
  if (!LAYV) return;
  const lay = labOn(10), L = layCalc(LAB.lay), std = lay && LAB.lay === 'std';
  LAYV.alt.visible = std; LAYV.gb.visible = !!cs.shell && !std;
  LAYV.cg.visible = lay; LAYV.cg.position.x = L.xcg * 10;
}
// 引擎的兩種畫法：平常是實體鑄件（切開右半），2.1、2.2 單看一缸的小步改用半透明外形；左排蓋著時，裡面看不到的零件不畫
function engVis() {
  const ces = (labOn(1) || labOn(2)) && !(CES && CES.full()), f = cs.drive ? null : cs.iso || (cs.open ? FOCUS[cs.step] : null), cast = cs.shell && !ces && !cs.drive, inn = !cast || LOOK.getLook() === 'flow';
  const only = bodyBare && (cs.step === 8 || cs.step === 9 || cs.step >= 11) && LOOK.getLook() !== 'flow';   // 只看傳動、轉向、懸吊、煞車的小節：引擎室整組收起來，不留一片霧
  E.root.visible = COOL.root.visible = TANKS.root.visible = !only; if (cs.step >= 11 && bodyBare) drive.case.visible = false; else if (!cs.drive) drive.case.visible = !!cs.shell && !(labOn(10) && LAB.lay === 'std');
  const fl = WH.FL; if (fl && fl.steer) fl.spin.visible = !(labOn(13) && LAB.vw13 === 'd');   // 6.3 看碟煞：左前輪拆下
  const open = labOn(2) && !!CES && CES.open(); E.tcover.visible = E.acc.visible = !open;   // 2.2 正時鏈：蓋子與皮帶拿掉
  E.cast.visible = cast; for (const m of E.shells) m.visible = ces && cs.shell && (!f || f.includes(m.userData.sys));
  E.rightIn.visible = TANKS.right.visible = !cs.cut || labOn(3); COOL.rightH.visible = !cs.cut || labOn(4); COOL.right.visible = !labOn(1); TANKS.tankR.visible = !cs.cut || labOn(3); E.rightEx.visible = !cs.cut;
  if (!inn) { for (let i = 0; i < 6; i++) { E.pistons[i].visible = E.gas[i].g.visible = false; E.sparks[i].visible = false; } for (const v of E.valves) if (v.c.b === 0) v.vg.visible = false; for (const cm of E.cams) if (cm.b === 0) cm.g.visible = open; engVis.off = true; }
  else if (engVis.off) { engVis.off = false; if (!ces) { E.pistons.forEach(o => { o.visible = true; }); E.gas.forEach(o => { o.g.visible = true; }); E.valves.forEach(v => { v.vg.visible = true; }); } for (const cm of E.cams) cm.g.visible = true; }
}
function wheelLab() {   // 每幀：方向盤轉角（5.1 滑桿或駕駛）；非駕駛時 5.1 前輪轉向角＋齒條、6 左前輪壓過凸起＋懸吊臂
  const swA = cs.drive ? dv.steer * VEH.swRatio * VEH.dMax : labOn(11) ? LAB.sw * D2R : 0;   // 方向盤轉角 rad（正＝左轉＝駕駛看是逆時針）
  if (glb.sw) glb.sw.pivot.quaternion.setFromAxisAngle(glb.sw.axis, swA);
  const on11 = labOn(11), on12 = labOn(12);
  RIG.root.visible = !cs.drive && (!!cs.cut || !glb.root || bodyBare) && !(bodyBare && cs.step <= 10);   // 剖開時顯示程序建立的懸吊、煞車、車架；車殼模型自己的懸吊與卡鉗收起來（applyFocus 的 dup）
  if (cs.drive) return;
  const s = on11 ? steerCalc() : null, sg = Math.sign(LAB.sw);
  for (const [k, side] of [['FL', -1], ['FR', 1]]) { const w = WH[k]; if (!w) continue;
    w.steer.rotation.y = s && s.d > 1e-3 ? sg * Math.atan(VEH.L / (s.Rr + sg * side * VEH.Bf / 2)) : 0;
    w.c0 ??= w.steer.position.y; w.steer.position.y = w.c0 + (on12 && k === (LAB.vw12 === 'r' ? 'RL' : 'FL') ? LAB.bump / 100 : 0); }
  for (const [k, side] of [['RL', 'L'], ['RR', 'R']]) { const w = WH[k]; if (!w) continue; w.c0 ??= w.steer.position.y; w.steer.position.y = w.c0 + (on12 && k === 'RL' && LAB.vw12 === 'r' ? LAB.bump / 100 : 0); drive.setWheel(side, w.steer.position.y - w.c0); }   // mm → 場景單位（÷ 100）
  if (RIG.root.visible) RIG.update({ wheels: WH, rack: -sg * 0.009 * Math.abs(LAB.sw * (on11 ? 1 : 0)) * D2R * 10, pinA: swA, dy: bodyDy, clutch: labOn(7) ? LAB.clPed : cs.clutch ? 1 : 0, brake: labOn(13) ? LAB.pedF / 600 : 0, gas: labOn(3) ? LAB.thr / 100 : 0, armR: !cs.cut || bodyBare && (cs.step === 11 || cs.step === 13) });   // 齒條位移 = r_p θ（m → 場景單位 × 10）；左轉齒條往左（−z）
}
var LAYV = (() => {   // var：applyFocus 可能更早被呼叫（那時還是 undefined）；3.5 的比較：一般中置佈局的變速箱（半透明，在後軸後方）＋重心標記
  const alt = ghost(new THREE.BoxGeometry(2.6, 2.4, 2.6), '#e8590c', 'drive'); alt.position.set(LAYM.xGb.std * 10, 3.6, 0); car.add(alt); alt.visible = false;
  const cg = new THREE.Group(); car.add(cg); cg.visible = false;
  cg.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), new THREE.MeshBasicMaterial({ color: '#e8590c' })));
  const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 8).translate(0, -1.5, 0), new THREE.MeshBasicMaterial({ color: '#e8590c' })); cg.add(ln); cg.position.y = 4.5;
  return { alt, cg, gb: gbGhost };
})();
// 本節控制：滑桿 id → [LAB 欄位, 顯示格式]；分段鈕用 data-lab。事件由 info 統一代理
const LC = {
  'l-m': ['m', v => fmt(v) + ' kg'], 'l-load': ['load', v => v + '%'], 'l-cr': ['cr', v => fmt(v, 1) + ' : 1'], 'l-ivc': ['ivc', v => `下死點後 ${v}°`], 'l-evo': ['evo', v => `下死點前 ${v}°`],
  'l-thr': ['thr', v => v + '%'], 'l-dV': ['dV', v => v + ' mm'], 'l-amb': ['amb', v => v + ' °C'], 'l-vcar': ['vcar', v => fmt(v) + ' km/h'],
  'l-vbat': ['vbat', v => fmt(v, 1) + ' V'], 'l-tc': ['tc', v => v + ' °C'], 'l-adv': ['adv', v => `上死點前 ${v}°`],
  'l-clPed': ['clPed', v => fmt(v * 100) + '%'], 'l-clF': ['clF', v => fmt(v) + ' N'], 'l-clMu': ['clMu', v => fmt(v, 2)], 'l-nShift': ['nShift', v => fmt(v) + ' rpm'],
  'l-muL': ['muL', v => fmt(v, 2)], 'l-sw': ['sw', v => `${v > 0 ? '左 ' : v < 0 ? '右 ' : ''}${fmt(Math.abs(v))}°`], 'l-bump': ['bump', v => v + ' mm'], 'l-kS': ['kS', v => v + ' N/mm'],
  'l-pedF': ['pedF', v => fmt(v) + ' N'], 'l-v0': ['v0', v => fmt(v) + ' km/h'], 'l-Cd': ['Cd', v => fmt(v, 2)], 'l-A': ['A', v => fmt(v, 2) + ' m²'],
  'l-hcg': ['hcg', v => fmt(v, 2) + ' m'], 'l-ay': ['ay', v => fmt(v, 2) + ' g'],
};
const labBox = (inner, note) => `<div class="tr-ctl-lab"><div class="tr-ctl-h">本節操作${note ? `<span>${note}</span>` : ''}</div>${inner}</div>`;
const labSeg = (key, opts) => `<div class="seg" data-lab="${key}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(LAB[key])}">${l}</button>`).join('')}</div>`;
info.addEventListener('input', e => { const c = LC[e.target.id]; if (!c) return; LAB[c[0]] = +e.target.value; labApply(); upd(); });
info.addEventListener('click', e => { const b = e.target.closest('.seg[data-lab] [data-v]'); if (!b) return; const g = b.closest('.seg'); LAB[g.dataset.lab] = b.dataset.v; if (/^vw/.test(g.dataset.lab)) { labApply(); goShot(); }
  g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); labApply(); upd(); });
const src = (...xs) => `<p class="small muted tr-ctl-src">來源：${xs.join('；')}</p>`;

// 步驟序號固定（舊連結 car:k 不變），新節加在 STEPS 最後；節號與顯示順序（節號列、上一步／下一步）由 js/core/chapters.js 決定
// 序號：0 = 1.2、1–6 = 2.1–2.6、7–9 = 3.1–3.3、10 = 3.5、11 = 5.1、12 = 6.2 懸吊、13 = 6.3 碟煞、14 = 6.1 輪胎與性能、15 = 1.1、16 = （已刪除，轉到 1.1）
const ORDER = CH.order('car');
const NUM = Array.from({ length: 17 }, (_, k) => CH.numOf('car', k));
const CONCEPT_OF = { 1: 'four-stroke', 2: 'valvetrain', 4: 'cooling', 5: 'starter', 7: 'clutch', 8: 'gearbox', 9: 'differential', 11: 'steering', 13: 'brake', 14: 'tyre' };
const cl = (k, label) => `<a href="#car" data-goto="car:${k}">${label}</a>`;   // 汽車本頁的章節連結
const sharedOf = i => (CONCEPT_OF[i] && window.sharedBadge) ? window.sharedBadge(CONCEPT_OF[i], 'car') : '';
const cmpRow = (k, a, b) => `<tr><td>${k}</td><td>${a}</td><td>${b}</td></tr>`;
const STEPS = [
  { t: '整車與動力流', e: 'Mid-Engine Layout & Power Flow', s: '整車', shot: [[34, 21, 50], [14, 5, 0]], drive: true, html: () => `
    <p>右半邊的車殼拿掉之後，先找 V12。它直著放在座艙後面，變速箱卻在引擎前方、兩個座椅中間。動力從飛輪往車頭送進變速箱，再走一根穿過引擎油底殼的長軸，折回後軸的差速器，最後到後輪。</p>
    <p>選一個檔位，橘色的齒輪就是正在出力的那幾個。想開開看，按 3D 右下角的「駕駛模式」。這台車全長 4,140 mm、高只有 1,070 mm，乾重 1,065 kg（${SRC.lambo}），比<a href="#machinery" data-goto="machinery:0">曳引機</a>還輕，馬力卻是十幾倍。</p>
    ${res([['r-gear', '目前檔位', ''], ['r-v', '車速（台架模擬）', '']])}
    <div class="adv-only"><h4>和曳引機比較</h4>
    <table class="steps"><tr><th></th><th>曳引機 Fiat 311R（本站教具）</th><th>Countach LP400</th></tr>
      ${cmpRow('引擎位置', '車頭，縱置', '座艙後方，縱置（中置）')}${cmpRow('引擎', '直列 4 缸柴油', '60° V12 汽油')}${cmpRow('最大功率', '約 30 hp（22.4 kW）@ 2,200 rpm（推測）', '375 bhp（約 280 kW）@ 8,000 rpm')}
      ${cmpRow('變速箱', '6 前進 2 倒檔', '5 前進全同步＋倒檔')}${cmpRow('重量', '約 1,420 kg（312R 數據，推測）', '乾重 1,065 kg')}</table>
    <h4>主要規格</h4>
    <table class="steps spec">
      <tr><td>引擎</td><td>60° V12、3,929 cc（82 × 62 mm）、6 具 Weber 化油器，375 bhp @ 8,000 rpm</td></tr>
      <tr><td>尺寸</td><td>全長 4,140、全寬 1,890、全高 1,070 mm；軸距 2,450 mm</td></tr>
      <tr><td>輪距</td><td>前 1,500／後 1,520 mm</td></tr>
      <tr><td>輪胎</td><td>Michelin XWX：前 205/70 VR14、後 215/70 VR14（Wikipedia；lambocars 前後皆寫 205/70）</td></tr>
      <tr><td>輪圈</td><td>Campagnolo 鎂合金 14 吋，前 7.5、後 9.5 吋寬（lambocars 寫後輪 9.5 × 15，應為誤植：15 吋輪圈自 LP400 S 起使用）</td></tr>
      <tr><td>重量</td><td>乾重 1,065 kg（lambocars）；整備重約 1,300 kg（Wikipedia）</td></tr></table></div>
    <p class="small">車殼是 25th Anniversary 版，輪胎比 LP400 寬；引擎與傳動是照 LP400 規格畫的教學模型。</p>
    ${src(SRC.wiki, SRC.lambo, SRC.scn, 'Longstone Tyres（原廠與 25th Anniversary 輪胎）', 'Fiat 311R 數據見曳引機頁 1.2（同系列 312R：TractorData、Koneviesti）')}` },
  // 12/11：2.1、2.2 改成「一步一步組 V12」（car-engine-steps.js 的小步；操作框裡有小步切換、曲軸角拖桿與即時小圖）；鏡頭依目前小步（CES.shot）
  { t: 'V12 引擎本體', e: '60° V12 Four-Stroke', s: 'V12', get shot() { return (CES && CES.shot(1)) || [[-9, 12.5, 15], [5, 5.4, 0]]; }, html: () => `
    ${labBox(CES ? CES.html(1) : '', '')}
    ${fx('s = r cos ψ + √(L² − r² sin² ψ)', 'c-pis')}
    ${fx('有效力臂 = r sin ψ [1 + r cos ψ ÷ √(L² − r² sin² ψ)]；扭矩 = (p − p₀) A × 有效力臂', 'c-arm')}
    ${fx('η = 1 − 1 ÷ r<sub>c</sub><sup>γ−1</sup>', 'c-cr')}
    <div class="adv-only">${res([['r-vd', '排氣量', '12 · π/4 · B² · S'], ['r-vp', '平均活塞速度', '2 · S · n ÷ 60'], ['r-pps', '每秒動力行程', 'n ÷ 60 × 12 ÷ 2'], ['r-gap', '點火間隔', '720° ÷ 12'], ['r-tq', '額定點扭力', 'P ÷ ω，280 kW @ 8,000 rpm'], ['r-bmep', '平均有效壓力', '4π T<sub>max</sub> ÷ V<sub>d</sub>']])}</div>
    ${gloss([['s', '活塞銷到曲軸中心的距離（piston pin height，m）。'], ['ψ', '第 1 缸曲軸角（crank angle，°）：0° 為壓縮上死點（點火），720° 為一個循環。'], ['r, L', '曲柄半徑（crank radius，m）31 mm；連桿長（connecting rod length，m）150 mm（估計值）。'], ['B, S', '缸徑（bore）82 mm、行程（stroke）62 mm、3,929 cc、壓縮比 10.5（lambocars）。'], ['r<sub>c</sub>', '壓縮比（compression ratio，無單位）：原廠 10.5（lambocars）；滑桿可改，看效率和爆震的取捨。'], ['γ', '比熱比（ratio of specific heats，無單位）：取 1.35（估計值）。'], ['p–V 圖', '簡化的定容燃燒循環：進氣壓力 0.3 + 0.7 × 負載 bar；多變指數壓縮 1.35、膨脹 1.3；燃燒量依「負載 × 全負載扭矩 ＋ 摩擦 30 N·m」反推（估計值）。'], ['T<sub>全</sub>(n)', '全負載扭力曲線（full-load torque，N·m）：365 N·m @ 5,000 rpm（lambocars），曲線形狀為估計值。'], ['曲柄排列', '6 個曲柄銷 0°、240°、120°、120°、240°、0°，和直列 6 缸相同（推測：常見 60° V12 配置，實際曲軸查無）；主軸承 7 道（推測）。'], ['點火順序', '本頁編號（1–6 一排、7–12 另一排）：' + EN.ORDER.join('-') + '（推測，由曲柄排列推得）。'], ['扭矩曲線', '只算氣體壓力；實機還有活塞與連桿的往復慣性力，高轉速時會改變曲線形狀。']])}
    <ul class="simple small"><li>曲柄銷對面的扇形塊是配重，轉起來才不會甩。</li><li>每排本身就是一個直列 6 缸，往復慣性力和力矩都互相抵消，所以 V12 天生平衡、震動很小。</li><li>短行程（S ÷ B ≈ 0.76）：同樣的平均活塞速度，轉速可以比長行程的曳引機（100 × 110 mm）高很多。額定轉速時的平均活塞速度：Countach ${fmt(2 * ENG.stroke * ENG.rated / 60, 1)} m/s（8,000 rpm）、曳引機 ${fmt(2 * TR.stroke * TR.rated / 60, 1)} m/s（2,400 rpm）。</li>
      <li>單缸排氣量 ${fmt(Vd / 12 * 1e6)} cc，曳引機 ${fmt(TR.Vd1 * 1e6)} cc；點火間隔 60°，曳引機 4 缸 180°。</li><li>汽油引擎靠火星塞點火（2.6），壓縮比 10.5；柴油曳引機靠壓縮自燃，壓縮比 17（TractorData）。</li>
      <li>3D 是依 LP400 規格建立的教學模型，不是實車內構。其他汽缸數與排列見<a href="#engine" data-goto="engine:5.2">引擎種類</a>。</li></ul>
    ${src(SRC.lambo + '（缸徑、行程、壓縮比、最大扭力）', '<a href="https://ciechanow.ski/internal-combustion-engine/" target="_blank" rel="noopener">Bartosz Ciechanowski：Internal Combustion Engine</a>（一步一步組引擎的教學順序參考）', '扭力曲線、p–V 循環與連桿長為估計值；曲柄排列與點火順序為推測')}` },
  { t: '雙頂置凸輪軸', e: 'Double Overhead Camshafts', s: 'DOHC', get shot() { return (CES && CES.shot(2)) || [[9, 15, 9], [4.8, 6.8, 0]]; }, html: () => `
    ${labBox(CES ? CES.html(2) : '', '')}
    ${fx('r<sub>eff</sub> = V(IVC) ÷ V<sub>c</sub>', 'c-reff')}
    ${fx('凸輪軸轉速 = 曲軸 ÷ 2；錯一齒 = 360° ÷ 40 齒 × 2 = 18°（曲軸角）', 'c-chain')}
    <div class="adv-only">${res([['r-camn', '凸輪軸轉速', 'n ÷ 2'], ['r-inopen', '進氣門開啟時間', '開啟角度 ÷ (6 n)'], ['r-overlap', '氣門重疊', 'IVO + EVC'], ['r-cmpv', '曳引機 2,400 rpm 時的進氣門開啟時間', '曳引機正時']])}</div>
    ${gloss([['V(IVC)', '進氣門關閉那一刻的汽缸容積（cylinder volume，cc）；V<sub>c</sub> 是燃燒室容積。'], ['IVO / IVC', '進氣門開（intake valve opening，°）：上死點前 32°；關（intake valve closing，°）：下死點後 68°（估計值，實際正時查無）。'], ['EVO / EVC', '排氣門開（exhaust valve opening，°）：下死點前 68°；關（exhaust valve closing，°）：上死點後 32°（估計值）。'], ['升程', '氣門升程（valve lift，mm）：最大約 9.5 mm（估計值）；3D 放大 2.5 倍。進氣門藍、排氣門褐；進氣凸輪在 V 內側（化油器那一側）。'], ['齒數', '曲軸小齒輪 21、半速齒輪 42，兩個鏈輪和凸輪軸鏈輪都是 40（估計值，實際齒數查無）：鏈條錯一齒，凸輪軸差 9°，換成曲軸角是 18°。'], ['張緊齒輪', '零件手冊列兩個（chain tightener gear），一條鏈一個，底下有可以轉的調整法蘭；導鏈板（timing chain guide）只有一片。3D 裡裝在哪裡是推測。'], ['活塞與氣門距離', '把燃燒室當成平頂、氣門沿汽缸軸線往下開來算（示意）；實際缸頭的氣門斜置、活塞頂可能有避讓凹槽，相撞的齒數會不同（推測）。']])}
    <ul class="simple small"><li>曳引機是頂置氣門（OHV）：凸輪軸在缸體內，經挺桿、推桿、搖臂才推到氣門（${tr(2)}）。</li><li>8,000 rpm 時進氣門每次只開幾毫秒；往復的零件越輕，彈簧越能讓氣門跟上凸輪，不會「浮動」（valve float）。拿掉推桿與搖臂，就是 DOHC 能轉得比 OHV 高的主因。</li>
      <li>3D 的凸輪外形照原廠正時的估計值建立；滑桿只改氣門的開關時機，凸輪外形不重建（示意）。</li></ul>
    ${src(SRC.hag + '（曲軸小齒輪、兩個半速斜齒輪、一排缸頭一條鏈）', SRC.pl + '第 2 節（正時鏈 ×2、張緊齒輪 ×2、導鏈板 ×1、分電盤傳動座 ×2）', SRC.lambo + '（每缸 2 氣門）', '氣門正時、升程與齒數為估計值')}` },
  { t: '化油器', e: 'Carburettor & Throttle', s: '化油器', shot: [[10.0, 16, 17.5], [5.8, 5.0, 1.6]], html: () => `
    <p>左右兩排的外側各有 3 具 Weber 45 DCOE <b>化油器</b>（carburettor），平躺著裝，一具兩個喉口，12 個喉口剛好一缸配一個（${SRC.lambo}、Revs Institute）。空氣從外側的喇叭口橫著吸進來，彎過凸輪蓋，再從兩支凸輪軸中間往下進汽缸；汽油裝在引擎兩旁的油箱，一邊 60 公升，由兩個電動泵送到化油器上方的油管。</p>
    <p>油門踏板拉的是喉口裡那片黑色圓板。把節氣門開度往下拉，看右排切開的六個喉口（左排的空氣濾清器外殼照裝），圓板會慢慢把路擋住，歧管裡的真空跟著變大。曳引機的柴油引擎沒有這片板子，出力看噴油量（${tr(3)}）。</p>
    ${labBox(ctl('l-thr', '節氣門開度（油門）', 5, 100, 5), '')}
    ${res([['r-pman', '進氣歧管壓力（估計值）', ''], ['r-thrA', '圓板轉角（全開 80°，示意）', '']])}
    <div class="adv-only">${ctl('l-dV', '文氏管喉徑 d', 28, 42, 1)}${res([['r-vv2', '文氏管平均流速（目前設定）', 'Q ÷ (π d² ÷ 4)']])}</div>
    ${fx('Δp = ½ ρ v²', 'c-carb')}
    ${res([['r-qa', '引擎進氣量（估計值）', 'V<sub>d</sub> · n ÷ 120 · η<sub>v</sub>'], ['r-qt', '每個喉口平均氣流', '÷ 12'], ['r-vv', '文氏管平均流速（估計值）', 'Q ÷ (π d² ÷ 4)'], ['r-dp', '文氏管平均負壓（估計值）', '½ ρ v²'], ['r-fuel', '額定時油耗（估計值）', 'P · BSFC'], ['r-afr', '空燃比（估計值）', '空氣質量 ÷ 汽油質量']])}
    ${gloss([['η<sub>v</sub>', '容積效率（volumetric efficiency，無單位）：全開 0.9，隨節氣門開度線性下降到 0.07（估計值）。'], ['d', '文氏管喉徑（venturi diameter，mm）：預設 36 mm（估計值；45 DCOE 的 45 是節氣門口徑 mm，喉管可換）。'], ['ρ', '空氣密度 1.2 kg/m³。'], ['BSFC', '比油耗 280 g/kWh（估計值）；汽油密度 0.74 kg/L。']])}
    <div class="adv-only"><h4>後來怎麼改</h4>
    <p>1985 年的 5000 QV 改成一缸四個氣門，化油器也從兩側搬到引擎上面。美國的廢氣規定比較嚴，化油器很難把汽油量控制得那麼準，所以賣到美國的車換成噴射，馬力少了一些。噴射怎麼量油，見<a href="#engine" data-goto="engine:efi">引擎</a>。</p>
    <table class="steps"><tr><th>車型</th><th>供油</th><th>馬力</th></tr>
      <tr><td>LP400（1974）</td><td>Weber 45 DCOE × 6，兩側平躺</td><td>375 bhp</td></tr>
      <tr><td>5000 QV 歐規（1985）</td><td>Weber 44 DCNF × 6，在上面往下吸</td><td>455 PS</td></tr>
      <tr><td>5000 QV 美規</td><td>Bosch K-Jetronic 噴射（lambocars 寫 KE-Jetronic）</td><td>約 414–420 hp，各來源不同</td></tr></table></div>
    <ul class="simple small"><li>實際氣流是一缸一缸脈動的，瞬間流速比平均值高好幾倍；這裡只算平均。</li><li>理論空燃比約 14.7；全負荷時化油器會給稍濃的混合氣。</li></ul>
    ${src(SRC.lambo + '（6 具 Weber 45 DCOE）', '喉徑、容積效率與比油耗為估計值；油箱 60 L × 2（Octane）、在門檻後端（Supercar Nostalgia）、兩個 Bendix 電動泵（lambocars）', 'Revs Institute（一排 3 具、平躺、從進排氣凸輪軸中間進氣）、Man of Many（QV 把化油器從兩側移到上方）', '後期供油：lambocars、Supercars.net、conceptcarz', '油箱外形與泵的位置是推測')}` },
  { t: '兩側水箱', e: 'Liquid Cooling', s: '冷卻', shot: [[-18, 22, 11.5], [4.5, 4.6, 1.8]], html: () => `
    <p>水箱在引擎左右兩邊，一邊一個，正對車身側面的進氣盒，車頭沒有水箱（${SRC.wiki}）。熱水走橘色水管，從 V 谷中間送到水箱上緣。涼了以後走藍色水管，回到車尾的水泵，水泵由曲軸後端的皮帶帶動（推測）。</p>
    <p>風扇是電動的，車停著也能吹。先把車速拉到 0、風扇關掉，水溫會一路往上；再切回自動，看它停在哪裡。</p>
    ${labBox(`${ctl('l-vcar', '車速（0 = 塞車停住）', 0, 280, 5)}${ctl('l-amb', '環境溫度', -10, 45, 1)}${labSeg('fan', [['auto', '風扇自動'], ['off', '風扇關'], ['on', '風扇常開']])}<div class="tr-cw"><button type="button" class="tool-btn" id="cwc-cold">冷車起動</button><button type="button" class="tool-btn" id="cwc-fast" aria-pressed="${CW.fast}">快轉暖機</button></div>`, '暖機模擬比實際快 20 倍')}
    ${fx('T<sub>水</sub> = T<sub>氣</sub> + Q ÷ (ε ρ V̇ c<sub>p</sub>)', 'c-tw')}
    ${res([['r-tw0', '目前水溫（估計值）', ''], ['r-tw', '最後會停在（估計值）', '']])}
    ${fx('Q = 燃料功率 × 28%', 'c-qx')}
    ${res([['r-qc2', '冷卻水要帶走的熱（估計值）', '燃料功率 × 28%'], ['r-vair', '通過兩個水箱的風量（估計值）', '車速帶進＋風扇'], ['r-fan2', '風扇', '溫控開關 92 °C（估計值）'], ['r-cwtxt', '節溫器', '低於約 85 °C 時關小，水溫停在 85 °C 附近'], ['r-tfree', '節溫器全開時會降到（估計值）', '']])}
    ${gloss([['Q', '冷卻水要帶走的熱（heat rejection，kW）：由車速算出所需軸功率，÷ 熱效率 28% 得燃料功率，再乘 28%；怠速燃料功率 27 kW（約 3 L/h，估計值）。'], ['ε', '水箱散熱效能（effectiveness，無單位）0.6（估計值）。'], ['V̇', '風量（air flow，m³/s）：側面進氣盒等效面積 0.12 m² × 車速，加兩個電動風扇共 1.6 m³/s（估計值）。'], ['ρ, c<sub>p</sub>', '空氣密度 1.16 kg/m³、比熱 1,006 J/(kg·K)。']])}
    ${res([['r-qf', '額定時燃料功率（估計值）', 'P ÷ η'], ['r-qc', '冷卻水帶走的熱（估計值）', '燃料功率 × 28%'], ['r-flow', '所需冷卻水流量（估計值）', 'Q ÷ (c<sub>p</sub> · ΔT)']])}
    ${gloss([['η', '有效熱效率 28%（估計值）。'], ['ΔT', '冷卻水經過引擎的溫升 8 K（估計值）。'], ['風扇', '電動風扇數量與尺寸查無，本頁每側畫一個。']])}
    ${src(SRC.wiki + '（側置水箱、電動風扇）', '散熱效能、風量與熱效率為估計值')}` },
  { t: '起動馬達', e: 'Electric Starting', s: '啟動', shot: [[19, 9.8, 15], [8.9, 4.4, -1.2]], html: () => `
    <p>飛輪外緣有一圈齒，140 齒（估計值），起動馬達就裝在它斜下方。一按起動，電磁開關把 10 齒的小齒輪推出來咬住齒圈，馬達轉 14 圈，曲軸才轉 1 圈。引擎發動後小齒輪縮回去，免得被飛輪反過來帶著飛轉。</p>
    <p>先熄火，再按起動。接著把電瓶電壓拉到 9 V、氣溫拉到 −20 °C 再試一次，轉速不到 80 rpm 就發不動（估計值）。紅色粗線是電瓶到馬達的正極線，電瓶放在引擎室左邊是推測。</p>
    ${labBox(`${ctl('l-vbat', '電瓶電壓（沒電＝變低）', 8, 13, 0.1)}${ctl('l-tc', '氣溫（冷＝機油黏）', -20, 40, 1)}<div class="viz-row"><button type="button" class="tool-btn primary" id="b-start">起動</button><button type="button" class="tool-btn" id="b-stop">熄火</button></div>`, '')}
    ${fx('ω = (V − I R) ÷ k，I = T ÷ (i k)', 'c-cr2')}
    ${res([['r-ncr', '曲軸轉速（最低 80，估計值）', ''], ['r-icr', '起動電流（估計值）', '']])}
    ${res([['r-tdrag', '引擎拖曳扭矩（估計值）', '低溫機油黏，變大']])}
    ${gloss([['V', '電瓶電壓（battery voltage，V）：充飽約 12.6 V。'], ['R', '迴路總電阻（circuit resistance，Ω）0.03（估計值）。'], ['k', '馬達常數（motor constant，V·s/rad = N·m/A）0.045（估計值）。'], ['T<sub>拖</sub>', '20 °C 時轉動引擎要的扭矩（drag torque，N·m）55（估計值）；每冷 1 °C 多 2.5%。'], ['i', '齒圈減速比（gear ratio）140 ÷ 10 = 14（估計值）。']])}
    ${res([['r-ratio', '齒圈減速比（估計值）', '齒圈齒數 ÷ 小齒輪齒數'], ['r-stn', '起動時馬達轉速', '起動轉速 × 減速比'], ['r-state', '引擎狀態', '']])}
    ${gloss([['齒數', '飛輪齒圈 140 齒、小齒輪 10 齒（估計值）。'], ['起動轉速', '本頁取 150 rpm（估計值）；曳引機取 160 rpm。']])}
    ${src('起動馬達、齒圈與拖曳扭矩參數為估計值（LP400 規格查無）')}` },
  { t: '點火系統', e: 'Spark Ignition', s: '點火', shot: [[15.5, 14.5, 8], [6.0, 6.5, 0]], html: () => `
    <p>兩支進氣凸輪軸的車頭端各接一個<b>分電盤</b>（distributor），蓋子切開一半，看得到黃色的分火頭。曲軸轉兩圈它轉一圈，把一排 6 缸輪流點過一次。高壓電從 V 谷前端兩個紫色線圈來，經黑色高壓線送到 12 支火星塞。</p>
    <p>2 個線圈配 2 個 Marelli 分電盤是原廠規格（${SRC.lambo}），一個管一排是推測。改成手動，把點火提前角往兩邊拉，看扭力掉多少；太早會爆震，原因在<a href="#engine" data-goto="engine:knock">引擎 3.7 爆震</a>。</p>
    <canvas class="anim adv-only" id="cv-ign" style="height:110px" aria-label="點火順序時間軸"></canvas>
    ${labBox(`${labSeg('advM', [['auto', '自動提前'], ['man', '手動']])}${ctl('l-adv', '手動點火提前角', 0, 50, 1)}`, '')}
    ${fx('θ<sub>峰</sub> = θ<sub>燃</sub> − 提前角', 'c-pk')}
    ${res([['r-pk', '壓力最高點（最佳在後 15°，估計值）', ''], ['r-loss', '扭力損失（估計值）', '']])}
    ${res([['r-knock2', '爆震（推測）', '太早＋高負載']])}
    ${gloss([['θ<sub>燃</sub>', '從跳火到壓力最高的曲軸角（burn angle，°）：本頁設為自動提前角＋15°，轉速越高角度越大（估計值）。'], ['θ<sub>峰</sub>', '壓力峰值位置（peak pressure angle，° ATDC）：約上死點後 15° 時扭力最大（MBT，估計值）。'], ['負載', '在 2.1 調；高於 60% 時太早點火會爆震（推測）。']])}
    ${res([['r-order', '點火順序（推測）', '由曲柄排列推得'], ['r-gap2', '點火間隔', '720° ÷ 12'], ['r-spd', '每個分電盤每秒跳火', 'n ÷ 120 × 6'], ['r-adv', '點火提前角（估計值）', '隨轉速增加'], ['r-advt', '提前角換成時間', '提前角 ÷ (6 n)'], ['r-tcomp', '壓縮終點溫度：Countach vs 曳引機（估計值）', 'T₁ · r<sub>c</sub><sup>γ−1</sup>']])}
    ${gloss([['提前角', '燃燒從點火到壓力最高約要 1–2 ms（估計值），轉速越高越要提早點火；本頁設 900 rpm 時 10°、4,500 rpm 以上 35° BTDC（估計值）。'], ['γ', '比熱比 1.35；T₁ = 300 K。曳引機壓縮比 17（TractorData）。']])}
    ${src(SRC.lambo + '（2 個線圈、2 個 Marelli 分電盤）', SRC.sn, '點火提前曲線與燃燒角為估計值')}` },
  { t: '乾式單片離合器', e: 'Hydraulic Dry Clutch', s: '離合器', shot: [[13.2, 7.4, 8.2], [8.5, 4.3, -0.2]], drive: true, html: () => `
    <p>離合器夾在引擎和變速箱中間，位置就在座艙後牆的後面。它是 Fichtel & Sachs 的乾式單片，摩擦片直徑 241.3 mm（${SRC.lambo}）。從右邊切開看，靠引擎的是飛輪，接著是摩擦片、壓板、膜片彈簧，最外面罩著一個開窗的蓋子。</p>
    <p>踏板在車頭，離這裡兩公尺多，所以用油壓傳：踏板推主缸，油走車底那條細管到分泵，分泵再頂分離叉。先入檔，再拖動踏板，看分離軸承往飛輪方向壓，壓板退開，輸入軸慢慢停下來。可傳扭矩怎麼算，見<a href="#clutch" data-goto="clutch:1">摩擦面數與半徑</a>。</p>
    ${labBox(ctl('l-clPed', '離合器踏板行程', 0, 1, 0.02), '踩到 60% 完全分離（估計值）')}
    ${res([['r-cst2', '離合器狀態', ''], ['r-tcE', '目前可傳扭矩（引擎最大 365 N·m）', '']])}
    <div class="adv-only">${ctl('l-clF', '膜片彈簧壓緊力 F', 3000, 10000, 100)}${ctl('l-clMu', '摩擦係數 μ（油污＝變小）', 0.1, 0.45, 0.01)}</div>
    ${fx('T<sub>c</sub> = μ F n r<sub>m</sub>', 'c-tc')}
    ${res([['r-tc', '完全接合時可傳扭矩', 'μ F n r<sub>m</sub>'], ['r-sfc', '扭矩餘裕', 'T<sub>c</sub> ÷ 365 N·m'], ['r-cst', '台架：離合器', ''], ['r-ne', '飛輪轉速', '引擎轉速'], ['r-nin', '摩擦片（輸入軸）轉速', '接合時 = 引擎']])}
    ${gloss([['μ', '摩擦係數（friction coefficient，無單位）0.3（估計值）。'], ['F', '壓緊力（clamp force，N）7,500 N（估計值；曳引機 3,500 N）。'], ['n', '摩擦面數（friction faces）：單片 2 面。'], ['r<sub>m</sub>', '摩擦片平均半徑 0.10 m（由片徑 241.3 mm 估計）。']])}
    ${src(SRC.lambo + '（Fichtel & Sachs、片徑 241.3 mm、液壓操作）', '壓緊力與摩擦係數為估計值；分泵、分離叉與油管走向為推測')}` },
  { t: '五速變速箱', e: '5-Speed All-Synchromesh Gearbox', s: '變速箱', shot: [[18.5, 10.5, 12.5], [11.6, 4.5, 0]], drive: true, html: () => `
    <p>變速箱就在兩個座椅中間，排檔桿直接站在殼子上，不用長拉桿。齒輪都在兩根軸上（原廠零件手冊）。上面那根輸入軸和曲軸同一直線，下面那根輸出軸往後走，穿過引擎的油底殼到後軸。</p>
    <p>換幾個檔位，看桿子走哪一條槽。1 檔在左後，倒檔在它正前方，2、3 檔和 4、5 檔各排成一直線，這叫<b>狗腿式</b>（dog-leg）排法。橘色的一對齒輪正在出力，金色套筒把那個齒輪鎖在軸上。1 檔齒比 2.256，5 檔 0.775（${SRC.lambo}），所以 5 檔時輸出軸轉得比引擎還快。套筒推過去之前，兩邊轉速怎麼先對齊，見<a href="#gearbox" data-goto="gearbox:2">同步器的換檔過程</a>。</p>
    ${res([['r-gear', '目前檔位', ''], ['r-v', '車速（台架模擬）', '']])}
    <div class="adv-only">${ctl('l-nShift', '升檔時的引擎轉速 n₁', 4000, 8000, 100)}${res([['r-drop', '目前檔位升檔後', '車速不變，轉速照齒比下降']])}<table class="steps" id="t-gears"></table></div>
    ${fx('i = r<sub>輸出</sub> ÷ r<sub>輸入</sub>', 'c-ig')}
    ${fx('n₂ = n₁ × i<sub>k+1</sub> ÷ i<sub>k</sub>', 'c-shift')}
    ${res([['r-nin2', '輸入軸轉速', ''], ['r-nout', '輸出軸轉速', '輸入 ÷ i']])}
    ${gloss([['齒比', '2.256／1.769／1.310／0.990／0.775，倒檔 2.134，最終傳動比 4.091（lambocars）。'], ['車速', '以滾動半徑 0.32 m（估計值）計算；lambocars 寫極速 316 km/h，8,000 rpm 的 5 檔算出值和它接近。駕駛模式限轉 7,000 rpm。'], ['兩根軸', '零件手冊第 16 節只有一根主動軸（primary shaft）和一根從動軸（secondary shaft），3 個同步器轂、6 個同步環，和 3D 相同。手冊另外列了一對 31／26 齒的傳動齒輪，把動力轉到往後的長軸；它裝在哪裡沒有圖，3D 沒有畫。'], ['潤滑', '變速箱蓋裡有自己的機油泵（零件手冊第 15 節）。'], ['同步器', 'Porsche 式（conceptcarz）。']])}
    ${src(SRC.lambo + '（齒比、最終傳動比、極速宣稱值）', SRC.pl + '第 15、16 節（兩根軸、3 個同步器轂、6 個同步環、機油泵）', 'Yahoo Autos、lamborghini-talk.com（狗腿式檔位：上排 R 2 4、下排 1 3 5）', '滾動半徑為估計值')}` },
  { t: '限滑差速器', e: 'Differential', s: '差速器', shot: [[-5.4, 7.3, 4.6], [0.4, 3.0, 0.2]], drive: true, html: () => `
    <p>傳動軸從油底殼後面出來，接到後軸中間的差速器。小齒輪帶動大的盤形齒輪，方向轉 90°，轉速降成 1/4.091（${SRC.lambo}），再由左右半軸送到後輪。</p>
    <p>先入檔，把轉彎往左拉，左後輪變慢，右後輪變快。再回到直行，把左輪附著拉到 0.30，像壓到鬆砂。這台裝的是<b>限滑差速器</b>（${SRC.lambo}），車還走得動；切成開放式，左輪就空轉。見<a href="#diff" data-goto="diff:4">一輪打滑與差速鎖</a>。</p>
    ${labBox(`${ctl('c-turn', '轉彎（左 ← → 右）', -1, 1, 0.05)}${ctl('l-muL', '左後輪附著係數 μ<sub>左</sub>（冰、泥＝小）', 0.05, 1, 0.01)}${labSeg('dk', [['lsd', '這台車：限滑'], ['open', '開放式（比較用）']])}`, '')}
    ${res([['r-wl', '左後輪轉速', ''], ['r-wr', '右後輪轉速', ''], ['r-dS', '起步情況（估計值）', '']])}
    ${fx('ω<sub>殼</sub> = (ω<sub>左</sub> + ω<sub>右</sub>) ÷ 2', 'c-diff')}
    ${fx('F<sub>開放</sub> = 2 μ<sub>左</sub> N', 'c-dl')}
    ${res([['r-dF', '可用驅動力', '被低附著那側限制'], ['r-dN', '每個後輪荷重 N', 'm g × 58% ÷ 2']])}
    ${res([['r-Rturn', '轉彎半徑（後軸中心）', ''], ['r-wc', '差速器殼轉速', '兩者平均'], ['r-wsp', '行星小齒輪自轉', '(ω<sub>左</sub> − ω<sub>右</sub>) ÷ 2 × z<sub>側</sub> ÷ z<sub>星</sub>']])}
    ${gloss([['B', '後輪距（rear track，m）1.52（lambocars）。'], ['R', '後軸中心的轉彎半徑（turning radius，m）；本頁最小 6 m（估計值）。'], ['μ<sub>右</sub>', '右後輪在乾燥柏油上 1.0（估計值）。'], ['TBR', '限滑差速器的扭矩偏配比（torque bias ratio）2.5（估計值；片數與預壓沒查到）。'], ['需要', '起步要 0.25 g 的加速度（估計值）。']])}
    ${src(SRC.lambo + '（後輪距、限滑差速器）', SRC.sn, '荷重分配、附著係數、扭矩偏配比與離合器片數為估計值')}` },
  { t: '縱置中置佈局', e: 'Longitudinal Mid-Engine, Gearbox Forward', s: '佈局', shot: [[7, 20, 27], [8.6, 3.4, 0]], drive: true, html: () => `
    <p>一般中置跑車是引擎、差速器、變速箱一路往後排，變速箱掛在後軸後面。這台把引擎轉了 180°，飛輪朝車頭，變速箱伸到兩個座椅中間，動力再從一根包在套管裡的長軸穿過引擎底部，折回後軸（${SRC.wiki}）。</p>
    <p>切到「一般中置」，橘色方塊就是變速箱搬到後軸後面的位置，橘色球是整車重心，看它往後移了多少。重的東西都擠在車子中間，轉向反應會比較快（推測）。不過底下多一根軸，引擎就得墊高（${SRC.azn}），座艙中間也被變速箱佔掉一塊。</p>
    ${labBox(labSeg('lay', [['cnt', 'Countach：變速箱在前'], ['std', '一般中置：變速箱在後']]), '')}
    ${res([['r-lw', '前軸比後軸的重量（%，估計值）', ''], ['r-lcg', '重心在後軸前方（估計值）', '']])}
    ${fx('I = Σ m (x − x<sub>cg</sub>)²', 'c-lI')}
    ${res([['r-lI', '引擎＋變速箱的偏航轉動慣量（估計值）', '越小，轉向反應越快']])}
    ${gloss([['m, x', '引擎 250 kg、在後軸前 0.50 m；變速箱 60 kg、Countach 在後軸前 1.12 m，一般中置在後軸後 0.45 m（皆估計值）。'], ['x<sub>cg</sub>', '整車重心到後軸的距離（m）：Countach 以後軸 58% 反推（估計值）。'], ['I', '偏航轉動慣量（yaw moment of inertia，kg·m²）：只算動力總成對重心的部分。']])}
    ${src(SRC.wiki + '（變速箱在座椅之間、傳動軸穿過油底殼到後方差速器）', 'Octane 雜誌（傳動軸有套管、從變速箱側邊接出；3D 畫在正下方是簡化）', '重量與重心為估計值')}
    <p class="small adv-only">和曳引機比（${tr(9)}）：曳引機也是縱置、也用盤形齒輪轉 90°，但引擎在前、動力一路往後，最後還要輪邊正齒輪再減速一次。</p>
    ${res([['r-itot', '目前總減速比', 'i<sub>檔</sub> × 4.091'], ['r-Tw', '每個後輪扭矩（最大扭力時，估計值）', 'T<sub>max</sub> i η ÷ 2'], ['r-dir', '轉向', '每經過一對外嚙合齒輪反向一次']])}
    ${gloss([['η', '傳動效率 0.9（估計值）。'], ['3D', '傳動軸高度與盤形齒輪無偏置是示意；實際剖面待查。']])}` },
  { t: '齒條齒輪轉向', e: 'Rack-and-Pinion Steering', s: '轉向', get shot() { return LAB.vw11 === 'col' ? [[15.8, 9.5, 5.5], [22.2, 4.8, -2.9]] : [[40.5, 16, 7], [25.2, 3.4, 0.6]]; }, html: () => `
    <p>方向盤轉的是一根細軸。它從儀表板後面往車頭走，中間用兩個萬向節轉彎，最後接到前軸前方的小齒輪。小齒輪咬著一根橫放的<b>齒條</b>（rack），齒條往左或往右推，兩邊的拉桿就扳動前輪的轉向臂。齒條殼切開了一段，看得到齒。</p>
    <p>拖動方向盤，兩個前輪轉的角度不一樣，彎道內側那個轉得比較多。從最左打到最右 3.1 圈，沒有動力輔助（${SRC.lambo}），停車時全靠手臂的力氣。齒條和小齒輪怎麼配，見<a href="#steering" data-goto="steering:4">齒條齒輪</a>。</p>
    ${labBox(`${labSeg('vw11', [['rack', '齒條與前輪'], ['col', '轉向柱與踏板']])}${ctl('l-sw', '方向盤角度（正＝左轉）', -558, 558, 6)}`, '')}
    ${res([['r-dmean', '平均前輪角', ''], ['r-R', '轉彎半徑（估計值）', '']])}
    ${fx('δ<sub>內</sub> = atan(L ÷ (R − B ÷ 2))', 'c-ack')}
    ${res([['r-ack', '理想阿克曼：內輪／外輪', ''], ['r-rack', '齒條位移（估計值）', 'r<sub>p</sub> θ'], ['r-Dt', '迴轉直徑（估計值）', ''], ['r-swr', '轉向比', '']])}
    ${gloss([['L', '軸距（wheelbase，m）2.45（lambocars）。'], ['B', '前輪距（front track，m）1.50（lambocars）。'], ['轉向比', '方向盤轉角 ÷ 前輪轉角（steering ratio）：滿舵 3.1 圈、前輪最大 32°（估計值）→ 約 17 : 1。'], ['r<sub>p</sub>', '小齒輪節圓半徑（pinion radius，m）0.009（估計值）。']])}
    <ul class="simple small"><li>本頁的前輪角是用理想阿克曼算的；實際連桿只在某個角度附近準確（推測）。</li><li>迴轉直徑用後軸中心半徑加半個輪距與車身外伸估算，實車數據查無。</li></ul>
    ${src(SRC.lambo + '（齒條齒輪、滿舵 3.1 圈、軸距與輪距）', '轉向比與最大轉角為估計值；齒條裝在前軸前方、轉向柱與踏板的位置為推測')}` },
  { t: '四輪獨立懸吊', e: 'Independent Suspension', s: '懸吊', get shot() { return LAB.vw12 === 'r' ? [[-9.8, 9.2, 0.2], [0.3, 3.5, -4.9]] : [[34.6, 9.3, -4.9], [24.6, 4.2, -5.4]]; }, html: () => `
    <p>前輪上下各有一支 A 字形的臂，內端鉸在 40 mm 圓鋼管焊的車架上，外端用球接頭抓著中間的直立架。彈簧套在避震器外面，下端壓著下 A 臂，上端頂著車架（${SRC.lambo}）。藍色橫桿是<b>防傾桿</b>（anti-roll bar），一邊輪子抬高時會被扭，減少車身側傾。</p>
    <p>把凸起拉高，只有這個輪子往上抬，臂跟著擺，彈簧被壓短。再切到後輪看，上面是一支橫向連桿，下面的 A 臂反過來裝，尖端在車身側，前後方向靠兩支縱向臂拉著。每個後輪有兩組彈簧避震器，半軸從中間穿過去。</p>
    ${labBox(`${labSeg('vw12', [['f', '左前輪'], ['r', '左後輪']])}${ctl('l-bump', '輪子壓過的凸起高度', 0, 80, 2)}`, '')}
    ${res([['r-dF2', '凸起傳到車身的力（估計值）', ''], ['r-cw0', '這一角原本的車重（估計值）', '']])}
    <div class="adv-only">${ctl('l-kS', '彈簧剛度（每輪）k', 15, 60, 1)}</div>
    ${fx('f = √(k ÷ m<sub>s</sub>) ÷ 2π', 'c-f')}
    ${res([['r-f', '車身自然頻率（估計值）', '人覺得舒適約 1–1.5 Hz'], ['r-fw', '車輪跳動頻率（估計值）', '√((k + k<sub>t</sub>) ÷ m<sub>u</sub>) ÷ 2π'], ['r-ssag', '靜態下沉（估計值）', 'm<sub>s</sub> g ÷ k']])}
    ${gloss([['k', '每輪彈簧剛度（wheel rate，N/mm），預設 30（估計值）。'], ['m<sub>s</sub>', '每一角的彈簧上質量（sprung mass，kg）＝（車重 − 4 × 45）÷ 4。'], ['m<sub>u</sub>', '每輪非彈簧質量（unsprung mass，kg）：輪胎、輪圈、煞車、轉向節，45（估計值）。'], ['k<sub>t</sub>', '輪胎剛度（tyre stiffness，N/mm）200（估計值）。'], ['h', '凸起高度（bump height，mm）：慢慢壓過時，彈簧多壓縮 h。']])}
    <ul class="simple small"><li>車架由 Marchesi 製作。上臂比下臂短，輪子抬起來時角度才不會跑掉太多。</li><li>彈簧硬：車身晃動小、過彎側傾小，但凸起傳上來的力大，不舒適；跑車通常比一般車硬。</li><li>非彈簧質量越輕，輪子越能跟著路面，獨立懸吊的好處之一。</li><li>臂長、樞軸位置和車架鋼管的走法是照這種懸吊形式的常見做法畫的（推測）。</li><li>曳引機後軸是剛性的、前軸只能擺動，主要靠大輪胎當彈簧。</li></ul>
    ${src(SRC.lambo + '（懸吊形式、40 mm 鋼管車架）', 'conceptcarz（上下縱向臂、前後防傾桿）', '彈簧剛度、質量與輪胎剛度為估計值')}` },
  { t: '四輪碟煞', e: 'Four-Wheel Disc Brakes', s: '碟煞', get shot() { return { d: [[29.5, 7.5, -14.5], [24.5, 3.1, -7.2]], p: [[17.2, 6.6, 2.6], [22.8, 4.0, -3.2]], l: [[13, 30, 32], [14, 1.5, 0]] }[LAB.vw13]; }, drive: true, html: () => `
    <p>左前輪先拆下來，看得到直徑 267 mm 的 Girling 碟盤，紅色卡鉗跨在上面，四個輪子都一樣（${SRC.lambo}、${SRC.sn}）。卡鉗鎖在直立架上，跟著輪子轉向和上下，不會跟著滾。</p>
    <p>腳踩的力經過真空助力器，再到主缸變成油壓。油路分兩路，紅色到前輪，紫色到後輪，一路漏了還有另一路。先入檔讓後輪轉起來，再慢慢加踏板力，看它停住。細節見<a href="#brake" data-goto="brake:5">踏板到車輪的力</a>和<a href="#brake" data-goto="brake:4">熱衰退</a>。</p>
    ${labBox(`${labSeg('vw13', [['d', '碟盤與卡鉗'], ['p', '踏板與主缸'], ['l', '全車油管']])}${ctl('l-pedF', '煞車踏板力', 0, 600, 10)}`, '')}
    ${res([['r-ba', '減速度（估計值）', ''], ['r-bd', '煞車距離（不含反應時間，估計值）', '']])}
    <div class="adv-only">${ctl('l-v0', '開始煞車時的車速', 30, 300, 10)}</div>
    ${fx('T = 2 μ p A<sub>活塞</sub> r<sub>eff</sub>', 'c-bT')}
    ${res([['r-bdT', '前碟盤溫升（一次煞停，估計值）', 'E × 70% ÷ 2 ÷ (m c)'], ['r-bp', '煞車油壓', 'F × 踏板比 × 助力 ÷ A<sub>主缸</sub>'], ['r-bT', '每輪煞車扭矩', ''], ['r-bE', '要吸收的動能', '½ m v²'], ['r-block', '鎖死的車輪', '']])}
    ${gloss([['p', '煞車油壓（brake pressure，bar）：踏板比 4.5、真空助力 2 倍、主缸直徑 22.2 mm（估計值）。'], ['A<sub>活塞</sub>', '卡鉗每側活塞面積（piston area，cm²）：前每側 2 × ⌀48 mm、後 2 × ⌀38 mm（估計值）。'], ['μ', '來令片摩擦係數（pad friction coefficient）0.38（估計值）。'], ['r<sub>eff</sub>', '碟盤有效半徑（effective radius，m）：前後都取 0.11（估計值；碟盤直徑 267 mm）。'], ['m, c', '碟盤質量 6 kg、比熱 460 J/(kg·K)（鑄鐵，估計值）。'], ['重量轉移', '減速時重心高 0.45 m（估計值）讓前輪變重、後輪變輕，所以前輪煞車做得比較大。']])}
    ${src(SRC.lambo + '（Girling 267 mm 碟盤、真空助力、前後雙迴路）', SRC.sn, '卡鉗、主缸尺寸與助力倍率為估計值；碟盤中間的風道、油管走法與踏板位置為推測')}
    ${REFS}` },
  { t: '輪胎與性能', e: 'Tyres, Top Speed & Acceleration', s: '性能', shot: [[62, 21, 38], [15.5, 4, -1]], html: () => `
    <p>四個輪子各只有一小塊橡膠貼著地。原廠胎是 Michelin XWX，前輪 205/70 VR14，後輪有兩種記載，lambocars 寫 205/70，Wikipedia、conceptcarz 寫 215/70。它比同年代一般轎車寬，因為 365 N·m 要從後面兩個輪子推出去。3D 的車殼是後期版本，後輪畫得更寬。</p>
    <p>跑到極速時，280 kW 幾乎都在推空氣。車速加倍，要的功率大約變八倍，所以馬力再多也快不了多少。把阻力係數從 0.42 拉到 0.30，看極速多了幾 km/h。LP400 的阻力係數沒查到，0.42 是估計值；lambocars 寫的極速是 316 km/h，常被認為偏高（推測）。</p>
    ${labBox(ctl('l-Cd', '阻力係數 C<sub>d</sub>', 0.3, 0.55, 0.01), '')}
    ${res([['r-vmax', '極速（估計值）', ''], ['r-t100', '0–100 km/h（估計值）', '']])}
    <div class="adv-only">${ctl('l-A', '迎風面積 A', 1.5, 2.0, 0.01)}${ctl('l-m', '乘員與行李質量（越重車身越低，3D 放大 3 倍）', 0, 300, 5)}</div>
    ${fx('η P = (C<sub>rr</sub> m g + ½ ρ C<sub>d</sub> A v²) v', 'c-vmax')}
    ${res([['r-t200', '0–200 km/h（估計值）', ''], ['r-vpow', '功率打平的車速', ''], ['r-vrev', '5 檔 8,000 rpm 的車速', '']])}
    <canvas class="anim adv-only" id="cv-perf" style="height:150px" aria-label="各檔驅動功率與行駛阻力功率對車速"></canvas>
    ${gloss([['P', '最大功率（max power，kW）280（375 bhp，lambocars）。'], ['η', '傳動效率 0.9（估計值）。'], ['C<sub>rr</sub>', '滾動阻力係數（rolling resistance coefficient）0.015（估計值）。'], ['A', '迎風面積（frontal area，m²）1.7（估計值；全寬 1.89 m × 全高 1.07 m × 約 0.85）。'], ['輪胎', 'LP400 原廠 205/70 VR14（前），後輪來源記為 205/70 或 215/70 VR14；滾動半徑 0.32 m（估計值）。V 表示可跑 210 km/h 以上。'], ['宣稱值', 'lambocars 寫極速 316 km/h（原廠宣稱，常被認為偏高，推測）。']])}
    <ul class="simple small"><li>汽車胎和曳引機胎的差別見<a href="#tyre" data-goto="tyre:5">曳引機胎與汽車胎</a>。</li><li>加速用簡單模型逐步算：引擎扭力曲線、齒比、後輪抓地力上限、每次換檔 0.3 s 沒有動力；沒有算離合器起步打滑與重量轉移。</li></ul>
    ${src(SRC.lambo + '（最大功率、極速宣稱值）', 'C<sub>d</sub>、迎風面積與滾動阻力為估計值')}` },
  // ---- 以下是新加的節（序號 15–16；節號見 js/core/chapters.js：1.1、1.2） ----
  { t: '認識 Countach', e: 'Meet the Countach', s: '認識', shot: [[49, 19, 49], [15.5, 4.5, 0]], html: () => `
    <p>門往上掀、車身像一片楔子，引擎藏在兩個座椅後面，這是 1974 年開始量產的 Lamborghini Countach，外形出自 Bertone 的 Marcello Gandini。LP400 的 LP 是義大利文 longitudinale posteriore，意思是引擎直放在後面（${SRC.wiki}）。</p>
    <p>按上面的按鈕，一次只留一個系統，先認出引擎和傳動各佔車子的哪一段。這家公司原本做曳引機，1963 年才開始做跑車，所以兩台放在同一頁，章節編號也共用。</p>
    ${labBox(`${labSeg('sysV', [['all', '全部'], ['engine', '引擎'], ['drive', '傳動'], ['chassis', '底盤'], ['body', '車身']])}`, '')}
    <div class="adv-only"><h4>從曳引機到跑車</h4>
    <ol class="tl">
      <li><b>1947–1948</b>Ferruccio Lamborghini 以戰後剩餘軍用車輛零件製造曳引機「Carioca」，1948 年成立 Lamborghini Trattori（<a href="#machinery" data-goto="machinery:13">曳引機 1.1</a>）。</li>
      <li><b>1963</b>成立 Automobili Lamborghini；1964 年 350 GT 開始生產。</li>
      <li><b>1971</b>Countach 原型 LP500 在日內瓦車展發表。</li>
      <li><b>1972–1974</b>曳引機公司售予 SAME；汽車公司股份分兩次售出（51%，1974 年再售 49%）。</li>
      <li><b>1974–1978</b>量產型 LP400 生產約 150–157 台；本頁的引擎與傳動數據以 LP400 為準。</li>
      <li><b>1990</b>Countach 停產，各版本合計約 1,983 台。</li></ol></div>
    <ul class="simple small adv-only"><li>改做跑車的原因有兩種說法：據 Ferruccio 1991 年的訪談，他的 Ferrari 離合器屢次故障，向 Enzo Ferrari 反映時被打發，於是決定自己造車（Wikipedia 認為此說「傳說與事實參半」）；另一說為商業動機：跑車利潤高，且能沿用曳引機的零件與產線（${SRC.fer}）。</li>
      <li>年份差異：Automobili Lamborghini 的 Wikipedia 導言另寫 1964 年成立；LP400 產量 lambocars 記 150 台、Wikipedia 記 157 台；Lamborghini Trattori 官網記為 1973 年加入 SAME 集團。</li></ul>
    ${src(SRC.wiki, SRC.lambo, SRC.trat, SRC.fer, SRC.gt)}` },
  // 序號 16：舊 1.2「尺寸、座標與規格」已刪除（使用者 12/02），不在目錄裡；go()／takeLink 把舊連結 car:16 轉到 1.1（序號 15）。保留這一格只為了不改動序號。
  { t: '尺寸、座標與規格', e: 'Dimensions, Vehicle Axes & Specifications', s: '尺寸', removed: true, shot: [[16, 16, -80], [13, 3, 0]], html: () => '' },
];

// 共用控制（轉速、播放速度、剖切與顯示）收進可摺疊的「顯示設定」，本節內容先出現；摺疊狀態跨節保留（cs.disp）
// 傳動各節（S.drive）的檔位與離合器是本節的主要操作：留在外面，不摺疊
function settingsHTML() {
  return `<div class="mset-g"><div class="mset-gh">動畫</div><div class="tr-ctl">${ctl('c-rpm', '引擎轉速（油門）', ENG.idle, ENG.rated, 50)}
    <div class="ctl-l">播放速度</div><div class="viz-row">${seg('c-sf', [['0', '暫停'], ['0.005', '1/200'], ['0.02', '1/50'], ['0.1', '1/10'], ['1', '實速']], cs.sf)}</div></div></div>
    <div class="mset-g"><div class="mset-gh">模型</div><div class="viz-row tr-tg"><label><input type="checkbox" id="c-cut" ${cs.cut ? 'checked' : ''}> 剖開右半車殼</label><label><input type="checkbox" id="c-boot" ${cs.boot ? 'checked' : ''}> 打開引擎蓋</label><label><input type="checkbox" id="c-body" ${cs.body ? 'checked' : ''}> 顯示車殼</label><label><input type="checkbox" id="c-shell" ${cs.shell ? 'checked' : ''}> 引擎與變速箱殼體</label></div></div>
    <div class="mset-g"><div class="mset-gh">3D 操作</div><div class="viz-row tr-tg"><label><input type="checkbox" id="c-dbl" ${ORB && !ORB.dblOn ? '' : 'checked'}> 雙擊零件改旋轉中心</label><label><input type="checkbox" id="c-fade" ${ORB && !ORB.fadeOn ? '' : 'checked'}> 遮擋淡出</label></div>
    <p class="mset-note">雙擊引擎、變速箱等零件，畫面會繞著它旋轉；按右下「重設視角」回到整車。</p></div>`;
}
function bindSettings(body) {
  body.innerHTML = settingsHTML();
  const g = id => body.querySelector('#' + id);
  const rpm = g('c-rpm'); rpm.value = cs.target; rpm.addEventListener('input', () => { cs.target = +rpm.value; upd(); });
  g('c-sf').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; cs.sf = +b.dataset.v; g('c-sf').querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  for (const k of ['cut', 'boot', 'body', 'shell']) g('c-' + k).addEventListener('change', e => { cs[k] = e.target.checked; applyFocus(); });
  g('c-dbl').addEventListener('change', e => { if (ORB) ORB.setDbl(e.target.checked); });
  g('c-fade').addEventListener('change', e => { if (ORB) ORB.setFade(e.target.checked); });
  upd();
}
function engineBar(S) {
  return `${S.drive ? `<div class="tr-ctl tr-gearbar"><div class="viz-row">${seg('c-gear', GEARS.map(([k]) => [k, k]), cs.gear)}</div>
    <div class="viz-row tr-tg"><label><input type="checkbox" id="c-clutch" ${cs.clutch ? 'checked' : ''}> 踩下離合器</label></div></div>` : ''}
`;
}
function render() {
  const S = STEPS[cs.step], pos = ORDER.indexOf(cs.step), prev = ORDER[pos - 1], next = ORDER[pos + 1];
  // 節號列只列目前這一章的小節（同曳引機、無人機各原理頁）；上一步／下一步依全書目錄順序跨章
  const chap = CH.chapOf('car', cs.step) || CH.CH[0], subs = (chap.subs || [chap]).filter(s => CH.state(s, 'car') === 'ok');
  if (pkPart) { pkPart = null; if (PK) PK.select(null); }   // 說明欄換回章節內容：零件介紹面板關閉、取消選取
  info.innerHTML = `<button type="button" class="panel-close" id="c-close" aria-label="關閉說明欄">×</button><div class="ph tr-ph"><div class="eyebrow">陸上動力 · 汽車（章節和曳引機共用）</div><h2>Lamborghini Countach LP400</h2>
    <div class="tr-chap"><span class="gn">${chap.n}</span>${CH.nm(chap, 'car')}<span class="tr-chap-k">第 ${chap.n} 章，共 ${CH.CH.filter(g => (g.subs || [g]).some(s => CH.state(s, 'car') === 'ok')).length} 章</span></div>
    <div class="stepper tr-steps" role="tablist" aria-label="${chap.n} ${CH.nm(chap, 'car')}：小節">${subs.map(s => { const i = s.car; return `<button type="button" role="tab" data-s="${i}" aria-selected="${i === cs.step}" title="${STEPS[i].t}" aria-label="${NUM[i]} ${STEPS[i].t}">${NUM[i]} ${STEPS[i].s}</button>`; }).join('')}</div></div>
    ${engineBar(S)}
    <div class="step-body"><div class="step-k">${NUM[cs.step]}</div><h3>${S.t}</h3>${TT.SCRIPTS[cs.step] ? TT.BTN : ''}${sharedOf(cs.step)}${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="c-prev" ${prev != null ? '' : 'disabled'}>← 上一步</button>
      ${next != null ? `<button type="button" class="tool-btn primary" id="c-next">下一步：${NUM[next]} ${STEPS[next].s} →</button>` : '<span class="small muted">汽車章節到此結束（第 4 章液壓舉升、3.4、3.6、5.2 只有曳引機）</span>'}</div>
    <p class="panel-cred">${glb.root ? '' : '<span id="car-status">正在載入車殼模型…</span><br>'}3D 模型與照片：<button type="button" data-credits>來源與授權</button>（車殼為開發期暫用模型；非官方，與 Automobili Lamborghini 無關）</p>`;
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s))); perfDrawn = '';
  q('c-close').addEventListener('click', closePanel);
  q('c-prev') && q('c-prev').addEventListener('click', () => go(prev));
  q('c-next') && q('c-next').addEventListener('click', () => go(next));
  const segClick = (id, f) => { const el = q(id); if (el) el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; f(b.dataset.v); el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); }); };
  for (const id of ['cwc-cold', 'cwc-fast']) q(id) && q(id).addEventListener('click', e => { const b = e.currentTarget;   // 2.4 暖機：冷車起動、快轉暖機（按鈕隨 render 重建，直接綁在按鈕上）
    if (b.id === 'cwc-cold') { CW.T = CW.Tr = LAB.amb; CW.o = 0; if (!cs.run && cs.crankT <= 0) cs.crankT = 1.2; } else CW.fast = !CW.fast;
    const f = q('cwc-fast'); if (f) f.setAttribute('aria-pressed', String(CW.fast)); markDirty(); });
  segClick('c-gear', v => { cs.gear = v; upd(); });
  q('c-clutch') && q('c-clutch').addEventListener('change', e => { cs.clutch = e.target.checked; });
  const tn = q('c-turn'); if (tn) { tn.value = -cs.turn; tn.addEventListener('input', () => { cs.turn = -tn.value || 0; upd(); }); }   // cs.turn > 0 = 左轉；滑桿往左拉 = 左轉
  q('b-start') && q('b-start').addEventListener('click', () => { if (!cs.run && cs.crankT <= 0) cs.crankT = 1.6; });
  q('b-stop') && q('b-stop').addEventListener('click', () => { cs.run = false; cs.crankT = 0; cs.noStart = false; });
  labApply();
  // 版面整理（js/core/prereq.js，同曳引機）：首段 → 本節操作與結果 → 正文 → 收合的補充說明、進階、來源
  window.ADV && window.ADV.layer && window.ADV.layer(info, 'car', cs.step);
  window.PANEL.machine(info, 'car', 'car', cs.step, subs, prev, next, go, STEPS);
  upd(); applyFocus();
}
function stepOf(i) { return i === 16 ? 15 : i; }   // 舊 1.2「尺寸、座標與規格」已刪除：舊連結 car:16 轉到 1.1
function go(i) { i = stepOf(i); cs.step = Math.max(0, Math.min(STEPS.length - 1, i)); cs.iso = null; lgOpen = null; LAB.sysV = 'all'; if (cs.drive) setDrive(false); openPanel(); render(); goShot(); markLegend(); }
function openPanel() { cs.open = true; sec.classList.add('open'); panelEl.hidden = false; applyFocus(); }
function closePanel() { cs.open = false; sec.classList.remove('open'); panelEl.hidden = true; applyFocus(); goShot(); markLegend(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && cs.open && active()) closePanel(); });

// ---------- 零件點選（同曳引機：js/topics/mach-pick.js；資料 js/data/mach-parts.js 的 car） ----------
// 群組：車殼模型依網格名稱（車門、輪胎、卡鉗、後蓋…），齒輪一個一個，其他程序零件依系統與位置。駕駛模式不能點選。
const CAR_SYS_PID = { engine: 'v12', valve: 'v12', fuel: 'carb', ignition: 'ignition', cooling: 'cooling', electric: 'starter', chassis: 'chassis', steer: 'chassis', susp: 'chassis', wheel: 'wheel', body: 'body' };
const CAR_GEAR_SUB = { iR: '倒檔輸入軸齒輪', idR: '倒檔惰輪', oR: '倒檔輸出軸齒輪', pin: '小齒輪（錐齒輪）', crown: '盤形齒輪' };
var PK = null, pkPart = null, ORB = null;   // var：applyFocus、lightGears、render、goShot 在這之前就可能被呼叫（ORB：mach-orbit.js）
// 車殼模型（js/data/car-glb.js）的網格名稱 → 群組與預設名稱。一個網格常含好幾個零件（例如 Interior 同時有座椅、儀表板、排檔桿），滑鼠點到哪一個由 carPkName 依位置細分
const GLB_GRP = [[/AnimatedHeadLight([LR])/, 'body', 'head', m => (m[1] === 'L' ? '左' : '右') + '隱藏式頭燈'], [/TailLight([LR])/, 'body', 'tail', m => (m[1] === 'L' ? '左' : '右') + '尾燈'],
  [/BumperChassisF/, 'body', 'bumpFc', '前保險桿骨架'], [/BumperChassisR/, 'body', 'bumpRc', '後保險桿骨架'], [/BumperF/, 'body', 'bumpF', '前保險桿'], [/BumperR/, 'body', 'bumpR', '後保險桿'],
  [/Exhausts/, 'body', 'exh', '排氣尾管'], [/FenderF([LR])/, 'body', 'fenderF', m => (m[1] === 'L' ? '左' : '右') + '前葉子板'], [/FendersChassis/, 'chassis', 'liner', '輪拱內襯'],
  [/FendersR/, 'body', 'fenderR', '後輪拱與側進氣格柵'], [/Hood/, 'body', 'hood', '前行李廂蓋'], [/MirrorBase([LR])/, 'body', 'mirror', m => (m[1] === 'L' ? '左' : '右') + '後視鏡座'],
  [/Mirror([LR])/, 'body', 'mirrorG', m => (m[1] === 'L' ? '左' : '右') + '後視鏡'], [/Skirts/, 'body', 'skirt', '側裙'], [/Spoiler/, 'body', 'wing', '尾翼'], [/Glass/, 'body', 'glass', '擋風玻璃']];
const CALIPER = /^\s*mesh_1(4[7-9]|50)(_1)?\b/;   // 車輪內側、輪心後方的直立塊（無名稱網格 mesh_147–150 與 _1）：煞車卡鉗
// u.nm 是「網格名稱 + 各層父節點名稱」；比對用網格自己的名稱（例如後視鏡掛在後視鏡座底下），無名網格（mesh_36…）才用整串
const glbKey = nm => { const leaf = nm.trim().split(/\s+/)[0]; return /^mesh_/.test(leaf) ? nm : leaf; };
const carC = m => { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); m.updateWorldMatrix(true, false); return car.worldToLocal(g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld)); };
const posKey = c => (c.z < 0 ? 'L' : 'R') + (c.x > BD.DIM.WB / 2 ? 'F' : 'R');
const posZh = c => (c.z < 0 ? '左' : '右') + (c.x > BD.DIM.WB / 2 ? '前' : '後');
function carPkClassify(m) {
  const u = m.userData;
  if (!carTagged) carPkTag();
  if (u.nm) {   // 車殼模型
    const nm = glbKey(u.nm), d = nm.match(/Door([LR])/);
    if (d) return { pid: 'body', gk: 'm:door' + d[1], sub: d[1] === 'L' ? '左剪刀門' : '右剪刀門' };
    if (CALIPER.test(nm)) { const c = carC(m); return { pid: 'wheel', gk: 'm:caliper' + posKey(c), sub: posZh(c) + '煞車卡鉗' }; }
    for (const [k, w] of Object.entries(WH)) {   // 車輪：輪胎、輪圈掛在滾動樞軸，卡鉗掛在轉向樞軸（car-body.js）
      let inSpin = false, inSteer = false; for (let n = m.parent; n; n = n.parent) { if (n === w.spin) inSpin = true; if (n === w.steer) { inSteer = true; break; } }
      if (!inSteer) continue;
      const side = (k.includes('L') ? '左' : '右') + (k.includes('F') ? '前' : '後');
      if (!inSpin) return { pid: 'wheel', gk: 'm:caliper' + k, sub: side + '煞車卡鉗' };
      return /Wheel2A/.test(nm) ? { pid: 'wheel', gk: 'm:tyre' + k, sub: side + '輪胎' } : { pid: 'wheel', gk: 'm:rim' + k, sub: side + '輪圈' };
    }
    if (/SteeringWheelRim/.test(nm)) return { pid: 'chassis', gk: 'm:steer', sub: '方向盤' };
    if (/SteeringWheel/.test(nm)) return { pid: 'chassis', gk: 'm:column', sub: '轉向柱護套與撥桿' };
    if (/SuspensionF/.test(nm)) return { pid: 'chassis', gk: 'm:suspF', sub: '前懸吊' };
    if (/SuspensionR/.test(nm)) return { pid: 'chassis', gk: 'm:suspR', sub: '後懸吊' };
    if (/Boot/.test(nm)) return { pid: 'body', gk: 'm:boot', sub: '引擎蓋（後蓋）' };
    if (/Interior/.test(nm)) return { pid: 'body', gk: 'm:interior', sub: '座艙內裝' };
    for (const [re, pid, k, s] of GLB_GRP) { const r = nm.match(re); if (r) return { pid, gk: 'm:' + k + (typeof s === 'function' ? r[1] : ''), sub: typeof s === 'function' ? s(r) : s }; }
    if (u.sys === 'chassis') return { pid: 'chassis', gk: 'm:frame', sub: '車架' };
    return { pid: 'body', gk: 'm:shell', sub: '車身鈑金' };
  }
  const t = CTAG.get(m);   // 程序零件：carPkTag 依建立時的物件給專屬名稱（同名的一起亮，例如 12 個活塞）
  if (t && !(u.sys === 'drive' && Object.values(drive.gears).includes(m))) { const pid = t[1] || CAR_SYS_PID[u.sys]; return pid ? { pid, gk: 'p:' + pid + ':' + t[0], sub: t[0] } : null; }
  if (u.sys === 'drive') {
    const gk = Object.keys(drive.gears).find(k => drive.gears[k] === m);
    if (gk) return { pid: /^(pin|crown)$/.test(gk) ? 'diff' : 'gearbox', gk: 'g:' + gk, sub: CAR_GEAR_SUB[gk] || `${gk.slice(1)} 檔${gk[0] === 'i' ? '輸入軸' : '輸出軸'}齒輪` };
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); m.updateWorldMatrix(true, false);
    const c = car.worldToLocal(g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld));
    if (Math.abs(c.x - (CD.XF + 0.2)) < 0.7) return { pid: 'clutch', gk: 'p:clutch' };
    if (c.x < 2.5) return { pid: 'diff', gk: 'p:diff' };
    if (c.x < CD.XF - 0.5) return { pid: 'gearbox', gk: 'p:outshaft', sub: '輸出軸（穿過油底殼）' };
    return { pid: 'gearbox', gk: 'p:gearbox' };
  }
  const pid = CAR_SYS_PID[u.sys]; return pid ? { pid, gk: 'p:' + pid } : null;
}
// ---- 程序零件的專屬名稱（第一次點選時才標，模型都已建好）：依 car-engine.js（buildV12）、car-drive.js、car-body.js 的建立結構與順序 ----
const CTAG = new WeakMap(); var carTagged = false;
function carPkTag() {
  carTagged = true;
  const T = (o, sub, pid) => o && o.traverse && o.traverse(x => { if (x.isMesh && !CTAG.has(x)) CTAG.set(x, [sub, pid || null]); });
  const cyl = x => (x.geometry && x.geometry.type === 'CylinderGeometry' ? x.geometry.parameters : null), side = x => ((x.geometry ? carC(x) : car.worldToLocal(x.getWorldPosition(new THREE.Vector3()))).z < 0 ? '左' : '右');
  car.traverse(x => { if (x.userData.pk) CTAG.set(x, x.userData.pk); });   // 引擎：名稱在建立時就標在零件上（car-engine.js、car-engine-cast.js 的 tag）
  // 示意外形（車殼模型載不到時才顯示）
  chassis.children.forEach(x => { if (!x.isMesh) return; const t = x.geometry.type, p = x.geometry.parameters || {};
    T(x, t === 'TorusGeometry' ? '方向盤' : x.userData.sys === 'body' ? side(x) + '座椅' : p.width > 10 ? side(x) + '門檻' : '橫樑'); });
  for (const w of Object.values(procW)) w.spin.traverse(x => { if (x.isMesh && !CTAG.has(x)) T(x, x.geometry.type === 'LatheGeometry' ? '輪胎' : '輪圈'); });
}
// 車殼模型網格的連通塊（同曳引機 pkComp）：點到的那一塊的中心與尺寸（車身座標：x 往前、y 往上、z 往右；10 單位 ≈ 1 m）
const CPKC = new WeakMap();
function carComp(m, vi) {
  const g = m.geometry, pa = g.attributes.position; if (!pa) return null;
  let C = CPKC.get(g);
  if (!C) {
    const n = pa.count, par = new Int32Array(n), key = new Map(), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, un = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
    for (let i = 0; i < n; i++) { par[i] = i; const k = Math.round(pa.getX(i) * 1e4) + ',' + Math.round(pa.getY(i) * 1e4) + ',' + Math.round(pa.getZ(i) * 1e4); const j = key.get(k); if (j === undefined) key.set(k, i); else un(i, j); }
    const ix = g.index, T = ix ? ix.count : n; for (let t = 0; t < T; t += 3) { const a = ix ? ix.getX(t) : t; un(a, ix ? ix.getX(t + 1) : t + 1); un(a, ix ? ix.getX(t + 2) : t + 2); }
    const id = new Int32Array(n), boxes = [], map = new Map(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const r = f(i); let k = map.get(r); if (k === undefined) { k = boxes.length; map.set(r, k); boxes.push(new THREE.Box3()); } id[i] = k; boxes[k].expandByPoint(v.fromBufferAttribute(pa, i)); }
    CPKC.set(g, C = { id, boxes });
  }
  const b = C.boxes[C.id[vi]]; if (!b) return null;
  m.updateWorldMatrix(true, false); car.updateMatrixWorld();
  const bb = b.clone().applyMatrix4(m.matrixWorld).applyMatrix4(car.matrixWorld.clone().invert());
  return { c: bb.getCenter(new THREE.Vector3()), s: bb.getSize(new THREE.Vector3()) };
}
// 車殼模型：滑鼠點到的位置（p，車身座標）與那一塊（c 中心、s 尺寸）→ 專屬名稱；null ＝用群組名稱（classify 的 sub）。結尾 ? ＝推測（模型很簡化，依位置判斷）
// 位置依據：車殼模型量得（research/pick_map_car.md）；Countach 配置見 lambocars LP400 規格（側置雙水箱、NACA 進氣口裡的門把、鋼管空間車架）
function carPkName(m, h) {
  const u = m.userData; if (!u.nm || !h || !h.point) return null;
  const nm = glbKey(u.nm), p = car.worldToLocal(h.point.clone()), S = p.z < 0 ? '左' : '右', ap = Math.abs(p.z);
  const cp = h.face ? carComp(m, h.face.a) : null, c = cp ? cp.c : p, s = cp ? cp.s : new THREE.Vector3(), mx = Math.max(s.x, s.y, s.z);
  if (/Wheel2A|Exhausts|Spoiler|Skirts|Mirror|AnimatedHeadLight|BumperChassis|FendersChassis|Glass6/.test(nm) || CALIPER.test(nm)) return null;
  if (/Wheel[FR]L6/.test(nm)) return posZh(p) + (Math.max(s.x, s.y) < 0.7 ? '輪圈螺帽' : Math.max(s.x, s.y) < 1.8 ? '中央輪蓋' : '輪圈');
  if (/SteeringWheel/.test(nm)) return null;
  if (/Door[LR]_Glass/.test(nm)) return S + '車門窗框';
  if (/Door[LR]/.test(nm)) return mx < 0.7 && Math.abs(c.x - 11.3) < 0.6 ? S + '車門把手' : p.x > 9.3 && p.x < 13.6 && p.y > 4.6 && p.y < 6.4 ? S + 'NACA 進氣口' : null;
  if (/Hood/.test(nm)) return s.x < 1 && c.x > 32.5 ? '車頭徽章?' : null;
  if (/Boot/.test(nm)) return Math.max(s.x, s.z) < 1.2 || (s.y > 3 && s.z < 1) ? '引擎蓋通風百葉' : s.z > 6 && s.x < 1 ? '引擎蓋鉸鏈?' : null;
  if (/TailLight/.test(nm)) return Math.abs(c.z) < 1 ? '車尾徽章' : null;
  if (/FenderF/.test(nm)) return Math.abs(c.z) > 8 && s.x < 1.3 ? S + '側方向燈?' : c.x > 30 && s.x < 3.2 && s.y < 1 ? S + '前方向燈?' : null;
  if (/FendersR/.test(nm)) return c.x < -4 && Math.abs(c.z) > 8 && s.x < 1.3 ? S + '後側反光片?' : ap > 5.2 ? S + (p.x > 6 && p.y > 6.4 ? '側進氣盒（往側水箱）' : '後輪拱與側進氣格柵') : '引擎室飾板';
  if (/BumperF|BumperR/.test(nm)) return null;
  if (/Interior/.test(nm)) {
    if (c.y > 8 && Math.abs(c.z) < 1.5 && s.z < 3) return '車內後視鏡';
    if (Math.abs(c.z) < 0.8 && c.x > 16.5 && c.x < 18.5 && s.y > 0.8 && s.y < 1.5) return '排檔桿';
    if (ap > 2 && ap < 6 && p.x > 9.5 && p.x < 16.8 && p.y < 7.9) return S + '座椅';
    if (p.x > 19.3 && p.y > 3.6) return '儀表板';
    if (ap < 1.8 && p.x > 10.5) return '中央通道';
    if (p.y < 2) return '座艙地板';
    return p.x < 11 ? '座艙後隔板' : null;
  }
  if (/SuspensionF/.test(nm)) return mx < 0.8 ? S + '前懸吊襯套?' : s.z > 8 ? '前防傾桿?' : s.y > 1.7 ? S + '前彈簧避震器?' : S + '前懸吊 A 臂?';
  if (/SuspensionR/.test(nm)) return mx < 0.8 ? S + '後懸吊襯套?' : s.z > 5 ? '後副車架橫樑?' : s.x > 3 ? S + '後縱向拉桿?' : s.y > 1.7 ? S + '後彈簧避震器?' : S + '後下 A 臂?';
  if (u.sys === 'chassis') return ap > 6.5 && p.y < 3.5 ? S + '門檻' : null;   // 車架（車殼模型的下半車身：側面下緣是門檻）
  // 車身鈑金（Chassis6，一整片）：依點到的位置
  if (p.y < 1.6) return '車底板';
  if (p.x > 26.5) return ap > 5 ? S + '前葉子板' : '車頭鈑金';
  if (p.x > 18) return ap > 5.5 ? S + '前葉子板' : p.y > 6.6 ? '擋風玻璃框' : '前圍板';
  if (p.y > 7.3 && p.x > 9) return ap < 5 ? '車頂' : S + '車頂側樑';
  if (p.x > 6.5 && p.x < 11 && p.y > 6.3 && ap > 4.5) return S + '側進氣盒（往側水箱）';
  if (p.x < 9 && p.y > 5.8 && ap < 5) return '引擎室頂框';
  if (p.x < -2) return '車尾鈑金';
  if (p.x < 8 && ap > 5) return S + '後葉子板';
  return null;
}
PK = MP.createPicker({ model: 'car', canvas, stage, camera,
  items: () => { const out = FLW ? FLW.pickables() : []; for (const list of Object.values(bySys)) for (const it of list) if (it.kind === 'solid' && it.mesh.isMesh) out.push(it.mesh); return out; },   // FLW：流體管路（流體外觀時）
  classify: m => (/^fl_/.test(m.userData.pid || '') ? { pid: m.userData.pid, gk: 'p:' + m.userData.pid } : carPkClassify(m)), name: carPkName,
  skip: m => !!(m.material && m.material.transparent && m.userData.sys === 'body' && !m.userData.nm),
  isGhost: mat => mat === ghostMat || !!(ORB && ORB.isFade(mat)) || LOOK.isFlowGhost(mat),   // 遮擋淡出（mach-orbit.js）、流體外觀淡化的零件點不到，點得到後面的
  enabled: () => active() && !cs.drive,
  open: (g, h) => showPart((h && h.pid) || g.pid, g.sub, h && h.name, h && h.point) });
window.CAR_LAB = { THREE, cs, E, drive, scene, camera, controls, renderer, car, RIG, glb, bySys, LAB, chassis, applyFocus, get WH() { return WH; }, go, markDirty };   // 測試用
window.__carPick = PK; window.__carPkName = carPkName;   // 測試用（/home/claude/work_w2/scripts/pickmap_car.js 產生 research/pick_map_car.md）
function showPart(pid, sub, name, at) {
  pkPart = pid; sec.classList.add('open'); panelEl.hidden = false;
  info.innerHTML = MP.partCard('car', pid, sub, name); info.scrollTop = 0;
  const x = q('pk-close'); if (x) x.addEventListener('click', closePart);
  const lk = q('pk-look'); if (lk) lk.addEventListener('click', () => { if (ORB && at) ORB.focus(at); });   // 看這裡：旋轉中心移到點到的位置
  info.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { pkPart = null; PK.select(null); }));
}
function closePart() {
  if (!pkPart) return; pkPart = null; PK.select(null);
  if (cs.open) render(); else { sec.classList.remove('open'); panelEl.hidden = true; }
}
addEventListener('keydown', e => { if (e.key === 'Escape' && pkPart && active()) closePart(); });

// ---------- 右上系統目錄：統一章節表（js/core/chapters.js）；不適用汽車的章節灰色不可點 ----------
// 每一章都和無人機一樣可展開：點章名展開小節（有系統色的章同時只顯示該系統），點小節打開說明欄；1 簡介不隔離系統
const LG_SYS = { '2': ['engine', 'valve', 'fuel', 'cooling', 'electric', 'ignition'], '3': ['drive'], '5': ['wheel', 'steer'], '6': ['wheel', 'susp', 'chassis'] };
let lgOpen = null;
function buildLegend() {
  const t = legend.querySelector('.t'); t.setAttribute('role', 'button'); t.tabIndex = 0; t.setAttribute('aria-expanded', 'false');
  const tg = () => t.setAttribute('aria-expanded', legend.classList.toggle('open'));   // 手機版目錄收合：滑鼠、Enter、Space 都能展開（同無人機 legend.js）
  t.addEventListener('click', tg); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
  for (const g of CH.CH) {
    const box = document.createElement('div'); box.className = 'grp'; box.dataset.grp = g.n;
    const sys = LG_SYS[g.n] || [], subs = g.subs || [g], ok = subs.some(s => CH.state(s, 'car') === 'ok');
    const sw = [...new Set(sys.map(k => SYS[k].color))].map(c => `<i style="background:${c}"></i>`).join('') || '<i style="background:var(--bg)"></i>';
    const tag = st => `<span class="st">${CH.TAG[st]}</span>`;
    const gname = CH.nm(g, 'car');
    if (!ok) box.innerHTML = `<button type="button" class="gb dis" disabled><span class="sw">${sw}</span><span class="gn">${g.n}</span>${gname}${tag(subs.some(s => CH.state(s, 'car') === 'todo') ? 'todo' : 'na')}</button>`;
    else if (!g.subs) box.innerHTML = `<button type="button" class="gb" data-s="${g.car}"><span class="sw">${sw}</span><span class="gn">${g.n}</span>${gname}</button>`;
    else box.innerHTML = `<button type="button" class="gb" aria-pressed="false" aria-expanded="false"><span class="sw">${sw}</span><span class="gn">${g.n}</span>${gname}<span class="car">▾</span></button>
      <div class="sub" hidden>${g.subs.map(s => CH.state(s, 'car') === 'ok' ? `<button type="button" data-s="${s.car}"><span class="gn">${s.n}</span>${CH.nm(s, 'car')}</button>` : `<button type="button" class="dis" disabled><span class="gn">${s.n}</span>${CH.nm(s, 'car')}${tag(CH.state(s, 'car'))}</button>`).join('')}</div>`;
    box.addEventListener('click', e => { const b = e.target.closest('[data-s]');
      if (b) { go(+b.dataset.s); if (matchMedia('(max-width: 860px)').matches) { legend.classList.remove('open'); legend.querySelector('.t').setAttribute('aria-expanded', 'false'); } return; }
      const gb = e.target.closest('.gb'); if (gb && !gb.disabled && g.subs) { lgOpen = lgOpen === g.n ? null : g.n; cs.iso = lgOpen && sys.length ? sys : null; if (cs.open && lgOpen && sys.length) { cs.open = false; sec.classList.remove('open'); panelEl.hidden = true; } applyFocus(); markLegend(); } });
    legend.appendChild(box);
  }
  const note = document.createElement('div'); note.className = 'iso-note'; note.hidden = true; legend.appendChild(note);
  note.addEventListener('click', e => { if (e.target.closest('button')) { lgOpen = null; cs.iso = null; applyFocus(); markLegend(); } });
}
function markLegend() {
  const cur = cs.open ? NUM[cs.step] : null;
  legend.querySelectorAll('.grp').forEach(box => { const n = box.dataset.grp, gb = box.querySelector('.gb'); if (gb.disabled) return;
    const on = lgOpen === n || (cur && cur.startsWith(n + '.'));
    gb.setAttribute('aria-pressed', !!(lgOpen === n || (cur && cur === n))); if (gb.hasAttribute('aria-expanded')) gb.setAttribute('aria-expanded', !!on);
    const sub = box.querySelector('.sub'); if (sub) sub.hidden = !on;
    box.querySelectorAll('.sub [data-s]').forEach(b => b.setAttribute('aria-pressed', !!(cs.open && +b.dataset.s === cs.step))); });
  const note = legend.querySelector('.iso-note'), g = CH.CH.find(x => x.n === lgOpen);
  note.hidden = !cs.iso || !g; if (g) note.innerHTML = `僅顯示 ${g.n} ${CH.nm(g, 'car')}・<button type="button">顯示全部</button>`;
  legend.hidden = !!cs.drive;
}
buildLegend();

function upd() {
  const n = cs.target;
  put('o-c-rpm', fmt(n) + ' rpm');
  put('r-vd', fmt(Vd * 1e6) + ' cc'); put('r-vp', fmt(2 * ENG.stroke * n / 60, 1) + ' m/s'); put('r-pps', fmt(n / 60 * 6) + ' 次/s');
  put('r-gap', '60°'); put('r-tq', fmt(Trated) + ' N·m'); put('r-bmep', fmt(bmep, 1) + ' bar');
  const VT = EN.VT; put('r-camn', fmt(n / 2) + ' rpm'); put('r-overlap', VT.ivo + VT.evc + '°'); put('r-inopen', fmt((180 + VT.ivo + VT.ivc) / (6 * n) * 1000, 1) + ' ms');
  put('r-cmpv', fmt((180 + 10 + 40) / (6 * TR.rated) * 1000, 1) + ' ms');
  const etaT = CARB.etaV * (0.08 + 0.92 * LAB.thr / 100), dV = LAB.dV / 1000;   // 2.3 節氣門開度 → 容積效率（線性近似，估計值）；文氏管喉徑
  const Qa = Vd * n / 120 * etaT, Qt = Qa / 12, vv = Qt / (Math.PI / 4 * dV ** 2), dp = 0.5 * CARB.rho * vv * vv;
  const mF = ENG.kW * CARB.bsfc / 1000, QaR = Vd * ENG.rated / 120 * CARB.etaV;
  put('r-qa', fmt(Qa * 1000) + ' L/s'); put('r-qt', fmt(Qt * 1000, 1) + ' L/s'); put('r-vv', fmt(vv) + ' m/s'); put('r-dp', `${fmt(dp)} Pa（${fmt(dp / 1000, 2)} kPa）`);
  put('r-fuel', `${fmt(mF)} kg/h（約 ${fmt(mF / CARB.rhoF)} L/h）`); put('r-afr', `${fmt(QaR * CARB.rho * 3600 / mF, 1)} : 1（額定點）`);
  put('c-carb', `= ½ × ${CARB.rho} × ${fmt(vv)}² = <b>${fmt(dp)} Pa</b>`);
  put('r-order', EN.ORDER.join('-')); put('r-gap2', '60°（每排 120°）'); put('r-spd', fmt(n / 120 * 6, 1) + ' 次/s'); put('r-adv', fmt(advNow(n)) + '° BTDC' + (LAB.advM === 'auto' ? '（自動）' : `（手動；自動曲線 ${fmt(advOf(n))}°）`)); put('r-advt', fmt(advNow(n) / (6 * n) * 1000, 2) + ' ms');
  put('r-tcomp', `${fmt(300 * Math.pow(ENG.cr, 0.35) - 273)} °C vs ${fmt(300 * Math.pow(TR.cr, 0.35) - 273)} °C`);
  const Pf = ENG.kW / COOLQ.eta, Qc = Pf * COOLQ.share;
  put('r-qf', fmt(Pf) + ' kW'); put('r-qc', fmt(Qc) + ' kW'); put('r-flow', fmt(Qc / (4.18 * COOLQ.dT) * 60) + ' L/min');
  put('r-ratio', fmt(EN.RING / EN.PINION) + ' : 1'); put('r-stn', fmt(ENG.crank * EN.RING / EN.PINION) + ' rpm');
  put('r-tc', `${fmt(Tclutch)} N·m`); put('r-sfc', `${fmt(Tclutch / ENG.Tmax, 2)} 倍`);
  put('c-tc', `= ${CL.mu} × ${fmt(CL.F)} × ${CL.n} × ${CL.rm} = <b>${fmt(Tclutch)} N·m</b>`);
  const ig = CD.GEAR_I[cs.gear];
  put('c-ig', ig ? `${GEARS.find(x => x[0] === cs.gear)[1]}：i = <b>${fmt(Math.abs(ig), 3)}</b>${ig < 0 ? '（經惰輪反向）' : ''}` : '空檔：沒有齒輪被鎖到輸出軸');
  // 4 欄（說明欄窄）：齒比 i 後面括號是總減速比；8,000 rpm 車速見 6.1，相鄰齒比見首段
  const tg = q('t-gears'); if (tg) tg.innerHTML = `<tr><th>檔</th><th>齒比 i（總減速比）</th><th>7,000 rpm 車速</th><th>${fmt(LAB.nShift)} rpm 升檔後</th></tr>` + ['1', '2', '3', '4', '5', 'R'].map((g, j, a) => `<tr${g === cs.gear ? ' class="tr-ctl-on"' : ''}><td>${g}</td><td>${fmt(Math.abs(CD.GEAR_I[g]), 3)}（${fmt(Math.abs(ratioOf(g)), 2)}）</td><td>${fmt(vAt(g, 7000))} km/h</td><td>${j < 4 ? fmt(LAB.nShift * CD.GEAR_I[a[j + 1]] / CD.GEAR_I[g]) + ' rpm' : '—'}</td></tr>`).join('');
  const kk = cs.turn ? Math.sign(cs.turn) * VEH.Br / 2 / (VEH.Rmin / Math.abs(cs.turn)) : 0;
  put('c-diff', cs.turn ? `R = ${fmt(VEH.Rmin / Math.abs(cs.turn), 1)} m：左右輪速比 ${fmt((1 - kk) / (1 + kk), 3)}` : '直行：左右同速，行星小齒輪不自轉');
  put('o-c-turn', cs.turn ? `${cs.turn > 0 ? '左' : '右'} ${fmt(VEH.Rmin / Math.abs(cs.turn), 1)} m` : '直行');
  updLab();
}

// 本節控制的結果（每次輸入與每幀呼叫；put() 只在內容改變時才寫 DOM）
function updLab() {
  if (AXC.visible !== !!labOn(16)) { AXC.visible = !!labOn(16); markDirty(); }   // 1.2 座標軸（布林值：three.js 只有 visible === false 才不畫）
  if (!info.querySelector('.tr-ctl-lab')) return;
  for (const [id, [k, f]] of Object.entries(LC)) { const el = q(id); if (!el) continue; if (!el.dataset.init) { el.value = LAB[k]; el.dataset.init = '1'; } put('o-' + id, f(LAB[k])); }
  const n = cs.target, nA = Math.max(ENG.idle, cs.rpm), run = cs.run && cs.crankT <= 0, w = n * TAU / 60;
  switch (cs.step) {
    case 0: { const m = mTot(), i = Math.abs(ratioOf(cs.gear)), v = run && i ? Math.abs(vAt(cs.gear, cs.rpm)) / 3.6 : 0, Fg = VEH.mu * VEH.rearShare * m * g0;
      const Fd = i ? Tof(nA) * i * VEH.eta / VEH.r : 0, F = Math.min(Fd, Fg), Fr = VEH.crr * m * g0 + 0.5 * 1.2 * VEH.CdA * v * v, a = i ? (F - Fr) / m : 0, sag = LAB.m * g0 / (4 * LAB.kS * 1000);
      put('r-F0', i ? `${fmt(F / 1000, 1)} kN${Fd > Fg ? '（受後輪抓地力限制：會打滑）' : ''}` : '0（空檔）', Fd > Fg); put('r-a0', i ? `${fmt(a, 1)} m/s²（${fmt(a / g0, 2)} g）` : '—');
      put('r-pw', `${fmt(ENG.kW / (m / 1000))} kW/t`); put('r-sag', `${fmt(sag * 1000, 1)} mm（3D 放大 3 倍）`);
      put('c-acc', i ? `= (${fmt(F)} − ${fmt(Fr)}) ÷ ${fmt(m)} = <b>${fmt(a, 2)} m/s²</b>` : '空檔：沒有驅動力'); break; }
    case 1: { const T = Tof(n) * LAB.load / 100, P = T * w, Vs = Vd / 12, Vc = Vs / (LAB.cr - 1), p2 = Math.pow(LAB.cr, 1.35), eta = 1 - Math.pow(LAB.cr, -0.35);
      put('r-T1', `${fmt(T)} N·m（全負載 ${fmt(Tof(n))}）`); put('r-P1', `${fmt(P / 1000)} kW（${fmt(P / 745.7)} hp）`); put('r-p2', `${fmt(p2, 0)} bar`); put('r-vc', `${fmt(Vc * 1e6, 1)} cc`);
      put('r-eta', `${fmt(eta * 100, 1)}%（理論上限；實際約 25–30%）`); put('r-knock', LAB.cr > 11 ? '容易爆震（推測：1970 年代高辛烷值汽油約只撐到 10.5–11）' : '一般不會爆震', LAB.cr > 11);
      put('c-cr', `η = 1 − 1 ÷ ${fmt(LAB.cr, 1)}<sup>0.35</sup> = <b>${fmt(eta * 100, 1)}%</b>；p₂ = 1 × ${fmt(LAB.cr, 1)}<sup>1.35</sup> = <b>${fmt(p2, 0)} bar</b>`); break; }
    case 2: { const Rm = ENG.stroke / 2, Lm = ENG.rod, sOf = a => Rm * Math.cos(a * D2R) + Math.sqrt(Lm * Lm - (Rm * Math.sin(a * D2R)) ** 2), Vc = ENG.stroke / (ENG.cr - 1);
      const reff = (Vc + Rm + Lm - sOf(180 + LAB.ivc)) / Vc, rexp = (Vc + Rm + Lm - sOf(180 - LAB.evo)) / Vc, dur = EN.VT.ivo + 180 + LAB.ivc;
      put('r-reff', `${fmt(reff, 1)} : 1（幾何 ${ENG.cr} : 1）`); put('r-rexp', `${fmt(rexp, 1)} : 1`); put('r-indur', `${dur}°`);
      put('r-hint', LAB.ivc > 60 ? '晚關：高轉速時氣流慣性還在灌進來，高轉有利；低轉時會被推回進氣道' : '早關：低轉扭力好，高轉吸不飽');
      put('c-reff', `IVC = 下死點後 ${LAB.ivc}°（曲柄角 ${180 + LAB.ivc}°）→ r<sub>eff</sub> = <b>${fmt(reff, 1)}</b>`); break; }
    case 3: { const etaT = CARB.etaV * (0.08 + 0.92 * LAB.thr / 100), pm = 100 * etaT / CARB.etaV, Qt = Vd * n / 120 * etaT / 12, A = Math.PI / 4 * (LAB.dV / 1000) ** 2, vv = Qt / A;
      put('r-pman', `${fmt(pm)} kPa`); put('r-thrA', `${fmt(LAB.thr * 0.8)}°`);
      put('r-vv2', `${fmt(vv, 1)} m/s${vv > 30 ? '（平均就這麼快：喉徑太小，高轉吸不飽，估計值）' : vv < 5 ? '（負壓弱：低轉、小油門時主要靠怠速油路供油，推測）' : ''}`, vv > 30); break; }
    case 4: { const c = coolCalc(), Td = Math.max(85, c.Tw); put('r-tw0', `${fmt(CW.T)} °C`, CW.T > 110);
      put('r-tw', `${fmt(Td)} °C`, c.Tw > 110);
      put('r-cwtxt', coolTxt()); put('r-tfree', `${fmt(c.Tw)} °C`); put('r-qc2', `${fmt(c.Qc / 1000, 1)} kW（路面所需軸功率 ${fmt(c.Pr / 1000, 1)} kW）`); put('r-vair', `${fmt(c.Vair, 2)} m³/s（車速帶進 ${fmt(c.ram, 2)}）`);
      put('r-fan2', c.on ? (LAB.fan === 'on' ? '常開' : '自動：溫度高，風扇開') : LAB.fan === 'off' ? '關閉' : '自動：溫度夠低，風扇不轉');
      put('c-tw', `T<sub>水</sub> = ${LAB.amb} + ${fmt(c.Qc / 1000, 1)} kW ÷ (${COOLA.eps} × ${COOLA.rho} × ${fmt(c.Vair, 2)} × ${COOLA.cp}) = <b>${fmt(c.Tw)} °C</b>`); break; }
    case 5: { const c = crankCalc();
      put('r-ncr', `${fmt(c.n)} rpm`, !c.ok); put('r-icr', `${fmt(c.I)} A`); put('r-tdrag', `${fmt(Tdrag(LAB.tc))} N·m`); put('r-stn', fmt(c.n * ST.i) + ' rpm');
      put('c-cr2', `I = ${fmt(Tdrag(LAB.tc))} ÷ (${ST.i} × ${ST.k}) = ${fmt(c.I)} A；ω = (${fmt(LAB.vbat, 1)} − ${fmt(c.I)} × ${ST.R}) ÷ ${ST.k} = <b>${fmt(c.n * ST.i * TAU / 60)} rad/s</b>`); break; }
    case 6: { const mbt = advOf(n), adv = advNow(n), pk = mbt + 15 - adv, loss = Math.min(1, 0.0003 * (pk - 15) ** 2), knock = adv > mbt + 6 && LAB.load > 60;
      put('r-pk', pk < 0 ? `上死點前 ${fmt(-pk)}°` : `上死點後 ${fmt(pk)}°`, pk < 0); put('r-loss', `${fmt(loss * 100, 1)}%`, loss > 0.05);
      put('r-knock2', knock ? '太早點火＋高負載：會爆震（knock）' : '不會爆震', knock);
      put('c-pk', `θ<sub>峰</sub> = θ<sub>燃</sub> − 提前角 = ${fmt(mbt + 15)}° − ${fmt(adv)}° = <b>${fmt(pk)}° ATDC</b>`); break; }
    case 7: { const Tmax = LAB.clMu * LAB.clF * CL.n * CL.rm, k = clK(), Te = Tmax * k, Teng = run ? Tof(nA) : 0;
      put('r-tc', `${fmt(Tmax)} N·m`); put('r-tcE', `${fmt(Te)} N·m`); put('r-sfc', `${fmt(Tmax / ENG.Tmax, 2)} 倍（引擎最大 ${ENG.Tmax} N·m）`, Tmax < ENG.Tmax);
      put('r-cst2', k <= 0 ? '分離' : Te < Teng ? '全油門會打滑' : k < 1 ? '半踩，不打滑' : '接合', k > 0 && Te < Teng);
      put('c-tc', `= ${fmt(LAB.clMu, 2)} × ${fmt(LAB.clF * k)} × ${CL.n} × ${CL.rm} = <b>${fmt(Te)} N·m</b>`); break; }
    case 8: { const g = /^[1-4]$/.test(cs.gear) ? cs.gear : '1', i1 = CD.GEAR_I[g], i2 = CD.GEAR_I[String(+g + 1)], n2 = LAB.nShift * i2 / i1;
      put('r-drop', `${g} → ${+g + 1} 檔：${fmt(LAB.nShift)} → ${fmt(n2)} rpm（車速 ${fmt(vAt(g, LAB.nShift))} km/h）`);
      put('c-shift', `n₂ = ${fmt(LAB.nShift)} × ${fmt(i2, 3)} ÷ ${fmt(i1, 3)} = <b>${fmt(n2)} rpm</b>`); break; }
    case 9: { const s = diffCalc();
      put('r-dN', `${fmt(s.N / 1000, 2)} kN`); put('r-dF', `${fmt(s.F / 1000, 2)} kN（需要 ${fmt(s.need / 1000, 2)} kN）`, s.slip);
      put('r-dS', s.slip ? '左輪空轉' : '不打滑', s.slip);
      put('c-dl', `開放式 = 2 × ${fmt(LAB.muL, 2)} × ${fmt(s.N)} = ${fmt(s.Fopen)} N；限滑 = min((μ<sub>左</sub> + μ<sub>右</sub>) N, μ<sub>左</sub> N (1 + ${DF.tbr})) = <b>${fmt(s.Flsd)} N</b>`); break; }
    case 10: { const a = layCalc('cnt'), b = layCalc('std'), c = LAB.lay === 'std' ? b : a;
      put('r-lw', `${fmt((1 - c.rear) * 100)} : ${fmt(c.rear * 100)}`); put('r-lcg', `${fmt(c.xcg, 2)} m`);
      put('r-lI', `${fmt(c.I)} kg·m²（Countach ${fmt(a.I)}、一般 ${fmt(b.I)}）`);
      put('c-lI', `I = ${LAYM.eng} × (${fmt(LAYM.xEng, 2)} − ${fmt(c.xcg, 2)})² + ${LAYM.gb} × (${fmt(c.xg, 2)} − ${fmt(c.xcg, 2)})² = <b>${fmt(c.I)} kg·m²</b>`); break; }
    case 11: { const s = steerCalc(), xr = 0.009 * Math.abs(LAB.sw) * D2R;
      put('r-dmean', `${fmt(s.d / D2R, 1)}°`); put('r-R', s.d > 1e-3 ? `${fmt(s.Rr, 1)} m` : '直行');
      put('r-ack', s.d > 1e-3 ? `內 ${fmt(s.din / D2R, 1)}°／外 ${fmt(s.dout / D2R, 1)}°` : '0°'); put('r-rack', `${fmt(xr * 1000)} mm`); put('r-Dt', s.d > 1e-3 ? `${fmt(2 * (s.Rr + VEH.Bf / 2 + 0.3), 1)} m` : '直行'); put('r-swr', `${fmt(VEH.swRatio, 1)} : 1`);
      put('c-ack', s.d > 1e-3 ? `δ<sub>內</sub> = atan(${VEH.L} ÷ (${fmt(s.Rr, 2)} − ${VEH.Bf / 2})) = <b>${fmt(s.din / D2R, 1)}°</b>；δ<sub>外</sub> = <b>${fmt(s.dout / D2R, 1)}°</b>` : '直行：兩輪都 0°'); break; }
    case 12: { const s = suCalc();
      put('r-f', `${fmt(s.f, 2)} Hz`); put('r-fw', `${fmt(s.fw, 1)} Hz`); put('r-cw0', `${fmt(s.ms * g0)} N`); put('r-ssag', `${fmt(s.sag * 1000)} mm`); put('r-dF2', `${fmt(s.dF)} N`, s.dF > s.ms * g0);
      put('c-f', `f = √(${fmt(s.k)} ÷ ${fmt(s.ms)}) ÷ 2π = <b>${fmt(s.f, 2)} Hz</b>`); break; }
    case 13: { const b = brakeCalc();
      put('r-bp', `${fmt(b.p / 1e5, 1)} bar`); put('r-bT', `前 ${fmt(b.Tf)}／後 ${fmt(b.Tr)} N·m（每輪）`);
      put('r-ba', `${fmt(b.a, 1)} m/s²`, b.lockF || b.lockR);
      put('r-bd', isFinite(b.d) ? `${fmt(b.d, b.d < 99.95 ? 1 : 0)} m` : '停不下來'); put('r-block', b.lockF && b.lockR ? '前後輪' : b.lockF ? '前輪' : b.lockR ? '後輪' : '沒有'); put('r-bE', `${fmt(b.E / 1e6, 2)} MJ`);
      put('r-bdT', `${fmt(b.dT)} K${b.dT > 300 ? '（太燙：來令片會熱衰退 fade）' : ''}`, b.dT > 300);
      put('c-bT', `T<sub>前</sub> = 2 × ${BKC.mu} × ${fmt(b.p / 1e5, 1)} bar × ${fmt(2 * Math.PI / 4 * BKC.dpF ** 2 * 1e4, 1)} cm² × ${BKC.rF} m = <b>${fmt(b.Tf)} N·m</b>`); break; }
    case 14: { const p = perfCalc();
      put('r-vmax', `${fmt(p.vmax * 3.6)} km/h`); put('r-vpow', `${fmt(p.vPow * 3.6)} km/h`); put('r-vrev', `${fmt(p.vRev * 3.6)} km/h`);
      put('r-t100', p.t100 ? `${fmt(p.t100, 1)} s` : '—'); put('r-t200', p.t200 ? `${fmt(p.t200, 1)} s` : '到不了');
      put('c-vmax', `η P = ${fmt(p.Pw / 1000)} kW = (C<sub>rr</sub> m g + ½ × 1.2 × ${fmt(p.CdA, 2)} v²) v → v = <b>${fmt(p.vPow * 3.6)} km/h</b>`); break; }
    case 15: { const m = mTot(), P = ENG.kW;
      put('r-sysC', ({ all: '全部系統', engine: '引擎（第 2 章）', drive: '傳動（第 3 章）', chassis: '底盤：轉向、懸吊、車輪（第 5、6 章）', body: '車身與座艙' })[LAB.sysV]);
      put('r-pw', `${fmt(P * 1000 / m, 0)} W/kg（${fmt(m / (P * 1.341), 1)} kg/hp）`); put('r-pwT', `${fmt(47.7 * 1000 / 1850, 0)} W/kg（${fmt(1850 / 64, 1)} kg/hp）`);
      put('r-pwR', `${fmt(P * 1000 / m / (47.7 * 1000 / 1850), 1)} 倍`); break; }
    case 16: { const r = rollCalc();
      put('r-ssf', `${fmt(r.ssf, 2)} g`); put('r-slide', `${fmt(VEH.mu, 2)} g`); put('r-dN', `${fmt(r.dN)} N（每側 ${fmt(r.N)} N 的 ${fmt(r.dN / r.N * 100)}%）`);
      put('r-mode', r.mode === 'ok' ? '輪胎抓得住，正常過彎' : r.mode === 'slide' ? '輪胎先側滑（不會翻）' : '會先翻車（重心太高）', r.mode !== 'ok');
      put('c-ssf', `SSF = ${fmt(r.t, 2)} ÷ (2 × ${fmt(LAB.hcg, 2)}) = <b>${fmt(r.ssf, 2)}</b>`); break; }
  }
}

// ---------- 迷你圖 ----------
function drawPiston(th) {
  const c = q('cv-pis'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted } = p;
  const c1 = EN.CYLS[0], Lp = 6, Bp = 16, X = a => Lp + a / 720 * (w - 2 * Lp), smin = EN.L - EN.R, smax = EN.L + EN.R, Y = s => 8 + (smax - s) / (smax - smin) * (h - Bp - 16);
  const cols = { pow: '#ff6b35', ex: '#9aa1a9', in: '#74c0fc', comp: '#4c6ef5' };
  [[0, 'pow'], [180, 'ex'], [360, 'in'], [540, 'comp']].forEach(([a, k]) => { g.fillStyle = cols[k] + '33'; g.fillRect(X(a), 4, X(a + 180) - X(a), h - Bp - 6); g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; g.fillText(EN.STROKE_TXT[k], X(a) + 4, 15); });
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); for (let a = 0; a <= 720; a += 4) { const s = EN.sOf(a * D2R); a ? g.lineTo(X(a), Y(s)) : g.moveTo(X(a), Y(s)); } g.stroke();
  const ψ = EN.phaseOf(c1, th); g.fillStyle = '#d9480f'; g.strokeStyle = '#1c2a3a'; g.beginPath(); g.arc(X(ψ), Y(EN.sOf(ψ * D2R)), 4.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText('第 1 缸活塞位置 · 0–720°（0 = 壓縮上死點）', Lp, h - 3);
  put('c-pis', `第 1 缸 φ − β = ${fmt(ψ % 360)}°：s = <b>${fmt(EN.sOf(ψ * D2R) * 100)} mm</b>`);
}
function drawValve(th) {
  const c = q('cv-valve'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted } = p;
  const Lp = 6, X = a => Lp + a / 720 * (w - 2 * Lp), Y = l => h - 18 - l * (h - 34);
  for (const [k, col] of [['ex', '#a0714d'], ['in', '#4dabf7']]) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); for (let a = 0; a <= 720; a += 3) { const y = Y(EN.liftOf(a, k)); a ? g.lineTo(X(a), y) : g.moveTo(X(a), y); } g.stroke(); }
  g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; [[0, 'TDC 點火'], [180, 'BDC'], [360, 'TDC'], [540, 'BDC']].forEach(([a, t]) => { g.fillRect(X(a), h - 18, 1, 4); g.fillText(t, X(a) + 2, h - 6); });
  g.fillStyle = '#a0714d'; g.fillText('排氣門', X(230), 14); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(430), 14);
  const ψ = EN.phaseOf(EN.CYLS[0], th); g.strokeStyle = '#1c2a3a'; g.beginPath(); g.moveTo(X(ψ), 6); g.lineTo(X(ψ), h - 18); g.stroke();
}
function drawIgn(th) {
  const c = q('cv-ign'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted, ink } = p;
  const Lp = 8, X = a => Lp + a / 720 * (w - 2 * Lp), t0 = 690, adv = advNow(cs.rpm);
  g.strokeStyle = muted; g.beginPath(); g.moveTo(X(0), h - 30); g.lineTo(X(720), h - 30); g.stroke();
  const now = ((th - t0) % 720 + 720) % 720;
  EN.CYLS.forEach(cy => { const a = ((cy.off - t0) % 720 + 720) % 720, hot = ((now - a + adv) % 720 + 720) % 720 < 22 && cs.run;
    g.fillStyle = cy.b ? '#e2551b' : '#3f63c9'; g.fillRect(X(a) - 2, h - 30 - (hot ? 44 : 26), 4, hot ? 44 : 26);
    g.fillStyle = hot ? '#e8590c' : muted; g.font = (hot ? 'bold ' : '') + '10px IBM Plex Mono, monospace'; g.fillText(String(cy.n), X(a) - 4, h - 16); });
  g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(now), 6); g.lineTo(X(now), h - 24); g.stroke();
  g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; g.fillText('壓縮上死點的曲軸角（藍：1–6 缸、橘：7–12 缸）', Lp, h - 3);
}
let perfDrawn = '';
function drawPerf() {   // 8：各檔在輪上的功率（引擎扭力曲線 × ω × η）與行駛阻力功率，對車速
  const c = q('cv-perf'); if (!c || !c.offsetParent) return; const p = perfCalc(), key = perfKey + c.clientWidth + document.documentElement.dataset.mode; if (key === perfDrawn) return; perfDrawn = key;
  const pp = prep(c); if (!pp) return; const { g, w, h, muted, ink } = pp;
  const Vm = 340, Pm = 300, L0 = 30, B0 = 18, X = v => L0 + v / Vm * (w - L0 - 6), Y = P => h - B0 - P / Pm * (h - B0 - 8);
  g.strokeStyle = muted; g.lineWidth = 1; g.beginPath(); g.moveTo(L0, 6); g.lineTo(L0, h - B0); g.lineTo(w - 4, h - B0); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace';
  for (const v of [0, 100, 200, 300]) g.fillText(String(v), X(v) - 6, h - 5);
  for (const P of [100, 200, 300]) g.fillText(String(P), 2, Y(P) + 3);
  g.fillText('km/h', w - 32, h - B0 - 4); g.fillText('kW', L0 + 4, 14);
  ['1', '2', '3', '4', '5'].forEach((k, j) => { g.strokeStyle = ['#3f63c9', '#3d9a5f', '#d9a42b', '#e2551b', '#c92a2a'][j]; g.lineWidth = 1.5; g.beginPath();
    for (let n = 1500; n <= ENG.rated; n += 100) { const v = vAt(k, n), P = Tof(n) * n * TAU / 60 * VEH.eta / 1000; n > 1500 ? g.lineTo(X(v), Y(P)) : g.moveTo(X(v), Y(P)); } g.stroke(); });
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); for (let v = 0; v <= Vm; v += 4) { const P = p.Fres(v / 3.6) * v / 3.6 / 1000; if (P > Pm) break; v ? g.lineTo(X(v), Y(P)) : g.moveTo(X(v), Y(P)); } g.stroke();
  g.fillStyle = '#e8590c'; g.beginPath(); g.arc(X(p.vmax * 3.6), Y(p.Fres(p.vmax) * p.vmax / 1000), 4, 0, 7); g.fill();
  g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; g.fillText('彩色：1–5 檔輪上功率　黑：阻力功率　橘點：極速', L0 + 40, 14);
}
function drawCylTable(th) {
  const t = q('t-cyl'); if (!t) return;
  const row = b => `<tr><td>${b ? '7–12' : '1–6'}</td>` + EN.CYLS.filter(c => c.b === b).map(c => { const s = EN.STROKE(EN.phaseOf(c, th)); return `<td><small>${c.n}</small><br><span class="tag-${s}">${EN.STROKE_TXT[s]}</span></td>`; }).join('') + '</tr>';
  const html = row(0) + row(1); if (t.innerHTML !== html) t.innerHTML = html;
}

// ---------- 鏡頭 ----------
let tween = null;
function goShot(now) {
  if (ORB) ORB.clear();   // 重設視角、小節鏡頭、駕駛模式：旋轉中心回到預設（mach-orbit.js）
  const [p, t] = STEPS[cs.open ? cs.step : 0].shot, P0 = V3(...p).applyMatrix4(car.matrixWorld), T0 = V3(...t).applyMatrix4(car.matrixWorld);
  const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight, asp = w / Math.max(1, h);
  if (asp < 1.25) P0.sub(T0).multiplyScalar(Math.min(2.6, 1.25 / Math.max(0.35, asp))).add(T0);   // 窄畫面（手機、說明欄打開）：鏡頭拉遠
  if (w < 600) mobFit(P0, T0, w, h);   // 手機：依本節主體（標籤點）重新算距離，讓主體填滿說明欄上方的 3D 區；桌機不變
  if (now || reduceMotion) { camera.position.copy(P0); controls.target.copy(T0); tween = null; controls.update(); return; }
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: P0, t: T0 };
}
// 手機鏡頭：方向與注視點和桌機相同，只改距離。主體 = 本節標籤點（整車節用車身外框）；
// 在 3D 區扣掉上方模型選單（約 52 px）與下方提示（約 30 px）的範圍內，找讓主體填滿約 74%（整車 94%）的最近距離（0.4–1.6 倍）
const FIT_CAR = new Set([0, 14, 15]), _fc = new THREE.PerspectiveCamera(), _fv = new THREE.Vector3();
function mobFit(P0, T0, w, h) {
  const i = cs.open ? cs.step : 0, D = BD.DIM;
  let pts;
  if (FIT_CAR.has(i)) { pts = []; for (const x of [D.x0, D.x0 + D.L]) for (const y of [0, D.H]) for (const z of [-D.W / 2, D.W / 2]) pts.push([x, y, z]); }
  else { try { pts = (LABELS[i] ? LABELS[i]() : []).map(l => l[1]); } catch (e) { pts = []; } }
  if (pts.length < 2) return;
  const W = pts.map(p => new THREE.Vector3(...p).applyMatrix4(car.matrixWorld));
  _fc.copy(camera); _fc.aspect = w / h; _fc.clearViewOffset(); _fc.updateProjectionMatrix();
  const top = 1 - 2 * 52 / h, bot = -1 + 2 * 30 / h, mx = FIT_CAR.has(i) ? 0.94 : 0.74, my = FIT_CAR.has(i) ? 0.92 : 0.74;   // 標籤點多在零件中心：留邊給零件本身
  const yc = (top + bot) / 2, yh = (top - bot) / 2 * my;
  const dir = P0.clone().sub(T0), d1 = dir.length(); dir.normalize();
  const ok = d => { _fc.position.copy(T0).addScaledVector(dir, d); _fc.lookAt(T0); _fc.updateMatrixWorld(true);
    return W.every(p => { _fv.copy(p).project(_fc); return _fv.z < 1 && Math.abs(_fv.x) <= mx && Math.abs(_fv.y - yc) <= yh; }); };
  let lo = d1 * 0.4, hi = d1 * 1.6;
  if (!ok(hi)) return;   // 拉遠也放不下（主體偏一邊）：維持原本
  if (ok(lo)) hi = lo; else for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  P0.copy(T0).addScaledVector(dir, hi * (MFIT[i] || 1));
}
// 標籤點和零件外形差很多的節：再微調（> 1 拉遠：變速箱、凸輪軸；< 1 拉近：差速器、點火）
const MFIT = { 2: 1.1, 6: 0.88, 8: 1.28, 9: 0.72 };
// 車殼建好（或改用示意外形）：疊層收起、畫面淡入（js/topics/mach-intro.js）；直接進整車視角時播開場環繞（可略過；減少動態時不播）
function showReady() {
  if (reduceMotion || cs.open || cs.drive || !active()) { MI.ready('car', canvas); return; }
  goShot(true);
  const tw = tween = MI.intro(camera.position.clone(), controls.target.clone(), camera, controls, () => { if (tween && tween.intro) { tween = null; goShot(true); markDirty(); } }, 2600, car);
  markDirty();
  MI.ready('car', canvas, '', () => { if (tween === tw) tw.go(); });   // 畫面淡入時才開始環繞
}
MI.bindSkip(canvas);

// ---------- 標籤（車身座標） ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; labLayer.setAttribute('aria-hidden', 'true'); stage.appendChild(labLayer);   // 3D 標籤只是視覺提示，螢幕閱讀器不念
const labEls = [];
const bankPt = (b, t, lat = 0, z = 0) => { const bk = EN.BANKS[b], d = EN.dirOf(bk.beta), n = EN.latOf(bk.beta); return E2C(C0.x + d.x * t + n.x * lat, C0.y + d.y * t + n.y * lat, z).toArray(); };
const zR = E.zMax, zF = E.zMin, XF = CD.XF;
const LABELS = [
  () => [['V12 引擎（縱置）', [CD.EX, 8.6, 0]], ['變速箱（座椅之間）', [11.6, 5.8, 0]], ['傳動軸（穿過油底殼）', [4, 2.4, 0]], ['差速器', [0, 1.6, 0]], ['水箱', [4.4, 7.2, 7]], ['離合器', [XF + 0.3, 6.0, 0]]],
  () => (CES && CES.labels(1)) || [['1–6 缸', bankPt(0, 3.4, 0, zR)], ['7–12 缸', bankPt(1, 3.4, 0, zR)], ['活塞', bankPt(1, 1.9, 0, zR + 0.2)], ['連桿', E2C(C0.x + 0.5, C0.y + 0.6, zR + 0.4).toArray()], ['曲軸', E2C(C0.x, C0.y - 0.5, zR + 0.6).toArray()], ['飛輪', [XF, C0.y + EN.FLY_R + 0.2, 0]]],
  () => (CES && CES.labels(2)) || [['進氣凸輪軸', bankPt(1, EN.CAM_T + 0.2, -0.2, zF + 0.6)], ['排氣凸輪軸', bankPt(1, EN.CAM_T + 0.2, 0.2, zF + 1.4)], ['桶形挺桿', bankPt(0, EN.CAM_T - 0.3, 0.2, zF + 1)], ['氣門', bankPt(0, EN.DECK + 0.1, -0.2, zF + 0.6)], ['正時鏈', E2C(C0.x, C0.y + 1.9, zR + 0.4).toArray()]],
  () => [['化油器（右排切開）', E2C(C0.x + 3.0, C0.y + 3.5, 0).toArray()], ['進氣喇叭口', E2C(C0.x + 3.9, C0.y + 2.75, zF + 0.6).toArray()], ['進氣歧管', E2C(C0.x + 1.9, C0.y + 3.4, 1.5).toArray()], ['節氣門', E2C(C0.x + 2.85, C0.y + 2.7, zR - 0.6).toArray()], ['空氣濾清器外殼', E2C(C0.x - 4.2, C0.y + 3.6, 0).toArray()], ['油箱（60 L）', [5.0, 4.3, 7.4]], ['汽油泵', [9.1, 3.0, 4.7]]],
  () => [['水箱（左右各一）', [4.4, 7.0, 7.0]], ['電動風扇', [4.4, 6.5, 6.3]], ['熱水', COOL.curves[2].getPointAt(0.55).toArray()], ['冷水', COOL.curves[3].getPointAt(0.35).toArray()], ['水泵', ept([E.pumpPos[0] + 0.5, E.pumpPos[1] - 0.45, E.pumpPos[2]]).toArray()], ['皮帶', ept([0.4, 0.75, 3.8]).toArray()]],
  () => [['起動馬達', E2C(E.starter.position.x + 0.3, E.starter.position.y - 0.3, EN.FLY_Z + 0.6).toArray()], ['小齒輪', E2C(E.starter.position.x, E.starter.position.y, EN.FLY_Z).toArray()], ['飛輪齒圈', [XF, C0.y + EN.FLY_R, 0.2]], ['電瓶', [7.3, 7.9, -5.2]], ['正極線', [7.6, 2.0, -0.6]]],
  () => [['分電盤', ept([-1.04, 3.2, zF - 0.4]).toArray()], ['分電盤', ept([1.04, 3.2, zF - 0.4]).toArray()], ['點火線圈', ept([0, 2.45, -2.6]).toArray()], ['高壓線', ept([-0.45, 2.95, 0.4]).toArray()], ['火星塞', ept([0.75, 2.05, 1.6]).toArray()]],
  () => [['飛輪', [XF, C0.y + 1.45, 0]], ['摩擦片', [XF + 0.12, C0.y - 1.35, 0.2]], ['壓板', [XF + 0.22, C0.y + 1.0, 0.75]], ['膜片彈簧', [XF + 0.35, C0.y - 0.55, 0.4]], ['分離軸承', [XF + 0.62, C0.y + 0.4, 0.2]], ['分泵', [XF + 1.35, C0.y + 0.35, -1.7]], ['輸入軸', [XF + 1.0, C0.y - 0.25, 0.1]]],
  () => [['輸入軸', [13.75, CD.CR.y + 0.3, 0]], ['輸出軸（往後穿過油底殼）', [8.7, CD.OUT.y - 0.3, 0.1]], ['套筒 1／2 檔', [12.6, CD.OUT.y - 0.5, 0.3]], ['套筒 3／4 檔', [11.2, CD.OUT.y - 0.5, 0.3]], ['套筒 5／R 檔', [9.8, CD.OUT.y - 0.5, 0.3]], ['排檔桿', [13.0, 7.8, 0]], ['撥叉軸', [14.0, 3.0, -1.1]]],
  () => [['盤形齒輪', [-0.4, CD.OUT.y + 1.05, 0.35]], ['小齒輪', [1.1, CD.OUT.y + 0.35, 0]], ['行星小齒輪', [0, CD.OUT.y + 0.35, -0.1]], ['半軸', [0, 3.2, 3.6]], ['等速萬向節', [0, 3.4, 1.5]], ['傳動軸', [2.6, CD.OUT.y + 0.2, 0]]],
  () => [['曲軸（輸出端朝前）', [XF - 0.6, C0.y + 0.2, 0]], ['離合器', [XF + 0.3, C0.y + 1.4, 0]], ['變速箱', [11.2, 5.4, 0]], ['折返的傳動軸', [5, CD.OUT.y - 0.1, 0]], ['盤形齒輪＋差速器', [0, 1.5, 0]]]
    .concat(labOn(10) ? [['重心', [LAYV.cg.position.x, 5.2, 0]]].concat(LAB.lay === 'std' ? [['變速箱（一般中置）', [LAYM.xGb.std * 10, 5.2, 0]]] : []) : []),
  () => LAB.vw11 === 'col' ? [['方向盤', [BD.SW.c[0], BD.SW.c[1] + 1.9, BD.SW.c[2]]], ['中間軸', [22.6, 5.2, -3.1]], ['萬向節', [25.3, 4.3, -2.9]], ['離合器踏板', [21.7, 3.0, -4.2]], ['煞車踏板', [21.7, 2.7, -3.5]], ['油門踏板', [21.7, 3.0, -2.8]], ['主缸與油壺', [23.2, 5.6, -3.7]]]
    : [['齒條', [26.0, 3.7, -1.6]], ['小齒輪', [25.6, 3.9, -2.9]], ['轉向拉桿', [25.9, 3.5, 4.6]], ['轉向臂', [25.7, 3.5, 6.3]], ['防塵套', [26.0, 2.8, 3.4]], ['左前輪', [BD.DIM.WB, 6.2, -BD.DIM.trackF / 2]], ['右前輪', [BD.DIM.WB, 6.2, BD.DIM.trackF / 2]]],
  () => { const h = LAB.bump / 100; return LAB.vw12 === 'r' ? [['上橫向連桿', [0, 4.8 + h / 2, -5.0]], ['下 A 臂（尖端朝車身）', [0, 1.5, -4.0]], ['下縱向臂', [2.0, 1.7, -5.0]], ['上縱向臂', [2.0, 4.5, -5.2]], ['彈簧避震器 ×2', [-1.0, 5.8, -5.0]], ['半軸', [0, 3.2 + h / 2, -3.6]], ['防傾桿', [-2.05, 2.8, -3.8]], ['直立架', [0.2, 3.9 + h, -6.6]]] : [['上 A 臂', [23.7, 4.8 + h / 2, -5.4]], ['下 A 臂', [25.6, 1.7, -4.8]], ['彈簧避震器', [24.5, 5.4, -4.9]], ['防傾桿', [26.6, 2.7, -3.0]], ['球接頭', [24.5, 4.5 + h, -6.6]], ['直立架', [24.5, 3.1 + h, -6.6]], ['車架', [25.0, 6.7, -4.75]]]; },
  () => LAB.vw13 === 'd' ? [['碟盤（通風式）', [25.2, 4.1, -7.0]], ['卡鉗', [23.2, 3.4, -7.2]], ['來令片', [23.5, 2.5, -7.0]], ['輪轂', [24.5, 3.0, -7.9]], ['煞車油管', [23.3, 3.6, -5.6]]] : LAB.vw13 === 'p' ? [['煞車踏板', [21.7, 2.8, -3.5]], ['離合器踏板', [21.7, 3.2, -4.3]], ['真空助力器', [23.0, 4.2, -3.2]], ['煞車主缸', [23.9, 4.5, -3.5]], ['油壺', [23.2, 5.7, -3.7]]] : [['主缸', [23.2, 5.7, -3.6]], ['前煞車油管', [23.6, 1.9, 0]], ['後煞車油管', [14, 1.95, -2.3]], ['左前卡鉗', [23.4, 3.6, -7.0]], ['左後卡鉗', [-1.2, 3.6, -7.0]], ['右後卡鉗', [-1.2, 3.6, 7.0]]],
  () => [['迎風面積 A', [BD.DIM.x0 + BD.DIM.L - 2, 7, 0]], ['前輪 205/70 VR14（LP400）', [BD.DIM.WB, 6.4, -BD.DIM.trackF / 2]]],
  // 15 = 1.1、16 = 1.2
  () => LABELS[0](),
  () => [['x 前（ISO 8855）', [9.4, 0, 0]], ['y 左', [0, 0, -9.4]], ['z 上', [0, 9.4, 0]], ['重心（估計值）', [VEH.L * (1 - VEH.rearShare) * 10, LAB.hcg * 10, 0]], ['原點：後軸中心下方地面', [0, 0, 0]], ['軸距 2.45 m', [BD.DIM.WB / 2, 0.6, -BD.DIM.trackF / 2 - 1]]],
];
function drawLabels(Ls) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  // 窄畫面（手機）：標籤只留前幾個（說明欄打開時 3 個），括號裡的補充字省略，避免互相疊住（同曳引機）
  const narrow = w < 600, lim = narrow ? (cs.open ? 3 : 5) : 99;
  while (labEls.length < Ls.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = Ls[i]; if (!it || i >= lim || tween || cs.drive) { el.style.display = 'none'; return; }
    v.set(...it[1]).applyMatrix4(car.matrixWorld).project(camera); if (v.z > 1) { el.style.display = 'none'; return; }
    const txt = narrow ? it[0].replace(/（[^）]*）/g, '') : it[0];
    el.style.display = ''; if (el.innerHTML !== txt) el.innerHTML = txt; el.className = 'slab'; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 駕駛模式（同曳引機：W 油門、S 煞車／倒車、A／D 轉向、C 跟車、自動排檔）；限轉 7,000 rpm ----------
const dv = { gear: 'N', clutch: false, auto: true, foot: 0, v: 0, psi: 0, x: 0, z: 0, yaw: 0, steer: 0, steerT: 0, delta: 0, rot: 0, rotF: 0, F: 0, keys: new Set(), gasBtn: false, brkBtn: false, autoBrake: false, shiftWait: 0 };
let clutchT = 0;
const drv = document.createElement('div'); drv.className = 'rc trc crc'; drv.hidden = true; drv.setAttribute('role', 'group'); drv.setAttribute('aria-label', '汽車駕駛台'); stage.appendChild(drv);
drv.innerHTML = `<div class="rc-head"><b>駕駛</b><span class="chip" id="cd-state">0 km/h</span>
    <button type="button" class="tool-btn" id="cd-auto" aria-pressed="true" title="自動排檔">自動</button><button type="button" class="tool-btn" id="cd-reset">回原位</button><button type="button" class="tool-btn" id="cd-mini" aria-label="收合駕駛台" title="收合">－</button></div>
  <div class="trc-body">
    <div class="trc-wheel" id="cd-wheel" role="img" aria-label="方向盤：左右拖曳，或按鍵盤 A／D"><i></i><span>方向</span></div>
    <div class="trc-mid">
      <div class="seg trc-gear" id="cd-gear" role="group" aria-label="檔位" style="grid-template-columns:repeat(7,1fr)">${GEARS.map(([k]) => `<button type="button" data-v="${k}" aria-label="${k === 'N' ? '空檔' : k === 'R' ? '倒檔' : k + ' 檔'}">${k}</button>`).join('')}</div>
      <div class="trc-ped"><button type="button" class="tool-btn trc-gas" data-hold="gasBtn">油門 W</button><button type="button" class="tool-btn" data-hold="brkBtn">煞車／倒車 S</button><button type="button" class="tool-btn" data-hold="clutch">離合器</button></div>
      <div class="trc-ped"><button type="button" class="tool-btn" id="cd-cam" aria-pressed="false">跟車 C</button><span class="chip" id="cd-rpm">900 rpm</span><span class="chip" id="cd-g">N</span></div>
    </div>
  </div>
  <div class="rc-diag" id="cd-diag"></div>`;
const dq = id => drv.querySelector('#' + id);
const markGear = () => dq('cd-gear').querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === dv.gear));
function shift(g, auto) { if (!GEARS.some(x => x[0] === g)) return; if (!auto && /^[1-5]$/.test(g)) setAuto(false); dv.gear = g; clutchT = 0.3; markGear(); }
function setAuto(on) { dv.auto = on; dq('cd-auto').setAttribute('aria-pressed', on); }
dq('cd-gear').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) shift(b.dataset.v); });
dq('cd-auto').addEventListener('click', () => setAuto(!dv.auto));
dq('cd-reset').addEventListener('click', resetDrive);
dq('cd-mini').setAttribute('aria-expanded', 'true');
dq('cd-mini').addEventListener('click', () => { const m = drv.classList.toggle('mini'), b = dq('cd-mini'); b.textContent = m ? '＋' : '－'; b.title = m ? '展開' : '收合'; b.setAttribute('aria-label', m ? '展開駕駛台' : '收合駕駛台'); b.setAttribute('aria-expanded', !m); });
dq('cd-cam').addEventListener('click', () => setChase(!vcam.chase));
drv.querySelectorAll('[data-hold]').forEach(b => { const k = b.dataset.hold, set = on => { dv[k] = on; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => set(false));
  // 鍵盤：按鈕有焦點時，按住 Enter／Space＝按住這個鈕；不往上傳，避免觸發全域的駕駛快捷鍵
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) set(true); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); set(false); } });
  b.addEventListener('blur', () => set(false));
  b.setAttribute('aria-label', b.textContent.trim() + '（按住）'); });
const wheelEl = dq('cd-wheel');
wheelEl.addEventListener('pointerdown', e => { wheelEl.setPointerCapture(e.pointerId); dv.dragging = true; const r = wheelEl.getBoundingClientRect(), cx = r.left + r.width / 2;
  const mv = ev => { dv.steerT = Math.max(-1, Math.min(1, -(ev.clientX - cx) / (r.width / 2))); }; mv(e);
  const up = () => { dv.dragging = false; dv.steerT = 0; wheelEl.removeEventListener('pointermove', mv); wheelEl.removeEventListener('pointerup', up); wheelEl.removeEventListener('pointercancel', up); };
  wheelEl.addEventListener('pointermove', mv); wheelEl.addEventListener('pointerup', up); wheelEl.addEventListener('pointercancel', up); });
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range';
addEventListener('keydown', e => {
  if (!active() || !cs.drive || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'c') { setChase(!vcam.chase); return; }
  if (k === 'shift') { dv.clutch = true; return; }
  if (/^[rn1-5]$/.test(k)) { shift(k.toUpperCase()); return; }
  if (['w', 's', 'a', 'd', ' ', 'arrowup', 'arrowleft', 'arrowright', 'arrowdown'].includes(k)) { dv.keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === 'shift') dv.clutch = false; dv.keys.delete(k); });
addEventListener('blur', () => { dv.keys.clear(); dv.clutch = false; });
function pedals(dt) {
  const gas = dv.keys.has('w') || dv.keys.has('arrowup') || dv.gasBtn, back = dv.keys.has('s') || dv.keys.has('arrowdown') || dv.brkBtn, stop = Math.abs(dv.v) < 0.3;
  let foot = 0; dv.autoBrake = false;
  if (gas) { if (dv.gear === 'N' || (dv.gear === 'R' && stop)) shift('1', true); if (dv.gear === 'R') dv.autoBrake = true; else foot = 1; }
  if (back) { if (dv.v > 0.3 && dv.gear !== 'R') dv.autoBrake = true; else { if (dv.gear !== 'R' && stop) shift('R', true); if (dv.gear === 'R') foot = 1; } }
  dv.foot += (foot - dv.foot) * Math.min(1, dt * 4);
  dv.shiftWait = Math.max(0, dv.shiftWait - dt);
  if (dv.auto && /^[1-5]$/.test(dv.gear) && clutchT <= 0 && !dv.shiftWait) {   // 自動排檔：6,600 rpm 升檔、2,500 rpm 降檔（估計值）
    const g = +dv.gear;
    if (foot && cs.rpm > 6600 && g < 5) { shift(String(g + 1), true); dv.shiftWait = 0.8; }
    else if (cs.rpm < 2500 && g > 1 && dv.v > 1) { shift(String(g - 1), true); dv.shiftWait = 0.8; }
  }
}
function driveStep(dt) {
  pedals(dt);
  const i = ratioOf(dv.gear), engaged = i !== 0 && !dv.clutch && clutchT <= 0 && cs.run && cs.crankT <= 0, r = VEH.r, g0 = 9.81;
  const want = (dv.keys.has('a') || dv.keys.has('arrowleft') ? 1 : 0) - (dv.keys.has('d') || dv.keys.has('arrowright') ? 1 : 0);
  if (want) dv.steerT = want; else if (!dv.dragging) dv.steerT = 0;
  const vk = Math.max(1, Math.abs(dv.v) / 15);   // 高速時轉向放慢、角度變小，比較好開
  dv.steer += Math.max(-dt * 2 / vk, Math.min(dt * 2 / vk, dv.steerT / vk - dv.steer));
  const nW = Math.abs(dv.v) / r * Math.abs(i) * 60 / TAU;                          // 由車速反推的引擎轉速
  let F = 0;
  if (engaged) {
    const n = Math.max(nW, ENG.idle), Fmax = Math.min(Tof(n) * Math.abs(i) * VEH.eta / r, VEH.mu * VEH.rearShare * VEH.m * g0);
    F = (nW >= VEH.nMax ? 0 : Fmax * dv.foot) * Math.sign(i) - (dv.foot < 0.1 ? Math.sign(dv.v) * 0.04 * VEH.m * g0 : 0);   // 限轉；放油門時有引擎煞車（估計值）
  }
  const Fres = (VEH.crr * VEH.m * g0 + 0.5 * 1.2 * VEH.CdA * dv.v * dv.v) * Math.sign(dv.v);
  let a = (F - Fres) / VEH.m;
  const brake = dv.keys.has(' ') || dv.autoBrake; if (brake) a -= Math.sign(dv.v) * VEH.aBrake;
  let v1 = dv.v + a * dt; if ((!engaged || brake) && Math.sign(v1) !== Math.sign(dv.v) && dv.v !== 0) v1 = 0; if (Math.abs(v1) < 0.01 && !(engaged && dv.foot > 0.1)) v1 = 0;
  dv.v = v1; dv.F = F;
  // 引擎轉速：接合時跟著車速（起步時離合器半接合，轉速撐在 2,000 rpm 以上）
  const target = dv.foot > 0.1 ? Math.max(nW, 2000) : Math.max(nW, ENG.idle);
  if (engaged) cs.rpm = Math.min(VEH.nMax + 100, target); else cs.target = ENG.idle + dv.foot * 4000;
  // 轉向：單車模型；前輪阿克曼
  const δ = dv.steer * VEH.dMax, yaw = dv.v * Math.tan(δ) / VEH.L;
  dv.psi += yaw * dt; dv.yaw = yaw; dv.delta = δ;
  const step = dv.v * dt / 0.1; dv.x += Math.cos(dv.psi) * step; dv.z -= Math.sin(dv.psi) * step;
  car.rotation.y = dv.psi; car.position.set(dv.x, 0, dv.z);
  const rw = (BD.DIM.rW * 0.1);
  dv.rot -= dv.v * dt / rw;
  for (const k of ['RL', 'RR', 'FL', 'FR']) if (WH[k]) WH[k].spin.rotation.z = dv.rot;
  const Rt = Math.abs(δ) > 1e-3 ? VEH.L / Math.tan(Math.abs(δ)) : 0, sg = Math.sign(δ);
  for (const [k, side] of [['FL', -1], ['FR', 1]]) if (WH[k]) WH[k].steer.rotation.y = Rt ? sg * Math.atan(VEH.L / (Rt + sg * side * VEH.Bf / 2)) : 0;   // 內側輪轉得多
  grid.position.set(Math.round((car.position.x + 12) / 2) * 2, 0, Math.round(car.position.z / 2) * 2);
}
function resetDrive() { Object.assign(dv, { foot: 0, gear: 'N', clutch: false, steer: 0, steerT: 0, v: 0, psi: 0, x: 0, z: 0, F: 0, yaw: 0, delta: 0 }); dv.keys.clear(); markGear(); car.rotation.y = 0; car.position.set(0, 0, 0); for (const w of Object.values(WH)) w.steer.rotation.y = 0; car.updateMatrixWorld(true); goShot(true); }
function updDrive() {
  drv.hidden = !cs.drive; if (!cs.drive) return;
  const kmh = dv.v * 3.6;
  dq('cd-state').textContent = `${dv.v < -0.05 ? '倒車 ' : ''}${fmt(Math.abs(kmh))} km/h`; dq('cd-rpm').textContent = `${fmt(cs.rpm)} rpm`; dq('cd-g').textContent = dv.gear;
  wheelEl.querySelector('i').style.transform = `rotate(${-dv.steer * VEH.swRatio * VEH.dMax / D2R}deg)`;
  const msg = !cs.run ? '引擎已熄火：到 2.5 按「起動」。' : dv.gear === 'N' ? '按住 W 前進、S 倒車；A／D 轉向；也可以手動按 1–5、R。' : dv.clutch || clutchT > 0 ? '離合器踩下：動力切斷。'
    : `${GEARS.find(x => x[0] === dv.gear)[1]}：總減速比 ${fmt(Math.abs(ratioOf(dv.gear)), 2)}，7,000 rpm 時 ${fmt(vAt(dv.gear, 7000))} km/h${Math.abs(dv.v) / VEH.r * Math.abs(ratioOf(dv.gear)) * 60 / TAU >= VEH.nMax - 30 ? '（限轉）' : ''}`;
  dq('cd-diag').textContent = msg;
}
markGear();
// 跟車鏡頭（同曳引機）
const vcam = { chase: false, user: 0 };
controls.addEventListener('start', () => { vcam.user = performance.now(); tween = null; });
const CHASE_T = V3(10, 4, 0), CHASE_P = V3(-52, 18, 0);
function setChase(on) {
  vcam.chase = on; dq('cd-cam').setAttribute('aria-pressed', on); if (!on) return;
  const k = stage.clientWidth < 600 ? 1.4 : 1;
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: CHASE_P.clone().sub(CHASE_T).multiplyScalar(k).add(CHASE_T).applyMatrix4(car.matrixWorld), t: CHASE_T.clone().applyMatrix4(car.matrixWorld) };
}
const _D = new THREE.Matrix4(), _o = new THREE.Vector3();
function followCam(dt, M0) {
  _D.copy(car.matrixWorld).multiply(M0.invert()); camera.position.applyMatrix4(_D); controls.target.applyMatrix4(_D);
  if (!vcam.chase) return;
  const T = CHASE_T.clone().applyMatrix4(car.matrixWorld);
  _o.copy(camera.position).sub(controls.target); controls.target.lerp(T, Math.min(1, dt * 3)); camera.position.copy(controls.target).add(_o);
  if (performance.now() - vcam.user > 1500 && Math.abs(dv.v) > 0.2) {
    const h = Math.hypot(_o.x, _o.z), az = Math.atan2(_o.x, _o.z), azD = Math.atan2(-Math.cos(dv.psi), Math.sin(dv.psi));
    let d = azD - az; d = Math.atan2(Math.sin(d), Math.cos(d)); const a2 = az + d * Math.min(1, dt * 1.8); _o.x = Math.sin(a2) * h; _o.z = Math.cos(a2) * h;
    camera.position.copy(controls.target).add(_o);
  }
}
function setDrive(on) {
  cs.drive = on; sec.classList.toggle('driving', on); dbtn.setAttribute('aria-pressed', on); dbtn.textContent = on ? '離開駕駛模式' : '駕駛模式';
  if (on && PK) { if (pkPart) closePart(); PK.clear(); }   // 駕駛模式停用零件點選
  if (on) { if (cs.open) { cs.open = false; sec.classList.remove('open'); panelEl.hidden = true; } cs.iso = null; lgOpen = null; cs.target = ENG.idle; markLegend(); applyFocus(); setChase(true); }
  else { setChase(false); dv.keys.clear(); markLegend(); applyFocus(); goShot(); }
}

// ---------- 工具列、尺寸、連結 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const dbtn = document.createElement('button'); dbtn.type = 'button'; dbtn.className = 'tool-btn primary'; dbtn.textContent = '駕駛模式'; dbtn.setAttribute('aria-pressed', 'false');
dbtn.addEventListener('click', () => setDrive(!cs.drive)); tools.appendChild(dbtn);
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
// 可改的旋轉中心（js/topics/mach-orbit.js，同曳引機）：雙擊零件、零件面板「看這裡」、遮擋淡出
ORB = MO.createOrbit({ camera, controls, canvas, stage, tools, picker: PK, minDistance: 1, focusDist: 8, hint: false,
  items: () => { const out = []; for (const list of Object.values(bySys)) for (const it of list) if (it.kind === 'solid' && it.mesh.isMesh) out.push(it.mesh); return out; },
  skip: m => !!(m.material && m.material.transparent && m.userData.sys === 'body' && !m.userData.nm && !ORB.isFade(m.material)),
  isGhost: mat => mat === ghostMat,
  tween: (p, t, d) => { tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p, t, d }; markDirty(); },
  markDirty, enabled: () => active() && !cs.drive });
const SET = MS.createSettings({ stage, anchor: document.getElementById('mlook'), key: 'c', build: bindSettings });
// 12/11「自動講解」（js/topics/mach-tour.js；腳本 js/topics/car-tour.js）：同曳引機 tractor-lab.js 的 tourHost。說明欄頂端「▶ 自動講解」開始；拖曳 3D、換節、駕駛模式就停止
dbtn.id = 'car-drive'; rb.id = 'car-reset';   // 講解腳本圈選用
let tourAt = -1;
function flyShot([p, t], d) {   // 講解的鏡頭：車身座標 [位置, 目標]；窄畫面照 goShot 拉遠（手機不做 mobFit：它依本節標籤點，和講解的鏡頭無關）
  if (ORB) ORB.clear();
  const P0 = V3(...p).applyMatrix4(car.matrixWorld), T0 = V3(...t).applyMatrix4(car.matrixWorld);
  // 手機：說明欄剛收起時，下方面板的格線高度要到下一幀才清掉（js/core/prereq.js sheet()），這時 3D 區的高度還是舊的 → 直接用整個 section 的高度
  const h = (panelEl.hidden && matchMedia('(max-width: 860px)').matches ? sec.clientHeight : stage.clientHeight) || innerHeight;
  const w = stage.clientWidth || innerWidth, asp = w / Math.max(1, h);
  const far = P0.distanceTo(T0) > 45;   // 整車鏡頭：車長約 41 單位，直式畫面要再拉遠才放得下，並對準車身中心（x ≈ 14，車頭較近、看起來較大）
  if (far && w < 600) { const C = V3(14, 4, 0).applyMatrix4(car.matrixWorld); P0.add(C).sub(T0); T0.copy(C); }
  if (asp < 1.25) P0.sub(T0).multiplyScalar(Math.min(far ? 3.4 : 2.2, (far ? 1.7 : 1.25) / Math.max(0.35, asp))).add(T0);
  if (reduceMotion) { camera.position.copy(P0); controls.target.copy(T0); tween = null; controls.update(); markDirty(); return; }
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: P0, t: T0, d }; markDirty();
}
const tourHost = { stage, info, fly: (s, d) => flyShot(s, d), cam: () => [camera.position.clone(), controls.target.clone()],
  camTo: ([p, t], d) => { if (ORB) ORB.clear(); if (reduceMotion) { camera.position.copy(p); controls.target.copy(t); tween = null; controls.update(); } else tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: p.clone(), t: t.clone(), d }; markDirty(); },
  getIso: () => cs.iso, setIso: f => { cs.iso = f; applyFocus(); markDirty(); }, getLook: LOOK.getLook, setLook: LOOK.setLook, onLook: LOOK.onLook,
  hl: id => { if (!PK) return; const gs = [...PK.groups().values()], g = id && (gs.find(x => x.gk === id) || gs.find(x => x.pid === id)); PK.select(g ? g.gk : null); markDirty(); },
  project: v => { const p = V3(...v).applyMatrix4(car.matrixWorld).project(camera), r = canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, ok: p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 }; },
  valid: () => active() && cs.open && !cs.drive && cs.step === tourAt && !pkPart,
  onUser: cb => controls.addEventListener('start', cb),
  panel: on => { if (on && cs.open) { sec.classList.add('open'); panelEl.hidden = false; } else if (!on) { sec.classList.remove('open'); panelEl.hidden = true; } },   // 手機：講解時收起說明欄
  narrow: () => matchMedia('(max-width: 860px)').matches, settings: on => SET.open(on), markDirty,
  sysV: () => LAB.sysV,   // 1.1「看一個系統」目前的選擇（講解只改按鈕外觀，不改 LAB）
  getGear: () => cs.gear, gear: g => { cs.gear = g; const s = q('c-gear'); if (s) s.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === g))); upd(); markDirty(); } };   // 1.2：講解中掛 1 檔看傳力齒輪，結束還原
const TOUR = MT.createTour(tourHost);
// 12/11：2.1、2.2 的小步（js/topics/car-engine-steps.js）。每幀在 poseV12 之後呼叫 CES.frame（隱藏汽缸、壓縮比、正時錯齒），重畫時呼叫 CES.draw（讀值與小圖）
var CES = createCarEngineSteps({ info, q, put, fmt, cs, LAB, EN, E, E2C, Tof: n => Tof(n), markDirty, fly: () => goShot(),
  setIso: f => { if (String(f) !== String(cs.iso)) { cs.iso = f; applyFocus(); markDirty(); } }, hl: id => tourHost.hl(id),
  syncSf: () => { const g = q('c-sf'); if (g) g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === cs.sf))); } });
info.addEventListener('click', e => { if (!e.target.closest('[data-tour]') || !TT.SCRIPTS[cs.step]) return;
  tourAt = cs.step; TOUR.start(TT.SCRIPTS[cs.step](tourHost), { title: NUM[cs.step] + ' 自動講解' }); });
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlines.forEach(o => o.uniforms.res.value.set(w, h)); }
new ResizeObserver(resize).observe(stage); resize();
const ol = $('ol'); if (ol) { const setOl = () => outlines.forEach(o => { o.uniforms.px.value = +ol.value; }); ol.addEventListener('input', setOl); setOl(); }
function takeLink() {
  if (!active()) return;
  loadBody(); resize();
  const p = window.LINK && window.LINK.take('car'); if (p && p.step != null) { cs.step = Math.max(0, Math.min(STEPS.length - 1, stepOf(p.step))); cs.iso = null; lgOpen = null; if (cs.drive) setDrive(false); cs.open = true; }
  sec.classList.toggle('open', !!cs.open); panelEl.hidden = !cs.open;   // 和曳引機共用同一個 section：切回來時恢復自己的說明欄狀態
  render(); goShot(true); markLegend();
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
// 流體外觀（js/topics/car-flow.js）：第一次切到「流體」才建立
var FLW = null;
function flowLook(v) {
  if (v === 'flow' && !FLW) FLW = carFlow({ stage, root: car, markDirty, outlines, EN, E, E2C, COOL,
    hidden: () => !!(cs.open && matchMedia('(max-width: 860px)').matches && sec.dataset.sheet === 'full'),   // 手機：說明欄拉到最高時才藏流體鈕
    start: () => { if (!cs.run && cs.crankT <= 0) cs.crankT = 1.6; },   // 圖例「起動引擎」（同 2.5 的起動鈕）
    camera, picker: () => PK, quiet: () => !!(cs.drive || tween || vcam.chase),   // 站名標籤投影；滑過／選取流體時聚焦；駕駛、鏡頭動畫時不畫站名
    cool: () => ({ T: CW.T, Tr: CW.Tr, o: CW.o, txt: coolTxt() }), amb: () => LAB.amb });   // 冷卻水溫度（2.4 暖機模擬 CW）
  if (FLW) { FLW.setOn(v === 'flow'); if (PK) { PK.select(null); PK.refresh(); } }
}
LOOK.onLook(flowLook); flowLook(LOOK.getLook());
LOOK.onLook(v => { SHADOW.visible = v !== 'flow'; }); SHADOW.visible = LOOK.getLook() !== 'flow';   // 12/11：流體外觀（線稿）不畫地面陰影
render(); goShot(true); takeLink();

// ---------- 迴圈 ----------
const clock = new THREE.Clock(), _m = new THREE.Matrix4();
const BOOT_OPEN = 55 * D2R;
for (const ev of ['pointerdown', 'pointerup', 'click', 'input', 'change', 'keydown', 'keyup', 'wheel']) addEventListener(ev, markDirty, { capture: true, passive: true });
controls.addEventListener('change', markDirty); LOOK.onLook(markDirty); new ResizeObserver(markDirty).observe(stage);
document.addEventListener('visibilitychange', markDirty);
new MutationObserver(markDirty).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
// 動畫狀態摘要：引擎相位與轉速、傳動各軸角度、冷卻水流點、風扇、引擎蓋、車身位置、鏡頭。和上一幀不同＝畫面有東西在動
const motionSig = () => cs.theta + cs.rpm * 1e-3 + da.aEng + da.aIn + da.aOut + da.aWL * 3 + da.aWR * 5 + da.clutch * 7 + COOL.u * 11 + (COOL.fans[0] ? COOL.fans[0].rotation.z : 0) * 13
  + (glb.boot ? glb.boot.rotation.z : 0) * 17 + dv.x * 19 + dv.z * 23 + dv.psi * 29 + dv.steer * 31
  + camera.position.x * 47 + camera.position.y * 53 + camera.position.z * 59 + controls.target.x * 61 + controls.target.y * 67 + controls.target.z * 71;
let sig0 = NaN, idle = false, lastRun = 0, wasOff = true;
const RS = { n: 0 };   // 重畫次數（測試用）
guardLoop(renderer, canvas, () => {
  if (document.hidden || !active()) { wasOff = true; return; }   // 切到曳引機、別的 view 或分頁隱藏：完全不畫
  if (wasOff) { wasOff = false; markDirty(); clock.getDelta(); }
  const now = performance.now();
  if (idle && now >= dirtyUntil && now - lastRun < 250) return;      // 靜止：每 250 ms 才檢查一次狀態
  lastRun = now;
  const dt = Math.min(clock.getDelta(), 0.05);
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  if (clutchT > 0) clutchT -= dt;
  if (cs.crankT > 0) { const cc = crankCalc(); cs.crankT -= dt; cs.rpm += (cc.n - cs.rpm) * Math.min(1, dt * 6); if (cs.crankT <= 0) { cs.run = cc.ok; cs.noStart = !cc.ok; } }   // 2.5：起動轉速不到最低著火轉速就點不著
  else if (cs.run && !(cs.drive && CD.GEAR_I[dv.gear] && !dv.clutch && clutchT <= 0)) cs.rpm += (cs.target - cs.rpm) * Math.min(1, dt * 2.5);
  else if (!cs.run) cs.rpm = Math.max(0, cs.rpm - dt * 1500);
  car.updateMatrixWorld(true); const M0 = car.matrixWorld.clone();
  if (cs.drive) driveStep(dt);
  car.updateMatrixWorld(true);
  if (!tween) followCam(dt, M0);
  if (!reduceMotion) cs.theta = (cs.theta + cs.rpm / 60 * 360 * dt * cs.sf) % 1440;
  if (cs.cut && !cs.drive) CUT.copy(CUT0).applyMatrix4(car.matrixWorld); else CUT.set(CUT0.normal, 1e4);
  if (glb.boot) { const tgt = cs.boot && !cs.drive ? -BOOT_OPEN : 0; glb.boot.rotation.z += (tgt - glb.boot.rotation.z) * Math.min(1, dt * 4); }
  const f = cs.drive ? null : cs.iso || (cs.open ? FOCUS[cs.step] : null);
  EN.poseV12(E, cs.theta, { run: cs.run, cranking: cs.crankT > 0, adv: advNow(cs.rpm), load: LAB.load / 100, thr: LAB.thr / 100, sparkOn: !cs.drive && (!f || f.includes('ignition') || f.includes('engine')) });
  E.gas.forEach(g => { g.m.visible = !!(!cs.drive && (!f || f.includes('engine')) && !(FLW && FLW.on && !FLW.shown('air') && !FLW.shown('exh'))); });   // 流體外觀：進氣、排氣都隱藏時不畫汽缸內氣體
  if (CES) CES.frame(labOn(1) ? 1 : labOn(2) ? 2 : null);   // 12/11：2.1、2.2 小步（隱藏汽缸、壓縮比、正時錯齒；離開時還原）
  engVis(); lodVis();
  driveTrain(dt); updDrive(); wheelLab(); coolStep(); if (cs.open && !cs.drive) updLab();
  const fanOn = cs.run && !reduceMotion && cs.sf > 0 && (!labOn(4) || coolCalc().on); COOL.fans.forEach(fh => { if (fanOn) fh.rotation.z += dt * Math.max(2, 600 * cs.sf); });
  COOL.u = (COOL.u + (cs.run ? cs.rpm / ENG.rated * 0.25 + 0.03 : 0) * dt * Math.max(0.15, cs.sf * 5) * (reduceMotion || !cs.sf ? 0 : 1)) % 1;   // 暫停（sf = 0）時水流點也停
  COOL.curves.forEach((cv, pi) => { for (let k = 0; k < COOL.NDOT; k++) { const p = cv.getPointAt((COOL.u + k / COOL.NDOT) % 1); _m.makeTranslation(p.x, p.y, p.z); COOL.dots.setMatrixAt(pi * COOL.NDOT + k, _m); } });
  COOL.dots.instanceMatrix.needsUpdate = true; COOL.dots.visible = !!(cs.run && labOn(4) && (!f || f.includes('cooling')));
  put('r-state', cs.crankT > 0 ? `起動中（起動馬達帶到 ${fmt(cs.rpm)} rpm）` : cs.run ? `運轉中 ${fmt(cs.rpm)} rpm` : cs.rpm > 1 ? '熄火中' : cs.noStart ? '轉不夠快，點不著（已熄火）' : '已熄火', !cs.run && cs.noStart);
  if (tween) { const k = Math.max(0, Math.min(1, (performance.now() - tween.s) / (tween.d || 900))), e = 1 - Math.pow(1 - k, 3);
    if (tween.f) tween.f(e); else { camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); } if (k >= 1) tween = null; }   // tween.f：開場環繞（mach-intro.js）
  { const w = stage.clientWidth, h = stage.clientHeight, pw = cs.drive && !drv.hidden ? drv.offsetWidth : 0, ph = cs.drive && !drv.hidden && w <= 600 ? drv.offsetHeight : 0;
    if (pw && w > 600) camera.setViewOffset(w, h, -pw * 0.5, h * 0.1, w, h); else if (ph > 60) camera.setViewOffset(w, h, 0, ph * 0.5, w, h); else if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
  controls.update(); if (ORB) ORB.update();   // 近裁切面、遮擋淡出（mach-orbit.js）
  const sig = motionSig(), moved = !(Math.abs(sig - sig0) < 1e-4); sig0 = sig;   // 1e-4：鏡頭阻尼的尾巴（肉眼看不出）不再一直重畫
  const flowing = !!FLW && FLW.tick(dt, { run: cs.run && cs.crankT <= 0, crank: cs.crankT > 0, rpm: cs.rpm, paused: cs.sf === 0 || reduceMotion, sf: reduceMotion ? 0 : cs.sf, th: cs.theta });   // 流體外觀的亮紋（th：曲軸角，進排氣跟著氣門；sf：播放速度，其他流體也照它放慢）
  const busy = moved || flowing || now < dirtyUntil || cs.drive || !!tween || cs.crankT > 0;
  idle = !busy;
  if (!busy) return;
  drawPiston(cs.theta); drawValve(cs.theta); drawIgn(cs.theta); drawCylTable(cs.theta); drawPerf(); if (CES) CES.draw();
  renderer.render(scene, camera); RS.n++; drawLabels(LABELS[cs.open ? cs.step : 0]());
});
