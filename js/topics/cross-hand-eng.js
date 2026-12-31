// 原理圖鑑｜Corolla Cross 頁第 2 章：用手推活塞、轉凸輪軸、開節氣門、按住水泵。抓取、發亮與下方面板的共用部分在 cross-hand.js
import { X0, DK, ZC, CR, OFF, LI, pin, cyc, liftIn, ivcOf, strokeOf } from './cross-engine.js?v=1490';
const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NAME = ['做功', '排氣', '進氣', '壓縮'], CC = ['#f76707', '#8a6f5c', '#1c7ed6', '#7048e8'];
export function engineHand({ lab, s, U, eng, grab, cyl, cube }) {
  let stuck = 0;
  const turnE = d => { s.ang.e += d; s.ang.mg1 += 3.6 * d; }, slide = (id, v) => { const el = lab.q(id); if (!el) return false; el.value = clamp(v, +el.min, +el.max); el.dispatchEvent(new Event('input')); return true; };
  // 推活塞：位移換成曲軸角度。上、下死點附近怎麼推都不動
  const push = k => d => { const a = s.ang.e - OFF[k] * D, v = (pin(a + 0.01).h - pin(a - 0.01).h) / 0.02; if (Math.abs(v) < 0.045) { stuck = 0.8; return; } turnE(clamp(d / v, -0.35, 0.35)); };
  ZC.forEach((z, k) => grab(k ? ['2.1'] : ['2.1', '2.2'], cube([X0 - 0.42, 4.55, z - 0.4], [X0 + 0.42, 5.95, z + 0.4]), { ax: 'y', cursor: 'ns-resize', parts: () => [eng.pis[k]], id: 'e', main: k === 0, turn: push(k) }));
  grab(['2.1', '2.2'], cyl(CR, 0.72, -5.1, -0.75), { c: CR, parts: () => [eng.crank], id: 'e', turn: turnE });
  grab(['2.1'], cube([X0 - 1.2, 7.14, -5.1], [X0 + 1.2, 7.95, -0.92]), { ax: 'y', cursor: 'ns-resize', parts: () => eng.cover, id: 'lid', free: 1, turn: (d, p) => { eng.lift = clamp(eng.lift + d, 0, 1.6); p.mesh.position.y = eng.lift; } });
  let ivc = null; grab(['2.2'], cyl([LI.cam.x, LI.cam.y], 0.3, -4.4, -1), { c: [LI.cam.x, LI.cam.y], parts: () => [eng.cam[0]], id: 'cam', free: 1, down() { ivc = ivcOf(s); }, turn: d => { ivc = clamp(ivc - 2 * d / D, 40, 110); slide('cx-ivc', Math.round(ivc / 2) * 2); } });
  let load = null; grab(['2.3'], cube([-4.45, 4.85, -1.38], [-3.4, 5.9, -0.45]), { ax: 'y', cursor: 'ns-resize', parts: () => [eng.thb, eng.thp], id: 'thr', free: 1, main: 1, down() { load = U.load; }, turn: d => { load = clamp(load + d * 60, 20, 100); slide('cx-load', Math.round(load / 5) * 5); } });
  grab(['2.3'], cube([-0.95, 6.75, -1.7], [-0.25, 7.85, -1.15]), { ax: 'y', cursor: 'pointer', parts: () => [eng.egr], id: 'egr', free: 1, turn() {}, click() { eng.egrOn = eng.egrOn ? 0 : 1; } });
  const hold = (k, p) => ({ ax: 'y', cursor: 'pointer', free: 1, id: k, parts: () => [eng[p]], turn() {}, down() { U['hold' + k] = 1; eng['pump' + k] = 0; }, up() { U['hold' + k] = 0; eng['pump' + k] = 1; } });
  grab(['2.4'], cube([-3.8, 3.5, -5.0], [-2.65, 4.6, -3.3]), { ...hold('E', 'wpe'), main: 1 }); grab(['2.4'], cube([-5.8, 3.6, 2.8], [-5.0, 4.65, 3.95]), hold('I', 'wpi'));

  const hint = { '2.1': '抓住一個活塞上下推，或繞圈轉曲軸。蓋子可以往上掀。', '2.2': '轉藍色的凸輪軸，或上下推活塞，看藍點往哪裡流。', '2.3': '把節氣門往上拖開大。點一下 EGR 閥可以關掉它。', '2.4': '按住一顆水泵不讓它轉，看水溫。' };
  const txt = id => { const e = lab.q(id); return e ? e.textContent : ''; };
  const hud = {
    '2.1': () => { const e = s.ang.e, c = ZC.map((_, k) => cyc(e, k)), f = c.findIndex(x => x < 180); return { R: c.map((x, k) => ({ t: `${k + 1} 缸`, c: CC[strokeOf(x)], v: NAME[strokeOf(x)], p: x % 180 / 180 })), say: stuck > 0 ? '四個活塞剛好都在最上面或最下面，推不動。改成直接轉曲軸。' : `第 ${f + 1} 缸在做功，推著另外三缸走。點火順序是 1-3-4-2，曲軸轉半圈換一缸。` }; },
    '2.2': () => { const c = cyc(s.ang.e, 0), iv = ivcOf(s), l = liftIn(c, iv), back = 1 - eng.trap;
      return { R: [{ t: '進氣門', c: '#1c7ed6', v: l > 0.0008 ? `開 ${(l * 100).toFixed(1)} mm` : '關著', p: l / 0.092 }, { t: '推回去的氣', c: '#e8590c', v: `${Math.round(back * 100)}%`, p: back }, { t: '現在', c: CC[strokeOf(c)], v: NAME[strokeOf(c)], p: c % 180 / 180 }],
        say: c < 180 ? '燃燒把活塞一路推到底，膨脹走完整個行程。' : c < 360 ? '排氣門打開，活塞往上把廢氣推出去。' : c < 540 ? '活塞往下走，空氣和汽油被吸進來。' : c < 540 + iv ? '活塞已經往上走了，進氣門還開著，一部分氣體退回進氣管。' : '進氣門關了，剩下的氣體從這裡才開始壓縮。' }; },
    '2.3': () => ({ R: [{ t: '節氣門', c: '#1c7ed6', v: `開 ${U.load}%`, p: U.load / 100 }, { t: '每次噴油', c: '#f08c00', v: txt('cx-inj') || '—', p: U.load / 100 }, { t: 'EGR', c: '#b0643a', v: eng.egrOn ? '開著' : '關掉了', p: eng.egrOn ? 1 : 0 }], say: eng.egrOn ? '橘色的點是冷卻過的廢氣，送回進氣側，燃燒溫度會低一點。' : 'EGR 關掉，全部吸新鮮空氣，燃燒溫度變高，氮氧化物也變多。' }),
    '2.4': () => { const hE = s.Tw > 105, hI = s.Ti > 75; return { R: [{ t: '引擎水溫', c: hE ? '#e03131' : '#1c9fb3', v: `${Math.round(s.Tw)} °C`, p: clamp(s.Tw / 130, 0, 1) }, { t: '變頻器水溫', c: hI ? '#e03131' : '#3fae8c', v: `${Math.round(s.Ti)} °C`, p: clamp(s.Ti / 130, 0, 1) }],
      say: U.holdE ? hE ? '超過 105 °C。實車遇到時靠邊熄火，等引擎冷卻，不要開水箱蓋。' : '水停下來，熱留在引擎裡，水溫持續上升。' : U.holdI ? hI ? '變頻器過熱時，電腦會限制馬達扭矩，輸出隨之下降。' : '小的這一套停了，變頻器的熱帶不走。大的那一套照樣在流，兩邊不相通。' : s.Tw > 93 ? '水又流起來了，風扇也在幫忙，水溫慢慢降回來。' : '按住一顆水泵不讓它轉，看水溫。' }; } };
  return { hint, hud, update(dt) { stuck = Math.max(0, stuck - dt); }, leave() { eng.lift = 0; eng.egrOn = 1; eng.pumpE = eng.pumpI = 1; U.holdE = U.holdI = 0; } };
}
