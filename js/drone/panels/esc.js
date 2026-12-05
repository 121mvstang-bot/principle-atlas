// 原理圖鑑｜無人機頁：4 電子調速器
'use strict';
// ---- 03 電變 ----
function renderEsc(id) {
  const m = MOTORS[id];
  info.innerHTML = header('esc', id, 'BLHeli_S · 峰值 55 A（10 s）', `LANRC ${escSpec.A} A`, [['rate', '額定'], ['signal', '訊號'], ['comm', '換相']]) + `
  <div class="pages">
    <section class="page" data-page="rate">
      ${fxBlock('I = <span class="term" data-term="#s-I2">τ</span> / K<sub>t</sub> + I<sub>0</sub>', 'c-ei')}
      ${ctl('s-ea', '額定電流', 20, 80, 5)}
      <canvas id="cv-ebar" class="bar-cv" aria-label="電流比較"></canvas>
      ${resBox([['r-eih', '懸停相電流'], ['r-eim', '滿油門相電流'], ['r-emar', '餘裕'], ['r-epw', '滿油門功率']])}
    </section>
    <section class="page" data-page="signal">
      <div class="seg seg3" role="group" aria-label="通訊協定" id="proto">
        <button type="button" data-p="pwm">PWM</button><button type="button" data-p="dshot300">DShot300</button><button type="button" data-p="dshot">DShot600</button>
      </div>
      <div id="fx-sig"></div>
      ${ctl('s-thr', '油門', 0, 100, 1)}
      <canvas id="cv-sig" class="anim" style="height:150px" aria-label="訊號波形"></canvas>
      <p class="small" id="sig-note"></p>
    </section>
    <section class="page" data-page="comm">
      <canvas id="cv-comm" class="anim" style="height:250px" aria-label="三相全橋與六步換相"></canvas>
      ${ctl('s-csp', '動畫速度', 0, 100, 1)}
      <table class="steps" id="steps"></table>
    </section>
  </div>`;
  bindSliders([['s-ea', 'A'], ['s-thr', 'thr'], ['s-csp', 'csp']], escSpec, updateEsc);
  const ti = $i('s-thr'); if (ti) ti.value = Math.round(escSpec.thr * 100), ti.addEventListener('input', () => { escSpec.thr = +ti.value / 100; updateEsc(); });
  info.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { escSpec.proto = b.dataset.p; updateEsc(); }));
  bindTerms(); bindTabs('esc'); updateEsc();
}
const escThr = () => (sim.armed && selected ? sim.u[selId()] : escSpec.thr);
function updateEsc() {
  if (!$i('v-code')) return;
  const L = motorLoads(), V = propPerf().Vt;
  $i('v-code').textContent = `LANRC ${escSpec.A} A`;
  const oa = $i('o-s-ea'); if (oa) oa.textContent = escSpec.A + ' A';
  const ot = $i('o-s-thr'); if (ot) ot.textContent = Math.round(escThr() * 100) + '%' + (sim.armed ? '（遙控器）' : '');
  const oc = $i('o-s-csp'); if (oc) oc.textContent = escSpec.csp + '%';
  const c = $i('c-ei'); if (c) c.innerHTML = `滿油門：${fmt(L.QM * 1000)} mN·m / ${kt().toFixed(4)} + ${fmt(((window.PARTS && PARTS.motor) || { I0: 1.3 }).I0, 1)} = <b>${fmt(L.IM, 1)} A</b>`;
  setT('r-eih', fmt(L.IH, 1) + ' A'); setT('r-eim', fmt(L.IM, 1) + ' A', L.IM > escSpec.A);
  setT('r-emar', L.IM > escSpec.A ? '超出持續額定（僅能短暫；BLHeli_S 不會自動限流）' : Math.round((1 - L.IM / escSpec.A) * 100) + '%', L.IM > escSpec.A * 0.8);
  setT('r-epw', fmt(L.IM * V) + ' W');
  const bc = $i('cv-ebar'); if (bc) drawEscBars(bc, L);
  info.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === escSpec.proto));
  const u = escThr();
  const fx = $i('fx-sig');
  if (fx) {
    if (escSpec.proto === 'pwm') fx.innerHTML = fxBlock('t<sub>high</sub> = 1000 + 1000 · u  µs', 'c-sig');
    else if (escSpec.proto === 'dshot300') fx.innerHTML = fxBlock('值 = 48 + 1999 · u', 'c-sig');
    else fx.innerHTML = fxBlock('值 = 48 + 1999 · u', 'c-sig');
    const cs = $i('c-sig');
    if (escSpec.proto === 'pwm') cs.innerHTML = `= 1000 + 1000 · ${u.toFixed(2)} = <b>${fmt(1000 + 1000 * u)} µs</b>`;
    else if (escSpec.proto === 'dshot300') cs.innerHTML = `= 48 + 1999 · ${u.toFixed(2)} = <b>${Math.round(48 + 1999 * u)}</b>`;
    else cs.innerHTML = `= 48 + 1999 · ${u.toFixed(2)} = <b>${Math.round(48 + 1999 * u)}</b>`;
    const note = $i('sig-note');
    if (note) note.textContent = escSpec.proto === 'pwm' ? '標準 PWM：更新率約 50–490 Hz，以高電位時間（1000–2000 µs）表示油門。'
      : escSpec.proto === 'dshot300' ? 'DShot300：16 位元，每位元 3.33 µs；以高電位時間長短區分 1 與 0。'
      : 'DShot600：16 位元（11 位元油門＋1 位元遙測要求＋4 位元 CRC），每位元 1.67 µs；高電位約 75% 為 1，約 37.5% 為 0。';
  }
}
function drawEscBars(cv, L) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim(), line = css.getPropertyValue('--line').trim();
  const max = Math.max(escSpec.A, L.IM) * 1.15, X = v => 70 + v / max * (w - 80);
  const rows = [['懸停', L.IH, '#46b450'], ['滿油門', L.IM, L.IM > escSpec.A ? '#e5484d' : '#f6c445']];
  g.font = '11px Noto Sans TC, sans-serif'; g.textBaseline = 'middle';
  rows.forEach(([l, v, c], i) => { const y = 14 + i * 26; g.fillStyle = ink; g.textAlign = 'left'; g.fillText(l, 0, y);
    g.fillStyle = line; g.fillRect(70, y - 8, w - 80, 16); g.fillStyle = c; g.fillRect(70, y - 8, X(v) - 70, 16);
    g.strokeStyle = '#1c2a3a'; g.strokeRect(70, y - 8, X(v) - 70, 16); });
  g.strokeStyle = '#e5484d'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(escSpec.A), 2); g.lineTo(X(escSpec.A), h - 12); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#e5484d'; g.textAlign = 'center'; g.font = '10px IBM Plex Mono, monospace'; g.fillText(escSpec.A + ' A', X(escSpec.A), h - 4);
}
function drawSignal(cv) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim(), muted = css.getPropertyValue('--muted').trim(), line = css.getPropertyValue('--line').trim();
  const u = escThr(), top = 22, bot = h - 34, L = 8, Rr = w - 8;
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, bot); g.lineTo(Rr, bot); g.stroke();
  g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath();
  g.font = '10px IBM Plex Mono, monospace'; g.fillStyle = muted; g.textAlign = 'center';
  if (escSpec.proto === 'dshot' || escSpec.proto === 'dshot300') {
    const val = Math.round(48 + 1999 * u), bits = [];
    for (let i = 10; i >= 0; i--) bits.push((val >> i) & 1);
    bits.push(0);
    let csum = (val << 1) & 0xfff; let crc = (csum ^ (csum >> 4) ^ (csum >> 8)) & 0xf;
    for (let i = 3; i >= 0; i--) bits.push((crc >> i) & 1);
    const bw = (Rr - L) / 16; let x = L; g.moveTo(x, bot);
    bits.forEach((b, i) => { const hi = bw * (b ? 0.75 : 0.375);
      g.lineTo(x, top); g.lineTo(x + hi, top); g.lineTo(x + hi, bot); g.lineTo(x + bw, bot); x += bw; });
    g.stroke();
    bits.forEach((b, i) => { g.fillStyle = i < 11 ? ink : i === 11 ? '#3b8fd6' : '#8e6bd8'; g.fillText(b, L + bw * (i + 0.5), top - 9); });
    g.fillStyle = muted; g.fillText('油門 11 位元', L + bw * 5.5, bot + 14); g.fillText('T', L + bw * 11.5, bot + 14); g.fillText('CRC', L + bw * 14, bot + 14);
  } else {
    const period = escSpec.proto === 'pwm' ? 2500 : 500, base = escSpec.proto === 'pwm' ? 1000 : 125;
    const t = base + base * u, span = period * 2, X = us => L + us / span * (Rr - L);
    g.moveTo(L, bot);
    for (let k = 0; k < 2; k++) { const s = k * period; g.lineTo(X(s), bot); g.lineTo(X(s), top); g.lineTo(X(s + t), top); g.lineTo(X(s + t), bot); }
    g.lineTo(Rr, bot); g.stroke();
    g.fillStyle = ink; g.fillText(fmt(t, escSpec.proto === 'pwm' ? 0 : 1) + ' µs', X(t / 2), top - 9);
    g.fillStyle = muted; g.fillText('0', X(0), bot + 14); g.fillText(fmt(period) + ' µs', X(period), bot + 14); g.fillText(fmt(span) + ' µs', X(span) - 14, bot + 14);
  }
}
let commAng = 0;
const COMM = [['A', '+', 'B', '−'], ['A', '+', 'C', '−'], ['B', '+', 'C', '−'], ['B', '+', 'A', '−'], ['C', '+', 'A', '−'], ['C', '+', 'B', '−']];
function drawComm(cv, dt) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  commAng += dt * escSpec.csp / 100 * 3;
  const step = Math.floor((commAng % (2 * Math.PI)) / (Math.PI / 3)) % 6, [hp, , lp] = COMM[step];
  const fl = ['A', 'B', 'C'].find(p => p !== hp && p !== lp);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim(), muted = css.getPropertyValue('--muted').trim();
  const COL = { A: '#e5484d', B: '#46b450', C: '#3b8fd6' }, OFF = 'rgba(150,160,170,.35)';
  const yT = 26, yB = h - 26, yM = h / 2, x0 = 34, xs = { A: x0 + 34, B: x0 + 92, C: x0 + 150 }, xR = x0 + 178;
  const yOut = { A: yM - 26, B: yM, C: yM + 26 };
  const flow = -(performance.now() / 40) % 16;
  const wire = (pts, color, on, dash) => { g.strokeStyle = color; g.lineWidth = on ? 3 : 1.5; g.setLineDash(on ? [8, 8] : dash || []); g.lineDashOffset = on ? flow : 0;
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); };
  // 電源軌
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0, yT); g.lineTo(xR - 10, yT); g.moveTo(x0, yB); g.lineTo(xR - 10, yB); g.stroke();
  g.fillStyle = ink; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('V+', 4, yT); g.fillText('GND', 2, yB);
  // 半橋
  const qn = { A: ['1H', '1L'], B: ['2H', '2L'], C: ['3H', '3L'] };   // 與第 4 節相同：Q 相號 + H（上臂）／L（下臂）
  for (const ph of ['A', 'B', 'C']) {
    const x = xs[ph], hiOn = ph === hp, loOn = ph === lp;
    wire([[x, yT], [x, yM]], hiOn ? COL[ph] : ink, hiOn);
    wire([[x, yM], [x, yB]], loOn ? COL[ph] : ink, loOn);
    const sw = (y, on, q) => { g.fillStyle = on ? COL[ph] : 'rgba(255,255,255,.9)'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2;
      g.fillRect(x - 13, y - 13, 26, 26); g.strokeRect(x - 13, y - 13, 26, 26);
      g.fillStyle = on ? '#fff' : muted; g.font = 'bold 9px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('Q' + q, x, y); };
    sw(yT + 30, hiOn, qn[ph][0]); sw(yB - 30, loOn, qn[ph][1]);
    // 相位輸出（遇到其他腳時跳線）
    const y = yOut[ph], on = ph === hp || ph === lp, col = on ? COL[ph] : (ph === fl ? COL[ph] : ink);
    g.strokeStyle = col; g.lineWidth = on ? 3 : 1.5; g.setLineDash(on ? [8, 8] : ph === fl ? [3, 3] : []); g.lineDashOffset = flow;
    g.beginPath(); g.moveTo(x, yM); g.lineTo(x, y);
    let cx = x;
    for (const other of ['A', 'B', 'C']) { const ox = xs[other]; if (ox <= x) continue; g.lineTo(ox - 5, y); g.arc(ox, y, 5, Math.PI, 0); cx = ox + 5; }
    g.lineTo(xR + 12, y); g.stroke(); g.setLineDash([]);
    g.fillStyle = COL[ph]; g.beginPath(); g.arc(x, yM, 3.5, 0, 7); g.fill();
    g.fillStyle = ink; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = 'left'; g.fillText(ph, x + 5, yM - 7);
  }
  // 馬達：Y 接線圈
  const R = Math.max(26, Math.min(44, (w - xR - 60) / 2)), mx = w - R - 20, my = yM;
  g.beginPath(); g.arc(mx, my, R + 6, 0, 7); g.fillStyle = 'rgba(201,206,214,.45)'; g.fill(); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.stroke();
  const ang = { A: -Math.PI / 2, B: Math.PI / 6, C: Math.PI * 5 / 6 };
  for (const ph of ['A', 'B', 'C']) {
    const a = ang[ph], tx = mx + Math.cos(a) * R, ty = my + Math.sin(a) * R, on = ph === hp || ph === lp;
    // 端子到外部線
    g.strokeStyle = on ? COL[ph] : ph === fl ? COL[ph] : ink; g.lineWidth = on ? 3 : 1.5; g.setLineDash(on ? [8, 8] : ph === fl ? [3, 3] : []); g.lineDashOffset = flow;
    g.beginPath(); g.moveTo(xR + 12, yOut[ph]); g.lineTo(xR + 22, yOut[ph]); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
    // 線圈鋸齒
    g.strokeStyle = on ? COL[ph] : 'rgba(120,130,140,.6)'; g.lineWidth = on ? 2.4 : 1.4; g.beginPath();
    for (let i = 0; i <= 12; i++) { const t = i / 12, r = R * (1 - t) * 0.92 + 4, z = (i % 2 ? 1 : -1) * (i && i < 12 ? 5 : 0);
      const px = mx + Math.cos(a) * r - Math.sin(a) * z, py = my + Math.sin(a) * r + Math.cos(a) * z; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    g.fillStyle = ink; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText(ph, mx + Math.cos(a) * (R + 16), my + Math.sin(a) * (R + 16));
  }
  g.fillStyle = '#1c2a3a'; g.beginPath(); g.arc(mx, my, 3, 0, 7); g.fill();
  // 轉子磁鐵：指向合成磁場
  const fa = (ang[hp] + ang[lp] + Math.PI) / 2 + (Math.abs(ang[hp] - ang[lp]) > Math.PI ? Math.PI : 0);
  const ra = ang[hp] + (((ang[lp] + Math.PI) - ang[hp] + 3 * Math.PI) % (2 * Math.PI) - Math.PI) / 2;
  g.save(); g.translate(mx, my); g.rotate(ra);
  g.fillStyle = '#e5484d'; g.fillRect(0, -6, R * 0.55, 12); g.fillStyle = '#3b8fd6'; g.fillRect(-R * 0.55, -6, R * 0.55, 12);
  g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.strokeRect(-R * 0.55, -6, R * 1.1, 12);
  g.fillStyle = '#fff'; g.font = 'bold 9px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.fillText('N', R * 0.38, 0); g.fillText('S', -R * 0.38, 0);
  g.restore();
  // 說明列
  g.fillStyle = muted; g.font = '10px Noto Sans TC, sans-serif'; g.textAlign = 'left';
  g.fillText(`電流：V+ → Q${qn[hp][0]} → ${hp} → ${lp} → Q${qn[lp][1]} → GND　${fl} 浮接，量反電動勢決定下次換相`, 4, h - 8);
  const tb = $i('steps');
  if (tb && tb.dataset.step != step) {
    tb.dataset.step = step;
    tb.innerHTML = '<tr><th>步驟</th><th>上臂</th><th>下臂</th><th>浮接</th><th>電流</th></tr>' + COMM.map((s, i) => {
      const f2 = ['A', 'B', 'C'].find(p => p !== s[0] && p !== s[2]);
      return `<tr class="${i === step ? 'on' : ''}"><td>${i + 1}</td><td>Q${qn[s[0]][0]}</td><td>Q${qn[s[2]][1]}</td><td>${f2}</td><td>${s[0]}→${s[2]}</td></tr>`; }).join('');
  }
}
function partTick(dt) {
  if (panelEl.hidden) return;
  const cm = $i('cv-motor'); if (cm && cm.offsetParent) drawMotorAnim(cm, dt);
  const cms = $i('cv-mspec'); if (cms && cms.offsetParent) drawMotorSpec(cms, dt);
  partT += dt; const slow = partT > 0.1; if (slow) partT = 0;
  const cs = $i('cv-sig'); if (cs && cs.offsetParent) { drawSignal(cs); if (sim.armed && slow) updateEsc(); }
  const cc = $i('cv-comm'); if (cc && cc.offsetParent) drawComm(cc, dt);
  const sp = partOfKey(selected);
  if (sp === 'fc') { imuTick(dt); if (slow) tickFC(); }
  if (sp === 'rx' && slow) updateRX();
  if (sp === 'telem' && slow) updateTelem();
  if (sp === 'pm' && slow && sim.armed) updatePM();
}
let partT = 0;
