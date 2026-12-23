// 駕駛模式的曳引機輕量版：原零件不動（姿態、顏色、顯示與否照常由原程式更新），只換成幾個合併網格來畫
//   1. 候選：車身下所有不透明、沒有貼圖的零件；每件一列資料（矩陣、顏色、粗糙度、顯示）存在小貼圖，每幀從原零件抄過來，會動的零件不用列清單
//   2. 簡化：頂點依小格子歸併（格子約 6 mm，小零件更細；跟車距離看不出來）
//   3. 剔除：從車外四周多個方向把三角形編號畫一遍，任何方向都看不到的（關在殼體裡的齒輪、活塞等）不進合併網格
//   4. 原零件移到不畫的圖層；離開駕駛模式移回來，整車和原本完全相同
// 全部分段做（每幀幾毫秒），完成前照畫原零件
import * as THREE from 'three';

const TW = 5;                                   // 每件 5 個 texel：矩陣 3 列、顏色、（粗糙度、金屬度、面顯示、描邊顯示）
const HIDE = 7;                                 // 原零件暫放的圖層（鏡頭不畫）
const FETCH = `attribute float aI; uniform highp sampler2D uD; varying vec3 vCol; varying vec2 vRM;
  vec4 dr(int k) { return texelFetch(uD, ivec2(k, int(aI + 0.5)), 0); }
`;

export function createLight({ veh, renderer, skip, outline, gradientMap, small }) {
  const st = { state: 'none', on: false, stats: null }; let S = [], data = null, dtex = null, gen = null, tmp = [], budget = 5, group = null, mats = null, H = null;
  const U = { uD: { value: null } }, inv = new THREE.Matrix4(), M = new THREE.Matrix4();
  const isHull = o => o.isMesh && o.material && o.material.isShaderMaterial && o.material.side === THREE.BackSide;
  const okMat = m => m && (m.isMeshStandardMaterial || m.isMeshToonMaterial) && !m.map && !m.transparent && !m.vertexColors;
  const shown = o => { for (let p = o; p; p = p.parent) { if (p === veh) return true; if (p.visible === false) return false; } return false; };
  const list = () => { const out = []; const walk = n => { if (skip(n) || n.visible === false) return; if (n.isMesh && !n.isInstancedMesh && !isHull(n) && okMat(n.material)) out.push(n); for (const c of n.children) walk(c); }; for (const c of veh.children) if (c !== group) walk(c); return out; };
  // 零件換過（CAD 晚到、換上新零件）才重做；單純顯示或隱藏由每幀的顯示旗標處理，之後才出現的零件照原樣畫
  const attached = o => { for (let p = o; p; p = p.parent) if (p === veh) return true; return false; }, stale = () => { let n = 0; for (const { o } of S) if (!attached(o)) n++; return n > S.length * 0.02; };

  // 每幀：把原零件的矩陣、顏色、顯示抄進貼圖（畫圖前呼叫，此時 matrixWorld 已更新）
  function sync() {
    inv.copy(veh.matrixWorld).invert();
    for (let i = 0; i < S.length; i++) { const o = S[i].o, e = M.multiplyMatrices(inv, o.matrixWorld).elements, k = i * TW * 4, m = o.material, vis = shown(o), h = S[i].h;
      data[k] = e[0]; data[k + 1] = e[4]; data[k + 2] = e[8]; data[k + 3] = e[12]; data[k + 4] = e[1]; data[k + 5] = e[5]; data[k + 6] = e[9]; data[k + 7] = e[13]; data[k + 8] = e[2]; data[k + 9] = e[6]; data[k + 10] = e[10]; data[k + 11] = e[14];
      if (m.color) { data[k + 12] = m.color.r; data[k + 13] = m.color.g; data[k + 14] = m.color.b; } data[k + 16] = m.roughness ?? 1; data[k + 17] = m.metalness ?? 0; data[k + 18] = vis ? 1 : 0; data[k + 19] = vis && h && h.visible ? 1 : 0; }
    dtex.needsUpdate = true;
  }

  // 頂點歸併：同一格的頂點用同一個位置（取離零件中心最遠的，外形不縮小）；面依法線方向分開，稜角保留
  function cluster(geo, cell, flip, split) {
    const P = geo.attributes.position, N = geo.attributes.normal, ix = geo.index, n = ix ? ix.count : P.count, bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox);
    const x0 = bb.min.x, y0 = bb.min.y, z0 = bb.min.z, nx = Math.floor((bb.max.x - x0) / cell) + 2, ny = Math.floor((bb.max.y - y0) / cell) + 2, cx = (x0 + bb.max.x) / 2, cy = (y0 + bb.max.y) / 2, cz = (z0 + bb.max.z) / 2;
    const cells = new Map(), rep = [], far = [], vc = new Int32Array(P.count), vo = new Int32Array(P.count), keys = new Map(), nor = [], own = [];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.floor((x - x0) / cell) + nx * (Math.floor((y - y0) / cell) + ny * Math.floor((z - z0) / cell)); let c = cells.get(k); const d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
      if (c === undefined) { cells.set(k, c = far.length); far.push(-1); rep.push(0, 0, 0); } if (d > far[c]) { far[c] = d; rep[c * 3] = x; rep[c * 3 + 1] = y; rep[c * 3 + 2] = z; } vc[i] = c;
      const a = N.getX(i), b = N.getY(i), e = N.getZ(i), q = split ? c * 125 + (Math.round(a * 1.6) + 2) + 5 * (Math.round(b * 1.6) + 2) + 25 * (Math.round(e * 1.6) + 2) : c; let v = keys.get(q); if (v === undefined) { keys.set(q, v = own.length); own.push(c); nor.push(0, 0, 0); } nor[v * 3] += a; nor[v * 3 + 1] += b; nor[v * 3 + 2] += e; vo[i] = v; }
    const tri = []; for (let t = 0; t + 2 < n; t += 3) { const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2; if (vc[a] === vc[b] || vc[b] === vc[c] || vc[a] === vc[c]) continue; flip ? tri.push(vo[a], vo[c], vo[b]) : tri.push(vo[a], vo[b], vo[c]); }
    const pos = new Float32Array(own.length * 3); for (let v = 0; v < own.length; v++) { const c = own[v] * 3, l = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) { pos[v * 3 + k] = rep[c + k]; nor[v * 3 + k] /= l; } }
    return { pos, nor, tri, cell: own, cells: far.length, near: 0 };   // cell：頂點屬於哪一格（剔除時同一格的面一起留）
  }
  // 二次誤差邊收合：把頂點併到相鄰頂點，偏離原表面超過 eps 就不併；一輪收合互不相鄰的邊，做到幾乎沒得收為止。最後依摺角重算法線
  function* reduce(p, eps, sharp) {
    const C = p.c, F = []; for (let t = 0; t < p.keep.length; t++) if (p.keep[t]) F.push(C.cell[C.tri[t * 3]], C.cell[C.tri[t * 3 + 1]], C.cell[C.tri[t * 3 + 2]]);
    const map = new Map(), X = []; const at = new Map(); for (let j = 0; j < C.cell.length; j++) if (!at.has(C.cell[j])) at.set(C.cell[j], j);
    for (let i = 0; i < F.length; i++) { let v = map.get(F[i]); if (v === undefined) { map.set(F[i], v = X.length / 3); const j = at.get(F[i]) * 3; X.push(C.pos[j], C.pos[j + 1], C.pos[j + 2]); } F[i] = v; }
    const nv = X.length / 3, Q = new Float64Array(nv * 11), e2 = eps * eps; let T = F, n = F.length / 3;
    const plane = (v, a, b, c, d, w) => { const q = v * 11; Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d; Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d; Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d; Q[q + 10] += w; };
    const N = [0, 0, 0], nrm = (a, b, c) => { const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[c * 3] - X[a * 3], vy = X[c * 3 + 1] - X[a * 3 + 1], vz = X[c * 3 + 2] - X[a * 3 + 2]; N[0] = uy * vz - uz * vy; N[1] = uz * vx - ux * vz; N[2] = ux * vy - uy * vx; const l = Math.hypot(N[0], N[1], N[2]); if (l > 0) { N[0] /= l; N[1] /= l; N[2] /= l; } return l; };
    const ek = (a, b) => a < b ? a * nv + b : b * nv + a, cnt = new Map();
    for (let t = 0; t < n; t++) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], l = nrm(a, b, c); if (!l) continue; const d = -(N[0] * X[a * 3] + N[1] * X[a * 3 + 1] + N[2] * X[a * 3 + 2]); for (const v of [a, b, c]) plane(v, N[0], N[1], N[2], d, l); for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = ek(x, y); cnt.set(k, cnt.has(k) ? -1 : t); } }
    for (const [k, t] of cnt) if (t >= 0) { const a = Math.floor(k / nv), b = k % nv, l = nrm(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); if (!l) continue; const ex = X[b * 3] - X[a * 3], ey = X[b * 3 + 1] - X[a * 3 + 1], ez = X[b * 3 + 2] - X[a * 3 + 2], L = Math.hypot(ex, ey, ez) || 1, px = (ey * N[2] - ez * N[1]) / L, py = (ez * N[0] - ex * N[2]) / L, pz = (ex * N[1] - ey * N[0]) / L, d = -(px * X[a * 3] + py * X[a * 3 + 1] + pz * X[a * 3 + 2]); plane(a, px, py, pz, d, L * L * 2); plane(b, px, py, pz, d, L * L * 2); }   // 開口邊界：不往內縮
    const cost = (a, b) => { const x = X[b * 3], y = X[b * 3 + 1], z = X[b * 3 + 2]; let r = 0, w = 0; for (const v of [a, b]) { const q = v * 11; r += Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9]; w += Q[q + 10]; } return w > 0 ? Math.max(0, r) / w : 0; };
    for (let pass = 0; pass < 24 && n > 8; pass++) {
      const st0 = new Int32Array(nv + 1), adj = new Int32Array(n * 3); for (let i = 0; i < n * 3; i++) st0[T[i] + 1]++; for (let v = 0; v < nv; v++) st0[v + 1] += st0[v]; const fill = st0.slice(); for (let i = 0; i < n * 3; i++) adj[fill[T[i]]++] = i / 3 | 0;
      const E = [], seenE = new Set(); for (let i = 0; i < n * 3; i++) { const a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1], k = ek(a, b); if (seenE.has(k)) continue; seenE.add(k); const c0 = cost(a, b), c1 = cost(b, a), c = Math.min(c0, c1); if (c < e2) E.push([c, c0 <= c1 ? a : b, c0 <= c1 ? b : a]); }
      E.sort((x, y) => x[0] - y[0]); const lock = new Uint8Array(nv); let did = 0;
      for (const [, a, b] of E) { if (lock[a] || lock[b]) continue; let ok = true, shared = 0;
        for (let i = st0[a]; i < st0[a + 1] && ok; i++) { const t = adj[i] * 3, x = T[t], y = T[t + 1], z = T[t + 2]; if (x === b || y === b || z === b) { shared++; continue; } if (!nrm(x, y, z)) continue; const ox = N[0], oy = N[1], oz = N[2]; if (nrm(x === a ? b : x, y === a ? b : y, z === a ? b : z) < 1e-9 || N[0] * ox + N[1] * oy + N[2] * oz < 0.45) ok = false; }   // 不讓面翻過去
        if (!ok || shared > 2) continue;
        for (let i = st0[a]; i < st0[a + 1]; i++) { const t = adj[i] * 3; for (let k = 0; k < 3; k++) { lock[T[t + k]] = 1; if (T[t + k] === a) T[t + k] = b; } } lock[a] = lock[b] = 1; for (let k = 0; k < 11; k++) Q[b * 11 + k] += Q[a * 11 + k]; did++; }
      const U2 = []; for (let t = 0; t < n; t++) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a !== b && b !== c && c !== a) U2.push(a, b, c); } T = U2; n = T.length / 3; yield; if (did < Math.max(2, n * 0.004)) break; }
    // 法線：每個角取同頂點、夾角小於 sharp 的面的面積加權平均（描邊 sharp = −1：全部平均）
    const fn = new Float32Array(n * 3), fa = new Float32Array(n), by = Array.from({ length: nv }, () => null); for (let t = 0; t < n; t++) { fa[t] = nrm(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); fn.set(N, t * 3); for (let k = 0; k < 3; k++) (by[T[t * 3 + k]] ||= []).push(t); }
    const pos = [], nor = [], tri = [], keys = new Map(); for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; let x = 0, y = 0, z = 0; for (const u of by[v]) if (fn[u * 3] * fn[t * 3] + fn[u * 3 + 1] * fn[t * 3 + 1] + fn[u * 3 + 2] * fn[t * 3 + 2] > sharp) { x += fn[u * 3] * fa[u]; y += fn[u * 3 + 1] * fa[u]; z += fn[u * 3 + 2] * fa[u]; } const l = Math.hypot(x, y, z) || 1, key = v * 262144 + (Math.round(x / l * 30) + 31) * 4096 + (Math.round(y / l * 30) + 31) * 64 + Math.round(z / l * 30) + 31; let j = keys.get(key); if (j === undefined) { keys.set(key, j = pos.length / 3); pos.push(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); nor.push(x / l, y / l, z / l); } tri.push(j); }
    p.c = { pos, nor, tri, cell: { length: pos.length / 3 } }; p.keep = new Uint8Array(tri.length / 3).fill(1);
  }
  const _s = new THREE.Vector3();   // 暫存
  function pack(parts) {   // parts：[{ c, id, keep }]，只收 keep 的三角形
    let V = 0, I = 0; for (const p of parts) { const m = p.map = new Int32Array(p.c.cell.length).fill(-1); p.v0 = V; let v = 0; const T = p.c.tri; for (let t = 0; t < T.length / 3; t++) if (p.keep[t]) { I += 3; for (let k = 0; k < 3; k++) { const j = T[t * 3 + k]; if (m[j] < 0) m[j] = v++; } } V += v; }
    const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), id = new Float32Array(V), idx = V > 65535 ? new Uint32Array(I) : new Uint16Array(I); let i0 = 0;
    for (const p of parts) { const m = p.map, C = p.c; for (let j = 0; j < m.length; j++) if (m[j] >= 0) { const v = p.v0 + m[j]; for (let k = 0; k < 3; k++) { pos[v * 3 + k] = C.pos[j * 3 + k]; nor[v * 4 + k] = Math.round(C.nor[j * 3 + k] * 127); } id[v] = p.id; } for (let t = 0; t < C.tri.length / 3; t++) if (p.keep[t]) for (let k = 0; k < 3; k++) idx[i0++] = p.v0 + m[C.tri[t * 3 + k]]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aI', new THREE.BufferAttribute(id, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }
  const NRM = 'mat3 m3 = mat3(a.xyz, b.xyz, c.xyz); vec3 s2 = vec3(dot(vec3(a.x, b.x, c.x), vec3(a.x, b.x, c.x)), dot(vec3(a.y, b.y, c.y), vec3(a.y, b.y, c.y)), dot(vec3(a.z, b.z, c.z), vec3(a.z, b.z, c.z)));';   // 含縮放的零件：法線除以縮放平方
  function surface(toon, side) {
    const m = toon ? new THREE.MeshToonMaterial({ gradientMap, side }) : new THREE.MeshStandardMaterial({ side });
    m.customProgramCacheKey = () => 'drvlight' + toon;
    m.onBeforeCompile = sh => { sh.uniforms.uD = U.uD;
      sh.vertexShader = FETCH + sh.vertexShader.replace('#include <beginnormal_vertex>', `vec4 a = dr(0), b = dr(1), c = dr(2), f = dr(4); ${NRM} vCol = dr(3).rgb; vRM = f.xy; vec3 objectNormal = normalize((normal / max(s2, vec3(1e-12))) * m3);`)
        .replace('#include <begin_vertex>', 'vec4 lp = vec4(position, 1.0); vec3 transformed = vec3(dot(a, lp), dot(b, lp), dot(c, lp)) * step(0.5, f.z);');
      sh.fragmentShader = 'varying vec3 vCol; varying vec2 vRM;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vCol;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;'); };
    return m;
  }
  const hullMat = () => new THREE.ShaderMaterial({ uniforms: { ...outline.uniforms, uD: U.uD }, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,   // 粗細、解析度和原本的描邊共用同一組 uniform
    vertexShader: `${FETCH} uniform float px; uniform vec2 res; void main() { vec4 a = dr(0), b = dr(1), c = dr(2); ${NRM} vec3 n = (normal / max(s2, vec3(1e-12))) * m3; vec4 lp = vec4(position, 1.0);
      vec4 v = modelViewMatrix * vec4(vec3(dot(a, lp), dot(b, lp), dot(c, lp)) * step(0.5, dr(4).w), 1.0), q = projectionMatrix * v, bk = projectionMatrix * vec4(v.xyz * (1.0 + 0.09 / length(v.xyz)), 1.0); vec2 d = normalize((projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy + 1e-6); q.xy += d * px * 2.0 / res * q.w; q.z = bk.z / bk.w * q.w; gl_Position = q; }`   /* 深度往後推約 1.4 cm：面與描邊各自簡化過，薄板上不會互相穿出 */,
    fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }' });

  function* build() {
    const L = list(); if (L.length < 50) return false;
    S = L.map(o => ({ o, h: o.children.find(isHull) || null, sys: o.userData.sys })); data = new Float32Array(S.length * TW * 4); dtex = new THREE.DataTexture(data, TW, S.length, THREE.RGBAFormat, THREE.FloatType); U.uD.value = dtex; sync();
    const surf = [], hull = [], src = { tris: 0, meshes: S.length };
    for (let i = 0; i < S.length; i++) { const { o, h } = S[i]; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const g = o.geometry, bb = g.boundingBox || (g.computeBoundingBox(), g.boundingBox); bb.getSize(_s); const sc = o.matrixWorld.getMaxScaleOnAxis() || 1, d = [_s.x * sc, _s.y * sc, _s.z * sc].sort((p, q) => p - q), thin = /light|grille|nosecowl/.test(o.userData.key || ''), cw = thin ? 0.008 : Math.max(0.01, Math.min(0.03, d[1] * 0.14)), flip = o.matrixWorld.determinant() < 0;
      // 掃掠類零件每幀會改縮放（連桿）：格子依目前大小換算回零件座標
      const c = cluster(g, cw / sc, flip, true); c.near = 0.12 / sc; src.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; surf.push({ c, sc: thin ? sc * 3 : sc, id: i, two: o.material.side === THREE.DoubleSide, keep: new Uint8Array(c.tri.length / 3) });
      if (h) { const e = cluster(h.geometry, cw * 1.5 / sc, flip, false); e.near = 0.12 / sc; src.tris += (h.geometry.index ? h.geometry.index.count : h.geometry.attributes.position.count) / 3; hull.push({ c: e, sc: thin ? sc * 3 : sc, id: i, keep: new Uint8Array(e.tri.length / 3) }); }
      yield; }
    // ---- 看得到的三角形：編號畫進離屏圖，非索引幾何用 gl_VertexID / 3 當編號 ----
    const all = [...surf.map(p => ({ p, side: p.two ? THREE.DoubleSide : THREE.FrontSide }))], R = small ? 1024 : 1536, rt = new THREE.WebGLRenderTarget(R, R, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); tmp.push(rt);
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 5, 120), base = [], ids = []; let off = 1;
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) { const ps = surf.filter(p => (p.two ? THREE.DoubleSide : THREE.FrontSide) === side); let n = 0; for (const p of ps) n += p.c.tri.length; const pos = new Float32Array(n * 3), aI = new Float32Array(n); let v = 0;
      for (const p of ps) { base.push(off + v / 3); ids.push(p); const T = p.c.tri, Q = p.c.pos; for (let t = 0; t < T.length; t++, v++) { const j = T[t] * 3; pos[v * 3] = Q[j]; pos[v * 3 + 1] = Q[j + 1]; pos[v * 3 + 2] = Q[j + 2]; aI[v] = p.id; } yield; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aI', new THREE.BufferAttribute(aI, 1));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uD: U.uD, o0: { value: off } }, side, vertexShader: `${FETCH} uniform int o0; flat out highp uint vT; void main() { vT = uint(o0 + gl_VertexID / 3); vec4 lp = vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(dot(dr(0), lp), dot(dr(1), lp), dot(dr(2), lp)) * step(0.5, dr(4).z), 1.0); }`,
        fragmentShader: 'flat in highp uint vT; void main() { gl_FragColor = vec4(float(vT & 255u), float((vT >> 8) & 255u), float((vT >> 16) & 255u), 255.0) / 255.0; }' })); m.frustumCulled = false; sc.add(m); tmp.push(g, m.material); off += n / 3; }
    const seen = new Uint8Array(off), buf = new Uint8Array(R * R * 4), px = new Uint32Array(buf.buffer), views = []; for (const [el, n, r] of [[-14, 6, 40], [6, 14, 42], [24, 12, 42], [48, 8, 42], [80, 3, 42], [14, 8, 26]]) for (let k = 0; k < n; k++) { const a = (k + (el % 5) * 0.13) / n * Math.PI * 2, e = el * Math.PI / 180; views.push([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r]); }
    for (const [x, y, z] of views) { cam.position.set(x - 6.5, y - 2.5, z); cam.fov = Math.hypot(x, y, z) < 30 ? 52 : 38; cam.updateProjectionMatrix(); cam.lookAt(-6.5, -2.5, 0);
      const t0 = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(sc, cam); let done = false;
      if (budget > 30) { renderer.readRenderTargetPixels(rt, 0, 0, R, R, buf); done = true; } else   // 很慢的裝置：直接讀，不多等一幀
      renderer.readRenderTargetPixelsAsync(rt, 0, 0, R, R, buf).then(() => { done = true; }, () => { renderer.readRenderTargetPixels(rt, 0, 0, R, R, buf); done = true; }); const gl = renderer.getContext(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); renderer.setRenderTarget(t0); renderer.setClearColor(cc, ca);
      while (!done) yield 'wait';
      for (let i = 0; i < px.length; i++) { const t = px[i] & 0xffffff; if (t) seen[t] = 1; if ((i & 0x7ffff) === 0x7ffff) yield; } yield; }
    tmp.forEach(x => x.dispose()); tmp = [];
    // 留下看得到的面＋相鄰一圈（從縫裡偶爾看得到的邊緣）；會動的懸吊、轉向零件整件留；車輪會轉，看得到的零件整件留
    const whole = new Set(['hitch', 'steer', 'pedal']), keepCell = new Map();
    for (let k = 0; k < ids.length; k++) { const p = ids[k], T = p.c.tri, n = T.length / 3, b0 = base[k]; let any = 0; for (let t = 0; t < n; t++) any += seen[b0 + t]; if (!any) continue;
      const all = whole.has(S[p.id].sys) || S[p.id].sys === 'wheel' && any > n * 0.02, near = new Uint8Array(p.c.cells); if (!all) for (let t = 0; t < n; t++) if (seen[b0 + t]) for (let q = 0; q < 3; q++) near[p.c.cell[T[t * 3 + q]]] = 1;
      const mark = all ? null : new Set(); for (let t = 0; t < n; t++) if (all || near[p.c.cell[T[t * 3]]] || near[p.c.cell[T[t * 3 + 1]]] || near[p.c.cell[T[t * 3 + 2]]]) { p.keep[t] = 1; if (mark) for (let q = 0; q < 3; q++) { const j = T[t * 3 + q] * 3; mark.add(hk(p.c.pos[j], p.c.pos[j + 1], p.c.pos[j + 2], p.c.near)); } }
      keepCell.set(p.id, all ? true : mark); yield; }
    // 描邊：只留在上面那些面附近的（同一個粗格子）
    for (const p of hull) { const k = keepCell.get(p.id); if (!k) continue; const T = p.c.tri, Q = p.c.pos; for (let t = 0; t < T.length / 3; t++) { let ok = k === true; for (let q = 0; q < 3 && !ok; q++) { const j = T[t * 3 + q] * 3; ok = near27(k, Q[j], Q[j + 1], Q[j + 2], p.c.near); } p.keep[t] = ok ? 1 : 0; } yield; }
    for (const p of surf) if (p.keep.includes(1)) yield* reduce(p, 0.016 / p.sc, 0.72); for (const p of hull) if (p.keep.includes(1)) yield* reduce(p, 0.024 / p.sc, -2);
    group = new THREE.Group(); group.name = 'drive-light'; const add = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.raycast = () => {}; o.userData.noPick = true; group.add(o); return o; };
    mats = { real: [surface(false, THREE.FrontSide), surface(false, THREE.DoubleSide)], sys: [surface(true, THREE.FrontSide), surface(true, THREE.DoubleSide)] };
    const g1 = pack(surf.filter(p => !p.two)); yield; const g2 = pack(surf.filter(p => p.two)); yield; const g3 = pack(hull); yield;
    const m1 = add(g1, mats.real[0]); m1.renderOrder = -2; m1.onBeforeRender = sync; H = [m1, add(g2, mats.real[1])]; add(g3, hullMat());
    st.stats = { parts: src.meshes, kept: keepCell.size, before: src.tris, surface: (g1.index.count + g2.index.count) / 3, outline: g3.index.count / 3 };
    return true;
  }
  const hk = (x, y, z, c) => Math.floor(x / c) * 73856093 ^ Math.floor(y / c) * 19349663 ^ Math.floor(z / c) * 83492791;
  const near27 = (k, x, y, z, c) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) if (k.has(hk(x + a * c, y + b * c, z + d * c, c))) return true; return false; };

  const free = () => { tmp.forEach(x => x.dispose()); tmp = []; if (group) { group.removeFromParent(); group.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); }); group = null; } if (mats) for (const l of Object.values(mats)) l.forEach(m => m.dispose()); if (dtex) dtex.dispose(); S = []; mats = null; dtex = null; st.state = 'none'; };
  const swap = on => { if (st.on === on) return; st.on = on; for (const { o, h } of S) { o.layers.set(on ? HIDE : 0); if (h) h.layers.set(on ? HIDE : 0); } if (on) veh.add(group); else if (group) group.removeFromParent(); };
  // 每幀呼叫：want = 現在可以用輕量版；ms = 這一幀可以花的時間；回傳 true = 正在準備
  st.tick = (want, look, ms = 5) => {
    if (!want) { swap(false); if (st.state === 'building' && !gen) st.state = 'none'; return false; }
    if (st.state === 'ready') { if (!st.on) { if (stale()) { free(); return true; } sync(); swap(true); } const m = mats[look] || mats.real; H[0].material = m[0]; H[1].material = m[1]; return false; }
    if (st.state === 'failed') return false;
    if (st.state === 'none') { gen = build(); st.state = 'building'; }
    budget = ms; const t0 = performance.now(); try { for (;;) { const r = gen.next(); if (r.done) { gen = null; st.state = r.value ? 'ready' : 'failed'; break; } if (r.value === 'wait' || performance.now() - t0 > ms) break; } } catch (e) { console.warn('駕駛模式輕量版建立失敗，改用完整模型', e); gen = null; free(); st.state = 'failed'; }
    return st.state === 'building';
  };
  st.reset = () => { swap(false); gen = null; free(); };
  return st;
}
