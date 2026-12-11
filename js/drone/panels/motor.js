// 原理圖鑑｜無人機頁：3 馬達
'use strict';
// ---- 02 馬達 ----
function renderMotor(id) {
  const m = MOTORS[id];
  info.innerHTML = header('motor', id, `<span class="dir ${m.dir}">${m.dir === 'ccw' ? '↺' : '↻'} ${DIR_TXT[m.dir]}</span>`, 'ECOII 2807 · 1300 KV',
    [['spec', '規格'], ['rpm', '轉速'], ['torque', '扭力'], ['build', '構造']]) + `
  <div class="pages">
    <section class="page" data-page="spec">
      ${ctl('s-md', '定子直徑 d', 18, 40, 1)}${ctl('s-mh', '定子高度 h', 4, 15, 0.5)}
      <canvas id="cv-mspec" class="anim" style="height:170px" aria-label="定子尺寸"></canvas>
      <p class="small" id="note-m"></p>
      ${resBox([['r-mvol', '定子體積'], ['r-mscale', '扭力／功率'], ['r-mpmax', '滿油門輸出功率'], ['r-mrpm', '帶槳最高轉速']])}
      <button type="button" class="tool-btn" id="m-reset">回到 2807</button>
    </section>
    <section class="page" data-page="rpm">
      ${fxBlock('n<sub>0</sub> = <span class="term" data-term="#s-kv">K<sub>V</sub></span> · <span class="term" data-term="#s-mcells">V</span>', 'c-rpm')}
      <table class="gloss">
        <tr><th>n<sub>0</sub></th><td>空載轉速（no-load speed，rpm）：不帶負載時的轉速；裝上螺旋槳後，阻力矩使轉速降低。<span class="gv" id="g-n0"></span></td></tr>
        <tr><th>K<sub>V</sub></th><td>速度常數（velocity constant，rpm/V）：每伏特對應的空載轉速。<span class="gv" id="g-kv"></span></td></tr>
        <tr><th>V</th><td>電池標稱電壓（nominal battery voltage，V）：S 數 × 3.7 V；充飽 4.2 V/芯時更高。<span class="gv" id="g-v"></span></td></tr>
      </table>
      ${ctl('s-kv', 'K<sub>V</sub>', 300, 3000, 50)}${ctl('s-mcells', '電池', 3, 6, 1)}
      <canvas id="cv-mrpm" class="bar-cv" style="height:118px" aria-label="空載、帶槳最高與懸停轉速"></canvas>
      ${resBox([['r-n0', '空載轉速'], ['r-nmax', '帶槳最高轉速'], ['r-lim', '限制來源'], ['r-nh', '懸停轉速']])}
    </section>
    <section class="page" data-page="torque">
      ${fxBlock('<span>τ</span> = <span class="term" data-term="#s-kv">K<sub>t</sub></span> · <span class="term" data-term="#s-I">I</span>', 'c-tq')}
      ${fxBlock('K<sub>t</sub> = 60 / (2π · K<sub>V</sub>)', 'c-kt')}
      <table class="gloss">
        <tr><th>τ</th><td>輸出扭力（torque，N·m）。<span class="gv" id="g-tq"></span></td></tr>
        <tr><th>K<sub>t</sub></th><td>扭力常數（torque constant，N·m/A）：每安培電流產生的扭力；K<sub>V</sub> 越低，K<sub>t</sub> 越大。<span class="gv" id="g-kt"></span></td></tr>
        <tr><th>I</th><td>相電流（phase current，A）。<span class="gv" id="g-I"></span></td></tr>
      </table>
      ${ctl('s-I', '電流 I', 0, 60, 0.5)}
      <canvas id="cv-mtq" class="anim" style="height:150px" aria-label="扭力對電流"></canvas>
      <div class="legend-row"><span style="--c:#17202b">扭力（隨電流成正比）</span><span style="--c:#3b8fd6">懸停所需</span><span style="--c:#e5484d">滿油門</span></div>
      ${resBox([['r-qh', '懸停所需扭力'], ['r-ih', '懸停電流'], ['r-qm', '滿油門扭力'], ['r-im', '滿油門電流']])}
    </section>
    <section class="page" data-page="build">
      ${fxBlock('f<sub>e</sub> = <span class="term" data-term="#s-vis">n</span> / 60 · p', 'c-fe')}
      <table class="gloss">
        <tr><th>f<sub>e</sub></th><td>電氣頻率（electrical frequency，Hz）：每相電流每秒的週期數；電變每個週期換相 6 次。<span class="gv" id="g-fe"></span></td></tr>
        <tr><th>p</th><td>極對數（pole pairs，無因次）：14 顆磁鐵為 7 對。</td></tr>
      </table>
      <canvas id="cv-motor" class="anim" aria-label="12N14P 外轉子馬達示意"></canvas>
      ${ctl('s-vis', '動畫轉速', 0, 100, 1)}
      <p class="small">12N14P：12 個定子齒、14 顆磁鐵；亮起的線圈為通電中。</p>
    </section>
  </div>`;
  bindSliders([['s-md', 'd'], ['s-mh', 'h'], ['s-kv', 'kv'], ['s-I', 'I'], ['s-vis', 'vis']], motorSpec, updateMotor);
  bindSliders([['s-mcells', 'cells']], spec, updateMotor);
  $i('m-reset').addEventListener('click', () => { Object.assign(motorSpec, { d: 28, h: 7 }); $i('s-md').value = 28; $i('s-mh').value = 7; updateMotor(); });
  bindTerms(); bindTabs('motor'); updateMotor();
}
function motorSVG() {
  const S = 150, c = S / 2, sc = 3.2 * 0.75, R = motorSpec.d / 2 * sc;
  let teeth = '';
  for (let k = 0; k < SLOTS; k++) teeth += `<rect x="${c - 3}" y="${c - R}" width="6" height="${R * 0.45}" fill="${['#e5484d', '#46b450', '#3b8fd6'][k % 3]}" stroke="#1c2a3a" stroke-width=".8" transform="rotate(${k * 30} ${c} ${c})"/>`;
  const hx = 18, hh = motorSpec.h * 3.2;
  return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="定子尺寸">
    <circle cx="${c}" cy="${c}" r="${R + 6}" fill="none" stroke="#1c2a3a" stroke-width="5" opacity=".25"/>
    <circle cx="${c}" cy="${c}" r="${R * 0.55}" fill="#c9ced6" stroke="#1c2a3a" stroke-width="1"/>${teeth}
    <circle cx="${c}" cy="${c}" r="3" fill="#1c2a3a"/>
    <text x="${c}" y="${S - 4}" text-anchor="middle" font-size="10" style="fill:var(--ink)" font-family="IBM Plex Mono, monospace">d ${motorSpec.d} · h ${motorSpec.h}</text>
  </svg>`;
}
function updateMotor() {
  if (!$i('v-code')) { applyMotorModel(); return; }
  const V = vNom(), L = motorLoads(), pf = L.pf, n0 = motorSpec.kv * V;
  $i('v-code').textContent = `${String(motorSpec.d).padStart(2, '0')}${String(Math.round(motorSpec.h)).padStart(2, '0')} · ${motorSpec.kv} KV`;
  ['s-md', 's-mh', 's-kv', 's-I', 's-vis'].forEach(id => { const o = $i('o-' + id), k = { 's-md': 'd', 's-mh': 'h', 's-kv': 'kv', 's-I': 'I', 's-vis': 'vis' }[id];
    if (o) o.textContent = { 's-md': motorSpec.d + ' mm', 's-mh': motorSpec.h + ' mm', 's-kv': motorSpec.kv + ' rpm/V', 's-I': motorSpec.I + ' A', 's-vis': motorSpec.vis + '%' }[id]; });
  const oc = $i('o-s-mcells'); if (oc) oc.textContent = `${spec.cells}S · ${V.toFixed(1)} V`;

  setT('r-mvol', statorVol().toFixed(1) + ' cm³'); setT('r-mscale', '×' + motorScale().toFixed(2));
  setT('r-mpmax', fmt(pf.Pmax) + ' W'); setT('r-mrpm', fmt(pf.rpmMax) + ' rpm');
  const nm = $i('note-m'); if (nm) nm.textContent = `定子越粗、越高，扭力越大；直徑的影響比高度大`;
  // 轉速
  const c1 = $i('c-rpm'); if (c1) c1.innerHTML = `= ${motorSpec.kv} · ${V.toFixed(1)} = <b>${fmt(n0)} rpm</b>`;
  setT('g-n0', fmt(n0) + ' rpm'); setT('g-kv', motorSpec.kv + ' rpm/V'); setT('g-v', V.toFixed(1) + ' V');
  const sag = pf.Vt < 0.5 * V;   // 電流大到電池電壓掉一半以上：KV 對這顆槳太高（推測的模型極限）
  setT('r-n0', fmt(n0) + ' rpm'); setT('r-nmax', fmt(pf.rpmMax) + ' rpm', sag);
  setT('r-lim', sag ? `電池電壓崩落到 ${pf.Vt.toFixed(1)} V：KV 對這顆槳太高，電流遠超電池能力` : '電壓與迴路壓降', sag); setT('r-nh', fmt(L.nH * 60) + ' rpm', L.nH * 60 > pf.rpmMax);
  // 扭力
  const KT = kt(), tq = KT * motorSpec.I;
  const c2 = $i('c-tq'); if (c2) c2.innerHTML = `= ${KT.toFixed(4)} · ${motorSpec.I} = <b>${fmt(tq * 1000)} mN·m</b>`;
  const c3 = $i('c-kt'); if (c3) c3.innerHTML = `= 60 / (2π · ${motorSpec.kv}) = <b>${KT.toFixed(4)} N·m/A</b>`;
  setT('g-tq', fmt(tq * 1000) + ' mN·m'); setT('g-kt', KT.toFixed(4) + ' N·m/A'); setT('g-I', motorSpec.I + ' A');
  setT('r-qh', fmt(L.QH * 1000) + ' mN·m'); setT('r-ih', fmt(L.IH, 1) + ' A');
  setT('r-qm', fmt(L.QM * 1000) + ' mN·m'); setT('r-im', fmt(L.IM, 1) + ' A', L.IM > escSpec.A);
  // 構造
  const fe = L.nH * POLE_PAIRS;
  const c4 = $i('c-fe'); if (c4) c4.innerHTML = `懸停：${fmt(L.nH * 60)} / 60 · 7 = <b>${fmt(fe)} Hz</b>`;
  setT('g-fe', fmt(fe) + ' Hz（懸停）');
  const cr = $i('cv-mrpm'); if (cr) drawRpmBars(cr, n0, pf.rpmMax, L.nH * 60);
  const cq = $i('cv-mtq'); if (cq) drawTorqueLine(cq, KT, L.QH, L.QM);
  applyMotorModel();
}
// 12/11：轉速頁（K_V、電池）與扭力頁（電流 I）的小圖，滑桿一動圖就變（使用者偏好）
// 三種轉速長條，橫軸固定 0–70k rpm：K_V、節數改變時空載與最高轉速的長條伸縮；懸停轉速只由槳與重量決定，不隨 K_V 變
function drawRpmBars(cv, n0, nMax, nH) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 64, R = 12, top = 70000, X = n => L + Math.min(n, top) / top * (w - L - R), rh = 18;
  g.strokeStyle = line; g.lineWidth = 1; [0, 35000, 70000].forEach(n => { g.beginPath(); g.moveTo(X(n), 4); g.lineTo(X(n), h - 16); g.stroke(); });
  [['空載', n0, '#9aa6b4'], ['帶槳最高', nMax, '#46b450'], ['懸停', nH, '#3b8fd6']].forEach(([lab, n, col], i) => { const y = 8 + i * (rh + 10);
    g.fillStyle = col; g.fillRect(L, y, X(n) - L, rh); g.strokeStyle = '#1c2a3a'; g.strokeRect(L, y, X(n) - L, rh);
    g.fillStyle = ink; g.font = '11px "Noto Sans TC", sans-serif'; g.textAlign = 'right'; g.fillText(lab, L - 6, y + 13);
    const inside = X(n) - L > 70; g.font = 'bold 10px IBM Plex Mono, monospace'; g.fillStyle = inside ? '#fff' : ink; g.textAlign = inside ? 'right' : 'left'; g.fillText(fmt(n) + ' rpm', inside ? X(n) - 5 : X(n) + 5, y + 13); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText('0', X(0), h - 4); g.textAlign = 'center'; g.fillText('35k', X(35000), h - 4); g.textAlign = 'right'; g.fillText('70k rpm', X(70000), h - 4);
}
// 扭力對電流直線：斜率 = K_t（改 K_V 時變陡或變平）；橘點跟著電流滑桿；虛線為懸停、滿油門所需扭力
function drawTorqueLine(cv, KT, QH, QM) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 56, B = 18, R = 10, yMax = Math.max(KT * 60, QM * 1.15) * 1000, X = I => L + I / 60 * (w - L - R), Y = q => h - B - Math.min(q, yMax) / yMax * (h - B - 10);
  g.strokeStyle = line; g.lineWidth = 1; [0, 0.5, 1].forEach(f => { g.beginPath(); g.moveTo(L, Y(yMax * f)); g.lineTo(w - R, Y(yMax * f)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(fmt(yMax) + ' mN·m', L - 4, Y(yMax) + 3); g.fillText('0', L - 4, Y(0) + 3);
  g.textAlign = 'left'; g.fillText('0', X(0), h - 4); g.textAlign = 'right'; g.fillText('60 A', X(60), h - 4);
  [[QH, '#3b8fd6', '懸停'], [QM, '#e5484d', '滿油門']].forEach(([q, col, lab]) => { g.strokeStyle = col; g.lineWidth = 1.3; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(q * 1000)); g.lineTo(w - R, Y(q * 1000)); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.font = '10px "Noto Sans TC", sans-serif'; g.textAlign = 'right'; g.fillText(lab, w - R - 2, Y(q * 1000) - 4); });
  g.strokeStyle = ink; g.lineWidth = 2.2; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(60), Y(KT * 60 * 1000)); g.stroke();
  const I = motorSpec.I, q = KT * I * 1000, x = X(I), y = Y(q);
  g.strokeStyle = 'rgba(255,122,26,.5)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, h - B); g.lineTo(x, y); g.lineTo(L, y); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = ink; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(`${fmt(I, 1)} A → ${fmt(q)} mN·m`, L + 6, 20);
}
// 馬達尺寸圖：俯視 + 側視，數值變動時補間動畫
const mDisp = { d: 28, h: 7 };
function drawMotorSpec(cv, dt) {
  const k = Math.min(1, dt * 8); mDisp.d += (motorSpec.d - mDisp.d) * k; mDisp.h += (motorSpec.h - mDisp.h) * k;
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim(), muted = css.getPropertyValue('--muted').trim();
  const sc = 2.4, d = mDisp.d, hh = mDisp.h;
  // 俯視
  const cx = w * 0.26, cy = h / 2 - 6, R = d / 2 * sc;
  g.beginPath(); g.arc(cx, cy, R + 7, 0, 7); g.strokeStyle = 'rgba(90,100,115,.45)'; g.lineWidth = 6; g.stroke();
  for (let i = 0; i < 12; i++) { g.save(); g.translate(cx, cy); g.rotate(i * Math.PI / 6);
    g.fillStyle = ['#e5484d', '#46b450', '#3b8fd6'][i % 3]; g.strokeStyle = '#1c2a3a'; g.lineWidth = .8;
    g.fillRect(R * 0.5, -3.5, R * 0.5, 7); g.strokeRect(R * 0.5, -3.5, R * 0.5, 7); g.restore(); }
  g.beginPath(); g.arc(cx, cy, R * 0.52, 0, 7); g.fillStyle = '#c9ced6'; g.fill(); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.stroke();
  g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fillStyle = '#1c2a3a'; g.fill();
  g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - R, cy + R + 14); g.lineTo(cx + R, cy + R + 14); g.stroke();
  g.fillStyle = ink; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText(`d ${d.toFixed(1)} mm`, cx, cy + R + 26);
  g.fillStyle = muted; g.fillText('俯視', cx, 10);
  // 側視
  const sx = w * 0.7, base = h - 34, bellW = (d + 6) * sc, stW = d * sc, stH = hh * sc * 1.6, bellH = stH + 18;
  g.fillStyle = 'rgba(229,72,77,.18)'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2;
  g.fillRect(sx - bellW / 2, base - bellH, bellW, bellH); g.strokeRect(sx - bellW / 2, base - bellH, bellW, bellH);
  g.fillStyle = '#9aa6b4'; g.fillRect(sx - stW / 2, base - 9 - stH, stW, stH); g.strokeRect(sx - stW / 2, base - 9 - stH, stW, stH);
  for (let i = 1; i < 6; i++) { const y = base - 9 - stH * i / 6; g.strokeStyle = 'rgba(28,42,58,.35)'; g.beginPath(); g.moveTo(sx - stW / 2, y); g.lineTo(sx + stW / 2, y); g.stroke(); }
  g.fillStyle = '#1c2a3a'; g.fillRect(sx - 2, base - bellH - 10, 4, bellH + 10);
  g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(sx + bellW / 2 + 10, base - 9); g.lineTo(sx + bellW / 2 + 10, base - 9 - stH); g.stroke();
  g.fillStyle = ink; g.textAlign = 'left'; g.fillText(`h ${hh.toFixed(1)}`, sx + bellW / 2 + 14, base - 9 - stH / 2 + 3);
  g.fillStyle = muted; g.textAlign = 'center'; g.fillText('側視（定子疊片）', sx, 10);
  g.fillStyle = ink; g.fillText(`${String(Math.round(d)).padStart(2, '0')}${String(Math.round(hh)).padStart(2, '0')}`, sx, h - 12);
}

// 12N14P 動畫
let motorAng = 0;
function drawMotorAnim(cv, dt) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 8;
  motorAng += dt * motorSpec.vis / 100 * 1.5;
  const eAng = motorAng * POLE_PAIRS;                       // 電氣角
  const step = Math.floor(((eAng % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 3)); // 六步換相 0–5
  const ON = [['A', 'B'], ['A', 'C'], ['B', 'C'], ['B', 'A'], ['C', 'A'], ['C', 'B']][step];
  const PH = ['A', 'B', 'C'], COL = { A: '#e5484d', B: '#46b450', C: '#3b8fd6' };
  // 外殼磁鐵
  for (let k = 0; k < 14; k++) {
    const a0 = motorAng + k * 2 * Math.PI / 14;
    g.beginPath(); g.arc(cx, cy, R, a0 + 0.04, a0 + 2 * Math.PI / 14 - 0.04); g.arc(cx, cy, R - 12, a0 + 2 * Math.PI / 14 - 0.04, a0 + 0.04, true); g.closePath();
    g.fillStyle = k % 2 ? '#c9ced6' : '#5b6573'; g.fill(); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.stroke();
    const am = a0 + Math.PI / 14; g.fillStyle = k % 2 ? '#17202b' : '#fff'; g.font = 'bold 9px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(k % 2 ? 'S' : 'N', cx + Math.cos(am) * (R - 6), cy + Math.sin(am) * (R - 6));
  }
  // 定子齒
  for (let k = 0; k < SLOTS; k++) {
    const a = k * 2 * Math.PI / SLOTS, ph = PH[k % 3], on = ON.includes(ph);
    g.save(); g.translate(cx, cy); g.rotate(a);
    g.fillStyle = on ? COL[ph] : 'rgba(150,160,170,.35)'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1;
    g.fillRect(R * 0.42, -6, R * 0.4, 12); g.strokeRect(R * 0.42, -6, R * 0.4, 12);
    g.fillStyle = on ? '#fff' : '#5b6573'; g.font = 'bold 9px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ph, R * 0.62, 0); g.restore();
  }
  g.beginPath(); g.arc(cx, cy, R * 0.42, 0, Math.PI * 2); g.fillStyle = '#c9ced6'; g.fill(); g.strokeStyle = '#1c2a3a'; g.stroke();
  g.fillStyle = '#17202b'; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`${ON[0]}+ ${ON[1]}−`, cx, cy);
}

