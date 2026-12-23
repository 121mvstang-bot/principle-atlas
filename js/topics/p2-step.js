// 原理圖鑑｜說明欄 v2 的一步（還沒用 lab-kit 的元件頁用）
// p 內文（最多兩段）→ act 操作 → out 一個結果（一張圖或最多兩個數字）；calc、notes、src 收進最下面的「更多」（js/core/panel2.js 會併成分頁）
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
