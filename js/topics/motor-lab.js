// 原理圖鑑｜馬達（第 2 層元件頁，#motor、data-goto="motor:步驟"）。十二步：
// 有刷 1 一圈線圈 → 2 換向器 → 3 負載與轉速；無刷 4 構造（爆炸圖）→ 5 繞組與極對 → 6 六步換相 → 7 正弦驅動 → 8 KV 與扭矩 → 9 發熱 → 10 選馬達；11 伺服；12 步進
// 電流生磁、導線受力、反電動勢在 #magnet；換相怎麼由電晶體做到在 #esc。模型在 motor-models.js，剖面圖與效率地圖在 motor-em.js。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { droneKit, tint } from './drone-kit.js?v=1500';
import { motorModels, C, DCC, RW, LAM } from './motor-models.js?v=1500';
import * as EM from './motor-em.js?v=1500';
import { limitZoom } from './zoom-limit.js?v=1500';
import { guardLoop } from './loop-guard.js?v=1500';
import { initExplode } from './motor-explode.js?v=1500';
import { motorHand } from './motor-hand.js?v=1500';
import { plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1500';
import { take as tk, pt as P, todo, why, did, bindParts } from './explain.js?v=1500';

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
// 同一顆馬達改繞不同圈數：電阻 ∝ 1/KV²、電流 ∝ KV（同樣的銅重、同樣的扭矩，銅線的熱不變）
const rewind = kv => ({ R: PM.R * (PM.kv / kv) ** 2, I0: PM.I0 * kv / PM.kv, Imax: PM.Imax * kv / PM.kv });
const ops = () => { try { return window.droneMotorOps ? window.droneMotorOps() : null; } catch (e) { return null; } };   // 無人機頁目前的懸停、滿油門工作點
const dc = { sub: 2, n: 1, B: 1, I: 1, th: 0, w: 0, free: false }, br = { V: 12, load: 20, R: 1.2, K: 0.01, I0: 0.08 };    // 12 V 小型有刷馬達（估計值）
const bl = { sub: 0, lay: {}, spd: 30, kv: PM.kv, cells: 6, I: 10, Ih: 20, n9: 20000, load: 70, mode: 'foc', beta: 0, only: -1, paused: false };
// 伺服（估計值）：馬達堵轉 15 mN·m、空載 12,000 rpm、齒輪效率 0.7；類比伺服每 20 ms 更新一次驅動量
const SVM = { tm: 0.015, n0: 12000, eta: 0.7 }, sv = { pw: 2000, kp: 6, load: 20, ratio: 270, rate: 50, angle: 0, hold: 0, tAcc: 0, t: 0, h: [] };
const svCalc = () => { const w0 = 360 * SVM.n0 / 60 / sv.ratio, K = sv.kp / 90, Ts = 1 / sv.rate, L = sv.load / 100; return { tOut: SVM.tm * sv.ratio * SVM.eta, w0, K, Ts, L, g: Ts * w0 * K, ess: L / K, tgt: (sv.pw - 1500) / 1000 * 90 }; };
// 步進（常見 NEMA 17，估計值）：保持扭矩 0.40 N·m、額定 1.7 A、相電阻 1.5 Ω、相電感 2.8 mH
const STM = { hold: 0.40, I: 1.7, R: 1.5, L: 0.0028 }, st = { mode: 1, rate: 8, load: 30, V: 24 };
const tauAt = (rpm, V) => STM.hold * Math.min(STM.I, V / Math.hypot(STM.R, TAU * rpm * 6 / 1.8 / 4 * STM.L)) / STM.I;
const stCalc = () => { const rpm = st.rate * 1.8 / 6, avail = tauAt(rpm, st.V), load = STM.hold * st.load / 100; return { rpm, avail, load, slip: load > avail, inc: STM.hold * Math.sin(Math.PI / 2 / st.mode) }; };
const f1 = th => Math.abs(Math.cos(th)), f3 = th => { let s = 0; for (let k = 0; k < 3; k++) { const c = Math.cos(th + k * TAU / 3); if (Math.abs(c) > 0.25) s += Math.abs(c); } return s / 2; };
const brCalc = () => { const stall = br.K * br.V / br.R, tau = stall * br.load / 100, I = tau / br.K + br.I0, w = Math.max(0, (br.V - I * br.R) / br.K); return { stall, tau, I, w, rpm: w * 60 / TAU, pout: tau * w, pin: br.V * I }; };
// 六段各是哪相接 +、哪相接 −、哪相空著
const SIX = Array.from({ length: 6 }, (_, k) => { const c = EM.currents(k * Math.PI / 3, 'six', 1, 0); return { p: EM.PH[c.findIndex(v => v > 0.1)], n: EM.PH[c.findIndex(v => v < -0.1)], f: EM.PH[c.findIndex(v => Math.abs(v) < 0.1)] }; });

// ---------- 說明欄 ----------
const go$ = (h, k, t) => `<a href="#${h}" data-goto="${h}:${k}">${t}</a>`, cv = (id, l, h) => `<canvas class="lab-cv" id="${id}"${h ? ` style="height:${h}px"` : ''} role="img" aria-label="${l}"></canvas>`;
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`, fx = (m, id) => `<div class="fx"><span class="main">${m}</span>${id ? `<span class="calc" id="${id}"></span>` : ''}</div>`, btns = a => `<div class="ctl-row">${a.map(([id, t]) => `<button type="button" class="tool-btn" id="${id}">${t}</button>`).join('')}</div>`;
const photos = a => window.photoThumb ? `<div class="ph-row">${a.map(([k, t]) => window.photoThumb(k, t)).join('')}</div>` : '', PHK = () => key([[EM.PH_COL[0], 'A 相'], [EM.PH_COL[1], 'B 相'], [EM.PH_COL[2], 'C 相'], [EM.N_COL, 'N 極'], [EM.S_COL, 'S 極'], ['#2f9e44', '磁鐵受力']]);
const LAYS = [['force', '受力箭頭'], ['label', '相別與極性'], ['cur', '電流方向 ⊙⊗'], ['flux', '氣隙磁通']], chips = () => `<div class="lay-chips" id="b-lay" role="group" aria-label="剖面顯示項目"><span>剖面上顯示</span>${LAYS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${!!bl.lay[k]}">${l}</button>`).join('')}</div><p class="small">實心的線圈有通電，空心的沒有。齒上的紅、藍是它這時候的磁極。</p>`;
const BOOKS = { brushless: ['延伸閱讀（尚未逐條核對原文）：D. Hanselman, <i>Brushless Permanent Magnet Motor Design</i>, 2nd ed., 2006', 'R. Krishnan, <i>Permanent Magnet Synchronous and Brushless DC Motor Drives</i>, CRC Press, 2010', 'J. R. Hendershot, T. J. E. Miller, <i>Design of Brushless Permanent-Magnet Machines</i>, 2010'], servo: ['延伸閱讀（尚未逐條核對原文）：K. Ogata, <i>Modern Control Engineering</i>, 5th ed., 2010', 'G. F. Franklin 等, <i>Digital Control of Dynamic Systems</i>, 3rd ed., 1998'], step: ['延伸閱讀（尚未逐條核對原文）：T. Kenjo, A. Sugawara, <i>Stepping Motors and Their Microprocessor Controls</i>, 2nd ed., 1994', 'P. P. Acarnley, <i>Stepping Motors</i>, 4th ed., IET, 2002'] };
const VIEW3 = { p: [1.15, 0.95, 1.45], t: [0, 0.03, 0] }, TOP = { top: true, r: 0.43, t: [0, 0, 0] }, DCV = { p: [0.62, 0.86, 1.98], t: [0, -0.05, 0] }, DCB = { p: [0.68, 0.84, 2.3], t: [0, -0.13, 0.04] };

const STEPS = [
  { ty: 'brushed', s: '一圈線圈', t: '一圈線圈只會轉半圈', enter: () => { dc.sub = 2; dc.free = false; dc.th = dc.w = 0; }, shot: DCV,
    take: '通電的線圈在磁場裡會轉動。轉到直立的位置，扭矩變成零，線圈就停在那裡。',
    p: () => `${P('coil', '銅線圈', DCC.wire)}夾在兩塊${P('mag', '磁鐵', C.N)}中間，跟著${P('shaft', '轉軸', C.shaft)}轉。通電後，一邊被往上推，另一邊被往下推，${P('force', '綠色箭頭', DCC.F)}就是這兩個力。力的來源見${go$('magnet', 2, '電磁力')}。`,
    todo: [{ do: '把線圈轉到 60°', see: '兩個力沒有變小，扭矩只剩最大值的一半。' }, { do: '再轉到 90°', see: '線圈直立，扭矩是 0。這個位置叫死點（dead point）。' }, { do: '按「放開線圈」', see: '線圈衝過 90° 又被推回來，來回擺幾次後停下。' }],
    ctl: () => box(ctl('dc-th', '線圈角度', 0, 180, 1)) + btns([['dc-free', '放開線圈'], ['dc-reset', '回到 0°']]), out: () => cv('cv-dct', '扭矩隨角度變化') + key([[DCC.F, '扭矩'], ['#e8590c', '線圈現在的角度']]),
    why: () => ['死點為什麼沒有扭矩', `<p>扭矩等於力乘上${go$('torque', 0, '力臂')}。電流和磁場不變，兩個力就一直朝上和朝下。線圈平躺時力臂最長，越接近直立力臂越短，到了 90°，兩個力都對準轉軸，因此推不動。轉過頭以後，同樣的力變成往回推，線圈只能停在死點。</p>`],
    adv: () => fx('τ = 2 · F · r · cos θ', 'c-tau') + gloss([['τ', '扭矩（torque，N·m）。圖上以最大值為 1。'], ['F', '每一邊受到的力（N）。'], ['r', '導線到轉軸的距離（m）。'], ['θ', '線圈平面和磁場的夾角（°）。']]) },
  { ty: 'brushed', s: '換向器', t: '換向器與碳刷', enter: () => { dc.sub = dc.n === 1 ? 3 : 4; dc.free = false; dc.w = 0; dc.th = 0.3; }, shot: DCB,
    take: '換向器每半圈把線圈的電流對調一次，扭矩因此一直朝同一個方向，線圈可以連續轉動。',
    p: () => `線圈的兩端焊在${P('comm', '換向器', C.copper)}（commutator）的銅片上，銅片跟著軸轉。兩塊固定的${P('brush', '碳刷', '#3d4652')}（brush）壓在銅片外面供電。線圈轉過死點時，每片銅片剛好換一塊碳刷接觸，電流就反過來。`,
    todo: [{ do: '按「停在死點再放手」', see: '兩塊碳刷正對銅片的縫隙，線圈沒有電，起動不了。' }, { do: '線圈換成「三組」，再按一次', see: '總有線圈不在死點，馬上就轉起來。' }, { do: '把右邊的碳刷往外拉，拉住一下', see: '電路斷開，扭矩消失，線圈慢慢停下。' }],
    ctl: () => box(seg('d-coil', '線圈', [[1, '一組'], [3, '三組']]) + ctl('dc-I', '電流', 20, 100, 1)) + btns([['d-dead', '停在死點再放手']]), out: () => cv('cv-dct', '一組與三組線圈的扭矩') + key([[DCC.F, '現在這種'], ['#b8bfc8', '另一種'], ['#e8590c', '現在的角度']]),
    why: () => ['為什麼要用三組線圈', '<p>只有一組時，扭矩每半圈降到零一次，靠轉動的慣性才衝得過去，停在死點就無法起動。三組線圈互相錯開 120°，一組接近死點時，另外兩組正在出力，合起來最低還有最大值的八成多。碳刷一直摩擦銅片，會磨短，也會產生火花，所以是需要更換的零件。</p>'],
    adv: () => fx('τ = 2 · F · r · |cos θ|', 'c-tau2') + '<p class="small">扭矩以單匝的最大值為 1。正在換邊的那一組會短暫斷電。換向器上紅色的一片接正極，深色的一片接負極。</p>', notes: () => photos([['motor-coreless', '微型四旋翼的空心杯有刷馬達']]) + '<p class="small">一百公克以下的小型四旋翼多半用空心杯有刷馬達，飛控直接調電壓就能控制轉速。</p>' },
  { ty: 'brushed', s: '負載與轉速', t: '負載、轉速與電流', enter: () => { dc.sub = 5; br.V = 12; br.load = 20; }, shot: DCB,
    take: '負載越重，馬達轉得越慢，電流越大。電壓決定空轉的轉速，負載決定電流。',
    p: () => `兩塊${P('jaw', '膠墊', '#d9480f')}夾住${P('shaft', '轉軸', C.shaft)}，夾得越緊，馬達要出的扭矩越大。轉動中的${P('coil', '線圈', DCC.wire)}會產生${go$('magnet', 4, '反電動勢')}，方向和電池的電壓相反。`,
    todo: [{ do: '負載降到 0%', see: '轉速升到 11,367 rpm，電流只剩 0.1 A。' }, { do: '把膠墊往下壓，負載到 100%', see: '軸停住，電流衝到 10.1 A，這叫堵轉（stall）。' }, { do: '負載回到 0%，電壓降到 6 V', see: '空轉轉速剩一半，5,638 rpm。' }],
    ctl: () => box(ctl('d-load', '負載（佔堵轉扭矩）', 0, 100, 1) + ctl('d-V', '電壓', 2, 12, 0.5)), out: () => res([['r-n3', '轉速'], ['r-i3', '電流'], ['r-t3', '輸出扭矩']]) + cv('cv-dc', '轉速與電流隨扭矩變化') + key([['#3b8fd6', '轉速'], ['#e5484d', '電流']]),
    why: () => ['電流怎麼知道負載變重了', '<p>負載加重，馬達先慢下來，反電動勢跟著變小，抵銷不了那麼多電池電壓，電流就變大，扭矩也增加，直到和負載相等為止。堵轉時沒有反電動勢，12 V 全部加在 1.2 Ω 的線圈上，電流最大，而且全部變成熱，所以馬達卡住幾秒就可能燒毀。</p>'],
    adv: () => fx('V = I · R + K<sub>e</sub> · ω', 'c-v') + fx('τ = K<sub>t</sub> · (I − I<sub>0</sub>)', 'c-t') + gloss([['R', `線圈電阻（Ω）：${br.R}（估計值）。`], ['K<sub>e</sub>、K<sub>t</sub>', `每 rad/s 生多少電壓、每安培推多少扭矩。用公制單位寫，兩個是同一個數字：${br.K}（估計值）。`], ['ω', '角速度（rad/s）。'], ['I<sub>0</sub>', `空載電流：${br.I0} A，花在摩擦和鐵芯上（估計值）。`]]) + res([['r-pout', '輸出功率'], ['r-eff', '效率']]) },
  { ty: 'bldc', s: '無刷構造', t: '無刷馬達的構造', enter: () => { bl.sub = 0; bl.mode = 'foc'; }, shot: VIEW3,
    take: '無刷馬達讓磁鐵轉、線圈不動，電線可以直接接上線圈，不需要碳刷。',
    p: () => `${P('coil', '線圈', EM.PH_COL[0])}繞在${P('core', '鐵芯', '#aeb8c4')}的齒上，固定在底座。${P('mag', '磁鐵', EM.N_COL)}黏在${P('bell', '外殼', C.dark)}內側，外殼帶著${P('shaft', '轉軸', C.shaft)}一起轉。外殼在轉的這一種叫外轉子（outrunner），螺旋槳直接鎖在上面。`,
    todo: [{ do: '把外殼往上拔，拆開到 100%', see: '外殼、磁鐵、轉軸跟著轉，線圈和鐵芯留在原地。' }, { do: '點一下 3D 裡的線圈', see: '三種顏色代表 A、B、C 三相，各接一條馬達線。' }, { do: '點一下上軸承', see: '沒有碳刷，會磨耗的只剩兩顆軸承。' }],
    ctl: () => box(ctl('xp-k', '拆開', 0, 100, 1)), out: () => '<div class="res one"><div><span>點選的零件</span><b id="xp-n"></b><small id="xp-d"></small></div></div>',
    why: () => ['磁鐵放在外圈有什麼好處', `<p>線圈推磁鐵的力，作用在磁鐵所在的半徑上。磁鐵放在外圈，力臂比較長，同樣的力產生比較大的扭矩，不必減速就能轉動大的螺旋槳。少了換向器，對調電流的工作改由${go$('esc', 0, '電子調速器')}的電晶體負責，它必須知道外殼轉到哪裡，才能在正確的時間切換。</p>`],
    notes: () => `<table class="steps"><tr><th></th><th>有刷</th><th>無刷</th></tr><tr><td>會轉的</td><td>線圈</td><td>磁鐵與外殼</td></tr><tr><td>對調電流</td><td>換向器＋碳刷</td><td>電子調速器的電晶體</td></tr><tr><td>要知道轉子位置嗎</td><td>不用，機械結構決定</td><td>要</td></tr><tr><td>會磨耗的</td><td>碳刷、換向器、軸承</td><td>軸承</td></tr></table>${photos([['motor-outrunner', '實物：外轉子無刷馬達'], ['esc-single', '驅動它的電子調速器']])}` },
  { ty: 'bldc', s: '繞組與磁鐵', t: '12 個齒與 14 顆磁鐵', enter: () => { bl.sub = 1; bl.mode = 'foc'; bl.lay = { label: true }; bl.spd = 30; bl.a0 = null; }, shot: TOP,
    take: '外殼轉一圈，電流要循環 7 次，因為 14 顆磁鐵湊成 7 對 N、S 極。',
    p: () => `把馬達攔腰切開來看。中間是 12 個${P('teeth', '齒', '#8d96a3')}，分成${P('A', ' A 相', EM.PH_COL[0])}、${P('B', ' B 相', EM.PH_COL[1])}、${P('C', ' C 相', EM.PH_COL[2])}（phase），外圈是 14 顆${P('ring', '磁鐵', EM.N_COL)}，N、S 交錯排列。一對 N、S 叫一個<b>極對</b>（pole pair）。`,
    todo: [{ do: '點一下 A 相的齒', see: '只有 4 個齒有電，兩個相鄰，另外兩個在正對面。' }, { do: '「動畫快慢」降到 0%', see: '外殼停住，角度從 0° 重新計算。' }, { do: '抓住外圈的磁鐵，轉過 52°', see: '走過一對磁鐵，電流剛好完成一次循環，360°。' }],
    ctl: () => box(seg('b-only', '通電的相', [[-1, '全部'], [0, 'A'], [1, 'B'], [2, 'C']]) + ctl('b-spd', '動畫快慢', 0, 100, 1)), out: () => res([['r-thm', '外殼轉過'], ['r-the', '電流走過']]) + PHK(),
    why: () => ['為什麼不做成 12 顆磁鐵', '<p>12 個齒配 12 顆磁鐵，每顆磁鐵會同時對準一個齒，全部一起吸住，轉起來一頓一頓，這種頓挫叫齒槽轉矩。數目錯開以後，任何時候都只有少數磁鐵對準齒，吸力分散，轉動就平順得多。同一相的齒分在對面，兩側的拉力也比較平衡。</p>'],
    adv: () => fx('θ<sub>e</sub> = p · θ<sub>m</sub>　　f<sub>e</sub> = p · n ÷ 60', 'c-fe') + gloss([['p', '極對數：7。'], ['θ<sub>e</sub>', '電氣角（electrical angle）：電流的波形走到哪裡，一次循環是 360°。'], ['θ<sub>m</sub>', '機械角：外殼實際轉過的角度。'], ['f<sub>e</sub>', '電流每秒循環幾次（Hz）。']]), notes: chips, src: BOOKS.brushless },
  { ty: 'bldc', s: '六步換相', t: '六步換相', enter: () => { bl.sub = 2; bl.mode = 'six'; bl.lay = { force: true, label: true }; bl.n6 = 0; bl.pz = false; bl.a6 = null; }, shot: TOP,
    take: '電流依序換六種接法，磁場一格一格往前走，外殼就被帶著轉。六種輪完，外殼走過一對磁鐵。',
    p: () => `三條馬達線一次只用兩條，一條接正極，一條接負極，另一條空著。通電的${P('teeth', '齒', '#8d96a3')}變成電磁鐵，吸引或推開旁邊的${P('ring', '磁鐵', EM.N_COL)}，剖面上的綠色箭頭是磁鐵受到的力。這種通電方法叫<b>六步換相</b>（six-step commutation）。`,
    todo: [{ do: '按「暫停」', see: '接法固定不變，外殼被吸到對齊的位置，停在那裡。' }, { do: '按「下一段」六次', see: '每按一次，外殼走 8.6°，六次合計約 51°。' }, { do: '按「播放」', see: '接法自動更換，外殼轉一圈要換 42 次。' }],
    ctl: () => btns([['b-pause', '暫停'], ['b-step', '下一段']]), out: () => res([['r-on', '現在通電'], ['r-float', '空著的'], ['r-six', '外殼走過']]) + PHK(),
    why: () => ['什麼時候該換下一段', `<p>外殼被吸到對齊的位置就不會再轉，所以要在對齊之前換下一種接法，磁場才會一直領先。換的時間取決於外殼的位置。磁鐵掃過空著的那一相，會感應出${go$('magnet', 4, '反電動勢')}，${go$('esc', 3, '電子調速器')}量這個電壓就能推算位置，馬達裡不需要另外裝感測器。</p>`],
    adv: () => fx('每秒換相次數 = 6 · p · n ÷ 60', 'c-six') + `<table class="steps six" id="t-six"><tr><th>段</th><th>接 +</th><th>接 −</th><th>空著</th><th>電氣角</th></tr>${SIX.map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>${r.p}</td><td>${r.n}</td><td>${r.f}</td><td>${(k * 60 + 330) % 360}–${k * 60 + 30}°</td></tr>`).join('')}</table>`, notes: () => chips() + '<p class="small">轉得很慢時反電動勢太小，量不準，所以沒有感測器的馬達起步會抖一下。雲台、機械手臂這類要慢慢轉的場合，會加裝霍爾感測器或編碼器。</p>', src: BOOKS.brushless },
  { ty: 'bldc', s: '正弦驅動', t: '正弦電流減少扭矩起伏', enter: () => { bl.sub = 4; bl.mode = 'six'; bl.beta = 0; bl.lay = { force: true }; }, shot: TOP,
    take: '六步換相每換一次，扭矩就下降一次。改用三條正弦電流，扭矩幾乎不起伏。',
    p: () => `三相的${P('teeth', '齒', '#8d96a3')}合起來產生一個旋轉的磁場，拉著外圈的${P('ring', '磁鐵', EM.N_COL)}走。控制器隨時計算外殼的角度，讓磁場領先磁鐵 90° 電氣角，這種做法叫<b>磁場導向控制</b>（field-oriented control, FOC）。`,
    todo: [{ do: '電流換成「正弦」', see: '圖上的橘線變平，扭矩起伏從 14% 降到 0%。' }, { do: '超前角拉到 60°', see: '電流一樣大，扭矩只剩一半，外殼也轉得慢。' }, { do: '超前角回到 0°', see: '扭矩恢復到 100%。' }],
    ctl: () => box(seg('b-mode', '電流', [['six', '六步'], ['foc', '正弦']]) + ctl('b-beta', '超前角', -30, 60, 1)), out: () => res([['r-rp', '扭矩起伏'], ['r-av', '平均扭矩']]) + cv('cv-wave', '反電動勢、相電流與扭矩', 196) + `<div class="lab-key"><span><i style="--c:#9aa6b4"></i>反電動勢</span><span><i style="--c:${EM.PH_COL[0]}"></i>A 相電流</span><span><i style="--c:#d9480f"></i>扭矩</span></div>`,
    why: () => ['磁場為什麼要領先 90°', '<p>磁場和磁鐵對齊時，兩者只是互相吸住，沒有轉動的力。磁場轉到和磁鐵垂直，電流才全部用來產生扭矩，所以 90° 時出力最大。六步換相的角度在 60° 到 120° 之間跳動，扭矩因此起伏。正弦電流讓角度固定在 90°，起伏就消失了（實際還會剩一點）。</p>'],
    adv: () => fx('τ = <sup>3</sup>⁄<sub>2</sub> · p · λ<sub>m</sub> · i<sub>q</sub>　　i<sub>q</sub> = |i| cos β', 'c-dq') + gloss([['λ<sub>m</sub>', '磁鐵穿過線圈的磁鏈（flux linkage，Wb）。'], ['i<sub>q</sub>', '和磁鐵的磁場垂直的電流，負責出力。'], ['i<sub>d</sub>', '和磁鐵同方向的電流，不出力。'], ['β', '超前角（advance angle，°）。β > 0 會削弱磁鐵的磁場，換到更高的轉速，叫弱磁控制（field weakening）。']]) + res([['r-rip', '扭矩起伏'], ['r-rip2', '另一種通法']]) + '<p class="small">兩種通法用同樣的有效電流比較。起伏 =（最大 − 最小）÷ 平均。</p><canvas id="cv-dq" class="em-dq" aria-label="電流與磁場的方向圖"></canvas>', notes: chips, src: BOOKS.brushless },
  { ty: 'bldc', s: 'KV 與扭矩', t: 'KV 與扭矩', enter: () => { bl.sub = 5; bl.mode = 'foc'; bl.cells = 6; bl.I = 10; if (!bl.keep) bl.kv = PM.kv; }, shot: VIEW3,
    take: 'KV 越高，同樣的電壓轉得越快，但是每安培的扭矩越小。兩者的乘積固定。',
    p: () => `<b>KV</b> 表示每增加 1 V，空轉轉速增加多少 rpm。KV 由${P('coil', '線圈', EM.PH_COL[0])}的繞法決定，線粗、圈數少，KV 就高。${P('bell', '外殼', C.dark)}上的${P('tau', '藍色箭頭', '#3b8fd6')}越長，表示扭矩越大。這裡用 6 節電池，22.2 V。`,
    todo: [{ do: 'KV 加倍，拉到 2,600', see: '線變粗，空載轉速加倍，扭矩從 73 降到 37 mN·m。' }, { do: '電流加到 20 A', see: '扭矩回到 73 mN·m。高 KV 要用兩倍的電流。' }, { do: 'KV 降到 650', see: '扭矩升到 294 mN·m，空載轉速只剩 14,430 rpm。' }],
    ctl: () => box(ctl('b-kv', 'KV', 300, 3000, 50) + ctl('b-I', '電流', 0, 50, 1)), out: () => cv('cv-kv', '空載轉速與扭矩隨 KV 變化') + `<div class="lab-key"><span><i style="--c:#d9480f"></i>空載轉速 <b id="r-n0"></b></span><span><i style="--c:#3b8fd6"></i>扭矩 <b id="r-tq"></b></span></div>`,
    why: () => ['轉速和扭矩為什麼互相牽制', '<p>圈數少，每一轉感應的反電動勢就小，要轉得更快才會和電池電壓相等，所以 KV 高。同時，電流繞過鐵芯的次數變少，磁場變弱，每安培產生的扭矩也跟著減少。大的螺旋槳需要慢速和大扭矩，適合低 KV；小的螺旋槳靠高轉速，適合高 KV。</p>'],
    adv: () => fx('n<sub>0</sub> = K<sub>V</sub> · V', 'c-n0') + fx('K<sub>t</sub> = 60 ÷ (2π K<sub>V</sub>)', 'c-kt') + fx('K<sub>m</sub> = K<sub>t</sub> ÷ √R', 'c-km') + gloss([['V', '每節以標稱 3.7 V 計，充飽是 4.2 V。'], ['K<sub>t</sub>', '每安培的扭矩（N·m/A）。'], ['K<sub>m</sub>', '馬達常數（motor constant）：每單位發熱能換到的扭矩。改圈數不會變，拿來比較不同大小的馬達。'], ['R', `線間電阻（Ω）：KV ${PM.kv} 時 ${PM.R * 1000} mΩ（原廠手冊），其他 KV 以 1/K<sub>V</sub>² 換算（估計值）。`]]), src: BOOKS.brushless },
  { ty: 'bldc', s: '發熱', t: '銅線與鐵芯的熱', enter: () => { bl.sub = 6; bl.mode = 'foc'; bl.heat = true; bl.Ih = 20; bl.n9 = 20000; }, leave: () => { bl.heat = false; }, shot: VIEW3,
    take: '銅線的熱和電流的平方成正比，鐵芯的熱隨轉速增加。散熱能力決定馬達能連續出多大的力。',
    p: () => `電流流過${P('coil', '線圈', EM.PH_COL[0])}會發熱，越熱顏色越紅（示意）。${P('core', '鐵芯', '#aeb8c4')}裡的磁場隨著${P('mag', '磁鐵', EM.N_COL)}轉動一直改變，鐵芯也會發熱。這些${go$('energy', 4, '熱')}都要靠吹過馬達的風帶走。`,
    todo: [{ do: '電流加倍，拉到 40 A', see: '線圈變紅，銅線的熱從 23 W 增加到 93 W，是 4 倍。' }, { do: '電流降到 0 A', see: '銅線不發熱，鐵芯與摩擦的 20 W 還在。' }, { do: '轉速降到 10,000 rpm', see: '鐵芯與摩擦的熱減少一半，剩 10 W。' }],
    ctl: () => box(ctl('b-Ih', '電流', 0, 52, 1) + ctl('b-n9', '轉速', 0, 25000, 500)), out: () => cv('cv-loss', '發熱隨電流變化') + `<div class="lab-key"><span><i style="--c:#e5484d"></i>銅線 <b id="r-pcu"></b></span><span><i style="--c:#5b6573"></i>鐵芯與摩擦 <b id="r-pfe"></b></span><span><i style="--c:#d9a08a"></i>合計 <b id="r-psum"></b></span></div>`,
    why: () => ['鐵芯為什麼要用薄片疊', '<p>磁場改變時，鐵芯內部會感應出一圈圈的渦電流（eddy current），全部變成熱。把鐵芯切成薄的矽鋼片，片與片之間絕緣，大圈的電流繞不出來，發熱就少很多。銅線沒有類似的辦法，扭矩加倍，電流就要加倍，熱變成 4 倍。</p>'],
    adv: () => fx('P<sub>銅</sub> = I² · R　　P<sub>鐵</sub> ≈ K<sub>t</sub> · I<sub>0</sub> · ω') + gloss([['R', `${PM.R * 1000} mΩ（原廠手冊）。線熱了電阻會再變大，這裡沒有算進去。`], ['I<sub>0</sub>', `空載電流 ${PM.I0} A，用它推估鐵芯與摩擦的損耗（估計值）。`]]), src: BOOKS.brushless },
  { ty: 'bldc', s: '選馬達', t: '依螺旋槳與電池選馬達', enter: () => { bl.sub = 6; bl.mode = 'foc'; if (!bl.keep) { bl.kv = PM.kv; bl.cells = 6; } }, shot: { p: [2.35, 2.55, 4.85], t: [-0.5, 0.2, 0.2], wide: 1.5 },
    take: 'KV 要配合電池電壓。太低，轉速不夠；太高，同樣的推力要用更大的電流。',
    p: () => `這顆馬達要帶動四軸機的${P('prop', '螺旋槳', '#4a515b')}，由${P('pack', '電池', '#e0a21c')}供電，${P('lift', '綠色箭頭', '#2f9e44')}是滿油門的推力。圖上兩個圓點是懸停和滿油門需要的轉速與扭矩，黑線是電壓的極限，圓點在黑線外就轉不到。`,
    todo: [{ do: 'KV 降到 700', see: '黑線往左移，滿油門的點落在外面，推力箭頭變短。' }, { do: 'KV 升到 2,600', see: '轉得到了，但是電流從 34 A 增加到 67 A。' }, { do: '電池減到 3 節', see: '只有 11.1 V，仍然轉得到。電壓低的電池要配高 KV。' }],
    ctl: () => box(ctl('b-kv', 'KV', 300, 3000, 50) + ctl('b-cells', '電池節數', 1, 6, 1)), out: () => '<canvas id="cv-eff" class="em-eff" role="img" aria-label="效率地圖：橫軸轉速、縱軸扭矩"></canvas><div class="lab-key"><span>底色越橘，效率越高</span><span>滿油門效率 <b id="r-ef"></b></span><span>滿油門電流 <b id="r-if"></b></span></div>',
    why: () => ['選馬達的順序', '<p>先看定子的大小，它決定能出多大的扭矩、能散掉多少熱。型號 2807 表示定子直徑 28 mm、高 7 mm。再看電池電壓，挑一個滿油門剛好轉得到的 KV。KV 高出太多時，馬達本身的效率不變，電線和電子調速器卻要承受加倍的電流，會先過熱。</p>'],
    adv: () => fx('η = τω ÷ (τω + I²R + τ<sub>0</sub>ω)', 'c-eta') + `<div class="bands">${EM.EFF_BANDS.map((b, k) => `<span style="--c:${['#efeff0', '#f4f2ed', '#f6e2d3', '#f3c9a8', '#efae7c', '#e98f4f', '#e0702b', '#c4520f'][k]}">${b}</span>`).join('')}</div><p class="small">黑實線是電壓的極限，虛線是螺旋槳要的扭矩，和轉速的平方成正比。KV 改變時，電阻、空載電流和電流上限照同一顆馬達改繞圈數換算（估計值）。工作點讀取無人機頁目前的設定。</p>` + res([['r-eh', '懸停效率'], ['r-ih2', '懸停電流']]) + btns([['b-apply', '套用無人機頁的 KV 與電池']]),
    notes: () => `<table class="steps cmp"><tr><th></th><th>有刷</th><th>無刷</th><th>伺服</th><th>步進</th></tr><tr><td>怎麼控制</td><td>電壓</td><td>三相電流</td><td>脈波寬度</td><td>一個脈衝走一步</td></tr><tr><td>知道位置嗎</td><td>不知道</td><td>反電動勢或霍爾</td><td>電位器</td><td>不知道，靠數步數</td></tr><tr><td>強項</td><td>簡單、便宜</td><td>效率高、耐用</td><td>轉到指定角度</td><td>慢速力氣大、定位</td></tr><tr><td>弱點</td><td>碳刷會磨</td><td>要電子調速器</td><td>行程有限，常見 180°</td><td>轉快沒力、會失步</td></tr><tr><td>常見用途</td><td>玩具、雨刷</td><td>無人機、電動車</td><td>雲台、舵面</td><td>3D 列印機</td></tr></table>${photos([['motor-coreless', '有刷'], ['motor-outrunner', '無刷'], ['motor-servo', '伺服'], ['motor-stepper', '步進']])}`, src: BOOKS.brushless },
  { ty: 'servo', s: '伺服馬達', t: '伺服馬達：轉到指定的角度', enter: () => { sv.pw = 2000; sv.load = 20; }, shot: { p: [0.95, 0.92, 1.5], t: [0.02, 0.0, 0] },
    take: '伺服馬達一直比較目標角度和實際角度，有差距就出力修正，所以能停在指定的位置。',
    p: () => `盒子裡的${P('can', '有刷馬達', C.steel)}經過幾級${P('gears', '減速齒輪', C.yellow)}，把轉速換成扭矩，帶動${P('out', '擺臂', '#9aa6b4')}。輸出軸底下的${P('pot', '電位器', C.orange)}量出角度，交給${P('board', '控制板', '#2f7d5b')}和目標比較。這種邊量邊修正的做法叫<b>閉迴路</b>（closed loop）。`,
    todo: [{ do: '「脈波寬度」降到 1,000 µs', see: '目標變成 −45°，擺臂轉過去停住。' }, { do: '負載加到 60%', see: '擺臂停在離目標 9° 的地方，不會更近。' }, { do: '用手把擺臂扳開，再放手', see: '擺臂自己轉回原來的角度。' }],
    ctl: () => box(ctl('s-pw', '脈波寬度', 500, 2500, 10) + ctl('s-load', '負載（佔堵轉扭矩）', 0, 90, 1)), out: () => cv('cv-sv', '目標角度與實際角度') + `<div class="lab-key"><span><i style="--c:#9aa6b4"></i>目標 <b id="r-tgt"></b></span><span><i style="--c:#d9480f"></i>實際 <b id="r-ang"></b></span></div>`,
    why: () => ['為什麼總是差幾度', '<p>這個控制方式只看誤差的大小來決定出力，誤差是零，出力也是零。要頂住負載，馬達就必須持續出力，因此一定要留下一點誤差，負載越重，留下的角度越大。把「更多」裡的比例增益調高，同樣的誤差會出更大的力，差距變小，調得太高則會來回抖動。</p>'],
    adv: () => box(ctl('s-kp', '比例增益 K<sub>p</sub>', 1, 40, 0.5) + ctl('s-ratio', '減速比 N', 20, 500, 5) + seg('s-rate', '更新頻率', [[50, '類比 50 Hz'], [330, '數位 330 Hz']])) + fx('θ<sub>目標</sub> = (t<sub>high</sub> − 1500 µs) ÷ 1000 µs · 90°', 'c-ang') + fx('u = K<sub>p</sub> · (θ<sub>目標</sub> − θ) ÷ 90°', 'c-p') + fx('τ<sub>out</sub> = τ<sub>m</sub> · N · η', 'c-g') + res([['r-ess', '停住時差幾度'], ['r-st', '反應']]) + gloss([['K<sub>p</sub>', '差 90° 的時候要出幾倍的力。調大，差距縮小，太大會來回抖。'], ['τ<sub>m</sub>', `馬達堵轉扭矩 ${SVM.tm * 1000} mN·m（估計值）。`], ['η', `齒輪效率 ${SVM.eta}（估計值）。`], ['ω<sub>0</sub>', '輸出軸最快的轉速，由馬達空載轉速 ÷ N 得到。']]) + '<p class="small">畫面上有兩級齒輪，40:10 和 36:12，實際的舵機約 4 到 5 級。計算沒有考慮馬達本身的慣性。</p>',
    notes: () => '<canvas id="cv-pwm" class="lab-cv" style="height:110px" role="img" aria-label="脈波"></canvas><p class="small">訊號每 20 ms 來一個脈波，看的是高電位維持多久，1500 µs 對應中間。不同廠牌的範圍不一樣，常見 1000–2000 µs。</p>' + photos([['motor-servo', '實物：打開的伺服'], ['motor-servo-2', '微型伺服']]), src: BOOKS.servo },
  { ty: 'stepper', s: '步進馬達', t: '步進馬達：數步數定位', enter: () => { const m = models.stepper; m.phase = Math.round(m.phase / st.mode); st.mode = 1; st.rate = 8; st.load = 30; st.V = 24; }, shot: { top: true, r: 0.46, t: [0, 0, 0.01] },
    take: '步進馬達收到一個脈衝就轉固定的角度，數脈衝就知道位置。負載太重時會漏掉步數。',
    p: () => `${P('teeth', '轉子', '#ef8f92')}邊緣有 50 個小齒，外圈的${P('A', ' A 相', EM.PH_COL[0])}和${P('B', ' B 相線圈', EM.PH_COL[1])}輪流通電，每換一次，小齒就被吸到下一個對齊的位置，轉 1.8°，200 步剛好一圈。`,
    todo: [{ do: '每一步換成「1/16」', see: '兩組線圈同時通一部分電，一步只轉 0.11°，轉動變平順。' }, { do: '負載加到 320 mN·m', see: '低於 400 mN·m 的可用扭矩，慢慢轉仍然跟得上。' }, { do: '「步頻」拉到最高', see: '可用扭矩降到 256 mN·m，轉子原地抖動，叫失步。' }],
    ctl: () => box(seg('st-mode', '每一步', [[1, '全步'], [2, '半步'], [16, '1/16']]) + ctl('t-load', '負載', 0, 100, 1) + ctl('t-rate', '步頻', 0, 100, 1)), out: () => cv('cv-tn', '可用扭矩隨轉速變化', 130) + `<div class="lab-key"><span><i style="--c:#3b8fd6"></i>可用扭矩 <b id="r-av12"></b></span><span><i style="--c:#e5484d"></i>負載 <b id="r-l12"></b></span></div>`,
    why: () => ['轉得快為什麼沒力', '<p>線圈有電感，電流要花時間才能上升。步頻低，電流有時間達到額定值；步頻高，還沒升到頂就要換相，電流變小，磁場變弱，扭矩跟著下降。扭矩低於負載時，轉子就跟不上，漏掉的步數叫<b>失步</b>（missed steps）。馬達不會回報位置，後面的位置就全部偏掉。</p>'],
    adv: () => box(seg('t-V', '電源', [[12, '12 V'], [24, '24 V']])) + fx('θ<sub>s</sub> = 360° ÷ (2 · m · N<sub>r</sub>) = 1.8°') + fx('I = min(I<sub>r</sub>, V ÷ √(R² + (2π f<sub>e</sub> L)²))', 'c-iz') + fx('τ<sub>微步</sub> = τ<sub>保持</sub> · sin(90° ÷ 細分)', 'c-inc') + gloss([['m, N<sub>r</sub>', '相數 2、轉子齒數 50。'], ['f<sub>e</sub>', '電流每秒循環幾次：步頻 ÷ 4。'], ['R、L', `相電阻 ${STM.R} Ω、相電感 ${STM.L * 1000} mH（估計值）。`], ['I<sub>r</sub>、τ<sub>保持</sub>', `額定電流 ${STM.I} A、保持扭矩 ${STM.hold} N·m（估計值）。`]]) + '<p class="small">切得細，每一小步能扛的負載就變小，定位不會無限變準。計算沒有包含反電動勢，實際高速時的扭矩更低。電源電壓高，電流爬得快，所以列印機常用 24 V。</p>',
    notes: () => `<table class="steps six" id="t-fs"><tr><th>全步</th><th>A 相</th><th>B 相</th><th>電氣角</th></tr>${[['+', '0'], ['0', '+'], ['−', '0'], ['0', '−']].map((r, k) => `<tr data-k="${k}"><td>${k + 1}</td><td>${r[0]}</td><td>${r[1]}</td><td>${k * 90}°</td></tr>`).join('')}</table><p class="small">上面那片齒盤是 N、下面是 S，兩片錯開半個齒。紅色的極面這時候是 N，藍色是 S。動畫最快只畫每秒 240 步。</p>${photos([['motor-stepper', '實物：NEMA 17'], ['motor-stepper-2', '轉子的細齒'], ['motor-stepper-4', '驅動器']])}`, src: BOOKS.step },
];
const NAME = { brushed: '有刷馬達', bldc: '無刷馬達', servo: '伺服馬達', stepper: '步進馬達' }, FIRST = Object.fromEntries(Object.keys(NAME).map(k => [k, STEPS.findIndex(s => s.ty === k)]));
let k = 0, sync = [], XP = null, HD = null, GP = null, T = {}; const cur = () => STEPS[k].ty, q = id => info.querySelector('#' + id), put = (id, h, warn) => { const e = q(id); if (e) { if (e.innerHTML !== h) e.innerHTML = h; if (warn !== undefined) e.classList.toggle('warn', warn); } };
const shown = id => { const e = q(id); return e && e.offsetParent ? e : null; };
function bind(id, get, show, set) { const el = q(id); if (!el) return; const o = q('o-' + id), up = () => { el.value = get(); o.textContent = show(get()); }; up(); el.addEventListener('input', () => { set(+el.value); up(); update(); }); sync.push(up); }
function bindSeg(id, get, set) { const el = q(id); if (!el) return; const up = () => el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get())))); up(); el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { set(b.dataset.v); up(); update(); } }); sync.push(up); }
const click = (id, f) => { const e = q(id); if (e) e.addEventListener('click', () => { f(e); update(); }); };

function render() {
  const S = STEPS[k], more = (c, t, h) => `<details class="more ${c}"><summary>${t}</summary><div class="more-in">${h}</div></details>`; sync = [];
  info.innerHTML = `<div class="step-body"><h3>${S.t}</h3>${tk(S.take)}<p>${S.p()}</p>${todo(S.todo)}<p id="mo-say" class="ex-now" aria-live="polite"></p>${S.ctl()}${S.out()}${why(...S.why())}${S.adv ? window.ADV.box(S.adv()) : ''}${S.notes ? more('more-notes', '補充', S.notes()) : ''}${S.src ? more('more-src', '來源', `<ul class="refs">${S.src.map(x => `<li>${x}</li>`).join('')}</ul>`) : ''}</div>`;
  window.PANEL.dress(info, { layer: 2, concept: 'motor', here: '馬達', steps: STEPS.map(s => s.t), k, go });
  info.scrollTop = 0; if (window.MSHEET) window.MSHEET.shown();
  // 有刷
  const pct = v => `${fmt(v)}%`; bind('dc-th', () => Math.round((dc.th * 180 / Math.PI % 360 + 360) % 360), v => `${fmt(v)}°`, v => { dc.th = v * Math.PI / 180; dc.free = false; dc.w = 0; });
  click('dc-free', () => { dc.free = true; dc.w = 0; if (Math.abs(dc.th - Math.PI / 2) < 0.05) dc.th = 0.3; }); click('dc-reset', () => { dc.free = false; dc.th = dc.w = 0; sync.forEach(f => f()); });
  bindSeg('d-coil', () => dc.n, v => { dc.n = +v; dc.sub = dc.n === 1 ? 3 : 4; }); bind('dc-I', () => dc.I * 100, pct, v => { dc.I = v / 100; });
  bind('d-V', () => br.V, v => `${fmt(v, 1)} V`, v => { br.V = v; }); bind('d-load', () => br.load, pct, v => { br.load = v; });
  // 無刷
  bindSeg('b-only', () => bl.only, v => { bl.only = +v; }); bindSeg('b-mode', () => bl.mode, v => { bl.mode = v; }); bind('b-spd', () => bl.spd, pct, v => { bl.a0 = v ? null : bl.a0 ?? models.bldc.ang; bl.spd = v; }); bind('b-beta', () => bl.beta, v => `${fmt(v)}°`, v => { bl.beta = v; });
  bind('b-kv', () => bl.kv, v => `${fmt(v)} rpm/V`, v => { bl.kv = v; }); bind('b-cells', () => bl.cells, v => `${v} 節 · ${fmt(v * 3.7, 1)} V`, v => { bl.cells = v; }); bind('b-I', () => bl.I, v => `${fmt(v)} A`, v => { bl.I = v; });
  bind('b-Ih', () => bl.Ih, v => `${fmt(v)} A`, v => { bl.Ih = v; }); bind('b-n9', () => bl.n9, v => `${fmt(v)} rpm`, v => { bl.n9 = v; });
  bind('xp-k', () => XP ? Math.round(XP.k * 100) : 0, pct, v => { XP.set(v / 100); });
  const lay = q('b-lay'); if (lay) lay.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; bl.lay[b.dataset.k] = !bl.lay[b.dataset.k]; b.setAttribute('aria-pressed', String(!!bl.lay[b.dataset.k])); });
  bl.paused = false; const pb = q('b-pause'), pt = () => { if (pb) { pb.textContent = bl.paused ? '播放' : '暫停'; pb.setAttribute('aria-pressed', String(bl.paused)); } }; const seg60 = () => Math.round(models.bldc.ang * 7 / (Math.PI / 3)) * Math.PI / 3; click('b-pause', () => { bl.paused = !bl.paused; if (bl.paused) { bl.thI = seg60(); bl.pz = true; bl.n6 = 0; bl.a6 = null; } pt(); });
  click('b-step', () => { if (!bl.paused) bl.thI = seg60(); if (bl.a6 == null) bl.a6 = bl.thI + Math.PI / 2; bl.paused = true; bl.pz = true; pt(); bl.thI += Math.PI / 3; bl.n6++; });
  click('d-dead', () => { dc.free = false; dc.w = 0; dc.th = Math.PI / 2; dc.dead = performance.now(); });
  click('b-apply', () => { const o = ops(); if (!o) return; bl.kv = o.kv; bl.cells = o.cells; sync.forEach(f => f()); });
  // 伺服
  bind('s-pw', () => sv.pw, v => `${fmt(v)} µs`, v => { sv.pw = v; }); bind('s-load', () => sv.load, pct, v => { sv.load = v; }); bind('s-kp', () => sv.kp, v => fmt(v, 1), v => { sv.kp = v; }); bind('s-ratio', () => sv.ratio, v => `${fmt(v)} : 1`, v => { sv.ratio = v; }); bindSeg('s-rate', () => sv.rate, v => { sv.rate = +v; });
  // 步進：步頻滑桿是平方刻度，低速好調；上限 5,000 步/s
  bindSeg('st-mode', () => st.mode, v => { const m = models.stepper; m.phase = Math.round(m.phase / st.mode * +v); st.mode = +v; }); bind('t-rate', () => Math.round(Math.sqrt(st.rate / 5000) * 100), () => `${fmt(st.rate)} 步/s · ${fmt(stCalc().rpm, st.rate < 300 ? 1 : 0)} rpm`, v => { st.rate = Math.round(5000 * (v / 100) ** 2); }); bind('t-load', () => st.load, () => `${fmt(stCalc().load * 1000)} mN·m`, v => { st.load = v; }); bindSeg('t-V', () => st.V, v => { st.V = +v; });
  info.querySelectorAll('.p2-more').forEach(d => { d.addEventListener('toggle', update); d.addEventListener('click', () => setTimeout(update, 0)); });
  if (XP) XP.panel(q); if (GP) GP.clear(); T = {}; update();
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
    if (k === 0) { plot(shown('cv-dct'), { x, y: [-1.1, 1.15], xt, yt: [-1, 0, 1], yl: '扭矩（最大 = 1）', xl: '線圈角度 °', s: [{ p: pts(Math.cos), c: DCC.F }], dots: [[D, c, '#e8590c']] }); put('c-tau', `θ = ${fmt(D)}° → cos θ = <b>${fmt(c, 2)}</b>`); }
    if (k === 1) { const one = dc.n === 1, f = one ? f1 : f3, g = one ? f3 : f1; plot(shown('cv-dct'), { x, y: [0, 1.15], xt, yt: [0, 1], yl: '扭矩（單匝最大 = 1）', xl: '線圈角度 °', s: [{ p: pts(g), c: A, w: 1.6 }, { p: pts(f), c: DCC.F }], dots: [[D, f(th), '#e8590c']] }); put('c-tau2', `θ = ${fmt(D)}° → |cos θ| = <b>${fmt(f1(th), 2)}</b>`); }
    if (k === 2) { const s = brCalc(), T = br.K * 12 / br.R * 1000, n = [], I = [], S = br.K * br.V / br.R; for (let i = 0; i <= 50; i++) { const t = S * i / 50, a = t / br.K + br.I0; n.push([t * 1000, Math.max(0, (br.V - a * br.R) / br.K) * 60 / TAU / 12000]); I.push([t * 1000, a / 12]); }
      plot(shown('cv-dc'), { x: [0, T], y: [0, 1.08], xt: [0, 25, 50, 75, 100], yt: [], yl: `${fmt(s.rpm)} rpm　${fmt(s.I, 1)} A`, xl: '扭矩 mN·m', s: [{ p: n, c: '#3b8fd6' }, { p: I, c: '#e5484d' }], dots: [[s.tau * 1000, s.rpm / 12000, '#3b8fd6'], [s.tau * 1000, s.I / 12, '#e5484d']], v: s.tau * 1000 }); put('r-n3', `${fmt(s.rpm)} rpm`); put('r-i3', `${fmt(s.I, 1)} A`); put('r-t3', `${fmt(s.tau * 1000)} mN·m`);
      put('c-v', `${fmt(br.V, 1)} = ${fmt(s.I, 2)} · ${br.R} + ${br.K} · ${fmt(s.w)}`); put('c-t', `= <b>${fmt(s.tau * 1000, 1)} mN·m</b>`); put('r-pout', `${fmt(s.pout, 1)} W`); put('r-eff', `${fmt(s.pin ? s.pout / s.pin * 100 : 0)}%`); }
  },
  bldc() {
    const m = models.bldc, th = ((m.ang % TAU) + TAU) % TAU, thE = ((m.ang * 7) % TAU + TAU) % TAU, deg = v => fmt(v * 180 / Math.PI), beta = bl.beta * Math.PI / 180, S = section(), V = bl.cells * 3.7;
    if (k === 4) { const d = (bl.a0 == null ? th : m.ang - bl.a0) * 180 / Math.PI; put('r-thm', `${fmt(d)}°`); put('r-the', `${fmt(d * 7)}°`); put('c-fe', `每分鐘 7,000 轉 → 7 × 7,000 ÷ 60 = <b>${fmt(7 * 7000 / 60)} Hz</b>`); }
    if (k === 5) { const i = ((Math.round((bl.paused ? bl.thI : thE) / (Math.PI / 3)) % 6) + 6) % 6, r = SIX[i]; put('r-on', `${r.p} 接正、${r.n} 接負`); put('r-float', `${r.f} 相`); put('r-six', bl.a6 == null ? '—' : `${fmt((m.ang * 7 - bl.a6) / 7 * 180 / Math.PI)}°`); info.querySelectorAll('#t-six tr[data-k]').forEach(t => t.classList.toggle('on', +t.dataset.k === i)); put('c-six', `每分鐘 7,000 轉 → <b>${fmt(42 * 7000 / 60)} 次</b>`); }
    if (k === 6) { const w = shown('cv-wave'); if (w) EM.drawWaves(w, S); const d = shown('cv-dq'); if (d) EM.drawPhasor(d, S); const r = EM.ripple(bl.mode, beta), o = EM.ripple(bl.mode === 'foc' ? 'six' : 'foc', beta); put('r-rip', `${fmt(r.pct, 1)}%`); put('r-rip2', `${fmt(o.pct, 1)}%`); put('r-rp', `${fmt(r.pct)}%`); put('r-av', `${fmt(r.avg * 100)}%`); put('c-dq', `i<sub>q</sub> = |i| · cos ${bl.beta}° = <b>${fmt(Math.cos(beta), 3)} |i|</b>`); }
    if (k === 7) { const R = rewind(bl.kv).R, kt = 60 / (TAU * bl.kv), n0 = bl.kv * V, nM = 3000 * 22.2, tM = 60 / (TAU * 300) * 50, a = [], b = []; for (let x = 300; x <= 3000; x += 50) { a.push([x, x * V / nM]); b.push([x, 60 / (TAU * x) * bl.I / tM]); }
      plot(shown('cv-kv'), { x: [300, 3000], y: [0, 1.05], xt: [500, 1000, 1500, 2000, 2500, 3000], yt: [], yl: '各以最大值為滿格', xl: 'KV', s: [{ p: a, c: '#d9480f' }, { p: b, c: '#3b8fd6' }], dots: [[bl.kv, n0 / nM, '#d9480f'], [bl.kv, kt * bl.I / tM, '#3b8fd6']], v: bl.kv });
      put('r-n0', `${fmt(n0)} rpm`); put('r-tq', `${fmt(kt * bl.I * 1000)} mN·m`); put('c-n0', `= ${fmt(bl.kv)} · ${fmt(V, 1)} = <b>${fmt(n0)} rpm</b>`); put('c-kt', `= <b>${fmt(kt * 1000, 2)} mN·m/A</b>`); put('c-km', `= <b>${fmt(kt / Math.sqrt(R), 4)} N·m/√W</b>`); }
    if (k === 8) { const fe = PM.I0 * bl.n9 / PM.kv, cu = bl.Ih ** 2 * PM.R, X = Array.from({ length: 53 }, (_, i) => i); plot(shown('cv-loss'), { x: [0, 52], y: [0, 190], xt: [0, 10, 20, 30, 40, 50], yt: [0, 50, 100, 150], yl: '熱 W', xl: '電流 A', s: [{ p: X.map(i => [i, fe]), c: '#5b6573' }, { p: X.map(i => [i, i * i * PM.R]), c: '#e5484d' }, { p: X.map(i => [i, i * i * PM.R + fe]), c: '#d9a08a', w: 1.5, dash: [4, 4] }], dots: [[bl.Ih, fe, '#5b6573'], [bl.Ih, cu, '#e5484d']], v: bl.Ih }); put('r-pcu', `${fmt(cu)} W`); put('r-pfe', `${fmt(fe)} W`); put('r-psum', `${fmt(cu + fe)} W`); }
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
    const s = stCalc(), P = V => Array.from({ length: 151 }, (_, i) => [i * 10, tauAt(i * 10, V) * 1000]); plot(shown('cv-tn'), { x: [0, 1500], y: [0, 430], xt: [0, 500, 1000, 1500], yt: [0, 200, 400], yl: '扭矩 mN·m', xl: '轉速 rpm', s: [{ p: P(st.V), c: '#3b8fd6' }, { p: [[0, s.load * 1000], [1500, s.load * 1000]], c: '#e5484d', dash: [4, 3], w: 1.6 }], dots: [[s.rpm, s.load * 1000, s.slip ? '#e5484d' : '#e8590c']], v: s.rpm });
    put('r-av12', `${fmt(s.avail * 1000)} mN·m`); put('r-l12', `${fmt(s.load * 1000)} mN·m`); put('c-iz', `= <b>${fmt(s.avail / STM.hold * STM.I, 2)} A</b> → 扭矩 ${fmt(s.avail * 1000)} mN·m`); put('c-inc', `= <b>${fmt(s.inc * 1000)} mN·m</b>`); const i = ((Math.round(models.stepper.phase / st.mode) % 4) + 4) % 4; info.querySelectorAll('#t-fs tr[data-k]').forEach(r => r.classList.toggle('on', +r.dataset.k === i));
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
    // 外殼轉多快：第 7 步跟著當下的扭矩（起伏放大，看得出頓挫），第 8 步 ∝ 空載轉速減掉電阻吃掉的電壓，第 9 步 ∝ 轉速，第 10 步是滿油門時槳轉得到的轉速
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

// ---------- 說明欄：指給人看的零件、即時結果句、自動打勾 ----------
const find = id => {
  const b = models.brushed, m = models[cur()], f = HD.find(id);
  if (cur() === 'brushed') return { coil: [b.coil1, b.coil3], mag: b.mags, shaft: [b.shaft], force: b.forces, comm: [...b.comm1, ...b.comm3].map(c => c.mesh), brush: b.brush.map(x => x[0]) }[id] || f;
  if (cur() === 'bldc') return XP.on ? XP.find(id) : f || m.parts[id];
  return m.parts[id];
};
GP = bindParts(info, find, () => {}, { alt: '#1c7ed6' });
const dgr = v => fmt(v * 180 / Math.PI), near = (a, b, e) => Math.abs(a - b) <= e;
const SAY = [
  () => { const d = ((dc.th * 180 / Math.PI) % 360 + 360) % 360, c = Math.cos(dc.th); return `線圈在 ${fmt(d)}°，扭矩是最大值的 <b>${fmt(Math.abs(c) * 100)}%</b>${Math.abs(c) < 0.03 ? '，正在死點上' : c > 0 ? '，把線圈往直立的方向推' : '，把線圈往回推'}。`; },
  () => { const E = HD.H.brush < 0.012, f = dc.n === 1 ? (Math.abs(Math.cos(dc.th)) < 0.1 ? 0 : f1(dc.th)) : f3(dc.th); return !E ? '碳刷沒有碰到銅片，電路斷開，<b>沒有扭矩</b>。' : `${dc.n === 1 ? '一組' : '三組'}線圈，現在的扭矩是 <b>${fmt(f * dc.I * 100)}%</b>${f === 0 ? '，碳刷正對銅片的縫隙，線圈沒有電' : Math.abs(dc.w) < 0.4 ? '，正要起動' : ''}。`; },
  () => { const s = brCalc(); return br.load >= 100 ? `堵轉：軸不動，電流 <b>${fmt(s.I, 1)} A</b>，線圈每秒產生 ${fmt(s.I ** 2 * br.R)} J 的熱。` : `反電動勢 <b>${fmt(br.K * s.w, 1)} V</b>，抵掉電池的 ${fmt(br.V, 1)} V 以後，剩 ${fmt(s.I * br.R, 1)} V 推動電流。`; },
  () => !XP.on ? '現在是組裝好的樣子，外殼剖掉一半，看得到裡面。' : XP.k < 0.95 ? `拆開了 ${fmt(XP.k * 100)}%。` : '在轉的是<b>螺帽、轉軸、外殼、磁鐵、扣環</b>，其他零件都固定在機臂上。',
  () => bl.a0 == null ? (bl.only < 0 ? '三相輪流通電，外殼持續轉動。' : `只看 ${EM.PH[bl.only]} 相：<b>4 個齒</b>。`) : `外殼轉過 <b>${dgr(models.bldc.ang - bl.a0)}°</b>，相當於 ${fmt((models.bldc.ang - bl.a0) * 7 / TAU, 2)} 對磁鐵。`,
  () => !bl.paused ? '接法自動更換中，外殼持續轉動。' : bl.n6 ? `換了 <b>${bl.n6}</b> 次接法，${bl.n6 % 6 ? `再 ${6 - bl.n6 % 6} 次就輪完一遍` : '六種接法輪完一遍'}。` : '接法固定，磁場不動，外殼停在對齊的位置。',
  () => { const r = EM.ripple(bl.mode, bl.beta * Math.PI / 180); return `${bl.mode === 'six' ? '六步換相' : '正弦電流'}，磁場${bl.beta ? `偏離最佳角度 ${fmt(Math.abs(bl.beta))}°` : '領先 90°'}，平均扭矩 <b>${fmt(r.avg * 100)}%</b>。`; },
  () => { const kt = 60 / (TAU * bl.kv) * 1000; return `每安培產生 <b>${fmt(kt, 1)} mN·m</b>，${fmt(bl.I)} A 就是 ${fmt(kt * bl.I)} mN·m。`; },
  () => { const cu = bl.Ih ** 2 * PM.R, fe = PM.I0 * bl.n9 / PM.kv; return `合計 <b>${fmt(cu + fe)} W</b> 的熱，${cu > fe * 1.05 ? '大部分來自銅線' : cu < fe * 0.95 ? '大部分來自鐵芯與摩擦' : '銅線和鐵芯各半'}。`; },
  () => { const o = ops(); if (!o) return ''; const f = EM.effAt({ kv: bl.kv, V: bl.cells * 3.7, ...rewind(bl.kv), pts: [] }, o.full.n, o.full.q); return f ? `滿油門轉得到 ${fmt(o.full.n)} rpm，每顆馬達需要 <b>${fmt(f.I)} A</b>。` : `${fmt(bl.cells * 3.7, 1)} V 配 KV ${fmt(bl.kv)}，<b>電壓不夠</b>，轉不到滿油門需要的 ${fmt(o.full.n)} rpm。`; },
  () => { const s = svCalc(), e = Math.abs(s.tgt - sv.angle); return HD.H.turn ? `用手扳開了 ${fmt(e)}°，馬達正在用力抵抗。` : e > s.ess + 2 ? '擺臂正在轉向目標。' : `擺臂停住了，離目標還差 <b>${fmt(e)}°</b>。`; },
  () => { const s = stCalc(); return s.slip ? `負載 ${fmt(s.load * 1000)} mN·m 超過可用扭矩，<b>轉子跟不上脈衝</b>。` : `每步 <b>${fmt(1.8 / st.mode, st.mode === 16 ? 2 : 1)}°</b>，轉速 ${fmt(s.rpm, s.rpm < 100 ? 1 : 0)} rpm，扭矩還有餘裕。`; },
];
// 每一步的條件；第 2 個值是要維持幾秒才算（0 = 馬上）
const DO = [
  () => { const d = dc.th * 180 / Math.PI, c = Math.cos(dc.th); if (dc.free && c < 0) T.over = true; return [near(d, 60, 3), !dc.free && near(Math.abs(d), 90, 2), dc.free && T.over && c > 0]; },
  () => { const now = performance.now(), dead = dc.dead && now - dc.dead < 9000, E = HD.H.brush < 0.012; if (dead && dc.dead !== T.d) { T.d = dc.dead; T.th = dc.th; T.s = 0; } if (dead) T.s += T.dt; if (E) T.w0 = Math.abs(dc.w); return [dc.n === 1 && T.s > 0.4 && near(dc.th, T.th, 0.01), dc.n === 3 && T.d && dc.th - T.th > 1, !E && T.w0 > 0.6 && Math.abs(dc.w) < 0.6 * T.w0]; },
  () => [br.load <= 1, br.load >= 99, T.st && br.load <= 1 && br.V === 6].map((v, i) => { if (i === 1 && v) T.st = true; return v; }),
  () => [XP.on && XP.k > 0.95, XP.on && XP.pick === 'coil', XP.on && XP.pick === 'brgU'],
  () => [bl.only === 0, bl.a0 != null, bl.a0 != null && Math.abs(models.bldc.ang - bl.a0) * 7 >= TAU * 0.995],
  () => { if (bl.paused && !T.p) T.p = 0.001; if (bl.paused) T.p += T.dt; const six = bl.n6 >= 6; if (six) T.six = true; return [T.p > 0.6, six && (models.bldc.ang * 7 - bl.a6) > TAU * 0.9, T.six && !bl.paused]; },
  () => { if (bl.beta >= 58) T.b = true; return [bl.mode === 'foc', bl.mode === 'foc' && bl.beta >= 58, T.b && Math.abs(bl.beta) <= 2]; },
  () => { if (near(bl.kv, 2600, 50)) T.k = true; return [T.k && near(bl.kv, 2600, 50), T.k && bl.I >= 19.5 && near(bl.kv, 2600, 50), near(bl.kv, 650, 50)]; },
  () => [near(bl.Ih, 40, 1), bl.Ih <= 0.5, near(bl.n9, 10000, 500)],
  () => [bl.kv <= 750, near(bl.kv, 2600, 100), bl.cells === 3 && bl.kv >= 2400],
  () => { const s = svCalc(), e = Math.abs(s.tgt - sv.angle), ok = !HD.H.turn && e < s.ess + 1.5; if (HD.H.turn && e > s.ess + 12) T.pull = true; return [near(sv.pw, 1000, 20) && ok, near(sv.load, 60, 2) && ok, T.pull && ok]; },
  () => { const s = stCalc(); return [st.mode === 16, near(st.load, 80, 1) && !s.slip, st.rate >= 4900 && s.slip]; },
];
function check(dt) { T.dt = dt; const e = q('mo-say'); if (!e) return; const h = SAY[k](); if (e._h !== h) { e._h = h; e.innerHTML = h; } DO[k]().forEach((v, i) => { if (v) did(info, i); }); }

// ---------- 連結：{ step } 直接到那一步；{ type, step, from } 是舊網址（四種馬達各自編號） ----------
const OLD = { brushed: [0, 0, 0, 1, 1, 2], bldc: [3, 4, 5, 5, 6, 7, 9], servo: [10], stepper: [11], compare: [9] };
function take() { if (!active() || !window.LINK) return; const p = window.LINK.take('motor'); if (!p) return; if (p.from) { const o = ops(); if (o) { bl.kv = o.kv; bl.cells = o.cells; bl.keep = true; } } const L = p.type && OLD[p.type]; go(L ? L[Math.min(L.length - 1, +p.step || 0)] : +p.step || 0, true); bl.keep = false; }
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outlineMat.uniforms.res.value.set(w, h); outlineMat.uniforms.px.value = w < 620 ? 0.5 : 0.8; goShot(true); }
go(0, true); new ResizeObserver(resize).observe(stage); resize(); addEventListener('hashchange', () => setTimeout(take, 0)); take();
const clock = new THREE.Clock(), SH = { brushed: [1.6, 1.4], bldc: [0.98, 0.86], servo: [1.35, 0.8], stepper: [1.05, 0.95] }; let tU = 0;
guardLoop(renderer, canvas, () => {
  let raw = clock.getDelta(); const dt = Math.min(raw, 0.05); if (document.hidden || !active()) return; renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1);
  raw = Math.min(0.3, raw); const live = TICK[cur()](dt, raw); HD.tick(dt); tU += dt; if (live && tU > 0.06) { tU = 0; update(); } XP.tick(dt); check(dt); if (GP) GP.sync();
  if (tween) { tween.k = Math.min(1, tween.k + raw / 0.9); const e = 1 - (1 - tween.k) ** 3; camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
  shade.position.y = (XP.on ? XP.floor : models[cur()].floor) + 0.002; shade.scale.set(...(XP.on ? [0.85, 0.75] : SH[cur()]), 1); controls.update(); renderer.render(scene, camera); drawLabels();
});
window.MOTOR_DBG = renderer; window.MOTOR_LAB = { go, models, scene, renderer, camera, bl, dc, sv, st, get k() { return k; }, get XP() { return XP; }, get HD() { return HD; } };   // 測試用
