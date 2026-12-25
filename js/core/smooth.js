// 原理圖鑑｜順暢度（全站共用，在 three.js 之前載入；各頁不必寫任何程式）
// 接在每個 WebGLRenderer 的 render 外面，做四件事：
// 1. 看不清楚就不畫：投影半徑小於 0.6 px 的零件、小於 4 px 的描邊，這一幀跳過（用 layers，不動 visible，和各頁的顯示邏輯互不影響）。
// 2. 遠看用簡化網格：面數多的網格在閒置時算出兩級簡化版（meshoptimizer），誤差換算到螢幕不到半個像素才換上；
//    只在畫的那一刻替換 mesh.geometry，畫完立刻換回，點選、剖切、合併等程式看到的都是原來的幾何。
// 3. 同一種材質的描邊合成一次畫：每個零件的位置放在一張小貼圖裡。曳引機頁的繪圖次數因此少一半。
// 4. 解析度跟著速度走：連續動畫太慢就先降像素比，順了再升；畫面停下來 0.2 秒後用原本的解析度補畫一張。
//    降了也沒有變快（瓶頸不在像素、或系統鎖 30 fps）就恢復原本的解析度。
// 開關：網址加 ?smooth=0 全部關掉（比較用）；mesh.userData.noLod = true 不簡化；canvas.dataset.ownDpr 該頁自己管解析度。
(() => {
  if (/[?&]smooth=0/.test(location.search)) return;
  const HOOK = window.__THREE_DEVTOOLS__ ||= new EventTarget();
  const SOLID = 0.6, LINE = 5, GROUP = 30, ERR = [0.8, 1.0], MIN_TRI = 500;
  const auto = !navigator.webdriver || /[?&]smooth=dpr/.test(location.search);
  const S = window.SMOOTH = { on: true, list: [], lods: 0, saved: 0 };
  const lod = new WeakMap(), queue = [], queued = new WeakSet(); let T3 = null, FR = null, FM = null, SP = null; const SRC = document.currentScript.src;
  const isLine = m => m.material && m.material.isShaderMaterial && m.material.side === 1 && !!m.material.uniforms.px;

  // ---------- 簡化網格（smooth-lod.js，在 Worker 裡算；Worker 被擋就在閒置時一次算一個） ----------
  const V = '?v=1410', idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 60)), wait = new Map(); let calc = null, seq = 0, open = 0;
  const here = () => import('./smooth-lod.js' + V).then(async m => { await m.ready; calc = j => idle(() => { let r = []; try { r = m.levels(j); } catch (e) {} got(j.id, r); }); });
  function boot() {
    if (S.boot) return; S.boot = Promise.all([import('three').then(m => { T3 = m; }), new Promise((ok, bad) => { let w; try { w = new Worker(new URL('./smooth-lod.js' + V, SRC), { type: 'module' }); } catch (e) { return bad(e); }
      const t = setTimeout(() => bad(new Error('timeout')), 8000); w.onerror = e => { clearTimeout(t); bad(e); };
      w.onmessage = e => { clearTimeout(t); if (!e.data.ok) return bad(new Error('wasm')); w.onmessage = ({ data }) => got(data.id, data.r); S.worker = true; calc = j => w.postMessage(j, [j.a.buffer, ...(j.na ? [j.na.buffer] : []), ...(j.src ? [j.src.buffer] : [])]); ok(); }; }).catch(here)]).then(pump, () => { S.dead = true; queue.length = 0; });
  }
  function want(g, line, tri) { if (queued.has(g) || S.dead) return; queued.add(g); const p = g.attributes.position; if (p.isInterleavedBufferAttribute || !(p.array instanceof Float32Array) || p.itemSize !== 3) return lod.set(g, []); queue.push([g, line, tri]); boot(); if (calc) pump(); }
  function pump() { if (!T3 || !calc) return; queue.sort((a, b) => b[2] - a[2]); while (queue.length && open < 16) { const [g, line] = queue.shift(), p = g.attributes.position, n = g.attributes.normal, na = line || !n || n.itemSize !== 3 ? null : new Float32Array(p.count * 3); if (na) for (let i = 0; i < p.count; i++) { na[3 * i] = n.getX(i); na[3 * i + 1] = n.getY(i); na[3 * i + 2] = n.getZ(i); }
      const id = ++seq; open++; wait.set(id, g); calc({ id, a: p.array.slice(0, p.count * 3), na, src: g.index ? Uint32Array.from(g.index.array) : null, line }); } }
  function got(id, r) { const g = wait.get(id), p = g.attributes.position; wait.delete(id); open--; const out = r.map(({ ix, e }) => { const h = new T3.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new T3.BufferAttribute(ix, 1)); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; h.userData = g.userData; S.lods++; return { h, e, n: ix.length / 3 }; });
    lod.set(g, out); if (out.length) g.addEventListener('dispose', () => { out.forEach(o => o.h.dispose()); lod.delete(g); queued.delete(g); });
    if (queue.length) pump(); else if (!open) S.done = true; }

  // ---------- 描邊合批：一個場景裡同材質的描邊 ≥ 30 個才做；幾何固定、沒有剖切面的才放進來 ----------
  const chainOn = m => { for (let q = m; q; q = q.parent) if (!q.visible) return false; return true; };
  // 合批網格借用 three 的 BatchedMesh 繪圖路徑（WEBGL_multi_draw；沒有這個擴充時 three 會自己逐段畫）：只送出這一幀看得到的零件，各自選簡化級數
  function makeBatch(mat, ms) {
    let nv = 0, ni = 0;
    const src = ms.map(m => { const g = m.geometry, p = g.attributes.position, L = [{ ix: g.index, c: g.index ? g.index.count : p.count, e: 0 }, ...(lod.get(g) || []).map(o => ({ ix: o.h.index, c: o.h.index.count, e: o.e }))]; for (const l of L) ni += l.c; nv += p.count; return { p, n: g.attributes.normal, L, neg: m.matrixWorld.determinant() < 0 }; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Float32Array(nv), X = new Uint32Array(ni), R = []; let v0 = 0, i0 = 0;
    src.forEach((s, k) => { for (let v = 0; v < s.p.count; v++) { const o = (v0 + v) * 3; P[o] = s.p.getX(v); P[o + 1] = s.p.getY(v); P[o + 2] = s.p.getZ(v); N[o] = s.n.getX(v); N[o + 1] = s.n.getY(v); N[o + 2] = s.n.getZ(v); I[v0 + v] = k; }
      R.push(s.L.map(l => { const r = { s: i0 * 4, c: l.c, e: l.e }; for (let i = 0; i + 2 < l.c; i += 3) for (let j = 0; j < 3; j++) { const q = i + (s.neg && j ? 3 - j : j); X[i0 + i + j] = v0 + (l.ix ? l.ix.getX(q) : q); } i0 += l.c; return r; })); v0 += s.p.count; });
    const A = T3.BufferAttribute, g = new T3.BufferGeometry(); g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('bI', new A(I, 1)); g.setIndex(new A(X, 1));
    const W = 128, H = Math.ceil(ms.length * 4 / W), data = new Float32Array(W * H * 4), tex = new T3.DataTexture(data, W, H, T3.RGBAFormat, T3.FloatType); tex.needsUpdate = true;
    const M = mat.clone(); M.uniforms = Object.assign({}, mat.uniforms, { bT: { value: tex } });
    M.vertexShader = 'attribute float bI; uniform highp sampler2D bT;\nmat4 bM() { int i = int(bI + 0.5) * 4; ivec2 p = ivec2(i % 128, i / 128); return mat4(texelFetch(bT, p, 0), texelFetch(bT, p + ivec2(1, 0), 0), texelFetch(bT, p + ivec2(2, 0), 0), texelFetch(bT, p + ivec2(3, 0), 0)); }\n' + mat.vertexShader.replace(/\bmodelViewMatrix\b/g, '(viewMatrix * bM())').replace(/\bnormalMatrix\b/g, 'mat3(viewMatrix * bM())');
    const mesh = new T3.Mesh(g, M); Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, raycast: () => {}, renderOrder: ms[0].renderOrder, isBatchedMesh: true, _multiDrawStarts: new Int32Array(ms.length), _multiDrawCounts: new Int32Array(ms.length), _multiDrawCount: 0, _multiDrawInstances: null, _matricesTexture: tex, _indirectTexture: tex, _colorsTexture: null }); mesh.userData.noLod = true;
    const at = new Map(ms.map((m, i) => [m, i])), geos = ms.map(m => m.geometry); S.batches = (S.batches || 0) + 1;
    return { mat, mesh, n: ms.length, begin() { this.dirty = false; mesh._multiDrawCount = 0; }, has(m) { const i = at.get(m); return i !== undefined && geos[i] === m.geometry ? i : -1; },
      put(i, e, u) { const o = i * 16; for (let j = 0; j < 16; j++) { const f = Math.fround(e[j]); if (data[o + j] !== f) { data[o + j] = f; this.dirty = true; } }
        const r = R[i]; let l = r.length - 1; while (l > 0 && r[l].e * u >= ERR[1]) l--; const c = mesh._multiDrawCount++; mesh._multiDrawStarts[c] = r[l].s; mesh._multiDrawCounts[c] = r[l].c; },
      end() { if (this.dirty) tex.needsUpdate = true; return mesh._multiDrawCount > 0; }, drop() { g.dispose(); M.dispose(); tex.dispose(); } };
  }

  // 首頁的小模型：頁面捲動時先不畫，跟不上時隔一張畫一次（沒有畫的那一幀瀏覽器會留著上一張）
  let scrolled = 0; addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true, capture: true });
  const HERO = new Set(['ccanvas', 'dcanvas', 'ecanvas']);

  HOOK.addEventListener('observe', ev => {
    const r = ev.detail; if (!r || !r.isWebGLRenderer || r.__smooth) return; r.__smooth = true;
    const raw = r.render.bind(r), rawPR = r.setPixelRatio.bind(r), canvas = r.domElement, cache = new WeakMap();
    let base = r.getPixelRatio(), cur = base, last = null, lastT = 0, timer = 0, multi = false, ema = 0, cnt = 0, before = 0, tries = 0, bad = 0, giveUp = false, failed = 0, inside = false, resume = 0, heroSlow = false, heroEma = 16;   // resume：補畫之後又動起來，第二張開始回到剛才的像素比
    r.setPixelRatio = v => { base = cur = v; rawPR(v); };
    const setPR = v => { if (Math.abs(v - cur) < 0.01) return; cur = v; rawPR(v); };

    function collect(scene) { const t = performance.now(); let c = cache.get(scene); if (c && t - c.t < 600) return c.l; const l = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.geometry && o.geometry.attributes.position && o.frustumCulled !== false) l.push(o); }); const old = c; cache.set(scene, c = { t, l, b: old ? old.b : [], n: old && old.l.length === l.length ? old.n + 1 : 0 });
      // 零件數穩定、簡化版也算完了，才合批；之後零件增減或換了幾何，就重做（最多每 3 秒一次）
      if (T3 && !queue.length && !open && c.n > 1 && (!old.bt || t - old.bt > 3000)) { const by = new Map(); for (const m of l) if (isLine(m) && !m.material.clippingPlanes && !m.geometry.groups.length && m.geometry.attributes.normal && m.geometry.drawRange.count === Infinity && m.geometry.attributes.position.version < 3) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); }
        for (const [mat, ms] of by) { if (ms.length < GROUP) continue; const b = c.b.find(b => b.mat === mat); if (b) { let miss = 0; for (const m of ms) if (b.has(m) < 0) miss++; if (miss < Math.max(12, ms.length * 0.1)) continue; b.drop(); c.b.splice(c.b.indexOf(b), 1); } c.b.push(makeBatch(mat, ms)); c.bt = t; break; }
        if (!c.bt) c.bt = t; } else if (old) c.bt = old.bt;
      return l; }
    function draw(scene, camera) {
      if (!S.on || !scene.isScene || r.getRenderTarget()) return raw(scene, camera);
      const l = collect(scene); if (l.length < 12) return raw(scene, camera); if (l.length > 60) boot();
      if (camera.parent === null) camera.updateMatrixWorld();
      const h = canvas.height || 600, C = camera.matrixWorld.elements, cx = C[12], cy = C[13], cz = C[14], persp = camera.isPerspectiveCamera, k = persp ? h / 2 * camera.projectionMatrix.elements[5] : h / 2 * Math.abs(camera.projectionMatrix.elements[5]);
      const hid = [], sw = [], B = (cache.get(scene) || {}).b || []; for (const b of B) b.begin(); let auto0 = scene.matrixWorldAutoUpdate; if (B.length) { scene.updateMatrixWorld(); FR ||= new T3.Frustum(); FM ||= new T3.Matrix4(); SP ||= new T3.Sphere(); FR.setFromProjectionMatrix(FM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
      const seen = m => FR.intersectsSphere(SP.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld));
      for (const m of l) {
        if (!m.visible || m.layers.mask !== 1) continue; const g = m.geometry, line = isLine(m); let s = g.boundingSphere; if (!s) { g.computeBoundingSphere(); s = g.boundingSphere; if (!s) continue; }
        const e = m.matrixWorld.elements, c = s.center, x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - cx, y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - cy, z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - cz;
        const sc = Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])), rad = s.radius * sc; if (!(rad > 0)) continue;
        const d = persp ? Math.max(Math.sqrt(x * x + y * y + z * z) - rad, 1e-3) : 1, u = k / d;   // u：這個距離下每單位長度的像素數（取最近的點，保守）
        if (rad * u < (line ? LINE : SOLID)) { hid.push(m); m.layers.mask = 0; continue; }
        if (line && B.length) { let put = false; for (const b of B) if (b.mat === m.material) { const i = b.has(m); if (i >= 0) { put = true; if (chainOn(m) && m.material.visible && seen(m)) b.put(i, e, sc * u); } break; } if (put) { hid.push(m); m.layers.mask = 0; continue; } }
        const tri = (g.index ? g.index.count : g.attributes.position.count) / 3; if (tri < MIN_TRI || g.groups.length || Array.isArray(m.material) || g.userData.noLod || m.userData.noLod || g.drawRange.count !== Infinity || g.morphAttributes.position) continue;
        const L = lod.get(g); if (!L) { if (g.attributes.position.version < 3) want(g, line, tri); continue; }
        for (let i = L.length - 1; i >= 0; i--) if (L[i].e * sc * u < ERR[line ? 1 : 0]) { sw.push(m, g); m.geometry = L[i].h; break; }
      }
      const add = B.filter(b => b.end()); for (const b of add) { b.mesh.parent = scene; scene.children.push(b.mesh); } if (B.length) scene.matrixWorldAutoUpdate = false;
      try { return raw(scene, camera); } finally { scene.matrixWorldAutoUpdate = auto0; if (add.length) { scene.children.length -= add.length; for (const b of add) b.mesh.parent = null; } for (const m of hid) m.layers.mask = 1; for (let i = 0; i < sw.length; i += 2) sw[i].geometry = sw[i + 1]; r.__sm = { hid: hid.length, sw: sw.length / 2, batch: B.map(b => b.n).join('+'), all: l.length, pr: cur }; }
    }
    function pace(t) {
      const dt = t - lastT; if (!auto || heroSlow || giveUp || multi || canvas.dataset.ownDpr || dt > 250 || dt < 2) return;
      ema = ema ? ema * 0.93 + dt * 0.07 : dt; if (++cnt < 30) return;
      const low = Math.max(0.85, base * 0.5);
      if (before) { if (ema > before * 0.9) { if (++bad >= 2) { giveUp = true; setPR(base); return; } } else bad = 0; before = 0; }   // 上次降了之後有沒有變快
      if (ema > 24 && cur > low + 0.01) { before = ema; failed = t; setPR(Math.max(low, cur * 0.82)); cnt = 0; ema = 0; }
      else if (ema < 17.5 && cur < base - 0.01 && t - failed > 15000 && cnt > 90) { failed = t; setPR(Math.min(base, cur / 0.82)); cnt = 0; ema = 0; }
    }
    function settle() { timer = 0; const t = performance.now(); if (t - lastT < 180) { timer = setTimeout(settle, 200); return; }
      if (!last || multi || !canvas.isConnected || !canvas.clientWidth || canvas.dataset.glParked || r.getContext().isContextLost() || cur >= base - 0.01) return;
      const keep = cur; inside = true; setPR(base); try { draw(last[0], last[1]); } finally { inside = false; } resume = keep; }
    r.render = (scene, camera) => {
      if (r.getRenderTarget() || inside) return draw(scene, camera);
      const t = performance.now(), hero = HERO.has(canvas.id);
      if (hero && last && auto) { if (t - scrolled < 140) return; if (heroSlow && t - lastT < 30) return; const gap = t - lastT; if (gap < 200) heroEma = heroEma * 0.95 + gap * 0.05; if (heroEma > 21 && !heroSlow) heroSlow = true; }
      if (last && t - lastT < 3 && last[0] !== scene) multi = true;
      if (resume && t - lastT < 120) { setPR(resume); resume = 0; }
      pace(t); lastT = t; last = [scene, camera]; draw(scene, camera); if (cur < base - 0.01 && !timer) timer = setTimeout(settle, 220);
    };
    S.list.push({ r, canvas, poke: () => { if (window.__machDirty) window.__machDirty(); }, get stat() { return r.__sm; } });
  });
})();
