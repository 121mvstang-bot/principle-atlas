// 原理圖鑑｜力矩與傳動比（第 3 層理論頁，#torque、data-goto="torque:步驟"）
// 1 力臂與力矩（扳手）→ 2 齒數比 → 3 扭矩與轉速的交換（砝碼）→ 4 多級減速 → 5 曳引機 1 檔（CAD 傳動系）
// 單位：1 場景單位 = 0.1 m。齒輪：gear-geo.js（漸開線，即時產生）；第 5 步用曳引機頁的 CAD 齒輪（tr-cad.js），齒數比讀 tr-trb.js、tractor-drive.js。
import * as THREE from 'three';
import { createLab, firstVisit, fmt, ctl, box, res, seg, gloss, term } from './lab-kit.js?v=1340';
import { gearParts, pair, meshPhase, radii } from './gear-geo.js?v=1340';
import { contactShadow } from './mach-light.js?v=1340';
import { TEETH, RANGE, MAIN, SEL, GEAR_I, SLV } from './tr-trb.js?v=1340';
import { BEVEL, FINAL, DIFF_X, AX_X, AX_Y, Y0, YC, DROP } from './tractor-drive.js?v=1340';
import { loadDrivetrain } from './tr-cad.js?v=1340';

const TAU = Math.PI * 2, D = Math.PI / 180, M = 0.1, G9 = 9.81;
const C = { force: '#e8590c', arm: '#1971c2', in: '#f2a33a', out: '#5b8def', mid: '#4dab8c', steel: '#c9d1da', dark: '#8b96a3', board: '#eef1f5', bolt: '#aeb8c4', load: '#6b7785', rubber: '#5c6570' };
// ---------- 狀態 ----------
const s = { F: 200, L: 0.25, ang: 90, z1: 15, z2: 45, rpm: 10, play: true, load: 30, eta: 98, zb: 45, zd: 45, ghost: '0', gear: '1', eng: 1500 };
const NEED = 60;                                                       // 示範螺栓開始轉動的力矩 N·m（示例值）
const VEH = { eta: 0.85, r: 0.66, mu: 0.7, share: 0.65, m: 1420 };     // 與曳引機頁相同（tractor-lab.js 的 VEH）
const ENG = { Tmax: 108, nT: 1500, rated: 2200, kW: 22.4 }, Tr = ENG.kW * 1000 / (ENG.rated * TAU / 60);
const Tfull = n => ENG.Tmax - (ENG.Tmax - Tr) * ((n - ENG.nT) / (ENG.rated - ENG.nT)) ** 2;   // 全負載扭矩（同曳引機頁）

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  torque: A('https://openstax.org/books/university-physics-volume-1/pages/10-6-torque', 'OpenStax University Physics Vol. 1，10.6 Torque') + '（Moebs、Ling、Sanny，2016）',
  power: A('https://openstax.org/books/university-physics-volume-1/pages/10-8-work-and-power-for-rotational-motion', 'OpenStax University Physics Vol. 1，10.8 Work and Power for Rotational Motion'),
  gear: A('https://fab.cba.mit.edu/classes/865.18/mechanisms/gears/nasa-gearing.pdf', 'Coy、Townsend、Zaretsky，Gearing，NASA RP-1152，1985') + '（漸開線齒形；正齒輪效率 97–99.5%）',
  eng: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '（312R：108 N·m @ 1,500 rpm、1,420 kg）',
};
const go = (k, t) => `<a href="#machinery" data-goto="machinery:${k}">${t}</a>`;

// ---------- 說明欄 ----------
const bars = (rows, cols) => `<div class="tq-bars" style="--n:${cols.length}"><div class="tq-r tq-hd"><span></span>${cols.map(c => `<b>${c}</b>`).join('')}</div>${rows.map(([id, l]) => `<div class="tq-r" data-k="${id}"><span>${l}</span>${cols.map((_, i) => `<div class="tq-c"><i id="${id}${i}"></i><em id="${id}${i}v"></em></div>`).join('')}</div>`).join('')}</div>`;
const STEPS = [
  { s: '力臂', t: '力臂與力矩', prob: '螺栓鎖得很緊，手的力氣有限。', src: [SRC.torque],
    html: () => `<p class="lead">力矩（torque）是力讓物體轉動的效果，由兩件事決定：${term('tq-f', '施力')}的大小，以及<b>力臂</b>（lever arm）——轉軸到力作用線的垂直距離。</p>
      ${box(ctl('tq-l', '握點到螺栓的距離', 0.08, 0.5, 0.01) + ctl('tq-f', '施力', 20, 400, 5) + ctl('tq-a', '施力方向與扳手的夾角', 0, 90, 1))}
      ${res([['tq-m', '力矩'], ['tq-r', '力臂']])}
      <p id="tq-say"></p>
      <ul class="simple"><li>這顆螺栓的力矩要超過 ${NEED} N·m 才會轉（示例值）。</li><li>方向對準轉軸時力臂是 0，再大的力也轉不動。</li><li>握點移到兩倍遠，需要的力減半，但手要走兩倍的路。</li></ul>`,
    adv: { has: '進階：公式、符號表、作功', html: () => `<div class="fx"><span class="main">τ = F · d = F · L · sin φ</span></div>${gloss([['τ', '力矩（torque，N·m）：使物體轉動的效果。'], ['F', '施力（force，N）。'], ['d', '力臂（lever arm，m）：轉軸到力作用線的垂直距離。'], ['L', '握點到轉軸的距離（m）。'], ['φ', '施力方向與扳手的夾角（°）。']])}<p class="small">作功 = 力矩 × 轉角（弧度）= 力 × 手走過的弧長，所以長扳手省力但不省功。向量形式為 τ = r × F。</p>` } },
  { s: '齒數比', t: '齒數比', prob: '引擎轉得快，輪子要轉得慢。', src: [SRC.gear],
    html: () => `<p class="lead">兩個齒輪的齒一個對一個通過嚙合點，同一段時間內轉過的<b>齒數相同</b>，所以齒數多的轉得慢。</p>
      ${box(ctl('tq-z1', '左齒輪齒數', 12, 30, 1) + ctl('tq-z2', '右齒輪齒數', 12, 60, 1) + ctl('tq-n', '左齒輪轉速', 0, 40, 1))}
      ${res([['tq-i', '傳動比'], ['tq-turn', '轉過的圈數']])}
      <p id="tq-say"></p>
      <ul class="simple"><li>外嚙合的兩個齒輪轉向相反。</li><li>兩輪的齒大小必須相同（同模數）才能咬合，所以齒數多的輪子一定比較大。</li></ul>`,
    adv: { has: '進階：公式、符號表、漸開線齒形', html: () => `<div class="fx"><span class="main">i = n₁ ÷ n₂ = z₂ ÷ z₁</span></div>${gloss([['i', '傳動比（gear ratio）：輸入轉速 ÷ 輸出轉速。大於 1 是減速。'], ['z', '齒數（number of teeth）。'], ['n', '轉速（rotational speed，rpm）。'], ['m', '模數（module，mm）：節圓直徑 ÷ 齒數，決定齒的大小。']])}<p class="small">齒形是漸開線（involute），壓力角 20°。接觸點沿一條固定直線移動，傳動比因此時時相同；齒數少於 17 的齒輪加了正轉位（profile shift），避免齒根被切掉。</p>` } },
  { s: '交換', t: '扭矩與轉速的交換', prob: '引擎扭矩不夠，拉不動重物。', src: [SRC.power, SRC.gear],
    html: () => `<p class="lead">嚙合點上，兩輪受到<b>大小相同、方向相反</b>的力。大齒輪的力臂較長，得到的扭矩就較大；代價是轉得較慢。</p>
      ${box(ctl('tq-z2', '右齒輪齒數', 12, 60, 1) + ctl('tq-w', '右側重物', 10, 60, 1) + ctl('tq-e', '嚙合效率', 90, 100, 0.5))}
      ${res([['tq-wi', '左側需要的重物'], ['tq-way', '左邊下降：右邊上升']])}
      ${bars([['bT', '扭矩'], ['bN', '轉速'], ['bP', '功率']], ['左軸', '右軸'])}
      <p id="tq-say"></p>
      <ul class="simple"><li>齒輪放大的是扭矩，不是功率。</li><li>損失的功率變成齒面摩擦熱；效率 100% 時兩軸功率相等。</li></ul>`,
    adv: { has: '進階：公式、符號表、效率範圍', html: () => `<div class="fx"><span class="main">T₂ = T₁ · i · η　　P = T · ω</span></div>${gloss([['T', '扭矩（torque，N·m）：軸上的力矩。'], ['P', '功率（power，W）。'], ['ω', '角速度（angular velocity，rad/s）：轉速 × 2π ÷ 60。'], ['η', '效率（efficiency）：輸出功率 ÷ 輸入功率。']])}<p class="small">正齒輪在額定功率下的效率約 97–99.5%；負載很輕時，攪油與軸承的損失占比變大，效率會更低。兩側捲筒半徑都是 5 cm。</p>` } },
  { s: '多級', t: '多級減速', prob: '一對齒輪減速太多，大齒輪會大到裝不下。', src: [SRC.gear],
    html: () => `<p class="lead">一對齒輪的減速有限：傳動比越大，大齒輪越大。把幾對齒輪串起來，總傳動比是<b>各級相乘</b>，尺寸只是相加。</p>
      ${box(ctl('tq-zb', '第一級大齒輪齒數', 15, 60, 1) + ctl('tq-zd', '第二級大齒輪齒數', 15, 60, 1) + seg('tq-g', '單級做到同樣傳動比', [['0', '隱藏'], ['1', '顯示']]))}
      ${res([['tq-it', '總傳動比'], ['tq-dia', '最大齒輪直徑']])}
      ${bars([['bT', '扭矩'], ['bN', '轉速'], ['bP', '功率']], ['輸入軸', '中間軸', '輸出軸'])}
      <p id="tq-say"></p>
      <ul class="simple"><li>中間軸上的兩個齒輪鎖在一起，轉速相同。</li><li>兩級之後，輸出軸的轉向又和輸入軸相同。</li></ul>`,
    adv: { has: '進階：公式、效率累乘', html: () => `<div class="fx"><span class="main">i = i₁ · i₂ · …　　η = η₁ · η₂ · …</span></div><p class="small">效率也是相乘：每級 98%，四級約 92%。所以級數夠用就好；圖中每級以 98% 計（估計值）。左邊兩個小齒輪都是 15 齒。</p>` } },
  { s: '曳引機', t: '曳引機 1 檔', prob: '108 N·m 的引擎，要拉得動田裡的犁。', src: [SRC.eng, '齒數、總效率 0.85、附著係數 0.7、後軸荷重 65%、輪胎半徑 0.66 m 為教學模型的推測與估計值，與曳引機頁相同'],
    html: () => `<p class="lead">Fiat 311R 教具從引擎到後輪經過<b>四級減速</b>。引擎只有 ${ENG.Tmax} N·m，1 檔到後輪軸放大成約 1.7 萬 N·m（估計值）。</p>
      ${box(seg('tq-gr', '檔位', ['1', '2', '3', '4', '5', '6'].map(g => [g, g])) + ctl('tq-en', '引擎轉速', 750, 2200, 10))}
      ${res([['tq-tw', '後輪軸扭矩（兩輪合計，估計值）'], ['tq-nw', '車速']])}
      ${bars([['bT', '扭矩'], ['bN', '轉速']], ['引擎', '副軸', '主軸', '差速器', '後輪'])}
      <p id="tq-say"></p>
      <ul class="simple"><li>後輪半徑也是力臂：同樣的輪軸扭矩，輪子越大，推地的力越小。</li><li>各級的構造：${go(7, '3.2 變速箱')}、${go(8, '3.3 差速器')}、${go(9, '3.4 最終減速')}。</li></ul>`,
    adv: { has: '進階：各級齒數、抓地上限的算法', html: () => `<table class="steps tq-tab"><tr><th>級</th><th>齒數（推測）</th><th>傳動比</th></tr><tr><td>副變速</td><td id="ta0"></td><td id="ta0r"></td></tr><tr><td>主變速</td><td id="ta1"></td><td id="ta1r"></td></tr><tr><td>錐齒輪</td><td>12 → 48</td><td>${fmt(BEVEL, 2)}</td></tr><tr><td>最終減速</td><td>9 → 54</td><td>${fmt(FINAL, 2)}</td></tr><tr><td><b>合計</b></td><td></td><td id="tar"></td></tr></table><p class="small">推力 = 輪軸扭矩 ÷ 輪胎半徑；扭矩已乘總效率 0.85（估計值），圖中分攤到四級。抓地上限 = 附著係數 0.7 × 後軸荷重（車重 1,420 kg 的 65%，估計值）× g ≈ 6.3 kN。</p>` } },
];

let lab; const $c = document.getElementById('tqcanvas');
if ($c) firstVisit('torque', init);

function init() {
  lab = createLab({ view: 'torque', canvas: 'tqcanvas', info: 'tqinfo', eyebrow: '理論 · 力學', title: '力矩與傳動比', concept: 'torque', steps: STEPS, enter, tick,
    shot: k => [{ c: [2, 0.2, 0], w: 9.6, h: 6.6 }, { c: [center().x, 0, 0], w: center().w, h: center().h }, { c: [center().x, (center().h / 2 - 6.4) / 2, 0], w: center().w, h: center().h / 2 + 6.4 + (lab.stage.clientWidth < 620 ? 1 : 0) }, { c: shot4().c, w: shot4().w, h: shot4().h, dir: [0.35, 0.3, 1] }, { c: [0.7, -2, 0], w: lab && lab.stage.clientWidth < 620 ? 17.4 : 15.4, h: 9.6, dir: [-0.22, 0.24, 1] }][k] });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene) => { const g = new THREE.Group(); p.add(g); return g; };
  const cylZ = (r, l, n = 28) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2);

  // ---------- 固定的展示板（1–4 步共用；螺栓的位置就是左齒輪的軸） ----------
  const stand = grp(), panel = mesh(new THREE.BoxGeometry(1, 1, 0.3), C.board, { parent: stand }), feet = [-1, 1].map(k => mesh(new THREE.BoxGeometry(0.4, 0.3, 2.4), C.dark, { parent: stand })), shade = contactShadow(stand, { w: 1, d: 1, opacity: 0.8 });
  function setStand(x0, x1, y0, y1, z = -0.75) { panel.scale.set(x1 - x0, y1 - y0, 1); panel.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); feet.forEach((f, i) => f.position.set(i ? x1 - 0.8 : x0 + 0.8, y0 - 0.15, z)); shade.position.set((x0 + x1) / 2, y0 - 0.29, z + 0.4); shade.scale.set((x1 - x0) * 1.15, 5, 1); }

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
  const hex = r => { const h = new THREE.Shape(); for (let i = 0; i < 6; i++) h[i ? 'lineTo' : 'moveTo'](Math.cos(i * TAU / 6) * r, Math.sin(i * TAU / 6) * r); h.closePath(); return h; };
  const bolt = mesh(new THREE.ExtrudeGeometry(hex(0.34), { depth: 0.62, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.5), C.bolt, { parent: W });
  mesh(cylZ(0.62, 0.1), C.steel, { parent: W }).position.z = -0.55;
  { // 開口扳手：頭部＋柄
    const k = new THREE.Shape(), hw = 0.17, R = 0.78, a = Math.asin(hw / R); k.moveTo(5.5, -hw); k.absarc(5.5, 0, hw, -Math.PI / 2, Math.PI / 2, false); k.lineTo(Math.cos(a) * R, hw);
    const o = 0.32, oa = Math.PI - Math.asin(o / R); k.absarc(0, 0, R, a, oa, false); k.lineTo(-0.1, o); k.lineTo(0.2, o); k.lineTo(0.385, 0); k.lineTo(0.2, -o); k.lineTo(-0.1, -o); k.absarc(0, 0, R, -oa, -a, false); k.closePath();
    mesh(new THREE.ExtrudeGeometry(k, { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, -0.18), C.steel, { parent: rot }); }
  const tick0 = grp(W); for (let i = 1; i <= 5; i++) { mesh(new THREE.BoxGeometry(0.035, i === 5 ? 0.4 : 0.26, 0.03), C.dark, { parent: tick0, line: false }).position.set(i, -1.15, -0.55); label(`${i * 10} cm`, tickAt(i), 'tq-tick' + (i % 2 ? '' : ' tq-tick2')); }
  function tickAt(i) { const o = new THREE.Object3D(); o.position.set(i - 0.3, -1.42, -0.55); tick0.add(o); return o; }
  const grip = mesh(new THREE.CapsuleGeometry(0.27, 0.46, 6, 18).rotateZ(Math.PI / 2), C.force, { parent: rot }), fA = arrow(C.force, rot, 0.09), knob = mesh(new THREE.SphereGeometry(0.2, 20, 14), C.force, { parent: rot });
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
    const T = s.F * s.L * Math.sin(s.ang * D); mArc.visible = T > 1; if (T > 1) mArc.set(1.15, 100 * D, Math.min(250, 40 + T * 1.1) * D, 0.05 + Math.min(200, T) * 0.0007);
    L1.F.set(`施力 <b>${fmt(s.F)} N</b>`); L1.d.set(`力臂 <b>${fmt(arm * 10, 0)} cm</b>`); L1.d.on = arm > 0.5; L1.M.set(`力矩 <b>${fmt(T)} N·m</b>`);
    put({ 'tq-m': `${fmt(T)} N·m`, 'tq-r': `${fmt(arm * 10, 1)} cm`, 'tq-say': T >= NEED ? `目前 ${fmt(T)} N·m，超過 ${NEED} N·m，<b>螺栓轉動</b>。` : `目前 ${fmt(T)} N·m，還差 ${fmt(NEED - T)} N·m，<b>螺栓不動</b>。` }); return T; }
  const inRot = p => rot.worldToLocal(p.clone());
  lab.drag(grip, { move: p => { s.L = clamp(Math.round(inRot(p).x * 10) / 100, 0.08, 0.5); lab.sync(); } });
  lab.drag(knob, { move: p => { const q = inRot(p).sub(V(s.L * 10, 0)); s.F = clamp(Math.round((Math.hypot(q.x, q.y) - 0.5) / FS / 5) * 5, 20, 400); s.ang = clamp(Math.round(Math.atan2(q.y, q.x) / D), 0, 90); lab.sync(); } });

  // ---------- 齒輪 ----------
  const pinG = grp();
  function gear(color, zpos, w = 0.5) { const g = grp(pinG), spin = grp(g); g.position.z = zpos; let ms = []; const mark = mesh(cylZ(0.09, 0.06, 16), '#ffffff', { parent: spin });
    g.spin = spin; g.build = z => { if (g.z === z) return; g.z = z; ms.forEach(m => { m.removeFromParent(); m.geometry.dispose(); m.children[0]?.geometry.dispose(); }); const p = gearParts(M, z, w); ms = [mesh(p.rim, color, { parent: spin }), mesh(p.hub, color, { parent: spin })]; if (p.web) ms.push(mesh(p.web, color, { parent: spin })); const { rf, ra } = radii(M, z); g.ra = ra; mark.position.set(rf - 0.13, 0, w / 2); };
    g.pin = mesh(cylZ(0.18, 1.5), C.steel, { parent: g }); g.pin.position.z = -0.05; return g; }
  const g1 = gear(C.in, 0), g2 = gear(C.out, 0), g3 = gear(C.in, 0.62), g4 = gear(C.out, 0.62), g2b = gear(C.mid, 0);   // g2b：第 4 步的第一級大齒輪（中間軸）
  g4.pin.scale.z = 1.6; g4.pin.position.z = -0.45;
  let th = 0; const turns = { a: 0 };
  const P12 = () => pair(M, s.z1, s.z2), center = () => { const p = pair(M, s.z1, s.z2), l = radii(M, s.z1).ra, r = p.a + radii(M, s.z2).ra, w = r + l + 1.8; return { x: (r - l) / 2, w: Math.max(w, 6), h: Math.max(2 * radii(M, s.z2).ra + 1.8, 5) }; };
  init.center = center;
  // 齒數把手：齒輪外緣的橘球，往外拉齒數增加
  const kz = [0, 1].map(i => { const k = grp(pinG); mesh(new THREE.SphereGeometry(0.17, 20, 14), C.force, { parent: k }); const e = arrow(C.force, k, 0.045), f = arrow(C.force, k, 0.045); e.set(V(0, 0), V(0, 1), 0.5); f.set(V(0, 0), V(0, -1), 0.5); k.userData.i = i; return k; });
  const setZ = (i, r) => { if (i) s.z2 = clamp(Math.round((r - 0.35) * 2 / M - 2), 12, 60); else s.z1 = clamp(Math.round((r - 0.35) * 2 / M - 2), 12, 30); lab.sync(); };
  kz.forEach((k, i) => lab.drag(k, { move: p => setZ(i, Math.abs(p.y)), end: () => lab.frame(), cursor: 'ns-resize' }));
  // 用手轉齒輪：拖曳點繞軸心的角度變化
  const spinDrag = (g, ratio) => { let a = 0; lab.drag(g.spin, { start: p => { a = Math.atan2(p.y - g.position.y, p.x - g.position.x); }, move: p => { const b = Math.atan2(p.y - g.position.y, p.x - g.position.x), d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; a = b; advance(d * ratio()); } }); };
  spinDrag(g1, () => 1); spinDrag(g2, () => -s.z2 / s.z1); spinDrag(g2b, () => -s.zb / 15); spinDrag(g3, () => -s.zb / 15); spinDrag(g4, () => s.zb * s.zd / 225);
  const wayMax = 34; let dirn = 1;
  function advance(d) { if (lab.step === 2) { th = clamp(th + d, 0, wayMax / 10 * 2); } else th += d; turns.a += d; }
  const L2 = { a: label('', g1), b: label('', g2) };

  // ---------- 3 捲筒與砝碼 ----------
  const X3 = grp(), RD = 0.5, drum = [C.in, C.out].map(c => { const g = grp(X3); mesh(cylZ(RD, 0.5), c, { parent: g }); mesh(cylZ(RD + 0.12, 0.07), c, { parent: g }).position.z = 0.27; mesh(cylZ(RD + 0.12, 0.07), c, { parent: g }).position.z = -0.27; g.position.z = 0.75; return g; });
  const wt = [0, 1].map(i => { const g = grp(X3); g.cord = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8).translate(0, -0.5, 0), '#343c46', { parent: g, line: false }); g.w = grp(g); mesh(new THREE.CylinderGeometry(0.5, 0.56, 1, 32).translate(0, -0.62, 0), C.load, { parent: g.w }); mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20).translate(0, -0.06, 0), C.steel, { parent: g.w }); g.lab = label('', g.w, 'tq-w'); g.at = new THREE.Object3D(); g.w.add(g.at); g.lab.at = g.at;
    g.trail = mesh(new THREE.BoxGeometry(0.09, 1, 0.04).translate(0, -0.5, 0), i ? C.out : C.in, { parent: X3, line: false }); g.tl = label('', g.trail, 'tq-t'); g.ta = new THREE.Object3D(); X3.add(g.ta); g.tl.at = g.ta; return g; });
  const TF = [arrow(C.force, X3, 0.06), arrow(C.force, X3, 0.06)], arms = [0, 1].map(i => mesh(new THREE.BoxGeometry(1, 0.08, 0.05).translate(0.5, 0, 0), C.arm, { parent: X3 }));
  wt.forEach((g, i) => { let y = 0; lab.drag(g.w, { start: p => { y = p.y; }, move: p => { const d = p.y - y; y = p.y; advance(i ? d / RD * s.z2 / s.z1 : -d / RD); }, cursor: 'ns-resize' }); });

  // ---------- 4 單級等效大齒輪（外框） ----------
  const ghost = grp(); let ghostZ = 0; const ghostL = label('', ghost, 'tq-t');
  const shot4 = () => { const p1 = pair(M, 15, s.zb), p2 = pair(M, 15, s.zd), l = -1, r = p1.a + p2.a + radii(M, s.zd).ra; if (s.ghost === '1') { const R = M * s.zb * s.zd / 15 / 2; return { c: [(-1 + 0.75 + 2 * R) / 2, 0, 0], w: 2 * R + 3, h: 2 * R + 1.6 }; } return { c: [(l + r) / 2, 0, 0.2], w: r - l + 1.6, h: 2 * Math.max(radii(M, s.zd).ra, radii(M, s.zb).ra) + 1.8 }; };
  init.shot4 = shot4;
  function setGhost() { ghost.visible = s.ghost === '1'; if (!ghost.visible) return; const z = Math.round(s.zb * s.zd / 15); if (z === ghostZ) return; ghostZ = z; ghost.children.slice().forEach(m => { m.removeFromParent(); m.geometry.dispose(); });
    const p = pair(M, 15, z), ps = gearParts(M, z, 0.16); ps.hub.dispose(); if (ps.web) ps.web.dispose(); mesh(ps.rim, C.dark, { parent: ghost, op: 0.45 }); ghost.position.set(p.a, 0, -0.32); ghost.userData.phase = meshPhase(z); const o = new THREE.Object3D(); o.position.set(-M * z * 0.18, M * z * 0.32, 0); ghost.add(o); ghostL.at = o; ghostL.set(`單級：需要 <b>${z} 齒</b>，直徑 ${fmt(z * M / 10, 2)} m`); }
  const L4 = [g1, g2b, g3, g4].map(g => { g.top = pt(g, -0.25, 1, 0.3); return label('', g.top); });

  // ---------- 5 曳引機傳動系 ----------
  const T5 = grp(), K = 1.55; T5.visible = false; let tr = null; const msg = label('載入 CAD 齒輪…', V(0, 0, 0)); msg.on = false;
  const L5 = {};
  function buildTrain(cad) {
    const g = grp(T5); g.scale.setScalar(K); g.rotation.y = Math.PI; g.position.set(-9.75 * K, 2.75 * K, 0);   // 轉 180°：左後輪那一側朝向觀眾，引擎在左
    const at = (x, y, z) => { const o = grp(g); o.position.set(x, y, z); return o; }, put3 = (par, n, col) => { const m = mesh(cad.geometry(n), col, { parent: par }); m.userData.n = n; return m; };
    const inS = at(0, Y0, 0), cnt = at(0, YC, 0), main = at(0, Y0, 0), car = at(DIFF_X, AX_Y, 0), zf = -1.55, fp = at(DIFF_X, AX_Y + DROP, zf), bull = at(AX_X, AX_Y, zf), free = {}, gm = {};
    put3(inS, 'input_shaft', C.steel); put3(cnt, 'counter_shaft', C.steel); put3(main, 'main_shaft', C.steel); put3(inS, 'hub_sRg', C.dark); put3(main, 'hub_s1R', C.dark);
    for (const k of ['inH', 'inL', 'm1', 'm2', 'm3']) { free[k] = at(0, Y0, 0); gm[k] = put3(free[k], k, C.steel); } for (const k of ['cH', 'cL', 'c1', 'c2', 'c3']) gm[k] = put3(cnt, k, C.steel);
    const sl = { sRg: grp(inS), s23: grp(main), s1R: grp(main) }; put3(sl.sRg, 'sleeve_sRg', '#e9c46a'); put3(sl.s23, 'sync_sleeve', '#e9c46a'); put3(sl.s1R, 'sleeve_s1R', '#e9c46a'); const hub = grp(main); put3(hub, 'sync_hub', C.dark); hub.position.x = SLV.s23.x;
    gm.pinion = put3(main, 'pinion', C.mid); gm.crown = put3(car, 'crown', C.out); put3(car, 'diff_case', C.steel);
    gm.fp = put3(fp, 'fpL', C.out); gm.bull = put3(bull, 'bullL', '#7a6be0');
    // 引擎輸入：飛輪示意；半軸、輪軸縮短（示意）；後輪外框
    mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 48).rotateZ(Math.PI / 2), C.in, { parent: inS }).position.x = -5.75; mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 16).rotateZ(Math.PI / 2), C.steel, { parent: inS }).position.x = -6.3;
    mesh(cylZ(0.09, 1.5), C.steel, { parent: fp }).position.z = 0.75; mesh(cylZ(0.12, 0.9), C.steel, { parent: bull }).position.z = 0;
    const wheel = grp(bull); wheel.position.z = 0.55; mesh(new THREE.TorusGeometry(3.86, 0.42, 18, 72), C.rubber, { parent: wheel, op: 0.22 }); mesh(new THREE.TorusGeometry(3.42, 0.07, 10, 72), C.dark, { parent: wheel, op: 0.5 });
    const o = (x, y, z, par = g) => { const q = new THREE.Object3D(); q.position.set(x, y, z); par.add(q); return q; };
    L5.e = label('', o(-5.75, Y0 + 1.15, 0), 'tq-n'); L5.a = label('', o(-7.1, YC - 0.55, 0), 'tq-n'); L5.b = label('', o(-8.5, Y0 + 0.75, 0), 'tq-n'); L5.c = label('', o(DIFF_X, AX_Y + 1.0, 0), 'tq-n'); L5.d = label('', o(AX_X, AX_Y - 1.15, zf), 'tq-n');
    const gy = -4.29, push = arrow(C.force, g, 0.09); push.position.set(AX_X, AX_Y + gy, zf + 0.5); L5.f = label('', o(AX_X + 0.4, AX_Y + gy + 0.35, zf), 'tq-f');
    const rl = mesh(new THREE.BoxGeometry(0.09, 4.29, 0.05), C.arm, { parent: g }); rl.position.set(AX_X, AX_Y + gy / 2, zf + 0.05); L5.r = label('力臂 <b>0.66 m</b>', o(AX_X - 0.1, AX_Y + gy * 0.6, zf), 'tq-a');
    const road = mesh(new THREE.BoxGeometry(11.5, 0.1, 3), '#d7dbe0', { parent: g }); road.position.set(-10, AX_Y - 4.36, 0);
    tr = { cn: 0, mn: 0, inS, cnt, main, car, fp, bull, free, gm, sl, push, a: 0, gy, zf, off: { fp: 0, bull: 0 } };
    pose5(); lab.dirty();
  }
  // 齒輪轉角（引擎轉 a）：常嚙合的齒輪一直轉，只有被套筒鎖住的一對傳力
  function pose5() { if (!tr) return; const [r, m] = SEL[s.gear], cn = -tr.cn, mn = tr.mn; tr.inS.rotation.x = tr.a; tr.cnt.rotation.x = cn; tr.free.inL.rotation.x = -cn * RANGE.L; tr.free.inH.rotation.x = -cn * RANGE.H; for (const k of ['1', '2', '3']) tr.free['m' + k].rotation.x = -cn / MAIN[k];
    tr.main.rotation.x = mn; tr.car.rotation.z = mn / BEVEL; tr.fp.rotation.z = mn / BEVEL; tr.bull.rotation.z = -mn / BEVEL / FINAL;
    tr.sl.sRg.position.x = SLV.sRg.to[r]; tr.sl.s23.position.x = m === '1' ? SLV.s23.x : SLV.s23.to[m]; tr.sl.s1R.position.x = m === '1' ? SLV.s1R.to['1'] : SLV.s1R.x; }
  function step5(d) { if (!tr) return; tr.a += d; const [r, m] = SEL[s.gear]; const dc = d / RANGE[r]; tr.cn += dc; tr.mn += dc / MAIN[m]; pose5(); }
  const TOON = c => lab.mat(c), rT = v => fmt(v < 1000 ? v : Math.round(v / 10) * 10);
  function read5() { const [r, m] = SEL[s.gear], T = Tfull(s.eng), n = s.eng, e = VEH.eta ** 0.25, i = [1, RANGE[r], RANGE[r] * MAIN[m], RANGE[r] * MAIN[m] * BEVEL, GEAR_I[s.gear] * BEVEL * FINAL], Ts = i.map((x, k) => T * x * e ** k), ns = i.map(x => n / x);
    const Tw = Ts[4], nw = ns[4], F = Tw / VEH.r, Fm = VEH.mu * VEH.share * VEH.m * G9, slip = F > Fm, zt = { inL: TEETH.inL, inH: TEETH.inH, cL: TEETH.cL, cH: TEETH.cH };
    put({ 'tq-tw': `${fmt(Math.round(Tw / 10) * 10)} N·m`, 'tq-nw': `${fmt(nw * TAU / 60 * VEH.r * 3.6, 1)} km/h`, ta0: `${zt['in' + r]} → ${zt['c' + r]}`, ta0r: fmt(RANGE[r], 2), ta1: `${TEETH['c' + m]} → ${TEETH['m' + m]}`, ta1r: fmt(MAIN[m], 2), tar: `<b>${fmt(i[4], 1)}</b>`,
      'tq-say': `引擎轉 ${fmt(i[4], 1)} 圈，後輪轉 1 圈。輪胎推地的力可達 ${fmt(F / 1000, 1)} kN，${slip ? `但抓地上限約 ${fmt(Fm / 1000, 1)} kN（估計值），<b>輪胎會先打滑</b>，引擎用不到全部扭矩。` : `低於抓地上限約 ${fmt(Fm / 1000, 1)} kN（估計值），<b>引擎先到極限</b>。`}` });
    setBars('bT', Ts, rT); setBars('bN', ns, v => fmt(v, v < 100 ? 1 : 0));
    if (tr) { const on = new Set(['in' + r, 'c' + r, 'c' + m, 'm' + m]); for (const k of Object.keys(tr.gm)) if (/^(in|c[HL123]|m\d)/.test(k)) tr.gm[k].material = TOON(on.has(k) ? (k[0] === 'm' ? C.mid : k[0] === 'i' ? C.in : '#f2c14e') : C.steel);
      const pt = (L, t, j) => L.set(`${t} <b>${rT(Ts[j])} N·m</b><br>${fmt(ns[j], ns[j] < 100 ? 1 : 0)} rpm`); pt(L5.e, '引擎', 0); pt(L5.a, '副軸', 1); pt(L5.b, '主軸', 2); pt(L5.c, '差速器', 3); pt(L5.d, '後輪軸', 4);
      const f = Math.min(F, Fm); tr.push.set(V(AX_X, AX_Y + tr.gy + 0.12, tr.zf), V(-1, 0, 0), 0.5 + f / Fm * 1.9); L5.f.set(`輪胎推地 <b>${fmt(f / 1000, 1)} kN</b>${slip ? '（打滑）' : ''}`); } }

  // ---------- 讀值 ----------
  function put(o) { for (const k in o) lab.put(k, o[k]); }
  function setBars(id, v, f) { const mx = Math.max(...v); v.forEach((x, i) => { const b = lab.q(id + i); if (!b) return; b.style.width = Math.max(1, x / mx * 100) + '%'; lab.put(id + i + 'v', f(x)); }); }
  function poseGears() { const k = lab.step, i = s.z2 / s.z1;
    if (k === 1 || k === 2) { g1.build(s.z1); g2.build(s.z2); const p = P12(); g2.position.x = p.a; g1.spin.rotation.z = th; g2.spin.rotation.z = -th / i + meshPhase(s.z2);
      if (k === 1) { kz[0].position.set(0, g1.ra + 0.35, 0.1); kz[1].position.set(p.a, g2.ra + 0.35, 0.1); const t1 = Math.abs(turns.a) / TAU; L2.a.set(`<b>${s.z1} 齒</b> · ${fmt(t1, 1)} 圈`); L2.b.set(`<b>${s.z2} 齒</b> · ${fmt(t1 / i, 1)} 圈`);
        put({ 'tq-i': fmt(i, 2), 'tq-turn': `${fmt(t1, 1)} : ${fmt(t1 / i, 1)}`, 'tq-say': i > 1.005 ? `左齒輪轉 1 圈走過 ${s.z1} 齒，右齒輪也只走 ${s.z1} 齒，等於 ${fmt(1 / i, 2)} 圈：<b>減速</b>。` : i < 0.995 ? `左齒輪轉 1 圈，右齒輪轉 ${fmt(1 / i, 2)} 圈：<b>增速</b>。` : '兩輪齒數相同，轉速相同，只改變轉向。' }); }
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
  function enter(k) { W.visible = k === 0; stand.visible = k < 4; pinG.visible = k > 0 && k < 4; g1.visible = k > 0 && k < 4; g2.visible = k === 1 || k === 2; g2b.visible = g3.visible = g4.visible = k === 3; X3.visible = k === 2; kz.forEach(x => { x.visible = k === 1; }); L2.a.on = L2.b.on = k === 1; ghost.visible = false; L4.forEach(l => { l.on = k === 3; }); T5.visible = k === 4; wa = 0;
    if (k === 2) { s.z1 = 15; s.z2 = Math.max(s.z2, 12); th = 0; dirn = 1; } if (k === 1) { turns.a = 0; }
    const N = x => fmt(x), un = u => x => `${fmt(x)}${u}`, re = f => v => { f(v); };
    lab.bind('tq-l', () => s.L, x => `${fmt(x * 100)} cm`, v => { s.L = v; }); lab.bind('tq-f', () => s.F, un(' N'), v => { s.F = v; }); lab.bind('tq-a', () => s.ang, un('°'), v => { s.ang = v; });
    const refit = v => { lab.frame(); return v; };
    lab.bind('tq-z1', () => s.z1, un(' 齒'), re(v => { s.z1 = v; refit(); })); lab.bind('tq-z2', () => s.z2, un(' 齒'), re(v => { s.z2 = v; refit(); })); lab.bind('tq-n', () => s.rpm, un(' rpm'), v => { s.rpm = v; s.play = true; syncBar(); });
    lab.bind('tq-w', () => s.load, un(' kg'), v => { s.load = v; }); lab.bind('tq-e', () => s.eta, x => fmt(x, 1) + '%', v => { s.eta = v; });
    lab.bind('tq-zb', () => s.zb, un(' 齒'), v => { s.zb = v; refit(); }); lab.bind('tq-zd', () => s.zd, un(' 齒'), v => { s.zd = v; refit(); }); lab.bindSeg('tq-g', () => s.ghost, v => { s.ghost = v; refit(); });
    lab.bindSeg('tq-gr', () => s.gear, v => { s.gear = v; read5(); }); lab.bind('tq-en', () => s.eng, un(' rpm'), v => { s.eng = v; read5(); }); void N;
    layout(); if (k === 4) { if (!tr && !msg.on) { msg.on = true; loadDrivetrain().then(c => { msg.on = false; buildTrain(c); read5(); }).catch(e => { console.error('torque CAD', e); msg.set('齒輪模型讀取失敗，數值仍可操作。'); }); } read5(); } syncBar(); note.hidden = k !== 4; }
  function layout() { if (lab.step === 0) setStand(-2.6, 6.4, -2.6, 2.3); else if (lab.step === 1 || lab.step === 2) { const c = center(); setStand(c.x - c.w / 2 - 0.1, c.x + c.w / 2 + 0.1, lab.step === 2 ? -6.6 : -c.h / 2 - 0.2, 1.2); } else if (lab.step === 3) { const c = shot4(); setStand(c.c[0] - c.w / 2, c.c[0] + c.w / 2, -c.h / 2, 1.2); } }

  // ---------- 舞台工具列 ----------
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制');
  bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const note = document.createElement('div'); note.className = 'eg-note'; note.textContent = '慢動作；各軸轉速的比例正確。變速箱到差速器為 CAD 齒輪，半軸縮短（示意）'; lab.stage.appendChild(note);
  const bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); };
  if (lab.reduce) s.play = false; syncBar(); bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());

  // ---------- 每幀 ----------
  let key = '';
  function tick(dt) { const k = lab.step, hold = !!lab.dragging, mv = s.play && !hold;
    if (k === 0) { const T = pose1(), y = Math.min(1, T / NEED) * 0.035;
      if (T >= NEED && mv) { if (back > 0) back -= dt; else { wa += dt * (0.12 + Math.min(1.2, (T - NEED) / 90)); if (wa > 60 * D) { wa = 0; back = 0.5; } } }   // 轉 60° 後換下一個六角面
      rot.rotation.z = wa + y; bolt.rotation.z = wa; mArc.rotation.z = 0; }
    else if (k < 4) { if (mv && k === 2) { th += dirn * dt * 1.6; if (th > wayMax / 5) { th = wayMax / 5; dirn = -1; } if (th < 0) { th = 0; dirn = 1; } } else if (mv) { const d = dt * (k === 1 ? s.rpm : 14) / 60 * TAU; advance(d); } poseGears(); }
    else if (mv) step5(dt * s.eng / 1500 * 2.4);
    const kk = [k, s.F, s.L, s.ang, s.z1, s.z2, s.zb, s.zd, s.ghost, s.load, s.eta, s.gear, s.eng, th, wa, tr && tr.a].join(); if (kk !== key) { key = kk; layout(); return true; } return false; }
  lab.start();
  window.TORQUE_LAB = { s, lab };   // 測試用
}
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function center() { return init.center(); }
function shot4() { return init.shot4(); }
