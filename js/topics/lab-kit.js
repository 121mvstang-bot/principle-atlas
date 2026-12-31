// 原理圖鑑｜元件頁、理論頁的共用骨架（第 2、3 層新頁面都用這個；用法見 docs/NEW_PAGE.md，範例 js/topics/torque-lab.js）
// createLab({ view, canvas, info, eyebrow, title, concept, steps, enter, tick, shot, src }) 負責：
//   渲染器、四面均勻打光、toon 材質＋描邊、鏡頭移動與縮放上限、只在有變化時重畫
//   說明欄：小步列（.stepper）、上一步／下一步、「進階」框、來源、「出現在」；連結跳轉（LINK.take）
//   3D 直接拖曳：lab.drag(物件, { start, move, end })，move 收到拖曳平面上的座標
//   標籤：lab.label(文字, 物件或座標, class)
//   剖切：lab.mesh(…, { cut: true })，切掉的範圍由 lab.setCut([平面…]) 決定，切面自動補成淺紅色
// firstVisit(view, init)：第一次進到這一頁才執行 init（建立 WebGL、模型），沒看過的頁不占繪圖資源
// plot(canvas, {…})：說明欄的折線圖
import { createGlow } from './grab.js?v=1490';
import { bindParts, did } from './explain.js?v=1490';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1490';
import { studioEnv, studioLights, lookMat, sectionMat } from './lab-look.js?v=1490';
import { guardLoop } from './loop-guard.js?v=1490';

export const fmt = (x, d = 0) => (+x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
// 說明欄常用片段
export const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
export const box = inner => `<div class="tr-ctl-lab lab-box">${inner}</div>`;
export const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
export const seg = (id, label, opts) => `<div class="lab-seg"><span>${label}</span><div class="seg" id="${id}" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></div>`;
export const gloss = rows => `<table class="gloss lab-gloss">${rows.map(([s, d]) => `<tr><th>${s}</th><td>${d}</td></tr>`).join('')}</table>`;
export const term = (id, t) => `<span class="term" data-hl="${id}" title="對應的控制">${t}</span>`;   // 內文提到可調的量：點了讓控制項亮一下

export const prob = t => `<p class="lab-open">${t}</p>`;   // 每一小步的開頭：從讀者看得到的情況講起，不加標籤
export { onFirstVisit as firstVisit } from '../core/first-visit.js?v=1490';
const C2D = { ink: '#17202b', muted: '#5b6573', line: '#e1e4e9' };
// plot(canvas, { x: [最小, 最大], y: […], xt, yt: 刻度, xl, yl: 軸名, area: [[x0, x1, 顏色, 文字]], s: [{ p: [[x, y]…], c: 顏色, w, dash, fill 填滿多邊形的顏色（可以沒有 c） }], dots: [[x, y, 顏色]], v: 目前 x })
export function plot(cv, { x, y, xt = [], yt = [], xl = '', yl = '', area = [], s = [], dots = [], v = null }) {
  if (!cv || !cv.clientWidth) return; const r = Math.min(devicePixelRatio, 2), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  const g = cv.getContext('2d'), cs = getComputedStyle(document.documentElement), col = k => cs.getPropertyValue('--' + k).trim() || C2D[k]; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.font = '11px "IBM Plex Mono", "Noto Sans TC", monospace';
  const L = 46, T = 24, w = W - L - 14, h = H - T - 24, X = a => L + (a - x[0]) / (x[1] - x[0]) * w, Y = a => T + h - (a - y[0]) / (y[1] - y[0]) * h;
  for (const [a, b, c] of area) { g.fillStyle = c; g.fillRect(X(a), T, X(b) - X(a), h); }
  g.strokeStyle = col('line'); g.lineWidth = 1; g.fillStyle = col('muted');
  g.textAlign = 'right'; for (const t of yt) { g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(L + w, Y(t)); g.stroke(); g.fillText(fmt(t), L - 6, Y(t) + 4); }
  g.textAlign = 'center'; for (const t of xt) g.fillText(String(t), X(t), H - 8);
  g.textAlign = 'left'; g.fillText(yl, 4, 12); g.textAlign = 'right'; g.fillText(xl, W - 4, 12);
  g.textAlign = 'center'; for (const [a, b, , t] of area) if (t) g.fillText(t, X((a + b) / 2), T + 12);
  g.save(); g.beginPath(); g.rect(L, T - 3, w + 4, h + 6); g.clip(); g.lineJoin = 'round';
  for (const k of s) { if (k.fill) { g.fillStyle = k.fill; g.beginPath(); k.p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](X(a), Y(b))); g.closePath(); g.fill(); if (!k.c) continue; } g.strokeStyle = k.c; g.lineWidth = k.w || 2.2; g.setLineDash(k.dash || []); g.beginPath(); k.p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](X(a), Y(b))); g.stroke(); } g.setLineDash([]);
  if (v !== null) { g.strokeStyle = col('ink'); g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(v), T); g.lineTo(X(v), T + h); g.stroke(); g.setLineDash([]); } g.restore();
  for (const [a, b, c] of dots) { g.fillStyle = c; g.beginPath(); g.arc(X(a), Y(b), 4.5, 0, 7); g.fill(); g.strokeStyle = col('bg'); g.lineWidth = 1.5; g.stroke(); }
}

export function createLab(o) {
  const canvas = document.getElementById(o.canvas), info = document.getElementById(o.info), stage = canvas.parentElement;
  const active = () => document.body.dataset.view === o.view, q = id => info.querySelector('#' + id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { info.innerHTML = '<div class="step-body"><p>這個瀏覽器無法顯示 3D 畫面。</p></div>'; throw e; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); studioEnv(renderer, scene); const lights = studioLights(scene);
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 400), controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.minDistance = 4; controls.maxDistance = 200; limitZoom(controls, canvas);

  // ---------- 材質（lab-look.js）＋細描邊 ----------
  const outline = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color('#27313d') }, px: { value: 0.8 }, res: { value: new THREE.Vector2(1, 1) } }, side: THREE.BackSide,
    vertexShader: `uniform float px; uniform vec2 res; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
      c.xy += normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-6) * px * 2.0 / res * c.w; gl_Position = c; }`,
    fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }' });
  // 剖切：同一組平面共用；正面照常畫，背面用淺紅色平塗，看起來就是實心切面
  const cutP = [], clip = { clippingPlanes: cutP, clipIntersection: true }, cutFace = sectionMat(clip);
  const outlineCut = new THREE.ShaderMaterial({ uniforms: outline.uniforms, side: THREE.BackSide, clipping: true, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6, ...clip,
    vertexShader: '#include <clipping_planes_pars_vertex>\n' + outline.vertexShader.replace('vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);', 'vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec4 c = projectionMatrix * mvPosition;\n#if NUM_CLIPPING_PLANES > 0\nvClipPosition = -mvPosition.xyz;\n#endif\n'),
    fragmentShader: `uniform vec3 color;\n#include <clipping_planes_pars_fragment>\nvoid main() {\n#include <clipping_planes_fragment>\ngl_FragColor = vec4(color, 1.0); }` });
  const cutMats = {}, matCut = c => cutMats[c] || (cutMats[c] = lookMat(c, { clipShadows: true, ...clip }));
  const cutX = [], cutExtra = m => { m.clippingPlanes = cutP; m.clipIntersection = true; cutX.push(m); };   // clone 出來的剖切材質要登記
  const setCut = p => { cutP.length = 0; cutP.push(...p); for (const m of [cutFace, outlineCut, ...Object.values(cutMats), ...cutX]) m.needsUpdate = true; };
  const mats = {}, mat = (color, op = 1) => mats[color + op] || (mats[color + op] = lookMat(color, { transparent: op < 1, opacity: op, depthWrite: op === 1, side: op < 1 ? THREE.DoubleSide : THREE.FrontSide }));
  // 描邊要用平滑法線：同一位置的頂點合併後重算（userData.flatFront：拉伸件的正面不進描邊，避免端蓋三角化的細縫變成黑線；part-geo 的零件用 skip 屬性標記）
  function hull(g) { const skip = g.userData.flatFront, sk = g.attributes.skip, nz = g.attributes.normal, p = g.attributes.position, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.count, map = new Map(), id = [], out = [];
    for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3); let j = map.get(k); if (j === undefined) { j = out.length / 3; map.set(k, j); out.push(p.getX(i), p.getY(i), p.getZ(i)); } id[i] = j; }
    const t = []; for (let i = 0; i < n; i += 3) { if (sk && sk.getX(ix ? ix[i] : i)) continue; const a = id[ix ? ix[i] : i], b = id[ix ? ix[i + 1] : i + 1], c = id[ix ? ix[i + 2] : i + 2]; if (a === b || b === c || a === c || (skip && nz.getZ(ix ? ix[i] : i) > 0.99)) continue; const P = j => new THREE.Vector3(out[3 * j], out[3 * j + 1], out[3 * j + 2]), A = P(a), B = P(b).sub(A), Q = P(c).sub(A), e = Math.max(B.length(), Q.length(), B.distanceTo(Q)); if (B.cross(Q).length() / e > 2e-3) t.push(a, b, c); }   // 極細的三角形會翻面成黑線，略過
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); h.setIndex(t); h.computeVertexNormals(); return h; }
  // mesh(幾何, 顏色, { op 不透明度, line 描邊, parent, hull 現成的描邊幾何 })
  function mesh(g, color, { op = 1, line = op === 1, parent = scene, hull: hg, cut = false } = {}) { const m = new THREE.Mesh(g, cut ? matCut(color) : mat(color, op)); m.castShadow = op === 1; m.receiveShadow = op === 1; if (cut) { const b = new THREE.Mesh(g, cutFace); b.raycast = () => {}; m.add(b); } if (line) { const l = new THREE.Mesh(hg || hull(g), cut ? outlineCut : outline); l.raycast = () => {}; l.userData.line = true; m.add(l); } parent.add(m); return m; }
  const swap = (m, g) => { m.geometry.dispose(); m.geometry = g; const l = m.children.find(c => c.userData.line); if (l) { l.geometry.dispose(); l.geometry = hull(g); } };   // 換幾何（齒數改變時）

  // ---------- 標籤 ----------
  const lay = document.createElement('div'); lay.className = 'stage-labels'; stage.appendChild(lay);
  const labels = new Set(), v3 = new THREE.Vector3();
  function label(text, at, cls = '') { const el = document.createElement('div'); el.className = 'slab lab-l ' + cls; el.innerHTML = text; lay.appendChild(el);
    const L = { el, at, on: true, set(t) { if (el.innerHTML !== t) el.innerHTML = t; }, remove() { el.remove(); labels.delete(L); } }; labels.add(L); return L; }
  const shown = x => { for (; x; x = x.parent) if (!x.visible) return false; return true; };
  function drawLabels() { const w = stage.clientWidth, h = stage.clientHeight, els = [];
    for (const L of labels) { let on = L.on; if (on) { if (L.at.isObject3D) { on = shown(L.at); L.at.getWorldPosition(v3); } else v3.copy(L.at); v3.project(camera); on = on && v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1; }
      L.el.style.display = on ? '' : 'none'; if (on) { L.el.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v3.y) / 2 * h).toFixed(1)}px)`; els.push(L.el); } }
    if (window.fixLabels) window.fixLabels(els, w, h); }

  // ---------- 直接拖曳 3D 物件 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), drags = new Map(), plane = new THREE.Plane(), hitV = new THREE.Vector3(); let cur = null;
  const glow = createGlow(() => dirty()); let hot = null, hintT = -1;   // 滑過發光；換步後可以抓的零件閃兩下
  const live = () => [...drags].filter(([o, h]) => shown(o) && (!h.on || h.on())), light = (o, d) => { const k = o ? d.glow || o : null; if (hot === k && hintT < 0) return; hot = k; hintT = -1; glow.level(0.27); glow.set(k ? [].concat(k) : null); };
  function hint(dt) { if (hintT < 0) return; if (cur || hot) { hintT = -1; return; } const t0 = hintT; hintT += dt; if (t0 < 0.9 && hintT >= 0.9) glow.set(live().map(([o, h]) => h.glow || o).flat()); if (hintT > 0.9) { const u = (hintT - 0.9) / 1.1; glow.level(0.36 * Math.sin(Math.PI * (u % 1)) ** 2); if (u >= 2) { hintT = -1; glow.set(null); } } dirty(); }
  const aim = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera); };
  const hitAt = (x, y) => { aim({ clientX: x, clientY: y }); const L = new Map(live()); for (const h of ray.intersectObjects([...L.keys()], true)) if (!h.object.userData.line) for (let q = h.object; q; q = q.parent) if (L.has(q)) return { d: L.get(q), p: h.point, obj: q }; return null; };
  // 手指比較粗：正中間沒按到，再找旁邊 14、26 px 的一圈
  const pick = e => { let h = hitAt(e.clientX, e.clientY); if (!h && e.pointerType === 'touch') for (const r of [14, 26]) for (let i = 0; i < 6 && !h; i++) h = hitAt(e.clientX + Math.cos(i * 1.047) * r, e.clientY + Math.sin(i * 1.047) * r); return h; };
  const at = e => { aim(e); return ray.ray.intersectPlane(plane, hitV) ? hitV.clone() : null; };
  canvas.addEventListener('pointerdown', e => { if (e.button) return; const h = pick(e); if (!h) return; cur = h.d; controls.enabled = false; canvas.setPointerCapture(e.pointerId);
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), h.p); light(h.obj, h.d); if (cur.start) cur.start(h.p.clone(), h.obj); canvas.style.cursor = 'grabbing'; e.stopImmediatePropagation(); dirty(); }, true);
  canvas.addEventListener('pointermove', e => { if (cur) { const p = at(e); if (p) cur.move(p); dirty(); return; } if (e.buttons || e.pointerType === 'touch') return; const h = pick(e); if (h || hintT < 0) light(h && h.obj, h && h.d); canvas.style.cursor = h ? h.d.cursor || 'grab' : ''; });
  canvas.addEventListener('pointerleave', () => { if (!cur && hintT < 0) light(null); });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { if (!cur) return; if (cur.end) cur.end(); cur = null; light(null); controls.enabled = true; canvas.style.cursor = ''; dirty(); });

  // ---------- 鏡頭 ----------
  // o.shot(步驟) → { c: 中心, w, h: 要看到的寬高, dir: 方向 }
  // o.padR()：右邊被面板蓋住的寬度（px）。畫面往左讓開，取景也照剩下的寬度算
  let tw = null, userCam = false; const padR = () => o.padR ? Math.min(o.padR(), stage.clientWidth * 0.4) : 0;
  controls.addEventListener('start', () => { userCam = true; });
  function frame(instant) { const s = o.shot(lab.step, lab); lights.fit(s.c, Math.max(s.w, s.h) * 0.75); const dir = new THREE.Vector3(...(s.dir || [0.25, 0.2, 1])).normalize(), t = Math.tan(camera.fov * Math.PI / 360), pad = padR(), asp = (camera.aspect || 1) * (1 - pad / (stage.clientWidth || 1));
    const d = Math.max(s.h / 2 / t, s.w / 2 / t / asp) * 1.17, p1 = new THREE.Vector3(...s.c); p1.y += d * t * (stage.clientWidth < 620 ? -0.06 : 0.1);   // 上方留給標題，手機改留給下方工具列
    const p = p1.clone().addScaledVector(dir, d); userCam = false;
    if (instant || reduce) { camera.position.copy(p); controls.target.copy(p1); tw = null; } else tw = { k: 0, a: camera.position.clone(), b: p, c: controls.target.clone(), d: p1 }; dirty(); }

  // ---------- 說明欄 ----------
  const hasSrc = s => s.src || o.src;
  function render() { const k = lab.step, S = o.steps[k], n = o.steps.length;
    info.innerHTML = `<div class="ph"><div class="eyebrow">${o.eyebrow}</div><h2>${o.title}</h2>
      <div class="stepper lab-steps" style="--n:${o.steps.length}" role="tablist" aria-label="小步">${o.steps.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === k}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
      <div class="step-body"><div class="step-k">${k + 1}／${n}</div><h3>${S.t}</h3>${S.prob ? prob(S.prob) : ''}${S.html()}
        ${S.adv ? window.ADV.box(S.adv.html(), S.adv.has) : ''}
        ${hasSrc(S) ? `<details class="more more-src"><summary>來源</summary><div class="more-in"><ul class="refs">${(S.src || o.src).map(x => `<li>${x}</li>`).join('')}</ul></div></details>` : ''}
        ${o.concept ? window.LINK.usedIn(o.concept) : ''}</div>
      <div class="step-nav"><button type="button" class="tool-btn" data-s="${k - 1}" ${k ? '' : 'disabled'}>← 上一步</button><button type="button" class="tool-btn primary" data-s="${k + 1}" ${k < n - 1 ? '' : 'disabled'}>${k < n - 1 ? '下一步：' + o.steps[k + 1].s + ' →' : '最後一步'}</button></div>`;
    
    if (window.PANEL) window.PANEL.dress(info, { layer: window.TOPIC_REG.VIEWS[o.view].layer, concept: o.concept, here: o.title, steps: o.steps.map(s => s.t), k, go, ...(o.panel ? o.panel(k, go) : {}) });   // o.panel：分章的頁面（cross-lab.js）自己給節號、跨章的上下步
    info.scrollTop = 0; if (window.MSHEET) window.MSHEET.shown(); }
  info.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b && !b.disabled) { go(+b.dataset.s); return; }
    const t = e.target.closest('[data-hl]'), c = t && q(t.dataset.hl); if (c) { const w = c.closest('.ctl, .lab-seg'); w.classList.add('hl'); w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); setTimeout(() => w.classList.remove('hl'), 1200); } });
  function go(k, instant) { lab.step = Math.max(0, Math.min(o.steps.length - 1, k)); sync = []; light(null); if (names) names.clear(); render(); o.enter(lab.step, lab); if (!reduce && drags.size) hintT = 0; frame(instant); }
  // 綁定滑桿：bind('id', 目前值, 顯示文字, 改變時)
  function bind(id, get, show, set) { const el = q(id); if (!el) return; const out = q('o-' + id), up = () => { el.value = get(); out.textContent = show(get()); }; up(); el.addEventListener('input', () => { set(+el.value); up(); dirty(); }); sync.push(up); }
  function bindSeg(id, get, set) { const el = q(id); if (!el) return; const up = () => el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get())))); up(); el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { set(b.dataset.v); up(); dirty(); } }); sync.push(up); }
  let sync = [];
  const put = (id, h) => { const e = q(id); if (e && e.innerHTML !== h) e.innerHTML = h; };

  // ---------- 迴圈：有動畫、鏡頭移動或 dirty() 才重畫 ----------
  let need = 3; const dirty = () => { need = 3; };
  controls.addEventListener('change', dirty); canvas.addEventListener('webglcontextrestored', dirty); new MutationObserver(dirty).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); stage.classList.toggle('narrow', w < 620); camera.aspect = w / h; { const pad = padR(); if (pad) camera.setViewOffset(w, h, pad / 2, 0, w, h); else if (camera.view) camera.clearViewOffset(); } camera.updateProjectionMatrix(); outline.uniforms.res.value.set(w, h); outline.uniforms.px.value = w < 620 ? 0.5 : 0.8; if (!userCam) frame(true); dirty(); }
  const lab = { THREE, scene, camera, renderer, stage, info, step: 0, q, put, mesh, swap, mat, matCut, setCut, cutExtra, label, bind, bindSeg, go, frame, dirty, reduce, active,
    sync: () => sync.forEach(f => f()), drag: (obj, h) => { drags.set(obj, h); return obj; }, get dragging() { return cur; }, live };
  // o.parts：說明欄的零件代號 → 物件（函式，可回傳陣列）；lab.did(k)：動手清單第 k 條做到了
  const names = bindParts(info, id => { const f = o.parts && o.parts[id]; return f ? (typeof f === 'function' ? f() : f) : null; }, () => dirty(), { alt: '#1c7ed6' }); lab.did = k => did(info, k);
  (window.LABS ||= {})[o.view] = lab;   // 測試用
  function take() { if (!active()) return; const p = window.LINK.take(o.view); resize(); if (p && p.step != null) go(+p.step || 0, true); dirty(); }
  lab.start = () => { new ResizeObserver(resize).observe(stage); go(0, true); resize(); addEventListener('hashchange', () => setTimeout(take, 0)); take();
    const clock = new THREE.Clock();
    guardLoop(renderer, canvas, () => { const dt = Math.min(clock.getDelta(), 0.05); if (document.hidden || !active()) return;
      if (tw) { tw.k = Math.min(1, tw.k + dt / 0.8); const e = 1 - (1 - tw.k) ** 3; camera.position.lerpVectors(tw.a, tw.b, e); controls.target.lerpVectors(tw.c, tw.d, e); if (tw.k >= 1) tw = null; dirty(); }
      controls.update(); if (o.tick(dt, lab)) dirty(); hint(dt); glow.sync(); names.sync(); if (!need) return; need--;
      renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1); renderer.render(scene, camera); drawLabels(); }); };
  return lab;
}
