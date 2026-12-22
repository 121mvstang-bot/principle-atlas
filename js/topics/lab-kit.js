// 原理圖鑑｜元件頁、理論頁的共用骨架（第 2、3 層新頁面都用這個；用法見 docs/NEW_PAGE.md，範例 js/topics/torque-lab.js）
// createLab({ view, canvas, info, eyebrow, title, concept, steps, enter, tick, shot, src }) 負責：
//   渲染器、四面均勻打光、toon 材質＋描邊、鏡頭移動與縮放上限、只在有變化時重畫
//   說明欄：小步列（.stepper）、上一步／下一步、「進階」框、來源、「出現在」；連結跳轉（LINK.take）
//   3D 直接拖曳：lab.drag(物件, { start, move, end })，move 收到拖曳平面上的座標
//   標籤：lab.label(文字, 物件或座標, class)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1250';
import { evenLights } from './mach-light.js?v=1250';
import { guardLoop } from './loop-guard.js?v=1250';

export const fmt = (x, d = 0) => (+x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
// 說明欄常用片段
export const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
export const box = inner => `<div class="tr-ctl-lab lab-box">${inner}</div>`;
export const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
export const seg = (id, label, opts) => `<div class="lab-seg"><span>${label}</span><div class="seg" id="${id}" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></div>`;
export const gloss = rows => `<table class="gloss lab-gloss">${rows.map(([s, d]) => `<tr><th>${s}</th><td>${d}</td></tr>`).join('')}</table>`;
export const term = (id, t) => `<span class="term" data-hl="${id}" title="對應的控制">${t}</span>`;   // 內文提到可調的量：點了讓控制項亮一下

export function createLab(o) {
  const canvas = document.getElementById(o.canvas), info = document.getElementById(o.info), stage = canvas.parentElement;
  const active = () => document.body.dataset.view === o.view, q = id => info.querySelector('#' + id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { info.innerHTML = '<div class="step-body"><p>這個瀏覽器無法顯示 3D 畫面。</p></div>'; throw e; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(); evenLights(scene);
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 400), controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.minDistance = 4; controls.maxDistance = 200; limitZoom(controls, canvas);

  // ---------- 材質：toon＋描邊 ----------
  const gradientMap = new THREE.DataTexture(new Uint8Array([112, 150, 178]), 3, 1, THREE.RedFormat); gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
  const outline = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color('#1c2a3a') }, px: { value: 1.1 }, res: { value: new THREE.Vector2(1, 1) } }, side: THREE.BackSide,
    vertexShader: `uniform float px; uniform vec2 res; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
      c.xy += normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-6) * px * 2.0 / res * c.w; gl_Position = c; }`,
    fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }' });
  const mats = {}, mat = (color, op = 1) => mats[color + op] || (mats[color + op] = new THREE.MeshToonMaterial({ color, gradientMap, transparent: op < 1, opacity: op, depthWrite: op === 1, side: op < 1 ? THREE.DoubleSide : THREE.FrontSide }));
  // 描邊要用平滑法線：同一位置的頂點合併後重算（userData.flatFront：拉伸件的正面不進描邊，避免端蓋三角化的細縫變成黑線）
  function hull(g) { const skip = g.userData.flatFront, nz = g.attributes.normal, p = g.attributes.position, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.count, map = new Map(), id = [], out = [];
    for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3); let j = map.get(k); if (j === undefined) { j = out.length / 3; map.set(k, j); out.push(p.getX(i), p.getY(i), p.getZ(i)); } id[i] = j; }
    const t = []; for (let i = 0; i < n; i += 3) { const a = id[ix ? ix[i] : i], b = id[ix ? ix[i + 1] : i + 1], c = id[ix ? ix[i + 2] : i + 2]; if (a === b || b === c || a === c || (skip && nz.getZ(ix ? ix[i] : i) > 0.99)) continue; const P = j => new THREE.Vector3(out[3 * j], out[3 * j + 1], out[3 * j + 2]), A = P(a), B = P(b).sub(A), Q = P(c).sub(A), e = Math.max(B.length(), Q.length(), B.distanceTo(Q)); if (B.cross(Q).length() / e > 2e-3) t.push(a, b, c); }   // 極細的三角形會翻面成黑線，略過
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); h.setIndex(t); h.computeVertexNormals(); return h; }
  // mesh(幾何, 顏色, { op 不透明度, line 描邊, parent, hull 現成的描邊幾何 })
  function mesh(g, color, { op = 1, line = op === 1, parent = scene, hull: hg } = {}) { const m = new THREE.Mesh(g, mat(color, op)); if (line) { const l = new THREE.Mesh(hg || hull(g), outline); l.raycast = () => {}; l.userData.line = true; m.add(l); } parent.add(m); return m; }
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
  const aim = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera); };
  const pick = e => { aim(e); const obs = [...drags.keys()].filter(shown); for (const h of ray.intersectObjects(obs, true)) for (let x = h.object; x; x = x.parent) if (drags.has(x)) return { d: drags.get(x), p: h.point, obj: x }; return null; };
  const at = e => { aim(e); return ray.ray.intersectPlane(plane, hitV) ? hitV.clone() : null; };
  canvas.addEventListener('pointerdown', e => { if (e.button) return; const h = pick(e); if (!h) return; cur = h.d; controls.enabled = false; canvas.setPointerCapture(e.pointerId);
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), h.p); if (cur.start) cur.start(h.p.clone(), h.obj); canvas.style.cursor = 'grabbing'; e.stopImmediatePropagation(); dirty(); }, true);
  canvas.addEventListener('pointermove', e => { if (cur) { const p = at(e); if (p) cur.move(p); dirty(); return; } if (e.buttons || e.pointerType === 'touch') return; const h = pick(e); canvas.style.cursor = h ? h.d.cursor || 'grab' : ''; });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { if (!cur) return; if (cur.end) cur.end(); cur = null; controls.enabled = true; canvas.style.cursor = ''; dirty(); });

  // ---------- 鏡頭 ----------
  // o.shot(步驟) → { c: 中心, w, h: 要看到的寬高, dir: 方向 }
  let tw = null, userCam = false;
  controls.addEventListener('start', () => { userCam = true; });
  function frame(instant) { const s = o.shot(lab.step, lab), dir = new THREE.Vector3(...(s.dir || [0.25, 0.2, 1])).normalize(), t = Math.tan(camera.fov * Math.PI / 360), asp = camera.aspect || 1;
    const d = Math.max(s.h / 2 / t, s.w / 2 / t / asp) * 1.17, p1 = new THREE.Vector3(...s.c); p1.y += d * t * (stage.clientWidth < 620 ? -0.06 : 0.1);   // 上方留給標題，手機改留給下方工具列
    const p = p1.clone().addScaledVector(dir, d); userCam = false;
    if (instant || reduce) { camera.position.copy(p); controls.target.copy(p1); tw = null; } else tw = { k: 0, a: camera.position.clone(), b: p, c: controls.target.clone(), d: p1 }; dirty(); }

  // ---------- 說明欄 ----------
  const hasSrc = s => s.src || o.src;
  function render() { const k = lab.step, S = o.steps[k], n = o.steps.length;
    info.innerHTML = `<div class="ph"><div class="eyebrow">${o.eyebrow}</div><h2>${o.title}</h2>
      <div class="stepper lab-steps" role="tablist" aria-label="小步">${o.steps.map((s, i) => `<button type="button" role="tab" data-s="${i}" aria-selected="${i === k}"><span>${i + 1}</span>${s.s}</button>`).join('')}</div></div>
      <div class="step-body"><div class="step-k">${k + 1}／${n}</div><h3>${S.t}</h3>${S.html()}
        ${S.adv ? window.ADV.box(S.adv.html(), S.adv.has) : ''}
        ${hasSrc(S) ? `<details class="more more-src"><summary>來源</summary><div class="more-in"><ul class="refs">${(S.src || o.src).map(x => `<li>${x}</li>`).join('')}</ul></div></details>` : ''}
        ${o.concept ? window.LINK.usedIn(o.concept) : ''}</div>
      <div class="step-nav"><button type="button" class="tool-btn" data-s="${k - 1}" ${k ? '' : 'disabled'}>← 上一步</button><button type="button" class="tool-btn primary" data-s="${k + 1}" ${k < n - 1 ? '' : 'disabled'}>${k < n - 1 ? '下一步：' + o.steps[k + 1].s + ' →' : '最後一步'}</button></div>`;
    const sp = info.querySelector('.stepper'), on = sp.querySelector('[aria-selected="true"]'); if (sp.scrollWidth > sp.clientWidth) sp.scrollLeft = on.offsetLeft - sp.clientWidth / 2 + on.offsetWidth / 2;
    info.scrollTop = 0; if (window.MSHEET) window.MSHEET.shown(); }
  info.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b && !b.disabled) { go(+b.dataset.s); return; }
    const t = e.target.closest('[data-hl]'), c = t && q(t.dataset.hl); if (c) { const w = c.closest('.ctl, .lab-seg'); w.classList.add('hl'); w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); setTimeout(() => w.classList.remove('hl'), 1200); } });
  function go(k, instant) { lab.step = Math.max(0, Math.min(o.steps.length - 1, k)); sync = []; render(); o.enter(lab.step, lab); frame(instant); }
  // 綁定滑桿：bind('id', 目前值, 顯示文字, 改變時)
  function bind(id, get, show, set) { const el = q(id); if (!el) return; const out = q('o-' + id), up = () => { el.value = get(); out.textContent = show(get()); }; up(); el.addEventListener('input', () => { set(+el.value); up(); dirty(); }); sync.push(up); }
  function bindSeg(id, get, set) { const el = q(id); if (!el) return; const up = () => el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get())))); up(); el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { set(b.dataset.v); up(); dirty(); } }); sync.push(up); }
  let sync = [];
  const put = (id, h) => { const e = q(id); if (e && e.innerHTML !== h) e.innerHTML = h; };

  // ---------- 迴圈：有動畫、鏡頭移動或 dirty() 才重畫 ----------
  let need = 3; const dirty = () => { need = 3; };
  controls.addEventListener('change', dirty); new MutationObserver(dirty).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); stage.classList.toggle('narrow', w < 620); camera.aspect = w / h; camera.updateProjectionMatrix(); outline.uniforms.res.value.set(w, h); if (!userCam) frame(true); dirty(); }
  const lab = { THREE, scene, camera, renderer, stage, info, step: 0, q, put, mesh, swap, mat, label, bind, bindSeg, go, frame, dirty, reduce, active,
    sync: () => sync.forEach(f => f()), drag: (obj, h) => { drags.set(obj, h); return obj; }, get dragging() { return cur; } };
  function take() { if (!active()) return; const p = window.LINK.take(o.view); resize(); if (p && p.step != null) go(+p.step || 0, true); dirty(); }
  lab.start = () => { new ResizeObserver(resize).observe(stage); go(0, true); resize(); addEventListener('hashchange', () => setTimeout(take, 0)); take();
    const clock = new THREE.Clock();
    guardLoop(renderer, canvas, () => { const dt = Math.min(clock.getDelta(), 0.05); if (document.hidden || !active()) return;
      if (tw) { tw.k = Math.min(1, tw.k + dt / 0.8); const e = 1 - (1 - tw.k) ** 3; camera.position.lerpVectors(tw.a, tw.b, e); controls.target.lerpVectors(tw.c, tw.d, e); if (tw.k >= 1) tw = null; dirty(); }
      controls.update(); if (o.tick(dt, lab)) dirty(); if (!need) return; need--;
      renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1); renderer.render(scene, camera); drawLabels(); }); };
  return lab;
}
