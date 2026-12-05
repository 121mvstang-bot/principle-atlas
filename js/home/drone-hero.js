// 首頁「無人機」背景：線稿風格的四旋翼，螺旋槳轉動、機身懸停微晃
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const canvas = document.getElementById('dcanvas');
const img = document.getElementById('heroDrone');
// 模型資料（js/data/model.js，約 7 MB）改成首頁顯示時才下載（js/core/asset-load.js）；下載完成前顯示線稿圖 #heroDrone
let heroStarted = false;
function heroStart() {
  if (heroStarted || !canvas || !window.ASSET || document.body.dataset.view !== 'home') return; heroStarted = true;
  ASSET.drone().then(heroBuild, e => console.warn('首頁無人機封面：', e));
}
addEventListener('hashchange', () => setTimeout(heroStart, 0)); heroStart();
function heroBuild() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2.2, 1.2); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const outline = new THREE.ShaderMaterial({
    uniforms: { px: { value: 1.2 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `uniform float px; uniform vec2 res; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      vec3 n = normalize(normalMatrix*normal); vec2 d = normalize((projectionMatrix*vec4(n,0.0)).xy + 1e-6); c.xy += d*px*2.0/res*c.w; gl_Position = c; }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.11,0.165,0.227,1.0); }`, side: THREE.BackSide });
  const WHITE = new THREE.MeshToonMaterial({ color: '#fbfaf7', gradientMap: gm });
  const ORANGE = new THREE.MeshToonMaterial({ color: '#d9480f', gradientMap: gm });
  const PROPS = { PROP_M1: 1, PROP_M2: 1, PROP_M3: -1, PROP_M4: -1 };   // 1 = CW（俯視），-1 = CCW

  const bin = atob(window.DRONE_GLB_B64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const slim = (m) => { let g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (g.index) g = g.toNonIndexed();
    if (m.matrixWorld.determinant() < 0) for (const k of ['position', 'normal']) { const a = g.attributes[k]; if (!a) continue;   // 鏡像件：翻回三角形繞向
      for (let i = 0; i < a.count; i += 3) for (let j = 0; j < a.itemSize; j++) { const t = a.array[(i + 1) * a.itemSize + j]; a.array[(i + 1) * a.itemSize + j] = a.array[(i + 2) * a.itemSize + j]; a.array[(i + 2) * a.itemSize + j] = t; } }
    if (!g.attributes.normal) g.computeVertexNormals(); return g; };
  const withHull = (g, mat) => { const m = new THREE.Mesh(g, mat); m.add(new THREE.Mesh(g, outline)); return m; };

  new GLTFLoader().parse(u.buffer, '', (gltf) => {
    const model = gltf.scene; model.updateMatrixWorld(true);
    if (window.reorientGPS) window.reorientGPS(model, THREE);   // GPS 頭與線，和無人機頁一致
    const box = new THREE.Box3().setFromObject(model), center = box.getCenter(new THREE.Vector3());
    const craft = new THREE.Group(); craft.position.copy(center); scene.add(craft);
    const inv = new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z);
    const propNodes = Object.keys(PROPS).map(n => model.getObjectByName(n)).filter(Boolean);
    const inProp = o => { for (let n = o; n; n = n.parent) if (PROPS[n.name]) return n; return null; };
    const body = [], rotors = [];
    model.traverse(o => { if (o.isMesh && !inProp(o)) body.push(slim(o).applyMatrix4(inv)); });
    craft.add(withHull(mergeGeometries(body, false), WHITE));
    for (const node of propNodes) {
      const pb = new THREE.Box3().setFromObject(node), c = pb.getCenter(new THREE.Vector3());
      const toLocal = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z), gs = [];
      node.traverse(o => { if (o.isMesh) gs.push(slim(o).applyMatrix4(toLocal)); });
      const pivot = new THREE.Group(); pivot.position.copy(c).sub(center);
      pivot.add(withHull(mergeGeometries(gs, false), ORANGE)); craft.add(pivot);
      rotors.push({ pivot, dir: PROPS[node.name] });
    }
    camera.position.set(center.x - 0.46, center.y + 0.27, center.z - 0.52);
    camera.lookAt(center.x, center.y - 0.02, center.z);

    canvas.classList.add('on'); if (img) img.classList.add('off');
    let visible = true;
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0.05 }).observe(canvas);
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outline.uniforms.res.value.set(w, h); };
    new ResizeObserver(resize).observe(canvas); resize();
    const clock = new THREE.Clock(), slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = 0;
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (document.hidden || !visible || document.body.dataset.view !== 'home') return;
      t += dt;
      const spin = slow ? 2 : 9;                                    // rad/s：看得出葉片，不會閃爍
      rotors.forEach(r => { r.pivot.rotation.y -= r.dir * spin * dt; });
      if (!slow) {
        craft.position.y = center.y + Math.sin(t * 1.1) * 0.012;
        craft.rotation.set(Math.sin(t * 0.7) * 0.025, Math.sin(t * 0.23) * 0.12, Math.sin(t * 0.9 + 1) * 0.02);
      }
      renderer.render(scene, camera);
    });
  }, () => {});
}
