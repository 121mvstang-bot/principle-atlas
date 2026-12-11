// 原理圖鑑｜無人機 2 螺旋槳原理
// 3D 舞台（prop-stage.js）＋說明欄計算：動量理論、葉素動量理論（BEMT，含 Prandtl 槳尖損失）、Joukowski 翼型位勢流、效率、槳尖速度與噪音、地面效應
import { createStage } from './prop-stage.js?v=1200';
const $ = id => document.getElementById(id);
const cv = $('pcanvas'), stage = cv.parentElement, info = $('pinfo');
const active = () => document.body.dataset.view === 'prop';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RHO = 1.225, IN = 0.0254, TAU = Math.PI * 2;
const C = { ink: '#17202b', muted: '#5b6573', line: '#e1e4e9', acc: '#e2551b', air: '#3f63c9', v: '#9a4fbf', lift: '#2f9e44', drag: '#e03131', ground: '#a3abb5' };

// ---------- 共用小工具（與馬達頁同一套樣式） ----------
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const fx = (main, id) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${id}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
const gloss = rows => `<table class="gloss">${rows.map(([s, t]) => `<tr><th>${s}</th><td>${t}</td></tr>`).join('')}</table>`;
const q = id => info.querySelector('#' + id);
const put = (id, html, warn) => { const e = q(id); if (e) { e.innerHTML = html; if (warn !== undefined) e.className = warn ? 'warn' : ''; } };
function bind(map, obj, cb) { for (const [id, k] of map) { const el = q(id); if (!el) continue; el.value = obj[k]; el.addEventListener('input', () => { obj[k] = +el.value; cb(); }); } }
function prep(c) { const dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return null;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h }; }
function plot(c, series, o = {}) {
  const p = prep(c); if (!p) return; const { g, w, h } = p, L = o.L || 40, B = 18;
  const X = x => L + (x - o.x0) / (o.x1 - o.x0) * (w - L - 10), Y = y => h - B - (y - o.y0) / (o.y1 - o.y0) * (h - B - 8);
  g.strokeStyle = C.line; g.lineWidth = 1; [o.y0, (o.y0 + o.y1) / 2, o.y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - 10, Y(v)); g.stroke(); });
  g.fillStyle = C.muted; g.font = '10px "IBM Plex Mono", monospace'; g.textAlign = 'right'; [o.y0, o.y1].forEach(v => g.fillText(o.fy ? o.fy(v) : v, L - 4, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(o.xl || '', L, h - 4);
  for (const s of series) {
    if (s.dot) { g.fillStyle = s.c; g.strokeStyle = C.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.dot[0]), Y(s.dot[1]), 5, 0, TAU); g.fill(); g.stroke(); continue; }
    if (s.vline != null) { g.strokeStyle = s.c; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(s.vline), 6); g.lineTo(X(s.vline), h - B); g.stroke(); g.setLineDash([]); continue; }
    g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]);
  }
}
function arrow(g, x0, y0, x1, y1, col, wd = 2.4, label, lx = 0, ly = 0) {
  const L = Math.hypot(x1 - x0, y1 - y0); if (L < 2) return; const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hs = Math.min(11, L * 0.35);
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - ux * hs - uy * hs * 0.45, y1 - uy * hs + ux * hs * 0.45); g.lineTo(x1 - ux * hs + uy * hs * 0.45, y1 - uy * hs - ux * hs * 0.45); g.closePath(); g.fill();
  if (label) { g.font = 'italic 600 14px "Times New Roman", serif'; g.textAlign = 'left'; g.fillText(label, x1 + lx, y1 + ly); }
}
const label = (g, t, x, y, col = C.muted, size = 11, align = 'left') => { g.fillStyle = col; g.font = `${size}px "IBM Plex Mono", monospace`; g.textAlign = align; g.fillText(t, x, y); };

// ---------- 物理模型 ----------
// 翼型：線性升力區（含彎度 α0 = −2°），14° 失速後升力掉 35%、阻力暴增（示意值）。
// 零升阻力 0.05：小槳雷諾數約 5 萬–10 萬，型阻較大；以此校正後 8×3.8 懸停 FM ≈ 0.52，與小型槳實測常見的 0.5–0.6 一致，也與無人機頁的 C_T、C_P 相同（估計值）
const A0 = -2 * Math.PI / 180, ASTALL = 14 * Math.PI / 180;
function airfoil(a) {
  const cl = a < ASTALL ? 5.7 * (a - A0) : 5.7 * (ASTALL - A0) * 0.65;
  const cd = a < ASTALL ? 0.05 + 1.5 * a * a : 0.3 + (a - ASTALL) * 1.2;
  return { cl, cd };
}
// 葉素動量理論：每個環帶讓葉素推力 = 動量推力（4πρ r v² F），用固定點迭代解出誘導速度
function bemt(o) {
  const R = o.D * IN / 2, Om = o.rpm * TAU / 60, N = 36, out = []; let T = 0, Q = 0;
  for (let i = 0; i < N; i++) {
    const r = R * (0.15 + 0.85 * (i + 0.5) / N), dr = R * 0.85 / N, c = 1.35 * R * (0.20 - 0.10 * r / R);
    const beta = Math.atan(o.P * IN / (TAU * r));
    let v = 1, phi = 0, a = 0, cl = 0, cd = 0, U2 = 0, F = 1, dT = 0;
    for (let it = 0; it < 70; it++) {
      phi = Math.atan2(v, Om * r); a = beta - phi; ({ cl, cd } = airfoil(a)); U2 = (Om * r) ** 2 + v * v;
      const f = o.B * (R - r) / (2 * r * Math.max(Math.sin(phi), 1e-3)); F = 2 / Math.PI * Math.acos(Math.min(1, Math.exp(-f)));
      dT = o.B * 0.5 * RHO * U2 * c * (cl * Math.cos(phi) - cd * Math.sin(phi)) * (o.kT || 1);
      const vn = Math.sqrt(Math.max(dT, 0) / (4 * Math.PI * RHO * r * Math.max(F, 0.05)));
      v = 0.6 * v + 0.4 * vn;
    }
    const dQ = o.B * 0.5 * RHO * U2 * c * (cl * Math.sin(phi) + cd * Math.cos(phi)) * r;
    T += dT * dr; Q += dQ * dr; out.push({ r, rr: r / R, c, beta, phi, a, cl, cd, v, F, dT, dQ, U: Math.sqrt(U2) });
  }
  const P = Q * Om, A = Math.PI * R * R, Pi = Math.pow(Math.max(T, 0), 1.5) / Math.sqrt(2 * RHO * A), n = o.rpm / 60;
  return { st: out, T, Q, P, FM: P > 0 ? Pi / P : 0, CT: T / (RHO * n * n * Math.pow(o.D * IN, 4)), CP: P / (RHO * n ** 3 * Math.pow(o.D * IN, 5)), R, Om, A, vi: Math.sqrt(Math.max(T, 0) / (2 * RHO * A)) };
}
// 找懸停轉速：讓 BEMT 推力 = 每顆需要的推力
function hoverRpm(o, Treq) { let lo = 1000, hi = 30000; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; bemt({ ...o, rpm: m }).T < Treq ? lo = m : hi = m; } return (lo + hi) / 2; }

// ---------- 狀態 ----------
const ps = { step: 0, T: 2.8, D: 8, rpm: 6990, P: 3.8, B: 2, rr: 0.75, alpha: 6, h: 1.5, ctx: null, t: 0, audio: null };
// 預設轉速 = 本頁 BEMT 算出的懸停轉速（每顆推力 = 全機 1138 g ÷ 4），與全站共用工作點一致
ps.rpm = Math.round(hoverRpm({ D: 8, P: 3.8, B: 2 }, ((window.PARTS && window.PARTS.mass) || 1138) * 9.80665 / 4000) / 10) * 10;

// 粒子（動量理論、地面效應共用）
const parts = Array.from({ length: 220 }, () => ({ f: Math.random() * 2 - 1, x: Math.random(), j: Math.random() }));

// ---------- Joukowski 翼型位勢流 ----------
const JK = { mu: { x: -0.09, y: 0.07 } };
JK.a = Math.hypot(1 - JK.mu.x, JK.mu.y); JK.beta = Math.atan2(JK.mu.y, 1 - JK.mu.x);
const cmul = (a, b) => ({ x: a.x * b.x - a.y * b.y, y: a.x * b.y + a.y * b.x }), cdiv = (a, b) => { const d = b.x * b.x + b.y * b.y; return { x: (a.x * b.x + a.y * b.y) / d, y: (a.y * b.x - a.x * b.y) / d }; };
const csqrt = z => { const r = Math.hypot(z.x, z.y), t = Math.atan2(z.y, z.x) / 2; return { x: Math.sqrt(r) * Math.cos(t), y: Math.sqrt(r) * Math.sin(t) }; };
const jz = zeta => { const inv = cdiv({ x: 1, y: 0 }, zeta); return { x: zeta.x + inv.x, y: zeta.y + inv.y }; };
function jzeta(z) { // z → ζ（取圓外那一支）
  const s = csqrt({ x: z.x * z.x - z.y * z.y - 4, y: 2 * z.x * z.y });
  const c1 = { x: (z.x + s.x) / 2, y: (z.y + s.y) / 2 }, c2 = { x: (z.x - s.x) / 2, y: (z.y - s.y) / 2 };
  const d1 = Math.hypot(c1.x - JK.mu.x, c1.y - JK.mu.y), d2 = Math.hypot(c2.x - JK.mu.x, c2.y - JK.mu.y);
  return d1 >= d2 ? c1 : c2;
}
function jvel(z, al) { // z 平面速度（U∞ = 1），含 Kutta 條件的環量
  const zeta = jzeta(z), w = { x: zeta.x - JK.mu.x, y: zeta.y - JK.mu.y }, a2 = JK.a * JK.a, G = 4 * Math.PI * JK.a * Math.sin(al + JK.beta);
  const e = { x: Math.cos(-al), y: Math.sin(-al) }, ep = { x: Math.cos(al), y: Math.sin(al) };
  const w2 = cmul(w, w), t1 = e, t2 = cdiv({ x: a2 * ep.x, y: a2 * ep.y }, w2), t3 = cdiv({ x: 0, y: G / (2 * Math.PI) }, w);
  const dW = { x: t1.x - t2.x + t3.x, y: t1.y - t2.y + t3.y }, dz = { x: 1 - cdiv({ x: 1, y: 0 }, cmul(zeta, zeta)).x, y: -cdiv({ x: 1, y: 0 }, cmul(zeta, zeta)).y };
  const W = cdiv(dW, dz); return { u: W.x, v: -W.y, inside: Math.hypot(w.x, w.y) < JK.a * 1.001 };
}
const JFOIL = Array.from({ length: 120 }, (_, k) => { const t = k / 120 * TAU; return jz({ x: JK.mu.x + JK.a * Math.cos(t), y: JK.mu.y + JK.a * Math.sin(t) }); });

// ---------- 步驟 ----------
const STEPS = [
  { t: '動量理論', e: 'Momentum Theory', s: '動量', html: () => `
    <p>把螺旋槳想成一片會「推空氣」的圓盤（致動盤，actuator disk）。上方空氣幾乎靜止，被慢慢吸進來，通過槳盤時已有誘導速度（induced velocity）v<sub>i</sub>，到下方加速到 2v<sub>i</sub>。推力越大、圓盤越小，空氣就要被推得越快，花的功率也越多。</p>
    ${fx('v<sub>i</sub> = √(T / 2ρA)，P<sub>ideal</sub> = T · v<sub>i</sub>', 'c-mom')}
    ${ctl('m-T', '推力 T（每顆）', 0.5, 10, 0.1)}${ctl('m-D', '槳徑 D', 4, 14, 0.5)}
    ${res([['r-vi', '槳盤處誘導速度 v<sub>i</sub>'], ['r-vw', '遠方尾流 2v<sub>i</sub>'], ['r-pi', '理想功率'], ['r-gw', '理想效率（g/W）']])}
    ${gloss([['A', '槳盤面積 πR²。'], ['ρ', '空氣密度 1.225 kg/m³。'], ['尾流', '尾流（wake）一路加速，到遠方速度變成 2v<sub>i</sub>，所以流管（stream tube）縮成一半面積（左圖）。']])}
    <p class="small">同樣 2.8 N，8 吋比 5 吋省約 40% 功率：大槳推「多一點的空氣、慢一點」更划算。這就是直升機旋翼很大的原因。</p>` },
  { t: '葉素理論', e: 'Blade Element Theory, BET', s: '葉素', html: () => `
    <p>把一片槳切成很多小段，每段都是一小片機翼。看某一段的<b>速度三角形</b>（velocity triangle）：它隨槳轉動往前掃的速度（離軸心越遠越快，和物理課的圓周運動一樣）、加上往下流的 v<sub>i</sub>，合成相對風（relative wind）U。</p>
    <p class="adv-only small">往前掃的速度 = Ωr：Ω 是槳的角速度（rad/s），r 是這一段到軸心的距離，和圓周運動的 v = rω 相同。</p>
    ${ctl('b-rr', '位置 r / R', 0.2, 0.98, 0.01)}${ctl('b-rpm', '轉速', 2000, 14000, 10)}${ctl('b-P', '螺距 P', 2, 7, 0.1)}
    ${fx('α = β − φ，φ = atan(v<sub>i</sub> / Ωr)', 'c-ang')}
    ${fx('dT = B · ½ρU²c (C<sub>L</sub>cos φ − C<sub>D</sub>sin φ) dr', 'c-dT')}
    <canvas id="cv-span" class="anim" style="height:150px" aria-label="推力沿翼展分布"></canvas>
    <div class="legend-row"><span style="--c:${C.acc}">dT/dr 沿翼展</span><span style="--c:${C.v}">誘導速度 v<sub>i</sub>（右軸）</span></div>
    ${res([['r-T', '整片推力 T'], ['r-Pw', '軸功率 P'], ['r-FM', '效率 FM'], ['r-a', '這段攻角 α']])}
    <p class="small">靠近槳根 Ωr 小、φ 大，攻角容易太小；槳尖附近被 Prandtl 槳尖損失（tip loss）吃掉一截。所以槳葉要做扭轉（twist，β 隨 r 變小）：外圈轉得比內圈快好幾倍，相對風幾乎是水平吹來，葉片要放平一點，攻角才不會太大而失速；內圈則要立得陡一點。</p>` },
  { t: '翼型與失速', e: 'Airfoil & Stall', s: '翼型', html: () => `
    <p>每一段槳葉都是翼型（airfoil）。左邊是 Joukowski 翼型的位勢流（potential flow），顏色越暖代表壓力越低（流速越快）。相對風方向由速度三角形決定，調攻角等於把葉片轉到不同角度。看上表面的低壓區怎麼長大，以及超過失速角（stall angle）後會發生什麼。</p>
    ${ctl('a-al', '攻角 α', -6, 22, 0.5)}
    ${fx('C<sub>L</sub> ≈ a (α − α<sub>0</sub>)，a = 5.7 /rad（薄翼理論 2π，低雷諾數下較小，估計值），C<sub>p</sub> = 1 − (V/U)²', 'c-cl')}
    <canvas id="cv-cl" class="anim" style="height:150px" aria-label="升力係數曲線"></canvas>
    <div class="legend-row"><span style="--c:${C.lift}">C<sub>L</sub></span><span style="--c:${C.drag}">C<sub>D</sub> × 10</span></div>
    ${res([['r-cl', 'C<sub>L</sub>'], ['r-cd', 'C<sub>D</sub>'], ['r-ld', '升阻比 L/D'], ['r-st', '狀態']])}
    <p class="small">流得快的地方壓力低。常聽到「上表面比較長，所以空氣要跑快一點才能同時到達後緣」，這是錯的說法：上表面的空氣其實比下表面更早到後緣。</p>
    <p class="small adv-only">C<sub>p</sub> 這條就是白努利方程（Bernoulli，沿流線、無黏）；升力的大小由 Kutta 條件決定的環量（circulation）給出（L′ = ρUΓ）。</p>
    <p class="small">位勢流不會失速；失速後的流動分離（flow separation）是示意。升阻比（lift-to-drag ratio）最大的攻角約 4–6°，槳葉的扭轉就是要讓大部分翼展落在這附近。</p>` },
  { t: '效率與螺距', e: 'Figure of Merit & Pitch', s: '效率', html: () => `
    <p>左邊是槳盤俯視圖，顏色是每一圈產生的推力。改螺距（pitch）和葉片數，看效率 FM（figure of merit）怎麼變。</p>
    ${ctl('e-P', '螺距 P', 2, 7, 0.1)}${ctl('e-B', '葉片數 B', 2, 5, 1)}
    ${fx('FM = P<sub>ideal</sub> / P = C<sub>T</sub><sup>3/2</sup> / (√2 · C<sub>P</sub>)', 'c-fm')}
    <canvas id="cv-fm" class="anim" style="height:160px" aria-label="效率對螺距"></canvas>
    <div class="legend-row"><span style="--c:${C.acc}">FM（同推力 2.8 N）</span><span style="--c:${C.air}">懸停轉速（右軸）</span></div>
    ${res([['r-ct', 'C<sub>T</sub>'], ['r-cp', 'C<sub>P</sub>'], ['r-fm', 'FM'], ['r-hr', '懸停轉速']])}
    <p class="small">每個點都重新解一次 BEMT，找出推力剛好 2.8 N 的轉速再算效率。螺距太大，葉片攻角接近失速，效率掉；葉片越多，實度（solidity）增加、每片槳葉的負載（blade loading）降低。</p>
    <p class="small"><b>模型限制：</b>本頁模型只把多加的葉片當成實度增加，沒有計入葉片之間的氣流干擾、槳根附近的阻力，以及小槳葉雷諾數較低造成的阻力上升，所以曲線上葉片越多效率反而越高。一般經驗正好相反：同直徑下雙葉槳效率通常最高；多葉槳是在槳徑受限（機架裝不下更大的槳）時，用來換取更多推力。</p>
    <div class="ph-row">${window.photoThumb ? window.photoThumb('prop-sizes', '實物：12×4.5、10×4.5、8×4.5 吋') : ''}</div>` },
  { t: '槳尖速度與噪音', e: 'Tip Speed & Noise', s: '噪音', html: () => `
    <p>槳尖跑得最快。越接近音速，噪音和阻力越大。螺旋槳的聲音主要在<b>槳葉通過頻率</b>（blade passing frequency, BPF）：每秒有幾片葉片經過同一點。</p>
    ${ctl('n-rpm', '轉速', 1000, 20000, 10)}${ctl('n-D', '槳徑 D', 4, 14, 0.5)}${ctl('n-B', '葉片數 B', 2, 5, 1)}
    ${fx('M<sub>tip</sub> = πDn / a，f<sub>BPF</sub> = B · n', 'c-tip')}
    ${res([['r-vt', '槳尖速度'], ['r-mt', '槳尖馬赫數'], ['r-bpf', '槳葉通過頻率'], ['r-note', '聽起來像']])}
    <div class="ctl-row"><button type="button" class="tool-btn" id="n-play">▶ 聽聽看</button><span class="small">（以槳葉通過頻率合成，音量很小）</span></div>
    <p class="small">一般會把槳尖馬赫數（tip Mach number）壓在 0.6 以下。同樣推力，用大槳低轉速比小槳高轉速安靜得多。</p>` },
  { t: '地面效應', e: 'Ground Effect', s: '地效', html: () => `
    <p>貼近地面時，尾流被地面擋住往外擴散，等於多了一個「氣墊」：同樣功率能產生更多推力。</p>
    ${ctl('g-h', '高度 z / R', 0.6, 5, 0.05)}
    ${fx('T<sub>IGE</sub> / T<sub>OGE</sub> = 1 / (1 − (R / 4z)²)（同功率）', 'c-ge')}
    ${fx('P<sub>IGE</sub> / P<sub>OGE</sub> = 1 − (R / 4z)²（同推力）', 'c-gp')}
    <canvas id="cv-ge" class="anim" style="height:150px" aria-label="地面效應曲線"></canvas>
    ${res([['r-gz', '離地高度'], ['r-gr', '推力增加'], ['r-gp', '同推力省下的誘導功率']])}
    <p class="small adv-only">Cheeseman–Bennett（1955）的簡化式，原本是單旋翼在同功率下推導；換成同推力，省下的功率是 (R/4z)²。IGE / OGE = 地效內／外（in / out of ground effect）。z / R < 0.5 時不準。</p>
    <p class="small">多旋翼的幾顆槳尾流在機身下方互相作用，實測地面效應比單旋翼更強（Sanchez-Cuevas et al., 2017）。地面效應在離地約一個槳徑內最明顯：起降時飛機會「浮」一下，溫室這種低空作業也要考慮。</p>
    <h3 class="refs-h">延伸閱讀</h3>
    <ul class="refs"><li>J. G. Leishman, <i>Principles of Helicopter Aerodynamics</i>, 2nd ed., Cambridge, 2006.</li><li>W. Johnson, <i>Rotorcraft Aeromechanics</i>, Cambridge, 2013.</li><li>I. C. Cheeseman, W. E. Bennett, “The Effect of the Ground on a Helicopter Rotor in Forward Flight,” ARC R&amp;M 3021, 1955.</li><li>P. J. Sanchez-Cuevas, G. Heredia, A. Ollero, “Characterization of the Aerodynamic Ground Effect and Its Influence in Multirotor Control,” <i>Int. J. Aerospace Eng.</i>, 2017.</li></ul>
    <p class="small">槳葉弦長分布、翼型係數為示意值；轉速與推力已校正到無人機頁那台機的懸停點附近。</p>` },

];

// ---------- 舞台：同一顆 3D 螺旋槳，換步驟只換鏡頭與圖層 ----------
const sectionAt = () => { const b = bemt({ D: ps.D, P: ps.P, B: ps.B, rpm: ps.rpm }); return b.st.reduce((a, s) => Math.abs(s.rr - ps.rr) < Math.abs(a.rr - ps.rr) ? s : a); };
const stage3 = createStage(cv, { ps, phys: { ps, bemt, hoverRpm, airfoil, sectionAt, JK, jz, jvel, JFOIL } });

// ---------- 說明欄 ----------
function render() {
  const n = STEPS.length, S = STEPS[ps.step];
  info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-up>← 回到無人機</button><div class="eyebrow">2 · 螺旋槳原理</div><h2>螺旋槳原理</h2><p class="sub">從一片推空氣的圓盤，到每一段槳葉的受力</p>
    <div class="stepper s4" role="tablist">${STEPS.map((s, k) => `<button type="button" role="tab" data-s="${k}" aria-selected="${k === ps.step}" title="${s.t}"><span>${k + 1}</span>${s.s}</button>`).join('')}</div></div>
    ${ps.ctx ? `<div class="from-sys"><span>來自無人機 ${ps.ctx.from || ''}</span></div>` : ''}
    <div class="step-body"><div class="step-k">步驟 ${ps.step + 1}／${n}</div><h3>${S.t}</h3>${S.html()}</div>
    <div class="step-nav"><button type="button" class="tool-btn" id="p-prev" ${ps.step ? '' : 'disabled'}>← 上一步</button>
    ${ps.step < n - 1 ? `<button type="button" class="tool-btn primary" id="p-next">下一步：${STEPS[ps.step + 1].t} →</button>` : `<button type="button" class="tool-btn primary" id="p-next">下一節：3 馬達原理 →</button>`}</div>`;
  window.ADV && window.ADV.layer(info, 'prop', ps.step);
  info.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
  q('p-prev').addEventListener('click', () => go(ps.step - 1));
  q('p-next').addEventListener('click', () => ps.step < n - 1 ? go(ps.step + 1) : window.LINK && window.LINK.go('motor', { type: 'brushed', step: 0 }));
  const back = () => window.LINK && window.LINK.go('drone', { open: 'prop:' + ((ps.ctx && ps.ctx.from) || 'M1') });
  info.querySelector('[data-up]').addEventListener('click', back);
  bind([['m-T', 'T'], ['m-D', 'D'], ['b-rr', 'rr'], ['b-rpm', 'rpm'], ['b-P', 'P'], ['a-al', 'alpha'], ['e-P', 'P'], ['e-B', 'B'], ['n-rpm', 'rpm'], ['n-D', 'D'], ['n-B', 'B'], ['g-h', 'h']], ps, update);
  const pb = q('n-play'); if (pb) pb.addEventListener('click', toggleTone);
  info.scrollTop = 0; $('ptitle').textContent = STEPS[ps.step].t;
  update();
}
function go(k) { stopTone(); ps.step = Math.max(0, Math.min(STEPS.length - 1, k)); ps.rings = []; render(); }
function update() {
  const k = ps.step;
  put('o-m-T', ps.T.toFixed(1) + ' N'); put('o-m-D', ps.D.toFixed(1) + ' in'); put('o-b-rr', ps.rr.toFixed(2)); put('o-b-rpm', fmt(ps.rpm) + ' rpm'); put('o-b-P', ps.P.toFixed(1) + ' in');
  put('o-a-al', ps.alpha.toFixed(1) + '°'); put('o-e-P', ps.P.toFixed(1) + ' in'); put('o-e-B', ps.B + ' 葉'); put('o-n-rpm', fmt(ps.rpm) + ' rpm'); put('o-n-D', ps.D.toFixed(1) + ' in'); put('o-n-B', ps.B + ' 葉'); put('o-g-h', ps.h.toFixed(2));
  if (k === 0) {
    const R = ps.D * IN / 2, A = Math.PI * R * R, vi = Math.sqrt(ps.T / (2 * RHO * A)), Pi = ps.T * vi;
    put('c-mom', `A = ${(A * 1e4).toFixed(0)} cm² → v<sub>i</sub> = <b>${vi.toFixed(2)} m/s</b>，P = <b>${Pi.toFixed(1)} W</b>`);
    put('r-vi', vi.toFixed(2) + ' m/s'); put('r-vw', (2 * vi).toFixed(2) + ' m/s'); put('r-pi', Pi.toFixed(1) + ' W'); put('r-gw', fmt(ps.T / 9.81 * 1000 / Pi, 1) + ' g/W');
  }
  if (k === 1) {
    const b = bemt({ D: ps.D, P: ps.P, B: ps.B, rpm: ps.rpm }), st = b.st.reduce((a, s) => Math.abs(s.rr - ps.rr) < Math.abs(a.rr - ps.rr) ? s : a), d = x => (x * 180 / Math.PI).toFixed(1);
    put('c-ang', `r/R = ${st.rr.toFixed(2)}：β = ${d(st.beta)}°，φ = ${d(st.phi)}° → <b>α = ${d(st.a)}°</b>`);
    put('c-dT', `C<sub>L</sub> = ${st.cl.toFixed(2)}，C<sub>D</sub> = ${st.cd.toFixed(3)}，U = ${st.U.toFixed(1)} m/s → <b>dT/dr = ${st.dT.toFixed(1)} N/m</b>`);
    put('r-T', b.T.toFixed(2) + ' N（' + fmt(b.T / 9.81 * 1000) + ' g）'); put('r-Pw', b.P.toFixed(1) + ' W'); put('r-FM', b.FM.toFixed(2)); put('r-a', d(st.a) + '°', st.a > ASTALL);
    const c = q('cv-span'); if (c && c.offsetParent) { const mx = Math.max(...b.st.map(s => s.dT), 1), mv = Math.max(...b.st.map(s => s.v), 1);
      plot(c, [{ pts: b.st.map(s => [s.rr, s.dT / mx]), c: C.acc }, { pts: b.st.map(s => [s.rr, s.v / mv]), c: C.v, w: 1.5, dash: [4, 3] }, { vline: st.rr, c: C.air }],
        { x0: 0.15, x1: 1, y0: 0, y1: 1, xl: 'r / R：0.15 → 1', fy: v => v ? 'max' : '0' }); }
  }
  if (k === 2) {
    const al = ps.alpha * Math.PI / 180, { cl, cd } = airfoil(al);
    put('c-cl', `α = ${ps.alpha.toFixed(1)}° → C<sub>L</sub> = <b>${cl.toFixed(2)}</b>`); put('r-cl', cl.toFixed(2)); put('r-cd', cd.toFixed(3)); put('r-ld', (cl / cd).toFixed(1)); put('r-st', ps.alpha > 14 ? '失速' : '附著流', ps.alpha > 14);
    const c = q('cv-cl'); if (c && c.offsetParent) { const pts = [], pd = []; for (let a = -6; a <= 22; a += 0.5) { const r = airfoil(a * Math.PI / 180); pts.push([a, r.cl]); pd.push([a, r.cd * 10]); }
      plot(c, [{ pts, c: C.lift }, { pts: pd, c: C.drag, w: 1.5 }, { vline: 14, c: C.drag }, { dot: [ps.alpha, cl], c: C.lift }], { x0: -6, x1: 22, y0: -0.5, y1: 2, xl: 'α：−6° → 22°', fy: v => v.toFixed(1) }); }
  }
  if (k === 3) {
    const o = { D: ps.D, P: ps.P, B: ps.B }, rpm = hoverRpm(o, 2.8), b = bemt({ ...o, rpm });
    put('c-fm', `C<sub>T</sub> = ${b.CT.toFixed(3)}，C<sub>P</sub> = ${b.CP.toFixed(3)} → <b>FM = ${b.FM.toFixed(2)}</b>`);
    put('r-ct', b.CT.toFixed(3)); put('r-cp', b.CP.toFixed(3)); put('r-fm', b.FM.toFixed(2)); put('r-hr', fmt(rpm) + ' rpm');
    const c = q('cv-fm'); if (c && c.offsetParent) { const f = [], r = []; for (let P = 2; P <= 7.01; P += 0.25) { const hr = hoverRpm({ ...o, P }, 2.8); f.push([P, bemt({ ...o, P, rpm: hr }).FM]); r.push([P, hr / 15000]); }
      plot(c, [{ pts: f, c: C.acc }, { pts: r, c: C.air, w: 1.5, dash: [4, 3] }, { dot: [ps.P, b.FM], c: C.acc }], { x0: 2, x1: 7, y0: 0, y1: 0.8, xl: '螺距 P：2 → 7 in', fy: v => v.toFixed(1) }); }
  }
  if (k === 4) {
    const n = ps.rpm / 60, vt = Math.PI * ps.D * IN * n, M = vt / 343, bpf = ps.B * n;
    put('c-tip', `π · ${(ps.D * IN).toFixed(3)} · ${n.toFixed(0)} / 343 = <b>M ${M.toFixed(2)}</b>；f = ${ps.B} · ${n.toFixed(0)} = <b>${fmt(bpf)} Hz</b>`);
    put('r-vt', fmt(vt) + ' m/s'); put('r-mt', M.toFixed(2), M > 0.6); put('r-bpf', fmt(bpf) + ' Hz');
    put('r-note', bpf < 150 ? '低沉嗡嗡' : bpf < 400 ? '嗡嗡聲' : bpf < 900 ? '尖銳嗡鳴' : '刺耳尖叫');
    if (ps.audio) setTone(bpf);
  }
  if (k === 5) {
    const r = ps.h, ratio = 1 / (1 - Math.pow(1 / (4 * r), 2)), R = 8 * IN / 2;
    put('c-ge', `z / R = ${r.toFixed(2)} → <b>T 增加 ${((ratio - 1) * 100).toFixed(1)}%</b>`);
    put('c-gp', `= 1 − (1 / ${(4 * r).toFixed(2)})² = <b>${((1 - Math.pow(1 / (4 * r), 2)) * 100).toFixed(1)}%</b>，省下 ${(Math.pow(1 / (4 * r), 2) * 100).toFixed(1)}%`);
    put('r-gz', fmt(r * R * 100, 1) + ' cm（8 吋槳）'); put('r-gr', '+' + ((ratio - 1) * 100).toFixed(1) + '%'); put('r-gp', (Math.pow(1 / (4 * r), 2) * 100).toFixed(1) + `%（總功率約省 ${(Math.pow(1 / (4 * r), 2) * 0.52 * 100).toFixed(1)}%，FM 0.52）`);
    const c = q('cv-ge'); if (c && c.offsetParent) { const pts = []; for (let z = 0.6; z <= 5; z += 0.05) pts.push([z, 1 / (1 - Math.pow(1 / (4 * z), 2))]);
      plot(c, [{ pts, c: C.acc }, { dot: [r, ratio], c: C.acc }], { x0: 0.5, x1: 5, y0: 1, y1: 1.2, xl: 'z / R：0.5 → 5', fy: v => '×' + v.toFixed(2) }); }
  }

}
// ---------- 聲音 ----------
function toggleTone() { if (ps.audio) { stopTone(); return; }
  try { const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'sine'; gn.gain.value = 0.03; o.connect(gn); o2.connect(gn); gn.connect(ac.destination); o.start(); o2.start(); ps.audio = { ac, o, o2 }; setTone(ps.B * ps.rpm / 60);
    const b = q('n-play'); if (b) b.textContent = '■ 停止'; } catch (e) {} }
function setTone(f) { if (!ps.audio) return; ps.audio.o.frequency.value = Math.min(f, 4000); ps.audio.o2.frequency.value = Math.min(f * 2, 8000); }
function stopTone() { if (!ps.audio) return; try { ps.audio.o.stop(); ps.audio.o2.stop(); ps.audio.ac.close(); } catch (e) {} ps.audio = null; const b = q('n-play'); if (b) b.textContent = '▶ 聽聽看'; }

// ---------- 迴圈與連動 ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!document.hidden && active()) stage3.frame(); else if (ps.audio) stopTone();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
function takeLink() {
  if (!active() || !window.LINK) return; const p = window.LINK.take('prop'); if (!p) return;
  ps.ctx = p.from ? p : null; go(p.step || 0);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); takeLink();
