// 原理圖鑑｜無人機 9 圖傳（video transmission, VTX）
// 3D 全部程序化建模（toon＋描邊），與其他原理頁同風格；場景不依比例，距離以平方根壓縮顯示。
// 規格數字來源見頁尾；無官方數字者標「估計值」或「推測」。
import * as THREE from 'three';
import { evenLights } from './mach-light.js?v=1200';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1200';

const $ = id => document.getElementById(id);
// 本頁小畫面版面（只用在 #vtx）
if (!document.getElementById('vx-style')) { const st = document.createElement('style'); st.id = 'vx-style';
  st.textContent = `.vx-pv { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; } .vx-pv.one { grid-template-columns: 1fr; max-width: 360px; }
  .vx-pv figure { margin: 0; } .vx-pv canvas { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 4px; border: 1px solid var(--line); background: #111; }
  .vx-pv figcaption { font-size: .78rem; color: var(--muted); margin-top: 3px; text-align: center; }`; document.head.appendChild(st); }
const canvas = $('vxcanvas'), stage = canvas.parentElement, info = $('vxinfo');
const active = () => document.body.dataset.view === 'vtx';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

// ---------- 規格與模型 ----------
// Raceband（R1–R8）中心頻率（MHz），相鄰 37 MHz；5725–5850 MHz 為 ISM 頻段，R1、R2、R7、R8 落在其外。
const RACE = [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917];
const BANDA = [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725];
const OTHERS = [0, 7, 3, 5, 1, 6, 2, 4];   // 其他飛手依序佔用的 Raceband 頻道
const F_GHZ = 5.8;
const fspl = dkm => 20 * Math.log10(Math.max(1e-4, dkm)) + 20 * Math.log10(F_GHZ * 1000) + 32.44;
// 接收靈敏度（估計值）：類比要看得清楚約 −90 dBm；數位低碼率模式約 −95 dBm（推測，各廠未公開一致數字）
const SENS = { a: -90, d: -95 };
const LOSS = 3;   // 線材、接頭、機身遮擋（估計值）
const SYS = {
  analog: { n: '類比 5.8 GHz', c: '#e8590c' },
  hdz: { n: 'HDZero', c: '#2f9e44' },
  o3: { n: 'DJI O3', c: '#1c7ed6' },
  ws: { n: 'Walksnail Avatar', c: '#7048e8' },
};
// 延遲鏈（ms，估計值）：T = 1000 / fps。相機讀出與顯示各約半個畫格；數位系統多了編碼、無線封包與解碼。
function chain(sys, fps) {
  const T = 1000 / fps;
  if (sys === 'analog') { const Ta = 1000 / 60; return [Ta / 2, 0, 0.1, 0, Ta / 2]; }   // NTSC 約 60 圖場/秒，固定
  if (sys === 'hdz') return [T / 2, 1, 1, 1, T / 4];   // 不做整格壓縮，編解碼幾乎不等待（推測）
  if (sys === 'o3') return [T / 2, 8, 6, 6, T / 2];
  return [T / 2, 10, 7, 8, T / 2];
}
const SEGS = [['相機', '#495057'], ['編碼', '#f08c00'], ['無線傳輸', '#1c7ed6'], ['解碼', '#7048e8'], ['顯示', '#2f9e44']];
const ms = { step: 0, dist: 0.8, intf: 0, ch: 4, band: 'R', npil: 3, ant: 'lin', gant: 'patch', gpol: 'rhcp', roll: 0, pitch: 20, yaw: 0, pt: 25, dkm: 1.5, gr: 8, rx: 'a', sys: 'o3', fps: 100, v: 25, ctx: null };

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
evenLights(scene);
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = 220;
limitZoom(controls, canvas);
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
const toon = (c, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap }, o));
function M(geom, color, outline = true) {
  const m = new THREE.Mesh(geom, typeof color === 'string' ? toon(color) : color);
  if (outline) m.add(new THREE.Mesh(geom, outlineMat));
  return m;
}
const put3 = (par, m, x, y, z) => { m.position.set(x, y, z); par.add(m); return m; };

// ---------- 地面、飛手與眼鏡 ----------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), toon('#e9f5e1')); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const pilot = new THREE.Group(); scene.add(pilot);
put3(pilot, M(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 20), '#495057'), 0, 1.2, 0);
const head = new THREE.Group(); head.position.set(0, 2.95, 0); pilot.add(head);   // 頭與眼鏡一起轉（偏航）
head.add(M(new THREE.SphereGeometry(0.42, 24, 16), '#ffd8a8'));
const gog = new THREE.Group(); gog.position.set(0.36, 0.04, 0); head.add(gog);
gog.add(M(new THREE.BoxGeometry(0.4, 0.42, 0.95), '#343a40'));
put3(gog, M(new THREE.BoxGeometry(0.06, 0.3, 0.8), '#868e96'), 0.22, 0, 0);
const strap = M(new THREE.TorusGeometry(0.46, 0.05, 8, 32), '#212529', false); strap.rotation.x = Math.PI / 2; strap.position.x = -0.32; gog.add(strap);
// 眼鏡天線：平板（patch，指向 +x）或全向（直立）
const gPatch = new THREE.Group(); gPatch.position.set(0.12, 0.42, 0.25); gog.add(gPatch);
put3(gPatch, M(new THREE.BoxGeometry(0.1, 0.5, 0.5), '#1c7ed6'), 0, 0.22, 0);
put3(gPatch, M(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), '#212529', false), 0, -0.05, 0);
const gOmni = new THREE.Group(); gOmni.position.set(0.05, 0.42, -0.3); gog.add(gOmni);
put3(gOmni, M(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), '#212529', false), 0, 0.27, 0);
const gMush = put3(gOmni, M(new THREE.SphereGeometry(0.17, 16, 10), '#1c7ed6'), 0, 0.62, 0); gMush.scale.y = 0.6;
const gLin = put3(gOmni, M(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 10), '#1c7ed6'), 0, 0.75, 0);
const GOG_ANT = new THREE.Vector3(0.1, 0.9, 0);   // 眼鏡天線的大概中心（gog 座標）

// ---------- 穿越機（5 吋，程序化） ----------
function quad(opts = {}) {
  const g = new THREE.Group(), body = opts.color || '#343a40';
  g.add(M(new THREE.BoxGeometry(1.4, 0.1, 0.7), body));
  for (const a of [45, 135, 225, 315]) {
    const arm = M(new THREE.BoxGeometry(1.7, 0.08, 0.2), body); arm.rotation.y = a * D2R; arm.position.set(Math.cos(a * D2R) * 0.75, 0, -Math.sin(a * D2R) * 0.75); g.add(arm);
    const mx = Math.cos(a * D2R) * 1.45, mz = -Math.sin(a * D2R) * 1.45;
    put3(g, M(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 16), '#ced4da'), mx, 0.15, mz);
    const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.02, 28), new THREE.MeshBasicMaterial({ color: opts.prop || '#adb5bd', transparent: true, opacity: 0.3, depthWrite: false })); pr.position.set(mx, 0.3, mz); g.add(pr);
  }
  if (opts.simple) return g;
  put3(g, M(new THREE.BoxGeometry(0.7, 0.32, 0.6), '#868e96'), -0.05, 0.22, 0);
  // 相機（前方 +x，橘色護架）
  const cam = new THREE.Group(); cam.position.set(0.62, 0.32, 0); cam.rotation.z = -25 * D2R; g.add(cam);
  cam.add(M(new THREE.BoxGeometry(0.35, 0.35, 0.35), '#212529'));
  const lens = M(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 16), '#495057'); lens.rotation.z = Math.PI / 2; lens.position.x = 0.24; cam.add(lens);
  for (const s of [-1, 1]) put3(g, M(new THREE.BoxGeometry(0.5, 0.42, 0.05), '#ff7a1a'), 0.6, 0.3, s * 0.24);
  // 圖傳（VTX）：後方綠色 PCB＋散熱片
  const vtx = new THREE.Group(); vtx.position.set(-0.6, 0.15, 0); g.add(vtx);
  vtx.add(M(new THREE.BoxGeometry(0.5, 0.06, 0.5), '#2f9e44'));
  for (let i = 0; i < 4; i++) put3(vtx, M(new THREE.BoxGeometry(0.4, 0.12, 0.03), '#adb5bd', false), 0, 0.09, -0.18 + i * 0.12);
  // 天線：後方立管，頂端換線性偶極或圓極化蘑菇頭
  const ant = new THREE.Group(); ant.position.set(-0.95, 0.15, 0); ant.rotation.z = 20 * D2R; g.add(ant);
  put3(ant, M(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), '#212529', false), 0, 0.45, 0);
  const mush = put3(ant, M(new THREE.SphereGeometry(0.2, 16, 10), '#e03131'), 0, 0.95, 0); mush.scale.y = 0.6;
  const dip = put3(ant, M(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), '#e03131'), 0, 1.05, 0);
  Object.assign(g.userData, { cam, vtx, ant, mush, dip });
  return g;
}
const droneG = new THREE.Group(); scene.add(droneG);   // 位置與航向
const drone = quad(); droneG.add(drone);               // 姿態（滾轉、俯仰）
const ghost = quad({ simple: true, color: '#adb5bd' }); ghost.traverse(o => { if (o.material && o.material !== outlineMat) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35; } }); scene.add(ghost);

// 其他飛手的無人機（步驟 2）
const others = OTHERS.map((c, i) => { const q = quad({ simple: true, color: '#868e96' }); scene.add(q); return { q, c, a: i / OTHERS.length * TAU }; });

// ---------- 鏈路線、極化箭頭、場型、範圍圈、延遲脈衝 ----------
const linkLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: '#2f9e44', dashSize: 0.6, gapSize: 0.35 }));
scene.add(linkLine);
const NARR = 28;
const arrows = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e03131' }));
arrows.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NARR * 2 * 3), 3)); scene.add(arrows);
const helix = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e03131', transparent: true, opacity: 0.5 }));
helix.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(160 * 3), 3)); scene.add(helix);
function patternMesh(color) {
  const geom = new THREE.SphereGeometry(1, 48, 28); geom.userData.dir = geom.attributes.position.array.slice();
  const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  m.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.35 })));
  return m;
}
function shapePattern(m, gainFn, R) {
  const p = m.geometry.attributes.position, d = m.geometry.userData.dir;
  for (let i = 0; i < p.count; i++) { const x = d[3 * i], y = d[3 * i + 1], z = d[3 * i + 2], G = Math.max(-18, gainFn(x, y, z)), r = R * Math.max(0.04, (G + 18) / 28);
    p.setXYZ(i, x * r, y * r, z * r); }
  p.needsUpdate = true; m.geometry.computeBoundingSphere();
}
// 增益（dBi）：輸入為天線座標下的單位方向。偶極與蘑菇頭軸向 = +y；平板的正前方 = +x。
const dipoleG = (x, y) => { const c = y, s = Math.sqrt(Math.max(1e-6, 1 - c * c)); const f = Math.cos(Math.PI / 2 * c) / s; return 2.15 + 10 * Math.log10(Math.max(1e-4, f * f)); };
const mushG = (x, y) => { const s2 = Math.max(1e-4, 1 - y * y); return 1.5 + 10 * Math.log10(Math.max(0.003, Math.pow(s2, 0.8))) + (y > 0 ? -1.5 * y : 0); };
const patchG = x => x > 0 ? 8 + 10 * Math.log10(Math.max(1e-3, Math.pow(x, 3))) : -12;
const dPat = patternMesh('#f08c00'); drone.userData.ant.add(dPat); dPat.position.y = 1.0;
const gPat = patternMesh('#1c7ed6'); gog.add(gPat); gPat.position.copy(GOG_ANT);
// 範圍圈（步驟 4）：以飛手為圓心
const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96), new THREE.MeshBasicMaterial({ color: '#2f9e44', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: '#2f9e44', transparent: true, opacity: 0.12, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; scene.add(disc);
const ticks = []; for (const km of [0.5, 1, 2, 5, 10]) { const t = new THREE.Mesh(new THREE.RingGeometry(0.995, 1, 96), new THREE.MeshBasicMaterial({ color: '#adb5bd', side: THREE.DoubleSide })); t.rotation.x = -Math.PI / 2; t.position.y = 0.01; t.userData.km = km; scene.add(t); ticks.push(t); }
// 延遲脈衝（步驟 5）
const pulse = M(new THREE.SphereGeometry(0.22, 16, 12), '#ffd43b'); scene.add(pulse);
const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#868e96', dashSize: 0.3, gapSize: 0.2 })); scene.add(trail);

// 距離壓縮：場景距離 = 14 × √km
const SC = km => 14 * Math.sqrt(Math.max(0, km));
const HGT = 5;

// ---------- 標籤 ----------
const labLayer = document.createElement('div'); labLayer.className = 'stage-labels'; stage.appendChild(labLayer);
const labEls = [];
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
function segBind(id, obj, key, cb, num = true) { const el = q(id); if (!el) return; el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; obj[key] = num ? +b.dataset.v : b.dataset.v;
  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); cb(key); }); }
function prep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
const mcol = m => m >= 10 ? '#2f9e44' : m >= 0 ? '#f08c00' : '#e03131';

// ---------- 步驟 ----------
const REFS = `<h3 class="refs-h">資料來源</h3>
  <ul class="refs"><li>DJI, “DJI Launches O3 Air Unit”（新聞稿）：1080p/100fps、延遲低至 30 ms（DJI Goggles 2）、最遠 10 km（無干擾戶外）、H.265 最高 50 Mbps、發射只用 5.8 GHz。</li>
  <li>O. Liang, “FPV System”（oscarliang.com）：類比與 HDZero 端到端延遲約 10–20 ms；DJI、Walksnail 約 20–45 ms，依幀率而定；類比收訊變差時出現雜訊，數位可能凍結。</li>
  <li>O. Liang, “What is HDZero Digital FPV System”（oscarliang.com）：720p60、540p90 等模式；延遲不隨訊號強弱改變；訊號變差時畫面變成方塊，5.725–5.850 GHz。</li>
  <li>Raceband 頻率表（R1–R8：5658–5917 MHz，間隔 37 MHz）：FPV 社群通用表。</li>
  <li>C. A. Balanis, <i>Antenna Theory: Analysis and Design</i>, 4th ed., Wiley, 2016（偶極場型、極化失配）。</li>
  <li>遙控、GPS、MAVLink 數傳見本書 <button type="button" class="linkish" data-comms="0">第 9 節 通訊與定位</button>。</li></ul>
  <p class="small">3D 模型、延遲分段、靈敏度與天線增益為本頁自製示意，標為估計值或推測。發射功率與可用頻道依各國法規，使用前請確認。</p>`;
const STEPS = [
  { t: '類比與數位圖傳', s: '類比／數位', html: () => `
    <p>圖傳把機上相機的畫面即時送到飛手的眼鏡。類比圖傳直接把影像訊號調變到 5.8 GHz，幾乎沒有處理延遲，但畫質低。數位圖傳先把影像壓縮成封包再送，畫質高，但多了編碼與解碼的時間。</p>
    <p>兩者在訊號變弱時的樣子完全不同：類比會慢慢出現雪花，還能勉強看；數位在門檻以上都很清楚，跌破門檻就變方塊、然後凍結。</p>
    ${ctl('v-dist', '飛行距離（km，公里）', 0.1, 6, 0.05)}${ctl('v-intf', '干擾（dB，抬高雜訊）', 0, 25, 1)}
    <div class="vx-pv"><figure><canvas id="pv-a" class="anim" aria-label="類比圖傳即時畫面"></canvas><figcaption>類比</figcaption></figure><figure><canvas id="pv-d" class="anim" aria-label="數位圖傳即時畫面"></canvas><figcaption>數位</figcaption></figure></div>
    ${res([['r-ma', '類比鏈路餘裕', '靈敏度約 −90 dBm（估計值）'], ['r-md', '數位鏈路餘裕', '靈敏度約 −95 dBm（推測）'], ['r-pr', '接收功率', '316 mW、全向天線'], ['r-st', '數位狀態', '']])}
    <table class="steps"><tr><th></th><th>類比 5.8 GHz</th><th>數位（DJI O3、Walksnail、HDZero）</th></tr>
      <tr><td>端到端延遲</td><td>約 10–20 ms</td><td>HDZero 約 10–20 ms；DJI、Walksnail 約 20–45 ms</td></tr>
      <tr><td>畫質</td><td>標準畫質，約 480 線（NTSC）</td><td>720p–1080p（O3：1080p/100fps）</td></tr>
      <tr><td>訊號變弱</td><td>雪花、顏色消失，逐漸變差</td><td>方塊、碼率下降；再弱就凍結</td></tr>
      <tr><td>延遲是否固定</td><td>固定</td><td>HDZero 固定；DJI、Walksnail 隨碼率與重傳變動</td></tr></table>
    ${fx('P<sub>r</sub> = P<sub>t</sub> + G<sub>t</sub> + G<sub>r</sub> − L − FSPL', 'c-pr0')}
    ${gloss([['VTX', '圖傳發射機（video transmitter）：裝在機上，把相機畫面送出去。'], ['鏈路餘裕', '接收功率比靈敏度多出多少（link margin，dB）；越大越穩。'], ['碼率', '每秒傳多少資料（bitrate，Mbps）；訊號弱時數位系統會自動降碼率。']])}
    <ul class="simple small"><li>拉遠距離或加干擾：左邊雪花漸增，右邊先變方塊、再凍結。</li><li>3D 中虛線顏色代表數位鏈路餘裕：綠色 ≥ 10 dB、橘色 0–10 dB、紅色斷訊。</li><li>遙控器與數傳是另外的無線鏈路，見 <button type="button" class="linkish" data-comms="3">第 9 節 鏈路預算</button>。</li>
    <li class="adv-only">DJI、Walksnail 為雙向鏈路，會重送遺失封包，因此畫質穩但延遲會變動；HDZero 與類比一樣是單向廣播，延遲固定。</li></ul>` },
  { t: '頻段與頻道', s: '頻道', html: () => `
    <p>5.8 GHz 頻段被切成好幾個頻道。同場有好幾位飛手時，每個人要用不同頻道。兩個頻道太近，訊號會互相「滲」到對方，畫面出現橫紋與鬼影。</p>
    <p>Raceband 把 8 個頻道排成每格相隔 37 MHz，是比賽最常用的頻道表。</p>
    <div class="ctl"><label>頻道表</label>${seg('v-band', [['R', 'Raceband'], ['A', 'Band A']], ms.band)}</div>
    <div class="ctl"><label>你的頻道</label>${seg('v-ch', [1, 2, 3, 4, 5, 6, 7, 8].map(i => [i, String(i)]), ms.ch)}</div>
    ${ctl('v-npil', '同場其他飛手', 0, 7, 1)}
    <canvas id="cv-spec" class="anim" style="height:170px" aria-label="5.8 GHz 頻譜"></canvas>
    <div class="legend-row"><span style="--c:#1c7ed6">你的頻道</span><span style="--c:#868e96">其他飛手（Raceband）</span><span style="--c:#e03131">重疊干擾</span></div>
    <div class="vx-pv one"><figure><canvas id="pv-x" class="anim" aria-label="受相鄰頻道干擾的類比畫面"></canvas><figcaption>你的類比畫面</figcaption></figure></div>
    ${res([['r-f', '中心頻率', ''], ['r-near', '最近的其他飛手', '相隔越遠越好'], ['r-ix', '干擾程度', '估計值'], ['r-ism', 'ISM 頻段', '5725–5850 MHz']])}
    ${gloss([['頻道', '頻段中的一段固定頻率（channel，MHz）。'], ['ISM 頻段', '工業、科學、醫療用的免執照頻段（industrial, scientific and medical）；5.8 GHz 這段為 5725–5850 MHz。'], ['Raceband', 'FPV 比賽常用的 8 頻道表（R1–R8，5658–5917 MHz）。']])}
    <ul class="simple small"><li>點不同頻道：頻譜圖上的藍色峰移動，3D 中與你頻道太近的飛機變紅，下方畫面的橫紋跟著變多或消失。</li><li>Band A 頻道間隔只有 20 MHz，多人同飛時比 Raceband 容易互相干擾。</li><li>R1、R2、R7、R8 不在 ISM 頻段內，許多地區需業餘無線電執照才能使用；請依當地法規。</li>
    <li class="adv-only">干擾程度用高斯近似：I = exp(−(Δf ÷ 22 MHz)²)，22 MHz 為類比 FM 影像主瓣寬的推測值；相隔 37 MHz 時約 6%。</li></ul>` },
  { t: '天線與極化', s: '天線', html: () => `
    <p>天線不是往每個方向都一樣強。直立的偶極天線像一個甜甜圈：側邊最強，正上方與正下方幾乎收不到。平板天線（patch）則像手電筒，只往前方集中。</p>
    <p>電場振動的方向叫極化。線性極化的兩支天線要互相平行；飛機一傾斜就會失配。圓極化（RHCP 右旋、LHCP 左旋）的電場邊走邊旋轉，飛機怎麼滾轉都收得到，但兩端旋向必須相同。</p>
    <div class="ctl"><label>機上天線</label>${seg('v-ant', [['lin', '線性偶極'], ['rhcp', 'RHCP 蘑菇頭']], ms.ant)}</div>
    <div class="ctl"><label>眼鏡天線</label>${seg('v-gant', [['omni', '全向'], ['patch', '平板']], ms.gant)}</div>
    <div class="ctl"><label>眼鏡極化</label>${seg('v-gpol', [['lin', '線性'], ['rhcp', 'RHCP'], ['lhcp', 'LHCP']], ms.gpol)}</div>
    ${ctl('v-roll', '機身滾轉', -90, 90, 1)}${ctl('v-pitch', '機身俯仰（往前壓）', 0, 80, 1)}${ctl('v-yaw', '飛手轉頭', -150, 150, 1)}
    ${res([['r-gt', '機上天線朝向眼鏡的增益', ''], ['r-gr', '眼鏡天線朝向飛機的增益', ''], ['r-plf', '極化損失', ''], ['r-tot', '合計（相對最佳）', '每差 6 dB，距離約減半']])}
    ${fx('偶極：G(θ) = 2.15 + 20 log[cos(π/2 · cos θ) ÷ sin θ] dBi', 'c-dip')}
    ${fx('線性對線性：PLF = 20 log |cos Δψ|；線性對圓極化：−3 dB', 'c-plf')}
    ${gloss([['dBi', '相對理想全向天線的增益（dB isotropic）。'], ['θ', '方向與天線軸的夾角。'], ['Δψ', '兩支線性天線電場方向的夾角。'], ['RHCP／LHCP', '右旋／左旋圓極化（right/left-hand circular polarization）。'], ['PLF', '極化失配損失（polarization loss factor，dB）。']])}
    <ul class="simple small"><li>橘色網格是機上天線的場型，跟著飛機一起轉；藍色是眼鏡天線的場型。紅色箭頭是傳過去的電場方向：線性時在同一平面來回擺，圓極化時邊走邊轉。</li><li>往前壓得很深時，機上天線的「洞」（軸向）會對到飛手，訊號掉很多；把天線斜裝可以減輕。</li><li>旋向相反（RHCP 對 LHCP）理論上收不到，實際天線約損失 15–20 dB（估計值）。</li>
    <li class="adv-only">圓極化還能減弱多路徑：訊號經地面或牆壁反射一次後旋向反轉，被同旋向天線大幅衰減。</li></ul>` },
  { t: '發射功率與距離', s: '功率', html: () => `
    <p>發射功率越大，能飛得越遠，但不是倍數關係：功率加 4 倍，距離只加 1 倍。原因是訊號往四面八方擴散，距離加倍時，能量攤到 4 倍的面積上。</p>
    <p>接收功率要比接收機能收到的最小訊號（靈敏度）多出 10 dB 左右的餘裕，才能應付轉彎遮擋、反射與干擾。</p>
    ${ctl('v-pt', '發射功率', 14, 30, 1)}${ctl('v-dkm', '飛行距離', 0.1, 10, 0.05)}
    <div class="ctl"><label>眼鏡天線</label>${seg('v-gr', [[2, '全向 2 dBi'], [8, '平板 8 dBi'], [14, '定向 14 dBi']], ms.gr)}</div>
    <div class="ctl"><label>接收端</label>${seg('v-rx', [['a', '類比（−90 dBm）'], ['d', '數位（−95 dBm）']], ms.rx)}</div>
    <canvas id="cv-mg" class="anim" style="height:190px" aria-label="接收功率與距離"></canvas>
    <div class="legend-row"><span style="--c:#1c7ed6">接收功率</span><span style="--c:#e03131">靈敏度</span><span style="--c:#f08c00">靈敏度 + 10 dB</span></div>
    ${res([['r-mw', '發射功率', ''], ['r-fs', '路徑損耗', '5.8 GHz 自由空間'], ['r-mg', '鏈路餘裕', '建議 ≥ 10 dB'], ['r-rg', '可用距離（餘裕 10 dB）', '自由空間，實際較短']])}
    ${fx('FSPL = 20 log d + 20 log f + 32.44（d：km，f：MHz）', 'c-fs')}
    ${fx('P<sub>r</sub> = P<sub>t</sub> + 2 + G<sub>r</sub> − 3 − FSPL', 'c-pr')}
    ${fx('d<sub>max</sub> = 10<sup>(P<sub>t</sub> + G<sub>t</sub> + G<sub>r</sub> − L − S − 10 − 107.7) ÷ 20</sup> km', 'c-dm')}
    ${gloss([['P<sub>t</sub>', '發射功率（dBm）：25 mW = 14 dBm、200 mW = 23 dBm、1 W = 30 dBm。'], ['FSPL', '自由空間路徑損耗（free-space path loss，dB）；5.8 GHz、1 km 約 107.7 dB。'], ['G<sub>t</sub>', '機上天線增益，取 2 dBi（估計值）。'], ['L', '線材、接頭與機身遮擋損失，取 3 dB（估計值）。'], ['S', '接收靈敏度（dBm，估計值）。']])}
    <ul class="simple small"><li>3D 地面的綠圈是可用距離（以飛手為圓心），灰圈是 0.5、1、2、5、10 km 刻度；距離以平方根壓縮顯示。</li><li>調高功率：綠圈變大；把飛機拉出綠圈，虛線變紅。</li><li>比賽常限 25 mW，避免干擾別人；長程飛行常用 400 mW 以上。可用功率依各國法規。</li>
    <li class="adv-only">5.8 GHz 波長約 5 cm，比 2.4 GHz 遙控訊號更容易被樹葉、建築擋住，所以圖傳通常比遙控先斷。</li></ul>` },
  { t: '延遲鏈', s: '延遲', html: () => `
    <p>從鏡頭看到一個畫面，到眼鏡裡亮起來，要經過五站：相機讀出影像、編碼壓縮、無線傳送、解碼還原、螢幕顯示。每一站都花一點時間，加起來就是端到端延遲（glass-to-glass latency）。</p>
    <p>延遲的期間飛機還在往前飛。你在眼鏡裡看到的，永遠是飛機「剛才」的位置。</p>
    <div class="ctl"><label>系統</label>${seg('v-sys', [['analog', '類比'], ['hdz', 'HDZero'], ['o3', 'O3'], ['ws', 'Walksnail']], ms.sys)}</div>
    ${ctl('v-fps', '幀率（fps，每秒畫格）', 30, 120, 1)}${ctl('v-v', '飛行速度', 5, 40, 1)}
    <canvas id="cv-lat" class="anim" style="height:200px" aria-label="四種圖傳的延遲分段"></canvas>
    <div class="legend-row">${SEGS.map(([n, c]) => `<span style="--c:${c}">${n}</span>`).join('')}</div>
    ${res([['r-lat', '端到端延遲', '五段相加，估計值'], ['r-lag', '延遲期間飛過的距離', '速度 × 延遲'], ['r-fpsx', '一個畫格的時間', '1000 ÷ fps']])}
    ${fx('t<sub>total</sub> = t<sub>相機</sub> + t<sub>編碼</sub> + t<sub>無線</sub> + t<sub>解碼</sub> + t<sub>顯示</sub>', 'c-lat')}
    ${fx('Δx = v × t<sub>total</sub>', 'c-lag')}
    ${gloss([['glass-to-glass', '鏡頭玻璃到螢幕玻璃的總延遲（ms）。'], ['編碼', '把畫面壓縮成較少的資料（H.264／H.265）；需要等一部分畫面到齊才能壓。'], ['fps', '每秒畫格數（frames per second）。']])}
    <ul class="simple small"><li>3D 中的黃色光點依序走過五站；灰色半透明的飛機是「眼鏡裡看到的位置」，實際飛機已經在前面。調高速度或換延遲大的系統，兩者距離拉開。</li><li>類比固定約 60 圖場/秒（NTSC），幀率滑桿只影響數位系統。</li><li>分段數字是依總延遲拆出的估計值；總延遲對照：DJI O3 官方低至 30 ms；Walksnail 約 20–45 ms；HDZero 與類比約 10–20 ms。</li>
    <li class="adv-only">HDZero 不做整格壓縮，邊讀邊送，所以延遲固定且小於一格（推測，依廠商說明）；DJI 以 H.265 整格壓縮，畫質高但需要等待。</li></ul>
    ${REFS}` },
];
// 先備與白話（prereq.js 的 ADV.layer 讀取）
const LL = (lv, pre, easy, keep) => ({ lv, pre, easy, keep });
if (window.LAYERS) window.LAYERS.vtx = [
  LL('b', [], '類比：雪花慢慢變多。數位：清楚到最後一刻，然後變方塊、凍結。', 4),
  LL('b', [], '每位飛手用不同頻道；頻道太近，畫面就互相干擾。', 2),
  LL('b', ['db'], '天線有方向性；兩端的極化（電場方向）要對上，訊號才收得好。', 4),
  LL('b', ['db'], '功率加 4 倍，距離才加 1 倍；還要留 10 dB 餘裕。', 4),
  LL('b', [], '五站延遲加起來，就是你在眼鏡裡「慢看到」的時間。', 3),
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: () => [SC(ms.dist) / 2, 3, 0], d: [0.15, 0.45, 1], r: () => Math.max(9, SC(ms.dist) * 0.62) },
  { t: () => [10, 4, 0], d: [0.1, 0.8, 1], r: () => 15 },
  { t: () => [4.5, 3.4, 0], d: [0.3, 0.6, 1], r: () => 7 },
  { t: () => [0, 0, 0], d: [0.2, 1.1, 1], r: () => Math.max(14, Math.min(60, Math.max(SC(rangeKm()), SC(ms.dkm)) * 1.1)) },
  { t: () => [4.5, 3.5, 0], d: [0.1, 0.35, 1], r: () => 7 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ms.step], tn = Math.tan(camera.fov * Math.PI / 360), r = s.r(), dist = Math.max(r * 0.75 / tn, r / (tn * camera.aspect)) * 1.08;
  const t = new THREE.Vector3(...s.t()), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const wp = o => o.getWorldPosition(new THREE.Vector3());
const gogW = () => gog.localToWorld(GOG_ANT.clone());
const LABELS = [
  () => [['圖傳（VTX）', wp(drone.userData.vtx).toArray()], ['相機', wp(drone.userData.cam).toArray()], ['飛手眼鏡', gogW().toArray()], [fmt(ms.dist, 2) + ' km', linkMid().toArray(), 'dim']],
  () => [['你（第 ' + ms.ch + ' 頻道）', wp(drone).add(new THREE.Vector3(0, 1.2, 0)).toArray()], ...others.filter(o => o.q.visible).map(o => [o.lab, o.q.position.clone().add(new THREE.Vector3(0, 1, 0)).toArray(), o.bad ? 'warn' : 'dim'])],
  () => [['機上天線場型', wp(dPat).add(new THREE.Vector3(0, 0.6, 0)).toArray()], ['眼鏡天線場型', wp(gPat).add(new THREE.Vector3(0, 1.2, 0)).toArray()]],
  () => [['可用距離 ' + fmt(rangeKm(), 1) + ' km', [SC(rangeKm()) * 0.71, 0.3, SC(rangeKm()) * 0.71]], ['飛手', [0, 3.6, 0]], ...ticks.filter(t => t.visible).map(t => [t.userData.km + ' km', [SC(t.userData.km), 0.2, 0], 'dim'])],
  () => [['實際位置', wp(drone).add(new THREE.Vector3(0, 0.9, 0)).toArray()], ['眼鏡裡看到', ghost.position.clone().add(new THREE.Vector3(0, -0.8, 0)).toArray(), 'dim'], ['相機', wp(drone.userData.cam).toArray()], ['VTX', wp(drone.userData.vtx).toArray()], ['眼鏡', gogW().toArray()]],
];
const linkMid = () => wp(drone.userData.ant).add(gogW()).multiplyScalar(0.5);

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[ms.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">9 · 圖傳原理</div><h2>圖傳</h2><p class="sub">5.8 GHz · 類比與數位 · 天線 · 延遲</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === ms.step}" title="${s.t}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
    <div class="step-body"><div class="step-k">步驟 ${ms.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="v-prev" ${ms.step ? '' : 'disabled'}>← 上一步</button>
    <button type="button" class="tool-btn primary" id="v-fwd">${ms.step < n - 1 ? `下一步：${STEPS[ms.step + 1].t} →` : '下一節：10 機架原理 →'}</button></div>`;
  window.ADV && window.ADV.layer(info, 'vtx', ms.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('v-prev').addEventListener('click', () => go(ms.step - 1));
  q('v-fwd').addEventListener('click', () => ms.step < n - 1 ? go(ms.step + 1) : window.LINK && window.LINK.go('frame', { step: 0 }));
  bind([['v-dist', 'dist'], ['v-intf', 'intf'], ['v-npil', 'npil'], ['v-roll', 'roll'], ['v-pitch', 'pitch'], ['v-yaw', 'yaw'], ['v-pt', 'pt'], ['v-dkm', 'dkm'], ['v-fps', 'fps'], ['v-v', 'v']], ms, update);
  segBind('v-band', ms, 'band', update, false); segBind('v-ch', ms, 'ch', update);
  segBind('v-ant', ms, 'ant', update, false); segBind('v-gant', ms, 'gant', update, false); segBind('v-gpol', ms, 'gpol', update, false);
  segBind('v-gr', ms, 'gr', update); segBind('v-rx', ms, 'rx', update, false); segBind('v-sys', ms, 'sys', update, false);
  info.scrollTop = 0; update();
}
function go(k) { ms.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); }
const back = () => window.LINK && window.LINK.go('drone', { open: (ms.ctx && ms.ctx.part) || 'telem:main' });
info.addEventListener('click', e => { if (e.target.closest('[data-up]')) back(); const c = e.target.closest('[data-comms]'); if (c && window.LINK) window.LINK.go('comms', { step: +c.dataset.comms }); });

// ---------- 計算 ----------
const P0 = { pt: 25, gt: 2, gr: 2 };
const prAt = (dkm, pt, gr) => pt + 2 + gr - LOSS - fspl(dkm);
function rangeKm() { return Math.pow(10, (ms.pt + 2 + ms.gr - LOSS - SENS[ms.rx] - 10 - fspl(1)) / 20); }
const freqOf = (band, ch) => (band === 'A' ? BANDA : RACE)[ch - 1];
function interf() {
  const f = freqOf(ms.band, ms.ch); let best = null;
  for (let i = 0; i < ms.npil; i++) { const fo = RACE[OTHERS[i]], df = Math.abs(fo - f); if (!best || df < best.df) best = { df, fo, i }; }
  const I = best ? Math.exp(-Math.pow(best.df / 22, 2)) : 0;
  return { f, best, I };
}
// 天線幾何：方向向量 → 增益與極化
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function antennaLink() {
  scene.updateMatrixWorld(true);
  const a = drone.userData.ant, aw = wp(a), gw = gogW();
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(a.getWorldQuaternion(_q)).normalize();
  const toG = gw.clone().sub(aw).normalize();
  const cD = axis.dot(toG);
  const Gt = ms.ant === 'lin' ? dipoleG(0, cD) : mushG(0, cD);
  const toD = toG.clone().negate(), gq = gog.getWorldQuaternion(_q);
  const local = toD.clone().applyQuaternion(gq.clone().invert());
  const Gr = ms.gant === 'patch' ? patchG(local.x) : (ms.gpol === 'lin' ? dipoleG(0, local.y) : mushG(0, local.y));
  // 極化
  let plf = 0, dpsi = 0;
  const eD = axis.clone().sub(toG.clone().multiplyScalar(cD)).normalize();
  const gAx = new THREE.Vector3(0, 1, 0).applyQuaternion(gq); const eG = gAx.clone().sub(toG.clone().multiplyScalar(gAx.dot(toG))).normalize();
  if (ms.ant === 'lin' && ms.gpol === 'lin') { const c = Math.abs(eD.dot(eG)); dpsi = Math.acos(Math.min(1, c)) / D2R; plf = Math.max(-25, 20 * Math.log10(Math.max(1e-3, c))); }
  else if (ms.ant === 'lin' || ms.gpol === 'lin') plf = -3;
  else plf = ms.gpol === 'rhcp' ? -0.5 : -17;
  return { Gt, Gr, plf, dpsi, eD, toG, aw, gw };
}

function update() {
  // 1 類比與數位
  const Pr0 = prAt(ms.dist, P0.pt, P0.gr), mA = Pr0 - (SENS.a + ms.intf), mD = Pr0 - (SENS.d + ms.intf);
  put('o-v-dist', fmt(ms.dist, 2) + ' km'); put('o-v-intf', '+' + fmt(ms.intf) + ' dB');
  put('r-pr', fmt(Pr0, 1) + ' dBm'); put('r-ma', fmt(mA, 1) + ' dB', mA < 10); put('r-md', fmt(mD, 1) + ' dB', mD < 10);
  const dState = mD >= 8 ? '清楚（碼率充足）' : mD >= 0 ? '降碼率、出現方塊' : '凍結／斷訊';
  put('r-st', dState, mD < 8);
  put('c-pr0', `= 25 + 2 + 2 − 3 − ${fmt(fspl(ms.dist), 1)} = <b>${fmt(Pr0, 1)} dBm</b>`);
  pv.mA = mA; pv.mD = mD;
  // 2 頻道
  const it = interf();
  put('o-v-npil', fmt(ms.npil) + ' 位');
  put('r-f', fmt(it.f) + ' MHz'); put('r-near', it.best ? `${fmt(it.best.df)} MHz（${fmt(it.best.fo)} MHz）` : '無', it.best && it.best.df < 37);
  put('r-ix', it.I > 0.5 ? '嚴重' : it.I > 0.15 ? '明顯' : it.I > 0.02 ? '輕微' : '幾乎沒有', it.I > 0.15);
  put('r-ism', it.f >= 5725 && it.f <= 5850 ? '在內' : '在外（需確認法規）', !(it.f >= 5725 && it.f <= 5850));
  pv.I = it.I;
  const csp = q('cv-spec'); if (csp && csp.offsetParent) drawSpec(csp, it);
  // 3 天線（3D 姿態先更新，再算幾何）
  put('o-v-roll', fmt(ms.roll) + '°'); put('o-v-pitch', fmt(ms.pitch) + '°'); put('o-v-yaw', fmt(ms.yaw) + '°');
  pose();
  const A = antennaLink(), best = (ms.ant === 'lin' ? 2.15 : 1.5) + (ms.gant === 'patch' ? 8 : ms.gpol === 'lin' ? 2.15 : 1.5);
  const tot = A.Gt + A.Gr + A.plf;
  put('r-gt', fmt(A.Gt, 1) + ' dBi', A.Gt < -3); put('r-gr', fmt(A.Gr, 1) + ' dBi', A.Gr < -3); put('r-plf', fmt(A.plf, 1) + ' dB', A.plf < -6);
  put('r-tot', `${fmt(tot - best, 1)} dB（距離 ×${fmt(Math.pow(10, (tot - best) / 20), 2)}）`, tot - best < -6);
  put('c-dip', `θ = ${fmt(Math.acos(Math.max(-1, Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(drone.userData.ant.getWorldQuaternion(_q)).dot(A.toG)))) / D2R, 0)}° → <b>${fmt(A.Gt, 1)} dBi</b>`);
  put('c-plf', ms.ant === 'lin' && ms.gpol === 'lin' ? `Δψ = ${fmt(A.dpsi, 0)}° → <b>${fmt(A.plf, 1)} dB</b>` : `<b>${fmt(A.plf, 1)} dB</b>`);
  shapePattern(dPat, ms.ant === 'lin' ? dipoleG : mushG, 1.8);
  shapePattern(gPat, ms.gant === 'patch' ? patchG : ms.gpol === 'lin' ? dipoleG : mushG, 1.6);
  dPat.material.color.set(A.Gt < -3 ? '#e03131' : '#f08c00');
  ant.plf = A.plf; ant.lin = ms.ant === 'lin'; ant.rh = ms.ant === 'rhcp';
  drone.userData.mush.visible = ms.ant !== 'lin'; drone.userData.dip.visible = ms.ant === 'lin';
  gPatch.visible = ms.gant === 'patch'; gMush.visible = ms.gant === 'omni' && ms.gpol !== 'lin'; gLin.visible = ms.gant === 'omni' && ms.gpol === 'lin';
  // 4 功率與距離
  const Pr = prAt(ms.dkm, ms.pt, ms.gr), S = SENS[ms.rx], mg = Pr - S, rk = rangeKm();
  put('o-v-pt', fmt(ms.pt) + ' dBm'); put('o-v-dkm', fmt(ms.dkm, 2) + ' km');
  put('r-mw', fmt(Math.pow(10, ms.pt / 10)) + ' mW'); put('r-fs', fmt(fspl(ms.dkm), 1) + ' dB'); put('r-mg', fmt(mg, 1) + ' dB', mg < 10); put('r-rg', fmt(rk, 2) + ' km');
  put('c-fs', `= 20 log ${fmt(ms.dkm, 2)} + 20 log 5800 + 32.44 = <b>${fmt(fspl(ms.dkm), 1)} dB</b>`);
  put('c-pr', `= ${fmt(ms.pt)} + 2 + ${ms.gr} − 3 − ${fmt(fspl(ms.dkm), 1)} = <b>${fmt(Pr, 1)} dBm</b>`);
  put('c-dm', `= 10^((${fmt(ms.pt)} + 2 + ${ms.gr} − 3 + ${-S} − 10 − 107.7) ÷ 20) = <b>${fmt(rk, 2)} km</b>`);
  linkMargin = ms.step === 3 ? mg : ms.step === 0 ? mD : 20;
  const cmg = q('cv-mg'); if (cmg && cmg.offsetParent) drawMargin(cmg, S);
  // 5 延遲
  const segs = chain(ms.sys, ms.fps), L = segs.reduce((a, b) => a + b, 0);
  put('o-v-fps', fmt(ms.fps) + ' fps'); put('o-v-v', fmt(ms.v) + ' m/s（' + fmt(ms.v * 3.6) + ' km/h）');
  put('r-lat', fmt(L, 1) + ' ms'); put('r-lag', fmt(ms.v * L / 1000, 2) + ' m', ms.v * L / 1000 > 1); put('r-fpsx', fmt(1000 / (ms.sys === 'analog' ? 60 : ms.fps), 1) + ' ms');
  put('c-lat', `= ${segs.map(x => fmt(x, 1)).join(' + ')} = <b>${fmt(L, 1)} ms</b>（${SYS[ms.sys].n}）`);
  put('c-lag', `= ${fmt(ms.v)} × ${fmt(L / 1000, 3)} = <b>${fmt(ms.v * L / 1000, 2)} m</b>`);
  lat = { segs, L };
  const cl = q('cv-lat'); if (cl && cl.offsetParent) drawLat(cl);
  linkLine.material.color.set(mcol(linkMargin));
}
let linkMargin = 20, lat = { segs: [0, 0, 0, 0, 0], L: 0 };
const ant = { plf: 0, lin: false, rh: true };

// ---------- 3D 姿態 ----------
function dronePos() {
  const st = ms.step;
  if (st === 0) return new THREE.Vector3(SC(ms.dist), HGT, 0);
  if (st === 1) return new THREE.Vector3(9, HGT, 0);
  if (st === 2) return new THREE.Vector3(9, 4, 0);
  if (st === 3) return new THREE.Vector3(SC(ms.dkm), HGT, 0);
  return new THREE.Vector3(9, 4, 0);
}
function pose() {
  droneG.position.copy(dronePos());
  // 機頭朝 +x（離開飛手）；步驟 3 才套用滑桿姿態，其餘步驟固定前壓 20°
  const r = ms.step === 2 ? ms.roll : 0, p = ms.step === 2 ? ms.pitch : 20;
  drone.rotation.set(r * D2R, 0, -p * D2R, 'XYZ');
  head.rotation.y = (ms.step === 2 ? ms.yaw : 0) * D2R;
}

// ---------- 說明欄小圖 ----------
function drawSpec(cv, it) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 30, B = 18, f0 = 5630, f1 = 5950, X = f => L + (f - f0) / (f1 - f0) * (w - L - 8), Y = v => h - B - v * (h - B - 14);
  g.fillStyle = 'rgba(47,158,68,.08)'; g.fillRect(X(5725), 0, X(5850) - X(5725), h - B);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('ISM 5725–5850', (X(5725) + X(5850)) / 2, 10);
  g.strokeStyle = line; g.beginPath(); g.moveTo(L, h - B); g.lineTo(w - 8, h - B); g.stroke();
  const bump = (fc, col, fill) => { g.beginPath(); for (let f = fc - 45; f <= fc + 45; f += 1) { const v = Math.exp(-Math.pow((f - fc) / 13, 2)); f === fc - 45 ? g.moveTo(X(f), Y(v)) : g.lineTo(X(f), Y(v)); }
    g.strokeStyle = col; g.lineWidth = 2; g.stroke(); if (fill) { g.lineTo(X(fc + 45), Y(0)); g.lineTo(X(fc - 45), Y(0)); g.fillStyle = fill; g.fill(); } };
  for (let i = 0; i < ms.npil; i++) bump(RACE[OTHERS[i]], '#868e96', 'rgba(134,142,150,.12)');
  // 重疊區：min(自己, 他人)
  for (let i = 0; i < ms.npil; i++) { const fo = RACE[OTHERS[i]]; if (Math.abs(fo - it.f) > 60) continue;
    g.beginPath(); g.moveTo(X(Math.min(fo, it.f) - 45), Y(0));
    for (let f = Math.min(fo, it.f) - 45; f <= Math.max(fo, it.f) + 45; f += 1) g.lineTo(X(f), Y(Math.min(Math.exp(-Math.pow((f - it.f) / 13, 2)), Math.exp(-Math.pow((f - fo) / 13, 2)))));
    g.lineTo(X(Math.max(fo, it.f) + 45), Y(0)); g.fillStyle = 'rgba(224,49,49,.55)'; g.fill(); }
  bump(it.f, '#1c7ed6', 'rgba(28,126,214,.18)');
  g.fillStyle = '#1c7ed6'; g.font = '600 11px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.fillText(`${ms.band === 'A' ? 'A' : 'R'}${ms.ch} ${it.f}`, X(it.f), Y(1) - 2);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center';
  RACE.forEach((f, i) => g.fillText('R' + (i + 1), X(f), h - 4));
  g.textAlign = 'left'; g.fillText('MHz', 2, h - 4);
}
function drawMargin(cv, S) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 56, B = 18, R = 8;
  const x0 = Math.log10(0.05), x1 = Math.log10(20), y0 = -110, y1 = -40;
  const X = d => L + (Math.log10(d) - x0) / (x1 - x0) * (w - L - R), Y = p => h - B - (p - y0) / (y1 - y0) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [-100, -80, -60].forEach(p => { g.beginPath(); g.moveTo(L, Y(p)); g.lineTo(w - R, Y(p)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [-100, -80, -60].forEach(p => g.fillText(p + ' dBm', L - 3, Y(p) + 3));
  g.textAlign = 'center'; [0.1, 1, 10].forEach(d => g.fillText(d + ' km', X(d), h - 4));
  // 可用區（綠）與不可用（紅）
  g.fillStyle = 'rgba(224,49,49,.08)'; g.fillRect(L, Y(S), w - L - R, h - B - Y(S));
  g.strokeStyle = '#e03131'; g.setLineDash([]); g.beginPath(); g.moveTo(L, Y(S)); g.lineTo(w - R, Y(S)); g.stroke();
  g.strokeStyle = '#f08c00'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(S + 10)); g.lineTo(w - R, Y(S + 10)); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#1c7ed6'; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k <= 120; k++) { const d = Math.pow(10, x0 + (x1 - x0) * k / 120), p = prAt(d, ms.pt, ms.gr); k ? g.lineTo(X(d), Y(Math.max(y0, Math.min(y1, p)))) : g.moveTo(X(d), Y(Math.max(y0, Math.min(y1, p)))); } g.stroke();
  const rk = rangeKm(); if (rk > 0.05 && rk < 20) { g.strokeStyle = '#2f9e44'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(rk), Y(y0)); g.lineTo(X(rk), Y(S + 10)); g.stroke();
    g.fillStyle = '#2f9e44'; g.textAlign = 'left'; g.font = '600 10px "Noto Sans TC", sans-serif'; g.fillText('可用距離 ' + fmt(rk, 2) + ' km', Math.min(X(rk) + 4, w - 110), Y(y0) - 4); }
  const p = prAt(ms.dkm, ms.pt, ms.gr), mg = p - S;
  // 餘裕箭頭
  g.strokeStyle = mcol(mg); g.lineWidth = 2; g.beginPath(); g.moveTo(X(ms.dkm), Y(Math.max(y0, Math.min(y1, p)))); g.lineTo(X(ms.dkm), Y(S)); g.stroke();
  g.fillStyle = mcol(mg); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(ms.dkm), Y(Math.max(y0, Math.min(y1, p))), 5, 0, TAU); g.fill(); g.stroke();
  g.font = 'bold 11px "Noto Sans TC", sans-serif'; g.textAlign = X(ms.dkm) > w * 0.6 ? 'right' : 'left'; g.fillText(`餘裕 ${fmt(mg, 1)} dB`, X(ms.dkm) + (X(ms.dkm) > w * 0.6 ? -8 : 8), Y((Math.max(y0, Math.min(y1, p)) + S) / 2));
}
function drawLat(cv) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 104, R = 46, top = 6, rows = Object.keys(SYS), rh = (h - top - 22) / rows.length;
  const xmax = 60, X = v => L + v / xmax * (w - L - R);
  g.strokeStyle = line; g.lineWidth = 1; g.font = '10px IBM Plex Mono, monospace'; g.fillStyle = muted; g.textAlign = 'center';
  [0, 20, 40, 60].forEach(v => { g.beginPath(); g.moveTo(X(v), top); g.lineTo(X(v), h - 18); g.stroke(); g.fillText(v + ' ms', X(v), h - 5); });
  rows.forEach((k, i) => { const segs = chain(k, ms.fps), y = top + i * rh + rh * 0.18, bh = rh * 0.64, sel = k === ms.sys;
    g.globalAlpha = sel ? 1 : 0.4; let x = 0;
    segs.forEach((s, j) => { g.fillStyle = SEGS[j][1]; g.fillRect(X(x), y, Math.max(0, X(x + s) - X(x)), bh); x += s; });
    if (sel) { g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.strokeRect(X(0), y, X(x) - X(0), bh); }
    g.globalAlpha = 1; g.fillStyle = sel ? ink : muted; g.font = (sel ? '600 ' : '') + '11px "Noto Sans TC", sans-serif'; g.textAlign = 'right'; g.fillText(SYS[k].n, L - 6, y + bh * 0.7);
    g.textAlign = 'left'; g.font = '10px IBM Plex Mono, monospace'; g.fillText(fmt(x, 1), X(Math.min(x, xmax)) + 4, y + bh * 0.7); });
}

// ---------- FPV 即時畫面（說明欄小畫面） ----------
const pv = { mA: 20, mD: 20, I: 0, t: 0, frozen: null, frozenAt: 0, last: 0 };
const PW = 192, PH = 108;
const src = document.createElement('canvas'); src.width = PW; src.height = PH; const sg = src.getContext('2d', { willReadFrequently: true });
const tiny = document.createElement('canvas'); const tg = tiny.getContext('2d');
function fpvScene(g, t) {
  const roll = Math.sin(t * 0.7) * 0.25, hz = PH * (0.45 + Math.sin(t * 0.4) * 0.06);
  g.save(); g.translate(PW / 2, hz); g.rotate(roll);
  const sky = g.createLinearGradient(0, -PH, 0, 0); sky.addColorStop(0, '#4dabf7'); sky.addColorStop(1, '#d0ebff'); g.fillStyle = sky; g.fillRect(-PW, -PH * 1.5, PW * 2, PH * 1.5);
  g.fillStyle = '#69db7c'; g.fillRect(-PW, 0, PW * 2, PH * 1.5);
  g.strokeStyle = 'rgba(43,138,62,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) { const z = ((i - (t * 2.2) % 1) + 1) / 10, y = 4 / Math.max(0.05, 1 - z * 0.95); if (y > PH * 1.4) continue; g.beginPath(); g.moveTo(-PW, y); g.lineTo(PW, y); g.stroke(); }
  for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(i * 4, 0); g.lineTo(i * 60, PH * 1.4); g.stroke(); }
  // 樹
  for (let i = 0; i < 6; i++) { const x = ((i * 53 - t * 18) % (PW * 1.6)) - PW * 0.8; g.fillStyle = '#2b8a3e'; g.beginPath(); g.moveTo(x, -16); g.lineTo(x - 6, 0); g.lineTo(x + 6, 0); g.fill(); }
  // 賽門：由遠而近
  const k = (t * 0.45) % 1, s = 6 + 120 * k * k, gx = Math.sin(t * 0.3) * 20 * (1 - k);
  g.strokeStyle = '#ff7a1a'; g.lineWidth = Math.max(1.5, s * 0.08); g.strokeRect(gx - s / 2, -s * 0.8, s, s * 0.8);
  g.restore();
}
function drawPreview(cv, mode, now) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
  const t = pv.t;
  if (mode === 'a' || mode === 'x') {
    fpvScene(sg, t);
    const n = mode === 'a' ? Math.pow(Math.max(0, Math.min(1, 1 - (pv.mA + 4) / 20)), 1.6) : 0, I = mode === 'x' ? pv.I : 0;
    const img = sg.getImageData(0, 0, PW, PH), d = img.data, out = sg.createImageData(PW, PH), o = out.data;
    const shiftRow = y => { let s = 0; if (n > 0.45) s += Math.round((Math.random() - 0.5) * 30 * (n - 0.45)); if (I > 0.05) s += Math.round(Math.sin(y * 0.35 + t * 9) * 5 * I); return s; };
    const roll = n > 0.8 ? Math.floor((t * 60) % PH) : -1;
    for (let y = 0; y < PH; y++) { const sh = shiftRow(y), band = I > 0.02 ? 0.5 + 0.5 * Math.sin(y * 0.5 - t * 14) : 0;
      for (let x = 0; x < PW; x++) { const xs = Math.min(PW - 1, Math.max(0, x + sh)), i = (y * PW + xs) * 4, j = (y * PW + x) * 4;
        let r = d[i], gg = d[i + 1], b = d[i + 2]; const lum = 0.3 * r + 0.59 * gg + 0.11 * b, ds = Math.min(1, n * 1.3);
        r += (lum - r) * ds; gg += (lum - gg) * ds; b += (lum - b) * ds;
        const nz = (Math.random() * 255 - lum) * n;
        r += nz; gg += nz; b += nz;
        if (I > 0.02) { const gh = d[(y * PW + ((x + 37) % PW)) * 4 + 1]; r += (band * 220 - r) * I * 0.6; gg += (gh - gg) * I * 0.5; b += (band * 255 - b) * I * 0.35; }
        if (Math.abs(y - roll) < 6) { r *= 0.2; gg *= 0.2; b *= 0.2; }
        o[j] = r; o[j + 1] = gg; o[j + 2] = b; o[j + 3] = 255; } }
    sg.putImageData(out, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(src, 0, 0, cv.width, cv.height);
    osd(g, cv, mode === 'a' ? `RSSI ${fmt(Math.max(0, Math.min(99, 50 + pv.mA * 2.5)))}` : `干擾 ${fmt(I * 100)}%`, n > 0.6 || I > 0.15);
    return;
  }
  // 數位：碼率隨餘裕下降 → 方塊；餘裕 < 0 → 凍結
  const m = pv.mD;
  if (m < 0) {
    if (!pv.frozen) { pv.frozen = document.createElement('canvas'); pv.frozen.width = cv.width; pv.frozen.height = cv.height; pv.frozen.getContext('2d').drawImage(cv, 0, 0); pv.frozenAt = now; }
    g.drawImage(pv.frozen, 0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, cv.width, cv.height);
    osd(g, cv, `凍結 ${fmt((now - pv.frozenAt) / 1000, 1)} s · 訊號弱`, true); return;
  }
  pv.frozen = null;
  const blk = m >= 8 ? 1 : 1 + Math.round((8 - m) * 1.6), skip = m >= 8 ? 1 : m >= 4 ? 2 : 4;
  if (Math.floor(now / 33) % skip === 0 || !pv.last) {
    fpvScene(sg, t);
    tiny.width = Math.max(8, Math.round(PW / blk)); tiny.height = Math.max(5, Math.round(PH / blk));
    tg.imageSmoothingEnabled = true; tg.drawImage(src, 0, 0, tiny.width, tiny.height);
    g.imageSmoothingEnabled = blk === 1; g.drawImage(blk === 1 ? src : tiny, 0, 0, cv.width, cv.height);
    const br = m >= 8 ? 50 : Math.max(4, 50 * m / 8);
    osd(g, cv, `${fmt(br)} Mbps · ${m >= 8 ? '1080p' : m >= 4 ? '720p' : '480p'}`, m < 8);
    pv.last = now;
  }
}
function osd(g, cv, txt, warn) {
  const s = cv.width / 300; g.font = `${Math.round(11 * s)}px IBM Plex Mono, monospace`; g.textAlign = 'left';
  g.fillStyle = 'rgba(0,0,0,.45)'; const tw = g.measureText(txt).width; g.fillRect(4 * s, 4 * s, tw + 8 * s, 16 * s);
  g.fillStyle = warn ? '#ff8787' : '#ffffff'; g.fillText(txt, 8 * s, 16 * s);
}

// ---------- 每格動畫 ----------
let tt = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function tick(dt, now) {
  tt += dt * (reduceMotion ? 0.3 : 1); pv.t += dt;
  const st = ms.step, all = !!tween;
  pose();
  droneG.position.y += Math.sin(tt * 1.4) * 0.06;
  scene.updateMatrixWorld(true);
  // 鏈路線
  const aw = wp(drone.userData.ant), gw = gogW();
  linkLine.geometry.setFromPoints([aw, gw]); linkLine.computeLineDistances(); linkLine.material.dashOffset = -tt * 2;
  // 其他飛手
  const it = st === 1 ? interf() : null;
  others.forEach((o, i) => { const on = st === 1 && i < ms.npil; o.q.visible = on; if (!on) return;
    const a = o.a + tt * 0.25, r = 3.5 + (i % 3) * 1.4; o.q.position.set(14 + Math.cos(a) * r, 6 + (i % 2) * 1.5, Math.sin(a) * r); o.q.rotation.y = -a;
    const df = Math.abs(RACE[o.c] - it.f), bad = df < 37; o.bad = bad; o.lab = `R${o.c + 1}${bad ? '（干擾）' : ''}`;
    o.q.traverse(m => { if (m.isMesh && m.material.isMeshToonMaterial) m.material.color.set(df < 20 ? '#e03131' : bad ? '#f08c00' : '#868e96'); }); });
  // 場型與極化
  const ap = st === 2 && !all; dPat.visible = gPat.visible = ap; arrows.visible = helix.visible = ap;
  if (ap) {
    const A = antennaLink(), N = NARR, pa = arrows.geometry.attributes.position, ph = helix.geometry.attributes.position;
    const L = A.aw.distanceTo(A.gw), dir = A.gw.clone().sub(A.aw).normalize();
    const u = A.eD.lengthSq() > 0.5 ? A.eD : new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(dir, u).normalize();
    const sense = ms.ant === 'rhcp' ? 1 : 0, amp = 0.8, kk = TAU / 2.2, w = tt * 5;
    const E = (s) => { const phs = kk * s - w; return sense ? u.clone().multiplyScalar(Math.cos(phs) * amp).addScaledVector(v, Math.sin(phs) * amp) : u.clone().multiplyScalar(Math.cos(phs) * amp); };
    for (let i = 0; i < N; i++) { const s = (i + 0.5) / N * L; _a.copy(A.aw).addScaledVector(dir, s); _b.copy(_a).add(E(s)); pa.setXYZ(2 * i, _a.x, _a.y, _a.z); pa.setXYZ(2 * i + 1, _b.x, _b.y, _b.z); }
    for (let i = 0; i < 160; i++) { const s = i / 159 * L; _a.copy(A.aw).addScaledVector(dir, s).add(E(s)); ph.setXYZ(i, _a.x, _a.y, _a.z); }
    pa.needsUpdate = ph.needsUpdate = true; arrows.geometry.computeBoundingSphere(); helix.geometry.computeBoundingSphere();
    const col = A.plf > -1 ? '#2f9e44' : A.plf > -6 ? '#f08c00' : '#e03131'; arrows.material.color.set(col); helix.material.color.set(col);
  }
  // 範圍圈
  const rg = st === 3; ring.visible = disc.visible = rg;
  ticks.forEach(t => { t.visible = rg && SC(t.userData.km) < 80; t.scale.setScalar(SC(t.userData.km)); });
  if (rg) { const r = Math.min(120, SC(rangeKm())); ring.scale.setScalar(r); disc.scale.setScalar(r); const c = ms.dkm <= rangeKm() ? '#2f9e44' : '#e03131'; ring.material.color.set('#2f9e44'); disc.material.color.set(c); }
  // 延遲鏈
  const lt = st === 4 && !all; ghost.visible = trail.visible = lt; pulse.visible = lt;
  if (lt) {
    // 實際飛機沿 +z 方向來回飛；幽靈落後 v × 延遲（放大 4 倍顯示）
    const lag = Math.min(6, ms.v * lat.L / 1000 * 4);
    const cam = wp(drone.userData.cam), vtx = wp(drone.userData.vtx);
    ghost.position.copy(droneG.position).add(new THREE.Vector3(-lag, 0, 0)); ghost.rotation.copy(drone.rotation);
    trail.geometry.setFromPoints([ghost.position, droneG.position.clone()]); trail.computeLineDistances();
    // 光點：相機 → VTX → 天線 → 眼鏡；各段停留時間依延遲比例
    const pts = [cam, vtx, aw, gw, gw], segs = lat.segs, tot = Math.max(1, lat.L), cyc = 2.4, ph = (tt % cyc) / cyc * tot;
    let acc = 0, p = gw.clone();
    for (let j = 0; j < 5; j++) { const s = segs[j]; if (ph <= acc + s) { const k = s > 0 ? (ph - acc) / s : 1; p = pts[j].clone().lerp(pts[Math.min(4, j + 1)], j === 4 ? 0 : k); pulse.material.color.set(SEGS[j][1]); break; } acc += s; }
    pulse.position.copy(p);
  }
  // 飛手轉頭時眼鏡場型跟著轉（gPat 在 gog 底下，自動跟隨）
  dPat.rotation.y = 0;
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
// 距離或功率改變時鏡頭跟著拉遠（放開滑桿後）
let shotT = 0; info.addEventListener('input', e => { if (e.target.matches('#v-dist, #v-pt, #v-dkm')) { clearTimeout(shotT); shotT = setTimeout(() => goShot(), 250); } });
info.addEventListener('click', e => { if (e.target.closest('#v-gr, #v-rx')) setTimeout(() => goShot(), 0); });
function takeLink() {
  if (!active() || !window.LINK) return;
  const p = window.LINK.take('vtx'); if (p) { ms.ctx = p; if (p.step != null) ms.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  render(); goShot(true);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); goShot(true); takeLink();
const clock = new THREE.Clock();
let pvAcc = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), now = performance.now();
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt, now);
  if (tween) { const k = Math.min(1, (now - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); drawLabels(LABELS[ms.step]());
  // FPV 小畫面約 30 fps
  pvAcc += dt; if (pvAcc > 1 / 30) { pvAcc = 0;
    if (ms.step === 0) { const a = q('pv-a'), d = q('pv-d'); if (a && a.offsetParent) drawPreview(a, 'a', now); if (d && d.offsetParent) drawPreview(d, 'd', now); }
    else if (ms.step === 1) { const x = q('pv-x'); if (x && x.offsetParent) drawPreview(x, 'x', now); } }
});
