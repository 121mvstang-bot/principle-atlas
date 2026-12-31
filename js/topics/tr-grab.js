// 原理圖鑑｜曳引機頁：直接抓 3D 零件操作（12/25 使用者：主打互動可視化，每一節在 3D 裡都要有東西可以抓）
// createGrab(host).add('節.小步', 把手…)：進到那一小步時，把手亮三下；滑過會亮、游標變成手；手機放寬到手指大小。
// 把手（座標都是車身座標）：
//   at: () => [點…]（可抓的位置）、r: 半徑（場景單位）、glow: () => [會亮的網格…]
//   path: v => 點（v 0–1）＋ get / set：沿路徑拖；slider: 'id' 直接帶動說明欄的滑桿；turn: { c, axis, k, set(Δ 弧度) }：繞軸轉
//   tip：第一次用之前掛在把手旁的短標籤（6 個字以內），會拖的把手另有橘色箭頭；ar: 箭頭大小
//   press(on)：按一下；hold(on)：按住／放開；drag(ctx)：自訂。end()：放手
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1490';

const HOT = '#ff7a1a';   // 和其他頁的把手同色（cross-grab.js）
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const cone = PG.merge(new THREE.ConeGeometry(0.17, 0.36, 18).translate(0, 0.18, 0));
const linG = PG.merge([0, 1].map(s => PG.merge(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 12).translate(0, 0.45, 0), cone.clone().translate(0, 0.7, 0)).rotateX(s * Math.PI)));
const rotG = PG.merge([1, -1].map(s => PG.merge(new THREE.TorusGeometry(1, 0.05, 8, 18, 0.62).rotateX(-Math.PI / 2), cone.clone().rotateX(-Math.PI / 2).translate(1, 0, 0).rotateY(0.62)).rotateY(s > 0 ? 0.2 : 0).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, s))));   // 繞 +y 的雙向弧形箭頭
export function createGrab(h) {
  const { canvas, stage, camera, controls, veh } = h, reg = new Map(), v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), used = new Set();
  let key = '', list = [], hot = null, cur = null, t0 = 0, glowN = 0;
  const V = p => (p && p.isVector3 ? p : v3.set(p[0], p[1], p[2])), rect = () => canvas.getBoundingClientRect();
  // 車身座標 → 畫面座標（px，相對視窗）與「1 單位等於幾 px」
  const scr = p => { const r = rect(); n3.copy(V(p)).applyMatrix4(veh.matrixWorld); const d = n3.distanceTo(camera.position); n3.project(camera); return { x: r.left + (n3.x + 1) / 2 * r.width, y: r.top + (1 - n3.y) / 2 * r.height, z: n3.z, k: r.height / 2 / Math.tan(camera.fov * Math.PI / 360) / d }; };
  const inp = id => h.info.querySelector('#' + id), fire = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const sGet = id => { const e = inp(id); return e ? (e.value - e.min) / (e.max - e.min) : 0; }, sSet = (id, v) => { const e = inp(id); if (!e) return; const st = +e.step || 1, x = +e.min + clamp(v) * (e.max - e.min); fire(e, Math.round((x - e.min) / st) * st + +e.min); };
  const get = o => o.slider ? (o.inv ? 1 - sGet(o.slider) : sGet(o.slider)) : o.get(), set = (o, v) => o.slider ? sSet(o.slider, o.inv ? 1 - v : v) : o.set(v);

  // ---------- 亮起來：在同一個幾何上疊一層半透明 ----------
  const gm = [new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })];
  const over = new Map();
  function overlay(m) { let o = over.get(m); if (!o) { o = m.isInstancedMesh ? null : new THREE.Mesh(m.geometry, gm[0].clone()); if (!o) return null; o.raycast = () => {}; o.renderOrder = 4; o.userData.keep = o.userData.noPick = true; m.add(o); over.set(m, o); } if (o.geometry !== m.geometry) o.geometry = m.geometry; const c = m.material && !Array.isArray(m.material) && m.material.clippingPlanes; o.material.clippingPlanes = c || null; o.material.clipIntersection = !!(c && m.material.clipIntersection); return o; }
  const meshes = o => { const L = []; for (const g of [].concat(o.glow ? o.glow() : [])) if (g) g.traverse(m => { if (m.isMesh && !m.userData.noPick && !(m.material && m.material.isShaderMaterial)) L.push(m); }); return L; };
  function glow(o, a, col = HOT) { for (const m of o._m || (o._m = meshes(o))) { const ov = overlay(m); if (!ov) continue; ov.visible = a > 0.01; ov.material.opacity = a; ov.material.color.set(col); } }

  // ---------- 還沒用過：橘色箭頭和短標籤（樣子同 cross-grab.js） ----------
  const arM = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.95, depthTest: false }), done = new Set(), UP = new THREE.Vector3(0, 1, 0), d3 = new THREE.Vector3(), tips = document.createElement('div'); tips.className = 'tr-tips'; tips.setAttribute('aria-hidden', 'true'); stage.appendChild(tips);
  const ov3 = new THREE.Group(); ov3.matrixAutoUpdate = false; (veh.parent || veh).add(ov3);   // 跟著車身走，但車身藏起來時（6.2 斜坡）仍看得到
  function hint(o, on) {
    if (!o.tip) return; if (!o._tip) { if (!on) return; o._tip = document.createElement('span'); o._tip.textContent = o.tip; tips.appendChild(o._tip); if (o.path || o.turn || o.dir) { o._ar = new THREE.Mesh(o.turn ? rotG : linG, arM); o._ar.renderOrder = 20; o._ar.raycast = () => {}; o._ar.userData.noPick = true; ov3.add(o._ar); } }
    if (o._ar) o._ar.visible = on; if (!on) { o._tip.style.display = 'none'; return; }
    const at = o.tipAt ? o.tipAt() : o.at()[0], s = scr(at), r = rect(), b = stage.getBoundingClientRect(), in_ = s.z < 1 && s.x > r.left + 30 && s.x < r.right - 30 && s.y > r.top + 20 && s.y < r.bottom - 20;
    o._tip.style.display = in_ ? '' : 'none'; if (in_) { const y = s.y - b.top - Math.min(46, (o.ar || 0.3) * s.k) - 16; o._tip.style.transform = `translate(${Math.round(s.x - b.left)}px, ${Math.round(Math.max(14, y))}px) translate(-50%, -50%)`; }
    if (o._ar) { if (o.path) { const p0 = o.path(0), p1 = o.path(1); d3.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); } else d3.set(...(o.turn ? o.turn.axis : o.dir)); o._ar.position.set(...(o.turn ? o.turn.c : at)); o._ar.quaternion.setFromUnitVectors(UP, d3.normalize()); o._ar.scale.setScalar((o.ar || 0.3) * (1 + (h.reduce ? 0 : 0.07 * Math.sin(performance.now() / 250)))); } }
  const hints = () => { let n = 0; ov3.matrix.copy(veh.matrixWorld); ov3.matrixWorldNeedsUpdate = true; for (const o of list) { const on = !!o.tip && !done.has(o) && live(o) && !cur; hint(o, on); if (on) n++; } return n > 0; };

  // ---------- 找把手 ----------
  const live = o => !o.when || o.when();
  function hit(x, y, touch) { let best = null, bd = 1e9; for (const o of list) { if (!live(o)) continue; for (const p of o.at()) { const s = scr(p); if (s.z > 1) continue; const R = Math.max((o.r || 0.25) * s.k, touch ? 30 : 16), d = Math.hypot(x - s.x, y - s.y); if (d < R && d / R < bd) { bd = d / R; best = o; } } } return best; }
  function tick() {   // 每幀：換小步就換一組把手；開場的亮光
    const k = h.key(); if (k !== key) { if (cur) stop(); for (const o of list) { glow(o, 0); hint(o, false); } if (list.length) h.leave && h.leave(key); key = k; list = reg.get(k) || []; for (const o of list) { o._m = null; if (o.enter) o.enter(); } hot = null; t0 = performance.now(); canvas.classList.remove('grab'); }
    if (!list.length) return false; const hn = hints(); const t = (performance.now() - t0) / 1000; let on = false;
    for (const o of list) { if (!live(o)) { glow(o, 0); continue; } let a = 0;
      if (o === hot || o === (cur && cur.o)) a = 0.42;
      else if (!used.has(key) && !h.reduce) { const u = t - 1.1; if (u > 0 && u < 3.3) { a = 0.62 * Math.sin(u / 1.1 * Math.PI) ** 2; on = true; } else if (u > 9) t0 = performance.now() - 1000; }   // 沒碰過就每隔幾秒再亮一次
      if (a !== o._a) { o._a = a; glow(o, a); on = true; } }
    if (!used.has(key) && t > 1 && t < 4.6) on = true;
    return on || (hn && !h.reduce); }

  // ---------- 拖、按 ----------
  function start(o, e) { used.add(key); done.add(o); for (const q of list) if (q.like && q.like === o.like) done.add(q); const s = { o, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId }; cur = s; controls.enabled = false; try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
    if (o.path) { s.v = get(o); s.off = null; const p = scr(o.path(s.v)); s.ox = p.x - e.clientX; s.oy = p.y - e.clientY; } if (o.press) o.press(e); if (o.hold) o.hold(true); if (o.begin) o.begin(s); canvas.style.cursor = 'grabbing'; h.markDirty(); }
  function move(e) { const s = cur, o = s.o, x = e.clientX, y = e.clientY;
    if (o.path) { const X = x + s.ox, Y = y + s.oy; let b = s.v, bd = 1e9; for (let i = 0; i <= 80; i++) { const v = i / 80, p = scr(o.path(v)), d = Math.hypot(p.x - X, p.y - Y) + Math.abs(v - s.v) * 2; if (d < bd) { bd = d; b = v; } } s.v = b; set(o, b); }
    else if (o.turn) { const T = o.turn, c = scr(T.c), ax = scr([T.c[0] + T.axis[0], T.c[1] + T.axis[1], T.c[2] + T.axis[2]]), dx = ax.x - c.x, dy = ax.y - c.y, l = Math.hypot(dx, dy) / c.k; let da;
      if (l < 0.55) { const a0 = Math.atan2(s.ly - c.y, s.lx - c.x), a1 = Math.atan2(y - c.y, x - c.x); da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; if (ax.z < c.z) da = -da; }   // 軸朝向鏡頭：直接繞著轉
      else da = ((x - s.lx) * -dy + (y - s.ly) * dx) / Math.hypot(dx, dy) / (T.r * c.k);                                          // 軸橫在畫面上：像滾圓筒一樣推
      T.set(da * (T.k || 1)); }
    else if (o.drag) o.drag({ x, y, dx: x - s.lx, dy: y - s.ly, tx: x - s.x, ty: y - s.y, s, scr });
    s.lx = x; s.ly = y; h.markDirty(); }
  function stop() { const o = cur.o; cur = null; controls.enabled = true; canvas.style.cursor = ''; if (o.hold) o.hold(false); if (o.end) o.end(); h.markDirty(); }
  const on = () => h.active() && list.length;
  stage.addEventListener('pointerdown', e => { if (e.target !== canvas || e.button || !on()) return; const o = hit(e.clientX, e.clientY, e.pointerType === 'touch'); if (!o) return; e.stopPropagation(); e.preventDefault(); if (h.quiet) h.quiet(); hot = o; start(o, e); }, true);
  stage.addEventListener('pointermove', e => { if (cur) { if (e.pointerId === cur.id) { e.stopPropagation(); move(e); } return; } if (e.target !== canvas || e.buttons || e.pointerType === 'touch' || !on()) return; const o = hit(e.clientX, e.clientY, false);
    if (o !== hot) { hot = o; canvas.style.cursor = o ? (o.press ? 'pointer' : 'grab') : ''; h.markDirty(); } if (o) { e.stopPropagation(); if (h.quiet) h.quiet(); } }, true);
  for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, e => { if (!cur || e.pointerId !== cur.id) return; e.stopPropagation(); stop(); if (e.pointerType === 'touch') hot = null; }, true);
  canvas.addEventListener('touchmove', e => { if (cur) e.preventDefault(); }, { passive: false });

  // ---------- 煙、蒸氣、水花、火星：一池小球 ----------
  const N = 90, pool = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false }), N), A = Array.from({ length: N }, () => ({ t: 9, T: 1 })), O = new THREE.Object3D(), col = new THREE.Color(); let pi = 0, liveN = 0;
  pool.frustumCulled = false; pool.raycast = () => {}; pool.renderOrder = 5; pool.userData.noPick = true; pool.visible = false; ov3.add(pool); for (let i = 0; i < N; i++) { pool.setColorAt(i, col.set('#fff')); O.scale.setScalar(1e-5); O.updateMatrix(); pool.setMatrixAt(i, O.matrix); }
  function puff(p, { v = [0, 1, 0], c = '#dfe3e8', s0 = 0.05, s1 = 0.28, T = 1.4, spread = 0.25, g = 0 } = {}) { const a = A[pi], r = () => (Math.random() - 0.5) * 2 * spread; Object.assign(a, { t: 0, T, x: p[0], y: p[1], z: p[2], vx: v[0] + r(), vy: v[1] + r() * 0.5, vz: v[2] + r(), s0, s1, g }); pool.setColorAt(pi, col.set(c)); pool.instanceColor.needsUpdate = true; pi = (pi + 1) % N; pool.visible = true; }
  function fx(dt) { ov3.matrix.copy(veh.matrixWorld); ov3.matrixWorldNeedsUpdate = true; liveN = 0; A.forEach((a, i) => { if (a.t >= a.T) return; a.t += dt; const u = Math.min(1, a.t / a.T); a.vy -= a.g * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; O.position.set(a.x, a.y, a.z); O.scale.setScalar(u >= 1 ? 1e-5 : (a.s0 + (a.s1 - a.s0) * Math.sqrt(u)) * Math.min(1, (1 - u) * 2.2)); O.updateMatrix(); pool.setMatrixAt(i, O.matrix); liveN++; }); if (liveN) pool.instanceMatrix.needsUpdate = true; else pool.visible = false; return liveN > 0; }
  return { add: (k, ...L) => reg.set(k, [...(reg.get(k) || []), ...L]), tick, fx, puff, scr, hit, glow, get key() { return key; }, get list() { return list; }, get busy() { return !!cur; }, used, sSet, sGet, inp };
}
