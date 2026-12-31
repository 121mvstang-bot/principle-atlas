// 原理圖鑑｜油電車頁：說明欄的動手清單（做到自動打勾）與即時結果句，以及零件名稱 → 3D 物件。寫法見 docs/EXPLAIN.md
// RULE[節].ok(m) 回傳每一條做到了沒（tracker 會記住）；now(m) 是清單下面那一句；m 是這一節的暫存
import { fmt } from './lab-kit.js?v=1490';
import { tracker, bo as B } from './explain.js?v=1490';
const TAU = Math.PI * 2, r10 = v => fmt(Math.round(v / 10) * 10), kW = v => fmt(Math.abs(v));
export function createDo({ lab, K, s, U, UI, want, sh, hand, mods, play }) {
  const eng = mods.engine.eng, H = mods.trans.hand, PAN = ['hood', 'doorFL', 'doorRL', 'hatch'], PN = { hood: '引擎蓋', doorFL: '左前門', doorRL: '左後門', hatch: '尾門' };
  // 代號：有點的是群組（tr.psd），h. 開頭是變速驅動裡可以轉的零件，s. 開頭是車殼的部件，其他是零件卡片上的名稱；逗號分開可以寫好幾個
  const find = id => { const out = []; for (const t of id.split(',')) { const [a, b] = t.split('.'); if (a === 'h') { out.push(...[].concat(H[b] || [])); continue; } if (a === 's' && b) { out.push(...sh.objs(b)); continue; } if (/^[a-z]+\.\w+$/.test(t)) { if (K.groups[t]) out.push(K.groups[t]); continue; } K.root.traverse(o => { if (o.userData.card && o.userData.card.t === t) out.push(o); }); } return out; };
  const parts = new Proxy({}, { get: (_, id) => typeof id === 'string' ? () => find(id) : undefined });
  const near = (a, b, d) => Math.abs(a - b) <= d, turn = () => hand ? hand.turned : {};
  const RULE = {
    1.1: { ok: m => { m.o ||= new Set(); for (const k of PAN) if (sh.amount(k) > 0.5) m.o.add(k); return [m.o.size > 3, sh.mode() === 'glass', U.who === 'ev']; },
      now: m => { if (U.who !== 'all') return { oil: '汽油系統：油箱、引擎、排氣管和引擎的冷卻水路。', ev: `電力系統：高壓電池 → 變頻器 → ${B('MG1、MG2')}。`, run: '傳動系統：曲軸、變速驅動和四個車輪。' }[U.who]; if (sh.mode() !== 'solid') return '引擎、變速驅動在車頭，電池和油箱在後座下，重量分在前後兩軸之間。'; const r = PAN.filter(k => !(m.o && m.o.has(k))); return r.length ? `開過 ${B(`${4 - r.length}／4`)}，還有${r.map(k => PN[k]).join('、')}。` : '四個都開過了。'; } },
    1.2: { ok: () => ['cruise', 'accel', 'regen'].map(k => s.mode === k), now: () => ({ start: '引擎停著，MG2 用電池的電驅動前輪。', cruise: '引擎輸出剛好等於行駛需要的功率，電池休息。', accel: `引擎全力輸出，電池再補 ${B(`${kW(s.kwB)} kW`)}。`, regen: `MG2 當發電機，動能以 ${B(`${kW(s.kwB)} kW`)} 存回電池。`, charge: '車子停著，引擎只帶動 MG1 發電。' }[s.mode] || '') },
    2.1: { ok: m => { const e = s.ang.e; if (hand.on) m.t = (m.t || 0) + Math.abs(e - (m.a ?? e)); m.a = e; return [m.t > TAU * 0.45, eng.lift > 0.7, want.e >= 5150]; }, now: m => hand.on ? `用手轉：曲軸已轉 ${B(`${fmt((m.t || 0) / TAU * 360)}°`)}。` : `每秒做功 = ${fmt(want.e)} ÷ 60 × 2 = ${B(`${fmt(want.e / 30)} 次`)}。` },
    2.2: { ok: m => { if (U.ivc >= 106) m.hi = 1; return [U.ivc >= 106, m.hi && U.ivc <= 44]; }, now: () => { const b = Math.round((1 - eng.trap) * 100); return `混合氣有 ${B(`${b}%`)} 被推回進氣歧管。${b > 45 ? '扭矩明顯下降，要靠馬達補足。' : b < 10 ? '接近一般引擎的作法。' : ''}`; } },
    2.3: { ok: () => [U.load >= 98, !eng.egrOn], now: () => eng.egrOn ? `節氣門開度 ${B(`${fmt(U.load)}%`)}，進氣量和噴油量一起變。` : `EGR ${B('已關閉')}，進氣側全部是新鮮空氣。` },
    2.4: { ok: () => [s.Tw > 105, s.Ti > 75], now: () => U.holdE ? `引擎水泵停止，水溫 ${B(`${fmt(s.Tw)} °C`)}，持續上升。` : U.holdI ? `變頻器水泵停止，水溫 ${B(`${fmt(s.Ti)} °C`)}，持續上升。` : `兩套都在循環，相差 ${B(`${fmt(s.Tw - s.Ti)} °C`)}。` },
    3.1: { ok: () => [s.mode === 'start', s.mode === 'accel', !!(hand.on && Math.abs(turn().ct || 0) > 0.2)], now: () => hand.on ? '用手轉：這幾根軸由齒輪直接咬合，轉速比固定。' : { start: 'MG1 反轉、不出力，車子只靠 MG2。', cruise: '引擎帶動 MG1 發電，MG2 用這份電幫忙驅動。', accel: `MG1 ${B(`${r10(s.rpm.mg1)} rpm`)}，已接近約 10,000 rpm 的上限。` }[s.mode] || '' },
    3.2: { ok: () => [near(s.v, 60, 3) && s.rpm.e > 2850, s.rpm.mg1 < -2000 && s.rpm.e < 60 && !hand.on, !!(hand.on && hand.act === 's' && Math.abs(turn().e || 0) > 0.1)], now: () => hand.on ? '用手轉：三個端點固定一個，另外兩個的轉速比就確定。' : s.rpm.mg1 > 10000 ? `MG1 ${B(`${r10(s.rpm.mg1)} rpm`)}，超過上限，電腦不會讓引擎轉這麼快。` : `MG1 = 3.6 × 引擎 ${r10(s.rpm.e)} − 2.6 × 環齒輪 ${r10(s.rpm.ring)} = ${B(`${r10(s.rpm.mg1)} rpm`)}` },
    3.3: { ok: () => [want.v >= 98 && s.v > 95, !!(hand.on && Math.abs(turn().w || 0) >= 0.99)], now: () => hand.on ? `車輪轉 ${B(`${fmt(Math.abs(turn().w || 0), 2)} 圈`)}，MG2 轉 ${B(`${fmt(Math.abs(turn().mg2 || 0), 1)} 圈`)}。` : s.v < 1 ? '車子停著。' : `MG2 ${r10(s.rpm.mg2)} ÷ 車輪 ${fmt(s.rpm.wheel)} = ${B(fmt(s.rpm.mg2 / s.rpm.wheel, 1))}` },
    3.4: { ok: () => [Math.abs(s.steer) >= 430, !!U.wheelHold], now: () => U.wheelHold ? `一輪停住，另一輪 ${B(`${fmt(Math.max(s.rpm.wl, s.rpm.wr))} rpm`)}，平均仍是 ${fmt(s.rpm.wheel)} rpm。` : Math.abs(s.steer) < 15 ? '直行，兩輪同速。' : `左右平均 ${B(`${fmt((s.rpm.wl + s.rpm.wr) / 2)} rpm`)}，等於差速器殼的轉速。` },
    4.1: { ok: m => { if (s.mode === 'start') m.s = 1; return [s.mode === 'start', m.s && s.mode === 'regen', !U.plug]; }, now: () => !U.plug ? `維修插頭已拔掉，電路斷開，${B('車頭沒有高壓電')}。` : s.kwB > 0.5 ? `放電 ${B(`${kW(s.kwB)} kW`)}，供給 MG2。` : s.kwB < -0.5 ? `充電 ${B(`${kW(s.kwB)} kW`)}，來自前輪的動能。` : '電池不進不出。' },
    4.2: { ok: m => { if (U.u <= 210) m.l = 1; return [U.u <= 210, m.l && U.u >= 590, !!(hand.on && Math.abs(turn().mg2 || 0) > 0.08)]; }, now: () => hand.on ? '用手切換三相，轉子跟著磁場轉。' : `40,000 W ÷ ${fmt(U.u)} V = ${B(`${fmt(40000 / U.u)} A`)}` },
    4.3: { ok: () => [!U.clamp12, !U.clamp12 && !!U.tried], now: () => U.clamp12 ? (U.key ? '12 V 正常，繼電器吸合，高壓電已接通。' : '12 V 正常，車子已關閉。按啟動鈕就會接通高壓電。') : U.tried ? `按了啟動鈕，${B('繼電器沒有電，無法吸合')}。` : `負極已拔掉，12 V 是 ${B('0 V')}，高壓電切斷。` },
    5.1: { ok: m => { if (U.eps) m.a = null; else { m.a ??= s.steer; if (Math.abs(s.steer - m.a) > 25) m.off = 1; } return [Math.abs(s.steer) >= 430, m.off]; }, now: () => `前輪角 ${B(`${fmt(Math.abs(s.steer / 15), 1)}°`)}。${U.eps ? '' : '助力關閉，轉向全靠手的扭矩。'}` },
    5.2: { ok: m => { if (want.brake >= 0.06 && s.brake > 0.05 && s.hyd / s.brake < 0.02) m.a = 1; if (s.brake > 0.9 && s.hyd / s.brake > 0.8) m.b = 1; return [m.a, m.b, UI.bv === 'mc']; }, now: () => s.brake < 0.01 ? `車速 ${B(`${fmt(s.v)} km/h`)}，還沒踩煞車。` : s.v < 6 ? '車速太低，MG2 發不出電，全部改用油壓。' : s.hyd / s.brake < 0.02 ? `車速 ${fmt(s.v)} km/h，${B('煞車力全部來自回充')}。` : `回充已到上限，油壓分擔 ${B(`${fmt(s.hyd / s.brake * 100)}%`)}。` },
    5.3: { ok: m => { const Q = play.Q, wet = +U.mu === 0.6; if (Q.ph !== 'go') { if (!U.abs && Q.res === 'hit') m.a = 1; if (U.abs && +U.mu === 0.9 && Q.res === 'ok') m.b = 1; if (U.abs && wet && Q.res === 'miss') m.c = 1; } return [m.a, m.b, m.c]; }, now: () => { const Q = play.Q; return UI.park ? '小馬達推動後卡鉗的活塞，把來令片壓住碟盤。' : Q.ph === 'go' ? '時速 50 km，路障在前方 13 m。' : Q.ph === 'brake' ? (Q.lock ? `${B('輪子鎖死')}，正在滑行。` : 'ABS 反覆調整油壓，輪子持續轉動。') : { hit: `滑行 ${fmt(Q.run, 1)} m，${B('撞上路障')}。`, miss: `滑行 ${fmt(Q.run, 1)} m，${B('已繞過路障')}。`, ok: `${B(`${fmt(Q.run, 1)} m`)} 停住，沒有撞到。` }[Q.res] || ''; } },
    6.1: { ok: m => { if (U.damp && U.bp >= 25) m.up = 1; return [m.up && U.bp < 1 && Math.abs(s.susp.fl) < 0.08, !U.damp]; }, now: () => `彈簧多壓縮 ${B(`${fmt(Math.max(0, s.susp.fl * 100))} mm`)}。${U.damp ? '' : '避震器失效，振動無法停止。'}` },
    6.2: { ok: () => [!U.both && s.susp.rl > 0.7, !!U.both && s.susp.rl > 0.7], now: () => { const d = Math.abs(s.susp.rl - s.susp.rr) * 100; return d < 2 ? (s.susp.rl > 0.1 ? '左右一起抬高，樑沒有扭轉。' : '左右同高，樑沒有受到扭轉。') : `左右高低差 ${B(`${fmt(d)} mm`)}，樑正在抵抗扭轉。`; } },
    6.3: { ok: () => [U.bar <= 152, U.bar >= 318], now: () => `4,190 N ÷ ${fmt(U.bar)} kPa = ${B(`${fmt(4193.8 / U.bar * 10)} cm²`)}` },
    '7.1.0': { ok: () => [seen.size > 7], now: () => `已看過 ${B(`${seen.size}／8`)} 項。` },
    '7.1.1oil': { ok: m => { const D = mods.check.dipState, r = D.film === 'read' && D.phase === 'out'; if (r && UI.oilL > 2.7) m.a = 1; if (r && UI.oilL <= 2.5) m.b = 1; return [m.a, m.b]; }, now: () => { const D = mods.check.dipState; return D.wipe ? '擦拭油尺。' : D.phase === 'in' ? (D.film === 'clean' ? '油尺已擦乾並插到底，再拔一次。' : '油尺在管子裡。') : D.film === 'wet' ? '油痕模糊，不能判讀。先擦乾。' : D.film === 'clean' ? '已擦乾，插回去。' : `油痕高度等於油面，換算 ${B(`${fmt(UI.oilL, 1)} L`)}。`; } },
    '7.1.1water': { ok: () => [UI.lv2 <= 0.22], now: () => UI.lv2 < 0.36 ? `${B('液面低於下限')}。` : UI.lv2 > 1.01 ? '液面高於上限。' : '液面在兩條刻線之間。' },
    '7.1.1brake': { ok: () => [UI.lv2 <= 0.22], now: () => UI.lv2 < 0.36 ? `${B('液面低於下限')}，儀表的煞車警示燈會亮。` : UI.lv2 > 1.01 ? '液面高於上限。' : '液面在兩條刻線之間。' },
    '7.1.2oil': { ok: () => [UI.lackL <= 0.1 && mods.check.read.oil < 150], now: () => mods.check.read.oil < 150 ? `${B('油壓不足')}，軸承失去油膜。` : '油面高於濾網，油壓正常。' },
    '7.1.2water': { ok: () => [mods.check.read.T > 110], now: () => mods.check.read.T > 110 ? `${B('引擎過熱')}。` : UI.lackL < 0.45 ? '流量下降，水溫正在上升。' : '流量足夠，水溫正常。' },
    '7.1.2brake': { ok: () => [mods.check.read.bar < 15], now: () => mods.check.read.bar < 40 ? `主缸裡是空氣，${B('油壓建立不起來')}。` : '油路裡沒有空氣，踏板的力全部變成油壓。' },
  };
  const seen = new Set();
  return { seen, parts, find, RULE, tick: tracker(lab, RULE, () => s.sec === '7.1' ? `7.1.${UI.sub}${['', UI.look2, UI.lack][UI.sub]}` : s.sec) };
}
