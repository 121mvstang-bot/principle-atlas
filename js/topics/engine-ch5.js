// 原理圖鑑｜引擎 第 5 章「引擎種類」：沿用九種引擎的 3D（engines-lab.js），每種說明解決什麼、付出什麼；最後同排氣量並排比較
import { solveCycle, sample } from './engine-core.js?v=1480';
import { TYPES } from './engines-data.js?v=1480';
import { take, pt as P, todo, why } from './explain.js?v=1480';
const SRC = { bosch: 'Robert Bosch GmbH（2022）<i>Automotive Handbook</i>, 11th ed.' };
const CMP = [1, 3, 4, 5, 6, 7], BAL = { 1: '一次、二次都留著', 3: '二次留著', 4: '全部抵消', 5: '全部抵消（靠平衡重）', 6: '全部抵消', 7: '剩小力矩' };

const STEEL = '#6b7785', RED = '#e8590c', BLUE = '#1971c2', PINK = '#c2559d';
export function chapter5(X) {
  const { ui } = X; let lab = null; const box = document.getElementById('entypes'), sel = X.typeSel = {};
  X.pick = [1, 3];
  let job = null;
  const mount = () => job || (job = (async () => { const m = await import('./engines-lab.js?v=1480'), L = m.mountTypes({ canvas: document.getElementById('egcanvas'), info: document.getElementById('eninfo'), active: () => document.body.dataset.view === 'engine' && !box.hidden }); lab = X.typesLab = L; lab.recompare = () => lab.compare(...X.pick); if (X.freeze) lab.frozen = true; return lab; })());
  // 舞台換成引擎圖鑑；離開第 5 章時換回單缸引擎
  const open = async f => { box.hidden = false; X.ext = true; const k = X.k5 = {}; const L = await mount(); if (k === X.k5 && !box.hidden) { L.resize(); f(L); } };
  const close = () => { box.hidden = true; X.ext = false; X.k5 = null; };
  const step = (key, s, t, o, list, def = list[0], x = {}) => ({ find: id => lab ? lab.find(id.split(',')) : null, did: d => lab && X.ext && lab.cur ? x.did(lab, d) : [], now: () => lab && X.ext && lab.cur ? x.now(lab) : '載入模型…', s, t, parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 }, list, html: () => `${o.head}${ui.now()}<div id="eg-body"></div>`, enter() { X.stage.clearMarks(); const i = X.type5 != null && list.includes(X.type5) ? X.type5 : sel[key] != null ? sel[key] : def; X.type5 = null; open(L => { L.byHand = 0; L.each = null; L.why = o.why; L.show(list, i, true); if (x.enter) x.enter(L); }); }, leave() { if (lab) { sel[key] = lab.idx; lab.each = null; if (x.leave) x.leave(lab); } close(); }, tick() {}, plot() {} });
  const pow = L => L.phases().filter(p => p === 'pow').length, deg = L => ((L.th * 180 / Math.PI) % 360 + 360) % 360;
  // 5.1 引擎室：一個線框，抓著牆往內推；引擎比它長就頂到牆（變紅）
  const CM = v => Math.round(v / 0.0105 / 10), still = L => !L.st.play && Math.abs(L.st.v || 0) < 0.1;   // 1 mm = 0.0105 單位
  const BAY = { box: null, len: 1, enter(L) { const T = L.THREE; if (!BAY.g) { BAY.g = new T.Group(); BAY.m = new T.LineBasicMaterial({ color: '#2f9e44' }); BAY.e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), BAY.m); BAY.w = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#2f9e44', transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false })); BAY.e.raycast = BAY.w.raycast = () => {}; BAY.g.add(BAY.e, BAY.w);
      BAY.h = L.hint('bay', 'x', '推牆', () => BAY.w.getWorldPosition(new T.Vector3()), e => { L.used.bay = 1; BAY.dr = { x: e.clientX, y: e.clientY }; }); L.hints.push(BAY.h); BAY.h.on = () => !!BAY.L; addEventListener('pointermove', e => { if (!BAY.dr || !BAY.L) return; const a = L.px(BAY.w.position), b = L.px(BAY.w.position.clone().add(new T.Vector3(1, 0, 0))), u = [b[0] - a[0], b[1] - a[1]], l = Math.max(400, u[0] ** 2 + u[1] ** 2); BAY.set(BAY.len + ((e.clientX - BAY.dr.x) * u[0] + (e.clientY - BAY.dr.y) * u[1]) / l); BAY.dr = { x: e.clientX, y: e.clientY }; L.wake(); }); const up = () => { BAY.dr = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
      BAY.h.el.addEventListener('keydown', e => { const d = { ArrowLeft: -0.2, ArrowDown: -0.2, ArrowRight: 0.2, ArrowUp: 0.2 }[e.key]; if (d) { e.preventDefault(); L.used.bay = 1; BAY.set(BAY.len + d); L.wake(); } }); }
      BAY.L = L; L.scene.add(BAY.g); BAY.k = null; BAY.len = BAY.max; L.each = () => { const b = L.cur.bounds; if (BAY.k === L.idx) return; BAY.k = L.idx; BAY.b = b; BAY.set(BAY.len); }; },
    max: 6.6, min: 3.4, set(v) { BAY.len = Math.max(BAY.min, Math.min(BAY.max, v)); const b = BAY.b; if (!b) return; const w = b.max.z - b.min.z + 0.4, h = b.max.y - b.min.y + 0.3, cz = (b.max.z + b.min.z) / 2, cy = (b.max.y + b.min.y) / 2, x0 = b.min.x - 0.15; BAY.e.scale.set(BAY.len, h, w); BAY.e.position.set(x0 + BAY.len / 2, cy, cz); BAY.w.scale.set(w, h, 1); BAY.w.rotation.y = Math.PI / 2; BAY.w.position.set(x0 + BAY.len, cy, cz); BAY.fit = b.max.x - b.min.x + 0.2 <= BAY.len; BAY.m.color.set(BAY.fit ? '#2f9e44' : '#e03131'); BAY.w.material.color.set(BAY.fit ? '#2f9e44' : '#e03131'); },
    leave(L) { BAY.g.removeFromParent(); BAY.L = null; BAY.dr = null; }, did: L => [L.idx === 5, L.idx === 7, BAY.fit && BAY.len <= BAY.tgt + 0.02], now: L => { const b = L.cur.bounds, z = (p, q) => CM(p - q); return `${TYPES[L.idx].s}：長 <b>${CM(b.max.x - b.min.x + 0.2)} cm</b>、高 <b>${z(b.max.y, b.min.y)} cm</b>、寬 <b>${z(b.max.z, b.min.z)} cm</b>。引擎室長 ${CM(BAY.len)} cm，${BAY.fit ? '放得下' : '<b>放不下</b>'}。`; }, tgt: 4.6 };
  // 5.5 蒸汽閥：往上拉，蒸汽進來，引擎從靜止自己轉起來
  const VALVE = { enter(L) { VALVE.L = L; VALVE.v = 0; VALVE.r0 = L.st.rpm; L.st.play = false; L.st.rpm = 6; L.syncBar(); if (!VALVE.h) { VALVE.h = L.hint('steam', 'y', '開蒸汽閥', () => L.boxC('spipe'), e => { L.used.steam = 1; VALVE.y = e.clientY; }); VALVE.h.on = () => !!VALVE.L; L.hints.push(VALVE.h); const mv = v => { VALVE.v = Math.max(0, Math.min(1, v)); L.st.rpm = Math.round(VALVE.v * 120); L.st.play = L.st.rpm > 3; L.syncBar(); L.wake(); }; VALVE.set = mv; addEventListener('pointermove', e => { if (VALVE.y == null || !VALVE.L) return; mv(VALVE.v + (VALVE.y - e.clientY) / 160); VALVE.y = e.clientY; }); const up = () => { VALVE.y = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); VALVE.h.el.addEventListener('keydown', e => { const d = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key]; if (d) { e.preventDefault(); mv(VALVE.v + d); } }); } },
    leave(L) { VALVE.L = null; L.st.rpm = VALVE.r0 || 40; L.st.play = true; L.syncBar(); }, did: L => [L.st.play && L.st.rpm >= 40, !L.st.play && L.byHand > 5.6], now: L => L.st.play ? `蒸汽閥開了 ${Math.round(VALVE.v * 100)}%，飛輪 <b>${L.st.rpm} rpm</b>，每圈推兩次。` : VALVE.v > 0.05 ? `暫停中，用手轉了 <b>${(L.byHand / Math.PI / 2).toFixed(1)} 圈</b>。` : '飛輪停著。鍋爐裡一直有壓力，打開閥就會轉。' };
  const steps = [
    step('a', '排列', '直列、V 型、水平對臥', { head: `${take('缸數增加，排成一列會太長。分成兩排可以縮短長度，但是引擎變寬。')}
        <p>直列引擎把汽缸排成一列。V 型分成左右兩排，兩排的${P('rod', '連桿', BLUE)}接在同一根${P('crank', '曲軸', RED)}上。水平對臥的兩排完全躺平，${P('piston', '活塞', STEEL)}左右相對。線框代表引擎室，前面那道牆可以推動。</p>
        ${todo([{ do: '選「V8」', see: '缸數是兩倍，長度只比直列 4 缸多 2 cm，寬度變成兩倍。' }, { do: '選「對臥 4」', see: '高度只有直列的一半，寬度最大。' }, { do: '把牆往引擎推到 44 cm 以下', see: '線框變紅代表放不下，這個長度只有對臥 4 缸放得進去。' }])}`,
      why: why('車廠怎麼選排列方式', `<p>前輪驅動的車把引擎橫著放，長度受到車寬限制，所以多半用直列三缸或四缸。缸數要多又不能太長，就用 V 型，可是汽缸蓋和氣門機構要兩套，成本比較高。水平對臥可以把重心放低，但是兩側的空間很擠，維修不方便。</p>`) }, [3, 5, 7], 3, BAY),
    step('n', '缸數', '缸數與平順度', { head: `${take('缸數多，出力的時間會互相重疊。曲柄排得對，活塞的慣性力也能自己抵銷。')}
        <p>時序圖的每一列代表一個汽缸，橘色是動力行程，直線是${P('crank', '曲軸', RED)}目前的角度。左邊的圓圈是從前面看的曲柄方向。3D 裡正在點火的汽缸，編號會變色。</p>
        ${todo([{ do: '選「單缸」，看橘色有幾段', see: '兩圈只出現一段，其餘時間靠飛輪帶動。' }, { do: '選「V12」', see: '每 60° 就點一缸火，任何時刻都有三個缸在出力。' }, { do: '選「直列 6」，拖曲軸停在兩段橘色重疊處', see: '兩個缸同時出力，曲軸不會有空檔。' }])}`,
      why: why('直列六缸為什麼特別平順', `<p>它的曲柄每 120° 一組，前三缸和後三缸左右對稱。每個活塞往上的力，都有別的活塞往下的力抵銷，連每圈兩次的那種抖動也能抵掉，不需要平衡軸。直列四缸只能抵掉每圈一次的抖動，原因見<a href="#engine" data-goto="engine:4.3">點火順序</a>。</p>`) }, [1, 3, 4, 6], 3,
      { did: L => [L.idx === 1, L.idx === 6, L.idx === 4 && still(L) && pow(L) >= 2], now: L => `${TYPES[L.idx].s}：每 <b>${TYPES[L.idx].facts.find(f => f[0] === '點火間隔')[1]}</b> 點一次火，現在有 <b>${pow(L)} 個缸</b>在出力。` }),
    step('t', '二行程', '二行程引擎的構造', { head: `${take('二行程引擎沒有氣門機構，零件少、重量輕，倒過來也能運轉。手持機具常用它。')}
        <p>${P('fincyl', '汽缸', STEEL)}是鋁鑄件，外面直接長出散熱片，用風冷卻。${P('cc2', '曲軸箱', STEEL)}左右對開，夾住${P('crank', '曲軸', RED)}。四支${P('studs', '長螺柱', '#c99a2e')}把${P('head2', '缸頭', STEEL)}、汽缸和曲軸箱鎖在一起。氣體怎麼進出，見<a href="#engine" data-goto="engine:2.5">2.5 二行程</a>。</p>
        ${todo([{ do: '拖曲軸，停在 100–120° 之間', see: '活塞上緣剛好露出排氣口，動力行程到這裡結束。' }, { do: '按「剖切」，看完整的外觀', see: '外面沒有水管，也沒有氣門室蓋，只有散熱片、化油器和排氣管。' }])}`,
      why: why('倒過來為什麼也能轉', `<p>四行程引擎的機油存在底部，倒過來就吸不到。二行程的曲軸箱要用來吸入和壓縮混合氣，不能存機油，所以把機油混在汽油裡，跟著混合氣流過軸承和缸壁。機油最後也一起燒掉，加上有些混合氣沒燒就排出去，廢氣比較髒，現在的汽車和機車已經很少採用。</p>`) }, [2], 2,
      { did: L => [still(L) && L.byHand > 0.2 && deg(L) > 99 && deg(L) < 122, !L.st.cut], enter(L) { L.setCut(true); }, leave(L) { L.setCut(true); }, now: L => { const d = deg(L); return `曲軸角 <b>${Math.round(d)}°</b>，${d < 107 ? '燃氣正在推活塞' : d < 119 ? '<b>排氣口打開</b>，廢氣衝出去' : d <= 241 ? '排氣口和掃氣口都開著，正在換氣' : d < 253 ? '掃氣口關閉，排氣口還開著' : '正在壓縮，曲軸箱同時吸氣'}。`; } }),
    step('r', '轉子', '轉子引擎', { head: `${take('三角形的轉子一邊繞圈、一邊自轉，把空間分成三個工作室，同時進行不同的行程。')}
        <p>${P('rotor', '轉子', RED)}（rotor）的三個頂點一直貼著${P('housing', '殼體', STEEL)}的內壁。每一面和殼體之間的空間會變大、變小，剛好完成進氣、壓縮、動力、排氣。轉子推動中間的${P('eshaft', '偏心軸', BLUE)}（eccentric shaft）輸出動力。</p>
        ${todo([{ do: '拖著軸轉滿 3 圈', see: '轉子剛好轉完 1 圈，三個面各點火一次，所以軸每轉一圈就出力一次。' }])}`,
      why: why('轉得平順，為什麼還是少見', `<p>沒有活塞要來回急停，所以抖動小，轉速可以拉得很高，體積也小。問題出在燃燒的空間又長又扁，和金屬接觸的面積大，熱很容易散掉，火焰也來不及燒到兩端，所以比較耗油。頂點的<b>頂封</b>（apex seal）高速刮過內壁，磨損快，磨壞了就會漏氣。</p>`) }, [8], 8,
      { enter(L) { L.st.play = false; L.syncBar(); L.t0 = null; L.mx = 0; L.each = () => { if (L.t0 == null) L.t0 = L.th; L.mx = Math.max(L.mx, Math.abs(L.th - L.t0)); }; }, did: L => [(L.mx || 0) >= Math.PI * 6], now: L => { const n = (L.mx || 0) / (Math.PI * 2); return `軸轉了 <b>${n.toFixed(1)} 圈</b>，轉子轉了 <b>${(n / 3).toFixed(1)} 圈</b>。`; } }),
    step('s', '外燃機', '蒸汽機', { head: `${take('蒸汽機把燃料放在汽缸外面燒，用蒸汽推活塞。燃料不限種類，但是大部分的熱沒有變成功。')}
        <p>${P('firebox', '爐膛', RED)}燒煤或木柴，熱煙通過${P('tubes', '火管', STEEL)}，把${P('boiler', '鍋爐', STEEL)}裡的水煮成高壓蒸汽。蒸汽從${P('spipe', '蒸汽管', PINK)}送到${P('slide', '滑閥', BLUE)}（slide valve），輪流推${P('piston', '活塞', STEEL)}的兩側。</p>
        ${todo([{ do: '把蒸汽閥往上拉', see: '飛輪從靜止自己轉起來，不需要起動馬達，也不需要離合器。' }, { do: '按「暫停」，用手把飛輪轉一圈', see: '粉紅色的蒸汽先進活塞的一側，再進另一側，每圈推兩次。' }])}`,
      why: why('熱都到哪裡去了', `<p>熱要先傳給水，再由蒸汽傳給活塞，煙囪排出的熱煙帶走一部分，用過的蒸汽又帶走更多。水變成蒸汽時吸收的大量熱，幾乎都跟著廢汽一起排掉，所以熱效率只有 5–20%（估計值）。內燃機直接在汽缸裡燒，省掉了鍋爐，體積小、起動快，後來就取代了它。</p>`) }, [0], 0, VALVE),
    { s: '比較', t: '同排氣量比較', find: () => null, parts: [], view: { at: [0, 100, 0], az: 0, el: 5, h: 400, w: 400 },
      html: () => `${take('總排氣量相同時，缸數多的引擎扭矩比較平穩，但是體積和零件數也增加。')}
        <p>3D 裡的兩台引擎總排氣量一樣，所以缸數多的那台，每一缸比較小。橘色是左邊的引擎，藍色是右邊的引擎。</p>
        ${todo([{ do: '右邊換成「V12」', see: '最大扭矩只有平均值的 1.3 倍，曲線幾乎是平的。' }, { do: '左邊換成「對臥 4」，右邊換回「直列 4」', see: '扭矩曲線完全重疊。排列方式改變外形和抖動，不改變點火間隔。' }])}
        ${ui.now()}
        ${ui.seg('e-ca', CMP.map(i => [i, TYPES[i].s]), X.pick[0])}${ui.seg('e-cb', CMP.map(i => [i, TYPES[i].s]), X.pick[1])}
        ${ui.chart('曲軸扭矩', 150)}<table class="steps en-cmp" id="e-cmp"></table>
        ${why('沒有一種引擎樣樣都好', `<p>扭矩平穩，飛輪就能做得輕，開起來也安靜。可是多一個汽缸，就多一組活塞、氣門和軸承，成本、重量和摩擦都增加。一般小客車用四缸，在平順、大小和價格之間最划算。機車和割草機重視便宜，用單缸。追求平順、不在意成本的車才用十二缸。</p>`)}
        ${window.ADV.box('<ul class="simple small"><li>扭矩曲線：單缸結果依各缸點火角錯開後相加，再除以缸數；只算氣體壓力，不含往復慣性力（估計值）。</li><li>尺寸由 3D 模型的外框量得，每缸依容積等比例縮放（線性尺寸 ∝ 每缸排氣量的立方根），是示意比例，不是實機尺寸。</li><li>「慣性力」指整台引擎往復質量的一次、二次合力是否互相抵消。</li></ul>', '進階：比較的計算方式')}<p class="small muted en-src">來源：${SRC.bosch}（曲軸配置與慣性力平衡）；曲線為本站模型計算（估計值）</p>`,
      did: () => [X.pick[1] === 6 && X.pick[0] !== 6, X.pick[0] === 7 && X.pick[1] === 3],
      now: () => { if (!X.tc) return '載入模型…'; const r = k => (X.tc[k].mx / (X.tc[k].o.reduce((s, p) => s + p[1], 0) / X.tc[k].o.length)).toFixed(1); return `最大扭矩是平均值的：${TYPES[X.pick[0]].s} <b>${r(0)} 倍</b>，${TYPES[X.pick[1]].s} <b>${r(1)} 倍</b>。`; },
      enter() { X.stage.clearMarks(); X.r1 = X.r1 || solveCycle({ cr: 9, rpm: 2000, spark: 20 }); X.chart.set({ x: [0, 720], y: [-200, 600], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400, 600], fmtX: v => v + '°', pad: 40 }); open(steps[5].go); },
      go(L) { const [a, b] = X.pick, R = L.compare(a, b), D = R.length > 1 ? R : [R[0], R[0]]; const sum = F => { const o = []; let mx = 0; for (let c = 0; c <= 720; c += 3) { let t = 0; for (const f of F) t += sample(X.r1.tq, c - f + 360); o.push([c, t / F.length]); mx = Math.max(mx, t / F.length); } return { o, mx }; }; X.tc = D.map(d => sum(d.fires)); const top = Math.max(X.tc[0].mx, X.tc[1].mx), o5 = X.chart.obj; if (o5) { o5.y = top > 300 ? [-200, 600] : top > 160 ? [-100, 300] : [-60, 180]; o5.yt = top > 300 ? [-200, 0, 200, 400, 600] : top > 160 ? [-100, 0, 100, 200, 300] : [-60, 0, 60, 120, 180]; } const av = X.tc[0].o.reduce((s, p) => s + p[1], 0) / X.tc[0].o.length, nm = i => TYPES[i].s, base = Math.max(D[0].L, D[1].L), bw = Math.max(D[0].B, D[1].B), barW = (v, m, c) => `<i class="b" style="width:${Math.round(v / m * 100)}%;background:${c}"></i>`; const row = (t, f) => `<tr><th>${t}</th>${[0, 1].map(k => `<td>${f(D[k], k)}</td>`).join('')}</tr>`, cc = ['#e8590c', '#1971c2'];
        ui.set('e-cmp', `<tr><th></th><th style="color:${cc[0]}">${nm(a)}</th><th style="color:${cc[1]}">${nm(b)}</th></tr>${row('長', (d, k) => barW(d.L, base, cc[k]))}${row('寬', (d, k) => barW(d.B, bw, cc[k]))}${row('點火間隔', d => 720 / d.n + '°')}${row('扭矩峰值', (d, k) => '平均的 ' + (X.tc[k].mx / av).toFixed(1) + ' 倍')}${row('慣性力', (d, k) => BAL[X.pick[k]])}`); },
      leave: close, input: { 'e-ca': v => { X.pick[0] = +v; if (lab) steps[5].go(lab); }, 'e-cb': v => { X.pick[1] = +v; if (lab) steps[5].go(lab); } }, tick() {},
      plot(c) { if (!X.tc || !lab) return; const a = ((lab.th * 180 / Math.PI) % 720 + 720) % 720, i = Math.round(a / 3); c.lines = [{ pts: X.tc[1].o, c: '#1971c2', w: 2 }, { pts: X.tc[0].o, c: '#e8590c', w: 2 }]; c.dots = [{ x: a, y: X.tc[1].o[i][1], c: '#1971c2' }, { x: a, y: X.tc[0].o[i][1], c: '#e8590c' }]; } },
  ];
  const TYPE_STEP = [4, 1, 2, 0, 1, 0, 1, 0, 3];
  return { n: 5, name: '引擎種類', slow: {}, steps, stepOf: i => TYPE_STEP[i] || 0 };
}
