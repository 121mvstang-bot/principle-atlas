// 原理圖鑑｜引擎頁的 3D 舞台：一顆單缸引擎，零件依步驟裝上；姿勢（活塞高度或曲軸角）、箭頭、標籤、直接拖曳零件、鏡頭
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1400';
import { studioEnv, studioLights } from './lab-look.js?v=1400';
import { contactShadow } from './mach-light.js?v=1400';
import { makeKit } from './engines-models.js?v=1400';
import { K, u, DIM, BUILD, makePartKit, fade } from './engine-parts.js?v=1400';
import { makeGas } from './engine-gas.js?v=1400';
import { slider } from './engine-core.js?v=1400';

const DEG = Math.PI / 180, V3 = THREE.Vector3;
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const MOBILE = () => matchMedia('(max-width: 860px)').matches;

export function makeStage(canvas, host) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); studioEnv(renderer, scene); const lamp = studioLights(scene); lamp.fit([0, 3, 0], 16);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 300);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 6; controls.maxDistance = 120;
  limitZoom(controls, canvas);
  const kit = makeKit(), pk = makePartKit(kit), root = new THREE.Group(); scene.add(root);
  const gas = makeGas(root, { steps: MOBILE() ? 20 : 28 });
  const shadow = contactShadow(root, { x: 0, y: 0, z: u(-20), w: u(270), d: u(170), opacity: 0.55 });

  // ---------- 零件 ----------
  const parts = {}, crankG = new THREE.Group(), pistonG = new THREE.Group(), headG = new THREE.Group(), camInv = {}; root.add(crankG, pistonG, headG);
  // 每個零件掛在哪一個運動群組、裝上時從哪個方向進來
  const PARENT = { piston: pistonG, pin: pistonG, rings: pistonG, crank: crankG, crankF: crankG, cw: crankG, fly: crankG, lid: headG, plug: headG };
  const FROM = { floor: [0, -90, 0], lid: [0, 90, 0], plug: [0, 110, 0], piston: [0, -120, 0], pin: [0, 0, 120], rings: [0, -120, 0], rod: [0, 0, 170], crank: [0, 0, -190], crankF: [0, 0, 190], cw: [0, -160, 0], fly: [0, 0, -260], ccase: [0, -170, 0], stand: [0, -170, 0], ccase2: [0, -170, 0], glass: [0, 0, 60], liner: [0, -70, 0] };
  const state = {};   // name → { on, k 裝配進度 0–1 }
  function reg(name, g, parent, from) { if (name === 'stand') g.position.y = u(-100); parts[name] = g; (parent || PARENT[name] || root).add(g); g.visible = false; if (from) FROM[name] = from; state[name] = { on: false, k: 0, home: g.position.clone() }; return g; }
  const need = name => parts[name] || (BUILD[name] ? reg(name, pk.make(name)) : null);
  function show(list, { fresh = [], instant = false } = {}) {
    for (const n of list) need(n);
    for (const n in parts) { const s = state[n], on = list.includes(n); if (on === s.on && !fresh.includes(n)) { if (on && instant) s.k = 1; continue; }
      s.on = on; if (on) { s.k = instant || !fresh.includes(n) ? 1 : 0; s.delay = Math.max(0, fresh.indexOf(n)) * 0.22; s.glow = fresh.includes(n) && !instant ? 1 : 0; } else if (instant || !parts[n].visible) s.k = 0; }
  }
  const glowC = new THREE.Color('#ff7a1a');
  function tickParts(dt) { let busy = false;
    for (const n in parts) { const s = state[n], g = parts[n], f = FROM[n] || [0, 60, 0];
      if (s.on) { if (s.k < 1) { if (s.delay > 0) { s.delay -= dt; g.visible = false; busy = true; continue; } s.k = Math.min(1, s.k + dt / 0.95); busy = true; } } else if (s.k > 0) { s.k = Math.max(0, s.k - dt / 0.35); busy = true; }
      g.visible = s.k > 0; if (!g.visible) continue;
      const e = s.on ? 1 - Math.pow(1 - s.k, 3) : 1; g.position.set(s.home.x + u(f[0]) * (1 - e), s.home.y + u(f[1]) * (1 - e), s.home.z + u(f[2]) * (1 - e));
      const a = Math.min(1, s.k * 1.6) * (s.dim === undefined ? 1 : s.dim); if (a !== s.a) { fade(g, a); s.a = a; }
      const gl = Math.max(s.glow || 0, s.hl || 0); if (s.glow > 0 && s.k >= 1) s.glow = Math.max(0, s.glow - dt / 1.6);
      if (gl !== s.gl) { s.gl = gl; for (const m of g.userData.mats) if (m.emissive) { m.emissive.copy(glowC); m.emissiveIntensity = gl * 0.55; } } }
    return busy; }

  // 換零件幾何（CAD 晚到時）：保留群組、樞軸與目前狀態，只換裡面的網格
  function swap(names) { for (const n of names) { const G = parts[n]; if (!G) continue; const N = pk.make(n); G.clear(); G.add(...N.children.slice()); G.userData.mats = N.userData.mats; state[n].a = state[n].gl = undefined; } }
  // ---------- 姿勢 ----------
  const pose = { mode: 'free', h: 0.04, th: 0, hc: 0.010, gap: 0, fly: 1.5, lid: 0, shake: 0, sx: 0, sy: 0 };
  function apply() {
    let yPin; const Yh = pose.mode === 'crank' ? 208 + pose.hc * 1000 : 218; pose.yHead = Yh; headG.position.y = u(Yh);
    if (pose.mode === 'crank') { const s = slider(pose.th); yPin = 170 - s.x * 1000; const px = Math.sin(pose.th) * 40, py = Math.cos(pose.th) * 40; crankG.rotation.z = -pose.th;
      if (parts.rod) { const g = parts.rod; state.rod.home.set(u(px), u(py), 0); g.position.set(u(px), u(py), g.position.z); g.rotation.z = Math.atan2(px, yPin - py); } }
    else yPin = Yh - pose.h * 1000 - DIM.piston.ch;
    pose.yPin = yPin; pose.crown = yPin + DIM.piston.ch; pistonG.position.y = u(yPin);
    if (parts.floor) state.floor.home.y = u(pose.crown);
    if (parts.piston) { const k = 1 - pose.gap / 40; parts.piston.scale.set(k, 1, k); }
    if (parts.lid) { state.lid.home.y = u(pose.lid * 46); parts.lid.rotation.z = -pose.lid * 0.5; state.lid.home.x = u(pose.lid * 92); }
    if (parts.plug) { state.plug.home.y = u(pose.lid * 46); state.plug.home.x = u(pose.lid * 92); parts.plug.rotation.z = -pose.lid * 0.5; }
    if (parts.fly) { const f = pose.fly; parts.fly.scale.set(f, f, 1); state.fly.home.z = u(DIM.fly.z); }
  }

  // ---------- 箭頭（力）與線段 ----------
  const arrows = {};
  function arrow(name, color = '#e03131', w = 5) { if (arrows[name]) return arrows[name]; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }), ed = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.9 });
    const sg = new THREE.CylinderGeometry(u(w / 2), u(w / 2), 1, 14).translate(0, 0.5, 0), cg = new THREE.ConeGeometry(u(w * 1.25), u(w * 2.6), 18).translate(0, u(w * 1.3), 0), s0 = new THREE.CylinderGeometry(u(w / 2 + 0.7), u(w / 2 + 0.7), 1, 14).translate(0, 0.5, 0), c0 = new THREE.ConeGeometry(u(w * 1.25 + 1.2), u(w * 2.6 + 2.4), 18).translate(0, u(w * 1.3 + 0.4), 0);
    const mk = (geo, mt, o) => { const x = new THREE.Mesh(geo, mt); x.renderOrder = o; x.raycast = () => {}; g.add(x); return x; }; const a0 = mk(s0, ed, 8), b0 = mk(c0, ed, 8), a = mk(sg, m, 9), b = mk(cg, m, 9); g.visible = false; root.add(g);
    // from、dir（mm、單位向量），len：mm；head = 箭尖位置
    return arrows[name] = { g, mat: m, set(x, y, z, dx, dy, len) { g.visible = len > 1.5; if (!g.visible) return; const hl = w * 2.6, L = Math.max(0.5, len - hl), sc = Math.min(1, len / hl); g.position.set(u(x), u(y), u(z)); g.rotation.z = Math.atan2(-dx, dy); a.scale.set(sc, u(L), sc); a0.scale.set(sc, u(L), sc); b.position.y = b0.position.y = u(L); b.scale.setScalar(sc); b0.scale.setScalar(sc); }, hide() { g.visible = false; } }; }
  const lines = {};
  function line(name, color, w = 2.4, dash = false) { if (lines[name]) return lines[name]; const m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }), g = new THREE.Group(), n = dash ? 14 : 1, bar = new THREE.BoxGeometry(1, u(w), u(0.6)).translate(0.5, 0, 0); const segs = Array.from({ length: n }, (_, i) => { const b = new THREE.Mesh(bar, m); b.renderOrder = 8; b.raycast = () => {}; b.position.x = i / n; b.scale.x = dash ? 0.55 / n : 1; g.add(b); return b; }); g.visible = false; root.add(g);
    return lines[name] = { g, set(x0, y0, x1, y1, z = 45) { g.visible = true; g.position.set(u(x0), u(y0), u(z)); const l = Math.hypot(x1 - x0, y1 - y0); g.rotation.z = Math.atan2(y1 - y0, x1 - x0); g.scale.set(Math.max(1e-3, u(l)), 1, 1); }, hide() { g.visible = false; } }; }
  // 竄氣：活塞兩側縫隙裡的熱氣流
  const jets = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; uniform float t, k; uniform vec3 c; void main(){ float f = 0.62 + 0.38 * sin(v.y * 34.0 + t * 26.0) * sin(v.y * 13.0 + t * 17.0); float a = k * f * smoothstep(0.0, 0.25, v.y); gl_FragColor = vec4(mix(c, vec3(1.0, 0.93, 0.7), f * 0.4), a); }' })); m.renderOrder = 5; m.raycast = () => {}; m.visible = false; m.userData.s = s; root.add(m); return m; });
  function jet(k, col, dt) { for (const m of jets) { m.visible = k > 0.02; if (!m.visible) continue; const w = Math.max(1.2, pose.gap + 0.8), L = 78; m.scale.set(u(w), u(L), 1); m.position.set(m.userData.s * u(40 - w / 2 + 0.6), u(pose.crown - L / 2), u(0.6)); const U = m.material.uniforms; U.t.value += dt; U.k.value = Math.min(1, k); U.c.value.copy(col); } }
  function clearMarks() { for (const k in arrows) arrows[k].hide(); for (const k in lines) lines[k].hide(); for (const m of jets) m.visible = false; }

  // ---------- 標籤與拖曳把手（HTML） ----------
  const lab = document.createElement('div'); lab.className = 'stage-labels en-labels'; host.appendChild(lab);
  let labs = [], hands = [];
  function labels(list) { labs.forEach(l => l.el.remove()); labs = list.map(([text, at, cls]) => { const el = document.createElement('div'); el.className = 'slab ' + (cls || ''); el.innerHTML = text; lab.appendChild(el); return { el, at, left: cls === 'l' }; }); }
  const relabel = L => labs.forEach((l, i) => { if (!L[i]) return; l.at = L[i][1]; if (l.t !== L[i][0]) { l.t = L[i][0]; l.el.innerHTML = l.t; } });
  // 把手：{ icon, tip, at() → [x,y,z]、down/move(dy | dθ)/up }；kind 'y' 沿汽缸、'rot' 繞曲軸
  function handles(list) { hands.forEach(h => h.el.remove()); hands = list.map(h => { const el = document.createElement('button'); el.type = 'button'; el.className = 'en-hand ' + h.kind; el.setAttribute('aria-label', h.tip); el.innerHTML = `<i aria-hidden="true">${h.kind === 'rot' ? '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.2-5.1M17 3v4.2h-4.2"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/></svg>'}</i><span>${h.tip}</span>`; host.appendChild(el); const o = { ...h, el, used: !!used[h.id] }; el.classList.toggle('used', o.used);
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); start(o, e); });
      el.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); h.down && h.down(); h.move(h.kind === 'rot' ? d * 5 * DEG : d * 3); h.up && h.up(); }); return o; }); }
  const used = {}, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new V3(0, 0, 1), 0), hitP = new V3();
  let drag = null;
  const toPlane = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hitP) ? [hitP.x / K, hitP.y / K] : null; };
  function start(h, e) { const p = toPlane(e); if (!p) return; drag = { h, p, a: Math.atan2(p[0], p[1]) }; used[h.id] = 1; h.used = true; h.el.classList.add('used', 'on'); controls.enabled = false; host.classList.add('en-drag'); h.down && h.down(); }
  addEventListener('pointermove', e => { if (!drag) return; const p = toPlane(e); if (!p) return; const h = drag.h; if (h.kind === 'rot') { const a = Math.atan2(p[0], p[1]); let d = a - drag.a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; drag.a = a; h.move(d); } else { h.move(p[1] - drag.p[1]); drag.p = p; } });
  const stop = () => { if (!drag) return; const h = drag.h; drag = null; controls.enabled = true; host.classList.remove('en-drag'); h.el.classList.remove('on'); h.up && h.up(); };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  // 直接按在零件上也能拖
  const pickHand = e => { if (!hands.length) return null; const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(Object.values(parts).filter(p => p.visible), true); for (const x of hits) { const n = x.object.userData.part; if (!n || n === 'glass' || !x.object.isMesh) continue; const h = hands.find(h => h.parts.includes(n)); return h || null; } return null; };
  canvas.addEventListener('pointerdown', e => { const h = pickHand(e); if (h) { e.stopImmediatePropagation(); start(h, e); } }, true);
  let hv = 0; canvas.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') return; const n = performance.now(); if (n - hv < 70) return; hv = n; const h = pickHand(e); canvas.style.cursor = h ? (h.kind === 'rot' ? 'grab' : 'ns-resize') : ''; });
  const v = new V3();
  const proj = (p, w, h) => { v.set(u(p[0]), u(p[1]), u(p[2] || 0)).project(camera); return v.z < 1 ? [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h] : null; };
  function drawLabels() { const w = host.clientWidth, h = host.clientHeight;
    for (const l of labs) { const p = typeof l.at === 'function' ? l.at() : l.at, s = p && proj(p, w, h), on = s && s[0] > 4 && s[0] < w - 20 && s[1] > 8 && s[1] < h - 60; l.el.style.display = on ? '' : 'none'; if (on) l.el.style.transform = `translate(${Math.round(l.left ? Math.max(4, s[0] - l.el.offsetWidth - 6) : Math.min(s[0], w - l.el.offsetWidth - 8))}px, ${Math.round(s[1])}px)`; }
    if (window.fixLabels) window.fixLabels(labs.map(l => l.el), w, h);
    for (const o of hands) { const p = o.at(), s0 = p && (!o.when || o.when()) && proj(p, w, h), s = s0 && s0[1] < h - 86 && s0[1] > 20 && s0[0] > 10 && s0[0] < w - 10 ? s0 : null; o.el.style.display = s ? '' : 'none'; if (s) o.el.style.transform = `translate(${Math.round(s[0])}px, ${Math.round(s[1])}px)`; } }

  // ---------- 鏡頭：{ at 目標（mm）、az 方位（度，0 = 正前方、正值往右）、el 仰角、h／w 要放進畫面的高與寬（mm） } ----------
  let tween = null, view = null;
  function look(vw, instant) { view = vw; const asp = camera.aspect || 1, f = Math.tan(camera.fov * DEG / 2), mob = MOBILE(), H = (mob && vw.hm) || vw.h, W = (mob && vw.wm) || vw.w, d = Math.max(u(H) / 2 / f, u(W) / 2 / (f * asp)) * 1.04, az = vw.az * DEG, el = vw.el * DEG, at = (mob && vw.atm) || vw.at, t = new V3(u(at[0]), u(at[1]), u(at[2] || 0));
    const p = t.clone().add(new V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d));
    if (instant) { camera.position.copy(p); controls.target.copy(t); tween = null; controls.update(); } else tween = { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p, t }; }
  canvas.addEventListener('wheel', () => { tween = null; }, { passive: true }); canvas.addEventListener('pointerdown', () => { if (tween && tween.k > 0.15) tween = null; });
  let extra = null;
  function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); const a0 = camera.aspect; camera.aspect = w / h; camera.updateProjectionMatrix(); kit.outlineMat.uniforms.res.value.set(w, h); gas.setSize(h * renderer.getPixelRatio(), camera.fov); if (view && Math.abs(a0 - camera.aspect) > 0.02) look(view, !tween); }
  new ResizeObserver(resize).observe(host); resize();
  // 地面：y = null 時不畫；W、D、z 是陰影的寬、深與中心（mm），big = 多缸排的長度（投影範圍跟著放大）
  let gy = null, gk = '';
  function setGround(y, { w = 270, d = 170, z = -20, big = 0 } = {}) { shadow.visible = y != null; if (y == null) { gy = null; return; } gy = gy == null ? y : gy + (y - gy) * 0.2; if (Math.abs(gy - y) < 0.05) gy = y; const st = parts.stand && parts.stand.visible; if (st) { w = 330; d = 230; z = -52; }
    shadow.position.set(0, u(gy) + 0.02, u(z)); shadow.scale.set(w / 270, d / 170, 1); const k = String(big); if (k !== gk) { gk = k; lamp.fit([0, 3, 0], 16 + u(big) / 2); }
    if (st) { const H = Math.max(14, -100 - gy); parts.stand.children.forEach(m => { if (m.userData.foot) m.position.y = u(-H); else if (m.userData.leg) { m.position.y = u(-6); m.scale.y = Math.max(1, H - 11); } }); } }
  let sh = 0;
  function render(dt) {
    renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1);
    if (tween) { tween.k = Math.min(1, tween.k + dt / 1.1); const e = ease(tween.k); camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
    tickParts(dt); apply(); controls.update();
    sh += dt * 70; pose.shake *= Math.exp(-dt * 7); root.position.set(u(Math.sin(sh) * pose.shake + pose.sx), u(Math.sin(sh * 1.3 + 1) * pose.shake + pose.sy), 0);
    renderer.render(scene, camera); drawLabels();
  }
  return { renderer, scene, camera, controls, root, kit, pk, parts, state, swap, reg, need, show, pose, apply, gas, arrow, line, jet, clearMarks, labels, relabel, handles, look, resize, render, setSteps: n => { gas.vol.material.defines.STEPS = n; gas.vol.material.needsUpdate = true; }, setExtra: f => { extra = f; }, setGround, headG, pistonG, crankG, shadow, proj, get dragging() { return drag && drag.h.id; }, get view() { return view; }, isBusy: () => !!tween };
}
