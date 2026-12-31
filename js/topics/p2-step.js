// 原理圖鑑｜說明欄 v2 的一步（還沒用 lab-kit 的元件頁用）
// p 內文（最多兩段）→ act 操作 → out 一個結果（一張圖或最多兩個數字）；calc、notes、src 收進最下面的「更多」（js/core/panel2.js 會併成分頁）
import { take as tk, todo as td, why as wy, did, bindParts } from './explain.js?v=1500';
const box = (cls, inn, html) => html ? `<details class="more ${cls}"><summary></summary><div class="${inn}">${html}</div></details>` : '';
// top：結果放在操作上面（操作很多時，圖才不會被擠到看不見）
export const step = ({ p = [], act = '', out = '', top = false, calc = '', notes = '', src = '' }) => p.map(x => `<p>${x}</p>`).join('') + (top ? out + act : act + out) + box('adv', 'adv-in', calc) + box('more-notes', 'more-in', notes) + box('more-src', 'more-in', src);
export const refs = a => `<ul class="refs">${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
export const list = a => `<ul class="simple small">${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
export const legend = a => `<div class="legend-row">${a.map(([c, t, d]) => `<span${d ? ' class="dash"' : ''} style="--c:${c}">${t}</span>`).join('')}</div>`;
export const chart = (id, h, label) => `<canvas id="${id}" class="anim" style="height:${h}px" aria-label="${label}"></canvas>`;
// 畫好 .step-body 之後呼叫；id 是 js/core/concepts.js 的條目，prev／next 是前後的元件頁 [網址, 名稱]
export function dress(info, { id, here, steps, k, go, prev, next, update }) {
  const to = a => a && { t: a[1], go: () => window.LINK.go(a[0], a[2] || { step: 0 }) };
  window.PANEL.dress(info, { layer: 2, concept: id, here, steps, k, go, prev: to(prev), next: to(next) });
  const m = update && info.querySelector('.p2-more'); if (m) for (const e of ['toggle', 'click']) m.addEventListener(e, () => setTimeout(update, 0));   // 「更多」裡的圖打開時才有寬度，要重畫
}
// ---------- 說明欄 v3（docs/EXPLAIN.md）----------
// step3：take 結論 → p 認零件 → todo 動手 → 即時結果句 → act 控制項、out 讀數與圖 → why [小標, 內文]
export const step3 = ({ take, p, todo, why, act = '', out = '', top = false, calc = '', notes = '', src = '' }) => `${tk(take)}<p>${p}</p>${td(todo)}<p class="ex-now" aria-live="polite"></p>${top ? out + act : act + out}${wy(why[0], `<p>${why[1]}</p>`)}` + box('adv', 'adv-in', calc) + box('more-notes', 'more-in', notes) + box('more-src', 'more-in', src);
// guide：綁零件發光、每幀寫即時結果句、條件成立就打勾。step() 目前第幾步；say[步](T) 回傳句子；done[步](T) 回傳每條做到沒有。T 是這一步的暫存（換步清空），T.dt 是這一幀的秒數
export function guide({ info, find, step, say, done, opt = { alt: '#1c7ed6' } }) {   // opt 同 createGlow：本來就是橘紅色的零件改發藍光
  const B = bindParts(info, find, () => {}, opt); let T = {}, last = null, html = '';
  return { reset() { B.clear(); T = {}; last = null; }, tick(dt) { const e = info.querySelector('.ex-now'); if (!e) return; T.dt = dt; const k = step(), h = say[k](T); if (e !== last || h !== html) { last = e; html = h; e.innerHTML = h; } done[k](T).forEach((v, i) => { if (v) did(info, i); }); B.sync(); } };
}
// 3D 把手改了數值，滑桿跟著走（正在拖這根滑桿時不動它）
export const live = (info, id, v) => { const e = info.querySelector('#' + id); if (e && +e.value !== +v && !e.matches(':active')) e.value = v; };
