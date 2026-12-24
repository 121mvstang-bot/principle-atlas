// 原理圖鑑｜陸上動力頁（曳引機、汽車）共用的「流體」外觀（mach-look.js 的第三種外觀 flow）：
// - 固體零件退成極淡的「線稿」（mach-look.js 的淡化材質：正面幾乎透明，只有輪廓邊緣淡淡的灰），這裡畫流體。
// - 管路：每種流體一種顏色的細圓管（半徑依實際管徑比例縮小，內部通道更細），兩端圓頭；管子上有柔和的光點沿流動方向移動，
//   較長的管段另有小箭頭標出方向。排氣從紅（熱）漸變到灰（冷）。同一種流體、同一種流速的管段合併成一個網格（繪製次數少）。
// - 流速跟引擎轉速（或泵的狀態）成正比；引擎熄火、播放暫停或「減少動態效果」時停住（光點、箭頭仍在，看得出方向）。
// - 液體（油底殼機油、變速箱齒輪油、水箱冷卻水、油箱柴油、空濾油杯）照容器內部的形狀畫，液面以上切平：
//   本體是淡淡的半透明（邊緣較濃），液面較不透明，外加一圈深色細線，看得出油位。容器形狀見下方 fillGeo（box、geo、prism、lathe、probe）。
// - 聚焦：滑過圖例或 3D 裡的流體，其他流體變淡、這一種整條路線亮起；點圖例的名稱「只看這一種」（再點一次取消）；點 3D 的流體選取時也一樣。
// - 站名標籤（油箱、噴油泵、水箱⋯）只在流體外觀顯示，取代一般的系統標籤；次要站名只在聚焦那種流體時出現。
// - 圖例放在 3D 畫面左側；手機是右上的「流體」鈕，點開成 3D 畫面底部的小面板（說明欄打開時也可用）。
//   圖例寫出目前流速依據的轉速；熄火時提示到 2.5 節起動（或直接按「起動」）。
// - 流體網格掛 userData.pid（js/data/mach-parts.js 的 fl_*），零件點選（mach-pick.js）優先點到流體，點不到才點淡化的實體零件。
// 定義（defs）由各模型提供：js/topics/tractor-flow.js、car-flow.js。座標是車身座標（掛在 root 底下）。
// 繪製順序：流體管（寫深度）→ 液體本體 → 液面與液面線 → 淡化零件（transparent、不寫深度，renderOrder 0），所以淡化零件不會把管子蓋成灰色，也不會互相 z-fighting。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as LOOK from './mach-look.js?v=1400';

const PULSE = 1.15;   // 光點間距（場景單位）
const RO = { tube: -6, tubeDim: -7, body: -4, top: -3 };   // renderOrder（淡化零件是 0）

// 管子的材質：顏色 cA → cB（uv.y 0 → 1，排氣由熱變冷）；圓管明暗（中間亮、邊緣稍暗）；uv.x 是沿管長（場景單位），光點 = fract((uv.x − off) ÷ 間距)，
// 前緣清楚、尾巴柔和（彗星狀，頭在前）。dim：其他流體被聚焦時變淡、去飽和；hi：被聚焦時略亮
// 12/04 F3：gate（0–1）＝這一段現在有沒有在流（例：進氣道只在該缸進氣門打開時亮、光點才走；關著時退淡）；
// gb、gk：顏色位置 = gb + gk × uv.y（冷卻水依水溫重新對應，熄火時 gk 0＝整圈同色）；cM：有給就是三段色（冷 → 中 → 熱）
function tubeMat(cA, cB, cM) {
  return new THREE.ShaderMaterial({
    uniforms: { cA: { value: new THREE.Color(cA) }, cB: { value: new THREE.Color(cB || cA) }, cM: { value: new THREE.Color(cM || '#000') }, m3: { value: cM ? 1 : 0 }, gate: { value: 1 }, gb: { value: 0 }, gk: { value: 1 },
      off: { value: 0 }, sp: { value: PULSE }, amp: { value: 0.5 }, dim: { value: 0 }, hi: { value: 0 }, bg: { value: new THREE.Color('#ffffff') } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 cA, cB, cM, bg; uniform float off, sp, amp, dim, hi, gate, gb, gk, m3; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float nv = abs(dot(normalize(vN), normalize(vV)));
        float t = clamp(gb + gk * vUv.y, 0.0, 1.0);
        vec3 base = m3 > 0.5 ? (t < 0.5 ? mix(cA, cM, t * 2.0) : mix(cM, cB, t * 2.0 - 1.0)) : mix(cA, cB, t);
        // 12/11 使用者：要看起來像液體。改成「有光澤的液柱」：中心較深、邊緣暗（體積感）、一道鏡面高光，
        // 沿流動方向是一條條拉長、扭動的亮帶（像液體裡的流紋），取代原本一顆顆的光點（方向仍看得出來）
        vec3 N = normalize(vN), V = normalize(vV), Lt = normalize(vec3(0.35, 0.85, 0.45));
        vec3 col = base * (0.66 + 0.42 * nv);
        col = mix(col, base * 0.38, pow(1.0 - nv, 2.4) * 0.65);
        float spec = pow(max(dot(N, normalize(Lt + V)), 0.0), 48.0);
        float f = (vUv.x - off) / sp;
        float w = sin(6.2831853 * f + 1.6 * sin(6.2831853 * f * 0.37 + vUv.y * 3.0));
        float streak = smoothstep(0.35, 1.0, w) * (0.35 + 0.65 * nv);
        col = mix(col, min(base * 1.45 + 0.12, vec3(1.0)), streak * amp * 0.75 * (0.15 + 0.85 * gate));
        col += vec3(spec) * (0.55 + 0.35 * gate);
        col = mix(mix(col, bg, 0.55), col, 0.3 + 0.7 * gate);
        col = mix(col, vec3(1.0), hi * 0.12 * nv);
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, mix(vec3(l), bg, 0.45), dim * 0.75);
        gl_FragColor = vec4(col, 1.0 - dim * 0.7);
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
}
// 液體的材質：本體淡（邊緣較濃，看得出體積）、液面較濃且略亮
function fillMat(c, op, top) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(c) }, op: { value: op }, dim: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 c; uniform float op, dim; varying vec3 vN; varying vec3 vV;
      void main() {
        float nv = abs(dot(normalize(vN), normalize(vV))), f = pow(1.0 - nv, 2.0);
        vec3 N = normalize(vN), V = normalize(vV); float spec = pow(max(dot(N, normalize(normalize(vec3(0.35, 0.85, 0.45)) + V)), 0.0), 60.0);
        ${top ? 'vec3 col = mix(c, vec3(1.0), 0.12 + 0.12 * nv) + spec * 0.6; float a = op + 0.12;' : 'vec3 col = c * (0.7 + 0.25 * nv) + spec * 0.35; float a = op * (0.8 + 1.4 * f);'}   // 12/11：液體更濃、有鏡面反光
        gl_FragColor = vec4(col, min(0.9, a) * (1.0 - dim * 0.85));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

// 點列 → 平滑曲線（centripetal Catmull-Rom：轉角不打結）；已經是曲線就直接用
const toV = p => (p.isVector3 ? p : new THREE.Vector3(...p));
const curveOf = path => (path.getPointAt ? path : new THREE.CatmullRomCurve3(path.map(toV), false, 'centripetal'));
// 把 uv 全部設成同一個值（圓頭、箭頭：光點和顏色漸層照它在管上的位置）
function setUV(g, x, y) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, x, y); return g; }
const UP = new THREE.Vector3(0, 1, 0);
// 一段管子：圓管＋兩端圓頭＋方向箭頭（長管才有，最多 3 個）。uv.x = 沿長度（場景單位）、uv.y = 顏色漸層位置（g0 → g1）
function tubeGeo(path, r, { g0 = 0, g1 = 0, arrows = true } = {}) {
  const cv = curveOf(path), len = cv.getLength(), n = Math.max(8, Math.min(220, Math.round(len / 0.05)));
  const t = new THREE.TubeGeometry(cv, n, r, 10), uv = t.attributes.uv, out = [t];
  for (let i = 0; i < uv.count; i++) { const a = uv.getX(i); uv.setXY(i, a * len, g0 + (g1 - g0) * a); }
  for (const e of [0, 1]) { const p = cv.getPointAt(e); out.push(setUV(new THREE.SphereGeometry(r, 10, 6).translate(p.x, p.y, p.z), e * len, e ? g1 : g0)); }
  if (arrows && len >= 0.9) {
    const k = Math.min(3, Math.max(1, Math.round(len / 2.8))), rc = Math.max(r * 1.9, r + 0.022), h = rc * 2.3;
    for (let j = 0; j < k; j++) {
      const u = (j + 0.5) / k, p = cv.getPointAt(u), q = new THREE.Quaternion().setFromUnitVectors(UP, cv.getTangentAt(u).normalize());
      out.push(setUV(new THREE.ConeGeometry(rc, h, 14, 1).applyQuaternion(q).translate(p.x, p.y, p.z), u * len, g0 + (g1 - g0) * u));
    }
  }
  return out;
}

// ---------- 液體的形狀 ----------
// 多邊形（[u, y] 點列）只留 y ≤ level 的部分（Sutherland–Hodgman）
function clipY(pts, level) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = a[1] <= level, ib = b[1] <= level;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (level - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, level]); }
  }
  return out;
}
// 液面：level 以上的頂點壓到 level（凸形或沿射線星形的容器內部 ∩ y ≤ level）；頂面（全部頂點在 level 的三角形）另成液面幾何
function levelize(geo, level) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  const pa = g.attributes.position;
  if (level == null) { g.computeBoundingBox(); level = g.boundingBox.max.y; }
  for (let i = 0; i < pa.count; i++) if (pa.getY(i) > level) pa.setY(i, level);
  const body = [], top = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), E = 1e-4;
  for (let i = 0; i < pa.count; i += 3) {
    a.fromBufferAttribute(pa, i); b.fromBufferAttribute(pa, i + 1); c.fromBufferAttribute(pa, i + 2);
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length(); if (area < 1e-7) continue;   // 壓平後退化的三角形
    (Math.abs(a.y - level) < E && Math.abs(b.y - level) < E && Math.abs(c.y - level) < E ? top : body).push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  const mk = arr => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return q; };
  return { body: mk(body), top: top.length ? mk(top) : null };
}
// 往射線方向找容器內壁（probe）：沿 axis（'x' 或 'z'）取 n 個斷面，每個斷面從中心往 k 個方向打射線，第一個命中點往內縮 inset；
// 命中點高於液面時改用射線和液面的交點（斷面對中心是星形時正確）。打不到（開口）就用 rmax。中心要在液面下
function probeGeo(P, root, level) {
  const ms = (P.meshes() || []).filter(m => m && m.isMesh); if (!ms.length) return null;
  const n = P.n || 24, k = P.k || 36, ray = new THREE.Raycaster(), saved = [];
  for (const m of ms) if (m.material && !Array.isArray(m.material)) { saved.push([m.material, m.material.side]); m.material.side = THREE.DoubleSide; }   // 從殼內打到的是背面
  root.updateMatrixWorld(true); for (const m of ms) m.updateMatrixWorld(true);
  const toW = root.matrixWorld, toL = new THREE.Matrix4().copy(toW).invert(), rings = [], cs = [];
  const along = P.axis === 'z';
  for (let i = 0; i < n; i++) {
    const s = P.a + (P.b - P.a) * i / (n - 1), [cy, cw] = typeof P.c === 'function' ? P.c(s) : P.c;   // cw：另一個橫向座標（axis x 時是 z，axis z 時是 x）
    const C = along ? new THREE.Vector3(cw, cy, s) : new THREE.Vector3(s, cy, cw), ring = [];
    const o = C.clone().applyMatrix4(toW);
    for (let j = 0; j < k; j++) {
      const th = j / k * Math.PI * 2, d = along ? new THREE.Vector3(Math.cos(th), Math.sin(th), 0) : new THREE.Vector3(0, Math.sin(th), Math.cos(th));
      const dw = C.clone().add(d).applyMatrix4(toW).sub(o).normalize();
      ray.set(o, dw); ray.far = 1e4;
      const h = ray.intersectObjects(ms, false)[0];
      let r = P.rmax || 2;
      if (h) r = Math.min(r, h.point.clone().applyMatrix4(toL).distanceTo(C) - (P.inset ?? 0.04));
      r = Math.max(P.rmin ?? 0.02, r);
      if (level != null && d.y > 1e-6 && cy + d.y * r > level) r = (level - cy) / d.y;
      ring.push(C.clone().addScaledVector(d, r));
    }
    rings.push(ring); cs.push(C);
  }
  for (const [mat, side] of saved) mat.side = side;
  const pos = [], tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) { const a = rings[i][j], b = rings[i][(j + 1) % k], c = rings[i + 1][(j + 1) % k], d = rings[i + 1][j]; tri(a, b, c); tri(a, c, d); }
  for (const [i, f] of [[0, 1], [n - 1, -1]]) for (let j = 0; j < k; j++) { const a = rings[i][j], b = rings[i][(j + 1) % k]; f > 0 ? tri(cs[i], b, a) : tri(cs[i], a, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
// 液體幾何：box [x0, y0, z0, x1, y1, z1]、geo（現成幾何）、prism（{ pts: [[u, y]…], axis: 'z'|'x', span: [a, b] }：u 是 x（axis z）或 z（axis x））、
// lathe（{ pts: [[r, y]…] 從軸到軸的封閉剖面, at: [x, z], kr: 半徑倍率 }）、probe（見 probeGeo）。level：液面高度（不給＝裝滿）
function fillGeo(b, root) {
  let g = null;
  if (b.box) g = new THREE.BoxGeometry(b.box[3] - b.box[0], b.box[4] - b.box[1], b.box[5] - b.box[2]).translate((b.box[0] + b.box[3]) / 2, (b.box[1] + b.box[4]) / 2, (b.box[2] + b.box[5]) / 2);
  else if (b.geo) g = b.geo;
  else if (b.prism) {
    const Q = b.prism, poly = b.level != null ? clipY(Q.pts, b.level) : Q.pts; if (poly.length < 3) return null;
    const sh = new THREE.Shape(poly.map(([u, y]) => new THREE.Vector2(u, y)));
    g = new THREE.ExtrudeGeometry(sh, { depth: Q.span[1] - Q.span[0], bevelEnabled: false, curveSegments: 8 }).translate(0, 0, Q.span[0]);
    if (Q.axis === 'x') g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));   // (u, y, w) → (w, y, u)
  } else if (b.lathe) {
    const L = b.lathe, kr = L.kr || 1;
    g = new THREE.LatheGeometry(L.pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r * kr), y)), 40).translate(L.at[0], 0, L.at[1]);
  } else if (b.probe) g = probeGeo(b.probe, root, b.level);
  return g ? levelize(g, b.level) : null;
}

// 引擎節奏（12/04 F3，進排氣跟著氣門開閉）：每幀傳入曲軸角 th（度，以 1440 循環）→ 這一幀轉了幾度 d、轉角速度 rate（°/s）、
// 平均模式的比例 w：畫面上每秒不到約 0.9 個工作循環（720°）時照每一缸的氣門一陣一陣地流；超過後漸漸改用平均值，≥ 2.5 個循環時全部平均（不會閃爍）
export function crankClock() {
  let prev = null;
  return (th, dt) => {
    let d = prev == null ? 0 : th - prev; prev = th; if (d < 0) d += 1440;
    const rate = dt > 0 ? d / dt : 0, w = Math.max(0, Math.min(1, (rate / 720 - 0.9) / 1.6));
    return { d, rate, w };
  };
}
// 氣門升程（0–1）在一個工作循環（0–720°）的平均值
export const meanLift = (lift, k) => { let s = 0; for (let a = 0; a < 720; a += 4) s += lift(a, k); return s / 180; };
// 一組氣門（同一種：進氣或排氣）的流動：ψs 各缸相位、lift(ψ, k)；回傳各缸 { v：光點速度（場景單位／秒）, g：亮度 0–1 } 與匯流管
// S：氣門道的光點間距（每次開啟推動 2 個間距）、SM：匯流管間距（每次開啟推動 1 個間距）；cap：最快速度（實速時不會快到看不清）
export function valveFlow(ψs, lift, k, c, { S = 0.5, SM = 1, cap = 2.5, capM = 5 } = {}) {
  const m = meanLift(lift, k), I = Math.max(1e-6, m * 720), n = ψs.length;   // I：一次開啟的升程積分（°）
  const sc = Math.min(1, cap / Math.max(1e-6, 2 * S * c.rate * m / I)), scM = Math.min(1, capM / Math.max(1e-6, SM * c.rate * n * m / I));
  let sum = 0, raw = 0; const each = ψs.map(ψ => { const l = lift(ψ, k), e = (1 - c.w) * l + c.w * m; sum += e; raw += l;
    return { v: 2 * S * c.rate * e / I * sc, g: (1 - c.w) * Math.min(1, l * 3) + c.w * 0.85 }; });
  return { each, v: SM * c.rate * sum / I * scM, vAvg: SM * c.rate * n * m / I * scM, sum, g: (1 - c.w) * (0.45 + 0.55 * Math.min(1, raw * 1.5)) + c.w };
}

// stage：畫面容器（圖例、站名放這裡）；root：車身群組；id：圖例 DOM id；camera：站名投影用
// defs：[{ id, name, en, color, color2（漸層終點，可省）, pid, paths: [{ pts | curve, r, sp, g: [g0, g1], arrows }], fills: [{ box | geo | prism | lathe | probe, level, opacity }],
//         st: [{ t: 站名, at: [x, y, z], main: 平常就顯示（否則只在聚焦這種流體時）}] }]
// start()：從圖例直接起動引擎；go：起動那一節的 data-goto（例 'machinery:5'）；rated：額定轉速（圖例寫目前轉速是額定的幾成）
// picker()：零件點選器（mach-pick.js；滑過、選取流體時聚焦那一種）；quiet()：暫時不畫站名（駕駛、鏡頭動畫）
export function createFlow({ stage, root, id, defs, camera = null, markDirty = () => {}, outlines = [], hidden = () => false, quiet = () => false, picker = () => null, start = null, go = '', goName = '2.5', rated = 0 }) {
  const group = new THREE.Group(); group.name = 'flow'; group.visible = false; root.add(group);
  const F = new Map(), pick = [], pending = [];
  let on = false, built = false, dark = null;
  // 12/11 使用者：勾選單會遮擋、預設只勾一個 → 第一次用流體外觀時只顯示第一種（defs[0]，曳引機是燃油），其他由使用者勾；選擇會記住（新的 key，舊的全勾設定不沿用）
  const OFF_KEY = 'machinery.flowOff2';
  let off = new Set(defs.slice(1).map(d => d.id));
  try { const sv = localStorage.getItem(OFF_KEY); if (sv) off = new Set(JSON.parse(sv)); } catch (e) {}
  // 聚焦：圖例滑過（hov）、圖例「只看這一種」（pin）、3D 滑過（hov3）、3D 選取（sel3）；act = 目前亮起的那一種
  let hov = null, pin = null, hov3 = null, sel3 = null, act = null, pkH, pkS;
  // 一個液體容器：本體（淡、邊緣濃）＋液面（較濃）＋液面外緣深色細線。probe 需要的模型網格還沒載入時先記下，之後再建
  function addFill(f, b, r = fillGeo(b, root)) {
    if (!r) { if (b.probe && !b._q) { b._q = true; b._tries = 0; pending.push([f, b]); } return; }
    const op = b.opacity ?? 0.28;
    r.body.computeVertexNormals();
    const m = new THREE.Mesh(r.body, fillMat(f.d.color, op * 0.5, false));
    m.userData.pid = f.d.pid; m.renderOrder = RO.body; f.g.add(m); pick.push(m); f.fm.push(m.material);
    if (r.top) {
      r.top.computeVertexNormals();
      const s = new THREE.Mesh(r.top, fillMat(f.d.color, Math.min(0.6, op + 0.2), true));
      s.userData.pid = f.d.pid; s.renderOrder = RO.top; f.g.add(s); pick.push(s); f.fm.push(s.material);
      if (b.rim !== false) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(r.top, 25), new THREE.LineBasicMaterial({ color: new THREE.Color(f.d.color).multiplyScalar(0.7), transparent: true }));
        e.raycast = () => {}; e.renderOrder = RO.top; f.g.add(e); f.lm.push(e.material);
      }
    }
    if (built) focus(true);
  }
  function build() {
    built = true;
    for (const d of defs) {
      const g = new THREE.Group(); g.name = 'flow-' + d.id; group.add(g);
      const f = { d, g, tm: [], fm: [], lm: [], x: {} };
      // sp：這一段另有自己的流速（st.f[sp]，例如回油、液壓回油）；同一種流速的管段合併成一個網格、一個材質（光點位移各自算）
      const byK = new Map(), cvs = new Map();
      for (const p of d.paths || []) { const k = p.sp || d.id, cv = curveOf(p.curve || p.pts); if (!byK.has(k)) { byK.set(k, []); cvs.set(k, []); }
        cvs.get(k).push(cv); byK.get(k).push(...tubeGeo(cv, p.r || 0.04, { g0: p.g ? p.g[0] : 0, g1: p.g ? p.g[1] : 0, arrows: p.arrows !== false })); }
      for (const [k, parts] of byK) {
        const geo = mergeGeometries(parts); for (const q of parts) q.dispose(); if (!geo) continue;
        const m = new THREE.Mesh(geo, tubeMat(d.color, d.color2, d.color3));
        if (d.space && d.space[k]) m.material.uniforms.sp.value = d.space[k];   // 這一段自己的光點間距（例：排氣管每一缸排氣推出一個光點）
        m.userData.minor = (d.paths || []).some(p => p.minor && (p.sp || d.id) === k);   // 次要管路（例：燃油回油管）：只在聚焦這種流體時顯示
        m.userData.paths = cvs.get(k);   // 各段中心線（車身座標）：測試腳本檢查管路有沒有穿過殼壁用
        m.userData.pid = d.pid; m.userData.sp = k; m.renderOrder = RO.tube; g.add(m); pick.push(m); f.tm.push(m);   // 不設 sub：零件卡標題就是流體名稱（mach-parts.js fl_*）
        f.x[k] = 0;
      }
      for (const b of d.fills || []) addFill(f, b);
      g.visible = !off.has(d.id);
      F.set(d.id, f);
    }
    group.updateMatrixWorld(true);
    focus(true);
  }
  // 聚焦的那一種流體亮起，其他變淡（不寫深度、先畫，不會擋住亮起的那一種）；圖例同步
  function focus(force) {
    const a = hov || hov3 || pin || sel3 || null; if (a === act && !force) return; act = a;
    for (const [fid, f] of F) {
      const dim = a && a !== fid ? 1 : 0, hi = a === fid ? 1 : 0;
      for (const m of f.tm) { const u = m.material.uniforms; u.dim.value = dim; u.hi.value = hi; m.material.depthWrite = !dim; m.renderOrder = dim ? RO.tubeDim : RO.tube; if (m.userData.minor) m.visible = a === fid; }
      for (const mt of f.fm) mt.uniforms.dim.value = dim;
      for (const mt of f.lm) mt.opacity = dim ? 0.12 : 1;
    }
    if (box) {
      box.querySelectorAll('.fl-r').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.f === pin)); b.classList.toggle('dim', !!a && b.dataset.f !== a); b.classList.toggle('act', b.dataset.f === a); });
      const d = defs.find(q => q.id === pin); onlyEl.hidden = !d; if (d) onlyEl.querySelector('b').textContent = d.name;
    }
    labKey = ''; markDirty();
  }
  // probe 容器：模型載入後再試（最多 30 次，約每幀一次）；一直沒有就改用 fallback（box 或 null）
  function retry() {
    if (!pending.length) return;
    for (const it of pending.splice(0)) { const [f, b] = it; const r = fillGeo(b, root);
      if (r) { addFill(f, b, r); continue; }
      if (++b._tries < 30) pending.push(it); else if (b.fallback) addFill(f, Object.assign({}, b, { probe: null, box: b.fallback })); }
    markDirty();
  }
  // ---- 圖例 ----
  // 每列：名稱按鈕（點一下「只看這一種」，再點取消；滑過時暫時亮起）＋右邊的勾選框（顯示／隱藏）。色條：排氣是熱 → 冷的漸層
  const box = document.createElement('div'); box.className = 'flow-lg'; box.id = id; box.hidden = true;
  box.innerHTML = `<button type="button" class="fl-t" aria-expanded="false" aria-controls="${id}-b"><span class="fl-dots" aria-hidden="true">${defs.map(d => `<i style="--c:${d.color}"></i>`).join('')}</span><span class="fl-tt">流體</span><span class="fl-st"></span><span class="car">▾</span></button>
    <div class="fl-b" id="${id}-b"><div class="fl-h"><b>流體</b><span class="fl-st"></span><button type="button" class="fl-x" aria-label="收起流體圖例">×</button></div>
    <ul class="fl-ls">${defs.map(d => `<li><button type="button" class="fl-r" data-f="${d.id}" aria-pressed="false" title="只看${d.name}（再點一次取消）"><i style="--c:${d.color};--c2:${d.color2 || d.color}"></i><span>${d.name}</span><small>${d.en}</small></button><input type="checkbox" class="fl-v" data-f="${d.id}"${off.has(d.id) ? '' : ' checked'} aria-label="顯示${d.name}"></li>${d.scale ? `<li class="fl-sc" data-f="${d.id}"><span>${d.scale[0]}</span><i style="--c:${d.color};--cm:${d.color3 || d.color2};--c2:${d.color2}"></i><span>${d.scale[1]}</span><em></em></li>` : ''}`).join('')}</ul>
    <p class="fl-only" hidden>只看 <b></b><button type="button" class="fl-all">顯示全部</button></p>
    <p class="fl-sp" aria-live="polite"></p>
    <div class="fl-off" hidden><p>引擎熄火，流體停住不動。</p><div class="fl-go">${start ? '<button type="button" class="tool-btn primary fl-start">起動引擎</button>' : ''}${go ? `<button type="button" class="tool-btn" data-goto="${go}">到 ${goName} 起動</button>` : ''}</div></div>
    <p class="fl-n">光點和箭頭指出流動方向，液體頂面是油面（水面）。點名稱只看一種；點 3D 的管子或液體看說明。</p></div>`;
  stage.appendChild(box);
  const tBtn = box.querySelector('.fl-t'), spEl = box.querySelector('.fl-sp'), offEl = box.querySelector('.fl-off'), onlyEl = box.querySelector('.fl-only');
  const setOpen = v => { box.classList.toggle('open', v); tBtn.setAttribute('aria-expanded', String(v)); };
  tBtn.addEventListener('click', () => setOpen(!box.classList.contains('open')));
  box.querySelector('.fl-x').addEventListener('click', () => setOpen(false));
  const sb = box.querySelector('.fl-start'); if (sb) sb.addEventListener('click', () => { start(); markDirty(); });
  const setShown = (fid, v, keep = true) => { const f = F.get(fid), c = box.querySelector(`.fl-v[data-f="${fid}"]`);
    if (v) off.delete(fid); else off.add(fid); if (c) c.checked = v;
    if (keep) try { localStorage.setItem(OFF_KEY, JSON.stringify([...off])); } catch (er) {}
    if (f) f.g.visible = v; if (!v && pin === fid) pin = null; labKey = ''; focus(true); };
  box.addEventListener('change', e => { const c = e.target.closest('.fl-v'); if (c) setShown(c.dataset.f, c.checked); });
  box.addEventListener('click', e => {
    const r = e.target.closest('.fl-r'); if (r) { const fid = r.dataset.f; pin = pin === fid ? null : fid; if (pin && off.has(pin)) setShown(pin, true); focus(true); return; }
    if (e.target.closest('.fl-all')) { pin = null; focus(true); }
  });
  // 滑過（滑鼠）或鍵盤移到某一列：暫時亮起那一種
  const rowOf = e => { const r = e.target.closest && e.target.closest('.fl-r'); return r ? r.dataset.f : null; };
  box.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const f = rowOf(e); if (f !== hov) { hov = f; focus(); } });
  box.addEventListener('pointerleave', () => { if (hov) { hov = null; focus(); } });
  box.addEventListener('focusin', e => { const f = rowOf(e); if (f) { hov = f; focus(); } });
  box.addEventListener('focusout', () => { if (hov) { hov = null; focus(); } });
  // ---- 站名標籤（只在流體外觀；取代一般的系統標籤）----
  const lay = document.createElement('div'); lay.className = 'stage-labels flow-labels'; lay.setAttribute('aria-hidden', 'true'); lay.hidden = true; stage.appendChild(lay);
  const LB = [];
  for (const d of defs) for (const s of d.st || []) {
    const el = document.createElement('div'); el.className = 'slab fls'; el.style.setProperty('--c', d.color); el.innerHTML = `<i></i>${s.t}`; el.style.display = 'none';
    lay.appendChild(el); LB.push({ el, fid: d.id, main: !!s.main, at: toV(s.at) });
  }
  const pv = new THREE.Vector3(); let labKey = '';
  function labels() {
    if (!camera || !LB.length) return;
    const q = quiet() || hidden(), w = stage.clientWidth, h = stage.clientHeight, cm = camera.matrixWorld.elements, rm = root.matrixWorld.elements;
    const key = [q, w, h, act, cm[0], cm[1], cm[2], cm[4], cm[5], cm[12], cm[13], cm[14], rm[12], rm[14], rm[0], camera.zoom].map(x => (typeof x === 'number' ? x.toFixed(4) : x)).join('|');
    if (key === labKey) return; labKey = key;
    const narrow = w < 600;
    for (const L of LB) {
      const f = F.get(L.fid); let show = !q && !!f && f.g.visible && (act ? act === L.fid : L.main && !narrow);
      if (show) { pv.copy(L.at).applyMatrix4(root.matrixWorld).project(camera); show = pv.z < 1 && Math.abs(pv.x) < 0.94 && pv.y < 0.92 && pv.y > -0.8; }   // 畫面邊緣（右下的按鈕列、上緣）不放站名
      if (!show) { L.el.style.display = 'none'; continue; }
      L.el.style.display = ''; L.el.style.transform = `translate(${((pv.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-pv.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
    }
    window.fixLabels && window.fixLabels(LB.map(L => L.el), w, h);
    // 12/04 W1：被畫面上的面板（圖例、右上系統目錄、標題、外觀切換、右下按鈕）蓋住的站名不畫（原本只露出半個字）
    const occ = [...(stage.closest('.mstage') || stage).querySelectorAll('.legend, .stage-title, .mlook, .stage-tools, .orbit-hint, .flow-lg')]
      .filter(e => !e.hidden && e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
    if (occ.length) for (const L of LB) { if (L.el.style.display === 'none') continue; const r = L.el.getBoundingClientRect();
      if (occ.some(o => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom)) L.el.style.display = 'none'; }
  }
  // ---- 開關（外觀切到流體）----
  function setOn(v) {
    on = !!v; if (on && !built) build();
    group.visible = on; box.hidden = !on || hidden(); lay.hidden = !on; stage.classList.toggle('is-flow', on); soften(on);
    if (!on) { setOpen(false); hov = hov3 = sel3 = null; }
    for (const m of outlines) m.visible = !on;   // 描邊（背面外推）在半透明時會變成整片實心，流體模式不畫；邊緣改由淡化材質的邊緣加深表現
    theme(document.documentElement.dataset.mode === 'dark');
    labKey = ''; markDirty();
  }
  // 其他教學圖層在流體外觀時退後：示意方框（極淡的 MeshBasic ＋ 邊線，例如汽車的系統方框）再淡一些；不透明的白色流動點（InstancedMesh，
  // 例如汽車水管的白點）先藏起來，流體管上已有光點。只改材質（opacity、visible），離開流體外觀時還原；選取的疊色（polygonOffset）不動
  const soft = new Map();
  function soften(v) {
    if (!v) { for (const [mt, [op, vis]] of soft) { mt.opacity = op; mt.visible = vis; } soft.clear(); return; }
    const mine = new Set(); group.traverse(o => { if (o.material) mine.add(o.material); });
    root.traverse(o => {
      const mt = o.material; if (!mt || Array.isArray(mt) || mine.has(mt) || soft.has(mt) || mt.polygonOffset) return;
      if (o.isInstancedMesh && mt.isMeshBasicMaterial && !mt.transparent) { soft.set(mt, [mt.opacity, mt.visible]); mt.visible = false; }
      else if ((o.isMesh && mt.isMeshBasicMaterial && mt.transparent && mt.opacity <= 0.15) || (o.isLineSegments && mt.isLineBasicMaterial && mt.transparent)) { soft.set(mt, [mt.opacity, mt.visible]); mt.opacity *= 0.35; }
    });
  }
  // 深色模式：淡化零件與「變淡的流體」混向背景色
  function theme(dk) {
    dark = dk; LOOK.ghostTheme(dk);
    const bg = new THREE.Color(dk ? '#161b22' : '#ffffff');
    for (const f of F.values()) for (const m of f.tm) m.material.uniforms.bg.value.copy(bg);
  }
  // 圖例狀態：標頭短字（手機鈕也用）、流速說明、熄火提示
  let lastKey = '';
  function legend(st) {
    const key = [st.run, st.crank, Math.round((st.rpm || 0) / 10), st.paused, st.extra || '', st.scaleTxt || ''].join('|'); if (key === lastKey) return; lastKey = key;
    box.querySelectorAll('.fl-sc em').forEach(e => { e.textContent = st.scaleTxt || ''; });
    const rpm = Math.round(st.rpm || 0).toLocaleString('zh-TW');
    const head = st.crank ? '起動中' : st.run ? `${rpm} rpm${st.paused ? '・暫停' : ''}` : '熄火';
    box.querySelectorAll('.fl-st').forEach(e => { e.textContent = head; });
    box.classList.toggle('is-off', !st.run && !st.crank);
    offEl.hidden = st.run || st.crank;
    if (st.crank) spEl.textContent = '起動馬達正在帶動曲軸⋯';
    else if (st.run) spEl.textContent = `流速依引擎轉速：目前 ${rpm} rpm${rated ? `（額定 ${rated.toLocaleString('zh-TW')} rpm 的 ${Math.round(st.rpm / rated * 100)}%）` : ''}。${st.paused ? '播放已暫停，光點停住。' : '轉速越高，光點走得越快。'}${st.extra || ''}`;
    else spEl.textContent = '';
  }
  // st：{ moving: 是否在流（引擎運轉、未暫停）, f: { id: 速度倍率（0 = 停）}, run, crank（起動中）, rpm, paused,
  //       gate: { sp: 0–1 }（各段現在是否在流，省略 = 1）, grad: { 流體 id 或 sp: [gb, gk] }（顏色對應；sp 優先）, fillT: { 流體 id: 0–1 }（液體顏色）, extra: 圖例流速說明後面的補充, scaleTxt: 溫度色條下的狀態 }
  function update(dt, st) {
    if (!on || !built) return false;
    if (pending.length) retry();
    const hd = hidden(); if (box.hidden !== hd) { box.hidden = hd; if (hd) setOpen(false); }
    for (const m of outlines) m.visible = false;   // 模型載入後才加入的描邊材質（開窗零件）也關掉
    const dk = document.documentElement.dataset.mode === 'dark'; if (dk !== dark) { theme(dk); markDirty(); }   // 深色模式切換
    legend(st);
    // 3D 滑過、選取流體 → 聚焦那一種（只在點選器的狀態改變時查）
    const PK = picker();
    if (PK && (PK.hovered !== pkH || PK.selected !== pkS)) {
      pkH = PK.hovered; pkS = PK.selected; const gs = PK.groups ? PK.groups() : null;
      const fidOf = gk => { const g = gk && gs && gs.get(gk); if (!g) return null; for (const [fid, f] of F) if (f.d.pid === g.pid) return fid; return null; };
      hov3 = fidOf(pkH); sel3 = fidOf(pkS); focus();
    }
    labels();
    // 光點亮度：流動時較明顯；熄火、暫停時淡一點（還看得出方向）
    const amp = st.moving ? 0.62 : 0.32;
    let any = false;
    for (const [fid, f] of F) {
      if (!f.g.visible) continue;
      const ft = st.fillT && st.fillT[fid];   // 液體的顏色位置（例：水箱裡的水溫，冷 → 熱），同管子的三段色
      if (ft != null && Math.abs((f.ft ?? -1) - ft) > 1e-3) { f.ft = ft; const d = f.d, cA = new THREE.Color(d.color), cB = new THREE.Color(d.color2 || d.color);
        const c = d.color3 ? (ft < 0.5 ? cA.lerp(new THREE.Color(d.color3), ft * 2) : new THREE.Color(d.color3).lerp(cB, ft * 2 - 1)) : cA.lerp(cB, ft);
        for (const mt of f.fm) mt.uniforms.c.value.copy(c); for (const mt of f.lm) mt.color.copy(c).multiplyScalar(0.7); any = true; }
      for (const m of f.tm) {
        const gr = st.grad && (st.grad[m.userData.sp] || st.grad[fid]);   // 這一段自己的顏色對應（例：冷卻水節溫器之後 coolR）優先
        const u = m.material.uniforms; if (u.amp.value !== amp) { u.amp.value = amp; any = true; }
        // gate（各段是否正在流，例：氣門開閉）、gr（冷卻水的顏色對應 [gb, gk]）：值有變才重畫
        const gt = st.gate && st.gate[m.userData.sp] != null ? st.gate[m.userData.sp] : 1; if (Math.abs(u.gate.value - gt) > 1e-3) { u.gate.value = gt; any = true; }
        if (gr && (Math.abs(u.gb.value - gr[0]) > 1e-3 || Math.abs(u.gk.value - gr[1]) > 1e-3)) { u.gb.value = gr[0]; u.gk.value = gr[1]; any = true; }
        const v = st.moving ? st.f[m.userData.sp] ?? 0 : 0; if (!v) continue;
        f.x[m.userData.sp] = (f.x[m.userData.sp] + v * dt) % (PULSE * 1e4); u.off.value = f.x[m.userData.sp]; any = true;
      }
    }
    return any;
  }
  return { group, setOn, update, get on() { return on; }, pickables: () => (on ? pick.filter(m => m.visible && m.parent && m.parent.visible) : []), box,
    setVisible: (fid, v) => setShown(fid, v), only: fid => { pin = null; for (const d of defs) if (off.has(d.id) === (d.id === fid)) setShown(d.id, d.id === fid, false); },   // 只顯示一種，不寫進使用者的記錄
    shown: fid => !off.has(fid), focus: fid => { pin = fid || null; focus(true); } };
}
