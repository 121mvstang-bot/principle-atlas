// 原理圖鑑｜力矩與傳動比（第 3 層理論頁，#torque、data-goto="torque:步驟"）
// 1 力臂與力矩（扳手）→ 2 齒數比 → 3 扭矩與轉速的交換（砝碼）→ 4 多級減速。曳引機整串減速用真車模型，在曳引機 3.2
// 單位：1 場景單位 = 0.1 m。齒輪：gear-geo.js（漸開線，即時產生）；其他零件：part-geo.js。
import * as THREE from 'three';
import { createLab, firstVisit, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1490';
import { NOW, bo, pt as P, take, todo, tracker, why } from './explain.js?v=1490';
import * as G from './part-geo.js?v=1490';
import { gearParts, pair, meshPhase, radii } from './gear-geo.js?v=1490';
import { contactShadow } from './mach-light.js?v=1490';

const TAU = Math.PI * 2, D = Math.PI / 180, M = 0.1, G9 = 9.81;
const C = { force: '#e8590c', arm: '#1971c2', in: '#f2a33a', out: '#5b8def', mid: '#4dab8c', steel: '#c9d1da', dark: '#8b96a3', board: '#eef1f5', bolt: '#dfe4ea', load: '#59616c', cast: '#59616c' };
// ---------- 狀態 ----------
const s = { F: 200, L: 0.25, ang: 90, z1: 15, z2: 45, rpm: 10, play: true, load: 30, eta: 98, zb: 45, zd: 45, ghost: '0' };
const NEED = 60;                                                       // 示範螺栓開始轉動的力矩 N·m（示例值）

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  torque: A('https://openstax.org/books/university-physics-volume-1/pages/10-6-torque', 'OpenStax University Physics Vol. 1，10.6 Torque') + '（Moebs、Ling、Sanny，2016）',
  power: A('https://openstax.org/books/university-physics-volume-1/pages/10-8-work-and-power-for-rotational-motion', 'OpenStax University Physics Vol. 1，10.8 Work and Power for Rotational Motion'),
  gear: A('https://fab.cba.mit.edu/classes/865.18/mechanisms/gears/nasa-gearing.pdf', 'Coy、Townsend、Zaretsky，Gearing，NASA RP-1152，1985') + '（漸開線齒形；正齒輪效率 97–99.5%）',
};

// ---------- 說明欄 ----------
const bars = (rows, cols) => `<div class="tq-bars" style="--n:${cols.length}"><div class="tq-r tq-hd"><span></span>${cols.map(c => `<b>${c}</b>`).join('')}</div>${rows.map(([id, l]) => `<div class="tq-r" data-k="${id}"><span>${l}</span>${cols.map((_, i) => `<div class="tq-c"><i id="${id}${i}"></i><em id="${id}${i}v"></em></div>`).join('')}</div>`).join('')}</div>`;
const STEPS = [
  { s: '力臂', t: '力臂與力矩', src: [SRC.torque],
    html: () => `${take('力矩等於力乘上力臂。力臂加長或施力加大，螺栓都更容易轉動。')}
      <p>力加在${P('grip', '握把', C.force)}上，力矩（torque）使${P('bolt', '螺栓', C.bolt)}轉動。力臂（lever arm）是轉軸到施力線的垂直距離，也就是${P('armL', '藍色線段', C.arm)}。這顆螺栓需要 60 N·m（示例值）。</p>
      ${todo([{ do: '握點拉到 30 cm', see: '力矩從 50 升到 60 N·m，螺栓開始轉動。' }, { do: '夾角拉到 30°', see: '力臂剩 15 cm，力矩減半，螺栓停住。' }, { do: '施力拉到 400 N', see: '力臂沒有改變，力加倍，力矩回到 60 N·m。' }])}<p id="tq-say" class="ex-now" aria-live="polite"></p>
      ${box(ctl('tq-l', '握點到螺栓的距離', 0.08, 0.5, 0.01) + ctl('tq-f', '施力', 20, 400, 5) + ctl('tq-a', '施力方向與扳手的夾角', 0, 90, 1))}
      ${res([['tq-m', '力矩'], ['tq-r', '力臂']])}
      ${why('斜著施力為什麼比較沒有效果', `<p>一個斜向的力可以分成兩部分。垂直於扳手的部分使它轉動，沿著扳手的部分只是在拉扯，沒有轉動效果。力完全對準螺栓中心時，力臂是 0，施力再大也沒有力矩。</p>`)}`,
    adv: { has: '進階：公式、符號表、作功', html: () => `<div class="fx"><span class="main">τ = F · d = F · L · sin φ</span></div>${gloss([['τ', '力矩（torque，N·m）：使物體轉動的效果。'], ['F', '施力（force，N）。'], ['d', '力臂（lever arm，m）：轉軸到力作用線的垂直距離。'], ['L', '握點到轉軸的距離（m）。'], ['φ', '施力方向與扳手的夾角（°）。']])}<p class="small">作功 = 力矩 × 轉角（弧度）= 力 × 手走過的弧長，所以長扳手省力但不省功。向量形式為 τ = r × F。軸上的力矩習慣叫扭矩，英文同樣是 torque。</p>` } },
  { s: '齒數比', t: '齒數比', src: [SRC.gear],
    html: () => `${take('兩顆嚙合的齒輪，轉過的齒數一定相同，所以齒數多的轉得慢。')}
      <p>${P('g1', '左齒輪', C.in)}有 15 齒，${P('g2', '右齒輪', C.out)}有 45 齒。左輪轉 3 圈，走過 45 個齒，右輪剛好轉 1 圈。圈數的比例叫傳動比（gear ratio）。</p>
      ${todo([{ do: '左齒輪轉速拉到 40 rpm，等它轉滿 3 圈', see: '右齒輪轉 1 圈，方向相反。' }, { do: '右齒輪齒數拉到 60', see: '傳動比變成 4，右齒輪更慢。' }, { do: '右齒輪齒數拉到 12', see: '傳動比 0.80，右齒輪比左齒輪快，叫增速。' }])}<p id="tq-say" class="ex-now" aria-live="polite"></p>
      ${box(ctl('tq-z1', '左齒輪齒數', 12, 30, 1) + ctl('tq-z2', '右齒輪齒數', 12, 60, 1) + ctl('tq-n', '左齒輪轉速', 0, 40, 1))}
      ${res([['tq-i', '傳動比'], ['tq-turn', '轉過的圈數']])}
      ${why('齒數多的齒輪為什麼一定比較大', `<p>兩顆齒輪的齒要一樣大，才能順利嚙合。每個齒占的圓周長度相同，齒數加倍，圓周和直徑也跟著加倍。接觸點上兩輪的齒往同一方向移動，所以轉向相反。</p>`)}`,
    adv: { has: '進階：公式、符號表、漸開線齒形', html: () => `<div class="fx"><span class="main">i = n₁ ÷ n₂ = z₂ ÷ z₁</span></div>${gloss([['i', '傳動比（gear ratio）：輸入轉速 ÷ 輸出轉速。大於 1 是減速。'], ['z', '齒數（number of teeth）。'], ['n', '轉速（rotational speed，rpm）。'], ['m', '模數（module，mm）：節圓直徑 ÷ 齒數，決定齒的大小。']])}<p class="small">齒形是漸開線（involute），壓力角 20°。接觸點沿一條固定直線移動，傳動比因此時時相同；齒數少於 17 的齒輪加了正轉位（profile shift），避免齒根被切掉。</p>` } },
  { s: '交換', t: '扭矩與轉速的交換', src: [SRC.power, SRC.gear],
    html: () => `${take('減速時扭矩放大，轉速以相同的比例下降，功率不會增加。')}
      <p>兩顆齒輪在接觸點互推，兩側的力一樣大。${P('ga2', '右齒輪', C.out)}的半徑是${P('ga1', '左齒輪', C.in)}的 3 倍，<a href="#torque" data-goto="torque:0">力臂</a>也是 3 倍，所以軸上的扭矩變成 3 倍。${P('w1', '左邊 10 kg', C.load)}就能平衡${P('w2', '右邊 30 kg', C.load)}。</p>
      ${todo([{ do: '右齒輪齒數拉到 60', see: '扭矩變成 4 倍，左邊只要 7.7 kg。' }, { do: '右側重物拉到 60 kg', see: '左邊也要加倍，變成 15.3 kg。' }, { do: '嚙合效率拉到 90%', see: '摩擦消耗一成，左邊要 16.7 kg，右軸的功率比左軸少。' }])}<p id="tq-say" class="ex-now" aria-live="polite"></p>
      ${box(ctl('tq-z2', '右齒輪齒數', 12, 60, 1) + ctl('tq-w', '右側重物', 10, 60, 1) + ctl('tq-e', '嚙合效率', 90, 100, 0.5))}
      ${bars([['bT', '扭矩'], ['bN', '轉速'], ['bP', '功率']], ['左軸', '右軸'])}
      ${why('省力為什麼要多走距離', `<p>右輪轉得慢，繩子收得也慢。左邊下降 21 cm，右邊只上升 7 cm。力變成 3 倍，距離變成三分之一，兩邊做的<a href="#energy" data-goto="energy:0">功</a>相同。<a href="#energy" data-goto="energy:2">功率</a>是扭矩乘上轉速，所以也不會變多。</p>`)}`,
    adv: { has: '進階：公式、符號表、效率範圍', html: () => `<div class="fx"><span class="main">T₂ = T₁ · i · η　　P = T · ω</span></div>${gloss([['T', '扭矩（torque，N·m）：軸上的力矩。'], ['P', '功率（power，W）。'], ['ω', '角速度（angular velocity，rad/s）：轉速 × 2π ÷ 60。'], ['η', '效率（efficiency）：輸出功率 ÷ 輸入功率。']])}<p class="small">正齒輪在額定功率下的效率約 97–99.5%；負載很輕時，攪油與軸承的損失占比變大，效率會更低。兩側捲筒半徑都是 5 cm。</p>` } },
  { s: '多級', t: '多級減速', src: [SRC.gear],
    html: () => `${take('大的傳動比拆成兩級，每級相乘，齒輪可以小很多。')}
      <p>${P('m1', '輸入齒輪', C.in)}先帶動${P('m2', '第一級大齒輪', C.mid)}。它和${P('m3', '第二級小齒輪', C.in)}固定在同一根中間軸上，轉速相同，再帶動${P('m4', '輸出齒輪', C.out)}。每級減 3 倍，3 × 3 = 9。</p>
      ${todo([{ do: '「單級做到同樣傳動比」切到「顯示」', see: '只用一對齒輪，大齒輪要 135 齒，直徑 1.35 m。' }, { do: '第二級大齒輪齒數拉到 60', see: '傳動比變成 3 × 4 = 12，單級的齒輪要 180 齒。' }])}<p id="tq-say" class="ex-now" aria-live="polite"></p>
      ${box(ctl('tq-zb', '第一級大齒輪齒數', 15, 60, 1) + ctl('tq-zd', '第二級大齒輪齒數', 15, 60, 1) + seg('tq-g', '單級做到同樣傳動比', [['0', '隱藏'], ['1', '顯示']]))}
      ${bars([['bT', '扭矩'], ['bN', '轉速'], ['bP', '功率']], ['輸入軸', '中間軸', '輸出軸'])}
      ${why('級數為什麼不能一直增加', `<p>每一級都有摩擦損失。每級效率 98%，兩級剩 96%，四級剩 92%，零件也變多。轉向每經過一級就反一次，兩級以後輸出軸和輸入軸的方向相同。</p>`)}`,
    adv: { has: '進階：公式、效率累乘', html: () => `<div class="fx"><span class="main">i = i₁ · i₂ · …　　η = η₁ · η₂ · …</span></div><p class="small">效率也是相乘：每級 98%，四級約 92%。所以級數夠用就好；圖中每級以 98% 計（估計值）。左邊兩個小齒輪都是 15 齒。</p>` } },
];

let lab; const $c = document.getElementById('tqcanvas');
if ($c) firstVisit('torque', init);

function init() {
  lab = createLab({ view: 'torque', canvas: 'tqcanvas', info: 'tqinfo', eyebrow: '理論 · 力學', title: '力矩與傳動比', concept: 'torque', steps: STEPS, enter, tick,
    parts: { grip: () => [grip, knob], bolt: () => [bolt], armL: () => [armL], g1: () => [g1.spin], g2: () => [g2.spin], ga1: () => [g1.spin], ga2: () => [g2.spin], w1: () => [wt[0].w], w2: () => [wt[1].w], m1: () => [g1.spin], m2: () => [g2b.spin], m3: () => [g3.spin], m4: () => [g4.spin] },
    shot: k => [{ c: [2, -0.1, 0], w: 9.6, h: 6.6 }, { c: [center().x, -0.25, 0], w: center().w + 0.6, h: center().h + 1.9 }, { c: [center().x, (center().h / 2 - 7.6) / 2, 0], w: center().w, h: center().h / 2 + 7.6 + (lab.stage.clientWidth < 620 ? 1 : 0) }, { c: [shot4().c[0], -0.35, shot4().c[2]], w: shot4().w + 0.4, h: shot4().h + 1.2, dir: [0.35, 0.3, 1] }][k] });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene) => { const g = new THREE.Group(); p.add(g); return g; };
  const cylZ = (r, l, n = 28) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2);

  // ---------- 固定的展示板（1–4 步共用；螺栓的位置就是左齒輪的軸） ----------
  // 鋁型材框＋霧面白板，板上細線每格 10 cm；大小改變時重建
  const stand = grp(), shade = contactShadow(stand, { w: 1, d: 1, opacity: 0.8 }), boardM = lab.mat('#e4e8ed').clone(); boardM.metalness = 0; boardM.roughness = 0.92; boardM.envMapIntensity = 0.55; let sk = '', sg = null;
  function setStand(x0, x1, y0, y1, z = -0.75) { x0 = Math.floor(x0 * 2) / 2; x1 = Math.ceil(x1 * 2) / 2; y0 = Math.floor(y0 * 2) / 2; y1 = Math.ceil(y1 * 2) / 2; const k = [x0, x1, y0, y1].join(); if (k === sk) return; sk = k; if (sg) { sg.removeFromParent(); sg.traverse(o => o.geometry && o.geometry.dispose()); } sg = grp(stand); sg.position.z = z;
    const b = G.gridBoard(x0, x1, y0, y1); mesh(b.panel, '#e4e8ed', { parent: sg }).material = boardM; mesh(b.grid, '#b9c4d0', { parent: sg, line: false }).castShadow = false; mesh(b.frame, '#c3ccd6', { parent: sg }); mesh(b.cast, C.cast, { parent: sg }); mesh(b.steel, C.steel, { parent: sg, line: false });
    shade.position.set((x0 + x1) / 2, y0 - 0.44, z + 0.2); shade.scale.set((x1 - x0) * 1.15, 5, 1); }

  // ---------- 箭頭 ----------
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, dir, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), dir); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.05; }; return g; }
  // 繞軸的弧形箭頭（力矩、轉向）：a0 起始角、span 角度（正 = 逆時針）、w 粗細
  function arc(color, parent) { const g = grp(parent), cap = mesh(new THREE.SphereGeometry(1, 14, 10), color, { parent: g }); let t = null, h = null, key = '';
    g.set = (R, a0, span, w) => { const k = [R, a0, span, w].map(x => x.toFixed(2)).join(); if (k === key) return; key = k; for (const m of [t, h]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.children[0].geometry.dispose(); }
      const pts = Array.from({ length: 33 }, (_, i) => { const a = a0 + span * i / 32; return V(Math.cos(a) * R, Math.sin(a) * R); }), e = a0 + span, sg = Math.sign(span);
      t = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, w, 10), color, { parent: g }); h = mesh(new THREE.ConeGeometry(w * 2.6, w * 5.5, 18).translate(0, w * 2.2, 0), color, { parent: g }); cap.scale.setScalar(w); cap.position.copy(pts[0]);
      h.position.copy(pts[32]); h.rotation.z = e + (sg > 0 ? 0 : Math.PI); }; return g; }

  // ---------- 1 扳手 ----------
  const W = grp(), rot = grp(W); let wa = 0, back = 0;
  const bolt = grp(W); mesh(G.merge(G.alongZ(G.bolt(0.41)).rotateZ(Math.PI / 6).translate(0, 0, -0.21), G.alongZ(G.rod(0.2, -0.6, -0.2))), C.bolt, { parent: bolt }); mesh(G.alongZ(G.rod(0.05, 0.13, 0.15, 0.004, { n: 16 })).translate(0.2, 0, 0), C.force, { parent: bolt, line: false });
  mesh(G.merge(G.alongZ(G.turned([[0, 0], [1.15, 0], [1.15, 0.1], [0.95, 0.16, -0.02], [0, 0.16]], 0.02, { n: 64 })).translate(0, 0, -0.67)), C.cast, { parent: W }); mesh(G.alongZ(G.polar(G.capScrew(0.07), 6, 0.97)).translate(0, 0, -0.53), C.steel, { parent: W, line: false });   // 螺栓座
  { // 開口扳手：鍛造頭部＋凹下的工字柄，末端有吊孔
    const k = [], R = 0.86, a = 0.24, o = 0.355, arcTo = (r, t0, t1, n) => { for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; k.push(new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * r)); } }; for (let i = 0; i <= 12; i++) { const t = -Math.PI / 2 + Math.PI * i / 12; k.push(new THREE.Vector2(5.45 + Math.cos(t) * 0.27, Math.sin(t) * 0.27)); }
    k.push(new THREE.Vector2(1.35, 0.17), new THREE.Vector2(1.0, 0.24)); arcTo(R, 0.42, Math.PI - Math.asin(o / R), 18); k.push(new THREE.Vector2(-0.1, o), new THREE.Vector2(0.18, o), new THREE.Vector2(0.4, 0.12), new THREE.Vector2(0.4, -0.12), new THREE.Vector2(0.18, -o), new THREE.Vector2(-0.1, -o)); arcTo(R, Math.PI + Math.asin(o / R), TAU - 0.42, 18); k.push(new THREE.Vector2(1.0, -0.24), new THREE.Vector2(1.35, -0.17)); void a;
    const rec = G.poly([[1.5, -0.085], [4.95, -0.13], [4.95, 0.13], [1.5, 0.085]], 0.08), eye = G.circle(0.12, 5.45, 0, 24); mesh(G.merge(G.slab(new THREE.Shape(k), -0.19, 0.05, { b: 0.045, seg: 3, holes: [rec, eye] }), G.slab(G.poly([[1.45, -0.11], [5.0, -0.15], [5.0, 0.15], [1.45, 0.11]], 0.05), -0.12, -0.02, { b: 0 })), C.steel, { parent: rot }); }
  const tick0 = grp(W); for (let i = 1; i <= 5; i++) { mesh(new THREE.BoxGeometry(0.035, i === 5 ? 0.4 : 0.26, 0.03), C.dark, { parent: tick0, line: false }).position.set(i, -1.15, -0.55); label(`${i * 10} cm`, tickAt(i), 'tq-tick' + (i % 2 ? '' : ' tq-tick2')); }
  function tickAt(i) { const o = new THREE.Object3D(); o.position.set(i - 0.3, -1.42, -0.55); tick0.add(o); return o; }
  const grip = mesh(G.turned([[0, -0.52], [0.24, -0.52], [0.3, -0.44, -0.04], ...[-3, -2, -1, 0, 1, 2, 3].flatMap(i => [[0.3, i * 0.12 - 0.05, 0], [0.265, i * 0.12 - 0.03, 0], [0.265, i * 0.12 + 0.03, 0], [0.3, i * 0.12 + 0.05, 0]]), [0.3, 0.44, -0.04], [0.24, 0.52], [0, 0.52]], 0.03, { n: 36 }), C.force, { parent: rot }), fA = arrow(C.force, rot, 0.09), knob = mesh(new THREE.SphereGeometry(0.2, 20, 14), C.force, { parent: rot });
  const armL = mesh(new THREE.BoxGeometry(1, 0.09, 0.05).translate(0.5, 0, 0), C.arm, { parent: rot }), line = grp(rot), dash = Array.from({ length: 22 }, () => mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), C.force, { parent: line, line: false })), sq = mesh(new THREE.BoxGeometry(0.2, 0.2, 0.03), C.arm, { parent: rot, op: 0.35 });
  const mArc = arc(C.in, W); mArc.position.z = 0.35;
  const pt = (par, x = 0, y = 0, z = 0) => { const p = new THREE.Object3D(); p.position.set(x, y, z); par.add(p); return p; };
  const armMid = pt(rot), L1 = { F: label('', pt(knob, 0.3, 0.12), 'tq-f'), d: label('', armMid, 'tq-a'), M: label('', pt(W, -1.9, 1.5, 0.3)) };
  const FS = 1 / 130;                                                   // 箭頭長度：130 N = 1 單位
  const fDir = () => { const a = s.ang * D; return V(Math.cos(a), Math.sin(a)); };
  function pose1() { const P = V(s.L * 10, 0, 0.12), d = fDir(), arm = s.L * 10 * Math.sin(s.ang * D), len = 0.5 + s.F * FS, tip = P.clone().addScaledVector(d, len);
    grip.position.copy(P).setZ(0); fA.set(P, d, len); knob.position.copy(tip); const foot = V(-d.y, d.x).multiplyScalar(-arm);   // 轉軸到作用線的垂足
    const z = 0.3; armL.position.set(0, 0, z); armL.rotation.z = Math.atan2(foot.y, foot.x); armL.scale.x = Math.max(0.001, arm); armL.visible = arm > 0.03; armMid.position.set(foot.x * 0.5 + 0.1, foot.y * 0.5 - 0.42, z);
    sq.visible = s.ang < 88 && arm > 0.5; sq.position.set(foot.x, foot.y, z).addScaledVector(d, 0.11).addScaledVector(foot.clone().normalize(), -0.11); sq.rotation.z = s.ang * D;
    const u0 = foot.clone().sub(P).dot(d) - 0.4, n = dash.length; line.rotation.z = s.ang * D; line.position.set(P.x, P.y, z - 0.05); dash.forEach((m, i) => { m.position.x = u0 + i * 0.28; m.visible = s.ang < 88 && m.position.x < 0.2; });
    const T = Math.round(s.F * s.L * Math.sin(s.ang * D) * 100) / 100; mArc.visible = T > 1; if (T > 1) mArc.set(1.15, 100 * D, Math.min(250, 40 + T * 1.1) * D, 0.05 + Math.min(200, T) * 0.0007);
    L1.F.set(`施力 <b>${fmt(s.F)} N</b>`); L1.d.set(`力臂 <b>${fmt(arm * 10, 0)} cm</b>`); L1.d.on = arm > 0.5; L1.M.set(`力矩 <b>${fmt(T)} N·m</b>`);
    put({ 'tq-m': `${fmt(T)} N·m`, 'tq-r': `${fmt(arm * 10, 1)} cm`, 'tq-say': T >= NEED ? `目前 ${fmt(T)} N·m，達到 ${NEED} N·m，<b>螺栓轉動</b>。` : `目前 ${fmt(T)} N·m，還差 ${fmt(NEED - T)} N·m，<b>螺栓不動</b>。` }); return T; }
  const inRot = p => rot.worldToLocal(p.clone());
  lab.drag(grip, { move: p => { s.L = clamp(Math.round(inRot(p).x * 10) / 100, 0.08, 0.5); lab.sync(); } });
  lab.drag(knob, { move: p => { const q = inRot(p).sub(V(s.L * 10, 0)); s.F = clamp(Math.round((Math.hypot(q.x, q.y) - 0.5) / FS / 5) * 5, 20, 400); s.ang = clamp(Math.round(Math.atan2(q.y, q.x) / D), 0, 90); lab.sync(); } });

  // ---------- 齒輪 ----------
  const pinG = grp();
  // 齒輪軸：鎖在板上的法蘭座、階級軸、墊圈與扣環；zb 板面在齒輪座標的 z
  const pinOf = (g, zb) => { const q = grp(g), L = 0.62; mesh(G.alongZ(G.merge(G.shaft([[0.27, -0.36 - zb], [0.195, 0.36 + L - 0.2], [0.15, 0.12]], { x: zb }), G.tube(0.19, 0.34, 0.335, 0.375, 0.01, { n: 32 }), G.at(G.snapRing(0.195, 0, 0.035), 0.385))), C.steel, { parent: q }); mesh(G.alongZ(G.turned([[0.2, zb], [0.5, zb], [0.5, zb + 0.08], [0.34, zb + 0.13, -0.03], [0.34, Math.min(-0.4, zb + 0.2)], [0.2, Math.min(-0.4, zb + 0.2)]], 0.012, { n: 40 })), C.cast, { parent: q }); mesh(G.alongZ(G.polar(G.at(G.capScrew(0.05), zb + 0.08), 5, 0.42)), C.steel, { parent: q, line: false }); return q; };
  function gear(color, zpos, w = 0.5) { const g = grp(pinG), spin = grp(g); g.position.z = zpos; let ms = []; const mark = mesh(G.alongZ(G.rod(0.08, 0, 0.05, 0.01, { n: 18 })), '#f4f6f8', { parent: spin, line: false });
    g.spin = spin; g.build = z => { if (g.z === z) return; g.z = z; ms.forEach(m => { m.removeFromParent(); m.geometry.dispose(); m.children[0]?.geometry.dispose(); }); ms = [mesh(G.spurGear(M, z, w, { bore: 0.2 }), color, { parent: spin })]; const { rf, ra } = radii(M, z); g.ra = ra; mark.position.set(rf - 0.115, 0, w / 2 - 0.02); };
    g.pin = pinOf(g, -0.55 - zpos); return g; }
  const g1 = gear(C.in, 0), g2 = gear(C.out, 0), g3 = gear(C.in, 0.62), g4 = gear(C.out, 0.62), g2b = gear(C.mid, 0);   // g2b：第 4 步的第一級大齒輪（中間軸）
  let th = 0; const turns = { a: 0 };
  const P12 = () => pair(M, s.z1, s.z2), center = () => { const p = pair(M, s.z1, s.z2), l = radii(M, s.z1).ra, r = p.a + radii(M, s.z2).ra, w = r + l + 1.8; return { x: (r - l) / 2, w: Math.max(w, 6), h: Math.max(2 * radii(M, s.z2).ra + 1.8, 5) }; };
  init.center = center;
  // 齒數把手：齒輪外緣的橘球，往外拉齒數增加
  const kz = [0, 1].map(i => { const k = grp(pinG); mesh(new THREE.SphereGeometry(0.17, 28, 20), C.force, { parent: k }); const e = arrow(C.force, k, 0.045), f = arrow(C.force, k, 0.045); e.set(V(0, 0), V(0, 1), 0.5); f.set(V(0, 0), V(0, -1), 0.5); k.userData.i = i; return k; });
  const setZ = (i, r) => { if (i) s.z2 = clamp(Math.round((r - 0.35) * 2 / M - 2), 12, 60); else s.z1 = clamp(Math.round((r - 0.35) * 2 / M - 2), 12, 30); lab.sync(); };
  kz.forEach((k, i) => lab.drag(k, { move: p => setZ(i, Math.abs(p.y)), end: () => lab.frame(), cursor: 'ns-resize' }));
  // 用手轉齒輪：拖曳點繞軸心的角度變化
  const spinDrag = (g, ratio) => { let a = 0; lab.drag(g.spin, { start: p => { a = Math.atan2(p.y - g.position.y, p.x - g.position.x); }, move: p => { const b = Math.atan2(p.y - g.position.y, p.x - g.position.x), d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; a = b; advance(d * ratio()); } }); };
  spinDrag(g1, () => 1); spinDrag(g2, () => -s.z2 / s.z1); spinDrag(g2b, () => -s.zb / 15); spinDrag(g3, () => -s.zb / 15); spinDrag(g4, () => s.zb * s.zd / 225);
  const wayMax = 34; let dirn = 1;
  function advance(d) { if (lab.step === 2) { th = clamp(th + d, 0, wayMax / 10 * 2); } else th += d; turns.a += d; }
  const L2 = { a: label('', g1), b: label('', g2) };

  // ---------- 3 捲筒與砝碼 ----------
  const X3 = grp(), RD = 0.5, drum = [C.in, C.out].map(c => { const g = grp(X3), p = [[0.2, -0.32], [RD + 0.15, -0.32], [RD + 0.15, -0.25]]; for (let i = 0; i < 7; i++) p.push([RD, -0.225 + i * 0.065, 0], [RD - 0.025, -0.193 + i * 0.065, 0]); p.push([RD, 0.23, 0], [RD + 0.15, 0.25], [RD + 0.15, 0.32], [RD - 0.08, 0.32], [RD - 0.14, 0.24, -0.02], [0.32, 0.24], [0.28, 0.36], [0.2, 0.36]);   // 有繩槽的捲筒
    mesh(G.alongZ(G.turned(p, 0.012, { n: 64 })), c, { parent: g }); mesh(G.alongZ(G.merge(G.rod(0.195, -0.4, 0.44), G.at(G.nut(0.2, 0.2), 0.36))), C.steel, { parent: g }); mesh(G.alongZ(G.polar(G.at(G.capScrew(0.045), 0.24), 5, 0.36)), C.steel, { parent: g, line: false }); mesh(G.alongZ(G.mark(RD + 0.15, 0.255, 0.315, 1, 0.12)), '#f4f6f8', { parent: g, line: false }); g.position.z = 0.75; return g; });
  const wt = [0, 1].map(i => { const g = grp(X3); g.cord = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 12).translate(0, -0.5, 0), '#6b5a43', { parent: g, line: false }); g.w = grp(g); { const b = grp(g.w); mesh(G.alongY(G.turned([[0, -1.12], [0.5, -1.12], [0.56, -1.04, 0], [0.56, -0.3, 0], [0.5, -0.2, 0], [0.36, -0.2], [0.32, -0.24, -0.02], [0.16, -0.24], [0.13, -0.16], [0, -0.16]], 0.025, { n: 48 })), C.load, { parent: b }); mesh(G.alongY(G.tube(0.55, 0.575, -0.78, -0.56, 0.01, { n: 48 })), '#8b96a3', { parent: b, line: false }); mesh(G.merge(new THREE.TorusGeometry(0.1, 0.034, 12, 28).translate(0, -0.04, 0), G.alongY(G.nut(0.16, 0)).translate(0, -0.2, 0)), C.steel, { parent: b }); } g.lab = label('', g.w, 'tq-w'); g.at = new THREE.Object3D(); g.w.add(g.at); g.lab.at = g.at;
    g.trail = mesh(new THREE.BoxGeometry(0.09, 1, 0.04).translate(0, -0.5, 0), i ? C.out : C.in, { parent: X3, line: false }); g.tl = label('', g.trail, 'tq-t'); g.ta = new THREE.Object3D(); X3.add(g.ta); g.tl.at = g.ta; return g; });
  const TF = [arrow(C.force, X3, 0.06), arrow(C.force, X3, 0.06)], arms = [0, 1].map(i => mesh(new THREE.BoxGeometry(1, 0.08, 0.05).translate(0.5, 0, 0), C.arm, { parent: X3 }));
  wt.forEach((g, i) => { let y = 0; lab.drag(g.w, { start: p => { y = p.y; }, move: p => { const d = p.y - y; y = p.y; advance(i ? d / RD * s.z2 / s.z1 : -d / RD); }, cursor: 'ns-resize' }); });

  // ---------- 4 單級等效大齒輪（外框） ----------
  const ghost = grp(); let ghostZ = 0; const ghostL = label('', ghost, 'tq-t');
  const shot4 = () => { const p1 = pair(M, 15, s.zb), p2 = pair(M, 15, s.zd), l = -1, r = p1.a + p2.a + radii(M, s.zd).ra; if (s.ghost === '1') { const R = M * s.zb * s.zd / 15 / 2; return { c: [(-1 + 0.75 + 2 * R) / 2, 0, 0], w: 2 * R + 3, h: 2 * R + 1.6 }; } return { c: [(l + r) / 2, 0, 0.2], w: r - l + 1.6, h: 2 * Math.max(radii(M, s.zd).ra, radii(M, s.zb).ra) + 1.8 }; };
  init.shot4 = shot4;
  function setGhost() { ghost.visible = s.ghost === '1'; if (!ghost.visible) return; const z = Math.round(s.zb * s.zd / 15); if (z === ghostZ) return; ghostZ = z; ghost.children.slice().forEach(m => { m.removeFromParent(); if (m.geometry) m.geometry.dispose(); });
    const p = pair(M, 15, z), ps = gearParts(M, z, 0.16); ps.hub.dispose(); if (ps.web) ps.web.dispose(); mesh(ps.rim, C.dark, { parent: ghost, op: 0.4 }); ghost.position.set(p.a, 0, -0.32); ghost.userData.phase = meshPhase(z); const o = new THREE.Object3D(); o.position.set(-M * z * 0.18, M * z * 0.32, 0); ghost.add(o); ghostL.at = o; ghostL.set(`單級：需要 <b>${z} 齒</b>，直徑 ${fmt(z * M / 10, 2)} m`); }
  const L4 = [g1, g2b, g3, g4].map(g => { g.top = pt(g, -0.25, 1, 0.3); return label('', g.top); });

  // ---------- 讀值 ----------
  function put(o) { for (const k in o) lab.put(k, o[k]); }
  function setBars(id, v, f) { const mx = Math.max(...v); v.forEach((x, i) => { const b = lab.q(id + i); if (!b) return; b.style.width = Math.max(1, x / mx * 100) + '%'; lab.put(id + i + 'v', f(x)); }); }
  function poseGears() { const k = lab.step, i = s.z2 / s.z1;
    if (k === 1 || k === 2) { g1.build(s.z1); g2.build(s.z2); const p = P12(); g2.position.x = p.a; g1.spin.rotation.z = th; g2.spin.rotation.z = -th / i + meshPhase(s.z2);
      if (k === 1) { kz[0].position.set(0, g1.ra + 0.35, 0.1); kz[1].position.set(p.a, g2.ra + 0.35, 0.1); const t1 = Math.abs(turns.a) / TAU; L2.a.set(`<b>${s.z1} 齒</b> · ${fmt(t1, 1)} 圈`); L2.b.set(`<b>${s.z2} 齒</b> · ${fmt(t1 / i, 1)} 圈`);
        put({ 'tq-i': fmt(i, 2), 'tq-turn': `${fmt(t1, 1)} : ${fmt(t1 / i, 1)}`, 'tq-say': i > 1.005 ? `左輪轉 1 圈走過 ${s.z1} 齒，右輪也走 ${s.z1} 齒，等於 ${fmt(1 / i, 2)} 圈：<b>減速</b>。` : i < 0.995 ? `左齒輪轉 1 圈，右齒輪轉 ${fmt(1 / i, 2)} 圈：<b>增速</b>。` : '兩輪齒數相同，轉速相同，只改變轉向。' }); }
      else pose3(p, i); }
    if (k === 3) { g1.build(15); g2b.build(s.zb); g3.build(15); g4.build(s.zd); const a = pair(M, 15, s.zb), b = pair(M, 15, s.zd), ib = s.zb / 15, id = s.zd / 15; g2b.position.x = a.a; g3.position.x = a.a; g4.position.x = a.a + b.a; const t2 = -th / ib;
      g1.spin.rotation.z = th; g2b.spin.rotation.z = t2 + meshPhase(s.zb); g3.spin.rotation.z = t2; g4.spin.rotation.z = -t2 / id + meshPhase(s.zd); setGhost(); if (ghost.visible) ghost.rotation.z = -th / (ib * id) + ghost.userData.phase;
      [15, s.zb, 15, s.zd].forEach((z, j) => { L4[j].set(`<b>${z} 齒</b>`); const g = [g1, g2b, g3, g4][j]; g.top.position.y = j === 2 ? -g.ra - 0.2 : g.ra + 0.45; }); const it = ib * id, T = 10, n = 100, e = 0.98, dia = Math.max(s.zb, s.zd) * M / 10;
      put({ 'tq-it': fmt(it, 2), 'tq-dia': `${fmt(dia, 2)} m`, 'tq-say': `${fmt(ib, 2)} × ${fmt(id, 2)} = ${fmt(it, 2)}。只用一對齒輪做到 ${fmt(it, 2)}，大齒輪直徑要 ${fmt(it * 1.5 / 10, 2)} m，是現在的 ${fmt(it * 0.15 / dia, 1)} 倍。` });
      setBars('bT', [T, T * ib * e, T * it * e * e], v => fmt(v, 1) + ' N·m'); setBars('bN', [n, n / ib, n / it], v => fmt(v, 1) + ' rpm'); setBars('bP', [1, e, e * e].map(x => x * T * n * TAU / 60), v => fmt(v, 0) + ' W'); } }
  function pose3(p, i) { const e = s.eta / 100, F2 = s.load * G9, F1 = F2 / i / e, m1 = F1 / G9, r = RD / 10, y0 = [-1.5 - 0, -5.6], z = 0.75, xs = [-RD, p.a - RD];
    drum[0].position.x = 0; drum[1].position.x = p.a; drum[0].rotation.z = th; drum[1].rotation.z = -th / i;
    // 左邊下降 th × 捲筒半徑，右邊上升 1/i
    const d1 = th * RD, d2 = th * RD / i, top = [-1.3, -4.6], y = [top[0] - d1, top[1] + d2]; void y0;
    wt.forEach((g, j) => { const mass = j ? s.load : m1, k = Math.cbrt(mass / 30); g.position.set(xs[j], 0, z); g.w.position.y = y[j]; g.w.children[0].scale.setScalar(k); g.cord.scale.y = -y[j]; g.at.position.set(j ? 0.62 * k + 0.02 : 0.62 * k, -0.62 * k, 0.2); g.lab.set(`<b>${fmt(mass, 1)} kg</b>`);
      const d = j ? d2 : d1; g.trail.position.set(xs[j] - 0.85, top[j], z); g.trail.scale.y = j ? -Math.max(0.01, d) : Math.max(0.01, d); g.ta.position.set(xs[j] - 2.0, top[j] + (j ? d / 2 : -d / 2) , z); g.tl.set(`${j ? '上升' : '下降'} <b>${fmt(d * 10, 0)} cm</b>`); g.tl.on = d > 0.05; });
    const T1 = F1 * r, T2 = F2 * r, zf = 1.15, c = V(p.r1, 0, zf); arms[0].position.set(0, 0, zf); arms[0].scale.x = p.r1; arms[1].position.set(p.a, 0, zf); arms[1].rotation.z = Math.PI; arms[1].scale.x = p.r2;
    const Ft = 0.45 + Math.min(1.3, T1 / (s.z1 * M / 20) / 300); TF[0].set(c.clone().add(V(0.12, 0, 0.12)), V(0, 1), Ft); TF[1].set(c.clone().add(V(-0.12, 0, 0.12)), V(0, -1), Ft);
    const n1 = 60, n2 = n1 / i; put({ 'tq-wi': `${fmt(m1, 1)} kg`, 'tq-way': `${fmt(i, 2)} : 1`, 'tq-say': `右輪力臂是左輪的 ${fmt(i, 2)} 倍，${fmt(m1, 1)} kg 就能拉起 ${fmt(s.load)} kg；要讓右邊上升 10 cm，左邊得下降 ${fmt(i * 10, 0)} cm。` });
    setBars('bT', [T1, T2], v => fmt(v, 1) + ' N·m'); setBars('bN', [n1, n2], v => fmt(v, 1) + ' rpm'); setBars('bP', [T1 * n1 * TAU / 60, T2 * n2 * TAU / 60], v => fmt(v, 0) + ' W'); }

  // ---------- 切換小步 ----------
  function enter(k) { if (kk0 !== k) { kk0 = k; Object.assign(s, { F: 200, L: 0.25, ang: 90, z1: 15, z2: 45, rpm: 10, load: 30, eta: 98, zb: 45, zd: 45, ghost: '0' }); } W.visible = k === 0; pinG.visible = g1.visible = k > 0; g2.visible = k === 1 || k === 2; g2b.visible = g3.visible = g4.visible = k === 3; X3.visible = k === 2; kz.forEach(x => { x.visible = k === 1; }); L2.a.on = L2.b.on = k === 1; ghost.visible = false; L4.forEach(l => { l.on = k === 3; }); wa = 0;
    if (k === 2) { s.z1 = 15; s.z2 = Math.max(s.z2, 12); th = 0; dirn = 1; } if (k === 1) { turns.a = 0; }
    const N = x => fmt(x), un = u => x => `${fmt(x)}${u}`, re = f => v => { f(v); };
    lab.bind('tq-l', () => s.L, x => `${fmt(x * 100)} cm`, v => { s.L = v; }); lab.bind('tq-f', () => s.F, un(' N'), v => { s.F = v; }); lab.bind('tq-a', () => s.ang, un('°'), v => { s.ang = v; });
    const refit = v => { lab.frame(); return v; };
    lab.bind('tq-z1', () => s.z1, un(' 齒'), re(v => { s.z1 = v; refit(); })); lab.bind('tq-z2', () => s.z2, un(' 齒'), re(v => { s.z2 = v; refit(); })); lab.bind('tq-n', () => s.rpm, un(' rpm'), v => { s.rpm = v; s.play = true; syncBar(); });
    lab.bind('tq-w', () => s.load, un(' kg'), v => { s.load = v; }); lab.bind('tq-e', () => s.eta, x => fmt(x, 1) + '%', v => { s.eta = v; });
    lab.bind('tq-zb', () => s.zb, un(' 齒'), v => { s.zb = v; refit(); }); lab.bind('tq-zd', () => s.zd, un(' 齒'), v => { s.zd = v; refit(); }); lab.bindSeg('tq-g', () => s.ghost, v => { s.ghost = v; refit(); });

    layout(); syncBar(); }
  function layout() { if (lab.step === 0) setStand(-2.6, 6.4, -2.6, 2.3); else if (lab.step === 1 || lab.step === 2) { const c = center(); setStand(c.x - c.w / 2 - 0.1, c.x + c.w / 2 + 0.1, lab.step === 2 ? -6.6 : -c.h / 2 - 0.2, 1.2); } else if (lab.step === 3) { const c = shot4(); setStand(c.c[0] - c.w / 2, c.c[0] + c.w / 2, -c.h / 2, 1.2); } }

  // ---------- 舞台工具列 ----------
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制');
  bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);

  const bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); };
  if (lab.reduce) s.play = false; syncBar(); bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());

  // ---------- 每幀 ----------
  let key = '', kk0 = -1;
  const track = tracker(lab, [
    { ok: m => { const T = s.F * s.L * Math.sin(s.ang * D); if (s.ang > 60 && T >= NEED - 0.1) m.a = 1; if (m.a && s.ang <= 32) m.b = 1; return [m.a, m.b, m.b && s.F >= 390]; } },
    { ok: m => { if (Math.abs(turns.a) >= 3 * TAU) m.a = 1; if (s.z2 >= 58) m.b = 1; return [m.a, m.b, s.z2 <= 13]; } },
    { ok: () => [s.z2 >= 58, s.load >= 58, s.eta <= 91] },
    { ok: () => [s.ghost === '1', s.zd >= 58] } ], () => lab.step);
  function tick(dt) { track(); const k = lab.step, hold = !!lab.dragging, mv = s.play && !hold;
    if (k === 0) { const T = pose1(), y = Math.min(1, T / NEED) * 0.035;
      if (T >= NEED && mv) { if (back > 0) back -= dt; else { wa += dt * (0.12 + Math.min(1.2, (T - NEED) / 90)); if (wa > 60 * D) { wa = 0; back = 0.5; } } }   // 轉 60° 後換下一個六角面
      rot.rotation.z = wa + y; bolt.rotation.z = wa; mArc.rotation.z = 0; }
    else { if (mv && k === 2) { th += dirn * dt * 1.6; if (th > wayMax / 5) { th = wayMax / 5; dirn = -1; } if (th < 0) { th = 0; dirn = 1; } } else if (mv) { const d = dt * (k === 1 ? s.rpm : 14) / 60 * TAU; advance(d); } poseGears(); }
    const kk = [k, s.F, s.L, s.ang, s.z1, s.z2, s.zb, s.zd, s.ghost, s.load, s.eta, th, wa].join(); if (kk !== key) { key = kk; layout(); return true; } return false; }
  lab.start();
  window.TORQUE_LAB = { s, lab, tick, turns };   // 測試用
}
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function center() { return init.center(); }
function shot4() { return init.shot4(); }
