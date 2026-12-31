// 原理圖鑑｜引擎 第 3 章「燃燒與燃料」：壓縮比 → 混合比 → 化油器 → 噴油嘴 → 三種噴射 → 點火時機 → 爆震 → 辛烷值 → 柴油與壓燃
import { take, pt as P, todo, why } from './explain.js?v=1480';
import * as THREE from 'three';
import { G, VT, solveCycle, sample } from './engine-core.js?v=1480';
import { u } from './engine-parts.js?v=1480';
import { tempColor } from './engine-gas.js?v=1480';
import { fuelBench, injMg, airMg } from './engine-fuel.js?v=1480';
const bar = p => p / 1e5, sgn = v => v >= 0 ? `上死點後 ${Math.round(v)}°` : `上死點前 ${Math.round(-v)}°`, C10 = K => Math.round((K - 273) / 10) * 10 + ' °C';
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', flu: '<a href="https://www.afs.enea.it/project/neptunius/docs/fluent/html/th/node203.htm" target="_blank" rel="noopener">ANSYS Fluent 理論手冊：點火與爆震模型</a>', forte: '<a href="https://ansyshelp.ansys.com/public/Views/Secured/corp/v242/en/forte_th/pgfId-1082878.html" target="_blank" rel="noopener">ANSYS Forte 理論手冊：層流火焰速度</a>', mit: '<a href="https://web.mit.edu/2.61/www/Lecture%20notes/Lec.%2009%20SI%20engine%20combustion%20I.pdf" target="_blank" rel="noopener">MIT 2.61 講義：火星塞引擎的燃燒</a>', bru: '<a href="https://bura.brunel.ac.uk/bitstream/2438/9201/1/FulltextThesis.pdf" target="_blank" rel="noopener">Brunel 大學博士論文：著火延遲關聯式整理</a>', astm: 'ASTM D2699：Research Octane Number 測試法' };
const LOW = ['piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], SEC = ['liner', 'glass', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'], TOP = ['linerT', ...LOW], QD = ['qdB', 'qdK'];
// 可用扭矩（N·m）：每個壓縮比與辛烷值，把點火延後到不爆震、再取最大扭矩（solveCycle 離線掃描，2,000 rpm 全油門）
const OCT = { 92: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.3], [12, 33.5], [13, 33.8]], 95: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 33.8], [13, 33.8]], 98: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 34.0], [13, 34.1]] };
const OC = { 92: '#868e96', 95: '#1971c2', 98: '#2f9e44' };

const STEEL = '#6b7785', RED = '#e8590c', BLUE = '#1971c2', GRAY = '#9aa5b1', GREEN = '#2f9e44';
export function chapter3(X) {
  const { stage, ui, cyc } = X, { gas, pose } = stage, adv = window.ADV.box, src = (...a) => `<p class="small muted en-src">延伸閱讀（數值依通用教科書公式，尚未逐條核對原文）：${a.join('；')}</p>`;
  const chk = (...a) => `<p class="small muted en-src">來源（已開啟核對）：${a.join('；')}</p>`;
  const vTop = { at: [0, 208, 12], az: 8, el: 54, h: 150, w: 172, hm: 168, wm: 164, atm: [0, 204, 12] }, vSec = { at: [0, 192, 0], az: 10, el: 8, h: 256, w: 240, hm: 250, wm: 170, atm: [0, 186, 0] };
  let tm = 0; const fuse = fn => { clearTimeout(tm); tm = setTimeout(fn, 45); };
  // top = 從上往下看（玻璃缸頭）；win = [起, 迄, 每秒幾度]
  function enter(o, { top = false, win = null } = {}) { cyc.win = null; gas.S.full = top; gas.S.dim = top ? 2.6 : 1; X.st = 0; X.cycEnter(o); cyc.top = top; cyc.win = win; if (win) cyc.rewind(); else { cyc.c = 200; cyc.last = null; cyc.seed(); } }
  function leave() { setPits(0); X.st = 0; X.qy = 0; X.t1 = 0; if (cyc.rpm < 20) cyc.rpm = 24; X.fuelOn = false; visit++; clearTimeout(tm); cyc.win = null; cyc.top = false; gas.S.full = false; gas.S.dim = 1; cyc.feed = cyc.feedP = null; cyc.jet = null; bench.hide(); gas.vol.visible = true; cyc.onKnock = null; pre.visible = false; }
  const PA = (ym, yt) => ({ x: [300, 440], y: [0, ym], xl: '曲軸角度（0° = 上死點）', yl: '壓力（bar）', xt: [300, 330, 360, 390, 420], yt, fmtX: v => (v - 360) + '°' });
  const paPts = r => cyc.pa(r, 300, 440, 'pk', 1e-5, 1);
  const scrub = x => { X.scr = 1; cyc.play = false; cyc.go = null; const jump = Math.abs(x - cyc.c) > 25; cyc.c = x; if (jump) { cyc.last = null; cyc.seed(); } };
  // 一改就算（約 10 ms），圖和數字立刻變；手停下來 0.15 秒後從頭重播燃燒那一段
  const redo = o => { cyc.set(o); steps[X.st3].cards(); fuse(() => { if (cyc.win) cyc.rewind(); else { const a = ((cyc.c % 720) + 720) % 720; if (X.st3 === 1 && (a < 320 || a > 470)) { cyc.c = 325; cyc.last = null; } cyc.seed(); } cyc.go = null; cyc.play = true; X.wake(); ui.bar(); }); };
  const pisHand = () => ({ ...cyc.hand, tip: '拖著轉', at: () => [0, pose.crown - 36, 30] });
  const run = () => { if (!cyc.play) { cyc.play = true; cyc.go = null; ui.bar(); } };   // 停著時調東西：動起來才看得到差別
  // 沒有點著：飛輪的力氣用完就停；調回來會自己再轉
  const stall = (dt, ok) => { if (ok) { if (X.st) { X.st = 0; cyc.rpm = 24; cyc.play = true; ui.bar(); } return; } X.st = 1; if (cyc.play) { cyc.rpm = Math.max(0, cyc.rpm - dt * 7); if (cyc.rpm < 0.5) { cyc.play = false; ui.bar(); } } };
  const soot = (phi, a, b) => { gas.S.soot = phi > a ? Math.min(1, (phi - a) / (b - a)) : 0; };
  // 弧形拉桿：k() 目前位置 0–1、set(k)
  const lever = (tip, k, set) => ({ id: 'qd' + X.st3, kind: 'x', tip, parts: ['qdK', 'qdB'], glow: ['qdK'], at: () => stage.quad(k(), X.qy || 218), down() { X.qk = k(); }, move(d) { X.qk = Math.max(0, Math.min(1, X.qk + stage.quadMove(d))); set(X.qk); } }), ends = (a, b) => [[a, [-57, 220, 50], 'l'], [b, [57, 220, 50]]];
  // 爆震留在活塞頂上的凹坑
  const pits = new THREE.InstancedMesh(new THREE.CircleGeometry(u(4.2), 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a1710' }), 9); pits.visible = false; pits.raycast = () => {}; stage.pistonG.add(pits); const pitM = new THREE.Matrix4(); const setPits = n => { X.pit = n; for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, r = 29 + (i % 3) * 3, k = Math.max(0.001, Math.min(1, n - i * 0.7) * (0.6 + (i % 4) * 0.2)); pits.setMatrixAt(i, pitM.makeScale(k, 1, k).setPosition(u(r * Math.cos(a)), u(38.4), u(r * Math.sin(a)))); } pits.instanceMatrix.needsUpdate = true; pits.visible = n > 0.05; };
  const tick = dt => { cyc.tick(dt); X.s = cyc.place(dt, { arrow: !cyc.top }); };
  // 預燃室裡的氣體：打著漩渦的球，顏色跟著溫度
  const pre = new THREE.Mesh(new THREE.SphereGeometry(u(13.4), 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: { nz: gas.U.nz, time: gas.U.time, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, k: { value: 0 }, sp: { value: 0 } }, vertexShader: 'out vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'precision highp sampler3D; in vec3 p; out vec4 o; uniform sampler3D nz; uniform float time, k, sp; uniform vec3 a, b; void main(){ float r = length(p.xy) / 0.67, w = time * (1.5 + 4.0 * k) + 3.0 * (1.0 - r); mat2 m = mat2(cos(w), sin(w), -sin(w), cos(w)); vec2 q = m * p.xy; float n = texture(nz, vec3(q * 0.75, time * 0.12)).r, n2 = texture(nz, vec3(q * 1.7, 0.3 + time * 0.2)).r; float f = clamp((n * 0.6 + n2 * 0.4 - 0.28) * 2.2, 0.0, 1.0); vec3 c = mix(a, b, f); float j = sp * smoothstep(0.16, 0.0, abs(p.x) - 0.03 - 0.12 * (0.67 - p.y)); c = mix(c, vec3(0.95, 0.84, 0.55), j * (1.0 - k)); o = vec4(c, 0.82 + 0.15 * k); }' })); pre.visible = false; pre.raycast = () => {}; pre.renderOrder = 3; stage.headG.add(pre); pre.position.set(u(22), u(27), u(-1)); pre.scale.z = 0.35;
  // 敲擊聲（選用，合成音）
  let ac = null, snd = false; const ping = k => { if (!snd) return; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(0.16 * Math.min(1, k + 0.2), t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.16); g.connect(ac.destination); for (const f of [3200, 5100]) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.18); } };

  // ---------- 供油三步共用：模型載好才換上去；中途離開就不換 ----------
  const bench = X.fuel = fuelBench(X), info = id => document.querySelector('#eninfo #' + id), go = (to, t) => `<a href="#${to.split(':')[0]}" data-goto="${to}">${t}</a>`;
  const setCtl = (id, v) => { const e = info(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
  let visit = 0; const benchIn = (S, ok, keep) => { const n = ++visit; if (!keep) { clearTimeout(tm); Object.assign(gas.S, { xb: 0, rf: 0, flash: 0, paths: null }); gas.fill(0, 0); gas.vol.visible = false; cyc.win = null; cyc.play = true; cyc.go = null; } const w = bench.ready ? 0 : setTimeout(() => { if (n === visit && X.fuelOn && !bench.ready) ui.say('載入模型…'); }, 300); X.fuelOn = true;
    bench.load().then(() => { if (n !== visit || !X.fuelOn) return; ui.say(''); X.stageParts(S.list(), []); ok(); stage.labels(S.labels()); }).catch(e => { clearTimeout(w); console.warn('供油模型載入失敗', e); if (n === visit && X.fuelOn) ui.say('模型載入失敗，重新整理再試一次。'); }); };
  const benchOut = () => { X.fuelOn = false; visit++; bench.hide(); gas.vol.visible = true; };
  const TX = { mech: `<b>機械式噴射</b>沒有電腦。空氣把${P('sxPlg', '圓板', RED)}往上頂，經過${P('sxLev', '槓桿', STEEL)}推動${P('sxDist', '燃油分配器', RED)}，出油的縫就開大。${P('sxInj', '噴油嘴', BLUE)}一直在噴。沒有人檢查燒完的結果，所以比例會慢慢偏掉。`,
    port: `<b>歧管噴射</b>（port injection）的${P('sxInj', '噴油嘴', BLUE)}裝在進氣門前面，一缸一支。${P('sxMaf', '空氣流量計', STEEL)}量空氣，${P('sxEcu,sxPcb', '電腦', GREEN)}計算脈寬，汽油噴在進氣門背後，門一開就一起進去。`,
    di: `<b>缸內直噴</b>（direct injection）的${P('sxInjD', '噴油嘴', BLUE)}伸進汽缸裡，油壓要到 100–200 bar（估計值）才噴得進去。${P('sxMaf', '空氣流量計', STEEL)}和${P('sxEcu,sxPcb', '電腦', GREEN)}的工作和歧管噴射相同。汽油在缸裡蒸發會吸熱，比較不容易爆震。` };

  const steps = [
    // ---------------------------------------------------------------- 3.1
    { s: '壓縮比', t: '壓縮比', parts: SEC, fresh: SEC.slice(-9), ground: () => -134, view: vSec,
      html: () => `${take('提高壓縮比，燃氣可以膨脹更多倍，同一份汽油就能多做一點功。')}
        <p>${P('piston', '活塞', STEEL)}在最低點時的容積，除以在最高點時的容積，叫<b>壓縮比</b>（compression ratio）。這裡把${P('head', '汽缸蓋', STEEL)}上下移動來改變它，真的引擎是固定的。圖上曲線圍住的面積就是一個循環做的功。</p>
        ${todo([{ do: '壓縮比從 9 加到 13', see: '最高壓力從 54 升到 79 bar，熱效率從 37% 升到 40%。' }, { do: '停在 13，選「晚關」', see: '進氣門晚關，一部分空氣被推回去。扭矩少了兩成多，熱效率還是 40%。' }])}
        ${ui.now()}
        ${ui.ctl('e-cr', '壓縮比', 5, 14, 0.1, X.cr31 || 9, v => v.toFixed(1))}${ui.seg('e-lic', [['45', '進氣門照常關'], ['100', '晚關']], X.lic || 45)}
        ${ui.chart('壓力與容積', 128)}${ui.res([['e-r1', '熱效率'], ['e-r2', '最高壓力'], ['e-r3', '扭矩']])}${ui.key([[RED, '目前'], [GRAY, '壓縮比 6']])}
        ${why('膨脹的倍數決定效率', `<p>燃氣一邊膨脹，一邊把熱變成功，自己也跟著變冷。膨脹的倍數大，排出去的廢氣比較冷，丟掉的熱就比較少。晚關進氣門等於壓得少、膨脹得多，效率不變，但是缸裡的混合氣變少，扭矩也變小。這種做法叫<b>阿特金森循環</b>（Atkinson cycle），油電車常用，少掉的扭矩由馬達補。</p>`)}
        ${adv(`<p>理想奧圖循環（Otto cycle）的效率只看壓縮比：<span class="code">η = 1 − r<sub>c</sub><sup>1−γ</sup></span></p><ul class="simple small"><li>γ = 1.4 時，壓縮比 6、9、12 的理想效率是 51%、58%、63%。</li><li>本站模型算出的指示效率（indicated efficiency）只有理想值的六成多：散熱、比熱隨溫度上升、燃燒要花時間，都會吃掉一部分。</li><li>3D 直接把缸頭上下移動來改變燃燒室高度（示意）；上死點間隙 = 行程 ÷（壓縮比 − 1）。</li><li>計算條件：2,000 rpm、全油門、理論混合比、點火提前 20°，這一步先不讓它爆震。</li><li>照常關是下死點後 45°，晚關是 100°（估計值）。晚關時空氣還會衝不衝得進來，看<a href="#engine" data-goto="engine:2.4">2.4 氣門正時</a>。詹姆士·阿特金森原本用特殊的連桿做出較長的膨脹行程，現在的引擎靠晚關進氣門達到類似效果。</li></ul>`, '進階：奧圖循環效率與計算條件')}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      labels: () => { const a = ((cyc.c % 720) + 720) % 720, on = a > 186 && a < 180 + (X.lic || 45); return [['燃燒室', [-40, pose.yHead - pose.hc * 500, 0], 'l'], [on ? '進氣門還開著' : '', on ? [-20, pose.yHead + 92, 0] : null, 'l']]; },
      enter() { X.st3 = 0; enter({ cr: X.cr31 || 9, rpm: 2000, spark: 20, knockOff: true, vt: { ...VT, ivc: X.lic || 45 } }); X.r0 = X.r0 || cyc.pv(solveCycle({ cr: 6, rpm: 2000, spark: 20, knockOff: true })); X.chart.set({ x: [0, 500], y: [0, 90], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 125, 250, 375, 500], yt: [0, 30, 60, 90] }); steps[0].cards(); },
      leave, input: { 'e-cr': v => { X.cr31 = v; redo({ cr: v }); }, 'e-lic': v => { X.lic = +v; redo({ vt: { ...VT, ivc: +v } }); cyc.go = null; cyc.play = true; cyc.c = 175; cyc.last = null; cyc.seed(); } }, bar: () => [cyc.playBtn(), { id: 'tdc', label: '停在上死點', icon: 'stop' }], act: { play: cyc.toggle, tdc() { cyc.jump(360); } },
      hands: () => [{ id: 'hd', kind: 'y', tip: '壓缸頭', parts: ['head', 'camP'], at: () => [-44, pose.yHead + 60, 8], down() { X.hcm = cyc.res.hc * 1000; }, move(d) { X.hcm = Math.max(80 / 13, Math.min(20, X.hcm + d)); ui.put('e-cr', (80 / X.hcm + 1).toFixed(1)); } }, pisHand()], tick,
      did: () => [X.lic !== 100 && cyc.res.q.cr >= 12.8, X.lic === 100 && cyc.res.q.cr >= 12.5],
      now: () => { const r = cyc.res; return `壓縮比 ${r.q.cr.toFixed(1)}${X.lic === 100 ? '、進氣門晚關' : ''}：每 100 份熱有 <b>${(r.eta * 100).toFixed(0)}</b> 份變成功，扭矩 <b>${r.torque.toFixed(1)} N·m</b>。`; },
      cards() { ui.set('e-r3', cyc.res.torque.toFixed(1) + ' N·m'); ui.set('e-r1', (cyc.res.eta * 100).toFixed(0) + ' %'); ui.set('e-r2', bar(cyc.res.pmax).toFixed(0) + ' bar'); X.pts = cyc.pv(); },
      plot(c) { c.lines = [{ pts: X.r0, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.2, fill: 'rgba(232,89,12,.12)' }]; c.dots = [{ x: X.s.h * G.A * 1e6, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.2
    { s: '混合比', t: '混合比', parts: [...SEC, 'tapB', 'tapW'], fresh: ['tapB', 'tapW'], ground: () => -134, view: { ...vSec, at: [-14, 194, 0], w: 270, atm: [-14, 192, 0], hm: 262, wm: 216 },
      html: () => `${take('汽油和空氣的比例是 1 比 14.7 時剛好燒完。濃一點扭矩最大，稀一點最省油。')}
        <p>空氣質量除以汽油質量，叫<b>空燃比</b>（air–fuel ratio）。轉動左上的${P('tapW,tapB', '手輪', RED)}改變汽油量，吸進${P('liner,glass', '汽缸', STEEL)}的空氣量不變。黃點代表汽油，藍點代表空氣。</p>
        ${todo([{ do: '轉手輪，把空燃比調到 13', see: '扭矩從 32.2 升到 33.2 N·m，是最大值。效率降到 34%。' }, { do: '再調到 20', see: '效率升到 40%，是最高點，扭矩只剩 25 N·m。' }, { do: '調到 25 以上', see: '汽油太少，火花點不著，引擎停下來。' }])}
        ${ui.now()}
        ${ui.ctl('e-afr', '空燃比', 8, 26, 0.1, X.afr || 14.7, v => v.toFixed(1))}
        ${ui.chart('各種空燃比的扭矩與效率', 165)}${ui.res([['e-r1', '扭矩'], ['e-r2', '熱效率']])}${ui.key([[RED, '扭矩'], [GREEN, '熱效率']])}
        ${why('最有力和最省油為什麼不同', `<p>濃的時候汽油有剩，每一份氧氣都用得到，放出的熱最多，所以扭矩大；剩下的汽油沒有燒，白白排掉，所以效率低。稀的時候汽油全部燒完，燃氣溫度也比較低，散失的熱少，所以效率高，只是放出的熱也少。一般汽油車控制在 14.7 附近，因為<b>觸媒轉換器</b>只有在這裡能同時處理三種廢氣。</p>`)}
        ${adv(`<ul class="simple small"><li>當量比 φ = 14.7 ÷ 空燃比；φ &gt; 1 為濃、φ &lt; 1 為稀。過量空氣係數 λ = 1 ÷ φ。</li><li>一般汽油車多半控制在 14.7 附近，因為三元觸媒只有在這裡能同時處理三種廢氣。</li><li>火焰速度在 φ 約 1.1–1.2 時最快；可燃範圍設為 φ 0.6–1.75（估計值）。粒子比例為示意：理論混合比時畫 1 顆油配 5 顆空氣。</li></ul>`, '進階：當量比與三元觸媒')}${chk(SRC.forte)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      labels: () => [],
      enter() { X.st3 = 1; X.afr = X.afr || 14.7; enter({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / X.afr, knockOff: true }); cyc.feed = 'pfi'; cyc.feedP = [[-70, 55, -5], [-60, 48, -7], [-46, 42, -8], [-30, 32, -8], [-22, 18, -8], [-19.5, 4, -6], [-23, -8, -8]];
        X.chart.set({ x: [8, 26], y: [0, 45], xl: '空燃比', yl: '扭矩（N·m）、效率（%）', xt: [8, 11, 14.7, 18, 22, 26], yt: [0, 15, 30, 45], zones: [[8, 8.4, '#868e96', ''], [24.5, 26, '#868e96', '點不著']] });
        if (!X.cT) { X.cT = []; X.cE = []; const L = [8.5, 9.5, 11, 12, 13, 14.7, 16, 18, 20, 22, 24.4], f = i => { if (i >= L.length) return; const r = solveCycle({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / L[i], knockOff: true }); X.cT.push([L[i], r.torque]); X.cE.push([L[i], r.eta * 100]); setTimeout(() => f(i + 1), 0); }; f(0); } steps[1].cards(); },
      leave,
      input: { 'e-afr': v => { X.afr = v; redo({ phi: 14.7 / v }); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      hands: () => [{ id: 'fw', kind: 'rot', tip: '加減汽油', parts: ['tapW', 'tapB'], c: () => [-88, pose.yHead + 66], at: () => [-88, pose.yHead + 81, 10], down() { X.af = X.afr; }, move(d) { X.af = Math.max(8, Math.min(26, X.af - d * 3.4)); ui.put('e-afr', X.af.toFixed(1)); } }, pisHand()],
      tick(dt) { stall(dt, cyc.res.eta > 0.05); tick(dt); stage.parts.tapW.rotation.z = (X.afr - 14.7) / 3.4; soot(cyc.res.q.phi, 1.12, 1.5); if (cyc.res.eta <= 0.05) gas.S.soot = 0; },
      did: () => [X.afr >= 12.3 && X.afr <= 13.6, X.afr >= 18.8 && X.afr <= 21.5, X.afr > 24.5],
      now: () => { const r = cyc.res, a = X.afr; return r.eta <= 0.05 ? (a > 14.7 ? '汽油太少，<b>火花點不著</b>。' : '汽油太多、空氣不夠，<b>火花點不著</b>。') : `空燃比 ${a.toFixed(1)}，<b>${Math.abs(a - 14.7) < 0.4 ? '剛好燒完' : a < 14.7 ? '偏濃，汽油有剩' : '偏稀，空氣有剩'}</b>。`; },
      cards() { const r = cyc.res, ok = r.eta > 0.05; ui.set('e-r1', ok ? r.torque.toFixed(1) + ' N·m' : '0 N·m'); ui.set('e-r2', ok ? (r.eta * 100).toFixed(0) + ' %' : '0 %');  },
      plot(c) { const r = cyc.res, ok = r.eta > 0.05; c.lines = [{ pts: X.cE, c: '#2f9e44' }, { pts: X.cT, c: '#e8590c' }]; c.marks = [{ x: 14.7, t: '理論值', dy: 118 }]; c.dots = [{ x: X.afr, y: ok ? r.eta * 100 : 0, c: '#2f9e44', t: '效率' }, { x: X.afr, y: ok ? r.torque : 0, t: '扭矩' }]; } },

    // ---------------------------------------------------------------- 3.3
    { s: '化油器', concept: 'fuel-feed', t: '化油器', parts: [], ground: () => bench.C.mode === 'four' ? bench.Y3 - 151 : bench.Y3 - 65, foot: () => bench.C.mode === 'four' ? { w: 330, d: 110, z: -14 } : { w: 170, d: 110, z: -14 },
      getView: () => bench.C.mode === 'four' ? { at: [34, bench.Y3 - 36, 0], az: 10, el: 9, h: 238, w: 330, wm: 300 } : { at: [-6, bench.Y3 + 1, 0], az: 12, el: 9, h: 150, w: 200, hm: 150, wm: 178 }, view: null,
      html: () => `${take('化油器靠空氣的流速把汽油吸出來。油門變化太快、油面傾斜或天氣太冷，比例就會跑掉。')}
        <p>空氣從上往下流過${P('cbBody', '喉管', STEEL)}（venturi），管子變窄，${go('pressure:2', '流速變快、壓力變低')}。${P('cbFuel,cbFloat', '浮筒室', RED)}的油面受大氣壓力，汽油就從噴嘴流出來，碎成油滴。${P('cbThr', '節氣門', STEEL)}控制空氣量，${P('cbChoke', '阻風門', STEEL)}（choke）平常是打開的。</p>
        ${todo([{ do: '油門先放到 10%，再快速拉到 100%', see: '空燃比瞬間超過 20，太稀，引擎會頓一下，約 1 秒後恢復。' }, { do: '選「過彎」', see: '油面斜向一邊，噴嘴忽高忽低，比例在 11 到 30 之間擺動。' }, { do: '選「冷車」，按「關上阻風門」', see: '一半的油滴黏在管壁上，空燃比 24。關上阻風門多吸油，回到 13。' }])}
        ${ui.now()}
        ${ui.seg('e-cbm', [['ok', '平穩'], ['turn', '過彎'], ['cold', '冷車'], ['four', '四缸']], bench.C.mode)}${ui.ctl('e-thr', '油門', 0, 100, 1, bench.C.thr * 100, v => v + '%')}
        ${ui.chart('空燃比，最近 8 秒', 106)}${ui.res([['e-r1', '喉管的風速'], ['e-r2', '喉管的壓降']])}${ui.key([[RED, '目前'], [GREEN, '理論值 14.7，色帶內燃燒正常']])}
        ${why('猛踩油門為什麼會頓一下', `<p>節氣門一打開，空氣幾乎馬上加速。汽油比空氣重，流速慢慢才跟上，差了約 0.3 秒（估計值）。這段時間進到汽缸的混合氣太稀，燒得很弱，甚至點不著。真的化油器會加一支<b>加速泵</b>，踩油門時先擠出一小股汽油，把這段空檔補起來。</p>`)}
        ${adv(`<div class="fx"><span class="main">Δp = ½ ρ v²　　汽油流量 ∝ √(Δp − ρ<sub>油</sub> g h)</span></div><ul class="simple small"><li><b>浮筒</b>（float）浮在油上，油面升高就把針閥頂上去、停止進油，油面因此固定在噴嘴下方 5 mm。</li><li><b>主量孔</b>（main jet）是一個小孔，決定油能流多快。<b>乳化管</b>（emulsion tube）側面有洞，先讓一點空氣混進油裡，風速高的時候才不會愈來愈濃。</li><li>油門幾乎全關時喉管的風太弱，吸不動油。這時候節氣門下方有很強的真空，油改走右邊的<b>怠速油路</b>（idle circuit），從節氣門邊緣的小孔出來。</li><li>真的化油器會加一支加速泵，踩油門時先擠一小股油，補那半拍；這裡沒有裝，好看出問題。</li><li>條件：1.6 公升四缸、喉管內徑 28 mm、節氣門 40 mm（示例值）。油慢 0.32 秒、冷車只有 55% 的油蒸發、遠近兩缸差一成多、過彎 0.8 g，都是估計值。流動速度壓縮過。</li></ul>`, '進階：主油路與怠速油路')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      labels: () => { const Y = bench.Y3, C = bench.C, a = C.four(); return C.mode === 'four' ? a.map((v, i) => [`${i + 1} 缸 <b>${v.toFixed(1)}</b>`, [[-85, -1.5, 81.5, 165][i] - 14, Y - 134, 4]]) : [['浮筒室', [-62, Y - 24, 2], 'l'], ['喉管', [57, Y + 8, 2]], [C.F && C.F.main > 0 ? '噴嘴' : '噴嘴（吸不動油）', [30, Y + 22, 2]], ['節氣門', [59, Y - 37, 2]], ['主量孔', [-22, Y - 40, 2]], [C.F && C.F.idle > 2e-6 ? '怠速油路' : '', C.F && C.F.idle > 2e-6 ? [8, Y - 57, 2] : null], [C.mode === 'cold' ? '阻風門' : '', C.mode === 'cold' ? [59, Y + 50, 2] : null]]; },
      did: () => { const C = bench.C; return [C.mode === 'ok' && C.thr > 0.75 && C.afr > 19 && C.t > 0.3, C.mode === 'turn' && C.t > 2.5, C.mode === 'cold' && C.choke && C.afr < 16]; },
      now: () => { const C = bench.C, a = C.afr; if (!bench.ready || !a) return ''; if (C.mode === 'four') { const v = C.four(); return `遠端兩缸 <b>${v[0].toFixed(1)}</b>，中間兩缸 <b>${v[1].toFixed(1)}</b>。離噴嘴遠，分到的汽油比較少。`; } return `空燃比 <b>${a > 39 ? '40 以上' : a.toFixed(1)}</b>，${a > 19 ? '太稀，燃燒很弱' : a < 11 ? '太濃，汽油燒不完' : '燃燒正常'}${C.mode === 'cold' ? C.choke ? '。阻風門關著，多吸了汽油' : '。一半的汽油沒有蒸發' : ''}。`; },
      LIST: ['cbBody', 'cbFuel', 'cbFloat', 'cbNeedle', 'cbThr', 'cbChoke'],
      enter() { X.st3 = 2; if (bench.C.mode === 'stab') bench.C.mode = 'ok'; benchIn(steps[2], () => { bench.C.reset(); bench.show(true, true); }); bench.C.push = 0; X.chart.set({ x: [0, 8], y: [6, 26], xl: '', yl: '空燃比', xt: [], yt: [10, 14.7, 20, 25] }); },
      busy: () => cyc.play || !!X.hold || !bench.ready,
      hands: () => { const Y = bench.Y3; return [{ id: 'cth', kind: 'rot', tip: '轉節氣門', parts: ['cbThr'], c: () => [40, Y - 36], at: () => { const a = (6 + 78 * bench.C.thrNow) * Math.PI / 180; return [40 + 27 * Math.cos(a), Y - 36 - 27 * Math.sin(a), 6]; }, when: () => bench.ready, down() { X.hold = true; X.th3 = bench.C.thr; }, up() { X.hold = false; }, move(d) { X.th3 = Math.max(0, Math.min(1, X.th3 + d / (78 * Math.PI / 180))); ui.put('e-thr', Math.round(X.th3 * 100)); } },
        { id: 'flo', kind: 'y', tip: '壓浮筒', parts: ['cbFloat', 'cbNeedle'], at: () => [-41, Y + 4, 6], when: () => bench.ready, down() { X.hold = true; X.flo = 1; }, up() { X.hold = false; X.flo = 0; }, move(d) { bench.C.push = Math.max(0, Math.min(0.009, bench.C.push - d / 1000)); } },
        { id: 'chk', kind: 'tap', tip: '阻風門', parts: ['cbChoke'], at: () => [64, Y + 48, 6], when: () => bench.ready && bench.C.mode === 'cold', tap() { bench.C.choke = !bench.C.choke; ui.bar(); } }]; },
      list: () => bench.C.mode === 'four' ? [...steps[2].LIST, 'cbMani'] : steps[2].LIST, leave: benchOut,
      input: { 'e-cbm': v => { run(); const was = bench.C.mode; bench.C.mode = v; bench.C.choke = false; if (v === 'turn' && bench.C.thr > 0.25) { setCtl('e-thr', 18); bench.C.rpm = 2000; } bench.C.reset(); bench.clear(); if (bench.ready) X.stageParts(steps[2].list(), v === 'four' ? ['cbMani'] : []); if (v === 'four' || was === 'four') { stage.look(steps[2].getView()); stage.labels(steps[2].labels()); } }, 'e-thr': v => { run(); bench.C.thr = v / 100; } },
      bar: () => [cyc.playBtn(), ...(bench.C.mode === 'cold' ? [{ id: 'choke', label: bench.C.choke ? '打開阻風門' : '關上阻風門', on: bench.C.choke }] : [])], act: { play: cyc.toggle, choke() { bench.C.choke = !bench.C.choke; } },
      tick(dt) { const C3 = bench.C; if (!X.flo && C3.push) { C3.push *= Math.exp(-dt * 5); if (C3.push < 1e-5) C3.push = 0; } C3.tick(dt, cyc.play); { if (cyc.play && C3.t > 0.6 && C3.afr > 20) { X.jit = (X.jit || 0) + dt * 40; pose.sx = Math.sin(X.jit) * 0.8; } else pose.sx = 0; }   // 太稀：引擎一頓一頓
        if (!bench.ready || !bench.C.f) return; const f = bench.C.f; ui.set('e-r1', `${f.v.toFixed(0)} m/s`); ui.set('e-r2', f.dp < 1000 ? `${Math.round(f.dp / 10) * 10} Pa` : `${(f.dp / 1000).toFixed(1)} kPa`); },
      plot(c) { const C = bench.C; c.x = [Math.max(0, C.t - 8), Math.max(8, C.t)]; c.lines = [{ pts: [[c.x[0], 11], [c.x[1], 11], [c.x[1], 19], [c.x[0], 19]], c: 'transparent', fill: 'rgba(47,158,68,.15)', w: 0 }, { pts: [[c.x[0], 14.7], [c.x[1], 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }, { pts: C.hist, c: '#e8590c', w: 2.2 }]; c.dots = C.hist.length ? [{ x: C.t, y: C.afr, t: C.afr > 17 ? '太稀' : C.afr < 11.5 ? '太濃' : '' }] : []; } },

    // ---------------------------------------------------------------- 3.4
    { s: '噴油嘴', concept: 'fuel-feed', t: '噴油嘴與脈寬', parts: [], ground: () => bench.Y4 - 160, foot: () => ({ w: 260, d: 130, z: -10 }), view: { at: [0, 212, 0], az: 14, el: 8, h: 338, w: 280, hm: 340, wm: 250 },
      html: () => `${take('噴油嘴每次打開的大小都一樣。電腦靠打開多久，決定噴出多少汽油。')}
        <p>${P('ijSpr', '彈簧', '#c99a2e')}把${P('ijNeedle', '針閥', STEEL)}壓在閥座上，堵住汽油。${P('ijCoil', '線圈', RED)}通電就變成<a href="#magnet" data-goto="magnet:1">電磁鐵</a>，把針閥吸起約 0.1 mm，汽油從下面的小孔噴成霧。每次通電的時間叫<b>脈寬</b>（pulse width）。</p>
        ${todo([{ do: '按住針閥，約 2 秒後放手', see: '按多久就噴多久。噴進圖上的綠色範圍，空燃比就剛好。' }, { do: '油門加到 80%', see: '空氣變多，同樣的脈寬變得太稀。' }, { do: '把脈寬加到 8 毫秒左右', see: '汽油增加到 22 mg，空燃比回到 15。' }])}
        ${ui.now()}
        ${ui.ctl('e-ms', '脈寬', 0, 14, 0.1, bench.I.ms, v => v.toFixed(1) + ' 毫秒')}${ui.ctl('e-ld', '油門', 20, 100, 1, bench.I.load * 100, v => v + '%')}
        ${ui.chart('一次噴出的汽油', 140)}${ui.res([['e-r1', '噴出的汽油'], ['e-r2', '空燃比']])}${ui.key([[RED, '噴油量'], [GREEN, '這個油門需要的量']])}
        ${why('為什麼控制時間，不控制開口', `<p>針閥抬起的高度和汽油的壓力都固定，流量就是固定值，所以油量只跟時間有關，電腦計時就夠了。時間可以控制得很準。2,000 rpm 時每秒要噴十六、七次，每次的油量都能重新計算。針閥通電後約 1 毫秒才離開閥座（估計值），脈寬短於 1 毫秒就噴不出油。</p>`)}
        ${adv(`<div class="fx"><span class="main">汽油 = 流量 ×（脈寬 − 開啟延遲）</span></div><ul class="simple small"><li>流量每分鐘 250 cc、通電後約 1 毫秒針才離開閥座，都是估計值；太短的脈寬一滴都噴不出來。</li><li>針抬起的高度固定，噴油壓力也固定，流量就跟著固定，時間因此能直接換算成油量。</li><li>條件：單缸 ${Math.round(G.Vd * 1e6)} cc，每 720° 噴一次。綠色範圍是空燃比 12.5–17。畫面放慢 20 倍，油滴數量跟著油量走，大小為示意。</li><li>線圈怎麼把針吸起來，見<a href="#magnet" data-goto="magnet:1">電流生磁</a>。</li></ul>`, '進階：脈寬怎麼換成油量')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      labels: () => { const Y = bench.Y4, I = bench.I; return [[I.pow ? '線圈（通電）' : '線圈', [24, Y + 40, 2]], ['彈簧', [-24, Y + 60, 2], 'l'], [I.lift > 0.5 ? '針閥（抬起）' : '針閥', [14, Y - 30, 2]], ['插頭', [-62, Y + 128, 2], 'l'], ['進油', [16, Y + 162, 2]]]; },
      LIST: ['ijBody', 'ijCoil', 'ijNeedle', 'ijSpr', 'ijFuel', 'ijPipe'], list: () => steps[3].LIST,
      enter() { X.st3 = 3; X.pul = 0; bench.I.ms = 2.5; bench.I.load = 0.4; ui.put('e-ms', 2.5); ui.put('e-ld', 40); benchIn(steps[3], () => bench.show(true, true)); X.chart.set({ x: [0, 14], y: [0, 42], xl: '脈寬（毫秒）', yl: '汽油（mg）', xt: [0, 2, 4, 6, 8, 10, 12, 14], yt: [0, 10, 20, 30, 40] }); steps[3].cards(); }, leave: benchOut,
      input: { 'e-ms': v => { run(); bench.I.ms = v; steps[3].cards(); }, 'e-ld': v => { run(); bench.I.load = v / 100; steps[3].cards(); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      hands: () => [{ id: 'ndl', kind: 'y', tip: '按住針閥', parts: ['ijNeedle', 'ijSpr', 'ijCoil'], glow: ['ijNeedle'], at: () => [0, bench.Y4 + 6 + bench.I.lift * 3.6, 8], when: () => bench.ready, down() { bench.clear(); bench.I.man = 0; X.hold = true; }, move() {}, up() { const m = bench.I.man; bench.I.man = null; X.hold = false; if (m > 0.15) { ui.put('e-ms', (m + 1).toFixed(1)); bench.I.t = 20; X.pul = 1; } } }],
      busy: () => cyc.play || !!X.hold || !bench.ready,
      tick(dt) { const I = bench.I; I.tick(dt, cyc.play); if (I.man != null) { if (I.man > 13) I.man = 13; I.ms = I.man + 1; steps[3].cards(); } },
      did: d => { const I = bench.I, a = I.afr(), ok = I.man == null && a > 12.5 && a < 17; return [X.pul && ok, d[0] && I.load >= 0.75 && a > 17, d[1] && I.load >= 0.75 && ok]; },
      now: () => { const I = bench.I, m = I.mg(), a = I.afr(); return I.man != null ? `針閥開著，已經噴了 <b>${m.toFixed(1)} mg</b>。` : m < 0.05 ? '脈寬太短，針閥還沒離開閥座，<b>沒有噴油</b>。' : `噴 ${m.toFixed(1)} mg，空燃比 <b>${a > 40 ? '40 以上' : a.toFixed(1)}</b>，${a > 17 ? '太稀' : a < 12.5 ? '太濃' : '剛好'}。`; },
      cards() { const I = bench.I, m = I.mg(), a = I.afr(); ui.set('e-r1', `${m.toFixed(1)} mg`); ui.set('e-r2', m < 0.05 ? '沒有噴出來' : `${a > 40 ? '40 以上' : a.toFixed(1)}`); },
      plot(c) { const I = bench.I, A = airMg(I.load), t = r => 1 + A / r / (injMg(2)); c.zones = [[t(17), t(12.5), '#2f9e44', '剛好', 0.22]]; c.lines = [{ pts: [[0, 0], [1, 0], [14, injMg(14)]], c: '#e8590c', w: 2.4 }, { pts: [[0, A / 14.7], [14, A / 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }]; c.dots = [{ x: I.ms, y: I.mg() }]; } },

    // ---------------------------------------------------------------- 3.5
    { s: '三種噴射', concept: 'fuel-feed', t: '三種汽油噴射', parts: SEC, ground: () => -134, view: { at: [-72, 238, 0], az: 8, el: 8, h: 250, w: 545, hm: 250, wm: 440, atm: [-90, 240, 0] },
      html: () => `${take('汽油噴在進氣門前面或汽缸裡，反應快慢不同。氧感知器負責把空燃比修回 14.7。')}
        <p id="e-tx1">${TX[bench.E.type]}</p>
        ${todo([{ do: '歧管噴射，油門從 40% 踩到 100%', see: '空燃比跳到 20 左右，約 1 秒後修回來。' }, { do: '油門放回 40%，換直噴再踩一次', see: '只跳到 16 左右，很快就回來。' }, { do: '拔掉氧感知器', see: '空燃比停在 16，偏稀，不再自己修正。' }])}
        ${ui.now()}
        ${ui.seg('e-ty', [['mech', '機械式'], ['port', '歧管噴射'], ['di', '缸內直噴']], bench.E.type)}${ui.seg('e-o2', [['1', '接上氧感知器'], ['0', '拔掉']], bench.E.o2 ? '1' : '0')}${ui.ctl('e-ld', '油門', 15, 100, 1, bench.E.load * 100, v => v + '%')}
        ${ui.chart('空燃比，最近 10 秒', 124)}${ui.res([['e-r1', '空燃比'], ['e-r2', '每次通電']])}${ui.key([[RED, '實際'], [GREEN, '理論值 14.7']])}
        ${why('電腦怎麼知道噴得對不對', `<p>電腦先用空氣流量計算出該噴多少，可是流量計有誤差，這裡假設它少量了 8%，所以會偏稀。${P('sxO2', '氧感知器', RED)}（oxygen sensor）裝在排氣管上，量廢氣裡還有沒有氧。有剩就多噴一點，沒剩就少噴一點，因此線會在 14.7 上下小幅來回。這種邊量邊修的做法叫<b>閉迴路控制</b>。</p>`)}
        ${adv(`<table class="steps"><tr><th></th><th>機械式</th><th>歧管</th><th>直噴</th></tr><tr><td>噴在哪</td><td>進氣門前</td><td>進氣門前</td><td>汽缸裡</td></tr><tr><td>油壓（估計值）</td><td>約 5 bar</td><td>3–4 bar</td><td>100–200 bar 以上</td></tr><tr><td>怎麼控制油量</td><td>縫開多大</td><td>開多久</td><td>開多久</td></tr></table><ul class="simple small"><li>氧感知器只分得出濃或稀，所以電腦一點一點加、過頭了再一點一點減，這種邊量邊修的做法叫<b>閉迴路</b>（closed loop）。</li><li>油門突然變化時，噴在管壁上的油會慢一點進缸，圖上會晃一下；直噴沒有這個問題。</li><li>直噴的油如果全靠空氣的熱蒸發，混合氣理論上可以涼二十幾度，實際沒有這麼多。</li><li>流量計少量 8%、廢氣延遲 0.25 秒、修正速度都是假設值。機械式的偏差也是示意。</li></ul>`, '進階：三種噴射的比較')}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      labels: () => { const y = pose.yHead, k = bench.E.type, el = [['空氣流量計', [-318, y + 104, 2]], ['電腦', [-198, y + 188, 2]], ['節氣門', [-205, y + 20, 2]]]; return k === 'mech' ? [['圓板', [-236, y - 14, 2]], ['燃油分配器', [-196, y + 112, 2]], ['節氣門', [-150, y + 20, 2]], ['噴油嘴', [-104, y + 98, 2]], ['', null]] : [...el, k === 'port' ? ['噴油嘴', [-148, y + 84, 2]] : ['噴油嘴', [-122, y + 6, 6]], ['氧感知器', [160, y + 88, 2]]]; },
      LIST: { mech: ['sxPipeK', 'sxDist', 'sxPlg', 'sxLev', 'sxInj', 'sxLine', 'sxThr', 'sxExh'], port: ['sxPipe', 'sxMaf', 'sxThr', 'sxInj', 'sxRail', 'sxEcu', 'sxPcb', 'sxWire', 'sxWireP', 'sxExh', 'sxO2'], di: ['sxPipeD', 'sxMaf', 'sxThr', 'sxInjD', 'sxRailD', 'sxEcu', 'sxPcb', 'sxWire', 'sxWireD', 'sxExh', 'sxO2'] },
      list: () => [...SEC, ...steps[4].LIST[bench.E.type]],
      enter() { X.st3 = 4; X.stport = X.stdi = X.lo5 = 0; enter({ cr: 9.5, rpm: 2000, spark: 22, phi: 1, knockOff: true }); cyc.rpm = 16; steps[4].path(); benchIn(steps[4], () => { bench.E.reset(); bench.show(true, true); }, true); X.chart.set({ x: [0, 10], y: [12, 18], xl: '', yl: '空燃比', xt: [], yt: [12, 14.7, 18] }); steps[4].mode(); },
      path() { cyc.feed = 'pfi'; cyc.feedP = bench.E.type === 'di' ? [[-33, 4, 2], [-25, 1, 0], [-14, -10, -4]] : null; },
      mode() { const m = bench.E.type === 'mech', g = info('e-o2'), a = info('e-tx1'); if (g) { g.hidden = m; g.style.display = m ? 'none' : ''; } if (a) a.innerHTML = TX[bench.E.type]; },
      leave() { cyc.rpm = 24; leave(); },
      input: { 'e-ty': v => { run(); const was = steps[4].list(); bench.E.type = v; bench.E.reset(); bench.clear(); steps[4].path(); steps[4].mode(); if (bench.ready) X.stageParts(steps[4].list(), steps[4].LIST[v].filter(n => !was.includes(n))); }, 'e-o2': v => { run(); bench.E.o2 = v === '1'; }, 'e-ld': v => { run(); bench.E.load = v / 100; } },
      bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      hands: () => { const E = bench.E, m = () => E.type === 'mech'; return [{ id: 'th5', kind: 'rot', tip: '踩油門', parts: ['sxThr'], c: () => [m() ? -150 : -205, pose.yHead + 47.5], at: () => { const x = m() ? -150 : -205, a = (8 + 78 * E.now) * Math.PI / 180; return [x - 25 * Math.sin(a), pose.yHead + 47.5 + 25 * Math.cos(a), 10]; }, when: () => bench.ready, down() { X.ld5 = E.load; }, move(d) { X.ld5 = Math.max(0.15, Math.min(1, X.ld5 - d / (78 * Math.PI / 180))); ui.put('e-ld', Math.round(X.ld5 * 100)); } },
        { id: 'o2', kind: 'y', tip: '拔感知器', parts: ['sxO2'], at: () => [150, pose.yHead + 92 + (E.o2 ? 0 : 26), 8], when: () => bench.ready && !m(), down() { X.o2d = 0; }, move(d) { X.o2d += d; if (E.o2 ? X.o2d > 5 : X.o2d < -5) { X.o2d = 0; ui.pick('e-o2', E.o2 ? '0' : '1'); } } },
        { id: 'man', kind: 'x', tip: '調油量', parts: ['sxEcu', 'sxPcb', 'sxDist'], glow: ['sxEcu', 'sxDist'], at: () => m() ? [-222, pose.yHead + 108, 16] : [-150, pose.yHead + 118, 14], when: () => bench.ready && (m() || !E.o2), move(d) { E.man = Math.max(0.7, Math.min(1.4, E.man + d * 0.0035)); } }]; },
      tick(dt) { { const E = bench.E; if (bench.ready) { X.o2y = (X.o2y || 0) + ((E.o2 ? 0 : 26) - (X.o2y || 0)) * Math.min(1, dt * 9); stage.state.sxO2.home.y = u(X.o2y); } }
        tick(dt); bench.E.tick(dt, cyc.play, ((cyc.c % 720) + 720) % 720); if (bench.ready && bench.E.afr) { ui.set('e-r1', bench.E.afr.toFixed(1)); ui.set('e-r2', bench.E.type === 'mech' ? '一直在噴' : `${bench.E.ms().toFixed(1)} 毫秒`); } },
      did: () => { const E = bench.E; if (E.load <= 0.55) X.lo5 = E.type; if (E.load >= 0.8 && X.lo5 === E.type && E.afr > (E.type === 'di' ? 15.4 : 17.5)) X['st' + E.type] = 1; return [X.stport, X.stdi, E.type !== 'mech' && !E.o2 && E.t > 0.5]; },
      now: () => { const E = bench.E; if (!bench.ready || !E.afr) return ''; const a = E.afr; return `空燃比 <b>${a.toFixed(1)}</b>，` + (a > 17 ? '太稀，汽油還沒跟上空氣。' : E.type === 'mech' ? '偏稀，沒有東西會去修正它。' : !E.o2 ? '偏稀，電腦不知道，不會修正。' : a > 14.7 ? '廢氣裡還有氧，電腦正在加油。' : '廢氣裡沒有氧，電腦正在減油。'); },
      plot(c) { const E = bench.E; c.x = [Math.max(0, E.t - 10), Math.max(10, E.t)]; c.lines = [{ pts: [[c.x[0], 14.7], [c.x[1], 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }, { pts: E.hist, c: '#e8590c', w: 2.2 }]; c.dots = E.hist.length ? [{ x: E.t, y: E.afr }] : []; } },

    // ---------------------------------------------------------------- 3.6
    { s: '點火時機', t: '點火時機', parts: [...TOP, ...QD], fresh: QD, ground: () => -134, view: vTop,
      html: () => `${take('火焰燒完需要時間，所以火花要在活塞到頂之前就跳。太早或太晚，扭矩都會變小。')}
        <p>汽缸蓋換成透明玻璃，從上往下看${P('piston', '活塞', STEEL)}頂面。火焰從中央往外擴散，全部燒完約 4 毫秒，曲軸已經轉過 50 度。火花比上死點早多少度，叫<b>點火提前角</b>（spark advance），用下方的${P('qdK,qdB', '拉桿', RED)}調整。</p>
        ${todo([{ do: '提前角從 5° 加到 20°', see: '扭矩從 29.9 升到 32.3 N·m，是最大值。壓力最高點在上死點後 13°。' }, { do: '再加到 45°', see: '活塞還沒到頂，壓力就把它往回頂。扭矩掉到 26.5 N·m，引擎開始抖。' }])}
        ${ui.now()}
        ${ui.ctl('e-sp', '點火提前角', 0, 50, 1, X.sp === undefined ? 5 : X.sp, v => v + '°')}
        ${ui.chart('汽缸壓力（可以拖動圖）', 178)}${ui.res([['e-r1', '壓力最高點'], ['e-r2', '扭矩']])}${ui.key([[RED, '目前'], [GRAY, '提前 20°']])}
        ${why('壓力最高點為什麼要在上死點之後', `<p>活塞正好在上死點時，<a href="#engine" data-goto="engine:1.4">力臂是 0</a>，壓力再高也推不動曲軸。落後太多，空間已經變大，壓力升不上去。上死點後十幾度，力臂開始變長，壓力還很高，做的功最多。轉速高的時候，同樣 4 毫秒曲軸轉過更多角度，火花就要更早跳。</p>`)}
        ${adv(`<ul class="simple small"><li>扭矩最大的最小提前角叫 <b>MBT</b>（maximum brake torque timing）。本模型在 2,000 rpm、全油門約 20°。</li><li>燃燒長度與最佳時機都跟負載有關。MIT 講義舉的部分負載例子，燒掉 90% 約轉 35°、50% 約 25°，另一個例子的最佳提前角是 30°；本模型是 42°、28° 與 20°。油門開得小，缸裡殘餘廢氣比例高、燒得慢，通常要更早點；本模型沒有算這個影響。</li><li>轉速越高，同樣幾毫秒曲軸會轉過更多角度，所以要更早點；混合氣稀時火焰慢，也要更早。</li><li>研究用的<b>光學引擎</b>（optical engine）真的把活塞或缸頭換成石英玻璃來拍攝火焰。</li><li>燃燒率用 Wiebe 函數（形狀參數與長度為本模型設定）；火焰半徑由已燃體積反推，假設是球面（示意）。</li></ul>`, '進階：MBT、負載與轉速的影響、光學引擎')}${chk(SRC.mit)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      labels: () => [['點火位置', [0, pose.yHead + 2, 0]], ...ends('早', '晚')],
      hands: () => [lever('點火時機', () => 1 - X.sp / 50, k => ui.put('e-sp', Math.round((1 - k) * 50)))],
      enter() { X.st3 = 5; if (X.sp === undefined) X.sp = 5; X.pt3 = X.pt3 || paPts(solveCycle({ cr: 9.5, rpm: 2000, spark: 20, knockOff: true })); enter({ cr: 9.5, rpm: 2000, spark: X.sp, knockOff: true }, { top: true, win: [305, 440, 34] }); X.chart.set(PA(90, [0, 30, 60, 90])); steps[5].cards(); },
      leave, input: { 'e-sp': v => { X.sp = v; redo({ spark: v }); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); const c = cyc.c; if (cyc.play && X.sp > 32 && c > 345 && c < 380) stage.pose.shake = Math.max(stage.pose.shake, (X.sp - 32) / 18 * 2.2); },
      did: () => [X.sp >= 17 && X.sp <= 25, X.sp >= 42],
      now: () => { const r = cyc.res; return `提前 ${X.sp}°，壓力最高點在<b>${sgn(r.pmaxA)}</b>，${X.sp < 14 ? '太晚了，空間已經變大' : X.sp <= 26 ? '時機剛好' : '太早了，壓力在擋活塞'}。`; },
      cards() { const r = cyc.res; ui.set('e-r1', sgn(r.pmaxA)); ui.set('e-r2', r.torque.toFixed(1) + ' N·m'); X.pts = paPts(r); },
      plot(c) { c.lines = [{ pts: X.pt3, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 360, t: '' }, { x: 360 - X.sp, t: '點火', c: '#d9480f' }]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.7
    { s: '爆震', t: '爆震', parts: [...TOP, ...QD], ground: () => -134, view: vTop,
      html: () => `${take('角落裡還沒燒到的混合氣，受熱受壓太久會自己著火。整團同時燃燒，就是爆震。')}
        <p>火焰從中央往外推，把靠近${P('linerT', '缸壁', STEEL)}的混合氣擠得又熱又密，那裡叫<b>末端混合氣</b>（end gas）。火焰如果來得及燒到它，一切正常。來不及，它就自己著火，壓力波在汽缸裡來回撞擊，發出敲擊聲，叫做<b>爆震</b>（knock）。</p>
        ${todo([{ do: '在圖上拖動，停在曲線開始抖動的地方', see: '角落的混合氣同時燒起來，火焰還沒到。' }, { do: '把拉桿推到底，讓點火變晚', see: '提前角小於 5° 時不再爆震，扭矩也變小。' }, { do: '拉桿拉回最早，壓縮比降到 8', see: '混合氣沒有那麼熱，一樣不爆震，效率則比較低。' }])}
        ${ui.now()}
        ${ui.ctl('e-cr', '壓縮比', 8, 14, 0.5, X.cr34 || 12, v => v.toFixed(1))}
        ${ui.chart('汽缸壓力（可以拖動圖）', 148)}${ui.res([['e-r1', '自燃的混合氣'], ['e-r2', '末端混合氣最高溫'], ['e-r3', '扭矩']])}${ui.key([['#7048e8', '爆震'], [RED, '正常燃燒']])}
        ${why('爆震怎麼把活塞燒壞', `<p>平常缸壁和${P('piston', '活塞', STEEL)}表面有一層比較冷的氣體，把兩千多度的燃氣隔開。爆震的壓力波每秒來回六千多次，會把這層氣體打散，熱就直接傳進金屬。活塞頂的邊緣最先受損，出現小坑，3D 裡敲得越久，坑就越多。現在的引擎裝了<b>爆震感知器</b>，一偵測到就把點火延後。</p>`)}
        ${adv(`<p>末端氣體每一刻都在累積自燃的「進度」，加滿 1 就著火（Livengood–Wu 積分）：<span class="code">∫ dt ÷ τ = 1</span>，<span class="code">τ = 17.68 (ON ÷ 100)<sup>3.402</sup> p<sup>−1.7</sup> e<sup>3800 ÷ T</sup></span>（毫秒，p 用 atm、T 用 K，Douaud–Eyzat 式）。</p><ul class="simple small"><li>τ 乘上 2.9，讓 RON 95、壓縮比 10 剛好在爆震邊緣（本模型的校正，估計值）。</li><li>圖上的抖動頻率約 6.4 kHz，對應 80 mm 汽缸的第一個圓周共振；振幅依自燃量估計（示意）。</li><li>白紫色區塊的位置與形狀為示意。「正常燃燒」是換成幾乎不自燃的高辛烷值燃料來比較。</li></ul>`, '進階：自燃的計算、震盪頻率')}${chk(SRC.flu + '（Douaud–Eyzat 式的係數）')}${src(SRC.hey)}`,
      labels: () => { const a = cyc.c, k = cyc.res && cyc.res.knock, hot = k != null && a > k && a < k + 40, end = !hot && a > 340 && a < (k == null ? 368 : k); return [[hot ? '末端自燃' : end ? '末端混合氣' : '', hot || end ? [36, pose.yHead, 14] : null], ...ends('早點火', '晚點火')]; },
      hands: () => [lever('點火時機', () => 1 - X.sp7 / 24, k => { const v = Math.round((1 - k) * 24); if (v !== X.sp7) { X.sp7 = v; redo(steps[6].o()); } })],
      enter() { X.st3 = 6; X.sp7 = 24; X.kn = 1; X.scr = 0; X.cr34 = X.cr34 || 12; enter(steps[6].o(), { top: true, win: [325, 430, 24] }); cyc.onKnock = k => { ping(k); setPits(Math.min(7, X.pit + 0.35 + k * 0.6)); }; X.chart.set(PA(130, [0, 40, 80, 120])); steps[6].cards(); },
      o: () => ({ cr: X.cr34, rpm: 1600, spark: X.sp7, on: X.kn ? 88 : 130 }), leave,
      input: { 'e-cr': v => { X.cr34 = v; redo(steps[6].o()); } }, scrub, bar: () => [cyc.playBtn(), { id: 'snd', label: snd ? '敲擊聲：開' : '敲擊聲：關', on: snd }], act: { play: cyc.toggle, snd() { snd = !snd; if (snd) ping(0.6); } }, tick,
      did: d => { const k = cyc.res.knock; return [k != null && !cyc.play && X.scr && cyc.c >= k - 1 && cyc.c < k + 16, k == null && X.sp7 <= 5 && X.cr34 >= 11.5, k == null && X.sp7 >= 18 && X.cr34 <= 8.5]; },
      now: () => { const r = cyc.res; return `壓縮比 ${X.cr34}、提前 ${X.sp7}°：` + (r.knock == null ? '火焰先燒到角落，<b>沒有爆震</b>。' : `有 <b>${Math.round(r.kFrac * 100)}%</b> 的混合氣在${sgn(r.knock - 360)}自己著火，<b>爆震</b>。`); },
      cards() { const r = cyc.res; ui.set('e-r3', r.torque.toFixed(1) + ' N·m'); let m = 0; for (let a = 330; a < 400 && sample(r.xb, a) < 0.97 && !(r.knock != null && a >= r.knock); a++) m = Math.max(m, sample(r.Tu, a)); ui.set('e-r1', r.knock == null ? '沒有自燃' : Math.round(r.kFrac * 100) + ' %'); ui.set('e-r2', C10(m)); X.pts = paPts(r); },
      plot(c) { const k = cyc.res.knock; c.lines = [{ pts: X.pts, c: k == null ? '#e8590c' : '#7048e8', w: 2 }]; c.marks = [{ x: 360 - X.sp7, t: '點火', c: '#d9480f' }, ...(k == null ? [] : [{ x: k, t: '自燃', c: '#7048e8', dy: 24 }])]; c.dots = [{ x: cyc.c, y: sample(cyc.res.pk, cyc.c) / 1e5 }]; } },

    // ---------------------------------------------------------------- 3.8
    { s: '辛烷值', t: '辛烷值', parts: [...TOP, ...QD, 'rack', 'oct92', 'oct95', 'oct98'], fresh: ['rack', 'oct92', 'oct95', 'oct98'], ground: () => -134, view: { ...vTop, at: [-16, 208, 6], h: 172, w: 200, atm: [-16, 204, 8], hm: 186, wm: 196 },
      html: () => `${take('辛烷值表示汽油多不容易自己著火，和能量多少無關。壓縮比高的引擎才需要高辛烷值。')}
        <p>加油站標示的${P('oct92', '92', '#868e96')}、${P('oct95', '95', BLUE)}、${P('oct98', '98', GREEN)}是<b>辛烷值</b>（octane number）。數字大，代表混合氣可以被壓得更熱而不<a href="#engine" data-goto="engine:knock">爆震</a>。三種汽油每公升的能量只差 1–2%（估計值）。</p>
        ${todo([{ do: '壓縮比調到 10，三種油各換一次', see: '都不爆震，扭矩一樣是 32.7 N·m。' }, { do: '壓縮比加到 11，比較 92 和 98', see: '92 會爆震，98 不會。92 把點火延後才能避開，扭矩少了一點。' }])}
        ${ui.now()}
        ${ui.seg('e-on', [['92', '92'], ['95', '95'], ['98', '98']], X.ron || 92)}${ui.ctl('e-cr', '壓縮比', 8, 13, 0.5, X.cr35 || 12, v => v.toFixed(1))}
        ${ui.chart('不爆震時的最大扭矩', 165)}${ui.res([['e-r1', '點火提前 20° 時'], ['e-r2', '不爆震的最大扭矩']])}${ui.key([['#868e96', '92'], [BLUE, '95'], [GREEN, '98']])}
        ${why('加更高的辛烷值會比較有力嗎', `<p>扭矩的差別來自點火時機，不是來自汽油的能量。容易爆震的油，引擎必須把點火延後，才會損失一點扭矩。引擎如果設計成用 95 就不爆震，點火已經在最好的位置，換成 98 也沒有地方可以再提前。照車廠指定的加就好。</p>`)}
        ${adv(`<ul class="simple small"><li>台灣加油站標示的是<b>研究法辛烷值</b>（RON）。測試時和兩種標準燃料的混合物比較：異辛烷（isooctane）定為 100，正庚烷（n-heptane）定為 0。</li><li>三種汽油每公升的熱值幾乎相同，差別約 1–2%（估計值）。</li><li>圖中每一點都把點火時機延後到不爆震，再取最大扭矩；2,000 rpm、全油門（本站模型掃描，估計值）。縱軸從 30 開始，差距看起來比實際大。</li><li>引擎上的<b>爆震感知器</b>（knock sensor）就是做這件事：聽到敲擊就自動延後點火。</li></ul>`, '進階：RON 的測法、熱值與爆震感知器')}${src(SRC.astm, SRC.hey, '扭矩為本站模型計算（估計值）')}`, labels: () => ends('壓縮比小', '壓縮比大'),
      hands: () => [lever('壓縮比', () => (X.cr35 - 8) / 5, k => ui.put('e-cr', 8 + k * 5)), ...[92, 95, 98].map((n, i) => ({ id: 'oc' + n, kind: 'tap', mini: i > 0, tip: '換油', parts: ['oct' + n], at: () => [-76, 236, (i - 1) * 30], when: () => X.ron !== n, tap: () => ui.pick('e-on', n) }))],
      enter() { X.st3 = 7; X.s8 = {}; X.ron = X.ron || 92; X.cr35 = X.cr35 || 12; enter({ cr: X.cr35, rpm: 2000, spark: 20, on: X.ron }, { top: true, win: [330, 430, 26] }); cyc.onKnock = k => { ping(k); setPits(Math.min(7, X.pit + 0.2 + k * 0.4)); }; X.chart.set({ x: [8, 13], y: [30, 35], xl: '壓縮比', yl: '扭矩（N·m）', xt: [8, 9, 10, 11, 12, 13], yt: [30, 31, 32, 33, 34, 35] }); steps[7].cards(); },
      leave, input: { 'e-on': v => { X.ron = +v; redo({ on: X.ron }); }, 'e-cr': v => { X.cr35 = v; redo({ cr: v }); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); for (const n of [92, 95, 98]) { const h = stage.state['oct' + n].home, y = u(X.ron === n ? 226 : 214); h.y += (y - h.y) * Math.min(1, dt * 10); } },
      best() { const L = OCT[X.ron], i = Math.min(4, Math.floor(X.cr35 - 8)), f = X.cr35 - 8 - i; return L[i][1] + (L[i + 1][1] - L[i][1]) * f; },
      did: () => { const c = X.cr35, n = cyc.res.knock == null; if (cyc.res.q.on !== X.ron) return []; X.s8 = X.s8 || {}; if (c <= 10 && c >= 9.5) X.s8['a' + X.ron] = 1; if (c >= 11 && c <= 11.4) X.s8['b' + X.ron] = 1; void n; return [X.s8.a92 && X.s8.a95 && X.s8.a98, X.s8.b92 && X.s8.b98]; },
      now: () => { const r = cyc.res; return `${X.ron}、壓縮比 ${X.cr35}：提前 20° 點火${r.knock == null ? '<b>不會爆震</b>，點火不必延後' : `<b>會爆震</b>，${Math.round(r.kFrac * 100)}% 的混合氣自己著火，點火要延後`}。`; },
      cards() { const r = cyc.res; ui.set('e-r1', r.knock == null ? '不爆震' : r.kFrac < 0.12 ? '輕微爆震' : '爆震'); ui.set('e-r2', steps[7].best().toFixed(1) + ' N·m'); },
      plot(c) { c.lines = [98, 95, 92].map(o => ({ pts: OCT[o], c: OC[o], w: X.ron === o ? 3.4 : 1.8, a: X.ron === o ? 1 : 0.75 })); c.dots = [{ x: X.cr35, y: steps[7].best(), c: OC[X.ron], t: String(X.ron) }]; } },

    // ---------------------------------------------------------------- 3.9
    { s: '柴油', concept: 'diesel', t: '柴油與壓燃', parts: [...TOP, 'inj', ...QD], fresh: ['inj'], ground: () => -134, view: vTop,
      html: () => `${take('柴油引擎沒有火星塞。它只壓縮空氣，用高溫讓噴進去的柴油自己著火。')}
        <p>${P('inj', '噴油嘴', RED)}在上死點前 14° 把柴油噴進${P('linerT,liner', '汽缸', STEEL)}。壓縮比 18 時，空氣已經被壓到約 570 °C。這種方式叫<b>壓燃</b>（compression ignition）。從噴油到著火的時間叫<b>著火延遲</b>（ignition delay），下方的${P('qdK,qdB', '拉桿', RED)}調整噴油量。</p>
        ${todo([{ do: '壓縮比降到 10，十六烷值選 40', see: '空氣只有 440 °C 左右，柴油沒有著火。' }, { do: '壓縮比調回 18，十六烷值選 60', see: '著火延遲從 1.2 縮短到 0.65 毫秒，壓力升得比較平順。' }, { do: '把拉桿推到「油多」', see: '扭矩增加一倍以上，但是氧氣不夠，燒出黑煙。' }])}
        ${ui.now()}
        ${ui.ctl('e-cr', '壓縮比', 10, 22, 0.5, X.cr36 || 18, v => v.toFixed(1))}
        ${ui.seg('e-cn', [['40', '十六烷值 40'], ['50', '50'], ['60', '60']], X.cn || 50)}${ui.seg('e-di', [['di', '直接噴射'], ['idi', '預燃室']], X.idi || 'di')}
        ${ui.chart('汽缸壓力（可以拖動圖）', 100)}${ui.res([['e-r1', '噴油時的空氣'], ['e-r2', '著火延遲'], ['e-r3', '扭矩']])}
        ${why('著火延遲短，引擎比較安靜', `<p>延遲的這段時間，柴油還是繼續噴進來。延遲越久，累積的油越多，一著火就全部同時燒掉，壓力突然上升，發出柴油引擎特有的「噠噠」聲。<b>十六烷值</b>（cetane number）高的柴油容易自燃，延遲短。汽油希望不要自燃，柴油希望容易自燃，所以兩種油不能互換。</p>`)}
        ${adv(`<ul class="simple small"><li><b>直接噴射</b>（direct injection）：多孔噴油嘴把油噴進主燃燒室，效率高。<b>預燃室</b>（pre-chamber）：油先噴進缸頭裡的小球室，燃燒氣再從喉道衝進主燃燒室，噴油壓力可以低，運轉較柔和，但散熱多、較耗油。Fiat 311R 屬於這一類：見<a href="#machinery" data-goto="machinery:3">曳引機 2.3</a>。</li><li>著火延遲用 Watson 的公式：τ = 3.45 p<sup>−1.02</sup> e<sup>2100 ÷ T</sup>（毫秒，p 用 bar）。壓力指數 −1.02 尚未核對到原文（估計值）；十六烷值（cetane number）的影響依 Hardenberg–Hase 的活化能比例（618,840 ÷ (CN + 25)）套用到這條式子，是本站的組合。</li><li>延遲期間累積的油會一次燒掉，壓力突然上升，就是柴油引擎的「噠噠」聲。</li><li>條件：1,800 rpm、噴油在上死點前 14°、當量比 0.25–0.95。當量比超過 0.70 左右算開始冒煙（估計值）。噴霧形狀、噴孔數與預燃室位置為示意；壓力曲線不分主燃燒室與預燃室。</li></ul>`, '進階：直噴與預燃室、著火延遲公式')}${chk(SRC.bru + '（A = 3.45、2100）', SRC.flu + '（十六烷值修正）')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      labels: () => X.idi === 'idi' ? [['預燃室', [37, pose.yHead + 30, 0]], ['噴油嘴', [30, pose.yHead + 92, 0]], ['', null]] : [['噴油嘴', [6, pose.yHead + 40, 0]], ...ends('油少', '油多')],
      hands: () => [lever('噴油量', () => (X.ph9 - 0.25) / 0.7, k => { const v = Math.round((0.25 + k * 0.7) * 100) / 100; if (v !== X.ph9) { X.ph9 = v; redo(steps[8].o()); } })],
      enter() { X.st3 = 8; X.ph9 = X.ph9 || 0.45; X.idi = X.idi || 'di'; X.cr36 = X.cr36 || 18; X.cn = X.cn || 50; X.chart.set(PA(130, [0, 40, 80, 120])); steps[8].mode(!stage.state.inj.on); },
      o: () => ({ diesel: true, cr: X.cr36, cn: X.cn, phi: X.ph9, rpm: 1800, inj: 14, idi: X.idi === 'idi' }),
      getView: () => X.idi === 'idi' ? { at: [6, 222, 0], az: 8, el: 8, h: 150, w: 170, hm: 160, wm: 130, atm: [6, 216, 0] } : vTop,
      mode() { const I = X.idi === 'idi', P = stage.state.inj.home; enter(steps[8].o(), { top: !I, win: [335, 425, 24] }); if (I) { X.qy = 172; X.stageParts(['liner', 'glass', ...LOW, 'headP', 'inj', ...QD], ['headP']); P.set(u(22), u(41), 0); cyc.jet = { p: [9.5, 1, -2], d: [-1, -0.13, -0.12] }; } else { X.qy = 218; X.stageParts([...TOP, 'inj', ...QD]); P.set(0, 0, 0); cyc.jet = null; } stage.look(steps[8].getView()); pre.visible = I; steps[8].cards(); },
      leave() { leave(); stage.state.inj.home.set(0, 0, 0); },
      input: { 'e-di': v => { X.idi = v; steps[8].mode(); }, 'e-cr': v => { X.cr36 = v; redo(steps[8].o()); }, 'e-cn': v => { X.cn = +v; redo(steps[8].o()); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); soot(X.ph9, 0.7, 0.92); if (!pre.visible) return; const r = cyc.res, c = cyc.c, k = r.soc != null && c > 360 + r.soc ? Math.min(1, (c - 360 - r.soc) / 4) * Math.exp(-Math.max(0, c - 375) / 40) : 0; const U = pre.material.uniforms, T = X.s.T + 1300 * k; U.k.value = k; U.sp.value = c > 346 && c < 346 + 26 ? 1 : 0; if (k > 0.03) { tempColor(Math.max(T - 500, 1300), U.a.value); tempColor(Math.max(T + 350, 1900), U.b.value); } else { U.a.value.setRGB(0.36, 0.52, 0.7); U.b.value.setRGB(c > 340 ? 0.8 : 0.5, 0.6, 0.62); } },
      did: () => { const r = cyc.res; return [r.soc == null, X.cn === 60 && X.cr36 >= 17 && X.cr36 <= 19 && r.soc != null, X.ph9 >= 0.88 && r.soc != null]; },
      now: () => { const r = cyc.res; return r.soc == null ? '空氣不夠熱，<b>柴油沒有著火</b>。' : `噴油後 <b>${(r.idA / 10800 * 1000).toFixed(2)} 毫秒</b>著火，扭矩 ${r.torque.toFixed(0)} N·m${X.ph9 > 0.72 ? '，油太多，氧氣不夠，<b>冒黑煙</b>' : ''}。`; },
      cards() { const r = cyc.res, ok = r.soc != null; ui.set('e-r1', C10(sample(r.T, 346))); ui.set('e-r2', ok ? (r.idA / 10800 * 1000).toFixed(2) + ' 毫秒' : '沒有著火'); ui.set('e-r3', ok ? r.torque.toFixed(1) + ' N·m' : '0 N·m'); X.pts = paPts(r); },
      plot(c) { const s = cyc.res.soc; c.lines = [{ pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 346, t: '噴油', c: '#b7791f' }, ...(s == null ? [] : [{ x: 360 + s, t: '著火', c: '#e03131', dy: 24 }])]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },
  ];
  return { n: 3, name: '燃燒與燃料', slow: { 3: '1/20', 5: '1/350', 6: '1/400', 7: '1/460', 8: '1/450' }, steps };
}
