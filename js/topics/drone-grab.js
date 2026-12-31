// 原理圖鑑｜分步的無人機元件頁（感測器、飛行控制、通訊、相機、圖傳、機架）共用：grab-lab.js 加上「只在這一步」、推滑桿、做對了閃綠光
// const G = droneGrab({ view, renderer, scene, camera, controls, info, active })
//   G.add(步驟或 [步驟…], { id, kind, objs, at, dir, r, pad, start, move, end, on })：欄位同 grab.js
//   G.slide('滑桿 id', 變化量)、G.set('滑桿 id', 值)、G.pick('分段按鈕 id', 值)：改說明欄的控制項，數字和圖表跟著走
//   G.ok(物件…)：做對了，零件閃綠光；G.enter(步驟)：換步時呼叫；G.tick(dt)：每幀，畫圖之前
import * as THREE from 'three';
import { grabLab, proxy } from './grab-lab.js?v=1470';
export { proxy };
export function droneGrab({ view, renderer, scene, camera, controls, info, active }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, L = grabLab({ view, renderer, scene, camera, active, reduce }), cv = renderer.domElement; let step = 0, ok = null; window.GRABS[view].camera = camera;
  cv.addEventListener('touchmove', e => { if (L.dragging) e.preventDefault(); }, { passive: false });
  const fire = (el, x) => { const a = +el.min, b = +el.max, s = +el.step || 1; x = Math.min(b, Math.max(a, x)); el.value = Math.round((x - a) / s) * s + a; el.dispatchEvent(new Event('input', { bubbles: true })); }, acc = {}, el = id => info.querySelector('#' + id);
  const G = { get dragging() { return !!L.dragging; }, val: id => el(id) ? +el(id).value : 0,
    add(k, o) { const f = o.on, K = [].concat(k); return L.add({ ...o, on: () => active() && K.includes(step) && (!f || f()) }); },
    slide(id, d) { const e = el(id); if (!e) return; const c = acc[id] = acc[id] && Math.abs(acc[id].v - e.value) < 1e-9 ? acc[id] : { x: +e.value }; c.x = Math.min(+e.max, Math.max(+e.min, c.x + d)); fire(e, c.x); c.v = +e.value; },
    set(id, x) { const e = el(id); if (e) fire(e, x); }, pick(id, val) { const b = info.querySelector(`#${id} [data-v="${val}"]`); if (b) b.click(); },
    ok(...objs) { if (ok) ok.end(); const M = [], mat = new THREE.MeshBasicMaterial({ color: '#2fbf55', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); for (const o of objs) o.traverseVisible(m => { if (m.isMesh && !m.userData.glow && m.material.colorWrite && m.material.isMeshStandardMaterial) M.push(m); });
      const H = M.map(m => { const g = new THREE.Mesh(m.geometry, mat); g.raycast = () => {}; g.userData.glow = g.userData.noLod = true; g.renderOrder = 7; m.add(g); return g; }); let t = 0; ok = { step(dt) { t += dt; mat.opacity = 0.55 * Math.sin(Math.min(1, t / 1.3) * Math.PI) ** 2; if (t > 1.3) ok.end(); }, end() { H.forEach(g => g.removeFromParent()); mat.dispose(); ok = null; } }; },
    enter(k) { step = k; if (ok) ok.end(); L.reset(); },
    tick(dt) { const mv = L.tick(dt); if (ok) ok.step(dt); return mv || !!ok; } };
  return G;
}
