// 曳引機 3.1 離合器、3.2 變速箱與整串減速：小步說明、操作與小圖（12/23 依 ARCH3 改寫）
// 第 1 層只留本機的位置、連接、數字與一個操作；拆解、踏板曲線、起步打滑在離合器頁（#clutch），同步器在變速箱頁（#gearbox）。
// 模型在 tr-trb.js（由 tractor-drive.js 建立）；host 由 tractor-lab.js 提供。數值除註明來源外皆為教學模型估計值；3D 位移為了看得見而放大。
import { EX, GEAR_I, GEAR_KEYS, GEAR_NAME, SEL, RANGE, MAIN, CLP, clampK } from './tr-trb.js?v=1380';

const TAU = Math.PI * 2;
// 離合器（估計值）：踏板總行程 140 mm、踏板 → 壓板總槓桿比 25
const PED = { travel: 140, ratio: 25 };

export function createTrbSteps(host) {
  const { q, put, fmt, ts, LAB, ENG, VEH, Tfull, CL } = host;
  const S = { sub: { 6: 0, 7: 0 } };
  const SUBS = { 6: ['位置與踏板', '可傳扭矩'], 7: ['檔位', '整串減速', '車速'] };
  const css = `.trb-cv{width:100%;height:180px;display:block;margin:6px 0 8px}.trb-sub button{font-size:12.5px;padding:6px 2px;line-height:1.25}
.trb-gear{grid-template-columns:repeat(4,1fr)!important}.trb-gear button{font-size:13px}.trb-key{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--muted);margin:-2px 0 6px}.trb-key i{display:inline-block;width:14px;height:3px;vertical-align:middle;margin-right:4px}
.trb-parts{margin:4px 0 8px;padding-left:1.3em}.trb-parts li{margin:2px 0}.trb-play{margin:4px 0 2px}`;
  if (!document.getElementById('trb-css')) { const s = document.createElement('style'); s.id = 'trb-css'; s.textContent = css; document.head.appendChild(s); }
  const labCtl = host.ctl, res = host.res;
  const gearSeg = keys => `<div class="seg trb-gear" data-lab="gear" role="group" aria-label="檔位">${keys.map(k => `<button type="button" data-v="${k}" aria-pressed="${k === LAB.gear}">${k === 'R' ? '倒 R' : k === 'R2' ? '倒 R2' : k + ' 檔'}</button>`).join('')}</div>`;
  const subNav = step => `<div class="seg trb-sub" role="group" aria-label="小步" style="grid-template-columns:repeat(${SUBS[step].length},1fr)">${SUBS[step].map((t, i) => `<button type="button" data-trbsub="${i}" aria-pressed="${i === S.sub[step]}">${i + 1}. ${t}</button>`).join('')}</div>`;
  const cl = (k, t) => `<a href="#clutch" data-goto="clutch:${k}">${t}</a>`, gb = (k, t) => `<a href="#gearbox" data-goto="gearbox:${k}">${t}</a>`, tq = (k, t) => `<a href="#torque" data-goto="torque:${k}">${t}</a>`;
  const ALL = ['1', '2', '3', 'R', '4', '5', '6', 'R2'];

  // ---------- 各小步內容 ----------
  const BODY = {
    6: [
      () => `<p>踩下踏板，拉桿推動殼子下面的分離叉，叉子把<b>離合器</b>（clutch）的壓板拉開，引擎和變速箱就分開了。拖動踏板行程，看叉子和壓板跟著動。</p>
        <p>踏板總共踩 14 cm，壓板只退開 2.5 mm 左右（估計值，3D 有放大）。前 15% 是空的，過了 55% 就完全分開。裡面有哪些零件，見${cl(2, '離合器的構造')}。</p>
        ${labCtl('l-clPed', '離合器踏板行程', 0, 1, 0.01)}
        ${res([['trb-te', '可傳扭矩（估計值）', ''], ['trb-lift', '壓板退開（估計值）', '']])}`,
      () => `<p>這顆離合器最多可以傳約 210 N·m，引擎最大 108 N·m，多了將近一倍（估計值）。多留的這一段，用來應付磨耗和突然的衝擊。</p>
        <p>把摩擦係數往下拉，等於摩擦片沾了油。橘色那條縮到比灰色短，離合器就會打滑。怎麼算的見${cl(1, '摩擦面數與半徑')}，起步時的打滑見${cl(4, '起步時的打滑')}。</p>
        ${labCtl('l-clMu', '摩擦係數（沾油＝變小）', 0.1, 0.45, 0.01)}
        <canvas class="trb-cv" id="trb-cv6" style="height:74px" aria-label="離合器可傳扭矩和引擎最大扭矩比較"></canvas>`,
    ],
    7: [
      () => `<p>按不同的檔位，橘線就是動力走的路。它從右邊的離合器進來，先經過高低段，傳到下面的<b>副軸</b>（countershaft），再由主齒輪送回上面的<b>主軸</b>（main shaft），往左去後橋。</p>
        <p>上排按鈕是低速段，下排是高速段，3 組主齒輪乘上高低兩段，共 6 個前進檔（推測）。沒選到的齒輪為什麼也在轉，見${gb(0, '常嚙合的齒輪組')}。</p>
        ${gearSeg(ALL)}
        ${res([['trb-it', '引擎到後輪的總減速比', ''], ['r-vb', '車速（目前轉速）', '']])}
        <div class="adv-only">${res([['trb-g', '目前檔位', ''], ['trb-ig', '變速箱減速比', ''], ['trb-nc', '副軸轉速', '']])}<table class="steps" id="t-gears"></table></div>`,
      () => `<p>選 1 檔，從引擎看到後輪，一共減速四次。引擎只有 108 N·m，到後輪軸放大成約 1.7 萬 N·m（估計值），轉速同時降成 190 分之一。為什麼轉得慢就有力，見${tq(2, '扭矩與轉速的交換')}。</p>
        <p>照這樣算，1 檔推得出 26 kN，可是兩個後輪只抓得住約 6.3 kN（估計值）。所以低檔拖得太重時，輪子會先打滑，引擎不會熄火。</p>
        ${gearSeg(ALL)}
        <canvas class="trb-cv" id="trb-cv7t" style="height:158px" aria-label="引擎到後輪各級的扭矩與轉速"></canvas>`,
      () => `<p>圖上每條斜線是一個檔位。額定 2,200 rpm 時，1 檔每小時走 2.9 公里，用來犁田，6 檔 22.8 公里，用來趕路（估計值）。</p>
        <p>作業時引擎多半在 1,500 到 2,200 rpm 之間，也就是綠色那一帶。在 2,200 rpm 升一檔，轉速會掉到三分之二左右，剛好還在裡面。</p>
        ${gearSeg(ALL)}${host.labRpm()}
        <canvas class="trb-cv" id="trb-cv7c" aria-label="各檔車速與引擎轉速" style="height:210px"></canvas>`,
    ],
  };
  const html = step => `${subNav(step)}<div class="trb-body" data-trbstep="${step}">${BODY[step].map((f, i) => `<div data-trbpane="${i}"${i === S.sub[step] ? '' : ' hidden'}>${f()}</div>`).join('')}</div>`;

  // ---------- 事件 ----------
  const setSub = (step, i) => { S.sub[step] = i;
    host.info.querySelectorAll('[data-trbsub]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.trbsub === i));
    host.info.querySelectorAll('[data-trbpane]').forEach(p => { p.hidden = +p.dataset.trbpane !== i; });
    if (step === 7 && i === 1 && LAB.gear !== '1') { LAB.gear = '1'; host.info.querySelectorAll('.seg[data-lab="gear"] [data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === '1')); }
    enter(step); const sh = shot(step); if (sh) host.flyShot(sh); else host.goShot(); host.markDirty(); update(step); };
  host.info.addEventListener('click', e => {
    const b = e.target.closest('[data-trbsub]'); if (b && (ts.step === 6 || ts.step === 7)) { setSub(ts.step, +b.dataset.trbsub); return; }
    const gb = e.target.closest('.seg[data-lab="gear"] [data-v]'); if (gb && ts.step === 7) host.info.querySelectorAll('.seg[data-lab="gear"] [data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === gb.dataset.v));
  });

  // ---------- 進出本節 ----------
  const pathOn = () => !ts.drive && ts.open && ts.step === 7 && S.sub[7] < 2;
  function enter() { EX.path = pathOn(); }
  function leave() { EX.path = false; }
  const shot = step => step === 6 ? [[-8.6, -0.4, 4.6], [-6.3, -2.4, 0.3]] : S.sub[7] === 1 ? [[-7.6, 2.4, 13.2], [-10.6, -2.4, 0.4]] : null;
  function tick() { EX.clutch = EX.sync = 0; EX.path = pathOn(); if (EX.path) host.markDirty(); }   // tractor-lab 每幀呼叫（在 driveTrain 之前）
  const shiftRate = () => 3;

  // ---------- 計算 ----------
  const capOf = ped => LAB.clMu * LAB.clF * CL.n * CL.rm * clampK(ped);
  const liftMM = ped => Math.max(0, ped - CLP.off) * PED.travel / PED.ratio;

  // ---------- 小圖 ----------
  function prep(id) {
    const cv = q(id); if (!cv || !cv.offsetParent) return null;
    const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
    if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    g.font = '11px "Noto Sans TC", sans-serif'; g.lineJoin = 'round';
    return { g, w, h, ink: cs.getPropertyValue('--ink').trim() || '#1c2a3a', muted: cs.getPropertyValue('--muted').trim() || '#6b7785', line: cs.getPropertyValue('--line').trim() || '#d0d6de' };
  }
  function axes(c, { x0, x1, y0, y1, xl, yl, xt, yt, y2 }) {   // 回傳座標換算
    const L = 42, R = y2 ? 40 : 10, T = 10, B = 26, W = c.w - L - R, H = c.h - T - B, { g } = c;
    const X = x => L + (x - x0) / (x1 - x0) * W, Y = y => T + H - (y - y0) / (y1 - y0) * H;
    g.strokeStyle = c.line; g.lineWidth = 1; g.fillStyle = c.muted; g.textAlign = 'center';
    for (const v of xt) { g.beginPath(); g.moveTo(X(v), T); g.lineTo(X(v), T + H); g.stroke(); g.fillText(v, X(v), T + H + 13); }
    g.textAlign = 'right'; for (const v of yt) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + W, Y(v)); g.stroke(); g.fillText(fmt(v), L - 4, Y(v) + 4); }
    g.textAlign = 'center'; g.fillText(xl, L + W / 2, c.h - 1); g.save(); g.translate(10, T + H / 2); g.rotate(-Math.PI / 2); g.fillText(yl, 0, 0); g.restore();
    if (y2) { g.textAlign = 'left'; g.fillStyle = '#1c7ed6'; for (const v of y2.t) g.fillText(v, L + W + 4, T + H - v / y2.max * H + 4); g.save(); g.translate(c.w - 6, T + H / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillText(y2.l, 0, 0); g.restore(); }
    return { X, Y, L, T, W, H };
  }
  const line = (g, pts, col, w = 2, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); };
  const dot = (g, x, y, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.fill(); };

  function draw6() {   // 可傳扭矩（橘）和引擎最大扭矩（灰）
    const c = prep('trb-cv6'); if (!c) return; const { g, w } = c, mx = 320, X = v => 8 + v / mx * (w - 90), cap = capOf(0);
    [['離合器', cap, cap < ENG.Tmax ? '#e03131' : '#e8590c'], ['引擎最大', ENG.Tmax, '#868e96']].forEach(([t, v, col], i) => { const y = 14 + i * 32; g.textAlign = 'left'; g.fillStyle = c.muted; g.fillText(t, 8, y - 2); g.fillStyle = col; g.fillRect(8, y + 3, X(v) - 8, 10); g.fillStyle = c.ink; g.fillText(`${fmt(v)} N·m${i === 0 && v < ENG.Tmax ? '：打滑' : ''}`, X(v) + 6, y + 12); });
  }
  // 引擎 → 副軸 → 主軸 → 差速器殼 → 後輪軸：最大扭矩（1,500 rpm）逐級放大；總效率 0.85 平均分給四級
  function train() {
    const [r, m] = SEL[LAB.gear] || SEL.N, ks = [RANGE[r], Math.abs(GEAR_I[LAB.gear]) / RANGE[r], 4, 6]; let T = ENG.Tmax, n = 1500; const e = VEH.eta ** 0.25, out = [['引擎', T, n, '']]; void m;
    ['副軸', '主軸', '差速器殼', '後輪軸（兩輪）'].forEach((t, i) => { T *= ks[i] * e; n /= ks[i]; out.push([t, T, n, `× ${fmt(ks[i], 2)}`]); }); return out;
  }
  function draw7t() {
    const c = prep('trb-cv7t'); if (!c) return; const { g, w } = c, L = train(), x0 = 128, x1 = w - 84, X = v => x0 + Math.sqrt(v / 18000) * (x1 - x0);   // 開根號刻度，小扭矩才看得到
    L.forEach(([t, T, n, k], i) => { const y = 8 + i * 30; g.textAlign = 'left'; g.fillStyle = c.ink; g.fillText(t, 4, y + 10); g.fillStyle = c.muted; g.fillText(k, 4, y + 23);
      g.fillStyle = '#e8590c'; g.fillRect(x0, y + 1, Math.max(2, X(T) - x0), 12); g.fillStyle = c.ink; g.fillText(`${fmt(T)} N·m`, X(T) + 5, y + 11); g.fillStyle = c.muted; g.fillText(`${fmt(n, n < 100 ? 1 : 0)} rpm`, x0, y + 25); });
  }
  function draw7c() {
    const c = prep('trb-cv7c'); if (!c) return; const { g } = c, vmax = 25, nmax = 2400;
    const A = axes(c, { x0: 0, x1: vmax, y0: 0, y1: nmax, xl: '車速（km/h）', yl: '引擎 rpm', xt: [0, 5, 10, 15, 20, 25], yt: [0, 1200, 2400] });
    g.fillStyle = 'rgba(64,192,87,.10)'; g.fillRect(A.X(0), A.Y(ENG.rated), A.W, A.Y(1500) - A.Y(ENG.rated));
    const vAt = host.vAt;
    for (const k of GEAR_KEYS) { if (/R/.test(k) && k !== LAB.gear) continue; const on = k === LAB.gear, col = on ? '#e8590c' : /R/.test(k) ? '#adb5bd' : '#5c7cfa', vm = Math.abs(vAt(k, nmax));
      const vEnd = Math.min(vm, vmax), nEnd = vEnd / vm * nmax; line(g, [[A.X(0), A.Y(0)], [A.X(vEnd), A.Y(nEnd)]], col, on ? 3 : 1.5, /R/.test(k) ? [4, 3] : null);
      g.fillStyle = col; g.textAlign = 'left'; g.fillText(k, A.X(vEnd) + 2, A.Y(nEnd) + (nEnd >= nmax - 1 ? 11 : 4)); }
    // 鋸齒：1 → 6 在額定轉速升檔
    const saw = []; for (let k = 1; k <= 6; k++) { const v1 = Math.abs(vAt(String(k), ENG.rated)); if (k > 1) saw.push([A.X(v1 * 0 + Math.abs(vAt(String(k - 1), ENG.rated))), A.Y(ENG.rated * Math.abs(GEAR_I[String(k)]) / Math.abs(GEAR_I[String(k - 1)]))]); saw.push([A.X(Math.min(vmax, v1)), A.Y(Math.min(vmax, v1) / v1 * ENG.rated)]); }
    line(g, [[A.X(0), A.Y(0)], ...saw.map(([x, y], i) => [x, y])], 'rgba(28,42,58,.55)', 1.2, [2, 3]);
    const n = Math.max(ENG.idle, ts.rpm || ENG.idle), v = Math.abs(vAt(LAB.gear, n)); if (v > 0 && v <= vmax) dot(g, A.X(v), A.Y(n), '#e8590c');
  }

  // ---------- 讀值 ----------
  function update(step) {
    if (step === 6) { const ped = LAB.clPed, cap = capOf(ped), Te = Tfull(Math.max(ENG.idle, ts.rpm || ENG.idle)), run = ts.run && ts.crankT <= 0;
      if (S.sub[6] === 0) { put('trb-lift', `${fmt(liftMM(ped), 1)} mm`); put('trb-te', `${fmt(cap)} N·m${run && cap < Te && cap > 0 ? '（打滑）' : ''}`, run && cap < Te && cap > 0); } else draw6(); }
    if (step === 7) {
      const g = LAB.gear, ig = GEAR_I[g] || 0, n = Math.max(ENG.idle, ts.rpm || ENG.idle);
      if (S.sub[7] === 0) { put('trb-g', GEAR_NAME[g] || g); put('trb-ig', `${fmt(Math.abs(ig), 2)}${ig < 0 ? '（反轉）' : ''}`); put('trb-it', `${fmt(Math.abs(ig) * 24)} : 1`);
        const [r] = SEL[g] || SEL.N; put('trb-nc', `${fmt(n / RANGE[r])} rpm`);
        const tg = q('t-gears'); if (tg && tg.dataset.k !== g) { tg.dataset.k = g; tg.innerHTML = `<tr><th>檔</th><th>副變速 × 主變速</th><th>變速箱 i</th><th>${fmt(ENG.rated)} rpm 車速</th></tr>` + GEAR_KEYS.map(k => { const [rr, m] = SEL[k]; return `<tr${k === g ? ' class="tr-ctl-on"' : ''}><td>${k}</td><td>${fmt(RANGE[rr], 2)} × ${fmt(MAIN[m], 2)}</td><td>${fmt(Math.abs(GEAR_I[k]), 2)}</td><td>${fmt(Math.abs(host.vAt(k, ENG.rated)), 1)} km/h</td></tr>`; }).join(''); } }
      if (S.sub[7] === 1) draw7t();
      if (S.sub[7] === 2) draw7c();
    }
  }
  function labels(step) {   // 3D 標籤（模型座標）
    if (step === 6) return [['飛輪', [-5.8, -1.3, 0.3]], ['摩擦片', [-5.93, -1.5, 0.3]], ['壓板', [-6.03, -3.3, 0.4]], ['分離槓桿', [-6.32, -1.8, 0.5]], ['分離叉', [-6.55, -2.95, 0.3]]];
    if (S.sub[7] === 1) return [['引擎側', [-5.9, -1.3, 0.3]], ['副軸', [-9.3, -3.3, 0.3]], ['主軸', [-10.6, -2.25, 0.2]], ['盤形齒輪', [-12.2, -1.7, -0.2]], ['最終減速', [-12.6, -1.2, 3.4]]];
    return [['輸入軸', [-6.6, -2.0, 0.3]], ['高低段', [-7.12, -1.95, 0.4]], ['2、3 檔', [-8.04, -1.95, 0.4]], ['1 檔、倒檔', [-9.06, -1.95, 0.4]], ['副軸', [-9.3, -3.3, 0.3]], ['主軸', [-10.6, -2.25, 0.2]]];
  }
  return { html, update, tick, enter, leave, labels, shot, shiftRate, S };
}
