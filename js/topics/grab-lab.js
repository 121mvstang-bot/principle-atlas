// 原理圖鑑｜把 grab.js 接到自己寫渲染迴圈的頁面（無人機元件頁）。樣子同 lab-kit：滑過發光、換步後可以抓的零件閃兩下、第一次用之前有箭頭
//   const G = grabLab({ view, renderer, scene, camera, active, reduce, dirty });  G.add({ on, objs, kind, at, dir, r, move … })；欄位見 grab.js
//   每幀呼叫 G.tick(dt)，換步時呼叫 G.reset()；回傳 true 表示還在動，要繼續重畫
//   proxy(幾何, 父物件)：看不見、但抓得到也會發光的形狀（零件太細，或被貼圖蓋住的時候用）
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import { createGrab, createGlow } from './grab.js?v=1500';
const inv = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
// 細一點的雙向弧形箭頭（半徑 1，繞 +y），不蓋住底下的零件
const arcGeo = turn => PG.merge([1, -1].map(s => PG.merge(new THREE.TorusGeometry(1, 0.028, 8, 18, 0.5).rotateX(-Math.PI / 2), new THREE.ConeGeometry(0.095, 0.21, 18).translate(0, 0.1, 0).rotateX(-Math.PI / 2).translate(1, 0, 0).rotateY(0.5)).rotateY(s > 0 ? 0.12 : 0).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, s)))).rotateY(turn);
export function proxy(g, parent, order = 6) { const m = new THREE.Mesh(g, inv); m.renderOrder = order; m.castShadow = m.receiveShadow = false; m.userData.noLod = true; parent.add(m); return m; }
export function grabLab({ view, renderer, scene, camera, active, reduce = false, dirty = () => {}, even = false }) {
  const cv = renderer.domElement, lab = { renderer, scene, camera, active, dirty, reduce, evenGlow: even, label: () => ({ on: false, at: new THREE.Vector3() }) }, G = createGrab(lab), fl = createGlow(dirty, { even });
  let t = -1, idle = true; const stop = () => { if (t >= 0.9) fl.set(null); t = -1; };
  cv.addEventListener('pointerdown', stop, true);
  const v = new THREE.Vector3(), px = p => { v.copy(p).project(camera); const r = cv.getBoundingClientRect(); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
  const api = { add(o) { const h = G.add({ tip: '', arrow: true, ...o }); if (h.arrow && h.kind === 'rot') h.arrow.geometry = arcGeo(o.turn || 0); return h; }, list: G.list, get dragging() { return G.dragging; },
    reset() { G.reset(); stop(); if (!reduce) t = 0; },
    tick(dt) { let mv = G.tick(dt); if (t >= 0) { const t0 = t; t += dt; if (t0 < 0.9 && t >= 0.9) fl.set(G.list.filter(h => h.on()).flatMap(h => (h.glow || h.objs)())); if (t > 0.9) { const u = (t - 0.9) / 1.1; fl.level(0.36 * Math.sin(Math.PI * (u % 1)) ** 2); if (u >= 2) stop(); } mv = true; } fl.sync(); return mv || !!G.dragging; },
    // 測試用：畫面上這一點抓得到誰、往哪個方向拖
    pickAt: (x, y) => G.pick({ clientX: x, clientY: y }), screenDir(h) { if (h.kind === 'press') return [0, 0]; const a = h.at().clone(); if (h.kind === 'rot') return [1, 0]; const p = px(a), q = px(a.clone().add(h.dir())), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } };
  (window.GRABS ||= {})[view] = api; return api;
}
