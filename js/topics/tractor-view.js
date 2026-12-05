import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Both views share geometry and a single parse; only the inner page accepts input.
let source;
function loadModel() {
  source ??= new Promise((resolve, reject) => {
    if (!window.TRACTOR_GLB_B64) return reject(new Error('Missing tractor data'));
    const bytes = Uint8Array.from(atob(window.TRACTOR_GLB_B64), c => c.charCodeAt(0));
    new GLTFLoader().parse(bytes.buffer, '', g => resolve(g.scene), reject);
  });
  return source.then(model => model.clone(true));
}
const SYSTEMS = {
  all: ['全車', '保留兩個前輪與左後輪，拆除右後輪以展示內部機構。'],
  body: ['機殼／儀表板', '機蓋、前罩、擋泥板、儀表板及駕駛區外罩。儀表板與油箱已分開歸類。'],
  engine: ['引擎', '汽缸、活塞、連桿與曲軸。橘色部件隨示意曲柄機構運動。'],
  fuel: ['燃油／進氣', '油箱、燃油濾清器、噴油泵、噴油管與空氣濾清器。'],
  cooling: ['冷卻', '散熱器、水泵與冷卻管路。'],
  transmission: ['傳動／PTO', '離合器、變速箱、後橋與動力輸出。剖面內的齒輪為配置示意。'],
  steering: ['轉向', '方向盤、轉向軸、拉桿、前橋及前輪。'],
  hydraulic: ['液壓舉升', '後方液壓舉升機構與三點懸吊連桿。'],
  electrical: ['啟動／電系', '起動馬達等電氣部件。']
};

export async function createTractorView({canvasId, view, interactive}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa6adb4, 2.1));
  const light = new THREE.DirectionalLight(0xffffff, 2.3); light.position.set(0,5,4); scene.add(light);
  const camera = new THREE.OrthographicCamera(-3,3,3,-3,.05,100);
  const controls = interactive ? new OrbitControls(camera,canvas) : null;
  if (controls) { controls.enableDamping=true; controls.enablePan=false; controls.minZoom=.7; controls.maxZoom=4; }
  const target = new THREE.Vector3();
  const direction = new THREE.Vector3(.45,.25,1).normalize();
  let bounds, visible=false, loaded=false, running=true, phase=0, selected='all';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) running=false;
  const gm=new THREE.DataTexture(new Uint8Array([155,218,255]),3,1,THREE.RedFormat);
  gm.minFilter=gm.magFilter=THREE.NearestFilter; gm.needsUpdate=true;
  const outline=new THREE.ShaderMaterial({
    uniforms:{px:{value:interactive?.8:1},res:{value:new THREE.Vector2(1,1)}},
    vertexShader:`uniform float px; uniform vec2 res; void main(){vec4 c=projectionMatrix*modelViewMatrix*vec4(position,1.0);vec3 n=normalize(normalMatrix*normal);vec2 d=normalize((projectionMatrix*vec4(n,0.0)).xy+1e-6);c.xy+=d*px*2.0/res*c.w;gl_Position=c;}`,
    fragmentShader:`void main(){gl_FragColor=vec4(.12,.16,.20,1.0);}`,side:THREE.BackSide
  });
  const items=[], moving=[];
  function fit() {
    if (!bounds || !canvas.clientWidth || !canvas.clientHeight) return;
    const aspect=canvas.clientWidth/canvas.clientHeight;
    camera.position.copy(target).addScaledVector(direction,15); camera.lookAt(target);camera.updateMatrixWorld();
    const inverse=camera.matrixWorldInverse;
    const projected=new THREE.Box3();
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) projected.expandByPoint(new THREE.Vector3(x,y,z).applyMatrix4(inverse));
    const extent=projected.getSize(new THREE.Vector3());
    const h=Math.max(extent.y,extent.x/aspect)*(interactive?1.16:1.02);
    camera.left=-h*aspect/2;camera.right=h*aspect/2;camera.top=h/2;camera.bottom=-h/2;camera.zoom=1;camera.updateProjectionMatrix();
    if (controls) { controls.target.copy(target);controls.update(); }
  }
  function paint() {
    for (const item of items) {
      const muted=selected!=='all' && item.system!==selected;
      item.material.color.set(item.motion ? '#d9480f' : '#fbfaf7');
      item.material.transparent=muted;item.material.opacity=muted?.10:1;item.material.depthWrite=!muted;
      item.hull.visible=!muted;
    }
  }
  function select(key) {
    selected=key;
    for (const b of document.querySelectorAll('#tractor-systems button')) b.setAttribute('aria-pressed',String(b.dataset.system===key));
    document.getElementById('tractor-part-title').textContent=key==='all'?'全車剖面':SYSTEMS[key][0];
    document.getElementById('tractor-part-description').textContent=SYSTEMS[key][1];paint();
  }
  if (interactive) {
    const legend=document.getElementById('tractor-systems');
    for (const [key,[name]] of Object.entries(SYSTEMS)) {
      const b=document.createElement('button');b.type='button';b.dataset.system=key;b.textContent=name;b.setAttribute('aria-pressed',String(key==='all'));b.onclick=()=>select(key);legend.append(b);
    }
    document.getElementById('tractor-reset').onclick=()=>{fit();select('all');};
    const motionButton=document.getElementById('tractor-motion');
    const updateButton=()=>{motionButton.textContent=running?'暫停運動':'播放運動';motionButton.setAttribute('aria-pressed',String(running));};
    motionButton.onclick=()=>{running=!running;updateButton();};updateButton();
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;if (!w||!h)return;
    renderer.setSize(w,h,false);outline.uniforms.res.value.set(w,h);fit();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;}).observe(canvas);
  try {
    const model=await loadModel();scene.add(model);
    // Baked source meshes use world coordinates. Recenter only animated nodes.
    for (const node of [...model.children]) {
      const name=node.name;
      const piston=name.match(/^SCHEMATIC_piston_(?:ring_)?(\d)/);
      const rod=name.match(/^SCHEMATIC_connecting_rod_(\d)/);
      const crank=name.startsWith('SCHEMATIC_crank');
      const motion=!!(piston||rod||crank);
      let center;
      if (motion) {
        center=new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        node.traverse(m=>{if(m.isMesh){m.geometry=m.geometry.clone();m.geometry.translate(-center.x,-center.y,-center.z);}});
        node.position.copy(center);
        moving.push({node,center:center.clone(),piston:piston?Number(piston[1]):null,rod:rod?Number(rod[1]):null,crank});
      }
      const system=node.userData.system || 'body';
      const meshes=[];node.traverse(m=>{if(m.isMesh)meshes.push(m);});
      for (const mesh of meshes) {
        const material=new THREE.MeshToonMaterial({color:motion?'#d9480f':'#fbfaf7',gradientMap:gm,side:THREE.DoubleSide});
        mesh.material=material;
        const hull=new THREE.Mesh(mesh.geometry,outline);hull.raycast=()=>{};mesh.add(hull);
        items.push({material,hull,system,motion});
      }
    }
    bounds=new THREE.Box3().setFromObject(model);bounds.getCenter(target);
    loaded=true;resize();paint();
    if(interactive)document.getElementById('tractor-status').textContent='右後輪已拆除；前輪保留。';
  } catch(error) {
    if(interactive)document.getElementById('tractor-status').textContent='模型載入失敗，請重新整理。';
    console.error('Tractor model',error);
  }
  const clock=new THREE.Clock();
  const S=.19,R=.18*S,L=1.25*S,crankY=(-2.7+6.84)*S,axisZ=.15*S;
  function animate(angle) {
    for(const part of moving){
      const i=part.piston??part.rod;
      const a=angle+((i===1||i===2)?Math.PI:0);
      const topY=crankY+R*Math.cos(a)+Math.sqrt(L*L-(R*Math.sin(a))**2);
      if(part.piston!==null){
        const initial=(-1.25+((i===0||i===3)?.18:-.18)+6.84)*S;
        part.node.position.y=part.center.y+topY+.2*S-initial;
      } else if(part.rod!==null){
        const top=new THREE.Vector3(part.center.x,topY,axisZ);
        const pin=new THREE.Vector3(part.center.x,crankY+R*Math.cos(a),axisZ+R*Math.sin(a));
        const delta=top.clone().sub(pin);
        part.node.position.copy(top).add(pin).multiplyScalar(.5);
        part.node.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());
        part.node.scale.y=delta.length()/((1.25+((i===0||i===3)?.18:-.18))*S);
      } else if(part.crank)part.node.rotation.x=angle;
    }
  }
  renderer.setAnimationLoop(()=>{
    const dt=Math.min(clock.getDelta(),.05);
    if(!loaded||!visible||document.hidden||document.body.dataset.view!==view)return;
    if(running)phase+=dt*1.7;
    animate(phase);controls?.update();renderer.render(scene,camera);
  });
}
