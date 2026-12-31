// 原理圖鑑｜無人機 2 螺旋槳原理：共用的 3D 舞台
// 七個步驟都用同一顆螺旋槳。換步驟時只移動攝影機、開關圖層（流管、粒子、剖面卡、槳盤負載、聲波、地面）。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import { droneKit } from './drone-kit.js?v=1500';
import { outrunner } from './motor-geo.js?v=1500';
import { lat as lathe } from './drone-scene.js?v=1500';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { propHand } from './prop-hand.js?v=1500';
import { limitZoom } from './zoom-limit.js?v=1500';

const TAU = Math.PI * 2, U = 10;              // 1 m = 10 場景單位
const COL = { acc: '#e2551b', ink: '#17202b', air: '#3f63c9', v: '#9a4fbf', lift: '#2f9e44', drag: '#e03131', muted: '#5b6573' };

// 4412 風格翼型座標：xc 0→1（前緣→後緣），回傳上下表面
function foil(n = 18) {
  const yt = t => 0.12 * 5 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4);
  const yc = t => t < 0.4 ? 0.04 / 0.16 * (0.8 * t - t * t) : 0.04 / 0.36 * (0.2 + 0.8 * t - t * t);
  const pts = [];
  for (let k = 0; k <= n; k++) { const t = 0.5 - 0.5 * Math.cos(Math.PI * k / n); pts.push([t, yc(t) + yt(t)]); }
  for (let k = n - 1; k >= 1; k--) { const t = 0.5 - 0.5 * Math.cos(Math.PI * k / n); pts.push([t, yc(t) - yt(t)]); }
  return pts;
}
const FOIL = foil();
// 剖面座標：u 沿弦（前緣在 +0.3c），v 垂直弦；繞徑向軸轉 β（前緣抬高）→ 世界 (z, y)
const secZY = (xc, yy, c, beta) => { const u = (0.3 - xc) * c, v = yy * c; return [u * Math.cos(beta) - v * Math.sin(beta), u * Math.sin(beta) + v * Math.cos(beta)]; };

export function createStage(canvas, api) {
  const { ps, phys } = api, stage = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.localClippingEnabled = true; renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const Kit = droneKit(renderer, scene, { c: [0, -0.4, 0], r: 2.6 }), { M } = Kit;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
  camera.position.set(6, 3, 8);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.12; controls.enablePan = false; limitZoom(controls, canvas);

  // ---------- 螺旋槳（依 D、P、B 生成，扭轉與弦長和 BEMT 一致） ----------
  const prop = new THREE.Group(); scene.add(prop);
  const bladeMat = new THREE.MeshStandardMaterial({ color: COL.acc, roughness: 0.36, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1);   // 第一片葉片：剖面步驟時在 r 處切開
  const hub = new THREE.Group(), bell = new THREE.Group(); scene.add(bell);
  // 槳轂：車出來的圓盤（中孔、上下凸緣）＋墊圈與自鎖螺帽；馬達：外轉子（motor-geo.js），2807 大小
  hub.add(M(lathe([[0.025, -0.05], [0.074, -0.05], [0.09, -0.036], [0.094, 0], [0.09, 0.03], [0.07, 0.042], [0.066, 0.036], [0.025, 0.036]], 0.004, 56), bladeMat), M(PG.alongY(PG.nut(0.05, 0.35)).translate(0, 0.037, 0), '#aab2bb'));
  { const o = outrunner(0.33, 0.15), S = new THREE.Group(), rot = new THREE.Group(); S.scale.setScalar(0.5); S.position.y = -0.135; bell.add(S); S.add(rot); bell.userData.rot = rot;
    rot.add(M(o.bell, '#4a525d'), M(PG.merge(...Array.from({ length: 14 }, (_, i) => o.magnet.clone().rotateY(i / 14 * TAU))), '#c3c9d1', false)); S.add(M(o.base.clone().translate(0, -0.2, 0), '#3a424c'), M(PG.merge(o.core), '#8d96a3', false), M(PG.merge(...Array.from({ length: 12 }, (_, i) => o.coil.clone().rotateY(i / 12 * TAU))), '#c47a3d', false));
    for (const L of o.leads) S.add(M(L.skin.clone().translate(0, -0.2, 0), '#23272c', false)); }
  let geoKey = '', R = 1, blades = [];
  function bladeGeo() {
    const Rm = ps.D * 0.0254 / 2, Rs = Rm * U, N = 40, P = FOIL.length, pos = [], idx = [], r0 = Math.min(0.12, 0.07 / Rs), rb = 0.24;
    // rr ≥ 0.24：翼型剖面（弦長、扭轉和 BEMT 相同）；往內慢慢變成厚的圓角根部，接進槳轂
    for (let i = 0; i <= N; i++) {
      const rr = r0 + (0.9985 - r0) * (1 - Math.pow(1 - i / N, 1.25)), r = Math.max(rr, 0.14) * Rm, w = Math.min(1, Math.max(0, (rr - r0) / (rb - r0))), k = w * w * (3 - 2 * w);
      let c = 1.35 * Rm * (0.20 - 0.10 * rr);
      if (rr > 0.9) c *= Math.sqrt(Math.max(0.012, 1 - ((rr - 0.9) / 0.1) ** 2));
      const beta = Math.atan(ps.P * 0.0254 / (TAU * r)) * (0.35 + 0.65 * k);
      FOIL.forEach(([xc, yy], j) => { const a = j / P * TAU, root = [0.03 * Math.cos(a) * 1.7, -0.006 - 0.03 * Math.sin(a - Math.PI)], [z, y] = secZY(xc, yy, c * U, beta), cr = Math.cos(beta), sr = Math.sin(beta), rz = root[0] * cr - root[1] * sr, ry = root[0] * sr + root[1] * cr; pos.push(rr * Rs, ry + (y - ry) * k, rz + (z - rz) * k); });
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < P; k++) { const a = i * P + k, b = i * P + (k + 1) % P, c2 = a + P, d = b + P; idx.push(a, c2, b, b, c2, d); }
    { const b0 = N * P, n = pos.length / 3; let y = 0, z = 0; for (let k = 0; k < P; k++) { y += pos[(b0 + k) * 3 + 1] / P; z += pos[(b0 + k) * 3 + 2] / P; } pos.push(0.9995 * Rs, y, z); for (let k = 0; k < P; k++) idx.push(b0 + k, n, b0 + (k + 1) % P); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function rebuild() {
    const key = ps.D + '|' + ps.P + '|' + ps.B; if (key === geoKey) return; geoKey = key;
    R = ps.D * 0.0254 / 2 * U;
    blades.forEach(b => { prop.remove(b); b.geometry.dispose(); b.children.forEach(c => c.geometry.dispose()); }); blades = [];
    const g = bladeGeo();
    for (let k = 0; k < ps.B; k++) { const m = M(k ? g : g.clone(), bladeMat, true, k ? {} : { planes: [clip] }); m.rotation.order = 'YXZ'; m.rotation.y = k * TAU / ps.B; prop.add(m); blades.push(m); }
    prop.add(hub);
    disk.scale.setScalar(R); ring.scale.setScalar(R); tipRing.scale.setScalar(R); trail.scale.setScalar(R);
    diskKey = '';
  }

  // ---------- 圖層 ----------
  // 動量：流管（旋轉曲面）＋粒子
  const tubeMat = new THREE.MeshBasicMaterial({ color: COL.air, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  tubeMat.onBeforeCompile = sh => {   // 玻璃感：正對視線處幾乎透明，邊緣較濃
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fN, fV;').replace('#include <project_vertex>', '#include <project_vertex>\nfN = normalMatrix * normal; fV = -mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 fN, fV;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 0.35 + 3.2 * pow(1.0 - abs(dot(normalize(fN), normalize(fV))), 2.2);\n#include <opaque_fragment>'); };
  const tubeEdge = new THREE.LineBasicMaterial({ color: COL.air, transparent: true, opacity: 0.6 });
  let tube = null, tubeLines = null, tubeKey = '', tubeHit = null;   // tubeHit：看不見的同形狀，說明欄點「氣柱」時發光用
  const hitMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, side: THREE.DoubleSide });
  const NP = 600, K = 9, pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 14, 0, TAU); g.fill(); return new THREE.CanvasTexture(c); })();
  const pMat = new THREE.PointsMaterial({ size: 0.045, map: dot, alphaTest: 0.3, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(pGeo, pMat); scene.add(points);
  const parts = Array.from({ length: NP }, () => ({ s: null, f: Math.sqrt(Math.random()), th: Math.random() * TAU, j: Math.random(), h: new Float32Array(K * 3), n: 0 }));
  // 軌跡：每顆粒子保留最近 K 個位置，畫成尾端漸淡的線
  // 每段是一片朝鏡頭的細帶，頭寬尾尖
  const NQ = NP * (K - 1), tPos = new Float32Array(NQ * 12), tCol = new Float32Array(NQ * 16), tIdx = new Uint16Array(NQ * 6); for (let i = 0; i < NQ; i++) tIdx.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i);
  const tGeo = new THREE.BufferGeometry(); tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 4)); tGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));
  const tMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
  const trails = new THREE.Mesh(tGeo, tMat); trails.frustumCulled = false; scene.add(trails);
  let hAcc = 0;
  // 剖面：r/R 圓環＋剖面卡（2D 畫布貼在 3D 平面上）
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.006, 6, 96), new THREE.MeshBasicMaterial({ color: COL.air })); ring.rotation.x = Math.PI / 2; scene.add(ring);
  const cardCv = document.createElement('canvas'); cardCv.width = 1024; cardCv.height = 700;
  const cardTex = new THREE.CanvasTexture(cardCv); cardTex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  card.rotation.y = Math.PI / 2; scene.add(card);
  // 槳盤負載：環狀色盤
  const disk = new THREE.Mesh(new THREE.RingGeometry(0.15, 1, 96, 30), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  disk.rotation.x = -Math.PI / 2; disk.position.y = -0.02; scene.add(disk);
  let diskKey = '';
  // 槳尖：軌跡圈＋聲波
  const tipRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 128), new THREE.MeshBasicMaterial({ color: COL.lift, transparent: true, opacity: 0.8 })); tipRing.rotation.x = Math.PI / 2; scene.add(tipRing);
  const trail = new THREE.Mesh(new THREE.RingGeometry(0.15, 1, 96, 1), new THREE.MeshBasicMaterial({ color: COL.acc, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })); trail.rotation.x = -Math.PI / 2; scene.add(trail);
  const circleGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, k) => new THREE.Vector3(Math.cos(k / 128 * TAU), 0, Math.sin(k / 128 * TAU))));
  const waves = Array.from({ length: 28 }, () => { const l = new THREE.Line(circleGeo, new THREE.LineBasicMaterial({ color: COL.air, transparent: true, opacity: 0 })); l.visible = false; scene.add(l); return { l, r: 0, a: 0 }; });
  let emit = 0;
  // 地面
  const ground = new THREE.Group();
  ground.add(M(lathe([[0, -0.14], [3.0, -0.14], [3.0, -0.03], [2.97, 0], [0, 0]], 0.01, 96), Kit.plastic('#8b929b', { roughness: 1, envMapIntensity: 0.4 })));   // 混凝土起降台：外圈黃線、中間 H
  { const p = [lathe([[2.58, 0], [2.7, 0], [2.7, 0.006], [2.58, 0.006]], 0, 96), lathe([[1.2, 0], [1.27, 0], [1.27, 0.006], [1.2, 0.006]], 0, 72)], bx = (w, d, x) => new THREE.BoxGeometry(w, 0.006, d).translate(x, 0.004, 0).toNonIndexed(); p.push(bx(0.16, 1.1, -0.36), bx(0.16, 1.1, 0.36), bx(0.6, 0.16, 0)); ground.add(M(PG.merge(...p), Kit.plastic('#c98a12', { roughness: 1, envMapIntensity: 0.3 }), false)); }
  ground.traverse(o => { o.renderOrder = -2; }); trails.renderOrder = points.renderOrder = 1;   // 淡入淡出會把起降台設成透明材質：先畫地面，氣流才不會被蓋掉
  scene.add(ground);
  // 箭頭（推力、誘導速度）
  const arrow = col => { const a = new THREE.Group(), mt = Kit.toon(col), sh = M(new THREE.CylinderGeometry(1, 1, 1, 20).translate(0, 0.5, 0).toNonIndexed(), mt, true, { shadow: false }), hd = M(lathe([[0, 0], [1, 0], [0, 1]], 0.03, 28), mt, true, { shadow: false }); a.add(sh, hd); scene.add(a);
    a.setDirection = d => a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); a.setLength = (l, h, w) => { const H = h * 1.35, W = w * 0.95; sh.scale.set(W * 0.36, Math.max(0.01, l - H * 0.95), W * 0.36); hd.scale.set(W, H, W); hd.position.y = Math.max(0.01, l - H); }; return a; };
  const aT = arrow(COL.acc), aVi = arrow(COL.v), aV2 = arrow(COL.v);

  // HTML 標籤
  const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
  const labels = {};
  const label = (key, cls = '') => labels[key] ||= (() => { const el = document.createElement('div'); el.className = 'slab ' + cls; labLayer.appendChild(el); return { el, pos: null, text: '' }; })();
  const setLabel = (key, pos, html, cls) => { const L = label(key, cls); L.pos = pos; if (L.text !== html) { L.el.innerHTML = html; L.text = html; } };

  // ---------- 鏡頭與圖層設定（每個步驟一組） ----------
  const SHOT = {
    0: { pos: [3.5, 1.45, 6.6], tgt: [0, -1.15, 0], spin: true }   /* 兩支紫色箭頭都要在畫面裡 */,
    1: { section: true, dist: 1, spin: false },
    2: { section: true, dist: 0.9, spin: false },
    3: { pos: [2.1, 2.7, 4.1], tgt: [0, -0.05, 0], spin: true },
    4: { pos: [0.001, 9, 1.6], tgt: [0, 0, 0], spin: true },
    5: { pos: [3.0, 1.3, 5.6], tgt: [0, -0.7, 0], spin: true },
  };
  const LAYERS = { // 0–1 目標可見度
    tube: [1, 0, 0, 0, 0, 0], parts: [1, 0, 0, 0, 0, 1], ring: [0, 0, 0, 0, 0, 0], card: [0, 1, 1, 0, 0, 0],
    disk: [0, 0, 0, 1, 0, 0], tip: [0, 0, 0, 0, 1, 0], ground: [0, 0, 0, 0, 0, 1], arrows: [1, 0, 0, 0, 0, 0.001], lift: [1, 0, 0, 0, 0, 1],
  };
  const vis = Object.fromEntries(Object.keys(LAYERS).map(k => [k, 0]));
  let tween = null, lastStep = -1, spinAng = 0, spinVel = 0, pitch = 0;
  // 剖面視角：鏡頭在 r 處、沿徑向往內看（前緣在畫面左邊），距離讓剖面卡剛好填滿
  function sectionView() {
    const rCut = ps.rr * R, c = 1.35 * (ps.D * 0.0254 / 2) * (0.20 - 0.10 * ps.rr) * U, t = Math.tan(camera.fov * Math.PI / 360);
    const d = Math.max(1.6 * c / t, 2.3 * c / (t * camera.aspect)) * SHOT[ps.step].dist;
    return { pos: [rCut + d, 0.15 * c, -0.25 * c], tgt: [rCut, 0.15 * c, -0.25 * c] };
  }
  function goShot(step, instant) {
    const s = SHOT[step], v = s.section ? sectionView() : s;
    const to = { p: new THREE.Vector3(...v.pos), t: new THREE.Vector3(...v.tgt) };
    // 鏡頭距離隨槳徑縮放（以 8 吋為基準）
    if (!s.section) { const k = R / 1.016; to.p.multiplyScalar(k); to.t.multiplyScalar(k); }
    if (instant) { camera.position.copy(to.p); controls.target.copy(to.t); tween = null; return; }
    tween = { p0: camera.position.clone(), t0: controls.target.clone(), ...to, k: 0 };
  }
  controls.addEventListener('start', () => { tween = null; });

  // ---------- 每個步驟要畫的東西 ----------
  const g2 = cardCv.getContext('2d');
  const wparts = Array.from({ length: 560 }, () => ({ x: -9.5 + Math.random() * 19, y: -6 + Math.random() * 12, age: 0, tr: [] }));
  function drawCard(st, mode) {
    const W = cardCv.width, H = cardCv.height, c = st.c * U; g2.clearRect(0, 0, W, H);
    const cw = card.scale.x, ch = card.scale.y, zc = card.position.z, yc0 = card.position.y;
    const X = (lx) => (lx / cw + 0.5) * W, Y = y => (0.5 - (y - yc0) / ch) * H;   // lx = −(z − zc)
    const toC = (z, y) => [X(-(z - zc)), Y(y)];
    const dark = document.documentElement.dataset.mode === 'dark';   // 深色模式：卡片底與文字跟著換
    COL.ink = dark ? '#e6e8ec' : '#17202b'; COL.muted = dark ? '#9aa4b1' : '#5b6573';
    g2.fillStyle = dark ? 'rgba(22,27,34,.9)' : 'rgba(251,250,247,.86)'; g2.beginPath(); g2.roundRect(4, 4, W - 8, H - 8, 28); g2.fill(); g2.strokeStyle = dark ? 'rgba(230,232,236,.14)' : 'rgba(28,32,38,.12)'; g2.lineWidth = 2; g2.stroke();
    const beta = st.beta, phi = st.phi;
    const ar = (x0, y0, x1, y1, col, wd, t, dx = 8, dy = -8) => { const L = Math.hypot(x1 - x0, y1 - y0); if (L < 3) return; const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hs = Math.min(26, L * 0.35);
      g2.strokeStyle = col; g2.fillStyle = col; g2.lineWidth = wd; g2.beginPath(); g2.moveTo(x0, y0); g2.lineTo(x1 - ux * hs * 0.7, y1 - uy * hs * 0.7); g2.stroke();
      g2.beginPath(); g2.moveTo(x1, y1); g2.lineTo(x1 - ux * hs - uy * hs * 0.45, y1 - uy * hs + ux * hs * 0.45); g2.lineTo(x1 - ux * hs + uy * hs * 0.45, y1 - uy * hs - ux * hs * 0.45); g2.closePath(); g2.fill();
      if (t) { g2.font = 'italic 700 34px "Times New Roman", serif'; g2.fillText(t, x1 + dx, y1 + dy); } };
    const txt = (t, x, y, col = COL.muted, size = 24, al = 'left') => { g2.fillStyle = col; g2.font = `${size}px "IBM Plex Mono", monospace`; g2.textAlign = al; g2.fillText(t, x, y); g2.textAlign = 'left'; };
    // 旋轉平面（水平虛線）
    g2.strokeStyle = dark ? 'rgba(154,164,177,.6)' : 'rgba(91,101,115,.6)'; g2.setLineDash([12, 10]); g2.lineWidth = 2; g2.beginPath(); g2.moveTo(0, Y(0)); g2.lineTo(W, Y(0)); g2.stroke(); g2.setLineDash([]);
    txt('旋轉平面', W - 24, Y(0) - 12, COL.muted, 22, 'right');
    const S = phys.ps.alpha * Math.PI / 180;
    if (mode === 'flow') {
      // Joukowski 位勢流：相對風固定在 φ（由速度三角形決定），改 α 等於把葉片轉到 φ + α（變距）
      const al = S, ch = phi + al, k = c / 4.1, mz = -0.2 * c * Math.cos(phi), my = -0.2 * c * Math.sin(phi);
      const f2c = (x, y) => { const lx = x * k * Math.cos(ch) + y * k * Math.sin(ch), yy = -x * k * Math.sin(ch) + y * k * Math.cos(ch); return toC(mz - lx, my + yy); };
      // 粒子存在「風座標」（x 沿相對風）：改 α 只轉翼型，粒子與遠方氣流方向不動
      const ca = Math.cos(al), sa = Math.sin(al), w2f = (x, y) => [x * ca - y * sa, x * sa + y * ca], w2c = (x, y) => f2c(...w2f(x, y));
      const stall = phys.ps.alpha > 14;
      g2.lineCap = 'round';
      for (const p of wparts) {
        for (let s = 0; s < 2; s++) {
          const [fx, fy] = w2f(p.x, p.y), v = phys.jvel({ x: fx, y: fy }, al); let u = v.u, vv = v.v;
          if (stall && fx > -0.6 && fy > 0 && fy < 0.35 + (fx + 0.6) * 0.35) { u = 0.1 + (Math.random() - 0.3) * 0.8; vv = (Math.random() - 0.5) * 1.0; }
          const uw = u * ca + vv * sa, vw = -u * sa + vv * ca;
          p.x += uw * 0.022; p.y += vw * 0.022; p.age++;
          if (p.x > 9.5 || Math.abs(p.y) > 6.5 || v.inside || p.age > 2000 || !isFinite(u)) { p.x = -9.5 - Math.random() * 0.6; p.y = -6 + Math.random() * 12; p.age = 0; p.tr = []; break; }
          p.sp = Math.hypot(u, vv);
        }
        p.tr.push([p.x, p.y]); if (p.tr.length > 16) p.tr.shift(); if (p.tr.length < 2) continue;
        const cp = 1 - (p.sp || 1) ** 2, kk = Math.max(0, Math.min(1, -cp / 2.2)), kb = Math.max(0, Math.min(1, cp));
        g2.strokeStyle = `rgba(${Math.round(110 + 116 * kk - 40 * kb)},${Math.round(130 - 45 * kk)},${Math.round(200 - 175 * kk + 40 * kb)},.8)`; g2.lineWidth = 3.2;
        g2.beginPath(); p.tr.forEach(([x, y], i) => { const [cx, cy] = w2c(x, y); i ? g2.lineTo(cx, cy) : g2.moveTo(cx, cy); }); g2.stroke();
      }
      g2.lineCap = 'butt';
      g2.beginPath(); phys.JFOIL.forEach((pt, i) => { const [cx, cy] = f2c(pt.x, pt.y); i ? g2.lineTo(cx, cy) : g2.moveTo(cx, cy); }); g2.closePath();
      g2.fillStyle = '#f2d2c2'; g2.fill();
      for (let i = 0; i < 120; i++) { const t = (i + 0.5) / 120 * TAU, zs = phys.jz({ x: phys.JK.mu.x + phys.JK.a * 1.03 * Math.cos(t), y: phys.JK.mu.y + phys.JK.a * 1.03 * Math.sin(t) }), v = phys.jvel(zs, al), sp = Math.min(3, Math.hypot(v.u, v.v)), cpv = 1 - sp * sp;
        const a0 = phys.JFOIL[i], a1 = phys.JFOIL[(i + 1) % 120], [x0, y0] = f2c(a0.x, a0.y), [x1, y1] = f2c(a1.x, a1.y);
        g2.strokeStyle = cpv < 0 ? `rgba(226,85,27,${Math.min(1, -cpv / 2)})` : `rgba(63,99,201,${Math.min(1, cpv)})`; g2.lineWidth = 9; g2.beginPath(); g2.moveTo(x0, y0); g2.lineTo(x1, y1); g2.stroke(); }
      g2.beginPath(); phys.JFOIL.forEach((pt, i) => { const [cx, cy] = f2c(pt.x, pt.y); i ? g2.lineTo(cx, cy) : g2.moveTo(cx, cy); }); g2.closePath(); g2.strokeStyle = COL.ink; g2.lineWidth = 2.5; g2.stroke();
      const { cl } = phys.airfoil(al), [lx, ly] = toC(mz, my), wx = Math.cos(phi), wy = Math.sin(phi);
      // 相對風（固定）與弦線；α 為兩者夾角
      for (let j = -1; j <= 1; j++) { const ox = W * 0.08 - wy * j * 60, oy = H * 0.3 + wx * j * 60; ar(ox, oy, ox + wx * 150, oy + wy * 150, COL.air, 4, j ? '' : 'U', 6, -10); }
      const [le0, le1] = f2c(-2.05, 0), [te0, te1] = f2c(2.05, 0), ux = (le0 - te0) / Math.hypot(le0 - te0, le1 - te1), uy = (le1 - te1) / Math.hypot(le0 - te0, le1 - te1);
      g2.setLineDash([10, 8]); g2.lineWidth = 2.5; g2.strokeStyle = COL.ink; g2.beginPath(); g2.moveTo(te0, te1); g2.lineTo(le0 + ux * 200, le1 + uy * 200); g2.stroke();
      g2.strokeStyle = COL.air; g2.beginPath(); g2.moveTo(le0, le1); g2.lineTo(le0 - wx * 200, le1 - wy * 200); g2.stroke(); g2.setLineDash([]);
      g2.strokeStyle = COL.lift; g2.lineWidth = 4; g2.beginPath(); g2.arc(le0, le1, 150, Math.PI + phi, Math.PI + ch, al < 0); g2.stroke();
      g2.fillStyle = COL.lift; g2.font = 'italic 700 32px "Times New Roman", serif'; const am = Math.PI + (phi + ch) / 2; g2.fillText('α', le0 + Math.cos(am) * 180 - 8, le1 + Math.sin(am) * 180 + 10);
      ar(lx, ly, lx + wy * Math.max(0, cl) * 150, ly - wx * Math.max(0, cl) * 150, COL.lift, 6, 'L');
      // 說明文字底下墊一層半透明底，避免壓在流線上看不清楚
      { const top = H - (stall ? 170 : 132); g2.fillStyle = dark ? 'rgba(17,21,27,.86)' : 'rgba(251,250,247,.9)'; g2.fillRect(0, top, W, H - top); }
      txt('翼面：橘 = 吸力（Cp < 0）、藍 = 壓力（Cp > 0）', 24, H - 24, COL.muted, 22);
      txt('遠方相對風方向不變；改 α 就是把葉片轉到不同角度', 24, H - 96, COL.ink, 24);
      txt('翼型前方氣流略往上偏：上洗（upwash），由升力的環量造成，α 越大越明顯', 24, H - 60, COL.muted, 22);
      if (stall) txt('失速：上表面氣流分離（flow separation）', 24, H - 132, COL.drag, 26);
      return;
    }
    // 葉素：剖面形狀＋相對風、升力、阻力、推力、角度
    g2.beginPath(); FOIL.forEach(([xc, yy], i) => { const [z, y] = secZY(xc, yy, c, beta), [cx, cy] = toC(z, y); i ? g2.lineTo(cx, cy) : g2.moveTo(cx, cy); }); g2.closePath();
    g2.fillStyle = '#f6c9b2'; g2.fill(); g2.strokeStyle = COL.acc; g2.lineWidth = 3; g2.stroke();
    const [le, lev] = secZY(0, 0, c, beta), [te, tev] = secZY(1, 0, c, beta), [lx0, ly0] = toC(le, lev), [lx1, ly1] = toC(te, tev);
    g2.strokeStyle = COL.ink; g2.setLineDash([8, 8]); g2.lineWidth = 2; g2.beginPath(); g2.moveTo(lx0 - (lx1 - lx0) * 0.5, ly0 - (ly1 - ly0) * 0.5); g2.lineTo(lx1, ly1); g2.stroke(); g2.setLineDash([]);
    // 相對風（左上 → 右下，角度 φ）
    const wx = Math.cos(phi), wy = Math.sin(phi), omr = 2 * Math.PI * ps.rpm / 60 * (st.r || 0.076), sc = W * 0.16 * Math.max(0.45, Math.min(1.5, omr / 57));
    for (let k = -1; k <= 1; k++) { const ox = lx0 - wx * sc * 1.25 - wy * k * 70, oy = ly0 - wy * sc * 1.25 + wx * k * 70; ar(ox, oy, ox + wx * sc * 0.75, oy + wy * sc * 0.75, 'rgba(63,99,201,.55)', 3); }
    // 速度三角形（右上角，vᵢ 放大 3 倍）
    // 12/11：三角形大小跟著這一段的 Ωr（轉速 × 半徑）縮放，調轉速時看得到三角形等比例變大、角度幾乎不變
    const tx = W - 330, ty = 112, L0 = 240 * Math.max(0.3, Math.min(1.25, omr / 104)), Vi = Math.tan(phi) * L0 * 3;
    txt('速度三角形（vᵢ ×3）', tx, ty - 56, COL.muted, 22);
    ar(tx, ty, tx + L0, ty, COL.air, 4, 'Ωr', -30, -14); ar(tx + L0, ty, tx + L0, ty + Vi, COL.v, 4, 'vᵢ', 10, 0); ar(tx, ty, tx + L0, ty + Vi, COL.ink, 4, 'U', -50, 30);
    // 力：升力 ⟂ U、阻力 ∥ U、推力（垂直）
    const [mx, my] = toC(...secZY(0.3, 0.04, c, beta)), kf = Math.max(0.12, Math.min(1.7, (omr / 57) ** 2)), Lm = Math.max(0, st.cl) * 170 * kf, Dm = st.cd * 1700 * kf, Tm = Math.max(0, st.cl * Math.cos(phi) - st.cd * Math.sin(phi)) * 170 * kf;   // 力 ∝ 掃過速度的平方
    ar(mx, my, mx + wy * Lm, my - wx * Lm, COL.lift, 6, 'dL');
    ar(mx, my, mx + wx * Dm, my + wy * Dm, COL.drag, 6, 'dD', 6, 30);
    ar(mx - 14, my, mx - 14, my - Tm, COL.acc, 4, 'dT', -60, 0);
    // 角度
    const arcAt = (r, a0, a1, col, t) => { g2.strokeStyle = col; g2.lineWidth = 4; g2.beginPath(); g2.arc(lx0, ly0, r, Math.PI + Math.min(a0, a1), Math.PI + Math.max(a0, a1)); g2.stroke();
      const am = Math.PI + (a0 + a1) / 2; g2.fillStyle = col; g2.font = 'italic 700 30px "Times New Roman", serif'; g2.fillText(t, lx0 + Math.cos(am) * (r + 26) - 8, ly0 + Math.sin(am) * (r + 26) + 10); };
    g2.strokeStyle = 'rgba(63,99,201,.7)'; g2.setLineDash([6, 8]); g2.lineWidth = 2; g2.beginPath(); g2.moveTo(lx0, ly0); g2.lineTo(lx0 - wx * W * 0.4, ly0 - wy * W * 0.4); g2.stroke(); g2.setLineDash([]);
    arcAt(W * 0.3, 0, beta, COL.acc, 'β'); arcAt(W * 0.23, 0, phi, COL.air, 'φ'); arcAt(W * 0.16, phi, beta, COL.lift, 'α');
    txt('葉片往左轉；空氣相對葉片從左上吹來', 24, H - 24, COL.muted, 22);
    txt(`在 r/R = ${ps.rr.toFixed(2)} 切開，從槳尖往軸心看`, 24, H - 60, COL.ink, 24);
  }
  function updateTube(vi) {
    const key = R.toFixed(3) + '|' + vi.toFixed(2); if (key === tubeKey) return; tubeKey = key;
    const Rm = R / U, rAt = x => Rm * Math.sqrt(vi / Math.max(vi * (1 + x / Math.sqrt(x * x + Rm * Rm)), vi * 0.04));
    const prof = []; for (let k = 0; k <= 60; k++) { const y = 2.4 * R - k / 60 * 8.4 * R, x = -y / U, r = Math.min(rAt(x) * U, 3.4 * R); prof.push(new THREE.Vector2(r, y)); }
    if (tube) { scene.remove(tube); tube.geometry.dispose(); scene.remove(tubeLines); tubeLines.geometry.dispose(); }
    tube = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), tubeMat); scene.add(tube); if (!tubeHit) { tubeHit = new THREE.Mesh(tube.geometry, hitMat); tubeHit.raycast = () => {}; tubeHit.castShadow = false; scene.add(tubeHit); } tubeHit.geometry = tube.geometry;
    const lp = []; for (const s of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) for (let k = 0; k < prof.length - 1; k++) { const a = prof[k], b = prof[k + 1]; lp.push(a.x * Math.cos(s), a.y, a.x * Math.sin(s), b.x * Math.cos(s), b.y, b.x * Math.sin(s)); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); tubeLines = new THREE.LineSegments(lg, tubeEdge); scene.add(tubeLines);
  }
  function updateParticles(dt, vi, groundOn) {
    const Rm = R / U, vAt = x => vi * (1 + x / Math.sqrt(x * x + Rm * Rm)), rAt = x => Rm * Math.sqrt(vi / Math.max(vAt(x), vi * 0.04));
    const top = -2.4 * Rm, bot = 6 * Rm, hG = ps.h * Rm, slow = (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1) * 0.06;
    const ca = new THREE.Color(COL.air), cb = new THREE.Color('#e2551b'), tmp = new THREE.Color();
    hAcc += dt; const shift = hAcc > 1 / 50; if (shift) hAcc = 0;
    parts.forEach((p, i) => {
      if (p.s === null || p.s > (groundOn ? hG + 4 * Rm : bot)) { p.s = top + Math.random() * (p.s === null ? bot - top : 0.3 * Rm); p.f = Math.sqrt(Math.random()); p.th = Math.random() * TAU; p.n = 0; }
      let x, r, v;
      if (groundOn && p.s > hG * 0.6) {
        // 接近地面：尾流轉向往外擴散
        const xs = hG * 0.6, extra = p.s - xs, rs = rAt(xs) * p.f;
        x = xs + Math.min(extra, hG * 0.36) * (1 - Math.exp(-extra / (0.3 * hG + 1e-6))); r = rs + extra * 1.2; v = vAt(xs) * (1 + extra / Rm * 0.2);
      } else { x = p.s; r = rAt(x) * p.f; v = vAt(x); }
      p.s += v * dt * slow * (0.85 + 0.3 * p.j);
      pPos[i * 3] = r * U * Math.cos(p.th); pPos[i * 3 + 1] = -x * U; pPos[i * 3 + 2] = r * U * Math.sin(p.th);
      tmp.copy(ca).lerp(cb, Math.min(1, v / (2 * vi))); pCol[i * 3] = tmp.r; pCol[i * 3 + 1] = tmp.g; pCol[i * 3 + 2] = tmp.b;
      const H = p.h; if (shift || !p.n) { H.copyWithin(3, 0, (K - 1) * 3); p.n = Math.min(K, p.n + 1); } H[0] = pPos[i * 3]; H[1] = pPos[i * 3 + 1]; H[2] = pPos[i * 3 + 2];
      const o = i * (K - 1);
      const cx = camera.position.x - H[0], cy = camera.position.y - H[1], cz = camera.position.z - H[2], W0 = 0.0042 * controls.target.distanceTo(camera.position) / 6 * 1.6;
      for (let k = 0; k < K - 1; k++) { const a = (o + k) * 12, c = (o + k) * 16, ok = k + 1 < p.n, b0 = k * 3, b1 = ok ? (k + 1) * 3 : b0;
        const dx = H[b1] - H[b0], dy = H[b1 + 1] - H[b0 + 1], dz = H[b1 + 2] - H[b0 + 2]; let nx = dy * cz - dz * cy, ny = dz * cx - dx * cz, nz = dx * cy - dy * cx; const nl = Math.hypot(nx, ny, nz) || 1, w0 = W0 * (1 - k / (K - 1)) / nl * 2, w1 = W0 * (1 - (k + 1) / (K - 1)) / nl * 2;
        tPos[a] = H[b0] + nx * w0; tPos[a + 1] = H[b0 + 1] + ny * w0; tPos[a + 2] = H[b0 + 2] + nz * w0; tPos[a + 3] = H[b0] - nx * w0; tPos[a + 4] = H[b0 + 1] - ny * w0; tPos[a + 5] = H[b0 + 2] - nz * w0;
        tPos[a + 6] = H[b1] - nx * w1; tPos[a + 7] = H[b1 + 1] - ny * w1; tPos[a + 8] = H[b1 + 2] - nz * w1; tPos[a + 9] = H[b1] + nx * w1; tPos[a + 10] = H[b1 + 1] + ny * w1; tPos[a + 11] = H[b1 + 2] + nz * w1;
        const a0 = (1 - k / (K - 1)) * 0.8, a1 = (1 - (k + 1) / (K - 1)) * 0.8; for (let j = 0; j < 4; j++) { tCol[c + 4 * j] = tmp.r; tCol[c + 4 * j + 1] = tmp.g; tCol[c + 4 * j + 2] = tmp.b; tCol[c + 4 * j + 3] = j < 2 ? a0 : a1; } }
    });
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
  }
  function updateDisk() {
    if (diskKey === geoKey) return; diskKey = geoKey;
    const b = phys.bemt({ D: ps.D, P: ps.P, B: ps.B, rpm: phys.hoverRpm({ D: ps.D, P: ps.P, B: ps.B }, phys.TH) }), mx = Math.max(...b.st.map(s => s.dT)) || 1;
    const pos = disk.geometry.attributes.position, cols = new Float32Array(pos.count * 3), c0 = new THREE.Color('#fbfaf7'), c1 = new THREE.Color(COL.acc), t = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const rr = Math.hypot(pos.getX(i), pos.getY(i)); let best = b.st[0]; for (const s of b.st) if (Math.abs(s.rr - rr) < Math.abs(best.rr - rr)) best = s;
      const k = Math.max(0, best.dT / mx); t.copy(c0).lerp(c1, k * k); cols.set([t.r, t.g, t.b], i * 3); }
    disk.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  // ---------- 主要更新 ----------
  const clock = new THREE.Clock(); let held = false, hvKey = '', hvRpm = 7000;
  const hand = propHand({ renderer, scene, camera, active: () => document.body.dataset.view === 'prop', ps, resync: () => api.resync(), W: { R: () => R, c: () => phys.sectionAt().c * U, blades: () => blades, hub, bell, ground, aT, hold: v => { held = v; } } });
  const fade = (key, obj, dt, base = 1) => { const tgt = LAYERS[key][ps.step]; vis[key] += (tgt - vis[key]) * Math.min(1, dt * 5); const v = vis[key]; [].concat(obj).forEach(o => { o.visible = v > 0.02; o.traverse?.(m => { if (m.material && 'opacity' in m.material) { m.material.transparent = true; m.material.opacity = (m.material.userData.base ??= m.material.opacity) * v * base; } }); }); return v; };
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); Kit.outlineMat.uniforms.res.value.set(w, h); }
  new ResizeObserver(resize).observe(canvas);

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    rebuild();
    if (ps.step !== lastStep) { goShot(ps.step, lastStep < 0); lastStep = ps.step; emit = 0; held = false; hand.reset(); }
    const S = SHOT[ps.step];
    if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
      camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
    controls.update();
    // 轉動：剖面步驟時把第一片葉片停在 +x
    if (ps.step === 3 && hvKey !== geoKey) { hvKey = geoKey; hvRpm = phys.hoverRpm({ D: ps.D, P: ps.P, B: ps.B }, phys.TH); }   // 第 4 步：每種槳都轉到推得動同樣重量的轉速
    const rpmVis = held ? 0 : Math.max(0.15, Math.min(2.5, (ps.step === 3 ? hvRpm : ps.rpm) / 6900));
    if (S.spin) { spinVel += (rpmVis * TAU * 0.9 - spinVel) * Math.min(1, dt * (held ? 14 : 3)); spinAng -= spinVel * dt; }
    else { const tgt = Math.round(spinAng / TAU) * TAU; spinAng += (tgt - spinAng) * Math.min(1, dt * 4); spinVel = 0; }
    prop.rotation.y = spinAng;
    // 翼型步驟：整片葉片繞徑向軸轉到 φ + α（相對風不變）
    { const st0 = ps.step === 2 ? phys.sectionAt() : null, tgt = st0 ? -(st0.phi + ps.alpha * Math.PI / 180 - st0.beta) : 0;
      pitch += (tgt - pitch) * Math.min(1, dt * 6); blades.forEach(b => { b.rotation.x = pitch; }); }
    // 剖面位置
    const st = phys.sectionAt();
    const rCut = ps.rr * R, c = st.c * U;
    clip.constant = S.section && vis.card > 0.05 ? rCut : 1e3; bell.userData.rot.rotation.y = spinAng;
    ring.scale.setScalar(rCut);
    card.scale.set(4.2 * c, 2.9 * c, 1); card.position.set(rCut + 0.002, 0.15 * c, -0.25 * c);
    if (S.section) { const v = sectionView();
      if (!tween && Math.abs(controls.target.x - v.tgt[0]) > 0.002) tween = { p0: camera.position.clone(), t0: controls.target.clone(), p: new THREE.Vector3(), t: new THREE.Vector3(), k: 0 };
      if (tween) { tween.p.set(...v.pos); tween.t.set(...v.tgt); } }
    // 圖層
    const vi = Math.sqrt(ps.T / (2 * 1.225 * Math.PI * (ps.D * 0.0254 / 2) ** 2));
    const tv = fade('tube', [], dt); if (tv > 0.02) updateTube(vi); if (tube) { tube.visible = tubeLines.visible = tubeHit.visible = tv > 0.02; tubeMat.opacity = 0.12 * tv; tubeEdge.opacity = 0.6 * tv; }
    const pv = fade('parts', [], dt); points.visible = trails.visible = pv > 0.02; pMat.opacity = 0.9 * pv; tMat.opacity = pv; if (points.visible) updateParticles(dt, vi, ps.step === 5);
    fade('ring', ring, dt); const cv = fade('card', card, dt); if (cv > 0.02) { drawCard(st, ps.step === 2 ? 'flow' : 'bet'); cardTex.needsUpdate = true; }
    const dv = fade('disk', disk, dt); if (dv > 0.02) updateDisk();
    const tipv = fade('tip', [tipRing, trail], dt);
    const gv = fade('ground', ground, dt); ground.position.y = -ps.h * R;
    const av = fade('arrows', [aVi, aV2], dt), lv = fade('lift', aT, dt);
    // 推力與速度箭頭
    if (lv > 0.02) { aT.position.set(0, 0.12 * R, 0); aT.setDirection(new THREE.Vector3(0, 1, 0)); aT.setLength(ps.step === 5 ? 1.2 / (1 - (1 / (4 * ps.h)) ** 2) : 0.4 + ps.T * 0.09, 0.18, 0.1); }   // 貼近地面時照同功率的推力比例變長
    if (av > 0.02) {
      aVi.position.set(1.25 * R, -0.05, 0); aVi.setDirection(new THREE.Vector3(0, -1, 0)); aVi.setLength(0.12 * vi, 0.16, 0.09);
      const yW = -2.95 * R; aV2.position.set(0.71 * R + 0.5, yW + 0.24 * vi, 0); aV2.setDirection(new THREE.Vector3(0, -1, 0)); aV2.setLength(0.24 * vi, 0.16, 0.09);
    }
    // 槳尖：顏色依馬赫數，聲波以槳葉通過頻率發射（慢動作）
    const n = ps.rpm / 60, M = Math.PI * ps.D * 0.0254 * n / 343;
    tipRing.material.color.set(M < 0.5 ? COL.lift : M < 0.7 ? '#f2b134' : COL.drag);
    if (tipv > 0.02) { emit += dt * Math.min(ps.B * n, 900) / 90; while (emit > 1) { emit -= 1; const w = waves.find(w => !w.l.visible) || waves[0]; w.r = R; w.a = 1; w.l.visible = true; } }
    waves.forEach(w => { if (!w.l.visible) return; w.r += dt * 2.2; w.a -= dt * 0.32; w.l.scale.setScalar(w.r); w.l.material.opacity = Math.max(0, w.a) * 0.6 * tipv; if (w.a <= 0 || tipv < 0.02) w.l.visible = false; });
    // 標籤
    Object.values(labels).forEach(L => { L.pos = null; });
    const k = R;
    if (av > 0.3) {
      setLabel('T', new THREE.Vector3(0.2, 0.12 * R + 0.5 + ps.T * 0.09, 0), `<b>T</b> ${ps.T.toFixed(1)} N`, 'acc');
      setLabel('vi', new THREE.Vector3(1.25 * R + 0.12, -0.12 * vi - 0.15, 0), `<b>v<sub>i</sub></b> ${vi.toFixed(1)} m/s`, 'v');
      setLabel('v2', new THREE.Vector3(0.71 * R + 0.62, -2.95 * R, 0), `<b>2v<sub>i</sub></b> ${(2 * vi).toFixed(1)} m/s`, 'v');
      setLabel('top', new THREE.Vector3(1.6 * R, 2.2 * R, 0), '上方空氣幾乎靜止，被慢慢吸進來');
      setLabel('A', new THREE.Vector3(-R, 0.25, 0), `槳盤面積 A = ${(Math.PI * (ps.D * 1.27) ** 2).toFixed(0)} cm²`);
    }
    if (dv > 0.3) { setLabel('dk', new THREE.Vector3(0, 0, R * 1.18), '顏色越深 = 這一圈推力越大'); setLabel('dk2', new THREE.Vector3(R * 0.95, 0, -R * 0.4), '槳尖損失'); }
    if (tipv > 0.3) setLabel('M', new THREE.Vector3(R * 1.12, 0, 0), `槳尖 M = ${M.toFixed(2)}`, M < 0.5 ? 'lift' : M < 0.7 ? 'warn' : 'drag');
    if (gv > 0.3) setLabel('h', new THREE.Vector3(R * 1.4, -ps.h * R / 2, 0), `離地 z = ${ps.h.toFixed(2)} R`);
    hand.tick(dt); renderer.render(scene, camera);
    const w = canvas.clientWidth, h = canvas.clientHeight, v3 = new THREE.Vector3();
    Object.values(labels).forEach(L => { if (!L.pos) { L.el.style.display = 'none'; return; } v3.copy(L.pos).project(camera);
      if (v3.z > 1) { L.el.style.display = 'none'; return; } L.el.style.display = ''; L.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * w}px, ${(-v3.y * 0.5 + 0.5) * h}px)`; });
    window.fixLabels && window.fixLabels(Object.values(labels).map(L => L.el), w, h);
  }
  // 還原視角
  const tools = document.createElement('div'); tools.className = 'stage-tools';
  const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
  rb.addEventListener('click', () => goShot(ps.step)); tools.appendChild(rb); stage.appendChild(tools);
  resize();
  return { frame, reset: () => goShot(ps.step), camera, renderer, hand,   // camera、renderer、hand 測試用
    find: id => ({ blades, blade: [blades[0]], hub: [hub], motor: [bell], thrust: [aT], vi: [aVi], v2: [aV2], tube: [tubeHit].filter(Boolean), ground: [ground] })[id] || hand.find(id) };
}
