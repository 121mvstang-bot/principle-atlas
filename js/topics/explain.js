// 原理圖鑑｜說明欄 v3 的積木：重點句 → 認零件 → 動手（自動打勾）→ 為什麼。寫法見 docs/EXPLAIN.md
// take(句子)                      這一步的結論，一句
// pt('零件代號', '字', 顏色)      內文裡的零件名稱：滑過或點一下，3D 的零件就發光。代號由各頁的 parts 對到物件
// todo([{ do, see, id }])         動手清單：do 做什麼、see 會看到什麼。做到時呼叫 did(info, 第幾條)
// why('小標', html)               原因。小標寫具體的名詞句，不寫「原理說明」
// bindParts(info, 代號 → 物件陣列, 重畫)   整個說明欄綁一次；回傳 sync()，每幀呼叫（幾何會換的頁面才需要）
import { createGlow } from './grab.js?v=1500';
export const take = t => `<p class="ex-take">${t}</p>`;
export const pt = (id, t, c = '') => `<span role="button" tabindex="0" class="ex-pt" data-pt="${id}"${c ? ` style="--c:${c}"` : ''} title="在 3D 裡指給我看">${t}</span>`;
export const todo = L => `<ol class="ex-do" aria-label="動手">${L.map(x => `<li><i aria-hidden="true"></i><div><b>${x.do}</b><span>${x.see}</span></div></li>`).join('')}</ol>`;
export const why = (h, t) => `<section class="ex-why"><h4>${h}</h4>${t}</section>`;
export function did(info, k) { const e = info.querySelectorAll('.ex-do > li')[k]; if (e && !e.classList.contains('ok')) { e.classList.add('ok'); return true; } return false; }
// tracker(lab, 規則, 鍵)          規則[鍵()] = { ok: () => [每一條做到了沒], now: () => 即時結果句 }；每幀呼叫回傳的函式。做到就記住，鍵變了才清掉
//   memo：同一個鍵之內可以放暫存（例如「先拉高過」）
export const NOW = '<p class="ex-now" id="ex-now" aria-live="polite"></p>', bo = t => `<b>${t}</b>`;
export function tracker(lab, rules, key) {
  let k = null, ok = [], memo = {}, at = -1; return () => { const q = key(); if (q !== k || at !== lab.step) { k = q; at = lab.step; ok = []; memo = {}; } const r = rules[q]; if (!r) return; if (r.now) lab.put('ex-now', r.now(memo)); r.ok(memo).forEach((v, i) => { if (v) ok[i] = true; if (ok[i]) lab.did(i); }); };
}
export function bindParts(info, find, dirty, opt) {
  const G = createGlow(dirty, opt); let pin = 0, on = null;
  const show = b => { const o = b && find(b.dataset.pt); if (on) on.classList.remove('on'); on = b || null; if (b) b.classList.add('on'); G.level(0.42); G.set(o ? [].concat(o).filter(Boolean) : null); };
  const of = e => e.target.closest && e.target.closest('.ex-pt');
  info.addEventListener('pointerover', e => { const b = of(e); if (b && e.pointerType !== 'touch') { clearTimeout(pin); show(b); } });
  info.addEventListener('pointerout', e => { if (of(e) && e.pointerType !== 'touch') show(null); });
  info.addEventListener('focusin', e => { const b = of(e); if (b && b.matches(':focus-visible')) show(b); }); info.addEventListener('focusout', e => { if (of(e)) show(null); });
  info.addEventListener('click', e => { const b = of(e); if (!b) return; clearTimeout(pin); show(b); pin = setTimeout(() => show(null), 1800); });
  return { sync: () => G.sync(), clear: () => { clearTimeout(pin); show(null); } };
}
