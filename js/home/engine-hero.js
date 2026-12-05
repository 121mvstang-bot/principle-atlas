// 首頁「動力機械」背景：程序化直列四缸引擎剖面，曲軸帶動活塞、皮帶帶動凸輪軸與氣門
import * as THREE from 'three';

const canvas = document.getElementById('ecanvas');
if (canvas) {
  const wrap = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1, 2.5, 2); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(-2.9, 2.3, 5.0); camera.lookAt(0.0, 0.75, 0);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  const outline = new THREE.ShaderMaterial({
    uniforms: { px: { value: 1.3 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `uniform float px; uniform vec2 res; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      vec3 n = normalize(normalMatrix*normal); vec2 d = normalize((projectionMatrix*vec4(n,0.0)).xy + 1e-6); c.xy += d*px*2.0/res*c.w; gl_Position = c; }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.11,0.165,0.227,1.0); }`, side: THREE.BackSide });
  const mats = {};
  const mat = c => mats[c] ||= new THREE.MeshToonMaterial({ color: c, gradientMap: gm });
  const M = (g, c) => { const m = new THREE.Mesh(g, mat(c)); m.add(new THREE.Mesh(g, outline)); return m; };
  const W = '#fbfaf7', COL = { crank: W, piston: '#d9480f', rod: W, fly: W, cam: W, valve: W, spring: '#9aa6b4', belt: '#e9e6df', gear: W, ring: '#9aa6b4' };

  const R = 0.22, L = 0.62, PITCH = 0.5, N = 4;               // 曲柄半徑、連桿長、缸距
  const xs = Array.from({ length: N }, (_, i) => (i - 1.5) * PITCH);
  const phase = [0, Math.PI, Math.PI, 0];                       // 直列四缸 1-4 同相、2-3 反相
  // 曲軸
  const crank = new THREE.Group(); scene.add(crank);
  const rotX = g => { g.rotateZ(Math.PI / 2); return g; };
  crank.add(M(rotX(new THREE.CylinderGeometry(0.07, 0.07, PITCH * N + 0.5, 20)), COL.crank));
  xs.forEach((x, i) => {
    for (const s of [-1, 1]) {
      const web = new THREE.Group(); web.position.x = x + s * 0.12; web.rotation.x = phase[i];
      const w = M(new THREE.BoxGeometry(0.06, R + 0.16, 0.2), COL.crank); w.position.y = (R - 0.16) / 2 + 0.02; web.add(w);
      const cw = M(rotX(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24, 1, false, Math.PI / 2, Math.PI)), COL.crank); cw.rotation.x = 0; cw.position.y = -0.04; web.add(cw);
      crank.add(web);
    }
    const pin = new THREE.Group(); pin.rotation.x = phase[i];
    const p = M(rotX(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 16)), COL.crank); p.position.set(x, R, 0); pin.add(p); crank.add(pin);
  });
  const fly = M(rotX(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 48)), COL.fly); fly.position.x = xs[0] - 0.45; crank.add(fly);
  for (let k = 0; k < 6; k++) { const h = M(rotX(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 12)), '#e9e6df'); const a = k * Math.PI / 3; h.position.set(xs[0] - 0.45, Math.cos(a) * 0.38, Math.sin(a) * 0.38); crank.add(h); }
  const cgear = M(rotX(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 28)), COL.gear); cgear.position.x = xs[3] + 0.42; crank.add(cgear);
  // 活塞、連桿、汽缸
  const H0 = 1.05;
  const pistons = [], rods = [];
  xs.forEach(x => {
    const pg = new THREE.Group(); scene.add(pg);
    const body = M(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 28), COL.piston); pg.add(body);
    for (const y of [0.05, 0.075]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.008, 6, 28), mat('#5b6573')); r.rotation.x = Math.PI / 2; r.position.y = y; pg.add(r); }
    pg.position.x = x; pistons.push(pg);
    const rod = M(new THREE.BoxGeometry(0.06, L, 0.07), COL.rod); scene.add(rod); rods.push(rod);
    // 汽缸：半透明 + 稀疏點狀環
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.78, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#b9b4aa', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    bore.position.set(x, 0.8, 0); scene.add(bore);
  });
  // 凸輪軸、氣門
  const cams = [], valves = [];
  const camY = 1.68;
  for (const z of [-0.12, 0.12]) {
    const cam = new THREE.Group(); cam.position.set(0, camY, z); scene.add(cam);
    cam.add(M(rotX(new THREE.CylinderGeometry(0.035, 0.035, PITCH * N + 0.5, 12)), COL.cam));
    xs.forEach((x, i) => { const lobe = M(new THREE.BoxGeometry(0.06, 0.13, 0.08), COL.cam); lobe.position.set(x, 0.035, 0); const lg = new THREE.Group(); lg.rotation.x = phase[i] / 2 + (z > 0 ? 1.2 : 0); lg.add(lobe); lg.position.x = 0; cam.add(lg);
      const v = new THREE.Group(); v.position.set(x, camY - 0.42, z); scene.add(v);
      v.add(M(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 8), '#c3cad3')); v.children[0].position.y = 0.18;
      const head = M(new THREE.CylinderGeometry(0.075, 0.03, 0.03, 16), COL.valve); v.add(head);
      const spr = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 14), mat(COL.spring)); for (let s = 0; s < 4; s++) { const c = spr.clone(); c.rotation.x = Math.PI / 2; c.position.y = 0.2 + s * 0.035; v.add(c); }
      valves.push({ v, i, z }); });
    const g = M(rotX(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 32)), COL.gear); g.position.x = xs[3] + 0.42; cam.add(g);
    cams.push(cam);
  }
  // 正時皮帶
  const bx = xs[3] + 0.42;
  const path = new THREE.CurvePath();
  const pts = [new THREE.Vector3(bx, -0.15, 0), new THREE.Vector3(bx, camY + 0.22, -0.12), new THREE.Vector3(bx, camY + 0.22, 0.12), new THREE.Vector3(bx, -0.15, 0)];
  const belt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(bx, 0.0, -0.14), new THREE.Vector3(bx, camY, -0.24), new THREE.Vector3(bx, camY + 0.12, -0.12), new THREE.Vector3(bx, camY + 0.12, 0.12), new THREE.Vector3(bx, camY, 0.24), new THREE.Vector3(bx, 0.0, 0.14), new THREE.Vector3(bx, -0.14, 0)], true), 64, 0.025, 6, true), mat(COL.belt));
  belt.add(new THREE.Mesh(belt.geometry, outline)); scene.add(belt);

  let ang = 0, visible = false;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0.05 }).observe(wrap);
  const resize = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); outline.uniforms.res.value.set(w, h); };
  new ResizeObserver(resize).observe(wrap); resize();
  const clock = new THREE.Clock(), slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.body.dataset.view !== 'home') return;
    ang += dt * (slow ? 0.4 : 2.2);
    crank.rotation.x = ang;
    xs.forEach((x, i) => {
      const th = ang + phase[i], py = R * Math.cos(th) + Math.sqrt(L * L - (R * Math.sin(th)) ** 2);
      pistons[i].position.y = py + 0.1;
      const pin = new THREE.Vector3(x, R * Math.cos(th), R * Math.sin(th)), top = new THREE.Vector3(x, py, 0);
      const mid = pin.clone().add(top).multiplyScalar(0.5); rods[i].position.copy(mid);
      rods[i].rotation.x = Math.atan2(-(top.z - pin.z), top.y - pin.y);
    });
    cams.forEach(c => { c.rotation.x = ang / 2; });
    valves.forEach(({ v, i, z }) => { const a = ang / 2 + phase[i] / 2 + (z > 0 ? 1.2 : 0); v.position.y = camY - 0.42 - Math.max(0, Math.cos(a)) * 0.05; });
    renderer.render(scene, camera);
  });
}
