// 原理圖鑑｜引擎 第 5 章「引擎種類」：沿用九種引擎的 3D（engines-lab.js），每種說明解決什麼、付出什麼；最後同排氣量並排比較
import { solveCycle, sample } from './engine-core.js?v=1410';
import { TYPES } from './engines-data.js?v=1410';
const SRC = { bosch: 'Robert Bosch GmbH（2022）<i>Automotive Handbook</i>, 11th ed.' };
const CMP = [1, 3, 4, 5, 6, 7], BAL = { 1: '一次、二次都留著', 3: '二次留著', 4: '全部抵消', 5: '全部抵消（靠平衡重）', 6: '全部抵消', 7: '剩小力矩' };

export function chapter5(X) {
  const { ui } = X; let lab = null; const box = document.getElementById('entypes'), sel = X.typeSel = {};
  X.pick = [3, 5];
  let job = null;
  const mount = () => job || (job = (async () => { const m = await import('./engines-lab.js?v=1410'), L = m.mountTypes({ canvas: document.getElementById('egcanvas'), info: document.getElementById('eninfo'), active: () => document.body.dataset.view === 'engine' && !box.hidden }); lab = X.typesLab = L; lab.recompare = () => lab.compare(...X.pick); if (X.freeze) lab.frozen = true; return lab; })());
  // 舞台換成引擎圖鑑；離開第 5 章時換回單缸引擎
  const open = async f => { box.hidden = false; X.ext = true; const k = X.k5 = {}; const L = await mount(); if (k === X.k5 && !box.hidden) { L.resize(); f(L); } };
  const close = () => { box.hidden = true; X.ext = false; X.k5 = null; };
  const step = (key, s, t, prob, body, list, next, def = list[0]) => ({ s, t, prob, parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 }, list, html: () => `${body}<div id="eg-body"></div>`, next, enter() { X.stage.clearMarks(); const i = X.type5 != null && list.includes(X.type5) ? X.type5 : sel[key] != null ? sel[key] : def; X.type5 = null; open(L => L.show(list, i, true)); }, leave() { if (lab) sel[key] = lab.idx; close(); }, tick() {}, plot() {} });
  const steps = [
    step('a', '排列', '直列、V 型、水平對臥', '汽缸一多，引擎就變長，車頭不一定塞得下。', '<p>四個缸排一列最單純。八個也排一列就太長了，所以分成左右兩排，共用一根曲軸，長度幾乎省掉一半，只是變寬了。三種都點開來轉轉看。</p>', [3, 5, 7], '排法影響外形，缸數影響轉起來順不順。'),
    step('n', '缸數', '缸數與平順度', '4.2 用曲線看過缸數的差別，這裡換成整台引擎。', '<p>看時序圖的橘色塊。單缸兩圈才一塊，四缸一塊剛好接一塊，六缸開始有重疊。曲柄朝的方向也跟著缸數變，活塞上下甩的力能不能互相抵掉，就看它怎麼排。</p>', [1, 3, 4, 6], '前面幾台都是四行程。接著看小機具常用的二行程。', 4),
    step('t', '二行程', '二行程引擎', '鏈鋸拿在手上用，引擎得輕、好修，倒過來也要能轉。', '<p>整台只有汽缸、缸頭和左右兩半的曲軸箱，四支長螺柱把它們夾在一起，沒有氣門機構，每圈都出力。汽缸是鋁鑄件，裡面鑄進一圈耐磨的鐵襯套，外面直接長出散熱片，用風就能冷卻。</p><p>曲軸箱兼當打氣筒，所以接合面都有墊片，軸兩端還有油封。缸壁前後各有一條通道把混合氣送上來，也是鑄的時候就留好的。有些混合氣還沒燒就從排氣口跑掉，比較耗油，廢氣也髒（換氣的過程在 <button type="button" class="en-jump" data-en="2.5">2.5</button>）。</p>', [2], '活塞每圈都要停兩次再回頭，轉子引擎就省掉了這件事。'),
    step('r', '轉子', '轉子引擎', '殼子的內側像一顆胖花生，裡面有個三角形的轉子在繞圈。', '<p>挑一個邊盯著看，它和殼體之間的空間會變大、變小，再變大、變小，剛好做完進氣、壓縮、動力、排氣。三個邊同時各做各的，沒有東西要來回跑，所以轉得平順，轉速也能拉高。</p><p>前側殼剖開了，看得到冷卻水道繞著殼體走一圈。左上那邊一直在燃燒，特別需要水來帶走熱。內壁鍍了一層鉻，讓轉子尖端的頂封貼著滑。燃燒的空間又長又扁，散掉的熱多，比較耗油，頂封也容易磨損。</p>', [8], '到這裡，火都燒在汽缸裡面。更早的引擎，火是燒在外面的。'),
    step('s', '外燃機', '蒸汽機', '煤和木柴噴不進汽缸，只能在外面燒。', '<p>先用火把鍋爐裡的水燒開，再把蒸汽送去推活塞。木柴、煤、廢料都能燒，而且還沒轉動就有很大的扭矩，不需要離合器。</p><p>粉紅色的蒸汽輪流進到活塞兩邊，所以每圈推兩次。麻煩在鍋爐又大又重，發動前要先花時間燒水。熱要先傳給水，再傳給活塞，路上丟掉不少。</p>', [0], '最後挑兩台引擎，換成一樣的排氣量擺在一起比。'),
    { s: '比較', t: '同排氣量比較', prob: '兩台的總排氣量一樣，所以缸數多的那台，每一缸就比較小。', parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 },
      html: () => `<p>選兩種，看大小和扭矩起伏差多少。車廠挑引擎的時候，也是在車頭放不放得下、轉起來順不順、成本多少之間取捨。</p>
        ${ui.seg('e-ca', CMP.map(i => [i, TYPES[i].s]), X.pick[0])}${ui.seg('e-cb', CMP.map(i => [i, TYPES[i].s]), X.pick[1])}
        ${ui.chart('曲軸扭矩（同排氣量、同平均值）', 160)}<details class="more-notes"><summary>長寬、點火間隔與慣性力</summary><div class="more-in"><table class="steps en-cmp" id="e-cmp"></table></div></details>
        ${window.ADV.box('<ul class="simple small"><li>扭矩曲線：單缸結果依各缸點火角錯開後相加，再除以缸數；只算氣體壓力，不含往復慣性力（估計值）。</li><li>尺寸由 3D 模型的外框量得，每缸依容積等比例縮放（線性尺寸 ∝ 每缸排氣量的立方根），是示意比例，不是實機尺寸。</li><li>「慣性力」指整台引擎往復質量的一次、二次合力是否互相抵消。</li></ul>', '進階：比較的計算方式')}<p class="small muted en-src">來源：${SRC.bosch}（曲軸配置與慣性力平衡）；曲線為本站模型計算（估計值）</p>`,
      next: null, enter() { X.stage.clearMarks(); X.r1 = X.r1 || solveCycle({ cr: 9, rpm: 2000, spark: 20 }); X.chart.set({ x: [0, 720], y: [-200, 600], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400, 600], fmtX: v => v + '°', pad: 40 }); open(steps[5].go); },
      go(L) { const [a, b] = X.pick, R = L.compare(a, b), D = R.length > 1 ? R : [R[0], R[0]]; const sum = F => { const o = []; let mx = 0; for (let c = 0; c <= 720; c += 3) { let t = 0; for (const f of F) t += sample(X.r1.tq, c - f + 360); o.push([c, t / F.length]); mx = Math.max(mx, t / F.length); } return { o, mx }; }; X.tc = D.map(d => sum(d.fires)); const top = Math.max(X.tc[0].mx, X.tc[1].mx), o5 = X.chart.obj; if (o5) { o5.y = top > 300 ? [-200, 600] : top > 160 ? [-100, 300] : [-60, 180]; o5.yt = top > 300 ? [-200, 0, 200, 400, 600] : top > 160 ? [-100, 0, 100, 200, 300] : [-60, 0, 60, 120, 180]; } const av = X.tc[0].o.reduce((s, p) => s + p[1], 0) / X.tc[0].o.length, nm = i => TYPES[i].s, base = Math.max(D[0].L, D[1].L), bw = Math.max(D[0].B, D[1].B), barW = (v, m, c) => `<i class="b" style="width:${Math.round(v / m * 100)}%;background:${c}"></i>`; const row = (t, f) => `<tr><th>${t}</th>${[0, 1].map(k => `<td>${f(D[k], k)}</td>`).join('')}</tr>`, cc = ['#e8590c', '#1971c2'];
        ui.set('e-cmp', `<tr><th></th><th style="color:${cc[0]}">${nm(a)}</th><th style="color:${cc[1]}">${nm(b)}</th></tr>${row('長', (d, k) => barW(d.L, base, cc[k]))}${row('寬', (d, k) => barW(d.B, bw, cc[k]))}${row('點火間隔', d => 720 / d.n + '°')}${row('扭矩峰值', (d, k) => '平均的 ' + (X.tc[k].mx / av).toFixed(1) + ' 倍')}${row('慣性力', (d, k) => BAL[X.pick[k]])}`); },
      leave: close, input: { 'e-ca': v => { X.pick[0] = +v; if (lab) steps[5].go(lab); }, 'e-cb': v => { X.pick[1] = +v; if (lab) steps[5].go(lab); } }, tick() {},
      plot(c) { if (!X.tc || !lab) return; const a = ((lab.th * 180 / Math.PI) % 720 + 720) % 720, i = Math.round(a / 3); c.lines = [{ pts: X.tc[1].o, c: '#1971c2', w: 2 }, { pts: X.tc[0].o, c: '#e8590c', w: 2 }]; c.dots = [{ x: a, y: X.tc[1].o[i][1], c: '#1971c2' }, { x: a, y: X.tc[0].o[i][1], c: '#e8590c' }]; } },
  ];
  const TYPE_STEP = [4, 1, 2, 0, 1, 0, 1, 0, 3];
  return { n: 5, name: '引擎種類', slow: {}, steps, stepOf: i => TYPE_STEP[i] || 0 };
}
