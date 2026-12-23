// 原理圖鑑｜無人機頁：5 電池
'use strict';
// ---- 04 電池、05 飛控 ----
const batSpec = { C: (((window.PARTS && PARTS.battery) || {}).Icont || 99) / (PARTS.battery.mah / 1000) };   // 連續放電 C 數 = 電芯連續電流 ÷ 容量
const BAT_WH_PER_KG = 143.6;               // LiPo 6S 3300 mAh = 73.3 Wh / 510 g（估計值）
const batMass = () => vNom() * spec.mah / 1000 / BAT_WH_PER_KG * 1000; // g
let batMassPrev = null;
function syncBatMass() { const m = batMass(); if (batMassPrev !== null) spec.mass = Math.round(spec.mass + m - batMassPrev); batMassPrev = m; }
function lipoV(f) { // LiPo（示意曲線）：f = 已用比例 0–1 → 單芯電壓
  if (f < 0.05) return 4.2 - f * 2.4;
  if (f < 0.85) return 4.08 - (f - 0.05) * 0.475;
  return 3.7 - (f - 0.85) ** 1.4 * 9.9;
}
function renderBattery() {
  info.innerHTML = headerX('battery', '電池', `${spec.cells}S · ${fmt(spec.mah)} mAh`, [['spec', '規格'], ['energy', '容量'], ['discharge', '放電']]) + `
  <div class="pages">
    <section class="page" data-page="spec">
      ${fxBlock('V = <span class="term" data-term="#s-bc">S</span> · 3.7', 'c-bv')}
      <table class="gloss">
        <tr><th>S</th><td>串聯節數。<span class="gv" id="g-bs"></span></td></tr>
        <tr><th>3.7</th><td>單芯標稱電壓（nominal voltage，V）：LiPo 電池標籤寫的 22.2 V 就是 6 × 3.7。充飽 4.2，截止 3.0。</td></tr>
      </table>
      ${ctl('s-bc', '節數', 3, 6, 1)}
      <canvas id="cv-cells" class="bar-cv" style="height:90px" aria-label="電芯"></canvas>
      ${resBox([['r-bfull', '充飽'], ['r-bnom', '標稱'], ['r-bmin', '最低']])}
    </section>
    <section class="page" data-page="energy">
      ${fxBlock('E = V · <span class="term" data-term="#s-bmah">Q</span>', 'c-be')}
      <table class="gloss">
        <tr><th>E</th><td>能量（Wh）。<span class="gv" id="g-be"></span></td></tr>
        <tr><th>Q</th><td>容量（Ah）。<span class="gv" id="g-bq"></span></td></tr>
      </table>
      ${ctl('s-bmah', '容量', 1000, 10000, 100)}
      ${resBox([['r-bwh', '能量'], ['r-bmass', '電池重量（估）'], ['r-btot', '全機重量'], ['r-btime', '懸停時間']])}
      <canvas id="cv-btime" class="bar-cv" style="height:130px" aria-label="容量與懸停時間"></canvas>
      <details class="small"><summary>假設</summary><p>本機是一般 FPV 用的 LiPo 6S 3300 mAh 30C：22.2 V、連續 99 A、約 510 g，也就是 73.3 Wh（約 144 Wh/kg）。以上都是同級電池的估計值。單芯電壓不要低於 3.0 V，實際飛到 3.5 V 左右就該降落。改容量或節數時全機重量跟著變。只用 80% 容量。懸停耗電 = 四顆馬達電功率 + 航電（飛控、GPS、數傳、接收機、相機）約 3.5 W，與全站相同；未另計電變開關損耗（估計值）。</p></details>
    </section>
    <section class="page" data-page="discharge">
      ${fxBlock('I<sub>max</sub> = <span class="term" data-term="#s-bC">C</span> · Q', 'c-bi')}
      ${fxBlock('V<sub>t</sub> = V − I · R<sub>電池</sub>', 'c-bvt')}
      <table class="gloss">
        <tr><th>C</th><td>連續放電倍率（C-rate）：1C 表示一小時放完。預設 30C，等於 99 A（估計值）。<span class="gv" id="g-bC"></span></td></tr>
        <tr><th>R<sub>電池</sub></th><td>電池組直流內阻（Ω）：每芯 6 mΩ × 節數，含導線與接頭（估計值，與第 5 節電池原理相同）。</td></tr>
        <tr><th>I<sub>max</sub></th><td>電池能持續給的最大電流（A）。<span class="gv" id="g-bi"></span></td></tr>
      </table>
      ${ctl('s-bC', 'C 數', 5, 60, 1)}
      <canvas id="cv-bcur" class="bar-cv" style="height:96px" aria-label="電池電流與連續上限"></canvas>
      ${resBox([['r-bih', '懸停電池電流'], ['r-bim', '滿油門電池電流'], ['r-bimax', '電池連續上限'], ['r-bmar', '餘裕'], ['r-bvt', '滿油門端電壓']])}
      <canvas id="cv-bdis" class="anim" style="height:150px" aria-label="放電曲線"></canvas>
    </section>
  </div>`;
  bindSliders([['s-bc', 'cells'], ['s-bmah', 'mah']], spec, () => { syncBatMass(); updateBattery(); });
  bindSliders([['s-bC', 'C']], batSpec, updateBattery);
  bindTerms(); bindTabs('battery'); updateBattery();
}
function headerX(part, title, specTxt, tabs) {
  return `<div class="ph">
    <button type="button" class="panel-close" id="back" aria-label="關閉說明欄">×</button>
    <div class="eyebrow">${PART_NUM[part]} ${PART_NAME[part]}</div>
    <h2>${title}</h2>
    <div class="spec-line">規格 <span class="code" id="v-code">${specTxt}</span></div>
    ${PART_TOPIC[part] ? `<button type="button" class="topic-link" data-topic="${part}" data-id="main">深入原理 <b>${PART_TOPIC[part][1]}</b> →</button>` : ''}
    ${part === 'fc' && PART_TOPIC.fcctl ? `<button type="button" class="topic-link" data-topic="fcctl" data-id="main">深入原理 <b>${PART_TOPIC.fcctl[1]}</b> →</button>` : ''}
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join('')}</div>
  </div>`;
}
function hoverPowerE() { return hoverOps().Pe; }   // 懸停電功率（W），全站共用
function updateBattery() {
  if (!$i('v-code')) return;
  const S = spec.cells, V = vNom(), Q = spec.mah / 1000, E = V * Q, pf = propPerf(), HO = hoverOps();
  $i('v-code').textContent = `${S}S · ${fmt(spec.mah)} mAh · ${fmt(batSpec.C, 2)}C`;
  const set = (id, t) => { const o = $i('o-' + id); if (o) o.textContent = t; };
  set('s-bc', `${S}S`); set('s-bmah', fmt(spec.mah) + ' mAh'); set('s-bC', fmt(batSpec.C, 2) + 'C');
  const c1 = $i('c-bv'); if (c1) c1.innerHTML = `= ${S} · 3.7 = <b>${V.toFixed(1)} V</b>`;
  setT('g-bs', `${S}S`); setT('r-bfull', (S * 4.2).toFixed(1) + ' V'); setT('r-bnom', V.toFixed(1) + ' V'); setT('r-bmin', (S * 3.0).toFixed(1) + ' V');
  const c2 = $i('c-be'); if (c2) c2.innerHTML = `= ${V.toFixed(1)} · ${Q.toFixed(1)} = <b>${E.toFixed(1)} Wh</b>`;
  setT('g-be', E.toFixed(1) + ' Wh'); setT('g-bq', Q.toFixed(1) + ' Ah');
  const PH = hoverPowerE(), tMin = hoverOps().tMin;   // 與全站相同：總電流（含航電）、80% 容量
  setT('r-bwh', E.toFixed(1) + ' Wh'); setT('r-bmass', fmt(batMass()) + ' g'); setT('r-btot', fmt(spec.mass) + ' g'); setT('r-btime', fmt(tMin, 1) + ' 分鐘');
  const Imax = batSpec.C * Q, IH = HO.Ibat, IM = pf.Ibat;
  const c3 = $i('c-bi'); if (c3) c3.innerHTML = `= ${fmt(batSpec.C, 2)} · ${Q.toFixed(1)} = <b>${fmt(Imax)} A</b>`;
  const c4 = $i('c-bvt'); if (c4) c4.innerHTML = `滿油門：${V.toFixed(1)} − ${fmt(IM)} × ${fmt(rPack(), 3)} = <b>${pf.Vt.toFixed(1)} V</b>`;
  setT('r-bvt', pf.Vt.toFixed(1) + ' V', pf.Vt < S * 3.0);
  setT('g-bC', fmt(batSpec.C, 2) + 'C'); setT('g-bi', fmt(Imax) + ' A');
  setT('r-bih', IH > 0 && isFinite(IH) ? fmt(IH, 1) + ' A' : '無法懸停', !(IH > 0 && isFinite(IH))); setT('r-bim', fmt(IM, 1) + ' A', IM > Imax); setT('r-bimax', fmt(Imax) + ' A');
  setT('r-bmar', IM > Imax ? `超出 ${fmt(IM / Imax, 1)} 倍（僅能短暫）` : Math.round((1 - IM / Imax) * 100) + '%', IM > Imax * 0.8);
  const cc = $i('cv-cells'); if (cc) drawCells(cc, S);
  const ct = $i('cv-btime'); if (ct) drawCapCurve(ct);
  const cd = $i('cv-bdis'); if (cd) drawDischarge(cd, S, tMin);
  const cbc = $i('cv-bcur'); if (cbc) drawCurrentBars(cbc, IH, IM, Imax, 30 * Q);
}
function cvPrep(cv) { const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  return { g, w, h, ink: css.getPropertyValue('--ink').trim(), muted: css.getPropertyValue('--muted').trim(), line: css.getPropertyValue('--line').trim() }; }
function drawCells(cv, S) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink } = c;
  const bw = Math.min(46, (w - 20) / 6 - 8), x0 = (w - S * (bw + 8)) / 2;
  for (let i = 0; i < S; i++) { const x = x0 + i * (bw + 8);
    g.fillStyle = '#46b450'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.fillRect(x, 14, bw, h - 40); g.strokeRect(x, 14, bw, h - 40);
    g.fillStyle = '#1c2a3a'; g.fillRect(x + bw / 2 - 5, 9, 10, 5);
    g.fillStyle = '#fff'; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('3.7', x + bw / 2, 14 + (h - 40) / 2 + 3);
    if (i < S - 1) { g.strokeStyle = ink; g.beginPath(); g.moveTo(x + bw, 18); g.lineTo(x + bw + 8, 18); g.stroke(); } }
  g.fillStyle = ink; g.font = '11px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText(`${S} × 3.7 V = ${(S * 3.7).toFixed(1)} V`, w / 2, h - 6);
}
function drawCapCurve(cv) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 44, B = 18, PH0 = hoverPowerE(), base = spec.mass - batMass();
  const pts = []; for (let mah = 1000; mah <= 10000; mah += 250) {
    const bm = vNom() * mah / 1000 / BAT_WH_PER_KG * 1000, mass = base + bm;
    const ratio = Math.pow(mass / spec.mass, 1.5); pts.push([mah, vNom() * mah / 1000 * 0.8 / (PH0 * ratio) * 60]); }
  const tMax = Math.max(...pts.map(p => p[1])) * 1.1, X = m => L + (m - 1000) / 9000 * (w - L - 8), Y = t => h - B - t / tMax * (h - B - 8);
  g.strokeStyle = line; for (let i = 0; i <= 3; i++) { g.beginPath(); g.moveTo(L, Y(tMax * i / 3)); g.lineTo(w - 8, Y(tMax * i / 3)); g.stroke(); }
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(fmt(tMax) + ' min', L - 4, Y(tMax) + 3);
  g.textAlign = 'center'; g.fillText('1000', X(1000) + 10, h - 4); g.fillText('10000 mAh', X(10000) - 24, h - 4);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); pts.forEach(([m, t], i) => i ? g.lineTo(X(m), Y(t)) : g.moveTo(X(m), Y(t))); g.stroke();
  const cur = pts.reduce((a, b) => Math.abs(b[0] - spec.mah) < Math.abs(a[0] - spec.mah) ? b : a);
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#1c2a3a'; g.beginPath(); g.arc(X(cur[0]), Y(cur[1]), 5, 0, 7); g.fill(); g.stroke();
}
function drawDischarge(cv, S, tMin) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 44, B = 18, X = f => L + f * (w - L - 8), Y = v => h - B - (v - 3.2) / (4.3 - 3.2) * (h - B - 8);
  g.strokeStyle = line; [3.5, 3.7, 4.2].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - 8, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; [3.5, 3.7, 4.2].forEach(v => g.fillText((v * S).toFixed(1) + 'V', L - 4, Y(v) + 3));
  g.textAlign = 'center'; g.fillText('0', X(0), h - 4); g.fillText(fmt(tMin * 1.25, 1) + ' min', X(1) - 22, h - 4);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 50; i++) { const f = i / 50; i ? g.lineTo(X(f), Y(lipoV(f))) : g.moveTo(X(f), Y(lipoV(f))); } g.stroke();
  g.strokeStyle = '#e5484d'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(0.8), 4); g.lineTo(X(0.8), h - B); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#e5484d'; g.textAlign = 'left'; g.fillText('80% 該降落', X(0.8) + 4, 14);
}


// 12/11：說明欄滑桿要看得到圖的變化（使用者偏好）——以下兩張小圖給「消耗功率」頁的電池節數／容量、「放電」頁的 C 數
// 指定節數 S、容量 mah 的懸停時間（分鐘）：與 hoverOps() 同一算法（四顆馬達電功率 + 航電 3.5 W、電池內阻壓降、80% 容量），全機重量依電池重量加減
function hoverTimeFor(S, mah) {
  const Bt = BAT(), mass = spec.mass - batMass() + S * Bt.vnom * mah / 1000 / BAT_WH_PER_KG * 1000;
  const rho = rhoAt(spec.alt), D = spec.D * IN, ct = CT(spec.D, spec.P, spec.B), cp = CP(spec.D, spec.P, spec.B);
  const nH = Math.sqrt(mass / 4 / 1000 * 9.80665 / (ct * rho * D ** 4)), e = motorElec(nH, cp * rho * nH ** 2 * D ** 5 / (2 * Math.PI));
  const Voc = S * Bt.vnom, Rp = S * Bt.Rcell; let Vt = Voc, Ib = 0;
  for (let i = 0; i < 20; i++) { Ib = 4 * e.Pe / Vt; Vt = Voc - Ib * Rp; }
  const It = Ib + 3.5 / Vt; return Vt > 0 && It > 0 && isFinite(It) ? 0.8 * mah / 1000 / It * 60 : 0;
}
// 3S–6S 四條「容量 → 懸停時間」曲線，縱軸固定，換節數時粗線換到另一條、換容量時橘點沿線移動
function drawTimeChart(cv) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 44, B = 18, R = 26, curves = {};
  for (let S = 3; S <= 6; S++) { const pts = []; for (let m = 1000; m <= 10000; m += 250) pts.push([m, hoverTimeFor(S, m)]); curves[S] = pts; }
  const top = Math.max(...Object.values(curves).flat().map(p => p[1])), tMax = Math.max(10, Math.ceil(top / 10) * 10);
  const X = m => L + (m - 1000) / 9000 * (w - L - R), Y = t => h - B - Math.min(t, tMax) / tMax * (h - B - 10);
  g.strokeStyle = line; g.lineWidth = 1; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(L, Y(tMax * i / 2)); g.lineTo(w - R, Y(tMax * i / 2)); g.stroke(); }
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(fmt(tMax) + ' min', L - 4, Y(tMax) + 3); g.fillText('0', L - 4, Y(0) + 3);
  g.textAlign = 'left'; g.fillText('1000', X(1000), h - 4); g.textAlign = 'right'; g.fillText('10000 mAh', w - R, h - 4);
  for (let S = 3; S <= 6; S++) { const cur = S === spec.cells, pts = curves[S];
    g.strokeStyle = cur ? ink : '#c3cad3'; g.lineWidth = cur ? 2.6 : 1.3; g.beginPath(); pts.forEach(([m, t], i) => i ? g.lineTo(X(m), Y(t)) : g.moveTo(X(m), Y(t))); g.stroke();
    }
  // 曲線末端標節數：彼此至少隔 11 px，避免重疊
  let prevY = -99; for (let S = 6; S >= 3; S--) { const cur = S === spec.cells, e = curves[S][curves[S].length - 1], y = Math.max(Y(e[1]) + 3, prevY + 11); prevY = y;
    g.fillStyle = cur ? ink : muted; g.font = (cur ? 'bold ' : '') + '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(S + 'S', X(e[0]) + 4, y); }
  const t = hoverTimeFor(spec.cells, spec.mah), x = X(spec.mah), y = Y(t);
  g.strokeStyle = 'rgba(255,122,26,.5)'; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, h - B); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = ink; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(`${spec.cells}S ${fmt(spec.mah)} mAh → 懸停 ${fmt(t, 1)} 分`, L + 6, 12);
}
// 懸停、滿油門電池電流長條；紅色虛線 = 連續上限（C 數 × 容量），拉 C 數時紅線左右移動，超出部分標紅
function drawCurrentBars(cv, IH, IM, Imax, Ifull) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 58, R = 14, xMax = Math.max(Ifull, IM, IH) * 1.05, X = I => L + Math.max(0, I) / xMax * (w - L - R), rh = 20;
  g.fillStyle = 'rgba(229,72,77,.08)'; g.fillRect(X(Imax), 4, w - R - X(Imax), h - 22);
  [['懸停', isFinite(IH) ? IH : 0, '#3b8fd6', 12], ['滿油門', IM, IM > Imax ? '#e5484d' : '#46b450', 42]].forEach(([lab, I, col, y]) => {
    g.fillStyle = col; g.fillRect(L, y, X(I) - L, rh); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.strokeRect(L, y, X(I) - L, rh);
    g.fillStyle = ink; g.font = '11px "Noto Sans TC", sans-serif'; g.textAlign = 'right'; g.fillText(lab, L - 6, y + 14);
    g.font = 'bold 10px IBM Plex Mono, monospace'; const tx = fmt(I, 1) + ' A', inside = X(I) - L > 60; g.fillStyle = inside ? '#fff' : ink; g.textAlign = inside ? 'right' : 'left'; g.fillText(tx, inside ? X(I) - 5 : X(I) + 5, y + 14); });
  g.strokeStyle = '#e5484d'; g.lineWidth = 2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(X(Imax), 2); g.lineTo(X(Imax), h - 18); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#e5484d'; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = X(Imax) > w * 0.7 ? 'right' : 'left'; g.fillText(`連續上限 ${fmt(Imax)} A`, X(Imax) + (X(Imax) > w * 0.7 ? -4 : 4), h - 4);
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, h - 18); g.lineTo(w - R, h - 18); g.stroke();
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText('0', L, h - 4);
}
