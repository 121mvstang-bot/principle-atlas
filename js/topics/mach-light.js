// 原理圖鑑｜陸上動力頁（曳引機、汽車）共用：均勻打光＋地面柔和陰影
// 12/11 使用者：模型有一邊偏暗，希望四面都亮，下方有陰影。
// 打光：天光（上白下淺灰）＋ 四個方向的斜上方平行光（主光稍強），toon 三階材質在四個側面都落在亮階。
// 陰影：不用 shadow map（手機吃不消），在車底放一片徑向漸層的半透明平面（contact shadow），跟著車身移動。
import * as THREE from 'three';

export function evenLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe3ea, 1.5));
  const L = [[1.0, [8, 12, 9]], [0.75, [-8, 11, 9]], [0.75, [8, 11, -9]], [0.75, [-8, 11, -9]]];
  for (const [k, p] of L) { const d = new THREE.DirectionalLight(0xffffff, k); d.position.set(...p); scene.add(d); }
}

let tex = null;
function shadowTex() {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(20,26,34,0.55)'); r.addColorStop(0.55, 'rgba(20,26,34,0.28)'); r.addColorStop(1, 'rgba(20,26,34,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// parent：跟著移動的群組（車身）；x, z：中心；y：地面高度（parent 座標）；w（沿 x）、d（沿 z）：大小
export function contactShadow(parent, { x = 0, y = 0, z = 0, w = 30, d = 18, opacity = 1 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.02, z); m.renderOrder = -1; m.name = 'contact-shadow';
  m.userData.noPick = true; m.raycast = () => {};   // 不參與零件點選
  parent.add(m);
  return m;
}
