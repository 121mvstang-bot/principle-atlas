// 原理圖鑑｜液壓（第 2 層元件頁，#hydraulic、data-goto="hydraulic:步驟"）
// 1 兩個活塞 → 2 單向閥與手壓千斤頂 → 3 齒輪泵 → 4 滑閥 → 5 釋壓閥 → 6 油缸型式 → 7 曳引機的舉升系統
// 3–5 步是同一個油路，一次多裝一個零件；泵、油缸、釋壓閥的數值和曳引機頁 4.1、4.2 相同（tractor-lab.js HY）。
// 6、7 步的模型在 hyd-types.js；幾何、油與油粒在 hyd-kit.js。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1310';
import { contactShadow } from './mach-light.js?v=1310';
import { hydKit, C, TAU, clamp, lerp, lathe, ringG, rodG, springG, rampCss } from './hyd-kit.js?v=1310';
import { makeTypes, TYPES, makeTractor } from './hyd-types.js?v=1310';

const G = 9.81;
// ---------- 規格 ----------
const HY = { disp: 8.3, bore: 0.06, stroke: 0.135, etaV: 0.9, etaM: 0.9, hEnd: 0.65, tDown: 2.2, pMax: 150, idle: 5 }; HY.A = Math.PI / 4 * HY.bore ** 2;   // 同 tractor-lab.js HY；idle：中立時的管路壓力（bar）
const JK = { A1: 2e-4, n: 10, lever: 5, st: 15 };                       // 手壓千斤頂：小活塞 2 cm²、面積 10 倍、手柄 5 倍、小活塞行程 15 mm（教學模型）
const OILV = { L: 15, c: 1.65, T0: 40, fast: 30 };                      // 油量 15 L、每升每度 1.65 kJ、起始 40 °C、時間加速 30 倍（估計值）
const s = { x1: 20, ratio: '10', W: 200, h: 1, kg: 1000, rel: '0', auto: true, rpm: 1500, load: 1500, d: 0, set: 150, type: 'single', q6: 8, w6: 1500, rod: 35, dir: 1, tq: 80, lev: 20, tool: 300, play: true };

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const MORE = '<b>延伸閱讀（尚未逐條核對原文）</b>：';
const SRC = {
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '（312R：液壓泵 16.5 L/min、150 bar、舉升 800 kg）',
  own: '排量 8.3 cm³、缸徑 60 mm、行程 135 mm、效率 0.9 為估計值，與曳引機 4.1、4.2 相同',
  model: '活塞面積、行程、槓桿比為教學模型的設定值',
  m1: MORE + 'OpenStax，<i>University Physics Volume 1</i>，14.3 Pascal’s Principle and Hydraulics',
  m2: MORE + 'A. Esposito，<i>Fluid Power with Applications</i>，Pearson（泵、閥、油缸）',
  m3: MORE + 'H. E. Merritt，<i>Hydraulic Control Systems</i>，Wiley，1967（滑閥的開口與流量）',
  m4: MORE + 'ISO 1219-1（液壓元件的圖形符號）',
};
const key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const cv = (id, l) => `<canvas class="lab-cv hy-cv" id="${id}" role="img" aria-label="${l}"></canvas>`;
const bars = rows => `<div class="cl-cmp">${rows.map(([id, l, c]) => c ? `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>` : `<b class="hy-bh">${l}</b>`).join('')}</div>`;
const go = (k, t) => `<a href="#machinery" data-goto="machinery:${k}">${t}</a>`;
const SMALL = '#3b6fd6', BIG = '#e8590c', FLOW = '#1971c2', PRES = '#e8590c';
const uses = { bars, key, cv, go, box, ctl, seg, res, gloss, SRC, MORE, HY, SMALL, BIG, FLOW, PRES };
const T6 = TYPES(uses);

const STEPS = [
  { s: '放大', t: '用兩個活塞放大力', prob: '一個人壓得動 20 公斤，卻要抬起 200 公斤。', src: [SRC.model, SRC.m1],
    html: () => `<p class="lead">兩個<b>活塞</b>（piston）用油管接通，裡面灌滿油。壓下小活塞，<b>油壓</b>（pressure）會傳到油的每一處，兩邊的壓力相同。面積大的那一邊，得到的力就大。</p>
      ${box(ctl('hy-x', '小活塞往下壓', 0, 80, 1) + seg('hy-r', '大活塞面積', [['2', '2 倍'], ['5', '5 倍'], ['10', '10 倍']]) + ctl('hy-w', '重物', 50, 500, 10))}
      ${bars([['', '力'], ['hy-f1', '小活塞', SMALL], ['hy-f2', '大活塞', BIG], ['', '移動距離'], ['hy-s1', '小活塞', SMALL], ['hy-s2', '大活塞', BIG]])}
      <ul class="simple"><li><b>油幾乎壓不縮</b>：小活塞擠出多少油，大活塞就多出多少油。面積 10 倍，只上升十分之一的距離。</li><li>力變大，距離就變短，做的功不變。這和${`<a href="#torque" data-goto="torque:0">槓桿</a>`}相同，只是用油代替桿子。</li><li>重物決定壓力。重物不變，壓到哪裡壓力都一樣。</li></ul>`,
    adv: { has: '進階：公式、符號表、油的壓縮量', html: () => `<div class="fx"><span class="main">p = F<sub>1</sub> ÷ A<sub>1</sub> = F<sub>2</sub> ÷ A<sub>2</sub></span></div><div class="fx"><span class="main">A<sub>1</sub> · x<sub>1</sub> = A<sub>2</sub> · x<sub>2</sub></span></div>${gloss([['p', '壓力（pressure，bar）：1 bar = 100,000 N/m²，約等於 1 kg 壓在 1 cm² 上。'], ['F', '力（force，N）：抬 1 kg 約需 9.8 N。'], ['A', '活塞面積（piston area，m²）：本步小活塞 5 cm²。'], ['x', '活塞的移動距離（displacement，mm）。']])}<p class="small">靜止液體的壓力處處相同，稱為<b>帕斯卡原理</b>（Pascal’s principle）。這裡忽略摩擦與油本身的重量。油加壓 100 bar，體積約縮小 0.7%（估計值），所以大多可以當成不可壓縮。</p>` } },
  { s: '手壓', t: '單向閥與手壓千斤頂', prob: '小活塞壓到底，重物只上升一點。要再壓一次得先拉回小活塞，重物也會跟著掉回來。', src: [SRC.model, SRC.m1, SRC.m2],
    html: () => `<p class="lead">加上兩個<b>單向閥</b>（check valve）：鋼珠被彈簧壓在孔上，油只能從一個方向把它推開。往下壓，油進大活塞；往上拉，從油箱吸新的油，重物停在原位。</p>
      ${box(ctl('hy-h', '手柄位置', 0, 1, 0.01) + ctl('hy-kg', '重物', 200, 2000, 50) + seg('hy-rel', '洩放閥', [['0', '關'], ['1', '開']]))}
      ${res([['hy-n', '壓了幾下'], ['hy-up', '重物上升']])}
      <p id="hy-say"></p>
      <ul class="simple"><li>每壓一下，重物只上升 1.5 mm。力放得越大，需要壓的次數越多。</li><li>手柄本身是槓桿，再把手的力放大 5 倍。</li><li>要放下重物，打開<b>洩放閥</b>（release valve），油就流回油箱。</li></ul>`,
    adv: { has: '進階：手要出多少力', html: () => `<p class="small">重物 1,000 kg 壓在 20 cm² 的大活塞上，油壓 49 bar；小活塞 2 cm²，需要 981 N；手柄槓桿比 5，手只要 196 N（約 20 kg）。每一下擠出 2 cm² × 15 mm = 3 cm³ 的油，大活塞上升 3 ÷ 20 = 0.15 cm。</p>` } },
  { s: '泵', t: '齒輪泵：連續送油', prob: '手壓一下、停一下，重物一段一段地上升。機器需要不中斷的油。', src: [SRC.kv, SRC.own, SRC.m2],
    html: () => `<p class="lead"><b>齒輪泵</b>（gear pump）用齒間的空隙裝油，沿外殼從左邊帶到右邊。中間咬合的齒把空隙填滿，油回不去，只能往外送。</p>
      ${box(ctl('hy-rpm', '泵轉速', 0, 2400, 50) + ctl('hy-load', '重物', 200, 4000, 50))}
      ${cv('hy-cvq', '最近 8 秒的流量')}${cv('hy-cvp', '最近 8 秒的壓力')}
      <ul class="simple"><li><b>轉速決定流量</b>（flow）：每轉送出的油量固定，轉得快，重物就升得快。</li><li><b>負載決定壓力</b>：重物變重，壓力升高，流量幾乎不變。沒有東西擋住，泵就幾乎沒有壓力。</li><li>常見的誤解是「泵製造壓力」。泵只負責送油，壓力來自油流不動的程度。</li></ul>`,
    adv: { has: '進階：流量、功率、內漏', html: () => `<div class="fx"><span class="main">Q = V · n · η<sub>v</sub></span></div><div class="fx"><span class="main">P = p · Q</span></div>${gloss([['Q', '流量（flow rate，L/min）：每分鐘送出的油量。'], ['V', '排量（displacement，cm³/轉）：每轉送出的油量，本頁 8.3 cm³（估計值）。'], ['n', '轉速（rotational speed，rpm）。'], ['η<sub>v</sub>', '容積效率（volumetric efficiency）：本頁固定 0.9（估計值）。'], ['P', '液壓功率（hydraulic power，W）：壓力乘上流量。']])}<p class="small">實際的泵在高壓時，油會從齒輪與外殼的縫隙漏回去，流量會略降。3D 的泵畫得比油缸大，方便看清楚；轉動角度依畫出來的齒間體積換算，和油缸上升的油量相符。</p>` } },
  { s: '滑閥', t: '滑閥：油往哪裡走', prob: '泵一直在送油，重物卻要能停在半空，也要能放下來。', src: [SRC.own, SRC.m3, SRC.m4, '閥芯的凸肩與油口位置為示意，開口的先後順序由畫出來的位置計算'],
    html: () => `<p class="lead"><b>滑閥</b>（spool valve）是一支可以左右移動的閥芯，粗的一段叫<b>凸肩</b>（land）。凸肩蓋住哪個油口，油就不能走那裡。</p>
      ${box(ctl('hy-d', '閥芯位置', -100, 100, 1) + seg('hy-dp', '位置', [['-100', '下降'], ['0', '保持'], ['100', '舉升']]) + ctl('hy-load', '重物', 200, 4000, 50))}
      <p id="hy-say"></p>
      ${bars([['', '泵送出的油流到哪裡'], ['hy-qa', '進油缸', BIG], ['hy-qt', '回油箱', FLOW]])}
      <ul class="simple"><li>油口：<b>P</b> 接泵、<b>A</b> 接油缸、<b>T</b> 接油箱。</li><li>保持時，油缸的油被封住，重物停住；泵的油直接回油箱，壓力很低。這叫<b>開中心</b>（open center）。</li><li>下降不需要泵：重物自己把油壓回油箱。</li><li>閥芯只開一點，油的通道變窄，動作就變慢。</li></ul>`,
    adv: { has: '進階：重疊量、內漏、下降速度', html: () => `<p class="small">凸肩比油口之間的封閉段多出一點，稱為<b>正重疊</b>（overlap）：閥芯從中間移動一小段後油口才開，換向時油缸不會突然掉落。閥芯與閥孔之間仍有微小的間隙，長時間停放時重物會慢慢下降，所以農具停放時要放到地上。</p><p class="small">本頁的下降速度用簡化模型計算：和閥的開口成正比，和油缸壓力的平方根成正比；全開、70 bar 時的速度為估計值。第 5 步相同。</p>` } },
  { s: '釋壓', t: '釋壓閥：壓力的上限', prob: '油缸頂到底，或重物太重，油沒有地方去，泵卻還在送。', src: [SRC.kv, SRC.own, SRC.m2],
    html: () => `<p class="lead">油擠不出去，壓力會一直升高，直到油管或泵損壞。<b>釋壓閥</b>（relief valve）用彈簧壓住鋼珠；壓力超過設定值，鋼珠被推開，油直接流回油箱。</p>
      ${box(ctl('hy-load', '重物', 500, 6000, 50) + ctl('hy-set', '釋壓閥設定', 80, 200, 5) + seg('hy-dp', '滑閥', [['-100', '下降'], ['0', '保持'], ['100', '舉升']]))}
      <p id="hy-say"></p>
      ${bars([['', '泵送出的油流到哪裡'], ['hy-qa', '進油缸', BIG], ['hy-qr', '經釋壓閥', '#d92b14'], ['hy-qt', '回油箱', FLOW]])}
      ${cv('hy-cvp', '最近 8 秒的壓力與釋壓閥設定值')}
      ${res([['hy-heat', '變成熱的功率'], ['hy-T', '油溫（時間加速 30 倍）']])}
      <ul class="simple"><li>設定值決定油缸最大的推力，也就是能抬多重。</li><li>油經過釋壓閥時沒有做功，能量<b>全部變成熱</b>。舉升到頂後要把控制桿放回中間。</li></ul>`,
    adv: { has: '進階：最大推力、油溫的算法', html: () => `<div class="fx"><span class="main">F<sub>max</sub> = p<sub>設定</sub> · A</span></div><p class="small">缸徑 60 mm、150 bar 時，最大推力 42 kN，約可直接頂起 4,300 kg。熱功率 = 壓力 × 流過釋壓閥的流量。油溫以 15 L 油、每升升溫 1 °C 需 1.65 kJ 計算，散熱用簡化的指數冷卻（估計值）。實際的釋壓閥從剛打開到全開，壓力還會再高一些；本頁簡化成定值。</p><p class="small">泵的壓力若低於重物造成的壓力，P 與 A 相通時油會倒流。實際的控制閥常在中間加一個<b>負載單向閥</b>（load check valve）防止重物下沉；3D 沒有畫出，但動作已照有這個閥來計算。</p>` } },
  T6.step, T6.tractor,
];

const $c = document.getElementById('hycanvas'); if ($c) firstVisit('hydraulic', init);

function init() {
  const lab = createLab({ view: 'hydraulic', canvas: 'hycanvas', info: 'hyinfo', eyebrow: '元件 · 液壓', title: '液壓', concept: 'hydraulic', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, K = hydKit(lab), { V, grp, pt, at, boxG, zone, oil, net, pipe, cylG, colG, arrow, weight, gauge, check, tap, pump, tank } = K;
  const HALF = [new THREE.Plane(V(0, 0, -1), 0)];                                       // 切掉前半（z > 0）
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.75 }), floor = (x, w, y) => { shade.position.set(x, y, -0.6); shade.scale.set(w, 5, 1); };
  const setBars = (rows, mx) => rows.forEach(([id, v, t]) => { const e = lab.q(id); if (e) e.style.width = Math.max(0.5, clamp(v / mx, 0, 1) * 100) + '%'; lab.put(id + 'v', t); });
  const grabs = new Set(), grab = (text, o) => { const l = label(text, o, 'hy-grab'); grabs.add(l); return l; };
  const drag = (o, h, hint) => lab.drag(o, { ...h, start: (p, m) => { if (hint) { hint.used = true; hint.on = false; } if (h.start) h.start(p, m); } });
  const hints = (list) => grabs.forEach(l => { l.on = list.includes(l) && !l.used; });
  // 移動量：從 y0 到 y1 的細桿＋兩端短橫線
  function span(parent, x, col) { const g = grp(parent, x, 0, 0.1), b = mesh(boxG(0.07, 1, 0.07).translate(0, 0.5, 0), col, { parent: g, line: false }), e = [0, 1].map(() => mesh(boxG(0.36, 0.06, 0.07), col, { parent: g, line: false })); g.mid = pt(g, 0, 0, 0); g.set = (a, c) => { b.position.y = Math.min(a, c); b.scale.y = Math.max(0.001, Math.abs(c - a)); e[0].position.y = a; e[1].position.y = c; g.mid.position.y = (a + c) / 2; }; return g; }

  // ==================== 1 兩個活塞（20 mm／單位） ====================
  const G1 = grp(), z1 = zone(14), N1 = net(G1), U1 = 20, a1 = 5e-4, r1 = Math.sqrt(a1 / Math.PI) * 1000 / U1, X1 = -3.6, X2 = 2.6, Y1 = -2.6; let r2 = 2, bigC = null, bigO = null, key1 = '';
  pipe(G1, [[X1, Y1 - 0.1], [X1, -3.5], [X2, -3.5], [X2, Y1 - 0.1]], 0.2, z1);
  mesh(cylG(r1, Y1, 2.35), C.body, { parent: G1, cut: true }); const o1 = oil(colG(r1), z1, G1); o1.position.set(X1, Y1 + 0.012, 0); G1.children.filter(m => m.isMesh).slice(-2)[0].position.x = X1;
  const p1 = grp(G1, X1, 0, 0), p2 = grp(G1, X2, 0, 0); mesh(rodG(r1 - 0.012, 0, 0.55), C.pist, { parent: p1 }); mesh(ringG(r1 * 0.9, r1 - 0.004, 0.18, 0.3), C.ink, { parent: p1, line: false }); mesh(rodG(0.17, 0.55, 4.95), C.steel, { parent: p1 }); mesh(rodG(0.2, -1.0, 1.0, { axis: 'x' }).translate(0, 5.05, 0), C.force, { parent: p1 });
  const big = grp(p2), w1 = weight(p2, 0.215), ar1 = arrow(C.force, p1, 0.1), ar2 = arrow(C.force, p2, 0.1);
  const ga1 = gauge(G1, X1 + 1.6, -3.3, { max: 20, step: 5, r: 0.62, stem: 0.35 }), ga2 = gauge(G1, X2 - 2.85, -3.3, { max: 20, step: 5, r: 0.62, stem: 0.35 });
  const sp1 = span(G1, X1 - r1 - 0.55, SMALL), sp2 = span(G1, 0, BIG);
  const L1 = { a: label('', pt(p1, 0.35, 6.35, 0), 'tq-f'), b: label('', pt(w1, 0, 1.5, 0), 'tq-f'), c: label('', sp1.mid), d: label('', sp2.mid), g: grab('↕ 拖小活塞', pt(p1, 1.15, 5.05, 0)) };
  const D1 = { off: 0 }; drag(p1, { cursor: 'ns-resize', start: p => { D1.off = p.y + s.x1 / U1; }, move: p => { s.x1 = clamp(Math.round((D1.off - p.y) * U1), 0, 80); lab.sync(); } }, L1.g);
  const y1of = () => 1.72 - s.x1 / U1, Y2 = Y1 + 0.55, y2of = () => Y2 + s.x1 / U1 / +s.ratio;
  let last1 = null;
  function build1() { if (key1 === s.ratio) return; key1 = s.ratio; r2 = r1 * Math.sqrt(+s.ratio); const top = Y2 + 4 / +s.ratio + 0.9;
    if (bigC) { for (const o of [bigC, bigO]) o.removeFromParent(); big.clear(); } bigC = mesh(cylG(r2, Y1, top), C.body, { parent: G1, cut: true }); bigC.position.x = X2; bigO = oil(colG(r2), z1, G1); bigO.position.set(X2, Y1 + 0.012, 0);
    mesh(rodG(r2 - 0.012, 0, 0.55), '#f2b25a', { parent: big }); mesh(ringG(r2 * 0.95, r2 - 0.004, 0.18, 0.3), C.ink, { parent: big, line: false }); mesh(rodG(0.3, 0.55, 4 / +s.ratio + 1.35), C.steel, { parent: big }); mesh(rodG(1.5, 0, 0.18), C.steel, { parent: big }).position.y = 4 / +s.ratio + 1.35; w1.position.y = 4 / +s.ratio + 1.53;
    sp2.position.x = X2 + r2 + 0.55; N1.chamber('a', [X1, Y1], [0, 1], r1); N1.chamber('b', [X2, Y1], [0, 1], r2); N1.path('p', [[X1, Y1], [X1, -3.5], [X2, -3.5], [X2, Y1]], 0.2); N1.seg.a.len = y1of() - Y1; N1.seg.b.len = y2of() - Y1; N1.fill(['a', 'p', 'b']); last1 = s.x1; }
  function tick1() { build1(); const n = +s.ratio, W = s.W * G, p = W / (a1 * n) / 1e5, F1 = W / n, dx = (s.x1 - last1) / U1; last1 = s.x1; z1.set(p);
    if (dx) { const S = N1.seg.a.S, q = S * dx; N1.seg.a.len = y1of() - Y1; N1.seg.b.len = y2of() - Y1; N1.step(1, { a: [-q, 'a', 'p'], p: [q, 'b', 'a'], b: [q, 'b', 'p-'] }); for (const o of N1.P) if (o.s === 'a') o.u = Math.min(o.u, N1.seg.a.S * N1.seg.a.len); }
    N1.draw(); p1.position.y = y1of(); o1.scale.y = y1of() - Y1; p2.position.y = y2of(); bigO.scale.y = y2of() - Y1; w1.set(s.W); ga1.set(p, 0.2); ga2.set(p, 0.2);
    ar1.set(V(0, 5.3 + 0.55 + F1 / 900, 0), V(0, -1, 0), 0.55 + F1 / 900); ar2.set(V(0, -0.62, 0), V(0, 1, 0), 0); L1.a.set(`手的力 <b>${fmt(F1)} N</b>`); L1.b.set(`重物 <b>${fmt(s.W)} kg</b>`); sp1.set(1.72, y1of()); sp2.set(Y2, y2of()); L1.c.set(`↓ ${fmt(s.x1)} mm`); L1.d.set(`↑ ${fmt(s.x1 / n, 1)} mm`); L1.c.at.position.x = -1.45; L1.d.at.position.x = 0.12;
    setBars([['hy-f1', F1, `${fmt(F1)} N`], ['hy-f2', W, `${fmt(W)} N`]], W); setBars([['hy-s1', s.x1, `${fmt(s.x1)} mm`], ['hy-s2', s.x1 / n, `${fmt(s.x1 / n, 1)} mm`]], 80); }

  // ==================== 2 手壓千斤頂（15 mm／單位） ====================
  const G2 = grp(), z2 = { t: zone(110), c: zone(110), h: zone(110) }, N2 = net(G2, { dens: 34 }), U2 = 15, r1b = Math.sqrt(JK.A1 / Math.PI) * 1000 / U2, r2b = r1b * Math.sqrt(JK.n), XP = -1.6, XB = 3.5, YB = -0.6, ST = JK.st / U2, st2 = { up: 0, n: 0, dir: 0, ph: 0, half: false };
  const tk2 = tank(G2, -7.4, -4.0, -2.7, -0.7, z2.t);
  pipe(G2, [[-4.05, -2.35], [XP, -2.35], [XP, -2.1]], 0.17, z2.t); const cv1 = check(G2, XP, -2.1, 0, z2.t, z2.c), cv2 = check(G2, -0.95, -0.4, -Math.PI / 2, z2.c, z2.h);
  at(mesh(cylG(r1b, YB, 1.35, { hole: 0.17 }), C.body, { parent: G2, cut: true }), XP, 0); const oc = oil(colG(r1b), z2.c, G2); oc.position.set(XP, YB + 0.012, 0); pipe(G2, [[XP + r1b - 0.02, -0.4], [-0.93, -0.4]], 0.17, z2.c); pipe(G2, [[0.33, -0.4], [XB - r2b + 0.02, -0.4]], 0.17, z2.h);
  at(mesh(cylG(r2b, YB, 4.0, { hole: 0.17, w: 0.2 }), C.body, { parent: G2, cut: true }), XB, 0); const ob = oil(colG(r2b), z2.h, G2); ob.position.set(XB, YB + 0.012, 0);
  const TX = 0.6, zr = zone(110); pipe(G2, [[XB, YB - 0.1], [XB, -3.7], [TX + 0.4, -3.7]], 0.17, z2.h); pipe(G2, [[TX - 0.4, -3.7], [-5.7, -3.7], [-5.7, -2.75]], 0.17, z2.t); const tp2 = tap(G2, TX, -3.7, 0, zr);
  const pl = grp(G2, XP, 0, 0), ram = grp(G2, XB, 0, 0), w2 = weight(ram, 0.17); mesh(rodG(r1b - 0.012, 0, 0.5), C.pist, { parent: pl }); mesh(rodG(0.16, 0.5, 3.0), C.steel, { parent: pl }); mesh(rodG(r2b - 0.014, 0, 0.6), '#f2b25a', { parent: ram }); mesh(ringG(r2b * 0.95, r2b - 0.004, 0.2, 0.34), C.ink, { parent: ram, line: false }); mesh(rodG(0.55, 0.6, 4.6), C.steel, { parent: ram }); mesh(rodG(1.7, 4.6, 4.8), C.steel, { parent: ram }); w2.position.y = 4.8;
  const PV = [XP + 1.1, 3.55], hd = grp(G2, PV[0], PV[1], 0.32), HL = 5.6; mesh(boxG(0.3, 4.1, 0.26), C.dark, { parent: G2 }).position.set(PV[0], PV[1] - 1.75, -0.35); mesh(rodG(0.2, -0.6, 0.35).rotateX(Math.PI / 2), C.steel, { parent: hd }); mesh(boxG(HL, 0.26, 0.2).translate(-HL / 2 + 0.2, 0, 0), C.dark, { parent: hd }); mesh(rodG(0.2, -HL - 0.4, -HL + 1.2, { axis: 'x' }), C.force, { parent: hd }); mesh(rodG(0.15, -0.5, 0.25).rotateX(Math.PI / 2), C.steel, { parent: pl }).position.set(0, 3.0, 0.1);
  const arh = arrow(C.force, G2, 0.1), hEnd = pt(hd, -HL + 0.4, 0, 0), L2 = { F: label('', pt(hd, -HL + 0.6, 1.1, 0), 'tq-f'), w: label('', pt(w2, 0, 1.5, 0), 'tq-f'), i: label('單向閥（進油）', pt(G2, XP + 0.75, -1.65, 0)), o: label('單向閥（出油）', pt(G2, 0.1, 0.45, 0)), t: label('油箱', pt(G2, -5.7, -0.45, 0)), r: label('洩放閥', pt(G2, TX + 0.75, -3.15, 0)), g: grab('↕ 拖手柄', pt(hd, -HL + 0.0, -0.75, 0)), u: label('', null) }, su = span(G2, XB + r2b + 0.65, BIG); L2.u.at = su.mid;
  const hA = h => Math.asin((h - 0.5) * ST / 1.1), MX = 60;                              // 手柄角度；大活塞最多升 60 mm
  drag(hd, { cursor: 'ns-resize', start: p => { s.auto = false; syncBar(); D1.a = Math.atan2(p.y - PV[1], PV[0] - p.x) - hA(s.h); }, move: p => { const a = Math.atan2(p.y - PV[1], PV[0] - p.x) - D1.a; s.h = clamp(Math.sin(a) * 1.1 / ST + 0.5, 0, 1); lab.sync(); } }, L2.g);
  drag(tp2, { cursor: 'pointer', move: () => {}, end: () => { s.rel = s.rel === '1' ? '0' : '1'; lab.sync(); } });
  const pyl = () => YB + 0.45 + s.h * ST, rmy = () => YB + 0.6 + st2.up / U2; let h2 = 1, in2 = false;
  function init2() { s.h = 1; h2 = 1; Object.assign(st2, { up: 0, n: 0, dir: 0, ph: 0, half: false }); N2.path('t', [[-5.2, -2.35], [XP, -2.35], [XP, YB]], 0.17); N2.chamber('c', [XP, YB], [0, 1], r1b); N2.path('o', [[XP, YB + 0.2], [XP + 0.3, -0.4], [XB - r2b, -0.4]], 0.17); N2.chamber('b', [XB, YB], [0, 1], r2b); N2.path('r', [[XB, YB], [XB, -3.7], [-5.7, -3.7], [-5.7, -2.7]], 0.17); N2.seg.c.len = pyl() - YB; N2.seg.b.len = rmy() - YB; N2.fill(['t', 'c', 'o', 'b', 'r']); in2 = true; }
  function tick2(dt) { if (!in2) init2(); if (s.auto && dt) { st2.ph += dt * 1.15; const k = st2.ph % 2; s.h = k < 1 ? 1 - (3 * k * k - 2 * k * k * k) : (3 * (k - 1) ** 2 - 2 * (k - 1) ** 3); if (st2.up >= MX && s.rel === '0') { s.rel = '1'; st2.wait = true; lab.sync(); } if (st2.wait && st2.up <= 0) { s.rel = '0'; st2.wait = false; st2.n = 0; lab.sync(); } const e = lab.q('hy-h'); if (e) { e.value = s.h; lab.put('o-hy-h', fmt(s.h * 100) + '%'); } }
    const W = s.kg * G, pL = W / (JK.A1 * JK.n) / 1e5, open = s.rel === '1', dh = (s.h - h2) * ST; h2 = s.h; const S1 = Math.PI * r1b * r1b, S2 = Math.PI * r2b * r2b; let dv = 0, flow = {}, src = [];
    if (dh < -1e-6) { dv = -dh * S1; if (st2.dir !== -1 && s.h > 0.35) st2.half = true; st2.dir = -1; if (st2.half && s.h < 0.12) { st2.n++; st2.half = false; } } else if (dh > 1e-6) { dv = dh * S1; st2.dir = 1; } else if (!lab.dragging) st2.dir *= 0.9;
    const dn = open && st2.up > 0 ? Math.min(st2.up, 22 * (dt || 0.016)) / U2 * S2 : 0, top = st2.up >= MX - 1e-3; let up = dh < 0 && !top ? dv : 0;
    st2.up = clamp(st2.up + (up - dn) / S2 * U2, 0, MX); N2.seg.c.len = pyl() - YB; N2.seg.b.len = rmy() - YB;
    if (dh < 0) { flow.c = [-dv, null, 'o']; flow.o = [dv, 'b', null]; flow.b = [up - dn, null, 'r']; } else if (dh > 0) { flow.t = [dv, 'c', null]; flow.c = [dv, null, null]; src.push(['t', dv]); } if (dn) { flow.r = [dn, null, null]; if (dh >= 0) flow.b = [-dn, null, 'r']; }
    N2.step(1, flow, src); N2.draw(); const press = st2.dir < -0.3, load = st2.up > 0 || press, pH = st2.up > 0 || (press && !open) ? pL : 0, pC = press && !open ? pL : 0; z2.h.set(pH); z2.c.set(pC); z2.t.set(0); zr.set(open ? 1 : 0);
    cv1.open(dh > 0 ? 1 : 0, 0.35); cv2.open(dh < 0 ? 1 : 0, 0.35); tp2.set(open ? 1 : 0, 0.25); pl.position.y = pyl(); oc.scale.y = pyl() - YB; ram.position.y = rmy(); ob.scale.y = rmy() - YB; hd.rotation.z = -hA(s.h); w2.set(s.kg); tk2.level(-1.15 - st2.up / 60 * 0.55);
    G2.updateMatrixWorld(true); const Fh = W / JK.n / JK.lever, e = hEnd.getWorldPosition(V(0, 0)); arh.set(V(e.x, e.y + 0.85 + Fh / 260, 0.32), V(0, -1, 0), press && !open ? 0.55 + Fh / 260 : 0); L2.F.set(`手的力 <b>${fmt(open ? 0 : Fh)} N</b>`); L2.F.on = press && !open; L2.w.set(`重物 <b>${fmt(s.kg)} kg</b>`); su.set(YB + 0.6, rmy()); L2.u.at.position.x = 0.12; L2.u.set(`↑ ${fmt(st2.up, 1)} mm`);
    lab.put('hy-n', `${st2.n} 下`); lab.put('hy-up', `${fmt(st2.up, 1)} mm`); lab.put('hy-say', open ? (st2.up > 0 ? '<b>洩放閥打開</b>：油流回油箱，重物下降。洩放閥前面的油壓不變，因為重物還壓在油上。' : '<b>已放到底</b>：重物由缸底支撐，油壓降到零。') : dh < 0 || press ? `<b>往下壓</b>：油壓 ${fmt(pL)} bar，推開出油側的鋼珠，重物上升。` : st2.dir > 0.3 ? '<b>往上拉</b>：出油側關閉，重物停住；進油側打開，從油箱吸油。' : '停住：兩個單向閥都關閉，重物不會掉下來。'); return dh || dn; }

  // ==================== 3–5 同一個油路（45 mm／單位；泵放大） ====================
  const GC = grp(), Z = { t: zone(), p: zone(), a: zone() }, NC = net(GC, { dens: 24, size: 0.15, max: 1600 }), UC = 45, VOL = (UC / 10) ** 3, rc = HY.bore * 500 / UC, SC = Math.PI * rc * rc, CX = 6.7, CY = -3.0, RT = 1.6, SL = 0.25, STc = HY.stroke * 1000 / UC;
  const tkc = tank(GC, -7.7, 7.9, -5.1, -3.75, Z.t, 1.9), PM = pump(GC, -5.2, -0.7, {}), py = -0.7, pxo = -5.2 + PM.Xp, pxi = -5.2 - PM.Xp; tkc.level(-4.05);
  pipe(GC, [[-7.25, -4.75], [-7.25, py], [pxi + 0.02, py]], 0.2, Z.t); pipe(GC, [[pxo - 0.02, py], [-3.55, py], [-3.55, RT], [0.82, RT]], 0.2, Z.p); pipe(GC, [[1.88, RT], [5.3, RT], [5.3, CY + 0.25], [CX - rc + 0.02, CY + 0.25]], 0.2, Z.a);
  at(mesh(cylG(rc, CY, 1.05, { hole: 0.2, cap: 0.31, w: 0.17 }), C.body, { parent: GC, cut: true }), CX, 0); const occ = oil(colG(rc), Z.a, GC); occ.position.set(CX, CY + 0.012, 0);
  const rm = grp(GC, CX, 0, 0), wc = weight(rm, 0.082); mesh(rodG(rc - 0.012, 0, 0.5), '#f2b25a', { parent: rm }); mesh(ringG(rc * 0.92, rc - 0.004, 0.17, 0.3), C.ink, { parent: rm, line: false }); mesh(rodG(0.29, 0.5, 4.0), C.steel, { parent: rm }); mesh(rodG(1.0, 4.0, 4.16), C.steel, { parent: rm }); wc.position.y = 4.16;
  const gp = gauge(GC, -3.55 + 0.9, RT + 0.15, { max: 200, step: 50, r: 0.85, stem: 0.4 });
  // 第 3 步：直通管＋自動洩油閥
  const BY = grp(GC), zd = zone(); pipe(BY, [[0.8, RT], [1.9, RT]], 0.2, Z.p); pipe(BY, [[CX, CY - 0.15], [CX, -4.6]], 0.17, zd); const tpc = tap(BY, CX, -3.62, Math.PI / 2, zd, 0.17); tpc.scale.setScalar(0.62); const plug = at(mesh(rodG(0.2, 0, 0.24), C.dark, { parent: GC, cut: true }), CX, CY - 0.22);
  // 第 4 步：滑閥。原始座標 x（油口 T1 −3、A −1、P 1.2、T2 3.4）→ 場景 X0 − x·k，往右移 = 舉升
  const VA = grp(GC), k4 = 0.5, X0 = 1.4, YC = -0.6, fx = x => X0 - x * k4, Rb = 0.42, Rg = 0.62, Ro = 0.9, zg = { P: Z.p, A: Z.a, T: Z.t };
  const PORT = { T1: [-3.4, -2.6], A: [-1.4, -0.6], P: [0.6, 1.8], T2: [3.0, 3.8] }, LAND = [[-1.9, -0.1], [4.0, 4.6]], END = [-3.9, 6.1];
  { const x = [fx(END[1]), fx(PORT.T2[1]), fx(PORT.T2[0]), fx(PORT.P[1]), fx(PORT.P[0]), fx(PORT.A[1]), fx(PORT.A[0]), fx(PORT.T1[1]), fx(PORT.T1[0]), fx(END[0])], w = 0.16, inn = [[Rb, x[0]]]; for (let i = 1; i < 9; i += 2) inn.push([Rb, x[i]], [Rg, x[i]], [Rg, x[i + 1]], [Rb, x[i + 1]]); inn.push([Rb, x[9]]);
    mesh(lathe([[0, x[0] - w], [Ro, x[0] - w], [Ro, x[9] + w], [0.2, x[9] + w], [0.2, x[9]], ...inn.reverse(), [0, x[0]]], { axis: 'x' }), C.valve, { parent: VA, cut: true }).position.y = YC;
    for (const [n, [a, b]] of Object.entries(PORT)) oil(ringG(Rb - 0.02, Rg - 0.004, fx(b), fx(a), { axis: 'x' }), zg[n[0]], VA).position.y = YC;
    const mid = n => fx((PORT[n][0] + PORT[n][1]) / 2); VA.m = { P: mid('P'), A: mid('A'), T1: mid('T1'), T2: mid('T2') }; }
  const vm = VA.m, port = (x, y0, y1, z) => pipe(VA, [[x, y0], [x, y1]], 0.2, z); pipe(VA, [[0.8, RT], [vm.P + 0.0, RT], [vm.P, RT - 0.5], [vm.P, YC + Rg - 0.05]], 0.2, Z.p, { R: 0.3 }); pipe(VA, [[1.9, RT], [vm.A - 0.0, RT], [vm.A, RT - 0.5], [vm.A, YC + Rg - 0.05]], 0.2, Z.a, { R: 0.3 }); port(vm.T1, YC - Rg + 0.05, -4.6, Z.t); port(vm.T2, YC - Rg + 0.05, -4.6, Z.t);
  const sp = grp(VA, 0, YC, 0), spo = [Z.t, Z.p, Z.t].map((z, i) => { const zz = i ? z : zone(), m = oil(ringG(0.16, Rb - 0.006, 0, 1, { axis: 'x' }), zz, VA); m.position.y = YC; m.z = zz; return m; });
  mesh(rodG(0.17, fx(LAND[1][1]), fx(END[0]) + 0.82, { axis: 'x' }), C.spool, { parent: sp }); for (const [a, b] of LAND) mesh(rodG(Rb - 0.008, fx(b), fx(a), { axis: 'x' }), C.spool, { parent: sp }); mesh(new THREE.SphereGeometry(0.3, 24, 18), C.force, { parent: sp }).position.x = fx(END[0]) + 0.85;
  const Lp = { P: label('P 接泵', pt(VA, vm.P - 1.5, 0.78, 0)), A: label('A 接油缸', pt(VA, vm.A + 0.4, 0.78, 0)), T1: label('T 接油箱', pt(VA, vm.T1 + 0.4, -2.2, 0)), T2: label('T 接油箱', pt(VA, vm.T2 + 0.4, -2.2, 0)), l: label('凸肩', pt(sp, fx(-1), 0, 0.5)), g: grab('↔ 拖閥芯', pt(sp, fx(END[0]) + 0.6, 0.6, 0)) };
  drag(sp, { cursor: 'ew-resize', start: p => { D1.s = p.x - s.d / 100 * 0.65; }, move: p => { s.d = clamp(Math.round((p.x - D1.s) / 0.65 * 100), -100, 100); lab.sync(); } }, Lp.g);
  // 第 5 步：釋壓閥（接在壓力管上，往下流回油箱）
  const RV = grp(GC), RX = -2.35, rv = {}; { const T0 = RT - 0.15, R = 0.44, E = 2.1; pipe(RV, [[RX, T0 - E + 0.05], [RX, -4.6]], 0.17, Z.t); mesh(lathe([[0.17, 0], [0.32, 0], [0.32, 0.12], [R + 0.17, 0.12], [R + 0.17, E - 0.12], [0.3, E - 0.12], [0.3, E], [0.17, E], [0.17, E - 0.22], [R, E - 0.22], [R, 0.55], [0.17, 0.36]].map(([r, y]) => [r, -y])), C.valve, { parent: RV, cut: true }).position.set(RX, T0, 0);
    oil(rodG(0.166, -0.38, 0.12), Z.p, RV).position.set(RX, T0, 0); rv.o = oil(lathe([[0, -0.37], [0.18, -0.37], [R - 0.004, -0.555], [R - 0.004, -E + 0.22], [0.166, -E + 0.22], [0.166, -E], [0, -E]]), Z.t, RV); rv.o.position.set(RX, T0, 0); rv.ball = mesh(new THREE.SphereGeometry(0.27, 26, 18), C.spool, { parent: RV }); rv.sp = mesh(springG(0.24, 6, 0.045), C.spr, { parent: RV }); rv.col = mesh(ringG(0.12, R - 0.02, -0.07, 0.07), C.ink, { parent: RV, cut: true }); rv.T0 = T0; rv.k = 0; rv.E = E; }
  // 溫度計（油箱）
  const TH = grp(GC, -4.0, -4.7, 0.02); mesh(rodG(0.13, 0, 2.05), '#ffffff', { parent: TH }).position.z = 0.15; mesh(new THREE.SphereGeometry(0.24, 20, 14), '#d92b14', { parent: TH }).position.z = 0.15; const thc = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#d92b14' })); thc.position.z = 0.3; TH.add(thc);
  const LC = { w: label('', pt(wc, 0, 1.55, 0), 'tq-f'), p: label('', pt(gp, 1.05, 1.3, 0)), q: label('', pt(GC, -7.3, 1.9, 0)), t: label('油箱', pt(GC, 1.0, -4.45, 0.1)), g: grab('↻ 拖齒輪', pt(GC, -5.2, -3.05, 0)), r: label('釋壓閥', pt(RV, RX + 0.7, 0.75, 0)), T: label('', pt(TH, 0.3, 0.35, 0)), d: label('洩油閥（自動）', pt(BY, CX - 2.6, -3.42, 0)), y: label('油缸', pt(GC, CX + 0.95, 0.6, 0)) };
  const cs = { u: 0.15, phi: 0, dump: 0, hand: 0, hist: [], t: 0, p: 0, T: OILV.T0, set: 0 };
  PM.gear.forEach((g, i) => drag(g, { cursor: 'grab', start: p => { D1.g = Math.atan2(p.y - py - (i ? 1 : -1) * PM.a / 2, p.x + 5.2); D1.t = performance.now(); }, move: p => { const a = Math.atan2(p.y - py - (i ? 1 : -1) * PM.a / 2, p.x + 5.2); let d = a - D1.g; d -= Math.round(d / TAU) * TAU; D1.g = a; cs.hand += i ? -d : d; } }, LC.g));
  { PM.lanes(NC, 'g1', 'g2'); NC.path('su', [[-7.25, -4.75], [-7.25, py], [pxi + 0.4, py]], 0.2); NC.path('p1', [[pxo - 0.4, py], [-3.55, py], [-3.55, RT], [RX, RT]], 0.2); NC.path('p2', [[RX, RT], [0.8, RT]], 0.2); NC.path('by', [[0.8, RT], [1.9, RT]], 0.2); NC.path('a', [[1.9, RT], [5.3, RT], [5.3, CY + 0.25], [CX - rc, CY + 0.25]], 0.2);
    const yl = YC + 0.3, yb = YC - 0.3, up = x => [[x, RT - 0.2], [x, yl]]; NC.path('va', [[0.8, RT], ...up(vm.P), [vm.A, yl], ...up(vm.A).reverse(), [1.9, RT]], 0.17, { off: 0.6 }); NC.path('vt', [[0.8, RT], ...up(vm.P), [vm.T2, yl], [vm.T2, yb], [vm.T2, -4.6]], 0.17, { off: 0.6 }); NC.path('vd', [[1.9, RT], ...up(vm.A), [vm.T1, yl], [vm.T1, yb], [vm.T1, -4.6]], 0.17, { off: 0.6 });
    for (const k of ['va', 'vt', 'vd']) { NC.seg[k].z = 0.24; } NC.path('rv', [[RX, RT], [RX, 0.95], [RX + 0.32, 0.6], [RX + 0.32, -0.3], [RX, -0.6], [RX, -4.6]], 0.17, { off: 0.6, z: 0.12 }); NC.path('dr', [[CX, CY], [CX, -4.6]], 0.17); NC.chamber('c', [CX, CY], [0, 1], rc); }
  const ryc = () => CY + 0.5 + cs.u * STc;
  function initC(k) { cs.hist = []; cs.t = 0; cs.dump = 0; NC.seg.c.len = ryc() - CY; NC.fill(['su', 'g1', 'g2', 'p1', 'p2', ...(k === 2 ? ['by'] : ['vt']), 'a', 'c']); }
  const Qof = n => HY.disp * n / 60 * HY.etaV;                                             // cm³/s
  function tickC(dt, k) {
    const pL = s.load * G / HY.A / 1e5, Q = Qof(s.rpm), qs = Q / VOL * SL, flow = {}, src = []; let hv = 0; if (cs.hand) { hv = Math.max(0, cs.hand) / TAU * PM.D; cs.hand = 0; }
    const dV = qs * dt + hv, run = dV > 0, q3 = dt > 0 ? dV / dt : 0; cs.phi += dV / PM.D * TAU; let qa = 0, qt = 0, qr = 0, qd = 0, p = 0; const top = cs.u >= 0.999, o = -s.d / 100 * 1.3;   // o：原始座標的閥芯位移（負 = 舉升）
    const kA = clamp((-o - 0.5) / 0.5, 0, 1), kT = clamp((o - 0.5) / 0.8, 0, 1);
    if (k === 2) { if (top) cs.dump = 1; if (cs.dump) { qd = SC * STc / 1.3; if (cs.u <= 0.02) cs.dump = 0; } if (!top || cs.dump) qa = q3; p = run || cs.u > 0.02 ? pL : 0; }
    else if (kA > 0) { if (pL <= s.set && !top) { qa = q3 * kA; qt = q3 - qa; p = pL; } else { qr = kA >= 1 ? q3 : 0; qt = q3 - qr; p = kA >= 1 ? s.set : lerp(HY.idle, s.set, kA * kA); } }
    else { qt = q3; p = run ? HY.idle : 0; if (kT > 0 && cs.u > 0) qd = kT * SC * STc / (HY.tDown / SL * 0.55) * Math.sqrt(pL / 70); }
    if (!run && k > 2) p = kA > 0 ? Math.min(pL, s.set) : 0;
    const dU = ((qa - qd) * dt) / (SC * STc), u0 = cs.u; cs.u = clamp(cs.u + dU, 0, 1); const net_ = dt > 0 ? (cs.u - u0) * SC * STc / dt : 0; NC.seg.c.len = ryc() - CY; const pa = cs.u > 0.001 ? (k > 2 && kA > 0 ? Math.max(pL, p) : pL) : kA > 0 || (k === 2 && run) ? Math.min(pL, s.set) : 0;
    if (dt > 0 && q3) { flow.su = [q3, [['g1', 0.5], ['g2', 0.5]]]; flow.g1 = flow.g2 = [q3 / 2, 'p1']; flow.p1 = [q3, qr > 0 ? 'rv' : 'p2']; src.push(['su', q3]); if (k === 2) { flow.p2 = [q3, 'by']; flow.by = [q3, 'a']; } else if (!qr) flow.p2 = [q3, qa > 0 && qt > 0 ? [['va', qa / q3], ['vt', 1]] : qa > 0 ? 'va' : 'vt']; if (qr) flow.rv = [qr, null]; if (qt) flow.vt = [qt, null]; if (qa && k > 2) flow.va = [qa, 'a']; if (qa) flow.a = [qa, 'c']; }
    if (net_) flow.c = [net_, null, k === 2 ? 'dr' : 'a-']; if (k === 2 && cs.dump) flow.dr = [qd, null]; if (k > 2 && net_ < 0) { flow.a = [net_, null, 'vd']; flow.vd = [-net_, null]; }
    if (dt > 0) NC.step(dt, flow, src); NC.seg.by.on = NC.seg.dr.on = k === 2; for (const q of ['va', 'vt', 'vd']) NC.seg[q].on = k > 2; NC.seg.rv.on = k === 4; NC.draw();
    cs.p = p; Z.p.set(p); Z.a.set(pa); Z.t.set(0); zd.set(0); PM.turn(cs.phi); PM.tint(0, p); gp.set(p, 0.18); occ.scale.y = ryc() - CY; rm.position.y = ryc(); wc.set(s.load); tpc.set(cs.dump, 0.3);
    if (k > 2) { const dx = s.d / 100 * 0.65; sp.position.x = dx; const put = (m, a, b) => { m.position.x = a; m.scale.x = Math.max(0.001, b - a); }; put(spo[0], fx(LAND[0][0]) + dx, fx(END[0])); put(spo[1], fx(LAND[1][0]) + dx, fx(LAND[0][1]) + dx); put(spo[2], fx(END[1]), fx(LAND[1][1]) + dx);  }
    if (k === 4) { rv.k = lerp(rv.k, qr > 0 ? 1 : 0, 0.25); const yb = rv.T0 - 0.36 - 0.21 - rv.k * 0.2, yc = rv.T0 - rv.E + 0.34 + (s.set - 80) / 120 * 0.42; rv.ball.position.set(RX, yb, 0); rv.col.position.set(RX, yc, 0); rv.sp.position.set(RX, yc + 0.07, 0); rv.sp.scale.y = yb - 0.25 - yc - 0.07;
      const W = qr > 0 ? s.set * 1e5 * Q * 1e-6 : 0; if (s.play) cs.T = clamp(cs.T + (W / 1000 / (OILV.L * OILV.c) - (cs.T - OILV.T0) / 600) * dt * OILV.fast, OILV.T0, 130); thc.scale.y = 0.25 + (cs.T - 20) / 100 * 1.7; LC.T.set(`油溫 <b>${fmt(cs.T)} °C</b>`); lab.put('hy-heat', `${fmt(W / 1000, 1)} kW`); lab.put('hy-T', `${fmt(cs.T)} °C`); }
    LC.w.set(`重物 <b>${fmt(s.load)} kg</b>`); LC.p.set(`壓力 <b>${fmt(p)} bar</b>`); const Ql = Q * 0.06, sh = v => q3 ? v / q3 * Ql : 0; LC.q.set(`流量 <b>${fmt(Ql, 1)} L/min</b>`);
    if (dt > 0) { cs.t += dt; cs.hist.push([cs.t, Ql, p]); while (cs.hist[0][0] < cs.t - 8) cs.hist.shift(); } const xr = [cs.t - 8, cs.t];
    plot(lab.q('hy-cvq'), { x: xr, y: [0, 20], yt: [0, 10, 20], yl: '流量 L/min', xl: '最近 8 秒', s: [{ p: cs.hist.map(h => [h[0], h[1]]), c: FLOW }] });
    plot(lab.q('hy-cvp'), { x: xr, y: [0, 200], yt: [0, 100, 200], yl: '壓力 bar', xl: '最近 8 秒', s: [...(k === 4 ? [{ p: [[xr[0], s.set], [xr[1], s.set]], c: '#868e96', w: 1.2, dash: [4, 4] }] : []), { p: cs.hist.map(h => [h[0], h[2]]), c: PRES }] });
    setBars([['hy-qa', sh(qa), `${fmt(sh(qa), 1)} L/min`], ['hy-qt', sh(qt), `${fmt(sh(qt), 1)} L/min`], ['hy-qr', sh(qr), `${fmt(sh(qr), 1)} L/min`]], Math.max(1, Ql));
    if (k > 2) lab.put('hy-say', qr > 0 ? `<b>釋壓閥打開</b>：${top ? '油缸已到頂' : `抬起重物要 ${fmt(pL)} bar，超過設定的 ${fmt(s.set)} bar`}，油全部流回油箱。` : kA > 0 ? (qa > 0 ? `<b>舉升</b>：P 通 A，油進油缸${kA < 1 ? '；開口小，一部分油仍回油箱，上升較慢' : ''}。` : k === 3 && kA >= 1 ? '<b>已到頂</b>。' : '開口還小，壓力不足以推動。') : kT > 0 ? (cs.u > 0 ? `<b>下降</b>：A 通 T，重物把油壓回油箱${kT < 1 ? '；開口小，下降較慢' : ''}。` : '<b>已放到底</b>：泵的油直接回油箱。') : `<b>保持</b>：A 被凸肩蓋住，重物停住；泵的油從 P 直接回 T，只剩約 ${HY.idle} bar。`);
    return run || net_ !== 0;
  }

  // ==================== 6、7 ====================
  const X = { ...K, lab, s, HY, setBars, drag, grab, span, floor, HALF, plot, fmt, FLOW, PRES, SMALL, BIG, G, hints, ui: uses }, M6 = makeTypes(X), M7 = makeTractor(X);

  // ==================== 共用 ====================
  const narrow = () => lab.stage.clientWidth < 620;
  function shot(k) { const n = narrow(); if (n && k < 2) return k ? { c: [-0.9, 1.45, 0], w: 14.4, h: 13.8, dir: [0.14, 0.12, 1] } : { c: [0, 1.0, 0], w: 12, h: 13, dir: [0.16, 0.12, 1] }; if (k === 0) return { c: [0, 0.5, 0], w: 11.8, h: 11.4, dir: [0.16, 0.12, 1] }; if (k === 1) return { c: [-0.9, 0.9, 0], w: 14, h: 13.4, dir: [0.14, 0.12, 1] };
    if (k < 5) return { c: [0.1, -0.35, 0], w: 16.4, h: 11.8, dir: [0.1, 0.12, 1] }; return k === 5 ? M6.shot(narrow()) : M7.shot(narrow()); }
  let kk = -1;
  function enter(k) { G1.visible = k === 0; G2.visible = k === 1; GC.visible = k >= 2 && k <= 4; BY.visible = k === 2; VA.visible = k > 2; RV.visible = TH.visible = k === 4; plug.visible = k !== 2; M6.g.visible = k === 5; M7.g.visible = k === 6; lab.setCut(k === 6 ? [] : HALF); note.textContent = k >= 2 && k <= 4 ? '慢動作 1/4；泵放大示意' : k === 5 ? M6.note() : k === 6 ? M7.note : '';
    const re = kk !== k; kk = k; const B = (id, f, show, set) => lab.bind(id, () => s[f], show, v => { s[f] = v; if (set) set(v); });
    if (k === 0) { B('hy-x', 'x1', v => `${fmt(v)} mm`); lab.bindSeg('hy-r', () => s.ratio, v => { s.ratio = v; lab.dirty(); }); B('hy-w', 'W', v => `${fmt(v)} kg`); floor(-0.4, 11, -4.1); hints([L1.g]); }
    if (k === 1) { if (re) in2 = false; B('hy-h', 'h', v => fmt(v * 100) + '%', () => { s.auto = false; syncBar(); }); B('hy-kg', 'kg', v => `${fmt(v)} kg`); lab.bindSeg('hy-rel', () => s.rel, v => { s.rel = v; st2.wait = false; }); floor(-1, 15, -4.3); hints([L2.g]); }
    if (k >= 2 && k <= 4) { if (re) { s.load = k === 4 ? 4800 : 1500; s.d = k === 4 ? 100 : 0; cs.u = k === 2 ? 0.05 : 0.35; cs.T = OILV.T0; if (k > 2 && !s.rpm) s.rpm = 1500; initC(k); } B('hy-rpm', 'rpm', v => `${fmt(v)} rpm`); B('hy-load', 'load', v => `${fmt(v)} kg`); B('hy-set', 'set', v => `${fmt(v)} bar`); B('hy-d', 'd', v => v === 0 ? '中間' : v > 0 ? `右 ${fmt(v)}%` : `左 ${fmt(-v)}%`); lab.bindSeg('hy-dp', () => s.d, v => { s.d = +v; lab.sync(); }); floor(0.1, 18, -5.3); hints(k === 2 ? [LC.g] : [Lp.g]); LC.r.on = k === 4; LC.y.on = k === 2; }
    if (k === 5) { M6.enter(() => { note.textContent = M6.note(); }); hints(M6.hints()); } if (k === 6) { M7.enter(); hints(M7.hints); } scale.hidden = false; scale.querySelector('b').textContent = { 0: '14', 1: '110' }[k] || (k === 5 ? M6.ref : '150'); syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const note = document.createElement('div'); note.className = 'eg-note'; lab.stage.appendChild(note);
  const scale = document.createElement('div'); scale.className = 'hy-scale'; scale.innerHTML = `<span>油壓 0</span><i style="background:${rampCss}"></i><span><b></b> bar</span>`; lab.stage.appendChild(scale);
  const bp = bar.querySelector('.eg-play'), isPlay = () => lab.step === 1 ? s.auto && s.play : s.play, syncBar = () => { const a = isPlay(); bp.hidden = lab.step === 0; bp.textContent = lab.step === 1 ? (a ? '❚❚ 停止' : '▶ 自動壓') : a ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!a)); }; if (lab.reduce) { s.play = false; s.auto = false; }
  bp.addEventListener('click', () => { if (lab.step === 1) { const a = !isPlay(); s.auto = a; if (a) s.play = true; } else s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  let last = '', busy = 0;
  function tick(dt) { const k = lab.step, d = s.play ? dt : 0; let mv = k === 0 ? (tick1(), false) : k === 1 ? tick2(d) : k < 5 ? tickC(d, k) : k === 5 ? M6.tick(d, dt) : M7.tick(d, dt); const sig = JSON.stringify(s); if (sig !== last) { last = sig; busy = 40; } if (mv && (d || lab.dragging)) busy = 40; return busy-- > 0; }
  lab.start(); window.HYD_LAB = { s, lab, cs, st2, NC, N1, N2, PM, M6, M7 };   // 測試用
}
