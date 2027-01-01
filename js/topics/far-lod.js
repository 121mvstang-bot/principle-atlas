// 原理圖鑑｜整車遠看用的簡化網格：平滑的大零件（輪胎、鋁圈、飾條、座椅）在閒置時算一份省面版，誤差換算到螢幕小於一個像素才換上，拉近就換回原本的
// smooth.js 也會簡化，但它不合併分開的小塊，這幾種零件省不下來；這裡允許去掉看不見的小碎片
import * as THREE from 'three';
const PX = 1.3;   // 容許誤差（畫布像素）
export function createFar(lab) {
  const L = [], done = new Map(), v = new THREE.Vector3(), s = new THREE.Vector3(); let M = null, busy = false, dead = false;
  const size = g => g.index ? g.index.count : g.attributes.position.count, idle = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 200 }) : setTimeout(f, 60);
  function low(g, err, wt, line) { const P = g.attributes.position, N = g.attributes.normal, n = P.count, cnt = g.index ? g.index.count : n, a = new Float32Array(n * 3), na = new Float32Array(n * 3), map = new Map(), ix = new Uint32Array(cnt), at = new Int32Array(n);
    for (let i = 0; i < n; i++) { a[i * 3] = P.getX(i); a[i * 3 + 1] = P.getY(i); a[i * 3 + 2] = P.getZ(i); na[i * 3] = N.getX(i); na[i * 3 + 1] = N.getY(i); na[i * 3 + 2] = N.getZ(i); const c = g.attributes.color; let k = ''; for (let j = 0; j < 3; j++) k += Math.round(a[i * 3 + j] * 1e4) + ',' + (line ? '' : Math.round(na[i * 3 + j] * 60)) + ',' + (c ? Math.round(c.getComponent(i, j) * 255) : ''); const f = map.get(k); if (f === undefined) map.set(k, i); at[i] = f ?? i; }
    // 只送用得到的頂點：同位置的重複頂點留著，簡化程式會當成接縫鎖住，一個面都省不了
    const use = [], to = new Int32Array(n).fill(-1); for (let i = 0; i < cnt; i++) { const v0 = at[g.index ? g.index.getX(i) : i]; if (to[v0] < 0) { to[v0] = use.length; use.push(v0); } ix[i] = to[v0]; }
    const pa = new Float32Array(use.length * 3), pn = new Float32Array(use.length * 3); use.forEach((u, i) => { for (let j = 0; j < 3; j++) { pa[i * 3 + j] = a[u * 3 + j]; pn[i * 3 + j] = na[u * 3 + j]; } });
    const e = Math.min(1, err / M.getScale(pa, 3)), [q] = line ? M.simplify(ix, pa, 3, 0, e, []) : M.simplifyWithAttributes(ix, pa, 3, pn, 3, [wt, wt, wt], null, 0, e, ['Prune']); if (q.length > cnt * 0.8) return null;
    const r = Array.from(q, i => use[i]);
    const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(r) : new Uint32Array(r), 1)); if (!g.boundingSphere) g.computeBoundingSphere(); h.boundingSphere = g.boundingSphere; return h; }
  function work() { busy = false; const o = L.filter(o => !o.lo).sort((a, b) => size(b.hi) - size(a.hi))[0]; if (!o) return; if (!done.has(o.hi)) done.set(o.hi, o.errs.map(e => ({ e, g: low(o.hi, e, o.wt, o.line) })).filter(q => q.g)); o.lo = done.get(o.hi); lab.dirty(); next(); }
  function next() { if (busy || dead || !L.some(o => !o.lo)) return; busy = true; if (M) return idle(work); import('../lib/meshopt_simplifier.js').then(async m => { await m.MeshoptSimplifier.ready; M = m.MeshoptSimplifier; M.useExperimentalFeatures = true; idle(work); }).catch(() => { dead = true; busy = false; }); }
  return {   // errs：允許誤差，由小到大（模型單位 0.1 m，0.03 = 3 mm）；wt：法線的權重，烤漆要大一點反光才不會變；ok()：這時候可不可以換
    add(m, { errs = [0.03], wt = 0.1, ok = null, line = false } = {}) { if (m.isMesh && !L.some(o => o.m === m) && (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) > 1500) L.push({ m, hi: m.geometry, lo: null, errs, wt, ok, line }); }, drop(m) { const i = L.findIndex(o => o.m === m); if (i >= 0) { m.geometry = L[i].hi; done.delete(L[i].hi); L.splice(i, 1); } },
    // 每幀：依距離選網格。on 為 false 時一律用原本的
    tick(on = true) { wake(); if (on) next(); const c = lab.camera, k = lab.renderer.domElement.height / 2 * c.projectionMatrix.elements[5]; for (const o of L) { let g = o.hi; if (on && o.lo && o.lo.length && (!o.ok || o.ok())) { const b = o.hi.boundingSphere; v.copy(b.center).applyMatrix4(o.m.matrixWorld); s.setFromMatrixScale(o.m.matrixWorld); const d = c.position.distanceTo(v) - b.radius * s.x; if (d > 1) for (const q of o.lo) if (q.e * s.x * k / d < PX) g = q.g; } if (o.m.geometry !== g) o.m.geometry = g; } },
    get list() { return L; } };
}
// 合併之後剩下的、或暫時換成空幾何的網格，仍然會各送一次繪製：整個跳過。有的剖面會再填回來，所以 tick 每幀檢查藏起來的那些
const count = m => m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position ? m.geometry.attributes.position.count : 0, hidden = new Set();
export function skipEmpty(root) { root.traverse(m => { if (m.isMesh && m.layers.mask === 1 && !count(m)) { m.layers.mask = 0; hidden.add(m); } }); }
const wake = () => { for (const m of hidden) if (count(m)) { m.layers.mask = 1; hidden.delete(m); } };
