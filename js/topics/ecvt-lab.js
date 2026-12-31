// 原理圖鑑｜油電變速 e-CVT（第 2 層元件頁，#ecvt、data-goto="ecvt:步驟"）
// 1 行星齒輪組（抓住一個）→ 2 三個轉速連成一條線（拖三顆球）→ 3 扭矩與功率分兩路 → 4 沒有段數的變速 → 5 MG1 的工作與轉速上限
// 齒數 30／23／78 與齒形、姿勢在 planet-geo.js（和 Corolla Cross 的變速驅動共用）；力矩在 #torque、馬達發電在 #magnet、功率在 #energy；整車的配置在汽車頁。
// 顏色：橘 = 太陽與 MG1、綠 = 行星架與引擎、藍 = 環齒輪與車輪。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1500';
import { take, pt as P, todo, why, NOW, tracker, bo as B } from './explain.js?v=1500';
import * as G from './part-geo.js?v=1500';
import { PLANET, planetSet, planetPose, planetSpeed, toothRing } from './planet-geo.js?v=1500';
import { coil } from './motor-geo.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const C = { sun: '#ee8a3c', eng: '#3f9f63', ring: '#4d86d6', pl: '#cfd6de', steel: '#c9d1da', cast: '#59616c', dark: '#3a424d', cu: '#c9793f', bed: '#aab4bf' };
// ---------- 數值 ----------
const TYRE = 0.33, FINAL = 2.834, RV = 1 / 3.6 / (TAU * TYRE) * 60 * FINAL;   // 環齒輪轉速 = 車速 km/h × 22.8（輪胎半徑 0.33 m 為估計值）
const MAX = 10000, EMAX = 5200, GEARS = [3.55, 1.9, 1.31, 0.97, 0.82].map(g => g * 4.3);                // MG1 上限；對照用的五速手排總齒比（示例值）
const s = { hold: 'ring', n1: 1000, e: 2000, r: 1000, T: 100, v: 50, e4: 2000, e5: 1300, v5: 0, mode: 'park', play: true };
const sunOf = (e, r) => planetSpeed({ carrier: e, ring: r }).sun, ringOf = v => v * RV;

const go = (h, k, t) => `<a href="#${h}" data-goto="${h}:${k}">${t}</a>`, cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`, key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const SRC = ['齒數、扭矩比例、減速比與 MG1 的轉速上限：PriusChat 論壇引用的豐田 P610 資料（未核對原始文件）', '車速換算用輪胎半徑 0.33 m（估計值）；齒輪模數、斜齒角與馬達外形為示意'];
const pt = (id, t, c) => P(id, t, c || '#868e96');
const STEPS = [
  { s: '齒輪組', t: '行星齒輪組', src: SRC,
    html: () => `${take('行星齒輪組有三個端點。固定其中一個，另外兩個的轉速比就由齒數決定。')}
      <p>中央是${pt('sun', '太陽齒輪', C.sun)}，外圈是內側有齒的${pt('ring', '環齒輪', C.ring)}。四顆${pt('planet', '行星齒輪')}夾在中間，同時咬住內外兩邊，自轉的同時繞著中心公轉。帶著它們公轉的是${pt('carrier', '行星架', C.eng)}（carrier）。</p>
      ${todo([{ do: '「固定」切到「行星架」', see: '行星齒輪原地自轉，環齒輪反方向轉，轉速降到 0.38 倍。' }, { do: '「固定」切到「太陽」', see: '環齒輪和行星架同方向，轉速是 1.38 倍。' }])}
      ${NOW}${box(seg('ec-hold', '固定', [['ring', '環齒輪'], ['carrier', '行星架'], ['sun', '太陽']]) + ctl('ec-n1', '輸入轉速', 200, 3000, 50))}
      ${res([['ec-a', '輸入（rpm）'], ['ec-b', '輸出（rpm）']])}
      ${why('三個端點各有什麼用途', `<p>自動變速箱用離合器輪流固定不同的端點，換一個就換一檔。油電車的做法不同，三個端點都不固定：太陽齒輪接馬達 MG1，行星架接引擎，環齒輪接車輪。電腦控制 MG1 的轉速，引擎和車輪之間的轉速比就跟著改變。</p>`)}`,
    adv: { has: '公式、齒數', html: () => `<div class="fx"><span class="main">30 · n<sub>太陽</sub> + 78 · n<sub>環</sub> = 108 · n<sub>架</sub></span></div>${gloss([['30、78', '太陽和環齒輪的齒數。行星 23 齒，只負責傳遞，不影響比例。'], ['108', '30 + 78。'], ['n', '轉速（rpm），方向相反就是負的。']])}<p class="small">四顆行星要能均分裝進去，(30 + 78) ÷ 4 必須是整數，這裡是 27。30 + 2 × 23 只有 76，比 78 少 2，齒形要經過轉位才咬得起來。</p>` } },
  { s: '轉速直線', t: '三個轉速的直線關係', src: SRC,
    html: () => `${take('把三個端點的轉速畫成高度，間距照齒數 30：78 排列，三點一定在同一條直線上。')}
      <p>${pt('bCar', '綠球', C.eng)}是引擎，${pt('bRing', '藍球', C.ring)}是環齒輪，也就是車速，${pt('bSun', '橘球', C.sun)}是 MG1（motor-generator 1）。中間橫線是 0 rpm，低於橫線代表反轉。上下兩個紅色擋塊是 MG1 的轉速上限。</p>
      ${todo([{ do: '藍球拉到 0，綠球拉到 1,000 rpm', see: '車子停著，引擎在轉。MG1 是 3,600 rpm。' }, { do: '綠球不動，藍球拉到 2,000 rpm', see: '車速約 88 km/h，MG1 變成 −1,600 rpm，也就是反轉。' }])}
      ${NOW}${box(ctl('ec-e2', '引擎（綠）', 0, EMAX, 50) + ctl('ec-r2', '環齒輪（藍）', 0, 4000, 50))}
      ${res([['ec-s2', 'MG1 轉速'], ['ec-v2', '車速']])}
      ${why('為什麼動的是 MG1', `<p>車速由車輪決定，環齒輪的轉速就固定了。引擎的轉速要依油門需要設定。直線上兩點確定，第三點的位置只有一個，所以 MG1 必須配合。反過來說，電腦要改變引擎轉速，只要調整 MG1 的轉速。</p>`)}`,
    adv: { has: '公式、為什麼是直線', html: () => `<div class="fx"><span class="main">n<sub>MG1</sub> = 3.6 · n<sub>引擎</sub> − 2.6 · n<sub>環</sub></span></div><p class="small">3.6 = 108 ÷ 30，2.6 = 78 ÷ 30。齒數多的環齒輪影響比較大，所以綠柱離藍柱近、離橘柱遠。這種圖叫槓桿圖（lever diagram）。環齒輪再經過 2.834 的減速到車輪，每小時 1 公里約是 ${fmt(RV, 1)} rpm。</p>` } },
  { s: '分兩路', t: '引擎扭矩分成兩路', src: SRC,
    html: () => `${take('引擎扭矩固定以 72：28 分到車輪和 MG1。功率的比例不固定，會隨車速改變。')}
      <p>${pt('fCar', '引擎扭矩', C.eng)}往上推，${pt('fRing', '環齒輪的扭矩', C.ring)}和${pt('fSun', 'MG1 的扭矩', C.sun)}往下壓，像<a href="#torque" data-goto="torque:0">槓桿</a>一樣平衡。環齒輪這一路直接傳到車輪；MG1 這一路先發電，再由驅動馬達 MG2 變回扭矩。</p>
      ${todo([{ do: '「車速」拉到 120 km/h', see: 'MG1 幾乎停住，電的路徑接近 0 kW，功率幾乎全由齒輪傳遞。' }, { do: '「引擎扭矩」拉到 140 N·m', see: '兩邊的扭矩一起變大，101 和 39 N·m，比例仍是 72：28。' }])}
      ${NOW}${box(ctl('ec-T', '引擎扭矩', 20, 142, 1) + ctl('ec-v3', '車速', 0, 140, 1))}
      ${cv('ec-cv3', '兩條路徑的功率隨車速變化')}${key([[C.ring, '齒輪直接傳遞'], [C.sun, '先變成電']])}
      ${why('扭矩固定，功率為什麼會變', `<p><a href="#energy" data-goto="energy:2">功率</a>等於扭矩乘轉速。車速低時 MG1 轉得快，大部分功率走電的路徑。車速升高，環齒輪加快、MG1 變慢，功率就移到齒輪這一路。齒輪的損失比較小，所以中高速巡航的效率高。</p>`)}`,
    adv: { has: '公式、負的功率', html: () => `<div class="fx"><span class="main">T<sub>太陽</sub> = T<sub>引擎</sub> × 30 ÷ 108　　T<sub>環</sub> = T<sub>引擎</sub> × 78 ÷ 108</span></div><div class="fx"><span class="main">P = T · 2π n ÷ 60</span></div><p class="small">引擎固定在 2,000 rpm。約 ${fmt(3.6 / 2.6 * 2000 / RV)} km/h 時 MG1 停在 0，全部走齒輪。再快，MG1 變成反轉，電的路徑變成負值，代表 MG1 在用電，電由 MG2 發出。功率在兩顆馬達之間循環，損失會增加。沒有計入齒輪和馬達的損失。</p>` } },
  { s: '無段', t: '無段變速', src: SRC,
    html: () => `${take('引擎維持同一個轉速，車子也能從靜止加速到 120 km/h。連續改變的是 MG1 的轉速。')}
      <p>引擎帶動的${pt('carrier', '行星架', C.eng)}維持定速，${pt('ring', '環齒輪', C.ring)}隨車速加快，${pt('sun', '太陽齒輪', C.sun)}和 MG1 相應減慢。</p>
      ${todo([{ do: '按下方的「加速」', see: '車速持續上升，引擎維持 2,000 rpm。MG1 從 7,200 rpm 逐漸降到 0 附近。' }, { do: '「引擎轉速」拉到 1,400 rpm', see: '綠線降低，車速不變，相當於換到更高的檔位。' }])}
      ${NOW}${box(ctl('ec-e4', '引擎轉速', 1200, 2700, 50) + ctl('ec-v4', '車速', 0, 120, 1))}
      ${cv('ec-cv4', '引擎轉速隨車速變化')}${key([[C.eng, '油電車的引擎'], ['#adb5bd', '五速手排（示例）']])}
      ${why('引擎轉速固定有什麼好處', `<p>汽油引擎只在某一段轉速和負載範圍內效率最高。手排車的轉速隨車速變動，經常離開這個範圍。這套系統可以讓引擎多停留在高效率區，稱為電子無段變速（e-CVT）。齒輪始終嚙合，沒有皮帶，和${go('gearbox', 5, '一般變速箱')}的換檔方式不同。</p>`)}`,
    adv: { has: '相當的齒輪比、限制', html: () => `<div class="fx"><span class="main">相當的齒輪比 = n<sub>引擎</sub> ÷ n<sub>車輪</sub> = <b id="ec-g4"></b></span></div><p class="small">真的車不會整路用同一個轉速。踩得深，電腦會把引擎拉高，換到更多馬力；輕踩就降低。灰線是五速手排、每次拉到 4,000 rpm 換檔的示例。</p>` } },
  { s: 'MG1', t: 'MG1 的工作與上限', src: SRC,
    html: () => `${take('MG1 提供反作用扭矩，引擎的動力才傳得到車輪。它的轉速有上限。')}
      <p>${pt('mg', 'MG1', C.sun)} 的轉子和太陽齒輪同軸。它要頂住引擎扭矩的 28%，否則太陽齒輪只會空轉。</p>
      ${todo([{ do: '切到「起動」', see: 'MG1 用電，把引擎帶到 900 rpm 後點火。' }, { do: '切到「高速」', see: 'MG1 反轉，用電頂住引擎扭矩。' }, { do: '「車速」拉到 0，「引擎」拉到 3,000 rpm', see: '進入紅色區域，MG1 10,800 rpm，超過上限。' }])}
      ${NOW}${box(seg('ec-md', '情況', [['start', '起動'], ['park', '停車充電'], ['ev', '純電'], ['fast', '高速']]) + ctl('ec-e5', '引擎', 0, EMAX, 50) + ctl('ec-v5', '車速', 0, 180, 1))}
      ${cv('ec-cv5', '引擎轉速與車速的允許範圍')}${key([['#e03131', 'MG1 超過 10,000 rpm'], [C.sun, 'MG1 停在 0']])}
      ${why('高速時引擎為什麼一定要轉', `<p>車速升高，環齒輪加快。引擎如果停著，MG1 的反轉轉速跟著升高，約 170 km/h 就碰到上限。實際上電池功率有限，電腦會更早啟動引擎。</p>`)}`,
    adv: { has: '上限怎麼算', html: () => `<div class="fx"><span class="main">−10,000 ≤ 3.6 · n<sub>引擎</sub> − 2.6 · n<sub>環</sub> ≤ 10,000</span></div><p class="small">車子不動時引擎最多 ${fmt(MAX / 3.6)} rpm，因為 MG1 已經到上限。引擎不轉時，光看這個上限可以到 ${fmt(MAX / 2.6 / RV)} km/h，實際上還受電池和馬達功率限制，引擎會更早啟動。</p>` } },
];
const bo = B, TX = {
  start: '用電，正在帶動引擎，取代啟動馬達。', park: `${bo('發電')}，替電池充電。車輪不動，功率全部給 MG1。`, ev: '不出力，被齒輪帶著反轉。車子由 MG2 驅動。', fast: '用電，以反轉方向頂住引擎扭矩。', own: '' };
// ---------- 動手清單的判定與即時結果句 ----------
const RULE = L => ({
  0: { ok: () => [s.hold === 'carrier', s.hold === 'sun'], now: () => { const n = L.speeds(), [a, b] = { ring: ['carrier', 'sun'], carrier: ['sun', 'ring'], sun: ['carrier', 'ring'] }[s.hold], k = n[b] / n[a]; return `輸出 ÷ 輸入 = ${bo(fmt(k, 2))}${k < 0 ? '，負號代表反轉' : ''}。`; } },
  1: { ok: m => { const near = Math.abs(s.e - 1000) <= 100; if (near && s.r <= 50) m.a = 1; return [near && s.r <= 50, m.a && near && Math.abs(s.r - 2000) <= 100]; }, now: () => `3.6 × ${fmt(s.e)} − 2.6 × ${fmt(s.r)} = ${bo(`${fmt(3.6 * s.e - 2.6 * s.r)} rpm`)}` },
  2: { ok: () => [s.v >= 117 && s.v <= 126, s.T >= 138], now: () => { const f = TAU / 60000, a = s.T * PLANET.toRing * ringOf(s.v) * f, b = s.T * PLANET.toSun * sunOf(2000, ringOf(s.v)) * f; return `齒輪 ${bo(`${fmt(a, 1)} kW`)}，電 ${bo(`${fmt(b, 1)} kW`)}${b < -0.05 ? '。負值代表 MG1 在用電' : ''}。`; } },
  3: { ok: m => { if (L.st.run) { m.v ??= s.v; if (s.v - m.v > 25) m.a = 1; } else delete m.v; return [m.a, s.e4 <= 1450]; }, now: () => `車速 ${fmt(s.v)} km/h，引擎 ${fmt(s.e4)} rpm，MG1 ${bo(`${fmt(sunOf(s.e4, ringOf(s.v)))} rpm`)}。` },
  4: { ok: () => [s.mode === 'start' && L.st.start > 1.8, s.mode === 'fast', Math.abs(L.speeds().sun) > MAX + 1], now: () => { const n = L.speeds(), x = Math.abs(n.sun) > MAX + 1; return x ? `MG1 ${bo(`${fmt(n.sun)} rpm`)}，${bo('超過上限')}，電腦不會允許這種組合。` : `MG1 ${bo(`${fmt(n.sun)} rpm`)}${TX[s.mode] ? '，' + TX[s.mode] : '，在允許範圍內。'}`; } },
});
const MODE = { start: [900, 0], park: [1300, 0], ev: [0, 50], fast: [1500, 140] };

const $c = document.getElementById('eccanvas'); if ($c) firstVisit('ecvt', init);
function init() {
  const lab = createLab({ view: 'ecvt', canvas: 'eccanvas', info: 'ecinfo', eyebrow: '元件 · 傳動', title: '油電變速', concept: 'ecvt', steps: STEPS, enter, tick, shot, parts: { sun: () => sunG, ring: () => ringG, carrier: () => carG, planet: () => plG, mg: () => [MG, sunG], bSun: () => ball.sun, bCar: () => ball.carrier, bRing: () => ball.ring, fSun: () => F.sun, fCar: () => F.carrier, fRing: () => F.ring } }), { scene, mesh, label } = lab;
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; }, M = (g, c, p, o = {}) => mesh(g, c, { parent: p, ...o }), Z = G.alongZ;
  const YF = -4.05, shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.6 });
  function arrow(color, parent, r = 0.1) { const g = grp(parent), a = M(new THREE.CylinderGeometry(r, r, 1, 18).translate(0, 0.5, 0), color, g), h = M(new THREE.ConeGeometry(r * 2.5, r * 5, 24).translate(0, r * 2.5, 0), color, g); g.set = (p, up, len) => { g.position.copy(p); g.rotation.z = up ? 0 : Math.PI; const L = Math.max(0.01, len - r * 5); a.scale.y = L; h.position.y = L; g.visible = len > r * 5.4; }; return g; }

  // ==================== 齒輪組：軸沿 z，中心 (GX, 0) ====================
  const GX = -4.1, m = 0.074, W = 0.86, set = planetSet({ m, w: W, helix: 18, bore: [8 * m, 6.2 * m], ringR: 43.6 * m, n: 5, steps: 3 }), R = set.radii, P = PLANET, gear = grp(scene, GX, 0, 0);
  const sunG = grp(gear), carG = grp(gear), ringG = grp(gear), plG = Array.from({ length: P.n }, () => grp(gear));
  // 太陽：軸往後接 MG1 的轉子
  M(set.sun, C.sun, sunG); M(Z(G.turned([[4.6 * m, -3.6], [8.05 * m, -3.6], [8.05 * m, W / 2 + 0.06], [4.6 * m, W / 2 + 0.06]], 0.02, { n: 48 })), C.sun, sunG, { line: false }); M(Z(G.mark(8.05 * m, W / 2 - 0.1, W / 2 + 0.05, 1, 0.5)), '#ffffff', sunG, { line: false });
  // 環齒輪：外圈一條標記，後面的盤接到輸出齒輪
  M(set.ring, C.ring, ringG); const RO = 43.6 * m; M(G.merge(...[0].map(a => G.slab(G.rect(0.3, 0.1, 0.03, RO - 0.13, 0), W * 0.54, W * 0.54 + 0.025, { b: 0.006 }).rotateZ(a))), '#ffffff', ringG, { line: false });
  { const o = toothRing(0.118, 58, 0, { n: 3 }), shp = new THREE.Shape(o); M(G.slab(shp, -W / 2 - 0.62, -W / 2 - 0.1, { b: 0.03, holes: [G.circle(R.ring.tip * 0.985, 0, 0, 80)] }), C.ring, ringG); }
  // 行星與行星架：前面一片四臂的架子，中間接引擎軸
  for (const g of plG) { M(set.planet, C.pl, g); M(G.slab(G.circle(0.075, R.planet.root * 0.8, 0, 20), W / 2 - 0.01, W / 2 + 0.018, { b: 0.004 }), '#ffffff', g, { line: false }); }
  { const a = R.a, hub = 0.88, pr = 0.5, out = []; for (let i = 0; i < 4; i++) { const c = i * TAU / 4; for (let k = -6; k <= 6; k++) { const t = c + k / 6 * 1.35; out.push([a * Math.cos(c) + pr * Math.cos(t), a * Math.sin(c) + pr * Math.sin(t), 0]); } const d = c + TAU / 8; for (let k = -3; k <= 3; k++) out.push([hub * Math.cos(d + k * 0.1), hub * Math.sin(d + k * 0.1), 0]); }
    const pins = Array.from({ length: 4 }, (_, i) => G.circle(0.24, a * Math.cos(i * TAU / 4), a * Math.sin(i * TAU / 4), 30)); M(G.slab(G.poly(out, 0), W / 2 + 0.07, W / 2 + 0.27, { b: 0.035, seg: 2, holes: [G.circle(0.3, 0, 0, 36), ...pins] }), C.eng, carG);
    M(G.merge(...Array.from({ length: 4 }, (_, i) => Z(G.rod(0.237, -W / 2 - 0.02, W / 2 + 0.31, 0.03, { n: 32 })).translate(a * Math.cos(i * TAU / 4), a * Math.sin(i * TAU / 4), 0))), C.steel, carG);
    M(G.merge(Z(G.turned([[0, W / 2 + 0.1], [0.62, W / 2 + 0.1], [0.62, W / 2 + 0.36], [0.4, W / 2 + 0.46], [0.4, W / 2 + 0.95], [0, W / 2 + 0.95]], 0.03, { n: 48 })), G.splineShaft(0.33, W / 2 + 0.9, W / 2 + 1.4, 18).rotateY(-Math.PI / 2)), C.eng, carG); M(G.slab(G.rect(0.36, 0.09, 0.03, 0.62, 0), W / 2 + 0.268, W / 2 + 0.29, { b: 0.005 }), '#ffffff', carG, { line: false }); }
  // MG1：後面的馬達。定子疊片、銅線圈、轉子（和太陽同軸）
  let MG; { const st = MG = grp(gear, 0, 0, -2.75), n = 18, r1 = 2.62, r0 = 1.72, sh = G.circle(r1, 0, 0, 90), slots = new THREE.Shape(), q = []; for (let i = 0; i < n; i++) { const c = i / n * TAU, h = TAU / n / 2; for (const [r, a] of [[r0, -h * 0.82], [r0, h * 0.82], [r0 + 0.1, h * 0.86], [r0 + 0.14, h * 0.5], [r1 - 0.28, h * 0.5], [r1 - 0.28, h * 0.99]]) q.push(new THREE.Vector2(r * Math.cos(c + a), r * Math.sin(c + a))); q.push(new THREE.Vector2((r1 - 0.28) * Math.cos(c + h * 1.5), (r1 - 0.28) * Math.sin(c + h * 1.5))); } slots.setFromPoints(q);
    M(G.slab(sh, -0.62, 0.62, { b: 0.02, holes: [slots] }), '#98a3af', st); const cg = coil({ w: 0.36, h: 1.26, x0: r0 + 0.17, x1: r1 - 0.3, r: 0.05, layers: 1, seg: 6 }).rotateX(Math.PI / 2); M(G.merge(...Array.from({ length: n }, (_, i) => cg.clone().rotateZ(i / n * TAU))), C.cu, st, { line: false });
    M(Z(G.turned([[r1, -0.86], [r1 + 0.2, -0.86], [r1 + 0.2, 0.74], [r1, 0.74]], 0.03, { n: 90 })), C.cast, st); M(G.merge(G.block(3.4, 0.24, 1.7, 0.06, 0.04).translate(0, -r1 - 1.31, -0.05), ...[-1, 1].map(k => G.slab(G.poly([[k * 0.7, -r1 - 1.2], [k * 1.6, -r1 - 1.2], [k * 1.35, -r1 + 0.55], [k * 0.95, -r1 + 0.02]], 0.04), -0.5, 0.4, { b: 0.03 }))), C.cast, st);
    const ro = grp(sunG, 0, 0, -2.75); M(Z(G.turned([[0.55, -0.6], [r0 - 0.06, -0.6], [r0 - 0.06, 0.6], [0.55, 0.6]], 0.03, { n: 80 })), '#c3a06b', ro); M(G.merge(...Array.from({ length: 8 }, (_, i) => G.slab(G.rect(0.12, 0.62, 0.03, r0 - 0.24, 0), 0.59, 0.625, { b: 0.008 }).rotateZ(i / 8 * TAU))), C.dark, ro, { line: false }); }
  const clamp3 = grp(gear); M(G.merge(G.block(0.7, 0.5, 0.7, 0.08, 0.05).translate(0, -0.12, 0), G.block(1.2, 0.22, 1.0, 0.06, 0.04).translate(0, -0.46, 0)), '#e03131', clamp3);
  const post = ['ring', 'carrier'].map(k => { const g = grp(gear, k === 'ring' ? -RO - 0.88 : 0, 0, k === 'ring' ? 0 : W / 2 + 1.12), y = k === 'ring' ? 0.5 : -1.22; M(G.merge(G.block(0.32, y - YF, 0.6, 0.05, 0.03).translate(0, (y + YF) / 2, 0), G.block(1.1, 0.16, 1.2, 0.05, 0.03).translate(0, YF + 0.08, 0)), C.cast, g); g.k = k; return g; });

  // ==================== 轉速直線圖（槓桿圖） ====================
  const XS = 2.15, XR = 6.5, XC = lerp(XS, XR, 78 / 108), K = 3.45 / 10000, X = { sun: XS, carrier: XC, ring: XR }, bd = grp(scene, 0, 0, -0.55), cols = { sun: C.sun, carrier: C.eng, ring: C.ring };
  { const g = G.gridBoard(XS - 0.75, XR + 0.75, -3.75, 3.75); for (const [k, v] of Object.entries(g)) if (v) { const o = M(v, { panel: '#e9edf1', grid: '#c6cfd8', frame: '#c3ccd6' }[k] || C.steel, bd, { line: k === 'frame' }); if (k === 'panel') { o.material = o.material.clone(); o.material.metalness = 0; o.material.roughness = 0.9; o.material.envMapIntensity = 0.55; } } M(new THREE.BoxGeometry(XR - XS + 1.1, 0.045, 0.02).translate((XS + XR) / 2, 0, 0.03), '#39424e', bd, { line: false }); }
  const rail = grp(); for (const k in X) M(G.at(G.alongY(G.rod(0.07, -3.55, 3.55, 0.02)), X[k], 0, -0.3), C.steel, rail); M(G.merge(...Object.values(X).flatMap(x => [-3.55, 3.55].map(y => G.block(0.34, 0.2, 0.42, 0.04, 0.03).translate(x, y, -0.34)))), C.cast, rail);
  { const L = []; for (let v = -10000; v <= 10000; v += 2500) L.push(new THREE.BoxGeometry(v % 5000 ? 0.12 : 0.24, 0.022, 0.015).translate(XS - 0.4, v * K, -0.5)); M(G.merge(L), '#39424e', rail, { line: false }); }
  const ball = {}, bl = {}; const rod = M(Z(G.rod(0.055, -0.5, 0.5, 0.01)).rotateY(Math.PI / 2), C.dark, rail);
  for (const k in X) { ball[k] = grp(rail, X[k], 0, -0.05); M(new THREE.SphereGeometry(0.25, 36, 24), cols[k], ball[k]); bl[k] = label('', pt(ball[k], k === 'carrier' ? -0.3 : 0.3, k === 'carrier' ? 0.62 : -0.3, 0.2)); }
  const lim = grp(rail); M(G.merge(...[-1, 1].map(q => G.block(0.62, 0.07, 0.3, 0.02, 0.015).translate(XS, q * (MAX * K + 0.27), -0.2))), '#e03131', lim);
  const F = { sun: arrow(C.sun, rail), carrier: arrow(C.eng, rail), ring: arrow(C.ring, rail) }, FL = Object.fromEntries(Object.keys(X).map(k => [k, label('', pt(rail, 0, 0, 0.3))]));
  const ticks = [-10000, -5000, 0, 5000, 10000].map(v => label(v ? fmt(v) : '0', pt(rail, XS - (v < 0 ? 2.0 : v ? 1.85 : 1.15), v * K + 0.1, -0.4), 'tq-tick'));
  const NM = { sun: 'MG1', carrier: '引擎', ring: '環齒輪' };
  const HP = { ring: pt(gear, -RO - 0.9, -0.55, 0.6), sun: pt(gear, 0.3, 0.75, W / 2 + 0.3), car: pt(gear, 0.55, -0.9, W / 2 + 1.4) }, LG = { sun: label('太陽 30 齒', pt(gear, 0.3, -0.35, W / 2 + 0.2)), pl: label('行星 23 齒', pt(gear, 0, 0, W / 2 + 0.2)), ring: label('環 78 齒', pt(gear, RO * 0.72, RO * 0.78, W / 2)), car: label('行星架', pt(gear, 0, 0, W / 2 + 0.4)), mg: label('MG1', pt(gear, -2.5, 2.1, -2.1)), hold: label('<b>固定</b>', HP.ring, 'tq-f') };

  // 拖球：綠球動時藍球不動，藍球動時綠球不動；橘球動時改的是引擎轉速
  const cap = () => { const n = sunOf(s.e, s.r); if (Math.abs(n) > MAX) s.e = clamp((clamp(n, -MAX, MAX) + 2.6 * s.r) / 3.6, 0, EMAX); };
  const dragBall = (k, f) => lab.drag(ball[k], { cursor: 'ns-resize', start: p => { st.d = ball[k].position.y - p.y; }, move: p => { if (lab.step !== 1) return; f((p.y + st.d) / K); cap(); lab.sync(); } });
  const st = { th: 0, thC: 0, run: false, start: 0, spin: 0 }, r50 = v => Math.round(v / 50) * 50;
  dragBall('carrier', n => { s.e = r50(clamp(n, 0, EMAX)); }); dragBall('ring', n => { s.r = r50(clamp(n, 0, 4000)); }); dragBall('sun', n => { s.e = r50(clamp((clamp(n, -MAX, MAX) + 2.6 * s.r) / 3.6, 0, EMAX)); });

  const rule = tracker(lab, RULE({ st, speeds: () => speeds() }), () => lab.step);
  // ---------- 每步的轉速 ----------
  function speeds() { const k = lab.step; if (k === 0) return s.hold === 'ring' ? planetSpeed({ carrier: s.n1, ring: 0 }) : s.hold === 'carrier' ? planetSpeed({ sun: s.n1, carrier: 0 }) : planetSpeed({ sun: 0, carrier: s.n1 }); const [e, r] = k === 1 ? [s.e, s.r] : k === 2 ? [2000, ringOf(s.v)] : k === 3 ? [s.e4, ringOf(s.v)] : [s.mode === 'start' ? 900 * clamp((st.start - 0.6) / 1.2, 0, 1) : s.e5, ringOf(s.v5)]; return planetSpeed({ carrier: e, ring: r }); }
  function tick(dt) {
    const k = lab.step, run = s.play ? dt : 0; if (k === 3 && st.run && run) { s.v += run * 9; if (s.v >= 120) { s.v = 120; st.run = false; syncBar(); } lab.sync(); } if (k === 4 && s.mode === 'start') { st.start += run; if (st.start > 4.5) st.start = 0; }
    const n = speeds(), w = TAU / 60 / 100; st.th += n.sun * w * run; st.thC += n.carrier * w * run; if (Math.abs(st.th) > 1e4) st.th = st.thC = 0;   // 畫面放慢 100 倍
    const p = planetPose(m, st.th, st.thC); sunG.rotation.z = p.sun; carG.rotation.z = p.carrier; ringG.rotation.z = p.ring; p.planets.forEach((q, i) => { plG[i].position.set(q.x, q.y, 0); plG[i].rotation.z = q.rot; });
    { const a = p.carrier + TAU / 4 * Math.round((Math.PI * 0.5 - p.carrier) / (TAU / 4)); LG.pl.at.position.set(R.a * Math.cos(a) + 0.25, R.a * Math.sin(a) + 0.35, W / 2 + 0.3); LG.car.at.position.set(R.a * Math.cos(a + TAU / 4) * 1.02 - 0.5, R.a * Math.sin(a + TAU / 4) - 0.4, W / 2 + 0.4); }
    // 槓桿圖（手機：標籤只留數字，不畫刻度）
    const nar = lab.stage.classList.contains('narrow');
    const D = { sun: n.sun, carrier: n.carrier, ring: n.ring }; for (const q in X) { ball[q].position.y = clamp(D[q] * K, -3.7, 3.7); bl[q].set(nar ? `<b>${fmt(D[q])}</b>` : `${NM[q]} <b>${fmt(D[q])}</b>`); } ticks.forEach(l => { l.on = !nar; }); bl.carrier.at.position.y = nar ? 1.25 : 0.62;
    const y1 = D.ring * K, yS = D.sun * K, x0 = Math.abs(yS) > 3.75 ? XR - (XR - XS) * (Math.sign(yS) * 3.75 - y1) / (yS - y1) : XS, y0 = clamp(yS, -3.75, 3.75), dx = XR - x0, ext = 0.3; rod.position.set((x0 + XR) / 2, (y0 + y1) / 2, -0.05); rod.rotation.z = Math.atan2(y1 - y0, dx); rod.scale.x = Math.hypot(dx, y1 - y0) + ext;
    const f3 = k === 2, T = { carrier: s.T, sun: s.T * P.toSun, ring: s.T * P.toRing }; for (const q in X) { const up = q === 'carrier', L = T[q] / 142 * 2.1 + 0.25, y = ball[q].position.y; F[q].visible = false; if (f3) F[q].set(V(X[q], up ? y - L - 0.28 : y + L + 0.28, 0.1), up, L); FL[q].on = f3; FL[q].at.position.set(X[q] + 0.22, up ? y - L * 0.6 - 0.3 : y + L * 0.75 + 0.3, 0.3); FL[q].set(`<b>${fmt(T[q])} N·m</b>`); }
    rule();
    // 數字與圖
    if (k === 0) { const H = s.hold, [a, b] = H === 'ring' ? ['carrier', 'sun'] : H === 'carrier' ? ['sun', 'ring'] : ['carrier', 'ring'], N0 = { sun: '太陽', carrier: '行星架', ring: '環齒輪' }; lab.put('ec-a', `${N0[a]} ${fmt(n[a])}`); lab.put('ec-b', `${N0[b]} ${fmt(n[b])}`); }
    if (k === 1) { lab.put('ec-s2', `${fmt(n.sun)} rpm`); lab.put('ec-v2', `${fmt(s.r / RV)} km/h`); }
    if (k === 2) { const Pm = v => s.T * P.toRing * ringOf(v) * TAU / 60 / 1000, Pe = v => s.T * P.toSun * sunOf(2000, ringOf(v)) * TAU / 60 / 1000, pts = f => [[0, f(0)], [140, f(140)]], tot = s.T * 2000 * TAU / 60 / 1000, ym = 35; plot(lab.q('ec-cv3'), { x: [0, 140], y: [-8, ym], xt: [0, 20, 40, 60, 80, 100, 120, 140], yt: [0, 10, 20, 30], yl: `功率 kW（引擎共 ${fmt(tot, 1)}）`, xl: '車速 km/h', s: [{ p: pts(Pm), c: C.ring }, { p: pts(Pe), c: C.sun }], dots: [[s.v, Pm(s.v), C.ring], [s.v, Pe(s.v), C.sun]], v: s.v }); }
    if (k === 3) { const saw = []; let v0 = 0; GEARS.forEach((g, i) => { const per = 1 / 3.6 / (TAU * TYRE) * 60 * g, v1 = i < GEARS.length - 1 ? 4000 / per : 120; saw.push([v0, Math.max(800, v0 * per)]); if (!i) saw.push([800 / per, 800]); if (v0 < 120) saw.push([Math.min(120, v1), Math.min(120, v1) * per]); v0 = Math.min(120, v1); }); plot(lab.q('ec-cv4'), { x: [0, 120], y: [0, 4400], xt: [0, 20, 40, 60, 80, 100, 120], yt: [0, 1000, 2000, 3000, 4000], yl: '引擎轉速 rpm', xl: '車速 km/h', s: [{ p: saw, c: '#adb5bd', w: 1.8 }, { p: [[0, s.e4], [120, s.e4]], c: C.eng }], dots: [[s.v, s.e4, C.eng]], v: s.v }); lab.put('ec-g4', s.v < 1 ? '無限大（車輪不動）' : `${fmt(s.e4 / (s.v * RV / FINAL), 2)}`); }
    if (k === 4) { const e = n.carrier, hi = v => (MAX + 2.6 * ringOf(v)) / 3.6, lo = v => (2.6 * ringOf(v) - MAX) / 3.6, X5 = Array.from({ length: 37 }, (_, i) => i * 5), over = Math.abs(n.sun) > MAX + 1; plot(lab.q('ec-cv5'), { x: [0, 180], y: [0, EMAX], xt: [0, 40, 80, 120, 160], yt: [0, 1000, 2000, 3000, 4000, 5000], yl: '引擎轉速 rpm', xl: '車速 km/h', s: [{ p: [...X5.map(v => [v, hi(v)]), [180, 20000], [0, 20000]], fill: 'rgba(224,49,49,.16)' }, { p: [...X5.map(v => [v, Math.max(0, lo(v))]), [180, -500], [0, -500]], fill: 'rgba(224,49,49,.16)' }, { p: X5.map(v => [v, hi(v)]), c: '#e03131' }, { p: X5.map(v => [v, Math.max(-50, lo(v))]), c: '#e03131' }, { p: X5.map(v => [v, 2.6 * ringOf(v) / 3.6]), c: C.sun, w: 1.6, dash: [5, 4] }], dots: [[s.v5, e, over ? '#e03131' : C.eng]] }); bl.sun.set(`${nar ? '' : 'MG1 '}<b>${fmt(n.sun)}</b>${over ? '　超過上限' : s.mode === 'start' ? '　出力' : e < 50 ? '　空轉' : n.sun > 60 ? '　發電' : n.sun < -60 ? '　出力' : ''}`); }
    const sig = JSON.stringify(s) + st.th.toFixed(3) + st.thC.toFixed(3) + k; if (sig !== st.sig) { st.sig = sig; st.set = 8; } return st.set-- > 0;
  }
  // ==================== 共用 ====================
  function shot(k) { return k === 0 ? { c: [GX - 0.1, -0.35, -0.8], w: 9.8, h: 8.6, dir: [0.42, 0.2, 1] } : { c: [0.05, -0.1, -0.4], w: 15.2, h: 8, dir: [0.2, 0.1, 1] }; }
  function hold() { const h = s.hold, on = lab.step === 0; clamp3.visible = on && h !== 'sun'; post.forEach(g => { g.visible = on && g.k === h; }); LG.hold.on = on; if (h === 'ring') { clamp3.position.set(-RO - 0.12, 0, 0); clamp3.rotation.set(0, 0, -Math.PI / 2); } else { clamp3.position.set(0, -0.7, W / 2 + 1.12); clamp3.rotation.set(0, 0, 0); } LG.hold.at = h === 'ring' ? HP.ring : h === 'sun' ? HP.sun : HP.car; }
  function setMode(md) { s.mode = md; }
  function enter(k) {
    const on = k > 0; bd.visible = rail.visible = on; lim.visible = k === 1 || k === 4; for (const q in X) { bl[q].on = on; FL[q].on = k === 2; } LG.pl.on = LG.car.on = LG.sun.on = LG.ring.on = k === 0; LG.mg.on = true; st.run = false;
    const rpm = v => `${fmt(v)} rpm`, kmh = v => `${fmt(v)} km/h`;
    if (k === 0) { lab.bindSeg('ec-hold', () => s.hold, v => { s.hold = v; hold(); }); lab.bind('ec-n1', () => s.n1, rpm, v => { s.n1 = v; }); }
    if (k === 1) { lab.bind('ec-e2', () => s.e, rpm, v => { s.e = v; cap(); lab.sync(); }); lab.bind('ec-r2', () => s.r, rpm, v => { s.r = v; cap(); lab.sync(); }); }
    if (k === 2) { lab.bind('ec-T', () => s.T, v => `${fmt(v)} N·m`, v => { s.T = v; }); lab.bind('ec-v3', () => s.v, kmh, v => { s.v = v; }); }
    if (k === 3) { s.v = Math.min(s.v, 120); lab.bind('ec-e4', () => s.e4, rpm, v => { s.e4 = v; }); lab.bind('ec-v4', () => s.v, kmh, v => { s.v = v; st.run = false; syncBar(); }); }
    if (k === 4) { const own = () => { setMode('own'); lab.sync(); }; setMode(s.mode); lab.bindSeg('ec-md', () => s.mode, v => { setMode(v); [s.e5, s.v5] = MODE[v]; st.start = 0; lab.sync(); }); lab.bind('ec-e5', () => s.e5, rpm, v => { s.e5 = v; own(); }); lab.bind('ec-v5', () => s.v5, kmh, v => { s.v5 = v; own(); }); }
    hold(); shade.position.set(k ? -0.2 : GX, YF - 0.02, -1.3); shade.scale.set(k ? 15 : 8.4, 6.4, 1); syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-go4>加速</button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const bp = bar.querySelector('.eg-play'), b4 = bar.querySelector('[data-go4]'); function syncBar() { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); b4.hidden = lab.step !== 3; b4.textContent = st.run ? '停止' : '加速'; } if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); b4.addEventListener('click', () => { st.run = !st.run; if (st.run) { s.play = true; if (s.v >= 119) s.v = 0; } syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  lab.start(); window.ECVT_LAB = { s, st, lab, gear, speeds };   // 測試用
}
