// 原理圖鑑｜離合器（第 2 層元件頁，#clutch、data-goto="clutch:步驟"）
// 1 壓緊兩片圓盤 → 2 摩擦面數與半徑 → 3 乾式單片離合器的構造 → 4 踏板與分離 → 5 起步打滑 → 6 型式比較
// 顏色：橘 = 跟引擎轉、藍 = 跟變速箱轉、灰紫 = 不轉的分離機構、綠 = 彈簧。軸沿 x，引擎在左。
// 3–5 步用曳引機頁的 CAD 零件（tr-cad.js），尺寸與計算方式和曳引機 3.1（tr-trb-steps.js）相同；其餘由本檔程序建立。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss, term } from './lab-kit.js?v=1310';
import { contactShadow } from './mach-light.js?v=1310';
import { GEAR_I, CLP, clampK, LEVER } from './tr-trb.js?v=1310';
import { BEVEL, FINAL } from './tractor-drive.js?v=1310';
import { loadDrivetrain } from './tr-cad.js?v=1310';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const C = { eng: '#f2a33a', eng2: '#f6bf73', out: '#5b8def', out2: '#8fb1f5', spr: '#4dab8c', rel: '#9a8fd0', steel: '#c9d1da', dark: '#8b96a3', lin: '#5a5f68', force: '#e8590c', oil: '#e9b949', pto: '#3f9d7c', board: '#eef1f5' };
// ---------- 規格（與曳引機頁相同；除註明外為估計值） ----------
const CL = { mu: 0.3, F: 3500, n: 2, rm: 0.10 }, PED = { travel: 140, ratio: 25, kSpr: 360, ret: 20 };
const ENG = { Tmax: 108, nT: 1500, rated: 2200, kW: 22.4, idle: 750 }, Trated = ENG.kW * 1000 / (ENG.rated * TAU / 60), Tfull = n => ENG.Tmax - (ENG.Tmax - Trated) * ((n - ENG.nT) / (ENG.rated - ENG.nT)) ** 2;
const VEH = { m: 1420, crr: 0.04, r: 0.66, eta: 0.85 }, LA = { Je: 1.2, droop: 150 };
const s = { F: 0, TL: 40, n: 1, rm: 100, F2: 1500, parts: 1, sel: 0, ex: 0, cut: '1', ped: 0, F4: CL.F, rel: 1.2, gear: '3', n0: 1500, pull: 0, t: 0, type: 'coil', p6: 0, wear: 0, bar: 8, play: true };

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  nptel: A('https://archive.nptel.ac.in/content/storage2/courses/112106137/pdf/3_6.pdf', 'Gopinath、Mayuram，Machine Design II，IIT Madras（NPTEL）') + '：摩擦面數與扭矩的算法',
  mu: A('https://www.stle.org/files/TLTArchives/2020/08_August/Lubrication_Fundamentals.aspx', 'Van Rensselar，Wet friction materials，TLT，2020-08') + '：摩擦係數乾式 0.25–0.35、濕式 0.07–0.15',
  sac: A('https://www.schaeffler.com/remotemedien/media/_shared_media/08_media_library/01_publications/schaeffler_2/symposia_1/downloads_11/2_Self_Adjusting_Clutch_1.pdf', 'Reik，The self-adjusting clutch，LuK') + '：膜片彈簧的力與行程曲線、磨耗後的變化',
  pto: A('https://tractordata.com/articles/technical/pto.html', 'TractorData：PTO 型式') + '；' + A('https://workforce.libretexts.org/Courses/Coalinga_College/Tractor_Operations_(AG14)/04%3A_Controls_and_Instruments/4.14%3A_Driving_and_Clutch_Operation', 'Maokosy，Tractor Operations，4.14') + '：兩段式踏板',
  eng: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '（312R：108 N·m @ 1,500 rpm、1,420 kg）',
  own: '壓緊力、彈簧剛度、槓桿比、轉動慣量為教學模型的估計值，與曳引機頁 3.1 相同',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const cmp = (a, b) => `<div class="cl-cmp">${[a, b].map(([id, l, c]) => `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>`).join('')}</div>`;
const go = (k, t) => `<a href="#machinery" data-goto="machinery:${k}">${t}</a>`;

// ---------- 零件（第 3 步的組裝順序） ----------
const PARTS = [
  ['飛輪', 'flywheel', '鎖在曲軸後端，一直跟著引擎轉。它的平面就是第一個摩擦面。'],
  ['摩擦片', 'clutch disc', '兩面貼來令片（friction lining），中間的轂用花鍵（spline）套在變速箱輸入軸上，可以沿軸滑動。六支小彈簧吸收扭矩的突然變化。'],
  ['壓板', 'pressure plate', '鑄鐵圓環，跟著飛輪轉，把摩擦片夾在自己和飛輪之間。這是第二個摩擦面。'],
  ['壓緊彈簧', 'clamp springs', '九支螺旋彈簧推著壓板。沒有人踩踏板時，離合器就靠彈簧保持接合。'],
  ['離合器蓋', 'clutch cover', '用螺栓鎖在飛輪上，讓彈簧有地方可以頂，也帶著壓板一起轉。'],
  ['分離槓桿', 'release levers', '三支槓桿的支點在蓋上：內端往引擎方向推，外端就把壓板往後拉。'],
  ['分離軸承', 'release bearing', '本身不轉，卻要推動旋轉中的槓桿，所以中間需要軸承或碳環。'],
  ['分離叉', 'release fork', '橫軸轉動時，叉把分離軸承往前推。另一頭接到踏板。'],
];
const TYPES = { coil: '螺旋彈簧', dia: '膜片彈簧', dual: '兩段式', wet: '濕式多片' };

const STEPS = [
  { s: '壓緊', t: '用摩擦連接兩根軸', prob: '引擎發動以後不能停，可是等紅燈、換檔的時候，車輪得先跟它分開。離合器（clutch）管的就是這一段。', src: [SRC.nptel, SRC.mu],
    html: () => `<p class="lead">拿兩片圓盤面對面，左邊的在轉，右邊的停著。推桿把它們壓在一起，右盤就會被<a href="#friction" data-goto="friction:0">摩擦</a>力帶起來。</p>
      ${box(ctl('cl-f', '壓緊力', 0, 3500, 50) + ctl('cl-tl', '負載扭矩', 10, 90, 1))}
      ${cmp(['cl-c', '可傳扭矩', '#e8590c'], ['cl-d', '負載扭矩', '#868e96'])}
      ${cv('cl-cv1', '左右兩盤的轉速隨時間變化')}${key([['#e8890c', '左盤（引擎側）'], ['#3b6fd6', '右盤（負載側）']])}
      <p id="cl-say"></p>
      <p>先輕輕推看看。右盤跟不上，兩片互相磨，摩擦面開始發燙，這叫<b>打滑</b>（slip）。再推緊一點，兩條轉速線碰在一起，之後兩片就像鎖死了一樣，也不再發熱。</p>`,
    adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">T = μ · F · r<sub>m</sub></span></div>${gloss([['T', '可傳扭矩（torque capacity，N·m）：打滑前能傳的最大扭矩。'], ['μ', '摩擦係數（friction coefficient）：乾式來令片約 0.3。'], ['F', '壓緊力（clamp force，N）。'], ['r<sub>m</sub>', '平均半徑（mean radius，m）：摩擦力集中作用的半徑，本頁 0.10 m。']])}<p class="small">摩擦片的內外徑相差不大時，用平均半徑算和積分結果只差約 2%。打滑時的發熱功率 = 可傳扭矩 × 兩盤的角速度差。</p>` } },
  { s: '加大', t: '摩擦面數與半徑', prob: '這台引擎最大扭矩 108 N·m，照剛才那樣一個面去壓，傳不動。', src: [SRC.nptel, SRC.mu],
    html: () => `<p class="lead">與其壓得更大力，不如多疊幾片。壓緊的力會從第一片一路傳到最後一片，中間每個接觸面都吃到同樣的力，所以兩個面就能傳兩倍的扭矩。</p>
      ${box(seg('cl-n', '摩擦面數', [['1', '1'], ['2', '2'], ['4', '4'], ['6', '6']]) + ctl('cl-r', '平均半徑', 60, 120, 1) + ctl('cl-f2', '壓緊力', 500, 3500, 50))}
      ${cmp(['cl-c', '可傳扭矩', '#e8590c'], ['cl-d', '引擎扭矩', '#868e96'])}
      <p id="cl-say"></p>
      <p>3D 裡橘色片卡在外筒的槽裡，跟著引擎；藍色片套在軸上，跟著變速箱。另一個辦法是把圓盤做大，同樣的摩擦力就有更長的${`<a href="#torque" data-goto="torque:0">力臂</a>`}，只是殼子要裝得下。</p>`,
    adv: { has: '進階：公式、單片為什麼是兩面', html: () => `<div class="fx"><span class="main">T = n · μ · F · r<sub>m</sub></span></div>${gloss([['n', '摩擦面數（number of friction surfaces）：互相滑動的接觸面數，不是片數。']])}<p class="small">汽車與曳引機的「單片」離合器只有一片摩擦片，但前後兩面都摩擦，所以 n = 2。面積不在公式裡：面積影響的是壓力、磨耗與散熱，不直接影響扭矩。</p>` } },
  { s: '構造', t: '乾式單片離合器', prob: '實際的離合器沒有另外做一片主動盤，飛輪背面磨平，直接拿來當第一個摩擦面。', src: [SRC.eng, SRC.own],
    html: () => `<p class="lead">按下面的按鈕，從飛輪開始往後裝。裝到壓緊彈簧時停一下，看摩擦片怎麼被夾在飛輪和壓板中間。</p>
      <div class="cl-parts" id="cl-parts">${PARTS.map((p, i) => `<button type="button" data-p="${i}"><span>${i + 1}</span>${p[0]}</button>`).join('')}</div>
      <p class="cl-desc" id="cl-desc"></p>
      ${box(ctl('cl-ex', '沿軸拆開', 0, 1, 0.01) + seg('cl-cut', '外觀', [['1', '剖開四分之一'], ['0', '完整']]))}
      <ul class="simple"><li><b class="cl-o">橘色</b>跟引擎轉，<b class="cl-b">藍色</b>跟變速箱轉，<b class="cl-p">紫色</b>不轉。</li></ul><p class="small">尺寸依 Fiat 311R 教具。教具的離合器殼沒有開窗，螺旋彈簧加三支槓桿是照同年代的做法推測的。</p>`,
    adv: { has: '進階：扭矩餘裕、換算到這顆離合器', html: () => `<p class="small">壓緊力 3,500 N、摩擦係數 0.3、兩面、平均半徑 0.10 m，可傳 210 N·m，是引擎最大扭矩 108 N·m 的 1.9 倍（估計值）。這個倍數稱為<b>扭矩餘裕</b>（torque reserve），用來抵銷磨耗、沾油與衝擊；太大則踏板很重，起步也容易突兀。</p>` } },
  { s: '踏板', t: '踏板與分離', prob: '離合器跟著引擎每分鐘轉上千圈，腳卻是不動的。中間要靠一顆軸承把力推過去。', src: [SRC.own],
    html: () => `<p class="lead">踩下踏板，拉桿帶動分離叉，叉子推著<b>分離軸承</b>（release bearing）往前頂住三支槓桿，槓桿再把壓板往後撬。壓板一退，摩擦片兩面都空了，引擎就跟變速箱分開。</p>
      ${box(ctl('cl-p', '踏板行程', 0, 1, 0.01))}
      ${res([['cl-t4', '可傳扭矩'], ['cl-g4', '壓板間隙']])}
      ${cv('cl-cv4', '可傳扭矩與踏板力隨踏板行程變化')}${key([['#e8590c', '可傳扭矩（N·m）'], ['#1971c2', '踏板力（N）']])}
      <p id="cl-say"></p>
      <p>踏板剛踩下去那一小段是空的，軸承還沒碰到槓桿，叫自由行程（free play）。這段要留著，不然軸承整天貼著槓桿轉，很快就磨壞。過了空行程，壓緊力才慢慢放掉，開手排的人說的「半離合」就在這裡。</p><p class="small">踏板踩 14 cm，壓板其實只退 2.5 mm 左右（估計值），3D 有放大。</p>`,
    adv: { has: '進階：槓桿比、踏板力的算法', html: () => `<p class="small">踏板到壓板的總槓桿比 25、九支彈簧合計剛度 360 N/mm（估計值）。踩下時壓板把彈簧再壓短，所以踏板力越踩越大：踏板力 = 彈簧力 ÷ 25 + 回位彈簧 20 N。</p>` } },
  { s: '起步', t: '起步時的打滑', prob: '車子還沒動，引擎已經在 1,000 多轉。起步那一兩秒，兩邊的轉速差全靠摩擦片磨掉。', src: [SRC.eng, SRC.own],
    html: () => `<p class="lead">按起步，看兩條轉速線：引擎的往下掉，摩擦片的往上爬，碰到一起就不滑了。</p>
      ${box(ctl('cl-rel', '放開踏板的時間', 0.3, 3, 0.1) + seg('cl-gr', '起步檔位', [['1', '1 檔'], ['3', '3 檔'], ['5', '5 檔']]) + ctl('cl-n0', '引擎轉速', 1000, 2200, 50) + ctl('cl-pl', '拖曳阻力', 0, 8000, 500))}
      ${cv('cl-cv5', '起步時引擎與摩擦片的轉速')}${key([['#e8890c', '引擎（rpm）'], ['#3b6fd6', '摩擦片（rpm）']])}
      ${ctl('cl-t', '時間', 0, 1, 0.005)}
      ${res([['cl-q', '摩擦熱'], ['cl-ts', '打滑時間']])}
      <p id="cl-say"></p>
      <p>踏板放太快，引擎轉速會被一把拉下來；放太慢，磨得久，熱都留在摩擦片上。再試試掛高檔、後面拖重物起步，多半會熄火。這也是為什麼曳引機起步要用低檔。</p>`,
    adv: { has: '進階：模擬的假設、溫度', html: () => `<p class="small">每 2 ms 計算一次：引擎側由全負載扭矩減離合器扭矩加速，車輛側由離合器扭矩減滾動阻力加速。引擎與飛輪轉動慣量 1.2 kg·m²、車重 1,420 kg、滾動阻力係數 0.04、傳動效率 0.85（估計值）。假設平地、後輪不打滑。</p><p class="small" id="cl-heat"></p>` } },
  { s: '型式', t: '離合器的型式', prob: '原理都一樣，差在彈簧用哪一種、有幾片、要不要泡油。', src: [SRC.sac, SRC.pto, SRC.mu, '各型式的尺寸、彈簧與油壓為估計值；3D 為示意'],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="cl-ty" role="group" aria-label="型式">${Object.entries(TYPES).map(([k, v]) => `<button type="button" data-v="${k}">${v}</button>`).join('')}</div></div><div id="cl-ty-body"></div>` , adv: { has: '進階：膜片彈簧的曲線、濕式的面壓', html: () => `<p class="small">膜片彈簧是開了槽的錐形彈簧（disc spring）。曲線依 Almen–László 公式計算：厚 2.6 mm、錐高 5.0 mm（估計值），力的大小調到新品時和螺旋彈簧同為 3,500 N。接合點選在頂點右側，磨耗 2 mm 後壓緊力和新品相同。錐高與厚度的比值大於約 1.4 時，力會先升後降。</p><p class="small">濕式：八個摩擦面、摩擦係數 0.10、平均半徑 60 mm、活塞面積 60 cm²（估計值）。</p>` } },
];
const TBODY = {
  coil: () => `<p>一圈螺旋彈簧頂著壓板。踩踏板等於把彈簧再壓短，所以踩到後面會變重。來令片磨薄以後，彈簧伸長了，壓緊力跟著掉，開久了就容易打滑。1950 年代的曳引機多半是這種（推測）。</p>${box(ctl('cl-p6', '踏板行程', 0, 1, 0.01) + ctl('cl-w', '來令片磨耗', 0, 2, 0.05))}${cv('cl-cv6', '壓緊力與彈簧壓縮量')}${key([['#e8590c', '螺旋彈簧'], ['#9aa5b1', '膜片彈簧']])}${res([['cl-a', '目前的彈簧力'], ['cl-b', '可傳扭矩']])}`,
  dia: () => `<p>現在的小客車幾乎都改用這片開了槽的錐形彈簧，叫<b>膜片彈簧</b>（diaphragm spring）。軸承推它中間的指片，外緣就會翹離壓板，連槓桿都省了。看圖上的曲線，力到頂之後會往下掉，所以踏板踩到底反而輕鬆，來令片磨掉 1、2 mm 壓緊力也差不多。</p>${box(ctl('cl-p6', '踏板行程', 0, 1, 0.01) + ctl('cl-w', '來令片磨耗', 0, 2, 0.05))}${cv('cl-cv6', '壓緊力與彈簧壓縮量')}${key([['#e8590c', '膜片彈簧'], ['#9aa5b1', '螺旋彈簧']])}${res([['cl-a', '目前的彈簧力'], ['cl-b', '可傳扭矩']])}`,
  dual: () => `<p>割草割到一半想停車換檔，刀不能跟著停，不然草會塞住。<b>兩段式離合器</b>（two-stage clutch）裝了兩片摩擦片，一片帶變速箱，一片帶 PTO（動力輸出軸）。踏板踩一半，車停了，刀還在轉；踩到底才全部停下來。</p>${box(ctl('cl-p6', '踏板行程', 0, 1, 0.01))}${cv('cl-cv6', '兩片摩擦片的可傳扭矩與踏板行程')}${key([['#3b6fd6', '行走'], ['#2f8f6c', 'PTO']])}${res([['cl-a', '變速箱'], ['cl-b', 'PTO']])}<p class="small">3D 為示意排列。Fiat 311R 是否為兩段式，查無資料；曳引機頁只畫一片（推測）。相關：${go(15, '3.6 PTO')}。</p>`,
  wet: () => `<p>整組片子泡在油裡，熱被油帶走，磨久一點也沒關係。可是有油就滑，摩擦係數只剩 0.1 左右，要疊好幾片才夠力。壓緊改用油壓活塞，腳不必出力。機車、獨立 PTO 和動力換檔都用這種。</p>${box(ctl('cl-bar', '油壓', 0, 15, 0.1))}${cv('cl-cv6', '可傳扭矩與油壓')}${key([['#e8590c', '濕式 8 面'], ['#9aa5b1', '同樣的力，濕式 2 面']])}${res([['cl-a', '可傳扭矩'], ['cl-b', '輸出軸轉速']])}`,
};

const $c = document.getElementById('clcanvas'); if ($c) firstVisit('clutch', init);

function init() {
  const K = 2.6, X0 = -6.1, Y0 = -2.41, wx = x => (X0 - x) * K;   // CAD 座標（+x 車頭）→ 場景：引擎在左、軸在 y = 0
  const lab = createLab({ view: 'clutch', canvas: 'clcanvas', info: 'clinfo', eyebrow: '元件 · 傳動', title: '離合器', concept: 'clutch', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  // 繞 x 軸的旋轉體；pts：封閉輪廓 [半徑, x]
  const rev = (pts, n = 72) => { let v = pts.map(([r, x]) => new THREE.Vector2(r, -x)); v.push(v[0].clone()); let a = 0; for (let i = 0; i < v.length - 1; i++) a += v[i].x * v[i + 1].y - v[i + 1].x * v[i].y; if (a < 0) v.reverse(); const g = new THREE.LatheGeometry(v, n).rotateZ(Math.PI / 2); return flat(g); };
  const flat = g => { const q = g.toNonIndexed(); q.computeVertexNormals(); return smoothAround(q); };
  // 沿圓周平滑、沿輪廓保留折角
  function smoothAround(g) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z); if (r < 1e-6) continue; const nx = n.getX(i), t = Math.sqrt(Math.max(0, 1 - nx * nx)), k = Math.sign(n.getY(i) * y + n.getZ(i) * z) || 1; n.setXYZ(i, nx, k * t * y / r, k * t * z / r); } return g; }
  const ring = (r0, r1, x0, x1, n) => rev([[r0, x0], [r1, x0], [r1, x1], [r0, x1]], n), rod = (r, x0, x1, n = 28) => new THREE.CylinderGeometry(r, r, x1 - x0, n).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, 0, 0);
  function spring(r, len, turns, w) { const P = []; for (let i = 0; i <= turns * 18; i++) { const a = i / 18 * TAU; P.push(V(len * i / (turns * 18), Math.cos(a) * r, Math.sin(a) * r)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), turns * 18, w, 8); }
  const flatten = list => { const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; };
  function arrow(color, parent, r = 0.08) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.1; }; return g; }
  const CUT = [new THREE.Plane(V(0, 0, -1), 0), new THREE.Plane(V(0, -1, 0), 0)];   // 切掉上前方四分之一
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.75 }), floor = (x, w, y) => { shade.position.set(x, y, 0); shade.scale.set(w, 4.5, 1); };
  const stripes = (g, r, x0, x1, n = 3, col = '#ffffff') => { for (let i = 0; i < n; i++) mesh(new THREE.BoxGeometry(x1 - x0, 0.05, 0.16).translate((x0 + x1) / 2, r + 0.01, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(i / n * TAU)), col, { parent: g }); };
  const hot = new THREE.Color('#ff5a1f'), glowMat = c => { const m = lab.mat(c).clone(); m.userData.c = new THREE.Color(c); return m; }, glow = (m, k) => m.color.copy(m.userData.c).lerp(hot, clamp(k, 0, 1));
  const bracket = (p, x, h, y = 0) => { mesh(new THREE.BoxGeometry(0.4, h, 0.9).translate(0, -h / 2 - 0.3, 0), C.dark, { parent: p }).position.set(x, y, 0); mesh(new THREE.BoxGeometry(0.7, 0.18, 1.6), C.dark, { parent: p }).position.set(x, y - h - 0.3, 0); mesh(rod(0.42, -0.22, 0.22), C.dark, { parent: p }).position.set(x, y, 0); };

  // ==================== 1 兩片圓盤 ====================
  const G1 = grp(), in1 = grp(G1), out1 = grp(G1), mov = grp(G1); G1.add(out1);
  mesh(rod(0.2, -4.2, -0.35), C.steel, { parent: in1 }); mesh(ring(0.05, 2.2, -0.36, 0), C.eng, { parent: in1 }); stripes(in1, 2.2, -0.34, -0.02);
  mesh(new THREE.BoxGeometry(1.5, 1.7, 1.7), C.dark, { parent: G1 }).position.set(-4.6, 0, 0); bracket(G1, -2.4, 2.4); bracket(G1, 2.9, 2.4);
  mesh(rod(0.2, 0.2, 5.6), C.steel, { parent: out1 }); const d1 = grp(out1); mesh(ring(0.22, 2.2, 0.12, 0.42), C.out, { parent: d1 }); stripes(d1, 2.2, 0.14, 0.4);
  const fr1 = mesh(ring(1.32, 2.06, 0.0, 0.12), C.lin, { parent: d1 }); fr1.material = glowMat(C.lin);
  const col1 = grp(mov), sp1 = mesh(spring(0.42, 1, 6, 0.05), C.spr, { parent: G1 }); mesh(ring(0.24, 0.7, 0, 0.22), C.rel, { parent: col1 });
  const hd = grp(col1); mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 12).translate(0, 1.35, 0), C.rel, { parent: hd }).position.x = 0.11; mesh(new THREE.SphereGeometry(0.24, 20, 14), C.force, { parent: hd }).position.set(0.11, 2.2, 0); const ar1 = arrow(C.force, hd, 0.07);
  const drum = grp(out1); mesh(ring(0.2, 1.0, 4.3, 5.0), C.out2, { parent: drum }); stripes(drum, 1.0, 4.32, 4.98); const pads = [1, -1].map(k => mesh(new THREE.BoxGeometry(0.6, 0.32, 1.1), C.lin, { parent: G1 }));
  const L1 = { a: label('引擎側', pt(G1, -0.9, -2.45, 0)), b: label('負載側', pt(G1, 0.6, -2.45, 0)), F: label('', pt(hd, 0.5, 2.55, 0), 'tq-f'), T: label('', pt(G1, 4.1, 1.65, 0)) };
  const w1 = 100 * TAU / 60; let om = 0, a1 = 0, a2 = 0, hist = [], clock = 0;
  const x1 = f => f > 0 ? 1.95 - f / 3500 * 0.75 : 2.3;                          // 推環位置：先靠攏，再壓縮彈簧
  lab.drag(hd, { cursor: 'ew-resize', move: p => { const x = p.x; s.F = x > 2.1 ? 0 : clamp(Math.round((1.95 - x) / 0.75 * 70) * 50, 50, 3500); lab.sync(); } });
  function sim(cap, load, dt, J = 3.2) { const stick = om >= w1 - 1e-3 && cap >= load; if (stick) om = w1; else om = clamp(om + (cap - load) / J * dt, 0, w1); a1 += w1 * 0.35 * dt; a2 += om * 0.35 * dt; clock += dt; hist.push([clock, om * 60 / TAU]); while (hist[0][0] < clock - 6) hist.shift(); return (w1 - om) * cap; }
  function tick1(dt) { const cap = CL.mu * s.F * CL.rm, P = sim(cap, s.TL, dt), f = s.F > 0, gap = f ? 0 : 0.35; in1.rotation.x = a1; out1.rotation.x = a2; d1.position.x = lerp(d1.position.x, gap, 0.3); const xc = x1(s.F), x0 = d1.position.x + 0.42; col1.position.x = lerp(col1.position.x || 2.3, xc, 0.4); sp1.position.x = x0; sp1.scale.x = Math.max(0.2, col1.position.x - x0); sp1.rotation.x = a2;
    ar1.set(V(0.0, 2.2, 0), V(-1, 0, 0), f ? 0.5 + s.F / 3500 * 1.6 : 0); glow(fr1.material, P / 500); pads.forEach((m, i) => m.position.set(4.65, (i ? -1 : 1) * (1.19 - s.TL / 90 * 0.02), 0));
    L1.F.set(f ? `壓緊力 <b>${fmt(s.F)} N</b>` : '往左推'); L1.T.set(`煞車片：負載 <b>${fmt(s.TL)} N·m</b>`); const n = om * 60 / TAU; cmpv(cap, s.TL, 110); const lock = om >= w1 - 1e-3;
    lab.put('cl-say', !f ? '兩盤分開，右盤不動。' : lock ? `可傳 ${fmt(cap)} N·m，大於負載 ${fmt(s.TL)} N·m：<b>同速，沒有打滑</b>。` : cap > s.TL ? '摩擦扭矩大於負載，右盤正在加速：<b>打滑中</b>。' : `可傳 ${fmt(cap)} N·m，不夠帶動 ${fmt(s.TL)} N·m：<b>一直打滑</b>。`); void n;
    plot(lab.q('cl-cv1'), { x: [clock - 6, clock], y: [0, 120], yt: [0, 50, 100], yl: 'rpm', xl: '最近 6 秒', s: [{ p: [[clock - 6, 100], [clock, 100]], c: '#e8890c' }, { p: hist, c: '#3b6fd6' }] }); }
  function cmpv(a, b, mx) { mx = Math.max(mx, a, b); for (const [id, v] of [['cl-c', a], ['cl-d', b]]) { const e = lab.q(id); if (e) e.style.width = Math.max(0.5, v / mx * 100) + '%'; lab.put(id + 'v', `${fmt(v)} N·m`); } }

  // ==================== 2 多片 ====================
  const G2 = grp(), in2 = grp(G2), out2 = grp(G2), st2 = grp(G2); let key2 = '', fr2 = [], kn2 = null; const TH = 0.2, GP = 0.1; const lin2 = glowMat(C.lin);
  const L2 = { n: label('', pt(G2, 0, 0, 0)), F: label('', pt(G2, 0, 0, 0), 'tq-f'), e: label('引擎側', pt(G2, -3.4, 0.55, 0)), o: label('變速箱側', pt(G2, 4.1, 0.55, 0)) }, ar2 = [arrow(C.force, G2, 0.08), arrow(C.force, G2, 0.08)];
  const U = 0.1 / 1.69;                                                              // m／場景單位
  const clear = g => { for (const m of [...g.children]) { if (m === kn2) continue; m.removeFromParent(); m.traverse(o => o.geometry && o.geometry.dispose()); } };
  function build2() { const k = s.n + '|' + s.rm; if (k === key2) return; key2 = k; clear(in2); clear(out2); fr2 = []; const n = +s.n, r = s.rm / 1000 / U, ri = r * 0.76, ro = r * 1.24, p = TH + GP, x = -n * p / 2, R = ro + 0.28;
    const xe = x + (n + 1) * p + 0.12, xb = x - 0.55; mesh(rod(0.2, -4, xb), C.steel, { parent: in2 }); mesh(rev([[0.05, xb], [R + 0.18, xb], [R + 0.18, xe], [R, xe], [R, xb + 0.2], [0.05, xb + 0.2]]), C.eng, { parent: in2, cut: true });
    mesh(rod(0.2, x + p - 0.1, 4.6), C.steel, { parent: out2 }); mesh(rod(0.42, x + p - 0.15, xe + 0.1), C.out2, { parent: out2 });
    for (let i = 0; i <= n; i++) { const a = x + i * p, drv = i % 2 === 0; mesh(drv ? ring(ri * 0.94, R + 0.02, a, a + TH) : ring(0.42, ro, a, a + TH), drv ? C.eng2 : C.out, { parent: drv ? in2 : out2, cut: true }); if (i < n) { const f = mesh(ring(ri, ro, a + TH + 0.012, a + TH + GP - 0.012), C.lin, { parent: drv ? out2 : in2, cut: true }); fr2.push(f); } }
    fr2.forEach(f => { f.material = matC2; });
    L2.n.at.position.set((x + xe) / 2 - 0.6, -R - 0.55, 0); G2.userData = { xe, x, R, ro, r }; if (!kn2) { kn2 = grp(G2); mesh(new THREE.SphereGeometry(0.2, 20, 14), C.force, { parent: kn2 }); const u = arrow(C.force, kn2, 0.05), d = arrow(C.force, kn2, 0.05); u.set(V(0, 0), V(0, 1), 0.6); d.set(V(0, 0), V(0, -1), 0.6); lab.drag(kn2, { cursor: 'ns-resize', move: q => { s.rm = clamp(Math.round((Math.abs(q.y) - 0.85) / 1.24 * U * 1000), 60, 120); lab.sync(); }, end: () => lab.frame() }); }
    kn2.position.set(x + p * (n / 2) + 0.1, -0, 0); kn2.position.y = R + 0.75; }
  const matC2 = (() => { const m = mesh(ring(1, 1.1, 0, 0.1), C.lin, { parent: st2, cut: true }); st2.visible = false; const c = m.material.clone(); c.userData.c = new THREE.Color(C.lin); lab.cutExtra(c); return c; })();
  function tick2(dt) { build2(); const cap = +s.n * CL.mu * s.F2 * s.rm / 1000, P = sim(cap, ENG.Tmax, dt, 6), u = G2.userData; in2.rotation.x = a1; out2.rotation.x = a2; glow(matC2, P / 900); const l = 0.6 + s.F2 / 3500 * 1.5;
    ar2[0].set(V(u.xe + 0.15 + l, 1.0, 0), V(-1, 0, 0), l); ar2[1].set(V(u.xe + 0.15 + l, -1.0, 0), V(-1, 0, 0), l); L2.F.at.position.set(u.xe + 0.6, 1.45, 0); L2.F.set(`壓緊力 <b>${fmt(s.F2)} N</b>`); L2.n.set(`<b>${s.n}</b> 個摩擦面 · 平均半徑 <b>${fmt(s.rm / 10, 1)} cm</b>`);
    cmpv(cap, ENG.Tmax, 160); const lock = om >= w1 - 1e-3, one = CL.mu * s.F2 * s.rm / 1000; lab.put('cl-say', `每一面 ${fmt(one)} N·m，共 ${s.n} 面 ${fmt(cap)} N·m。` + (lock ? '<b>足以傳遞 108 N·m</b>。' : cap > ENG.Tmax ? '輸出軸正在加速。' : `還差 ${fmt(ENG.Tmax - cap)} N·m，<b>打滑</b>。`)); }

  // ==================== 3–5 CAD 離合器 ====================
  const G3 = grp(), S3 = grp(G3); S3.scale.setScalar(K); S3.rotation.y = Math.PI; S3.position.set(X0 * K, -Y0 * K, 0); let cad = null; const msg = label('載入 CAD 零件…', pt(scene, -0.8, 0, 0)); msg.on = false;
  const Q = {}; const FK = { x: -6.55, y: -2.85 }, ARM = 0.44;
  function buildCad(c) {
    const at = () => grp(S3, 0, Y0, 0), M = (p, n, col, cut) => mesh(c.geometry(n), col, { parent: p, cut });
    Q.fly = at(); const f0 = grp(Q.fly, -5.78, 0, 0); M(f0, 'flywheel', C.eng, true); M(f0, 'ring_gear', C.eng2, true); mesh(rod(0.16, 0, 0.55), C.steel, { parent: f0 });
    Q.disc = at(); Q.face = grp(Q.disc, -5.9, 0, 0); const fc = c.geometry('clutch_facing').clone().translate(5.9, 0, 0); const fm = mesh(fc, C.lin, { parent: Q.face, cut: true }); Q.lin = fm.material = fm.material.clone(); Q.lin.userData.c = new THREE.Color(C.lin); lab.cutExtra(Q.lin); M(Q.disc, 'clutch_plate', C.out, true); M(Q.disc, 'damper_springs', C.spr); Q.shaft = at(); mesh(rod(0.09, -7.6, -5.86), C.out2, { parent: Q.shaft });
    Q.plate = at(); M(Q.plate, 'pressure_plate', C.eng2, true);
    Q.spr = at(); Q.sp = mesh(c.geometry('clutch_springs'), C.spr, { parent: Q.spr }); Q.sp.position.x = -6.27;
    Q.cover = at(); Q.cvS = M(Q.cover, 'clutch_cover', C.eng, true); Q.cvG = mesh(c.geometry('clutch_cover'), C.eng, { parent: Q.cover, op: 0.16 }); Q.cvG.material = Q.cvG.material.clone(); lab.cutExtra(Q.cvG.material);
    Q.lev = at(); Q.levers = [0, 1, 2].map(k => { const a = grp(Q.lev); a.rotation.x = k / 3 * TAU + Math.PI / 6; const b = grp(a, -6.32, LEVER.rPiv, 0); M(b, 'release_lever', '#d9a05b'); return b; });
    Q.brg = at(); M(Q.brg, 'release_ring', C.rel); M(Q.brg, 'release_carrier', '#b9b1de');
    Q.fork = grp(S3, FK.x, FK.y, 0); M(Q.fork, 'release_fork', C.rel); Q.arm = grp(Q.fork, 0, 0, -1.28); mesh(new THREE.BoxGeometry(0.07, 0.46, 0.05).translate(0, -0.2, 0), C.rel, { parent: Q.arm }); Q.armEnd = pt(Q.arm, 0, -0.38, -0.05); Q.arm.visible = false;
    Q.g = [[Q.fly], [Q.disc, Q.shaft], [Q.plate], [Q.spr], [Q.cover], [Q.lev], [Q.brg], [Q.fork]]; Q.off = Q.g.map(() => 1); Q.vis = Q.g.map(() => 0);
    Q.lab = PARTS.map((p, i) => label(p[0], pt(S3, [-5.7, -5.93, -6.05, -6.17, -6.24, -6.4, -6.5, -6.62][i], Y0, 0)));
    Q.g.forEach((g, i) => g.forEach(o => lab.drag(o, { start: p => { selPart(i); Q.dx = p.x - s.ex * (-K * EXO[i] || 4); }, move: p => { if (lab.step === 2) { s.ex = clamp((p.x - Q.dx) / (-K * EXO[i] || 4), 0, 1); lab.sync(); } }, cursor: 'pointer' })));
    cad = c; }
  const EXO = [0.55, 0, -0.42, -0.85, -1.15, -1.6, -2.0, -2.45];            // 拆開時各零件沿軸的位移（CAD 座標）
  function selPart(i) { s.sel = i; if (i >= s.parts) s.parts = i + 1; lab.put('cl-desc', `<b>${PARTS[i][0]}</b>（${PARTS[i][1]}）：${PARTS[i][2]}`); lab.info.querySelectorAll('#cl-parts button').forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.classList.toggle('off', k >= s.parts); }); nx.hidden = lab.step !== 2 || s.parts >= 8; if (s.parts < 8) nx.textContent = `＋ 裝上${PARTS[s.parts][0]}`; lab.dirty(); }
  // 踏板（場景座標）：拉桿接到分離叉的拉臂
  const P4 = grp(); const pz = 3.45, PX = 6.1, ped = grp(P4, PX, -1.2, pz); mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20).rotateX(Math.PI / 2), C.dark, { parent: ped }); { const c = new THREE.CatmullRomCurve3([V(0, 0), V(0.05, 1.1), V(-0.45, 2.1), V(-1.0, 2.55)]); mesh(new THREE.TubeGeometry(c, 30, 0.1, 10), C.rel, { parent: ped }); mesh(new THREE.BoxGeometry(0.18, 0.85, 0.8).rotateZ(0.95), C.force, { parent: ped }).position.set(-1.12, 2.62, 0); mesh(new THREE.BoxGeometry(0.18, 1.0, 0.16).translate(0, -0.45, 0), C.rel, { parent: ped }); }
  const pedEnd = pt(ped, 0, -0.85, 0), link = grp(P4), lk = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 12).translate(0, 0.5, 0), C.rel, { parent: link }), foot = arrow(C.force, P4, 0.09);
  const L4 = { p: label('踏板', pt(ped, -0.6, 3.1, 0)), r: label('拉桿', pt(P4, 2.8, -2.65, pz)), g: label('', pt(G3, wx(-5.98) + 0.2, 2.65, 0), 'tq-f') };
  lab.drag(ped, { start: p => { Q.py = Math.atan2(p.y + 1.2, p.x - PX) - pedA(s.ped); }, move: p => { s.ped = clamp((Math.atan2(p.y + 1.2, p.x - PX) - Q.py) / pedA(1), 0, 1); if (lab.step === 4) s.play = false; lab.sync(); } });
  const pedA = q => q * 0.42;
  function poseCad(q, run, slipK) { if (!cad) return; const e = lab.step === 2 ? s.ex : 0, rpA = run;
    const d = Math.max(0, -0.03 + q * 0.2), dB = -0.03 + q * 0.2, th = d / (LEVER.rPiv - LEVER.rIn), p = d * (LEVER.rOut - LEVER.rPiv) / (LEVER.rPiv - LEVER.rIn), pOff = Math.max(0, -0.03 + CLP.off * 0.2) * 0.657, cush = Math.min(p, pOff), gap = Math.max(0, p - pOff);
    Q.g.forEach((g, i) => { const on = lab.step > 2 || i < s.parts ? 1 : 0; Q.vis[i] = on ? 1 : 0; if (!on) Q.off[i] = 1; const x = EXO[i] * e - Q.off[i] * (i ? 2.4 : 0); g.forEach(o => { o.visible = !!on; o.position.x = (i === 7 ? FK.x : 0) + x; }); });
    Q.plate.position.x -= p; Q.disc.position.x -= gap / 2; Q.brg.position.x += dB; Q.levers.forEach(l => { l.rotation.z = th; }); Q.sp.scale.x = (0.19 - p) / 0.19; Q.face.scale.x = 1 + cush / 0.06; Q.fork.rotation.z = -Math.asin(clamp(dB / ARM, -0.2, 0.9));
    for (const g of [Q.fly, Q.plate, Q.spr, Q.cover, Q.lev]) g.rotation.x = -rpA[0]; for (const g of [Q.disc, Q.shaft]) g.rotation.x = -rpA[1]; glow(Q.lin, slipK); return gap; }
  function linkage(q) { ped.rotation.z = pedA(q); ped.updateMatrixWorld(true); S3.updateMatrixWorld(true); const a = Q.armEnd.getWorldPosition(V(0, 0)), b = pedEnd.getWorldPosition(V(0, 0)), dir = b.clone().sub(a); link.position.copy(a); lk.scale.y = dir.length(); link.quaternion.setFromUnitVectors(V(0, 1), dir.normalize()); const pf = ped.localToWorld(V(-1.3, 3.0, 0)), f = pedForce(q); foot.set(pf.clone().add(V(-0.0, 0.0, 0)).addScaledVector(V(0.75, 0.65, 0).normalize(), 0.35 + f / 170), V(-0.75, -0.65, 0).normalize(), q > 0.01 ? 0.35 + f / 170 : 0); }
  let r3 = [0, 0];
  function tick3(dt) { if (!cad) return; let mv = false; Q.off.forEach((o, i) => { if (i < s.parts && o > 0) { Q.off[i] = o < 0.004 ? 0 : o * Math.pow(0.002, dt); mv = true; } }); if (s.play && s.ex < 0.02) { r3[0] += dt * 0.7; r3[1] += dt * 0.7; } poseCad(0, r3, 0); Q.lab.forEach((l, i) => { l.on = i < s.parts && (s.ex > 0.25 || i === s.sel) && Q.off[i] < 0.1; l.at.position.x = [-5.7, -5.93, -6.05, -6.17, -6.24, -6.4, -6.5, -6.62][i] + EXO[i] * s.ex; l.at.position.y = Y0 + (i % 2 ? -1 : 1) * [1.14, 0.98, 1.02, 0.9, 1.16, 0.95, 0.42, 0.55][i] - (i % 2 ? 0.05 : 0); }); return mv; }
  const capOf = q => CL.mu * CL.F * CL.n * CL.rm * clampK(q), pedForce = q => { const t = Math.max(0, q - CLP.free) * PED.travel / PED.ratio; return q <= CLP.free ? PED.ret * q / CLP.free : (CL.F + PED.kSpr * t) / PED.ratio + PED.ret; }, liftMM = q => Math.max(0, q - CLP.off) * PED.travel / PED.ratio;
  function tick4(dt) { if (!cad) return; const q = s.ped, cap = capOf(q); const tgt = cap >= 60 ? 1 : cap / 60; om = lerp(om, tgt, Math.min(1, dt * 3)); if (s.play) { r3[0] += dt * 1.6; r3[1] += dt * 1.6 * om; } const gap = poseCad(q, r3, cap > 0 && om < 0.97 ? 0.5 : 0); linkage(q); L4.g.on = gap > 0; L4.g.set('兩面都空出來'); void gap;
    lab.put('cl-t4', `${fmt(cap)} N·m`); lab.put('cl-g4', `${fmt(liftMM(q), 1)} mm`); lab.put('cl-say', q <= CLP.free ? '自由行程：完全接合。' : q < CLP.off ? '<b>半離合</b>：壓緊力變小，超過可傳扭矩就會打滑。' : '<b>完全分離</b>：飛輪照轉，變速箱輸入軸不再受力。');
    const pts = f => Array.from({ length: 101 }, (_, i) => [i, f(i / 100)]); plot(lab.q('cl-cv4'), { x: [0, 100], y: [0, 250], xt: [0, 50, 100], yt: [0, 100, 200], xl: '踏板行程 %', area: [[0, 15, 'rgba(134,142,150,.12)', '自由'], [15, 55, 'rgba(232,89,12,.09)', '半離合'], [55, 100, 'rgba(134,142,150,.05)', '分離']], s: [{ p: pts(capOf), c: '#e8590c' }, { p: pts(pedForce), c: '#1971c2', dash: [6, 4] }], dots: [[q * 100, cap, '#e8590c'], [q * 100, pedForce(q), '#1971c2']] }); }

  // ==================== 5 起步 ====================
  let run5 = null, key5 = '', hold = 0, dist = 0; const G5 = grp(), tr5 = grp(G5);
  { mesh(new THREE.BoxGeometry(12, 0.12, 1.6), C.board, { parent: G5 }).position.set(-0.3, -4.62, 0.4); for (let i = 0; i < 12; i++) mesh(new THREE.BoxGeometry(0.05, 0.02, 1.6), C.dark, { parent: G5, line: false }).position.set(-6 + i, -4.55, 0.4);
    mesh(new THREE.BoxGeometry(1.0, 0.3, 0.34), '#d9793a', { parent: tr5 }).position.set(-0.45, 0.62, 0.4); mesh(new THREE.BoxGeometry(0.7, 0.36, 0.4), C.dark, { parent: tr5 }).position.set(0.32, 0.5, 0.4); mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), C.lin, { parent: tr5 }).position.set(0.42, 0.86, 0.4); mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), C.lin, { parent: tr5 }).position.set(-0.55, 0.95, 0.4);
    tr5.position.y = -4.55; tr5.userData.w = [[0.42, 0.45, 0.75], [0.42, 0.45, 0.05], [-0.72, 0.24, 0.66], [-0.72, 0.24, 0.14]].map(([x, r, z]) => { const g = grp(tr5, x, r, z); mesh(new THREE.CylinderGeometry(r, r, 0.2, 28).rotateX(Math.PI / 2), C.lin, { parent: g }); mesh(new THREE.BoxGeometry(r * 1.5, 0.07, 0.22), C.eng2, { parent: g }); return [g, r]; }); }
  const L5 = { v: label('', pt(tr5, 0.6, 1.25, 0.4)), h: label('', pt(G3, -0.9, 3.1, 0), 'tq-f') };
  function launch() { const k = [s.rel, s.gear, s.n0, s.pull].join(); if (k === key5) return run5; key5 = k; const i = Math.abs(GEAR_I[s.gear]) * BEVEL * FINAL, Jv = VEH.m * VEH.r ** 2 / i ** 2 / VEH.eta, Tr = (VEH.crr * VEH.m * 9.81 + s.pull) * VEH.r / i / VEH.eta, dt = 0.002, end = s.rel + 2, out = []; let we = s.n0 * TAU / 60, wd = 0, E = 0, x = 0, ts = null, lock = false, stall = false, nMin = s.n0;
    for (let j = 0, t = 0; t <= end; j++, t += dt) { const q = 0.6 * Math.max(0, 1 - t / s.rel), cap = capOf(q), n = we * 60 / TAU, Te = n < 200 ? 0 : Tfull(clamp(n, ENG.idle, ENG.rated)) * clamp((s.n0 + LA.droop - n) / LA.droop, 0, 1), need = (Te * Jv + Tr * LA.Je) / (LA.Je + Jv); if (lock && cap < need) lock = false; if (!lock && we - wd < 0.3 && cap >= need && t > 0.01) { lock = true; if (ts === null) ts = t; } let pw = 0;
      if (lock) we = wd = Math.max(0, we + (Te - Tr) / (LA.Je + Jv) * dt); else { const Tc = cap * Math.sign(we - wd); pw = Math.abs(Tc * (we - wd)); E += pw * dt; we += (Te - Tc) / LA.Je * dt; if (we > 0 && (Tc > Tr || wd > 0)) wd = Math.max(0, wd + (Tc - Tr) / Jv * dt); } if (we <= 0) { we = 0; stall = true; } x += wd / i * VEH.r * dt; nMin = Math.min(nMin, we * 60 / TAU); if (j % 10 === 0) out.push([t, we * 60 / TAU, wd * 60 / TAU, E, pw, q, x, wd / i * VEH.r * 3.6]); }
    run5 = { out, E, ts, stall: stall || nMin < 300, end, nMin }; return run5; }
  function tick5(dt) { const L = launch(); if (s.play && !(lab.dragging)) { if (s.t >= L.end) { hold += dt; if (hold > 1.6) { s.t = 0; hold = 0; } } else s.t = Math.min(L.end, s.t + dt * 0.6); } const o = L.out[Math.min(L.out.length - 1, Math.round(s.t / 0.02))]; if (s.play) { r3[0] += dt * o[1] / 1500 * 4; r3[1] += dt * o[2] / 1500 * 4; } s.ped = o[5];
    if (cad) { poseCad(o[5], r3, o[4] / 12000); linkage(o[5]); } const px = 3.4 - clamp(o[6] * 1.1, 0, 7.6); tr5.position.x = px; tr5.userData.w.forEach(([g, r]) => { g.rotation.z = o[6] * 1.1 / r; }); L5.v.set(`${fmt(o[7], 1)} km/h`); L5.h.set(`摩擦熱 <b>${fmt(o[3] / 1000, 1)} kJ</b>`); L5.h.on = o[3] > 50;
    const T = lab.q('cl-t'); if (T) { T.value = s.t / L.end; lab.put('o-cl-t', `${fmt(s.t, 2)} s`); } lab.put('cl-q', `${fmt(L.E / 1000, 1)} kJ`); lab.put('cl-ts', L.stall ? '熄火' : L.ts === null ? '未結束' : `${fmt(L.ts, 2)} s`);
    lab.put('cl-say', L.stall ? `<b>引擎熄火</b>：放得太快，轉速被拉到 ${fmt(L.nMin)} rpm。` : L.ts === null ? '放開後仍在打滑。' : `打滑 ${fmt(L.ts, 2)} 秒，引擎最低 ${fmt(L.nMin)} rpm${L.nMin < ENG.idle ? '，<b>低於怠速 750 rpm，容易熄火</b>' : ''}。`); lab.put('cl-heat', `這次的 ${fmt(L.E / 1000, 1)} kJ 若全部留在約 10 kg 的鑄鐵（飛輪表層與壓板，估計值），溫度約升高 ${fmt(L.E / 10 / 460, 1)} °C。一次起步不多，連續起步或半離合行駛才會累積到燒片。`);
    const yM = Math.ceil((s.n0 + 200) / 500) * 500; plot(lab.q('cl-cv5'), { x: [0, L.end], y: [0, yM], xt: Array.from({ length: Math.floor(L.end) + 1 }, (_, i) => i), yt: [0, yM / 2, yM], xl: '時間 s', area: L.ts ? [[0, L.ts, 'rgba(232,89,12,.09)', '打滑']] : [], s: [{ p: L.out.map(a => [a[0], a[1]]), c: '#e8890c' }, { p: L.out.map(a => [a[0], a[2]]), c: '#3b6fd6' }], v: s.t, dots: [[s.t, o[1], '#e8890c'], [s.t, o[2], '#3b6fd6']] }); }

  // ==================== 6 型式 ====================
  // 螺旋彈簧：直線；膜片彈簧：Almen–László
  const coilF = x => Math.max(0, CL.F + PED.kSpr * x), DS = { De: 230, Di: 180, t: 2.6, h: 5.0 }, diaRaw = d => { const a = DS.De / DS.Di, K1 = ((a - 1) / a) ** 2 / ((a + 1) / (a - 1) - 2 / Math.log(a)) / Math.PI; return 4 * 206000 / (1 - 0.09) * DS.t * d / (K1 * DS.De ** 2) * ((DS.h - d) * (DS.h - d / 2) + DS.t ** 2); };
  let dS = 0; { let best = 1e9; for (let d = 2.5; d < 7; d += 0.01) { const e = Math.abs(diaRaw(d) - diaRaw(d - 2)); if (e < best && diaRaw(d + 0.01) < diaRaw(d)) { best = e; dS = d; } } }   // 新品接合點選在頂點右側，磨耗 2 mm 後壓緊力和新品相同
   const diaK = CL.F / diaRaw(dS), diaF = x => diaRaw(Math.max(0, dS + x)) * diaK;   // x：從新品接合位置再壓縮的量（mm）
  const D6 = grp(S3.parent), dia = grp(); G3.add(dia); let diaM = null;
  function buildDia() { const nF = 18, pos = [], rP = 0.62, pr = [[0.2, 0.013], [0.56, 0.016], [0.66, 0.018], [0.81, 0.018]]; const q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d); const P = (r, a, side) => [(rP - r), Math.cos(a) * r, Math.sin(a) * r].map((v, i) => i ? v : v + side / 0.3);
    for (let i = 0; i < nF; i++) { const a0 = i / nF * TAU, sub = 4; for (let k = 0; k < 3; k++) { const slot = k === 0, g0 = slot ? 0.17 : 0, aA = a0 + g0 / 2 * TAU / nF, aB = a0 + (1 - g0 / 2) * TAU / nF; for (let j = 0; j < sub; j++) { const u = lerp(aA, aB, j / sub), v = lerp(aA, aB, (j + 1) / sub), [r0, t0] = pr[k], [r1, t1] = pr[k + 1]; q(P(r0, u, t0), P(r1, u, t1), P(r1, v, t1), P(r0, v, t0)); q(P(r0, v, -t0), P(r1, v, -t1), P(r1, u, -t1), P(r0, u, -t0)); if (k === 0) q(P(r0, u, t0), P(r0, v, t0), P(r0, v, -t0), P(r0, u, -t0)); if (k === 2) q(P(r1, u, t1), P(r1, u, -t1), P(r1, v, -t1), P(r1, v, t1)); if (slot && j === 0) q(P(r0, u, t0), P(r0, u, -t0), P(r1, u, -t1), P(r1, u, t1)); if (slot && j === sub - 1) q(P(r0, v, t0), P(r1, v, t1), P(r1, v, -t1), P(r0, v, -t0)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.scale(1, K, K); diaM = mesh(g, C.spr, { parent: dia }); diaM.position.x = wx(-6.17); const cv = mesh(rev([[0.95, -5.9], [1.06, -5.9], [1.06, -5.94], [1.0, -5.94], [1.0, -6.26], [0.66, -6.26], [0.66, -6.225], [0.95, -6.225]].map(([r, x]) => [r * K, wx(x)])), C.eng, { parent: dia, cut: true }); dia.userData.cv = cv; mesh(ring(0.585 * K, 0.615 * K, wx(-6.225), wx(-6.255)), C.eng2, { parent: dia, cut: true }); }
  // 兩段式
  const GD = grp(), dD = {}; { const R = 2.2, X = [-1.5, -1.1, -0.42, -0.1, 0.58, 0.9]; dD.e = grp(GD); mesh(rod(0.22, -3.2, -1.5), C.steel, { parent: dD.e }); mesh(rev([[0.05, -1.75], [R + 0.5, -1.75], [R + 0.5, 1.75], [0.9, 1.75], [0.9, 1.6], [R + 0.28, 1.6], [R + 0.28, -1.3], [0.05, -1.3]]), C.eng, { parent: dD.e, cut: true }); mesh(ring(1.15, R + 0.3, -0.2, 0.06), C.eng, { parent: dD.e, cut: true });
    const mkD = (c, r) => { const g = grp(GD); mesh(ring(r, R, -0.05, 0.05), c, { parent: g, cut: true }); for (const k of [-1, 1]) mesh(ring(1.35, R, k * 0.05, k * 0.15), C.lin, { parent: g, cut: true }); mesh(ring(r - 0.12, r + 0.3, -0.2, 0.2), c, { parent: g, cut: true }); return g; };
    dD.a = mkD(C.out, 0.3); dD.b = mkD(C.pto, 0.55); mesh(rod(0.2, -1.2, 4.9), C.out, { parent: dD.as = grp(GD) }); mesh(ring(0.3, 0.44, 0.0, 3.6), C.pto, { parent: dD.bs = grp(GD) }); stripes(dD.as, 0.2, 3.7, 4.2, 2); stripes(dD.bs, 0.44, 2.3, 3.4, 2);
    dD.pa = grp(GD); mesh(ring(1.3, R + 0.2, 0, 0.24), C.eng2, { parent: dD.pa, cut: true }); dD.pb = grp(GD); mesh(ring(1.3, R + 0.2, 0, 0.24), C.eng2, { parent: dD.pb, cut: true });
    // 輸出：行走 = 車輪、PTO = 刀具
    mesh(new THREE.TorusGeometry(0.75, 0.24, 12, 40).rotateY(Math.PI / 2), C.lin, { parent: dD.as }).position.x = 4.9; mesh(new THREE.BoxGeometry(0.12, 1.4, 0.2), C.out, { parent: dD.as }).position.x = 4.9; for (const k of [0, 1]) mesh(new THREE.BoxGeometry(0.1, 1.7, 0.26).rotateX(k * Math.PI / 2), C.pto, { parent: dD.bs }).position.x = 3.6; void X; }
  const LD = [label('行走摩擦片', pt(GD, -1.3, -3.05, 0)), label('PTO 摩擦片', pt(GD, 0.5, -3.05, 0)), label('', pt(GD, 4.6, 1.35, 0)), label('', pt(GD, 3.1, -1.35, 0))];
  // 濕式多片
  const GW = grp(), dW = { d: [], f: [] }; { const R = 1.75; dW.e = grp(GW); mesh(rod(0.22, -3.8, -2.2), C.steel, { parent: dW.e }); mesh(rev([[0.5, -2.4], [R + 0.4, -2.4], [R + 0.4, 1.7], [0.7, 1.7], [0.7, 1.5], [R + 0.2, 1.5], [R + 0.2, -2.2], [0.5, -2.2]]), C.eng, { parent: dW.e, cut: true }); dW.o = grp(GW); mesh(rod(0.22, -1.4, 4.4), C.out2, { parent: dW.o }); mesh(rod(0.62, -1.2, 1.3), C.out, { parent: dW.o }); stripes(dW.o, 0.22, 2.6, 3.8, 2);
    for (let i = 0; i < 5; i++) dW.d.push(mesh(ring(0.95, R + 0.2, 0, 0.1), C.eng2, { parent: dW.e, cut: true })); for (let i = 0; i < 4; i++) { const g = grp(dW.o); mesh(ring(0.62, R, 0.03, 0.09), C.out, { parent: g, cut: true }); mesh(ring(1.0, R, 0, 0.12), '#a98a5c', { parent: g, cut: true }); dW.f.push(g); }
    dW.p = mesh(rev([[0.62, 0], [R + 0.18, 0], [R + 0.18, 0.35], [1.0, 0.35], [1.0, 0.2], [0.62, 0.2]]), C.rel, { parent: dW.e, cut: true }); dW.oil = mesh(ring(0.64, R + 0.17, 0, 1), C.oil, { parent: dW.e, cut: true });
    const N = 90, P = new Float32Array(N * 3); dW.dr = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3)), new THREE.PointsMaterial({ color: '#d99a1e', size: 0.17, transparent: true, opacity: 0.9 })); dW.dp = Array.from({ length: N }, () => [Math.random(), Math.random() * TAU, Math.random() * 2.4 - 1.1]); GW.add(dW.dr); mesh(new THREE.BoxGeometry(5.6, 1.3, 4.6), C.oil, { parent: GW, op: 0.4 }).position.set(-0.3, -2.05, 0); }
  const LW = [label('油壓活塞', pt(GW, -2.2, 2.5, 0)), label('', pt(GW, 2.6, 0.75, 0)), label('冷卻油', pt(GW, 1.2, -1.95, 2.3))];
  let o6 = [1, 1], a6 = [0, 0, 0];
  function tick6(dt) { const T = s.type, q = s.p6, spin = s.play ? dt * 1.6 : 0; a6[0] += spin;
    if (T === 'coil' || T === 'dia') { const x = Math.max(0, q - CLP.free) * PED.travel / PED.ratio, xx = x - s.wear, f = T === 'coil' ? coilF : diaF, Fn = f(-s.wear), Fx = f(xx), cap = CL.mu * Fn * 2 * CL.rm * clampK(q); o6[0] = lerp(o6[0], cap > 60 ? 1 : cap / 60, Math.min(1, dt * 3)); a6[1] += spin * o6[0];
      if (cad) { poseCad(q, [a6[0], a6[1]], 0); Q.plate.position.x += 0.02 * s.wear; Q.face.scale.x *= 1 - s.wear * 0.17; const dd = T === 'dia'; for (const g of [Q.spr, Q.lev, Q.cover]) g.visible = !dd; Q.arm.visible = false; if (dd) { const d = Math.max(0, -0.03 + q * 0.2); diaM.scale.x = 0.30 * K * (0.62 - d * 1.15 + s.wear * 0.05); dia.rotation.x = a6[0]; Q.brg.position.x = -0.03 + d - 0.075 + 0.0; } }
      const pts = g => Array.from({ length: 64 }, (_, i) => { const v = -2.5 + i * 0.12; return [v, g(v)]; }); plot(lab.q('cl-cv6'), { x: [-2.2, 5], y: [0, 6000], xt: [-2, 0, 2, 4], yt: [0, 2000, 4000, 6000], yl: '彈簧力 N', xl: '壓縮量（0 = 新品接合）mm', area: [[-2, 0, 'rgba(134,142,150,.12)', '磨耗'], [0, 4.76, 'rgba(232,89,12,.06)', '踩踏板']], s: [{ p: pts(T === 'coil' ? diaF : coilF), c: '#9aa5b1', dash: [5, 4] }, { p: pts(f), c: '#e8590c' }], dots: [[xx, Fx, '#e8590c']] });
      lab.put('cl-a', `${fmt(Fx)} N`); lab.put('cl-b', `${fmt(cap)} N·m`); }
    if (T === 'dual') { const a = 1 - clamp((q - 0.1) / 0.3, 0, 1), b = 1 - clamp((q - 0.6) / 0.3, 0, 1); o6[0] = lerp(o6[0], a > 0.4 ? 1 : 0, Math.min(1, dt * 2.5)); o6[1] = lerp(o6[1], b > 0.4 ? 1 : 0, Math.min(1, dt * 2.5)); a6[1] += spin * o6[0]; a6[2] += spin * o6[1]; for (const g of [dD.e, dD.pa, dD.pb]) g.rotation.x = a6[0]; dD.a.rotation.x = dD.as.rotation.x = a6[1]; dD.b.rotation.x = dD.bs.rotation.x = a6[2];
      const ga = clamp((q - 0.1) / 0.4, 0, 1) * 0.22, gb = clamp((q - 0.6) / 0.4, 0, 1) * 0.22; dD.a.position.x = -1.15 + ga / 2; dD.pa.position.x = -1.0 + ga; dD.b.position.x = 0.21 + gb / 2; dD.pb.position.x = 0.36 + gb;
      LD[2].set(o6[0] > 0.5 ? '車輪：<b>轉動</b>' : '車輪：<b>停止</b>'); LD[3].set(o6[1] > 0.5 ? 'PTO：<b>轉動</b>' : 'PTO：<b>停止</b>'); lab.put('cl-a', a > 0.4 ? '接合' : '分離'); lab.put('cl-b', b > 0.4 ? '接合' : '分離'); const f = (c, w) => [[0, 100], [c * 100, 100], [(c + w) * 100, 0], [100, 0]];
      plot(lab.q('cl-cv6'), { x: [0, 100], y: [0, 120], xt: [0, 50, 100], yt: [0, 100], yl: '接合程度 %', xl: '踏板行程 %', area: [[40, 60, 'rgba(47,143,108,.12)', '車停、PTO 轉']], s: [{ p: f(0.1, 0.3), c: '#3b6fd6' }, { p: f(0.6, 0.3), c: '#2f8f6c' }], dots: [[q * 100, a * 100, '#3b6fd6'], [q * 100, b * 100, '#2f8f6c']] }); }
    if (T === 'wet') { const F = Math.max(0, s.bar - 1) * 1e5 * 0.006, cap = 0.1 * F * 8 * 0.06, k = Math.min(1, s.bar), pk = 0.1, g = lerp(0.075, 0.004, k), x0 = lerp(-1.62, -1.45, k); o6[0] = lerp(o6[0], clamp(cap / ENG.Tmax, 0, 1), Math.min(1, dt * 3)); a6[1] += spin * o6[0]; dW.e.rotation.x = a6[0]; dW.o.rotation.x = a6[1]; const P = x0 + 0.35; dW.p.position.x = x0; dW.oil.position.x = -2.2; dW.oil.scale.x = Math.max(0.02, x0 + 2.2); dW.d.forEach((m, i) => { m.position.x = P + g + i * (pk + 0.12 + 2 * g); }); dW.f.forEach((m, i) => { m.position.x = P + 2 * g + pk + i * (pk + 0.12 + 2 * g); });
      const A3 = dW.dr.geometry.attributes.position; dW.dp.forEach((d, i) => { if (s.play) d[0] = (d[0] + dt * 0.55) % 1; const r = 0.65 + d[0] * 1.35, a = d[1] + a6[0] * 0.6; A3.setXYZ(i, d[2], Math.cos(a) * r, Math.sin(a) * r); }); A3.needsUpdate = true; LW[1].set(`輸出 <b>${fmt(o6[0] * 100)}%</b> 轉速`);
      lab.put('cl-a', `${fmt(cap)} N·m`); lab.put('cl-b', `${fmt(o6[0] * 1500)} rpm`); const f = n => [[0, 0], [1, 0], [15, 0.1 * 14e5 * 0.006 * n * 0.06]]; plot(lab.q('cl-cv6'), { x: [0, 15], y: [0, 450], xt: [0, 5, 10, 15], yt: [0, 108, 200, 400], yl: '可傳扭矩 N·m（引擎 108）', xl: '油壓 bar', s: [{ p: [[0, 108], [15, 108]], c: '#868e96', w: 1.2, dash: [4, 4] }, { p: f(2), c: '#9aa5b1', dash: [5, 4] }, { p: f(8), c: '#e8590c' }], dots: [[s.bar, cap, '#e8590c']] }); } }
  function type6() { const b = lab.q('cl-ty-body'); if (!b) return; b.innerHTML = TBODY[s.type](); const g = s.type === 'coil' || s.type === 'dia'; G3.visible = g; dia.visible = s.type === 'dia'; GD.visible = s.type === 'dual'; GW.visible = s.type === 'wet'; s.p6 = 0; o6 = [1, 1]; if (Q.cvS) { Q.cvS.visible = true; Q.cvG.visible = false; }
    lab.bind('cl-p6', () => s.p6, v => fmt(v * 100) + '%', v => { s.p6 = v; }); lab.bind('cl-w', () => s.wear, v => `${fmt(v, 2)} mm`, v => { s.wear = v; }); lab.bind('cl-bar', () => s.bar, v => `${fmt(v, 1)} bar`, v => { s.bar = v; }); lab.frame(); }
  lab.drag(GD, { start: p => { Q.p6 = [p.x, s.p6]; }, move: p => { s.p6 = clamp(Q.p6[1] + (p.x - Q.p6[0]) / 2.5, 0, 1); lab.sync(); }, cursor: 'ew-resize' }); lab.drag(dW.p, { start: p => { Q.b6 = [p.x, s.bar]; }, move: p => { s.bar = clamp(Q.b6[1] + (p.x - Q.b6[0]) * 8, 0, 15); lab.sync(); }, cursor: 'ew-resize' }); void D6;

  // ==================== 共用 ====================
  function shot(k) { if (k === 0) return { c: [0.1, 0, 0], w: 11.6, h: 6.6, dir: [0.32, 0.22, 1] }; if (k === 1) return { c: [0.2, 0.1, 0], w: 9.2, h: 7.2, dir: [0.55, 0.42, 1] };
    if (k === 2) return { c: [lerp(0.35, 1.7, s.ex), 0, 0], w: lerp(7, 12.5, s.ex), h: 6.6, dir: [0.7, 0.4, 1] }; if (k === 3) return { c: [2.4, 0, 1.4], w: 10.6, h: 6.8, dir: [0.45, 0.32, 1] }; if (k === 4) return { c: [1.1, -1.0, 1], w: 12.2, h: 8.6, dir: [0.4, 0.28, 1] };
    return s.type === 'dual' ? { c: [1.0, 0, 0], w: 9.4, h: 6.8, dir: [0.5, 0.36, 1] } : s.type === 'wet' ? { c: [0, -0.2, 0], w: 8.8, h: 6.4, dir: [0.5, 0.36, 1] } : { c: [0.6, 0, 0], w: 7.4, h: 6.6, dir: [0.7, 0.4, 1] }; }
  function enter(k) { G1.visible = k === 0; G2.visible = k === 1; G3.visible = k >= 2; P4.visible = k === 3 || k === 4; G5.visible = k === 4; GD.visible = GW.visible = dia.visible = false; L4.g.on = false; L4.p.on = L4.r.on = k === 3; L5.h.on = false; om = 0; hist = []; clock = 0; lab.setCut(k === 2 && s.cut === '0' ? [] : CUT);
    if (k === 0) { lab.bind('cl-f', () => s.F, v => `${fmt(v)} N`, v => { s.F = v; }); lab.bind('cl-tl', () => s.TL, v => `${fmt(v)} N·m`, v => { s.TL = v; }); floor(0, 13, -2.9); }
    if (k === 1) { lab.bindSeg('cl-n', () => s.n, v => { s.n = +v; }); lab.bind('cl-r', () => s.rm, v => `${fmt(v / 10, 1)} cm`, v => { s.rm = v; }); lab.bind('cl-f2', () => s.F2, v => `${fmt(v)} N`, v => { s.F2 = v; }); floor(0.2, 9, -3.3); build2(); }
    if (k >= 2 && !cad && !msg.on) { msg.on = true; loadDrivetrain().then(c => { buildCad(c); buildDia(); msg.on = false; enter2(lab.step); lab.dirty(); }).catch(e => { console.error('clutch CAD', e); msg.set('零件模型讀取失敗，請重新整理。'); }); }
    if (k === 2) { lab.bind('cl-ex', () => s.ex, v => fmt(v * 100) + '%', v => { const b = s.ex > 0.25; s.ex = v; if (b !== v > 0.25 || v > 0.25) lab.frame(); }); lab.bindSeg('cl-cut', () => s.cut, v => { s.cut = v; lab.setCut(v === '1' ? CUT : []); }); lab.info.querySelectorAll('#cl-parts button').forEach(b => b.addEventListener('click', () => selPart(+b.dataset.p))); floor(0.6, 9, -3.2); }
    selPart(s.sel); if (k === 3) { s.ped = 0; lab.bind('cl-p', () => s.ped, v => fmt(v * 100) + '%', v => { s.ped = v; }); floor(1.5, 9, -3.4); }
    if (k === 4) { s.t = 0; hold = 0; const re = f => v => { f(v); s.t = 0; hold = 0; s.play = true; syncBar(); }; lab.bind('cl-rel', () => s.rel, v => `${fmt(v, 1)} s`, re(v => { s.rel = v; })); lab.bindSeg('cl-gr', () => s.gear, re(v => { s.gear = v; })); lab.bind('cl-n0', () => s.n0, v => `${fmt(v)} rpm`, re(v => { s.n0 = v; })); lab.bind('cl-pl', () => s.pull, v => `${fmt(v)} N`, re(v => { s.pull = v; })); const T = lab.q('cl-t'); T.addEventListener('input', () => { s.t = +T.value * launch().end; s.play = false; syncBar(); lab.dirty(); }); floor(0, 13, -4.7); }
    if (k === 5) { lab.bindSeg('cl-ty', () => s.type, v => { s.type = v; type6(); }); floor(0.6, 9, -3.3); type6(); } enter2(k); syncBar(); }
  function enter2(k) { if (!cad) return; if (k > 2) Q.off.fill(0); Q.arm.visible = k === 3 || k === 4; Q.lab.forEach(l => { l.on = false; }); const gh = k === 3 || k === 4; Q.cvS.visible = !gh; Q.cvG.visible = gh; Q.g.forEach(g => g.forEach(o => { o.visible = true; })); if (k === 5) dia.visible = s.type === 'dia'; }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn primary cl-next" hidden></button><button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const nx = bar.querySelector('.cl-next'), bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame()); nx.addEventListener('click', () => { s.sel = s.parts; s.parts++; selPart(s.sel); });
  let last = '';
  function tick(dt) { const k = lab.step, d = s.play ? dt : 0; [() => tick1(d), () => tick2(d), () => tick3(dt), () => tick4(d || (lab.dragging ? dt : 0)), () => tick5(d), () => tick6(dt)][k](); const sig = JSON.stringify(s) + [a1, a2, r3[0], a6[0], cad ? 1 : 0, cad ? Q.off.reduce((a, b) => a + b, 0).toFixed(3) : 0, om.toFixed(3), o6.map(x => x.toFixed(3))].join(); const ch = sig !== last; last = sig; return ch; }
  lab.start(); window.CLUTCH_LAB = { s, lab, Q };   // 測試用
}
