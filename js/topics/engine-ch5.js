// 原理圖鑑｜引擎 第 5 章「引擎種類」：沿用九種引擎的 3D（engines-lab.js），每種說明解決什麼、付出什麼；最後同排氣量並排比較
import { solveCycle, sample } from './engine-core.js?v=1310';
import { TYPES } from './engines-data.js?v=1310';
const SRC = { bosch: 'Robert Bosch GmbH（2022）<i>Automotive Handbook</i>, 11th ed.' };
const CMP = [1, 3, 4, 5, 6, 7], BAL = { 1: '一次、二次都留著', 3: '二次留著', 4: '全部抵消', 5: '全部抵消（靠平衡重）', 6: '全部抵消', 7: '剩小力矩' };

export function chapter5(X) {
  const { ui } = X; let lab = null; const box = document.getElementById('entypes'), sel = X.typeSel = {};
  X.pick = [3, 5];
  async function mount() { if (!lab) { const m = await import('./engines-lab.js?v=1310'); lab = X.typesLab = m.mountTypes({ canvas: document.getElementById('egcanvas'), info: document.getElementById('eninfo'), active: () => document.body.dataset.view === 'engine' && !box.hidden }); lab.recompare = () => lab.compare(...X.pick); if (X.freeze) lab.frozen = true; } return lab; }
  // 舞台換成引擎圖鑑；離開第 5 章時換回單缸引擎
  const open = async f => { box.hidden = false; X.ext = true; const k = X.k5 = {}; const L = await mount(); if (k === X.k5 && !box.hidden) { L.resize(); f(L); } };
  const close = () => { box.hidden = true; X.ext = false; X.k5 = null; };
  const step = (key, s, t, prob, body, list, next, def = list[0]) => ({ s, t, prob, parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 }, list, html: () => `${body}<div id="eg-body"></div>`, next, enter() { X.stage.clearMarks(); const i = X.type5 != null && list.includes(X.type5) ? X.type5 : sel[key] != null ? sel[key] : def; X.type5 = null; open(L => L.show(list, i, true)); }, leave() { if (lab) sel[key] = lab.idx; close(); }, tick() {}, plot() {} });
  const steps = [
    step('a', '排列', '汽缸怎麼排：直列、V 型、水平對臥', '汽缸越多，引擎越長，車頭放不下。', '<p>四個缸排成一列最簡單，八個排成一列就太長了。把汽缸分成兩排、共用一根曲軸，長度幾乎減半，換來的是寬度。</p>', [3, 5, 7], '排法決定外形。缸數則決定順不順。'),
    step('n', '缸數', '缸數與平順度', '出力越平均，需要的飛輪越小，但零件也越多。', '<p>看時序圖的橘色：單缸兩圈才一塊，四缸剛好接滿，六缸以上開始重疊。曲柄的方向也跟著缸數改變，決定慣性力能不能互相抵消。</p>', [1, 3, 4, 6], '這些都是四行程。前面看過的二行程，也有它適合的地方。', 4),
    step('t', '二行程', '拿掉氣門：二行程', '小工具要輕、要簡單，還要有力。', '<p>第 2 章的二行程放進一台完整的小引擎：曲軸箱當打氣筒，活塞當氣門。</p>', [2], '活塞一直來回，每趟都要停下來。能不能只轉不停？'),
    step('r', '轉子', '沒有活塞：轉子引擎', '活塞每圈要急停兩次，轉速越高，慣性力越大。', '<p>三角形的轉子在殼體裡一邊公轉、一邊自轉，三個邊各自圍出一個工作室，輪流進氣、壓縮、動力、排氣，沒有任何零件需要來回。</p>', [8], '以上都把火燒在汽缸裡。歷史上，火先是燒在外面的。'),
    step('s', '外燃機', '火燒在外面：蒸汽機', '燃料只有煤和木柴，磨不成霧、也噴不進汽缸。', '<p>把火留在汽缸外，先燒開一鍋水，再把蒸汽送去推活塞。燃料不挑，但熱要多轉一手，浪費也多。</p>', [0], '把幾種引擎放在一起，用同樣的排氣量比一比。'),
    { s: '比較', t: '同排氣量並排比較', prob: '沒有一種引擎樣樣都好，選的是哪一種代價付得起。', parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 },
      html: () => `<p>兩台引擎的總排氣量相同，缸數多的每一缸就比較小。選兩種，看長度、寬度與扭矩起伏。</p>
        ${ui.seg('e-ca', CMP.map(i => [i, TYPES[i].s]), X.pick[0])}${ui.seg('e-cb', CMP.map(i => [i, TYPES[i].s]), X.pick[1])}
        ${ui.chart('曲軸扭矩（同排氣量、同平均值）', 160)}<table class="steps en-cmp" id="e-cmp"></table>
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
