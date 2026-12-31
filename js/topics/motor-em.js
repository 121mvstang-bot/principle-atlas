// 原理圖鑑｜無刷馬達電磁模型與 2D 視覺化
// 12N14P 集中繞組、表貼式永磁外轉子。用於教學的簡化模型：
//   - 轉子氣隙磁通密度取近似方波 B_r(φ) ∝ tanh(k·cos(p(φ − θm)))
//   - 每相反電動勢取正弦 e_x = sin(θe − φx)，φx = 0, 2π/3, 4π/3
//   - 齒的磁動勢 F_k = s_k · i_x（s_k 為繞向 ±1），只在齒面上貢獻電樞磁場
export const PH = ['A', 'B', 'C'];
export const PH_COL = ['#f08c00', '#2f9e44', '#9c36b5'];
export const N_COL = '#e03131', S_COL = '#1971c2';
const TAU = Math.PI * 2, PHI = [0, TAU / 3, 2 * TAU / 3];
const wrap = a => ((a % TAU) + TAU) % TAU;
const angd = (a, b) => { const d = wrap(a - b); return d > Math.PI ? d - TAU : d; };

// 齒的相別與繞向：由齒位置對應的電氣角決定（ψ' = p·φk + π，取最接近的相軸）
export function windTeeth(slots = 12, p = 7) {
  const out = [];
  for (let k = 0; k < slots; k++) {
    // 每相占電氣角 60° 的半開區間：恰好落在兩相交界（差 30°）的齒一律歸前一相，
    // 否則平手時都會被判給 A 相（A 6 齒、C 只剩 2 齒）。12N14P 正確結果：每相 4 齒，aACcbBAacCBb。
    const phi = k * TAU / slots, psi = wrap(p * phi + Math.PI) - 1e-6;
    let best = null;
    for (let x = 0; x < 3; x++) for (const s of [1, -1]) {
      const d = Math.abs(angd(psi, PHI[x] + (s < 0 ? Math.PI : 0)));
      if (!best || d < best.d) best = { x, s, d };
    }
    out.push({ phi, x: best.x, s: best.s });
  }
  return out;
}

export const emf = th => PHI.map(f => Math.sin(th - f));
// 相電流。mode: 'foc' 正弦；'six' 六步方波（120° 導通），幅值換算成與 FOC 相同 RMS（相同銅損）
export function currents(th, mode, I, beta = 0) {
  if (mode === 'foc') return PHI.map(f => I * Math.sin(th - f - beta));
  const a = I * Math.sqrt(3) / 2;
  return PHI.map(f => { const u = wrap(th - f - beta + 1e-7); return u >= Math.PI / 6 && u < 5 * Math.PI / 6 ? a : u >= 7 * Math.PI / 6 && u < 11 * Math.PI / 6 ? -a : 0; });
}
// 瞬時扭力（以 FOC、β=0 為 1）
export const torque = (th, mode, beta = 0) => { const e = emf(th), i = currents(th, mode, 1, beta); return (e[0] * i[0] + e[1] * i[1] + e[2] * i[2]) / 1.5; };
// Clarke 轉換，回傳空間向量 [α, β]
const clarke = v => [(2 / 3) * (v[0] - v[1] / 2 - v[2] / 2), (2 / 3) * (Math.sqrt(3) / 2) * (v[1] - v[2])];
export function dq(th, mode, beta = 0) {
  const i = clarke(currents(th, mode, 1, beta)), d = th + Math.PI, q = d + Math.PI / 2;
  return { ia: i, id: i[0] * Math.cos(d) + i[1] * Math.sin(d), iq: i[0] * Math.cos(q) + i[1] * Math.sin(q), d, q };
}
export function ripple(mode, beta = 0) {
  let mn = 1e9, mx = -1e9, s = 0; const n = 360;
  for (let k = 0; k < n; k++) { const t = torque(k / n * TAU, mode, beta); mn = Math.min(mn, t); mx = Math.max(mx, t); s += t; }
  const avg = s / n; return { avg, mn, mx, pct: avg > 1e-6 ? (mx - mn) / avg * 100 : 0 };
}

// ---------- 畫布工具 ----------
function prep(cv) {
  // 離屏畫布（3D 剖面卡）用 cv._css = { w, h, dpr } 指定邏輯尺寸
  const o = cv._css, dpr = o ? o.dpr : Math.min(devicePixelRatio, 2), w = o ? o.w : cv.clientWidth, h = o ? o.h : cv.clientHeight; if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement), v = k => css.getPropertyValue(k).trim();
  return { g, w, h, ink: v('--ink') || '#17202b', muted: v('--muted') || '#5b6573', line: v('--line') || '#e1e4e9', bg: v('--bg') || '#fff' };
}
const mix = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const MONO = '10px "IBM Plex Mono", ui-monospace, monospace';

// ---------- 剖面：齒、繞組電流、磁鐵、氣隙磁場 ----------
// st = { thM, mode, I(0–1), beta, slots, p, showB }
export function drawSection(cv, st) {
  // 圖層 st.L：預設只畫最基本的（齒依極性著色、磁鐵、線圈相色、轉子受力箭頭）；其餘由使用者開啟
  //   cur 電流方向 ⊙⊗、label 極性字母與相別、flux 氣隙磁通、force 受力箭頭（預設開）
  const L = Object.assign({ cur: false, label: false, flux: false, force: true, float: false }, st.L || {});
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted } = c;
  const p = st.p || 7, slots = st.slots || 12, T = windTeeth(slots, p), thE = p * st.thM, I = st.I;
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 6;
  const P = (r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const cur = currents(st.thI ?? thE, st.mode, I, st.beta);   // thI：電流停在某一段不換（六步按暫停）
  const tw = TAU / slots * 0.42, half = TAU / slots * 0.13;
  // 底色圓盤：剖面卡貼在 3D 模型上時，擋住下方的 3D 線圈，避免同一個線圈出現兩次
  if (st.solid) { g.beginPath(); g.arc(cx, cy, R * 0.965, 0, TAU); g.fillStyle = c.bg; g.fill(); }
  const floatPh = st.mode === 'six' ? cur.findIndex(v => Math.abs(v) < 0.05) : -1;
  // 定子軛與軸
  g.lineWidth = 1.2; g.strokeStyle = ink;
  g.beginPath(); g.arc(cx, cy, R * 0.30, 0, TAU); g.fillStyle = mix('#9aa6b4', 0.25); g.fill(); g.stroke();
  g.beginPath(); g.arc(cx, cy, R * 0.07, 0, TAU); g.fillStyle = mix('#5b6573', 0.6); g.fill(); g.stroke();
  // 齒：通電後成為電磁鐵，依極性著色（N 紅、S 藍），越亮越強
  const Fk = T.map(t => (st.only != null && t.x !== st.only) ? 0 : t.s * cur[t.x]);
  T.forEach((t, k) => {
    const F = Fk[k], a = t.phi, col = F >= 0 ? N_COL : S_COL, al = Math.min(1, Math.abs(F)) * 0.7;
    g.beginPath();
    g.moveTo(...P(R * 0.29, a - half * 1.1)); g.lineTo(...P(R * 0.66, a - half)); g.lineTo(...P(R * 0.66, a - tw)); g.lineTo(...P(R * 0.72, a - tw));
    g.arc(cx, cy, R * 0.72, -(a - tw), -(a + tw), true);
    g.lineTo(...P(R * 0.66, a + tw)); g.lineTo(...P(R * 0.66, a + half)); g.lineTo(...P(R * 0.29, a + half * 1.1)); g.closePath();
    g.fillStyle = '#f4f2ed'; g.fill(); g.fillStyle = mix(col, al); g.fill(); g.strokeStyle = ink; g.lineWidth = 1; g.stroke();
    // 線圈：相色；通電實心、未通電空心
    const on = Math.abs(F) > 0.05, isFloat = L.float && t.x === floatPh;
    for (const side of [1, -1]) {
      const [x, y] = P(R * 0.50, a + side * TAU / slots * 0.30), i = cur[t.x] * t.s * side, mag = (st.only != null && t.x !== st.only) ? 0 : Math.min(1, Math.abs(i));
      g.beginPath(); g.arc(x, y, R * 0.042, 0, TAU); g.fillStyle = on ? mix(PH_COL[t.x], 0.35 + 0.6 * mag) : '#ffffff'; g.fill();
      g.strokeStyle = PH_COL[t.x]; g.lineWidth = isFloat ? 2.2 : 1.4; if (isFloat) g.setLineDash([3, 2]); g.stroke(); g.setLineDash([]);
      if (L.cur && mag > 0.05) { g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.3; const r = R * 0.021;
        if (i > 0) { g.beginPath(); g.arc(x, y, r * 0.45, 0, TAU); g.fill(); }
        else { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); } }
    }
    if (L.label) { const [lx, ly] = P(R * 0.38, a); g.fillStyle = muted; g.font = MONO; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((t.s > 0 ? '' : '−') + PH[t.x], lx, ly);
      if (Math.abs(F) > 0.45) { const [nx, ny] = P(R * 0.62, a); g.fillStyle = col; g.font = 'bold 10px "IBM Plex Mono", monospace'; g.fillText(F > 0 ? 'N' : 'S', nx, ny); } }
  });
  // 轉子磁鐵（內側面極性：外向磁通 = S 面）
  const mw = TAU / (2 * p);
  for (let k = 0; k < 2 * p; k++) {
    const a0 = st.thM + k * mw - mw * 0.46, a1 = st.thM + k * mw + mw * 0.46, out = k % 2 === 0, col = out ? S_COL : N_COL;
    g.beginPath(); g.arc(cx, cy, R * 0.79, -a0, -a1, true); g.arc(cx, cy, R * 0.89, -a1, -a0, false); g.closePath();
    g.fillStyle = mix(col, 0.7); g.fill(); g.strokeStyle = ink; g.lineWidth = 1; g.stroke();
    if (L.label) { const [tx, ty] = P(R * 0.84, st.thM + k * mw); g.fillStyle = '#fff'; g.font = 'bold 9px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(out ? 'S' : 'N', tx, ty); }
  }
  g.beginPath(); g.arc(cx, cy, R * 0.89, 0, TAU); g.arc(cx, cy, R * 0.96, 0, TAU, true); g.fillStyle = mix('#5b6573', 0.35); g.fill('evenodd');
  g.beginPath(); g.arc(cx, cy, R * 0.96, 0, TAU); g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke();
  // 氣隙徑向磁通密度（選用）
  if (L.flux) {
    const n = 72, rg = R * 0.755;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, Br = Math.tanh(2.2 * Math.cos(p * (a - st.thM)));
      let Ba = 0; T.forEach((t, j) => { if (Math.abs(angd(a, t.phi)) < tw) Ba = 0.55 * Fk[j]; });
      const B = Br * 0.85 + Ba, Ln = Math.min(1.4, Math.abs(B)) * R * 0.04; if (Ln < 1) continue;
      const r0 = rg - Math.sign(B) * Ln / 2, r1 = rg + Math.sign(B) * Ln / 2, [x0, y0] = P(r0, a), [x1, y1] = P(r1, a);
      g.strokeStyle = mix('#d9480f', 0.35 + 0.4 * Math.min(1, Math.abs(B))); g.lineWidth = Math.max(1.2, R * 0.01);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
  // 轉子受力：每個通電齒對磁鐵環的切向拉力。W = −F·cos p(φ−θ) → τ_k = F·p·sin p(φ−θ)（以總和與電功率同號校正方向）
  if (L.force) {
    const e = emf(thE), Pe = e.reduce((s_, v, x) => s_ + v * cur[x], 0);
    let tq = T.map((t, k) => Fk[k] * Math.sin(p * (t.phi - st.thM)));
    const tot = tq.reduce((s_, v) => s_ + v, 0), sgn = (Pe >= 0 ? 1 : -1) * (tot >= 0 ? 1 : -1);
    tq = tq.map(v => v * sgn);
    const rr = R * 0.755, mx = Math.max(0.3, ...tq.map(Math.abs));
    T.forEach((t, k) => { const f = tq[k] / mx; if (Math.abs(f) < 0.12) return;
      const span = 0.16 * f, a0 = t.phi - span / 2, a1 = t.phi + span / 2;
      g.strokeStyle = '#2f9e44'; g.fillStyle = '#2f9e44'; g.lineWidth = Math.max(2, R * 0.016);
      g.beginPath(); g.arc(cx, cy, rr, -a0, -a1, span > 0); g.stroke();
      const [hx, hy] = P(rr, a1), d = Math.sign(span), tx = -Math.sin(a1) * d, ty = -Math.cos(a1) * d, hs = R * 0.03, nx = Math.cos(a1), ny = -Math.sin(a1);
      g.beginPath(); g.moveTo(hx + tx * hs, hy + ty * hs); g.lineTo(hx + nx * hs * 0.6, hy + ny * hs * 0.6); g.lineTo(hx - nx * hs * 0.6, hy - ny * hs * 0.6); g.closePath(); g.fill(); });
    // 外圈大箭頭：合力矩方向（轉向）
    const dir = (tot * sgn) >= 0 ? 1 : -1, a0 = Math.PI * 0.62, a1 = a0 + dir * 0.55, rb = R * 0.995;
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, rb, -a0, -a1, dir > 0); g.stroke();
    const [hx, hy] = P(rb, a1), tx = -Math.sin(a1) * dir, ty = -Math.cos(a1) * dir, nx = Math.cos(a1), ny = -Math.sin(a1), hs = 8;
    g.beginPath(); g.moveTo(hx + tx * hs, hy + ty * hs); g.lineTo(hx + nx * 4.5, hy + ny * 4.5); g.lineTo(hx - nx * 4.5, hy - ny * 4.5); g.closePath(); g.fill();
  }
}

// ---------- 空間向量圖（電氣角座標） ----------
export function drawPhasor(cv, st) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const thE = (st.p || 7) * st.thM, v = dq(thE, st.mode, st.beta), cx = w / 2, cy = h / 2 + 4, R = Math.min(w, h) / 2 - 16;
  const P = (r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
  // 相軸
  PHI.forEach((f, x) => { const [x1, y1] = P(R, f); g.strokeStyle = mix(PH_COL[x], 0.6); g.setLineDash([2, 3]); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    g.fillStyle = PH_COL[x]; g.font = MONO; g.textAlign = 'center'; const [tx, ty] = P(R + 9, f); g.fillText(PH[x], tx, ty + 3); });
  // d、q 軸
  for (const [a, lab] of [[v.d, 'd'], [v.q, 'q']]) { const [x1, y1] = P(R, a), [x0, y0] = P(-R, a);
    g.strokeStyle = muted; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    const [tx, ty] = P(R - 8, a + 0.18); g.fillStyle = muted; g.font = 'italic 11px serif'; g.fillText(lab, tx, ty + 3); }
  const arrow = (a, r, col, wd) => { const [x1, y1] = P(r, a); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x1, y1); g.stroke();
    const hx = Math.cos(a), hy = -Math.sin(a), s = 7; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - s * hx - s * 0.5 * hy, y1 - s * hy + s * 0.5 * hx); g.lineTo(x1 - s * hx + s * 0.5 * hy, y1 - s * hy - s * 0.5 * hx); g.closePath(); g.fill(); };
  arrow(v.d, R * 0.55, ink, 2);
  const mag = Math.hypot(v.ia[0], v.ia[1]), ang = Math.atan2(v.ia[1], v.ia[0]);
  // 投影
  const [ex, ey] = P(R * 0.85 * mag, ang), [dx, dy] = P(R * 0.85 * v.id, v.d), [qx, qy] = P(R * 0.85 * v.iq, v.q);
  g.strokeStyle = mix('#d9480f', 0.6); g.setLineDash([2, 2]); g.lineWidth = 1; g.beginPath(); g.moveTo(ex, ey); g.lineTo(dx, dy); g.moveTo(ex, ey); g.lineTo(qx, qy); g.stroke(); g.setLineDash([]);
  if (mag > 0.02) arrow(ang, R * 0.85 * mag, '#d9480f', 2.4);
  g.fillStyle = ink; g.font = 'italic 11px serif'; g.textAlign = 'left';
  const [lx, ly] = P(R * 0.6, v.d - 0.25); g.fillText('λ', lx, ly);
  const [ix, iy] = P(R * 0.85 * mag + 8, ang); g.fillStyle = '#d9480f'; g.fillText('i', ix, iy);
}

// ---------- 波形 ----------
// 上：反電動勢（虛線）與相電流（實線）；下：瞬時扭力（本模式實線、另一模式淡線）
export function drawWaves(cv, st) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 30, Rm = 8, top = 6, mid = h * 0.58, bot = h - 16, thE = wrap((st.p || 7) * st.thM);
  const X = t => L + t / TAU * (w - L - Rm);
  const Y1 = v => top + (1 - (v + 1.15) / 2.3) * (mid - top - 8);
  const Y2 = v => mid + 6 + (1 - v / 1.6) * (bot - mid - 6);
  g.strokeStyle = line; g.lineWidth = 1;
  [Y1(0), Y2(0), Y2(1)].forEach(y => { g.beginPath(); g.moveTo(L, y); g.lineTo(w - Rm, y); g.stroke(); });
  for (let k = 0; k <= 6; k++) { const x = X(k * TAU / 6); g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke(); }
  g.fillStyle = muted; g.font = MONO; g.textAlign = 'right';
  g.fillText('e, i', L - 3, Y1(1) + 3); g.fillText('τ', L - 3, Y2(1) + 3); g.fillText('1', L - 14, Y2(1) + 3); g.fillText('0', L - 3, Y2(0) + 3);
  g.textAlign = 'center'; ['0', '60', '120', '180', '240', '300', '360°'].forEach((s, k) => g.fillText(s, X(k * TAU / 6), h - 3));
  const N = 240;
  for (let x = 0; x < 3; x++) {
    g.strokeStyle = mix(PH_COL[x], 0.55); g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath();
    for (let k = 0; k <= N; k++) { const t = k / N * TAU, y = Y1(emf(t)[x]); k ? g.lineTo(X(t), y) : g.moveTo(X(t), y); } g.stroke(); g.setLineDash([]);
    g.strokeStyle = PH_COL[x]; g.lineWidth = 2; g.beginPath();
    for (let k = 0; k <= N; k++) { const t = k / N * TAU, y = Y1(currents(t, st.mode, 1, st.beta)[x]); k ? g.lineTo(X(t), y) : g.moveTo(X(t), y); } g.stroke();
  }
  const other = st.mode === 'foc' ? 'six' : 'foc';
  for (const [m, col, wd] of [[other, mix('#5b6573', 0.45), 1.2], [st.mode, '#d9480f', 2]]) {
    g.strokeStyle = col; g.lineWidth = wd; g.beginPath();
    for (let k = 0; k <= N; k++) { const t = k / N * TAU, y = Y2(torque(t, m, st.beta)); k ? g.lineTo(X(t), y) : g.moveTo(X(t), y); } g.stroke();
  }
  g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(thE), top); g.lineTo(X(thE), bot); g.stroke();
}

// ---------- 效率地圖 ----------
// m = { kv, V, R, I0, Imax, load: {n, q}（懸停工作點，選填）, pts: [{n, q, label}] }
export function effAt(m, n, q) {
  const Kt = 60 / (TAU * m.kv), I = q / Kt + m.I0, V = I * m.R + n / m.kv;
  if (V > m.V || I > m.Imax) return null;
  const Pout = q * n * TAU / 60, Pin = V * I; return { eta: Pin > 0 ? Pout / Pin : 0, I, V, Pin, Pout, Pcu: I * I * m.R };
}
export function drawEffMap(cv, m) {
  const c = prep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const Kt = 60 / (TAU * m.kv), nMax = m.kv * m.V, qMax = Kt * (m.Imax - m.I0);
  const L = 44, B = 28, Tp = 8, Rp = 10, pw = w - L - Rp, ph = h - B - Tp;
  const X = n => L + n / nMax * pw, Y = q => Tp + (1 - q / qMax) * ph;
  const nx = 110, ny = 70, cw = pw / nx, chh = ph / ny;
  const bands = [[0.5, '#f4f2ed'], [0.6, '#f6e2d3'], [0.7, '#f3c9a8'], [0.75, '#efae7c'], [0.8, '#e98f4f'], [0.85, '#e0702b'], [0.9, '#c4520f']];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const n = (i + 0.5) / nx * nMax, q = (1 - (j + 0.5) / ny) * qMax, e = effAt(m, n, q);
    if (!e) { g.fillStyle = mix('#5b6573', 0.08); }
    else { let col = 'rgba(0,0,0,0)'; for (const [th, cc] of bands) if (e.eta >= th) col = cc; g.fillStyle = col; }
    g.fillRect(L + i * cw, Tp + j * chh, cw + 0.6, chh + 0.6);
  }
  // 電壓極限
  g.strokeStyle = ink; g.lineWidth = 1.4; g.beginPath();
  for (let k = 0; k <= 60; k++) { const q = k / 60 * qMax, I = q / Kt + m.I0, n = Math.max(0, (m.V - I * m.R) * m.kv); k ? g.lineTo(X(n), Y(q)) : g.moveTo(X(n), Y(q)); } g.stroke();
  // 槳負載曲線 τ = q_h (n/n_h)²
  if (m.load) { g.strokeStyle = ink; g.setLineDash([5, 4]); g.lineWidth = 1.2; g.beginPath(); let first = true;
    for (let k = 0; k <= 80; k++) { const n = k / 80 * nMax, q = m.load.q * (n / m.load.n) ** 2; if (q > qMax) break; first ? g.moveTo(X(n), Y(q)) : g.lineTo(X(n), Y(q)); first = false; } g.stroke(); g.setLineDash([]); }
  for (const pt of m.pts || []) { if (pt.q > qMax || pt.n > nMax) continue; g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.6; g.beginPath(); g.arc(X(pt.n), Y(pt.q), 4.5, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = ink; g.font = MONO; g.textAlign = 'left'; g.fillText(pt.label, X(pt.n) + 7, Y(pt.q) - 6); }
  // 軸
  g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(L, Tp, pw, ph);
  g.fillStyle = muted; g.font = MONO; g.textAlign = 'center';
  for (let k = 0; k <= 4; k++) { const n = nMax * k / 4; g.fillText(Math.round(n / 1000) + 'k', X(n), h - B + 13); }
  g.fillText('轉速 n（rpm）', L + pw / 2, h - 3);
  g.textAlign = 'right'; for (let k = 0; k <= 4; k++) { const q = qMax * k / 4; g.fillText(Math.round(q * 1000), L - 4, Y(q) + 3); }
  g.save(); g.translate(10, Tp + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('扭力 τ（mN·m）', 0, 0); g.restore();
}
export const EFF_BANDS = ['<50%', '50', '60', '70', '75', '80', '85', '≥90%'];
