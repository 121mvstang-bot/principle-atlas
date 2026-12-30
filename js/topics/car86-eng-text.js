// 原理圖鑑｜汽車頁第 2 章「引擎」（AE86 的 4A-GE）：說明文字、控制項、目標。模型在 car86-engine.js
// 每一節：enter(lab, s) 在說明欄畫好以後呼叫；read(put, s) 每幀呼叫；標籤 lab 用錨點名稱
import { ctl, box, res, seg, gloss, fmt } from './lab-kit.js?v=1460';
import { cyc, strokeOf, STROKE, SNAME, shakeF, speed, TVN } from './car86-engine.js?v=1460';
let E = null; export const bindText = e => { E = e; };
const G = (to, t) => `<a href="#${to.split(':')[0]}" data-goto="${to}">${t}</a>`, U = () => E.U;
const goal = id => `<p class="lab-goal" id="${id}" aria-live="polite"></p>`, mark = (ok, a, b) => ok ? `<i class="ok">✓</i><span>${b}</span>` : `<i></i><span>${a}</span>`;
const bars = `<div class="e86-cyl" id="e86-cyl"></div>`, cylBars = (s, dead) => [0, 1, 2, 3].map(k => { const c = cyc(s.ang.e, k), q = strokeOf(c), d = dead && dead(k); return `<div style="--c:${d ? '#868e96' : STROKE[q]}"><b>${k + 1}</b><span>${d || SNAME[q]}</span></div>`; }).join('');
const SIDE = [-0.38, 0.32, 1], est = '估計值是本站自己算的或設定的；標推測的是照常見配置畫的，沒有直接出處。';
const SRC = ['aeu86.org 規格頁：1587 cc、81 × 77 mm、壓縮比 9.4、130 ps／6,600 rpm、149 N·m／5,200 rpm', 'Wikipedia：Toyota A engine（氣門夾角 50°、T-VIS）', est];
const dial = (a, ok) => { const X = d => 160 - d * 5.2, t = [-10, 0, 10, 20, 30].map(d => `<line x1="${X(d)}" y1="26" x2="${X(d)}" y2="38" stroke="currentColor"/><text x="${X(d)}" y="54">${d}°</text>`).join('') + [-5, 5, 15, 25, 35].map(d => `<line x1="${X(d)}" y1="31" x2="${X(d)}" y2="38" stroke="currentColor"/>`).join(''); return `<svg class="e86-dial" viewBox="-40 0 272 62" role="img" aria-label="點火時間 ${Math.round(a)} 度"><rect x="${X(11)}" y="26" width="10.4" height="12" fill="#2f9e44" opacity=".55"/><line x1="-32" y1="38" x2="222" y2="38" stroke="currentColor"/>${t}<path d="M${X(a).toFixed(1)} 26l-6 -13h12z" fill="${ok ? '#2f9e44' : '#ff7a1a'}"/><text x="-32" y="10" style="text-anchor:start">早</text><text x="222" y="10" style="text-anchor:end">晚</text><text x="95" y="10">上死點${a < 0 ? '後' : '前'} ${Math.round(Math.abs(a))}°</text></svg>`; };
const bad = t => `<em class="crx-bad">${t}</em>`;

export const ENG_STEPS = [
  { n: '2.1', t: '四缸引擎本體', s: '四缸本體', iso: ['engine'], shot: { c: [0.15, 5.0, 0], w: 6.6, h: 5.4, dir: SIDE }, lab: [['第 1 缸', [-1.2, 6.9, 1.2]], ['飛輪', [2.45, 4.6, 0]]],
    html: () => `<p>引擎縱著放在前軸上方，左邊那一面剖掉了，看得到四個活塞排成一列。抓住前端的皮帶盤轉轉看，或直接把一個活塞往下推。</p>
      <p>外側兩個活塞一起上，中間兩個就一起下。同一高度的兩缸，一缸在做功，另一缸在換氣，所以曲軸每轉半圈剛好有一缸出力。順序是 1-3-4-2。</p>${bars}${goal('e86-g1')}
      <p>放手讓它自己轉，把轉速拉高，整顆引擎會跟著上下抖。活塞上半圈走得比下半圈快，兩邊的力抵不掉，剩下的部分一圈抖兩次。</p>
      ${box(ctl('e86-n', '轉速', 0, 7500, 100))}${res([['e86-f', '抖動的力（估計值）']])}${goal('e86-g2')}`,
    adv: { has: '數字、算式', html: () => gloss([['排氣量', '1,587 cc。缸徑 81 mm，行程 77 mm'], ['壓縮比', '9.4'], ['最大馬力', '130 ps／6,600 rpm（當年的 gross 算法，數字偏高）'], ['缸體', '鑄鐵；缸頭是鋁'], ['抖動的力', 'F = 4 · m · r · ω² · (r ÷ L)。m 用每缸 0.55 kg、連桿長 122 mm，兩個都是估計值']]) + `<p>兩兩同步的排法和點火順序見${G('engine:4.3', '點火順序與曲柄排列')}，各種排法的抖動比較見${G('engine:5.1', '不同種類的引擎')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); lab.bind('e86-n', () => U().rpm, v => v ? `${fmt(v)} rpm` : '停住，用手轉', v => { U().rpm = v; }); U().sync = () => { const e = lab.q('e86-n'); if (e) { e.value = 0; lab.q('o-e86-n').textContent = '停住，用手轉'; } }; },
    read(put, s) { const u = U(), f = shakeF(s.rpm.e); put('e86-cyl', cylBars(s)); put('e86-f', f < 100 ? '—' : `${fmt(Math.round(f / 100) / 10, 1)} kN`); put('e86-g1', u.stuck ? '<i></i><span>四個活塞剛好都到頂或到底，推不動，改轉皮帶盤。</span>' : mark(u.done.order, `用手轉，讓四缸照順序各點火一次（${Math.min(4, u.seq)}／4）`, '1-3-4-2，曲軸總共轉了兩圈')); put('e86-g2', mark(u.done.shake, '找出抖動的力等於整台車重量（950 kg）的轉速', '不到 5,800 rpm 就抖得起一台車，引擎腳墊著橡膠，抖動才不會全傳進車裡')); } },

  { n: '2.2', t: '正時皮帶與雙凸輪軸', s: '帶動氣門', iso: ['eng.valves', 'eng.belt', 'eng.crank', 'eng.pistons', 'eng.block', 'eng.head'], shot: { c: [-0.55, 5.0, 0.1], w: 6.8, h: 5.6, dir: [-0.95, 0.24, 0.95] }, lab: [['進氣凸輪', 'eng.camI'], ['排氣凸輪', 'eng.camE'], ['正時皮帶', 'eng.beltL']],
    html: () => `<p>前端的皮帶把曲軸和上面兩支凸輪軸綁在一起。凸輪軸的輪子齒數多一倍，所以曲軸轉兩圈，它們轉一圈。藍色那支開進氣門，褐色那支開排氣門，凸輪直接壓在氣門頂端的挺筒上，中間沒有搖臂。</p>
      <p>按一下皮帶把它剪斷，再轉曲軸。氣門停在剛才的位置不動，活塞照樣上來。這顆引擎斷皮帶會不會真的撞到，沒有查到可靠的資料。這裡只算模型裡兩者的距離。</p>
      ${res([['e86-gap', '活塞到開著的氣門（估計值）'], ['e86-tm', '正時']])}${goal('e86-g3')}
      <p>換新皮帶要先對記號。三個輪子上的白線都轉到紅色三角形下面，再把皮帶裝回去。</p>
      ${box('<div class="viz-row"><button type="button" class="tool-btn primary" id="e86-belt"></button></div>')}${goal('e86-g4')}`,
    adv: { has: '數字、換皮帶', html: () => gloss([['皮帶輪', '24 齒帶 48 齒（齒數是推測，2 比 1 是四行程引擎固定的比例）'], ['氣門夾角', '進、排氣門張開 50°'], ['差一齒', '凸輪軸偏 7.5°，等於曲軸 15°'], ['更換', '橡膠會老化，照原廠規定的里程換，還沒斷就要換']]) + `<p>凸輪怎麼推氣門見${G('engine:2.3', '凸輪軸')}，早開晚關的影響見${G('engine:2.4', '氣門正時')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); const b = lab.q('e86-belt'); b.addEventListener('click', () => { U().cut ? E.newBelt() : E.cutBelt(); lab.dirty(); }); },
    read(put, s) { const u = U(), near = u.gap < 0.005, off = [u.tI && `進氣${u.tI > 0 ? '早' : '晚'} ${Math.abs(u.tI)} 齒`, u.tE && `排氣${u.tE > 0 ? '早' : '晚'} ${Math.abs(u.tE)} 齒`].filter(Boolean).join('，'); put('e86-belt', u.cut ? '裝上新皮帶' : '剪斷皮帶');
      put('e86-gap', u.gap > 5 ? '氣門都關著' : near ? bad(`碰到了，第 ${u.gapK + 1} 缸`) : `${fmt(u.gap * 100, 1)} mm，第 ${u.gapK + 1} 缸`); put('e86-tm', u.cut ? bad('斷了') : off ? bad(off) : '對準');
      put('e86-g3', mark(u.done.near, u.cut ? `往同一邊把曲軸轉滿一圈，量最近的距離（${Math.min(99, Math.round((u.span[1] - u.span[0]) / 6.283 * 100))}%）` : '剪斷皮帶，再把曲軸轉滿一圈', u.min < 0.005 ? `模型裡第 ${u.minK + 1} 缸碰到了。真的碰上，氣門會彎` : `最近只剩 ${fmt(u.min * 100, 1)} mm，在第 ${u.minK + 1} 缸。斷在別的角度，結果又不一樣`)); put('e86-g4', mark(u.done.fit && !u.cut && !off, u.cut ? '三條白線都對到紅色三角形，再裝皮帶' : off ? '差了幾齒，發得動也沒力。剪掉重來' : '皮帶斷過以後，把正時對回來', '記號都對準，氣門又跟著曲軸走了')); } },

  { n: '2.3', t: '進氣與供油', s: '進氣與供油', iso: ['fuel', 'eng.block', 'eng.head', 'eng.pistons', 'eng.valves'], shot: { c: [-0.55, 6.0, 1.75], w: 5.6, h: 4.3, dir: [-0.62, 0.95, 0.75] }, lab: [['噴油嘴', 'fuel.injL']],
    html: () => `<p>歧管的上半部拿掉了，看得到每一缸有兩條進氣道。其中一條中間有一片黃色的蝶閥，這一套豐田叫 T-VIS。低轉速時它關著，空氣全擠進另一條，流得快，汽油也混得比較勻。</p>
      <p>轉速高起來，一條就不夠用了，要兩條都打開。拖蝶閥自己開關，兩種轉速各試一次，看汽缸裝進多少空氣。</p>
      ${box(ctl('e86-n', '轉速', 1000, 7500, 100) + seg('e86-tv', 'T-VIS', [['auto', '自動'], ['shut', '關'], ['open', '開']]))}${res([['e86-v', '氣道裡的風速'], ['e86-fill', '汽缸裝到幾成']])}${goal('e86-g5')}
      <p>電腦照進氣管的壓力算出空氣有多少，再決定噴油嘴要開多久。拔掉一支的插頭，那一缸只吸得到空氣，引擎馬上抖起來。</p>${res([['e86-inj', '每次噴油'], ['e86-run', '有在出力的']])}`,
    adv: { has: '算式與限制', html: () => gloss([['切換轉速', `這裡設在 ${fmt(TVN)} rpm，估計值`], ['裝到幾成', '用兩條估計曲線：關著在 2,900 rpm 附近最好，開著在 6,100 rpm 附近最好'], ['風速', '每缸吸入的體積 ÷ 進氣時間 ÷ 氣道截面積（內徑 32 mm，估計值）'], ['噴油量', '吸進的空氣重量 ÷ 14.7']]) + `<p>噴油時間怎麼控制見${G('engine:3.4', '噴油嘴與脈寬')}，更早的做法見${G('engine:carb', '化油器')}。</p>` }, src: SRC,
    enter(lab) { E.reset(); const u = U(); u.rpm = 2000; u.tv = 0; lab.bind('e86-n', () => u.rpm, v => `${fmt(v)} rpm`, v => { u.rpm = v; }); lab.bindSeg('e86-tv', () => u.tvm, v => { u.tvm = v; }); u.sync = () => lab.q('e86-tv') && lab.q('e86-tv').querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === u.tvm))); },
    read(put, s) { const u = U(), n = s.rpm.e, f = (u.f || 0) * u.thr, m = 397e-6 * 1.18 * f / 14.7 * 1e6, on = 4 - u.off.reduce((a, b) => a + b, 0), both = u.hist.lo && u.hist.hi, weak = n > 5600 && u.tv < 0.3 || n < 2800 && u.tv > 0.7;
      put('e86-v', `${fmt(speed(n, u.tv, u.thr))} m/s`); put('e86-fill', weak ? bad(`${fmt(f * 100)}%`) : `${fmt(f * 100)}%`); put('e86-inj', `${fmt(m, 1)} mg`); put('e86-run', on < 4 ? bad(`${on} 缸`) : '4 缸');
      put('e86-g5', mark(both, u.thr < 0.85 ? '先把節氣門轉開' : u.hist.lo ? '低轉過關了。拉到 6,000 rpm 以上，再把它開到最飽' : u.hist.hi ? '高轉過關了。降到 2,600 rpm 以下，再試一次' : '低於 2,600 和高於 6,000 rpm，各找出裝得最飽的開法', '低轉關、高轉開。自動模式就是照這個規則切換')); } },

  { n: '2.4', t: '點火與冷卻', s: '點火與冷卻', iso: ['engine', 'fuel', 'exhaust', 'coolE'], get shot() { return E && E.U.see === 'cool' ? { c: [-1.6, 5.0, 0], w: 9.6, h: 5.6, dir: [-0.42, 0.36, 1] } : { c: [0.75, 6.5, -0.35], w: 6.0, h: 4.4, dir: [0.8, 0.8, -0.72] }; }, get lab() { return E && E.U.see === 'cool' ? [['節溫器', 'cool.stat'], ['水泵', 'cool.pump']] : [['分電盤', 'eng.dist'], ['第 1 缸火星塞', 'eng.plug1']]; },
    html: () => `${box(seg('e86-see', '看哪一種', [['ign', '點火'], ['cool', '冷卻']]))}<div id="e86-body"></div>`,
    adv: { has: '數字與限制', html: () => gloss([['怠速點火', '上死點前 10°，估計值，實車以維修手冊為準'], ['分電盤轉速', '跟凸輪軸一樣，是曲軸的一半'], ['節溫器', '這裡設 82 °C 開始開、90 °C 全開，估計值']]) + `<p>點火早晚的影響見${G('engine:3.6', '點火時機')}，水怎麼帶走熱見${G('engine:4.4', '冷卻')}。分電盤裝在排氣凸輪軸後端是推測。</p>` }, src: SRC,
    enter(lab) { E.reset(); const IGN = `<p>這年代的車只有一組高壓線圈。電送進分電盤，裡面的分火頭跟著凸輪軸轉，掃過哪一個接點，電就沿那條線到哪一缸的火星塞。</p><p>整顆分電盤可以用手轉一點角度，點火的時間就跟著提早或延後。前端的皮帶盤上有一條白線，下面這個刻度畫的是點火那一刻它指到哪裡。</p><div id="e86-dial"></div>${bars}${goal('e86-g6')}<p>拔掉一條高壓線試試，那一缸就不點火了。以前的師傅會這樣一條一條拔，找出哪一缸有問題。</p>`,
        COOL = `<p>水泵由曲軸前端的皮帶帶動，引擎在轉，水就在流。剛發動時節溫器關著，水只在引擎裡繞，熱得比較快。到了 82 度左右它才打開，熱水從上面的水管去水箱，涼了再從下面回來。</p>${box('<div class="viz-row"><button type="button" class="tool-btn" id="e86-cold">放涼，重新發動</button></div>')}${res([['e86-t', '水溫'], ['e86-op', '節溫器']])}${goal('e86-g7')}`;
      const body = () => { lab.q('e86-body').innerHTML = U().see === 'cool' ? COOL : IGN; const b = lab.q('e86-cold'); if (b) b.addEventListener('click', () => { U().T = 40; U().done.hot = U().done.cooled = 0; }); }; U().adv = 2; body(); lab.bindSeg('e86-see', () => U().see, v => { if (v === U().see) return; U().see = v; body(); lab.relabel && lab.relabel(); lab.frame(); }); },
    read(put, s) { const u = U(), a = u.adv, ok = Math.abs(a - 10) < 1.5, n = u.lead.reduce((x, y) => x + y, 0); put('e86-cyl', cylBars(s, k => u.lead[k] ? '沒點火' : '')); put('e86-dial', dial(a, ok));
      put('e86-g6', mark(ok, a > 18 ? '太早了，活塞還在往上就被推回去，會敲缸' : a < 5 ? '太晚了，活塞已經往下走，力氣浪費掉，排氣也會很燙' : '轉分電盤，讓橘色箭頭停在綠色那一格', n ? `剩 ${4 - n} 缸在出力，轉速掉下來，引擎也在抖。再按一次插回去` : '10°，怠速就調在這裡')); const T = u.T; put('e86-t', T > 105 ? bad(`${fmt(T)} °C`) : `${fmt(T)} °C`); put('e86-op', u.open < 0.02 ? '關著' : u.open > 0.98 ? '全開' : `開 ${fmt(u.open * 100)}%`);
      put('e86-g7', mark(u.done.cooled, u.hold ? '水停了，熱留在引擎裡。再按久一點' : u.done.hot ? '放手，讓水把熱帶走' : '熱車以後，按住水泵不讓它轉，看水溫爬到多高', '水一流動，溫度就壓回來了。真的遇到過熱要先靠邊熄火，等它涼，不要開水箱蓋')); } },
];
