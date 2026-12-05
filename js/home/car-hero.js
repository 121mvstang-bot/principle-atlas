// 首頁汽車封面：和曳引機、無人機同一種線稿風格——車殼白色、可動件（車輪）橘色，玻璃淡色半透明
// 模型和汽車頁同一份（js/data/car-glb.js，經 car-body.js 的 loadCarBody 對齊）；捲到這一區才下載。只展示，點擊進入汽車頁
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadCarBody } from '../topics/car-body.js?v=1110';

const canvas = document.getElementById('ccanvas');
if (canvas) {
  const wrap = canvas.parentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 10, 7); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 400);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const OUT = new THREE.ShaderMaterial({
    uniforms: { px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } }, side: THREE.BackSide,
    vertexShader: `uniform float px; uniform vec2 res; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec2 d = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-6); c.xy += d * px * 2.0 / res * c.w; gl_Position = c; }`,
    fragmentShader: `void main() { gl_FragColor = vec4(0.11, 0.165, 0.227, 1.0); }` });
  const toon = (color, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gm, side: THREE.DoubleSide }, o));
  const WHITE = toon('#fbfaf7'), ORANGE = toon('#d9480f'), GLASS = toon('#dfe7ee', { transparent: true, opacity: 0.45, depthWrite: false });
  const hullOf = geo => { const h = geo.clone(); for (const k of Object.keys(h.attributes)) if (k !== 'position') h.deleteAttribute(k);
    let hg; try { hg = mergeVertices(h); hg.computeVertexNormals(); } catch (e) { hg = geo; } const m = new THREE.Mesh(hg, OUT); m.raycast = () => {}; return m; };
  const isGlass = mn => /^glass$|Glass_Window|LGlass_.*Clear|GlassOpaque/i.test(mn);

  const car = new THREE.Group(), inner = new THREE.Group(); scene.add(car); car.add(inner);   // inner：車身座標（loadCarBody 對齊到這裡），平移到中心
  const anim = { ready: false, roll: 0, wheels: [] };
  const visible = () => document.body.dataset.view === 'home' && canvas.offsetParent;
  async function load() {
    const res = await loadCarBody(inner); if (!res) return;
    for (const o of res.meshes) {
      const nm = res.nameOf(o), mn = (o.material && o.material.name) || '';
      if (isGlass(mn)) { o.material = GLASS; continue; }
      o.material = /Wheel|Caliper/.test(nm) ? ORANGE : WHITE;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.add(hullOf(o.geometry));
    }
    anim.wheels = Object.values(res.wheels).map(w => w.spin);
    const box = new THREE.Box3().setFromObject(inner), c = box.getCenter(new THREE.Vector3());
    inner.position.sub(c);   // 車身中心放在原點，繞中心擺動
    anim.ready = true; resize(); canvas.classList.add('on');
  }
  function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w) return; renderer.setSize(w, h, false); OUT.uniforms.res.value.set(w, h); camera.aspect = w / h;
    // 車長約 41 單位（0.1 m）：整台入鏡、左右留白
    const d = 96 * (camera.aspect > 1.3 ? 1.15 : 1) / Math.min(1, camera.aspect * 0.9);   /* 12/05：封面改扁後稍微拉遠 */ camera.position.set(d * 0.55, d * 0.3, d * 0.78); camera.lookAt(0, -1, 0); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(wrap);
  let started = false;
  const tryStart = () => { if (!started && visible()) { started = true; load().catch(e => console.warn('首頁汽車封面：', e)); } };
  addEventListener('hashchange', () => setTimeout(tryStart, 0));
  new IntersectionObserver(es => es.some(e => e.isIntersecting) && tryStart(), { rootMargin: '200px' }).observe(wrap);
  const clock = new THREE.Clock(); let a = 0.4;
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (!anim.ready || !visible()) return;
    if (!reduce) { a += dt * 0.16; anim.roll -= dt * 1.6; }
    car.rotation.y = 0.25 + Math.sin(a) * 0.4;
    anim.wheels.forEach(s => { s.rotation.z = anim.roll; });
    renderer.render(scene, camera); });
}
