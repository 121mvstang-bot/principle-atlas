// 原理圖鑑｜差速器（第 2 層元件頁，#diff、data-goto="diff:步驟"）
// 1 轉彎時的路徑差 → 2 齒條與小齒輪（平分力、允許不同步）→ 3 彎成圓：CAD 差速器逐件組裝 → 4 兩側轉速的平均 → 5 一輪打滑與差速鎖 → 6 型式
// 顏色：橘 = 殼與盤形齒輪（輸入）、黃 = 行星小齒輪、藍 = 左、綠 = 右。車輛左側在畫面左邊，前進方向是 −z（遠離鏡頭）。
// 3–6 步用曳引機頁的 CAD 零件（tr-cad.js loadDrivetrain）；荷重、附著係數與曳引機 5.2 相同（tractor-lab.js VEH、dlCalc），限滑的扭矩偏配比與汽車 3.3 相同。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1320';
import { contactShadow } from './mach-light.js?v=1320';
import { profile } from './gear-geo.js?v=1320';
import { hydKit, C as HC, TAU, clamp, lerp, lathe, ringG, rodG } from './hyd-kit.js?v=1320';
import { loadDrivetrain } from './tr-cad.js?v=1320';

const C = { in: '#f2a33a', in2: '#f6bf73', pl: '#f3d65c', L: '#5b8def', R: '#4dab8c', steel: '#c9d1da', dark: '#8b96a3', ink: '#5a5f68', tyre: '#4a4f57', rim: '#e9b949', bad: '#e8590c', ok: '#2f8f6c', ice: '#cfe6f5', soil: '#c9a27c', board: '#eef1f5' };
// ---------- 規格 ----------
const VEH = { m: 1420, rear: 0.65, muR: 0.7, need: 0.15, r: 0.66, B: 1.53 }, NW = VEH.rear * VEH.m * 9.81 / 2, NEED = VEH.need * VEH.m * 9.81;   // 同曳引機 5.2；B：後輪距（估計值，曳引機 3.3）
const ZS = 14, ZP = 10, BEV = 4;                                        // 半軸齒輪、行星小齒輪齒數，盤形齒輪減速比（同曳引機 3.3）
const TBR = { open: 1, plate: 2.5, worm: 3 };                           // 扭矩偏配比（估計值）
const pull = (t, mu) => t === 'lock' ? (mu + VEH.muR) * NW : Math.min((mu + VEH.muR) * NW, mu * NW * (1 + TBR[t]));   // 兩輪合計的最大牽引力
const s = { R: 4, S: 2.4, axle: 'rigid', F: 100, mode: '0', sel: 0, parts: 1, ex: 0, dl: 0, spin: 'st', mu: 0.1, lock: '0', type: 'open', play: true };

const MORE = '<b>延伸閱讀（尚未逐條核對原文）</b>：';
const SRC = {
  wiki: '<a href="https://en.wikipedia.org/wiki/Differential_(mechanical_device)" target="_blank" rel="noopener">Wikipedia：Differential (mechanical device)</a>（與曳引機 3.3 同一來源：兩側扭矩相等、殼速為兩輪平均）',
  goe: MORE + 'C. E. Goering、D. W. Hansen，<i>Engine and Tractor Power</i>，4th ed.，ASABE，2004（曳引機差速器與差速鎖）',
  cad: '3D 齒輪為曳引機 3.3 的 CAD 零件；兩個行星小齒輪、齒數與減速比為推測或估計值',
  num: '車重 1,420 kg（312R）、後軸荷重 65%、右輪附著係數 0.7、脫困阻力係數 0.15 為估計值，與曳引機 5.2 相同',
  tor: MORE + 'V. E. Gleasman，Differential，US Patent 2,859,641，1958（蝸輪式）',
  lsd: MORE + 'W. F. Milliken、D. L. Milliken，<i>Race Car Vehicle Dynamics</i>，SAE，1995（限滑差速器）',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const bars = rows => `<div class="cl-cmp">${rows.map(([id, l, c]) => c ? `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>` : `<b class="hy-bh">${l}</b>`).join('')}</div>`;
const go = (k, t) => `<a href="#machinery" data-goto="machinery:${k}">${t}</a>`;
const PARTS = [
  ['半軸齒輪', 'side gears', '左右各一個，各自用花鍵接一支半軸，轉速就是那一側車輪的轉速。它們就是彎成圓的兩根齒條。'],
  ['行星小齒輪', 'spider gears', '上下兩個，同時咬住左右半軸齒輪。就是前一步中間的小齒輪；裝兩個是為了分擔受力。'],
  ['十字軸', 'cross shaft', '穿過兩個行星小齒輪的中心。力從這裡推小齒輪，等於前一步的手。'],
  ['差速器殼', 'differential case', '帶著十字軸一起轉。兩個半軸齒輪可以在殼裡自由轉動。'],
  ['盤形齒輪', 'crown wheel', '用螺栓鎖在殼上，48 齒。引擎的動力從這裡進來。'],
  ['小齒輪', 'pinion', '變速箱主軸末端的 12 齒錐齒輪。把縱向的轉動改成橫向，轉速降成四分之一。'],
];
const TYPES = { open: '開放式', lock: '鎖定式', plate: '摩擦片', worm: '蝸輪式' };
const TTXT = {
  open: `<p><b>開放式</b>（open differential）就是前面組裝的那一種。兩側扭矩永遠相同，構造簡單、轉彎順暢；一輪打滑，整台車就沒有力。一般小客車多用這種。</p>`,
  lock: `<p><b>鎖定式</b>（locking differential）平常是開放式，需要時用爪形套筒把半軸和殼鎖在一起。牽引力最大，但鎖住時不能轉彎。曳引機、越野車多用這種，見${go(12, '曳引機 5.2')}。</p>`,
  plate: `<p><b>摩擦片式限滑</b>（limited-slip differential，LSD）在半軸齒輪和殼之間裝一疊摩擦片。扭矩越大，錐齒輪把半軸齒輪往外推得越用力，摩擦片壓得越緊，較快那側的力就有一部分轉給較慢那側。跑車常用；摩擦片會磨耗。摩擦的原理見<a href="#clutch" data-goto="clutch:1">離合器</a>。</p>`,
  worm: `<p><b>蝸輪式</b>（torque-sensing，worm type）用斜齒代替錐齒輪。半軸要經過蝸桿齒面才能推動對側，齒面的摩擦很大，所以扭矩會留在有抓地力的那一側。反應快、沒有摩擦片；但一輪完全騰空時，扭矩仍然接近零。</p>`,
};

const STEPS = [
  { s: '轉彎', t: '轉彎時兩輪走的路不同', prob: '左右輪裝在同一根軸上，直走沒有問題。轉彎時，外側輪要走比較遠。', src: ['後輪距 1.53 m、輪胎半徑 0.66 m 為估計值，與曳引機頁相同；兩輪各滑一半為示意', SRC.goe],
    html: () => `<p class="lead">兩輪鎖在同一根軸上，轉的圈數一定相同，滾過的距離也相同。但外側的路比較長，內側比較短，所以<b>至少有一輪要在地上滑動</b>。</p>
      ${box(ctl('df-s', '前進距離', 0, 4, 0.02) + ctl('df-r', '轉彎半徑', 2.5, 12, 0.1) + seg('df-ax', '車軸', [['rigid', '一整根'], ['free', '左右分開']]))}
      ${bars([['', '內側輪（左）'], ['df-a', '路徑長', C.L], ['df-b', '輪子滾過', C.dark], ['', '外側輪（右）'], ['df-c', '路徑長', C.R], ['df-d', '輪子滾過', C.dark]])}
      <p id="df-say"></p>
      <ul class="simple"><li>地上每一道印子是輪胎轉四分之一圈。整根軸時，內外印子數相同，間距卻不同。</li><li>滑動會磨耗輪胎、耗油，車子也不容易轉彎。</li><li>左右分開就不滑了，但引擎要怎麼同時帶動兩根軸？</li></ul>`,
    adv: { has: '進階：內外輪的路徑差', html: () => `<div class="fx"><span class="main">s<sub>外</sub> ÷ s<sub>內</sub> = (R + B ÷ 2) ÷ (R − B ÷ 2)</span></div>${gloss([['s', '路徑長（path length，m）。'], ['R', '轉彎半徑（turning radius，m）：到車軸中央。'], ['B', '輪距（track width，m）：左右輪胎中心的距離，1.53 m（估計值）。']])}<p class="small">半徑 4 m 時，外側比內側多走約 47%。路徑差只和轉過的角度與輪距有關：轉 90° 時差 B × π ÷ 2，約 2.4 m，和半徑無關。</p>` } },
  { s: '平分', t: '用一個小齒輪平分推力', prob: '一個動力要推兩邊，力要一樣大，還要讓兩邊走不同的距離。', src: ['推力與齒條尺寸為教學模型的設定值', SRC.wiki],
    html: () => `<p class="lead">兩根<b>齒條</b>（rack）中間夾一個小齒輪，用手推小齒輪的中心。小齒輪像<b>天平</b>：上下兩邊的力臂相同，所以兩根齒條得到的力永遠相同。</p>
      ${box(seg('df-m', '擋住', [['0', '都不擋'], ['1', '擋住上面'], ['2', '擋住下面']]) + ctl('df-x', '推中央', 0, 60, 1) + ctl('df-f', '手的推力', 20, 200, 5))}
      ${bars([['', '移動距離'], ['df-a', '上齒條', C.L], ['df-b', '中央', C.in], ['df-c', '下齒條', C.R]])}
      <p id="df-say"></p>
      <ul class="simple"><li>都不擋：小齒輪不轉，像一塊楔子把兩根一起推走。</li><li>擋住一根：小齒輪在它上面滾，另一根走<b>兩倍</b>的距離。</li><li>不管怎麼動，中央的距離永遠是兩根的<b>平均</b>。</li></ul>`,
    adv: { has: '進階：力的平衡', html: () => `<div class="fx"><span class="main">F<sub>上</sub> · r = F<sub>下</sub> · r</span></div><div class="fx"><span class="main">x<sub>中</sub> = (x<sub>上</sub> + x<sub>下</sub>) ÷ 2</span></div>${gloss([['F', '齒條受到的力（force，N）。'], ['r', '小齒輪的節圓半徑（pitch radius，m）。'], ['x', '移動距離（displacement，mm）。']])}<p class="small">忽略摩擦與小齒輪的慣性。小齒輪受的淨力矩必須為零，兩側的力才會相等；推力由兩根各分一半。</p>` } },
  { s: '構造', t: '彎成圓：錐齒輪差速器', prob: '齒條推到底就停了。車輪要一直轉下去。', src: [SRC.cad, SRC.goe],
    html: () => `<p class="lead">把兩根齒條各彎成一圈，面對面放，就成為兩個<b>半軸齒輪</b>。推小齒輪的手，換成一個會轉的殼。</p>
      <div class="cl-parts df-parts" id="df-parts">${PARTS.map((p, i) => `<button type="button" data-p="${i}"><span>${i + 1}</span>${p[0]}</button>`).join('')}</div>
      <p class="cl-desc" id="df-desc"></p>
      ${box(ctl('df-ex', '拆開', 0, 1, 0.01) + seg('df-cut', '殼', [['1', '剖開前半'], ['0', '完整']]))}
      ${key([[C.in, '輸入：殼、盤形齒輪'], [C.pl, '行星小齒輪'], [C.L, '左'], [C.R, '右']])}
      <ul class="simple"><li>動力路徑：小齒輪 → 盤形齒輪 → 殼 → 十字軸 → 行星小齒輪 → 左右半軸齒輪。</li><li>本圖是曳引機教具的差速器。內部沒有公開圖面，兩個行星小齒輪是依年代推測。</li></ul>`,
    adv: { has: '進階：齒數', html: () => `<p class="small">半軸齒輪 14 齒、行星小齒輪 10 齒（估計值）。左右半軸齒輪齒數相同，扭矩才會平分。行星小齒輪的齒數不影響兩輪的轉速，只影響它自己轉多快。大型車常用四個行星小齒輪分擔受力。</p>` } },
  { s: '轉速', t: '兩輪轉速的平均', prob: '兩邊可以轉得不一樣快，那麼各轉多快？', src: [SRC.cad, SRC.wiki],
    html: () => `<p class="lead">一邊比殼快多少，另一邊就比殼慢多少。<b>兩輪轉速的平均，永遠等於殼的轉速。</b></p>
      ${box(seg('df-sp', '情況', [['st', '直行'], ['tn', '左轉'], ['hl', '按住左輪'], ['hr', '按住右輪']]) + ctl('df-dl', '左右轉速差', -100, 100, 1))}
      ${cv('df-cv', '左輪、殼、右輪的轉速在一條直線上')}
      <p id="df-say"></p>
      <ul class="simple"><li>三個點永遠在一條直線上，殼在正中間，就像翹翹板。</li><li>直行時行星小齒輪不自轉；有速差時才自轉。</li><li>按「暫停」讓殼停住，再上下拖一個車輪：另一輪會<b>反方向</b>轉。</li></ul>`,
    adv: { has: '進階：公式、小齒輪自轉', html: () => `<div class="fx"><span class="main">ω<sub>殼</sub> = (ω<sub>左</sub> + ω<sub>右</sub>) ÷ 2</span></div>${gloss([['ω', '轉速（rotational speed，rpm）。'], ['ω<sub>星</sub>', '行星小齒輪自轉：(ω<sub>左</sub> − ω<sub>右</sub>) ÷ 2 × 14 ÷ 10。']])}<p class="small">車輪直接畫在半軸上。曳引機的半軸和車輪之間還有一級 6 : 1 的最終減速，見${go(9, '曳引機 3.4')}；兩側都減速 6 倍，平均的關係不變。</p>` } },
  { s: '打滑', t: '一輪打滑與差速鎖', prob: '左輪在冰上，右輪在乾土上。車子卻動不了。', src: [SRC.num, SRC.wiki, SRC.goe],
    html: () => `<p class="lead">差速器永遠把<b>一樣的力</b>分給兩邊。左輪抓不住地，只要一點點力就空轉，右輪也就只分到同樣小的力。</p>
      ${box(ctl('df-mu', '左輪附著係數', 0.02, 0.7, 0.01) + seg('df-lk', '差速鎖', [['0', '放開'], ['1', '鎖上']]))}
      ${bars([['', '最多能用的牽引力'], ['df-a', '左輪', C.L], ['df-b', '右輪', C.R], ['df-c', '合計', C.in], ['df-d', '脫困需要', C.dark]])}
      <p id="df-say"></p>
      <ul class="simple"><li><b>附著係數</b>（friction coefficient）代表地面能抓多牢：冰約 0.1，濕泥約 0.4，乾土約 0.7（估計值）。</li><li><b>差速鎖</b>（differential lock）用爪形套筒把一側半軸和殼鎖住，兩輪只能同速，各自用盡自己的抓地力。</li><li>鎖上之後又變回一整根軸，只能直走，脫困後要馬上放開。</li></ul>`,
    adv: { has: '進階：可用牽引力', html: () => `<div class="fx"><span class="main">F<sub>放開</sub> = 2 · μ<sub>左</sub> · N</span></div><div class="fx"><span class="main">F<sub>鎖上</sub> = (μ<sub>左</sub> + μ<sub>右</sub>) · N</span></div>${gloss([['F', '兩輪合計的最大牽引力（traction，N）。'], ['μ', '附著係數（friction coefficient）：右輪 0.7（估計值）。'], ['N', `每個後輪的荷重（wheel load，N）：約 ${fmt(NW)} N（估計值）。`]])}<p class="small">脫困需要的力以車重的 15% 計算，約 ${fmt(NEED)} N（估計值）。公式適用於左輪附著較差的情況。</p>` } },
  { s: '型式', t: '差速器的型式', prob: '完全放開會打滑，完全鎖住又不能轉彎。中間有沒有別的做法？', src: [SRC.cad, '扭矩偏配比 2.5 與 3 為估計值；摩擦片與蝸輪式的 3D 為示意，不是特定廠牌', SRC.lsd, SRC.tor],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="df-ty" role="group" aria-label="型式">${Object.entries(TYPES).map(([k, v]) => `<button type="button" data-v="${k}">${v}</button>`).join('')}</div></div><div id="df-tb"></div>
      ${box(ctl('df-mu', '左輪附著係數', 0.02, 0.7, 0.01))}
      ${cv('df-cv', '四種型式的可用牽引力與左輪附著係數')}
      ${key([[C.in, '目前的型式'], ['#b6bec8', '其他型式'], ['#d92b14', '脫困需要']])}
      ${bars([['', '最多能用的牽引力'], ['df-a', '左輪', C.L], ['df-b', '右輪', C.R]])}
      <p id="df-say"></p>`,
    adv: { has: '進階：扭矩偏配比', html: () => `<div class="fx"><span class="main">TBR = T<sub>慢</sub> ÷ T<sub>快</sub></span></div>${gloss([['TBR', '扭矩偏配比（torque bias ratio）：打滑時，較慢（抓地好）那側的扭矩是較快那側的幾倍。'], ['T', '半軸扭矩（torque，N·m）。']])}<p class="small">理想的開放式 TBR = 1；實際因齒面摩擦略大於 1。本頁摩擦片式用 2.5、蝸輪式用 3（估計值），兩者都沒有計入預壓。有些摩擦片式用彈簧預先壓緊，左輪完全沒有抓地力時仍能分一些力給右輪。</p>` } },
];

const $c = document.getElementById('dfcanvas'); if ($c) firstVisit('diff', init);

function init() {
  const lab = createLab({ view: 'diff', canvas: 'dfcanvas', info: 'dfinfo', eyebrow: '元件 · 傳動', title: '差速器', concept: 'differential', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, { V, grp, pt, boxG, arrow } = hydKit(lab), HALF = [new THREE.Plane(V(0, 0, -1), 0)];
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.75 }), floor = (x, w, y, d = 5) => { shade.visible = w > 0; shade.position.set(x, y, 0); shade.scale.set(w, d, 1); };
  const setBars = (rows, mx) => rows.forEach(([id, v, t]) => { const e = lab.q(id); if (e) e.style.width = Math.max(0.5, clamp(v / mx, 0, 1) * 100) + '%'; lab.put(id + 'v', t); });
  const grabs = new Set(), grab = (t, o) => { const l = label(t, o, 'hy-grab'); grabs.add(l); return l; }, hints = a => grabs.forEach(l => { l.on = a.includes(l) && !l.used; }), D = {};
  const drag = (o, h, ls = []) => lab.drag(o, { ...h, start: (p, m) => { ls.forEach(l => { l.used = true; l.on = false; }); if (h.start) h.start(p, m); } });
  // 車輪：軸沿 x；四道白線標出四分之一圈
  function wheel(parent, R, W, rim) { const g = grp(parent), h = W / 2; mesh(lathe([[R * 0.62, -h * 0.86], [R * 0.9, -h], [R * 0.97, -h * 0.72], [R * 0.97, h * 0.72], [R * 0.9, h], [R * 0.62, h * 0.86]], { axis: 'x', n: 64 }), C.tyre, { parent: g }); mesh(lathe([[0, -0.1], [R * 0.3, -0.12], [R * 0.6, -h * 0.5], [R * 0.64, -h * 0.5], [R * 0.64, h * 0.5], [R * 0.6, h * 0.5], [R * 0.3, 0.12], [0, 0.1]], { axis: 'x', n: 64 }), rim, { parent: g });
    for (let i = 0; i < 20; i++) mesh(boxG(W * 0.92, R * 0.075, R * 0.13).translate(0, R * 0.975, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(i / 20 * TAU)), i % 5 ? '#3b4047' : '#ffffff', { parent: g }); return g; }

  // ==================== 1 轉彎（0.5 m／單位；左轉，圓心在左） ====================
  const G1 = grp(), U1 = 2, r1 = VEH.r * U1, b1 = VEH.B * U1 / 2, ax1 = grp(G1), wL = wheel(ax1, r1, 0.62, C.L), wR = wheel(ax1, r1, 0.62, C.R), ST = 9; wL.position.set(-b1, r1, 0); wR.position.set(b1, r1, 0);
  const shR = grp(ax1, 0, r1, 0), rod1 = mesh(rodG(0.13, -b1, b1, { axis: 'x' }), C.in, { parent: shR }), rod2 = grp(shR); mesh(rodG(0.13, -b1, -0.2, { axis: 'x' }), C.L, { parent: rod2 }); mesh(rodG(0.13, 0.2, b1, { axis: 'x' }), C.R, { parent: rod2 }); mesh(ringG(0.15, 0.26, -0.5, 0.5, { axis: 'x' }), C.dark, { parent: rod2 });
  const pad1 = mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), '#e4e8ed', { parent: G1, line: false }); pad1.position.y = -0.03;
  const flatM = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false }), TR = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), flatM('#fff')); m.position.y = 0.01; G1.add(m); return m; }), PR = [0, 1].map(i => Array.from({ length: ST }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: i ? '#1f6b52' : '#2b56a8' })); m.position.y = 0.03; G1.add(m); return m; }));
  const L1 = { a: label('', pt(ax1, -b1, r1 * 2 + 0.35, 0)), c: label('', pt(ax1, b1, r1 * 2 + 0.35, 0)), o: label('轉彎的圓心在左邊', pt(G1, 0, 0.05, 0)), g: grab('↕ 往前拖', pt(ax1, -0.55, r1 + 0.55, 0.2)) }; let k1 = '';
  drag(ax1, { cursor: 'ns-resize', start: p => { D.a = p.y; D.s = s.S; }, move: p => { s.S = clamp(D.s + (p.y - D.a) * 0.9, 0, 4); lab.sync(); } }, [L1.g]);
  function tick1() { const R = s.R * U1, S = s.S * U1, f = S / R, rigid = s.axle === 'rigid', lens = [S * (1 - b1 / R), S * (1 + b1 / R)], roll = rigid ? [S, S] : lens, kk = s.R + '|' + s.axle;
    if (kk !== k1) { k1 = kk; TR.forEach((m, i) => { const r = R + (i ? 1 : -1) * b1; m.geometry.dispose(); m.geometry = new THREE.RingGeometry(r - 0.31, r + 0.31, 160, 1, 0, 4 * U1 / R).rotateX(-Math.PI / 2); m.position.x = -R; m.material.color.set(rigid ? C.bad : C.ok); }); }
    TR.forEach(m => m.geometry.setDrawRange(0, Math.floor(160 * s.S / 4) * 6)); ax1.position.set(-R + R * Math.cos(f), 0, -R * Math.sin(f)); ax1.rotation.y = f; wL.rotation.x = -roll[0] / r1; wR.rotation.x = -roll[1] / r1; shR.rotation.x = wL.rotation.x; rod1.visible = rigid; rod2.visible = !rigid; pad1.position.x = -2; pad1.position.z = -3; pad1.scale.setScalar(9);
    const q = TAU / 4 * r1; PR.forEach((a, i) => a.forEach((m, k) => { const fk = k * q / (rigid ? R : R + (i ? 1 : -1) * b1), r = R + (i ? 1 : -1) * b1; m.visible = fk <= f + 1e-6; m.position.x = -R + r * Math.cos(fk); m.position.z = -r * Math.sin(fk); m.rotation.y = fk; }));
    const sl = s.S * b1 / R; L1.a.set(rigid ? `內側：滑動 <b>${fmt(sl, 2)} m</b>` : '內側：不滑'); L1.c.set(rigid ? `外側：滑動 <b>${fmt(sl, 2)} m</b>` : '外側：不滑'); L1.o.on = false; const m2 = i => `${fmt(i / U1, 2)} m`, mx = 4 * (1 + VEH.B / 2 / 2.5) * U1; setBars([['df-a', lens[0], m2(lens[0])], ['df-b', roll[0], m2(roll[0])], ['df-c', lens[1], m2(lens[1])], ['df-d', roll[1], m2(roll[1])]], Math.min(mx, 12));
    lab.put('df-say', rigid ? `兩輪都滾了 ${fmt(s.S, 2)} m，路徑卻差 ${fmt(sl * 2, 2)} m：<b>差距只能靠滑動補上</b>。` : '每一輪滾過的距離都等於自己的路徑：<b>沒有滑動</b>。'); }

  // ==================== 2 齒條與小齒輪（20 mm／單位） ====================
  const G2 = grp(), m2 = 0.26, z2 = 18, r2 = m2 * z2 / 2, W2 = 0.9, top = grp(G2), bot = grp(G2), car = grp(G2), pin = grp(car);
  const rackG = up => { const p = Math.PI * m2, t = Math.tan(20 * Math.PI / 180), n = 17, sh = new THREE.Shape(), a = m2, b = m2 * 1.2, w = p / 4 - 0.012, L = n * p / 2; sh.moveTo(-L, 0.95); for (let i = -(n - 1) / 2; i <= (n - 1) / 2; i++) { const c = i * p; if (i === -(n - 1) / 2) sh.lineTo(-L, b); sh.lineTo(c - w - b * t, b); sh.lineTo(c - w + a * t, -a); sh.lineTo(c + w - a * t, -a); sh.lineTo(c + w + b * t, b); } sh.lineTo(L, b); sh.lineTo(L, 0.95); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: W2, bevelEnabled: false }).translate(0, 0, -W2 / 2); if (!up) g.rotateZ(Math.PI); g.translate(0, up ? r2 : -r2, 0); g.userData.flatFront = true; return g; };
  mesh(rackG(true), C.L, { parent: top }); mesh(rackG(false), C.R, { parent: bot }); { const sh = new THREE.Shape(profile(m2, z2)), h = new THREE.Path(); h.absarc(0, 0, 0.4, 0, TAU, true); sh.holes.push(h); for (let i = 0; i < 5; i++) { const q = new THREE.Path(), a = i / 5 * TAU; q.absarc(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.36, 0, TAU, true); sh.holes.push(q); } const g = new THREE.ExtrudeGeometry(sh, { depth: W2, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -W2 / 2); g.userData.flatFront = true; mesh(g, C.pl, { parent: pin }); mesh(boxG(0.7, 0.16, 0.06), C.ink, { parent: pin, line: false }).position.set(1.75, 0, W2 / 2 + 0.03); }
  mesh(rodG(0.38, -0.75, 0.95).rotateX(Math.PI / 2), C.in, { parent: car }); mesh(boxG(5.2, 0.44, 0.24).translate(-2.4, 0, 0.82), C.in, { parent: car }); mesh(new THREE.SphereGeometry(0.42, 24, 18), HC.force, { parent: car }).position.set(-5.1, 0, 0.82);
  const base = grp(G2); for (const y of [1, -1]) { mesh(boxG(17, 0.22, 1.7), C.dark, { parent: base }).position.set(0.6, y * (r2 + 1.1), 0); } const stops = [1, -1].map(y => { const g = grp(G2, 0, y * (r2 + 0.55), 0); mesh(boxG(0.6, 1.0, 1.5), '#d92b14', { parent: g }); return g; });
  const aF = arrow(HC.force, G2, 0.13), aT = [arrow(HC.force, G2, 0.12), arrow(HC.force, G2, 0.12)], st2 = { x1: 0, x2: 0 }, UM = 20, L2 = { f: label('', pt(car, -6.6, 0.85, 0.8), 'tq-f'), a: label('', pt(G2, 0, 0, 0)), b: label('', pt(G2, 0, 0, 0)), g: grab('↔ 推這裡', pt(car, -5.5, -0.8, 0.8)), g2: grab('↔ 拖齒條', pt(top, 4.6, r2 + 0.5, 0.6)) };
  const setX = v => { const xc = (st2.x1 + st2.x2) / 2, d = v / UM - xc; if (s.mode === '0') { st2.x1 += d; st2.x2 += d; } else if (s.mode === '1') st2.x2 += 2 * d; else st2.x1 += 2 * d; };
  drag(car, { cursor: 'ew-resize', start: p => { D.x = p.x - (st2.x1 + st2.x2) / 2; }, move: p => { setX(clamp((p.x - D.x) * UM, 0, 60)); lab.sync(); } }, [L2.g]);
  [top, bot].forEach((g, i) => drag(g, { cursor: 'ew-resize', start: p => { D.x = p.x - (i ? st2.x2 : st2.x1); }, move: p => { if (s.mode === String(i + 1)) return; const xc = (st2.x1 + st2.x2) / 2, x = clamp(p.x - D.x, xc - 2.6, xc + 2.6); if (s.mode === '0') { st2.x1 = i ? 2 * xc - x : x; st2.x2 = i ? x : 2 * xc - x; } else { st2[i ? 'x2' : 'x1'] = clamp(p.x - D.x, 0, 6); } lab.sync(); } }, [L2.g2]));
  function tick2() { const { x1, x2 } = st2, xc = (x1 + x2) / 2; top.position.x = x1; bot.position.x = x2; car.position.x = xc; pin.rotation.z = (x2 - x1) / 2 / r2; stops.forEach((g, i) => { g.visible = s.mode === String(i + 1); g.position.x = 17 * Math.PI * m2 / 2 + 0.3; }); const L = 0.8 + s.F / 200 * 1.6; aF.set(V(xc - 5.6 - L, 0, 0.82), V(1, 0, 0), L); aT.forEach((a, i) => a.set(V(xc + 0.3, (i ? -1 : 1) * (r2 + 0.6), W2 / 2 + 0.15), V(1, 0, 0), 0.6 + s.F / 200 * 1.3));
    L2.f.set(`手推 <b>${fmt(s.F)} N</b>`); [L2.a, L2.b].forEach((l, i) => { l.at.position.set(xc + 2.4, (i ? -1 : 1) * (r2 + 0.62), 0.6); l.set(`得到 <b>${fmt(s.F / 2, 1)} N</b>`); }); setBars([['df-a', x1, `${fmt(x1 * UM)} mm`], ['df-b', xc, `${fmt(xc * UM)} mm`], ['df-c', x2, `${fmt(x2 * UM)} mm`]], 6);
    lab.put('df-say', Math.abs(x1 - x2) < 0.02 ? '小齒輪沒有轉，兩根齒條一起走。' : `小齒輪在轉：上 ${fmt(x1 * UM)} mm、下 ${fmt(x2 * UM)} mm，平均 <b>${fmt(xc * UM)} mm</b> 就是中央。`); }

  // ==================== 3–6 CAD 差速器 ====================
  // CAD：+z 右、+y 上、+x 車頭 → 場景：右 = +x、車頭 = −z。角度以「往前滾」為正，場景 rotation.x = −a
  const G3 = grp(), S3 = grp(G3); S3.rotation.y = Math.PI / 2; const Q = {}, msg = label('載入 CAD 零件…', pt(scene, -0.8, 0, 0)); msg.on = false; let cad = null; const a = { L: 0, R: 0 };
  function build(c) { const M = (p, n, col, o = {}) => mesh(c.geometry(n), col, { parent: p, ...o }), g = () => grp(S3);
    Q.L = g(); M(Q.L, 'side_L', C.L); Q.R = g(); M(Q.R, 'side_R', C.R); Q.hL = grp(Q.L); mesh(rodG(0.075, -1.35, -0.2).rotateX(Math.PI / 2), C.L, { parent: Q.hL }); Q.hR = grp(Q.R); mesh(rodG(0.075, 0.2, 1.35).rotateX(Math.PI / 2), C.R, { parent: Q.hR });
    for (const [h, z, col] of [[Q.hL, -1.22, '#2b56a8'], [Q.hR, 1.22, '#1f6b52']]) mesh(boxG(0.03, 0.03, 0.2).translate(0, 0.08, z), '#ffffff', { parent: h }), mesh(ringG(0.07, 0.1, -0.02, 0.02).rotateX(Math.PI / 2).translate(0, 0, Math.sign(z) * 1.33), col, { parent: h });
    Q.c = g(); Q.sp = [1, -1].map(k => { const o = grp(Q.c, 0, 0.2 * k, 0); o.k = k; M(o, k > 0 ? 'spider_up' : 'spider_down', C.pl); return o; }); Q.x = grp(Q.c); M(Q.x, 'cross_shaft', C.steel); M(Q.x, 'washer_up', C.rim); M(Q.x, 'washer_down', C.rim);
    Q.case = grp(Q.c); Q.cs = M(Q.case, 'diff_case', C.in2, { cut: true }); Q.crown = grp(Q.c); M(Q.crown, 'crown', C.in, { cut: true }); M(Q.crown, 'crown_bolts', C.dark, { cut: true }); Q.pn = grp(S3); M(Q.pn, 'pinion', C.in); mesh(rodG(0.1, 0.78, 1.35, { axis: 'x' }), C.in, { parent: Q.pn });
    // 差速鎖：殼右端與滑套的爪（示意）
    Q.lk = grp(Q.c); const dog = (p, z0, z1, ph) => { for (let i = 0; i < 6; i++) mesh(boxG(0.075, 0.07, z1 - z0).translate(0, 0.165, (z0 + z1) / 2).applyMatrix4(new THREE.Matrix4().makeRotationZ(i / 6 * TAU + ph)), p === Q.lk ? C.in2 : C.R, { parent: p }); }; mesh(ringG(0.1, 0.21, 0.4, 0.44).rotateX(Math.PI / 2), C.in2, { parent: Q.lk }); dog(Q.lk, 0.43, 0.53, 0); Q.sl = grp(Q.R); mesh(ringG(0.078, 0.21, 0.55, 0.74).rotateX(Math.PI / 2), C.R, { parent: Q.sl }); dog(Q.sl, 0.45, 0.56, Math.PI / 6);
    // 摩擦片式：加大的殼＋兩疊摩擦片
    Q.pc = grp(Q.c); mesh(lathe([[0.1, -0.52], [0.44, -0.52], [0.44, 0.52], [0.1, 0.52], [0.1, 0.44], [0.37, 0.44], [0.37, -0.44], [0.1, -0.44]]).rotateX(Math.PI / 2), C.in2, { parent: Q.pc, cut: true }); Q.pk = []; for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const own = i % 2, p = own ? (k < 0 ? Q.L : Q.R) : Q.c, h = mesh(ringG(own ? 0.09 : 0.2, own ? 0.31 : 0.37, -0.011, 0.011).rotateX(Math.PI / 2), own ? '#8a6d4a' : C.in, { parent: p, cut: true }); h.z0 = k * (0.268 + i * 0.03); h.i = i; h.k = k; Q.pk.push(h); }
    buildWorm(); cad = c; }
  // 蝸輪式：兩個斜齒側齒輪（軸沿 x），外圍三對元件齒輪（中段斜齒咬側齒輪，兩端直齒互咬）。齒形示意
  const GW = grp(G3), W = {}; const RS = 1.02, RE = 0.62, DX = 0.78;
  function helix(R, z, len, tw, col, parent, bore) { const sh = new THREE.Shape(profile(2 * R / z, z, 5)), h = new THREE.Path(); h.absarc(0, 0, bore, 0, TAU, true); sh.holes.push(h); const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: tw ? 12 : 1, curveSegments: 10 }).translate(0, 0, -len / 2), p = g.attributes.position; if (tw) for (let i = 0; i < p.count; i++) { const an = p.getZ(i) / R * tw, x = p.getX(i), y = p.getY(i); p.setXY(i, x * Math.cos(an) - y * Math.sin(an), x * Math.sin(an) + y * Math.cos(an)); } g.computeVertexNormals(); return mesh(g, col, { parent }); }
  function buildWorm() { W.c = grp(GW); W.L = grp(GW); W.R = grp(GW); for (const [g, k, col] of [[W.L, -1, C.L], [W.R, 1, C.R]]) { const o = grp(g, k * DX, 0, 0); o.rotation.y = Math.PI / 2; helix(RS, 12, 1.42, 1, col, o, 0.4); mesh(rodG(0.4, k < 0 ? -4.6 : DX - 0.7, k < 0 ? -DX + 0.7 : 4.6, { axis: 'x' }), col, { parent: g }); mesh(boxG(0.5, 0.14, 0.14), '#ffffff', { parent: g }).position.set(k * 4.2, 0.42, 0); }
    W.e = []; for (let i = 0; i < 3; i++) for (const k of [-1, 1]) { const A = i / 3 * TAU + Math.PI, arm = grp(W.c); arm.rotation.x = A; const o = grp(arm, k * DX, RS + RE - 0.02, 0), q = grp(o); helix(RE, 7, 1.0, -1, C.pl, q, 0.16); for (const z of [-1, 1]) { const e = grp(q, 0, 0, z * 0.78); helix(DX, 14, 0.4, 0, C.in, e, 0.16); if (k > 0) e.rotation.z = Math.PI / 14; } mesh(rodG(0.15, -1.15, 1.15).rotateX(Math.PI / 2), C.steel, { parent: o }); q.k = k; W.e.push(q); }
    const Ro = 2.95, Ri = 2.62; mesh(lathe([[0.45, -2.15], [Ro, -2.15], [Ro, 2.15], [0.45, 2.15], [0.45, 1.8], [Ri, 1.8], [Ri, -1.8], [0.45, -1.8]], { axis: 'x' }), C.in2, { parent: W.c, cut: true }); GW.visible = false; }
  // 車輪與地面（4、5 步）
  const GV = grp(G3), WX = 4.5, WR = 2.15, vL = wheel(GV, WR, 1.0, C.L), vR = wheel(GV, WR, 1.0, C.R); vL.position.x = -WX; vR.position.x = WX; mesh(rodG(0.225, -WX, -3.9, { axis: 'x' }), C.L, { parent: GV }); mesh(rodG(0.225, 3.9, WX, { axis: 'x' }), C.R, { parent: GV });
  const GR = grp(GV); const ice = mesh(boxG(2.6, 0.3, 6), C.ice, { parent: GR }), soil = mesh(boxG(2.6, 0.3, 6), C.soil, { parent: GR }); ice.position.set(-WX, -WR - 0.15, 0); soil.position.set(WX, -WR - 0.15, 0); const fA = [arrow(C.L, GV, 0.13), arrow(C.R, GV, 0.13)];
  const LV = { L: label('', pt(GV, -WX - 0.9, WR + 0.5, 0)), R: label('', pt(GV, WX - 0.9, WR + 0.5, 0)), c: label('', pt(GV, -0.8, 2.85, 0), 'tq-f'), a: label('左：<b>冰</b>', pt(GV, -WX - 0.7, -WR - 0.6, 3)), b: label('右：<b>乾土</b>', pt(GV, WX - 0.7, -WR - 0.6, 3)), g1: grab('↕ 拖左輪', pt(GV, -WX - 0.65, 0, 2.3)), g2: grab('↕ 拖右輪', pt(GV, WX - 0.65, 0, 2.3)), k: label('差速鎖套筒', pt(GV, 1.6, -1.1, 0.6)) };
  const held = { k: null, da: 0 };
  [['L', vL], ['R', vR]].forEach(([k, g]) => drag(g, { cursor: 'ns-resize', start: p => { held.k = k; held.y = p.y; held.da = 0; }, move: p => { held.da += (p.y - held.y) / WR; held.y = p.y; }, end: () => { held.k = null; } }, [LV.g1, LV.g2]));
  Q.lab = PARTS.map(p => label(p[0], pt(S3, 0, 0, 0)));
  // 拆開的位移（CAD 座標 [x, y, z]）；行星小齒輪上下分開
  const EX = { L: -0.42, R: 0.62, sp: 0.3, case: -1.15, crown: -1.75, pn: 0.5 };
  function selPart(i) { s.sel = i; if (i >= s.parts) s.parts = i + 1; lab.put('df-desc', `<b>${PARTS[i][0]}</b>（${PARTS[i][1]}）：${PARTS[i][2]}`); lab.info.querySelectorAll('#df-parts button').forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.classList.toggle('off', k >= s.parts); }); nx.hidden = lab.step !== 2 || s.parts >= 6; if (s.parts < 6) nx.textContent = `＋ 裝上${PARTS[s.parts][0]}`; lab.dirty(); }
  const off = [1, 1, 1, 1, 1, 1];
  function pose() { const c = (a.L + a.R) / 2, d = a.L - a.R; Q.L.rotation.z = -a.L; Q.R.rotation.z = -a.R; Q.c.rotation.z = -c; Q.pn.rotation.x = -c * BEV; Q.sp.forEach(o => { o.rotation.y = -o.k * d / 2 * ZS / ZP; }); vL.rotation.x = -a.L; vR.rotation.x = -a.R;
    if (GW.visible) { W.L.rotation.x = -a.L; W.R.rotation.x = -a.R; W.c.rotation.x = -c; W.e.forEach(q => { q.rotation.z = (q.k < 0 ? 1 : -1) * d / 2 * 12 / 7; }); } }
  function layout() { const e = lab.step === 2 ? s.ex : 0, vis = i => lab.step !== 2 || i < s.parts, o = i => lab.step === 2 ? off[i] : 0; Q.L.position.z = e * EX.L - o(0) * 0.5; Q.R.position.z = e * EX.R + o(0) * 0.5; Q.L.visible = Q.R.visible = vis(0); Q.sp.forEach(g => { g.visible = vis(1); g.position.y = g.k * (0.2 + e * EX.sp + o(1) * 0.5); }); Q.x.visible = vis(2); Q.x.position.x = -(o(2) * 0.7); const ty = lab.step === 5 ? s.type : 'open', cad_ = ty !== 'worm'; Q.case.visible = vis(3) && ty !== 'plate'; Q.case.position.z = e * EX.case - o(3) * 0.8; Q.crown.visible = vis(4) && ty !== 'plate'; Q.crown.position.z = e * EX.crown - o(4) * 0.8; Q.pn.visible = vis(5) && ty !== 'plate'; Q.pn.position.x = e * EX.pn + o(5) * 0.6; Q.pn.position.z = e * EX.crown; Q.crown.position.z -= 0.004; const sh = lab.step === 3 || lab.step === 4 ? 1 : 0.72; Q.hL.scale.z = Q.hR.scale.z = sh;
    S3.visible = cad_; GW.visible = !cad_; Q.lk.visible = Q.sl.visible = lab.step === 4 || (lab.step === 5 && ty === 'lock'); Q.pc.visible = ty === 'plate'; Q.pk.forEach(h => { h.visible = ty === 'plate'; }); }
  // 目前兩輪的轉速（以殼速為 1）
  function speeds() { if (lab.step === 3) { const d = s.dl / 100; return [1 + d, 1 - d]; } if (lab.step === 4) { const lock = s.lock === '1', slip = !lock && pull('open', s.mu) < NEED; return slip ? [2, 0] : [1, 1]; } if (lab.step === 5) { const slip = pull(s.type, s.mu) < NEED; return s.type === 'lock' || !slip ? [1, 1] : [2, 0]; } return [1, 1]; }
  const cur = { L: 1, R: 1, lk: 0 };
  function spin(dt) { const [l, r] = speeds(), k = Math.min(1, dt * 4), run = s.play ? dt * 1.5 : 0; cur.L = lerp(cur.L, l, k); cur.R = lerp(cur.R, r, k); if (lab.step === 3 && !held.k) { cur.L = l; cur.R = r; }
    if (held.k && lab.step === 3) { const me = held.da, o = held.k === 'L' ? 'R' : 'L'; held.da = 0; a[held.k] += me; a[o] += 2 * run - me; if (run) { const w = clamp(me / run, -1.5, 3.5); held.w = lerp(held.w ?? 1, w, 0.25); s.dl = Math.round(clamp((held.k === 'L' ? held.w - 1 : 1 - held.w) * 100, -100, 100)); s.spin = ''; lab.sync(); } } else { held.da = 0; a.L += cur.L * run; a.R += cur.R * run; } pose(); }
  function tick3(dt) { if (!cad) return false; let mv = false; off.forEach((v, i) => { if (i < s.parts && v > 0) { off[i] = v < 0.004 ? 0 : v * Math.pow(0.002, dt); mv = true; } else if (i >= s.parts) off[i] = 1; }); layout(); if (s.play && s.ex < 0.02) { const d = dt * 0.7; a.L += d; a.R += d; } else if (s.ex >= 0.02) { const c = (a.L + a.R) / 2, m = (Math.round(c / Math.PI) * Math.PI - c) * 0.2; if (Math.abs(m) > 1e-4) { a.L += m; a.R += m; mv = true; } } pose(); const P = [[0.05, 0.3, 0.26], [0, 0.36, 0], [0, -0.42, 0], [0, 0.5, 0.25], [0, 0.75, -0.2], [0.75, 0.3, 0]], X = [[0, 0, EX.R], [0, EX.sp, 0], [0, 0, 0], [0, 0.12, EX.case], [0, 0.03, EX.crown], [EX.pn, 0, EX.crown]]; Q.lab.forEach((l, i) => { l.on = i < s.parts && off[i] < 0.1 && (s.ex > 0.25 || i === s.sel); l.at.position.set(...P[i].map((v, k) => v + X[i][k] * s.ex)); }); return mv; }
  function tick4(dt) { if (!cad) return; layout(); spin(dt); const d = s.dl / 100, n = [20 * (1 + d), 20, 20 * (1 - d)]; LV.L.set(`左 <b>${fmt(n[0])} rpm</b>`); LV.R.set(`右 <b>${fmt(n[2])} rpm</b>`); LV.c.set(`殼 <b>${s.play ? 20 : 0} rpm</b>`); LV.L.on = LV.R.on = s.play;
    plot(lab.q('df-cv'), { x: [-1.4, 1.4], y: [-2, 44], yt: [0, 20, 40], yl: '轉速 rpm', area: [], s: [{ p: [[-1, n[0]], [1, n[2]]], c: '#8b96a3', w: 3 }, { p: [[0, 0], [0, 20]], c: '#d0d6de', w: 1.4, dash: [4, 4] }], dots: [[-1, n[0], C.L], [0, 20, C.in], [1, n[2], C.R]], xt: [] });
    lab.put('df-say', !s.play ? '殼停住：一輪往前轉多少，另一輪就往後轉多少。' : Math.abs(d) < 0.01 ? '直行：三者同速，行星小齒輪不自轉。' : Math.abs(Math.abs(d) - 1) < 0.01 ? `一輪停住，另一輪轉成 <b>兩倍</b>：40 rpm。` : `平均 = (${fmt(n[0])} + ${fmt(n[2])}) ÷ 2 = <b>20 rpm</b>，等於殼。`); }
  function tick5(dt) { if (!cad) return; layout(); const lock = s.lock === '1'; cur.lk = lerp(cur.lk, lock ? 1 : 0, Math.min(1, dt * 6 || 0.2)); Q.sl.position.z = 0.1 * (1 - cur.lk); if (lock) { const dd = a.R - (a.L + a.R) / 2, t = Math.round(dd / (TAU / 6)) * TAU / 6, m = (t - dd) * 0.2; a.R += m; a.L -= m; } spin(dt); const f = [s.mu * NW, lock ? VEH.muR * NW : Math.min(s.mu, VEH.muR) * NW], F = f[0] + f[1], ok = F >= NEED; fA.forEach((o, i) => o.set(V((i ? 1 : -1) * (WX + 0.95), -WR + 0.4, 2.7), V(0, 0, -1), 0.8 + f[i] / 700));
    { const g = s.mu < 0.2 ? ['冰', C.ice] : s.mu < 0.5 ? ['濕泥', '#a98a6a'] : ['乾土', C.soil]; LV.a.set(`左：<b>${g[0]}</b>`); ice.material = lab.mat(g[1]); } LV.L.set(ok ? '左輪：滾動' : '左輪：<b>空轉</b>'); LV.R.set(ok ? '右輪：滾動' : '右輪：<b>不動</b>'); LV.c.set(ok ? '車子前進' : '車子不動'); setBars([['df-a', f[0], `${fmt(f[0])} N`], ['df-b', f[1], `${fmt(f[1])} N`], ['df-c', F, `${fmt(F)} N`], ['df-d', NEED, `${fmt(NEED)} N`]], 2 * VEH.muR * NW);
    lab.put('df-say', ok ? lock ? `鎖上：右輪用上自己的抓地力，合計 ${fmt(F)} N，<b>足以脫困</b>。` : `左輪抓地夠，兩輪合計 ${fmt(F)} N，<b>足以脫困</b>。` : lock ? '兩輪合計仍不夠。' : `右輪明明抓得住 ${fmt(VEH.muR * NW)} N，卻只分到 ${fmt(f[1])} N。合計還差 ${fmt(NEED - F)} N，<b>動不了</b>。`); }
  function tick6(dt) { if (!cad) return; layout(); Q.sl.position.z = 0; const slip = pull(s.type, s.mu) < NEED, load = clamp(s.mu / 0.35, 0, 1); if (s.type === 'plate') Q.pk.forEach(h => { h.position.z = h.z0 + h.k * (1 - load) * 0.006 * (h.i + 1); }); if (s.type === 'lock') { const dd = (a.R - a.L) / 2, t = Math.round(dd / (TAU / 6)) * TAU / 6, m = (t - dd) * 0.3; a.R += m; a.L -= m; } spin(dt); const F = pull(s.type, s.mu), f0 = s.mu * NW, f1 = F - f0; setBars([['df-a', f0, `${fmt(f0)} N`], ['df-b', f1, `${fmt(f1)} N`]], VEH.muR * NW);
    const mus = Array.from({ length: 69 }, (_, i) => 0.02 + i * 0.01), ln = t => mus.map(m => [m, pull(t, m) / 1000]), ks = Object.keys(TYPES).filter(t => t !== s.type); plot(lab.q('df-cv'), { x: [0, 0.7], y: [0, 7], xt: [0, 0.2, 0.4, 0.6], yt: [0, 2, 4, 6], yl: '合計牽引力 kN', xl: '左輪附著係數', s: [...ks.map(t => ({ p: ln(t), c: '#b6bec8', w: 1.5 })), { p: [[0, NEED / 1000], [0.7, NEED / 1000]], c: '#d92b14', w: 1.2, dash: [4, 4] }, { p: ln(s.type), c: '#e8890c', w: 3 }], dots: [[s.mu, F / 1000, '#e8590c']] });
    lab.put('df-say', `合計 ${fmt(F)} N，${slip ? `還差 ${fmt(NEED - F)} N，<b>動不了</b>` : '<b>足以脫困</b>'}；右輪的力是左輪的 ${fmt(f1 / f0, 1)} 倍。`); }

  // ==================== 共用 ====================
  function shot(k) { if (k === 0) return { c: [-1.6, -0.3, -2.6], w: 10.8, h: 10, dir: [0.12, 0.95, 1] }; if (k === 1) return { c: [1.4, 0, 0], w: 20.4, h: 8.4, dir: [0.14, 0.16, 1] };
    if (k === 2) return { c: [lerp(0, -1.6, s.ex), 0, 0], w: lerp(11, 19.5, s.ex), h: 9.8, dir: [0.42, 0.34, 1] }; if (k === 3) return { c: [0, 0, 0], w: 13, h: 7.6, dir: [0.3, 0.3, 1] }; if (k === 4) return { c: [0, 0, 0], w: 14, h: 8, dir: [0.42, 0.5, 1] };
    return s.type === 'worm' ? { c: [0, 0, 0], w: 10.4, h: 7.2, dir: [0.3, 0.3, 1] } : s.type === 'plate' ? { c: [0, 0, 0], w: 12.4, h: 7, dir: [0.25, 0.28, 1] } : { c: [0, 0, 0], w: 11, h: 8.8, dir: [0.4, 0.32, 1] }; }
  const scale = k => { const K = k === 2 ? 5.4 : k < 5 ? 2.9 : s.type === 'plate' ? 6.6 : 5; S3.scale.setScalar(K); };
  function type6() { lab.put('df-tb', TTXT[s.type]); scale(5); if (s.type === 'worm') { note.textContent = '蝸輪式：齒形示意'; } else note.textContent = s.type === 'plate' ? '摩擦片間隙放大示意' : s.type === 'lock' ? '差速鎖的爪形為示意' : ''; floor(0, 9, s.type === 'plate' ? -3.4 : -4); if (cad) layout(); lab.frame(); }
  let kk = -1;
  function enter(k) { const re = kk !== k; kk = k; G1.visible = k === 0; G2.visible = k === 1; G3.visible = k >= 2; GV.visible = k === 3 || k === 4; GR.visible = k === 4; fA.forEach(o => { o.visible = k === 4; }); LV.a.on = LV.b.on = LV.k.on = k === 4; LV.L.on = LV.R.on = LV.c.on = true; Q.lab.forEach(l => { l.on = false; }); note.textContent = k === 4 ? '差速鎖的爪形為示意' : ''; lab.setCut(k === 2 && s.cut === '0' ? [] : HALF); const B = (id, f, show, set) => lab.bind(id, () => s[f], show, v => { s[f] = v; if (set) set(v); });
    if (k === 0) { B('df-s', 'S', v => `${fmt(v, 1)} m`); B('df-r', 'R', v => `${fmt(v, 1)} m`); lab.bindSeg('df-ax', () => s.axle, v => { s.axle = v; }); floor(0, 0, 0); hints([L1.g]); }
    if (k === 1) { if (re) { st2.x1 = st2.x2 = 0; } lab.bind('df-x', () => (st2.x1 + st2.x2) / 2 * UM, v => `${fmt(v)} mm`, setX); lab.bindSeg('df-m', () => s.mode, v => { s.mode = v; st2.x1 = st2.x2 = 0; lab.sync(); }); B('df-f', 'F', v => `${fmt(v)} N`); floor(0, 19, -r2 - 1.3); hints([L2.g, L2.g2]); }
    if (k >= 2 && !cad && !msg.on) { msg.on = true; loadDrivetrain().then(c => { build(c); msg.on = false; scale(lab.step); lab.dirty(); }).catch(e => { console.error('diff CAD', e); msg.set('零件模型讀取失敗，請重新整理。'); }); }
    if (k >= 2) scale(k); if (k === 2) { lab.bind('df-ex', () => s.ex, v => fmt(v * 100) + '%', v => { s.ex = v; lab.frame(); }); lab.bindSeg('df-cut', () => s.cut || '1', v => { s.cut = v; lab.setCut(v === '0' ? [] : HALF); }); lab.info.querySelectorAll('#df-parts button').forEach(b => b.addEventListener('click', () => selPart(+b.dataset.p))); floor(0, 11, -4.4); hints([]); }
    selPart(s.sel); if (k === 3) { if (re) { s.spin = 'st'; s.dl = 0; } const SPN = { st: 0, tn: -24, hl: -100, hr: 100 }; lab.bindSeg('df-sp', () => s.spin, v => { s.spin = v; s.dl = SPN[v]; lab.sync(); }); B('df-dl', 'dl', v => Math.abs(v) < 1 ? '相同' : v > 0 ? `左快 ${fmt(v)}%` : `右快 ${fmt(-v)}%`, v => { s.spin = Object.keys(SPN).find(q => SPN[q] === v) || ''; lab.sync(); }); floor(0, 13, -2.5); hints([LV.g1, LV.g2]); }
    if (k === 4) { B('df-mu', 'mu', v => fmt(v, 2)); lab.bindSeg('df-lk', () => s.lock, v => { s.lock = v; }); floor(0, 0, 0); hints([]); }
    if (k === 5) { B('df-mu', 'mu', v => fmt(v, 2)); lab.bindSeg('df-ty', () => s.type, v => { s.type = v; type6(); }); hints([]); type6(); } syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn primary cl-next" hidden></button><button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const note = document.createElement('div'); note.className = 'eg-note'; lab.stage.appendChild(note);
  const nx = bar.querySelector('.cl-next'), bp = bar.querySelector('.eg-play'), syncBar = () => { bp.hidden = lab.step < 2; bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame()); nx.addEventListener('click', () => { s.sel = s.parts; s.parts++; selPart(s.sel); });
  let last = '', busy = 0;
  function tick(dt) { const k = lab.step, mv = [tick1, tick2, tick3, tick4, tick5, tick6][k](dt), sig = JSON.stringify(s) + [a.L, a.R, st2.x1, st2.x2, cad ? 1 : 0, cur.lk.toFixed(3)].join(); if (sig !== last) { last = sig; busy = 30; } if (mv) busy = 30; return busy-- > 0; }
  lab.start(); window.DIFF_LAB = { s, lab, Q, a, st2, cur, NW, NEED, pull };   // 測試用
}
