// 原理圖鑑｜曳引機第 2 章的小步：2.1 引擎本體、2.2 配氣機構、2.4 冷卻（2.3 燃油的內容在 tr-fuel.js）。每節最多 3 小步。
// 第 1 層的分工（ARCH3）：只講本機的位置、連接、數字和一個操作；曲柄與四行程、壓縮比、平衡重、多缸、凸輪、氣門正時、散熱的道理都在引擎頁（#engine）。
// 3D 用 js/topics/engine-detail.js 的精細引擎（進入第 2 章才載入）。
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
const TXT = { pow: '動力', ex: '排氣', in: '進氣', comp: '壓縮' };
const stroke = ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp';

export function createEngineSteps(host) {
  const { fmt, put, q, ts, LAB, VT, ENG } = host;
  const es = { sub: { 1: 0, 2: 0, 3: 0, 4: 0 }, sf0: null, shift: 0, cur: null };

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
  function axisDeg(g, X, y, muted, max = 720) {
    g.fillStyle = muted; for (let a = 0; a <= max; a += 180) { g.fillRect(X(a), y, 1, 4); const t = a % 360 === 0 ? '上死點' : '下死點'; g.fillText(t, Math.min(X(a) - (a ? 14 : 0), X(max) - 36), y + 15); }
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
  const E_ = (st, t) => `<a href="#engine" data-goto="engine:${st}">${t}</a>`;
  const L_ = list => list.filter(x => x[1]);

  const SUBS = {
    // 第 1 層只講本機：在哪裡、接到誰、數字多少、動手試一次；怎麼運作連到引擎頁
    1: [
      { k: 'bore', s: '汽缸', t: '汽缸與行程', shot: [[-2.0, 0.1, 9.4], [-4.0, -1.3, 0.1]], hl: 'p:crank:活塞環（壓縮環）', body: () => `
        <p>四缸一共 1,901 cm³。每一缸的直徑是 82 mm，活塞從最高點走到最低點是 90 mm，這段距離叫<b>行程</b>（stroke）。數字和同系列的 312R 一樣（推測）。</p>
        <p>拖動滑桿，看最靠車頭的第 1 缸走到哪裡、跑得多快。活塞怎麼把曲軸推得轉起來，見${E_('1.4', '連桿與曲軸')}。</p>
        ${scrub()}${res([['es-r1', '活塞離上死點'], ['es-r2', '活塞速度（目前轉速）']])}`,
        labels: () => L_([['第 1 缸活塞', off(at('piston', 0), 0.1, -0.15)], ['第 4 缸活塞', off(at('piston', 3), 0, -0.15)], ['連桿', off(at('rod', 0), 0.05, -0.3)]]) },
      { k: 'crank', s: '曲軸', t: '曲軸的位置', shot: [[-0.4, -0.2, 10.6], [-4.2, -2.35, 0]], hl: 'p:crank:曲柄臂與平衡重', body: () => `
        <p>黃色這根<b>曲軸</b>（crankshaft）躺在缸體最下面，架在 5 道主軸承上（估計值）。前端的齒輪帶動凸輪軸和噴油泵，後端鎖著飛輪，引擎的動力從飛輪交給離合器。</p>
        <p>拖動滑桿，1、4 缸的活塞同上同下，2、3 缸剛好相反。曲柄旁邊那幾塊鐵是做什麼的，見${E_('4.1', '平衡重')}。</p>
        ${scrub()}${res([['es-r1', '1、4 缸離上死點'], ['es-r2', '2、3 缸離上死點']])}`,
        labels: () => L_([['曲軸', off(at('main', 3), 0, 0.42)], ['主軸承蓋', off(at('main', 2), 0, -0.25)], ['飛輪', at('fly')], ['第 1 缸', off(at('piston', 0), 0.1, -0.1)]]) },
      { k: 'fire', s: '點火', t: '點火順序與出力', shot: [[-2.0, 0.6, 10.2], [-4.1, -1.2, 0]], hl: null, body: () => `
        <p>這顆引擎照 <b>1-3-4-2</b> 的順序點火。看下面的表，每過半圈就換一缸出力。為什麼要排成這樣，見${E_('4.3', '點火順序與曲柄排列')}。</p>
        <p>再把負載往下拉，等於鬆開油門。柴油噴得少，汽缸裡的橘色變淡，扭矩也跟著降。它在 1,500 rpm 時力氣最大，有 108 N·m（312R）。</p>
        ${ctl('l-load', '負載（油門踩多深）', 0, 100, 5)}
        <table class="steps es-tbl" id="t-cyl"></table>${res([['es-r1', '平均扭矩'], ['es-r2', '功率']])}`,
        labels: () => L_([0, 1, 2, 3].map(i => [`第 ${i + 1} 缸`, at('piston', i) && [at('piston', i)[0], at('piston', i)[1] + 0.25, 0.3]])) },
    ],
    2: [
      { k: 'route', s: '傳動路線', t: '從曲軸到氣門', iso: ['valve'], noSpring: true, shot: [[0.8, 0.6, 6.2], [-3.3, -0.95, -0.35]], hl: 'p:head:推桿', body: () => `
        <p>動作從前端的齒輪開始，一路往上傳：曲軸 → 凸輪軸 → 挺桿 → <b>推桿</b>（pushrod）→ <b>搖臂</b>（rocker arm）→ 氣門。拖動滑桿，跟著第 1 缸的黃色推桿往上看。</p>
        <p>推桿走 6.7 mm，氣門會開 10 mm，搖臂放大了 1.5 倍（估計值）。凸輪的形狀怎麼決定氣門開多久，見${E_('2.3', '凸輪軸')}。</p>
        ${scrub()}${res([['es-r1', '推桿升程'], ['es-r2', '氣門升程']])}<p class="small muted">第 1 缸的彈簧先拿掉了，氣門桿才看得到。</p>`,
        labels: () => L_([['凸輪', at('cam')], ['挺桿', at('tappet', 2, 'in')], ['推桿', at('push', 1, 'in')], ['搖臂', at('rocker', 1, 'in')], ['氣門', off(at('valve', 0, 'in'), 0, 0.05)]]) },
      { k: 'timing', s: '正時齒輪', t: '正時齒輪', iso: ['engine', 'valve'], park: 300, shot: [[3.3, 0.3, 6.3], [-2.25, -1.5, 0]], hl: null, body: () => `
        <p>引擎最前面有兩個咬在一起的<b>正時齒輪</b>（timing gear）。小的在曲軸上，20 齒，大的在凸輪軸上，40 齒（估計值）。曲軸轉兩圈，凸輪軸轉一圈。</p>
        <p>修引擎的時候如果裝錯一齒，氣門開關的時間就差了 18°。從「早1」開始往左按，圖上氣門和活塞的線會愈靠愈近，錯三齒就撞在一起。</p>
        ${seg('es-shift', [[-3, '早3'], [-2, '早2'], [-1, '早1'], [0, '正確'], [1, '晚1'], [2, '晚2'], [3, '晚3']], es.shift)}
        ${cv('es-cv', 150, '上死點附近：活塞與氣門的距離')}`,
        labels: () => L_([['曲軸正時齒輪（20 齒）', at('gearC')], ['凸輪軸正時齒輪（40 齒）', at('gearK')]]) },
      { k: 'valve', s: '氣門', t: '氣門升程與間隙', shot: [[-0.6, 1.0, 6.4], [-3.6, -0.45, 0.05]], hl: 'p:head:氣門彈簧', body: () => `
        <p>缸頭上一共 8 支氣門，每缸一支進氣（藍色）、一支排氣（棕色）。拖動滑桿，氣門往下開 10 mm，黃色的彈簧從 38 mm 被壓到 28 mm（估計值）。</p>
        <p>冷車時，搖臂和氣門桿之間要留一條 0.2–0.3 mm 的縫（估計值），叫<b>氣門間隙</b>（valve clearance），用搖臂上的螺絲調。氣門為什麼要提早開、延後關，見${E_('2.4', '氣門正時')}。</p>
        ${scrub()}${res([['es-r1', '第 1 缸進氣門升程'], ['es-r2', '進氣門彈簧長度（估計值）']])}`,
        labels: () => L_([['進氣門', at('valve', 0, 'in')], ['排氣門', at('valve', 0, 'ex')], ['氣門彈簧', at('spring', 0, 'in')], ['搖臂', at('rocker', 0, 'in')]]) },
    ],
    4: [
      { k: 'cool', s: '水路', t: '冷卻水的路線', shot: [[4.8, 1.7, 9.8], [-1.9, -0.8, 0]], hl: null, body: () => `
        <p>水從引擎前面的水泵出發，繞過四個汽缸，再往上到缸頭。熱水從缸頭前端出來，走上水管進<b>水箱</b>（radiator），往下流的時候被風吹涼，再從下水管回到水泵。</p>
        <p>把左上的外觀切到「流體」，看水沿這條路走。全力運轉時，它帶走大約 28% 的燃料熱量（估計值）。熱為什麼一定會剩下來，見${E_('4.4', '冷卻')}。</p>
        ${res([['r-qc', '水帶走的熱（目前轉速，估計值）'], ['r-flow', '需要的水量（估計值）']])}`, labels: () => host.coolLabels() },
      { k: 'cool', s: '節溫器', t: '節溫器與暖機', shot: host.TRA_SHOTS.th, hl: null, body: () => `
        <p>缸頭前端的出水口裡裝了一個<b>節溫器</b>（thermostat），約 82 °C 開始打開、92 °C 全開（估計值）。還沒熱的時候它關著，水只在引擎裡面繞。</p>
        <p>按「冷車起動」，再按「快轉暖機」，看銅色小筒上面的閥片什麼時候往下離開。模擬的水溫變化比實際快 20 倍。</p>
        <div class="tr-cw"><button type="button" class="tool-btn" id="cw-cold">冷車起動</button><button type="button" class="tool-btn" id="cw-fast" aria-pressed="false">快轉暖機</button></div>
        ${res([['r-tw', '目前水溫（估計值）'], ['r-th', '節溫器開度（估計值）']])}`,
        labels: () => [['節溫器', [-2.15, 0.12, 0.12]], ['到水箱', [-2.0, 0.62, 0]]] },
      { k: 'cool', s: '風扇', t: '風扇與皮帶', shot: [[2.2, 0.9, 6.8], [-1.6, -0.7, 0]], hl: null, body: () => `
        <p>風扇和水泵裝在同一根軸上，由曲軸前端的皮帶帶動，正常時轉得比引擎快 1.2 倍（估計值）。</p>
        <p>把皮帶速比往下拉，等於皮帶鬆了，風扇和水泵一起變慢，再把環境溫度拉到夏天的 40 °C。水溫往上升，節溫器全開還壓不住，引擎就過熱了。</p>
        ${ctl('l-fan', '風扇皮帶速比（皮帶鬆＝變小）', 0.5, 1.5, 0.05)}${ctl('l-amb', '環境溫度', -10, 50, 1)}
        <div class="tr-cw"><button type="button" class="tool-btn" id="cw-fast" aria-pressed="false">快轉暖機</button></div>
        ${res([['r-fan', '風扇轉速'], ['r-tw', '目前水溫（估計值）']])}`, labels: () => host.coolLabels() },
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
    if (es.cur != null && es.cur !== step && es.sf0 != null && ts.sf === 0) pause(false);   // 換節：恢復播放
    es.cur = step;
    host.setIso(s.iso || null);
    const de = host.de(); if (de) { de.P.shift = s.k === 'timing' ? es.shift * 18 : 0; de.hideSpring && de.hideSpring(!!s.noSpring); }
    if (host.fuel) host.fuel.show(step === 3 ? es.sub[3] : -1);
    if (s.park != null) { pause(true); host.setTheta(s.park); }
    host.focus();
    host.hl(s.hl || null);
    if (fly) host.fly(s.shot);
    host.markDirty();
  }
  function leave() {
    if (es.cur == null) return; es.cur = null; if (host.fuel) host.fuel.show(-1);
    const de = host.de(); if (de) { de.P.shift = 0; de.hideSpring && de.hideSpring(false); }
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
    const t = e.target.closest('[data-es-sub],[data-es-go],#es-play,#es-shift [data-v]'); if (!t || es.cur == null) return;
    const step = es.cur;
    if (t.dataset.esSub != null) goSub(step, +t.dataset.esSub);
    else if (t.dataset.esGo != null) goSub(step, es.sub[step] + +t.dataset.esGo);
    else if (t.id === 'es-play') pause(ts.sf > 0);
    else { const g = t.closest('.seg'); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === t));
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
    const key = s.k, off0 = a => (Rr + Lr - sOf(a * D2R)) * 1000;
    const heldL = (l, one) => { const o = host.held && host.held(); return o && (!one || (o.i === 0 && o.k === 'in')) ? Math.max(l, o.l) : l; };   // 手正壓著的氣門
    switch (key) {
      case 'bore': { const φ = (ψ % 360) * D2R, v = armOf(φ) * w;
        put('es-r1', `${fmt(off0(ψ % 360), 1)} mm`); put('es-r2', `${fmt(Math.abs(v), 1)} m/s`); break; }
      case 'crank': put('es-r1', `${fmt(off0(ψ % 360))} mm`); put('es-r2', `${fmt(off0((ψ + 180) % 360))} mm`); break;
      case 'fire': { const T = host.Tfull(n) * LAB.load / 100 * (host.cutK ? host.cutK() : 1), P = T * w; put('es-r1', `${fmt(T)} N·m`); put('es-r2', `${fmt(P / 1000, 1)} kW`); break; }
      case 'valve': { const l = heldL(de ? de.lift(ψ, 'in') : 0, 1), d = de ? de.dims : null;
        put('es-r1', `${fmt(l * 10, 1)} mm`); put('es-r2', d ? `${fmt((d.RET_Y - d.SEAT_Y) / d.u(1) - l * 10, 1)} mm` : '—'); break; }
      case 'route': { const l = heldL(de ? de.lift(ψ, 'in') : 0); put('es-r1', `${fmt(l * 10 / 1.5, 1)} mm`); put('es-r2', `${fmt(l * 10, 1)} mm`); break; }
      case 'timing': { const sh = es.shift * 18, lift = de ? de.lift : (a, k) => host.liftOf(((a - sh) % 720 + 720) % 720, k);   // 精細引擎還沒載完：用同一條升程公式先畫
        const gap = a => 90 / (LAB.cr - 1) + (Rr + Lr - sOf(a * D2R)) * 1000, prot = (a, k) => lift(a, k) * 10;
        let mind = 99, at0 = 0; for (let a = 0; a < 720; a += 1) for (const k of ['in', 'ex']) { const v = gap(a) - prot(a, k); if (v < mind) { mind = v; at0 = a; } }
        const ivo = VT.ivo - es.shift * 18;
        put('es-r1', ivo >= 0 ? `上死點前 ${fmt(ivo)}°` : `上死點後 ${fmt(-ivo)}°`); put('es-r2', mind < 0 ? `會相撞（差 ${fmt(-mind, 1)} mm）` : `${fmt(mind, 1)} mm`, mind < 0.8);
        const p = prep('es-cv'); if (!p) break; const { g, w: W, h, muted } = p, L = 30, a0 = 270, a1 = 450, X = a => L + (a - a0) / (a1 - a0) * (W - L - 8), Y = mm => 14 + mm / 16 * (h - 38);
        g.fillStyle = mind < 0.8 ? '#e03131' : muted; g.fillText(mind < 0 ? '氣門撞到活塞' : `離缸體頂面往下（mm）；氣門和活塞最近 ${fmt(mind, 1)} mm`, L + 4, 11);
        g.fillStyle = '#d9dde244'; g.beginPath(); g.moveTo(X(a0), h - 24); range(a0, a1, 2).forEach(a => g.lineTo(X(a), Y(gap(a)))); g.lineTo(X(a1), h - 24); g.closePath(); g.fill();
        plot(g, range(a0, a1, 2), gap, X, Y, '#1c2a3a', 1.6); plot(g, range(a0, a1, 2), a => prot(a, 'in'), X, Y, '#4dabf7'); plot(g, range(a0, a1, 2), a => prot(a, 'ex'), X, Y, '#a0714d');
        g.fillStyle = '#1c2a3a'; g.fillText('活塞頂', X(a1) - 40, Y(gap(a1)) - 4); g.fillStyle = '#4dabf7'; g.fillText('進氣門', X(410), Y(prot(410, 'in')) + 12); g.fillStyle = '#a0714d'; g.fillText('排氣門', X(282), Y(prot(282, 'ex')) + 12);
        g.fillStyle = muted; g.fillRect(X(360), h - 24, 1, 4); g.fillText('上死點（排氣→進氣）', X(360) - 50, h - 8); g.fillText('0', L - 10, Y(0) + 4); g.fillText('16', L - 16, Y(16) + 4);
        if (mind < 0) { g.fillStyle = '#e03131'; g.beginPath(); g.arc(X(Math.max(a0, Math.min(a1, at0))), Y(gap(at0)), 7, 0, 7); g.fill(); g.fillStyle = '#e03131'; g.fillText('相撞', X(Math.max(a0, Math.min(a1, at0))) + 9, Y(gap(at0)) + 4); }
        if (ψ >= a0 && ψ <= a1) dot(g, X(ψ), Y(gap(ψ)), '#d9480f');
        break; }
    }
    // 進階框裡的公式（依目前數值）
    const Vs1 = Vs * 1e6, Vc1 = Vs1 / (LAB.cr - 1);
    put('c-pis', `第 1 缸 φ = ${fmt(ψ % 360)}°：s = <b>${fmt(sOf((ψ % 360) * D2R) * 1000, 1)} mm</b>`);
    put('c-cr', `V<sub>c</sub> = ${fmt(Vs1)} ÷ (${fmt(LAB.cr, 1)} − 1) = <b>${fmt(Vc1, 1)} cc</b>；p₂ = 1 × ${fmt(LAB.cr, 1)}<sup>1.35</sup> = <b>${fmt(Math.pow(LAB.cr, 1.35), 0)} bar</b>`);
  }
  function labels(step) { const s = cur(step); return s && (step === 3 || host.de()) ? s.labels() : []; }
  return { html, enter, leave, update, labels, shot: step => (cur(step) || {}).shot, get cur() { return es.cur; }, subs: SUBS, state: es };
}
