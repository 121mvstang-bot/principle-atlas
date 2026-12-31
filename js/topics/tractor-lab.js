// 原理圖鑑｜曳引機：整機 3D（1）、引擎（2）、傳動（3）、液壓舉升（4）、轉向與操縱（5）
// 教具機型：Fiat 311R（12/10 使用者確認）。外觀來自 Fiat / Someca 640 模型（CC BY 4.0，比 311R 大一號），依教具改裝；引擎內部（曲軸、連桿、活塞、凸輪、氣門、飛輪、起動馬達）為依參考規格建立的教學模型。
// 引擎規格（12/10 改為 311R）：Fiat 605 系列直列 4 缸柴油、水冷，82 × 90 mm、1,901 cc，約 30 hp（22.4 kW）@ 2,200 rpm、108 N·m @ 1,500 rpm（同系列 312R：Koneviesti、tractorbook；311R 原廠值未查到，推測）。
// 3D 引擎的活塞、連桿、曲軸尺寸沿用原本的模型比例（GEO），不跟著 ENG 縮小。
// 3D 引擎內部依這組尺寸換算；連桿長 180 mm 為估計值（原廠未公開），選這個長度讓活塞上死點不穿出缸體頂面（和缸頭、缸套幾何相容）。
import * as THREE from 'three';
import { guardLoop } from './loop-guard.js?v=1500';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIFT as TM_LIFT, loadTractor, UNIT, buildLeftSide, THR, INJ_WIN, HYDP, HROD, SBOX } from './tractor-model.js?v=1500';
import * as DT from './tractor-drive.js?v=1500';
import * as TRC from './tr-trc.js?v=1500';   // 12/22 trc：3.3 差速器、3.4 最終減速與煞車、3.6 PTO 的零件細節與小步
import { loadDrivetrain, loadEngine, applyCad } from './tr-cad.js?v=1500';   // 12/22：傳動系 CAD 零件（資料和模型一起延後載入）
import { loadMisc } from './tr-cad.js?v=1500';
import { MISC_STEPS, prepare as prepMisc, kit as miscKit } from './tr-misc.js?v=1500';   // 12/22：PTO、鼓煞、液壓、轉向 CAD 零件（畫面出來後才下載）
import * as TL from './tractor-tools.js?v=1500';
import * as FD from './tractor-field.js?v=1500';   // 駕駛模式的田區場景與作業效果
import { createQuality } from './drive-quality.js?v=1500';   // 駕駛模式的自動畫質
import { createLight } from './drive-light.js?v=1500';   // 駕駛模式的曳引機輕量版（合併、簡化、剔除看不到的零件）
import * as LOOK from './mach-look.js?v=1500';   // 分色／實際外觀切換（和汽車共用）
import * as MP from './mach-pick.js?v=1500';     // 零件點選與零件介紹面板（和汽車共用）
import * as MI from './mach-intro.js?v=1500';    // 讀取進度、就緒淡入、開場運鏡（和汽車共用）
import * as ML from './mach-light.js?v=1500';   // 12/11：均勻打光、地面陰影
import * as MS from './mach-settings.js?v=1500';   // 12/10：「顯示設定」浮動面板（和汽車共用）
import * as MO from './mach-orbit.js?v=1500';    // 可改的旋轉中心：雙擊零件、遮擋淡出（和汽車共用）
import { R_REAR } from './tr-trb.js?v=1500';
import * as MT from './mach-tour.js?v=1500';     // 12/11：「自動講解」播放器（和汽車共用）
import * as TT from './tractor-tour.js?v=1500';  // 曳引機的講解腳本（先做 1.1、1.2）
import { tractorFlow } from './tractor-flow.js?v=1500';   // 「流體」外觀：燃油、進排氣、冷卻水、機油、液壓油、齒輪油
import { createTrbSteps } from './tr-trb-steps.js?v=1500';   // 12/22 幫手 trb：3.1 離合器、3.2 變速箱小步
import { createSteerPedal } from './tr-tre.js?v=1500';   // 12/22 幫手 tre：5.1 轉向、5.2 踏板的小步與 3D 補件
import { createTyreLab } from './tr-trf.js?v=1500';   // 12/22 幫手 trf：6.1 車輪與輪胎的小步與 3D 補件（土槽、配重、輪距、氣嘴）
import { createHydDetail, VALVE } from './tr-trd.js?v=1500';   // 12/22 幫手 trd：4.1–4.3 的小步、齒輪泵剖面、控制閥與釋壓閥、油缸細節
import * as TRA from './tr-tra.js?v=1500';   // 12/22 幫手 tra：2.4 水泵／節溫器剖面、2.5 起動馬達剖面
import { createEngineSteps } from './engine-steps.js?v=1500';   // 12/11：2.1、2.2 一步一步組引擎（小步、拖桿、p–V 圖）；精細引擎模型在 engine-detail.js（進入第 2 章才載入）
import { createTrCheck } from './tr-check.js?v=1500';   // 7.1 五油三水
import { createFuelSteps } from './tr-fuel.js?v=1500';   // 2.3 跟著柴油走的小步
import { createExplain } from './tr-explain.js?v=1500';   // 說明欄 v3
import { createGrab } from './tr-grab.js?v=1500';   // 12/25：3D 裡直接抓零件
import { HX, engineHands } from './tr-hands.js?v=1500';
import { restHands } from './tr-hands2.js?v=1500';

const $ = id => document.getElementById(id);
const canvas = $('trcanvas'), stage = canvas.parentElement, info = $('trinfo');
const active = () => document.body.dataset.view === 'machinery';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

// ---------- 規格：Fiat 311R（引擎同 312R 的 Fiat 605D；rod、idle、crank、cr 為估計值） ----------
// 扭矩：312R 108 N·m @ 1,500 rpm（DIN，Koneviesti）；壓縮比 21:1 為預燃室柴油的典型值（估計值）
const ENG = { cyl: 4, bore: 0.082, stroke: 0.090, rod: 0.150, kW: 22.4, rated: 2200, idle: 750, crank: 160, order: [1, 3, 4, 2], cr: 21, Tmax: 108, nTmax: 1500 };
const GEO = { bore: 0.100, stroke: 0.110, rod: 0.180 };   // 3D 引擎的幾何尺寸（舊模型比例，3D 缸體依此建立）
const VT = { ivo: 10, ivc: 40, evo: 45, evc: 10, lift: 0.010 };      // 氣門正時（°，相對上／下死點，估計值）與最大升程（m，估計值）
const INJ = { start: 18, dur: 20, bsfc: 250 };                          // 噴油提前角（° BTDC）、噴油期（°）、比油耗（g/kWh），估計值
const FAN = 1.2, RING = 120, PINION = 10, LHV = 42.8;                   // 風扇速比、飛輪齒圈與起動小齒輪齒數、柴油低熱值（MJ/kg），估計值
const ts = { step: 0, rpm: ENG.idle, target: ENG.idle, run: true, crankT: 0, sf: 0.02, hood: false, cut: true, rr: true, drive: false, theta: 0, ctx: null };

// ---------- 3D 尺寸（場景單位 = UNIT m） ----------
const U = m => m / UNIT;
const CR = { y: -2.41, z: 0 };                                          // 曲軸軸線
const R = U(GEO.stroke / 2), L = U(GEO.rod), BORE = U(GEO.bore);
const PIN_UP = 0.3, DECK = -0.56, HEAD_TOP = -0.26;                     // 活塞銷到頂面、缸體頂面、缸頭頂面（場景單位）
const CYL_X = [-2.86, -3.59, -4.32, -5.05];                             // 第 1 缸在前
const PIN = [0, Math.PI, Math.PI, 0];                                   // 曲柄銷相位：1、4 缸同相，2、3 缸反相
const OFF = [0, 540, 180, 360];                                         // 各缸壓縮上死點的曲軸角（點火順序 1-3-4-2）
const CAM = { y: -1.62, z: -0.62 }, ROCK = { y: -0.04, z: -0.375 };      // ROCK：搖臂軸（rocker shaft）中心
// 配氣機構幾何（使用者 12/02 回報搖臂、推桿動作相反）：推桿端在搖臂軸內側 ARM_P、氣門端在外側 ARM_V（搖臂比 1.5，估計值）。
// 凸輪頂起挺桿 → 推桿上升 → 搖臂繞搖臂軸轉 → 氣門端往下壓開氣門
const VK = 2, ARM_P = 0.25, ARM_V = 0.375, PUSH_Z = ROCK.z - ARM_P, CAM_BASE = 0.1;   // VK：升程放大倍數（看得清楚）；CAM_BASE：凸輪基圓半徑
const LIFT_V = U(VT.lift) * VK, LIFT_P = LIFT_V * ARM_P / ARM_V;                    // 氣門升程、挺桿（推桿）升程（場景單位）
const FLY_X = -5.78, FLY_R = 1.02;

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const halfCut = { on: null, list: null };   // 剖開半管的蓋子與切口（見 tractor-model.js buildLeftSide）
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
ML.evenLights(scene);   // 12/11：四面均勻打光（mach-light.js）
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = innerWidth < 600 ? 140 : 80;   // 手機直式畫面水平視角窄，需要拉更遠
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
// 剖切面：保留 z < 0.02 的一半（右側剖開，朝向預設鏡頭）
const CUT0 = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02), CUT = CUT0.clone();   // CUT0 是車身座標；每幀轉成世界座標
const cutPlanes = [CUT];
const HCUT = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4), hoodPlanes = [HCUT];   // 長引擎蓋用的剖切面（12/03 Q1b：蓋上且剖開時 = CUT，掀起或駕駛模式時不切）
// clip：false = 不剖切、true = 整機剖切面 cutPlanes、陣列 = 開窗用的剖切面（油箱、機油濾清器，配 inter = clipIntersection）
// polygonOffset：hull 的深度往後推一點。剖開或開窗後看得到殼體內壁（遠側的背面），hull 的背面和它幾乎同深度，
// 不推的話會搶到內壁上變成黑斑；外輪廓外側沒有別的面，照樣畫得出來
const outlineMat = (clip, inter = false) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `uniform float px; uniform vec2 res;
    #include <clipping_planes_pars_vertex>
    void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec4 clip = projectionMatrix * mvPosition;
      vec3 vn = normalize(normalMatrix * normal); vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
      clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip;
      #include <clipping_planes_vertex>
    }`,
  fragmentShader: `uniform vec3 color;
    #include <clipping_planes_pars_fragment>
    void main() {
      #include <clipping_planes_fragment>
      gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide, clipping: !!clip, clippingPlanes: Array.isArray(clip) ? clip : clip ? cutPlanes : null, clipIntersection: inter,
  polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
});
const OUT = outlineMat(false), OUTC = outlineMat(true), OUTH = outlineMat(hoodPlanes);   // OUTH：長引擎蓋的描邊（HCUT）
// 引擎開窗剖切（和教具一樣不是整片剖開）：車身座標中的方塊，方塊內、右半邊（z > 0）的殼體丟掉
// 窗 0：汽缸與缸頭（看活塞、氣門）；窗 1：油底殼（內側黃色）；窗 2：左側推桿室（教具照片 d6454ae6：左側開窗、內壁黃色，看得到推桿與凸輪）
// 鏡頭在右側（車身座標 z > 0）只開窗 0、1，在左側只開窗 2：和教具一樣每一側看到自己那一面的窗，不會從左窗直接看穿到右窗外
// 窗 3（12/03 幫手 R2，教具影片 walk2_t05–07、t20–24）：變速箱殼右側開窗。教具變速箱不是整片剖半，而是右側壁開一個大窗（窗框紅），
// 殼頂、窗上下的側壁仍是綠色外殼；原本整片剖半後，實際外觀看到的幾乎全是黃色內壁。窗的範圍含差速器（x 到 −12.9）
const WU = { uVeh: { value: new THREE.Matrix4() }, uOn: { value: 1 },
  uMin: { value: [new THREE.Vector3(-5.35, -2.1, 0.0), new THREE.Vector3(-5.2, -4.2, 0.0), new THREE.Vector3(-5.2, -1.95, -9), new THREE.Vector3(-12.9, -3.38, 0.02)] },
  uMax: { value: [new THREE.Vector3(-2.55, 0.5, 9), new THREE.Vector3(-2.7, -2.65, 9), new THREE.Vector3(-2.46, -0.62, -0.62), new THREE.Vector3(-6.72, -1.6, 9)] } };   // 窗 2 的 z 上限 -0.62、x 到 -2.46：缸體側壁在推桿前面的部分都切掉（第 1 缸推桿也看得到），缸套（|z| < 0.4）不切；窗 1 的 x 範圍和程序油底殼的開窗一致（SUMP.win）
const WIN_GLSL = `varying vec3 vWP; uniform mat4 uVeh; uniform float uOn; uniform vec3 uMin[4]; uniform vec3 uMax[4];
bool inXY(vec3 p, int i) { return all(greaterThan(p.xy, uMin[i].xy - 0.05)) && all(lessThan(p.xy, uMax[i].xy + 0.05)); }
bool inWin(vec3 p) { if (uOn < 0.5) return false; bool left = (uVeh * vec4(cameraPosition, 1.0)).z < 0.0;
  for (int i = 0; i < 4; i++) { if ((i == 2) != left) continue; if (all(greaterThan(p, uMin[i])) && all(lessThan(p, uMax[i]))) return true; } return false; }
`;
// 12/03 R1（影片 walk2_t03–04、t52）：右側窗 0 的切面原本整片暗紅；教具是牆厚處一圈細紅邊、裡面露出金屬本色。
// 改成：看得到的內壁（背面）在切平面附近（z > −0.07）或窗框邊 0.04 內塗紅，其餘塗 inner（缸體水套黃、缸頭／缸套等程序零件淺灰）
function applyWin(mat, inner = [0.6, 0.62, 0.64]) {
  const IN = `vec3(${inner.map(v => v.toFixed(2)).join(', ')})`;
  mat.customProgramCacheKey = () => 'engwin' + IN;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, WU);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = WIN_GLSL + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n vec3 vp = (uVeh * vec4(vWP, 1.0)).xyz; if (inWin(vp)) discard;')
      // 油底殼窗（窗 1）：模型這一段的三角形繞向是反的，不能用 gl_FrontFacing 判斷內外；改成「鏡頭在右側、片段在左半」才是看進窗內的內壁
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n vec3 cv = (uVeh * vec4(cameraPosition, 1.0)).xyz;\n if (uOn > 0.5 && cv.z < 0.0) { if (!gl_FrontFacing && inXY(vp, 2)) gl_FragColor.rgb = vec3(0.86, 0.72, 0.12); }\n else if (uOn > 0.5) { if (inXY(vp, 1)) { if (cv.z > 0.0 && vp.z < 0.0) gl_FragColor.rgb = vec3(0.86, 0.72, 0.12); } else if (!gl_FrontFacing && inXY(vp, 0)) gl_FragColor.rgb = (vp.z > -0.07 || vp.x < uMin[0].x + 0.04 || vp.x > uMax[0].x - 0.04 || vp.y < uMin[0].y + 0.04 || vp.y > uMax[0].y - 0.04) ? vec3(0.76, 0.16, 0.16) : ' + IN + '; }');
  };
  return mat;
}
const OUTW = new THREE.ShaderMaterial({
  uniforms: Object.assign({ color: { value: new THREE.Color('#1c2a3a') }, px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } }, WU),
  vertexShader: `uniform float px; uniform vec2 res; varying vec3 vWP;
    void main() { vWP = (modelMatrix * vec4(position, 1.0)).xyz; vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec2 dir = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-6); clip.xy += dir * px * 2.0 / res * clip.w; gl_Position = clip; }`,
  fragmentShader: WIN_GLSL + 'uniform vec3 color; void main() { if (inWin((uVeh * vec4(vWP, 1.0)).xyz)) discard; gl_FragColor = vec4(color, 1.0); }',
  side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
});
const outlines = [OUT, OUTC, OUTW, OUTH];   // resize 會更新 res；開窗零件（油箱、機油濾清器）的描邊材質建立時也加進來
// 黑色飾件與紅色切口面常和底下的烤漆面同一個平面：深度往前推一點點，兩面不會搶著畫（破圖）
const FLUSH = new Set(['252525', 'c0392b', 'c22a2a', 'cb3030']);
const toon = (c, o = {}) => { const m = new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap }, o)); if (FLUSH.has(m.color.getHexString())) { m.polygonOffset = true; m.polygonOffsetFactor = -0.25; m.polygonOffsetUnits = -8; } return m; };

// 系統配色（固定零件依系統分色；本體退成背景灰）
const SYS = {
  body:    { name: '車身',           color: '#d5d9df' },
  engine:  { name: '引擎本體',       color: '#3f63c9' },
  engacc:  { name: '引擎附件',       color: '#3f63c9' },
  valve:   { name: '配氣機構',       color: '#7b8fd6' },
  fuel:    { name: '燃油與進氣',     color: '#e2551b' },
  cooling: { name: '冷卻',           color: '#1c9fb3' },
  electric:{ name: '啟動與電系',     color: '#9a4fbf' },
  drive:   { name: '傳動',           color: '#3d9a5f' },
  steer:   { name: '轉向與前軸',     color: '#c49a2c' },
  wheel:   { name: '車輪',           color: '#5b6270' },
  hitch:   { name: '液壓舉升',       color: '#8a6d3b' },
  pedal:   { name: '踏板與操縱',     color: '#c49a2c' },   // 第 5 章（轉向與操縱）同色
};
const sysCol = sys => (SYS[sys] || SYS.body).color;   // 分色外觀的系統色
const PART_SYS = { body: 'body', hood: 'body', cut_engine: 'engine', engine_acc: 'engacc', fan: 'cooling', cooling: 'cooling', fuel: 'fuel', electric: 'electric',
  cut_clutch: 'drive', cut_gear: 'drive', cut_rear: 'drive', chassis: 'body', lever_gear: 'drive', lever_pto: 'drive', steering: 'steer', tie_L: 'steer', tie_R: 'steer', bellcrank: 'steer', draglink: 'steer', pitman: 'steer', liftarm: 'hitch', lower_L: 'hitch', lower_R: 'hitch', liftrod_L: 'hitch', liftrod_R: 'hitch', chain_L: 'hitch', chain_R: 'hitch', cut_lift: 'hitch', knuckle_L: 'steer', knuckle_R: 'steer', steer_wheel: 'steer',
  wheel_FL: 'wheel', wheel_FR: 'wheel', wheel_RL: 'wheel', wheel_RR: 'wheel', hub_RR: 'wheel', fender_R: 'body', grille: 'cooling', lights: 'body', battery_L: 'electric', battery_R: 'electric', radcut: 'cooling', coolpipe: 'cooling', injcut: 'fuel', tank: 'fuel', airfilter: 'fuel', hitch: 'hitch', axle_L: 'drive', rear_box: 'drive', front_support: 'steer',
  sump: 'engine', airfilter_in: 'fuel', airintake: 'fuel', steer_spoke: 'steer', throttle: 'pedal', oilfilter: 'engacc', oilfilter_in: 'engacc', coolhose: 'cooling',
  pedal_C: 'pedal', pedal_BL: 'pedal', pedal_BR: 'pedal', tank_brk: 'fuel', hydpump: 'hitch', tank_in: 'fuel', cowl: 'body', nosecowl: 'body', liftpump: 'fuel', batbrk: 'electric', batcable: 'electric', steerbox: 'steer', steerworm: 'steer', hoodrod: 'body' };   // 12/03 S1：輸油泵（從噴油泵拆出）、電瓶橫板、電瓶線   // 12/03 R2：油箱內部、電瓶上方短蓋板、鼻罩   // 原模型踏板（從 chassis 拆出，會跟著踩下）；系統 pedal：第 3.1–3.4 節淡出、第 5.2 節顯示
const CUT_PARTS = new Set(['cut_engine', 'cut_clutch', 'cut_gear', 'cut_rear', 'cut_lift']);

const bySys = {};             // 系統 → [{ mesh, mat, hull }]
const reg = (sys, mesh, mat, hull) => { (bySys[sys] ||= []).push({ mesh, mat, hull }); mesh.userData.sys = sys; mesh.userData.mat0 = mat; };   // mat0：原始 toon 材質（兩種外觀的快取掛在它上面）
const ghostMat = new THREE.MeshBasicMaterial({ color: '#aab4c0', transparent: true, opacity: 0.07, depthWrite: false });
const ghostCut = new THREE.MeshBasicMaterial({ color: '#aab4c0', transparent: true, opacity: 0.07, depthWrite: false, clippingPlanes: cutPlanes });
// 卸下農具：從註冊表移除整組網格，釋放幾何與材質（含兩種外觀的快取）。共用的描邊、淡出材質與外部模型快取的幾何、貼圖不釋放
function unregTree(root, keepGeo = new Set(), texs = []) {
  const gone = new Set(), shared = new Set([OUT, OUTC, OUTW, ghostMat, ghostCut]);
  root.traverse(o => { if (o.isMesh) gone.add(o); });
  for (const k of Object.keys(bySys)) bySys[k] = bySys[k].filter(it => !gone.has(it.mesh));
  const mats = new Set();
  for (const o of gone) {
    if (o.geometry && !keepGeo.has(o.geometry)) o.geometry.dispose();
    for (const m of [o.material, o.userData.mat0].flat()) if (m && !shared.has(m)) { mats.add(m); const c = m.userData && m.userData.lk; if (c) { if (c.real) mats.add(c.real); if (c.sys) Object.values(c.sys).forEach(x => mats.add(x)); } }
  }
  mats.forEach(m => m.dispose()); texs.forEach(t => t && t.dispose());
}
// 只在需要時重畫（比照無人機頁 js/drone/scene.js 的 markDirty）：迴圈每幀比對動畫狀態，有東西在動才畫；
// 互動事件、外觀切換、零件點選（window.__machDirty）會呼叫 markDirty，之後 0.6 s 內照常重畫，讓緩動收尾
let dirtyUntil = 0;   // 用實際時間（低幀率時 dt 被限制在 0.05 s，不能用 dt 倒數）
const markDirty = () => { dirtyUntil = performance.now() + 600; };
(window.__machDirtyFns ||= new Set()).add(markDirty);   // 曳引機與汽車共用：window.__machDirty() 叫醒兩邊（各自只在自己顯示時才畫）
if (!window.__machDirty || !window.__machDirty.shared) { const prev = window.__machDirty;
  window.__machDirty = Object.assign(() => { window.__machDirtyFns.forEach(f => f()); if (prev) prev(); }, { shared: true }); }

// 依實驗室教具照片（2026-11-25 拍攝）重新上色：引擎缸體深藍、傳動殼與後橋薄荷綠、舉升器殼金色、舉升臂與連桿銀、下拉桿與提升桿橘、
// 附件與噴油泵灰、輪圈橘、踏板鍍鉻、腳踏板橘；剖切面內側：傳動殼黃、其他暗紅（油箱內綠、機油濾清器切面紅）
const PAINT = { black: '#1b1d20', block: '#2b3c78', trans: '#86b99a', acc: '#8f969c', pump: '#a3a9ae', gold: '#b99a5c', silver: '#b9bdc0', chrome: '#d3d7db', bronze: '#8c6e55', orange: null };
const REPAINT = (key, name) => {
  if (name === 'Jantes') return 'orange';
  if (key === 'sump') return 'bronze';                                                             // 油底殼：古銅褐（教具照片，左側）
  if (key === 'cut_engine' && name === 'Blanc') return 'silver';                                   // 左側後方小圓筒：銀
  if (key === 'electric' && name === 'Alum') return 'black';                                       // 發電機本體：黑
  if (/^(steering|knuckle_L|knuckle_R)$/.test(key) && /^(Calandre|Alum|Noir mat|Noir)$/.test(name)) return 'orange';   // 前軸、轉向拉桿漆橘
  if (key === 'steerbox' && name === 'SteerBox') return 'trans';                                  // 轉向機殼：綠色鑄件（12/04 G3：影片 walk2_t40–41）
  if (key === 'pitman') return 'silver';                                                          // 轉向搖臂：銀灰色鑄鋼本色（12/03 T2：影片 walk2_t64–65，搖臂銀灰、直拉桿橘）
  if (/^(tie_L|tie_R|draglink)$/.test(key) && (name === 'Alum' || key === 'draglink' && name === 'Calandre')) return 'orange';   // 橫拉桿、直拉桿：橘色桿身（照片 1af411dc、d6454ae6），球頭保留黑色
  if (key === 'fuel' && name === 'Noir') return 'silver';                                          // 噴油管：銀色鋼管（教具照片 4c4256b6、d1d6615f；12/02 幫手 N1）
  if (/^wheel_F[LR]$/.test(key) && name === 'Noir mat') return 'acc';                             // 前輪轂蓋：灰色鑄件本色（12/03 R1：影片 walk2_t28–29，輪盤橘、轂蓋灰）
  if (key === 'steer_spoke') return 'silver';                                                     // 方向盤：黑色輪圈、銀色輻條（照片 463cf148）
  if (key === 'cut_lift' && /^(Moteur|Calandre|Gris)$/.test(name)) return 'gold';                 // 舉升器殼：金色（教具）
  if (key === 'cut_lift' && name === 'Noir mat') return 'trans';                                  // 舉升器下方 PTO 軸承座：綠
  if (key === 'liftarm') return 'silver';                                                          // 舉升臂：銀
  if (/^(liftrod_L|liftrod_R|lower_L|lower_R|hitch)$/.test(key) && /^(Noir mat|Alum|Noir)$/.test(name)) return 'orange';   // 提升桿、下拉桿、上拉桿座：橘
  if (/^(chain_L|chain_R)$/.test(key)) return 'silver';
  if (/^(lever_gear|lever_pto)$/.test(key) && name === 'Noir mat') return 'chrome';                // 排檔桿：鍍鉻桿、黑球頭
  if (key === 'chassis' && name === 'Laiton') return 'orange';                                     // 腳踏板：橘
  if (key === 'hydpump') return name === 'Alum' ? 'acc' : null;                                    // 液壓齒輪泵：和正時齒輪蓋同樣的灰色鑄件（拆出前的顏色），端蓋黑
  if (/^pedal_/.test(key)) return 'chrome';                                                        // 離合器與煞車踏板：鍍鉻（踏墊另貼斜紋，照片 33fb29ae、463cf148）
  if (/^(axle_L|rear_box|front_support)$/.test(key)) return 'trans';                               // 左後橋外殼、後方 PTO 箱體、前軸支架：綠
  if (!/^(Moteur|Gris|Alum|Calandre|Blanc Mat|Material)$/.test(name) || key !== 'cooling' && /^(Blanc Mat|Material)$/.test(name)) return null;
  if (key === 'cooling' && /^(Moteur|Calandre|Gris|Alum|Blanc Mat|Material)$/.test(name)) return 'black';   // 水箱與護框：教具為黑色
  if (key === 'cut_engine') return 'block';
  if (/^(cut_clutch|cut_gear|cut_rear|chassis|levers|hub_RR)$/.test(key)) return 'trans';
  if (key === 'fuel') return 'pump';
  if (/^(engine_acc|electric)$/.test(key)) return 'acc';
  return null;
};
const INSIDE = { tank: [0.64, 0.84, 0.36], oilfilter: [0.72, 0.1, 0.12], fuel: [0.85, 0.66, 0.12], cooling: [0.04, 0.04, 0.045] };    // 視窗內側顏色（機油濾清器：外殼切面紅，濾芯另外建立；噴油泵內黃：12/03 R1。水箱：內側維持黑色，上水室米白內面由 tractor-model.js radcut 補）
// 12/03 R1：固定位置的開窗（車身座標 x0, x1, y0, y1, 側面 z；其餘由零件外框量）。噴油泵：泵身外側（tractor-model.js INJ_WIN）；水箱：右半上水室＋水箱芯 y −0.3 以上
const WIN_BOX = { fuel: [INJ_WIN.x0, INJ_WIN.x1, INJ_WIN.y0, INJ_WIN.y1, INJ_WIN.z], cooling: [-1.15, -0.36, -0.3, 1.05, 0.42] };
// 12/03 幫手 S1：油箱窗（教具影片 walk1_t07、walk2_t32–33）是大圓角的窗、切口一圈細紅邊：不用剖切平面（只能切方角），改在著色器裡依圓角矩形丟片段（tankwin），
// 窗外 0.03 內漆紅。剖切平面仍留給描邊用。r：圓角半徑（影片目測）
const TANK_WIN = { x0: -5.25, x1: -3.35, y0: 0.76, y1: 1.34, r: 0.16 };
const WIN_SIDE = { oilfilter: -1 };                                          // 開窗方向：預設右側（+z）；機油濾清器在引擎左側，窗開在左（-z）
// （油浴式空氣濾清器的四分之一剖面是幾何直接剖開，見 tractor-model.js airAndHoses，不用開窗剖切）
function plateTexture() {   // 腳踏板菱形止滑紋：淺色底＋較深的菱形凸紋（乘上橘色底色）
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#c9b6aa'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(32, 6); g.lineTo(58, 32); g.lineTo(32, 58); g.lineTo(6, 32); g.closePath(); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(32, 9); g.lineTo(55, 32); g.stroke();   // 凸紋受光邊
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
let stripeTex = null;
function stripeTexture() {   // 鍍鉻踏墊斜紋：亮底＋較暗的 45° 凸條（每條約 1 cm）
  if (stripeTex) return stripeTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#8f949a'; g.lineWidth = 6;
  for (let i = -64; i <= 128; i += 16) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return (stripeTex = t);
}
const WIN = {};
const ORANGE = new THREE.Color().setRGB(0.8, 0.08, 0.01);                   // 原模型車身漆（Material，線性色彩）                                                             // 開窗剖切（油箱、機油濾清器）：只挖掉一個方塊
function addModelMesh(o, key) {
  // 外觀保留原模型材質與貼圖；只換成卡通明暗，系統以「聚焦時其他零件變淡」區分
  const sys = PART_SYS[key] || 'body', cut = CUT_PARTS.has(key), win = key in INSIDE, src = o.material;
  const opt = { side: THREE.DoubleSide, map: (src.map && o.geometry.attributes.uv) ? src.map : null };
  if (opt.map) opt.map.channel = 0;
  if (key === 'chassis' && src.name === 'Laiton') {   // 腳踏板：依車身座標 x、z 投影出 UV，貼菱形紋（每格約 4 cm）；只貼兩側踏板的水平面，其他（管、桿）取貼圖白色角落
    if (o.geometry.index) o.geometry = o.geometry.toNonIndexed();
    const pa = o.geometry.attributes.position, m4 = veh.matrixWorld.clone().invert().multiply(o.matrixWorld), uv = new Float32Array(pa.count * 2);
    const p = [0, 1, 2].map(() => new THREE.Vector3()), pb = [new THREE.Box3(), new THREE.Box3()], c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
    for (let t = 0; t < pa.count; t += 3) {
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pa, t + k).applyMatrix4(m4);
      c.copy(p[0]).add(p[1]).add(p[2]).multiplyScalar(1 / 3); n.subVectors(p[1], p[0]).cross(e.subVectors(p[2], p[0])).normalize();
      const plate = c.x > -12.2 && c.x < -8 && c.y > -2.75 && c.y < -1.9 && Math.abs(c.z) > 0.9 && Math.abs(n.y) > 0.7;
      for (let k = 0; k < 3; k++) { uv[(t + k) * 2] = plate ? p[k].x / 0.26 : 0.03; uv[(t + k) * 2 + 1] = plate ? p[k].z / 0.18 : 0.03; }
      if (plate) for (let k = 0; k < 3; k++) (pb[c.z < 0 ? 0 : 1]).expandByPoint(p[k]);
    }
    for (const b of pb) if (!b.isEmpty()) {   // 原模型踏板有一排孔；教具是整片壓紋鋼板：下面墊一片實心板把孔補起來
      const sz = b.getSize(new THREE.Vector3()), cc = b.getCenter(new THREE.Vector3());
      P.add(M(new THREE.BoxGeometry(sz.x * 0.97, 0.03, sz.z * 0.95).translate(cc.x, b.min.y - 0.03, cc.z), toon(ORANGE.clone()), 'body'));   // 要描邊：從下方或側面看得到這片板
    }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); opt.map = plateTexture();
  }
  if (/^pedal_/.test(key)) {   // 踏墊（模型踏板頂端的水平面，x ≈ -8.1、y ≈ -2.0）：依 x、z 投影 UV，貼鍍鉻斜紋；臂身取貼圖亮色角落
    if (o.geometry.index) o.geometry = o.geometry.toNonIndexed();
    const pa = o.geometry.attributes.position, m4 = veh.matrixWorld.clone().invert().multiply(o.matrixWorld), uv = new Float32Array(pa.count * 2);
    const p = [0, 1, 2].map(() => new THREE.Vector3()), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
    for (let t = 0; t < pa.count; t += 3) {
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pa, t + k).applyMatrix4(m4);
      c.copy(p[0]).add(p[1]).add(p[2]).multiplyScalar(1 / 3); n.subVectors(p[1], p[0]).cross(e.subVectors(p[2], p[0])).normalize();
      const pad = c.y > -2.2 && c.x > -8.35 && Math.abs(n.y) > 0.6;
      for (let k = 0; k < 3; k++) { uv[(t + k) * 2] = pad ? p[k].x / 0.3 : 0.0625; uv[(t + k) * 2 + 1] = pad ? p[k].z / 0.3 : 0.9375; }   // (4, 4) px：兩條凸紋之間的亮色
    }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); opt.map = stripeTexture();
  }
  const eng = key === 'cut_engine' || key === 'sump' || key === 'cut_gear';   // cut_gear：變速箱殼改成側面開窗（窗 3），和缸體同一套開窗
  if (cut && !eng) Object.assign(opt, { clippingPlanes: cutPlanes });
  if (win) Object.assign(opt, { clippingPlanes: (WIN[key] ||= { p0: [], p: [] }).p, clipIntersection: true });
  if (key === 'tank') delete opt.clippingPlanes;   // 圓角窗在著色器裡挖（見 TANK_WIN）
  const hoodCut = key === 'hood';   // 12/03 S1：引擎蓋蓋上又開著剖切時，長引擎蓋和其他剖開的殼一樣切掉右半（12/03 Q1b：改用 HCUT，掀起時、駕駛模式不切）
  if (hoodCut) Object.assign(opt, { clippingPlanes: hoodPlanes });
  const rp = REPAINT(key, src.name);
  const col = rp === 'orange' ? ORANGE : rp ? new THREE.Color(PAINT[rp]) : src.color;
  const mat = toon(col ? col.clone() : '#cccccc', opt);
  const inner = win ? INSIDE[key] : /^(cut_clutch|cut_gear|cut_rear|cut_lift)$/.test(key) ? [0.85, 0.66, 0.12] : [0.55, 0.15, 0.17];   // 傳動殼、舉升器殼內側黃（教具照片 7dbd5243）
  if (eng && key === 'cut_gear') {   // 變速箱殼：窗 3 挖空；內壁（看得到的面法線指向殼體中心軸）漆黃、窗口邊緣 0.05 內漆紅（教具的紅色切口）
    o.geometry = LOOK.orientGeo(o.geometry); applyWin(mat);
    const base = mat.onBeforeCompile, a = WU.uMin.value[3], b = WU.uMax.value[3], yc = -2.48;   // yc：殼體外框中心高度（y −3.67～−1.29）
    mat.customProgramCacheKey = () => 'engwinG';
    mat.onBeforeCompile = sh => { base(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>\n', `#include <dithering_fragment>
 { vec3 cv3 = (uVeh * vec4(cameraPosition, 1.0)).xyz, nf = normalize(cross(dFdx(vp), dFdy(vp))); if (dot(nf, cv3 - vp) < 0.0) nf = -nf;
   if (uOn > 0.5 && cv3.z > 0.02) {
     if (dot(nf, vec3(0.0, vp.y - (${yc}), vp.z)) < 0.0) gl_FragColor.rgb = vec3(${inner.map(v => v.toFixed(2)).join(', ')});
     if (vp.z > 0.02 && inXY(vp, 3)) gl_FragColor.rgb = vec3(0.76, 0.16, 0.16); } }
`); };
  } else if (eng) applyWin(mat, [0.86, 0.72, 0.12]);   // 缸體、油底殼：切開的內壁（水套）黃（12/03 R1）
  else if (key === 'tank') { const T = TANK_WIN, f = v => v.toFixed(3);
    mat.customProgramCacheKey = () => 'tankwin';
    // 12/03 T2：流體外觀的淡化材質（mach-look.js toGhost）也挖同一個圓角窗，看得到油箱裡的燃油液面
    mat.userData.ghostWin = { key: 'tankwin', uniforms: { uVeh: WU.uVeh, uOn: WU.uOn }, pars: 'uniform mat4 uVeh; uniform float uOn;',
      code: `vec3 tp = (uVeh * vec4(vWPt, 1.0)).xyz; vec2 tq = abs(tp.xy - vec2(${f((T.x0 + T.x1) / 2)}, ${f((T.y0 + T.y1) / 2)})) - vec2(${f((T.x1 - T.x0) / 2 - T.r)}, ${f((T.y1 - T.y0) / 2 - T.r)});
 if (uOn > 0.5 && tp.z > 0.0 && length(max(tq, 0.0)) + min(max(tq.x, tq.y), 0.0) - ${f(T.r)} < 0.0) discard;` };
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uVeh: WU.uVeh, uOn: WU.uOn });
      sh.vertexShader = 'varying vec3 vWPt;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform mat4 uVeh; uniform float uOn; varying vec3 vWPt;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 vec3 tp = (uVeh * vec4(vWPt, 1.0)).xyz; vec2 tq = abs(tp.xy - vec2(${f((T.x0 + T.x1) / 2)}, ${f((T.y0 + T.y1) / 2)})) - vec2(${f((T.x1 - T.x0) / 2 - T.r)}, ${f((T.y1 - T.y0) / 2 - T.r)});
 float tw = length(max(tq, 0.0)) + min(max(tq.x, tq.y), 0.0) - ${f(T.r)}; bool tOn = uOn > 0.5 && tp.z > 0.0;
 if (tOn && tw < 0.0) discard;`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
 if (!gl_FrontFacing) { if (uOn > 0.5) gl_FragColor.rgb = vec3(${inner.map(v => v.toFixed(2)).join(', ')}); } else if (tOn && tw < 0.03) gl_FragColor.rgb = vec3(0.76, 0.16, 0.16);`); }; }   // 12/03 Q1b：內壁色只在開窗時（原模型有些面繞向反了，關窗時從外面看會變色）
  else if (win) { mat.customProgramCacheKey = () => 'inside' + inner.join(); mat.onBeforeCompile = sh => { sh.uniforms.uOn = WU.uOn;   // 12/03 Q1b：內壁色只在開窗（uOn）時；關窗時原模型繞向反的面（噴油泵等）不再變黃
    sh.fragmentShader = 'uniform float uOn;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n if (uOn > 0.5 && !gl_FrontFacing) gl_FragColor.rgb = vec3(${inner.map(v => v.toFixed(2)).join(', ')});`); }; }
  else if (cut) {   // 剖開的殼：顯示幾何先統一繞向朝外（原模型傳動殼等繞向整片反了，剖切關閉時從右側看會整片變成內壁黃）；
    // 內壁色只在剖切開著（uOn）且鏡頭在右側（看得到剖面）時才上
    o.geometry = LOOK.orientGeo(o.geometry);
    // 12/03 幫手 R2（教具影片 walk2_t05–07、t20–24）：殼體外面是綠色，只有內壁漆黃。原本用 gl_FrontFacing 判斷內外，
    // 但原模型殼體有些面（頂蓋、底板、凸緣）繞向和整體相反，從上方看外面也變黃（實際外觀一大片黃）。
    // 改成依幾何判斷：看得到的那一面的法線（螢幕導數求得、轉向鏡頭）指向殼體中心軸（沿 x，y = 殼體外框中心、z = 0）才算內壁
    o.geometry.computeBoundingBox();
    const yc = o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(veh.matrixWorld.clone().invert().multiply(o.matrixWorld)).y.toFixed(3);
    mat.customProgramCacheKey = () => 'insideR' + inner.join() + yc;
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uVeh: WU.uVeh, uOn: WU.uOn });
      sh.vertexShader = 'varying vec3 vWPc;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPc = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform mat4 uVeh; uniform float uOn; varying vec3 vWPc;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
 { vec3 vp = (uVeh * vec4(vWPc, 1.0)).xyz, cv = (uVeh * vec4(cameraPosition, 1.0)).xyz, nf = normalize(cross(dFdx(vp), dFdy(vp)));
   if (dot(nf, cv - vp) < 0.0) nf = -nf;
   if (uOn > 0.5 && cv.z > 0.02 && dot(nf, vec3(0.0, vp.y - (${yc}), vp.z)) < 0.0) gl_FragColor.rgb = vec3(${inner.map(v => v.toFixed(2)).join(', ')}); }`); };
  }
  if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
  const hullGeo = hullGeoOf(o.geometry, true);   // 模型零件：統一三角形繞向（原模型有些網格整片反向，法線朝內就沒有黑邊）
  o.material = mat;
  // 開窗零件（油箱、機油濾清器）：描邊用同一組開窗剖切面，窗口處沒有黑邊、外輪廓照常有（之前整個 hull 隱藏，油箱沒有黑邊）
  const hm = eng ? OUTW : hoodCut ? OUTH : cut ? OUTC : win ? (WIN[key].out ||= (() => { const m = outlineMat(WIN[key].p, true); outlines.push(m); return m; })()) : OUT;
  const hull = new THREE.Mesh(hullGeo, hm); hull.raycast = () => {}; o.add(hull);
  o.userData.cut = cut || win; reg(sys, o, mat, hull);
}
// 開窗：在零件右側（+z）挖一個長 70%、高 55% 的方窗（車身座標），每幀轉成世界座標
function setupWindows() {
  for (const [key, w] of Object.entries(WIN)) {
    const ms = model.parts[key]; if (!ms) continue;
    const b = new THREE.Box3(); (key === 'oilfilter' ? ms.slice(0, 1) : ms).forEach(m => b.expandByObject(m));   // 機油濾清器只量筒身
    b.min.applyMatrix4(veh.matrixWorld.clone().invert()); b.max.applyMatrix4(veh.matrixWorld.clone().invert());
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const af = key === 'oilfilter';   // 機油濾清器（tecnocar 筒）：照片 cac201a6 開窗從座上緣開到筒頂（12/02 幫手 N1）
    let x1 = c.x - sz.x * 0.35, x2 = c.x + sz.x * 0.35, y1 = c.y - sz.y * (af ? 0.45 : 0.2), y2 = c.y + sz.y * (af ? 0.47 : 0.35);
    const sd = WIN_SIDE[key] || 1, F = WIN_BOX[key];   // F：固定位置的窗（12/03 R1）
    if (F) [x1, x2, y1, y2, c.z] = F;
    // 油箱（12/03 幫手 R2，教具影片 walk2_t32–33、t52、walk1_t07）：窗在右側面的後半（約後 58%，前段封閉），上緣到頂面圓角下、下緣接近底縫
    if (key === 'tank') { x1 = TANK_WIN.x0; x2 = TANK_WIN.x1; y1 = TANK_WIN.y0; y2 = TANK_WIN.y1; c.z = 0; }
    w.p0 = [new THREE.Plane(new THREE.Vector3(0, 0, -sd), sd * c.z),new THREE.Plane(new THREE.Vector3(-1, 0, 0), x1), new THREE.Plane(new THREE.Vector3(1, 0, 0), -x2),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), y1), new THREE.Plane(new THREE.Vector3(0, 1, 0), -y2)];
    w.p0.forEach((pl, i) => { w.p[i] = pl.clone(); });
  }
}
function updWindows() {
  for (const w of Object.values(WIN)) w.p0.forEach((pl, i) => { w.p[i].copy(pl).applyMatrix4(veh.matrixWorld); if ((!ts.cut || ts.drive) && i === 0) w.p[i].constant = 1e4; });   // 駕駛模式也關窗（12/03 R1，和 cutCloser 一致）
}

// ---------- 程序建立的零件 ----------
const veh = new THREE.Group(); scene.add(veh);          // 整台車（外觀＋內部），駕駛時整組移動與轉向
const SHADOW = ML.contactShadow(veh, { x: -6, y: -6.79, z: 0, w: 40, d: 22 });   // 12/11：車底柔和陰影，跟著車移動
const P = new THREE.Group(); veh.add(P);                // 內部零件掛在這裡（與模型共用座標）
// 描邊幾何：只留位置、焊接頂點後重算平滑法線。描邊是沿法線把背面往外推，平面法線會在硬邊處各推各的而斷線
// fix = true（模型零件）：另外統一三角形繞向，見 mach-look.js 的 hullGeo
function hullGeoOf(geo, fix = false) { return LOOK.hullGeo(geo, fix); }
function M(geo, col, sys, opt = {}) {
  const cut = !!opt.cut, mat = typeof col === 'string' ? toon(col, cut ? { side: THREE.DoubleSide } : {}) : col;
  if (cut && typeof col === 'string') applyWin(mat);                     // 缸頭、缸套：和缸體同一組開窗
  const m = new THREE.Mesh(geo, mat), hull = opt.outline === false ? null : new THREE.Mesh(opt.hull || hullGeoOf(geo), cut ? OUTW : OUT);   // 和模型零件一樣用焊接法線，程序零件的黑邊才連續
  if (hull) { hull.raycast = () => {}; m.add(hull); }
  if (sys) reg(sys, m, mat, hull);
  return m;
}
const at = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };
const cylX = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);   // 沿 x 軸的圓柱
const STEEL = '#c3c9d1', IRON = '#8d96a3', MOTEUR = '#b7bcc2';   // MOTEUR：教具缸頭與缸套為淺灰

// 缸頭、缸套（剖開，切面紅色，和實機教具相同）
const head = M(new THREE.BoxGeometry(3.05, HEAD_TOP - DECK, 1.6), MOTEUR, 'engine', { cut: true });
at(P, head, (CYL_X[0] + CYL_X[3]) / 2, (DECK + HEAD_TOP) / 2, 0);
const rockerCover = M(new THREE.BoxGeometry(2.95, 0.42, 1.135), '#25282c', 'valve', { cut: true });   // 搖臂蓋：教具為黑色
at(P, rockerCover, (CYL_X[0] + CYL_X[3]) / 2, HEAD_TOP + 0.216, -0.1625);   // 左壁 z −0.73：搖臂調整螺絲（z 到 −0.68）與推桿要留在蓋內
const liners = [];
for (const x of CYL_X) {
  const ln = M(new THREE.CylinderGeometry(BORE / 2 + 0.035, BORE / 2 + 0.035, DECK - (CR.y + R + 0.2), 28, 1, true), MOTEUR, 'engine', { cut: true });
  at(P, ln, x, (DECK + CR.y + R + 0.2) / 2, 0); liners.push(ln);
}
// 曲軸：主軸頸、曲柄臂、曲柄銷
const crank = new THREE.Group(); at(P, crank, 0, CR.y, CR.z);
at(crank, M(cylX(0.13, CYL_X[0] - CYL_X[3] + 1.2), STEEL, 'engine'), (CYL_X[0] + CYL_X[3]) / 2 + 0.05, 0, 0);
const pins = [];
CYL_X.forEach((x, i) => {
  const a = PIN[i], py = Math.cos(a) * R, pz = Math.sin(a) * R;
  for (const s of [-1, 1]) {
    const web = M(new THREE.BoxGeometry(0.07, R + 0.42, 0.42), IRON, 'engine');
    web.position.set(x + s * 0.17, Math.cos(a) * (R / 2 - 0.08), Math.sin(a) * (R / 2 - 0.08)); web.rotation.x = a; crank.add(web);
  }
  const pn = M(cylX(0.1, 0.36), STEEL, 'engine'); pn.position.set(x, py, pz); crank.add(pn); pins.push(pn);
});
// 飛輪與齒圈（起動馬達小齒輪咬合處）
const fly = new THREE.Group(); at(P, fly, FLY_X, CR.y, CR.z);
fly.add(M(cylX(FLY_R, 0.16, 48), IRON, 'engine'));
// 齒圈：60 齒合併成一個網格（原本是 InstancedMesh，描邊 shader 不支援 instancing，齒圈沒有黑邊）
fly.add(M(mergeGeometries(Array.from({ length: 60 }, (_, i) => { const a = i / 60 * TAU; return new THREE.BoxGeometry(0.1, 0.07, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationX(a).setPosition(0, Math.cos(a) * (FLY_R + 0.03), Math.sin(a) * (FLY_R + 0.03))); })), STEEL, 'engine'));
// 連桿、活塞、燃燒室氣體、噴油
const rods = [], pistons = [], gas = [], spray = [];
const gasCol = { in: new THREE.Color('#74c0fc'), comp: new THREE.Color('#4c6ef5'), pow: new THREE.Color('#ff6b35'), ex: new THREE.Color('#9aa1a9') };
CYL_X.forEach((x, i) => {
  const rod = M(new THREE.BoxGeometry(0.1, L, 0.14).translate(0, L / 2, 0), STEEL, 'engine'); at(P, rod, x, 0, 0); rods.push(rod);
  const pis = M(new THREE.CylinderGeometry(BORE / 2 - 0.01, BORE / 2 - 0.01, 0.42, 28).translate(0, PIN_UP - 0.21, 0), '#d9dde2', 'engine'); at(P, pis, x, 0, 0); pistons.push(pis);
  const gm = new THREE.Mesh(new THREE.CylinderGeometry(BORE / 2 - 0.02, BORE / 2 - 0.02, 1, 24).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: gasCol.in, transparent: true, opacity: 0.45, depthWrite: false }));
  at(P, gm, x, 0, 0); gas.push(gm); reg('engine', gm, gm.material, null);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 16, 1, true).translate(0, -0.16, 0), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  at(P, sp, x, DECK - 0.01, 0.12); spray.push(sp); reg('fuel', sp, sp.material, null);
});
// 凸輪軸、挺桿推桿、搖臂、氣門（每缸進氣在前、排氣在後）
const cam = new THREE.Group(); at(P, cam, 0, CAM.y, CAM.z);
cam.add(M(cylX(0.07, CYL_X[0] - CYL_X[3] + 1.0).translate((CYL_X[0] + CYL_X[3]) / 2, 0, 0), STEEL, 'valve'));   // 凸輪軸本體：原本沒有平移、中心在 x 0，前端穿出缸體、插進水箱（干涉檢查 11/26 發現）
const valves = [];
// 凸輪輪廓：由本頁的升程曲線（liftOf，sin² 形）反推，半徑 = 基圓 + 挺桿升程。凸輪轉 β 度＝曲軸轉 2β 度，所以凸輪鼻寬＝氣門開啟期 ÷ 2。
// 2.2 的 IVC、EVO 滑桿會改開啟期，凸輪形狀跟著重建（lobeGeo 依開啟期快取）
const lobeCache = {}, lobeHull = {};
function lobeGeo(D) {   // D：開啟期（曲軸角，度）
  const key = Math.round(D); if (lobeCache[key]) return lobeCache[key];
  const sh = new THREE.Shape(), N = 96;
  for (let j = 0; j < N; j++) { const b = (j / N) * 360 - 180, l = Math.abs(2 * b) < D / 2 ? Math.cos(Math.PI * 2 * b / D) ** 2 : 0, r = CAM_BASE + LIFT_P * l, a = b * D2R;
    if (j) sh.lineTo(r * Math.sin(a), r * Math.cos(a)); else sh.moveTo(r * Math.sin(a), r * Math.cos(a)); }
  sh.closePath();
  return (lobeCache[key] = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.045).rotateY(Math.PI / 2));   // 凸輪鼻在 +y、沿 x 方向厚 0.09
}
const durIn = () => 180 + VT.ivo + VT.ivc, durEx = () => 180 + VT.evo + VT.evc;
const peakIn = () => (360 - VT.ivo + 540 + VT.ivc) / 2, peakEx = () => (180 - VT.evo + 360 + VT.evc) / 2;   // 升程最大時的循環角（0 = 壓縮上死點）
const TAP_H = 0.18, TAP_Y = CAM.y + CAM_BASE;                                    // 挺桿（tappet）：坐在凸輪上，高 0.18
const PR0 = new THREE.Vector3(0, ROCK.y - 0.06 - (TAP_Y + TAP_H), PUSH_Z - CAM.z);  // 推桿：挺桿頂（z = CAM.z）→ 搖臂推桿端（z = PUSH_Z），略為傾斜
const tag = (o, sub) => { o.traverse(m => { if (m.isMesh) { m.userData.pid = 'head'; m.userData.sub = sub; } }); return o; };   // 新零件預先標名（pkTag 只標還沒標過的）
CYL_X.forEach((x, i) => {
  for (const [k, dx] of [['in', 0.16], ['ex', -0.16]]) {
    const vx = x + dx;
    const lobe = M(lobeGeo(k === 'in' ? durIn() : durEx()), IRON, 'valve'); lobe.position.x = vx; cam.add(lobe);
    const tap = tag(M(new THREE.CylinderGeometry(0.06, 0.06, TAP_H, 14).translate(0, TAP_H / 2, 0), STEEL, 'valve'), '挺桿'); at(P, tap, vx, TAP_Y, CAM.z);
    const push = new THREE.Group(); at(P, push, vx, TAP_Y + TAP_H, CAM.z); push.rotation.x = Math.atan2(PR0.z, PR0.y);
    push.add(M(new THREE.CylinderGeometry(0.03, 0.03, PR0.length(), 8).translate(0, PR0.length() / 2, 0), STEEL, 'valve'));
    const rock = new THREE.Group(); at(P, rock, vx, ROCK.y, ROCK.z);
    rock.add(M(new THREE.BoxGeometry(0.08, 0.07, ARM_P + ARM_V + 0.09).translate(0, 0, (ARM_V - ARM_P) / 2), STEEL, 'valve'));   // 臂身：推桿端（-ARM_P）→ 氣門端（+ARM_V）
    rock.add(M(cylX(0.065, 0.1, 14), STEEL, 'valve'));                                                                           // 套在搖臂軸上的轂
    rock.add(M(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8).translate(0, -0.04, -ARM_P), IRON, 'valve'));                    // 推桿端調整螺絲（往下頂住推桿）
    const stem = M(new THREE.CylinderGeometry(0.025, 0.025, ROCK.y - 0.03 - DECK, 8).translate(0, (ROCK.y - 0.03 - DECK) / 2, 0), STEEL, 'valve');
    const vhead = M(new THREE.CylinderGeometry(0.1, 0.05, 0.05, 16).translate(0, 0.025, 0), k === 'in' ? '#4dabf7' : '#a0714d', 'valve');
    const vg = new THREE.Group(); vg.add(stem); vg.add(vhead); at(P, vg, vx, DECK, 0);
    const spring = M(new THREE.CylinderGeometry(0.07, 0.07, 1, 10, 1, true).translate(0, 0.5, 0), '#7b8fd6', 'valve');
    at(P, spring, vx, HEAD_TOP - 0.02, 0);
    valves.push({ i, k, push, tap, rock, vg, spring, lobe, D: 0 });
  }
});
// 搖臂軸（rocker shaft）與軸座：所有搖臂繞這根軸轉
tag(at(P, M(cylX(0.045, CYL_X[0] - CYL_X[3] + 0.7), STEEL, 'valve'), (CYL_X[0] + CYL_X[3]) / 2, ROCK.y, ROCK.z), '搖臂軸');
for (const x of [CYL_X[0] + 0.365, ...CYL_X.slice(0, 3).map(c => c - 0.365), CYL_X[3] - 0.365])
  tag(at(P, M(new THREE.BoxGeometry(0.1, ROCK.y - HEAD_TOP + 0.04, 0.14).translate(0, -(ROCK.y - HEAD_TOP) / 2 + 0.02, 0), IRON, 'valve'), x, ROCK.y, ROCK.z), '搖臂軸座');
// 起動馬達（右側，咬合飛輪齒圈）
// 12/02 重新擺放（原本馬達本體一半埋在缸體右側裙部裡）：教具照片 b74d8d64——小齒輪在飛輪殼裡咬齒圈，灰色馬達本體從飛輪殼往前沿缸體右側伸出。
// 12/02 幫手 A2：照片 b74d8d64、152070a5 裡的灰色馬達是教具的驅動馬達（Bonfiglioli 單相減速馬達：減速箱＋米白色電容＋黑色接線盒，
// 使用者確認），不是曳引機零件；它裝在起動馬達原本的安裝孔上，用自己的小齒輪咬飛輪齒圈帶動整台引擎慢轉。3D 不畫這顆驅動馬達，
// 改成 Fiat 8045 一般的電起動馬達（推測）：同一個位置（飛輪殼右側，本體沿缸體往前伸）、直流串激馬達本體＋上方電磁開關（solenoid）、
// 小齒輪起動時推出咬齒圈。外殼改深灰黑（同年代 Marelli／Bosch 起動馬達常見塗裝，推測）；尺寸受缸體裙部限制為示意比例（實物本體約 Ø 11 cm，這裡約 Ø 8 cm）。
// 缸體右側裙部（y < -2.0）寬到 z 1.08，再往上（y -1.8）收到 0.89：本體軸心放在 (y -1.66, z 1.21)，貼著裙部上方（干涉檢查：本體下緣離裙部約 0.05）；前端蓋伸進飛輪殼前緣的孔（安裝止口）；
// 小齒輪不同軸，由前端蓋往下內側偏 0.13 去咬齒圈（偏心的前端蓋為示意）
const STM = { y: -1.66, z: 1.21, r: 0.27, len: 0.81 }, PIN_R = 0.175;                     // PIN_R：小齒輪節圓半徑（和齒圈同齒距：1.05 × 10 ÷ 60）
const pinC = new THREE.Vector2(STM.y - CR.y, STM.z - CR.z).normalize().multiplyScalar(FLY_R + 0.03 + PIN_R);   // 小齒輪中心（相對曲軸軸線）：中心距 = 齒圈節圓 + 小齒輪節圓
const PO = { y: CR.y + pinC.x - STM.y, z: CR.z + pinC.y - STM.z };                       // 小齒輪相對本體軸心的偏移
const starter = new THREE.Group(); at(P, starter, FLY_X, STM.y, STM.z);
const GREY_ST = '#3a3f44';
starter.add(M(cylX(STM.r, STM.len, 28).translate(0.24 + STM.len / 2, 0, 0), GREY_ST, 'electric'));                     // 馬達本體（深灰黑，推測）
starter.add(M(cylX(STM.r - 0.04, 0.08, 28).translate(0.24 + STM.len + 0.04, 0, 0), '#5d6369', 'electric'));          // 後端蓋（電刷端）
starter.add(M(cylX(STM.r + 0.02, 0.05, 28).translate(0.215, 0, 0), GREY_ST, 'electric'));                           // 前端凸緣
const solA = Math.atan2(0.33, 0.19);                                                                                 // 電磁開關：在本體上方偏外側
starter.add(M(cylX(0.11, 0.5, 18).translate(0.5, (STM.r + 0.11) * Math.sin(solA), (STM.r + 0.11) * Math.cos(solA)), GREY_ST, 'electric'));
starter.add(M(cylX(0.22, 0.12, 24).translate(0.15, PO.y, PO.z), GREY_ST, 'electric'));                             // 前端蓋（小齒輪退回時縮進這裡）
starter.add(M(cylX(0.05, 0.22, 10).translate(0.11, PO.y, PO.z), STEEL, 'electric'));                               // 小齒輪軸
function gearGeoX(rp, n, w) {   // 正齒輪（沿 x 軸）：節圓 rp、n 齒、寬 w；齒形為梯形（示意）
  const sh = new THREE.Shape(), ra = rp + 0.03, rf = rp - 0.035;
  for (let k = 0; k < n; k++) { const a = k / n * TAU, t = TAU / n, pts = [[rf, a - t * 0.5], [rf, a - t * 0.25], [ra, a - t * 0.12], [ra, a + t * 0.12], [rf, a + t * 0.25]];
    pts.forEach(([r, q], j) => (k || j ? sh.lineTo(r * Math.cos(q), r * Math.sin(q)) : sh.moveTo(r * Math.cos(q), r * Math.sin(q)))); }
  sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}
// 小齒輪：素面鋼色正齒輪（原本 12 面的圓柱，轉起來像有記號在閃；標籤也掛在它上面跟著轉）
const pinion = M(gearGeoX(PIN_R, 10, 0.1), STEEL, 'electric'); pinion.position.set(0, PO.y, PO.z); starter.add(pinion);
const PIN_OUT = 0.12;                                                                                                // 不起動時小齒輪往前退出齒圈的距離
// 12/22 幫手 tra（tr-tra.js）：起動馬達剖面（磁場線圈、電樞、整流子、碳刷、電磁開關柱塞、撥叉）與水泵葉輪、節溫器剖面；剖切開著時顯示
const TRA_ST = TRA.buildStarterDetail({ M, starter, STM, PO, solA, PIN_OUT, cylX, GREY_ST, STEEL }), TRA_CO = TRA.buildCoolDetail({ M, P, cylX });

// ---------- 油底殼（使用者 12/02 回報破碎）：原模型的油底殼網格繞向混亂、和缸體以三角形重心拆開後邊緣成鋸齒，改成程序建立 ----------
// 教具照片 1854c74f（右側）、1abe8b1d（左側）：古銅褐色鑄造油底殼，上緣一圈凸緣與螺栓；右側開一個大方窗，內壁黃、切口紅，
// 看得到底部的機油吸油管與濾網。側面輪廓：後下角圓弧、前端下緣斜收（前軸支架在前端外側）。尺寸由原模型外框量得（x -5.77～-0.49、y 底 -3.86、z ±1.1）
const SUMP = { top: -2.92, bot: -3.82, x0: -5.75, x1: -0.88, zw: 1.08, t: 0.06, win: { x0: -5.2, x1: -2.7, y0: -3.66, y1: -3.06 }, e: 0.025 };
const SUMP_COL = '#8c6a58', SUMP_IN = '#dbb71f', CUTF = '#c22a2a';
const sumpParts = { lid: null };
{
  const S = SUMP, r = 0.32;
  // 下緣（後上 → 後下圓角 → 底 → 前端斜收 → 前上）：內側在行進方向左手邊
  const per = [new THREE.Vector2(S.x0, S.top)];
  for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI / 2; per.push(new THREE.Vector2(S.x0 + r + r * Math.cos(a), S.bot + r + r * Math.sin(a))); }
  per.push(new THREE.Vector2(S.x1 - 1.05, S.bot), new THREE.Vector2(S.x1 - 0.3, S.bot + 0.3), new THREE.Vector2(S.x1, S.bot + 0.42), new THREE.Vector2(S.x1, S.top));
  const offset = (pts, d) => pts.map((p, i) => {   // 折線往內（左手邊）平移 d（轉角用斜接）
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], n0 = new THREE.Vector2(), n1 = new THREE.Vector2();
    if (i > 0) n0.set(-(p.y - a.y), p.x - a.x).normalize(); if (i < pts.length - 1) n1.set(-(b.y - p.y), b.x - p.x).normalize();
    const n = (i === 0 ? n1 : i === pts.length - 1 ? n0 : n0.clone().add(n1).normalize()), c = i === 0 || i === pts.length - 1 ? 1 : Math.max(0.5, n.dot(n0));
    return p.clone().addScaledVector(n, d / c); });
  const closed = pts => { const sh = new THREE.Shape(pts); sh.closePath(); return sh; };
  const strip = (d0, d1) => { const a = offset(per, d0), b = offset(per, d1).reverse(); a[0].y = b[b.length - 1].y = S.top; a[a.length - 1].y = b[0].y = S.top; return closed([...a, ...b]); };
  const ext = (sh, z0, z1) => new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z0);
  const rect = (x0, y0, x1, y1) => new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
  const W = S.win, E = S.e, big = rect(W.x0 - E, W.y0 - E, W.x1 + E, W.y1 + E);
  const side = () => closed([...per]), inner = () => { const p = offset(per, S.t); p[0].y = p[p.length - 1].y = S.top; return closed(p); };
  const zi = S.zw - S.t;                                                         // 殼壁內面
  const parts = [];
  const add = (geo, col, sub, opt) => { const m = M(geo, col, 'engine', opt); m.userData.pid = 'block'; m.userData.sub = sub; P.add(m); parts.push(m); return m; };
  // 底與前後端：沿周邊的帶狀斷面往 z 擠出（外層古銅、內層黃），夾在左右殼壁之間
  add(ext(strip(0, S.t), -zi, zi), SUMP_COL, '油底殼');
  add(ext(strip(S.t, S.t + 0.01), -zi + 0.01, zi - 0.01), SUMP_IN, '油底殼', { outline: false });
  // 左壁（實心）與右壁（開窗）：外層古銅；內面貼一層黃（輪廓內縮一個壁厚，外緣不會露出黃邊）
  add(ext(side(), -S.zw, -zi), SUMP_COL, '油底殼');
  add(ext(inner(), -zi, -zi + 0.01), SUMP_IN, '油底殼', { outline: false });
  const rs = side(); rs.holes.push(big); add(ext(rs, zi, S.zw), SUMP_COL, '油底殼');
  const ri = inner(); ri.holes.push(rect(W.x0 - E, W.y0 - E, W.x1 + E, W.y1 + E)); add(ext(ri, zi - 0.01, zi), SUMP_IN, '油底殼', { outline: false });
  // 開窗切口：紅色框，填滿殼壁厚度（外側凸出 0.002，看起來是切面那一圈紅）
  const fr = new THREE.Shape(big.getPoints()); fr.holes.push(rect(W.x0, W.y0, W.x1, W.y1)); add(ext(fr, zi - 0.012, S.zw + 0.002), CUTF, '油底殼（剖切面）', { outline: false });
  // 關窗（剖切關閉、駕駛模式）時補上的蓋板
  sumpParts.lid = add(ext(new THREE.Shape(big.getPoints()), zi - 0.011, S.zw + 0.004), SUMP_COL, '油底殼', { outline: false });
  // 上緣凸緣（比殼壁寬一圈，蓋住和缸體的接縫；外緣 z ±1.15，外側是車架橘色縱管 z 1.17）與凸緣下方的螺栓頭
  const FL = { y0: S.top - 0.1, y1: S.top + 0.02 };
  add(mergeGeometries([-1, 1].map(s => new THREE.BoxGeometry(S.x1 - S.x0 + 0.08, FL.y1 - FL.y0, 0.12).translate((S.x0 + S.x1) / 2, (FL.y0 + FL.y1) / 2, s * (S.zw + 0.01)))
    .concat([S.x0 - 0.02, S.x1 + 0.02].map(x => new THREE.BoxGeometry(0.08, FL.y1 - FL.y0, 2 * S.zw + 0.22).translate(x, (FL.y0 + FL.y1) / 2, 0)))), SUMP_COL, '油底殼凸緣');
  const bolts = [];
  for (let x = S.x0 + 0.3; x < S.x1 - 0.1; x += 0.55) for (const s of [-1, 1]) bolts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6).translate(x, FL.y0 - 0.025, s * (S.zw + 0.035)));
  add(mergeGeometries(bolts), '#b9bdc0', '油底殼螺栓', { outline: false });
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 6).translate(-4.6, S.bot - 0.03, 0.3), '#b9bdc0', '放油螺塞');
  // 機油吸油管與濾網（照片：窗內底部一個黑色圓盤，彎管往上接到缸體）
  const PU = new THREE.Vector3(-3.75, S.bot + S.t + 0.13, 0.25);
  add(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 24).translate(PU.x, PU.y, PU.z), '#26292c', '機油濾網');
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([PU.clone().setY(PU.y + 0.05), new THREE.Vector3(PU.x, PU.y + 0.35, PU.z), new THREE.Vector3(PU.x + 0.35, -3.1, 0.2), new THREE.Vector3(PU.x + 0.55, S.top - 0.04, 0.15)]), 20, 0.05, 10), '#9aa3ad', '機油吸油管');
  add(new THREE.CylinderGeometry(0.012, 0.012, S.top - S.bot - 0.1, 6).translate(-4.55, (S.top + S.bot) / 2 + 0.05, 0.55), '#9aa3ad', '機油尺');   // 油尺（照片窗內斜插的細桿；這裡畫直的）
  sumpParts.all = parts;
}

// ---------- 傳動系統（3）：離合器、變速箱、差速器、輪邊減速、煞車 ----------
const DCOL = { case: '#86b99a', flange: '#b9bdc0', cover: '#86b99a', pedal: '#3a3f45', fork: '#7d8894', gear: STEEL, shaft: '#9aa3ad', sleeve: '#d9a42b', disc: '#7a4a2a', plate: IRON, static: '#8d96a3', shoe: '#6b4a2f', cutface: '#c22a2a', tip: '#e2b21b', guard: '#2e3134', brass: '#c9a24a' };   // guard：PTO 輸出軸護套（12/03 S1）   // cutface：最終減速殼開窗的紅色切面；tip：右大齒圈齒尖黃（教具影片）
const drive = DT.buildDrivetrain(P, (geo, kind) => {
  if (kind === 'lug') return M(geo, DCOL.case, 'hitch');   // 限位鏈吊耳：算三點懸吊，只看懸吊（4.3）時殼體淡出、吊耳留著，鏈條才有地方掛
  if (kind !== 'case') return M(geo, DCOL[kind], 'drive');
  const mat = toon(DCOL.case, { side: THREE.DoubleSide });   // 殼體內側漆黃、和教具一樣
  mat.customProgramCacheKey = () => 'caseInside'; mat.onBeforeCompile = sh => { sh.uniforms.uOn = WU.uOn;   // 12/03 Q1b：只在剖切時（駕駛模式、剖切關閉時窗口補上，內壁不上色）
    sh.fragmentShader = 'uniform float uOn;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (uOn > 0.5 && !gl_FrontFacing) gl_FragColor.rgb = vec3(0.85, 0.66, 0.12);'); };
  return M(geo, mat, 'drive');
}, { modelPedals: true });   // 踏板臂與踏墊用原模型（鍍鉻），這裡只畫橫軸下方的拉臂
// 12/22 trc：差速器、煞車、PTO 的細節零件與 3.3／3.4／3.6 小步（js/topics/tr-trc.js）；host 一律用函式包起來（LAB 等在後面才定義）
const trc = TRC.create({ ex: (k, c) => EX.html(k, c), M, P, drive, ts, LAB: () => LAB, hull: g => hullGeoOf(g), outline: planes => { const m = outlineMat(planes); outlines.push(m); return m; }, put: (...a) => put(...a), fmt: (...a) => fmt(...a), gl: (k, l) => gl(k, l), ui: () => ({ ctl, labSeg, labRpm }),
  fly: (s, fade) => { applyFocus(); flyShot(s); if (fade) fadeTo(s[1]); }, setThr: v => { setThr(v); const r = q('t-rpm'); if (r) r.value = ts.target; }, updLab: () => updLab(), markDirty: () => markDirty(),
  hl: gk => { if (!PK) return; const g = gk && PK.groups().get(gk); PK.select(g ? gk : null); },
  toolPto: () => { try { return ptoShaft.visible && dv.pto; } catch (e) { return false; } },
  syncLab: () => { for (const [id, [k]] of Object.entries(LC)) { const el = q(id); if (el) el.value = LAB[k]; }
    info.querySelectorAll('.seg[data-lab]').forEach(g => g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v) === String(LAB[g.dataset.lab]))));
    info.querySelectorAll('.seg[data-labrpm] [data-v]').forEach(x => x.setAttribute('aria-pressed', Math.abs(ts.target - x.dataset.v) < 5)); labApply(); } });
// 飛輪殼下半（12/02 幫手 Y）：原模型的飛輪殼接合板（chassis，x −5.90～−5.60）只有曲軸線以上半圈；缸體裙部兩側到 y −2.92 為止，
// 油底殼後壁從 x −5.75 開始，所以缸體下方、離合器殼前緣（x −5.90）到油底殼之間有縫，從右下方（含駕駛模式）看得到飛輪齒圈的齒。
// 缸體後端在 x −5.90 有一片端板（往下到 y −3.79），油底殼後壁從 x −5.75 開始、上緣凸緣在 x −5.81～−5.73、y −3.02～−2.90：
// 補一個綠色 U 形下蓋，夾在端板與油底殼之間：兩側板 |z| 1.04～1.10（齒圈在 y −2.92 處外緣 |z| 0.96；外側車架縱管內面 z 1.12），
// 底板 y −3.62～−3.56（齒圈最低 −3.50）；x −5.835～−5.755。
// 左右兩半分開：右半在剖切模式（預設）隱藏，照樣看得到齒圈；駕駛模式或剖切關閉時顯示
const flyCover = (() => {
  // 量測後修正：缸體端板背面有凸起到 x −5.84，凸緣高度那一段的縫只剩 0.03，不另做；側板從凸緣下緣（−3.03）往下
  const xa = -5.835, xc = -5.755, z0 = 1.04, z1 = 1.10, yF = -3.03, yb = -3.62, t = 0.06;
  const box = (x0, x1, y0, y1, za, zb) => new THREE.BoxGeometry(x1 - x0, y1 - y0, zb - za).translate((x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2);
  // 12/02 幫手 K：右半（駕駛模式才顯示）側板上緣碰到原模型右側缸體裙部斜伸到端板的長三角形（y −3.03 處 x −5.833）：右半後緣改 x −5.823
  const half = s => { const zz = (a, b) => s > 0 ? [a, b] : [-b, -a], x0 = s > 0 ? xa + 0.012 : xa;
    return mergeGeometries([box(x0, xc, yb, yF, ...zz(z0, z1)), box(x0, xc, yb, yb + t, ...zz(0, z0))]); };
  const mk = (geo, sub) => { const m = M(geo, DCOL.case, 'drive'); m.userData.pid = 'clutch'; m.userData.sub = sub; P.add(m); return m; };
  return { L: mk(half(-1), '飛輪殼'), R: mk(half(1), '飛輪殼') };
})();
const da = { pto: 0, aIn: 0, wIn: 0, aWL: 0, aWR: 0, aEng: 0, clutch: 1, shift: 1, lastGear: 'N', mainPrev: 0 };
let litGear = null;
function lightGears(g) {   // 目前咬合傳力的齒輪亮橘色
  if (litGear === g + dv.pto) return; litGear = g + dv.pto;
  if (PK) PK.unpaint();                            // 零件點選的高亮先還原，改完齒輪色再塗回（不然會記到舊顏色）
  const m0 = m => m.userData.mat0 || m.material;   // 改原始材質與兩種外觀的快取（mach-look.js tint），不論目前是哪種外觀或淡出
  for (const m of Object.values(drive.gears)) LOOK.tint(m0(m), STEEL);
  const on = DT.gearPath(g);   // 12/22 trb：副變速一對＋主變速一對（倒檔加惰輪），見 tr-trb.js
  if (g !== 'N') on.push('pinion', 'crown', 'fpL', 'fpR', 'bullL', 'bullR');
  if (dv.pto) on.push('ptoA', 'ptoB', 'ptoC', 'ptoD');
  for (const k of on) LOOK.tint(m0(drive.gears[k]), '#e8590c', '#e8590c');
  if (PK) PK.paint();
}
function driveTrain(dt) {
  if (!miscP && model.root && ts.open && MISC_STEPS.has(ts.step)) useMisc();   // 用得到的小節：不等背景下載
  const dts = reduceMotion ? 0 : dt * ts.sf, w = VEH.rRear, B = B_REAR, yaw = dv.yaw || 0;
  // 台架模擬（說明欄的檔位、轉彎半徑、煞車、差速鎖控制）：左右輪速度由 bench() 給，車子不動；其餘情況由駕駛模型的車速與偏航率算
  const Bn = bench(), gear = Bn ? Bn.gear : dv.gear, lockOn = Bn ? !!Bn.lock : dv.lock;
  const yw = dv.lock ? 0 : yaw, gp = HX.grip && Bn ? 0 : 1, vL = gp * (Bn ? Bn.vL : dv.v - yw * B / 2), vR = gp * (Bn ? Bn.vR : dv.v + yw * B / 2), vM = (vL + vR) / 2;
  da.aWL -= vL / w * dts; da.aWR -= vR / w * dts; da.bench = !!Bn; if (HX.dW) { da.aWL += HX.dW; da.aWR += HX.dW; HX.dW = 0; }   // dW：手轉齒輪（tr-hands2.js）
  const { aHL, aHR, aMain } = DT.chain(da.aWL, da.aWR), dMain = aMain - da.mainPrev; da.mainPrev = aMain;
  const dEng = ts.rpm / 60 * TAU * dts; da.aEng += dEng;
  const clLab = !ts.drive && ts.open && ts.step === 6 ? DT.clampK(LAB.clPed) : 1;   // 12/22 trb：自由行程 15%，55% 完全分離（估計值）   // 3.1 的踏板行程：踩到 60% 時壓板完全退開（估計值）
  const engaged = ts.run && !dv.clutch && clutchT <= 0 && clLab > 0.02;
  const spCl = SP ? SP.clutch() : null;   // 5.2 小步：離合器踏板由說明欄控制（熄火時也照踏板行程擺）
  da.clutch += ((spCl != null ? spCl : engaged ? clLab : 0) - da.clutch) * Math.min(1, dt * 8);
  const ig = DT.GEAR_I[gear];
  if (ig) da.wIn = dMain * ig / Math.max(dts, 1e-6);                                       // 入檔：輸入軸由車輪反推
  else da.wIn = engaged ? ts.rpm / 60 * TAU : da.wIn * Math.exp(-dt * 0.8);               // 空檔：接合跟引擎，分離慢慢停
  da.aIn += da.wIn * dts;
  if (gear !== da.lastGear) { da.lastGear = gear; da.shift = 0; }
  da.shift = Math.min(1, da.shift + dt * TRB.shiftRate());   // 3.2 同步器小步：換檔慢動作
  const brake = dv.keys.has(' ') || dv.autoBrake;
  const bLv = Bn ? Bn.bL || 0 : brake || dv.bL || dv.keys.has('q') ? 1 : 0, bRv = Bn ? Bn.bR || 0 : brake || dv.bR || dv.keys.has('e') ? 1 : 0;
  drive.pose({ aEng: da.aEng, aIn: da.aIn, aMain, aHL, aHR, aWL: da.aWL, aWR: da.aWR, clutch: da.clutch, gear, shift: da.shift, dt: dts > 0 ? dt : 0, rate: TRB.shiftRate(),
    brakeL: bLv, brakeR: bRv, pto: dv.pto && ts.run ? 1 : 0, lock: lockOn ? 1 : 0 });
  trc.pose({ brakeL: bLv, brakeR: bRv });   // 12/22 trc：煞車凸輪、蹄片繞錨銷、PTO 撥叉、安全護罩
  // 排檔桿：H 形檔位（前後 = 繞 z、左右 = 繞 x）；PTO 桿往後扳 = 接合（兩根桿的用途為推測）
  const HP = { N: [0, 0], '1': [1, -1], '2': [-1, -1], '3': [1, 1], '4': [1, -1], '5': [-1, -1], '6': [1, 1], R: [-1, 1], R2: [-1, 1] }[gear] || [0, 0];   // 12/22：主變速 H 形（1、2、3、R），高低速段由副變速決定（推測）
  if (W.lg) { W.lg.rotation.z += (-HP[0] * 0.28 - W.lg.rotation.z) * 0.2; W.lg.rotation.x += (HP[1] * 0.16 - W.lg.rotation.x) * 0.2; }
  if (W.lp) W.lp.rotation.z += ((dv.pto ? 0.35 : -0.1) - W.lp.rotation.z) * 0.2;
  if (W.ped) for (const [k, g] of Object.entries(W.ped)) g.rotation.z = drive[{ C: 'pedC', BL: 'pedBL', BR: 'pedBR' }[k]].rotation.z;   // 原模型踏板跟著傳動模型的踏板角度
  { const h = SP ? SP.hb() : null; REAR.hb.rotation.z += ((h != null ? h : dv.gear === 'N' && Math.abs(dv.v) < 0.05 ? 0 : -0.45) - REAR.hb.rotation.z) * Math.min(1, dt * 6); }   // 5.2 小步 3 由說明欄拉起／放下
  if (SP) SP.pose3D(dt);   // 5.1、5.2 補件：扇形齒、球頭、連接片、差速鎖踏鈕   // 手煞車桿：空檔停車時拉起，起步後放下（推測）
  put('r-pto', dv.pto ? `${fmt(ts.rpm / DT.PTO.i)} rpm${Math.abs(ts.rpm - 1970) < 60 ? '（標準 540）' : ts.rpm > 2030 ? '（高於標準 540，農具轉太快）' : ''}` : '未接合（P 鍵）');
  lightGears(gear);
  // 讀值（實際轉速，不受慢動作影響）
  const rpmOf = rad => Math.abs(rad) * 60 / TAU, wL = vL / w, wR = vR / w;
  const nIn = ig ? rpmOf(vM / w * ratioOf(gear)) : engaged ? ts.rpm : rpmOf(da.wIn);
  put('r-cst', !engaged ? '分離（踩下）' : ig && Math.abs(nIn - ts.rpm) > 30 ? '半離合（打滑）' : '接合', false);
  put('r-ne', `${fmt(ts.rpm)} rpm`); put('r-nin', `${fmt(nIn)} rpm`); put('r-nin2', `${fmt(nIn)} rpm`);
  put('r-ncs', `${fmt(nIn / DT.cntRatio(gear))} rpm`); put('r-nm', ig ? `${fmt(nIn / Math.abs(ig))} rpm` : '0 rpm（空檔）');
  put('r-gear', GEARS.find(x => x[0] === gear)[1] + (ig ? `，i = ${fmt(Math.abs(ig), 2)}` : ''));
  put('r-wl', `${fmt(rpmOf(wL), 1)} rpm`); put('r-wr', `${fmt(rpmOf(wR), 1)} rpm`); put('r-wc', `${fmt(rpmOf((wL + wR) / 2) * DT.FINAL, 1)} rpm`);
  put('r-wsp', `${fmt(rpmOf((wL - wR) / 2 * DT.FINAL) * 14 / 10, 1)} rpm`);   // 半軸齒輪 14 齒 ÷ 行星小齒輪 10 齒（模型齒數）
  const itot = Math.abs(ratioOf(gear)), Tw = Tfull(Math.max(ENG.idle, ts.rpm)) * itot * VEH.eta / 2;   // 目前轉速的全負載扭矩
  put('r-itot', itot ? `${fmt(itot, 1)} : 1` : '—（空檔）'); put('r-Tw', itot ? `${fmt(Tw)} N·m` : '0'); put('r-ipl', `${DT.FINAL} : 1`);
  const bl = bLv > 0.02, br = bRv > 0.02;
  put('r-brk', bl && br ? '兩側煞住' : bl ? '只煞左輪' : br ? '只煞右輪' : '放開');
}
const CL = { mu: 0.3, F: 3500, n: 2, rm: 0.10 }, Tclutch = CL.mu * CL.F * CL.n * CL.rm;



// ---------- 載入外觀模型 ----------
const model = { root: null, parts: {}, fan: null, fanC: new THREE.Vector3(), hood: null, hoodPivot: null };
let loading = false;
// 拆分規則：pick(重心，車身座標) → 0 留在原群組、1 拆到 to、2 丟掉
const inPed = c => c.x > -10.1 && c.x < -7.6 && c.y < -1.85 && c.y > -3.45;                              // 踏板範圍（橫軸 x -9.92 到踏墊 x -8.1）
const PED_DIV = x => Math.min(1.865, Math.max(1.22, 1.24 + (x + 9.1) * 1.07));                            // 右側內、外兩片煞車踏板的 z 分界
// 12/31 懸空檢查：原模型的碎件（旁邊的零件已經換成程序或 CAD 零件，剩下它浮在半空中）。[群組, 網格名, 中心, 大小]，車身座標
const LOOSE = [
  ['cut_rear', 'mesh_12', [-12.83, -2.43, 2.52], [1.17, 1.07, 0.73]], ['cut_rear', 'mesh_12_1', [-12.83, -2.43, 2.52], [1.17, 1.07, 0.73]], ['cut_rear', 'mesh_12', [-12.83, -2.43, -2.52], [1.17, 1.07, 0.73]], ['cut_rear', 'mesh_12_1', [-12.83, -2.43, -2.52], [1.17, 1.07, 0.73]],   // 夾舊喇叭管的 U 形螺栓座
  ['body', 'mesh_3_3', [-5.83, -0.05, 1.54], [0.06, 0.07, 0.03]], ['body', 'mesh_3_3', [-5.83, -0.05, -1.54], [0.06, 0.07, 0.03]],   // 舊電瓶側板的螺栓
  ['fuel', 'mesh_18', [-3.74, -0.63, 1.09], [0.1, 0.2, 0.22]], ['fuel', 'mesh_18_3', [-3.74, -0.63, 1.09], [0.1, 0.2, 0.22]], ['fuel', 'mesh_18', [-3.74, -1.3, 1.06], [0.1, 0.19, 0.22]], ['fuel', 'mesh_18_3', [-3.74, -1.3, 1.06], [0.1, 0.19, 0.22]],   // 舊噴油管的彎頭
  ['fuel', 'mesh_18', [-3.74, -0.93, 1.57], [0.1, 0.21, 0.18]], ['fuel', 'mesh_18_3', [-3.74, -0.93, 1.57], [0.1, 0.21, 0.18]], ['fuel', 'mesh_18_5', [-3.74, -0.93, 1.57], [0.1, 0.21, 0.18]], ['fuel', 'mesh_18', [-2.55, -0.06, 1.1], [0.04, 0.08, 0.11]],
  ...[[-1.92, 0.27, 0.07], [-2.36, 0.14, 0.05], [-2.36, 0.14, -0.07], [-2.03, 0.07, 0.15], [-2.16, 0.27, 0.08], [-2.39, 0.05, -0.16]].map(c => ['electric', 'mesh_14_3', c, [0.04, 0.04, 0.04]]),   // 舊出水座的螺栓
  ['chassis', 'mesh_6_4', [-1.84, -1.65, 1.19], [0.06, 0.03, 0.07]], ['chassis', 'mesh_6_4', [-1.98, -1.65, 1.19], [0.06, 0.03, 0.06]] ];
const SPLITS = [
  ...LOOSE.map(([key, mesh, c, s]) => ({ key, mesh, to: null, pick: p => Math.abs(p.x - c[0]) < s[0] / 2 + 0.01 && Math.abs(p.y - c[1]) < s[1] / 2 + 0.01 && Math.abs(p.z - c[2]) < s[2] / 2 + 0.01 ? 2 : 0 })),
  // 原模型右側變速箱下方一支橘色細管（x -7～-12.5、y 約 -3.5、z 1.0～1.4，後端往上彎；推測是原模型的液壓油管）：和程序建立的三支鋼油管重複，
  // 而且踩煞車時踏板臂會壓進去（干涉檢查 11/26）。丟掉
  { key: 'chassis', mat: 'Laiton', to: null, pick: c => c.x < -6.4 && c.x > -12.8 && c.y < -2.85 && c.y > -3.9 && c.z > (c.x < -10.4 && c.x > -12.2 ? -0.15 : 0.85) && c.z < 1.55 ? 2 : 0 },
  // 同一組原模型油管的前段（x -7.13～-1.79：沿油底殼右側斜上到引擎右前方的齒輪泵，一粗一細）：12/02 改由程序建立的兩支銀色鋼管走同一路線，原模型這段丟掉；
  // （12/03 R1：泵改到噴油泵前方（tractor-model.js HYDP），原本保留的泵頂出油凸緣也一起丟掉）
  { key: 'chassis', mat: 'Laiton', to: null, pick: c => c.x > -7.3 && c.x < -1.75 && c.y < -1.6 && c.y > -3.65 && c.z > 1.0 && c.z < 1.7 ? 2 : 0 },
  // 腳踏板後端（x < -11.22）原本伸進煞車鼓與喇叭管擴口（鼓外蓋前緣 x -11.28）：切掉，腳踏板停在後橋殼前面（照片 e99cdcf6，腳踏板後面有間隙）
  { key: 'chassis', mat: 'Laiton', to: null, pick: c => c.x < -11.22 && c.x > -12.3 && Math.abs(c.z) > 0.9 && Math.abs(c.z) < 2.7 && c.y > -2.8 && c.y < -2.2 ? 2 : 0 },
  { key: 'chassis', mat: 'Laiton', to: 'axle_L', pick: c => c.x < -10.3 && Math.abs(c.z) > 1.6 ? (c.z < 0 ? 1 : 2) : 0 },   // 腳踏板留下；左後橋外殼拆出；右側改用程序建立的開窗殼體
  { key: 'chassis', mat: 'Noir mat', to: 'rear_box', pick: c => c.x < -13 ? 1 : 0 },                                       // 後方 PTO 箱體
  { key: 'hitch', mat: 'Alum', to: null, pick: c => Math.abs(c.z) > 3.6 ? 2 : 0 },   // 原模型限位鏈的舊掛鉤（|z| 3.84，現在在最終減速殼裡面）：只看懸吊時會懸空，丟掉；鏈條改掛 tractor-drive.js 的吊耳
  // 原模型踏板（材質 Calandre）：拆成離合器（左）與兩片煞車（右，內側 = 左輪、外側 = 右輪），之後各自繞橫軸轉。
  // 右側兩片的臂身從踏墊往後下方斜向內收到橫軸；分界線 PED_DIV(x) 由模型頂點量得（估計值）
  { key: 'chassis', mat: 'Calandre', to: 'pedal_C', pick: c => inPed(c) && c.z < -0.9 ? 1 : 0 },
  { key: 'chassis', mat: 'Calandre', to: 'pedal_BL', pick: c => inPed(c) && c.z > 0.9 && c.z < PED_DIV(c.x) ? 1 : 0 },
  { key: 'chassis', mat: 'Calandre', to: 'pedal_BR', pick: c => inPed(c) && c.z >= PED_DIV(c.x) ? 1 : 0 },
  // 前軸支架：含往後接到缸體前端（x -2.45）的上半段，教具整塊是綠色（照片 1af411dc、d6454ae6）；油底殼（y < -2.95）不動
  // （液壓齒輪泵：12/03 R1 改由 tractor-model.js hydPump() 建立 hydpump 群組，原模型右前下方的灰色小圓筒在 dress() 丟掉）
  { key: 'cut_engine', mat: 'Moteur', to: 'front_support', pick: c => (c.x > -0.45 && c.y < -2.2) || (c.x > -2.35 && c.y < -1.4 && c.y > -2.95) ? 1 : 0 },
  // 原模型油底殼：丟掉，改用程序建立的油底殼（見上方 SUMP；使用者 12/02 回報破碎）。缸體下緣的鋸齒在 loadModel 由 flattenSkirt 壓平
  { key: 'cut_engine', mat: 'Moteur', to: null, pick: c => c.y < SUMP.top + 0.02 && c.x < -0.45 && c.x > -5.85 ? 2 : 0 },
  // （原模型左側排氣歧管、直立排氣管、黑色濾清器：改在 tractor-model.js 的 dress() 丟掉，首頁封面也一致）
  { key: 'steer_wheel', mat: 'Noir', to: 'steer_spoke', pick: c => Math.hypot(c.x + 9.05, c.y - 2.41, c.z - 0.06) < 0.92 ? 1 : 0 },   // 方向盤輻條與輪轂（中心由外框量得，估計值）
  // 引擎蓋切割線往後移到儀表板前緣（使用者 11/26 回報）：原模型引擎蓋後緣在 x -5.55，到儀表板（x -6.9 開始升高）之間的車身頂面
  // （平台頂面 y 1.64～1.68，兩側往下捲到 y ≈ 1.25）拆出來併入引擎蓋，跟著掀開；dress() 補的蓋板（mesh_body_cowl）也在這個範圍，一起併入。
  // 拆出的網格名稱以 _hood 結尾、位置是「關閉」狀態（原引擎蓋是已掀開的狀態），rehingeHood 依名稱分開處理
  // （12/02 幫手 K：兩側各一條長三角形從切割線斜伸到儀表板側面 x −7.05、重心 x ≈ −6.87、|z| ≈ 1.79，留在車身；不然蓋片收接縫後會和車身側面重疊）
  // 12/03 幫手 R2：這片拆出的車身頂面（cowl，電瓶上方）；12/03 Q1b：和長引擎蓋（hood）同一個鉸鏈一起掀起（教具有長引擎蓋）
  { key: 'body', mat: 'Material', to: 'cowl', pick: c => c.x > HOOD_CUT && c.x < -5.45 && c.y > 1.25 && c.y < 1.8 && !(c.x < HOOD_CUT + 0.01 && Math.abs(c.z) > 1.7) ? 1 : 0 },
  // 電瓶前方的右側車身側板（x -7.45～-5.55、z 1.56～1.72）：原模型整片封住，看不到電瓶；教具這裡是開放的橘色框架（照片 7a383a96：
  // 從右側直接看到電瓶與剖開的極板，下半有護板）。電瓶範圍（x -6.95～-5.3、y < 0.62）挖掉，上方留一段當作電瓶上方的蓋板
  // 12/03 R1：電瓶改成左右各一顆（影片 walk2_t62：左側也看得到剖開的電瓶與外護蓋）→ 左右兩側都挖開，下緣放低到 −0.66（電瓶托盤底 −0.61）
  { key: 'body', mat: 'Material', to: null, pick: c => c.x > -6.95 && c.x < -5.3 && c.y > -0.66 && c.y < 0.62 && Math.abs(c.z) > 1.45 ? 2 : 0 },
  { key: 'body', mat: 'Noir mat', to: null, pick: c => c.x < -10.5 && c.x > -16.6 && Math.abs(c.z) < 2.7 && c.y > -1.3 ? 2 : 0 },   // 原模型黑色軟墊座椅：改用程序建立的橘色鐵座椅
];
// 缸體下緣：原模型有些長三角形從缸體一路斜伸到油底殼（最低 y -3.27），拆掉油底殼後留下鋸齒；把油底殼範圍內低於 SUMP.top 的頂點壓平到 SUMP.top
// （被壓平的三角形變成水平面或零面積，邊緣成一直線，蓋在程序油底殼的凸緣裡）
// 三個頂點都在範圍內的三角形（整片在油底殼裡，各種材質：殼、螺栓、放油螺塞…）直接丟掉，不然壓平後會變成一片水平面
function flattenSkirt(o) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, M4 = veh.matrixWorld.clone().invert().multiply(o.matrixWorld), Mi = M4.clone().invert();
  const q = g.attributes.position, v = [0, 1, 2].map(() => new THREE.Vector3()), inR = p => p.y < SUMP.top && p.x > -5.85 && p.x < -0.45;
  const keep = [], pos = []; let hit = 0;
  for (let t = 0; t < q.count; t += 3) {
    let k = 0; for (let j = 0; j < 3; j++) { v[j].set(q.getX(t + j), q.getY(t + j), q.getZ(t + j)).applyMatrix4(M4); if (inR(v[j])) k++; }
    if (k) hit++; if (k === 3) continue;
    keep.push(t); for (const p of v) { if (inR(p)) p.y = SUMP.top; p.applyMatrix4(Mi); pos.push(p.x, p.y, p.z); }
  }
  if (!hit) return;
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const [n, a] of Object.entries(g.attributes)) { if (n === 'position') continue; const arr = [];
    for (const t of keep) for (let j = 0; j < 3; j++) for (let c = 0; c < a.itemSize; c++) arr.push(a.getComponent ? a.getComponent(t + j, c) : a.array[(t + j) * a.itemSize + c]);
    out.setAttribute(n, new THREE.Float32BufferAttribute(arr, a.itemSize)); }
  o.geometry = out;
}
// 兩片煞車踏板的轂（12/02 幫手 Y）：原模型是同一根套在橫軸上的圓柱，依重心拆開後兩邊的長三角形在分界 z 1.22 附近互相重疊約 0.06。
// 在轂的範圍內把頂點 z 夾到分界兩側（內片 ≤ 1.212、外片 ≥ 1.228），兩個轂之間留 0.016 的縫
function clampPedHub(geo, M4, side) {
  const Mi = M4.clone().invert(), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M4);
    if (v.x < -10.1 || v.x > -9.7 || v.y < -3.3 || v.y > -2.95) continue;
    if (side < 0 ? v.z <= 1.212 : v.z >= 1.228) continue;
    v.z = side < 0 ? 1.212 : 1.228; v.applyMatrix4(Mi); p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
}
// 依三角形重心把幾何拆成數份：pick(重心) 回傳 0（留在原網格）、1（第二份）、2（丟掉）
function splitTris(geo, M, pick) {
  const g = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(g.attributes), out = [{}, {}];
  for (const o of out) for (const n of names) o[n] = [];
  const pa = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < pa.count; t += 3) {
    c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pa, t + k)); c.multiplyScalar(1 / 3).applyMatrix4(M);
    const w = pick(c); if (w === 2) continue;
    for (const n of names) { const a = g.attributes[n]; for (let k = 0; k < 3; k++) for (let j = 0; j < a.itemSize; j++) out[w][n].push(a.array[(t + k) * a.itemSize + j]); }
  }
  return out.map((o, i) => { if (!o.position.length) return null; const b = new THREE.BufferGeometry(); for (const n of names) b.setAttribute(n, new THREE.Float32BufferAttribute(o[n], g.attributes[n].itemSize, g.attributes[n].normalized)); return b; });
}
// 引擎蓋切割線的接縫（12/02 幫手 K）：拆出併入引擎蓋的車身頂面和留下的車身共用切割線上的頂點，引擎蓋完全關閉時兩片沿整條線相接
// （切割線 x ≈ −6.8 與兩側下緣 y ≈ 1.25～1.3）。把這些共用頂點沿蓋片表面往蓋片內側收 d（veh 座標，約 2.5 mm），留一條鈑金接縫
// 位移方向 = 含該頂點的蓋片三角形重心方向的平均（同一位置的頂點用同一位移，蓋片內部不會裂開）
function insetSeam(geo, other, M, d) {
  const Mi = M.clone().invert(), key = v => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`, v = new THREE.Vector3(), c = new THREE.Vector3();
  const op = other.attributes.position, shared = new Set();
  for (let i = 0; i < op.count; i++) shared.add(key(v.fromBufferAttribute(op, i).applyMatrix4(M)));
  const p = geo.attributes.position, P = [], dir = new Map();
  for (let i = 0; i < p.count; i++) P.push(v.fromBufferAttribute(p, i).applyMatrix4(M).clone());
  for (let t = 0; t < p.count; t += 3) {
    c.copy(P[t]).add(P[t + 1]).add(P[t + 2]).multiplyScalar(1 / 3);
    for (let k = 0; k < 3; k++) { const kk = key(P[t + k]); if (!shared.has(kk)) continue; const u = c.clone().sub(P[t + k]); if (u.lengthSq() < 1e-12) continue;
      (dir.get(kk) || dir.set(kk, new THREE.Vector3()).get(kk)).add(u.normalize()); }
  }
  for (let i = 0; i < p.count; i++) { const g = dir.get(key(P[i])); if (!g || g.lengthSq() < 1e-12) continue;
    v.copy(P[i]).addScaledVector(g.clone().normalize(), d).applyMatrix4(Mi); p.setXYZ(i, v.x, v.y, v.z); }
  p.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
}
// 程序傳動零件換成 CAD 零件（tr-cad.js）；換完重設齒輪亮色、點選分組與聚焦
function useCad(cad) {
  if (!cad) return;
  const COL = { ...DCOL, case2: '#9aa3ad', dark: '#5d656e' };
  try { applyCad({ drive, fly, cad, mk: (geo, kind, sys, hull) => M(geo, COL[kind], sys, { hull }), drop: m => { const L = bySys[m.userData.sys], i = L ? L.findIndex(x => x.mesh === m) : -1; if (i >= 0) L.splice(i, 1); } }); }
  catch (e) { console.warn('傳動系 CAD 套用失敗，改用程序幾何', e); return; }
  model.cad = cad; trc.onCad(); litGear = null; pkTagged = false; if (PK) { const s = PK.selected; PK.unpaint(); PK.refresh(); if (s) PK.select(s); }
  if (DE) DE.setSimple(simpleEngine());
  applyFocus(); markDirty();
}
// 第三批 CAD 零件（tr-misc.js）：第一個畫面出來後 2.5 秒在背景下載，或打開 3.4、3.6、第 4、5 章時立刻下載；失敗時保留程序幾何
var miscP = null;   // var：driveTrain() 在這之前就可能被呼叫
function useMisc() {
  if (miscP) return; miscP = loadMisc().then(async cad => {
    const hull = await prepMisc(cad), K = miscKit(cad, hull, { M, hullGeo: hullGeoOf, tint: (m, c) => LOOK.tint(m, c), root: () => veh,
      drop: m => { const L = bySys[m.userData.sys], i = L ? L.findIndex(x => x.mesh === m) : -1; if (i >= 0) L.splice(i, 1); } });
    if (PK) PK.unpaint();
    trc.onMisc(K); TRD.onMisc(K); SP.onMisc(K);
    // 油缸、活塞、推桿、曲柄、搖臂軸
    const L_ = sub => ({ sys: 'hitch', pid: 'lift', sub });
    K.drop(cylOld); K.put(hyd, 'lift_cylinder', L_('舉升油缸')); K.put(hyd, 'cylinder_cut_face', { ...L_('舉升油缸'), outline: false, pick: false });
    K.swap(pist, 'lift_piston', L_('舉升油缸活塞')); K.swap(prod, 'lift_push_rod', L_('舉升油缸活塞推桿')); prod.scale.x = 1; HY.cadRod = true;
    K.swap(crankG.children[0], 'lift_crank', L_('舉升曲柄')); K.swap(crankG.children[1], 'rockshaft', L_('舉升搖臂軸')); K.put(crankG, 'lift_crank_pin', L_('舉升曲柄銷'));
    // 原模型舉升器殼裡有幾片肋板穿過控制閥與油缸：拿掉碰到這兩件的三角形；剖切關閉、駕駛模式時補回來（蓋板）
    for (const m of model.parts.cut_lift || []) K.trim(m, K.hits([[-12.64, -0.44, -0.17, -11.7, -0.05, 0.4], [-13.2, -1.33, -0.36, -11.5, -0.57, 0.4]]), true);
    // 蝸桿：原本的網格換幾何（樞軸仍是 SBOX.c）
    if (model.worm) { const w = model.parts.steerworm[0]; w.position.set(0, 0, 0); w.quaternion.identity(); w.scale.set(1, 1, 1); K.swap(w, 'steering_worm', { col: null }); }
    model.misc = cad; halfCut.list = null; litGear = null; pkTagged = false;
    if (PK) { const s = PK.selected; PK.refresh(); if (s) PK.select(s); }
    applyFocus(); markDirty();
  }).catch(e => console.warn('PTO、煞車、液壓、轉向 CAD 載入失敗，改用程序幾何', e));
}
async function loadModel() {
  if (model.root || loading) return; loading = true;
  try {
    const cadP = loadDrivetrain().catch(e => { console.warn('傳動系 CAD 載入失敗，改用程序幾何', e); return null; });   // 和車身模型同時下載
    const { root, parts } = await loadTractor();
    await Promise.race([cadP.then(useCad), new Promise(r => setTimeout(r, 4000))]);   // 最多多等 4 秒；晚到就到時再換上
    const g = root.clone(true); veh.add(g); g.updateMatrixWorld(true);
    const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o); });
    const keyOf = o => { let n = o; while (n.parent && /^mesh_/.test(n.name || 'mesh_')) n = n.parent; return n.name; };
    const add = (o, key) => { o.userData.key = key; addModelMesh(o, key); (model.parts[key] ||= []).push(o); };
    for (const o of meshes) {
      const key = keyOf(o); o.geometry = o.geometry.clone(); o.material = o.material.clone();
      if (key === 'cut_engine') flattenSkirt(o);
      const sps = SPLITS.filter(r => r.key === key && (r.mesh ? r.mesh === o.name : r.mat === o.material.name));
      if (sps.length) {   // 同一材質合併了不同零件：依三角形位置拆開，分別上色（教具照片）；同一材質可有多條規則，依序從剩下的部分拆
        const inv = veh.matrixWorld.clone().invert().multiply(o.matrixWorld), mat0 = o.material;
        let rest = o.geometry; const outs = [];
        for (const sp of sps) { if (!rest) break; const [r, other] = splitTris(rest, inv, sp.pick); rest = r; if (other && sp.to) outs.push([sp.to, other]); }
        const mk = (geo, to) => { if (to === 'pedal_BL' || to === 'pedal_BR') clampPedHub(geo, inv, to === 'pedal_BL' ? -1 : 1); const m = new THREE.Mesh(geo, mat0.clone()); m.name = o.name + '_' + to; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); m.updateMatrixWorld(true); add(m, to); };
        if (rest) { o.geometry = rest; add(o, key); } else o.visible = false;   // 整份都被拆走：原網格不再顯示
        for (const [to, geo] of outs) { if (to === 'cowl' && rest) insetSeam(geo, rest, inv, 0.012); mk(geo, to); }
        continue;
      }
      add(o, key);
    }
    model.root = g;
    halfCut.list = null; halfCut.on = null;   // 模型裡也有 cutCloser／cutOnly（電瓶、空濾、水箱、噴油泵剖面，12/03 R1）：重新收集
    for (const o of model.parts.hub_RR || []) o.visible = false;   // 原模型右輪轂改用程序建立的最終減速殼與輪軸凸緣（教具照片）
    // 12/03 Q1b（使用者更正：教具有裝長引擎蓋）：長引擎蓋（hood，tractor-model.js 已烘成關閉姿勢、鼻罩拆成固定的 nosecowl）和電瓶上方那一段（cowl）
    // 是同一片引擎蓋，一起掛在儀表板前緣的鉸鏈上：平常（教具展示）往前上方掀起約 60°（影片 walk2_t34–35、t62：蓋子後端在儀表板前、有一支撐桿），
    // 駕駛模式或取消「打開引擎蓋」時蓋上；蓋板內面（後端）裝儀表與鑰匙開關（walk2_t34–39）
    model.hood = model.parts.hood || [];
    model.hoodP = (model.parts.cowl || []).length ? rehingeHood(g, [...model.parts.cowl, ...model.hood]) : null;
    if (model.hoodP) for (const m of model.hood) if (m.name === 'mesh_21_1') { m.updateWorldMatrix(true, false); const [a] = splitTris(m.geometry, veh.matrixWorld.clone().invert().multiply(m.matrixWorld), p => Math.abs(p.x + 4.18) < 0.06 && Math.abs(p.y - 4.91) < 0.08 && Math.abs(p.z - 1.76) < 0.08 ? 2 : 0); if (a) m.geometry = a; }   // 舊鼻罩的扣子，浮在蓋子外面 0.13
    if (model.hoodP) { hoodLap(model.hoodP); dashOnCowl(model.hoodP.children[0]); }
    // 12/04 G3：引擎蓋支撐桿（tractor-model.js hoodRod，掀起姿勢）繞油箱後上角的耳板轉：蓋子開始放下時先往前倒、平躺在油箱頂左緣
    model.rodP = (model.parts.hoodrod || []).length ? pivotOf(g, [model.parts.hoodrod[0]], V3(...HROD.L)) : null;
    // 轉向機蝸桿（tractor-model.js steerBox）：跟著方向盤繞轉向柱軸線轉
    model.worm = (model.parts.steerworm || []).length ? pivotOf(g, model.parts.steerworm, V3(...SBOX.c)) : null;
    // 風扇：繞自身中心沿 x 軸轉
    const fm = model.parts.fan || [];
    if (fm.length) { const b = new THREE.Box3(); fm.forEach(m => b.expandByObject(m)); b.getCenter(model.fanC); veh.worldToLocal(model.fanC);
      model.fan = pivotOf(g, fm, model.fanC); }
    setupWheels(g); setupWindows();
    applyFocus(); resize(); markDirty();
    const st = $('tr-status'); if (st) st.remove();
    showReady(); setTimeout(useMisc, 2500);
  } catch (e) { const st = $('tr-status'); if (st) st.textContent = '模型載入失敗：' + e.message; console.error(e); showReady('模型載入失敗：' + e.message); }
}


// ---------- 車輪、轉向與駕駛 ----------
// 把一組零件掛到以 c（車身座標）為原點的樞軸上，之後轉這個樞軸即可
function pivotOf(parent, meshes, c) {
  const pv = new THREE.Group(); pv.position.copy(c); parent.add(pv); parent.updateMatrixWorld(true); pv.updateMatrixWorld(true);
  meshes.forEach(m => pv.attach(m)); return pv;
}
const AX_R = { x: -12.8255, y: -2.405 }, AX_F = { x: -0.1165, y: -4.2525 };   // 後軸、前軸中心（車身座標）
const B_REAR = (8.4 + 2 * DT.TRACK_DZ) * UNIT;   // 後輪距（輪胎中心）：原模型 8.4 單位 ≈ 1.29 m，加寬後約 1.75 m（估計值，見 tractor-drive.js TRACK_DZ）
const W = { rear: [], rearK: [], front: [], kn: [], sw: null, swAxis: new THREE.Vector3(), rR: U(0.66), rF: U(0.36), track: U(1.3) };   // rR、rF：3D 輪胎畫出來的大小（載入後量得），只用來讓輪子轉動時不像在打滑；計算一律用 VEH.rRear
function setupWheels(g) {
  const box = ms => { const b = new THREE.Box3(); ms.forEach(m => b.expandByObject(m)); b.min.applyMatrix4(veh.matrixWorld.clone().invert()); b.max.applyMatrix4(veh.matrixWorld.clone().invert()); return b; };
  const pr = model.parts;
  for (const k of ['wheel_RL', 'wheel_RR', 'hub_RR']) if (pr[k]) { W.rear.push(pivotOf(g, pr[k], new THREE.Vector3(AX_R.x, AX_R.y, 0))); W.rearK.push(k); }
  if (pr.wheel_RL) { const b = box(pr.wheel_RL); W.rR = (b.max.y - b.min.y) / 2; }
  const zs = [];
  for (const [w, kn] of [['wheel_FL', 'knuckle_L'], ['wheel_FR', 'knuckle_R']]) {
    if (!pr[w]) continue;
    const b = box(pr[w]), c = b.getCenter(new THREE.Vector3()); W.rF = (b.max.y - b.min.y) / 2; zs.push(c.z);
    // 12/03 幫手 T2（使用者：前軸粗管看起來沒接到輪子）：主銷原本放在 |z| 4.3（輪框內），但轉向節的主銷座（上叉 y −2.5、下座 y −3.6～−4.0）
    // 和前軸端座（|z| 3.3～3.7）都在 |z| ≈ 3.62，轉向時轉向節繞 4.3 擺、離開軸端（看起來脫開）。改成 KP_Z（軸端座中心）
    const KP_Z = 3.62;
    const steerP = pivotOf(g, pr[kn] || [], new THREE.Vector3(AX_F.x, AX_F.y, Math.sign(c.z) * KP_Z));   // 轉向節：繞主銷（kingpin，在前軸端座）轉
    const sp0 = steerP.position.clone(); steerP.updateMatrixWorld(true);
    const spin = pivotOf(steerP, pr[w], new THREE.Vector3(0, 0, c.z - Math.sign(c.z) * KP_Z));   // 輪子：轉向＋繞輪軸滾動
    W.front.push({ steerP, spin, left: c.z < 0, kp: sp0 });
  }
  if (zs.length === 2) W.track = Math.abs(zs[0] - zs[1]);
  setupLinkage(g);
  setupHitch(g);
  for (const [k, n] of [['lever_gear', 'lg'], ['lever_pto', 'lp']]) if (pr[k]) {   // 排檔桿、PTO 桿：以下端為支點
    const b = box(pr[k]), c = b.getCenter(new THREE.Vector3()); c.y = b.min.y; W[n] = pivotOf(g, pr[k], c);
    REAR.tower(pr[k], b.min.y, W[n]); }
  if (pr.pedal_C) W.ped = { C: pivotOf(g, pr.pedal_C, V3(DT.PED.piv.x, DT.PED.piv.y, 0)), BL: pivotOf(g, pr.pedal_BL || [], V3(DT.PED.piv.x, DT.PED.piv.y, 0)), BR: pivotOf(g, pr.pedal_BR || [], V3(DT.PED.piv.x, DT.PED.piv.y, 0)) };   // 踏板繞橫軸轉
  if (pr.steer_wheel) {   // 方向盤：用頂點的主成分分析找輪圈平面，法向量就是轉向柱軸；中心取頂點平均（輪圈對稱）
    const pts = [], v = new THREE.Vector3(), inv = veh.matrixWorld.clone().invert();
    for (const m of pr.steer_wheel) { const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 3) pts.push(v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv).clone()); }
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const p of pts) { const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += d[i] * d[j]; }
    const mul = u => new THREE.Vector3(C[0] * u.x + C[1] * u.y + C[2] * u.z, C[3] * u.x + C[4] * u.y + C[5] * u.z, C[6] * u.x + C[7] * u.y + C[8] * u.z);
    const e1 = new THREE.Vector3(1, 0.3, 0.2); for (let k = 0; k < 60; k++) e1.copy(mul(e1)).normalize();
    const e2 = new THREE.Vector3(0.2, 1, 0.3); for (let k = 0; k < 60; k++) { e2.copy(mul(e2)); e2.addScaledVector(e1, -e2.dot(e1)).normalize(); }
    W.swAxis.crossVectors(e1, e2).normalize(); if (W.swAxis.y < 0) W.swAxis.negate();
    W.sw = pivotOf(g, [...pr.steer_wheel, ...(pr.steer_spoke || [])], c);
  }
  if (pr.throttle) W.thr = pivotOf(g, pr.throttle, V3(THR.x, THR.y, THR.z));   // 手油門桿：繞支點（z 軸）前後扳
}
// ---------- 轉向連桿（教具：中央轉向臂式）。車身座標的關節點由模型零件外框量得（估計值） ----------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), Y_ = V3(0, 1, 0);
const LK = { CR: V3(-0.12, -2.45, 0), D0: V3(-0.14, -2.1, -1.05), T0: { L: V3(-1.27, -2.7, -0.27), R: V3(-1.27, -2.7, 0.27) },
  O0: { L: V3(-1.27, -2.7, -3.6), R: V3(-1.27, -2.7, 3.6) }, PP: V3(-7.42, -1.0, -0.6), PE0: V3(-7.42, -1.86, -1.25) };
LK.pAx = new THREE.Vector3().subVectors(LK.PE0, LK.PP).cross(V3(1, 0, 0)).normalize();
const segF = (g, ms, a0, b0) => { if (!ms) return null; const p = pivotOf(g, ms, a0); p.userData = { a0: a0.clone(), d0: b0.clone().sub(a0).normalize() }; return p; };
const segSet = (p, a, b) => { if (!p) return; p.position.copy(a); p.quaternion.setFromUnitVectors(p.userData.d0, b.clone().sub(a).normalize()); };
const rotAbout = (pt, c, ax, a) => pt.clone().sub(c).applyAxisAngle(ax, a).add(c);
const bisect = (f, lo, hi) => { let flo = f(lo); if (flo * f(hi) > 0) return null; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2, fm = f(m); if (fm * flo <= 0) hi = m; else { lo = m; flo = fm; } } return (lo + hi) / 2; };
function setupLinkage(g) {
  const pr = model.parts;
  LK.bell = pr.bellcrank ? pivotOf(g, pr.bellcrank, LK.CR) : null;
  LK.pit = pr.pitman ? pivotOf(g, pr.pitman, LK.PP) : null;
  LK.drag = segF(g, pr.draglink, LK.PE0, LK.D0);
  LK.tie = { L: segF(g, pr.tie_L, LK.T0.L, LK.O0.L), R: segF(g, pr.tie_R, LK.T0.R, LK.O0.R) };
  LK.Ld = LK.PE0.distanceTo(LK.D0); LK.Lt = { L: LK.T0.L.distanceTo(LK.O0.L), R: LK.T0.R.distanceTo(LK.O0.R) };
}
function poseLinkage(δ) {
  if (!LK.Ld) return;
  const φ = δ, T = s => rotAbout(LK.T0[s], LK.CR, Y_, φ);
  for (const f of W.front) {
    const s = f.left ? 'L' : 'R', t = T(s), O = d => rotAbout(LK.O0[s], f.kp, Y_, d);
    const d = bisect(x => O(x).distanceTo(t) - LK.Lt[s], φ - 0.6, φ + 0.6) ?? φ;
    f.steerP.rotation.y = d; f.ack = d; segSet(LK.tie[s], t, O(d));
  }
  if (LK.bell) LK.bell.rotation.y = φ;
  const D = rotAbout(LK.D0, LK.CR, Y_, φ), PE = a => rotAbout(LK.PE0, LK.PP, LK.pAx, a);
  const ψ = bisect(a => PE(a).distanceTo(D) - LK.Ld, -0.9, 0.9) ?? 0;
  if (LK.pit) LK.pit.quaternion.setFromAxisAngle(LK.pAx, ψ);
  segSet(LK.drag, PE(ψ), D); LK.psi = ψ;
}
// 方向盤角（度）→ 搖臂角 ψ = −θ ÷ 18 → 直拉桿長度不變，反推中央轉向臂角（＝平均前輪角，rad）
let swMemo = [0, 0];
function swToSteer(sw) {
  if (!LK.Ld) return sw / 18 * D2R; if (swMemo[0] === sw) return swMemo[1];
  const E = rotAbout(LK.PE0, LK.PP, LK.pAx, -sw / 18 * D2R), φ = bisect(a => rotAbout(LK.D0, LK.CR, Y_, a).distanceTo(E) - LK.Ld, -0.8, 0.8) ?? sw / 18 * D2R;
  swMemo = [sw, φ]; return φ;
}
// ---------- 三點懸吊（液壓舉升）：搖臂軸 → 舉升臂 → 提升桿 → 下拉桿；限位鏈跟著下拉桿 ----------
const HK = { RS: V3(-13.7, -0.25, 0), A0: V3(-15.5, 0.45, 0), LP: V3(-13.95, -3.2, 0), B0: V3(-18.45, -2.5, 0), lift: 0.3, target: 0.3, a: 0 };
// 限位鏈前端：原本在 (-13.3, -2.4, ±3.7)，後輪距加寬後那裡變成最終減速殼內部（殼 |z| 3.52～4.08）。改掛在殼體內側面後下方的吊耳上
//（tractor-drive.js 的 case 吊耳）。鏈條網格長度固定（約 3.28），x 取讓吊耳到下拉桿掛點距離等於鏈長（推測位置）
HK.CA = V3(-13.1, -2.5, DT.CHAIN_Z);
// 教具照片補上的零件：後方擺動拖桿（橘色弧形、一排孔）、座椅右側液壓控制扇形板（控制桿跟著舉升目標擺動）
const QUAD = (() => {
  const OR = '#e85a1c', CX = -13.6, Y = -3.9, R0 = 2.62, R1 = 3.02, A = 0.95;
  const sh = new THREE.Shape(); sh.absarc(0, 0, R1, Math.PI - A, Math.PI + A, false); sh.absarc(0, 0, R0, Math.PI + A, Math.PI - A, true);
  for (let k = 0; k < 13; k++) { const a = Math.PI - A + 0.08 + (2 * A - 0.16) * k / 12, h = new THREE.Path(); h.absarc(Math.cos(a) * (R0 + R1) / 2, Math.sin(a) * (R0 + R1) / 2, 0.07, 0, Math.PI * 2, true); sh.holes.push(h); }
  const bar = M(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2).translate(CX, Y, 0), OR, 'hitch');
  P.add(bar);
  for (const s of [-1, 1]) {   // 斜撐：弧形兩端 → 後橋下方
    const a = Math.PI + s * A, e = new THREE.Vector3(CX + Math.cos(a) * (R0 + R1) / 2, Y + 0.06, -Math.sin(a) * (R0 + R1) / 2), st = new THREE.Vector3(-12.2, -3.47, s * -1.1);   // 前端 y：鎖在後橋殼底面（約 -3.41）下方；原本 -3.35 插進殼底（干涉檢查 11/26）
    const d = e.clone().sub(st), arm = M(new THREE.BoxGeometry(d.length(), 0.1, 0.34), OR, 'hitch');
    arm.position.copy(st).add(e).multiplyScalar(0.5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()); P.add(arm);
  }
  // 液壓控制扇形板（照片 7dbd5243、0ac49735）：舉升器右側一片橘色 D 形板（下緣平、上緣開弧形槽），中心轂在下緣中間；
  // 前上方另有一條橘色弧形護條；銀色扁鐵控制桿從中心轂穿過槽口往上；板前上角另一支短桿頂端是鍍鉻球頭（位置控制，推測）。尺寸由照片比例估計
  const q = new THREE.Group(); q.position.set(-12.55, -0.6, 1.315); P.add(q);   // z：貼在舉升器殼右側面（量得 z ≈ 1.29～1.31）；原本 1.52，整片板懸空約 0.2（干涉檢查 11/26）
  const plate = new THREE.Shape(); plate.moveTo(-0.85, -0.12); plate.absarc(0, -0.12, 0.85, Math.PI, 0, true); plate.lineTo(0.85, -0.2); plate.lineTo(-0.85, -0.2); plate.lineTo(-0.85, -0.12);
  const slot = new THREE.Path(); slot.absarc(0, 0, 0.72, 0.3, Math.PI - 0.3, false); slot.absarc(0, 0, 0.64, Math.PI - 0.3, 0.3, true); plate.holes.push(slot);
  q.add(M(new THREE.ExtrudeGeometry(plate, { depth: 0.05, bevelEnabled: false, curveSegments: 24 }), OR, 'hitch'));
  const guard = new THREE.Shape(); guard.absarc(0, 0, 1.05, -0.35, 1.25, false); guard.absarc(0, 0, 0.97, 1.25, -0.35, true);   // 前上方弧形護條
  q.add(M(new THREE.ExtrudeGeometry(guard, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, 0.12), OR, 'hitch'));
  for (const a of [-0.35, 1.25]) q.add(M(new THREE.BoxGeometry(0.08, 0.08, 0.14).translate(Math.cos(a) * 1.01, Math.sin(a) * 1.01, 0.08), OR, 'hitch'));   // 護條兩端的支腳
  q.add(M(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1), '#b9bdc0', 'hitch'));   // 中心轂（銀）
  q.add(M(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0, 0.2), '#d3d7db', 'hitch'));   // 螺帽
  const lever = new THREE.Group(); lever.position.z = 0.16; q.add(lever);
  lever.add(M(new THREE.BoxGeometry(0.12, 1.15, 0.03).translate(0, 0.55, 0), '#b9bdc0', 'hitch'));   // 扁鐵控制桿
  lever.add(M(new THREE.BoxGeometry(0.2, 0.06, 0.03).translate(0.06, 0.12, 0.03), '#b9bdc0', 'hitch'));
  const bl = new THREE.Group(); bl.position.set(0.62, 0.55, 0.22); bl.rotation.z = -0.2; q.add(bl);   // 鍍鉻球頭短桿
  bl.add(M(new THREE.BoxGeometry(0.07, 0.75, 0.05).translate(0, 0.37, 0), '#b9bdc0', 'hitch'));
  bl.add(M(new THREE.SphereGeometry(0.13, 18, 12).translate(0, 0.8, 0), '#e3e6ea', 'hitch'));
  return { lever, knob: bl, q };
})();
// ---------- 教具照片補上的零件（2）：引擎左側（照片 d6454ae6）與座椅（照片 7dbd5243、33fb29ae、463cf148） ----------
// 剖開的殼：外面原色、內壁（背面）另一色；切口另加紅色窄條，和教具一樣
const shellMat = (outer, inner) => { const m = toon(outer, { side: THREE.DoubleSide }); const v = inner.map(x => x.toFixed(2)).join(', ');
  m.customProgramCacheKey = () => 'shell' + v; m.onBeforeCompile = sh => { sh.uniforms.uOn = WU.uOn;   // 12/03 Q1b：內壁色只在剖切時
    sh.fragmentShader = 'uniform float uOn;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n if (uOn > 0.5 && !gl_FrontFacing) gl_FragColor.rgb = vec3(${v});`); }; return m; };
// 引擎左側零件（進氣歧管、排氣歧管、雙聯柴油濾清器、發電機端蓋）的幾何在 tractor-model.js 的 buildLeftSide()，首頁封面共用
const LEFT = buildLeftSide((geo, look, sys) => { const m = M(geo, look.inner ? shellMat(look.color, look.inner) : look.color, sys); P.add(m); return m; });
// 左側開窗（窗 2）裡的推桿室內壁：黃色隔板在推桿、凸輪後面、缸套前面（照片 d6454ae6）；只在鏡頭位於左側且開窗時顯示
{ const mat = toon('#dbb71f', { side: THREE.DoubleSide }); mat.customProgramCacheKey = () => 'tappetWall';
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uVeh: WU.uVeh, uOn: WU.uOn });
    sh.fragmentShader = 'uniform mat4 uVeh; uniform float uOn;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uOn < 0.5 || (uVeh * vec4(cameraPosition, 1.0)).z > 0.0) discard;'); };
  const a = WU.uMin.value[2], b = WU.uMax.value[2];
  P.add(M(new THREE.PlaneGeometry(b.x - a.x + 0.1, b.y - a.y + 0.1).rotateY(Math.PI).translate((a.x + b.x) / 2, (a.y + b.y) / 2, -0.4), mat, 'engine', { outline: false })); }
const SEAT = (() => {
  // 橘色鐵座椅（盆形，後緣翹起）裝在扁平懸臂後端；懸臂前端鉸在變速箱頂的支架上，懸臂下方是水平的黑色多層橡膠伸縮彈簧（4 節）
  const OR = '#e85a1c', g = new THREE.Group(); P.add(g);
  const S = { x: -13.55, y: 1.15 };                                                               // 座椅盆底中心（估計值）
  // 12/03 幫手 R2（教具影片 walk2_t49–51）：座盆是沖壓鐵盆，上面 5 個大圓孔、中間一片鉚接的補強板。
  // 盆面改高解析度，丟掉落在孔內（依變形前的頂視座標 x、z 判斷）的三角形；補強板是盆面中間一塊往上墊 0.025 的同形曲面＋4 顆鉚釘
  const pan0 = new THREE.SphereGeometry(1, 128, 48, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47).toNonIndexed();   // 下半球的一段：盆形
  const warp = v => { const back = Math.max(0, -v.x); return v.set(v.x * 1.3, v.y * 0.7 + 1.15 * back ** 1.8 * (1 - 0.35 * Math.abs(v.z)), v.z * (1.4 - 0.3 * Math.max(0, v.x))); };
  const HOLES = [[-0.5, 0, 0.13], [-0.12, -0.5, 0.12], [-0.12, 0.5, 0.12], [0.38, -0.36, 0.11], [0.38, 0.36, 0.11]];   // 變形前頂視（x, z, 半徑）；目測
  const PLATE = { x0: -0.28, x1: 0.22, z: 0.26 };                                                                    // 補強板範圍（變形前）
  const pa0 = pan0.attributes.position, keep = [], plate = [], u = [0, 1, 2].map(() => new THREE.Vector3()), c0 = new THREE.Vector3();
  for (let i = 0; i < pa0.count; i += 3) {
    for (let k = 0; k < 3; k++) u[k].fromBufferAttribute(pa0, i + k); c0.copy(u[0]).add(u[1]).add(u[2]).multiplyScalar(1 / 3);
    if (HOLES.some(([hx, hz, r]) => Math.hypot(c0.x - hx, c0.z - hz) < r)) continue;
    const onPlate = c0.x > PLATE.x0 && c0.x < PLATE.x1 && Math.abs(c0.z) < PLATE.z;
    const onS = q => q.setY(-Math.sqrt(Math.max(0, 1 - q.x * q.x - q.z * q.z)));   // 頂視座標改了以後，y 回到單位球面（下半球）
    for (let k = 0; k < 3; k++) {
      const q = u[k].clone();
      for (const [hx, hz, r] of HOLES) { const d = Math.hypot(q.x - hx, q.z - hz); if (d < r && d > 1e-6) { q.x = hx + (q.x - hx) * r / d; q.z = hz + (q.z - hz) * r / d; onS(q); } }   // 孔緣：孔內的頂點推到圓周上（孔邊圓滑）
      const w = warp(q.clone()); keep.push(w.x, w.y, w.z);
      if (onPlate) { const s = q.clone(); s.x = Math.min(PLATE.x1, Math.max(PLATE.x0, s.x)); s.z = Math.min(PLATE.z, Math.max(-PLATE.z, s.z)); onS(s); const ws = warp(s); plate.push(ws.x, ws.y + 0.025, ws.z); }
    }
  }
  const pan = new THREE.BufferGeometry(); pan.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); pan.computeVertexNormals(); pan.translate(S.x, S.y + 0.7, 0);
  g.add(M(pan, toon(OR, { side: THREE.DoubleSide }), 'body'));
  // 12/03 幫手 S1（影片 walk2_t49–51）：沖壓孔的孔緣往下翻成一圈圓邊（看得到厚度），每個孔沿孔緣補一圈細管
  const rim = M(mergeGeometries(HOLES.map(([hx, hz, r]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, q = new THREE.Vector3(hx + r * Math.cos(a), 0, hz + r * Math.sin(a));
    q.y = -Math.sqrt(Math.max(0, 1 - q.x * q.x - q.z * q.z)); return warp(q).add(new THREE.Vector3(S.x, S.y + 0.7 - 0.012, 0)); }), true), 56, 0.016, 6, true))), '#d9531a', 'body'); rim.userData.seatRim = true; g.add(rim);
  const pl = new THREE.BufferGeometry(); pl.setAttribute('position', new THREE.Float32BufferAttribute(plate, 3)); pl.computeVertexNormals(); pl.translate(S.x, S.y + 0.7, 0);
  g.add(M(pl, toon('#d9531a', { side: THREE.DoubleSide }), 'body'));   // 補強板略深一點的橘（同色時只看得到描邊）
  pl.computeBoundingBox(); const pb = pl.boundingBox;
  g.add(M(mergeGeometries([[0.25, 0.25], [0.25, 0.75], [0.75, 0.25], [0.75, 0.75]].map(([a, b]) => new THREE.SphereGeometry(0.035, 8, 6).translate(pb.min.x + (pb.max.x - pb.min.x) * a, pb.min.y + 0.03, pb.min.z + (pb.max.z - pb.min.z) * b))), '#c9cdd2', 'body'));   // 鉚釘
  const P0 = V3(-10.05, 0.05, 0), P1 = V3(S.x + 0.2, S.y - 0.1, 0), d = P1.clone().sub(P0);          // 懸臂：前端鉸點 → 座椅下
  const arm = M(new THREE.BoxGeometry(d.length() + 0.3, 0.09, 0.42), OR, 'body');
  arm.position.copy(P0).add(P1).multiplyScalar(0.5); arm.quaternion.setFromUnitVectors(V3(1, 0, 0), d.normalize()); g.add(arm);
  g.add(M(new THREE.BoxGeometry(0.6, 0.06, 0.55).translate(S.x + 0.2, S.y - 0.04, 0), OR, 'body'));                // 座椅底座板
  { // 鉸鏈支架：兩片梯形板從懸臂鉸點一路往下，焊在底板上，底板用四顆螺栓鎖在變速箱蓋（蓋面 y −1.56，12/31 射線量得）
    const top = 0.075, bot = -1.5, sh = new THREE.Shape(); sh.moveTo(-10.21, top); sh.lineTo(-9.79, top); sh.lineTo(-9.79, -0.6); sh.lineTo(-9.6, bot); sh.lineTo(-10.4, bot); sh.lineTo(-10.21, -0.6); sh.closePath();
    for (const s of [-1, 1]) g.add(M(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).translate(0, 0, s * 0.25 - 0.025), OR, 'body'));
    g.add(M(new THREE.BoxGeometry(1.0, 0.09, 0.86).translate(-10.0, bot - 0.03, 0), OR, 'body'));
    g.add(M(mergeGeometries([[-0.42, 0.35], [-0.42, -0.35], [0.42, 0.35], [0.42, -0.35]].map(([x, z]) => new THREE.CylinderGeometry(0.055, 0.055, 0.06, 6).translate(-10.0 + x, bot + 0.045, z))), '#b9bdc0', 'body')); }
  g.add(M(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 12).rotateX(Math.PI / 2).translate(-10.05, 0.02, 0), '#b9bdc0', 'body'));
  // 橡膠彈簧：軸向沿 x，前端頂在支架、後端橘色圓盤
  const B = { x0: -10.25, x1: -11.05, y: -0.3, z: 0.05 }, n = 4, pts = [];
  for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8); pts.push(new THREE.Vector2(0.24 + 0.1 * Math.abs(Math.sin(t * n * Math.PI)) ** 0.6, t * (B.x0 - B.x1))); }
  g.add(M(new THREE.LatheGeometry(pts, 24).rotateZ(Math.PI / 2).translate(B.x0, B.y, B.z), '#26282b', 'body'));
  g.add(M(cylX(0.37, 0.05, 24).translate(B.x1 - 0.03, B.y, B.z), OR, 'body'));
  g.add(M(cylX(0.08, 0.1, 12).translate(B.x1 - 0.1, B.y, B.z), '#b9bdc0', 'body'));
  return g;
})();
// ---------- 教具照片補上的零件（3）：變速箱右側手煞車桿（照片 33fb29ae、463cf148）、排檔塔（照片 ef27255e） ----------
const REAR = (() => {
  const SIL = '#b9bdc0', GRN = '#86b99a';
  // 手煞車桿：樞軸在變速箱右側（x -10.55，支架鎖在箱側），銀色長管往前上方，末端較粗的握把＋按鈕；樞軸處固定一片棘輪扇形板。
  // rotation.z = 0 是拉起（停車），-0.45 是放下。位置與長度由照片比例估計
  const HB = V3(-10.55, -1.55, 1.5);
  const S = 'pedal';   // 和踏板同一組：第 3.1–3.4 節淡出、第 5.2 節顯示
  P.add(M(new THREE.BoxGeometry(0.3, 0.3, 0.8).translate(HB.x, HB.y, 1.08), GRN, S), M(new THREE.BoxGeometry(0.52, 0.34, 0.06).translate(HB.x, HB.y, 0.72), GRN, S));   // 12/31：伸到箱壁（z 0.70），以前停在 z 1.12 懸空
                      // 支架（綠）
  const rs = new THREE.Shape(); rs.moveTo(0, 0); rs.absarc(0, 0, 0.42, Math.PI * 0.55, Math.PI * 1.15, false); rs.lineTo(0, 0);
  for (let k = 0; k <= 10; k++) { const a = Math.PI * (0.55 + 0.6 * k / 10); rs.holes.push(new THREE.Path().absarc(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.025, 0, Math.PI * 2, true)); }   // 棘齒（用小孔示意）
  P.add(M(new THREE.ExtrudeGeometry(rs, { depth: 0.04, bevelEnabled: false, curveSegments: 16 }).translate(HB.x, HB.y, HB.z - 0.08), '#9aa1a8', S));
  const hb = new THREE.Group(); hb.position.copy(HB); P.add(hb);
  const dir = V3(Math.cos(0.95), Math.sin(0.95), 0), L = 2.2;
  const tube = M(new THREE.CylinderGeometry(0.05, 0.05, L, 12).translate(0, L / 2, 0), SIL, S); tube.quaternion.setFromUnitVectors(Y_, dir); hb.add(tube);
  const grip = M(new THREE.CylinderGeometry(0.085, 0.085, 0.65, 14).translate(0, L - 0.3, 0), '#a7a49a', S); grip.quaternion.copy(tube.quaternion); hb.add(grip);   // 握把（略帶鏽色）
  const btn = M(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 10).translate(0, L + 0.06, 0), SIL, S); btn.quaternion.copy(tube.quaternion); hb.add(btn);
  hb.add(M(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16).rotateX(Math.PI / 2), SIL, S));                 // 樞軸
  const pawl = M(new THREE.CylinderGeometry(0.018, 0.018, 1.7, 6).translate(0, 0.95, 0), SIL, S); pawl.quaternion.setFromUnitVectors(Y_, dir); pawl.position.z = -0.07; hb.add(pawl);   // 棘爪拉桿
  // 排檔塔：排檔桿下方的綠色錐形座＋銀色彈簧（setupWheels 找到排檔桿後呼叫；彈簧掛在排檔桿樞軸上，跟著桿擺動）
  function tower(ms, minY, pv) {
    const inv = veh.matrixWorld.clone().invert(), v = new THREE.Vector3(), c = new THREE.Vector3(); let n = 0;
    for (const m of ms) { const pa = m.geometry.attributes.position, mw = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(mw); if (v.y < minY + 0.08) { c.add(v); n++; } } }
    if (!n) return; c.divideScalar(n);
    const top = minY + 0.3, bot = -1.32;
    P.add(M(new THREE.CylinderGeometry(0.2, 0.36, top - bot, 24).translate(c.x, (top + bot) / 2, c.z), GRN, 'drive'));
    P.add(M(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 24).translate(c.x, bot + 0.03, c.z), GRN, 'drive'));     // 底座凸緣
    P.add(M(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 20).translate(c.x, top + 0.04, c.z), SIL, 'drive'));      // 銀色防塵蓋
    const o = pv ? pv.position : V3(0, 0, 0), par = pv || P;
    for (let k = 0; k < 5; k++) par.add(M(new THREE.TorusGeometry(0.075, 0.018, 6, 16).rotateX(Math.PI / 2).translate(c.x - o.x, top + 0.12 + k * 0.055 - o.y, c.z - o.z), SIL, 'drive'));   // 彈簧
  }
  return { hb, tower };
})();
const Z_ = V3(0, 0, 1);
// 把一組模型網格從線段 a0→b0 剛體搬到 a1→b1（車身座標；只動物件矩陣，不改量化過的幾何）
function reseat(ms, a0, b0, a1, b1) {
  const q = new THREE.Quaternion().setFromUnitVectors(b0.clone().sub(a0).normalize(), b1.clone().sub(a1).normalize());
  const Tv = new THREE.Matrix4().makeTranslation(a1.x, a1.y, a1.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-a0.x, -a0.y, -a0.z));
  veh.updateMatrixWorld(true); const Tw = veh.matrixWorld.clone().multiply(Tv).multiply(veh.matrixWorld.clone().invert());
  for (const m of ms) { const pw = m.parent.matrixWorld; m.applyMatrix4(pw.clone().invert().multiply(Tw).multiply(pw)); m.updateMatrixWorld(true); }
}
function setupHitch(g) {
  const pr = model.parts; if (!pr.liftarm) return;
  HK.arm = pivotOf(g, pr.liftarm, HK.RS);
  HK.low = {}, HK.rod = {}, HK.chain = {};
  for (const [s, z] of [['L', -1.7], ['R', 1.7]]) {
    HK.low[s] = pr['lower_' + s] ? pivotOf(g, pr['lower_' + s], V3(HK.LP.x, HK.LP.y, z)) : null;
    HK.rod[s] = segF(g, pr['liftrod_' + s], V3(HK.A0.x, HK.A0.y, z), V3(HK.B0.x, HK.B0.y, z));
    const cA = V3(HK.CA.x, HK.CA.y, Math.sign(z) * HK.CA.z), cB = V3(-15.8, -2.95, Math.sign(z) * 1.65);
    if (pr['chain_' + s]) reseat(pr['chain_' + s], V3(-13.3, -2.4, Math.sign(z) * 3.7), cB, cA, cB);   // 原模型鏈條（舊掛點）搬到新吊耳
    HK.chain[s] = segF(g, pr['chain_' + s], cA, cB);
  }
  HK.L = HK.A0.distanceTo(HK.B0);
}
const liftAngle = u => 0.12 - 0.62 * u;      // 舉升臂角度（rad）：0 = 最低、1 = 最高
function poseHitch() {
  if (!HK.arm) return;
  const a = liftAngle(HK.lift), A = rotAbout(HK.A0, HK.RS, Z_, a);
  const B = b => rotAbout(HK.B0, HK.LP, Z_, b), b = bisect(x => B(x).distanceTo(A) - HK.L, -0.7, 0.9) ?? 0;
  HK.arm.rotation.z = a; HK.a = a; HK.b = b;
  for (const s of ['L', 'R']) { const z = s === 'L' ? -1.7 : 1.7;
    if (HK.low[s]) HK.low[s].rotation.z = b;
    segSet(HK.rod[s], V3(A.x, A.y, z), V3(B(b).x, B(b).y, z));
    const C = rotAbout(V3(-15.8, -2.95, Math.sign(z) * 1.65), V3(HK.LP.x, HK.LP.y, 0), Z_, b);
    segSet(HK.chain[s], V3(HK.CA.x, HK.CA.y, Math.sign(z) * HK.CA.z), C); }
  HK.end = B(b);
}

// ---------- 液壓舉升（4）：齒輪泵 → 控制閥 → 單動油缸 → 搖臂軸 ----------
// 泵排量 cm³/rev、缸徑 m、釋壓閥 bar、農具質量 kg（皆估計值）。12/10 改為 311R：排量由 312R 泵流量 16.5 L/min（Koneviesti）÷ 2,200 rpm ÷ ηv 反推。
// 舉升時間與能力用「實車尺度」計算（3D 的曲柄、舉升臂行程較短，只是示意）：
//   油缸 60 mm × 行程 135 mm（估計值）→ 容積約 0.38 L；泵容積效率 ηv 0.9、機械效率 ηm 0.9（估計值）
//   下拉桿末端實車行程約 0.65 m（估計值）→ 能力 = p A s ηm ÷ (g h) ≈ 810 kg，接近 312R 的 800 kg（Koneviesti）
//   全行程舉升時間 = 容積 ÷ (泵流量 × ηv) ≈ 1.4 s @ 2,200 rpm（估計值），怠速時約 4 s
//   3D 油缸仍照原本 90 mm 的比例畫（CYL_R），計算用 HY.bore
const HY = { disp: 8.3, bore: 0.06, stroke: 0.135, etaV: 0.9, etaM: 0.9, hEnd: 0.65, tDown: 2.2, pMax: 150, load: 300, rCrank: 0.7, rodL: 1.0 };
HY.A = Math.PI / 4 * HY.bore ** 2;
const ROD_L = 0.9675;   // 推桿兩球心距離（3D，場景單位；misc-cad.js lift_push_rod.length）
const hyd = new THREE.Group(); P.add(hyd);
const crankG = new THREE.Group(); crankG.position.copy(HK.RS); hyd.add(crankG);
crankG.add(M(new THREE.BoxGeometry(0.1, HY.rCrank, 0.14).translate(0, -HY.rCrank / 2, 0), STEEL, 'hitch'));
crankG.add(M(cylX(0.09, 1.0).rotateY(Math.PI / 2), STEEL, 'hitch'));                                             // 搖臂軸
// 3D 油缸照 HY 的實車尺寸畫：缸徑 90 mm（活塞半徑 U(0.045)）、缸壁 10 mm、活塞厚 30 mm、活塞桿 Ø36 mm（估計值），都在舉升器殼內
// （殼 x −14.5～−11.49、y −1.52～0.67）。行程受曲柄 0.7 單位限制只有約 65 mm（示意，實車 135 mm 用在計算），所以 3D 標籤註明「行程示意」。
// 缸筒後端留到活塞最高舉升位置（約 x −13.04）之後，活塞全程都在缸筒裡。
const CYL_R = U(0.045), CYL_RO = U(0.055), PIST_W = U(0.03);
const CYL0 = HK.RS.x + HY.rodL + 0.05, cylLen = 1.15, cylRear = HK.RS.x + HY.rodL - HY.rCrank * Math.sin(0.5) - PIST_W / 2 - 0.08, cylFront = CYL0 + cylLen - 0.1;
const cylOld = [];   // 程序缸筒：CAD 換上後拿掉（useMisc）
// 12/22 trd：缸筒右上 1/4 剖開（同教具剖面：內壁、切口紅），看得到活塞、密封環與油；端蓋、導套、密封環在 tr-trd.js
{ const cx = (cylRear + cylFront) / 2, cy = HK.RS.y - HY.rCrank, len = cylFront - cylRear, cut = r => new THREE.CylinderGeometry(r, r, len, 28, 1, true, Math.PI / 2, Math.PI * 1.5).rotateZ(Math.PI / 2).translate(cx, cy, 0);
  const add = m => { hyd.add(m); cylOld.push(m); };
  add(M(cut(CYL_RO), toon('#8d96a3', { side: THREE.DoubleSide }), 'hitch'));   // 油缸筒（外徑 110 mm）
  add(M(cut(CYL_R + 0.004), toon('#d9c27a', { side: THREE.BackSide }), 'hitch', { outline: false }));   // 內壁（黃，同舉升器殼內側）
  add(M(mergeGeometries([new THREE.BoxGeometry(len, 0.02, CYL_RO - CYL_R).translate(cx, cy, (CYL_RO + CYL_R) / 2), new THREE.BoxGeometry(len, CYL_RO - CYL_R, 0.02).translate(cx, cy + (CYL_RO + CYL_R) / 2, 0)]), '#c0392b', 'hitch', { outline: false })); }   // 切口紅
const pist = M(cylX(CYL_R - 0.01, PIST_W, 24), '#c3c9d1', 'hitch'); hyd.add(pist);
const prod = M(cylX(U(0.018), 1).translate(0.5, 0, 0), STEEL, 'hitch'); hyd.add(prod);   // 原點在曲柄銷、往 +x 伸到活塞
const oil = new THREE.Mesh(cylX(CYL_R - 0.02, 1, 24).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#f0a020', transparent: true, opacity: 0.75 })); hyd.add(oil); reg('hitch', oil, oil.material, null);
// 齒輪泵：用原模型引擎右前方的灰色圓筒（engine_acc 拆出的 hydpump 群組，x −2.14～−1.61、y −2.28～−1.70、z 0.86～1.51）：
// 後端貼在正時齒輪室前面，由正時齒輪帶動，前端是 4 螺栓端蓋；原模型的兩支橘色油管就是從變速箱下方沿油底殼右側往前接到它（頂上凸緣＋底部），
// 和教具照片 1854c74f（兩支銀色長管從後下方沿油底殼右側斜上到前方）、e99cdcf6（煞車踏板前方往下）一致。泵在正時齒輪室前方為推測（原模型＋照片走向；
// Fiat 640 原廠手冊未查到）。12/02 使用者回報：舊版泵是變速箱下方的一個方塊（x −6.9），油管往前只接到方塊；實車只有兩支管（壓力管、回油管），舊版畫了三支。
// 油路：泵 → 壓力管 → 舉升器控制閥 → 油缸；控制閥洩油與下降回油流進舉升器／後橋殼（和變速箱共用的油），再經回油管（泵的吸油管）回到泵入口。
// 油管（照片 33fb29ae、ef27255e、e99cdcf6、1854c74f）：
//   舉升器前端 → 從手煞車支架（y -1.7～-1.4）下方穿過 → 貼變速箱右壁（z 0.92～1.06）往前，在腳踏板（y -2.41）上方約 0.5 → 越過踏墊頂（y -1.89）
//   → 在煞車踏板前方（踏墊 x ≤ -7.68）往外繞過變速箱下緣凸出（約到 z 1.40）往下 → 離合器殼下緣外側往前，沿油底殼右壁外側斜上（避開油底殼凸緣 z ≤ 1.19）→ 泵
// 兩支管共用中心線，沿平行移動框架（computeFrenetFrames）的法向量各偏 ±0.055，轉彎處才不會互相穿過；兩端各自接到自己的接頭（走線細節為推測）
const PIPE_C = new THREE.CatmullRomCurve3([V3(-2.4, -2.66, 1.38), V3(-2.95, -2.82, 1.33), V3(-3.7, -3.0, 1.31), V3(-4.6, -3.24, 1.28), V3(-5.5, -3.45, 1.27),
  V3(-6.3, -3.56, 1.29), V3(-6.95, -3.68, 1.42), V3(-7.35, -3.5, 1.57), V3(-7.52, -3.1, 1.58), V3(-7.56, -2.75, 1.3),
  V3(-7.6, -2.2, 1.24), V3(-7.62, -1.95, 1.24), V3(-7.9, -1.72, 1.24), V3(-8.7, -1.72, 1.24), V3(-9.9, -1.9, 1.24), V3(-10.8, -1.9, 1.24), V3(-11.15, -1.55, 1.16)], false, 'centripetal');
const PIPE_N = 96, PIPE_F = PIPE_C.computeFrenetFrames(PIPE_N, false);
const PIPE_AT = x => Array.from({ length: PIPE_N + 1 }, (_, i) => i).reduce((b, i) => Math.abs(PIPE_C.getPointAt(i / PIPE_N).x - x) < Math.abs(PIPE_C.getPointAt(b / PIPE_N).x - x) ? i : b, 0);
const PIPE_S = Math.sign(PIPE_F.normals[PIPE_AT(-9)].z) || 1;   // 往後那段（約 x -9）法向量朝 +z 為正：兩支管左右並排
// 油底殼那段（照片 1854c74f）兩支管上下並排：偏移方向在 x -7.2～-6.2 之間繞管軸轉 90°（連續轉動，兩管距離不變、不會交叉），壓力管在下、回油管在上
const PIPE_B = Math.sign(PIPE_F.binormals[PIPE_AT(-4.5)].y) || 1;
const PIPE_OFF = (i, dz) => { const x = PIPE_C.getPointAt(i / PIPE_N).x, u = Math.min(1, Math.max(0, (x + 7.2) / 1.0)), a = PIPE_S * PIPE_B * Math.PI / 2 * u * u * (3 - 2 * u);
  return PIPE_F.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(PIPE_F.binormals[i], Math.sin(a)).multiplyScalar(dz * PIPE_S); };
const PIPE = (dz, head, end) => [...head, ...Array.from({ length: PIPE_N + 1 }, (_, i) => PIPE_C.getPointAt(i / PIPE_N).add(PIPE_OFF(i, dz))), end];
const pipeM = (pts, r) => { const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), m = M(new THREE.TubeGeometry(cv, 140, r, 10), '#c3c7cb', 'hitch'); m.userData.curve = cv; return m; };   // 用 M() 才有描邊
// 兩支管在整段都是壓力管在內側（−z）、回油管在外側，前後兩端才不會交叉：
// 壓力管（後端接油缸前端 z 0.2，最靠中間）：前端從泵底部的出油口往下接出（內側，貼著前軸支架上方）
// 12/03 R1（影片 walk2_t00、t25–27）：泵改成噴油泵正前方的銀色鑄鋁泵（tractor-model.js HYDP，正時齒輪室右側面），兩支管都從泵底部接出、往下，
// 再往後接回原本沿油底殼右側低處的路線（PIPE_C）。壓力管：前面的出油口；回油（吸油）管：後面的吸油口
const hose = pipeM(PIPE(-0.055, [V3(HYDP.out[0], HYDP.y0 - 0.05, HYDP.out[1]), V3(HYDP.out[0], HYDP.y0 - 0.3, HYDP.out[1]), V3(-1.95, -2.2, 1.8), V3(-2.08, -2.55, 1.55), V3(-2.25, -2.65, 1.4)],
  V3(VALVE.P[0] + 0.08, VALVE.P[1], VALVE.P[2])), 0.045);   // 12/22 trd：後端接控制閥的 P 口（原本直接接油缸前端）；閥 → 油缸是 tr-trd.js 的 A 口油管
// 回油管（泵的吸油管，後端接舉升器前端面）：前端沿泵外側（z 1.6）往上，從 +z 側水平接進泵頂的入油凸緣（原模型凸緣，外面 z 1.27）
// 入口、出口哪一個在上面查無（推測：凸緣較大的頂部接頭當吸油口，吸油側管路阻力要小）
// （泵體頂面在 z 1.3～1.45 一帶高到 y −1.75，管子一離開凸緣就往上抬，從泵頂上方 0.03 越過；凸緣本身就是接頭，這端不另加螺帽）
const ret = pipeM(PIPE(0.055, [V3(HYDP.inl[0], HYDP.y0 - 0.05, HYDP.inl[1]), V3(HYDP.inl[0], HYDP.y0 - 0.3, HYDP.inl[1] + 0.02), V3(-2.24, -2.15, 1.92), V3(-2.3, -2.48, 1.68), V3(-2.36, -2.6, 1.5)],
  V3(-11.6, -1.0, 1.0)), 0.042);
hyd.add(hose, ret);
// 管接頭螺帽（六角）：沿管端切線方向；壓力管兩端、回油管後端（前端接原模型的凸緣）
const fitting = (cv, t, r) => { const p = cv.getPointAt(t), d = cv.getTangentAt(t), n = M(new THREE.CylinderGeometry(r * 1.55, r * 1.55, 0.09, 6), '#d3d7db', 'hitch');
  n.position.copy(p).addScaledVector(d, t < 0.5 ? 0.07 : -0.07); n.quaternion.setFromUnitVectors(Y_, d); hyd.add(n); return n; };
const FIT = [fitting(hose.userData.curve, 0, 0.045), fitting(hose.userData.curve, 1, 0.045), fitting(ret.userData.curve, 1, 0.042), fitting(ret.userData.curve, 0, 0.042)];
// 4.1／4.2 油流方向：壓力管內的油珠從泵往後跑到舉升器，回油管內的油珠從舉升器往前跑回泵（速度和泵流量成正比；熄火時不動）
const FLOW = { ph: 0, beads: [] };
for (const [m, dir, col] of [[hose, 1, '#ff6a1a'], [ret, -1, '#3d9be0']]) for (let k = 0; k < 14; k++) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthTest: false }));
  b.renderOrder = 5; b.visible = false; b.raycast = () => {}; b.userData.mat0 = b.material; hyd.add(b); FLOW.beads.push({ b, cv: m.userData.curve, dir, k });   // 不 reg：顯示由 hydraulics() 控制，不受聚焦淡出影響
}
let TRD = null;   // 12/22 trd：4.1–4.3 細節與小步（tr-trd.js；在 STEPS 前建立，fmt、q、VEH 那時才有）
// 4.2 舉升能力小圖用：舉升位置 u 對應的活塞 x 與下拉桿末端 y（不動 3D，只算）
const liftGeo = u => { if (!HK.L) return null; const a = liftAngle(u), A = rotAbout(HK.A0, HK.RS, Z_, a), B = b => rotAbout(HK.B0, HK.LP, Z_, b), b = bisect(x => B(x).distanceTo(A) - HK.L, -0.7, 0.9) ?? 0;
  return { xp: rotAbout(V3(HK.RS.x, HK.RS.y - HY.rCrank, 0), HK.RS, Z_, a).x, y: B(b).y }; };
function hydraulicsPose() { hydraulics(0, true); }
function hydraulics(dt, poseOnly) {
  const run = ts.run && ts.crankT <= 0, Q = HY.disp * ts.rpm / 60 / 1e6 * HY.etaV;          // m³/s（實際送到油缸的流量）
  const V = HY.stroke * HY.A;                                                                 // 油缸全行程容積（實車尺度，估計值）
  const up = dv.liftUp || dv.keys.has('u'), dn = dv.liftDn || dv.keys.has('j');
  // 4 的農具質量、釋壓閥滑桿：質量只在本節說明欄打開時生效（駕駛模式的農具照預設 300 kg）；所需油壓超過釋壓閥 → 油從釋壓閥洩回，抬不動
  HY.load = !ts.drive && ts.open && ts.step === 10 ? LAB.toolM : 300; HY.pMax = LAB.pMax;
  const pNeed = HY.load * 9.81 * HY.hEnd / (V * HY.etaM) / 1e5;                               // 功 = 力 × 距離：整個行程的平均油壓
  HY.blocked = pNeed > HY.pMax;
  // 舉升速度有緩動：閥開啟後速度在約 0.25 s 內加到 Q/V（舉升，全行程約 2.6 s @ 2,400 rpm）或 1/tDown（下降：回油閥開、靠農具自重，
  // 下降節流閥限速，全行程約 2.2 s，估計值），接近上下限時減速（緩衝），全部用 dt 計算
  if (!poseOnly) {
    if (!LAB.own) HK.target = up ? 1 : dn ? 0 : HK.lift;   // 按鈕、鍵盤舉升：控制桿跟著扳到頭，放開就停在目前高度
    const near = LAB.own ? Math.max(0.2, Math.min(1, Math.abs(HK.target - HK.lift) / 0.25)) : 1;   // 位置控制：快到位時閥口變小，愈走愈慢
    const want = near * (up && run && !HY.blocked ? Q / V : dn ? -1 / HY.tDown : 0);
    HK.vl = (HK.vl || 0) + Math.max(-dt * 3, Math.min(dt * 3, want - (HK.vl || 0)));
    const room = HK.vl > 0 ? 1 - HK.lift : HK.lift, cush = Math.min(1, room / 0.08 + 0.2);
    HK.lift = Math.max(0, Math.min(1, HK.lift + HK.vl * cush * dt));
    if ((HK.lift <= 0 && HK.vl < 0) || (HK.lift >= 1 && HK.vl > 0)) HK.vl = 0;
  }
  poseHitch();
  const a = HK.a, E = rotAbout(V3(HK.RS.x, HK.RS.y - HY.rCrank, 0), HK.RS, Z_, a);
  // 12/22 CAD：活塞留在油缸軸線上走直線，推桿（兩端球頭）跟著曲柄銷上下擺 0.3°～5°；原本活塞跟著曲柄銷升降，舉到底會穿出缸壁
  const yc = HK.RS.y - HY.rCrank, th = Math.asin((yc - E.y) / ROD_L);
  crankG.rotation.z = a; prod.position.set(E.x, E.y, 0); prod.rotation.z = th; if (!HY.cadRod) prod.scale.x = ROD_L; pist.position.set(E.x + ROD_L * Math.cos(th) + 5 / 154, yc, 0);
  const front = cylFront - 0.02, pf = pist.position.x + PIST_W / 2; oil.position.set(pf, yc, 0); oil.scale.x = Math.max(0.01, front - pf);
  oil.material.color.set(up && run ? '#ff8c1a' : '#d08a20');
  // 油管內的油流（只在 4.1、4.2 說明欄打開時顯示）：泵在轉就一直送油（中立時經開中心閥流回殼內），所以兩支管都在流；舉升時壓力管的油珠變紅、變大
  const showF = !ts.drive && ts.open && (ts.step === 16 || ts.step === 10) && !(FLW && FLW.on);   // 流體外觀已有液壓油管的光點：不再疊 4.1／4.2 的油珠
  if (HX.ph) { FLOW.ph = (FLOW.ph + HX.ph) % 1; HX.ph = 0; }
  if (!poseOnly && run && !HX.gripP) FLOW.ph = (FLOW.ph + dt * 0.12 * ts.rpm / 2400) % 1;
  const hi = up && run && !HY.blocked;
  for (const f of FLOW.beads) {
    f.b.visible = showF; if (!showF) continue;
    const t = (f.k / 14 + FLOW.ph) % 1; f.b.position.copy(f.cv.getPointAt(f.dir > 0 ? t : 1 - t));
    if (f.dir > 0) { f.b.material.color.set(hi ? '#e8340c' : '#ff8a3d'); f.b.scale.setScalar(hi ? 1.15 : 0.9); }
  }
  // 讀值
  const W_ = HY.load * 9.81;
  const p = W_ * HY.hEnd / (V * HY.etaM) / 1e5, Fmax = HY.pMax * 1e5 * HY.A, cap = HY.pMax * 1e5 * V * HY.etaM / (9.81 * HY.hEnd);
  put('r-hq', fmt(Q * 6e4, 1)); put('r-hF', `${fmt(Fmax / 1000, 1)} kN`); put('r-hp', `${fmt(p, 0)} bar`);
  put('r-hcap', `${fmt(cap)} kg`); put('r-ht', !run ? '引擎熄火：無法舉升' : HY.blocked ? '超過釋壓閥：抬不動' : `${fmt(V / Q, 1)} s`, run && HY.blocked);
  put('r-hp', `${fmt(p, 0)} bar${p > HY.pMax ? `（上限 ${HY.pMax}）` : ''}`, p > HY.pMax);
  put('r-hok', !run ? '引擎熄火' : p > HY.pMax ? '抬不動' : up ? '舉升中' : '抬得動', HY.blocked);
  put('r-hpos', `${fmt((HK.end ? HK.end.y + 6.79 : 0) * UNIT * 100)} cm`);
  put('c-hy', `F = ${HY.pMax} bar × ${fmt(HY.A * 1e4, 1)} cm² = <b>${fmt(Fmax / 1000, 1)} kN</b>`);
  HY.endStop = up && run && HK.lift >= 0.985;   // 12/22 trd：舉升到頂還按著：油缸不能動，泵繼續送油 → 壓力升到釋壓閥
  if (TRD) TRD.update({ step: ts.step, open: ts.open, drive: ts.drive, run, up, dn, blocked: HY.blocked, endStop: HY.endStop, rpm: ts.rpm, dt: poseOnly ? 0 : dt,
    load: HY.load, pMax: HY.pMax, lift: HK.lift, target: HK.target, angle: HK.a, lever: QUAD.lever.rotation.z, toolM: LAB.toolM, dTool: LAB.dTool });
}

// 駕駛參數（估計值）：質量、輪胎、檔位總減速比（以額定轉速下的車速反推）
// Tmax = 引擎最大扭矩 108 N·m（312R，Koneviesti）。重量用 312R 2WD 的 1,420 kg（推測）；軸距由 3D 模型量得 1.95 m（312R 實車 1.78 m），抓地上限與犁的鏵數推算見 tractor-tools.js
const VEH = { m: 1420, crr: 0.04, mu: 0.7, rearShare: 0.65, Tmax: ENG.Tmax, eta: 0.85, L: 1.95, dMax: 38 * D2R, swRatio: 18, aBrake: 3.5, rRear: R_REAR };
const GEARS = [['R2', '高速倒檔'], ['R', '倒檔'], ['N', '空檔'], ['1', '1 檔'], ['2', '2 檔'], ['3', '3 檔'], ['4', '4 檔'], ['5', '5 檔'], ['6', '6 檔']];   // 12/22：6 前進 2 倒（教具 311R）
const ratioOf = g => DT.GEAR_I[g] * DT.BEVEL * DT.FINAL;                                  // 總減速比 = 變速箱 × 盤形齒輪 × 最終減速正齒輪（教學模型，估計值）
const vAt = (g, n) => ratioOf(g) ? n * TAU / 60 / ratioOf(g) * VEH.rRear * 3.6 : 0;         // km/h
const dv = { lock: false, liftUp: false, liftDn: false, auto: true, hand: ENG.idle, foot: 0, gasBtn: false, brkBtn: false, autoBrake: false, pto: false, gear: 'N', clutch: false, steer: 0, steerT: 0, bL: false, bR: false, v: 0, psi: 0, x: 0, z: 0, rot: 0, rotF: 0, F: 0, keys: new Set(), on: false };
// 油門／煞車踏板（像 GTA）：W 踩油門；S 行進中是煞車，停下後自動入倒檔並當油門；倒車中按 W 先煞車再入 1 檔
function pedals(dt) {
  const gas = dv.keys.has('w') || dv.keys.has('arrowup') || dv.gasBtn, back = dv.keys.has('s') || dv.keys.has('arrowdown') || dv.brkBtn, stop = Math.abs(dv.v) < 0.3;
  let foot = 0; dv.autoBrake = false;
  // 農具放下（有牽引阻力）時，自動排檔直接用作業檔起步（離合器半聯動），不在負載下換檔：
  // 換檔要踩離合器，犁的阻力 6.7 kN 會在 0.5 s 內讓車速掉約 1.8 m/s（6.7 kN ÷ 1850 kg × 0.5 s），升檔後轉速過低又會降回來
  const loaded = !!(dv.auto && TS.draft && TS.kind), gWork = loaded ? String(TL.TOOLS[TS.kind].gearMax || 1) : '1';
  const rev = /^R/.test(dv.gear);   // 12/22：倒檔有 R（低速）與 R2（高速）
  if (gas) { if (dv.gear === 'N' || (rev && stop) || (loaded && stop && dv.gear !== gWork && /^[1-6]$/.test(dv.gear))) shift(gWork, true); if (/^R/.test(dv.gear)) dv.autoBrake = true; else foot = 1; }
  if (back) { if (dv.v > 0.3 && !rev) dv.autoBrake = true; else { if (!rev && stop) shift('R', true); if (/^R/.test(dv.gear)) foot = 1; } }
  dv.foot += (foot - dv.foot) * Math.min(1, dt * 3);
  // 自動排檔（預設開）：踩油門時轉速到 2,150 rpm 升檔、掉到 1,000 rpm 降檔；手動按檔位會關掉
  dv.shiftWait = Math.max(0, (dv.shiftWait || 0) - dt);
  if (dv.auto && /^[1-6]$/.test(dv.gear) && clutchT <= 0 && !dv.shiftWait) {
    const g = +dv.gear;
    const gMax = TS.draft && TS.kind ? TL.TOOLS[TS.kind].gearMax || 6 : 6;   // 農具放下作業時限制最高檔（tractor-tools.js gearMax：犁 3 檔、旋耕機 1 檔、割草機 4 檔）
    if (g > gMax && dv.v > 0.3) { shift(String(g - 1), true); dv.shiftWait = 1; }
    else if (foot && ts.rpm > 2150 && g < gMax && !loaded) { shift(String(g + 1), true); dv.shiftWait = 1; }
    else if (ts.rpm < (loaded ? 650 : 1000) && g > 1 && dv.v > 0.3) { shift(String(g - 1), true); dv.shiftWait = 1; }   // 有負載時只在快熄火（< 650 rpm）才降檔
  }
  ts.target = dv.hand + dv.foot * (ENG.rated - dv.hand);                       // 手油門是底，腳油門往上加
}
function driveStep(dt) {
  pedals(dt);
  const i = ratioOf(dv.gear), engaged = i !== 0 && !dv.clutch && ts.run && ts.crankT <= 0, r = VEH.rRear, g0 = 9.81;
  // 方向：A/D 轉向，放開回正
  const want = (dv.keys.has('a') || dv.keys.has('arrowleft') ? 1 : 0) - (dv.keys.has('d') || dv.keys.has('arrowright') ? 1 : 0);
  if (want) dv.steerT = want; else if (!dv.dragging) dv.steerT = !ts.drive && ts.open && ts.step === 11 ? Math.max(-1, Math.min(1, swToSteer(LAB.sw) / VEH.dMax)) : 0;   // 5.1 的方向盤角度滑桿
  // 犁、旋耕機還在土裡：只能走緩弧（前輪約 4.6°，轉彎半徑約 24 m，示意）；硬轉時提示一次先舉升
  const soilTool = !!(ts.drive && TS.low && field && field.type === 'soil'), sMax = soilTool ? 0.12 : 1;
  if (!soilTool) TS.hinted = false; else if (!TS.hinted && Math.abs(dv.steerT) > 0.3 && Math.abs(dv.v) > 0.1 && (TS.push = (TS.push || 0) + dt) > 0.35) { TS.hinted = true; TS.hint = 3; }
  if (Math.abs(dv.steerT) <= 0.3) TS.push = 0; if (TS.hint > 0) TS.hint -= dt;
  dv.steer += Math.max(-dt * 1.6, Math.min(dt * 1.6, Math.max(-sMax, Math.min(sMax, dv.steerT)) - dv.steer));
  const brake = dv.keys.has(' ') || dv.autoBrake, bL = brake || dv.bL || dv.keys.has('q'), bR = brake || dv.bR || dv.keys.has('e');
  const Froll = VEH.crr * VEH.m * g0 * Math.sign(dv.v);
  let a = -Froll / VEH.m;
  if (engaged) {
    const vT = ts.target * TAU / 60 / i * r;                                     // 調速器想維持的車速
    const Fmax = Math.min(VEH.Tmax * Math.abs(i) * VEH.eta / r, VEH.mu * VEH.rearShare * VEH.m * g0);   // 引擎扭矩 vs. 後輪抓地力
    // 調速器會自動加油補負載：推力 = 負載（滾動阻力＋農具牽引阻力，前饋）＋ 追目標車速的修正，上限是引擎扭矩與抓地力
    const Fload = VEH.crr * VEH.m * g0 + (TS.working && i > 0 ? TS.draft : 0);
    const Fd = Math.max(-Fmax * 0.3, Math.min(Fmax, Fload + VEH.m * (vT - dv.v) / 0.4 * Math.sign(i))) * Math.sign(i);
    dv.F = Fd; a = (Fd - Froll) / VEH.m;
  } else dv.F = 0;
  const nb = (bL ? 1 : 0) + (bR ? 1 : 0);
  if (nb) a -= Math.sign(dv.v) * VEH.aBrake * nb / 2;
  if (TS.working && dv.v > 0) a -= TS.draft / VEH.m;                       // 農具阻力（牽引阻力，估計值）
  let v1 = dv.v + a * dt; if (!engaged && Math.sign(v1) !== Math.sign(dv.v) && dv.v !== 0) v1 = 0; if (Math.abs(v1) < 0.005 && !engaged) v1 = 0;
  if (nb === 2 && Math.abs(v1) < 0.05) v1 = 0;
  dv.v = v1;
  // 單邊煞車：被煞住的那側變慢，車子往那邊轉（曳引機田間迴轉用）
  // 差速鎖：左右輪被鎖成同速，單邊煞車不能迴轉、轉向時前輪會被推著走（轉彎變得很難）
  const yawB = nb === 1 && !dv.lock ? (bL ? 1 : -1) * Math.abs(dv.v) / (W.track * UNIT) * 0.6 * (soilTool ? 0.12 : 1) : 0;
  const δ = dv.steer * VEH.dMax, yaw = dv.v * Math.tan(δ) / VEH.L * (dv.lock ? 0.35 : 1) + yawB;
  const px = dv.x, pz = dv.z, pp = dv.psi;
  dv.psi += yaw * dt;
  const step = dv.v * dt / UNIT;
  dv.x += Math.cos(dv.psi) * step; dv.z -= Math.sin(dv.psi) * step;
  if (ts.drive && field && field.type && !/^(install|remove)$/.test(TS.phase)) { const rr = TS.tool && TS.tool.bb ? 4 - TS.tool.bb.min.x : 5, o = field.out(dv.x, dv.z, dv.psi, 17, rr);   // 圍籬：車頭或農具尾端碰到就停；可倒車、轉向離開
    if (o > 0 && o > field.out(px, pz, pp, 17, rr) + 1e-6) { dv.x = px; dv.z = pz; dv.psi = pp; if (Math.abs(dv.v) > 0.05) field.bump = 2.5; dv.v = 0; } }
  // 車身位置：以後軸中心為參考點
  veh.rotation.y = dv.psi; veh.position.set(dv.x - AX_R.x * Math.cos(dv.psi), 0, dv.z + AX_R.x * Math.sin(dv.psi));
  // 引擎轉速跟著車速（離合器接合時；起步時離合器打滑，維持怠速以上）
  if (engaged) ts.rpm = Math.max(Math.abs(dv.v) / r * Math.abs(i) * 60 / TAU, Math.min(ts.target, ENG.idle));
  // 車輪、轉向
  dv.rot -= dv.v * dt / (W.rR * UNIT); dv.rotF -= dv.v * dt / (W.rF * UNIT);
  W.rear.forEach((p, k) => p.rotation.z = da.bench ? (W.rearK[k] === 'wheel_RL' ? da.aWL : da.aWR) : dv.rot);   // 台架模擬：左右輪各自轉（差速、單邊煞車、差速鎖）
  const Lu = AX_R.x - AX_F.x;   // 負值（後軸在 -x）
  poseLinkage(δ);                                                              // 轉向搖臂 → 直拉桿 → 中央轉向臂 → 橫拉桿 → 轉向節：左右輪角度由連桿幾何解出（阿克曼）
  W.front.forEach(f => { f.spin.rotation.z = dv.rotF; });
  const θw = -(LK.psi || 0) * VEH.swRatio;   // 12/22 CAD：蝸桿單線、扇形齒 18 齒，方向盤轉角 = 搖臂角 × 18（跟前輪平均角走的話齒會穿插）
  if (W.sw) W.sw.quaternion.setFromAxisAngle(W.swAxis, θw);
  if (model.worm) model.worm.quaternion.setFromAxisAngle(WORM_AX, θw);   // 轉向機蝸桿跟著方向盤轉（12/04 G3）
  dv.yaw = yaw; dv.delta = δ;
  // 地面格線跟著車子平移（看起來無限大）
  grid.visible = !(ts.drive && field && field.type);
  grid.position.set(Math.round((veh.position.x - 8) / 2) * 2, -6.79, Math.round(veh.position.z / 2) * 2);
}
function resetDrive() { Object.assign(dv, { foot: 0, gear: 'N', clutch: false, steer: 0, steerT: 0, v: 0, psi: 0, x: 0, z: 0, F: 0 }); dv.keys.clear(); driveStep(0); veh.updateMatrixWorld(true); if (ts.drive) setChase(true); else goShot(); }

// ---------- 系統聚焦：其他系統變成淡灰透明 ----------
const FOCUS = { 10: ['hitch', 'drive'], 11: ['steer', 'wheel'], 12: ['drive', 'pedal'], 6: ['drive', 'engine'], 7: ['drive'], 8: ['drive'], 9: ['drive'], 0: null, 1: ['engine'], 2: ['valve', 'engine'], 3: ['fuel', 'engine'], 4: ['cooling', 'engine', 'engacc'], 5: ['electric', 'engine'],
  13: null, 14: null, 15: ['drive'], 16: ['hitch', 'drive'], 17: ['hitch'], 18: ['wheel', 'drive', 'steer'], 19: ['wheel', 'drive', 'steer'], 20: null };   // 1.1（分段鈕可只看一個系統）、1.2、3.6、4.1、4.3、6.1
// 小步要多看一點時：3.6 接農具加上農具與懸吊，4.3 前軸荷重看整台車
const focusOf = k => k === 15 && trc.sub(15) === 2 ? ['drive', 'hitch'] : k === 17 && TRD && TRD.at(17) === 2 ? null : k === 20 ? TCK.iso() : FOCUS[k];
function applyFocus() {
  const f = ts.drive ? null : ts.iso || (ts.open ? focusOf(ts.step) : null);
  if (PK) PK.unpaint();   // 零件點選的高亮：換材質前還原、換完再塗回（見函式最後）
  for (const [sys, list] of Object.entries(bySys)) {
    const on0 = !f || f.includes(sys);
    for (const it of list) {
      const on = on0 || !!(it.mesh.userData.showIn && it.mesh.userData.showIn());   // 個別零件在某一小步也要顯示（2.1 壓縮比：預燃室與噴油嘴）
      const cut = it.mesh.userData.cut || (it.mat && it.mat.clippingPlanes);
      it.tool ??= underTool(it.mesh);   // 農具（tractor-tools.js 建好後還會改材質）不換外觀
      it.mesh.material = on ? (it.tool ? it.mat : LOOK.lookMat(it.mat, sysCol(sys))) : (it.mat && it.mat.isMeshBasicMaterial ? it.mat : cut ? ghostCut : ghostMat);
      if (it.hull) it.hull.visible = on;
      if (it.mesh.isMesh && it.mat && it.mat.isMeshBasicMaterial) it.mesh.visible = on || !f;
    }
  }
  setCut();
  if (PK) PK.paint();
}
function underTool(o) { for (let p = o.parent; p; p = p.parent) if (p === toolRoot) return true; return false; }
LOOK.onLook(() => applyFocus());   // 切換外觀：聚焦淡出照常，未淡出的零件換成目前外觀的快取材質
function setCut() {
  // 沒有剖開時把內部零件藏起來（外殼會擋住，避免穿模閃爍）
  P.visible = !!model.root;   // 車殼載入前不顯示程序零件（引擎內部、傳動），避免一開始只看到漂浮的零件；載入後和車殼一起淡入
}

// ---------- 引擎運動學 ----------
const phaseOf = (i, th) => (((th - OFF[i]) % 720) + 720) % 720;      // 0 = 壓縮上死點（點火）
const STROKE = ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp';
const STROKE_TXT = { pow: '動力', ex: '排氣', in: '進氣', comp: '壓縮' };
const pinY = φ => R * Math.cos(φ) + Math.sqrt(L * L - (R * Math.sin(φ)) ** 2);     // 活塞銷到曲軸中心的距離
function win(ψ, a, b) { let x = ψ; if (x < a) x += 720; return x >= a && x <= b ? (x - a) / (b - a) : -1; }
function liftOf(ψ, k) {   // 0–1
  const w = k === 'in' ? win(ψ, 360 - VT.ivo, 540 + VT.ivc) : win(ψ, 180 - VT.evo, 360 + VT.evc);
  return w < 0 ? 0 : Math.sin(Math.PI * w) ** 2;
}
const SOOT = new THREE.Color('#2b2724');
function poseEngine(th) {
  crank.rotation.x = th * D2R; fly.rotation.x = th * D2R;
  CYL_X.forEach((x, i) => {
    const φ = th * D2R + PIN[i], ypin = CR.y + pinY(φ);
    pistons[i].position.y = ypin;
    const crown = ypin + PIN_UP, ψ = phaseOf(i, th), s = STROKE(ψ);
    gas[i].position.y = crown; gas[i].scale.y = Math.max(0.01, DECK - crown);
    const c = gas[i].material.color;
    if (s === 'pow' && HX.cut[i]) { c.copy(gasCol.comp); gas[i].material.opacity = 0.25; }   // 斷油的缸：不燒
    else if (s === 'pow') { const rich = ts.step === 3 ? Math.max(0, Math.min(1, (LAB.q - 38) / 20)) : 0; c.copy(gasCol.pow).lerp(gasCol.ex, Math.min(1, ψ / 150 + (1 - LAB.load / 100) * 0.6)); gas[i].material.opacity = (0.65 - 0.25 * ψ / 180) * (0.45 + 0.55 * LAB.load / 100); if (rich) { c.lerp(SOOT, rich * 0.85); gas[i].material.opacity += 0.25 * rich; } }   // 2.1 負載：噴油少，燃燒氣體顏色淡
    else { c.copy(gasCol[s]); gas[i].material.opacity = s === 'comp' ? 0.35 + 0.3 * (ψ - 540) / 180 : 0.4; }
    if (FLW && FLW.on && !FLW.shown('air') && !FLW.shown('exh')) gas[i].material.opacity = 0;   // 流體外觀：進氣、排氣都隱藏時，汽缸內的氣體色塊也不畫
    const inj = win(ψ, 720 - INJ.start, 720 - INJ.start + INJ.dur);
    spray[i].visible = ts.run && !HX.cut[i] && inj >= 0 && (!FOCUS[ts.step] || FOCUS[ts.step].includes('fuel')) && !(FLW && FLW.on);   // 流體外觀不畫 2.3 的橘色噴油錐（高壓油管在噴油時亮起已表示噴油）
    if (spray[i].visible) { const k = Math.sqrt(Math.max(0.05, LAB.q) / 41); spray[i].scale.set(k, (0.4 + inj) * k, k); }   // 2.3 噴油量：錐形大小約和 √q 成正比（示意）
  });
  cam.rotation.x = th / 2 * D2R;
  for (const v of valves) {
    // 凸輪頂起挺桿與推桿 pl → 搖臂繞搖臂軸轉 α（推桿端上、氣門端下）→ 氣門往下開 d = ARM_V·sin α（升程放大 VK 倍，看得清楚）
    const ψ = phaseOf(v.i, th), l = liftOf(ψ, v.k), pl = LIFT_P * l, α = Math.asin(Math.min(1, pl / ARM_P)), d = ARM_V * Math.sin(α);
    v.tap.position.y = TAP_Y + pl; v.push.position.y = TAP_Y + TAP_H + pl; v.rock.rotation.x = α; v.vg.position.y = DECK - 0.012 - d;   // 0.012：氣門頭底面比缸頭底面低一點，同一平面會閃
    v.spring.scale.y = Math.max(0.05, ROCK.y - 0.1 - (HEAD_TOP - 0.02) - d); v.spring.position.y = HEAD_TOP - 0.02;
    const D = v.k === 'in' ? durIn() : durEx();
    if (Math.round(D) !== v.D) { v.D = Math.round(D); v.lobe.geometry = lobeGeo(D); const h = v.lobe.children.find(c => c.isMesh); if (h) h.geometry = (lobeHull[v.D] ||= hullGeoOf(v.lobe.geometry)); }
    v.lobe.rotation.x = -(OFF[v.i] + (v.k === 'in' ? peakIn() : peakEx())) / 2 * D2R;   // 凸輪鼻在升程最大時正好朝上頂住挺桿（凸輪軸轉速 = 曲軸 ÷ 2）
  }
  { let d = th - (HX.th0 ?? th); if (d < -720) d += 1440; HX.th0 = th; HX.fanA = (HX.fanA || 0) + (Math.abs(d) < 360 ? d : 0) * LAB.fan * HX.beltA; }   // 皮帶掉了就停
  if (model.fan) model.fan.rotation.x = -HX.fanA * D2R;   // 2.4 皮帶速比滑桿
  // 起動馬達小齒輪：只在起動中（咬住齒圈）才轉，和齒圈外嚙合所以反向，視覺齒數比 60：10；每幀最多轉 0.45 rad（實速時不會快到閃爍）。
  // 引擎發動後小齒輪退出、馬達停（單向離合器），不再跟著轉
  sumpParts.lid.visible = !(ts.cut && !ts.drive);   // 油底殼開窗：和缸體開窗（WU.uOn）同步，剖切關閉或駕駛模式時蓋上
  flyCover.R.visible = !(ts.cut && !ts.drive);      // 飛輪殼下半的右半：剖切模式隱藏（看得到齒圈）
  { const cutOn = ts.cut && !ts.drive;   // 排氣管、消音器、進氣歧管、柴油濾杯等剖開的半管：剖切關閉或駕駛模式時補上另一半、藏起紅色切口
    if (cutOn !== halfCut.on || !(halfCut.list && halfCut.list.length)) { halfCut.on = cutOn; if (!(halfCut.list && halfCut.list.length)) { halfCut.list = []; scene.traverse(o => { if (o.userData && (o.userData.cutCloser || o.userData.cutOnly)) halfCut.list.push(o); }); }
      for (const o of halfCut.list) o.visible = o.userData.cutCloser ? !cutOn : cutOn; } }
  let dθ = th - (ts.pinTh ?? th); if (dθ < -720) dθ += 1440; ts.pinTh = th;
  if (ts.crankT > 0) pinion.rotation.x += Math.max(-0.45, Math.min(0.45, -dθ * 6 * D2R));
  pinion.position.x += ((ts.crankT > 0 ? 0 : PIN_OUT) - pinion.position.x) * 0.25;   // 推出咬合／退回前端蓋
  TRA_ST.tick(pinion.position.x, ts.crankT > 0, ts.run); TRA_CO.tick(-HX.fanA * D2R, CW.o);   // 12/22 tra：撥叉／柱塞／電樞、水泵葉輪（同風扇）、節溫器閥片
  { const k = ts.open && !ts.drive && ts.step === 16 && TRD ? TRD.at(16) : 0; QUAD.knob.visible = k < 2; QUAD.q.visible = k !== 3; for (const h of model.parts.hitch || []) h.visible = k !== 3; }   // 4.1 控制閥小步收起球頭短桿、釋壓閥小步收起整片扇形板與原模型同一處的橘色零件（hitch 群組）：正好擋在鏡頭前
  if (DE && DE.mix > 0) { DE.P.hold = HX.hand; DE.pose(th); }   // 12/11：第 2 章精細引擎（同一曲軸角；燃燒室氣體與噴油錐改跟它的活塞與預燃室）
}
// 連桿角度修正：連桿從曲柄銷指向活塞銷
function fixRods(th) {
  CYL_X.forEach((x, i) => {
    const φ = th * D2R + PIN[i], py = CR.y + Math.cos(φ) * R, pz = Math.sin(φ) * R, ypin = CR.y + pinY(φ);
    rods[i].position.set(x, py, pz); rods[i].rotation.set(Math.atan2(-pz, ypin - py), 0, 0);
  });
}

// ---------- 說明欄共用 ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l, how]) => `<div><span>${l}</span><b id="${id}"></b>${how ? `<small class="how">${how}</small>` : ''}</div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
const q = id => info.querySelector('#' + id) || document.getElementById(id);   // 12/10：顯示設定移到 3D 畫面上的浮動面板（不在 info 裡）
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }

// ---------- 數值 ----------
const Vd = ENG.cyl * Math.PI / 4 * ENG.bore ** 2 * ENG.stroke;                   // m³（3,456 cc）
const Trated = ENG.kW * 1000 / (ENG.rated * TAU / 60);                            // N·m：額定點（2,400 rpm）扭矩 = P ÷ ω ≈ 190 N·m
const bmep = 4 * Math.PI * Trated / Vd / 1e5;                                     // bar
const mf = ENG.kW * INJ.bsfc / 3600;                                              // g/s（額定）
const qInj = mf / (ENG.cyl * ENG.rated / 120) * 1000;                             // mg／次（額定，約 41 mg）
const eta = ENG.kW / (mf / 1000 * LHV * 1000);                                    // 有效熱效率
// 全負載扭矩曲線（估計值）：拋物線通過最大扭矩點（1,500 rpm，108 N·m）與額定點（2,200 rpm，P ÷ ω ≈ 97 N·m）
const Tfull = n => ENG.Tmax - (ENG.Tmax - Trated) * ((n - ENG.nTmax) / (ENG.rated - ENG.nTmax)) ** 2;

// ---------- 各節專屬控制（說明欄滑桿與分段鈕；狀態放 LAB，3D 與駕駛模型讀它） ----------
// 數值皆為教學模型的估計值，除非註明來源
const LAB = { load: 100, cr: ENG.cr, ivc: VT.ivc, evo: VT.evo, q: 21, inj: INJ.start, amb: 30, fan: FAN, vbat: 12.6, tc: 20,
  clF: 3500, clMu: 0.3, clPed: 0, gear: '2', bv: 8, bR: 10, pedF: 0, brk: 'both', toolM: 300, pMax: 150, sw: 0, muL: 0.15, dl: 'open',
  sysV: 'all', out: '', job: 'plow', jobV: 6, slope: 15, ballF: 0, pto: 'off', tool: 'none', ptoP: 12, lever: 30, dTool: 1.0, slip: 15, ballR: 0, soil: 'till' };   // 後一行：1.1、1.2、3.6、4.1、4.3、6.1
const BENCH = new Set([0, 7, 8, 9, 12, 18]);   // 這些節在說明欄打開時，後輪「懸空在台架上」照控制轉動（車子不會開走）
// 1.1「看一個系統」：分段鈕 → 只顯示這些系統（同右上目錄點章名）
// 1.1 三條動力出路（12/10 使用者：用模型與教具照片代替表格）：點按鈕 → 3D 只顯示相關系統、鏡頭轉到車尾該處、說明欄換成教具照片
const OUTS = {
  tow: { iso: ['drive', 'wheel', 'hitch'], shot: [[-31, 3.5, 11.5], [-14.6, -2.6, -0.6]] },
  pto: { iso: ['drive'], shot: [[-27.5, 0.2, 5.2], [-14.6, -2.1, -0.2]] },
  lift: { iso: ['hitch'], shot: [[-29.5, 5, -14.5], [-15.6, -1.5, -1.2]] } };
let outShown = '';
const SYSV = { all: null, engine: ['engine', 'engacc', 'valve', 'fuel', 'cooling', 'electric'], drive: ['drive'], hitch: ['hitch'], steer: ['steer', 'pedal', 'wheel'] };
const STAB = { h: 0.85, xB: 0.6 };   // 1.2：整車重心高度 m、前配重在前軸前方的距離 m（估計值）
const TOOLM = { plow: 450, tiller: 420, mower: 280 };   // 4.3：農具質量 kg（估計值）
const SOIL = { hard: { mu: 0.85, crr: 0.03, k: 18 }, till: { mu: 0.65, crr: 0.08, k: 12 }, mud: { mu: 0.4, crr: 0.15, k: 8 } };   // 6.1：最大附著係數、滾動阻力係數、曲線斜率（估計值，形狀參考 Brixius 牽引方程式）
// 1.2 的座標軸（ISO 8855：x 前、y 左、z 上；原點在後軸中心正下方的地面）：只在 1.2 說明欄打開時顯示（updLab 切換）
const AXG = new THREE.Group(); AXG.visible = false; veh.add(AXG);
for (const [d, c] of [[[1, 0, 0], '#e03131'], [[0, 0, -1], '#2f9e44'], [[0, 1, 0], '#1c7ed6']]) {   // 圓柱＋圓錐箭頭；不做深度測試，穿過車身也看得到
  const mat = new THREE.MeshBasicMaterial({ color: c, depthTest: false, toneMapped: false }), a = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.8, 10).translate(0, 2.4, 0), mat), hd = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1, 14).translate(0, 5.3, 0), mat);
  sh.renderOrder = hd.renderOrder = 10; a.add(sh, hd); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); a.position.set(DT.AX_X, -6.7, 0); AXG.add(a);
}
const AIR = { rho: 1.16, cp: 1006, flow: 1.3, eps: 0.6 };                         // 散熱器：空氣密度、比熱、額定風扇風量 m³/s（風扇 2,880 rpm 時）、散熱效能（估計值）
const ST = { R: 0.025, k: 0.05, Td: 70, i: RING / PINION, nMin: 110 };           // 起動：迴路總電阻 Ω、馬達常數 V·s/rad（= N·m/A）、20 °C 拖曳扭矩 N·m、減速比、最低著火轉速 rpm（估計值）
const BK = { ped: 0.48 / 0.05, cam: 1.3, eff: 0.8, r: 0.085, bf: 2.14 };   // r：12/22 trc 改成模型煞車鼓內半徑 0.55 單位 ≈ 0.085 m（原 0.11，和零件卡不一致）    // 煞車：踏板比、凸輪比（每片蹄）、連桿效率、鼓半徑 m、兩片蹄合計的制動因數（摩擦係數 0.35 時，算法見 brake-lab.js）；皆估計值
const Tdrag = c => ST.Td * (1 + 0.025 * Math.max(0, 20 - c));                    // 低溫機油變黏，拖曳扭矩變大（估計值）
function crankCalc() {   // 起動馬達穩態：V − I R = k ω、k I = T ÷ i  →  曲軸轉速
  const Tm = Tdrag(LAB.tc) / ST.i, I = Tm / ST.k, w = Math.max(0, (LAB.vbat - I * ST.R) / ST.k);
  return { I, n: w * 60 / TAU / ST.i, Tm, ok: w * 60 / TAU / ST.i >= ST.nMin };
}
function heatCalc(n) {   // 冷卻：燃料功率 × 28% → 散熱器；空氣側 Q = ε ρ V̇ c_p (T_水 − T_氣)
  const P = Tfull(n) * LAB.load / 100 * n * TAU / 60, Qc = P / Math.max(0.05, eta) * 0.28, Vair = AIR.flow * (n * LAB.fan) / (ENG.rated * FAN) * (1 - 0.93 * HX.clog) * (0.06 + 0.94 * HX.belt);
  return { P, Qc, Vair, Tw: LAB.amb + Qc / (AIR.eps * AIR.rho * Math.max(0.05, Vair) * AIR.cp) };
}
// 12/04 W1：暖機模擬（估計值）。引擎＋冷卻水當成一個熱容 C：C dT/dt = Q_冷卻水 − 節溫器開度 × ε ρ V̇ c_p (T − T_氣) − h (T − T_氣)。
// 節溫器 82 °C 開始開、92 °C 全開（蠟式，開度和水溫成正比）；關著時水只在引擎內循環，水箱裡的水（Tr）不熱。熄火：沒有熱源、風扇停，只靠自然散熱慢慢冷。
// 模擬時間比實際快 CWP.k 倍（實際怠速暖機約 8 分鐘 → 畫面上約半分鐘）；「快轉暖機」再快 CWP.fast 倍，節溫器打開就自動停。播放暫停時水溫也停（慢動作不影響：暖機以秒到分鐘計）
const CWP = { C: 120e3, h: 25, t0: 82, t1: 92, k: 20, fast: 10 };   // 熱容 J/K（約 14 L 冷卻水＋部分缸體鑄鐵）、自然散熱 W/K、節溫器開始／全開 °C、時間倍率（估計值）
const CW = { T: LAB.amb, Tr: LAB.amb, o: 0, fast: false, last: 0 };
const cwOpen = T => HX.stat ?? Math.max(0, Math.min(1, (T - CWP.t0) / (CWP.t1 - CWP.t0)));
function coolStep() {
  const now = performance.now(), dt = CW.last ? Math.min(0.5, (now - CW.last) / 1000) : 0; CW.last = now;   // 自己的時鐘：靜止時主迴圈每 250 ms 才跑一次
  if (!dt || ts.sf === 0) return;
  const run = ts.run && ts.crankT <= 0, h = run ? heatCalc(Math.max(ENG.idle, ts.rpm)) : null, K = h ? AIR.eps * AIR.rho * h.Vair * AIR.cp : 0, A = LAB.amb;
  for (let s = dt * CWP.k * (CW.fast ? CWP.fast : HX.fast); s > 0; s -= 2) {
    const d = Math.min(s, 2); CW.o = cwOpen(CW.T);
    CW.T += ((h ? h.Qc : 0) - CW.o * K * (CW.T - A) - CWP.h * (CW.T - A)) / CWP.C * d;
    CW.Tr += (CW.o * (CW.T - CW.Tr) / 15 + (A - CW.Tr) / (run ? 300 : 1500)) * d;   // 水箱裡的水：節溫器開了才換成引擎的熱水；關著時被風扇（或自然對流）慢慢吹涼
  }
  CW.o = cwOpen(CW.T);
  if (CW.fast && CW.T >= CWP.t0 + 1) { CW.fast = false; const b = q('cw-fast'); if (b) b.setAttribute('aria-pressed', 'false'); }
}
function coolTxt() {   // 2.4 與流體圖例共用的狀態字
  return CW.T > 100 ? '過熱：會沸騰' : CW.o <= 0 ? (ts.run ? '暖機中：節溫器關著，水只在引擎內循環' : '熄火：慢慢冷卻') : CW.o < 1 ? `節溫器開 ${fmt(CW.o * 100)}%` : '節溫器全開';
}
// 台架模擬：回傳左右後輪線速度（m/s）、檔位與煞車；不在台架節或駕駛模式時回傳 null
function bench() {
  if (ts.drive || !ts.open || !BENCH.has(ts.step) || !model.root) return null;
  const run = ts.run && ts.crankT <= 0;
  if (ts.step === 8) { const v = LAB.bv / 3.6, y = LAB.bR >= 40 ? 0 : v / LAB.bR, B = B_REAR;   // 半徑拉到最大（40 m）＝直行
    if (LAB.dMode === 'slip') return { vL: 2 * v, vR: 0, gear: '2', yaw: 0 };   // 3.3 小步 4：左輪懸空打滑（開放式差速器：左輪 2 倍殼速、右輪停）
    if (HX.stopW) return { vL: HX.stopW === 'L' ? 0 : 2 * v, vR: HX.stopW === 'R' ? 0 : 2 * v, gear: '2', yaw: 0 };   // 手握住一邊的半軸
    return { vL: v - y * B / 2, vR: v + y * B / 2, gear: '2', yaw: y }; }
  if (ts.step === 12 && SP) { const sb = SP.bench(run); if (sb) return sb; }   // 5.2 小步 1–3（離合器、煞車、手操縱）；小步 4 差速鎖用下面的情境
  if (ts.step === 12) { const v = run ? vAt('1', ts.rpm) / 3.6 : 0, s = dlCalc(); return { vL: v * s.kL, vR: v * s.kR, gear: '1', lock: LAB.dl === 'lock' }; }
  const v = run ? vAt(LAB.gear, ts.rpm) / 3.6 : 0, b = ts.step === 9 ? Math.min(1, LAB.pedF / 150) : 0;
  const k = ts.step === 9 ? Math.max(0, 1 - LAB.pedF / 150) : 1;   // 煞車踩下：台架上的車輪慢下來（簡化：踏板力 150 N 時完全煞住）
  return { vL: v * (ts.step === 9 && LAB.brk === 'R' ? 1 : k), vR: v * (ts.step === 9 && LAB.brk === 'L' ? 1 : k), gear: LAB.gear,
    bL: LAB.brk !== 'R' ? b : 0, bR: LAB.brk !== 'L' ? b : 0 };
}
// 差速鎖情境：左輪附著係數 μ_L（泥濘）、右輪 0.7；開放式差速器兩側扭矩相同 → 總牽引力被低附著那側限制
function dlCalc() {
  const N = VEH.rearShare * VEH.m * 9.81 / 2, muR = VEH.mu, muL = LAB.muL, lock = LAB.dl === 'lock';
  const Fopen = 2 * muL * N, Flock = (muL + muR) * N, need = 0.15 * VEH.m * 9.81;   // 從泥坑開出來需要的力：泥地滾動阻力係數 0.15（估計值）
  const F = lock ? Flock : Fopen, slip = F < need;   // 需要的力 > 可用牽引力 → 打滑
  // 台架上的輪速：開放式且打滑 → 低附著那側空轉（約 2 倍）、另一側停；鎖上 → 同速
  return { N, Fopen, Flock, need, F, slip, kL: lock || !slip ? 1 : 2, kR: lock || !slip ? 1 : 0 };
}
function steerCalc() {   // 方向盤角 → 平均前輪角（轉向機減速比 18:1）→ 理想阿克曼內外輪角
  const d = Math.min(VEH.dMax, Math.abs(swToSteer(LAB.sw))), Rr = d > 1e-3 ? VEH.L / Math.tan(d) : Infinity, Bk = 8.6 * UNIT;
  return { d, Rr, din: d > 1e-3 ? Math.atan(VEH.L / (Rr - Bk / 2)) : 0, dout: d > 1e-3 ? Math.atan(VEH.L / (Rr + Bk / 2)) : 0 };
}
// 1.1 作業所需引擎功率：農具阻力 × 速度 ÷ (牽引效率 × 傳動效率) + PTO 功率 ÷ PTO 傳動效率（農具阻力、功率同 tractor-tools.js；效率為估計值）
function jobCalc() {
  const g0 = 9.81, v = LAB.jobV / 3.6, road = LAB.job === 'road', T = road ? null : TL.TOOLS[LAB.job];
  const D = road ? 0.02 * 2000 * g0 : T.draft || 0, te = road ? 1 : 0.65, own = VEH.crr * VEH.m * g0;   // 運輸：2 t 拖車滾動阻力 0.02；田間牽引效率 0.65 已含自身滾動阻力與打滑
  const Pd = (D + (road ? own : 0)) * v / te / VEH.eta, Pp = road ? 0 : (T.power || 0) * 1000 / 0.9, P = Pd + Pp;
  return { D, Pd, Pp, P, load: P / (ENG.kW * 1000), cap: road ? 0 : T.width * LAB.jobV / 10 };
}
// 1.2 靜態穩定：兩輪驅動的前軸是中央擺動軸 → 支撐面是「兩個後輪接地點＋前軸擺動點」的三角形（估計值）
function stabCalc() {
  const L = VEH.L, B = B_REAR, m = VEH.m + LAB.ballF, x = ((1 - VEH.rearShare) * VEH.m * L + LAB.ballF * (L + STAB.xB)) / m, h = STAB.h;   // x：重心在後軸前方的距離
  const d = (B / 2) * (L - x) / Math.hypot(L, B / 2);   // 重心到三角形側邊（後輪接地點 → 前軸擺動點）的水平距離
  return { m, x, d, h, side: Math.atan(d / h), side4: Math.atan(B / 2 / h), back: Math.atan(x / h), share: x / L };
}
// 3.6 PTO：轉速 = 引擎 ÷ 3.65；農具功率 → PTO 扭矩、引擎扭矩、花鍵軸剪應力（1-3/8 吋 6 齒，取 d = 34.9 mm）
function ptoCalc(n) {
  const np = n / DT.PTO.i, w = np * TAU / 60, T = LAB.ptoP * 1000 / Math.max(1, w), Te = LAB.ptoP * 1000 / 0.9 / Math.max(1, n * TAU / 60);
  return { np, T, Te, tau: 16 * T / (Math.PI * 0.0349 ** 3) / 1e6, ok: Te <= Tfull(Math.max(ENG.idle, n)) };
}
// 4.3 三點懸吊：農具掛在後軸後方 d → 以後輪接地點為支點，前軸荷重減少 m g d ÷ L；前軸少於總重 20% 時轉向不可靠（經驗值）
function hitchCalc() {
  const g0 = 9.81, L = VEH.L, W = VEH.m * g0, Mt = LAB.toolM * g0, Nf = (1 - VEH.rearShare) * W - Mt * LAB.dTool / L, tot = W + Mt;
  return { Nf, Nr: tot - Nf, share: Nf / tot, mb: Math.max(0, (0.2 * tot - Nf) / (g0 * ((L + STAB.xB) / L - 0.2))) };
}
// 6.1 滑轉率與牽引力：總牽引力 = μ(s) N，μ(s) = μ<sub>max</sub>(1 − e<sup>−k s</sup>)；淨拖桿力 = 總牽引力 − 滾動阻力；牽引效率 = 淨力 × (1 − s) ÷ 總力
function slipCalc(sl = LAB.slip / 100) {
  const S = SOIL[LAB.soil], W = (VEH.m + LAB.ballR) * 9.81, Nr = (VEH.rearShare * VEH.m + LAB.ballR) * 9.81, Fg = S.mu * (1 - Math.exp(-S.k * sl)) * Nr, F = Fg - S.crr * W;
  return { Nr, Fg, F, te: Fg > 0 ? Math.max(0, F) * (1 - sl) / Fg : 0 };
}

// ---------- 來源（各節「來源」一行與頁尾總表共用） ----------
const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  // 12/10：機型改為 Fiat 311R，原本的 Fiat 640 來源改指同系列 312R 的資料（311R 本身沒有公開規格表）
  td: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R（312R）'),
  tdm: A('https://www.tractordata.com/farm-tractors/011/6/3/11639-fiat-312r.html', 'TractorData：Fiat 312R'),
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R（312R）'),
  ml: A('https://www.tractorbook.de/traktoren/fiat-fiatagri/312r-411r-512r-513r/technische-daten/', 'tractorbook：Fiat 312R'),
  hey: 'Heywood, <i>Internal Combustion Engine Fundamentals</i>',
  asabe: 'ASABE D497（農機牽引阻力）',
  // 12/10：教具機型改為 Fiat 311R（使用者確認）。311R 的原廠規格公開資料很少：年份、馬力、外形尺寸取自義大利二手車資料；
  // 引擎、液壓、重量、輪胎沿用同系列 312R（Koneviesti、tractorbook），頁面標「推測」
  kv3: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R（312R）'),
  tb3: A('https://www.tractorbook.de/traktoren/fiat-fiatagri/312r-411r-512r-513r/technische-daten/', 'tractorbook：Fiat 312R'),
  td3: A('https://www.tractordata.com/farm-tractors/011/6/3/11639-fiat-312r.html', 'TractorData：Fiat 312R'),
  ad311: A('https://www.attrezzatureusate.com/it/SchedaProdotto/VETR159/Trattore-Fiat-311-R---22-cv', '二手車資料：Fiat 311 R（1959 年、30 cv、外形尺寸）'),
};
// 1.1–6.1 新節的事實查核來源（12/02 查證）
const WK = {
  tr: A('https://en.wikipedia.org/wiki/Tractor', 'Wikipedia：Tractor'),
  fiat: A('https://en.wikipedia.org/wiki/Fiat_Trattori', 'Wikipedia：Fiat Trattori'),
  tph: A('https://en.wikipedia.org/wiki/Three-point_hitch', 'Wikipedia：Three-point hitch'),
  n9: A('https://en.wikipedia.org/wiki/Ford_N-series_tractor', 'Wikipedia：Ford N-series'),
  lt: A('https://en.wikipedia.org/wiki/Lamborghini_Trattori', 'Wikipedia：Lamborghini Trattori'),
  som: A('https://en.wikipedia.org/wiki/Someca', 'Wikipedia：Someca'),
  psu: A('https://extension.psu.edu/rollover-protection-for-farm-tractor-operators', 'Penn State Extension：Rollover Protection'),
  pto: A('https://en.wikipedia.org/wiki/Power_take-off', 'Wikipedia：Power take-off'),
  ptot: A('https://www.tractordata.com/articles/technical/tractor-pto-types.html', 'TractorData：PTO 型式'),
  ml: A('https://www.tractorbook.de/traktoren/fiat-fiatagri/312r-411r-512r-513r/technische-daten/', 'tractorbook：Fiat 312R'),
};
const src = (...xs) => `<p class="small muted tr-ctl-src">來源：${xs.join('；')}</p>`;
// 1.1 發展簡史的照片（12/11 使用者要求改用真實照片）：皆取自 Wikimedia Commons（公有領域或 CC 授權，授權已在檔案頁確認），
// 直接連結 upload.wikimedia.org 的 330px 縮圖；作者與授權顯示在每一項文字下方，也列在全站「來源與授權」（js/core/credits.js）。
// key: [Commons 檔名, 縮圖路徑（thumb/ 之後）, alt, 作者, 授權]
const TLP = (() => {
  const LIC = { '公有領域': '', 'CC BY 2.0': 'by/2.0', 'CC BY-SA 2.0': 'by-sa/2.0', 'CC BY-SA 3.0': 'by-sa/3.0' };
  const P = {
    froelich: ['Froelich-tractor-1892-A.jpg', '0/04/Froelich-tractor-1892-A.jpg/330px-Froelich-tractor-1892-A.jpg', 'Froelich 曳引機的黑白老照片：大型鋼製後輪、立式單缸引擎與飛輪，兩人站在後方駕駛台', '作者不詳', '公有領域'],
    fordson: ['Fordon_Tractor_ModelF-crop.jpg', '4/4c/Fordon_Tractor_ModelF-crop.jpg/330px-Fordon_Tractor_ModelF-crop.jpg', '修復後的灰色 Fordson Model F：引擎、變速箱與後橋連成一體，紅色鋼輪', 'newhollandag（Flickr）', 'CC BY-SA 2.0'],
    fiat: ['Fiat_Tractor_Model_702.jpg', 'd/d6/Fiat_Tractor_Model_702.jpg/330px-Fiat_Tractor_Model_702.jpg', '綠色車身的 Fiat 702 曳引機，水箱罩寫著 FIAT，鋼製輪子', 'New Holland Ag', 'CC BY-SA 2.0'],
    hitch: ['Ford_9N_tractor_(1941).jpg', 'b/b9/Ford_9N_tractor_%281941%29.jpg/330px-Ford_9N_tractor_%281941%29.jpg', '1941 年的 Ford 9N 曳引機側面（車尾是三點懸吊，後來重漆成紅灰配色）', 'DBinfo', '公有領域'],
    lambo: ['Lamborghini_DL25_(1956).jpg', 'a/ac/Lamborghini_DL25_%281956%29.jpg/330px-Lamborghini_DL25_%281956%29.jpg', '1956 年的 Lamborghini DL25 曳引機：橘色圓弧引擎蓋，在車展展出', 'andreboeni', 'CC BY 2.0'],
    rops: ['Yanmar_AF220s.JPG', '6/6c/Yanmar_AF220s.JPG/330px-Yanmar_AF220s.JPG', '紅色 Yanmar AF220 小型曳引機，座椅後方有黑色倒 U 形防翻架，車尾掛旋耕機', 'Corpse Reviver', 'CC BY-SA 3.0'],
  };
  const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return Object.fromEntries(Object.entries(P).map(([k, [file, th, alt, who, lic]]) => [k, {
    img: `<img src="https://upload.wikimedia.org/wikipedia/commons/thumb/${th}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer">`,
    cr: `<small class="tl-cr">照片：${who}，${LIC[lic] ? A(`https://creativecommons.org/licenses/${LIC[lic]}/`, lic) : lic}，${A('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file), 'Wikimedia Commons')}</small>`,
  }]));
})();
// 本節控制：滑桿 id → [LAB 欄位, 顯示格式]；分段鈕用 data-lab 指定欄位。事件由 info 統一代理（不必在 render() 裡逐一綁定）
const LC = {
  'l-load': ['load', v => v + '%'], 'l-cr': ['cr', v => fmt(v, 1) + ' : 1'], 'l-ivc': ['ivc', v => `下死點後 ${v}°`], 'l-evo': ['evo', v => `下死點前 ${v}°`],
  'l-q': ['q', v => v + ' mg'], 'l-inj': ['inj', v => `上死點前 ${v}°`], 'l-amb': ['amb', v => v + ' °C'], 'l-fan': ['fan', v => fmt(v, 2)],
  'l-vbat': ['vbat', v => fmt(v, 1) + ' V'], 'l-tc': ['tc', v => v + ' °C'], 'l-clF': ['clF', v => fmt(v) + ' N'], 'l-clMu': ['clMu', v => fmt(v, 2)],
  'l-clPed': ['clPed', v => fmt(v * 100) + '%'], 'l-bv': ['bv', v => fmt(v, 1) + ' km/h'], 'l-bR': ['bR', v => v >= 40 ? '直行' : fmt(v, 1) + ' m'], 'l-pedF': ['pedF', v => fmt(v) + ' N'],
  'l-toolM': ['toolM', v => fmt(v) + ' kg'], 'l-pMax': ['pMax', v => fmt(v) + ' bar'], 'l-sw': ['sw', v => `${v > 0 ? '左 ' : v < 0 ? '右 ' : ''}${fmt(Math.abs(v))}°`], 'l-muL': ['muL', v => fmt(v, 2)],
  'l-jobV': ['jobV', v => fmt(v, 1) + ' km/h'], 'l-slope': ['slope', v => v + '°'], 'l-ballF': ['ballF', v => fmt(v) + ' kg'], 'l-ptoP': ['ptoP', v => fmt(v, 1) + ' kW'],
  'l-lever': ['lever', v => fmt(v) + '%'], 'l-dTool': ['dTool', v => fmt(v, 2) + ' m'], 'l-slip': ['slip', v => fmt(v) + '%'], 'l-ballR': ['ballR', v => fmt(v) + ' kg'],
};
const labBox = (inner, note) => `<div class="tr-ctl-lab"><div class="tr-ctl-h">本節操作${note ? `<span>${note}</span>` : ''}</div>${inner}</div>`;
const TRA_CHIP = c => `<i aria-hidden="true" style="display:inline-block;width:.75em;height:.75em;border-radius:2px;background:${c};margin:0 .25em 0 .4em;vertical-align:-1px"></i>`;   // 12/22 tra：2.3 油管顏色圖例（tr-tra.js FUEL_COL）
const labSeg = (key, opts) => `<div class="seg" data-lab="${key}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(LAB[key])}">${l}</button>`).join('')}</div>`;
// 常用引擎轉速的快捷鈕（3.6、4.1、6.1）：同最上面「顯示設定」的引擎轉速滑桿
const labRpm = () => `<div class="seg" data-labrpm role="group" aria-label="引擎轉速" style="grid-template-columns:repeat(4,1fr)">${[[ENG.idle, '怠速'], [1500, '1,500'], [1970, '1,970'], [ENG.rated, fmt(ENG.rated)]].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${Math.abs(ts.target - v) < 5}">${l}</button>`).join('')}</div>`;
info.addEventListener('click', e => { const b = e.target.closest('.seg[data-labrpm] [data-v]'); if (!b) return; setThr(+b.dataset.v); const r = q('t-rpm'); if (r) r.value = ts.target;
  b.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); updLab(); });
info.addEventListener('input', e => { const c = LC[e.target.id]; if (!c) return; LAB[c[0]] = +e.target.value; labApply(); updLab(); });
info.addEventListener('click', e => { const b = e.target.closest('.seg[data-lab] [data-v]'); if (!b) return; const g = b.closest('.seg'); LAB[g.dataset.lab] = b.dataset.v;
  g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); labApply(); updLab(); });
// 4 的「按住舉升／下降」：不必進駕駛模式
info.addEventListener('pointerdown', e => { const b = e.target.closest('[data-labhold]'); if (!b) return; e.preventDefault(); dv[b.dataset.labhold] = true; b.classList.add('on');
  const up = () => { dv[b.dataset.labhold] = false; b.classList.remove('on'); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); });
info.addEventListener('keydown', e => { const b = e.target.closest('[data-labhold]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dv[b.dataset.labhold] = true; } });
info.addEventListener('keyup', e => { const b = e.target.closest('[data-labhold]'); if (b) dv[b.dataset.labhold] = false; });
// 2.4 暖機：冷車起動（水溫回到環境溫度、重新起動引擎）、快轉暖機（模擬時間再快 10 倍，節溫器打開就自動停）
info.addEventListener('click', e => { const b = e.target.closest('#cw-cold, #cw-fast'); if (!b) return;
  if (b.id === 'cw-cold') { CW.T = CW.Tr = LAB.amb; CW.o = 0; if (!ts.run && ts.crankT <= 0) ts.crankT = 1.6; }
  else { CW.fast = !CW.fast; if (CW.fast && ts.sf === 0) { ts.sf = 0.02; const g = q('t-sf'); if (g) g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === '0.02')); } }
  const f = q('cw-fast'); if (f) f.setAttribute('aria-pressed', String(CW.fast)); updLab(); markDirty(); });
// 12/22 tra：2.4／2.5「近看」按鈕（data-tra-shot = [鏡頭位置, 目標]，車身座標）：飛過去看剖面
info.addEventListener('click', e => { const b = e.target.closest('[data-tra-shot]'); if (!b) return; flyShot(JSON.parse(b.dataset.traShot)); markDirty(); });
function labApply() { VT.ivc = LAB.ivc; VT.evo = LAB.evo; INJ.start = LAB.inj;
  if (!ts.open || ts.drive) return;
  if (ts.step === 13) {   // 1.1 三條動力出路：只顯示相關系統、鏡頭飛到車尾、切換教具照片
    const o = OUTS[LAB.out], f = o ? o.iso : null;
    if (String(f) !== String(ts.iso)) { ts.iso = f; applyFocus(); markDirty(); }
    if (LAB.out !== outShown) { outShown = LAB.out; if (o) flyShot(o.shot); else goShot(); }
    info.querySelectorAll('.tr-out[data-k]').forEach(el => { el.hidden = el.dataset.k !== (LAB.out || 'none'); });
  }
  if (ts.step === 15 && dv.pto !== (LAB.pto === 'on')) setPto(LAB.pto === 'on');   // 3.6 PTO 接合（同駕駛模式的 PTO 鈕）
  if (ts.step === 15 || ts.step === 17 || (ts.step === 10 && TRD.at(10) === 2)) {   // 3.6、4.2（抬犁）、4.3 掛農具：同駕駛模式的農具選單（安裝動畫）
    const want = LAB.tool === 'none' ? null : LAB.tool;
    if (want !== toolSoon()) { chooseTool(want, toolQ);
      if (toolSoon() !== want) { LAB.tool = toolSoon() || 'none'; info.querySelectorAll('.seg[data-lab="tool"] [data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === LAB.tool)); }   // 安裝／卸下動畫進行中：這次不換
      else if (want && TOOLM[want]) { LAB.toolM = TOOLM[want]; const el = q('l-toolM'); if (el) el.value = LAB.toolM; } }
  }
}
// 離開某節時放開該節接管的狀態（4.1 控制閥）、把分段鈕同步回目前狀態（PTO、農具）
let toolQ = false;   // 這次換農具不播動畫
function labSync() { LAB.sysV = 'all'; LAB.out = ''; outShown = ''; LAB.pto = dv.pto ? 'on' : 'off'; LAB.tool = toolSoon() || 'none'; }
const REFS =`<h3 class="refs-h">延伸閱讀與數據來源</h3><ul class="refs">
  <li>${A('https://www.attrezzatureusate.com/it/SchedaProdotto/VETR159/Trattore-Fiat-311-R---22-cv', '二手車資料：Fiat 311 R')}（1959 年登記、30 cv、長 2,700 × 寬 1,520 × 高 1,370 mm）。311R 沒有找到原廠規格表，以下同系列 312R 的數據用來推測。</li>
  <li>${A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R')}（312R：Fiat 605D 4 缸 1,901 cm³、82 × 90 mm、29 hp @ 2,200 rpm、108 N·m @ 1,500 rpm、6+2 檔、泵 16.5 L/min、150 bar、舉升 800 kg、2WD 1,420 kg、鼓式煞車、輪胎前 6.00-16／後 12.4/11-28、軸距 1.78 m）</li>
  <li>${A('https://www.tractorbook.de/traktoren/fiat-fiatagri/312r-411r-512r-513r/technische-daten/', 'tractorbook：Fiat 312R')}（Modena 生產、引擎 605D）；${A('https://www.tractordata.com/farm-tractors/011/6/3/11639-fiat-312r.html', 'TractorData：Fiat 312R')}（1959–1964、Category I 懸吊）</li>
  <li>${A('https://www.koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-25-r', 'Koneviesti：Fiat 25 R')}（前一代：1.9 L 預燃室柴油）</li>
  <li>J. B. Heywood, <i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill, 2018（四行程、壓縮比、熱平衡、比油耗）。</li>
  <li>ASABE D497.7, <i>Agricultural Machinery Management Data</i>, 2011（犁與旋耕機的牽引阻力）。</li>
  <li>其餘數字（齒輪比、離合器、煞車、液壓槓桿、連桿長度…）是本站教學模型的估計值，已在各節標註。</li></ul>`;

// 曳引機內的節號（步驟從 0 起算；網址 hash 與 data-goto 用步驟序號，不用這裡的節號）
// 步驟序號固定（舊連結 machinery:k 不變），新節加在 STEPS 最後；節號與顯示順序（節號列、上一步／下一步）都由 js/core/chapters.js 決定
// 序號：0 = 1.2 動力流、1–5 = 2.1–2.5、6–9 = 3.1–3.4、10 = 4.2、11 = 5.1、12 = 5.2、13 = 1.1、14 = （已刪除，轉到 1.1）、15 = 3.6 PTO、16 = 4.1、17 = 4.3、18 = 6.1
const ORDER = window.MACH_CH.order('tractor');
const NUM = Array.from({ length: 21 }, (_, k) => window.MACH_CH.numOf('tractor', k));
// 共用原理（js/core/concepts.js）：步驟序號 → 原理 id
const CONCEPT_OF = { 1: 'four-stroke', 2: 'valvetrain', 4: 'cooling', 5: 'starter', 6: 'clutch', 7: 'gearbox', 8: 'differential', 9: 'brake', 10: 'hydraulic', 11: 'steering', 16: 'hydraulic', 17: 'hydraulic', 18: 'tyre', 19: 'tyre' };
const sharedOf = i => (CONCEPT_OF[i] && window.sharedBadge) ? window.sharedBadge(CONCEPT_OF[i], 'tractor') : '';
// 章節連結（點了跳到本頁那一節）：gl(步驟序號, 顯示文字)；顯示文字省略時用「節號 短名」
const hyl = (k, t) => `<a href="#hydraulic" data-goto="hydraulic:${k}">${t}</a>`;   // 液壓元件的構造寫在 #hydraulic、壓力的原理寫在 #pressure，4.1–4.3 只留本機的配置與數值
const dfl = (k, t) => `<a href="#diff" data-goto="diff:${k}">${t}</a>`;   // 差速器的通用原理寫在 #diff，3.3 只留本機的配置與數值
const stl = (k, t) => `<a href="#steering" data-goto="steering:${k}">${t}</a>`;   // 轉向的通用原理寫在 #steering，5.1 只留本機的配置與數值
const gl = (k, label) => `<a href="#machinery" data-goto="machinery:${k}">${label || NUM[k] + ' ' + STEPS[k].s}</a>`;
// ---------- 12/11：第 2 章精細引擎（engine-detail.js，進入第 2 章才動態載入）與 2.1、2.2 的小步（engine-steps.js） ----------
var DE = null, deLoading = false, pumpOld = null;   // var：render()、poseEngine() 在這之前就可能被呼叫
const ENG_CH = new Set([1, 2, 3, 4, 5]);   // 2.1–2.5
const exH = (k, c) => EX.html(k, c);   // 說明欄 v3 的內容（tr-explain.js；EX 在 GRAB 之後建立，用到時才讀）
const FUEL = createFuelSteps({ ex: exH, cut: i => HX.cut[i], P, LAB, ts, ENG, fmt, put, DECK, markDirty: () => markDirty() });   // 2.3 的小步（tr-fuel.js）
const COOL_LAB = () => [['水箱（剖開）', [-1.23, 0.2, 1.15]], ['風扇', model.fanC.toArray()], ['水泵', [-2.05, -0.6, 0.4]], ['上水管', [-1.65, 0.9, -0.05]], ['下水管（鋼管）', [-1.8, -1.8, -1.1]]];
const ES = createEngineSteps({ ex: exH, held: () => HX.hand, cutK: () => 1 - HX.cut.reduce((a, b) => a + b, 0) * 0.29, fuel: FUEL, coolLabels: COOL_LAB, TRA_SHOTS: TRA.TRA_SHOTS, info, q, put, fmt, ts, LAB, VT, ENG, Tfull: n => Tfull(n), liftOf: (a, k) => liftOf(a, k), de: () => (DE && DE.mix > 0.5 ? DE : null),
  fly: s => flyShot(s), setTheta: a => { ts.theta = ((a % 720) + 720) % 720; markDirty(); }, setThr: v => setThr(v), markDirty: () => markDirty(),
  setIso: f => { if (String(f) !== String(ts.iso)) { ts.iso = f; applyFocus(); } },
  focus: () => applyFocus(), hl: gk => { if (!PK) return; const g = gk && PK.groups().get(gk); PK.select(g ? gk : null); },
  syncSf: () => { const g = q('t-sf'); if (g) g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === ts.sf))); } });
// 12/22 幫手 trb：3.1 離合器、3.2 變速箱的小步（tr-trb-steps.js）；模型在 tr-trb.js
var TRB = createTrbSteps({ ex: (k, c) => EX.html(k, c), info, q, put, fmt, ts, LAB, ENG, VEH, CL, Tfull: n => Tfull(n), ctl, res, labRpm: () => labRpm(), vAt: (g, n) => vAt(g, n),
  flyShot: s => flyShot(s), goShot: () => goShot(), markDirty: () => markDirty(), syncPhase: () => drive.gb.sync.phase });
// 12/22 幫手 tre：5.1、5.2 的小步（tr-tre.js）；3D 補件在第一次進入時建立
var SP = createSteerPedal({ ex: (k, c) => EX.html(k, c), THREE, M, P, LK, W, VEH, DT, LAB, dv, ts, ENG, BK, fmt, put, q, ctl, res, labSeg, info, UNIT, B_REAR, model, veh,
  gl: (k, t) => gl(k, t), ready: () => !!(model.root && W.front.length), merge: gs => mergeGeometries(gs), refresh: () => { if (PK) PK.refresh(); applyFocus(); }, markDirty: () => markDirty(),
  setIso: f => { if (String(f) !== String(ts.iso)) { ts.iso = f; applyFocus(); } }, fly: s => flyShot(s), setThr: v => setThr(v), vAt: (g, n) => vAt(g, n), dlCalc: () => dlCalc(),
  atRest: f => { const δ = dv.steer * VEH.dMax; poseLinkage(0); veh.updateMatrixWorld(true); f(); poseLinkage(δ); },   // 直行姿勢下把球頭掛到拉桿與臂上
  hl: gk => { if (!PK) return; const g = gk && PK.groups().get(gk); PK.select(g ? gk : null); } });
// 12/22 幫手 trf：6.1 的小步（tr-trf.js）；氣嘴在模型載入後建立，土槽、配重、輪距示意只在 6.1 顯示
const TY = createTyreLab({ ex: (k, c) => EX.html(k, c), slope: { scene, hull: g => hullGeoOf(g), outline: () => OUT }, info, q, put, fmt, ts, LAB, VEH, STAB, SOIL, M, toon, veh, model, W, AX_R, AX_F, UNIT, labSeg, labRpm,
  plowDraft: () => TL.TOOLS.plow.draft || 0, updLab: () => updLab(), markDirty: () => markDirty(), fly: s => flyShot(s),
  setIso: f => { if (String(f) !== String(ts.iso)) { ts.iso = f; applyFocus(); } }, refresh: () => { if (PK) PK.refresh(); applyFocus(); } });
// 換成精細引擎時要藏起來的簡化零件（缸頭、搖臂蓋保留共用）
const simpleEngine = () => [crank, fly, ...rods, ...pistons, cam, ...liners, ...valves.flatMap(v => [v.tap, v.push, v.rock, v.vg, v.spring]),
  ...P.children.filter(o => o.isMesh && /^搖臂軸/.test(o.userData.sub || '')), ...(pumpOld ? [pumpOld] : [])];
// 噴油泵剖窗裡的簡化套筒與彈簧（tractor-model.js injCut 第 2、3 個網格）：收進一個群組，精細引擎的 CAD 柱塞組出現時一起淡出
function groupPumpOld() {
  const ms = (model.parts.injcut || []).slice(1, 3); if (pumpOld || ms.length < 2) return;
  pumpOld = new THREE.Group(); ms[0].parent.add(pumpOld); pumpOld.add(...ms);
}
// 每幀：說明欄開在第 2 章（且不是駕駛模式）就顯示精細引擎；第一次需要時才載入。回傳是否還在淡入淡出
// 載入精細引擎：打開第 2 章時馬上載；否則畫面出來幾秒後在背景先載好，走到第 2 章時就看不到換模型的過程
function loadDE() { if (DE || deLoading) return; deLoading = true;
    // CAD 零件（約 700 KB）和模組同時下載；失敗或 20 秒內沒到就用 engine-detail.js 的程序幾何。這段時間畫面留在簡化引擎
    const eng = Promise.race([loadEngine(), new Promise((_, no) => setTimeout(() => no(new Error('逾時')), 20000))]).catch(e => { console.warn('引擎 CAD 載入失敗，改用程序幾何', e); return null; });
    Promise.all([import('./engine-detail.js?v=1500'), eng]).then(([m, eng]) => {
      const ctx = { M, P, toon, hullGeo: g => hullGeoOf(g), CR, CYL_X, DECK, HEAD_TOP, CAM, ROCK, FLY_X, FLY_R, PIN, OFF, VT, UNIT, gas, spray, cad: model.cad, cr: () => LAB.cr, cutOn: () => ts.cut && !ts.drive, injAdv: () => INJ.start, showPre: () => ts.open && !ts.drive && ts.step === 3 && ES.state.sub[3] === 2,
        coverOn: () => { const it = (bySys.engacc || []).find(x => x.mesh.userData.key === 'engine_acc'); return !!it && it.mesh.visible && it.mesh.material !== ghostMat && it.mesh.material !== ghostCut && !LOOK.isFlowGhost(it.mesh.material); },
        isGhost: mat => mat === ghostMat || mat === ghostCut || LOOK.isFlowGhost(mat) || !!(ORB && ORB.isFade(mat)) };
      try { DE = m.buildEngineDetail({ ...ctx, eng }); if (eng) groupPumpOld(); }
      catch (e) { if (!eng) throw e; console.warn('引擎 CAD 套用失敗，改用程序幾何', e); const g = P.getObjectByName('engineDetail'); if (g) { unregTree(g); g.removeFromParent(); } DE = m.buildEngineDetail(ctx); }
      DE.setSimple(simpleEngine()); applyFocus(); if (PK) PK.refresh(); markDirty();
    }).catch(e => { console.error('engine-detail', e); }); }
let deIdle = 0;
function engSwap(dt) {
  const want = !!(model.root && ts.open && !ts.drive && ENG_CH.has(ts.step));
  if (want) loadDE(); else if (model.root && !DE && !deLoading && !ts.drive && !(navigator.connection && navigator.connection.saveData)) { if (!deIdle) deIdle = performance.now(); else if (performance.now() - deIdle > 4500) loadDE(); }
  if ((!want || (ts.step < 1 || ts.step > 4)) && ES.cur != null) ES.leave();
  else if (want && ES.cur == null && ts.step >= 1 && ts.step <= 4) ES.enter(ts.step);   // 模型還沒載完就進 2.1/2.2 時會先 leave；載完後補回小步狀態
  if (!DE) return false;
  const was = DE.mix, f = DE.step(want, dt, reduceMotion || !!ts.drive);
  WU.uMin.value[0].y = DE.mix > 0.5 ? -2.98 : -2.1;   // 精細引擎顯示時，右側剖切窗往下開到曲軸（看得到主軸承、平衡重）
  if (was <= 0.5 && DE.mix > 0.5 && ES.cur != null) ES.enter(ES.cur);   // 精細引擎出現：小步的高亮、平衡重、正時偏差套到新模型
  return f;
}
const TCK = createTrCheck({ ex: (k, c) => EX.html(k, c), M, THREE, P, info, q, camera, reduce: reduceMotion, here: () => !!(ts.open && !ts.drive && ts.step === 20), iso: f => { ts.iso = f; applyFocus(); }, fly: s => flyShot(s), markDirty: () => markDirty() });
TRD = createHydDetail({ ex: (k, c) => EX.html(k, c), spin: () => HX.gripP || HX.pg ? { d: (() => { const d = HX.pg || 0; HX.pg = 0; return d; })() } : null, THREE, M, hyd, HYDP, HK, HY, pist, q, fmt, info, goShot: () => { applyFocus(); goShot(); }, mergeGeometries, liftGeo, VEH, plowDraft: TL.TOOLS.plow.draft, ui: () => ({ ctl, labSeg, labRpm, res }), hasTool: () => !!toolSoon(), tool: (k, only) => { if (LAB.tool === 'none' || (only && LAB.tool !== k)) { LAB.tool = k; toolQ = true; labApply(); toolQ = false; } },
  CYL: { front: cylFront, rear: cylRear, y: HK.RS.y - HY.rCrank, ro: CYL_RO, r: CYL_R, pw: PIST_W } });
// ---------- 12/25：3D 裡直接抓零件（tr-grab.js；第 2 章的把手與後果 tr-hands.js） ----------
const subNow = () => { const b = info.querySelector('.es-sub, .trs-sub, .trb-sub'); if (!b) return 0; const L = [...b.children], i = L.findIndex(x => (x.getAttribute('aria-selected') || x.getAttribute('aria-pressed')) === 'true'); return i < 0 ? 0 : i; };
const GRAB = createGrab({ canvas, stage, camera, controls, veh, P, info, reduce: reduceMotion, active: () => active() && ts.open && !ts.drive && !!model.root, key: () => ts.open && !ts.drive && model.root && !pkPart ? ts.step + '.' + subNow() : '', markDirty: () => markDirty(), quiet: () => PK && PK.hideTip(), leave: () => { HANDS.reset(); HANDS2.reset(); } });
const HANDS = engineHands({ grab: GRAB, ts, LAB, P, M, veh, DE: () => (DE && DE.mix > 0.5 ? DE : null), CYL_X, CR, CAM, DECK, R, L, INJ_X: TRA.INJ_X, TH: TRA.TH, LIFT: TM_LIFT, CO: TRA_CO, tapPos: TRA.TANK_TAP, markDirty: () => markDirty(), info, ENG, CW, model: () => model, fuel: FUEL, es: ES.state, setTheta: a => { ts.theta = ((a % 720) + 720) % 720; },
  liftPumpKnob: () => (model.parts && model.parts.liftpump || [])[1], starter, liftOf: (a, k) => liftOf(a, k), VT, MM: ENG.stroke * 1000 / (2 * R), SEAT: () => (DE ? DE.dims.SEAT_Y : 0.2), GRILLE: { x: 1.2, y0: -0.9, y1: 1.05, z: 1.3 }, CAPP: [-0.73, 1.06, 0], BELT: [[-1.85, -1.55, 0.22], [-1.85, -1.75, -0.62], [-1.85, -0.42, -0.45]], STMP: [[-5.1, STM.y, STM.z], [-5.3, STM.y + 0.33, STM.z + 0.19]] });
TCK.hands(GRAB, () => CW.T);
const setLab = (k, v) => { const b = info.querySelector(`.seg[data-lab="${k}"] [data-v="${v}"]`); if (b) b.click(); else { LAB[k] = v; labApply(); updLab(); markDirty(); } };
const HANDS2 = restHands({ grab: GRAB, ts, LAB, P, M, W, QUAD, HK, HY, dv, veh, info, setLab, setThr: v => setThr(v), DT, TY: () => TY.state, TS: () => TS, THR, AX_R, UNIT, model: () => model, ghost: () => TY.ghost(), slopeRoot: () => TY.ground(), topLink: () => [topLink.g], column: () => (model.parts.steering || []).filter(m => m.userData.sub === '轉向柱'),
  front: () => { const m = LAB.toolM; return ((1 - VEH.rearShare) * VEH.m - m * LAB.dTool / VEH.L) / (VEH.m + m); },
  pitch: a => { ts.pitch = a; } });
const EX = createExplain({ busy: () => GRAB.busy, info, veh, model: () => model, tag: () => { if (!pkTagged) pkTag(); }, dirty: () => markDirty(), key: () => ts.open && !ts.drive ? ts.step + '.' + subNow() : '',
  S: { ts, LAB, HX, CW, HK, dv, W, es: ES.state, look: () => LOOK.getLook(), picked: () => !!pkPart, sp: () => SP.state, ty: () => TY.state, tck: () => TCK.state(), amp: () => { const e = q('trd-amp'); return e ? +e.value : 0; }, mode: () => { const e = info.querySelector('#trd-mode [data-v="draft"]'); return e && e.getAttribute('aria-pressed') === 'true' ? 'draft' : 'pos'; }, lift: (i, k) => { const p = ((ts.theta - [0, 540, 180, 360][i]) % 720 + 720) % 720, l = HX.hand && HX.hand.i === i && HX.hand.k === k ? HX.hand.l : 0; return Math.max(l, liftOf(p, k)); } } });
const STEPS = [
  { t: '本機：Fiat 311R 教具與操作方式', e: 'This Tractor & How to Use This Page', s: '本機', shot: [[6, 7, 27], [-8, -1.5, 0]], html: () => `
    ${exH('0.0', `<h4>這一頁怎麼用</h4>
    <table class="steps howto">
      <tr><td><b>右上：系統目錄</b></td><td>點章名，3D 只留那個系統。點小節就換到那一節。</td></tr>
      <tr><td><b>說明欄</b></td><td>一次講一件事，讀完按最下面的箭頭。規格、計算和來源在「更多」。</td></tr>
      <tr><td><b>點選零件</b></td><td>點 3D 上的零件，會打開它的介紹和教具照片。</td></tr>
      <tr><td><b>左上：外觀</b></td><td>「分色」分出各系統，「實際外觀」接近教具，「流體」看油、水和空氣。⚙ 可以調轉速、放慢動畫、關掉剖切。</td></tr>
      <tr><td><b>右下：駕駛模式</b></td><td><kbd>W</kbd> 前進、<kbd>S</kbd> 煞車或倒車、<kbd>A</kbd>／<kbd>D</kbd> 轉向，也可以掛農具下田。</td></tr>
      <tr><td><b>右下：重設視角</b></td><td>左鍵旋轉、右鍵平移、滾輪縮放，看亂了就按它。</td></tr></table>`)}
    <ul class="note" style="list-style:none;padding:0"><li><figure class="tr-fig"><img src="img/photos/tractor/full-engine-left.jpg" alt="教具左側：剖開的四缸柴油引擎與引擎蓋" loading="lazy"><figcaption>教具左側：四缸柴油引擎（2026-11-25 拍攝）</figcaption></figure><h4>主要規格</h4>
    <table class="steps spec">
      <tr><td>機型</td><td>Fiat 311R，兩輪驅動，約 1959 年</td></tr>
      <tr><td>引擎</td><td>直列 4 缸柴油、水冷，約 30 hp；與 312R 同系列的 Fiat 605 引擎：1,901 cm³，缸徑 × 行程 82 × 90 mm（推測）</td></tr>
      <tr><td>外形</td><td>長 2.70 m、寬 1.52 m、高 1.37 m</td></tr>
      <tr><td>液壓舉升</td><td>泵 16.5 L/min、150 bar，舉升 800 kg（312R 數據，推測）</td></tr>
      <tr><td>重量</td><td>約 1,420 kg（312R 數據，推測）</td></tr>
      <tr><td>輪胎</td><td>前 6.00-16、後 12.4/11-28（312R 數據，推測）</td></tr></table>
    <p>311R 找不到公開的原廠規格表。年份、馬力和外形尺寸來自義大利的二手車資料，其他數字借用同系列、同引擎的 312R。各節都用這些數值計算，標「估計值」的是本站自己設定的。</p>
    <h4>3D 模型</h4>
    <ul class="simple"><li>外觀從公開的 Fiat / Someca 640 模型（boitaloran，CC BY 4.0）改過來，照教具的照片和影片修改、簡化。640 比 311R 大一號，所以 3D 的比例和實車有出入。</li>
      <li>引擎、離合器、變速箱、液壓這些內部零件是教學模型，看著教具、再照一般的構造做，沒有逐一量過實車。</li>
      <li>右半邊切開的位置和教具一樣，切面塗深紅色。進入駕駛模式時會自動蓋回去。</li></ul></li></ul>
    ${src(SRC.ad311, SRC.kv3, SRC.tb3, SRC.td3)}` },
  // 12/11：2.1、2.2 改成「一步一步組引擎」（engine-steps.js 的小步；操作框裡有小步切換、曲軸角拖桿與即時小圖）；鏡頭依目前小步（ES.shot）
  { t: '引擎本體', e: 'Crank-Slider & Four-Stroke Cycle', s: '引擎', get shot() { return ES.shot(1) || [[-2.2, 0.2, 9.5], [-3.95, -1.5, 0]]; }, html: () => `
    ${labBox(ES.html(1))}
    ${fx('s = r cos φ + √(L² − r² sin² φ)', 'c-pis')}
    ${fx('V<sub>c</sub> = V<sub>s</sub> ÷ (r<sub>c</sub> − 1)，p₂ = p₁ r<sub>c</sub><sup>n</sup>', 'c-cr')}
    ${gloss([['s', '活塞銷到曲軸中心的距離（m）。'], ['r', '曲柄半徑（crank radius，m）= 行程 ÷ 2 = 45 mm。'], ['L', '連桿長度（connecting rod length，m）：150 mm（估計值，原廠未公開）。'], ['φ', '曲柄角（crank angle，°）：0° 為上死點（top dead center, TDC）。'], ['B, S', '缸徑（bore）82 mm、行程（stroke）90 mm（Fiat 605 引擎，同 312R；推測）。'], ['主軸承', '主軸承（main bearing）托住曲軸的主軸頸（main journal），這顆引擎有 5 道。'], ['r<sub>c</sub>', '壓縮比（compression ratio）：21:1（預燃室柴油的典型值，估計值）。'], ['n', '多變指數（polytropic index）：壓縮 1.35、膨脹 1.30（估計值）；p₁ = 1 bar、排氣背壓 1.1 bar。'], ['V<sub>s</sub>', '單缸行程容積（swept volume）= π/4 · B² · S = 475 cc。']])}
    <ul class="simple small"><li>其他汽缸數與排列（直列 6 缸、V8、V12、水平對臥）及二行程、轉子引擎見<a href="#engine" data-goto="engine:5.1">引擎種類</a>。</li><li>柴油引擎沒有節氣門，「負載」指的是每次噴多少油，吸進來的空氣量幾乎不變（見 2.3）。</li>
      <li>機油泵從油底殼吸油，送到曲軸和凸輪軸的軸承。引擎左前方開了窗的那個圓筒是機油濾清器（oil filter），教具裝的是 Tecnocar 濾芯，用來濾掉金屬屑和積碳。它是全流式還是旁通式，待查。</li>
      <li>3D 引擎照 82 × 90 mm、連桿 150 mm 做好，再放大 1.22 倍放進外觀模型的缸體，因為外觀用的 Fiat / Someca 640 比 311R 大一號。活塞壓縮高度、環槽位置、軸頸和曲柄銷的直徑、平衡重的形狀都是估計值，預燃室和噴油嘴的位置是示意（推測）。</li>
      <li>曲柄臂、活塞裙、連桿、搖臂、挺桿、軸承、機油泵這些零件，外形是照常見的構造畫的，沒有量過 311R 實物（推測）。為了不讓零件互相穿插，凸輪軸頸畫成 4 個，缸套壁也畫得比較薄。</li>
      <li>整車畫面用的是簡化引擎，進入第 2 章才換成這顆精細的。</li></ul>
    ${src(SRC.td, SRC.kv, SRC.hey, '扭矩曲線、連桿長與零件尺寸為估計值')}` },
  { t: '配氣機構', e: 'Overhead-Valve Train', s: '配氣', get shot() { return ES.shot(2) || [[-1.4, 1.6, 6.5], [-3.95, -0.9, -0.2]]; }, html: () => `
    ${labBox(ES.html(2))}
    ${fx('氣門升程 = 推桿升程 × 搖臂比（1.5）；凸輪軸轉速 = 曲軸 ÷ 2（20 齒 ÷ 40 齒）', 'c-rk')}
    ${gloss([['挺桿', '挺桿（tappet）貼著凸輪上下走，推桿站在它上面。'], ['氣門導管、氣門座', '氣門桿在氣門導管（valve guide）裡滑動，關閉時錐面壓在氣門座（valve seat）上。'], ['IVO / IVC', '進氣門開啟／關閉（intake valve open / close）：預設上死點前 10°、下死點後 40°（估計值）。'], ['EVO / EVC', '排氣門開啟／關閉：預設下死點前 45°、上死點後 10°（估計值）。'], ['升程', '氣門最大開度（valve lift）約 10 mm（估計值）；精細引擎的 3D 是真實升程（不放大）。'], ['正時偏差', '凸輪軸齒輪 40 齒，錯一齒 = 凸輪軸 9° = 曲軸 18°（齒數為估計值）。氣門與活塞的距離以壓縮比換算的燃燒室高度計算，實機活塞頂多半有氣門凹槽（示意）。'], ['彈簧', '氣門彈簧安裝長度約 38 mm、全開時約 28 mm（估計值）。']])}
    <ul class="simple small"><li>正時齒輪直接咬合，所以凸輪軸和曲軸的轉向相反。推桿畫在氣門外側約 15 mm，把缸頭左側讓給進排氣道（位置為示意）。</li></ul>
    ${src('氣門正時、升程、搖臂比與齒數為估計值（原廠未公開）', SRC.hey)}` },
  { t: '燃油與進氣', e: 'Diesel Injection & Compression Ignition', s: '燃油', get shot() { return ES.shot(3); }, html: () => `
    ${labBox(ES.html(3), `${TRA_CHIP('#e3a812')}低壓 ${TRA_CHIP('#c2337f')}高壓 ${TRA_CHIP('#2f9a5c')}回油（油管走法為示意）`)}
    <div class="adv-only">${res([['r-qinj', '額定時每次噴油量（估計值）', 'P · BSFC ÷ 每秒噴油次數'], ['r-pumpn', '噴油泵凸輪軸轉速', 'n ÷ 2']])}</div>
    ${fx('λ = ρ V<sub>s</sub> η<sub>v</sub> ÷ (14.5 q)', 'c-lam')}
    ${gloss([['q', '每缸每循環噴入的柴油質量（mg）；額定點約 21 mg（由 22.4 kW × 250 g/kWh 反推，估計值）。'], ['λ', '實際空氣 ÷ 完全燃燒所需空氣（理論空燃比取 14.5）。λ 低於約 1.3 開始冒黑煙（估計值），所以噴油泵有最大油量限制。'], ['η<sub>v</sub>', '容積效率（volumetric efficiency）0.85、空氣密度 1.16 kg/m³（估計值）。'], ['噴油提前角', '（injection timing）上死點前 18°（估計值）。'], ['有效行程', '（effective stroke）柱塞真正在壓油的那一段：油量體積 ÷ 柱塞面積，柱塞直徑以 7 mm 估計。'], ['BSFC', '比油耗（brake specific fuel consumption，g/kWh）：250（估計值）。'], ['油浴式空濾', '油浴式空氣濾清器（oil-bath air cleaner）可以洗乾淨重複用。油位要保持在油杯的刻線，太低攔不住灰塵，太高會把機油吸進引擎。']])}
    <ul class="simple small"><li>剖窗裡的柱塞升程約 7 mm（估計值），控制套筒的外形是推測。</li>
      <li>3D 的油管重新整理過，和實車的走線不同：三條低壓管在引擎右後方並排，用管夾固定，再從缸頭後面橫過去。油箱出油開關、噴油泵後端進油的位置也是示意。教具的油管多半是銀色鋼管，這裡照用途上色。</li>
      <li>空氣走另一條路：頂蓋的進氣斗 → 右前方橘色圓筒（油浴式空氣濾清器）→ 橫過引擎前端的進氣管 → 左側的進氣歧管（intake manifold）→ 4 缸。</li>
      <li>空氣在濾清器裡沿中央管往下衝，到油面前急轉彎往上，比較重的灰塵轉不過來，就被機油黏住，剩下的細灰塵卡在上面沾油的金屬濾網。教具把油杯和上段筒身各切掉四分之一，油面、中央管和濾網都看得到。</li>
      <li>左上的外觀切到「流體」，看得到燃油怎麼流。想看空氣，就在圖例裡勾「進氣」。</li></ul>
    ${src(SRC.kv3 + '（312R 引擎 605D）', A('https://www.koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-25-r', 'Koneviesti：Fiat 25 R（1.9 L 預燃室柴油）'), '噴油量、λ、著火延遲、壓縮比為估計值', '空氣濾清器形式與進氣管走向依教具照片；3D 濾清器為示意比例')}` },
  { t: '冷卻', e: 'Liquid Cooling', s: '冷卻', get shot() { return ES.shot(4); }, html: () => `
    ${labBox(ES.html(4))}
    <div class="adv-only"><p class="small">額定點的燃料熱量分到哪裡去（估計值）：</p><canvas class="anim" id="cv-heat" style="height:92px;width:100%" aria-label="能量分配"></canvas>${res([['r-teq', '節溫器全開時的平衡水溫（估計值）', 'T<sub>氣</sub> + Q ÷ (ε ρ V̇ c<sub>p</sub>)'], ['r-vair', '通過散熱器的風量（估計值）', 'V̇ ∝ 風扇轉速'], ['r-eta', '有效熱效率（估計值）', 'P ÷ (ṁ<sub>f</sub> · LHV)']])}</div>
    ${fx('Q = ε ρ V̇ c<sub>p</sub> (T<sub>水</sub> − T<sub>氣</sub>)', 'c-tw')}
    ${gloss([['ε', '散熱器效能（effectiveness）0.6（估計值）：冷卻水和空氣的溫差，能被利用多少。'], ['V̇', '風扇風量：額定 2,200 rpm、速比 1.2 時約 1.3 m³/s（估計值），和風扇轉速成正比。'], ['ρ, c<sub>p</sub>', '空氣密度 1.16 kg/m³、比熱 1,006 J/(kg·K)。'], ['LHV', '柴油低熱值（lower heating value）42.8 MJ/kg。'], ['熱平衡', '額定點各項比例為典型柴油引擎的估計值：曲軸功 34%、冷卻水 28%、排氣 31%、其他 7%。'], ['節溫器', '蠟式節溫器（wax-pellet thermostat）約 82 °C 開始打開、92 °C 全開（估計值）。開度跟著水溫增減，把水溫維持在 85–90 °C 左右。'], ['暖機', '引擎與冷卻水的熱容約 120 kJ/K（估計值）；怠速全負載約 8 分鐘從 30 °C 暖到 82 °C。熄火後只靠自然散熱，要一兩個小時才冷。']])}
    <ul class="simple small"><li>水箱蓋會把水壓住（約 0.5 bar，估計值），沸點因此提高到約 110 °C。</li>
      <li>上水管做成波紋狀，引擎晃動時才不會扯到水箱。教具的下水管被風扇和皮帶擋住，照片拍不到，3D 照外觀模型的走法畫（推測）。</li>
      <li>教具的水泵和節溫器沒有剖開，3D 的剖面是示意。葉片數、閥片升程（約 8 mm）和節溫器位置，照一般小型柴油引擎的構造畫（推測）。</li></ul>
    ${src(SRC.td + '（水冷）', SRC.hey + '（熱平衡）', '散熱器與風扇參數為估計值', '上水管依教具照片')}` },
  { t: '啟動與電瓶', e: 'Electric Starting & Battery', s: '啟動', shot: [[-7.4, -0.2, 5.2], [-5.7, -1.9, 0.5]], html: () => `
    ${exH('5.0', `${ctl('l-vbat', '電瓶電壓（沒電＝變低）', 8, 13, 0.1)}${ctl('l-tc', '氣溫（冷＝機油黏）', -20, 40, 1)}<div class="viz-row"><button type="button" class="tool-btn primary" id="b-start">起動</button><button type="button" class="tool-btn" id="b-stop">熄火</button>${TRA.shotBtn('st', '近看起動馬達內部')}${TRA.shotBtn('bat', '看電瓶')}</div>${res([['r-state', '引擎', ''], ['r-ncr', '起動轉速（最低 110，估計值）', '(V − I R) ÷ k ÷ 減速比']])}`)}
    <div class="adv-only"><p class="small">起動的順序（正在進行的那一步會變色）：</p>${TRA.stSeqHtml()}</div>
    ${res([['r-icr', '起動電流（估計值）', 'T<sub>拖</sub> ÷ (i k)'], ['r-ratio', '齒圈減速比', '齒圈齒數 ÷ 小齒輪齒數'], ['r-stn', '起動時馬達轉速', '起動轉速 × 減速比'], ['r-tdrag', '曲軸拖曳扭矩（估計值）', '壓縮＋摩擦，冷車變大']])}
    ${fx('ω<sub>馬達</sub> = (V − I R) ÷ k，I = T<sub>拖</sub> ÷ (i k)', 'c-cr2')}
    ${gloss([['V', '電瓶端電壓（V）：本頁以 12 V 系統計算，充飽約 12.6 V。同系列 25R 起為 24 V 電起動（Koneviesti），教具的兩顆 12 V 電瓶可能串聯成 24 V（推測，教具看不到配線）。'], ['R', '電瓶內阻＋電纜＋馬達的總電阻 0.025 Ω（估計值）；起動時電流上百安培，壓降很可觀。'], ['k', '起動馬達常數 0.05 V·s/rad（＝ N·m/A，估計值）。'], ['T<sub>拖</sub>', '曲軸拖曳扭矩：20 °C 時 70 N·m，每冷 1 °C 增加 2.5%（估計值）。'], ['i', '飛輪齒圈 120 齒 ÷ 小齒輪 10 齒 = 12（估計值）。'], ['著火轉速', '柴油引擎轉速太低時，壓縮的空氣在汽缸壁漏熱、漏氣，溫度到不了自燃點；本頁取最低 110 rpm（估計值）。']])}
    <ul class="simple small"><li>馬達外殼內側是磁極（pole shoe），上面繞著磁場線圈（field coil）。中間會轉的是電樞（armature），槽裡嵌著銅繞組。電流從碳刷（brush）進到後端的整流子（commutator），方向一直切換，電樞才會持續轉。</li><li>上面那個小圓筒是電磁開關（solenoid），推出小齒輪和接通大電流都由它來做。</li><li>電瓶在低溫時內阻也會變大，電壓掉得更多，冬天就更難發動。本頁只算了機油變黏這一項。</li><li>很多柴油引擎會加預熱塞（glow plug）或進氣加熱器幫冷車發動。預燃室的表面積大、散熱快，更需要它。311R 有沒有裝、裝在哪裡待查，教具上沒看到，3D 也沒畫。</li>
      <li>起動馬達的剖面是示意比例。實機多半是 4 極的直流串激馬達（series-wound DC motor），撥叉和單向離合器（overrunning clutch）照一般 Bosch／Marelli 的形式畫（推測）。</li>
      <li>教具上這個位置裝的是一顆灰色的單相減速馬達（Bonfiglioli），用來帶著引擎慢慢轉，方便觀察。3D 畫的是原廠形式的起動馬達，外形和塗裝是推測。</li></ul>
    ${src(A('https://www.koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-25-r', 'Koneviesti：Fiat 25 R（24 V 電起動）'), '電系電壓、馬達與拖曳扭矩參數為估計值')}` },
  { t: '離合器', e: 'Dry Friction Clutch', s: '離合器', get shot() { return TRB.shot(6) || [[-3.2, 0.6, 8.2], [-6.4, -2.5, 0]]; }, html: () => `
    ${labBox(TRB.html(6))}
    ${fx('T<sub>c</sub> = μ F n r<sub>m</sub> × k(踏板)', 'c-tc')}
    ${gloss([['μ', '摩擦係數（friction coefficient）：本機設 0.3（估計值）。'], ['F', '壓緊力（clamp force，N）：9 支彈簧合計，預設 3,500 N（估計值）。'], ['n', '摩擦面數：單片兩面，n = 2。'], ['r<sub>m</sub>', '摩擦片平均半徑（mean radius，m）：0.10 m（估計值）。'], ['k', '壓緊力剩下的比例：自由行程 15% 內為 1，15–55% 線性降到 0（估計值）。'], ['槓桿比', '踏板到壓板約 25 : 1；踏板總行程 140 mm（估計值）。3D 中的位移放大顯示。']])}
    <ul class="simple small"><li>教具的離合器殼沒有打開，裡面照同年代的做法畫：一片乾式摩擦片、9 支螺旋彈簧、三支分離槓桿（推測）。</li><li>駕駛模式按住 <kbd>Shift</kbd>，也是踩這片踏板。</li><li>同系列 312R 的 PTO 可以選「540 rpm」或「隨車速」（Koneviesti）。本頁只畫行走用的一片離合器（推測，待查教具）。</li></ul>
    ${src(SRC.kv, 'Bosch Automotive Handbook（乾式離合器摩擦係數、構造）', '離合器尺寸、壓緊力、槓桿比為估計值')}` },
  { t: '變速箱', e: 'Gearbox & Synchronizer', s: '變速箱', get shot() { return TRB.shot(7) || [[-7.4, 3.2, 8.8], [-8.6, -2.8, 0]]; }, html: () => `
    ${labBox(TRB.html(7))}
    ${fx('i<sub>總</sub> = k<sub>副變速</sub> × g<sub>主變速</sub> × 4 × 6', 'c-ig')}
    ${gloss([['k', '副變速比（range ratio）：高速段 25 ÷ 51 ≈ 0.49、低速段 51 ÷ 30 = 1.70（副軸齒輪 ÷ 輸入軸齒輪的齒數，推測）。'], ['g', '主變速比：1 檔 56 ÷ 12 ≈ 4.67、2 檔 40 ÷ 13 ≈ 3.08、3 檔 51 ÷ 25 = 2.04、倒檔 37 ÷ 12 ≈ 3.08（主軸齒輪 ÷ 副軸齒輪的齒數，推測；倒檔惰輪 22 齒只改轉向，不改比值）。'], ['4 × 6', '盤形齒輪 4 : 1、最終減速 6 : 1（3.3、3.4）。'], ['η', '從引擎到後輪的總效率 0.85（估計值），圖中平均分給四級。']])}
    <ul class="simple small"><li>教具推測沒有同步器，換檔要先停車，或踩兩次離合器。3D 只有 2、3 檔畫成有同步器的樣子，零件見<a href="#gearbox" data-goto="gearbox:2">同步器的換檔過程</a>。</li><li>311R 的齒輪怎麼排，查不到資料，「3 速乘高低段」是照同年代小型曳引機的常見做法推測。齒輪比從車速反推：後輪半徑用 0.62 m（外徑 1,245 mm 的一半），額定 2,200 rpm 時 1 檔約 2.7 km/h、6 檔約 21.4 km/h，相鄰兩檔差約 1.5 倍（估計值）。輪胎受壓以後的滾動半徑會再小幾個百分點（估計值），沒有算進去。駕駛模式也可以按 1–6、R 換檔。</li></ul>
    ${src(SRC.kv, SRC.ml, '齒輪比、總效率與附著係數為估計值')}` },
  { t: '差速器', e: 'Bevel Differential', s: '差速器', get shot() { return trc.shot(8) || [[-8.9, -0.75, 3.7], [-11.6, -2.4, 0]]; }, html: () => `
    ${labBox(trc.html(8))}
    ${res([['r-wl', '左（內）後輪轉速', 'v<sub>左</sub> ÷ r'], ['r-wr', '右（外）後輪轉速', 'v<sub>右</sub> ÷ r'], ['r-wc', '差速器殼轉速', '兩者平均 × 最終減速比']])}
    <div class="adv-only">${gloss([['v<sub>左</sub>, v<sub>右</sub>', 'v (R ∓ B/2) ÷ R：R 為後軸中心的轉彎半徑，B 為後輪距 ' + fmt(B_REAR, 2) + ' m（輪胎中心，估計值；Fiat 640 可調 1.30–1.99 m）。'], ['z<sub>側</sub>, z<sub>星</sub>', '半軸齒輪 14 齒、行星小齒輪 10 齒（教學模型，估計值）。'], ['差速鎖', '差速鎖（differential lock）在右半軸上（推測），見 ' + gl(12, '5.2') + '。']])}</div>
    <ul class="simple small"><li>動力走的路：主軸小齒輪 → 盤形齒輪（減速 ${DT.BEVEL} : 1）→ 差速器殼 → 十字軸與行星小齒輪 → 左右半軸齒輪 → 半軸 → 煞車鼓 → 最終減速（${gl(9, '3.4')}）。</li><li>差速器殼由兩個錐形滾子軸承（tapered roller bearing）撐在後橋殼裡。錐齒輪會把軸往旁邊推，小齒輪軸也要兩個軸承才撐得住。</li><li>駕駛模式按 <kbd>Q</kbd> 或 <kbd>E</kbd> 只煞一邊的後輪，也要靠差速器：被煞住那側變慢，另一側變快，車子就在原地小半徑迴轉。</li>
      <li>311R 的差速器找不到公開圖面。本頁照同年代小型曳引機的常見做法，用兩個行星小齒輪和直齒錐齒輪，盤形齒輪畫在左側（推測）。</li></ul>
    ${src(A('https://en.wikipedia.org/wiki/Differential_(mechanical_device)', 'Wikipedia：Differential (mechanical device)') + '（兩側扭矩相等、殼速為兩輪平均）', 'C. E. Goering, D. W. Hansen, <i>Engine and Tractor Power</i>, 4th ed., ASABE, 2004（曳引機傳動、差速器與差速鎖）', '盤形齒輪減速比與齒數為教學模型的估計值')}` },
  { t: '最終減速與煞車', e: 'Spur-Gear Final Drive & Drum Brakes', s: '輪邊', get shot() { return trc.shot(9) || [[-8.4, 1.4, 12.6], [-12.2, -2.4, 2.3]]; }, html: () => `
    ${labBox(trc.html(9))}
    ${res([['r-bkF', '地面煞車力（估計值）', 'Σ T<sub>鼓</sub> i<sub>最終</sub> ÷ r<sub>輪</sub>，上限 μ W<sub>後</sub>'], ['r-bkS', '每片蹄的推力（估計值）', 'F<sub>腳</sub> × 踏板比 × 凸輪比 × η'], ['r-ipl', '最終減速比', fmt(DT.R_BULL, 2) + ' ÷ ' + fmt(DT.R_FP, 2)]])}
    ${fx('T<sub>鼓</sub> = C · F<sub>蹄</sub> · r<sub>鼓</sub>', 'c-bk')}
    ${fx('i<sub>最終</sub> = z<sub>大齒圈</sub> ÷ z<sub>小齒輪</sub>', 'c-pl')}
    ${gloss([['踏板比', '踏板長臂 0.48 m ÷ 下方短臂 0.05 m ≈ 9.6（由模型比例估計）。'], ['凸輪比', '凸輪臂把拉桿力轉成每片蹄下端的推力，約 1.3 倍（估計值）；連桿效率 0.8。'], ['C', '制動因數（brake factor）：摩擦力是推力的幾倍。摩擦係數 0.35 時兩片蹄合計約 2.1（估計值），算法見<a href="#brake" data-goto="brake:2">領蹄與從蹄</a>。'], ['r<sub>鼓</sub>', '煞車鼓內半徑 0.085 m（由模型量得，估計值；鼓的外形、散熱肋、底板與彈簧為推測）。煞車裝在半軸上，力矩還要乘最終減速比 6 才到車輪，所以小煞車就夠力。'], ['S 形凸輪', '凸輪轉角 0–30°（示意）；蹄片下端外移約 6 mm（估計值）就碰到鼓。'], ['z', `齒數；同模數時和節圓半徑成正比：大齒圈 ${fmt(DT.R_BULL, 2)}、小齒輪 ${fmt(DT.R_FP, 2)}（場景單位）。`], ['中心距', `小齒輪與大齒圈中心距 ${fmt(DT.R_FP + DT.R_BULL, 2)} 單位（約 ${fmt((DT.R_FP + DT.R_BULL) * UNIT * 100)} cm，估計值）。下垂式殼體：小齒輪比輪軸高約 ${fmt(DT.DROP * UNIT * 100)} cm（教具影片）。實車半軸水平、整個後橋殼比車輪中心高；本頁模型的後橋殼沿用原模型、沒有空間抬高，改成半軸往外微微上斜約 ${fmt(DT.TILT / Math.PI * 180)}° 做出高低差（示意）。`], ['η', '傳動效率 0.85（估計值）。'], ['T<sub>e</sub>', `引擎扭矩：最大 ${ENG.Tmax} N·m、額定點 ${fmt(Trated)} N·m（2.1）。`]])}
    <ul class="simple small"><li>包著半軸的綠色錐形管叫喇叭管（axle trumpet），末端往下垂的殼體（drop housing）裝大齒圈，車輪鎖在最外面的輪軸凸緣（axle flange）上。教具右側的煞車蓋也拆了，看得到煞車鼓。</li><li>後輪的抓地力大約 6.3 kN（μ W<sub>後</sub>）。煞車力超過它，輪胎就鎖死滑行，再用力踩也不會停得更快。</li><li>蹄片怎麼把自己拉緊見<a href="#brake" data-goto="brake:2">鼓式煞車</a>，磨耗與間隙見<a href="#brake" data-goto="brake:3">間隙</a>，和汽車油壓碟煞的比較見<a href="#brake" data-goto="brake:5">踏板到車輪的力</a>。</li><li>同系列 312R 用鼓式煞車（Koneviesti）。凸輪、錨銷和回位彈簧照一般機械式鼓煞畫（推測，311R 內構待查教具）。</li>
      <li>前輪沒有煞車。下坡拖重物時要掛低檔，靠引擎拖住。</li></ul>
    ${src(SRC.kv + '（煞車形式）', 'C. E. Goering, D. W. Hansen, <i>Engine and Tractor Power</i>, 4th ed., ASABE, 2004（最終減速與煞車位置）', A('https://en.wikipedia.org/wiki/Drum_brake', 'Wikipedia：Drum brake') + '（領蹄、從蹄、S 形凸輪）', '踏板、凸輪、鼓的尺寸與係數為估計值')}
` },
  { t: '油缸與舉升臂', e: 'Lift Cylinder, Rockshaft & Lift Arms', s: '油缸', get shot() { return (TRD && TRD.shot(10)) || [[-26, 4, 15], [-15.0, -1.8, 0]]; }, html: () => `
    ${labBox(TRD.html(10))}
    <div class="adv-only">${res([['r-hcap', '下拉桿末端舉升能力（估計值）', 'p<sub>max</sub> A s η<sub>m</sub> ÷ (g h)'], ['r-ht', '全行程舉升時間（估計值）', 'A s ÷ 泵流量']])}<p class="small">舉升能力隨高度改變（曲線形狀依 3D 連桿，示意）：橘線是抬得動的重量，灰線是農具，藍線是目前位置。</p><canvas class="trd-fig" id="trd-cap" aria-label="舉升能力與舉升位置"></canvas></div>
    ${fx('F = p A', 'c-hy')}
    ${gloss([['p', '油壓（pressure，bar）；釋壓閥（relief valve）原廠 150 bar（Koneviesti），超過就洩回油箱保護系統。'], ['A, s', '活塞面積與行程：缸徑 B = 60 mm、行程 s = 135 mm（估計值，讓舉升能力接近 312R 的 800 kg），油缸容積約 0.38 L。'], ['V<sub>泵</sub>, η<sub>v</sub>', '齒輪泵排量 8.3 cm³/轉（估計值，由 312R 泵流量 16.5 L/min @ 2,200 rpm 反推）；容積效率 0.9（估計值）。額定轉速全行程約 1.4 s，怠速約 4 s。'], ['h, η<sub>m</sub>', '下拉桿末端行程約 0.65 m、連桿機械效率 0.9（估計值）。油缸做的功 p A s 等於把農具抬高 h 的功，所以結果卡用平均值；實際的力隨舉升臂角度改變（小步 2 的小圖：能力 = p<sub>max</sub> A η<sub>m</sub> × 活塞位移 ÷ 末端升高，形狀取 3D 連桿、平均值對到 s ÷ h，示意）。3D 油缸為示意比例（缸徑畫得比計算用的 60 mm 大）；曲柄（0.11 m）、舉升臂（0.29 m）與活塞行程（約 65 mm）是示意比例。'], ['實車', '舉升能力 800 kg（312R，Koneviesti；311R 推測相近）。']])}
    ${src(SRC.kv + '（312R：16.5 L/min、150 bar、800 kg、機械式控制）', '缸徑、槓桿尺寸為估計值')}` },
  { t: '轉向機構', e: 'Steering Linkage', s: '轉向', get shot() { return SP.shot(11) || [[4.5, -0.8, -10], [-3.2, -2.4, -1.2]]; }, html: () => `
    ${labBox(SP.html(11))}
    
    ${fx('cot δ<sub>外</sub> − cot δ<sub>內</sub> = B<sub>主銷</sub> ÷ L', 'c-ack')}
    ${fx('前輪角 ≈ 方向盤角 ÷ 18；轉彎半徑 R = L ÷ tan δ', 'c-sp11')}
    ${gloss([['L', '軸距（wheelbase，m）：1.95（由 3D 模型量得；312R 實車 1.78 m，Koneviesti）。'], ['B<sub>主銷</sub>', '主銷距（kingpin spacing，m）：1.32（由模型量得，估計值）。'], ['減速比', '轉向機減速比（steering ratio）：單線蝸桿帶 18 齒的扇形齒，方向盤轉一圈、搖臂擺 20°，所以是 18:1；前輪最大轉角 38°（估計值），方向盤轉約 1.8～1.9 圈打到底。搖臂到前輪之間的連桿不是等比，所以前輪角只是約等於方向盤角 ÷ 18。'], ['蝸桿與扇形齒', '教具轉向機開窗看得到粗螺紋蝸桿；嚙合件是扇形齒或滾輪看不到（推測為扇形齒）。'], ['關節點', '各連桿的關節位置由模型零件外框估計，實際尺寸待量測教具。']])}
    <ul class="simple small"><li>力傳過去的順序：方向盤 → 轉向柱 → 轉向機（steering box）→ 轉向搖臂（pitman arm）→ 直拉桿 → 中央轉向臂（bell crank）→ 左右橫拉桿 → 轉向節。</li><li>每支拉桿的兩端都是球頭（ball joint），可以擺也可以轉。</li><li>前輪裝在轉向節（steering knuckle）上，繞著直立的主銷（kingpin）轉。主銷上端有黃油嘴，要定期打黃油。</li><li>同系列 312R 是人力轉向（Koneviesti），311R 推測相同。</li></ul>
    ${src(SRC.tdm, SRC.kv, A('https://en.wikipedia.org/wiki/Ackermann_steering_geometry', 'Wikipedia：Ackermann steering geometry'), A('https://en.wikipedia.org/wiki/Steering#Worm_and_sector', 'Wikipedia：Steering（worm and sector）'), A('https://en.wikipedia.org/wiki/Kingpin_(automotive_part)', 'Wikipedia：Kingpin'), '連桿尺寸與減速比為估計值')}` },
  { t: '踏板、煞車連桿與差速鎖', e: 'Pedals, Brake Linkage & Differential Lock', s: '踏板', get shot() { return SP.shot(12) || [[-3.5, -0.2, 10.5], [-9.2, -2.6, 0.4]]; }, html: () => `
    ${labBox(SP.html(12))}
    
    ${fx('F<sub>放開</sub> = 2 μ<sub>左</sub> N，F<sub>鎖上</sub> = (μ<sub>左</sub> + μ<sub>右</sub>) N', 'c-dl')}
    ${fx('拉桿力 = 腳踩力 × 0.48 ÷ 0.05 × 效率；單邊煞車迴轉半徑 ≈ 後輪距 ÷ 2', 'c-sp12')}
    ${gloss([['N', '每個後輪的荷重（N）：1,420 kg × 9.81 × 65% ÷ 2（重量用 312R 數據，估計值）。'], ['μ', '附著係數：硬地 0.7、濕草約 0.3、爛泥 0.1–0.2（估計值）。這是滑轉約一成時用得到的值，所以比 6.1 的最大牽引係數（硬地 0.85、濕泥 0.4）小。'], ['踏板比', '踏板比（pedal ratio）：長臂 0.48 m、短臂 0.05 m（由模型比例估計），約 9.6 倍，連桿效率 0.8（估計值）。'], ['煞車凸輪', '連桿轉動煞車凸輪，把兩片蹄片撐開壓住鼓（3.4）。'], ['連接片', '連接片（interlock plate）：掛在左踏板上的扁鐵，扣上後兩片踏板一起動。'], ['手油門', '手油門（hand throttle）設定調速器目標轉速 750–2,200 rpm（312R）。'], ['迴轉半徑', '後輪距 1.75 m（估計值）；煞住內側後輪時車子繞該輪轉，後軸中心半徑約 0.87 m。']])}
    <ul class="simple small"><li>鎖著差速鎖轉彎，內外輪被迫同速，輪胎會在地上刮，方向盤也會很重。</li><li>只煞住打滑的那一側（3.4）也有用，差速器會把扭矩送到另一側，效果和差速鎖差不多。</li><li>左腳那片是離合器踏板，看 ${gl(6, '3.1')}。</li><li>兩片煞車踏板都在右邊，左煞車的拉力要經變速箱下面的橫軸傳到左側。</li><li>差速鎖踏鈕的位置從教具照片推測，311R 原廠的操作方式待確認。</li></ul>
    ${src(SRC.kv, A('https://en.wikipedia.org/wiki/Locking_differential', 'Wikipedia：Locking differential'), '附著係數、踏板比與荷重分配為估計值')}` },
  // ---- 以下是新加的節（序號 13–18；節號見 js/core/chapters.js：1.1、1.2、3.6、4.1、4.3、6.1） ----
  { t: '認識曳引機：用途與歷史', e: 'What Is a Tractor', s: '認識', shot: [[8.6, 7.4, 31.5], [-7.6, -2.2, 0]], html: () => `
    ${exH('13.0', `<div class="tr-outs">${labSeg('out', [['tow', '牽引'], ['pto', '動力輸出軸'], ['lift', '液壓舉升']])}
      <figure class="tr-out" data-k="tow" hidden><img src="img/photos/tractor/drawbar.jpg" alt="教具車尾：弧形擺動架上的牽引桿，桿上一排孔可左右調整掛點" loading="lazy">
        <figcaption><b>牽引桿</b>（drawbar）<span>車尾這片弧形架子上有一排孔，犁和拖車就掛在孔上。換一個孔，農具會偏左或偏右一點。</span>
        <span class="tr-path">引擎 → 離合器 → 變速箱 → 差速器 → 最終減速 → 後輪</span><span class="go">${gl(6, '3 傳動')}${gl(18, '6.1 車輪與輪胎')}</span></figcaption></figure>
      <figure class="tr-out" data-k="pto" hidden><img src="img/photos/tractor/pto.jpg" alt="教具車尾的動力輸出軸：銀色六齒花鍵軸頭" loading="lazy">
        <figcaption><b>動力輸出軸</b>（power take-off, PTO）<span>車尾伸出來、帶六條齒的那根軸。旋耕機和割草機的傳動軸套上去，由引擎直接帶著轉，標準轉速 540 rpm。</span>
        <span class="tr-path">引擎 → PTO 傳動軸 → 減速齒輪 → 車尾輸出軸</span><span class="go">${gl(15, '3.6 PTO 動力輸出')}</span></figcaption></figure>
      <figure class="tr-out" data-k="lift" hidden><img src="img/photos/tractor/hitch.jpg" alt="教具車尾的舉升臂與下拉桿（三點懸吊）" loading="lazy">
        <figcaption><b>液壓舉升與三點懸吊</b>（three-point hitch）<span>農具掛在兩支下拉桿和一支上拉桿上。油缸推動舉升臂，整組就抬起來了。</span>
        <span class="tr-path">引擎 → 液壓泵 → 控制閥 → 油缸 → 舉升臂 → 下拉桿</span><span class="go">${gl(16, '4.1 液壓泵')}${gl(10, '4.2 油缸')}${gl(17, '4.3 三點懸吊')}</span></figcaption></figure>
    </div>`)}
    <p class="small muted">照片是實驗室的教具，2026-11-25 拍攝。曳引機怎麼從蒸汽牽引車演變過來，看下面的「更多」。</p>
    <ul class="note" style="list-style:none;padding:0"><li><h4>發展簡史</h4>
    <ol class="tl tl-pic">
      <li><figure>${TLP.froelich.img}</figure><b>1892</b><span>John Froelich 在美國愛荷華州做出早期的實用汽油曳引機。在那之前，農場用的是笨重的蒸汽牽引車。</span>${TLP.froelich.cr}</li>
      <li><figure>${TLP.fordson.img}</figure><b>1917</b><span>Ford 開始大量生產 Fordson。它沒有車架，引擎、變速箱和後橋的殼體鎖在一起，直接撐住整台車。價格跟著大降，1923 年約占美國市場 77%。照片是修復過的 Model F。</span>${TLP.fordson.cr}</li>
      <li><figure>${TLP.fiat.img}</figure><b>1918</b><span>Fiat 的第一台曳引機 702 上市，30 hp。1932 年生產線搬到義大利的 Modena。</span>${TLP.fiat.cr}</li>
      <li><figure>${TLP.hitch.img}</figure><b>1926–1939</b><span>Harry Ferguson 發展出三點懸吊和牽引力控制（draft control），1939 年用在 Ford-Ferguson 9N 上。專利到期以後，各家都照著做，成了業界標準（${gl(17, '4.3')}）。照片是 1941 年的 9N。</span>${TLP.hitch.cr}</li>
      <li><figure>${TLP.lambo.img}</figure><b>1948</b><span>Ferruccio Lamborghini 在義大利 Cento 開了曳引機公司 Lamborghini Trattori，跑車公司是 1963 年才另外成立的。照片是 1956 年的早期機型 DL25。</span>${TLP.lambo.cr}</li>
      <li><figure><img src="img/photos/tractor/full-front.jpg" alt="實驗室的 Fiat 311R 教具正面" loading="lazy"></figure><b>1950 年代後期</b><span>Fiat 在 Modena 生產小型的 311R，約 30 hp，排在 25R 和 312R 中間。實驗室的教具是這一型（${gl(0, '1.2 本機')}）。</span><small class="tl-cr">照片：本站實驗室教具（2026-11-25 拍攝）</small></li>
      <li><figure>${TLP.rops.img}</figure><b>現在</b><span>新的曳引機都配防翻架（roll-over protective structure, ROPS）和安全帶。在美國，翻車是農場最致命的一種事故，兩樣一起用，估計可以避免 99% 的翻車死亡或重傷（${WK.psu}）。照片裡座椅後面那支可以折下來的架子，就是防翻架。</span>${TLP.rops.cr}</li></ol></li></ul>
    <ul class="simple small"><li>曳引機的英文 tractor 來自拉丁文 trahere，意思是「拉」。</li><li>歷史照片取自 Wikimedia Commons（公有領域或 CC 授權），直接載入原站縮圖。拍的是同型的保存車，和文中提到的不是同一台。</li>
      <li>Fiat Trattori 的 Wikipedia 頁面另外寫公司在 1919 年成立。311R 的生產年份找不到原廠資料，「1950 年代後期」是從二手車的登記年份（1959、1960 年）推測的。</li></ul>
    ${src(WK.tr, WK.fiat, WK.tph, WK.n9, WK.lt, WK.psu, SRC.ad311, SRC.kv3)}` },
  // 序號 14：舊 1.2「尺寸、座標與規格」已刪除（使用者 12/02），不在目錄裡；go()／takeLink 把舊連結 machinery:14 轉到 1.1（序號 13）。保留這一格只為了不改動後面的序號。
  { t: '尺寸、座標與規格', e: 'Dimensions, Vehicle Axes & Specifications', s: '尺寸', removed: true, shot: [[-2, 7, -40], [-8, -3, 0]], html: () => '' },
  { t: 'PTO 動力輸出', e: 'Power Take-Off', s: 'PTO', get shot() { return trc.shot(15) || [[-7, 3, 19], [-11, -2.8, 0.5]]; }, html: () => `
    ${labBox(trc.html(15))}
    ${res([['r-ptoStd', '標準 540 rpm 需要的引擎轉速', '540 × 3.65'], ['r-ptoTe', '引擎需要的扭矩', 'P ÷ (η ω<sub>引擎</sub>)'], ['r-ptoTau', '花鍵軸剪應力（估計值）', '16 T ÷ (π d³)']])}
    ${fx('T<sub>PTO</sub> = P ÷ ω<sub>PTO</sub>，ω = 2π n ÷ 60', 'c-pto')}
    ${gloss([['3.65', 'PTO 總減速比：前對齒輪 36 : 36（1 : 1）、後對 20 : 73，73 ÷ 20 = 3.65；引擎 1,970 rpm 時 PTO 約 540 rpm。311R 原廠齒數未查到，齒數為推測、減速比為估計值。'], ['540', '國際標準 ISO 500（美國原為 ASAE S203，ASABE 後來採用 ISO 500）：Type 1 是 6 齒直花鍵、直徑 1-3/8 吋（約 35 mm）、540 rpm；大馬力車另有 Type 2（1-3/8 吋、21 齒漸開線花鍵、1,000 rpm）與 Type 3（1-3/4 吋、20 齒、1,000 rpm）。540 rpm 源自 1927 年美國 ASAE 的第一個 PTO 標準（536 ± 10 rpm）（' + WK.pto + '、' + WK.ptot + '）。'], ['P', '農具吸收功率（kW）：旋耕機約 12 kW、割草機約 6 kW（估計值，同駕駛模式）。'], ['η', 'PTO 齒輪效率 0.9（估計值）。'], ['τ', '剪應力（shear stress，MPa）：實心圓軸 τ = 16 T ÷ (π d³)，d 取花鍵小徑附近 34.9 mm（簡化）；一般合金鋼可承受數百 MPa。']])}
    <ul class="simple small"><li>手油門開到 2,200 rpm 時，PTO 會到約 600 rpm，旋耕刀和割草刀就超速了。</li>
      <li>同系列 312R 的 PTO 有「540 rpm」和「隨車速（ground speed）」兩種模式（Koneviesti）。隨車速的那種從變速箱後面接出來，車子走多快，農具就轉多快。本頁只做 540 rpm。</li>
      <li>下車之前先分離 PTO、熄火。輸出軸上方的護罩（master shield）教具沒有裝，3D 的橘色護罩是示意（ISO 500-1）。</li>
      <li>比較新的曳引機改用濕式多片離合器（independent PTO），農具有負載時也能接合。311R 推測是撥爪式。</li></ul>
    ${src(SRC.kv + '（312R：540／隨車速）', '540 rpm 對應的引擎轉速 1,970 rpm 為本頁設定（311R 原廠值未查到，估計值）', WK.pto + '（ISO 500 各型）', WK.ptot, 'ISO 500-1:2014, <i>Agricultural tractors — Rear-mounted power take-off</i>（輸出軸位置與安全護罩）','農具功率與應力為估計值')}` },
  { t: '液壓泵與控制閥', e: 'Gear Pump & Control Valve', s: '泵與閥', get shot() { return (TRD && TRD.shot(16)) || [[-7.6, 1.4, 18.5], [-7.6, -2.2, 0.8]]; }, html: () => `
    ${labBox(TRD.html(16))}
    <div class="adv-only">${res([['r-vW', '液壓功率', 'p Q']])}</div>
    ${fx('P<sub>液壓</sub> = p Q', 'c-vW')}
    ${gloss([['V<sub>泵</sub>', '齒輪泵排量 8.3 cm³/轉（估計值，由 312R 的 16.5 L/min @ 2,200 rpm 反推）。'], ['η<sub>v</sub>', '容積效率 0.9（估計值）：齒輪與殼之間有少量內漏。'], ['p', '泵出口壓力（pressure，bar）：中立時約 5 bar（估計值）；舉升 300 kg 示意農具時約數十 bar；上限是釋壓閥的 150 bar（原廠）。'], ['位置控制', '位置控制（position control）：控制桿的位置對應舉升臂的高度，舉升臂轉動經回饋連桿把滑閥推回中立。同年代曳引機多半還有牽引力控制（draft control，依上拉桿受力自動調整耕深，源自 Ferguson 系統，' + WK.n9 + '）。312R 的舉升控制 Koneviesti 只寫「機械式」；311R 是否有牽引力控制查無（推測只有位置控制，待查教具）。']])}
    <ul class="simple small"><li>泵裝在引擎右前方、正時齒輪室前面，由正時齒輪帶動（推測，依原模型與教具油管走向）。兩支油管沿油底殼右側往後，在煞車踏板前面往上，再貼著變速箱右壁接到舉升器。</li><li>舉升器殼、變速箱和後橋共用同一池油。控制閥放掉的油直接流進殼裡，再被泵吸回去。</li><li>引擎熄火時泵不轉，農具抬不起來，但是還放得下去。</li><li>這台推測是開中心式（open center）。大型曳引機多半用負載感應式（load sensing），需要多少油才送多少。</li></ul>
    ${src(SRC.kv + '（312R：16.5 L/min、150 bar、機械式控制、舉升 800 kg）', '排量、效率、中立壓力與開中心式為估計值或推測', '3D 的齒輪泵剖面（齒數、大小）、控制閥（三位滑閥、在油缸上方）與釋壓閥（鋼珠＋彈簧）的形式與位置查無 311R 資料，為同年代機械式舉升器常見構造的示意（推測）')}` },
  { t: '三點懸吊與農具', e: 'Three-Point Hitch & Implements', s: '三點', get shot() { return (TRD && TRD.shot(17)) || [[-33, 6, -14], [-18.5, -2.5, 0.5]]; }, html: () => `
    ${labBox(TRD.html(17))}
    <div class="adv-only"><table class="steps"><tr><th>ISO 730</th><th>Category 1</th><th>Category 2</th></tr><tr><td>功率</td><td>15–34 kW</td><td>30–75 kW</td></tr><tr><td>上拉桿銷</td><td>19 mm</td><td>25 mm</td></tr><tr><td>下拉桿銷</td><td>22 mm</td><td>29 mm</td></tr><tr><td>下掛點間距</td><td>710 mm</td><td>860 mm</td></tr></table>${res([['r-hkF', '前軸荷重', 'N<sub>前0</sub> − m g d ÷ L'], ['r-hkR', '後軸荷重', '總重 − N<sub>前</sub>'], ['r-hkB', '保持 20% 需要的前配重（估計值）', '配重在前軸前方 0.6 m']])}</div>
    ${fx('N<sub>前</sub> = N<sub>前0</sub> − m<sub>農具</sub> g d ÷ L', 'c-hk')}
    ${gloss([['N<sub>前0</sub>', '不掛農具時的前軸荷重（N）：1,420 kg × 9.81 × 35%（估計值）。'], ['d', '農具重心到後軸的水平距離（m）：犁與旋耕機約 1.0–1.5 m（估計值）。以後輪接地點為支點，農具像蹺蹺板一樣把車頭抬輕。'], ['L', '軸距 1.95 m（模型量得）。'], ['20%', '經驗值：前軸荷重少於總重約 20% 時，前輪抓不住地，轉向與煞車都不可靠。']])}
    <ul class="simple small"><li>兩支下拉桿和後輪之間拉著限位鏈（check chain）。下田時放鬆一點，農具可以左右晃，開在路上要拉緊，不然會甩過來打到後輪。</li><li>犁被土往後拉的時候，連桿會把這股力變成往下壓後輪的力，輪子抓得更緊，等於不用錢的配重（${WK.tph}）。車子也比較不容易往後翻（推測，依同一幾何）。</li>
      <li>ISO 730 按曳引機功率分成 Category 1–4，小型車另外有 Category 0（${WK.tph}）。</li>
      <li>同系列 312R 的懸吊是 Category I（TractorData），約 30 hp（22 kW）也落在 Category 1 的範圍裡。311R 推測相同，要量教具的銷徑才能確定。</li></ul>
    ${src(WK.tph + '（類別、功率與銷徑、下掛點間距、Ferguson、牽引力控制）', SRC.tdm + '（312R：Category I）', SRC.kv + '（312R 舉升控制「機械式」；Control Matic 牽引力控制只列在 513R）', '農具質量、重心距離與前軸比例為估計值；位置控制／牽引力控制小圖為示意模型（比阻力 35 kPa、耕深 18 cm、雙鏵犁，同駕駛模式）')}` },
  // 12/23：6.1 規格 → 打滑 → 配重；6.2 輪距 → 斜坡（tr-trf.js）；鏡頭依目前小步（TY.shot）
  { t: '車輪與輪胎', e: 'Wheels, Tyres & Ballast', s: '輪胎', get shot() { return TY.shot(); }, html: () => `
    ${labBox(TY.html(18))}
    <div class="adv-only">${res([['r-slN', '後輪荷重（估計值）', ''], ['r-slTE', '牽引效率（估計值）', '']])}</div>
    ${fx('s = 1 − v ÷ (ω r)；F = μ<sub>max</sub>(1 − e<sup>−k s</sup>) N<sub>後</sub> − c<sub>rr</sub> W', 'c-sl')}
    ${fx('牽引效率 TE = F (1 − s) ÷ [μ<sub>max</sub>(1 − e<sup>−k s</sup>) N<sub>後</sub>]', 'c-ty-sl')}
    ${fx('配重 = 2 × 灌水量 ＋ 2 × 片數 × 45 kg', 'c-ty-w')}
    ${gloss([['s', '滑轉率（wheel slip）= 1 − 實際車速 ÷ 輪周速度。'], ['μ<sub>max</sub>, k', '最大牽引係數與曲線斜率：硬地 0.85／18、耕地 0.65／12、濕泥 0.4／8（估計值；曲線形狀參考 Brixius 牽引方程式的趨勢）。'], ['c<sub>rr</sub>', '滾動阻力係數（rolling resistance）：硬地 0.03、耕地 0.08、濕泥 0.15（估計值），成因見<a href="#tyre" data-goto="tyre:3">下陷與滾動阻力</a>。'], ['N<sub>後</sub>', '後輪荷重（N）：車重 1,420 kg 的 65%（估計值）加後輪配重。'], ['灌水量', '每個後胎灌到氣嘴高度（約胎內容積 75%）：水加氯化鈣約 135 kg（Trelleborg，同尺寸 320/85R28）。'], ['鑄鐵配重塊', '每片 45 kg（估計值），鎖在輪盤外側。'], ['下陷深度', '硬地 0.5、耕地 3、濕泥 8 cm（估計值）。'], ['外徑、胎寬', '12.4-28：約 1,245 × 315 mm；6.00-16：約 735 × 170 mm（農用胎規格表的典型值，各廠略不同）。']])}
    <ul class="simple small"><li>後輪是 12.4/11-28 斜交胎（312R，Koneviesti，311R 推測相同）。橘色輪盤（wheel disc）的中央用螺栓鎖在後軸的輪轂凸緣（hub flange）上，外圈焊在輪圈（rim）上。教具右側拆掉輪子，凸緣和螺栓孔都看得到（3.4）。</li>
      <li>前輪是 6.00-16（312R），只負責轉向，胎面的縱向肋紋（rib）讓它轉彎時不容易側滑。輪轂裝在轉向節的短軸上，裡面有錐形滾子軸承，外面蓋著灰色的輪轂蓋（hub cap）。教具前胎的胎側讀到「□.50-16」，可能是 5.50-16（TractorData 的 312R 標準胎也是 5.50-16、後 11.2/10-28），待確認。</li>
      <li>前軸只靠中央一個銷撐著，左右可以上下擺，田裡再不平，四個輪子也都踩得到地（5.1）。</li>
      <li>3D 的輪胎比實車大一點，後輪外徑約 1.35 m，實車約 1.25 m。車速、推力和煞車力一律用實車外徑的一半 0.62 m 計算。輪胎受壓以後，實際的滾動半徑會再小幾個百分點（估計值），這裡沒有算進去。</li>
      <li>灌水時把氣嘴轉到正上方，灌到氣嘴的高度就停，上面留一段空氣當彈簧（Trelleborg）。</li>
      <li>後胎的胎壓約 0.8–1.2 bar（典型值），開上路要打高一點，原因見<a href="#tyre" data-goto="tyre:0">接地面積與胎壓</a>。</li>
      <li>真的土槽試驗台把輪子固定在架上轉，讓下面的土以設定的速度移動，這樣就能控制滑轉率。本頁的土槽是示意。</li></ul>
    ${src(SRC.kv + '（312R 輪胎：前 6.00-16、後 12.4/11-28）', SRC.tdm + '（312R 輪距：前 1.31–1.91 m、後 1.19–1.89 m；標準胎 5.50-16／11.2/10-28）', A('https://www.trelleborg-tires.com/-/media/wheels-us/technical-info-us/trelleborgliquidballastingusa.pdf', 'Trelleborg：Liquid Ballasting（最多灌 75%、320/85R28 每胎 298 lb）'), SRC.asabe + '（牽引與滾動阻力的關係）', '附著、滾動阻力、下陷深度、配重塊重量為估計值')}
    ${REFS}` },
  { t: '輪距與斜坡', e: 'Track Width & Side Slope', s: '輪距', get shot() { return TY.shot(); }, html: () => `
    ${labBox(TY.html(19))}
    ${fx('會翻的坡度（只看兩個後輪）θ = atan[(B ÷ 2) ÷ h]', 'c-ty-tr')}
    ${gloss([['B', '後輪距（track width，m）：左右後輪中心的距離。'], ['h', '整車重心高度 0.85 m（估計值）。']])}
    <ul class="simple small"><li>前軸中間只用一個銷撐著，可以左右擺，車身往旁邊倒的時候幫不上忙，所以這裡只看兩個後輪。真的車重心在前後軸中間，實際能撐的坡度比這裡小一點。</li><li>新的曳引機都有防翻架和安全帶（${gl(13, '1.1')}），這台教具的年代還沒有。</li><li>斜坡那一步的小車是示意模型，尺寸照 12.4-28 的後輪和 1,420 kg 的車重做（312R，推測）。</li></ul>
    ${src(SRC.tdm + '（312R 輪距：前 1.31–1.91 m、後 1.19–1.89 m）', '重心高度、荷重分配為估計值')}` },
  { t: '出車前檢查：五油三水', e: 'Pre-Operation Check', s: '五油三水', get shot() { return TCK.shot(); }, html: () => `
    ${TCK.html()}
    <ul class="simple small"><li>五油是機油、齒輪油、煞車油、方向機油和燃油，三水是水箱水、電瓶水和雨刷水。現在汽車的情況見汽車頁。</li><li>除了油和水，也看輪胎有沒有割傷、螺絲有沒有鬆，三點懸吊的插銷有沒有插好。</li></ul>
    ${src('五油三水的說法：kingautos.net、今周刊（2018）', '齒輪油的檢查方式是照同年代曳引機的常見做法（推測），311R 的手冊沒有找到')}` },
];

// 共用控制（轉速、播放速度、引擎蓋與剖切）＋3D 操作（雙擊改旋轉中心、遮擋淡出）：12/10 起放在 3D 畫面左上「⚙ 顯示設定」浮動面板（mach-settings.js），不再夾在每一節的說明欄裡
function settingsHTML() {
  return `<div class="mset-g"><div class="mset-gh">動畫</div><div class="tr-ctl">${ctl('t-rpm', '引擎轉速（油門）', ENG.idle, ENG.rated, 10)}
    <div class="ctl-l">播放速度</div><div class="viz-row">${seg('t-sf', [['0', '暫停'], ['0.01', '1/100'], ['0.02', '1/50'], ['0.1', '1/10'], ['1', '實速']], ts.sf)}</div></div></div>
    <div class="mset-g"><div class="mset-gh">模型</div><div class="viz-row tr-tg"><label title="教具的引擎蓋平常掀起（鉸鏈在儀表板前緣）；取消勾選就蓋上，看實車外形"><input type="checkbox" id="t-hood" ${ts.hood ? '' : 'checked'}> 打開引擎蓋（教具展示）</label><label><input type="checkbox" id="t-cut" ${ts.cut ? 'checked' : ''}> 剖開右半邊</label><label><input type="checkbox" id="t-rr" ${ts.rr ? 'checked' : ''}> 拆下右後輪與擋泥板</label></div></div>
    <div class="mset-g"><div class="mset-gh">3D 操作</div><div class="viz-row tr-tg"><label title="雙擊（手機點兩下）零件，旋轉中心移到那個零件、鏡頭推近；按「重設視角」還原"><input type="checkbox" id="t-dbl" ${ORB && !ORB.dblOn ? '' : 'checked'}> 雙擊零件改旋轉中心</label><label title="旋轉中心在零件上時，鏡頭前擋住的零件變半透明"><input type="checkbox" id="t-fade" ${ORB && !ORB.fadeOn ? '' : 'checked'}> 遮擋淡出</label></div>
    <div class="ctl-l">駕駛模式畫質</div><div class="viz-row">${seg('t-q', [['auto', '自動'], ['high', '高'], ['low', '低']], QL ? QL.mode : 'auto')}</div>
    <p class="mset-note">雙擊引擎、變速箱等零件，畫面會繞著它旋轉；按右下「重設視角」回到整機。</p></div>`;
}
function bindSettings(body) {
  body.innerHTML = settingsHTML();
  const g = id => body.querySelector('#' + id);
  const rpm = g('t-rpm'); rpm.value = ts.target; rpm.addEventListener('input', () => { setThr(+rpm.value); });
  g('t-sf').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; ts.sf = +b.dataset.v; g('t-sf').querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  g('t-hood').addEventListener('change', e => { ts.hood = !e.target.checked; });   // ts.hood = 蓋上（12/03 Q1b：勾選框改成「打開引擎蓋」，預設勾選）
  g('t-cut').addEventListener('change', e => { ts.cut = e.target.checked; setCut(); });
  g('t-rr').addEventListener('change', e => { ts.rr = e.target.checked; });
  g('t-q').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; QL.setMode(b.dataset.v); g('t-q').querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  g('t-dbl').addEventListener('change', e => { if (ORB) ORB.setDbl(e.target.checked); });
  g('t-fade').addEventListener('change', e => { if (ORB) ORB.setFade(e.target.checked); });
  upd();
}
// 每一節的開場句（和元件頁 lab-kit.js 的 prob 同樣式）；鍵 = 步驟序號
const PROB = {
};
function render() {
  const S = STEPS[ts.step], MC = window.MACH_CH, pos = ORDER.indexOf(ts.step), prev = ORDER[pos - 1], next = ORDER[pos + 1];
  // 節號列只列目前這一章的小節（同無人機各原理頁）；上一步／下一步依全書目錄順序跨章
  const chap = MC.chapOf('tractor', ts.step) || MC.CH[0], subs = (chap.subs || [chap]).filter(s => MC.state(s, 'tractor') === 'ok');
  if (pkPart) { pkPart = null; if (PK) PK.select(null); }   // 說明欄換回章節內容：零件介紹面板關閉、取消選取
  info.innerHTML = `<button type="button" class="panel-close" id="t-close" aria-label="關閉說明欄">×</button><div class="ph tr-ph tr-ph-t"><div class="eyebrow">陸上動力 · Fiat 311R 教具</div><h2>曳引機</h2>
    <div class="tr-chap"><span class="gn">${chap.n}</span>${MC.nm(chap, 'tractor')}<span class="tr-chap-k">第 ${chap.n} 章，共 ${MC.CH.filter(g => (g.subs || [g]).some(s => MC.state(s, 'tractor') === 'ok')).length} 章</span></div>
    <div class="stepper tr-steps" role="tablist" aria-label="${chap.n} ${MC.nm(chap, 'tractor')}：小節">${subs.map(s => { const i = s.tractor; return `<button type="button" role="tab" data-s="${i}" aria-selected="${i === ts.step}" title="${STEPS[i].t}" aria-label="${NUM[i]} ${STEPS[i].t}">${NUM[i]} ${STEPS[i].s}</button>`; }).join('')}</div></div>
    <div class="step-body"><div class="step-k">${NUM[ts.step]}</div><h3>${S.t}</h3>${TT.SCRIPTS[ts.step] ? TT.BTN : ''}${sharedOf(ts.step)}${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="t-prev" ${prev != null ? '' : 'disabled'}>← 上一步</button>
      ${next != null ? `<button type="button" class="tool-btn primary" id="t-next">下一步：${NUM[next]} ${STEPS[next].s} →</button>` : ''}</div>
    <p class="panel-cred">${model.root ? '' : '<span id="tr-status">正在載入模型…</span><br>'}3D 模型與照片：<button type="button" data-credits>來源與授權</button>（外觀模型 boitaloran，CC BY 4.0）</p>`;
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('t-close').addEventListener('click', closePanel);
  q('t-prev') && q('t-prev').addEventListener('click', () => go(prev));
  q('t-next') && q('t-next').addEventListener('click', () => go(next));
  q('b-start') && q('b-start').addEventListener('click', () => { if (!ts.run && ts.crankT <= 0) { ts.crankT = 1.6; } });
  q('b-stop') && q('b-stop').addEventListener('click', () => { ts.run = false; ts.crankT = 0; });
  // 版面整理（js/core/prereq.js）：首段 → 本節操作與結果 → 正文 → 收合的補充說明、進階、來源
  window.ADV && window.ADV.layer && window.ADV.layer(info, 'machinery', ts.step);
  { const h = info.querySelector('.step-body h3'); if (h && PROB[ts.step]) h.insertAdjacentHTML('afterend', `<p class="lab-open">${PROB[ts.step]}</p>`); }
  window.PANEL.machine(info, 'tractor', 'machinery', ts.step, subs, prev, next, go, STEPS);
  if (ts.step >= 1 && ts.step <= 4) ES.enter(ts.step); else ES.leave();   // 12/11：小步的系統隔離、高亮、停格
  if (ts.step === 6 || ts.step === 7) TRB.enter(ts.step); else TRB.leave();   // 12/22 trb：3.1、3.2 小步
  if (TRD) TRD.enter(ts.step);
  trc.enter(ts.step);   // 12/22 trc：3.3、3.4、3.6 小步的高亮
  if (SP) { if ((ts.step === 11 || ts.step === 12) && !ts.drive) SP.enter(ts.step); else SP.leave(); }   // 12/22：5.1、5.2 小步
  if ((ts.step === 18 || ts.step === 19) && !ts.drive) TY.enter(); else TY.leave();   // 12/22 trf：6.1 小步
  upd(); applyFocus(); fluidFor();
}
function stepOf(i) { return i === 14 ? 13 : i; }   // 舊 1.2「尺寸、座標與規格」已刪除：舊連結 machinery:14 轉到 1.1
// 換節前收拾：目錄、下一步、頁內連結都走這裡
function leaveStep(i) { if ((ts.step === 15 || ts.step === 17 || ts.step === 10) && i !== ts.step && ts.open && !ts.drive) { if (toolSoon() && !(ts.step !== 15 && (i === 10 || i === 17))) chooseTool(null, true); if (dv.pto) setPto(false); } }   // 離開 3.6、4.3：卸下農具、PTO 分離，不帶到別節擋住零件
function go(i) { i = stepOf(i); leaveStep(i);
  ts.step = Math.max(0, Math.min(STEPS.length - 1, i)); ts.iso = null; labSync(); if (ts.drive) setDrive(false); openPanel(); render(); info.scrollTop = 0; goShot(); markLegend(); }
// ---------- 版面（和無人機頁相同）：預設只有 3D 與右上目錄；點目錄的小節才打開右側說明欄 ----------
const sec = canvas.closest('section'), panelEl = document.getElementById('trpanel'), legend = document.getElementById('trlegend');
function openPanel() { ts.open = true; sec.classList.add('open'); panelEl.hidden = false; applyFocus(); }
function closePanel() { ts.open = false; sec.classList.remove('open'); panelEl.hidden = true; applyFocus(); goShot(); markLegend(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && ts.open && active()) closePanel(); });
// 系統目錄：統一章節表（js/core/chapters.js，曳引機與汽車共用編號）；只屬於汽車的章節（點火、3.5、懸吊…）灰色不可點
// 每一章都和無人機一樣可展開：點章名展開小節（有系統色的章同時只顯示該系統），點小節打開說明欄；1 簡介不隔離系統
const LG_SYS = { '2': ['engine', 'valve', 'fuel', 'cooling', 'electric'], '3': ['drive'], '4': ['hitch'], '5': ['steer', 'pedal'], '6': ['wheel'] };
const CHT = window.MACH_CH;
const LG = CHT.CH.map(g => { const subs = g.subs || [g], st = s => CHT.state(s, 'tractor');
  return { n: g.n, name: CHT.nm(g, 'tractor'), sys: LG_SYS[g.n] || [], dis: !subs.some(s => st(s) === 'ok'), tag: CHT.TAG[subs.some(s => st(s) === 'todo') ? 'todo' : 'na'], steps: subs.map(s => [s.tractor, CHT.nm(s, 'tractor'), s.n, st(s)]) }; });
let lgOpen = null;
function buildLegend() {
  const t = legend.querySelector('.t'); t.setAttribute('role', 'button'); t.tabIndex = 0; t.setAttribute('aria-expanded', 'false');
  const tg = () => t.setAttribute('aria-expanded', legend.classList.toggle('open'));   // 手機版目錄收合：滑鼠、Enter、Space 都能展開（同無人機 legend.js）
  t.addEventListener('click', tg); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
  for (const g of LG) {
    const box = document.createElement('div'); box.className = 'grp'; box.dataset.grp = g.n;
    const sw = [...new Set(g.sys.map(k => SYS[k].color))].map(c => `<i style="background:${c}"></i>`).join('') || '<i style="background:var(--bg)"></i>';
    box.innerHTML = g.dis ? `<button type="button" class="gb dis" disabled><span class="sw">${sw}</span><span class="gn">${g.n}</span>${g.name}<span class="st">${g.tag}</span></button>`
      : `<button type="button" class="gb" aria-pressed="false" aria-expanded="false"><span class="sw">${sw}</span><span class="gn">${g.n}</span>${g.name}<span class="car">▾</span></button>
      <div class="sub" hidden>${g.steps.map(([k, nm, sn, st]) => st === 'ok' ? `<button type="button" data-s="${k}"><span class="gn">${sn}</span>${nm}</button>` : `<button type="button" class="dis" disabled><span class="gn">${sn}</span>${nm}<span class="st">${CHT.TAG[st]}</span></button>`).join('')}</div>`;
    box.addEventListener('click', e => { if (g.dis) return; const b = e.target.closest('[data-s]');
      if (b) { go(+b.dataset.s); if (matchMedia('(max-width: 860px)').matches) { legend.classList.remove('open'); legend.querySelector('.t').setAttribute('aria-expanded', 'false'); } return; }
      if (e.target.closest('.gb')) { lgOpen = lgOpen === g.n ? null : g.n; ts.iso = lgOpen && g.sys.length ? g.sys : null; if (ts.open && lgOpen && g.sys.length) { ts.open = false; sec.classList.remove('open'); panelEl.hidden = true; } applyFocus(); markLegend(); } });
    legend.appendChild(box);
  }
  const note = document.createElement('div'); note.className = 'iso-note'; note.hidden = true; legend.appendChild(note);
  note.addEventListener('click', e => { if (e.target.closest('button')) { lgOpen = null; ts.iso = null; applyFocus(); markLegend(); } });
}
function markLegend() {
  const cur = ts.open ? NUM[ts.step] : null;
  legend.querySelectorAll('.grp').forEach(box => { const n = box.dataset.grp, on = lgOpen === n || (cur && (cur === n || cur.startsWith(n + '.')));
    const gb = box.querySelector('.gb'); if (gb.disabled) return; gb.setAttribute('aria-pressed', lgOpen === n); if (gb.hasAttribute('aria-expanded')) gb.setAttribute('aria-expanded', !!on);
    const sub = box.querySelector('.sub'); if (sub) sub.hidden = !on;
    box.querySelectorAll('.sub [data-s]').forEach(b => b.setAttribute('aria-pressed', ts.open && +b.dataset.s === ts.step)); });
  const note = legend.querySelector('.iso-note'), g = LG.find(x => x.n === lgOpen);
  note.hidden = !ts.iso || !g; if (g) note.innerHTML = `僅顯示 ${g.n} ${g.name}・<button type="button">顯示全部</button>`;
  legend.hidden = !!ts.drive;
}
buildLegend();

// ---------- 零件點選：滑過整個零件群組變亮、點選變黃並打開零件介紹面板（js/topics/mach-pick.js；資料 js/data/mach-parts.js） ----------
// 群組：原模型零件依群組 key（model.parts[key]）、齒輪一個一個、其他程序零件依零件 id（同一個零件的網格一起亮）。駕駛模式不能點選（不干擾操作）。
const KEY_PID = { body: 'body', hood: 'hood', tank: 'hood', cowl: 'hood', tank_in: 'hood', nosecowl: 'radiator', fender_R: 'body', fender_L: 'body', lights: 'body', grille: 'radiator', cooling: 'radiator', fan: 'radiator',
  cut_engine: 'block', sump: 'block', engine_acc: 'block', fuel: 'injpump', airfilter: 'airfilter', airfilter_in: 'airfilter', airintake: 'airfilter', electric: 'starter', battery_L: 'battery', battery_R: 'battery',
  oilfilter: 'oilfilter', oilfilter_in: 'oilfilter', coolhose: 'radiator', radcut: 'radiator', coolpipe: 'radiator', injcut: 'injpump',
  cut_clutch: 'clutch', cut_gear: 'gearbox', lever_gear: 'gearbox', cut_rear: 'diff', axle_L: 'body', tank_brk: 'hood', hub_RR: 'final', rear_box: 'pto', lever_pto: 'pto',
  cut_lift: 'lift', hydpump: 'lift', liftarm: 'hitch', lower_L: 'hitch', lower_R: 'hitch', liftrod_L: 'hitch', liftrod_R: 'hitch', chain_L: 'hitch', chain_R: 'hitch', hitch: 'hitch',
  steering: 'frontaxle', front_support: 'frontaxle', knuckle_L: 'frontaxle', knuckle_R: 'frontaxle', steer_wheel: 'steering', steer_spoke: 'steering', pitman: 'steering', draglink: 'steering', bellcrank: 'steering', tie_L: 'steering', tie_R: 'steering',
  wheel_FL: 'tyre', wheel_FR: 'tyre', wheel_RL: 'tyre', wheel_RR: 'tyre', pedal_C: 'pedal', pedal_BL: 'pedal', pedal_BR: 'pedal', throttle: 'pedal', chassis: 'body', liftpump: 'injpump', batbrk: 'battery', batcable: 'battery', steerbox: 'steering', steerworm: 'steering', hoodrod: 'hood' };
// KEY_SUB：原模型群組的專屬名稱（同一個群組含好幾個零件時，滑鼠點到哪個零件由 pkName 依位置細分，這裡是預設）
const KEY_SUB = { tank: '油箱', cowl: '儀表蓋板（電瓶上方）', tank_in: '油箱隔板', nosecowl: '鼻罩（水箱護罩）', fender_R: '右後擋泥板', fender_L: '左後擋泥板', lights: '大燈護網', grille: '進氣格柵', fan: '風扇', sump: '油底殼', airintake: '進氣管', axle_L: '左踏台托架?', tank_brk: '油箱托架',   // axle_L：原模型名稱是軸，實際是左後煞車鼓前方一小片綠色板（x −10.7、|z| 2.1），推測為踏台托架
  rear_box: 'PTO 齒輪箱', lever_pto: 'PTO 操作桿', lever_gear: '主變速桿', liftarm: '舉升臂', lower_L: '左下拉桿', lower_R: '右下拉桿', liftrod_L: '左提升桿', liftrod_R: '右提升桿', chain_L: '左限位鏈', chain_R: '右限位鏈', hitch: '上拉桿座',
  front_support: '前軸支架', knuckle_L: '左轉向節', knuckle_R: '右轉向節', steer_wheel: '方向盤', steer_spoke: '方向盤輻條', pitman: '轉向搖臂', draglink: '直拉桿', bellcrank: '中央轉向臂', tie_L: '左橫拉桿', tie_R: '右橫拉桿',
  wheel_FL: '左前輪', wheel_FR: '右前輪', wheel_RL: '左後輪', wheel_RR: '右後輪', pedal_C: '離合器踏板', pedal_BL: '左煞車踏板', pedal_BR: '右煞車踏板', throttle: '手油門', cut_clutch: '離合器殼', cut_gear: '變速箱殼', cut_rear: '後橋殼', cut_lift: '舉升器殼', cut_engine: '缸體',
  body: '車身鈑金', hood: '引擎蓋', cooling: '水箱', engine_acc: '正時齒輪蓋', fuel: '噴油泵', airfilter: '油浴式空氣濾清器', airfilter_in: '油浴式空氣濾清器', electric: '發電機',
  oilfilter: '機油濾清器', oilfilter_in: '機油濾芯', coolhose: '水箱上水管', hydpump: '液壓齒輪泵', battery_L: '左電瓶', battery_R: '右電瓶', radcut: '水箱（剖面）', coolpipe: '水箱下水管（鋼管）', injcut: '噴油泵（剖面）', liftpump: '輸油泵', batbrk: '電瓶固定橫板', batcable: '電瓶線', hub_RR: '右後輪轂', steering: '前軸樑', chassis: '踏台支架桿?', steerbox: '轉向機', steerworm: '轉向蝸桿', hoodrod: '引擎蓋支撐桿' };
const GEAR_SUB = { inH: '高速段輸入齒輪', inL: '低速段輸入齒輪', cH: '高速段副軸齒輪', cL: '低速段副軸齒輪', c1: '1 檔副軸齒輪', m1: '1 檔主軸齒輪', c2: '2 檔副軸齒輪', m2: '2 檔主軸齒輪', c3: '3 檔副軸齒輪', m3: '3 檔主軸齒輪',
  cR: '倒檔副軸齒輪', idl: '倒檔惰輪', mR: '倒檔主軸齒輪', pinion: '小齒輪（錐齒輪）', crown: '盤形齒輪', fpL: '左最終減速小齒輪', fpR: '右最終減速小齒輪', bullL: '左大齒圈', bullR: '右大齒圈',
  ptoA: 'PTO 齒輪（引擎側）', ptoB: 'PTO 中間齒輪', ptoC: 'PTO 後段軸與小齒輪', ptoD: 'PTO 輸出齒輪' };
const GEAR_PID = k => /^(pinion|crown)$/.test(k) ? 'diff' : /^(fp|bull)/.test(k) ? 'final' : /^pto/.test(k) ? 'pto' : 'gearbox';
const SYS_PID = { engine: 'block', engacc: 'block', valve: 'head', fuel: 'injpump', cooling: 'radiator', electric: 'starter', steer: 'steering', wheel: 'tyre', pedal: 'pedal', body: 'body' };
var PK = null, pkPart = null, pkTagged = false, ORB = null;   // var：applyFocus、lightGears、render、goShot 在這之前就可能被呼叫（ORB：mach-orbit.js）
function pkTag() {   // 程序零件：依建立時的物件分組（第一次點選時才做，模型與排檔塔都已建好）
  pkTagged = true;
  const T = (o, pid, sub) => o && o.traverse && o.traverse(m => { if (m.isMesh && !m.userData.pid) { m.userData.pid = pid; if (sub) m.userData.sub = sub; } });
  for (const [k, g] of Object.entries(drive.gears)) Object.assign(g.userData, { pid: GEAR_PID(k), gk: 'g:' + k, sub: GEAR_SUB[k] });
  if (drive.bullTipR) Object.assign(drive.bullTipR.userData, { pid: 'final', gk: 'g:bullR', sub: GEAR_SUB.bullR });   // 右大齒圈的黃色齒尖：和大齒圈同一個零件
  // 每個零件各自一組（同名的一起亮，例如 8 支推桿）。T 只標還沒標過的網格，所以細的先標、整組的後標。名稱結尾 ? ＝推測
  for (const v of valves) { T(v.lobe, 'head', '凸輪'); T(v.push, 'head', '推桿'); T(v.rock, 'head', '搖臂'); T(v.vg, 'head', v.k === 'in' ? '進氣門' : '排氣門'); T(v.spring, 'head', '氣門彈簧'); }
  T(head, 'head', '缸頭'); T(rockerCover, 'head', '搖臂蓋'); T(cam, 'head', '凸輪軸');
  liners.forEach(l => T(l, 'block', '缸套'));
  pins.forEach(p => T(p, 'crank', '曲柄銷')); T(crank.children[0], 'crank', '曲軸主軸頸'); T(crank, 'crank', '曲柄臂');
  T(fly.children[0], 'crank', '飛輪'); T(fly, 'crank', '飛輪齒圈'); pistons.forEach(p => T(p, 'crank', '活塞')); rods.forEach(r => T(r, 'crank', '連桿'));
  for (const [m, pid, sub] of [...TRA_ST.names, ...TRA_CO.names]) T(m, pid, sub);   // 12/22 tra
  T(pinion, 'starter', '起動馬達小齒輪'); T(starter, 'starter', '起動馬達');
  for (const m of LEFT) { const [pid, sub] = pkLeft(m); T(m, pid, sub); }
  { const C = drive.clu; T(C.damper, 'clutch', '扭轉減振彈簧'); T(C.disc, 'clutch', '離合器摩擦片'); T(C.plate, 'clutch', '壓板'); T(C.spr, 'clutch', '壓緊彈簧'); T(C.cover, 'clutch', '離合器蓋');
    T(C.lev, 'clutch', '分離槓桿'); T(C.brg, 'clutch', '分離軸承'); T(C.quill, 'clutch', '分離軸承導套'); T(C.fork, 'clutch', '分離叉'); }   // 12/22 trb（tr-trb.js）
  T(drive.rods.C, 'clutch', '離合器拉桿'); T(drive.rel, 'clutch', '分離叉拉臂');
  for (const k of ['L', 'R']) { const S = drive.side[k], side = k === 'L' ? '左' : '右';
    S.hs.children.forEach((m, i) => { const drum = Math.abs(pkGeoZ(m) - (k === 'L' ? -1.55 : 1.55)) < 0.3; T(m, drum ? 'brake' : 'diff', side + (drum ? '煞車鼓' : '半軸')); });
    // 最終減速殼組（tractor-drive.js caseG）：第 0 個是限位鏈吊耳、旋轉體是後軸喇叭管（右側下方開窗的切面條也算喇叭管），其餘是下垂式殼體（只有右側開窗）
    S.case.children.forEach((m, i) => { const g = m.geometry, p = g && g.parameters || {};
      T(m, i === 0 ? 'hitch' : 'final', i === 0 ? side + '限位鏈吊耳' : g.type === 'LatheGeometry' || (g.type === 'BoxGeometry' && p.depth > 0.6 && p.width < 0.1 && p.height < 0.1) ? side + '後軸喇叭管' : side + '最終減速殼' + (k === 'R' ? '（開窗）' : '')); });
    S.bull && S.bull.traverse(m => { if (m.isMesh && !m.userData.pid) { const c = pkC(m), s = pkS(m); T(m, 'final', side + (Math.max(s.x, s.y) < 0.12 ? '輪轂螺栓' : Math.abs(c.z) > 3 ? '輪轂凸緣' : '輪軸')); } }); }
  drive.shoes.forEach(s => T(s.m, 'brake', (pkC(s.m).z < 0 ? '左' : '右') + '煞車蹄片'));
  T(drive.carrier, 'diff', '行星小齒輪'); T(drive.lockG, 'diff', '差速鎖套筒'); T(drive.lockFork, 'diff', '差速鎖撥叉');
  { const G = drive.gb, S = G.sync; T(S.hubG, 'gearbox', '同步器轂'); T(S.keys, 'gearbox', '同步器滑塊'); T(S.sleeve, 'gearbox', '同步器套筒'); Object.values(S.ring).forEach(r => T(r, 'gearbox', '同步鎖環'));
    T(G.sleeves.sRg, 'gearbox', '副變速套筒'); T(G.sleeves.s1R, 'gearbox', '撥爪套筒'); Object.values(G.free).forEach(f => T(f.g, 'gearbox', '撥爪齒圈')); T(G.idl, 'gearbox', '倒檔惰輪'); }   // 12/22 trb
  T(drive.inS, 'gearbox', '輸入軸'); T(drive.cnt, 'gearbox', '副軸'); T(drive.mainS, 'gearbox', '主軸'); Object.values(drive.forks).forEach(f => T(f, 'gearbox', '換檔撥叉'));
  T(drive.ptoDogG, 'pto', 'PTO 撥爪離合器'); T(drive.ptoF, 'pto', 'PTO 軸（前段）'); T(drive.ptoR, 'pto', 'PTO 軸（後段）'); T(drive.ptoO, 'pto', 'PTO 輸出軸'); if (drive.ptoGuard) T(drive.ptoGuard, 'pto', 'PTO 輸出軸護套'); T(ptoShaft, 'pto', 'PTO 傳動軸（接農具）');
  T(drive.pedC, 'pedal', '離合器踏板臂'); T(drive.pedBL, 'pedal', '左煞車踏板臂'); T(drive.pedBR, 'pedal', '右煞車踏板臂'); T(drive.levBL, 'pedal', '左煞車轉向臂'); T(drive.rods.BL, 'pedal', '左煞車拉桿'); T(drive.rods.BR, 'pedal', '右煞車拉桿');
  SEAT.traverse(m => { if (m.isMesh) T(m, 'seat', pkSeat(m)); });
  REAR.hb.traverse(m => { if (m.isMesh) T(m, 'pedal', pkHb(m)); });
  T(QUAD.lever, 'lift', '液壓升降控制桿'); T(QUAD.lever.parent, 'lift', '液壓控制扇形板');
  // 液壓：曲柄組、油缸、兩支油管與接頭（齒輪泵是原模型的 hydpump 群組，名稱見 KEY_SUB）
  T(crankG.children[0], 'lift', '舉升曲柄'); T(crankG.children[1], 'lift', '舉升搖臂軸'); T(pist, 'lift', '舉升油缸活塞'); T(prod, 'lift', '舉升油缸活塞推桿');
  T(hose, 'lift', '液壓壓力油管'); T(ret, 'lift', '液壓回油管'); FIT.forEach(f => T(f, 'lift', '液壓管接頭'));
  T(hyd.children.find(c => c.isMesh && c.geometry.type === 'CylinderGeometry' && !c.userData.pid && !(c.material && c.material.isMeshBasicMaterial)), 'lift', '舉升油缸');
  T(topLink.g, 'hitch', '上拉桿'); T(topLink.pin, 'hitch', '上拉桿插銷');
}
// 引擎左側（tractor-model.js buildLeftSide）：依幾何與位置分（不依陣列順序，那邊增減零件也不會錯）
function pkLeft(m) {
  const s = m.userData.sys, c = pkC(m), z = pkS(m), g = m.geometry, p = g.parameters || {};
  if (s === 'electric') return ['starter', g.type === 'BoxGeometry' ? '電壓調節器?' : '發電機'];   // 方盒（RoundedBoxGeometry）：發電機上方的米白色盒（12/02 N1 加；調節器／斷路器，推測）
  if (s === 'fuel') {
    if (c.y > -0.6) return ['airfilter', '進氣歧管'];
    if (g.type === 'CylinderGeometry' && p.height > 0.6 && p.radiusTop < 0.2) return ['injpump', '柴油濾清器濾芯'];   // 紅色紙濾芯
    if (g.type === 'BoxGeometry' && z.x > 1) return ['injpump', '柴油濾清器座'];
    return ['injpump', '柴油濾清器'];
  }
  // 排氣：歧管 → 下行排氣管（剖開）→ 車底往後 → 消音器（剖開，內管、隔板、吊環、吊架）→ 尾管
  if (g.type === 'TorusGeometry' && c.x < -6 && c.x > -8.3) return ['exhaust', '消音器吊架'];
  if (g.type === 'TubeGeometry' && p.radius < 0.05) return ['exhaust', '消音器吊架'];
  if (c.x < -8.2) return ['exhaust', '尾管'];
  if (c.x <= -6.2) return ['exhaust', g.type === 'CylinderGeometry' && p.radiusTop < 0.1 ? '消音器內管' : g.type === 'CircleGeometry' && p.radius < 0.33 ? '消音器隔板' : '消音器'];
  if (c.y > -1.3 && c.x > -5.45) return ['exhaust', '排氣歧管'];
  return ['exhaust', '排氣管'];
}
function pkS(m) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()).multiply(m.getWorldScale(new THREE.Vector3())).divide(veh.getWorldScale(new THREE.Vector3())); }
function pkSeat(m) {   // 座椅（js/topics/tractor-lab.js SEAT）：座盆、懸臂、托架、懸臂鉸座、橡膠彈簧
  const c = pkC(m), s = pkS(m);
  if (m.userData.seatRim) return '座盆孔緣';   // 12/03 S1
  if (c.y > 1.5) return '座椅（座盆）'; if (c.y > 1.15 && s.x < 1) return '座盆補強板'; if (s.x > 3) return '座椅懸臂'; if (c.x < -12.5) return '座椅托架'; if (c.x > -10.3) return '座椅懸臂鉸座'; return '座椅橡膠彈簧';
}
function pkHb(m) {   // 手煞車（駐車煞車）：長桿、握把、棘爪拉桿、棘輪扇形板
  const c = pkC(m), s = pkS(m);
  if (c.y < -1.3) return '手煞車棘輪扇形板'; if (Math.max(s.x, s.z) < 0.06 && s.y > 1) return '手煞車棘爪拉桿'; if (c.y > -0.2) return '手煞車握把'; return '手煞車桿';
}
const pkGeoZ = m => { const g = m.geometry; if (!g) return 0; if (!g.boundingBox) g.computeBoundingBox(); return (g.boundingBox.min.z + g.boundingBox.max.z) / 2; };
function pkC(m) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); m.updateWorldMatrix(true, false); return veh.worldToLocal(g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld)); }
function pkByPos(sys, c) {   // 剩下沒分到的程序零件：依位置（車身座標）判斷
  const side = c.z < 0 ? '左' : '右';
  if (sys === 'drive') { if (Math.abs(Math.abs(c.z) - 1.55) < 0.35 && c.x < -11 && c.x > -12.9) return ['brake', side + '煞車鼓背板']; if (c.x > -6.7) return ['clutch', '離合器']; if (c.x < -13.4) return ['pto', 'PTO 軸']; if (Math.abs(c.x - DT.PED.piv.x) < 0.3 && c.y < -2.9) return ['pedal', '踏板橫軸']; if (c.x < -11.2) return ['diff', '差速器'];
    if (c.y > -1.6) return ['gearbox', c.y > -1.0 ? (c.z > 0 ? '主變速桿防塵套' : 'PTO 操作桿防塵套') : '排檔塔座'];   // 兩支桿：右（z > 0）主變速、左 PTO（教具照片 full-driver）
    return ['gearbox', '變速箱軸承?']; }
  if (sys === 'hitch') { if (c.y < -3.3 && c.x < -11.8) return ['drawbar', pkS0(c) ? '擺動拖桿' : '拖桿斜撐']; if (c.x > -14.6 && c.y > -1.6) return ['lift', '舉升器']; return ['hitch', '三點懸吊']; }
  if (sys === 'pedal') return ['pedal', c.y > -2 ? '手煞車桿' : '踏板'];
  if (sys === 'body') return ['body', c.y < -2 ? side + '踏台' : '車身鈑金'];
  if (sys === 'engine') return ['block', '推桿室內壁'];   // 缸體左側開窗後面的推桿室壁（tappetWall）
  return [SYS_PID[sys] || null, ''];
}
const pkS0 = c => Math.abs(c.z) < 0.3;   // 擺動拖桿在中線、兩支斜撐在左右
function pkClassify(m) {
  if (!pkTagged) pkTag();
  const u = m.userData; if (underTool(m)) return null;   // 農具不在零件清單
  if (u.pid) return { pid: u.pid, gk: u.gk || 'p:' + u.pid + (u.sub ? ':' + u.sub : ''), sub: u.sub };
  if (u.key) { if (u.key === 'chassis' && u.mat0 && u.mat0.map && u.mat0.map.isCanvasTexture) return { pid: 'body', gk: 'm:footboard', sub: '踏台（菱形止滑紋）' };
    const pid = KEY_PID[u.key]; return pid ? { pid, gk: 'm:' + u.key, sub: KEY_SUB[u.key] || '' } : null; }
  const [pid, sub] = pkByPos(u.sys, pkC(m)); return pid ? { pid, gk: 'p:' + pid + (sub ? ':' + sub : ''), sub } : null;
}
// ---- 原模型（GLB）網格的專屬名稱：一個網格是「同一材質的所有面」，常含好幾個零件（例如 fuel 的黑色材質同時有進氣管、濾清器、噴油泵螺栓）。
// 先把網格依頂點相連拆成「連通塊」（第一次點到時才算，存在幾何上），再依滑鼠點到的那一塊的中心與尺寸（車身座標）判斷是哪個零件。
// 判斷依據：教具照片（img/photos/tractor/、/home/claude/photos2）與 Fiat 640 的一般配置；結尾 ? 的是推測，見各規則註解。
const PKC = new WeakMap();
function pkComp(m, vi) {
  const g = m.geometry, pa = g.attributes.position; if (!pa) return null;
  let C = PKC.get(g);
  if (!C) {
    const n = pa.count, par = new Int32Array(n), key = new Map(), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, un = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
    for (let i = 0; i < n; i++) { par[i] = i; const k = Math.round(pa.getX(i) * 1e4) + ',' + Math.round(pa.getY(i) * 1e4) + ',' + Math.round(pa.getZ(i) * 1e4); const j = key.get(k); if (j === undefined) key.set(k, i); else un(i, j); }
    const ix = g.index, T = ix ? ix.count : n; for (let t = 0; t < T; t += 3) { const a = ix ? ix.getX(t) : t; un(a, ix ? ix.getX(t + 1) : t + 1); un(a, ix ? ix.getX(t + 2) : t + 2); }
    const id = new Int32Array(n), boxes = [], map = new Map(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const r = f(i); let k = map.get(r); if (k === undefined) { k = boxes.length; map.set(r, k); boxes.push(new THREE.Box3()); } id[i] = k; boxes[k].expandByPoint(v.fromBufferAttribute(pa, i)); }
    PKC.set(g, C = { id, boxes });
  }
  const b = C.boxes[C.id[vi]]; if (!b) return null;
  m.updateWorldMatrix(true, false); veh.updateMatrixWorld();
  const bb = b.clone().applyMatrix4(m.matrixWorld).applyMatrix4(veh.matrixWorld.clone().invert());
  return { c: bb.getCenter(new THREE.Vector3()), s: bb.getSize(new THREE.Vector3()) };
}
// 規則：(c 中心, s 尺寸, i 網格在 model.parts[key] 的序號, p 命中點) → 名稱，或 [名稱, 零件 id]（零件介紹改到別的群組）
const SIDE = z => (z < 0 ? '左' : '右');
const BAT_NAMES = ['電瓶', '電瓶托盤', '電瓶外護蓋', '電瓶上蓋', '電瓶（剖面）', '電瓶極板', '電瓶隔板', '電瓶極柱', '電瓶壓條', 'J 型螺栓', 'J 型螺栓墊圈', '翼形螺帽', '電瓶（FIAMM 12 V）', '電瓶'];
const GLB_NAME = {
  // 噴油泵在引擎右側（教具照片 photos2 d1d6815f：直列四柱塞泵剖開；4c4256b6、847le0e9：高壓油管跨過缸頭接噴油嘴）
  fuel: (c, s, i) => {
    if (i === 5) return s.x > 2 ? '回油管' : c.x > -2.6 ? '低壓油管' : c.y + s.y / 2 > 0.3 ? '高壓油管' : '低壓油管';   // 高壓油管：泵 → 噴油嘴；沿噴油嘴頂的細長管＝回油管（照片 e471e0e9、4c4256b6：各噴油嘴以空心螺栓串起的細管）；低壓油管見 e471e0e9 油箱出油開關往下的管管
    if (c.y > 0.05 && c.z < 0.7 && s.x < 0.4 && s.y < 0.35) return '噴油嘴';
    if (s.x > 1.5 && s.z > 0.3) return ['進氣管?', 'airfilter'];                                        // 右側上方粗黑管（原模型；教具右側沒有，推測為進氣管）
    if (c.x > -2.6 && c.y > -0.35) return '燃油濾清器?';                                  // 前端黑色圓筒＋白環（原模型）
    if (c.x < -4.55) return '燃油濾清器?';                                                // 後端黑色圓筒（原模型）
    if (c.x > -4.25 && c.x < -2.35 && c.z > 0.6) return c.x < -3.9 ? '調速器' : '噴油泵';   // 泵後端圓筒＝調速器殼（照片 d1d6615f：泵後端剖開看得到離心飛錘與彈簧）
    return '噴油泵';
  },
  electric: (c, s, i) => i === 4 ? '風扇皮帶' : c.x > -1.96 && s.x < 0.15 && c.z < -0.5 ? '發電機皮帶輪' : c.z > -0.55 ? '風扇與水泵皮帶輪螺栓' : '發電機',
  // 引擎前端（正時齒輪蓋）與右側附件
  engine_acc: (c, s) => {
    if (c.x > -2.25 && c.y < -1.9 && Math.abs(c.z) < 0.5) return '曲軸皮帶輪';
    // （右前下方的灰色圓筒＋4 螺栓端蓋：原本名稱「輸油泵?」。12/02 幫手 H：原模型的兩支液壓油管接在它頂上與底部，改判為液壓齒輪泵，已拆成 hydpump 群組）
    if (c.x < -2.4 && c.z > 1.2) return '噴油泵驅動殼?';   // 右側、上下兩半的圓盤殼＋6 螺栓（原模型）。原本名稱「機油濾清器?」：12/02 確認教具的機油濾清器是左前方的 tecnocar 筒，這裡改判為噴油泵前端的驅動殼（推測）
    if (c.x < -2.4 && c.z > 0.6 && s.x < 0.6) return '噴油泵驅動殼';   // 照片 d1d6615f：泵前端由正時齒輪室裡的大齒輪帶動
    return '正時齒輪蓋';
  },
  cut_engine: (c, s, i) => {
    if (i === 3) return '機油尺';
    if (i === 2) return '機油加油口蓋';   // 搖臂蓋頂上的圓蓋（Fiat 8045 機油由搖臂蓋加入）
    if (i === 5) return '曲軸箱通氣器?';                                                // 左後上方直立圓筒（推測）
    if (i === 4) return s.x < 0.1 ? '油底殼螺栓' : '曲軸箱通氣器?';
    if (i === 6) return c.y > 0.45 ? '機油加油口蓋' : c.y > 0 ? '搖臂蓋' : '放油螺塞';
    if (s.x < 0.15 && s.y < 0.15) return '放油螺塞';   // 油底殼最低點的小螺塞（y −3.1）
    if (c.y < -2.5 && s.y > 0.5) return '曲軸箱（下半）';
    if (c.y > -0.3 && s.y < 0.5) return '缸頭';
    if (c.x > -2.46 && s.x < 0.2) return '正時齒輪室';
    if (s.x < 0.5 && s.y < 0.4) return '機油尺導管';
    return '缸體';
  },
  cooling: (c, s, i) => {
    if (i === 3) return '水箱護罩';
    if (i === 4) return c.y > 0 ? ['水箱上水管', 'radiator'] : '水箱下水管';   // 原模型上半段已丟掉（改用 coolhose 群組），留下的是下水管：水箱底 → 水泵
    if (i === 2) return '水箱';
    if (i === 0) return c.x > -1.6 ? '水箱' : '水泵皮帶輪';
    if (i === 1) return c.y > 0.9 ? '水箱蓋' : c.x < -2.2 ? '水泵' : '風扇';
    return c.y < -0.25 ? '水泵' : '節溫器座';   // 缸頭前端中線、上水管接出的地方（照片 a551b94a）
  },
  body: (c, s, i) => {
    if (i === 2 || (i === 1 && c.z < -3)) return SIDE(c.z) + '尾燈?';                     // 擋泥板前後兩端的小燈（推測為尾燈／方向燈）
    if (i === 5 || (i === 1 && c.x < -8.2 && s.x < 0.4)) return '熄火拉鈕?';             // 儀表板頂左側小把手（推測：Fiat 柴油曳引機的熄火拉鈕）
    if (i === 3) return Math.abs(c.z) > 1.9 && c.x > -1.2 ? SIDE(c.z) + '大燈' : '螺栓';
    if (i === 6) return SIDE(c.z) + '大燈';
    if (c.x > 0.2) return '前護罩（鼻罩）';
    if (c.x > -1.5 && Math.abs(c.z) > 1.4) return Math.abs(c.z) > 2 ? SIDE(c.z) + '大燈' : SIDE(c.z) + '大燈支架';
    if (c.x < -9 && Math.abs(c.z) > 1.6) return SIDE(c.z) + '後擋泥板';
    if (c.x < -7.2 && c.x > -8.9) return '儀表板';
    if (c.x < -5.4 && c.x > -8) return '油箱護罩';
    return '車身鈑金';
  },
  grille: (c, s, i) => (i >= 5 ? '鼻端小蓋板（用途待查）' : '進氣格柵'),   // 12/03 T2：tractor-model.js 格柵組第 6、7 個網格是鼻端小蓋板與鉸鏈（影片 walk2_t55–56）
  hood: (c, s, i, m) => (m && m.name === 'mesh_hood_clip' ? '引擎蓋支撐桿扣座' : '引擎蓋'),
  steerbox: (c, s, i) => ['轉向機', '轉向機', '轉向機', '轉向機側蓋', '轉向機側蓋螺栓'][i] || '轉向機',   // 12/04 G3：殼、窗補片、窗緣紅邊、銀色三耳側蓋、螺栓與調整螺帽
  steerworm: () => '轉向蝸桿',
  hoodrod: (c, s, i) => (i ? '支撐桿耳板' : '引擎蓋支撐桿'), tank: (c, s, i) => (i ? '油箱蓋' : '油箱'),
  tank_in: (c, s, i) => ['油箱加油管', '油箱隔板', '油箱出油口'][i] || '油箱隔板',   // 12/03 R2：tractor-model.js 油箱內部（加油管、隔板、出油口圓座＋彎管）   // 油箱頂上唯一的圓蓋
  chassis: (c, s, i) => {
    if (i === 0 && c.x > -2.1 && c.x < -1.7 && c.y > -1.85 && c.y < -1.6) return ['液壓泵吸油口凸緣?', 'lift'];   // 齒輪泵頂上的凸緣接頭（原模型油管留下的接頭，回油管接在這裡）
    if (i === 0) return Math.abs(c.z) > 0.9 && c.y < -2.2 && s.x > 2 && s.y < 0.5 ? SIDE(c.z) + '踏台' : s.x > 5 ? '踏台支架桿?' : '支架';
    if (i === 1) return c.x < -13 ? ['拖桿支架?', 'drawbar'] : ['飛輪殼', 'clutch'];   // 飛輪殼：缸體與離合器殼之間的接合板（x −5.9，照片 152070a5 藍色缸體接綠色離合器殼處）
    if (i === 2) return ['拖桿支架?', 'drawbar'];
    return '螺栓';
  },
  steering: (c, s, i) => i === 0 ? '前軸樑' : i === 1 ? '螺栓' : c.y < -0.7 && s.x > 0.5 ? ['轉向機', 'steering'] : ['轉向柱', 'steering'],
  lights: (c, s, i) => SIDE(c.z) + (i === 7 || i === 15 ? '大燈支架' : '大燈護網'),
  // 儀表板上的灰色開關盒（照片 dash：15 A 380 V 開關）是教具加裝的驅動馬達開關，不是原廠零件，模型已拿掉，不列名稱（使用者 2026-12 指正）
  // 電瓶（12/03 R1：左右兩顆，tractor-model.js batteries() 的建立順序：殼、托盤、外護蓋、上蓋、切口、極板、隔板、極柱、壓條、J 型螺栓、墊圈、翼形螺帽、貼紙、補上的殼壁）
  battery_L: (c, s, i) => '左' + BAT_NAMES[i], battery_R: (c, s, i) => '右' + BAT_NAMES[i],
  liftpump: (c, s, i) => i === 9 ? (c.y > 0.6 ? '油箱出油開關' : c.y > 0.1 ? '噴油嘴接頭' : c.y > -0.7 && c.z > 1.3 && c.x > -4 ? '出油閥座' : '進油空心螺栓') :   // 12/22 tra：示意走線（tr-tra.js）
    ['輸油泵', '輸油泵手動打油筒', '螺塞', '低壓油管（油箱 → 輸油泵）', '低壓油管（輸油泵 → 柴油濾清器）', '低壓油管（濾清器 → 噴油泵）', '空心螺栓接頭', '高壓油管', '回油管', '接頭', '油管管夾'][i] || '輸油泵',   // 12/03 T2：油管（走法推測）   // 12/03 S1：tractor-model.js liftPump()（程序建立，推測）
  batbrk: (c, s, i) => (i === 1 ? '螺栓' : '電瓶固定橫板'),   // 支腳與固定點推測
  batcable: (c, s, i) => (i === 0 ? (c.z > 0.5 ? '電瓶正極線（接起動馬達）?' : '電瓶並聯線（正極）?') : i === 1 ? (s.y > 1 ? '電瓶搭鐵線?' : '電瓶並聯線（負極）?') : '電瓶極柱夾頭'),   // 接線影片看不到（推測）
  injcut: (c, s, i) => ['噴油泵（剖面）', '柱塞與柱塞套筒', '柱塞彈簧', '噴油泵（剖面）'][i] || '噴油泵',
  radcut: (c, s, i) => ['水箱芯（剖面）', '上水室（剖面）', '水箱芯散熱片', '上水室（剖面）', '水箱（剖面）'][i] || '水箱',
  coolpipe: (c, s, i) => (i === 0 ? '水箱下水管（鋼管）' : i === 3 ? '管夾' : '水箱下水管橡膠接頭'),
  hydpump: (c, s, i) => (i === 3 ? '液壓泵螺栓' : i === 4 ? '液壓泵接口' : '液壓齒輪泵'),
  // 12/02 幫手 A2：依 tractor-model.js airAndHoses 的建立順序。油浴式空濾：筒身下段、油杯、筒身上段、頂蓋、凸緣、短頸、鋼箍、耳板螺栓、鉸鏈、托架、進氣斗、斗內襯
  airfilter: (c, s, i) => ['油浴式空氣濾清器', '空濾油杯', '油浴式空氣濾清器', '空濾頂蓋', '空濾油杯', '空濾頂蓋', '空濾鋼箍', '空濾鋼箍', '空濾托架', '空濾托架', '進氣斗', '進氣斗'][i] || '油浴式空氣濾清器',
  airfilter_in: (c, s, i) => ['油浴機油', '空濾油杯', '空濾中央管', '空濾濾網', '油浴式空氣濾清器'][i] || '油浴式空氣濾清器',   // 機油、油杯內壁、中央管、濾網、切口紅邊
  airintake: (c, s, i) => ['進氣管', '進氣軟管', '進氣軟管', '進氣軟管', '管夾'][i] || '進氣管',
  oilfilter: (c, s, i) => ['機油濾清器', '機油濾清器蓋', '機油濾清器座'][i] || '機油濾清器',   // 筒身、上蓋（四肋＋中央螺栓）、鑄鐵座
  oilfilter_in: (c, s, i) => (i ? '機油濾清器' : '機油濾芯'),                                                    // 濾芯；其餘是開窗切口紅框
  coolhose: (c, s, i) => ['水箱上水管', '上水管彎管', '管夾'][i] || '水箱上水管',                              // 黑色波紋軟管、銀色鑄鋁彎管、管夾
};
function pkName(m, h) {
  const u = m.userData; if (!u.key || !h || !h.face) return null;
  if (/^wheel_/.test(u.key)) {   // 輪胎或輪圈：點到的連通塊橫跨整個直徑（胎身）或中心離輪軸遠（胎紋塊）＝輪胎，其餘＝輪圈與輪轂（車身座標）
    const ms = model.parts[u.key], b = new THREE.Box3(); ms.forEach(x => b.expandByObject(x)); b.applyMatrix4(veh.matrixWorld.clone().invert());
    const cc = b.getCenter(new THREE.Vector3()), R = (b.max.y - b.min.y) / 2, cp = pkComp(m, h.face.a); if (!cp) return null;
    return KEY_SUB[u.key] + (cp.s.y > 1.7 * R || Math.hypot(cp.c.x - cc.x, cp.c.y - cc.y) > 0.7 * R ? '胎' : '圈');
  }
  const fn = GLB_NAME[u.key]; if (!fn) return null;
  if (u.key === 'chassis' && u.mat0 && u.mat0.map && u.mat0.map.isCanvasTexture) return '踏台（菱形止滑紋）';
  const cp = pkComp(m, h.face.a); if (!cp) return null;
  return fn(cp.c, cp.s, model.parts[u.key].indexOf(m), m);
}
// 開窗剖切（缸體窗 0–2、推桿室內壁）在著色器裡丟掉片段，射線要照同樣規則跳過
function pkClipped(m, p) {
  const b = m.userData.mat0 || m.material, k = b && b.customProgramCacheKey ? b.customProgramCacheKey() : '';
  if (k === 'tankwin') { if (WU.uOn.value < 0.5) return false;   // 油箱圓角窗（12/03 S1）：和著色器同一個圓角矩形
    const v = veh.worldToLocal(p.clone()), T = TANK_WIN; if (v.z <= 0) return false;
    const qx = Math.abs(v.x - (T.x0 + T.x1) / 2) - ((T.x1 - T.x0) / 2 - T.r), qy = Math.abs(v.y - (T.y0 + T.y1) / 2) - ((T.y1 - T.y0) / 2 - T.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - T.r < 0; }
  if (!k.startsWith('engwin') && k !== 'tappetWall') return false;   // engwin＋內壁色（12/03 R1）、engwinG：變速箱殼（窗 3）
  const left = veh.worldToLocal(camera.position.clone()).z < 0;
  if (k === 'tappetWall') return WU.uOn.value < 0.5 || !left;
  if (WU.uOn.value < 0.5) return false;
  const v = veh.worldToLocal(p.clone());
  for (let i = 0; i < 4; i++) { if ((i === 2) !== left) continue; const a = WU.uMin.value[i], c = WU.uMax.value[i];
    if (v.x > a.x && v.y > a.y && v.z > a.z && v.x < c.x && v.y < c.y && v.z < c.z) return true; }
  return false;
}
PK = MP.createPicker({ model: 'tractor', canvas, stage, camera,
  items: () => { const out = FLW ? FLW.pickables() : []; for (const list of Object.values(bySys)) for (const it of list) if (it.mesh.isMesh) out.push(it.mesh); return out; },   // FLW：流體管路（流體外觀時）
  classify: pkClassify, clipped: pkClipped, name: pkName,
  overlay: m => { const b = m.userData.mat0, k = b && b.customProgramCacheKey ? b.customProgramCacheKey() : ''; return !(k.startsWith('engwin') && k !== 'engwinG') && k !== 'tappetWall'; },   // 有開窗的缸體不疊黃層（會蓋住窗口）
  skip: m => !!(m.userData.mat0 && m.userData.mat0.isMeshBasicMaterial),   // 氣體、噴油、液壓油等半透明教學圖層
  isGhost: mat => mat === ghostMat || mat === ghostCut || !!(ORB && ORB.isFade(mat)) || LOOK.isFlowGhost(mat),   // 聚焦淡出、遮擋淡出（mach-orbit.js）、流體外觀淡化的零件點不到，點得到後面的
  enabled: () => active() && !ts.drive && !!model.root,
  open: (g, h) => showPart((h && h.pid) || g.pid, g.sub, h && h.name, h && h.point) });
window.__trPick = PK; window.__trPkName = pkName;   // 測試用（/home/claude/work_u/pickmap.js 產生零件名稱對照表）
function showPart(pid, sub, name, at) {
  pkPart = pid; sec.classList.add('open'); panelEl.hidden = false;
  info.innerHTML = MP.partCard('tractor', pid, sub, name); info.scrollTop = 0;
  const x = q('pk-close'); if (x) x.addEventListener('click', closePart);
  const lk = q('pk-look'); if (lk) lk.addEventListener('click', () => { if (ORB && at) ORB.focus(at); });   // 看這裡：旋轉中心移到點到的位置
  info.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { pkPart = null; PK.select(null); }));   // 跳到章節（common.js 的 data-goto）：先取消選取
}
function closePart() {
  if (!pkPart) return; pkPart = null; PK.select(null);
  if (ts.open) render(); else { sec.classList.remove('open'); panelEl.hidden = true; }
}
addEventListener('keydown', e => { if (e.key === 'Escape' && pkPart && active()) closePart(); });

function upd() {
  const n = ts.target;
  put('o-t-rpm', fmt(n) + ' rpm'); put('c-v', `目前 n = ${fmt(ts.rpm)} rpm`);
  put('r-vd', fmt(Vd * 1000, 2) + ' L'); put('r-vp', fmt(2 * ENG.stroke * n / 60, 2) + ' m/s'); put('r-pps', fmt(n / 60 * ENG.cyl / 2, 1) + ' 次/s');
  put('r-gap', 720 / ENG.cyl + '°'); put('r-tq', fmt(Trated) + ' N·m'); put('r-bmep', fmt(bmep, 1) + ' bar');
  put('r-camn', fmt(n / 2) + ' rpm'); put('r-overlap', VT.ivo + VT.evc + '°'); put('r-inopen', fmt((180 + VT.ivo + VT.ivc) / (6 * n) * 1000, 1) + ' ms');
  const Tc = (300 * Math.pow(LAB.cr, 0.35)) - 273;
  put('r-tair', fmt(Tc) + ' °C'); put('r-inj', fmt(n / 120, 1) + ' 次/s'); put('r-qinj', fmt(qInj, 0) + ' mg'); put('r-pumpn', fmt(n / 2) + ' rpm');
  put('r-eta', fmt(eta * 100) + '%');
  put('r-ratio', fmt(RING / PINION) + ' : 1');
  // 3.2 齒輪表（t-gears）改由 tr-trb-steps.js 產生（12/22 trb）
  updLab();
}
// 各節專屬控制的讀值（滑桿改變時、每幀都會呼叫；只寫目前說明欄裡有的欄位）
function updLab() {
  TCK.update(); EX.tick();
  const here = k => !!(!ts.drive && ts.open && ts.step === k);   // 布林值：three.js 只有 visible === false 才不畫
  if (AXG.visible !== here(14)) { AXG.visible = here(14); markDirty(); }   // 1.2 座標軸
  // 4.1 控制桿（位置控制）：控制閥依「控制桿位置 − 舉升位置」開到舉升或下降，到位就回中立；離開本節即放開（不影響 4.2 與駕駛模式的舉升鍵）
  if (here(16)) { const e = LAB.lever / 100 - HK.lift; HK.target = LAB.lever / 100; dv.liftUp = e > 0.03 || !!dv.hold16; dv.liftDn = !dv.hold16 && e < -0.03; LAB.own = true; }   // hold16：4.1 小步 4「按住舉升到底」（12/22 trd）
  else if (LAB.own) { dv.liftUp = dv.liftDn = false; LAB.own = false; }
  if (!info.querySelector('.tr-ctl-lab, .res, canvas.anim, output')) return;   // 小步可能只有圖、沒有控制框
  for (const [id, [k, f]] of Object.entries(LC)) { const el = q(id); if (!el) continue; if (!el.dataset.init) { el.value = LAB[k]; el.dataset.init = '1'; } put('o-' + id, f(LAB[k])); }
  const n = ts.target, nA = Math.max(ENG.idle, ts.rpm), run = ts.run && ts.crankT <= 0, w = n * TAU / 60;
  switch (ts.step) {
    case 0: { const i = Math.abs(ratioOf(LAB.gear)), v = run ? Math.abs(vAt(LAB.gear, ts.rpm)) : 0, F = Math.min(Tfull(nA) * i * VEH.eta / VEH.rRear, VEH.mu * VEH.rearShare * VEH.m * 9.81);
      put('r-v', `${fmt(v, 1)} km/h${LAB.gear === 'R' ? '（倒車）' : ''}`); put('r-i', `${fmt(i, 0)} : 1`); put('r-wn', `${fmt(v / 3.6 / VEH.rRear * 60 / TAU, 1)} rpm`);
      put('r-F', `${fmt(F / 1000, 1)} kN${F >= VEH.mu * VEH.rearShare * VEH.m * 9.81 - 1 ? '（受抓地力限制）' : ''}`); put('r-T0', `${fmt(Tfull(nA))} N·m`);
      put('c-v', `= 2π × ${VEH.rRear} × ${fmt(ts.rpm)} ÷ (60 × ${fmt(i, 0)}) = <b>${fmt(v / 3.6, 2)} m/s</b>`); break; }
    case 1: case 2: ES.update(ts.step); break;   // 12/11：2.1、2.2 的小步讀值與小圖（engine-steps.js）
    case 3: { const mAir = AIR.rho * Vd / ENG.cyl * 0.85 * 1e6, lam = mAir / (14.5 * LAB.q), T = ENG.cyl * eta * LAB.q * 1e-6 * LHV * 1e6 / (4 * Math.PI), delay = 6 * n * 1e-3;
      put('r-lam', `${fmt(lam, 2)}${lam < 1.3 ? '（太濃：冒黑煙）' : ''}`, lam < 1.3); put('r-Tq', `${fmt(T)} N·m${T > Tfull(n) * 1.02 ? '（超過原廠全負載，噴油泵會限制）' : ''}`);
      put('r-soc', `上死點${LAB.inj >= delay ? '前' : '後'} ${fmt(Math.abs(LAB.inj - delay), 1)}°（延遲 ${fmt(delay, 1)}°）`, LAB.inj - delay < -5);
      put('c-lam', `= ${fmt(mAir)} mg ÷ (14.5 × ${LAB.q} mg) = <b>${fmt(lam, 2)}</b>`); ES.update(3); break; }
    case 4: { const h = heatCalc(n);
      put('r-tw', `${fmt(CW.T)} °C${CW.T > 100 ? '（過熱）' : ''}`, CW.T > 100); put('r-th', CW.o <= 0 ? '關（0%）' : `${fmt(CW.o * 100)}%`);
      put('r-teq', run ? `${fmt(h.Tw)} °C${h.Tw < CWP.t0 ? '（散熱能力有餘：節溫器只開一部分，水溫停在約 85–90 °C）' : h.Tw > 100 ? '（過熱：會沸騰）' : ''}` : '熄火', run && h.Tw > 100); put('r-qc', fmt(h.Qc / 1000, 1) + ' kW'); put('r-vair', fmt(h.Vair, 2) + ' m³/s');
      put('r-fan', fmt(n * LAB.fan * (HX.belt ? 1 : 0)) + ' rpm'); put('r-flow', fmt(h.Qc / 1000 / (4.18 * 8) * 60, 0) + ' L/min');
      put('c-tw', `T<sub>水</sub> = ${LAB.amb} + ${fmt(h.Qc / 1000, 1)} kW ÷ (${AIR.eps} × ${AIR.rho} × ${fmt(h.Vair, 2)} × ${AIR.cp}) = <b>${fmt(h.Tw)} °C</b>`); break; }
    case 5: { const c = crankCalc();
      put('r-ncr', `${fmt(c.n)} rpm`, !c.ok); put('r-icr', `${fmt(c.I)} A`); put('r-tdrag', `${fmt(Tdrag(LAB.tc))} N·m`); put('r-stn', fmt(c.n * ST.i) + ' rpm');
      put('c-cr2', `I = ${fmt(Tdrag(LAB.tc))} ÷ (${ST.i} × ${ST.k}) = ${fmt(c.I)} A；ω = (${fmt(LAB.vbat, 1)} − ${fmt(c.I)} × ${ST.R}) ÷ ${ST.k} = <b>${fmt(c.n * ST.i * TAU / 60)} rad/s</b>`); break; }
    case 6: { const Tmax = LAB.clMu * LAB.clF * CL.n * CL.rm, k = DT.clampK(LAB.clPed), Te = Tmax * k;   // 12/22 trb：其餘讀值與小圖在 tr-trb-steps.js
      put('c-tc', `= ${fmt(LAB.clMu, 2)} × ${fmt(LAB.clF)} × ${CL.n} × ${CL.rm} × ${fmt(k, 2)} = <b>${fmt(Te)} N·m</b>`); TRB.update(6); break; }
    case 7: { const v = run ? Math.abs(vAt(LAB.gear, ts.rpm)) : 0; put('r-vb', `${fmt(v, 1)} km/h${/^R/.test(LAB.gear) ? '（倒車）' : ''}`);
      const ig = Math.abs(DT.GEAR_I[LAB.gear] || 0), sl = DT.GEAR_KEYS.includes(LAB.gear) ? LAB.gear : null;
      put('c-ig', sl ? `${LAB.gear} 檔：i = <b>${fmt(ig, 2)}</b>，總減速比 ${fmt(ig, 2)} × ${DT.BEVEL} × ${DT.FINAL} = <b>${fmt(ig * DT.BEVEL * DT.FINAL, 1)}</b>` : '');
      TRB.update(7); break; }
    case 8: { const B = B_REAR, st = LAB.bR >= 40, k = st ? 1 : (LAB.bR + B / 2) / (LAB.bR - B / 2); put('r-wratio', `${fmt(k, 2)} 倍`);
      put('c-diff', st ? '直行：R = ∞，外 ÷ 內 = <b>1</b>' : `R = ${fmt(LAB.bR, 1)} m、B = ${fmt(B, 2)} m：外 ÷ 內 = <b>${fmt(k, 2)}</b>`);
      const b8 = bench(); trc.upd(8, { vL: b8 ? b8.vL : 0, vR: b8 ? b8.vR : 0, rW: VEH.rRear }); break; }
    case 9: { const Fs = LAB.pedF * BK.ped * BK.cam * BK.eff, Td = BK.bf * Fs * BK.r, sides = LAB.brk === 'both' ? 2 : 1, Fg = sides * Td * DT.FINAL / VEH.rRear;
      const lim = (sides === 2 ? 1 : 0.5) * VEH.mu * VEH.rearShare * VEH.m * 9.81, F = Math.min(Fg, lim);
      put('r-bkS', `${fmt(Fs)} N`); put('r-bkT', `${fmt(Td)} N·m`); put('r-bkF', `${fmt(F / 1000, 1)} kN${Fg > lim ? '（超過抓地力：車輪鎖死）' : ''}`, Fg > lim);
      put('r-bka', `${fmt(F / VEH.m, 1)} m/s²${Fg > lim ? '（輪胎鎖死）' : ''}`);
      put('c-bk', `= ${fmt(BK.bf, 2)} × ${fmt(Fs)} × ${BK.r} = <b>${fmt(Td)} N·m</b>`);
      const b9 = bench(); trc.upd(9, { vL: b9 ? b9.vL : 0, vR: b9 ? b9.vR : 0, rW: VEH.rRear, Fs, Td }); break; }
    case 11: { SP.update(11); const s = steerCalc(), fl = W.front.find(f => f.left), fr = W.front.find(f => !f.left), Bk = 8.6 * UNIT; put('r-dmean', `${fmt(s.d / D2R, 1)}°`);
      // 理想阿克曼：用連桿解出的外輪角，算內輪「應該」轉多少（cot δ內 = cot δ外 − B ÷ L），和連桿解的內輪角比較
      if (fl && fr && Math.abs(dv.delta || 0) > 0.01) { const left = dv.delta > 0, dOut = Math.abs((left ? fr : fl).ack), dIn = Math.abs((left ? fl : fr).ack), dI = Math.atan(1 / (1 / Math.tan(dOut) - Bk / VEH.L));
        put('r-ackI', `內輪應為 ${fmt(dI / D2R, 1)}°（連桿 ${fmt(dIn / D2R, 1)}°，差 ${fmt((dIn - dI) / D2R, 1)}°）`);
        put('c-ack', `cot ${fmt(dOut / D2R, 1)}° − ${fmt(Bk, 2)} ÷ ${VEH.L} = cot δ<sub>內</sub> → δ<sub>內</sub> = <b>${fmt(dI / D2R, 1)}°</b>`); }
      else put('r-ackI', '直行'); break; }
    case 12: { SP.update(12); const s = dlCalc(); put('r-dlN', `${fmt(s.N / 1000, 2)} kN`); put('r-dlNeed', `${fmt(s.need / 1000, 2)} kN`);
      put('r-dlF', `${fmt(s.F / 1000, 1)} kN`);
      put('r-lock', LAB.dl === 'lock' ? '鎖上（左右同速）' : '放開（左右可不同速）');
      put('r-dlS', s.slip ? '打滑' : '開得出來', s.slip);
      put('c-dl', `放開 = 2 × ${fmt(LAB.muL, 2)} × ${fmt(s.N)} = ${fmt(s.Fopen)} N；鎖上 = (${fmt(LAB.muL, 2)} + ${VEH.mu}) × ${fmt(s.N)} = <b>${fmt(s.Flock)} N</b>`); break; }
    case 13: { const j = jobCalc(), road = LAB.job === 'road';
      put('r-jD', `${fmt(j.D / 1000, 2)} kN`); put('r-jP', `${fmt(j.P / 1000, 1)} kW（${fmt(j.P / 745.7)} hp）`);
      put('r-jL', `${fmt(j.load * 100)}%${j.load > 1 ? '（超過額定功率：要換低檔、放慢）' : j.load > 0.85 ? '（接近滿載）' : ''}`, j.load > 1);
      put('r-jPd', `${fmt(j.Pd / 1000, 1)} kW`); put('r-jPp', road ? '不用' : `${fmt(j.Pp / 1000, 1)} kW`); put('r-jC', road ? '—' : `${fmt(j.cap, 2)} ha/h`);
      put('r-sys', ({ all: '全部系統', engine: '引擎（第 2 章）', drive: '傳動（第 3 章）', hitch: '液壓舉升與三點懸吊（第 4 章）', steer: '轉向、踏板與車輪（第 5、6 章）' })[LAB.sysV]);
      put('c-job', `P = ${fmt(j.D)} N × ${fmt(LAB.jobV / 3.6, 2)} m/s ÷ (${road ? 1 : 0.65} × ${VEH.eta}) + ${fmt(j.Pp)} W = <b>${fmt(j.P / 1000, 1)} kW</b>`); break; }
    case 14: { const s = stabCalc(), lim = s.side / D2R, th = LAB.slope;
      put('r-stS', `${fmt(lim, 1)}°`); put('r-st4', `${fmt(s.side4 / D2R, 1)}°`); put('r-stB', `${fmt(s.back / D2R, 1)}°`);
      put('r-stM', th >= lim ? `會側翻（${th}° ≥ ${fmt(lim, 1)}°）` : th >= lim * 0.6 ? `危險：只剩 ${fmt(lim - th, 1)}° 餘裕` : `穩定（餘裕 ${fmt(lim - th, 1)}°）`, th >= lim * 0.6);
      put('r-stX', `後軸前方 ${fmt(s.x, 2)} m、離地 ${s.h} m（估計值）`); put('r-stF', `${fmt(s.share * 100)}%（總重 ${fmt(s.m)} kg）`);
      put('c-st', `d = ${fmt(B_REAR / 2, 3)} × (${VEH.L} − ${fmt(s.x, 2)}) ÷ √(${VEH.L}² + ${fmt(B_REAR / 2, 3)}²) = ${fmt(s.d, 3)} m；θ = atan(${fmt(s.d, 3)} ÷ ${s.h}) = <b>${fmt(lim, 1)}°</b>`); break; }
    case 15: { const p = ptoCalc(run ? ts.rpm : 0), on = dv.pto && run;
      put('r-ptoS', !run ? '引擎熄火：PTO 不轉' : dv.pto ? `接合：${fmt(p.np)} rpm${Math.abs(ts.rpm - 1970) < 60 ? '（標準 540）' : ts.rpm > 2030 ? '（高於 540：農具轉太快）' : '（低於 540）'}` : '分離（農具不轉）', on && ts.rpm > 2030);
      put('r-ptoN', `${fmt(nA / DT.PTO.i)} rpm`); put('r-ptoStd', `${fmt(540 * DT.PTO.i)} rpm`);
      const q2 = ptoCalc(nA); put('r-ptoT', `${fmt(q2.T)} N·m`); put('r-ptoTe', `${fmt(q2.Te)} N·m（可用 ${fmt(Tfull(nA))}）${q2.ok ? '' : '：引擎拖不動，轉速會掉'}`, !q2.ok);
      put('r-ptoTau', `${fmt(q2.tau, 0)} MPa`);
      put('c-pto', `T = ${fmt(LAB.ptoP * 1000)} W ÷ (2π × ${fmt(nA / DT.PTO.i)} ÷ 60) = <b>${fmt(q2.T)} N·m</b>`);
      trc.upd(15, { rpm: run ? ts.rpm : 0, pto: !!dv.pto && run, T: q2.T, tau: q2.tau }); break; }
    case 16: { const V = HY.stroke * HY.A, Q = HY.disp * (run ? ts.rpm : 0) / 60 / 1e6 * HY.etaV, pL = HY.load * 9.81 * HY.hEnd / (V * HY.etaM) / 1e5;
      const st = dv.liftUp ? (run ? (HY.blocked || HY.endStop ? 'relief' : 'up') : 'dead') : dv.liftDn ? 'down' : 'mid', p = st === 'up' ? pL : st === 'relief' ? HY.pMax : run ? 5 : 0;
      put('r-vS', { up: '舉升', down: '下降', mid: '中立', relief: '釋壓閥打開', dead: '引擎熄火' }[st], st === 'relief' || st === 'dead');
      put('r-vP', `${fmt(p)} bar`); put('r-vW', `${fmt(p * 1e5 * Q / 1000, 2)} kW`);
      put('c-vW', `P = ${fmt(p)} × 10⁵ Pa × ${fmt(Q * 6e4, 1)} L/min ÷ 60000 = <b>${fmt(p * 1e5 * Q / 1000, 2)} kW</b>`); break; }
    case 17: { const h = hitchCalc();
      put('r-hkF', `${fmt(Math.max(0, h.Nf) / 1000, 1)} kN`); put('r-hkR', `${fmt(h.Nr / 1000, 1)} kN`);
      put('r-hkS', `${fmt(Math.max(0, h.share) * 100)}%${h.share <= 0 ? '，前輪離地' : h.share < 0.2 ? '，太輕' : ''}`, h.share < 0.2);
      put('r-hkB', h.mb > 0 ? `${fmt(Math.ceil(h.mb / 10) * 10)} kg` : '不需要');
      put('r-hkT', TS.phase === 'loading' ? '載入農具模型中…' : TS.phase === 'install' ? '安裝中…' : TS.phase === 'remove' ? '卸下中…' : TS.kind ? `已掛上 ${TL.TOOLS[TS.kind].name}` : '沒有農具（滑桿是假想農具）');
      put('c-hk', `N<sub>前</sub> = ${fmt((1 - VEH.rearShare) * VEH.m * 9.81)} − ${fmt(LAB.toolM)} × 9.81 × ${fmt(LAB.dTool, 2)} ÷ ${VEH.L} = <b>${fmt(h.Nf)} N</b>`); break; }
    case 19: TY.update(); break;
    case 20: break;
    case 18: { const s = slipCalc(), vw = run ? Math.abs(vAt(LAB.gear, ts.rpm)) : 0;
      put('r-slF', `${fmt(Math.max(0, s.F) / 1000, 1)} kN`, s.F < (TL.TOOLS.plow.draft || 0)); put('r-slV', `${fmt(vw * (1 - LAB.slip / 100), 1)} km/h`); put('r-slTE', `${fmt(s.te * 100)}%`); put('r-slN', `${fmt(s.Nr / 1000, 1)} kN`);
      put('c-sl', `F = ${SOIL[LAB.soil].mu} × (1 − e<sup>−${SOIL[LAB.soil].k} × ${fmt(LAB.slip / 100, 2)}</sup>) × ${fmt(s.Nr)} − ${SOIL[LAB.soil].crr} × ${fmt((VEH.m + LAB.ballR) * 9.81)} = <b>${fmt(s.F)} N</b>`); TY.update(); break; }
  }
}

// ---------- 迷你圖 ----------
function drawPiston(th) {
  const c = q('cv-pis'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted, line } = p;
  const Lp = 6, Bp = 16, X = a => Lp + a / 720 * (w - 2 * Lp), smin = L - R, smax = L + R, Y = s => 8 + (smax - s) / (smax - smin) * (h - Bp - 16);
  const cols = { pow: '#ff6b35', ex: '#9aa1a9', in: '#74c0fc', comp: '#4c6ef5' };
  [[0, 'pow'], [180, 'ex'], [360, 'in'], [540, 'comp']].forEach(([a, k]) => { g.fillStyle = cols[k] + '33'; g.fillRect(X(a), 4, X(a + 180) - X(a), h - Bp - 6); g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; g.fillText(STROKE_TXT[k], X(a) + 4, 15); });
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); for (let a = 0; a <= 720; a += 4) { const s = pinY(a * D2R); a ? g.lineTo(X(a), Y(s)) : g.moveTo(X(a), Y(s)); } g.stroke();
  const ψ = phaseOf(0, th); g.fillStyle = '#d9480f'; g.strokeStyle = '#1c2a3a'; g.beginPath(); g.arc(X(ψ), Y(pinY(ψ * D2R)), 4.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText('第 1 缸活塞位置 · 0–720°', Lp, h - 3);
  put('c-pis', `第 1 缸 φ = ${fmt(ψ % 360)}°：s = <b>${fmt(pinY(ψ * D2R) * UNIT * 1000)} mm</b>`);
}
function drawValve(th) {
  const c = q('cv-valve'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted } = p;
  const Lp = 6, X = a => Lp + a / 720 * (w - 2 * Lp), Y = l => h - 18 - l * (h - 34);
  for (const [k, col] of [['ex', '#a0714d'], ['in', '#4dabf7']]) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); for (let a = 0; a <= 720; a += 3) { const y = Y(liftOf(a, k)); a ? g.lineTo(X(a), y) : g.moveTo(X(a), y); } g.stroke(); }
  g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; [[0, 'TDC 點火'], [180, 'BDC'], [360, 'TDC'], [540, 'BDC']].forEach(([a, t]) => { g.fillRect(X(a), h - 18, 1, 4); g.fillText(t, X(a) + 2, h - 6); });
  g.fillStyle = '#a0714d'; g.fillText('排氣門', X(220), 14); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(420), 14);
  const ψ = phaseOf(0, th); g.strokeStyle = '#1c2a3a'; g.beginPath(); g.moveTo(X(ψ), 6); g.lineTo(X(ψ), h - 18); g.stroke();
}
function drawHeat() {
  const c = q('cv-heat'); if (!c || !c.offsetParent) return; const p = prep(c); if (!p) return; const { g, w, h, muted } = p;
  const parts = [['曲軸功', eta, '#3f63c9'], ['冷卻水', 0.28, '#1c9fb3'], ['排氣', 0.31, '#9aa1a9'], ['其他', 1 - eta - 0.59, '#ced4da']];
  let x = 0; parts.forEach(([t, f, col]) => { const ww = f * w; g.fillStyle = col; g.fillRect(x, 18, ww - 2, 34); g.fillStyle = muted; g.font = '10px "Noto Sans TC", sans-serif'; g.fillText(`${t} ${fmt(f * 100)}%`, x + 2, 66); x += ww; });
  g.fillText(`燃料功率 ${fmt(mf / 1000 * LHV * 1000, 1)} kW（額定點，估計值）`, 0, 12);
}
function drawCylTable(th) {
  const t = q('t-cyl'); if (!t) return;
  t.innerHTML = '<tr><th>汽缸</th>' + CYL_X.map((_, i) => `<th>${i + 1}</th>`).join('') + '</tr><tr><td>行程</td>' + CYL_X.map((_, i) => { const s = STROKE(phaseOf(i, th)); return `<td><span class="tag-${s}">${STROKE_TXT[s]}</span></td>`; }).join('') + '</tr>';
}

// ---------- 鏡頭 ----------
let tween = null;
// 1.1 用：鏡頭平滑移到指定的 [位置, 目標]（車身座標），規則同 goShot
const roomK = w => Math.max(1, Math.min(1.18, (legend.offsetWidth + 640) / Math.max(1, w - legend.offsetWidth)));   // 右上目錄占掉的寬度：畫面越窄，鏡頭退得越多（最多 18%）
function flyShot([p, t], d) {   // d：移動毫秒（自動講解用，預設 900）
  if (ORB) ORB.clear();
  const P0 = new THREE.Vector3(...p).applyMatrix4(veh.matrixWorld), T0 = new THREE.Vector3(...t).applyMatrix4(veh.matrixWorld);
  const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight, asp = w / Math.max(1, h);
  if (w < 600) P0.sub(T0).multiplyScalar(Math.max(1.35, 1.2 / Math.max(0.3, asp))).add(T0); else if (ts.open && d === undefined) P0.sub(T0).multiplyScalar(roomK(w)).add(T0);
  if (reduceMotion) { camera.position.copy(P0); controls.target.copy(T0); tween = null; controls.update(); markDirty(); return; }
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: P0, t: T0, d }; markDirty();
}
const fadeTo = t => setTimeout(() => { if (ORB && ts.open && !ts.drive) ORB.focus(new THREE.Vector3(...t).applyMatrix4(veh.matrixWorld), false); }, 950);   // 鏡頭到位後淡出遮擋（mach-orbit.js）
function goShot(now) {
  if (ORB) ORB.clear();   // 重設視角、小節鏡頭、駕駛模式：旋轉中心回到預設（mach-orbit.js）
  const [p, t] = STEPS[ts.open ? ts.step : 0].shot, P0 = new THREE.Vector3(...p).applyMatrix4(veh.matrixWorld), T0 = new THREE.Vector3(...t).applyMatrix4(veh.matrixWorld);
  const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight, asp = w / Math.max(1, h);   // 直接讀畫面尺寸：剛切進本頁時 ResizeObserver 還沒更新 camera.aspect
  if (w < 600 && !ts.open) { const C = new THREE.Vector3(-6.5, -2.5, 0).applyMatrix4(veh.matrixWorld); P0.add(C).sub(T0); T0.copy(C); }   // 整機視角：窄螢幕對準車身中心（車長約 26 單位）
  if (w < 600) P0.sub(T0).multiplyScalar(Math.max(1.35, (ts.open ? 1.2 : 1.6) / Math.max(0.3, asp))).add(T0);   // 手機直式畫面較窄，鏡頭拉遠
  else if (ts.open) P0.sub(T0).multiplyScalar(roomK(w)).add(T0);
  if (ts.open && trc.fade(ts.step)) fadeTo(t);   // 重設視角時，擋住的外殼也要淡出
  if (now || reduceMotion) { camera.position.copy(P0); controls.target.copy(T0); tween = null; controls.update(); return; }
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: P0, t: T0 };
}
// 模型建好：疊層收起、畫面淡入（js/topics/mach-intro.js）；直接進整機視角時播開場環繞（約 2.6 s，可略過；減少動態時不播）
function showReady(err) {
  if (err || reduceMotion || ts.open || ts.drive || !active()) { MI.ready('tractor', canvas, err); return; }
  goShot(true);
  const tw = tween = MI.intro(camera.position.clone(), controls.target.clone(), camera, controls, () => { if (tween && tween.intro) { tween = null; goShot(true); markDirty(); } }, 2600, veh);
  markDirty();
  MI.ready('tractor', canvas, err, () => { if (tween === tw) tw.go(); });   // 畫面淡入時才開始環繞
}
MI.bindSkip(canvas);

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; labLayer.setAttribute('aria-hidden', 'true'); stage.appendChild(labLayer);   // 3D 標籤只是視覺提示，螢幕閱讀器不念
const labEls = [];
const wp = (o, x = 0, y = 0, z = 0) => veh.worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z))).toArray();   // 車身座標
// 1.1 按了三條動力路線之一：鏡頭在車尾，改標那條路線上的零件
const OUT_LAB = {
  tow: [['牽引桿', [-17.6, -3.95, 0]], ['後輪', [-12.6, -0.6, -4.6]], ['變速箱', [-10.2, -0.6, 0.6]], ['最終減速殼', [-12.6, -1.2, 3.4]]],
  pto: [['動力輸出軸', [-16.1, -2.45, 0.2]], ['後橋', [-13.2, -1.2, 0]]],
  lift: [['舉升臂', [-15.2, 0.75, -1.9]], ['上拉桿', [-16.3, 2.1, 0]], ['下拉桿', [-16.5, -2.9, -1.9]], ['舉升器（油缸在裡面）', [-12.4, -1.5, -0.7]]] };
const LABELS = [
  () => [['引擎', [-4, 1.4, 1.2], 'engine'], ['離合器殼', [-6.3, -1.0, 1.3], 'drive'], ['變速箱', [-9.5, -1.3, 1.3], 'drive'], ['後橋（差速器、最終減速）', [-12.8, 0.5, 2.2], 'drive'], ['液壓舉升', [-16.5, 1.2, 0], 'hitch'], ['PTO 輸出軸', [-16.1, -2.45, 0.2], 'drive'], ['排檔桿', [-9.2, 0.75, 0.5], 'drive'], ['散熱器', [-0.4, 2.0, 1.2], 'cooling']],   // 第 3 項：所屬系統；只看某系統時隱藏其他系統的標籤（12/22）
  () => DE && DE.mix > 0.5 ? ES.labels(1) : [['活塞', wp(pistons[0], 0, PIN_UP, 0.3)], ['連桿', wp(rods[1], 0, L * 0.5, 0.1)], ['曲軸', [CYL_X[2], CR.y - 0.35, 0.35]], ['飛輪', [FLY_X, CR.y + FLY_R + 0.15, 0.2]], ['缸頭', [CYL_X[3] - 0.2, HEAD_TOP - 0.05, 0.75]]],
  () => DE && DE.mix > 0.5 ? ES.labels(2) : [['凸輪軸', [CYL_X[3], CAM.y - 0.2, CAM.z]], ['推桿', [CYL_X[1] + 0.16, -0.95, -0.5]], ['搖臂', [CYL_X[2] + 0.16, ROCK.y + 0.12, ROCK.z]], ['進氣門', [CYL_X[0] + 0.16, DECK + 0.1, 0.12]], ['排氣門', [CYL_X[0] - 0.16, DECK + 0.1, 0.12]]],
  () => ES.labels(3),   // 12/23：跟著小步（tr-fuel.js）
  () => ES.labels(4),
  () => [['起動馬達', wp(starter, 0.5, 0.3, 0)], ['小齒輪', wp(starter, 0, PO.y - 0.3, PO.z)], ['飛輪齒圈', [FLY_X, CR.y - FLY_R * 0.35, FLY_R * 0.94]], ['電瓶（左右各一）', [-6.22, 0.5, 0.75]]],
  () => TRB.labels(6),   // 12/22 trb：拆解時標籤跟著零件（tr-trb-steps.js）
  () => TRB.labels(7),
  () => trc.labels(8, [['盤形齒輪', [DT.DIFF_X - 0.35, -1.78, -0.15]], ['小齒輪', [DT.DIFF_X + 0.75, -2.2, -0.2]], ['行星小齒輪', [DT.DIFF_X, -2.2, 0.1]], ['半軸', [DT.DIFF_X, -2.3, 1.0]]]),
  () => trc.labels(9, [['煞車鼓', [DT.DIFF_X, DT.HY + 0.65, 1.55]], ['大齒圈', [DT.AX_X - 0.35, -1.55, 2.4 + DT.TRACK_DZ]], ['小齒輪', [DT.DIFF_X, DT.AX_Y + DT.DROP + 0.25, 2.55 + DT.TRACK_DZ]], ['輪軸凸緣', [DT.AX_X, -2.4, 2.75 + DT.TRACK_DZ]], ['喇叭管', [DT.DIFF_X, DT.HY + 0.5, 2.6]], ['半軸', [DT.DIFF_X, DT.HY + 0.1, 0.8]]]),
  () => (TRD && TRD.labels(10)) || [['舉升臂', [-14.8, 0.6, 1.9]], ['提升桿', [-17.2, -1.0, 1.9]], ['下拉桿', [-16.5, -2.9, 1.9]], ['油缸', [-12.3, -1.0, 0.3]], ['搖臂軸', [-13.7, -0.25, 0.5]], ['齒輪泵（引擎前方）', [-2.07, -0.85, 2.0]], ['壓力管', [-9.2, -1.55, 1.3]]],
  () => (SP && SP.labels(11)) || [['轉向搖臂', [-7.42, -1.4, -0.9]], ['直拉桿', [-3.8, -1.95, -1.3]], ['中央轉向臂', [-0.2, -2.3, -0.6]], ['橫拉桿', [-1.27, -2.7, -2.0]], ['轉向節', [-0.3, -3.0, -3.9]]],
  () => (SP && SP.labels(12)) || [['離合器踏板', [-8.1, -1.8, -1.85]], ['煞車踏板（左、右）', [-8.1, -1.8, 1.9]], ['煞車連桿', [-10.5, -3.6, 1.55]], ['橫軸', [DT.PED.piv.x, DT.PED.piv.y - 0.3, 0]], ['手煞車', [-9.6, 0.1, 1.5]], ['差速鎖', [DT.AX_X, -1.9, 0.6]]],
  // 13–18：1.1、1.2、3.6、4.1、4.3、6.1
  () => OUT_LAB[LAB.out] || LABELS[0](),
  () => { const s = stabCalc(), g = -6.7; return [['x 前（ISO 8855）', [DT.AX_X + 6.2, g, 0]], ['y 左', [DT.AX_X, g, -6.2]], ['z 上', [DT.AX_X, g + 6.2, 0]], ['重心（估計值）', [DT.AX_X + s.x / UNIT, g + s.h / UNIT, 0]], ['前軸擺動點', [DT.AX_X + VEH.L / UNIT, -2.6, 0]], ['原點：後軸中心下方地面', [DT.AX_X, g, 0]]]; },
  () => trc.labels(15, [['PTO 引擎側齒輪', [DT.PTO.xF, DT.PTO.y + 0.6, DT.PTO.z]], ['PTO 傳動軸', [-11.5, DT.PTO.y, DT.PTO.z + 0.1]], ['撥爪離合', [DT.PTO.xDog, DT.PTO.y + 0.4, DT.PTO.z]], ['PTO 輸出軸（1-3/8 吋 6 齒）', [-16.1, -2.45, 0.2]]]),
  () => (TRD && TRD.labels(16)) || [['齒輪泵（正時齒輪帶動）', [-2.07, -0.85, 2.0]], ['壓力管：泵 → 舉升器', [-4.6, -2.9, 1.45]], ['回油管：殼內 → 泵', [-6.1, -3.9, 1.45]], ['舉升器（控制閥＋油缸）', [-12.8, -0.6, 0.6]], ['控制桿', wp(QUAD.lever, 0, 0.3, 0)], ['舉升臂', [-14.8, 0.6, 1.9]]],
  () => (TRD && TRD.labels(17)) || [['上拉桿', [-16.6, 0.2, 0]], ['下拉桿（左右）', [-16.5, -2.9, 1.9]], ['提升桿', [-17.2, -1.0, 1.9]], ['舉升臂', [-14.8, 0.6, 1.9]], ['PTO 輸出軸', [-16.1, -2.45, 0.2]]],
  () => TY.labels() || [['後輪（人字紋）', [DT.AX_X, 2.2, -6.0]], ['前輪（肋紋）', [-0.1, -0.6, -4.3]], ['輪轂與喇叭管', [DT.AX_X, -2.4, -4.4]], ['擺動前軸', [-0.2, -2.6, 0]]],
  () => TY.labels() || [],
  () => TCK.labels(),
];
// 窄畫面（手機、說明欄打開時 3D 只剩一半）：標籤只留最重要的幾個，避免互相疊住。陣列＝該節標籤的重要順序（索引），沒列的照原順序
const LPRI = { 0: [0, 3, 2, 4, 7, 1, 5, 6], 7: [0, 5, 1, 2, 3, 4], 10: [3, 0, 2, 4, 1, 5], 11: [2, 3, 4, 0, 1], 12: [0, 1, 5, 2, 3, 4] };
function drawLabels(L, k = 0) {
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  const lim = w < 600 ? (ts.open ? 3 : 5) : 99, keep = new Set((LPRI[k] || L.map((_, i) => i)).slice(0, lim));
  const lgR = w >= 760 && !legend.hidden && legend.offsetWidth ? [w - legend.offsetWidth - 34, legend.offsetTop + legend.offsetHeight + 8] : null;
  while (labEls.length < L.length) { const el = document.createElement('div'); el.className = 'slab'; labLayer.appendChild(el); labEls.push(el); }
  labEls.forEach((el, i) => { const it = L[i]; if (!it || !keep.has(i) || tween || !model.root || vcam.chase || ts.drive || (it[2] && ts.iso && !ts.iso.includes(it[2]))) { el.style.display = 'none'; return; }
    v.set(...it[1]).applyMatrix4(veh.matrixWorld).project(camera); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) {   // 畫面外的零件不標（原本會被推回來黏在畫面邊緣）
      el.style.display = 'none'; return; }
    if (lgR && (v.x * 0.5 + 0.5) * w > lgR[0] && (-v.y * 0.5 + 0.5) * h < lgR[1]) { el.style.display = 'none'; return; }   // 被右上目錄蓋住的標籤不畫
    const txt = w < 600 ? it[0].replace(/（[^）]*）/g, '') : it[0];   // 窄畫面：括號裡的補充字省略
    el.style.display = ''; if (el.innerHTML !== txt) el.innerHTML = txt; el.className = 'slab'; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; });
  window.fixLabels && window.fixLabels(labEls, w, h);
}

// ---------- 地面 ----------
const grid = new THREE.GridHelper(60, 30, 0xb8c1cc, 0xdde2e8); grid.position.set(-8, -6.79, 0); scene.add(grid);


// ---------- 駕駛台（像無人機的遙控器：疊在 3D 畫面左下） ----------
const drv = document.createElement('div'); drv.className = 'rc trc'; drv.setAttribute('role', 'group'); drv.setAttribute('aria-label', '曳引機駕駛台'); stage.appendChild(drv);
drv.innerHTML = `<div class="rc-head"><b>駕駛</b><button type="button" class="rc-help" id="d-help" aria-label="駕駛操作說明" aria-expanded="false">!</button><span class="chip" id="d-state">停止</span>
    <button type="button" class="tool-btn" id="d-auto" aria-pressed="true" title="自動排檔">自動</button><button type="button" class="tool-btn" id="d-reset">回原位</button><button type="button" class="tool-btn" id="d-mini" aria-label="收合駕駛台" title="收合">－</button></div>
  <div class="trc-body">
    <div class="trc-wheel" id="d-wheel" role="img" aria-label="方向盤：左右拖曳，或按鍵盤 A／D"><i></i><span>方向</span></div>
    <div class="trc-mid">
      <div class="seg trc-gear" id="d-gear" role="group" aria-label="檔位" style="grid-template-columns:repeat(9,1fr)">${GEARS.map(([k]) => `<button type="button" data-v="${k}" aria-label="${k === 'N' ? '空檔' : k === 'R' ? '倒檔' : k === 'R2' ? '高速倒檔' : k + ' 檔'}">${k}</button>`).join('')}</div>
      <label class="trc-thr"><span>手油門</span><input type="range" id="d-thr" min="${ENG.idle}" max="${ENG.rated}" step="10"></label>
      <div class="trc-ped"><button type="button" class="tool-btn trc-gas" data-hold="gasBtn">油門 W</button><button type="button" class="tool-btn" data-hold="brkBtn">煞車／倒車 S</button><button type="button" class="tool-btn" data-hold="clutch">離合器</button></div>
      <div class="trc-ped" style="grid-template-columns:repeat(4,1fr)"><button type="button" class="tool-btn" data-hold="bL">左煞</button><button type="button" class="tool-btn" data-hold="bR">右煞</button><button type="button" class="tool-btn" id="d-pto" aria-pressed="false">PTO</button><button type="button" class="tool-btn" id="d-cam" aria-pressed="false">跟車</button></div>
      <div class="seg" id="d-tool" role="group" style="grid-template-columns:repeat(4,1fr)"><button type="button" data-v="" aria-pressed="true">無農具</button><button type="button" data-v="plow">犁</button><button type="button" data-v="tiller">旋耕機</button><button type="button" data-v="mower">割草機</button></div>
      <div class="trc-ped"><button type="button" class="tool-btn" data-hold="liftUp">舉升 U</button><button type="button" class="tool-btn" data-hold="liftDn">下降 J</button><button type="button" class="tool-btn" id="d-lock" aria-pressed="false">差速鎖 L</button></div>
    </div>
  </div>
  <div class="rc-diag" id="d-diag"></div>
  <div class="rc-pop" id="d-pop" hidden><b>操作</b>
    <table><tr><td><kbd>W</kbd></td><td>油門。空檔時會自動入 1 檔起步。</td></tr><tr><td><kbd>S</kbd></td><td>前進時是煞車。停住後繼續按，會入倒檔往後退。</td></tr><tr><td><kbd>A</kbd><kbd>D</kbd></td><td>往左、往右轉方向盤，放開就回正。</td></tr><tr><td><kbd>+</kbd><kbd>−</kbd></td><td>手油門。放開 W 以後，引擎維持在這個轉速。</td></tr>
    <tr><td><kbd>1</kbd>–<kbd>6</kbd><kbd>N</kbd><kbd>R</kbd></td><td>手動換檔，離合器會自動踩，「自動」排檔跟著關掉。倒檔時再按一次 <kbd>R</kbd>，換成高速倒檔 R2。</td></tr><tr><td><kbd>Shift</kbd></td><td>踩住離合器，引擎和車輪分開。</td></tr><tr><td><kbd>Space</kbd></td><td>兩側一起煞車。</td></tr><tr><td><kbd>Q</kbd><kbd>E</kbd></td><td>只煞左輪、只煞右輪。邊轉邊按，掉頭的半徑會變小。</td></tr><tr><td><kbd>L</kbd></td><td>差速鎖，左右後輪變成同速。鎖著的時候不好轉彎。</td></tr>
    <tr><td><kbd>U</kbd><kbd>J</kbd></td><td>舉升、放下農具。轉彎前先舉起來。</td></tr><tr><td><kbd>P</kbd></td><td>接合、分離 PTO。旋耕機和割草機要接上才會轉。</td></tr><tr><td>農具</td><td>選一種，車子會自己掛上去。放到地上往前開，就開始翻土或割草。</td></tr><tr><td><kbd>C</kbd></td><td>跟車視角。拖曳可以看四周，放手後慢慢轉回車尾。</td></tr></table>
    <p>引擎熄火就開不動，到 2.5 按「起動」。車速和車重是估計值。</p></div>`;
const dq = id => drv.querySelector('#' + id);
const markGear = () => dq('d-gear').querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === dv.gear));
let clutchT = 0;
function shift(g, auto) { if (!GEARS.some(x => x[0] === g)) return; if (!auto && /^([1-6]|R2)$/.test(g)) setAuto(false); dv.gear = g; clutchT = 0.35; markGear(); }
dq('d-gear').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) shift(b.dataset.v); });
const thr = dq('d-thr'); thr.value = ts.target;
const setThr = v => { dv.hand = ts.target = Math.max(ENG.idle, Math.min(ENG.rated, v)); thr.value = dv.hand; const r = q('t-rpm'); if (r) r.value = ts.target; upd(); };
thr.addEventListener('input', () => setThr(+thr.value));
drv.querySelectorAll('[data-hold]').forEach(b => { const k = b.dataset.hold, set = on => { if (k === 'clutch') dv.clutch = on; else dv[k] = on; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => set(false));
  // 鍵盤：按鈕有焦點時，按住 Enter／Space＝按住這個鈕；不往上傳，避免 Space 同時觸發全域的「兩側煞車」
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) set(true); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); set(false); } });
  b.addEventListener('blur', () => set(false));
  b.setAttribute('aria-label', b.textContent.trim() + '（按住）'); });
const wheelEl = dq('d-wheel');
wheelEl.addEventListener('pointerdown', e => { wheelEl.setPointerCapture(e.pointerId); dv.dragging = true; const r = wheelEl.getBoundingClientRect(), cx = r.left + r.width / 2;
  const mv = ev => { dv.steerT = Math.max(-1, Math.min(1, -(ev.clientX - cx) / (r.width / 2))); }; mv(e);
  const up = () => { dv.dragging = false; dv.steerT = 0; wheelEl.removeEventListener('pointermove', mv); wheelEl.removeEventListener('pointerup', up); wheelEl.removeEventListener('pointercancel', up); };
  wheelEl.addEventListener('pointermove', mv); wheelEl.addEventListener('pointerup', up); wheelEl.addEventListener('pointercancel', up); });
dq('d-reset').addEventListener('click', resetDrive);
dq('d-mini').setAttribute('aria-expanded', 'true');
const setMini = m => { const b = dq('d-mini'); drv.classList.toggle('mini', m); b.textContent = m ? '＋' : '－'; b.title = m ? '展開' : '收合'; b.setAttribute('aria-label', m ? '展開駕駛台' : '收合駕駛台'); b.setAttribute('aria-expanded', !m); };
dq('d-mini').addEventListener('click', () => setMini(!drv.classList.contains('mini')));
if (matchMedia('(max-width: 860px)').matches) setMini(true);   // 手機：先只留方向盤、踏板、農具、舉升；按 ＋ 才展開檔位、手油門、單邊煞車
dq('d-tool').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) chooseTool(b.dataset.v || null); });
function setAuto(on) { dv.auto = on; dq('d-auto').setAttribute('aria-pressed', on); }
dq('d-auto').addEventListener('click', () => setAuto(!dv.auto));
const setLock = on => { dv.lock = on; dq('d-lock').setAttribute('aria-pressed', on); };
dq('d-lock').addEventListener('click', () => setLock(!dv.lock));
const setPto = on => { dv.pto = on; dq('d-pto').setAttribute('aria-pressed', on); };
dq('d-pto').addEventListener('click', () => setPto(!dv.pto));
const dHelp = dq('d-help'), dPop = dq('d-pop');
dHelp.addEventListener('click', e => { e.stopPropagation(); dPop.hidden = !dPop.hidden; dHelp.setAttribute('aria-expanded', !dPop.hidden); });
document.addEventListener('click', e => { if (!dPop.hidden && !e.target.closest('#d-pop')) { dPop.hidden = true; dHelp.setAttribute('aria-expanded', false); } });
// 手機版「駕駛 ▾」收合：標題當按鈕用，aria-expanded 跟著同步；鍵盤 Enter／Space 也能展開
const dHead = drv.querySelector('.rc-head b'); dHead.setAttribute('role', 'button'); dHead.tabIndex = 0; dHead.setAttribute('aria-expanded', 'false');
const dHeadTg = () => dHead.setAttribute('aria-expanded', drv.classList.toggle('open'));
drv.addEventListener('click', e => { if (e.target.closest('.rc-head b')) dHeadTg(); });
const dbtnOpen = () => { if (matchMedia('(max-width: 860px)').matches && !drv.classList.contains('open')) dHeadTg(); };   // 手機進入駕駛模式：駕駛台直接打開
dHead.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); dHeadTg(); } });
const DRIVE_STEPS = new Set([0, 6, 7, 8, 9, 10, 11, 12]);
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range';
addEventListener('keydown', e => {
  if (!active() || !ts.drive || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'c') { setChase(!vcam.chase); return; }
  if (k === '=' || k === '+') { setThr(dv.hand + 100); return; }
  if (k === '-') { setThr(dv.hand - 100); return; }
  if (k === 'shift') { dv.clutch = true; return; }
  if (k === 'p') { setPto(!dv.pto); return; }
  if (k === 'l') { setLock(!dv.lock); return; }
  if (k === 'u' || k === 'j') { dv.keys.add(k); return; }
  if (/^[rn1-6]$/.test(k)) { shift(k === 'r' && dv.gear === 'R' ? 'R2' : k.toUpperCase()); return; }   // 12/22：倒檔中再按 R → 高速倒檔
  if (['w', 's', 'a', 'd', 'q', 'e', ' ', 'arrowup', 'arrowleft', 'arrowright', 'arrowdown'].includes(k)) { dv.keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === 'shift') dv.clutch = false; dv.keys.delete(k); });
addEventListener('blur', () => { dv.keys.clear(); dv.clutch = false; });
function updDrive() {
  drv.hidden = !ts.drive;
  const kmh = dv.v * 3.6, i = ratioOf(dv.gear);
  put('o-t-rpm', `手油門 ${fmt(dv.hand)}／實際 ${fmt(ts.rpm)} rpm`);
  dq('d-state').textContent = `${dv.v < -0.05 ? '−' : ''}${fmt(Math.abs(kmh), 1)} km/h`;
  wheelEl.querySelector('i').style.transform = `rotate(${-dv.steer * 120}deg)`;
  const msg = !ts.run ? '引擎熄火了，到 2.5 按「起動」。' : dv.gear === 'N' ? '按住 W 往前開，按住 S 倒車。想自己換檔，按 1–6 或 R。' : dv.clutch || clutchT > 0 ? '離合器踩著，引擎的動力傳不到車輪。' : `${GEARS.find(x => x[0] === dv.gear)[1]}，總減速比 ${fmt(Math.abs(i), 0)}：1`;
  dq('d-diag').textContent = msg;
  put('r-v', `${fmt(kmh, 1)} km/h`); put('r-i', i ? `${fmt(Math.abs(i), 0)} : 1` : '—（空檔）');
  put('r-wn', `${fmt(Math.abs(dv.v) / VEH.rRear * 60 / TAU, 1)} rpm`); put('r-F', `${fmt(Math.abs(dv.F) / 1000, 1)} kN`);
  const fl = W.front.find(f => f.left), fr = W.front.find(f => !f.left);
  put('r-ack', Math.abs(dv.delta || 0) > 0.01 && fl && fr ? `左 ${fmt(Math.abs(fl.ack) / D2R, 1)}°／右 ${fmt(Math.abs(fr.ack) / D2R, 1)}°` : '直行');
  { const dd = Math.abs(dv.delta || 0), R = VEH.L / Math.tan(dd), Bk = 8.6 * UNIT; put('r-ackT', dd > 0.01 ? `${fmt(Math.atan(VEH.L / (R - Bk / 2)) / D2R, 1)}°` : '直行'); }
  put('r-Rturn', Math.abs(dv.delta || 0) > 0.01 ? `${fmt(VEH.L / Math.tan(Math.abs(dv.delta)), 1)} m` : '∞');
}
markGear();

// ---------- 跟車鏡頭（像 GTA）：鏡頭跟著車移動與轉向；拖曳可環視，放手 1.5 秒後慢慢轉回車後 ----------
const vcam = { chase: false, chaseSet: false, user: 0 };
controls.addEventListener('start', () => { vcam.user = performance.now(); tween = null; });
const CHASE_T = new THREE.Vector3(-15, -2.2, 0), CHASE_P = new THREE.Vector3(-71, 13.6, 13);   // 車身座標：看後輪與農具，從車後右上方（右側看得到翻土落下的那一面），地平線留在畫面上方
const CAM0 = { fov: camera.fov, far: camera.far, near: camera.near, max: controls.maxDistance }, CAMD = { fov: 38, far: 2600, near: 0.8, max: 190 };   // 駕駛模式：視角較寬、看得到遠景
const CHASE_AZ = Math.atan2(CHASE_P.x - CHASE_T.x, CHASE_P.z - CHASE_T.z) - Math.atan2(-1, 0);
function setChase(on) {
  vcam.chase = on; const b = drv.querySelector('#d-cam'); if (b) b.setAttribute('aria-pressed', on);
  if (!on) return;
  const k = stage.clientWidth < 600 ? 1.45 : 1, T = CHASE_T.clone().applyMatrix4(veh.matrixWorld);
  const P0 = CHASE_P.clone().sub(CHASE_T).multiplyScalar(k).add(CHASE_T).applyMatrix4(veh.matrixWorld);
  tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: P0, t: T };
}
const _D = new THREE.Matrix4(), _o = new THREE.Vector3();
function followCam(dt, M0) {
  _D.copy(veh.matrixWorld).multiply(M0.invert());                              // 這一幀車子的位移＋轉向，鏡頭照套
  camera.position.applyMatrix4(_D); controls.target.applyMatrix4(_D);
  if (!vcam.chase) return;
  const T = CHASE_T.clone().applyMatrix4(veh.matrixWorld);
  _o.copy(camera.position).sub(controls.target); controls.target.lerp(T, Math.min(1, dt * 3)); camera.position.copy(controls.target).add(_o);
  if (performance.now() - vcam.user > 1500 && Math.abs(dv.v) > 0.2) {          // 沒在拖曳且車在動：方位角慢慢回到車後
    const h = Math.hypot(_o.x, _o.z), az = Math.atan2(_o.x, _o.z), azD = Math.atan2(-Math.cos(dv.psi), Math.sin(dv.psi)) + CHASE_AZ;
    let d = azD - az; d = Math.atan2(Math.sin(d), Math.cos(d));
    const a2 = az + d * Math.min(1, dt * 1.8); _o.x = Math.sin(a2) * h; _o.z = Math.cos(a2) * h;
    camera.position.copy(controls.target).add(_o);
  }
}
dq('d-cam').addEventListener('click', () => setChase(!vcam.chase));

// ---------- 重設視角、切換、迴圈 ----------
// ---------- 駕駛模式：平常不顯示駕駛台；進入後裝回右後輪、放下引擎蓋、關掉剖切，切換跟車視角 ----------
const HOOD_CLOSE = -60 * D2R;   // 引擎蓋掀起角度（教具影片 walk2_t34–35、t62 目測約 60°，有一支撐桿）
// 引擎蓋切割線與鉸鏈都移到儀表板前緣（使用者 11/26 回報；照片 d6454ae6：教具掀開的引擎蓋立在儀表板前、方向盤前方，油箱留在引擎上）：
//   HOOD_P0 = build3.py 掀開時用的舊鉸鏈；HOOD_CUT = 新切割線（儀表板前緣，由模型頂點量得：平台頂面到 x -6.85 都是 y 1.64～1.68，x -6.9 起升高）；
//   HOOD_P1 = 新鉸鏈（估計值，和 tractor-hero.js 一致）：切割線上、平台頂面高度。前方的蓋子往上掀，鉸鏈後面沒有蓋子，不會碰到儀表板
//   做法：原引擎蓋（已掀開）先繞舊鉸鏈轉回關閉；SPLITS 拆出的車身頂面（名稱 *_hood，本來就是關閉位置）直接掛上；
//   樞軸 rotation.z = 0 是掀開 57°，= HOOD_CLOSE 時關閉（關閉位置和原本完全相同，駕駛模式蓋上時貼合）
// 12/03 幫手 R2 曾判斷教具只有短蓋板；12/03 Q1b 依使用者更正：影片 walk2_t34–35、t62 掀起的就是整片長引擎蓋。tractor-model.js 已把原引擎蓋烘成關閉姿勢（HOOD_P0 不再用），
//   長蓋（hood）與 SPLITS 拆出的車身頂面（cowl）都是關閉位置，一起掛上：樞軸 rotation.z = 0 是掀起、= HOOD_CLOSE 是蓋上
const WORM_AX = new THREE.Vector3(-SBOX.u[0], -SBOX.u[1], -SBOX.u[2]).normalize();   // 蝸桿軸（轉向柱軸線，朝上）
const HOOD_CUT = -6.87, HOOD_P1 = new THREE.Vector3(HOOD_CUT, 1.67, 0);
function rehingeHood(parent, meshes) {
  const pv = new THREE.Group(); pv.position.copy(HOOD_P1); pv.rotation.z = HOOD_CLOSE; parent.add(pv);       // 鉸鏈：先放在「關閉」角度
  const inner = new THREE.Group(); inner.rotation.z = -HOOD_CLOSE; pv.add(inner); pv.updateMatrixWorld(true);
  meshes.forEach(m => inner.attach(m));
  pv.rotation.z = 0; return pv;                                                                                 // 回到 0 = 繞鉸鏈掀起
}
// 引擎蓋接縫的墊條：長蓋與電瓶上方那一段之間有 0.006 的縫，兩邊又差一點高度，掀起時會從縫裡看到背景。
// 沿長蓋後緣（x −5.547）取剖面線，往內退 0.012，做一條 0.05 寬的帶子襯在縫下面；再寬就會和蓋子內層打架
function hoodLap(pv) {
  const r0 = pv.rotation.z, X0 = -5.535, seg = []; pv.rotation.z = HOOD_CLOSE; pv.updateMatrixWorld(true); const inv = veh.matrixWorld.clone().invert(), p = [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)];
  for (const m of model.hood) { if (!m.isMesh || !m.geometry.attributes.position) continue; const P = m.geometry.attributes.position, ix = m.geometry.index, N = ix ? ix.count : P.count, M4 = inv.clone().multiply(m.matrixWorld);
    for (let i = 0; i < N; i += 3) { p.forEach((v, k) => v.fromBufferAttribute(P, ix ? ix.getX(i + k) : i + k).applyMatrix4(M4)); const c = [];
      for (let k = 0; k < 3; k++) { const a = p[k], b = p[(k + 1) % 3]; if ((a.x - X0) * (b.x - X0) < 0) { const t = (X0 - a.x) / (b.x - a.x); c.push([a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t]); } }
      if (c.length === 2 && Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1]) > 1e-4) seg.push(c); } }
  const g = new THREE.BufferGeometry(), A = [], off = ([y, z], n) => [y + n[0] * 0.012, z + n[1] * 0.012];
  for (const [a, b] of seg) { let n = [-(b[1] - a[1]), b[0] - a[0]]; const l = Math.hypot(...n), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; n = n.map(x => x / l); if (n[0] * (0.6 - mid[0]) + n[1] * (0 - mid[1]) < 0) n = n.map(x => -x);   // 朝引擎室裡面
    const q = off(a, n), r = off(b, n), v = (x, u) => [x, u[0], u[1]]; A.push(...v(X0 - 0.04, q), ...v(X0 + 0.01, q), ...v(X0 + 0.01, r), ...v(X0 - 0.04, q), ...v(X0 + 0.01, r), ...v(X0 - 0.04, r)); }
  if (A.length) { g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.computeVertexNormals(); const m = M(g, toon(ORANGE.clone().multiplyScalar(0.82), { side: THREE.DoubleSide }), 'body', { outline: false }); m.userData.key = 'cowl'; P.add(m); P.updateMatrixWorld(true); pv.children[0].attach(m); }
  pv.rotation.z = r0; pv.updateMatrixWorld(true);
}
// 蓋板上的儀表與鑰匙開關（教具影片 walk2_t34–39：蓋板掀起後，內面看得到銀色儀表殼與鑰匙開關；蓋上時錶面在蓋板頂面、朝駕駛）。
// 加在蓋板內層群組（關閉姿勢的車身座標），跟著蓋板掀起。位置、尺寸為影片目測（推測）；錶面高度依蓋板頂面（量自模型）
function dashOnCowl(inner) {
  const top = new THREE.Raycaster(), hit = (x, z) => { inner.parent.updateMatrixWorld(true); const pv = inner.parent, r0 = pv.rotation.z; pv.rotation.z = HOOD_CLOSE; pv.updateMatrixWorld(true);
    top.set(veh.localToWorld(V3(x, 3, z)), new THREE.Vector3(0, -1, 0).transformDirection(veh.matrixWorld)); const h = top.intersectObjects(model.parts.cowl, false)[0];
    pv.rotation.z = r0; pv.updateMatrixWorld(true); return h ? veh.worldToLocal(h.point.clone()).y : 1.66; };
  const add = (geo, col, sub) => { const pv = inner.parent, r0 = pv.rotation.z; pv.rotation.z = HOOD_CLOSE; pv.updateMatrixWorld(true);
    const m = M(geo, col, 'body'); P.add(m); m.updateMatrixWorld(true); inner.attach(m); /* 12/22：歸車身（儀表蓋板上），選「引擎」系統時不再浮在空中 */ pv.rotation.z = r0; pv.updateMatrixWorld(true); m.userData.pid = 'hood'; m.userData.sub = sub; return m; };   // 零件卡：引擎蓋、儀表蓋板與油箱（mach-parts hood）
  const G = { x: -6.55, z: 0.38 }, K = { x: -6.55, z: -0.3 }, yg = hit(G.x, G.z), yk = hit(K.x, K.z);
  // 儀表（轉速／工作時數表，推測）：錶面（黑底、鍍鉻錶圈）在蓋板頂面，銀色錶殼從內面往下伸出
  const dial = document.createElement('canvas'); dial.width = dial.height = 128; { const c = dial.getContext('2d'); c.fillStyle = '#16181b'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#f2f2f2'; c.lineWidth = 4;
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + 1.5 * i / 10); c.beginPath(); c.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); c.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); c.stroke(); }
    c.strokeStyle = '#e8590c'; c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(Math.PI * 1.1) * 46, 64 + Math.sin(Math.PI * 1.1) * 46); c.stroke(); }
  const tex = new THREE.CanvasTexture(dial); tex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.CircleGeometry(0.15, 32).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(G.x, yg + 0.025, G.z), toon('#ffffff', { map: tex }), '儀表（轉速／工時表）?');
  add(new THREE.TorusGeometry(0.16, 0.022, 8, 32).rotateX(Math.PI / 2).translate(G.x, yg + 0.02, G.z), '#d3d7db', '儀表（轉速／工時表）?');
  add(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 24).translate(G.x, yg - 0.12, G.z), '#b9bdc0', '儀表（轉速／工時表）?');
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8).translate(G.x, yg - 0.3, G.z), '#b9bdc0', '儀表（轉速／工時表）?');            // 錶殼底部接頭（軟軸）
  // 鑰匙開關：蓋板頂面鍍鉻圓座＋鑰匙，內面是黃銅色開關本體（影片：Y 形端子）
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.04, 16).translate(K.x, yk + 0.02, K.z), '#d3d7db', '鑰匙開關');
  add(new THREE.BoxGeometry(0.03, 0.12, 0.07).translate(K.x, yk + 0.09, K.z), '#3a3f45', '鑰匙開關');
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12).translate(K.x, yk - 0.1, K.z), '#b99a5c', '鑰匙開關');
}
let field = null;
const TS = { kind: null, tool: null, anim: 0, phase: 'none', next: null, want: undefined, wantQ: false, quick: false, working: false, draft: 0, prev: null, prevW: null };
const setCam = c => { camera.fov = c.fov; camera.far = c.far; camera.near = c.near; controls.maxDistance = c.max; camera.updateProjectionMatrix(); };
// 田區：犁、旋耕機用殘株地，割草機用草地；沒有農具時維持上一種。流體外觀是半透明線稿，放在田裡看不清楚，改回白底格線
function setField() { if (!field) return; const want = LOOK.getLook() === 'flow' ? null : TS.kind ? TL.TOOLS[TS.kind].field : field.last || 'soil'; if (want) field.last = want; if (field.type !== want) field.set(want); }
LOOK.onLook(() => { if (ts.drive) setField(); });
const GL = { y: 0, p: 0, r: 0 };   // 車身跟著地面的高度、俯仰、側傾
function setDrive(on) {
  if (on === !!ts.drive) return;
  ts.drive = on; sec.classList.toggle('driving', on); dbtn.setAttribute('aria-pressed', on); dbtn.textContent = on ? '離開駕駛模式' : '駕駛模式';
  if (on && PK) { if (pkPart) closePart(); PK.clear(); }   // 駕駛模式停用零件點選：關掉零件面板、取消選取與高亮
  if (on) { if (ts.open) { ts.open = false; sec.classList.remove('open'); panelEl.hidden = true; } ts.iso = null; lgOpen = null; markLegend(); applyFocusNull(); if (!field) field = FD.createField(scene, renderer, camera, -6.79); setField(); applyQ(true); QL.restart(); setCam(CAMD); SHADOW.visible = false; dbtnOpen(); setChase(true); }
  else { setChase(false); if (field) field.set(null); applyQ(); setCam(CAM0); LT.tick(false); veh.rotation.x = veh.rotation.z = veh.position.y = 0; GL.y = GL.p = GL.r = 0; veh.updateMatrixWorld(true); SHADOW.visible = LOOK.getLook() !== 'flow'; dv.keys.clear(); markLegend(); applyFocus(); goShot(); }
}
function applyFocusNull() { applyFocus(); }
// 農具：選了之後先卸下舊的，再播放安裝動畫（下拉桿放到最低 → 農具從後方移到掛點 → 插上 PTO 軸 → 舉升到運輸位置）
const toolRoot = new THREE.Group(); P.add(toolRoot);
const ptoShaft = DT.rod(P, (geo, kind) => M(geo, '#3a3f45', 'drive'), 0.12, 'shaft'); ptoShaft.visible = false;
function h0() { const k = HK.lift; HK.lift = 0; poseHitch(); const y = HK.end.y + 6.79; HK.lift = k; poseHitch(); return y; }
// quick：不播安裝／卸下動畫，直接到位（換小步、換節時用）
function chooseTool(kind, quick = false) {
  if (TS.phase === 'install' || TS.phase === 'remove' || TS.phase === 'loading') { if (!ts.drive) { TS.want = kind; TS.wantQ = quick; if (quick) TS.quick = true; } return; }   // 看說明時翻得比動畫快：先記著，做完再換
  TS.next = kind; TS.quick = quick;
  if (TS.tool) TS.phase = 'remove', TS.anim = 0; else startInstall();
  drv.querySelectorAll('#d-tool [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (kind || '')));
}
const toolSoon = () => TS.want !== undefined ? TS.want : TS.phase === 'remove' ? TS.next : TS.next || TS.kind || null;   // 排隊中的也算
function startInstall() {
  const kind = TS.next; TS.next = null; TS.kind = kind; if (field && ts.drive) setField();
  if (!kind) { TS.phase = 'none'; return; }
  TS.phase = 'loading';
  TL.loadCad().then(() => {
    TS.tool = TL.buildTool(kind, h0(), (geo, col, opt) => M(geo, col, 'hitch', opt)); toolRoot.add(TS.tool.g);
    TS.tool.keepGeo = new Set();
    toolMeasure(TS.tool); TS.tool.width = U(TL.TOOLS[kind].width); TS.tool.y0 = h0() - 6.79;
    TS.phase = 'install'; TS.anim = 0; TS.prev = null; TS.ax = null; });
}
// 農具外形：局部座標的包圍盒（貼地陰影用）、上拉桿掛點（外部模型沒有標的話，取掛架附近最高點）
function toolMeasure(T) {
  T.g.updateMatrixWorld(true);
  const inv = T.g.matrixWorld.clone().invert(), v = V3(0, 0, 0), bb = new THREE.Box3(); let best = null;
  T.g.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position || (o.material && o.material.isShaderMaterial)) return;
    const pa = o.geometry.attributes.position, mw = inv.clone().multiply(o.matrixWorld), st = Math.max(1, Math.floor(pa.count / 400));
    for (let i = 0; i < pa.count; i += st) { v.fromBufferAttribute(pa, i).applyMatrix4(mw); bb.expandByPoint(v); if (v.x > -2.5 && Math.abs(v.z) < 0.8 && (!best || v.y > best.y)) best = v.clone(); } });
  T.bb = bb; if (!T.top) T.top = best ? best.sub(V3(0, 0.2, 0)) : V3(-0.5, 3.2, 0);
}
const toolPose = (u) => {   // u = 0：停在後方地上；u = 1：掛在下拉桿上
  const g = TS.tool.g;
  if (u === 1) { g.position.set(HK.end.x, HK.end.y, 0); g.rotation.z = toolPitch(); return; }   // 掛好後每幀走這裡：不配置物件
  const A = V3(HK.end.x, HK.end.y, 0), park = V3(HK.end.x - 9, -6.79 + h0(), 0);
  g.position.lerpVectors(park, A, u); g.rotation.z = toolPitch() * u;
};
// 農具俯仰：放到最低（作業位置）時水平（上拉桿長度調到讓前後鏵同深），舉高時隨下拉桿角度往後仰
const toolPitch = () => ((HK.b || 0) - (TS.b0 ?? HK.b ?? 0)) * 0.35;
const ez = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };   // smoothstep 緩動（0→1，起點與終點速度為 0）
// 上拉桿（top link）：前端鉸在舉升器後下方（位置為估計值），後端插銷接到農具 A 字架；中段是橘色調整套筒
const TL0 = V3(-15.3, -1.0, 0), XA = V3(1, 0, 0), HANG = V3(-0.35, 1, 0).normalize();   // 12/22 trd：收起時往上立在舉升器後方（原本往下垂，會穿過擺動拖桿與 PTO 軸）
const topLink = (() => { const g = new THREE.Group(); P.add(g); g.visible = false; const L = 3.8;
  g.add(M(cylX(0.09, L * 0.36).translate(L * 0.18, 0, 0), '#9aa2ab', 'hitch'));
  g.add(M(cylX(0.09, L * 0.36).translate(L * 0.82, 0, 0), '#9aa2ab', 'hitch'));
  g.add(M(cylX(0.15, L * 0.34, 12).translate(L * 0.5, 0, 0), '#e85a1c', 'hitch'));
  g.add(M(new THREE.BoxGeometry(0.06, 0.34, 0.06).translate(L * 0.5, 0.22, 0), '#9aa2ab', 'hitch'));            // 套筒手柄
  for (const x of [0, L]) g.add(M(new THREE.TorusGeometry(0.17, 0.06, 8, 16).translate(x, 0, 0), '#9aa2ab', 'hitch'));   // 兩端球頭眼
  const pin = M(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 10).rotateX(Math.PI / 2), '#c3c9d1', 'hitch'); pin.visible = false; P.add(pin);
  return { g, L, pin };
})();
const _Pt = new THREE.Vector3(), _td = new THREE.Vector3(), _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
const _tq1 = new THREE.Quaternion(), _tq2 = new THREE.Quaternion();
function poseTopLink(k, pinK) {   // k = 0：垂掛在曳引機上；k = 1：接到農具的上拉桿孔；pinK = 插銷插入程度（0–1）
  const T = TS.tool; if (!T || !T.top) {   // 沒掛農具：上拉桿往上收在舉升器後方（12/22 trd：原本整支藏起來，4.3 看不到第三個掛點）
    topLink.g.quaternion.setFromUnitVectors(XA, HANG); topLink.g.position.copy(TL0); topLink.g.scale.x = 1; topLink.g.visible = true; topLink.pin.visible = false; return; }
  T.g.updateMatrix(); const Pt = _Pt.copy(T.top).applyMatrix4(T.g.matrix), d = _td.copy(Pt).sub(TL0), len = d.length();
  _tq1.setFromUnitVectors(XA, HANG); _tq2.setFromUnitVectors(XA, d.normalize()); topLink.g.quaternion.slerpQuaternions(_tq1, _tq2, k);
  topLink.g.position.copy(TL0); topLink.g.scale.x = (topLink.L + (len - topLink.L) * k) / topLink.L; topLink.g.visible = true;
  topLink.pin.visible = pinK > 0.01; topLink.pin.position.copy(Pt); topLink.pin.position.z += 1 - pinK;
}
// 上拉桿前端的支架（12/31：原本只有球頭眼浮在舉升器後面）：背板貼著舉升器後壁，兩片耳板夾住球頭眼，中間穿銷
{ const H = 'hitch', ear = new THREE.Shape(); ear.moveTo(-14.2, -0.72); ear.lineTo(-15.3, -0.8); ear.absarc(-15.3, -1.0, 0.2, Math.PI / 2, Math.PI * 1.5, false); ear.lineTo(-14.2, -1.28); ear.closePath();
  for (const s of [-1, 1]) P.add(M(new THREE.ExtrudeGeometry(ear, { depth: 0.05, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, s * 0.13 - 0.025), '#c79a2b', H));
  P.add(M(new THREE.BoxGeometry(0.1, 0.64, 0.9).translate(-14.2, -1.0, 0), '#c79a2b', H), M(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 16).rotateX(Math.PI / 2).translate(-15.3, -1.0, 0), '#c3c9d1', H)); }
poseTopLink(0, 0);   // 開頁時沒有農具：上拉桿先收起（12/22 trd）
// 車沿車頭方向移動 ds 單位（安裝動畫的倒車對準、卸下後開走）；車輪跟著轉
function nudgeVeh(ds) {
  if (!ds || !ts.drive || !model.root) return;
  dv.x += Math.cos(dv.psi) * ds; dv.z -= Math.sin(dv.psi) * ds; dv.rot -= ds / W.rR; dv.rotF -= ds / W.rF;
  veh.position.set(dv.x - AX_R.x * Math.cos(dv.psi), 0, dv.z + AX_R.x * Math.sin(dv.psi)); W.rear.forEach(p => p.rotation.z = dv.rot);
}
// 安裝／卸下動畫（秒）：全部用 dt 推進，低幀率時只是慢，不會跳步
// 安裝：0–0.8 下拉桿放到最低 → 0.8–2.6 倒車對準 → 2.6–3.2 下拉桿微升勾住下掛點 → 3.2–4.1 上拉桿擺上、插銷 → 4.1–5.2 收停放腳架、舉升到運輸位置
// 卸下：0–0.8 放下 → 0.6–1.1 放下停放腳架 → 0.8–1.4 拔插銷、上拉桿垂下 → 1.4–3.0 往前開走
const INST = { T: 5.2, T_RM: 3.0, DP: 7 };   // DP：農具停放在掛點後方的距離（單位，約 1.1 m）
function hitchAt0() { TS.l0 = HK.lift; HK.lift = 0; poseHitch(); TS.ax = HK.end.x; TS.ay = HK.end.y; TS.b0 = HK.b; HK.lift = TS.l0; poseHitch(); TS.rev = 0; }
const FC = { veh, v: 0, psi: 0, tool: null, kind: null, on: false, rise: 0, pto: 0, wheelR: [AX_R.x, 4.2 + DT.TRACK_DZ], wheelF: [AX_F.x, 4.3] };   // 每幀重用，不配置物件
function fieldStep(dt) {
  if (!field || !ts.drive || !field.type) return;
  const T = TS.tool; FC.v = dv.v; FC.psi = dv.psi; FC.tool = T; FC.kind = TS.kind; FC.on = !!T && TS.phase === 'on'; FC.rise = T ? T.g.position.y - T.y0 : 9;
  FC.pto = dv.pto && ts.run && ts.crankT <= 0 ? ts.rpm / ENG.rated : 0; field.step(dt, FC);
}
// 車身跟著四個輪子下方的地面高度（平滑過）微微起伏；每幀先歸零再套用，跟車鏡頭不會跟著晃
const gAt = (c, s, lx, lz) => field.under(veh.position.x + c * lx + s * lz, veh.position.z - s * lx + c * lz, 1.1), clampM = (v, m) => Math.max(-m, Math.min(m, v));
function groundTilt(dt) {
  if (!field || !ts.drive || !field.type) return;
  const c = Math.cos(dv.psi), s = Math.sin(dv.psi), k = Math.min(1, dt * 7);
  const rl = gAt(c, s, AX_R.x, -FC.wheelR[1]), rr = gAt(c, s, AX_R.x, FC.wheelR[1]), fl = gAt(c, s, AX_F.x, -FC.wheelF[1]), fr = gAt(c, s, AX_F.x, FC.wheelF[1]);
  GL.p += (clampM(((fl + fr) - (rl + rr)) / 2 / (AX_F.x - AX_R.x), 0.05) - GL.p) * k; GL.r += (clampM(-((rr + fr) - (rl + fl)) / 2 / 10, 0.05) - GL.r) * k; GL.y += (clampM((rl + rr + fl + fr) / 4, 0.6) - GL.y) * k;
  veh.rotation.order = 'YXZ'; veh.rotation.x = GL.r; veh.rotation.z = GL.p; veh.position.y = GL.y - (AX_R.x + AX_F.x) / 2 * GL.p; veh.updateMatrixWorld(true);
}
function toolsStep(dt) {
  if (TS.want !== undefined && (TS.phase === 'on' || TS.phase === 'none')) { const k = TS.want, qk = TS.wantQ; TS.want = undefined; if (k !== (TS.kind || null)) chooseTool(k, qk); }
  const T = TS.tool;
  if (TS.phase === 'install') {
    if (TS.ax == null) hitchAt0();
    TS.anim += TS.quick ? 9 : dt; const t = TS.anim, g = T.g, parkY = TS.ay + 0.3;
    HK.lift = t < 2.6 ? TS.l0 * (1 - ez(t / 0.8)) : t < 4.1 ? 0.08 * ez((t - 2.6) / 0.6) : 0.08 + 0.37 * ez((t - 4.1) / 1.1);
    poseHitch();
    const back = INST.DP * ez((t - 0.8) / 1.8); nudgeVeh(-(back - TS.rev)); TS.rev = back;
    if (t < 2.6) { g.position.set(TS.ax - (INST.DP - back), parkY, 0); g.rotation.z = 0; }   // 農具停在原地（車身座標中看起來往掛點靠近）
    else { toolPose(1); g.position.y = Math.max(g.position.y, parkY); }   // 下拉桿升到下掛點高度後才把農具帶起來
    poseTopLink(ez((t - 3.2) / 0.6), ez((t - 3.8) / 0.3));
    if (T.stand) T.stand.rotation.z = -Math.PI / 2 * ez((t - 4.1) / 0.6);
    if (t >= INST.T) { TS.phase = 'on'; TS.ax = null; }
  } else if (TS.phase === 'remove') {
    if (TS.ax == null) hitchAt0();
    TS.anim += TS.quick ? 9 : dt; const t = TS.anim, g = T.g, parkY = TS.ay + 0.3;
    HK.lift = TS.l0 * (1 - ez(t / 0.8)); poseHitch();
    if (T.stand) T.stand.rotation.z = -Math.PI / 2 * (1 - ez((t - 0.6) / 0.5));
    const fwd = INST.DP * ez((t - 1.4) / 1.6); nudgeVeh(fwd - TS.rev); TS.rev = fwd;
    if (t < 1.4) { toolPose(1); g.position.y = Math.max(g.position.y, parkY); } else { g.position.x = TS.ax - fwd; g.position.y = parkY; }
    poseTopLink(1 - ez((t - 0.9) / 0.5), 1 - ez((t - 0.8) / 0.25));
    if (t >= INST.T_RM) { if (field) field.slices.forEach(s => s.removeFromParent()); toolRoot.remove(T.g); unregTree(T.g, T.keepGeo, []); TS.tool = null; TS.kind = null; TS.ax = null; poseTopLink(0, 0); startInstall(); }
  } else if (T) { toolPose(1); poseTopLink(1, 1); }
  if (!TS.tool) { ptoShaft.visible = false; TS.working = false; TS.draft = 0; return; }
  const def = TL.TOOLS[TS.kind], g = TS.tool.g; g.updateMatrix();
  // PTO 傳動軸（伸縮）：曳引機 PTO 輸出軸 → 農具齒輪箱輸入（安裝動畫插上上拉桿後才接）
  ptoShaft.visible = !!(def.pto && TS.tool.input && (TS.phase === 'on' || (TS.phase === 'install' && TS.anim > 3.8)));
  if (ptoShaft.visible) ptoShaft.set(_pa.set(-16.4, DT.PTO.outY, 0), _pb.copy(TS.tool.input).applyMatrix4(g.matrix));
  const ptoOn = dv.pto && ts.run && ts.crankT <= 0;
  if (TS.kind === 'plow' && TS.working) { const dr = dv.v * dt * (reduceMotion ? 0 : 1); TS.tool.wheel.rotation.z -= dr / (TS.tool.rW * UNIT); for (let i = 0; i < TS.tool.discs.length; i++) TS.tool.discs[i].rotation.z -= dr / 0.23; }
  if (TS.tool.spin && ptoOn) TS.tool.spin.g.rotation[TS.tool.spin.axis] += TS.tool.spin.k * ts.rpm / DT.PTO.i * (TS.kind === 'mower' ? 1.93 : 0.4) / 60 * TAU * dt * (reduceMotion ? 0 : 1);
  toolMotion(dt, ptoOn);
  // 是否在作業：農具已放到地面、車往前、需要 PTO 的有接 PTO
  // 農具離作業位置多高決定還在不在土裡（和田面痕跡用同一個值）；犁的阻力隨實際耕深變（D = k·d·w）
  const rise = g.position.y - TS.tool.y0, low = TS.phase === 'on' && rise < FD.REACH[TS.kind], ok = low && (!def.pto || ptoOn); TS.low = low;
  TS.working = ok && dv.v > 0.05; TS.draft = ok ? def.draft * (TS.kind === 'plow' ? Math.max(0.1, Math.min(1, 1 - rise / U(def.depth))) : 1) : 0;
}
// 農具上跟著動的零件：PTO 輸入軸、割草機尾輪與腳輪架（±20°）、旋耕機後擋板靠在翻過的土上
const _fb = new THREE.Vector3();
function toolMotion(dt, ptoOn) {
  const T = TS.tool, k = reduceMotion ? 0 : 1, rise = T.y0 == null ? 9 : T.g.position.y - T.y0;
  if (T.pto && ptoOn) T.pto.rotation.x += ts.rpm / DT.PTO.i / 60 * TAU * dt * k;                 // 和 PTO 輸出軸同向、同速
  if (T.tail && TS.phase === 'on' && rise < 0.9) { T.tail.rotation.z -= dv.v * dt / 0.18 * k;      // 半徑 180 mm，著地才滾
    const L = (AX_R.x - (HK.end.x + T.caster.position.x)) * UNIT, a = Math.abs(dv.v) > 0.05 ? Math.atan(-(dv.yaw || 0) * L / dv.v) : T.caster.rotation.y;   // 車在轉彎時，後方那一點的實際行進方向
    T.caster.rotation.y += (Math.max(-20 * D2R, Math.min(20 * D2R, a)) - T.caster.rotation.y) * Math.min(1, dt * 5); }
  if (T.flap) {
    if (!T.flapB) { const b = new THREE.Box3(); T.flap.updateMatrixWorld(true); const inv = T.flap.matrixWorld.clone().invert(); T.flap.traverse(o => { if (o.isMesh && !(o.material && o.material.isShaderMaterial)) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))); } }); T.flapB = _fb.clone().set(b.min.x, b.min.y, 0); }
    // 擋板下緣要落在碎土面（比原地面高約 0.15 單位）；從下垂 0° 往後掀到剛好碰到，最多 35°
    const soil = -6.79 + 0.15 - T.g.position.y - T.flap.position.y; let a = 0;
    if (TS.phase === 'on') while (a > -35 * D2R && T.flapB.x * Math.sin(a) + T.flapB.y * Math.cos(a) < soil) a -= 0.5 * D2R;
    if (TS.working && k) a -= (0.5 + 0.5 * Math.sin(ts.theta * 0.05)) * 1.6 * D2R;                 // 土塊打到擋板的小幅抖動
    T.flap.rotation.z += (Math.max(-35 * D2R, a) - T.flap.rotation.z) * Math.min(1, dt * 9);
    if (T.chain) { const C = T.chain, f = T.flap.rotation.z, c = Math.cos(f), s = Math.sin(f), dx = T.flap.position.x + C.lo[0] * c - C.lo[1] * s - C.g.position.x, dy = T.flap.position.y + C.lo[0] * s + C.lo[1] * c - C.g.position.y;   // 吊鏈下端跟著擋板；掀到 35° 時兩端近了約 9%，用縮短表示鬆弛
      C.g.rotation.z = Math.atan2(dy, dx) + Math.PI / 2; C.g.scale.y = Math.hypot(dx, dy) / C.len; } }
}
function toolDiag() {
  if (!TS.kind) return '';
  const def = TL.TOOLS[TS.kind], vk = Math.abs(dv.v) * 3.6;
  if (TS.phase === 'loading') return `${def.name}載入中`;
  if (TS.phase === 'install') { const t = TS.anim; return `掛上${def.name}：${t < 0.8 ? '把下拉桿放到最低' : t < 2.6 ? '倒車，對準農具' : t < 3.2 ? '下拉桿勾住左右兩個掛點' : t < 4.1 ? '接上拉桿，插入插銷' : '舉起來，準備上路'}`; }
  if (TS.phase === 'remove') { const t = TS.anim; return `卸下${def.name}：${t < 1.4 ? '放到地上，拔掉上拉桿的插銷' : '往前開，離開農具'}`; }
  const st = TS.working ? '作業中' : !TS.low ? '已舉起，按住 J 放到地上' : def.pto && !dv.pto ? '已放下，按 P 接合 PTO' : '已放下，往前開就會開始作業';
  return `${def.name}：${st}｜寬 ${def.width} m｜阻力 ${fmt(TS.draft / 1000, 1)} kN${TS.draft ? '（估計值）' : ''}｜${fmt(def.width * vk / 10, 2)} ha/h`;
}
// 作業進度：畫面上緣一個小標籤（面積只算新作業到的地方，重疊不重複計）
const wk = document.createElement('div'); wk.className = 'trw'; wk.hidden = true; wk.innerHTML = '<span></span><i><b></b></i><button type="button" title="重整田面" aria-label="重整田面">↺</button>'; stage.appendChild(wk);
wk.querySelector('button').addEventListener('click', () => { if (field) field.renew(); });
const wkT = wk.querySelector('span'), wkB = wk.querySelector('b'); let wkS = '';
let wkN = 0;
function workChip() {
  if (wkN++ % 6 && !wk.hidden && ts.drive) return;   // 文字每 6 幀更新一次
  const st = field && field.type && ts.drive && TS.kind ? field.stat(TS.kind) : null, bump = !!(field && ts.drive && (field.bump > 0 || TS.hint > 0)); wk.hidden = !st && !bump; if (wk.hidden) return;
  const s = bump ? (field.bump > 0 ? '前面是圍籬，請倒車或轉向' : '先把農具舉起來，再轉彎') : `${{ plow: '已犁', tiller: '已旋耕', mower: '已割' }[TS.kind]} ${fmt(st.area, st.area < 10 ? 1 : 0)} m²　${fmt(st.pct, st.pct < 10 ? 1 : 0)}%`;
  if (s !== wkS) { wkS = s; wkT.textContent = s; wk.classList.toggle('bump', bump); if (st) wkB.style.width = Math.min(100, st.pct) + '%'; }
}
const dbtn = document.createElement('button'); dbtn.type = 'button'; dbtn.className = 'tool-btn primary'; dbtn.textContent = '駕駛模式'; dbtn.setAttribute('aria-pressed', 'false');
dbtn.addEventListener('click', () => setDrive(!ts.drive));
const tools = document.createElement('div'); tools.className = 'stage-tools mtools'; tools.appendChild(dbtn);
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => ts.drive ? setChase(true) : goShot()); tools.appendChild(rb); stage.appendChild(tools);
// 可改的旋轉中心（js/topics/mach-orbit.js）：雙擊零件把旋轉中心移過去、鏡頭推近；零件面板「看這裡」；遮擋淡出。用本頁的 tween 做平滑移動
ORB = MO.createOrbit({ camera, controls, canvas, stage, tools, picker: PK, minDistance: 0.6, focusDist: 4, hint: false,
  items: () => { const out = []; for (const list of Object.values(bySys)) for (const it of list) if (it.mesh.isMesh) out.push(it.mesh); return out; },
  skip: m => !!(m.userData.mat0 && m.userData.mat0.isMeshBasicMaterial) || underTool(m),
  isGhost: mat => mat === ghostMat || mat === ghostCut,
  tween: (p, t, d) => { tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p, t, d }; markDirty(); },
  markDirty, enabled: () => active() && !ts.drive && !!model.root });
// 駕駛模式畫質：自動量測畫面間隔後降級；離開駕駛模式恢復原本的像素比
const PXR = renderer.getPixelRatio(), applyQ = now => { if (!field) return; const q = FD.QUALITY[QL.now()]; field.quality(q, now === true); const pr = ts.drive ? Math.min(PXR, q.pr) : PXR; if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr); };
const QL = createQuality({ levels: FD.QUALITY.length, start: 1, key: 'lmal.driveQ', apply: () => { if (ts.drive) applyQ(); } });
// 駕駛模式的曳引機輕量版：蓋上引擎蓋後才開始分段準備，好了才換上；流體外觀、離開駕駛模式時用完整模型
const LT = createLight({ veh, renderer, outline: OUT, gradientMap, small: innerWidth < 600, skip: n => n === toolRoot || !!(TS.blob && (n === TS.blob.v || n === TS.blob.t)) }); let ltT = 0, ltMisc = null, ltF = 16, ltN = 0;
function lightStep(dt) {
  ltT = ts.drive ? ltT + dt : 0;
  const ok = !!(ts.drive && field && field.type && model.root && (ts.hoodA ?? 0) > 0.98 && (model.misc || ltT > 12) && LOOK.getLook() !== 'flow');
  if (ltMisc !== model.misc) { ltMisc = model.misc; LT.reset(); }
  ltF += (Math.min(1000, performance.now() - ltN) - ltF) * 0.2; ltN = performance.now();
  LT.tick(ok, LOOK.getLook(), Math.max(5, Math.min(250, ltF * 0.35)));   // 每幀約花 35% 的時間準備：順的裝置 5 ms，慢的裝置多做一點，才不會拖太久
  if (!LT.on && LT.state !== 'failed') QL.restart();   // 完整模型很重：換上輕量版之後才開始量，不會白白降級
}
const SET = MS.createSettings({ stage, anchor: document.getElementById('mlook'), key: 't', build: bindSettings });
// 12/11「自動講解」（js/topics/mach-tour.js；腳本 js/topics/tractor-tour.js）：說明欄頂端「▶ 自動講解」開始；拖曳 3D、換節、駕駛模式就停止
dbtn.id = 'tr-drive'; rb.id = 'tr-reset';   // 講解腳本圈選用
let tourAt = -1;
const tourHost = { stage, info, outs: OUTS, out: () => LAB.out, fly: (s, d) => flyShot(s, d), cam: () => [camera.position.clone(), controls.target.clone()],
  camTo: ([p, t], d) => { if (ORB) ORB.clear(); if (reduceMotion) { camera.position.copy(p); controls.target.copy(t); tween = null; controls.update(); } else tween = { s: performance.now(), p0: camera.position.clone(), t0: controls.target.clone(), p: p.clone(), t: t.clone(), d }; markDirty(); },
  getIso: () => ts.iso, setIso: f => { ts.iso = f; applyFocus(); markDirty(); }, getLook: LOOK.getLook, setLook: LOOK.setLook, onLook: LOOK.onLook,
  hl: id => { if (!PK) return; const g = id && [...PK.groups().values()].find(x => x.gk === id) || id && [...PK.groups().values()].find(x => x.pid === id); PK.select(g ? g.gk : null); markDirty(); },
  project: v => { const p = new THREE.Vector3(...v).applyMatrix4(veh.matrixWorld).project(camera), r = canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, ok: p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 }; },
  valid: () => active() && ts.open && !ts.drive && ts.step === tourAt && !pkPart,
  onUser: cb => controls.addEventListener('start', cb),
  panel: on => { if (on && ts.open) { sec.classList.add('open'); panelEl.hidden = false; } else if (!on) { sec.classList.remove('open'); panelEl.hidden = true; } },   // 手機：講解時收起說明欄
  narrow: () => matchMedia('(max-width: 860px)').matches, settings: on => SET.open(on), markDirty };
const TOUR = MT.createTour(tourHost);
info.addEventListener('click', e => { if (!e.target.closest('[data-tour]') || !TT.SCRIPTS[ts.step] || !model.root) return;
  tourAt = ts.step; TOUR.start(TT.SCRIPTS[ts.step](tourHost), { title: NUM[ts.step] + ' 自動講解' }); });
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlines.forEach(o => o.uniforms.res.value.set(w, h)); }
new ResizeObserver(resize).observe(stage); resize();
function takeLink() {
  if (!active()) return;
  loadModel();
  const p = window.LINK && window.LINK.take('machinery'), jump = !!(p && p.step != null); if (jump) { leaveStep(stepOf(p.step)); ts.step = Math.max(0, Math.min(STEPS.length - 1, stepOf(p.step))); ts.iso = null; labSync(); lgOpen = null; openPanel(); }
  sec.classList.toggle('open', !!ts.open); panelEl.hidden = !ts.open;   // 和汽車共用同一個 section：切回曳引機時恢復自己的說明欄狀態
  render(); if (jump) info.scrollTop = 0; goShot(true); markLegend();
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
// 流體外觀（js/topics/tractor-flow.js）：第一次切到「流體」才建立；液壓管路沿 hyd 區塊兩支油管的曲線
var FLW = null;
// 各節的流體：切到「流體」或換節時，先只顯示這一節在講的那一種（之後使用者仍可用圖例加減）
const FLUID_OF = { 1: 'oil', 2: 'air', 3: 'fuel', 4: 'cool', 6: 'gear', 7: 'gear', 8: 'gear', 9: 'gear', 15: 'gear', 16: 'hyd', 10: 'hyd', 17: 'hyd' };
function fluidFor() { const f = ts.open && !ts.drive && FLUID_OF[ts.step]; if (FLW && FLW.on && f) FLW.only(f); }
function flowLook(v) {
  if (v === 'flow' && !FLW) FLW = tractorFlow({ stage, root: P, markDirty, outlines, CYL_X, hydPipes: () => [hose, ret], parts: k => model.parts[k],   // parts：變速箱殼量內壁（齒輪油）
    hidden: () => !!(ts.open && matchMedia('(max-width: 860px)').matches && sec.dataset.sheet === 'full'),   // 手機：說明欄拉到最高時才藏流體鈕
    start: () => { if (!ts.run && ts.crankT <= 0) ts.crankT = 1.6; },   // 圖例「起動引擎」（同 2.5 的起動鈕）
    camera, picker: () => PK, quiet: () => !!(ts.drive || tween || vcam.chase || !model.root),   // 站名標籤投影；滑過／選取流體時聚焦；駕駛、鏡頭動畫時不畫站名
    eng: { OFF, lift: liftOf, inj: () => INJ }, cool: () => ({ T: CW.T, Tr: CW.Tr, o: CW.o, txt: coolTxt() }), amb: () => LAB.amb });   // 進排氣跟著氣門（同 2.2 的 liftOf、IVC／EVO 滑桿）、高壓油管跟著噴油時機；冷卻水溫度（2.4 暖機模擬 CW）
  if (FLW) { FLW.setOn(v === 'flow'); fluidFor(); if (PK) { PK.select(null); PK.refresh(); } }
}
LOOK.onLook(flowLook); flowLook(LOOK.getLook());
LOOK.onLook(v => { SHADOW.visible = v !== 'flow' && !ts.drive; }); SHADOW.visible = LOOK.getLook() !== 'flow';   // 12/11：流體外觀（線稿）不畫地面陰影
render(); goShot(true); takeLink();
const _M0 = new THREE.Matrix4(); const clock = new THREE.Clock(); let hoodA = 1;
for (const ev of ['pointerdown', 'pointerup', 'click', 'input', 'change', 'keydown', 'keyup', 'wheel']) addEventListener(ev, markDirty, { capture: true, passive: true });
controls.addEventListener('change', markDirty); LOOK.onLook(markDirty); new ResizeObserver(markDirty).observe(stage);
document.addEventListener('visibilitychange', markDirty);
new MutationObserver(markDirty).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
// 動畫狀態摘要：引擎相位與轉速、傳動各軸角度、液壓、車身位置、引擎蓋、操縱桿、農具動畫、鏡頭。和上一幀不同＝畫面有東西在動
const motionSig = () => ts.theta + ts.rpm * 1e-3 + da.aIn + da.aEng + da.aWL * 3 + da.aWR * 5 + da.clutch * 7 + HK.lift * 11 + (HK.a || 0) * 13
  + dv.x * 17 + dv.z * 19 + dv.psi * 23 + dv.steer * 29 + (ts.hoodA || 0) * 31 + QUAD.lever.rotation.z * 37 + (W.thr ? W.thr.rotation.z : 0) * 41 + (TS.anim || 0) * 43 + FLOW.ph * 73
  + camera.position.x * 47 + camera.position.y * 53 + camera.position.z * 59 + controls.target.x * 61 + controls.target.y * 67 + controls.target.z * 71;
let sig0 = NaN, idle = false, lastRun = 0, wasOff = true;
const RS = { n: 0 };   // 重畫次數（測試用）
guardLoop(renderer, canvas, () => {
  if (document.hidden || !active()) { wasOff = true; return; }   // 切到別的 view、汽車或分頁隱藏：完全不畫
  if (wasOff) { wasOff = false; markDirty(); clock.getDelta(); QL.restart(); lastRun = performance.now(); }
  const now = performance.now(); if (ts.drive && field && field.type) { if (TS.phase === 'loading') QL.restart(); else QL.tick(now - lastRun); }   // 下載、組裝農具時不量
  if (idle && now >= dirtyUntil && now - lastRun < 250) return;      // 靜止：每 250 ms 才檢查一次狀態
  lastRun = now;
  const dt = Math.min(clock.getDelta(), 0.05);
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(ts.drive && field && field.type ? field.clear : dark ? 0x161b22 : 0xffffff, 1);   // 田區：清除色 = 地平線霧色
  // 引擎狀態：起動中（起動馬達帶到 160 rpm）→ 運轉（調速器追目標轉速）→ 熄火（自然停下）
  if (clutchT > 0) { clutchT -= dt; dv.clutch = clutchT > 0 || dv.keys.has('shift'); }
  if (ts.crankT > 0) { const cc = crankCalc(); ts.crankT -= dt; ts.rpm += (cc.n - ts.rpm) * Math.min(1, dt * 6); if (ts.crankT <= 0) { ts.run = cc.ok; ts.noStart = !cc.ok; } }   // 2.5：電瓶電壓、氣溫決定起動轉速；低於著火轉速就發不動
  else if (ts.run) ts.rpm += (ts.target - ts.rpm) * Math.min(1, dt * 2.5);
  else ts.rpm = Math.max(0, ts.rpm - dt * 900);
  if (!reduceMotion) ts.theta = (ts.theta + ts.rpm / 60 * 360 * dt * ts.sf) % 1440;
  if (ts.drive) { veh.rotation.x = veh.rotation.z = 0; veh.position.y = 0; ts.pitch = 0; } else if (ts.pitch != null) { veh.rotation.z = 0; veh.position.y = 0; veh.position.x = dv.x - AX_R.x * Math.cos(dv.psi); }   // pitch：4.3 農具太重，車頭翹起來（先扶正，鏡頭才不會跟著轉）
  veh.updateMatrixWorld(true); const M0 = _M0.copy(veh.matrixWorld); if (model.root) driveStep(dt); veh.updateMatrixWorld(true);
  if (!tween && model.root) followCam(dt, M0);
  if (ts.pitch) { const a = ts.pitch, c = Math.cos(a), s = Math.sin(a), x = AX_R.x, y = -6.79; veh.rotation.z = a; veh.position.x += x - (x * c - y * s); veh.position.y = y - (x * s + y * c); veh.updateMatrixWorld(true); }   // 繞後輪著地點
  groundTilt(dt);
  veh.updateMatrixWorld(true);
  if (ts.cut && !ts.drive) CUT.copy(CUT0).applyMatrix4(veh.matrixWorld); else CUT.set(CUT0.normal, 1e4);
  for (const k of ['wheel_RR', 'fender_R']) if (model.parts[k]) for (const m of model.parts[k]) m.visible = !ts.rr || !!ts.drive;   // 要是布林值：three.js 只有 visible === false 才不畫（ts.drive 初始是 undefined）
  updWindows(); WU.uVeh.value.copy(veh.matrixWorld).invert(); WU.uOn.value = ts.cut && !ts.drive ? 1 : 0;
  updDrive(); TRB.tick(dt); driveTrain(dt); if (TS.phase === 'install' || TS.phase === 'remove') hydraulicsPose(); else hydraulics(dt); toolsStep(dt); fieldStep(dt); coolStep(); updLab();
  TY.frame(dt);   // 12/22 trf：6.1 的土槽、配重、輪距示意（模型載入後也建立常駐的氣嘴）
  QUAD.lever.rotation.z += ((0.5 - HK.target) * 1.6 - QUAD.lever.rotation.z) * Math.min(1, dt * 6);   // 控制桿：往前推＝下降、往後拉＝舉升
  if (W.thr) W.thr.rotation.z += (-(dv.hand - ENG.idle) / (ENG.rated - ENG.idle) * 0.7 - W.thr.rotation.z) * Math.min(1, dt * 8);   // 手油門桿：往前推＝加油（角度為示意）
  if (TS.kind) dq('d-diag').textContent = toolDiag(); workChip();
  put('r-psi', `${fmt((LK.psi || 0) / D2R, 1)}°`); if (!da.bench) put('r-lock', dv.lock ? '鎖上（左右同速）' : '開（左右可不同速）');   // 5.2 台架情境由 updLab 寫
  const engFade = engSwap(dt); poseEngine(ts.theta); fixRods(ts.theta);   // engSwap：第 2 章精細引擎的載入與交叉淡入淡出
  put('r-state', ts.crankT > 0 ? '起動中' : ts.run ? `${fmt(ts.rpm)} rpm` : ts.noStart ? '沒有著火' : ts.rpm > 1 ? '熄火中' : '已熄火', !ts.run && !!ts.noStart);
  // 引擎蓋（長蓋＋電瓶上方一段，同一個鉸鏈）：駕駛模式或取消「打開引擎蓋」時蓋上，平常照教具掀起（12/03 Q1b）
  const shut = !!(ts.hood || ts.drive);
  if (model.hoodP) { ts.hoodA = (ts.hoodA ?? 0) + ((shut ? 1 : 0) - (ts.hoodA ?? 0)) * Math.min(1, dt * 3); model.hoodP.rotation.z = HOOD_CLOSE * ts.hoodA; }
  // 支撐桿（12/04 G3）：蓋子放下的前 40 % 內往前倒到水平（φ 120° → 0°），桿尖一直在蓋子內面下方；掀起時反過來
  if (model.rodP) { const k = Math.min(1, Math.max(0, (ts.hoodA ?? 0) / 0.4)); model.rodP.rotation.z = -HROD.a0 * k * k * (3 - 2 * k); }
  // 長引擎蓋的剖切：只在剖開、非駕駛、且蓋子已蓋上時切掉右半（掀起時教具的蓋子是完整的，walk2_t34、t62）
  if (ts.cut && !ts.drive && (ts.hoodA ?? 0) > 0.97) HCUT.copy(CUT); else HCUT.set(CUT0.normal, 1e4);
  if (tween) { const k = Math.max(0, Math.min(1, (performance.now() - tween.s) / (tween.d || 900))), e = 1 - Math.pow(1 - k, 3);
    if (tween.f) tween.f(e); else { camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); } if (k >= 1) tween = null; }   // tween.f：開場環繞（mach-intro.js）
  { const w = stage.clientWidth, h = stage.clientHeight, pw = ts.drive && !drv.hidden ? drv.offsetWidth : 0;   // 駕駛台在左下：把畫面中心往右上移，車子不會被蓋住
    const ph = ts.drive && !drv.hidden && w <= 600 ? drv.offsetHeight : 0;   // 手機：駕駛台在下方，把畫面往上推半個駕駛台高
    if (pw && w > 600) camera.setViewOffset(w, h, -pw * 0.42, field && field.type ? h * 0.04 : h * 0.1, w, h); else if (ph > 60) camera.setViewOffset(w, h, 0, ph * (field && field.type ? 0.3 : 0.5), w, h); else if (!ts.drive && ts.open && w >= 760 && !legend.hidden) camera.setViewOffset(w, h, legend.offsetWidth * 0.45, -h * 0.03, w, h);   // 說明欄打開時右上目錄蓋住畫面：把主體往左、往下移到空的地方
    else if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
  const grabbing = GRAB.tick() | HANDS.tick(dt) | HANDS2.tick(dt) | GRAB.fx(dt);
  controls.update(); if (ORB && !ts.drive) ORB.update();
  if (field && ts.drive && field.type) field.view(camera.position, controls.target, dark, stage.clientWidth, stage.clientHeight);   // 近裁切面、遮擋淡出
  const sig = motionSig(), moved = !(Math.abs(sig - sig0) < 1e-4); sig0 = sig;   // 1e-4：鏡頭阻尼的尾巴（肉眼看不出）不再一直重畫
  const flowing = !!FLW && FLW.tick(dt, { run: ts.run && ts.crankT <= 0, crank: ts.crankT > 0, rpm: ts.rpm, paused: ts.sf === 0 || reduceMotion, sf: reduceMotion ? 0 : ts.sf, th: ts.theta });   // 流體外觀的亮紋（th：曲軸角，進排氣跟著氣門；sf：播放速度，其他流體也照它放慢）
  const busy = moved || grabbing || GRAB.busy || flowing || engFade || now < dirtyUntil || ts.drive || !!tween || ts.crankT > 0 || /^(install|remove|loading)$/.test(TS.phase);
  idle = !busy;
  if (!busy) return;
  drawPiston(ts.theta); drawValve(ts.theta); drawCylTable(ts.theta); if (ts.step === 4) drawHeat();
  lightStep(dt); renderer.render(scene, camera); RS.n++; drawLabels(LABELS[ts.open ? ts.step : 0](), ts.open ? ts.step : 0);
});

window.TRACTOR_LAB = { EX, GRAB, HANDS, HANDS2, HX, CW, shoot: () => renderer.render(scene, camera), TS, HK, flyShot, goShot, go, ts, LAB, camera, controls, veh };   // 測試用
