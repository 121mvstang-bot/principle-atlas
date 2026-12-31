// 原理圖鑑｜流體壓力（第 3 層原理頁，#pressure、data-goto="pressure:步驟"）
// 1 深度與方向 → 2 兩個活塞 → 3 粗管與細管的流速 → 4 負載決定壓力、流量決定速度 → 5 壓力 × 流量 = 功率，節流發熱
// 只用水、管子、活塞、重物示範；泵、閥、油缸的構造在 #hydraulic，機器上的位置與數字在曳引機第 4 章
// 顏色：水（油）由藍到紅 = 壓力由低到高（hyd-kit.js ramp），橘 = 力與可以拖的東西
import * as THREE from 'three';
import { createLab, firstVisit, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1490';
import { NOW, bo, pt as P, take, todo, tracker, why } from './explain.js?v=1490';
import { contactShadow } from './mach-light.js?v=1490';
import * as PG from './part-geo.js?v=1490';
import { turned, tubeT, rodT, rbox, hexTube, merge } from './lab-parts.js?v=1490';
import { hydKit, C, TAU, clamp, lerp, lathe, ramp, rampCss } from './hyd-kit.js?v=1490';

const G = 9.81, RHO = 1000;
// ---------- 規格（教學模型的設定值） ----------
const T1 = { H: 1.6, U: 2.5 };                                            // 水深 1.6 m；2.5 單位／m
const PIPE = { D: 40 };                                                   // 粗段內徑 40 mm
const LIFT = { A: 0.02, U: 0.12, st: 0.276 };                             // 活塞 200 cm²；1 單位 = 0.12 m；行程
const HOSE = { p0: 3e5, Q0: 20 / 6e4, d: 0.012 };                         // 管口 300 kPa、全開 20 L/min、內徑 12 mm（估計值）
const s = { dep: 0.8, tank: 'wide', x1: 20, ratio: '10', W: 200, d: 80, Q: 30, load: 4, q4: 30, open: 40, play: true };
const MORE = '<b>延伸閱讀（尚未逐條核對原文）</b>：';
const SRC = { model: '尺寸、重量、流量為教學模型的設定值', m1: MORE + 'OpenStax，<i>University Physics Volume 1</i>，第 14 章 Fluid Mechanics（壓力、帕斯卡原理、連續方程式、白努利方程式）', m2: MORE + 'F. M. White，<i>Fluid Mechanics</i>，McGraw-Hill（管路與孔口的壓力損失）', hose: '軟管全開 20 L/min、孔口流量係數 0.6 為估計值；夾扁的形狀為示意' };
const go = (g, t) => `<a href="#${g.split(':')[0]}" data-goto="${g}">${t}</a>`;
const bars = rows => `<div class="cl-cmp">${rows.map(([id, l, c]) => c ? `<span>${l}</span><div><i id="${id}" style="background:${c}"></i></div><em id="${id}v"></em>` : `<b class="hy-bh">${l}</b>`).join('')}</div>`;
const SMALL = '#3b6fd6', BIG = '#e8590c';

const STEPS = [
  { s: '深度', t: '水的深度與壓力', src: [SRC.model, SRC.m1],
    html: () => `${take('水下的壓力由深度決定，和水箱的大小、形狀無關。')}
      <p>${P('ball', '小球', C.force)}四周的箭頭是水推它的力，每個方向都一樣大。每加深 1 m，壓力（pressure）約增加 10 kPa。左邊三個洞裡，最下面的洞水噴得最快。</p>
      ${todo([{ do: '把小球沉到 1.20 m', see: '壓力從 7.8 升到 11.8 kPa，箭頭一起變長。' }, { do: '水箱切到「窄」', see: '水少了一大半，同樣深度的壓力沒有改變。' }])}${NOW}
      ${box(ctl('pz-dep', '小球的深度', 0.15, 1.2, 0.01) + seg('pz-tk', '水箱', [['wide', '寬'], ['slim', '窄']]))}
      ${res([['pz-p', '壓力'], ['pz-c', '每平方公分受力']])}
      ${why('壓力為什麼只看深度', `<p>某個深度的水，要撐住正上方的水柱。深度加倍，水柱的重量加倍，每單位面積承受的力也加倍。水箱加寬，水雖然變多，底面積也一起變大，每平方公尺分到的重量不變。</p>`)}`,
    adv: { has: '進階：公式、水柱噴多快', html: () => `<div class="fx"><span class="main">p = ρ · g · h</span></div><div class="fx"><span class="main">v = √(2 g h)</span></div>${gloss([['p', '壓力（pressure，Pa）：每平方公尺受到的力。1 kPa = 1,000 Pa，1 bar = 100 kPa。這裡只算水造成的部分，沒有加上大氣壓力。'], ['ρ', '密度（density，kg/m³）：水 1,000。'], ['g', '重力加速度 9.81 m/s²。'], ['h', '水面下的深度（depth，m）。'], ['v', '洞口噴出的速度（m/s）：忽略洞口的摩擦。']])}` } },
  { s: '活塞', t: '兩個活塞', src: [SRC.model, SRC.m1],
    html: () => `${take('密閉的油裡，壓力處處相同。活塞面積大，得到的力就大。')}
      <p>${P('p1', '小活塞', C.pist)}把油推到${P('p2', '大活塞', '#f2b25a')}底下，兩個${P('ga', '壓力表', '#3f4853')}的讀數一直相同。大活塞的面積是小活塞的 10 倍，油推它的力也是 10 倍。</p>
      ${todo([{ do: '把小活塞往下壓到 80 mm', see: '手出 196 N，頂起 200 kg 的重物。重物只上升 8 mm。' }, { do: '大活塞面積改成 2 倍', see: '手要出 981 N，重物上升 40 mm。' }])}${NOW}
      ${box(ctl('pz-x', '小活塞行程', 0, 80, 1) + seg('pz-r', '大活塞面積', [['2', '2 倍'], ['5', '5 倍'], ['10', '10 倍']]) + ctl('pz-w', '重物', 50, 500, 10))}
      ${bars([['', '力'], ['pz-f1', '小活塞', SMALL], ['pz-f2', '大活塞', BIG], ['', '移動距離'], ['pz-s1', '小活塞', SMALL], ['pz-s2', '大活塞', BIG]])}
      ${why('省了力，距離就要變長', `<p>油幾乎不能壓縮。小活塞擠出多少體積，大活塞底下就增加多少體積，面積是 10 倍，上升的高度就只有十分之一。力乘上距離，兩邊相等，能量沒有變多，和${go('energy:0', '斜坡')}一樣。${go('brake:5', '煞車')}和${go('hydraulic:5', '油缸')}都用這個方法放大力。</p>`)}`,
    adv: { has: '進階：公式、液體的壓縮量', html: () => `<div class="fx"><span class="main">p = F<sub>1</sub> ÷ A<sub>1</sub> = F<sub>2</sub> ÷ A<sub>2</sub></span></div><div class="fx"><span class="main">A<sub>1</sub> · x<sub>1</sub> = A<sub>2</sub> · x<sub>2</sub></span></div>${gloss([['F', '力（force，N）：抬 1 kg 約需 9.8 N。'], ['A', '活塞面積（piston area，m²）：本步小活塞 5 cm²。'], ['x', '活塞的移動距離（displacement，mm）。']])}<p class="small">密閉液體裡壓力處處相同，叫<b>帕斯卡原理</b>（Pascal’s principle）。這裡忽略摩擦與液體本身的重量。油加壓 100 bar，體積約縮小 0.7%（估計值）。</p>` } },
  { s: '流速', t: '粗管與細管的流速', src: [SRC.model, SRC.m1],
    html: () => `${take('流量相同時，截面積小的地方，流速一定比較快。')}
      <p>${P('pipe', '水管', '#c3cad3')}裡的水每隔一段染成深色，每段的體積相同。流到細的地方，同一段水被拉長，走得比較快。每分鐘流過的體積叫流量（flow rate），粗段和細段一樣多。</p>
      ${todo([{ do: '細段的管徑縮到 50%', see: '細段的流速變成粗段的 4 倍。' }, { do: '流量加到 60 L/min', see: '兩段的流速都加倍，4 倍的關係不變。' }])}${NOW}
      ${box(ctl('pz-d', '細段的管徑', 40, 100, 1) + ctl('pz-q', '流量', 5, 60, 1))}
      ${res([['pz-v1', '粗段流速'], ['pz-v2', '細段流速']])}
      ${why('細的地方為什麼一定變快', `<p>水幾乎不能壓縮，每秒流進粗段的體積，必須等於流出細段的體積。流量等於截面積乘上流速。管徑縮成一半，截面積剩四分之一，流速就要變成 4 倍，才送得走同樣多的水。</p>`)}`,
    adv: { has: '進階：公式、細段的壓力', html: () => `<div class="fx"><span class="main">Q = A<sub>1</sub> · v<sub>1</sub> = A<sub>2</sub> · v<sub>2</sub></span></div>${gloss([['Q', '流量（flow rate，m³/s 或 L/min）。'], ['A', '管子的截面積（cross-section area，m²）：粗段內徑 40 mm。'], ['v', '平均流速（mean velocity，m/s）。']])}<p class="small">水要加速，後面的壓力就得比前面高，所以細段的壓力反而比較低。忽略摩擦時，p + ½ρv² 沿著管子不變（白努利方程式，Bernoulli’s equation）。3D 的流動放慢 10 倍。</p>` } },
  { s: '負載', t: '負載、壓力與速度', src: [SRC.model, SRC.m1],
    html: () => `${take('負載決定壓力，流量決定速度，兩者互不影響。')}
      <p>${P('ram', '活塞與重物', '#f2b25a')}壓在水上。左邊透明的${P('tube', '測壓管', '#cfe3f2')}裡，水柱比活塞底面高出多少，代表水的壓力有多大。</p>
      ${todo([{ do: '活塞與重物加到 8 kg', see: '水柱升高，壓力從 1.96 升到 3.92 kPa。上升速度仍是 2.5 cm/s。' }, { do: '流量加到 60 L/min', see: '上升速度加倍，變成 5.0 cm/s。壓力不變。' }])}${NOW}
      ${box(ctl('pz-ld', '活塞與重物', 1, 8, 0.5) + ctl('pz-q4', '流量', 0, 60, 1))}
      ${res([['pz-p4', '水的壓力'], ['pz-v4', '上升速度']])}
      ${why('壓力從哪裡來', `<p>水受到阻擋才有壓力。重物往下壓，水要用同樣大的力頂住，所以壓力等於重量除以活塞面積。流量增加，活塞上升得快，空間也增加得快，壓力不會升高。上面什麼都不放，水開得再大也沒有壓力。${go('hydraulic:2', '齒輪泵')}送油給油缸也是相同的情形。</p>`)}`,
    adv: { has: '進階：公式', html: () => `<div class="fx"><span class="main">p = m · g ÷ A</span></div><div class="fx"><span class="main">v = Q ÷ A</span></div>${gloss([['m', '活塞與重物的質量（mass，kg）。'], ['A', '活塞面積（piston area，m²）：200 cm²。'], ['Q', '流量（flow rate，m³/s）。'], ['v', '活塞上升的速度（m/s）。']])}<p class="small">忽略管子的阻力與活塞的摩擦。實際的管子有阻力，水流得快時，入口的壓力會比活塞下面高一些。</p>` } },
  { s: '發熱', t: '壓力、流量與發熱', src: [SRC.hose, SRC.m2],
    html: () => `${take('流體擠過窄縫，壓力降低卻沒有推動東西，這部分能量全部變成熱。')}
      <p>${P('clamp', '夾子', '#8d99a6')}把正在出水的${P('hose', '軟管', '#454c56')}夾扁，兩個${P('g5', '壓力表', '#3f4853')}量窄縫前後的壓力。管口 300 kPa、全開 20 L/min，水每秒帶進來的能量是 100 W。</p>
      ${todo([{ do: '開口夾到 15%', see: '發熱最多，約 38 W。流量剩 12 L/min。' }, { do: '再夾到 3%', see: '水幾乎不流，發熱反而降到 14 W。' }])}${NOW}
      ${box(ctl('pz-op', '夾扁後剩下的開口', 0, 100, 1))}
      ${res([['pz-q5', '流量'], ['pz-h5', '窄縫的發熱功率']])}
      ${why('為什麼夾到中間最熱', `<p>發熱功率等於壓力降乘上流量。全開時流量大，但是窄縫沒有壓力降。夾得很緊時壓力降大，流量卻很小。兩者都不小的時候，發熱最多。這裡的水只升高 0.07 °C。換成 150 bar 的油，擠過一次就升高約 9 °C（估計值），見${go('hydraulic:4', '釋壓閥')}。</p>`)}`,
    adv: { has: '進階：公式、流量模型', html: () => `<div class="fx"><span class="main">P = p · Q</span></div><div class="fx"><span class="main">ΔT = Δp ÷ (ρ c)</span></div>${gloss([['P', '功率（power，W）。'], ['p、Δp', '壓力、通過窄縫掉的壓力（pressure drop，Pa）。'], ['Q', '流量（flow rate，m³/s）：20 L/min = 0.00033 m³/s。'], ['ρ c', '每立方公尺升高 1 °C 需要的熱：水 4.18 MJ、油約 1.65 MJ（估計值）。']])}<p class="small">管子本身的阻力與窄縫的阻力都和流量的平方成正比；窄縫用孔口公式 Q = 0.6 A √(2Δp ÷ ρ) 計算。用節流的方式調速度很方便，多出來的功率全部變成熱。</p>` } },
];

const $c = document.getElementById('pzcanvas'); if ($c) firstVisit('pressure', init);

function init() {
  const lab = createLab({ view: 'pressure', canvas: 'pzcanvas', info: 'pzinfo', eyebrow: '原理 · 力學', title: '流體壓力', concept: 'pressure', steps: STEPS, enter, tick, shot,
    parts: { ball: () => [pb], p1: () => [p1], p2: () => [p2], ga: () => ga, pipe: () => [hold3], ram: () => [rm4], tube: () => [glass4], clamp: () => [sc], hose: () => [f5.w], g5: () => g5 } });
  const { scene, mesh, label } = lab, K = hydKit(lab), { V, grp, pt, boxG, zone, oil, net, pipe, cylinder, piston, chrome, plateau, colG, arrow, weight, gauge, tap, tank, cast, bolts, columns, bench, trim } = K, HALF = [new THREE.Plane(V(0, 0, -1), 0)], CAST = '#6f7b88', WATER = '#6db3f0';
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.75 }), floor = (x, w, y) => { shade.position.set(x, y, -0.6); shade.scale.set(w, 5, 1); };
  const setBars = (rows, mx) => rows.forEach(([id, v, t]) => { const e = lab.q(id); if (e) e.style.width = Math.max(0.5, clamp(v / mx, 0, 1) * 100) + '%'; lab.put(id + 'v', t); });
  const grabs = new Set(), grab = (t, o) => { const l = label(t, o, 'hy-grab'); grabs.add(l); return l; }, hints = a => grabs.forEach(l => { l.on = a.includes(l) && !l.used; });
  const drag = (o, h, hint) => lab.drag(o, { ...h, start: (p, m) => { if (hint) { hint.used = true; hint.on = false; } if (h.start) h.start(p, m); } }), D = { off: 0 };
  function span(parent, x, col) { const g = grp(parent, x, 0, 0.1), b = mesh(boxG(0.07, 1, 0.07).translate(0, 0.5, 0), col, { parent: g, line: false }), e = [0, 1].map(() => mesh(boxG(0.36, 0.06, 0.07), col, { parent: g, line: false })); g.mid = pt(g, 0, 0, 0); g.set = (a, c) => { b.position.y = Math.min(a, c); b.scale.y = Math.max(0.001, Math.abs(c - a)); e[0].position.y = a; e[1].position.y = c; g.mid.position.y = (a + c) / 2; }; return g; }
  // 噴出的水柱：x 往 k 方向，v 初速（單位長的平方根尺度，見 g2 = 1）；y1 落到的水面
  const jetPts = (x, y, y1, L, k) => Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [x + k * L * t, y - (y - y1) * t * t]; });
  const jetG = (P, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => V(p[0], p[1], 0))), 40, r, 10);
  const wM = new THREE.MeshPhongMaterial({ color: WATER, transparent: true, opacity: 0.78, shininess: 90, specular: '#ffffff', emissive: '#2a5f93', emissiveIntensity: 0.25 }), wet = (g, p) => { const m = new THREE.Mesh(g, wM); m.raycast = () => {}; p.add(m); return m; };

  // ==================== 1 深度（2.5 單位／m） ====================
  const G1 = grp(), z1 = zone(1), N1 = net(G1, { dens: 60, size: 0.1 }), YS = 3, YB = YS - T1.H * T1.U, XL = 1.6, HO = [0.8, 2.1, 3.4], TK = {};
  for (const [k, r] of [['wide', 2.3], ['slim', 1.35]]) { const g = TK[k] = grp(G1, XL + r + 0.1, 0, 0); g.r = r;
    mesh(turned([[0, YB - 0.16], [r + 0.22, YB - 0.16], [r + 0.22, YB + 0.06], [r + 0.1, YB + 0.12], [r + 0.1, YS + 0.42], [r + 0.2, YS + 0.46], [r + 0.2, YS + 0.58], [r, YS + 0.58], [r, YB], [0, YB]], 0.03, { n: 72 }), '#c3cad3', { parent: g, cut: true }); oil(turned([[0, YB + 0.01], [r - 0.006, YB + 0.01], [r - 0.006, YS], [0, YS]], 0, { n: 72 }), z1, g);
    const R = PG.riser(r * 1.5, YB - 0.18 + 3.7, r * 1.3); cast(R.cast.translate(0, YB - 0.18, -0.2), CAST, { parent: g }); mesh(R.steel.translate(0, YB - 0.18, -0.2), C.steel, { parent: g }); }
  const tray = tank(G1, -5.6, XL - 0.6, -3.55, -2.45, z1, 1.9); tray.position.z = 0; tray.level(-2.85); const jets = HO.map((h, i) => { const y = YS - h, P = jetPts(XL + 0.13, y, -2.85, 2 * Math.sqrt(h * (y + 2.85)), -1); wet(jetG(P, 0.075), G1); N1.path('j' + i, P, 0.05, { off: 0.5, z: 0.09 }); mesh(PG.tube(0.085, 0.17, 0, 0.12, 0.02, { n: 24 }).rotateY(Math.PI).translate(XL, y, 0), '#aab4c0', { parent: G1 }); return h; }); N1.fill(['j0', 'j1', 'j2']);
  const pb = grp(G1), ar = Array.from({ length: 10 }, () => arrow(C.force, G1, 0.048)); mesh(new THREE.SphereGeometry(0.24, 40, 28), C.force, { parent: pb }); mesh(rodT(0.025, 0.25, 6, 0.004, { n: 12 }), '#5b6572', { parent: pb, line: false });
  const L1 = { d: label('', pt(pb, 0.55, 0.1, 0.4)), g: grab('↕ 拖小球', pt(pb, 0.75, -0.5, 0.4)), h: label('水面', pt(G1, XL + 0.45, YS + 0.22, 0)) };
  drag(pb, { cursor: 'ns-resize', start: p => { D.off = p.y - pb.position.y; }, move: p => { s.dep = clamp(Math.round((YS - (p.y - D.off)) / T1.U * 100) / 100, 0.15, 1.2); lab.sync(); } }, L1.g);
  function tick1(dt) { for (const k of ['wide', 'slim']) TK[k].visible = s.tank === k; const cx = TK[s.tank].position.x, y = YS - s.dep * T1.U, p = RHO * G * s.dep; pb.position.set(cx, y, 0.05); ar.forEach((a, i) => { const t = (i + 0.5) / ar.length * TAU, L = 0.3 + p / 12000 * 0.5, d = V(Math.cos(t), Math.sin(t), 0); a.set(V(cx, y, 0.12).addScaledVector(d, 0.26 + L), d.clone().negate(), L); });
    if (dt) { const f = {}, src = []; jets.forEach((h, i) => { const q = N1.seg['j' + i].S * Math.sqrt(h) * 1.5; f['j' + i] = [q, null, null]; src.push(['j' + i, q]); }); N1.step(dt, f, src); } N1.draw(); L1.d.set(`水深 <b>${fmt(s.dep, 2)} m</b>`); lab.put('pz-p', `${fmt(p / 1000, 1)} kPa`); lab.put('pz-c', `${fmt(p / G / 1e4, 2)} kg`); return dt > 0; }

  // ==================== 2 兩個活塞（20 mm／單位） ====================
  const G2 = grp(), z2 = zone(14), N2 = net(G2), U2 = 20, a1 = 5e-4, r1 = Math.sqrt(a1 / Math.PI) * 1000 / U2, X1 = -3.6, X2 = 2.6, Y1 = -2.6; let r2 = 2, bigC = null, bigO = null, key2 = '', last2 = null;
  pipe(G2, [[X1, Y1 - 0.1], [X1, -3.5], [X2, -3.5], [X2, Y1 - 0.1]], 0.2, z2); cylinder(G2, X1, { r: r1, y0: Y1, y1: 2.35, ties: false }); const o1 = oil(colG(r1), z2, G2); o1.position.set(X1, Y1 + 0.012, 0);
  bench(G2, -5.7, 5.9, -4.02, { z0: -1.9, z1: 1.0 }); columns(G2, [X1 - 0.55, X1 + 0.55, X2 - 0.85, X2 + 0.85].map(x => [x, -0.62, -4.02, Y1 - 0.34, 0.12]));
  mesh(merge([-2.55, 1.35].flatMap(x => [rbox(0.34, 0.6, 0.5, 0.05).translate(x, -3.74, -0.5), tubeT(0.272, 0.36, -0.13, 0.13, 0.02, { axis: 'x' }).translate(x, -3.5, 0)])), '#7d8894', { parent: G2, cut: true });
  const p1 = grp(G2, X1, 0, 0), p2 = grp(G2, X2, 0, 0); piston(p1, r1, 0.55, C.pist, 0.17); chrome(p1, 0.17, 0.4, 4.95); mesh(merge([rodT(0.13, -1.12, 1.12, 0.03, { axis: 'x' }), hexTube(0.1, 0.27, 0.36)]).translate(0, 5.05, 0), '#8b96a3', { parent: p1 });
  mesh(merge([-1, 1].map(q => turned([[0, 0.3], [0.2, 0.3], [0.24, 0.36], [0.2, 0.44], [0.215, 0.7], [0.2, 0.96], [0.25, 1.06], [0.21, 1.14], [0, 1.14]].map(([r, x]) => [r, q * x]), 0.02, { axis: 'x' }))).translate(0, 5.05, 0), C.force, { parent: p1 });
  const big = grp(p2), w2 = weight(p2, 0.215), ar2 = arrow(C.force, p1, 0.1), ga = [X1 + 1.6, X2 - 2.85].map(x => gauge(G2, x, -3.3, { max: 20, step: 5, r: 0.62, stem: 0.35 })), sp1 = span(G2, X1 - r1 - 0.45, SMALL), sp2 = span(G2, 0, BIG);
  const L2 = { a: label('', pt(p1, 0.35, 6.35, 0), 'tq-f'), b: label('', pt(w2, 0, 1.5, 0), 'tq-f'), c: label('', sp1.mid), d: label('', sp2.mid), g: grab('↕ 拖小活塞', pt(p1, 1.15, 5.05, 0)) };
  drag(p1, { cursor: 'ns-resize', start: p => { D.off = p.y + s.x1 / U2; }, move: p => { s.x1 = clamp(Math.round((D.off - p.y) * U2), 0, 80); lab.sync(); } }, L2.g);
  const y1of = () => 1.72 - s.x1 / U2, Y2 = Y1 + 0.55, y2of = () => Y2 + s.x1 / U2 / +s.ratio;
  function build2() { if (key2 === s.ratio) return; key2 = s.ratio; r2 = r1 * Math.sqrt(+s.ratio); const top = Y2 + 4 / +s.ratio + 0.9; if (bigC) { for (const o of [bigC, bigO]) o.removeFromParent(); big.clear(); } bigC = cylinder(G2, X2, { r: r2, y0: Y1, y1: top, ties: false }); bigO = oil(colG(r2), z2, G2); bigO.position.set(X2, Y1 + 0.012, 0);
    piston(big, r2, 0.55, '#f2b25a', 0.3); chrome(big, 0.3, 0.4, 4 / +s.ratio + 1.3); plateau(big, 4 / +s.ratio + 1.5, 1.45); w2.position.y = 4 / +s.ratio + 1.5; sp2.position.x = X2 + r2 + 0.45; N2.chamber('a', [X1, Y1], [0, 1], r1); N2.chamber('b', [X2, Y1], [0, 1], r2); N2.path('p', [[X1, Y1], [X1, -3.5], [X2, -3.5], [X2, Y1]], 0.2); N2.seg.a.len = y1of() - Y1; N2.seg.b.len = y2of() - Y1; N2.fill(['a', 'p', 'b']); last2 = s.x1; }
  function tick2() { build2(); const n = +s.ratio, W = s.W * G, p = W / (a1 * n) / 1e5, F1 = W / n, dx = (s.x1 - last2) / U2; last2 = s.x1; z2.set(p);
    if (dx) { const q = N2.seg.a.S * dx; N2.seg.a.len = y1of() - Y1; N2.seg.b.len = y2of() - Y1; N2.step(1, { a: [-q, 'a', 'p'], p: [q, 'b', 'a'], b: [q, 'b', 'p-'] }); for (const o of N2.P) if (o.s === 'a') o.u = Math.min(o.u, N2.seg.a.S * N2.seg.a.len); }
    N2.draw(); p1.position.y = y1of(); o1.scale.y = y1of() - Y1; p2.position.y = y2of(); bigO.scale.y = y2of() - Y1; w2.set(s.W); ga.forEach(g => g.set(p, 0.2)); ar2.set(V(0, 5.85 + F1 / 900, 0), V(0, -1, 0), 0.55 + F1 / 900);
    L2.a.set(`手的力 <b>${fmt(F1)} N</b>`); L2.b.set(`重物 <b>${fmt(s.W)} kg</b>`); sp1.set(1.72, y1of()); sp2.set(Y2, y2of()); L2.c.set(`↓ ${fmt(s.x1)} mm`); L2.d.set(`↑ ${fmt(s.x1 / n, 1)} mm`); L2.c.at.position.x = -1.45; L2.d.at.position.x = 0.12;
    setBars([['pz-f1', F1, `${fmt(F1)} N`], ['pz-f2', W, `${fmt(W)} N`]], W); setBars([['pz-s1', s.x1, `${fmt(s.x1)} mm`], ['pz-s2', s.x1 / n, `${fmt(s.x1 / n, 1)} mm`]], 80); return false; }

  // ==================== 管壁與水：沿 x 的迴轉體，半徑 R(x)、中心高 c(x) ====================
  const xsOf = (x0, x1, n) => Array.from({ length: n + 1 }, (_, i) => lerp(x0, x1, i / n));
  function tubeWall(xs, R, w, c = () => 0) { const g = lathe([...xs.map(x => [R(x), x]), ...[...xs].reverse().map(x => [R(x) + w, x])], { axis: 'x', n: 48 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + c(p.getX(i))); return g; }
  function fluidG(xs, R, c = () => 0) { const g = lathe([[0, xs[0]], ...xs.map(x => [R(x) - 0.005, x]), [0, xs.at(-1)]], { axis: 'x', n: 48 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + c(p.getX(i))); return g; }
  const fluidM = extra => [THREE.BackSide, THREE.FrontSide].map(side => { const m = new THREE.MeshPhongMaterial({ side, shininess: 70, specular: '#777777', ...extra }); lab.cutExtra(m); return m; });
  const swapG = (h, g) => { if (h.w) { h.w.geometry.dispose(); h.w.removeFromParent(); } h.w = g; };

  // 鞍座：托住半徑 r 的管子，底面在 y0
  const saddle = (x, r, y0, w) => { const k = r + 0.24, a = r * 0.62, sh = new THREE.Shape(); [[-k * 0.86, y0], [k * 0.86, y0], [k * 0.86, y0 + 0.18], [a, y0 + 0.34], [a, -r * 1.25], [k, -r * 0.45], [k, -0.02]].forEach(([u, v], i) => sh[i ? 'lineTo' : 'moveTo'](u, v)); for (let i = 0; i <= 32; i++) { const t = -i / 32 * Math.PI; sh.lineTo(Math.cos(t) * r, Math.sin(t) * r - 0.02); } [[-k, -0.02], [-k, -r * 0.45], [-a, -r * 1.25], [-a, y0 + 0.34], [-k * 0.86, y0 + 0.18]].forEach(([u, v]) => sh.lineTo(u, v)); sh.closePath(); return PG.plate(sh, x - w, x + w, { b: 0.04, seg: 2 }); };

  // ==================== 3 粗管與細管 ====================
  const G3 = grp(), N3 = net(G3, { dens: 16, size: 0.13, max: 900 }), R0 = 0.95, X3 = 6, band = { value: 0 }, V0 = { value: Math.PI * R0 * R0 * 1.3 }, f3 = {}; let R3 = null, key3 = '';
  const M3 = fluidM({ color: '#ffffff' }); M3.forEach((m, i) => { m.onBeforeCompile = sh => { sh.uniforms.band = band; sh.uniforms.v0 = V0; sh.vertexShader = 'attribute float vol; varying float vVol;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVol = vol;'); sh.fragmentShader = 'uniform float band, v0; varying float vVol;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'float fb = fract((vVol - band) / v0 * 0.5), aa = fwidth(vVol / v0) ; float kb = smoothstep(0.0, aa, fb) - smoothstep(0.5, 0.5 + aa, fb); diffuseColor.rgb = mix(vec3(0.42, 0.72, 0.95), vec3(0.08, 0.34, 0.72), kb);').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${i ? '0.34' : '0.42'};`); }; m.customProgramCacheKey = () => 'pz-band' + i; });
  bench(G3, -6.2, 6.2, -2.7, { z0: -1.7, z1: 1.0 }); { const st = x => saddle(x, R0 + 0.145, -2.69, 0.22); cast(PG.merge(st(-4.6), st(4.6)), CAST, { parent: G3, cut: true }); bolts(G3, [-4.6, 4.6].flatMap(x => [-1.35].map(z => [x, -2.7, z])), 0.1); }
  const af = [arrow(C.force, G3, 0.1), arrow(C.force, G3, 0.1)], L3 = { a: label('', pt(G3, -4.4, 2.15, 0)), b: label('', pt(G3, -0.6, 2.15, 0)), i: label('水流進來', pt(G3, -6.9, 0.35, 0)) };
  // 捏管子：上半往下、下半往上拉就變細
  const hold3 = grp(G3); drag(hold3, { cursor: 'ns-resize', start: p => { D.off = p.y; D.s = s.d; D.k = p.y < 0 ? -1 : 1; }, move: p => { s.d = clamp(Math.round(D.s + (p.y - D.off) * D.k * 90), 40, 100); lab.sync(); } });
  function build3() { const k = String(s.d); if (k === key3) return; key3 = k; const rn = R0 * s.d / 100, h = x => { const t = clamp((2.9 - Math.abs(x)) / 1.1, 0, 1); return t * t * (3 - 2 * t); }; R3 = x => lerp(R0, rn, h(x)); const xs = xsOf(-X3, X3, 60); swapG(f3, mesh(tubeWall(xs, R3, 0.13), '#c3cad3', { parent: hold3, cut: true }));
    const g = fluidG(xs, R3), vs = [0], n = 480, dx = 2 * X3 / n; for (let i = 0; i < n; i++) { const r = R3(-X3 + (i + 0.5) * dx); vs.push(vs[i] + Math.PI * r * r * dx); } const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const u = clamp((p.getX(i) + X3) / dx, 0, n), j = Math.min(n - 1, Math.floor(u)); a[i] = lerp(vs[j], vs[j + 1], u - j); } g.setAttribute('vol', new THREE.BufferAttribute(a, 1)); if (f3.o) { f3.o.geometry.dispose(); f3.o.removeFromParent(); } f3.o = new THREE.Mesh(g, M3[0]); const q = new THREE.Mesh(g, M3[1]); f3.o.raycast = q.raycast = () => {}; f3.o.add(q); G3.add(f3.o);
    const B = [-X3, -2.9, -2.6, -2.35, -2.1, -1.8, 1.8, 2.1, 2.35, 2.6, 2.9, X3]; f3.ids = B.slice(1).map((x, i) => { const r = R3((B[i] + x) / 2); N3.path('s' + i, [[B[i], 0], [x, 0]], r, { off: 0.8 }); return 's' + i; }); N3.fill(f3.ids); }
  function tick3(dt) { build3(); const Q = s.Q / 6e4, v1 = Q / (Math.PI / 4 * (PIPE.D / 1000) ** 2), v2 = v1 / (s.d / 100) ** 2, q = v1 * (R0 / (PIPE.D / 2000)) / 10 * Math.PI * R0 * R0; if (dt) { band.value = (band.value + q * dt) % (V0.value * 2); N3.step(dt, Object.fromEntries(f3.ids.map((id, i) => [id, [q, f3.ids[i + 1] || null, null]])), [['s0', q]]); } N3.draw();
    af[0].set(V(-4.4 - (0.6 + v1 * 0.6) / 2, 1.45, 0), V(1, 0, 0), 0.6 + v1 * 0.6); af[1].set(V(-(0.6 + v2 * 0.6) / 2, 1.45, 0), V(1, 0, 0), 0.6 + v2 * 0.6); L3.a.set(`粗段 <b>${fmt(v1, 2)} m/s</b>`); L3.b.set(`細段 <b>${fmt(v2, 2)} m/s</b>`); lab.put('pz-v1', `${fmt(v1, 2)} m/s`); lab.put('pz-v2', `${fmt(v2, 2)} m/s`); return dt > 0; }

  // ==================== 4 負載與壓力（0.12 m／單位） ====================
  const G4 = grp(), z4 = zone(4), z4d = zone(4), z4t = zone(4), N4 = net(G4, { dens: 60, size: 0.12 }), r4 = Math.sqrt(LIFT.A / Math.PI) / LIFT.U, X4 = 1.7, Y4 = -1.5, YP = -2.55, SX = -1.9, st4 = { u: 0.1, dump: 0 }, S4 = LIFT.st / LIFT.U;
  pipe(G4, [[-5.4, YP], [X4, YP], [X4, Y4 - 0.1]], 0.2, z4, { R: 0.5 }); cylinder(G4, X4, { r: r4, y0: Y4, y1: Y4 + S4 + 1.1, bot: 0.3, boss: 0.12 }); const oc4 = oil(colG(r4), z4, G4); oc4.position.set(X4, Y4 + 0.012, 0);
const glass4 = mesh(tubeT(0.17, 0.235, YP + 0.2, 4.75, 0.02), '#cfe3f2', { parent: G4, op: 0.2 }); glass4.position.x = SX; const col4 = oil(colG(0.166), z4, G4); col4.position.set(SX, YP + 0.12, 0); col4.renderOrder = -1;
  mesh(hexTube(0.24, 0.42, 0.34).translate(SX, YP + 0.42, 0), '#b9a06a', { parent: G4, cut: true }); cast(PG.merge(PG.block(0.2, 4.6, 0.16, 0.04, 0.03).translate(SX - 0.02, 1.2, -0.62), ...[-0.2, 2.2, 3.9].map(y => PG.block(0.5, 0.14, 0.62, 0.04, 0.03).translate(SX, y, -0.42)), PG.block(1.2, 0.2, 0.8, 0.05, 0.04).translate(SX, -3.85, -0.62), PG.block(0.3, 2.9, 0.2, 0.05, 0.03).translate(SX, -2.4, -0.62)), CAST, { parent: G4 });
  bench(G4, -4.9, 5.0, -3.95, { z0: -1.8, z1: 1.0 }); columns(G4, [X4 - 0.7, X4 + 0.7].map(x => [x, -0.55, -3.95, Y4 - 0.3, 0.11]));
  const zt4 = zone(4), tp4 = tap(G4, X4 + 1.15, YP, 0, zt4, 0.17); tp4.scale.setScalar(0.72); pipe(G4, [[X4, YP], [X4 + 0.85, YP]], 0.17, z4, {}); pipe(G4, [[X4 + 1.45, YP], [X4 + 2.35, YP], [X4 + 2.35, YP - 0.45]], 0.17, z4d, { R: 0.35 }); const bk = tank(G4, X4 + 1.75, X4 + 3.0, -3.8, -3.05, z4t, 1.2); bk.level(-3.35);
  const rm4 = grp(G4, X4, 0, 0), w4 = weight(rm4, 0.42); piston(rm4, r4, 0.42, '#f2b25a', 0.17); chrome(rm4, 0.16, 0.3, S4 + 1.7); plateau(rm4, S4 + 2.05, 0.95, 0.32); w4.position.y = S4 + 2.05; const sp4 = span(G4, SX - 0.62, C.force);
  const L4 = { w: label('', pt(w4, 0, 1.55, 0), 'tq-f'), h: label('', sp4.mid, 'tq-f'), i: label('水流進來', pt(G4, -5.9, YP + 0.45, 0)) }, ai4 = arrow(SMALL, G4, 0.09); drag(rm4, { cursor: 'ns-resize', start: p => { D.off = p.y - st4.u * S4; st4.hold = 1; }, move: p => { st4.u = clamp((p.y - D.off) / S4, 0, 1); }, end: () => { st4.hold = 0; } });
  N4.path('i', [[-5.4, YP], [X4, YP], [X4, Y4]], 0.2); N4.path('o', [[X4, YP], [X4 + 2.35, YP], [X4 + 2.35, YP - 0.6]], 0.17); N4.chamber('c', [X4, Y4], [0, 1], r4); N4.seg.c.len = 0.4; N4.fill(['i', 'c']);
  function tick4(dt) { const p = s.load * G / LIFT.A, v = s.q4 / 6e4 / LIFT.A, q = v / LIFT.U * Math.PI * r4 * r4; if (st4.u >= 0.999) st4.dump = 1; else if (st4.u <= 0.04) st4.dump = 0; const u0 = st4.u; if (dt && !st4.hold) st4.u = clamp(st4.u + (st4.dump ? -dt / 1.6 : v / LIFT.st * dt), 0, 1); const du = st4.u - u0, y = Y4 + 0.12 + st4.u * S4, S = Math.PI * r4 * r4; N4.seg.c.len = y - Y4;
    if (dt) { const f = {}, up = du > 0 ? du * S4 * S / dt : 0, dn = du < 0 ? -du * S4 * S / dt : 0; if (q && !st4.dump) f.i = [q, 'c', null]; if (up) f.c = [up, null, null]; if (dn) { f.c = [-dn, null, 'o']; f.o = [dn, null, null]; } N4.step(dt, f, f.i ? [['i', q]] : []); } N4.draw();
    const lv = y + p / (RHO * G) / LIFT.U; z4.set(p / 1000); z4d.set(0); z4t.set(0); zt4.set(st4.dump ? 1 : p / 1000); tp4.set(st4.dump, 0.25); oc4.scale.y = y - Y4; rm4.position.y = y; w4.set(s.load); col4.scale.y = lv - YP - 0.12; sp4.set(y, lv); L4.h.at.position.x = -0.35; L4.h.el.style.translate = '-100% 0'; L4.h.set(`高出 <b>${fmt(p / (RHO * G) * 100)} cm</b>`); L4.w.set(`<b>${fmt(s.load, 1)} kg</b>`); ai4.set(V(-6.5, YP, 0), V(1, 0, 0), s.q4 && !st4.dump ? 0.55 + s.q4 / 100 : 0);
    lab.put('pz-p4', `${fmt(p / 1000, 2)} kPa`); lab.put('pz-v4', st4.dump ? '放水中' : `${fmt(v * 100, 1)} cm/s`); return dt > 0 && (s.q4 > 0 || st4.dump > 0); }

  // ==================== 5 夾扁的軟管 ====================
  const G5 = grp(), N5 = net(G5, { dens: 44, size: 0.11, max: 700 }), r5 = 0.46, XC = -0.6, H0 = -5.6, H1 = 2.6, f5 = {}, M5 = fluidM({ vertexColors: true }); let key5 = ''; M5.forEach((m, i) => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${i ? '0.34' : '0.42'};`); }; m.customProgramCacheKey = () => 'pz-vc' + i; });
  const flow5 = o => { const k1 = HOSE.p0 / HOSE.Q0 ** 2, a = Math.PI / 4 * HOSE.d ** 2 * o; if (o < 0.002) return { Q: 0, dp: HOSE.p0, up: HOSE.p0, dn: 0 }; const k2 = o >= 0.999 ? 0 : RHO / (2 * (0.6 * a) ** 2), Q = Math.sqrt(HOSE.p0 / (k1 + k2)), dp = k2 * Q * Q, h = k1 * Q * Q / 2; return { Q, dp, up: HOSE.p0 - h, dn: h }; };
  bench(G5, -5.6, 6.6, -2.7, { z0: -1.8, z1: 1.0 }); { const st = x => saddle(x, r5 + 0.175, -2.69, 0.18); cast(PG.merge(st(-4.3), st(1.9)), CAST, { parent: G5, cut: true }); bolts(G5, [-4.3, 1.9].map(x => [x, -2.7, -1.15]), 0.09); }
  cast(PG.merge(PG.plate(PG.rect(2.7, 3.0, 0.16), XC - 0.24, XC + 0.24, { b: 0.05, seg: 2, holes: [PG.rect(1.9, 2.2, 0.14)] }), PG.block(0.9, 1.3, 1.2, 0.06, 0.04).translate(XC, -2.04, 0), PG.alongY(PG.tube(0.16, 0.34, 1.5, 1.85, 0.03, { n: 32 })).translate(XC, 0, 0)), '#8d99a6', { parent: G5, cut: true }); mesh(PG.alongZ(PG.rod(0.24, -0.9, 0.9, 0.04)).translate(XC, -r5 - 0.16 - 0.24, 0), C.steel, { parent: G5, cut: true }); cast(PG.block(0.5, 0.4, 1.8, 0.04, 0.03).translate(XC, -1.05, 0), CAST, { parent: G5, cut: true });
  const sc = grp(G5, XC, 0, 0), scr = grp(sc); mesh(PG.alongZ(PG.rod(0.24, -0.9, 0.9, 0.04)).translate(0, 0.24, 0), C.steel, { parent: sc, cut: true }); mesh(PG.alongY(PG.merge(PG.rod(0.2, 0.44, 0.62, 0.02), PG.rod(0.15, 0.6, 0.9, 0.01), PG.thread(0.155, 0.9, 2.5, 0.09))), C.steel, { parent: sc }); mesh(PG.merge(PG.rod(0.1, -0.85, 0.85), ...[-1, 1].map(q => new THREE.SphereGeometry(0.2, 24, 16).translate(q * 0.9, 0, 0)), PG.alongY(PG.turned([[0, -0.18], [0.26, -0.18], [0.26, 0.18], [0, 0.18]], 0.04, { n: 32 }))).translate(0, 2.55, 0), C.force, { parent: scr });
  const g5 = [gauge(G5, -3.0, r5 + 0.14, { max: 400, step: 100, r: 0.72, stem: 0.4, unit: 'kPa' }), gauge(G5, 0.95, r5 + 0.14, { max: 400, step: 100, r: 0.72, stem: 0.4, unit: 'kPa' })], zp = zone(400), bk5 = tank(G5, 3.0, 6.3, -2.62, -1.55, zone(1), 1.4); bk5.level(-1.95);
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,120,30,.95)'); g.addColorStop(0.4, 'rgba(255,90,20,.5)'); g.addColorStop(1, 'rgba(255,80,10,0)'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false })); m.raycast = () => {}; m.renderOrder = 4; G5.add(m); return m; })();
  const L5 = { a: label('', pt(g5[0], 0.95, 1.15, 0)), b: label('', pt(g5[1], 0.95, 1.15, 0)), h: label('', pt(G5, XC + 0.55, -r5 - 0.75, 0.6), 'tq-f'), g: grab('↕ 拖把手夾緊', pt(sc, 1.2, 2.95, 0)) };
  drag(sc, { cursor: 'ns-resize', start: p => { D.off = p.y; D.s = Math.sqrt(s.open / 100); }, move: p => { s.open = Math.round(clamp(D.s + (p.y - D.off) / (2 * r5), 0, 1) ** 2 * 100); lab.sync(); } }, L5.g); zp.set(0);
  function build5() { const k = String(s.open); if (k === key5) return; key5 = k; const F = flow5(s.open / 100), o = Math.sqrt(s.open / 100), g = x => Math.exp(-(((x - XC) / 0.85) ** 2)), R = x => r5 * (1 - (1 - Math.max(o, 0.02)) * g(x)), c = x => -(r5 - R(x)), xs = xsOf(H0, H1, 70); f5.F = F; f5.o = o; swapG(f5, mesh(tubeWall(xs, R, 0.16, c), '#454c56', { parent: G5, cut: true }));
    const q = fluidG(xs, R, c), p = q.attributes.position, a = new Float32Array(p.count * 3), t = new THREE.Color(), pr = x => x < XC ? lerp(HOSE.p0, F.up, (x - H0) / (XC - H0)) : lerp(F.dn, 0, (x - XC) / (H1 - XC)), sm = x => { const w = clamp((x - XC + 0.35) / 0.7, 0, 1); return lerp(pr(Math.min(x, XC - 1e-6)), pr(Math.max(x, XC)), w); }; for (let i = 0; i < p.count; i++) { ramp(sm(p.getX(i)) / 3.2e5, t); t.toArray(a, i * 3); } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (f5.m) { f5.m.geometry.dispose(); f5.m.removeFromParent(); } f5.m = new THREE.Mesh(q, M5[0]); const u = new THREE.Mesh(q, M5[1]); f5.m.raycast = u.raycast = () => {}; f5.m.add(u); G5.add(f5.m);
    const B = [H0, -2.4, -1.7, -1.3, -1.0, -0.75, -0.45, -0.2, 0.1, 0.5, 1.2, H1]; f5.ids = B.slice(1).map((x, i) => { const m = (B[i] + x) / 2; N5.path('s' + i, [[B[i], c(B[i])], [x, c(x)]], R(m), { off: 0.75, S: Math.PI * Math.max(R(m), 0.06) ** 2 }); return 's' + i; }); N5.fill(f5.ids);
    if (f5.j) { f5.j.geometry.dispose(); f5.j.removeFromParent(); f5.j = null; } if (F.Q > 1e-6) { const f = F.Q / HOSE.Q0; f5.j = wet(jetG(jetPts(H1 - 0.05, 0, -1.95, 0.75 + 2.2 * f, 1), 0.12 + 0.3 * f), G5); } }
  function tick5(dt) { build5(); const F = f5.F, q = F.Q / HOSE.Q0 * 2.2, W = F.dp * F.Q; sc.position.y = r5 + 0.16 - 2 * r5 * (1 - Math.max(f5.o, 0.02)); scr.rotation.y = -sc.position.y * 9; if (dt && q) N5.step(dt, Object.fromEntries(f5.ids.map((id, i) => [id, [q, f5.ids[i + 1] || null, null]])), [['s0', q]]); N5.draw();
    g5[0].set(F.up / 1000 + (HOSE.p0 - F.up) / 1000 * 0.48, 0.2); g5[1].set(F.dn / 1000 * 0.55, 0.2); const k = W / 38.5; glow.scale.setScalar(1.4 + 1.6 * k); glow.material.opacity = clamp(k, 0, 1) * 0.85; glow.position.set(XC + 0.1, -(r5 - r5 * Math.max(f5.o, 0.02)), 0.3); L5.a.set(`前面 <b>${fmt((F.up + (HOSE.p0 - F.up) * 0.48) / 1000)} kPa</b>`); L5.b.set(`後面 <b>${fmt(F.dn * 0.55 / 1000)} kPa</b>`); L5.h.set(`變成熱 <b>${fmt(W)} W</b>`); lab.put('pz-q5', `${fmt(F.Q * 6e4, 1)} L/min`); lab.put('pz-h5', `${fmt(W)} W`); return dt > 0 && q > 0; }

  // ==================== 共用 ====================
  const all = [G1, G2, G3, G4, G5], tk = [tick1, tick2, tick3, tick4, tick5];
  function shot(k) { const n = lab.stage.clientWidth < 620; return [{ c: [0.4, 0.1, 0], w: n ? 12.4 : 12.6, h: 8.6, dir: [0.18, 0.2, 1] }, { c: [0, n ? 1 : 0.5, 0], w: n ? 12 : 11.8, h: n ? 13 : 11.4, dir: [0.16, 0.12, 1] }, { c: [0, -0.4, 0], w: 13.6, h: 6.6, dir: [0.16, 0.22, 1] }, { c: [-0.4, 0.6, 0], w: 12.6, h: 10.4, dir: [0.18, 0.18, 1] }, { c: [0.4, 0.2, 0], w: 13.4, h: 7.4, dir: [0.16, 0.2, 1] }][k]; }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const scale = document.createElement('div'); scale.className = 'hy-scale'; scale.innerHTML = `<span>壓力 0</span><i style="background:${rampCss}"></i><span><b></b></span>`; lab.stage.appendChild(scale);
  const bp = bar.querySelector('.eg-play'), syncBar = () => { bp.hidden = lab.step === 1; bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  function enter(k) { all.forEach((g, i) => { g.visible = i === k; }); lab.setCut(HALF); const B = (id, f, sh) => lab.bind(id, () => s[f], sh, v => { s[f] = v; });
    if (k === 0) { B('pz-dep', 'dep', v => `${fmt(v, 2)} m`); lab.bindSeg('pz-tk', () => s.tank, v => { s.tank = v; }); floor(0.3, 13, -3.72); hints([L1.g]); } if (k === 1) { B('pz-x', 'x1', v => `${fmt(v)} mm`); lab.bindSeg('pz-r', () => s.ratio, v => { s.ratio = v; }); B('pz-w', 'W', v => `${fmt(v)} kg`); floor(0, 13, -4.42); hints([L2.g]); }
    if (k === 2) { B('pz-d', 'd', v => `${fmt(v)}%（${fmt(PIPE.D * v / 100)} mm）`); B('pz-q', 'Q', v => `${fmt(v)} L/min`); floor(0, 14, -3.1); hints([]); } if (k === 3) { B('pz-ld', 'load', v => `${fmt(v, 1)} kg`); B('pz-q4', 'q4', v => `${fmt(v)} L/min`); floor(0, 11.5, -4.35); hints([]); } if (k === 4) { B('pz-op', 'open', v => `${fmt(v)}%`); floor(0.4, 13.6, -3.1); hints([L5.g]); }
    scale.style.display = k === 0 || k === 2 ? 'none' : ''; scale.querySelector('b').textContent = { 1: '14 bar', 3: '4 kPa', 4: '320 kPa' }[k] || ''; syncBar(); }
  const track = tracker(lab, [
    { ok: () => [s.dep >= 1.17, s.tank === 'slim'], now: () => `深度 ${fmt(s.dep, 2)} m，壓力 ${bo(`${fmt(RHO * G * s.dep / 1000, 1)} kPa`)}。` },
    { ok: () => [s.ratio === '10' && s.x1 >= 76, s.ratio === '2'], now: () => `手的力是重物重量的 ${bo(`1/${s.ratio}`)}，小活塞走的距離是大活塞的 ${bo(`${s.ratio} 倍`)}。` },
    { ok: () => [s.d <= 53, s.Q >= 57], now: () => `細段的截面積是粗段的 ${fmt((s.d / 100) ** 2 * 100)}%，流速是 ${bo(`${fmt((100 / s.d) ** 2, 1)} 倍`)}。` },
    { ok: () => [s.load >= 7.5, s.q4 >= 57], now: () => `水柱高出 ${bo(`${fmt(s.load / LIFT.A / RHO * 100)} cm`)}，活塞${st4.dump ? '正在放水下降' : s.q4 ? `每秒上升 ${fmt(s.q4 / 6e4 / LIFT.A * 100, 1)} cm` : '停住'}。` },
    { ok: () => [s.open >= 11 && s.open <= 20, s.open <= 4], now: () => { const F = flow5(s.open / 100); return `壓力降 ${fmt(F.dp / 1000)} kPa × 流量 ${fmt(F.Q * 6e4, 1)} L/min = ${bo(`${fmt(F.dp * F.Q)} W`)}。`; } },
  ], () => lab.step);
  let last = '', busy = 0; function tick(dt) { track(); const k = lab.step, mv = tk[k](s.play ? dt : 0), sig = JSON.stringify(s) + st4.u.toFixed(3); if (sig !== last) { last = sig; busy = 40; } if (mv) busy = 40; return busy-- > 0; }
  trim(scene, 0.3); lab.start(); window.PRES_LAB = { s, lab, tick, st4, flow5 };   // 測試用
}
