// 原理圖鑑｜煞車（第 2 層元件頁，#brake、data-goto="brake:步驟"）
// 1 動能與熱 → 2 壓在輪緣上的木塊 → 3 鼓式：凸輪、領蹄與從蹄 → 4 回位彈簧、磨耗與調整 → 5 碟式與熱衰退 → 6 力的傳遞：拉桿、油壓
// 顏色：藍 = 跟車輪轉（會示範發熱的輪緣、鼓、碟用鋼灰，變紅才看得清楚）、紫 = 不轉的操縱件、深灰 = 來令片（發熱時變紅）、綠 = 彈簧、橘 = 力、琥珀 = 煞車油。煞車的軸沿 z（朝讀者）。
// 3–6 步的鼓煞用曳引機頁的 CAD 零件（tr-cad.js loadMisc），姿態算法與 tr-trc.js pose() 相同。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1310';
import { gearParts } from './gear-geo.js?v=1310';
import { contactShadow } from './mach-light.js?v=1310';
import { loadMisc } from './tr-cad.js?v=1310';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, G9 = 9.81;
const C = { rot: '#5b8def', rot2: '#8fb1f5', hot: '#b4bfcb', op: '#9a8fd0', op2: '#b9b1de', lin: '#5a5f68', spr: '#4dab8c', dark: '#8b96a3', steel: '#c9d1da', force: '#e8590c', heat: '#f08c4a', oil: '#e9b949', shoe: '#c3c9d1', tyre: '#5c6570', wood: '#c79a62', body: '#e9a15a' };
// ---------- 數值（與曳引機 3.4、汽車 6.3 相同；多為估計值） ----------
const DEC = 4;                                                     // 第 1 步的減速度 m/s²
const RIM = { R: 0.30, L: 0.60, I: 2, n: 300 };                    // 第 2 步：輪緣半徑、槓桿長、轉動慣量、起始轉速
const MU = { dry: 0.35, wet: 0.2, oil: 0.1 };
const DR = { R: 0.55, Re: 0.63, b: 0.44, h: 0.88, r: 0.085 };      // 鼓：CAD 內半徑、摩擦合力半徑（110° 來令，估計值）、錨銷到中心、錨銷到凸輪；r：實際半徑 m
const shoe = (mu, lead) => mu * (DR.Re / DR.R) * DR.h / (DR.b - (lead ? 1 : -1) * mu * DR.Re), drumC = mu => shoe(mu, true) + shoe(mu, false);   // 每片蹄：摩擦力矩 ÷（推力 × 鼓半徑）
const KP = 10, FINAL = 6, RW = 0.66;                               // 踏板力 → 每片蹄下端推力的倍數；最終減速比；後輪半徑
const drumT = (F, mu = MU.dry) => KP * F * DR.r * drumC(mu);
const GAP = { c0: 0.5, ped: 50, max: 140, el: 40, turn: 0.24 };    // 新品間隙 mm、間隙→踏板行程倍數、踏板全行程 mm、壓緊後的彈性行程 mm、調整螺帽每圈補回的間隙 mm
const HT = { m: 1140, share: 0.35, mc: 6 * 460, drum: 9, disc: 22, amb: 25, t0: 250, t1: 500, mu1: 0.18, N: 12 };   // 連續煞停：車重、單輪分擔、熱容 J/K、散熱係數×面積 W/K
const muT = T => T < HT.t0 ? MU.dry : Math.max(HT.mu1, lerp(MU.dry, HT.mu1, (T - HT.t0) / (HT.t1 - HT.t0)));
const HY = { ped: 4.5, dm: 22.2, dr: 38 }, TRACK = 1.75;
// 第 1 步的載具：車速與車重範圍、方塊每 km/h 的邊長、路面每單位代表的公尺數、曲線圖範圍
const VH = { tr: { v: [5, 40, 25], m: [1000, 3000, 1420], sq: 0.09, mpu: 2.5, x: 45, y: 200, xt: [0, 10, 20, 30, 40], yt: [0, 100, 200] }, car: { v: [20, 120, 80], m: [800, 2000, 1140], sq: 0.0325, mpu: 18.75, x: 125, y: 1200, xt: [0, 40, 80, 120], yt: [0, 400, 800, 1200] } };
const s = { vh: 'tr', v: 25, m: 1420, F2: 60, a: 20, mu2: 'dry', F3: 80, dir: 1, mu3: 0.35, x4: 0, wear: 0, adj: 0, spr: '1', v5: 100, gap5: 40, t5: 0, way: 'rod', side: 'R', F6: 150, F7: 200, dp: 48, play: true };

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, go = (v, k, t) => `<a href="#${v}" data-goto="${v}:${k}">${t}</a>`;
const LATER = '延伸閱讀（尚未逐條核對原文）：';
const SRC = {
  own: '尺寸、槓桿比、摩擦係數為教學模型的估計值，與曳引機頁 3.4 相同',
  shig: LATER + 'Budynas、Nisbett，<i>Shigley’s Mechanical Engineering Design</i>，離合器與煞車一章：內張式蹄片、領蹄與從蹄',
  limp: LATER + 'Limpert，<i>Brake Design and Safety</i>，SAE：煞車因數、溫升與熱衰退、液壓系統',
  goer: LATER + 'Goering、Hansen，<i>Engine and Tractor Power</i>，ASABE：曳引機煞車與最終減速',
  wiki: A('https://en.wikipedia.org/wiki/Drum_brake', 'Wikipedia：Drum brake') + '：領蹄、從蹄、S 形凸輪（曳引機頁已引用）',
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '：312R 為鼓式煞車、1,420 kg',
  car: A('https://en.wikipedia.org/wiki/Lamborghini_Countach', 'Wikipedia：Lamborghini Countach') + '：四輪碟煞；卡鉗與主缸尺寸為估計值（與汽車頁 6.3 相同）',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const cmp = (a, b) => `<div class="cl-cmp">${[a, b].map(([id, l, c]) => `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>`).join('')}</div>`;

const STEPS = [
  { s: '動能', t: '動能與煞車的熱', prob: '車子停下來以後，行駛時的能量不會消失，總得有地方去。', src: [SRC.kv, '減速度 4 m/s² 為估計值'],
    html: () => `<p class="lead">行駛中的車帶著<b>動能</b>（kinetic energy）。煞車（brake）用摩擦把它變成<b>熱</b>，再散到空氣裡。</p>
      ${box(seg('bk-vh', '載具', [['tr', '曳引機'], ['car', '汽車']]) + ctl('bk-v', '車速', ...VH[s.vh].v.slice(0, 2), 1) + ctl('bk-m', '車重', ...VH[s.vh].m.slice(0, 2), 20))}
      ${res([['bk-e', '動能'], ['bk-d', '煞停距離']])}
      ${cv('bk-cv1', '動能隨車速變化')}
      <p id="bk-say"></p>
      <ul class="simple"><li>3D 的方塊邊長是車速，面積代表動能：<b>車速加倍，面積變 4 倍</b>。車重只改變厚度。</li><li>煞停距離也跟著車速平方增加；減速度固定時，和車重無關。</li></ul>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">E = ½ m v²　　d = v² ÷ (2a)</span></div>${gloss([['E', '動能（kinetic energy，J）。'], ['m', '車重（mass，kg）；預設值：曳引機 1,420 kg（Fiat 312R），汽車 1,140 kg（Countach 加乘員，估計值）。'], ['v', '車速（speed，m/s）。'], ['a', '減速度（deceleration，m/s²）：本步固定 4（估計值）。'], ['d', '煞停距離（stopping distance，m），不含反應時間。']])}` } },
  { s: '摩擦', t: '壓在輪緣上的木塊', prob: '輪子還在轉，手直接去抓抓不住，也會燙傷。', src: ['輪緣半徑 30 cm、槓桿長 60 cm、轉動慣量 2 kg·m² 為示例值；摩擦係數為估計值', SRC.shig],
    html: () => `<p class="lead">拿一塊木頭壓住輪緣，<a href="#friction" data-goto="friction:0">摩擦</a>（friction）就會拖慢輪子。再用一支<b>槓桿</b>（lever），小小的腳力也能壓得很緊。</p>
      ${box(ctl('bk-f', '腳踩的力', 0, 200, 2) + ctl('bk-a', '木塊到支點的距離', 10, 40, 1) + seg('bk-mu', '接觸面', [['dry', '乾燥'], ['wet', '濕'], ['oil', '沾油']]))}
      ${res([['bk-n', '木塊壓緊力'], ['bk-t', '煞車力矩']])}
      ${cv('bk-cv2', '輪子轉速隨時間變化')}
      <p id="bk-say"></p>
      <ul class="simple"><li>木塊越靠近支點，壓得越緊；代價是腳要踩更深。</li><li>接觸面沾到水或油，同樣的力就煞不住。</li><li>木塊只從一邊壓，輪軸也被推向另一邊。</li></ul>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">N = F · L ÷ a　　T = μ · N · R</span></div>${gloss([['F', '腳踩的力（pedal force，N）。'], ['L, a', '施力點、木塊到支點的距離（m）；L = 0.60。'], ['N', '壓緊力（normal force，N）。'], ['μ', '摩擦係數（friction coefficient）：乾 0.35、濕 0.2、沾油 0.1（估計值）。'], ['R', '輪緣半徑（m），本步 0.30。'], ['T', '煞車力矩（brake torque，N·m）。']])}<p class="small">槓桿比忽略摩擦力對支點的力矩；第 3 步的蹄片就不能忽略它。</p>` } },
  { s: '鼓煞', t: '鼓式煞車：領蹄與從蹄', prob: '露在外面的木塊怕泥水，又只推一邊。田裡的車需要包起來、兩邊對稱的煞車。', src: [SRC.wiki, SRC.kv, SRC.own, SRC.shig],
    html: () => `<p class="lead">把兩片弧形<b>蹄片</b>（brake shoe）放進旋轉的<b>煞車鼓</b>（brake drum）裡。下方的 <b>S 形凸輪</b>（S-cam）一轉，兩片就向外撐開，貼著鼓的內面摩擦。</p>
      ${box(ctl('bk-f3', '煞車踏板力', 0, 200, 2) + seg('bk-dir', '鼓的轉向', [['1', '前進'], ['-1', '倒車']]) + ctl('bk-mu3', '摩擦係數', 0.1, 0.6, 0.01))}
      ${cmp(['bk-c', '領蹄力矩', '#e8590c'], ['bk-d', '從蹄力矩', '#868e96'])}
      <p id="bk-say"></p>
      <ul class="simple"><li>鼓的摩擦力會把其中一片往鼓上帶，越壓越緊，稱為<b>自增力</b>（self-energising）。這一片是<b>領蹄</b>（leading shoe），另一片是<b>從蹄</b>（trailing shoe）。</li><li>轉向一反，兩片的角色就對調。</li></ul>
      ${cv('bk-cv3', '制動因數隨摩擦係數變化')}${key([['#e8590c', '領蹄'], ['#868e96', '從蹄'], ['#1971c2', '碟煞']])}
      <p class="small">縱軸是「摩擦力是推力的幾倍」。領蹄力氣大，但摩擦係數稍有變化，力矩就變很多。</p>`,
    adv: { has: '進階：蹄片的力矩平衡、自鎖、凸輪的影響', html: () => `<div class="fx"><span class="main">C = μ (r<sub>e</sub>/r) · h ÷ (b ∓ μ r<sub>e</sub>)</span></div>${gloss([['C', '制動因數（brake factor）：摩擦力矩 ÷（推力 × 鼓半徑）。減號為領蹄、加號為從蹄。'], ['h', '錨銷到凸輪推力的距離；本機 h = 2b（CAD 模型量得）。'], ['b', '錨銷到鼓中心的距離。'], ['r<sub>e</sub>', '摩擦合力的作用半徑：來令包角 110°（估計值）時約為鼓半徑 r 的 1.15 倍。']])}<p class="small">摩擦係數 0.35 時，領蹄 1.6、從蹄 0.5，合計 2.1。摩擦係數到 0.70 時分母為零，蹄片會<b>自鎖</b>（self-locking）：不必踩也咬死，所以來令片的摩擦係數不能太高。</p><p class="small">這裡假設凸輪給兩片相同的推力。軸心固定的凸輪會讓兩片移動相同的距離，磨合後兩片的力矩會趨於接近（推測）。踏板力到每片蹄推力的放大倍數取 10（估計值）。</p>` } },
  { s: '間隙', t: '回位彈簧、磨耗與調整', prob: '放開踏板後，蹄片要完全離開鼓；來令片又會越磨越薄。', src: [SRC.own, '間隙 0.5 mm、踏板全行程 140 mm、螺帽每圈補回 0.24 mm 為估計值', SRC.limp],
    html: () => `<p class="lead">兩條<b>回位彈簧</b>（return spring）把蹄片拉回，留下約 0.5 mm 的間隙。踏板要先走完這段間隙，才開始煞車。</p>
      ${box(ctl('bk-x4', '踏板行程', 0, 1, 0.01) + ctl('bk-w', '來令片磨耗', 0, 2.5, 0.05) + ctl('bk-adj', '調整螺帽', 0, 12, 0.5) + seg('bk-spr', '回位彈簧', [['1', '正常'], ['0', '斷掉']]))}
      ${res([['bk-g', '蹄片與鼓的間隙'], ['bk-t4', '踩到底的力矩（單側）']])}
      ${cv('bk-cv4', '煞車力矩隨踏板行程變化')}
      <p id="bk-say"></p>
      <ul class="simple"><li>來令片變薄，間隙變大，踏板就越踩越深。</li><li>旋緊拉桿上的螺帽，讓凸輪先轉一點，可以補回磨掉的厚度。</li><li>調得太緊，蹄片會一直拖著鼓，沒踩也發熱。3D 的間隙已放大。</li></ul>`,
    adv: { has: '進階：間隙與踏板行程的倍數', html: () => `<p class="small">踏板力放大 10 倍、連桿效率 0.8，兩片蹄同時移動，加上蹄片中段只走下端的一半，所以間隙每增加 1 mm，踏板要多踩約 50 mm（估計值）。力放大多少，行程就縮小多少。螺帽每圈 1.25 mm，乘上踏板比 9.6 約等於 12 mm 踏板行程。</p><p class="small">碰到鼓以後，連桿與蹄片還會彈性變形；本頁取 40 mm 行程對應 300 N 踏板力（估計值）。</p>` } },
  { s: '碟煞', t: '碟式煞車與熱衰退', prob: '連續下坡時，熱悶在鼓裡散不掉，煞車越踩越沒力。', src: [SRC.car, '熱容與散熱係數為估計值；曲線為簡化模型的計算結果', SRC.limp],
    html: () => `<p class="lead"><b>碟式煞車</b>（disc brake）讓旋轉的圓盤露在外面，用<b>卡鉗</b>（caliper）裡的兩塊<b>來令片</b>（brake pad）從兩面夾住它。兩邊的力互相抵銷，圓盤也直接吹到風。</p>
      ${box(ctl('bk-v5', '每次煞停前的車速', 60, 140, 5) + ctl('bk-g5', '每次間隔', 20, 90, 5))}
      ${cv('bk-cv5', '連續煞停時鼓與碟的溫度')}${key([['#c2410c', '鼓煞'], ['#1971c2', '碟煞']])}
      ${ctl('bk-t5', '時間', 0, 1, 0.002)}
      ${cmp(['bk-c', '鼓煞剩餘力矩', '#c2410c'], ['bk-d', '碟煞剩餘力矩', '#1971c2'])}
      <p id="bk-say"></p>
      <ul class="simple"><li>來令片太燙時摩擦係數下降，稱為<b>熱衰退</b>（brake fade）。鼓煞靠自增力，下降得更明顯。</li><li>鼓受熱會脹大、離開蹄片；碟盤受熱則變厚、靠向來令片。</li><li>碟煞沒有自增力，同樣的力矩約需 3 倍的壓緊力，所以多配油壓與輔助。</li></ul>`,
    adv: { has: '進階：溫度模型的假設', html: () => `<p class="small">鼓與碟各當成 6 kg 的鑄鐵（比熱 460 J/(kg·K)），煞車一次吸收整車動能的 35%（1,140 kg 的車、一個前輪）。散熱量 = 係數 ×（溫度 − 25 °C），鼓 9 W/K、通風碟 22 W/K（估計值）。來令片超過 250 °C 後，摩擦係數由 0.35 逐漸降到 500 °C 的 0.18（估計值）。</p><p class="small">碟煞的制動因數 = 2μ，和摩擦係數成正比；鼓煞見第 3 步的曲線。</p>` } },
  { s: '傳力', t: '踏板到車輪的力', prob: '腳只有一隻，輪子卻有兩個或四個，還離踏板很遠。', src: [SRC.kv, SRC.car, SRC.own, SRC.goer],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="bk-way" role="group" aria-label="傳力方式"><button type="button" data-v="rod">拉桿（曳引機）</button><button type="button" data-v="oil">油壓（汽車）</button></div></div><div id="bk-b6"></div>`,
    adv: { has: '進階：力矩乘 6 倍、油壓的算法', html: () => `<div class="fx"><span class="main">T<sub>輪</sub> = T<sub>鼓</sub> · i<sub>最終</sub>　　p = F · 4.5 ÷ A<sub>主缸</sub></span></div>${gloss([['T<sub>輪</sub>, T<sub>鼓</sub>', '車輪、煞車鼓上的力矩（N·m）。'], ['i<sub>最終</sub>', '最終減速比（final drive ratio）：曳引機 6（估計值）。'], ['p', '煞車油壓（brake pressure，Pa；1 bar = 100,000 Pa）。'], ['A<sub>主缸</sub>', '主缸活塞面積：直徑 22.2 mm、3.9 cm²（估計值）；踏板比 4.5。']])}<p class="small">曳引機一側的煞車力超過輪胎抓地力（約 3,200 N）時車輪會鎖死，再用力也不會停得更快。</p>` } },
];
const B6 = {
  rod: () => `<p class="lead">曳引機用<b>拉桿</b>（brake rod）把左、右踏板分別接到左、右後輪的鼓煞。田裡掉頭只踩內側那片，車子就繞著停住的輪子轉。</p>
    ${box(seg('bk-side', '踩哪一片', [['L', '左'], ['both', '兩片'], ['R', '右']]) + ctl('bk-f6', '踏板力', 0, 200, 2))}
    ${cmp(['bk-c', '煞車鼓', '#e8590c'], ['bk-d', '車輪', '#1971c2'])}
    <canvas class="lab-cv" id="bk-cv6" role="img" aria-label="俯視：曳引機的行進路線"></canvas>
    <p id="bk-say"></p>
    <ul class="simple"><li>煞車鼓裝在<b>最終減速</b>（final drive）之前的半軸上。鼓上 1 N·m，到車輪變成 6 N·m，小小的鼓就夠用。</li><li>上路前要把兩片踏板扣在一起，否則急煞時車子會偏轉。</li></ul>
    <p class="small">本機的配置：${go('machinery', 9, '曳引機 3.4')}、${go('machinery', 12, '曳引機 5.2 踏板')}。</p>`,
  oil: () => `<p class="lead">汽車的輪子會上下跳、會轉向，硬拉桿很難接。改用<b>煞車油</b>（brake fluid）：腳推動<b>主缸</b>（master cylinder），油壓沿管路同時送到四個輪子。</p>
    ${box(ctl('bk-f7', '踏板力', 0, 600, 10) + ctl('bk-dp', '前輪活塞直徑', 30, 60, 1))}
    ${res([['bk-p', '管路油壓'], ['bk-n7', '前輪每側夾緊力']])}
    <p id="bk-say"></p>
    <ul class="simple"><li>整條管路的壓力相同，左右輪自動平均。</li><li>活塞越大，推力越大，主缸也要多推一些油。前輪煞車時負重較多，活塞通常比後輪大。</li><li>油管破裂就失去壓力，所以現代汽車分成兩組互相獨立的管路。</li></ul>
    ${window.LINK.pills(['hydraulic'])}<p class="small">這輛車的數字：${go('car', 13, '汽車 6.3')}。</p>`,
};

const $c = document.getElementById('bkcanvas'); if ($c) firstVisit('brake', init);

function init() {
  const lab = createLab({ view: 'brake', canvas: 'bkcanvas', info: 'bkinfo', eyebrow: '元件 · 底盤', title: '煞車', concept: 'brake', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  // ---------- 幾何（旋轉軸 = z） ----------
  function rev(pts, n = 64) { const v = pts.map(([r, z]) => new THREE.Vector2(r, z)); v.push(v[0].clone()); let a = 0; for (let i = 0; i < v.length - 1; i++) a += v[i].x * v[i + 1].y - v[i + 1].x * v[i].y; if (a < 0) v.reverse();
    const g = new THREE.LatheGeometry(v, n).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); if (r < 1e-6) continue; const nz = q.getZ(i), t = Math.sqrt(Math.max(0, 1 - nz * nz)), k = Math.sign(q.getX(i) * x + q.getY(i) * y) || 1; q.setXYZ(i, k * t * x / r, k * t * y / r, nz); } g.deleteAttribute('uv'); return g; }
  const ring = (r0, r1, a, b, n) => rev([[r0, a], [r1, a], [r1, b], [r0, b]], n), rod = (r, a, b, n = 24) => new THREE.CylinderGeometry(r, r, b - a, n).rotateX(Math.PI / 2).translate(0, 0, (a + b) / 2), bx = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const bare = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }, join = l => mergeGeometries(l.map(bare));
  const tube = (P, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0.15), n, r, 10);
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.45; }; return g; }
  // 繞 z 的弧形箭頭：set(1) 逆時針、set(−1) 順時針
  function turnArrow(par, R, col, at, span = 0.55) { const g = grp(par); g.position.z = at; const mk = d => { const q = grp(g), P = Array.from({ length: 25 }, (_, i) => { const a = Math.PI / 2 + d * span * (-1 + 2 * i / 24); return V(Math.cos(a) * R, Math.sin(a) * R); }); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 30, 0.05, 8), col, { parent: q }); const h = mesh(new THREE.ConeGeometry(0.15, 0.36, 16).translate(0, 0.12, 0), col, { parent: q }); h.position.copy(P[24]); h.rotation.z = Math.PI / 2 + d * span + (d > 0 ? 0 : Math.PI); return q; }; const a = mk(1), b = mk(-1); g.set = d => { a.visible = d > 0; b.visible = d < 0; }; return g; }
  const link = (par, r, col) => { const m = mesh(new THREE.CylinderGeometry(r, r, 1, 12).translate(0, 0.5, 0), col, { parent: par }); m.set = (a, b) => { m.position.copy(a); const d = b.clone().sub(a), L = d.length(); m.scale.y = L; m.quaternion.setFromUnitVectors(V(0, 1), d.divideScalar(L)); }; return m; };   // 兩點之間的桿
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.7 }), floor = (x, w, y, d = 5) => { shade.position.set(x, y, 0); shade.scale.set(w, d, 1); };
  const hot = new THREE.Color('#ff4a12'), glowMat = c => { const m = lab.mat(c).clone(); m.userData.c = new THREE.Color(c); return m; }, glow = (m, k) => m.color.copy(m.userData.c).lerp(hot, clamp(k, 0, 1));
  const stripes = (par, r, z, n = 3) => { for (let i = 0; i < n; i++) mesh(rod(0.07, z - 0.02, z + 0.02, 16), '#ffffff', { parent: par }).position.set(Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r, 0); };
  let EZ = 0.3; const say = h => lab.put('bk-say', h);
  const bars = (a, b, mx, f) => { mx = Math.max(mx, a, b); for (const [id, v] of [['bk-c', a], ['bk-d', b]]) { const e = lab.q(id); if (e) e.style.width = Math.max(0.5, v / mx * 100) + '%'; lab.put(id + 'v', f(v)); } };

  // ==================== 1 動能 ====================
  const G1 = grp(), YR = -2.6, X0 = -3.2, QX = -2.1, QY = -0.5, TK = 1.6, vh = () => VH[s.vh], ta = () => Math.min(1.2, 2.6 * vh().mpu / (s.v / 3.6)), tk1 = [];   // TK：路面刻度間隔；ta：煞車前先走的時間
  mesh(bx(13.4, 0.14, 2.2, 0, YR - 0.07, 0), '#e4e8ee', { parent: G1 }); mesh(bx(0.09, 0.02, 2.2, X0 + 0.95, YR + 0.012, 0), C.force, { parent: G1, line: false });
  for (let i = 1; i <= 5; i++) { mesh(bx(0.04, 0.02, 2.2, X0 + 0.95 + i * TK, YR + 0.012, 0), '#aab3bf', { parent: G1, line: false }); tk1.push(label('', pt(G1, X0 + 0.95 + i * TK, YR - 0.3, 1.1), 'tq-tick' + (i % 2 ? ' tq-tick2' : ''))); }
  label('開始煞車', pt(G1, X0 + 0.95, YR - 0.3, 1.1), 'tq-tick');
  const car1 = grp(G1), wh1 = []; mesh(bx(1.2, 0.34, 0.5, 0.42, 0.78, 0), C.body, { parent: car1 }); mesh(bx(0.5, 0.42, 0.62, -0.5, 0.78, 0), C.body, { parent: car1 }); mesh(bx(0.34, 0.1, 0.42, -0.5, 1.12, 0), C.dark, { parent: car1 }); mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 10).translate(0.62, 1.2, 0), C.dark, { parent: car1 }); mesh(rod(0.16, -0.03, 0.03, 20).rotateX(-1.0).translate(-0.12, 1.2, 0), C.dark, { parent: car1 });
  const brk1 = glowMat(C.dark); for (const [x, r, z] of [[-0.5, 0.56, 0.48], [-0.5, 0.56, -0.48], [0.8, 0.32, 0.4], [0.8, 0.32, -0.4]]) { const g = grp(car1, x, r, z); mesh(ring(r * 0.62, r, -0.14, 0.14, 40), C.tyre, { parent: g }); const rm = mesh(ring(0.02, r * 0.62, -0.09, 0.09, 32), C.steel, { parent: g }); if (r > 0.5) rm.material = brk1; mesh(bx(r * 1.1, 0.07, 0.03, 0, 0, z > 0 ? 0.1 : -0.1), C.rot, { parent: g }); wh1.push([g, r]); }
  // 汽車：同一個群組的另一組零件（前輪中心與煞車線的關係和曳引機相同）
  const tr1 = grp(car1), cr1 = grp(car1); for (const c of [...car1.children]) if (c !== tr1 && c !== cr1) tr1.add(c); { const sh = new THREE.Shape([[-1.05, 0.2], [1.2, 0.2], [1.22, 0.42], [0.55, 0.56], [0.12, 0.88], [-0.5, 0.88], [-0.95, 0.66], [-1.08, 0.62]].map(p => new THREE.Vector2(...p))); mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.94, bevelEnabled: false }).translate(0, 0, -0.47), C.body, { parent: cr1 }); const gl = new THREE.Shape([[0.42, 0.58], [0.1, 0.82], [-0.42, 0.82], [-0.56, 0.62]].map(p => new THREE.Vector2(...p))); mesh(new THREE.ExtrudeGeometry(gl, { depth: 0.98, bevelEnabled: false }).translate(0, 0, -0.49), C.dark, { parent: cr1 }); }
  for (const [x, z] of [[-0.68, 0.45], [-0.68, -0.45], [0.8, 0.45], [0.8, -0.45]]) { const r = 0.27, g = grp(cr1, x, r, z); mesh(ring(r * 0.62, r, -0.1, 0.1, 40), C.tyre, { parent: g }); mesh(ring(0.02, r * 0.62, -0.07, 0.07, 32), C.steel, { parent: g }).material = brk1; mesh(bx(r * 1.1, 0.06, 0.03, 0, 0, z > 0 ? 0.08 : -0.08), C.rot, { parent: g }); wh1.push([g, r]); }
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0), qHeat = mesh(unit, C.heat, { parent: G1 }), qKin = mesh(unit.clone(), C.rot, { parent: G1 }), kn1 = mesh(new THREE.SphereGeometry(0.17, 20, 14), C.force, { parent: G1 });
  lab.drag(kn1, { cursor: 'nesw-resize', move: p => { s.v = clamp(Math.round(((p.x - QX) + (p.y - QY)) / 2 / vh().sq), ...vh().v.slice(0, 2)); st1.t = -ta(); lab.sync(); } });
  const L1 = { v: label('', pt(G1, 0, 0, 0)), h: label('', pt(G1, 0, 0, 0), 'tq-f'), c: label('', pt(car1, 0.1, 1.75, 0)) }, st1 = { t: -1, hold: 0 };
  function tick1(run) { const H = vh(), MPU = H.mpu, v0 = s.v / 3.6, T = v0 / DEC; if (st1.t < T) st1.t = Math.min(T, st1.t + run); else { st1.hold += run; if (st1.hold > 2.2) { st1.hold = 0; st1.t = -ta(); } }
    const t = Math.max(0, st1.t), v = v0 - DEC * t, x = v0 * t - DEC * t * t / 2 + v0 * Math.min(0, st1.t), E = 0.5 * s.m * v0 * v0, k = v / v0; car1.position.set(X0 + x / MPU, YR, 0); for (const [g, r] of wh1) g.rotation.z = -x / MPU / r;
    const side = s.v * H.sq, th = 0.25 + s.m / 3000 * 1.5; qHeat.position.set(QX, QY, 0); qHeat.scale.set(side, side, th); qKin.position.set(QX, QY, 0.02); qKin.scale.set(Math.max(0.001, side * k), Math.max(0.001, side * k), th + 0.02); qKin.visible = k > 0.004; kn1.position.set(QX + side, QY + side, th / 2); glow(brk1, (1 - k * k) * Math.min(1, E / (s.vh === 'tr' ? 40000 : 250000)) * 0.9);
    L1.v.at.position.set(QX + 0.1, QY + side * k * 0.5, th / 2); L1.v.set(`動能 <b>${fmt(E * k * k / 1000, 1)} kJ</b>`); L1.v.on = k > 0.3; L1.h.at.position.set(QX + side + 0.35, QY + side * 0.55, 0); L1.h.set(`熱 <b>${fmt(E * (1 - k * k) / 1000, 1)} kJ</b>`); L1.h.on = k < 0.98; L1.c.set(`${fmt(v * 3.6)} km/h`);
    lab.put('bk-e', `${fmt(E / 1000)} kJ`); lab.put('bk-d', `${fmt(v0 * v0 / 2 / DEC, 1)} m`); say(`${fmt(E / 1000)} kJ 的熱，可以把 <b>${fmt(E / 4186 / 80, 2)} 公升</b>的水從 20 °C 煮到沸騰。車速降到一半時，四分之三的動能已經變成熱。`);
    plot(lab.q('bk-cv1'), { x: [0, H.x], y: [0, H.y], xt: H.xt, yt: H.yt, yl: '動能 kJ', xl: '車速 km/h', s: [{ p: Array.from({ length: 51 }, (_, i) => { const u = i / 50 * H.v[1]; return [u, 0.5 * s.m * (u / 3.6) ** 2 / 1000]; }), c: '#3b6fd6' }], dots: [[v * 3.6, E * k * k / 1000, '#3b6fd6']], v: s.v }); }

  // ==================== 2 木塊與槓桿 ====================
  const G2 = grp(), U2 = 6, wy = -0.7, R2 = RIM.R * U2, wh2 = grp(G2, 0, wy, 0), rimM = mesh(ring(R2 - 0.22, R2, -0.28, 0.28), C.hot, { parent: wh2 }); rimM.material = glowMat(C.hot); mesh(rod(0.34, -0.34, 0.34), C.rot2, { parent: wh2 }); mesh(rod(0.13, -1.0, 0.6), C.steel, { parent: wh2 }); for (let i = 0; i < 6; i++) mesh(bx(R2 - 0.4, 0.13, 0.16, (R2 - 0.4) / 2 + 0.28, 0, 0).rotateZ(i / 6 * TAU), i ? C.rot2 : '#ffffff', { parent: wh2 });
  mesh(bx(0.5, 2.1, 0.3, 0, wy - 0.85, -0.8), C.dark, { parent: G2 }); mesh(bx(6.6, 0.16, 2.0, 0.2, -2.98, -0.4), C.dark, { parent: G2 });
  const LV = grp(G2), arm2 = grp(LV); mesh(bx(RIM.L * U2 + 0.45, 0.16, 0.3, RIM.L * U2 / 2, 0, 0), C.op, { parent: arm2 }); const pv2 = grp(LV); mesh(rod(0.13, -1.1, 0.25), C.steel, { parent: pv2 }); mesh(bx(0.3, 1, 0.24).translate(0, -0.5, 0), C.dark, { parent: pv2 }).position.z = -0.95; const post = pv2.children[1];
  const blk2 = grp(arm2); mesh(bx(0.62, 0.5, 0.5, 0, -0.33, 0), C.wood, { parent: blk2 }); const pad2 = grp(arm2, RIM.L * U2, 0, 0); mesh(bx(0.55, 0.14, 0.7, 0, 0.14, 0), C.force, { parent: pad2 }); const f2 = arrow(C.force, G2), n2 = arrow(C.force, G2), fr2 = arrow('#1971c2', G2), ta2 = turnArrow(G2, 1.05, C.dark, 0.42, 0.6); ta2.position.y = wy;
  const L2 = { f: label('', pt(G2, 0, 0), 'tq-f'), n: label('', pt(G2, 0, 0), 'tq-f'), r: label('', pt(G2, 0, 0), 'tq-a'), p: label('支點', pt(LV, -0.35, 0.35, 0.3)) }, w0 = RIM.n * TAU / 60, st2 = { w: w0, a: 0, ph: 'brake', t: 0, h: [], c: 0, heat: 0, lift: 0.12 }, by = wy + R2 + 0.58;   // by：木塊貼著輪緣時槓桿的高度
  for (const o of [pad2, f2]) lab.drag(o, { cursor: 'ns-resize', start: p => { st2.d = [p.y, s.F2]; }, move: p => { s.F2 = clamp(Math.round(st2.d[1] + (st2.d[0] - p.y) * 60), 0, 200); lab.sync(); } });
  lab.drag(pv2, { cursor: 'ew-resize', move: p => { s.a = clamp(Math.round(-p.x / U2 * 100), 10, 40); lab.sync(); } });
  function tick2(run, dt) { const a = s.a / 100, N = s.F2 * RIM.L / a, mu = MU[s.mu2], T = mu * N * RIM.R, on = st2.ph !== 'spin' && s.F2 > 0; st2.c += run;
    if (st2.ph === 'brake') { st2.w = Math.max(0, st2.w - T / RIM.I * run); st2.heat += T * st2.w * run; if (st2.w === 0) { st2.ph = 'hold'; st2.t = 0; } } else if (st2.ph === 'hold') { st2.t += run; if (st2.t > 1.6) st2.ph = 'spin'; } else { st2.w = Math.min(w0, st2.w + w0 * run / 1.2); if (st2.w === w0) st2.ph = 'brake'; }
    st2.heat *= Math.exp(-run * 0.5); st2.a -= st2.w * run * 0.3; wh2.rotation.z = st2.a; st2.h.push([st2.c, st2.w * 60 / TAU]); while (st2.h[0][0] < st2.c - 8) st2.h.shift();
    const px = -a * U2; st2.lift = lerp(st2.lift, on ? 0 : 0.14, EZ); LV.position.set(px, by, 0); arm2.rotation.z = st2.lift / Math.max(0.6, -px); post.scale.y = by + 2.9; blk2.position.x = -px; glow(rimM.material, st2.heat / 900);
    const l = s.F2 ? 0.5 + s.F2 / 200 * 1.3 : 0, ex = px + RIM.L * U2, ln = on ? 0.45 + Math.min(1.5, N / 1200 * 1.5) : 0; f2.set(V(ex, by + 0.35 + l, 0), V(0, -1), l); n2.set(V(0, wy + R2 + 0.08 + ln + 0.55, 0.45), V(0, -1), ln + 0.5 * (ln > 0)); fr2.set(V(0.4, wy + R2 + 0.06, 0.5), V(-1, 0), on && st2.w > 0 ? 0.5 + Math.min(1.4, T / 126 * 1.4) : 0); ta2.set(-1); ta2.visible = st2.w > 0.5;
    L2.f.at.position.set(ex + 0.25, by + 0.55 + l * 0.6, 0); L2.f.set(`腳 <b>${fmt(s.F2)} N</b>`); L2.n.at.position.set(0.25, by + 0.75 + ln * 0.5, 0.45); L2.n.set(`壓緊 <b>${fmt(N)} N</b>`); L2.n.on = on; L2.r.at.position.set(-1.95 - Math.min(1.4, T / 126 * 1.4) * 0.3, wy + R2 - 0.35, 0.5); L2.r.set(`摩擦力 <b>${fmt(mu * N)} N</b>`); L2.r.on = fr2.visible;
    lab.put('bk-n', `${fmt(N)} N`); lab.put('bk-t', `${fmt(T, 1)} N·m`); say(s.F2 ? `槓桿把腳力放大 ${fmt(RIM.L / a, 1)} 倍。從 300 rpm 停下來約需 <b>${fmt(w0 * RIM.I / T, 1)} 秒</b>。` : '沒有踩，木塊離開輪緣，輪子一直轉。');
    plot(lab.q('bk-cv2'), { x: [st2.c - 8, st2.c], y: [0, 360], yt: [0, 100, 200, 300], yl: 'rpm', xl: '最近 8 秒', s: [{ p: st2.h, c: '#3b6fd6' }] }); }

  // ==================== 鼓煞 CAD（3–6 步共用） ====================
  let cad = null; const msg = label('載入 CAD 零件…', pt(scene, 0, 0, 0)); msg.on = false; const AX = 0.44;
  // 一組鼓煞：drum 轉動；pose(psi, phi, 來令磨耗後的外半徑)
  function drumBrake(c, par, S, { simple = false, col = C.rot } = {}) { const g = grp(par); g.scale.setScalar(S); const M = (p, n, col) => mesh(c.geometry(n), col, { parent: p }), B = { g, drum: grp(g) };
    const dm = mesh(c.geometry('brake_drum').clone().translate(0, 0, -1.55), col, { parent: B.drum }); B.dm = dm.material = glowMat(col); stripes(B.drum, 0.575, 0.112, 6); B.drum.children.slice(1).forEach(m => m.scale.set(0.28, 0.28, 1));
    B.sh = ['front', 'rear'].map(n => { const q = grp(g); M(q, 'brake_shoe_' + n, C.shoe); q.lin = M(q, 'brake_lining_' + n, C.lin); q.lm = q.lin.material = glowMat(C.lin); return q; }); B.pin = M(g, 'brake_anchor_pin', C.dark); B.cam = grp(g, 0, -AX, 0); M(B.cam, 'brake_cam', C.op); B.arm = grp(B.cam, 0, 0, 0.3); M(B.arm, 'brake_cam_lever', C.op);
    if (!simple) { B.sd = M(g, 'brake_spring_lower', C.spr); B.su = M(g, 'brake_spring_upper', C.spr); }
    B.pose = (psi, phi, R = 0.53) => { B.cam.rotation.z = phi; B.sh.forEach((m, i) => { const r = i ? -psi : psi; m.rotation.z = r; m.position.set(AX * Math.sin(r), AX - AX * Math.cos(r), 0); m.lin.scale.set(R / 0.53, R / 0.53, 0.97); }); if (B.sd) { B.sd.scale.x = (0.24 + 1.44 * Math.sin(psi)) / 0.24; B.su.scale.x = (0.2 + 0.28 * Math.sin(psi)) / 0.2; } };
    B.hub = mesh(rod(0.1, -0.3, 0.02), C.steel, { parent: B.drum }); return B; }
  const G3 = grp(), G4 = grp(), G5 = grp(), G6 = grp(), G7 = grp(); let b3, b4, b5, b6; const PHI = psi => psi * 0.55 / 0.045, TOUCH = 0.02 / AX;

  // ==================== 3 領蹄、從蹄 ====================
  const S3 = 4.1, a3 = { n: [1, -1].map(() => arrow(C.force, G3, 0.075)), f: [1, -1].map(() => arrow('#1971c2', G3, 0.075)), t: turnArrow(G3, 2.72, C.dark, 0.2, 0.42) };
  const L3 = { r: label('', pt(G3, 2.55, 1.3)), l: label('', pt(G3, -3.0, 1.3)), pin: label('錨銷', pt(G3, 0.15, 1.35, 1)), cam: label('S 形凸輪', pt(G3, 0.3, -1.45, 1)), arm: label('凸輪臂', pt(G3, 0.35, -3.3, 1.2)), sp: label('回位彈簧', pt(G3, 0, -0.85, 0.3)) }, st3 = { w: 1, a: 0, psi: 0 };
  function tick3(run) { const lead = s.dir > 0 ? 0 : 1, P = KP * s.F3, T = [0, 1].map(i => P * DR.r * shoe(s.mu3, i === lead)), sum = T[0] + T[1]; st3.w = lerp(st3.w, s.dir * Math.max(0, 1 - sum / 273), Math.min(1, EZ * 0.4)); st3.a += st3.w * run * 3.2;
    if (b3) { b3.drum.rotation.z = st3.a; st3.psi = lerp(st3.psi, s.F3 > 0 ? TOUCH : 0, EZ); b3.pose(st3.psi, PHI(st3.psi)); b3.sh.forEach((q, i) => glow(q.lm, T[i] * Math.abs(st3.w) / 110)); }
    const mx = 2.2, len = t => t > 0 ? 0.55 + Math.min(mx, t / 420 * mx) : 0; [0, 1].forEach(i => { const k = i ? -1 : 1, up = i === lead ? 1 : -1, l = len(T[i]); a3.n[i].set(V(k * 1.15, 0, 0.55), V(k, 0), T[i] > 0 ? 0.5 + Math.min(1.5, T[i] / 420 * 1.5) : 0); a3.f[i].set(V(k * 2.05, -up * l / 2, 0.5), V(0, up), l); });
    a3.t.set(s.dir); a3.t.visible = true; L3.r.set(lead === 0 ? '<b>領蹄</b>' : '從蹄'); L3.l.set(lead === 1 ? '<b>領蹄</b>' : '從蹄'); bars(Math.max(...T), Math.min(...T), 260, v => `${fmt(v)} N·m`);
    const hi = Math.max(...T), lo = Math.min(...T); say(s.F3 ? `推力相同，領蹄的力矩是從蹄的 <b>${fmt(hi / lo, 1)} 倍</b>。${sum >= 273 ? '台架上的鼓已被煞住。' : ''}` : '沒有踩，彈簧把蹄片拉離鼓面。');
    const f = g => Array.from({ length: 56 }, (_, i) => { const m = 0.05 + i * 0.01; return [m, g(m)]; }); plot(lab.q('bk-cv3'), { x: [0, 0.6], y: [0, 6], xt: [0, 0.2, 0.4, 0.6], yt: [0, 2, 4, 6], yl: '制動因數', xl: '摩擦係數', s: [{ p: f(m => shoe(m, true)), c: '#e8590c' }, { p: f(m => shoe(m, false)), c: '#868e96' }, { p: f(m => 2 * m), c: '#1971c2', dash: [5, 4] }], v: s.mu3, dots: [[s.mu3, Math.min(6, shoe(s.mu3, true)), '#e8590c'], [s.mu3, shoe(s.mu3, false), '#868e96']] }); }

  // ==================== 4 間隙與調整 ====================
  const S4 = 4, X4 = -2.3, KG = 0.014, ped4 = grp(G4, 4.0, -4.55, 1.2), rod4 = link(G4, 0.075, C.op), thr4 = link(G4, 0.05, C.steel), nut4 = mesh(rod(0.2, -0.13, 0.13, 6).rotateY(Math.PI / 2), C.force, { parent: G4 }), _n = 0; void _n;
  mesh(bx(0.18, 4.0, 0.22, 0, 2.0, 0), C.op, { parent: ped4 }); const pad4 = mesh(bx(0.16, 0.75, 0.8, -0.1, 4.2, 0), C.op2, { parent: ped4 }); mesh(rod(0.17, -0.3, 0.3), C.dark, { parent: ped4 }); mesh(bx(2.2, 0.14, 1.3, 4.3, -4.85, 1.2), C.dark, { parent: G4 }); const stop4 = mesh(bx(0.26, 0.5, 0.7, 6.35, -1.25, 1.2), C.dark, { parent: G4 }); mesh(bx(0.18, 3.6, 0.3, 6.45, -3.05, 1.2), C.dark, { parent: G4 }); void stop4; const f4 = arrow(C.force, G4);
  const L4 = { g: label('', pt(G4, X4 + 2.55, 0.35, 0.3), 'tq-a'), n: label('調整螺帽', pt(G4, 0, 0, 0)), p: label('', pt(ped4, 0.2, 4.75, 0)), s: label('踩到底', pt(G4, 6.35, -0.8, 1.2)) }, st4 = { a: 0, w: 1, x: 0, latch: 0, heat: 0 };
  lab.drag(ped4, { cursor: 'ew-resize', start: p => { st4.d = [p.x, s.x4]; }, move: p => { s.x4 = clamp(st4.d[1] + (p.x - st4.d[0]) / 1.9, 0, 1); lab.sync(); }, end: () => { s.x4 = 0; lab.sync(); } });
  lab.drag(nut4, { cursor: 'ns-resize', start: p => { st4.n = [p.y, s.adj]; }, move: p => { s.adj = clamp(Math.round((st4.n[1] + (p.y - st4.n[0]) * 5) * 2) / 2, 0, 12); lab.sync(); } });
  const t4 = (x, c) => drumT(clamp((x * GAP.max - GAP.ped * Math.max(0, c)) / GAP.el, 0, 5) * 300);   // 踏板行程（0–1）→ 單側力矩
  function tick4(run) { const c = GAP.c0 + s.wear - s.adj * GAP.turn, need = GAP.ped * Math.max(0, c), x = s.x4, on = x * GAP.max >= need - 0.01 && x > 0; st4.x = lerp(st4.x, x, s.x4 ? Math.max(EZ, 0.5) : EZ); if (s.spr === '1') st4.latch = 0; else if (on) st4.latch = 1; else if (!st4.latch && x) st4.latch = Math.max(st4.latch, 0);
    const T = t4(x, c), drag = !T && (c <= 0.02 || st4.latch), Td = T || (drag ? 14 : 0); st4.w = lerp(st4.w, Math.max(0, 1 - Td / 273), Math.min(1, EZ * 0.4)); st4.a += st4.w * run * 3.2; st4.heat = clamp(st4.heat + run * ((Td ? 0.10 * st4.w * (drag ? 1 : 2.5) : 0) - st4.heat * 0.16), 0, 1);
    const adv = s.adj * GAP.turn, gap0 = (GAP.c0 + s.wear) * KG, d = need ? Math.min(1, st4.x * GAP.max / need) : 1, cv0 = Math.max(0, c), psi = (Math.min(adv, GAP.c0 + s.wear) + cv0 * (st4.latch ? 1 : d)) * KG / AX, dx = 0.7 * (st4.x + s.adj * 12 / GAP.max), phi = Math.asin(clamp(dx / 1.6, 0, 0.9));
    if (b4) { b4.drum.rotation.z = st4.a; b4.pose(psi, phi, DR.R - gap0); b4.sh.forEach(q => glow(q.lm, st4.heat)); for (const m of [b4.sd, b4.su]) m.visible = s.spr === '1'; }
    ped4.rotation.z = -Math.asin(clamp(0.7 * st4.x / 1.3, 0, 1)); const pe = V(4.0 + 0.7 * st4.x, -4.55 + 1.3 * Math.cos(ped4.rotation.z), 1.2), ce = V(X4 + 1.6 * Math.sin(phi), -AX * S4 - 1.6 * Math.cos(phi), 1.2), n = ce.clone().lerp(pe, 0.34); rod4.set(n, pe); thr4.set(ce, n.clone().lerp(pe, 0.02 + s.adj * 0.012)); nut4.position.copy(n); nut4.rotation.x = s.adj * TAU; L4.n.at.position.set(n.x, n.y + 0.42, 1.2);
    const left = cv0 * (st4.latch ? 0 : 1 - d); L4.g.set(`間隙 <b>${fmt(left, 1)} mm</b>`); L4.p.set(T ? `踏板力約 ${fmt(T / drumT(1))} N` : x ? '空行程' : '往右踩'); f4.set(V(1.9 + 1.9 * st4.x, -0.35 - st4.x * 0.4, 1.2), V(1, 0), x ? 0.6 + Math.min(1, T / 500) * 1.1 : 0); lab.put('bk-g', `${fmt(cv0, 2)} mm`); const full = t4(1, c), cap = drumT(300); lab.put('bk-t4', `${fmt(Math.min(full, cap))} N·m`);
    say(c <= 0.02 ? '<b>調得太緊</b>：蹄片一直拖著鼓，沒踩也在發熱。' : st4.latch && !x ? '<b>彈簧斷了</b>：放開踏板，蹄片仍貼著鼓，一路拖磨發熱。' : full < cap * 0.98 ? `<b>踏板先頂到底</b>：要踩 ${fmt(need)} mm 才碰到鼓，剩下的行程不夠用力。旋緊調整螺帽。` : `踏板走 ${fmt(need)} mm 後才開始煞車，全行程 140 mm。`);
    const P = Array.from({ length: 71 }, (_, i) => [i * 2, Math.min(cap, t4(i * 2 / GAP.max, c))]), P0 = Array.from({ length: 71 }, (_, i) => [i * 2, Math.min(cap, t4(i * 2 / GAP.max, GAP.c0))]); plot(lab.q('bk-cv4'), { x: [0, 140], y: [0, 600], xt: [0, 35, 70, 105, 140], yt: [0, 200, 400, 600], yl: '單側力矩 N·m', xl: '踏板行程 mm', area: need > 6 ? [[0, Math.min(140, need), 'rgba(134,142,150,.13)', need > 34 ? '空行程' : '']] : [], s: [{ p: P0, c: '#b8c0ca', dash: [5, 4] }, { p: P, c: '#e8590c' }], dots: [[x * 140, Math.min(cap, T), '#e8590c']] }); }

  // ==================== 5 鼓與碟 ====================
  const XD = 2.75, rot5 = grp(G5, XD, -0.2, 0), face = z => rev([[0.95, z], [2.15, z], [2.15, z + 0.13], [0.95, z + 0.13]]), dm5 = glowMat(C.hot); for (const z of [-0.25, 0.12]) mesh(face(z), C.rot, { parent: rot5 }).material = dm5; mesh(join(Array.from({ length: 30 }, (_, i) => bx(1.1, 0.06, 0.26, 1.56, 0, 0).rotateZ(i / 30 * TAU))), C.rot2, { parent: rot5 }); mesh(rev([[0.25, 0.35], [0.85, 0.35], [0.85, -0.12], [1.0, -0.12], [1.0, -0.02], [0.95, 0.47], [0.25, 0.47]]), C.rot2, { parent: rot5 }); mesh(rod(0.22, -0.6, 0.6), C.steel, { parent: rot5 }); stripes(rot5, 1.1, 0.26, 5);
  // 卡鉗：U 形截面沿切線方向拉伸，從中間剖開（右半切掉），看得到活塞與油
  const cal = grp(G5, XD, -0.2, 0), pr = new THREE.Shape([[-1.0, 1.25], [-0.42, 1.25], [-0.42, 2.27], [0.42, 2.27], [0.42, 1.25], [1.0, 1.25], [1.0, 2.62], [-1.0, 2.62]].map(p => new THREE.Vector2(...p))); mesh(new THREE.ExtrudeGeometry(pr, { depth: 1.9, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.95, 0, 0), C.op, { parent: cal, cut: true });
  const pads5 = [1, -1].map(k => { const g = grp(cal); const lm = mesh(bx(0.87, 0.8, 0.13, -0.415, 1.68, k * 0.33), C.lin, { parent: g }); g.lm = lm.material = glowMat(C.lin); mesh(bx(0.87, 0.86, 0.06, -0.415, 1.68, k * 0.42), C.steel, { parent: g }); mesh(rod(0.32, 0, 0.36).translate(0, 1.68, k > 0 ? 0.45 : -0.81), '#eef1f5', { parent: g }); return g; }); [1, -1].forEach(k => mesh(rod(0.325, 0, 0.12).translate(0, 1.68, k > 0 ? 0.84 : -0.96), C.oil, { parent: cal }));
  const a5 = [1, -1].map(() => arrow(C.force, G5, 0.07)), L5 = { a: label('', pt(G5, -2.7, -2.85, 0.4), 'tq-f'), b: label('', pt(G5, XD, -2.85, 0.4), 'tq-f'), c: label('卡鉗（剖開）', pt(cal, -0.6, 2.95, 0)), p: label('來令片', pt(cal, 0.35, 1.3, 0.6)) }, CUT5 = [new THREE.Plane(V(-1, 0, 0), XD)]; let key5 = '', run5 = null, hold5 = 0; const st5 = { a: 0, k: 0 };
  function heat5() { const k = s.v5 + '|' + s.gap5; if (k === key5) return run5; key5 = k; const E = 0.5 * HT.m * (s.v5 / 3.6) ** 2 * HT.share, end = s.gap5 * HT.N, ts = s.v5 / 3.6 / 6, out = []; let a = HT.amb, b = HT.amb; for (let t = 0; t <= end; t++) { const q = t % s.gap5; out.push([t, a, b]); if (q < ts) { const P = E / Math.ceil(ts); a += P / HT.mc; b += P / HT.mc; } a -= HT.drum * (a - HT.amb) / HT.mc; b -= HT.disc * (b - HT.amb) / HT.mc; } return run5 = { out, end, ts, E, mx: Math.max(...out.map(o => o[1])) }; }
  function tick5(run) { const H = heat5(); if (s.play && !lab.dragging) { if (s.t5 >= H.end) { hold5 += run; if (hold5 > 2) { hold5 = 0; s.t5 = 0; } } else s.t5 = Math.min(H.end, s.t5 + run * H.end / 22); } const [, a, b] = H.out[Math.min(H.out.length - 1, Math.floor(s.t5))], q = s.t5 % s.gap5, br = q < H.ts && s.t5 < H.end, w = br ? 1 - q / H.ts : Math.min(1, (q - H.ts) / (s.gap5 * 0.35)); st5.a -= w * run * 5; st5.k = lerp(st5.k, br ? 1 : 0, EZ); const ca = drumC(muT(a)) / drumC(MU.dry), cb = muT(b) / MU.dry, g = T => (T - 60) / 420;
    rot5.rotation.z = st5.a; if (b5) { b5.drum.rotation.z = st5.a; b5.pose(TOUCH * st5.k, PHI(TOUCH * st5.k)); glow(b5.dm, g(a)); b5.sh.forEach(x => glow(x.lm, g(a))); } glow(dm5, g(b)); pads5.forEach((m, i) => { m.position.z = (i ? -1 : 1) * lerp(0.05, -0.01, st5.k); glow(m.lm, g(b)); }); a5.forEach((m, i) => m.set(V(XD + 0.05, 1.48, (i ? -1 : 1) * 1.9), V(0, 0, i ? 1 : -1), st5.k > 0.3 ? 0.8 : 0));
    L5.a.set(`鼓 <b>${fmt(a)} °C</b>`); L5.b.set(`碟 <b>${fmt(b)} °C</b>`); const T = lab.q('bk-t5'); if (T) { T.value = s.t5 / H.end; lab.put('o-bk-t5', `${fmt(s.t5)} s`); } bars(ca * 100, cb * 100, 100, v => `${fmt(v)}%`);
    say(`第 ${Math.min(HT.N, Math.floor(s.t5 / s.gap5) + 1)} 次煞停，每次每輪吸收 ${fmt(H.E / 1000)} kJ。${ca < 0.98 ? '鼓煞的來令片已過熱，<b>同樣的踏板力，力矩變小</b>。' : '兩者的來令片都還在正常溫度。'}`);
    const ym = Math.max(400, Math.ceil(H.mx / 200) * 200); plot(lab.q('bk-cv5'), { x: [0, H.end], y: [0, ym], xt: [0, 0.25, 0.5, 0.75, 1].map(k => Math.round(H.end * k)), yt: [0, ym / 2, ym], yl: '溫度 °C（虛線：開始衰退）', xl: '時間 s', s: [{ p: [[0, HT.t0], [H.end, HT.t0]], c: '#e8590c', w: 1.2, dash: [4, 4] }, { p: H.out.map(o => [o[0], o[1]]), c: '#c2410c' }, { p: H.out.map(o => [o[0], o[2]]), c: '#1971c2' }], v: s.t5, dots: [[s.t5, a, '#c2410c'], [s.t5, b, '#1971c2']] }); }

  // ==================== 6a 拉桿（曳引機後軸，前方 = +x、右 = +z） ====================
  const ZB = 1.35, ZG = 2.45, ZW = 3.55, YW = -1.26, MG = 0.04, S6 = { L: {}, R: {} }, tyreG = ring(1.35, 1.95, -0.42, 0.42, 48);
  mesh(new THREE.SphereGeometry(0.62, 32, 20).scale(1, 1, 0.85), C.steel, { parent: G6 }); mesh(rod(0.2, 0.4, 2.0).rotateY(Math.PI / 2), C.dark, { parent: G6 });
  for (const [k, z] of [['L', -1], ['R', 1]]) { const q = S6[k]; q.hs = grp(G6); mesh(rod(0.12, Math.min(z * 0.4, z * 2.7), Math.max(z * 0.4, z * 2.7)), C.rot2, { parent: q.hs }); const gear = (p, n) => { const e = gearParts(MG, n, 0.3, 0.1), m = mesh(join([e.rim, e.hub, ...(e.web ? [e.web] : [])]), C.rot, { parent: p }); m.position.z = z * ZG; return m; }; gear(q.hs, 9); q.wh = grp(G6, 0, YW, 0); gear(q.wh, 54); mesh(rod(0.16, Math.min(z * 2.2, z * 3.7), Math.max(z * 2.2, z * 3.7)), C.rot, { parent: q.wh }); mesh(tyreG, C.tyre, { parent: q.wh }).position.z = z * ZW; mesh(ring(0.2, 1.35, -0.06, 0.06, 40), C.steel, { parent: q.wh }).position.z = z * ZW; for (let i = 0; i < 5; i++) { const m = mesh(bx(0.22, 0.22, 0.2, 0.95, 0, 0).rotateZ(i / 5 * TAU), i ? C.dark : '#ffffff', { parent: q.wh }); m.position.z = z * ZW; }
    q.ped = grp(G6, 3.7, -1.75, k === 'L' ? 0.55 : 1.05); mesh(bx(0.12, 2.3, 0.14, 0, 1.15, 0), C.op, { parent: q.ped }); q.pad = mesh(bx(0.12, 0.5, 0.42, 0, 2.3, 0), C.op2, { parent: q.ped }); q.rod = link(G6, 0.055, C.op); q.r2 = link(G6, 0.055, C.op); q.k = 0; q.a = 0; q.f = arrow(C.force, q.ped, 0.06); lab.drag(q.ped, { cursor: 'ew-resize', start: p => { q.d = [p.x, s.side === 'both' || s.side === k ? s.F6 : 0]; if (s.side !== 'both') s.side = k; lab.sync(); }, move: p => { s.F6 = clamp(Math.round(q.d[1] + (p.x - q.d[0]) * 100), 0, 200); lab.sync(); } }); }
  mesh(rod(0.07, -1.9, 1.3), C.dark, { parent: G6 }).position.set(3.7, -1.75, 0); const xs = grp(G6, 1.9, -1.35, 0); mesh(rod(0.07, -1.75, 0.75), C.op, { parent: xs }); for (const z of [-1.65, 0.55]) mesh(bx(0.1, 0.55, 0.1, 0, 0.2, z), C.op, { parent: xs });
  const L6 = [label('左輪', pt(G6, 0, 0.95, -ZW)), label('右輪', pt(G6, 0, 0.95, ZW)), label('煞車鼓', pt(G6, -0.1, 0.85, ZB)), label('差速器', pt(G6, 0, 0.7, 0)), label('最終減速', pt(G6, -0.5, -2.5, ZG)), label('', pt(G6, 3.9, 0.95, 0.55), 'tq-f'), label('', pt(G6, 3.9, 0.95, 1.05), 'tq-f')], st6 = { x: 0, y: 0, th: 0, tr: [] };
  function build6(c) { for (const [k, z] of [['L', -1], ['R', 1]]) { const h = grp(G6, 0, 0, z * ZB); if (z < 0) h.scale.z = 1; S6[k].b = drumBrake(c, h, 1.12, { simple: true }); } }
  function tick6(run, dt) { const act = k => s.F6 > 0 && (s.side === 'both' || s.side === k), kf = Math.max(0, 1 - s.F6 / 150), v0 = 1.2; let vL = act('L') ? kf : 1, vR = act('R') ? kf : 1; if (s.side === 'L') vR = 2 - vL; if (s.side === 'R') vL = 2 - vR; if (!s.F6) vL = vR = 1; const w = { L: vL, R: vR };
    for (const k of ['L', 'R']) { const q = S6[k], on = act(k); q.k = lerp(q.k, on ? s.F6 / 200 : 0, EZ); q.w = lerp(q.w || 0, w[k], EZ * 0.5); q.a -= q.w * run * v0; q.wh.rotation.z = q.a; q.hs.rotation.z = -q.a * FINAL + (k === 'L' ? 0 : 0); const phi = q.k * 0.55; if (q.b) { q.b.drum.rotation.z = q.hs.rotation.z; q.b.pose(Math.min(TOUCH, q.k * 0.2), phi); }
      ped(q, k, phi); q.f.set(V(-1.45, 2.3, 0), V(1, 0), on ? 1.35 : 0); }
    L6[5].set(act('L') ? '左踏板' : '左'); L6[6].set(act('R') ? '右踏板' : '右');
    const T = drumT(s.F6); bars(T, T * FINAL, 2200, v => `${fmt(v)} N·m`); const one = s.side !== 'both', df = Math.abs(vL - vR), R = df > 0.02 ? TRACK / 2 * (vL + vR) / df : Infinity;
    say(!s.F6 ? '沒有踩，直線前進。' : !one ? (kf ? '兩邊同時減速，車子保持直線。' : '兩輪同時煞住，車子直線停下。') : kf ? `${s.side === 'L' ? '左' : '右'}輪變慢，差速器把轉速讓給另一側，以 ${fmt(R, 1)} m 的半徑轉彎。` : `${s.side === 'L' ? '左' : '右'}輪停住，另一側加倍轉動：<b>迴轉半徑只剩 ${fmt(R, 2)} m</b>，約半個輪距。`);
    plan(run, vL * v0, vR * v0, R); void dt; }
  const _c = V(0, 0), camEnd = (q, k, phi) => q.b ? q.b.arm.localToWorld(_c.set(0, -0.4, 0)).clone() : V(0, -0.94, k === 'L' ? -ZB : ZB);
  function ped(q, k, phi) { const dx = 0.45 * Math.sin(phi); q.ped.rotation.z = -Math.asin(dx / 0.8) * 0.8; const pe = V(3.7 + dx, -1.75 + 0.78, k === 'L' ? 0.55 : 1.05); if (q.b) q.b.g.updateWorldMatrix(true, true); const ce = camEnd(q, k, phi); if (k === 'R') { q.rod.set(ce, pe); q.r2.visible = false; } else { xs.rotation.z = -Math.asin(dx / 0.42) * 0.9; const a = V(1.9 + dx, -0.93, 0.55), b = V(1.9 + dx, -0.93, -1.65); q.rod.set(a, pe); q.r2.set(ce, b); } }
  // 俯視路線圖（前方朝上，1 格 1 m）
  function plan(run, vL, vR) { const S = st6, om = (vL - vR) / TRACK, v = (vL + vR) / 2; S.th += om * run; S.x += Math.sin(S.th) * v * run; S.y += Math.cos(S.th) * v * run; S.t = (S.t || 0) + run; if (run) S.tr.push([S.x, S.y, S.th]); if (S.tr.length > 260) S.tr.shift();
    const cvs = lab.q('bk-cv6'); if (!cvs || !cvs.clientWidth) return; const r = Math.min(devicePixelRatio, 2), W = cvs.clientWidth, H = cvs.clientHeight, g = cvs.getContext('2d'); if (cvs.width !== Math.round(W * r)) { cvs.width = Math.round(W * r); cvs.height = Math.round(H * r); } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue('--' + n).trim(), K = 25; S.cx = lerp(S.cx ?? S.x, S.x, 0.06); S.cy = lerp(S.cy ?? S.y, S.y, 0.06); const P = (x, y) => [W / 2 + (x - S.cx) * K, H / 2 - (y - S.cy) * K];
    g.strokeStyle = col('line'); g.lineWidth = 1; for (let i = Math.floor(S.cx - W / K); i < S.cx + W / K; i++) { const [x] = P(i, 0); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let i = Math.floor(S.cy - H / K); i < S.cy + H / K; i++) { const [, y] = P(0, i); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (const [k, c] of [[-1, '#9aa5b1'], [1, '#9aa5b1']]) { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); S.tr.forEach(([x, y, th], i) => g[i ? 'lineTo' : 'moveTo'](...P(x + Math.cos(th) * k * TRACK / 2, y - Math.sin(th) * k * TRACK / 2))); g.stroke(); }
    g.save(); g.translate(...P(S.x, S.y)); g.rotate(S.th); const rc = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect((x - w / 2) * K, (-y - h / 2) * K, w * K, h * K); }; rc(0, 0.85, 0.55, 2.5, C.body); rc(0, -0.05, 1.7, 0.16, C.dark); rc(0, 1.95, 1.3, 0.12, C.dark); for (const k of [-1, 1]) { rc(k * TRACK / 2, 0, 0.32, 1.3, (k < 0 ? vL : vR) < 0.05 ? C.force : '#39424e'); rc(k * 0.66, 1.95, 0.2, 0.7, '#39424e'); } g.restore(); g.fillStyle = col('muted'); g.font = '11px "IBM Plex Mono", "Noto Sans TC", monospace'; g.fillText('俯視；一格 1 m；橘輪 = 煞住', 6, H - 8); }

  // ==================== 6b 油壓（汽車） ====================
  const PM = 0.02, oilM = glowMat(C.oil), O = (g, p = G7) => { const m = mesh(g, C.oil, { parent: p }); m.material = oilM; return m; }, xr = (r, a, b, n) => rod(r, a, b, n).rotateY(Math.PI / 2);
  const ped7 = grp(G7, -4.5, 2.2, 0); mesh(bx(0.2, 3.75, 0.24, 0, -1.8, 0), C.op, { parent: ped7 }); mesh(bx(0.18, 0.7, 0.8, -0.12, -3.6, 0), C.op2, { parent: ped7 }); mesh(rod(0.18, -0.35, 0.35), C.dark, { parent: ped7 }); mesh(bx(1.0, 0.16, 1.2, -4.5, 2.5, 0), C.dark, { parent: G7 }); const f7 = arrow(C.force, G7), pr7 = link(G7, 0.07, C.op);
  const bore = HY.dm / 2 * PM * 1.25; mesh(rev([[bore, 0], [bore + 0.22, 0], [bore + 0.22, 2.2], [0.05, 2.2], [0.05, 2.0], [bore, 2.0]], 48).rotateY(Math.PI / 2).translate(-3.5, 1.4, 0), C.steel, { parent: G7, cut: true }); const pis7 = grp(G7, 0, 1.4, 0); mesh(xr(bore * 0.97, 0, 0.3), C.op, { parent: pis7 }); const oil7 = O(xr(bore * 0.94, 0, 1)); mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.55, 28).translate(-2.7, 2.2, 0), C.oil, { parent: G7, op: 0.45, line: true });
  const W7 = [[1.35, 'f'], [4.25, 'r']].map(([x, n]) => { const g = grp(G7, x, -1.15, 0), d = grp(g); mesh(rev([[0.3, -0.13], [1.75, -0.13], [1.75, 0.13], [0.3, 0.13]]).rotateY(Math.PI / 2), C.rot, { parent: d }); mesh(xr(0.3, -0.5, 0.5), C.rot2, { parent: d }); for (let i = 0; i < 4; i++) { const m = mesh(new THREE.SphereGeometry(0.08, 12, 8), '#ffffff', { parent: d }); m.position.set(0, Math.cos(i / 4 * TAU) * 1.72, Math.sin(i / 4 * TAU) * 1.72); }
    const sh = new THREE.Shape([[-1.1, 0.6], [-0.5, 0.6], [-0.5, 1.95], [0.5, 1.95], [0.5, 0.6], [1.1, 0.6], [1.1, 2.3], [-1.1, 2.3]].map(p => new THREE.Vector2(...p))); mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.75), C.op, { parent: g, cut: true }); const pd = [1, -1].map(k => { const q = grp(g); mesh(bx(0.16, 0.95, 1.3, k * 0.24, 1.2, 0), C.lin, { parent: q }); mesh(bx(0.07, 1.0, 1.3, k * 0.35, 1.2, 0), C.steel, { parent: q }); q.p = mesh(xr(1, k > 0 ? 0.385 : -0.72, k > 0 ? 0.72 : -0.385, 36), '#eef1f5', { parent: q }); q.p.position.y = 1.2; q.o = mesh(xr(1, k > 0 ? 0.72 : -0.99, k > 0 ? 0.99 : -0.72, 36), C.oil, { parent: g }); q.o.material = oilM; q.o.position.y = 1.2; return q; });
    const ar = [1, -1].map(() => arrow(C.force, g, 0.07)); return { g, d, pd, ar, n, l: label('', pt(g, 0, 2.7, 0), 'tq-f') }; });
  // 油管：主缸 → 前卡鉗 → 後卡鉗，並接到每側油室
  const pipe = P => O(tube(P.map(p => V(...p)), 0.065)); pipe([[-1.35, 1.4, 0], [-0.7, 1.4, 0], [-0.55, 1.8, 0], [-0.55, 2.75, -0.4], [-0.3, 2.95, -0.4], [6.0, 2.95, -0.4], [6.25, 2.75, -0.3], [6.25, 0.4, -0.1], [6.0, 0.05, 0], [5.3, 0.05, 0]]); for (const x of [0.0, 2.9]) pipe([[x, 2.95, -0.4], [x, 0.3, -0.2], [x + 0.12, 0.08, -0.05], [x + 0.36, 0.05, 0]]); pipe([[2.65, 2.95, -0.4], [2.65, 0.3, -0.2], [2.6, 0.08, -0.05], [2.38, 0.05, 0]]);
  label('主缸', pt(G7, -2.6, 0.85, 0.3)); label('儲油杯', pt(G7, -2.7, 2.75, 0)); label('前輪', pt(W7[0].g, 0, -2.0, 0)); label('後輪', pt(W7[1].g, 0, -2.0, 0)); const L7 = label('', pt(G7, -1.9, 3.2, 0), 'tq-f'), CUT7 = [new THREE.Plane(V(0, 0, -1), 0)], st7 = { k: 0, a: 0, w: 1 };
  lab.drag(ped7, { cursor: 'ew-resize', start: p => { st7.d = [p.x, s.F7]; }, move: p => { s.F7 = clamp(Math.round((st7.d[1] + (p.x - st7.d[0]) * 350) / 10) * 10, 0, 600); lab.sync(); } });
  function tick7(run) { const Am = Math.PI / 4 * HY.dm ** 2, p = s.F7 * HY.ped / Am * 1e6, Ap = d => 2 * Math.PI / 4 * d * d / 1e6, N = { f: p * Ap(s.dp), r: p * Ap(HY.dr) }; st7.k = lerp(st7.k, s.F7 ? 0.35 + s.F7 / 600 * 0.65 : 0, EZ); st7.w = lerp(st7.w, Math.max(0, 1 - s.F7 / 300), EZ * 0.4); st7.a += st7.w * run * 3; const dx = st7.k * 0.42 * (0.7 + s.dp / 48 * 0.3);
    ped7.rotation.z = Math.asin(clamp(dx / 0.8, 0, 0.9)) * 0.55; pis7.position.x = -3.42 + dx; pr7.set(V(-4.5 + 0.8 * Math.sin(ped7.rotation.z), 1.4, 0), V(-3.42 + dx, 1.4, 0)); oil7.position.set(-3.12 + dx, 1.4, 0); oil7.scale.x = 1.62 - dx; const fx = -4.5 + 3.6 * Math.sin(ped7.rotation.z), l = s.F7 ? 0.5 + s.F7 / 600 * 1.1 : 0; f7.set(V(fx - 0.25 - l, -1.35, 0), V(1, 0), l);
    oilM.color.set(C.oil).lerp(new THREE.Color('#f0661c'), s.F7 / 600); for (const w of W7) { const d = w.n === 'f' ? s.dp : HY.dr, r = d / 2 * PM; w.d.rotation.x = st7.a; w.pd.forEach((q, i) => { q.position.x = (i ? -1 : 1) * lerp(0.05, -0.03, Math.min(1, st7.k * 3)); for (const m of [q.p, q.o]) { m.scale.y = m.scale.z = r; } }); w.ar.forEach((m, i) => m.set(V((i ? -1 : 1) * (0.92 + Math.min(1, N[w.n] / 25000) * 0.5), 1.2, 0.85), V(i ? 1 : -1, 0), N[w.n] ? 0.5 + Math.min(1, N[w.n] / 25000) * 0.5 : 0)); w.l.set(`${w.n === 'f' ? '前' : '後'} <b>${fmt(N[w.n] / 1000, 1)} kN</b>`); }
    L7.set(`油壓 <b>${fmt(p / 1e5, 1)} bar</b>`); lab.put('bk-p', `${fmt(p / 1e5, 1)} bar`); lab.put('bk-n7', `${fmt(N.f / 1000, 1)} kN`); say(s.F7 ? `腳力 ${fmt(s.F7)} N，經踏板與活塞面積放大成 ${fmt(N.f / 1000, 1)} kN，約 <b>${fmt(N.f / s.F7)} 倍</b>。前輪每側兩個活塞，3D 只畫一個。` : '沒有踩，管路沒有壓力，來令片稍微離開碟盤。'); }
  function body6() { const b = lab.q('bk-b6'); if (!b) return; b.innerHTML = B6[s.way](); const r = s.way === 'rod'; G6.visible = r; G7.visible = !r; lab.setCut(r ? [] : CUT7); floor(r ? 0.6 : 0.6, r ? 9 : 13, r ? -3.25 : -3.4, r ? 9 : 4.5); Object.assign(st6, { x: 0, y: 0, th: 0, tr: [], cx: undefined, cy: undefined });
    const nN = v => `${fmt(v)} N`; lab.bindSeg('bk-side', () => s.side, v => { s.side = v; Object.assign(st6, { tr: [] }); }); lab.bind('bk-f6', () => s.F6, nN, v => { s.F6 = v; }); lab.bind('bk-f7', () => s.F7, nN, v => { s.F7 = v; }); lab.bind('bk-dp', () => s.dp, v => `${fmt(v)} mm`, v => { s.dp = v; }); lab.frame(); }

  // ==================== 共用 ====================
  function buildCad(c) { b3 = drumBrake(c, G3, S3); lab.drag(b3.arm, { cursor: 'ew-resize', start: p => { st3.d = [p.x, s.F3]; }, move: p => { s.F3 = clamp(Math.round(st3.d[1] + (p.x - st3.d[0]) * 120), 0, 200); lab.sync(); } }); b4 = drumBrake(c, grp(G4, X4), S4); b5 = drumBrake(c, grp(G5, -2.7, -0.2), 3.6, { col: C.hot }); build6(c); cad = c; }
  function shot(k) { return [{ c: [0.4, 0.1, 0], w: 12.2, h: 7.4, dir: [0.3, 0.26, 1] }, { c: [0.45, 0.1, 0], w: 8.6, h: 7.2, dir: [0.35, 0.2, 1] }, { c: [0, -0.6, 0], w: 7.6, h: 7.5, dir: [0.28, 0.12, 1] }, { c: [0.9, -1.15, 0], w: 12.2, h: 8.4, dir: [0.2, 0.12, 1] }, { c: [0.1, -0.1, 0], w: 11.2, h: 7, dir: [0.62, 0.26, 1] }, s.way === 'rod' ? { c: [1.0, -0.9, 0.1], w: 10.4, h: 6.4, dir: [-1, 0.75, 0.42] } : { c: [0.55, 0.0, 0], w: 12.6, h: 7.2, dir: [0.22, 0.2, 1] }][k]; }
  function enter(k) { [G1, G2, G3, G4, G5].forEach((g, i) => { g.visible = i === k; }); G6.visible = G7.visible = false; lab.setCut(k === 4 ? CUT5 : []);
    if (k >= 2 && !cad && !msg.on) { msg.on = true; loadMisc().then(c => { buildCad(c); msg.on = false; lab.dirty(); }).catch(e => { console.error('brake CAD', e); msg.set('零件模型讀取失敗，請重新整理。'); }); }
    const nN = v => `${fmt(v)} N`;
    if (k === 0) { const re = () => { if (st1.t >= s.v / 3.6 / DEC) { st1.t = -ta(); st1.hold = 0; } }, veh = () => { tr1.visible = s.vh === 'tr'; cr1.visible = s.vh === 'car'; tk1.forEach((l, i) => l.set(`${fmt((i + 1) * TK * vh().mpu)} m`)); }; veh(); lab.bindSeg('bk-vh', () => s.vh, v => { if (v === s.vh) return; s.vh = v; s.v = vh().v[2]; s.m = vh().m[2]; for (const [id, r] of [['bk-v', vh().v], ['bk-m', vh().m]]) { const e = lab.q(id); e.min = r[0]; e.max = r[1]; } st1.t = -ta(); st1.hold = 0; veh(); lab.sync(); }); lab.bind('bk-v', () => s.v, v => `${fmt(v)} km/h`, v => { s.v = v; re(); }); lab.bind('bk-m', () => s.m, v => `${fmt(v)} kg`, v => { s.m = v; }); floor(0, 13, YR - 0.15, 3); }
    if (k === 1) { lab.bind('bk-f', () => s.F2, nN, v => { s.F2 = v; }); lab.bind('bk-a', () => s.a, v => `${fmt(v)} cm`, v => { s.a = v; }); lab.bindSeg('bk-mu', () => s.mu2, v => { s.mu2 = v; }); floor(0.2, 9, -3.08); }
    if (k === 2) { lab.bind('bk-f3', () => s.F3, nN, v => { s.F3 = v; }); lab.bindSeg('bk-dir', () => s.dir, v => { s.dir = +v; }); lab.bind('bk-mu3', () => s.mu3, v => fmt(v, 2), v => { s.mu3 = v; }); floor(0, 7, -3.9); }
    if (k === 3) { s.x4 = 0; lab.bind('bk-x4', () => s.x4, v => `${fmt(v * GAP.max)} mm`, v => { s.x4 = v; }); lab.bind('bk-w', () => s.wear, v => `${fmt(v, 2)} mm`, v => { s.wear = v; }); lab.bind('bk-adj', () => s.adj, v => `旋緊 ${fmt(v, 1)} 圈`, v => { s.adj = v; }); lab.bindSeg('bk-spr', () => s.spr, v => { s.spr = v; }); floor(1, 12, -4.95); }
    if (k === 4) { s.t5 = 0; hold5 = 0; lab.bind('bk-v5', () => s.v5, v => `${fmt(v)} km/h`, v => { s.v5 = v; s.t5 = Math.min(s.t5, heat5().end); }); lab.bind('bk-g5', () => s.gap5, v => `${fmt(v)} s`, v => { const f = s.t5 / heat5().end; s.gap5 = v; s.t5 = f * heat5().end; }); const T = lab.q('bk-t5'); T.addEventListener('input', () => { s.t5 = +T.value * heat5().end; s.play = false; syncBar(); lab.dirty(); }); floor(0, 12, -3.1); }
    if (k === 5) { lab.bindSeg('bk-way', () => s.way, v => { s.way = v; body6(); }); body6(); } syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  let last = '', settle = 0;
  function tick(dt) { EZ = 1 - Math.exp(-12 * Math.max(dt, 0.012)); const k = lab.step, run = s.play ? dt : 0; [tick1, tick2, tick3, tick4, tick5, s.way === 'rod' ? tick6 : tick7][k](run, dt); const sig = JSON.stringify(s) + [cad ? 1 : 0, st1.t, st1.hold > 0, st2.a, st2.c, st3.a, st4.a, st5.a, S6.L.a, S6.R.a, st7.a].join(); if (sig !== last) { last = sig; settle = 40; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.BRAKE_LAB = { s, lab, st1, st2, st3, st4, st5, shoe, drumT, get cad() { return cad; } };   // 測試用
}
void G9; void RW;
