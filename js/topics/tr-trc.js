// 原理圖鑑｜曳引機 3.3 差速器、3.4 最終減速與煞車、3.6 PTO：零件細節與小步引導（12/22 trc）
// 1. 模型細節（加在 tractor-drive.js 建好的傳動模型上，不改原本的零件）：
//    差速器：盤形齒輪鎖緊螺栓、差速器殼凸緣與軸頸、行星小齒輪止推墊片、殼體軸承、小齒輪軸承與鎖緊螺帽
//    煞車：蹄片腹板、上方錨銷、下方 S 形凸輪與凸輪軸、外側凸輪臂（拉桿接這裡）、兩條回位彈簧；蹄片改成繞錨銷擺開（原本是整片平移）
//    PTO：撥爪離合器的後段固定爪、撥叉與撥叉軸（跟套筒滑動）、輸出軸端倒角；PTO 安全護罩（教具沒有裝，示意，只在 3.6 第 4 小步與掛農具接 PTO 時顯示）
// 2. 小步：每節 4 個小步，每步一個鏡頭、一個高亮零件、一組設定（LAB）與兩張結果卡
// host 由 tractor-lab.js 提供（見 TRC.create 呼叫處）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sliceZ } from './tr-cad.js?v=1410';
import * as DT from './tractor-drive.js?v=1410';

const css = `
.trs-sub{margin:2px 0 8px}.trs-sub button{font-size:12.5px;padding:6px 2px;line-height:1.25}
.trs-t{margin:4px 0 6px}.trs-t h4{margin:0 0 4px;font-size:14.5px}.trs-t p{margin:0 0 6px;font-size:.86rem;line-height:1.6}
.trs-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0 4px}.trs-nav span{font-size:12px;color:var(--muted)}
`;
if (!document.getElementById('trs-css')) { const s = document.createElement('style'); s.id = 'trs-css'; s.textContent = css; document.head.appendChild(s); }

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const alongX = g => g.rotateZ(Math.PI / 2), alongZ = g => g.rotateX(Math.PI / 2);
const tag = (m, pid, sub) => { m.traverse(o => { if (o.isMesh) { o.userData.pid = pid; o.userData.sub = sub; } }); return m; };
// 環形扇區（xy 平面，角度從 +x 逆時針），沿 z 擠出 depth，置中
function sector(r0, r1, a0, a1, depth) {
  const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -depth / 2);
}
// 螺旋彈簧：沿 x、長度 1（呼叫端 scale.x 伸縮），半徑 r、圈數 n、線徑 w
function springGeo(r, n, w) {
  const pts = []; for (let i = 0; i <= n * 16; i++) { const t = i / (n * 16), a = t * n * Math.PI * 2; pts.push(V(t - 0.5, Math.cos(a) * r, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 16, w, 5, false);
}

// ---------- 數值（估計值，和 tractor-lab.js 的 3.3、3.4、3.6 相同來源） ----------
const Z_SIDE = 14, Z_SPIDER = 10;   // 半軸齒輪、行星小齒輪齒數（模型齒數）
const PSI_MAX = 0.045;              // 蹄片繞錨銷最大擺角（rad）：蹄片下端外移約 0.04 單位，正好碰到鼓

export function create(host) {
  const { M, P, drive, ts } = host;
  const S = { sub: { 8: 0, 9: 0, 15: 0 }, cur: null, hl: null, shield: false };
  const mk = (geo, col, pid, sub) => tag(M(geo, col, 'drive'), pid, sub);

  // ================= 差速器 =================
  const old = m => { drive.old.push(m); return m; };   // CAD 載入後換掉（tr-cad.js）
  const C = drive.carrier, STEEL = '#c3c9d1', DARK = '#5d656e', BRG = '#8d96a3';
  {
    // 差速器殼凸緣（盤形齒輪鎖在這裡）與兩端軸頸；跟殼一起轉
    const fl = new THREE.LatheGeometry([[0.42, -0.13], [0.6, -0.13], [0.6, -0.06], [0.42, -0.06]].map(([r, y]) => new THREE.Vector2(r, y)), 36);
    const neck = s => { const g = new THREE.CylinderGeometry(0.2, 0.26, 0.16, 24, 1, true); if (s < 0) g.rotateX(Math.PI); return g.translate(0, s * 0.33, 0); };
    C.add(old(mk(alongZ(mergeGeometries([fl, neck(1), neck(-1)])), '#9aa3ad', 'diff', '差速器殼')));
    // 盤形齒輪鎖緊螺栓 10 支：螺栓頭在盤形齒輪外側面（左側，z ≈ −0.31）
    const bolts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; bolts.push(alongZ(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6)).translate(Math.cos(a) * 0.52, Math.sin(a) * 0.52, -0.325)); }
    C.add(old(mk(mergeGeometries(bolts), DARK, 'diff', '盤形齒輪螺栓')));
    // 行星小齒輪背面的球面止推墊片（跟十字軸一起，不自轉）
    const w = []; for (const s of [-1, 1]) w.push(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 20).translate(0, s * 0.27, 0));
    C.add(old(mk(mergeGeometries(w), '#d9a42b', 'diff', '止推墊片')));
    // 十字軸固定銷（穿過殼，鎖住十字軸不讓它滑出）
    C.add(old(mk(alongZ(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6)).translate(0, 0.29, 0), DARK, 'diff', '十字軸固定銷')));
  }
  // 盤形齒輪改成環形（原本是實心圓盤，從右側看不到殼內的行星小齒輪）：端面的扇形三角形改成從半徑 0.42 開始
  {
    const cr = drive.gears.crown, g = cr.geometry.index ? cr.geometry.toNonIndexed() : cr.geometry.clone(), p = g.attributes.position, out = [], R0 = 0.44;
    const v = i => [p.getX(i), p.getY(i), p.getZ(i)], rad = a => Math.hypot(a[0], a[1]), h = a => { const r = rad(a) || 1; return [a[0] * R0 / r, a[1] * R0 / r, a[2]]; };
    for (let i = 0; i < p.count; i += 3) { const t = [v(i), v(i + 1), v(i + 2)], c = t.findIndex(a => rad(a) < 1e-4);
      if (c < 0) { out.push(...t.flat()); continue; }
      const e1 = t[(c + 1) % 3], e2 = t[(c + 2) % 3], h1 = h(e1), h2 = h(e2); out.push(...h1, ...e1, ...e2, ...h1, ...e2, ...h2); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); ng.computeVertexNormals();
    cr.geometry = ng; const hull = cr.children.find(o => o.isMesh); if (hull && host.hull) hull.geometry = host.hull(ng);
  }
  // 不轉：差速器殼兩端的錐形滾子軸承、小齒輪軸的兩個軸承；轉：小齒輪鎖緊螺帽
  {
    const brg = [];
    const side = s => [
      alongZ(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 28, 1, true)).translate(DT.DIFF_X, DT.AX_Y, s * 0.36), new THREE.RingGeometry(0.2, 0.3, 28).rotateY(s > 0 ? 0 : Math.PI).translate(DT.DIFF_X, DT.AX_Y, s * 0.41)];   // 套在殼的軸頸上（|z| 0.31–0.41）
    brg.push(...side(-1)); S.brgR = mk(mergeGeometries(side(1).map(g => g.toNonIndexed())), BRG, 'diff', '差速器軸承'); P.add(S.brgR);   // 右軸承分開：剖開差速器殼時一起切掉
    for (const dx of [0.95, 1.2]) brg.push(alongX(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 24, 1, true)).translate(DT.DIFF_X + dx, DT.Y0, 0), new THREE.RingGeometry(0.09, 0.17, 24).rotateY(Math.PI / 2).translate(DT.DIFF_X + dx + 0.045, DT.Y0, 0));
    P.add(mk(mergeGeometries(brg.map(g => g.index ? g.toNonIndexed() : g)), BRG, 'diff', '差速器軸承'));
    const nut = alongX(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 6)).translate(DT.DIFF_X + 1.32, 0, 0);
    drive.mainS.add(mk(nut, DARK, 'diff', '小齒輪鎖緊螺帽'));
  }

  // ================= 煞車（左右各一） =================
  const BR = {};
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const shoes = drive.shoes.filter(x => x.k === k), grp = shoes[0].m.parent, side = k === 'L' ? '左' : '右';
    // 蹄片腹板（鋼，跟蹄片一起擺）：前蹄 x > 0、後蹄 x < 0
    for (const sh of shoes) { const front = sh.a < Math.PI;   // a = π/2：前蹄（x > 0）；3π/2：後蹄
      const g = front ? sector(0.38, 0.5, -Math.PI / 2 + 0.3, Math.PI / 2 - 0.3, 0.04) : sector(0.38, 0.5, Math.PI / 2 + 0.3, 3 * Math.PI / 2 - 0.3, 0.04);
      const web = tag(M(g, '#9aa3ad', 'drive'), 'brake', side + '煞車蹄片'); sh.m.add(web); sh.front = front; sh.web = web; }
    // 錨銷（上方，蹄片繞它擺）
    const pin = mk(alongZ(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12)).translate(0, 0.44, 0), DARK, 'brake', side + '煞車錨銷'); grp.add(pin);
    // S 形凸輪（下方，凸輪軸往外伸出，外端是凸輪臂）
    const cam = new THREE.Group(); cam.position.set(0, -0.44, 0); grp.add(cam);
    cam.add(mk(mergeGeometries([new THREE.BoxGeometry(0.2, 0.06, 0.12), alongZ(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12)), alongZ(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 10)).translate(0, 0, s * 0.16)]), '#7d8894', 'brake', side + '煞車凸輪'));
    const arm = new THREE.Group(); arm.position.z = s * 0.3; cam.add(arm);   // 凸輪臂：往下 0.4
    arm.add(mk(new THREE.BoxGeometry(0.07, 0.46, 0.04).translate(0, -0.2, 0), '#3a3f45', 'brake', side + '煞車凸輪臂'));
    // 回位彈簧：下方（凸輪旁）一條、上方（錨銷旁）一條，跨在兩片蹄片之間
    const sg = springGeo(0.025, 7, 0.009);
    const spD = mk(sg, '#2f6fb0', 'brake', side + '蹄片回位彈簧'); spD.position.set(0, -0.28, 0); spD.scale.x = 0.24; grp.add(spD);
    const spU = mk(sg.clone(), '#2f6fb0', 'brake', side + '蹄片回位彈簧'); spU.position.set(0, 0.3, 0); spU.scale.x = 0.2; grp.add(spU);
    BR[k] = { grp, shoes, cam, arm, spD, spU, pin, s, LD: 1, LU: 1 };   // LD、LU：彈簧幾何的原長（程序幾何是 1，CAD 換上後是 rest_length）
  }
  // 右煞車鼓前半剖開（只在 3.4 說明欄打開、剖切模式時）：從前方看得到蹄片、凸輪、錨銷與彈簧。教具右側拆掉車輪與煞車蓋，這裡再把鼓剖開一半（示意）
  const DCL0 = new THREE.Plane(V(-1, 0, 0), DT.DIFF_X - 0.02), DCL = new THREE.Plane(V(-1, 0, 0), 1e4), dclip = [DCL];
  drive.side.R.hs.children.forEach(m => { const pr = (m.geometry && m.geometry.parameters) || {}; if (!m.isMesh || (pr.radiusTop !== 0.55 && pr.outerRadius !== 0.55)) return;
    m.material.clippingPlanes = dclip; m.material.side = THREE.DoubleSide; m.material.needsUpdate = true;
    const hull = m.children.find(o => o.isMesh); if (hull && host.outline) hull.material = host.outline(dclip); });
  // 差速器殼右半剖開（3.3 第 2–4 小步、剖切模式時）：看得到行星小齒輪、十字軸與兩個半軸齒輪；切面塗紅（示意）
  const Z_CASE = 0.05, CCL0 = new THREE.Plane(V(0, 0, -1), Z_CASE), CCL = new THREE.Plane(V(0, 0, -1), 1e4), cclip = [CCL];
  let caseCap = null;
  function clipMesh(m) { const o = m.userData.mat0 || m.material; o.clippingPlanes = cclip; o.side = THREE.DoubleSide; o.needsUpdate = true; delete o.userData.lk;
    const hull = m.children.find(x => x.isMesh); if (hull && host.outline) hull.material = host.outline(cclip); }
  function onCad() {   // CAD 零件換上後呼叫（tractor-lab.js useCad）
    clipMesh(drive.caseM); clipMesh(S.brgR);
    caseCap = mk(sliceZ(drive.caseM.geometry, Z_CASE - 0.001), '#c22a2a', 'diff', '差速器殼'); caseCap.visible = false; C.add(caseCap);
  }
  // 原本煞車拉桿接到鼓下方（z = ±1.55），改成每幀接到凸輪臂下端
  const _a = V(0, 0, 0), _e = V(0, -0.4, 0);

  // ================= PTO =================
  const PT = DT.PTO;
  // 撥爪離合器的後段固定爪（在後段軸上，套筒往後滑就咬進來）
  drive.ptoR.add(mk(alongX(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12)).translate(PT.xDog - 0.16, 0, 0), '#b08a2e', 'pto', 'PTO 撥爪（後段固定爪）'));
  {
    const g = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.push(new THREE.BoxGeometry(0.06, 0.05, 0.05).translate(PT.xDog - 0.105, Math.cos(a) * 0.12, Math.sin(a) * 0.12)); }
    drive.ptoR.add(mk(mergeGeometries(g), '#b08a2e', 'pto', 'PTO 撥爪（後段固定爪）'));
  }
  // 撥叉：半圈卡在套筒溝槽、往上接撥叉軸；跟著套筒前後滑（不轉）
  const fork = new THREE.Group(); fork.position.set(0, PT.y, PT.z); P.add(fork);
  fork.add(mk(mergeGeometries([new THREE.TorusGeometry(0.17, 0.022, 6, 16, Math.PI).rotateY(Math.PI / 2), new THREE.BoxGeometry(0.04, 0.2, 0.04).translate(0, 0.26, 0)]), '#7d8894', 'pto', 'PTO 撥叉'));
  const rail = mk(alongX(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8)).translate(0, 0, 0), '#7d8894', 'pto', 'PTO 撥叉軸'); rail.position.set(PT.xDog, PT.y + 0.36, PT.z); P.add(rail);
  // 輸出軸端倒角（教具：花鍵軸端倒角，見照片 pto）
  drive.ptoO.add(mk(alongX(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 12)).translate(-16.325, 0, 0), STEEL, 'pto', 'PTO 輸出軸'));
  // PTO 安全護罩（master shield，ISO 500 要求；教具沒有裝，這裡示意）：輸出軸上方的倒 U 形鈑金
  const shield = new THREE.Group(); shield.position.set(0, PT.outY, 0); P.add(shield); shield.visible = false;
  {
    const len = 0.85, x0 = -15.55, hood = alongX(new THREE.CylinderGeometry(0.42, 0.42, len, 28, 1, true, -0.15, Math.PI + 0.3)).translate(x0 - len / 2, 0, 0);
    const lip = [-1, 1].map(s => new THREE.BoxGeometry(len, 0.18, 0.03).translate(x0 - len / 2, -0.12, s * 0.42));
    shield.add(mk(mergeGeometries([hood.toNonIndexed(), ...lip.map(g => g.toNonIndexed())]), '#e8590c', 'pto', 'PTO 安全護罩（示意）'));
  }

  // ================= CAD 零件（PTO、煞車）：tr-misc.js 載入後呼叫一次 =================
  let drumCap = null, awayOn = false;
  const away = drive.side.R.case.children.filter(m => m.isMesh && (m.geometry.type === 'LatheGeometry' || (m.geometry.parameters || {}).depth > 0.6));   // away：3.4 第 3 小步拿開的零件（右喇叭管、切口、底板），看得到整組煞車
  function onMisc(K) {
    const H = drive, G = H.gears, kids = g => g.children.filter(m => m.isMesh), pto = sub => ({ pid: 'pto', sub });
    // ---- PTO ----
    const [shF] = kids(H.ptoF).filter(m => m !== G.ptoB), oldR = kids(H.ptoR).filter(m => m !== G.ptoC), [shO, ...oldO] = kids(H.ptoO).filter(m => m !== G.ptoD);
    for (const k of ['ptoA', 'ptoB', 'ptoD']) K.swap(G[k], k); K.swap(G.ptoC, 'pto_shaft_rear'); K.drop(oldR, oldO);   // 後段軸、固定爪、20 齒小齒輪是一整支
    K.swap(shF, 'pto_shaft_front', pto('PTO 軸（前段）')); K.swap(shO, 'pto_shaft_output', pto('PTO 輸出軸'));
    K.swap(H.ptoDog, 'pto_dog_sleeve', pto('PTO 撥爪離合器')); K.swap(kids(fork)[0], 'pto_shift_fork', pto('PTO 撥叉')); K.swap(rail, 'pto_shift_rail', pto('PTO 撥叉軸'));
    const [tube, flange] = kids(H.ptoGuard); K.swap(tube, 'pto_guard_sleeve', { col: null, ...pto('PTO 輸出軸護套') }); K.drop(flange);   // 顏色照教具（深色），開口兩側的紅切口沿用
    K.swap(kids(shield)[0], 'pto_master_shield', { col: null, ...pto('PTO 安全護罩（示意）') });
    // ---- 煞車 ----
    K.drop(H.brkOld); tag(H.brkCover, 'brake', '左煞車鼓外蓋');
    for (const [k, left] of [['L', true], ['R', false]]) {
      const B = BR[k], side = left ? '左' : '右', brk = n => ({ pid: 'brake', sub: side + n, left });
      for (const sh of B.shoes) { const f = sh.front ? 'front' : 'rear', two = { ...brk('煞車蹄片'), left: false };   // 蹄片左右通用
        K.drop(sh.web); K.swap(sh.m, 'brake_shoe_' + f, two); K.put(sh.m, 'brake_lining_' + f, { ...two, sub: side + '來令片' }); }
      K.swap(B.pin, 'brake_anchor_pin', brk('煞車錨銷')); K.swap(kids(B.cam)[0], 'brake_cam', brk('煞車凸輪')); K.swap(kids(B.arm)[0], 'brake_cam_lever', { ...brk('煞車凸輪臂'), left: false });
      if (!left) {   // 左側包在外蓋裡看不到，彈簧沿用程序幾何（省 1.7 萬個三角形）
        K.swap(B.spD, 'brake_spring_lower', { ...brk('蹄片回位彈簧'), left: false }); K.swap(B.spU, 'brake_spring_upper', { ...brk('蹄片回位彈簧'), left: false });
        B.spD.position.set(0, 0, 0); B.spU.position.set(0, 0, 0); B.LD = K.cad.part('brake_spring_lower').rest_length; B.LU = K.cad.part('brake_spring_upper').rest_length;
        // 底板：剖開時前半開窗（看得到蹄片），駕駛模式或剖切關閉時換成整片
        K.put(B.grp, 'brake_backing_plate_open', brk('煞車底板')).userData.cutOnly = true; const full = K.put(B.grp, 'brake_backing_plate', brk('煞車底板')); full.userData.cutCloser = true; full.visible = false;
      } else K.put(B.grp, 'brake_backing_plate', brk('煞車底板'));
      // 鼓：同一個網格換幾何，右側的剖切面與描邊（dclip）照舊
      const drum = kids(H.side[k].hs).find(m => (m.geometry.parameters || {}).radiusTop === 0.55), web = kids(H.side[k].hs).find(m => (m.geometry.parameters || {}).outerRadius === 0.55);
      K.swap(drum, 'brake_drum', brk('煞車鼓')); K.drop(web);
    }
    // 凸輪臂穿出喇叭管的地方：鑄件上的凸包＋槽口（推測；原本臂直接穿過管壁）。右側下方剖開，只在蓋板補上時顯示
    for (const [k, s] of [['L', -1], ['R', 1]]) { const z = s * 0.31, g = [alongZ(new THREE.CylinderGeometry(0.125, 0.125, 0.2, 24)).translate(0, -0.45, z).toNonIndexed()];
      const boss = tag(M(mergeGeometries(g), '#86b99a', 'drive'), 'final', (s < 0 ? '左' : '右') + '後軸喇叭管'), slot = tag(M(new THREE.BoxGeometry(0.2, 0.012, 0.1).translate(0, -0.572, z), '#2b2f33', 'drive', { outline: false }), 'final', (s < 0 ? '左' : '右') + '後軸喇叭管');
      for (const m of [boss, slot]) { BR[k].grp.add(m); if (s > 0) { m.userData.cutCloser = true; m.visible = false; } } }
    away.push(...BR.R.grp.children.filter(m => /^cad_brake_backing/.test(m.name))); awayOn = null;
    // 右煞車鼓的切面（紅）：在 x = −0.02 切開；鼓會轉、切面不動
    const xc = -0.021, flat = sliceZ(K.cad.geometry('brake_drum').clone().rotateY(-Math.PI / 2), xc).rotateY(Math.PI / 2), g = new THREE.Group(); g.position.set(DT.DIFF_X, DT.AX_Y, 0); g.rotation.x = -DT.TILT; P.add(g);
    drumCap = tag(M(flat, '#c22a2a', 'drive', { outline: false }), 'brake', '右煞車鼓'); drumCap.visible = false; g.add(drumCap);
  }

  // ---------- 每幀：煞車凸輪與蹄片、PTO 撥叉、護罩 ----------
  function pose({ brakeL = 0, brakeR = 0 }) {
    for (const [k, b] of [['L', brakeL], ['R', brakeR]]) { const B = BR[k], psi = b * PSI_MAX, phi = b * 0.55;
      B.cam.rotation.z = phi;   // 凸輪轉 → 撐開蹄片下端
      for (const sh of B.shoes) { const r = sh.front ? psi : -psi, c = Math.cos(r), sn = Math.sin(r);
        sh.m.rotation.z = r; sh.m.position.set(0.44 * sn, 0.44 - 0.44 * c, 0); }   // 繞錨銷（0, 0.44）擺：position = A − R·A
      B.spD.scale.x = (0.24 + 2 * 0.72 * Math.sin(psi)) / B.LD; B.spU.scale.x = (0.2 + 2 * 0.14 * Math.sin(psi)) / B.LU;   // 離錨銷 0.72／0.14：蹄片擺開時拉長
      // 拉桿：起點不變（踏板臂下端），終點改到凸輪臂下端
      const rod = k === 'L' ? drive.rods.BL : drive.rods.BR; _a.copy(rod.position);
      B.grp.updateMatrix(); B.cam.updateMatrix(); B.arm.updateMatrix();
      const end = _e.clone().set(0, -0.4, 0).applyMatrix4(B.arm.matrix).applyMatrix4(B.cam.matrix).applyMatrix4(B.grp.matrix);
      rod.set(_a, end); }
    if (ts.open && !ts.drive && ts.cut && ts.step === 9 && at(9) !== 2) DCL.copy(DCL0).applyMatrix4(P.matrixWorld); else DCL.set(DCL0.normal, 1e4);
    const open = !!caseCap && ts.open && !ts.drive && ts.cut && ts.step === 8 && at(8) > 0;
    if (open) CCL.copy(CCL0).applyMatrix4(P.matrixWorld); else CCL.set(CCL0.normal, 1e4);
    if (caseCap && caseCap.visible !== open) { caseCap.visible = open; host.markDirty(); }
    { const on = !!ts.open && !ts.drive && ts.step === 9 && at(9) === 2; if (on !== awayOn) { awayOn = on; for (const m of away) m.traverse(o => o.layers.set(on ? 1 : 0)); host.markDirty(); } }   // 用 layers：不動 visible（剖切開關在管）
    if (drumCap) { const on = !!ts.open && !ts.drive && !!ts.cut && ts.step === 9 && at(9) !== 2; if (drumCap.visible !== on) { drumCap.visible = on; host.markDirty(); } }
    fork.position.x = drive.ptoDogG.position.x; rail.position.x = drive.ptoDogG.position.x;
    const want = (ts.open && !ts.drive && ts.step === 15 && at(15) === 3) || !!(host.toolPto && host.toolPto());
    if (shield.visible !== want) { shield.visible = want; host.markDirty(); }
    if (S.hl && (!ts.open || ts.drive || ts.step !== S.cur)) { S.hl = null; S.cur = null; host.hl(null); }
  }

  // ================= 小步 =================
  // o：3D 佈置與標籤的編號（at(k)），和顯示順序分開；ctl：這一步自己的操作
  const at = k => SUBS[k][S.sub[k]].o;
  const LAB = () => host.LAB();
  const SUBS = {
    8: [
      { o: 0, t: '盤形齒輪與差速器', c: '位置與減速', shot: [[-8.9, -0.75, 3.7], [-11.6, -2.4, 0]], hl: null, set: L => { L.bR = 40; L.dMode = 'drive'; },
        p: '軸的末端是 12 齒的<b>小齒輪</b>（pinion），咬住 48 齒的橘色<b>盤形齒輪</b>（crown wheel），轉速變成四分之一。盤形齒輪鎖在灰色的差速器殼上（左側，推測），動力從殼裡分到左右兩根半軸，再往外經過煞車鼓，到最終減速（{gl34}）。',
        r: [['trs-a', '小齒輪轉速'], ['trs-b', '盤形齒輪轉速']] },
      { o: 2, t: '這台車轉彎時的輪速', c: '轉彎', shot: [[-9.7, -0.9, 3.4], [-11.92, -2.4, 0.1]], hl: 'p:diff:行星小齒輪', set: L => { L.bR = 4; L.dMode = 'drive'; },
        p: '這一步把殼的右半邊剖開（示意）。兩個後輪相距 1.75 m（估計值），把左轉半徑拉到最小的 2.5 m，右輪就要轉得比左輪快一倍多。這個差距由裡面黃色的兩個小齒輪吸收，怎麼做到的見<a href="#diff" data-goto="diff:2">錐齒輪差速器</a>。一輪陷在泥裡時要踩差速鎖，在 {gl52}。',
        ctl: h => h.ctl('l-bR', '左轉半徑（後軸中心；拉到最右＝直行）', 2.5, 40, 0.5),
        r: [['trs-a', '外 ÷ 內 輪速比'], ['trs-b', '小齒輪自轉']] },
    ],
    9: [
      { o: 0, t: '最終減速', c: '最終減速', shot: [[-10.2, 0.2, 7.9], [-11.7, -2.0, 2.9]], hl: 'g:bullR', set: L => { L.pedF = 0; L.brk = 'both'; },
        p: '半軸末端的小齒輪只有 9 齒，帶動輪軸上 54 齒的<b>大齒圈</b>（bull gear），車輪轉得慢 6 倍，扭矩大 6 倍（估計值）。車輪就鎖在外面這個圓盤上。教具的殼體開了窗，齒尖塗成黃色，走到旁邊就看得到。',
        r: [['trs-a', '半軸轉速'], ['trs-b', '車輪轉速']] },
      { o: 2, t: '半軸上的煞車鼓', c: '煞車鼓', shot: [[-10.6, -1.75, 3.7], [-11.92, -2.38, 1.55]], hl: 'p:brake:右煞車凸輪', set: L => { L.pedF = 100; L.brk = 'both'; },
        p: '<b>煞車鼓</b>（brake drum）套在半軸上，在最終減速的前面。這裡的扭矩只有車輪的六分之一，所以直徑 17 cm 的小鼓（估計值）就煞得住整台車。3D 先拿掉外面的喇叭管和底板。把踏板力往上拉，拉桿帶動黑色的臂，黃色凸輪就把兩片蹄片撐開。蹄片怎麼把自己拉緊，見<a href="#brake" data-goto="brake:2">領蹄與從蹄</a>。',
        ctl: h => h.ctl('l-pedF', '煞車踏板力', 0, 400, 10),
        r: [['trs-b', '每側煞車鼓力矩（估計值）'], ['r-bka', '減速度（估計值）']] },
    ],
    15: [
      { o: 0, t: 'PTO 的動力路徑', c: '路徑', shot: [[-8.8, 1.2, 14.0], [-11.0, -2.6, 0.4]], hl: 'p:pto:PTO 軸（前段）', set: L => { L.pto = 'on'; L.tool = 'none'; },
        p: '車尾伸出來的花鍵軸叫<b>動力輸出軸</b>（power take-off, PTO）。跟著黃色的軸往車尾看，動力在離合器之前就接出來（本頁簡化），到後面由 20 齒帶 73 齒減速（推測），再送到車尾。所以車子停著、掛空檔，農具照樣轉。按不同的引擎轉速，看它跟著變。',
        ctl: h => h.labRpm(), r: [['trs-a', 'PTO 轉速'], ['trs-b', '引擎轉速']] },
      { o: 1, t: '接合與分離', c: '接合', fade: true, shot: [[-14.5, -1.7, 3.6], [-14.1, -2.75, 0.4]], hl: 'p:pto:PTO 撥爪離合器', set: L => { L.pto = 'off'; L.tool = 'none'; },
        p: '排檔桿左邊的小桿子管 PTO。按「PTO 接合」，黃色的套筒往後滑，6 個爪咬進後段軸，車尾才開始轉。這種<b>撥爪離合</b>（dog clutch，推測）不能慢慢接，要等引擎怠速、農具停住再扳，原因見<a href="#gearbox" data-goto="gearbox:1">三種接合方式</a>。',
        ctl: h => h.labSeg('pto', [['off', 'PTO 分離'], ['on', 'PTO 接合']]), r: [['trs-b', '後段軸轉速']] },
      { o: 3, t: '540 rpm 與農具', c: '帶農具', shot: [[-29.5, 5, 18.5], [-17.2, -2.7, 0]], hl: 'p:pto:PTO 安全護罩（示意）', set: L => { L.pto = 'on'; L.tool = 'tiller'; }, rpm: 1970,
        p: '農具的刀和齒輪都照 <b>540 rpm</b> 設計，這台要把手油門定在 1,970 rpm 才剛好（減速比 3.65，估計值）。想走快走慢就換檔，不動油門。轉動中的傳動軸會捲住衣服，農機的重傷事故常常這樣發生，所以軸上面要有護罩（橘色，教具沒有裝，這裡是示意）。',
        ctl: h => h.labSeg('tool', [['none', '無農具'], ['tiller', '旋耕機'], ['mower', '割草機']]) + h.ctl('l-ptoP', '農具吸收功率', 2, 25, 0.5), r: [['trs-a', 'PTO 轉速'], ['trs-b', 'PTO 軸扭矩']] },
    ],
  };
  const has = k => !!SUBS[k];
  function bodyHTML(k) { const i = S.sub[k], st = SUBS[k][i];
    return `<div class="trs-t"><h4 class="es-h">${i + 1}. ${st.t}</h4><p>${st.p.replace('{gl52}', host.gl(12, '5.2')).replace('{gl34}', host.gl(9, '3.4'))}</p>${st.ctl ? st.ctl(host.ui()) : ''}</div>`; }
  function html(k) {
    const L = SUBS[k], i = S.sub[k];
    return `<div class="trs" data-trs="${k}"><div class="seg trs-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((s, j) => `<button type="button" role="tab" data-trs-sub="${j}" aria-pressed="${j === i}" aria-selected="${j === i}" title="${s.t}">${j + 1}. ${s.c}</button>`).join('')}</div>
      <div id="trs-body">${bodyHTML(k)}</div>
      <div class="trs-nav"><button type="button" class="tool-btn" data-trs-go="-1" ${i ? '' : 'disabled'}>← 上一小步</button><span id="trs-pos">${i + 1} / ${L.length}</span><button type="button" class="tool-btn primary" data-trs-go="1" ${i < L.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  // 小步結果卡（放在本節操作框後面，成為第一組結果卡）
  const resHTML = k => { const r = SUBS[k][S.sub[k]].r; return `<div class="res" id="trs-res">${r.map(([id, l]) => `<div><span id="${id}-l">${l}</span><b id="${id}"></b></div>`).join('')}</div>`; };
  function go(k, i, fly = true) {
    const L = SUBS[k]; i = Math.max(0, Math.min(L.length - 1, i)); S.sub[k] = i; const st = L[i];
    const lab = LAB(); st.set(lab); if (st.rpm) host.setThr(st.rpm);
    host.syncLab();   // 滑桿、分段鈕與 3D 跟著新設定
    const box = document.querySelector(`.trs[data-trs="${k}"]`);
    if (box) { box.querySelector('#trs-body').innerHTML = bodyHTML(k);
      box.querySelectorAll('[data-trs-sub]').forEach(x => { const on = +x.dataset.trsSub === i; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
      box.querySelector('[data-trs-go="-1"]').disabled = !i; box.querySelector('[data-trs-go="1"]').disabled = i >= L.length - 1; const p = box.querySelector('#trs-pos'); if (p) p.textContent = `${i + 1} / ${L.length}`;
      box.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { S.hl = null; host.hl(null); })); }
    const rs = document.getElementById('trs-res'); if (rs) rs.outerHTML = resHTML(k);
    S.cur = k; S.hl = st.hl; host.hl(st.hl);
    if (fly) host.fly(st.shot, !!st.fade);   // fade：鏡頭到位後把擋住的外殼淡出（mach-orbit.js 遮擋淡出）
    host.updLab(); host.markDirty();
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-trs-sub],[data-trs-go]'); if (!t) return; const box = t.closest('.trs'); if (!box) return;
    const k = +box.dataset.trs; go(k, t.dataset.trsSub != null ? +t.dataset.trsSub : S.sub[k] + +t.dataset.trsGo);
  });
  // 進入本節（render 之後）：套用目前小步的設定與高亮，不移動鏡頭（鏡頭用本節預設）
  function enter(k) { if (!has(k)) return; S.cur = k; const st = SUBS[k][S.sub[k]]; if (k === 15 && at(15) === 0 && LAB().pto !== 'on') { st.set(LAB()); host.syncLab(); }   // 3.6 一進來 PTO 就接合：第 1 步講的是動力怎麼傳過去
    S.hl = st.hl; host.hl(st.hl); }
  // 3D 標籤（每幀呼叫）：本節基本標籤＋這一小步的零件
  const EXTRA = {
    8: [[['小齒輪軸承', [DT.DIFF_X + 1.1, -1.95, 0.2]]], [['十字軸', [DT.DIFF_X, -2.02, 0.05]]], [['十字軸', [DT.DIFF_X, -2.02, 0.05]], ['半軸齒輪', [DT.DIFF_X, -2.52, 0.2]]], [['差速器殼', [DT.DIFF_X - 0.3, -2.12, 0]]]],
    9: [[], [], [['S 形凸輪', [DT.DIFF_X, DT.HY - 0.45, 1.8]], ['錨銷', [DT.DIFF_X, DT.HY + 0.5, 1.7]], ['來令片', [DT.DIFF_X + 0.54, DT.HY + 0.2, 1.7]], ['回位彈簧', [DT.DIFF_X, DT.HY - 0.08, 1.65]], ['凸輪臂', [DT.DIFF_X + 0.15, DT.HY - 0.7, 1.95]]], []],
    15: [[], [['撥叉', [DT.PTO.xDog, DT.PTO.y + 0.45, DT.PTO.z + 0.1]], ['後段固定爪', [DT.PTO.xDog - 0.16, DT.PTO.y - 0.2, DT.PTO.z + 0.1]], ['20 齒小齒輪', [DT.PTO.xR, DT.PTO.y - 0.2, DT.PTO.z + 0.1]], ['73 齒大齒輪', [DT.PTO.xR, DT.PTO.outY + 0.5, 0.1]]], [], [['安全護罩（示意）', [-16.0, DT.PTO.outY + 0.5, 0.3]]]],
  };
  const labels = (k, base) => k === 9 && at(9) === 2 ? base.filter(l => !/喇叭管|大齒圈|小齒輪|凸緣/.test(l[0])).concat(EXTRA[9][2]) : k === 8 && at(8) === 0 ? base.filter(l => l[0] !== '行星小齒輪').concat([['差速器殼', [DT.DIFF_X, -2.15, 0.35]]], EXTRA[8][0]) : (   // 第 1 小步殼沒剖開，看不到行星小齒輪
    EXTRA[k] && EXTRA[k][at(k)] ? base.concat(EXTRA[k][at(k)]) : base);
  // 結果卡讀值（updLab 呼叫）。v：{ vL, vR }（m/s，台架）、rWheel、rpm、pto
  function upd(k, o) {
    if (!has(k)) return; const { put, fmt } = host, i = at(k), rpmOf = v => Math.abs(v) / o.rW * 60 / (Math.PI * 2);
    if (k === 8) { const nL = rpmOf(o.vL), nR = rpmOf(o.vR), nC = (nL + nR) / 2 * DT.FINAL, nS = Math.abs(nL - nR) / 2 * DT.FINAL * Z_SIDE / Z_SPIDER;
      if (i === 0) { put('trs-a', `${fmt(nC * DT.BEVEL)} rpm`); put('trs-b', `${fmt(nC)} rpm`); }
      if (i === 1) { put('trs-a', `${fmt(nL * DT.FINAL)}／${fmt(nR * DT.FINAL)} rpm`); put('trs-b', `${fmt(nS)} rpm`); }
      if (i === 2) { put('trs-a', nL > 0.01 ? `${fmt(nR / nL, 2)} 倍` : '—'); put('trs-b', `${fmt(nS)} rpm`); }
      if (i === 3) { put('trs-a', `${fmt(nL, 1)} rpm（殼速的 2 倍）`); put('trs-b', `${fmt(nR, 1)} rpm（停住）`, true); } }
    if (k === 9) { const nL = rpmOf(o.vL), nR = rpmOf(o.vR);
      if (i === 0) { put('trs-a', `${fmt(nR * DT.FINAL)} rpm`); put('trs-b', `${fmt(nR, 1)} rpm`); }
      if (i === 1) { put('trs-a', `${fmt(nR * DT.FINAL)} rpm`); put('trs-b', `${fmt(nR, 1)} rpm`); }
      if (i === 2) { put('trs-a', `${fmt(o.Fs)} N`); put('trs-b', `${fmt(o.Td)} N·m`); }
      if (i === 3) { put('trs-a', `${fmt(nL, 1)} rpm`); put('trs-b', `${fmt(nR, 1)} rpm`); } }
    if (k === 15) { const np = o.rpm / DT.PTO.i;
      if (i === 0) { put('trs-a', o.pto ? `${fmt(np)} rpm` : '0（分離）'); put('trs-b', `${fmt(o.rpm)} rpm`); }
      if (i === 1) { put('trs-a', o.pto ? '接合：套筒咬住後段' : '分離：後段不轉'); put('trs-b', o.pto ? `${fmt(np)} rpm` : '0 rpm'); }
      if (i === 2) { put('trs-a', o.pto ? `${fmt(np)} rpm` : '0（分離）'); put('trs-b', o.pto ? `${np >= 540 ? '+' : '−'}${fmt(Math.abs(np - 540))} rpm`: '—', o.pto && Math.abs(np - 540) > 30); }
      if (i === 3) { put('trs-a', o.pto ? `${fmt(np)} rpm` : '0（分離）'); put('trs-b', `${fmt(o.T)} N·m`); } }
  }
  return { shot: k => has(k) ? SUBS[k][S.sub[k]].shot : null, fade: k => has(k) && !!SUBS[k][S.sub[k]].fade, pose, onCad, onMisc, html, resHTML, enter, labels, upd, has, sub: k => S.sub[k], mode: () => LAB().dMode };
}
