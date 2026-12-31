// 原理圖鑑｜無人機 2 螺旋槳原理
// 3D 舞台（prop-stage.js）＋說明欄計算：動量理論、葉素動量理論（BEMT，含 Prandtl 槳尖損失）、Joukowski 翼型位勢流、效率、槳尖速度與噪音、地面效應
import { createStage } from './prop-stage.js?v=1490';
import { pt as P } from './explain.js?v=1490';
import { step3, guide, refs, list, legend, chart, dress } from './p2-step.js?v=1490';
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
  { t: '推空氣的圓盤', html: () => step3({
    take: '螺旋槳把空氣往下推，得到往上的推力。同樣的推力，槳越大，需要的功率越小。',
    p: `先把轉動的槳看成一片${P('disc', '圓盤', '#e2551b')}。空氣從上面被吸進來，往下加速，形成一道越來越細的${P('tube', '氣柱', '#3f63c9')}。${P('thrust', '橘色箭頭', '#e2551b')}是推力，${P('vi', '紫色箭頭', '#9a4fbf')}是空氣穿過圓盤的速度，叫<b>誘導速度</b>（induced velocity），到了${P('v2', '下方', '#9a4fbf')}會再快一倍。`,
    todo: [{ do: '槳徑縮小到 4 吋', see: '風速從 6.0 增加到 12.1 m/s，功率變成兩倍，35 W。' }, { do: '槳徑加大到 12 吋', see: '風速降到 4.0 m/s，只要 11.7 W。' }, { do: '推力加倍到 5.8 N', see: '功率增加到 33 W，是 2.8 倍，超過兩倍。' }],
    act: ctl('m-D', '槳徑 D', 4, 14, 0.5) + ctl('m-T', '推力 T（一顆槳）', 0.5, 10, 0.1),
    out: res([['r-vi', '穿過圓盤的風速'], ['r-pi', '理想功率']]),
    why: ['大槳為什麼比較省力', '推力等於每秒推動的空氣質量，乘上空氣增加的速度。大槳每秒碰到的空氣多，只要輕輕加速就夠了。留在氣流裡的動能和速度平方成正比，速度低，浪費的能量就少。直升機的旋翼做得很大，也是同樣的原因。'],
    calc: fx('v<sub>i</sub> = √(T / 2ρA)，P<sub>理想</sub> = T · v<sub>i</sub>', 'c-mom') + res([['r-vw', '遠處的風速 2v<sub>i</sub>'], ['r-gw', '每瓦推力（理想）']]) + gloss([['v<sub>i</sub>', '誘導速度（induced velocity，m/s）：空氣穿過圓盤的速度。'], ['A', '圓盤面積 πR²（m²）。'], ['ρ', '空氣密度，1.225 kg/m³。']]),
    notes: list(['這套算法叫動量理論（momentum theory），圓盤叫致動盤（actuator disk）。它算出來的是下限，真的槳要多花約一倍的功率。', `同樣 ${TH.toFixed(1)} N，8 吋槳的理想功率比 5 吋少約 40%。`]), src: REFS }) },
  { t: '切下一小段槳葉', html: () => step3({
    take: '槳葉外側掃得快，推力大半來自外側。內側掃得慢，葉片必須立得比較陡，所以整片是扭的。',
    p: `從${P('blade', '槳葉', '#e2551b')}切下一小段來看，剖面和機翼很像。葉片往前掃，同時空氣往下流，兩個速度合起來是葉片真正遇到的風。葉片和這股風的夾角叫<b>攻角</b>（angle of attack）。剖面上的綠色箭頭是升力，紅色是阻力。`,
    todo: [{ do: '位置移到 0.3，靠近軸心', see: '迎面風只剩 24 m/s，葉片立起約 26°，推力很小。' }, { do: '位置移到 0.88', see: '葉片放平到約 10°，圖上的推力接近最高點。' }, { do: '轉速加倍，拉到 14,000 rpm', see: '推力從 2.9 增加到 11.2 N，將近 4 倍，攻角不變。' }],
    act: ctl('b-rr', '位置（0 軸心、1 槳尖）', 0.2, 0.98, 0.01) + ctl('b-rpm', '轉速', 2000, 14000, 10),
    out: res([['r-b', '葉片角度'], ['r-a', '攻角'], ['r-T', '整顆槳的推力']]) + chart('cv-span', 130, '推力沿槳葉的分布') + legend([[C.acc, '每一段的推力'], [C.v, '往下的風速', 1]]),
    why: ['葉片為什麼要扭轉', '升力和風速平方成正比，越靠外側掃得越快，推力越大。可是空氣往下流的速度，內側和外側差不多。內側往前掃得慢，合起來的風就比較斜，葉片要立得更陡，攻角才會合適。如果做成不扭的平板，內側會推不動空氣，或者外側的角度太大。'],
    calc: fx('α = β − φ，φ = atan(v<sub>i</sub> / Ωr)', 'c-ang') + fx('dT = B · ½ρU²c (C<sub>L</sub>cos φ − C<sub>D</sub>sin φ) dr', 'c-dT') + res([['r-Pw', '軸功率'], ['r-FM', '效率 FM']]) + gloss([['β', '葉片和旋轉平面的夾角。'], ['φ', '相對風和旋轉平面的夾角。'], ['Ω', '角速度（rad/s）；Ωr 是這一段往前掃的速度。'], ['U', '相對風的速度（m/s）。'], ['c', '這一段的弦長（m）。']]),
    notes: list(['一段一段算再加起來，叫葉素理論（blade element theory, BET）。', '最靠近槳尖的一小截推力會掉下來：下面的高壓空氣從尖端繞到上面，把壓力差抵掉一部分。', '弦長分布與翼型係數是示意值，轉速和推力校正到無人機頁那台機的懸停點附近。']), src: REFS }) },
  { t: '翼型與失速', html: () => step3({
    take: '攻角越大，升力越大，但是超過約 14° 就會失速，升力下降，阻力大增。',
    p: `${P('blade', '槳葉剖面', '#e2551b')}斜斜迎向風，上表面的空氣流得快，壓力低；下表面流得慢，壓力高。壓力差把葉片往上推，就是升力。剖面邊緣的橘色是低壓，藍色是高壓，橘色的面積比較大，升力大半來自上表面。`,
    todo: [{ do: '攻角加到 12°', see: '升力係數從 0.80 增加到 1.39，流線跟著彎得更多。' }, { do: '再加到 15°', see: '升力係數降到 1.03，升阻比只剩 3，這叫失速（stall）。' }, { do: '攻角降到 −2°', see: '升力剛好是零。0° 時還有升力，因為翼型是彎的。' }],
    act: ctl('a-al', '攻角 α', -6, 22, 0.5),
    out: res([['r-cl', '升力係數'], ['r-ld', '升阻比']]) + chart('cv-cl', 140, '升力係數曲線') + legend([[C.lift, '升力係數 C<sub>L</sub>'], [C.drag, '阻力係數 C<sub>D</sub> × 10']]),
    why: ['失速是怎麼發生的', '空氣繞過前緣以後，要從低壓的地方流向壓力較高的後緣，速度會越來越慢。攻角太大，壓力差太多，貼近表面的空氣走到一半就停住，整片氣流離開上表面，變成亂流。低壓區消失，升力就下降。槳葉的扭轉讓大部分的位置維持在 4–6°，離失速還有距離。'],
    calc: fx('C<sub>L</sub> ≈ a (α − α<sub>0</sub>)，C<sub>p</sub> = 1 − (V/U)²', 'c-cl') + res([['r-cd', 'C<sub>D</sub>'], ['r-st', '狀態']]) + gloss([['a', '升力線斜率，5.7 /rad（估計值；薄翼理論是 2π）。'], ['C<sub>p</sub>', '壓力係數：負值代表比周圍壓力低。']]),
    notes: list(['常聽到「上表面比較長，空氣要跑快一點才能同時到達後緣」，這個說法是錯的。上面的空氣其實比下面的更早到。', '升力的大小由繞著翼型的環量（circulation）決定，L′ = ρUΓ。', '圖上的流線是理想流體的解，本身不會失速；失速後的亂流是示意。']), src: REFS }) },
  { t: '螺距與葉片數', html: () => step3({
    take: '螺距太小，槳要轉得很快；螺距太大，葉片接近失速。兩種情況都比較耗電。',
    p: `槳上印的 8×3.8，前面是直徑 8 吋，後面的 3.8 吋是<b>螺距</b>（pitch），表示轉一圈理論上前進的距離。${P('blades', '葉片', '#e2551b')}立得越陡，螺距越大。圓盤的顏色越深，那一圈的推力越大。上下扳動葉片可以改螺距，按${P('hub', '槳轂', '#aab2bb')}可以增加葉片。`,
    todo: [{ do: '螺距降到 2 吋', see: '要轉到 10,033 rpm 才撐得住，功率增加到 51 W。' }, { do: '螺距加到 7 吋', see: '只要 5,821 rpm，功率卻有 42 W，內側已經失速。' }, { do: '螺距調到 4.5 吋附近', see: '功率降到最低，約 34 W，效率 FM 超過 0.5。' }],
    act: ctl('e-P', '螺距 P', 2, 7, 0.1) + ctl('e-B', '葉片數 B', 2, 5, 1),
    out: res([['r-hr', '懸停轉速'], ['r-p4', '軸功率'], ['r-fm', '效率 FM']]) + chart('cv-fm', 140, '效率對螺距') + legend([[C.acc, '效率 FM'], [C.air, '懸停轉速（比例）', 1]]),
    why: ['為什麼有一個最省電的螺距', `每一種槳都要推出同樣的 ${TH.toFixed(1)} N。螺距小，攻角小，只能靠高轉速補足，葉片和空氣的摩擦隨轉速大幅增加。螺距大，攻角跟著變大，阻力增加得比升力快。FM（figure of merit）是理想功率除以實際功率，小型槳大約 0.5，另外一半消耗在阻力上。`],
    calc: fx('FM = P<sub>理想</sub> / P = C<sub>T</sub><sup>3/2</sup> / (√2 · C<sub>P</sub>)', 'c-fm') + res([['r-ct', '推力係數 C<sub>T</sub>'], ['r-cp', '功率係數 C<sub>P</sub>']]),
    notes: list(['FM 是 figure of merit 的縮寫，只用在懸停。', '這個模型把多加的葉片當成面積變大，沒有算葉片互相干擾和小葉片的額外阻力，所以葉片多的時候分數偏高。實際上同直徑的兩葉槳通常最省電，機架裝不下大槳時才改用三葉、四葉。']) + `<div class="ph-row">${PH(['prop-sizes', '實物：12×4.5、10×4.5、8×4.5 吋'])}</div>`, src: REFS }) },
  { t: '槳尖速度與噪音', html: () => step3({
    take: '槳尖是整片槳最快的地方。越接近音速，阻力和噪音越大，所以大槳要慢慢轉。',
    p: `${P('rim', '槳尖', '#2f9e44')}畫出的圓圈會隨速度變色，綠色表示低於音速的一半，紅色表示超過七成。${P('blades', '葉片', '#e2551b')}每掃過一次就推出一道壓力波，兩葉槳轉一圈有兩道。每秒幾道就是聲音的頻率，叫<b>槳葉通過頻率</b>（blade passing frequency）。`,
    todo: [{ do: '轉速加到 14,000 rpm', see: '槳尖速度從 76 增加到 149 m/s，頻率 467 Hz，聲音變尖。' }, { do: '槳徑加大到 14 吋', see: '槳尖速度 261 m/s，圓圈變紅，已經是音速的 76%。' }, { do: '轉速降到 4,000 rpm', see: '槳尖速度回到 74 m/s，頻率 133 Hz，聲音低沉許多。' }],
    act: ctl('n-rpm', '轉速', 1000, 20000, 10) + ctl('n-D', '槳徑 D', 4, 14, 0.5) + ctl('n-B', '葉片數 B', 2, 5, 1) + '<div class="ctl-row"><button type="button" class="tool-btn" id="n-play">▶ 聽聽看</button></div>',
    out: res([['r-vt', '槳尖速度'], ['r-mt', '馬赫數'], ['r-bpf', '聲音頻率']]),
    why: ['為什麼不能超過音速', '空氣靠壓力波把擾動傳出去，壓力波的速度就是音速。槳尖接近音速時，前面的空氣來不及讓開，被擠在葉片前緣，形成震波，阻力和噪音突然增加。一般設計會把槳尖速度控制在音速的六成以下。想要安靜，就用比較大的槳，轉慢一點。'],
    calc: fx('M<sub>尖</sub> = πDn / a，f = B · n', 'c-tip') + res([['r-note', '聽起來像']]) + gloss([['M<sub>尖</sub>', '槳尖速度除以音速（馬赫數，無因次）。'], ['a', '音速，343 m/s。'], ['f', '槳葉通過頻率（blade passing frequency，Hz）。']]),
    notes: list(['聲音是用算出來的頻率合成的，音量很小。真實的槳聲還混了亂流和馬達的聲音。']), src: REFS }) },
  { t: '貼近地面', html: () => step3({
    take: '離地很近時，往下的氣流被地面擋住，同樣的功率會得到更大的推力，這叫地面效應。',
    p: `${P('blades', '螺旋槳', '#e2551b')}吹下來的氣流碰到${P('ground', '地面', '#8b929b')}，只能往四周散開，往下的速度變慢。${P('thrust', '橘色箭頭', '#e2551b')}是同樣功率得到的推力，離地越近越長。<b>地面效應</b>（ground effect）的強弱由高度和槳半徑的比例決定。`,
    todo: [{ do: '高度降到 1 倍槳半徑', see: '離地 10.2 cm，推力增加 6.7%。' }, { do: '再降到 0.6 倍', see: '離地只有 6.1 cm，推力增加 21%，曲線急速上升。' }, { do: '升高到 3 倍', see: '只增加 0.7%，幾乎感覺不到地面。' }],
    act: ctl('g-h', '高度 ÷ 槳半徑', 0.6, 5, 0.05),
    out: res([['r-gz', '離地高度（8 吋槳）'], ['r-gr', '推力增加']]) + chart('cv-ge', 150, '地面效應曲線') + legend([[C.acc, '近地推力 ÷ 空中推力']]),
    why: ['降落時為什麼會浮一下', '空氣往下流得越慢，槳要付出的功率就越少，所以功率不變時推力會增加。飛機下降到離地一個槳徑以內，推力突然變大，機身就停住，甚至往上浮。飛手或飛控要再收一點油門才會落地。四顆槳的氣流在機身下方互相碰撞，實際的效果比這條曲線明顯。'],
    calc: fx('T<sub>近地</sub> / T<sub>空中</sub> = 1 / (1 − (R / 4z)²)（同功率）', 'c-ge') + fx('P<sub>近地</sub> / P<sub>空中</sub> = 1 − (R / 4z)²（同推力）', 'c-gp') + res([['r-gp', '省下的誘導功率']]) + gloss([['z', '槳盤離地高度（m）。'], ['R', '槳的半徑（m）。']]),
    notes: list(['公式是單旋翼的簡化式，z / R 小於 0.5 就不準。', '多旋翼的地面效應比單旋翼強，見來源裡 Sanchez-Cuevas 等人的實驗。']),
    src: refs(['I. C. Cheeseman, W. E. Bennett, “The Effect of the Ground on a Helicopter Rotor in Forward Flight,” ARC R&amp;M 3021, 1955.', 'P. J. Sanchez-Cuevas, G. Heredia, A. Ollero, “Characterization of the Aerodynamic Ground Effect and Its Influence in Multirotor Control,” <i>Int. J. Aerospace Eng.</i>, 2017.']) }) },
];

// ---------- 舞台：同一顆 3D 螺旋槳，換步驟只換鏡頭與圖層 ----------
const sectionAt = () => { const b = bemt({ D: ps.D, P: ps.P, B: ps.B, rpm: ps.rpm }); return b.st.reduce((a, s) => Math.abs(s.rr - ps.rr) < Math.abs(a.rr - ps.rr) ? s : a); };
const stage3 = createStage(cv, { ps, resync, phys: { TH, ps, bemt, hoverRpm, airfoil, sectionAt, JK, jz, jvel, JFOIL } });

// ---------- 說明欄 ----------
const BIND = [['m-T', 'T'], ['m-D', 'D'], ['b-rr', 'rr'], ['b-rpm', 'rpm'], ['b-P', 'P'], ['a-al', 'alpha'], ['e-P', 'P'], ['e-B', 'B'], ['n-rpm', 'rpm'], ['n-D', 'D'], ['n-B', 'B'], ['g-h', 'h']];
function resync() { for (const [id, k] of BIND) { const e = q(id); if (e) e.value = ps[k]; } update(); }   // 3D 上拖完，滑桿跟著走
let gdReady = false;
function render() {
  const k = ps.step;
  info.innerHTML = `<div class="step-body"><h3>${STEPS[k].t}</h3>${STEPS[k].html()}</div>`;
  dress(info, { id: 'prop', here: '螺旋槳', steps: STEPS.map(s => s.t), k, go, next: ['motor', '馬達', { type: 'brushed', step: 0 }] });
  bind(BIND, ps, update);
  const pb = q('n-play'); if (pb) pb.addEventListener('click', toggleTone);
  if (gdReady) GD.reset(); info.scrollTop = 0;
  update();
}
const HOVER = ps.rpm;
function go(k) { stopTone(); ps.step = Math.max(0, Math.min(STEPS.length - 1, k)); Object.assign(ps, { T: Math.round(TH * 10) / 10, D: 8, rpm: HOVER, P: 3.8, B: 2, rr: 0.75, alpha: 6, h: 1.5 });   // 每一步都從同一顆槳開始
  ps.rings = []; render(); }
let NOW = {};   // 這一步算好的數字，給即時結果句用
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
    put('r-T', b.T.toFixed(1) + ' N'); put('r-Pw', b.P.toFixed(1) + ' W'); put('r-FM', b.FM.toFixed(2)); put('r-a', d(st.a) + '°', st.a > ASTALL); put('r-b', d(st.beta) + '°'); put('r-u', st.U.toFixed(0) + ' m/s'); NOW = { st, T: b.T };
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
    put('r-ct', b.CT.toFixed(3)); put('r-cp', b.CP.toFixed(3)); put('r-fm', b.FM.toFixed(2)); put('r-hr', fmt(rpm) + ' rpm'); put('r-p4', b.P.toFixed(0) + ' W'); NOW = { FM: b.FM, rpm, P: b.P };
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
    put('r-gz', fmt(r * R * 100, 1) + ' cm'); put('r-gr', '+' + ((ratio - 1) * 100).toFixed(1) + '%'); put('r-gp', (Math.pow(1 / (4 * r), 2) * 100).toFixed(1) + `%（總功率約省 ${(Math.pow(1 / (4 * r), 2) * 0.52 * 100).toFixed(1)}%，FM 0.52）`);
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
  if (!document.hidden && active()) { stage3.frame(); GD.tick(dt); } else if (ps.audio) stopTone();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
// ---------- 說明欄：零件、即時結果句、打勾 ----------
const near = (a, b, e) => Math.abs(a - b) <= e, mom = () => { const A = Math.PI * (ps.D * IN / 2) ** 2, v = Math.sqrt(ps.T / (2 * RHO * A)); return [v, ps.T * v]; }, tipM = () => Math.PI * ps.D * IN * ps.rpm / 60 / 343, deg = x => fmt(x * 180 / Math.PI);
const GD = guide({ info, step: () => ps.step, find: id => stage3.find(id),
  say: [
    () => { const [v, p] = mom(); return `空氣以 ${v.toFixed(1)} m/s 穿過圓盤，推力 ${ps.T.toFixed(1)} N 至少需要 <b>${p.toFixed(1)} W</b>。`; },
    () => { const s = NOW.st; return s ? `這一段的迎面風 ${s.U.toFixed(0)} m/s，葉片立起 ${deg(s.beta)}°，攻角 <b>${deg(s.a)}°</b>${s.a > ASTALL ? '，已經失速' : ''}。` : ''; },
    () => { const { cl, cd } = airfoil(ps.alpha * Math.PI / 180); return ps.alpha > 14 ? '氣流離開上表面，<b>升力下降，阻力大增</b>。' : near(cl, 0, 0.03) ? '上下表面的壓力差互相抵銷，<b>沒有升力</b>。' : `氣流貼著上表面，每 1 份阻力換到 <b>${(cl / cd).toFixed(1)} 份升力</b>。`; },
    () => NOW.FM ? `推 ${TH.toFixed(1)} N 需要 ${fmt(NOW.rpm)} rpm、<b>${NOW.P.toFixed(0)} W</b>，其中 ${fmt(NOW.FM * 100)}% 真的用來推空氣。` : '',
    () => { const M = tipM(); return `槳尖速度是音速的 <b>${fmt(M * 100)}%</b>，${M < 0.5 ? '還在安靜的範圍' : M < 0.7 ? '噪音明顯增加' : '噪音和阻力都很大'}。`; },
    () => { const g = (1 / (1 - (1 / (4 * ps.h)) ** 2) - 1) * 100; return `離地 ${fmt(ps.h * 10.16, 1)} cm，同樣的功率多出 <b>${g.toFixed(1)}%</b> 的推力。`; },
  ],
  done: [
    () => [ps.D <= 4.2, ps.D >= 11.9, near(ps.T, 5.8, 0.15) && ps.D >= 11.9],
    () => [near(ps.rr, 0.3, 0.03), near(ps.rr, 0.88, 0.04), ps.rpm >= 13800],
    () => [near(ps.alpha, 12, 0.6), ps.alpha >= 14.5, near(ps.alpha, -2, 0.4)],
    T => { if (ps.P >= 6.9) T.hi = true; return [ps.P <= 2.1, ps.P >= 6.9, T.hi && near(ps.P, 4.5, 0.25)]; },
    () => [near(ps.rpm, 14000, 250) && ps.D < 9, ps.rpm > 13000 && ps.D >= 13.9, near(ps.rpm, 4000, 250) && ps.D >= 13.9],
    () => [near(ps.h, 1, 0.04), ps.h <= 0.62, near(ps.h, 3, 0.15)],
  ] });
gdReady = true;
window.PROP_LAB = { ps, get st() { return stage3; } };   // 測試用
function takeLink() {
  if (!active() || !window.LINK) return; const p = window.LINK.take('prop'); if (!p) return;
  ps.ctx = p.from ? p : null; go(p.step || 0);
}
addEventListener('hashchange', () => setTimeout(takeLink, 0));
render(); takeLink();
