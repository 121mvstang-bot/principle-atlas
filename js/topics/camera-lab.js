// 原理圖鑑｜無人機 11 相機與雲台
// 原點是機身下方的雲台：偏航（yaw）→ 滾轉（roll）→ 俯仰（pitch）三軸，最內層是相機；相機鏡頭朝 +x。
// 相機前方畫出視野錐（view frustum），遠處放幾棵樹與房子當參考。說明欄的「預覽」是 2D 畫布模擬的相機畫面。
// 1 單位 = 10 mm。換步驟只移動鏡頭、開關圖層。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import { droneKit } from './drone-kit.js?v=1500';
import { realQuad, farSkip, treeGeo, house as makeHouse, turf, lat as lathe, up, SPIN } from './drone-scene.js?v=1500';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1500';
import { droneGrab, proxy } from './drone-grab.js?v=1500';
import { pt as P } from './explain.js?v=1500';
import { step3, guide, live, refs, list, legend, chart, dress } from './p2-step.js?v=1500';

const $ = id => document.getElementById(id);
const canvas = $('camcanvas'), stage = canvas.parentElement, info = $('caminfo');
const active = () => document.body.dataset.view === 'camera';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

// ---------- 規格 ----------
// 感光元件尺寸（mm）：Image sensor format 常用規格
const SENS = { s23: ['1/2.3 吋', 6.17, 4.55], s1: ['1 吋', 13.2, 8.8], s43: ['4/3 吋', 17.3, 13.0], ff: ['全片幅', 36, 24] };
const EV_SCENE = 13;   // 陰天戶外的曝光值（EV100，估計值）
const ss = { step: 0, sens: 's1', f: 9, shut: 'roll', tr: 20, vf: 120, damp: 0, t: 500, iso: 100, N: 4, gon: 1, bp: 15, br: 0, kp: 6, gust: 1, cam: 'fpv' };

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 4; controls.maxDistance = 160;
limitZoom(controls, canvas);
const K = droneKit(renderer, scene, { c: [4, 0, 0], r: 14 }), { M, outlineMat } = K;
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (r, h, n = 28) => new THREE.CylinderGeometry(r, r, h, n);
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };

// ---------- 小風景（第 1 步的被攝物；縮小的模型） ----------
const props = new THREE.Group(); props.position.set(30.5, -8.4, 0); scene.add(props);
{ const g = turf(K, { L: 11, W: 19, D: 0.9, seed: 5 }); props.add(g); const h = makeHouse(K); h.scale.setScalar(0.82); h.position.set(1.4, 0.02, 0.4); props.add(h); props.userData.house = h;
  const bark = K.plastic('#6b5442', { roughness: 0.95 }), leaves = ['#4f8a45', '#5f9a4c', '#437a3f'].map(c => K.plastic(c, { roughness: 0.95 }));
  [[-2.6, -5.6, 5.6, 1], [1.9, -7.4, 6.6, 2], [-3.4, 5.4, 4.6, 3], [2.6, 7.2, 6.2, 4], [3.6, -4.2, 5.0, 5]].forEach(([x, z, H, i]) => { const t = treeGeo(i, H), o = new THREE.Group(); o.position.set(x, 0, z); o.add(M(t.wood, bark), M(t.leaf, leaves[i % 3])); props.add(o); });
  const path = new THREE.Mesh(up(PG.poly([[-5.4, -1.1], [-3.8, -0.8], [-1.6, -0.9], [-1.6, 0.1], [-3.8, 0.4], [-5.4, 0.2]], 0.3), 0.04, 0.09, { b: 0.01 }), K.plastic('#cdbfa3', { roughness: 1 })); path.receiveShadow = true; props.add(path);
  const post = z => PG.merge(lathe([[0, 0], [0.11, 0], [0.07, 5.4], [0, 5.42]], 0.01, 12).translate(-4.2, 0, z), PG.slab(PG.rect(0.12, 0.12, 0.02), z - 0.75, z + 0.75, { b: 0.01 }).translate(-4.2, 5.0, 0), ...[-0.62, 0.62].map(d => lathe([[0, 5.06], [0.06, 5.06], [0.05, 5.24], [0, 5.25]], 0.01, 10).translate(-4.2, 0, z + d)));
  props.add(M(PG.merge(post(-3.4), post(3.6)), K.plastic('#8d9299', { roughness: 0.8 }))); props.add(M(PG.merge(...[-0.62, 0.62].map(d => PG.tubeAlong([[-4.2, 5.25, -3.4 + d], [-4.2, 4.75, 0.1 + d], [-4.2, 5.25, 3.6 + d]], 0.022, 20, 5))), '#2f363f', false)); }

// ---------- 機身（第 4、5 步是整架；前三步只留雲台上方那片碳板） ----------
const bodyG = new THREE.Group(); scene.add(bodyG);
const RQ = realQuad(K, { skip: farSkip, paint: p => (p.part === 'rx' && p.mat === 'white' ? '#3d444d' : null) }); RQ.root.scale.setScalar(10); RQ.root.position.y = 3.55; bodyG.add(RQ.root); RQ.cam.rotation.x = 25 * D2R;
const HOLES = [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]], stub = new THREE.Group(); bodyG.add(stub);
stub.add(M(up(PG.poly([[-6.4, -3.4, -0.8], [-2.2, -3.9, -1], [4.6, -3.7, -1], [6.2, -2.0, -0.8], [6.2, 2.0, -0.8], [4.6, 3.7, -1], [-2.2, 3.9, -1], [-6.4, 3.4, -0.8]], 0.4), 3.22, 3.6, { b: 0.04, holes: [PG.circle(0.8, 0, 0, 28), PG.rect(1.0, 3.2, 0.35, 4.2, 0), PG.rect(1.0, 3.6, 0.35, -4.4, 0)] }), '#2a2d32'));
// 減震座：上板鎖在機身，下板吊雲台，中間四顆橡膠球（紫色）
const dampG = new THREE.Group(); bodyG.add(dampG); const disc = (r, y0, y1, x, z, c = 0.03) => lathe([[0, y0], [r, y0], [r, y1], [0, y1]], c, 24).translate(x, 0, z), xPlate = (y0, y1, w) => up(PG.poly([[-3.1, -3.1, -0.7], [-1.7, -3.1, -0.7], [-0.9, -1.5, -0.6], [0.9, -1.5, -0.6], [1.7, -3.1, -0.7], [3.1, -3.1, -0.7], [3.1, -1.7, -0.7], [1.5, -0.9, -0.6], [1.5, 0.9, -0.6], [3.1, 1.7, -0.7], [3.1, 3.1, -0.7], [1.7, 3.1, -0.7], [0.9, 1.5, -0.6], [-0.9, 1.5, -0.6], [-1.7, 3.1, -0.7], [-3.1, 3.1, -0.7], [-3.1, 1.7, -0.7], [-1.5, 0.9, -0.6], [-1.5, -0.9, -0.6], [-3.1, -1.7, -0.7]], 0.3), y0, y1, { b: 0.04, holes: [PG.circle(w, 0, 0, 28)] });
dampG.add(M(xPlate(2.98, 3.2, 0.8), '#aeb6bf'), M(xPlate(1.72, 1.94, 0.45), '#c3c9d1'));
dampG.add(M(PG.merge(...HOLES.map(([x, z]) => lathe([[0.14, 1.52], [0.32, 1.52], [0.32, 1.68], [0.2, 1.74], [0.2, 1.92], [0.4, 1.98], [0.6, 2.2], [0.66, 2.46], [0.6, 2.72], [0.4, 2.94], [0.2, 3.0], [0.2, 3.2], [0.32, 3.24], [0.3, 3.38], [0.14, 3.42]], 0.02, 26).translate(x, 0, z))), '#7048e8'));
dampG.add(M(PG.merge(...[45, 135, 225, 315].flatMap(a => [PG.alongY(PG.capScrew(0.16)).translate(Math.cos(a * D2R) * 1.05, 1.94, Math.sin(a * D2R) * 1.05)])), '#8d96a3', false));

// ---------- 三軸雲台 ----------
const yawG = new THREE.Group(); yawG.position.set(0, 1.2, 0); bodyG.add(yawG);
// 扁平無刷馬達：定子座＋轉子蓋（溝槽、螺絲、空心軸），軸 +y，高約 1.0
const motorPart = () => { const g = new THREE.Group(), H = [0, 1, 2, 3].map(i => PG.circle(0.13, Math.cos(i * TAU / 4 + 0.4) * 0.72, Math.sin(i * TAU / 4 + 0.4) * 0.72, 12));
  g.add(M(lathe([[0.3, 0.16], [1.3, 0.16], [1.3, 0.34, 0.03], [1.22, 0.38], [1.22, 0.46], [0.3, 0.46]], 0.03, 44), '#2f363f'), M(lathe([[0.3, -0.5], [1.12, -0.5], [1.3, -0.38], [1.3, -0.02], [1.25, 0.0], [1.25, 0.05], [1.3, 0.07], [1.3, 0.13], [0.3, 0.13]], 0.025, 44), '#c3c9d1'));
  g.add(M(PG.merge(up(PG.circle(1.02, 0, 0, 36), -0.56, -0.48, { b: 0.015, holes: [PG.circle(0.32, 0, 0, 20), ...H] }), ...[0, 1, 2, 3].map(i => PG.alongY(PG.flipX(PG.capScrew(0.11))).translate(Math.cos(i * TAU / 4 + 0.4 + TAU / 8) * 0.72, -0.55, Math.sin(i * TAU / 4 + 0.4 + TAU / 8) * 0.72))), '#9aa3ad', false), M(lathe([[0.16, -0.62], [0.27, -0.62], [0.27, 0.5], [0.16, 0.5]], 0.02, 20), '#d8ab3f', false)); return g; };
// 鋁臂：沿曲線的圓角扁截面，端頭是圓盤
const armBar = (path, w, t, g1) => { const S = PG.ovalSec(t, w, 18); return PG.merge(PG.bar(path, () => S, { n: 26 }), ...g1); };
const yawM = motorPart(); yawG.add(yawM);
yawG.add(M(armBar([[0.2, -0.78, 0], [-1.8, -0.8, 0], [-3.7, -1.1, 0], [-4.75, -2.2, 0], [-4.95, -3.8, 0], [-4.95, -5.9, 0]], 1.35, 0.42, [lathe([[0, -0.99], [1.02, -0.99], [1.02, -0.56], [0, -0.56]], 0.05, 34), PG.rod(1.02, -0.21, 0.21, 0.05, { n: 34 }).translate(-4.95, -6.2, 0)]), '#d3d8de'));
const rollG = new THREE.Group(); rollG.position.set(-4.6, -6.2, 0); yawG.add(rollG);
const rollM = motorPart(); rollM.rotation.z = Math.PI / 2; put3(rollG, rollM, 0.42, 0, 0);
rollG.add(M(armBar([[1.18, -0.7, 0], [1.18, 0.9, 0], [1.3, 2.3, 0], [2.0, 3.25, 0], [3.3, 3.42, 0], [4.9, 3.42, 0]], 1.25, 0.4, [PG.rod(1.0, 0.98, 1.38, 0.05, { n: 34 }), PG.alongY(PG.rod(1.0, 3.22, 3.62, 0.05, { n: 34 })).translate(4.9, 0, 0)]).rotateX(Math.PI / 2), '#d3d8de'));
const pitchG = new THREE.Group(); pitchG.position.set(4.9, 0, 2.62); rollG.add(pitchG);
const pitchM = motorPart(); pitchM.rotation.x = -Math.PI / 2; pitchG.add(pitchM);
const camG = new THREE.Group(); camG.position.set(0, 0, -2.5); pitchG.add(camG);
// 相機機身：前後兩片鋁殼、散熱鰭片、前方鏡頭座、側面軸座
const shape = PG.rect(3.3, 2.7, 0.5); camG.add(M(PG.slab(shape, -1.72, 1.72, { b: 0.16, seg: 3 }), '#3a424c'));
camG.add(M(PG.merge(PG.slab(PG.rect(3.36, 2.76, 0.52), -0.05, 0.05, { b: 0.02 }), PG.alongZ(PG.rod(0.95, 1.7, 2.02, 0.04, { n: 32 })), PG.tube(0.98, 1.24, 1.6, 1.86, 0.04, { n: 40 }), ...Array.from({ length: 7 }, (_, i) => PG.block(0.16, 0.09, 2.7, 0.03, 0.02).translate(-1.7, -0.78 + i * 0.26, 0))), '#7f8994'));
camG.add(M(PG.merge(...[[1.2, 0.9], [1.2, -0.9], [-1.2, 0.9], [-1.2, -0.9]].flatMap(([x, y]) => [PG.alongZ(PG.capScrew(0.1)).translate(x, y, 1.72)])), '#c3c9d1', false));
const imuChip = new THREE.Group(); imuChip.position.set(-0.4, 1.4, -0.2); camG.add(imuChip);   // 雲台 IMU：小電路板＋晶片
imuChip.add(M(up(PG.rect(1.3, 1.1, 0.12), -0.06, 0.02, { b: 0.01 }), '#1f5f4a', false), M(up(PG.rect(0.62, 0.62, 0.05), 0.02, 0.2, { b: 0.02 }), '#f08c00'), M(PG.merge(...Array.from({ length: 5 }, (_, i) => new THREE.BoxGeometry(0.07, 0.03, 0.1).toNonIndexed().translate(-0.24 + i * 0.12, 0.03, 0.42))), '#d8ab3f', false));
// 鏡頭：朝鏡頭這一側切掉四分之一，看得到鏡片與光圈
const lensG = new THREE.Group(); lensG.position.x = 1.7; camG.add(lensG);
const CUTA = { n: 48, a0: Math.PI / 2, a1: TAU }, redM = new THREE.MeshBasicMaterial({ color: '#cf6a55', side: THREE.DoubleSide });
const cutTurn = (pts, color, line = true) => { const g = new THREE.Group(); g.add(M(PG.turned(pts, 0.02, CUTA), color, line)); const sh = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[1], p[0])))); g.add(new THREE.Mesh(sh, redM), new THREE.Mesh(sh.clone().rotateX(Math.PI / 2), redM)); g.children.slice(1).forEach((m, i) => { m.position[i ? 'y' : 'z'] = 0.003; }); return g; };   // 兩個切面：z = 0（往上）、y = 0（往前）
lensG.add(cutTurn([[1.06, 0], [1.2, 0], [1.2, 0.62], [1.06, 0.62]], '#2b3037'));
const lens = new THREE.Group(); lens.add(cutTurn([[0.9, 0], [1.03, 0], [1.03, 1], [0.9, 1]], '#6a737e')); lensG.add(lens);   // 前筒：長度跟著焦距（scale.x）
const glassMat = new THREE.MeshStandardMaterial({ color: '#7fb8e6', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
const lensEl = (r, t, f, b) => { const p = [], n = 10; for (let i = 0; i <= n; i++) p.push([r * i / n, t / 2 + f * (1 - (i / n) ** 2)]); for (let i = n; i >= 0; i--) p.push([r * i / n, -t / 2 - b * (1 - (i / n) ** 2)]); return new THREE.Mesh(PG.turned(p, 0, { ...CUTA, fold: 1 }), glassMat); };
const rearEl = lensEl(0.88, 0.16, 0.12, 0.12); rearEl.position.x = 0.26; lensG.add(rearEl);
const glass = new THREE.Group(); glass.add(cutTurn([[0.86, -0.42], [1.03, -0.42], [1.1, -0.1], [1.1, 0.14], [0.95, 0.14], [0.86, 0.0]], '#2b3037')); { const a = lensEl(0.86, 0.12, 0.26, -0.06), b = lensEl(0.86, 0.1, -0.05, 0.12); a.position.x = -0.12; b.position.x = -0.36; glass.add(a, b); } lensG.add(glass);
// 光圈葉片：七片，開口是七邊形
const irisMat = new THREE.MeshStandardMaterial({ color: '#23282f', roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide }), iris = new THREE.Group(), irisB = new THREE.Mesh(new THREE.BufferGeometry(), irisMat), irisL = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#8b95a1' })); iris.add(irisB, irisL); lensG.add(iris);
function setIris(r) { const n = 7, s = new THREE.Shape(), h = new THREE.Path(), P = i => [Math.cos(i / n * TAU + 0.3) * r, Math.sin(i / n * TAU + 0.3) * r], L = []; s.absarc(0, 0, 0.88, 0, TAU); for (let i = 0; i < n; i++) { const [x, y] = P(i); i ? h.lineTo(x, y) : h.moveTo(x, y); const [u, v] = P(i + 1), l = Math.hypot(u - x, v - y), dx = (u - x) / l, dy = (v - y) / l, b = u * dx + v * dy, k = -b + Math.sqrt(Math.max(0, b * b + 0.88 * 0.88 - r * r)); L.push(0.004, x, y, 0.004, u + dx * k, v + dy * k); } h.closePath(); s.holes.push(h);
  irisB.geometry.dispose(); irisB.geometry = new THREE.ShapeGeometry(s, 40).rotateZ(Math.PI / 2).rotateX(Math.PI / 2); irisL.geometry.dispose(); irisL.geometry = new THREE.BufferGeometry(); irisL.geometry.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); }
let irisN = 0;
// 感光元件（爆炸圖：拉到相機後方並放大 3 倍）
const SX = -9.4, sensor = new THREE.Group(); sensor.position.set(SX, 0, 0); camG.add(sensor);
const sensFace = K.plastic('#2f9e44', { roughness: 0.6 }).clone(); sensor.add(M(box(0.12, 1, 1), sensFace), M(box(0.34, 1.16, 1.12).translate(-0.16, 0, 0), '#2b3037')); { const P = []; for (let i = 1; i < 12; i++) P.push(0.065, -0.5 + i / 12, -0.5, 0.065, -0.5 + i / 12, 0.5); for (let i = 1; i < 16; i++) P.push(0.065, -0.5, -0.5 + i / 16, 0.065, 0.5, -0.5 + i / 16); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sensor.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#8fd6a0', transparent: true, opacity: 0.5 }))); }
const sensFrame = new THREE.LineSegments(new THREE.EdgesGeometry(box(0.02, 1, 1)), new THREE.LineBasicMaterial({ color: '#7f8994' })); sensFrame.position.set(SX, 0, 0); camG.add(sensFrame);
const sensLink = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.8, 0, 0), new THREE.Vector3(SX + 0.1, 0, 0)]), new THREE.LineDashedMaterial({ color: '#2f9e44', dashSize: 0.3, gapSize: 0.2 })); sensLink.computeLineDistances(); camG.add(sensLink);

// FPV 相機（第 5 步）：機頭那顆，固定上仰 25°
const fpvG = new THREE.Group(); fpvG.position.set(8.6, 6.25, 0); bodyG.add(fpvG);
const fpvTilt = new THREE.Group(); fpvTilt.rotation.z = 25 * D2R; fpvG.add(fpvTilt);

// ---------- 視野錐 ----------
const FR = 19;   // 視野錐長度（單位）
function makeFrustum(color) {
  const g = new THREE.Group();
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color })); g.add(lines);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  plane.rotation.y = Math.PI / 2; g.add(plane);
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#2f9e44', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  scan.rotation.y = Math.PI / 2; g.add(scan); scan.visible = false;
  g.userData = { lines, plane, scan, hw: 1, hh: 1 };
  return g;
}
function setFrustum(g, hf, vf, L = FR, x0 = 0) {
  const hw = L * Math.tan(hf / 2), hh = L * Math.tan(vf / 2), a = g.userData.lines.geometry.attributes.position.array;
  const C = [[L, hh, hw], [L, hh, -hw], [L, -hh, -hw], [L, -hh, hw]], P = [];
  C.forEach(c => P.push([x0, 0, 0], c));
  for (let i = 0; i < 4; i++) P.push(C[i], C[(i + 1) % 4]);
  P.forEach((p, i) => a.set(p, i * 3)); g.userData.lines.geometry.attributes.position.needsUpdate = true; g.userData.lines.geometry.computeBoundingSphere();
  g.userData.plane.position.x = L; g.userData.plane.scale.set(2 * hw, 2 * hh, 1);
  g.userData.scan.position.x = L - 0.05; g.userData.scan.scale.set(2 * hw, Math.max(0.15, hh * 0.04), 1);
  Object.assign(g.userData, { hw, hh, L });
}
// 雲台步驟：相機視線（橘）與水平參考線（灰虛線）
const aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(1.8, 0, 0), new THREE.Vector3(16, 0, 0)]), new THREE.LineBasicMaterial({ color: '#d9480f' })); camG.add(aimLine);
const horiz = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-6, 0, 0), new THREE.Vector3(16, 0, 0)]), new THREE.LineDashedMaterial({ color: '#868e96', dashSize: 0.6, gapSize: 0.4 })); horiz.computeLineDistances(); scene.add(horiz);
const frust = makeFrustum('#1c7ed6'); frust.position.x = 2.2; camG.add(frust);
const frustFpv = makeFrustum('#e03131'); frustFpv.position.x = 1.6; fpvTilt.add(frustFpv);

// ---------- 計算 ----------
const fov = (s, f) => { const [, w, h] = SENS[s]; return { h: 2 * Math.atan(w / 2 / f), v: 2 * Math.atan(h / 2 / f), d: Math.hypot(w, h) }; };
const exposure = () => { const evSet = Math.log2(ss.N * ss.N * ss.t) - Math.log2(ss.iso / 100); return { evSet, stops: EV_SCENE - evSet }; };   // t 以 1/秒 輸入
const tSec = () => 1 / ss.t;
const T_OPTS = [8, 15, 30, 60, 125, 250, 500, 1000, 2000, 4000], ISO_OPTS = [100, 200, 400, 800, 1600, 3200, 6400], N_OPTS = [1.8, 2.8, 4, 5.6, 8, 11];
// 雲台模擬：機身姿態（目標＋陣風）→ 理想的馬達角度 → 依剛性 kp 的二階追隨（PD）
const SIM = { body: new THREE.Euler(), joint: [0, 0, 0], jv: [0, 0, 0], hist: [], t: 0 };

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
const wp = (obj, dx = 0, dy = 0, dz = 0) => { const v = new THREE.Vector3(dx, dy, dz); obj.localToWorld(v); return v.toArray(); };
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
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
// 以索引滑桿選離散值（快門、ISO、光圈）
function bindIdx(id, opts, key, cb) { const el = q(id); if (!el) return; el.value = Math.max(0, opts.indexOf(ss[key])); el.addEventListener('input', () => { ss[key] = opts[+el.value]; cb(); }); }
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, dpr, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) { g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]); }
}

// ---------- 預覽畫面（2D 模擬） ----------
// 場景以「方位角、仰角（度）」描述，依視角投影到畫布；fish = 等距魚眼（FPV 廣角）
let elOff = 0;   // FPV 相機抬高多少度，畫面裡的東西就往下掉多少
const offs = [0, 1, 2].map(() => document.createElement('canvas'));
function proj(az, el, w, h, H, V, fish) {
  if (fish) el -= elOff;
  if (fish) return [w / 2 + az * D2R / (H / 2) * w / 2, h / 2 - el * D2R / (V / 2) * h / 2];
  return [w / 2 + Math.tan(az * D2R) / Math.tan(H / 2) * w / 2, h / 2 - Math.tan(el * D2R) / Math.tan(V / 2) * h / 2];
}
function drawBg(g, w, h, H, V, fish) {
  const P = (a, e) => proj(a, e, w, h, H, V, fish);
  const sky = g.createLinearGradient(0, 0, 0, h / 2); sky.addColorStop(0, '#8ec5ff'); sky.addColorStop(1, '#dceeff');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9db4a0'; g.beginPath(); g.moveTo(...P(-85, 0));
  for (let a = -85; a <= 85; a += 3) g.lineTo(...P(a, 2.5 + 2.2 * Math.sin(a * 0.11) + 1.2 * Math.sin(a * 0.31 + 1)));
  g.lineTo(...P(85, 0)); g.closePath(); g.fill();
  const [, hy] = P(0, 0); g.fillStyle = '#b9d38f'; g.fillRect(0, hy, w, h - hy);
  g.strokeStyle = '#8fb26a'; g.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(...P(i * 2.2, 0)); g.lineTo(...P(Math.atan(i * 0.9) / D2R * 1.6, -60)); g.stroke(); }
  for (const [a, s] of [[-34, 0.8], [-27, 0.6], [30, 0.7], [38, 0.9], [-50, 0.7], [52, 0.6]]) {
    const [x0, y0] = P(a, -0.4), [x1, y1] = P(a + 1.6 * s, 5 * s); const r = Math.abs(x1 - x0);
    g.fillStyle = '#6d8f5a'; g.beginPath(); g.arc(x0, y1, r, 0, TAU); g.fill();
    g.fillStyle = '#7a5a48'; g.fillRect(x0 - r * 0.15, y1, r * 0.3, y0 - y1); }
}
function drawFg(g, w, h, H, V, fish, tt, blurPx) {
  const P = (a, e) => proj(a, e, w, h, H, V, fish);
  // 房子
  const [hx0, hy0] = P(-5, -4), [hx1, hy1] = P(5, 3), [rx, ry] = P(0, 7);
  g.fillStyle = '#f1e3c8'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.fillRect(hx0, hy1, hx1 - hx0, hy0 - hy1); g.strokeRect(hx0, hy1, hx1 - hx0, hy0 - hy1);
  g.fillStyle = '#c0533a'; g.beginPath(); g.moveTo(hx0 - 4, hy1); g.lineTo(rx, ry); g.lineTo(hx1 + 4, hy1); g.closePath(); g.fill(); g.stroke();
  const [dx0, dy0] = P(-1, -4), [dx1, dy1] = P(1, -0.5); g.fillStyle = '#7a5a48'; g.fillRect(dx0, dy1, dx1 - dx0, dy0 - dy1);
  // 電線桿（直線最容易看出果凍效應）
  g.strokeStyle = '#495057';
  for (const a of [-18, 15]) { const [x, y0] = P(a, -14), [, y1] = P(a, 12); g.lineWidth = Math.max(2, w * 0.008); g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
    const [xa, ya] = P(a - 2, 10), [xb] = P(a + 2, 10); g.lineWidth = 2; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, ya); g.stroke(); }
  // 行駛中的車：快門期間的位移畫成多張半透明疊影（動態模糊）
  const az = ((tt * 6) % 90) - 45, n = Math.max(1, Math.min(14, Math.round(blurPx / 2)));
  for (let k = 0; k < n; k++) {
    const off = n > 1 ? (k / (n - 1) - 0.5) * blurPx : 0;
    g.globalAlpha = n > 1 ? Math.min(1, 1.8 / n) : 1;
    const [cx0, cy0] = P(az - 3, -9), [cx1, cy1] = P(az + 3, -6.5);
    g.fillStyle = '#1c7ed6'; g.fillRect(cx0 + off, cy1, cx1 - cx0, cy0 - cy1);
    g.fillStyle = '#17202b'; const r = (cy0 - cy1) * 0.3; for (const fx_ of [0.25, 0.75]) { g.beginPath(); g.arc(cx0 + off + (cx1 - cx0) * fx_, cy0, r, 0, TAU); g.fill(); }
  }
  g.globalAlpha = 1;
}
function preview() {
  const cv = q('cv-prev'); if (!cv || !cv.offsetParent) return;
  const c = prep(cv); if (!c) return; const { g, w, h, dpr } = c;
  const st = ss.step, fpv = st === 4 && ss.cam === 'fpv';
  let H, V; if (fpv) { H = 150 * D2R; V = 110 * D2R; } else { const F = fov(ss.sens, ss.f); H = F.h; V = F.v; }
  const ex = exposure(), bright = st === 2 ? Math.pow(2, ex.stops) : 1;
  const ang = 20 * D2R;   // 車的角速度（rad/s，估計值：20 m/s、距離約 60 m）
  const blurPx = st === 2 ? ang * tSec() / H * w : fpv ? 2 : 0;
  const bgBlur = st === 2 ? Math.min(8, 10 / ss.N) : 0;
  const W = Math.round(w * dpr), Hh = Math.round(h * dpr);
  offs.forEach(o => { if (o.width !== W || o.height !== Hh) { o.width = W; o.height = Hh; } });
  const [ob, of_, oc] = offs.map(o => { const x = o.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); return x; });
  drawBg(ob, w, h, H, V, fpv); drawFg(of_, w, h, H, V, fpv, tt, blurPx);
  oc.setTransform(1, 0, 0, 1, 0, 0);
  const b = Math.max(0.04, Math.min(5, bright));
  oc.filter = `brightness(${b}) blur(${bgBlur * dpr}px)`; oc.drawImage(offs[0], 0, 0);
  oc.filter = `brightness(${b})`; oc.drawImage(offs[1], 0, 0); oc.filter = 'none';
  // ISO 雜訊：感光度越高，隨機亮點越多
  if (st === 2 && ss.iso > 100) { const n = Math.round((ss.iso / 100) * W * Hh / 2200);
    for (let i = 0; i < n; i++) { const v = Math.random() * 255 | 0; oc.fillStyle = `rgba(${v},${v},${v},0.55)`; oc.fillRect(Math.random() * W, Math.random() * Hh, dpr * 1.5, dpr * 1.5); } }
  if (fpv) { oc.fillStyle = 'rgba(255,255,255,0.9)'; oc.font = `${11 * dpr}px IBM Plex Mono, monospace`; oc.fillText('12.4V  ▲ 32m', 8 * dpr, 16 * dpr); oc.strokeStyle = 'rgba(255,255,255,0.85)'; oc.lineWidth = dpr; oc.beginPath(); oc.moveTo(W / 2 - 14 * dpr, Hh / 2); oc.lineTo(W / 2 + 14 * dpr, Hh / 2); oc.stroke(); }
  // 讀出：滾動快門每一列在不同時間曝光；全域快門整張同時
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (st === 1 && SH.scan) return;   // 正在用手拉掃描線：畫面由 handScan 一列一列畫
  const vib = st === 1, A = vib ? ((ss.damp ? 0.012 : 0.06) + SH.env * 0.09) * w * dpr : 0, band = Math.max(2, Math.round(2 * dpr)), t0 = jt;
  for (let y = 0; y < Hh; y += band) {
    const tRow = ss.shut === 'roll' ? t0 + (y / Hh) * ss.tr / 1000 : t0;
    const dx = A * Math.sin(TAU * ss.vf * tRow);
    g.drawImage(offs[2], 0, y, W, band, dx, y, W, band);
  }
}
let jt = 0;   // 預覽畫面「拍照」的時間

// ---------- 步驟 ----------
const REFS = refs(['Wikipedia, “Image sensor format”（感光元件尺寸表）。', 'C.-K. Liang, L.-W. Chang, H. H. Chen, “Analysis and Compensation of Rolling Shutter Effect,” <i>IEEE Trans. Image Processing</i>, 17(8), 2008.', 'S. F. Ray, <i>Applied Photographic Optics</i>, 3rd ed., Focal Press, 2002（曝光、景深）。', 'M. K. Masten, “Inertially Stabilized Platforms for Optical Imaging Systems,” <i>IEEE Control Systems Magazine</i>, 28(1), 2008.', 'ISO 2720:1974（曝光值 EV 的定義）。']);
const prevBox = lbl => chart('cv-prev', 150, lbl);
const STEPS = [
  { t: '焦距與視角', html: () => step3({
    take: '焦距越短，拍到的範圍越寬；焦距越長，範圍越窄，遠處的東西看起來越大。',
    p: `${P('lens', '鏡頭', '#7fb8e6')}把前方的景物縮小，投影在後面的${P('sensor', '感光元件', '#2f9e44')}上。鏡頭到感光元件的距離叫<b>焦距</b>（focal length）。藍色的${P('frust', '視野錐', '#1c7ed6')}是相機拍得到的範圍，前方有一間${P('house', '房子', '#c0533a')}。感光元件放大三倍畫，灰框是全片幅。`,
    todo: [{ do: '焦距拉長到 36 mm', see: '左右視角從 73° 縮小到 21°，房子占滿畫面。' }, { do: '元件換成「全片幅」', see: '同一顆鏡頭，視角增加到 53°，房子又變小。' }, { do: '焦距縮短到 9 mm', see: '視角增加到 127°，房子只剩一小塊。' }],
    top: true, out: res([['r-hfov', '左右視角'], ['r-eq', '等效焦距']]) + prevBox('相機預覽畫面'),
    act: ctl('c-f', '焦距', 2, 50, 0.5) + `<div class="ctl"><label>元件大小</label>${seg('c-sens', Object.entries(SENS).map(([k, v]) => [k, v[0]]), ss.sens)}</div>`,
    why: ['視角由哪兩個長度決定', '光線通過鏡頭中心以後直線前進，落在感光元件的邊緣。元件的寬度和焦距形成一個三角形，焦距越長，三角形越尖，視角就越小。元件越寬，同樣的焦距能接到更斜的光線，視角就變大。為了比較不同的相機，廠商會換算成全片幅的等效焦距，空拍機常見的是 24 mm 左右。'],
    calc: fx('θ = 2 atan(w ÷ 2f)，f<sub>等效</sub> = f × 43.3 ÷ d', 'c-fov') + res([['r-vfov', '上下視角'], ['r-cov', '100 公尺高拍到的寬度'], ['r-gsd', '一個像素代表地面']]) + gloss([['w、d', '感光元件的寬度和對角線（mm）。'], ['等效焦距', '換算成底片相機時，看起來一樣寬的焦距，方便互相比較。']]),
    notes: list(['空拍機常見一吋元件配 9 mm 鏡頭，等效約 24 mm（估計值）。', '3D 裡相機後面的綠色方塊是感光元件，放大三倍畫。']), src: REFS }) },
  { t: '果凍效應', html: () => step3({
    take: '滾動快門一列一列讀出畫面，讀取途中相機在振動，直線就會被拍成波浪。',
    p: `前方發亮的${P('scan', '橫線', '#2f9e44')}是正在讀取的那一列，從上往下掃，讀完一張要十幾毫秒，這叫<b>滾動快門</b>（rolling shutter）。馬達的振動經過${P('plate', '碳板', '#4d5763')}傳到${P('cam', '相機', '#3a424c')}，每一列拍到的位置都差一點。${P('balls', '減震球', '#7048e8')}可以擋住一部分振動。`,
    todo: [{ do: '振動頻率加到 200 Hz', see: '一張畫面裡抖 4 次，電線桿的波浪變密。' }, { do: '快門換成「全域」', see: '每一列同時曝光，電線桿變直，整張仍然會晃。' }, { do: '快門換回「滾動」，裝上減震球', see: '波浪的數目不變，偏移從 6% 降到 1.2%。' }],
    top: true, out: res([['r-cyc', '一張裡抖幾次'], ['r-amp', '最大偏移']]) + prevBox('果凍效應預覽'),
    act: ctl('c-vf', '振動頻率', 20, 250, 5) + `<div class="ctl"><label>快門</label>${seg('c-shut', [['roll', '滾動'], ['glob', '全域']], ss.shut)}</div>` + `<div class="ctl"><label>減震球</label>${seg('c-damp', [[0, '無'], [1, '有']], ss.damp)}</div>`,
    why: ['波浪的數目由什麼決定', '讀完一張需要 20 ms，相機每秒振動 200 次，讀取期間就來回 4 次，所以畫面上有 4 個波。頻率越高，或讀取越慢，波就越密。減震球減少振動的幅度，波浪變淺。換掉缺角的螺旋槳、做好平衡，可以從源頭減少振動，通常最有效。'],
    calc: ctl('c-tr', '讀完一張要', 2, 33, 1) + fx('每列差 = T ÷ 列數，波浪數 = f × T', 'c-rs') + res([['r-row', '每一列差']]) + gloss([['T', '讀完一張的時間。'], ['f', '振動頻率，多半來自馬達和槳。']]),
    notes: list(['換掉缺角的槳、把槳校平衡，從源頭減少振動最有效。', '全域快門的畫面還是會晃，只是直線不會彎。', '3D 的掃描線和抖動都放慢、放大過。']), src: REFS }) },
  { t: '曝光：快門、光圈、ISO', html: () => step3({
    take: '快門、光圈和 ISO 都能調整亮度，但是各有副作用。一項減少兩格，另一項就要增加兩格。',
    p: `光從${P('lens', '鏡頭', '#7fb8e6')}進來，通過${P('iris', '光圈', '#5b6573')}（aperture）中間的開口，照到${P('sensor', '感光元件', '#2f9e44')}。快門決定照多久，光圈決定開口多大，ISO 決定訊號放大幾倍。亮度變成兩倍或一半，叫一格（stop）。黃色${P('light', '光束', '#e0a21c')}越濃，表示越亮。`,
    todo: [{ do: '快門調快到 1/2000 秒', see: '光只剩四分之一，畫面暗了兩格。' }, { do: 'ISO 調到 400', see: '訊號放大 4 倍，亮度剛好，畫面多了雜點。' }, { do: '光圈開到 f/1.8', see: '開口變大，亮了 2.3 格，背景也變模糊。' }],
    top: true, out: res([['r-ev', '比正確亮度'], ['r-blur', '車子的殘影']]) + prevBox('曝光預覽'),
    act: ctl('c-t', '快門', 0, T_OPTS.length - 1, 1) + ctl('c-N', '光圈', 0, N_OPTS.length - 1, 1) + ctl('c-iso', 'ISO', 0, ISO_OPTS.length - 1, 1),
    why: ['三種調法各有什麼副作用', '快門開得久，車子在曝光期間會移動，拍起來就有殘影。光圈開得大，光線從更寬的角度進來，只有對焦的距離清楚，其他距離變模糊。ISO 只是把訊號放大，雜訊也一起放大。所以要先決定畫面不能犧牲什麼，再調整另外兩項。'],
    calc: fx('EV = log<sub>2</sub>(N² ÷ t) − log<sub>2</sub>(ISO ÷ 100)', 'c-ev') + res([['r-evset', '目前的 EV']]) + gloss([['N', '光圈的 f 值，數字小代表開口大。'], ['t', '快門時間（s）。'], ['EV', '曝光值，場景需要的和設定的一樣時，亮度剛好。']]),
    notes: list(['拍影片時，快門常設成每秒張數的兩倍，30 張就用 1/60 秒，動作看起來比較自然。太亮就在鏡頭前加一片減光鏡。', '場景取陰天戶外，EV 13（估計值）。', '空拍機的元件小，背景其實不太會模糊，預覽是誇大示意。']), src: REFS }) },
  { t: '三軸雲台', html: () => step3({
    take: '雲台量出相機歪了多少，三顆馬達立刻往反方向轉，相機就能保持水平。',
    p: `機身下方的<b>雲台</b>（gimbal）有三顆馬達，依序負責左右轉的${P('yaw', '偏航', '#5b6573')}、側傾的${P('roll', '滾轉', '#5b6573')}和上下的${P('pitch', '俯仰', '#5b6573')}。${P('imu', 'IMU', '#f08c00')} 裝在${P('cam', '相機', '#3a424c')}上，量相機的角度。${P('body', '機身', '#4d5763')}被陣風吹歪時，馬達就反向轉回來。`,
    todo: [{ do: '把「穩定」關掉', see: '相機跟著機身一起斜 15°，兩條線幾乎重疊。' }, { do: '再打開', see: '相機回到水平，橘線貼近 0°，灰線照樣晃動。' }, { do: '剛性降到 1', see: '馬達反應太慢，橘線開始跟著陣風晃。' }],
    top: true, out: res([['r-cerr', '相機平均歪了'], ['r-motor', '俯仰馬達轉了']]) + chart('cv-gim', 140, '機身與相機的角度') + legend([['#868e96', '機身'], ['#d9480f', '相機']]),
    act: ctl('c-bp', '機身前後斜', -30, 30, 1) + ctl('c-kp', '剛性', 1, 12, 0.5) + `<div class="ctl"><label>穩定</label>${seg('c-gon', [[1, '開'], [0, '關']], ss.gon)}</div>`,
    why: ['感測器為什麼裝在相機上', `裝在相機上，量到的就是最後的結果，還差多少就修多少，不必知道機身怎麼晃。這和<a class="lk" href="#control" data-goto="control:3">飛行控制</a>的方法相同，都是量誤差、再反向出力。剛性越高，同樣的誤差出力越大，修得越快。雲台重又怕撞，所以 FPV 機通常不裝。`],
    calc: `<div class="ctl"><label>陣風</label>${seg('c-gust', [[1, '有'], [0, '無']], ss.gust)}</div>` + list(['τ = K<sub>p</sub> e + K<sub>d</sub> ė（馬達的力 = 剛性 × 歪多少 + 阻尼 × 變化多快）']) + res([['r-bw', '反應速度']]) + gloss([['e', '想要的角度減掉相機現在的角度。'], ['K<sub>p</sub>', '剛性：歪一點就出多少力。'], ['K<sub>d</sub>', '阻尼：動得快時先拉住，免得來回晃。']]),
    notes: list(['修正的方法和<a class="lk" href="#control" data-goto="control:3">飛行控制</a>一樣。', '左右轉頭那一軸，通常設成慢慢跟著機頭轉，只濾掉快的晃動。', '剛性太高，真的雲台會發出高頻抖動，這裡沒有模擬。']), src: REFS }) },
  { t: 'FPV 相機與空拍相機', html: () => step3({
    take: 'FPV 相機要讓飛手馬上看到前方，延遲必須短。空拍相機重視畫質，可以晚一點看到。',
    p: `${P('fpv', 'FPV 相機', '#e03131')}鎖在機頭，隨著${P('body', '機身', '#4d5763')}一起傾斜，所以安裝時先往上仰。${P('cam', '空拍相機', '#1c7ed6')}掛在雲台上，永遠保持水平。畫面從相機傳到螢幕需要的時間叫<b>延遲</b>（latency）。`,
    todo: [{ do: '機身低頭到 −25°', see: '低頭的角度和仰角抵銷，地平線回到畫面中央。' }, { do: '相機仰角降到 0°', see: '鏡頭朝向地面，前方幾乎看不到。' }, { do: '換成「空拍相機」', see: '畫面保持水平，延遲增加到 150 ms，期間飛了 3 m。' }],
    top: true, out: res([['r-lat', '延遲（估計值）'], ['r-move', '期間飛行距離']]) + prevBox('FPV 與空拍預覽'),
    act: ctl('c-lean', '機身低頭', -50, 20, 1) + ctl('c-tilt', '相機仰角', -10, 55, 1) + seg('c-cam', [['fpv', 'FPV 相機'], ['air', '空拍相機']], ss.cam),
    why: ['0.1 秒的延遲有多嚴重', '以每秒 20 m 飛行，FPV 的畫面晚 0.03 秒，飛機已經前進 0.6 m；晚 0.15 秒就是 3 m，看到樹才轉彎已經來不及。空拍機由飛控自己保持穩定，飛手只需要構圖，慢一點沒有關係，所以可以花時間壓縮出比較好的畫質。畫面怎麼傳回地面，見<a class="lk" href="#vtx" data-goto="vtx:0">圖傳</a>。'],
    calc: chart('cv-lat', 120, '延遲比較'),
    notes: '<table class="steps"><tr><th></th><th>FPV 相機</th><th>空拍相機</th></tr><tr><td>延遲</td><td>約 20–40 ms</td><td>約 100–200 ms</td></tr><tr><td>畫質</td><td>480 線到 1080p</td><td>4K 以上</td></tr><tr><td>視野</td><td>約 100–150°</td><td>約 80°</td></tr><tr><td>裝法</td><td>鎖在機頭，往上仰</td><td>掛在三軸雲台</td></tr></table>' + list(['表中的數字都是估計值。', '在<a class="lk" href="#drone" data-goto="drone:cam-main">無人機頁</a>可以自己調相機的仰角，起飛後看畫面怎麼變。', '畫面怎麼送回地面，見<a class="lk" href="#vtx" data-goto="vtx:0">圖傳</a>。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [12.6, -4.4, 0], d: [0.3, 0.3, 1], r: 22.5 },
  { t: [3.6, -3.4, 0], d: [0.3, 0.2, 1], r: 9.6 },
  { t: [2.0, -4.0, 0], d: [0.7, 0.4, 1], r: 10.6 },
  { t: [1.5, 0.4, 0], d: [0.32, 0.1, 1], r: 19 },
  { t: [4, 2, 0], d: [0.45, 0.3, 1], r: 21 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ss.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  K.lamp.fit(s.t, s.r);
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const LABELS = [
  () => [['鏡頭', wp(lensG, 0.6, 2.2, 0)], [`感光元件 ${SENS[ss.sens][0]}（放大 3 倍；灰框為全片幅）`, wp(camG, SX, -4.6, 0)], [`視野錐：水平 ${fmt(fov(ss.sens, ss.f).h / D2R)}°`, wp(frust, FR * 0.55, frust.userData.hh * 0.55 + 1.2, 0)]],
  () => [['讀出中的那一列', wp(frust.userData.scan, 0, 0, 0)], ['相機（振動放大）', wp(camG, 0.3, -2.3, 1.6)], ['減震球', wp(bodyG, 4.4, 2.5, 2.4)], ['機身碳板', wp(bodyG, 5.6, 4.5, 0)]],
  () => [[`光圈 f/${ss.N}`, wp(lensG, 1.4, 2.0, 0)], ['感光元件', wp(camG, SX, -4.4, 0)], ['鏡片', wp(lensG, 2.6, -2.0, 1)]],
  () => [['偏航馬達', wp(yawG, 2.9, -0.2, 0)], ['滾轉馬達', wp(rollG, -1.5, -2.1, 0)], ['俯仰馬達', wp(pitchG, 0.6, -2.2, 0.9)], ['IMU', wp(camG, 1.4, 2.4, -0.4)], ['機身', wp(bodyG, 0, 11.6, 0)], ['相機視線', wp(camG, 12, 0.9, 0)], ['水平', [13, horiz.position.y - 1.1, horiz.position.z]]],
  () => [['FPV 相機', wp(fpvG, 1.4, -2.6, 2)], ['空拍相機（雲台）', wp(camG, 0, -2.9, 0)]],
];

// ---------- 說明欄 ----------
function render() {
  const k = ss.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { update, id: 'camera', here: '相機與雲台', steps: STEPS.map(s => s.t), k, go, prev: ['frame', '機架', { step: 7 }] });
  bind([['c-f', 'f'], ['c-tr', 'tr'], ['c-vf', 'vf'], ['c-bp', 'bp'], ['c-br', 'br'], ['c-kp', 'kp']], ss, update);
  bindIdx('c-t', T_OPTS, 't', update); bindIdx('c-N', N_OPTS, 'N', update); bindIdx('c-iso', ISO_OPTS, 'iso', update);
  segBind('c-sens', ss, 'sens', update, false); segBind('c-shut', ss, 'shut', update, false); segBind('c-damp', ss, 'damp', update);
  segBind('c-gon', ss, 'gon', update); segBind('c-gust', ss, 'gust', update); segBind('c-cam', ss, 'cam', update, false);
  for (const [id, key] of [['c-lean', 'lean'], ['c-tilt', 'tilt']]) { const e = q(id); if (e) { e.value = HD[key]; e.addEventListener('input', () => { HD[key] = +e.value; update(); }); } }
  if (GD) GD.reset(); info.scrollTop = 0; update();
}
const START = { sens: 's1', f: 9, shut: 'roll', tr: 20, vf: 120, damp: 0, t: 500, iso: 100, N: 4, gon: 1, bp: 15, br: 0, kp: 6, gust: 1, cam: 'fpv' };   // 每一步都從這裡開始
function go(k) { ss.step = Math.max(0, Math.min(STEPS.length - 1, k)); Object.assign(ss, START); SIM.hist.length = 0; enterHands(); render(); goShot(); }

function update() {
  // 1 視角
  const F = fov(ss.sens, ss.f), [, sw, sh] = SENS[ss.sens], eq = ss.f * 43.27 / F.d, cov = 2 * 100 * Math.tan(F.h / 2);
  put('o-c-f', fmt(ss.f, 1) + ' mm');
  put('r-hfov', fmt(F.h / D2R, 1) + '°'); put('r-vfov', fmt(F.v / D2R, 1) + '°'); put('r-eq', fmt(eq, 0) + ' mm'); put('r-cov', fmt(cov, 0) + ' m'); put('r-gsd', fmt(cov / 5472 * 100, 2) + ' cm/px');
  put('c-fov', `θ<sub>H</sub> = 2 atan(${sw} ÷ (2 × ${fmt(ss.f, 1)})) = <b>${fmt(F.h / D2R, 1)}°</b>；f<sub>eq</sub> = ${fmt(ss.f, 1)} × 43.3 ÷ ${fmt(F.d, 1)} = <b>${fmt(eq, 0)} mm</b>`);
  setFrustum(frust, F.h, F.v, ss.step === 1 || ss.step === 2 ? 6 : ss.step === 4 ? 26 : FR);
const LL = 0.7 + ss.f * 0.075; lens.scale.x = LL; glass.position.x = LL + 0.05; iris.position.x = Math.max(0.42, LL * 0.55); frust.position.x = 1.9 + LL;
  sensor.scale.set(1, sh * 0.3, sw * 0.3);   // 0.1 單位/mm × 3 倍；灰框是全片幅
  sensFrame.scale.set(1, 24 * 0.3, 36 * 0.3); 
  // 2 果凍
  put('o-c-tr', fmt(ss.tr) + ' ms'); put('o-c-vf', fmt(ss.vf) + ' Hz');
  const cyc = ss.shut === 'roll' ? ss.vf * ss.tr / 1000 : 0;
  put('r-cyc', fmt(cyc, 2) + ' 次', cyc >= 1); put('r-amp', (ss.damp ? '1.2' : '6') + '%（示意）'); put('r-row', fmt(ss.tr / 3000 * 1000, 1) + ' µs');
  put('c-rs', `波數 = ${fmt(ss.vf)} Hz × ${fmt(ss.tr)} ms = <b>${fmt(ss.vf * ss.tr / 1000, 2)}</b>${ss.shut === 'glob' ? '（全域快門：0）' : ''}`);
  // 3 曝光
  const ex = exposure(), blur = 20 * D2R * tSec() / F.h * 100;
  put('o-c-t', '1/' + ss.t + ' s'); put('o-c-N', 'f/' + ss.N); put('o-c-iso', 'ISO ' + ss.iso);
  put('r-ev', (ex.stops >= 0 ? '+' : '') + fmt(ex.stops, 1) + ' 格' + (Math.abs(ex.stops) < 0.6 ? '（剛好）' : ex.stops > 0 ? '（過亮）' : '（過暗）'), Math.abs(ex.stops) > 1.5);
  put('r-blur', fmt(blur, 1) + '% 畫面寬', blur > 1.5); put('r-evset', fmt(ex.evSet, 1));
  put('c-ev', `= log<sub>2</sub>(${ss.N}² × ${ss.t}) − log<sub>2</sub>(${ss.iso} ÷ 100) = <b>${fmt(ex.evSet, 1)}</b>；場景 EV ${EV_SCENE} → 偏差 <b>${fmt(ex.stops, 1)} 格</b>`);
  if (irisN !== ss.N) { irisN = ss.N; setIris(Math.max(0.1, 0.74 * 1.8 / ss.N)); }
  frust.userData.plane.material.opacity = ss.step === 2 ? Math.max(0.04, Math.min(0.7, 0.18 * Math.pow(2, ex.stops))) : 0.16;
  frust.userData.plane.material.color.set(ss.step === 2 ? '#ffd43b' : '#1c7ed6');
  sensFace.color.set(ss.step === 2 ? '#0a2411' : '#2f9e44'); if (ss.step === 2) { const b = Math.max(0, Math.min(1, (ex.stops + 4) / 8)); sensFace.color.lerp(new THREE.Color(b < 0.5 ? '#2f9e44' : '#f4fff2'), b < 0.5 ? b * 2 : 1); if (b >= 0.5) sensFace.color.set('#2f9e44').lerp(new THREE.Color('#f4fff2'), b * 2 - 1); }
  // 4 雲台
  put('o-c-bp', fmt(ss.bp) + '°'); put('o-c-br', fmt(ss.br) + '°'); put('o-c-kp', fmt(ss.kp, 1));
  put('o-c-lean', fmt(HD.lean) + '°'); put('o-c-tilt', fmt(HD.tilt) + '°');
  put('r-bw', fmt(Math.sqrt(ss.kp) * 1.2, 1) + ' Hz（示意）');
  // 5 比較
  setFrustum(frustFpv, 150 * D2R * 0.62, 110 * D2R * 0.62, 17);   // 150° 魚眼畫成透視錐時壓到約 93°（示意）
  const lat = ss.cam === 'fpv' ? 30 : 150;
  put('r-lat', `${lat} ms`); put('r-move', fmt(20 * lat / 1000, 1) + ' m', lat > 100);
  const cl = q('cv-lat'); if (cl && cl.offsetParent) { const c = prep(cl); if (c) { const { g, w, h, muted } = c, items = [['類比 FPV', 25, '#e03131'], ['數位 FPV', 32, '#f08c00'], ['空拍即時畫面', 150, '#1c7ed6']], L = 92, mx = 200;
    g.font = '12px "Noto Sans TC", sans-serif';
    items.forEach(([n, v, col], i) => { const y = 14 + i * 32; g.fillStyle = muted; g.textAlign = 'right'; g.fillText(n, L - 6, y + 12);
      g.fillStyle = col; g.globalAlpha = (ss.cam === 'fpv') === (i < 2) ? 1 : 0.35; g.fillRect(L, y, (w - L - 50) * v / mx, 16); g.globalAlpha = 1;
      g.fillStyle = muted; g.textAlign = 'left'; g.fillText(v + ' ms', L + (w - L - 50) * v / mx + 4, y + 12); }); } }
  preview();
}

// ---------- 直接用手操作 3D ----------
const G3 = droneGrab({ view: 'camera', renderer, scene, camera, controls, info, active }), X = () => new THREE.Vector3(1, 0, 0), Y = () => new THREE.Vector3(0, 1, 0), Z = () => new THREE.Vector3(0, 0, 1), at = (o, ...p) => () => new THREE.Vector3(...wp(o, ...p));
const HD = { cam: false, j: 0, bad: false, tilt: 25, lean: 0, fit: false, half: 0, ev: false }, SH = { y: 0, v: 0, hold: false, env: 0, scan: false, ph: 0, last: 0 };
const bb = new THREE.Box3(), houseFit = () => { bb.setFromObject(props.userData.house); const p = wp(frust), d = bb.min.x - p[0], a = Math.max(Math.abs(bb.max.y - p[1]), Math.abs(bb.min.y - p[1])) / d, k = a / Math.tan(fov(ss.sens, ss.f).v / 2); return k > 0.72 && k < 1.02; };   // 房子剛好裝滿畫面
const fitEnd = () => { const f = houseFit(); if (f && !HD.fit) G3.ok(props.userData.house); HD.fit = f; };
G3.add(0, { id: '拉鏡頭', kind: 'lin', objs: () => [lens, glass], at: at(glass, -0.1, 0.95, 0), arrowAt: at(glass, 0, 1.5, 0), dir: X, r: 0.9, move(d) { G3.slide('c-f', d / 0.075); }, end: fitEnd });
G3.add(0, { id: '拉大元件', kind: 'lin', objs: () => [sensor], at: () => { const p = wp(camG, SX, 0, 0); return new THREE.Vector3(p[0], p[1] + sensor.scale.y / 2 + 0.9, p[2]); }, dir: Y, r: 0.9, start() { HD.half = SENS[ss.sens][2] * 0.15; }, move(d) { HD.half = Math.max(0.4, Math.min(3.8, HD.half + d)); const k = Object.keys(SENS).reduce((a, b) => (Math.abs(SENS[b][2] * 0.15 - HD.half) < Math.abs(SENS[a][2] * 0.15 - HD.half) ? b : a)); if (k !== ss.sens) G3.pick('c-sens', k); }, end: fitEnd });
// 2 果凍：抓著相機抖、自己拉掃描線、按減震球
const scanP = proxy(box(1, 1, 1), frust), balls = proxy(PG.merge(...HOLES.map(([x, z]) => new THREE.CylinderGeometry(0.72, 0.72, 1.7, 16).toNonIndexed().translate(x, 2.45, z))), dampG);
function shake(dt) { if (!SH.hold) { const n = 4, h = dt / n, w = TAU * 3.2, z = ss.damp ? 0.32 : 0.035; for (let i = 0; i < n; i++) { SH.v += (-w * w * SH.y - 2 * z * w * SH.v) * h; SH.y += SH.v * h; } SH.env = Math.min(1, Math.hypot(SH.y, SH.v / w)); } else SH.env = Math.min(1, Math.abs(SH.y)); }
function handScan() { const cv = q('cv-prev'); if (!cv || !cv.offsetParent) return; const Hh = offs[2].height, W = offs[2].width, w = cv.clientWidth, dpr = W / w, g = cv.getContext('2d'), y0 = Math.floor(Math.min(SH.last, SH.ph) * Hh), y1 = Math.ceil(Math.max(SH.last, SH.ph) * Hh) + 1, n = y1 - y0, dir = SH.ph >= SH.last ? 1 : -1, t1 = tt, t0 = SH.t0;
  g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < n; i += 2) { const y = dir > 0 ? y0 + i : y1 - i - 2, t = t0 + (t1 - t0) * i / n, dx = (ss.damp ? 0.012 : 0.06) * W * Math.sin(t * TAU * ss.vf / 20) + SH.y * 0.09 * W; g.drawImage(offs[2], 0, y, W, 2, dx, y, W, 2); }
  SH.last = SH.ph; SH.t0 = t1; }
G3.add(1, { id: '拉掃描線', kind: 'lin', objs: () => [scanP], at: at(scanP), dir: () => Y().negate(), r: 0.8, start() { if (ss.shut !== 'roll') G3.pick('c-shut', 'roll'); const u = frust.userData; SH.ph = SH.last = Math.max(0, Math.min(1, (u.hh - u.scan.position.y) / 2 / u.hh)); SH.t0 = tt; SH.scan = true; }, move(d) { SH.ph = Math.max(0, Math.min(1, SH.ph + d / 2 / frust.userData.hh)); }, end() { SH.scan = false; pv = -2.5; } });
G3.add(1, { id: '按減震球', kind: 'press', objs: () => [balls], at: at(dampG, 2.4, 2.4, 2.4), dir: Y, start() { G3.pick('c-damp', ss.damp ? 0 : 1); } });
G3.add(1, { id: '拉相機抖', kind: 'lin', objs: () => [camG], at: at(camG, 0, 0, 1.8), arrowAt: at(camG, -2.6, 0, 1.8), dir: Y, r: 0.7, start() { SH.hold = true; }, move(d) { SH.y = Math.max(-1, Math.min(1, SH.y + d)); SH.v = 0; }, end() { SH.hold = false; } });
// 3 亮度：轉光圈環、把光往前拉（快門）、推感光元件（ISO）
const evEnd = () => { const k = Math.abs(exposure().stops) < 0.6; if (k && !HD.ev) G3.ok(camG); HD.ev = k; }, lightP = proxy(box(1, 1, 1), frust);
G3.add(2, { id: '轉光圈', kind: 'rot', objs: () => [lensG], at: at(lensG, 1.0, 0, 0), dir: X, r: 1.75, move(d) { G3.slide('c-N', d / 0.42); }, end: evEnd });
G3.add(2, { id: '推元件', kind: 'lin', objs: () => [sensor], at: () => { const p = wp(camG, SX, 0, 0); return new THREE.Vector3(p[0], p[1] + sensor.scale.y / 2 + 0.7, p[2]); }, dir: Y, r: 0.8, move(d) { G3.slide('c-iso', d * 1.6); }, end: evEnd });
G3.add(2, { id: '拉光', kind: 'lin', objs: () => [lightP], glow: () => [lightP], at: at(lightP), dir: X, r: 0.8, move(d) { G3.slide('c-t', -d * 1.4); }, end: evEnd });
// 4 雲台：扳機身、扳相機、按 IMU
G3.add(3, { id: '按 IMU', kind: 'press', objs: () => [imuChip], at: at(imuChip), pad: 0.55, dir: Y, start() { G3.pick('c-gon', ss.gon ? 0 : 1); } });
G3.add(3, { id: '扳相機', kind: 'rot', objs: () => [camG], at: at(camG), dir: Z, r: 2.6, arrow: false, start() { HD.cam = true; HD.j = SIM.joint[2]; }, move(d) { HD.j = Math.max(-1.4, Math.min(1.4, HD.j + d)); }, end() { HD.cam = false; } });
for (const id of Object.keys(RQ.props)) { const s = () => Math.sign(wp(RQ.props[id])[2]) || 1; G3.add(3, { id: '扳 ' + id, kind: 'lin', objs: () => [RQ.props[id]], at: at(RQ.props[id]), dir: Y, r: 0.9, arrow: false, move(d) { G3.slide('c-br', -s() * d * 6); } }); }
G3.add(3, { id: '扳機身', kind: 'rot', objs: () => [RQ.root], at: at(bodyG, 0, 4, 0), dir: Z, r: 6, move(d) { G3.slide('c-bp', d / D2R); } });
// 5 FPV：扳相機仰角、讓機身低頭，看畫面裡的地平線
const lvl = () => { if (Math.abs(HD.tilt + HD.lean) < 4 && HD.lean < -8 && ss.cam === 'fpv') G3.ok(RQ.cam); }, fpvP = proxy(new THREE.SphereGeometry(2.1, 16, 12), fpvG);
G3.add(4, { id: '扳 FPV 相機', kind: 'rot', objs: () => [fpvP], glow: () => [RQ.cam], at: at(fpvG), dir: Z, r: 2.2, start() { if (ss.cam !== 'fpv') G3.pick('c-cam', 'fpv'); }, move(d) { HD.tilt = Math.max(-10, Math.min(55, HD.tilt + d / D2R)); }, end: lvl });
G3.add(4, { id: '按空拍相機', kind: 'press', objs: () => [camG], at: at(camG), dir: Y, start() { if (ss.cam !== 'air') G3.pick('c-cam', 'air'); } });
G3.add(4, { id: '壓低機頭', kind: 'rot', objs: () => [RQ.root], at: at(bodyG, -3, 4, 0), dir: Z, r: 5, move(d) { HD.lean = Math.max(-50, Math.min(20, HD.lean + d / D2R)); }, end: lvl });
function enterHands() { Object.assign(HD, { cam: false, bad: false, tilt: 25, lean: 0, fit: houseFit(), ev: Math.abs(exposure().stops) < 0.6 }); Object.assign(SH, { y: 0, v: 0, hold: false, env: 0, scan: false }); G3.enter(ss.step); }

// ---------- 每格動畫 ----------
let tt = 0;
const qBody = new THREE.Quaternion(), qInv = new THREE.Quaternion(), eTmp = new THREE.Euler();
function gimbalStep(dt) {
  // 機身姿態：目標 + 陣風（兩個正弦疊加）
  SIM.t += dt; const g = ss.gust ? 1 : 0;
  const bp = (ss.bp + g * (5 * Math.sin(SIM.t * 2.3) + 3 * Math.sin(SIM.t * 5.7 + 1))) * D2R, br = (ss.br + g * (4 * Math.sin(SIM.t * 1.7 + 2) + 2 * Math.sin(SIM.t * 6.1))) * D2R;
  SIM.body.set(br, 0, bp, 'YXZ');   // x 滾轉、z 俯仰
  qBody.setFromEuler(SIM.body); qInv.copy(qBody).invert();
  eTmp.setFromQuaternion(qInv, 'YXZ');   // 要讓相機水平，馬達角度 = 機身姿態的反轉（分解成 yaw → roll → pitch）
  const ideal = ss.gon ? [eTmp.y, eTmp.x, eTmp.z] : [0, 0, 0];
  const w = TAU * Math.sqrt(ss.kp) * 1.2, z = 0.7, n = 4, h = dt / n;
  for (let s = 0; s < n; s++) for (let i = 0; i < 3; i++) {
    const a = w * w * (ideal[i] - SIM.joint[i]) - 2 * z * w * SIM.jv[i];
    SIM.jv[i] += a * h; SIM.joint[i] += SIM.jv[i] * h;
  }
  if (HD.cam) { SIM.joint[2] = HD.j; SIM.jv[2] = 0; }
  bodyG.rotation.copy(SIM.body);
  yawG.rotation.y = SIM.joint[0]; rollG.rotation.x = SIM.joint[1]; pitchG.rotation.z = SIM.joint[2];
  // 相機在世界座標的俯仰角
  const qc = new THREE.Quaternion(); camG.getWorldQuaternion(qc); const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(qc);
  const cp = Math.asin(Math.max(-1, Math.min(1, fwd.y))) / D2R;
  SIM.hist.push([SIM.t, bp / D2R, cp]); while (SIM.hist.length && SIM.hist[0][0] < SIM.t - 6) SIM.hist.shift();
}
let gimT = 0;
function tick(dt) {
  const k = reduceMotion ? 0.3 : 1; tt += dt * k;
  const st = ss.step;
  const whole = st >= 3; RQ.root.visible = whole; stub.visible = !whole; if (whole && !reduceMotion) for (const [id, p] of Object.entries(RQ.props)) p.rotation.y += SPIN[id] * dt * 9;
  frustFpv.visible = st === 4 && ss.cam === 'fpv'; frust.visible = st !== 3 && !(st === 4 && ss.cam === 'fpv');
  sensor.visible = sensFrame.visible = sensLink.visible = st === 0 || st === 2;
  aimLine.visible = horiz.visible = st === 3; if (st === 3) { const p = new THREE.Vector3(); camG.getWorldPosition(p); horiz.position.copy(p); } props.visible = st === 0;
  frust.userData.scan.visible = st === 1;
  if (st === 3) gimbalStep(dt * k);
  else { const ln = st === 4 ? HD.lean * D2R : 0; bodyG.rotation.set(0, 0, ln); yawG.rotation.set(0, 0, 0); rollG.rotation.set(0, 0, 0); pitchG.rotation.set(0, 0, -ln); }
  fpvTilt.rotation.z = RQ.cam.rotation.x = HD.tilt * D2R; elOff = HD.tilt + HD.lean;
  // 果凍：相機振動（放慢、放大示意）＋掃描線
  if (st === 1) { const A = ss.damp ? 0.04 : 0.22; shake(dt); camG.position.y = SH.y + A * Math.sin(tt * TAU * ss.vf / 20); camG.position.z = -2.5 + A * 0.6 * Math.cos(tt * TAU * ss.vf / 27);
    const u = frust.userData, ph = SH.scan ? SH.ph : ss.shut === 'roll' ? (tt * 0.5) % 1 : 0.5;
    u.scan.position.y = u.hh - ph * 2 * u.hh; u.scan.scale.y = ss.shut === 'roll' ? Math.max(0.2, u.hh * 0.05) : 2 * u.hh; u.scan.material.opacity = ss.shut === 'roll' ? 0.85 : 0.25 + 0.2 * Math.sin(tt * 6); }
  else { camG.position.set(0, 0, -2.5); }
  scanP.position.copy(frust.userData.scan.position); scanP.scale.set(0.5, Math.max(1.1, frust.userData.scan.scale.y), frust.userData.scan.scale.x); if (st === 1 && SH.scan) handScan(); lightP.visible = st === 2; scanP.visible = st === 1; frP.scale.set(frust.userData.L, frust.userData.hh, frust.userData.hw); frP.visible = st === 0; if (st === 2) { const u = frust.userData; lightP.position.set(u.L * 0.78, 0, 0); lightP.scale.set(u.L * 0.44, u.hh * 1.5, u.hw * 1.5); }
  jt = tt * 0.37;   // 預覽每次重畫都是「新拍的一張」，振動相位不同，果凍波形跟著變
  if (st === 3) { gimT += dt; if (gimT > 0.05) { gimT = 0; const cv = q('cv-gim');
      if (cv && cv.offsetParent && SIM.hist.length > 2) { const t1 = SIM.t, b = SIM.hist.map(p => [p[0] - t1 + 6, p[1]]), c = SIM.hist.map(p => [p[0] - t1 + 6, p[2]]);
        plot(cv, [{ pts: b, c: '#868e96', w: 1.6 }, { pts: c, c: '#d9480f', w: 2.2 }], { x0: 0, x1: 6, y0: -40, y1: 40, fy: v => v + '°', xl: '最近 6 秒' });
        const rec = SIM.hist.filter(p => p[0] > t1 - 2), rms = Math.sqrt(rec.reduce((s, p) => s + p[2] * p[2], 0) / rec.length); SIM.rms = rec.length > 20 && t1 - rec[0][0] > 1.2 ? rms : null;
        put('r-cerr', fmt(rms, 1) + '°', rms > 3); if (rms > 3) HD.bad = true; else if (HD.bad && rms < 2 && ss.gon) { HD.bad = false; G3.ok(camG); } put('r-motor', fmt(SIM.joint[2] / D2R, 1) + '°'); } } }
  else { pv += dt; if (pv > 0.1) { pv = 0; preview(); } }
}
let pv = 0, GD = null;

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('camera'); if (p && p.step != null) ss.step = Math.max(0, Math.min(STEPS.length - 1, p.step));
  go(ss.step); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
// ---------- 說明欄：零件、即時結果句、打勾 ----------
// 視野錐的實心形狀（看不見，點「視野錐」時發光）
const frP = proxy(new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1, true).rotateY(Math.PI / 4).rotateZ(Math.PI / 2).translate(0.5, 0, 0), frust); frP.raycast = () => {};
const near = (a, b, e) => Math.abs(a - b) <= e, irisP = proxy(new THREE.CylinderGeometry(0.86, 0.86, 0.06, 32).rotateZ(Math.PI / 2), iris); irisP.raycast = () => {};   // 光圈全開時葉片幾乎看不到，整片發光才找得到
const find = id => ({ lens: [lensG], sensor: [sensor], frust: [frP], house: [props.userData.house], scan: [scanP], plate: [stub], cam: [camG], balls: [balls], iris: [irisP], light: [lightP], yaw: [yawM], roll: [rollM], pitch: [pitchM], imu: [imuChip], body: [RQ.root], fpv: [RQ.cam] })[id];
GD = guide({ info, step: () => ss.step, find,
  say: [
    () => { const F = fov(ss.sens, ss.f); return `100 m 遠的地方，畫面左右涵蓋 <b>${fmt(200 * Math.tan(F.h / 2))} m</b>。`; },
    () => ss.shut === 'glob' ? '全部的列同時曝光，<b>直線不會彎</b>，畫面整張一起晃。' : `讀取的 ${fmt(ss.tr)} ms 裡，相機來回振動 <b>${fmt(ss.vf * ss.tr / 1000, 1)} 次</b>${ss.damp ? '，減震球讓幅度變小' : ''}。`,
    () => { const e = exposure().stops; return `${Math.abs(e) < 0.6 ? '<b>亮度剛好</b>' : e > 0 ? `<b>過亮 ${fmt(e, 1)} 格</b>` : `<b>過暗 ${fmt(-e, 1)} 格</b>`}${ss.iso >= 400 ? '，雜點明顯' : ''}${ss.N <= 2 ? '，背景模糊' : ''}${ss.t <= 30 ? '，車子有殘影' : ''}。`; },
    () => !ss.gon ? '馬達鎖住不動，<b>機身歪多少，相機就歪多少</b>。' : SIM.rms == null ? '馬達正在修正相機的角度。' : SIM.rms < 1.5 ? `機身斜了，相機平均只歪 <b>${fmt(SIM.rms, 1)}°</b>。` : ss.kp > 3 ? '馬達正在把相機拉回水平。' : `馬達修得太慢，相機平均歪了 <b>${fmt(SIM.rms, 1)}°</b>。`,
    () => { if (ss.cam === 'air') return '雲台讓鏡頭保持水平，<b>和機身的傾斜無關</b>。'; const a = HD.tilt + HD.lean; return `鏡頭${Math.abs(a) < 4 ? '<b>朝向正前方</b>，地平線在畫面中央' : a > 0 ? `往上 <b>${fmt(a)}°</b>，畫面大半是天空` : `往下 <b>${fmt(-a)}°</b>，畫面大半是地面`}。`; },
  ],
  done: [
    T => { if (ss.f >= 35) T.a = true; return [near(ss.f, 36, 1.5), ss.sens === 'ff' && ss.f >= 30, ss.sens === 'ff' && near(ss.f, 9, 1)]; },
    T => { if (ss.shut === 'glob') T.g = true; return [near(ss.vf, 200, 6), ss.shut === 'glob', T.g && ss.shut === 'roll' && !!ss.damp]; },
    () => [ss.t === 2000, ss.iso === 400 && ss.t === 2000, ss.N === 1.8],
    T => { if (!ss.gon && SIM.rms > 8) T.off = true; return [T.off, T.off && !!ss.gon && SIM.rms != null && SIM.rms < 3, !!ss.gon && ss.kp <= 1 && SIM.rms != null && SIM.rms > 1.5]; },
    () => [ss.cam === 'fpv' && near(HD.lean, -25, 3), ss.cam === 'fpv' && HD.lean < -15 && near(HD.tilt, 0, 3), ss.cam === 'air'],
  ] });
window.CAMERA_LAB = { ss, SIM, HD, camera, renderer, find };   // 測試用
takeLink(); if (!info.firstChild) { go(0); goShot(true); }
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt); GD.tick(dt); live(info, 'c-lean', Math.round(HD.lean)); live(info, 'c-tilt', Math.round(HD.tilt)); if (ss.step === 4 && HD.o !== HD.lean + HD.tilt * 99) { HD.o = HD.lean + HD.tilt * 99; update(); }
  if (tween) { const k = Math.min(1, (performance.now() - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  G3.tick(dt); controls.update(); renderer.render(scene, camera); drawLabels(LABELS[ss.step]());
});
