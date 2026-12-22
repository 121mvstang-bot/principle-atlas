// 原理圖鑑｜無人機頁：場景、材質、描邊、地面、載入模型
'use strict';

// PX4 Quad X 馬達配置。機頭跟著飛控箭頭，在場景中朝 -Z；obj 是模型裡的螺旋槳物件名
// 模型載入後整台轉 180°（機頭改到原本的機尾），所以 obj 對應也跟著換；對角兩顆轉向相同，CW／CCW 不變
const MOTORS = {
  M1: { obj: 'PROP_M3', pos: '右前', dir: 'ccw', std: 'ccw' },
  M2: { obj: 'PROP_M4', pos: '左後', dir: 'ccw', std: 'ccw' },
  M3: { obj: 'PROP_M2', pos: '左前', dir: 'cw', std: 'cw' },
  M4: { obj: 'PROP_M1', pos: '右後', dir: 'cw', std: 'cw' },
};
const DIR_TXT = { ccw: '逆時針 CCW', cw: '順時針 CW' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const SYSTEMS = {
  // 分色：四個功能系統取色相相隔約 90°，機架退成背景灰；選取一律用黃色，跟任何系統都不撞色
  prop:  { name: '螺旋槳',     color: '#e2551b' },
  motor: { name: '馬達與電變', color: '#e2551b' },
  power: { name: '電源',       color: '#3d9a5f' },
  fc:    { name: '飛控',       color: '#3f63c9' },
  comms: { name: '通訊與定位', color: '#9a4fbf' },
  frame: { name: '機架',       color: '#cfd3d8' },
};
const OUTLINE = '#1c2a3a';
const PROP_SEL = '#ffcc33';
const lighten = (hex, k = 0.45) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
const PROP_HOVER = lighten('#e2551b');
// 外觀：'sys' 依系統分色、'real' 實際材質顏色
let look = 'sys'; try { if (localStorage.getItem('drone.look') === 'real') look = 'real'; } catch (e) {}
const REAL_PROP = '#3a3f47';
const realCache = {};
function realOf(mat) { if (!mat) return new THREE.MeshStandardMaterial({ color: '#333' });
  return realCache[mat.uuid] ||= new THREE.MeshStandardMaterial({ color: mat.color ? mat.color.clone() : 0x333333, map: mat.map || null, roughness: Math.max(0.45, mat.roughness ?? 0.6), metalness: Math.min(0.35, mat.metalness ?? 0) }); }

const canvas = document.getElementById('viewer');
const stage = canvas.parentElement;
const renderer = lazyRenderer(canvas, () => new THREE.WebGLRenderer({ canvas, antialias: true }));   // 第一次進到這一頁才建立（js/core/gl-pool.js）
canvas.addEventListener('webglcontextrestored', () => markDirty());
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
let dirty = true; const markDirty = () => { dirty = true; };
renderer.setClearColor(0xffffff, 1);

const scene = new THREE.Scene();
// 四面均勻打光（同 topics/mach-light.js；本檔為一般 script，不能 import）
scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe3ea, 1.5));
[[1.0, [8, 12, 9]], [0.75, [-8, 11, 9]], [0.75, [8, 11, -9]], [0.75, [-8, 11, -9]]].forEach(([k, p]) => { const d = new THREE.DirectionalLight(0xffffff, k); d.position.set(...p); scene.add(d); });

// 三階卡通明暗
const gradientMap = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
const toonCache = {};
function toon(hex) { return toonCache[hex] ||= new THREE.MeshToonMaterial({ color: hex, gradientMap }); }

// 描邊：把背面沿法線往外推，固定約 1.6 px 粗
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(OUTLINE) }, px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `
    uniform float px; uniform vec2 res;
    void main() {
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 vn = normalize(normalMatrix * normal);
      vec2 dir = normalize((projectionMatrix * vec4(vn, 0.0)).xy + 1e-6);
      clip.xy += dir * px * 2.0 / res * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});

const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 0.35; controls.maxDistance = 3; controls.zoomSpeed = 0.6;   // 12/10：滾輪靈敏度降低
controls.autoRotate = !reduceMotion; controls.autoRotateSpeed = 0.6;

// 地面座標網格：6 m × 6 m，每格 0.5 m
const grid = new THREE.GridHelper(6, 12, 0x9aa6b4, 0xd3d9e0);
grid.material.transparent = true; grid.material.opacity = 0.9;
scene.add(grid);
function gridColors(dark) {
  const [a, b] = dark ? [0x56636f, 0x2c3540] : [0x9aa6b4, 0xd3d9e0];
  const cols = grid.geometry.attributes.color, c1 = new THREE.Color(a), c2 = new THREE.Color(b);
  for (let i = 0; i < cols.count; i++) {
    const center = Math.floor(i / 4) === 6; // 中心十字線
    const c = center ? c1 : c2; cols.setXYZ(i, c.r, c.g, c.b);
  }
  cols.needsUpdate = true;
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 窄螢幕（直式手機）維持水平視角，機體不會被裁掉
  const A0 = 1.2, t0 = Math.tan(35 * Math.PI / 360);
  camera.fov = camera.aspect < A0 ? 2 * Math.atan(t0 * A0 / camera.aspect) * 180 / Math.PI : 35;
  camera.updateProjectionMatrix();
  outlineMat.uniforms.res.value.set(w, h); markDirty();
}
new ResizeObserver(resize).observe(stage); resize();

const props = {};       // id -> { pivot, meshes, mats }
const bySystem = {};    // sys -> [mesh]
let homePos, homeTarget;

function sysOf(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.sys) return n.userData.sys; return 'frame'; }

const loader = new GLTFLoader();
function b64ToBuf(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
const onFail = err => { console.error('模型載入失敗', err); document.querySelector('#loading .box').textContent = '模型載入失敗，請重新整理頁面。'; };
const onLoad = (gltf) => {
  const model = gltf.scene;
  scene.add(model);
  // 機頭方向：GPS 頭轉 180°，再把整台模型繞中心轉 180°。
  // 結果：機頭改到原本的機尾，GPS 箭頭與 M10 字樣指向機頭（場景 -Z），線從 GPS 後方接入
  {
    model.updateMatrixWorld(true);
    if (window.reorientGPS) window.reorientGPS(model, THREE);   // GPS 頭轉 180°、線改從後方接（js/data/gps-mount.js）
    const ctr = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    const pv = new THREE.Group(); pv.position.set(ctr.x, 0, ctr.z); scene.add(pv); pv.updateMatrixWorld(true); pv.attach(model);
    pv.rotation.y = Math.PI; pv.updateMatrixWorld(true); scene.attach(model); scene.remove(pv); model.updateMatrixWorld(true);
  }
  model.updateMatrixWorld(true);
  const meshes = [];
  model.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    const sys = SYSTEMS[sysOf(m)] ? sysOf(m) : 'frame'; // 護槳、螺絲併入機架
    m.userData.sysKey = sys;
    m.userData.real = realOf(m.material);
    m.material = sys === 'prop' ? toon(SYSTEMS.prop.color).clone() : toon(SYSTEMS[sys].color);
    const hull = new THREE.Mesh(m.geometry, outlineMat);
    hull.raycast = () => {};
    m.add(hull); m.userData.hull = hull;
    (bySystem[sys] ||= []).push(m);
  }
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  grid.position.y = box.min.y;
  homeTarget = center.clone();
  homePos = center.clone().add(new THREE.Vector3(-0.5, 0.62, 0.72)); // 左後上方，像跟在飛機後面看
  camera.position.copy(homePos); controls.target.copy(homeTarget); controls.update();

  for (const id of Object.keys(MOTORS)) {
    const node = model.getObjectByName(MOTORS[id].obj);
    if (!node) continue;
    const pb = new THREE.Box3().setFromObject(node);
    const pivot = new THREE.Group();
    pivot.position.copy(pb.getCenter(new THREE.Vector3()));
    scene.add(pivot); pivot.updateMatrixWorld(true);
    pivot.attach(node);
    const pm = [], mats = [];
    node.traverse(o => { if (o.isMesh && o.material !== outlineMat) { o.userData.propId = id; o.userData.pk = 'prop:' + id; pm.push(o); mats.push(o.material); } });
    props[id] = { id, pivot, meshes: pm, orig: pm.slice(), mats };
  }
  craftBase.copy(center); craft.position.copy(center);
  craft.attach(model); for (const p of Object.values(props)) craft.attach(p.pivot);
  buildPartGroups(model); batMassPrev = batMass();
  optimizeScene(model);
  if (typeof buildPayload === 'function') buildPayload();   // 11 相機、雲台、圖傳（js/drone/payload.js）
  setLook(look); markDirty();
  buildLegend();
  bindRC();
  try { applyStoredOutline(); } catch (e) {}
  document.getElementById('loading').classList.add('done');
};

