// 原理圖鑑｜AE86 車殼與內裝（可開關的一層）。模型來源與授權寫在 js/data/ae86-body-data.js 開頭，頁面「更多 → 來源」也要列
// createBody(THREE, matFor) → { g, part, wheelGeos, set }；座標同 CAR86.md（1 單位＝100 mm，原點前軸中心落地點，+x 車尾，+z 左側）
//   matFor(name)：paint 白漆、black 黑漆、trim 飾條、glass 玻璃、lens 燈罩、chrome、dark、belt、cabin、cabin2、seat；輪子另有 tyre、rim、disc
//   set({ hood, doorL, doorR, hatch, pop })：0 關 … 1 開；part.xxx 是各部件的群組，可以整個隱藏（例如拿掉葉子板看懸吊）
import { GEOS, DATA } from '../data/ae86-body-data.js?v=1500';
const HINGE = { hood: [5.0, 8.85, 0], doorL: [5.7, 0, 7.4], doorR: [5.7, 0, -7.4], hatch: [21.9, 12.35, 0], popL: [-5.75, 6.75, 0], popR: [-5.75, 6.75, 0] };
export function createBody(THREE, matFor) {
  const bin = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)).buffer;
  const geo = k => { const d = GEOS[k], p = new Uint16Array(bin, d.at, d.v * 3), n = new Int8Array(bin, d.at + d.v * 6, d.v * 4), i = new Uint16Array(bin.slice(d.at + d.v * 10, d.at + d.v * 10 + d.t * 6)), P = new Float32Array(d.v * 3), N = new Float32Array(d.v * 3);
    for (let v = 0; v < d.v; v++) for (let a = 0; a < 3; a++) { P[3 * v + a] = d.min[a] + p[3 * v + a] * d.step[a]; N[3 * v + a] = n[4 * v + a] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(i, 1)); return g; };
  const g = new THREE.Group(), part = {}, wheelGeos = {}, st = { hood: 0, doorL: 0, doorR: 0, hatch: 0, pop: 1 };
  for (const k in GEOS) { const [p, m] = k.split('.'), q = geo(k);
    if (p === 'wheel') { q.translate(0, -3.114, -7.1); wheelGeos[m] = q; continue; }   // 左前輪，輪心移到原點；右側輪子繞 y 轉 180°
    let G = part[p]; if (!G) { G = part[p] = new THREE.Group(); G.name = p; const h = HINGE[p] || [0, 0, 0]; G.position.set(...h); G.userData.hinge = h; g.add(G); }
    const h = G.userData.hinge; q.translate(-h[0], -h[1], -h[2]); const mesh = new THREE.Mesh(q, matFor(m)); mesh.name = k; G.add(mesh); }
  function set(o = {}) { Object.assign(st, o);
    part.hood.rotation.z = -0.95 * st.hood; part.doorL.rotation.y = -1.1 * st.doorL; part.doorR.rotation.y = 1.1 * st.doorR; part.hatch.rotation.z = 0.85 * st.hatch;
    for (const p of [part.popL, part.popR]) { const c = 1 - st.pop; p.rotation.z = 0.96 * c; p.position.set(-5.75 + 0.5 * c, 6.75 + 0.09 * c, 0); } return st; }   // 收起來時往後靠，蓋板才貼到引擎蓋
  set(); return { g, part, wheelGeos, set, state: st };
}
