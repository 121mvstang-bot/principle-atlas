// 原理圖鑑｜引擎 第 3 章「燃燒與燃料」：壓縮比 → 混合比 → 點火時機 → 爆震 → 辛烷值 → 柴油與壓燃
import * as THREE from 'three';
import { G, solveCycle, sample } from './engine-core.js?v=1320';
import { u } from './engine-parts.js?v=1320';
import { tempColor } from './engine-gas.js?v=1320';
const bar = p => p / 1e5, sgn = v => v >= 0 ? `上死點後 ${Math.round(v)}°` : `上死點前 ${Math.round(-v)}°`, C10 = K => Math.round((K - 273) / 10) * 10 + ' °C';
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', flu: '<a href="https://www.afs.enea.it/project/neptunius/docs/fluent/html/th/node203.htm" target="_blank" rel="noopener">ANSYS Fluent 理論手冊：點火與爆震模型</a>', forte: '<a href="https://ansyshelp.ansys.com/public/Views/Secured/corp/v242/en/forte_th/pgfId-1082878.html" target="_blank" rel="noopener">ANSYS Forte 理論手冊：層流火焰速度</a>', mit: '<a href="https://web.mit.edu/2.61/www/Lecture%20notes/Lec.%2009%20SI%20engine%20combustion%20I.pdf" target="_blank" rel="noopener">MIT 2.61 講義：火星塞引擎的燃燒</a>', bru: '<a href="https://bura.brunel.ac.uk/bitstream/2438/9201/1/FulltextThesis.pdf" target="_blank" rel="noopener">Brunel 大學博士論文：著火延遲關聯式整理</a>', astm: 'ASTM D2699：Research Octane Number 測試法' };
const LOW = ['piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], SEC = ['liner', 'glass', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'], TOP = ['linerT', ...LOW];
// 可用扭矩（N·m）：每個壓縮比與辛烷值，把點火延後到不爆震、再取最大扭矩（solveCycle 離線掃描，2,000 rpm 全油門）
const OCT = { 92: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.3], [12, 33.5], [13, 33.8]], 95: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 33.8], [13, 33.8]], 98: [[8, 30.8], [9, 31.9], [10, 32.7], [11, 33.5], [12, 34.0], [13, 34.1]] };
const OC = { 92: '#868e96', 95: '#1971c2', 98: '#2f9e44' };

export function chapter3(X) {
  const { stage, ui, cyc } = X, { gas, pose } = stage, adv = window.ADV.box, src = (...a) => `<p class="small muted en-src">延伸閱讀（數值依通用教科書公式，尚未逐條核對原文）：${a.join('；')}</p>`;
  const chk = (...a) => `<p class="small muted en-src">來源（已開啟核對）：${a.join('；')}</p>`;
  const vTop = { at: [0, 212, 0], az: 12, el: 56, h: 128, w: 150, hm: 150, wm: 124, atm: [0, 204, 0] }, vSec = { at: [0, 192, 0], az: 10, el: 8, h: 256, w: 240, hm: 250, wm: 170, atm: [0, 186, 0] };
  let tm = 0; const fuse = fn => { clearTimeout(tm); tm = setTimeout(fn, 45); };
  // top = 從上往下看（玻璃缸頭）；win = [起, 迄, 每秒幾度]
  function enter(o, { top = false, win = null } = {}) { cyc.win = null; gas.S.full = top; gas.S.dim = top ? 2.6 : 1; X.cycEnter(o); cyc.top = top; cyc.win = win; if (win) cyc.rewind(); else { cyc.c = 200; cyc.last = null; cyc.seed(); } }
  function leave() { clearTimeout(tm); cyc.win = null; cyc.top = false; gas.S.full = false; gas.S.dim = 1; cyc.feed = null; cyc.jet = null; cyc.onKnock = null; pre.visible = false; }
  const PA = (ym, yt) => ({ x: [300, 440], y: [0, ym], xl: '曲軸角度（0° = 上死點）', yl: '壓力（bar）', xt: [300, 330, 360, 390, 420], yt, fmtX: v => (v - 360) + '°' });
  const paPts = r => cyc.pa(r, 300, 440, 'pk', 1e-5, 1);
  const scrub = x => { cyc.play = false; cyc.go = null; const jump = Math.abs(x - cyc.c) > 25; cyc.c = x; if (jump) { cyc.last = null; cyc.seed(); } };
  const redo = o => fuse(() => { cyc.set(o); if (cyc.win) cyc.rewind(); else cyc.seed(); steps[X.st3].cards(); });
  const tick = dt => { cyc.tick(dt); X.s = cyc.place(dt, { arrow: !cyc.top }); };
  // 預燃室裡的氣體：打著漩渦的球，顏色跟著溫度
  const pre = new THREE.Mesh(new THREE.SphereGeometry(u(13.4), 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: { nz: gas.U.nz, time: gas.U.time, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, k: { value: 0 }, sp: { value: 0 } }, vertexShader: 'out vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'precision highp sampler3D; in vec3 p; out vec4 o; uniform sampler3D nz; uniform float time, k, sp; uniform vec3 a, b; void main(){ float r = length(p.xy) / 0.67, w = time * (1.5 + 4.0 * k) + 3.0 * (1.0 - r); mat2 m = mat2(cos(w), sin(w), -sin(w), cos(w)); vec2 q = m * p.xy; float n = texture(nz, vec3(q * 0.75, time * 0.12)).r, n2 = texture(nz, vec3(q * 1.7, 0.3 + time * 0.2)).r; float f = clamp((n * 0.6 + n2 * 0.4 - 0.28) * 2.2, 0.0, 1.0); vec3 c = mix(a, b, f); float j = sp * smoothstep(0.16, 0.0, abs(p.x) - 0.03 - 0.12 * (0.67 - p.y)); c = mix(c, vec3(0.95, 0.84, 0.55), j * (1.0 - k)); o = vec4(c, 0.82 + 0.15 * k); }' })); pre.visible = false; pre.raycast = () => {}; pre.renderOrder = 3; stage.headG.add(pre); pre.position.set(u(22), u(27), u(-1)); pre.scale.z = 0.35;
  // 敲擊聲（選用，合成音）
  let ac = null, snd = false; const ping = k => { if (!snd) return; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(0.16 * Math.min(1, k + 0.2), t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.16); g.connect(ac.destination); for (const f of [3200, 5100]) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.18); } };

  const steps = [
    // ---------------------------------------------------------------- 3.1
    { s: '壓縮比', t: '先壓再燒：壓縮比', prob: '同樣一滴油，怎麼換到更多力氣？', parts: SEC, fresh: SEC.slice(-9), ground: () => -134, view: vSec,
      html: () => `<p>點火前先把氣體壓小，燒完之後就有更長的距離可以膨脹，更多熱變成推力。活塞在最下面和最上面時的容積比，叫<b>壓縮比</b>（compression ratio）。</p>
        <p>拉動滑桿：燃燒室變矮，p–V 圖圍住的面積變大。燃料沒有增加，做的功卻變多了。</p>
        ${ui.ctl('e-cr', '壓縮比', 5, 14, 0.5, X.cr31 || 9, v => v.toFixed(1))}
        ${ui.chart('壓力與容積（灰線：壓縮比 6）', 178)}${ui.res([['e-r1', '熱變成功的比例'], ['e-r2', '最高壓力']])}
        ${adv(`<p>理想奧圖循環（Otto cycle）的效率只看壓縮比：<span class="code">η = 1 − r<sub>c</sub><sup>1−γ</sup></span></p><ul class="simple small"><li>γ = 1.4 時，壓縮比 6、9、12 的理想效率是 51%、58%、63%。</li><li>本站模型算出的指示效率（indicated efficiency）只有理想值的六成多：散熱、比熱隨溫度上升、燃燒要花時間，都會吃掉一部分。</li><li>3D 直接把缸頭上下移動來改變燃燒室高度（示意）；上死點間隙 = 行程 ÷（壓縮比 − 1）。</li><li>計算條件：2,000 rpm、全油門、理論混合比、點火提前 20°，這一步先不讓它爆震。</li></ul>`, '進階：奧圖循環效率與計算條件')}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '壓縮比好像越高越好？先記著，第 4 步會看到它的上限。現在先看燃料要放多少。',
      labels: () => [['燃燒室', [-40, pose.yHead - pose.hc * 500, 0], 'l']],
      enter() { X.st3 = 0; enter({ cr: X.cr31 || 9, rpm: 2000, spark: 20, knockOff: true }); X.r0 = X.r0 || cyc.pv(solveCycle({ cr: 6, rpm: 2000, spark: 20, knockOff: true })); X.chart.set({ x: [0, 500], y: [0, 90], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 125, 250, 375, 500], yt: [0, 30, 60, 90] }); steps[0].cards(); },
      leave, input: { 'e-cr': v => { X.cr31 = v; redo({ cr: v }); } }, bar: () => [cyc.playBtn(), { id: 'tdc', label: '停在上死點', icon: 'stop' }], act: { play: cyc.toggle, tdc() { cyc.jump(360); } }, hands: () => [cyc.hand], tick,
      cards() { ui.set('e-r1', (cyc.res.eta * 100).toFixed(0) + ' %'); ui.set('e-r2', bar(cyc.res.pmax).toFixed(0) + ' bar'); X.pts = cyc.pv(); },
      plot(c) { c.lines = [{ pts: X.r0, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.2, fill: 'rgba(232,89,12,.12)' }]; c.dots = [{ x: X.s.h * G.A * 1e6, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.2
    { s: '混合比', t: '油和空氣的比例：混合比', prob: '油多加一點，力氣就會一直變大嗎？', parts: [...SEC, 'pfi'], fresh: ['pfi'], ground: () => -134, view: { at: [-46, 196, 0], az: 10, el: 8, h: 256, w: 310, hm: 240, wm: 256, atm: [-50, 196, 0] },
      html: () => `<p>汽油要和空氣配對才燒得掉：每 1 g 汽油大約要 <b>14.7 g</b> 空氣，叫<b>理論混合比</b>（stoichiometric ratio）。燒完後留下藍點，是空氣太多；留下黃點，是油太多。</p>
        <p>稍微濃一點（約 13）最有力，因為每份空氣都用到了；稍微稀一點（約 18 到 20）最省油。太稀或太濃，火花就點不著。</p>
        ${ui.ctl('e-afr', '空燃比（空氣 ÷ 汽油）', 8, 26, 0.1, X.afr || 14.7, v => v.toFixed(1))}
        ${ui.seg('e-feed', [['pfi', '噴油嘴'], ['carb', '化油器']], X.feed || 'pfi')}
        ${ui.chart('扭矩與效率隨混合比變化', 165)}${ui.res([['e-r1', '扭矩'], ['e-r2', '指示效率']])}
        ${adv(`<ul class="simple small"><li><b>化油器</b>（carburetor）：空氣流過中間變細的喉管，速度變快、壓力變低，把浮筒室裡的汽油吸上來。<b>噴射</b>（fuel injection）：電腦量空氣量，再決定噴油嘴開多久，比例準得多。</li><li>當量比 φ = 14.7 ÷ 空燃比；φ &gt; 1 為濃、φ &lt; 1 為稀。過量空氣係數 λ = 1 ÷ φ。</li><li>一般汽油車多半控制在 14.7 附近，因為三元觸媒只有在這裡能同時處理三種廢氣。</li><li>火焰速度在 φ 約 1.1–1.2 時最快；可燃範圍設為 φ 0.6–1.75（估計值）。粒子比例為示意：理論混合比時畫 1 顆油配 5 顆空氣。</li></ul>`, '進階：化油器、當量比與三元觸媒')}${chk(SRC.forte)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '比例對了。但火焰從火星塞燒到牆邊要時間，這段時間活塞一直在跑。',
      labels: () => X.feed === 'carb' ? [['喉管', [-112, pose.yHead + 72, 0]], ['浮筒室', [-92, pose.yHead + 2, 0]]] : [['噴油嘴', [-108, pose.yHead + 96, 0], 'l'], ['', null]],
      enter() { X.st3 = 1; X.afr = X.afr || 14.7; X.feed = X.feed || 'pfi'; enter({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / X.afr, knockOff: true }); cyc.feed = X.feed; if (X.feed === 'carb') steps[1].setFeed();
        X.chart.set({ x: [8, 26], y: [0, 45], xl: '空燃比', yl: '扭矩（N·m）、效率（%）', xt: [8, 11, 14.7, 18, 22, 26], yt: [0, 15, 30, 45], zones: [[8, 8.4, '#868e96', ''], [24.5, 26, '#868e96', '點不著']] });
        if (!X.cT) { X.cT = []; X.cE = []; const L = [8.5, 9.5, 11, 12, 13, 14.7, 16, 18, 20, 22, 24.4], f = i => { if (i >= L.length) return; const r = solveCycle({ cr: 9.5, rpm: 2000, spark: 24, phi: 14.7 / L[i], knockOff: true }); X.cT.push([L[i], r.torque]); X.cE.push([L[i], r.eta * 100]); setTimeout(() => f(i + 1), 0); }; f(0); } steps[1].cards(); },
      setFeed() { cyc.feed = X.feed; X.stageParts([...SEC, X.feed], [X.feed]); }, leave,
      input: { 'e-afr': v => { X.afr = v; redo({ phi: 14.7 / v }); }, 'e-feed': v => { X.feed = v; steps[1].setFeed(); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle }, hands: () => [cyc.hand], tick,
      cards() { const r = cyc.res, ok = r.eta > 0.05; ui.set('e-r1', ok ? r.torque.toFixed(1) + ' N·m' : '0<small>沒有點著</small>'); ui.set('e-r2', ok ? (r.eta * 100).toFixed(0) + ' %' : '0 %'); ui.say(ok ? '' : X.afr > 14.7 ? '空氣太多，火花點不著。' : '汽油太多，火花點不著。'); },
      plot(c) { const r = cyc.res, ok = r.eta > 0.05; c.lines = [{ pts: X.cE, c: '#2f9e44' }, { pts: X.cT, c: '#e8590c' }]; c.marks = [{ x: 14.7, t: '理論值', dy: 118 }]; c.dots = [{ x: X.afr, y: ok ? r.eta * 100 : 0, c: '#2f9e44', t: '效率' }, { x: X.afr, y: ok ? r.torque : 0, t: '扭矩' }]; } },

    // ---------------------------------------------------------------- 3.3
    { s: '點火時機', t: '提早點火：點火時機', prob: '燃燒不是一瞬間。等活塞到頂才點火，壓力上來時活塞已經跑掉了。', parts: TOP, ground: () => -134, view: vTop,
      html: () => `<p>這裡把缸頭換成透明玻璃，從上往下看。火焰從中間往外擴散，本模型在 2,000 rpm、全油門時，燒完大約要 4 毫秒，曲軸已經轉過 50 度。</p>
        <p>所以火花要在上死點<b>之前</b>就跳，叫<b>點火提前角</b>（spark advance）。最好的時機，是讓壓力峰值落在上死點後 10 到 15 度。太早，燃氣反過來頂住還在上升的活塞。</p>
        ${ui.ctl('e-sp', '點火提前角', 0, 50, 1, X.sp === undefined ? 5 : X.sp, v => v + '°')}
        ${ui.chart('汽缸壓力（可直接拖動圖，灰線：提前 20°）', 178)}${ui.res([['e-r1', '壓力峰值位置'], ['e-r2', '扭矩']])}
        ${adv(`<ul class="simple small"><li>扭矩最大的最小提前角叫 <b>MBT</b>（maximum brake torque timing）。本模型在 2,000 rpm、全油門約 20°。</li><li>燃燒長度與最佳時機都跟負載有關。MIT 講義舉的部分負載例子，燒掉 90% 約轉 35°、50% 約 25°，另一個例子的最佳提前角是 30°；本模型是 42°、28° 與 20°。油門開得小，缸裡殘餘廢氣比例高、燒得慢，通常要更早點；本模型沒有算這個影響。</li><li>轉速越高，同樣幾毫秒曲軸會轉過更多角度，所以要更早點；混合氣稀時火焰慢，也要更早。</li><li>研究用的<b>光學引擎</b>（optical engine）真的把活塞或缸頭換成石英玻璃來拍攝火焰。</li><li>燃燒率用 Wiebe 函數（形狀參數與長度為本模型設定）；火焰半徑由已燃體積反推，假設是球面（示意）。</li></ul>`, '進階：MBT、負載與轉速的影響、光學引擎')}${chk(SRC.mit)}${src(SRC.hey, '曲線為本站模型計算（估計值）')}`,
      next: '提早點火，壓力會更高、更熱。角落裡還沒燒到的混合氣，受得了嗎？',
      labels: () => [['火星塞的位置', [0, pose.yHead + 2, 0]]],
      enter() { X.st3 = 2; if (X.sp === undefined) X.sp = 5; X.pt3 = X.pt3 || paPts(solveCycle({ cr: 9.5, rpm: 2000, spark: 20, knockOff: true })); enter({ cr: 9.5, rpm: 2000, spark: X.sp, knockOff: true }, { top: true, win: [305, 440, 34] }); X.chart.set(PA(90, [0, 30, 60, 90])); steps[2].cards(); },
      leave, input: { 'e-sp': v => { X.sp = v; redo({ spark: v }); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle }, tick,
      cards() { const r = cyc.res; ui.set('e-r1', sgn(r.pmaxA)); ui.set('e-r2', r.torque.toFixed(1) + ' N·m'); X.pts = paPts(r); },
      plot(c) { c.lines = [{ pts: X.pt3, c: '#9aa5b1', w: 1.6 }, { pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 360, t: '' }, { x: 360 - X.sp, t: '點火', c: '#d9480f' }]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },

    // ---------------------------------------------------------------- 3.4
    { s: '爆震', t: '自己先燒起來：爆震', prob: '火焰還沒到，角落的混合氣就被壓得又熱又密。', parts: TOP, ground: () => -134, view: vTop,
      html: () => `<p>火焰往外推，把還沒燒的混合氣擠到牆邊，這團叫<b>末端混合氣</b>（end gas）。它被壓到六、七百度，再撐個一兩毫秒就會自己燒起來，不等火焰。</p>
        <p>一大團氣體同時燒掉，壓力波就在汽缸裡來回撞，發出金屬敲擊聲：這就是<b>爆震</b>（knock）。它會破壞牆邊的隔熱氣層，久了會燒熔活塞。</p>
        ${ui.seg('e-kn', [['0', '正常燃燒'], ['1', '爆震']], X.kn === 0 ? '0' : '1')}
        ${ui.ctl('e-cr', '壓縮比', 8, 14, 0.5, X.cr34 || 12, v => v.toFixed(1))}
        ${ui.chart('汽缸壓力（可直接拖動圖）', 178)}${ui.res([['e-r1', '自燃的混合氣'], ['e-r2', '末端混合氣最高溫']])}
        ${adv(`<p>末端氣體每一刻都在累積自燃的「進度」，加滿 1 就著火（Livengood–Wu 積分）：<span class="code">∫ dt ÷ τ = 1</span>，<span class="code">τ = 17.68 (ON ÷ 100)<sup>3.402</sup> p<sup>−1.7</sup> e<sup>3800 ÷ T</sup></span>（毫秒，p 用 atm、T 用 K，Douaud–Eyzat 式）。</p><ul class="simple small"><li>τ 乘上 2.9，讓 RON 95、壓縮比 10 剛好在爆震邊緣（本模型的校正，估計值）。</li><li>圖上的抖動頻率約 6.4 kHz，對應 80 mm 汽缸的第一個圓周共振；振幅依自燃量估計（示意）。</li><li>白紫色區塊的位置與形狀為示意。「正常燃燒」是換成幾乎不自燃的高辛烷值燃料來比較。</li></ul>`, '進階：自燃的計算、震盪頻率')}${chk(SRC.flu + '（Douaud–Eyzat 式的係數）')}${src(SRC.hey)}`,
      next: '想用高壓縮比，又不要爆震。除了延後點火，還能從燃料下手。',
      labels: () => { const a = cyc.c, k = cyc.res && cyc.res.knock, hot = k != null && a > k && a < k + 40, end = !hot && a > 340 && a < (k == null ? 368 : k); return [[hot ? '末端自燃' : end ? '末端混合氣' : '', hot || end ? [36, pose.yHead, 14] : null]]; },
      enter() { X.st3 = 3; if (X.kn === undefined) X.kn = 1; X.cr34 = X.cr34 || 12; enter(steps[3].o(), { top: true, win: [325, 430, 24] }); cyc.onKnock = ping; X.chart.set(PA(130, [0, 40, 80, 120])); steps[3].cards(); },
      o: () => ({ cr: X.cr34, rpm: 1600, spark: 24, on: X.kn ? 88 : 130 }), leave,
      input: { 'e-kn': v => { X.kn = +v; redo(steps[3].o()); }, 'e-cr': v => { X.cr34 = v; redo(steps[3].o()); } }, scrub, bar: () => [cyc.playBtn(), { id: 'snd', label: snd ? '敲擊聲：開' : '敲擊聲：關', on: snd }], act: { play: cyc.toggle, snd() { snd = !snd; if (snd) ping(0.6); } }, tick,
      cards() { const r = cyc.res; let m = 0; for (let a = 330; a < 400 && sample(r.xb, a) < 0.97 && !(r.knock != null && a >= r.knock); a++) m = Math.max(m, sample(r.Tu, a)); ui.set('e-r1', r.knock == null ? '沒有自燃' : Math.round(r.kFrac * 100) + ' %'); ui.set('e-r2', C10(m)); X.pts = paPts(r); },
      plot(c) { const k = cyc.res.knock; c.lines = [{ pts: X.pts, c: k == null ? '#e8590c' : '#7048e8', w: 2 }]; c.marks = [{ x: 336, t: '點火', c: '#d9480f' }, ...(k == null ? [] : [{ x: k, t: '自燃', c: '#7048e8', dy: 24 }])]; c.dots = [{ x: cyc.c, y: sample(cyc.res.pk, cyc.c) / 1e5 }]; } },

    // ---------------------------------------------------------------- 3.5
    { s: '辛烷值', t: '耐得住不自燃：辛烷值', prob: '同樣是汽油，92、95、98 差在哪裡？', parts: TOP, ground: () => -134, view: vTop,
      html: () => `<p><b>辛烷值</b>（octane number）只說一件事：這種汽油<b>多耐得住不自己燒起來</b>。數字越大，越不容易爆震，而不是能量越多。</p>
        <p>看下面的圖：壓縮比 10 以下，三種油的扭矩完全一樣。壓縮比更高時，低辛烷值的油得延後點火來避開爆震，才輸一點點。照車廠指定的加就好。</p>
        ${ui.seg('e-on', [['92', '92'], ['95', '95'], ['98', '98']], X.ron || 92)}${ui.ctl('e-cr', '壓縮比', 8, 13, 0.5, X.cr35 || 12, v => v.toFixed(1))}
        ${ui.chart('不爆震時能用的最大扭矩', 165)}${ui.res([['e-r1', '點火提前 20° 時'], ['e-r2', '不爆震的最大扭矩']])}
        ${adv(`<ul class="simple small"><li>台灣加油站標示的是<b>研究法辛烷值</b>（RON）。測試時和兩種標準燃料的混合物比較：異辛烷（isooctane）定為 100，正庚烷（n-heptane）定為 0。</li><li>三種汽油每公升的熱值幾乎相同，差別約 1–2%（估計值）。</li><li>圖中每一點都把點火時機延後到不爆震，再取最大扭矩；2,000 rpm、全油門（本站模型掃描，估計值）。縱軸從 30 開始，差距看起來比實際大。</li><li>引擎上的<b>爆震感知器</b>（knock sensor）就是做這件事：聽到敲擊就自動延後點火。</li></ul>`, '進階：RON 的測法、熱值與爆震感知器')}${src(SRC.astm, SRC.hey, '扭矩為本站模型計算（估計值）')}`,
      next: '汽油怕自己燒起來。換個想法：如果故意讓它自己燒呢？', labels: () => [],
      enter() { X.st3 = 4; X.ron = X.ron || 92; X.cr35 = X.cr35 || 12; enter({ cr: X.cr35, rpm: 2000, spark: 20, on: X.ron }, { top: true, win: [330, 430, 26] }); cyc.onKnock = ping; X.chart.set({ x: [8, 13], y: [30, 35], xl: '壓縮比', yl: '扭矩（N·m）', xt: [8, 9, 10, 11, 12, 13], yt: [30, 31, 32, 33, 34, 35] }); steps[4].cards(); },
      leave, input: { 'e-on': v => { X.ron = +v; redo({ on: X.ron }); }, 'e-cr': v => { X.cr35 = v; redo({ cr: v }); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle }, tick,
      best() { const L = OCT[X.ron], i = Math.min(4, Math.floor(X.cr35 - 8)), f = X.cr35 - 8 - i; return L[i][1] + (L[i + 1][1] - L[i][1]) * f; },
      cards() { const r = cyc.res; ui.set('e-r1', r.knock == null ? '不爆震' : r.kFrac < 0.12 ? '輕微爆震' : '爆震'); ui.set('e-r2', steps[4].best().toFixed(1) + ' N·m'); },
      plot(c) { c.lines = [98, 95, 92].map(o => ({ pts: OCT[o], c: OC[o], w: X.ron === o ? 3.4 : 1.8, a: X.ron === o ? 1 : 0.75 })); c.dots = [{ x: X.cr35, y: steps[4].best(), c: OC[X.ron], t: String(X.ron) }]; } },

    // ---------------------------------------------------------------- 3.6
    { s: '柴油', concept: 'diesel', t: '不用火花：柴油與壓燃', prob: '壓縮比受爆震限制，因為油和空氣一起被壓。如果只壓空氣呢？', parts: [...TOP, 'inj'], fresh: ['inj'], ground: () => -134, view: vTop,
      html: () => `<p><b>柴油引擎</b>（diesel engine）進氣時只吸空氣，壓到不到二十分之一，空氣自己就熱到五、六百度。接近上死點才把柴油噴進去，油霧遇到熱空氣，過一下就自己燒起來，不需要火星塞。</p>
        <p>油噴多少就燒多少，所以柴油引擎靠噴油量控制出力。從噴油到著火的空檔叫<b>著火延遲</b>（ignition delay）；<b>十六烷值</b>（cetane number）越高，延遲越短，聲音越柔和。</p>
        ${ui.seg('e-di', [['di', '直接噴射'], ['idi', '預燃室']], X.idi || 'di')}${ui.ctl('e-cr', '壓縮比', 10, 22, 0.5, X.cr36 || 18, v => v.toFixed(1))}
        ${ui.seg('e-cn', [['40', '十六烷值 40'], ['50', '50'], ['60', '60']], X.cn || 50)}
        ${ui.chart('汽缸壓力（可直接拖動圖）', 170)}${ui.res([['e-r1', '噴油當下的空氣'], ['e-r2', '著火延遲']])}
        ${adv(`<ul class="simple small"><li><b>直接噴射</b>（direct injection）：多孔噴油嘴把油噴進主燃燒室，效率高。<b>預燃室</b>（pre-chamber）：油先噴進缸頭裡的小球室，燃燒氣再從喉道衝進主燃燒室，噴油壓力可以低，運轉較柔和，但散熱多、較耗油。Fiat 311R 屬於這一類：見<a href="#machinery" data-goto="machinery:3">曳引機 2.3</a>。</li><li>著火延遲用 Watson 的公式：τ = 3.45 p<sup>−1.02</sup> e<sup>2100 ÷ T</sup>（毫秒，p 用 bar）。壓力指數 −1.02 尚未核對到原文（估計值）；十六烷值的影響依 Hardenberg–Hase 的活化能比例（618,840 ÷ (CN + 25)）套用到這條式子，是本站的組合。</li><li>延遲期間累積的油會一次燒掉，壓力突然上升，就是柴油引擎的「噠噠」聲。</li><li>條件：1,800 rpm、噴油在上死點前 14°、當量比 0.55。噴霧形狀、噴孔數與預燃室位置為示意；壓力曲線不分主燃燒室與預燃室。</li></ul>`, '進階：直噴與預燃室、著火延遲公式')}${chk(SRC.bru + '（A = 3.45、2100）', SRC.flu + '（十六烷值修正）')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      next: '力氣夠大了，但每兩圈只推一下，整台引擎抖得厲害。',
      labels: () => X.idi === 'idi' ? [['預燃室', [37, pose.yHead + 30, 0]], ['噴油嘴', [30, pose.yHead + 92, 0]]] : [['噴油嘴', [6, pose.yHead + 40, 0]], ['', null]],
      enter() { X.st3 = 5; X.idi = X.idi || 'di'; X.cr36 = X.cr36 || 18; X.cn = X.cn || 50; X.chart.set(PA(130, [0, 40, 80, 120])); steps[5].mode(!stage.state.inj.on); },
      o: () => ({ diesel: true, cr: X.cr36, cn: X.cn, phi: 0.55, rpm: 1800, inj: 14, idi: X.idi === 'idi' }),
      getView: () => X.idi === 'idi' ? { at: [6, 222, 0], az: 8, el: 8, h: 150, w: 170, hm: 160, wm: 130, atm: [6, 216, 0] } : vTop,
      mode() { const I = X.idi === 'idi', P = stage.state.inj.home; enter(steps[5].o(), { top: !I, win: [335, 425, 24] }); if (I) { X.stageParts(['liner', 'glass', ...LOW, 'headP', 'inj'], ['headP']); P.set(u(22), u(41), 0); cyc.jet = { p: [9.5, 1, -2], d: [-1, -0.13, -0.12] }; } else { X.stageParts([...TOP, 'inj']); P.set(0, 0, 0); cyc.jet = null; } stage.look(steps[5].getView()); pre.visible = I; steps[5].cards(); },
      leave() { leave(); stage.state.inj.home.set(0, 0, 0); },
      input: { 'e-di': v => { X.idi = v; steps[5].mode(); }, 'e-cr': v => { X.cr36 = v; redo(steps[5].o()); }, 'e-cn': v => { X.cn = +v; redo(steps[5].o()); } }, scrub, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { tick(dt); if (!pre.visible) return; const r = cyc.res, c = cyc.c, k = r.soc != null && c > 360 + r.soc ? Math.min(1, (c - 360 - r.soc) / 4) * Math.exp(-Math.max(0, c - 375) / 40) : 0; const U = pre.material.uniforms, T = X.s.T + 1300 * k; U.k.value = k; U.sp.value = c > 346 && c < 346 + 26 ? 1 : 0; if (k > 0.03) { tempColor(Math.max(T - 500, 1300), U.a.value); tempColor(Math.max(T + 350, 1900), U.b.value); } else { U.a.value.setRGB(0.36, 0.52, 0.7); U.b.value.setRGB(c > 340 ? 0.8 : 0.5, 0.6, 0.62); } },
      cards() { const r = cyc.res, ok = r.soc != null; ui.set('e-r1', C10(sample(r.T, 346))); ui.set('e-r2', ok ? (r.idA / 10800 * 1000).toFixed(2) + ' 毫秒' : '沒有著火'); ui.say(ok ? '' : '空氣不夠熱，柴油沒有著火。'); X.pts = paPts(r); },
      plot(c) { const s = cyc.res.soc; c.lines = [{ pts: X.pts, c: '#e8590c', w: 2.4 }]; c.marks = [{ x: 346, t: '噴油', c: '#b7791f' }, ...(s == null ? [] : [{ x: 360 + s, t: '著火', c: '#e03131', dy: 24 }])]; c.dots = [{ x: cyc.c, y: bar(X.s.p) }]; } },
  ];
  return { n: 3, name: '燃燒與燃料', slow: { 2: '1/350', 3: '1/400', 4: '1/460', 5: '1/450' }, steps };
}
