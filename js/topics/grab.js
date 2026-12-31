// 原理圖鑑｜直接拖 3D 零件（全站共用）
// createGlow：把零件疊一層橘光。lab-kit 的 lab.drag 自動用它（滑過發光、換步時閃兩下提示哪裡可以抓）
// createGrab：任何視角都順手的拖曳，拖曳量用畫面上的投影換算；把手旁有箭頭與提示。用法見 cross-play.js
// add({ on, objs, kind: 'rot'｜'lin'｜'press'｜'free'（只給 dx、dy 像素）, at, dir, r 箭頭大小, pad 加大可點範圍, tip, start, move(差量, 總量, dx, dy), end(總量), glow() 發光的零件（省略＝objs）, arrow: true 沒有 tip 也畫箭頭 })
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
const V = (...p) => new THREE.Vector3(...p), HOT = '#ff7a1a';
const cone = PG.merge(new THREE.ConeGeometry(0.17, 0.36, 18).translate(0, 0.18, 0)), linG = PG.merge([1, -1].map(s => PG.merge(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 12).translate(0, 0.45 * 1, 0), cone.clone().translate(0, 0.7, 0)).rotateX(s > 0 ? 0 : Math.PI)));
const rotG = PG.merge([1, -1].map(s => PG.merge(new THREE.TorusGeometry(1, 0.05, 8, 18, 0.62).rotateX(-Math.PI / 2), cone.clone().rotateX(-Math.PI / 2).translate(1, 0, 0).rotateY(0.62)).rotateY(s > 0 ? 0.2 : 0).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, s))));   // 繞 +y 的雙向弧形箭頭
// userData.glowI：陣列網格（InstancedMesh，例如皮帶）也要發光的，由該頁自己標
// even：先寫深度、再只染最前面那一層；同一個網格裡疊在一起的面（貼紙、束帶）不會被染兩次
export function createGlow(dirty, { through = false, alt = '', even = false } = {}) {   // through：被擋住的零件也看得到光；alt：本來就是橘紅色的零件改用這個顏色發光
  const M = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.27, depthWrite: false, depthTest: !through, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), over = [], cutA = new Map(), cutB = new Map(), M2 = alt ? M.clone() : null; if (M2) M2.color.set(alt);
  const PRE = even && !through ? M.clone() : null; if (PRE) { PRE.colorWrite = false; PRE.depthWrite = true; M.depthFunc = THREE.EqualDepth; if (M2) M2.depthFunc = THREE.EqualDepth; }
  const hsl = {}, warm = m => { if (!M2 || !m.material.color) return false; m.material.color.getHSL(hsl, THREE.SRGBColorSpace); return hsl.s > 0.5 && hsl.l > 0.25 && (hsl.h < 0.11 || hsl.h > 0.97); };
  const matOf = m => { const B = warm(m) ? M2 : M, c = m.material.clippingPlanes; if (!c || !c.length) return B; const cut = B === M ? cutA : cutB; if (!cut.has(c)) { const k = B.clone(); k.depthFunc = THREE.LessEqualDepth; k.clippingPlanes = c; k.clipIntersection = m.material.clipIntersection; k.side = THREE.DoubleSide; /* 切面是背面，也要亮 */ cut.set(c, k); } return cut.get(c); };
  return { set(objs) { for (const g of over) g.removeFromParent(); over.length = 0; const L = new Set(); if (objs) for (const o of objs) o.traverseVisible(m => { if (m.isMesh && (!m.isInstancedMesh || m.userData.glowI) && !m.userData.line && !m.userData.glow && (m.material.isMeshStandardMaterial || m.material.isMeshToonMaterial)) L.add(m); });
      for (const m of L) { const g = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, matOf(m), m.count) : new THREE.Mesh(m.geometry, matOf(m)); if (m.isInstancedMesh) g.instanceMatrix = m.instanceMatrix; g.raycast = () => {}; g.userData.glow = g.userData.noLod = true; g.renderOrder = Math.max(3, m.renderOrder); g.frustumCulled = m.frustumCulled; m.add(g); over.push(g);
        if (PRE && !m.isInstancedMesh && (g.material === M || g.material === M2)) { const d = new THREE.Mesh(m.geometry, PRE); d.raycast = () => {}; d.userData.glow = d.userData.noLod = true; d.renderOrder = g.renderOrder; g.renderOrder += 0.5; m.add(d); over.push(d); } } dirty(); },
    level(v) { M.opacity = v; if (M2) M2.opacity = Math.min(1, v * 1.35); for (const k of cutA.values()) k.opacity = v; for (const k of cutB.values()) k.opacity = Math.min(1, v * 1.35); }, sync() { for (const g of over) if (g.parent && g.geometry !== g.parent.geometry) g.geometry = g.parent.geometry; }, get n() { return over.length; } };
}
export function createGrab(lab) {
  const cv = lab.renderer.domElement, L = [], ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), arM = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.95, depthTest: false });
  let cur = null, hot = null, t = 0; const seen = x => { for (; x; x = x.parent) if (!x.visible) return false; return true; };
  function add(o) { const h = { kind: 'lin', r: 1, pad: 0, used: false, ...o }; h.arrow = null; if (o.kind !== 'press' && (o.tip || o.arrow)) { h.arrow = new THREE.Mesh((o.kind === 'rot' ? rotG : linG).clone().rotateY(o.turn || 0), arM); h.arrow.visible = false; h.arrow.renderOrder = 20; h.arrow.userData.noLod = true; h.arrow.raycast = () => {}; lab.scene.add(h.arrow); } h.lab = lab.label(o.tip || '', V(), 'hy-grab'); if (h.pad) { h.hit = new THREE.Mesh(new THREE.SphereGeometry(h.pad, 10, 8)); h.hit.visible = false; lab.scene.add(h.hit); } L.push(h); return h; }
  const GL = createGlow(() => lab.dirty(), { even: !!lab.evenGlow }), glow = h => { if (hot === h) return; hot = h; GL.set(h ? (h.glow || h.objs)() : null); };
  const aim = e => { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, lab.camera); };
  const px = p => { const q = p.clone().project(lab.camera), r = cv.getBoundingClientRect(); return [(q.x + 1) / 2 * r.width + r.left, (1 - q.y) / 2 * r.height + r.top]; };
  function pick(e) { aim(e); let best = null, bd = 1e9; for (const h of L) { if (!h.on()) continue; const hits = ray.intersectObjects(h.objs(), true).filter(x => seen(x.object)); if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = h; } if (h.hit) { h.hit.position.copy(h.at()); h.hit.updateMatrixWorld(); const q = ray.intersectObject(h.hit)[0]; if (q && q.distance < bd) { bd = q.distance; best = h; } } } return best; }
  cv.addEventListener('pointerdown', e => { if (e.button || !lab.active()) return; const h = pick(e); if (!h) return; e.stopImmediatePropagation(); try { cv.setPointerCapture(e.pointerId); } catch { /* 模擬事件沒有指標 */ } cur = { h, x: e.clientX, y: e.clientY, sum: 0 }; h.used = true; glow(h); cv.style.cursor = 'grabbing'; if (h.start) h.start(); lab.dirty(); }, true);
  cv.addEventListener('pointermove', e => { if (!lab.active()) return; if (!cur) { if (e.buttons || e.pointerType === 'touch') return; const h = pick(e); glow(h); if (h) { cv.style.cursor = 'grab'; e.stopImmediatePropagation(); } else cv.style.cursor = ''; return; }
    e.stopImmediatePropagation(); const h = cur.h, a = h.at(), dx = e.clientX - cur.x, dy = e.clientY - cur.y; let d = 0;
    if (h.kind === 'rot') { const c = px(a), n = h.dir(), s = Math.sign(n.dot(lab.camera.position.clone().sub(a))) || 1, A0 = Math.atan2(-(cur.y - c[1]), cur.x - c[0]), A1 = Math.atan2(-(e.clientY - c[1]), e.clientX - c[0]); d = A1 - A0; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; d *= s; }
    else if (h.kind === 'lin') { const p0 = px(a), p1 = px(a.clone().add(h.dir())), u = [p1[0] - p0[0], p1[1] - p0[1]], l = Math.max(64, u[0] ** 2 + u[1] ** 2); d = (dx * u[0] + dy * u[1]) / l; }
    cur.x = e.clientX; cur.y = e.clientY; cur.sum += d; if (h.move) h.move(d, cur.sum, dx, dy); lab.dirty(); }, true);
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, e => { if (!cur) return; e.stopImmediatePropagation(); const h = cur.h, s = cur.sum; cur = null; cv.style.cursor = ''; if (e.pointerType === 'touch') glow(null); if (h.end) h.end(s); lab.dirty(); }, true);
  cv.addEventListener('pointerleave', () => { if (!cur) glow(null); });
  const up = V(0, 1, 0), q = new THREE.Quaternion();
  return { add, pick, list: L, get dragging() { return cur && cur.h; }, reset() { glow(null); for (const h of L) h.used = false; },
    tick(dt) { t += dt; GL.sync(); let mv = false; if (hot && !hot.on()) glow(null); for (const h of L) { const on = h.on(), idle = on && !h.used; h.lab.on = idle && !!h.tip; if (on) h.lab.at.copy(h.tipAt ? h.tipAt() : h.at()); if (h.arrow) { h.arrow.visible = idle; if (idle) { h.arrow.position.copy(h.arrowAt ? h.arrowAt() : h.at()); h.arrow.quaternion.copy(q.setFromUnitVectors(up, h.dir().clone().normalize())); h.arrow.scale.setScalar(h.r * (1 + 0.07 * Math.sin(t * 4))); } } if (idle && !lab.reduce) mv = true; } return mv; } };
}
