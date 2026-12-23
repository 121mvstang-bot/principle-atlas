// 原理圖鑑｜元件頁的外觀：攝影棚環境光、金屬／烤漆／橡膠／木頭材質、柔和投影
// 顏色仍是教學用的分色（橘＝主動、藍＝從動…），這裡只決定「這個顏色看起來是什麼材料」。
import * as THREE from 'three';

// 攝影棚：亮的房間、上方與左右各一片大燈箱、幾道深色隔板。金屬靠反射這些明暗才像金屬
function studio() {
  const s = new THREE.Scene(), add = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; void main() { float h = normalize(p).y; vec3 c = mix(vec3(0.30, 0.32, 0.35), vec3(0.78, 0.81, 0.86), smoothstep(-0.55, 0.65, h)); gl_FragColor = vec4(c, 1.0); }' })));
  add(16, 0.2, 9, 0, 14, 3, '#ffffff', 5.5);            // 頂燈
  add(0.2, 12, 9, 17, 5, 5, '#fff6ea', 3.4);            // 右燈箱（微暖）
  add(0.2, 12, 9, -17, 5, 5, '#eaf2ff', 2.8);           // 左燈箱（微冷）
  add(12, 5, 0.2, 0, 6, -18, '#ffffff', 2.2);           // 背後燈箱，勾出輪廓
  for (const x of [-11, -5.5, 5.5, 11]) add(0.8, 16, 0.2, x, 3, 17, '#1b2028');   // 深色隔板：反射出暗條
  return s;
}
export function studioEnv(renderer, scene) {
  const make = () => { const p = new THREE.PMREMGenerator(renderer), s = studio(), t = p.fromScene(s, 0.035); if (scene.environment) scene.environment.dispose(); scene.environment = t.texture; p.dispose(); s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); };
  make(); renderer.domElement.addEventListener('webglcontextrestored', make);
}

const hsl = {};
// 顏色 → 材料參數
export function lookOf(color) {
  const c = new THREE.Color(color); c.getHSL(hsl, THREE.SRGBColorSpace); const { h, s, l } = hsl;
  if (l < 0.4 && s < 0.22) return { color: c.setHSL(h, s, l * 0.86, THREE.SRGBColorSpace), metalness: 0, roughness: 0.82, envMapIntensity: 0.7, kind: 'matte' };        // 橡膠、黑皮鐵
  if (s < 0.34 && !(h > 0.04 && h < 0.13 && s > 0.2)) return { color: c.setHSL(h, s * 0.55, Math.min(0.86, l * 0.98), THREE.SRGBColorSpace), metalness: 0.88, roughness: 0.36, envMapIntensity: 1.12, kind: 'steel' };   // 鋼
  if (h > 0.05 && h < 0.115 && s < 0.56 && l < 0.72) return { color: c.setHSL(h, s * 0.86, l * 0.78, THREE.SRGBColorSpace), metalness: 0, roughness: 0.86, envMapIntensity: 0.5, kind: 'matte' };                               // 木頭、土
  return { color: c.setHSL(h, Math.min(1, s * 1.04), l > 0.62 ? 0.58 + (l - 0.62) * 0.5 : l * 0.96, THREE.SRGBColorSpace), metalness: 0.32, roughness: 0.34, envMapIntensity: 0.95, kind: 'paint' };   // 分色的零件：帶金屬底的烤漆
}

// 表面紋理：鋼件的車削細紋、鑄件與烤漆的細微起伏。大平面才不會像塑膠片（只改粗糙度與明暗，不加貼圖）
export function surface(m, kind) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj, vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj, vObjN;
      float lkH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float lkN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(lkH(i), lkH(i + vec3(1, 0, 0)), f.x), mix(lkH(i + vec3(0, 1, 0)), lkH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(lkH(i + vec3(0, 0, 1)), lkH(i + vec3(1, 0, 1)), f.x), mix(lkH(i + vec3(0, 1, 1)), lkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float lkG = lkN(vObj * 9.0) * 0.6 + lkN(vObj * 27.0) * 0.4 - 0.5;
      ${kind === 'steel' ? 'float lkR = fract(length(vObj.xy) * 14.0); float lkW = smoothstep(0.0, 0.5, lkR) - smoothstep(0.5, 1.0, lkR); float lkF = clamp(1.0 - fwidth(length(vObj.xy) * 14.0) * 1.6, 0.0, 1.0) * smoothstep(0.9, 0.98, abs(vObjN.z)); roughnessFactor = clamp(roughnessFactor + lkG * 0.16 + (lkW - 0.5) * 0.10 * lkF, 0.12, 1.0); diffuseColor.rgb *= 1.0 + lkG * 0.05 + (lkW - 0.5) * 0.035 * lkF;'
        : kind === 'matte' ? 'diffuseColor.rgb *= 1.0 + lkG * 0.20;' : 'roughnessFactor = clamp(roughnessFactor + lkG * 0.14, 0.12, 1.0); diffuseColor.rgb *= 1.0 + lkG * 0.035;'}`);
  };
  m.customProgramCacheKey = () => 'lk-' + kind;
  m.clone = () => surface(new THREE.MeshStandardMaterial().copy(m), kind);   // 複製後保留表面紋理
  return m;
}
export const lookMat = (color, extra = {}) => { const { kind, ...o } = lookOf(color); return surface(new THREE.MeshStandardMaterial({ ...o, ...extra }), kind); };
// 剖面：磚紅底加 45° 剖面線，和工程圖的畫法相同
export function sectionMat(extra = {}) {
  const m = new THREE.MeshBasicMaterial({ color: '#d26a55', side: THREE.BackSide, ...extra });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat ht = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 11.0) - 0.5) * 11.0; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.74, 1.0 - smoothstep(0.4, 1.3, ht));'); };
  m.customProgramCacheKey = () => 'lk-section'; return m;
}

// 主燈＋投影：四面仍然是亮的，只多一層柔和的陰影
export function studioLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcfd6df, 0.55); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.35); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 5; key.shadow.intensity = 0.62; scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(-8, 6, 9); scene.add(fill);
  // 投影範圍跟著每一步要看的大小走
  return { key, fit(c, r) { key.target.position.set(...c); key.position.set(c[0] + r * 0.9, c[1] + r * 1.7, c[2] + r * 1.25); const k = key.shadow.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = r * 0.2; k.far = r * 4.6; k.updateProjectionMatrix(); key.shadow.normalBias = r * 0.0022; } };
}
