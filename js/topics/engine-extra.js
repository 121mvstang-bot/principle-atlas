// 原理圖鑑｜引擎頁的附加零件：壓力表（刻度為貼圖）
import * as THREE from 'three';
import { u, cyl, at, merge, COL } from './engine-parts.js?v=1270';
export function regGauge(stage) {
  const G = new THREE.Group(); G.userData.mats = [];
  const toon = (g, c) => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: stage.kit.gradientMap }); m.userData.base = 1; G.userData.mats.push(m); const x = new THREE.Mesh(g, m), o = new THREE.Mesh(g, stage.kit.outlineMat); o.userData.outline = true; o.raycast = () => {}; x.add(o); x.userData.part = 'gauge'; G.add(x); return x; };
  const cx = 86, cy = 205, r = 20;
  toon(merge([at(cyl(3, 24, 'x', 14), 57, cy, -4), at(cyl(5, 6, 'x', 6), 50, cy, -4)]), COL.brass); toon(at(cyl(r, 9, 'z', 40), cx, cy, -4), COL.steel);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#17202b'; g.fillStyle = '#17202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 30px "IBM Plex Mono", monospace';
  for (let p = 0; p <= 12; p++) { const a = (-135 + 270 * p / 12) * Math.PI / 180, big = p % 3 === 0; g.lineWidth = big ? 7 : 3; g.beginPath(); g.moveTo(128 + Math.sin(a) * 118, 128 - Math.cos(a) * 118); g.lineTo(128 + Math.sin(a) * (big ? 96 : 104), 128 - Math.cos(a) * (big ? 96 : 104)); g.stroke(); if (big) g.fillText(p, 128 + Math.sin(a) * 72, 128 - Math.cos(a) * 72); } g.font = '24px sans-serif'; g.fillText('bar', 128, 176);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const fm = new THREE.MeshBasicMaterial({ map: t }); fm.userData.base = 1; const face = new THREE.Mesh(new THREE.CircleGeometry(u(r - 1.6), 40), fm); face.position.set(u(cx), u(cy), u(0.8)); G.add(face); G.userData.mats.push(fm);
  const nd = new THREE.Mesh(new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(u(-1.1), u(-4)); s.lineTo(u(1.1), u(-4)); s.lineTo(u(0.4), u(15)); s.lineTo(u(-0.4), u(15)); s.closePath(); return s; })()), new THREE.MeshBasicMaterial({ color: '#e03131' })); nd.position.set(u(cx), u(cy), u(1.4)); G.add(nd); G.userData.needle = nd; nd.rotation.z = 112 * Math.PI / 180;
  stage.reg('gauge', G, stage.root, [90, 0, 0]);
}
