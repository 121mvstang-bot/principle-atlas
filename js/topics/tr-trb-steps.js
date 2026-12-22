// 曳引機 3.1 離合器、3.2 變速箱與同步器：小步說明、操作與小圖（12/22 幫手 trb）
// 模型在 tr-trb.js（由 tractor-drive.js 建立）；host 由 tractor-lab.js 提供。
// 數值除註明來源外皆為教學模型估計值；3D 位移為了看得見而放大，真實尺寸顯示在結果卡。
import { EX, GEAR_I, GEAR_KEYS, GEAR_NAME, SEL, RANGE, MAIN, CLP, clampK } from './tr-trb.js?v=1250';

const TAU = Math.PI * 2;
// 離合器真實尺寸（估計值）：踏板總行程 140 mm、踏板 → 壓板總槓桿比 25、9 支彈簧合計剛度 360 N/mm
const PED = { travel: 140, ratio: 25, kSpr: 360, ret: 20 };
// 起步模擬：引擎與飛輪轉動慣量 1.2 kg·m²（估計值）、調速器在設定轉速以上 150 rpm 內把扭矩降到 0
const LAUNCH = { Je: 1.2, droop: 150 };
// 同步器（估計值）：錐面平均半徑 31 mm、錐角 7°、黃銅對鋼（油中）μ 0.10、輸入側（摩擦片＋輸入軸＋副軸組）轉動慣量 0.02 kg·m²
const SY = { rc: 0.031, alpha: 7 * Math.PI / 180, mu: 0.10, J: 0.02, n0: 2000 };

export function createTrbSteps(host) {
  const { q, put, fmt, ts, LAB, ENG, VEH, Tfull, CL } = host;
  const S = { sub: { 6: 0, 7: 0 }, cex: 0, sex: 0, sF: 300, rel: 1.2, lg: '1', play: null, from: '2' };
  const SUBS = {
    6: ['構造', '踏板與連桿', '扭矩與起步'],
    7: ['檔位與動力路徑', '同步器', '車速與轉速'],
  };
  const css = `.trb-cv{width:100%;height:180px;display:block;margin:6px 0 8px}.trb-sub button{font-size:12.5px;padding:6px 2px;line-height:1.25}
.trb-gear{grid-template-columns:repeat(4,1fr)!important}.trb-gear button{font-size:13px}.trb-key{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--muted);margin:-2px 0 6px}.trb-key i{display:inline-block;width:14px;height:3px;vertical-align:middle;margin-right:4px}
.trb-parts{margin:4px 0 8px;padding-left:1.3em}.trb-parts li{margin:2px 0}.trb-play{margin:4px 0 2px}`;
  if (!document.getElementById('trb-css')) { const s = document.createElement('style'); s.id = 'trb-css'; s.textContent = css; document.head.appendChild(s); }
  const ctl = (id, label, min, max, step, val) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
  const labCtl = host.ctl, res = host.res;
  const gearSeg = keys => `<div class="seg trb-gear" data-lab="gear" role="group" aria-label="檔位"${keys.length < 4 ? ` style="grid-template-columns:repeat(${keys.length},1fr)!important"` : ''}>${keys.map(k => `<button type="button" data-v="${k}" aria-pressed="${k === LAB.gear}">${k === 'R' ? '倒 R' : k === 'R2' ? '倒 R2' : k + ' 檔'}</button>`).join('')}</div>`;
  const subNav = step => `<div class="seg trb-sub" role="group" aria-label="小步" style="grid-template-columns:repeat(${SUBS[step].length},1fr)">${SUBS[step].map((t, i) => `<button type="button" data-trbsub="${i}" aria-pressed="${i === S.sub[step]}">${i + 1}. ${t}</button>`).join('')}</div>`;

  // ---------- 各小步內容 ----------
  const BODY = {
    6: [
      () => `<p>離合器夾在飛輪和變速箱之間。由前往後依序是：</p>
        <ol class="trb-parts"><li><b>飛輪</b>（flywheel）：曲軸後端的重圓盤，也是摩擦面之一。</li>
        <li><b>摩擦片</b>（clutch disc）：兩面貼來令片（friction lining），中間轂以花鍵套在輸入軸上；轂上的小彈簧吸收扭力衝擊（torsional damper）。</li>
        <li><b>壓板</b>（pressure plate）：鑄鐵圓環，被彈簧推向飛輪。</li>
        <li><b>壓緊彈簧</b>（coil springs）9 支。</li>
        <li><b>離合器蓋</b>（clutch cover）：鎖在飛輪上，和飛輪一起轉。</li>
        <li><b>分離槓桿</b>（release levers）3 支：支點在蓋上，內端被推、外端拉壓板。</li>
        <li><b>分離軸承</b>（release bearing）與<b>分離叉</b>（release fork）：不跟著轉，由踏板經連桿推動。</li></ol>
        ${ctl('trb-cex', '拆開零件', 0, 1, 0.01, S.cex)}
        <p class="small">拖到右邊，零件會沿軸往外排開，順序同上。本機的彈簧式構造是依年代推測（同年代小型曳引機多用螺旋彈簧＋三支槓桿），教具的離合器殼未打開。</p>`,
      () => `<p>踩踏板時，拉桿轉動分離叉，叉把分離軸承往前推；軸承推槓桿內端，槓桿外端把壓板往後拉，摩擦片就鬆開。</p>
        ${labCtl('l-clPed', '離合器踏板行程', 0, 1, 0.01)}
        <canvas class="trb-cv" id="trb-cv6b" aria-label="踏板行程與可傳扭矩"></canvas>
        <div class="trb-key"><span><i style="background:#e8590c"></i>可傳扭矩</span><span><i style="background:#1c7ed6"></i>踏板力</span><span><i style="background:#868e96"></i>引擎全負載扭矩</span></div>
        <p class="small">前 15% 是<b>自由行程</b>（free play）：軸承還沒碰到槓桿，踏板很輕。15–55% 壓緊力逐漸放掉，這段就是<b>半離合</b>。55% 以後完全分離，再踩只是多留間隙。</p>
        ${res([['trb-te', '可傳扭矩', ''], ['trb-pf', '踏板力', ''], ['trb-pmm', '踏板行程', ''], ['trb-lift', '壓板退開', '']])}`,
      () => `<p>可傳扭矩由彈簧壓緊力、摩擦係數、兩個摩擦面與平均半徑決定。大於引擎扭矩就不打滑。</p>
        ${labCtl('l-clF', '彈簧壓緊力 F', 1000, 6000, 100)}${labCtl('l-clMu', '摩擦係數 μ（沾油＝變小）', 0.1, 0.45, 0.01)}
        <p>起步時摩擦片從靜止被帶到引擎轉速，中間的轉速差就是<b>打滑</b>（slip），摩擦功變成熱。</p>
        <div class="seg" data-trblg role="group" aria-label="起步檔位" style="grid-template-columns:repeat(3,1fr)">${['1', '3', '4'].map(g => `<button type="button" data-v="${g}" aria-pressed="${g === S.lg}">${g} 檔起步</button>`).join('')}</div>
        ${ctl('trb-rel', '放開踏板花的時間', 0.3, 3, 0.1, S.rel)}
        <button type="button" class="tool-btn trb-play" id="trb-play">播放起步（3D 踏板放開）</button>
        <canvas class="trb-cv" id="trb-cv6c" aria-label="起步時引擎與摩擦片轉速"></canvas>
        <div class="trb-key"><span><i style="background:#e8590c"></i>引擎（飛輪）</span><span><i style="background:#1c7ed6"></i>摩擦片（輸入軸）</span></div>
        ${res([['r-sfc', '扭矩餘裕', ''], ['trb-heat', '摩擦片吸收的熱', ''], ['r-tc', '最大可傳扭矩', ''], ['trb-slipT', '打滑時間', ''], ['trb-nmin', '引擎最低轉速', '']])}`,
    ],
    7: [
      () => `<p>本機有 6 個前進檔、2 個倒檔（同系列 312R 為 6F + 2R、2–26 km/h）。常見作法是 3 速主變速乘上高低兩段<b>副變速</b>（range），3 × 2 = 6（推測）。</p>
        ${gearSeg(['1', '2', '3', 'R', '4', '5', '6', 'R2'])}
        <p class="small">上排是低速段，下排是高速段。橘線與流動的點是動力路徑；被選中的套筒滑過去咬住齒輪，該對齒輪亮橘色。</p>
        <p>路徑：輸入軸 → 副變速齒輪（高或低）→ <b>副軸</b>（countershaft）→ 主變速齒輪 → <b>主軸</b>（main shaft）→ 小齒輪。沒選到的齒輪也在轉，只是空轉在軸上，不傳力。倒檔多經過一個<b>惰輪</b>（idler），主軸反轉。</p>
        ${res([['trb-g', '目前檔位', ''], ['trb-it', '總減速比', ''], ['trb-ig', '變速箱減速比', ''], ['r-vb', '車速（台架）', ''], ['trb-nc', '副軸轉速', ''], ['r-nm', '主軸轉速', '']])}
        <table class="steps" id="t-gears"></table>`,
      () => `<p>換檔時，套筒要咬住一個空轉中的齒輪；兩邊轉速不同，齒會互撞。<b>同步器</b>（synchronizer）先用錐面摩擦把齒輪轉速帶到和主軸一樣，再讓套筒咬進去。</p>
        ${ctl('trb-sex', '拆開同步器', 0, 1, 0.01, S.sex)}
        <p class="small">零件由前往後：3 檔齒輪（含撥爪齒與錐面）、<b>鎖環</b>（blocker ring，黃銅）、<b>滑塊</b>（key）、<b>轂</b>（hub，花鍵固定在主軸）、<b>套筒</b>（sleeve，金色）、鎖環、2 檔齒輪。</p>
        ${gearSeg(['2', '3'])}
        ${ctl('trb-sF', '換檔推力（手推排檔桿）', 100, 600, 10, S.sF)}
        <p class="small">假設在引擎 2,000 rpm 時換檔。按 2 檔或 3 檔看 3D 換檔慢動作：① 套筒帶滑塊把鎖環推到錐面 → ② 錐面摩擦、轉速趨近（套筒被鎖環擋住）→ ③ 轉速一致，套筒穿過鎖環咬住撥爪齒。推得越用力，同步越快。</p>
        <canvas class="trb-cv" id="trb-cv7b" aria-label="同步時齒輪與主軸轉速"></canvas>
        <div class="trb-key"><span><i style="background:#1c7ed6"></i>目標齒輪</span><span><i style="background:#e8590c"></i>主軸（套筒）</span></div>
        ${res([['trb-ts', '同步時間', ''], ['trb-ph', '目前階段', ''], ['trb-Ts', '同步扭矩', ''], ['trb-dn', '換檔前轉速差', '']])}
        <p class="small">教具是 1950 年代機型，推測沒有同步器（同年代小型曳引機多為撥爪或滑動齒輪，要停車或兩段式踩離合換檔）；本頁只把 2/3 檔畫成同步器說明原理。</p>`,
      () => `<p>每個檔位的車速和引擎轉速成正比，畫出來是一組從原點出發的直線。工作轉速在 1,500–2,200 rpm 之間；升一檔，轉速掉到原來的約 2/3。</p>
        ${gearSeg(['1', '2', '3', 'R', '4', '5', '6', 'R2'])}${host.labRpm()}
        <canvas class="trb-cv" id="trb-cv7c" aria-label="各檔車速與引擎轉速" style="height:210px"></canvas>
        ${res([['trb-v', '目前車速', ''], ['trb-up', '在額定轉速升檔後', ''], ['trb-step', '相鄰兩檔比', '']])}`,
    ],
  };

  const html = step => `${subNav(step)}<div class="trb-body" data-trbstep="${step}">${BODY[step].map((f, i) => `<div data-trbpane="${i}"${i === S.sub[step] ? '' : ' hidden'}>${f()}</div>`).join('')}</div>`;

  // ---------- 事件 ----------
  const setSub = (step, i) => { S.sub[step] = i;
    host.info.querySelectorAll('[data-trbsub]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.trbsub === i));
    host.info.querySelectorAll('[data-trbpane]').forEach(p => { p.hidden = +p.dataset.trbpane !== i; });
    enter(step); const sh = shot(step); if (sh) host.flyShot(sh); else host.goShot(); host.markDirty(); update(step); };
  host.info.addEventListener('click', e => {
    const b = e.target.closest('[data-trbsub]'); if (b && (ts.step === 6 || ts.step === 7)) { setSub(ts.step, +b.dataset.trbsub); return; }
    const lg = e.target.closest('[data-trblg] [data-v]'); if (lg) { S.lg = lg.dataset.v; lg.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === lg)); update(6); return; }
    if (e.target.closest('#trb-play')) { S.play = { t: 0 }; }
    const gb = e.target.closest('.seg[data-lab="gear"] [data-v]'); if (gb && ts.step === 7) { S.from = S.last || S.from; host.info.querySelectorAll('.seg[data-lab="gear"] [data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === gb.dataset.v)); }
  });
  host.info.addEventListener('input', e => { const id = e.target.id; if (!/^trb-/.test(id)) return; const v = +e.target.value;
    if (id === 'trb-cex') { const was = S.cex > 0.05; S.cex = v; if (was !== (v > 0.05)) { const sh = shot(6); if (sh) host.flyShot(sh); else host.goShot(); } } else if (id === 'trb-sex') S.sex = v; else if (id === 'trb-sF') S.sF = v; else if (id === 'trb-rel') S.rel = v;
    host.markDirty(); update(ts.step); });

  // ---------- 進出本節 ----------
  function enter(step) { EX.path = step === 7 && S.sub[7] === 0; }
  function leave() { EX.path = false; S.play = null; }
  const shot = step => step === 6 && S.sub[6] === 0 && S.cex > 0.05 ? [[-4.6, 1.4, 10.8], [-7.0, -2.0, 1.3]] : step === 7 && S.sub[7] === 1 ? [[-6.0, 0.9, 7.8], [-8.0, -1.9, 0.9]] : null;

  // ---------- 每幀 ----------
  function tick(dt) {   // tractor-lab 每幀呼叫（在 driveTrain 之前）
    const on6 = !ts.drive && ts.open && ts.step === 6, on7 = !ts.drive && ts.open && ts.step === 7;
    const tc = on6 && S.sub[6] === 0 ? S.cex : 0, ts7 = on7 && S.sub[7] === 1 ? S.sex : 0;
    let moving = false;
    for (const [k, t] of [['clutch', tc], ['sync', ts7]]) { const d = t - EX[k]; if (Math.abs(d) > 1e-3) { EX[k] += d * Math.min(1, dt * 6); moving = true; } else EX[k] = t; }
    EX.path = on7 && S.sub[7] === 0;
    if (S.play && on6) { S.play.t += dt; const u = Math.min(1, S.play.t / S.rel); LAB.clPed = 0.6 * (1 - u); const el = q('l-clPed'); if (el) el.value = LAB.clPed;
      if (u >= 1) S.play = null; moving = true; }
    else if (S.play && !on6) S.play = null;
    if (moving || EX.path) host.markDirty();
    S.last = LAB.gear;
  }
  // 3.2 同步器小步：換檔慢動作（da.shift 的速度，1/s）；同步段的長短照同步時間比例
  const shiftRate = () => (!ts.drive && ts.open && ts.step === 7 && S.sub[7] === 1) ? 1 / Math.max(0.8, Math.min(3, syncCalc().t * 5)) : 3;

  // ---------- 計算 ----------
  const capOf = ped => LAB.clMu * LAB.clF * CL.n * CL.rm * clampK(ped);
  const pedForce = ped => { const s = Math.max(0, ped - CLP.free) * PED.travel / PED.ratio; return ped <= CLP.free ? PED.ret * ped / CLP.free : (LAB.clF + PED.kSpr * s) / PED.ratio + PED.ret; };
  const liftMM = ped => Math.max(0, ped - CLP.off) * PED.travel / PED.ratio;
  function launch() {   // 起步模擬：引擎設定在目前手油門轉速，車在平地靜止；踏板從 60% 在 rel 秒內放開到 0
    const nSet = Math.max(ENG.idle, ts.target || ENG.idle), i = Math.abs(GEAR_I[S.lg]) * 4 * 6, r = VEH.rRear;
    const Jv = VEH.m * r * r / (i * i) / VEH.eta, Tres = VEH.crr * VEH.m * 9.81 * r / i / VEH.eta;
    let we = nSet * TAU / 60, wd = 0, t = 0, E = 0, tSlip = null, nMin = nSet, stall = false, lock = false; const dt = 0.002, out = [];
    for (let k = 0; t < S.rel + 2; k++, t += dt) {
      const ped = 0.6 * Math.max(0, 1 - t / S.rel), cap = capOf(ped), n = we * 60 / TAU;
      const Te = n < 200 ? 0 : Tfull(Math.max(ENG.idle, Math.min(ENG.rated, n))) * Math.max(0, Math.min(1, (nSet + LAUNCH.droop - n) / LAUNCH.droop));   // 全負載扭矩 × 調速器
      const Treq = (Te * Jv + Tres * LAUNCH.Je) / (LAUNCH.Je + Jv);   // 一起轉時離合器要傳的扭矩
      if (lock && cap < Treq) lock = false;
      if (!lock && we - wd < 0.3 && cap >= Treq && t > 0.01) { lock = true; if (tSlip === null) tSlip = t; }
      if (lock) { we = wd = Math.max(0, we + (Te - Tres) / (LAUNCH.Je + Jv) * dt); }
      else { const Tc = cap * Math.sign(we - wd); E += Math.abs(Tc * (we - wd)) * dt; we += (Te - Tc) / LAUNCH.Je * dt;
        if (Tc > Tres || wd > 0) wd = Math.max(0, wd + (Tc - Tres) / Jv * dt); }
      if (we <= 0) { we = 0; stall = true; }
      nMin = Math.min(nMin, we * 60 / TAU);
      if (k % 10 === 0) out.push([t, we * 60 / TAU, wd * 60 / TAU]);
    }
    return { out, E, tSlip, nMin, stall: stall || nMin < 300, nSet };
  }
  function syncCalc() {   // 換檔前後：從 S.from 換到目前 2/3 檔；離合器踩下，主軸轉速由車速決定（不變），輸入側轉速要改變
    const to = LAB.gear === '2' || LAB.gear === '3' ? LAB.gear : '3', from = to === '3' ? '2' : '3';
    const nE = SY.n0, nMain = nE / Math.abs(GEAR_I[from]);   // 換檔前：引擎 2,000 rpm（常見升檔點）時踩離合器，輸入軸從這個轉速開始
    const nIn1 = nMain * Math.abs(GEAR_I[to]);           // 同步後輸入軸應有的轉速
    const kRg = RANGE.L, nGear = n => n / kRg / MAIN[to];   // 目標齒輪轉速（由輸入軸經副軸推）
    const T = SY.mu * S.sF * SY.rc / Math.sin(SY.alpha), dW = Math.abs(nIn1 - nE) * TAU / 60, t = SY.J * dW / T;
    return { to, from, nE, nMain, nIn1, nG0: nGear(nE), nG1: nGear(nIn1), T, t };
  }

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

  function draw6b() {
    const c = prep('trb-cv6b'); if (!c) return; const { g } = c, Tmax = LAB.clMu * LAB.clF * CL.n * CL.rm, ymax = Math.max(250, Math.ceil(Tmax / 50) * 50);
    const A = axes(c, { x0: 0, x1: 100, y0: 0, y1: ymax, xl: '踏板行程（%）', yl: '扭矩 N·m', xt: [0, 15, 55, 100], yt: [0, ymax / 2, ymax], y2: { max: 300, t: [0, 150, 300], l: '踏板力 N' } });
    g.fillStyle = 'rgba(134,142,150,.10)'; g.fillRect(A.X(0), A.T, A.X(15) - A.X(0), A.H); g.fillStyle = 'rgba(232,89,12,.08)'; g.fillRect(A.X(15), A.T, A.X(55) - A.X(15), A.H);
    g.fillStyle = c.muted; g.textAlign = 'center'; g.fillText('自由行程', A.X(7.5), A.T + 12); g.fillText('半離合', A.X(35), A.T + 12); g.fillText('分離', A.X(77), A.T + 12);
    const Te = Tfull(Math.max(ENG.idle, ts.rpm || ENG.idle)); line(g, [[A.X(0), A.Y(Te)], [A.X(100), A.Y(Te)]], '#868e96', 1.5, [5, 4]);
    const pts = [], pf = []; for (let p = 0; p <= 100; p++) { pts.push([A.X(p), A.Y(capOf(p / 100))]); pf.push([A.X(p), A.T + A.H - Math.min(300, pedForce(p / 100)) / 300 * A.H]); }
    line(g, pts, '#e8590c', 2.5); line(g, pf, '#1c7ed6', 2, [6, 3]);
    dot(g, A.X(LAB.clPed * 100), A.Y(capOf(LAB.clPed)), '#e8590c'); dot(g, A.X(LAB.clPed * 100), A.T + A.H - Math.min(300, pedForce(LAB.clPed)) / 300 * A.H, '#1c7ed6');
  }
  function draw6c(L) {
    const c = prep('trb-cv6c'); if (!c) return; const { g } = c, tmax = S.rel + 2, ymax = Math.max(1000, Math.ceil(L.nSet / 500) * 500 + 250);
    const A = axes(c, { x0: 0, x1: tmax, y0: 0, y1: ymax, xl: '時間（s）', yl: 'rpm', xt: Array.from({ length: Math.floor(tmax) + 1 }, (_, i) => i), yt: [0, Math.round(ymax / 2), ymax] });
    g.fillStyle = 'rgba(232,89,12,.08)'; if (L.tSlip !== null) g.fillRect(A.X(0), A.T, A.X(L.tSlip) - A.X(0), A.H);
    line(g, L.out.map(([t, ne]) => [A.X(t), A.Y(ne)]), '#e8590c', 2.5); line(g, L.out.map(([t, , nd]) => [A.X(t), A.Y(nd)]), '#1c7ed6', 2.5);
    if (S.play) { const x = A.X(S.play.t); line(g, [[x, A.T], [x, A.T + A.H]], c.ink, 1); }
    if (L.stall) { g.fillStyle = '#c92a2a'; g.textAlign = 'right'; g.fillText('引擎熄火', A.X(tmax) - 4, A.T + 14); }
  }
  function draw7b(Y) {
    const c = prep('trb-cv7b'); if (!c) return; const { g } = c, tt = Math.max(0.1, Y.t), tmax = Math.max(0.6, tt * 1.8), ymax = Math.ceil(Math.max(Y.nG0, Y.nG1, Y.nMain) / 250) * 250 + 250;
    const A = axes(c, { x0: 0, x1: tmax, y0: 0, y1: ymax, xl: '時間（s）', yl: 'rpm', xt: [0, +(tmax / 2).toFixed(2), +tmax.toFixed(2)], yt: [0, ymax / 2, ymax] });
    g.fillStyle = 'rgba(232,89,12,.08)'; g.fillRect(A.X(0), A.T, A.X(tt) - A.X(0), A.H); g.fillStyle = c.muted; g.textAlign = 'center'; g.fillText('錐面摩擦同步', A.X(tt / 2), A.T + 12);
    const tg = []; for (let k = 0; k <= 40; k++) { const t = k / 40 * tmax; tg.push([A.X(t), A.Y(t < tt ? Y.nG0 + (Y.nMain - Y.nG0) * t / tt : Y.nMain)]); }
    line(g, [[A.X(0), A.Y(Y.nMain)], [A.X(tmax), A.Y(Y.nMain)]], '#e8590c', 2.5); line(g, tg, '#1c7ed6', 2.5);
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
    if (step === 6) {
      const sb = S.sub[6], ped = LAB.clPed, cap = capOf(ped), Te = Tfull(Math.max(ENG.idle, ts.rpm || ENG.idle)), run = ts.run && ts.crankT <= 0;
      put('o-trb-cex', fmt(S.cex * 100) + '%'); put('o-trb-rel', fmt(S.rel, 1) + ' s');
      if (sb === 1) { put('trb-pmm', `${fmt(ped * PED.travel)} mm（估計值）`); put('trb-lift', ped <= CLP.free ? '0 mm（自由行程）' : ped < CLP.off ? '0 mm（壓緊力放掉中）' : `${fmt(liftMM(ped), 1)} mm`);
        put('trb-pf', `${fmt(pedForce(ped))} N（估計值）`); put('trb-te', `${fmt(cap)} N·m${run && cap < Te ? '（小於引擎扭矩：打滑）' : ''}`, run && cap < Te && cap > 0); draw6b(); }
      if (sb === 2) { const Tmax = capOf(0), L = launch();
        put('r-tc', `${fmt(Tmax)} N·m`); put('r-sfc', `${fmt(Tmax / ENG.Tmax, 2)} 倍`, Tmax < ENG.Tmax);
        put('trb-slipT', L.stall ? '—' : L.tSlip === null ? '超過模擬時間' : `${fmt(L.tSlip, 2)} s`); put('trb-heat', `${fmt(L.E / 1000, 1)} kJ`, L.E > 30000);
        put('trb-nmin', `${fmt(Math.max(0, L.nMin))} rpm${L.stall ? '（熄火）' : ''}`, L.stall); draw6c(L); }
    }
    if (step === 7) {
      const sb = S.sub[7], g = LAB.gear, ig = GEAR_I[g] || 0, it = Math.abs(ig) * 24, n = Math.max(ENG.idle, ts.rpm || ENG.idle);
      put('o-trb-sex', fmt(S.sex * 100) + '%'); put('o-trb-sF', fmt(S.sF) + ' N');
      if (sb === 0) { put('trb-g', GEAR_NAME[g] || g); put('trb-ig', `${fmt(Math.abs(ig), 2)}${ig < 0 ? '（反轉）' : ''}`); put('trb-it', `${fmt(it, 1)} : 1`);
        const [r] = SEL[g] || SEL.N; put('trb-nc', `${fmt(n / RANGE[r])} rpm`);
        const tg = q('t-gears'); if (tg && tg.dataset.k !== g) { tg.dataset.k = g; tg.innerHTML = `<tr><th>檔</th><th>副變速 × 主變速</th><th>變速箱 i</th><th>${fmt(ENG.rated)} rpm 車速</th></tr>` + GEAR_KEYS.map(k => { const [rr, m] = SEL[k]; return `<tr${k === g ? ' class="tr-ctl-on"' : ''}><td>${k}</td><td>${fmt(RANGE[rr], 2)} × ${fmt(MAIN[m], 2)}</td><td>${fmt(Math.abs(GEAR_I[k]), 2)}</td><td>${fmt(Math.abs(host.vAt(k, ENG.rated)), 1)} km/h</td></tr>`; }).join(''); } }
      if (sb === 1) { const Y = syncCalc(), P = host.syncPhase();
        put('trb-ph', { push: '① 推鎖環碰錐面', sync: '② 錐面摩擦同步中', lock: '③ 套筒咬入', done: `已入 ${Y.to} 檔`, idle: '空檔' }[P] || '—');
        put('trb-Ts', `${fmt(Y.T, 1)} N·m`); put('trb-ts', `${fmt(Y.t, 2)} s`); put('trb-dn', `${fmt(Math.abs(Y.nIn1 - Y.nE))} rpm（${Y.from} → ${Y.to} 檔，引擎 ${fmt(Y.nE)} rpm 時換檔）`); draw7b(Y); }
      if (sb === 2) { const v = Math.abs(host.vAt(g, n)), gi = GEAR_KEYS.indexOf(g), nx = /^[1-5]$/.test(g) ? String(+g + 1) : null;
        put('trb-v', `${fmt(v, 1)} km/h`); put('trb-up', nx ? `${fmt(ENG.rated * GEAR_I[nx] / GEAR_I[g])} rpm（${nx} 檔）` : '—'); put('trb-step', nx ? `${fmt(GEAR_I[g] / GEAR_I[nx], 2)}` : '—'); void gi; draw7c(); }
    }
  }
  // 3D 標籤（位置是模型座標；拆解時跟著零件）
  function labels(step) {
    const e = EX.clutch, s = EX.sync, Y0 = -2.41;
    if (step === 6) return S.sub[6] === 0 && e > 0.3
      ? [['摩擦片', [-5.93 + 0.35 * e, Y0 + 0.35 * e + 1.0, 2.2 * e]], ['壓板', [-6.03 - 0.25 * e, Y0 + 0.35 * e - 1.05, 2.2 * e]], ['壓緊彈簧', [-6.17 - 0.6 * e, Y0 + 0.35 * e + 0.85, 2.2 * e]],
        ['離合器蓋', [-6.1 - 0.95 * e, Y0 + 0.35 * e - 1.15, 2.2 * e]], ['分離槓桿', [-6.32 - 1.25 * e, Y0 + 0.35 * e + 0.95, 2.2 * e]], ['分離軸承', [-6.45 - 1.6 * e, Y0 + 0.35 * e - 0.4, 2.2 * e]]]
      : [['飛輪', [-5.8, -1.3, 0.3]], ['摩擦片', [-5.93, -1.5, 0.3]], ['壓板', [-6.03, -3.3, 0.4]], ['分離槓桿', [-6.32, -1.8, 0.5]], ['分離軸承', [-6.4, -2.1, 0.4]], ['分離叉', [-6.55, -2.95, 0.3]]];
    if (S.sub[7] === 1 && s > 0.3) { const y = Y0 + 0.5 * s, z = 1.9 * s;
      return [['3 檔齒輪', [-7.75 + 0.9 * s, y + 0.5, z]], ['鎖環', [-7.955 + 0.45 * s, y - 0.35, z]], ['套筒', [-8.04 + 0.22 * s, y + 0.42, z]], ['轂', [-8.04, y - 0.32, z]], ['滑塊', [-8.04 - 0.22 * s, y + 0.35, z]], ['鎖環', [-8.125 - 0.45 * s, y - 0.35, z]], ['2 檔齒輪', [-8.33 - 0.9 * s, y + 0.55, z]]]; }
    return [['輸入軸', [-6.6, -2.0, 0.3]], ['副變速（高／低）', [-7.12, -1.95, 0.4]], ['同步器 2/3', [-8.04, -1.95, 0.4]], ['撥爪 1/R', [-9.06, -1.95, 0.4]], ['副軸', [-9.3, -3.3, 0.3]], ['惰輪（倒檔）', [-9.37, -2.9, -0.6]], ['撥叉軸', [-8.6, -1.5, 0.5]], ['主軸', [-10.6, -2.25, 0.2]]];
  }
  return { html, update, tick, enter, leave, labels, shot, shiftRate, S };
}
