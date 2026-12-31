// 原理圖鑑｜變速箱（第 2 層元件頁，#gearbox、data-goto="gearbox:步驟"）
// 1 選檔（常嚙合與套筒）→ 2 接合方式（滑動齒輪、撥爪、同步器）→ 3 同步器換檔過程 → 4 撥叉與互鎖 → 5 倒檔惰輪 → 6 副變速與五速比較
// 顏色：橘 = 跟輸入軸轉、藍 = 跟輸出軸轉、綠 = 中間軸（副軸）、灰 = 空轉、金 = 套筒、紫 = 不轉的操縱件。軸沿 x，引擎在左。
// 1、2、4、5 步與汽車變速箱用 gear-geo.js 的漸開線齒輪；第 3 步與曳引機變速箱用 CAD 零件（tr-cad.js），齒數讀 tr-trb.js。
// 轉動件都放在 axle()：群組已轉 90°，裡面的零件一律以本地 z 為軸（本地 z = 場景 x）。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1500';
import { NOW, bo, pt as P, take, todo, tracker, why } from './explain.js?v=1500';
import * as G from './part-geo.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';
import { R_REAR, TEETH, RANGE, MAIN, SEL, GEAR_I, SLV } from './tr-trb.js?v=1500';
import { GEAR, FINAL as CAR_F } from './car86-names.js?v=1500';
import { loadDrivetrain } from './tr-cad.js?v=1500';

const TAU = Math.PI * 2, D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const C = { in: '#f2a33a', out: '#5b8def', cnt: '#4dab8c', free: '#c9d1da', slv: '#e9c46a', rail: '#9a8fd0', dark: '#8b96a3', brass: '#d6a13b', force: '#e8590c', bad: '#e03131', tyre: '#3a3f47', cast: '#59616c', bed: '#aab4bf', st: '#c9d1da' };
// ---------- 數值 ----------
const Z1 = [[18, 42], [25, 35], [32, 28]], M1 = 0.1;                                              // 第 1 步三對齒輪（示例值），中心距都是 3.0
const SY = { rc: 0.031, al: 7 * D, mu: 0.10, J: 0.02, n0: 2000 };                                  // 同步器：與曳引機 3.2 相同（估計值）
const CAR_I = Object.fromEntries(GEAR.map((g, i) => [i + 1, g]));                                  // AE86 的 T50 變速箱，同汽車 3.1
const CARZ = { '1': [19, 69], '2': [29, 59], '3': [37, 51], '4': [44, 44], '5': [47, 41], R: [16, 50] }, MC = 3 / 44;   // 3D 用的齒數（示意）；數字顯示用公布的齒比
const TR = { r: R_REAR, fin: 24 }, CAR = { r: 0.289 };
const s = { g1: 1, n1: 1500, way: 'dog', u: 0, nSh: 400, nIn: 900, p: 0, F: 300, ex: 0, lock: '1', view: '0', rail: [0, 0, 0], sel: 1, dir: 'R', zi: 22, mach: 'tr', rg: 'L', mg: '1', cg: '1', n6: 1500, play: true };

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '（312R：6 前進 2 倒檔、2–26 km/h）',
  ae: 'aeu86.org 規格頁：AE86 的五速手排（五個檔位的齒比、最終傳動比 4.300）',
  sync: A('https://www.firgelliauto.com/en-de/blogs/mechanisms/synchromesh', 'Firgelli：Synchromesh Mechanism') + '（換檔順序、錐角 6–7.5°、摩擦係數約 0.10、錐面扭矩的算法）',
  mga: A('https://mail.mgaguru.com/mgtech/gearbox/gt110b.htm', 'Gaylord，MGAguru：How the Interlock Arm Works') + '（撥叉軸、定位鋼珠；該車用互鎖臂，本頁畫的是鋼珠與插銷式）',
  own: '第 1、2、5 步的齒數與轉速為示例值；同步器尺寸與轉動慣量為估計值，與曳引機頁 3.2 相同',
  more: '延伸閱讀（尚未逐條核對原文）：Bosch Automotive Handbook，手排變速箱與同步器；' + A('https://en.wikipedia.org/wiki/Manual_transmission', 'Wikipedia：Manual transmission') + '；' + A('https://patents.google.com/patent/US4727765A/en', 'US 4727765 A，Shift mechanism for manual transmission'),
};
const go = (v, k, t) => `<a href="#${v}" data-goto="${v}:${k}">${t}</a>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`, key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;

const STEPS = [
  { s: '選檔', t: '選一對齒輪', src: [SRC.own, SRC.more],
    html: () => `${take('三對齒輪一直嚙合著轉。套筒卡住哪一顆，輸出軸就由那一對帶動。')}
      <p>${P('i1', '輸入軸', C.in)}上的齒輪和軸固定在一起。上方的${P('f1', '從動齒輪', C.free)}空套在${P('o1', '輸出軸', C.out)}上，轉速各不相同。${P('slv1', '套筒', C.slv)}（sleeve）用花鍵裝在輸出軸上，可以左右滑動。這種排法叫常嚙合（constant mesh）。</p>
      ${todo([{ do: '把左邊的套筒往右推到 2 檔', see: '2 檔齒輪變成藍色，輸出軸從 643 升到 1,071 rpm。' }, { do: '切到「空檔」', see: '三顆齒輪繼續轉，輸出軸沒有動力，慢慢停下。' }, { do: '切到 3 檔', see: '輸出軸 1,714 rpm，比輸入軸還快。' }])}${NOW}
      ${box(seg('gb-g1', '檔位', [['0', '空檔'], ['1', '1'], ['2', '2'], ['3', '3']]) + ctl('gb-n1', '輸入軸轉速', 750, 2200, 10))}
      ${res([['gb-o', '輸出軸轉速']])}
      ${why('為什麼不直接移動齒輪', `<p>齒輪在轉動中硬推進另一顆的齒縫，齒很容易撞壞。常嚙合讓每一對齒輪留在原位，換檔時只移動套筒，由套筒側面的粗齒接合。每一對的轉速和扭矩，由${go('torque', 1, '齒數比')}決定。</p>`)}`,
    adv: { has: '齒數和中心距的限制', html: () => `<p class="small">兩根軸的距離固定，所以同模數的每一對齒數和要相同，這裡三對是 18／42、25／35、32／28（示例值），加起來都是 60。齒數只能取整數，齒輪比因此不能任意指定。</p>` } },
  { s: '接合', t: '三種接合方式', src: [SRC.sync, SRC.own, SRC.more],
    html: () => `${take('兩個零件要接合，轉速必須先接近。三種方式的差別在於由誰來對齊轉速。')}
      <p id="gb-lead"></p>
      ${todo([{ do: '「撥爪」的推進拉到底', see: '齒輪 600 rpm、輸出軸 400 rpm，差 200。撥爪互撞，進不去。' }, { do: '輸入軸轉速降到 600 rpm', see: '兩邊都是 400 rpm，撥爪滑進去，接合完成。' }, { do: '切到「同步器」，推進拉到底', see: '錐面先接觸，自動把轉速差降到 0，再接合。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('gb-way', '接合方式', [['slide', '滑動齒輪'], ['dog', '撥爪'], ['sync', '同步器']]) + ctl('gb-u', '推進', 0, 1, 0.01) + ctl('gb-ni', '輸入軸轉速（油門）', 450, 1500, 10) + ctl('gb-ns', '輸出軸轉速（車速）', 300, 900, 10))}
      ${res([['gb-dn', '轉速差'], ['gb-st', '狀態']])}
      ${why('為什麼是調整輸入軸', `<p>輸出軸連著車輪，整台車的質量都在這一側，轉速無法在瞬間改變。換檔時踩下離合器，輸入軸就和引擎分開，剩下的轉動慣量很小，用錐面的摩擦力就能改變它的轉速。</p>`)}`,
    adv: { has: '進階：兩段式踩離合、能咬合的條件', html: () => `<p class="small">沒有同步器的車，駕駛要自己把轉速對上：退到空檔、放開離合器、補油門讓輸入軸加速到需要的轉速，再踩離合器入檔，老司機叫它<b>兩段式踩離合</b>（double clutching）。升檔時則是等輸入軸慢下來。</p><p class="small">本頁設定撥爪與滑動齒輪在轉速差 40 rpm 以內可以咬合（估計值）。實際值取決於爪的形狀、間隙與推力。</p>` } },
  { s: '同步', t: '同步器的換檔過程', src: [SRC.sync, SRC.own, SRC.more],
    html: () => `${take('轉速還沒相同時，鎖環擋住套筒。轉速相同以後，套筒才能通過。')}
      <p>${P('slv3', '套筒', C.slv)}推動${P('keys', '滑塊', C.rail)}，滑塊把${P('ring', '鎖環', C.brass)}（blocker ring）壓上${P('g3', '3 檔齒輪', C.free)}的錐面。畫面是 2 檔換 3 檔，齒輪要從 577 降到 382 rpm。</p>
      ${todo([{ do: '套筒推進拉到 50%，停住', see: '錐面摩擦，鎖環變紅，齒輪減速。套筒被鎖環的齒擋住。' }, { do: '推進拉到 100%', see: '兩邊同速，鎖環轉回原位，套筒咬住齒輪側面的齒。' }, { do: '推力加到 600 N', see: '錐面扭矩加倍，同步時間從 0.18 縮短到 0.09 秒。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
      ${box(ctl('gb-p', '套筒推進', 0, 1, 0.005) + ctl('gb-f', '推力', 100, 600, 10) + ctl('gb-ex', '沿軸拆開', 0, 1, 0.01))}
      ${cv('gb-cv3', '同步時齒輪與輸出軸的轉速')}${key([['#868e96', '3 檔齒輪（rpm）'], ['#3b6fd6', '輸出軸與套筒（rpm）']])}
      ${why('鎖環怎麼知道轉速還不同', `<p>有轉速差時，錐面的摩擦力把鎖環帶偏半個齒，齒尖對著齒尖，套筒推不過去。轉速相同以後，摩擦扭矩消失，套筒的斜面就能把鎖環推回原位。</p>`)}`,
    adv: { has: '進階：公式、符號表、錐角', html: () => `<p class="small">整組機構叫同步器（synchronizer）。</p><div class="fx"><span class="main">T = μ · F · r<sub>c</sub> ÷ sin α，t = J · Δω ÷ T</span></div>${gloss([['T', '錐面扭矩（cone torque，N·m）。'], ['F', '推力（axial force，N）。'], ['r<sub>c</sub>', '錐面平均半徑（m）：0.031（估計值）。'], ['α', '錐角（cone angle）：7°（估計值，常見 6–7.5°）。角度越小，扭矩越大，但太小會卡住分不開。'], ['J', '要加減速的輸入側轉動慣量（kg·m²）：約 0.02（估計值）。踩下離合器後，飛輪不算在內。'], ['Δω', '要消除的角速度差（rad/s），換算到輸入軸。']])}` } },
  { s: '互鎖', t: '撥叉與互鎖', src: [SRC.mga, SRC.more],
    html: () => `${take('互鎖機構保證一次只有一根撥叉軸能移動，不會同時掛上兩個檔。')}
      <p>${P('lev', '排檔桿', C.force)}推動三根${P('rail', '撥叉軸', C.rail)}（shift rail）的其中一根，軸上的撥叉夾住${P('slv4', '套筒', C.slv)}一起移動。三根軸之間，有兩顆${P('ball', '互鎖鋼珠', C.force)}和一支插銷。</p>
      ${todo([{ do: '拖一根撥叉軸，掛入任何一檔', see: '套筒跟著移動，那個檔的齒輪變成藍色。' }, { do: '再拖另一根撥叉軸', see: '推不動。鋼珠已經卡進它的凹槽。' }, { do: '互鎖切到「拿掉」，再拖另一根', see: '兩個檔同時接合，整組齒輪卡死。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('gb-gr', '檔位', [['N', '空'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['R', '倒']]) + seg('gb-lk', '互鎖', [['1', '裝上'], ['0', '拿掉']]) + seg('gb-vw', '視角', [['0', '整體'], ['1', '看互鎖']]))}
      ${why('鋼珠怎麼擋住另外兩根', `<p>鋼珠和插銷加起來的長度，只留下一個凹槽深度的空隙。一根軸移開中間，它的凹槽離開鋼珠，鋼珠就被擠進其他軸的凹槽，把它們固定在空檔。那根軸退回中間，其他軸才能再移動。</p>`)}`,
    adv: { has: '進階：鋼珠與插銷的長度、定位鋼珠', html: () => `<p class="small">鋼珠直徑 = 兩軸表面的間隙 + 一個凹槽深度；插銷長度 = 軸徑 − 一個凹槽深度。這樣三根軸之間永遠只剩一個凹槽深度的餘量。</p><p class="small">實際變速箱另有彈簧壓著的<b>定位鋼珠</b>（detent），讓撥叉軸停在檔位上不會自己滑出，本圖省略。撥叉軸排列為示意，各車不同；也有用互鎖臂代替鋼珠的設計。</p>` } },
  { s: '倒檔', t: '倒檔與惰輪', src: [SRC.own, SRC.more],
    html: () => `${take('兩顆齒輪嚙合，轉向相反。中間多一顆惰輪，輸出軸就再反轉一次。')}
      <p>前進時，${P('i5', '輸入軸', C.in)}的齒輪直接帶動${P('o5', '輸出軸', C.out)}。倒檔時，${P('id5', '惰輪', C.cnt)}（idler gear）沿軸滑進兩顆齒輪之間，動力多經過一次嚙合。</p>
      ${todo([{ do: '檔位切到「前進」', see: '惰輪滑開，輸出軸和輸入軸的轉向相反。' }, { do: '把惰輪往左拖進去，或切到「倒檔」', see: '輸出軸改成和輸入軸同方向，車輪往後轉。' }, { do: '惰輪齒數調到 32', see: '齒輪比仍是 2.00，和惰輪的大小無關。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('gb-dir', '檔位', [['F', '前進'], ['N', '空檔'], ['R', '倒檔']]) + ctl('gb-zi', '惰輪齒數', 18, 32, 1))}
      ${res([['gb-ri', '倒檔齒輪比'], ['gb-way5', '輸出軸轉向']])}
      ${why('惰輪為什麼不影響齒輪比', `<p>主動輪轉過幾個齒，惰輪就轉過幾個齒，從動輪也轉過同樣的齒數。惰輪只傳遞轉動，齒輪比仍由主動輪和從動輪的齒數決定。倒檔通常在車子停止後才掛入，所以許多變速箱的倒檔沒有同步器。</p>`)}`,
    adv: { has: '進階：為什麼惰輪齒數會消掉', html: () => `<div class="fx"><span class="main">i = (z<sub>惰</sub> ÷ z<sub>1</sub>) × (z<sub>2</sub> ÷ z<sub>惰</sub>) = z<sub>2</sub> ÷ z<sub>1</sub></span></div><p class="small">主動輪 18 齒、從動輪 36 齒（示例值）。惰輪多一次嚙合，摩擦損失也多一次，而且它的齒兩面都受力。</p>` } },
  { s: '檔位', t: '副變速與五速變速箱', src: [SRC.kv, SRC.ae, '曳引機齒數為推測（查無資料）；輪胎半徑 0.62 m、0.289 m 取外徑的一半，沒有算輪胎受壓的變形；汽車變速箱的齒數與排列為示意', SRC.more],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="gb-mc" role="group" aria-label="機種"><button type="button" data-v="tr">3 速 × 2 段</button><button type="button" data-v="car">五速</button></div></div><div id="gb-b6"></div>`,
    adv: { has: '進階：各檔齒輪比', html: () => `<p class="small">曳引機 3 速乘 2 段的排列是照年代推測的，它在車上的位置見${go('machinery', 7, '曳引機 3.2')}。汽車的數字取自 1983 年的 AE86，見${go('car', 3.1, '汽車 3.1')}；3D 的軸數與排列為示意，同步器以撥爪代替。</p><table class="steps tq-tab"><tr><th>曳引機</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr><tr><td>齒輪比（估計值）</td>${['1', '2', '3', '4', '5', '6'].map(g => `<td>${fmt(GEAR_I[g], 2)}</td>`).join('')}</tr></table><table class="steps tq-tab"><tr><th>汽車</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th></tr><tr><td>齒輪比</td>${['1', '2', '3', '4', '5'].map(g => `<td>${fmt(CAR_I[g], 3)}</td>`).join('')}</tr></table><p class="small">之後還要經過差速器與最終減速：曳引機再除以 24（估計值），汽車除以 ${CAR_F}。汽車的 5 檔小於 1，輸出軸轉得比輸入軸快，也就是<b>超速檔</b>（overdrive）。</p>` } },
];
const B6 = {
  tr: () => `${take('曳引機把兩段副變速和三段主變速串聯，5 對齒輪就有 6 個前進檔。')}
    <p>動力從${P('ti', '輸入軸', C.in)}經過${P('trg', '副變速的套筒', C.slv)}，下到${P('tc', '副軸', C.cnt)}（countershaft），再由主變速回到上方的${P('tm', '主軸', C.out)}。副變速（range gear）選高速段或低速段，主變速選 1、2、3 檔。</p>
    ${todo([{ do: '副變速切到「高速段」', see: '副軸變快，車速從 1.8 升到 6.4 km/h。主變速沒有動。' }, { do: '主變速切到 3', see: '變成 6 檔，車速 14.6 km/h，是 1 檔的 8 倍。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
    ${box(seg('gb-rg', '副變速', [['L', '低速段'], ['H', '高速段']]) + seg('gb-mg', '主變速', [['1', '1'], ['2', '2'], ['3', '3']]) + ctl('gb-n6', '引擎轉速', 750, 2200, 10))}${res([['gb-v', '車速（估計值）']])}
    ${cv('gb-cv6', '曳引機各檔車速與引擎轉速')}${key([['#e8590c', '現在的檔位'], ['#9aa5b1', '其他檔位']])}
    ${why('曳引機為什麼需要這麼大的範圍', `<p>犁田時要慢速、大扭矩，在路上要能跑得快，引擎轉速的範圍卻很窄。最快檔和最慢檔的齒輪比相差 8 倍，兩種工作才能都讓引擎在有力的轉速運轉。</p>`)}`,
  car: () => `${take('汽車的檔位排得密，換檔後引擎仍然留在有力的轉速範圍。')}
    <p>五個前進檔配三個${P('cs', '套筒', C.slv)}，${P('ci', '輸入軸', C.in)}和${P('co', '輸出軸', C.out)}之間每一檔有一對齒輪。圖上每條線是一個檔，斜率由齒輪比決定。</p>
    ${todo([{ do: '切到 2 檔', see: '1 換 2 檔，轉速從 7,600 掉到 4,280 rpm，剩 56%。' }, { do: '切到 5 檔', see: '4 換 5 檔只掉到 6,540 rpm，還有 86%。' }])}<p id="gb-say" class="ex-now" aria-live="polite"></p>
    ${box(seg('gb-cg', '檔位', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]) + ctl('gb-n6', '引擎轉速', 1000, 7600, 50))}${res([['gb-v', '車速（估計值）']])}
    ${cv('gb-cv6', '汽車各檔車速與引擎轉速')}${key([['#e8590c', '現在的檔位'], ['#9aa5b1', '其他檔位']])}
    ${why('高速檔的齒輪比為什麼排得近', `<p>速度快的時候，空氣阻力大，換檔後如果轉速掉太多，引擎輸出的功率就不夠繼續加速。所以高速檔之間的差距小，低速檔用來起步，差距可以大一些。</p>`)}`,
};

const $c = document.getElementById('gbcanvas'); if ($c) firstVisit('gearbox', init);

function init() {
  const lab = createLab({ view: 'gearbox', canvas: 'gbcanvas', info: 'gbinfo', eyebrow: '元件 · 傳動', title: '變速箱', concept: 'gearbox', steps: STEPS, enter, tick, shot,
    parts: { i1: () => [i1], o1: () => [o1], f1: () => go1, slv1: () => col1, sg: () => [sg2], i2: () => [i2], co: () => lab.step === 1 ? [co2] : [oC], fg: () => [fg2, cone2], rg: () => [rg2], slv3: () => [Q.slv], keys: () => [Q.keys], ring: () => [Q.r3], g3: () => [Q.g3], lev: () => [lev, knob], rail: () => rails, slv4: () => colC, ball: () => [...balls, pin], i5: () => [i5], o5: () => [o5], id5: () => [id5], ti: () => [T.in], trg: () => [T.s.sRg], tc: () => [T.cnt], tm: () => [T.main], cs: () => colC, ci: () => [iC] } });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const axle = (p, y, z = 0, x = 0) => { const h = grp(p, x, y, z); h.rotation.y = Math.PI / 2; const g = grp(h); g.holder = h; return g; };
  // ---------- 幾何（軸 = 本地 z） ----------
  function rev(pts, n = 56) { const v = pts.map(([r, z]) => new THREE.Vector2(r, z)); v.push(v[0].clone()); let a = 0; for (let i = 0; i < v.length - 1; i++) a += v[i].x * v[i + 1].y - v[i + 1].x * v[i].y; if (a < 0) v.reverse();
    const g = new THREE.LatheGeometry(v, n).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); if (r < 1e-6) continue; const nz = q.getZ(i), t = Math.sqrt(Math.max(0, 1 - nz * nz)), k = Math.sign(q.getX(i) * x + q.getY(i) * y) || 1; q.setXYZ(i, k * t * x / r, k * t * y / r, nz); } g.deleteAttribute('uv'); return g; }
  const ring = (r0, r1, a, b, n) => rev([[r0, a], [r1, a], [r1, b], [r0, b]], n), rod = (r, a, b, n = 24) => new THREE.CylinderGeometry(r, r, b - a, n).rotateX(Math.PI / 2).translate(0, 0, (a + b) / 2);
  const PC = { cast: C.cast, steel: C.st, cage: C.brass };
  const put = (o, parent, at = [0, 0, 0], col = {}) => { const g = grp(parent, ...at); for (const [k, v] of Object.entries(o)) if (v) mesh(v, col[k] || PC[k] || C.st, { parent: g, line: !/cage|steel/.test(k) }); return g; };   // 多材料零件；小鋼件不描邊
  const PD = TAU / 6;                                                               // 撥爪 6 個，一個節距 60°
  function lugs(a, b, off = 0) { const L = []; for (let i = 0; i < 6; i++) { const c = i * PD + off, h = 11.5 * D, sh = new THREE.Shape([[0.8, -1], [0.8, -0.33], [0.8, 0.33], [0.8, 1], [0.42, 1], [0.42, 0], [0.42, -1]].map(([q, t]) => new THREE.Vector2(Math.cos(c + t * h) * q, Math.sin(c + t * h) * q))); L.push(G.slab(sh, a, b, { b: 0.018 })); } return L; }
  // 齒輪：dog = +1／−1 時，那一側加撥爪
  function gear(par, z, m, w, color, at = 0, dog = 0, extra = null) { const L = [G.spurGear(m, z, w, { n: m < 0.09 ? 3 : 4 })]; if (dog) { const e = w / 2; L.push(G.alongZ(G.tube(0.3, 0.86, dog > 0 ? 0 : -e, dog > 0 ? e : 0, 0.02, { n: m < 0.09 ? 30 : 44 })), ...lugs(dog > 0 ? e - 0.02 : -e - 0.13, dog > 0 ? e + 0.13 : -e + 0.02)); } if (extra) L.push(extra);
    const g = mesh(G.merge(L), color, { parent: par, ...(m < 0.09 ? { hull: G.gearHull(m, z, w) } : {}) }); g.position.z = at; g.z = z; const mk = mesh(G.alongZ(G.rod(0.055, w / 2 - 0.01, w / 2 + 0.03, 0.01, { n: 16 })), '#f4f6f8', { parent: g, line: false }); mk.position.x = m * z / 2 - m * 2.1; return g; }
  const collarG = () => G.merge(G.alongZ(G.turned([[0.2, -0.2], [0.8, -0.2], [0.8, -0.07], [0.62, -0.07, -0.02], [0.62, 0.07, -0.02], [0.8, 0.07], [0.8, 0.2], [0.2, 0.2]], 0.028, { n: 40 })), ...lugs(0.18, 0.33), ...lugs(-0.33, -0.18));
  const collar = (par, at) => { const g = mesh(collarG(), C.slv, { parent: par }); g.position.z = at; g.x0 = at; return g; };
  // 花鍵軸：兩端是光滑的軸頸（給軸承），中間是花鍵 sa–sb，最外端有倒角階級
  const splined = (par, r, a, b, col, sa = a + 0.95, sb = b - 0.95, line = true) => mesh(G.alongZ(G.merge(G.shaft([[r * 0.8, 0.22], [r, sa - a - 0.2], [r * 0.98, sb - sa - 0.04], [r, b - sb - 0.2], [r * 0.8, 0.22]], { x: a, n: 32 }), G.splineShaft(r * 1.2, sa, sb, 10))), col, { parent: par, line });
  const paint = (m, c) => { m.material = lab.mat(c); };
  const UP = Math.PI / 2;                                                           // 從下面的軸看上面的軸
  const drive = (th, za, zb, f = UP) => f + Math.PI - Math.PI / zb + (f - th) * za / zb, undrive = (tb, za, zb, f = UP) => f + (f + Math.PI - Math.PI / zb - tb) * zb / za;   // 嚙合：主動角 ↔ 從動角
  const near = (x, p, o = 0) => Math.round((x - o) / p) * p + o;
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.7 }), floor = (x, w, y) => { shade.position.set(x, y, 0); shade.scale.set(w, 5, 1); };
  const plates = (p, xs, ys, base, o = {}) => { const E = G.endPlate({ ys, base, ...o }); xs.forEach(x => put(E, p, [x, 0, 0])); };   // 兩端的軸承端板
  const bedAt = (p, x, L, y, w = 2.7) => mesh(G.bed(L, w, 0.26).translate(x, y, 0), C.bed, { parent: p });
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.1; }; return g; }
  // 轉向的弧形箭頭（繞 x 軸，畫在本地 xy 平面）
  function turnArrow(par, R, col, at) { const g = grp(par); g.position.z = at; const mk = d => { const q = grp(g), P = Array.from({ length: 25 }, (_, i) => { const a = UP + d * (-0.9 + 1.8 * i / 24); return V(Math.cos(a) * R, Math.sin(a) * R); }); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 30, 0.05, 8), col, { parent: q }); const h = mesh(new THREE.ConeGeometry(0.15, 0.36, 16).translate(0, 0.12, 0), col, { parent: q }); h.position.copy(P[24]); h.rotation.z = UP + d * 0.9 + (d > 0 ? 0 : Math.PI); return q; }; const a = mk(1), b = mk(-1); g.set = d => { a.visible = d > 0; b.visible = d < 0; }; return g; }
  const SLOW = 1 / 22;                                                              // 慢動作：畫面轉速 = 實際 ÷ 22
  const W = n => n * TAU / 60 * SLOW;

  let EZ = 0.2;                                                                   // 緩動比例：依實際時間計算，慢的電腦也會到位

  // ==================== 1 常嚙合 ====================
  const G1 = grp(), i1 = axle(G1, -1.5), o1 = axle(G1, 1.5), X1 = [-1.5, 0, 1.5], W1 = 0.42;
  splined(i1, 0.18, -3.8, 3.7, C.in, -2.3, 2.7); splined(o1, 0.18, -3.35, 4.3, C.out, -2.3, 2.75); const gi1 = Z1.map(([a], k) => gear(i1, a, M1, W1, C.in, X1[k])), fr1 = Z1.map(() => axle(G1, 1.5)), go1 = Z1.map(([, b], k) => gear(fr1[k], b, M1, W1, C.free, X1[k], k === 1 ? -1 : 1)); void gi1;
  const col1 = [collar(o1, -0.7), collar(o1, 2.25)], TG = k => k === 1 ? [-0.7 - 0.26, 2.25] : k === 2 ? [-0.7 + 0.16, 2.25] : k === 3 ? [-0.7, 2.25 - 0.21] : [-0.7, 2.25];
  plates(G1, [-2.85, 3.3], [-1.5, 1.5], -4.05); bedAt(G1, 0.22, 7.9, -4.05);
  const L1 = { i: label('輸入軸', pt(G1, -4.1, -1.15)), o: label('輸出軸', pt(G1, 4.0, 1.95)), g: Z1.map((_, k) => label('', pt(G1, X1[k] - 0.2, 1.5 + Z1[k][1] * M1 / 2 + 0.5))) };
  const st1 = { a: 0, o: 0, w: 0, on: 0, k: 0 };
  col1.forEach((c, j) => { let x0 = 0; lab.drag(c, { cursor: 'ew-resize', start: p => { x0 = p.x; }, move: p => { const d = p.x - x0; if (Math.abs(d) < 0.12) return; const n = j ? (d < 0 ? 3 : 0) : d < 0 ? 1 : 2; if (n !== s.g1) { s.g1 = n; lab.sync(); } } }); });
  function tick1(dt) { const g = s.g1, d = dt * W(s.n1), t = TG(g); st1.a += d; i1.rotation.z = st1.a; const gA = Z1.map(([a, b]) => drive(st1.a, a, b)); fr1.forEach((f, k) => { f.rotation.z = gA[k]; });
    col1.forEach((c, j) => { c.position.z = lerp(c.position.z, t[j], EZ); }); const seated = g && Math.abs(col1[g === 3 ? 1 : 0].position.z - t[g === 3 ? 1 : 0]) < 0.06;
    if (!seated) { st1.on = 0; st1.w *= Math.exp(-dt * 1.5); st1.o += st1.w * dt; } else { const q = gA[g - 1]; if (st1.on !== g) { st1.on = g; st1.k = near(st1.o - q, PD, PD / 2); st1.e = st1.o - q - st1.k; } st1.e *= Math.exp(-dt * 12); st1.o = q + st1.k + st1.e; st1.w = -W(s.n1) * Z1[g - 1][0] / Z1[g - 1][1]; }
    o1.rotation.z = st1.o; go1.forEach((m, k) => paint(m, st1.on === k + 1 ? C.out : C.free));
    Z1.forEach(([a, b], k) => L1.g[k].set(`${k + 1} 檔 <b>${fmt(s.n1 * a / b)} rpm</b>`)); const i = g ? Z1[g - 1][1] / Z1[g - 1][0] : 0, no = g ? s.n1 / i : 0;
    lab.put('gb-o', g ? `${fmt(no)} rpm` : '不受帶動'); }

  // ==================== 2 接合方式 ====================
  const G2 = grp(), ZA = 24, ZB = 36, i2 = axle(G2, -1.5), f2 = axle(G2, 1.5), o2 = axle(G2, 1.5), W2 = 0.5;
  splined(i2, 0.18, -3.5, 3.75, C.in, -1.0, 1.0); gear(i2, ZA, M1, W2, C.in); splined(o2, 0.18, -3.05, 4.3, C.out, -0.9, 2.8); const fg2 = gear(f2, ZB, M1, W2, C.free, 0, 1), sg2 = gear(o2, ZB, M1, W2, C.out, 1.2, 0, G.alongZ(G.turned([[0.2, 0.2], [0.8, 0.2], [0.8, 0.53], [0.62, 0.53, -0.02], [0.62, 0.67, -0.02], [0.8, 0.67], [0.8, 0.8], [0.2, 0.8]], 0.028, { n: 60 }))), co2 = collar(o2, 1.05), cone2 = mesh(G.alongZ(G.turned([[0.88, 0.2], [1.16, 0.2], [1.06, 0.36], [0.88, 0.36]], 0.015, { n: 64 })), C.free, { parent: f2 }), rg2 = mesh(G.alongZ(G.merge(G.turned([[0.93, 0], [1.1, 0], [1.14, 0.05], [1.14, 0.13], [0.86, 0.13], [0.86, 0.09]], 0.012, { n: 64 }), ...Array.from({ length: 24 }, (_, i) => G.block(0.05, 0.05, 0.07, 0.01, 0.01).translate(0.1, 1.15, 0).rotateX(i / 24 * TAU)))), C.brass, { parent: o2 });
  plates(G2, [-2.55, 3.35], [-1.5, 1.5], -3.55); bedAt(G2, 0.4, 7.4, -3.55);
  const push2 = arrow(C.force, G2, 0.08), rail2 = grp(G2); mesh(G.alongY(G.turned([[0, -0.05], [0.09, -0.05], [0.13, 0.02, -0.04], [0.21, 0.18, -0.1], [0.17, 0.36, -0.08], [0, 0.4]], 0.02, { n: 36 })).translate(0, -0.15, 0), C.force, { parent: rail2 });
  const fkD = mesh(G.merge(G.shiftFork({ r: 0.65, L: 1.02, t: 0.11, rr: 0.1 }).translate(-0.4, -1.25, 0), G.tubeAlong([[-0.4, -0.24, 0], [-0.12, -0.23, 0], [0, -0.05, 0]], 0.06, 14, 12)), C.rail, { parent: rail2 }), fkS = mesh(G.shiftFork({ r: 0.65, L: 2.02, t: 0.11, rr: 0.1 }).translate(0, -2.25, 0), C.rail, { parent: rail2 });
  const L2 = { i: label('', pt(G2, -4.0, -1.15)), g: label('', pt(G2, -0.9, 3.75)), o: label('', pt(G2, 3.9, 1.95)), x: label('打齒', pt(G2, 0.55, 2.75), 'gb-bad') };
  const st2 = { u: 0, on: false, ain: 0, out: 0, e: 0, hit: 0, t: 0 }, CT = { slide: 0.56, dog: 0.64, sync: 0.45 };
  const want2 = () => ({ slide: undrive(st2.out, ZA, ZB), dog: undrive(st2.out - PD / 2, ZA, ZB) })[s.way === 'slide' ? 'slide' : 'dog'], pit2 = () => s.way === 'slide' ? TAU / ZA : PD * ZB / ZA;
  for (const o of [co2, sg2, rail2]) { let x0 = 0, u0 = 0; lab.drag(o, { cursor: 'ew-resize', start: p => { x0 = p.x; u0 = s.u; }, move: p => { s.u = clamp(u0 - (p.x - x0) / 0.9, 0, 1); lab.sync(); } }); }
  function tick2(dt, run) { const w = s.way, c = CT[w], real = Math.max(dt, run), nG = () => s.nIn * ZA / ZB; let dn = nG() - s.nSh, hit = false, syn = false; st2.t += run;
    if (!st2.on && s.u > c) { if (w === 'sync') { if (Math.abs(dn) < 8) st2.on = true; else if (st2.u > c - 0.04) { syn = true; s.nIn += clamp(-dn * ZB / ZA, -520 * real, 520 * real); lab.sync(); } } else if (Math.abs(dn) < 40) st2.on = true; else hit = st2.u > c - 0.04; if (st2.on) { const k = want2(); st2.k = near(st2.ain - k, pit2()); st2.e = st2.ain - k - st2.k; } }
    if (st2.on && s.u < c - 0.08) st2.on = false;
    if (st2.on && Math.abs(dn) > 0.5) { s.nIn = s.nSh * ZB / ZA; lab.sync(); } dn = nG() - s.nSh;
    const goal = st2.on || s.u < c ? s.u : c; st2.u = lerp(st2.u, goal, EZ); st2.hit = lerp(st2.hit, hit ? 1 : 0, EZ);
    st2.out -= run * W(s.nSh); if (st2.on) { st2.e *= Math.exp(-real * 14); st2.ain = want2() + st2.k + st2.e; } else st2.ain += run * W(s.nIn);
    i2.rotation.z = st2.ain; f2.rotation.z = drive(st2.ain, ZA, ZB); o2.rotation.z = st2.out; const j = hit ? Math.sin(st2.t * 90) * 0.022 : 0;
    fg2.visible = w !== 'slide'; co2.visible = w !== 'slide'; sg2.visible = w === 'slide'; cone2.visible = rg2.visible = w === 'sync'; const x = w === 'slide' ? lerp(1.2, 0, st2.u) + j : lerp(1.05, 0.58, st2.u) + j; if (w === 'slide') sg2.position.z = x; else co2.position.z = x; rg2.position.z = Math.max(0.36, x - 0.48);
    paint(fg2, st2.hit > 0.4 ? C.bad : st2.on ? C.out : C.free); paint(sg2, st2.hit > 0.4 ? C.bad : C.out); paint(cone2, syn ? C.force : st2.on ? C.out : C.free); L2.x.on = st2.hit > 0.4;
    fkS.visible = w === 'slide'; fkD.visible = w !== 'slide'; const hy = w === 'slide' ? 3.75 : 2.75; rail2.position.set(x + (w === 'slide' ? 0.6 : 0.4), hy, 0); push2.set(V(x + (w === 'slide' ? 1.7 : 1.5), hy, 0), V(-1, 0, 0), 1); L2.g.on = w !== 'slide'; 
    L2.i.set(`輸入軸 <b>${fmt(s.nIn)} rpm</b>`); L2.g.set(`齒輪 <b>${fmt(nG())} rpm</b>`); L2.o.set(`輸出軸 <b>${fmt(s.nSh)} rpm</b>`); lab.put('gb-dn', `${fmt(Math.abs(dn))} rpm`); lab.put('gb-st', st2.on ? '已接合' : hit ? '打齒' : syn ? '同步中' : '分離');
    lab.put('gb-say', st2.on ? '接合完成，齒輪和輸出軸同速。' : hit ? '轉速差太大，齒端互撞，<b>無法接合</b>。調整輸入軸轉速，讓轉速差接近 0。' : syn ? '錐面摩擦正在讓輸入側和輸出軸同速。' : s.u > c ? '' : w === 'sync' ? '尚未接合。同步器不必先對齊轉速。' : `尚未接合。輸入軸要在 ${fmt(s.nSh * ZB / ZA)} rpm 左右，兩邊才會同速。`); }
  const LEAD = { slide: `${P('sg', '整顆齒輪', C.out)}沿著花鍵滑過去，齒直接插進${P('i2', '輸入軸的齒輪', C.in)}。轉速要由駕駛對齊，沒對好就會撞傷傳力的齒。`, dog: `上下兩顆齒輪一直嚙合，${P('co', '套筒', C.slv)}側面的粗齒插進${P('fg', '齒輪', C.free)}側面，叫撥爪（dog clutch）。轉速仍要由駕駛對齊，撞壞的是撥爪，齒輪不受影響。`, sync: `${P('co', '套筒', C.slv)}和${P('fg', '齒輪', C.free)}之間多了一個${P('rg', '黃銅鎖環', C.brass)}。鎖環的錐面先貼上齒輪，用摩擦力讓兩邊同速，叫同步器（synchronizer）。` };

  // ==================== 3 同步器（CAD） ====================
  const G3 = grp(), K3 = 5.2, S3 = grp(G3), Q = {}; S3.scale.setScalar(K3); S3.rotation.y = Math.PI; let cad = null; const msg = label('載入 CAD 零件…', pt(scene, -0.8, 0, 0)); msg.on = false;
  const CUT = [new THREE.Plane(V(0, 0, -1), 0), new THREE.Plane(V(0, -1, 0), 0)], PS = TAU / 36, XS = SLV.s23.x;
  const L3 = {}, st3 = { m: 0, r: 0, v: 0, hold: 0 };
  function build3(c) { const M = (p, n, col, cut = true, dx = 0) => mesh(c.geometry(n).clone().translate(dx, 0, 0), col, { parent: p, cut }), g = () => grp(S3);
    Q.sh = g(); mesh(G.merge(G.splineShaft(0.088, -0.82, -0.66, 12), G.shaft([[0.07, 0.04], [0.092, 0.1], [0.105, 1.2], [0.092, 0.1], [0.07, 0.04]], { x: -0.7, c: 0.008, n: 48 }), G.splineShaft(0.088, 0.66, 0.82, 12), G.at(G.snapRing(0.105, 0, 0.012), -0.56), G.at(G.snapRing(0.105, 0, 0.012), 0.55)), C.out, { parent: Q.sh }); Q.hub = grp(Q.sh); M(Q.hub, 'sync_hub', C.out); Q.keys = grp(Q.sh); M(Q.keys, 'sync_keys', C.rail, false); Q.slv = grp(Q.sh); M(Q.slv, 'sync_sleeve', C.slv);
    Q.r3 = grp(Q.sh); Q.r3m = M(Q.r3, 'ring_3', C.brass); Q.r2 = grp(Q.sh); M(Q.r2, 'ring_2', C.brass); Q.g3 = g(); Q.g3m = M(Q.g3, 'm3', C.free, true, -XS); Q.g2 = g(); M(Q.g2, 'm2', C.free, true, -XS);
    Q.mR = Q.r3m.material = Q.r3m.material.clone(); Q.mR.userData.c = new THREE.Color(C.brass); lab.cutExtra(Q.mR);
    for (const [k, t, y] of [['g3', '3 檔齒輪', 0.5], ['r3', '鎖環', -0.36], ['keys', '滑塊', 0.33], ['hub', '轂', -0.36], ['slv', '套筒', 0.42], ['r2', '鎖環', -0.36], ['g2', '2 檔齒輪', 0.54]]) L3[k] = label(t, pt(S3, 0, y, 0));
    lab.drag(Q.slv, { cursor: 'ew-resize', start: p => { Q.dx = [p.x, s.p]; }, move: p => { s.play3 = false; s.p = clamp(Q.dx[1] - (p.x - Q.dx[0]) / 0.9, 0, 1); lab.sync(); } }); }
  const ph = p => p < 0.35 ? p / 0.35 * 0.45 : p < 0.7 ? 0.45 : 0.45 + (p - 0.7) / 0.3 * 0.55;   // 套筒位置（同 tr-trb.js）
  const calc3 = () => { const nM = SY.n0 / GEAR_I['2'], n0 = SY.n0 / GEAR_I['3'], T = SY.mu * s.F * SY.rc / Math.sin(SY.al), dw = Math.abs(nM * GEAR_I['3'] - SY.n0) * TAU / 60; return { nM, n0, T, t: SY.J * dw / T }; };
  function tick3(dt, run) { const Y = calc3(), real = Math.max(dt, run); if (s.play3 && !lab.dragging) { if (s.p >= 1) { st3.hold += real; if (st3.hold > 1.8) { s.p = 0; st3.hold = 0; } } else { s.p = Math.min(1, s.p + real * (s.p < 0.35 ? 0.35 / 0.9 : s.p < 0.7 ? 0.35 / clamp(Y.t * 9, 0.7, 4) : 0.35)); } lab.sync(); }
    const p = s.p, k = clamp((p - 0.35) / 0.35, 0, 1), nG = lerp(Y.n0, Y.nM, k), st = p < 0.35 ? 0 : p < 0.7 ? 1 : p < 0.86 ? 2 : 3; lab.put('gb-say', ['滑塊把鎖環推上齒輪的錐面。', '錐面摩擦，齒輪減速，<b>套筒被擋住</b>。', '兩邊同速，鎖環轉回原位。', '套筒接合齒輪側面的齒，入檔完成。'][st] + `同步約 <b>${fmt(Y.t, 2)} 秒</b>，錐面扭矩 ${fmt(Y.T, 1)} N·m（估計值）。`); const e = 0.05, tEnd = Math.max(0.5, Y.t * 1.5), tt = p < 0.35 ? e * p / 0.35 : p < 0.7 ? e + k * Y.t : Math.min(tEnd, e + Y.t + (p - 0.7) / 0.3 * (tEnd - e - Y.t));
    plot(lab.q('gb-cv3'), { x: [0, tEnd], y: [300, 650], xt: [0, +(tEnd / 2).toFixed(2), +tEnd.toFixed(2)], yt: [300, 400, 500, 600], xl: '時間 s', area: [[e, e + Y.t, 'rgba(232,89,12,.1)', '摩擦']], s: [{ p: [[0, Y.n0], [e, Y.n0], [e + Y.t, Y.nM], [tEnd, Y.nM]], c: '#868e96' }, { p: [[0, Y.nM], [tEnd, Y.nM]], c: '#3b6fd6' }], v: tt, dots: [[tt, nG, '#868e96']] });
    if (!cad) return; const ex = s.ex, off = ph(p) * 0.13, kOff = Math.min(off, 0.055), psh = kOff / 0.055, wk = 1 / 10;
    st3.m += run * Y.nM * TAU / 60 * wk; if (p >= 0.7) st3.r = lerp(st3.r, near(st3.r, PS), 1 - Math.exp(-real * 10)); else st3.r += run * (nG - Y.nM) * TAU / 60 * wk;
    Q.sh.rotation.x = -st3.m; Q.g3.rotation.x = -(st3.m + st3.r); Q.g2.rotation.x = -(st3.m - st3.m * 0.34); Q.g3m.material = p >= 0.86 ? Q.blue ||= outCut() : Q.grey ||= Q.g3m.material;
    Q.slv.position.x = off + 0.30 * ex; Q.keys.position.x = kOff - 0.27 * ex; Q.r3.position.x = 0.085 + 0.025 * psh + 0.55 * ex; Q.r2.position.x = -0.085 - 0.5 * ex; Q.g3.position.x = 0.85 * ex; Q.g2.position.x = -0.8 * ex; st3.v = lerp(st3.v, p < 0.7 ? psh : 0, EZ); Q.r3.rotation.x = -PS / 2 * st3.v;
    Q.mR.color.copy(Q.mR.userData.c).lerp(new THREE.Color('#ff5a1f'), p > 0.33 && p < 0.7 ? 0.75 * (1 - k * 0.6) : 0); const X = { g3: 0.29 + 0.85 * ex, r3: 0.11 + 0.55 * ex, keys: -0.27 * ex, hub: 0, slv: off + 0.3 * ex, r2: -0.1 - 0.5 * ex, g2: -0.29 - 0.8 * ex }; for (const n in L3) { L3[n].at.position.x = X[n]; L3[n].on = lab.step === 2 && (ex > 0.3 || n === 'g3' || n === 'slv' || n === 'r3' || n === 'g2'); } }
  const outCut = () => { const m = Q.g3m.material.clone(); m.color.set(C.out); lab.cutExtra(m); return m; };

  // ==================== 4、6 汽車五速箱（4 加撥叉） ====================
  const GC = grp(), iC = axle(GC, -1.5), oC = axle(GC, 1.5), WC = 0.34, XC = { '1': -3.35, '2': -1.85, '3': -0.75, '4': 0.75, '5': 1.85, R: 3.35 }, SC = [-2.6, 0, 2.6], KEYS = ['1', '2', '3', '4', '5', 'R'], railOf = { '1': [0, -1], '2': [0, 1], '3': [1, -1], '4': [1, 1], '5': [2, -1], R: [2, 1] };
  splined(iC, 0.18, -5.3, 4.95, C.in, -4.0, 4.0, false); splined(oC, 0.18, -4.95, 5.4, C.out, -4.0, 4.0, false); const fC = {}, gC = {}, colC = SC.map(x => collar(oC, x)); KEYS.forEach((k, i) => { gear(iC, CARZ[k][0], MC, WC, C.in, XC[k]); fC[k] = axle(GC, 1.5); gC[k] = gear(fC[k], CARZ[k][1], MC, WC, C.free, XC[k], i % 2 ? -1 : 1); });
  const ZI = 22, tri = (a, za, zi, zb, m) => { const d1 = m * (za + zi) / 2, d2 = m * (zb + zi) / 2, y = (d1 * d1 - d2 * d2 + a * a) / (2 * a); return [y, Math.sqrt(Math.max(0, d1 * d1 - y * y))]; };   // 惰輪中心：從下軸往上 y、往外 z
  // 本地 +x = 場景 −z：惰輪在場景 +z 側 → 方向角 = atan2(y, −z)
  const pC = tri(3, 22, ZI, 47, MC), idC = axle(GC, -1.5 + pC[0], pC[1]); gear(idC, ZI, MC, WC, C.cnt, XC.R); mesh(G.alongZ(G.shaft([[0.15, 0.1], [0.1, 1.05], [0.14, 0.24]], { x: XC.R - 0.5 })), C.st, { parent: idC }); { const m = mesh(G.arm(Math.hypot(...pC), 0.36, 0.24, 0.14, { b0: 0.19, b1: 0.1 }).rotateY(Math.PI / 2), C.cast, { parent: GC }); m.position.set(4.13, -1.5, 0); m.rotation.x = Math.atan2(pC[1], pC[0]); } const phA = Math.atan2(pC[0], -pC[1]), phB = Math.atan2(3 - pC[0], pC[1]);
  const stC = { a: 0, o: 0, on: null, k: 0, e: 0, w: 0 };
  plates(GC, [-4.55, 4.55], [-1.5, 1.5], -3.95); bedAt(GC, 0, 10.3, -3.95);
  function carBox(run, n, r3, jam) { if (!jam) stC.a += run * W(n); iC.rotation.z = stC.a; const ang = {}; for (const k of KEYS) { const [a, b] = CARZ[k]; if (k === 'R') { const t = drive(stC.a, a, ZI, phA); idC.rotation.z = t; ang.R = drive(t, ZI, b, phB); } else ang[k] = drive(stC.a, a, b); fC[k].rotation.z = ang[k]; }
    colC.forEach((c, j) => { c.position.z = SC[j] + r3[j] * 0.25; }); const on = KEYS.filter(k => { const [j, d] = railOf[k]; return r3[j] * d > 0.7; }), g = on[0]; if (!g) { stC.on = null; stC.w *= Math.exp(-run * 1.5); stC.o += stC.w * run; } else { if (stC.on !== g) { stC.on = g; stC.k = near(stC.o - ang[g], PD, PD / 2); stC.e = stC.o - ang[g] - stC.k; } stC.e *= Math.exp(-Math.max(run, 0.01) * 12); stC.o = ang[g] + stC.k + stC.e; stC.w = (g === 'R' ? 1 : -1) * W(n) * CARZ[g][0] / CARZ[g][1]; }
    oC.rotation.z = stC.o; for (const k of KEYS) paint(gC[k], on.length > 1 && on.includes(k) ? C.bad : on.includes(k) ? C.out : C.free); return on; }
  // 撥叉、撥叉軸、互鎖
  const G4 = grp(GC), RY = 4.35, ZS = 0.62, RR = 0.2, NE = 0.1, BR = (ZS - 2 * RR + NE) / 2, IX = 4.55, r4 = [0, 0, 0], rails = [0, 1, 2].map(j => { const g = grp(G4, 0, RY, (j - 1) * ZS), pr = [[0.001, -4.85], [RR - 0.03, -4.85], [RR, -4.82]]; for (let i = -6; i <= 6; i++) { const u = i / 6 * 0.148; pr.push([RR - Math.max(0, Math.sqrt(BR * BR - u * u) - (BR - NE)), IX + u]); } pr.push([RR, 5.17], [RR - 0.03, 5.2], [0.001, 5.2]);
    mesh(rev(pr, 32).rotateY(Math.PI / 2), C.rail, { parent: g, cut: true }); const x = SC[j], dz = -(j - 1) * ZS; mesh(G.merge(G.at(G.shiftFork({ r: 0.65, L: RY - 1.5, dz: (j - 1) * ZS, t: 0.12, rr: RR }), x, 1.5 - RY, dz), G.slab(G.poly([[-0.4, -0.27], [0.4, -0.27], [0.4, 0.62], [0.15, 0.62], [0.15, 0.24], [-0.15, 0.24], [-0.15, 0.62], [-0.4, 0.62]], 0.05), -0.24, 0.24, { b: 0.03, holes: [] })), C.rail, { parent: g }); mesh(G.alongY(G.capScrew(0.07)).translate(-0.27, 0.6, 0), C.st, { parent: g, line: false }); return g; });
  const balls = [0, 1].map(() => mesh(new THREE.SphereGeometry(BR, 24, 16), C.force, { parent: G4 })), pin = mesh(G.alongZ(G.rod(0.06, -RR + NE / 2, RR - NE / 2, 0.02, { n: 24 })), C.force, { parent: G4 }), blk = mesh(G.plate(G.rect(2.2, 0.8, 0.16), -0.33, 0.33, { b: 0.05, seg: 2 }), C.dark, { parent: G4, op: 0.26 }); blk.position.set(IX, RY, 0);
  { const y0 = 1.5 + 0.15 - RY, side = x => [mesh(G.merge(...[-1, 1].map(k => G.block(0.32, -0.36 - y0, 0.3, 0.05, 0.03).translate(x, (y0 - 0.36) / 2, k * 0.5)), G.block(0.62, 0.12, 2.2, 0.04, 0.03).translate(x, -0.46, 0)), C.cast, { parent: G4 }), mesh(G.merge(...[-1, 1].flatMap(k => [-1, 1].map(q => G.alongY(G.bolt(0.13)).translate(x + q * 0.2, -0.4, k * 0.98)))), C.st, { parent: G4, line: false })]; for (const m of [...side(IX), ...side(-4.55)]) m.position.y = RY; mesh(G.plate(G.rect(2.0, 0.76, 0.16), -0.28, 0.28, { b: 0.05, seg: 2, holes: [-1, 0, 1].map(k => G.circle(RR + 0.015, k * ZS, 0)) }), C.cast, { parent: G4 }).position.set(-4.55, RY, 0); }
  const lev = grp(G4), stick = mesh(G.alongY(G.turned([[0, 0], [0.12, 0], [0.12, 0.05], [0.075, 0.1], [0.11, 0.42], [0.11, 0.46], [0.06, 1], [0, 1]], 0.004, { n: 24 })), C.st, { parent: lev }), knob = mesh(new THREE.SphereGeometry(0.32, 36, 24), C.force, { parent: G4 }), piv = V(0, 5.75, 0); mesh(new THREE.SphereGeometry(0.21, 28, 18), C.st, { parent: G4 }).position.copy(piv);
  // 排檔桿的球座：鎖在兩端板之間的橫梁上
  mesh(G.merge(G.alongY(G.turned([[0.17, -0.14], [0.4, -0.14], [0.4, 0.02], [0.3, 0.16, -0.03], [0.2, 0.16], [0.225, 0]], 0.02, { n: 48 })).translate(0, 5.75, 0), G.slab(G.poly([[-0.16, 5.62], [0.16, 5.62], [0.16, 5.76], [-0.16, 5.76]], 0.03), -1.3, -0.34, { b: 0.02 }), G.at(G.tube(0.1, 0.22, -0.3, 0.3), 0, 5.69, -1.4), ...[-4.55, 4.55].map(x => G.merge(G.block(0.2, 1.75, 0.24, 0.05, 0.03).translate(x, 4.86, -1.24), G.at(G.tube(0.1, 0.22, -0.15, 0.15), x, 5.69, -1.4)))), C.cast, { parent: G4 }); mesh(G.at(G.rod(0.1, -4.8, 4.8), 0, 5.69, -1.4), C.st, { parent: G4 });
  const L4 = [label('撥叉軸', pt(G4, -4.3, RY + 0.35, -0.5)), label('撥叉', pt(G4, -2.5, 3.1, 0.3)), label('排檔桿', pt(G4, 0.45, 6.9, 0)), label('互鎖鋼珠', pt(G4, IX + 0.2, RY + 0.75, 0.6))], LN = ['1／2', '3／4', '5／倒'].map((t, j) => label(t, pt(rails[j], 5.35, 0.05)));
  const CUT4 = [new THREE.Plane(V(0, -1, 0), RY)];                                  // 看互鎖時把撥叉軸的上半剖掉，露出凹槽、鋼珠與插銷
  const st4 = { bump: 0, j: 0, t: 0 };
  const free4 = j => s.lock === '0' || s.rail.every((v, i) => i === j || v === 0);
  const setRail = (j, v) => { if (s.rail[j] === v) return true; if (v && !free4(j)) { st4.bump = 0.6; st4.j = j; return false; } s.rail[j] = v; if (v) s.sel = j; lab.sync(); return true; };
  rails.forEach((g, j) => { let x0 = 0; lab.drag(g, { cursor: 'ew-resize', start: p => { x0 = p.x - s.rail[j] * 0.35; }, move: p => { const v = clamp(Math.round((p.x - x0) / 0.35), -1, 1); setRail(j, v); } }); });
  { let a = null; for (const o of [knob, stick]) lab.drag(o, { glow: [knob, stick], cursor: 'move', start: p => { a = [p.x, p.y, s.sel, s.rail[s.sel]]; }, move: p => { const dx = p.x - a[0], dy = p.y - a[1]; if (s.rail[s.sel] === 0 && Math.abs(dy) > 0.3 && Math.abs(dy) > Math.abs(dx)) { s.sel = clamp(a[2] + Math.round(dy / 0.55), 0, 2); return; } setRail(s.sel, clamp(a[3] - Math.round(dx / 0.6), -1, 1)); } }); }
  const gearNow = () => { const o = KEYS.filter(k => { const [j, d] = railOf[k]; return s.rail[j] === d; }); return o; };
  function tick4(dt, run) { const real = Math.max(dt, run); st4.t += real; st4.bump = Math.max(0, st4.bump - real); for (let j = 0; j < 3; j++) { r4[j] = lerp(r4[j], s.rail[j], EZ); rails[j].position.x = r4[j] * 0.25 + (st4.bump && st4.j === j ? Math.sin(st4.t * 60) * 0.03 : 0); }
    const on = gearNow(), jam = on.length > 1, act = carBox(run, 900, r4, jam); void act; const m = r4.map(v => Math.abs(v) > 0.5), hasL = s.lock === '1'; balls.forEach(b => { b.visible = hasL; }); pin.visible = hasL; L4[3].on = hasL;
    const zt = [m[0] ? -ZS + RR + BR : m[1] || m[2] ? -ZS + RR - NE + BR : -ZS / 2, m[2] ? ZS - RR - BR : m[0] || m[1] ? ZS - RR + NE - BR : ZS / 2]; balls.forEach((b, i) => { b.position.set(IX, RY, lerp(b.position.z, zt[i], EZ)); }); pin.position.set(IX + r4[1] * 0.25, RY, lerp(pin.position.z, m[0] ? NE / 2 : m[2] ? -NE / 2 : 0, EZ));
    const f = V(rails[s.sel].position.x, RY + 0.42, (s.sel - 1) * ZS); lev.pf = (lev.pf || f.clone()).lerp(f, EZ); const d = piv.clone().sub(lev.pf).normalize(), top = piv.clone().addScaledVector(d, 1.75); lev.position.copy(lev.pf); lev.quaternion.setFromUnitVectors(V(0, 1), d); stick.scale.y = top.distanceTo(lev.pf); knob.position.copy(top);
    lab.put('gb-say', jam ? `<b>卡死</b>：${on.map(k => k === 'R' ? '倒檔' : k + ' 檔').join('和 ')}同時接合，輸出軸不能同時有兩種轉速。實車會熄火，甚至打壞齒輪。` : st4.bump ? '推不動，鋼珠卡在這根軸的凹槽裡。先把另一根退回空檔。' : on.length ? `${on[0] === 'R' ? '倒檔' : on[0] + ' 檔'}接合。${hasL ? '另外兩根撥叉軸被鋼珠鎖住。' : '沒有互鎖，另外兩根還能推。'}` : '三根軸都在空檔，任何一根都能移動。'); }

  // ==================== 5 倒檔 ====================
  const G5 = grp(), i5 = axle(G5, -1.7), o5 = axle(G5, 1.7), f5 = axle(G5, 1.7), id5 = axle(G5, 0); splined(i5, 0.18, -4.2, 3.5, C.in, -2.6, 1.9); splined(o5, 0.18, -3.95, 4.7, C.out, -2.4, 2.4);
  gear(i5, 24, M1, 0.42, C.in, -1.6); const gF = gear(f5, 44, M1, 0.42, C.free, -1.6, 1), c5 = collar(o5, -0.75); gear(i5, 18, M1, 0.42, C.in, 1.2); gear(o5, 36, M1, 0.42, C.out, 1.2); let idG = null, idZ = 0; const idS = mesh(G.alongZ(G.merge(G.shaft([[0.17, 0.1], [0.12, 2.0], [0.15, 0.34]], { x: 0.55 }), G.at(G.nut(0.22, 0.15), 2.84))), C.st, { parent: id5.holder }), arm5 = mesh(G.rod(0.1, 0, 0.1), C.cast, { parent: G5 }), wh = grp(o5); wh.position.z = 4.2; { const T = G.agTyre({ r: 1.28, w: 0.62, lugs: 15 }); mesh(G.alongZ(T.tyre), C.tyre, { parent: wh }); mesh(G.alongZ(T.rim), C.out, { parent: wh }); } void idS;
  plates(G5, [-3.4, 3.1], [-1.7, 1.7], -4.1); bedAt(G5, -0.15, 8.1, -4.1);
  const T5 = [turnArrow(i5.holder, 1.4, C.force, -2.5), turnArrow(id5.holder, 1.9, C.force, 1.62), turnArrow(o5.holder, 1.6, C.force, 4.7)], st5 = { a: 0, o: 0, id: 0, x: 2.35, w: 0, on: null, k: 0, e: 0, y: 0, z: 0 };
  { let x0 = 0; lab.drag(c5, { cursor: 'ew-resize', start: p => { x0 = p.x; }, move: p => { const d = p.x - x0; if (d < -0.25 && s.dir !== 'F') { s.dir = 'F'; lab.sync(); x0 = p.x; } else if (d > 0.25 && s.dir === 'F') { s.dir = 'N'; lab.sync(); x0 = p.x; } } }); }
  const L5 = { i: label('輸入軸', pt(G5, -3.1, -1)), d: label('', pt(id5.holder, 0, 0, 0)), o: label('', pt(G5, 4.5, 3.95)) };
  function build5() { if (idZ === s.zi) return; idZ = s.zi; if (idG) { idG.removeFromParent(); idG.traverse(o => o.geometry && o.geometry.dispose()); } idG = gear(id5, idZ, M1, 0.42, C.cnt, st5.x); let x0 = 0; lab.drag(idG, { glow: [id5], cursor: 'ew-resize', start: p => { x0 = p.x; }, move: p => { const d = p.x - x0; if (d > 0.35 && s.dir === 'R') { s.dir = 'N'; lab.sync(); x0 = p.x; } else if (d < -0.35 && s.dir !== 'R') { s.dir = 'R'; lab.sync(); x0 = p.x; } } }); [st5.y, st5.z] = tri(3.4, 18, idZ, 36, M1); id5.holder.position.set(0, -1.7 + st5.y, st5.z); const L = Math.hypot(st5.y, st5.z); arm5.geometry.dispose(); lab.swap(arm5, G.arm(L, 0.36, 0.3, 0.16, { b0: 0.19, b1: 0.12 }).rotateY(Math.PI / 2)); arm5.position.set(2.72, -1.7, 0); arm5.rotation.x = Math.atan2(st5.z, st5.y); }
  function tick5(dt, run) { build5(); const real = Math.max(dt, run), w = W(700); st5.a += run * w; i5.rotation.z = st5.a; f5.rotation.z = drive(st5.a, 24, 44); const R = s.dir === 'R', F = s.dir === 'F'; st5.x = lerp(st5.x, R ? 1.2 : 2.35, EZ); idG.position.z = st5.x; c5.position.z = lerp(c5.position.z, F ? -1.6 + 0.59 : -0.75, EZ);
    const fa = Math.atan2(st5.y, -st5.z), fb = Math.atan2(3.4 - st5.y, st5.z), inR = R && st5.x < 1.6, inF = F && c5.position.z < -0.98; st5.id = drive(st5.a, 18, idZ, fa); if (st5.x < 1.62) id5.rotation.z = st5.id;
    const tgt = inR ? drive(st5.id, idZ, 36, fb) : inF ? f5.rotation.z : null, md = inR ? 'R' : inF ? 'F' : null; if (!md) { st5.on = null; st5.w *= Math.exp(-run * 2); st5.o += st5.w * run; } else { if (st5.on !== md) { st5.on = md; const p = inR ? TAU / 36 : PD; st5.k = near(st5.o - tgt, p, inR ? 0 : PD / 2); st5.e = st5.o - tgt - st5.k; } st5.e *= Math.exp(-real * 12); st5.o = tgt + st5.k + st5.e; st5.w = inR ? w / 2 : -w * 24 / 44; } o5.rotation.z = st5.o; paint(gF, inF ? C.out : C.free);
    T5[0].set(1); T5[1].set(inR ? -1 : 0); T5[2].set(inR ? 1 : inF ? -1 : 0); L5.d.at.position.set(0, Math.max(2.35, 0.1 * idZ / 2 + 0.4), 1.6); L5.d.set(`惰輪 <b>${idZ} 齒</b>`); L5.o.set(inR ? '<b>後退</b>' : inF ? '<b>前進</b>' : '空檔');
    lab.put('gb-ri', '2.00'); lab.put('gb-way5', inR ? '和輸入軸相同' : inF ? '和輸入軸相反' : '—'); lab.put('gb-say', inR ? `兩次嚙合，方向反轉兩次。惰輪 ${idZ} 齒，齒輪比 36 ÷ 18 = 2。` : inF ? '一次嚙合，方向反轉一次。惰輪沒有接觸。' : '兩邊都沒有接合，輸出軸沒有動力。'); }

  // ==================== 6 曳引機 3 × 2（CAD） ====================
  const GT = grp(), KT = 2.3, ST = grp(GT), T = {}; ST.scale.setScalar(KT); ST.rotation.y = Math.PI; ST.position.set(-8.05 * KT, 2.7 * KT, 0); const YI = -2.41, YC = -2.99, LT = {}, stT = { a: 0, c: 0, m: 0 };
  function buildT(c) { const at = y => grp(ST, 0, y, 0), M = (p, n, col) => mesh(c.geometry(n), col, { parent: p }); T.in = at(YI); T.cnt = at(YC); T.main = at(YI); M(T.in, 'input_shaft', C.in); M(T.cnt, 'counter_shaft', C.cnt); M(T.main, 'main_shaft', C.out); M(T.in, 'hub_sRg', C.in); M(T.main, 'hub_s1R', C.out); T.g = {}; T.f = {};
    for (const k of ['inH', 'inL', 'm1', 'm2', 'm3', 'mR']) { T.f[k] = at(YI); T.g[k] = M(T.f[k], k, C.free); } for (const k of ['cH', 'cL', 'c1', 'c2', 'c3', 'cR']) M(T.cnt, k, C.cnt);
    T.s = { sRg: grp(T.in), s23: grp(T.main), s1R: grp(T.main) }; M(T.s.sRg, 'sleeve_sRg', C.slv); M(T.s.s23, 'sync_sleeve', C.slv); M(T.s.s1R, 'sleeve_s1R', C.slv); const h = grp(T.main); h.position.x = SLV.s23.x; M(h, 'sync_hub', C.out);
    const k = 1 / KT, jr = g => g.scale(k, k, k); mesh(jr(G.merge(G.shaft([[0.2, 0.2], [0.25, 0.75]], { x: 3.05 - 18.515 }), G.shaft([[0.25, 0.75], [0.2, 0.2]], { x: -4.1 - 18.515 }))), C.cnt, { parent: T.cnt });   // 副軸兩端的軸頸（在端板的軸承裡）
    plates(GT, [-3.42, 3.62], [0.667, -0.667], -2.35, { bore: 0.25, R: 0.63, d: 0.3, W: 2.3 }); bedAt(GT, 0.1, 8.7, -2.35, 2.8); const cp = G.coupling(0.62, 0.24, 0.5); put({ paint: G.at(cp.paint, -25.2, 0, 0), steel: G.at(cp.steel, -25.2, 0, 0) }, grp(T.main, 0, 0, 0), [0, 0, 0], { paint: C.out }).scale.setScalar(k);
    LT.r = label('副變速', pt(ST, SLV.sRg.x, YI + 0.62, 0)); LT.m = label('主變速', pt(ST, -8.45, YI + 0.72, 0)); LT.i = label('', pt(ST, -6.25, YI + 0.3, 0)); LT.c = label('', pt(ST, -6.5, YC - 0.35, 0)); LT.o = label('', pt(ST, -10.4, YI + 0.3, 0)); }
  const gT = () => Object.keys(SEL).find(k => SEL[k][0] === s.rg && SEL[k][1] === s.mg);
  const vOf = (g, n) => s.mach === 'tr' ? n / (GEAR_I[g] * TR.fin) * TAU * TR.r * 0.06 : n / (CAR_I[g] * CAR_F) * TAU * CAR.r * 0.06;
  function tick6(dt, run) { const tr = s.mach === 'tr', g = tr ? gT() : s.cg, L = tr ? ['1', '2', '3', '4', '5', '6'] : ['1', '2', '3', '4', '5'], n = s.n6, v = vOf(g, n);
    if (tr && cad) { const [r, m] = SEL[g], d = run * W(n) * 1.2, dc = d / RANGE[r]; stT.a += d; stT.c += dc; stT.m += dc / MAIN[m]; T.in.rotation.x = -stT.a; T.cnt.rotation.x = stT.c; T.main.rotation.x = -stT.m; T.f.inH.rotation.x = -stT.c * RANGE.H; T.f.inL.rotation.x = -stT.c * RANGE.L; for (const k of ['1', '2', '3']) T.f['m' + k].rotation.x = -stT.c / MAIN[k]; T.f.mR.rotation.x = stT.c / MAIN.R;
      const to = { sRg: SLV.sRg.to[r], s23: m === '1' ? SLV.s23.x : SLV.s23.to[m], s1R: m === '1' ? SLV.s1R.to['1'] : SLV.s1R.x }; for (const k in to) T.s[k].position.x = T.s[k].position.x ? lerp(T.s[k].position.x, to[k], EZ) : to[k]; for (const k in T.g) paint(T.g[k], k === 'in' + r ? C.in : k === 'm' + m ? C.out : C.free); LT.i.set(`輸入軸 <b>${fmt(n)}</b>`); LT.c.set(`副軸 <b>${fmt(n / RANGE[r])}</b>`); LT.o.set(`主軸 <b>${fmt(n / GEAR_I[g])} rpm</b>`); }
    if (!tr) { const t = [0, 0, 0], [j, d] = railOf[g]; t[j] = d; for (let i = 0; i < 3; i++) r4[i] = lerp(r4[i], t[i], EZ); carBox(run, n / 5, r4, false); }
    lab.put('gb-v', `${fmt(v, 1)} km/h`); const I = tr ? GEAR_I : CAR_I, hi = L[L.length - 1], ix = L.indexOf(g), nm = tr ? 2200 : 7600; lab.put('gb-sp', `${fmt(I['1'] / I[hi], 1)} 倍`);
    lab.put('gb-say', (tr ? `副變速 ${fmt(RANGE[s.rg], 2)} × 主變速 ${fmt(MAIN[s.mg], 2)} = ${fmt(I[g], 2)}，也就是 <b>${g} 檔</b>。` : '') + (tr ? '' : ix ? `從 ${L[ix - 1]} 檔的 ${fmt(nm)} rpm 換上來，引擎掉到 <b>${fmt(Math.round(nm * I[g] / I[L[ix - 1]] / 10) * 10)} rpm</b>，剩 ${fmt(I[g] / I[L[ix - 1]] * 100)}%。` : '1 檔，用來起步。'));
    const xm = tr ? 25 : 240, ym = tr ? 2400 : 8500; plot(lab.q('gb-cv6'), { x: [0, xm], y: [0, ym], xt: tr ? [0, 5, 10, 15, 20, 25] : [0, 50, 100, 150, 200], yt: tr ? [0, 1500, 2200] : [0, 4000, 7600], yl: '引擎 rpm', xl: '車速 km/h', s: L.map(k => ({ p: [[0, 0], [vOf(k, nm), nm]], c: k === g ? '#e8590c' : '#9aa5b1', w: k === g ? 3 : 1.6 })), dots: [[v, n, '#e8590c']] }); }
  // 直接推套筒換檔：取離目前位置最近的檔（曳引機模型左右反過來放，場景 +x = 模型 −x）
  const pull6 = (obj, scale, opts) => { let x0 = 0, l0 = 0; lab.drag(obj, { on: () => lab.step === 5, cursor: 'ew-resize', start: p => { x0 = p.x; l0 = scale > 0 ? obj.position.z : obj.position.x; }, move: p => { const x = l0 + (p.x - x0) / scale, o = opts(); let b = null; for (const [q, f] of o) if (!b || Math.abs(q - x) < Math.abs(b[0] - x)) b = [q, f]; if (b) { b[1](); lab.sync(); } } }); };
  colC.forEach((c, j) => pull6(c, 1, () => [...KEYS.filter(k => k !== 'R' && railOf[k][0] === j).map(k => [SC[j] + railOf[k][1] * 0.25, () => { s.cg = k; }]), ...(railOf[s.cg][0] === j ? [] : [[SC[j], () => {}]])]));
  const pullT = () => { pull6(T.s.sRg, -KT, () => Object.keys(RANGE).filter(r => SLV.sRg.to[r] != null).map(r => [SLV.sRg.to[r], () => { s.rg = r; }])); pull6(T.s.s23, -KT, () => [...['2', '3'].map(m => [SLV.s23.to[m], () => { s.mg = m; }]), ...(s.mg === '1' ? [[SLV.s23.x, () => {}]] : [])]); pull6(T.s.s1R, -KT, () => [[SLV.s1R.to['1'], () => { s.mg = '1'; }], ...(s.mg === '1' ? [] : [[SLV.s1R.x, () => {}]])]); };
  function body6() { const b = lab.q('gb-b6'); if (!b) return; b.innerHTML = B6[s.mach](); const tr = s.mach === 'tr'; GT.visible = tr; GC.visible = !tr; floor(0, tr ? 11 : 12.5, tr ? -2.63 : -4.23); s.n6 = tr ? 1500 : 6000; r4.fill(0); for (const k in LT) LT[k].on = tr;
    lab.bindSeg('gb-rg', () => s.rg, v => { s.rg = v; }); lab.bindSeg('gb-mg', () => s.mg, v => { s.mg = v; }); lab.bindSeg('gb-cg', () => s.cg, v => { s.cg = v; }); lab.bind('gb-n6', () => s.n6, v => `${fmt(v)} rpm`, v => { s.n6 = v; }); lab.frame(); }

  // ==================== 共用 ====================
  function shot(k) { return [{ c: [0.1, -0.5, 0], w: 9.8, h: 10.1, dir: [0.45, 0.3, 1] }, { c: [0.3, -0.25, 0], w: 9, h: 9.2, dir: [0.5, 0.28, 1] }, { c: [0, 0, 0], w: lerp(6.4, 13, s.ex), h: 6.2, dir: [0.62, 0.42, 1] }, s.view === '1' ? { c: [IX - 0.1, RY, 0], w: 3, h: 2.5, dir: [0.35, 1.5, 0.8] } : { c: [0.4, 1.0, 0], w: 12.6, h: 13, dir: [0.42, 0.34, 1] }, { c: [0.6, -0.55, 0.4], w: 10.6, h: 10.2, dir: [0.75, 0.3, 1] }, s.mach === 'tr' ? { c: [0.8, -0.4, 0], w: 12, h: 4.9, dir: [0.4, 0.34, 1] } : { c: [0.1, -0.5, 0], w: 11.6, h: 9.8, dir: [0.42, 0.3, 1] }][k]; }
  function enter(k) { Object.assign(s, { g1: 1, n1: 1500, way: 'dog', nSh: 400, nIn: 900, F: 300, ex: 0, lock: '1', view: '0', rail: [0, 0, 0], sel: 1, dir: 'R', zi: 22, rg: 'L', mg: '1', cg: '1' }); G1.visible = k === 0; G2.visible = k === 1; G3.visible = k === 2; GC.visible = k === 3; G4.visible = k === 3; G5.visible = k === 4; GT.visible = false; for (const n in L3) L3[n].on = false; for (const n in LT) LT[n].on = false; lab.setCut(k === 2 ? CUT : k === 3 && s.view === '1' ? CUT4 : []);
    if ((k === 2 || k === 5) && !cad && !msg.on) { msg.on = true; loadDrivetrain().then(c => { build3(c); buildT(c); pullT(); cad = c; msg.on = false; if (lab.step !== 5 || s.mach !== 'tr') for (const n in LT) LT[n].on = false; lab.dirty(); }).catch(e => { console.error('gearbox CAD', e); msg.set('零件模型讀取失敗，請重新整理。'); }); }
    const rpm = v => `${fmt(v)} rpm`, pc = v => fmt(v * 100) + '%';
    if (k === 0) { lab.bindSeg('gb-g1', () => s.g1, v => { s.g1 = +v; }); lab.bind('gb-n1', () => s.n1, rpm, v => { s.n1 = v; }); floor(0.2, 10, -4.33); }
    if (k === 1) { const ld = () => lab.put('gb-lead', LEAD[s.way]); s.u = 0; st2.u = 0; st2.on = false; lab.bindSeg('gb-way', () => s.way, v => { s.way = v; s.u = 0; s.nIn = 900; s.nSh = 400; st2.on = false; ld(); lab.sync(); }); ld(); lab.bind('gb-u', () => s.u, pc, v => { s.u = v; }); lab.bind('gb-ni', () => s.nIn, rpm, v => { if (!st2.on) s.nIn = v; }); lab.bind('gb-ns', () => s.nSh, rpm, v => { s.nSh = v; }); floor(0.4, 9.5, -3.83); }
    if (k === 2) { s.play3 = !lab.reduce; s.p = 0; lab.bind('gb-p', () => s.p, pc, v => { s.play3 = false; s.p = v; }); lab.bind('gb-f', () => s.F, v => `${fmt(v)} N`, v => { s.F = v; if (s.p >= 0.35) { s.p = 0.3; s.play3 = true; } }); lab.bind('gb-ex', () => s.ex, pc, v => { s.ex = v; lab.frame(); }); floor(0, 9, -2.9); }
    if (k === 3) { lab.bindSeg('gb-gr', () => { const o = gearNow(); return o.length > 1 ? '' : o[0] || 'N'; }, v => { if (v === 'N') { s.rail = [0, 0, 0]; return; } const [j, d] = railOf[v]; if (s.lock === '1') s.rail = [0, 0, 0]; setRail(j, d); }); lab.bindSeg('gb-lk', () => s.lock, v => { s.lock = v; if (v === '1' && gearNow().length > 1) s.rail = [0, 0, 0]; lab.sync(); }); lab.bindSeg('gb-vw', () => s.view, v => { s.view = v; lab.setCut(v === '1' ? CUT4 : []); lab.frame(); }); floor(0, 12.5, -4.23); }
    if (k === 4) { lab.bindSeg('gb-dir', () => s.dir, v => { s.dir = v; }); lab.bind('gb-zi', () => s.zi, v => `${fmt(v)} 齒`, v => { s.zi = v; }); build5(); floor(0, 11, -4.38); }
    if (k === 5) { lab.bindSeg('gb-mc', () => s.mach, v => { s.mach = v; body6(); }); body6(); } syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn primary cl-next" hidden>↻ 換檔</button><button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const nx = bar.querySelector('.cl-next'), bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); nx.hidden = lab.step !== 2; }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; if (!s.play) s.play3 = false; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame()); nx.addEventListener('click', () => { s.p = 0; st3.hold = 0; s.play3 = true; s.play = true; syncBar(); lab.sync(); });
  const track = tracker(lab, { 0: { ok: m => { if (s.g1 === 2) m.a = 1; return [s.g1 === 2, m.a && !s.g1, s.g1 === 3]; }, now: () => s.g1 ? `齒數比 ${Z1[s.g1 - 1][0]}：${Z1[s.g1 - 1][1]}，${fmt(s.n1)} × ${Z1[s.g1 - 1][0]} ÷ ${Z1[s.g1 - 1][1]} = ${bo(`${fmt(s.n1 * Z1[s.g1 - 1][0] / Z1[s.g1 - 1][1])} rpm`)}。` : '兩個套筒都在中間，沒有卡住任何齒輪。' },
    1: { ok: m => { if (s.way === 'dog' && st2.hit > 0.5) m.h = 1; return [m.h, m.h && s.way === 'dog' && st2.on, s.way === 'sync' && st2.on && s.u > 0.8]; } },
    2: { ok: m => { if (!s.play3 && s.p >= 0.4 && s.p <= 0.68) m.h = 1; return [m.h, m.h && !s.play3 && s.p >= 0.98, s.F >= 590]; } },
    3: { ok: m => { const n = gearNow().length; if (s.lock === '1' && n === 1) m.a = 1; return [n === 1, m.a && s.lock === '1' && st4.bump > 0, s.lock === '0' && n > 1]; } },
    4: { ok: m => { if (st5.on === 'F') m.a = 1; return [st5.on === 'F', m.a && st5.on === 'R', s.zi >= 31]; } },
    tr: { ok: () => [s.rg === 'H', s.rg === 'H' && s.mg === '3'] }, car: { ok: () => [s.cg === '2', s.cg === '5'] } }, () => lab.step === 5 ? s.mach : lab.step);
  let last = '', settle = 0;
  function tick(dt) { track(); EZ = 1 - Math.exp(-12 * Math.max(dt, 0.012)); const k = lab.step, run = s.play ? dt : 0; [tick1, tick2, tick3, tick4, tick5, tick6][k](dt, run); const sig = JSON.stringify(s) + [cad ? 1 : 0, st1.a, st2.t, st3.m, stC.a, st5.a, stT.a].join(); if (sig !== last || st4.bump) { last = sig; settle = 40; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.GEARBOX_LAB = { s, lab, tick, st4, st5, col1, Q, st2, setRail };   // 測試用
}
