// 原理圖鑑｜算簡化網格（給 smooth.js 用）。平常在 Worker 裡跑，不佔畫面的時間；Worker 開不起來時由 smooth.js 在閒置時直接呼叫 levels()
import { MeshoptSimplifier as M } from '../lib/meshopt_simplifier.js';
export const ready = M.ready.then(() => { if (!M.supported) throw new Error('no wasm'); M.useExperimentalFeatures = true; });
const LEVELS = [[0.4, 0.003], [0.12, 0.015]];   // [面數目標比例, 允許誤差（佔零件大小）]
// j = { a 位置, na 法線（描邊不給）, src 索引或 null, line }，回傳 [{ ix, e 誤差（模型單位）}]
export function levels({ a, na, src, line }) {
  const n = a.length / 3, cnt = src ? src.length : n, idx = new Uint32Array(cnt), first = new Int32Array(n).fill(-1), map = new Map(), q = v => Math.round(v * 1e4), w = v => Math.round(v * 60);
  // 同位置、同法線的頂點先合成一個，不然每個三角形各自獨立，沒辦法簡化
  for (let i = 0; i < cnt; i++) { const v = src ? src[i] : i, o = 3 * v; if (first[v] < 0) { const k = q(a[o]) + ',' + q(a[o + 1]) + ',' + q(a[o + 2]) + (na ? ',' + w(na[o]) + ',' + w(na[o + 1]) + ',' + w(na[o + 2]) : ''), f = map.get(k); if (f === undefined) { map.set(k, v); first[v] = v; } else first[v] = f; } idx[i] = first[v]; }
  const scale = M.getScale(a, 3), out = []; let prev = cnt;
  for (const [ratio, err] of LEVELS) {
    const target = Math.max(36, Math.floor(cnt * ratio / 3) * 3);
    const [ix, e] = na ? M.simplifyWithAttributes(idx, a, 3, na, 3, [0.3, 0.3, 0.3], null, target, err, []) : M.simplify(idx, a, 3, target, line ? err * 1.5 : err, []);
    if (ix.length > prev * 0.75 || ix.length < 12) continue; prev = ix.length;
    out.push({ ix: n < 65536 ? new Uint16Array(ix) : new Uint32Array(ix), e: Math.max(e, 1e-6) * scale });
  }
  return out;
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  ready.then(() => postMessage({ ok: 1 }), () => postMessage({ ok: 0 }));
  onmessage = ({ data }) => { let r = []; try { r = levels(data); } catch (e) {} postMessage({ id: data.id, r }, r.map(x => x.ix.buffer)); };
}
