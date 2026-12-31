// 原理圖鑑｜說明欄 v3：動手清單照順序打勾（和 p2-step.js 的 guide 一起用）
// const seq = inOrder(info); done: [T => seq(T, [條件一, 條件二…])]，條件是函式
// 輪到那一條之後，先看過一次「還沒做到」，或讀者動過控制項，才開始算；上一步留下來的設定不會自己打勾
export function inOrder(info) {
  let hand = 0; for (const t of ['input', 'click']) info.addEventListener(t, e => { if (!e.target.closest('.ex-pt, a, .p2-foot, .p2-head, summary')) hand++; });
  return (T, L) => { T.n ??= 0; if (T.at !== T.n) { T.at = T.n; T.seen = false; T.h0 = hand; } if (T.n < L.length) { if (!L[T.n]()) T.seen = true; else if (T.seen || hand !== T.h0) T.n++; } return L.map((_, i) => i < T.n); };
}
