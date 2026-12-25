// 原理圖鑑｜引擎 第 3 章「燃燒與燃料」：壓縮比 → 混合比 → 化油器 → 噴油嘴 → 三種噴射 → 點火時機 → 爆震 → 辛烷值 → 柴油與壓燃
import * as THREE from 'three';
import { G, VT, solveCycle, sample } from './engine-core.js?v=1420';
import { u } from './engine-parts.js?v=1420';
import { tempColor } from './engine-gas.js?v=1420';
import { fuelBench, injMg, airMg } from './engine-fuel.js?v=1420';
const bar = p => p / 1e5, sgn = v => v >= 0 ? `上死點後 ${Math.round(v)}°` : `上死點前 ${Math.round(-v)}°`, C10 = K => Math.round((K - 273) / 10) * 10 + ' °C';
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', flu: '<a href="https://www.afs.enea.it/project/neptunius/docs/fluent/html/th/node203.htm" target="_blank" rel="noopener">ANSYS Fluent 理論手冊：點火與爆震模型</a>', forte: '<a href="https://ansyshelp.ansys.com/public/Views/Secured/corp/v242/en/forte_th/pgfId-1082878.html" target="_blank" rel="noopener">ANSYS Forte 理論手冊：層流火焰速度</a>', mit: '<a href="https://web.mit.edu/2.61/www/Lecture%20notes/Lec.%2009%20SI%20engine%20combustion%20I.pdf" target="_blank" rel="noopener">MIT 2.61 講義：火星塞引擎的燃燒</a>', bru: '<a href="https://bura.brunel.ac.uk/bitstream/2438/9201/1/FulltextThesis.pdf" target="_blank" rel="noopener">Brunel 大學博士論文：著火延遲關聯式整理</a>', astm: 'ASTM D2699：Research Octane Number 測試法' };
const LOW = ['piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], SEC = ['liner', 'glass', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'], TOP = ['linerT', ...LOW], QD = ['qdB', 'qdK'];
// 可用扭矩（N·m）：每個壓縮比與辛烷值，把點火延後到不爆震、再取最大扭矩（solveCycle 離線掃描，2,000 rpm 全油門）
const OCT = { 92: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.3], [12, 33.5], [13, 33.8]], 95: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 33.8], [13, 33.8]], 98: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 34.0], [13, 34.1]] };
const OC = { 92: '#868e96', 95: '#1971c2', 98: '#2f9e44' };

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
  const scrub = x => { cyc.play = false; cyc.go = null; const jump = Math.abs(x - cyc.c) > 25; cyc.c = x; if (jump) { cyc.last = null; cyc.seed(); } };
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
  const TX = { mech: ['1970 年代的<b>機械式噴射</b>（K-Jetronic）還沒有電腦。空氣把漏斗裡的圓板頂起來，槓桿跟著推柱塞，柱塞升高，出油的縫就開大。噴油嘴從頭到尾都在噴，進氣門關著的時候，油先積在門口。', '它照圓板的高度給油，燒完的結果沒有人檢查。漏斗髒了、彈簧軟了，比例就一直偏著，要用手去調，後來的型號才加上氧感知器。踩一下油門，看圓板先跳起來，油再慢慢跟上。'],
    port: ['<b>歧管噴射</b>（port injection）把噴油嘴插在進氣門前面，一缸一支。空氣流量計量出吸進多少空氣，電腦算好要開多久，油先噴在進氣門背後，等門打開一起進去。', '量空氣難免不準，這裡假設流量計髒了，少量了 8%。排氣管上的<b>氧感知器</b>（oxygen sensor）看燒完還剩不剩氧，太稀就多噴一點，太濃就少一點，圖上的線因此在 14.7 上下小小地來回。拔掉它，線就停在偏稀的地方，要自己動手調。'],
    di: [`<b>缸內直噴</b>（direct injection）把噴油嘴搬進汽缸，要頂得過缸裡的壓力，油壓得拉到 100–200 bar 以上（估計值）。油在缸裡蒸發會吸熱，混合氣涼一點，比較不容易${go('engine:knock', '爆震')}，壓縮比就能做高一些。`, '電腦和氧感知器的做法跟歧管噴射相同，圖上一樣在 14.7 上下來回。踩一下油門比較看看，油直接進汽缸，不會先黏在管壁上，線幾乎不晃。麻煩的是進氣門少了汽油沖洗，背面容易積碳。'] };

  const steps = [
    // ---------------------------------------------------------------- 3.1
    { s: '壓縮比', t: '壓縮比', prob: '同樣一份汽油，點火前壓得多緊，最後拿到的力氣差很多。', parts: SEC, fresh: SEC.slice(-9), ground: () => -134, view: vSec,
      html: () => `<p>把缸頭往下壓，活塞到頂時剩下的空間變得很扁，圖上圍住的面積卻變大了。最低點的容積除以最高點的容積，叫<b>壓縮比</b>（compression ratio）。壓得緊，燒完能膨脹的路就長，拿到的功就多。</p>
        <p>停在 13，再按「晚關」。活塞往上走了一大段，進氣門還開著，先把一些空氣推回去才開始壓，膨脹的路卻沒有變短。最高壓力降了下來，效率還在，力氣少兩成多。油電車的引擎常這樣做，叫<b>阿特金森循環</b>（Atkinson cycle），缺的力氣讓馬達補。</p>
        ${ui.ctl('e-cr', '壓縮比', 5, 14, 0.1, X.cr31 || 9, v => v.toFixed(1))}${ui.seg('e-lic', [['45', '進氣門照常關'], ['100', '晚關']], X.lic || 45)}
        ${ui.chart('壓力與容積（灰線：壓縮比 6）', 128)}${ui.res([['e-r1', '熱變成功的比例'], ['e-r2', '最高壓力']])}
        ${adv(`<p>理想奧圖循環（Otto cycle）的效率只看壓縮比：<span class="code">η = 1 − r<sub>c</sub><sup>1−γ</sup></span></p><ul class="simple small"><li>γ = 1.4 時，壓縮比 6、9、12 的理想效率是 51%、58%、63%。</li><li>本站模型算出的指示效率（indicated efficiency）只有理想值的六成多：散熱、比熱隨溫度上升、燃燒要花時間，都會吃掉一部分。</li><li>3D 直接把缸頭上下移動來改變燃燒室高度（示意）；上死點間隙 = 行程 ÷（壓縮比 − 1）。</li><li>計算條件：2,000 rpm、全油門、理論混合比、點火提前 20°，這一步先不讓它爆震。</li><li>照常關是下死點後 45°，晚關是 100°（估計值）。晚關時空氣還會衝不衝得進來，看<a href="#engine" data-goto="engine:2.4">2.4 氣門正時</a>。詹姆士·阿特金森原本用特殊的連桿做出較長的膨脹行程，現在的引擎靠晚關進氣門達到類似效果。</li></ul>`, '進階：奧圖循環效率與計算條件')}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '壓縮比沒辦法一路加上去，3.7 會碰到上限。先看汽油該加多少。',
      labels: () => { const a = ((cyc.c % 720) + 720) % 720, on = a > 186 && a < 180 + (X.lic || 45); return [['燃燒室', [-40, pose.yHead - pose.hc * 500, 0], 'l'], [on ? '進氣門還開著' : '', on ? [-20, pose.yHead + 92, 0] : null, 'l']]; },
      enter() { X.st3 = 0; enter({ cr: X.cr31 || 9, rpm: 2000, spark: 20, knockOff: true, vt: { ...VT, ivc: X.lic || 45 } }); X.r0 = X.r0 || cyc.pv(solveCycle({ cr: 6, rpm: 2000, spark: 20, knockOff: true })); X.chart.set({ x: [0, 500], y: [0, 90], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 125, 250, 375, 500], yt: [0, 30, 60, 90] }); steps[0].cards(); },
      leave, input: { 'e-cr': v => { X.cr31 = v; redo({ cr: v }); }, 'e-lic': v => { X.lic = +v; redo({ vt: { ...VT, ivc: +v } }); cyc.go = null; cyc.play = true; cyc.c = 175; cyc.last = null; cyc.seed(); } }, bar: () => [cyc.playBtn(), { id: 'tdc', label: '停在上死點', icon: 'stop' }], act: { play: cyc.toggle, tdc() { cyc.jump(360); } },
      goal: () => ['讓四成的熱變成功', cyc.res.eta > 0.397],
      hands: () => [{ id: 'hd', kind: 'y', tip: '壓缸頭', parts: ['head', 'camP'], at: () => [-44, pose.yHead + 60, 8], down() { X.hcm = cyc.res.hc * 1000; }, move(d) { X.hcm = Math.max(80 / 13, Math.min(20, X.hcm + d)); ui.put('e-cr', (80 / X.hcm + 1).toFixed(1)); } }, pisHand()], tick,
      cards() { ui.set('e-r1', (cyc.res.eta * 100).toFixed(0) + ' %'); ui.set('e-r2', bar(cyc.res.pmax).toFixed(0) + ' bar'); X.pts = cyc.pv(); },
      plot(c) { c.lines = [{ pts: X.r0, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.2, fill: 'rgba(232,89,12,.12)' }]; c.dots = [{ x: X.s.h * G.A * 1e6, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.2
    { s: '混合比', t: '混合比', prob: '瓦斯爐的火變黃，代表空氣不夠。引擎裡的油和空氣也要配好。', parts: [...SEC, 'tapB', 'tapW'], fresh: ['tapB', 'tapW'], ground: () => -134, view: { ...vSec, at: [-14, 194, 0], w: 270, atm: [-14, 192, 0], hm: 262, wm: 216 },
      html: () => `<p>1 g 汽油大約要 14.7 g 空氣才能剛好燒完，這個比例叫<b>理論混合比</b>（stoichiometric ratio）。轉左上的手輪加減汽油，看燒完剩下什麼，藍點是多出來的空氣，油太多就燒出黑煙。</p>
        <p>油加濃一點，大約 13，扭矩最大，因為每一份空氣都用上了。想省油就往稀的那邊走，18 到 20 之間效率最好，不過力氣會小一截。再往兩端，火花點不著，引擎就停了。油怎麼照比例送進去，看<a href="#engine" data-goto="engine:carb">化油器</a>和<a href="#engine" data-goto="engine:inject">噴油嘴</a>。</p>
        ${ui.ctl('e-afr', '空燃比（空氣 ÷ 汽油）', 8, 26, 0.1, X.afr || 14.7, v => v.toFixed(1))}
        ${ui.chart('各種混合比的扭矩與效率', 165)}${ui.res([['e-r1', '扭矩'], ['e-r2', '指示效率']])}
        ${adv(`<ul class="simple small"><li>當量比 φ = 14.7 ÷ 空燃比；φ &gt; 1 為濃、φ &lt; 1 為稀。過量空氣係數 λ = 1 ÷ φ。</li><li>一般汽油車多半控制在 14.7 附近，因為三元觸媒只有在這裡能同時處理三種廢氣。</li><li>火焰速度在 φ 約 1.1–1.2 時最快；可燃範圍設為 φ 0.6–1.75（估計值）。粒子比例為示意：理論混合比時畫 1 顆油配 5 顆空氣。</li></ul>`, '進階：當量比與三元觸媒')}${chk(SRC.forte)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '比例知道了，油要怎麼照著送進去？先看沒有電腦的老辦法。',
      labels: () => [],
      enter() { X.st3 = 1; X.afr = X.afr || 14.7; enter({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / X.afr, knockOff: true }); cyc.feed = 'pfi'; cyc.feedP = [[-70, 55, -5], [-60, 48, -7], [-46, 42, -8], [-30, 32, -8], [-22, 18, -8], [-19.5, 4, -6], [-23, -8, -8]];
        X.chart.set({ x: [8, 26], y: [0, 45], xl: '空燃比', yl: '扭矩（N·m）、效率（%）', xt: [8, 11, 14.7, 18, 22, 26], yt: [0, 15, 30, 45], zones: [[8, 8.4, '#868e96', ''], [24.5, 26, '#868e96', '點不著']] });
        if (!X.cT) { X.cT = []; X.cE = []; const L = [8.5, 9.5, 11, 12, 13, 14.7, 16, 18, 20, 22, 24.4], f = i => { if (i >= L.length) return; const r = solveCycle({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / L[i], knockOff: true }); X.cT.push([L[i], r.torque]); X.cE.push([L[i], r.eta * 100]); setTimeout(() => f(i + 1), 0); }; f(0); } steps[1].cards(); },
      leave,
      input: { 'e-afr': v => { X.afr = v; redo({ phi: 14.7 / v }); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      goal: () => ['調到力氣最大', cyc.res.torque > 33],
      hands: () => [{ id: 'fw', kind: 'rot', tip: '加減汽油', parts: ['tapW', 'tapB'], c: () => [-88, pose.yHead + 66], at: () => [-88, pose.yHead + 66, 10], down() { X.af = X.afr; }, move(d) { X.af = Math.max(8, Math.min(26, X.af - d * 3.4)); ui.put('e-afr', X.af.toFixed(1)); } }, pisHand()],
      tick(dt) { stall(dt, cyc.res.eta > 0.05); tick(dt); stage.parts.tapW.rotation.z = (X.afr - 14.7) / 3.4; soot(cyc.res.q.phi, 1.12, 1.5); if (cyc.res.eta <= 0.05) gas.S.soot = 0; },
      cards() { const r = cyc.res, ok = r.eta > 0.05; ui.set('e-r1', ok ? r.torque.toFixed(1) + ' N·m' : '0<small>沒有點著</small>'); ui.set('e-r2', ok ? (r.eta * 100).toFixed(0) + ' %' : '0 %'); ui.say(ok ? '' : X.afr > 14.7 ? '空氣太多，火花點不著。' : '汽油太多，火花點不著。'); },
      plot(c) { const r = cyc.res, ok = r.eta > 0.05; c.lines = [{ pts: X.cE, c: '#2f9e44' }, { pts: X.cT, c: '#e8590c' }]; c.marks = [{ x: 14.7, t: '理論值', dy: 118 }]; c.dots = [{ x: X.afr, y: ok ? r.eta * 100 : 0, c: '#2f9e44', t: '效率' }, { x: X.afr, y: ok ? r.torque : 0, t: '扭矩' }]; } },

    // ---------------------------------------------------------------- 3.3
    { s: '化油器', concept: 'fuel-feed', t: '化油器', prob: '老車沒有電腦，汽油是被空氣自己帶進來的。', parts: [], ground: () => bench.C.mode === 'four' ? bench.Y3 - 151 : bench.Y3 - 65, foot: () => bench.C.mode === 'four' ? { w: 330, d: 110, z: -14 } : { w: 170, d: 110, z: -14 },
      getView: () => bench.C.mode === 'four' ? { at: [34, bench.Y3 - 36, 0], az: 10, el: 9, h: 238, w: 330, wm: 300 } : { at: [-6, bench.Y3 + 1, 0], az: 12, el: 9, h: 150, w: 200, hm: 150, wm: 178 }, view: null,
      html: () => `<p>管子中間縮了一段，叫<b>喉管</b>（venturi）。空氣擠過去時${go('pressure:2', '跑得快')}，壓力也變低，左邊浮筒室的油面還壓著大氣，油就被推上噴嘴，碎成油滴往下走。</p>
        <p>它怕變化。按「猛踩」，空氣馬上衝進來，油慢半拍，車子跟著一頓。過彎時油面斜向一邊，油忽濃忽稀。冷車的油滴黏在管壁上，要關上<b>阻風門</b>（choke）多吸油。四缸共用一個噴嘴，遠的兩缸分得少。轉轉看節氣門，再把浮筒往下壓。</p>
        ${ui.seg('e-cbm', [['ok', '平穩'], ['stab', '猛踩'], ['turn', '過彎'], ['cold', '冷車'], ['four', '四缸']], bench.C.mode)}${ui.ctl('e-thr', '油門', 0, 100, 1, bench.C.thr * 100, v => v + '%')}${ui.ctl('e-rpm', '引擎轉速', 800, 6000, 100, bench.C.rpm, v => v.toLocaleString('en-US') + ' rpm')}
        ${ui.chart('進到汽缸的空燃比，最近 8 秒', 106)}${ui.res([['e-r1', '喉管的風速'], ['e-r2', '比大氣壓低']])}
        ${adv(`<div class="fx"><span class="main">Δp = ½ ρ v²　　汽油流量 ∝ √(Δp − ρ<sub>油</sub> g h)</span></div><ul class="simple small"><li><b>浮筒</b>（float）浮在油上，油面升高就把針閥頂上去、停止進油，油面因此固定在噴嘴下方 5 mm。</li><li><b>主量孔</b>（main jet）是一個小孔，決定油能流多快。<b>乳化管</b>（emulsion tube）側面有洞，先讓一點空氣混進油裡，風速高的時候才不會愈來愈濃。</li><li>油門幾乎全關時喉管的風太弱，吸不動油。這時候節氣門下方有很強的真空，油改走右邊的<b>怠速油路</b>（idle circuit），從節氣門邊緣的小孔出來。</li><li>真的化油器會加一支加速泵，踩油門時先擠一小股油，補那半拍；這裡沒有裝，好看出問題。</li><li>條件：1.6 公升四缸、喉管內徑 28 mm、節氣門 40 mm（示例值）。油慢 0.32 秒、冷車只有 55% 的油蒸發、遠近兩缸差一成多、過彎 0.8 g，都是估計值。流動速度壓縮過。</li></ul>`, '進階：主油路與怠速油路')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      next: '要讓每一缸、每一刻都配得準，得改用電來控制。',
      labels: () => { const Y = bench.Y3, C = bench.C, a = C.four(); return C.mode === 'four' ? a.map((v, i) => [`${i + 1} 缸 <b>${v.toFixed(1)}</b>`, [[-85, -1.5, 81.5, 165][i] - 14, Y - 134, 4]]) : [['浮筒室', [-62, Y - 24, 2], 'l'], ['喉管', [57, Y + 8, 2]], [C.F && C.F.main > 0 ? '噴嘴' : '噴嘴（吸不動油）', [30, Y + 22, 2]], ['節氣門', [59, Y - 37, 2]], ['主量孔', [-22, Y - 40, 2]], [C.F && C.F.idle > 2e-6 ? '怠速油路' : '', C.F && C.F.idle > 2e-6 ? [8, Y - 57, 2] : null], [C.mode === 'cold' ? '阻風門' : '', C.mode === 'cold' ? [59, Y + 50, 2] : null]]; },
      LIST: ['cbBody', 'cbFuel', 'cbFloat', 'cbNeedle', 'cbThr', 'cbChoke'],
      enter() { X.st3 = 2; benchIn(steps[2], () => { bench.C.reset(); bench.show(true, true); }); X.g33 = 0; bench.C.push = 0; X.chart.set({ x: [0, 8], y: [6, 26], xl: '', yl: '空燃比', xt: [], yt: [10, 14.7, 20, 25] }); },
      goal: () => { const C = bench.C; if (C.mode === 'four') return ['', false]; if (C.mode === 'cold') return ['冷車，讓線回到綠帶裡', C.afr > 11 && C.afr < 19]; return ['從一成踩到全開，線不要跑出綠帶', X.g33 === 2]; },
      busy: () => cyc.play || !!X.hold || !bench.ready,
      hands: () => { const Y = bench.Y3; return [{ id: 'cth', kind: 'rot', tip: '轉節氣門', parts: ['cbThr'], c: () => [40, Y - 36], at: () => { const a = (6 + 78 * bench.C.thrNow) * Math.PI / 180; return [40 + 27 * Math.cos(a), Y - 36 - 27 * Math.sin(a), 6]; }, when: () => bench.ready, down() { X.hold = true; if (bench.C.mode === 'stab') ui.pick('e-cbm', 'ok'); X.th3 = bench.C.thr; }, up() { X.hold = false; }, move(d) { X.th3 = Math.max(0, Math.min(1, X.th3 + d / (78 * Math.PI / 180))); ui.put('e-thr', Math.round(X.th3 * 100)); } },
        { id: 'flo', kind: 'y', tip: '壓浮筒', parts: ['cbFloat', 'cbNeedle'], at: () => [-41, Y + 4, 6], when: () => bench.ready, down() { X.hold = true; X.flo = 1; }, up() { X.hold = false; X.flo = 0; }, move(d) { bench.C.push = Math.max(0, Math.min(0.009, bench.C.push - d / 1000)); } },
        { id: 'chk', kind: 'tap', tip: '阻風門', parts: ['cbChoke'], at: () => [64, Y + 48, 6], when: () => bench.ready && bench.C.mode === 'cold', tap() { bench.C.choke = !bench.C.choke; ui.bar(); } }]; },
      list: () => bench.C.mode === 'four' ? [...steps[2].LIST, 'cbMani'] : steps[2].LIST, leave: benchOut,
      input: { 'e-cbm': v => { run(); const was = bench.C.mode; bench.C.mode = v; bench.C.choke = false; if (v === 'turn' && bench.C.thr > 0.25) { setCtl('e-thr', 18); setCtl('e-rpm', 2000); } bench.C.reset(); bench.clear(); if (bench.ready) X.stageParts(steps[2].list(), v === 'four' ? ['cbMani'] : []); if (v === 'four' || was === 'four') { stage.look(steps[2].getView()); stage.labels(steps[2].labels()); } }, 'e-thr': v => { run(); bench.C.thr = v / 100; }, 'e-rpm': v => { run(); bench.C.rpm = v; } },
      bar: () => [cyc.playBtn(), ...(bench.C.mode === 'cold' ? [{ id: 'choke', label: bench.C.choke ? '打開阻風門' : '關上阻風門', on: bench.C.choke }] : [])], act: { play: cyc.toggle, choke() { bench.C.choke = !bench.C.choke; } },
      tick(dt) { const C3 = bench.C; if (!X.flo && C3.push) { C3.push *= Math.exp(-dt * 5); if (C3.push < 1e-5) C3.push = 0; } C3.tick(dt, cyc.play); { const inB = C3.afr > 11 && C3.afr < 19; if (!inB || C3.mode !== 'ok') { if (X.g33 !== 2 || C3.thr < 0.8) X.g33 = 0; } else if (C3.thrNow < 0.15) X.g33 = 1; else if (X.g33 === 1 && C3.thrNow > 0.95 && C3.t > 1) X.g33 = 2; if (cyc.play && C3.t > 0.6 && C3.afr > 20) { X.jit = (X.jit || 0) + dt * 40; pose.sx = Math.sin(X.jit) * 0.8; } else pose.sx = 0; }   // 太稀：引擎一頓一頓
        if (!bench.ready || !bench.C.f) return; const f = bench.C.f; ui.set('e-r1', `${f.v.toFixed(0)} m/s`); ui.set('e-r2', f.dp < 1000 ? `${Math.round(f.dp / 10) * 10} Pa` : `${(f.dp / 1000).toFixed(1)} kPa`); },
      plot(c) { const C = bench.C; c.x = [Math.max(0, C.t - 8), Math.max(8, C.t)]; c.lines = [{ pts: [[c.x[0], 11], [c.x[1], 11], [c.x[1], 19], [c.x[0], 19]], c: 'transparent', fill: 'rgba(47,158,68,.15)', w: 0 }, { pts: [[c.x[0], 14.7], [c.x[1], 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }, { pts: C.hist, c: '#e8590c', w: 2.2 }]; c.dots = C.hist.length ? [{ x: C.t, y: C.afr, t: C.afr > 17 ? '太稀' : C.afr < 11.5 ? '太濃' : '' }] : []; } },

    // ---------------------------------------------------------------- 3.4
    { s: '噴油嘴', concept: 'fuel-feed', t: '噴油嘴與脈寬', prob: '噴油嘴剖開一半，放大來看。', parts: [], ground: () => bench.Y4 - 160, foot: () => ({ w: 260, d: 130, z: -10 }), view: { at: [0, 212, 0], az: 14, el: 8, h: 338, w: 280, hm: 340, wm: 250 },
      html: () => `<p>平常彈簧把針壓在閥座上，後面的汽油有三、四個大氣壓也擠不出來。橘色的線圈一通電，針就被吸起來大約 0.1 mm（畫面放大十幾倍），汽油就從小孔噴成霧。</p>
        <p>每次打開都一樣大，要多噴只能開久一點，通電的這段時間叫<b>脈寬</b>（pulse width），用千分之一秒來算。抓住針往上拉，拉多久就噴多久，試著一次噴進綠色範圍。再踩大油門，馬上又變得太稀。2,000 rpm 時每秒要配十六、七次，所以交給電腦。</p>
        ${ui.ctl('e-ms', '脈寬', 0, 14, 0.1, bench.I.ms, v => v.toFixed(1) + ' 毫秒')}${ui.ctl('e-ld', '油門（吸進的空氣）', 20, 100, 1, bench.I.load * 100, v => v + '%')}
        ${ui.chart('一次噴出的汽油', 140)}${ui.res([['e-r1', '噴出的汽油'], ['e-r2', '空燃比']])}
        ${adv(`<div class="fx"><span class="main">汽油 = 流量 ×（脈寬 − 開啟延遲）</span></div><ul class="simple small"><li>流量每分鐘 250 cc、通電後約 1 毫秒針才離開閥座，都是估計值；太短的脈寬一滴都噴不出來。</li><li>針抬起的高度固定，噴油壓力也固定，流量就跟著固定，時間因此能直接換算成油量。</li><li>條件：單缸 ${Math.round(G.Vd * 1e6)} cc，每 720° 噴一次。綠色範圍是空燃比 13.5–16。畫面放慢 20 倍，油滴數量跟著油量走，大小為示意。</li><li>線圈怎麼把針吸起來，見<a href="#magnet" data-goto="magnet:1">電流生磁</a>。</li></ul>`, '進階：脈寬怎麼換成油量')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      next: '同一支噴油嘴，裝的地方不同，效果差很多。',
      labels: () => { const Y = bench.Y4, I = bench.I; return [[I.pow ? '線圈（通電）' : '線圈', [24, Y + 40, 2]], ['彈簧', [-24, Y + 60, 2], 'l'], [I.lift > 0.5 ? '針（抬起）' : '針', [14, Y - 30, 2]], ['插頭', [-62, Y + 128, 2], 'l'], ['進油', [16, Y + 162, 2]]]; },
      LIST: ['ijBody', 'ijCoil', 'ijNeedle', 'ijSpr', 'ijFuel', 'ijPipe'], list: () => steps[3].LIST,
      enter() { X.st3 = 3; benchIn(steps[3], () => bench.show(true, true)); X.chart.set({ x: [0, 14], y: [0, 42], xl: '脈寬（毫秒）', yl: '汽油（mg）', xt: [0, 2, 4, 6, 8, 10, 12, 14], yt: [0, 10, 20, 30, 40] }); steps[3].cards(); }, leave: benchOut,
      input: { 'e-ms': v => { run(); bench.I.ms = v; steps[3].cards(); }, 'e-ld': v => { run(); bench.I.load = v / 100; steps[3].cards(); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      goal: () => { const a = bench.I.afr(); return ['拉起針，剛好噴進綠色範圍', bench.I.man == null && a > 13.5 && a < 16]; },
      hands: () => [{ id: 'ndl', kind: 'y', tip: '拉住針', parts: ['ijNeedle', 'ijSpr', 'ijCoil'], glow: ['ijNeedle'], at: () => [0, bench.Y4 + 6 + bench.I.lift * 3.6, 8], when: () => bench.ready, down() { bench.clear(); bench.I.man = 0; X.hold = true; }, move() {}, up() { const m = bench.I.man; bench.I.man = null; X.hold = false; if (m > 0.15) { ui.put('e-ms', (m + 1).toFixed(1)); bench.I.t = 20; } } }],
      busy: () => cyc.play || !!X.hold || !bench.ready,
      tick(dt) { const I = bench.I; I.tick(dt, cyc.play); if (I.man != null) { if (I.man > 13) I.man = 13; I.ms = I.man + 1; steps[3].cards(); } },
      cards() { const I = bench.I, m = I.mg(), a = I.afr(); ui.set('e-r1', `${m.toFixed(1)} mg`); ui.set('e-r2', m < 0.05 ? '沒有噴出來' : `${a > 40 ? '40 以上' : a.toFixed(1)}<small>${a > 16 ? '太稀' : a < 13.5 ? '太濃' : '剛好'}</small>`); },
      plot(c) { const I = bench.I, A = airMg(I.load), t = r => 1 + A / r / (injMg(2)); c.zones = [[t(16), t(13.5), '#2f9e44', '剛好', 0.22]]; c.lines = [{ pts: [[0, 0], [1, 0], [14, injMg(14)]], c: '#e8590c', w: 2.4 }, { pts: [[0, A / 14.7], [14, A / 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }]; c.dots = [{ x: I.ms, y: I.mg() }]; } },

    // ---------------------------------------------------------------- 3.5
    { s: '三種噴射', concept: 'fuel-feed', t: '三種汽油噴射', prob: '', parts: SEC, ground: () => -134, view: { at: [-72, 238, 0], az: 8, el: 8, h: 250, w: 545, hm: 250, wm: 440, atm: [-90, 240, 0] },
      html: () => `<p id="e-tx1">${TX[bench.E.type][0]}</p>
        <p id="e-tx2">${TX[bench.E.type][1]}</p>
        ${ui.seg('e-ty', [['mech', '機械式'], ['port', '歧管噴射'], ['di', '缸內直噴']], bench.E.type)}${ui.seg('e-o2', [['1', '接上氧感知器'], ['0', '拔掉']], bench.E.o2 ? '1' : '0')}${ui.ctl('e-ld', '油門', 15, 100, 1, bench.E.load * 100, v => v + '%')}
        ${ui.chart('空燃比，最近 10 秒', 124)}${ui.res([['e-r1', '空燃比'], ['e-r2', '每次通電']])}
        ${adv(`<table class="steps"><tr><th></th><th>機械式</th><th>歧管</th><th>直噴</th></tr><tr><td>噴在哪</td><td>進氣門前</td><td>進氣門前</td><td>汽缸裡</td></tr><tr><td>油壓（估計值）</td><td>約 5 bar</td><td>3–4 bar</td><td>100–200 bar 以上</td></tr><tr><td>怎麼控制油量</td><td>縫開多大</td><td>開多久</td><td>開多久</td></tr></table><ul class="simple small"><li>氧感知器只分得出濃或稀，所以電腦一點一點加、過頭了再一點一點減，這種邊量邊修的做法叫<b>閉迴路</b>（closed loop）。</li><li>油門突然變化時，噴在管壁上的油會慢一點進缸，圖上會晃一下；直噴沒有這個問題。</li><li>直噴的油如果全靠空氣的熱蒸發，混合氣理論上可以涼二十幾度，實際沒有這麼多。</li><li>流量計少量 8%、廢氣延遲 0.25 秒、修正速度都是假設值。機械式的偏差也是示意。</li></ul>`, '進階：三種噴射的比較')}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '油和空氣都準備好了。可是火焰從火星塞燒到牆邊要花時間，這段時間活塞一直在跑。',
      labels: () => { const y = pose.yHead, k = bench.E.type, el = [['空氣流量計', [-318, y + 104, 2]], ['電腦', [-198, y + 188, 2]], ['節氣門', [-205, y + 20, 2]]]; return k === 'mech' ? [['圓板', [-236, y - 14, 2]], ['燃油分配器', [-196, y + 112, 2]], ['節氣門', [-150, y + 20, 2]], ['噴油嘴', [-104, y + 98, 2]], ['', null]] : [...el, k === 'port' ? ['噴油嘴', [-148, y + 84, 2]] : ['噴油嘴', [-122, y + 6, 6]], ['氧感知器', [160, y + 88, 2]]]; },
      LIST: { mech: ['sxPipeK', 'sxDist', 'sxPlg', 'sxLev', 'sxInj', 'sxLine', 'sxThr', 'sxExh'], port: ['sxPipe', 'sxMaf', 'sxThr', 'sxInj', 'sxRail', 'sxEcu', 'sxPcb', 'sxWire', 'sxWireP', 'sxExh', 'sxO2'], di: ['sxPipeD', 'sxMaf', 'sxThr', 'sxInjD', 'sxRailD', 'sxEcu', 'sxPcb', 'sxWire', 'sxWireD', 'sxExh', 'sxO2'] },
      list: () => [...SEC, ...steps[4].LIST[bench.E.type]],
      enter() { X.st3 = 4; enter({ cr: 9.5, rpm: 2000, spark: 22, phi: 1, knockOff: true }); cyc.rpm = 16; steps[4].path(); benchIn(steps[4], () => { bench.E.reset(); bench.show(true, true); }, true); X.chart.set({ x: [0, 10], y: [12, 18], xl: '', yl: '空燃比', xt: [], yt: [12, 14.7, 18] }); steps[4].mode(); },
      path() { cyc.feed = 'pfi'; cyc.feedP = bench.E.type === 'di' ? [[-33, 4, 2], [-25, 1, 0], [-14, -10, -4]] : null; },
      mode() { const m = bench.E.type === 'mech', g = info('e-o2'), a = info('e-tx1'), b = info('e-tx2'); if (g) { g.hidden = m; g.style.display = m ? 'none' : ''; } if (a) { a.innerHTML = TX[bench.E.type][0]; b.innerHTML = TX[bench.E.type][1]; } },
      leave() { cyc.rpm = 24; leave(); },
      input: { 'e-ty': v => { run(); const was = steps[4].list(); bench.E.type = v; bench.E.reset(); bench.clear(); steps[4].path(); steps[4].mode(); if (bench.ready) X.stageParts(steps[4].list(), steps[4].LIST[v].filter(n => !was.includes(n))); }, 'e-o2': v => { run(); bench.E.o2 = v === '1'; }, 'e-ld': v => { run(); bench.E.load = v / 100; } },
      bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      goal: () => [bench.E.type === 'mech' ? '調油量，讓線貼住綠線' : '拔掉感知器，自己讓線貼住綠線', X.t35 > 2],
      hands: () => { const E = bench.E, m = () => E.type === 'mech'; return [{ id: 'th5', kind: 'rot', tip: '踩油門', parts: ['sxThr'], c: () => [m() ? -150 : -205, pose.yHead + 47.5], at: () => { const x = m() ? -150 : -205, a = (8 + 78 * E.now) * Math.PI / 180; return [x - 25 * Math.sin(a), pose.yHead + 47.5 + 25 * Math.cos(a), 10]; }, when: () => bench.ready, down() { X.ld5 = E.load; }, move(d) { X.ld5 = Math.max(0.15, Math.min(1, X.ld5 - d / (78 * Math.PI / 180))); ui.put('e-ld', Math.round(X.ld5 * 100)); } },
        { id: 'o2', kind: 'y', tip: '拔感知器', parts: ['sxO2'], at: () => [150, pose.yHead + 92 + (E.o2 ? 0 : 26), 8], when: () => bench.ready && !m(), down() { X.o2d = 0; }, move(d) { X.o2d += d; if (E.o2 ? X.o2d > 5 : X.o2d < -5) { X.o2d = 0; ui.pick('e-o2', E.o2 ? '0' : '1'); } } },
        { id: 'man', kind: 'x', tip: '調油量', parts: ['sxEcu', 'sxPcb', 'sxDist'], glow: ['sxEcu', 'sxDist'], at: () => m() ? [-222, pose.yHead + 108, 16] : [-150, pose.yHead + 118, 14], when: () => bench.ready && (m() || !E.o2), move(d) { E.man = Math.max(0.7, Math.min(1.4, E.man + d * 0.0035)); } }]; },
      tick(dt) { { const E = bench.E, ok = (E.type === 'mech' || !E.o2) && E.afr && Math.abs(E.afr - 14.7) < 0.35; X.t35 = ok ? (X.t35 || 0) + (cyc.play ? dt : 0) : 0; if (bench.ready) { X.o2y = (X.o2y || 0) + ((E.o2 ? 0 : 26) - (X.o2y || 0)) * Math.min(1, dt * 9); stage.state.sxO2.home.y = u(X.o2y); } }
        tick(dt); bench.E.tick(dt, cyc.play, ((cyc.c % 720) + 720) % 720); if (bench.ready && bench.E.afr) { ui.set('e-r1', bench.E.afr.toFixed(1)); ui.set('e-r2', bench.E.type === 'mech' ? '一直在噴' : `${bench.E.ms().toFixed(1)} 毫秒`); } },
      plot(c) { const E = bench.E; c.x = [Math.max(0, E.t - 10), Math.max(10, E.t)]; c.lines = [{ pts: [[c.x[0], 14.7], [c.x[1], 14.7]], c: '#2f9e44', w: 1.4, dash: [4, 4] }, { pts: E.hist, c: '#e8590c', w: 2.2 }]; c.dots = E.hist.length ? [{ x: E.t, y: E.afr }] : []; } },

    // ---------------------------------------------------------------- 3.6
    { s: '點火時機', t: '點火時機', prob: '缸頭換成透明玻璃，從上往下看。本模型在 2,000 rpm、全油門時，火焰走完大約要 4 毫秒，曲軸已經轉過 50 度。', parts: [...TOP, ...QD], fresh: QD, ground: () => -134, view: vTop,
      html: () => `<p>要是等活塞到頂才點火，壓力上來時活塞早就往下跑了，力氣用不太上。所以火花得提早跳，提早的角度叫<b>點火提前角</b>（spark advance）。</p>
        <p>把拉桿往「早」推，扭矩會先變大再變小。本模型在 20° 左右最好，壓力最高的時刻落在上死點後 13 度。推過 40°，活塞還沒到頂就被燃氣頂回去，整台跟著抖。</p>
        ${ui.ctl('e-sp', '點火提前角', 0, 50, 1, X.sp === undefined ? 5 : X.sp, v => v + '°')}
        ${ui.chart('汽缸壓力（可以拖動圖，灰線：提前 20°）', 178)}${ui.res([['e-r1', '壓力峰值位置'], ['e-r2', '扭矩']])}
        ${adv(`<ul class="simple small"><li>扭矩最大的最小提前角叫 <b>MBT</b>（maximum brake torque timing）。本模型在 2,000 rpm、全油門約 20°。</li><li>燃燒長度與最佳時機都跟負載有關。MIT 講義舉的部分負載例子，燒掉 90% 約轉 35°、50% 約 25°，另一個例子的最佳提前角是 30°；本模型是 42°、28° 與 20°。油門開得小，缸裡殘餘廢氣比例高、燒得慢，通常要更早點；本模型沒有算這個影響。</li><li>轉速越高，同樣幾毫秒曲軸會轉過更多角度，所以要更早點；混合氣稀時火焰慢，也要更早。</li><li>研究用的<b>光學引擎</b>（optical engine）真的把活塞或缸頭換成石英玻璃來拍攝火焰。</li><li>燃燒率用 Wiebe 函數（形狀參數與長度為本模型設定）；火焰半徑由已燃體積反推，假設是球面（示意）。</li></ul>`, '進階：MBT、負載與轉速的影響、光學引擎')}${chk(SRC.mit)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '點得早，壓力高，溫度也高。角落裡還沒燒到的混合氣，不一定撐得住。',
      labels: () => [['火星塞的位置', [0, pose.yHead + 2, 0]], ...ends('早', '晚')],
      goal: () => ['找出力氣最大的點火時機', cyc.res.torque > 32.2],
      hands: () => [lever('點火時機', () => 1 - X.sp / 50, k => ui.put('e-sp', Math.round((1 - k) * 50)))],
      enter() { X.st3 = 5; if (X.sp === undefined) X.sp = 5; X.pt3 = X.pt3 || paPts(solveCycle({ cr: 9.5, rpm: 2000, spark: 20, knockOff: true })); enter({ cr: 9.5, rpm: 2000, spark: X.sp, knockOff: true }, { top: true, win: [305, 440, 34] }); X.chart.set(PA(90, [0, 30, 60, 90])); steps[5].cards(); },
      leave, input: { 'e-sp': v => { X.sp = v; redo({ spark: v }); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); const c = cyc.c; if (cyc.play && X.sp > 32 && c > 345 && c < 380) stage.pose.shake = Math.max(stage.pose.shake, (X.sp - 32) / 18 * 2.2); },
      cards() { const r = cyc.res; ui.set('e-r1', sgn(r.pmaxA)); ui.set('e-r2', r.torque.toFixed(1) + ' N·m'); X.pts = paPts(r); },
      plot(c) { c.lines = [{ pts: X.pt3, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 360, t: '' }, { x: 360 - X.sp, t: '點火', c: '#d9480f' }]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.7
    { s: '爆震', t: '爆震', prob: '開手排車用高檔慢慢跑，突然重踩油門，有時會聽到引擎喀喀作響。', parts: [...TOP, ...QD], ground: () => -134, view: vTop,
      html: () => `<p>拖著圖慢慢看火焰還沒走到的角落。那裡的混合氣被擠在牆邊，叫<b>末端混合氣</b>（end gas）。它被壓到七百多度，再撐一兩毫秒，不等火焰來就自己燒了起來。</p>
        <p>整團一起燒，壓力波在汽缸裡來回撞，那個敲擊聲就是<b>爆震</b>（knock），圖上的曲線也跟著抖。缸壁旁邊有一層隔熱的氣體，爆震會把它打散，活塞頂的邊緣就一點一點被燒壞。晚一點點火，或把壓縮比降低，敲擊就停了。</p>
        ${ui.seg('e-kn', [['0', '正常燃燒'], ['1', '爆震']], X.kn === 0 ? '0' : '1')}
        ${ui.ctl('e-cr', '壓縮比', 8, 14, 0.5, X.cr34 || 12, v => v.toFixed(1))}
        ${ui.chart('汽缸壓力（可以拖動圖）', 148)}${ui.res([['e-r1', '自燃的混合氣'], ['e-r2', '末端混合氣最高溫']])}
        ${adv(`<p>末端氣體每一刻都在累積自燃的「進度」，加滿 1 就著火（Livengood–Wu 積分）：<span class="code">∫ dt ÷ τ = 1</span>，<span class="code">τ = 17.68 (ON ÷ 100)<sup>3.402</sup> p<sup>−1.7</sup> e<sup>3800 ÷ T</sup></span>（毫秒，p 用 atm、T 用 K，Douaud–Eyzat 式）。</p><ul class="simple small"><li>τ 乘上 2.9，讓 RON 95、壓縮比 10 剛好在爆震邊緣（本模型的校正，估計值）。</li><li>圖上的抖動頻率約 6.4 kHz，對應 80 mm 汽缸的第一個圓周共振；振幅依自燃量估計（示意）。</li><li>白紫色區塊的位置與形狀為示意。「正常燃燒」是換成幾乎不自燃的高辛烷值燃料來比較。</li></ul>`, '進階：自燃的計算、震盪頻率')}${chk(SRC.flu + '（Douaud–Eyzat 式的係數）')}${src(SRC.hey)}`,
      next: '壓縮比高，力氣比較大，可是容易爆震。除了延後點火，也可以換一種油。',
      labels: () => { const a = cyc.c, k = cyc.res && cyc.res.knock, hot = k != null && a > k && a < k + 40, end = !hot && a > 340 && a < (k == null ? 368 : k); return [[hot ? '末端自燃' : end ? '末端混合氣' : '', hot || end ? [36, pose.yHead, 14] : null], ...ends('早點火', '晚點火')]; },
      goal: () => ['讓敲擊停下來', X.kn === 1 && cyc.res.knock == null],
      hands: () => [lever('點火時機', () => 1 - X.sp7 / 30, k => { const v = Math.round((1 - k) * 30); if (v !== X.sp7) { X.sp7 = v; redo(steps[6].o()); } })],
      enter() { X.st3 = 6; X.sp7 = 24; if (X.kn === undefined) X.kn = 1; X.cr34 = X.cr34 || 12; enter(steps[6].o(), { top: true, win: [325, 430, 24] }); cyc.onKnock = k => { ping(k); setPits(Math.min(7, X.pit + 0.35 + k * 0.6)); }; X.chart.set(PA(130, [0, 40, 80, 120])); steps[6].cards(); },
      o: () => ({ cr: X.cr34, rpm: 1600, spark: X.sp7, on: X.kn ? 88 : 130 }), leave,
      input: { 'e-kn': v => { X.kn = +v; redo(steps[6].o()); }, 'e-cr': v => { X.cr34 = v; redo(steps[6].o()); } }, scrub, bar: () => [cyc.playBtn(), { id: 'snd', label: snd ? '敲擊聲：開' : '敲擊聲：關', on: snd }], act: { play: cyc.toggle, snd() { snd = !snd; if (snd) ping(0.6); } }, tick,
      cards() { const r = cyc.res; let m = 0; for (let a = 330; a < 400 && sample(r.xb, a) < 0.97 && !(r.knock != null && a >= r.knock); a++) m = Math.max(m, sample(r.Tu, a)); ui.set('e-r1', r.knock == null ? '沒有自燃' : Math.round(r.kFrac * 100) + ' %'); ui.set('e-r2', C10(m)); X.pts = paPts(r); },
      plot(c) { const k = cyc.res.knock; c.lines = [{ pts: X.pts, c: k == null ? '#e8590c' : '#7048e8', w: 2 }]; c.marks = [{ x: 360 - X.sp7, t: '點火', c: '#d9480f' }, ...(k == null ? [] : [{ x: k, t: '自燃', c: '#7048e8', dy: 24 }])]; c.dots = [{ x: cyc.c, y: sample(cyc.res.pk, cyc.c) / 1e5 }]; } },

    // ---------------------------------------------------------------- 3.8
    { s: '辛烷值', t: '辛烷值', prob: '加油站有 92、95、98，不少人以為數字大就比較有力。', parts: [...TOP, ...QD, 'rack', 'oct92', 'oct95', 'oct98'], fresh: ['rack', 'oct92', 'oct95', 'oct98'], ground: () => -134, view: { ...vTop, at: [-16, 208, 6], h: 172, w: 200, atm: [-16, 204, 8], hm: 186, wm: 196 },
      html: () => `<p>這個數字叫<b>辛烷值</b>（octane number），講的是汽油受到擠壓時，多能忍住不自己燒起來。三種油的能量其實差不多。</p>
        <p>看圖，壓縮比 10 以下三條線疊在一起，加哪一種都一樣。到了 12，92 得把點火往後延來躲爆震，扭矩才少了一點點。照車廠指定的加就好，加更貴的不會變得更有力。</p>
        ${ui.seg('e-on', [['92', '92'], ['95', '95'], ['98', '98']], X.ron || 92)}${ui.ctl('e-cr', '壓縮比', 8, 13, 0.5, X.cr35 || 12, v => v.toFixed(1))}
        ${ui.chart('不爆震時能用的最大扭矩', 165)}${ui.res([['e-r1', '點火提前 20° 時'], ['e-r2', '不爆震的最大扭矩']])}
        ${adv(`<ul class="simple small"><li>台灣加油站標示的是<b>研究法辛烷值</b>（RON）。測試時和兩種標準燃料的混合物比較：異辛烷（isooctane）定為 100，正庚烷（n-heptane）定為 0。</li><li>三種汽油每公升的熱值幾乎相同，差別約 1–2%（估計值）。</li><li>圖中每一點都把點火時機延後到不爆震，再取最大扭矩；2,000 rpm、全油門（本站模型掃描，估計值）。縱軸從 30 開始，差距看起來比實際大。</li><li>引擎上的<b>爆震感知器</b>（knock sensor）就是做這件事：聽到敲擊就自動延後點火。</li></ul>`, '進階：RON 的測法、熱值與爆震感知器')}${src(SRC.astm, SRC.hey, '扭矩為本站模型計算（估計值）')}`,
      next: '汽油怕自己燒起來。柴油引擎剛好相反，就是要它自己燒。', labels: () => ends('壓縮比小', '壓縮比大'),
      goal: () => ['壓縮比推到 11，找一種不會敲的油', X.cr35 >= 11 && cyc.res.knock == null],
      hands: () => [lever('壓縮比', () => (X.cr35 - 8) / 5, k => ui.put('e-cr', 8 + k * 5)), ...[92, 95, 98].map((n, i) => ({ id: 'oc' + n, kind: 'tap', mini: i > 0, tip: '換油', parts: ['oct' + n], at: () => [-76, 236, (i - 1) * 30], when: () => X.ron !== n, tap: () => ui.pick('e-on', n) }))],
      enter() { X.st3 = 7; X.ron = X.ron || 92; X.cr35 = X.cr35 || 12; enter({ cr: X.cr35, rpm: 2000, spark: 20, on: X.ron }, { top: true, win: [330, 430, 26] }); cyc.onKnock = k => { ping(k); setPits(Math.min(7, X.pit + 0.2 + k * 0.4)); }; X.chart.set({ x: [8, 13], y: [30, 35], xl: '壓縮比', yl: '扭矩（N·m）', xt: [8, 9, 10, 11, 12, 13], yt: [30, 31, 32, 33, 34, 35] }); steps[7].cards(); },
      leave, input: { 'e-on': v => { X.ron = +v; redo({ on: X.ron }); }, 'e-cr': v => { X.cr35 = v; redo({ cr: v }); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); for (const n of [92, 95, 98]) { const h = stage.state['oct' + n].home, y = u(X.ron === n ? 226 : 214); h.y += (y - h.y) * Math.min(1, dt * 10); } },
      best() { const L = OCT[X.ron], i = Math.min(4, Math.floor(X.cr35 - 8)), f = X.cr35 - 8 - i; return L[i][1] + (L[i + 1][1] - L[i][1]) * f; },
      cards() { const r = cyc.res; ui.set('e-r1', r.knock == null ? '不爆震' : r.kFrac < 0.12 ? '輕微爆震' : '爆震'); ui.set('e-r2', steps[7].best().toFixed(1) + ' N·m'); },
      plot(c) { c.lines = [98, 95, 92].map(o => ({ pts: OCT[o], c: OC[o], w: X.ron === o ? 3.4 : 1.8, a: X.ron === o ? 1 : 0.75 })); c.dots = [{ x: X.cr35, y: steps[7].best(), c: OC[X.ron], t: String(X.ron) }]; } },

    // ---------------------------------------------------------------- 3.9
    { s: '柴油', concept: 'diesel', t: '柴油與壓燃', prob: '曳引機和卡車的柴油引擎，怎麼找都找不到火星塞。', parts: [...TOP, 'inj', ...QD], fresh: ['inj'], ground: () => -134, view: vTop,
      html: () => `<p>它進氣只吸空氣，壓縮比 18，光靠壓縮就讓空氣熱到五百多度。快到上死點時才噴油，不到一毫秒就燒起來，叫<b>壓燃</b>（compression ignition）。</p>
        <p>壓縮比降到 10，空氣不夠熱，十六烷值 40 的油點不著。從噴油到著火的空檔叫<b>著火延遲</b>（ignition delay），十六烷值高的油等得短，引擎聲也柔和一些。要多出力就把拉桿往右推，多噴一點油，噴過頭燒不完，就變成黑煙。</p>
        ${ui.seg('e-di', [['di', '直接噴射'], ['idi', '預燃室']], X.idi || 'di')}${ui.ctl('e-cr', '壓縮比', 10, 22, 0.5, X.cr36 || 18, v => v.toFixed(1))}
        ${ui.seg('e-cn', [['40', '十六烷值 40'], ['50', '50'], ['60', '60']], X.cn || 50)}
        ${ui.chart('汽缸壓力（可以拖動圖）', 118)}${ui.res([['e-r1', '噴油當下的空氣'], ['e-r2', '著火延遲']])}
        ${adv(`<ul class="simple small"><li><b>直接噴射</b>（direct injection）：多孔噴油嘴把油噴進主燃燒室，效率高。<b>預燃室</b>（pre-chamber）：油先噴進缸頭裡的小球室，燃燒氣再從喉道衝進主燃燒室，噴油壓力可以低，運轉較柔和，但散熱多、較耗油。Fiat 311R 屬於這一類：見<a href="#machinery" data-goto="machinery:3">曳引機 2.3</a>。</li><li>著火延遲用 Watson 的公式：τ = 3.45 p<sup>−1.02</sup> e<sup>2100 ÷ T</sup>（毫秒，p 用 bar）。壓力指數 −1.02 尚未核對到原文（估計值）；十六烷值（cetane number）的影響依 Hardenberg–Hase 的活化能比例（618,840 ÷ (CN + 25)）套用到這條式子，是本站的組合。</li><li>延遲期間累積的油會一次燒掉，壓力突然上升，就是柴油引擎的「噠噠」聲。</li><li>條件：1,800 rpm、噴油在上死點前 14°、當量比 0.25–0.95。當量比超過 0.68 左右算開始冒煙（估計值）。噴霧形狀、噴孔數與預燃室位置為示意；壓力曲線不分主燃燒室與預燃室。</li></ul>`, '進階：直噴與預燃室、著火延遲公式')}${chk(SRC.bru + '（A = 3.45、2100）', SRC.flu + '（十六烷值修正）')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      next: '燃燒講完了。這顆引擎夠有力，可是抖得厲害，第 4 章來處理。',
      labels: () => X.idi === 'idi' ? [['預燃室', [37, pose.yHead + 30, 0]], ['噴油嘴', [30, pose.yHead + 92, 0]], ['', null]] : [['噴油嘴', [6, pose.yHead + 40, 0]], ...ends('油少', '油多')],
      goal: () => ['加油加到最多，但不要冒黑煙', cyc.res.soc != null && X.ph9 >= 0.61 && X.ph9 <= 0.68],
      hands: () => [lever('噴油量', () => (X.ph9 - 0.25) / 0.7, k => { const v = Math.round((0.25 + k * 0.7) * 100) / 100; if (v !== X.ph9) { X.ph9 = v; redo(steps[8].o()); } })],
      enter() { X.st3 = 8; X.ph9 = X.ph9 || 0.45; X.idi = X.idi || 'di'; X.cr36 = X.cr36 || 18; X.cn = X.cn || 50; X.chart.set(PA(130, [0, 40, 80, 120])); steps[8].mode(!stage.state.inj.on); },
      o: () => ({ diesel: true, cr: X.cr36, cn: X.cn, phi: X.ph9, rpm: 1800, inj: 14, idi: X.idi === 'idi' }),
      getView: () => X.idi === 'idi' ? { at: [6, 222, 0], az: 8, el: 8, h: 150, w: 170, hm: 160, wm: 130, atm: [6, 216, 0] } : vTop,
      mode() { const I = X.idi === 'idi', P = stage.state.inj.home; enter(steps[8].o(), { top: !I, win: [335, 425, 24] }); if (I) { X.qy = 172; X.stageParts(['liner', 'glass', ...LOW, 'headP', 'inj', ...QD], ['headP']); P.set(u(22), u(41), 0); cyc.jet = { p: [9.5, 1, -2], d: [-1, -0.13, -0.12] }; } else { X.qy = 218; X.stageParts([...TOP, 'inj', ...QD]); P.set(0, 0, 0); cyc.jet = null; } stage.look(steps[8].getView()); pre.visible = I; steps[8].cards(); },
      leave() { leave(); stage.state.inj.home.set(0, 0, 0); },
      input: { 'e-di': v => { X.idi = v; steps[8].mode(); }, 'e-cr': v => { X.cr36 = v; redo(steps[8].o()); }, 'e-cn': v => { X.cn = +v; redo(steps[8].o()); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); soot(X.ph9, 0.68, 0.92); if (!pre.visible) return; const r = cyc.res, c = cyc.c, k = r.soc != null && c > 360 + r.soc ? Math.min(1, (c - 360 - r.soc) / 4) * Math.exp(-Math.max(0, c - 375) / 40) : 0; const U = pre.material.uniforms, T = X.s.T + 1300 * k; U.k.value = k; U.sp.value = c > 346 && c < 346 + 26 ? 1 : 0; if (k > 0.03) { tempColor(Math.max(T - 500, 1300), U.a.value); tempColor(Math.max(T + 350, 1900), U.b.value); } else { U.a.value.setRGB(0.36, 0.52, 0.7); U.b.value.setRGB(c > 340 ? 0.8 : 0.5, 0.6, 0.62); } },
      cards() { const r = cyc.res, ok = r.soc != null; ui.set('e-r1', C10(sample(r.T, 346))); ui.set('e-r2', ok ? (r.idA / 10800 * 1000).toFixed(2) + ' 毫秒' : '沒有著火'); ui.say(ok ? '' : '空氣不夠熱，柴油沒有著火。'); X.pts = paPts(r); },
      plot(c) { const s = cyc.res.soc; c.lines = [{ pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 346, t: '噴油', c: '#b7791f' }, ...(s == null ? [] : [{ x: 360 + s, t: '著火', c: '#e03131', dy: 24 }])]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },
  ];
  return { n: 3, name: '燃燒與燃料', slow: { 3: '1/20', 5: '1/350', 6: '1/400', 7: '1/460', 8: '1/450' }, steps };
}
