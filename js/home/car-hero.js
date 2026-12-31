// 首頁汽車封面：和曳引機、無人機同一種線稿風格——AE86 白色車身、深色飾條、橘色車輪，玻璃淡色，內裝不畫
// 模型和汽車頁同一份（js/topics/ae86-body.js）；捲到這一區才下載。只展示，點擊進入汽車頁
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { evenLights } from '../topics/mach-light.js?v=1470';

const canvas = document.getElementById('ccanvas');
if (canvas) {
  const wrap = canvas.parentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  evenLights(scene);   // 四面均勻打光（mach-light.js）
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 400);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const OUT = new THREE.ShaderMaterial({
    uniforms: { px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } }, side: THREE.BackSide,
    vertexShader: `uniform float px; uniform vec2 res; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec2 d = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-6); c.xy += d * px * 2.0 / res * c.w; gl_Position = c; }`,
    fragmentShader: `void main() { gl_FragColor = vec4(0.11, 0.165, 0.227, 1.0); }` });
  const toon = (color, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gm, side: THREE.DoubleSide }, o));
  const WHITE = toon('#fbfaf7'), DARK = toon('#4a545f'), ORANGE = toon('#d9480f'), GLASS = toon('#dbe5ec');
  const KIND = { paint: WHITE, black: DARK, trim: DARK, dark: DARK, chrome: WHITE, lens: WHITE, glass: GLASS };
  const hullOf = geo => { const h = geo.clone(); h.deleteAttribute('normal'); const hg = mergeVertices(h); hg.computeVertexNormals(); const m = new THREE.Mesh(hg, OUT); m.raycast = () => {}; return m; };

  const car = new THREE.Group(), inner = new THREE.Group(); scene.add(car); car.add(inner);
  const anim = { ready: false, roll: 0, wheels: [] };
  const visible = () => document.body.dataset.view === 'home' && canvas.offsetParent;
  async function load() {
    const { createBody } = await import('../topics/ae86-body.js?v=1470'), tmp = {}, B = createBody(THREE, n => (tmp[n] ||= new THREE.MeshBasicMaterial({ name: n })));
    B.set({ pop: 0 }); B.g.updateMatrixWorld(true); const by = new Map();
    B.g.traverse(o => { const mt = o.isMesh && KIND[o.material.name]; if (!mt || o.parent.name === 'cabin' || o.parent.name === 'steer') return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (!by.has(mt)) by.set(mt, []); by.get(mt).push(g); });   // 同一種顏色併成一個網格
    for (const [mt, L] of by) { const g = mergeGeometries(L), m = new THREE.Mesh(g, mt); if (mt === WHITE) m.add(hullOf(g)); inner.add(m); }
    const hull = hullOf(B.wheelGeos.tyre), hullR = hullOf(B.wheelGeos.rim);
    for (const [x, s] of [[0, 1], [0, -1], [23.95, 1], [23.95, -1]]) { const w = new THREE.Group(), t = new THREE.Group(); w.position.set(x, 3.114, 7.1 * s); if (s < 0) t.rotation.y = Math.PI; t.add(new THREE.Mesh(B.wheelGeos.tyre, ORANGE), new THREE.Mesh(B.wheelGeos.rim, WHITE), hull.clone(), hullR.clone()); w.add(t); inner.add(w); anim.wheels.push(w); }
    const c = new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3()); inner.position.sub(c);   // 車身中心放在原點，繞中心擺動
    anim.ready = true; resize(); canvas.classList.add('on');
  }
  function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w) return; renderer.setSize(w, h, false); OUT.uniforms.res.value.set(w, h); camera.aspect = w / h;
    // 車長約 42 單位（0.1 m）：整台入鏡、左右留白
    const d = 96 * (camera.aspect > 1.3 ? 1.15 : 1) / Math.min(1, camera.aspect * 0.9); camera.position.set(-d * 0.55, d * 0.3, d * 0.78); camera.lookAt(0, -1, 0); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(wrap);
  let started = false;
  const tryStart = () => { if (!started && visible()) { started = true; load().catch(e => console.warn('首頁汽車封面：', e)); } };
  addEventListener('hashchange', () => setTimeout(tryStart, 0));
  new IntersectionObserver(es => es.some(e => e.isIntersecting) && tryStart(), { rootMargin: '200px' }).observe(wrap);
  const clock = new THREE.Clock(); let a = 0.4;
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (!anim.ready || !visible()) return;
    if (!reduce) { a += dt * 0.16; anim.roll += dt * 1.6; }
    car.rotation.y = -0.1 + Math.sin(a) * 0.4;
    anim.wheels.forEach(w => { w.rotation.z = anim.roll; });
    renderer.render(scene, camera); });
}
