// 原理圖鑑｜輪胎（第 2 層元件頁，#tyre、data-goto="tyre:步驟"）
// 1 接地面積與胎壓 → 2 構造：斜交胎與輻射胎 → 3 抓地：摩擦與土壤剪切、滑轉率 → 4 下陷與滾動阻力 → 5 配重與輪距 → 6 曳引機胎與汽車胎
// 顏色：深灰 = 橡膠、淺灰 = 輪圈、橘 = 力、藍 = 土壤或路面的反力、褐 = 土。車輪的軸沿 z（朝讀者），前進方向 = 右（+x）；第 5 步從車後看，軸沿 x。
// 長度以公尺計算，畫面放大 U 倍。胎的尺寸、土壤數值與曳引機頁 6.1（tr-trf.js、tractor-lab.js 的 SOIL）相同。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1340';
import { contactShadow } from './mach-light.js?v=1340';

const TAU = Math.PI * 2, D = Math.PI / 180, G9 = 9.81, U = 3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const C = { tyre: '#525b66', lug: '#a3adb8', rim: '#c9d1da', disc: '#e9a15a', steel: '#aab4c0', dark: '#8b96a3', force: '#e8590c', soil: '#1971c2', road: '#cfd5dc', till: '#a87850', mud: '#7d614b', print: '#5b8def', tube: '#8fb1f5', ply: '#e9c46a', ply2: '#d9a05b', belt: '#9a8fd0', bead: '#c9d1da' };
// ---------- 數值 ----------
const TR = { R: 0.6225, w: 0.315, b: 0.27, rim: 0.356, mass: 460, p: 1.0 }, CR = { R: 0.32, w: 0.205, b: 0.16, rim: 0.178, mass: 330, p: 2.2 };   // 12.4-28 與 205/70 VR14；b：接地寬（估計值）；mass：每個後輪的荷重 kg
const FILL = 0.87, STEEL_L = 0.01;                                 // 接地印痕佔外接矩形的比例；鋼輪在硬路面的接觸長度（估計值）
const GROUND = {                                                   // z：曳引機後胎（460 kg、1 bar）的下陷 m；n：下陷指數；調到和曳引機 6.1 的滾動阻力係數 0.03、0.08、0.15 一致（估計值）
  road: { name: '鋪面', col: C.road, z: 0, n: 1 }, hard: { name: '硬地', col: '#b8a68c', z: 0.005, n: 1 }, till: { name: '耕地', col: C.till, z: 0.03, n: 0.54 }, mud: { name: '濕泥', col: C.mud, z: 0.08, n: 0.43 } };
const GRIP = {                                                     // 最大牽引係數、曲線斜率、滾動阻力係數；耕地與濕泥的人字紋和曳引機 6.1 相同，其餘估計值
  lug: { road: [0.75, 20, 0.02], till: [0.65, 12, 0.08], mud: [0.4, 8, 0.15] }, car: { road: [0.9, 20, 0.015], till: [0.35, 12, 0.1], mud: [0.15, 8, 0.2] } };
const grip = (tr, g, x) => { const [m, k] = GRIP[tr][g]; return g === 'road' ? m * Math.max(0, 1.12 * (1 - Math.exp(-k * x)) - 0.35 * x) : m * (1 - Math.exp(-k * x)); };   // 鋪面：有峰值；土壤：趨近上限
const effi = (tr, g, x) => { const f = grip(tr, g, x); return f > 0 ? Math.max(0, f - GRIP[tr][g][2]) * (1 - x) / f : 0; };
const best = (tr, g) => { let b = 0, v = 0; for (let i = 1; i <= 50; i++) { const e = effi(tr, g, i / 100); if (e > v) { v = e; b = i; } } return b; };
const patch = (T, kg, p) => { const A = kg * G9 / (p * 1e5), L = Math.min(1.6 * T.R, A / T.b / FILL); return { A, L, d: T.R - Math.sqrt(T.R ** 2 - L * L / 4) }; };   // 接地面積、長度、胎的壓縮量
// 陷進土裡時，接地長度 = 壓平段的後半 + 前方貼著斜坡的弧；下陷由平均壓力與土的承載力平衡求出（二分法）
const HYS = 0.015, reach = (T, q, z) => q.L / 2 + Math.sqrt(2 * T.R * (z + q.d)), press = (T, kg, q, z) => kg * G9 / (T.b * FILL * reach(T, q, z)), memo = {};
const sink = (T, g, kg, p) => { const S = GROUND[g]; if (!S.z) return 0; const k = [T.R, g, kg, p].join(); if (memo[k] !== undefined) return memo[k]; const q0 = press(TR, TR.mass, patch(TR, TR.mass, 1), S.z), q = patch(T, kg, p); let a = 0, b = 0.6 * T.R; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (S.z * (press(T, kg, q, m) / q0) ** (1 / S.n) > m) a = m; else b = m; } return memo[k] = (a + b) / 2; };
const roll = (T, g, kg, p) => { const z = sink(T, g, kg, p); return HYS / Math.sqrt(p) + (z ? z / ((GROUND[g].n + 1) * reach(T, patch(T, kg, p), z)) : 0); };   // 滾動阻力係數 = 胎的反覆變形 + 壓出車轍
const VEH = { m: 1420, share: 0.65, h: 0.85 };
const s = { wh: 'tyre', kg: 460, p: 1, type: 'bias', part: 1, g3: 'till', tr: 'lug', slip: 12, g4: 'till', p4: 1, kg4: 460, tab: 'bal', bal: 0, pull: 4, track: 1.75, slope: 0, g6: 'road', play: true };

const go = (v, k, t) => `<a href="#${v}" data-goto="${v}:${k}">${t}</a>`, A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, LATER = '延伸閱讀（尚未逐條核對原文）：';
const SRC = {
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '：312R 後胎 12.4/11-28、1,420 kg',
  size: '12.4-28 外徑約 1,245 mm、胎寬 315 mm：農用胎規格表的典型值，與曳引機頁 6.1 相同',
  tdm: A('https://tractordata.com/farm-tractors/011/6/3/11639-fiat-312r-dimensions.html', 'TractorData：Fiat 312R 尺寸') + '：後輪距 1.19–1.89 m',
  trel: A('https://www.trelleborg-tires.com/-/media/wheels-us/technical-info-us/trelleborgliquidballastingusa.pdf', 'Trelleborg：Liquid Ballasting') + '：灌水配重（曳引機頁已引用）',
  own: '接地寬、摩擦與土壤數值為估計值，與曳引機頁 6.1 相同',
  wong: LATER + 'Wong，<i>Theory of Ground Vehicles</i>：接地壓力、下陷、土壤剪切與滑轉率',
  goer: LATER + 'Goering、Hansen，<i>Engine and Tractor Power</i>，ASABE：牽引、配重與輪胎',
  asabe: LATER + 'ASABE D497：牽引與滾動阻力的關係式',
  car: A('https://en.wikipedia.org/wiki/Lamborghini_Countach', 'Wikipedia：Lamborghini Countach') + '：LP400 前輪 205/70 VR14；胎壓與輪荷重為估計值',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const cmp = (...a) => `<div class="cl-cmp">${a.map(([id, l, c]) => `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>`).join('')}</div>`;
const PARTS = [
  ['內胎', 'inner tube', '有氣嘴的橡膠氣囊，把空氣封住。車重其實由空氣撐著。沒有內胎的輪胎改在內壁貼一層氣密橡膠。'],
  ['簾布層', 'carcass ply', '包著橡膠的纖維布，承受空氣往外撐的拉力。排列方向決定它是斜交胎或輻射胎。'],
  ['胎圈', 'bead', '兩圈鋼絲，把簾布層收在輪圈邊上，不讓輪胎滑出來。'],
  ['帶束層', 'belt', '胎面底下一圈繞的硬帶，把胎面拉平。只有輻射胎有。'],
  ['胎面', 'tread', '最外層的厚橡膠與花紋，負責抓地與耐磨。'],
  ['輪圈', 'rim', '鋼製，讓胎圈坐在上面，中央再接到輪轂。'],
];

const STEPS = [
  { s: '接地', t: '接地面積與胎壓', prob: '鋼輪又硬又圓，和路面只碰到一條細線，重量全壓在那裡。', src: [SRC.kv, SRC.size, SRC.own, SRC.wong],
    html: () => `<p class="lead">充氣的輪胎（tyre）會被壓扁，用一塊<b>接地面積</b>（contact patch）撐住車重。胎裡的空氣壓力越低，壓扁得越多。</p>
      ${box(seg('ty-wh', '車輪', [['steel', '鋼輪'], ['tyre', '充氣胎']]) + ctl('ty-kg', '一輪的荷重', 200, 1000, 10) + ctl('ty-p', '胎壓', 0.8, 3, 0.1))}
      ${res([['ty-a', '接地面積'], ['ty-q', '平均接地壓力']])}
      <p id="ty-say"></p>
      <ul class="simple"><li>接地面積 × 接地壓力 = 荷重。荷重加倍，面積也加倍，壓力幾乎不變。</li><li>地面承受的壓力約等於胎壓。下田時降低胎壓，土比較不會被<b>壓實</b>（soil compaction）。</li></ul>`,
    adv: { has: '進階：公式、簡化的地方', html: () => `<div class="fx"><span class="main">A = W ÷ p</span></div>${gloss([['A', '接地面積（contact area，m²）。'], ['W', '一輪的荷重（wheel load，N）；預設 460 kg，為曳引機一個後輪分到的重量（估計值）。'], ['p', '胎壓（inflation pressure，Pa；1 bar = 100,000 Pa）。']])}<p class="small">胎體本身有硬度，也撐住一部分重量，所以實際接地壓力比胎壓略高。人字紋胎在硬路面只有胎紋碰地，真正接觸的面積更小。鋼輪的接觸長度取 1 cm（估計值）。</p>` } },
  { s: '構造', t: '斜交胎與輻射胎', prob: '橡膠本身很軟，光靠它包不住高壓空氣。', src: [SRC.size, '各層厚度已放大，簾線數量與角度為示意', SRC.goer],
    html: () => `<p class="lead">撐住空氣的是埋在橡膠裡的<b>簾布層</b>（carcass ply）。點選零件，看它在胎裡的位置。</p>
      ${box(seg('ty-type', '簾布排列', [['bias', '斜交胎'], ['radial', '輻射胎']]))}
      <div class="cl-parts" id="ty-parts">${PARTS.map((p, i) => `<button type="button" data-p="${i}"><span>${i + 1}</span>${p[0]}</button>`).join('')}</div>
      <p class="cl-desc" id="ty-desc"></p>
      ${cv('ty-cv2', '兩種輪胎的接地印痕')}
      <p id="ty-say"></p>
      <ul class="simple"><li><b>斜交胎</b>（bias-ply tyre）：簾布斜著交叉疊起來，胎側硬，便宜又耐刺。胎側一彎，胎面也跟著縮。</li><li><b>輻射胎</b>（radial tyre）：簾線從一邊胎圈直接跨到另一邊，胎側軟；帶束層讓胎面保持平整。</li></ul>`,
    adv: { has: '進階：規格代號', html: () => `<p class="small">12.4-28：胎寬 12.4 吋、輪圈 28 吋，中間的「-」表示斜交胎。同尺寸的輻射胎寫成 12.4R28 或 320/85R28，R 表示輻射（radial），85 是胎高佔胎寬的百分比。</p><p class="small">相同荷重與胎壓下，輻射胎的印痕較長，面積約大一到兩成（估計值），圖中取 15%。</p>` } },
  { s: '抓地', t: '摩擦、土壤剪切與滑轉率', prob: '在鬆土上，橡膠抓得再牢，土自己也會先滑開。', src: [SRC.own, SRC.wong, SRC.asabe],
    html: () => `<p class="lead">硬路面靠橡膠的<b>摩擦</b>。鬆土則靠<b>胎紋</b>（tread lug）插進土裡，推著一整塊土；土的<b>剪切強度</b>（shear strength）決定能推多大力。</p>
      ${box(seg('ty-g3', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]) + seg('ty-tr', '胎紋', [['lug', '人字紋'], ['car', '公路花紋']]) + ctl('ty-s', '滑轉率', 0, 50, 1))}
      ${res([['ty-f', '一輪的淨拉力'], ['ty-e', '牽引效率']])}
      ${cv('ty-cv3', '牽引係數與效率隨滑轉率變化')}${key([['#e8590c', '牽引係數'], ['#2f8f6c', '牽引效率']])}
      <p id="ty-say"></p>
      <ul class="simple"><li>輪子轉的距離比車子走的多，差的比例叫<b>滑轉率</b>（slip）。土要先被推擠一點才會出力，所以完全不滑就沒有拉力。</li><li>滑得太多，動力都拿去挖土。地上的胎紋印也越來越密。</li></ul>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">F = μ N (1 − e<sup>−k s</sup>) − c<sub>rr</sub> N</span></div>${gloss([['s', '滑轉率（slip）= 1 − 車速 ÷ 輪周速度。'], ['μ, k', '最大牽引係數與曲線斜率：耕地 0.65、12；濕泥 0.4、8（估計值，與曳引機 6.1 相同）。'], ['N', '輪荷重（N）：460 kg，約 4.5 kN。'], ['c<sub>rr</sub>', '滾動阻力係數（rolling resistance coefficient）：下一步說明。'], ['牽引效率', '淨拉力 × 車速 ÷ 輪子輸出的功率（tractive efficiency）。']])}<p class="small">這裡只算一個後輪。整台曳引機還要推著前輪走，效率較低，最佳滑轉率約 12%（曳引機 6.1）。</p><p class="small">土壤的剪切強度 = 黏聚力 + 壓力 × tan(內摩擦角)。黏土靠黏聚力，胎越寬越好；砂土靠壓力，車越重越好。鋪面的曲線在一成多有峰值，超過後橡膠整片滑動，摩擦下降（估計曲線）。</p>` } },
  { s: '下陷', t: '下陷與滾動阻力', prob: '在軟土裡，就算不拉東西，光是往前走也很費力。', src: [SRC.own, SRC.wong, SRC.asabe],
    html: () => `<p class="lead">輪胎陷進土裡，前面永遠擋著一小段坡，一路壓出<b>車轍</b>（rut）。這股往後拖的力就是<b>滾動阻力</b>（rolling resistance）。</p>
      ${box(seg('ty-g4', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]) + ctl('ty-p4', '胎壓', 0.8, 3, 0.1) + ctl('ty-kg4', '一輪的荷重', 200, 1000, 10))}
      ${res([['ty-z', '下陷深度'], ['ty-r', '滾動阻力']])}
      ${cv('ty-cv4', '滾動阻力係數隨胎壓變化')}${key([['#868e96', '鋪面'], ['#a8683a', '耕地'], ['#5a4030', '濕泥']])}
      <p id="ty-say"></p>
      <ul class="simple"><li>鬆土上降低胎壓，印痕變長、陷得較淺，阻力變小。</li><li>鋪面上相反：胎壓低，橡膠每轉一圈都要大幅變形，發熱又費油。所以上路前要把胎壓打高。</li></ul>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">q = k z<sup>n</sup>　　c<sub>rr</sub> = c<sub>0</sub> ÷ √p + z ÷ [(n + 1) L]</span></div>${gloss([['z', '下陷深度（sinkage，m）；460 kg、1 bar 時取耕地 3 cm、濕泥 8 cm（估計值，與曳引機 6.1 相同）。'], ['q, k', '輪胎對土的平均壓力（Pa）、土的承載係數。'], ['p', '胎壓（bar）。'], ['n', '下陷指數（sinkage exponent）：耕地 0.54、濕泥 0.43，調到和曳引機 6.1 的阻力係數一致（估計值）。'], ['L', '接地長度（m）：壓平的一段，加上前方貼著斜坡的弧。'], ['c<sub>0</sub>', '輪胎反覆變形的阻力（遲滯，hysteresis），取 0.015（估計值）。']])}<p class="small">第二項是把土壓出車轍所做的功，除以荷重與前進距離。</p>` } },
  { s: '配重', t: '配重與輪距', prob: '車太輕，輪子只會空轉挖土；車太窄，走在斜坡上容易翻。', src: [SRC.kv, SRC.tdm, SRC.trel, SRC.own, SRC.goer],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="ty-tab" role="group" aria-label="主題"><button type="button" data-v="bal">配重</button><button type="button" data-v="trk">輪距</button></div></div><div id="ty-b5"></div>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">θ = atan[(B ÷ 2) ÷ h]</span></div>${gloss([['θ', '側翻臨界角（critical slope angle，°）。'], ['B', '輪距（track width，m）：左右輪胎中心的距離。'], ['h', '重心高度（m）：0.85（估計值）。']])}<p class="small">只看兩個後輪、車子靜止時的結果。行進中過坑、轉彎或拖重物，會在更小的坡度翻倒。</p><p class="small">配重的計算沿用第 3 步的耕地曲線：兩個後輪共分擔 1,420 kg 的 65%，加上配重；滾動阻力係數 0.08（估計值）。</p>` } },
  { s: '比較', t: '曳引機胎與汽車胎', prob: '兩種車都用充氣胎，外形卻差很多。', src: [SRC.size, SRC.car, SRC.own],
    html: () => `<p class="lead">曳引機要在軟土上慢慢拉重物；汽車要在硬路面上高速轉彎、煞車。兩個輪胎依相同比例畫出，左邊是曳引機後胎，右邊是汽車胎。</p>
      ${box(seg('ty-g6', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]))}
      <p class="small">可用的最大牽引係數</p>${cmp(['ty-c1', '曳引機', '#e8590c'], ['ty-c2', '汽車', '#1971c2'])}
      <p class="small">下陷深度</p>${cmp(['ty-d1', '曳引機', '#e8590c'], ['ty-d2', '汽車', '#1971c2'])}
      <p id="ty-say"></p>
      <table class="ty-tab"><tr><th></th><td><b>曳引機 12.4-28</b></td><td><b>汽車 205/70 VR14</b></td></tr><tr><th>外徑</th><td>1,245 mm</td><td>640 mm</td></tr><tr><th>胎壓</th><td>約 1 bar</td><td>約 2.2 bar（估計值）</td></tr><tr><th>接地面積</th><td id="ty-t1"></td><td id="ty-t2"></td></tr><tr><th>花紋</th><td>高約 35 mm 的人字紋，泥土會自己掉出來</td><td>細溝排水，接觸面大</td></tr></table>
      <p class="small">這兩輛車的數字：${go('machinery', 18, '曳引機 6.1')}、${go('car', 14, '汽車 6.1')}。</p>`,
    adv: { has: '進階：人字紋不適合高速的原因', html: () => `<p class="small">人字紋在鋪面上只有一小部分橡膠碰地，胎紋受力會彎曲、磨得快，也有噪音與振動。厚橡膠反覆變形產生的熱不易散出，所以農用胎有較低的速限。</p><p class="small">汽車胎壓高、面積小，在鬆土上陷得深，細溝又很快被泥填滿，等於光滑的輪胎。</p>` } },
];
const B5 = {
  bal: () => `<p class="lead">把重量加在後輪上，稱為<b>配重</b>（ballast）。輪胎壓得更緊，同樣的拉力就滑得少。</p>
    ${box(ctl('ty-bal', '每個後輪的配重', 0, 400, 10) + ctl('ty-pull', '農具拉力', 1, 7, 0.1))}
    ${res([['ty-sl', '滑轉率'], ['ty-te', '牽引效率']])}
    ${cv('ty-cv5', '滑轉率與效率隨配重變化')}${key([['#e8590c', '滑轉率 %'], ['#2f8f6c', '牽引效率 %']])}
    <p id="ty-say"></p>
    <ul class="simple"><li>配重不是越多越好：車重增加，滾動阻力變大，土也壓得更實。</li><li>常用的做法是在輪盤鎖鑄鐵塊，或在胎裡灌水，見${go('machinery', 18, '曳引機 6.1')}。</li></ul>`,
  trk: () => `<p class="lead">左右輪胎中心的距離叫<b>輪距</b>（track width）。車子傾斜時，重心一旦越過下坡側的輪胎，就會翻倒。</p>
    ${box(ctl('ty-trk', '後輪距', 1.2, 1.9, 0.05) + ctl('ty-slp', '橫向坡度', 0, 50, 1))}
    ${res([['ty-cr', '側翻臨界角（估計值）'], ['ty-up', '上坡側輪的荷重']])}
    <p id="ty-say"></p>
    <ul class="simple"><li>輪距加寬，或重心降低，都比較不容易翻。</li><li>農地裡還要讓輪胎走在作物行之間，所以曳引機的輪距可以調整。</li></ul>`,
};

const $c = document.getElementById('tycanvas'); if ($c) firstVisit('tyre', init);

function init() {
  const lab = createLab({ view: 'tyre', canvas: 'tycanvas', info: 'tyinfo', eyebrow: '元件 · 底盤', title: '輪胎', concept: 'tyre', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const drop = o => { if (!o) return; o.removeFromParent(); o.traverse(x => x.geometry && x.geometry.dispose()); };
  // ---------- 幾何（旋轉軸 = z；長度單位 = 公尺 × U） ----------
  function rev(pts, n = 64, a0 = 0, da = TAU) { const v = pts.map(([r, z]) => new THREE.Vector2(r, z)); v.push(v[0].clone()); let a = 0; for (let i = 0; i < v.length - 1; i++) a += v[i].x * v[i + 1].y - v[i + 1].x * v[i].y; if (a < 0) v.reverse();
    const g = new THREE.LatheGeometry(v, n, a0 + Math.PI / 2, da).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); if (r < 1e-6) continue; const nz = q.getZ(i), t = Math.sqrt(Math.max(0, 1 - nz * nz)), k = Math.sign(q.getX(i) * x + q.getY(i) * y) || 1; q.setXYZ(i, k * t * x / r, k * t * y / r, nz); } g.deleteAttribute('uv'); return g; }
  const ring = (r0, r1, a, b, n) => rev([[r0, a], [r1, a], [r1, b], [r0, b]], n), rod = (r, a, b, n = 24) => new THREE.CylinderGeometry(r, r, b - a, n).rotateX(Math.PI / 2).translate(0, 0, (a + b) / 2), bx = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const bare = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }, join = l => mergeGeometries(l.map(bare));
  const quads = Q => { const p = []; for (const [a, b, c, d] of Q) p.push(...a, ...b, ...c, ...a, ...c, ...d); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > r * 6; }; return g; }
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.6 }), floor = (x, w, y, d = 5) => { shade.position.set(x, y, 0); shade.scale.set(w, d, 1); };
  let EZ = 0.3; const say = h => lab.put('ty-say', h);
  // 胎體剖面：從一側胎圈繞過胎面到另一側（r, z；公尺），以 12.4-28 為準，其他尺寸等比例換算
  const HALF = [[0.362, 0.118], [0.42, 0.148], [0.49, 0.1575], [0.548, 0.143], [0.582, 0.108], [0.59, 0]], SEC = new THREE.CatmullRomCurve3([...HALF.map(([r, z]) => V(r, -z)), ...HALF.slice(0, -1).reverse().map(([r, z]) => V(r, z))]);
  const NS = 36, secP = Array.from({ length: NS + 1 }, (_, i) => { const p = SEC.getPoint(i / NS), t = SEC.getTangent(i / NS); return { r: p.x, z: p.y, nr: t.y, nz: -t.x }; });   // 法線朝外
  const layer = (a, b, i0 = 0, i1 = NS, sr = q => q) => { const L = secP.slice(i0, i1 + 1), f = o => q => sr([q.r + q.nr * o, q.z + q.nz * o]); return [...L.map(f(a)), ...L.map(f(b)).reverse()]; };
  // 人字紋：左右交錯的斜條，中央一端先著地
  function lugs(T, h, n, one = false) { const Q = [], off = 0, N = 5, K = 0.95 / 0.16, t = (one ? 0.037 : 0.034) / T.R * (T === TR ? 1 : 0.6); for (let i = 0; i < (one ? 1 : n); i++) for (const sd of one ? [1] : [-1, 1]) { const a0 = (i + (sd > 0 ? 0.5 : 0)) / n * TAU + off, P = (j, r, e) => { const z = lerp(0.006, 0.152, j / N), a = a0 + K * z * 0.55 + e * t / 2 * (1 + 0.25 * j / N), rr = r - (j === N ? 0.012 : 0) * (r > T.R - h ? 1 : 0); const g = one ? 1.003 : 1; return [rr * g * U * Math.cos(a), rr * g * U * Math.sin(a), sd * z * g * U]; };   // one：只做一條（標出正在推土的那條，略大一點蓋在原來的上面）
      const add = (a, b, c, d) => Q.push(sd > 0 ? [a, b, c, d] : [d, c, b, a]); for (let j = 0; j < N; j++) { const r0 = T.R - h - (j > 3 ? 0.02 : 0.004), r1 = T.R; add(P(j, r1, -1), P(j, r1, 1), P(j + 1, r1, 1), P(j + 1, r1, -1)); add(P(j, r0, 1), P(j + 1, r0, 1), P(j + 1, r1, 1), P(j, r1, 1)); add(P(j, r0, -1), P(j, r1, -1), P(j + 1, r1, -1), P(j + 1, r0, -1)); } const e = N, r0 = T.R - h - 0.03; add(P(e, r0, -1), P(e, T.R, -1), P(e, T.R, 1), P(e, r0, 1)); add(P(0, r0, 1), P(0, T.R, 1), P(0, T.R, -1), P(0, r0, -1)); } return quads(Q); }
  // 一個輪胎：胎體不轉（旋轉對稱，方便做受壓鼓起），胎紋與輪圈跟 spin 轉
  function tyre(par, T, tread, x = 0) { const g = grp(par, x), sp = grp(g), k = T.R / TR.R, LUG = tread === 'lug', sr = LUG ? ([r, z]) => [r * U, z * U] : ([r, z]) => [(T.rim + (r - 0.356) * (T.R - 0.006 - T.rim) / (0.59 - 0.356)) * U, z * T.w / TR.w * U]; let body;
    const c = layer(-0.02, 0, 0, NS, sr); body = mesh(rev(c, 72), C.tyre, { parent: g }); const p0 = body.geometry.attributes.position.array.slice();
    if (LUG) mesh(lugs(T, 0.033, 20), C.lug, { parent: sp }); else { const w = T.w * U; for (const z of [-0.3, -0.1, 0.1, 0.3]) mesh(ring((T.R - 0.012) * U, (T.R + 0.0015) * U, (z - 0.082) * w, (z + 0.082) * w, 72), C.lug, { parent: g }); const S = []; for (let i = 0; i < 48; i++) for (const z of [-0.36, 0.36]) S.push(bx(0.014, 0.05, w * 0.12, (T.R + 0.0) * U, 0, z * w).rotateZ((i + (z > 0 ? 0.5 : 0)) / 48 * TAU)); mesh(join(S), '#2e343b', { parent: sp, line: false }); }
    const rr = T.rim * U, wz = T.w * U * 0.38; mesh(rev([[rr + 0.09, -wz], [rr + 0.09, -wz + 0.05], [rr - 0.02, -wz + 0.09], [rr - 0.08, 0], [rr - 0.02, wz - 0.09], [rr + 0.09, wz - 0.05], [rr + 0.09, wz], [rr - 0.04, wz], [rr - 0.12, 0], [rr - 0.04, -wz]]), C.rim, { parent: sp }); mesh(rev([[0.2 * k, 0.02], [rr - 0.09, -0.02], [rr - 0.09, 0.05], [rr * 0.62, 0.17], [0.2 * k, 0.17]]), C.disc, { parent: sp }); mesh(rod(0.26 * k + 0.05, -0.16, 0.3), C.rim, { parent: sp });
    const bolts = []; for (let i = 0; i < 6; i++) bolts.push(rod(0.045, 0.1, 0.24, 6).translate(rr * 0.42, 0, 0).rotateZ(i / 6 * TAU)); mesh(join(bolts), C.dark, { parent: sp }); for (let i = 0; i < 5; i++) mesh(rod(rr * 0.11, 0.0, 0.135, 20), i ? C.steel : '#ffffff', { parent: sp }).position.set(Math.cos(i / 5 * TAU) * rr * 0.76, Math.sin(i / 5 * TAU) * rr * 0.76, 0);
    const line = body.children.find(o => o.userData.line), l0 = line.geometry.attributes.position.array.slice(); let last = -1;
    const defo = (P, src, d) => { for (let i = 0; i < src.length; i += 3) { const x = src[i], y = src[i + 1], z = src[i + 2], a = Math.atan2(x, -y), f = Math.exp(-((a / 0.5) ** 2)), r = Math.hypot(x, y), m = Math.sin(clamp((r / U - T.rim) / (T.R - T.rim), 0, 1) * Math.PI); P[i + 2] = z + Math.sign(z) * f * m * d * U * 0.55; } };
    return { g, sp, T, set: d => { if (Math.abs(d - last) < 1e-4) return; last = d; defo(body.geometry.attributes.position.array, p0, d); body.geometry.attributes.position.needsUpdate = true; defo(line.geometry.attributes.position.array, l0, d); line.geometry.attributes.position.needsUpdate = true; } }; }
  // 地面：從胎的外側面剖開，看得到車轍的側面。R、d 胎半徑與壓縮量、z 下陷（公尺）
  function soil(par, T, { x0, x1, front, back, H = 0.65, cut = null, slope = false }) { const g = grp(par); let k0 = ''; const o = { g, set(gd, d, z) { const k = [gd, d.toFixed(4), z.toFixed(4)].join(); if (k === k0) return; k0 = k; for (const c of [...g.children]) drop(c); const R = T.R * U, D0 = d * U, Z = z * U, cy = R - D0 - Z, P = [], xf = Math.sqrt(Math.max(0, R * R - cy * cy)), xb = Math.sqrt(Math.max(0, R * R - (R - D0) ** 2)), col = GROUND[gd].col;
      const w = T.w * U / 2 + 0.05, ext = (pts, z0, z1, c) => mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), c, { parent: g });
      const on = z => Math.sqrt(Math.max(0, R * R - (z - cy) ** 2)), arc = (y0, y1) => Array.from({ length: 13 }, (_, i) => { const y = lerp(y0, y1, i / 12); return [on(y), y]; }), bump = Z > 0.004 ? 0.07 + Z * 0.8 : 0, xs = cut === null ? x0 : -xb - 0.5, z1 = cut === null ? w + front : cut;   // bump：輪前被推起的土（示意，已放大）
      P.push([xs, -H], [x1, -H], [x1, 0]); if (Z > 0.004) { P.push([on(bump) + bump * 3.4, 0], [on(bump) + bump * 0.5, bump], ...arc(bump, -Z)); } P.push([xs, -Z]);
      ext(P, -w, z1, col); if (cut !== null) mesh(bx(xs - x0, H - Z, 2 * w, (x0 + xs) / 2, -(H + Z) / 2, 0), col, { parent: g });
      if (slope && Z > 0.004) ext([...arc(-Z, bump), [on(bump) - 0.02, bump + 0.02], [on(bump) + bump * 0.5, bump + 0.02], [on(bump) + bump * 3.4 + 0.02, 0.012], [on(bump) + bump * 1.8, -Z]], -w + 0.01, z1 + 0.02, '#e0a15c');
      mesh(bx(x1 - x0, H, back, (x0 + x1) / 2, -H / 2, -w - back / 2), col, { parent: g }); o.bump = bump; o.xf = on(bump); void xf; o.z = Z; o.xb = xb; } }; return o; }
  const YG = -1.7;                                                  // 地面高度
  const turn = (st, dt, slip = 0, R = TR.R) => { st.a -= dt * 0.75; st.x += dt * 0.75 * R * U * (1 - slip); };   // 0.75 rad/s：慢動作

  // ==================== 1 接地面積 ====================
  const G1 = grp(scene, -0.4, YG, 0), Z1 = -1.35, t1 = tyre(grp(G1, 0, 0, Z1), TR, 'lug'), w1 = grp(G1, 0, 0, Z1); mesh(bx(7.4, 0.35, 5.6, 0.4, -0.175, 0.1), C.road, { parent: G1 });
  { const R = TR.R * U, sp = w1.sp = grp(w1); mesh(ring(R - 0.09, R, -0.47, 0.47, 72), C.steel, { parent: sp }); mesh(rod(0.25, -0.5, 0.5), C.dark, { parent: sp }); const L = []; for (let i = 0; i < 10; i++) L.push(bx(R - 0.2, 0.09, 0.09, R / 2 + 0.03, 0, i % 2 ? 0.25 : -0.25).rotateZ(i / 10 * TAU)); mesh(join(L), C.steel, { parent: sp }); mesh(rod(0.08, 0.47, 0.5), '#ffffff', { parent: sp }).position.x = R - 0.32; }
  const pr1 = grp(G1, 0, 0.012, 1.45), pm1 = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 48).scale(1, 0.024, 1), C.print, { parent: pr1 }); const grid1 = []; for (let i = -5; i <= 5; i++) { grid1.push(bx(0.012, 0.004, 1.5, i * 0.1 * U, 0, 0)); } for (let i = -2; i <= 2; i++) grid1.push(bx(3.0, 0.004, 0.012, 0, 0, i * 0.1 * U)); mesh(join(grid1), '#98a2ae', { parent: pr1, line: false });
  const NA = [7, 3], ar1 = Array.from({ length: 21 }, () => arrow(C.soil, pr1, 0.032)), ld1 = arrow(C.force, G1, 0.09), hd1 = grp(G1, 0, 0, Z1); mesh(new THREE.SphereGeometry(0.17, 20, 14), C.force, { parent: hd1 });
  const L1 = { w: label('', pt(hd1, 0.35, 0.1, 0), 'tq-f'), p: label('', pt(pr1, 0, 0, 0.95), 'tq-a'), g: label('格線 10 cm', pt(pr1, 1.6, 0, 0.1), 'tq-tick'), t: label('接地印痕（移到旁邊）', pt(pr1, -2.0, 0, 0.95)) }, st1 = { a: 0, x: 0, L: 0.2, d: 0 };
  lab.drag(hd1, { cursor: 'ns-resize', start: p => { st1.o = [p.y, s.kg]; }, move: p => { s.kg = clamp(Math.round((st1.o[1] - (p.y - st1.o[0]) * 500) / 10) * 10, 200, 1000); lab.sync(); } });
  function tick1(run) { const st = s.wh === 'steel', q = patch(TR, s.kg, s.p), b = st ? TR.w : TR.b, A1 = st ? STEEL_L * TR.w : q.A, L = st ? STEEL_L : q.L, P = s.kg * G9 / A1 / 1e5; turn(st1, run); st1.L = lerp(st1.L, L, EZ); st1.d = lerp(st1.d, st ? 0 : q.d, EZ); t1.g.parent.visible = !st; w1.visible = st; const cy = (TR.R - st1.d) * U; t1.g.position.y = cy; t1.sp.rotation.z = st1.a; t1.set(st1.d); w1.position.y = TR.R * U; w1.sp.rotation.z = st1.a;
    pm1.scale.set(st1.L * U, 1, b * U); const h = clamp(0.35 + P * 0.32, 0.5, 2.0); ar1.forEach((a, i) => { const ix = i % NA[0], iz = Math.floor(i / NA[0]), fx = st ? 0 : (ix - 3) / 3 * 0.42, fz = (iz - 1) * 0.36; const on = st ? ix === 3 : fx * fx + fz * fz < 0.24; a.set(V(fx * st1.L * U, 0.03, fz * b * U), V(0, 1), on ? h : 0); }); L1.p.at.position.set(st1.L * U / 2 + 0.25, h * 0.7, 0); L1.p.set(`地面 <b>${fmt(P, 1)} bar</b>`);
    const l = 0.5 + s.kg / 1000 * 1.0; hd1.position.y = TR.R * U * 2 + 0.3 + l; ld1.set(V(0, TR.R * U * 2 + 0.25 + l, Z1), V(0, -1), l); L1.w.set(`荷重 <b>${fmt(s.kg * G9 / 1000, 1)} kN</b>`);
    lab.put('ty-a', `${fmt(A1 * 1e4)} cm²`); lab.put('ty-q', `${fmt(P, 1)} bar`); say(st ? `鋼輪幾乎不變形，接觸面只有 ${fmt(A1 * 1e4)} cm²。壓力是充氣胎的 <b>${fmt(P / s.p)} 倍</b>，會壓壞路面，震動也直接傳上車。` : `印痕長約 ${fmt(L * 100)} cm，輪胎壓扁 ${fmt(q.d * 1000)} mm。面積約等於 <b>${fmt(q.A * 1e4 / 624, 1)} 張 A4 紙</b>。`); }

  // ==================== 2 構造 ====================
  const G2 = grp(), a0 = 90 * D, END = { tread: 286, belt2: 310, belt1: 334, ply2: 348, ply1: 376, tube: 402 }, m2 = {}, S2 = ([r, z]) => [r * U, z * U];
  const cap = (pts, a) => { const sh = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))), p = sh.attributes.position; for (let i = 0; i < p.count; i++) { const r = p.getX(i), z = p.getY(i); p.setXYZ(i, r * Math.cos(a), r * Math.sin(a), z); } const f = sh.clone(), ix = f.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } sh.computeVertexNormals(); f.computeVertexNormals(); return [sh, f]; };
  const shell = (o0, o1, end, col, i0, i1, par = G2) => { const pts = layer(o0, o1, i0, i1, S2), e = end * D; return mesh(join([rev(pts, 64, a0, e - a0), ...cap(pts, a0), ...cap(pts, e)]), col, { parent: par }); };
  // 簾線：path(t) → [剖面序號 0–NS, 角度]，只畫在這一層的範圍內
  const cords = (o1, end, col, list, par, i0 = 0, i1 = NS) => { const L = [], e = end * D; for (const f of list) { let P = []; const flush = () => { if (P.length > 2) L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * 2, 0.011, 5)); P = []; }; for (let j = 0; j <= 30; j++) { const u = lerp(i0, i1, j / 30), a = f((u - NS / 2) / NS); if (a < a0 + 0.01 || a > e - 0.01) { flush(); continue; } const i = Math.min(NS - 1, Math.floor(u)), k = u - i, q = secP[i], w = secP[i + 1], r = lerp(q.r + q.nr * o1, w.r + w.nr * o1, k) * U, z = lerp(q.z + q.nz * o1, w.z + w.nz * o1, k) * U; P.push(V(r * Math.cos(a), r * Math.sin(a), z)); } flush(); } return mesh(join(L), col, { parent: par, line: false }); };
  const fan = (n, sl) => Array.from({ length: n }, (_, i) => u => a0 + (i - n * 0.2) / n * 1.4 * (TAU * 0.8) + sl * u);
  let built2 = false; function build2() { if (built2) return; built2 = true; m2.tube = [shell(-0.034, -0.026, END.tube, C.tube)]; m2.rim = []; const rr = TR.rim * U; m2.rim.push(mesh(rev([[rr + 0.12, -0.43], [rr + 0.12, -0.38], [rr - 0.02, -0.33], [rr - 0.08, 0], [rr - 0.02, 0.33], [rr + 0.12, 0.38], [rr + 0.12, 0.43], [rr - 0.05, 0.41], [rr - 0.13, 0], [rr - 0.05, -0.41]]), C.rim, { parent: G2 }), mesh(rev([[0.22, 0.02], [rr - 0.1, -0.02], [rr - 0.1, 0.05], [rr * 0.62, 0.17], [0.22, 0.17]]), C.rim, { parent: G2 }));
    m2.bead = [-1, 1].map(k => { const o = [0, 1, 2, 3, 4, 5].map(i => [(0.372 + 0.011 * Math.cos(i * TAU / 6)) * U, (k * 0.118 + 0.011 * Math.sin(i * TAU / 6)) * U]); return mesh(join([rev(o, 64, a0, (END.ply1 + 12) * D - a0), ...cap(o, a0), ...cap(o, (END.ply1 + 12) * D)]), C.bead, { parent: G2 }); });
    m2.bias = grp(G2); m2.radial = grp(G2); m2.plyB = [shell(-0.024, -0.014, END.ply1, C.ply, 0, NS, m2.bias), shell(-0.0135, -0.004, END.ply2, C.ply2, 0, NS, m2.bias)]; cords(-0.0135, END.ply1, '#a5762a', fan(64, 1.5), m2.bias); cords(-0.0035, END.ply2, '#8a5a24', fan(64, -1.5), m2.bias);
    m2.plyR = [shell(-0.024, -0.010, END.ply1, C.ply, 0, NS, m2.radial)]; cords(-0.0095, END.ply1, '#a5762a', fan(84, 0), m2.radial); const b0 = 11, b1 = NS - 11; m2.belt = [shell(-0.0095, -0.003, END.belt1, C.belt, b0, b1, m2.radial), shell(-0.0028, 0.0035, END.belt2, '#b9b1de', b0, b1, m2.radial)]; cords(-0.0026, END.belt1, '#5f52a8', fan(110, 3), m2.radial, b0, b1); cords(0.0038, END.belt2, '#5f52a8', fan(110, -3), m2.radial, b0, b1);
    m2.tread = [shell(0.004, 0.012, END.tread, C.tyre)]; const lg = lugs(TR, 0.024, 20), p = lg.attributes.position, n = lg.attributes.normal, P = [], N = []; const per = p.count / 40; for (let i = 0; i < 40; i++) { let ok = true; for (let j = 0; j < per; j++) { let a = Math.atan2(p.getY(i * per + j), p.getX(i * per + j)); while (a < a0 - 1e-6) a += TAU; if (a > END.tread * D) ok = false; } if (ok) for (let j = 0; j < per; j++) { P.push(p.getX(i * per + j), p.getY(i * per + j), p.getZ(i * per + j)); N.push(n.getX(i * per + j), n.getY(i * per + j), n.getZ(i * per + j)); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); m2.tread.push(mesh(q, C.lug, { parent: G2 })); G2.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.userData.m0 = o.material; });
    [m2.tube, null, m2.bead, m2.belt, m2.tread, m2.rim].forEach((L, i) => L && L.forEach(o => lab.drag(o, { cursor: 'pointer', start: () => sel2(i), move: () => {} }))); for (const o of [...m2.plyB, ...m2.plyR]) lab.drag(o, { cursor: 'pointer', start: () => sel2(1), move: () => {} }); }
  const L2 = label('', pt(G2, 0, 0, 0), 'tq-f'), AT = [[390, -0.03, 18], [362, -0.01, 18], [384, 0, 34], [322, 0.01, 18], [276, 0.02, 24], [60, 0, 0]];
  function sel2(i) { if (i === 3 && s.type === 'bias') { s.type = 'radial'; lab.sync(); } s.part = i; lab.put('ty-desc', `<b>${PARTS[i][0]}</b>（${PARTS[i][1]}）：${PARTS[i][2]}`); lab.info.querySelectorAll('#ty-parts button').forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.classList.toggle('off', k === 3 && s.type === 'bias'); }); if (!built2) return;
    const all = [m2.tube, [...m2.plyB, ...m2.plyR], m2.bead, m2.belt, m2.tread, m2.rim]; all.forEach((L, k) => L.forEach(o => { o.material = k === i ? lab.mat(o === m2.plyB[1] || o === m2.belt[1] ? '#f59a55' : C.force) : o.userData.m0; })); const [a, o, u] = AT[i], q = secP[u], r = i === 5 ? 0.3 : q.r + o; L2.at.position.set(r * U * Math.cos(a * D), r * U * Math.sin(a * D), i === 5 ? 0.3 : q.z * U); L2.set(`<b>${PARTS[i][0]}</b>`); lab.dirty(); }
  const type2 = () => { m2.bias.visible = s.type === 'bias'; m2.radial.visible = s.type === 'radial'; if (s.type === 'bias' && s.part === 3) s.part = 1; sel2(s.part); };
  function tick2() { say(s.type === 'bias' ? '目前：斜交胎。兩層簾布的方向相反，互相交叉。' : '目前：輻射胎。簾線和胎圈垂直，外面再加兩層帶束層。');
    const c = lab.q('ty-cv2'); if (!c || !c.clientWidth) return; const r = Math.min(devicePixelRatio, 2), W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); } const g = c.getContext('2d'), cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue('--' + n).trim(); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.font = '11px "IBM Plex Mono", "Noto Sans TC", monospace';
    [['bias', '斜交胎', 0.19, 0.9], ['radial', '輻射胎', 0.2185, 0]].forEach(([k, t, L, un], i) => { const on = s.type === k, x = W * (0.26 + i * 0.48), y = H * 0.5, K = Math.min(W * 0.4 / 0.27, 440), w = 0.27 * K, h = L * K; g.save(); g.translate(x, y); g.globalAlpha = on ? 1 : 0.4; g.fillStyle = '#5b8def'; g.beginPath(); g.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); if (!un) { g.beginPath(); const q = 14; g.roundRect(-w / 2, -h / 2, w, h, q); } g.fill(); if (un) { const gr = g.createRadialGradient(0, 0, 2, 0, 0, h * 0.42); gr.addColorStop(0, 'rgba(20,50,140,.75)'); gr.addColorStop(1, 'rgba(20,50,140,0)'); g.fillStyle = gr; g.fill(); } g.restore(); g.fillStyle = on ? col('ink') : col('muted'); g.textAlign = 'center'; g.fillText(`${t}：長 ${fmt(L * 100)} cm`, x, H - 6); }); g.fillStyle = col('muted'); g.textAlign = 'left'; g.fillText('接地印痕（460 kg、1 bar；深色 = 壓力較大）', 4, 12); }

  // ==================== 3 抓地 ====================
  const G3 = grp(scene, -0.3, YG, 0), t3 = { lug: tyre(G3, TR, 'lug'), car: tyre(G3, TR, 'car') }, SX = [-4.4, 3.6], so3 = soil(G3, TR, { x0: SX[0], x1: SX[1], front: 0, back: 1.0, cut: 0.1 }), st3 = { a: 0, x: 0, sl: 0, d: 0.007, z: 0.03 };
  const NP = 40, PT = TAU * TR.R / 20 * U, prG = { lug: join([-1, 1].map(k => { const g = quads([[[-0.05, 0, 0.02], [-0.05 + 0.3, 0, 0.44], [0.07 + 0.3, 0, 0.44], [0.07, 0, 0.02]]]); g.rotateX(0); if (k < 0) { const p = g.attributes.position.array; for (let i = 2; i < p.length; i += 3) p[i] = -p[i]; for (let i = 0; i < p.length; i += 9) for (let j = 0; j < 3; j++) { const t = p[i + j]; p[i + j] = p[i + 3 + j]; p[i + 3 + j] = t; } g.translate(PT / 2 * 0, 0, 0); g.computeVertexNormals(); } return g; })), car: join([-0.3, -0.1, 0.1, 0.3].map(z => bx(PT * 1.02, 0.002, 0.145, 0, 0, z * TR.w * U))) };
  const pr3 = {}; for (const k of ['lug', 'car']) { pr3[k] = new THREE.InstancedMesh(prG[k], new THREE.MeshBasicMaterial({ color: '#4a3323', transparent: true, opacity: k === 'lug' ? 0.8 : 0.28, side: THREE.DoubleSide, depthWrite: false }), NP); pr3[k].frustumCulled = false; G3.add(pr3[k]); } const M4 = new THREE.Matrix4();
  const flags = [0, 1, 2].map(() => { const g = grp(G3); mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8).translate(0, 0.35, 0), C.dark, { parent: g }); mesh(bx(0.32, 0.2, 0.02, -0.17, 0.6, 0), C.force, { parent: g }); return g; }), a3 = { f: arrow(C.force, G3, 0.09), s: arrow(C.soil, G3, 0.09) };
  const L3 = { f: label('', pt(G3, 0, 0, 0), 'tq-f'), s: label('', pt(G3, 0, 0, 0), 'tq-a'), a: label('', pt(G3, -3.0, 0.3, 0.5)), b: label('旗子插在地上', pt(G3, 0, 0.95, -0.95), 'tq-tick') };
  // 正在推土的那條胎紋：橘色；輪子轉過一個節距就換下一條
  const push = mesh(lugs(TR, 0.033, 20, true), C.force, { parent: t3.lug.sp }), LK = 0.95 / 0.16 * 0.55 * 0.1, LP = TAU / 20;
  function tick3(run) { const g = s.g3, x = s.slip / 100, N = TR.mass * G9, f = grip(s.tr, g, x), net = (f - GRIP[s.tr][g][2]) * N, q = patch(TR, TR.mass, 1), z0 = sink(TR, g, TR.mass, 1); st3.sl = lerp(st3.sl, x, EZ); st3.z = lerp(st3.z, z0 + (g === 'road' ? 0 : x * 0.05), EZ); if (Math.abs(st3.z - (z0 + (g === 'road' ? 0 : x * 0.05))) < 4e-4) st3.z = z0 + (g === 'road' ? 0 : x * 0.05); turn(st3, run, x); so3.set(g, q.d, st3.z); const T = t3[s.tr]; t3.lug.g.visible = s.tr === 'lug'; t3.car.g.visible = s.tr === 'car'; T.g.position.y = (TR.R - q.d - st3.z) * U; T.sp.rotation.z = st3.a; T.set(q.d); { const at = -Math.PI / 2 - 0.1; push.rotation.z = Math.round((at - st3.a - LK - LP / 2) / LP) * LP; push.visible = g !== 'road'; }
    // 胎紋印：間距 = 胎紋節距 ×（1 − 滑轉率）；只畫在輪胎後面
    for (const k of ['lug', 'car']) pr3[k].visible = s.tr === k && g !== 'road'; const m = pr3[s.tr], pp = Math.max(0.12, PT * (1 - x)), x0 = -so3.xb - (s.tr === 'lug' ? 0.35 : PT / 2), ph = (st3.x % pp + pp) % pp; for (let i = 0; i < NP; i++) { const px = x0 - (s.tr === 'lug' ? ph + i * pp : i * PT); M4.makeTranslation(px, -st3.z * U + 0.012, 0); if (px < SX[0] + (s.tr === 'lug' ? 0.05 : PT / 2)) M4.makeScale(0, 0, 0); m.setMatrixAt(i, M4); } m.instanceMatrix.needsUpdate = true;
    const span = SX[1] - SX[0] - 0.4; flags.forEach((fl, i) => { const px = SX[1] - 0.2 - ((st3.x + i * span / 3) % span + span) % span; fl.position.set(px, 0, -0.95); }); { const fl = flags.find(q => q.position.x > -4 && q.position.x < -1.6); L3.b.on = !!fl; if (fl) L3.b.at.position.x = fl.position.x - 0.3; }
    const l = f > 0.01 ? 0.5 + f * 1.7 : 0, yy = -st3.z * U; a3.f.set(V(0.35, T.g.position.y, 0.75), V(1, 0), l); a3.s.set(V(-0.45, yy - 0.12, TR.w * U / 2 + 0.1), V(-1, 0), l); L3.f.at.position.set(0.5 + l, T.g.position.y + 0.3, 0.75); L3.f.set(`地面推車 <b>${fmt(f * N / 1000, 1)} kN</b>`); L3.f.on = l > 0; L3.s.at.position.set(0.1, yy - 0.3, 0.75); L3.s.set(g === 'road' ? '輪胎往後磨' : s.tr === 'lug' ? '橘色胎紋往後推土' : '胎面往後推土'); L3.s.on = l > 0; L3.a.on = g !== 'road' && s.tr === 'lug'; L3.a.set(`印痕間距 <b>${fmt(PT / U * 100 * (1 - x))} cm</b>`);
    lab.put('ty-f', `${fmt(Math.max(0, net) / 1000, 1)} kN`); lab.put('ty-e', `${fmt(effi(s.tr, g, x) * 100)}%`); const b = best(s.tr, g); say(net <= 0 ? '拉力還不夠抵過滾動阻力，沒有多餘的力拉農具。' : Math.abs(s.slip - b) <= 3 ? `接近效率最高的滑轉率（約 ${b}%）。` : s.slip < b ? `滑轉率偏低：再滑一點，拉力與效率都會上升（最佳約 ${b}%）。` : `滑轉率偏高：拉力增加不多，車子卻少走 ${s.slip}%（最佳約 ${b}%）。`);
    const S = Array.from({ length: 51 }, (_, i) => i), z = S.map(i => [i, effi(s.tr, g, i / 100) * 100]); plot(lab.q('ty-cv3'), { x: [0, 50], y: [0, 100], xt: [0, 10, 20, 30, 40, 50], yt: [0, 50, 100], yl: '%', xl: '滑轉率 %', area: b ? [[Math.max(0, b - 4), b + 5, 'rgba(47,143,108,.12)', b > 5 ? '最佳' : '']] : [], s: [{ p: S.map(i => [i, grip(s.tr, g, i / 100) * 100]), c: '#e8590c' }, { p: z, c: '#2f8f6c' }], v: s.slip, dots: [[s.slip, f * 100, '#e8590c'], [s.slip, effi(s.tr, g, x) * 100, '#2f8f6c']] }); }

  // ==================== 4 下陷 ====================
  const G4 = grp(scene, -0.3, YG, 0), t4 = tyre(G4, TR, 'lug'), so4 = soil(G4, TR, { x0: -4.4, x1: 3.6, front: 0, back: 1.0, cut: 0.1, slope: true }), a4 = { r: arrow(C.force, G4, 0.09), w: arrow(C.dark, G4, 0.09) }, L4 = { r: label('', pt(G4, 0, 0, 0), 'tq-f'), z: label('', pt(G4, -3.2, 0.25, 0.55), 'tq-a'), b: label('前面的坡（示意，已放大）', pt(G4, 0, 0, 0)) }, st4 = { a: 0, x: 0, d: 0.007, z: 0.03 }, dim4 = mesh(bx(0.05, 1, 0.05, 0, -0.5, 0), C.soil, { parent: G4 }); dim4.position.set(-3.4, 0, TR.w * U / 2 + 0.08);
  const near = (a, b) => Math.abs(a - b) < 4e-4 ? b : a;
  function tick4(run) { const g = s.g4, q = patch(TR, s.kg4, s.p4), z = sink(TR, g, s.kg4, s.p4), c = roll(TR, g, s.kg4, s.p4), F = c * s.kg4 * G9; st4.d = near(lerp(st4.d, q.d, EZ), q.d); st4.z = near(lerp(st4.z, z, EZ), z); turn(st4, run); so4.set(g, st4.d, st4.z); const cy = (TR.R - st4.d - st4.z) * U; t4.g.position.y = cy; t4.sp.rotation.z = st4.a; t4.set(st4.d); const l = 0.55 + Math.min(1.7, F / 1200 * 1.7); a4.r.set(V(-0.35, cy, 0.75), V(-1, 0), l); L4.r.at.position.set(-0.75 - l, cy + 0.32, 0.75); L4.r.set(`往後拖 <b>${fmt(F)} N</b>`); const w = 0.5 + s.kg4 / 1000 * 0.9; a4.w.set(V(0, TR.R * 2 * U + 0.2 + w, 0), V(0, -1), w);
    dim4.scale.y = Math.max(0.001, st4.z * U); dim4.visible = st4.z > 0.002; L4.z.set(`車轍 <b>${fmt(z * 100, 1)} cm</b>`); L4.z.on = z > 0; const xf = Math.sqrt(Math.max(0, (TR.R * U) ** 2 - cy * cy)); L4.b.at.position.set((so4.xf || xf) + (so4.bump || 0) * 2.6, (so4.bump || 0) + 0.5, -0.4); L4.b.on = z > 0.01; lab.put('ty-z', z ? `${fmt(z * 100, 1)} cm` : '0 cm'); lab.put('ty-r', `${fmt(F)} N`);
    const lo = roll(TR, g, s.kg4, 0.8), hi = roll(TR, g, s.kg4, 3); say(`滾動阻力是荷重的 <b>${fmt(c * 100, 1)}%</b>。${g === 'road' ? `胎壓打到 3 bar，會降到 ${fmt(hi * 100, 1)}%。` : `同樣的荷重，胎壓 3 bar 時是 ${fmt(hi * 100)}%，0.8 bar 時是 ${fmt(lo * 100)}%。`}`);
    const f = g2 => Array.from({ length: 45 }, (_, i) => { const p = 0.8 + i * 0.05; return [p, roll(TR, g2, s.kg4, p) * 100]; }), col = { road: '#868e96', till: '#a8683a', mud: '#5a4030' }; plot(lab.q('ty-cv4'), { x: [0.7, 3.1], y: [0, 40], xt: [1, 2, 3], yt: [0, 10, 20, 30, 40], yl: '滾動阻力 ÷ 荷重 %', xl: '胎壓 bar', s: ['road', 'till', 'mud'].map(k => ({ p: f(k), c: col[k], w: k === g ? 3 : 1.6 })), dots: [[s.p4, c * 100, '#e8590c']] }); }

  // ==================== 5 配重與輪距（從車後看：x = 橫向、前方 = −z） ====================
  const G5 = grp(scene, 0, YG, 0), tilt = grp(G5), slab5 = mesh(bx(9.6, 0.35, 3.4, 0.2, -0.175, 0), C.till, { parent: tilt }), roll5 = grp(tilt), trac = grp(roll5); const w5 = [-1, 1].map(k => { const h = grp(trac); h.rotation.y = k * Math.PI / 2; const t = tyre(h, TR, 'lug'); t.h = h; t.k = k; if (k < 0) { const m = t.sp.children[0]; m.geometry.rotateY(Math.PI); m.children.forEach(c => c.geometry.rotateY(Math.PI)); }   // 左輪的人字紋也要尖端先著地
    t.g.position.y = 0; t.plates = grp(h); t.pl = Array.from({ length: 9 }, (_, i) => mesh(rev([[0.32, 0.2 + i * 0.085], [0.78, 0.2 + i * 0.085], [0.78, 0.27 + i * 0.085], [0.32, 0.27 + i * 0.085]], 48), '#6b7580', { parent: t.plates })); return t; }); void slab5;
  const YA = TR.R * U; mesh(rod(0.13, -2.6, 2.6).rotateY(Math.PI / 2), C.rim, { parent: trac }).position.y = YA; mesh(bx(1.0, 1.0, 1.5, 0, YA + 0.1, 0), C.disc, { parent: trac }); mesh(bx(1.0, 1.15, 3.0, 0, YA + 0.75, -2.4), C.disc, { parent: trac }); mesh(bx(1.25, 0.2, 0.9, 0, YA + 1.05, 0.1), C.dark, { parent: trac }); mesh(bx(1.25, 0.75, 0.18, 0, YA + 1.45, 0.5), C.dark, { parent: trac }); mesh(rod(0.42, -0.05, 0.05, 32), C.dark, { parent: trac }).position.set(0, YA + 1.75, -0.9);
  const cg = mesh(new THREE.SphereGeometry(0.16, 24, 16), C.force, { parent: trac }); cg.position.set(0, VEH.h * U, 0.95); const plumb = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 10).translate(0, -0.5, 0), C.force, { parent: G5 }), n5 = [arrow(C.soil, tilt, 0.09), arrow(C.soil, tilt, 0.09)], draw5 = arrow(C.force, trac, 0.1);
  const L5 = { c: label('重心', pt(cg, 0.25, 0.1, 0), 'tq-f'), n: [label('', pt(tilt, 0, 0, 0), 'tq-a'), label('', pt(tilt, 0, 0, 0), 'tq-a')], d: label('', pt(trac, 0.35, YA - 0.55, 2.4), 'tq-f'), t: label('', pt(tilt, 0, 0.18, 1.6)), s: label('', pt(G5, 3.4, 0.5, 1.8)) }, st5 = { a: 0, b: 0, th: 0, fall: 0, tr: 1.75 };
  const bal5 = b => { const N = (VEH.share * VEH.m + 2 * b) * G9, W = (VEH.m + 2 * b) * G9, need = (s.pull * 1000 + 0.08 * W) / N / 0.65; if (need >= 1) return null; const x = -Math.log(1 - need) / 12; return x > 0.5 ? null : { x, te: s.pull * 1000 * (1 - x) / (s.pull * 1000 + 0.08 * W) }; };
  lab.drag(cg, { cursor: 'ew-resize', start: p => { st5.o = [p.x, s.slope]; }, move: p => { if (s.tab !== 'trk') return; s.slope = clamp(Math.round(st5.o[1] + (p.x - st5.o[0]) * 14), 0, 50); lab.sync(); } });
  function tick5(run) { const T = s.tab === 'trk', B = T ? s.track : 1.75; st5.tr = lerp(st5.tr, B, EZ); const half = st5.tr * U / 2, crit = Math.atan(st5.tr / 2 / VEH.h) / D, over = T && s.slope >= Math.atan(s.track / 2 / VEH.h) / D; st5.th = lerp(st5.th, T ? s.slope : 0, EZ * 0.6); st5.fall = clamp(st5.fall + (over && st5.th > crit - 2 ? 1 : -2.5) * Math.max(run, 0.016) * 1.1, 0, 1); tilt.rotation.z = -st5.th * D; roll5.position.set(half + 0.45, 0, 0); trac.position.set(-half - 0.45, 0, 0); roll5.rotation.z = -(st5.fall ** 2) * 0.95;   // 翻倒：繞下坡側輪胎的外緣轉
    const bb = s.tab === 'bal' ? s.bal : 0, r = bal5(bb), sl = r ? r.x : 0.6; const v = T ? 0 : r ? 1 : 1; st5.a -= run * 0.75 * v; const n = Math.ceil(bb / 45); w5.forEach((t, i) => { t.h.position.set(t.k * half, YA, 0); t.sp.rotation.z = st5.a * t.k; t.set(patch(TR, TR.mass + bb, 1).d); t.pl.forEach((m, j) => { m.visible = j < n; }); });
    cg.visible = T; plumb.visible = T && st5.fall < 0.35; L5.c.on = T; draw5.visible = !T; if (T) { G5.updateWorldMatrix(true, true); const p = G5.worldToLocal(cg.getWorldPosition(new THREE.Vector3())); plumb.position.copy(p); plumb.scale.y = Math.max(0.1, p.y + p.x * Math.tan(st5.th * D)); } else draw5.set(V(0, YA - 0.55, 0.9), V(0, 0, 1), 0.6 + s.pull / 7 * 1.3); L5.d.on = !T; L5.d.set(`農具拉力 <b>${fmt(s.pull, 1)} kN</b>`); L5.t.set(`輪距 <b>${fmt(B, 2)} m</b>`); L5.t.on = T; L5.s.on = T && s.slope > 0; L5.s.set(`坡度 ${fmt(s.slope)}°`);
    const W = VEH.m * VEH.share * G9, th = s.slope * D, up = T ? clamp(0.5 * Math.cos(th) - VEH.h / s.track * Math.sin(th), 0, 1) : 0.5, dn = T ? Math.cos(th) - up : 0.5, N = [up * W + bb * G9, (T ? dn : 0.5) * W + bb * G9]; n5.forEach((a, i) => { const l = N[i] > 50 && !st5.fall ? 0.45 + N[i] / 9000 * 1.7 : 0; a.set(V((i ? 1 : -1) * (half + 1.0), 0.02, 0.5), V(0, 1), l); L5.n[i].at.position.set((i ? 1 : -1) * (half + 1.0) + (i ? 0.2 : -1.0), l + 0.25, 0.5); L5.n[i].set(`<b>${fmt(N[i] / 1000, 1)} kN</b>`); L5.n[i].on = l > 0; });
    if (T) { lab.put('ty-cr', `${fmt(Math.atan(s.track / 2 / VEH.h) / D)}°`); lab.put('ty-up', over ? '離地' : `${fmt(up * W / 1000, 1)} kN`); say(over ? '重心的鉛垂線越過下坡側的輪胎，<b>車子翻倒</b>。' : s.slope ? `上坡側輪只剩平地時的 ${fmt(up * 200)}%；還差 ${fmt(Math.atan(s.track / 2 / VEH.h) / D - s.slope)}° 就會離地。` : '平地上，左右輪的荷重相同。'); return; }
    lab.put('ty-sl', r ? `${fmt(r.x * 100)}%` : '超過 50%'); lab.put('ty-te', r ? `${fmt(r.te * 100)}%` : '0%'); say(!r ? '<b>拉不動</b>：輪子原地挖土。增加配重，或減小拉力。' : r.x > 0.16 ? '滑轉率偏高，輪子在挖土；再加一些配重會更好。' : r.x < 0.07 ? '滑轉率很低，配重已經夠了，再加只會壓實土壤。' : '滑轉率在合理範圍（約 8–15%）。');
    const X = Array.from({ length: 41 }, (_, i) => i * 10), P = X.map(b => [b, bal5(b)]).filter(q => q[1]); plot(lab.q('ty-cv5'), { x: [0, 400], y: [0, 100], xt: [0, 100, 200, 300, 400], yt: [0, 50, 100], yl: '%', xl: '每輪配重 kg', area: P.length && P[0][0] > 0 ? [[0, P[0][0], 'rgba(224,49,49,.1)', P[0][0] > 90 ? '拉不動' : '']] : !P.length ? [[0, 400, 'rgba(224,49,49,.1)', '拉不動']] : [], s: [{ p: P.map(([b, q]) => [b, q.x * 100]), c: '#e8590c' }, { p: P.map(([b, q]) => [b, q.te * 100]), c: '#2f8f6c' }], v: s.bal, dots: r ? [[s.bal, r.x * 100, '#e8590c'], [s.bal, r.te * 100, '#2f8f6c']] : [] }); void sl; }
  function body5() { const b = lab.q('ty-b5'); if (!b) return; b.innerHTML = B5[s.tab](); st5.fall = 0; lab.bind('ty-bal', () => s.bal, v => `${fmt(v)} kg`, v => { s.bal = v; }); lab.bind('ty-pull', () => s.pull, v => `${fmt(v, 1)} kN`, v => { s.pull = v; }); lab.bind('ty-trk', () => s.track, v => `${fmt(v, 2)} m`, v => { s.track = v; }); lab.bind('ty-slp', () => s.slope, v => `${fmt(v)}°`, v => { s.slope = v; }); lab.frame(); }

  // ==================== 6 比較 ====================
  const G6 = grp(scene, 0, YG, 0), g6 = [grp(G6, -1.7), grp(G6, 2.45)], t6 = [tyre(g6[0], TR, 'lug'), tyre(g6[1], CR, 'car')], so6 = [soil(g6[0], TR, { x0: -2.9, x1: 2.6, front: 0, back: 1.0 }), soil(g6[1], CR, { x0: -1.55, x1: 2.1, front: TR.w * U / 2 - CR.w * U / 2, back: 1.0 + (TR.w - CR.w) * U / 2 })], st6 = { a: 0, x: 0, b: 0, z: [0, 0] }; const L6 = [label('曳引機 12.4-28', pt(g6[0], -0.2, TR.R * 2 * U + 0.35, 0)), label('汽車 205/70 VR14', pt(g6[1], -0.2, CR.R * 2 * U + 0.35, 0))]; void L6;
  function tick6(run) { const g = s.g6; turn(st6, run); st6.b -= run * 0.75 * TR.R / CR.R; [TR, CR].forEach((T, i) => { const q = patch(T, T.mass, T.p), z = sink(T, g, T.mass, T.p); st6.z[i] = near(lerp(st6.z[i], z, EZ), z); so6[i].set(g, q.d, st6.z[i]); t6[i].g.position.y = (T.R - q.d - st6.z[i]) * U; t6[i].sp.rotation.z = i ? st6.b : st6.a; t6[i].set(q.d); lab.put('ty-t' + (i + 1), `約 ${fmt(q.A * 1e4)} cm²`); const m = GRIP[i ? 'car' : 'lug'][g][0]; for (const [id, v, mx, t] of [['ty-c', m, 1, fmt(m, 2)], ['ty-d', z, 0.18, `${fmt(z * 100, 1)} cm`]]) { const e = lab.q(id + (i + 1)); if (e) e.style.width = Math.max(0.5, Math.min(100, v / mx * 100)) + '%'; lab.put(id + (i + 1) + 'v', t); } });
    say({ road: '鋪面上汽車胎的橡膠幾乎整片貼地，抓地較好；人字紋只有胎紋的頂面碰到路面。', till: '鬆土上人字紋插進土裡推土；汽車胎壓高又沒有大花紋，陷得較深、容易空轉。', mud: '濕泥裡兩者都差，但人字紋仍可推土；汽車胎的細溝一下就塞滿泥。' }[g]); }

  // ==================== 共用 ====================
  function shot(k) { return [{ c: [0.0, 0.3, 0.2], w: 8.8, h: 8.2, dir: [0.85, 0.42, 1] }, { c: [0, 0, 0], w: 4.9, h: 4.6, dir: [0.75, 0.22, 1] }, { c: [-0.45, -0.1, 0], w: 9.2, h: 6.2, dir: [-0.95, 0.42, 1] }, { c: [-0.3, 0.05, 0], w: 9.2, h: 7.0, dir: [0.8, 0.34, 1] }, s.tab === 'trk' ? { c: [0.7, -0.35, 0], w: 11.4, h: 9.6, dir: [0.12, 0.16, 1] } : { c: [0, 0.2, 0], w: 9.0, h: 6.2, dir: [0.42, 0.3, 1] }, { c: [0, -0.15, 0], w: 9.6, h: 5.6, dir: [0.35, 0.28, 1] }][k]; }
  function enter(k) { [G1, G2, G3, G4, G5, G6].forEach((g, i) => { g.visible = i === k; }); const kg = v => `${fmt(v)} kg`, bar = v => `${fmt(v, 1)} bar`;
    if (k === 0) { lab.bindSeg('ty-wh', () => s.wh, v => { s.wh = v; }); lab.bind('ty-kg', () => s.kg, kg, v => { s.kg = v; }); lab.bind('ty-p', () => s.p, bar, v => { s.p = v; s.wh = 'tyre'; lab.sync(); }); floor(0, 10, YG - 0.4, 7); }
    if (k === 1) { build2(); lab.bindSeg('ty-type', () => s.type, v => { s.type = v; type2(); }); lab.info.querySelectorAll('#ty-parts button').forEach(b => b.addEventListener('click', () => sel2(+b.dataset.p))); type2(); floor(0, 5, -2.05, 2.6); }
    if (k === 2) { lab.bindSeg('ty-g3', () => s.g3, v => { s.g3 = v; }); lab.bindSeg('ty-tr', () => s.tr, v => { s.tr = v; }); lab.bind('ty-s', () => s.slip, v => `${fmt(v)}%`, v => { s.slip = v; }); floor(-0.6, 10, YG - 0.95, 4); }
    if (k === 3) { lab.bindSeg('ty-g4', () => s.g4, v => { s.g4 = v; }); lab.bind('ty-p4', () => s.p4, bar, v => { s.p4 = v; }); lab.bind('ty-kg4', () => s.kg4, kg, v => { s.kg4 = v; }); floor(-0.6, 10, YG - 0.95, 4); }
    if (k === 4) { lab.bindSeg('ty-tab', () => s.tab, v => { s.tab = v; body5(); }); floor(0, 11, YG - 0.4, 5); body5(); } shade.visible = !(k === 4);
    if (k === 5) { lab.bindSeg('ty-g6', () => s.g6, v => { s.g6 = v; }); floor(0, 11, YG - 0.95, 4); } syncBar(); }
  const barE = document.createElement('div'); barE.className = 'eg-bar'; barE.setAttribute('role', 'group'); barE.setAttribute('aria-label', '動畫控制'); barE.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(barE);
  const bp = barE.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); bp.hidden = lab.step === 1; }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); barE.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  let last = '', settle = 0;
  function tick(dt) { EZ = 1 - Math.exp(-12 * Math.max(dt, 0.012)); const k = lab.step, run = s.play ? dt : 0; [tick1, tick2, tick3, tick4, tick5, tick6][k](run); const sig = JSON.stringify(s) + [k, st1.a, st3.a, st4.a, st5.a, st5.fall, st6.a].join(); if (sig !== last) { last = sig; settle = 40; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.TYRE_LAB = { s, lab, patch, roll, sink, grip, effi, best };   // 測試用
}
