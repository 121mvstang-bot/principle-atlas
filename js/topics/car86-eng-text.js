// 原理圖鑑｜汽車頁第 2 章「引擎」（AE86 的 4A-GE）：說明文字、控制項、目標。模型在 car86-engine.js
// 每一節：enter(lab, s) 在說明欄畫好以後呼叫；read(put, s) 每幀呼叫；標籤 lab 用錨點名稱
import { ctl, box, res, seg, gloss, fmt } from './lab-kit.js?v=1480';
import { take, pt, todo, why } from './explain.js?v=1480';
import { cyc, strokeOf, STROKE, SNAME, shakeF, speed, TVN } from './car86-engine.js?v=1480';
let E = null; export const bindText = e => { E = e; };
const G = (to, t) => `<a href="#${to.split(':')[0]}" data-goto="${to}">${t}</a>`, U = () => E.U;
const NOW = '<p class="ex-now" id="c8-now" aria-live="polite"></p>';
const bars = `<div class="e86-cyl" id="e86-cyl"></div>`, cylBars = (s, dead) => [0, 1, 2, 3].map(k => { const c = cyc(s.ang.e, k), q = strokeOf(c), d = dead && dead(k); return `<div style="--c:${d ? '#868e96' : STROKE[q]}"><b>${k + 1}</b><span>${d || SNAME[q]}</span></div>`; }).join('');
const SIDE = [-0.38, 0.32, 1], est = '估計值是本站自己算的或設定的；標推測的是照常見配置畫的，沒有直接出處。';
const SRC = ['aeu86.org 規格頁：1587 cc、81 × 77 mm、壓縮比 9.4、130 ps／6,600 rpm、149 N·m／5,200 rpm', 'Wikipedia：Toyota A engine（氣門夾角 50°、T-VIS）', est];
const dial = (a, ok) => { const X = d => 160 - d * 5.2, t = [-10, 0, 10, 20, 30].map(d => `<line x1="${X(d)}" y1="26" x2="${X(d)}" y2="38" stroke="currentColor"/><text x="${X(d)}" y="54">${d}°</text>`).join('') + [-5, 5, 15, 25, 35].map(d => `<line x1="${X(d)}" y1="31" x2="${X(d)}" y2="38" stroke="currentColor"/>`).join(''); return `<svg class="e86-dial" viewBox="-40 0 272 62" role="img" aria-label="點火時間 ${Math.round(a)} 度"><rect x="${X(11)}" y="26" width="10.4" height="12" fill="#2f9e44" opacity=".55"/><line x1="-32" y1="38" x2="222" y2="38" stroke="currentColor"/>${t}<path d="M${X(a).toFixed(1)} 26l-6 -13h12z" fill="${ok ? '#2f9e44' : '#ff7a1a'}"/><text x="-32" y="10" style="text-anchor:start">早</text><text x="222" y="10" style="text-anchor:end">晚</text><text x="95" y="10">上死點${a < 0 ? '後' : '前'} ${Math.round(Math.abs(a))}°</text></svg>`; };
const bad = t => `<em class="crx-bad">${t}</em>`;

export const ENG_STEPS = [
  { n: '2.1', t: '四缸引擎本體', s: '四缸本體', iso: ['engine'], shot: { c: [0.15, 5.0, 0], w: 6.6, h: 5.4, dir: SIDE }, lab: [['第 1 缸', [-1.2, 6.9, 1.2]], ['飛輪', [2.45, 4.6, 0]]],
    html: () => `${take('四個汽缸輪流做功，曲軸每轉半圈就有一缸出力。')}
      <p>引擎縱向放在前軸上方，左側剖開。${pt('eng.pistons', '活塞與連桿', '#b4bcc6')}推動${pt('eng.crank', '曲軸', '#b4bcc6')}，前端的${pt('曲軸皮帶盤', '皮帶盤', '#868e96')}帶動水泵和發電機，後端的${pt('飛輪', '飛輪', '#868e96')}靠慣性讓轉速平穩。</p>
      ${todo([{ do: '停在 0 rpm，用手把皮帶盤轉兩圈', see: '點火順序是 1-3-4-2。第 1、4 缸同上同下，一缸做功時另一缸在進氣。' }, { do: '轉速拉到 5,800 rpm 以上', see: '整顆引擎上下抖動，慣性力超過整台車的重量（950 kg，約 9.3 kN）。' }])}
      ${NOW}${bars}${box(ctl('e86-n', '轉速', 0, 7500, 100))}${res([['e86-f', '二次慣性力（估計值）']])}
      ${why('四個活塞對稱，為什麼還會抖', `<p>連桿會左右傾斜，所以活塞在上半行程走得比下半行程快。兩個往上、兩個往下，加速度大小不同，抵不完的部分每圈出現兩次，叫二次慣性力（secondary force）。它和轉速的平方成正比，高轉特別明顯。引擎腳墊著橡膠，用來隔開這個振動。</p>`)}`,
    adv: { has: '規格與算式', html: () => gloss([['排氣量', '1,587 cc。缸徑 81 mm，行程 77 mm'], ['壓縮比', '9.4'], ['最大馬力', '130 ps／6,600 rpm（當年的 gross 算法，數字偏高）'], ['缸體', '鑄鐵；缸頭是鋁'], ['二次慣性力', 'F = 4 · m · r · ω² · (r ÷ L)。m 用每缸 0.55 kg、連桿長 122 mm，兩個都是估計值']]) + `<p>兩兩同步的排法和點火順序見${G('engine:4.3', '點火順序與曲柄排列')}，各種排法的振動比較見${G('engine:5.1', '不同種類的引擎')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); lab.bind('e86-n', () => U().rpm, v => v ? `${fmt(v)} rpm` : '停住，用手轉', v => { U().rpm = v; }); U().sync = () => { const e = lab.q('e86-n'); if (e) { e.value = 0; lab.q('o-e86-n').textContent = '停住，用手轉'; } }; },
    read(put, s) { const u = U(), f = shakeF(s.rpm.e); put('e86-cyl', cylBars(s)); put('e86-f', f < 100 ? '—' : `${fmt(Math.round(f / 100) / 10, 1)} kN`); } },

  { n: '2.2', t: '正時皮帶與雙凸輪軸', s: '帶動氣門', iso: ['eng.valves', 'eng.belt', 'eng.crank', 'eng.pistons', 'eng.block', 'eng.head'], shot: { c: [-0.55, 5.0, 0.1], w: 6.8, h: 5.6, dir: [-0.95, 0.24, 0.95] }, lab: [['進氣凸輪', 'eng.camI'], ['排氣凸輪', 'eng.camE'], ['正時皮帶', 'eng.beltL']],
    html: () => `${take('正時皮帶讓凸輪軸跟著曲軸轉，轉速固定是一半，氣門才會在正確的時刻開關。')}
      <p>${pt('正時皮帶', '正時皮帶', '#ffb01f')}從${pt('曲軸皮帶輪', '曲軸皮帶輪', '#868e96')}繞到上面兩個${pt('凸輪軸皮帶輪', '凸輪軸皮帶輪', '#868e96')}，齒數多一倍，所以轉速減半。${pt('進氣凸輪軸', '進氣凸輪軸', '#4c86c6')}和${pt('排氣凸輪軸', '排氣凸輪軸', '#b0704a')}直接壓在氣門頂端的挺筒上，中間沒有搖臂。</p>
      ${todo([{ do: '剪斷皮帶，再把曲軸往同一邊轉滿一圈', see: '凸輪軸不動，開著的氣門停在原位。活塞照樣上來，兩者的距離只剩幾公釐，甚至碰到。' }, { do: '把三條白線都轉到紅色三角形，裝上新皮帶', see: '正時顯示「對準」。每差一齒，凸輪軸就偏 7.5°。' }])}
      ${NOW}${box('<div class="viz-row"><button type="button" class="tool-btn primary" id="e86-belt"></button></div>')}${res([['e86-gap', '活塞到開啟氣門的距離（估計值）'], ['e86-tm', '正時']])}
      ${why('皮帶斷掉為什麼嚴重', `<p>氣門由凸輪壓開，由彈簧關上。皮帶斷掉時凸輪軸停住，總有幾支氣門還開著。曲軸因為慣性繼續轉，活塞上來就可能撞彎氣門。橡膠皮帶會老化，所以要按里程更換。4A-GE 斷皮帶會不會真的撞到，沒有查到可靠的資料，這裡只算模型裡的距離。</p>`)}`,
    adv: { has: '規格、更換', html: () => gloss([['皮帶輪', '24 齒帶 48 齒（齒數是推測，2 比 1 是四行程引擎固定的比例）'], ['氣門夾角', '進、排氣門張開 50°'], ['差一齒', '凸輪軸偏 7.5°，等於曲軸 15°'], ['更換', '橡膠會老化，照原廠規定的里程換，還沒斷就要換']]) + `<p>凸輪怎麼推氣門見${G('engine:2.3', '凸輪軸')}，早開晚關的影響見${G('engine:2.4', '氣門正時')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); const b = lab.q('e86-belt'); b.addEventListener('click', () => { U().cut ? E.newBelt() : E.cutBelt(); lab.dirty(); }); },
    read(put, s) { const u = U(), near = u.gap < 0.005, off = [u.tI && `進氣${u.tI > 0 ? '早' : '晚'} ${Math.abs(u.tI)} 齒`, u.tE && `排氣${u.tE > 0 ? '早' : '晚'} ${Math.abs(u.tE)} 齒`].filter(Boolean).join('，'); put('e86-belt', u.cut ? '裝上新皮帶' : '剪斷皮帶');
      put('e86-gap', u.gap > 5 ? '氣門都關著' : near ? bad(`碰到了，第 ${u.gapK + 1} 缸`) : `${fmt(u.gap * 100, 1)} mm，第 ${u.gapK + 1} 缸`); put('e86-tm', u.cut ? bad('斷了') : off ? bad(off) : '對準'); } },

  { n: '2.3', t: '進氣與供油', s: '進氣與供油', iso: ['fuel', 'eng.block', 'eng.head', 'eng.pistons', 'eng.valves'], shot: { c: [-0.55, 6.0, 1.75], w: 5.6, h: 4.3, dir: [-0.62, 0.95, 0.75] }, lab: [['噴油嘴', 'fuel.injL']],
    html: () => `${take('低轉速時縮小進氣道，讓空氣流得快；高轉速時全部打開，讓空氣進得夠。')}
      <p>歧管的上半部拿掉了。每一缸有兩條進氣道，其中一條裝了黃色的${pt('T-VIS 蝶閥', 'T-VIS 蝶閥', '#e0a63a')}，轉速夠高才打開。${pt('節氣門', '節氣門', '#c9a13b')}控制總進氣量，${pt('fuel.inj', '噴油嘴', '#2f9e44')}把汽油噴在進氣門前面。</p>
      ${todo([{ do: '轉速 2,000 rpm，T-VIS 切到「開」，再切回「關」', see: '關閉以後，風速從 8 升到 21 m/s，充氣效率從 69% 升到 87%。' }, { do: '轉速 6,500 rpm，T-VIS 切到「開」', see: '充氣效率 92%。同樣的轉速，關著只有 60%。' }, { do: '按一下噴油嘴的插頭，把它拔掉', see: '那一缸只吸到空氣，出力的汽缸剩 3 個，引擎抖起來。' }])}
      ${NOW}${box(ctl('e86-n', '轉速', 1000, 7500, 100) + seg('e86-tv', 'T-VIS', [['auto', '自動'], ['shut', '關'], ['open', '開']]))}
      ${res([['e86-v', '氣道風速'], ['e86-fill', '充氣效率'], ['e86-inj', '每次噴油量'], ['e86-run', '出力的汽缸']])}
      ${why('低轉速為什麼需要流速', `<p>轉速低時進氣慢，汽油容易沾在管壁上，和空氣混合得不均勻。關掉一條，截面積減半，同樣的流量流速就變成兩倍以上，進到汽缸後擾動也強，燃燒比較快。轉速高的時候，窄氣道的阻力成為限制，兩條都要打開。</p>`)}`,
    adv: { has: '算式與限制', html: () => gloss([['切換轉速', `這裡設在 ${fmt(TVN)} rpm，估計值`], ['充氣效率', '用兩條估計曲線：T-VIS 關著在 2,900 rpm 附近最好，開著在 6,100 rpm 附近最好'], ['氣道風速', '每缸吸入的體積 ÷ 進氣時間 ÷ 氣道截面積（內徑 32 mm，估計值）'], ['噴油量', '吸進的空氣質量 ÷ 14.7。電腦依進氣管的壓力估算空氣量，再決定噴油嘴打開多久']]) + `<p>噴油時間怎麼控制見${G('engine:3.4', '噴油嘴與脈寬')}，更早的做法見${G('engine:carb', '化油器')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); const u = U(); u.rpm = 2000; u.tv = 0; lab.bind('e86-n', () => u.rpm, v => `${fmt(v)} rpm`, v => { u.rpm = v; }); lab.bindSeg('e86-tv', () => u.tvm, v => { u.tvm = v; }); u.sync = () => lab.q('e86-tv') && lab.q('e86-tv').querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === u.tvm))); },
    read(put, s) { const u = U(), n = s.rpm.e, f = (u.f || 0) * u.thr, m = 397e-6 * 1.18 * f / 14.7 * 1e6, on = 4 - u.off.reduce((a, b) => a + b, 0), both = u.hist.lo && u.hist.hi, weak = n > 5600 && u.tv < 0.3 || n < 2800 && u.tv > 0.7;
      put('e86-v', `${fmt(speed(n, u.tv, u.thr))} m/s`); put('e86-fill', weak ? bad(`${fmt(f * 100)}%`) : `${fmt(f * 100)}%`); put('e86-inj', `${fmt(m, 1)} mg`); put('e86-run', on < 4 ? bad(`${on} 缸`) : '4 缸'); } },

  { n: '2.4', t: '點火與冷卻', s: '點火與冷卻', iso: ['engine', 'fuel', 'exhaust', 'cool', 'eng.ign'], get shot() { return E && E.U.see === 'cool' ? { c: [-1.6, 5.0, 0], w: 9.6, h: 5.6, dir: [-0.42, 0.36, 1] } : { c: [0.75, 6.5, -0.35], w: 6.0, h: 4.4, dir: [0.8, 0.8, -0.72] }; }, get lab() { return E && E.U.see === 'cool' ? [['節溫器', 'cool.stat'], ['水泵', 'cool.pump']] : [['分電盤', 'eng.dist'], ['第 1 缸火星塞', 'eng.plug1']]; },
    html: () => `${take('分電盤決定火花在什麼時候、送到哪一缸。節溫器決定冷卻水要不要經過水箱。')}${box(seg('e86-see', '系統', [['ign', '點火'], ['cool', '冷卻']]))}<div id="e86-body"></div>`,
    adv: { has: '數字與限制', html: () => gloss([['怠速點火', '上死點前 10°，估計值，實車以維修手冊為準'], ['分電盤轉速', '跟凸輪軸一樣，是曲軸的一半'], ['節溫器', '這裡設 82 °C 開始開、90 °C 全開，估計值']]) + `<p>點火早晚的影響見${G('engine:3.6', '點火時機')}，水怎麼帶走熱見${G('engine:4.4', '冷卻')}。分電盤裝在排氣凸輪軸後端是推測。</p>` }, src: SRC,
    enter(lab) { E.reset(); const IGN = `<p>一組高壓線圈供應四個汽缸。電送進${pt('分電盤', '分電盤', '#868e96')}，裡面的${pt('分火頭', '分火頭', '#c65b2c')}跟著凸輪軸轉，指到哪個接點，電就沿那條${pt('第 1 缸的高壓線,第 2 缸的高壓線,第 3 缸的高壓線,第 4 缸的高壓線', '高壓線', '#495057')}送到那一缸的火星塞。</p>
          ${todo([{ do: '轉動分電盤，讓指針停在上死點前 10°', see: '指針進入綠色區。這是怠速的點火提前角（ignition advance）。' }, { do: '按一條高壓線，把它拔掉', see: '那一缸顯示「沒點火」，轉速下降，引擎開始抖。' }])}${NOW}<div id="e86-dial"></div>${bars}
          ${why('為什麼要在上死點之前點火', `<p>火焰燒完整個汽缸需要時間，要先點火，壓力最高的時刻才會落在活塞剛開始往下的時候。點得太晚，壓力用不上，排氣也變燙。點得太早，壓力在活塞到頂之前就推回來，容易<a href="#engine" data-goto="engine:knock">爆震</a>。</p>`)}`,
        COOL = `<p>${pt('水泵、發電機與皮帶', '水泵', '#1c9fb3')}由曲軸前端的皮帶帶動，引擎在轉，水就在流。節溫器開著時，熱水從上方的${pt('水管', '水管', '#2b2f35')}去${pt('cool.rad', '水箱', '#a3adb8')}，降溫後從下方回到引擎。</p>
          ${todo([{ do: '等水溫超過 82 °C', see: '節溫器開始打開，水流向水箱。' }, { do: '按住水泵，不讓它轉', see: '水停止流動，熱留在引擎裡，水溫超過 108 °C。' }, { do: '放開水泵', see: '水重新流動，水溫降回 95 °C 以下。' }])}${NOW}${box('<div class="viz-row"><button type="button" class="tool-btn" id="e86-cold">放涼，重新發動</button></div>')}${res([['e86-t', '水溫'], ['e86-op', '節溫器']])}
          ${why('剛發動時為什麼不經過水箱', `<p>引擎太冷，機油偏稠、汽油不易汽化，磨損和油耗都增加。節溫器先把水留在引擎裡循環，較快升到工作溫度，之後再靠開度把水溫維持在 82–90 °C。開車時真的過熱，要靠邊熄火等它降溫，不可以馬上打開水箱蓋。</p>`)}`;
      const body = () => { lab.q('e86-body').innerHTML = U().see === 'cool' ? COOL : IGN; const b = lab.q('e86-cold'); if (b) b.addEventListener('click', () => { U().T = 40; U().done.hot = U().done.cooled = 0; }); }; U().adv = 2; body(); lab.bindSeg('e86-see', () => U().see, v => { if (v === U().see) return; U().see = v; body(); lab.relabel && lab.relabel(); lab.frame(); }); },
    read(put, s) { const u = U(), a = u.adv, ok = Math.abs(a - 10) < 1.5, n = u.lead.reduce((x, y) => x + y, 0); put('e86-cyl', cylBars(s, k => u.lead[k] ? '沒點火' : '')); put('e86-dial', dial(a, ok)); const T = u.T; put('e86-t', T > 105 ? bad(`${fmt(T)} °C`) : `${fmt(T)} °C`); put('e86-op', u.open < 0.02 ? '關著' : u.open > 0.98 ? '全開' : `開 ${fmt(u.open * 100)}%`); } },
];
