import { clampK } from './tr-trb.js?v=1320';
// 原理圖鑑｜曳引機 5.1 轉向機構、5.2 踏板、煞車與差速鎖：小步引導＋補強的 3D 細節（12/22 幫手 tre）。
// 做法同 2.1／2.2（engine-steps.js）：每節分 4 小步，每一小步有會改 3D 的操作、一張即時重畫的小圖、只放數值的結果卡。
// 3D 補件（第一次進入第 5 章時才建立）：
//   轉向：轉向機內的扇形齒（sector，跟著搖臂擺）、兩側主銷（kingpin）與黃油嘴、直拉桿與橫拉桿兩端的球頭（ball joint，每幀跟著連桿）
//   踏板：左右煞車踏板的連接片（interlock plate，可扣上／翻開）、差速鎖踏鈕（推測，教具踏台右前方的圓形止滑鈕）
// host：tractor-lab.js 提供（見 SP = createSteerPedal(...)）
const css = `
.sp-cv{width:100%;display:block;margin:6px 0 8px}
`;
if (!document.getElementById('sp-css')) { const s = document.createElement('style'); s.id = 'sp-css'; s.textContent = css; document.head.appendChild(s); }

const D2R = Math.PI / 180;
export function createSteerPedal(host) {
  const { THREE, M, P, LK, W, VEH, DT, LAB, dv, ts, ENG, BK, fmt, put, q, ctl, res, labSeg } = host;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const est = '（估計值）';
  const S = { sub: { 11: 0, 12: 0 }, cur: null, built: false,
    clPed: 0, brF: 120, brSide: 'L', link: 'off', hb: 'off', hand: ENG.idle, linkA: -2.6, btn: 0 };

  // ---------- 3D 補件 ----------
  const X = {};
  function build() {
    if (S.built || !host.ready()) return; S.built = true;
    const pr = host.model.parts;
    // (1) 轉向機扇形齒：搖臂軸（LK.PP 的 x、y）上、正對蝸桿（z ≈ 0.055）。蝸桿軸線最靠近搖臂軸的點約在 (-7.72, -1.105)，中心距 0.32（由 SBOX 算得）
    { const g = new THREE.Group(); g.position.set(LK.PP.x, LK.PP.y, 0.055); P.add(g); X.sector = g;
      const sh = new THREE.Shape(), a0 = Math.PI + 0.33 - 0.55, a1 = Math.PI + 0.33 + 0.55, n = 5, R0 = 0.17, R1 = 0.215;
      sh.moveTo(0, 0);
      for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 0.5) / n, c = a0 + (a1 - a0) * (k + 1) / n;
        sh.lineTo(Math.cos(a) * R0, Math.sin(a) * R0); sh.lineTo(Math.cos(a + 0.03) * R1, Math.sin(a + 0.03) * R1); sh.lineTo(Math.cos(b) * R1, Math.sin(b) * R1); sh.lineTo(Math.cos(c - 0.05) * R0, Math.sin(c - 0.05) * R0); }
      sh.lineTo(0, 0);
      const sec = M(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05), '#c9cdd2', 'steer'); tagP(sec, 'steering', '轉向扇形齒');
      g.add(sec);
      const shaft = M(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 14).rotateX(Math.PI / 2).translate(0, 0, -0.33), '#b9bdc0', 'steer'); tagP(shaft, 'steering', '搖臂軸（轉向）'); g.add(shaft); X.secM = [sec, shaft]; }
    // (2) 主銷：轉向節繞它轉（W.front[].kp），垂直銷＋上端黃油嘴（教具照片 frontaxle：轉向節上下各一個銷座）
    X.kp = [];
    for (const f of W.front) { const c = f.kp, geo = [new THREE.CylinderGeometry(0.06, 0.06, 1.25, 14).translate(c.x, -3.1, c.z), new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6).translate(c.x, -2.44, c.z),
        new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8).translate(c.x, -2.34, c.z), new THREE.SphereGeometry(0.035, 8, 6).translate(c.x, -2.27, c.z)];
      const m = M(host.merge(geo.map(g => g.toNonIndexed())), '#d3d7db', 'steer'); tagP(m, 'steering', '主銷'); P.add(m); X.kp.push(m); }
    // (3) 球頭：直拉桿兩端、兩支橫拉桿兩端（位置每幀由連桿姿態算）
    X.balls = [];
    for (let k = 0; k < 6; k++) { const m = M(new THREE.SphereGeometry(0.085, 14, 10), '#b9bdc0', 'steer'); tagP(m, 'steering', '球頭'); P.add(m); X.balls.push(m); }
    // (4) 煞車踏板連接片：掛在左煞車踏板（W.ped.BL）踏墊外側，扣上時橫跨到右踏板；翻開時平貼回左踏墊上
    if (W.ped && pr.pedal_BL && pr.pedal_BR) {
      const pad = (grp, ms) => { const inv = grp.matrixWorld.clone().invert(), v = new THREE.Vector3(), b = new THREE.Box3(); let top = -1e9;
        const pts = []; for (const m of ms) { m.updateMatrixWorld(true); const pa = m.geometry.attributes.position, mw = inv.clone().multiply(m.matrixWorld);
          for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(mw); pts.push(v.clone()); top = Math.max(top, v.y); } }
        for (const p of pts) if (p.y > top - 0.12) b.expandByPoint(p); return b; };
      W.ped.BL.updateMatrixWorld(true); W.ped.BR.updateMatrixWorld(true);
      const bl = pad(W.ped.BL, pr.pedal_BL), br = pad(W.ped.BR, pr.pedal_BR);
      X.padBL = bl; X.padBR = br;
      const zL = bl.max.z < br.min.z ? bl.max.z : bl.min.z, zR = bl.max.z < br.min.z ? br.min.z : br.max.z, dir = Math.sign(zR - zL) || 1;
      const cx = (bl.min.x + bl.max.x) / 2, y = Math.max(bl.max.y, br.max.y) + 0.03, span = Math.abs(zR - zL) + 0.25;
      const hinge = new THREE.Group(); hinge.position.set(cx, y, zL); W.ped.BL.add(hinge); X.link = hinge; X.linkDir = dir;
      const plate = M(new THREE.BoxGeometry(0.16, 0.035, span).translate(0, 0, dir * span / 2), '#c9cdd2', 'pedal'); tagP(plate, 'pedal', '煞車踏板連接片'); hinge.add(plate);
      const hook = M(new THREE.BoxGeometry(0.16, 0.12, 0.035).translate(0, -0.06, dir * span), '#c9cdd2', 'pedal'); tagP(hook, 'pedal', '煞車踏板連接片'); hinge.add(hook);   // 末端下彎的扣爪：勾住右踏墊外緣
      const pin = M(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8).rotateZ(Math.PI / 2), '#e3e6ea', 'pedal'); tagP(pin, 'pedal', '煞車踏板連接片'); hinge.add(pin);
      // (5) 差速鎖踏鈕（推測）：右煞車踏板外側、前方的圓形黑色止滑鈕，下面一支細柱（照片 pedals：踏台右前角的黑色圓鈕）
      // 12/22 tri：原本 g.position.set／P.add 被併進註解，踏鈕沒加進場景；改放在左踏墊前方 0.55、鈕面和踏墊同高（照片：踏台前緣、煞車踏板內側）
      const g = new THREE.Group(), pv = W.ped.BL.position; const bx = pv.x + Math.max(bl.max.x, br.max.x) + 0.55, bz = pv.z + (bl.min.z + bl.max.z) / 2 - dir * 0.15, by = pv.y + Math.max(bl.max.y, br.max.y) - 0.3;   // 踏板樞軸座標 → 車身座標
      g.position.set(bx, by, bz); P.add(g); X.btn = g; X.btnY = by;
      const cap = M(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20).translate(0, 0.32, 0), '#2a2d31', 'pedal'); tagP(cap, 'pedal', '差速鎖踏鈕'); g.add(cap);
      const knurl = M(host.merge([-0.06, 0, 0.06].flatMap(d => [new THREE.BoxGeometry(0.2, 0.015, 0.02).translate(0, 0.35, d).toNonIndexed(), new THREE.BoxGeometry(0.02, 0.015, 0.2).translate(d, 0.35, 0).toNonIndexed()])), '#5a5f66', 'pedal', { outline: false }); tagP(knurl, 'pedal', '差速鎖踏鈕'); g.add(knurl);
      const stem = M(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8).translate(0, -0.15, 0), '#b9bdc0', 'pedal'); tagP(stem, 'pedal', '差速鎖踏鈕'); g.add(stem);
    }
    if (X.K) try { cadSteer(); } catch (e) { console.warn('轉向 CAD 套用失敗', e); } host.refresh();
  }
  // ---- CAD 零件（tr-misc.js）：扇形齒與搖臂軸、主銷、黃油嘴、球頭。資料先到就在 build() 裡一起換；後到就等到時再換 ----
  function onMisc(K) { X.K = K; if (S.built) cadSteer(); }
  // 球頭位置：由原模型拉桿端的外框量得（車身座標、直行時）。c 球心、n 球銷方向（指向臂）、gap 臂比 CAD 錐孔厚多少（槽形螺帽往外移）
  const JOINTS = () => { const kn = l => (W.front.find(f => f.left === l) || {}).steerP; return [
    { rod: LK.drag, arm: LK.pit, c: [-7.418, -1.86, -1.458], n: [0, 0, 1], gap: 0.065 }, { rod: LK.drag, arm: LK.bell, c: [-0.138, -1.953, -1.044], n: [0, -1, 0], gap: 0.04 },
    { rod: LK.tie.L, arm: LK.bell, c: [-1.278, -2.546, -0.286], n: [0, -1, 0], gap: 0.056 }, { rod: LK.tie.L, arm: kn(true), c: [-1.227, -2.696, -3.63], n: [0, -1, 0], gap: 0 },
    { rod: LK.tie.R, arm: LK.bell, c: [-1.282, -2.546, 0.26], n: [0, -1, 0], gap: 0.056 }, { rod: LK.tie.R, arm: kn(false), c: [-1.295, -2.696, 3.607], n: [0, -1, 0], gap: 0 }]; };
  function cadSteer() {
    const K = X.K, pr = host.model.parts, st = sub => ({ sys: 'steer', pid: 'steering', sub }); if (X.cad || !K) return; X.cad = true;
    // 搖臂繞斜軸擺（連桿簡化），和搖臂軸不同軸：軸只伸到搖臂孔裡（z −0.56），打滿時才不會從螺帽旁穿出來
    const sg = K.cad.geometry('steering_sector').clone(), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) if (sp.getZ(i) < -0.615) sp.setZ(i, -0.615);
    K.drop(X.secM); K.put(X.sector, 'steering_sector', { ...st('轉向扇形齒'), geo: sg });
    // 主銷：原模型前軸端座裡已有一支光滑的銷，換成有油槽與鎖銷平面的主銷；中心對齊端座（x −0.1）
    K.drop(X.kp); for (const m of pr.steering || []) K.trim(m, v => v.every(p => Math.hypot(p.x + 0.1, Math.abs(p.z) - 3.62) < 0.085));
    const pin = K.cad.geometry('kingpin').clone(), pp = pin.attributes.position; for (let i = 0; i < pp.count; i++) if (pp.getY(i) < -3.3) pp.setY(i, pp.getY(i) + 0.2);   // 下端縮短：端座下緣在 y −3.45，再長會插進轉向節
    X.kp = W.front.map(f => { const g = new THREE.Group(); g.position.set(-0.1, 0, f.kp.z); P.add(g); K.put(g, 'kingpin', { ...st('主銷'), geo: pin }); K.put(g, 'grease_nipple', st('黃油嘴')); return g; });
    // 球頭：座與防塵套跟著拉桿、球銷跟著臂（先擺回直行姿勢再掛上，之後各自跟著父群組走）
    const J = JOINTS(); K.drop(X.balls); X.balls = J.map(() => { const g = new THREE.Group(); P.add(g); return g; });
    const cs = J.map(j => V3(...j.c)), near = (p, r) => cs.some(c => p.distanceTo(c) < r);
    host.atRest(() => {
      for (const k of ['draglink', 'tie_L', 'tie_R', 'knuckle_L', 'knuckle_R']) (pr[k] || []).slice(1).forEach(m => K.trim(m, v => v.every(p => near(p, 0.42))));   // 原模型的防塵套與螺帽
      // 桿身（第 0 個網格）：原本和端頭連成一體，換成兩個球頭之間的直管（同一個網格，顏色與點選不變）
      ['draglink', 'tie_L', 'tie_R'].forEach((k, i) => { const m = (pr[k] || [])[0]; if (!m) return; const a = cs[2 * i], b = cs[2 * i + 1], L = a.distanceTo(b) - 0.5;
        m.updateWorldMatrix(true, false); const g = new THREE.CylinderGeometry(0.075, 0.075, L, 20).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize())).translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
        K.swap(m, k, { col: null, geo: g.applyMatrix4(host.veh.matrixWorld).applyMatrix4(m.matrixWorld.clone().invert()) }); });
      const long = {}; J.forEach((j, i) => { if (!j.rod || !j.arm) return; const n = V3(...j.n), x = cs[i ^ 1].clone().sub(cs[i]).normalize(), y = n.clone().addScaledVector(x, -n.dot(x)).normalize(), z = x.clone().cross(y);
        const at = (par, q) => { const g = new THREE.Group(); P.add(g); g.position.copy(cs[i]); g.quaternion.copy(q); g.updateMatrixWorld(true); par.updateWorldMatrix(true, false); par.attach(g); return g; };
        const rod = at(j.rod, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))), nx = x.clone().addScaledVector(n, -x.dot(n)).normalize();
        const arm = at(j.arm, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(nx, n, nx.clone().cross(n))));
        K.put(rod, 'ball_socket', st('拉桿端球頭座')); K.put(rod, 'ball_boot', st('球頭防塵套'));
        const geo = long[j.gap] ||= (() => { const g = K.cad.geometry('ball_stud').clone(), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const h = p.getY(k); if (h > 0.1) p.setY(k, h + j.gap * Math.min(1, (h - 0.1) / 0.1)); } return g; })();
        K.put(arm, 'ball_stud', { ...st('球頭銷'), geo }); });
    });
  }
  function tagP(m, pid, sub) { m.traverse(o => { if (o.isMesh) { o.userData.pid = pid; o.userData.sub = sub; } }); }

  // 連桿兩端點（車身座標）：segF 的樞軸在起點，d0 是原始方向
  const segEnds = (p, len) => { if (!p) return null; const a = p.position.clone(), d = p.userData.d0.clone().applyQuaternion(p.quaternion); return [a, a.clone().addScaledVector(d, len)]; };
  function pose3D(dt) {
    if (!S.built && S.cur != null) build();
    if (!S.built) return;
    if (X.sector) X.sector.rotation.z = -(LK.psi || 0);
    // 5.1 小步 1：轉向機殼變半透明，看得到裡面的蝸桿與扇形齒（離開時換回原材質）
    const hs = (host.model.parts.steerbox || [])[0], gh = S.cur === 11 && cur(11).ghost && !ts.drive;
    if (hs) { if (gh && hs.material !== X.ghostM) { X.houseM = hs.material; if (!X.ghostM) { X.ghostM = hs.material.clone(); X.ghostM.transparent = true; X.ghostM.opacity = 0.28; X.ghostM.depthWrite = false; } hs.material = X.ghostM; host.markDirty(); }
      else if (!gh && X.houseM && hs.material === X.ghostM) { hs.material = X.houseM; host.markDirty(); } }
    const ends = [segEnds(LK.drag, LK.Ld), segEnds(LK.tie && LK.tie.L, LK.Lt && LK.Lt.L), segEnds(LK.tie && LK.tie.R, LK.Lt && LK.Lt.R)].flat();
    X.balls.forEach((b, i) => { const e = ends[i];   // CAD 換上後只當標籤的定位點
      b.visible = !!e; if (e) b.position.copy(e); });
    if (X.link) { const want = linked() ? 0 : -2.75; const d = want - S.linkA; S.linkA += Math.abs(d) < 0.01 ? d : d * Math.min(1, dt * 7);
      X.link.rotation.x = X.linkDir * S.linkA; if (Math.abs(d) > 0.005) host.markDirty(); }
    if (X.btn) { const want = LAB.dl === 'lock' && ts.step === 12 && S.sub[12] === 3 ? -0.12 : 0; S.btn += (want - S.btn) * Math.min(1, dt * 8); X.btn.position.y = X.btnY + S.btn; if (Math.abs(want - S.btn) > 0.003) host.markDirty(); }
  }
  const linked = () => S.link === 'on';

  // ---------- 小步 ----------
  const st = (k, t) => `<a href="#steering" data-goto="steering:${k}">${t}</a>`;   // 通用原理寫在 #steering，這裡只留本機的配置與數值
  const shot = (p, t) => [p, t];
  const SUBS = {
    11: [
      { s: '轉向機', t: '方向盤與蝸桿轉向機', shot: shot([-6.6, 0.05, 2.3], [-7.65, -0.8, 0.05]), hl: null, ghost: true, body: () => `
        <p>本機的轉向機是<b>蝸桿</b>（worm）帶<b>扇形齒</b>（sector，推測），減速比 18 : 1。為什麼這樣比較省力，見${st(2, '蝸桿與扇形齒')}。</p>
        <p>拖動方向盤角度，看 3D 剖開的轉向機（右側開窗）：灰色蝸桿一直轉，扇形齒只擺一小角度。</p>
        ${ctl('l-sw', '方向盤角度（正＝左轉）', -680, 640, 10)}${cv('sp-cv', 170, '蝸桿與扇形齒示意圖')}
        ${res([['sp-r1', '方向盤圈數'], ['sp-r2', '搖臂擺角'], ['sp-r3', '角度比（方向盤 ÷ 搖臂）']])}`,
        labels: () => [['方向盤', [-9.05, 2.6, 0.06]], ['轉向柱', [-8.5, 1.0, 0.06]], ['蝸桿（開窗）', [-7.75, -0.55, 0.3]], ['扇形齒（18 齒取 7 齒）', [LK.PP.x - 0.2, LK.PP.y - 0.2, 0.3]], ['轉向搖臂', [-7.42, -1.4, -0.9]]] },
      { s: '連桿', t: '搖臂、直拉桿與中央轉向臂', shot: shot([6.5, 3.2, -5.5], [-3.4, -2.2, -0.8]), hl: 'm:draglink', body: () => `
        <p>搖臂擺動時推拉<b>直拉桿</b>（drag link）。直拉桿沿車身往前，接到前軸中央的<b>中央轉向臂</b>（bell crank）。轉向臂再推拉左右兩支<b>橫拉桿</b>（tie rod）。每個接點都是<b>球頭</b>（ball joint），見${st(3, '從方向盤到前輪')}。</p>
        ${ctl('l-sw', '方向盤角度（正＝左轉）', -680, 640, 10)}${cv('sp-cv', 210, '連桿俯視圖（由 3D 連桿姿態即時畫出）')}
        ${res([['sp-r1', '搖臂擺角 ψ'], ['sp-r2', '中央轉向臂角 φ'], ['sp-r3', '直拉桿長度（不變）']])}`,
        labels: () => [['轉向搖臂', [-7.42, -1.4, -0.9]], ['直拉桿', [-3.8, -1.95, -1.3]], ['中央轉向臂', [-0.2, -2.3, -0.6]], ['橫拉桿', [-1.27, -2.7, -2.0]], ['球頭', ballAt(0)]] },
      { s: '主銷', t: '轉向節與主銷', shot: shot([3.8, -1.2, 0.2], [-0.4, -3.0, -3.4]), hl: 'm:knuckle_L', body: () => `
        <p>前輪裝在<b>轉向節</b>（steering knuckle）上。轉向時整個輪子繞<b>主銷</b>（kingpin）轉，主銷上端有黃油嘴。拉動方向盤，看左右轉向節轉的角度不一樣。主銷的斜角怎麼讓車輪回正，見${st(5, '後傾、內傾與前束')}。</p>
        ${ctl('l-sw', '方向盤角度（正＝左轉）', -680, 640, 10)}${cv('sp-cv', 170, '左右前輪俯視（實線：連桿解出的輪向）')}
        ${res([['sp-r1', '左前輪角'], ['sp-r2', '右前輪角'], ['sp-r3', '內外輪角差']])}`,
        labels: () => [['主銷', [W.front[0] ? W.front[0].kp.x : -0.1, -2.25, Math.sign(W.front[0] ? W.front[0].kp.z : -1) * 3.62]], ['轉向節', [-0.3, -3.0, -3.9]], ['橫拉桿', [-1.27, -2.7, -2.0]], ['前軸樑', [-0.1, -3.2, -1.8]]] },
      { s: '阿克曼', t: '阿克曼幾何與轉彎半徑', shot: shot([-6.5, 24, 0.6], [-6.5, -3, 0]), hl: null, body: () => `
        <p>內側輪要轉得比外側輪多，四輪才能繞同一個中心，稱為<b>阿克曼轉向</b>（Ackermann steering），原理見${st(1, '用梯形連桿湊出角度差')}。</p>
        <p>下圖把兩個前輪的輪軸線延長：理想時兩條線和後軸延長線交在同一點。拖到大角度，看連桿解出的交點和理想點差多少。</p>
        ${ctl('l-sw', '方向盤角度（正＝左轉）', -680, 640, 10)}${cv('sp-cv', 180, '阿克曼俯視圖')}
        ${res([['r-ack', '前輪轉角（連桿解）', '橫拉桿長度不變'], ['r-ackI', '理想阿克曼的內輪角'], ['r-Rturn', '轉彎半徑（後軸中心）'], ['r-dmean', '轉向機輸出（平均前輪角指令）'], ['r-psi', '轉向搖臂擺角']])}`,
        labels: () => [['左前輪', [-0.1, -0.6, -4.3]], ['右前輪', [-0.1, -0.6, 4.3]], ['後軸', [DT.AX_X, 0.5, 0]]] },
    ],
    12: [
      { s: '離合器', t: '離合器踏板', shot: shot([-4.2, 0.6, -8.5], [-8.6, -2.5, -1.1]), hl: 'm:pedal_C', iso: ['drive', 'pedal'], body: () => `
        <p>左腳的<b>離合器踏板</b>（clutch pedal）繞踏板橫軸轉。下方短臂經拉桿推<b>分離叉</b>（release fork），分離軸承把壓板拉開，動力就斷了（3.1）。</p>
        <p>踏板長臂約是短臂的 9 倍：腳出小力、走長行程，換成拉桿的大力、短行程。拖動踏板行程，看 3D 踏板、拉桿和壓板一起動，台架上的後輪也跟著慢下來、停住。</p>
        ${ctlP('sp-cl', '離合器踏板行程', 0, 100, 1)}${cv('sp-cv', 170, '踏板槓桿示意圖')}
        ${res([['sp-r1', '離合器狀態'], ['sp-r2', '拉桿力（腳出 150 N）'], ['sp-r3', '台架後輪轉速']])}`,
        labels: () => [['離合器踏板', [-8.1, -1.8, -1.85]], ['踏板橫軸', [DT.PED.piv.x, DT.PED.piv.y - 0.3, -0.6]], ['離合器拉桿', [-8.0, -3.4, -1.3]], ['分離叉', [-6.45, -3.0, -1.3]]] },
      { s: '煞車', t: '左右煞車踏板與連接片', shot: shot([-5.0, 0.2, 5.6], [-8.2, -2.1, 1.8]), hl: null, iso: ['drive', 'pedal'], body: () => `
        <p>右腳前方有兩片<b>煞車踏板</b>（brake pedal），左片管左後輪、右片管右後輪。在田頭只踩內側一片，那一側後輪停住，車子就繞著它小半徑迴轉。</p>
        <p>上路前要把<b>連接片</b>（interlock plate）扣上，兩片一起踩，兩輪同時煞，車子才不會在高速時突然偏轉。只踩一片時的行進路線見<a href="#brake" data-goto="brake:5">踏板到車輪的力</a>。</p>
        ${labSegP('sp-side', [['L', '踩左片'], ['R', '踩右片']], S.brSide)}${labSegP('sp-link', [['off', '連接片翻開'], ['on', '連接片扣上']], S.link)}
        ${ctlP('sp-bf', '腳踩力', 0, 300, 5)}${cv('sp-cv', 190, '迴轉軌跡俯視圖')}
        ${res([['sp-r1', '被煞住的輪'], ['sp-r2', '每輪煞車鼓扭矩'], ['sp-r3', '迴轉半徑（後軸中心）']])}`,
        labels: () => [['煞車踏板（左、右）', [-7.9, -1.55, 1.5]], ['連接片', X.padBL ? linkAt() : [-8.1, -1.6, 1.4]], ['煞車拉桿', [-10.5, -3.6, 1.55]], ['煞車鼓', [DT.DIFF_X, DT.HY + 0.65, 1.55]]] },
      { s: '手操縱', t: '手油門與手煞車', shot: shot([-5.0, 2.8, 8.0], [-9.2, -0.4, 1.0]), hl: null, iso: ['drive', 'pedal', 'fuel'], body: () => `
        <p><b>手油門</b>（hand throttle）設定調速器的目標轉速，放手也會留在原位。犁田、帶 PTO 時用它定住轉速，腳就空出來踩離合器和煞車。</p>
        <p><b>手煞車</b>（parking brake）拉起後，棘爪卡住扇形板，後輪煞車一直拉緊，停在坡上也不會溜。台架在 1 檔：拉起手煞車，後輪就停。</p>
        ${ctlP('sp-hand', '手油門（目標轉速）', ENG.idle, ENG.rated, 50)}${labSegP('sp-hb', [['off', '手煞車放下'], ['on', '手煞車拉起']], S.hb)}${cv('sp-cv', 150, '手油門扇形刻度')}
        ${res([['sp-r1', '引擎轉速'], ['sp-r2', '1 檔車速'], ['sp-r3', '手煞車']])}`,
        labels: () => [['手油門', [-8.05, 1.7, 0.9]], ['手煞車', (() => { const a = S.hb === 'on' ? 0.95 : 0.5; return [-10.55 + 2.3 * Math.cos(a), -1.55 + 2.3 * Math.sin(a), 1.5]; })()], ['棘輪扇形板', [-10.55, -1.25, 1.6]]] },
      { s: '差速鎖', t: '差速鎖：一側打滑時脫困', shot: shot([-3.6, 0.6, 8.5], [-8.6, -2.5, 1.6]), hl: null, iso: ['drive', 'pedal'], body: () => `
        <p><b>差速鎖</b>（differential lock）把左右半軸鎖成同速。一側後輪陷在泥裡打滑時，另一側仍能出力，把車拉出來；代價是轉彎困難。</p>
        <p>教具踏台右前方的黑色圓鈕推測是差速鎖踏鈕：踩下時，右半軸上的撥爪套筒滑進差速器殼。</p>
        ${labSeg('dl', [['open', '差速鎖放開'], ['lock', '差速鎖鎖上']])}${ctl('l-muL', '左後輪附著係數 μ<sub>左</sub>（泥＝小）', 0.05, 0.7, 0.01)}${cv('sp-cv', 150, '可用牽引力比較')}
        <p class="small">情境：左後輪在泥裡、右後輪在硬地（μ<sub>右</sub> = 0.7）。開放式差速器兩側扭矩相等，右輪的出力被左輪限制。</p>
        ${res([['r-dlF', '可用牽引力'], ['r-dlS', '結果'], ['r-dlNeed', '開出泥坑所需的力（估計值）'], ['r-dlN', '每個後輪荷重'], ['r-lock', '差速鎖']])}`,
        labels: () => [['差速鎖踏鈕（推測）', X.btn ? X.btn.position.toArray().map((v, i) => i === 1 ? v + 0.5 : v) : [-7.7, -2.2, 2.5]], ['差速鎖套筒', [DT.AX_X, -1.9, 0.6]], ['左後輪（泥）', [DT.AX_X, 1.8, -5.5]]] },
    ],
  };
  const cur = step => { const L = SUBS[step]; return L ? L[S.sub[step]] : null; };
  function ballAt(i) { const b = X.balls && X.balls[i]; return b ? b.position.toArray() : [-7.4, -1.9, -1.25]; }
  function linkAt() { const v = new THREE.Vector3(0, 0.1, X.linkDir * 0.3); X.link.localToWorld(v); return host.veh.worldToLocal(v).toArray(); }
  function cv(id, h, label) { return `<canvas id="${id}" class="sp-cv" style="height:${h}px" role="img" aria-label="${label}"></canvas>`; }
  function ctlP(id, label, min, max, step) { return `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`; }
  function labSegP(id, opts, v) { return `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === v}">${l}</button>`).join('')}</div>`; }

  function bodyHTML(step) { const s = cur(step), k = S.sub[step]; return `<h4 class="es-h">${k + 1}. ${s.t}</h4>${s.body()}`; }
  function html(step) {
    const L = SUBS[step]; if (!L) return ''; const k = S.sub[step];
    return `<div class="es" data-sp="${step}"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((s, i) => `<button type="button" role="tab" data-sp-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="sp-body">${bodyHTML(step)}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-sp-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span id="sp-pos">${k + 1} / ${L.length}</span><button type="button" class="tool-btn primary" data-sp-go="1" ${k < L.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function refreshBody(step) {
    const b = q('sp-body'); if (!b) return; b.innerHTML = bodyHTML(step);
    const L = SUBS[step], k = S.sub[step], box = b.closest('.es');
    box.querySelectorAll('[data-sp-sub]').forEach(x => { const on = +x.dataset.spSub === k; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
    box.querySelector('[data-sp-go="-1"]').disabled = !k; box.querySelector('[data-sp-go="1"]').disabled = k >= L.length - 1; put('sp-pos', `${k + 1} / ${L.length}`);
    initCtl();
  }
  function initCtl() {
    const set = (id, v) => { const e = q(id); if (e) e.value = v; };
    set('sp-cl', S.clPed); set('sp-bf', S.brF); set('sp-hand', ts.target);
  }
  function enter(step, fly) {
    const s = cur(step); if (!s) return; build();
    S.cur = step; host.setIso(s.iso || null); host.hl(s.hl || null);
    if (fly) host.fly(s.shot);
    initCtl();   // 整節重畫時滑桿也要回到目前的值
    host.markDirty();
  }
  function leave() { if (S.cur == null) return; S.cur = null; host.hl(null); }
  function goSub(step, k) {
    const L = SUBS[step]; k = Math.max(0, Math.min(L.length - 1, k)); if (k === S.sub[step]) return;
    S.sub[step] = k; refreshBody(step); enter(step, true);
  }
  host.info.addEventListener('click', e => {
    const t = e.target.closest('[data-sp-sub],[data-sp-go],#sp-side [data-v],#sp-link [data-v],#sp-hb [data-v]'); if (!t || S.cur == null) return;
    const step = S.cur;
    if (t.dataset.spSub != null) goSub(step, +t.dataset.spSub);
    else if (t.dataset.spGo != null) goSub(step, S.sub[step] + +t.dataset.spGo);
    else { const g = t.closest('.seg'); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === t));
      if (g.id === 'sp-side') S.brSide = t.dataset.v; if (g.id === 'sp-link') S.link = t.dataset.v; if (g.id === 'sp-hb') S.hb = t.dataset.v; host.markDirty(); }
  });
  host.info.addEventListener('input', e => {
    if (S.cur == null) return; const id = e.target.id, v = +e.target.value;
    if (id === 'sp-cl') S.clPed = v; else if (id === 'sp-bf') S.brF = v; else if (id === 'sp-hand') host.setThr(v); else return;
    host.markDirty();
  });

  // ---------- 台架與踏板（tractor-lab.js driveTrain／bench 呼叫） ----------
  const on12 = () => ts.open && !ts.drive && ts.step === 12 && S.cur === 12;
  const clutchK = () => clampK(S.clPed / 100);   // 同 3.1（tr-trb.js）：自由行程 15%，55% 起完全分離（估計值）
  function clutch() { if (!on12()) return null; return S.sub[12] === 0 ? clutchK() : 1; }
  function hb() { if (!on12()) return null; return S.sub[12] === 2 && S.hb === 'on' ? 0 : -0.45; }
  function brakes() { const b = Math.min(1, S.brF / 150); if (linked()) return [b, b]; return S.brSide === 'L' ? [b, 0] : [0, b]; }   // 踏板力 150 N 時完全煞住（同 3.4 的簡化）
  function bench(run) {
    if (!on12()) return null; const k = S.sub[12]; if (k === 3) return null;
    const v = run ? host.vAt('1', ts.rpm) / 3.6 : 0;
    if (k === 0) { const c = clutchK(); return { vL: v * c, vR: v * c, gear: '1' }; }
    if (k === 1) { const [bl, br] = brakes(); return { vL: v * (1 - bl), vR: v * (1 - br), gear: '1', bL: bl, bR: br }; }
    if (S.hb === 'on') return { vL: 0, vR: 0, gear: 'N', bL: 1, bR: 1 };
    return { vL: v, vR: v, gear: '1' };
  }

  // ---------- 小圖 ----------
  function prep(id) {
    const c = q(id); if (!c || !c.offsetParent) return null;
    const dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return null;
    if (c.width !== Math.round(w * dpr)) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    g.font = '11px "Noto Sans TC", sans-serif'; g.lineJoin = g.lineCap = 'round';
    return { g, w, h, ink: cs.getPropertyValue('--ink').trim() || '#1c2a3a', muted: cs.getPropertyValue('--muted').trim() || '#6b7785', line: cs.getPropertyValue('--line').trim() || '#d0d6de' };
  }
  const OR = '#e8590c', BL = '#3f63c9', GR = '#8d96a3';
  const line = (g, pts, col, w = 2, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); };
  const dot = (g, x, y, col, r = 3.5) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const txt = (g, s, x, y, col, al = 'left') => { g.fillStyle = col; g.textAlign = al; g.fillText(s, x, y); g.textAlign = 'left'; };
  // 輪子俯視矩形：中心 (x, y)、朝向角 a（螢幕座標，0 = 朝上）
  const wheel = (g, x, y, a, len, wid, col) => { g.save(); g.translate(x, y); g.rotate(-a); g.fillStyle = col; g.fillRect(-wid / 2, -len / 2, wid, len); g.restore(); };

  function drawWorm(p) {   // 5.1-1：側視蝸桿（上）與扇形齒（下）
    const { g, w, h, muted } = p, sw = LAB.sw, psi = LK.psi || 0, cx = w / 2, wy = 42, R = 26;
    g.fillStyle = '#e9ecef'; g.fillRect(cx - 120, wy - 16, 240, 32); g.strokeStyle = GR; g.lineWidth = 1; g.strokeRect(cx - 120, wy - 16, 240, 32);
    const ph = (sw / 360) % 1, pitch = 30;   // 螺紋相位：方向盤轉一圈，螺紋前進一個節距
    g.save(); g.beginPath(); g.rect(cx - 120, wy - 16, 240, 32); g.clip();
    for (let x = -160; x < 160; x += pitch) { const xx = cx + x + ph * pitch; line(g, [[xx - 6, wy + 16], [xx + 6, wy - 16]], '#6b7280', 4); }
    g.restore();
    txt(g, '蝸桿（跟方向盤轉）', cx - 120, wy - 22, muted);
    const sy = wy + 16 + 8 + 70;   // 扇形齒中心
    g.save(); g.translate(cx, sy); g.rotate(psi * 1.0);
    g.fillStyle = '#c9cdd2'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 70, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
    for (let k = -4; k <= 4; k++) { const a = -Math.PI / 2 + k * 0.11; g.fillRect(Math.cos(a) * 70 - 3, Math.sin(a) * 70 - 3, 6, 6); }
    line(g, [[0, 0], [0, 50]], '#9aa1a8', 8);   // 搖臂（往下）
    g.restore(); dot(g, cx, sy, '#495057', 5);
    txt(g, `扇形齒＋搖臂：${fmt(psi / D2R, 1)}°`, cx + 80, sy - 10, muted);
    txt(g, `方向盤 ${fmt(sw)}°`, 8, h - 8, OR);
  }
  // 連桿俯視：車頭朝上；螢幕 x = 車身 z（右＝右側）、螢幕 y = −車身 x
  function drawLink(p, mode) {
    const { g, w, h, muted } = p;
    const pts = [segEnds(LK.drag, LK.Ld), segEnds(LK.tie && LK.tie.L, LK.Lt && LK.Lt.L), segEnds(LK.tie && LK.tie.R, LK.Lt && LK.Lt.R)];
    if (pts.some(x => !x)) { txt(g, '模型載入中…', 8, 16, muted); return; }
    const all = mode === 'link' ? [...pts.flat(), LK.PP, LK.CR] : [...W.front.map(f => f.kp), ...pts.slice(1).flat(), LK.CR];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of all) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
    const pad = mode === 'link' ? 0.6 : 1.4, sc = Math.min((w - 20) / (z1 - z0 + 2 * pad), (h - 24) / (x1 - x0 + 2 * pad));
    const SX = v => w / 2 + (v.z - (z0 + z1) / 2) * sc, SY = v => h / 2 + 4 + (v.x - (x0 + x1) / 2) * -sc, S2 = v => [SX(v), SY(v)];
    if (mode !== 'link') for (const f of W.front) { const a = f.ack || 0; wheel(g, SX(f.kp) + Math.sign(f.kp.z) * 0.62 * sc * Math.cos(a), SY(f.kp) - Math.sign(f.kp.z) * 0.62 * sc * Math.sin(a), a, 1.25 * sc, 0.4 * sc, '#495057');
      const kn = f.kp, arm = pts[f.left ? 1 : 2][1]; line(g, [S2(kn), S2(arm)], OR, 3); dot(g, ...S2(kn), '#d3d7db', 4); }
    line(g, [S2(pts[0][0]), S2(pts[0][1])], OR, 3);                         // 直拉桿
    line(g, [S2(pts[1][0]), S2(pts[1][1])], OR, 3); line(g, [S2(pts[2][0]), S2(pts[2][1])], OR, 3);   // 橫拉桿
    line(g, [S2(LK.CR), S2(pts[0][1])], '#7d4a1c', 5); line(g, [S2(LK.CR), S2(pts[1][0])], '#7d4a1c', 5); line(g, [S2(LK.CR), S2(pts[2][0])], '#7d4a1c', 5);   // 中央轉向臂
    dot(g, ...S2(LK.CR), '#495057', 4);
    if (mode === 'link') { line(g, [S2(LK.PP), S2(pts[0][0])], '#9aa1a8', 5); dot(g, ...S2(LK.PP), '#495057', 4);
      txt(g, '搖臂', SX(LK.PP) + 8, SY(LK.PP), muted); txt(g, '直拉桿', SX(pts[0][0]) / 2 + SX(pts[0][1]) / 2 + 8, (SY(pts[0][0]) + SY(pts[0][1])) / 2, muted); txt(g, '中央轉向臂', SX(LK.CR) + 8, SY(LK.CR) - 6, muted); }
    for (const pr of pts) for (const v of pr) dot(g, ...S2(v), '#b9bdc0', 3);
    txt(g, '↑ 車頭', 6, 14, muted);
  }
  function drawAck(p) {   // 5.1-4：實際尺寸（m）俯視；後軸中心為原點
    const { g, w, h, muted } = p, L = VEH.L, Bk = 8.6 * host.UNIT, Br = host.B_REAR;
    const fl = W.front.find(f => f.left), fr = W.front.find(f => !f.left); if (!fl || !fr) return;
    const dl = fl.ack || 0, dr = fr.ack || 0, dm = (dl + dr) / 2, turn = Math.abs(dm) > 0.01, sgn = Math.sign(dm) || 1;
    const Rc = turn ? L / Math.tan(Math.abs(dm)) : 1e9;   // 轉彎中心在後軸線上、距後軸中心 Rc（左轉在左側）
    const span = Math.min(14, turn ? Rc + Br : 4), sc = Math.min((h - 30) / (L + 1.6), (w - 20) / (span + 2.2));
    const ox = w / 2 + (turn ? sgn * (Rc / 2) * sc : 0), oy = h - 18;   // 螢幕：後軸中心
    const S2 = (xv, zv) => [ox + zv * sc, oy - xv * sc];
    line(g, [S2(0, -Br / 2), S2(0, Br / 2)], GR, 3); line(g, [S2(0, 0), S2(L, 0)], GR, 3); line(g, [S2(L, -Bk / 2), S2(L, Bk / 2)], GR, 3);
    for (const z of [-Br / 2, Br / 2]) wheel(g, ...S2(0, z), 0, 1.32 * sc, 0.32 * sc, '#495057');
    const cz = turn ? -sgn * Rc : 0;   // 轉彎中心 z（左轉＝−z）
    for (const [f, z] of [[fl, -Bk / 2], [fr, Bk / 2]]) { const a = f.ack || 0; wheel(g, ...S2(L, z), a, 0.72 * sc, 0.2 * sc, OR);
      if (turn) { const t = -L / Math.sin(a), zi = z + t * Math.cos(a); line(g, [S2(L, z), S2(0, zi)], OR, 1.2, [4, 3]); dot(g, ...S2(0, zi), OR, 3.5); } }
    if (turn) { line(g, [S2(0, -Br / 2), S2(0, cz)], GR, 1, [2, 3]); dot(g, ...S2(0, cz), BL, 4.5); txt(g, '理想中心', S2(0, cz)[0], oy + 13, BL, 'center');
      txt(g, '橘點：兩前輪輪軸線與後軸線的交點', 6, 13, muted); }
    else txt(g, '直行：輪軸線平行、交點在無窮遠', 6, 13, muted);
  }
  function drawPedal(p) {   // 5.2-1：踏板槓桿
    const { g, w, h, muted } = p, a = -S.clPed / 100 * 0.35, px = w * 0.42, py = h * 0.62, Ll = 120, Ls = 120 / 9.6 * 1.6;
    const pa = -0.95 + a, tip = [px + Math.cos(pa) * Ll, py + Math.sin(pa) * Ll], sa = pa + Math.PI + 0.35, so = [px + Math.cos(sa) * Ls, py + Math.sin(sa) * Ls];
    line(g, [[px, py], tip], '#9aa1a8', 6); line(g, [[px, py], so], '#9aa1a8', 6); dot(g, px, py, '#495057', 5);
    g.fillStyle = '#ced4da'; g.fillRect(tip[0] - 18, tip[1] - 5, 36, 10);
    line(g, [so, [so[0] + 110, so[1] + 4]], OR, 2.5); txt(g, '拉桿 → 分離叉', so[0] + 30, so[1] + 18, muted);
    txt(g, '長臂 0.48 m', (px + tip[0]) / 2 + 8, (py + tip[1]) / 2, muted); txt(g, '短臂 0.05 m', so[0] - 70, so[1] - 2, muted);
    const c = clutchK(), bx = w - 26, by = 14, bh = h - 30; g.fillStyle = '#e9ecef'; g.fillRect(bx, by, 14, bh); g.fillStyle = c > 0.98 ? '#2f9e44' : c > 0.02 ? '#f08c00' : '#c92a2a'; g.fillRect(bx, by + bh * (1 - c), 14, bh * c);
    txt(g, '接合度', bx + 7, h - 4, muted, 'center');
  }
  function drawBrake(p) {   // 5.2-2：迴轉軌跡（後軸中心）
    const { g, w, h, muted } = p, L = VEH.L, Br = host.B_REAR, [bl, br] = brakes(), one = (bl > 0.99) !== (br > 0.99);
    const R0 = L / Math.tan(VEH.dMax), sc = Math.min((h - 20) / (2 * R0 + 1.5), (w - 20) / (2 * R0 + 2.5)), cy = h / 2;
    const side = bl > br ? -1 : 1, cx = w / 2;
    // 只打方向盤（最大轉角）：半徑 R0；再單邊煞住內側輪：繞內側後輪轉，半徑 B/2
    g.strokeStyle = GR; g.setLineDash([4, 4]); g.lineWidth = 1.2; g.beginPath(); g.arc(cx + side * R0 * sc, cy, R0 * sc, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    txt(g, `只打滿方向盤：R ≈ ${fmt(R0, 1)} m`, 6, 14, muted);
    if (one) { g.strokeStyle = OR; g.lineWidth = 2.2; g.beginPath(); g.arc(cx + side * (Br / 2) * sc, cy, Br / 2 * sc, 0, Math.PI * 2); g.stroke();
      txt(g, `再煞住內側後輪：R ≈ ${fmt(Br / 2, 2)} m`, 6, 28, OR); }
    else txt(g, bl > 0.99 ? '兩輪一起煞：直線停車' : '踩力不足：輪子還在轉', 6, 28, bl > 0.99 ? BL : muted);
    // 車身俯視（後軸在中間，車頭朝上）
    line(g, [[cx - Br / 2 * sc, cy], [cx + Br / 2 * sc, cy]], '#495057', 3); line(g, [[cx, cy], [cx, cy - L * sc]], '#495057', 3);
    for (const [s, b] of [[-1, bl], [1, br]]) wheel(g, cx + s * Br / 2 * sc, cy, 0, 1.32 * sc, 0.3 * sc, b > 0.99 ? '#c92a2a' : b > 0 ? '#f08c00' : '#495057');
    for (const s of [-1, 1]) wheel(g, cx + s * 0.66 * sc, cy - L * sc, 0, 0.72 * sc, 0.18 * sc, '#495057');
  }
  function drawHand(p) {   // 5.2-3：手油門扇形刻度
    const { g, w, h, muted } = p, cx = w / 2, cy = h - 18, R = Math.min(w / 2 - 20, h - 36), f = (ts.target - ENG.idle) / (ENG.rated - ENG.idle);
    g.strokeStyle = '#e9ecef'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, Math.PI, 2 * Math.PI); g.stroke();
    g.strokeStyle = OR; g.beginPath(); g.arc(cx, cy, R, Math.PI, Math.PI + Math.PI * f); g.stroke();
    const a = Math.PI + Math.PI * f; line(g, [[cx, cy], [cx + Math.cos(a) * (R + 6), cy + Math.sin(a) * (R + 6)]], '#343a40', 4); dot(g, cx, cy, '#343a40', 5);
    txt(g, `怠速 ${fmt(ENG.idle)}`, cx - R, cy + 14, muted, 'center'); txt(g, `額定 ${fmt(ENG.rated)}`, cx + R, cy + 14, muted, 'center');
    txt(g, `目標 ${fmt(ts.target)} rpm`, cx, cy - 22, '#343a40', 'center');
  }
  function drawDl(p) {   // 5.2-4：可用牽引力 vs. 所需
    const { g, w, h, muted } = p, s = host.dlCalc(), mx = Math.max(s.Flock, s.need) * 1.15, bw = (w - 120) / mx;
    const rows = [['放開', s.Fopen, LAB.dl !== 'lock'], ['鎖上', s.Flock, LAB.dl === 'lock']];
    rows.forEach(([n, F, on], i) => { const y = 22 + i * 40; txt(g, n, 8, y + 14, muted); g.fillStyle = on ? (F < s.need ? '#c92a2a' : '#2f9e44') : '#ced4da'; g.fillRect(52, y, F * bw, 20); txt(g, `${fmt(F / 1000, 2)} kN`, 58 + F * bw, y + 14, muted); });
    const x = 52 + s.need * bw; line(g, [[x, 12], [x, h - 16]], BL, 1.5, [4, 3]); txt(g, `所需 ${fmt(s.need / 1000, 2)} kN`, x, h - 4, BL, 'center');
  }

  // ---------- 每幀（tractor-lab.js updLab 呼叫） ----------
  function update(step) {
    const s = cur(step); if (!s || S.cur !== step) return;
    const key = step + ':' + S.sub[step], psi = LK.psi || 0;
    switch (key) {
      case '11:0': { put('sp-r1', `${fmt(Math.abs(LAB.sw) / 360, 2)} 圈`); put('sp-r2', `${fmt(psi / D2R, 1)}°`); put('sp-r3', Math.abs(psi) > 0.01 ? `${fmt(Math.abs(LAB.sw / (psi / D2R)), 1)} : 1` : '—');
        const p = prep('sp-cv'); if (p) drawWorm(p); break; }
      case '11:1': { const fl = W.front.find(f => f.left); put('sp-r1', `${fmt(psi / D2R, 1)}°`); put('sp-r2', `${fmt((LK.bell ? LK.bell.rotation.y : 0) / D2R, 1)}°`); put('sp-r3', `${fmt(LK.Ld * host.UNIT, 2)} m（3D 量得）`);
        const p = prep('sp-cv'); if (p) drawLink(p, 'link'); break; }
      case '11:2': { const fl = W.front.find(f => f.left), fr = W.front.find(f => !f.left), a = fl ? Math.abs(fl.ack) / D2R : 0, b = fr ? Math.abs(fr.ack) / D2R : 0;
        put('sp-r1', `${fmt(a, 1)}°`); put('sp-r2', `${fmt(b, 1)}°`); put('sp-r3', `${fmt(Math.abs(a - b), 1)}°`);
        const p = prep('sp-cv'); if (p) drawLink(p, 'kp'); break; }
      case '11:3': { put('r-psi', `${fmt(psi / D2R, 1)}°`); const p = prep('sp-cv'); if (p) drawAck(p); break; }
      case '12:0': { const c = clutchK(); put('o-sp-cl', `${fmt(S.clPed)}%`);
        put('sp-r1', c > 0.98 ? '接合：動力傳到後輪' : c > 0.02 ? `半離合（傳 ${fmt(c * 100)}%）` : '分離：動力切斷', c <= 0.02);
        put('sp-r2', `${fmt(150 * BK.ped * BK.eff)} N`); { const b = bench(ts.run && ts.crankT <= 0); put('sp-r3', `${fmt((b ? b.vL : 0) / VEH.rRear * 60 / (2 * Math.PI), 1)} rpm`); }
        const p = prep('sp-cv'); if (p) drawPedal(p); break; }
      case '12:1': { const [bl, br] = brakes(), Fs = S.brF * BK.ped * BK.cam * BK.eff, Td = BK.bf * Fs * BK.r, one = (bl > 0.99) !== (br > 0.99);
        put('o-sp-bf', `${fmt(S.brF)} N`);
        put('sp-r1', linked() ? '左＋右（連接片扣上）' : S.brSide === 'L' ? '只有左後輪' : '只有右後輪');
        put('sp-r2', `${fmt(Td)} N·m`); put('sp-r3', one ? `${fmt(host.B_REAR / 2, 2)} m（繞煞住的輪）` : bl > 0.99 ? '直線停車' : `${fmt(VEH.L / Math.tan(VEH.dMax), 1)} m（只靠方向盤）`, false);
        const p = prep('sp-cv'); if (p) drawBrake(p); break; }
      case '12:2': { const hs = q('sp-hand'); if (hs && document.activeElement !== hs) hs.value = ts.target; put('o-sp-hand', `${fmt(ts.target)} rpm`);
        put('sp-r1', ts.run ? `${fmt(ts.rpm)} rpm` : '熄火'); put('sp-r2', S.hb === 'on' ? '0（手煞車拉起、空檔）' : `${fmt(host.vAt('1', ts.rpm), 1)} km/h`); put('sp-r3', S.hb === 'on' ? '拉起：棘爪卡住，後輪鎖住' : '放下', S.hb === 'on');
        const p = prep('sp-cv'); if (p) drawHand(p); break; }
      case '12:3': { const p = prep('sp-cv'); if (p) drawDl(p); break; }
    }
  }
  function labels(step) { const s = cur(step); return s && S.cur === step ? s.labels() : null; }
  return { html, enter, leave, update, labels, bench, clutch, hb, pose3D, onMisc, shot: step => (cur(step) || {}).shot, get cur() { return S.cur; }, state: S, parts: X, build };
}
