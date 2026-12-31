// 原理圖鑑｜電磁力（第 3 層理論頁，#magnet、data-goto="magnet:步驟"）
// 1 磁鐵與磁力線（鐵粉板）→ 2 電流生磁（直線、線圈、鐵芯）→ 3 通電導線受力（銅線鞦韆）→ 4 磁鐵掃過線圈生電 → 5 反電動勢（軌道上的銅棒）
// 只用磁鐵、銅線、鐵粉示範；電刷、繞組、換相在 #motor。單位：1 場景單位 = 1 cm（第 5 步另計）。
// 顏色：紅 = N、藍 = S、紫 = 磁場、黃 = 電流、綠 = 受力、橘 = 可以拖的東西。
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, seg, gloss } from './lab-kit.js?v=1500';
import { NOW, bo, pt as P, take, todo, tracker, why } from './explain.js?v=1500';
import * as G from './part-geo.js?v=1500';
import { bent, wire } from './motor-geo.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, MU0 = 4e-7 * Math.PI;
const C = { N: '#e5484d', S: '#3b8fd6', B: '#7048e8', I: '#f2c12e', F: '#2f9e44', cu: '#c9793f', steel: '#c9d1da', cast: '#59616c', bed: '#aab4bf', wood: '#c79a62', wood2: '#a87c4a', brass: '#c79a3c', hand: '#e8590c', iron: '#4a525d', core: '#8a94a0', paper: '#f4f5f3' };
// ---------- 數值 ----------
const EARTH = 45e-6;                                              // 地磁，臺灣約 45 µT（估計值）
const BR = 0.4, MAG = { L: 5, w: 1.5 };                           // 條形磁鐵：5 × 1.5 × 1.5 cm，剩磁 0.4 T（鐵氧體，估計值）
const COIL = { n: 12, L: 6, R: 1.2 }, CORE = 10;                  // 第 2 步：12 圈、長 6 cm、半徑 1.2 cm；鐵芯加強 10 倍（估計值）
const SW = { L: 0.05, m: 0.005 };                                 // 第 3 步：磁場裡的銅線長 5 cm、重 5 g
const IND = { R: 1.6 };                                           // 第 4 步：線圈半徑 1.6 cm
const RAIL = { BL: 0.1, R: 0.05, m: 0.05 };                       // 第 5 步：B 0.5 T × 棒長 0.2 m、電阻 0.05 Ω、棒重 50 g（示例值）
const s = { arr: 'one', gap: 3, kind: 'wire', I2: 10, I3: 5, B3: 100, N: 200, spd: 1, V: 0.3, load: 0.1, play: true };

const go = (h, k, t) => `<a href="#${h}" data-goto="${h}:${k}">${t}</a>`;
const SRC = { a: '延伸閱讀（尚未逐條核對原文）：OpenStax <i>University Physics</i> Vol. 2，第 11–13 章（磁力、磁場的來源、電磁感應）' };
const cv = (id, l) => `<canvas class="lab-cv" id="${id}" role="img" aria-label="${l}"></canvas>`, key = a => `<div class="lab-key">${a.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`;

const STEPS = [
  { s: '磁力線', t: '磁鐵與磁力線', src: [SRC.a, '磁鐵尺寸 5 × 1.5 × 1.5 cm、剩磁 0.4 T，為估計值；磁場由兩端的磁極面積分算出'],
    html: () => `${take('磁場有方向，也有強弱。指北針指的是方向，磁力線擠得密的地方磁場強。')}
      <p>板子上撒了鐵粉，沿著磁場排成弧線，從${P('mag', '磁鐵', C.N)}的 N 極出來、回到 S 極，叫磁力線（field line）。${P('comp', '指北針', C.hand)}的讀數，是它所在位置的磁場強度。</p>
      ${todo([{ do: '把指北針拖到磁鐵旁邊', see: '磁力線變密，讀數從 6.5 升到 10 mT 以上。' }, { do: '磁鐵切到「N 對 S」，縫縮到 1 cm', see: '縫裡的磁力線筆直通過，讀數約 184 mT。' }, { do: '切到「N 對 N」', see: '兩邊的磁力線互相推開，縫中間的磁場接近 0。' }])}${NOW}
      ${box(seg('mg-arr', '磁鐵', [['one', '一支'], ['ns', 'N 對 S'], ['nn', 'N 對 N']]) + ctl('mg-gap', '兩支之間的縫', 1, 5, 0.1))}
      ${res([['mg-b1', '指北針處的磁場'], ['mg-e1', '相當於地磁的']])}
      ${why('距離拉遠，磁場為什麼很快變弱', `<p>N 極和 S 極的作用方向相反。離得遠，兩極到你的距離差不多，效果大部分互相抵消，剩下的很少。距離加倍，磁場大約只剩八分之一。所以${go('motor', 7, '馬達')}的磁鐵和線圈之間，只留很窄的縫。</p>`)}`,
    adv: { has: '符號、單位', html: () => `${gloss([['B', '磁通密度（magnetic flux density，T），平常說的磁場強度。1 T = 1000 mT = 1,000,000 µT。'], ['地磁', `臺灣約 ${EARTH * 1e6} µT（估計值）。`], ['N、S', '磁力線從 N 極出來、回到 S 極，在磁鐵內部接成一圈。']])}<p class="small">離磁鐵夠遠以後，距離加倍，磁場剩大約八分之一。</p>` } },
  { s: '電流生磁', t: '電流也會生出磁場', src: [SRC.a, '鐵芯加強 10 倍為估計值，棒子的粗細長短不同，倍數也不同'],
    html: () => `${take('電流周圍會產生磁場。導線繞成線圈，再放進鐵芯，磁場就會加強。')}
      <p>${P('cu', '銅線', C.cu)}通電以後，鐵粉繞著它排成圓圈，${P('comp', '指北針', C.hand)}也跟著轉向。銅本身吸不住磁鐵，磁場來自電流，電流停止，磁場就消失。</p>
      ${todo([{ do: '電流調到 0', see: '鐵粉散亂，指北針只受地磁影響。' }, { do: '電流 10 A，切到「線圈」，把指北針拖進線圈中間', see: '每一圈的磁場加在一起，讀數約 2.3 mT。' }, { do: '切到「線圈＋鐵芯」', see: '指北針移到右端，那裡的磁場從 0.2 變成 2.0 mT，強了 10 倍（估計值）。' }])}${NOW}
      ${box(seg('mg-kind', '銅線', [['wire', '一條直線'], ['coil', '線圈'], ['core', '線圈＋鐵芯']]) + ctl('mg-i2', '電流', -10, 10, 0.5))}
      ${res([['mg-b2', '指北針處的磁場'], ['mg-e2', '相當於地磁的']])}
      ${why('線圈和鐵芯為什麼能加強磁場', `<p>線圈每一圈在中間產生的磁場方向相同，會全部加起來。鐵的內部有許多小區域，各自像一顆小磁鐵，平常方向混亂。放進線圈以後，它們轉向同一個方向，加上自己的磁場。電流反向，N 極和 S 極就對調。</p>`)}`,
    adv: { has: '公式、符號表', html: () => `<div class="fx"><span class="main">B<sub>直線</sub> = μ<sub>0</sub> I ÷ (2π r)　　B<sub>線圈中央</sub> ≈ μ<sub>0</sub> N I ÷ ℓ</span></div>${gloss([['μ<sub>0</sub>', '真空磁導率（permeability），4π × 10⁻⁷ T·m/A。'], ['I', '電流（current，A）。'], ['r', '離導線的距離（m）。'], ['N, ℓ', `線圈的圈數與長度：這裡 ${COIL.n} 圈、${COIL.L} cm。`]])}<p class="small">10 A 的直導線在 2 cm 外約 0.1 mT，已經超過地磁，所以無人機的${go('sensor', 6, '磁力計')}要離電源線遠一點。右手握住導線，拇指指電流，四指彎的方向就是磁場的方向。導線旁的電流如果一直來回變，磁場的變化會往外傳出去，天線發射訊號靠的就是這個。</p>` } },
  { s: '導線受力', t: '通電的導線會被推開', src: [SRC.a, '銅線在磁場裡的長度 5 cm、重 5 g，為示例值；兩條吊線的重量不計'],
    html: () => `${take('通電的導線在磁場裡會受力，方向同時垂直於電流和磁場。')}
      <p>${P('swing', '銅線', C.cu)}掛在上下兩塊${P('mg3', '磁鐵', C.N)}之間，可以擺動。紫色箭頭是磁場，黃色是電流，綠色是推力，叫勞侖茲力（Lorentz force）。</p>
      ${todo([{ do: '電流調到 10 A', see: '推力從 25 升到 50 mN，銅線擺得更遠。' }, { do: '電流調到 −10 A', see: '推力大小相同，方向相反，銅線擺向另一邊。' }, { do: '磁鐵的磁場加到 150 mT', see: '同樣的電流，推力升到 75 mN。' }])}${NOW}
      ${box(ctl('mg-i3', '電流', -10, 10, 0.5) + ctl('mg-b3', '磁鐵的磁場', 20, 150, 5))}
      ${cv('mg-cv3', '推力隨電流變化')}${key([[C.F, '推力'], [C.hand, '現在的位置']])}
      ${why('推力為什麼這麼小', `<p>磁場會把移動中的電荷推向側面，整條導線的推力就是這些力的總和。電流、磁場、導線長度，任何一個加倍，推力就加倍。5 A 只有 25 mN，大約是 2.5 g 的重量。所以${go('motor', 7, '馬達')}要用很多圈導線和很強的磁鐵。</p>`)}`,
    adv: { has: '公式、符號表、右手定則', html: () => `<div class="fx"><span class="main">F = B · I · L</span></div>${gloss([['F', '推力（force，N），也叫勞侖茲力（Lorentz force）。'], ['B', '磁通密度（T）。'], ['I', '電流（A）。'], ['L', '在磁場裡的線長（m）：0.05。']])}<p class="small">右手四指指電流，彎向磁場，拇指就是推力的方向。鞦韆停住的角度由推力和重量決定：tan θ = F ÷ (m g)。</p>` } },
  { s: '感應', t: '磁鐵掃過線圈會發電', src: [SRC.a, '磁鐵同第 1 步；線圈半徑 1.6 cm，當成很薄的一圈'],
    html: () => `${take('穿過線圈的磁場改變時，線圈會產生電壓。變化得快，電壓就高。')}
      <p>把${P('car', '磁鐵', C.N)}推進${P('coil', '線圈', C.cu)}，${P('mt', '電表', '#2f3740')}的指針擺向一側，抽出來就擺向另一側。線圈沒有接電池，電壓完全來自磁場的變化，這個現象叫電磁感應（induction）。</p>
      ${todo([{ do: '抓住磁鐵，推進去，再快速抽出來', see: '兩個方向的電壓相反。動作快，指針擺得遠。停住不動，電壓是 0。' }, { do: '圈數加到 400', see: '電壓的峰值從約 166 升到 332 mV，加倍。' }, { do: '自動來回的快慢調到 2 倍', see: '磁場變化得更快，峰值再加倍。' }])}${NOW}
      ${box(ctl('mg-n', '線圈圈數', 50, 400, 10) + ctl('mg-spd', '自動來回的快慢', 0.5, 2, 0.1))}
      ${cv('mg-cv4', '線圈電壓隨時間變化')}${key([[C.hand, '線圈電壓']])}
      ${why('為什麼一定要有變化', `<p>磁鐵停在線圈裡，穿過線圈的磁場再強也不產生電壓。磁鐵移動時，穿過線圈的磁通量（magnetic flux）改變，才推動線圈裡的電荷。每一圈都產生同樣的電壓，圈數加倍，總電壓也加倍。發電機就是讓磁鐵一直轉，磁場不停改變。</p>`)}`,
    adv: { has: '公式、符號表', html: () => `<div class="fx"><span class="main">e = −N · ΔΦ ÷ Δt</span></div>${gloss([['e', '感應電壓，也叫感應電動勢（electromotive force，V）。'], ['N', '圈數。'], ['Φ', '磁通量（magnetic flux，Wb）：穿過線圈的磁場 × 面積。'], ['Δt', '花的時間（s）。']])}<p class="small">負號的意思是：感應出來的電流會生出磁場，去抵抗原來的變化。畫面速度放慢為十分之一，電壓以實際速度計算。</p>` } },
  { s: '反電動勢', t: '跑起來以後的反向電壓', src: [SRC.a, '磁場 0.5 T、棒長 0.2 m、電阻 0.05 Ω、棒重 50 g，為示例值；不計摩擦與軌道的電阻'],
    html: () => `${take('導體在磁場裡移動，會產生和電源相反的電壓，跑得快，電流就變小。')}
      <p>${P('bar', '銅棒', C.cu)}橫放在兩根${P('rail', '軌道', C.brass)}上，接到${P('bt', '電池', '#3b4652')}。有電流時，磁場推著它跑。它移動時切過磁場，自己也產生電壓，方向和電池相反，叫反電動勢（back-EMF）。</p>
      ${todo([{ do: '往回拉的負載加到 0.30 N', see: '速度從 2.5 降到 1.5 m/s，電流從 1 升到 3 A。' }, { do: '負載調到「推著跑」0.15 N', see: '速度超過 3 m/s，電流反向，替電池充電，變成發電機。' }])}${NOW}
      ${box(ctl('mg-v', '電池電壓', 0.1, 0.4, 0.01) + ctl('mg-load', '往回拉的負載', -0.2, 0.4, 0.01))}
      ${cv('mg-cv5', '電流隨速度變化')}${key([['#3b6fd6', '電流'], ['#868e96', '扛住負載需要的電流'], [C.hand, '現在的位置']])}
      ${why('速度為什麼會停在一個值', `<p>速度增加，反電動勢升高，電池剩下能推動電流的電壓變少，推力也變小。推力降到剛好等於負載，就不再加速。負載加重時，銅棒先慢下來，反電動勢降低，電流增加，推力就補回來。馬達的轉速和電流也是這樣決定的。</p>`)}`,
    adv: { has: '公式、能量', html: () => `<div class="fx"><span class="main">e = B · L · v　　I = (V − e) ÷ R</span></div>${gloss([['e', '反電動勢（V）。'], ['v', '銅棒的速度（m/s）。'], ['V, R', '電池電壓（V）與整圈的電阻（Ω）：0.05。'], ['B · L', '磁場 × 棒長：0.1 V 每 m/s，也剛好是 0.1 N 每安培。']])}<p class="small">e × I 這部分電功率，等於推力 × 速度，全部變成了動作；剩下的 I² × R 變成熱。所以每安培推多少力，和每 m/s 生多少電壓，會是同一個數字。畫面放慢為四分之一。</p>` } },
];

const $c = document.getElementById('mgcanvas'); if ($c) firstVisit('magnet', init);

function init() {
  const lab = createLab({ view: 'magnet', canvas: 'mgcanvas', info: 'mginfo', eyebrow: '理論 · 電磁', title: '電磁力', concept: 'magnet', steps: STEPS, enter, tick, shot,
    parts: { mag: () => [m1, m2], comp: () => [comp], cu: () => [gW, gC], swing: () => [swing], mg3: () => [mg3], car: () => [car], coil: () => [coil4], mt: () => [mt], bar: () => [bar5], rail: () => [rail5], bt: () => [bt] } });
  const { scene, mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, pt = (p, x, y, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const YF = -3.9, shade = contactShadow(scene, { w: 1, d: 1, opacity: 0.7 }), floor = (x, w, y, d = 5) => { shade.position.set(x, y, 0); shade.scale.set(w, d, 1); };
  const matte = c => { const m = lab.mat(c).clone(); m.metalness = 0; m.roughness = 0.85; m.envMapIntensity = 0.6; return m; }, M = (g, c, p, o = {}) => mesh(g, c, { parent: p, ...o }), MM = (g, c, p, o) => { const m = M(g, c, p, o); m.material = matte(c); return m; };
  function arrow(color, parent, r = 0.09) { const g = grp(parent), a = M(new THREE.CylinderGeometry(r, r, 1, 18).translate(0, 0.5, 0), color, g), h = M(new THREE.ConeGeometry(r * 2.6, r * 5.5, 24).translate(0, r * 2.75, 0), color, g); g.set = (p, d, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), d); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > r * 6; }; return g; }
  // 條形磁鐵：兩截上色，字印在正面
  const letter = t => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.font = '700 92px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, 64, 70); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: x, transparent: true })); m.raycast = () => {}; return m; };
  function magnet(p, L = MAG.L, w = MAG.w, d = MAG.w) { const g = grp(p); for (const k of [1, -1]) { MM(G.block(L / 2, w, d, 0.07, 0.07).translate(k * L / 4, 0, 0), k > 0 ? C.N : C.S, g); const t = letter(k > 0 ? 'N' : 'S'); t.position.set(k * L * 0.34, 0, d / 2 + 0.012); t.scale.setScalar(w * 0.62); g.add(t); g[k > 0 ? 'tn' : 'ts'] = t; } return g; }
  // 沿路徑跑的電流小箭頭
  function flow(p, pts, n, r = 0.13, closed = true) { const P = pts.map(q => V(...q)), L = [0]; if (closed) P.push(P[0].clone()); for (let i = 1; i < P.length; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1])); const T = L.at(-1), g = new THREE.ConeGeometry(r, r * 2.6, 14), a = Array.from({ length: n }, () => M(g, C.I, p)); let u = 0; const d = V(0, 0);
    return { a, step(v) { u = ((u + v) % 1 + 1) % 1; a.forEach((m, i) => { const x = (u + i / n) % 1 * T; let k = 1; while (k < L.length - 1 && L[k] < x) k++; d.copy(P[k]).sub(P[k - 1]).normalize(); m.position.lerpVectors(P[k - 1], P[k], (x - L[k - 1]) / (L[k] - L[k - 1])); m.quaternion.setFromUnitVectors(V(0, 1), v < 0 ? d.negate() : d); }); }, show(on) { a.forEach(m => { m.visible = on; }); } }; }

  // ==================== 1、2 共用：立起來的鐵粉板與指北針 ====================
  const GB = grp(), BW = 13.6, BH = 7, H0 = 0;
  MM(G.block(BW, BH, 0.16, 0.18, 0.03).translate(0, H0, -0.08), C.paper, GB);
  M(G.merge(G.slab(G.rect(BW + 0.5, BH + 0.5, 0.3), -0.24, 0.06, { b: 0.05, seg: 2, holes: [G.rect(BW - 0.06, BH - 0.06, 0.14)] })), C.wood, GB);
  M(G.merge(...[-1, 1].map(k => G.merge(G.block(0.5, 0.55, 3.0, 0.1, 0.05).translate(k * 5, YF + 0.28, 0), G.plate(G.poly([[-1.05, YF + 0.5], [1.05, YF + 0.5], [0.32, YF + 1.25], [-0.32, YF + 1.25]], 0.05), k * 5 - 0.16, k * 5 + 0.16, { b: 0.03 })))), C.wood2, GB);
  const NF = 1700, fil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 5, 1), matte(C.iron), NF); fil.frustumCulled = false; fil.raycast = () => {}; fil.castShadow = false; GB.add(fil);
  const FP = []; { let q = 7; const R = () => (q = q * 16807 % 2147483647) / 2147483647, nx = 54, ny = Math.floor(NF / nx); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) FP.push([(-0.5 + (i + 0.1 + R() * 0.8) / nx) * (BW - 0.5), (-0.5 + (j + 0.1 + R() * 0.8) / ny) * (BH - 0.4), R() * Math.PI, 0.75 + R() * 0.6]); }
  fil.count = FP.length;
  // 指北針
  const comp = grp(GB, 4.6, 2.2, 0.02), nd = grp(comp, 0, 0, 0.24); M(G.alongZ(G.turned([[0, 0], [0.62, 0], [0.68, 0.06], [0.68, 0.3], [0.6, 0.34], [0.56, 0.3], [0.54, 0.1], [0, 0.1]], 0.015, { n: 56 })), C.hand, comp); { const f = MM(new THREE.CircleGeometry(0.54, 48).translate(0, 0, 0.112), '#ffffff', comp, { line: false }); f.castShadow = false; } M(G.merge(...Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(0.02, i % 3 ? 0.06 : 0.12, 0.01).translate(0, 0.47, 0.118).rotateZ(i / 12 * TAU))), '#5b6573', comp, { line: false });
  for (const k of [1, -1]) M(G.slab(G.poly([[-0.085, 0], [0.085, 0], [0, k * 0.46]], 0.004), -0.02, 0.02, { b: 0.006 }), k > 0 ? C.N : C.S, nd); M(G.alongZ(G.rod(0.05, -0.12, 0.05, 0.01)), C.brass, comp).position.z = 0.24;
  const Lc = label('', pt(comp, 0, -1.0, 0.3)), cp = { b: 0, a: 0, w: 0 };
  // 磁場（T）。磁鐵：兩端磁極面切成 3 × 3 小塊；圈：每圈 24 段的畢歐－沙伐定律。座標 cm
  const poles = m => { const o = []; for (const k of [1, -1]) for (const y of [-0.5, 0, 0.5]) for (const z of [-0.5, 0, 0.5]) o.push([m[0] + m[1] * k * MAG.L / 2, y, z, k * BR * (MAG.w / 3) ** 2 / (4 * Math.PI)]); return o; };
  const fieldQ = (Q, x, y) => { let a = 0, b = 0; for (const [px, py, pz, q] of Q) { const dx = x - px, dy = y - py, r2 = dx * dx + dy * dy + pz * pz + 0.02, k = q / (r2 * Math.sqrt(r2)); a += k * dx; b += k * dy; } return [a, b]; };
  const loops = Array.from({ length: COIL.n }, (_, i) => (i + 0.5) / COIL.n * COIL.L - COIL.L / 2);
  const fieldC = (x, y) => { let a = 0, b = 0; const n = 24, k0 = MU0 / (4 * Math.PI) * 100, R = COIL.R; for (const x0 of loops) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * TAU, c = Math.cos(t), q = Math.sin(t), dl = TAU / n * R, dx = x - x0, dy = y - R * c, dz = -R * q, r2 = Math.max(0.03, dx * dx + dy * dy + dz * dz), k = k0 * dl / (r2 * Math.sqrt(r2)); a += k * (-q * dz - c * dy); b += k * c * dx; } return [a, b]; };   // 每安培；電流方向 (0, −sin, cos) → B 朝 +x
  const fieldW = (x, y) => { const r2 = Math.max(0.05, x * x + y * y), k = MU0 / TAU * 100 / r2; return [-y * k, x * k]; };                 // 直線：電流朝觀眾
  let Q1 = [], unit = [], fk = '';
  const fieldAt = (x, y) => lab.step === 0 ? fieldQ(Q1, x, y) : (s.kind === 'wire' ? fieldW(x, y) : fieldC(x, y)).map(v => v * s.I2 * (s.kind === 'core' ? CORE : 1));
  const m1 = magnet(GB), m2 = magnet(GB); for (const m of [m1, m2]) m.position.z = 0.4;
  const O = new THREE.Object3D(), skip = (x, y) => lab.step === 0 ? [m1, m2].some(m => m.visible && Math.abs(x - m.position.x) < MAG.L / 2 + 0.1 && Math.abs(y) < MAG.w / 2 + 0.1) : s.kind === 'wire' ? Math.hypot(x, y) < 0.36 : s.kind === 'core' && Math.abs(x) < COIL.L / 2 + 0.8 && Math.abs(y) < 0.86;
  function setFil() { const k = [lab.step, s.arr, s.gap, s.kind, s.I2].join(); if (k === fk) return; fk = k; const u = [lab.step, s.arr, s.gap, s.kind].join(); if (u !== unit.k) { unit = FP.map(([x, y]) => lab.step === 0 ? fieldQ(Q1, x, y) : s.kind === 'wire' ? fieldW(x, y) : fieldC(x, y)); unit.k = u; }
    const g = lab.step === 0 ? 1 : s.I2 * (s.kind === 'core' ? CORE : 1), ref = lab.step === 0 ? 2.5e-4 : s.kind === 'wire' ? 1.6e-5 : 2.4e-5;
    FP.forEach(([x, y, a0, l], i) => { const [bx, by] = unit[i], b = Math.hypot(bx, by) * Math.abs(g), w = b / (b + ref); let a = Math.atan2(by, bx) - Math.PI / 2, d = ((a - a0) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2; O.position.set(x, y, 0.02); O.rotation.set(0, 0, a - d * (1 - w)); O.scale.set(1, skip(x, y) ? 0.0001 : l * lerp(0.6, 1.15, w), 1); if (skip(x, y)) O.scale.setScalar(0.0001); O.updateMatrix(); fil.setMatrixAt(i, O.matrix); }); fil.instanceMatrix.needsUpdate = true; }
  const showB = b => b >= 0.0995e-3 ? `${fmt(b * 1e3, b < 1e-3 ? 2 : b < 1e-2 ? 1 : 0)} mT` : `${fmt(b * 1e6)} µT`;
  function needle(dt) { const [bx, by] = fieldAt(comp.position.x, comp.position.y), b = Math.hypot(bx, by), want = Math.atan2(by + EARTH, bx) - Math.PI / 2; let d = ((want - cp.a) % TAU + TAU * 1.5) % TAU - Math.PI; cp.w += (d * 90 - cp.w * 9) * dt; cp.a += cp.w * dt; if (Math.abs(d) < 0.002 && Math.abs(cp.w) < 0.01) { cp.a = want; cp.w = 0; } if (lab.reduce) cp.a = want; nd.rotation.z = cp.a; Lc.set(`<b>${showB(b)}</b>`); const r = b / EARTH, q = lab.step ? '2' : '1'; lab.put('mg-b' + q, showB(b)); lab.put('mg-e' + q, r < 0.1 ? '幾乎沒有' : `${fmt(r, r < 10 ? 1 : 0)} 倍`); }
  lab.drag(comp, { start: p => { cp.d = [comp.position.x - p.x, comp.position.y - p.y]; }, move: p => { comp.position.x = clamp(p.x + cp.d[0], -BW / 2 + 0.8, BW / 2 - 0.8); comp.position.y = clamp(p.y + cp.d[1], -BH / 2 + 0.8, BH / 2 - 0.8); } });
  function place1() { const two = s.arr !== 'one', x = s.gap / 2 + MAG.L / 2; m2.visible = two; const S = two ? [[-x, 1], [x, s.arr === 'ns' ? 1 : -1]] : [[0, 1]]; [m1, m2].forEach((m, i) => { const q = S[i]; if (!q) return; m.position.x = q[0]; m.rotation.z = q[1] > 0 ? 0 : Math.PI; m.tn.rotation.z = m.ts.rotation.z = -m.rotation.z; }); Q1 = S.flatMap(poles); const w = document.getElementById('mg-gap'); if (w) w.closest('.ctl').style.opacity = two ? '' : 0.45; if (w) w.disabled = !two; }

  // 直接推磁鐵：改兩支之間的縫
  [m1, m2].forEach((m, i) => lab.drag(m, { on: () => lab.step === 0 && s.arr !== 'one', cursor: 'ew-resize', start: p => { m.d = [p.x, s.gap]; }, move: p => { s.gap = clamp(Math.round((m.d[1] + (p.x - m.d[0]) * (i ? 2 : -2)) * 10) / 10, 1, 5); place1(); lab.sync(); } }));

  // ---------- 第 2 步的銅線 ----------
  const G2 = grp(GB), gW = grp(G2), gC = grp(G2), Rw = 0.13;
  M(G.alongZ(G.rod(0.2, -2.4, 3.1, 0.03)), C.cu, gW); M(G.alongZ(G.tube(0.2, 0.36, -0.02, 0.1, 0.02, { n: 36 })), C.cast, gW, { line: false }); const fW = [0, 1, 2].map(() => M(G.alongZ(G.turned([[0.21, 0], [0.35, 0], [0.21, 0.55]], 0.01, { n: 28 })), C.I, gW)); let uW = 0;
  { const pts = [], n = COIL.n, st = COIL.L / n, x0 = -COIL.L / 2; for (let i = 0; i <= n * 20; i++) { const t = i / 20 * TAU; pts.push([x0 + i / 20 * st, -COIL.R * Math.cos(t), COIL.R * Math.sin(t)]); } const e = [[x0, -COIL.R, 0], [-x0, -COIL.R, 0]]; M(G.merge(wire([[x0 - 0.1, -3.1, 0.35], [x0 - 0.06, -2.2, 0.34], [x0 - 0.1, -1.5, 0.12], ...pts, [-x0 + 0.1, -1.5, 0.12], [-x0 + 0.06, -2.2, 0.34], [-x0 + 0.1, -3.1, 0.35]], Rw, n * 34, 12)), C.cu, gC);
    M(G.merge(...[-1, 1].map(k => G.at(G.alongZ(G.merge(G.rod(0.26, 0, 0.3, 0.03, { n: 6 }), G.rod(0.15, 0.3, 0.5, 0.02))), k * (COIL.L / 2 + 0.1), -3.1, 0.02))), C.brass, gC); void e; }
  const core = M(G.rod(0.78, -COIL.L / 2 - 0.7, COIL.L / 2 + 0.7, 0.06, { n: 56 }), C.core, gC); const polesL = [1, -1].map(k => label('', pt(gC, k * (COIL.L / 2 + 1.35), 0, 0.5), 'mg-pole'));
  const fC = Array.from({ length: COIL.n }, () => M(new THREE.ConeGeometry(0.2, 0.46, 14), C.I, gC));

  // ==================== 3 銅線鞦韆 ====================
  const G3 = grp(scene, 0, YF, 0), YP = 6.7, SL = 4.3, LZ = 2.5;
  M(G.block(10.4, 0.36, 6.6, 0.14, 0.06).translate(-0.9, 0.18, 0), C.wood, G3); M(G.merge(...[-1, 1].flatMap(k => [G.at(G.alongY(G.rod(0.13, 0, YP + 0.05, 0.02)), -5.0, 0.36, k * 2.95), G.at(G.alongY(G.turned([[0, 0], [0.42, 0], [0.42, 0.1], [0.24, 0.2], [0.24, 0.42], [0, 0.42]], 0.02, { n: 32 })), -5.0, 0.36, k * 2.95), G.at(G.rod(0.11, -0.25, 5.3, 0.02), -5.0, 0.36 + YP, k * 2.95), G.at(G.alongY(G.tube(0.13, 0.21, -0.18, 0.18, 0.02, { n: 28 })), -5.0, 0.36 + YP, k * 2.95)]), G.at(G.alongZ(G.rod(0.09, -2.95, 2.95, 0.02)), -5.0, 0.36 + YP * 0.62, 0)), C.steel, G3);
  M(G.merge(...[-1, 1].map(k => G.merge(G.block(0.42, 0.46, 0.74, 0.07, 0.03).translate(0, 0.36 + YP, k * 2.72), G.at(G.alongY(G.capScrew(0.12)), 0, 0.58 + YP, k * 2.95)))), C.brass, G3);
  // 上下兩塊磁鐵：N 在下、S 在上，磁場朝上；夾在 C 形鐵架裡
  const yW = 0.36 + YP - SL, mg3 = grp(G3), gp = 1.75, plate3 = (y, c) => MM(G.block(4.4, 0.62, 3.4, 0.08, 0.06).translate(0, y, 0), c, mg3); plate3(yW - gp - 0.31, C.N); plate3(yW + gp + 0.31, C.S); [[yW - gp - 0.31, 'N'], [yW + gp + 0.31, 'S']].forEach(([y, t]) => { const l = letter(t); l.position.set(-1.4, y, 1.712); l.scale.setScalar(0.55); mg3.add(l); });
  M(G.slab(G.poly([[-4.5, yW - gp - 1.0], [2.2, yW - gp - 1.0], [2.2, yW - gp - 0.62], [-4.05, yW - gp - 0.62], [-4.05, yW + gp + 0.62], [2.2, yW + gp + 0.62], [2.2, yW + gp + 1.0], [-4.5, yW + gp + 1.0]], 0.08), -1.3, 1.3, { b: 0.04, seg: 2 }), C.cast, mg3);
  mg3.position.z = 0; const swing = grp(G3, 0, 0.36 + YP, 0); M(bent([[0, 0, -LZ], [0, -SL, -LZ], [0, -SL, LZ], [0, 0, LZ]], 0.1, 0.3), C.cu, swing);
  const bL = []; for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of [-1, 0, 1]) { const a = arrow(C.B, G3, 0.04); a.x0 = x; a.z0 = z; bL.push(a); } const f3 = flow(swing, [[0, 0, LZ], [0, -SL, LZ], [0, -SL, -LZ], [0, 0, -LZ]], 7, 0.17, false), aF = arrow(C.F, G3, 0.11), L3 = { F: label('', pt(G3, 0, 0, 0), 'mg-f'), B: label('', pt(G3, 0, 0, 0)), I: label('', pt(G3, 0, 0, 0)) }, st3 = { a: 0, w: 0 };
  lab.drag(swing, { cursor: 'ew-resize', start: p => { st3.held = true; }, move: p => { st3.a = clamp(Math.atan2(p.x, YF + 0.36 + YP - p.y), -1.1, 1.1); st3.w = 0; }, end: () => { st3.held = false; } });
  function tick3(dt) { const F = s.B3 / 1000 * s.I3 * SW.L, want = Math.atan(F / (SW.m * 9.81)); if (!st3.held) { st3.w += ((want - st3.a) * 26 - st3.w * 2.6) * dt; st3.a += st3.w * dt; } if (!st3.held && Math.abs(want - st3.a) < 1e-4 && Math.abs(st3.w) < 1e-3) { st3.a = want; st3.w = 0; } if (lab.reduce && !st3.held) st3.a = want; const a = clamp(st3.a, -1.25, 1.25); swing.rotation.z = a; f3.show(Math.abs(s.I3) > 0.1); f3.step(s.I3 * 0.02 * (s.play ? dt : 0) * 1.4 || 1e-9 * Math.sign(s.I3));
    const x = Math.sin(a) * SL, y = 0.36 + YP - Math.cos(a) * SL; aF.set(V(x + Math.sign(F) * 0.14, y, 0), V(Math.sign(F) || 1, 0), 0.5 + Math.abs(F) * 1000 / 100 * 2.6 - (F ? 0 : 0.5)); L3.F.on = Math.abs(F) > 1e-4; L3.F.at.position.set(x + Math.sign(F) * (0.9 + Math.abs(F) * 22), y + 0.5, 0.2); L3.F.set(`推力 <b>${fmt(Math.abs(F) * 1000)} mN</b>`);
    bL.forEach(q => { const k = s.B3 / 200, h = 0.9 + 1.7 * k; q.set(V(q.x0, yW - gp + 0.12, q.z0), V(0, 1), h); }); L3.B.at.position.set(1.9, yW - gp + 0.4, 1.8); L3.B.set(`磁場 ${fmt(s.B3)} mT`); L3.I.on = Math.abs(s.I3) > 0.1; L3.I.at.position.set(x + 0.15, y - 0.1, LZ + 0.5); L3.I.set(`電流 ${fmt(Math.abs(s.I3), 1)} A`);
    plot(lab.q('mg-cv3'), { x: [-10, 10], y: [-105, 105], xt: [-10, -5, 0, 5, 10], yt: [-100, -50, 0, 50, 100], yl: '推力 mN', xl: '電流 A', s: [{ p: [[-10, -s.B3 * 0.5], [10, s.B3 * 0.5]], c: C.F }], dots: [[s.I3, F * 1000, C.hand]] }); }

  // ==================== 4 感應 ====================
  const G4 = grp(scene, 0, YF, 0), Y4 = 3.5; M(G.block(13, 0.36, 5, 0.14, 0.06).translate(0, 0.18, 0), C.wood, G4);
  M(G.merge(G.at(G.rod(0.16, -5.9, 3.6, 0.03), 0, Y4 - 1.0, 0), ...[-5.7, 3.4].map(x => G.merge(G.at(G.alongY(G.rod(0.16, 0.36, Y4 - 0.86, 0.02)), x, 0, 0), G.at(G.alongY(G.turned([[0, 0.36], [0.5, 0.36], [0.5, 0.48], [0.28, 0.6], [0.2, 0.9], [0, 0.9]], 0.02, { n: 36 })), x, 0, 0)))), C.steel, G4);
  const car = grp(G4, 0, Y4, 0), mg4 = magnet(car); M(G.merge(G.block(1.1, 0.42, 0.7, 0.1, 0.05).translate(-1.7, -1.0, 0), G.block(0.7, 0.3, 0.5, 0.06, 0.03).translate(-1.7, -0.78, 0)), C.hand, car); void mg4;
  let coil4; // 線圈：繞在透明的管子上，框著磁鐵；底座黑色
  { const r = IND.R + 0.12, L = []; for (let l = 0; l < 3; l++) for (let i = 0; i < 9 - l % 2; i++) L.push(new THREE.TorusGeometry(r + l * 0.16, 0.085, 10, 64).rotateY(Math.PI / 2).translate(-0.72 + (i + (l % 2) * 0.5) * 0.18, 0, 0)); coil4 = M(G.merge(L), C.cu, G4, { line: false }); coil4.position.set(0, Y4, 0); M(G.merge(...[-1, 1].map(k => G.tube(IND.R, r + 0.62, k * 0.94 - 0.07, k * 0.94 + 0.07, 0.02, { n: 72 }))), '#e8ebee', G4).position.set(0, Y4, 0);
    M(G.merge(G.block(2.3, 0.4, 2.4, 0.08, 0.05).translate(0, 0.56, 0), G.block(1.9, Y4 - IND.R - 1.15, 0.9, 0.08, 0.04).translate(0, (Y4 - IND.R - 1.15) / 2 + 0.7, 0)), C.cast, G4); }
  // 電表
  const mt = grp(G4, 4.95, 0.36, 0.3), hand = grp(mt, 0, 1.0, 0.63); MM(G.slab(G.poly([[-1.35, 0], [1.35, 0], [1.35, 2.3], [-1.35, 2.3]], 0.22), -0.6, 0.55, { b: 0.08, seg: 2 }), '#2f3740', mt); { const f = MM(G.slab(G.rect(2.2, 1.45, 0.12, 0, 1.4), 0.55, 0.58, { b: 0.01 }), '#ffffff', mt, { line: false }); f.castShadow = false; }
  M(G.merge(...Array.from({ length: 11 }, (_, i) => { const a = (i - 5) / 5 * 0.9; return new THREE.BoxGeometry(0.03, i % 5 ? 0.14 : 0.24, 0.01).translate(0, 0.95, 0.6).rotateZ(-a).translate(0, 1.0, 0); })), '#39424e', mt, { line: false }); M(new THREE.BoxGeometry(0.035, 0.86, 0.02).translate(0, 0.43, 0), C.N, hand, { line: false }); M(G.alongZ(G.rod(0.12, 0.57, 0.72, 0.02)), '#2f3740', mt).position.y = 1.0;
  M(G.merge(...[-0.7, 0.7].map(x => G.alongZ(G.merge(G.rod(0.17, 0.5, 0.8, 0.02), G.rod(0.1, 0.8, 0.92, 0.01))).translate(x, 0.36, 0))), C.brass, mt);
  M(G.merge(wire([[0.72, Y4 - 1.62, 0.9], [0.9, 1.6, 1.5], [1.6, 0.52, 1.7], [3.2, 0.5, 1.6], [4.1, 0.6, 1.45], [4.25, 0.72, 1.2]], 0.07, 60)), C.N, G4); M(G.merge(wire([[-0.72, Y4 - 1.62, 0.9], [-0.6, 1.4, 1.9], [0.6, 0.5, 2.15], [3.6, 0.5, 2.1], [5.4, 0.55, 1.9], [5.65, 0.72, 1.2]], 0.07, 60)), '#2f3740', G4);
  const L4 = { v: label('', pt(G4, 4.95, 3.15, 0.6)), h: label('抓住磁鐵推推看', pt(G4, 0, 0, 0), 'mg-h') }, st4 = { x: -4.2, v: 0, ph: -Math.PI / 2, t: 0, h: [], held: false, e: 0, used: false };
  const flux = x => { const f = u => u / Math.hypot(u, IND.R); return BR * (MAG.w / 100) ** 2 / 2 * (f(x + MAG.L / 2) - f(x - MAG.L / 2)); };   // Wb，x = 磁鐵中心離線圈（cm）
  lab.drag(car, { cursor: 'ew-resize', start: p => { st4.held = true; st4.used = true; st4.d = car.position.x - p.x; st4.to = st4.x; }, move: p => { st4.to = clamp(p.x + st4.d, -4.2, 1.6); }, end: () => { st4.held = false; const c = clamp((st4.x + 1.3) / 2.9, -1, 1); st4.ph = Math.asin(c); } });
  const SLOW = 10;   // 自動來回：畫面放慢 10 倍
  function tick4(dt) { const x0 = st4.x; let real = 1; if (st4.held) { st4.x += (st4.to - st4.x) * (1 - Math.exp(-22 * dt)); real = 5; } else if (s.play) { st4.ph += dt * 1.15 * s.spd; st4.x = -1.3 + 2.9 * Math.sin(st4.ph); real = SLOW; }
    if (dt > 0) { const e = -s.N * (flux(st4.x) - flux(x0)) / dt * real; st4.e = lerp(st4.e, e, 1 - Math.exp(-30 * dt)); st4.t += dt; st4.h.push([st4.t, st4.e * 1000]); while (st4.h.length > 2 && st4.h[0][0] < st4.t - 6) st4.h.shift(); } car.position.x = st4.x; hand.rotation.z = -clamp(st4.e / 1.0, -1, 1) * 0.95; const mv = st4.e * 1000; L4.v.set(`<b>${fmt(Math.abs(mv) < 1 ? 0 : mv)} mV</b>`); L4.h.on = !st4.used; L4.h.at.position.set(st4.x - 1.7, Y4 + 1.35, 0.4);
    plot(lab.q('mg-cv4'), { x: [st4.t - 6, st4.t], y: [-1050, 1050], xt: [], yt: [-1000, 0, 1000], yl: '電壓 mV', xl: '最近 6 秒', s: [{ p: st4.h.length ? st4.h : [[0, 0]], c: C.hand }] }); }

  // ==================== 5 軌道上的銅棒 ====================
  const G5 = grp(scene, 0, YF, 0), X0 = -4.1, X1 = 5.6, ZR = 1.7, YR = 1.75, U5 = 8;                     // 1 m = 8 單位
  M(G.block(13.4, 0.36, 5.4, 0.14, 0.06).translate(0.1, 0.18, 0), C.wood, G5);
  { const n = 6, w = (X1 - X0) / n, a = []; for (let i = 0; i < n; i++) a.push(G.block(w - 0.1, 0.62, 2.5, 0.06, 0.05).translate(X0 + (i + 0.5) * w, 0.67, 0)); MM(G.merge(a), C.N, G5); for (let i = 0; i < n; i++) { const l = letter('N'); l.rotation.x = -Math.PI / 2; l.position.set(X0 + (i + 0.5) * w, 0.99, 0.75); l.scale.setScalar(0.5); G5.add(l); } }
  const rail5 = M(G.merge(...[-1, 1].flatMap(k => [G.at(G.rod(0.13, X0 - 0.5, X1 + 0.5, 0.03), 0, YR, k * ZR), ...[X0 - 0.2, (X0 + X1) / 2, X1 + 0.2].map(x => G.at(G.alongY(G.rod(0.09, 0.36, YR - 0.05, 0.01)), x, 0, k * ZR))])), C.brass, G5);
  const bar5 = grp(G5, 0, YR + 0.26, 0); M(G.merge(G.alongZ(G.rod(0.15, -ZR - 0.45, ZR + 0.45, 0.03)), ...[-1, 1].map(k => G.at(G.alongZ(G.tube(0.15, 0.24, -0.1, 0.1, 0.02, { n: 32 })), 0, 0, k * ZR))), C.cu, bar5);
  // 電池：平放在左邊，正極接後面的軌道
  const bt = grp(G5, -5.65, 0.98, 0); MM(G.alongZ(G.turned([[0, -1.25], [0.6, -1.25], [0.6, 0.62, 0], [0, 0.62, 0]], 0.06, { n: 56 })), '#3b4652', bt); MM(G.alongZ(G.turned([[0, 0.62, 0], [0.6, 0.62, 0], [0.6, 1.2], [0, 1.2]], 0.06, { n: 56 })), C.hand, bt); M(G.alongZ(G.merge(G.rod(0.22, 1.2, 1.36, 0.02), G.rod(0.4, -1.3, -1.24, 0.01))), C.steel, bt, { line: false }); M(G.merge(...[-0.8, 0.8].map(z => G.slab(G.poly([[-0.75, -0.62], [0.75, -0.62], [0.72, -0.1], [0.52, -0.38], [0, -0.56], [-0.52, -0.38], [-0.72, -0.1]], 0.03), z - 0.12, z + 0.12, { b: 0.02 }))), C.cast, bt);
  M(wire([[-5.65, 0.98, 1.36], [-5.6, 1.05, 2.0], [-5.1, 1.5, 2.0], [X0 - 0.45, YR, ZR]], 0.075, 40), C.N, G5); M(wire([[-5.65, 0.98, -1.3], [-5.6, 1.05, -2.0], [-5.1, 1.5, -2.0], [X0 - 0.45, YR, -ZR]], 0.075, 40), '#2f3740', G5);
  const b5 = []; for (let i = 0; i < 6; i++) for (const z of [-0.8, 0.8]) { const a = arrow(C.B, G5, 0.035); a.set(V(X0 + (i + 0.5) * (X1 - X0) / 6, 1.0, z), V(0, 1), 1.7); b5.push(a); }
  const aF5 = arrow(C.F, G5, 0.1), aL5 = arrow('#5b6573', G5, 0.1), nD = 14, d5 = Array.from({ length: nD }, () => M(new THREE.ConeGeometry(0.17, 0.44, 14), C.I, G5)), L5 = { F: label('', pt(G5, 0, 0, 0), 'mg-f'), L: label('', pt(G5, 0, 0, 0)), v: label('', pt(G5, 0, 0, 0)), I: label('', pt(G5, -3.2, YR + 0.75, ZR)) }, st5 = { x: 0, v: 0, u: 0, I: 0 };
  // 抓住銅棒自己推：推得比馬達轉速還快，電流就倒流回電池
  for (const o of [bar5, rail5]) lab.drag(o, { glow: [bar5], cursor: 'ew-resize', start: p => { st5.held = true; st5.d = o === bar5 ? st5.x - p.x : -X0; st5.to = clamp(p.x + st5.d, 0.6, X1 - X0 - 0.6); }, move: p => { st5.to = clamp(p.x + st5.d, 0.6, X1 - X0 - 0.6); }, end: () => { st5.held = false; } });
  function tick5(dt) { const sl = dt / 4, n = 6; if (st5.held) { if (dt) { const x = lerp(st5.x, st5.to, 1 - Math.exp(-14 * dt)); st5.v = lerp(st5.v, clamp((x - st5.x) / U5 / sl, -6, 7), 0.5); st5.x = x; } } else for (let i = 0; i < n; i++) { const I = (s.V - RAIL.BL * st5.v) / RAIL.R; st5.v += (RAIL.BL * I - s.load) / RAIL.m * sl / n; st5.x += st5.v * sl / n * U5; } st5.I = (s.V - RAIL.BL * st5.v) / RAIL.R; const w = X1 - X0; st5.x = ((st5.x % w) + w) % w; const x = X0 + st5.x; bar5.position.x = x; bar5.rotation.z -= st5.v * sl * U5 / 0.24 * (dt ? 1 : 0);
    const edge = clamp(Math.min(st5.x, w - st5.x) / 0.5, 0.02, 1); bar5.scale.setScalar(edge); const F = RAIL.BL * st5.I, zc = 0; aF5.set(V(x + Math.sign(F) * 0.25, YR + 0.26, zc), V(Math.sign(F) || 1, 0), Math.abs(F) > 0.004 ? 0.62 + Math.abs(F) * 4 : 0); aL5.set(V(x - Math.sign(s.load) * 0.25, YR + 0.26, 1.0), V(-Math.sign(s.load) || 1, 0), Math.abs(s.load) > 0.004 ? 0.62 + Math.abs(s.load) * 4 : 0);
    L5.F.on = Math.abs(F) > 0.004; L5.F.at.position.set(x + Math.sign(F) * 0.6, YR + 0.95, -0.4); L5.F.set(`磁力 <b>${fmt(Math.abs(F), 2)} N</b>`); L5.L.on = Math.abs(s.load) > 0.004; L5.L.at.position.set(x - Math.sign(s.load) * 1.2, YR - 0.15, 1.9); L5.L.set(`${s.load < 0 ? '外力' : '負載'} ${fmt(Math.abs(s.load), 2)} N`); L5.v.at.position.set(x, YR + 2.0, 0); L5.v.set(`<b>${fmt(st5.v, 1)} m/s</b>　反電動勢 ${fmt(RAIL.BL * st5.v, 2)} V`); L5.I.set(st5.I >= -0.02 ? `電流 <b>${fmt(Math.abs(st5.I), 1)} A</b>` : `電流 <b>${fmt(-st5.I, 1)} A</b>，倒流回電池`);
    // 電流：前軌 → 銅棒 → 後軌
    const P = [V(X0 - 0.4, YR + 0.2, ZR), V(x, YR + 0.2, ZR), V(x, YR + 0.42, ZR), V(x, YR + 0.42, -ZR), V(x, YR + 0.2, -ZR), V(X0 - 0.4, YR + 0.2, -ZR)], Ls = [0]; for (let i = 1; i < P.length; i++) Ls.push(Ls[i - 1] + P[i].distanceTo(P[i - 1])); const T = Ls.at(-1), num = Math.max(3, Math.round(T / 1.7)); st5.u += clamp(st5.I, -8, 8) * dt * 0.42; const gapL = T / num, off = ((st5.u % gapL) + gapL) % gapL; d5.forEach((m, i) => { m.visible = i < num && Math.abs(st5.I) > 0.04; if (!m.visible) return; const q = off + i * gapL; let k = 1; while (k < Ls.length - 1 && Ls[k] < q) k++; const d = P[k].clone().sub(P[k - 1]).normalize(); m.position.lerpVectors(P[k - 1], P[k], clamp((q - Ls[k - 1]) / Math.max(1e-6, Ls[k] - Ls[k - 1]), 0, 1)); m.quaternion.setFromUnitVectors(V(0, 1), st5.I < 0 ? d.negate() : d); });
    const I = v => (s.V - RAIL.BL * v) / RAIL.R, vm = 7; plot(lab.q('mg-cv5'), { x: [0, vm], y: [-4, 8], xt: [0, 1, 2, 3, 4, 5, 6, 7], yt: [-4, 0, 4, 8], yl: '電流 A', xl: '速度 m/s', area: [[Math.min(vm, s.V / RAIL.BL), vm, 'rgba(47,158,68,.10)', '發電']], s: [{ p: [[0, I(0)], [vm, I(vm)]], c: '#3b6fd6' }, { p: [[0, s.load / RAIL.BL], [vm, s.load / RAIL.BL]], c: '#868e96', w: 1.5, dash: [4, 4] }], dots: [[clamp(st5.v, 0, vm), st5.I, C.hand]] }); }

  // ==================== 共用 ====================
  const GR = [GB, GB, G3, G4, G5];
  function shot(k) { return [{ c: [0, -0.2, 0], w: 14.6, h: 8, dir: [0.16, 0.08, 1] }, { c: [0, -0.2, 0], w: 14.6, h: 8, dir: [0.3, 0.16, 1] }, { c: [-0.8, -0.45, 0], w: 12.6, h: 10.6, dir: [0.5, 0.26, 1] }, { c: [0.1, -1.35, 0], w: 13.6, h: 6, dir: [0.2, 0.26, 1] }, { c: [0, -1.9, 0], w: 13, h: 5.6, dir: [0.2, 0.46, 1] }][k]; }
  function enter(k) { GR.forEach(g => { g.visible = false; }); GR[k].visible = true; const A = v => `${v > 0 && k !== 1 ? '' : v < 0 ? '−' : ''}${fmt(Math.abs(v), 1)} A`; fk = '';
    if (k < 2) { m1.visible = k === 0; m2.visible = false; G2.visible = k === 1; }
    if (k === 0) { lab.bindSeg('mg-arr', () => s.arr, v => { s.arr = v; place1(); comp.position.set(...(v === 'one' ? [4.6, 2.2] : [0, 0]), 0.02); }); lab.bind('mg-gap', () => s.gap, v => `${fmt(v, 1)} cm`, v => { s.gap = v; place1(); }); place1(); comp.position.set(...(s.arr === 'one' ? [4.6, 2.2] : [0, 0]), 0.02); floor(0, 15, YF, 5); }
    if (k === 1) { const at = () => { comp.position.set(...(s.kind === 'wire' ? [0, 2] : [4.75, 0]), 0.02); const w = s.kind === 'wire'; gW.visible = w; gC.visible = !w; core.visible = s.kind === 'core'; }; lab.bindSeg('mg-kind', () => s.kind, v => { s.kind = v; at(); }); lab.bind('mg-i2', () => s.I2, A, v => { s.I2 = v; }); at(); floor(0, 15, YF, 5); }
    if (k === 2) { lab.bind('mg-i3', () => s.I3, A, v => { s.I3 = v; }); lab.bind('mg-b3', () => s.B3, v => `${fmt(v)} mT`, v => { s.B3 = v; }); st3.a = st3.w = 0; floor(0, 11, YF, 8); }
    if (k === 3) { lab.bind('mg-n', () => s.N, v => `${fmt(v)} 圈`, v => { s.N = v; }); lab.bind('mg-spd', () => s.spd, v => `${fmt(v, 1)} 倍`, v => { s.spd = v; }); st4.h = []; st4.t = 0; st4.e = 0; floor(0, 14.6, YF, 6.4); }
    if (k === 4) { lab.bind('mg-v', () => s.V, v => `${fmt(v, 2)} V`, v => { s.V = v; }); lab.bind('mg-load', () => s.load, v => v < -0.004 ? `推著跑 ${fmt(-v, 2)} N` : `${fmt(Math.abs(v), 2)} N`, v => { s.load = Math.abs(v) < 0.005 ? 0 : v; }); st5.v = 0; st5.x = 0.2; floor(0, 15, YF, 7); } syncBar(); }
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制'); bar.innerHTML = '<button type="button" class="tool-btn eg-play"></button><button type="button" class="tool-btn" data-r>⟲ 重設視角</button>'; lab.stage.appendChild(bar);
  const bp = bar.querySelector('.eg-play'), syncBar = () => { bp.hidden = lab.step === 0; bp.textContent = s.play ? '❚❚ 暫停' : '▶ 播放'; bp.setAttribute('aria-pressed', String(!s.play)); }; if (lab.reduce) s.play = false;
  bp.addEventListener('click', () => { s.play = !s.play; syncBar(); lab.dirty(); }); bar.querySelector('[data-r]').addEventListener('click', () => lab.frame());
  function tick2(run) { const on = Math.abs(s.I2) > 0.1; if (s.kind === 'wire') { uW = ((uW + s.I2 * 0.05 * run) % 1 + 1) % 1; fW.forEach((m, i) => { m.visible = on; const z = ((uW + i / 3) % 1) * 4.4 - 1.6; m.position.z = s.I2 < 0 ? z + 0.6 : z; m.rotation.y = s.I2 < 0 ? Math.PI : 0; m.visible = on && z > 0.12; }); }
    else { uW = ((uW - s.I2 * 0.03 * run) % 1 + 1) % 1; fC.forEach((m, i) => { const t = 0.12 + ((uW + i * 0.37) % 1) * 0.76, a = t * Math.PI, st = COIL.L / COIL.n; m.visible = on; m.position.set(-COIL.L / 2 + (i + a / TAU) * st, -COIL.R * Math.cos(a), COIL.R * Math.sin(a) + 0.02); const d = V(0, Math.sin(a), Math.cos(a)); m.quaternion.setFromUnitVectors(V(0, 1), s.I2 > 0 ? d.negate() : d); }); polesL.forEach((l, i) => { l.on = on; const n = (i === 0) === (s.I2 > 0); l.set(n ? '<b style="color:#d9363c">N</b>' : '<b style="color:#2a7cc0">S</b>'); }); } }
  const bAt = () => Math.hypot(...fieldAt(comp.position.x, comp.position.y)), peak = () => st4.h.reduce((a, h) => h[0] > st4.t - 4 ? Math.max(a, Math.abs(h[1])) : a, 0);
  const track = tracker(lab, [
    { ok: () => [s.arr === 'one' && bAt() > 10e-3, s.arr === 'ns' && s.gap <= 1.2, s.arr === 'nn' && bAt() < 5e-3], now: () => s.arr === 'one' ? `指北針在 ${bo(showB(bAt()))} 的位置，指針沿著磁力線的方向。` : s.arr === 'ns' ? `縫 ${fmt(s.gap, 1)} cm，兩支磁鐵的磁場方向相同，加在一起：${bo(showB(bAt()))}。` : `縫中間兩邊的磁場方向相反，互相抵消：${bo(showB(bAt()))}。` },
    { ok: () => [Math.abs(s.I2) < 0.1, s.kind === 'coil' && Math.abs(s.I2) > 9 && Math.abs(comp.position.x) < 2.6 && Math.abs(comp.position.y) < 1, s.kind === 'core' && Math.abs(s.I2) > 0.1], now: () => Math.abs(s.I2) < 0.1 ? '沒有電流，沒有磁場。' : `${s.kind === 'wire' ? '直線' : s.kind === 'coil' ? '線圈' : '線圈加鐵芯'}，電流 ${fmt(s.I2, 1).replace('-', '−')} A，指北針處 ${bo(showB(bAt()))}。` },
    { ok: () => [s.I3 >= 9.5, s.I3 <= -9.5, s.B3 >= 145], now: () => `推力 = ${fmt(s.B3)} mT × ${fmt(Math.abs(s.I3), 1)} A × 5 cm = ${bo(`${fmt(Math.abs(s.B3 * s.I3 * SW.L))} mN`)}${s.I3 < -0.1 ? '，方向向左' : s.I3 > 0.1 ? '，方向向右' : ''}。` },
    { ok: m => { if (st4.held) { m.p = Math.max(m.p || 0, st4.e); m.n = Math.min(m.n || 0, st4.e); } return [m.p > 0.08 && m.n < -0.08, s.N >= 390, s.spd >= 1.95]; }, now: () => st4.held && Math.abs(st4.e) < 0.004 ? '磁鐵停住，磁場不變，電壓是 0。' : `最近幾秒的電壓峰值 ${bo(`${fmt(peak())} mV`)}。` },
    { ok: () => [s.load >= 0.29 && st5.I > 2.6, s.load <= -0.13 && st5.I < -0.8], now: () => { const e = RAIL.BL * st5.v; return `電池 ${fmt(s.V, 2)} V − 反電動勢 ${fmt(e, 2)} V，剩 ${bo(`${fmt(s.V - e, 2).replace('-', '−')} V`)}${st5.I < -0.05 ? '，電流反向，正在充電。' : ' 推動電流。'}`; } },
  ], () => lab.step);
  let last = '', settle = 0;
  function tick(dt) { track(); const k = lab.step, run = s.play ? dt : 0; if (k < 2) { if (k === 1) tick2(run); setFil(); needle(Math.min(dt, 0.03)); } else [tick3, tick4, tick5][k - 2](k === 2 ? dt : k === 3 && st4.held || k === 4 && st5.held ? dt : run); const sig = JSON.stringify(s) + [k, cp.a.toFixed(3), comp.position.x, comp.position.y, uW.toFixed(3), st3.a.toFixed(4), st4.x.toFixed(3), st4.t, st5.x.toFixed(3), st5.v.toFixed(3)].join(); if (sig !== last) { last = sig; settle = 12; } if (settle > 0) { settle--; return true; } return false; }
  lab.start(); window.MAGNET_LAB = { s, lab, tick, GR, comp, st3, st4, st5, fieldAt };   // 測試用
}
