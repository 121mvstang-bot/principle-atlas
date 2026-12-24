// 原理圖鑑｜引擎頁單缸示範引擎的 CAD 零件（3D Builds）。幾何單位 = 場景單位（mm × 0.05），已在 BUILD 的樞軸座標。
// const cad = await loadSingle(); applySingle(BUILD, cad);   // 換掉 BUILD 裡有 CAD 的零件；沒有的照舊
import * as THREE from 'three';
let job = null;
export function loadSingle(url = '../data/engine-single-cad.js?v=1400') { return job || (job = import(url).then(async m => make(await unpack(m.DATA), m)).catch(e => { job = null; throw e; })); }
const sets = {};
// 其他零件組（同一種格式），例如第 5 章的剖開鑄件
export const loadSet = url => sets[url] || (sets[url] = import(url).then(async m => make(await unpack(m.DATA), m)).catch(e => { delete sets[url]; throw e; }));
async function unpack(DATA) { const bin = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)); return new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
function decode(buf, g) {   // 和 tr-cad.js 相同格式
  const { v, t, at, min, step } = g, pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), idx = new Uint16Array(t * 3);
  let p = at; const hi = p + v * 3;
  for (let c = 0, k = 0; c < 3; c++) for (let i = 0, a = 0; i < v; i++, k++) { a = (a + buf[p + k] + (buf[hi + k] << 8)) & 65535; pos[i * 3 + c] = min[c] + a * step[c]; }
  p += v * 6; const oct = new Int8Array(v * 2);
  for (let c = 0, k = 0; c < 2; c++) for (let i = 0, a = 0; i < v; i++, k++) { a = (a + buf[p + k]) & 255; oct[i * 2 + c] = a; }
  for (let i = 0; i < v; i++) { let x = oct[i * 2] / 127, y = oct[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const X = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = X; }
    const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
  p += v * 2; for (let i = 0, a = 0, n = t * 3; i < n; i++) { a = (a + buf[p + i] + (buf[p + n + i] << 8)) & 65535; idx[i] = a; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
}
export function join(list) {
  const N = list.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), idx = []; let b = 0;
  for (const g of list) { pos.set(g.attributes.position.array, b * 3); nor.set(g.attributes.normal.array, b * 3); for (const i of g.index.array) idx.push(i + b); b += g.attributes.position.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(idx); return o;
}
// 描邊用：同一點的頂點併成一個、法線平均，外框才不會在稜線裂開
function hull(list) {
  const map = new Map(), out = [], idx = [];
  for (const g of list) { const p = g.attributes.position.array, id = []; for (let i = 0; i < p.length; i += 3) { const k = Math.round(p[i] * 800) + ',' + Math.round(p[i + 1] * 800) + ',' + Math.round(p[i + 2] * 800); let j = map.get(k); if (j === undefined) { j = out.length / 3; map.set(k, j); out.push(p[i], p[i + 1], p[i + 2]); } id.push(j); }
    const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const x = id[a[i]], y = id[a[i + 1]], z = id[a[i + 2]]; if (x !== y && y !== z && x !== z) idx.push(x, y, z); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
}
function make(buf, { GEOS, PARTS, BUILDS }) {
  const raw = {}, geo = n => raw[n] || (raw[n] = decode(buf, GEOS[n])), done = {};
  // spec(BUILD key, 只取哪些零件)：和 BUILD[key]() 相同的 [{ g, c, o }]，同色合併；o.hull = 描邊用幾何（整個 BUILD 零件一份，掛在第一項）
  function spec(key, only) { const id = key + (only ? ':' + only : ''); if (done[id]) return done[id];
    const by = new Map(), hl = []; for (const n of BUILDS[key]) { if (only && !only.includes(n)) continue; for (const m of PARTS[n].meshes) { const o = m.o || {}, k = m.c + JSON.stringify(o); if (!by.has(k)) by.set(k, { L: [], c: m.c, o: { ...o } }); by.get(k).L.push(geo(m.geo)); }
      if (!PARTS[n].meshes.some(m => m.o && (m.o.ghost || (m === PARTS[n].meshes[0] && m.o.outline === false)))) hl.push(...PARTS[n].meshes.map(m => geo(m.geo))); }
    const S = [...by.values()].map(({ L, c, o }) => ({ g: L.length > 1 ? join(L) : L[0], c, o: o.ghost ? o : { ...o, outline: false } })); if (hl.length) { const s = S.find(s => !s.o.ghost && !s.o.flat); s.o = { ...s.o, outline: true, hull: hull(hl) }; }
    return done[id] = S; }
  return { keys: Object.keys(BUILDS), names: k => BUILDS[k], parts: PARTS, geometry: geo, spec };
}
// 第二輪可換的 key。camI／camE／chain 由 mountHead 直接組，見 INTEGRATE.md
export function applySingle(BUILD, cad) { for (const k of cad.keys) if (!['camI', 'camE', 'chain'].includes(k)) BUILD[k] = () => cad.spec(k).map(p => p.c === 'water' && !p.o.flat ? { ...p, o: { ...p.o, flat: true } } : p); }   // 冷卻水用平光，不受火光染色
