// 原理圖鑑｜無人機頁：9.3 數傳
'use strict';
// ---- 08 數傳 ----
function renderTelem() {
  info.innerHTML = headerX('telem', '數傳', 'SiK V3 · 915 MHz · 100 mW', [['link', '鏈路'], ['mav', 'MAVLink']]) + `
  <div class="pages">
    <section class="page" data-page="link">
      ${fxBlock('P<sub>rx</sub> = <span class="term" data-term="#s-tp">P<sub>tx</sub></span> + 2G − FSPL', 'c-link')}
      ${fxBlock('FSPL = 20 log<sub>10</sub>(<span class="term" data-term="#s-td">d</span>) + 20 log<sub>10</sub>(f) + 32.44', 'c-fspl')}
      <table class="gloss">
        <tr><th>FSPL</th><td>自由空間路徑損失（dB），d 用 km，f 用 MHz。<span class="gv" id="g-fspl"></span></td></tr>
        <tr><th>G</th><td>天線增益（dBi），兩端各一支。</td></tr>
      </table>
      ${ctl('s-td', '距離 d', 0.1, 10, 0.1)}${ctl('s-tp', '發射功率', 0, 20, 1)}${ctl('s-tg', '天線增益', 0, 6, 0.5)}
      ${resBox([['r-prx', '收到功率'], ['r-sens', '靈敏度'], ['r-marg', '鏈路餘裕']])}
      <p class="small">靈敏度：−105 dBm @64 kbps（預設）／−121 dBm @2 kbps。</p>
      <canvas id="cv-link" class="anim" style="height:140px" aria-label="距離與餘裕"></canvas>
    </section>
    <section class="page" data-page="mav">
      ${fxBlock('幀長 = 10 + payload + 2', 'c-mav')}
      <div class="bytes" id="mavBytes"></div>
      <table class="steps" id="mavT"></table>
      ${resBox([['r-bps', '57600 baud'], ['r-hz', 'ATTITUDE 最高頻率']])}
    </section>
  </div>`;
  bindSliders([['s-td', 'd'], ['s-tp', 'pw'], ['s-tg', 'gain']], telSpec, updateTelem);
  info.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { telSpec.f = +b.dataset.f; updateTelem(); }));
  bindTerms(); bindTabs('telem'); updateTelem();
}
function updateTelem() {
  if (!$i('v-code')) return;
  const o = (id, t) => { const e = $i('o-' + id); if (e) e.textContent = t; };
  const f = telSpec.f, SENS = -105, fspl = d => 20 * Math.log10(d) + 20 * Math.log10(f) + 32.44;
  const F = fspl(telSpec.d), prx = telSpec.pw + 2 * telSpec.gain - F, mar = prx - SENS;
  o('s-td', telSpec.d.toFixed(1) + ' km'); o('s-tp', telSpec.pw + ' dBm（' + fmt(Math.pow(10, telSpec.pw / 10)) + ' mW）'); o('s-tg', telSpec.gain + ' dBi');
  const c1 = $i('c-fspl'); if (c1) c1.innerHTML = `= 20log(${telSpec.d.toFixed(1)}) + 20log(${f}) + 32.44 = <b>${F.toFixed(1)} dB</b>`;
  const c2 = $i('c-link'); if (c2) c2.innerHTML = `= ${telSpec.pw} + ${2 * telSpec.gain} − ${F.toFixed(1)} = <b>${prx.toFixed(1)} dBm</b>`;
  info.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.f === f));
  setT('g-fspl', F.toFixed(1) + ' dB'); setT('r-prx', prx.toFixed(1) + ' dBm'); setT('r-sens', SENS + ' dBm'); setT('r-marg', mar.toFixed(1) + ' dB', mar < 10);
  const cl = $i('cv-link');
  if (cl && cl.offsetParent) { const pts = []; for (let d = 0.1; d <= 20; d += 0.1) pts.push([d, telSpec.pw + 2 * telSpec.gain - fspl(d) - SENS]);
    plot(cl, [{ pts: [[0.1, 10], [20, 10]], c: '#e5484d', dash: [4, 3], w: 1 }, { pts, c: '#3b8fd6' }, { pts: [[telSpec.d, -10], [telSpec.d, 60]], c: '#d9480f', dash: [3, 3], w: 1 }], { x0: 0, x1: 20, y0: -10, y1: 60, xl: '0 – 20 km · 紅線 10 dB', fy: v => v.toFixed(0) + ' dB', L: 44 }); }
  // MAVLink ATTITUDE (#30) 28 bytes payload
  const mb = $i('mavBytes');
  if (mb && mb.offsetParent) {
    telSeq = (telSeq + 1) & 0xff;
    const pay = new DataView(new ArrayBuffer(28));
    pay.setUint32(0, Math.floor(performance.now()) >>> 0, true);
    [sim.ph, sim.th, sim.psi, 0, 0, sim.r].forEach((v, i) => pay.setFloat32(4 + i * 4, v, true));
    const P = [...new Uint8Array(pay.buffer)];
    const head = [0xFD, 28, 0, 0, telSeq, 1, 1, 30, 0, 0];
    const crc = [0x00, 0x00];
    const cls = i => i === 0 ? 'hd' : i < 10 ? 'mh' : i < 38 ? '' : 'fl';
    mb.innerHTML = [...head, ...P, ...crc].map((b, i) => `<span class="${cls(i)}">${b.toString(16).toUpperCase().padStart(2, '0')}</span>`).join('');
    const mt = $i('mavT');
    if (mt) mt.innerHTML = '<tr><th>欄位</th><th>值</th></tr>' + [['STX', '0xFD'], ['長度', '28'], ['序號', telSeq], ['系統 / 元件', '1 / 1'], ['訊息 ID', '30 ATTITUDE'],
      ['roll', (sim.ph * 57.3).toFixed(1) + '°'], ['pitch', (sim.th * 57.3).toFixed(1) + '°'], ['yaw', ((sim.psi * 57.3) % 360).toFixed(1) + '°']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    setT('r-bps', '5,760 B/s'); setT('r-hz', fmt(5760 / 40) + ' Hz');
  }
  const cm = $i('c-mav'); if (cm) cm.innerHTML = 'ATTITUDE：10 + 28 + 2 = <b>40 位元組</b>（CRC 示意為 00）';
}

