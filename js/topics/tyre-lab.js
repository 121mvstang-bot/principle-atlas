// 原理圖鑑｜輪胎（第 2 層元件頁，#tyre、data-goto="tyre:步驟"）
// 1 接地面積與胎壓 → 2 構造：斜交胎與輻射胎 → 3 胎紋推土與滑轉率 → 4 下陷與滾動阻力 → 5 曳引機胎與汽車胎。配重與輪距的模型在 ballast-model.js（給曳引機 6.1、6.2 用）
// 顏色：深灰 = 橡膠、淺灰 = 輪圈、橘 = 力、藍 = 土壤或路面的反力、褐 = 土。車輪的軸沿 z（朝讀者），前進方向 = 右（+x）。
// 長度以公尺計算，畫面放大 U 倍。胎的尺寸、土壤數值與曳引機頁 6.1（tr-trf.js、tractor-lab.js 的 SOIL）相同。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1500';
import * as G from './part-geo.js?v=1500';
import { tyreKit, U, C, TR, CR, STEEL_L, patch, sink, roll } from './tyre-model.js?v=1500';
import { NOW, bo, pt as P, take, todo, tracker, why } from './explain.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';

const TAU = Math.PI * 2, D = Math.PI / 180, G9 = 9.81, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const GRIP = {                                                     // 最大牽引係數、曲線斜率、滾動阻力係數；耕地與濕泥的人字紋和曳引機 6.1 相同，其餘估計值
  lug: { road: [0.75, 20, 0.02], till: [0.65, 12, 0.08], mud: [0.4, 8, 0.15] }, car: { road: [0.9, 20, 0.015], till: [0.35, 12, 0.1], mud: [0.15, 8, 0.2] } };
const grip = (tr, g, x) => { const [m, k] = GRIP[tr][g]; return g === 'road' ? m * Math.max(0, 1.12 * (1 - Math.exp(-k * x)) - 0.35 * x) : m * (1 - Math.exp(-k * x)); };   // 鋪面：有峰值；土壤：趨近上限
const effi = (tr, g, x) => { const f = grip(tr, g, x); return f > 0 ? Math.max(0, f - GRIP[tr][g][2]) * (1 - x) / f : 0; };
const best = (tr, g) => { let b = 0, v = 0; for (let i = 1; i <= 50; i++) { const e = effi(tr, g, i / 100); if (e > v) { v = e; b = i; } } return b; };
const s = { wh: 'tyre', kg: 460, p: 1, type: 'bias', part: 1, g3: 'till', tr: 'lug', slip: 12, g4: 'till', p4: 1, kg4: 460, g6: 'road', play: true };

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
  car: A('https://en.wikipedia.org/wiki/Toyota_AE86', 'Wikipedia：Toyota AE86') + '；輪胎 185/60R14 是推測，胎壓與輪荷重為估計值',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const cmp = (...a) => `<div class="cl-cmp">${a.map(([id, l, c]) => `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>`).join('')}</div>`;
const PARTS = [
  ['內胎', 'inner tube', '有氣嘴的橡膠氣囊，把空氣封住。車重由空氣撐住。沒有內胎的輪胎改在內壁貼一層氣密橡膠。'],
  ['簾布層', 'carcass ply', '包著橡膠的纖維布，承受空氣往外撐的拉力。排列方向決定它是斜交胎或輻射胎。'],
  ['胎圈', 'bead', '兩圈鋼絲，把簾布層收在輪圈邊上，不讓輪胎滑出來。'],
  ['帶束層', 'belt', '胎面底下一圈繞的硬帶，把胎面拉平。只有輻射胎有。'],
  ['胎面', 'tread', '最外層的厚橡膠與花紋，負責抓地與耐磨。'],
  ['輪圈', 'rim', '鋼製，讓胎圈坐在上面，中央再接到輪轂。'],
];

const STEPS = [
  { s: '接地', t: '接地面積與胎壓', src: [SRC.kv, SRC.size, SRC.own, SRC.wong],
    html: () => `${take('充氣胎的接地壓力大約等於胎壓。荷重增加，輪胎壓扁，接地面積跟著變大。')}
      <p>${P('t1', '後輪', '#5c6570')}承受上方${P('ld1', '紅球', C.force)}代表的荷重。旁邊藍色的${P('pm1', '接地印痕', C.print)}（contact patch）是輪胎貼著地面的範圍，箭頭是地面撐住輪胎的壓力。</p>
      ${todo([{ do: '荷重拉到 1,000 kg', see: '面積從 451 增加到 981 cm²，壓力仍是 1 bar。' }, { do: '胎壓拉到 2 bar', see: '面積減成一半，壓力加倍。' }, { do: '車輪切到「鋼輪」', see: '鋼輪不變形，接觸面是一條細線，壓力 31 bar。' }])}<p id="ty-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('ty-wh', '車輪', [['steel', '鋼輪'], ['tyre', '充氣胎']]) + ctl('ty-kg', '一輪的荷重', 200, 1000, 10) + ctl('ty-p', '胎壓', 0.8, 3, 0.1))}
      ${res([['ty-a', '接地面積'], ['ty-q', '平均接地壓力']])}
      ${why('下田前為什麼要降低胎壓', `<p>車重由輪胎裡的空氣撐住，輪胎會壓扁到面積乘上<a href="#pressure" data-goto="pressure:0">壓力</a>等於荷重為止。胎壓降低，面積變大，每平方公分的土受到的壓力變小，土壤比較不會被壓實（soil compaction），作物的根才長得下去。</p>`)}`,
    adv: { has: '進階：公式、簡化的地方', html: () => `<div class="fx"><span class="main">A = W ÷ p</span></div>${gloss([['A', '接地面積（contact area，m²）。'], ['W', '一輪的荷重（wheel load，N）；預設 460 kg，為曳引機一個後輪分到的重量（估計值）。'], ['p', '胎壓（inflation pressure，Pa；1 bar = 100,000 Pa）。']])}<p class="small">胎體本身有硬度，也撐住一部分重量，所以實際接地壓力比胎壓略高。人字紋胎在硬路面只有胎紋碰地，真正接觸的面積更小。鋼輪的接觸長度取 1 cm（估計值）。</p>` } },
  { s: '構造', t: '斜交胎與輻射胎', src: [SRC.size, '各層厚度已放大，簾線數量與角度為示意', SRC.goer],
    html: () => `${take('撐住高壓空氣的是橡膠裡的簾布層。簾線的方向決定輪胎的性質。')}
      <p>${P('tube', '內胎', C.tube)}封住空氣，${P('ply', '簾布層', C.ply)}（carcass ply）承受往外撐的拉力。${P('bead', '胎圈', C.bead)}的鋼絲把簾布固定在${P('rim', '輪圈', C.rim)}上，${P('tread', '胎面', C.lug)}負責抓地和耐磨。</p>
      ${todo([{ do: '簾布排列切到「輻射胎」', see: '簾線和胎圈垂直，外面多兩層帶束層。印痕從 19 變成 22 cm。' }, { do: '依序按 1 到 6', see: '3D 會標出那一層，下面說明它的功用。' }])}<p id="ty-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('ty-type', '簾布排列', [['bias', '斜交胎'], ['radial', '輻射胎']]))}
      <div class="cl-parts" id="ty-parts">${PARTS.map((p, i) => `<button type="button" data-p="${i}"><span>${i + 1}</span>${p[0]}</button>`).join('')}</div>
      <p class="cl-desc" id="ty-desc"></p>
      ${cv('ty-cv2', '兩種輪胎的接地印痕')}
      ${why('輻射胎的印痕為什麼比較長', `<p>斜交胎的簾布互相交叉，胎側彎曲時，胎面也被拉著收縮。輻射胎（radial tyre）的胎側和胎面分開變形，胎側軟，帶束層把胎面拉平，所以貼地的長度增加，壓力也平均。斜交胎的胎側硬，價格低，比較耐刺。</p>`)}`,
    adv: { has: '進階：規格代號', html: () => `<p class="small">斜交胎的英文是 bias-ply tyre。12.4-28：胎寬 12.4 吋、輪圈 28 吋，中間的「-」表示斜交胎。同尺寸的輻射胎寫成 12.4R28 或 320/85R28，R 表示輻射（radial），85 是胎高佔胎寬的百分比。</p><p class="small">相同荷重與胎壓下，輻射胎的印痕較長，面積約大一到兩成（估計值），圖中取 15%。</p>` } },
  { s: '抓地', t: '胎紋推土與滑轉率', src: [SRC.own, SRC.wong, SRC.asabe],
    html: () => `${take('在鬆土上，胎紋要先把土往後擠緊，才有拉力，所以輪子一定會多轉一點。')}
      <p>插進土裡的${P('push', '胎紋', C.force)}（tread lug）往後推土，反作用力讓車子前進。輪子多轉的比例叫滑轉率（slip）。${P('fl', '旗子', C.force)}插在地上，顯示車子實際走的距離。</p>
      ${todo([{ do: '滑轉率拉到 40%', see: '淨拉力 1.9 → 2.5 kN，效率 74 → 53%。' }, { do: '地面切到「濕泥」', see: '同樣的滑轉率，淨拉力只剩 1.1 kN。' }, { do: '胎紋切到「公路花紋」', see: '細溝推不動泥，沒有多餘的拉力。' }])}<p id="ty-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('ty-g3', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]) + seg('ty-tr', '胎紋', [['lug', '人字紋'], ['car', '公路花紋']]) + ctl('ty-s', '滑轉率', 0, 50, 1))}
      ${res([['ty-f', '淨拉力'], ['ty-e', '牽引效率']])}
      ${cv('ty-cv3', '牽引係數與效率隨滑轉率變化')}${key([['#e8590c', '牽引係數'], ['#2f8f6c', '牽引效率']])}
      ${why('滑轉率高，效率為什麼下降', `<p>土被擠緊以後，拉力接近土壤強度的上限，再多滑也增加有限。滑轉率 40% 時，車子只走了輪子轉動距離的六成，其他的動力都用在挖土。硬路面則靠<a href="#friction" data-goto="friction:0">摩擦</a>。</p>`)}`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">F = μ N (1 − e<sup>−k s</sup>) − c<sub>rr</sub> N</span></div>${gloss([['s', '滑轉率（slip）= 1 − 車速 ÷ 輪周速度。'], ['μ, k', '最大牽引係數與曲線斜率：耕地 0.65、12；濕泥 0.4、8（估計值，與曳引機 6.1 相同）。'], ['N', '輪荷重（N）：460 kg，約 4.5 kN。'], ['c<sub>rr</sub>', '滾動阻力係數（rolling resistance coefficient）：下一步說明。'], ['牽引效率', '淨拉力 × 車速 ÷ 輪子輸出的功率（tractive efficiency）。']])}<p class="small">這裡只算一個後輪。整台曳引機還要推著前輪走，效率較低，最佳滑轉率約 12%（曳引機 6.1）。</p><p class="small">土壤的剪切強度 = 黏聚力 + 壓力 × tan(內摩擦角)。黏土靠黏聚力，胎越寬越好；砂土靠壓力，車越重越好。鋪面的曲線在一成多有峰值，超過後橡膠整片滑動，摩擦下降（估計曲線）。</p>` } },
  { s: '下陷', t: '下陷與滾動阻力', src: [SRC.own, SRC.wong, SRC.asabe],
    html: () => `${take('輪胎陷進土裡，前方就一直有一段坡要爬，這是軟地上阻力大的原因。')}
      <p>${P('t4', '輪胎', '#5c6570')}經過後留下車轍（rut），深度就是下陷量。${P('ar4', '往後的箭頭', C.force)}是<a href="#friction" data-goto="friction:3">滾動阻力</a>（rolling resistance）。</p>
      ${todo([{ do: '胎壓拉到 3 bar', see: '車轍 3.0 → 4.2 cm，阻力 349 → 504 N。' }, { do: '地面切到「鋪面」', see: '沒有下陷，阻力只剩 39 N。' }, { do: '胎壓拉回 0.8 bar', see: '在鋪面上，低胎壓的阻力反而比較大，76 N。' }])}<p id="ty-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('ty-g4', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]) + ctl('ty-p4', '胎壓', 0.8, 3, 0.1) + ctl('ty-kg4', '一輪的荷重', 200, 1000, 10))}
      ${res([['ty-z', '下陷深度'], ['ty-r', '滾動阻力']])}
      ${cv('ty-cv4', '滾動阻力係數隨胎壓變化')}${key([['#868e96', '鋪面'], ['#a8683a', '耕地'], ['#5a4030', '濕泥']])}
      ${why('胎壓在田裡和路上為什麼相反', `<p>鬆土上，低胎壓的印痕長，壓力小，陷得淺，坡就低。鋪面上沒有坡，阻力來自輪胎反覆變形，胎壓低，變形大，發熱也多。所以下田放低，上路前打回去。</p>`)}`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">q = k z<sup>n</sup>　　c<sub>rr</sub> = c<sub>0</sub> ÷ √p + z ÷ [(n + 1) L]</span></div>${gloss([['z', '下陷深度（sinkage，m）；460 kg、1 bar 時取耕地 3 cm、濕泥 8 cm（估計值，與曳引機 6.1 相同）。'], ['q, k', '輪胎對土的平均壓力（Pa）、土的承載係數。'], ['p', '胎壓（bar）。'], ['n', '下陷指數（sinkage exponent）：耕地 0.54、濕泥 0.43，調到和曳引機 6.1 的阻力係數一致（估計值）。'], ['L', '接地長度（m）：壓平的一段，加上前方貼著斜坡的弧。'], ['c<sub>0</sub>', '輪胎反覆變形的阻力（遲滯，hysteresis），取 0.015（估計值）。']])}<p class="small">第二項是把土壓出車轍所做的功，除以荷重與前進距離。</p>` } },
  { s: '比較', t: '曳引機胎與汽車胎', src: [SRC.size, SRC.car, SRC.own],
    html: () => `${take('鋪面上汽車胎抓地較好，鬆土和濕泥上是人字紋胎較好。')}
      <p>左邊是${P('t6a', '曳引機後胎', '#5c6570')}，右邊是${P('t6b', '汽車胎', '#5c6570')}，依相同比例畫。人字紋高 35 mm，泥土會自己掉出來。汽車胎的溝很細，用來排水。</p>
      ${todo([{ do: '地面切到「濕泥」', see: '曳引機胎的牽引係數 0.40，汽車胎 0.15。汽車胎陷得比較深。' }, { do: '按住任一顆輪胎，往下拖', see: '荷重增加，輪胎再往下陷，放手就回來。' }, { do: '地面切回「鋪面」', see: '汽車胎 0.90，曳引機胎 0.75，兩者都不下陷。' }])}<p id="ty-say" class="ex-now" aria-live="polite"></p>
      ${box(seg('ty-g6', '地面', [['road', '鋪面'], ['till', '耕地'], ['mud', '濕泥']]))}
      ${cmp(['ty-c1', '曳引機抓地', '#e8590c'], ['ty-c2', '汽車抓地', '#1971c2'], ['ty-d1', '曳引機下陷', '#e8590c'], ['ty-d2', '汽車下陷', '#1971c2'])}
      ${why('花紋為什麼不能通用', `<p>鋪面靠橡膠接觸的面積，汽車胎幾乎整片貼地，人字紋只有胎紋頂面接觸，受力時還會彎曲、磨耗。鬆土靠胎紋推土，汽車胎的細溝很快被泥填滿，就像光滑的輪胎。</p>`)}`,
    adv: { has: '規格比較、人字紋不適合高速的原因', html: () => `<table class="ty-tab"><tr><th></th><td><b>曳引機 12.4-28</b></td><td><b>汽車 185/60R14</b></td></tr><tr><th>外徑</th><td>1,245 mm</td><td>578 mm</td></tr><tr><th>胎壓</th><td>約 1 bar</td><td>約 1.9 bar（估計值）</td></tr><tr><th>接地面積</th><td id="ty-t1"></td><td id="ty-t2"></td></tr><tr><th>花紋</th><td>高約 35 mm 的人字紋，泥土會自己掉出來</td><td>細溝排水，接觸面大</td></tr></table><p class="small">抓地是可用的最大牽引係數（估計值）。</p><p class="small">這兩輛車的數字：${go('machinery', 18, '曳引機 6.1')}、${go('car', 4.5, '汽車 4.5')}。</p><p class="small">人字紋在鋪面上只有一小部分橡膠碰地，胎紋受力會彎曲、磨得快，也有噪音與振動。厚橡膠反覆變形產生的熱不易散出，所以農用胎有較低的速限。</p><p class="small">汽車胎壓高、面積小，在鬆土上陷得深，細溝又很快被泥填滿，等於光滑的輪胎。</p>` } },
];
const $c = document.getElementById('tycanvas'); if ($c) firstVisit('tyre', init);

function init() {
  const lab = createLab({ view: 'tyre', canvas: 'tycanvas', info: 'tyinfo', eyebrow: '元件 · 底盤', title: '輪胎', concept: 'tyre', steps: STEPS, enter, tick, shot,
    parts: { t1: () => s.wh === 'steel' ? [w1] : [t1.g], ld1: () => [hd1, ld1], pm1: () => [pm1, ...ar1], tube: () => m2.tube, ply: () => s.type === 'bias' ? m2.plyB : m2.plyR, bead: () => m2.bead, rim: () => m2.rim, tread: () => m2.tread, push: () => s.tr === 'lug' && s.g3 !== 'road' ? [push] : [t3[s.tr].g], fl: () => flags, t4: () => [t4.g], ar4: () => [a4.r], t6a: () => [t6[0].g], t6b: () => [t6[1].g] } });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const { drop, rev, ring, bx, join, quads, layer, NS, secP, lugs, tyre, land } = tyreKit(lab);
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > r * 6; }; return g; }
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.6 }), floor = (x, w, y, d = 5) => { shade.position.set(x, y, 0); shade.scale.set(w, d, 1); };
  let EZ = 0.3; const say = h => lab.put('ty-say', h);
  const YG = -1.7;                                                  // 地面高度
  const turn = (st, dt, slip = 0, R = TR.R) => { st.a -= dt * 0.75; st.x += dt * 0.75 * R * U * (1 - slip); };   // 0.75 rad/s：慢動作

  // ==================== 1 接地面積 ====================
  const G1 = grp(scene, -0.4, YG, 0), Z1 = -1.35, t1 = tyre(grp(G1, 0, 0, Z1), TR, 'lug'), w1 = grp(G1, 0, 0, Z1); { const q = G.road({ L: 7.0, W: 5.2, t: 0.13, base: 0.26, stones: 90 }), h = grp(G1, 0.4, 0, 0.1); mesh(q.top, C.road, { parent: h }); mesh(q.base, C.base, { parent: h }); mesh(q.stones, C.stone, { parent: h, line: false }); }
  { const R = TR.R * U, sp = w1.sp = grp(w1); mesh(G.alongZ(G.merge(G.turned([[R - 0.09, -0.47], [R, -0.47], [R, 0.47], [R - 0.09, 0.47], [R - 0.17, 0.44], [R - 0.17, 0.39], [R - 0.09, 0.36], [R - 0.09, 0.05], [R - 0.2, 0.03], [R - 0.2, -0.03], [R - 0.09, -0.05], [R - 0.09, -0.36], [R - 0.17, -0.39], [R - 0.17, -0.44]], 0.012, { n: 88 }), ...Array.from({ length: 12 }, (_, i) => { const k = i % 2 ? 1 : -1; return G.loft([[0.2, 0.34 * k, 1.2], [0.8, 0.2 * k, 1], [R - 0.12, 0.03 * k, 1]].map(([r, x, q]) => G.ovalSec(0.075 * q, 0.13 * q, 14).map(([a, b]) => [x + a, r, b]))).rotateX(i / 12 * TAU); }), G.polar(G.at(G.block(0.16, 0.05, 0.2, 0.02, 0.012), 0, R - 0.2, 0), 12))), C.steel, { parent: sp }); mesh(G.alongZ(G.hub(0.3, 0.13, -0.46, 0.46)), C.cast, { parent: sp }); mesh(G.alongZ(G.shaft([[0.125, 0.3], [0.15, 0.95], [0.11, 0.14]], { x: -0.75 })), C.rim, { parent: sp }); mesh(G.alongZ(G.polar(G.at(G.capScrew(0.055), 0.44, R - 0.13, 0), 12, 0)), C.rim, { parent: sp, line: false }); mesh(G.alongZ(G.mark(R, -0.44, 0.44, 1, 0.07)), '#f4f6f8', { parent: sp, line: false }); }
  const pr1 = grp(G1, 0, 0.012, 1.45), pm1 = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 48).scale(1, 0.024, 1), C.print, { parent: pr1 }); const grid1 = []; for (let i = -5; i <= 5; i++) { grid1.push(bx(0.012, 0.004, 1.5, i * 0.1 * U, 0, 0)); } for (let i = -2; i <= 2; i++) grid1.push(bx(3.0, 0.004, 0.012, 0, 0, i * 0.1 * U)); mesh(join(grid1), '#e8ecf1', { parent: pr1, line: false });
  const NA = [7, 3], ar1 = Array.from({ length: 21 }, () => arrow(C.soil, pr1, 0.032)), ld1 = arrow(C.force, G1, 0.09), hd1 = grp(G1, 0, 0, Z1); mesh(new THREE.SphereGeometry(0.17, 20, 14), C.force, { parent: hd1 });
  const L1 = { w: label('', pt(hd1, 0.35, 0.1, 0), 'tq-f'), p: label('', pt(pr1, 0, 0, 0.95), 'tq-a'), g: label('格線 10 cm', pt(pr1, 1.75, 0, 0.75)), t: label('接地印痕（移到旁邊）', pt(pr1, -2.0, 0, 0.95)) }, st1 = { a: 0, x: 0, L: 0.2, d: 0 };
  for (const o of [hd1, ld1, t1.g, w1]) lab.drag(o, { glow: [hd1, ld1], cursor: 'ns-resize', start: p => { st1.o = [p.y, s.kg]; }, move: p => { s.kg = clamp(Math.round((st1.o[1] - (p.y - st1.o[0]) * 500) / 10) * 10, 200, 1000); lab.sync(); } });
  function tick1(run) { const st = s.wh === 'steel', q = patch(TR, s.kg, s.p), b = st ? TR.w : TR.b, A1 = st ? STEEL_L * TR.w : q.A, L = st ? STEEL_L : q.L, P = s.kg * G9 / A1 / 1e5; turn(st1, run); st1.L = lerp(st1.L, L, EZ); st1.d = lerp(st1.d, st ? 0 : q.d, EZ); t1.g.parent.visible = !st; w1.visible = st; const cy = (TR.R - st1.d) * U; t1.g.position.y = cy; t1.sp.rotation.z = st1.a; t1.set(st1.d); w1.position.y = TR.R * U; w1.sp.rotation.z = st1.a;
    pm1.scale.set(st1.L * U, 1, b * U); const h = clamp(0.35 + P * 0.32, 0.5, 2.0); ar1.forEach((a, i) => { const ix = i % NA[0], iz = Math.floor(i / NA[0]), fx = st ? 0 : (ix - 3) / 3 * 0.42, fz = (iz - 1) * 0.36; const on = st ? ix === 3 : fx * fx + fz * fz < 0.24; a.set(V(fx * st1.L * U, 0.03, fz * b * U), V(0, 1), on ? h : 0); }); L1.p.at.position.set(st1.L * U / 2 + 0.25, h * 0.7, 0); L1.p.set(`地面 <b>${fmt(P, 1)} bar</b>`);
    const l = 0.5 + s.kg / 1000 * 1.0; hd1.position.y = TR.R * U * 2 + 0.3 + l; ld1.set(V(0, TR.R * U * 2 + 0.25 + l, Z1), V(0, -1), l); L1.w.set(`荷重 <b>${fmt(s.kg * G9 / 1000, 1)} kN</b>`);
    lab.put('ty-a', `${fmt(A1 * 1e4)} cm²`); lab.put('ty-q', `${fmt(P, 1)} bar`); say(st ? `鋼輪幾乎不變形，接觸面 ${fmt(A1 * 1e4)} cm²。壓力是充氣胎的 <b>${fmt(P / s.p)} 倍</b>。` : `印痕長約 ${fmt(L * 100)} cm，輪胎壓扁 ${fmt(q.d * 1000)} mm。面積約等於 <b>${fmt(q.A * 1e4 / 624, 1)} 張 A4 紙</b>。`); }

  // ==================== 2 構造 ====================
  const G2 = grp(), a0 = 90 * D, END = { tread: 286, belt2: 310, belt1: 334, ply2: 348, ply1: 376, tube: 402 }, m2 = {}, S2 = ([r, z]) => [r * U, z * U];
  const cap = (pts, a) => { const sh = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))), p = sh.attributes.position; for (let i = 0; i < p.count; i++) { const r = p.getX(i), z = p.getY(i); p.setXYZ(i, r * Math.cos(a), r * Math.sin(a), z); } const f = sh.clone(), ix = f.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } sh.computeVertexNormals(); f.computeVertexNormals(); return [sh, f]; };
  const shell = (o0, o1, end, col, i0, i1, par = G2) => { const pts = layer(o0, o1, i0, i1, S2), e = end * D; return mesh(join([rev(pts, 64, a0, e - a0), ...cap(pts, a0), ...cap(pts, e)]), col, { parent: par }); };
  // 簾線：path(t) → [剖面序號 0–NS, 角度]，只畫在這一層的範圍內
  const cords = (o1, end, col, list, par, i0 = 0, i1 = NS) => { const L = [], e = end * D; for (const f of list) { let P = []; const flush = () => { if (P.length > 2) L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length, 0.011, 4)); P = []; }; for (let j = 0; j <= 30; j++) { const u = lerp(i0, i1, j / 30), a = f((u - NS / 2) / NS); if (a < a0 + 0.01 || a > e - 0.01) { flush(); continue; } const i = Math.min(NS - 1, Math.floor(u)), k = u - i, q = secP[i], w = secP[i + 1], r = lerp(q.r + q.nr * o1, w.r + w.nr * o1, k) * U, z = lerp(q.z + q.nz * o1, w.z + w.nz * o1, k) * U; P.push(V(r * Math.cos(a), r * Math.sin(a), z)); } flush(); } return mesh(join(L), col, { parent: par, line: false }); };
  const fan = (n, sl) => Array.from({ length: n }, (_, i) => u => a0 + (i - n * 0.2) / n * 1.4 * (TAU * 0.8) + sl * u);
  let built2 = false; function build2() { if (built2) return; built2 = true; m2.tube = [shell(-0.034, -0.026, END.tube, C.tube)]; m2.rim = []; const rr = TR.rim * U; const zz = g => G.alongZ(g); m2.rim.push(mesh(zz(G.turned([[rr + 0.12, -0.43], [rr + 0.12, -0.38], [rr - 0.02, -0.33, -0.02], [rr - 0.08, -0.12, -0.03], [rr - 0.08, 0.12, -0.03], [rr - 0.02, 0.33, -0.02], [rr + 0.12, 0.38], [rr + 0.12, 0.43], [rr - 0.05, 0.41], [rr - 0.13, 0.13, -0.03], [rr - 0.13, -0.13, -0.03], [rr - 0.05, -0.41]], 0.012, { n: 84 })), C.rim, { parent: G2 }), mesh(zz(G.merge(G.plate(G.circle(rr * 0.9, 0, 0, 64), 0.05, 0.13, { b: 0.018, holes: [G.circle(0.2, 0, 0, 32), ...G.holeRing(6, rr * 0.4, 0.05, 0, 16), ...G.holeRing(5, rr * 0.68, rr * 0.12, 0.3, 26)] }), G.turned([[rr * 0.86, -0.02], [rr - 0.1, -0.02], [rr - 0.1, 0.07], [rr * 0.93, 0.17, -0.03], [rr * 0.83, 0.13, -0.02], [rr * 0.83, 0.06]], 0.012, { n: 64 }))), '#b9c2cc', { parent: G2 }));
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
  const G3 = grp(scene, -0.3, YG, 0), t3 = { lug: tyre(G3, TR, 'lug'), car: tyre(G3, TR, 'car') }, SX = [-4.4, 3.6], so3 = land(G3, TR, { x0: SX[0], x1: SX[1], front: 0, back: 1.0, cut: 0.1 }), st3 = { a: 0, x: 0, sl: 0, d: 0.007, z: 0.03 };
  const NP = 40, PT = TAU * TR.R / 20 * U, prG = { lug: join([-1, 1].map(k => { const g = quads([[[-0.05, 0, 0.02], [-0.05 + 0.3, 0, 0.44], [0.07 + 0.3, 0, 0.44], [0.07, 0, 0.02]]]); g.rotateX(0); if (k < 0) { const p = g.attributes.position.array; for (let i = 2; i < p.length; i += 3) p[i] = -p[i]; for (let i = 0; i < p.length; i += 9) for (let j = 0; j < 3; j++) { const t = p[i + j]; p[i + j] = p[i + 3 + j]; p[i + 3 + j] = t; } g.translate(PT / 2 * 0, 0, 0); g.computeVertexNormals(); } return g; })), car: join([-0.3, -0.1, 0.1, 0.3].map(z => bx(PT * 1.02, 0.002, 0.145, 0, 0, z * TR.w * U))) };
  const pr3 = {}; for (const k of ['lug', 'car']) { pr3[k] = new THREE.InstancedMesh(prG[k], new THREE.MeshBasicMaterial({ color: '#4a3323', transparent: true, opacity: k === 'lug' ? 0.8 : 0.28, side: THREE.DoubleSide, depthWrite: false }), NP); pr3[k].frustumCulled = false; pr3[k].raycast = () => {}; G3.add(pr3[k]); } const M4 = new THREE.Matrix4();
  const flags = [0, 1, 2].map(() => { const g = grp(G3); mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8).translate(0, 0.35, 0), C.dark, { parent: g }); mesh(bx(0.32, 0.2, 0.02, -0.17, 0.6, 0), C.force, { parent: g }); return g; }), a3 = { f: arrow(C.force, G3, 0.09), s: arrow(C.soil, G3, 0.09) };
  const L3 = { f: label('', pt(G3, 0, 0, 0), 'tq-f'), s: label('', pt(G3, 0, 0, 0), 'tq-a'), a: label('', pt(G3, -3.0, 0.3, 0.5)), b: label('旗子插在地上', pt(G3, 0, 0.95, -0.95), 'tq-tick') };
  // 正在推土的那條胎紋：橘色；輪子轉過一個節距就換下一條
  const push = mesh(lugs(TR, 0.033, 20, true), C.force, { parent: t3.lug.sp }), LK = 0.95 / 0.16 * 0.55 * 0.1, LP = TAU / 20;
  // 抓住輪胎往後拉（像拖著很重的農具）：滑轉率變大
  for (const k of ['lug', 'car']) lab.drag(t3[k].g, { cursor: 'ew-resize', start: p => { st3.o = [p.x, s.slip]; }, move: p => { s.slip = clamp(Math.round(st3.o[1] + (st3.o[0] - p.x) * 14), 0, 50); lab.sync(); } });
  function tick3(run) { const g = s.g3, x = s.slip / 100, N = TR.mass * G9, f = grip(s.tr, g, x), net = (f - GRIP[s.tr][g][2]) * N, q = patch(TR, TR.mass, 1), z0 = sink(TR, g, TR.mass, 1); st3.sl = lerp(st3.sl, x, EZ); st3.z = lerp(st3.z, z0 + (g === 'road' ? 0 : x * 0.05), EZ); if (Math.abs(st3.z - (z0 + (g === 'road' ? 0 : x * 0.05))) < 4e-4) st3.z = z0 + (g === 'road' ? 0 : x * 0.05); turn(st3, run, x); so3.set(g, q.d, st3.z, st3.x); const T = t3[s.tr]; t3.lug.g.visible = s.tr === 'lug'; t3.car.g.visible = s.tr === 'car'; T.g.position.y = (TR.R - q.d - st3.z) * U; T.sp.rotation.z = st3.a; T.set(q.d); { const at = -Math.PI / 2 - 0.1; push.rotation.z = Math.round((at - st3.a - LK - LP / 2) / LP) * LP; push.visible = g !== 'road'; }
    // 胎紋印：間距 = 胎紋節距 ×（1 − 滑轉率）；只畫在輪胎後面
    for (const k of ['lug', 'car']) pr3[k].visible = s.tr === k && g !== 'road'; const m = pr3[s.tr], pp = Math.max(0.12, PT * (1 - x)), x0 = -so3.xb - (s.tr === 'lug' ? 0.35 : PT / 2), ph = (st3.x % pp + pp) % pp; for (let i = 0; i < NP; i++) { const px = x0 - (s.tr === 'lug' ? ph + i * pp : i * PT); M4.makeTranslation(px, -st3.z * U + 0.02, 0); if (px < SX[0] + (s.tr === 'lug' ? 0.05 : PT / 2)) M4.makeScale(0, 0, 0); m.setMatrixAt(i, M4); } m.instanceMatrix.needsUpdate = true;
    const span = SX[1] - SX[0] - 0.4; flags.forEach((fl, i) => { const px = SX[1] - 0.2 - ((st3.x + i * span / 3) % span + span) % span; fl.position.set(px, 0, -0.95); }); { const fl = flags.find(q => q.position.x > -4 && q.position.x < -1.6); L3.b.on = !!fl; if (fl) L3.b.at.position.x = fl.position.x - 0.3; }
    const l = f > 0.01 ? 0.5 + f * 1.7 : 0, yy = -st3.z * U; a3.f.set(V(0.35, T.g.position.y, 0.75), V(1, 0), l); a3.s.set(V(-0.45, yy - 0.12, TR.w * U / 2 + 0.1), V(-1, 0), l); L3.f.at.position.set(0.5 + l, T.g.position.y + 0.3, 0.75); L3.f.set(`地面推力 <b>${fmt(f * N / 1000, 1)} kN</b>`); L3.f.on = l > 0; L3.s.at.position.set(0.1, yy - 0.3, 0.75); L3.s.set(g === 'road' ? '輪胎往後磨' : s.tr === 'lug' ? '橘色胎紋往後推土' : '胎面往後推土'); L3.s.on = l > 0; L3.a.on = g !== 'road' && s.tr === 'lug'; L3.a.set(`印痕間距 <b>${fmt(PT / U * 100 * (1 - x))} cm</b>`);
    lab.put('ty-f', `${fmt(Math.max(0, net) / 1000, 1)} kN`); lab.put('ty-e', `${fmt(effi(s.tr, g, x) * 100)}%`); const b = best(s.tr, g); say(net <= 0 ? '推力小於滾動阻力，沒有多餘的力可以拉農具。' : Math.abs(s.slip - b) <= 3 ? `接近效率最高的滑轉率（約 ${b}%）。` : s.slip < b ? `滑轉率偏低：再增加一點，拉力和效率都會上升（最佳約 ${b}%）。` : `滑轉率偏高：車子少走 ${s.slip}%（最佳約 ${b}%）。`);
    const S = Array.from({ length: 51 }, (_, i) => i), z = S.map(i => [i, effi(s.tr, g, i / 100) * 100]); plot(lab.q('ty-cv3'), { x: [0, 50], y: [0, 100], xt: [0, 10, 20, 30, 40, 50], yt: [0, 50, 100], yl: '%', xl: '滑轉率 %', area: b ? [[Math.max(0, b - 4), b + 5, 'rgba(47,143,108,.12)', b > 5 ? '最佳' : '']] : [], s: [{ p: S.map(i => [i, grip(s.tr, g, i / 100) * 100]), c: '#e8590c' }, { p: z, c: '#2f8f6c' }], v: s.slip, dots: [[s.slip, f * 100, '#e8590c'], [s.slip, effi(s.tr, g, x) * 100, '#2f8f6c']] }); }

  // ==================== 4 下陷 ====================
  const G4 = grp(scene, -0.3, YG, 0), t4 = tyre(G4, TR, 'lug'), so4 = land(G4, TR, { x0: -4.4, x1: 3.6, front: 0, back: 1.0, cut: 0.1, slope: true }), a4 = { r: arrow(C.force, G4, 0.09), w: arrow(C.dark, G4, 0.09) }, L4 = { r: label('', pt(G4, 0, 0, 0), 'tq-f'), z: label('', pt(G4, -3.2, 0.25, 0.55), 'tq-a'), b: label('前面的坡（示意，已放大）', pt(G4, 0, 0, 0)) }, st4 = { a: 0, x: 0, d: 0.007, z: 0.03 }, dim4 = mesh(bx(0.05, 1, 0.05, 0, -0.5, 0), C.soil, { parent: G4 }); dim4.position.set(-3.4, 0, TR.w * U / 2 + 0.08);
  for (const o of [t4.g, a4.w]) lab.drag(o, { glow: [t4.g], cursor: 'ns-resize', start: p => { st4.o = [p.y, s.kg4]; }, move: p => { s.kg4 = clamp(Math.round((st4.o[1] + (st4.o[0] - p.y) * 350) / 10) * 10, 200, 1000); lab.sync(); } });
  const near = (a, b) => Math.abs(a - b) < 4e-4 ? b : a;
  function tick4(run) { const g = s.g4, q = patch(TR, s.kg4, s.p4), z = sink(TR, g, s.kg4, s.p4), c = roll(TR, g, s.kg4, s.p4), F = c * s.kg4 * G9; st4.d = near(lerp(st4.d, q.d, EZ), q.d); st4.z = near(lerp(st4.z, z, EZ), z); turn(st4, run); so4.set(g, st4.d, st4.z, st4.x); const cy = (TR.R - st4.d - st4.z) * U; t4.g.position.y = cy; t4.sp.rotation.z = st4.a; t4.set(st4.d); const l = 0.55 + Math.min(1.7, F / 1200 * 1.7); a4.r.set(V(-0.35, cy, 0.75), V(-1, 0), l); L4.r.at.position.set(-0.75 - l, cy + 0.32, 0.75); L4.r.set(`往後拖 <b>${fmt(F)} N</b>`); const w = 0.5 + s.kg4 / 1000 * 0.9; a4.w.set(V(0, TR.R * 2 * U + 0.2 + w, 0), V(0, -1), w);
    dim4.scale.y = Math.max(0.001, st4.z * U); dim4.visible = st4.z > 0.002; L4.z.set(`車轍 <b>${fmt(z * 100, 1)} cm</b>`); L4.z.on = z > 0; const xf = Math.sqrt(Math.max(0, (TR.R * U) ** 2 - cy * cy)); L4.b.at.position.set((so4.xf || xf) + (so4.bump || 0) * 2.6, (so4.bump || 0) + 0.5, -0.4); L4.b.on = z > 0.01; lab.put('ty-z', z ? `${fmt(z * 100, 1)} cm` : '0 cm'); lab.put('ty-r', `${fmt(F)} N`);
    const lo = roll(TR, g, s.kg4, 0.8), hi = roll(TR, g, s.kg4, 3); say(`滾動阻力是荷重的 <b>${fmt(c * 100, 1)}%</b>。${g === 'road' ? `胎壓打到 3 bar，會降到 ${fmt(hi * 100, 1)}%。` : `3 bar 時 ${fmt(hi * 100)}%，0.8 bar 時 ${fmt(lo * 100)}%。`}`);
    const f = g2 => Array.from({ length: 45 }, (_, i) => { const p = 0.8 + i * 0.05; return [p, roll(TR, g2, s.kg4, p) * 100]; }), col = { road: '#868e96', till: '#a8683a', mud: '#5a4030' }; plot(lab.q('ty-cv4'), { x: [0.7, 3.1], y: [0, 40], xt: [1, 2, 3], yt: [0, 10, 20, 30, 40], yl: '滾動阻力 ÷ 荷重 %', xl: '胎壓 bar', s: ['road', 'till', 'mud'].map(k => ({ p: f(k), c: col[k], w: k === g ? 3 : 1.6 })), dots: [[s.p4, c * 100, '#e8590c']] }); }


  // ==================== 5 比較 ====================
  const G6 = grp(scene, 0, YG, 0), g6 = [grp(G6, -1.7), grp(G6, 2.45)], t6 = [tyre(g6[0], TR, 'lug'), tyre(g6[1], CR, 'car')], so6 = [land(g6[0], TR, { x0: -2.9, x1: 2.42, front: 0, back: 1.0 }), land(g6[1], CR, { x0: -1.42, x1: 2.1, front: TR.w * U / 2 - CR.w * U / 2, back: 1.0 + (TR.w - CR.w) * U / 2 })], st6 = { a: 0, x: 0, b: 0, z: [0, 0] }; const L6 = [label('曳引機 12.4-28', pt(g6[0], -0.2, TR.R * 2 * U + 0.35, 0)), label('汽車 185/60R14', pt(g6[1], -0.2, CR.R * 2 * U + 0.35, 0))]; void L6;
  // 用手壓其中一顆：荷重最多加到 3 倍，放手就回來
  const add6 = [0, 0], to6 = [0, 0]; t6.forEach((t, i) => lab.drag(t.g, { cursor: 'ns-resize', start: p => { st6.o = p.y; to6[i] = 0.5; }, move: p => { to6[i] = clamp(0.5 + (st6.o - p.y) * 1.2, 0, 2); }, end: () => { to6[i] = 0; } }));
  function tick6(run) { const g = s.g6; turn(st6, run); st6.b -= run * 0.75 * TR.R / CR.R; [TR, CR].forEach((T, i) => { add6[i] = near(lerp(add6[i], to6[i], EZ), to6[i]); const kg = T.mass * (1 + add6[i]), q = patch(T, kg, T.p), z = sink(T, g, kg, T.p); st6.z[i] = near(lerp(st6.z[i], z, EZ), z); so6[i].set(g, q.d, st6.z[i], st6.x); t6[i].g.position.y = (T.R - q.d - st6.z[i]) * U; t6[i].sp.rotation.z = i ? st6.b : st6.a; t6[i].set(q.d); lab.put('ty-t' + (i + 1), `約 ${fmt(q.A * 1e4)} cm²`); const m = GRIP[i ? 'car' : 'lug'][g][0]; for (const [id, v, mx, t] of [['ty-c', m, 1, fmt(m, 2)], ['ty-d', z, 0.18, `${fmt(z * 100, 1)} cm`]]) { const e = lab.q(id + (i + 1)); if (e) e.style.width = Math.max(0.5, Math.min(100, v / mx * 100)) + '%'; lab.put(id + (i + 1) + 'v', t); } });
    say({ road: '鋪面上汽車胎的橡膠幾乎整片貼地，抓地較好；人字紋只有胎紋的頂面碰到路面。', till: '鬆土上人字紋插進土裡推土；汽車胎壓高又沒有大花紋，陷得較深、容易空轉。', mud: '濕泥裡兩者都差，但人字紋仍可推土；汽車胎的細溝很快塞滿泥。' }[g]); }

  // ==================== 共用 ====================
  function shot(k) { return [{ c: [0.0, 0.3, 0.2], w: 8.8, h: 7.9, dir: [0.85, 0.42, 1] }, { c: [0, 0, 0], w: 4.9, h: 4.6, dir: [0.75, 0.22, 1] }, { c: [-0.45, -0.1, 0], w: 9.2, h: 6.2, dir: [-0.95, 0.42, 1] }, { c: [-0.3, 0.05, 0], w: 9.2, h: 7.0, dir: [0.8, 0.34, 1] }, { c: [0, -0.15, 0], w: 9.6, h: 5.6, dir: [0.35, 0.28, 1] }][k]; }
  let kk = -1;
  function enter(k) { if (kk !== k) { kk = k; Object.assign(s, { wh: 'tyre', kg: 460, p: 1, type: 'bias', part: 1, g3: 'till', tr: 'lug', slip: 12, g4: 'till', p4: 1, kg4: 460, g6: 'road' }); } [G1, G2, G3, G4, G6].forEach((g, i) => { g.visible = i === k; }); const kg = v => `${fmt(v)} kg`, bar = v => `${fmt(v, 1)} bar`;
    if (k === 0) { lab.bindSeg('ty-wh', () => s.wh, v => { s.wh = v; }); lab.bind('ty-kg', () => s.kg, kg, v => { s.kg = v; }); lab.bind('ty-p', () => s.p, bar, v => { s.p = v; s.wh = 'tyre'; lab.sync(); }); floor(0, 10, YG - 0.4, 7); }
    if (k === 1) { build2(); lab.bindSeg('ty-type', () => s.type, v => { s.type = v; type2(); }); lab.info.querySelectorAll('#ty-parts button').forEach(b => b.addEventListener('click', () => sel2(+b.dataset.p))); type2(); floor(0, 5, -2.05, 2.6); }
    if (k === 2) { lab.bindSeg('ty-g3', () => s.g3, v => { s.g3 = v; }); lab.bindSeg('ty-tr', () => s.tr, v => { s.tr = v; }); lab.bind('ty-s', () => s.slip, v => `${fmt(v)}%`, v => { s.slip = v; }); floor(-0.6, 10, YG - 0.95, 4); }
    if (k === 3) { lab.bindSeg('ty-g4', () => s.g4, v => { s.g4 = v; }); lab.bind('ty-p4', () => s.p4, bar, v => { s.p4 = v; }); lab.bind('ty-kg4', () => s.kg4, kg, v => { s.kg4 = v; }); floor(-0.6, 10, YG - 0.95, 4); }
    if (k === 4) { lab.bindSeg('ty-g6', () => s.g6, v => { s.g6 = v; }); floor(0, 11, YG - 0.95, 4); } syncBar(); }
  const barE = document.createElement('div'); barE.className = 'eg-bar'; barE.setAttribute('role', 'group'); barE.setAttribute('aria-label', '動畫控制'); barE.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(barE);
  const bp = barE.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); bp.hidden = lab.step === 1; }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); barE.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  const track = tracker(lab, [
    { ok: m => { if (s.wh === 'tyre' && s.kg >= 970) m.a = 1; return [m.a, s.wh === 'tyre' && s.p >= 1.9, s.wh === 'steel']; } },
    { ok: m => { (m.v ||= new Set()).add(s.part); return [s.type === 'radial', m.v.size >= 6]; } },
    { ok: m => { if (s.slip >= 38 && s.slip <= 44) m.a = 1; return [m.a, s.g3 === 'mud', s.tr === 'car' && s.g3 === 'mud']; } },
    { ok: m => { if (s.g4 === 'till' && s.p4 >= 2.9) m.a = 1; if (s.g4 === 'road') m.b = 1; return [m.a, m.b, s.g4 === 'road' && s.p4 <= 0.9]; } },
    { ok: m => { if (s.g6 === 'mud') m.a = 1; if (Math.max(...add6) > 0.45) m.b = 1; return [m.a, m.b, m.a && s.g6 === 'road']; } } ], () => lab.step);
  let last = '', settle = 0;
  function tick(dt) { track(); EZ = 1 - Math.exp(-12 * Math.max(dt, 0.012)); const k = lab.step, run = s.play ? dt : 0; [tick1, tick2, tick3, tick4, tick6][k](run); const sig = JSON.stringify(s) + [k, st1.a, st3.a, st4.a, st6.a, ...add6].join(); if (sig !== last) { last = sig; settle = 40; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.TYRE_LAB = { s, lab, tick, to6, patch, roll, sink, grip, effi, best };   // 測試用
}
