// 原理圖鑑｜無人機頁：1.4.1 GPS
'use strict';
// ---- 06 GPS ----
function renderGPS() {
  info.innerHTML = headerX('gps', 'GPS', 'M10 衛星定位模組', [['fix', '定位'], ['range', '測距'], ['mag', '磁力計']]) + `
  <div class="pages">
    <section class="page" data-page="fix">
      ${fxBlock('誤差 ≈ <span class="term" data-term="#s-gn">HDOP</span> · <span class="term" data-term="#s-gs">σ</span>', 'c-fix')}
      <table class="gloss">
        <tr><th>HDOP</th><td>衛星幾何分布：衛星越多、越分散，越小。<span class="gv" id="g-hdop"></span></td></tr>
        <tr><th>σ</th><td>單顆衛星測距誤差（UERE，m）：大氣、多路徑等；單頻接收機約 1–5 m（估計值）。<span class="gv" id="g-sig"></span></td></tr>
      </table>
      ${ctl('s-gn', '可見衛星', 4, 24, 1)}${ctl('s-gs', '測距誤差 σ', 0.5, 10, 0.5)}
      <canvas id="cv-gps" class="anim" style="height:220px" aria-label="定位散布"></canvas>
      <p class="small">規格 CEP 2.0 m：CEP（circular error probable）是一半定位點落在其內的圓半徑，約 1.18σ（σ 為每軸標準差）；這裡的誤差為 1σ 量級；HDOP 用近似式，第 9 節通訊與定位原理步驟 3 有完整的衛星幾何計算。室內或溫室裡衛星被遮擋，GPS 不可靠，常改用視覺或 UWB 定位。</p>
    </section>
    <section class="page" data-page="range">
      ${fxBlock('ρ = c · Δt', 'c-rng')}
      <table class="gloss">
        <tr><th>ρ</th><td>到衛星的距離。</td></tr>
        <tr><th>c</th><td>光速 3×10⁸ m/s。</td></tr>
        <tr><th>Δt</th><td>訊號飛行時間。時鐘差 1 ns 就差 30 cm。<span class="gv" id="g-dt"></span></td></tr>
      </table>
      ${ctl('s-gdt', '時鐘誤差', 0, 100, 1)}
      <canvas id="cv-tri" class="anim" style="height:220px" aria-label="三邊測量"></canvas>
      <p class="small">至少 4 顆衛星：3 個未知位置 + 1 個接收機時鐘誤差。</p>
    </section>
    <section class="page" data-page="mag">
      ${fxBlock('ψ = atan2(−m<sub>y</sub>, m<sub>x</sub>)', 'c-mag')}
      <table class="gloss"><tr><th>m</th><td>量到的磁場向量。附近大電流會干擾它。</td></tr></table>
      ${ctl('s-gm', '馬達電流干擾', 0, 60, 1)}
      <canvas id="cv-mag" class="anim" style="height:200px" aria-label="羅盤"></canvas>
      ${resBox([['r-mh', '真實航向'], ['r-mm', '量到航向'], ['r-me', '誤差']])}
      <p class="small">所以 GPS 要離電源線越遠越好；這台放在上板最後面，電源線從右側繞過去。</p>
    </section>
  </div>`;
  bindSliders([['s-gn', 'n'], ['s-gs', 'sig'], ['s-gdt', 'dt'], ['s-gm', 'mag']], gpsSpec, updateGPS);
  bindTerms(); bindTabs('gps'); updateGPS();
}
function updateGPS() {
  if (!$i('v-code')) return;
  const o = (id, t) => { const e = $i('o-' + id); if (e) e.textContent = t; };
  // HDOP 近似式：以第 9 節步驟 3 的完整幾何計算（遮罩 15°）校正，8 顆約 1.0；實際值依衛星分布而定
  const hdop = Math.max(0.6, 3.0 / Math.sqrt(gpsSpec.n - 0.5)), err = hdop * gpsSpec.sig;
  o('s-gn', gpsSpec.n + ' 顆'); o('s-gs', gpsSpec.sig + ' m'); o('s-gdt', gpsSpec.dt + ' ns'); o('s-gm', gpsSpec.mag + ' A');
  const c1 = $i('c-fix'); if (c1) c1.innerHTML = `= ${hdop.toFixed(2)} · ${gpsSpec.sig} = <b>${err.toFixed(1)} m</b>`;
  setT('g-hdop', hdop.toFixed(2) + '（近似）'); setT('g-sig', gpsSpec.sig + ' m');
  const cg = $i('cv-gps');
  if (cg && cg.offsetParent) { const c = cvPrep(cg), { g, w, h, ink, muted, line } = c, cx = w / 2, cy = h / 2, sc = (Math.min(w, h) / 2 - 14) / 20;
    g.strokeStyle = line; [5, 10, 20].forEach(r => { g.beginPath(); g.arc(cx, cy, r * sc, 0, 7); g.stroke(); g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText(r + ' m', cx + r * sc + 2, cy - 2); });
    let s = 7; const rn = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    g.fillStyle = 'rgba(142,107,216,.55)';
    for (let i = 0; i < 300; i++) { const r = Math.sqrt(-2 * Math.log(rn() + 1e-9)) * err / Math.SQRT2, a = rn() * 6.283; g.beginPath(); g.arc(cx + Math.cos(a) * r * sc, cy + Math.sin(a) * r * sc, 1.6, 0, 7); g.fill(); }
    g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, err * sc, 0, 7); g.stroke();
    g.fillStyle = ink; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill(); }
  const dr = 3e8 * gpsSpec.dt * 1e-9;
  const c2 = $i('c-rng'); if (c2) c2.innerHTML = `時鐘差 ${gpsSpec.dt} ns → 距離差 <b>${dr.toFixed(1)} m</b>`;
  setT('g-dt', gpsSpec.dt + ' ns → ' + dr.toFixed(1) + ' m');
  const ct = $i('cv-tri');
  if (ct && ct.offsetParent) { const c = cvPrep(ct), { g, w, h, ink } = c, sc = Math.min(w, h) / 120, cx = w / 2, cy = h / 2 + 10;
    const sats = [[-40, -40], [45, -35], [0, 45]], tgt = [0, 0];
    sats.forEach(([x, y], i) => { const r = Math.hypot(x - tgt[0], y - tgt[1]) + dr * 0.8 * (i === 1 ? 1 : 0.5);
      g.strokeStyle = ['#e5484d', '#46b450', '#3b8fd6'][i]; g.lineWidth = 1.5; g.beginPath(); g.arc(cx + x * sc, cy + y * sc, r * sc, 0, 7); g.stroke();
      g.fillStyle = g.strokeStyle; g.fillRect(cx + x * sc - 5, cy + y * sc - 5, 10, 10); });
    g.fillStyle = ink; g.beginPath(); g.arc(cx, cy, 3.5, 0, 7); g.fill(); }
  // 與第 7 節步驟 7 相同模型：正負線並排（間距 5 mm）、距磁力計 10 cm，地磁水平分量 35 µT（估計值）
  const Bw = 4e-7 * Math.PI * gpsSpec.mag * 0.005 / (2 * Math.PI * 0.1 * 0.1), tru = 30, bias = Math.atan(Bw / 35e-6) * 180 / Math.PI, meas = tru + bias;
  const c3 = $i('c-mag'); if (c3) c3.innerHTML = `干擾 ${gpsSpec.mag} A → 偏 <b>${bias.toFixed(1)}°</b>（電源線正負並排、距 10 cm，模型同第 7 節感測器步驟 7）`;
  setT('r-mh', tru + '°'); setT('r-mm', meas.toFixed(0) + '°', bias > 5); setT('r-me', bias.toFixed(0) + '°', bias > 5);
  const cm = $i('cv-mag');
  if (cm && cm.offsetParent) { const c = cvPrep(cm), { g, w, h, ink, muted, line } = c, cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 14;
    g.strokeStyle = line; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    g.fillStyle = muted; g.font = '11px IBM Plex Mono, monospace'; g.textAlign = 'center'; [['N', 0], ['E', 90], ['S', 180], ['W', 270]].forEach(([t, a]) => { const q = (a - 90) * Math.PI / 180; g.fillText(t, cx + Math.cos(q) * (r - 12), cy + Math.sin(q) * (r - 12) + 4); });
    [[tru, ink], [meas, '#e5484d']].forEach(([a, col]) => { const q = (a - 90) * Math.PI / 180; g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(q) * (r - 24), cy + Math.sin(q) * (r - 24)); g.stroke(); }); }
}

