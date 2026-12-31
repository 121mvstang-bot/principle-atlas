// 原理圖鑑｜馬達（第 2 層元件頁，#motor、data-goto="motor:步驟"）。十二步：
// 有刷 1 一圈線圈 → 2 換向器 → 3 負載與轉速；無刷 4 構造（爆炸圖）→ 5 繞組與極對 → 6 六步換相 → 7 正弦驅動 → 8 KV 與扭力 → 9 發熱 → 10 選馬達；11 伺服；12 步進
// 電流生磁、導線受力、反電動勢在 #magnet；換相怎麼由電晶體做到在 #esc。模型在 motor-models.js，剖面圖與效率地圖在 motor-em.js。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { droneKit, tint } from './drone-kit.js?v=1470';
import { motorModels, C, DCC, RW, LAM } from './motor-models.js?v=1470';
import * as EM from './motor-em.js?v=1470';
import { limitZoom } from './zoom-limit.js?v=1470';
import { guardLoop } from './loop-guard.js?v=1470';
import { initExplode } from './motor-explode.js?v=1470';
import { motorHand } from './motor-hand.js?v=1470';
import { plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1470';

const TAU = Math.PI * 2, $ = id => document.getElementById(id), canvas = $('mcanvas'), stage = canvas.parentElement, info = $('minfo');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches, active = () => document.body.dataset.view === 'motor';

// ---------- 渲染器、鏡頭、模型 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50), controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 9; limitZoom(controls, canvas);
const kit = droneKit(renderer, scene, { r: 0.85, y: 0, opacity: 0.5 }), { toon, M, outlineMat, shade } = kit, { models, CUT, OR, aim, UP } = motorModels(kit);
for (const m of Object.values(models)) { m.group.visible = false; scene.add(m.group); }
const OFF = new THREE.Color('#d6dbe1'), HOT = new THREE.Color('#ff3d0c'), mix = (a, b, k) => new THREE.Color(a).lerp(b, k), dim = (mat, base, on, k) => tint(mat, on ? base : mix(base, OFF, k));

// ---------- 數值 ----------
const PM = (window.PARTS && window.PARTS.motor) || { model: '2807', kv: 1300, R: 0.058, I0: 1.3, Imax: 52, mass: 47.6 };
// 同一顆馬達改繞不同圈數：電阻 ∝ 1/KV²、電流 ∝ KV（同樣的銅重、同樣的扭力，銅線的熱不變）
const rewind = kv => ({ R: PM.R * (PM.kv / kv) ** 2, I0: PM.I0 * kv / PM.kv, Imax: PM.Imax * kv / PM.kv });
const ops = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };   // 無人機頁目前的懸停、滿油門工作點
const dc = { sub: 2, n: 1, B: 1, I: 1, th: 0, w: 0, free: false }, br = { V: 12, load: 20, R: 1.2, K: 0.01, I0: 0.08 };    // 12 V 小型有刷馬達（估計值）
const bl = { sub: 0, lay: {}, spd: 30, kv: PM.kv, cells: 6, I: 10, Ih: 20, n9: 20000, load: 70, mode: 'foc', beta: 0, only: -1, paused: false };
// 伺服（估計值）：馬達堵轉 15 mN·m、空載 12,000 rpm、齒輪效率 0.7；類比伺服每 20 ms 更新一次驅動量
const SVM = { tm: 0.015, n0: 12000, eta: 0.7 }, sv = { pw: 2000, kp: 6, load: 20, ratio: 270, rate: 50, angle: 0, hold: 0, tAcc: 0, t: 0, h: [] };
const svCalc = () => { const w0 = 360 * SVM.n0 / 60 / sv.ratio, K = sv.kp / 90, Ts = 1 / sv.rate, L = sv.load / 100; return { tOut: SVM.tm * sv.ratio * SVM.eta, w0, K, Ts, L, g: Ts * w0 * K, ess: L / K, tgt: (sv.pw - 1500) / 1000 * 90 }; };
// 步進（常見 NEMA 17，估計值）：保持扭力 0.40 N·m、額定 1.7 A、相電阻 1.5 Ω、相電感 2.8 mH
const STM = { hold: 0.40, I: 1.7, R: 1.5, L: 0.0028 }, st = { mode: 1, rate: 8, load: 30, V: 24 };
const tauAt = (rpm, V) => STM.hold * Math.min(STM.I, V / Math.hypot(STM.R, TAU * rpm * 6 / 1.8 / 4 * STM.L)) / STM.I;
const stCalc = () => { const rpm = st.rate * 1.8 / 6, avail = tauAt(rpm, st.V), load = STM.hold * st.load / 100; return { rpm, avail, load, slip: load > avail, inc: STM.hold * Math.sin(Math.PI / 2 / st.mode) }; };
const f1 = th => Math.abs(Math.cos(th)), f3 = th => { let s = 0; for (let k = 0; k < 3; k++) { const c = Math.cos(th + k * TAU / 3); if (Math.abs(c) > 0.25) s += Math.abs(c); } return s / 2; };
const brCalc = () => { const stall = br.K * br.V / br.R, tau = stall * br.load / 100, I = tau / br.K + br.I0, w = Math.max(0, (br.V - I * br.R) / br.K); return { stall, tau, I, w, rpm: w * 60 / TAU, pout: tau * w, pin: br.V * I }; };
// 六段各是哪相接 +、哪相接 −、哪相空著
const SIX = Array.from({ length: 6 }, (_, k) => { const c = EM.currents((k + 0.5) * Math.PI / 3, 'six', 1, 0); return { p: EM.PH[c.findIndex(v => v > 0.1)], n: EM.PH[c.findIndex(v => v < -0.1)], f: EM.PH[c.findIndex(v => Math.abs(v) < 0.1)] }; });

// ---------- 說明欄 ----------
const go$ = (h, k, t) => `<a href="#${h}" data-goto="${h}:${k}">${t}</a>`, cv = (id, l, h) => `<canvas class="lab-cv" id="${id}"${h ? ` style="height:${h}px"` : ''} role="img" aria-label="${l}"></canvas>`;
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`, fx = (m, id) => `<div class="fx"><span class="main">${m}</span>${id ? `<span class="calc" id="${id}"></span>` : ''}</div>`, btns = a => `<div class="ctl-row">${a.map(([id, t]) => `<button type="button" class="tool-btn" id="${id}">${t}</button>`).join('')}</div>`;
const photos = a => window.photoThumb ? `<div class="ph-row">${a.map(([k, t]) => window.photoThumb(k, t)).join('')}</div>` : '', PHK = () => key([[EM.PH_COL[0], 'A 相'], [EM.PH_COL[1], 'B 相'], [EM.PH_COL[2], 'C 相'], [EM.N_COL, 'N 極'], [EM.S_COL, 'S 極'], ['#2f9e44', '磁鐵受力']]);
const LAYS = [['force', '受力箭頭'], ['label', '相別與極性'], ['cur', '電流方向 ⊙⊗'], ['flux', '氣隙磁通']], chips = () => `<div class="lay-chips" id="b-lay" role="group" aria-label="剖面顯示項目"><span>剖面上顯示</span>${LAYS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${!!bl.lay[k]}">${l}</button>`).join('')}</div><p class="small">實心的線圈有通電，空心的沒有。齒上的紅、藍是它這時候的磁極。</p>`;
const BOOKS = { brushless: ['延伸閱讀（尚未逐條核對原文）：D. Hanselman, <i>Brushless Permanent Magnet Motor Design</i>, 2nd ed., 2006', 'R. Krishnan, <i>Permanent Magnet Synchronous and Brushless DC Motor Drives</i>, CRC Press, 2010', 'J. R. Hendershot, T. J. E. Miller, <i>Design of Brushless Permanent-Magnet Machines</i>, 2010'], servo: ['延伸閱讀（尚未逐條核對原文）：K. Ogata, <i>Modern Control Engineering</i>, 5th ed., 2010', 'G. F. Franklin 等, <i>Digital Control of Dynamic Systems</i>, 3rd ed., 1998'], step: ['延伸閱讀（尚未逐條核對原文）：T. Kenjo, A. Sugawara, <i>Stepping Motors and Their Microprocessor Controls</i>, 2nd ed., 1994', 'P. P. Acarnley, <i>Stepping Motors</i>, 4th ed., IET, 2002'] };
const VIEW3 = { p: [1.15, 0.95, 1.45], t: [0, 0.03, 0] }, TOP = { top: true, r: 0.43, t: [0, 0, 0] }, DCV = { p: [0.62, 0.86, 1.98], t: [0, -0.05, 0] }, DCB = { p: [0.68, 0.84, 2.3], t: [0, -0.13, 0.04] };

const STEPS = [
  { ty: 'brushed', s: '一圈線圈', t: '一圈線圈只會轉半圈', enter: () => { dc.sub = 2; dc.free = false; dc.th = dc.w = 0; }, shot: DCV,
    prob: () => `一圈銅線放在兩塊磁鐵中間，通上電，一邊被往上推，另一邊被往下推，線圈就轉了起來。這股力怎麼來的，${go$('magnet', 2, '電磁力')}那一頁有示範。`,
    lead: () => '按「放開線圈」看看。它轉不到半圈就慢下來，在直立的位置晃幾下，停住。因為兩邊的力只會朝上或朝下，線圈接近直立時力臂變短，扭力跟著變小，到了直立剛好是零，這個位置叫<b>死點</b>（dead point）。就算衝過頭，力也會反過來把它推回去。',
    ctl: () => box(ctl('dc-th', '線圈角度', 0, 180, 1)) + btns([['dc-free', '放開線圈'], ['dc-reset', '回到 0°']]), out: () => cv('cv-dct', '扭力隨角度變化'),
    adv: () => fx('τ = 2 · F · r · cos θ', 'c-tau') + gloss([['τ', '扭力（torque，N·m）。圖上以最大值為 1。'], ['F', '每一邊受到的力（N）。'], ['r', '導線到轉軸的距離（m）。'], ['θ', '線圈平面和磁場的夾角（°）。']]) },
  { ty: 'brushed', s: '換向器', t: '換向器與碳刷', enter: () => { dc.sub = dc.n === 1 ? 3 : 4; dc.free = false; dc.w = 0; dc.th = 0.3; }, shot: DCB,
    prob: () => '線圈要一直轉，就得在死點把電流對調。做法很老實，線圈兩端焊在兩片銅片上，跟著軸轉，外面兩塊碳刷壓著供電，轉過死點，銅片剛好換一塊碳刷碰。',
    lead: () => '這圈銅片叫<b>換向器</b>（commutator），固定不動的是<b>碳刷</b>（brush）。扭力曲線原本有一半在往回推，現在全部朝同一邊，不過一組線圈每半圈還是會掉到零，剛好停在那裡就起不了步。換成三組錯開的線圈，隨時都有人出力，最低也還有八成多。碳刷會磨短，也會冒小火花，用久了要換。',
    ctl: () => box(seg('d-coil', '線圈', [[1, '一組'], [3, '三組']]) + ctl('dc-I', '電流', 20, 100, 1)), out: () => cv('cv-dct', '一組與三組線圈的扭力') + key([[DCC.F, '現在這種'], ['#b8bfc8', '另一種']]),
    adv: () => fx('τ = 2 · F · r · |cos θ|', 'c-tau2') + '<p class="small">扭力以單匝的最大值為 1。正在換邊的那一組會短暫斷電。換向器上紅色的一片接正極，深色的一片接負極。</p>', notes: () => photos([['motor-coreless', '微型四旋翼的空心杯有刷馬達']]) + '<p class="small">一百公克以下的小型四旋翼多半用空心杯有刷馬達，飛控直接調電壓就能控制轉速。</p>' },
  { ty: 'brushed', s: '負載與轉速', t: '負載、轉速與電流', enter: () => { dc.sub = 5; }, shot: DCB,
    prob: () => '馬達空轉的時候最快，電流也最小。用手指去捏轉軸，它慢下來，電流就往上爬。',
    lead: () => `轉動中的線圈自己會生出${go$('magnet', 4, '反電動勢')}，抵掉一部分電壓。慢下來就抵得少，電流變大，扭力也跟著變大，剛好撐住你捏的力。把負載拉到底，軸會完全停住，這叫<b>堵轉</b>（stall），電流衝到 10 A，是空轉的一百多倍，真的馬達撐不了幾秒就燒了。再把電壓調低，整條轉速線往下搬，力氣也變小。`,
    ctl: () => box(ctl('d-V', '電壓', 2, 12, 0.5) + ctl('d-load', '負載（佔堵轉扭力）', 0, 100, 1)), out: () => cv('cv-dc', '轉速與電流隨扭力變化') + key([['#3b8fd6', '轉速'], ['#e5484d', '電流']]),
    adv: () => fx('V = I · R + K<sub>e</sub> · ω', 'c-v') + fx('τ = K<sub>t</sub> · (I − I<sub>0</sub>)', 'c-t') + gloss([['R', `線圈電阻（Ω）：${br.R}（估計值）。`], ['K<sub>e</sub>、K<sub>t</sub>', `每 rad/s 生多少電壓、每安培推多少扭力。用公制單位寫，兩個是同一個數字：${br.K}（估計值）。`], ['ω', '角速度（rad/s）。'], ['I<sub>0</sub>', `空載電流：${br.I0} A，花在摩擦和鐵芯上（估計值）。`]]) + res([['r-pout', '輸出功率'], ['r-eff', '效率']]) },
  { ty: 'bldc', s: '無刷構造', t: '無刷馬達的構造', enter: () => { bl.sub = 0; bl.mode = 'foc'; }, shot: VIEW3,
    prob: () => '有刷馬達轉的是線圈，所以要用碳刷把電送進去。這一顆反過來，磁鐵貼在外殼裡面跟著轉，線圈繞在中間的鐵芯上不動，電線直接接上去就好。',
    lead: () => `少了碳刷，會磨的只剩兩顆軸承，轉速也能拉高很多。對調電流的工作交給外面的${go$('esc', 0, '電子調速器')}。這種外殼在轉的叫<b>外轉子</b>（outrunner），磁鐵離軸比較遠，扭力大，螺旋槳可以直接鎖上去，多旋翼幾乎都用它。拉下面的滑桿，零件會沿著軸拆開，點一個看它做什麼。`,
    ctl: () => box(ctl('xp-k', '拆開', 0, 100, 1)), out: () => '<div class="res one"><div><span>點選的零件</span><b id="xp-n"></b><small id="xp-d"></small></div></div>',
    notes: () => `<table class="steps"><tr><th></th><th>有刷</th><th>無刷</th></tr><tr><td>會轉的</td><td>線圈</td><td>磁鐵與外殼</td></tr><tr><td>對調電流</td><td>換向器＋碳刷</td><td>電子調速器的電晶體</td></tr><tr><td>要知道轉子位置嗎</td><td>不用，機械結構決定</td><td>要</td></tr><tr><td>會磨耗的</td><td>碳刷、換向器、軸承</td><td>軸承</td></tr></table>${photos([['motor-outrunner', '實物：外轉子無刷馬達'], ['esc-single', '驅動它的電子調速器']])}` },
  { ty: 'bldc', s: '繞組與磁鐵', t: '12 個齒與 14 顆磁鐵', enter: () => { bl.sub = 1; bl.mode = 'foc'; bl.lay = { label: true }; }, shot: TOP,
    prob: () => '把馬達攔腰切開，裡面一圈 12 個齒，外面一圈 14 顆磁鐵，N、S 交錯。數目故意差兩個，磁鐵才不會同時對準每一個齒，用手轉起來比較不會一頓一頓。',
    lead: () => '線圈分成 A、B、C 三相（phase），每相繞 4 個齒，兩個兩個相鄰，分在對面。一次只看一相最清楚。通電的齒變成電磁鐵，吸住或推開旁邊的磁鐵，外殼就被帶著走。14 顆磁鐵湊成 7 對，叫 7 個<b>極對</b>（pole pair），每走過一對，電流就要輪完一次，外殼轉一圈，電流已經輪了 7 次。',
    ctl: () => box(seg('b-only', '通電的相', [[-1, '全部'], [0, 'A'], [1, 'B'], [2, 'C']]) + ctl('b-spd', '動畫快慢', 0, 100, 1)), out: () => res([['r-thm', '外殼轉過'], ['r-the', '電流走過']]) + PHK(),
    adv: () => fx('θ<sub>e</sub> = p · θ<sub>m</sub>　　f<sub>e</sub> = p · n ÷ 60', 'c-fe') + gloss([['p', '極對數：7。'], ['θ<sub>e</sub>', '電氣角（electrical angle）：電流的波形走到哪裡，一次循環是 360°。'], ['θ<sub>m</sub>', '機械角：外殼實際轉過的角度。'], ['f<sub>e</sub>', '電流每秒循環幾次（Hz）。']]), notes: chips, src: BOOKS.brushless },
  { ty: 'bldc', s: '六步換相', t: '六步換相', enter: () => { bl.sub = 2; bl.mode = 'six'; bl.lay = { force: true, label: true }; }, shot: TOP,
    prob: () => '先看最簡單的通電方法。三條線一次只用兩條，一條接正、一條接負，剩下一條空著。外殼轉過一小段，就換下一種接法。',
    lead: () => `按「下一段」一次走一步，六種接法輪完，外殼剛好走過一對磁鐵，叫<b>六步換相</b>（six-step commutation）。轉一圈要換 42 次，每分鐘 7,000 轉的話，每秒要換將近五千次，只有電晶體跟得上。空著的那條線也有用，磁鐵掃過去會生出反電動勢，${go$('esc', 3, '電子調速器')}量它就知道外殼轉到哪裡，馬達裡不必裝感測器。`,
    ctl: () => btns([['b-pause', '暫停'], ['b-step', '下一段']]), out: () => res([['r-on', '現在通電'], ['r-float', '空著的']]) + PHK(),
    adv: () => fx('每秒換相次數 = 6 · p · n ÷ 60', 'c-six') + `<table class="steps six" id="t-six"><tr><th>段</th><th>接 +</th><th>接 −</th><th>空著</th><th>電氣角</th></tr>${SIX.map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>${r.p}</td><td>${r.n}</td><td>${r.f}</td><td>${k * 60}–${k * 60 + 60}°</td></tr>`).join('')}</table>`, notes: () => chips() + '<p class="small">轉得很慢時反電動勢太小，量不準，所以沒有感測器的馬達起步會抖一下。雲台、機械手臂這類要慢慢轉的場合，會加裝霍爾感測器或編碼器。</p>', src: BOOKS.brushless },
  { ty: 'bldc', s: '正弦驅動', t: '用正弦電流磨掉抖動', enter: () => { bl.sub = 4; bl.mode = 'foc'; bl.beta = 0; bl.lay = { force: true }; }, shot: TOP,
    prob: () => '六步換相每換一次，扭力就凹一下，馬達會發出細細的嗡聲。換成三條平滑的正弦電流，那些凹洞就不見了。',
    lead: () => '切換兩種通法，看圖上最下面那條扭力。控制器一直在算外殼轉到幾度，讓線圈的磁場保持領先磁鐵 90 度電氣角，同樣的電流這時候推得最多，這種做法叫<b>磁場導向控制</b>（field-oriented control, FOC）。把超前角拉開，故意讓它偏掉，扭力就往下掉。真的馬達磁場沒有這麼整齊，還是會剩一點點抖動。',
    ctl: () => box(seg('b-mode', '電流', [['six', '六步'], ['foc', '正弦']]) + ctl('b-beta', '超前角', -30, 60, 1)), out: () => cv('cv-wave', '反電動勢、相電流與扭力', 196) + `<div class="lab-key"><span><i style="--c:#9aa6b4"></i>反電動勢</span><span><i style="--c:${EM.PH_COL[0]}"></i>A 相電流</span><span><i style="--c:#d9480f"></i>扭力</span></div>`,
    adv: () => fx('τ = <sup>3</sup>⁄<sub>2</sub> · p · λ<sub>m</sub> · i<sub>q</sub>　　i<sub>q</sub> = |i| cos β', 'c-dq') + gloss([['λ<sub>m</sub>', '磁鐵穿過線圈的磁鏈（flux linkage，Wb）。'], ['i<sub>q</sub>', '和磁鐵的磁場垂直的電流，負責出力。'], ['i<sub>d</sub>', '和磁鐵同方向的電流，不出力。'], ['β', '超前角（advance angle，°）。β > 0 會削弱磁鐵的磁場，換到更高的轉速，叫弱磁控制（field weakening）。']]) + res([['r-rip', '扭力起伏'], ['r-rip2', '另一種通法']]) + '<p class="small">兩種通法用同樣的有效電流比較。起伏 =（最大 − 最小）÷ 平均。</p><canvas id="cv-dq" class="em-dq" aria-label="電流與磁場的方向圖"></canvas>', notes: chips, src: BOOKS.brushless },
  { ty: 'bldc', s: 'KV 與扭力', t: 'KV 與扭力', enter: () => { bl.sub = 5; bl.mode = 'foc'; bl.cells = 6; }, shot: VIEW3,
    prob: () => '馬達側面印的 KV 和千伏沒有關係，它是說每多 1 伏特，空轉時每分鐘多幾轉。KV 1300 的馬達接 22.2 V 的電池，空轉大約 28,900 rpm。',
    lead: () => '把 KV 往上拉，轉速那條線升高，扭力那條往下掉。同一顆馬達改用粗一點的線、少繞幾圈，KV 就變高，每安培推得比較少，兩個乘起來不會變。大槳要慢慢轉、用力推，配低 KV；小槳靠轉速，配高 KV。圖上用的是 6 節電池，22.2 V。',
    ctl: () => box(ctl('b-kv', 'KV', 300, 3000, 50) + ctl('b-I', '電流', 0, 50, 1)), out: () => cv('cv-kv', '空載轉速與扭力隨 KV 變化') + `<div class="lab-key"><span><i style="--c:#d9480f"></i>空載轉速 <b id="r-n0"></b></span><span><i style="--c:#3b8fd6"></i>扭力 <b id="r-tq"></b></span></div>`,
    adv: () => fx('n<sub>0</sub> = K<sub>V</sub> · V', 'c-n0') + fx('K<sub>t</sub> = 60 ÷ (2π K<sub>V</sub>)', 'c-kt') + fx('K<sub>m</sub> = K<sub>t</sub> ÷ √R', 'c-km') + gloss([['V', '每節以標稱 3.7 V 計，充飽是 4.2 V。'], ['K<sub>t</sub>', '每安培的扭力（N·m/A）。'], ['K<sub>m</sub>', '馬達常數（motor constant）：每單位發熱能換到的扭力。改圈數不會變，拿來比較不同大小的馬達。'], ['R', `線間電阻（Ω）：KV ${PM.kv} 時 ${PM.R * 1000} mΩ（原廠手冊），其他 KV 以 1/K<sub>V</sub>² 換算（估計值）。`]]), src: BOOKS.brushless },
  { ty: 'bldc', s: '發熱', t: '銅線與鐵芯的熱', enter: () => { bl.sub = 6; bl.mode = 'foc'; bl.heat = true; }, leave: () => { bl.heat = false; }, shot: VIEW3,
    prob: () => `剛飛完的馬達會燙手。送進去的電大部分變成轉動，剩下的留在銅線和鐵芯裡變成${go$('energy', 4, '熱')}。`,
    lead: () => '拉高電流，線圈會發紅（顏色是示意）。銅線的熱跟著電流的平方走，20 A 燒掉 23 W，40 A 就到 93 W。鐵芯的熱看轉速，沒有負載也在，所以鐵芯是用一片片薄<b>矽鋼片</b>（lamination）疊起來的，讓鐵裡面繞不出大圈的電流。扭力要加倍，銅線的熱就變四倍，馬達能出多大的力，最後看它散不散得掉這些熱。',
    ctl: () => box(ctl('b-Ih', '電流', 0, 52, 1) + ctl('b-n9', '轉速', 0, 25000, 500)), out: () => cv('cv-loss', '發熱隨電流變化') + `<div class="lab-key"><span><i style="--c:#e5484d"></i>銅線 <b id="r-pcu"></b></span><span><i style="--c:#5b6573"></i>鐵芯與摩擦 <b id="r-pfe"></b></span></div>`,
    adv: () => fx('P<sub>銅</sub> = I² · R　　P<sub>鐵</sub> ≈ K<sub>t</sub> · I<sub>0</sub> · ω') + gloss([['R', `${PM.R * 1000} mΩ（原廠手冊）。線熱了電阻會再變大，這裡沒有算進去。`], ['I<sub>0</sub>', `空載電流 ${PM.I0} A，用它推估鐵芯與摩擦的損耗（估計值）。`]]), src: BOOKS.brushless },
  { ty: 'bldc', s: '選馬達', t: '選一顆馬達', enter: () => { bl.sub = 6; bl.mode = 'foc'; }, shot: { p: [2.35, 2.55, 4.85], t: [-0.5, 0.2, 0.2], wide: 1.5 },
    prob: () => '選馬達要先知道它得帶什麼。這裡拿一架四軸的螺旋槳當例子，圖上兩個圓點是懸停和滿油門，底色橘得深，表示那裡比較省電。',
    lead: () => '試著把 KV 拉低，黑線往左退，滿油門的點跑到外面去，電壓不夠，轉不到那麼快。拉得太高，馬達照樣轉得動，可是同樣的功率要用更大的電流，電線和電子調速器會先燙起來。實際挑的時候先看定子大小，它決定能出多少力、散多少熱，再用 KV 配合電池和槳。型號 2807 就是定子直徑 28 mm、高 7 mm。',
    ctl: () => box(ctl('b-kv', 'KV', 300, 3000, 50) + ctl('b-cells', '電池節數', 1, 6, 1)), out: () => '<canvas id="cv-eff" class="em-eff" role="img" aria-label="效率地圖：橫軸轉速、縱軸扭力"></canvas><div class="lab-key"><span>滿油門效率 <b id="r-ef"></b></span><span>電流 <b id="r-if"></b></span></div>',
    adv: () => fx('η = τω ÷ (τω + I²R + τ<sub>0</sub>ω)', 'c-eta') + `<div class="bands">${EM.EFF_BANDS.map((b, k) => `<span style="--c:${['#efeff0', '#f4f2ed', '#f6e2d3', '#f3c9a8', '#efae7c', '#e98f4f', '#e0702b', '#c4520f'][k]}">${b}</span>`).join('')}</div><p class="small">黑實線是電壓的極限，虛線是螺旋槳要的扭力，和轉速的平方成正比。KV 改變時，電阻、空載電流和電流上限照同一顆馬達改繞圈數換算（估計值）。工作點讀取無人機頁目前的設定。</p>` + res([['r-eh', '懸停效率'], ['r-ih2', '懸停電流']]) + btns([['b-apply', '套用無人機頁的 KV 與電池']]),
    notes: () => `<table class="steps cmp"><tr><th></th><th>有刷</th><th>無刷</th><th>伺服</th><th>步進</th></tr><tr><td>怎麼控制</td><td>電壓</td><td>三相電流</td><td>脈波寬度</td><td>一個脈衝走一步</td></tr><tr><td>知道位置嗎</td><td>不知道</td><td>反電動勢或霍爾</td><td>電位器</td><td>不知道，靠數步數</td></tr><tr><td>強項</td><td>簡單、便宜</td><td>效率高、耐用</td><td>轉到指定角度</td><td>慢速力氣大、定位</td></tr><tr><td>弱點</td><td>碳刷會磨</td><td>要電子調速器</td><td>行程有限，常見 180°</td><td>轉快沒力、會失步</td></tr><tr><td>常見用途</td><td>玩具、雨刷</td><td>無人機、電動車</td><td>雲台、舵面</td><td>3D 列印機</td></tr></table>${photos([['motor-coreless', '有刷'], ['motor-outrunner', '無刷'], ['motor-servo', '伺服'], ['motor-stepper', '步進']])}`, src: BOOKS.brushless },
  { ty: 'servo', s: '伺服馬達', t: '伺服馬達：轉到指定的角度', shot: { p: [0.95, 0.92, 1.5], t: [0.02, 0.0, 0] },
    prob: () => '模型車的前輪、相機的雲台，要的是轉到某個角度然後停住。拉一下脈寬，上面的白色擺臂就轉過去，頂在那裡。',
    lead: () => `盒子裡是一顆小的有刷馬達，經過幾級${go$('torque', 3, '減速齒輪')}把轉速換成扭力。輸出軸底下連著一顆電位器，量現在轉到幾度，電路拿它和目標比，差得多就推得用力，這種邊量邊修的做法叫<b>閉迴路</b>（closed loop）。加一點負載，擺臂會停在差幾度的地方，因為角度一點都不差的話，馬達就不出力了。`,
    ctl: () => box(ctl('s-pw', '脈波寬度', 500, 2500, 10) + ctl('s-load', '負載（佔堵轉扭力）', 0, 90, 1)), out: () => cv('cv-sv', '目標角度與實際角度') + `<div class="lab-key"><span><i style="--c:#9aa6b4"></i>目標 <b id="r-tgt"></b></span><span><i style="--c:#d9480f"></i>實際 <b id="r-ang"></b></span></div>`,
    adv: () => box(ctl('s-kp', '比例增益 K<sub>p</sub>', 1, 40, 0.5) + ctl('s-ratio', '減速比 N', 20, 500, 5) + seg('s-rate', '更新頻率', [[50, '類比 50 Hz'], [330, '數位 330 Hz']])) + fx('θ<sub>目標</sub> = (t<sub>high</sub> − 1500 µs) ÷ 1000 µs · 90°', 'c-ang') + fx('u = K<sub>p</sub> · (θ<sub>目標</sub> − θ) ÷ 90°', 'c-p') + fx('τ<sub>out</sub> = τ<sub>m</sub> · N · η', 'c-g') + res([['r-ess', '停住時差幾度'], ['r-st', '反應']]) + gloss([['K<sub>p</sub>', '差 90° 的時候要出幾倍的力。調大，差距縮小，太大會來回抖。'], ['τ<sub>m</sub>', `馬達堵轉扭力 ${SVM.tm * 1000} mN·m（估計值）。`], ['η', `齒輪效率 ${SVM.eta}（估計值）。`], ['ω<sub>0</sub>', '輸出軸最快的轉速，由馬達空載轉速 ÷ N 得到。']]) + '<p class="small">畫面上有兩級齒輪，40:10 和 36:12，實際的舵機約 4 到 5 級。計算沒有考慮馬達本身的慣性。</p>',
    notes: () => '<canvas id="cv-pwm" class="lab-cv" style="height:110px" role="img" aria-label="脈波"></canvas><p class="small">訊號每 20 ms 來一個脈波，看的是高電位維持多久，1500 µs 對應中間。不同廠牌的範圍不一樣，常見 1000–2000 µs。</p>' + photos([['motor-servo', '實物：打開的伺服'], ['motor-servo-2', '微型伺服']]), src: BOOKS.servo },
  { ty: 'stepper', s: '步進馬達', t: '步進馬達：數步數定位', shot: { top: true, r: 0.46, t: [0, 0, 0.01] },
    prob: () => '3D 列印機的噴頭要走多遠，靠的是數步數。這顆馬達每收到一個脈衝就轉 1.8 度，200 步剛好一圈，不需要感測器回報位置。',
    lead: () => '轉子邊上有 50 個小齒，A、B 兩組線圈輪流通電，每換一次，小齒就被吸到下一個對齊的位置。兩組都只通一部分，可以停在兩步中間，叫<b>微步</b>（microstepping），轉起來比較安靜。步頻拉高之後，線圈的電流來不及爬上去，扭力就往下掉，負載超過藍線，轉子跟不上，這是<b>失步</b>（missed steps），控制器自己不會發現。',
    ctl: () => box(seg('st-mode', '每一步', [[1, '全步'], [2, '半步'], [16, '1/16']]) + ctl('t-rate', '步頻', 0, 100, 1) + ctl('t-load', '負載', 0, 100, 1)), out: () => cv('cv-tn', '可用扭力隨轉速變化', 150) + `<div class="lab-key"><span><i style="--c:#3b8fd6"></i>馬達出得了的扭力</span><span><i style="--c:#e5484d"></i>負載</span><span><b id="r-state"></b></span></div>`,
    adv: () => box(seg('t-V', '電源', [[12, '12 V'], [24, '24 V']])) + fx('θ<sub>s</sub> = 360° ÷ (2 · m · N<sub>r</sub>) = 1.8°') + fx('I = min(I<sub>r</sub>, V ÷ √(R² + (2π f<sub>e</sub> L)²))', 'c-iz') + fx('τ<sub>微步</sub> = τ<sub>保持</sub> · sin(90° ÷ 細分)', 'c-inc') + gloss([['m, N<sub>r</sub>', '相數 2、轉子齒數 50。'], ['f<sub>e</sub>', '電流每秒循環幾次：步頻 ÷ 4。'], ['R、L', `相電阻 ${STM.R} Ω、相電感 ${STM.L * 1000} mH（估計值）。`], ['I<sub>r</sub>、τ<sub>保持</sub>', `額定電流 ${STM.I} A、保持扭力 ${STM.hold} N·m（估計值）。`]]) + '<p class="small">切得細，每一小步能扛的負載就變小，定位不會無限變準。計算沒有包含反電動勢，實際高速時的扭力更低。電源電壓高，電流爬得快，所以列印機常用 24 V。</p>',
    notes: () => `<table class="steps six" id="t-fs"><tr><th>全步</th><th>A 相</th><th>B 相</th><th>電氣角</th></tr>${[['+', '0'], ['0', '+'], ['−', '0'], ['0', '−']].map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>${r[0]}</td><td>${r[1]}</td><td>${k * 90}°</td></tr>`).join('')}</table><p class="small">上面那片齒盤是 N、下面是 S，兩片錯開半個齒。紅色的極面這時候是 N，藍色是 S。動畫最快只畫每秒 240 步。</p>${photos([['motor-stepper', '實物：NEMA 17'], ['motor-stepper-2', '轉子的細齒'], ['motor-stepper-4', '驅動器']])}`, src: BOOKS.step },
];
const NAME = { brushed: '有刷馬達', bldc: '無刷馬達', servo: '伺服馬達', stepper: '步進馬達' }, FIRST = Object.fromEntries(Object.keys(NAME).map(k => [k, STEPS.findIndex(s => s.ty === k)]));
let k = 0, sync = [], XP = null, HD = null; const cur = () => STEPS[k].ty, q = id => info.querySelector('#' + id), put = (id, h, warn) => { const e = q(id); if (e) { if (e.innerHTML !== h) e.innerHTML = h; if (warn !== undefined) e.classList.toggle('warn', warn); } };
const shown = id => { const e = q(id); return e && e.offsetParent ? e : null; };
function bind(id, get, show, set) { const el = q(id); if (!el) return; const o = q('o-' + id), up = () => { el.value = get(); o.textContent = show(get()); }; up(); el.addEventListener('input', () => { set(+el.value); up(); update(); }); sync.push(up); }
function bindSeg(id, get, set) { const el = q(id); if (!el) return; const up = () => el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get())))); up(); el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { set(b.dataset.v); up(); update(); } }); sync.push(up); }
const click = (id, f) => { const e = q(id); if (e) e.addEventListener('click', () => { f(e); update(); }); };

function render() {
  const S = STEPS[k], more = (c, t, h) => `<details class="more ${c}"><summary>${t}</summary><div class="more-in">${h}</div></details>`; sync = [];
  info.innerHTML = `<div class="step-body"><h3>${S.t}</h3><p class="lab-open">${S.prob()}</p><p class="lead">${S.lead()}</p>${S.ctl()}${S.out()}${S.adv ? window.ADV.box(S.adv()) : ''}${S.notes ? more('more-notes', '補充', S.notes()) : ''}${S.src ? more('more-src', '來源', `<ul class="refs">${S.src.map(x => `<li>${x}</li>`).join('')}</ul>`) : ''}</div>`;
  window.PANEL.dress(info, { layer: 2, concept: 'motor', here: '馬達', steps: STEPS.map(s => s.t), k, go });
  info.scrollTop = 0; if (window.MSHEET) window.MSHEET.shown();
  // 有刷
  const pct = v => `${fmt(v)}%`; bind('dc-th', () => Math.round((dc.th * 180 / Math.PI % 360 + 360) % 360), v => `${fmt(v)}°`, v => { dc.th = v * Math.PI / 180; dc.free = false; dc.w = 0; });
  click('dc-free', () => { dc.free = true; dc.w = 0; if (Math.abs(dc.th - Math.PI / 2) < 0.05) dc.th = 0.3; }); click('dc-reset', () => { dc.free = false; dc.th = dc.w = 0; sync.forEach(f => f()); });
  bindSeg('d-coil', () => dc.n, v => { dc.n = +v; dc.sub = dc.n === 1 ? 3 : 4; }); bind('dc-I', () => dc.I * 100, pct, v => { dc.I = v / 100; });
  bind('d-V', () => br.V, v => `${fmt(v, 1)} V`, v => { br.V = v; }); bind('d-load', () => br.load, pct, v => { br.load = v; });
  // 無刷
  bindSeg('b-only', () => bl.only, v => { bl.only = +v; }); bindSeg('b-mode', () => bl.mode, v => { bl.mode = v; }); bind('b-spd', () => bl.spd, pct, v => { bl.spd = v; }); bind('b-beta', () => bl.beta, v => `${fmt(v)}°`, v => { bl.beta = v; });
  bind('b-kv', () => bl.kv, v => `${fmt(v)} rpm/V`, v => { bl.kv = v; }); bind('b-cells', () => bl.cells, v => `${v} 節 · ${fmt(v * 3.7, 1)} V`, v => { bl.cells = v; }); bind('b-I', () => bl.I, v => `${fmt(v)} A`, v => { bl.I = v; });
  bind('b-Ih', () => bl.Ih, v => `${fmt(v)} A`, v => { bl.Ih = v; }); bind('b-n9', () => bl.n9, v => `${fmt(v)} rpm`, v => { bl.n9 = v; });
  bind('xp-k', () => XP ? Math.round(XP.k * 100) : 0, pct, v => { XP.set(v / 100); });
  const lay = q('b-lay'); if (lay) lay.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; bl.lay[b.dataset.k] = !bl.lay[b.dataset.k]; b.setAttribute('aria-pressed', String(!!bl.lay[b.dataset.k])); });
  bl.paused = false; const pb = q('b-pause'), pt = () => { if (pb) { pb.textContent = bl.paused ? '播放' : '暫停'; pb.setAttribute('aria-pressed', String(bl.paused)); } }; const seg60 = () => (Math.floor(models.bldc.ang * 7 / (Math.PI / 3) + 1e-6) + 0.5) * Math.PI / 3; click('b-pause', () => { bl.paused = !bl.paused; if (bl.paused) bl.thI = seg60(); pt(); });
  click('b-step', () => { if (!bl.paused) bl.thI = seg60(); bl.paused = true; pt(); bl.thI += Math.PI / 3; });
  click('b-apply', () => { const o = ops(); if (!o) return; bl.kv = o.kv; bl.cells = o.cells; sync.forEach(f => f()); });
  // 伺服
  bind('s-pw', () => sv.pw, v => `${fmt(v)} µs`, v => { sv.pw = v; }); bind('s-load', () => sv.load, pct, v => { sv.load = v; }); bind('s-kp', () => sv.kp, v => fmt(v, 1), v => { sv.kp = v; }); bind('s-ratio', () => sv.ratio, v => `${fmt(v)} : 1`, v => { sv.ratio = v; }); bindSeg('s-rate', () => sv.rate, v => { sv.rate = +v; });
  // 步進：步頻滑桿是平方刻度，低速好調；上限 5,000 步/s
  bindSeg('st-mode', () => st.mode, v => { const m = models.stepper; m.phase = Math.round(m.phase / st.mode * +v); st.mode = +v; }); bind('t-rate', () => Math.round(Math.sqrt(st.rate / 5000) * 100), () => `${fmt(st.rate)} 步/s · ${fmt(stCalc().rpm, st.rate < 300 ? 1 : 0)} rpm`, v => { st.rate = Math.round(5000 * (v / 100) ** 2); }); bind('t-load', () => st.load, () => `${fmt(stCalc().load * 1000)} mN·m`, v => { st.load = v; }); bindSeg('t-V', () => st.V, v => { st.V = +v; });
  info.querySelectorAll('.p2-more').forEach(d => { d.addEventListener('toggle', update); d.addEventListener('click', () => setTimeout(update, 0)); });
  if (XP) XP.panel(q); update();
}
function go(n, instant) {
  const old = STEPS[k], ty0 = cur(); if (old.leave) old.leave(); k = Math.max(0, Math.min(STEPS.length - 1, n)); const S = STEPS[k];
  if (XP && XP.on) XP.set(0); bl.only = -1; if (S.enter) S.enter(); for (const [n, m] of Object.entries(models)) m.group.visible = n === S.ty;
  document.querySelectorAll('#mtypes [data-t]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === S.ty))); const t = $('mtitle'); if (t) t.textContent = NAME[S.ty]; mleg.hidden = S.ty !== 'brushed';
  render(); if (HD) HD.reset(); goShot(instant || ty0 !== S.ty);
}

// ---------- 每一步的數字與圖 ----------
const UPD = {
  brushed() {
    const th = ((dc.th % TAU) + TAU) % TAU, D = th * 180 / Math.PI, c = Math.cos(th), pts = f => Array.from({ length: 121 }, (_, i) => [i * 3, f(i / 120 * TAU)]), A = '#b8bfc8', x = [0, 360], xt = [0, 90, 180, 270, 360];
    if (k === 0) { plot(shown('cv-dct'), { x, y: [-1.1, 1.15], xt, yt: [-1, 0, 1], yl: '扭力（最大 = 1）', xl: '線圈角度 °', s: [{ p: pts(Math.cos), c: DCC.F }], dots: [[D, c, '#e8590c']] }); put('c-tau', `θ = ${fmt(D)}° → cos θ = <b>${fmt(c, 2)}</b>`); }
    if (k === 1) { const one = dc.n === 1, f = one ? f1 : f3, g = one ? f3 : f1; plot(shown('cv-dct'), { x, y: [0, 1.15], xt, yt: [0, 1], yl: '扭力（單匝最大 = 1）', xl: '線圈角度 °', s: [{ p: pts(g), c: A, w: 1.6 }, { p: pts(f), c: DCC.F }], dots: [[D, f(th), '#e8590c']] }); put('c-tau2', `θ = ${fmt(D)}° → |cos θ| = <b>${fmt(f1(th), 2)}</b>`); }
    if (k === 2) { const s = brCalc(), T = br.K * 12 / br.R * 1000, n = [], I = [], S = br.K * br.V / br.R; for (let i = 0; i <= 50; i++) { const t = S * i / 50, a = t / br.K + br.I0; n.push([t * 1000, Math.max(0, (br.V - a * br.R) / br.K) * 60 / TAU / 12000]); I.push([t * 1000, a / 12]); }
      plot(shown('cv-dc'), { x: [0, T], y: [0, 1.08], xt: [0, 25, 50, 75, 100], yt: [], yl: `${fmt(s.rpm)} rpm　${fmt(s.I, 1)} A`, xl: '扭力 mN·m', s: [{ p: n, c: '#3b8fd6' }, { p: I, c: '#e5484d' }], dots: [[s.tau * 1000, s.rpm / 12000, '#3b8fd6'], [s.tau * 1000, s.I / 12, '#e5484d']], v: s.tau * 1000 });
      put('c-v', `${fmt(br.V, 1)} = ${fmt(s.I, 2)} · ${br.R} + ${br.K} · ${fmt(s.w)}`); put('c-t', `= <b>${fmt(s.tau * 1000, 1)} mN·m</b>`); put('r-pout', `${fmt(s.pout, 1)} W`); put('r-eff', `${fmt(s.pin ? s.pout / s.pin * 100 : 0)}%`); }
  },
  bldc() {
    const m = models.bldc, th = ((m.ang % TAU) + TAU) % TAU, thE = ((m.ang * 7) % TAU + TAU) % TAU, deg = v => fmt(v * 180 / Math.PI), beta = bl.beta * Math.PI / 180, S = section(), V = bl.cells * 3.7;
    if (k === 4) { put('r-thm', `${deg(th)}°`); put('r-the', `${fmt(th * 7 * 180 / Math.PI)}°`); put('c-fe', `每分鐘 7,000 轉 → 7 × 7,000 ÷ 60 = <b>${fmt(7 * 7000 / 60)} Hz</b>`); }
    if (k === 5) { const i = ((Math.floor((bl.paused ? bl.thI : thE) / (Math.PI / 3)) % 6) + 6) % 6, r = SIX[i]; put('r-on', `${r.p} 接正、${r.n} 接負`); put('r-float', `${r.f} 相`); info.querySelectorAll('#t-six tr[data-k]').forEach(t => t.classList.toggle('on', +t.dataset.k === i)); put('c-six', `每分鐘 7,000 轉 → <b>${fmt(42 * 7000 / 60)} 次</b>`); }
    if (k === 6) { const w = shown('cv-wave'); if (w) EM.drawWaves(w, S); const d = shown('cv-dq'); if (d) EM.drawPhasor(d, S); const r = EM.ripple(bl.mode, beta), o = EM.ripple(bl.mode === 'foc' ? 'six' : 'foc', beta); put('r-rip', `${fmt(r.pct, 1)}%`); put('r-rip2', `${fmt(o.pct, 1)}%`); put('c-dq', `i<sub>q</sub> = |i| · cos ${bl.beta}° = <b>${fmt(Math.cos(beta), 3)} |i|</b>`); }
    if (k === 7) { const R = rewind(bl.kv).R, kt = 60 / (TAU * bl.kv), n0 = bl.kv * V, nM = 3000 * 22.2, tM = 60 / (TAU * 300) * 50, a = [], b = []; for (let x = 300; x <= 3000; x += 50) { a.push([x, x * V / nM]); b.push([x, 60 / (TAU * x) * bl.I / tM]); }
      plot(shown('cv-kv'), { x: [300, 3000], y: [0, 1.05], xt: [500, 1000, 1500, 2000, 2500, 3000], yt: [], yl: '各以最大值為滿格', xl: 'KV', s: [{ p: a, c: '#d9480f' }, { p: b, c: '#3b8fd6' }], dots: [[bl.kv, n0 / nM, '#d9480f'], [bl.kv, kt * bl.I / tM, '#3b8fd6']], v: bl.kv });
      put('r-n0', `${fmt(n0)} rpm`); put('r-tq', `${fmt(kt * bl.I * 1000)} mN·m`); put('c-n0', `= ${fmt(bl.kv)} · ${fmt(V, 1)} = <b>${fmt(n0)} rpm</b>`); put('c-kt', `= <b>${fmt(kt * 1000, 2)} mN·m/A</b>`); put('c-km', `= <b>${fmt(kt / Math.sqrt(R), 4)} N·m/√W</b>`); }
    if (k === 8) { const fe = PM.I0 * bl.n9 / PM.kv, cu = bl.Ih ** 2 * PM.R, X = Array.from({ length: 53 }, (_, i) => i); plot(shown('cv-loss'), { x: [0, 52], y: [0, 190], xt: [0, 10, 20, 30, 40, 50], yt: [0, 50, 100, 150], yl: '熱 W', xl: '電流 A', s: [{ p: X.map(i => [i, fe]), c: '#5b6573' }, { p: X.map(i => [i, i * i * PM.R]), c: '#e5484d' }, { p: X.map(i => [i, i * i * PM.R + fe]), c: '#d9a08a', w: 1.5, dash: [4, 4] }], dots: [[bl.Ih, fe, '#5b6573'], [bl.Ih, cu, '#e5484d']], v: bl.Ih }); put('r-pcu', `${fmt(cu)} W`); put('r-pfe', `${fmt(fe)} W`); }
    if (k === 9) { const o = ops(), mdl = { kv: bl.kv, V, ...rewind(bl.kv), pts: [] }, e = shown('cv-eff'); if (o) { mdl.load = { n: o.hover.n, q: o.hover.q }; mdl.pts.push({ n: o.hover.n, q: o.hover.q, label: '懸停' }, { n: o.full.n, q: o.full.q, label: '滿油門' }); } if (e) EM.drawEffMap(e, mdl);
      const h = o && EM.effAt(mdl, o.hover.n, o.hover.q), f = o && EM.effAt(mdl, o.full.n, o.full.q); put('r-ef', f ? `${fmt(f.eta * 100)}%` : '轉不到'); put('r-if', f ? `${fmt(f.I)} A` : '—'); put('r-eh', h ? `${fmt(h.eta * 100)}%` : '轉不到'); put('r-ih2', h ? `${fmt(h.I, 1)} A` : '—'); put('c-eta', h ? `懸停：${fmt(h.Pout)} W ÷ ${fmt(h.Pin)} W = <b>${fmt(h.eta * 100, 1)}%</b>` : ''); }
  },
  servo() {
    const s = svCalc(), h = sv.h, t = sv.t; plot(shown('cv-sv'), { x: [t - 3, t], y: [-110, 110], xt: [], yt: [-90, 0, 90], yl: '角度 °', xl: '最近 3 秒', s: [{ p: h.length ? h.map(r => [r[0], r[1]]) : [[0, 0]], c: '#9aa6b4', dash: [4, 3] }, { p: h.length ? h.map(r => [r[0], r[2]]) : [[0, 0]], c: '#d9480f' }] });
    put('r-tgt', `${fmt(s.tgt)}°`); put('r-ang', `${fmt(sv.angle)}°`); put('c-ang', `= <b>${fmt(s.tgt)}°</b>`); put('c-p', `= <b>${fmt(sv.hold, 2)}</b>`); put('c-g', `= <b>${fmt(s.tOut, 2)} N·m</b>（${fmt(s.tOut / 9.81 * 100, 1)} kg·cm），轉 60° 要 ${fmt(60 / s.w0, 2)} 秒`);
    put('r-ess', `${fmt(Math.min(s.ess, 180), 1)}°`); put('r-st', s.g < 1 ? '平順到位' : s.g < 2 ? '晃幾下才停' : '一直抖', s.g >= 1);
    const cp = shown('cv-pwm'); if (cp) { const r = Math.min(devicePixelRatio, 2), w = cp.clientWidth, H = cp.clientHeight, cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--ink'), mu = cs.getPropertyValue('--muted'); if (cp.width !== Math.round(w * r)) { cp.width = Math.round(w * r); cp.height = Math.round(H * r); } const g = cp.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, H); const X = us => 10 + us / 40000 * (w - 20), top = 22, bot = H - 24;
      g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, bot); for (const a of [0, 20000]) { g.lineTo(X(a), bot); g.lineTo(X(a), top); g.lineTo(X(a + sv.pw), top); g.lineTo(X(a + sv.pw), bot); } g.lineTo(w - 10, bot); g.stroke(); g.font = '11px "IBM Plex Mono", monospace'; g.fillStyle = ink; g.fillText(`${sv.pw} µs`, X(sv.pw) + 5, top + 10); g.fillStyle = mu; g.textAlign = 'center'; g.fillText('0', X(0) + 4, H - 7); g.fillText('20 ms', X(20000), H - 7); g.fillText('40 ms', X(40000) - 16, H - 7); }
  },
  stepper() {
    const s = stCalc(), P = V => Array.from({ length: 151 }, (_, i) => [i * 10, tauAt(i * 10, V) * 1000]); plot(shown('cv-tn'), { x: [0, 1500], y: [0, 430], xt: [0, 500, 1000, 1500], yt: [0, 200, 400], yl: '扭力 mN·m', xl: '轉速 rpm', s: [{ p: P(st.V), c: '#3b8fd6' }, { p: [[0, s.load * 1000], [1500, s.load * 1000]], c: '#e5484d', dash: [4, 3], w: 1.6 }], dots: [[s.rpm, s.load * 1000, s.slip ? '#e5484d' : '#e8590c']], v: s.rpm });
    put('r-state', s.slip ? '失步了' : '跟得上', s.slip); put('c-iz', `= <b>${fmt(s.avail / STM.hold * STM.I, 2)} A</b> → 扭力 ${fmt(s.avail * 1000)} mN·m`); put('c-inc', `= <b>${fmt(s.inc * 1000)} mN·m</b>`); const i = ((Math.round(models.stepper.phase / st.mode) % 4) + 4) % 4; info.querySelectorAll('#t-fs tr[data-k]').forEach(r => r.classList.toggle('on', +r.dataset.k === i));
  },
};
const update = () => UPD[cur()](), section = () => ({ thM: models.bldc.ang, thI: bl.paused ? bl.thI : undefined, mode: bl.mode, I: bl.load / 100, beta: bl.beta * Math.PI / 180, p: 7, slots: 12, only: bl.only >= 0 ? bl.only : null, L: bl.lay });

// ---------- 動作 ----------
const slow = reduceMotion ? 0.3 : 1;
const TICK = {
  brushed(dt) {
    const m = models.brushed, u = dc.sub, H = HD.H, live = H.brush < 0.012 || u === 2, E = live ? 1 : 0;   // 碳刷拉開就斷電
    m.coil1.visible = u <= 3; m.coil3.visible = u >= 4; m.comm1.core.visible = u >= 3; m.comm1.forEach(c => { c.mesh.visible = u === 3; }); m.comm3.forEach(c => { c.mesh.visible = u >= 4; }); m.brushes.visible = u >= 3; m.arm.visible = u === 2;
    m.field.children.forEach(o => { if (o.material) o.material.opacity = o.geometry.type === 'CylinderGeometry' ? 0.42 : 1; });
    if (u === 2 && dc.free) { const tq = 9 * dc.I * Math.cos(dc.th) - 0.9 * dc.w; dc.w += tq * dt; dc.th += dc.w * dt; }
    else if ((u === 3 || u === 4) && !H.turn) { const f = u === 3 ? (Math.abs(Math.cos(dc.th)) < 0.1 ? 0 : f1(dc.th)) : f3(dc.th), tq = 9 * dc.I * f * E - 2.4 * dc.w; dc.w += tq * dt * slow; dc.th += dc.w * dt * slow; }   // 一組線圈停在死點就起不了步
    else if (u === 5) dc.th += dt * Math.min(brCalc().w, 1200) / 1200 * 9 * slow;
    m.rotor.rotation.z = dc.th; const sgn = u === 2 ? dc.I : (Math.cos(dc.th) >= 0 ? 1 : -1) * Math.max(0.2, dc.I);
    const P = m.path, L = []; let tot = 0; for (let i = 0; i < P.length - 1; i++) { const l = P[i].distanceTo(P[i + 1]); L.push(l); tot += l; }
    m.dots.forEach(d => { d.visible = live; d.userData.s = ((d.userData.s + sgn * dt * 0.35 * slow) % 1 + 1) % 1; let x = d.userData.s * tot, i = 0; while (i < L.length - 1 && x > L[i]) { x -= L[i]; i++; } d.position.lerpVectors(P[i], P[i + 1], Math.min(1, x / L[i])); d.quaternion.setFromUnitVectors(UP, P[i + 1].clone().sub(P[i]).normalize().multiplyScalar(Math.sign(sgn) || 1)); });
    m.comm1.forEach((c, i) => tint(c.mat, live && (Math.cos(dc.th) >= 0) === (i === 0) ? C.N : '#5b6573'));
    const near = (a0, i) => (((a0 - dc.th - (i * TAU / 3 - Math.PI / 3)) % TAU) + TAU) % TAU < TAU / 3; m.comm3.forEach((c, i) => tint(c.mat, live && near(0, i) ? C.N : near(Math.PI, i) ? '#5b6573' : C.copper));
    m.coil3.children.forEach((g, i) => { const on = live && Math.abs(Math.cos(dc.th + i * TAU / 3)) > 0.25; g.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) tint(o.material, on ? DCC.I : DCC.wire); }); });
    m.forces.forEach(a => { a.visible = false; }); const side = (i, x, y, s) => { const len = 0.26 * Math.abs(s) * E; if (len > 0.02) aim(m.forces[i], new THREE.Vector3(x, y, 0.16), new THREE.Vector3(0, Math.sign(s), 0), len); };
    if (u <= 3) { const c = Math.cos(dc.th) * m.RC, s = Math.sin(dc.th) * m.RC; side(0, c, s, sgn); side(1, -c, -s, -sgn); } else if (u === 4) for (let i = 0; i < 3; i++) { const a = dc.th + i * TAU / 3, c = Math.cos(a), on = Math.abs(c) > 0.25 ? Math.sign(c) * dc.I : 0, r = m.RC * 0.92; side(2 * i, r * c, r * Math.sin(a), on); side(2 * i + 1, -r * c, -r * Math.sin(a), -on); }
    m.flow.forEach(c => { c.userData.off = (c.userData.off + dt * 0.25 * slow) % 1; c.position.x = -0.34 + c.userData.off * 0.68; });
    if (u === 2 && dc.free) { const s = q('dc-th'), o = q('o-dc-th'), D = Math.round((dc.th * 180 / Math.PI % 360 + 360) % 360); if (s) { s.value = D; o.textContent = `${D}°`; } } return (u === 2 && dc.free) || u === 3 || u === 4;
  },
  bldc(dt, raw) {
    const m = models.bldc, sec = STEPS[k].shot.top; const bt = bl.beta * Math.PI / 180, bat = bl.cells * 3.7;
    // 外殼轉多快：第 7 步跟著當下的扭力（起伏放大，看得出頓挫），第 8 步 ∝ 空載轉速減掉電阻吃掉的電壓，第 9 步 ∝ 轉速，第 10 步是滿油門時槳轉得到的轉速
    const rate = k === 6 ? 0.56 * (Math.max(0, EM.torque(m.ang * 7, bl.mode, bt)) / 1.05) ** 4 : k === 7 ? bl.kv * Math.max(0, bat - bl.I * rewind(bl.kv).R) / 28860 * 1.6 : k === 8 ? bl.n9 / 20000 * 1.2 : k === 9 ? HD.full().k * 5 : bl.spd / 100 * 1.6 * (k === 5 ? 0.35 : 1);
    if (HD.H.turn) m.w = 0; else if (bl.paused && k === 5) { const e = EM.emf(m.ang * 7), c = EM.currents(bl.thI, 'six', 1, 0), h = dt / 4; for (let i = 0; i < 4; i++) { const e2 = i ? EM.emf(m.ang * 7) : e; m.w = (m.w || 0) + ((e2[0] * c[0] + e2[1] * c[1] + e2[2] * c[2]) / 1.5 * 14 - 7 * (m.w || 0)) * h; m.ang += m.w * h; } }   // 電流停著不換：磁場不動，外殼被吸到對齊的位置
    else m.ang += dt * rate * slow; m.rotor.rotation.y = m.ang;
    const I = EM.currents(bl.paused ? bl.thI : m.ang * 7, bl.mode, bl.load / 100, bl.beta * Math.PI / 180), hot = Math.min(1, (k === 9 ? HD.full().I ** 2 * HD.full().R : bl.Ih ** 2 * PM.R) / 150);
    m.coils.forEach(c => { if (bl.heat || k === 9) { tint(c.mat, mix(C.copper, HOT, hot)); return; } const F = bl.only >= 0 && c.x !== bl.only ? 0 : Math.min(1, Math.abs(c.s * I[c.x]) * 1.15); tint(c.mat, sec ? mix(c.base, OFF, 0.72 * (1 - F)) : mix(c.base, OFF, 0.22 * (1 - F))); });
    const want = sec ? 1 : 0; m.cutK = (m.cutK || 0) + Math.sign(want - (m.cutK || 0)) * Math.min(Math.abs(want - (m.cutK || 0)), raw / 0.6);
    CUT.constant = m.cutK > 0.001 ? 0.12 * (1 - m.cutK) + 0.0005 : 10; m.card.material.opacity = Math.max(0, (m.cutK - 0.4) / 0.6); m.card.visible = m.cutK > 0.4; m.outlines.forEach(o => { o.visible = m.cutK < 0.02; }); m.under.forEach(o => { o.visible = m.cutK < 0.4; });
    if (m.card.visible) { EM.drawSection(m.cv, Object.assign(section(), { solid: true })); m.tex.needsUpdate = true; } return k >= 4 && k <= 6;
  },
  servo(dt) {
    const m = models.servo, s = svCalc(), a0 = sv.angle, h = 1 / 600; let left = dt * (reduceMotion ? 0.5 : 1); sv.t += dt;
    while (left > 0 && !HD.H.turn) { const d = Math.min(h, left); left -= d; sv.tAcc += d; if (sv.tAcc >= s.Ts) { sv.tAcc -= s.Ts; sv.hold = Math.max(-1, Math.min(1, s.K * (s.tgt - sv.angle))); } sv.angle = Math.max(-120, Math.min(120, sv.angle + s.w0 * (sv.hold - s.L) * d)); }   // 每 Ts 依誤差更新一次驅動量
    const dA = (sv.angle - a0) * Math.PI / 180, r = [12, -3, -3, 1]; m.out.rotation.y = -sv.angle * Math.PI / 180; m.gears.forEach((g, i) => { g.grp.rotation.y -= dA * r[i]; }); sv.h.push([sv.t, s.tgt, sv.angle]); while (sv.h.length > 2 && sv.h[0][0] < sv.t - 3) sv.h.shift(); return true;
  },
  stepper(dt) {
    const m = models.stepper, s = stCalc(), vis = Math.min(st.rate, 240) * slow; if (s.slip) m.phase += Math.sin(performance.now() / 30) * 0.02; else m.phase += vis * dt * st.mode;   // 失步：原地抖
    const th = (st.mode === 16 ? m.phase : Math.floor(m.phase + 1e-6)) / st.mode * Math.PI / 2, IA = Math.cos(th), IB = Math.sin(th); m.rotor.rotation.y = m.P / 2 + th / TAU * m.P + HD.H.off;
    m.poles.forEach(p => { const I = (p.ph === 'A' ? IA : IB) * p.sign, on = Math.abs(I) > 0.15; dim(p.fmat, I > 0 ? C.N : C.S, on, 0.85); dim(p.cmat, p.base, on, 0.62); }); return st.rate < 30;
  },
};
const P3 = (r, a, y) => [r * Math.cos(a), y, -r * Math.sin(a)];
const LABEL = {
  0: [['磁鐵 N', [-0.42, 0.33, 0]], ['磁鐵 S', [0.42, 0.33, 0]]], 1: [['換向器', [0, 0.07, 0.42]], ['碳刷', [0.13, 0.05, 0.42]]],
  3: [['磁鐵（跟外殼一起轉）', P3(0.97 * RW, -1.9, -0.02)], ['線圈', P3(0.5 * RW, -0.52, 0.09)], ['鐵芯', P3(0.69 * RW, -1.57, 0.075)], ['外殼（剖開）', P3(0.97 * RW, 2, 0.11)]],
  8: [['線圈', P3(0.5 * RW, -0.52, 0.09)], ['矽鋼片疊成的鐵芯', P3(0.69 * RW, -1.57, 0.075)]],
  10: [['有刷馬達', [-0.24, -0.12, 0.12]], ['減速齒輪', [-0.08, 0.13, 0.17]], ['電位器', [0.13, -0.16, 0.1]], ['擺臂', [0.3, 0.24, 0.02]]],
  11: [['A 相', P3(0.24, -Math.PI / 2, 0.16)], ['B 相', P3(0.24, -Math.PI / 4, 0.16)]],
};

// ---------- 鏡頭 ----------
let tween = null; const V = a => new THREE.Vector3(...a);
function shotVec() { if (XP && XP.on) return XP.shot(); const s = STEPS[k].shot, t = Math.tan(camera.fov * Math.PI / 360); if (s.top) { const nar = stage.clientWidth < 620, d = Math.max(s.r * (nar ? 1.2 : 1) / t, s.r / (t * camera.aspect)) * 1.04, c = V(s.t); if (nar) c.z += 0.07; return { p: new THREE.Vector3(0, 0.95, 0.31).normalize().multiplyScalar(d).add(c), t: c }; }   // 手機下緣有工具列，往上讓一點
  const T = V(s.t), d = V(s.p).sub(T), f = Math.max(1, (s.wide || 1.12) / camera.aspect); return { p: T.clone().addScaledVector(d, f), t: T }; }   // 直的畫面往後退，左右才放得下
function goShot(now) { const v = shotVec(); if (now || reduceMotion) { camera.position.copy(v.p); controls.target.copy(v.t); controls.update(); tween = null; } else tween = { p0: camera.position.clone(), t0: controls.target.clone(), p: v.p, t: v.t, k: 0 }; }
controls.addEventListener('start', () => { tween = null; });

// ---------- 圖例、標籤、工具列、爆炸圖 ----------
document.querySelectorAll('#mtypes [data-t]').forEach(b => b.addEventListener('click', () => go(FIRST[b.dataset.t], true)));
const mleg = document.createElement('div'); mleg.className = 'mlegend'; mleg.innerHTML = [[DCC.B, '磁場'], [DCC.I, '電流'], [DCC.F, '受力'], ['#e03131', 'N 極、接正'], ['#1971c2', 'S 極']].map(([c, t]) => `<span style="--c:${c}">${t}</span>`).join(''); stage.appendChild(mleg);
const layer = document.createElement('div'); layer.className = 'stage-labels'; stage.appendChild(layer); const els = [];
function drawLabels() { const L = XP.on ? [] : LABEL[k] || [], w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3(); while (els.length < L.length) { const e = document.createElement('div'); e.className = 'slab lab-l'; layer.appendChild(e); els.push(e); }
  els.forEach((e, i) => { const it = L[i]; if (it) v.set(...it[1]).project(camera); if (!it || tween || v.z > 1) { e.style.display = 'none'; return; } e.style.display = ''; if (e.textContent !== it[0]) e.textContent = it[0]; e.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; }); if (window.fixLabels) window.fixLabels(els.filter(e => e.style.display !== 'none'), w, h); }
const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.innerHTML = '<button type="button" class="tool-btn">⟲ 重設視角</button>'; bar.firstChild.addEventListener('click', () => goShot()); bar.prepend($('mtypes')); stage.appendChild(bar);
XP = initExplode({ scene, camera, canvas, stage, M, C, RW, EM, OR, LAM, busy: () => !!tween, goShot, hideMain: h => { models.bldc.group.visible = !h && cur() === 'bldc'; } });

HD = motorHand({ renderer, scene, camera, active, reduce: reduceMotion, M, models, OR, RW, C, dc, br, bl, sv, st, PM, step: () => k, resync: () => { sync.forEach(f => f()); update(); }, XP: () => XP, aim, ops });

// ---------- 連結：{ step } 直接到那一步；{ type, step, from } 是舊網址（四種馬達各自編號） ----------
const OLD = { brushed: [0, 0, 0, 1, 1, 2], bldc: [3, 4, 5, 5, 6, 7, 9], servo: [10], stepper: [11], compare: [9] };
function take() { if (!active() || !window.LINK) return; const p = window.LINK.take('motor'); if (!p) return; if (p.from) { const o = ops(); if (o) { bl.kv = o.kv; bl.cells = o.cells; } } const L = p.type && OLD[p.type]; go(L ? L[Math.min(L.length - 1, +p.step || 0)] : +p.step || 0, true); }
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); outlineMat.uniforms.px.value = w < 620 ? 0.5 : 0.8; goShot(true); }
go(0, true); new ResizeObserver(resize).observe(stage); resize(); addEventListener('hashchange', () => setTimeout(take, 0)); take();
const clock = new THREE.Clock(), SH = { brushed: [1.6, 1.4], bldc: [0.98, 0.86], servo: [1.35, 0.8], stepper: [1.05, 0.95] }; let tU = 0;
guardLoop(renderer, canvas, () => {
  let raw = clock.getDelta(); const dt = Math.min(raw, 0.05); if (document.hidden || !active()) return; renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1);
  raw = Math.min(0.3, raw); const live = TICK[cur()](dt, raw); HD.tick(dt); tU += dt; if (live && tU > 0.06) { tU = 0; update(); } XP.tick();
  if (tween) { tween.k = Math.min(1, tween.k + raw / 0.9); const e = 1 - (1 - tween.k) ** 3; camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  shade.position.y = (XP.on ? XP.floor : models[cur()].floor) + 0.002; shade.scale.set(...(XP.on ? [0.85, 0.75] : SH[cur()]), 1); controls.update(); renderer.render(scene, camera); drawLabels();
});
window.MOTOR_DBG = renderer; window.MOTOR_LAB = { go, models, scene, renderer, bl, dc, sv, st, get k() { return k; }, get XP() { return XP; }, get HD() { return HD; } };   // 測試用
