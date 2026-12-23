// 原理圖鑑｜變速箱（第 2 層元件頁，#gearbox、data-goto="gearbox:步驟"）
// 1 常嚙合齒輪組 → 2 接合方式（滑動齒輪、撥爪、同步器）→ 3 同步器換檔過程 → 4 撥叉與互鎖 → 5 倒檔惰輪 → 6 副變速與五速比較
// 顏色：橘 = 跟輸入軸轉、藍 = 跟輸出軸轉、綠 = 中間軸（副軸）、灰 = 空轉、金 = 套筒、紫 = 不轉的操縱件。軸沿 x，引擎在左。
// 1、2、4、5 步與汽車變速箱用 gear-geo.js 的漸開線齒輪；第 3 步與曳引機變速箱用 CAD 零件（tr-cad.js），齒數讀 tr-trb.js。
// 轉動件都放在 axle()：群組已轉 90°，裡面的零件一律以本地 z 為軸（本地 z = 場景 x）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss, term } from './lab-kit.js?v=1290';
import { gearParts } from './gear-geo.js?v=1290';
import { contactShadow } from './mach-light.js?v=1290';
import { TEETH, RANGE, MAIN, SEL, GEAR_I, SLV } from './tr-trb.js?v=1290';
import { GEAR_I as CAR_I, FINAL as CAR_F } from './car-drive.js?v=1290';
import { loadDrivetrain } from './tr-cad.js?v=1290';

const TAU = Math.PI * 2, D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const C = { in: '#f2a33a', out: '#5b8def', cnt: '#4dab8c', free: '#c9d1da', slv: '#e9c46a', rail: '#9a8fd0', dark: '#8b96a3', brass: '#d6a13b', force: '#e8590c', bad: '#e03131', tyre: '#5c6570' };
// ---------- 數值 ----------
const Z1 = [[18, 42], [25, 35], [32, 28]], M1 = 0.1;                                              // 第 1 步三對齒輪（示例值），中心距都是 3.0
const SY = { rc: 0.031, al: 7 * D, mu: 0.10, J: 0.02, n0: 2000 };                                  // 同步器：與曳引機 3.2 相同（估計值）
const CARZ = { '1': [27, 61], '2': [32, 56], '3': [38, 50], '4': [44, 44], '5': [50, 38], R: [22, 47] }, MC = 3 / 44;   // 3D 用的齒數（示意）；數字顯示用公布的齒比
const TR = { r: 0.66, fin: 24 }, CAR = { r: 0.32 };
const s = { g1: 1, n1: 1500, way: 'dog', u: 0, nSh: 400, nIn: 900, p: 0, F: 300, ex: 0, lock: '1', view: '0', rail: [0, 0, 0], sel: 1, dir: 'R', zi: 22, mach: 'tr', rg: 'L', mg: '1', cg: '1', n6: 1500, play: true };

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const SRC = {
  kv: A('https://koneviesti.fi/en/konedata/traktorit/fiat-fiatagri/fiat-211r-513r', 'Koneviesti：Fiat 211R–513R') + '（312R：6 前進 2 倒檔、2–26 km/h）',
  lambo: A('https://www.lambocars.com/countach-lp400-specs-performance/', 'lambocars：Countach LP400') + '（五個檔位的齒比、最終傳動比 4.091）',
  sync: A('https://www.firgelliauto.com/en-de/blogs/mechanisms/synchromesh', 'Firgelli：Synchromesh Mechanism') + '（換檔順序、錐角 6–7.5°、摩擦係數約 0.10、錐面扭矩的算法）',
  mga: A('https://mail.mgaguru.com/mgtech/gearbox/gt110b.htm', 'Gaylord，MGAguru：How the Interlock Arm Works') + '（撥叉軸、定位鋼珠；該車用互鎖臂，本頁畫的是鋼珠與插銷式）',
  own: '第 1、2、5 步的齒數與轉速為示例值；同步器尺寸與轉動慣量為估計值，與曳引機頁 3.2 相同',
  more: '延伸閱讀（尚未逐條核對原文）：Bosch Automotive Handbook，手排變速箱與同步器；' + A('https://en.wikipedia.org/wiki/Manual_transmission', 'Wikipedia：Manual transmission') + '；' + A('https://patents.google.com/patent/US4727765A/en', 'US 4727765 A，Shift mechanism for manual transmission'),
};
const go = (v, k, t) => `<a href="#${v}" data-goto="${v}:${k}">${t}</a>`;
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`, key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;
const hue = `<b class="cl-o">橘色</b>跟輸入軸轉，<b class="cl-b">藍色</b>跟輸出軸轉，灰色空轉。`;

const STEPS = [
  { s: '齒輪', t: '常嚙合的齒輪組', prob: '引擎只在一段轉速內有力，車子卻要慢得能犁田、快得能上路。', src: [SRC.own, SRC.more],
    html: () => `<p class="lead"><b>變速箱</b>（gearbox）在兩根軸之間放好幾對齒輪，每一對的${go('torque', 1, '齒數比')}不同。換檔就是換一對來傳力。</p>
      ${box(seg('gb-g1', '檔位', [['0', '空檔'], ['1', '1'], ['2', '2'], ['3', '3']]) + ctl('gb-n1', '輸入軸轉速', 750, 2200, 10))}
      ${res([['gb-o', '輸出軸轉速'], ['gb-t', '扭矩變成']])}
      ${cv('gb-cv1', '三個檔位的輸入與輸出轉速')}
      <p id="gb-say"></p>
      <ul class="simple"><li>${hue}</li><li>三對齒輪<b>一直咬著</b>，稱為常嚙合（constant mesh）。上面的齒輪套在軸上空轉，三個轉速都不同。</li><li>金色<b>套筒</b>（sleeve）跟軸一起轉。它推過去卡住哪個齒輪，那個齒輪才帶得動軸。</li></ul>`,
    adv: { has: '進階：公式、為什麼中心距相同', html: () => `<div class="fx"><span class="main">i = z<sub>從動</sub> ÷ z<sub>主動</sub>，n<sub>出</sub> = n<sub>入</sub> ÷ i</span></div>${gloss([['i', '齒輪比（gear ratio）：大於 1 為減速。'], ['z', '齒數（number of teeth）。本步三對為 18／42、25／35、32／28（示例值）。']])}<p class="small">兩根軸的距離固定，所以同模數的每一對齒數和要相同，這裡都是 60。齒數只能取整數，齒輪比因此不能任意指定。</p>` } },
  { s: '接合', t: '三種接合方式', prob: '要接在一起的兩件東西，轉速不一樣。', src: [SRC.sync, SRC.own, SRC.more],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="gb-way" role="group" aria-label="接合方式"><button type="button" data-v="slide">滑動齒輪</button><button type="button" data-v="dog">撥爪</button><button type="button" data-v="sync">同步器</button></div></div>
      <p class="lead" id="gb-lead"></p>
      ${box(ctl('gb-u', '推進', 0, 1, 0.01) + ctl('gb-ni', '輸入軸轉速（油門）', 450, 1500, 10) + ctl('gb-ns', '輸出軸轉速（車速）', 300, 900, 10))}
      ${res([['gb-dn', '要接合的兩件轉速差'], ['gb-st', '狀態']])}
      <p id="gb-say"></p>
      <ul class="simple"><li>車子很重，換檔的瞬間輸出軸轉速幾乎不變，只能改變輸入軸那一側。</li><li>換檔前先踩${go('clutch', 3, '離合器')}，輸入軸才能自由加減速。</li></ul>`,
    adv: { has: '進階：兩段式踩離合、能咬合的條件', html: () => `<p class="small">沒有同步器的車，駕駛要自己把轉速對上：退到空檔、放開離合器、補油門讓輸入軸加速到需要的轉速，再踩離合器入檔，稱為<b>兩段式踩離合</b>（double clutching）。升檔時則是等輸入軸慢下來。</p><p class="small">本頁設定撥爪與滑動齒輪在轉速差 40 rpm 以內可以咬合（估計值）。實際值取決於爪的形狀、間隙與推力。</p>` } },
  { s: '同步', t: '同步器的換檔過程', prob: '駕駛不想自己對轉速，也不能讓齒先撞上。', src: [SRC.sync, SRC.own, SRC.more],
    html: () => `<p class="lead"><b>同步器</b>（synchronizer）在套筒和齒輪之間多放一個黃銅<b>鎖環</b>（blocker ring）。它先當小離合器把轉速拉近，轉速相同之前又擋住套筒。</p>
      ${box(ctl('gb-p', '套筒推進', 0, 1, 0.005) + ctl('gb-f', '推力', 100, 600, 10) + ctl('gb-ex', '沿軸拆開', 0, 1, 0.01))}
      <ol class="gb-ph" id="gb-ph"><li>套筒帶著滑塊，把鎖環推到齒輪的錐面上</li><li>錐面摩擦，齒輪減速；鎖環錯開半齒，擋住套筒</li><li>轉速相同，鎖環轉回原位，套筒穿過去</li><li>套筒咬住齒輪側面的齒，入檔</li></ol>
      ${cv('gb-cv3', '同步時齒輪與輸出軸的轉速')}${key([['#868e96', '3 檔齒輪（rpm）'], ['#3b6fd6', '輸出軸與套筒（rpm）']])}
      ${res([['gb-ts', '同步時間（估計值）'], ['gb-tq', '錐面扭矩（估計值）']])}
      <ul class="simple"><li>推得越用力，同步越快。</li><li>推力還在、轉速還沒相同時，鎖環一直被摩擦帶偏，套筒過不去。所以同步器不會打齒。</li><li>例：2 檔換 3 檔，齒輪要從 577 降到 382 rpm。</li></ul>`,
    adv: { has: '進階：公式、符號表、錐角', html: () => `<div class="fx"><span class="main">T = μ · F · r<sub>c</sub> ÷ sin α，t = J · Δω ÷ T</span></div>${gloss([['T', '錐面扭矩（cone torque，N·m）。'], ['F', '推力（axial force，N）。'], ['r<sub>c</sub>', '錐面平均半徑（m）：0.031（估計值）。'], ['α', '錐角（cone angle）：7°（估計值，常見 6–7.5°）。角度越小，扭矩越大，但太小會卡住分不開。'], ['J', '要加減速的輸入側轉動慣量（kg·m²）：約 0.02（估計值）。踩下離合器後，飛輪不算在內。'], ['Δω', '要消除的角速度差（rad/s），換算到輸入軸。']])}` } },
  { s: '互鎖', t: '撥叉與互鎖', prob: '一根排檔桿要管三個套筒，而且絕不能同時入兩檔。', src: [SRC.mga, SRC.more],
    html: () => `<p class="lead">每個套筒由一支<b>撥叉</b>（shift fork）夾著，撥叉固定在<b>撥叉軸</b>（shift rail）上。排檔桿左右選軸、前後推軸。</p>
      ${box(seg('gb-gr', '檔位', [['N', '空'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['R', '倒']]) + seg('gb-lk', '互鎖', [['1', '裝上'], ['0', '拿掉']]) + seg('gb-vw', '視角', [['0', '整體'], ['1', '看互鎖']]))}
      <p id="gb-say"></p>
      <ul class="simple"><li>也可以直接拖撥叉軸或排檔桿。</li><li>兩顆鋼珠和一支插銷夾在三根軸之間，總長只容許<b>一根軸</b>離開中間位置。一根推出去，鋼珠就嵌進另外兩根的凹槽。</li><li>拿掉互鎖再推兩根：同一根軸被要求同時用兩種轉速轉，整個變速箱卡死。</li></ul>`,
    adv: { has: '進階：鋼珠與插銷的長度、定位鋼珠', html: () => `<p class="small">鋼珠直徑 = 兩軸表面的間隙 + 一個凹槽深度；插銷長度 = 軸徑 − 一個凹槽深度。這樣三根軸之間永遠只剩一個凹槽深度的餘量。</p><p class="small">實際變速箱另有彈簧壓著的<b>定位鋼珠</b>（detent），讓撥叉軸停在檔位上不會自己滑出，本圖省略。撥叉軸排列為示意，各車不同；也有用互鎖臂代替鋼珠的設計。</p>` } },
  { s: '倒檔', t: '倒檔與惰輪', prob: '引擎只朝一個方向轉，車子卻要能後退。', src: [SRC.own, SRC.more],
    html: () => `<p class="lead">兩個外嚙合的齒輪轉向相反。中間多插一個<b>惰輪</b>（idler gear），方向就再反一次，輸出軸倒過來轉。</p>
      ${box(seg('gb-dir', '檔位', [['F', '前進'], ['N', '空檔'], ['R', '倒檔']]) + ctl('gb-zi', '惰輪齒數', 18, 32, 1))}
      ${res([['gb-ri', '倒檔齒輪比'], ['gb-way5', '輸出軸轉向']])}
      <p id="gb-say"></p>
      <ul class="simple"><li>惰輪大小<b>不影響齒輪比</b>：它從主動輪接過幾個齒，就交給從動輪幾個齒。</li><li>本圖的惰輪可以沿軸滑開，拖它就能入檔或退檔。倒檔通常在停車時才掛，所以不少變速箱的倒檔沒有同步器。</li></ul>`,
    adv: { has: '進階：為什麼惰輪齒數會消掉', html: () => `<div class="fx"><span class="main">i = (z<sub>惰</sub> ÷ z<sub>1</sub>) × (z<sub>2</sub> ÷ z<sub>惰</sub>) = z<sub>2</sub> ÷ z<sub>1</sub></span></div><p class="small">主動輪 18 齒、從動輪 36 齒（示例值）。惰輪多一次嚙合，摩擦損失也多一次，而且它的齒兩面都受力。</p>` } },
  { s: '檔位', t: '副變速與五速變速箱', prob: '曳引機要 8 倍的車速範圍，跑車要的是換檔後轉速掉得少。', src: [SRC.kv, SRC.lambo, '曳引機齒數為推測（查無資料）；輪胎滾動半徑 0.66 m、0.32 m 為估計值；汽車變速箱的齒數與排列為示意', SRC.more],
    html: () => `<div class="lab-seg cl-type"><div class="seg" id="gb-mc" role="group" aria-label="機種"><button type="button" data-v="tr">曳引機 3 × 2</button><button type="button" data-v="car">汽車 5 速</button></div></div><div id="gb-b6"></div>`,
    adv: { has: '進階：各檔齒輪比', html: () => `<table class="steps tq-tab"><tr><th>曳引機</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr><tr><td>齒輪比（估計值）</td>${['1', '2', '3', '4', '5', '6'].map(g => `<td>${fmt(GEAR_I[g], 2)}</td>`).join('')}</tr></table><table class="steps tq-tab"><tr><th>汽車</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th></tr><tr><td>齒輪比</td>${['1', '2', '3', '4', '5'].map(g => `<td>${fmt(CAR_I[g], 3)}</td>`).join('')}</tr></table><p class="small">之後還要經過差速器與最終減速：曳引機再除以 24（估計值），汽車除以 ${CAR_F}。汽車 4、5 檔小於 1，輸出軸比輸入軸快，稱為<b>超速檔</b>（overdrive）。</p>` } },
];
const B6 = {
  tr: () => `<p class="lead">先用<b>副變速</b>（range gear）選高速段或低速段，再選主變速 1–3。兩組相乘，<b>5 對齒輪就有 6 個檔</b>。</p>
    ${box(seg('gb-rg', '副變速', [['L', '低速段'], ['H', '高速段']]) + seg('gb-mg', '主變速', [['1', '1'], ['2', '2'], ['3', '3']]) + ctl('gb-n6', '引擎轉速', 750, 2200, 10))}
    ${res([['gb-v', '車速（估計值）'], ['gb-sp', '最低檔 ÷ 最高檔']])}${cv('gb-cv6', '曳引機各檔車速與引擎轉速')}<p id="gb-say"></p>
    <ul class="simple"><li>動力走三根軸：輸入軸 → <b class="gb-g">副軸</b>（countershaft）→ 主軸。綠色是副軸。</li><li>3 速乘 2 段的排列依年代推測；本機的配置見${go('machinery', 7, '曳引機 3.2')}。</li></ul>`,
  car: () => `<p class="lead">五對齒輪、三個套筒，每檔都有同步器。相鄰兩檔只差約 1.3 倍，換檔後引擎仍留在有力的轉速。</p>
    ${box(seg('gb-cg', '檔位', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]) + ctl('gb-n6', '引擎轉速', 1000, 8000, 50))}
    ${res([['gb-v', '車速（估計值）'], ['gb-sp', '最低檔 ÷ 最高檔']])}${cv('gb-cv6', '汽車各檔車速與引擎轉速')}<p id="gb-say"></p>
    <ul class="simple"><li>數字是 Lamborghini Countach LP400，見${go('car', 8, '汽車 3.2')}；3D 的軸數與排列為示意，同步器以撥爪代替。</li></ul>`,
};

const $c = document.getElementById('gbcanvas'); if ($c) firstVisit('gearbox', init);

function init() {
  const lab = createLab({ view: 'gearbox', canvas: 'gbcanvas', info: 'gbinfo', eyebrow: '元件 · 傳動', title: '變速箱', concept: 'gearbox', steps: STEPS, enter, tick, shot });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const axle = (p, y, z = 0, x = 0) => { const h = grp(p, x, y, z); h.rotation.y = Math.PI / 2; const g = grp(h); g.holder = h; return g; };
  // ---------- 幾何（軸 = 本地 z） ----------
  function rev(pts, n = 56) { const v = pts.map(([r, z]) => new THREE.Vector2(r, z)); v.push(v[0].clone()); let a = 0; for (let i = 0; i < v.length - 1; i++) a += v[i].x * v[i + 1].y - v[i + 1].x * v[i].y; if (a < 0) v.reverse();
    const g = new THREE.LatheGeometry(v, n).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); if (r < 1e-6) continue; const nz = q.getZ(i), t = Math.sqrt(Math.max(0, 1 - nz * nz)), k = Math.sign(q.getX(i) * x + q.getY(i) * y) || 1; q.setXYZ(i, k * t * x / r, k * t * y / r, nz); } g.deleteAttribute('uv'); return g; }
  const ring = (r0, r1, a, b, n) => rev([[r0, a], [r1, a], [r1, b], [r0, b]], n), rod = (r, a, b, n = 24) => new THREE.CylinderGeometry(r, r, b - a, n).rotateX(Math.PI / 2).translate(0, 0, (a + b) / 2);
  const bare = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; };
  const join = (l, flat) => { const g = mergeGeometries(l.map(bare)); if (flat) g.userData.flatFront = true; return g; };
  const PD = TAU / 6;                                                               // 撥爪 6 個，一個節距 60°
  function lugs(a, b, off = 0) { const L = []; for (let i = 0; i < 6; i++) { const c = i * PD + off, h = 11.5 * D, sh = new THREE.Shape(); sh.absarc(0, 0, 0.8, c - h, c + h, false); sh.absarc(0, 0, 0.42, c + h, c - h, true); sh.closePath(); L.push(new THREE.ExtrudeGeometry(sh, { depth: b - a, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, a)); } return L; }
  // 齒輪：dog = +1／−1 時，那一側加撥爪
  function gear(par, z, m, w, color, at = 0, dog = 0) { const p = gearParts(m, z, w, 0.19), L = [p.rim, p.hub]; if (p.web) L.push(p.web); if (dog) { const e = w / 2; L.push(ring(0.3, 0.86, dog > 0 ? 0 : -e, dog > 0 ? e : 0, 36), ...lugs(dog > 0 ? e : -e - 0.13, dog > 0 ? e + 0.13 : -e)); }
    const g = mesh(join(L, true), color, { parent: par }); g.position.z = at; g.z = z; const mk = mesh(rod(0.055, w / 2 - 0.01, w / 2 + 0.03, 14), '#ffffff', { parent: g }); mk.position.x = m * z / 2 - m * 2.1; return g; }
  const collarG = () => join([rev([[0.2, -0.2], [0.8, -0.2], [0.8, -0.07], [0.62, -0.07], [0.62, 0.07], [0.8, 0.07], [0.8, 0.2], [0.2, 0.2]]), ...lugs(0.2, 0.33), ...lugs(-0.33, -0.2)]);
  const collar = (par, at) => { const g = mesh(collarG(), C.slv, { parent: par }); g.position.z = at; g.x0 = at; return g; };
  const splined = (par, r, a, b, col) => mesh(join([rod(r, a, b), ...Array.from({ length: 8 }, (_, i) => new THREE.BoxGeometry(0.045, 0.04, b - a).translate(0, r + 0.005, (a + b) / 2).rotateZ(i / 8 * TAU))]), col, { parent: par });
  const paint = (m, c) => { m.material = lab.mat(c); };
  const UP = Math.PI / 2;                                                           // 從下面的軸看上面的軸
  const drive = (th, za, zb, f = UP) => f + Math.PI - Math.PI / zb + (f - th) * za / zb, undrive = (tb, za, zb, f = UP) => f + (f + Math.PI - Math.PI / zb - tb) * zb / za;   // 嚙合：主動角 ↔ 從動角
  const near = (x, p, o = 0) => Math.round((x - o) / p) * p + o;
  const shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.7 }), floor = (x, w, y) => { shade.position.set(x, y, 0); shade.scale.set(w, 5, 1); };
  const stand = (p, x, y, y0, z = 0) => { mesh(new THREE.BoxGeometry(0.26, y - y0 - 0.3, 0.7).translate(0, -(y - y0 - 0.3) / 2 - 0.3, 0), C.dark, { parent: p }).position.set(x, y, z); mesh(rod(0.36, -0.16, 0.16).rotateY(Math.PI / 2), C.dark, { parent: p }).position.set(x, y, z); };
  const foot = (p, x, y) => mesh(new THREE.BoxGeometry(0.6, 0.16, 1.9), C.dark, { parent: p }).position.set(x, y, 0);
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.1; }; return g; }
  // 轉向的弧形箭頭（繞 x 軸，畫在本地 xy 平面）
  function turnArrow(par, R, col, at) { const g = grp(par); g.position.z = at; const mk = d => { const q = grp(g), P = Array.from({ length: 25 }, (_, i) => { const a = UP + d * (-0.9 + 1.8 * i / 24); return V(Math.cos(a) * R, Math.sin(a) * R); }); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 30, 0.05, 8), col, { parent: q }); const h = mesh(new THREE.ConeGeometry(0.15, 0.36, 16).translate(0, 0.12, 0), col, { parent: q }); h.position.copy(P[24]); h.rotation.z = UP + d * 0.9 + (d > 0 ? 0 : Math.PI); return q; }; const a = mk(1), b = mk(-1); g.set = d => { a.visible = d > 0; b.visible = d < 0; }; return g; }
  const SLOW = 1 / 22;                                                              // 慢動作：畫面轉速 = 實際 ÷ 22
  const W = n => n * TAU / 60 * SLOW;

  let EZ = 0.2;                                                                   // 緩動比例：依實際時間計算，慢的電腦也會到位

  // ==================== 1 常嚙合 ====================
  const G1 = grp(), i1 = axle(G1, -1.5), o1 = axle(G1, 1.5), X1 = [-1.5, 0, 1.5], W1 = 0.42;
  splined(i1, 0.18, -3.6, 2.6, C.in); splined(o1, 0.18, -2.4, 4.2, C.out); const gi1 = Z1.map(([a], k) => gear(i1, a, M1, W1, C.in, X1[k])), fr1 = Z1.map(() => axle(G1, 1.5)), go1 = Z1.map(([, b], k) => gear(fr1[k], b, M1, W1, C.free, X1[k], k === 1 ? -1 : 1)); void gi1;
  const col1 = [collar(o1, -0.7), collar(o1, 2.25)], TG = k => k === 1 ? [-0.7 - 0.26, 2.25] : k === 2 ? [-0.7 + 0.16, 2.25] : k === 3 ? [-0.7, 2.25 - 0.21] : [-0.7, 2.25];
  for (const x of [-3, 3.3]) { stand(G1, x, x < 0 ? -1.5 : 1.5, -4.2); foot(G1, x, -4.2); }
  const L1 = { i: label('輸入軸', pt(G1, -3.3, -0.95)), o: label('輸出軸', pt(G1, 3.75, 2.1)), g: Z1.map((_, k) => label('', pt(G1, X1[k] - 0.2, 1.5 + Z1[k][1] * M1 / 2 + 0.5))) };
  const st1 = { a: 0, o: 0, w: 0, on: 0, k: 0 };
  col1.forEach((c, j) => { let x0 = 0; lab.drag(c, { cursor: 'ew-resize', start: p => { x0 = p.x; }, move: p => { const d = p.x - x0; if (Math.abs(d) < 0.12) return; const n = j ? (d < 0 ? 3 : 0) : d < 0 ? 1 : 2; if (n !== s.g1) { s.g1 = n; lab.sync(); } } }); });
  function tick1(dt) { const g = s.g1, d = dt * W(s.n1), t = TG(g); st1.a += d; i1.rotation.z = st1.a; const gA = Z1.map(([a, b]) => drive(st1.a, a, b)); fr1.forEach((f, k) => { f.rotation.z = gA[k]; });
    col1.forEach((c, j) => { c.position.z = lerp(c.position.z, t[j], EZ); }); const seated = g && Math.abs(col1[g === 3 ? 1 : 0].position.z - t[g === 3 ? 1 : 0]) < 0.06;
    if (!seated) { st1.on = 0; st1.w *= Math.exp(-dt * 1.5); st1.o += st1.w * dt; } else { const q = gA[g - 1]; if (st1.on !== g) { st1.on = g; st1.k = near(st1.o - q, PD, PD / 2); st1.e = st1.o - q - st1.k; } st1.e *= Math.exp(-dt * 12); st1.o = q + st1.k + st1.e; st1.w = -W(s.n1) * Z1[g - 1][0] / Z1[g - 1][1]; }
    o1.rotation.z = st1.o; go1.forEach((m, k) => paint(m, st1.on === k + 1 ? C.out : C.free));
    Z1.forEach(([a, b], k) => L1.g[k].set(`${k + 1} 檔 <b>${fmt(s.n1 * a / b)} rpm</b>`)); const i = g ? Z1[g - 1][1] / Z1[g - 1][0] : 0, no = g ? s.n1 / i : 0;
    lab.put('gb-o', g ? `${fmt(no)} rpm` : '不受帶動'); lab.put('gb-t', g ? `${fmt(i, 2)} 倍` : '—'); lab.put('gb-say', !g ? '空檔：三個齒輪各轉各的，輸出軸沒有人帶。' : i > 1 ? `${Z1[g - 1][0]} 齒帶 ${Z1[g - 1][1]} 齒：<b>轉得慢、扭矩大</b>，適合起步與拉重物。` : `${Z1[g - 1][0]} 齒帶 ${Z1[g - 1][1]} 齒：<b>轉得快、扭矩小</b>，適合高速。`);
    plot(lab.q('gb-cv1'), { x: [0, 2600], y: [0, 2400], xt: [0, 1000, 2000], yt: [0, 750, 1500, 2200], yl: '輸入軸 rpm', xl: '輸出軸 rpm', s: Z1.map(([a, b], k) => ({ p: [[750 * a / b, 750], [2200 * a / b, 2200]], c: g === k + 1 ? '#e8590c' : '#9aa5b1', w: g === k + 1 ? 3 : 1.8 })), dots: g ? [[no, s.n1, '#e8590c']] : [] }); }

  // ==================== 2 接合方式 ====================
  const G2 = grp(), ZA = 24, ZB = 36, i2 = axle(G2, -1.5), f2 = axle(G2, 1.5), o2 = axle(G2, 1.5), W2 = 0.5;
  splined(i2, 0.18, -3.4, 1.6, C.in); gear(i2, ZA, M1, W2, C.in); splined(o2, 0.18, -1.2, 4.2, C.out); const fg2 = gear(f2, ZB, M1, W2, C.free, 0, 1), sg2 = gear(o2, ZB, M1, W2, C.out, 1.2), co2 = collar(o2, 1.05), cone2 = mesh(ring(0.88, 1.12, 0.24, 0.36), C.free, { parent: f2 }), rg2 = mesh(ring(0.9, 1.1, 0, 0.13), C.brass, { parent: o2 });
  for (const x of [-2.6, 3.4]) { stand(G2, x, x < 0 ? -1.5 : 1.5, -3.6); foot(G2, x, -3.6); }
  const push2 = arrow(C.force, G2, 0.08), rail2 = mesh(new THREE.SphereGeometry(0.2, 18, 12), C.force, { parent: G2 });
  const L2 = { i: label('', pt(G2, -2.4, -0.75)), g: label('', pt(G2, -0.9, 3.75)), o: label('', pt(G2, 3.1, 2.15)), x: label('打齒', pt(G2, 0.55, 2.75), 'gb-bad') };
  const st2 = { u: 0, on: false, ain: 0, out: 0, e: 0, hit: 0, t: 0 }, CT = { slide: 0.56, dog: 0.64, sync: 0.45 };
  const want2 = () => ({ slide: undrive(st2.out, ZA, ZB), dog: undrive(st2.out - PD / 2, ZA, ZB) })[s.way === 'slide' ? 'slide' : 'dog'], pit2 = () => s.way === 'slide' ? TAU / ZA : PD * ZB / ZA;
  for (const o of [co2, sg2, rail2]) { let x0 = 0, u0 = 0; lab.drag(o, { cursor: 'ew-resize', start: p => { x0 = p.x; u0 = s.u; }, move: p => { s.u = clamp(u0 - (p.x - x0) / 0.9, 0, 1); lab.sync(); } }); }
  function tick2(dt, run) { const w = s.way, c = CT[w], real = Math.max(dt, run), nG = () => s.nIn * ZA / ZB; let dn = nG() - s.nSh, hit = false, syn = false; st2.t += run;
    if (!st2.on && s.u > c) { if (w === 'sync') { if (Math.abs(dn) < 8) st2.on = true; else if (st2.u > c - 0.04) { syn = true; s.nIn += clamp(-dn * ZB / ZA, -520 * real, 520 * real); lab.sync(); } } else if (Math.abs(dn) < 40) st2.on = true; else hit = st2.u > c - 0.04; if (st2.on) { const k = want2(); st2.k = near(st2.ain - k, pit2()); st2.e = st2.ain - k - st2.k; } }
    if (st2.on && s.u < c - 0.08) st2.on = false;
    if (st2.on && Math.abs(dn) > 0.5) { s.nIn = s.nSh * ZB / ZA; lab.sync(); } dn = nG() - s.nSh;
    const goal = st2.on || s.u < c ? s.u : c; st2.u = lerp(st2.u, goal, EZ); st2.hit = lerp(st2.hit, hit ? 1 : 0, EZ);
    st2.out -= run * W(s.nSh); if (st2.on) { st2.e *= Math.exp(-real * 14); st2.ain = want2() + st2.k + st2.e; } else st2.ain += run * W(s.nIn);
    i2.rotation.z = st2.ain; f2.rotation.z = drive(st2.ain, ZA, ZB); o2.rotation.z = st2.out; const j = hit ? Math.sin(st2.t * 90) * 0.022 : 0;
    fg2.visible = w !== 'slide'; co2.visible = w !== 'slide'; sg2.visible = w === 'slide'; cone2.visible = rg2.visible = w === 'sync'; const x = w === 'slide' ? lerp(1.2, 0, st2.u) + j : lerp(1.05, 0.58, st2.u) + j; if (w === 'slide') sg2.position.z = x; else co2.position.z = x; rg2.position.z = Math.max(0.36, x - 0.48);
    paint(fg2, st2.hit > 0.4 ? C.bad : st2.on ? C.out : C.free); paint(sg2, st2.hit > 0.4 ? C.bad : C.out); paint(cone2, syn ? C.force : st2.on ? C.out : C.free); L2.x.on = st2.hit > 0.4;
    const hy = w === 'slide' ? 3.75 : 2.75; rail2.position.set(x + (w === 'slide' ? 0.6 : 0.4), hy, 0); push2.set(V(x + (w === 'slide' ? 1.7 : 1.5), hy, 0), V(-1, 0, 0), 1); L2.g.on = w !== 'slide'; 
    L2.i.set(`輸入軸 <b>${fmt(s.nIn)} rpm</b>`); L2.g.set(`齒輪 <b>${fmt(nG())} rpm</b>`); L2.o.set(`輸出軸 <b>${fmt(s.nSh)} rpm</b>`); lab.put('gb-dn', `${fmt(Math.abs(dn))} rpm`); lab.put('gb-st', st2.on ? '已接合' : hit ? '打齒' : syn ? '同步中' : '分離');
    lab.put('gb-say', st2.on ? '接合：齒輪和輸出軸同速。' : hit ? '轉速差太大，齒<b>互相撞擊、進不去</b>。調整油門，讓轉速差接近 0。' : syn ? '錐面摩擦正在把輸入側拉到同速。' : s.u > c ? '' : w === 'sync' ? '直接推到底看看，不必先對轉速。' : `推到底看看。要直接咬進去，輸入軸得先調到約 ${fmt(s.nSh * ZB / ZA)} rpm。`); }
  const LEAD = { slide: '最早的作法：<b>整個齒輪</b>沿花鍵滑過去，齒對齒插進另一個齒輪。轉速沒對上，撞的就是傳力的齒，久了會崩。', dog: '齒輪一直咬著，只移動套筒。側面的粗齒稱為<b>撥爪</b>（dog clutch），撞壞也不傷齒輪；但轉速還是要自己對。1950 年代的曳引機多為這兩種（推測）。', sync: '在撥爪前面加一組<b>錐面</b>。套筒推過去時錐面先碰到，用摩擦把轉速拉到相同，再讓撥爪咬進去。下一步看它怎麼做到。' };

  // ==================== 3 同步器（CAD） ====================
  const G3 = grp(), K3 = 5.2, S3 = grp(G3), Q = {}; S3.scale.setScalar(K3); S3.rotation.y = Math.PI; let cad = null; const msg = label('載入 CAD 零件…', pt(scene, -0.8, 0, 0)); msg.on = false;
  const CUT = [new THREE.Plane(V(0, 0, -1), 0), new THREE.Plane(V(0, -1, 0), 0)], PS = TAU / 36, XS = SLV.s23.x;
  const L3 = {}, st3 = { m: 0, r: 0, v: 0, hold: 0 };
  function build3(c) { const M = (p, n, col, cut = true, dx = 0) => mesh(c.geometry(n).clone().translate(dx, 0, 0), col, { parent: p, cut }), g = () => grp(S3);
    Q.sh = g(); mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.5, 28).rotateZ(Math.PI / 2), C.out, { parent: Q.sh }); Q.hub = grp(Q.sh); M(Q.hub, 'sync_hub', C.out); Q.keys = grp(Q.sh); M(Q.keys, 'sync_keys', C.rail, false); Q.slv = grp(Q.sh); M(Q.slv, 'sync_sleeve', C.slv);
    Q.r3 = grp(Q.sh); Q.r3m = M(Q.r3, 'ring_3', C.brass); Q.r2 = grp(Q.sh); M(Q.r2, 'ring_2', C.brass); Q.g3 = g(); Q.g3m = M(Q.g3, 'm3', C.free, true, -XS); Q.g2 = g(); M(Q.g2, 'm2', C.free, true, -XS);
    Q.mR = Q.r3m.material = Q.r3m.material.clone(); Q.mR.userData.c = new THREE.Color(C.brass); lab.cutExtra(Q.mR);
    for (const [k, t, y] of [['g3', '3 檔齒輪', 0.5], ['r3', '鎖環', -0.36], ['keys', '滑塊', 0.33], ['hub', '轂', -0.36], ['slv', '套筒', 0.42], ['r2', '鎖環', -0.36], ['g2', '2 檔齒輪', 0.54]]) L3[k] = label(t, pt(S3, 0, y, 0));
    lab.drag(Q.slv, { cursor: 'ew-resize', start: p => { Q.dx = [p.x, s.p]; }, move: p => { s.play3 = false; s.p = clamp(Q.dx[1] - (p.x - Q.dx[0]) / 0.9, 0, 1); lab.sync(); } }); }
  const ph = p => p < 0.35 ? p / 0.35 * 0.45 : p < 0.7 ? 0.45 : 0.45 + (p - 0.7) / 0.3 * 0.55;   // 套筒位置（同 tr-trb.js）
  const calc3 = () => { const nM = SY.n0 / GEAR_I['2'], n0 = SY.n0 / GEAR_I['3'], T = SY.mu * s.F * SY.rc / Math.sin(SY.al), dw = Math.abs(nM * GEAR_I['3'] - SY.n0) * TAU / 60; return { nM, n0, T, t: SY.J * dw / T }; };
  function tick3(dt, run) { const Y = calc3(), real = Math.max(dt, run); if (s.play3 && !lab.dragging) { if (s.p >= 1) { st3.hold += real; if (st3.hold > 1.8) { s.p = 0; st3.hold = 0; } } else { s.p = Math.min(1, s.p + real * (s.p < 0.35 ? 0.35 / 0.9 : s.p < 0.7 ? 0.35 / clamp(Y.t * 9, 0.7, 4) : 0.35)); } lab.sync(); }
    const p = s.p, k = clamp((p - 0.35) / 0.35, 0, 1), nG = lerp(Y.n0, Y.nM, k), st = p < 0.35 ? 0 : p < 0.7 ? 1 : p < 0.86 ? 2 : 3; lab.info.querySelectorAll('#gb-ph li').forEach((li, i) => li.classList.toggle('on', i === st));
    lab.put('gb-ts', `${fmt(Y.t, 2)} s`); lab.put('gb-tq', `${fmt(Y.T, 1)} N·m`); const e = 0.05, tEnd = Math.max(0.5, Y.t * 1.5), tt = p < 0.35 ? e * p / 0.35 : p < 0.7 ? e + k * Y.t : Math.min(tEnd, e + Y.t + (p - 0.7) / 0.3 * (tEnd - e - Y.t));
    plot(lab.q('gb-cv3'), { x: [0, tEnd], y: [300, 650], xt: [0, +(tEnd / 2).toFixed(2), +tEnd.toFixed(2)], yt: [300, 400, 500, 600], xl: '時間 s', area: [[e, e + Y.t, 'rgba(232,89,12,.1)', '摩擦']], s: [{ p: [[0, Y.n0], [e, Y.n0], [e + Y.t, Y.nM], [tEnd, Y.nM]], c: '#868e96' }, { p: [[0, Y.nM], [tEnd, Y.nM]], c: '#3b6fd6' }], v: tt, dots: [[tt, nG, '#868e96']] });
    if (!cad) return; const ex = s.ex, off = ph(p) * 0.13, kOff = Math.min(off, 0.055), psh = kOff / 0.055, wk = 1 / 10;
    st3.m += run * Y.nM * TAU / 60 * wk; if (p >= 0.7) st3.r = lerp(st3.r, near(st3.r, PS), 1 - Math.exp(-real * 10)); else st3.r += run * (nG - Y.nM) * TAU / 60 * wk;
    Q.sh.rotation.x = -st3.m; Q.g3.rotation.x = -(st3.m + st3.r); Q.g2.rotation.x = -(st3.m - st3.m * 0.34); Q.g3m.material = p >= 0.86 ? Q.blue ||= outCut() : Q.grey ||= Q.g3m.material;
    Q.slv.position.x = off + 0.30 * ex; Q.keys.position.x = kOff - 0.27 * ex; Q.r3.position.x = 0.085 + 0.025 * psh + 0.55 * ex; Q.r2.position.x = -0.085 - 0.5 * ex; Q.g3.position.x = 0.85 * ex; Q.g2.position.x = -0.8 * ex; st3.v = lerp(st3.v, p < 0.7 ? psh : 0, EZ); Q.r3.rotation.x = -PS / 2 * st3.v;
    Q.mR.color.copy(Q.mR.userData.c).lerp(new THREE.Color('#ff5a1f'), p > 0.33 && p < 0.7 ? 0.75 * (1 - k * 0.6) : 0); const X = { g3: 0.29 + 0.85 * ex, r3: 0.11 + 0.55 * ex, keys: -0.27 * ex, hub: 0, slv: off + 0.3 * ex, r2: -0.1 - 0.5 * ex, g2: -0.29 - 0.8 * ex }; for (const n in L3) { L3[n].at.position.x = X[n]; L3[n].on = lab.step === 2 && (ex > 0.3 || n === 'g3' || n === 'slv' || n === 'r3' || n === 'g2'); } }
  const outCut = () => { const m = Q.g3m.material.clone(); m.color.set(C.out); lab.cutExtra(m); return m; };

  // ==================== 4、6 汽車五速箱（4 加撥叉） ====================
  const GC = grp(), iC = axle(GC, -1.5), oC = axle(GC, 1.5), WC = 0.34, XC = { '1': -3.35, '2': -1.85, '3': -0.75, '4': 0.75, '5': 1.85, R: 3.35 }, SC = [-2.6, 0, 2.6], KEYS = ['1', '2', '3', '4', '5', 'R'], railOf = { '1': [0, -1], '2': [0, 1], '3': [1, -1], '4': [1, 1], '5': [2, -1], R: [2, 1] };
  splined(iC, 0.18, -5, 3.8, C.in); splined(oC, 0.18, -3.8, 5.2, C.out); const fC = {}, gC = {}, colC = SC.map(x => collar(oC, x)); KEYS.forEach((k, i) => { gear(iC, CARZ[k][0], MC, WC, C.in, XC[k]); fC[k] = axle(GC, 1.5); gC[k] = gear(fC[k], CARZ[k][1], MC, WC, C.free, XC[k], i % 2 ? -1 : 1); });
  const ZI = 22, tri = (a, za, zi, zb, m) => { const d1 = m * (za + zi) / 2, d2 = m * (zb + zi) / 2, y = (d1 * d1 - d2 * d2 + a * a) / (2 * a); return [y, Math.sqrt(Math.max(0, d1 * d1 - y * y))]; };   // 惰輪中心：從下軸往上 y、往外 z
  // 本地 +x = 場景 −z：惰輪在場景 +z 側 → 方向角 = atan2(y, −z)
  const pC = tri(3, 22, ZI, 47, MC), idC = axle(GC, -1.5 + pC[0], pC[1]); gear(idC, ZI, MC, WC, C.cnt, XC.R); mesh(rod(0.1, XC.R - 0.5, XC.R + 0.5), C.dark, { parent: idC }); const phA = Math.atan2(pC[0], -pC[1]), phB = Math.atan2(3 - pC[0], pC[1]);
  const stC = { a: 0, o: 0, on: null, k: 0, e: 0, w: 0 };
  for (const x of [-4.6, 4.6]) { stand(GC, x, x < 0 ? -1.5 : 1.5, -4); foot(GC, x, -4); }
  function carBox(run, n, r3, jam) { if (!jam) stC.a += run * W(n); iC.rotation.z = stC.a; const ang = {}; for (const k of KEYS) { const [a, b] = CARZ[k]; if (k === 'R') { const t = drive(stC.a, a, ZI, phA); idC.rotation.z = t; ang.R = drive(t, ZI, b, phB); } else ang[k] = drive(stC.a, a, b); fC[k].rotation.z = ang[k]; }
    colC.forEach((c, j) => { c.position.z = SC[j] + r3[j] * 0.25; }); const on = KEYS.filter(k => { const [j, d] = railOf[k]; return r3[j] * d > 0.7; }), g = on[0]; if (!g) { stC.on = null; stC.w *= Math.exp(-run * 1.5); stC.o += stC.w * run; } else { if (stC.on !== g) { stC.on = g; stC.k = near(stC.o - ang[g], PD, PD / 2); stC.e = stC.o - ang[g] - stC.k; } stC.e *= Math.exp(-Math.max(run, 0.01) * 12); stC.o = ang[g] + stC.k + stC.e; stC.w = (g === 'R' ? 1 : -1) * W(n) * CARZ[g][0] / CARZ[g][1]; }
    oC.rotation.z = stC.o; for (const k of KEYS) paint(gC[k], on.length > 1 && on.includes(k) ? C.bad : on.includes(k) ? C.out : C.free); return on; }
  // 撥叉、撥叉軸、互鎖
  const G4 = grp(GC), RY = 4.35, ZS = 0.62, RR = 0.2, NE = 0.1, BR = (ZS - 2 * RR + NE) / 2, IX = 4.55, r4 = [0, 0, 0], rails = [0, 1, 2].map(j => { const g = grp(G4, 0, RY, (j - 1) * ZS), pr = [[0.001, -4.4], [RR, -4.4]]; for (let i = -6; i <= 6; i++) { const u = i / 6 * 0.148; pr.push([RR - Math.max(0, Math.sqrt(BR * BR - u * u) - (BR - NE)), IX + u]); } pr.push([RR, 5.2], [0.001, 5.2]);
    mesh(rev(pr, 32).rotateY(Math.PI / 2), C.rail, { parent: g, cut: true }); const x = SC[j], dz = -(j - 1) * ZS; mesh(new THREE.BoxGeometry(0.5, 0.46, 0.4), C.rail, { parent: g }).position.x = x; mesh(new THREE.BoxGeometry(0.11, 0.5, 0.42).translate(0, 0.33, 0), C.rail, { parent: g }).position.x = 0.22; mesh(new THREE.BoxGeometry(0.11, 0.5, 0.42).translate(0, 0.33, 0), C.rail, { parent: g }).position.x = -0.22;
    const top = 1.5 + 0.74 - RY; mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, -0.2, 0), V(x, top * 0.45, dz * 0.35), V(x, top + 0.1, dz)]), 16, 0.1, 10), C.rail, { parent: g }); mesh(new THREE.TorusGeometry(0.72, 0.065, 10, 36, Math.PI).rotateY(Math.PI / 2), C.rail, { parent: g }).position.set(x, 1.5 - RY, dz); return g; });
  const balls = [0, 1].map(() => mesh(new THREE.SphereGeometry(BR, 24, 16), C.force, { parent: G4 })), pin = mesh(new THREE.CylinderGeometry(0.06, 0.06, 2 * RR - NE, 16).rotateX(Math.PI / 2), C.force, { parent: G4 }), blk = mesh(new THREE.BoxGeometry(0.6, 0.75, 2.1), C.dark, { parent: G4, op: 0.22 }); blk.position.set(IX, RY, 0);
  const lev = grp(G4), stick = mesh(new THREE.CylinderGeometry(0.075, 0.1, 1, 16).translate(0, 0.5, 0), C.dark, { parent: lev }), knob = mesh(new THREE.SphereGeometry(0.32, 24, 16), C.force, { parent: G4 }), piv = V(0, 5.75, 0); mesh(new THREE.SphereGeometry(0.2, 20, 14), C.dark, { parent: G4 }).position.copy(piv);
  const L4 = [label('撥叉軸', pt(G4, -4.3, RY + 0.35, -0.5)), label('撥叉', pt(G4, -2.5, 3.1, 0.3)), label('排檔桿', pt(G4, 0.45, 6.9, 0)), label('互鎖鋼珠', pt(G4, IX + 0.2, RY + 0.75, 0.6))], LN = ['1／2', '3／4', '5／倒'].map((t, j) => label(t, pt(rails[j], 5.35, 0.05)));
  const CUT4 = [new THREE.Plane(V(0, -1, 0), RY)];                                  // 看互鎖時把撥叉軸的上半剖掉，露出凹槽、鋼珠與插銷
  const st4 = { bump: 0, j: 0, t: 0 };
  const free4 = j => s.lock === '0' || s.rail.every((v, i) => i === j || v === 0);
  const setRail = (j, v) => { if (s.rail[j] === v) return true; if (v && !free4(j)) { st4.bump = 0.6; st4.j = j; return false; } s.rail[j] = v; if (v) s.sel = j; lab.sync(); return true; };
  rails.forEach((g, j) => { let x0 = 0; lab.drag(g, { cursor: 'ew-resize', start: p => { x0 = p.x - s.rail[j] * 0.35; }, move: p => { const v = clamp(Math.round((p.x - x0) / 0.35), -1, 1); setRail(j, v); } }); });
  { let a = null; lab.drag(knob, { cursor: 'move', start: p => { a = [p.x, p.y, s.sel, s.rail[s.sel]]; }, move: p => { const dx = p.x - a[0], dy = p.y - a[1]; if (s.rail[s.sel] === 0 && Math.abs(dy) > 0.3 && Math.abs(dy) > Math.abs(dx)) { s.sel = clamp(a[2] + Math.round(dy / 0.55), 0, 2); return; } setRail(s.sel, clamp(a[3] - Math.round(dx / 0.6), -1, 1)); } }); }
  const gearNow = () => { const o = KEYS.filter(k => { const [j, d] = railOf[k]; return s.rail[j] === d; }); return o; };
  function tick4(dt, run) { const real = Math.max(dt, run); st4.t += real; st4.bump = Math.max(0, st4.bump - real); for (let j = 0; j < 3; j++) { r4[j] = lerp(r4[j], s.rail[j], EZ); rails[j].position.x = r4[j] * 0.25 + (st4.bump && st4.j === j ? Math.sin(st4.t * 60) * 0.03 : 0); }
    const on = gearNow(), jam = on.length > 1, act = carBox(run, 900, r4, jam); void act; const m = r4.map(v => Math.abs(v) > 0.5), hasL = s.lock === '1'; balls.forEach(b => { b.visible = hasL; }); pin.visible = hasL; L4[3].on = hasL;
    const zt = [m[0] ? -ZS + RR + BR : m[1] || m[2] ? -ZS + RR - NE + BR : -ZS / 2, m[2] ? ZS - RR - BR : m[0] || m[1] ? ZS - RR + NE - BR : ZS / 2]; balls.forEach((b, i) => { b.position.set(IX, RY, lerp(b.position.z, zt[i], EZ)); }); pin.position.set(IX + r4[1] * 0.25, RY, lerp(pin.position.z, m[0] ? NE / 2 : m[2] ? -NE / 2 : 0, EZ));
    const f = V(rails[s.sel].position.x, RY + 0.42, (s.sel - 1) * ZS); lev.pf = (lev.pf || f.clone()).lerp(f, EZ); const d = piv.clone().sub(lev.pf).normalize(), top = piv.clone().addScaledVector(d, 1.75); lev.position.copy(lev.pf); lev.quaternion.setFromUnitVectors(V(0, 1), d); stick.scale.y = top.distanceTo(lev.pf); knob.position.copy(top);
    lab.put('gb-say', jam ? `<b>卡死</b>：${on.map(k => k === 'R' ? '倒檔' : k + ' 檔').join('和 ')}同時接合，輸出軸不可能同時有兩種轉速。實車會打滑、熄火或損壞。` : st4.bump ? '推不動：鋼珠嵌在這根軸的凹槽裡。先把另一根退回空檔。' : on.length ? `${on[0] === 'R' ? '倒檔' : on[0] + ' 檔'}接合。${hasL ? '另外兩根撥叉軸被鋼珠鎖住。' : '沒有互鎖，另外兩根還能推。'}` : '空檔：三根軸都在中間，選哪一根都推得動。'); }

  // ==================== 5 倒檔 ====================
  const G5 = grp(), i5 = axle(G5, -1.7), o5 = axle(G5, 1.7), f5 = axle(G5, 1.7), id5 = axle(G5, 0); splined(i5, 0.18, -4, 3, C.in); splined(o5, 0.18, -2.4, 4.6, C.out);
  gear(i5, 24, M1, 0.42, C.in, -1.6); const gF = gear(f5, 44, M1, 0.42, C.free, -1.6, 1), c5 = collar(o5, -0.75); gear(i5, 18, M1, 0.42, C.in, 1.2); gear(o5, 36, M1, 0.42, C.out, 1.2); let idG = null, idZ = 0; const idS = mesh(rod(0.12, 0.6, 2.7), C.dark, { parent: id5.holder }), wh = grp(o5); wh.position.z = 4.2; mesh(new THREE.TorusGeometry(1.0, 0.3, 14, 48), C.tyre, { parent: wh }); mesh(new THREE.BoxGeometry(1.7, 0.16, 0.16), C.out, { parent: wh }); mesh(new THREE.BoxGeometry(0.16, 1.7, 0.16), C.out, { parent: wh }); void idS;
  for (const x of [-3.5, 3.1]) { stand(G5, x, x < 0 ? -1.7 : 1.7, -4); foot(G5, x, -4); }
  const T5 = [turnArrow(i5.holder, 1.4, C.force, -2.5), turnArrow(id5.holder, 1.9, C.force, 1.62), turnArrow(o5.holder, 1.6, C.force, 4.7)], st5 = { a: 0, o: 0, id: 0, x: 2.35, w: 0, on: null, k: 0, e: 0, y: 0, z: 0 };
  const L5 = { i: label('輸入軸', pt(G5, -3.1, -1)), d: label('', pt(id5.holder, 0, 0, 0)), o: label('', pt(G5, 4.5, 3.95)) };
  function build5() { if (idZ === s.zi) return; idZ = s.zi; if (idG) { idG.removeFromParent(); idG.traverse(o => o.geometry && o.geometry.dispose()); } idG = gear(id5, idZ, M1, 0.42, C.cnt, st5.x); let x0 = 0; lab.drag(idG, { cursor: 'ew-resize', start: p => { x0 = p.x; }, move: p => { const d = p.x - x0; if (d > 0.35 && s.dir === 'R') { s.dir = 'N'; lab.sync(); x0 = p.x; } else if (d < -0.35 && s.dir !== 'R') { s.dir = 'R'; lab.sync(); x0 = p.x; } } }); [st5.y, st5.z] = tri(3.4, 18, idZ, 36, M1); id5.holder.position.set(0, -1.7 + st5.y, st5.z); }
  function tick5(dt, run) { build5(); const real = Math.max(dt, run), w = W(700); st5.a += run * w; i5.rotation.z = st5.a; f5.rotation.z = drive(st5.a, 24, 44); const R = s.dir === 'R', F = s.dir === 'F'; st5.x = lerp(st5.x, R ? 1.2 : 2.35, EZ); idG.position.z = st5.x; c5.position.z = lerp(c5.position.z, F ? -1.6 + 0.59 : -0.75, EZ);
    const fa = Math.atan2(st5.y, -st5.z), fb = Math.atan2(3.4 - st5.y, st5.z), inR = R && st5.x < 1.6, inF = F && c5.position.z < -0.98; st5.id = drive(st5.a, 18, idZ, fa); if (st5.x < 1.62) id5.rotation.z = st5.id;
    const tgt = inR ? drive(st5.id, idZ, 36, fb) : inF ? f5.rotation.z : null, md = inR ? 'R' : inF ? 'F' : null; if (!md) { st5.on = null; st5.w *= Math.exp(-run * 2); st5.o += st5.w * run; } else { if (st5.on !== md) { st5.on = md; const p = inR ? TAU / 36 : PD; st5.k = near(st5.o - tgt, p, inR ? 0 : PD / 2); st5.e = st5.o - tgt - st5.k; } st5.e *= Math.exp(-real * 12); st5.o = tgt + st5.k + st5.e; st5.w = inR ? w / 2 : -w * 24 / 44; } o5.rotation.z = st5.o; paint(gF, inF ? C.out : C.free);
    T5[0].set(1); T5[1].set(inR ? -1 : 0); T5[2].set(inR ? 1 : inF ? -1 : 0); L5.d.at.position.set(0, Math.max(2.35, 0.1 * idZ / 2 + 0.4), 1.6); L5.d.set(`惰輪 <b>${idZ} 齒</b>`); L5.o.set(inR ? '<b>後退</b>' : inF ? '<b>前進</b>' : '空檔');
    lab.put('gb-ri', '2.00'); lab.put('gb-way5', inR ? '和輸入軸相同' : inF ? '和輸入軸相反' : '—'); lab.put('gb-say', inR ? `輸入軸 → 惰輪 → 輸出軸，經過兩次嚙合，方向反了兩次。惰輪 ${idZ} 齒，齒輪比仍是 36 ÷ 18 = 2。` : inF ? '兩個齒輪直接嚙合，方向反一次。惰輪滑開，不接觸。' : '兩邊都沒有接合，輸出軸不受帶動。'); }

  // ==================== 6 曳引機 3 × 2（CAD） ====================
  const GT = grp(), KT = 2.3, ST = grp(GT), T = {}; ST.scale.setScalar(KT); ST.rotation.y = Math.PI; ST.position.set(-8.05 * KT, 2.7 * KT, 0); const YI = -2.41, YC = -2.99, LT = {}, stT = { a: 0, c: 0, m: 0 };
  function buildT(c) { const at = y => grp(ST, 0, y, 0), M = (p, n, col) => mesh(c.geometry(n), col, { parent: p }); T.in = at(YI); T.cnt = at(YC); T.main = at(YI); M(T.in, 'input_shaft', C.in); M(T.cnt, 'counter_shaft', C.cnt); M(T.main, 'main_shaft', C.out); M(T.in, 'hub_sRg', C.in); M(T.main, 'hub_s1R', C.out); T.g = {}; T.f = {};
    for (const k of ['inH', 'inL', 'm1', 'm2', 'm3', 'mR']) { T.f[k] = at(YI); T.g[k] = M(T.f[k], k, C.free); } for (const k of ['cH', 'cL', 'c1', 'c2', 'c3', 'cR']) M(T.cnt, k, C.cnt);
    T.s = { sRg: grp(T.in), s23: grp(T.main), s1R: grp(T.main) }; M(T.s.sRg, 'sleeve_sRg', C.slv); M(T.s.s23, 'sync_sleeve', C.slv); M(T.s.s1R, 'sleeve_s1R', C.slv); const h = grp(T.main); h.position.x = SLV.s23.x; M(h, 'sync_hub', C.out);
    LT.r = label('副變速', pt(ST, SLV.sRg.x, YI + 0.62, 0)); LT.m = label('主變速', pt(ST, -8.45, YI + 0.72, 0)); LT.i = label('', pt(ST, -6.25, YI + 0.3, 0)); LT.c = label('', pt(ST, -6.5, YC - 0.35, 0)); LT.o = label('', pt(ST, -10.4, YI + 0.3, 0)); }
  const gT = () => Object.keys(SEL).find(k => SEL[k][0] === s.rg && SEL[k][1] === s.mg);
  const vOf = (g, n) => s.mach === 'tr' ? n / (GEAR_I[g] * TR.fin) * TAU * TR.r * 0.06 : n / (CAR_I[g] * CAR_F) * TAU * CAR.r * 0.06;
  function tick6(dt, run) { const tr = s.mach === 'tr', g = tr ? gT() : s.cg, L = tr ? ['1', '2', '3', '4', '5', '6'] : ['1', '2', '3', '4', '5'], n = s.n6, v = vOf(g, n);
    if (tr && cad) { const [r, m] = SEL[g], d = run * W(n) * 1.2, dc = d / RANGE[r]; stT.a += d; stT.c += dc; stT.m += dc / MAIN[m]; T.in.rotation.x = -stT.a; T.cnt.rotation.x = stT.c; T.main.rotation.x = -stT.m; T.f.inH.rotation.x = -stT.c * RANGE.H; T.f.inL.rotation.x = -stT.c * RANGE.L; for (const k of ['1', '2', '3']) T.f['m' + k].rotation.x = -stT.c / MAIN[k]; T.f.mR.rotation.x = stT.c / MAIN.R;
      const to = { sRg: SLV.sRg.to[r], s23: m === '1' ? SLV.s23.x : SLV.s23.to[m], s1R: m === '1' ? SLV.s1R.to['1'] : SLV.s1R.x }; for (const k in to) T.s[k].position.x = T.s[k].position.x ? lerp(T.s[k].position.x, to[k], EZ) : to[k]; for (const k in T.g) paint(T.g[k], k === 'in' + r ? C.in : k === 'm' + m ? C.out : C.free); LT.i.set(`輸入軸 <b>${fmt(n)}</b>`); LT.c.set(`副軸 <b>${fmt(n / RANGE[r])}</b>`); LT.o.set(`主軸 <b>${fmt(n / GEAR_I[g])} rpm</b>`); }
    if (!tr) { const t = [0, 0, 0], [j, d] = railOf[g]; t[j] = d; for (let i = 0; i < 3; i++) r4[i] = lerp(r4[i], t[i], EZ); carBox(run, n / 5, r4, false); }
    lab.put('gb-v', `${fmt(v, 1)} km/h`); const I = tr ? GEAR_I : CAR_I, hi = L[L.length - 1], ix = L.indexOf(g), nx = L[ix + 1], nm = tr ? 2200 : 8000; lab.put('gb-sp', `${fmt(I['1'] / I[hi], 1)} 倍`);
    lab.put('gb-say', (tr ? `副變速 ${fmt(RANGE[s.rg], 2)} × 主變速 ${fmt(MAIN[s.mg], 2)} = ${fmt(I[g], 2)}，這是 <b>${g} 檔</b>。` : '') + (nx ? `在 ${fmt(nm)} rpm 換到 ${nx} 檔，引擎會掉到 ${fmt(Math.round(nm * I[nx] / I[g] / 10) * 10)} rpm。` : '最高檔。'));
    const xm = tr ? 25 : 320, ym = tr ? 2400 : 8500; plot(lab.q('gb-cv6'), { x: [0, xm], y: [0, ym], xt: tr ? [0, 5, 10, 15, 20, 25] : [0, 100, 200, 300], yt: tr ? [0, 1500, 2200] : [0, 4000, 8000], yl: '引擎 rpm', xl: '車速 km/h', s: L.map(k => ({ p: [[0, 0], [vOf(k, nm), nm]], c: k === g ? '#e8590c' : '#9aa5b1', w: k === g ? 3 : 1.6 })), dots: [[v, n, '#e8590c']] }); }
  function body6() { const b = lab.q('gb-b6'); if (!b) return; b.innerHTML = B6[s.mach](); const tr = s.mach === 'tr'; GT.visible = tr; GC.visible = !tr; s.n6 = tr ? 1500 : 6000; r4.fill(0); for (const k in LT) LT[k].on = tr;
    lab.bindSeg('gb-rg', () => s.rg, v => { s.rg = v; }); lab.bindSeg('gb-mg', () => s.mg, v => { s.mg = v; }); lab.bindSeg('gb-cg', () => s.cg, v => { s.cg = v; }); lab.bind('gb-n6', () => s.n6, v => `${fmt(v)} rpm`, v => { s.n6 = v; }); lab.frame(); }

  // ==================== 共用 ====================
  function shot(k) { return [{ c: [0.2, -0.2, 0], w: 9.8, h: 10, dir: [0.45, 0.3, 1] }, { c: [0.4, 0, 0], w: 9, h: 9, dir: [0.5, 0.28, 1] }, { c: [0, 0, 0], w: lerp(6.4, 13, s.ex), h: 6.2, dir: [0.62, 0.42, 1] }, s.view === '1' ? { c: [IX - 0.1, RY, 0], w: 3, h: 2.5, dir: [0.35, 1.5, 0.8] } : { c: [0.4, 1.5, 0], w: 12.6, h: 12.4, dir: [0.42, 0.34, 1] }, { c: [0.7, -0.3, 0.4], w: 10.6, h: 10, dir: [0.75, 0.3, 1] }, s.mach === 'tr' ? { c: [1.1, 0, 0], w: 13.2, h: 4.8, dir: [0.35, 0.34, 1] } : { c: [0.2, -0.2, 0], w: 11.6, h: 9.4, dir: [0.42, 0.3, 1] }][k]; }
  function enter(k) { G1.visible = k === 0; G2.visible = k === 1; G3.visible = k === 2; GC.visible = k === 3; G4.visible = k === 3; G5.visible = k === 4; GT.visible = false; for (const n in L3) L3[n].on = false; for (const n in LT) LT[n].on = false; lab.setCut(k === 2 ? CUT : k === 3 && s.view === '1' ? CUT4 : []);
    if ((k === 2 || k === 5) && !cad && !msg.on) { msg.on = true; loadDrivetrain().then(c => { build3(c); buildT(c); cad = c; msg.on = false; if (lab.step !== 5 || s.mach !== 'tr') for (const n in LT) LT[n].on = false; lab.dirty(); }).catch(e => { console.error('gearbox CAD', e); msg.set('零件模型讀取失敗，請重新整理。'); }); }
    const rpm = v => `${fmt(v)} rpm`, pc = v => fmt(v * 100) + '%';
    if (k === 0) { lab.bindSeg('gb-g1', () => s.g1, v => { s.g1 = +v; }); lab.bind('gb-n1', () => s.n1, rpm, v => { s.n1 = v; }); floor(0, 9, -4.28); }
    if (k === 1) { const ld = () => lab.put('gb-lead', LEAD[s.way]); s.u = 0; st2.u = 0; st2.on = false; lab.bindSeg('gb-way', () => s.way, v => { s.way = v; s.u = 0; s.nIn = 900; s.nSh = 400; st2.on = false; ld(); lab.sync(); }); ld(); lab.bind('gb-u', () => s.u, pc, v => { s.u = v; }); lab.bind('gb-ni', () => s.nIn, rpm, v => { if (!st2.on) s.nIn = v; }); lab.bind('gb-ns', () => s.nSh, rpm, v => { s.nSh = v; }); floor(0.3, 8, -3.68); }
    if (k === 2) { s.play3 = !lab.reduce; s.p = 0; lab.bind('gb-p', () => s.p, pc, v => { s.play3 = false; s.p = v; }); lab.bind('gb-f', () => s.F, v => `${fmt(v)} N`, v => { s.F = v; if (s.p >= 0.35) { s.p = 0.3; s.play3 = true; } }); lab.bind('gb-ex', () => s.ex, pc, v => { s.ex = v; lab.frame(); }); floor(0, 9, -2.9); }
    if (k === 3) { lab.bindSeg('gb-gr', () => { const o = gearNow(); return o.length > 1 ? '' : o[0] || 'N'; }, v => { if (v === 'N') { s.rail = [0, 0, 0]; return; } const [j, d] = railOf[v]; if (s.lock === '1') s.rail = [0, 0, 0]; setRail(j, d); }); lab.bindSeg('gb-lk', () => s.lock, v => { s.lock = v; if (v === '1' && gearNow().length > 1) s.rail = [0, 0, 0]; lab.sync(); }); lab.bindSeg('gb-vw', () => s.view, v => { s.view = v; lab.setCut(v === '1' ? CUT4 : []); lab.frame(); }); floor(0, 11, -4.08); }
    if (k === 4) { lab.bindSeg('gb-dir', () => s.dir, v => { s.dir = v; }); lab.bind('gb-zi', () => s.zi, v => `${fmt(v)} 齒`, v => { s.zi = v; }); build5(); floor(0.6, 10, -4.08); }
    if (k === 5) { lab.bindSeg('gb-mc', () => s.mach, v => { s.mach = v; body6(); }); floor(0, 11, s.mach === 'tr' ? -3 : -4.08); body6(); } syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn primary cl-next" hidden>↻ 換檔</button><button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const nx = bar.querySelector('.cl-next'), bp = bar.querySelector('.eg-play'), syncBar = () => { bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); nx.hidden = lab.step !== 2; }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; if (!s.play) s.play3 = false; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame()); nx.addEventListener('click', () => { s.p = 0; st3.hold = 0; s.play3 = true; s.play = true; syncBar(); lab.sync(); });
  let last = '', settle = 0;
  function tick(dt) { EZ = 1 - Math.exp(-12 * Math.max(dt, 0.012)); const k = lab.step, run = s.play ? dt : 0; [tick1, tick2, tick3, tick4, tick5, tick6][k](dt, run); const sig = JSON.stringify(s) + [cad ? 1 : 0, st1.a, st2.t, st3.m, stC.a, st5.a, stT.a].join(); if (sig !== last || st4.bump) { last = sig; settle = 40; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.GEARBOX_LAB = { s, lab, Q, st2, setRail };   // 測試用
}
void term;
