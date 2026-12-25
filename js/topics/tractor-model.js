// 第 2 章曳引機：載入外觀模型（Fiat / Someca 640，CC BY 4.0），再依實驗室教具照片改裝
// 改裝（座標：+x 車頭、+y 上、+z 右側；1 單位 = UNIT m）：
//   水箱護罩 → 左右兩片鐵絲網；油箱 → 引擎上方大圓角油箱；機油濾清器 → 引擎左前方銀色 tecnocar 圓筒（剖開）；
//   空氣濾清器 → 右前方橘色油浴式（剖開）＋橫過引擎前端的進氣管；水箱上水管 → 黑色波紋軟管＋銀色彎管；電瓶 → 引擎後方左側（黃色、橘色托架，剖開）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TRACK_DZ } from './tractor-drive.js?v=1410';
import { fuelLines, dropGlbFuelPipes, coolGlbCut } from './tr-tra.js?v=1410';   // 12/22 幫手 tra：燃油管示意走線
export const UNIT = 0.1535;
let promise = null;
function loadScript(src) { if (window.ASSET) return window.ASSET.script(src);   // 有讀取進度（js/core/asset-load.js），曳引機頁的讀取進度條用
  return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const mat = (name, color, extra = {}) => Object.assign(new THREE.MeshStandardMaterial({ color }), { name }, extra);
function wireTexture() {   // 菱形鐵絲網：深色底（看進去是水箱）＋銀色鐵絲
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#20242a'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#c9ced4'; g.lineWidth = 7;
  for (let i = -128; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 9); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function filterTexture() {   // 機油濾芯外圈（教具為 tecnocar 濾芯）：白底、上下藍色帶、中間藍色字帶
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1f3f9a';
  g.fillRect(0, 0, 256, 14); g.fillRect(0, 114, 256, 14); g.fillRect(0, 48, 256, 30);
  g.fillStyle = '#ffffff'; g.font = 'italic bold 22px sans-serif'; g.textBaseline = 'middle';
  for (const x of [8, 136]) g.fillText('tecnocar', x, 64);
  g.fillStyle = '#9fb0d8'; for (let i = 0; i < 40; i++) g.fillRect((i * 37) % 256, 20 + (i * 13) % 24, 4, 4);   // 上半部散點（照片上濾芯的花紋）
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function roundRect(sh, x0, y0, x1, y1, r) {
  sh.moveTo(x0 + r, y0); sh.lineTo(x1 - r, y0); sh.quadraticCurveTo(x1, y0, x1, y0 + r); sh.lineTo(x1, y1 - r); sh.quadraticCurveTo(x1, y1, x1 - r, y1);
  sh.lineTo(x0 + r, y1); sh.quadraticCurveTo(x0, y1, x0, y1 - r); sh.lineTo(x0, y0 + r); sh.quadraticCurveTo(x0, y0, x0 + r, y0);
}
function group(root, name, meshes) {   // 和模型其他系統相同結構：具名群組底下放 mesh_*
  const g = new THREE.Group(); g.name = name; root.add(g);
  meshes.forEach((m, i) => { m.name = 'mesh_' + name + i; g.add(m); });
}
// 後輪胎紋方向：原模型的人字紋（chevron）裝反了，以後軸中心為準前後鏡像（x → 2·AX − x），並反轉三角形繞向讓法線維持朝外
function flipRearTread(root) {
  const AX = -12.8255; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  root.traverse(o => {
    if (!o.isMesh || !o.material || o.material.name !== 'Pneu') return;
    let q = o, key = ''; while (q && q !== root) { if (/^wheel_R[LR]$/.test(q.name)) key = q.name; q = q.parent; }
    if (!key) return;
    const M = inv.clone().multiply(o.matrixWorld), Mi = M.clone().invert();
    const mir = new THREE.Matrix4().makeTranslation(AX, 0, 0).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-AX, 0, 0));
    const g = o.geometry = o.geometry.clone(); g.applyMatrix4(Mi.clone().multiply(mir).multiply(M));
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; }
    else { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) for (const k of Object.keys(g.attributes)) { const at = g.attributes[k], n = at.itemSize; for (let j = 0; j < n; j++) { const t = at.array[(i + 1) * n + j]; at.array[(i + 1) * n + j] = at.array[(i + 2) * n + j]; at.array[(i + 2) * n + j] = t; } } }
    if (!g.attributes.normal) g.computeVertexNormals(); g.computeBoundingSphere();   // 法線已由 applyMatrix4 跟著鏡像，保留原本的平滑法線
  });
}
// 後輪距加寬（TRACK_DZ，見 tractor-drive.js）：後輪、右後輪轂、右擋泥板整組往外平移；
// 左擋泥板和車身（body）是同一個網格，用頂點映射：車身後段（x < -8.4）|z| > 2.2 的頂點整個往外移，|z| 1.6～2.2 之間的擋泥板支架跟著拉長，
// 座椅平台與腳踏板（|z| < 1.6）不動。x -8.4～-9.0 之間漸變，避免和儀表板一帶接縫撕開（該處 |z| > 1.6 沒有頂點，只是保險）
function widenRear(root, dz) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3();
  const sm = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const each = (name, fn) => { const g = root.getObjectByName(name); if (!g) return; g.traverse(o => { if (!o.isMesh) return;   // fn(v)：就地改頂點（root 座標）
    o.geometry = o.geometry.clone(); const M = inv.clone().multiply(o.matrixWorld), Mi = M.clone().invert();
    const q = o.geometry.attributes.position, pa = new THREE.Float32BufferAttribute(q.count * 3, 3);   // 量化（normalized int16）的位置移出 [-1, 1] 會被截斷：先轉成浮點
    for (let i = 0; i < q.count; i++) pa.setXYZ(i, q.getX(i), q.getY(i), q.getZ(i));
    o.geometry.setAttribute('position', pa);
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(M); fn(v); v.applyMatrix4(Mi); pa.setXYZ(i, v.x, v.y, v.z); }
    pa.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); }); };
  // 擋泥板內側板的下緣原本往下包到 y -2.06（包著下面那段短軸殼）；移出去後會插進最終減速殼（殼頂 y -1.455）。
  // 把這一帶（x -14.4～-11.2）低於 y -1.40 的頂點壓平到 -1.40：擋泥板下緣坐在殼頂上方（實車用支架鎖在後橋殼上，照片 5ad3db7a；支架形式為推測）
  const sit = p => { if (p.x < -11.2 && p.x > -14.4 && Math.abs(p.z) > 2.2 + dz - 0.1 && p.y < -1.40) p.y = -1.40; };
  // 原模型後輪群組裡有一段往內伸的黑色短軸殼（|z| 1.17～2.38，在輪轂內側）：加寬後改由 tractor-drive.js 的喇叭管＋最終減速殼取代，先丟掉，
  // 不然移出去後會插在最終減速殼裡
  for (const n of ['wheel_RL', 'wheel_RR']) dropTris(root, n, null, c => Math.abs(c.z) < 2.62);   // 輪心盤內面在 |z| 2.65
  for (const n of ['wheel_RL', 'wheel_RR', 'hub_RR']) each(n, p => { p.z += dz * Math.sign(p.z); });
  each('fender_R', p => { p.z += dz * Math.sign(p.z); sit(p); });
  each('body', p => { p.z += dz * sm(-8.4, -9.0, p.x) * sm(1.6, 2.2, Math.abs(p.z)) * Math.sign(p.z); sit(p); });
}
function dress(root) {
  flipRearTread(root);
  widenRear(root, TRACK_DZ);
  const ORANGE = mat('Material', lin(0.8, 0.08, 0.01)), STEEL = mat('cHROME', lin(0.55, 0.57, 0.6));
  for (const n of ['grille_old', 'tank_old', 'airfilter_old', 'battery_old']) { const o = root.getObjectByName(n); if (o) o.removeFromParent(); }
  const hood = root.getObjectByName('hood');                 // 引擎蓋上的 SOMECA 640 字樣（黑、白字材質）不顯示：教具上沒有
  if (hood) { const rm = []; hood.traverse(o => { if (o.isMesh && /^(Noir|Blanc)$/.test(o.material.name)) rm.push(o); }); rm.forEach(o => o.removeFromParent()); }
  exhibitHood(root);
  // 水箱護罩（進氣格柵）：橘色面板開兩個圓角窗，窗框銀色，後面各一片鐵絲網（教具照片 1af411dc：兩個高窗、中間一條橘色分隔，網子在窗框後方）。
  // 12/02 幫手 G2：原本整片面板放在 x 1.21～1.43，整個浮在原模型鼻罩前面（從側面看是一塊突出的板），鼻罩中段的橫帶從窗裡露出來。
  // 改成嵌進原模型鼻罩（body）的開口：鼻罩側壁前緣由上往下往後斜（量自模型：y 1.0 → x 1.13、y 0 → 0.99、y −1.0 → 0.85），
  // 側壁內面 |z| 由 1.51（y 1.0）收到 1.34（y −0.8），上方是鼻罩頂蓋（下緣 y 約 1.3，面板上緣塞進頂蓋下面）、下方是下唇（y −1.1 以下）。
  // 面板前面和側壁前緣齊平（x = GX0 + GK·y），外形跟著側壁內面收窄（半寬 GW(y)）；原模型鼻罩中段的橫帶（Someca 的上、下兩段格柵之間）丟掉
  dropTris(root, 'body', null, c => c.x > 0.95 && c.y > 0.1 && c.y < 0.98 && Math.abs(c.z) < 1.5);
  // 12/02 幫手 K：原模型兩側大燈的支臂（body，x −0.98～−0.57、y −0.63～−0.11）內端貼在鼻罩側板外面；引擎蓋完全關閉時左臂內端下角
  // 插進側板約 0.01。側板外面 |z| = 1.525 − 0.12·(−0.12 − y)（x −0.95～−0.6 斷面量得），支臂內端頂點夾到側板外 0.015
  nudgeVerts(root, 'body', v => { if (v.x < -1.0 || v.x > -0.55 || v.y < -0.7 || v.y > -0.05) return false;
    const a = Math.abs(v.z), zs = 1.525 - 0.12 * (-0.12 - v.y) + 0.015; if (a < 1.4 || a >= zs) return false; v.z = Math.sign(v.z) * zs; return true; });
  const GX0 = 0.99, GK = 0.14, GW = y => 1.405 + 0.095 * y, GY0 = -1.08, GY1 = 1.31, GAP = 0.13, GT = 0.08;   // GT：面板厚度
  const shear = new THREE.Matrix4().set(1, GK, 0, GX0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);   // 平面座標（前面 x = 0）→ 斜面
  const flat = g => g.rotateY(Math.PI / 2).applyMatrix4(shear);                               // 形狀座標 (z, y)、擠出方向 → +x
  const roundPoly = (p, pts, rs) => {   // 依序連接頂點，每個角以半徑 rs[i] 的二次曲線圓角
    const n = pts.length, at = (i, j, r) => { const a = pts[i], b = pts[j], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * r / d, a[1] + (b[1] - a[1]) * r / d]; };
    for (let i = 0; i < n; i++) { const pr = (i + n - 1) % n, nx = (i + 1) % n, s = at(i, pr, rs[i]), e = at(i, nx, rs[i]);
      if (i === 0) p.moveTo(...s); else p.lineTo(...s); p.quadraticCurveTo(pts[i][0], pts[i][1], ...e); }
    p.closePath(); return p;
  };
  const WY0 = -0.96, WY1 = 1.12, WM = 0.12;                                                   // 窗的上下緣、窗外緣離面板邊的距離
  const win = (s, grow = 0) => { const o = y => s * (GW(y) - WM + grow), i = s * (GAP - grow), y0 = WY0 - grow, y1 = WY1 + grow;
    const pts = [[i, y0], [o(y0), y0], [o(y1), y1], [i, y1]]; return s > 0 ? pts : pts.reverse(); };
  const winR = [0.16, 0.16, 0.36, 0.2];                                                       // 圓角：下內、下外、上外、上內（照片：上外角最圓）
  const plate = roundPoly(new THREE.Shape(), [[-GW(GY0), GY0], [GW(GY0), GY0], [GW(GY1), GY1], [-GW(GY1), GY1]], [0.12, 0.12, 0.3, 0.3]);
  for (const s of [-1, 1]) plate.holes.push(roundPoly(new THREE.Path(), win(s), s > 0 ? winR : [...winR].reverse()));
  const face = new THREE.Mesh(flat(new THREE.ExtrudeGeometry(plate, { depth: GT, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -GT)), ORANGE);
  const wire = mat('Calandre_mesh', 0xffffff, { map: wireTexture() });
  const nets = [-1, 1].map(s => {   // 網子：面板背面後方 0.02，比窗大一圈（邊緣藏在面板後面）；UV 用形狀座標（網目大小和原本相近）
    const g = new THREE.ShapeGeometry(new THREE.Shape(win(s, 0.06).map(p => new THREE.Vector2(...p))));
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.3, (uv.getY(i) - WY0) / 2.6);
    return new THREE.Mesh(flat(g.translate(0, 0, -GT - 0.02)), wire); });
  // 兩個窗各一圈銀色窗框（教具照片）：凸出面板前面 0.035，往窗內包 0.02
  const frames = [-1, 1].map(s => { const sh = roundPoly(new THREE.Shape(), win(s, 0.07), (s > 0 ? winR : [...winR].reverse()).map(r => r + 0.05));
    sh.holes.push(roundPoly(new THREE.Path(), win(s, -0.02), (s > 0 ? winR : [...winR].reverse()).map(r => Math.max(0.05, r - 0.02))));
    return new THREE.Mesh(flat(new THREE.ExtrudeGeometry(sh, { depth: 0.035 + GT - 0.01, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -(GT - 0.01))), mat('cHROME', lin(0.5, 0.52, 0.55))); });
  // 12/03 幫手 T2（影片 walk2_t55–56）：鼻端正面頂上、左格柵窗內上角前面有一片小橘色蓋板（圓角長方形，上緣鉸鏈，蓋板稍微翹起；
  // 寬約格柵窗的 1/4、高約 0.6）。用途看不出（推測為加水口／搖把孔蓋或銘牌座），位置與尺寸為目測
  const NP = { u0: 0.16, u1: 0.46, y0: 0.66, y1: 1.3 };
  const npS = roundPoly(new THREE.Shape(), [[NP.u0, NP.y0], [NP.u1, NP.y0], [NP.u1, NP.y1], [NP.u0, NP.y1]], [0.05, 0.05, 0.05, 0.05]);
  const npTilt = new THREE.Matrix4().makeTranslation(0, NP.y1, 0).multiply(new THREE.Matrix4().makeRotationX(-0.08)).multiply(new THREE.Matrix4().makeTranslation(0, -NP.y1, 0));   // 下緣往前翹約 5°
  const noseFlap = new THREE.Mesh(flat(new THREE.ExtrudeGeometry(npS, { depth: 0.03, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, 0.012).applyMatrix4(npTilt)), ORANGE);
  const noseHinge = new THREE.Mesh(flat(new THREE.CylinderGeometry(0.025, 0.025, NP.u1 - NP.u0 - 0.06, 8).rotateZ(Math.PI / 2).translate((NP.u0 + NP.u1) / 2, NP.y1 - 0.02, 0.035)), mat('cHROME', lin(0.5, 0.52, 0.55)));
  group(root, 'grille', [face, ...nets, ...frames, noseFlap, noseHinge]);
  // 油箱：引擎上方大圓角油箱，加油口在上
  // 干涉檢查 11/26：原本高 1.2、底面 y 0.38，壓進原模型搖臂蓋（頂 0.62）與加機油蓋（0.66）、噴油泵油管（0.47）、水箱上水管（0.48）；
  // 頂面 1.58 已貼著關閉的引擎蓋內面，所以不能整個抬高：改成高 0.9（底 0.67、頂 1.57，估計值），加油口跟著下移
  // 12/02 幫手 K：引擎蓋完全關閉時（蓋內面在 z −0.35 約 y 1.66、z 0 約 1.70、z ±1.0 約 1.62），加油口蓋頂（1.67）頂到蓋內面。
  // 油箱頂降 0.03（高 0.87、頂 1.54，底仍 0.67）、加油口蓋改矮（高 0.09、頂 1.62），蓋頂離蓋內面約 0.04（照片 a551b94a：油箱頂緊貼在蓋下）
  // 12/25 使用者：油箱與托架一帶有破圖。原本箱底（0.67）和托架橫樑頂同一個平面、離缸體加油蓋與空濾只有 0.003～0.006。
  // 箱底抬到 0.69、前端縮 0.03（頂面不動）；托架、油管接頭都改成停在箱皮外面（量測：arch_work/gap.js、pen.js）
  const tank = new THREE.Mesh(new RoundedBoxGeometry(3.27, 0.85, 2.7, 4, 0.3).translate(-3.865, 1.115, 0), ORANGE);
  // 12/03 幫手 R2（教具影片 walk1_t06–08、walk2_t32–33、t52）：加油口蓋在油箱頂的後半、靠右側（開窗正上方，窗裡看得到下面的綠色加油管）
  const TCAP = { x: -4.45, z: 0.62 };
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 20).translate(TCAP.x, 1.575, TCAP.z), STEEL);
  // 油箱內部（只從右側開窗看得到；淺綠漆，同教具）：加油管（蓋下的短管）、一片橫向隔板（上緣中間缺口）、底部出油口圓座與彎管
  const TIN = mat('TankIn', lin(0.36, 0.64, 0.12));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 20, 1, true).translate(TCAP.x, 1.29, TCAP.z), TIN);
  const baffle = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.03, 0.56, 0.9).translate(-4.05, 1.03, -0.67), new THREE.BoxGeometry(0.03, 0.56, 0.9).translate(-4.05, 1.03, 0.67),
    new THREE.BoxGeometry(0.03, 0.26, 0.44).translate(-4.05, 0.88, 0)]), TIN);   // 隔板：兩片＋中間下半（上半缺口讓油流通）
  const pick = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.16, 0.16, 0.02, 20).translate(-4.85, 0.735, 0.15),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-4.85, 0.74, 0.15], [-4.6, 0.75, 0.35], [-4.2, 0.76, 0.55], [-3.95, 0.82, 0.9]].map(p => new THREE.Vector3(...p))), 16, 0.035, 8)]), TIN);
  // 油箱降低高度後底面離缸頭約 0.24：前後各加一付橘色托架（兩支腳＋橫樑）立在缸頭兩側，避免看起來懸空（托架形式推測，照片看不到）
  const brk = [];
  const pads = [];
  for (const x of [-2.75, -5.15]) {   // 腳立在缸頭頂面（y 0.13，z ±0.6，搖臂蓋兩側）；橫樑頂 0.64，上面兩塊黑色橡膠墊托住箱底（墊頂 0.672、箱底 0.69）
    brk.push(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.5).translate(x, 0.61, 0), ORANGE));
    for (const z of [-0.6, 0.62]) { const y0 = z < 0 ? 0.14 : 0.12; brk.push(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6 - y0, 0.08).translate(x, (0.6 + y0) / 2, z), ORANGE)); }   // 腳插進搖臂蓋頂（0.16）、缸頭頂（0.13）一點，窄一點才不會和橫樑側面同平面
    for (const z of [-0.42, 0.42]) pads.push(new THREE.BoxGeometry(0.16, 0.05, 0.34).translate(x, 0.647, z));
  }
  group(root, 'tank', [tank, cap]); brk.push(new THREE.Mesh(mergeGeometries(pads), mat('Noir mat', lin(0.02, 0.02, 0.02)))); group(root, 'tank_brk', brk); group(root, 'tank_in', [neck, baffle, pick]);   // 托架另成一組：tractor-lab 以 tank 的外框量開窗範圍
  // 引擎蓋後緣與儀表板之間的車身開口（x -6.42～-5.72、z ±0.42，頂面 y 1.67）：原模型的舊油箱（tank_old，在儀表板前下方）頂面從這裡露出來，
  // 舊油箱拿掉後從上方看得到下面的離合器殼。補一片橘色蓋板，頂面略低於車身頂面，邊緣被車身蓋住。
  // 這段車身頂面連同蓋板，在 tractor-lab.js（SPLITS）與 tractor-hero.js（splitDeck）拆出來併入引擎蓋，跟著掀開
  const cowl = root.getObjectByName('body');
  if (cowl) { const m = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.08, 0.98, 2, 0.03).translate(-6.07, 1.625, 0), ORANGE); m.name = 'mesh_body_cowl'; cowl.add(m); }
  // 機油濾清器（12/02 幫手 A2 改名；原本當成空氣濾清器）：教具照片 cac201a6、be148aa1 近拍，濾芯上的字「…CIA OLIO … CHIMICAMENTE」
  //   （cartuccia olio：機油濾芯），位置在水箱正後面、引擎左前方、進氣歧管前端上方（照片 block：歧管前端左上角就是這個 tecnocar 筒）。
  //   銀色 tecnocar 外殼（tractor-lab 在左側開窗，切面紅）＋下方灰色鑄鐵座＋銀色上蓋；裡面藍白濾芯另成一組（不被開窗切掉）。
  //   原本接在它上面的彎管、波紋軟管、穿蓋直管、橘色預濾器與蓋上護圈都拿掉：照片裡的黑色波紋管＋銀色彎管其實是水箱上水管，
  //   橘色圓頂是右前方油浴式空濾的頂蓋（從左前方看過去），引擎蓋上沒有開孔（見下方油浴式空濾、水箱上水管）
  // 12/02 幫手 G2：幫手 Y 為了不碰關閉的引擎蓋，把濾清器移到 (−2.42, −0.29, −1.72)，結果筒身掛在蓋側板下緣外面、外露。
  // 照片：濾清器在水箱正後方、引擎蓋裡（55fbcf8e、a551b94a）。改放在水箱後面的空間（量自模型）：
  //   前面是風扇（葉尖 x −1.61～−1.70、|z| ≤ 0.97）、後面是油箱前端（x −2.2，底 y 0.67 以上）、下面是發電機（頂 y −0.37，z −0.63～−1.31）、
  //   外側是引擎蓋側板內面（z 約 −1.56～−1.65）。原尺寸（筒半徑 0.36、總高 1.32）放不下，整組縮成 AS = 0.75 倍（示意比例）：
  //   筒 x −2.29～−1.75、z −1.49～−0.95，鑄鐵座底 y −0.35、上蓋頂 0.64（油箱底 0.71 下方）
  const AS = 0.75, AFP = new THREE.Vector3(-2.02, 0.07, -1.22);   // 濾清器中心（筒身以外的零件也以此為準）
  const AF = new THREE.Vector3();                                  // 筒身、上蓋、座、濾芯、紅框先在原點以原尺寸建立，再縮放、平移到 AFP
  const place = ms => ms.forEach(m => m.geometry.scale(AS, AS, AS).translate(AFP.x, AFP.y, AFP.z));
  const SILVER = mat('cHROME', lin(0.6, 0.62, 0.65)), GRIS = mat('Gris', lin(0.32, 0.33, 0.34)), HOSE = mat('Noir mat', lin(0.02, 0.02, 0.02));
  // 12/02 幫手 N1：照片 cac201a6／be148aa1 近拍，筒身是矮胖的（高約為直徑的 0.75），上蓋是有四條肋的圓頂、中間一顆六角螺栓；
  // 開窗從鑄鐵座上緣一直開到筒身頂（tractor-lab setupWindows 的機油濾清器窗高改成筒高 −45%～+50%）。筒高 0.9 → 0.55（底仍在 −0.25）
  // 另：近拍可讀到濾芯上的字「…CIA OLIO … CHIMICAMENTE」（cartuccia olio：機油濾芯）→ 12/02 使用者確認為機油濾清器，群組改名 oilfilter／oilfilter_in
  const CH = 0.55, CY = -0.25 + CH / 2;
  // 12/03 幫手 T2（影片 walk2_t58–60）：上蓋只是筒頂微凸的淺圓頂（高約筒徑的 1/10），中央一顆螺栓；原本 0.42 倍半球＋高肋太高 → LIDK 0.2，肋與螺栓跟著降低
  const LIDK = 0.2;
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, CH, 32).translate(AF.x, AF.y + CY, AF.z), SILVER);           // 第一個網格：tractor-lab 以它量開窗範圍
  const lidG = [new THREE.SphereGeometry(0.37, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, LIDK, 1).translate(AF.x, AF.y + CY + CH / 2, AF.z)];
  for (let k = 0; k < 4; k++) lidG.push(new THREE.BoxGeometry(0.05, 0.05, 0.3).translate(0, 0, 0.16).rotateX(-0.2).rotateY(k * Math.PI / 2 + Math.PI / 4).translate(AF.x, AF.y + CY + CH / 2 + 0.035, AF.z));   // 四條肋（推測角度）
  lidG.push(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 6).translate(AF.x, AF.y + CY + CH / 2 + 0.085, AF.z));   // 中央六角螺栓
  const lid = new THREE.Mesh(mergeGeometries(lidG), SILVER);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.33, 0.32, 32).translate(AF.x, AF.y - 0.4, AF.z), GRIS);
  // （照片 cac201a6：鑄鐵座右後方有帶螺栓的安裝耳，鎖在引擎前端。12/02 A2 試過加安裝臂，但座和缸體前端之間被進氣歧管前端凸緣、進氣軟管與發電機皮帶擋住，
  //   示意比例下放不下，未加；座與缸體之間的連接待以後整理）
  place([can, lid, bowl]); group(root, 'oilfilter', [can, lid, bowl]);
  const el = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, CH - 0.06, 32).translate(AF.x, AF.y + CY, AF.z), mat('Filtre', 0xffffff, { map: filterTexture() }));
  // 開窗切口的紅框（位置對應 tractor-lab setupWindows：x 取筒寬 ±35%、y 取筒高 -20%～+35%）；半徑略小於外殼，關窗時藏在殼內
  const RR = 0.35, wx = 0.72 * 0.35, wz = Math.sqrt(RR * RR - wx * wx), y0 = AF.y + CY - CH * 0.45, y1 = AF.y + CY + CH * 0.5 - 0.03, REDM = mat('Coupe', lin(0.6, 0.03, 0.03)), a0 = Math.asin(wx / RR);
  const frame = [-1, 1].map(s => new THREE.Mesh(new THREE.BoxGeometry(0.05, y1 - y0 + 0.05, 0.05).translate(AF.x + s * wx, (y0 + y1) / 2, AF.z - wz), REDM));
  for (const y of [y0, y1]) frame.push(new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, 0.05, 24, 1, true, Math.PI - a0, 2 * a0).translate(AF.x, y, AF.z), REDM));
  frame.forEach(m => { m.userData.cutOnly = true; m.visible = false; });   // 12/03 Q1b：紅框的角凸出筒身外約 0.02，駕駛模式／剖切關閉時看得到 → 只在剖切時顯示
  place([el, ...frame]); group(root, 'oilfilter_in', [el, ...frame]);
  airAndHoses(root, ORANGE, SILVER, GRIS, HOSE);
  batteries(root, ORANGE);
  // 12/03 T2：使用者要求大燈恢復原模型（v1.05：原尺寸、原位置、原支臂），R1 的 moveLamps() 已移除
  cages(root, ORANGE);
  // 教具的排氣歧管在左側往下排（照片 d6454ae6），沒有直立排氣管：原模型左側排氣歧管（黃銅色）與直立排氣管丟掉，改用 buildLeftSide 建立；
  // 左側黑色圓筒（原模型的濾清器）也丟掉，換成雙聯柴油濾清器（油尺往下，保留）。放在這裡，曳引機頁與首頁封面一致
  dropTris(root, 'cut_engine', 'Laiton', c => c.z < -0.6);
  dropTris(root, 'cut_engine', 'Noir', c => c.z < -0.8 && c.x < -3.0 && c.y > -1.9);
  // 12/02 幫手 N1（照片比對）：
  // (1) 前軸：原模型是方形箱型樑（約 0.62 × 0.86、前面一排六角螺栓）；教具前軸是細的圓管，兩側各一個管夾（照片 1af411dc、frontaxle）。
  //     兩端轉向節軸座（|z| > 3.3）與中央支架段（|z| < 0.75）（|z| < 0.9，綠色前軸支架包住的部分）保留，中間的箱型樑丟掉，換成 r 0.22 的圓管＋兩個管夾。
  //     加在同一個網格（mesh_34）裡，零件名稱（前軸樑）與轉向動畫不變。管徑、管夾位置為照片目測（推測）
  // 樑分兩段：外段（Noir）＋套在裡面的內段（Calandre，|z| < 2.35，前面那排六角螺栓在內段上）；兩者的樑身都丟（內段只丟 x > −0.7、y < −2.6 的樑身，
  // 同一網格的轉向柱不動）。長條三角形（樑面從中段伸到端座）看頂點範圍也丟
  const beam = (c, tv) => { const zs = tv.map(p => Math.abs(p.z)), lo = Math.min(...zs), hi = Math.max(...zs);
    const zl = Math.min(...tv.map(p => p.z)), zh = Math.max(...tv.map(p => p.z));   // 也有從左端座橫跨到右端座的長三角形（z −2.65 → 2.65）
    return (Math.abs(c.z) > 0.9 && Math.abs(c.z) < 3.4) || (hi > 0.9 && lo < 3.4 && hi - lo > 0.1) || zh - zl > 1.9; };
  dropTris(root, 'steering', 'Noir', beam);
  dropTris(root, 'steering', 'Calandre', (c, tv) => c.x > -0.7 && c.y < -2.6 && beam(c, tv));
  const AXC = { x: -0.1, y: -3.1, r: 0.22, z: 3.45 };
  const axleG = [new THREE.CylinderGeometry(AXC.r, AXC.r, 2 * AXC.z, 24).rotateX(Math.PI / 2).translate(AXC.x, AXC.y, 0)];
  for (const s of [-1, 1]) {   // 管夾：一圈略粗的箍＋上方兩支螺栓頭（照片：前軸兩側各一個 U 形夾）
    axleG.push(new THREE.CylinderGeometry(AXC.r + 0.05, AXC.r + 0.05, 0.22, 20).rotateX(Math.PI / 2).translate(AXC.x, AXC.y, s * 1.75));
    axleG.push(new THREE.BoxGeometry(0.5, 0.1, 0.3).translate(AXC.x, AXC.y + AXC.r + 0.06, s * 1.75));
  }
  // 12/03 幫手 T2（使用者：前軸粗管看起來沒接到輪子）：軸端補一個直立的主銷座（軸眼，r 0.19、y −3.45～−2.6），夾在轉向節上叉（y −2.5）與下座（y −3.6）之間，
  // 上方露出主銷頭；主銷軸線 x −0.1、|z| 3.62（tractor-lab setupWheels 的 KP_Z，轉向節繞這條軸轉）。影片 walk2_t26–28：軸管末端接灰色鑄件（主銷座）再接轉向節
  for (const s of [-1, 1]) {
    axleG.push(new THREE.CylinderGeometry(0.19, 0.19, 0.85, 20).translate(-0.1, -3.025, s * 3.62));
    axleG.push(new THREE.CylinderGeometry(0.075, 0.075, 1.3, 10).translate(-0.1, -3.0, s * 3.62));
  }
  appendTris(root, 'mesh_34', axleG);
  // (2) 噴油管：原模型黑色（Noir），教具是銀色鋼管（照片 4c4256b6、e471e0e9、d1d6615f）→ tractor-lab REPAINT 改色（fuel × Noir → silver）
  // (3) 右側缸頭旁的黑色粗長管（原模型 fuel × Noir mat，x −5.4～−2.55、y −0.15～0.5、z > 0.6）：教具右側沒有（照片 4c4256b6、e471e0e9、d1d6615f），丟掉。
  //     同一網格前後兩個黑色濾杯保留
  const inTube = p => p.x > -5.4 && p.x < -2.55 && p.y > -0.15 && p.y < 0.5 && p.z > 0.6;   // 管身＋後端圓頂（x 到 −5.35）；長條三角形看頂點
  dropTris(root, 'fuel', 'Noir mat', (c, tv) => inTube(c) || (tv.some(inTube) && Math.max(...tv.map(p => p.x)) - Math.min(...tv.map(p => p.x)) > 0.3));
  // 12/03 幫手 R1（影片 walk2_t01–03、t25–26）：直列噴油泵實車較低（泵身約在缸體中段高度、缸頭下方）。原模型泵身（x −4.3～−2.35、z > 0.55）整個往下 INJ_DROP；
  // 高壓油管與低壓油管的頂點依高度漸變（y −0.1 以下全移、y 0.35 以上不動），管子跟著拉長。下移後泵身內側會碰到缸體側面（缸體越往下越寬），
  // 同時往外移 INJ_OUT。泵前端對到正時齒輪室下方的圓形驅動殼（engine_acc，y −1.37～−0.76）
  const sm = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const wDrop = v => v.z < 0.55 ? 0 : sm(-4.47, -4.3, v.x) * (1 - sm(-2.35, -2.18, v.x)) * (1 - sm(-0.1, 0.35, v.y));
  nudgeVerts(root, 'fuel', v => { const w = wDrop(v); if (!w) return false; v.y -= INJ_DROP * w; v.z += INJ_OUT * w; return true; });
  liftPump(root);
  coolGlbCut(root);   // 12/22 tra：剖切時原模型水泵殼與節溫器座換成 tractor-lab 的剖面（tr-tra.js buildCoolDetail）
  injCut(root);
  hydPump(root);
  dash(root);
  steerBox(root);
  hoodRod(root);
}
// 12/02 幫手 A2：油浴式空氣濾清器、進氣管、水箱上水管（使用者 12/02 決定：整套照實車重做）。座標：+x 車頭、+y 上、+z 右
function airAndHoses(root, ORANGE, SILVER, GRIS, HOSE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), curve = pts => new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
  const tubeOn = (cv, t0, t1, r, m, seg = 24) => { const pts = []; for (let i = 0; i <= seg; i++) pts.push(cv.getPointAt(t0 + (t1 - t0) * i / seg)); return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 12), m); };
  const clamp = (cv, t, r, m) => { const p = cv.getPointAt(t), d = cv.getTangentAt(t);   // 管夾：一圈細環，套在曲線 t 處、垂直於管子
    return new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 6, 24).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)).translate(p.x, p.y, p.z), m); };
  const ribTube = (cv, r, amp, ribs, m) => {   // 波紋管：半徑沿長度起伏（兩端各留一段平的管口套在接頭上）
    const N = ribs * 6 + 12, RS = 14, g = new THREE.TubeGeometry(cv, N, r, RS), pa = g.attributes.position, c = V(0, 0, 0), v = V(0, 0, 0);
    for (let i = 0; i <= N; i++) { cv.getPointAt(i / N, c); const k = i < 6 || i > N - 6 ? 1 : 1 + amp * Math.cos(2 * Math.PI * (i - 6) / 6);
      for (let j = 0; j <= RS; j++) { const q = i * (RS + 1) + j; v.fromBufferAttribute(pa, q).sub(c).multiplyScalar(k).add(c); pa.setXYZ(q, v.x, v.y, v.z); } }
    g.computeVertexNormals(); return new THREE.Mesh(g, m); };
  const CLAMP = mat('cHROME', lin(0.55, 0.57, 0.6));

  // ---- 油浴式空氣濾清器（照片 7b8f9842、55fbcf8e）----
  // 右前方、水箱正後面：橘色高圓筒，中段一條鋼箍（前外側兩顆螺栓鎖緊，後側鉸在橘色托架上）；頂上是蘑菇形頂蓋＋朝前的進氣斗（內面淺藍）。
  // 教具剖開：下方油杯與上段筒身各切掉朝前內側（+x、−z）的四分之一，切口紅、油杯內壁黃（照片近拍：油杯切口看得到黃色內壁，筒身上段切口看得到黑色濾網）。
  // 油浴式原理：空氣從頂蓋進、經中央管往下衝到油面急轉向上，灰塵被機油黏住；再往上穿過沾油的金屬濾網，從上段側面出口接進氣管。
  // 比例依照片（筒徑：總高約 1：3.3）；筒半徑 0.26（直徑約 8 cm，示意比例，實車約 15 cm）：前面水箱背面 x −1.52、後面正時齒輪室 x −2.10、
  // 內側風扇葉尖 |z| 0.97、外側引擎蓋側板內面 z ≈ 1.56、頂上引擎蓋內面 y ≈ 1.57（皆量自模型）。引擎蓋沒有開孔，整個濾清器在蓋內
  // 12/03 幫手 R1（影片 walk1_t00–05、t20–22、walk2_t30–31、t53）：教具空濾粗很多（直徑約和水箱寬同級），筒半徑 0.26 → 0.38（下面的外形仍以 0.26 寫，KR 倍徑向放大）；
  // 往後、往外移到 x −1.97、z 1.50（前面是鼻罩後緣 x −1.55、內側後方是油箱圓角）。剖開的四分之一改在「前外側」（+x、+z：影片油杯窗朝前外、看得到黃色機油），
  // 進氣斗加大、朝外（+z）偏前 30°。展示時沒有引擎蓋側板；駕駛模式闔上的引擎蓋側板需要在進氣斗處開缺口（R2）
  const OB = { x: -2.04, z: 1.55, r: 0.38 }, KR = OB.r / 0.26, OY = 0.25;
  const rs = g => g.translate(-OB.x, 0, -OB.z).scale(KR, 1, KR).translate(OB.x, 0, OB.z);
  const OBM = mat('AirBath', lin(0.8, 0.08, 0.01)), YELW = mat('Interieur', lin(0.85, 0.62, 0.02)), BLUE = mat('Bleu', lin(0.3, 0.55, 0.8)), RED = mat('Coupe', lin(0.6, 0.03, 0.03));
  const BAND = mat('cHROME', lin(0.42, 0.43, 0.44));
  const CUT0 = Math.PI / 2, CUTL = Math.PI * 1.5;   // Lathe：x = r sin φ、z = r cos φ。留 φ = π/2 … 2π，剖掉 φ ∈ (0, π/2)＝朝前（+x）外側（+z）的四分之一
  const lathe = (prof, m, cut = false, dr = 0, ph0, phL) => new THREE.Mesh(rs(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r + dr), y)), 40, ph0 ?? (cut ? CUT0 : 0), phL ?? (cut ? CUTL : Math.PI * 2)).translate(OB.x, 0, OB.z)), m);
  const CUP = [[0.002, -0.28], [0.12, -0.27], [0.2, -0.23], [0.245, -0.15], [0.25, -0.05], [0.25, 0.08]];          // 油杯（剖開）
  const BEAD = [[0.25, 0.08], [0.268, 0.09], [0.268, 0.13], [0.26, 0.14]];                                            // （外徑原 0.276：引擎蓋闔上時碰側板）                                            // 油杯與筒身接合處的兩道凸緣
  const LOW = [[0.26, 0.14], [0.26, 0.57], [0.272, 0.585], [0.26, 0.6]];                                              // 筒身下段（鋼箍所在，不剖）
  const UP = [[0.26, 0.6], [0.26, 0.66], [0.24, 0.74], [0.19, 0.81], [0.11, 0.85], [0.07, 0.86]];                    // 筒身上段＋圓頂（剖開）
  const CAP = [[0.06, 0.9], [0.25, 0.92], [0.255, 0.95], [0.22, 0.97], [0.22, 1.25], [0.19, 1.33], [0.11, 1.38], [0.002, 1.39]];   // 頂蓋
  const cup = lathe(CUP, OBM, true), bead = lathe(BEAD, OBM), low = lathe(LOW, OBM), up = lathe(UP, OBM, true), cap = lathe(CAP, OBM);
  const neck = new THREE.Mesh(rs(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 20).translate(OB.x, 0.88, OB.z)), GRIS);   // 頂蓋下的短頸（照片：頂蓋和筒身之間有空隙與螺帽）
  // 鋼箍：y 0.25～0.53；前外側（φ 35°）兩片耳板＋兩顆螺栓，後側（−x）一支直立鉸鏈銷＋橘色托架往下鎖在正時齒輪室頂（托架形式推測）
  const band = new THREE.Mesh(new THREE.CylinderGeometry(OB.r + 0.012, OB.r + 0.012, 0.28, 40, 1, true).translate(OB.x, 0.39, OB.z), BAND);
  const ea = 35 * Math.PI / 180, ed = V(Math.cos(ea), 0, Math.sin(ea)), et = V(-Math.sin(ea), 0, Math.cos(ea)), ep = V(OB.x, 0.39, OB.z).addScaledVector(ed, OB.r + 0.04);
  const earG = [new THREE.BoxGeometry(0.06, 0.26, 0.035)];
  for (const y of [-0.07, 0.07]) earG.push(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 6).rotateX(Math.PI / 2).translate(0, y, 0));   // 螺栓（穿過兩片耳板）
  const ear = new THREE.Mesh(mergeGeometries(earG.map(g => g.toNonIndexed ? g.toNonIndexed() : g)).applyMatrix4(new THREE.Matrix4().makeBasis(ed, V(0, 1, 0), et)).translate(ep.x, ep.y, ep.z), BAND);
  const hx = OB.x - OB.r - 0.03;
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 10).translate(hx, 0.39, OB.z), BAND);
  const brk = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.04, 0.5 + OY, 0.2).translate(hx - 0.04, 0.28 - OY / 2, OB.z), new THREE.BoxGeometry(0.16, 0.04, 0.2).translate(hx - 0.1, 0.03 - OY, OB.z)]), ORANGE);   // 腳板在低壓油管（y −0.01）上方
  // 進氣斗：頂蓋下半往前（偏外 15°）伸出的扁方管，口朝前，內面淺藍；底面高於水箱頂（y 1.0）
  // 12/03 R1：斗朝外偏前 30°（sa = 60°，從 +x 量起），寬 0.52、高 0.32、伸出頂蓋外約 0.3（影片 walk1_t03–05）
  // （角度用 66°、寬 0.46：60° 時斗口前角碰到鼻罩側板後緣 x −1.62）
  const sa = 66 * Math.PI / 180, sd = V(Math.cos(sa), 0, Math.sin(sa)), ss = V(-Math.sin(sa), 0, Math.cos(sa)), S0 = 0.15, S1 = 0.58, SW = 0.46, SH = 0.32, SY = 1.12, ST = 0.025;
  const plate = (w, h, l, off) => new THREE.BoxGeometry(l, h, w).translate((S0 + S1) / 2, off[1], off[0]);   // 斗的局部座標：x 沿開口方向、z 橫向
  const toScoop = g => g.applyMatrix4(new THREE.Matrix4().makeBasis(sd, V(0, 1, 0), ss)).translate(OB.x, SY, OB.z);
  const shell = mergeGeometries([plate(SW, ST, S1 - S0, [0, SH / 2]), plate(SW, ST, S1 - S0, [0, -SH / 2]), plate(ST, SH, S1 - S0, [SW / 2, 0]), plate(ST, SH, S1 - S0, [-SW / 2, 0])]);
  const lining = mergeGeometries([plate(SW - 2 * ST, 0.004, S1 - S0 - 0.01, [0, SH / 2 - ST / 2 - 0.003]), plate(SW - 2 * ST, 0.004, S1 - S0 - 0.01, [0, -SH / 2 + ST / 2 + 0.003]),
    plate(0.004, SH - 2 * ST, S1 - S0 - 0.01, [SW / 2 - ST / 2 - 0.003, 0]), plate(0.004, SH - 2 * ST, S1 - S0 - 0.01, [-SW / 2 + ST / 2 + 0.003, 0])]);
  const scoop = new THREE.Mesh(toScoop(shell), OBM), scoopIn = new THREE.Mesh(toScoop(lining), BLUE);
  group(root, 'airfilter', [low, cup, up, cap, bead, neck, band, ear, hinge, brk, scoop, scoopIn]);   // 順序和 tractor-lab 的名稱規則（GLB_NAME.airfilter）對應

  // 內部（從剖開的四分之一看得到）：油杯黃色內壁、機油（琥珀色）、中央進氣管、金屬濾網、切口紅邊
  const cupIn = lathe(CUP.slice(1), YELW, true, -0.012);
  const oil = new THREE.Mesh(mergeGeometries([new THREE.LatheGeometry([[0.002, -0.26], [0.12, -0.255], [0.19, -0.215], [0.232, -0.14], [0.236, -0.04]].map(p => new THREE.Vector2(...p)), 32),
    new THREE.CircleGeometry(0.236, 32).rotateX(-Math.PI / 2).translate(0, -0.04, 0).toNonIndexed()].map(g => g.index ? g.toNonIndexed() : g)).scale(KR, 1, KR).translate(OB.x, 0, OB.z), mat('Huile', lin(0.85, 0.62, 0.05)));   // 影片：油杯窗裡的油是黃色
  const ctube = new THREE.Mesh(rs(new THREE.CylinderGeometry(0.07, 0.07, 0.86, 20, 1, true).translate(OB.x, 0.43, OB.z)), GRIS);           // 中央管：頂蓋 → 油面上方 0.04
  const EL = [[0.08, 0.42], [0.245, 0.42], [0.245, 0.72], [0.08, 0.72], [0.08, 0.42]];                                                // 濾網（環形，沾油的金屬絲）
  const elem = new THREE.Mesh(rs(new THREE.LatheGeometry(EL.map(p => new THREE.Vector2(...p)), 32).translate(OB.x, 0, OB.z)), mat('Tamis', lin(0.06, 0.06, 0.07)));
  const edges = [];
  for (const prof of [CUP, UP]) for (const ph of [0, Math.PI / 2])
    edges.push(new THREE.TubeGeometry(curve(prof.filter(p => p[0] > 0.01).map(([r, y]) => [OB.x + KR * r * Math.sin(ph), y, OB.z + KR * r * Math.cos(ph)])), 16, 0.01, 5));
  for (const [r, y] of [[0.25, 0.08], [0.26, 0.6]])
    edges.push(new THREE.TubeGeometry(curve(Array.from({ length: 9 }, (_, i) => { const ph = i / 8 * Math.PI / 2; return [OB.x + KR * r * Math.sin(ph), y, OB.z + KR * r * Math.cos(ph)]; })), 12, 0.01, 5));
  const cutEdge = new THREE.Mesh(mergeGeometries(edges), RED); cutEdge.userData.cutOnly = true;
  // 駕駛模式（不剖切）：補上剖掉的四分之一（cutCloser）
  const closer = [CUP, UP].map(prof => { const m = lathe(prof, OBM, false, 0, 0, Math.PI / 2); m.userData.cutCloser = true; m.visible = false; return m; });
  group(root, 'airfilter_in', [oil, cupIn, ctube, elem, cutEdge, ...closer]);
  // 12/03 R1：整組抬高 OY（加粗後油杯底會碰到下方的噴油泵驅動殼與燃油濾杯；影片裡空濾也比原本高，頂蓋約和水箱頂同高）。托架腳板留在原高度
  for (const n of ['airfilter', 'airfilter_in']) root.getObjectByName(n).children.forEach(m => m.geometry.translate(0, OY, 0));

  // ---- 進氣管（照片 a551b94a、cac201a6、block）：濾清器上段內後側出口 → 黑色橡膠管 → 橘色鋼管從水箱上水管下方橫過引擎前端 →
  //   在機油濾清器內側往下 → 黑色橡膠管接左側進氣歧管前端（照片 block：歧管前端的黑色軟管與管夾）。走法依照片，橫過的高度與彎點為推測
  //   橫過段放在 x −1.75、y 0.46：後面是原模型右側濾杯（x ≤ −1.85）、前面下方是風扇（頂 y 0.37），上方是水箱上水管（底 y ≈ 0.59）
  const ip = curve([[-2.06, 0.8, 1.2], [-2.1, 0.72, 1.0], [-1.9, 0.6, 0.8], [-1.76, 0.49, 0.58], [-1.75, 0.46, 0.25], [-1.75, 0.46, -0.3],
    [-1.84, 0.41, -0.62], [-2.02, 0.22, -0.79], [-2.18, 0.0, -0.84], [-2.33, -0.11, -0.86], [-2.42, -0.12, -0.95], [-2.52, -0.12, -1.0]]);
  const pipe = tubeOn(ip, 0.04, 0.9, 0.09, ORANGE, 80);
  const hoseA = tubeOn(ip, 0, 0.07, 0.105, HOSE), hoseB = tubeOn(ip, 0.86, 1, 0.105, HOSE), hoseC = tubeOn(ip, 0.42, 0.5, 0.104, HOSE);   // C：橫過中線的一段橡膠管（照片：銀色彎管下方的黑色短管）
  const clamps = new THREE.Mesh(mergeGeometries([0.06, 0.88, 0.98].map(t => clamp(ip, t, 0.112, CLAMP).geometry)), CLAMP);
  group(root, 'airintake', [pipe, hoseA, hoseB, hoseC, clamps]);

  // ---- 水箱上水管（照片 a551b94a、cac201a6）：水箱上水室後面 → 黑色波紋軟管往後 → 銀色鑄鋁彎管往下 → 缸頭前端出水口（節溫器座，原模型）。
  // 原模型的上水管（cooling 第 4 個網格的上半）丟掉改用這組；下水管（同網格下半：水箱底 → 水泵）保留，照片拍不到
  dropTris(root, 'mesh_7_4', null, c => c.y > 0.15);
  moveRadiator(root);
  const hp = curve([[RAD.x0 + 0.03, 0.72, -0.05], [-1.45, 0.73, -0.05], [-1.9, 0.72, -0.05]]), ep2 = curve([[-1.86, 0.72, -0.05], [-2.02, 0.70, -0.04], [-2.11, 0.59, -0.02], [-2.13, 0.44, 0.0], [-2.13, 0.36, 0.0]]);   // 12/03 幫手 T2：水箱往前移（RAD），上水管跟著拉長
  const hose = ribTube(hp, 0.115, 0.13, 6, HOSE);
  const elbow = new THREE.Mesh(new THREE.TubeGeometry(ep2, 20, 0.095, 14), SILVER);
  const hclamps = new THREE.Mesh(mergeGeometries([0.05, 0.95].map(t => clamp(hp, t, 0.128, CLAMP).geometry)), CLAMP);
  group(root, 'coolhose', [hose, elbow, hclamps]);

  // ---- 12/03 幫手 R1：水箱剖切（影片 walk1_t03–04、walk2_t54）：右半上水室剖開（內面米白、切口紅、底板看得到扁橢圓的散熱管口），
  // 水箱芯外側（z > 0.42）在 y −0.3 以上切掉，切面看得到一排排扁管口（黑色管板）。原模型水箱（x −1.45～−1.02、|z| ≤ 1.25、上水室 y 0.45～1.0）
  // 由 tractor-lab 的開窗剖切（WIN.cooling：x −1.5～−0.98、y −0.3～1.05、z > 0.42）挖掉；這裡補切面。全部 cutOnly：駕駛模式（不剖切）隱藏、水箱恢復完整
  const RX0 = radX(-1.43), RX1 = radX(-1.03), RZ0 = 0.42, RZ1 = 1.23, RYC = -0.3, RYT = 0.45, RYTOP = 0.99;   // 12/03 T2：RX0／RX1 跟著水箱移動（radX）
  const tubeTex = (bg, hole) => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 128, 64);
    g.fillStyle = hole; for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(12 + k * 21 + (r % 2) * 6, 9 + r * 15, 8, 3.2, 0, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const plateY = (y, m) => new THREE.Mesh(new THREE.PlaneGeometry(RZ1 - RZ0, RX1 - RX0).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate((RX0 + RX1) / 2, y, (RZ0 + RZ1) / 2), m);   // 水平面（朝上），貼圖 u 沿 z
  const CREAM = mat('RadInt', lin(0.82, 0.78, 0.62)), FIN = mat('RadFin', lin(0.035, 0.035, 0.04));
  const coreCut = plateY(RYC, mat('RadCut', 0xffffff, { map: tubeTex('#1a1b1d', '#7d8288') }));               // 水箱芯切面：黑色管板上的扁管口
  const tankFloor = plateY(RYT, mat('RadTank', 0xffffff, { map: tubeTex('#d8d1b6', '#3a3a3a') }));             // 上水室底板（米白）：散熱管口
  const finWall = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, RYT - RYC).translate((RX0 + RX1) / 2, (RYC + RYT) / 2, RZ0), FIN);   // 切掉部分的內側面：散熱片
  const tankWall = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - RX0, RYTOP - RYT).translate((RX0 + RX1) / 2, (RYT + RYTOP) / 2, RZ0), CREAM);
  const rimG = [];
  for (const x of [RX0, RX1]) rimG.push(new THREE.BoxGeometry(0.03, RYTOP - RYC, 0.03).translate(x, (RYC + RYTOP) / 2, RZ1));               // 外側面切口（前、後兩條直邊）
  for (const y of [RYC, RYTOP]) rimG.push(new THREE.BoxGeometry(RX1 - RX0, 0.03, 0.03).translate((RX0 + RX1) / 2, y, RZ1), new THREE.BoxGeometry(0.03, 0.03, RZ1 - RZ0).translate(RX0, y, (RZ0 + RZ1) / 2), new THREE.BoxGeometry(0.03, 0.03, RZ1 - RZ0).translate(RX1, y, (RZ0 + RZ1) / 2));
  const rims = new THREE.Mesh(mergeGeometries(rimG), RED);
  const radMs = [coreCut, tankFloor, finWall, tankWall, rims]; radMs.forEach(m => { m.userData.cutOnly = true; m.visible = false; });   // 剖切開著時由 tractor-lab 顯示
  group(root, 'radcut', radMs);

  // ---- 12/03 幫手 R1：水箱下水管（影片 walk2_t69–71）：銀色 L 形鋼管，從水泵進水口往左、往下穿過發電機下方，轉往前接水箱左下角；兩端短黑橡膠管＋管夾。
  // 原模型的下水管（cooling 第 4 個網格剩下的下半段，灰色軟管）丟掉
  dropTris(root, 'mesh_7_4', null, () => true);
  const lp = new THREE.CatmullRomCurve3([[-1.99, -1.06, -0.1], [-2.0, -1.2, -0.4], [-2.02, -1.55, -0.85], [-2.0, -1.72, -1.05], [-1.9, -1.76, -1.1], [-1.5, -1.78, -1.1], [RAD.x0 + 0.02, -1.78, -1.06]].map(p => V(...p)), false, 'centripetal');   // 12/03 T2：終點跟著水箱往前（RAD.x0）
  const lpipe = tubeOn(lp, 0.06, 0.92, 0.06, SILVER, 60), lhA = tubeOn(lp, 0, 0.08, 0.075, HOSE), lhB = tubeOn(lp, 0.9, 1, 0.075, HOSE);
  const lcl = new THREE.Mesh(mergeGeometries([0.05, 0.95].map(t => clamp(lp, t, 0.085, CLAMP).geometry)), CLAMP);
  group(root, 'coolpipe', [lpipe, lhA, lhB, lcl]);
}
// 電瓶貼紙：黃底、紅色 FIAMM、藍色帶白字 Premium sm（影片 walk1_t13、walk2_t62 讀得到）
function fiammTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#f2cf1a'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#c8241e'; g.font = 'bold 34px sans-serif'; g.fillText('FIAMM', 14, 38);
  g.fillStyle = '#1f3f9a'; g.fillRect(10, 52, 150, 30); g.fillStyle = '#ffffff'; g.font = 'italic bold 22px sans-serif'; g.fillText('Premium sm', 16, 75);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 12/03 幫手 R1（整車影片 walk1_t09–14、walk2_t34–39、t62–63）：教具有「兩顆」黃色 FIAMM 12 V 電瓶，左右各一，長邊前後向、貼紙朝外，
// 位置在油箱後方、短罩（儀表板前）下面、離合器殼上方（x −6.92～−5.52）。使用者印象中的「水箱旁兩顆」其實是鼻罩側窗裡剖開的水箱芯（walk1_t03、walk2_t54）。
// 每顆：殼 1.40 × 0.85（高，不含上蓋）× 0.85（寬），上蓋 0.1；外側下半一片橘色外護蓋（上緣兩顆翼形螺帽），頂上灰色壓條＋兩支 J 型螺栓（黃色墊圈）勾住托盤。
// 剖切：每顆剖開一格（整個高度的外壁＋端壁拿掉），右顆在「前外角」、左顆在「後外角」（walk2_t37 / t62）；看得到灰色極板與深色隔板，切口紅（cutOnly）。
// 駕駛模式（不剖切）由 cutCloser 補上外壁與端壁。尺寸為影片目測（估計值）
function batteries(root, ORANGE) {
  const X0 = -7.1, X1 = -5.7, Y0 = -0.55, Y1 = 0.30, ZI = 0.08, ZO = 0.93, CUT = 0.3, T = 0.035, xm = (X0 + X1) / 2, zc = (ZI + ZO) / 2;
  const YEL = mat('Battery', lin(0.85, 0.62, 0.02)), RED = mat('Coupe', lin(0.6, 0.03, 0.03)), LEAD = mat('Plomb', lin(0.2, 0.21, 0.22)), SEP = mat('Separateur', lin(0.04, 0.04, 0.045));
  const GRIS = mat('Gris', lin(0.32, 0.33, 0.34)), CHR = mat('cHROME', lin(0.55, 0.57, 0.6)), WASH = mat('Rondelle', lin(0.8, 0.6, 0.03));
  const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const xc = X1 - CUT, CY = Y0 + 0.40;   // xc：剖開格與其餘殼體的分界；CY：外護蓋上緣（約殼高 45%）
  for (const side of ['R', 'L']) {
    // 先以右顆（剖前外角，+x、+z）建立；左顆 = 繞電瓶中心的直立軸轉 180°（剖開的角變成後外角，貼紙仍朝外）
    const caseG = mergeGeometries([box(X0, xc, Y0, Y1, ZI, ZO), box(xc, X1, Y0, Y0 + T, ZI, ZO - T), box(xc, X1, Y0 + T, Y1, ZI, ZI + T)]);   // 未剖部分＋剖開格的底與內壁
    const closeG = mergeGeometries([box(xc, X1, Y0 + T, Y1, ZO - T, ZO), box(X1 - T, X1, Y0 + T, Y1, ZI + T, ZO - T)]);                  // 剖開格的外壁與端壁（不剖切時補上）
    const lid = new RoundedBoxGeometry(X1 - X0 + 0.04, 0.1, ZO - ZI + 0.04, 2, 0.02).translate(xm, Y1 + 0.05, zc);
    const edge = mergeGeometries([box(xc - 0.012, xc + 0.012, Y0, Y1, ZO - T - 0.004, ZO + 0.004), box(xc, X1 + 0.004, Y0, Y0 + T + 0.004, ZO - T - 0.004, ZO + 0.004),
      box(X1 - T - 0.004, X1 + 0.004, Y0, Y1, ZI + T - 0.004, ZI + T + 0.004), box(X1 - T - 0.004, X1 + 0.004, Y1 - 0.01, Y1 + 0.004, ZI, ZO)]);
    const pl = [], sp = [], n = 8, dx = (CUT - 0.06) / n;
    for (let i = 0; i < n; i++) { const x = xc + 0.03 + (i + 0.5) * dx;
      pl.push(box(x - 0.01, x + 0.01, Y0 + T + 0.05, Y1 - 0.1, ZI + T + 0.03, ZO - 0.06));
      if (i < n - 1) sp.push(box(x + dx / 2 - 0.008, x + dx / 2 + 0.008, Y0 + T + 0.03, Y1 - 0.12, ZI + T + 0.02, ZO - 0.08)); }
    pl.push(box(xc + 0.03, X1 - 0.05, Y1 - 0.1, Y1 - 0.06, zc - 0.25, zc - 0.15));                                                         // 匯流排
    const posts = mergeGeometries([X0 + 0.18, X1 - 0.18].map(x => new THREE.CylinderGeometry(0.055, 0.065, 0.2, 16).translate(x, Y1 + 0.13, ZI + 0.17)));   // 極柱：內側（壓條在外側）
    const tray = box(X0 - 0.05, X1 + 0.05, Y0 - 0.06, Y0, ZI - 0.03, ZO + 0.06);
    const cover = box(X0 - 0.06, X1 + 0.06, Y0 - 0.06, CY, ZO + 0.06, ZO + 0.095);                                                       // 外護蓋（橘，下半）
    const bz = zc + 0.18, bar = box(X0 - 0.1, X1 + 0.1, Y1 + 0.1, Y1 + 0.16, bz - 0.07, bz + 0.07);                                       // 壓條（灰）
    const jb = [], ws = [];
    for (const x of [X0 - 0.05, X1 + 0.05]) {   // J 型螺栓：壓條兩端往下，下端勾住托盤邊
      jb.push(new THREE.CylinderGeometry(0.022, 0.022, Y1 + 0.2 - (Y0 - 0.04), 8).translate(x, (Y1 + 0.2 + Y0 - 0.04) / 2, bz));
      jb.push(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 8).rotateZ(Math.PI / 2).translate(x + Math.sign(xm - x) * 0.035, Y0 - 0.04, bz));
      ws.push(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 14).translate(x, Y1 + 0.168, bz), new THREE.CylinderGeometry(0.032, 0.032, 0.04, 6).translate(x, Y1 + 0.195, bz)); }
    const wn = []; for (const x of [X0 + 0.1, X1 - 0.1]) { const y = CY - 0.07, z = ZO + 0.095;   // 翼形螺帽：外護蓋上緣兩角
      wn.push(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14).rotateX(Math.PI / 2).translate(x, y, z + 0.006));
      wn.push(new THREE.CylinderGeometry(0.028, 0.032, 0.045, 10).rotateX(Math.PI / 2).translate(x, y, z + 0.034));
      wn.push(new THREE.BoxGeometry(0.15, 0.032, 0.012).rotateZ(0.35).translate(x, y + 0.01, z + 0.05)); }
    const label = new THREE.PlaneGeometry(xc - X0 - 0.2, Y1 - CY - 0.06).translate((X0 + xc) / 2, (Y1 + CY) / 2, ZO + 0.008);
    const defs = [[caseG, YEL], [tray, ORANGE], [cover, ORANGE], [lid, YEL], [edge, RED, 'cutOnly'], [mergeGeometries(pl), LEAD], [mergeGeometries(sp), SEP],
      [posts, GRIS], [bar, GRIS], [mergeGeometries(jb), CHR], [mergeGeometries(ws), WASH], [mergeGeometries(wn), CHR], [label, mat('FIAMM', 0xffffff, { map: fiammTexture() })], [closeG, YEL, 'cutCloser']];
    const ms = defs.map(([g, m, flag]) => { if (side === 'L') g.applyMatrix4(new THREE.Matrix4().makeTranslation(xm, 0, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-xm, 0, 0)));
      const o = new THREE.Mesh(g, m); if (flag) { o.userData[flag] = true; if (flag === 'cutCloser') o.visible = false; } return o; });
    group(root, 'battery_' + side, ms);   // 順序和 tractor-lab GLB_NAME.battery_L／battery_R 的名稱對應
  }
  // 12/03 幫手 S1：兩顆電瓶上方的橘色橫板（影片 walk1_t10–13、walk2_t36：電瓶前端上方一條橘色扁板，頂上看得到螺栓頭），兩端往下成支腳，
  // 立在兩側外護蓋外面（支腳與固定點為推測）。前端（x −6.05～−5.85）避開 J 型螺栓（x −5.65）
  const BK = { x0: -6.05, x1: -5.85, y0: 0.79, y1: 0.83, z: 1.0 };   // y0：高過並聯線（頂 0.75）
  const brkG = [box(BK.x0, BK.x1, BK.y0, BK.y1, -BK.z - 0.06, BK.z + 0.06)];
  for (const s of [-1, 1]) brkG.push(box(BK.x0, BK.x1, -0.1, BK.y0, s > 0 ? BK.z + 0.03 : -BK.z - 0.06, s > 0 ? BK.z + 0.06 : -BK.z - 0.03));
  const bolts = [-0.85, -0.45, 0.45, 0.85].map(z => new THREE.CylinderGeometry(0.04, 0.04, 0.04, 6).translate((BK.x0 + BK.x1) / 2, BK.y1 + 0.02, z));
  group(root, 'batbrk', [new THREE.Mesh(mergeGeometries(brkG), ORANGE), new THREE.Mesh(mergeGeometries(bolts), CHR)]);
  // 電瓶線（影片看不到接線：推測）：兩顆 12 V 並聯（正接正、負接負；左顆轉了 180°，極柱前後相反，所以兩條線在中間交叉）；
  // 右顆正極 → 沿電瓶前端外側往下 → 起動馬達電磁開關後端接柱（tractor-lab STM：開關中心約 x −5.28、y −1.33、z 1.40，後端 x −5.53）；
  // 右顆負極 → 從兩顆中間的縫往下 → 離合器殼頂（搭鐵）
  const V = (x, y, z) => new THREE.Vector3(x, y, z), PY = Y1 + 0.25;                   // PY：極柱頂（上蓋 0.1 ＋ 極柱）
  const cable = (pts, r = 0.03) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), 40, r, 8);
  const PF = X1 - 0.18, PR = X0 + 0.18, PZ = ZI + 0.17;                                 // 右顆正極在前（PF），負極在後（PR）
  const posG = [cable([[PF, PY, PZ], [PF - 0.1, PY + 0.06, PZ - 0.1], [xm, PY + 0.06, 0], [PR + 0.1, PY + 0.06, -PZ + 0.1], [PR, PY, -PZ]]),
    cable([[PF, PY, PZ], [PF + 0.04, PY + 0.1, PZ + 0.25], [-5.74, PY + 0.06, 0.95], [-5.57, 0.3, 1.1], [-5.52, -0.4, 1.16], [-5.5, -0.95, 1.3], [-5.64, -1.3, 1.42], [-5.56, -1.33, 1.4]])];
  const negG = [cable([[PR, PY, PZ], [PR + 0.1, PY + 0.14, PZ - 0.1], [xm, PY + 0.14, 0], [PF - 0.1, PY + 0.14, -PZ + 0.1], [PF, PY, -PZ]]),
    cable([[PR, PY, PZ], [PR - 0.08, PY + 0.05, 0.12], [X0 + 0.1, Y1, 0], [X0 + 0.1, Y0 - 0.2, 0], [X0 + 0.1, -1.05, 0]], 0.035)];
  const lugs = [[PF, PZ], [PR, PZ], [PF, -PZ], [PR, -PZ]].map(([x, z]) => new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12).translate(x, PY - 0.03, z));   // 極柱夾頭
  lugs.push(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10).translate(X0 + 0.1, -1.055, 0));   // 搭鐵端子
  group(root, 'batcable', [new THREE.Mesh(mergeGeometries(posG), mat('CablePos', lin(0.55, 0.04, 0.03))), new THREE.Mesh(mergeGeometries(negG), mat('CableNeg', lin(0.03, 0.03, 0.03))), new THREE.Mesh(mergeGeometries(lugs), GRIS)]);
}
// 12/03 幫手 R1：噴油泵剖面（影片 walk2_t01–03、t25；照片 d1d6615f）。原模型泵身下移 INJ_DROP 後，tractor-lab 以開窗剖切（WIN.fuel，INJ_WIN）
// 挖掉泵身外側（z > INJ_WIN.z）一塊，這裡補：黃色內壁（窗底與上下切面）、4 支柱塞套筒＋柱塞彈簧（依 1-2-3-4 由前往後）、紅色切口框。全部 cutOnly（駕駛模式泵身完整）
// （窗開在泵身後段 x −3.95～−2.98：前段外側掛著輸油泵（原模型），窗開在那裡會被它擋住）
// 12/03 幫手 S1：輸油泵（影片 walk2_t01–02、t25：柱塞式輸油泵掛在噴油泵泵身外側、剖窗下緣的前半，上面一支銀色手動打油筒＋圓頭蓋）。
// 原模型沒有這顆（泵身前端那個帶碗的圓殼是 engine_acc 的噴油泵驅動殼）：程序建立，尺寸與位置為影片目測（推測）。油管未接（示意）
export const LIFT = { x0: -3.42, x1: -3.12, y0: -1.45, y1: -1.2, z0: 1.42, z1: 1.8, px: -3.27, pz: 1.74 };
const FUEL_YM = (LIFT.y0 + LIFT.y1) / 2, FUEL_ZB = LIFT.z1 - 0.06;
export const FUEL_PIPES = {   // tractor-flow.js 燃油路線也用這些點
  in: [[-3.92, 0.66, 0.95], [-3.9, 0.55, 1.02], [-3.8, 0.3, 1.38], [-3.9, 0.1, 1.5], [-4.0, -0.15, 1.8], [-4.06, -0.7, 1.86], [-4.05, -1.35, 1.85], [-3.9, -1.62, 1.83], [-3.62, -1.64, 1.8], [-3.5, -1.5, FUEL_ZB], [LIFT.x0 - 0.03, FUEL_YM, FUEL_ZB]],
  out: [[LIFT.x1 + 0.03, FUEL_YM, FUEL_ZB], [-3.04, -1.52, FUEL_ZB], [-2.98, -1.64, 1.8], [-2.9, -1.5, 1.86], [-2.85, -1.1, 1.92], [-2.84, -0.6, 1.95], [-2.86, -0.1, 1.85], [-2.9, 0.2, 1.4], [-2.95, 0.3, 1.12], [-3.15, 0.58, 0.5],
    [-3.15, 0.58, -0.6], [-3.35, 0.35, -1.25], [-3.6, 0.12, -1.42], [-4.05, 0.0, -1.62], [-4.6, -0.5, -1.64], [-4.72, -0.88, -1.6]],
  ret: [[-3.2, -0.88, -1.6], [-3.25, -0.5, -1.66], [-3.32, 0.02, -1.6], [-3.5, 0.3, -1.38], [-3.75, 0.58, -0.6], [-3.75, 0.58, 0.4], [-3.95, 0.4, 1.1], [-4.15, 0.1, 1.5], [-4.3, -0.35, 1.55], [-4.45, -0.7, 1.46], [-4.42, -0.95, 1.42], [-4.3, -0.95, 1.42]],
};
function liftPump(root) {
  const L = LIFT, ALU = mat('Pompe', lin(0.55, 0.57, 0.6)), CHR = mat('cHROME', lin(0.62, 0.64, 0.67));
  const body = new THREE.Mesh(new RoundedBoxGeometry(L.x1 - L.x0, L.y1 - L.y0, L.z1 - L.z0, 2, 0.04).translate((L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2, (L.z0 + L.z1) / 2), ALU);
  const primer = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.055, 0.055, 0.24, 16).translate(L.px, L.y1 + 0.12, L.pz),
    new THREE.CylinderGeometry(0.075, 0.075, 0.06, 18).translate(L.px, L.y1 + 0.27, L.pz), new THREE.SphereGeometry(0.075, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(L.px, L.y1 + 0.3, L.pz)]), CHR);
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6).rotateX(Math.PI / 2).translate(L.x0 + 0.08, (L.y0 + L.y1) / 2, L.z1 + 0.02), CHR);   // 側面螺塞
  // 12/03 幫手 T2：低壓油管（影片 walk2_t01–02：輸油泵前後兩端各一個空心螺栓接頭，兩條銀色細管都先往下彎成 U 形再走開）。
  // U 形段依影片；之後的走法看不到，沿 tractor-flow.js 燃油路線（Q2b 檢查過不穿殼）走，推測：
  //   進油：油箱底出油口（x −3.92、z 0.95）→ 缸頭右側往下（避開噴油泵剖窗，從窗後方 x −4.05 下來）→ U 形 → 輸油泵後端接頭；
  //   出油：輸油泵前端接頭 → U 形 → 往前上 → 從缸頭與油箱之間橫到左側 → 雙聯柴油濾清器後杯；
  //   濾後：濾清器前杯 → 再從缸頭上方回右側 → 噴油泵後端進油接頭（x −4.3）
  // 12/22 幫手 tra（使用者：燃油管線很亂，整理一下）：上面 FUEL_PIPES 的走法停用，改成 tr-tra.js 的示意走線（低壓黃、高壓洋紅、回油綠，非實車走線）；
  // 原模型 4 支高壓油管與長油管丟掉（dropGlbFuelPipes），新的高壓油管、回油管、接頭與管夾接在本群組後面
  const ym = (L.y0 + L.y1) / 2, zb = L.z1 - 0.06;
  dropGlbFuelPipes(root);
  const FL = fuelLines();
  const banjo = new THREE.Mesh(mergeGeometries([L.x0 - 0.03, L.x1 + 0.03].map(x => new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8).rotateX(Math.PI / 2).translate(x, ym, zb))), CHR);   // 空心螺栓接頭
  group(root, 'liftpump', [body, primer, plug, ...FL.lp, banjo, ...FL.rest]);
}
export const INJ_DROP = 0.4, INJ_OUT = 0.1, INJ_WIN = { x0: -3.95, x1: -3.04, y0: -1.15, y1: -0.7, z: 1.25, zo: 1.66 };
function injCut(root) {
  const W = INJ_WIN, YELI = mat('Interieur', lin(0.85, 0.62, 0.02)), RED = mat('Coupe', lin(0.6, 0.03, 0.03)), STL = mat('cHROME', lin(0.55, 0.57, 0.6)), SPR = mat('Ressort', lin(0.42, 0.43, 0.45));
  const back = new THREE.PlaneGeometry(W.x1 - W.x0, W.y1 - W.y0).translate((W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, W.z);
  const caps = [W.y0, W.y1].map((y, k) => new THREE.PlaneGeometry(W.x1 - W.x0, W.zo - W.z).rotateX(k ? Math.PI / 2 : -Math.PI / 2).translate((W.x0 + W.x1) / 2, y, (W.z + W.zo) / 2));   // 上下切面（朝窗內）
  const ends = [W.x0, W.x1].map((x, k) => new THREE.PlaneGeometry(W.zo - W.z, W.y1 - W.y0).rotateY(k ? -Math.PI / 2 : Math.PI / 2).translate(x, (W.y0 + W.y1) / 2, (W.z + W.zo) / 2));
  const inner = new THREE.Mesh(mergeGeometries([back, ...caps, ...ends]), YELI);
  const PX = [-3.15, -3.38, -3.61, -3.84], zc = W.z + 0.17, bar = [], spr = [];
  for (const x of PX) {
    bar.push(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 14).translate(x, W.y1 - 0.1, zc));                 // 柱塞套筒（上段）
    bar.push(new THREE.CylinderGeometry(0.022, 0.022, W.y1 - W.y0 - 0.06, 8).translate(x, (W.y0 + W.y1) / 2, zc));   // 柱塞
    bar.push(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14).translate(x, W.y0 + 0.08, zc));              // 彈簧下座
    const pts = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2 * 6; pts.push(new THREE.Vector3(x + 0.062 * Math.cos(a), W.y0 + 0.095 + i / 96 * 0.15, zc + 0.062 * Math.sin(a))); }
    spr.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.011, 5));
  }
  const rimG = [];
  for (const y of [W.y0, W.y1]) rimG.push(new THREE.BoxGeometry(W.x1 - W.x0 + 0.03, 0.03, 0.03).translate((W.x0 + W.x1) / 2, y, W.zo - 0.02));
  for (const x of [W.x0, W.x1]) rimG.push(new THREE.BoxGeometry(0.03, W.y1 - W.y0, 0.03).translate(x, (W.y0 + W.y1) / 2, W.zo - 0.02));
  const ms = [inner, new THREE.Mesh(mergeGeometries(bar), STL), new THREE.Mesh(mergeGeometries(spr), SPR), new THREE.Mesh(mergeGeometries(rimG), RED)];
  ms.forEach(m => { m.userData.cutOnly = true; m.visible = false; });
  group(root, 'injcut', ms);   // 名稱見 tractor-lab GLB_NAME.injcut
}
// 12/03 幫手 R1：液壓齒輪泵（影片 walk2_t00、t25–27、t53）：大的銀色帶肋鑄鋁殼，在噴油泵正前方、正時齒輪室右側面（齒輪帶動），
// 出油管從泵底部接出往下、再沿油底殼右側低處往後（tractor-lab hose／ret 的前端接 HYDP 的兩個底部接口）。
// 原模型引擎右前下方的灰色小圓筒＋4 螺栓端蓋（x −2.14～−1.61、y −2.28～−1.70，H 曾當成液壓泵）丟掉。尺寸為影片目測（估計值）
export const HYDP = { x0: -2.34, x1: -1.8, y0: -1.32, y1: -0.92, z0: 1.71, z1: 2.06, out: [-1.93, 1.9], inl: [-2.21, 1.93] };   // out／inl：底部出油口、吸油口的 (x, z)
function hydPump(root) {
  const inOld = c => c.x > -2.2 && c.x < -1.6 && c.y < -1.65 && c.y > -2.35 && c.z > 0.8 && c.z < 1.55;
  dropTris(root, 'engine_acc', 'Alum', inOld); dropTris(root, 'engine_acc', 'Noir', inOld);
  const H = HYDP, cx = (H.x0 + H.x1) / 2, cy = (H.y0 + H.y1) / 2, cz = (H.z0 + H.z1) / 2;
  const ALU = mat('HydPump', lin(0.62, 0.64, 0.66)), DK = mat('Gris', lin(0.32, 0.33, 0.34));
  const body = new THREE.Mesh(new RoundedBoxGeometry(H.x1 - H.x0, H.y1 - H.y0, H.z1 - H.z0 - 0.04, 3, 0.07).translate(cx, cy, cz + 0.02), ALU);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(H.x1 - H.x0 + 0.1, H.y1 - H.y0 + 0.12, 0.04).translate(cx, cy, H.z0 + 0.02), ALU);   // 安裝凸緣（貼正時齒輪室側面）
  const ribs = new THREE.Mesh(mergeGeometries([-0.12, 0, 0.12].map(dx => new THREE.BoxGeometry(0.035, H.y1 - H.y0 - 0.06, 0.05).translate(cx + dx, cy, H.z1 + 0.015))), ALU);   // 外側三條肋
  const bolts = new THREE.Mesh(mergeGeometries([[H.x0 - 0.02, H.y0 - 0.03], [H.x0 - 0.02, H.y1 + 0.03], [H.x1 + 0.02, H.y0 - 0.03], [H.x1 + 0.02, H.y1 + 0.03]].map(([x, y]) => new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6).rotateX(Math.PI / 2).translate(x, y, H.z0 + 0.06))), DK);
  const ports = new THREE.Mesh(mergeGeometries([H.out, H.inl].map(([x, z]) => new THREE.CylinderGeometry(0.06, 0.06, 0.06, 6).translate(x, H.y0 - 0.02, z))), ALU);   // 底部兩個接口
  group(root, 'hydpump', [body, fl, ribs, bolts, ports]);
}
// ---- 12/03 幫手 R2：引擎蓋改成教具的樣子（教具影片 walk1_t00–14、walk2_t30–39、t53–63） ----
// （12/03 Q1b 使用者更正：教具有長引擎蓋。長蓋 hood 與車身頂面拆出的 cowl 在 tractor-lab／tractor-hero 掛在同一個鉸鏈上，一起掀起約 60°）
// 蓋子內面後端是儀表與鑰匙開關；水箱外圍的鼻罩是固定的，兩側各開兩個窗（上窄、下大，看得到剖開的水箱芯）。
// 原模型的引擎蓋（hood 群組）包含鼻罩，而且存的是「繞 HOOD_P0 掀開 57°」的姿勢。這裡：
//   1. 把整個 hood 群組的幾何烘成「關閉」姿勢（之後 tractor-lab、tractor-hero 不用再轉回）；
//   2. 重心 x > NOSE_X（水箱背面）的三角形拆成固定的鼻罩群組 nosecowl（車身座標），其餘留在 hood（長引擎蓋：教具沒有，只在駕駛模式蓋上）；
//   3. 鼻罩兩側壁挖兩個窗（R1 量的範圍，閉合座標），鼻罩頂面在前緣拱形以後的部分丟掉（教具從上面看得到水箱上水室與水箱蓋）；
//   4. 長引擎蓋右側裙板在油浴式空濾處開缺口（駕駛模式蓋上時，空濾筒身與進氣斗從缺口伸出；實車引擎蓋側板在此開口）
export const HOOD_P0 = new THREE.Vector3(-5.7, 1.65, 0), HOOD_OPEN = 57 * Math.PI / 180, NOSE_X = -1.62;
// 鼻罩側窗（閉合座標）：只在右側。12/03 幫手 S1 再看影片：左側鼻罩側板是整片（walk2_t57 從後上方、t70–71 從左前下方都看到完整的橘色側板），
// 左側水箱上水室也是完整的黑色（walk2_t58–59）；先前「兩側都有窗」是把右側的不同角度（walk2_t53–54 都是右側）看成左側。所以左側不開窗、水箱左半不剖
// 12/03 幫手 T2 依 walk1_t00（近側視）、walk2_t54 重量窗的比例（以鼻罩總高 3.78 換算）：後腳約佔側板長 17 %、窗 50 %、前拱 33 %；
// 橫樑在鼻罩高度 40～47 %（y ≈ 0.16～−0.12），下窗到 79 %（y ≈ −1.28，下面還有一段側板與托架）；橫樑以上是大開口（直到上水室）。
// 原本：上窗窄（0.80～1.18）、下窗大（−1.62～0.60）、x −1.38～0.45
// 橫樑以上（walk1_t00、t03、walk2_t54）：後腳不往上延伸、沒有上緣橫條，前拱以後整片開口（看得到上水室與水箱上段）；前拱在上方較寬，所以上開口前緣在 x −0.2。
// 上開口 open：窗框只做下緣與前緣（L 形），蓋板（駕駛模式）高到側壁頂 y 1.42
const NOSE_WIN = [{ x0: -1.66, x1: -0.2, y0: 0.16, y1: 1.62, open: true }, { x0: -1.25, x1: 0.15, y0: -1.28, y1: -0.12 }], NOSE_WIN_R = 0.08;   // NOSE_WIN_R：窗角圓角半徑
const HOOD_NOTCH = { x0: -2.68, x1: -1.45, y1: 1.68, z0: 1.1 };   // x0：含 R1 空濾托架（x −2.63～−2.47）   // 長引擎蓋右側裙板缺口（R1 的油浴式空濾：中心 x −2.04、z 1.55、r 0.38，筒身到 y 1.40、頂蓋 1.64，進氣斗朝外前 30°；整個空濾在蓋側板外，缺口形狀推測）
function exhibitHood(root) {
  const hood = root.getObjectByName('hood'); if (!hood) return;
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), T = (x, y) => new THREE.Matrix4().makeTranslation(x, y, 0);
  const SHUT = T(HOOD_P0.x, HOOD_P0.y).multiply(new THREE.Matrix4().makeRotationZ(-HOOD_OPEN)).multiply(T(-HOOD_P0.x, -HOOD_P0.y));   // 掀開 → 關閉
  const meshes = []; hood.traverse(o => { if (o.isMesh) meshes.push(o); });
  const noseMs = [];
  for (const o of meshes) {
    const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, names = Object.keys(g0.attributes);
    const A = Object.fromEntries(names.map(n => { const a = g0.attributes[n], arr = new Float32Array(a.count * a.itemSize);   // 量化（normalized int16）屬性先還原成浮點
      for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j); return [n, { arr, k: a.itemSize }]; }));
    const M = SHUT.clone().multiply(inv.clone().multiply(o.matrixWorld)), Mi = inv.clone().multiply(o.matrixWorld).invert(), NM = new THREE.Matrix3().getNormalMatrix(M);
    const P = A.position.arr, N = A.normal && A.normal.arr, n = P.length / 3, v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromArray(P, i * 3).applyMatrix4(M).toArray(P, i * 3); if (N) v.fromArray(N, i * 3).applyMatrix3(NM).normalize().toArray(N, i * 3); }   // 現在是 root 座標、關閉姿勢
    const out = [{}, {}]; for (const o2 of out) for (const nm of names) o2[nm] = [];
    const emit = (w, ws) => { for (const nm of names) { const { arr, k } = A[nm]; for (const wt of ws) for (let j = 0; j < k; j++) w[nm].push(wt[0] * arr[wt[3] * k + j] + wt[1] * arr[(wt[3] + 1) * k + j] + wt[2] * arr[(wt[3] + 2) * k + j]); } };
    const p = [0, 1, 2].map(() => new THREE.Vector3()), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) p[k].fromArray(P, (t + k) * 3);
      c.copy(p[0]).add(p[1]).add(p[2]).multiplyScalar(1 / 3);
      const nz = e1.subVectors(p[1], p[0]).cross(e2.subVectors(p[2], p[0])).normalize();
      const id = [[1, 0, 0, t], [0, 1, 0, t], [0, 0, 1, t]];
      // 跨過 NOSE_X 的長三角形（原模型頂面有從引擎蓋後段一路伸到鼻端的長條）沿 x = NOSE_X 切開，前段歸鼻罩、後段歸長引擎蓋（不然切線呈鋸齒、會有長條殘片）
      const tri = p.map((q, k) => ({ w: id[k], x: q.x, y: q.y })), fan = (o2, pgs) => { for (const pg of pgs) for (let k = 1; k + 1 < pg.length; k++) emit(o2, [pg[0].w, pg[k].w, pg[k + 1].w].map(w => [w[0], w[1], w[2], t])); };
      // 鼻罩側板後緣往內折的邊（x −2.1～−1.62、低於長引擎蓋裙板下緣 y 0.18）也算鼻罩：y < −0.05 的部分歸 nosecowl（上面是 R1 的空濾筒底 y 0），其餘照 x 切
      const lowRear = c.x > -2.15 && c.y < -0.1, base = lowRear ? clipHP(tri, 0, 1, 0.05) : tri, lowP = lowRear ? clipHP(tri, 0, -1, -0.05) : [];
      const front = base.length >= 3 ? clipHP(base, 1, 0, -NOSE_X) : [], rear = base.length >= 3 ? clipHP(base, -1, 0, NOSE_X) : [];
      if (front.length >= 3 || lowP.length >= 3) {
        let polys = [front, lowP].filter(pg => pg.length >= 3);
        if (c.y > 1.25 && Math.abs(nz.y) > 0.5) polys = polys.map(pg => clipHP(pg, 1, 0, -0.45)).filter(pg => pg.length >= 3);   // 鼻罩頂面：只留前緣拱形（x > 0.45），後面丟掉
        else if (c.y > 1.6 && c.x < 0.3 && Math.abs(c.z) < 0.6) polys = [];   // 12/03 T2：頂面丟掉後，後緣 x −1.62～−1.23、y ≈ 1.7 還留一條浮空細條（法線不夠朝上，沒被上一行抓到）
        else if (c.z > 1.2 && (Math.abs(nz.z) > 0.6 || (Math.abs(nz.y) > 0.5 && c.y < 1.3))) for (const R of NOSE_WIN)   // 12/03 T2：也扣掉側壁上的水平凸緣（舊窗框上下緣、頂邊下緣），不然在新窗裡浮空
          polys = polys.flatMap(pg => rectMinus(pg, R));   // 右側壁：扣掉兩個窗（12/03 幫手 S1：左側壁整片，見 NOSE_WIN 註解）
        fan(out[1], polys);
      }
      if (rear.length >= 3) {
        if (c.z > HOOD_NOTCH.z0 && c.y < HOOD_NOTCH.y1) {   // 右側裙板缺口：沿 x 兩端切齊（長三角形跨過缺口時只丟中間一段）
          const a = clipHP(rear, -1, 0, HOOD_NOTCH.x0), b = clipHP(rear, 1, 0, -HOOD_NOTCH.x1);
          fan(out[0], [a, b].filter(pg => pg.length >= 3)); continue;
        }
        fan(out[0], [rear]);
      }
    }
    const mk = o2 => { if (!o2.position.length) return null; const b = new THREE.BufferGeometry(); for (const nm of names) b.setAttribute(nm, new THREE.Float32BufferAttribute(o2[nm], A[nm].k)); return b; };
    const bon = mk(out[0]), nose = mk(out[1]);
    if (bon) { bon.applyMatrix4(Mi); if (!N) bon.computeVertexNormals(); o.geometry = bon; } else o.visible = false;   // 長引擎蓋：回到網格本地座標（關閉姿勢）
    if (nose) { if (!N) nose.computeVertexNormals(); noseMs.push(new THREE.Mesh(nose, o.material)); }
  }
  // 窗框：每個窗四邊一圈橘色凸緣（側壁內外面之間的厚度，照片看到的窗緣折邊）；側壁內面 |z| 約 1.41～1.49、外面約 1.69（量自模型，推測厚度）
  // 12/03 幫手 S1：窗框改成擠出的一圈（外緣方角、內緣圓角 NOSE_WIN_R）：側壁的開口是方角，窗角由窗框內緣的圓角補起來（影片 walk1_t03–04 窗角略圓）
  const fl = [];
  for (const R of NOSE_WIN) {
    const zc = 1.62, d = 0.18, t = 0.035;   // 只做外側一半（z 1.53～1.71），內側有原模型水箱護框（z 到 1.52）
    if (R.open) {   // 12/03 T2：上開口只有下緣、前緣（L 形，內角圓角）；高到側壁頂 1.42
      const r = NOSE_WIN_R, sh = new THREE.Shape(); sh.moveTo(R.x0 + 0.04, R.y0 - t); sh.lineTo(R.x1 + t, R.y0 - t); sh.lineTo(R.x1 + t, 1.42); sh.lineTo(R.x1, 1.42); sh.lineTo(R.x1, R.y0 + r);
      sh.quadraticCurveTo(R.x1, R.y0, R.x1 - r, R.y0); sh.lineTo(R.x0 + 0.04, R.y0); sh.closePath();
      fl.push(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, zc - d / 2)); continue;
    }
    const sh = new THREE.Shape([[R.x0 - t, R.y0 - t], [R.x1 + t, R.y0 - t], [R.x1 + t, R.y1 + t], [R.x0 - t, R.y1 + t]].map(p => new THREE.Vector2(...p)));
    const hole = new THREE.Path(); roundRect(hole, R.x0, R.y0, R.x1, R.y1, NOSE_WIN_R); sh.holes.push(hole);
    fl.push(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, zc - d / 2));
  }
  // 12/03 T2：大燈恢復原模型後，右燈支臂內端（x −0.98～−0.57、y −0.62～−0.11、|z| 1.48）落在新的下窗範圍裡（窗 y −1.28～−0.12）→ 在支臂內端加一條直立扁鐵（寬 0.14）
  // 從橫樑往下接住支臂（推測；教具的燈不在這裡，見 video_fidelity.md §7）
  fl.push(new THREE.BoxGeometry(0.14, 0.62, 0.1).translate(-0.78, -0.41, 1.6).toNonIndexed());   // ExtrudeGeometry 不帶 index，合併時要一致
  if (noseMs.length) noseMs.push(new THREE.Mesh(mergeGeometries(fl), noseMs[0].material));
  // 窗的蓋板（userData.cutCloser，同 v1.05 排氣半管的做法）：駕駛模式或關掉剖切時顯示，鼻罩側面變回整片（實車沒有開窗）；剖切時隱藏
  if (noseMs.length) { const cl = new THREE.Mesh(mergeGeometries(NOSE_WIN.map(R => { const x0 = Math.max(R.x0, NOSE_X), y1 = Math.min(R.y1, 1.42); return new THREE.BoxGeometry(R.x1 - x0, y1 - R.y0, 0.14).translate((x0 + R.x1) / 2, (R.y0 + y1) / 2, 1.61); })), noseMs[0].material);
    cl.userData.cutCloser = true; cl.visible = false; noseMs.push(cl); }
  group(root, 'nosecowl', noseMs);   // 群組直接掛在 root 下（單位矩陣）：幾何就是 root 座標
}
// 多邊形（頂點 {w: 原三角形重心權重, x, y}）扣掉矩形 R（xy 平面）：回傳矩形外的凸多邊形（分成左、右、下、上四塊各自裁切）
function rectMinus(pg, R) {
  const regions = [[[-1, 0, R.x0]], [[1, 0, -R.x1]], [[1, 0, -R.x0], [-1, 0, R.x1], [0, -1, R.y0]], [[1, 0, -R.x0], [-1, 0, R.x1], [0, 1, -R.y1]]];
  const out = [];
  for (const hs of regions) {
    let poly = pg;
    for (const [a, b, c] of hs) { poly = clipHP(poly, a, b, c); if (poly.length < 3) break; }
    if (poly.length >= 3) out.push(poly);
  }
  return out;
}
// 凸多邊形留下 a·x + b·y + c ≥ 0 的部分（Sutherland–Hodgman；頂點權重跟著線性內插）
function clipHP(poly, a, b, c) {
  const f = q => a * q.x + b * q.y + c, np = [];
  const lerp = (P, Q, u) => ({ w: P.w.map((x, i) => x + (Q.w[i] - x) * u), x: P.x + (Q.x - P.x) * u, y: P.y + (Q.y - P.y) * u });
  for (let i = 0; i < poly.length; i++) { const P = poly[i], Q = poly[(i + 1) % poly.length], fp = f(P), fq = f(Q);
    if (fp >= 0) np.push(P); if ((fp >= 0) !== (fq >= 0)) np.push(lerp(P, Q, fp / (fp - fq))); }
  return np;
}
// 把 geos（root 座標）併進名為 meshName 的網格（轉成該網格本地座標、非索引、浮點位置與法線；其他屬性補 0）（12/02 幫手 N1）
function appendTris(root, meshName, geos) {
  const o = root.getObjectByName(meshName); if (!o) return;
  root.updateMatrixWorld(true);
  const toLocal = o.matrixWorld.clone().invert().multiply(root.matrixWorld);
  const add = mergeGeometries(geos.map(g => (g.index ? g.toNonIndexed() : g)).map(g => { const h = new THREE.BufferGeometry(); h.setAttribute('position', g.attributes.position); h.setAttribute('normal', g.attributes.normal); return h; })).applyMatrix4(toLocal);
  const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n0 = g0.attributes.position.count, n1 = add.attributes.position.count, out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g0.attributes)) {
    const arr = new Float32Array((n0 + n1) * a.itemSize);
    for (let i = 0; i < n0; i++) for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j);   // getComponent 會還原量化（normalized int16）
    if (add.attributes[n]) arr.set(add.attributes[n].array, n0 * a.itemSize);
    out.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize));
  }
  if (!g0.attributes.normal) out.computeVertexNormals();
  out.computeBoundingBox(); out.computeBoundingSphere(); o.geometry = out;
}
// 丟掉群組 name 底下、材質 matName 的網格中，重心（root 座標）符合 pred 的三角形
function dropTris(root, name, matName, pred) {
  const grp = root.getObjectByName(name); if (!grp) return;
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), c = new THREE.Vector3(), v = new THREE.Vector3();
  grp.traverse(o => {
    if (!o.isMesh || (matName && o.material.name !== matName)) return;   // matName = null：不限材質
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, M4 = inv.clone().multiply(o.matrixWorld), pa = g.attributes.position, keep = [];
    const tv = [0, 1, 2].map(() => new THREE.Vector3());   // 三個頂點（root 座標），給需要看頂點的 pred（第二個參數）
    for (let t = 0; t < pa.count; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) { c.add(v.fromBufferAttribute(pa, t + k)); tv[k].copy(v).applyMatrix4(M4); } if (!pred(c.multiplyScalar(1 / 3).applyMatrix4(M4), tv)) keep.push(t); }
    if (keep.length * 3 === pa.count) return;
    const out = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(g.attributes)) { const arr = new a.array.constructor(keep.length * 3 * a.itemSize);
      keep.forEach((t, i) => arr.set(a.array.subarray(t * a.itemSize, (t + 3) * a.itemSize), i * 3 * a.itemSize)); out.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize, a.normalized)); }
    o.geometry = out;
  });
}
// z 鏡像（右 ↔ 左），同時反轉三角形繞向讓法線維持朝外（12/02 幫手 N1）
function mirrorZ(g) {
  g.applyMatrix4(new THREE.Matrix4().makeScale(1, 1, -1));
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; }
  else for (const at of Object.values(g.attributes)) { const n = at.itemSize, arr = at.array; for (let t = 0; t < at.count; t += 3) for (let j = 0; j < n; j++) { const a = (t + 1) * n + j, b = (t + 2) * n + j, s = arr[a]; arr[a] = arr[b]; arr[b] = s; } at.needsUpdate = true; }
  return g;
}
// 移動頂點：fn(v) 收到 root 座標的頂點、回傳 true 表示有改（12/02 幫手 K）
function nudgeVerts(root, name, fn) {
  const grp = root.getObjectByName(name); if (!grp) return;
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3();
  grp.traverse(o => {
    if (!o.isMesh) return;
    const M4 = inv.clone().multiply(o.matrixWorld), Mi = M4.clone().invert(), pa = o.geometry.attributes.position; let hit = false;
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(M4); if (fn(v)) { v.applyMatrix4(Mi); pa.setXYZ(i, v.x, v.y, v.z); hit = true; } }
    if (hit) { pa.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); }
  });
}
// ---- 12/03 幫手 T2：水箱往前移、加厚（影片 walk1_t00、t03、walk2_t54）----
// 影片：右鼻罩下窗裡大半是水箱芯（從後方 walk1_t00 看芯在窗的後 10～60 %，從前方 walk2_t54 看在前 45～100 %，視差平均後約在窗的 20～70 %），
// 上水室（walk1_t03）就在鼻罩前拱後面；原模型水箱 x −1.45～−1.02（厚 0.43）貼在窗後緣，前面 1.4 是空的黑色護罩。
// 改成 x RAD.x0～RAD.x1（厚 0.70 ≈ 13 cm，含上下水室；依窗長比例估計），後面的風扇、水泵不動（多出約 0.3 間隙）。
// 原水箱頂點 x 依 radX 線性對應；水箱蓋跟著上水室平移；護罩（mesh_7_3）後框往前移到水箱前面
export const RAD = { x0: -1.10, x1: -0.40 };
export const radX = x => RAD.x0 + (x + 1.45) * (RAD.x1 - RAD.x0) / 0.43;
function moveRadiator(root) {
  nudgeVerts(root, 'mesh_7', v => { if (v.x < -1.62) return false; v.x = radX(v.x); return true; });        // x < −1.62：水泵皮帶輪（不動）
  nudgeVerts(root, 'mesh_7_2', v => { v.x = radX(v.x); return true; });
  const capDx = radX(-1.2) + 1.2;
  nudgeVerts(root, 'mesh_7_1', v => { if (v.y < 0.95) return false; v.x += capDx; return true; });          // 水箱蓋（y ≈ 1.0）
  const shDx = RAD.x1 + 0.07 + 0.76;
  nudgeVerts(root, 'mesh_7_3', v => { if (v.x > -0.25) return false; v.x += shDx; return true; });         // 護罩後框
}
// 儀表板（教具照片 463cf148）：右上方手油門桿（黑色球頭，曳引機頁會跟著手油門轉）
// 儀表板後面是往後上方傾斜的面：x = -8.17 − 0.4167 (y + 0.2)（由原模型量得）
export const THR = { x: -8.05, y: 1.36, z: 0.82 };                     // 手油門桿支點（估計值）
function dash(root) {
  const NOIR = mat('Noir', lin(0.02, 0.02, 0.02)), CHR = mat('cHROME', lin(0.55, 0.57, 0.6));
  // （原本這裡有灰色起動開關盒＋黑色電線（群組 dash）：使用者 12/02 說不是原廠配備，已刪除）
  // 手油門桿：從儀表板頂面右側往後上方伸出，末端黑色球頭
  const E = new THREE.Vector3(THR.x - 0.55, THR.y + 0.3, THR.z + 0.08), d = E.clone().sub(new THREE.Vector3(THR.x, THR.y, THR.z));
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, d.length(), 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(THR.x + d.x / 2, THR.y + d.y / 2, THR.z + d.z / 2), CHR);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12).scale(1.15, 0.9, 0.9).translate(E.x, E.y, E.z), NOIR);
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.06, 16).translate(THR.x, THR.y, THR.z), CHR);
  group(root, 'throttle', [rod, knob, boss]);
}
// 引擎左側（教具照片 d6454ae6）：剖開的進氣歧管、往下排的排氣歧管、雙聯柴油濾清器、發電機端蓋。曳引機頁與首頁封面共用
// make(geo, look, sys)：look = { color, inner }；inner（線性 RGB）表示半圓殼，內壁要另外上色
const CYL_X = [-2.86, -3.59, -4.32, -5.05];                             // 和 tractor-lab 相同：第 1 缸在前
export function buildLeftSide(make) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), cylX = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
  const SIL = { color: '#c3c7cb' }, RED = { color: '#c22a2a' }, BLACK = { color: '#1e2023' };
  // 半圓殼：axis 'x' 或 'y'，開口朝 -z（左側，看得到內壁）
  // 剖開的半管：另補一個「蓋上的另一半」（userData.cutCloser），剖切關閉或駕駛模式時顯示；紅色切口條（userData.cutOnly）只在剖切時顯示
  const closers = [];
  const halfShell = (r, len, axis, c, look, sys) => {
    const g = new THREE.CylinderGeometry(r, r, len, 24, 1, true, -Math.PI / 2, Math.PI);
    const g2 = new THREE.CylinderGeometry(r, r, len, 24, 1, true, Math.PI / 2, Math.PI);
    const cl = make((axis === 'x' ? g2.rotateZ(Math.PI / 2) : g2).translate(c.x, c.y, c.z), { color: look.color }, sys);
    cl.userData.cutCloser = true; cl.visible = false; closers.push(cl);
    return make((axis === 'x' ? g.rotateZ(Math.PI / 2) : g).translate(c.x, c.y, c.z), look, sys);
  };
  const rims = (r, len, axis, c, sys) => [-1, 1].map(s => { const m = make(axis === 'x' ? new THREE.BoxGeometry(len, 0.05, 0.05).translate(c.x, c.y + s * r, c.z) : new THREE.BoxGeometry(0.05, len, 0.05).translate(c.x + s * r, c.y, c.z), RED, sys); m.userData.cutOnly = true; return m; });
  const tubeM = (pts, r, look, sys) => make(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), 32, r, 14), look, sys);
  const out = [];
  // 進氣歧管：缸頭左側一支長管，縱向剖開，內壁淺藍、切口紅
  // 前端 x0 原本 -2.3：前端凸緣和接進來的進氣軟管壓在發電機（x -2.39～-1.83、頂 y -0.28）上；縮到 -2.45，凸緣在發電機後面（干涉檢查 11/26）
  const IN = { x0: -2.45, x1: -5.35, y: -0.12, z: -1.0, r: 0.19 }, inC = V3((IN.x0 + IN.x1) / 2, IN.y, IN.z), inL = IN.x0 - IN.x1;
  out.push(halfShell(IN.r, inL, 'x', inC, { color: SIL.color, inner: [0.47, 0.72, 0.86] }, 'fuel'));
  out.push(...rims(IN.r, inL, 'x', inC, 'fuel'));
  out.push(make(new THREE.CircleGeometry(IN.r, 20, Math.PI / 2, Math.PI).rotateY(Math.PI / 2).translate(IN.x1, IN.y, IN.z), SIL, 'fuel'));   // 後端封口
  // 12/03 Q1b：半圓封口的另一半（不剖切時補上，從後方看不進管內）
  // dir：封口法線朝 +x（前端）或 −x（後端）；只蓋 z < 中心那一半
  const halfCap = (r, x, y, z, look, sys, dir = -1) => { const m = make((dir > 0 ? new THREE.CircleGeometry(r, 24, -Math.PI / 2, Math.PI).rotateY(Math.PI / 2) : new THREE.CircleGeometry(r, 24, Math.PI / 2, Math.PI).rotateY(-Math.PI / 2)).translate(x, y, z), look, sys); m.userData.cutCloser = true; m.visible = false; closers.push(m); return m; };
  halfCap(IN.r, IN.x1, IN.y, IN.z, SIL, 'fuel');
  out.push(make(cylX(IN.r + 0.04, 0.1).translate(IN.x0 - 0.02, IN.y, IN.z), SIL, 'fuel'));                                                  // 前端接管凸緣
  // 排氣歧管：進氣歧管下方，四支短管接缸頭排氣口；後端轉成往下的排氣管（直段剖開，內壁褐色、切口紅）→ 車底往後 → 消音器（剖開）→ 尾管出口
  // 12/03 幫手 S1（影片 walk2_t61、t67、t73）：歧管後端一到就直接往下彎（原本後端停在 x −5.2、再斜著往後外走 0.35 才往下）：歧管加長到 x −5.4，彎頭變短
  const EX = { x0: -2.95, x1: -5.4, y: -0.86, z: -1.22, r: 0.16 };
  out.push(make(cylX(EX.r, EX.x0 - EX.x1).translate((EX.x0 + EX.x1) / 2, EX.y, EX.z), SIL, 'engine'));
  out.push(make(new THREE.SphereGeometry(EX.r, 16, 10).translate(EX.x0, EX.y, EX.z), SIL, 'engine'));
  for (const x of CYL_X) out.push(tubeM([[x, EX.y, EX.z], [x, EX.y + 0.18, EX.z + 0.12], [x, -0.5, -0.8]], 0.11, SIL, 'engine'));
  const DP = { x: -5.55, z: -1.72, y0: -1.45, y1: -3.05, r: 0.15 };
  out.push(tubeM([[EX.x1 + 0.03, EX.y, EX.z], [-5.5, -0.93, -1.33], [DP.x, -1.1, -1.6], [DP.x, -1.28, DP.z], [DP.x, DP.y0 + 0.02, DP.z]], DP.r, SIL, 'engine'));
  const dpC = V3(DP.x, (DP.y0 + DP.y1) / 2, DP.z);
  out.push(halfShell(DP.r, DP.y0 - DP.y1, 'y', dpC, { color: SIL.color, inner: [0.36, 0.25, 0.18] }, 'engine'));
  out.push(...rims(DP.r, DP.y0 - DP.y1, 'y', dpC, 'engine'));
  // 直管下端轉成水平、沿車底往後（照片 d6454ae6 右下角：排氣管在油底殼下方轉彎往後，伸進變速箱底下）
  // 照片拍不到後段：消音器與出口的位置、尺寸都是推測（估計值），放在變速箱左下方、左後輪前面，出口朝左下
  const MF = { x0: -6.35, x1: -8.15, y: -3.8, z: -1.74, r: 0.34 };                                  // 消音器（約 Ø 10 cm × 28 cm，估計值）
  out.push(tubeM([[DP.x, DP.y1 - 0.02, DP.z], [DP.x, -3.45, DP.z], [-5.85, -3.76, DP.z - 0.01], [MF.x0 + 0.02, MF.y, MF.z]], DP.r, SIL, 'engine'));
  // 消音器：和直管一樣縱向剖開（開口朝左），內壁褐色、切口紅；裡面看得到多孔內管與隔板
  const mfC = V3((MF.x0 + MF.x1) / 2, MF.y, MF.z), mfL = MF.x0 - MF.x1;
  out.push(halfShell(MF.r, mfL, 'x', mfC, { color: SIL.color, inner: [0.36, 0.25, 0.18] }, 'engine'));
  out.push(...rims(MF.r, mfL, 'x', mfC, 'engine'));
  for (const x of [MF.x0, MF.x1]) {                                                                  // 前後端蓋（半圓，跟著剖開）＋錐形接頭
    out.push(make(new THREE.CircleGeometry(MF.r, 24, Math.PI / 2, Math.PI).rotateY(Math.PI / 2).translate(x, MF.y, MF.z), SIL, 'engine'));
    const rimE = make(new THREE.BoxGeometry(0.05, 2 * MF.r + 0.05, 0.05).translate(x, MF.y, MF.z), RED, 'engine'); rimE.userData.cutOnly = true; out.push(rimE);   // 12/03 Q1b：端蓋切口也只在剖切時顯示
    halfCap(MF.r, x, MF.y, MF.z, SIL, 'engine', x === MF.x0 ? 1 : -1);
  }
  out.push(make(cylX(0.075, mfL - 0.1, 14).translate(mfC.x, MF.y, MF.z), { color: '#6f7377' }, 'engine'));           // 多孔內管（簡化成實心管）
  for (const k of [-0.28, 0.05, 0.3]) out.push(make(new THREE.CircleGeometry(MF.r - 0.03, 20, Math.PI / 2, Math.PI).rotateY(Math.PI / 2).translate(mfC.x + k * mfL, MF.y, MF.z), { color: '#8d9196' }, 'engine'));   // 隔板
  for (const x of [MF.x0 - 0.3, MF.x1 + 0.3]) out.push(make(new THREE.TorusGeometry(MF.r + 0.02, 0.03, 6, 24).rotateY(Math.PI / 2).translate(x, MF.y, MF.z), BLACK, 'engine'));   // 吊環
  for (const x of [MF.x0 - 0.3, MF.x1 + 0.3]) out.push(tubeM([[x, MF.y + MF.r, MF.z], [x, MF.y + MF.r + 0.12, MF.z + 0.25], [x, -3.42, -1.08]], 0.03, BLACK, 'engine'));   // 吊架往上、往內接變速箱底（估計值）
  // 尾管：從消音器後端往後、往下、往左彎出，出口斜切朝左下（左後輪前緣約在 x -8.8，尾管停在它前面）
  const TP = [[MF.x1 + 0.02, MF.y, MF.z], [MF.x1 - 0.25, MF.y - 0.03, MF.z - 0.03], [-8.5, -4.05, -1.86], [-8.58, -4.38, -2.02]];
  out.push(tubeM(TP, 0.1, SIL, 'engine'));
  const tEnd = V3(...TP[3]), tDir = tEnd.clone().sub(V3(...TP[2])).normalize();
  out.push(make(new THREE.TorusGeometry(0.1, 0.022, 8, 20).rotateX(Math.PI / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), tDir)).translate(tEnd.x, tEnd.y, tEnd.z), SIL, 'engine'));   // 出口管唇
  out.push(make(new THREE.CircleGeometry(0.085, 16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), tDir)).translate(tEnd.x - tDir.x * 0.02, tEnd.y - tDir.y * 0.02, tEnd.z - tDir.z * 0.02), { color: '#141414' }, 'engine'));   // 出口內部（黑）
  // 雙聯柴油濾清器：銀色頂座（兩個圓頂）、前一個黑色濾杯、後一個剖開看得到紅色紙濾芯
  const FF = { x: [-3.62, -4.3], y: -1.08, z: -1.72, r: 0.24, h: 0.88 };
  out.push(make(new THREE.BoxGeometry(1.35, 0.16, 0.3).translate((FF.x[0] + FF.x[1]) / 2, FF.y + 0.1, FF.z + 0.12), SIL, 'fuel'));
  for (const x of FF.x) out.push(make(new THREE.CylinderGeometry(FF.r + 0.03, FF.r + 0.03, 0.16, 24).translate(x, FF.y, FF.z), SIL, 'fuel'));
  for (const x of [(FF.x[0] + FF.x[1]) / 2 + 0.755, (FF.x[0] + FF.x[1]) / 2 - 0.755]) out.push(make(cylX(0.05, 0.16).translate(x, FF.y + 0.1, FF.z + 0.12), SIL, 'fuel'));   // 進出油接頭：接在頂座兩端（原本離頂座約 0.2，懸空；干涉檢查 11/26）
  out.push(make(new THREE.CylinderGeometry(FF.r, FF.r, FF.h, 24).translate(FF.x[0], FF.y - 0.08 - FF.h / 2, FF.z), BLACK, 'fuel'));
  const cupC = V3(FF.x[1], FF.y - 0.08 - FF.h / 2, FF.z);
  out.push(halfShell(FF.r, FF.h, 'y', cupC, { color: BLACK.color, inner: [0.2, 0.2, 0.22] }, 'fuel'));
  out.push(...rims(FF.r, FF.h, 'y', cupC, 'fuel'));
  { const bot = make(new THREE.CircleGeometry(FF.r, 24).rotateX(Math.PI / 2).translate(cupC.x, cupC.y - FF.h / 2, cupC.z), BLACK, 'fuel');   // 12/03 Q1b：濾杯底（不剖切時；從下方看不到紅色濾芯）
    bot.userData.cutCloser = true; bot.visible = false; closers.push(bot); }
  out.push(make(new THREE.CylinderGeometry(FF.r - 0.05, FF.r - 0.05, FF.h - 0.1, 24).translate(cupC.x, cupC.y, cupC.z), { color: '#b8322a' }, 'fuel'));   // 紅色紙濾芯
  for (const s of [1, -1]) out.push(make(new THREE.CylinderGeometry(FF.r - 0.035, FF.r - 0.035, 0.05, 24).translate(cupC.x, cupC.y + s * (FF.h / 2 - 0.08), cupC.z), SIL, 'fuel'));
  // 發電機（原模型零件，筒身改黑）後端加銀色端蓋；位置由原模型外框量得（估計值）
  // 12/02 幫手 Y：端蓋原本 r 0.36、中心 z −0.85，比發電機筒身（中心 y −0.875、z −0.97、r 約 0.30，x −2.7 斷面量得）大且偏內，
  // 碰到缸體、缸頭下緣與第 1 缸推桿。改成和筒身同軸、r 0.31
  out.push(make(cylX(0.31, 0.08, 28).translate(-2.77, -0.875, -0.97), SIL, 'electric'));
  out.push(make(cylX(0.12, 0.08, 16).translate(-2.84, -0.875, -0.97), SIL, 'electric'));
  // 12/02 幫手 N1：發電機上方外側的米白色方盒（照片 d6454ae6、generator：帶圓角蓋、兩顆螺絲，推測為調節器／斷路器）。
  // 放在筒身後半的外上肩（x −2.70～−2.38、z −1.45～−1.2），頂 −0.37，避開上方進氣歧管前端凸緣（底 −0.35）與機油濾清器鑄鐵座（x > −2.32）。尺寸推測。12/02 幫手 A2：名稱「電壓調節器?」（直流發電機的調節器／斷路器盒，推測）
  out.push(make(new RoundedBoxGeometry(0.32, 0.2, 0.25, 2, 0.03).translate(-2.54, -0.49, -1.33), { color: '#d8d2bf' }, 'electric'));
  out.push(make(new RoundedBoxGeometry(0.34, 0.05, 0.27, 2, 0.02).translate(-2.54, -0.40, -1.33), { color: '#cfc8b2' }, 'electric'));
  out.push(...closers);
  return out;
}
// 頭燈護網：找原模型頭燈鏡面（材質 Phare），左右各加一圈外框與井字護條
function cages(root, ORANGE) {
  root.updateMatrixWorld(true);
  const side = { L: new THREE.Box3(), R: new THREE.Box3() }, v = new THREE.Vector3();
  root.traverse(o => { if (!o.isMesh || !o.material || o.material.name !== 'Phare') return; const pa = o.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); side[v.z < 0 ? 'L' : 'R'].expandByPoint(v); } });
  const ms = [];
  for (const b of Object.values(side)) {
    if (b.isEmpty()) continue;
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), r = Math.max(sz.y, sz.z) / 2 + 0.02, x = b.max.x + 0.05;
    ms.push(new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 8, 32).rotateY(Math.PI / 2).translate(x, c.y, c.z), ORANGE));
    for (const k of [-0.5, 0, 0.5]) {
      const h = Math.sqrt(r * r - (k * r) ** 2), dx = x + (k ? 0.03 : 0.07);
      ms.push(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2 * h, 6).rotateX(Math.PI / 2).translate(dx, c.y + k * r, c.z), ORANGE));
      ms.push(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2 * h, 6).translate(dx, c.y, c.z + k * r), ORANGE));
    }
    // 燈架（教具照片 1af411dc）：橘色扁鐵從燈殼下方往下、往內接到水箱護罩下緣側面
    // 12/02 幫手 K：原本下端收到 (y −1.8, |z| 1.2) 插進水箱護罩，但引擎蓋（含鼻罩側板）完全關閉時側板下緣蓋到 y −2.06、|z| 1.25～1.42，
    // 扁鐵穿過蓋下緣。改成沿蓋側板外面往下（離側板外面約 0.1）、從蓋下緣下方（y −2.19，離下緣約 0.06）往內，
    // 接到前軸支架側面（|z| 0.78、y −1.85～−2.3）：燈架固定在車架上，掀蓋時不會碰到（照片 1af411dc：燈架下端接在鼻端下緣）
    const s = Math.sign(c.z), bx = b.min.x - 0.35, pts = [[bx, c.y - r * 0.75, c.z], [bx, c.y - r - 0.3, c.z - s * 0.25], [bx + 0.05, -1.6, s * 1.68],
      [bx + 0.08, -2.02, s * 1.5], [bx + 0.1, -2.19, s * 1.18], [bx + 0.1, -2.19, s * 0.76]];
    ms.push(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 20, 0.07, 8), ORANGE));
  }
  group(root, 'lights', ms);
}
// ---- 12/04 幫手 G3：轉向機（影片 walk2_t40–41：方向盤柱下端、離合器殼頂右側一個綠色鑄件，右側剖開看得到粗螺紋的蝸桿（看起來像彈簧），
// 前方是銀色三耳側蓋（3 支螺栓、中央六角螺帽＝搖臂軸調整螺絲）；搖臂在左側（walk2_t64–65）。判定為蝸桿式轉向機（Fiat 常用蝸桿＋滾輪，滾輪或扇形齒看不到：推測）。
// 原模型的橘色轉向機外殼與一圈螺栓（steering 群組 mesh_34_1、mesh_34_2 在 y < −0.6 的部分）丟掉，改成程序零件：
//   蝸桿殼：沿轉向柱軸線（由原模型柱身頂點量得：每往下 1 往前 0.347）的綠色圓筒，右側（+z）開窗（cutOnly 紅邊、cutCloser 補片）；
//   搖臂軸殼：橫向圓筒，軸心＝tractor-lab 轉向搖臂樞軸 LK.PP（x −7.42、y −1.0），左端接搖臂；右端銀色三耳側蓋。尺寸為影片目測（估計值）
export const SBOX = { c: [-7.965, -0.4, 0.055], u: [0.328, -0.945, 0], t0: 0.1, w0: 0.3, w1: 0.84, t1: 1.0, r: 0.19, sx: -7.42, sy: -1.0, sz0: -0.5, sz1: 0.2, sr: 0.24 };
function steerBox(root) {
  const S = SBOX, inBox = c => c.x < -6.5 && c.y < -0.6;
  const sm = root.getObjectByName('steering');
  if (sm) { const kill = []; sm.traverse(o => { if (o.isMesh && (o.name === 'mesh_34_1' || o.name === 'mesh_34_2')) kill.push(o.name); });
    for (const n of kill) dropTris(root, n, null, inBox); }
  const GRN = mat('SteerBox', lin(0.24, 0.48, 0.32)), RED = mat('Coupe', lin(0.6, 0.03, 0.03)), SIL = mat('cHROME', lin(0.55, 0.57, 0.6)), WORM = mat('Ressort', lin(0.3, 0.31, 0.33));
  const c = new THREE.Vector3(...S.c), u = new THREE.Vector3(...S.u).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), u);
  const at = t => c.clone().addScaledVector(u, t);
  // 沿軸線 t0～t1 的圓筒段（CylinderGeometry 的 θ = 0 在 +z：右側）；繞 z 轉到軸線方向不改變 +z 側
  const seg = (ta, tb, r, th0 = 0, thL = Math.PI * 2, open = false) => { const m = at((ta + tb) / 2);
    return new THREE.CylinderGeometry(r, r, tb - ta, 28, 1, open, th0, thL).applyQuaternion(q).translate(m.x, m.y, m.z); };
  const WA = 0.95;   // 窗半角（rad）
  const shell = [seg(S.t0, S.w0, S.r), seg(S.w1, S.t1, S.r), seg(S.w0, S.w1, S.r, WA, Math.PI * 2 - 2 * WA, true)];
  // 搖臂軸殼（橫向）＋底座（坐在離合器殼／變速箱殼頂 y −1.29 上，4 支螺栓）
  shell.push(new THREE.CylinderGeometry(S.sr, S.sr, S.sz1 - S.sz0, 28).rotateX(Math.PI / 2).translate(S.sx, S.sy, (S.sz0 + S.sz1) / 2));
  shell.push(new THREE.BoxGeometry(0.62, 0.1, 0.62).translate(-7.62, -1.25, -0.12));
  shell.push(new THREE.BoxGeometry(0.22, 0.2, 0.36).translate(-7.5, -1.12, -0.12));   // 蝸桿殼與搖臂軸殼之間的肋（鑄件）
  const housing = new THREE.Mesh(mergeGeometries(shell.map(g => g.index ? g.toNonIndexed() : g)), GRN);
  const closer = new THREE.Mesh(seg(S.w0, S.w1, S.r, -WA, 2 * WA, true), GRN); closer.userData.cutCloser = true; closer.visible = false;
  // 窗緣紅邊：兩條縱邊＋上下兩段弧
  const rimG = [];
  for (const s of [-1, 1]) { const m = at((S.w0 + S.w1) / 2), off = new THREE.Vector3(Math.sin(s * WA) * S.r, 0, Math.cos(s * WA) * S.r).applyQuaternion(q);
    rimG.push(new THREE.BoxGeometry(0.03, S.w1 - S.w0, 0.03).applyQuaternion(q).translate(m.x + off.x, m.y + off.y, m.z + off.z)); }
  for (const t of [S.w0, S.w1]) { const m = at(t); rimG.push(new THREE.TorusGeometry(S.r, 0.016, 4, 12, 2 * WA).rotateZ(Math.PI / 2 - WA).rotateX(Math.PI / 2)
    .applyMatrix4(new THREE.Matrix4().makeRotationY(0)).applyQuaternion(q).translate(m.x, m.y, m.z)); }
  const rim = new THREE.Mesh(mergeGeometries(rimG.map(g => g.index ? g.toNonIndexed() : g)), RED); rim.userData.cutOnly = true; rim.visible = false;
  // 銀色三耳側蓋（搖臂軸殼右端）＋3 支螺栓＋中央調整螺帽
  const SZ = S.sz1, lobes = [];
  const sh = new THREE.Shape(); sh.absarc(0, 0, 0.2, 0, Math.PI * 2, false);
  lobes.push(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }));
  const bolts = [];
  for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3, x = Math.cos(a) * 0.24, y = Math.sin(a) * 0.24;
    const l = new THREE.Shape(); l.absarc(x, y, 0.07, 0, Math.PI * 2, false); lobes.push(new THREE.ExtrudeGeometry(l, { depth: 0.05, bevelEnabled: false, curveSegments: 12 }));
    bolts.push(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 6).rotateX(Math.PI / 2).translate(x, y, 0.07)); }
  bolts.push(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 6).rotateX(Math.PI / 2).translate(0, 0, 0.08), new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10).rotateX(Math.PI / 2).translate(0, 0, 0.13));
  const cover = new THREE.Mesh(mergeGeometries(lobes.map(g => g.translate(S.sx, S.sy, SZ).toNonIndexed())), SIL);
  const coverB = new THREE.Mesh(mergeGeometries(bolts.map(g => g.translate(S.sx, S.sy, SZ))), SIL);
  group(root, 'steerbox', [housing, closer, rim, cover, coverB]);   // 名稱見 tractor-lab GLB_NAME.steerbox
  // 蝸桿（另一組，tractor-lab 讓它跟著方向盤轉）：心軸＋粗螺紋（6 圈）
  const wl = S.w1 - S.w0 - 0.02, wp = [];
  for (let i = 0; i <= 240; i++) { const f = i / 240, a = f * Math.PI * 2 * 6; wp.push(new THREE.Vector3(0.105 * Math.sin(a), -f * wl, 0.105 * Math.cos(a))); }
  const wg = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wp), 300, 0.032, 6), new THREE.CylinderGeometry(0.08, 0.08, wl + 0.1, 20).translate(0, -wl / 2, 0)];
  const m0 = at(S.w0 + 0.01);
  const worm = new THREE.Mesh(mergeGeometries(wg.map(g => g.index ? g.toNonIndexed() : g)).applyQuaternion(q).translate(m0.x, m0.y, m0.z), WORM);
  group(root, 'steerworm', [worm]);
}
// ---- 12/04 幫手 G3：引擎蓋支撐桿（影片 walk2_t34–35 右側、t62 左側近拍）：細鋼桿，下端勾在油箱後上角左側的一片 L 形小耳板上，
// 上端頂住掀起的引擎蓋內面（左緣附近）；掀起時桿子約與水平成 60°、往後上方。蓋上時桿子往前倒、平躺在油箱頂左緣（蓋與油箱之間）。
// 這裡建立掀起姿勢（tractor-hero 直接用）；tractor-lab 以 HROD.L 為支點、依引擎蓋角度轉動。長度由蓋內面高度算出（蓋內面 z −1.14 約 y 1.585，量自模型）
export const HROD = { L: [-5.45, 1.555, -1.14], len: 1.39, a0: 120 * Math.PI / 180, r: 0.018 };
function hoodRod(root) {
  const H = HROD, L = new THREE.Vector3(...H.L), d = new THREE.Vector3(Math.cos(H.a0), Math.sin(H.a0), 0);
  const STL = mat('RodPaint', lin(0.45, 0.2, 0.08)), ORG = mat('Material', lin(0.8, 0.08, 0.01));   // 桿身：教具漆成橘褐色（影片）
  const rodG = [new THREE.CylinderGeometry(H.r, H.r, H.len, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(...L.clone().addScaledVector(d, H.len / 2).toArray()),
    new THREE.CylinderGeometry(H.r, H.r, 0.09, 8).rotateX(Math.PI / 2).translate(L.x, L.y, L.z + 0.045)];   // 下端彎成橫銷，穿過耳板
  const rod = new THREE.Mesh(mergeGeometries(rodG), STL);
  // 耳板：從油箱後上角圓角面（圓角中心 x −5.2、y 1.24、z −1.05，半徑 0.3）沿法線伸到支點，z 在桿子內側
  const cc = new THREE.Vector3(-5.2, 1.24, -1.05), n = new THREE.Vector3(L.x - cc.x, L.y - cc.y, 0), s0 = 0.18, s1 = n.length() + 0.012, len = s1 - s0;   // 外端只超過支點一點：蓋上時耳板角不碰蓋內面（蓋內面這裡約 y 1.59）
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.07, len, 0.025).rotateZ(Math.atan2(-n.x, n.y)).translate(...cc.clone().add(n.clone().setLength((s0 + s1) / 2)).setZ(L.z + 0.06).toArray()), ORG);
  group(root, 'hoodrod', [rod, tab]);
  // 引擎蓋內面的扣座（掀起時桿子上端頂在這裡）：加進 hood 群組，跟著蓋子掀起。閉合座標：蓋內面 x −5.565、y 1.585、z −1.14
  const hood = root.getObjectByName('hood');
  if (hood) { root.updateMatrixWorld(true); const clip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.08).translate(-5.565, 1.565, L.z), ORG); clip.name = 'mesh_hood_clip';
    root.add(clip); clip.updateMatrixWorld(true); hood.attach(clip); }
}
export function loadTractor() {
  if (promise) return promise;
  promise = (async () => {
    if (!window.TRACTOR_GLB_B64) await loadScript('js/data/tractor-glb.js?v=0870');
    const bin = Uint8Array.from(atob(window.TRACTOR_GLB_B64), c => c.charCodeAt(0));
    const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
    const g = await new Promise((ok, bad) => ld.parse(bin.buffer, '', ok, bad));
    dress(g.scene);
    const parts = {};
    g.scene.traverse(o => { if (!o.isMesh) return; let n = o; while (n.parent && /^mesh_/.test(n.name || 'mesh_')) n = n.parent; const key = n.name || o.name; (parts[key] ||= []).push(o); });
    return { root: g.scene, parts };
  })();
  return promise;
}
export { THREE };
