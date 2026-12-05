// 原理圖鑑｜無人機頁：9.2 接收機
'use strict';
// ---- 07 接收機 ----
function rcChannels() { // AETR，1000–2000 µs
  const k = v => Math.round(1500 + 500 * Math.max(-1, Math.min(1, v)));
  return [['CH1 滾轉', k(eff.rol)], ['CH2 俯仰', k(eff.pit)], ['CH3 油門', k(eff.thr)], ['CH4 偏航', k(eff.yaw)], ['CH5 解鎖', sim.armed ? 2000 : 1000], ['CH6', 1500], ['CH7', 1500], ['CH8', 1500]];
}
function renderRX() {
  info.innerHTML = headerX('rx', '接收機', 'R9DS · 2.4 GHz · SBUS 10CH', [['ch', '頻道'], ['sbus', 'SBUS']]) + `
  <div class="pages">
    <section class="page" data-page="ch">
      ${fxBlock('t = 1500 + 500 · s  µs', 'c-ch')}
      <table class="gloss"><tr><th>s</th><td>搖桿位置 −1 到 +1。動左下遙控器看看。</td></tr></table>
      <div class="chs" id="chs"></div>
    </section>
    <section class="page" data-page="sbus">
      ${fxBlock('SBUS = 100 kbps · 8E2 · 反相', 'c-sbus')}
      <table class="gloss">
        <tr><th>幀</th><td>25 位元組：0x0F + 16 頻道 × 11 位元 + 旗標 + 0x00。</td></tr>
        <tr><th>值</th><td>每頻道 172–1811，中間 992。</td></tr>
      </table>
      <div class="bytes" id="sbusBytes"></div>
    </section>
  </div>`;
  bindTerms(); bindTabs('rx'); updateRX();
}
function updateRX() {
  if (!$i('v-code')) return;
  const ch = rcChannels();
  const c = $i('chs'); if (c && c.offsetParent) c.innerHTML = ch.map(([n, v]) => `<div class="chrow"><span>${n}</span><i><em style="left:${(v - 1000) / 10}%"></em></i><b>${v}</b></div>`).join('');
  const sb = $i('sbusBytes');
  if (sb && sb.offsetParent) {
    const vals = Array.from({ length: 16 }, (_, i) => i < 8 ? Math.round(172 + (ch[i][1] - 1000) / 1000 * 1639) : 992);
    let bits = ''; vals.forEach(v => { bits += [...v.toString(2).padStart(11, '0')].reverse().join(''); });
    const bytes = [0x0f]; for (let i = 0; i < 22; i++) bytes.push(parseInt([...bits.slice(i * 8, i * 8 + 8)].reverse().join(''), 2)); bytes.push(0x00, 0x00);
    sb.innerHTML = bytes.map((b, i) => `<span class="${i === 0 || i === 24 ? 'hd' : i === 23 ? 'fl' : ''}" title="byte ${i}">${b.toString(16).toUpperCase().padStart(2, '0')}</span>`).join('') +
      `<p class="small">CH1–4 = ${vals.slice(0, 4).join(' · ')}</p>`;
  }
  const cc = $i('c-ch'); if (cc) cc.innerHTML = `油門 s = ${stick.thr.toFixed(2)} → <b>${ch[2][1]} µs</b>`;
}

