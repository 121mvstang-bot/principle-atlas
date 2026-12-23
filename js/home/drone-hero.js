// 首頁「無人機」背景：線稿風格的四旋翼，螺旋槳轉動、機身懸停微晃
import * as THREE from 'three';
import { evenLights } from '../topics/mach-light.js?v=1380';
import { simple as quadModel, prepare } from '../drone/quad-model.js?v=1380';

const canvas = document.getElementById('dcanvas');
const img = document.getElementById('heroDrone');
// 模型由程式產生（和無人機頁同一架，js/drone/quad-model.js）；算好之前顯示線稿圖 #heroDrone
let heroStarted = false;
function heroStart() {
  if (heroStarted || !canvas || document.body.dataset.view !== 'home') return; heroStarted = true;
  prepare().then(heroBuild).catch(e => console.warn('首頁無人機封面：', e));   // 分段建，首頁不會卡住
}
addEventListener('hashchange', () => setTimeout(heroStart, 0)); heroStart();
function heroBuild() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  evenLights(scene);   // 四面均勻打光（mach-light.js）
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const outline = new THREE.ShaderMaterial({
    uniforms: { px: { value: 1.2 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `uniform float px; uniform vec2 res; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      vec3 n = normalize(normalMatrix*normal); vec2 d = normalize((projectionMatrix*vec4(n,0.0)).xy + 1e-6); c.xy += d*px*2.0/res*c.w; gl_Position = c; }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.11,0.165,0.227,1.0); }`, side: THREE.BackSide });
  const WHITE = new THREE.MeshToonMaterial({ color: '#fbfaf7', gradientMap: gm });
  const ORANGE = new THREE.MeshToonMaterial({ color: '#d9480f', gradientMap: gm });
  const PROPS = { PROP_M1: -1, PROP_M2: -1, PROP_M3: 1, PROP_M4: 1 };   // 1 = CW（俯視），-1 = CCW

  {
    const model = quadModel(), center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    const craft = new THREE.Group(), rotors = [], ms = []; craft.position.copy(center); scene.add(craft);
    model.position.sub(center); craft.add(model); model.traverse(o => { if (o.isMesh) ms.push(o); });
    ms.forEach(o => { o.material = PROPS[o.parent.name] ? ORANGE : WHITE; if (o.userData.hull) o.add(new THREE.Mesh(o.userData.hull, outline)); });
    for (const n of Object.keys(PROPS)) {   // 槳的節點移到自己的轉軸上
      craft.updateMatrixWorld(true);
      const node = model.getObjectByName(n), c = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()), pivot = new THREE.Group();
      pivot.position.copy(c); scene.add(pivot); pivot.updateMatrixWorld(true); pivot.attach(node); craft.attach(pivot);
      rotors.push({ pivot, dir: PROPS[n] });
    }
    camera.position.set(center.x - 0.36, center.y + 0.22, center.z - 0.43);
    camera.lookAt(center.x, center.y - 0.03, center.z);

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
  }
}
