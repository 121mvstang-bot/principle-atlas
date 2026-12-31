// 原理圖鑑｜無人機 9 通訊與定位
// 沿用無人機頁的整機模型（js/drone/quad-model.js）。
// 場景 1 單位 = 0.1 m；衛星與地面站距離不依比例，只表示方向。
import * as THREE from 'three';
import { droneKit } from './drone-kit.js?v=1470';
import { realQuad, satellite, groundStation, landingPad, turf, SPIN, transmitter } from './drone-scene.js?v=1470';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1470';
import { droneGrab, proxy } from './drone-grab.js?v=1470';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1470';

const $ = id => document.getElementById(id);
const canvas = $('cmcanvas'), stage = canvas.parentElement, info = $('cminfo');
const active = () => document.body.dataset.view === 'comms';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, D2R = Math.PI / 180, C = 299792458;

// ---------- 規格 ----------
// SiK V3（Holybro 文件）：20 dBm、天線 2 dBi、靈敏度 −121 dBm @ 2 kbps、−105 dBm @ 64 kbps；序列埠預設 57600。
// R9DS：2.4 GHz、DSSS + FHSS、16 頻道跳頻、QPSK、頻寬 5 MHz（AT9S 規格）；靈敏度為估計值。
const SIK = { P: 20, G: 2, s2: -121, s64: -105, baud: 57600 };
const RADIO = { 433: { P: 20, G: 2, sens: r => SIK.s2 + 10 * Math.log10(r / 2), name: 'SiK 433 MHz' },
  915: { P: 20, G: 2, sens: r => SIK.s2 + 10 * Math.log10(r / 2), name: 'SiK 915 MHz' },
  2400: { P: 20, G: 2, sens: () => -95, name: 'R9DS 2.4 GHz（靈敏度估計值）' },
  5800: { P: 25, G: 2, sens: () => -90, name: '類比圖傳 5.8 GHz（靈敏度估計值）' } };
const ms = { step: 0, bias: 0, nsat: 8, mask: 15, uere: 3, f: 915, d: 1.0, pt: 20, rate: 64, hg: 2, ch: 1500, att: 10, pos: 5, dist: 400, soc: 40, ctx: null };

// ---------- 渲染器與材質 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1; controls.maxDistance = 150;
limitZoom(controls, canvas);   // 12/10：限制往外拉的距離、降低滾輪靈敏度（zoom-limit.js）
const K = droneKit(renderer, scene, { c: [0, 0, 0], r: 4 }), { M, outlineMat } = K;

// ---------- 無人機（整機模型） ----------
const DRONE = new THREE.Vector3(0, 0, 0), HOME = new THREE.Vector3(0, 0, 0);   // HOME：第 8 步斷線的位置
const body = new THREE.Group(); body.position.copy(DRONE); scene.add(body);
const PARTS = { gps: new THREE.Vector3(0, 1.5, 0), rx: new THREE.Vector3(0.3, 0, 0.6), telem: new THREE.Vector3(0.3, 0.3, -0.6) };
// 三個無線電零件用課文的顏色（藍 GPS、綠接收機、紫數傳），其他零件保留材質、把鮮豔的顏色改成灰
const COL = { rx: '#2f9e44', telem: '#7048e8', gps: '#1c7ed6' }, MUTE = { tpu: '#7d858f', red: '#8b939d', yellow: '#aeb4bb', blue: '#aeb4bb', pack: '#5d6672', prop: '#8d96a3' };
const KEEP = new Set(['gold', 'ivory', 'label', 'steel']);
let RQ = null, modelTried = false;
function loadModel() {   // 整機模型由程式產生（js/drone/quad-model.js）；機頭轉到 −x
  if (modelTried) return; modelTried = true;
  setTimeout(() => { RQ = realQuad(K, { skip: p => p.part === 'motor' && /copper|silver|dark/.test(p.mat) || (p.mat === 'steel' && p.sys !== 'motor'), paint: p => (COL[p.part] && !p.wire && !KEEP.has(p.mat) ? COL[p.part] : MUTE[p.mat] || null) });
    RQ.root.rotation.y = Math.PI; RQ.root.position.y = -0.35; body.add(RQ.root); body.updateMatrixWorld(true);
    const at = (x, y, z) => new THREE.Vector3(z / 100, y / 100 - 0.35, -x / 100);   // 模型 mm → body 座標（機頭 −x）
    PARTS.gps = at(0, 57, 89.5); PARTS.rx = at(0, 17, -53); PARTS.telem = at(0, 16, 72); PARTS.telA = at(0, 16, 117); PARTS.telB = at(-55, 86, 117); aimLinks(); }, 50);
}

// ---------- 衛星（方向依仰角／方位角） ----------
const SKY_R = 17;
const satG = new THREE.Group(); scene.add(satG);
const SATS = [];
const satMesh = () => { const g = satellite(K); g.scale.setScalar(0.72); return g; };
// 固定的衛星群（方位、仰角），由高到低排序；滑桿選前 n 顆中高於遮罩角者
const SKY = [[40, 78], [150, 62], [260, 55], [330, 40], [95, 35], [210, 30], [20, 22], [290, 18], [120, 12], [180, 8], [60, 6], [240, 4]];
SKY.forEach(([az, el]) => { const m = satMesh(); satG.add(m);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: '#1c7ed6', dashSize: 0.4, gapSize: 0.28 }));
  satG.add(line); SATS.push({ az, el, m, line }); });
const dirOf = (az, el) => new THREE.Vector3(Math.cos(el * D2R) * Math.sin(az * D2R), Math.sin(el * D2R), -Math.cos(el * D2R) * Math.cos(az * D2R));

// ---------- 地面站與菲涅耳區 ----------
const GND = -6.4, GH = 4.4, GCS = new THREE.Vector3(15.5, GND + GH, 0);
const GS = groundStation(K, { h: GH }), gcs = GS.root; gcs.position.copy(GCS); scene.add(gcs);
const gcsAnt = GS.ant;
const ground = turf(K, { L: 15, W: 9, D: 0.8, seed: 9 }); ground.position.set(14.2, GND - 0.05, 0.6); scene.add(ground);
const fres = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ color: '#7048e8', transparent: true, opacity: 0.16, depthWrite: false })); scene.add(fres);
const losLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#7048e8' })); scene.add(losLine);
// 返航路徑（步驟 8）
const rtl = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#e03131', dashSize: 0.55, gapSize: 0.35 })); scene.add(rtl);
const pad = landingPad(K); pad.position.set(9.4, GND, 1.4); scene.add(pad);
function aimLinks() {
  const gpsW = body.localToWorld(PARTS.gps.clone()), telW = body.localToWorld(PARTS.telem.clone()), aW = gcs.localToWorld(gcsAnt.clone());
  SATS.forEach(s => { s.m.position.copy(dirOf(s.az, s.el).multiplyScalar(SKY_R)).add(gpsW); s.m.lookAt(gpsW);
    s.line.geometry.setFromPoints([gpsW, s.m.position.clone()]); s.line.computeLineDistances(); });
  losLine.geometry.setFromPoints([telW, aW]);
  const mid = telW.clone().add(aW).multiplyScalar(0.5), L = telW.distanceTo(aW);
  fres.position.copy(mid); fres.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aW.clone().sub(telW).normalize()); fres.userData.L = L;
  const h = 3.4, p0 = HOME.clone(), p3 = pad.position.clone().add(new THREE.Vector3(0, 0.2, 0));
  rtl.geometry.setFromPoints([p0, p0.clone().add(new THREE.Vector3(0, h, 0)), new THREE.Vector3(p3.x, p0.y + h, p3.z), p3]); rtl.computeLineDistances();
}
aimLinks();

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
const T = (id, txt, tip) => `<span class="term" data-term="#${id}" title="${tip || '到可調整處'}">${txt}</span>`;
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
function plot(cv, series, o = {}) {
  const c = prep(cv); if (!c) return; const { g, w, h, muted, line } = c, L = o.L || 40, B = 16, Rr = o.R || 8;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - Rr), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  const Y2 = o.y2 ? (y => h - B - (y - o.y2[0]) / (o.y2[1] - o.y2[0]) * (h - B - 8)) : null;
  g.strokeStyle = line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 3, Y(v) + 3));
  if (Y2) { g.textAlign = 'left'; o.y2.forEach(v => g.fillText(o.fy2 ? o.fy2(v) : v, w - Rr + 3, Y2(v) + 3)); }
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 3);
  for (const s of series) {
    const YY = s.ax2 ? Y2 : Y;
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), YY(s.dot[1]), 5, 0, 7); g.fill(); g.stroke(); continue; }
    if (s.label) { g.fillStyle = s.c; g.font = '600 10px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(s.label[2], X(s.label[0]) + 4, YY(s.label[1]) - 4); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), YY(y)) : g.moveTo(X(x), YY(y))); g.stroke(); g.setLineDash([]);
  }
}
function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term), box_ = () => tgt && (tgt.closest('.ctl, .viz-row') || tgt);
    t.addEventListener('mouseenter', () => box_() && box_().classList.add('hl')); t.addEventListener('mouseleave', () => box_() && box_().classList.remove('hl'));
    t.addEventListener('click', () => { if (!tgt) return; tgt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const c = box_(); c.classList.add('hl'); clearTimeout(c._hl); c._hl = setTimeout(() => c.classList.remove('hl'), 3000); });
  });
}

// ---------- GNSS 計算 ----------
const inView = () => SKY.slice(0, ms.nsat).filter(([, el]) => el >= ms.mask);
function dop(sats) {
  if (sats.length < 4) return null;
  // G 的每列 = [−單位視線向量 (E, N, U), 1]；DOP 由 (GᵀG)⁻¹ 的對角線求得
  const G = sats.map(([az, el]) => { const e = Math.cos(el * D2R) * Math.sin(az * D2R), n = Math.cos(el * D2R) * Math.cos(az * D2R), u = Math.sin(el * D2R); return [-e, -n, -u, 1]; });
  const A = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => G.reduce((s, r) => s + r[i] * r[j], 0)));
  const inv = invert4(A); if (!inv) return null;
  return { h: Math.sqrt(inv[0][0] + inv[1][1]), v: Math.sqrt(inv[2][2]), p: Math.sqrt(inv[0][0] + inv[1][1] + inv[2][2]), t: Math.sqrt(inv[3][3]) };
}
function invert4(m) {
  const n = 4, a = m.map((r, i) => [...r, ...[0, 1, 2, 3].map(j => +(i === j))]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-9) return null; [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c]; for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c]; for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j]; } }
  return a.map(r => r.slice(n));
}
// 2D 測距示意：三顆衛星、接收機在 (3, −2) km，時鐘誤差 10 µs（= 3.0 km）
const TRI = { sats: [[-14, 12], [16, 14], [2, -18]], rx: [3, -2], cb: 3.0 };
// ---------- 無線電 ----------
const fspl = (dkm, fMHz) => 20 * Math.log10(dkm) + 20 * Math.log10(fMHz) + 32.44;
const fresnel = (dkm, fMHz) => 17.32 * Math.sqrt(dkm / (4 * fMHz / 1000));   // 中點第一菲涅耳半徑（m）
// ---------- SBUS ----------
const sbusVal = us => Math.round((us - 1500) * 8 / 5 + 992);   // 1000–2000 µs ↔ 172–1811
// ---------- MAVLink ----------
const MAV = [['HEARTBEAT', 9, 1], ['SYS_STATUS', 31, 1], ['ATTITUDE', 28, 'att'], ['GLOBAL_POSITION_INT', 28, 'pos'], ['GPS_RAW_INT', 30, 'pos'], ['VFR_HUD', 20, 4], ['BATTERY_STATUS', 36, 1]];

// ---------- 步驟 ----------
const REFS = refs(['P. Misra, P. Enge, <i>Global Positioning System: Signals, Measurements, and Performance</i>, 2nd ed., Ganga-Jamuna, 2011.', 'Holybro, “SiK Telemetry Radio V3”；RadioLink, “R9DS Manual”。', 'MAVLink Developer Guide, “Packet Serialization”；PX4 User Guide, “Safety Configuration (Failsafes).”', 'Futaba S.BUS 協定（社群整理）：100 kbaud、8E2、反相、25 位元組。']);
const STEPS = [
  { t: '三條看不見的線', html: () => step({
    p: ['飛機在天上，靠三種無線電和外面聯絡。藍色的 GPS 只收不發，聽衛星報時間，算出自己在哪裡。綠色的接收機聽遙控器，把搖桿動了多少轉給飛控。',
      '紫色的是數傳，兩個方向都通。飛機把高度、電量、姿態傳回地面的電腦，電腦也能把航線傳上去。這三條用的頻率不同，同時開著也不容易互相干擾。'],
    notes: '<table class="steps"><tr><th>裝置</th><th>頻率</th><th>方向</th><th>怎麼接到飛控</th></tr><tr><td>GPS</td><td>1575 MHz</td><td>只收</td><td>序列埠</td></tr><tr><td>接收機</td><td>2.4 GHz</td><td>遙控器 → 飛機</td><td>SBUS</td></tr><tr><td>數傳</td><td>433 或 915 MHz</td><td>雙向</td><td>序列埠、MAVLink</td></tr></table>' + list(['GPS 是美國的系統，模組其實同時收好幾國的衛星，合稱 GNSS。', 'FPV 畫面走的是另一條，見<a class="lk" href="#vtx" data-goto="vtx:0">圖傳</a>。']), src: REFS }) },
  { t: '用時間量距離', html: () => step({
    p: ['看到閃電以後數秒，就能猜出打雷的地方有多遠。GPS 用同一招。衛星一直廣播現在幾點，接收機看訊號晚了多久才到，乘上光速，就知道離那顆衛星多遠。',
      '麻煩在接收機的錶不準，只差百萬分之一秒，距離就差 300 公尺。拉動滑桿猜它差多少，猜對的時候，三個圓會交在同一點。天空是立體的，還要多一顆，所以至少要看到四顆衛星。'],
    act: ctl('m-bias', '猜錶差了多少', 0, 20, 0.1),
    out: chart('cv-tri', 230, '三顆衛星的距離圓'),
    calc: fx('ρ<sub>i</sub> = ‖x<sub>i</sub> − x‖ + c · δt', 'c-rho') + fx('C/N<sub>0</sub> = P<sub>r</sub> − (−174 dBm/Hz)', 'c-cn0') + res([['r-cb', '猜的時間等於多遠'], ['r-spread', '三個圓差多少'], ['r-gpr', '衛星訊號到地面剩下'], ['r-snr', '訊號比雜訊']]) + gloss([['ρ<sub>i</sub>', '量到的距離，混著錶的誤差，叫偽距（pseudorange）。'], ['δt', '接收機的錶差了多少（s）。'], ['c', '光速，299 792 458 m/s。'], ['C/N<sub>0</sub>', '訊號相對每赫茲雜訊的大小。']]),
    notes: list(['圖裡的錶其實差 10 µs。', '衛星訊號到地面時比雜訊還小約 20 dB。接收機事先知道訊號的花樣，拿來對照，才能從雜訊裡撈出來。']), src: REFS }) },
  { t: '衛星要散開', html: () => step({
    p: ['同樣看到八顆衛星，散在天空各處，比全擠在頭頂準得多。兩條幾乎平行的線很難看出交點在哪裡，交叉得開才看得準。定位也一樣，衛星散開，誤差就小。',
      '把遮罩角調高，低空的衛星不算，剩下的都在頭頂，散布圖就變胖。站在大樓或樹林旁邊，等於被迫這樣做。高度一定比水平位置差，因為腳下沒有衛星，飛控的高度主要靠氣壓計。'],
    act: ctl('m-nsat', '看得到幾顆', 4, 12, 1) + ctl('m-mask', '低於幾度不算', 0, 30, 1) + ctl('m-uere', '每顆的距離誤差', 0.5, 10, 0.1),
    out: chart('cv-fix', 190, '每次定位的散布') + legend([['#1c7ed6', '每次定位（示意）'], ['#d9480f', '水平誤差圈']]),
    calc: fx('Q = (Gᵀ G)⁻¹，HDOP = √(Q<sub>11</sub> + Q<sub>22</sub>)，VDOP = √Q<sub>33</sub>', 'c-dop') + fx(`σ<sub>水平</sub> ≈ HDOP · ${T('m-uere', 'UERE')}`, 'c-sig') + res([['r-sh', '水平誤差'], ['r-sv', '高度誤差'], ['r-nuse', '用到幾顆'], ['r-hdop', 'HDOP'], ['r-vdop', 'VDOP']]) + gloss([['HDOP／VDOP', '幾何造成的放大倍數，水平和垂直各一個（dilution of precision）。'], ['UERE', '每顆衛星的距離誤差（m），單頻接收機約 3–5 m。'], ['G', '每一列是指向一顆衛星的方向，再加一欄給時間。']]) + chart('cv-sky', 210, '天空圖'),
    notes: '<table class="steps"><tr><th>誤差從哪來</th><th>大約（估計值）</th></tr><tr><td>電離層讓訊號變慢</td><td>2–5 m</td></tr><tr><td>衛星的錶和軌道</td><td>1–2 m</td></tr><tr><td>牆面、地面反射</td><td>0.5–3 m</td></tr><tr><td>低層大氣</td><td>0.5 m</td></tr></table>' + list(['地面放一台位置已知的接收機幫忙修正，可以準到公分，叫 RTK。', '3D 裡 GPS 旁的藍色圓盤是水平誤差，紫色直線是高度誤差，都放大過。']), src: REFS }) },
  { t: '傳得到多遠', html: () => step({
    p: ['天線裡的電流來回變，<a href="#magnet" data-goto="magnet:1">磁場</a>跟著一鬆一緊往外傳，這就成了無線電。它像燈泡，離遠了就變暗。距離加倍，收到的功率只剩四分之一。收得到的最低限度叫靈敏度，剩下的訊號要比它強十倍以上，天氣變、飛機轉個方向才不會斷線。',
      '拉遠距離，看中間的連線由綠變紅。換高頻率，同樣距離會少收一點。地面換成指向性天線，等於把燈光集中，餘裕馬上變多，但是要一直對準飛機。'],
    act: `<div class="ctl"><label>頻率</label>${seg('m-f', [[433, '433 MHz'], [915, '915 MHz'], [2400, '2.4 GHz'], [5800, '5.8 GHz']], ms.f)}</div>` + ctl('m-d', '距離', 0.05, 20, 0.05) + ctl('m-pt', '發射功率', 0, 30, 1) + ctl('m-hg', '地面天線增益', 0, 12, 1),
    out: res([['r-margin', '餘裕'], ['r-dmax', '理論上最遠']]),
    calc: fx(`P<sub>收</sub> = ${T('m-pt', 'P<sub>發</sub>')} + G<sub>機上</sub> + ${T('m-hg', 'G<sub>地面</sub>')} − 損耗`, 'c-pr') + fx(`損耗 = 20 log ${T('m-d', 'd')} + 20 log f + 32.44`, 'c-fspl') + fx('r = 17.32 √(d ÷ 4f)', 'c-fres') + res([['r-fspl', '路上的損耗'], ['r-pr', '收到的功率'], ['r-sens', '靈敏度'], ['r-fz', '中間要淨空的半徑']]) + gloss([['dBm', '功率的對數單位：0 dBm 是 1 mW，每多 10 就是 10 倍。'], ['d、f', '距離用 km、頻率用 MHz（最後一條用 GHz）。'], ['r', '發射和接收之間那個橢球的半徑（m），六成以上要沒有遮擋。']]),
    notes: list(['這是空無一物時的理想值。官方實測 100 mW 約 300–500 公尺，因為有地面反射和干擾，也不可能一直對準天線。', '433 和 915 MHz 給數傳用，2.4 GHz 給遙控器，5.8 GHz 給圖傳。靈敏度分別取各裝置的值，後兩個是估計值。', '橢球叫菲涅耳區。飛太低的時候，它的下半部會碰到地面。', '各國允許的頻率和功率不同，使用前先查當地規定。']), src: REFS }) },
  { t: '慢一點，傳遠一點', html: () => step({
    p: ['在吵雜的地方講話，放慢速度、一個字一個字講，對方比較聽得懂。無線電也能這樣做。每秒少送一點資料，每個 0 和 1 分到的能量就多，弱訊號也認得出來。',
      '把資料率往下拉，曲線告訴你距離變遠多少。不過每秒能送的東西也變少。遙控器還有另一招叫<b>跳頻</b>，每秒換好多次頻道，遇到 Wi-Fi 佔住其中幾個，只丟掉一小部分。'],
    act: ctl('m-rate', '每秒送多少', 2, 250, 1),
    out: chart('cv-rate', 170, '資料率與距離'),
    calc: fx(`S ≈ −121 + 10 log(${T('m-rate', 'R')} ÷ 2 kbps) dBm`, 'c-sens') + fx('d<sub>最遠</sub> ∝ 10<sup>(P + G − S − 10) / 20</sup>', 'c-dm') + res([['r-sens2', '靈敏度 S'], ['r-dm2', '理論上最遠'], ['r-bud', '扣掉包裝後可用'], ['r-hit', '跳頻被干擾的比例']]) + gloss([['R', '在空中傳的資料率（kbps）。SiK 可選 2 到 250，預設 64。']]) + chart('cv-hop', 150, '跳頻示意') + legend([['#2f9e44', '遙控器跳頻'], ['#e03131', '被 Wi-Fi 佔住']]),
    notes: list(['空中的資料率要比飛控送出來的快，不然資料會在數傳裡排隊，到得更晚。', 'R9DS 除了跳頻，也把訊號攤開到比較寬的頻率上（DSSS）。', '包裝約佔四成（估計值）。']), src: REFS }) },
  { t: '搖桿變成數字', html: () => step({
    p: ['接收機聽懂遙控器以後，要把十幾個搖桿和開關的位置告訴飛控。如果每個都拉一條線會很亂，所以它把位置換成數字，再排成一長串 0 和 1，從一條線依序送出去，叫 <b>SBUS</b>。',
      '拉動滑桿，看波形怎麼變。每個搖桿佔 11 個 0 和 1，可以分出兩千多格。十六個通道合成一包，三毫秒就送完，之後隔十幾毫秒再送下一包，手感不到延遲。'],
    act: ctl('m-ch', '滾轉搖桿', 1000, 2000, 1),
    out: chart('cv-uart', 150, 'SBUS 波形') + legend([['#d9480f', '線上的電壓'], ['#9aa6b4', '代表的 0 和 1']]),
    calc: fx(`v = (${T('m-ch', 't')} − 1500) × 8/5 + 992`, 'c-sb') + fx('一包時間 = 25 × 12 bit ÷ 100 000 bit/s', 'c-ft') + res([['r-val', '換成的數字'], ['r-byte1', '第一個位元組'], ['r-ft', '一包要送'], ['r-lat', '最慢晚多久']]) + gloss([['t', '搖桿位置，習慣上用 1000–2000 µs 表示。'], ['8E2', '每個位元組送 12 個位元：1 個開頭、8 個資料、1 個檢查、2 個結尾。']]),
    notes: list(['通道的習慣順序是滾轉、俯仰、油門、偏航。飛控在校準遙控器時會記下來。', 'SBUS 的高低電位和一般序列訊號相反，飛控的接收機插孔已經處理好。', '每包最後有一個記號，告訴飛控遙控器是不是斷線了。']), src: REFS }) },
  { t: '回報要排隊', html: () => step({
    p: ['地面站的畫面，是飛機一則一則傳回來的訊息拼出來的。每則訊息前面有編號，後面有檢查碼，少了一則或傳錯都看得出來。這套格式叫 <b>MAVLink</b>，很多無人機都用。',
      '數傳每秒能送的量有限。把兩個更新率都往上拉，長條就逼近七成的建議線。再塞更多，訊息只好排隊，畫面看到的會是幾秒前的飛機。所以姿態送勤一點，電壓這種變得慢的，一秒一次就夠。'],
    act: ctl('m-att', '姿態每秒幾次', 1, 50, 1) + ctl('m-pos', '位置每秒幾次', 1, 20, 1),
    out: chart('cv-bw', 110, '序列埠使用量') + legend([['#f08c00', '姿態'], ['#1c7ed6', '位置'], ['#adb5bd', '其他'], ['#e03131', '容量']]),
    calc: fx('每秒用量 = 次數 × (12 + 內容) 位元組 × 10 bit', 'c-bw') + res([['r-util', '用掉幾成'], ['r-bps', '需要的量'], ['r-uart', '這條線的容量']]) + chart('cv-mav', 90, 'MAVLink 2 封包結構') + '<table class="steps" id="mavt"></table>',
    notes: list(['最好留三成以上的空檔。', '檢查碼對不上時，整則丟掉不用。', 'PX4 用 MAV_0_RATE 設定這個埠每秒最多送多少。']), src: REFS }) },
  { t: '斷線之後', html: () => step({
    p: ['遙控器沒電、飛到山後面，訊號就斷了。飛控一直在等，超過設定的時間沒聽到，就照事先講好的做。最常見的是返航，先爬到安全高度，飛回起飛點，再慢慢降落。',
      '返航也要用電。拉遠距離、把剩餘電量調低，看落地時還剩多少。飛得遠，就要早點掉頭。PX4 預設遇到低電量只會警告，要不要自動返航得自己設定，起飛前先確認一次。'],
    act: ctl('m-dist', '離起飛點多遠', 50, 2000, 10) + ctl('m-soc', '斷線時剩多少電', 10, 100, 1),
    out: chart('cv-soc', 92, '返航前後的電量'),
    calc: fx('t = Δh ÷ v<sub>上升</sub> + d ÷ v<sub>前進</sub> + h ÷ v<sub>下降</sub>', 'c-rtl') + res([['r-left', '落地時剩下'], ['r-trtl', '返航要花'], ['r-erl', '返航用掉']]) + chart('cv-rtl', 170, '返航過程') + legend([['#d9480f', '高度'], ['#1c7ed6', '離起飛點']]),
    notes: '<table class="steps"><tr><th>發生什麼</th><th>PX4 預設</th></tr><tr><td>遙控器斷線</td><td>等 0.5 秒，返航</td></tr><tr><td>數傳斷線</td><td>不動作</td></tr><tr><td>低電量</td><td>剩 15%、7% 時警告</td></tr><tr><td>返航高度</td><td>60 m</td></tr></table>' + list(['假設斷線時高度 30 m，前進 5 m/s、上升 3 m/s、下降 1 m/s，耗電和懸停相同（估計值）。', '3D 虛線是返航路線，黃色圓盤是起飛點。綠色代表電夠，橘色偏低，紅色危險。', '參數：COM_RC_LOSS_T、NAV_RCL_ACT、COM_LOW_BAT_ACT、RTL_RETURN_ALT。']), src: REFS }) },
];

// ---------- 鏡頭 ----------
const SHOT = [
  { t: [0, 0.25, 0], d: [0.85, 0.62, 0.8], r: 2.9 },
  { t: [-0.6, 7.2, 0], d: [0.75, 0.16, 1], r: 15 },
  { t: [-0.6, 7.2, 0], d: [0.75, 0.16, 1], r: 15 },
  { t: [9.6, -1.4, 0], d: [-0.22, 0.2, 1], r: 12.2 },
  { t: [9.6, -1.4, 0], d: [-0.22, 0.2, 1], r: 12.2 },
  { t: [-0.75, 0.0, 0.55], d: [-0.95, 0.62, 0.8], r: 2.7 },
  { t: [0.3, 0.1, 0], d: [0.9, 0.62, 0.6], r: 2.3 },
  { t: [9.5, -1.4, 0.6], d: [-0.22, 0.26, 1], r: 11.8 },
];
let tween = null;
function goShot(instant) {
  const s = SHOT[ms.step], tn = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(s.r * 0.75 / tn, s.r / (tn * camera.aspect)) * 1.08;
  K.lamp.fit(s.t, s.r * 1.1);
  const t = new THREE.Vector3(...s.t), p = new THREE.Vector3(...s.d).normalize().multiplyScalar(dist).add(t);
  if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); tween = null; return; }
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() };
}
controls.addEventListener('start', () => { tween = null; });
const W = k => body.localToWorld(PARTS[k].clone()).toArray();
const Wd = (k, x, y, z) => body.localToWorld(PARTS[k].clone().add(new THREE.Vector3(x, y, z))).toArray();
const LABELS = [
  () => [['GPS M10', Wd('gps', 0.1, 0.55, -0.35)], ['R9DS 接收機', Wd('rx', -0.5, -0.45, 0.5)], ['SiK 數傳', Wd('telem', 0.75, -0.2, 0.3)]],
  () => [['GPS', Wd('gps', 0.6, -1.6, 0)], ...SATS.filter(s => s.m.visible).slice(0, 4).map((s, i) => ['衛星 ' + (i + 1), s.m.position.clone().add(new THREE.Vector3(0, 1.3, 0)).toArray()])],
  () => [['GPS', Wd('gps', 0.6, -1.6, 0)]],
  () => [['數傳（機上）', Wd('telem', -0.6, -1.5, 0)], ['地面站', gcs.localToWorld(new THREE.Vector3(0, 3.9, 0)).toArray()], ['菲涅耳區', fres.position.clone().add(new THREE.Vector3(0, fres.scale.x + 0.6, 0)).toArray()]],
  () => [['數傳（機上）', Wd('telem', -0.6, -1.5, 0)], ['地面站', gcs.localToWorld(new THREE.Vector3(0, 3.9, 0)).toArray()]],
  () => [['R9DS 接收機', Wd('rx', -0.55, -0.4, 0.4)], ['接收天線 ×2', Wd('rx', -0.4, 1.25, 0.1)]],
  () => [['SiK 數傳', Wd('telem', 0.35, -0.3, 0.35)], ['數傳天線', Wd('telem', 0.75, 0.55, 1.0)]],
  () => [['起飛點', pad.position.clone().add(new THREE.Vector3(0, -0.6, 2.3)).toArray()], ['失聯位置', [HOME.x - 0.4, -1.5, 0]], ['地面站', gcs.localToWorld(new THREE.Vector3(0, 3.9, 0)).toArray()]],
];

// ---------- 說明欄 ----------
function render() {
  const k = ms.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { update, id: 'comms', here: '通訊與定位', steps: STEPS.map(s => s.t), k, go, prev: ['control', '飛行控制', { step: 7 }], next: ['vtx', '圖傳'] });
  bind([['m-bias', 'bias'], ['m-nsat', 'nsat'], ['m-mask', 'mask'], ['m-uere', 'uere'], ['m-d', 'd'], ['m-pt', 'pt'], ['m-hg', 'hg'], ['m-rate', 'rate'], ['m-ch', 'ch'], ['m-att', 'att'], ['m-pos', 'pos'], ['m-dist', 'dist'], ['m-soc', 'soc']], ms, update);
  segBind('m-f', ms, 'f', update);
  bindTerms(); info.scrollTop = 0; update(); if (typeof G3 !== 'undefined') aimLinks();
}
function go(k) { ms.step = Math.max(0, Math.min(STEPS.length - 1, k)); render(); goShot(); enter3(); }

function update() {
  // 2 偽距
  const cbm = ms.bias * 1e-6 * C / 1000;   // km
  put('o-m-bias', fmt(ms.bias, 1) + ' µs');
  let spread = 0; { const pts = []; const r = TRI.sats.map(s => Math.hypot(s[0] - TRI.rx[0], s[1] - TRI.rx[1]) + TRI.cb - cbm);
    // 兩兩圓的交點中，取最靠近其他圓的一點，量三點散布
    const err = (x, y) => TRI.sats.reduce((a, s, i) => a + Math.abs(Math.hypot(s[0] - x, s[1] - y) - r[i]), 0);
    let best = Infinity; for (let x = -10; x <= 15; x += 0.25) for (let y = -15; y <= 10; y += 0.25) { const e = err(x, y); if (e < best) best = e; }
    spread = best; }
  put('r-cb', fmt(cbm * 1000) + ' m'); put('r-spread', fmt(spread, 2) + ' km', spread > 0.3);
  put('r-gpr', '−128.5 dBm'); put('r-snr', fmt(-128.5 - (-174 + 10 * Math.log10(2e6)), 0) + ' dB');
  put('c-rho', `真實時鐘誤差 10 µs = <b>3.0 km</b>；目前猜 ${fmt(ms.bias, 1)} µs = ${fmt(cbm, 2)} km`);
  put('c-cn0', `−128.5 − (−174) = <b>45.5 dB-Hz</b>；2 MHz 雜訊 = −174 + 63 = −111 dBm`);
  const ct = q('cv-tri'); if (ct && ct.offsetParent) drawTri(ct, cbm);
  // 3 DOP
  const vs = inView(), D = dop(vs);
  put('o-m-nsat', fmt(ms.nsat) + ' 顆'); put('o-m-mask', fmt(ms.mask) + '°'); put('o-m-uere', fmt(ms.uere, 1) + ' m');
  put('r-nuse', vs.length + ' 顆', vs.length < 4);
  put('r-hdop', D ? fmt(D.h, 2) : '無法定位', !D); put('r-vdop', D ? fmt(D.v, 2) : '—'); put('r-sh', D ? fmt(D.h * ms.uere, 1) + ' m' : '—'); put('r-sv', D ? fmt(D.v * ms.uere, 1) + ' m' : '—');
  put('c-dop', D ? `${vs.length} 顆 → HDOP <b>${fmt(D.h, 2)}</b>、VDOP <b>${fmt(D.v, 2)}</b>、PDOP ${fmt(D.p, 2)}` : '少於 4 顆，無法解出位置與時鐘');
  put('c-sig', D ? `= ${fmt(D.h, 2)} × ${fmt(ms.uere, 1)} = <b>${fmt(D.h * ms.uere, 1)} m</b>` : '');
  const cs_ = q('cv-sky'); if (cs_ && cs_.offsetParent) drawSky(cs_);
  // 12/11：UERE、衛星數、遮罩角 → 定位散布圖與 3D 誤差圈（水平圓盤、垂直線）大小
  errH = D ? D.h * ms.uere : 0; errV = D ? D.v * ms.uere : 0;
  const cfx = q('cv-fix'); if (cfx && cfx.offsetParent) drawFix(cfx, D);
  // 4 鏈路
  const R = RADIO[ms.f], L = fspl(ms.d, ms.f), Pr = ms.pt + R.G + ms.hg - L, S = R.sens(64), mg = Pr - S;
  const dmax = Math.pow(10, (ms.pt + R.G + ms.hg - S - 10 - 20 * Math.log10(ms.f) - 32.44) / 20), rf = fresnel(ms.d, ms.f);
  put('o-m-d', fmt(ms.d, 2) + ' km'); put('o-m-pt', fmt(ms.pt) + ' dBm（' + fmt(Math.pow(10, ms.pt / 10), 0) + ' mW）'); put('o-m-hg', fmt(ms.hg) + ' dBi');
  put('r-fspl', fmt(L, 1) + ' dB'); put('r-pr', fmt(Pr, 1) + ' dBm'); put('r-sens', fmt(S, 0) + ' dBm'); put('r-margin', fmt(mg, 1) + ' dB', mg < 10);
  put('r-dmax', fmt(dmax, 1) + ' km'); put('r-fz', fmt(rf, 1) + ' m');
  put('c-pr', `= ${fmt(ms.pt)} + ${R.G} + ${fmt(ms.hg)} − ${fmt(L, 1)} = <b>${fmt(Pr, 1)} dBm</b>（${R.name}）`);
  put('c-fspl', `= 20 log ${fmt(ms.d, 2)} + 20 log ${ms.f} + 32.44 = <b>${fmt(L, 1)} dB</b>`);
  put('c-fres', `= 17.32 √(${fmt(ms.d, 2)} ÷ ${fmt(4 * ms.f / 1000, 2)}) = <b>${fmt(rf, 1)} m</b>`);
  fresR = rf / (ms.d * 1000);
  // 12/11：鏈路餘裕上色（≥ 10 dB 綠、0–10 dB 橘、< 0 紅），調發射功率、天線增益時 3D 連線與菲涅耳區看得到變化
  { const mc = mg >= 10 ? '#2f9e44' : mg >= 0 ? '#f08c00' : '#e03131'; fres.material.color.set(mc); losLine.material.color.set(mc); fres.material.opacity = 0.1 + 0.16 * Math.max(0, Math.min(1, (mg + 10) / 40)); }
  mgNow = mg; gcs.position.x = xOfD(ms.d);
  // 5 資料率
  const s2 = SIK.s2 + 10 * Math.log10(ms.rate / 2), dm2 = Math.pow(10, (SIK.P + 2 * SIK.G - s2 - 10 - 20 * Math.log10(915) - 32.44) / 20);
  put('o-m-rate', fmt(ms.rate) + ' kbps'); put('r-sens2', fmt(s2, 1) + ' dBm'); put('r-dm2', fmt(dm2, 1) + ' km'); put('r-bud', fmt(ms.rate * 0.6 * 1000 / 10, 0) + ' 位元組/s');
  put('c-sens', `= −121 + 10 log(${fmt(ms.rate)} ÷ 2) = <b>${fmt(s2, 1)} dBm</b>`);
  put('c-dm', `20 + 2 + 2 − (${fmt(s2, 1)}) − 10 = ${fmt(14 - s2, 1)} dB 可用路徑損耗 → <b>${fmt(dm2, 1)} km</b>`);
  const cr = q('cv-rate'); if (cr && cr.offsetParent) { const pts = []; for (let r = 2; r <= 250; r *= 1.06) pts.push([Math.log10(r), Math.pow(10, (24 - (SIK.s2 + 10 * Math.log10(r / 2)) - 10 - 20 * Math.log10(915) - 32.44) / 20)]);
    plot(cr, [{ pts, c: '#7048e8' }, { dot: [Math.log10(ms.rate), dm2], c: '#ff7a1a' }], { x0: Math.log10(2), x1: Math.log10(250), y0: 0, y1: Math.ceil(pts[0][1]), fy: v => v + ' km', xl: '空中資料率 2 – 250 kbps（對數）' }); }
  const ch = q('cv-hop'); if (ch && ch.offsetParent) { const h = drawHop(ch); put('r-hit', fmt(h * 100) + '%'); }
  // 6 SBUS
  const v = sbusVal(ms.ch), b1 = v & 0xff, ft = 25 * 12 / 100000;
  put('o-m-ch', fmt(ms.ch) + ' µs'); put('r-val', fmt(v) + '（0b' + v.toString(2).padStart(11, '0') + '）'); put('r-byte1', '0x' + b1.toString(16).toUpperCase().padStart(2, '0') + '（0b' + b1.toString(2).padStart(8, '0') + '）');
  put('r-ft', fmt(ft * 1000, 1) + ' ms'); put('r-lat', fmt(14 + ft * 1000, 1) + ' ms');
  put('c-sb', `= (${fmt(ms.ch)} − 1500) × 1.6 + 992 = <b>${fmt(v)}</b>`); put('c-ft', `= 300 bit ÷ 100 000 = <b>${fmt(ft * 1000, 1)} ms</b>`);
  const cu = q('cv-uart'); if (cu && cu.offsetParent) drawUart(cu, b1);
  // 7 MAVLink
  put('o-m-att', fmt(ms.att) + ' Hz'); put('o-m-pos', fmt(ms.pos) + ' Hz');
  let bps = 0; const rowsH = MAV.map(([nm, len, r]) => { const hz = r === 'att' ? ms.att : r === 'pos' ? ms.pos : r; const B = hz * (12 + len); bps += B; return `<tr><td>${nm}</td><td>${len}</td><td>${hz} Hz</td><td>${fmt(B)}</td></tr>`; });
  const mt = q('mavt'); if (mt) mt.innerHTML = '<tr><th>訊息</th><th>酬載（位元組）</th><th>更新率</th><th>位元組/s</th></tr>' + rowsH.join('');
  const cap = SIK.baud / 10, util = bps / cap;
  put('r-bps', fmt(bps) + ' 位元組/s'); put('r-uart', fmt(cap) + ' 位元組/s'); put('r-util', fmt(util * 100) + '%', util > 0.7);
  put('c-bw', `= ${fmt(bps)} 位元組/s = <b>${fmt(bps * 10 / 1000, 1)} kbps</b>；空中 64 kbps 可用約 ${fmt(64 * 0.6, 0)} kbps`);
  const cm = q('cv-mav'); if (cm && cm.offsetParent) drawMav(cm);
  // 12/11：更新率 → 頻寬堆疊長條（依訊息分段），對照序列埠容量與 70% 建議線
  const cbw = q('cv-bw'); if (cbw && cbw.offsetParent) { const seg_ = { att: 0, pos: 0, oth: 0 };
    MAV.forEach(([, len, r]) => { const hz = r === 'att' ? ms.att : r === 'pos' ? ms.pos : r; seg_[r === 'att' ? 'att' : r === 'pos' ? 'pos' : 'oth'] += hz * (12 + len); });
    drawBw(cbw, seg_, cap); }
  // 8 失控保護
  const h0 = 30, up = 60 - h0, tUp = up / 3, tX = ms.dist / 5, tDn = 60 / 1, tR = tUp + tX + tDn;
  const o = (() => { try { return window.droneMotorOps && window.droneMotorOps(); } catch (e) { return null; } })();
  const Ih = o ? (o.hover.Itot || o.hover.Ibat) : 9;   // 懸停總電流（含航電），讀無人機頁共用工作點
  const Q = ((window.PARTS && window.PARTS.battery && window.PARTS.battery.mah) || 3300) / 1000, used = Ih * tR / 3600 / Q * 100, left = ms.soc - used;
  put('o-m-dist', fmt(ms.dist) + ' m'); put('o-m-soc', fmt(ms.soc) + '%');
  put('r-trtl', fmt(tR) + ' s（' + fmt(tR / 60, 1) + ' 分）'); put('r-erl', fmt(used, 1) + '%'); put('r-left', fmt(left, 1) + '%', left < 7);
  // 12/11：失聯時電量、距離 → 電量長條（返航耗掉的一段）與 3D 返航路徑顏色
  rtl.material.color.set(left >= 15 ? '#2f9e44' : left >= 7 ? '#f08c00' : '#e03131');
  const cso = q('cv-soc'); if (cso && cso.offsetParent) drawSoc(cso, ms.soc, used);
  put('c-rtl', `= ${fmt(up)} ÷ 3 + ${fmt(ms.dist)} ÷ 5 + 60 ÷ 1 = <b>${fmt(tR)} s</b>；懸停電流 ${fmt(Ih, 1)} A`);
  const cR = q('cv-rtl'); if (cR && cR.offsetParent) { const alt = [], dd = []; const t0 = 3, tl = 0.5;
    const T1 = t0 + tl, T2 = T1 + tUp, T3 = T2 + tX, T4 = T3 + tDn;
    for (let t = 0; t <= T4 + 3; t += Math.max(0.2, (T4 + 3) / 300)) { const a = t < T1 ? h0 : t < T2 ? h0 + (t - T1) * 3 : t < T3 ? 60 : t < T4 ? 60 - (t - T3) : 0; const x = t < T2 ? ms.dist : t < T3 ? ms.dist - (t - T2) * 5 : 0; alt.push([t, a]); dd.push([t, x]); }
    plot(cR, [{ pts: [[t0, 0], [t0, 70]], c: '#ced4da', w: 1, dash: [3, 3] }, { label: [t0, 64, '失聯'], c: '#868e96' }, { pts: alt, c: '#d9480f', w: 2 }, { pts: dd, c: '#1c7ed6', w: 1.6, ax2: true }],
      { x0: 0, x1: T4 + 3, y0: 0, y1: 70, y2: [0, ms.dist], fy: v => v + ' m', fy2: v => fmt(v) + ' m', xl: `時間 0 – ${fmt(T4 + 3)} s`, R: 40 }); }
}
let fresR = 0.01, errH = 0, errV = 0, mgNow = 10;
// 12/11：步驟 3 的 3D 誤差圈：GPS 上方水平圓盤（半徑 ∝ 水平誤差）＋垂直線（長度 ∝ 垂直誤差），放大顯示（1 m 畫成 0.8 單位）
const errDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: '#1c7ed6', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
errDisc.rotation.x = -Math.PI / 2; scene.add(errDisc);
const errEdge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * TAU), 0, Math.sin(i / 64 * TAU)))), new THREE.LineBasicMaterial({ color: '#1c7ed6' })); scene.add(errEdge);
const errVert = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: '#7048e8' })); scene.add(errVert);
const ERR_K = 0.55;

// ---------- 說明欄小圖 ----------
function drawTri(cv, cbm) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, sc = Math.min(w, h) / 44, X = x => w / 2 + x * sc, Y = y => h / 2 - y * sc;
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  const cols = ['#1c7ed6', '#2f9e44', '#7048e8'];
  TRI.sats.forEach((s, i) => { const r = Math.hypot(s[0] - TRI.rx[0], s[1] - TRI.rx[1]) + TRI.cb - cbm;
    g.strokeStyle = cols[i]; g.lineWidth = 1.6; g.beginPath(); g.arc(X(s[0]), Y(s[1]), Math.max(1, r * sc), 0, TAU); g.stroke();
    g.fillStyle = cols[i]; g.fillRect(X(s[0]) - 5, Y(s[1]) - 5, 10, 10); g.font = '11px IBM Plex Mono, monospace'; g.fillText('衛星 ' + (i + 1), X(s[0]) + 8, Y(s[1]) - 6); });
  g.fillStyle = '#d9480f'; g.beginPath(); g.arc(X(TRI.rx[0]), Y(TRI.rx[1]), 4.5, 0, TAU); g.fill(); g.fillStyle = ink; g.fillText('真實位置', X(TRI.rx[0]) + 7, Y(TRI.rx[1]) + 14);
  g.fillStyle = muted; g.fillText('1 格 = 1 km（示意）', 6, h - 6);
}
function drawSky(cv) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, R = Math.min(w, h) / 2 - 16, cx = w / 2, cy = h / 2;
  g.strokeStyle = line; g.lineWidth = 1; [0, 30, 60].forEach(el => { g.beginPath(); g.arc(cx, cy, R * (90 - el) / 90, 0, TAU); g.stroke(); });
  g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
  g.strokeStyle = '#e03131'; g.setLineDash([4, 3]); g.beginPath(); g.arc(cx, cy, R * (90 - ms.mask) / 90, 0, TAU); g.stroke(); g.setLineDash([]);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('N', cx, cy - R - 4); g.fillText('E', cx + R + 8, cy + 3);
  SKY.forEach(([az, el], i) => { const r = R * (90 - el) / 90, x = cx + r * Math.sin(az * D2R), y = cy - r * Math.cos(az * D2R), use = i < ms.nsat && el >= ms.mask, has = i < ms.nsat;
    g.globalAlpha = has ? 1 : 0.25; g.fillStyle = use ? '#1c7ed6' : '#adb5bd'; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); g.fillStyle = ink; g.fillText('G' + (i + 1), x, y - 9); g.globalAlpha = 1; });
  g.textAlign = 'left'; g.fillStyle = muted; g.fillText('天空圖：圓心為天頂，外圈為地平線；紅圈為遮罩角', 6, h - 4);
}
function drawHop(cv) {
  const c = prep(cv); if (!c) return 0; const { g, w, h, muted, line } = c, L = 34, B = 16, f0 = 2400, f1 = 2483.5, X = f => L + (f - f0) / (f1 - f0) * (w - L - 6), rows = 14;
  g.fillStyle = 'rgba(224,49,49,.12)'; g.fillRect(X(2426), 0, X(2448) - X(2426), h - B);
  g.strokeStyle = line; g.beginPath(); g.moveTo(L, h - B); g.lineTo(w - 6, h - B); g.stroke();
  let s = 5, hits = 0, n = 0; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let r = 0; r < rows; r++) for (let k = 0; k < 2; k++) { const chn = Math.floor(rnd() * 16), f = 2405 + chn * 4.8, bad = f > 2426 && f < 2448; n++; if (bad) hits++;
    g.fillStyle = bad ? '#e03131' : '#2f9e44'; g.fillRect(X(f - 2), 4 + (r * 2 + k) * (h - B - 8) / (rows * 2), X(f + 2) - X(f - 2), (h - B - 8) / (rows * 2) - 1); }
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText('2400', L, h - 3); g.textAlign = 'right'; g.fillText('2483.5 MHz', w - 6, h - 3); g.textAlign = 'left'; g.fillText('時間 ↓', 2, 12); g.fillText('Wi-Fi Ch6', X(2428), 12);
  return hits / n;
}
function drawUart(cv, byte) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, bits = [0, ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => (byte >> i) & 1)];
  const par = bits.slice(1).reduce((a, b) => a ^ b, 0); bits.push(par, 1, 1);
  const lab = ['起', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', '同位', '停', '停'];
  const L = 6, bw = (w - 2 * L) / 12, hi = 22, lo = h - 34;
  g.strokeStyle = line; g.lineWidth = 1; for (let i = 0; i <= 12; i++) { g.beginPath(); g.moveTo(L + i * bw, 10); g.lineTo(L + i * bw, h - 18); g.stroke(); }
  g.strokeStyle = '#d9480f'; g.lineWidth = 2.2; g.beginPath();
  bits.forEach((b, i) => { const y = b ? lo : hi;   // 反相：1 = 低電位
    if (i === 0) g.moveTo(L, y); else g.lineTo(L + i * bw, y); g.lineTo(L + (i + 1) * bw, y); }); g.stroke();
  g.fillStyle = ink; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center';
  bits.forEach((b, i) => { g.fillText(String(b), L + (i + 0.5) * bw, (hi + lo) / 2 + 3); g.fillStyle = muted; g.fillText(lab[i], L + (i + 0.5) * bw, h - 5); g.fillStyle = ink; });
  g.textAlign = 'left'; g.fillStyle = muted; g.fillText('每格 10 µs', L, 9);
}
function drawMav(cv) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink } = c;
  const F = [['STX', 1, '#d9480f'], ['LEN', 1, '#f08c00'], ['INC', 1, '#adb5bd'], ['CMP', 1, '#adb5bd'], ['SEQ', 1, '#2f9e44'], ['SYS', 1, '#1c7ed6'], ['COMP', 1, '#1c7ed6'], ['MSGID', 3, '#7048e8'], ['酬載（HEARTBEAT 9）', 9, '#ced4da'], ['CRC', 2, '#e03131']];
  const tot = F.reduce((a, f) => a + f[1], 0), L = 6, bw = (w - 2 * L) / tot; let x = L;
  g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center';
  F.forEach(([n, len, col]) => { g.fillStyle = col; g.fillRect(x, 20, len * bw - 2, 30); g.fillStyle = ink; if (len * bw > 26 || n.length < 4) g.fillText(n, x + len * bw / 2 - 1, 39); g.fillText(len, x + len * bw / 2 - 1, 64); x += len * bw; });
  g.textAlign = 'left'; g.fillText(`MAVLink 2 封包：表頭 10 + 酬載 + CRC 2 = ${tot} 位元組`, L, 12);
}
// 12/11：定位散布（俯視）：同一組亂數 80 次定位，散開程度 = 水平誤差；縱橫固定 ±20 m，調 UERE、衛星數、遮罩角時點群放大縮小
function drawFix(cv, D) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, cx = w / 2, cy = h / 2 - 4, sc = (Math.min(w, h) / 2 - 14) / 20;
  g.strokeStyle = line; g.lineWidth = 1; [10, 20].forEach(r => { g.beginPath(); g.arc(cx, cy, r * sc, 0, TAU); g.stroke(); });
  g.beginPath(); g.moveTo(cx - 20 * sc, cy); g.lineTo(cx + 20 * sc, cy); g.moveTo(cx, cy - 20 * sc); g.lineTo(cx, cy + 20 * sc); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText('10 m', cx + 10 * sc + 2, cy - 3); g.fillText('20 m', cx + 20 * sc + 2, cy - 3);
  if (!D) { g.fillStyle = '#e03131'; g.font = 'bold 12px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.fillText('少於 4 顆衛星：無法定位', cx, cy - 8); return; }
  const sH = D.h * ms.uere, s1 = sH / Math.SQRT2; let s = 11; const u = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.save(); g.beginPath(); g.rect(0, 0, w, h - 14); g.clip();
  for (let i = 0; i < 80; i++) { const r = Math.sqrt(-2 * Math.log(u() || 1e-9)), a = TAU * u(), x = cx + r * Math.cos(a) * s1 * sc, y = cy + r * Math.sin(a) * s1 * sc;
    g.fillStyle = 'rgba(28,126,214,.55)'; g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); }
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, Math.max(1, sH * sc), 0, TAU); g.stroke(); g.restore();
  g.fillStyle = '#d9480f'; g.beginPath(); g.arc(cx, cy, 3.5, 0, TAU); g.fill();
  g.fillStyle = ink; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(`水平誤差 ± ${fmt(sH, 1)} m`, 6, 14);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText('俯視；圓心為真實位置', 6, h - 3);
}
// 12/11：MAVLink 頻寬堆疊長條：橫軸固定到序列埠容量的 1.2 倍；橘虛線 70% 建議上限、紅線為容量
function drawBw(cv, seg_, cap) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 8, R = 8, xMax = cap * 1.2, X = v => L + Math.min(v, xMax) / xMax * (w - L - R), y = 30, bh = 34;
  g.fillStyle = 'rgba(224,49,49,.08)'; g.fillRect(X(cap), y - 6, w - R - X(cap), bh + 12);
  let x0 = 0; [['att', '#f08c00'], ['pos', '#1c7ed6'], ['oth', '#adb5bd']].forEach(([k, col]) => { const v = seg_[k]; g.fillStyle = col; g.fillRect(X(x0), y, X(x0 + v) - X(x0), bh); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.strokeRect(X(x0), y, X(x0 + v) - X(x0), bh); x0 += v; });
  [[cap * 0.7, '#f08c00', '建議 70%'], [cap, '#e03131', '容量']].forEach(([v, col, lab]) => { g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(X(v), y - 10); g.lineTo(X(v), y + bh + 8); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.font = 'bold 10px "Noto Sans TC", sans-serif'; g.textAlign = 'left'; g.fillText(lab, X(v) + 4, y + bh + 22); });
  const util = x0 / cap; g.fillStyle = util > 0.7 ? '#e03131' : ink; g.font = 'bold 12px IBM Plex Mono, monospace'; g.textAlign = 'left';
  g.fillText(`使用 ${fmt(x0)} ／ ${fmt(cap)} 位元組/s · ${fmt(util * 100)}%`, L, 18);
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y + bh + 8); g.lineTo(w - R, y + bh + 8); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText('0', L, y + bh + 22);
}
// 12/11：失聯時電量長條：綠色 = 落地時剩下、斜線 = 返航會用掉；虛線為低電量 15%、危險 7%
function drawSoc(cv, soc, used) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 8, R = 22, X = p => L + Math.max(0, Math.min(100, p)) / 100 * (w - L - R), y = 26, bh = 30, left = soc - used;
  g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(L, y, w - L - R, bh); g.fillStyle = ink; g.fillRect(w - R + 2, y + 9, 5, bh - 18);
  const col = left >= 15 ? '#2f9e44' : left >= 7 ? '#f08c00' : '#e03131';
  if (left > 0) { g.fillStyle = col; g.fillRect(X(0), y, X(left) - X(0), bh); }
  const a = X(Math.max(0, left)), b = X(soc); g.save(); g.beginPath(); g.rect(a, y, b - a, bh); g.clip(); g.fillStyle = 'rgba(224,49,49,.18)'; g.fillRect(a, y, b - a, bh);
  g.strokeStyle = '#e03131'; g.lineWidth = 1.2; for (let x = a - bh; x < b; x += 7) { g.beginPath(); g.moveTo(x, y + bh); g.lineTo(x + bh, y); g.stroke(); } g.restore();
  [[15, '#f08c00'], [7, '#e03131']].forEach(([p, cc]) => { g.strokeStyle = cc; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(p), y - 4); g.lineTo(X(p), y + bh + 4); g.stroke(); g.setLineDash([]);
    g.fillStyle = cc; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText(p + '%', X(p), y + bh + 16); });
  g.fillStyle = ink; g.font = 'bold 11px "Noto Sans TC", sans-serif'; g.textAlign = 'left';
  g.fillText(`失聯 ${fmt(soc)}% → 返航用掉 ${fmt(used, 1)}% → 落地 ${left > 0 ? fmt(left, 1) + '%' : '電量不足'}`, L, 16);
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText('100%', X(100), y + bh + 16);
}

// ---------- 直接用手操作 3D ----------
var G3 = droneGrab({ view: 'comms', renderer, scene, camera, controls, info, active });
const H = { ping: 'gps', pt: 0, rtl: 0, fall: 0, sent: 0 }, V3_ = (x, y, z) => new THREE.Vector3(x, y, z), wGps = () => body.localToWorld(PARTS.gps.clone()), xOfDist = d => 9.4 - (2.4 + 7.0 * Math.sqrt(d / 2000)), hud = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
// 小光點
const O3 = new THREE.Object3D(), C3 = new THREE.Color(), dots = (n, r) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n); m.frustumCulled = false; m.raycast = () => {}; scene.add(m); for (let i = 0; i < n; i++) m.setColorAt(i, C3.set('#fff')); return { m, n, set(i, p, k, c) { O3.position.copy(p); O3.scale.setScalar(Math.max(1e-4, k)); O3.updateMatrix(); m.setMatrixAt(i, O3.matrix); m.setColorAt(i, C3.set(c)); }, done() { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }; };
const DT = dots(40, 0.16), DS = dots(60, 0.045);
// 1：點一個零件，看它的訊號往哪裡走（藍只收、綠只收、紫雙向）
const wave = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 8, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.raycast = () => {}; scene.add(m); return m; }), WAY = { gps: [[0, 1, 0], [-1]], rx: [[-0.55, 0.5, 0.75], [-1]], telem: [[0.35, 0.55, -0.9], [1, -1]] };
const parts3 = Object.fromEntries(['gps', 'rx', 'telem'].map(k => [k, proxy(new THREE.SphereGeometry(k === 'rx' ? 0.36 : 0.23, 18, 12), body)])), telAnt = proxy(new THREE.CapsuleGeometry(0.12, 0.9, 6, 12), body);
for (const k of ['gps', 'rx', 'telem']) G3.add(0, { id: k, kind: 'press', objs: () => (k === 'telem' ? [telAnt, parts3[k]] : [parts3[k]]), at: () => parts3[k].getWorldPosition(V3_(0, 0, 0)), start() { H.ping = k; H.pt = 0; } });
// 2：每顆衛星量到的距離，畫成連線上的箭尖；錶差猜對時，箭尖剛好都碰到 GPS
const tips = SKY.map(() => { const g = new THREE.Group(), m = M(new THREE.ConeGeometry(0.34, 0.9, 20).translate(0, -0.45, 0).toNonIndexed(), '#e8590c'); g.add(m); scene.add(g); return g; }), over = () => (TRI.cb - ms.bias * 1e-6 * C / 1000) * 1.5;
const tipAt = i => { const g = wGps(), d = SATS[i].m.position.clone().sub(g).normalize(); return { d, p: g.clone().addScaledVector(d, -over()) }; };
G3.add(1, { id: '拉箭尖', kind: 'lin', objs: () => tips, glow: () => tips, at: () => tipAt(3).p, dir: () => tipAt(3).d, r: 1.5, pad: 0.9, move(d) { G3.slide('m-bias', d / 1.5 / 0.299792); }, end() { if (Math.abs(ms.bias - 10) < 0.35) { G3.set('m-bias', 10); G3.ok(body); } } });
// 3：抓一顆衛星在天空裡拖
const SKY0 = SKY.map(a => a.slice()), setSky = (i, az, el) => { SKY[i][0] = SATS[i].az = az; SKY[i][1] = SATS[i].el = el; };
SATS.forEach((s, i) => G3.add(2, { id: '衛星 ' + (i + 1), kind: 'free', arrow: false, on: () => i < ms.nsat, objs: () => [s.m], at: () => s.m.position.clone(), dir: () => V3_(0, 1, 0), r: 1.2, pad: 1.3, start() { H.e0 = errH; }, move(d, sum, dx, dy) { const p = s.m.position.clone(), g = wGps(), k = p.distanceTo(camera.position) * 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.clientHeight; p.addScaledVector(V3_(1, 0, 0).applyQuaternion(camera.quaternion), dx * k).addScaledVector(V3_(0, 1, 0).applyQuaternion(camera.quaternion), -dy * k).sub(g).normalize(); setSky(i, (Math.atan2(p.x, -p.z) / D2R + 360) % 360, Math.max(2, Math.asin(Math.min(1, p.y)) / D2R)); aimLinks(); update(); }, end() { if (errH && errH < H.e0 * 0.93) G3.ok(s.m); } }));
// 4：地面站拿近、拿遠；5：把「還收得到」的圈往外拉
const xOfD = d => 8.2 + 8.6 * Math.log(d / 0.05) / Math.log(400), dOfX = x => 0.05 * Math.exp((x - 8.2) / 8.6 * Math.log(400));
G3.add(3, { id: '搬地面站', kind: 'lin', objs: () => [gcs], at: () => gcs.position.clone().add(V3_(0, 0.5, 0)), arrowAt: () => gcs.position.clone().add(V3_(0, 4.0, 0)), dir: () => V3_(1, 0, 0), r: 1.6, pad: 1.6, start() { H.x = gcs.position.x; }, move(d) { H.x = Math.max(8.2, Math.min(16.8, H.x + d)); G3.set('m-d', dOfX(H.x)); aimLinks(); } });
const reach = new THREE.Group(); { const c = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 12, 56), new THREE.MeshStandardMaterial({ color: '#7048e8', roughness: 0.5 })); c.rotation.y = Math.PI / 2; reach.add(c); scene.add(reach); } const reachP = proxy(new THREE.CylinderGeometry(1.7, 1.7, 0.7, 24).rotateZ(Math.PI / 2), reach);
const dmOf = r => Math.pow(10, (24 - (SIK.s2 + 10 * Math.log10(r / 2)) - 10 - 20 * Math.log10(915) - 32.44) / 20), RL = Math.log(dmOf(2) / dmOf(250)), xOfR = r => 5.2 + 10.4 * Math.log(dmOf(r) / dmOf(250)) / RL;
G3.add(4, { id: '拉遠', kind: 'lin', objs: () => [reachP], glow: () => [reach.children[0]], at: () => reach.position.clone(), arrowAt: () => reach.position.clone().add(V3_(0, 2.3, 0)), dir: () => V3_(1, 0, 0), r: 1.6, start() { H.x = xOfR(ms.rate); }, move(d) { H.x = Math.max(5.2, Math.min(15.6, H.x + d)); G3.set('m-rate', 250 * Math.exp(-2 * (H.x - 5.2) / 10.4 * RL)); } });
// 6：扳右搖桿，機身跟著斜；中間飄的是 11 個 0 和 1
const TX = transmitter(K); TX.root.position.set(-1.9, -1.05, 1.95); TX.root.rotation.set(0, 0.72, 0); TX.root.scale.setScalar(1.35); scene.add(TX.root); const stick = TX.sticks[1], bitG = new THREE.BoxGeometry(0.1, 0.1, 0.1), bits = Array.from({ length: 11 }, () => { const m = new THREE.Mesh(bitG, new THREE.MeshStandardMaterial({ roughness: 0.5 })); m.raycast = () => {}; scene.add(m); return m; }), knob = proxy(new THREE.SphereGeometry(0.2, 14, 10).translate(0, 0.42, 0), stick);
G3.add(5, { id: '扳搖桿', kind: 'lin', objs: () => [knob], glow: () => stick.children.filter(m => m !== knob), at: () => stick.localToWorld(V3_(0, 0.45, 0)), dir: () => V3_(0, 0, 1).applyQuaternion(TX.root.quaternion), r: 0.42, pad: 0.24, start() { H.held = true; }, move(d) { G3.slide('m-ch', d * 1400); }, end() { H.held = false; H.back = true; } });
// 7：兩疊訊息，往上拉就送得勤
const PG_ = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }), stackG = new THREE.Group(); scene.add(stackG); const stacks = [['att', 50, '#f08c00', -0.24], ['pos', 20, '#1c7ed6', 0.24]].map(([k, mx, c, z]) => { const g = new THREE.Group(), tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.5, 24, 1, true).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ color: '#9fb4c4', transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })), f = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 24).translate(0, 0.5, 0), PG_(c)); g.add(tube, f); g.position.set(0, 0, z); tube.raycast = () => {}; stackG.add(g); const px = proxy(new THREE.CylinderGeometry(0.21, 0.21, 1.6, 16).translate(0, 0.75, 0), g);
  G3.add(6, { id: k === 'att' ? '姿態' : '位置', kind: 'lin', objs: () => [px], glow: () => [f], at: () => g.localToWorld(V3_(0, f.scale.y, 0)), arrowAt: () => g.localToWorld(V3_(0, f.scale.y + 0.32, 0)), dir: () => V3_(0, 1, 0), r: 0.3, move(d) { G3.slide('m-' + k, d / 1.5 * mx); } }); return { k, mx, f }; });
// 8：抓飛機拉遠；按地面站（或遙控的人那一端）＝斷線，照設定自己飛回來，電不夠就半路掉下來
const craft = proxy(new THREE.SphereGeometry(1.7, 16, 12), body);
G3.add(7, { id: '拉遠飛機', kind: 'lin', on: () => !H.rtl, objs: () => [craft], glow: () => (RQ ? [RQ.root] : []), at: () => HOME.clone(), arrowAt: () => HOME.clone().add(V3_(0, 1.9, 0)), dir: () => V3_(1, 0, 0), r: 1.4, start() { H.x = HOME.x; }, move(d) { H.x = Math.max(0, Math.min(5.9, H.x + d)); G3.set('m-dist', ((9.4 - H.x - 2.4) / 7.0) ** 2 * 2000); } });
G3.add(7, { id: '斷線', kind: 'press', objs: () => [gcs], at: () => gcs.position.clone().add(V3_(0, 0.7, 0)), dir: () => V3_(0, 1, 0), pad: 1.0, start() { if (H.rtl) { H.rtl = 0; H.fall = 0; return; } H.rtl = 1e-3; H.fall = 0; const o = (() => { try { return window.droneMotorOps && window.droneMotorOps(); } catch (e) { return null; } })(), Ih = o ? (o.hover.Itot || o.hover.Ibat) : 9, Q = ((window.PARTS && window.PARTS.battery && window.PARTS.battery.mah) || 3300) / 1000, t = 10 + ms.dist / 5 + 60; H.cut = Math.min(1, ms.soc / (Ih * t / 3600 / Q * 100)); H.done = false; } });
function enter3() { SKY0.forEach((a, i) => setSky(i, a[0], a[1])); Object.assign(H, { rtl: 0, fall: 0, back: false, held: false, pt: 0, ping: 'gps' }); G3.enter(ms.step); aimLinks(); update(); }
function hands(dt, st) { const g = wGps(); for (const k in parts3) parts3[k].position.copy(PARTS[k]); if (PARTS.telA && !telAnt.userData.set) { const a = PARTS.telA, b = PARTS.telB; telAnt.position.copy(a).add(b).multiplyScalar(0.5); telAnt.quaternion.setFromUnitVectors(V3_(0, 1, 0), b.clone().sub(a).normalize()); telAnt.userData.set = 1; }
  wave.forEach((m, i) => { m.visible = st === 0; if (st !== 0) return; H.pt += i ? 0 : dt; const [dir, ways] = WAY[H.ping], w = ways[i % ways.length], u = ((H.pt * 0.55 + i / 6) % 1), k = w > 0 ? u : 1 - u, d = V3_(...dir).normalize(), p = body.localToWorld(PARTS[H.ping].clone()); m.position.copy(p).addScaledVector(d, 0.15 + k * 1.75); m.quaternion.setFromUnitVectors(V3_(0, 0, 1), d); m.scale.setScalar(0.1 + 0.42 * k); m.material.color.set(COL[H.ping]); m.material.opacity = 0.95 * Math.sin(Math.PI * Math.min(1, u * 1.02)); });
  tips.forEach((t, i) => { const on = st === 1 && i < ms.nsat && SATS[i].el >= ms.mask; t.visible = on; if (!on) return; const { d, p } = tipAt(i); t.position.copy(p); t.quaternion.setFromUnitVectors(V3_(0, 1, 0), d.clone().negate()); const m = t.children[0]; m.material.color.set(Math.abs(over()) < 0.16 ? '#2f9e44' : '#e8590c'); SATS[i].line.geometry.setFromPoints([p, SATS[i].m.position]); SATS[i].line.computeLineDistances(); }); if (hands.st === 1 && st !== 1) aimLinks(); hands.st = st;
  // 封包沿連線飛：餘裕夠就到得了，不夠就半路不見
  DT.m.visible = st === 3 || st === 4; if (DT.m.visible) { const a = body.localToWorld(PARTS.telem.clone()), b = gcs.localToWorld(gcsAnt.clone()), n = st === 3 ? 16 : Math.round(4 + 34 * Math.log(ms.rate / 2) / Math.log(125)), far = st === 3 ? (mgNow >= 10 ? 1 : Math.max(0.12, Math.min(1, 1 + mgNow / 22 - 0.12))) : Math.max(0, Math.min(1, (reach.position.x - a.x) / (b.x - a.x))), c = st === 3 ? (mgNow >= 10 ? '#2f9e44' : mgNow >= 0 ? '#f08c00' : '#e03131') : '#7048e8'; for (let i = 0; i < 40; i++) { const u = (tt * 0.16 + i / n) % 1, p = a.clone().lerp(b, u); DT.set(i, p, i < n ? (st === 3 ? 0.55 + ms.pt / 30 : 1) * Math.max(0, Math.min(1, (far - u) * 9)) * (far > 0.99 ? 1 : 1) : 0, c); } DT.done(); }
  reach.visible = st === 4; if (st === 4) { const a = body.localToWorld(PARTS.telem.clone()), b = gcs.localToWorld(gcsAnt.clone()), x = xOfR(ms.rate); reach.position.copy(a).lerp(b, (x - a.x) / (b.x - a.x)); losLine.material.color.set('#7048e8'); fres.visible = false; }
  TX.root.visible = st === 5; bits.forEach(b => { b.visible = st === 5; }); if (st === 5) { if (H.back && !H.held) { const v = 1500 + (ms.ch - 1500) * Math.exp(-dt * 9); G3.set('m-ch', v); if (Math.abs(v - 1500) < 2) { G3.set('m-ch', 1500); H.back = false; } } const k = (ms.ch - 1500) / 500; stick.rotation.x = k * 0.42; const v = sbusVal(ms.ch), a = TX.root.localToWorld(TX.tip.clone()), b = body.localToWorld(PARTS.rx.clone()); bits.forEach((m, i) => { const u = 0.12 + 0.72 * ((i / 11 + tt * 0.12) % 1), on = (v >> i) & 1; m.position.copy(a).lerp(b, u); m.position.y += Math.sin(u * Math.PI) * 0.35; m.scale.setScalar(on ? 1.15 : 0.6); m.material.color.set(on ? '#2f9e44' : '#c3c9d1'); }); H.rl = (H.rl || 0) + (k * 0.55 - (H.rl || 0)) * (1 - Math.exp(-dt * 10)); } else H.rl = 0; body.rotation.x = st === 5 ? H.rl : 0;
  stackG.visible = DS.m.visible = st === 6; if (st === 6) { const p = body.localToWorld(PARTS.telem.clone()); stackG.position.set(p.x + 0.95, -0.35, p.z + 0.15); stacks.forEach(s => { s.f.scale.y = Math.max(0.02, ms[s.k] / s.mx * 1.5); }); const na = Math.round(ms.att * 0.6), np = Math.round(ms.pos * 1.2), n = Math.min(60, na + np + 3), a = p.clone().add(V3_(0.05, 0.5, 0)), e = p.clone().add(V3_(1.1, 2.0, -2.2)); for (let i = 0; i < 60; i++) { const r = (i * 7919 % n) / n, c = r < na / n ? '#f08c00' : r < (na + np) / n ? '#1c7ed6' : '#adb5bd', u = (tt * 0.28 + i / n) % 1, q_ = a.clone().lerp(e, u); q_.y += Math.sin(u * Math.PI) * 0.25; DS.set(i, q_, i < n ? Math.min(1, u * 8, (1 - u) * 6) * 1.3 : 0, c); } DS.done(); }
  // 返航
  if (st === 7) { HOME.x = xOfDist(ms.dist); if (H.rtl) { const P = [HOME.clone(), HOME.clone().add(V3_(0, 3.4, 0)), V3_(pad.position.x, HOME.y + 3.4, pad.position.z), pad.position.clone().add(V3_(0, 0.75, 0))], T = [0.14, 0.62, 0.24]; if (!H.fall) H.rtl = Math.min(H.cut, H.rtl + dt / 7); let u = H.rtl, k = 0; while (k < 2 && u > T[k]) { u -= T[k]; k++; } body.position.lerpVectors(P[k], P[k + 1], Math.min(1, u / T[k])); if (H.cut < 1 && H.rtl >= H.cut) { H.fall += dt; body.position.y = Math.max(GND + 0.5, body.position.y - 6 * H.fall * H.fall); body.rotation.x = Math.min(1.1, H.fall * 1.6); } else if (H.rtl >= 1 && !H.done) { H.done = true; if (RQ) G3.ok(RQ.root, pad); } } else body.position.copy(HOME); if (hands.hx !== HOME.x) { hands.hx = HOME.x; aimLinks(); } }
  else { HOME.set(0, 0, 0); body.position.x = body.position.z = 0; } }

// 3：低於遮罩角的天空（紅色矮碗）；4：地面天線的波束，增益越高越窄越長，抓著可以拉
const lowSky = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#e03131', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })); lowSky.raycast = () => {}; scene.add(lowSky); let lowK = -1;
const beamPts = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI / 2, r = Math.cos(a) ** 1.4; return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r); }), beamG = new THREE.LatheGeometry(beamPts, 40), beamM = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: '#7048e8', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })), beamP = proxy(beamG, scene); beamM.raycast = () => {}; scene.add(beamM);
const beamL = () => 1.6 + ms.hg * 0.27;
G3.add(3, { id: '拉波束', kind: 'lin', arrow: false, objs: () => [beamP], at: () => gcs.localToWorld(gcsAnt.clone()).addScaledVector(V3_(0, 1, 0).applyQuaternion(beamM.quaternion), beamL() * 0.7), dir: () => V3_(0, 1, 0).applyQuaternion(beamM.quaternion), r: 1, move(d) { G3.slide('m-hg', d / 0.27); } });
function extras(st) { lowSky.visible = st === 2 && ms.mask > 0; if (lowSky.visible) { if (lowK !== ms.mask) { lowK = ms.mask; lowSky.geometry.dispose(); lowSky.geometry = new THREE.SphereGeometry(SKY_R, 72, 6, 0, TAU, Math.PI / 2 - ms.mask * D2R, ms.mask * D2R); } lowSky.position.copy(wGps()); }
  if (st === 2) SATS.forEach(s => { s.m.scale.setScalar(s.el >= ms.mask ? 1 : 0.55); }); else if (extras.st === 2) SATS.forEach(s => s.m.scale.setScalar(1)); extras.st = st;
  beamM.visible = beamP.visible = st === 3; if (st === 3) { const b = gcs.localToWorld(gcsAnt.clone()), d = body.localToWorld(PARTS.telem.clone()).sub(b).normalize(), L = beamL(), w = L * 1.35 * Math.pow(10, -ms.hg / 22); for (const m of [beamM, beamP]) { m.position.copy(b); m.quaternion.setFromUnitVectors(V3_(0, 1, 0), d); m.scale.set(w, L, w); } } }

// ---------- 每格動畫 ----------
let tt = 0;
function tick(dt) {
  tt += dt * (reduceMotion ? 0.3 : 1);
  const st = ms.step, all = !!tween, sky = st === 1 || st === 2, link = st === 3 || st === 4, rt = st === 7;
  satG.visible = all || sky;
  SATS.forEach((s, i) => { const on = i < ms.nsat, use = on && s.el >= ms.mask; s.m.visible = on; s.line.visible = use && sky; s.line.material.dashOffset = -tt * 3; });
  gcs.visible = fres.visible = losLine.visible = all || link || rt; fres.visible = link; losLine.visible = link;
  ground.visible = all || link || rt; if (RQ && tick.far !== (sky || link || rt)) { tick.far = sky || link || rt; RQ.root.traverse(o => { if (o.userData.outline) o.visible = !tick.far; }); }   // 飛機很小的小節不畫描邊
  if (RQ && !reduceMotion) for (const [id, p] of Object.entries(RQ.props)) p.rotation.y += SPIN[id] * dt * (st === 0 || st === 5 || st === 6 ? 3 : 22); rtl.visible = pad.visible = rt;
  rtl.material.dashOffset = -tt * 2;
  { const on = st === 2 && !all && errH > 0, gp = body.localToWorld(PARTS.gps.clone()), rH = Math.max(0.3, errH * ERR_K), rV = Math.max(0.3, errV * ERR_K);
    errDisc.visible = errEdge.visible = errVert.visible = on;
    if (on) { errDisc.position.copy(gp); errDisc.scale.set(rH, rH, 1); errEdge.position.copy(gp); errEdge.scale.set(rH, 1, rH); errVert.position.copy(gp); errVert.scale.set(1, rV, 1); } }
  const L = fres.userData.L || 40; fres.scale.set(Math.max(0.3, fresR * L * 5), L / 2, Math.max(0.3, fresR * L * 5));
  body.position.y = Math.sin(tt * 1.4) * 0.05; hands(dt, st); extras(st);
}

// ---------- 重設視角、切換、迴圈 ----------
const tools = document.createElement('div'); tools.className = 'stage-tools mtools';
const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'tool-btn'; rb.textContent = '重設視角';
rb.addEventListener('click', () => goShot()); tools.appendChild(rb); stage.appendChild(tools);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); if (active()) update(); }
new ResizeObserver(() => { resize(); }).observe(stage); resize();
function takeLink() {
  if (!active() || !window.LINK) return;
  loadModel();
  const p = window.LINK.take('comms'); if (p) { ms.ctx = p; if (p.step != null) ms.step = Math.max(0, Math.min(STEPS.length - 1, p.step)); }
  render(); goShot(true); enter3();
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); goShot(true); takeLink(); enter3();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || !active()) return;
  const dark = document.documentElement.dataset.mode === 'dark';
  renderer.setClearColor(dark ? 0x161b22 : 0xffffff, 1);
  tick(dt);
  if (tween) { const k = Math.min(1, (performance.now() - tween.s) / 900), e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (k >= 1) tween = null; }
  controls.update(); G3.tick(dt); renderer.render(scene, camera); drawLabels(LABELS[ms.step]());
});
