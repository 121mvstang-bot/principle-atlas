// 原理圖鑑｜無人機元件頁（馬達、電變、電池…）共用的外觀：攝影棚光、材質、描邊、地面陰影。
// 各頁原本自己寫的 gradientMap／outlineMat／toon／M 改成從這裡拿，其餘程式不用動：
//   const K = droneKit(renderer, scene, { c: [0, 0, 0], r: 0.9, y: -0.4 });  const { toon, M, outlineMat, tint } = K;
import * as THREE from 'three';
import { lookOf, lookMat, surface, sectionMat, studioEnv, studioLights } from './lab-look.js?v=1370';
import { contactShadow } from './mach-light.js?v=1370';

// 塑膠：不反射的射出件（外殼、齒輪、接頭）
export const plastic = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.48, envMapIntensity: 0.75, ...o });
// 疊片：矽鋼片一片片疊起來的側面（沿 y，每片厚 pitch），細線畫在材質上，不增加面數
export function lamMat(c, pitch, o = {}) {
  const m = lookMat(c, o), f = m.onBeforeCompile;
  m.onBeforeCompile = sh => { f(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float lmY = vObj.y / ${pitch.toFixed(5)}, lmW = fwidth(lmY), lmD = abs(fract(lmY) - 0.5) * 2.0, lmL = smoothstep(1.0 - max(0.34, lmW * 2.0), 1.0, lmD) * clamp(1.25 - lmW, 0.0, 1.0) * (1.0 - smoothstep(0.3, 0.6, abs(vObjN.y))); diffuseColor.rgb *= 1.0 - 0.62 * lmL;`); };
  m.customProgramCacheKey = () => 'lk-lam' + pitch.toFixed(5); m.clone = () => lamMat(c, pitch, o); return m;
}
export const tint = (m, c) => { const k = c.isColor ? '#' + c.getHexString() : c; if (m.userData.tint !== k) { m.userData.tint = k; m.color.copy(lookOf(k).color); } };   // 執行中改顏色（通電、N／S…）

// 描邊用幾何：同一點的頂點併成一個、法線平均，稜線才不會裂開
const hulls = new WeakMap();
export function hull(g) {
  if (hulls.has(g)) return hulls.get(g); g.computeBoundingSphere(); const q = 4e3 / Math.max(0.01, g.boundingSphere.radius), p = g.attributes.position, sk = g.attributes.skip, n = g.index ? g.index.count : p.count, map = new Map(), out = [], idx = [], id = [];
  for (let i = 0; i < n; i++) { const j = g.index ? g.index.getX(i) : i, x = p.getX(j), y = p.getY(j), z = p.getZ(j), k = Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q); let v = map.get(k); if (v === undefined) { v = out.length / 3; map.set(k, v); out.push(x, y, z); } id.push(sk && sk.getX(j) ? -1 : v); }
  for (let i = 0; i < n; i += 3) { const [a, b, c] = [id[i], id[i + 1], id[i + 2]]; if (a >= 0 && b >= 0 && c >= 0 && a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setIndex(idx); o.computeVertexNormals(); hulls.set(g, o); return o;
}

export function droneKit(renderer, scene, { c = [0, 0, 0], r = 1, y = null, w = 2, d = 2, opacity = 0.6 } = {}) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.localClippingEnabled = true; studioEnv(renderer, scene);
  const lamp = studioLights(scene); lamp.fit(c, r); const shade = y == null ? null : contactShadow(scene, { x: c[0], y, z: c[2], w: 1, d: 1, opacity }); if (shade) shade.scale.set(w, d, 1);
  const src = clip => new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, clipping: clip,
    vertexShader: `uniform float px; uniform vec2 res;\n#include <clipping_planes_pars_vertex>\nvoid main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec4 c = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\nvec3 vn = normalize(normalMatrix * normal); c.xy += normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6) * px * 2.0 / res * c.w; gl_Position = c; }`,
    fragmentShader: `uniform vec3 color;\n#include <clipping_planes_pars_fragment>\nvoid main() {\n#include <clipping_planes_fragment>\ngl_FragColor = vec4(color, 1.0); }` });
  const uniforms = { color: { value: new THREE.Color('#27313d') }, px: { value: 0.8 }, res: { value: new THREE.Vector2(1, 1) } }, outlineMat = src(false);
  const toon = (c, o = {}) => lookMat(c, o);
  // 網格＋描邊＋投影；color 可以是顏色或現成的材質；planes = 剖切平面（剖面自動補上剖面線）
  function M(g, color, outline = true, { planes = null, shadow = true, sec = '#dea698' } = {}) {
    let mat = typeof color === 'string' ? toon(color) : color; if (planes) { mat = mat.clone(); mat.clippingPlanes = planes; mat.clipShadows = true; }
    const m = new THREE.Mesh(g, mat), solid = !mat.transparent && shadow; m.castShadow = m.receiveShadow = solid;
    if (outline) { const ol = new THREE.Mesh(hull(g), planes ? Object.assign(src(true), { clippingPlanes: planes }) : outlineMat); ol.raycast = () => {}; ol.userData.outline = true; m.add(ol); }
    if (planes) { const b = new THREE.Mesh(g, sectionMat({ color: sec, clippingPlanes: planes })); b.raycast = () => {}; b.userData.section = true; m.add(b); }
    return m;
  }
  return { toon, M, outlineMat, tint, lamp, shade, plastic, lamMat };
}
