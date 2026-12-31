// 原理圖鑑｜引擎 第 1 章「爆炸與轉動」：密閉燃燒 → 活塞 → 活塞環 → 連桿與曲軸 → 飛輪
import { Shot, Runner, leakArea, orifice, R, G, P0, RAD, slider } from './engine-core.js?v=1490';
import { tempColor } from './engine-gas.js?v=1490';
import { take, pt, todo, why } from './explain.js?v=1490';
import { Color } from 'three';
const jc = new Color();
const bar = p => p / 1e5, N0 = 260;
const SRC = { forte: '<a href="https://ansyshelp.ansys.com/public/Views/Secured/corp/v242/en/forte_th/pgfId-1082878.html" target="_blank" rel="noopener">ANSYS Forte 理論手冊：層流火焰速度</a>（汽油係數 30.5、−54.9 cm/s、1.21）', hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', len: '<a href="https://www.britannica.com/biography/Etienne-Lenoir" target="_blank" rel="noopener">Encyclopaedia Britannica：Étienne Lenoir</a>' };

export function chapter1(X) {
  const { stage, ui } = X, { gas, pose, arrow, line } = stage;
  const SLOW = 1 / 40;
  let s = null, trace = [], old = null, live = false, tw = 0, lidT = 0, flush = 0, fuel = 16;
  // 引擎時間 → 畫面：把物理狀態交給氣體與箭頭
  function push(dt, sh = s) {
    pose.h = sh.h; pose.th = sh.th; stage.apply();
    Object.assign(gas.S, { y0: pose.crown, y1: pose.yHead, Tu: sh.xb < 1 ? sh.Tu : sh.T, Tb: Math.max(sh.T, sh.xb < 1 ? sh.Tb : sh.T), T: sh.T, xb: sh.xb, rf: sh.rf, den: sh.p / P0 * 298 / sh.Tu, lid: sh.lid, soot: sh.phi > 1.12 && sh.xb > 0.5 ? Math.min(1, (sh.phi - 1.12) * 2.2) : 0, plume: sh.lid ? 0 : Math.min(1, (sh.out || 0) * 90 + (sh.lit ? 0.5 : 0)), spark: [0, -5, 0], phi: sh.phi });
  }
  const wallArrows = () => { const dp = bar(s.p - P0), L = Math.min(46, dp * 6), y0 = pose.crown, y1 = pose.yHead, ym = (y0 + y1) / 2;
    arrow('pd', '#e03131', 4).set(-14, y0 + 2, 0, 0, -1, L); arrow('pd2', '#e03131', 4).set(14, y0 + 2, 0, 0, -1, L); arrow('pu', '#e03131', 4).set(-22, y1 - 2, 0, 0, 1, s.lid ? L : 0); arrow('pu2', '#e03131', 4).set(22, y1 - 2, 0, 0, 1, s.lid ? L : 0); arrow('pl', '#e03131', 4).set(-38, ym, 0, -1, 0, L); arrow('pr', '#e03131', 4).set(38, ym, 0, 1, 0, L); };
  const gauge = () => { const g = stage.parts.gauge; if (g) g.userData.set(bar(s.p), bar(s.pMax)); }, dial = (...a) => stage.parts.gauge.userData.dial(...a);
  const plugHand = o => ({ id: 'plug', kind: 'tap', mini: true, tip: '點火', parts: ['plug'], tap: () => { fire(); ui.bar(); }, at: () => [6 + pose.lid * 92, pose.yHead + 62 + pose.lid * 46, 0], when: () => !s.lit && !s.burnt && flush <= 0, ...o });
  // 新的一次：保留上一次的曲線當灰線
  function reload(o, keep = true) { if (keep && trace.length > 5) old = trace; trace = []; s = new Shot(o); live = false; tw = 0; gas.fill(s.phi, Math.round(N0 * (s.m0 / 2.5e-4))); gas.S.flash = 0; push(0); }
  function fire(note) { stage.spark(0, 0);
    if (s.burnt || s.lit) { ui.say('燒過的氣體裡沒有氧氣了，火花點不著。先換上新的混合氣。'); return false; }
    if (!s.ignite()) { ui.say(s.fail === 'lean' ? '燃料太少，火花點不著。' : '燃料太多、氧氣不夠，火花點不著。'); gas.S.flash = 0.25; setTimeout(() => { gas.S.flash = 0; }, 90); return false; }
    ui.say(''); live = true; tw = 0; gas.S.flash = 1; setTimeout(() => { gas.S.flash = 0; }, 140); stage.pose.shake = 1.1; return true;
  }
  const fireBtn = () => s.burnt ? { id: 'load', label: '換新的混合氣', icon: 'reload', primary: true } : { id: 'fire', label: '點火', icon: 'spark', primary: true, off: s.lit };
  let nLeak = 0;
  // 粒子數跟著氣體質量走
  const syncMass = how => { const t = Math.round(N0 * (s.m / 2.5e-4)), n = gas.count(); if (n > t + 1) gas.remove(n - t, how); };

  const base = (o) => ({ mode: 'fixed', fuel, ...o });
  const adv = window.ADV.box, src = (...a) => `<p class="small muted en-src">延伸閱讀（數值依通用教科書公式，尚未逐條核對原文）：${a.join('；')}</p>`;
  const chk = (...a) => `<p class="small muted en-src">來源（已開啟核對）：${a.join('；')}</p>`;
  const PT = (xm = 150, ym = 10) => ({ x: [0, xm], y: [0, ym], xl: '時間（毫秒）', yl: '壓力（bar）', xt: [0, xm / 3, xm * 2 / 3, xm], yt: ym === 10 ? [0, 2, 4, 6, 8, 10] : [0, 1, 2, 3, 4, 5] });

  const cur1 = () => X.dbg && X.dbg.cur === steps[2], P = pt, STEEL = '#6b7785', RED = '#e8590c', BLUE = '#1971c2', num = (v, d = 1) => v.toFixed(d);
  const steps = [
    // ---------------------------------------------------------------- 1.1
    { s: '燃燒', t: '密閉空間裡的燃燒',
      ground: () => 158, parts: ['linerS', 'glassS', 'floor', 'lid', 'plug', 'gauge', 'syrB', 'syrF', 'syrP'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [-14, 212, 0], az: 20, el: 13, h: 176, w: 290, hm: 184, wm: 268, atm: [-14, 210, 0] },
      html: () => `${take('燃料在密閉的空間裡燃燒，氣體變熱卻不能膨脹，壓力就升到大氣壓的七倍以上。')}
        <p>${P('linerS,glassS', '容器', STEEL)}的容積是 201 cm³，裡面裝著空氣。${P('syrB,syrF,syrP', '針筒', RED)}推入汽油，${P('plug', '火星塞', STEEL)}放電點火，${P('gauge', '壓力錶', STEEL)}顯示容器裡的<a href="#pressure" data-goto="pressure:0">壓力</a>。上面的${P('lid', '蓋子', STEEL)}可以掀開。</p>
        ${todo([{ do: '燃料 16 mg，按「點火」', see: '約 30 毫秒內升到 7.6 bar，蓋子受到 3.3 kN 的推力，相當於 340 公斤重。' }, { do: '燃料量加到 25 mg，再點火', see: '最高只有 7.0 bar，還有黑煙。氧氣不夠，多出來的汽油燒不完。' }, { do: '按「打開蓋子」，再點火', see: '火一樣燙，壓力卻停在 1 bar，因為氣體從上面跑掉了。' }])}
        ${ui.now()}
        ${ui.ctl('e-fuel', '燃料量', 6, 30, 1, fuel, v => v + ' mg')}
        ${ui.chart('容器裡的壓力')}${ui.res([['e-r1', '最高壓力'], ['e-r2', '蓋子受力']])}${ui.key([[RED, '這一次'], ['#9aa5b1', '上一次']])}
        ${why('壓力從哪裡來', `<p>氣體分子不停撞擊牆面，撞擊力的總和就是壓力。燃燒把氣體加熱到兩千多度，分子速度變快，撞擊也變得更猛、更密集。容積沒有變，分子散不開，所以壓力跟著絕對溫度上升。蓋子掀開以後，氣體可以往外流，壓力就累積不起來。</p>`)}
        ${adv(`<ul class="simple small"><li>容積 201 cm³、一開始 1 bar 與 25 °C，裡面約有 0.24 g 空氣。汽油完全燒掉每 1 g 需要 14.7 g 空氣，所以 16 mg 左右剛好；再多加，氧氣不夠，燒不完。</li>
          <li>定容燃燒的理論壓力約 9–10 bar；這裡算出約 7.5 bar，因為火焰還沒走到底，熱已經從牆壁散掉一部分。</li>
          <li>氣體定律：定容時壓力和絕對溫度成正比，p₂ ÷ p₁ = T₂ ÷ T₁。</li>
          <li>火焰前緣速度＝層流火焰速度 × 氣體膨脹倍率，靜止氣體約 2–3 m/s；火焰速度公式與汽油係數見下方來源。點得著的範圍約是理論混合比的 0.6–1.75 倍（估計值）。</li></ul>`, '進階：容積、理論壓力與火焰速度')}${chk(SRC.forte)}${src(SRC.hey, '散熱係數為估計值；粒子顆數為示意')}`,
      labels: () => [['火星塞', [6 + pose.lid * 110, pose.yHead + 46 + pose.lid * 34, 0]], ['蓋子', [-54 + pose.lid * 96, 226 + pose.lid * 70, 0], 'l'], ['密閉容器', [-47, 184, 0], 'l']],
      enter() { old = null; X.t1 = 0; dial(12, 1); reload(base({ mode: 'fixed' }), false); pose.mode = 'free'; pose.gap = 0; pose.lid = lidT = 0; flush = 0; gas.S.paths = null; X.chart.set(PT()); steps[0].cards(); },
      hands: () => [{ id: 'syr', kind: 'x', tip: '推油', parts: ['syrB', 'syrF', 'syrP'], at: () => [X.syx || -130, 186, 12], when: () => flush <= 0, down() { X.fu = fuel; }, move(d) { X.fu = Math.max(6, Math.min(30, X.fu + d * 24 / 34)); if (Math.round(X.fu) !== fuel) ui.put('e-fuel', Math.round(X.fu)); } },
        { id: 'lid', kind: 'y', tip: '掀蓋子', parts: ['lid'], at: () => [-34 + pose.lid * 92, pose.yHead + 34 + pose.lid * 46, 10], when: () => flush <= 0 && !s.lit, down() { X.ld = 0; }, move(d) { X.ld += d; if (s.lid ? X.ld > 5 : X.ld < -5) { X.ld = 0; steps[0].act.lid(); ui.bar(); } } }, plugHand()],
      input: { 'e-fuel': v => { fuel = v; const open = !s.lid; reload(base({ lid: !open })); steps[0].cards(); } },
      bar: () => [fireBtn(), { id: 'lid', label: s.lid ? '打開蓋子' : '蓋上蓋子', icon: 'lid' }],
      act: { fire: () => fire(), load() { flush = 1.1; ui.say(''); }, lid() { const L = !s.lid; reload(base({ lid: L })); ui.say(L ? '' : '蓋子打開了：再點一次火。'); } },
      tick(dt) { X.syx = stage.syringe(fuel); lidT += ((s.lid && flush <= 0.35 ? 0 : 1) - lidT) * Math.min(1, dt * 6); pose.lid = lidT;
        if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.8 && flush <= 0.8) gas.remove(400, 'up'); if (flush <= 0) { flush = 0; reload(base({ lid: s.lid })); ui.bar(); } }
        if (live) { s.advance(dt * SLOW); trace.push([s.t * 1e3, bar(s.p)]); if (s.t > 0.15) { live = false; } if (!s.lid) syncMass('up'); steps[0].cards(); }
        push(dt); if (flush <= 0) wallArrows(); else stage.clearMarks(); gauge(); },
      did: () => [s.lid && s.burnt && s.pMax > 6.5e5, s.lid && s.burnt && fuel >= 24 && s.pMax > 5e5, !s.lid && s.burnt],
      now: () => flush > 0 ? '正在換上新的混合氣。' : s.lit && !s.burnt ? `燃燒中，壓力 <b>${num(bar(s.p))} bar</b>。` : s.burnt ? (s.lid ? `最高到 <b>${num(bar(s.pMax))} bar</b>${fuel > 20 ? '，氧氣不夠，有黑煙' : ''}。熱從牆面散掉，壓力慢慢下降。` : '蓋子開著，氣體往外流，壓力沒有升高。') : s.lid ? '還沒點火，容器內外都是 1 bar。' : '蓋子開著，還沒點火。',
      cards() { ui.set('e-r1', `${bar(s.pMax).toFixed(1)} bar`); const F = (s.pMax - P0) * G.A; ui.set('e-r2', F < 60 ? '0 N' : `${(F / 1000).toFixed(1)} kN`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: Math.min(150, s.t * 1e3), y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.2
    { s: '活塞', t: '活塞',
      ground: () => 84, parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'lock'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, fresh: ['liner', 'piston'], view: { at: [10, 178, 0], az: 22, el: 12, h: 236, w: 260, hm: 236, wm: 190, atm: [12, 180, 0] },
      html: () => `${take('把底板換成可以滑動的活塞，氣體的壓力就能推著它走，把熱變成機械功。')}
        <p>${P('piston', '活塞', STEEL)}（piston）剛好塞進${P('liner,glass', '汽缸', STEEL)}，可以上下滑動，紅色箭頭是氣體推它的力。右邊的${P('lock', '插銷', RED)}能把活塞卡住，拔掉才會動。</p>
        ${todo([{ do: '按住活塞往上推，再放手', see: '氣體被壓縮，壓力升高，放手就把活塞彈回來。' }, { do: '按「點火」', see: '活塞被推到底。圖上塗色的面積是氣體做的<a href="#energy" data-goto="energy:0">功</a>，約 56 J。' }, { do: '卡住活塞、推高，點火 1 秒後拔插銷', see: '燃料一樣多，功超過 80 J。太晚拔，熱被缸壁帶走，功反而變少。' }])}
        ${ui.now()}
        ${ui.chart('壓力與容積（p–V 圖）', 178)}${ui.res([['e-r1', '活塞推力'], ['e-r2', '對活塞做的功']])}${ui.key([[RED, '這一次'], ['#9aa5b1', '上一次']])}
        ${why('先壓縮再燒，為什麼功比較多', `<p>功等於推力乘上移動的距離。活塞一開始就能動，火還沒燒完，空間已經變大，壓力升不上去。先把氣體壓小、等它燒完才放開，最高壓力高得多，活塞往下走的每一段推力都比較大，曲線下的面積就變大。引擎裡的<a href="#engine" data-goto="engine:2.1">壓縮行程</a>就是做這件事。</p>`)}
        ${adv(`<ul class="simple small"><li>推力 = (汽缸壓力 − 大氣壓力) × 活塞面積。缸徑 80 mm，面積 50.3 cm²，每 1 bar 壓差約 500 N。</li><li>p–V 圖上，曲線往右走所蓋住的面積就是做的功：W = ∫ p dV。</li><li>同樣 16 mg 燃料，活塞會動的時候最高壓力比上一步低，因為火還在燒，空間已經變大。</li><li>用手拖活塞時以絕熱壓縮計算：p V<sup>1.36</sup> 為定值。活塞與負載合計 3 kg、阻力 250 N（設定值），這一步先當作完全不漏氣。</li></ul>`, '進階：推力與功的算法')}${src(SRC.hey)}`,
      labels: () => [['活塞', [-39, pose.crown - 34, 14], 'l'], ['汽缸', [-47, 206, 0], 'l'], ['插銷', X.lk ? [96, X.lky, 6] : null]],
      enter() { old = null; X.lk = 0; X.up2 = X.pin2 = false; X.lkx = 1; X.lky = 136; dial(20, 1); reload(base({ mode: 'free', fuel: 16 }), false); pose.mode = 'free'; pose.gap = 0; pose.lid = 0; flush = 0; X.chart.set({ x: [0, 520], y: [0, 7], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 130, 260, 390, 520], yt: [0, 2, 4, 6] }); steps[1].cards(); },
      bar: () => [(s.stop || s.burnt) && !X.lk ? { id: 'load', label: '推回去，換新的混合氣', icon: 'reload', primary: true } : { id: 'fire', label: '點火', icon: 'spark', primary: true, off: s.lit || s.burnt }, ...(cur1() ? [] : [{ id: 'lock', label: X.lk ? '拔掉插銷' : '卡住活塞', on: !!X.lk }])],
      act: { fire: () => { trace = [[G.A * s.h * 1e6, bar(s.p)]]; X.tr = 0; X.pin2 = false; if (fire()) s.mode = X.lk ? 'fixed' : 'free'; }, load() { flush = 0.8; ui.say(''); }, lock() { if (flush > 0 || s.stop) return; X.lk = X.lk ? 0 : 1; if (X.lk) X.lky = Math.max(100, pose.crown - 44); else if (s.lit || s.burnt) { X.pin2 = true; s.mode = 'free'; s.v = 0; X.tr = s.t; live = true; stage.pose.shake = 1.4; } } },
      hands: () => [{ id: 'pis', kind: 'y', tip: '拖活塞', parts: ['piston', 'rings'], at: () => [0, pose.crown - 42, 40], when: () => !live && !s.burnt && !s.stop && flush <= 0, down() { X.hold = true; }, move(dy) { if (s.burnt || s.stop || s.lit) return; const h = Math.max(0.014, Math.min(0.1, s.h - dy / 1000)); s.squeeze(h); trace.push([G.A * s.h * 1e6, bar(s.p)]); if (trace.length > 400) trace.shift(); steps[1].cards(); }, up() { X.hold = false; } },
        { id: 'lock', kind: 'tap', tip: '插銷', parts: ['lock'], at: () => [112 + X.lkx * 22, X.lky, 8], when: () => flush <= 0 && !s.stop, tap() { steps[1].act.lock(); ui.bar(); } }, plugHand({ tap: () => steps[1].act.fire() })],
      tick(dt) { if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.6 && flush <= 0.6) gas.remove(400, 'up'); lidT = Math.sin(Math.min(1, flush / 0.8) * Math.PI); pose.lid = lidT; s.h += (0.04 - s.h) * Math.min(1, dt * 7); if (flush <= 0) { pose.lid = 0; reload(base({ mode: 'free', fuel: 16 })); ui.bar(); } }
        if (X.lk && X.hold) X.lky = Math.max(100, pose.crown - 44); X.lkx += ((X.lk && !X.hold ? 0 : 1) - X.lkx) * Math.min(1, dt * 16); stage.state.lock.home.set((44 + X.lkx * 22) * 0.05, X.lky * 0.05, 0.3);
        if (live) { s.advance(dt * SLOW); trace.push([G.A * s.h * 1e6, bar(s.p)]); if (trace.length > 700) trace.shift(); if (X.lk ? s.t > 0.4 : s.stop || s.t - X.tr > 0.13) live = false; steps[1].cards(); }
        else if (!X.hold && !X.lk && !s.burnt && !s.stop && Math.abs(s.h - 0.04) > 1e-4 && flush <= 0) { const k = Math.min(1, dt * 9); s.squeeze(s.h + (0.04 - s.h) * k); trace.push([G.A * s.h * 1e6, bar(s.p)]); steps[1].cards(); }
        push(dt); const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 6, 40, 0, Math.sign(-F) || -1, Math.min(80, Math.abs(F) / 26)); gauge(); },
      did: () => [X.up2, s.stop && !X.pin2, X.pin2 && s.work > 80],
      now: () => { const w = Math.max(0, s.work).toFixed(0); if (X.hold && s.h < 0.034) X.up2 = true;
        if (X.lk && (s.lit || s.burnt)) return s.p >= s.pMax * 0.93 ? `壓力 <b>${num(bar(s.p))} bar</b>，接近最高，<b>現在拔插銷</b>。` : s.lit && !s.burnt ? `燃燒中，壓力 ${num(bar(s.p))} bar，活塞被卡住。` : `壓力已經從 ${num(bar(s.pMax))} bar 降到 ${num(bar(s.p))} bar，熱正在流失。`;
        return s.stop ? `活塞到底，氣體做了 <b>${w} J</b> 的功。` : s.lit || s.burnt ? `活塞往下，已做功 <b>${w} J</b>。` : X.lk ? '插銷卡著。按住活塞可以推得更高，插銷會跟著上去。' : X.hold ? `壓縮到 <b>${num(bar(s.p))} bar</b>。` : '活塞停在平衡位置，上下都是 1 bar。'; },
      cards() { const F = (s.p - P0) * G.A; ui.set('e-r1', `${F < 0 ? '−' : ''}${Math.abs(F) > 995 ? (Math.abs(F) / 1000).toFixed(2) + ' kN' : Math.round(Math.abs(F) / 10) * 10 + ' N'}`); ui.set('e-r2', `${Math.max(0, s.work).toFixed(0)} J`); },
      plot(c) { const pts = trace, V = G.A * s.h * 1e6, a = []; if ((live || s.burnt) && pts.length > 2) a.push({ pts: [...pts, [pts[pts.length - 1][0], 1.013], [pts[0][0], 1.013]], c: 'transparent', fill: 'rgba(232,89,12,.16)', w: 0 }); c.y = [0, Math.max(7, Math.ceil(bar(s.pMax) / 5) * 5)]; c.yt = c.y[1] === 7 ? [0, 2, 4, 6] : Array.from({ length: 6 }, (_, i) => i * (c.y[1] > 25 ? 10 : 5)).filter(v => v <= c.y[1]); c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, ...a, { pts, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: V, y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.3
    { s: '活塞環', t: '活塞環',
      ground: () => 84, parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'rings'], fresh: ['rings'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [6, 176, 0], az: 16, el: 9, h: 234, w: 230, hm: 226, wm: 172, atm: [6, 176, 0] },
      html: () => `${take('活塞和汽缸之間必須留縫才滑得動。活塞環把縫封住，氣體才留得住壓力。')}
        <p>${P('piston', '活塞', STEEL)}比${P('liner,glass', '汽缸', STEEL)}小一圈，間隙約 0.08 mm，3D 裡放大了。活塞側面的溝裡裝著${P('rings', '活塞環', RED)}（piston ring），它有一道缺口，自由時比汽缸大一點，裝進去會往外張，所以一直貼著缸壁。</p>
        ${todo([{ do: '按住活塞往上推，停 2 秒', see: '指針停在原位，漏掉的氣體是 0%。' }, { do: '拆掉活塞環，再推一次、停 2 秒', see: '氣體從縫裡往下漏，指針撐不住，2 秒漏掉一半以上。' }, { do: '不裝活塞環，按「點火」', see: '漏掉約三分之一的燃氣，功只剩 25 J 左右。裝回去再點，有 56 J。' }])}
        ${ui.now()}
        ${ui.seg('e-ring', [['1', '裝上活塞環'], ['0', '拆掉活塞環']], '1')}
        ${ui.chart('汽缸裡的壓力', 150)}${ui.res([['e-r1', '漏掉的氣體'], ['e-r2', '對活塞做的功']])}${ui.key([[RED, '這一次'], ['#9aa5b1', '上一次']])}
        ${why('壓力越高，封得越緊', `<p>燃氣會從環的上方鑽進環槽，繞到環的背後。環背後的壓力高、朝缸壁那一面的壓力低，所以環被往外推，更用力貼住缸壁。因此環本身的彈力不必很大，平常滑動的摩擦小，燃燒時又封得住。</p>`)}
        ${adv(`<ul class="simple small"><li>3D 的縫隙放大約 35 倍（示意）；實際間隙約是缸徑的千分之一上下，金屬受熱膨脹時才不會卡死。</li><li>上面兩道是<b>壓縮環</b>（compression ring）。燃燒氣體會鑽進環的背後，把它更用力壓向汽缸壁，壓力越高封得越緊。</li><li>最下面較寬的一道是<b>油環</b>（oil ring），把汽缸壁上多餘的機油刮回去。</li><li>環要裝得進溝裡，所以留一個小開口（端隙，ring gap，約 0.3 mm，估計值）。各環開口錯開，讓漏氣的路變長。漏到下面的氣體叫<b>竄氣</b>（blow-by）。</li><li>漏氣量以孔口的壅塞流計算，流量係數為估計值。</li></ul>`, '進階：環的種類、端隙與竄氣')}${src(SRC.hey)}`,
      labels: () => [[X.ring === 0 ? '空的環槽' : '壓縮環', [40, pose.crown - 6, 0]], [X.ring === 0 ? '' : '油環', X.ring === 0 ? null : [40, pose.crown - 21, 0]], ['間隙（放大）', [-40, pose.crown - 30, 0], 'l']],
      enter() { old = null; X.ring = 1; X.gap = 0.08; X.lk = 0; X.hold3 = X.h3 = 0; dial(12, 1); reload(base({ mode: 'free', fuel: 16, leak: leakArea(0.08, 1) }), false); pose.mode = 'free'; pose.gap = 0.08 * 35; pose.lid = 0; flush = 0; X.chart.set(PT(120, 5)); steps[2].cards(); },
      re() { X.stageParts(X.ring ? steps[2].parts : steps[2].parts.filter(n => n !== 'rings'), X.ring ? ['rings'] : []); pose.gap = X.gap * 35; reload(base({ mode: 'free', fuel: 16, leak: leakArea(X.gap, X.ring) })); steps[2].cards(); ui.bar(); },
      hands: () => [{ ...steps[1].hands()[0], parts: ['piston'], down() { X.hold = true; X.hold3 = 0; }, move(dy) { if (s.burnt || s.stop || s.lit) return; s.squeeze(Math.max(0.014, Math.min(0.1, s.h - dy / 1000))); steps[2].cards(); } }, { id: 'ring', kind: 'tap', tip: '活塞環', parts: ['rings'], at: () => [44, pose.crown - 14, 20], when: () => !live && flush <= 0, tap() { ui.pick('e-ring', X.ring ? '0' : '1'); } }, plugHand()],
      input: { 'e-ring': v => { X.hold3 = 0; X.ring = +v; steps[2].re(); } },
      bar: () => steps[1].bar(),
      act: { fire: () => fire(), load() { flush = 0.8; ui.say(''); } },
      tick(dt) { if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.6 && flush <= 0.6) gas.remove(400, 'up'); pose.lid = Math.sin(Math.min(1, flush / 0.8) * Math.PI); s.h += (0.04 - s.h) * Math.min(1, dt * 7); if (flush <= 0) { pose.lid = 0; reload(base({ mode: 'free', fuel: 16, leak: leakArea(X.gap, X.ring) })); ui.bar(); } }
        if (live) { s.advance(dt * SLOW); trace.push([s.t * 1e3, bar(s.p)]); if (s.t > 0.12) live = false; syncMass('leak'); steps[2].cards(); }
        let lk = 0; if (!live && !s.burnt && flush <= 0) {   // 用手壓：有縫就一直漏，放手後彈回去、慢慢吸回空氣
          if (s.p > P0 * 1.01) { lk = orifice(0.8 * s.leak, s.p, s.T, P0); const d = Math.min(s.m * 0.1, lk * dt * SLOW); s.m -= d; s.leaked += d; s.p = s.m * R * s.T / (G.A * s.h); syncMass('leak'); }
          if (!X.hold) { const hq = Math.max(0.012, 0.04 * s.m / s.m0); if (Math.abs(s.h - hq) > 1e-4) s.squeeze(s.h + (hq - s.h) * Math.min(1, dt * 9)); if (s.m < s.m0 && s.leak > 1e-6) { s.m = Math.min(s.m0, s.m + s.m0 * dt * 0.5); if (s.m === s.m0) { s.fill(); gas.fill(s.phi, N0); X.leakD = 1; } } }
          X.hold3 = X.hold && bar(s.p) >= 1.5 ? X.hold3 + dt : 0; X.h3 = X.hold && s.h < 0.036 ? (X.h3 || 0) + dt : 0; steps[2].cards(); }
        push(dt); stage.jet((live ? Math.max(0, s.out || 0) : lk * 2) / 0.003, live ? tempColor(Math.max(1300, s.Tb), jc) : jc.set('#8fc4ee'), dt); const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 26, 40, 0, -1, F > 40 ? Math.min(80, F / 26) : 0); gauge(); },
      did: () => [X.ring && X.hold3 > 1.8, !X.ring && X.h3 > 1.8, !X.ring && s.burnt && s.stop],
      now: () => { const lk = Math.round(s.leaked / s.m0 * 100); if (s.stop) return `${X.ring ? '活塞環封住了' : '沒有活塞環'}，漏掉 <b>${lk}%</b>，做功 <b>${Math.max(0, s.work).toFixed(0)} J</b>。`; if (s.lit || s.burnt) return `活塞往下，已漏掉 ${lk}%。`; return X.hold ? `壓力 <b>${num(bar(s.p))} bar</b>，漏掉 ${lk}%。` : '按住活塞往上推，看壓力撐不撐得住。'; },
      cards() { ui.set('e-r1', `${Math.round(s.leaked / s.m0 * 100)} %`); ui.set('e-r2', `${Math.max(0, s.work).toFixed(0)} J`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: Math.min(120, s.t * 1e3), y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.4
    { s: '曲軸', t: '連桿與曲軸',
      parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'rings', 'pin', 'rod', 'crank', 'ccase'], ground: () => -102, fresh: ['ccase', 'crank', 'rod', 'pin'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [0, 88, 0], az: 22, el: 10, h: 424, w: 330, hm: 440, wm: 240, atm: [0, 78, 0] },
      html: () => `${take('連桿和曲軸把活塞的直線運動變成轉動。推力要離開軸心一段距離，才轉得動曲軸。')}
        <p>${P('piston,rings', '活塞', STEEL)}經過${P('pin', '活塞銷', STEEL)}推動${P('rod', '連桿', BLUE)}（connecting rod），連桿再推${P('crank', '曲軸', RED)}（crankshaft）上偏離軸心的曲柄銷。3D 裡的橘線是<a href="#torque" data-goto="torque:0">力臂</a>，也就是推力的作用線到軸心的距離。</p>
        ${todo([{ do: '選「上死點」，按「點火」', see: '活塞在最高點，連桿和曲柄成一直線，力臂是 0。推力再大，曲軸也不動。' }, { do: '選 60°，再點火', see: '力臂約 40 mm，扭矩到 72 N·m，曲軸衝過下死點，又擺回來。' }, { do: '選 120°，再點火', see: '力臂變短，扭矩降到 48 N·m。' }])}
        ${ui.now()}
        <div class="viz-row en-chips" id="e-ang">${[0, 30, 60, 120, 180].map(a => `<button type="button" class="tool-btn" data-ang="${a}">${a === 0 ? '上死點' : a === 180 ? '下死點' : a + '°'}</button>`).join('')}</div>
        ${ui.chart('各曲軸角度的力臂', 150)}${ui.res([['e-r1', '力臂'], ['e-r2', '這次的最大扭矩']])}
        ${why('過了下死點就沒有推力', `<p>扭矩等於推力乘上力臂。活塞往下走時，力臂先變長再變短，到下死點又回到 0，推力也因為氣體膨脹而減弱。過了下死點，活塞要往上走，燃氣已經不出力，曲軸只能靠慣性前進，轉不過上死點就擺回來。要一直轉下去，得加裝<a href="#engine" data-goto="engine:1.5">飛輪</a>。</p>`)}
        ${adv(`<ul class="simple small"><li>上死點（top dead center, TDC）、下死點（bottom dead center, BDC）：活塞換方向的兩個位置。</li><li>扭矩（torque，N·m）= 活塞推力 × 有效力臂。圖上的紅點是目前角度，負值代表會把曲軸往回推。</li><li>有效力臂 = r sin φ [1 + r cos φ ÷ √(L² − r² sin² φ)]；曲柄半徑 r = 40 mm、連桿長 L = 130 mm，最大值約 42 mm，出現在 74° 左右。</li><li>活塞走過的距離叫<b>行程</b>（stroke），等於曲柄半徑的兩倍：80 mm。</li><li>每次點火前，汽缸裡都是 1 bar 的新鮮混合氣，所以靠近上死點時氣體較少（設定）。</li><li>3D 省略了前側的曲柄臂與主軸承，讓連桿和曲柄銷露出來。</li></ul>`, '進階：扭矩、力臂公式與行程')}${src(SRC.hey)}`,
      labels: () => [['活塞銷', [12, pose.yPin, 24]], ['', null], ['連桿', [Math.sin(pose.th) * 22 + 8, 85, 8]], ['曲柄', [Math.sin(pose.th) * 12 + 26, Math.cos(pose.th) * 12 - 22, 0]], ['曲軸箱', [-84, -40, 0], 'l']],
      enter(prev) { old = null; dial(12, 1); X.maxT = 0; X.a4 = null; X.push = 0; const th = 60 * RAD; reload({ mode: 'crank', th, turb: 1.6, Tfric: 4 }, false); pose.mode = 'crank'; pose.hc = 0.010; pose.gap = 0; pose.lid = 0; flush = 0; X.chart.set({ x: [0, 360], y: [-50, 50], xl: '曲軸角度', yl: '力臂（mm）', xt: [0, 90, 180, 270, 360], yt: [-40, -20, 0, 20, 40], fmtX: v => v + '°' }); arm = Array.from({ length: 121 }, (_, i) => [i * 3, slider(i * 3 * RAD).d * 1000]); steps[3].cards(); },
      bar: () => [fireBtn()],
      setA(a) { const th = a; reload({ mode: 'crank', th, turb: 1.6, Tfric: 4 }, false); steps[3].cards(); },
      act: { fire: () => { if (live) return; X.maxT = 0; X.a4 = ((s.th % 6.2832) + 6.2832) % 6.2832; if (fire()) { const d = Math.abs(slider(s.th).d); void d; } }, load() { steps[3].setA(s.th); ui.say(''); ui.bar(); } },
      click(e) { const b = e.target.closest('[data-ang]'); if (!b) return; X.goA = +b.dataset.ang * RAD; ui.say(''); if (s.burnt || s.lit) { steps[3].setA(((s.th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)); ui.bar(); } },
      hands: () => [{ id: 'crk', kind: 'rot', tip: '拖曲軸', parts: ['crank', 'rod', 'cw', 'fly'], at: () => [Math.sin(pose.th) * 74, Math.cos(pose.th) * 74, 26], when: () => !live, down() { X.goA = null; if (s.burnt) { steps[3].setA(s.th); ui.bar(); } }, move(d) { if (s.lit) return; steps[3].setA(s.th + d); } },
        { id: 'pp', kind: 'y', tip: '推活塞', parts: ['piston', 'rings'], at: () => [0, pose.crown - 30, 40], when: () => !live, down() { X.goA = null; X.hold = true; X.push = 0; if (s.burnt) { steps[3].setA(s.th); ui.bar(); } }, up() { X.hold = false; X.push = 0; },
          move(dy) { if (s.lit) return; const d = slider(s.th).d * 1000; X.push = Math.max(-60, Math.min(60, X.push * 0.8 - dy * 8)); if (Math.abs(d) < 3) { stage.pose.shake = Math.max(stage.pose.shake, 0.5); return; } steps[3].setA(s.th + Math.max(-0.2, Math.min(0.2, -dy / d))); } }, plugHand({ tap: () => steps[3].act.fire() })],
      tick(dt) { if (X.goA != null && !live) { let d = X.goA - s.th; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.004) { steps[3].setA(X.goA); X.goA = null; } else steps[3].setA(s.th + d * Math.min(1, dt * 8)); }
        if (live) { const k = s.t < 0.07 ? SLOW : Math.min(1 / 9, SLOW + (s.t - 0.07) * 0.9); s.advance(dt * k); X.maxT = Math.max(X.maxT, Math.abs(s.Tg || 0)); if ((s.burnt && s.w === 0 && s.t > 0.09) || s.t > 1.2) live = false; steps[3].cards(); }
        push(dt); const F = (s.p - P0) * G.A, sl = slider(s.th), a = sl.d * 1000, px = Math.sin(s.th) * 40, py = Math.cos(s.th) * 40;
        const pu = X.hold ? X.push : 0; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, pu < 0 ? 1 : -1, pu ? Math.max(18, Math.abs(pu)) : F > 40 ? Math.min(74, F / 30) : 0);
        line('rodl', '#1971c2', 2, true).set(0, pose.yPin, px, py); line('ext', '#1971c2', 1.6, true).set(px, py, a, 0); line('arm', '#e8590c', 6).set(0, 0, Math.abs(a) < 0.8 ? 0.8 : a, 0, 46); gauge(); },
      did: () => { const a = (X.a4 ?? -1) / RAD; return [s.burnt && X.a4 != null && (a < 3 || a > 357), s.burnt && a > 40 && a < 80 && X.maxT > 60, s.burnt && a > 110 && a < 130 && X.maxT > 30]; },
      now: () => { const d = Math.abs(slider(s.th).d * 1000), A = Math.round(((s.th / RAD) % 360 + 360) % 360); if (s.lit || s.burnt) return X.maxT < 1 ? '推力正對軸心，力臂是 0，<b>曲軸不動</b>。' : `從 ${Math.round(X.a4 / RAD)}° 點火，最大扭矩 <b>${X.maxT.toFixed(0)} N·m</b>${live ? '' : `，停在 ${A}°`}。`; return d < 1 ? `${A < 90 || A > 270 ? '上' : '下'}死點：連桿和曲柄成一直線，力臂 <b>0</b>。` : `曲軸角 ${A}°，力臂 <b>${d.toFixed(0)} mm</b>。`; },
      cards() { ui.set('e-r1', `${Math.abs(slider(s.th).d * 1000).toFixed(0)} mm`); ui.set('e-r2', X.maxT > 0.5 ? `${X.maxT.toFixed(0)} N·m` : s.burnt ? '0 N·m' : '—'); },
      plot(c) { const d = ((s.th / RAD) % 360 + 360) % 360; c.lines = [{ pts: arm, c: '#1971c2', w: 2 }]; c.marks = [{ x: 74, t: '力臂最長', dy: 74 }]; c.dots = [{ x: d, y: slider(s.th).d * 1000, t: Math.round(d) + '°' }]; } },

    // ---------------------------------------------------------------- 1.5
    { s: '飛輪', t: '飛輪',
      parts: ['liner', 'glass', 'lid', 'plug', 'piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], ground: () => -Math.max(116, pose.fly * 100 + 4), fresh: ['fly', 'stand'], view: { at: [0, 42, -30], az: 38, el: 12, h: 500, w: 470, hm: 510, wm: 370, atm: [0, 56, -30] },
      html: () => `${take('燃燒只在前半圈推曲軸。飛輪把多出來的能量存成轉動的動能，帶活塞走完後半圈。')}
        <p>${P('fly', '飛輪', RED)}（flywheel）鎖在${P('crank', '曲軸', STEEL)}的尾端，和曲軸一起轉。它又大又重，所以轉速不容易改變。這一步先假設每轉一圈，${P('liner,glass', '汽缸', STEEL)}裡就自動換成新鮮的混合氣。</p>
        ${todo([{ do: '外徑 260 mm，按「啟動」', see: '點火時轉速升高，其餘時間慢慢下降，在 290–370 rpm 之間來回。' }, { do: '轉動中把外徑減到 200 mm', see: '轉速改在 310–500 rpm 之間跳動，整台引擎開始抖。' }, { do: '停下，外徑減到 140 mm，再啟動', see: '存的能量撐不到下一次點火，轉不到一圈就停了。' }])}
        ${ui.now()}
        ${ui.ctl('e-fly', '飛輪外徑', 120, 360, 10, X.flyD || 260, v => v + ' mm')}
        ${ui.chart('曲軸轉速', 160)}${ui.res([['e-r1', '轉速範圍'], ['e-r2', '轉動慣量']])}${ui.key([[RED, '這一次'], ['#9aa5b1', '上一次']])}
        ${why('外徑為什麼影響這麼大', `<p>飛輪存的動能等於 ½ I ω²，其中 I 是<b>轉動慣量</b>（moment of inertia）。外徑變大，質量增加，質量離軸心也更遠，所以 I 和外徑的四次方成正比，外徑加倍就是 16 倍。I 大，同樣一次燃燒造成的轉速變化就小。缺點是加速也變慢，所以跑車的飛輪做得比較輕。</p>`)}
        ${adv(`<ul class="simple small"><li>轉動慣量（moment of inertia，kg·m²）：飛輪抵抗轉速改變的程度，I = ½ m R²。厚度固定 40 mm 時和外徑的四次方成正比，外徑加倍就是 16 倍。</li><li>儲存的動能 = ½ I ω²；每次燃燒多出來的功越小於這個數字，轉速越平穩。</li><li>這一步先假設有人在每圈開頭把廢氣換成新鮮混合氣，不先壓縮就點火。1860 年 Lenoir 的燃氣引擎就是這樣運轉，能轉，但很耗燃料。</li><li>負載含摩擦約 5 N·m，另有隨轉速平方增加的部分（設定值）。飛輪以實心鋼盤計算。</li></ul>`, '進階：轉動慣量、儲存的能量與假設')}${src(SRC.hey, SRC.len, '負載與摩擦為設定值')}`,
      labels: () => [['飛輪', [Math.sin(0.9) * pose.fly * 92, Math.cos(0.9) * pose.fly * 92, -50]]],
      enter() { X.flyD = X.flyD || 260; X.run = new Runner({ Rf: X.flyD / 2000 }); s = X.run.s; s.th = 0.35; s.fill(); X.on = X.stall5 = false; X.n5 = null; X.fireOn = true; trace = []; old = null; X.tE = 0; pose.mode = 'crank'; pose.hc = 0.01; pose.gap = 0; pose.lid = 0; pose.fly = X.flyD / 200; X.goA = null; gas.fill(1, 170); X.chart.set({ x: [0, 1.6], y: [0, 900], xl: '時間（秒）', yl: '轉速（rpm）', xt: [0, 0.4, 0.8, 1.2, 1.6], yt: [0, 300, 600, 900], pad: 40 }); steps[4].cards(); },
      input: { 'e-fly': v => { X.flyD = v; X.n5 = X.on ? X.run.shots : null; const w = s.w; X.run.setFly(v / 2000); pose.fly = v / 200; if (!X.on) steps[4].cards(); } },
      bar: () => X.on ? [{ id: 'cut', label: X.fireOn ? '關掉點火' : '恢復點火', icon: 'spark' }, { id: 'stop', label: '停下', icon: 'stop' }] : [{ id: 'go', label: '啟動', icon: 'play', primary: true }],
      busy: () => X.on || !!X.coast, act: { go(w = 24) { X.coast = 0; X.stall5 = false; X.run.start(w); X.run.on = X.fireOn = true; X.on = true; X.lit0 = -1; if (trace.length > 5) old = trace; trace = []; X.tE = 0; ui.say(''); }, stop() { X.on = false; s.w = 0; }, cut() { X.fireOn = !X.fireOn; X.run.on = X.fireOn; } },
      hands: () => [{ id: 'crk', kind: 'rot', tip: '拖曲軸', parts: ['crank', 'rod', 'fly'], at: () => [Math.sin(pose.th) * 74, Math.cos(pose.th) * 74, 26], key: 0, when: () => !X.on, down() { X.coast = 0; }, move(d) { s.th += d; s.fill(); }, up(v) { if (v > 3.5) steps[4].act.go(Math.min(34, v * 3.2)); else if (Math.abs(v) > 0.4) X.coast = v; ui.bar(); } },
        { id: 'rim', kind: 'x', tip: '飛輪大小', parts: [], glow: ['fly'], at: () => [pose.fly * 100 * 0.94, -pose.fly * 34, -70], move(d) { X.fr = Math.max(120, Math.min(360, (X.fr || X.flyD) + d * 2)); ui.put('e-fly', X.fr); }, down() { X.fr = X.flyD; } }],
      tick(dt) { const R = X.run; if (X.coast && !X.on) { s.th += X.coast * dt; s.fill(); X.coast *= Math.exp(-dt * 1.6); if (Math.abs(X.coast) < 0.05) X.coast = 0; }
        if (X.on && trace.length > 40) { let a = 1e9, b = 0; for (let i = Math.max(0, trace.length - 60); i < trace.length; i++) { const q = trace[i][1]; if (q < a) a = q; if (q > b) b = q; } X.rough = Math.max(0, (b - a) / Math.max(60, b) - 0.22); X.rp = (X.rp || 0) + dt * 60; pose.sx = Math.sin(X.rp) * X.rough * 6; pose.sy = Math.sin(X.rp * 1.7) * X.rough * 5; } else pose.sx = pose.sy = 0;
        if (X.on) { const e = dt / 13; const n0 = R.shots; R.advance(e); X.tE += e; trace.push([X.tE, s.w * 9.549]); if (X.tE > 1.6) { trace.forEach(p => { p[0] -= e; }); X.tE -= e; while (trace.length && trace[0][0] < 0) trace.shift(); if (old) old = null; }
          if (R.shots !== n0 && R.on) { gas.S.flash = 0.7; setTimeout(() => { gas.S.flash = 0; }, 70); stage.pose.shake = 0.5; }
          const want = R.phase === 'pow' ? 170 : Math.round(150 * s.h / 0.045 * (R.phase === 'ex' ? 0.75 : 1)); const n = gas.count(); if (R.phase !== X.ph0) { if (R.phase === 'in') { gas.remove(400); } X.ph0 = R.phase; } if (R.phase === 'in' && n < want) gas.add(Math.min(18, want - n), 1); else if (R.phase === 'ex' && n > want) gas.remove(n - want); else if (R.phase === 'pow' && !s.burnt && !s.lit && R.on === false) { }
          steps[4].cards(); if (R.stalled) { X.on = false; s.w = 0; X.stall5 = true; ui.bar(); } }
        pose.th = s.th; push(dt); if (R.phase === 'ex' || R.phase === 'in') { gas.S.xb = R.phase === 'ex' ? 1 : 0; gas.S.rf = R.phase === 'ex' ? 0.1 : 0; gas.S.Tb = R.phase === 'ex' ? 900 : 300; gas.S.Tu = 300; }
        const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, -1, X.on && F > 150 ? Math.min(74, F / 30) : 0); },
      did: () => { const R = X.run, ok = X.on && X.fireOn; return [ok && R.shots >= 2 && X.flyD >= 240, ok && X.n5 != null && R.shots >= X.n5 + 1 && X.flyD <= 210 && X.flyD >= 160, X.stall5 && X.flyD <= 150]; },
      now: () => { if (X.stall5) return `飛輪 ${X.flyD} mm，存的能量撐不到下一次點火，<b>停住了</b>。`; if (!X.on) return X.coast ? '用手轉的速度不夠，慢慢停下來。' : '引擎停著。按「啟動」，或直接用手把曲軸甩快。'; const w = trace.slice(-90).map(p => p[1]), a = Math.min(...w), b = Math.max(...w); return !X.fireOn ? `沒有點火，靠飛輪滑行，剩 <b>${Math.round(s.w * 9.549 / 10) * 10} rpm</b>。` : w.length < 60 ? '啟動中。' : `每圈的轉速差 <b>${Math.round((b - a) / 10) * 10} rpm</b>${b - a > 200 ? '，很不平穩' : ''}。`; },
      cards() { const w = trace.slice(-90).map(p => p[1]); ui.set('e-r1', w.length ? `${Math.round(Math.min(...w) / 10) * 10}–${Math.round(Math.max(...w) / 10) * 10} rpm` : '—'); ui.set('e-r2', `${X.run.If < 0.1 ? X.run.If.toFixed(3) : X.run.If.toFixed(2)} kg·m²`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = trace.length ? [{ x: trace[trace.length - 1][0], y: trace[trace.length - 1][1] }] : []; } },
  ];
  let arm = [];
  return { n: 1, name: '爆炸與轉動', slow: { 0: '1/40', 1: '1/40', 2: '1/40', 3: '1/40', 4: '1/13' }, steps };
}
