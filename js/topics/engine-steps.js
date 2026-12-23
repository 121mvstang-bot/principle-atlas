// 原理圖鑑｜曳引機 2.1 引擎本體、2.2 配氣機構：一步一步把引擎組起來（12/11 使用者要求，參考 Bartosz Ciechanowski「Internal Combustion Engine」的教學順序：
// 曲柄 → 曲軸 → 活塞 → 四行程 → 壓縮比 → 多缸與點火順序；氣門與彈簧 → 凸輪到搖臂 → 正時齒輪 → 氣門正時）。
// 每一小步都有一個會改 3D 的操作（曲軸角拖桿、壓縮比、平衡重、正時偏差、IVC／EVO）和一張即時重畫的小圖；結果卡只顯示數值，公式放在各節的「進階」框。
// 3D 用 js/topics/engine-detail.js 的精細引擎（進入第 2 章才載入）。
// 12/23：通用原理移到引擎頁（#engine），這裡留本機數值與連結；2.3 的小步內容在 tr-fuel.js。
// host：tractor-lab.js 提供（見 engHost）
const css = `
.es-sub{margin:2px 0 10px}.es-sub button{font-size:12.5px;padding:6px 2px;line-height:1.25}
.es-h{margin:4px 0 6px;font-size:15px}.es-body p{margin:0 0 8px}
.es-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}.es-nav span{font-size:12px;color:var(--muted)}
.es-body canvas.anim{width:100%;display:block;margin:6px 0 8px}
.es-play{min-width:5.5em}
.es-tbl td,.es-tbl th{text-align:center}
`;
if (!document.getElementById('es-css')) { const s = document.createElement('style'); s.id = 'es-css'; s.textContent = css; document.head.appendChild(s); }

const D2R = Math.PI / 180, TAU = Math.PI * 2;
// 真實尺寸（m）：Fiat 605，82 × 90 mm；連桿 150 mm（估計值）
const B = 0.082, Sst = 0.090, Rr = Sst / 2, Lr = 0.150, A = Math.PI / 4 * B * B, Vs = A * Sst;
const sOf = φ => Rr * Math.cos(φ) + Math.sqrt(Lr * Lr - (Rr * Math.sin(φ)) ** 2);           // 活塞銷到曲軸中心（m）
const armOf = φ => Rr * Math.sin(φ) * (1 + Rr * Math.cos(φ) / Math.sqrt(Lr * Lr - (Rr * Math.sin(φ)) ** 2));   // 有效力臂（m）＝ 活塞下行速度 ÷ ω
const COL = { pow: '#ff6b35', ex: '#9aa1a9', in: '#74c0fc', comp: '#4c6ef5' }, TXT = { pow: '動力', ex: '排氣', in: '進氣', comp: '壓縮' };
const stroke = ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp';
const ORDER = [0, 2, 3, 1];   // 點火順序 1-3-4-2（陣列索引）
const ROT_M = 1.6, CW_K = 1.0;   // 每個曲柄的旋轉質量（曲柄銷＋連桿大端，kg，估計值）；平衡重抵銷比例

export function createEngineSteps(host) {
  const { fmt, put, q, ts, LAB, VT, ENG } = host;
  const es = { sub: { 1: 0, 2: 0, 3: 0 }, sf0: null, cw: true, ncyl: 4, shift: 0, cur: null };

  // ---------- 簡化的 p–V 循環（雙燃燒：先定容、再定壓；估計值）----------
  // 進氣 1.0 bar、排氣 1.1 bar；壓縮 n = 1.35、膨脹 n = 1.30；燃燒量 λ 依「負載 × 全負載扭矩 ＋ 摩擦 15 N·m」反推（二分法）
  const cyc = { key: '', W: 0 };
  function cycle(rc, lam) {
    const Vc = Vs / (rc - 1), p2 = Math.pow(rc, 1.35), al = 1 + Math.min(1, 2 * lam) * Math.max(0, Math.min(0.6, 88 / p2 - 1)), rho = 1 + 1.6 * Math.max(0, 2 * lam - 1), p3 = al * p2, V3 = rho * Vc;
    const V = ψ => Vc + A * (Rr + Lr - sOf(ψ * D2R));
    const p = ψ => { ψ = ((ψ % 720) + 720) % 720;
      if (ψ >= 540) return Math.pow((Vc + Vs) / V(ψ), 1.35);
      if (ψ < 180) { const v = V(ψ); return v <= V3 ? p3 : p3 * Math.pow(V3 / v, 1.3); }
      if (ψ < 360) { const pe = p3 * Math.pow(V3 / (Vc + Vs), 1.3); return 1.1 + (pe - 1.1) * Math.exp(-(ψ - 180) / 12); }   // 排氣門一開，壓力很快掉到排氣背壓
      return 1.0; };
    return { Vc, p2, p3, V, p };
  }
  function work(c) { let W = 0; for (let k = 0; k < 720; k++) { const a = k + 0.5; W += (c.p(a) - 0) * 1e5 * (c.V(a + 0.5) - c.V(a - 0.5)); } return W; }   // J／循環／缸
  function getCycle() {
    const n = Math.max(ENG.idle, ts.rpm || ENG.idle), Tind = host.Tfull(n) * LAB.load / 100 + 15, Wt = 4 * Math.PI * Tind / ENG.cyl, key = [LAB.cr, LAB.load, Math.round(n / 50)].join();
    if (cyc.key === key) return cyc.c;
    let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (work(cycle(LAB.cr, m)) < Wt) lo = m; else hi = m; }
    cyc.key = key; cyc.c = cycle(LAB.cr, (lo + hi) / 2); cyc.c.W = work(cyc.c); return cyc.c;
  }
  const torque1 = (c, ψ) => (c.p(ψ) - 1) * 1e5 * A * armOf(ψ * D2R);   // 單缸氣體扭矩（N·m；不含往復慣性力）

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
  const dot = (g, x, y, col, r = 4.5) => { g.fillStyle = col; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); };
  const plot = (g, xs, f, X, Y, col, lw = 2) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); xs.forEach((x, k) => { const y = Y(f(x)); k ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }); g.stroke(); };
  const range = (a, b, d) => { const o = []; for (let x = a; x <= b + 1e-9; x += d) o.push(x); return o; };
  // 曲軸角軸（0–720°，四個行程上色）
  function strokeBands(g, X, y0, y1, muted, labels = true) {
    [[0, 'pow'], [180, 'ex'], [360, 'in'], [540, 'comp']].forEach(([a, k]) => { g.fillStyle = COL[k] + '26'; g.fillRect(X(a), y0, X(a + 180) - X(a), y1 - y0); if (labels) { g.fillStyle = muted; g.fillText(TXT[k], X(a) + 4, y0 + 12); } });
  }
  function axisDeg(g, X, y, muted, max = 720) {
    g.fillStyle = muted; for (let a = 0; a <= max; a += 180) { g.fillRect(X(a), y, 1, 4); const t = a % 360 === 0 ? '上死點' : '下死點'; g.fillText(t, Math.min(X(a) - (a ? 14 : 0), X(max) - 36), y + 15); }
  }
  // p–V 圖：x = 容積（cc）、y = 壓力（bar，平方根刻度讓低壓段看得清楚）
  function drawPV(p, c, ψ, ghost, x0 = 0) {
    const { g, w, h, muted, ink } = p, L = x0 + 34, Rt = w - 8, T = 10, Bt = h - 22, Vmax = (Vs + c.Vc) * 1e6, pm = 100;
    const X = v => L + v / Vmax * (Rt - L), Y = pr => Bt - Math.sqrt(Math.max(0, pr) / pm) * (Bt - T);
    g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, Bt); g.lineTo(Rt, Bt); g.stroke();
    g.fillStyle = muted; [1, 10, 25, 50, 75].forEach(v => { g.fillRect(L - 3, Y(v), 3, 1); g.fillText(v, L - 6 - g.measureText(v).width, Y(v) + 4); });
    g.fillText('壓力（bar）', L + 4, T + 4); g.fillText('容積（cc）', Rt - 52, Bt + 15); g.fillText(fmt(c.Vc * 1e6, 0), X(c.Vc * 1e6) - 4, Bt + 15); g.fillText(fmt(Vmax, 0), X(Vmax) - 22, Bt + 15);
    if (ghost) { g.setLineDash([3, 3]); plot(g, range(0, 720, 2), a => ghost.p(a), a => X(ghost.V(a) * 1e6), y => Y(y), muted, 1.2); g.setLineDash([]); }
    for (const [a0, a1, k] of [[540, 720, 'comp'], [0, 180, 'pow'], [180, 360, 'ex'], [360, 540, 'in']]) {
      g.strokeStyle = COL[k]; g.lineWidth = 2.2; g.beginPath(); range(a0, a1, 1).forEach((a, j) => { const xx = X(c.V(a) * 1e6), yy = Y(a === 0 && k === 'pow' ? c.p2 : c.p(a)); j ? g.lineTo(xx, yy) : g.moveTo(xx, yy); });
      if (k === 'pow') { g.moveTo(X(c.Vc * 1e6), Y(c.p2)); g.lineTo(X(c.Vc * 1e6), Y(c.p3)); } g.stroke(); }
    if (ψ != null) dot(g, X(c.V(ψ) * 1e6), Y(c.p(ψ)), COL[stroke(ψ)]);
    g.fillStyle = ink;
  }

  // ---------- 小步定義 ----------
  // shot：[[鏡頭位置], [目標]]（車身座標）；iso：只顯示的系統（null = 本節預設）；hl：高亮的零件群組（gk）；park：進入時停在這個曲軸角
  const scrub = (lab = '第 1 缸曲軸角') => `<div class="ctl"><label for="es-th">${lab}</label><output id="o-es-th"></output><input type="range" id="es-th" min="0" max="719" step="1"></div>
    <div class="viz-row"><button type="button" class="tool-btn es-play" id="es-play"></button><span class="small muted">拖動滑桿時動畫會暫停。</span></div>`;
  const cv = (id, h = 150, al = '') => `<canvas class="anim" id="${id}" style="height:${h}px" aria-label="${al}"></canvas>`;
  const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
  const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
  const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
  // 通用原理放在引擎頁（#engine）；這裡只講本機的尺寸、位置與數值
  const link = (st, t) => `<div class="lk-row">${window.LINK.a('engine:' + st, `<i>原理</i>${t}`)}</div>`;
  const off = (p, x, y, z = 0) => p && [p[0] + x, p[1] + y, p[2] + z];
  const at = (f, ...a) => { const d = host.de(); return d ? d.at[f](...a) : null; };
  const L_ = list => list.filter(x => x[1]);

  const SUBS = {
    1: [
      { s: '曲柄', t: '曲柄與力臂', shot: [[0.1, -0.4, 9.6], [-3.55, -1.75, 0.1]], hl: 'p:crank:連桿', body: () => `
        <p>拖動滑桿，看最靠車頭的第 1 缸。活塞只會上下走，下面的<b>連桿</b>（connecting rod）把力交給偏在一邊的<b>曲柄銷</b>（crankpin），曲軸就被推著轉。</p>
        <p>活塞走到最高和最低點時，力正對著軸心，推得再大力也轉不動。曲柄銷轉到側面，力臂才長起來，最長約 47 mm，比曲柄半徑 45 mm 多一點。連桿長 150 mm 是估計值。</p>${link('1.4', '連桿與曲軸')}
        ${scrub()}${cv('es-cv', 140, '有效力臂隨曲軸角變化')}${res([['es-r1', '曲柄轉過上死點'], ['es-r2', '有效力臂']])}`,
        labels: () => L_([['連桿', at('rod', 0)], ['曲柄銷與曲柄臂', at('cw', 0)], ['活塞', at('piston', 0)]]) },
      { s: '曲軸', t: '曲軸、主軸承與平衡重', shot: [[-0.4, -0.2, 10.6], [-4.2, -2.35, 0]], hl: 'p:crank:曲柄臂與平衡重', body: () => `
        <p>四個曲柄做成同一根<b>曲軸</b>（crankshaft），架在 5 道主軸承上，後端接飛輪，前端接正時齒輪。1、4 缸的活塞同上同下，2、3 缸和它們差半圈。</p>
        <p>曲柄銷偏在一邊，轉起來會往外甩，所以曲柄臂的另一頭多長出一塊<b>平衡重</b>（counterweight）來抵銷。按「拿掉平衡重」，再把轉速往上拉，看主軸承多扛了多少。</p>${link('4.1', '平衡重')}
        ${seg('es-cw', [['1', '有平衡重'], ['0', '拿掉平衡重']], es.cw ? '1' : '0')}${ctl('es-rpm', '引擎轉速', ENG.idle, ENG.rated, 10)}
        ${cv('es-cv', 130, '主軸承負荷與轉速')}${res([['es-r1', '每個曲柄的離心力（估計值）'], ['es-r2', '主軸承負荷（估計值）']])}`,
        labels: () => L_([['平衡重', es.cw && off(at('cw', 0), -0.45, -0.05)], ['主軸承蓋', off(at('main', 2), 0, -0.25)], ['主軸頸', off(at('main', 3), 0, 0.42)], ['飛輪', at('fly')]]) },
      { s: '活塞', t: '活塞、活塞環與行程', shot: [[-2.6, -0.3, 7.4], [-3.75, -1.3, 0.1]], hl: 'p:crank:活塞環（壓縮環）', body: () => `
        <p>活塞從最高點走到最低點是 90 mm，這段距離叫<b>行程</b>（stroke），汽缸的直徑是 82 mm（推測，同系列 312R）。拖動滑桿，它在兩端會停下來換方向，中段跑得最快。</p>
        <p>側面有三道環。上面兩道壓縮環擋住高壓氣體，最下面那道<b>油環</b>（oil ring）把缸壁上多餘的機油刮回油底殼。</p>${link('1.3', '活塞環')}
        ${scrub()}${cv('es-cv', 140, '活塞位置與速度')}${res([['es-r1', '活塞離上死點'], ['es-r2', '活塞速度（目前轉速）']])}`,
        labels: () => L_([['壓縮環', off(at('ring', 0), 0.1, 0)], ['活塞', off(at('piston', 1), 0, -0.15)], ['活塞銷', off(at('pin', 2), 0, 0)], ['連桿', off(at('rod', 0), 0.05, -0.3)]]) },
      { s: '四行程', t: '四行程循環', shot: [[-0.9, 0.7, 10.2], [-3.9, -1.2, 0]], hl: null, body: () => `
        <p>四個汽缸同時在做不同的事。淺藍色在吸氣，深藍色在壓縮，橘色是燃燒後往下推，灰色在排氣。每一缸都照這個順序走，曲軸轉兩圈做完一次，叫<b>四行程循環</b>（four-stroke cycle）。</p>
        <p>下面的 p–V 圖只看第 1 缸，直的是壓力，橫的是容積。拖動滑桿，圓點會沿著線繞一圈。壓力是照這顆引擎的缸徑、行程和負載算出來的估計值。</p>${link('2.2', '四行程循環')}
        ${scrub()}${cv('es-cv', 170, '第 1 缸 p–V 圖')}${res([['es-r1', '第 1 缸行程'], ['es-r2', '汽缸壓力（估計值）']])}`,
        labels: () => L_([['進氣門', off(at('valve', 0, 'in'), 0.1, 0.25)], ['排氣門', off(at('valve', 1, 'ex'), 0, 0.25)], ['第 1 缸', off(at('piston', 0), 0.1, -0.2)]]) },
      { s: '壓縮比', t: '壓縮比', park: 0, shot: [[-2.7, 0.0, 4.9], [-3.4, -0.5, 0.15]], hl: null, body: () => `
        <p>柴油引擎沒有火星塞。活塞把空氣壓到只剩 21 分之 1，溫度升到約 600 °C，柴油噴進去自己就會燒起來。這個 21 叫<b>壓縮比</b>（compression ratio），和溫度一樣都是估計值。</p>${link('3.1', '壓縮比')}
        <p>3D 的第 1 缸停在上死點。把滑桿往左拉，活塞頂上的空間變大，圖上的壓縮線跟著變低，虛線是原本的 21。拉到 13 左右，空氣已經不夠熱，冷車可能發不動。</p>
        ${ctl('l-cr', '壓縮比', 12, 24, 0.5)}${cv('es-cv', 170, '燃燒室與 p–V 圖')}${res([['es-r1', '壓縮終點壓力（估計值）'], ['es-r2', '壓縮終點溫度（估計值）']])}
        <p class="small muted">這顆引擎推測是預燃室式，燃燒室的容積大部分在缸頭裡面。3D 把那部分也換算成活塞頂上的高度來畫。</p>`,
        labels: () => L_([['燃燒室', at('piston', 0) && [at('piston', 0)[0], -0.6, 0.3]], ['預燃室', at('pre', 0)], ['噴油嘴', at('inj', 0)], ['汽缸墊', at('gasket')]]) },
      { s: '多缸', t: '四缸與點火順序', shot: [[-2.0, 0.6, 10.2], [-4.1, -1.2, 0]], hl: null, body: () => `
        <p>按「只看第 1 缸」，扭矩線只有一個高峰，後面要等一圈半才有下一次。換成「四缸合計」，四缸照 <b>1-3-4-2</b> 的順序輪流點火，每半圈就有一缸出力。</p>${link('4.2', '多缸')}
        <p>再把負載往下拉。柴油噴得少，3D 汽缸裡的橘色變淡，平均扭矩也跟著降。</p>
        ${seg('es-ncyl', [['1', '只看第 1 缸'], ['4', '四缸合計']], es.ncyl)}${ctl('l-load', '負載（油門踩多深）', 0, 100, 5)}
        <table class="steps es-tbl" id="t-cyl"></table>${cv('es-cv', 150, '曲軸扭矩隨曲軸角變化')}${res([['es-r1', '平均扭矩'], ['es-r2', '功率']])}`,
        labels: () => L_([0, 1, 2, 3].map(i => [`第 ${i + 1} 缸`, at('piston', i) && [at('piston', i)[0], at('piston', i)[1] + 0.25, 0.3]])) },
    ],
    2: [
      { s: '氣門', t: '氣門與氣門彈簧', shot: [[-0.6, 1.0, 6.4], [-3.6, -0.45, 0.05]], hl: 'p:head:氣門彈簧', body: () => `
        <p>每一缸有兩支<b>氣門</b>（valve），藍色的進氣，棕色的排氣，四缸共 8 支。拖動滑桿，看它們什麼時候往下打開。</p>
        <p>關上的時候，氣門的錐面緊緊貼住缸頭，氣體才不會漏。把它拉回去的是黃色的<b>氣門彈簧</b>（valve spring），全開時會被壓短約 10 mm（估計值）。</p>${link('2.1', '氣門與換氣')}
        ${scrub()}${cv('es-cv', 130, '進排氣門升程')}${res([['es-r1', '第 1 缸進氣門升程'], ['es-r2', '進氣門彈簧長度（估計值）']])}`,
        labels: () => L_([['進氣門', at('valve', 0, 'in')], ['排氣門', at('valve', 0, 'ex')], ['氣門彈簧', at('spring', 0, 'in')], ['搖臂', at('rocker', 0, 'in')]]) },
      { s: '凸輪', t: '凸輪、挺桿、推桿與搖臂', iso: ['valve'], noSpring: true, shot: [[0.8, 0.6, 6.2], [-3.3, -0.95, -0.35]], hl: 'p:head:推桿', body: () => `
        <p>從最下面的軸往上看。<b>凸輪</b>（cam lobe）的凸起轉上來，先頂起挺桿和黃色的<b>推桿</b>（pushrod），推桿再把搖臂的一頭往上推，另一頭就把氣門壓下去。凸起轉過去以後，彈簧把整串零件推回原位。</p>${link('2.3', '凸輪軸')}
        <p>搖臂兩頭不一樣長，推桿走 6.7 mm，氣門會開 10 mm，放大約 1.5 倍（估計值）。</p><p class="small muted">第 1 缸的彈簧先拿掉了，氣門桿才看得到。</p>
        ${scrub()}${cv('es-cv', 150, '凸輪輪廓與升程')}${res([['es-r1', '推桿升程'], ['es-r2', '氣門升程']])}`,
        labels: () => L_([['凸輪', at('cam')], ['挺桿', at('tappet', 2, 'in')], ['推桿', at('push', 1, 'in')], ['搖臂', at('rocker', 1, 'in')], ['氣門', off(at('valve', 0, 'in'), 0, 0.05)]]) },
      { s: '正時', t: '正時齒輪', iso: ['engine', 'valve'], park: 300, shot: [[5.75, 0.55, 7.7], [-2.35, -1.95, -0.3]], hl: null, body: () => `
        <p>引擎前端有兩個咬在一起的<b>正時齒輪</b>（timing gear）。小的在曲軸上，20 齒，大的在凸輪軸上，40 齒（估計值）。曲軸轉兩圈，凸輪軸轉一圈，剛好是一次四行程。</p>
        <p>修引擎的時候如果裝錯一齒，氣門開關的時間就差了 18°。從「早1」開始往左按，圖上氣門和活塞的線會愈靠愈近，最後撞在一起。</p>
        ${seg('es-shift', [[-3, '早3'], [-2, '早2'], [-1, '早1'], [0, '正確'], [1, '晚1'], [2, '晚2'], [3, '晚3']], es.shift)}
        ${scrub()}${cv('es-cv', 150, '上死點附近：活塞與氣門的距離')}${res([['es-r1', '進氣門開啟'], ['es-r2', '氣門與活塞最小距離（估計值）']])}`,
        labels: () => L_([['曲軸正時齒輪（20 齒）', at('gearC')], ['凸輪軸正時齒輪（40 齒）', at('gearK')]]) },
      { s: '正時圖', t: '氣門正時與有效壓縮比', iso: ['valve'], shot: [[-2.2, -0.5, -8.4], [-3.5, -1.0, -0.5]], hl: null, body: () => `
        <p>現在換到引擎左側，正對凸輪軸。氣體進出汽缸都要時間，所以活塞過了下死點，進氣門才關（IVC），排氣門則是還沒到下死點就先開（EVO）。</p>
        <p>拖動 IVC，進氣凸輪的凸起會變寬或變窄。關得晚，一部分空氣又被活塞推出去，留下來壓縮的變少，<b>有效壓縮比</b>就降低，冷車更難發動。</p>${link('2.4', '氣門正時')}
        ${ctl('l-ivc', '進氣門關閉 IVC', 10, 80, 1)}${ctl('l-evo', '排氣門開啟 EVO', 20, 80, 1)}${cv('es-cv', 190, '氣門正時圖')}${res([['es-r1', '有效壓縮比'], ['es-r2', '氣門重疊']])}`,
        labels: () => L_([['進氣凸輪', off(at('tappet', 0, 'in'), 0, -0.42)], ['排氣凸輪', off(at('tappet', 1, 'ex'), 0, -0.42)], ['推桿', off(at('push', 0, 'in'), 0, 0.15)]]) },
    ],
  };
  if (host.fuel) SUBS[3] = host.fuel.subs({ scrub, cv, res, ctl, seg, link });   // 2.3 跟著柴油走（tr-fuel.js）
  const cur = step => { const L = SUBS[step]; return L ? L[Math.max(0, Math.min(L.length - 1, es.sub[step]))] : null; };

  // ---------- HTML ----------
  function bodyHTML(step) { const s = cur(step), L = SUBS[step], k = es.sub[step];
    return `<h4 class="es-h">${k + 1}. ${s.t}</h4>${s.body()}`; }
  function html(step) {
    const L = SUBS[step]; if (!L) return '';
    const k = es.sub[step];
    return `<div class="es" data-es="${step}"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((s, i) => `<button type="button" role="tab" data-es-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="es-body">${bodyHTML(step)}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-es-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span id="es-pos">${k + 1} / ${L.length}</span><button type="button" class="tool-btn primary" data-es-go="1" ${k < L.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function refreshBody(step) {
    const b = q('es-body'); if (!b) return;
    b.innerHTML = bodyHTML(step);
    const L = SUBS[step], k = es.sub[step], box = b.closest('.es');
    box.querySelectorAll('[data-es-sub]').forEach(x => { const on = +x.dataset.esSub === k; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
    box.querySelector('[data-es-go="-1"]').disabled = !k; box.querySelector('[data-es-go="1"]').disabled = k >= L.length - 1; put('es-pos', `${k + 1} / ${L.length}`);
  }
  // ---------- 進入、離開 ----------
  function pause(on) {
    if (on) { if (ts.sf > 0) es.sf0 = ts.sf; ts.sf = 0; } else { ts.sf = es.sf0 || 0.02; es.sf0 = null; }
    host.syncSf();
  }
  function enter(step, fly) {
    const s = cur(step); if (!s) return;
    es.cur = step;
    if (step === 2 && LAB.cr !== ENG.cr) LAB.cr = ENG.cr;   // 2.1 調過的壓縮比不帶進 2.2：氣門與活塞的距離照本機的 21 算
    host.setIso(s.iso || null);
    const de = host.de(); if (de) { de.P.shift = step === 2 && es.sub[2] === 2 ? es.shift * 18 : 0; de.setCW && de.setCW(step === 1 && es.sub[1] === 1 ? es.cw : true); de.hideSpring && de.hideSpring(!!s.noSpring); }
    if (host.fuel) host.fuel.show(step === 3 ? es.sub[3] : -1);
    if (s.park != null) { pause(true); host.setTheta(s.park); }
    host.focus();
    host.hl(s.hl || null);
    if (fly) host.fly(s.shot);
    host.markDirty();
  }
  function leave() {
    if (es.cur == null) return; es.cur = null; if (host.fuel) host.fuel.show(-1);
    const de = host.de(); if (de) { de.P.shift = 0; de.setCW && de.setCW(true); de.hideSpring && de.hideSpring(false); }
    host.hl(null); if (es.sf0 != null && ts.sf === 0) pause(false);
  }
  function goSub(step, k) {
    const L = SUBS[step]; k = Math.max(0, Math.min(L.length - 1, k)); if (k === es.sub[step]) return;
    const prevPark = cur(step).park != null;
    es.sub[step] = k; refreshBody(step);
    if (prevPark && cur(step).park == null && es.sf0 != null) pause(false);   // 離開停在固定角度的小步：恢復播放
    enter(step, true);
  }
  // ---------- 事件（委派在說明欄上） ----------
  host.info.addEventListener('click', e => {
    const t = e.target.closest('[data-es-sub],[data-es-go],#es-play,#es-cw [data-v],#es-ncyl [data-v],#es-shift [data-v]'); if (!t || es.cur == null) return;
    const step = es.cur;
    if (t.dataset.esSub != null) goSub(step, +t.dataset.esSub);
    else if (t.dataset.esGo != null) goSub(step, es.sub[step] + +t.dataset.esGo);
    else if (t.id === 'es-play') pause(ts.sf > 0);
    else { const g = t.closest('.seg'); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === t));
      if (g.id === 'es-cw') { es.cw = t.dataset.v === '1'; const de = host.de(); if (de && de.setCW) de.setCW(es.cw); }
      if (g.id === 'es-ncyl') es.ncyl = +t.dataset.v;
      if (g.id === 'es-shift') { es.shift = +t.dataset.v; const de = host.de(); if (de) de.P.shift = es.shift * 18; }
      host.markDirty(); }
  });
  host.info.addEventListener('input', e => {
    if (es.cur == null) return;
    if (e.target.id === 'es-th') { if (ts.sf > 0) pause(true); host.setTheta(+e.target.value); host.markDirty(); }
    if (e.target.id === 'es-rpm') { host.setThr(+e.target.value); }
  });

  // ---------- 每幀更新（tractor-lab.js updLab 呼叫） ----------
  function update(step) {
    const s = cur(step); if (!s || es.cur !== step) return;
    const th = ((ts.theta % 720) + 720) % 720, ψ = th, de = host.de();
    const sl = q('es-th'); if (sl) { if (ts.sf > 0 || document.activeElement !== sl) sl.value = Math.round(th); put('o-es-th', `${fmt(th)}°（${TXT[stroke(ψ)]}）`); }
    const pb = q('es-play'); if (pb) { const t = ts.sf > 0 ? '❚❚ 暫停' : '▶ 播放'; if (pb.textContent !== t) pb.textContent = t; pb.setAttribute('aria-pressed', String(ts.sf > 0)); }
    const rs = q('es-rpm'); if (rs) { if (document.activeElement !== rs) rs.value = ts.target; put('o-es-rpm', fmt(ts.target) + ' rpm'); }
    const n = Math.max(ENG.idle, ts.rpm || 0), w = n * TAU / 60;
    if (step === 3) { host.fuel.update(es.sub[3], { prep, plot, range, axisDeg, dot }); return; }
    const key = step + ':' + es.sub[step];
    switch (key) {
      case '1:0': { const φ = (ψ % 360) * D2R, arm = armOf(φ) * 1000;
        put('es-r1', `${fmt(ψ % 360)}°`); put('es-r2', `${fmt(Math.abs(arm), 1)} mm${Math.abs(arm) < 3 ? '（死點：推不動）' : ''}`);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 8, X = a => L + a / 360 * (W - 2 * L), Y = v => h - 22 - v / 50 * (h - 40);
        g.strokeStyle = p.line; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(W - L, Y(0)); g.stroke();
        plot(g, range(0, 360, 2), a => Math.max(0, armOf(a * D2R) * 1000), X, Y, '#3f63c9'); plot(g, range(180, 360, 2), a => Math.max(0, -armOf(a * D2R) * 1000), X, Y, '#9aa1a9', 1.4);
        g.fillStyle = muted; g.fillText('有效力臂（mm）：活塞往下推時（藍）／往上走時（灰）', L, 12); axisDeg(g, X, Y(0), muted, 360);
        dot(g, X(ψ % 360), Y(Math.abs(armOf(φ) * 1000)), '#d9480f'); break; }
      case '1:1': { const Fc = ROT_M * Rr * w * w, Fb = es.cw ? Fc * (1 - CW_K) + 0.12 * Fc : Fc;
        put('es-r1', `${fmt(Fc / 1000, 2)} kN（${fmt(n)} rpm）`); put('es-r2', es.cw ? `約 ${fmt(Fb / 1000, 2)} kN：平衡重抵銷大部分` : `${fmt(Fb / 1000, 2)} kN：全部壓在主軸承上`, !es.cw);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 34, X = r => L + (r - 0) / ENG.rated * (W - L - 8), Fm = ROT_M * Rr * (ENG.rated * TAU / 60) ** 2, Y = f => h - 22 - f / Fm * (h - 40);
        g.strokeStyle = p.line; g.beginPath(); g.moveTo(L, 8); g.lineTo(L, Y(0)); g.lineTo(W - 8, Y(0)); g.stroke();
        const rr = range(0, ENG.rated, 25), F = r => ROT_M * Rr * (r * TAU / 60) ** 2;
        plot(g, rr, F, X, Y, '#d9480f'); plot(g, rr, r => F(r) * 0.12, X, Y, '#3d9a5f');
        g.fillStyle = muted; g.fillText('主軸承負荷（kN）', L + 4, 12); g.fillStyle = '#d9480f'; g.fillText('拿掉平衡重', X(ENG.rated * 0.55), Y(F(ENG.rated * 0.6)) - 4); g.fillStyle = '#3d9a5f'; g.fillText('有平衡重', X(ENG.rated * 0.72), Y(F(ENG.rated * 0.72) * 0.12) - 6);
        g.fillStyle = muted; g.fillText('0', L - 10, Y(0) + 4); g.fillText(fmt(Fm / 1000, 1), 2, 16); g.fillText('轉速（rpm）', W - 70, h - 6); g.fillText(fmt(ENG.rated), X(ENG.rated) - 30, Y(0) + 14);
        dot(g, X(n), Y(es.cw ? F(n) * 0.12 : F(n)), es.cw ? '#3d9a5f' : '#d9480f'); break; }
      case '1:2': { const φ = (ψ % 360) * D2R, x = (Rr + Lr - sOf(φ)) * 1000, v = armOf(φ) * w;
        put('es-r1', `${fmt(x, 1)} mm（行程 90 mm）`); put('es-r2', `${fmt(Math.abs(v), 1)} m/s ${v > 0.05 ? '往下' : v < -0.05 ? '往上' : ''}（平均 ${fmt(2 * Sst * n / 60, 1)} m/s）`);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 8, X = a => L + a / 360 * (W - 2 * L), Y = mm => 18 + mm / 90 * (h - 42);
        g.fillStyle = muted; g.fillText('活塞離上死點（mm，往下為正）', L, 12);
        plot(g, range(0, 360, 2), a => (Rr + Lr - sOf(a * D2R)) * 1000, X, Y, '#d9480f');
        const Yv = v2 => (h - 42) / 2 + 18 - v2 / 4.2 * ((h - 42) / 2); g.setLineDash([4, 3]); plot(g, range(0, 360, 2), a => armOf(a * D2R) * 1000, X, mm => Yv(mm / 45 * 4.2 * 0.85), '#3f63c9', 1.4); g.setLineDash([]);
        g.fillStyle = '#3f63c9'; g.fillText('虛線：速度', W - 70, 12); axisDeg(g, X, h - 22, muted, 360);
        dot(g, X(ψ % 360), Y(x), '#d9480f'); break; }
      case '1:3': { const c = getCycle(); put('es-r1', TXT[stroke(ψ)], false); put('es-r2', `${fmt(c.p(ψ), 1)} bar`);
        const p = prep('es-cv'); if (!p) break; drawPV(p, c, ψ); break; }
      case '1:4': { const p2 = Math.pow(LAB.cr, 1.35), T2 = 300 * Math.pow(LAB.cr, 0.35) - 273;
        put('es-r1', `${fmt(p2, 0)} bar`); put('es-r2', `${fmt(T2)} °C${T2 < 480 ? '（偏低：冷車可能發不動）' : ''}`, T2 < 480);
        const p = prep('es-cv'); if (!p) break; const c = getCycle(), { g, h, muted } = p, cw = 74;
        // 左：第 1 缸上死點的示意剖面（燃燒室高度依壓縮比，放大顯示）
        const hc = 90 / (LAB.cr - 1), sc = 4.2, x0 = 10, top = 22, bw = 52;
        g.fillStyle = '#b7bcc2'; g.fillRect(x0, top - 10, bw + 12, 10); g.fillStyle = '#74c0fc66'; g.fillRect(x0 + 6, top, bw, hc * sc);
        g.fillStyle = '#d9dde2'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.fillRect(x0 + 6, top + hc * sc, bw, 40); g.strokeRect(x0 + 6, top + hc * sc, bw, 40);
        g.fillStyle = '#4a4f56'; [8, 14, 20].forEach(d => g.fillRect(x0 + 6, top + hc * sc + d * 0.9, bw, 2));
        g.strokeStyle = '#1c2a3a'; g.beginPath(); g.moveTo(x0 + 4, top); g.lineTo(x0 + 4, h - 20); g.moveTo(x0 + bw + 8, top); g.lineTo(x0 + bw + 8, h - 20); g.stroke();
        g.fillStyle = muted; g.fillText(`${fmt(hc, 1)} mm`, x0 + 10, top + hc * sc / 2 + 4); g.fillText('上死點（放大）', x0 - 2, h - 6);
        drawPV(p, c, null, LAB.cr !== 21 ? cycle(21, 0.5) : null, cw); break; }
      case '1:5': { const c = getCycle(), T = host.Tfull(n) * LAB.load / 100, P = T * w;
        put('es-r1', `${fmt(T)} N·m（全負載 ${fmt(host.Tfull(n))}）`); put('es-r2', `${fmt(P / 1000, 1)} kW（${fmt(P / 745.7)} hp）`);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 36, X = a => L + a / 720 * (W - L - 8);
        const tot = a => es.ncyl === 1 ? torque1(c, a) : [0, 1, 2, 3].reduce((s, i) => s + torque1(c, ((a - [0, 540, 180, 360][i]) % 720 + 720) % 720), 0);
        const xs = range(0, 720, 2), vals = xs.map(tot), mx = Math.max(200, ...vals), mn = Math.min(-100, ...vals), Y = v => 16 + (mx - v) / (mx - mn) * (h - 40);
        strokeBands(g, X, 16, h - 24, muted, es.ncyl === 1);
        g.strokeStyle = p.line; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(W - 8, Y(0)); g.stroke();
        plot(g, xs, tot, X, Y, '#d9480f');
        const mean = vals.reduce((s, v) => s + v, 0) / vals.length; g.setLineDash([4, 3]); g.strokeStyle = '#3d9a5f'; g.beginPath(); g.moveTo(L, Y(mean)); g.lineTo(W - 8, Y(mean)); g.stroke(); g.setLineDash([]);
        g.fillStyle = muted; g.fillText(fmt(mx), 2, Y(mx) + 4); g.fillText('0', L - 12, Y(0) + 4); g.fillText(fmt(mn), 2, Y(mn) + 4);
        g.fillStyle = '#3d9a5f'; g.fillText(`平均 ${fmt(mean)} N·m（指示扭矩，估計值）`, L + 4, Math.max(26, Y(mean) - 5));
        g.fillStyle = muted; g.fillText('曲軸扭矩（N·m，只算氣體壓力）', L + 4, h - 8);
        dot(g, X(ψ), Y(tot(ψ)), '#d9480f'); break; }
      case '2:0': { const l = de ? de.lift(ψ, 'in') : 0, d = de ? de.dims : null;
        put('es-r1', `${fmt(l * 10, 1)} mm（最大 10）`); put('es-r2', d ? `${fmt((d.RET_Y - d.SEAT_Y) / d.u(1) - l * 10, 1)} mm（關閉時 ${fmt((d.RET_Y - d.SEAT_Y) / d.u(1), 1)}）` : '—');
        const p = prep('es-cv'); if (!p || !de) break; const { g, w: W, h, muted } = p, L = 8, X = a => L + a / 720 * (W - 2 * L), Y = v => h - 22 - v * (h - 40);
        strokeBands(g, X, 6, h - 22, muted);
        plot(g, range(0, 720, 3), a => de.lift(a, 'ex'), X, Y, '#a0714d'); plot(g, range(0, 720, 3), a => de.lift(a, 'in'), X, Y, '#4dabf7');
        g.fillStyle = '#a0714d'; g.fillText('排氣門', X(225), Y(1) + 26); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(405), Y(1) + 26); axisDeg(g, X, h - 22, muted);
        dot(g, X(ψ), Y(de.lift(ψ, 'in')), '#4dabf7'); dot(g, X(ψ), Y(de.lift(ψ, 'ex')), '#a0714d', 3.5); break; }
      case '2:1': { const l = de ? de.lift(ψ, 'in') : 0; put('es-r1', `${fmt(l * 10 / 1.5, 1)} mm`); put('es-r2', `${fmt(l * 10, 1)} mm`);
        const p = prep('es-cv'); if (!p || !de) break; const { g, w: W, h, muted } = p;
        // 左：第 1 缸進氣凸輪（凸輪軸反轉、半速；升程放大 3 倍）；右：氣門升程曲線
        const cx = 62, cy = h / 2 + 4, rb = 34, k = 3 * rb / 16 / 1.5, ang = -ψ / 2 * D2R, D = 180 + VT.ivo + VT.ivc, pk = (360 - VT.ivo + 540 + VT.ivc) / 2 + de.P.shift;
        g.fillStyle = '#8d96a3'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.beginPath();
        for (let j = 0; j <= 120; j++) { const b = j / 120 * 360 - 180, lf = Math.abs(2 * b) < D / 2 ? Math.cos(Math.PI * 2 * b / D) ** 2 : 0, r = rb + 6.7 * k * lf, a = (b + pk / 2) * D2R + ang;
          const x = cx + r * Math.sin(a), y = cy - r * Math.cos(a); j ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1c2a3a'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
        const tl = 6.7 * k * l; g.fillStyle = '#c3c9d1'; g.fillRect(cx - 9, cy - rb - tl - 26, 18, 26); g.strokeRect(cx - 9, cy - rb - tl - 26, 18, 26);
        g.fillStyle = muted; g.fillText('凸輪與挺桿', 8, 12); g.fillText('（升程放大 3 倍）', 8, h - 6);
        const L = 130, X = a => L + a / 720 * (W - L - 8), Y = v => h - 22 - v * (h - 44);
        plot(g, range(0, 720, 3), a => de.lift(a, 'in'), X, Y, '#4dabf7'); g.strokeStyle = p.line; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(W - 8, Y(0)); g.stroke();
        g.fillStyle = muted; g.fillText('第 1 缸進氣門升程', L, 12); axisDeg(g, X, h - 22, muted); dot(g, X(ψ), Y(l), '#4dabf7'); break; }
      case '2:2': { const d = de ? de.dims : null; if (!de) break;
        const gap = a => 90 / (LAB.cr - 1) + (Rr + Lr - sOf(a * D2R)) * 1000, prot = (a, k) => de.lift(a, k) * 10;
        let mind = 99, at0 = 0; for (let a = 0; a < 720; a += 1) for (const k of ['in', 'ex']) { const v = gap(a) - prot(a, k); if (v < mind) { mind = v; at0 = a; } }
        const ivo = VT.ivo - es.shift * 18;
        put('es-r1', ivo >= 0 ? `上死點前 ${fmt(ivo)}°` : `上死點後 ${fmt(-ivo)}°`); put('es-r2', mind < 0 ? `會相撞（差 ${fmt(-mind, 1)} mm）` : `${fmt(mind, 1)} mm`, mind < 0.8);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 30, a0 = 270, a1 = 450, X = a => L + (a - a0) / (a1 - a0) * (W - L - 8), Y = mm => 14 + mm / 16 * (h - 38);
        g.fillStyle = muted; g.fillText('離缸體頂面往下（mm）', L + 4, 11);
        g.fillStyle = '#d9dde244'; g.beginPath(); g.moveTo(X(a0), h - 24); range(a0, a1, 2).forEach(a => g.lineTo(X(a), Y(gap(a)))); g.lineTo(X(a1), h - 24); g.closePath(); g.fill();
        plot(g, range(a0, a1, 2), gap, X, Y, '#1c2a3a', 1.6); plot(g, range(a0, a1, 2), a => prot(a, 'in'), X, Y, '#4dabf7'); plot(g, range(a0, a1, 2), a => prot(a, 'ex'), X, Y, '#a0714d');
        g.fillStyle = '#1c2a3a'; g.fillText('活塞頂', X(a1) - 40, Y(gap(a1)) - 4); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(410), Y(prot(410, 'in')) + 12); g.fillStyle = '#a0714d'; g.fillText('排氣門', X(282), Y(prot(282, 'ex')) + 12);
        g.fillStyle = muted; g.fillRect(X(360), h - 24, 1, 4); g.fillText('上死點（排氣→進氣）', X(360) - 50, h - 8); g.fillText('0', L - 10, Y(0) + 4); g.fillText('16', L - 16, Y(16) + 4);
        if (mind < 0) { g.fillStyle = '#e03131'; g.beginPath(); g.arc(X(Math.max(a0, Math.min(a1, at0))), Y(gap(at0)), 7, 0, 7); g.fill(); g.fillStyle = '#e03131'; g.fillText('相撞', X(Math.max(a0, Math.min(a1, at0))) + 9, Y(gap(at0)) + 4); }
        if (ψ >= a0 && ψ <= a1) dot(g, X(ψ), Y(gap(ψ)), '#d9480f');
        break; }
      case '2:3': { const Vc = Sst / (ENG.cr - 1), reff = (Vc + Rr + Lr - sOf((180 + LAB.ivc) * D2R)) / Vc;
        put('es-r1', `${fmt(reff, 1)}（幾何 ${ENG.cr}）`, reff < 16); put('es-r2', `${VT.ivo + VT.evc}°（進氣門開啟 ${VT.ivo + 180 + LAB.ivc}°）`);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted, ink } = p, r = Math.min(h / 2 - 22, 76), cx = r + 62, cy = h / 2 + 2;
        const P = (deg, rr) => [cx + rr * Math.sin(deg * D2R), cy - rr * Math.cos(deg * D2R)];   // 0° = 上死點在上方，順時針
        const arc = (d0, d1, rr, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, rr, (d0 - 90) * D2R, (d1 - 90) * D2R); g.stroke(); };
        g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r + 10, 0, 7); g.stroke();
        arc(-VT.ivo, 180 + LAB.ivc, r, '#4dabf7', 9); arc(180 - LAB.evo, 360 + VT.evc, r - 14, '#a0714d', 9);
        g.fillStyle = ink; g.fillText('上死點', cx - 16, cy - r - 14); g.fillText('下死點', cx - 16, cy + r + 24);
        g.fillStyle = '#4dabf7'; const a = P(-VT.ivo, r + 22); g.fillText(`IVO ${VT.ivo}°`, a[0] - 44, a[1]); const b = P(180 + LAB.ivc, r + 22); g.fillText(`IVC ${LAB.ivc}°`, b[0] - 40, b[1] + 6);
        g.fillStyle = '#a0714d'; const c2 = P(180 - LAB.evo, r + 20); g.fillText(`EVO ${LAB.evo}°`, c2[0] + 2, c2[1] + 6); const d2 = P(VT.evc, r + 20); g.fillText(`EVC ${VT.evc}°`, d2[0] + 4, d2[1]);
        const m = P(ψ % 360, r + 10); g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(...m); g.stroke(); dot(g, m[0], m[1], '#d9480f');
        g.fillStyle = muted; const tx = Math.min(W - 120, cx + r + 40); g.fillText('外圈藍：進氣門開', tx, 20); g.fillText('內圈褐：排氣門開', tx, 36); g.fillText('紅針：第 1 缸曲軸', tx, 52); g.fillText(`（${TXT[stroke(ψ)]}行程）`, tx, 68);
        break; }
    }
    // 進階框裡的公式（依目前數值）
    const Vs1 = Vs * 1e6, Vc1 = Vs1 / (LAB.cr - 1);
    put('c-pis', `第 1 缸 φ = ${fmt(ψ % 360)}°：s = <b>${fmt(sOf((ψ % 360) * D2R) * 1000, 1)} mm</b>`);
    put('c-cr', `V<sub>c</sub> = ${fmt(Vs1)} ÷ (${fmt(LAB.cr, 1)} − 1) = <b>${fmt(Vc1, 1)} cc</b>；p₂ = 1 × ${fmt(LAB.cr, 1)}<sup>1.35</sup> = <b>${fmt(Math.pow(LAB.cr, 1.35), 0)} bar</b>`);
    { const Vc = Sst / (ENG.cr - 1), reff = (Vc + Rr + Lr - sOf((180 + LAB.ivc) * D2R)) / Vc; put('c-reff', `IVC = 下死點後 ${LAB.ivc}°（曲柄角 ${180 + LAB.ivc}°）→ r<sub>eff</sub> = <b>${fmt(reff, 1)}</b>`); }
  }
  function labels(step) { const s = cur(step); return s && (step === 3 || host.de()) ? s.labels() : []; }
  return { html, enter, leave, update, labels, shot: step => (cur(step) || {}).shot, get cur() { return es.cur; }, subs: SUBS, state: es };
}
