// 原理圖鑑｜無人機 2 螺旋槳原理
// 3D 舞台（prop-stage.js）＋說明欄計算：動量理論、葉素動量理論（BEMT，含 Prandtl 槳尖損失）、Joukowski 翼型位勢流、效率、槳尖速度與噪音、地面效應
import { createStage } from './prop-stage.js?v=1470';
import { step, refs, list, legend, chart, dress } from './p2-step.js?v=1470';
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
const TH = ((window.PARTS && window.PARTS.mass) || 1195) * 9.80665 / 4000;   // 懸停時一顆槳的推力（N）
const ps = { step: 0, T: Math.round(TH * 10) / 10, D: 8, rpm: 6990, P: 3.8, B: 2, rr: 0.75, alpha: 6, h: 1.5, ctx: null, t: 0, audio: null };
// 預設轉速 = 本頁 BEMT 算出的懸停轉速（每顆推力 = 全機重量 ÷ 4），與全站共用工作點一致
ps.rpm = Math.round(hoverRpm({ D: 8, P: 3.8, B: 2 }, TH) / 10) * 10;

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
const PH = k => window.photoThumb ? window.photoThumb(...k) : '';
const REFS = refs(['J. G. Leishman, <i>Principles of Helicopter Aerodynamics</i>, 2nd ed., Cambridge, 2006.', 'W. Johnson, <i>Rotorcraft Aeromechanics</i>, Cambridge, 2013.']);
const STEPS = [
  { t: '推空氣的圓盤', html: () => step({
    p: ['先不管槳葉的形狀，把轉動的螺旋槳看成一片圓盤。空氣從上面被吸進來，穿過圓盤往下衝，槳就被反推上去。往下的氣流會繼續加速，到了遠處比穿過圓盤時快一倍，所以氣柱會縮細。',
      '推力不變，拉大槳徑看看。大槳每秒推到的空氣多，輕輕往下送就夠了。小槳得把空氣吹得很急，多花的力氣都留在那股風裡。直升機的旋翼做得很大，也是為了省這份力氣。'],
    act: ctl('m-T', '推力 T（一顆槳）', 0.5, 10, 0.1) + ctl('m-D', '槳徑 D', 4, 14, 0.5),
    out: res([['r-vi', '穿過圓盤的風速'], ['r-pi', '理想功率']]),
    calc: fx('v<sub>i</sub> = √(T / 2ρA)，P<sub>理想</sub> = T · v<sub>i</sub>', 'c-mom') + res([['r-vw', '遠處的風速 2v<sub>i</sub>'], ['r-gw', '每瓦推力（理想）']]) + gloss([['v<sub>i</sub>', '誘導速度（induced velocity，m/s）：空氣穿過圓盤的速度。'], ['A', '圓盤面積 πR²（m²）。'], ['ρ', '空氣密度，1.225 kg/m³。']]),
    notes: list(['這套算法叫動量理論（momentum theory），圓盤叫致動盤（actuator disk）。它算出來的是下限，真的槳要多花約一倍的功率。', `同樣 ${TH.toFixed(1)} N，8 吋槳的理想功率比 5 吋少約 40%。`]), src: REFS }) },
  { t: '切下一小段槳葉', html: () => step({
    p: ['從一片槳切下一小段，剖面跟機翼很像。槳在轉，這一段迎面吃到一股風，空氣同時又往下流。兩股風加起來，才是葉片真正碰到的風。葉片和這股風夾的角度叫<b>攻角</b>（angle of attack）。',
      '把位置從槳根拉到槳尖。外側掃得快，推力大半從這裡來，葉片要放平一點。內側掃得慢，葉片就得立起來。從根部看到尖端，整片槳是扭著的。'],
    act: ctl('b-rr', '位置（0 軸心、1 槳尖）', 0.2, 0.98, 0.01) + ctl('b-rpm', '轉速', 2000, 14000, 10),
    out: chart('cv-span', 150, '推力沿槳葉的分布') + legend([[C.acc, '每一段的推力'], [C.v, '往下的風速']]),
    calc: fx('α = β − φ，φ = atan(v<sub>i</sub> / Ωr)', 'c-ang') + fx('dT = B · ½ρU²c (C<sub>L</sub>cos φ − C<sub>D</sub>sin φ) dr', 'c-dT') + res([['r-a', '這一段的攻角 α'], ['r-T', '整顆槳的推力'], ['r-Pw', '軸功率'], ['r-FM', '效率 FM']]) + gloss([['β', '葉片和旋轉平面的夾角。'], ['φ', '相對風和旋轉平面的夾角。'], ['Ω', '角速度（rad/s）；Ωr 是這一段往前掃的速度。'], ['U', '相對風的速度（m/s）。'], ['c', '這一段的弦長（m）。']]),
    notes: list(['一段一段算再加起來，叫葉素理論（blade element theory, BET）。', '最靠近槳尖的一小截推力會掉下來：下面的高壓空氣從尖端繞到上面，把壓力差抵掉一部分。', '弦長分布與翼型係數是示意值，轉速和推力校正到無人機頁那台機的懸停點附近。']), src: REFS }) },
  { t: '翼型與失速', html: () => step({
    p: ['把手伸出車窗斜斜擋風，手會被往上抬。槳葉也一樣，斜一點，升力就大一點。圖上顏色暖的地方流得快、壓力低，葉片大半是被上面的低壓吸上去的。',
      '慢慢加大攻角，過了 14° 左右，曲線突然往下掉。空氣貼不住上表面，亂成一團，叫<b>失速</b>（stall）。平常讓葉片停在 4–6° 最省力，槳葉的扭轉就是照這個角度安排的。'],
    act: ctl('a-al', '攻角 α', -6, 22, 0.5),
    out: chart('cv-cl', 150, '升力係數曲線') + legend([[C.lift, '升力係數 C<sub>L</sub>'], [C.drag, '阻力係數 C<sub>D</sub> × 10']]),
    calc: fx('C<sub>L</sub> ≈ a (α − α<sub>0</sub>)，C<sub>p</sub> = 1 − (V/U)²', 'c-cl') + res([['r-cl', 'C<sub>L</sub>'], ['r-cd', 'C<sub>D</sub>'], ['r-ld', '升阻比 L/D'], ['r-st', '狀態']]) + gloss([['a', '升力線斜率，5.7 /rad（估計值；薄翼理論是 2π）。'], ['C<sub>p</sub>', '壓力係數：負值代表比周圍壓力低。']]),
    notes: list(['常聽到「上表面比較長，空氣要跑快一點才能同時到達後緣」，這個說法是錯的。上面的空氣其實比下面的更早到。', '升力的大小由繞著翼型的環量（circulation）決定，L′ = ρUΓ。', '圖上的流線是理想流體的解，本身不會失速；失速後的亂流是示意。']), src: REFS }) },
  { t: '螺距與葉片數', html: () => step({
    p: ['槳上印的 8×3.8，前面是直徑 8 吋，後面的 3.8 是<b>螺距</b>（pitch），意思是轉一圈理論上往前鑽 3.8 吋。螺距大，葉片就立得比較陡。',
      `曲線上每一點都推出同樣的 ${TH.toFixed(1)} N，只比誰省力。FM 是理想功率除以實際功率，滿分是 1，小型槳大約 0.5。螺距調得太大，葉片接近失速，分數就往下掉。`],
    act: ctl('e-P', '螺距 P', 2, 7, 0.1) + ctl('e-B', '葉片數 B', 2, 5, 1),
    out: chart('cv-fm', 160, '效率對螺距') + legend([[C.acc, '效率 FM'], [C.air, '懸停轉速（比例）']]),
    calc: fx('FM = P<sub>理想</sub> / P = C<sub>T</sub><sup>3/2</sup> / (√2 · C<sub>P</sub>)', 'c-fm') + res([['r-fm', 'FM'], ['r-hr', '懸停轉速'], ['r-ct', '推力係數 C<sub>T</sub>'], ['r-cp', '功率係數 C<sub>P</sub>']]),
    notes: list(['FM 是 figure of merit 的縮寫，只用在懸停。', '這個模型把多加的葉片當成面積變大，沒有算葉片互相干擾和小葉片的額外阻力，所以葉片多的時候分數偏高。實際上同直徑的兩葉槳通常最省電，機架裝不下大槳時才改用三葉、四葉。']) + `<div class="ph-row">${PH(['prop-sizes', '實物：12×4.5、10×4.5、8×4.5 吋'])}</div>`, src: REFS }) },
  { t: '槳尖速度與噪音', html: () => step({
    p: [`8 吋槳懸停時每分鐘轉七千圈左右，槳尖的時速約 270 公里。接近音速時，阻力和噪音都會暴增，所以一般把槳尖壓在音速的六成以下。`,
      '無人機的嗡嗡聲，來自葉片一片一片掃過空氣。兩葉槳轉一圈響兩下，每秒響幾下就是聲音的頻率。按「聽聽看」再拉轉速，音高會跟著變。想安靜一點，就換大槳慢慢轉。'],
    act: ctl('n-rpm', '轉速', 1000, 20000, 10) + ctl('n-D', '槳徑 D', 4, 14, 0.5) + ctl('n-B', '葉片數 B', 2, 5, 1) + '<div class="ctl-row"><button type="button" class="tool-btn" id="n-play">▶ 聽聽看</button></div>',
    out: res([['r-vt', '槳尖速度'], ['r-bpf', '聲音頻率']]),
    calc: fx('M<sub>尖</sub> = πDn / a，f = B · n', 'c-tip') + res([['r-mt', '槳尖馬赫數'], ['r-note', '聽起來像']]) + gloss([['M<sub>尖</sub>', '槳尖速度除以音速（馬赫數，無因次）。'], ['a', '音速，343 m/s。'], ['f', '槳葉通過頻率（blade passing frequency，Hz）。']]),
    notes: list(['聲音是用算出來的頻率合成的，音量很小。真實的槳聲還混了亂流和馬達的聲音。']), src: REFS }) },
  { t: '貼近地面', html: () => step({
    p: ['降落到離地一兩個手掌高的時候，飛機常會浮一下。往下吹的風被地面擋住，只好往四周散開，槳推起來比較省力。這種現象叫<b>地面效應</b>（ground effect）。',
      '把高度拉低，看曲線往上翹。離地超過一個槳徑，推力只多百分之一二，再高就感覺不到了。四顆槳的尾流會在機身底下互相碰撞，真的飛機浮得比這條曲線明顯。'],
    act: ctl('g-h', '高度 ÷ 槳半徑', 0.6, 5, 0.05),
    out: chart('cv-ge', 150, '地面效應曲線'),
    calc: fx('T<sub>近地</sub> / T<sub>空中</sub> = 1 / (1 − (R / 4z)²)（同功率）', 'c-ge') + fx('P<sub>近地</sub> / P<sub>空中</sub> = 1 − (R / 4z)²（同推力）', 'c-gp') + res([['r-gz', '離地高度'], ['r-gr', '推力增加'], ['r-gp', '省下的誘導功率']]) + gloss([['z', '槳盤離地高度（m）。'], ['R', '槳的半徑（m）。']]),
    notes: list(['公式是單旋翼的簡化式，z / R 小於 0.5 就不準。', '多旋翼的地面效應比單旋翼強，見來源裡 Sanchez-Cuevas 等人的實驗。']),
    src: refs(['I. C. Cheeseman, W. E. Bennett, “The Effect of the Ground on a Helicopter Rotor in Forward Flight,” ARC R&amp;M 3021, 1955.', 'P. J. Sanchez-Cuevas, G. Heredia, A. Ollero, “Characterization of the Aerodynamic Ground Effect and Its Influence in Multirotor Control,” <i>Int. J. Aerospace Eng.</i>, 2017.']) }) },
];

// ---------- 舞台：同一顆 3D 螺旋槳，換步驟只換鏡頭與圖層 ----------
const sectionAt = () => { const b = bemt({ D: ps.D, P: ps.P, B: ps.B, rpm: ps.rpm }); return b.st.reduce((a, s) => Math.abs(s.rr - ps.rr) < Math.abs(a.rr - ps.rr) ? s : a); };
const stage3 = createStage(cv, { ps, resync, phys: { TH, ps, bemt, hoverRpm, airfoil, sectionAt, JK, jz, jvel, JFOIL } });

// ---------- 說明欄 ----------
const BIND = [['m-T', 'T'], ['m-D', 'D'], ['b-rr', 'rr'], ['b-rpm', 'rpm'], ['b-P', 'P'], ['a-al', 'alpha'], ['e-P', 'P'], ['e-B', 'B'], ['n-rpm', 'rpm'], ['n-D', 'D'], ['n-B', 'B'], ['g-h', 'h']];
function resync() { for (const [id, k] of BIND) { const e = q(id); if (e) e.value = ps[k]; } update(); }   // 3D 上拖完，滑桿跟著走
function render() {
  const k = ps.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'prop', here: '螺旋槳', steps: STEPS.map(s => s.t), k, go, next: ['motor', '馬達', { type: 'brushed', step: 0 }] });
  bind(BIND, ps, update);
  const pb = q('n-play'); if (pb) pb.addEventListener('click', toggleTone);
  info.scrollTop = 0;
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
    const o = { D: ps.D, P: ps.P, B: ps.B }, rpm = hoverRpm(o, TH), b = bemt({ ...o, rpm });
    put('c-fm', `C<sub>T</sub> = ${b.CT.toFixed(3)}，C<sub>P</sub> = ${b.CP.toFixed(3)} → <b>FM = ${b.FM.toFixed(2)}</b>`);
    put('r-ct', b.CT.toFixed(3)); put('r-cp', b.CP.toFixed(3)); put('r-fm', b.FM.toFixed(2)); put('r-hr', fmt(rpm) + ' rpm');
    const c = q('cv-fm'); if (c && c.offsetParent) { const f = [], r = []; for (let P = 2; P <= 7.01; P += 0.25) { const hr = hoverRpm({ ...o, P }, TH); f.push([P, bemt({ ...o, P, rpm: hr }).FM]); r.push([P, hr / 15000]); }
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
