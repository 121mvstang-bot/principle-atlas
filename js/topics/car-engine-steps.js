// 原理圖鑑｜汽車 2.1 V12 引擎本體、2.2 DOHC 配氣：一步一步把 V12 組起來（12/11 使用者要求，和曳引機 engine-steps.js 同一套做法，
// 參考 Bartosz Ciechanowski「Internal Combustion Engine」的教學順序：一缸 → 曲軸 → 兩排 60° V → 點火順序與重疊做功 → 壓縮比與負載；
// 凸輪直接推氣門 → 正時鏈 → 氣門重疊與正時圖）。
// 每一小步都有一個會改 3D 的操作（曲軸角拖桿、只看曲軸、一排／兩排、看幾缸的氣體、壓縮比、負載、正時鏈錯齒、IVC／EVO／氣門重疊）和一張即時重畫的小圖；
// 結果卡只顯示數值，公式放在各節的「進階」框。3D 用 car-engine.js 的 V12 教學模型（不另建精細模型）：本模組在 poseV12 之後隱藏汽缸、移動活塞或改氣門。
// host：car-lab.js 提供（見 CES = createCarEngineSteps(...)）
const css = `
.es-sub{margin:2px 0 10px}.es-sub button{font-size:12.5px;padding:6px 2px;line-height:1.25}
.es-h{margin:4px 0 6px;font-size:15px}.es-body p{margin:0 0 8px}
.es-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}.es-nav span{font-size:12px;color:var(--muted)}
.es-body canvas.anim{width:100%;display:block;margin:6px 0 8px}
.es-play{min-width:5.5em}
`;
if (!document.getElementById('es-css')) { const s = document.createElement('style'); s.id = 'es-css'; s.textContent = css; document.head.appendChild(s); }

const D2R = Math.PI / 180, TAU = Math.PI * 2;
// 真實尺寸（m）：LP400，82 × 62 mm（lambocars）；連桿 150 mm（估計值）
const B = 0.082, Sst = 0.062, Rr = Sst / 2, Lr = 0.150, A = Math.PI / 4 * B * B, Vs = A * Sst;
const sOf = φ => Rr * Math.cos(φ) + Math.sqrt(Lr * Lr - (Rr * Math.sin(φ)) ** 2);
const armOf = φ => Rr * Math.sin(φ) * (1 + Rr * Math.cos(φ) / Math.sqrt(Lr * Lr - (Rr * Math.sin(φ)) ** 2));
const COL = { pow: '#ff6b35', ex: '#9aa1a9', in: '#74c0fc', comp: '#4c6ef5' }, TXT = { pow: '動力', ex: '排氣', in: '進氣', comp: '壓縮' };
const stroke = ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp';
const MAG = 5;           // 2.1 第 5 小步：3D 燃燒室高度放大倍數
const TOOTH = 18;        // 正時鏈錯一齒的曲軸角（凸輪軸鏈輪 40 齒，估計值：360° ÷ 40 × 2）
const FRIC = 30;         // 摩擦扭矩 N·m（估計值）
const N = 12;

export function createCarEngineSteps(host) {
  const { fmt, put, q, cs, LAB, EN, E, E2C } = host;
  const { VT, CYLS, ENG } = EN;
  const c1 = CYLS[0];
  const st = { sub: { 1: 0, 2: 0 }, cur: null, key: '', sf0: null, crankOnly: true, bank: '12', ncyl: '12', shift: 0, ovl: VT.ivo, hidden: false };
  const OVL0 = { ivo: VT.ivo, evc: VT.evc };

  // ---------- 汽油引擎的簡化 p–V 循環（定容燃燒；估計值）----------
  // 進氣壓力 p₁ = 0.3 + 0.7 × 負載 bar（節氣門越關越低，估計值）；壓縮 n = 1.35、膨脹 n = 1.3；排氣背壓 1.05 bar
  // 燃燒的壓力上升倍數 α 依「負載 × 全負載扭矩 ＋ 摩擦 30 N·m」反推（二分法），讓一次循環的功和本頁扭矩一致
  function cycle(rc, al, pin) {
    const Vc = Vs / (rc - 1), p2 = pin * Math.pow(rc, 1.35), p3 = al * p2;
    const V = ψ => Vc + A * (Rr + Lr - sOf(ψ * D2R));
    const pe = p3 * Math.pow(Vc / (Vc + Vs), 1.3);
    const p = ψ => { ψ = ((ψ % 720) + 720) % 720;
      if (ψ >= 540) return pin * Math.pow((Vc + Vs) / V(ψ), 1.35);
      if (ψ < 180) return p3 * Math.pow(Vc / V(ψ), 1.3);
      if (ψ < 360) return 1.05 + (pe - 1.05) * Math.exp(-(ψ - 180) / 12);
      return pin; };
    return { Vc, p2, p3, pin, V, p };
  }
  const work = c => { let W = 0; for (let k = 0; k < 720; k++) { const a = k + 0.5; W += c.p(a) * 1e5 * (c.V(a + 0.5) - c.V(a - 0.5)); } return W; };
  const cache = {};
  function getCycle(rc = LAB.cr, load = LAB.load) {
    const n = Math.max(ENG.idle, cs.target), Tind = host.Tof(n) * load / 100 + FRIC, Wt = 4 * Math.PI * Tind / N, pin = 0.3 + 0.7 * load / 100;
    const key = [rc, load, Math.round(n / 50)].join(); if (cache[key]) return cache[key];
    let lo = 1, hi = 14; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (work(cycle(rc, m, pin)) < Wt) lo = m; else hi = m; }
    const c = cycle(rc, (lo + hi) / 2, pin); c.W = work(c); c.Tind = Tind;
    if (Object.keys(cache).length > 60) for (const k in cache) delete cache[k];
    return (cache[key] = c);
  }
  const torque1 = (c, ψ) => (c.p(ψ) - 1) * 1e5 * A * armOf(ψ * D2R);   // 單缸氣體扭矩（N·m，不含往復慣性力）

  // ---------- 小圖 ----------
  function prep(id) {
    const cv = q(id); if (!cv || !cv.offsetParent) return null;
    const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
    if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = h * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs_ = getComputedStyle(document.documentElement);
    g.font = '11px "Noto Sans TC", sans-serif'; g.lineJoin = 'round';
    return { g, w, h, ink: cs_.getPropertyValue('--ink').trim() || '#1c2a3a', muted: cs_.getPropertyValue('--muted').trim() || '#6b7785', line: cs_.getPropertyValue('--line').trim() || '#d0d6de' };
  }
  const dot = (g, x, y, col, r = 4.5) => { g.fillStyle = col; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); };
  const plot = (g, xs, f, X, Y, col, lw = 2) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); xs.forEach((x, k) => { const y = Y(f(x)); k ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }); g.stroke(); };
  const range = (a, b, d) => { const o = []; for (let x = a; x <= b + 1e-9; x += d) o.push(x); return o; };
  function strokeBands(g, X, y0, y1, muted, labels = true) {
    [[0, 'pow'], [180, 'ex'], [360, 'in'], [540, 'comp']].forEach(([a, k]) => { g.fillStyle = COL[k] + '26'; g.fillRect(X(a), y0, X(a + 180) - X(a), y1 - y0); if (labels) { g.fillStyle = muted; g.fillText(TXT[k], X(a) + 4, y0 + 12); } });
  }
  function axisDeg(g, X, y, muted, max = 720) {
    g.fillStyle = muted; for (let a = 0; a <= max; a += 180) { g.fillRect(X(a), y, 1, 4); const t = a % 360 === 0 ? '上死點' : '下死點'; g.fillText(t, Math.min(X(a) - (a ? 14 : 0), X(max) - 36), y + 15); }
  }
  function drawPV(p, c, ψ, ghost, x0 = 0) {
    const { g, w, h, muted, ink } = p, L = x0 + 34, Rt = w - 8, T = 10, Bt = h - 22, Vmax = (Vs + c.Vc) * 1e6 * 1.02, pm = 100;
    const X = v => L + v / Vmax * (Rt - L), Y = pr => Bt - Math.sqrt(Math.max(0, pr) / pm) * (Bt - T);
    g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, Bt); g.lineTo(Rt, Bt); g.stroke();
    g.fillStyle = muted; [1, 10, 25, 50, 75].forEach(v => { g.fillRect(L - 3, Y(v), 3, 1); g.fillText(v, L - 6 - g.measureText(v).width, Y(v) + 4); });
    g.fillText('壓力（bar）', L + 4, T + 4); g.fillText('容積（cc）', Rt - 52, Bt + 15); g.fillText(fmt(c.Vc * 1e6, 0), X(c.Vc * 1e6) - 4, Bt + 15);
    if (ghost) { g.setLineDash([3, 3]); plot(g, range(0, 720, 2), a => ghost.p(a), a => X(ghost.V(a) * 1e6), y => Y(y), muted, 1.2); g.setLineDash([]); }
    for (const [a0, a1, k] of [[540, 720, 'comp'], [0, 180, 'pow'], [180, 360, 'ex'], [360, 540, 'in']]) {
      g.strokeStyle = COL[k]; g.lineWidth = 2.2; g.beginPath(); range(a0, a1, 1).forEach((a, j) => { const xx = X(c.V(a) * 1e6), yy = Y(a === 0 && k === 'pow' ? c.p2 : c.p(a)); j ? g.lineTo(xx, yy) : g.moveTo(xx, yy); });
      if (k === 'pow') { g.moveTo(X(c.Vc * 1e6), Y(c.p2)); g.lineTo(X(c.Vc * 1e6), Y(c.p3)); } g.stroke(); }
    if (ψ != null) dot(g, X(c.V(ψ) * 1e6), Y(c.p(ψ)), COL[stroke(ψ)]);
    g.fillStyle = ink;
  }

  // ---------- 3D 位置（引擎本地 → 車身座標陣列） ----------
  const P = (x, y, z) => E2C(x, y, z).toArray();
  const C0 = EN.C0;
  const pisAt = (i, up = 0) => { const c = CYLS[i], d = EN.dirOf(c.bank.beta), p = E.pistons[i].position; return P(p.x + d.x * up, p.y + d.y * up, p.z); };
  const deckAt = (i, t = EN.DECK) => { const c = CYLS[i], d = EN.dirOf(c.bank.beta); return P(C0.x + d.x * t, C0.y + d.y * t, c.z); };
  const pinAt = j => { const a = (thNow() + EN.PIN_DEG[j]) * D2R; return P(C0.x + Math.sin(a) * EN.R, C0.y + Math.cos(a) * EN.R, (j - 2.5) * EN.PITCH); };
  const camAt = (b, k, z) => { const cm = E.cams.find(x => x.b === b && x.k === k); return P(cm.g.position.x, cm.g.position.y + 0.15, z); };
  const valveAt = (i, k) => { const v = E.valves.find(x => x.c === CYLS[i] && x.k === k); return P(v.vg.position.x, v.vg.position.y, v.vg.position.z); };
  const zc = E.zMax + 0.35;
  const thNow = () => cs.theta;
  const psi1 = () => EN.phaseOf(c1, cs.theta);

  // ---------- 小步定義 ----------
  // shot：[[鏡頭位置], [目標]]（車身座標）；iso：只顯示的系統（null = 本節預設）；hl：高亮的零件群組（gk）；park：進入時停在第 1 缸的這個曲軸角
  const scrub = () => `<div class="ctl"><label for="ce-th">第 1 缸曲軸角</label><output id="o-ce-th"></output><input type="range" id="ce-th" min="0" max="719" step="1"></div>
    <div class="viz-row"><button type="button" class="tool-btn es-play" id="ce-play"></button><span class="small muted">拖動滑桿時動畫會暫停。</span></div>`;
  const cv = (h = 150, al = '') => `<canvas class="anim" id="ce-cv" style="height:${h}px" aria-label="${al}"></canvas>`;
  const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
  const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
  const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
  const r2 = (a, b) => res([['ce-r1', a], ['ce-r2', b]]);

  const SUBS = {
    1: [
      { s: '一缸', t: '一個汽缸：活塞、連桿與曲柄', shot: [[8.6, 8.6, 5.6], [8.2, 5.4, -0.6]], hl: 'p:v12:連桿', show: () => [0], body: () => `
        <p>先只看第 1 缸。<b>活塞</b>（piston）在<b>缸套</b>（cylinder liner）裡上下走，<b>連桿</b>（connecting rod）把它接到曲軸的<b>曲柄銷</b>（crankpin）。活塞上下走一趟，曲軸轉一圈。</p>
        <p>活塞頂在最高點叫上死點（top dead center, TDC），最低點叫下死點（bottom dead center, BDC）。兩點相距 62 mm，就是<b>行程</b>（stroke）。缸徑 82 mm 比行程大，叫短行程引擎。</p>
        ${scrub()}${cv(140, '第 1 缸活塞位置')}${r2('活塞離上死點', '第 1 缸行程')}`,
        labels: () => [['活塞', pisAt(0, 0.3)], ['連桿', P(...lerpRod(0))], ['曲柄銷', pinAt(0)], ['缸頭', deckAt(0, EN.DECK + 0.4)]] },
      { s: '曲軸', t: '曲軸與 6 個曲柄銷', shot: [[2.8, 9.2, 11.6], [6.8, 4.4, 0]], hl: 'p:v12:曲柄銷', show: () => st.crankOnly ? [] : null, body: () => `
        <p>V12 的<b>曲軸</b>（crankshaft）只有 6 個曲柄銷：每個銷上並排兩支連桿，一支接左排、一支接右排。主軸頸（main journal）架在主軸承上，本頁畫 7 道（推測）。</p>
        <p>6 個曲柄銷錯開 120°：1、6 銷同相，2、5 銷同相，3、4 銷同相，和直列 6 缸一樣（推測）。按「只看曲軸」把活塞與連桿拿掉，再拖滑桿看曲柄銷怎麼轉。</p>
        ${seg('ce-crank', [['1', '只看曲軸'], ['0', '裝上活塞與連桿']], st.crankOnly ? '1' : '0')}${scrub()}${cv(150, '從曲軸端看 6 個曲柄銷')}${r2('第 1 曲柄銷角度', '曲柄銷相位（推測）')}`,
        labels: () => [['曲柄銷 1', pinAt(0)], ['曲柄銷 6', pinAt(5)], ['主軸頸', P(C0.x, C0.y - 0.3, 0.48)], ['飛輪', P(C0.x, C0.y + EN.FLY_R + 0.2, EN.FLY_Z)]] },
      { s: '60° V', t: '兩排汽缸夾 60°', shot: [[-6.5, 9.6, 3.0], [5.0, 5.6, 0.8]], hl: null, show: () => st.bank === '6' ? [0, 1, 2, 3, 4, 5] : null, body: () => `
        <p>兩排各 6 缸，汽缸中心線夾 <b>60°</b>。同一個曲柄銷上的兩缸（例如第 1 缸和第 7 缸）共用曲柄，但汽缸方向差 60°，所以兩缸到上死點的時間差 60° 曲軸角。</p>
        <p>每一排本身就是直列 6 缸：往復慣性力和力矩都互相抵消，所以 V12 很平順。切換「只看一排」比較：一排每 120° 點火一次，兩排合起來每 60° 一次。</p>
        ${seg('ce-bank', [['6', '只看一排（1–6 缸）'], ['12', '兩排（12 缸）']], st.bank)}${scrub()}${cv(160, '從車尾看兩排汽缸')}${r2('第 1／7 缸離上死點', '點火間隔')}`,
        labels: () => [['後排 1–6 缸', deckAt(2, EN.DECK + 0.9)], ...(st.bank === '6' ? [] : [['前排 7–12 缸', deckAt(8, EN.DECK + 0.9)]]), ['兩缸共用的曲柄銷', pinAt(5)]] },
      { s: '點火', t: '點火順序與重疊做功', shot: [[-9, 12.5, 15], [5, 5.4, 0]], hl: null, show: () => null, gas: () => st.ncyl === '1' ? [0] : st.ncyl === '6' ? [0, 1, 2, 3, 4, 5] : null, body: () => `
        <p>12 缸依 <b>${EN.ORDER.join('-')}</b> 的順序點火（推測，由曲柄排列推得）：每 60° 就有一缸點火。每缸的動力行程有 180°，所以任何時候都有 3 缸同時在推曲軸。</p>
        <p>切換看幾缸的合計扭矩：只有 1 缸時扭矩大起大落、大半圈是負的；12 缸合計幾乎是一條平線。3D 只顯示選到汽缸的燃燒氣體，橘色是正在做功。</p>
        ${seg('ce-ncyl', [['1', '第 1 缸'], ['6', '一排 6 缸'], ['12', '12 缸合計']], st.ncyl)}${scrub()}${cv(160, '曲軸扭矩隨曲軸角變化')}${r2('正在做功的汽缸', '扭矩最低 ÷ 平均')}`,
        labels: () => CYLS.map((c, i) => [c, i]).filter(([c, i]) => stroke(EN.phaseOf(c, cs.theta)) === 'pow' && (!SUBS[1][3].gas() || SUBS[1][3].gas().includes(i))).map(([c, i]) => [`做功：第 ${c.n} 缸`, deckAt(i, EN.DECK + 0.5)]) },
      { s: '壓縮比', t: '壓縮比與負載', park: 0, shot: [[8.55, 9.1, 4.4], [8.1, 6.0, -0.9]], hl: null, show: () => [0], body: () => `
        <p><b>壓縮比</b>（compression ratio）是汽缸最大容積和最小容積的比值，原廠 10.5（lambocars）。壓縮比越高，熱效率越高；但汽油引擎太高會<b>爆震</b>（knock）：混合氣還沒等火焰傳到就自己燒起來。</p>
        <p>3D 第 1 缸停在上死點，燃燒室高度放大 ${MAG} 倍。拖動壓縮比，活塞頂跟著升降；拖動負載（油門），燃燒氣體的橘色變淡，p–V 圖的面積變小。虛線是原廠 10.5、同負載。</p>
        ${ctl('l-cr', '壓縮比', 8, 12.5, 0.1)}${ctl('l-load', '負載（油門踩多深）', 0, 100, 5)}${cv(170, '燃燒室與 p–V 圖')}${r2('理論熱效率', '扭矩與功率（估計值）')}`,
        labels: () => [['燃燒室（放大 5 倍）', deckAt(0, EN.DECK - 0.15)], ['活塞', pisAt(0, -0.1)], ['火星塞', deckAt(0, EN.HEAD_T)]] },
    ],
    2: [
      { s: 'DOHC', t: '凸輪直接推氣門', shot: [[12.6, 9.6, 1.6], [7.4, 6.9, -1.8]], hl: 'p:v12:桶形挺桿', show: () => [0], body: () => `
        <p>每排缸頭上有兩支<b>凸輪軸</b>（camshaft）：一支管進氣、一支管排氣，所以叫<b>雙頂置凸輪軸</b>（double overhead camshaft, DOHC）。每缸 2 個氣門（lambocars）。</p>
        <p><b>凸輪</b>（cam lobe）的凸起轉到下方，直接壓<b>桶形挺桿</b>（bucket tappet），氣門往下打開；凸起轉走，<b>氣門彈簧</b>（valve spring）把氣門拉回關閉。中間沒有推桿和搖臂，往復質量小，引擎才轉得到 8,000 rpm。</p>
        ${scrub()}${cv(150, '凸輪、挺桿與氣門升程')}${r2('進氣門升程（估計值）', '凸輪軸轉角')}`,
        labels: () => [['進氣凸輪', camAt(0, 'in', c1.z)], ['排氣凸輪', camAt(0, 'ex', c1.z)], ['進氣門', valveAt(0, 'in')], ['排氣門', valveAt(0, 'ex')]] },
      { s: '正時鏈', t: '正時鏈：曲軸帶動 4 支凸輪軸', park: 330, shot: [[-5.0, 8.8, 7.1], [2.4, 5.6, 0.7]], hl: 'p:v12:正時鏈', show: () => null, body: () => `
        <p>曲軸後端的<b>曲軸鏈輪</b>（crank sprocket）經<b>正時鏈</b>（timing chain）帶動 4 個<b>凸輪軸鏈輪</b>（cam sprocket）。凸輪軸鏈輪的直徑是曲軸鏈輪的 2 倍，凸輪軸轉速是曲軸的一半：曲軸轉兩圈，每個氣門開一次。</p>
        <p>修引擎時鏈條裝錯一齒，氣門就提早或延後約 ${TOOTH}°（估計值）。試著錯開正時：太早時，進氣門在上死點附近會碰到活塞。</p>
        ${seg('ce-shift', [[-3, '早3'], [-2, '早2'], [-1, '早1'], [0, '正確'], [1, '晚1'], [2, '晚2'], [3, '晚3']], st.shift)}
        ${scrub()}${cv(150, '上死點附近：活塞與氣門的距離')}${r2('進氣門開啟', '氣門與活塞最小距離（估計值）')}`,
        labels: () => [['正時鏈', P(C0.x, C0.y + 1.9, zc)], ['曲軸鏈輪', P(C0.x, C0.y - 0.3, zc)], ['凸輪軸鏈輪', camAt(1, 'ex', zc)]] },
      { s: '正時圖', t: '氣門重疊與正時圖', shot: [[9.9, 15, 8.6], [5.7, 6.8, -0.4]], hl: null, show: () => null, ovl: true, body: () => `
        <p>進氣門在上死點前就開（IVO），在下死點後才關（IVC）；排氣門在下死點前就開（EVO），在上死點後才關（EVC）。氣體有慣性，提早開、延後關可以在高轉速多吸、多排一些。</p>
        <p>上死點附近兩個氣門同時開著，叫<b>氣門重疊</b>（valve overlap）。重疊大，高轉速換氣好；低轉速時廢氣會倒灌進氣道，怠速不穩。三個滑桿都會改 3D 氣門的開關時機。</p>
        ${ctl('l-ivc', '進氣門關閉 IVC', 20, 90, 1)}${ctl('l-evo', '排氣門開啟 EVO', 20, 90, 1)}${ctl('ce-ovl', '氣門重疊（IVO＝EVC）', 0, 60, 1)}${cv(190, '氣門正時圖')}${r2('有效壓縮比（估計值）', '氣門重疊')}`,
        labels: () => [['進氣門', valveAt(6, 'in')], ['排氣門', valveAt(6, 'ex')], ['進氣凸輪軸', camAt(1, 'in', CYLS[8].z)], ['排氣凸輪軸', camAt(1, 'ex', CYLS[10].z)]] },
    ],
  };
  function lerpRod(i) { const r = E.rods[i].position, p = E.pistons[i].position; return [(r.x + p.x) / 2, (r.y + p.y) / 2, r.z]; }
  const cur = step => { const L = SUBS[step]; return L ? L[Math.max(0, Math.min(L.length - 1, st.sub[step]))] : null; };

  // ---------- HTML ----------
  function bodyHTML(step) { const s = cur(step), k = st.sub[step]; return `<h4 class="es-h">${k + 1}. ${s.t}</h4>${s.body()}`; }
  function html(step) {
    const L = SUBS[step]; if (!L) return '';
    const k = st.sub[step];
    return `<div class="es" data-ces="${step}"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((s, i) => `<button type="button" role="tab" data-ces-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="ce-body">${bodyHTML(step)}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-ces-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span id="ce-pos">${k + 1} / ${L.length}</span><button type="button" class="tool-btn primary" data-ces-go="1" ${k < L.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function refreshBody(step) {
    const b = q('ce-body'); if (!b) return;
    b.innerHTML = bodyHTML(step);
    const L = SUBS[step], k = st.sub[step], box = b.closest('.es');
    box.querySelectorAll('[data-ces-sub]').forEach(x => { const on = +x.dataset.cesSub === k; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
    box.querySelector('[data-ces-go="-1"]').disabled = !k; box.querySelector('[data-ces-go="1"]').disabled = k >= L.length - 1; put('ce-pos', `${k + 1} / ${L.length}`);
  }

  // ---------- 進入、離開 ----------
  function pause(on) {
    if (on) { if (cs.sf > 0) st.sf0 = cs.sf; cs.sf = 0; } else { cs.sf = st.sf0 || 0.02; st.sf0 = null; }
    host.syncSf();
  }
  const setTheta = ψ => { cs.theta = ((ψ + c1.off) % 720 + 720) % 720; host.markDirty(); };
  function setOvl(on) { VT.ivo = on ? st.ovl : OVL0.ivo; VT.evc = on ? st.ovl : OVL0.evc; }
  function enter(step) {
    const s = cur(step); if (!s) return;
    st.cur = step; st.key = step + ':' + st.sub[step];
    host.setIso(s.iso || null);
    setOvl(!!s.ovl);
    if (s.park != null) { pause(true); setTheta(s.park); }
    host.hl(s.hl || null);
    host.markDirty();
  }
  function showAll() {
    E.pistons.forEach(o => { o.visible = true; }); E.rods.forEach(o => { o.visible = true; o.scale.y = 1; }); E.gas.forEach(o => { o.g.visible = true; });
    E.valves.forEach(v => { v.vg.visible = true; }); LOBES.forEach(l => { l.m.visible = true; });
    st.hidden = false;
  }
  function leave() {
    if (st.cur == null) return; st.cur = null; st.key = '';
    showAll(); setOvl(false); host.hl(null);
    if (st.sf0 != null && cs.sf === 0) pause(false);
  }
  function goSub(step, k) {
    const L = SUBS[step]; k = Math.max(0, Math.min(L.length - 1, k)); if (k === st.sub[step]) return;
    const prevPark = cur(step).park != null;
    st.sub[step] = k; refreshBody(step);
    if (prevPark && cur(step).park == null && st.sf0 != null) pause(false);   // 離開停格的小步：恢復播放
    enter(step); host.fly();
  }
  // 凸輪（每缸一個進氣、一個排氣凸輪；z 和汽缸相同）
  const LOBES = [];
  E.cams.forEach(cm => cm.g.children.forEach(m => { if (m.isMesh && m.geometry && m.geometry.type === 'ExtrudeGeometry') { const i = CYLS.findIndex(c => c.b === cm.b && Math.abs(c.z - m.position.z) < 1e-6); if (i >= 0) LOBES.push({ m, i }); } }));

  // ---------- 事件（委派在說明欄上） ----------
  host.info.addEventListener('click', e => {
    const t = e.target.closest('[data-ces-sub],[data-ces-go],#ce-play,#ce-crank [data-v],#ce-bank [data-v],#ce-ncyl [data-v],#ce-shift [data-v]'); if (!t || st.cur == null) return;
    const step = st.cur;
    if (t.dataset.cesSub != null) goSub(step, +t.dataset.cesSub);
    else if (t.dataset.cesGo != null) goSub(step, st.sub[step] + +t.dataset.cesGo);
    else if (t.id === 'ce-play') pause(cs.sf > 0);
    else { const g = t.closest('.seg'); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === t));
      if (g.id === 'ce-crank') st.crankOnly = t.dataset.v === '1';
      if (g.id === 'ce-bank') st.bank = t.dataset.v;
      if (g.id === 'ce-ncyl') st.ncyl = t.dataset.v;
      if (g.id === 'ce-shift') st.shift = +t.dataset.v;
      host.markDirty(); }
  });
  host.info.addEventListener('input', e => {
    if (st.cur == null) return;
    if (e.target.id === 'ce-th') { if (cs.sf > 0) pause(true); setTheta(+e.target.value); }
    if (e.target.id === 'ce-ovl') { st.ovl = +e.target.value; setOvl(true); host.markDirty(); }
  });

  // ---------- 每幀（poseV12 之後）：進入／離開、隱藏汽缸、壓縮比、正時鏈錯齒 ----------
  function frame(step) {
    if (step !== st.cur) { if (st.cur != null) leave(); if (step != null) enter(step); }
    if (step == null) return;
    const s = cur(step), key = step + ':' + st.sub[step];
    if (key !== st.key) enter(step);
    const sh = s.show(), gs = s.gas ? s.gas() : sh, on = i => !sh || sh.includes(i), gon = i => !gs || gs.includes(i);
    for (let i = 0; i < N; i++) {
      const v = on(i); E.pistons[i].visible = v; E.rods[i].visible = v; E.gas[i].g.visible = v && gon(i); if (!(v && gon(i))) E.sparks[i].visible = false;
    }
    E.valves.forEach(vv => { vv.vg.visible = on(CYLS.indexOf(vv.c)); }); LOBES.forEach(l => { l.m.visible = on(l.i); });
    st.hidden = true;
    E.rods.forEach(r => { r.scale.y = 1; });
    if (key === '1:4') {   // 燃燒室高度依壓縮比（放大 MAG 倍）：活塞沿汽缸軸線下移，連桿拉長接上
      const i = 0, c = CYLS[i], d = EN.dirOf(c.bank.beta), clr0 = EN.DECK - (EN.R + EN.L + EN.PIN_UP), hc = Sst / (LAB.cr - 1) * 10 * MAG, off = hc - clr0;
      const pis = E.pistons[i], rod = E.rods[i], G = E.gas[i].g; E.sparks[i].visible = false;
      pis.position.x -= d.x * off; pis.position.y -= d.y * off; G.position.x -= d.x * off; G.position.y -= d.y * off; G.scale.y += off;
      const dx = pis.position.x - rod.position.x, dy = pis.position.y - rod.position.y; rod.rotation.z = Math.atan2(-dx, dy); rod.scale.y = Math.hypot(dx, dy) / EN.L;
    }
    if (key === '2:1' && st.shift) {   // 正時鏈錯齒：凸輪軸和氣門照錯開後的角度
      const th = cs.theta + st.shift * TOOTH;
      for (const cm of E.cams) cm.g.rotation.z = -th / 2 * D2R;
      for (const v of E.valves) { const l = EN.liftOf(EN.phaseOf(v.c, th), v.k) * EN.U(VT.lift) * VT.show; v.vg.position.set(v.base.x - v.d.x * l, v.base.y - v.d.y * l, v.base.z); }
    }
  }

  // ---------- 讀值與小圖（每次重畫呼叫） ----------
  function draw() {
    const step = st.cur; if (step == null) return;
    const ψ = psi1(), n = Math.max(ENG.idle, cs.target), key = step + ':' + st.sub[step];
    const sl = q('ce-th'); if (sl) { if (cs.sf > 0 || document.activeElement !== sl) sl.value = Math.round(ψ); put('o-ce-th', `${fmt(ψ)}°（${TXT[stroke(ψ)]}）`); }
    const pb = q('ce-play'); if (pb) { const t = cs.sf > 0 ? '❚❚ 暫停' : '▶ 播放'; if (pb.textContent !== t) pb.textContent = t; pb.setAttribute('aria-pressed', String(cs.sf > 0)); }
    const so = q('ce-ovl'); if (so) { if (document.activeElement !== so) so.value = st.ovl; put('o-ce-ovl', `${st.ovl}°（上死點前後）`); }
    switch (key) {
      case '1:0': { const x = (Rr + Lr - sOf(ψ * D2R)) * 1000;
        put('ce-r1', `${fmt(x, 1)} mm（行程 62 mm）`); put('ce-r2', TXT[stroke(ψ)]);
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 8, X = a => L + a / 720 * (W - 2 * L), Y = mm => 20 + mm / 62 * (h - 46);
        strokeBands(g, X, 4, h - 22, muted);
        plot(g, range(0, 720, 3), a => (Rr + Lr - sOf(a * D2R)) * 1000, X, Y, '#d9480f');
        g.fillStyle = muted; g.fillText('活塞離上死點（mm，往下為正）', L + 4, h - 26 > 40 ? 30 : 12); axisDeg(g, X, h - 22, muted);
        dot(g, X(ψ), Y(x), '#d9480f'); break; }
      case '1:1': { const a1 = ((cs.theta + EN.PIN_DEG[0]) % 360 + 360) % 360;
        put('ce-r1', `${fmt(a1)}°（從正上方順時針）`); put('ce-r2', '0°、240°、120°、120°、240°、0°');
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted, ink } = p, cx = 80, cy = h / 2 + 4, r = Math.min(52, h / 2 - 18);
        g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
        g.setLineDash([3, 3]); [-30, 30].forEach(b => { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(b * D2R) * (r + 18), cy - Math.cos(b * D2R) * (r + 18)); g.stroke(); }); g.setLineDash([]);
        g.fillStyle = '#1c2a3a'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
        const groups = [[0, '1・6', '#d9480f'], [240, '2・5', '#3f63c9'], [120, '3・4', '#3d9a5f']];
        groups.forEach(([pd, lb, col]) => { const a = (cs.theta + pd) * D2R, x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r;
          g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); dot(g, x, y, col, 6); g.fillStyle = col; g.fillText(lb, x + (Math.sin(a) >= 0 ? 8 : -30), y + 4); });
        g.fillStyle = muted; g.fillText('從曲軸端看', 8, 12);
        // 右：沿曲軸展開的 6 個曲柄銷（高度 = 銷在上下方向的位置）
        const L0 = 170, Wd = W - L0 - 12; if (Wd > 80) { const yc = cy, k = r * 0.9;
          g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.moveTo(L0, yc); g.lineTo(L0 + Wd, yc); g.stroke();
          EN.PIN_DEG.forEach((pd, j) => { const x = L0 + (j + 0.5) / 6 * Wd, a = (cs.theta + pd) * D2R, y = yc - Math.cos(a) * k, col = groups.find(q_ => q_[0] === pd)[2];
            g.strokeStyle = '#8d96a3'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, yc); g.lineTo(x, y); g.stroke(); dot(g, x, y, col, 5.5); g.fillStyle = muted; g.fillText(String(j + 1), x - 3, h - 6); });
          g.fillStyle = muted; g.fillText('側面看：曲柄銷 1–6', L0, 12); }
        break; }
      case '1:2': { const cA = CYLS[0], cB = CYLS[6], xa = (Rr + Lr - sOf(EN.phaseOf(cA, cs.theta) * D2R)) * 1000, xb = (Rr + Lr - sOf(EN.phaseOf(cB, cs.theta) * D2R)) * 1000;
        put('ce-r1', `${fmt(xa, 1)} mm／${st.bank === '6' ? '（已拿掉）' : fmt(xb, 1) + ' mm'}`); put('ce-r2', st.bank === '6' ? '120°（一排 6 缸）' : '60°（12 缸）');
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted, ink } = p, cx = W / 2, cy = h - 34, k = (h - 54) / 0.215;   // 1 m → px
        const pin = (cs.theta + EN.PIN_DEG[0]) * D2R, px = cx + Math.sin(pin) * Rr * k, py = cy - Math.cos(pin) * Rr * k;
        g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, Rr * k, 0, 7); g.stroke();
        g.setLineDash([3, 3]); g.strokeStyle = muted; [-30, 30].forEach(bd => { const b = bd * D2R; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(b) * (Rr + Lr + 0.03) * k, cy - Math.cos(b) * (Rr + Lr + 0.03) * k); g.stroke(); }); g.setLineDash([]);   // 兩排汽缸中心線
        for (const [c, col, lb] of [[cA, '#3f63c9', '第 1 缸'], [cB, '#e2551b', '第 7 缸']]) {
          if (c === cB && st.bank === '6') continue;
          const b = c.bank.beta * D2R, dx = Math.sin(b), dy = -Math.cos(b), s = sOf(EN.phaseOf(c, cs.theta) * D2R) * k, qx = cx + dx * s, qy = cy + dy * s;
          // 缸壁
          const nx = -dy, ny = dx, hw = B / 2 * k, t0 = (Lr - Rr - 0.01) * k, t1 = (Rr + Lr + 0.03) * k;
          g.strokeStyle = '#8d96a3'; g.lineWidth = 1.5; for (const sgn of [-1, 1]) { g.beginPath(); g.moveTo(cx + dx * t0 + nx * hw * sgn, cy + dy * t0 + ny * hw * sgn); g.lineTo(cx + dx * t1 + nx * hw * sgn, cy + dy * t1 + ny * hw * sgn); g.stroke(); }
          g.strokeStyle = '#8d96a3'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke();
          const pt = 0.03 * k; g.fillStyle = col + 'cc'; g.beginPath(); for (const [u, v2] of [[-hw, -0.012 * k], [hw, -0.012 * k], [hw, pt], [-hw, pt]]) g.lineTo(qx + nx * u + dx * v2, qy + ny * u + dy * v2); g.closePath(); g.fill();
          g.fillStyle = col; g.fillText(lb, cx + dx * t1 + (dx < 0 ? -44 : 6), cy + dy * t1 + 12); }
        g.fillStyle = '#1c2a3a'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill(); dot(g, px, py, '#d9480f', 5);
        g.fillStyle = ink; g.fillText('60°', cx - 9, cy - (Lr - Rr) * k * 0.55);
        g.fillStyle = muted; g.fillText('從車尾看第 1 曲柄銷（實際比例）', 8, 12); break; }
      case '1:3': { const c = getCycle(), sel = SUBS[1][3].gas() || CYLS.map((_, i) => i);
        const powN = CYLS.filter((cc, i) => sel.includes(i) && stroke(EN.phaseOf(cc, cs.theta)) === 'pow').map(cc => cc.n);
        const tot = a => { const th = a + c1.off; return sel.reduce((s, i) => s + torque1(c, EN.phaseOf(CYLS[i], th)), 0); };
        const xs = range(0, 720, 2), vals = xs.map(tot), mean = vals.reduce((s, v) => s + v, 0) / vals.length, mn0 = Math.min(...vals);
        put('ce-r1', powN.length ? `${powN.length} 缸（${powN.join('、')}）` : '沒有');
        put('ce-r2', mean > 1 ? `${fmt(mn0 / mean, 2)}（平均 ${fmt(mean)} N·m）` : '—', mn0 < 0);
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 40, X = a => L + a / 720 * (W - L - 8);
        const mx = Math.max(200, ...vals), mn = Math.min(-100, mn0), Y = v => 16 + (mx - v) / (mx - mn) * (h - 40);
        strokeBands(g, X, 16, h - 24, muted, st.ncyl === '1');
        g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(W - 8, Y(0)); g.stroke();
        plot(g, xs, tot, X, Y, '#d9480f');
        g.setLineDash([4, 3]); g.strokeStyle = '#3d9a5f'; g.beginPath(); g.moveTo(L, Y(mean)); g.lineTo(W - 8, Y(mean)); g.stroke(); g.setLineDash([]);
        g.fillStyle = muted; g.fillText(fmt(mx), 2, Y(mx) + 4); g.fillText('0', L - 12, Y(0) + 4); g.fillText(fmt(mn), 2, Y(mn) + 4);
        g.fillStyle = '#3d9a5f'; { const t = `虛線：平均 ${fmt(mean)} N·m（估計值）`; g.fillText(t, W - 8 - g.measureText(t).width, 11); }
        g.fillStyle = muted; g.fillText('曲軸扭矩（N·m，只算氣體壓力）・橫軸：第 1 缸曲軸角', L + 4, h - 8);
        dot(g, X(ψ), Y(tot(ψ)), '#d9480f'); break; }
      case '1:4': { const c = getCycle(), eta = 1 - Math.pow(LAB.cr, -0.35), T = host.Tof(n) * LAB.load / 100, knock = LAB.cr > 11 && LAB.load > 50;
        put('ce-r1', `${fmt(eta * 100, 1)}%${knock ? '：高負載易爆震（推測）' : ''}`, knock); put('ce-r2', `${fmt(T)} N·m・${fmt(T * n * TAU / 60 / 1000)} kW`);
        const p = prep('ce-cv'); if (!p) break; const { g, h, muted } = p, cw = 74;
        const hc = 62 / (LAB.cr - 1), sc = 4.2, x0 = 10, top = 22, bw = 52;
        g.fillStyle = '#b7bcc2'; g.fillRect(x0, top - 10, bw + 12, 10); g.fillStyle = `rgba(255,107,53,${0.2 + 0.5 * LAB.load / 100})`; g.fillRect(x0 + 6, top, bw, hc * sc);
        g.fillStyle = '#d9dde2'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1; g.fillRect(x0 + 6, top + hc * sc, bw, 40); g.strokeRect(x0 + 6, top + hc * sc, bw, 40);
        g.fillStyle = '#4a4f56'; [8, 14, 20].forEach(d => g.fillRect(x0 + 6, top + hc * sc + d * 0.9, bw, 2));
        g.strokeStyle = '#1c2a3a'; g.beginPath(); g.moveTo(x0 + 4, top); g.lineTo(x0 + 4, h - 20); g.moveTo(x0 + bw + 8, top); g.lineTo(x0 + bw + 8, h - 20); g.stroke();
        g.fillStyle = muted; g.fillText(`${fmt(hc, 1)} mm`, x0 + 12, top + hc * sc / 2 + 4); g.fillText('上死點（放大）', x0 - 2, h - 6);
        drawPV(p, c, null, Math.abs(LAB.cr - ENG.cr) > 0.05 ? getCycle(ENG.cr, LAB.load) : null, cw); break; }
      case '2:0': { const l = EN.liftOf(ψ, 'in'), lmm = l * VT.lift * 1000, camA = ((ψ / 2) % 360 + 360) % 360;
        put('ce-r1', `${fmt(lmm, 1)} ／ ${fmt(VT.lift * 1000, 1)} mm`); put('ce-r2', `${fmt(camA)}°（曲軸 ${fmt(ψ)}°）`);
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted } = p;
        // 左：第 1 缸進氣凸輪直接壓桶形挺桿（凸輪軸半速；升程放大 1.5 倍；基圓半徑當 16 mm 畫，估計值）
        const cx = 62, cy = 54, rb = 24, k = 1.5 * rb / 16, D = 180 + VT.ivo + VT.ivc, pk = (360 - VT.ivo + 540 + VT.ivc) / 2;
        g.fillStyle = '#4dabf7'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.2; g.beginPath();
        for (let j = 0; j <= 120; j++) { const b = j / 120 * 360 - 180, lf = Math.abs(2 * b) < D / 2 ? Math.cos(Math.PI * 2 * b / D) ** 2 : 0, r = rb + VT.lift * 1000 * k * lf, a = (b + 180 + (pk - ψ) / 2) * D2R;
          const x = cx + r * Math.sin(a), y = cy - r * Math.cos(a); j ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1c2a3a'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
        const tl = lmm * k; g.fillStyle = '#7b8fd6'; g.fillRect(cx - 16, cy + rb + tl, 32, 12); g.strokeRect(cx - 16, cy + rb + tl, 32, 12);
        g.fillStyle = '#c3c9d1'; g.fillRect(cx - 3, cy + rb + tl + 12, 6, Math.max(0, h - 32 - (cy + rb + tl + 12)));
        g.fillStyle = muted; g.fillText('凸輪壓桶形挺桿', 8, h - 18); g.fillText('（升程放大 1.5 倍）', 2, h - 5);
        const L = 136, X = a => L + a / 720 * (W - L - 8), Y = v => h - 22 - v * (h - 44);
        strokeBands(g, X, 6, h - 22, muted, false);
        plot(g, range(0, 720, 3), a => EN.liftOf(a, 'ex'), X, Y, '#a0714d'); plot(g, range(0, 720, 3), a => EN.liftOf(a, 'in'), X, Y, '#4dabf7');
        g.fillStyle = '#a0714d'; g.fillText('排氣門', X(230), Y(1) + 26); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(420), Y(1) + 26);
        g.fillStyle = muted; [0, 360, 720].forEach(a0 => { g.fillRect(X(a0), h - 22, 1, 4); g.fillText(a0 + '°', Math.min(X(a0) - (a0 ? 12 : 0), W - 30), h - 7); }); dot(g, X(ψ), Y(l), '#4dabf7'); dot(g, X(ψ), Y(EN.liftOf(ψ, 'ex')), '#a0714d', 3.5); break; }
      case '2:1': { const hc = 62 / (ENG.cr - 1), sh = st.shift * TOOTH, gap = a => hc + (Rr + Lr - sOf(a * D2R)) * 1000, prot = (a, k) => EN.liftOf(a + sh, k) * VT.lift * 1000;
        let mind = 99, at0 = 360; for (let a = 250; a < 470; a += 1) for (const k of ['in', 'ex']) { const v = gap(a) - prot(a, k); if (v < mind) { mind = v; at0 = a; } }
        const ivo = VT.ivo + sh;
        put('ce-r1', ivo >= 0 ? `上死點前 ${fmt(ivo)}°` : `上死點後 ${fmt(-ivo)}°`); put('ce-r2', mind < 0 ? `會相撞（差 ${fmt(-mind, 1)} mm）` : `${fmt(mind, 1)} mm`, mind < 0.8);
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 30, a0 = 270, a1 = 450, X = a => L + (a - a0) / (a1 - a0) * (W - L - 8), Y = mm => 14 + mm / 16 * (h - 38);
        g.fillStyle = muted; g.fillText('離缸頭底面往下（mm）', L + 4, 11);
        g.fillStyle = '#d9dde244'; g.beginPath(); g.moveTo(X(a0), h - 24); range(a0, a1, 2).forEach(a => g.lineTo(X(a), Y(gap(a)))); g.lineTo(X(a1), h - 24); g.closePath(); g.fill();
        plot(g, range(a0, a1, 2), gap, X, Y, '#1c2a3a', 1.6); plot(g, range(a0, a1, 2), a => prot(a, 'in'), X, Y, '#4dabf7'); plot(g, range(a0, a1, 2), a => prot(a, 'ex'), X, Y, '#a0714d');
        g.fillStyle = '#1c2a3a'; g.fillText('活塞頂', X(a1) - 40, Math.min(h - 28, Y(gap(a1)) - 4)); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(415), Y(prot(415, 'in')) + 12); g.fillStyle = '#a0714d'; g.fillText('排氣門', X(282), Y(prot(282, 'ex')) + 12);
        g.fillStyle = muted; g.fillRect(X(360), h - 24, 1, 4); g.fillText('上死點（排氣→進氣）', X(360) - 50, h - 8); g.fillText('0', L - 10, Y(0) + 4); g.fillText('16', L - 16, Y(16) + 4);
        if (mind < 0) { const xa = X(Math.max(a0, Math.min(a1, at0))); g.fillStyle = '#e03131'; g.beginPath(); g.arc(xa, Y(gap(at0)), 7, 0, 7); g.fill(); g.fillText('相撞', xa + 9, Y(gap(at0)) + 4); }
        if (ψ >= a0 && ψ <= a1) dot(g, X(ψ), Y(gap(ψ)), '#d9480f');
        break; }
      case '2:2': { const Vc = Sst / (ENG.cr - 1), reff = (Vc + Rr + Lr - sOf((180 + LAB.ivc) * D2R)) / Vc, ov = VT.ivo + VT.evc;
        put('ce-r1', `${fmt(reff, 1)}（幾何 ${ENG.cr}）`, reff < 7); put('ce-r2', `${ov}°${ov > 70 ? '：怠速會不穩（推測）' : ''}`, ov > 70);
        const p = prep('ce-cv'); if (!p) break; const { g, w: W, h, muted, ink } = p, r = Math.min(h / 2 - 30, 52), cx = Math.max(r + 66, Math.min((W - 118) / 2, 180)), cy = h / 2;
        const lt = (t, x, y) => g.fillText(t, Math.max(2, x - g.measureText(t).width - 4), y);   // 圓左側的標籤：靠右對齊
        const Pt = (deg, rr) => [cx + rr * Math.sin(deg * D2R), cy - rr * Math.cos(deg * D2R)];
        const arc = (d0, d1, rr, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, rr, (d0 - 90) * D2R, (d1 - 90) * D2R); g.stroke(); };
        g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r + 10, 0, 7); g.stroke();
        arc(-VT.ivo, 180 + LAB.ivc, r, '#4dabf7', 9); arc(180 - LAB.evo, 360 + VT.evc, r - 14, '#a0714d', 9);
        if (ov > 0) arc(-VT.ivo, VT.evc, r + 10, '#e8590c', 5);
        g.fillStyle = ink; g.fillText('上死點', cx - 16, cy - r - 16); g.fillText('下死點', cx - 16, cy + r + 24);
        g.fillStyle = '#4dabf7'; const a = Pt(-VT.ivo, r + 24); lt(`IVO ${VT.ivo}°`, a[0], a[1]); const b = Pt(180 + LAB.ivc, r + 22); lt(`IVC ${LAB.ivc}°`, b[0], b[1] + 6);
        g.fillStyle = '#a0714d'; const c2 = Pt(180 - LAB.evo, r + 20); g.fillText(`EVO ${LAB.evo}°`, c2[0] + 2, c2[1] + 6); const d2 = Pt(VT.evc, r + 24); g.fillText(`EVC ${VT.evc}°`, d2[0] + 4, d2[1]);
        const m = Pt(ψ % 360, r + 10); g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(...m); g.stroke(); dot(g, m[0], m[1], '#d9480f');
        g.fillStyle = muted; const tx = W - 112; g.fillText('外圈藍：進氣門開', tx, 20); g.fillText('內圈褐：排氣門開', tx, 36); g.fillStyle = '#e8590c'; g.fillText('橘：氣門重疊', tx, 52); g.fillStyle = muted; g.fillText('紅針：第 1 缸曲軸', tx, 68); g.fillText(`（${TXT[stroke(ψ)]}行程）`, tx, 84);
        break; }
    }
    // 進階框的公式（依目前數值）
    put('c-pis', `第 1 缸 ψ = ${fmt(ψ % 360)}°：s = <b>${fmt(sOf((ψ % 360) * D2R) * 1000, 1)} mm</b>`);
    put('c-arm', `第 1 缸 ψ = ${fmt(ψ % 360)}°：有效力臂 = <b>${fmt(armOf((ψ % 360) * D2R) * 1000, 1)} mm</b>`);
    put('c-chain', `錯 ${st.shift} 齒 → 正時偏移 <b>${fmt(st.shift * TOOTH)}°</b>（曲軸角）`);
  }
  function labels(step) { const s = cur(step); if (!s) return null; try { return s.labels(); } catch (e) { return null; } }
  return { html, frame, draw, labels, shot: step => (cur(step) || {}).shot, get cur() { return st.cur; }, subs: SUBS, state: st };
}
