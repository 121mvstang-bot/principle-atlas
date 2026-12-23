// 曳引機農具 CAD 零件載入器（幾何來自 3D Builds，資料檔 js/data/tools-cad.js；資料編碼同 misc-loader.js）
//   import { loadTools } from './tools-loader.js';
//   const cad = await loadTools();
//   cad.geometry('til_blade')            // 樞軸本地座標、場景單位（+x 車頭、+y 上、+z 右）；多件複製已合併成一個 BufferGeometry
//   cad.build('tiller', mk)              // 整台：依樞軸分組、同色合併；回傳 { g, top, input, spin, work, … }，欄位與 buildTool() 相同
//   cad.parts('plow')、cad.part(name)、cad.META
import * as THREE from 'three';
let META, GEOS, PARTS, DATA;   // js/data/tools-cad.js：第一次裝農具才下載

let once = null;
export function loadTools() { return once || (once = import('../data/tools-cad.js?v=1360').then(m => { ({ META, GEOS, PARTS, DATA } = m); return unpack(); }).then(make).catch(e => { once = null; throw e; })); }

async function unpack() {
  const bin = Uint8Array.from(atob(DATA), c => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
function decode(buf, g) {
  const { v, t, at, min, step } = g, pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), idx = v > 65535 ? new Uint32Array(t * 3) : new Uint16Array(t * 3);
  let p = at; const lo = p, hi = p + v * 3;
  for (let c = 0, k = 0; c < 3; c++) for (let i = 0, a = 0; i < v; i++, k++) { a = (a + buf[lo + k] + (buf[hi + k] << 8)) & 65535; pos[i * 3 + c] = min[c] + a * step[c]; }
  p += v * 6;
  const oct = new Int8Array(v * 2);
  for (let c = 0, k = 0; c < 2; c++) for (let i = 0, a = 0; i < v; i++, k++) { a = (a + buf[p + k]) & 255; oct[i * 2 + c] = a; }
  for (let i = 0; i < v; i++) { let x = oct[i * 2] / 127, y = oct[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const X = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = X; }
    const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
  p += v * 2;
  for (let i = 0, a = 0, n = t * 3; i < n; i++) { a = (a + buf[p + i] + (buf[p + n + i] << 8)) & 65535; idx[i] = a; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
}
// 把 [幾何, 3×4 矩陣（列優先）或 null] 接成一個網格；行列式為負（鏡像）時三角形繞向反過來
function join(list) {
  let V = 0, I = 0; for (const [g] of list) { V += g.attributes.position.count; I += g.index.count; }
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), idx = V > 65535 ? new Uint32Array(I) : new Uint16Array(I); let v0 = 0, i0 = 0;
  for (const [g, m] of list) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, a = g.index.array, c = p.length / 3;
    if (!m) { pos.set(p, v0 * 3); nor.set(n, v0 * 3); }
    else for (let i = 0; i < c; i++) for (let r = 0; r < 3; r++) { const x = i * 3, k = r * 4;
      pos[(v0 + i) * 3 + r] = m[k] * p[x] + m[k + 1] * p[x + 1] + m[k + 2] * p[x + 2] + m[k + 3]; nor[(v0 + i) * 3 + r] = m[k] * n[x] + m[k + 1] * n[x + 1] + m[k + 2] * n[x + 2]; }
    const flip = m && m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]) < 0;
    for (let i = 0; i < a.length; i += 3) { idx[i0 + i] = a[i] + v0; idx[i0 + i + 1] = a[i + (flip ? 2 : 1)] + v0; idx[i0 + i + 2] = a[i + (flip ? 1 : 2)] + v0; }
    v0 += c; i0 += a.length;
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
}
function make(buf) {
  const raw = {}, done = {}, V = a => new THREE.Vector3(...a);
  const base = p => raw[p.geo] || (raw[p.geo] = decode(buf, GEOS[p.geo])), copies = p => p.at ? p.at.map(m => [base(p), m]) : [[base(p), null]];
  const api = {
    META, names: Object.keys(PARTS), part: n => PARTS[n], pivot: k => V(META.pivots[k]),
    parts: tool => Object.keys(PARTS).filter(n => PARTS[n].tool === tool),
    geometry(n) { const p = PARTS[n]; if (!p) throw new Error('tools: no part ' + n); if (!done[n]) { done[n] = join(copies(p)); done[n].name = p.geo; } return done[n]; },
    // 整台農具：每個樞軸一個 Group，群組內同色零件合併成一個網格。每次呼叫都是新的幾何，卸下時可以直接 dispose
    build(tool, mk, { skip = [], merge = true } = {}) {
      const g = new THREE.Group(), grp = {}, by = new Map();
      for (const n of api.parts(tool)) { const p = PARTS[n]; if (p.optional || skip.includes(n) || n === 'til_flap_chain') continue;
        const k = p.pivot + '|' + (merge ? p.color : n); if (!by.has(k)) by.set(k, { p, names: [], list: [] }); const b = by.get(k); b.names.push(n); b.list.push(...copies(p)); }
      for (const { p, names, list } of by.values()) {
        if (!grp[p.pivot]) { const q = grp[p.pivot] = p.pivot === tool ? g : new THREE.Group(); if (q !== g) { q.name = p.pivot; q.position.copy(api.pivot(p.pivot)); g.add(q); } }
        const m = mk(join(list), p.color); m.name = names.length > 1 ? '' : names[0]; m.userData.cad = names; grp[p.pivot].add(m); }
      const R = { g, kind: tool, pivots: grp, top: api.pivot('top'), input: META.input[tool] ? V(META.input[tool]) : null, spin: null };
      if (tool === 'plow') { R.wheel = grp.wheel; R.rW = META.plow.rW; R.discs = [grp.coulter1, grp.coulter2]; R.stand = grp.stand; }
      if (tool === 'tiller') { R.spin = { g: grp.rotor, axis: 'z', k: -1 }; R.pto = grp.tiller_in; R.flap = grp.flap;
        // 後擋板吊鏈自成一組：上端固定在護罩 up，下端 lo 掛在擋板上；群組內鏈條朝 −y、長 len，網站每幀依擋板角度轉向並微調長度
        const p = PARTS.til_flap_chain, a = p.at[0], up = [a[3], a[7]], b = p.at[2], lo = [b[3] + b[3] - p.at[1][3], b[7] + b[7] - p.at[1][7]], len = Math.hypot(lo[0] - up[0], lo[1] - up[1]), ang = Math.atan2(lo[1] - up[1], lo[0] - up[0]) + Math.PI / 2;
        const cg = new THREE.Group(); cg.name = 'flap_chain'; cg.position.set(up[0], up[1], 0); cg.rotation.z = ang; cg.add(mk(join(copies(p)).translate(-up[0], -up[1], 0).rotateZ(-ang), p.color)); g.add(cg);
        R.chain = { g: cg, len, lo: [lo[0] - grp.flap.position.x, lo[1] - grp.flap.position.y] }; R.work = { x: META.tiller.work[0], z: 0 }; }
      if (tool === 'mower') { R.spin = { g: grp.mower_rotor, axis: 'y', k: 1 }; R.pto = grp.mower_in; R.tail = grp.tailwheel; R.caster = grp.caster; R.work = { x: META.mower.work[0], z: 0, r: META.mower.r }; }
      return R;
    },
  };
  return api;
}
