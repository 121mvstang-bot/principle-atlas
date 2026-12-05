// 原理圖鑑｜陸上動力頁（曳引機／汽車）共用的「分色／實際外觀」切換（互動方式同無人機頁 js/drone/optimize.js setLook）
// - 實際外觀（real）：照教具照片的顏色（原本的 toon 上色），換成 MeshStandardMaterial，和無人機的實際外觀一致
// - 分色（sys）：每個系統一種顏色、車身與底盤退成背景灰，toon 材質（和無人機分色相同）
// - 流體（flow）：固體零件退成極淡的線稿（只畫正面，面幾乎透明、輪廓邊緣淡灰），只畫流體管路與液面（js/topics/mach-flow.js）
// 兩個模型共用一個設定，存在 localStorage 'machinery.look'；預設實際外觀。
// 材質快取：每個原始 toon 材質只各建一次（存在 orig.userData.lk），切換時只換 mesh.material，不重建。
// onBeforeCompile、customProgramCacheKey、剖切平面陣列（clippingPlanes）都直接共用原物件，開窗、剖面內壁色、殼體內側色照常有效。
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const KEY = 'machinery.look';
const LOOKS = ['sys', 'real', 'flow'];
let look = 'real';
try { const v = localStorage.getItem(KEY); if (LOOKS.includes(v)) look = v; } catch (e) {}
const subs = [];

export const getLook = () => look;
export function onLook(cb) { subs.push(cb); }
export function setLook(v) {
  if (!LOOKS.includes(v)) return;
  look = v; try { localStorage.setItem(KEY, v); } catch (e) {}
  mark(); for (const f of subs) f(v);
}
function mark() {
  document.querySelectorAll('#mlook [data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === look)));
  for (const id of ['trlegend', 'carlegend']) { const l = document.getElementById(id); if (l) l.classList.toggle('real', look !== 'sys'); }   // 實際外觀、流體時圖例色塊變淡（同無人機）
}
const el = document.getElementById('mlook');
// 第三個按鈕「流體」（index.html 只寫了前兩個）
if (el && !el.querySelector('[data-v="flow"]')) el.insertAdjacentHTML('beforeend', '<button type="button" data-v="flow" aria-pressed="false" title="看引擎與液壓裡的燃油、空氣、冷卻水、機油流動">流體</button>');
if (el) el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setLook(b.dataset.v); });
mark();

// 共用原材質的著色器修改與剖切設定
function share(o, m) {
  m.onBeforeCompile = o.onBeforeCompile; m.customProgramCacheKey = o.customProgramCacheKey;
  m.clippingPlanes = o.clippingPlanes; m.clipIntersection = o.clipIntersection;   // 同一個陣列：每幀更新的剖切面照常生效
  m.side = o.side; m.transparent = o.transparent; m.opacity = o.opacity; m.depthWrite = o.depthWrite; m.vertexColors = o.vertexColors;
  return m;
}
function toReal(o) {
  return share(o, new THREE.MeshStandardMaterial({ color: o.color.clone(), map: o.map || null, roughness: 0.62, metalness: 0.08 }));
}
function toSys(o, col) {
  // 半透明材質（車窗玻璃）保留原色，分色時才看得出是窗
  return share(o, new THREE.MeshToonMaterial({ color: o.userData.lit || (o.transparent ? o.color.clone() : col), gradientMap: o.gradientMap }));
}
// 流體模式的淡化材質：淺灰、低不透明度，邊緣（法線和視線垂直處）較不透明，看得出零件外形；不寫深度，裡面的流體管路都看得到。
// 不套原材質的著色器修改（開窗、內壁色），只共用剖切平面；同一組剖切平面共用一個材質（著色器程式也共用）
const GHOST = new Map();
export const isFlowGhost = m => !!(m && m.userData && m.userData.flowGhost);
// 12/03 T2：原材質帶 userData.ghostWin（{ key, uniforms, pars, code }）時，淡化材質也照同樣規則挖窗（曳引機油箱圓角窗）：code 可用 vWPt（世界座標）
function toGhost(o) {
  const gw = o.userData && o.userData.ghostWin;
  const pl = o.clippingPlanes || null, key = gw ? 'win:' + gw.key : pl ? pl : 'none', byInter = GHOST.get(key) || new Map(); GHOST.set(key, byInter);
  const inter = !!o.clipIntersection; let m = byInter.get(inter); if (m) return m;
  m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color('#aab4c0') }, edge: { value: new THREE.Color('#566272') }, a0: { value: 0.015 }, a1: { value: 0.4 }, pw: { value: 2.6 }, ...(gw ? gw.uniforms : {}) },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vWPt;
      #include <clipping_planes_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz;
        vWPt = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `uniform vec3 color, edge; uniform float a0, a1, pw; varying vec3 vN; varying vec3 vV; varying vec3 vWPt; ${gw ? gw.pars : ''}
      #include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        ${gw ? gw.code : ''}
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), pw);
        gl_FragColor = vec4(mix(color, edge, f), a0 + a1 * f);
        #include <colorspace_fragment>
      }`,
    // 只畫正面：雙面時每個零件前後兩層疊在一起，整片變灰變髒；正面＋邊緣加深 → 像一張淡淡的線稿（12/03 F2）
    transparent: true, depthWrite: false, side: THREE.FrontSide, clipping: !!pl, clippingPlanes: pl, clipIntersection: inter,
  });
  m.userData.flowGhost = true; ghostSet(m); byInter.set(inter, m); return m;
}
// 淺色：面幾乎透明（a0）、邊緣（掠射角）深灰藍，像鉛筆線稿；深色模式：邊緣改淺灰藍
let ghostDark = false;
export const GHOST_LOOK = { light: { color: '#aab4c0', edge: '#566272', a0: 0.015, a1: 0.4, pw: 2.6 }, dark: { color: '#5d6b7b', edge: '#c3cfdc', a0: 0.02, a1: 0.42, pw: 2.6 } };
const ghostSet = m => { const L = GHOST_LOOK[ghostDark ? 'dark' : 'light'], u = m.uniforms; u.color.value.set(L.color); u.edge.value.set(L.edge); u.a0.value = L.a0; u.a1.value = L.a1; u.pw.value = L.pw; };
export function ghostTheme(dark) { ghostDark = !!dark; for (const by of GHOST.values()) for (const m of by.values()) ghostSet(m); }
// 依目前外觀取材質：只處理 toon（半透明 MeshBasic 的氣體、油、火花等教學圖層不變）
export function lookMat(orig, sysCol, v = look) {
  if (!orig || !orig.isMeshToonMaterial) return orig;
  const c = orig.userData.lk ||= {};
  if (v === 'flow') return toGhost(orig);
  if (v === 'real') return c.real ||= toReal(orig);
  return (c.sys ||= {})[sysCol] ||= toSys(orig, sysCol);
}
// ---------- 描邊（hull）幾何：曳引機、汽車、首頁封面共用 ----------
// 描邊做法：hull 只畫背面（BackSide），沿法線往外推約 1 px。原模型（Fiat 640、Countach）有些網格的三角形繞向整片相反
// （油箱以外的傳動殼、離合器殼、油底殼、前軸支架等，帶號體積為負），焊接後算出的法線朝內：hull 往內縮、
// 畫到的「背面」其實是靠鏡頭那一半（又被剖切面切掉），外輪廓就沒有黑邊。
// 修法：焊接頂點後，沿共用邊把三角形繞向統一（BFS），再依每個連通塊的帶號體積（含世界矩陣是否鏡像）決定整塊朝外。
// fix：模型零件才傳 true（程序建立的幾何繞向本來就一致）。世界矩陣鏡像（行列式 < 0）時 three.js 會自動反轉正反面判定，
// 所以只要在網格自己的座標裡朝外即可
// 只留位置的複本（glTF 的位置常是交錯緩衝 InterleavedBufferAttribute，mergeVertices 處理不了，先轉成一般陣列）
function posOnly(geo) {
  const pa = geo.attributes.position, arr = new Float32Array(pa.count * 3);
  for (let i = 0; i < pa.count; i++) { arr[3 * i] = pa.getX(i); arr[3 * i + 1] = pa.getY(i); arr[3 * i + 2] = pa.getZ(i); }
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  if (geo.index) h.setIndex(new THREE.BufferAttribute(geo.index.array.slice(), 1));
  return h;
}
export function hullGeo(geo, fix) {
  const h = posOnly(geo);
  let g; try { g = mergeVertices(h, 1e-4); } catch (e) { return geo; }
  if (fix && g.index) orient(g);
  g.computeVertexNormals(); return g;
}
// 顯示用幾何也統一繞向並朝外（剖開的殼體用 gl_FrontFacing 判斷內壁；原模型繞向反了的殼，從外面看會整片變成內壁色）。
// 回傳複本（不改共用幾何，首頁封面也用同一份模型）：依焊接後的連通塊決定哪些三角形要翻，再把頂點法線調成和面法線同向
export function orientGeo(geo) {
  let g; try { g = mergeVertices(posOnly(geo), 1e-4); } catch (e) { return geo; }
  if (!g.index) return geo;
  const before = g.index.array.slice(); orient(g); const after = g.index.array, n = after.length / 3;
  let flipped = 0; for (let t = 0; t < n; t++) if (after[3 * t + 1] !== before[3 * t + 1]) flipped++;
  if (!flipped) return geo;
  const out = geo.index ? geo.clone() : geo.toNonIndexed(), A = out.attributes;   // 非索引幾何：toNonIndexed 會順便拆掉交錯緩衝
  if (!out.index) for (const [k, a] of Object.entries(A)) if (a.isInterleavedBufferAttribute) out.setAttribute(k, a.clone());
  const G = ['getX', 'getY', 'getZ', 'getW'], S = ['setX', 'setY', 'setZ', 'setW'];
  for (let t = 0; t < n; t++) {
    if (after[3 * t + 1] === before[3 * t + 1]) continue;
    if (out.index) { const ix = out.index.array, x = ix[3 * t + 1]; ix[3 * t + 1] = ix[3 * t + 2]; ix[3 * t + 2] = x; }
    else for (const a of Object.values(out.attributes)) for (let k = 0; k < a.itemSize; k++) { const x = a[G[k]](3 * t + 1); a[S[k]](3 * t + 1, a[G[k]](3 * t + 2)); a[S[k]](3 * t + 2, x); }
  }
  if (out.index) out.index.needsUpdate = true; else for (const a of Object.values(out.attributes)) a.needsUpdate = true;
  const nm = A.normal; if (!nm) { out.computeVertexNormals(); return out; }
  // 頂點法線：和相鄰面法線（翻轉後）多數反向就整個反過來
  const pa = A.position, cnt = out.index ? out.index.count : pa.count, idx = i => out.index ? out.index.array[i] : i, acc = new Float32Array(pa.count);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < cnt; i += 3) {
    const i0 = idx(i), i1 = idx(i + 1), i2 = idx(i + 2);
    a.fromBufferAttribute(pa, i0); b.fromBufferAttribute(pa, i1); c.fromBufferAttribute(pa, i2);
    f.subVectors(b, a).cross(v.subVectors(c, a));
    for (const j of [i0, i1, i2]) acc[j] += v.fromBufferAttribute(nm, j).dot(f) < 0 ? -1 : 1;
  }
  for (let j = 0; j < pa.count; j++) if (acc[j] < 0) nm.setXYZ(j, -nm.getX(j), -nm.getY(j), -nm.getZ(j));
  nm.needsUpdate = true;
  return out;
}
function orient(g) {
  const ix = g.index.array, n = ix.length / 3, N = g.attributes.position.count, pa = g.attributes.position.array;
  if (!n) return;
  const E = new Map();                                    // 無向邊 → 用到它的三角形
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const a = ix[3 * t + k], b = ix[3 * t + (k + 1) % 3], key = a < b ? a * N + b : b * N + a; const l = E.get(key); if (l) l.push(t); else E.set(key, [t]); }
  const has = (t, a, b) => { for (let k = 0; k < 3; k++) if (ix[3 * t + k] === a && ix[3 * t + (k + 1) % 3] === b) return true; return false; };   // 原始繞向含有向邊 a→b
  const flip = new Uint8Array(n), comp = new Int32Array(n).fill(-1), comps = [];
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0) continue;
    const id = comps.length, list = [s]; comp[s] = id;
    for (let q = 0; q < list.length; q++) {
      const t = list[q];
      for (let k = 0; k < 3; k++) {
        let a = ix[3 * t + k], b = ix[3 * t + (k + 1) % 3]; if (flip[t]) { const x = a; a = b; b = x; }   // t 目前的有向邊 a→b
        const l = E.get(a < b ? a * N + b : b * N + a); if (!l || l.length !== 2) continue;              // 只走流形邊（剛好兩個三角形共用）
        const u = l[0] === t ? l[1] : l[0]; if (comp[u] >= 0) continue;
        flip[u] = has(u, a, b) ? 1 : 0; comp[u] = id; list.push(u);                                      // 相鄰三角形應該含 b→a
      }
    }
    comps.push(list);
  }
  for (const list of comps) {                              // 帶號體積（對連通塊自己的中心算，開口殼也大致可判斷內外）
    let cx = 0, cy = 0, cz = 0;
    for (const t of list) for (let k = 0; k < 3; k++) { const i = ix[3 * t + k] * 3; cx += pa[i]; cy += pa[i + 1]; cz += pa[i + 2]; }
    const m = list.length * 3; cx /= m; cy /= m; cz /= m;
    let V = 0;
    for (const t of list) {
      let i0 = ix[3 * t] * 3, i1 = ix[3 * t + 1] * 3, i2 = ix[3 * t + 2] * 3; if (flip[t]) { const x = i1; i1 = i2; i2 = x; }
      const ax = pa[i0] - cx, ay = pa[i0 + 1] - cy, az = pa[i0 + 2] - cz, bx = pa[i1] - cx, by = pa[i1 + 1] - cy, bz = pa[i1 + 2] - cz, dx = pa[i2] - cx, dy = pa[i2 + 1] - cy, dz = pa[i2 + 2] - cz;
      V += ax * (by * dz - bz * dy) - ay * (bx * dz - bz * dx) + az * (bx * dy - by * dx);
    }
    if (V < 0) for (const t of list) flip[t] ^= 1;
  }
  for (let t = 0; t < n; t++) if (flip[t]) { const x = ix[3 * t + 1]; ix[3 * t + 1] = ix[3 * t + 2]; ix[3 * t + 2] = x; }
  g.index.needsUpdate = true;
}

// 改顏色（例如傳動教學時亮橘的齒輪）：同時改原材質與已建立的兩種外觀；lit = 分色時的顏色，null = 回到系統色
export function tint(orig, real, lit = null) {
  if (!orig || !orig.color) return;
  orig.color.set(real); orig.userData.lit = lit;
  const c = orig.userData.lk; if (!c) return;
  if (c.real) c.real.color.set(real);
  if (c.sys) for (const [k, m] of Object.entries(c.sys)) m.color.set(lit || k);
}
