// 原理圖鑑｜曳引機傳動系 CAD 零件（12/22）：離合器、變速箱、差速器、最終減速、飛輪。幾何由 3D Builds 依本頁的軸距與齒數比建立（漸開線齒形，齒數推測）
// 資料 js/data/drivetrain-cad.js（約 950 KB）和曳引機模型一起延後載入；載入失敗時保留 tractor-drive.js／tr-trb.js 的程序幾何。
// loadDrivetrain()：解壓、解碼；cad.geometry('m1') 是樞軸本地座標、場景單位（+x 車頭、+y 上、+z 右）
// loadEngine()：第 2 章精細引擎的 CAD 零件（js/data/engine-cad.js，約 700 KB），同一套格式與解碼，進入第 2 章時才載入（engine-detail.js 使用）
// applyCad()：移除程序網格（drive.old 等），在同一個樞軸群組放 CAD 網格；材質、描邊一律走呼叫端的 M()，外觀切換、聚焦、點選照舊
import * as THREE from 'three';

const load = p => p.then(async m => make(await unpack(m.DATA), m.GEOS, m.PARTS));
let drv = null, eng = null;
export function loadDrivetrain() { return drv || (drv = load(import('../data/drivetrain-cad.js?v=1490'))); }
export function loadEngine() { return eng || (eng = load(import('../data/engine-cad.js?v=1490'))); }

async function unpack(DATA) {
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
function joined(list) {   // 環狀複製合併成一個網格
  const V = list[0].attributes.position.count, I = list[0].index.count, n = list.length, pos = new Float32Array(V * 3 * n), nor = new Float32Array(V * 3 * n), idx = V * n > 65535 ? new Uint32Array(I * n) : new Uint16Array(I * n);
  list.forEach((g, k) => { pos.set(g.attributes.position.array, V * 3 * k); nor.set(g.attributes.normal.array, V * 3 * k); const a = g.index.array; for (let i = 0; i < I; i++) idx[I * k + i] = a[i] + V * k; });
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
}
// geometry(n)：內容相同的零件（例如 4 個活塞）回傳同一個幾何，要改先 clone()。single(n)：repeat_pos 的零件只取一份，留在原點（要各自動的零件用）
function make(buf, GEOS, PARTS) {
  const raw = {}, done = {}, same = new Map(), rad = Math.PI / 180, base = g => raw[g] || (raw[g] = decode(buf, GEOS[g]));
  return {
    names: Object.keys(PARTS), part: n => PARTS[n], single: n => base(PARTS[n].geo),
    geometry(n) {
      if (done[n]) return done[n]; const p = PARTS[n]; if (!p) throw new Error('cad: no part ' + n);
      const key = JSON.stringify([p.geo, p.offset, p.flip, p.repeat_x_deg, p.repeat_z_deg, p.repeat_pos, p.turn_y_deg]); if (same.has(key)) return done[n] = same.get(key);
      const b = base(p.geo); let g;
      if (p.repeat_x_deg) g = joined(p.repeat_x_deg.map(a => b.clone().rotateX(a * rad)));
      else if (p.repeat_z_deg) g = joined(p.repeat_z_deg.map(a => b.clone().rotateZ(a * rad)));
      else if (p.repeat_pos) g = joined(p.repeat_pos.map(v => b.clone().translate(...v)));
      else g = b.clone();
      if (p.flip === 'rotateX(PI)') g.rotateX(Math.PI);
      if (p.turn_y_deg) g.rotateY(p.turn_y_deg * rad);
      g.translate(...p.offset); g.name = n; same.set(key, g); return done[n] = g;
    },
  };
}

// 描邊用幾何：只留位置，同一點的頂點併成一個再平均法線（和 mach-look.js hullGeo 相同做法；用整數鍵，10 萬面約快 5 倍）
export function weld(geo) {
  const p = geo.attributes.position.array, ix = geo.index.array, n = p.length / 3, map = new Map(), id = new Uint32Array(n), out = [];
  geo.computeBoundingBox(); const m = geo.boundingBox.min;
  for (let i = 0; i < n; i++) { const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2], k = Math.round((x - m.x) * 1e4) + Math.round((y - m.y) * 1e4) * 131072 + Math.round((z - m.z) * 1e4) * 17179869184;
    let j = map.get(k); if (j === undefined) { j = out.length / 3; map.set(k, j); out.push(x, y, z); } id[i] = j; }
  const idx = []; for (let i = 0; i < ix.length; i += 3) { const a = id[ix[i]], b = id[ix[i + 1]], c = id[ix[i + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function merged(list) {
  const N = list.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), idx = []; let b = 0;
  for (const g of list) { pos.set(g.attributes.position.array, b * 3); nor.set(g.attributes.normal.array, b * 3); for (const i of g.index.array) idx.push(i + b); b += g.attributes.position.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setIndex(idx); return o;
}

// 用平面 z = z0 切網格，回傳切面（剖面蓋）：每個三角形和平面的交線依共用邊接成迴圈，再填成面
export function sliceZ(geo, z0) {
  const g = weld(geo), p = g.attributes.position.array, ix = g.index.array, pt = new Map(), next = new Map(), N = p.length / 3;
  const cut = (a, b) => { const k = a < b ? a * N + b : b * N + a; if (!pt.has(k)) { const t = (z0 - p[3 * a + 2]) / (p[3 * b + 2] - p[3 * a + 2]); pt.set(k, new THREE.Vector2(p[3 * a] + t * (p[3 * b] - p[3 * a]), p[3 * a + 1] + t * (p[3 * b + 1] - p[3 * a + 1]))); } return k; };
  for (let i = 0; i < ix.length; i += 3) { let from = null, to = null;
    for (let j = 0; j < 3; j++) { const a = ix[i + j], b = ix[i + (j + 1) % 3], A = p[3 * a + 2] > z0, B = p[3 * b + 2] > z0; if (A === B) continue; if (A) from = cut(a, b); else to = cut(a, b); }
    if (from !== null && to !== null) next.set(from, to); }
  const path = new THREE.ShapePath();
  while (next.size) { const s = next.keys().next().value, L = []; let k = s; while (next.has(k)) { const n = next.get(k); next.delete(k); L.push(pt.get(k)); k = n; } if (k === s && L.length > 2) path.subPaths.push(new THREE.Path(L)); }
  const area = l => THREE.ShapeUtils.area(l.getPoints()), big = path.subPaths.reduce((m, l) => Math.abs(area(l)) > Math.abs(m) ? area(l) : m, 0);   // 最大的迴圈一定是外框：決定繞向
  return new THREE.ShapeGeometry(path.toShapes(big > 0)).translate(0, 0, z0);
}

// c：{ drive, fly, cad, mk(geo, kind, sys, hull) → Mesh, drop(mesh) → 從系統清單移除, IRON }
export function applyCad({ drive: H, fly, cad, mk, drop }) {
  const G = H.gb, C = H.clu, S = G.sync;
  // 先把全部網格建好再換：中途出錯時原本的程序零件完整保留
  const plan = [], put = (par, names, kind, pid, sub, after, sys = 'drive') => { const L = [].concat(names).map(n => cad.geometry(n)), g = L.length > 1 ? merged(L) : L[0], m = mk(g, kind, sys, weld(g));
    m.userData.pid = pid; m.userData.sub = sub; m.name = 'cad_' + [].concat(names)[0]; plan.push([par, m, after]); };
  const gear = (par, k, pid = 'gearbox') => { const o = H.gears[k]; put(par, k, 'gear', pid, o.userData.sub, m => { if (o.userData.gk) m.userData.gk = o.userData.gk; H.gears[k] = m; if (G.gears[k]) G.gears[k] = m; }); };
  // ---- 變速箱 ----
  for (const k of ['inH', 'inL', 'm1', 'm2', 'm3', 'mR']) gear(G.free[k].g, k);
  for (const k of ['cH', 'cL', 'c1', 'c2', 'c3', 'cR']) gear(G.cnt, k);
  gear(G.idl, 'idl');
  put(G.inS, 'input_shaft', 'shaft', 'gearbox', '輸入軸'); put(G.mainS, 'main_shaft', 'shaft', 'gearbox', '主軸'); put(G.cnt, 'counter_shaft', 'shaft', 'gearbox', '副軸'); put(G.idl, 'idler_shaft', 'shaft', 'gearbox', '惰輪軸');
  put(G.inS, 'hub_sRg', 'plate', 'gearbox', '撥爪轂'); put(G.mainS, 'hub_s1R', 'plate', 'gearbox', '撥爪轂');
  put(G.sleeves.sRg, 'sleeve_sRg', 'sleeve', 'gearbox', '副變速套筒'); put(G.sleeves.s1R, 'sleeve_s1R', 'sleeve', 'gearbox', '撥爪套筒');
  put(S.hubG, 'sync_hub', 'plate', 'gearbox', '同步器轂', m => { S.hub = m; }); put(S.keys, 'sync_keys', 'fork', 'gearbox', '同步器滑塊'); put(S.sleeve, 'sync_sleeve', 'sleeve', 'gearbox', '同步器套筒');
  for (const k of ['3', '2']) put(S.ring[k], 'ring_' + k, 'brass', 'gearbox', '同步鎖環');
  for (const k of ['sRg', 's23', 's1R']) { put(G.forks[k], 'fork_' + k, 'fork', 'gearbox', '換檔撥叉'); put(G.forks[k], 'rail_' + k, 'fork', 'gearbox', '撥叉軸'); }
  // ---- 錐齒輪與差速器 ----
  gear(H.mainS, 'pinion', 'diff'); gear(H.carrier, 'crown', 'diff');
  put(H.carrier, 'diff_case', 'case2', 'diff', '差速器殼', m => { H.caseM = m; }); put(H.carrier, 'crown_bolts', 'dark', 'diff', '盤形齒輪螺栓');
  put(H.spP, 'cross_shaft', 'shaft', 'diff', '十字軸'); put(H.spP, ['washer_up', 'washer_down'], 'brass', 'diff', '止推墊片');
  H.spiders.forEach(s => put(s.g, s.s > 0 ? 'spider_up' : 'spider_down', 'gear', 'diff', '行星小齒輪'));
  // ---- 半軸齒輪、最終減速 ----
  for (const k of ['L', 'R']) { put(H.side[k].sg, 'side_' + k, 'gear', 'diff', (k === 'L' ? '左' : '右') + '半軸齒輪');
    gear(H.side[k].fg, 'fp' + k, 'final'); gear(H.side[k].bull, 'bull' + k, 'final'); }
  put(H.side.R.bull, 'bullTipR', 'tip', 'final', H.bullTipR.userData.sub, m => { m.userData.gk = H.bullTipR.userData.gk; H.bullTipR = m; m.geometry = m.geometry.clone().scale(1.003, 1.003, 1.04); });   // 黃色齒尖比齒圈大一點：端面原本同一平面、齒頂只差 0.002
  // ---- 離合器 ----
  put(C.disc, 'clutch_facing', 'disc', 'clutch', '離合器摩擦片'); put(C.disc, 'clutch_plate', 'plate', 'clutch', '離合器摩擦片'); put(C.disc, 'damper_springs', 'fork', 'clutch', '扭轉減振彈簧', m => { C.damper = m; });
  put(C.plate, 'pressure_plate', 'plate', 'clutch', '壓板'); put(C.cover, 'clutch_cover', 'static', 'clutch', '離合器蓋');
  put(C.spr, 'clutch_springs', 'fork', 'clutch', '壓緊彈簧', m => { m.position.copy(C.springs.position); m.scale.copy(C.springs.scale); C.springs = m; });
  for (const l of C.levers) put(l, 'release_lever', 'fork', 'clutch', '分離槓桿');
  put(C.brg, 'release_ring', 'brass', 'clutch', '分離軸承'); put(C.brg, 'release_carrier', 'static', 'clutch', '分離軸承'); put(C.fork, 'release_fork', 'pedal', 'clutch', '分離叉');
  const flyOld = [...fly.children];
  put(fly, 'flywheel', 'plate', 'crank', '飛輪', null, 'engine'); put(fly, 'ring_gear', 'gear', 'crank', '飛輪齒圈', null, 'engine');
  // ---- 換上 ----
  for (const m of [...G.old, ...C.old, ...H.old, ...flyOld]) { m.removeFromParent(); drop(m); m.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  G.old = []; C.old = []; H.old = [];
  for (const [par, m, after] of plan) { par.add(m); if (after) after(m); }
}

// ---------- 第三批：PTO、鼓煞、液壓、轉向（js/data/misc-cad.js，約 900 KB）；換上的規則在 tr-misc.js ----------
// 比傳動系多兩個欄位：tilt_z_deg、quat（在 offset 之前轉）；mirror(n) 是左側用的鏡像（z → −z，三角形繞向一併反過來）
let msc = null;
export function loadMisc() { return msc || (msc = load(import('../data/misc-cad.js?v=1490')).then(turned)); }
function turned(cad) {
  const own = {}, left = {}, geometry = n => { const p = cad.part(n); if (!p || (!p.tilt_z_deg && !p.quat)) return cad.geometry(n); if (own[n]) return own[n];
    const o = p.offset, g = cad.geometry(n).clone().translate(-o[0], -o[1], -o[2]); if (p.tilt_z_deg) g.rotateZ(p.tilt_z_deg * Math.PI / 180); if (p.quat) g.applyQuaternion(new THREE.Quaternion(...p.quat));
    return own[n] = g.translate(...o); };
  const mirror = n => { if (left[n]) return left[n]; const g = geometry(n).clone(), p = g.attributes.position.array, m = g.attributes.normal.array, i = g.index.array;
    for (let k = 2; k < p.length; k += 3) { p[k] = -p[k]; m[k] = -m[k]; }
    for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
    g.boundingBox = g.boundingSphere = null; return left[n] = g; };
  return { ...cad, geometry, mirror };
}
