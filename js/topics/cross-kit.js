// 原理圖鑑｜Corolla Cross 頁：給各模型檔用的工具（kit）與外觀切換。介面說明見 docs/CROSS_API.md
import * as THREE from 'three';
import { SYS as SYS0 } from './cross-spec.js?v=1490';
import { GROUPS as GROUPS0, ANCHOR as ANCHOR0 } from './cross-names.js?v=1490';
import { block, turned, alongY, at, merge, tubeAlong } from './part-geo.js?v=1490';

const V = p => p && p.isVector3 ? p : new THREE.Vector3(...p);
// 別的車（car86-lab.js）可以傳自己的系統色、群組與錨點
export function createKit(lab, { SYS = SYS0, GROUPS = GROUPS0, ANCHOR = ANCHOR0 } = {}) {
  const root = new THREE.Group(), pool = new THREE.Group(), extra = new THREE.Group(), groups = {}, anchors = { ...ANCHOR }, flows = [], levels = []; lab.scene.add(root, extra);
  let onChange = () => {};
  const M = (g, color, { cut = false, op = 1, line = op === 1, hull } = {}) => { const m = lab.mesh(g, color, { cut, op, line, hull, parent: pool }); pool.remove(m); m.userData.base = { color, cut, op }; return m; };
  const group = n => { if (!groups[n]) { const g = groups[n] = new THREE.Group(); g.name = n; g.userData.group = n; root.add(g); if (!GROUPS[n]) console.warn('cross: 沒有登錄的群組', n); } return groups[n]; };
  const name = (o, t, en, d) => { o.userData.card = { t, en, d }; return o; };
  const anchor = n => { const a = anchors[n]; if (!a) { console.warn('cross: 沒有錨點', n); return new THREE.Vector3(); } return V(a).clone(); };
  // 沿路徑流動的光點
  function flow(pts, { sys = 'coolE', r = 0.13, color = SYS[sys].c, gap = 1.1, parent = extra } = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'), L = c.getLength(), n = Math.max(3, Math.round(L / gap)), m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color }), n), o = new THREE.Object3D(), p = new THREE.Vector3(); let a = 0;
    m.frustumCulled = false; m.raycast = () => {}; parent.add(m); c.arcLengthDivisions = 200;
    const f = { k: 0, on: true, mesh: m, curve: c, step(dt) { m.visible = f.on; if (!f.on) return false; if (dt && !f.k) { if (f.done) return false; f.done = true; } else f.done = false; a = ((a + f.k * dt / L) % 1 + 1) % 1; for (let i = 0; i < n; i++) { c.getPointAt((a + i / n) % 1, p); o.position.copy(p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; return true; } };
    f.step(0); flows.push(f); return f; }
  const tubeLine = (pts, r, color, op = 0.22) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'), Math.max(24, pts.length * 14), r, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.raycast = () => {}; extra.add(m); return m; };
  // 容器裡的液體：把內腔切到液面高度，背面平塗當作液面
  function level(g, color, y0, y1) {
    const pl = new THREE.Plane(new THREE.Vector3(0, -1, 0), y1), o = new THREE.Group(), mk = (side, op) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side, transparent: op < 1, opacity: op, clippingPlanes: [pl], depthWrite: op === 1 })); m.raycast = () => {}; m.userData.keep = true; o.add(m); return m; };
    mk(THREE.BackSide, 1); mk(THREE.FrontSide, 0.72); const v = { mesh: o, y: y1, set(k) { v.y = y0 + (y1 - y0) * Math.max(0, Math.min(1, k)); pl.constant = v.y; } }; v.set(1); levels.push(v); return v; }

  // ---------- 外觀：分色／實際、聚焦（其他系統淡成幾乎透明） ----------
  const ghost = new THREE.MeshBasicMaterial({ color: '#8793a1', transparent: true, opacity: 0.07, depthWrite: false }), sysMat = {};
  const sysOf = n => (GROUPS[n] || ['body'])[0], matSys = (s, cut) => { const c = SYS[s].c; return cut ? lab.matCut(c) : lab.mat(c); };
  const BACK = /^(body\.|wheel\.)/;   // 淡影只留地板、副車架與車輪當位置參考；其他沒聚焦的直接不畫，免得疊成一團
  function paint(look, focus, back = true) {   // focus：null＝全部；陣列＝系統名或群組名
    for (const [n, g] of Object.entries(groups)) { const s = sysOf(n), on = !focus || focus.includes(s) || focus.includes(n) || n === 'chk.mark'; g.userData.on = on; g.visible = on || back && BACK.test(n);
      g.traverse(m => { if (m.userData.keep) { m.visible = on; return; } if (!m.isMesh || m.userData.line || !m.userData.base) return; const b = m.userData.base; if (!m.userData.real) m.userData.real = m.material;
        m.material = !on ? ghost : look === 'sys' && b.op === 1 ? matSys(s, b.cut) : m.userData.real; m.castShadow = m.receiveShadow = on && b.op === 1; m.renderOrder = on ? 0 : -1;
        for (const c of m.children) if (c.userData.line || !c.userData.base && c.isMesh) c.visible = on; }); }
    ghost.color.set(document.documentElement.dataset.mode === 'dark' ? '#c3ccd8' : '#8793a1'); lab.dirty(); }

  // 模型晚載入、材質換過時重新登記；正在淡化的先還原，不然會把淡化的材質當成原本的
  function forget() { root.traverse(m => { if (!m.isMesh) return; if (m.material === ghost && m.userData.real) m.material = m.userData.real; delete m.userData.real; }); }

  // ---------- 點零件 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); ray.layers.enable(1);   // 第 1 層：合併繪製時藏起來的原件（car86-batch.js）
  function pick(e) { const c = lab.renderer.domElement, r = c.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, lab.camera);
    for (const h of ray.intersectObject(root, true)) { let card = null, g = null, vis = true; for (let x = h.object; x && x !== root; x = x.parent) { if (!x.visible) vis = false; if (!card && x.userData.card) card = x.userData.card; if (x.userData.group) g = x; }
      if (!vis || !g || !g.userData.on || h.object.userData.line) continue; const G = GROUPS[g.name]; return { group: g.name, sys: G && G[0], ...(card || { t: G[1], en: G[2], d: G[3] }), obj: h.object, point: h.point }; }
    return null; }

  const kit = { THREE, M, group, name, flow, level, anchor, dirty: () => lab.dirty(), changed: () => onChange(), scene: root };
  return { kit, root, extra, groups, anchors, flows, tubeLine, paint, forget, pick, set onChange(f) { onChange = f; }, setAnchors: a => Object.assign(anchors, a || {}),
    step(dt) { let mv = false; for (const f of flows) if (f.step(dt)) mv = mv || f.k !== 0; return mv; } };
}

// 佔位方塊：正式模型完成前用。d：[[群組, 'b' 方塊｜'z' 橫放圓柱（軸 z）｜'p' 管, 參數, 顏色, { spin }]…]
export function placeholder(kit, d, anchors = {}) {
  const parts = {}, spins = [];
  for (const [n, t, a, c, o = {}] of d) { const g = parts[n] = kit.group(n); let m;
    if (t === 'b') { const [x0, y0, z0, x1, y1, z1] = a; m = kit.M(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, { op: o.op || 1 }); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
    else if (t === 'z') { const [x, y, r, z0, z1] = a; m = kit.M(new THREE.CylinderGeometry(r, r, z1 - z0, o.n || 28).rotateX(Math.PI / 2), c, { op: o.op || 1 }); m.position.set(x, y, (z0 + z1) / 2); }
    else m = kit.M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a.p.map(V), false, 'centripetal'), 40, a.r, 10), c);
    g.add(m); if (o.spin) spins.push([m, o.spin]); }
  return { parts, anchors, update(s) { for (const [m, k] of spins) m.rotation.z = s.ang[k]; } };
}

// 半透明水壺：吹塑壺身、螺蓋、上下限刻線、會升降的液體。c 底面中心，w × h × d；回傳 { g, set(0–1), cap 蓋頂座標, yMin, yMax }
export function tank(kit, { c: [x, y, z], w, h, d, color, cap = '#2c323a', capR = 0.26, neck = 0.16, lo = 0.3, hi = 0.8, face = [-1, 0] }) {
  const g = new THREE.Group(), t = 0.05, y0 = y + t, y1 = y + h - t; g.position.set(0, 0, 0);
  const body = kit.M(block(w, h, d, Math.min(w, d) * 0.22, 0.06).translate(x, y + h / 2, z), '#dfe8ee', { op: 0.34, line: false }), hull = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d), 30).translate(x, y + h / 2, z), new THREE.LineBasicMaterial({ color: '#8b98a6', transparent: true, opacity: 0.55 })); hull.raycast = () => {};
  const ribs = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU_; return new THREE.CylinderGeometry(0.02, 0.02, 0.15, 6).toNonIndexed().translate(Math.cos(a) * capR, 0.08, Math.sin(a) * capR); });
  const lid = kit.M(at(merge(alongY(turned([[0, 0], [capR, 0], [capR, 0.14], [capR * 0.86, 0.18], [0, 0.18]], 0.02, { n: 28 })), ...ribs), x, y + h + neck, z), cap), nk = kit.M(at(alongY(turned([[0, 0], [capR * 0.8, 0], [capR * 0.8, neck], [0, neck]], 0.01, { n: 24 })), x, y + h - 0.02, z), '#dfe8ee', { op: 0.5, line: false });
  const yMin = y + h * lo, yMax = y + h * hi, [fx, fz] = face, marks = [yMin, yMax].map(v => new THREE.BoxGeometry(fx ? 0.02 : w * 0.4, 0.025, fx ? d * 0.4 : 0.02).translate(x + fx * (w / 2 + 0.01), v, z + fz * (d / 2 + 0.01)).toNonIndexed());
  const mk = kit.M(merge(...marks), '#e03131', { line: false }), liq = kit.level(block(w - 2 * t, h - 2 * t, d - 2 * t, Math.min(w, d) * 0.2, 0.05).translate(x, y + h / 2, z), color, y0, yMax); g.add(liq.mesh, body, nk, lid, mk, hull); hull.userData.keep = true;
  return { g, set: k => liq.set(k), cap: [x, y + h + neck + 0.18, z], yMin, yMax, liq }; }
const TAU_ = Math.PI * 2;
