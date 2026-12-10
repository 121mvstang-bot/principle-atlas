// 首頁曳引機封面：和無人機同一種線稿風格——固定零件白色、可動件橘色
// 右半邊殼體剖開，看得到曲軸、連桿、活塞、飛輪在轉；車輪與風扇也一起轉。只展示，點擊進入曳引機頁
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTractor, UNIT, buildLeftSide } from '../topics/tractor-model.js?v=1120';
import * as DT from '../topics/tractor-drive.js?v=1120';
import { hullGeo } from '../topics/mach-look.js?v=1120';

const canvas = document.getElementById('ecanvas');
if (canvas) {
  const wrap = canvas.parentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dee6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 10, 7); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 400);
  const gm = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true;
  // 剖切面：車身座標 z > 0.02（右半邊）的殼體拿掉；隨車身轉動，每幀換算成世界座標
  const CUT0 = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02), CUT = CUT0.clone(), planes = [CUT];
  const outline = clip => new THREE.ShaderMaterial({
    uniforms: { px: { value: 0.9 }, res: { value: new THREE.Vector2(1, 1) } }, side: THREE.BackSide, clipping: clip, clippingPlanes: clip ? planes : null,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,   // 同曳引機頁：深度稍往後，剖開後的內壁不會被描邊搶成黑斑
    vertexShader: `uniform float px; uniform vec2 res;
      #include <clipping_planes_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec4 c = projectionMatrix * mvPosition;
        vec2 d = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-6); c.xy += d * px * 2.0 / res * c.w; gl_Position = c;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        gl_FragColor = vec4(0.11, 0.165, 0.227, 1.0); }` });
  const OUT = outline(false), OUTC = outline(true);
  const toon = (color, cut) => { const m = new THREE.MeshToonMaterial({ color, gradientMap: gm, side: THREE.DoubleSide, clippingPlanes: cut ? planes : null });
    if (cut) { m.customProgramCacheKey = () => 'herocut'; m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor.rgb *= 0.78;'); }; }
    return m; };
  const WHITE = toon('#fbfaf7', false), WHITE_CUT = toon('#fbfaf7', true), ORANGE = toon('#d9480f', false);
  // 描邊幾何和曳引機頁共用 hullGeo：fix = true（模型零件）時統一三角形繞向，原模型反向的網格（傳動殼、油底殼等）才有黑邊
  const hullOf = (geo, cut, fix = false) => { const m = new THREE.Mesh(hullGeo(geo, fix), cut ? OUTC : OUT); m.raycast = () => {}; return m; };
  const CUT_KEYS = /^(cut_engine|cut_clutch|cut_gear|cut_rear|tank|engine_acc|fuel|electric|airfilter|airfilter_in|airintake|oilfilter|battery|liftpump)$/;   // liftpump：12/03 S1 輸油泵（噴油泵外側）跟著噴油泵剖掉   // 右側附件也剖開，曲軸活塞才看得到（12/02 A2：右前方油浴式空濾與進氣管一起剖）
  const MOVING = /^(wheel_FL|wheel_FR|wheel_RL|hub_RR|fan)$/;
  const HIDE = /^(wheel_RR|fender_R)$/;                       // 和教具一樣拆掉右後輪與擋泥板

  const veh = new THREE.Group(); scene.add(veh);
  const anim = { ready: false, theta: 0, roll: 0, wheels: [], fan: null };
  const visible = () => document.body.dataset.view === 'home' && canvas.offsetParent;

  // 引擎內部（和曳引機 2.1 同一組尺寸：4 缸、行程 100 mm、連桿 185 mm、點火順序 1-3-4-2）
  const U = m => m / UNIT, R = U(0.05), L = U(0.185), BORE = U(0.085), PIN_UP = 0.3;
  const CR = { y: -2.41, z: 0 }, CYL_X = [-2.86, -3.59, -4.32, -5.05], PIN = [0, Math.PI, Math.PI, 0], FLY_X = -5.78, FLY_R = 1.02;
  const part = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.add(hullOf(geo, false)); return m; };
  const cylX = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
  function engine(parent) {
    const crank = new THREE.Group(); crank.position.set(0, CR.y, CR.z); parent.add(crank);
    crank.add(part(cylX(0.13, CYL_X[0] - CYL_X[3] + 1.2).translate((CYL_X[0] + CYL_X[3]) / 2, 0, 0), ORANGE));
    CYL_X.forEach((x, i) => { const a = PIN[i];
      for (const s of [-1, 1]) { const w = part(new THREE.BoxGeometry(0.07, R + 0.42, 0.42), ORANGE); w.position.set(x + s * 0.17, Math.cos(a) * (R / 2 - 0.08), Math.sin(a) * (R / 2 - 0.08)); w.rotation.x = a; crank.add(w); }
      const p = part(cylX(0.1, 0.36), ORANGE); p.position.set(x, Math.cos(a) * R, Math.sin(a) * R); crank.add(p); });
    const fly = part(cylX(FLY_R, 0.16, 48), ORANGE); fly.position.set(FLY_X, CR.y, CR.z); parent.add(fly);
    const rods = CYL_X.map(x => { const m = part(new THREE.BoxGeometry(0.1, L, 0.14).translate(0, L / 2, 0), ORANGE); m.position.x = x; parent.add(m); return m; });
    const pistons = CYL_X.map(x => { const m = part(new THREE.CylinderGeometry(BORE / 2 - 0.01, BORE / 2 - 0.01, 0.42, 28).translate(0, PIN_UP - 0.21, 0), ORANGE); m.position.x = x; parent.add(m); return m; });
    return th => {
      crank.rotation.x = th; fly.rotation.x = th;
      CYL_X.forEach((x, i) => { const f = th + PIN[i], py = CR.y + Math.cos(f) * R, pz = Math.sin(f) * R, yp = CR.y + R * Math.cos(f) + Math.sqrt(L * L - (R * Math.sin(f)) ** 2);
        rods[i].position.set(x, py, pz); rods[i].rotation.set(Math.atan2(-pz, yp - py), 0, 0); pistons[i].position.set(x, yp, 0); });
    };
  }
  const HOOD_CUT = -6.87;   // 引擎蓋新切割線（儀表板前緣，和 tractor-lab.js 相同）
  // 依三角形重心（車身座標）把車身頂面拆出來：回傳 [其餘, 頂面]，沒有的部分為 null
  function splitDeck(o, root) {
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, names = Object.keys(geo.attributes), out = [[], []].map(() => Object.fromEntries(names.map(n => [n, []])));
    const M = root.matrixWorld.clone().invert().multiply(o.matrixWorld), pa = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let t = 0; t < pa.count; t += 3) {
      c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pa, t + k)); c.multiplyScalar(1 / 3).applyMatrix4(M);
      const w = c.x > HOOD_CUT && c.x < -5.45 && c.y > 1.25 && c.y < 1.8 && !(c.x < HOOD_CUT + 0.01 && Math.abs(c.z) > 1.7) ? 1 : 0;   // 兩側斜伸到儀表板的長三角形留在車身（和 tractor-lab.js 相同）
      for (const n of names) { const a = geo.attributes[n]; for (let k = 0; k < 3; k++) for (let j = 0; j < a.itemSize; j++) out[w][n].push(a.array[(t + k) * a.itemSize + j]); }
    }
    return out.map(o2 => { if (!o2.position.length) return null; const b = new THREE.BufferGeometry(); for (const n of names) b.setAttribute(n, new THREE.Float32BufferAttribute(o2[n], geo.attributes[n].itemSize, geo.attributes[n].normalized)); return b; });
  }
  function pivot(parent, meshes, c) { const p = new THREE.Group(); p.position.copy(c); parent.add(p); parent.updateMatrixWorld(true); p.updateMatrixWorld(true); meshes.forEach(m => p.attach(m)); return p; }

  async function load() {
    const { root } = await loadTractor(); const g = root.clone(true); veh.add(g); g.updateMatrixWorld(true);
    const byKey = {}; const list = []; g.traverse(o => { if (o.isMesh) list.push(o); });
    for (const o of list) {
      let n = o; while (n.parent && /^mesh_/.test(n.name || 'mesh_')) n = n.parent; const k = n.name;
      if (HIDE.test(k)) { o.visible = false; continue; }
      const cut = CUT_KEYS.test(k), move = MOVING.test(k);
      // 引擎蓋切割線後移（和 tractor-lab.js 的 SPLITS、HOOD_CUT 相同）：車身頂面 x HOOD_CUT～-5.45、y 1.25～1.8 的三角形拆出來，跟著引擎蓋掀開
      if (k === 'body' && o.material.name === 'Material') {
        const [rest, deck] = splitDeck(o, g);
        if (deck) { const d = new THREE.Mesh(deck, WHITE); d.position.copy(o.position); d.quaternion.copy(o.quaternion); d.scale.copy(o.scale); o.parent.add(d); d.add(hullOf(deck, false, true)); (byKey.hoodShut ||= []).push(d); }
        if (!rest) { o.visible = false; continue; } o.geometry = rest;
      }
      o.material = move ? ORANGE : cut ? WHITE_CUT : WHITE;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.add(hullOf(o.geometry, cut, true)); (byKey[k] ||= []).push(o);
    }
    // 12/03 幫手 R2：和曳引機頁一樣照教具：長引擎蓋（tractor-model.js 已烘成關閉姿勢、鼻罩另成固定的 nosecowl）教具沒有，不顯示；
    // 拆出的車身頂面（電瓶上方短蓋板）繞儀表板前緣的鉸鏈掀起 60°（和 tractor-lab.js 的 HOOD_CUT／HOOD_P1／HOOD_CLOSE 相同）
    // 12/03 Q1b（使用者更正：教具有裝長引擎蓋）：長引擎蓋和電瓶上方那一段是同一片，一起繞鉸鏈掀起 60°（影片 walk2_t34–35、t62）
    if (byKey.hoodShut) { const A = 60 * Math.PI / 180, P1 = new THREE.Vector3(HOOD_CUT, 1.67, 0);
      const rot = new THREE.Matrix4().makeTranslation(P1.x, P1.y, 0).multiply(new THREE.Matrix4().makeRotationZ(A)).multiply(new THREE.Matrix4().makeTranslation(-P1.x, -P1.y, 0));
      const hs = pivot(g, [...byKey.hoodShut, ...(byKey.hood || [])], new THREE.Vector3()); hs.applyMatrix4(rot); }
    anim.pose = engine(g);
    // 引擎左側程序零件（進氣、排氣歧管、雙聯濾清器，和曳引機頁同一份幾何）：白模；剖開的半圓殼內壁略暗
    buildLeftSide((geo, look) => { const m = part(geo, look.inner ? WHITE_CUT : WHITE); g.add(m); return m; });
    anim.dt = DT.buildDrivetrain(g, (geo, kind) => { const m = new THREE.Mesh(geo, /^(static|shoe|case|cover|flange|guard)$/.test(kind) ? WHITE : ORANGE); m.add(hullOf(geo, false)); return m; });   // 齒輪、軸：橘色
    // 車輪繞輪軸、風扇繞自身中心轉
    const AX_R = new THREE.Vector3(-12.8255, -2.405, 0), AX_F = new THREE.Vector3(-0.1165, -4.2525, 0);
    for (const [k, ax, r] of [['wheel_RL', AX_R, 1], ['hub_RR', AX_R, 1], ['wheel_FL', AX_F, 1.8], ['wheel_FR', AX_F, 1.8]]) if (byKey[k]) anim.wheels.push({ p: pivot(g, byKey[k], ax), r });
    if (byKey.fan) { const b = new THREE.Box3(); byKey.fan.forEach(m => b.expandByObject(m)); anim.fan = pivot(g, byKey.fan, g.worldToLocal(b.getCenter(new THREE.Vector3()))); }
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()); g.position.sub(c);
    anim.ready = true; resize(); canvas.classList.add("on");   /* 12/10：首頁的「載入 3D 模型…」看到 .on 就隱藏 */
  }
  function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w) return; renderer.setSize(w, h, false); for (const m of [OUT, OUTC]) m.uniforms.res.value.set(w, h); camera.aspect = w / h;
    const d = 38 / Math.min(1, camera.aspect * 0.9);   /* 12/05：首頁封面改扁（約 60vh），畫布跟區塊等高後用 38 */ /* 12/02：後輪距加寬（1.75 m）後，34 在擺頭到最大角時右後輪、前輪被畫布邊切掉；拉遠到 42、視線中心下移 0.5、往右 1.0（車身往畫面左移，右後輪不碰畫布右緣） */ camera.position.set(d * 0.2, d * 0.24, d * 0.95); camera.lookAt(1.0, -1.7, 0); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(wrap);
  let started = false;
  const tryStart = () => { if (!started && visible()) { started = true; load().catch(e => console.error(e)); } };
  addEventListener('hashchange', () => setTimeout(tryStart, 0)); addEventListener('scroll', tryStart, { passive: true, capture: true });
  new IntersectionObserver(es => es.some(e => e.isIntersecting) && tryStart()).observe(wrap);
  const clock = new THREE.Clock(); let a = -0.5;
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (!anim.ready || !visible()) return;
    if (!reduce) { a += dt * 0.18; anim.theta += dt * 4.5; anim.roll -= dt * 0.35; }   // 曲軸放慢到約 0.7 rev/s，看得清楚
    veh.rotation.y = -0.35 + Math.sin(a) * 0.45; veh.updateMatrixWorld(true);
    anim.pose(anim.theta); if (anim.fan) anim.fan.rotation.x = -anim.theta * 1.2;
    // 3 檔、離合器接合：車輪轉角由曲軸角度經總減速比推得
    const iT = DT.GEAR_I['3'] * DT.BEVEL * DT.FINAL, aW = -anim.theta / iT, { aHL, aHR, aMain } = DT.chain(aW, aW);
    anim.dt.pose({ aEng: anim.theta, aIn: anim.theta, aMain, aHL, aHR, aWL: aW, aWR: aW, clutch: 1, gear: '3', shift: 1, pto: 1 });
    anim.wheels.forEach(w => { w.p.rotation.z = aW * w.r; });
    CUT.copy(CUT0).applyMatrix4(veh.matrixWorld);
    renderer.render(scene, camera); });
}
// 首頁 2.x 清單：帶步驟跳到曳引機頁
document.addEventListener('click', e => { const a = e.target.closest('[data-goto^="machinery:"]'); if (!a || !window.LINK) return; e.preventDefault(); window.LINK.go('machinery', { step: +a.dataset.goto.split(':')[1] }); });
