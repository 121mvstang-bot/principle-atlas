// 原理圖鑑｜引擎頁的附加零件：壓力表（刻度為貼圖）
import * as THREE from 'three';
import { lookMat } from './lab-look.js?v=1420';
import { u, cyl, at, merge, COL } from './engine-parts.js?v=1420';
export function regGauge(stage) {
  const G = new THREE.Group(); G.userData.mats = [];
  const toon = (g, c) => { const m = lookMat(c); m.userData.base = 1; G.userData.mats.push(m); const x = new THREE.Mesh(g, m), o = new THREE.Mesh(g, stage.kit.outlineMat); o.userData.outline = true; o.raycast = () => {}; x.add(o); x.userData.part = 'gauge'; G.add(x); return x; };
  const cx = 86, cy = 205, r = 20;
  toon(merge([at(cyl(3, 24, 'x', 14), 57, cy, -4), at(cyl(5, 6, 'x', 6), 50, cy, -4)]), COL.brass); toon(at(cyl(r, 9, 'z', 40), cx, cy, -4), COL.steel);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let key = '';
  // dial(刻度上限, 每格, 綠色範圍 [a, b])：只在換小步時重畫
  function dial(max = 12, st = 1, band = null) { const k = [max, st, band].join(); if (k === key) return; key = k; G.userData.max = max; const A = p => (-135 + 270 * p / max) * Math.PI / 180; g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    if (band) { g.strokeStyle = '#37b24d'; g.lineWidth = 20; g.beginPath(); g.arc(128, 128, 108, A(band[0]) - Math.PI / 2, A(band[1]) - Math.PI / 2); g.stroke(); } g.strokeStyle = '#17202b'; g.fillStyle = '#17202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 30px "IBM Plex Mono", monospace';
    for (let p = 0, i = 0; p <= max; p += st, i++) { const a = A(p), big = i % (max === 12 ? 3 : 5) === 0; g.lineWidth = big ? 7 : 3; g.beginPath(); g.moveTo(128 + Math.sin(a) * 118, 128 - Math.cos(a) * 118); g.lineTo(128 + Math.sin(a) * (big ? 96 : 104), 128 - Math.cos(a) * (big ? 96 : 104)); g.stroke(); if (big) g.fillText(p, 128 + Math.sin(a) * 72, 128 - Math.cos(a) * 72); } g.font = '24px sans-serif'; g.fillText('bar', 128, 176); if (t) t.needsUpdate = true; }
  let t = null; dial();
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const fm = new THREE.MeshBasicMaterial({ map: t }); fm.userData.base = 1; const face = new THREE.Mesh(new THREE.CircleGeometry(u(r - 1.6), 40), fm); face.position.set(u(cx), u(cy), u(0.8)); G.add(face); G.userData.mats.push(fm);
  const nd = new THREE.Mesh(new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(u(-1.1), u(-4)); s.lineTo(u(1.1), u(-4)); s.lineTo(u(0.4), u(15)); s.lineTo(u(-0.4), u(15)); s.closePath(); return s; })()), new THREE.MeshBasicMaterial({ color: '#e03131' })); nd.position.set(u(cx), u(cy), u(1.4)); G.add(nd); G.userData.needle = nd; nd.rotation.z = 112 * Math.PI / 180;
  const pk = new THREE.Mesh(nd.geometry, new THREE.MeshBasicMaterial({ color: '#8b98a6' })); pk.position.set(u(cx), u(cy), u(1.2)); G.add(pk);   // 灰針：這一次到過的最高點
  const rot = p => (135 - 270 * Math.min(1, Math.max(0, p / G.userData.max))) * Math.PI / 180; G.userData.set = (p, peak) => { nd.rotation.z = rot(p); pk.visible = peak > p + 0.15; if (pk.visible) pk.rotation.z = rot(peak); }; G.userData.dial = dial;
  stage.reg('gauge', G, stage.root, [90, 0, 0]);
}
