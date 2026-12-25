// 原理圖鑑｜引擎 第 1 章「爆炸與轉動」：密閉燃燒 → 活塞 → 活塞環 → 連桿與曲軸 → 飛輪
import { Shot, Runner, leakArea, orifice, R, G, P0, RAD, slider } from './engine-core.js?v=1410';
import { tempColor } from './engine-gas.js?v=1410';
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

  const cur1 = () => X.dbg && X.dbg.cur === steps[2];
  const steps = [
    // ---------------------------------------------------------------- 1.1
    { s: '燃燒', t: '密閉空間裡的燃燒', prob: '一個鐵罐，容積大約是三分之一瓶礦泉水，裡面裝著空氣，左邊的針筒再推進一點汽油，多的時候也不過一兩滴。',
      ground: () => 158, parts: ['linerS', 'glassS', 'floor', 'lid', 'plug', 'gauge', 'syrB', 'syrF', 'syrP'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [-14, 212, 0], az: 20, el: 13, h: 176, w: 290, hm: 184, wm: 268, atm: [-14, 210, 0] },
      html: () => `<p>按「點火」。氣體在幾十毫秒內燒到兩千多度，想膨脹，四面卻都是牆，只好用力往外頂。旁邊的錶會衝到 7 bar 多（平常的大氣大約 1 bar），光是蓋子就被頂了三百多公斤的力。這種往四面頂的力，用<a href="#pressure" data-goto="pressure:0">壓力</a>來算。油推得太多，氧氣不夠燒，壓力反而變小，還會冒黑煙。</p>
        <p>把蓋子掀開，再點一次。火一樣大，也一樣燙，可是氣體從上面跑掉了，指針幾乎沒動。</p>
        ${ui.ctl('e-fuel', '燃料量', 6, 30, 1, fuel, v => v + ' mg')}
        ${ui.chart('罐子裡的壓力')}${ui.res([['e-r1', '最高壓力'], ['e-r2', '頂在蓋子上的力']])}
        ${adv(`<ul class="simple small"><li>容積 201 cm³、一開始 1 bar 與 25 °C，裡面約有 0.24 g 空氣。汽油完全燒掉每 1 g 需要 14.7 g 空氣，所以 16 mg 左右剛好；再多加，氧氣不夠，燒不完。</li>
          <li>定容燃燒的理論壓力約 9–10 bar；這裡算出約 7.5 bar，因為火焰還沒走到底，熱已經從牆壁散掉一部分。</li>
          <li>氣體定律：定容時壓力和絕對溫度成正比，p₂ ÷ p₁ = T₂ ÷ T₁。</li>
          <li>火焰前緣速度＝層流火焰速度 × 氣體膨脹倍率，靜止氣體約 2–3 m/s；火焰速度公式與汽油係數見下方來源。點得著的範圍約是理論混合比的 0.6–1.75 倍（估計值）。</li></ul>`, '進階：容積、理論壓力與火焰速度')}${chk(SRC.forte)}${src(SRC.hey, '散熱係數為估計值；粒子顆數為示意')}`,
      next: '蓋子和底板都被頂得很用力，卻沒有一樣東西在動。下一步把底板換成可以滑的。',
      labels: () => [['火星塞', [6 + pose.lid * 110, pose.yHead + 46 + pose.lid * 34, 0]], ['蓋子', [-54 + pose.lid * 96, 226 + pose.lid * 70, 0], 'l'], ['密閉容器', [-47, 184, 0], 'l']],
      enter() { old = null; X.t1 = 0; dial(12, 1, [8, 8.6]); reload(base({ mode: 'fixed' }), false); pose.mode = 'free'; pose.gap = 0; pose.lid = lidT = 0; flush = 0; gas.S.paths = null; X.chart.set(PT()); steps[0].cards(); },
      goal: () => ['調油量，讓指針衝進綠色', s.pMax > 8.0e5],
      hands: () => [{ id: 'syr', kind: 'x', tip: '推油', parts: ['syrB', 'syrF', 'syrP'], at: () => [X.syx || -130, 186, 12], when: () => flush <= 0, down() { X.fu = fuel; }, move(d) { X.fu = Math.max(6, Math.min(30, X.fu + d * 24 / 34)); if (Math.round(X.fu) !== fuel) ui.put('e-fuel', Math.round(X.fu)); } },
        { id: 'lid', kind: 'y', tip: '掀蓋子', parts: ['lid'], at: () => [-34 + pose.lid * 92, pose.yHead + 34 + pose.lid * 46, 10], when: () => flush <= 0 && !s.lit, down() { X.ld = 0; }, move(d) { X.ld += d; if (s.lid ? X.ld > 5 : X.ld < -5) { X.ld = 0; steps[0].act.lid(); ui.bar(); } } }, plugHand()],
      input: { 'e-fuel': v => { fuel = v; const open = !s.lid; reload(base({ lid: !open })); steps[0].cards(); } },
      bar: () => [fireBtn(), { id: 'lid', label: s.lid ? '打開蓋子' : '蓋上蓋子', icon: 'lid' }],
      act: { fire: () => fire(), load() { flush = 1.1; ui.say(''); }, lid() { const L = !s.lid; reload(base({ lid: L })); ui.say(L ? '' : '蓋子打開了：再點一次火。'); } },
      tick(dt) { X.syx = stage.syringe(fuel); lidT += ((s.lid && flush <= 0.35 ? 0 : 1) - lidT) * Math.min(1, dt * 6); pose.lid = lidT;
        if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.8 && flush <= 0.8) gas.remove(400, 'up'); if (flush <= 0) { flush = 0; reload(base({ lid: s.lid })); ui.bar(); } }
        if (live) { s.advance(dt * SLOW); trace.push([s.t * 1e3, bar(s.p)]); if (s.t > 0.15) { live = false; } if (!s.lid) syncMass('up'); steps[0].cards(); }
        push(dt); if (flush <= 0) wallArrows(); else stage.clearMarks(); gauge(); },
      cards() { ui.set('e-r1', `${bar(s.pMax).toFixed(1)} bar`); const F = (s.pMax - P0) * G.A; ui.set('e-r2', F < 60 ? '0 N' : `${(F / 1000).toFixed(1)} kN<small>約 ${Math.round(F / 9.81 / 10) * 10} 公斤重</small>`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: Math.min(150, s.t * 1e3), y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.2
    { s: '活塞', t: '活塞', prob: '剛才的底板鎖得死死的。這次換上一塊剛好塞進汽缸、可以上下滑的圓柱。',
      ground: () => 84, parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'lock'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, fresh: ['liner', 'piston'], view: { at: [10, 178, 0], az: 22, el: 12, h: 236, w: 260, hm: 236, wm: 190, atm: [12, 180, 0] },
      html: () => `<p>這塊圓柱叫<b>活塞</b>（piston），用手往上壓，粒子擠在一起，壓力升高，一放手它就彈回來，跟堵住針筒的口再去推它一樣。</p>
        <p>點火以後，燃氣推著活塞往下跑，空間變大，壓力也跟著掉。圖上塗橘色的面積，就是活塞這一趟得到的<a href="#energy" data-goto="energy:0">功</a>。右邊的插銷可以先把活塞卡在高處，等壓力上來再拔掉，功會多好幾倍。</p>
        ${ui.chart('壓力與容積（p–V 圖）', 178)}${ui.res([['e-r1', '目前的推力'], ['e-r2', '對活塞做的功']])}
        ${adv(`<ul class="simple small"><li>推力 = (汽缸壓力 − 大氣壓力) × 活塞面積。缸徑 80 mm，面積 50.3 cm²，每 1 bar 壓差約 500 N。</li><li>p–V 圖上，曲線往右走所蓋住的面積就是做的功：W = ∫ p dV。</li><li>同樣 16 mg 燃料，活塞會動的時候最高壓力比上一步低，因為火還在燒，空間已經變大。</li><li>用手拖活塞時以絕熱壓縮計算：p V<sup>1.36</sup> 為定值。活塞與負載合計 3 kg、阻力 250 N（設定值），這一步先當作完全不漏氣。</li></ul>`, '進階：推力與功的算法')}${src(SRC.hey)}`,
      next: '活塞要滑得動，就得做得比汽缸小一點。只是多了這圈縫，氣體會從旁邊漏掉。',
      labels: () => [['活塞', [-39, pose.crown - 34, 14], 'l'], ['汽缸', [-47, 206, 0], 'l'], ['插銷', X.lk ? [96, X.lky, 6] : null]],
      enter() { old = null; X.lk = 0; X.lkx = 1; X.lky = 136; dial(20, 1); reload(base({ mode: 'free', fuel: 16 }), false); pose.mode = 'free'; pose.gap = 0; pose.lid = 0; flush = 0; X.chart.set({ x: [0, 520], y: [0, 7], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 130, 260, 390, 520], yt: [0, 2, 4, 6] }); steps[1].cards(); },
      goal: () => cur1() ? ['用手壓住，讓指針留在綠色裡', X.hold3 > 2.5] : ['讓活塞得到 120 J 以上的功', s.work >= 120],
      bar: () => [(s.stop || s.burnt) && !X.lk ? { id: 'load', label: '推回去，換新的混合氣', icon: 'reload', primary: true } : { id: 'fire', label: '點火', icon: 'spark', primary: true, off: s.lit || s.burnt }, ...(cur1() ? [] : [{ id: 'lock', label: X.lk ? '拔掉插銷' : '卡住活塞', on: !!X.lk }])],
      act: { fire: () => { trace = [[G.A * s.h * 1e6, bar(s.p)]]; X.tr = 0; if (fire()) s.mode = X.lk ? 'fixed' : 'free'; }, load() { flush = 0.8; ui.say(''); }, lock() { if (flush > 0 || s.stop) return; X.lk = X.lk ? 0 : 1; if (X.lk) X.lky = Math.max(100, pose.crown - 44); else if (s.lit || s.burnt) { s.mode = 'free'; s.v = 0; X.tr = s.t; live = true; stage.pose.shake = 1.4; } } },
      hands: () => [{ id: 'pis', kind: 'y', tip: '拖活塞', parts: ['piston', 'rings'], at: () => [0, pose.crown - 42, 40], when: () => !live && !s.burnt && !s.stop && flush <= 0, down() { X.hold = true; }, move(dy) { if (s.burnt || s.stop || s.lit) return; const h = Math.max(0.014, Math.min(0.1, s.h - dy / 1000)); s.squeeze(h); trace.push([G.A * s.h * 1e6, bar(s.p)]); if (trace.length > 400) trace.shift(); steps[1].cards(); }, up() { X.hold = false; } },
        { id: 'lock', kind: 'tap', tip: '插銷', parts: ['lock'], at: () => [112 + X.lkx * 22, X.lky, 8], when: () => flush <= 0 && !s.stop, tap() { steps[1].act.lock(); ui.bar(); } }, plugHand({ tap: () => steps[1].act.fire() })],
      tick(dt) { if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.6 && flush <= 0.6) gas.remove(400, 'up'); lidT = Math.sin(Math.min(1, flush / 0.8) * Math.PI); pose.lid = lidT; s.h += (0.04 - s.h) * Math.min(1, dt * 7); if (flush <= 0) { pose.lid = 0; reload(base({ mode: 'free', fuel: 16 })); ui.bar(); } }
        if (X.lk && X.hold) X.lky = Math.max(100, pose.crown - 44); X.lkx += ((X.lk && !X.hold ? 0 : 1) - X.lkx) * Math.min(1, dt * 16); stage.state.lock.home.set((44 + X.lkx * 22) * 0.05, X.lky * 0.05, 0.3);
        if (live) { s.advance(dt * SLOW); trace.push([G.A * s.h * 1e6, bar(s.p)]); if (trace.length > 700) trace.shift(); if (X.lk ? s.t > 0.4 : s.stop || s.t - X.tr > 0.13) live = false; steps[1].cards(); }
        else if (!X.hold && !X.lk && !s.burnt && !s.stop && Math.abs(s.h - 0.04) > 1e-4 && flush <= 0) { const k = Math.min(1, dt * 9); s.squeeze(s.h + (0.04 - s.h) * k); trace.push([G.A * s.h * 1e6, bar(s.p)]); steps[1].cards(); }
        push(dt); const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 6, 40, 0, Math.sign(-F) || -1, Math.min(80, Math.abs(F) / 26)); gauge(); },
      cards() { const F = (s.p - P0) * G.A; ui.set('e-r1', `${F < 0 ? '−' : ''}${Math.abs(F) > 995 ? (Math.abs(F) / 1000).toFixed(2) + ' kN' : Math.round(Math.abs(F) / 10) * 10 + ' N'}`); ui.set('e-r2', `${Math.max(0, s.work).toFixed(0)} J`); },
      plot(c) { const pts = trace, V = G.A * s.h * 1e6, a = []; if ((live || s.burnt) && pts.length > 2) a.push({ pts: [...pts, [pts[pts.length - 1][0], 1.013], [pts[0][0], 1.013]], c: 'transparent', fill: 'rgba(232,89,12,.16)', w: 0 }); c.y = [0, Math.max(7, Math.ceil(bar(s.pMax) / 5) * 5)]; c.yt = c.y[1] === 7 ? [0, 2, 4, 6] : Array.from({ length: 6 }, (_, i) => i * (c.y[1] > 25 ? 10 : 5)).filter(v => v <= c.y[1]); c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, ...a, { pts, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: V, y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.3
    { s: '活塞環', t: '活塞環', prob: '這圈縫大約 0.08 mm，差不多一張紙的厚度。對燃燒中的高壓氣體來說，已經夠它鑽了。',
      ground: () => 84, parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'rings'], fresh: ['rings'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [6, 176, 0], az: 16, el: 9, h: 234, w: 230, hm: 226, wm: 172, atm: [6, 176, 0] },
      html: () => `<p>拆掉活塞環，用手往上壓，氣從旁邊跑掉，指針撐不住。這樣點火也一樣，熱氣往下竄，等活塞走到底，氣體已經漏掉三分之一，做的功剩不到一半。</p>
        <p>裝回去再壓一次。活塞側面的幾道溝裡，各有一個留了缺口的金屬圈，叫<b>活塞環</b>（piston ring）。它做得比汽缸大一點，塞進去以後一直想撐開，所以會貼著缸壁滑，把縫補起來。圖上的灰線是前一次的結果，兩次可以對著看。</p>
        ${ui.seg('e-ring', [['1', '裝上活塞環'], ['0', '拆掉活塞環']], '1')}
        ${ui.ctl('e-gap', '活塞與汽缸的間隙', 0.03, 0.15, 0.01, 0.08, v => v.toFixed(2) + ' mm')}
        ${ui.chart('汽缸裡的壓力（灰線：前一次）', 150)}${ui.res([['e-r1', '漏掉的氣體'], ['e-r2', '對活塞做的功']])}
        ${adv(`<ul class="simple small"><li>3D 的縫隙放大約 35 倍（示意）；實際間隙約是缸徑的千分之一上下，金屬受熱膨脹時才不會卡死。</li><li>上面兩道是<b>壓縮環</b>（compression ring）。燃燒氣體會鑽進環的背後，把它更用力壓向汽缸壁，壓力越高封得越緊。</li><li>最下面較寬的一道是<b>油環</b>（oil ring），把汽缸壁上多餘的機油刮回去。</li><li>環要裝得進溝裡，所以留一個小開口（端隙，ring gap，約 0.3 mm，估計值）。各環開口錯開，讓漏氣的路變長。漏到下面的氣體叫<b>竄氣</b>（blow-by）。</li><li>漏氣量以孔口的壅塞流計算，流量係數為估計值。</li></ul>`, '進階：環的種類、端隙與竄氣')}${src(SRC.hey)}`,
      next: '現在一次燃燒可以把活塞推到底了，不過推到底就停住。車輪需要的是一直轉。',
      labels: () => [[X.ring === 0 ? '空的環槽' : '壓縮環', [40, pose.crown - 6, 0]], [X.ring === 0 ? '' : '油環', X.ring === 0 ? null : [40, pose.crown - 21, 0]], ['間隙（放大）', [-40, pose.crown - 30, 0], 'l']],
      enter() { old = null; X.ring = 1; X.gap = 0.08; X.lk = 0; X.hold3 = 0; dial(12, 1, [2, 3.2]); reload(base({ mode: 'free', fuel: 16, leak: leakArea(0.08, 1) }), false); pose.mode = 'free'; pose.gap = 0.08 * 35; pose.lid = 0; flush = 0; X.chart.set(PT(120, 5)); steps[2].cards(); },
      re() { X.stageParts(X.ring ? steps[2].parts : steps[2].parts.filter(n => n !== 'rings'), X.ring ? ['rings'] : []); pose.gap = X.gap * 35; reload(base({ mode: 'free', fuel: 16, leak: leakArea(X.gap, X.ring) })); steps[2].cards(); ui.bar(); },
      goal: () => steps[1].goal(),
      hands: () => [{ ...steps[1].hands()[0], parts: ['piston'], down() { X.hold = true; X.hold3 = 0; } }, { id: 'ring', kind: 'tap', tip: '活塞環', parts: ['rings'], at: () => [44, pose.crown - 14, 20], when: () => !live && flush <= 0, tap() { ui.pick('e-ring', X.ring ? '0' : '1'); } }, plugHand()],
      input: { 'e-ring': v => { X.hold3 = 0; X.ring = +v; steps[2].re(); }, 'e-gap': v => { X.gap = v; pose.gap = v * 35; reload(base({ mode: 'free', fuel: 16, leak: leakArea(v, X.ring) })); steps[2].cards(); ui.bar(); } },
      bar: () => steps[1].bar(),
      act: { fire: () => fire(), load() { flush = 0.8; ui.say(''); } },
      tick(dt) { if (flush > 0) { const f0 = flush; flush -= dt; if (f0 > 0.6 && flush <= 0.6) gas.remove(400, 'up'); pose.lid = Math.sin(Math.min(1, flush / 0.8) * Math.PI); s.h += (0.04 - s.h) * Math.min(1, dt * 7); if (flush <= 0) { pose.lid = 0; reload(base({ mode: 'free', fuel: 16, leak: leakArea(X.gap, X.ring) })); ui.bar(); } }
        if (live) { s.advance(dt * SLOW); trace.push([s.t * 1e3, bar(s.p)]); if (s.t > 0.12) live = false; syncMass('leak'); steps[2].cards(); }
        let lk = 0; if (!live && !s.burnt && flush <= 0) {   // 用手壓：有縫就一直漏，放手後彈回去、慢慢吸回空氣
          if (s.p > P0 * 1.01) { lk = orifice(0.8 * s.leak, s.p, s.T, P0); const d = Math.min(s.m * 0.1, lk * dt * SLOW); s.m -= d; s.leaked += d; s.p = s.m * R * s.T / (G.A * s.h); syncMass('leak'); }
          if (!X.hold) { const hq = Math.max(0.012, 0.04 * s.m / s.m0); if (Math.abs(s.h - hq) > 1e-4) s.squeeze(s.h + (hq - s.h) * Math.min(1, dt * 9)); if (s.m < s.m0 && s.leak > 1e-6) { s.m = Math.min(s.m0, s.m + s.m0 * dt * 0.5); if (s.m === s.m0) { s.fill(); gas.fill(s.phi, N0); X.leakD = 1; } } }
          X.hold3 = X.hold && bar(s.p) >= 2 && bar(s.p) <= 3.3 ? X.hold3 + dt : X.hold3 > 2.5 ? X.hold3 : 0; steps[2].cards(); }
        push(dt); stage.jet((live ? Math.max(0, s.out || 0) : lk * 2) / 0.003, live ? tempColor(Math.max(1300, s.Tb), jc) : jc.set('#8fc4ee'), dt); const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 26, 40, 0, -1, F > 40 ? Math.min(80, F / 26) : 0); gauge(); },
      cards() { ui.set('e-r1', `${Math.round(s.leaked / s.m0 * 100)} %`); ui.set('e-r2', `${Math.max(0, s.work).toFixed(0)} J`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: Math.min(120, s.t * 1e3), y: bar(s.p) }]; } },

    // ---------------------------------------------------------------- 1.4
    { s: '曲軸', t: '連桿與曲軸', prob: '踩腳踏車的時候，膝蓋只是上下動，輪子卻會轉，靠的是踏板那支曲柄。引擎也是這樣做。',
      parts: ['liner', 'glass', 'lid', 'plug', 'gauge', 'piston', 'rings', 'pin', 'rod', 'crank', 'ccase'], ground: () => -102, fresh: ['ccase', 'crank', 'rod', 'pin'], amb: 6000, busy: () => live || flush > 0 || !!X.hold || X.goA != null, view: { at: [0, 88, 0], az: 22, el: 10, h: 424, w: 330, hm: 440, wm: 240, atm: [0, 78, 0] },
      html: () => `<p>活塞下面接一支<b>連桿</b>（connecting rod），連桿的另一頭套在一根彎曲的軸上，那根軸叫<b>曲軸</b>（crankshaft）。先用手把活塞往下推，曲軸會跟著轉。</p>
        <p>再按「上死點」推推看。這時連桿和曲柄排成一直線，推得再大力，也只是頂著軸心，曲軸動都不動，點火也一樣。上死點是活塞走到最高的位置，最低的叫下死點，兩個地方都推不動。3D 裡那條橘線是<a href="#torque" data-goto="torque:0">力臂</a>，轉過上死點 70 多度時最長。</p>
        <div class="viz-row en-chips" id="e-ang">${[0, 30, 75, 120, 180].map(a => `<button type="button" class="tool-btn" data-ang="${a}">${a === 0 ? '上死點' : a === 180 ? '下死點' : a + '°'}</button>`).join('')}</div>
        ${ui.chart('曲軸轉到各角度時的力臂', 150)}${ui.res([['e-r1', '目前的力臂'], ['e-r2', '這次的最大扭矩']])}
        ${adv(`<ul class="simple small"><li>上死點（top dead center, TDC）、下死點（bottom dead center, BDC）：活塞換方向的兩個位置。</li><li>扭矩（torque，N·m）= 活塞推力 × 有效力臂。圖上的紅點是目前角度，負值代表會把曲軸往回推。</li><li>有效力臂 = r sin φ [1 + r cos φ ÷ √(L² − r² sin² φ)]；曲柄半徑 r = 40 mm、連桿長 L = 130 mm，最大值約 42 mm，出現在 74° 左右。</li><li>活塞走過的距離叫<b>行程</b>（stroke），等於曲柄半徑的兩倍：80 mm。</li><li>每次點火前，汽缸裡都是 1 bar 的新鮮混合氣，所以靠近上死點時氣體較少（設定）。</li><li>3D 省略了前側的曲柄臂與主軸承，讓連桿和曲柄銷露出來。</li></ul>`, '進階：扭矩、力臂公式與行程')}${src(SRC.hey)}`,
      next: '點一次火，曲軸轉不到半圈就停了，自己過不了下死點。',
      labels: () => [['活塞銷', [12, pose.yPin, 24]], ['', null], ['連桿', [Math.sin(pose.th) * 22 + 8, 85, 8]], ['曲柄', [Math.sin(pose.th) * 12 + 26, Math.cos(pose.th) * 12 - 22, 0]], ['曲軸箱', [-84, -40, 0], 'l']],
      enter(prev) { old = null; dial(12, 1); X.maxT = 0; X.push = 0; const th = 60 * RAD; reload({ mode: 'crank', th, turb: 1.6, Tfric: 4 }, false); pose.mode = 'crank'; pose.hc = 0.010; pose.gap = 0; pose.lid = 0; flush = 0; X.chart.set({ x: [0, 360], y: [-50, 50], xl: '曲軸角度', yl: '力臂（mm）', xt: [0, 90, 180, 270, 360], yt: [-40, -20, 0, 20, 40], fmtX: v => v + '°' }); arm = Array.from({ length: 121 }, (_, i) => [i * 3, slider(i * 3 * RAD).d * 1000]); steps[3].cards(); },
      goal: () => ['選個角度點火，讓扭矩超過 70 N·m', X.maxT > 70],
      bar: () => [fireBtn()],
      setA(a) { const th = a; reload({ mode: 'crank', th, turb: 1.6, Tfric: 4 }, false); steps[3].cards(); },
      act: { fire: () => { if (live) return; X.maxT = 0; if (fire()) { const d = Math.abs(slider(s.th).d); ui.say(d < 0.0015 ? '推力正對著軸心，曲軸一動也不動。' : ''); } }, load() { steps[3].setA(s.th); ui.say(''); ui.bar(); } },
      click(e) { const b = e.target.closest('[data-ang]'); if (!b) return; X.goA = +b.dataset.ang * RAD; ui.say(''); if (s.burnt || s.lit) { steps[3].setA(((s.th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)); ui.bar(); } },
      hands: () => [{ id: 'crk', kind: 'rot', tip: '拖曲軸', parts: ['crank', 'rod', 'cw', 'fly'], at: () => [Math.sin(pose.th) * 74, Math.cos(pose.th) * 74, 26], when: () => !live, down() { X.goA = null; if (s.burnt) { steps[3].setA(s.th); ui.bar(); } }, move(d) { if (s.lit) return; steps[3].setA(s.th + d); } },
        { id: 'pp', kind: 'y', tip: '推活塞', parts: ['piston', 'rings'], at: () => [0, pose.crown - 30, 40], when: () => !live, down() { X.goA = null; X.hold = true; X.push = 0; if (s.burnt) { steps[3].setA(s.th); ui.bar(); } }, up() { X.hold = false; X.push = 0; },
          move(dy) { if (s.lit) return; const d = slider(s.th).d * 1000; X.push = Math.max(-60, Math.min(60, X.push * 0.8 - dy * 8)); if (Math.abs(d) < 3) { stage.pose.shake = Math.max(stage.pose.shake, 0.5); return; } steps[3].setA(s.th + Math.max(-0.2, Math.min(0.2, -dy / d))); } }, plugHand({ tap: () => steps[3].act.fire() })],
      tick(dt) { if (X.goA != null && !live) { let d = X.goA - s.th; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.004) { steps[3].setA(X.goA); X.goA = null; } else steps[3].setA(s.th + d * Math.min(1, dt * 8)); }
        if (live) { const k = s.t < 0.07 ? SLOW : Math.min(1 / 9, SLOW + (s.t - 0.07) * 0.9); s.advance(dt * k); X.maxT = Math.max(X.maxT, Math.abs(s.Tg || 0)); if ((s.burnt && s.w === 0 && s.t > 0.09) || s.t > 1.2) live = false; steps[3].cards(); }
        push(dt); const F = (s.p - P0) * G.A, sl = slider(s.th), a = sl.d * 1000, px = Math.sin(s.th) * 40, py = Math.cos(s.th) * 40;
        const pu = X.hold ? X.push : 0; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, pu < 0 ? 1 : -1, pu ? Math.max(18, Math.abs(pu)) : F > 40 ? Math.min(74, F / 30) : 0);
        line('rodl', '#1971c2', 2, true).set(0, pose.yPin, px, py); line('ext', '#1971c2', 1.6, true).set(px, py, a, 0); line('arm', '#e8590c', 6).set(0, 0, Math.abs(a) < 0.8 ? 0.8 : a, 0, 46); gauge(); },
      cards() { ui.set('e-r1', `${Math.abs(slider(s.th).d * 1000).toFixed(0)} mm`); ui.set('e-r2', X.maxT > 0.5 ? `${X.maxT.toFixed(0)} N·m` : s.burnt ? '0 N·m' : '—'); },
      plot(c) { const d = ((s.th / RAD) % 360 + 360) % 360; c.lines = [{ pts: arm, c: '#1971c2', w: 2 }]; c.marks = [{ x: 74, t: '力臂最長', dy: 74 }]; c.dots = [{ x: d, y: slider(s.th).d * 1000, t: Math.round(d) + '°' }]; } },

    // ---------------------------------------------------------------- 1.5
    { s: '飛輪', t: '飛輪', prob: '前半圈有火在推，後半圈沒有。得先存一點力氣，留到後半圈用。',
      parts: ['liner', 'glass', 'lid', 'plug', 'piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], ground: () => -Math.max(116, pose.fly * 100 + 4), fresh: ['fly', 'stand'], view: { at: [0, 42, -30], az: 38, el: 12, h: 500, w: 470, hm: 510, wm: 370, atm: [0, 56, -30] },
      html: () => `<p>曲軸尾端裝上一個又大又重的輪子，叫<b>飛輪</b>（flywheel）。用手把曲軸甩快，或按「啟動」：有火的時候飛輪被推快一點，沒火的時候它靠慣性繼續轉，把活塞帶回上面，等下一次點火。</p>
        <p>把外徑調小，轉速忽快忽慢，整台跟著抖，太小就撐不到下一次點火。跑到一半也可以關掉點火，看它還能滑多久。這裡先假設每轉一圈，缸裡就自動換成新鮮的混合氣。</p>
        ${ui.ctl('e-fly', '飛輪外徑', 120, 360, 10, X.flyD || 260, v => v + ' mm')}
        ${ui.chart('轉速', 160)}${ui.res([['e-r1', '轉速範圍'], ['e-r2', '轉動慣量']])}
        ${adv(`<ul class="simple small"><li>轉動慣量（moment of inertia，kg·m²）：飛輪抵抗轉速改變的程度，I = ½ m R²。厚度固定 40 mm 時和外徑的四次方成正比，外徑加倍就是 16 倍。</li><li>儲存的動能 = ½ I ω²；每次燃燒多出來的功越小於這個數字，轉速越平穩。</li><li>這一步先假設有人在每圈開頭把廢氣換成新鮮混合氣，不先壓縮就點火。1860 年 Lenoir 的燃氣引擎就是這樣運轉，能轉，但很耗燃料。</li><li>負載含摩擦約 5 N·m，另有隨轉速平方增加的部分（設定值）。飛輪以實心鋼盤計算。</li></ul>`, '進階：轉動慣量、儲存的能量與假設')}${src(SRC.hey, SRC.len, '負載與摩擦為設定值')}`,
      next: '真的引擎不會自動換氣，廢氣要自己推出去，新鮮空氣要自己吸進來。第 2 章由你開關氣門，親手做一次。',
      labels: () => [['飛輪', [Math.sin(0.9) * pose.fly * 92, Math.cos(0.9) * pose.fly * 92, -50]]],
      enter() { X.flyD = X.flyD || 260; X.run = new Runner({ Rf: X.flyD / 2000 }); s = X.run.s; s.th = 0.35; s.fill(); X.on = false; X.fireOn = true; trace = []; old = null; X.tE = 0; pose.mode = 'crank'; pose.hc = 0.01; pose.gap = 0; pose.lid = 0; pose.fly = X.flyD / 200; X.goA = null; gas.fill(1, 170); X.chart.set({ x: [0, 1.6], y: [0, 900], xl: '時間（秒）', yl: '轉速（rpm）', xt: [0, 0.4, 0.8, 1.2, 1.6], yt: [0, 300, 600, 900], pad: 40 }); steps[4].cards(); },
      input: { 'e-fly': v => { X.flyD = v; const w = s.w; X.run.setFly(v / 2000); pose.fly = v / 200; if (!X.on) steps[4].cards(); } },
      bar: () => X.on ? [{ id: 'cut', label: X.fireOn ? '關掉點火' : '恢復點火', icon: 'spark' }, { id: 'stop', label: '停下', icon: 'stop' }] : [{ id: 'go', label: '啟動', icon: 'play', primary: true }],
      goal: () => ['把飛輪做到最小，還能連轉 8 圈', X.on && X.fireOn && X.run.turns >= 8 && X.flyD <= 170],
      busy: () => X.on || !!X.coast, act: { go(w = 24) { X.coast = 0; X.run.start(w); X.run.on = X.fireOn = true; X.on = true; X.lit0 = -1; if (trace.length > 5) old = trace; trace = []; X.tE = 0; ui.say(''); }, stop() { X.on = false; s.w = 0; }, cut() { X.fireOn = !X.fireOn; X.run.on = X.fireOn; } },
      hands: () => [{ id: 'crk', kind: 'rot', tip: '拖曲軸', parts: ['crank', 'rod', 'fly'], at: () => [Math.sin(pose.th) * 74, Math.cos(pose.th) * 74, 26], key: 0, when: () => !X.on, down() { X.coast = 0; }, move(d) { s.th += d; s.fill(); }, up(v) { if (v > 3.5) steps[4].act.go(Math.min(34, v * 3.2)); else if (Math.abs(v) > 0.4) X.coast = v; ui.bar(); } },
        { id: 'rim', kind: 'x', tip: '飛輪大小', parts: [], glow: ['fly'], at: () => [pose.fly * 100 * 0.94, -pose.fly * 34, -70], move(d) { X.fr = Math.max(120, Math.min(360, (X.fr || X.flyD) + d * 2)); ui.put('e-fly', X.fr); }, down() { X.fr = X.flyD; } }],
      tick(dt) { const R = X.run; if (X.coast && !X.on) { s.th += X.coast * dt; s.fill(); X.coast *= Math.exp(-dt * 1.6); if (Math.abs(X.coast) < 0.05) X.coast = 0; }
        if (X.on && trace.length > 40) { let a = 1e9, b = 0; for (let i = Math.max(0, trace.length - 60); i < trace.length; i++) { const q = trace[i][1]; if (q < a) a = q; if (q > b) b = q; } X.rough = Math.max(0, (b - a) / Math.max(60, b) - 0.22); X.rp = (X.rp || 0) + dt * 60; pose.sx = Math.sin(X.rp) * X.rough * 6; pose.sy = Math.sin(X.rp * 1.7) * X.rough * 5; } else pose.sx = pose.sy = 0;
        if (X.on) { const e = dt / 13; const n0 = R.shots; R.advance(e); X.tE += e; trace.push([X.tE, s.w * 9.549]); if (X.tE > 1.6) { trace.forEach(p => { p[0] -= e; }); X.tE -= e; while (trace.length && trace[0][0] < 0) trace.shift(); if (old) old = null; }
          if (R.shots !== n0 && R.on) { gas.S.flash = 0.7; setTimeout(() => { gas.S.flash = 0; }, 70); stage.pose.shake = 0.5; }
          const want = R.phase === 'pow' ? 170 : Math.round(150 * s.h / 0.045 * (R.phase === 'ex' ? 0.75 : 1)); const n = gas.count(); if (R.phase !== X.ph0) { if (R.phase === 'in') { gas.remove(400); } X.ph0 = R.phase; } if (R.phase === 'in' && n < want) gas.add(Math.min(18, want - n), 1); else if (R.phase === 'ex' && n > want) gas.remove(n - want); else if (R.phase === 'pow' && !s.burnt && !s.lit && R.on === false) { }
          steps[4].cards(); if (R.stalled) { X.on = false; s.w = 0; ui.say('飛輪太小，存的能量撐不到下一次點火，停住了。'); ui.bar(); } }
        pose.th = s.th; push(dt); if (R.phase === 'ex' || R.phase === 'in') { gas.S.xb = R.phase === 'ex' ? 1 : 0; gas.S.rf = R.phase === 'ex' ? 0.1 : 0; gas.S.Tb = R.phase === 'ex' ? 900 : 300; gas.S.Tu = 300; }
        const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, -1, X.on && F > 150 ? Math.min(74, F / 30) : 0); },
      cards() { const w = trace.slice(-90).map(p => p[1]); ui.set('e-r1', w.length ? `${Math.round(Math.min(...w) / 10) * 10}–${Math.round(Math.max(...w) / 10) * 10} rpm` : '—'); ui.set('e-r2', `${X.run.If < 0.1 ? X.run.If.toFixed(3) : X.run.If.toFixed(2)} kg·m²`); },
      plot(c) { c.lines = [old && { pts: old, c: '#9aa5b1', w: 1.6 }, { pts: trace, c: '#e8590c', w: 2.4 }]; c.dots = trace.length ? [{ x: trace[trace.length - 1][0], y: trace[trace.length - 1][1] }] : []; } },
  ];
  let arm = [];
  return { n: 1, name: '爆炸與轉動', slow: { 0: '1/40', 1: '1/40', 2: '1/40', 3: '1/40', 4: '1/13' }, steps };
}
