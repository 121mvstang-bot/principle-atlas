// 原理圖鑑｜曳引機第三批 CAD 零件（12/22）：PTO、鼓式煞車、液壓泵／閥／油缸、轉向。幾何見 tr-cad.js loadMisc()，資料 js/data/misc-cad.js
// 整車先用程序幾何，畫面出來後才在背景下載，或進到用得到的小節時立刻下載；載入失敗時保留程序幾何。
// 各零件由原本建立它的模組換上（tr-trc.js、tr-trd.js、tr-tre.js 的 onMisc(K)；油缸、活塞、曲柄、蝸桿在 tractor-lab.js useMisc），這裡只放共用工具 K：
//   K.swap(mesh, 名稱, o)：同一個網格換幾何與描邊（材質、系統、剖切面、點選分組都不變）
//   K.put(父群組, 名稱, o)：新增零件網格；K.drop(...網格)：移除程序零件；K.trim(mesh, 判斷)：刪掉原模型網格的一部分三角形
//   o：{ col 顏色（預設用資料檔的顏色，null = 不變）, pid、sub 零件卡, left 用左側鏡像, sys, outline: false 不描邊, pick: false 不能點, geo 直接給幾何 }
import * as THREE from 'three';
import { weld } from './tr-cad.js?v=1330';

export const MISC_STEPS = new Set([9, 15, 16, 10, 17, 11, 12]);   // 3.4、3.6、4.1–4.3、5.1、5.2：打開時立刻下載

// 先把幾何與描邊都解好（分段做，不卡畫面）；任何一件失敗就整批不換
export async function prepare(cad) {
  const hulls = new Map(), hull = g => { let h = hulls.get(g); if (!h) hulls.set(g, h = weld(g)); return h; };
  let t = performance.now();
  for (const n of cad.names) {
    hull(cad.geometry(n)); if (cad.part(n).mirror_left) hull(cad.mirror(n));
    if (performance.now() - t > 10) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
  }
  return hull;
}

// ctx：{ M, drop(mesh) → 從系統清單移除, tint(材質, 色), hullGeo(幾何, 統一繞向), root() → 車身群組 }
export function kit(cad, hull, ctx) {
  const geoOf = (n, o) => o.geo || (o.left ? cad.mirror(n) : cad.geometry(n));
  const tag = (m, o) => { if (o.pid) { m.userData.pid = o.pid; m.userData.sub = o.sub; } if (o.pick === false) m.raycast = () => {}; return m; };
  const hullOf = m => m.children.find(c => c.isMesh && c !== m.userData.pkOv && c.material && c.material.isShaderMaterial);
  const K = {
    cad, hull,
    swap(m, n, o = {}) {
      const g = geoOf(n, o), h = hullOf(m); m.geometry = g; if (h) h.geometry = hull(g); if (m.userData.pkOv) m.userData.pkOv.geometry = g;
      if (o.col !== null) ctx.tint(m.userData.mat0 || m.material, o.col || cad.part(n).color); return tag(m, o);
    },
    put(par, n, o = {}) {
      const g = geoOf(n, o), m = ctx.M(g, o.col || cad.part(n).color, o.sys || 'drive', o.outline === false ? { outline: false } : { hull: hull(g) });
      m.name = 'cad_' + n; par.add(m); return tag(m, o);
    },
    drop(...ms) { for (const m of ms.flat()) if (m) { m.removeFromParent(); m.traverse(x => { if (x.isMesh) { ctx.drop(x); x.geometry.dispose(); } }); } },
    // 三角形碰到盒子（車身座標 [x0, y0, z0, x1, y1, z1]）
    hits(boxes) { const B = boxes.map(b => new THREE.Box3(new THREE.Vector3(...b.slice(0, 3)), new THREE.Vector3(...b.slice(3)))), t = new THREE.Triangle(); return v => { t.set(...v); return B.some(b => b.intersectsTriangle(t)); }; },
    // test(三個頂點的車身座標) → true 就刪掉這個三角形
    // keepClosed：刪掉的三角形另存成一片蓋板，剖切關閉或駕駛模式時補回來
    trim(m, test, keepClosed) {
      m.updateWorldMatrix(true, false); const mw = ctx.root().matrixWorld.clone().invert().multiply(m.matrixWorld), g = m.geometry, p = g.attributes.position, n = g.index ? g.index.count : p.count, keep = [], cutT = [], v = [0, 1, 2].map(() => new THREE.Vector3());
      for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(k => (g.index ? g.index.getX(i + k) : i + k)); t.forEach((j, k) => v[k].fromBufferAttribute(p, j).applyMatrix4(mw)); (test(v) ? cutT : keep).push(...t); }
      if (keep.length === n) return m; 
      if (keepClosed) { const c = g.clone(); c.setIndex(cutT); const lid = ctx.M(c, m.userData.mat0, m.userData.sys, { hull: ctx.hullGeo(c, true) });
        lid.position.copy(m.position); lid.quaternion.copy(m.quaternion); lid.scale.copy(m.scale); lid.userData.key = m.userData.key; lid.userData.cutCloser = true; lid.visible = false; m.parent.add(lid); }
      if (!keep.length) return K.drop(m);
      const out = g.clone(); out.setIndex(keep); m.geometry = out; const h = hullOf(m); if (h) h.geometry = ctx.hullGeo(out, true); return m;
    },
  };
  return K;
}
