// 原理圖鑑｜無人機頁：7–8 飛控
'use strict';
// 05 飛控
const fcSpec = { T: 0.5, R: 0, P: 0, Y: 0 };
const MIX = { M1: [-1, 1, 1], M2: [1, -1, 1], M3: [1, 1, -1], M4: [-1, -1, -1] }; // [roll, pitch, yaw]；PX4 Quad X，FRD：正值 = 右滾／抬頭／右轉（與第 1、8 節相同）
function renderFC_old() {
  info.innerHTML = headerX('fc', '飛控', 'Pixhawk 6C Mini · STM32H743', [['loop', '控制迴路'], ['mix', '混控'], ['sensor', '感測器']]) + `
  <div class="pages">
    <section class="page" data-page="loop">
      <div class="loop" id="loop"></div>
      ${fxBlock('u = K<sub>p</sub> · e + K<sub>i</sub> ∫ e + K<sub>d</sub> · ė', 'c-pid')}
      <table class="gloss">
        <tr><th>e</th><td>誤差 = 目標 − 實際。</td></tr>
        <tr><th>K<sub>p</sub></th><td>比例：誤差越大，修越多。</td></tr>
        <tr><th>K<sub>i</sub></th><td>積分：消除長期偏差。</td></tr>
        <tr><th>K<sub>d</sub></th><td>微分：抑制過衝。</td></tr>
      </table>
    </section>
    <section class="page" data-page="mix">
      ${fxBlock('u<sub>i</sub> = <span class="term" data-term="#s-fT">T</span> + <span class="term" data-term="#s-fR">R</span>·r<sub>i</sub> + <span class="term" data-term="#s-fP">P</span>·p<sub>i</sub> + <span class="term" data-term="#s-fY">Y</span>·y<sub>i</sub>', 'c-mix')}
      ${ctl('s-fT', '油門 T', 0, 1, 0.01)}${ctl('s-fR', '滾轉 R', -0.3, 0.3, 0.01)}${ctl('s-fP', '俯仰 P', -0.3, 0.3, 0.01)}${ctl('s-fY', '偏航 Y', -0.3, 0.3, 0.01)}
      <table class="steps mixt" id="mixt"></table>
      <canvas id="cv-mix" class="anim" style="height:190px" aria-label="四顆馬達輸出"></canvas>
    </section>
    <section class="page" data-page="sensor">
      <table class="steps" id="sens"></table>
      <p class="small">數值來自左下遙控器的飛行模擬。</p>
    </section>
  </div>`;
  bindSliders([['s-fT', 'T'], ['s-fR', 'R'], ['s-fP', 'P'], ['s-fY', 'Y']], fcSpec, updateFC);
  bindTerms(); bindTabs('fc'); updateFC();
}
const mixOut = () => Object.fromEntries(Object.entries(MIX).map(([id, [r, p, y]]) => [id, Math.max(0, Math.min(1, fcSpec.T + fcSpec.R * r + fcSpec.P * p + fcSpec.Y * y))]));
function updateFC_old() {
  if (!$i('v-code')) return;
  [['s-fT', 'T'], ['s-fR', 'R'], ['s-fP', 'P'], ['s-fY', 'Y']].forEach(([id, k]) => { const o = $i('o-' + id); if (o) o.textContent = (+fcSpec[k]).toFixed(2); });
  const u = mixOut();
  const cm = $i('c-mix'); if (cm) cm.innerHTML = `M1 = ${fcSpec.T.toFixed(2)} − ${fcSpec.R.toFixed(2)} + ${fcSpec.P.toFixed(2)} + ${fcSpec.Y.toFixed(2)} = <b>${u.M1.toFixed(2)}</b>`;
  const mt = $i('mixt');
  if (mt) mt.innerHTML = '<tr><th>馬達</th><th>位置</th><th>r<sub>i</sub></th><th>p<sub>i</sub></th><th>y<sub>i</sub></th><th>u<sub>i</sub></th></tr>' +
    ['M1', 'M2', 'M3', 'M4'].map(id => `<tr><td>${id}</td><td>${MOTORS[id].pos}</td>${MIX[id].map(v => `<td>${v > 0 ? '+1' : '−1'}</td>`).join('')}<td><b>${u[id].toFixed(2)}</b></td></tr>`).join('');
  const cv = $i('cv-mix'); if (cv) drawMix(cv, u);
}
function drawMix(cv, u) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink } = c;
  const cx = w / 2, cy = h / 2, dx = Math.min(80, w * 0.24), dy = h * 0.3;
  const pos = { M3: [-dx, -dy], M1: [dx, -dy], M2: [-dx, dy], M4: [dx, dy] };
  g.strokeStyle = '#3b8fd6'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx + pos.M3[0], cy + pos.M3[1]); g.lineTo(cx + pos.M4[0], cy + pos.M4[1]); g.moveTo(cx + pos.M1[0], cy + pos.M1[1]); g.lineTo(cx + pos.M2[0], cy + pos.M2[1]); g.stroke();
  g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(cx, cy - dy - 4); g.lineTo(cx - 8, cy - dy + 10); g.lineTo(cx + 8, cy - dy + 10); g.fill();
  for (const [id, [x, y]] of Object.entries(pos)) {
    const r = 12 + u[id] * 26;
    g.beginPath(); g.arc(cx + x, cy + y, r, 0, 7); g.fillStyle = 'rgba(246,196,69,.55)'; g.fill(); g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = ink; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(id, cx + x, cy + y - 7); g.font = '10px IBM Plex Mono, monospace'; g.fillText(Math.round(u[id] * 100) + '%', cx + x, cy + y + 7);
  }
}
let tickFC = function () {
  const lp = $i('loop');
  if (lp && lp.offsetParent) {
    const deg = v => (v * 180 / Math.PI).toFixed(1) + '°';
    const tgt = { th: stick.pit * 25 * Math.PI / 180, ph: stick.rol * 25 * Math.PI / 180, r: stick.yaw * 2 };
    lp.innerHTML = `
      <div class="lb">遙控器<br><b>${deg(tgt.ph)} / ${deg(tgt.th)}</b><span>目標角度</span></div><i>↓</i>
      <div class="lb">角度環<br><b>${deg(tgt.ph - sim.ph)}</b><span>滾轉誤差</span></div><i>↓</i>
      <div class="lb">角速度環<br><b>${(sim.r * 180 / Math.PI).toFixed(0)}°/s</b><span>偏航角速度</span></div><i>↓</i>
      <div class="lb">混控<br><b>${['M1', 'M2', 'M3', 'M4'].map(id => Math.round(sim.u[id] * 100)).join(' ')}</b><span>馬達 %</span></div>`;
  }
  const se = $i('sens');
  if (se && se.offsetParent) {
    se.innerHTML = '<tr><th>感測器</th><th>量什麼</th><th>目前</th></tr>' + [
      ['陀螺儀 ICM-42688-P / BMI055', '角速度', `偏航 ${(sim.r * 180 / Math.PI).toFixed(0)}°/s`],
      ['加速度計（同上兩顆 IMU）', '重力方向 → 傾角', `滾 ${(sim.ph * 180 / Math.PI).toFixed(1)}° 俯 ${(sim.th * 180 / Math.PI).toFixed(1)}°`],
      ['氣壓計 MS5611', '高度', `${sim.alt.toFixed(2)} m`],
      ['磁力計 IST8310', '航向', `${(((sim.psi * 180 / Math.PI) % 360 + 360) % 360).toFixed(0)}°`],
      ['GPS u-blox M10', '位置', `${sim.x.toFixed(1)}, ${(-sim.z).toFixed(1)} m`],
    ].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('');
  }
  if (sim.armed) { const mt = $i('cv-mix'); if (mt && mt.offsetParent) drawMix(mt, sim.u); }
};

// ======== 05 飛控（擴充）、06 GPS、07 接收機、08 數傳 ========
Object.assign(PART_NUM, { gps: '9.1', rx: '9.2', telem: '9.3' });
Object.assign(PART_NAME, { gps: 'GPS', rx: '接收機', telem: '數傳' });
const pidSpec = { kp: 6, ki: 2, kd: 0.6 };
const imuSpec = { a: 0.98, bias: 2, noise: 3 };
const baroSpec = { h: 50, noise: 1.2 };   // MS5611 解析度 0.012 hPa（OSR 4096），與第 7 節相同
const busSpec = { bus: 'uart', byte: 0x55, baud: 57600, addr: 0x1e };
const gpsSpec = { n: 10, sig: 3, dt: 10, mag: 0 };   // σ 與第 9 節步驟 3 的 UERE 預設相同
const telSpec = { d: 1, pw: 20, gain: 2, f: 915 };
let telSeq = 0;

function renderFC() {
  info.innerHTML = headerX('fc', '飛控', 'Pixhawk 6C Mini · STM32H743', [['loop', '控制迴路'], ['pid', 'PID'], ['mix', '混控'], ['imu', 'IMU'], ['baro', '氣壓計'], ['bus', '通訊']]) + `
  <div class="pages">
    <section class="page" data-page="loop"><div class="loop" id="loop"></div>
      <table class="steps" id="sens"></table></section>
    <section class="page" data-page="pid">
      ${fxBlock('u = <span class="term" data-term="#s-kp">K<sub>p</sub></span>·e + <span class="term" data-term="#s-ki">K<sub>i</sub></span>∫e dt + <span class="term" data-term="#s-kd">K<sub>d</sub></span>·de/dt', 'c-pid')}
      <table class="gloss">
        <tr><th>e</th><td>誤差 = 目標 − 實際。</td></tr>
        <tr><th>K<sub>p</sub></th><td>比例：誤差越大修越多。太大會震。</td></tr>
        <tr><th>K<sub>i</sub></th><td>積分：消除長期偏差。太大會過衝。</td></tr>
        <tr><th>K<sub>d</sub></th><td>微分：看變化率踩煞車。太大放大雜訊。</td></tr>
      </table>
      ${ctl('s-kp', 'K<sub>p</sub>', 0, 20, 0.1)}${ctl('s-ki', 'K<sub>i</sub>', 0, 10, 0.1)}${ctl('s-kd', 'K<sub>d</sub>', 0, 3, 0.02)}
      <canvas id="cv-pid" class="anim" style="height:170px" aria-label="步階響應"></canvas>
      ${resBox([['r-os', '過衝'], ['r-ts', '穩定時間'], ['r-ess', '穩態誤差']])}
      <p class="small">此處為無因次的示意受控體，增益數值與 PX4 不同；實機的串級 PID、PX4 預設增益與步階響應見第 8 節飛行控制。</p>
    </section>
    <section class="page" data-page="mix">
      ${fxBlock('u<sub>i</sub> = <span class="term" data-term="#s-fT">T</span> + <span class="term" data-term="#s-fR">R</span>·r<sub>i</sub> + <span class="term" data-term="#s-fP">P</span>·p<sub>i</sub> + <span class="term" data-term="#s-fY">Y</span>·y<sub>i</sub>', 'c-mix')}
      ${ctl('s-fT', '油門 T', 0, 1, 0.01)}${ctl('s-fR', '滾轉 R', -0.3, 0.3, 0.01)}${ctl('s-fP', '俯仰 P', -0.3, 0.3, 0.01)}${ctl('s-fY', '偏航 Y', -0.3, 0.3, 0.01)}
      <table class="steps mixt" id="mixt"></table>
      <canvas id="cv-mix" class="anim" style="height:190px" aria-label="四顆馬達輸出"></canvas>
    </section>
    <section class="page" data-page="imu">
      ${fxBlock('θ<sub>acc</sub> = atan2(a<sub>x</sub>, −a<sub>z</sub>)', 'c-acc')}
      ${fxBlock('θ<sub>f</sub> = <span class="term" data-term="#s-ia">α</span>(θ<sub>f</sub> + ω·Δt) + (1−α)θ<sub>acc</sub>', 'c-cf')}
      <table class="gloss">
        <tr><th>ω</th><td>陀螺儀角速度：短時間準，積分會漂。</td></tr>
        <tr><th>θ<sub>acc</sub></th><td>加速度計算出的傾角：長期準，但雜訊大、會被振動干擾。</td></tr>
        <tr><th>α</th><td>互補濾波權重：越接近 1 越信陀螺儀。</td></tr>
      </table>
      ${ctl('s-ia', 'α', 0.8, 1, 0.005)}${ctl('s-ib', '陀螺儀偏差', 0, 10, 0.5)}${ctl('s-in', '加速度計雜訊', 0, 10, 0.5)}
      <canvas id="cv-imu" class="anim" style="height:180px" aria-label="傾角估測"></canvas>
      <div class="legend-row"><span style="--c:#17202b">真實</span><span style="--c:#9aa6b4">加速度計</span><span style="--c:#8e6bd8">陀螺儀積分</span><span style="--c:#d9480f">融合</span></div>
    </section>
    <section class="page" data-page="baro">
      ${fxBlock('h = 44330 · (1 − (p / p<sub>0</sub>)<sup>1/5.255</sup>)', 'c-baro')}
      <table class="gloss">
        <tr><th>p</th><td>量到的氣壓（hPa）。<span class="gv" id="g-p"></span></td></tr>
        <tr><th>p<sub>0</sub></th><td>海平面氣壓 1013.25 hPa。</td></tr>
      </table>
      ${ctl('s-bh', '高度', 0, 3000, 10)}${ctl('s-bn', '氣壓雜訊', 0, 3, 0.1)}
      <canvas id="cv-bnoise" class="anim" style="height:130px" aria-label="靜止懸停時的氣壓高度讀數"></canvas>
      <div class="legend-row"><span style="--c:#17202b">真實高度</span><span style="--c:#8e6bd8">氣壓計讀數</span><span style="--c:#c9b8f0">± 1 倍雜訊範圍</span></div>
      ${resBox([['r-pp', '氣壓'], ['r-dpm', '每升 1 m'], ['r-hn', '高度雜訊'], ['r-simh', '模擬機高度']])}
      <canvas id="cv-baro" class="anim" style="height:130px" aria-label="氣壓高度"></canvas>
    </section>
    <section class="page" data-page="bus">
      <div class="seg seg4b" role="group" aria-label="匯流排" id="busSel">
        <button type="button" data-bus="uart">UART</button><button type="button" data-bus="i2c">I²C</button><button type="button" data-bus="spi">SPI</button><button type="button" data-bus="can">CAN</button>
      </div>
      <div id="busFx"></div>
      <div id="busCtl"></div>
      <canvas id="cv-bus" class="anim" style="height:170px" aria-label="訊號波形"></canvas>
      <table class="steps" id="busT"></table>
      <h3>這台飛機的接線</h3>
      <table class="steps ports"><tr><th>接口</th><th>接什麼</th><th>協定</th></tr>
        <tr><td>GPS1</td><td>M10 GPS + IST8310</td><td>UART 115200 + I²C</td></tr>
        <tr><td>TELEM1</td><td>數傳 SiK</td><td>UART · MAVLink</td></tr>
        <tr><td>RC IN</td><td>接收機 R9DS</td><td>SBUS（反相 UART）</td></tr>
        <tr><td>POWER1</td><td>PM06 電源模組</td><td>類比電壓／電流</td></tr>
        <tr><td>FMU 1–4</td><td>電變</td><td>PWM / DShot</td></tr>
        <tr><td>內部</td><td>ICM-42688-P、BMI055、MS5611、IST8310（板上磁力計，通常停用）</td><td>SPI</td></tr>
        <tr><td>CAN1 / CAN2</td><td>未使用（可接 DroneCAN GPS、電變）</td><td>CAN</td></tr>
        <tr><td>I2C</td><td>未使用（外接感測器）</td><td>I²C</td></tr>
        <tr><td>TELEM2</td><td>未使用（可接機載電腦）</td><td>UART · MAVLink</td></tr>
      </table>
    </section>
  </div>`;
  bindSliders([['s-fT', 'T'], ['s-fR', 'R'], ['s-fP', 'P'], ['s-fY', 'Y']], fcSpec, updateFC);
  bindSliders([['s-kp', 'kp'], ['s-ki', 'ki'], ['s-kd', 'kd']], pidSpec, updateFC);
  bindSliders([['s-ia', 'a'], ['s-ib', 'bias'], ['s-in', 'noise']], imuSpec, updateFC);
  bindSliders([['s-bh', 'h'], ['s-bn', 'noise']], baroSpec, updateFC);
  info.querySelectorAll('[data-bus]').forEach(b => b.addEventListener('click', () => { busSpec.bus = b.dataset.bus; renderBusCtl(); updateFC(); }));
  renderBusCtl();
  bindTerms(); bindTabs('fc'); updateFC();
}
function renderBusCtl() {
  const c = $i('busCtl'); if (!c) return;
  const B = busSpec.bus;
  c.innerHTML = (B === 'i2c' ? ctl('s-addr', '裝置位址', 0, 127, 1) : '') + ctl('s-byte', '傳送的位元組', 0, 255, 1) + (B === 'uart' ? `<div class="seg seg3" id="baudSel"><button type="button" data-baud="9600">9600</button><button type="button" data-baud="57600">57600</button><button type="button" data-baud="115200">115200</button></div>` : '');
  bindSliders([['s-addr', 'addr'], ['s-byte', 'byte']], busSpec, updateFC);
  c.querySelectorAll('[data-baud]').forEach(b => b.addEventListener('click', () => { busSpec.baud = +b.dataset.baud; updateFC(); }));
}
const hex = v => '0x' + v.toString(16).toUpperCase().padStart(2, '0');
const bin8 = v => v.toString(2).padStart(8, '0');
function pidStep() {
  // 角度環受控體：J θ'' = u − b θ'（教學用二階系統）
  const dt = 0.002, T = 2, J = 0.05, b = 0.1; let th = 0, w = 0, I = 0, prev = 1; const out = [];
  for (let t = 0; t <= T; t += dt) { const e = 1 - th; I += e * dt; const de = (e - prev) / dt; prev = e;
    const u = Math.max(-20, Math.min(20, pidSpec.kp * e + pidSpec.ki * I + pidSpec.kd * de));
    w += (u - b * w) / J * dt; th += w * dt; out.push([t, th]); }
  const mx = Math.max(...out.map(p => p[1]));
  let ts = T; for (let i = out.length - 1; i >= 0; i--) if (Math.abs(out[i][1] - 1) > 0.05) { ts = out[i][0]; break; }
  return { out, os: Math.max(0, mx - 1) * 100, ts, ess: Math.abs(1 - out[out.length - 1][1]) * 100 };
}
function plot(cv, series, opt = {}) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, muted, line } = c;
  const L = opt.L || 34, B = 16, xs = series.flatMap(s => s.pts.map(p => p[0])), ys = series.flatMap(s => s.pts.map(p => p[1]));
  const x0 = opt.x0 ?? Math.min(...xs), x1 = opt.x1 ?? Math.max(...xs), y0 = opt.y0 ?? Math.min(...ys), y1 = opt.y1 ?? Math.max(...ys);
  const X = x => L + (x - x0) / (x1 - x0 || 1) * (w - L - 8), Y = y => h - B - (y - y0) / (y1 - y0 || 1) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1; [y0, (y0 + y1) / 2, y1].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - 8, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right';
  [y0, y1].forEach(v => g.fillText((opt.fy || (x => x.toFixed(1)))(v), L - 3, Y(v) + 3));
  g.textAlign = 'left'; g.fillText(opt.xl || '', L, h - 3);
  for (const s of series) { g.strokeStyle = s.c; g.lineWidth = s.w || 1.8; g.setLineDash(s.dash || []); g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); g.setLineDash([]); }
}
// 12/11：氣壓雜訊滑桿 → 靜止懸停 10 秒的高度讀數（20 Hz），縱軸固定 ±0.8 m；同一組亂數，只改雜訊大小，看得出讀數抖動變大
function drawBaroNoise(cv, sig) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 46, B = 16, R = 8, yM = 0.8, X = t => L + t / 10 * (w - L - R), Y = v => h - B - (Math.max(-yM, Math.min(yM, v)) + yM) / (2 * yM) * (h - B - 8);
  g.fillStyle = 'rgba(142,107,216,.18)'; g.fillRect(L, Y(sig), w - L - R, Y(-sig) - Y(sig));
  g.strokeStyle = line; g.lineWidth = 1; [-yM, 0, yM].forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText('+' + yM + ' m', L - 4, Y(yM) + 3); g.fillText('−' + yM + ' m', L - 4, Y(-yM) + 3);
  g.textAlign = 'left'; g.fillText('時間 0 – 10 s', L, h - 3);
  let s = 7; const u = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 9; i++) u();
  g.strokeStyle = '#8e6bd8'; g.lineWidth = 1.4; g.beginPath();
  for (let i = 0; i <= 200; i++) { const n = Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u()), x = X(i / 20), y = Y(n * sig); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.strokeStyle = ink; g.lineWidth = 1.6; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(w - R, Y(0)); g.stroke(); g.setLineDash([]);
  g.fillStyle = ink; g.font = 'bold 11px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(`± ${sig.toFixed(2)} m`, w - R - 4, 14);
}
// IMU 動畫資料
const imuBuf = []; let imuT = 0, imuGyro = 0, imuEst = 0, imuSeed = 1;
const rnd = () => { imuSeed = (imuSeed * 16807) % 2147483647; return imuSeed / 2147483647 - 0.5; };
function imuTick(dt) {
  imuT += dt; const tru = 20 * Math.sin(imuT * 1.3) + 8 * Math.sin(imuT * 3.1);
  const omega = (20 * 1.3 * Math.cos(imuT * 1.3) + 8 * 3.1 * Math.cos(imuT * 3.1)) + imuSpec.bias;
  const acc = tru + rnd() * imuSpec.noise * 4;
  imuGyro += omega * dt; imuEst = imuSpec.a * (imuEst + omega * dt) + (1 - imuSpec.a) * acc;
  imuBuf.push([imuT, tru, acc, imuGyro, imuEst]); while (imuBuf.length && imuBuf[0][0] < imuT - 8) imuBuf.shift();
}
function updateFC() {
  if (!$i('v-code')) return;
  const o = (id, t) => { const e = $i('o-' + id); if (e) e.textContent = t; };
  [['s-fT', 'T'], ['s-fR', 'R'], ['s-fP', 'P'], ['s-fY', 'Y']].forEach(([id, k]) => o(id, (+fcSpec[k]).toFixed(2)));
  const u = mixOut();
  const cm = $i('c-mix'); if (cm) cm.innerHTML = `M1 = ${fcSpec.T.toFixed(2)} − ${fcSpec.R.toFixed(2)} + ${fcSpec.P.toFixed(2)} + ${fcSpec.Y.toFixed(2)} = <b>${u.M1.toFixed(2)}</b>`;
  const mt = $i('mixt');
  if (mt) mt.innerHTML = '<tr><th>馬達</th><th>位置</th><th>r<sub>i</sub></th><th>p<sub>i</sub></th><th>y<sub>i</sub></th><th>u<sub>i</sub></th></tr>' +
    ['M1', 'M2', 'M3', 'M4'].map(id => `<tr><td>${id}</td><td>${MOTORS[id].pos}</td>${MIX[id].map(v => `<td>${v > 0 ? '+1' : '−1'}</td>`).join('')}<td><b>${u[id].toFixed(2)}</b></td></tr>`).join('');
  const cv = $i('cv-mix'); if (cv && cv.offsetParent) drawMix(cv, sim.armed ? sim.u : u);
  // PID
  o('s-kp', pidSpec.kp.toFixed(1)); o('s-ki', pidSpec.ki.toFixed(1)); o('s-kd', pidSpec.kd.toFixed(2));
  const cp = $i('cv-pid');
  if (cp && cp.offsetParent) { const r = pidStep();
    plot(cp, [{ pts: [[0, 1], [2, 1]], c: '#9aa6b4', dash: [4, 3], w: 1 }, { pts: r.out, c: '#d9480f' }], { y0: 0, y1: Math.max(1.6, ...r.out.map(p => p[1])), xl: '0 – 2 s' });
    setT('r-os', r.os.toFixed(0) + '%', r.os > 20); setT('r-ts', r.ts >= 1.99 ? '> 2 s' : r.ts.toFixed(2) + ' s', r.ts > 1); setT('r-ess', r.ess.toFixed(1) + '%', r.ess > 5);
    const c = $i('c-pid'); if (c) c.innerHTML = `K<sub>p</sub> ${pidSpec.kp.toFixed(1)} · K<sub>i</sub> ${pidSpec.ki.toFixed(1)} · K<sub>d</sub> ${pidSpec.kd.toFixed(2)}`; }
  // IMU
  o('s-ia', imuSpec.a.toFixed(3)); o('s-ib', imuSpec.bias + ' °/s'); o('s-in', imuSpec.noise + ' °');
  const ca = $i('c-cf'); if (ca) ca.innerHTML = `α = ${imuSpec.a.toFixed(3)}：每步 ${(imuSpec.a * 100).toFixed(1)}% 陀螺儀、${((1 - imuSpec.a) * 100).toFixed(1)}% 加速度計`;
  const cacc = $i('c-acc'); if (cacc) cacc.innerHTML = `a<sub>x</sub> = g·sin θ，a<sub>z</sub> = −g·cos θ（FRD，z 向下）`;
  // 氣壓計
  const p0 = 1013.25, P = h => p0 * Math.pow(1 - h / 44330, 5.255), p = P(baroSpec.h), dpm = (P(baroSpec.h) - P(baroSpec.h + 1));
  o('s-bh', fmt(baroSpec.h) + ' m'); o('s-bn', baroSpec.noise.toFixed(1) + ' Pa');
  const cb = $i('c-baro'); if (cb) cb.innerHTML = `p = ${p.toFixed(2)} hPa → h = <b>${fmt(baroSpec.h)} m</b>`;
  setT('g-p', p.toFixed(2) + ' hPa'); setT('r-pp', p.toFixed(2) + ' hPa'); setT('r-dpm', (dpm * 100).toFixed(1) + ' Pa');
  setT('r-hn', '± ' + (baroSpec.noise / (dpm * 100)).toFixed(2) + ' m'); setT('r-simh', sim.alt.toFixed(2) + ' m');
  const cvn = $i('cv-bnoise'); if (cvn) drawBaroNoise(cvn, baroSpec.noise / (dpm * 100));
  const cvb = $i('cv-baro');
  if (cvb && cvb.offsetParent) { const pts = []; for (let hh = 0; hh <= 3000; hh += 100) pts.push([hh, P(hh)]);
    plot(cvb, [{ pts, c: '#3b8fd6' }, { pts: [[baroSpec.h, P(3000)], [baroSpec.h, p0]], c: '#d9480f', w: 1, dash: [3, 3] }], { xl: '0 – 3000 m', fy: v => v.toFixed(0) + ' hPa', L: 62 }); }
  // 通訊
  info.querySelectorAll('[data-bus]').forEach(b => b.setAttribute('aria-pressed', b.dataset.bus === busSpec.bus));
  info.querySelectorAll('[data-baud]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.baud === busSpec.baud));
  o('s-byte', `${hex(busSpec.byte)} · ${bin8(busSpec.byte)}`); o('s-addr', hex(busSpec.addr));
  const fx = $i('busFx');
  if (fx) {
    const B = busSpec.bus;
    const F = { uart: ['t<sub>bit</sub> = 1 / baud', `= 1 / ${busSpec.baud} = <b>${(1e6 / busSpec.baud).toFixed(1)} µs</b>，一個位元組 10 位元 = ${(1e7 / busSpec.baud).toFixed(0)} µs`],
      i2c: ['幀 = 起始 + 位址(7) + R/W + ACK + 資料(8) + ACK + 停止', `位址 ${hex(busSpec.addr)}（寫）· 資料 ${hex(busSpec.byte)} · 400 kHz`],
      spi: ['每個時脈 1 位元，MOSI／MISO 同時交換', `CS 拉低開始 · 資料 ${hex(busSpec.byte)} · 數 MHz–數十 MHz`],
      can: ['V<sub>diff</sub> = CANH − CANL', '顯性 0 ≈ 2 V · 隱性 1 ≈ 0 V · 1 Mbps']}[B];
    fx.innerHTML = fxBlock(F[0], 'c-bus'); $i('c-bus').innerHTML = F[1];
    const T = { uart: [['線數', '2（TX、RX）'], ['時脈', '無，雙方約定 baud'], ['對象', '一對一'], ['用在', 'GPS、數傳、接收機']],
      i2c: [['線數', '2（SCL、SDA）'], ['時脈', '主機給 SCL'], ['對象', '一對多，用位址選'], ['用在', '磁力計、外接感測器']],
      spi: [['線數', '4（SCK、MOSI、MISO、CS）'], ['時脈', '主機給 SCK'], ['對象', '一對多，用 CS 選'], ['用在', 'IMU、氣壓計（板上）']],
      can: [['線數', '2（CANH、CANL 差動）'], ['時脈', '無，靠位元同步'], ['對象', '多主機匯流排'], ['用在', 'DroneCAN GPS、電變']] }[B];
    const tb = $i('busT'); if (tb) tb.innerHTML = T.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    const cvbus = $i('cv-bus'); if (cvbus && cvbus.offsetParent) drawBus(cvbus);
  }
}
function drawBus(cv) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted } = c;
  const B = busSpec.bus, L = 46, R = w - 8;
  const wave = (y, bits, color, lab, amp = 22) => { const bw = (R - L) / bits.length;
    g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(lab, L - 4, y - amp / 2 + 3);
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); bits.forEach((b, i) => { const yy = b ? y - amp : y; if (i === 0) g.moveTo(L, yy); else g.lineTo(L + i * bw, yy); g.lineTo(L + (i + 1) * bw, yy); }); g.stroke(); return bw; };
  const label = (y, arr, bw) => { g.fillStyle = ink; g.font = '9px IBM Plex Mono, monospace'; g.textAlign = 'center'; arr.forEach((t, i) => t && g.fillText(t, L + (i + 0.5) * bw, y)); };
  const db = [...bin8(busSpec.byte)].map(Number);
  if (B === 'uart') {
    const bits = [1, 0, ...db.slice().reverse(), 1, 1];      // 閒置 1、起始 0、LSB 先、停止 1
    const bw = wave(h / 2 + 10, bits, '#d9480f', 'TX');
    label(h / 2 + 28, ['閒', '起', ...db.slice().reverse().map(String), '停', ''], bw);
  } else if (B === 'i2c') {
    const a = [...busSpec.addr.toString(2).padStart(7, '0')].map(Number);
    const sda = [1, 0, ...a, 0, 0, ...db, 0, 0, 1], n = sda.length;
    const scl = Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1) ? 1 : 1);
    const bw = wave(56, sda, '#46b450', 'SDA');
    g.strokeStyle = '#3b8fd6'; g.lineWidth = 2; g.beginPath(); const y = 120;
    g.moveTo(L, y - 22); for (let i = 1; i < n - 1; i++) { const x = L + i * bw; g.lineTo(x, y - 22); g.lineTo(x, y); g.lineTo(x + bw / 2, y); g.lineTo(x + bw / 2, y - 22); } g.lineTo(R, y - 22); g.stroke();
    g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText('SCL', L - 4, y - 8);
    label(76, ['S', ...a.map(String), 'W', 'A', ...db.map(String), 'A', 'P'], bw);
  } else if (B === 'spi') {
    const n = 10, bw = (R - L) / n;
    wave(36, [1, ...Array(8).fill(0), 1], '#8e6bd8', 'CS');
    g.strokeStyle = '#3b8fd6'; g.lineWidth = 2; g.beginPath(); g.moveTo(L, 86); for (let i = 1; i < 9; i++) { const x = L + i * bw; g.lineTo(x, 86); g.lineTo(x, 64); g.lineTo(x + bw / 2, 64); g.lineTo(x + bw / 2, 86); } g.lineTo(R, 86); g.stroke();
    g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText('SCK', L - 4, 78);
    wave(136, [0, ...db, 0], '#d9480f', 'MOSI'); label(152, ['', ...db.map(String), ''], bw);
  } else {
    const bits = [1, 0, ...db, 1, 1], bw = (R - L) / bits.length;
    g.lineWidth = 2;
    [['CANH', '#e5484d', b => b ? 70 : 52], ['CANL', '#3b8fd6', b => b ? 70 : 88]].forEach(([lab, col, f]) => {
      g.strokeStyle = col; g.beginPath(); bits.forEach((b, i) => { const yy = f(b); if (i === 0) g.moveTo(L, yy); else g.lineTo(L + i * bw, yy); g.lineTo(L + (i + 1) * bw, yy); }); g.stroke();
      g.fillStyle = col; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(lab, L - 4, lab === 'CANH' ? 56 : 92); });
    label(112, ['', 'SOF', ...db.map(String), '', ''], bw);
    g.fillStyle = muted; g.textAlign = 'left'; g.fillText('分開 = 0（顯性）· 重疊 = 1（隱性）', L, h - 8);
  }
}
const _tickFC0 = tickFC;
tickFC = function () {
  _tickFC0();
  const ci = $i('cv-imu');
  if (ci && ci.offsetParent && imuBuf.length > 2) {
    const t0 = imuBuf[0][0];
    plot(ci, [{ pts: imuBuf.map(r => [r[0] - t0, r[2]]), c: '#9aa6b4', w: 1 }, { pts: imuBuf.map(r => [r[0] - t0, r[3]]), c: '#8e6bd8' },
      { pts: imuBuf.map(r => [r[0] - t0, r[1]]), c: '#17202b' }, { pts: imuBuf.map(r => [r[0] - t0, r[4]]), c: '#d9480f', w: 2.2 }], { y0: -60, y1: 60, xl: '近 8 秒', fy: v => v.toFixed(0) + '°' });
  }
  const sh = $i('r-simh'); if (sh && sh.offsetParent) sh.textContent = sim.alt.toFixed(2) + ' m';
};

