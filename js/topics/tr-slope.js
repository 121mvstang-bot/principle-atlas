// 原理圖鑑｜曳引機 6.2 斜坡上的穩定（12/23）：把 ballast-model.js（lab-kit 格式的從車後看模型）接到曳引機的場景
// 整台教具暫時藏起來，換成可以調輪距、會隨坡度傾斜與翻倒的小模型；車頭朝 +x，鏡頭從車後（−x）看。
import * as THREE from 'three';
import { createBallast, tipAngle, upLoad, VEH } from './ballast-model.js?v=1450';

export { tipAngle };
export const upN = (track, slope) => upLoad(track, slope) * VEH.m * VEH.share * 9.81;   // 上坡側後輪的荷重（N）
// host：{ scene, veh, toon(顏色, 參數), hull(幾何), outline() 描邊材質, UNIT, x 後軸位置, ground 地面高度 }
export function createSlope(host) {
  const s = { tab: 'trk', bal: 0, pull: 0, track: 1.4, slope: 0 }, labs = [], mats = {}, root = new THREE.Group(), v = new THREE.Vector3();
  root.visible = false; root.position.set(host.x, host.ground, 0); root.rotation.y = -Math.PI / 2; root.scale.setScalar(1 / (3 * host.UNIT)); host.scene.add(root);
  const line = host.outline(), mat = (c, op = 1) => mats[c + op] ||= host.toon(c, op < 1 ? { transparent: true, opacity: op } : {});
  const lab = { scene: root, mat,
    mesh(g, c, { op = 1, line: ln = op === 1, parent = root, hull } = {}) { const m = new THREE.Mesh(g, mat(c, op)); m.raycast = () => {}; if (ln) { const l = new THREE.Mesh(hull || host.hull(g), line); l.raycast = () => {}; l.userData.line = true; m.add(l); } parent.add(m); return m; },
    label(t, at) { const L = { at, on: true, t, set(x) { L.t = x; } }; labs.push(L); return L; }, drag() {} };
  const B = createBallast(lab, root, s);
  const seen = o => { for (; o && o !== root; o = o.parent) if (!o.visible) return false; return true; };
  let busy = 0, key = '';
  return { s, ground: () => [B.g.children[0].children[0]],
    show(on) { if (root.visible === on) return; root.visible = on; host.veh.visible = !on; busy = 3; },
    // 回傳：還在動（要繼續重畫）
    tick(dt) { if (!root.visible) return false; const k = s.track + '|' + s.slope; if (k !== key) { key = k; busy = 3; } if (busy <= 0) return false; busy -= dt; B.tick(dt, Math.min(1, dt * 7)); return true; },
    labels() { return labs.filter(L => L.on && L.t && seen(L.at)).map(L => { L.at.getWorldPosition(v); return [L.t, host.veh.worldToLocal(v).toArray()]; }); } };
}
