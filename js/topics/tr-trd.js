// 原理圖鑑｜曳引機 4.1 液壓泵與控制閥、4.2 油缸與舉升臂、4.3 三點懸吊與農具：零件細節與小步（12/22 幫手 trd）
// 3D：齒輪泵剖面窗（兩個咬合齒輪跟引擎轉、吸油側藍、出油側橘）、舉升器內的滑閥（spool valve：閥芯依控制閥狀態前後移動、油室變色）、
//     釋壓閥（鋼珠＋彈簧，超壓時頂開）、油缸剖開（缸筒開 1/4 窗、端蓋與螺栓、活塞兩道密封環）、閥到油缸的 A 口油管。
// 內容：三節各分 3–4 小步（鏡頭跟著小步），4.2 加「舉升能力隨位置變化」小圖，4.3 加「前軸荷重比」與「位置控制／牽引力控制」小圖。
// 尺寸與位置：舉升器內部構造查無 311R 資料，閥的位置、尺寸、閥芯行程都是示意（推測）；計算用的數值見 tractor-lab.js HY。
// host：tractor-lab.js 提供（見 TRD 建立處）
const css = `
.trd-fig{width:100%;display:block;margin:6px 0 4px;height:150px}
.trd-cap{font-size:12px;color:var(--muted);margin:0 0 8px}
.trd-key{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 3px 0 8px;vertical-align:-1px}
`;
if (!document.getElementById('trd-css')) { const s = document.createElement('style'); s.id = 'trd-css'; s.textContent = css; document.head.appendChild(s); }

// 舉升器內的控制閥（車身座標，場景單位；示意位置：油缸正上方、搖臂軸前方）
export const VALVE = { x0: -12.62, x1: -11.72, y: -0.24, z: 0, r: 0.075, h: 0.36, d: 0.36, relX: -11.98 };
VALVE.P = [VALVE.x1 + 0.06, VALVE.y, -0.114];   // P 口（壓力管接進來）：閥體前端面，在後半（z < 0；前半剖開）

export function createHydDetail(h) {
  const { THREE, M, hyd, HYDP, HK, HY, CYL, pist, q, fmt, info, goShot, mergeGeometries, liftGeo, VEH, plowDraft } = h;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const cylX = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
  const tag = (o, sub) => { o.traverse(m => { if (m.isMesh && !m.userData.pid) { m.userData.pid = 'lift'; m.userData.sub = sub; } }); return o; };
  const basic = (c, op = 0.85) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false });
  const st = { sub: { 16: 0, 10: 0, 17: 0 }, mode: 'pos', amp: 0.5, spool: 0, ball: 0, gearA: 0, state: 'mid', key: '' };

  // ---------- 1. 齒輪泵剖面窗（4.1 才顯示）：上下兩個外嚙合齒輪，從外側（+z）看上齒輪順時針、下齒輪逆時針，油沿殼壁從後（吸油側）帶到前（出油側） ----------
  const pumpWin = new THREE.Group(); pumpWin.visible = false; hyd.add(pumpWin);
  const PC = { x: (HYDP.x0 + HYDP.x1) / 2, y: (HYDP.y0 + HYDP.y1) / 2, z: HYDP.z1 + 0.045 }, GR = 0.082, GN = 10;   // 節圓半徑（單位）≈ 13 mm、10 齒（示意）
  const gearShape = () => { const s = new THREE.Shape(), ro = GR + 0.017, ri = GR - 0.019;
    for (let i = 0; i < GN; i++) { const a = i / GN * Math.PI * 2, w = Math.PI / GN;
      const pts = [[ri, a - w * 0.55], [ro, a - w * 0.28], [ro, a + w * 0.28], [ri, a + w * 0.55]];
      pts.forEach(([r, t], k) => (i === 0 && k === 0 ? s.moveTo : s.lineTo).call(s, r * Math.cos(t), r * Math.sin(t))); }
    s.closePath(); s.holes.push(new THREE.Path().absarc(0, 0, 0.022, 0, Math.PI * 2, true)); return s; };
  const gG = new THREE.ExtrudeGeometry(gearShape(), { depth: 0.03, bevelEnabled: false, curveSegments: 4 });
  pumpWin.add(tag(M(new THREE.BoxGeometry(HYDP.x1 - HYDP.x0 - 0.06, HYDP.y1 - HYDP.y0 - 0.04, 0.01).translate(PC.x, PC.y, PC.z), '#3a3f45', 'hitch', { outline: false }), '液壓泵齒輪室'));
  // 吸油側（後半，藍）、出油側（前半，橘）：只塗齒輪外圍的一圈 8 字形（齒頂外 0.012），像殼內真正有油的空間
  const half = (a0, R = GR + 0.03) => { const gs = [1, -1].map(s => { const sh = new THREE.Shape(); sh.moveTo(0, s * (GR + 0.004)); sh.absarc(0, s * (GR + 0.004), R, a0, a0 + Math.PI, false); sh.lineTo(0, s * (GR + 0.004)); return new THREE.ShapeGeometry(sh, 16); });
    return mergeGeometries(gs).translate(PC.x, PC.y, PC.z + 0.008); };
  const inZ = new THREE.Mesh(half(Math.PI / 2), basic('#3d9be0', 0.6)), outZ = new THREE.Mesh(half(-Math.PI / 2), basic('#ff7a1a', 0.6));
  inZ.raycast = outZ.raycast = () => {}; pumpWin.add(inZ, outZ);
  const gears = [1, -1].map((s, i) => { const g = tag(M(gG, '#c9ced4', 'hitch'), '液壓泵齒輪'); g.position.set(PC.x, PC.y + s * (GR + 0.004), PC.z + 0.01); pumpWin.add(g);
    pumpWin.add(tag(M(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 10).rotateX(Math.PI / 2).translate(PC.x, PC.y + s * (GR + 0.004), PC.z + 0.03), '#6b737c', 'hitch', { outline: false }), '液壓泵齒輪')); return g; });
  gears[1].rotation.z = Math.PI / GN;   // 下齒輪錯半齒，齒和齒間咬合

  // ---------- 2. 控制閥（滑閥）＋ 釋壓閥：閥體做成朝 +z 開口的槽（看得到閥芯），閥芯兩個凸肩 ----------
  const V = VALVE, vx = (V.x0 + V.x1) / 2, L = V.x1 - V.x0, GOLD = '#c9a43a';
  const vb = new THREE.Group(); hyd.add(vb);
  const body = [new THREE.BoxGeometry(L, V.h, 0.06).translate(vx, V.y, -V.d / 2 + 0.03),                 // 背板
    new THREE.BoxGeometry(L, 0.06, V.d).translate(vx, V.y + V.h / 2 - 0.03, 0), new THREE.BoxGeometry(L, 0.06, V.d).translate(vx, V.y - V.h / 2 + 0.03, 0),   // 上下板
    new THREE.BoxGeometry(0.06, V.h, V.d).translate(V.x0 + 0.03, V.y, 0), new THREE.BoxGeometry(0.06, V.h, V.d).translate(V.x1 - 0.03, V.y, 0)];   // 兩端蓋        // 兩端蓋
  vb.add(tag(M(mergeGeometries(body), GOLD, 'hitch'), '控制閥（滑閥）'));
  vb.add(tag(M(mergeGeometries([new THREE.BoxGeometry(L - 0.02, 0.06, 0.015).translate(vx, V.y + V.h / 2 - 0.03, -V.d / 2 + 0.145), new THREE.BoxGeometry(L - 0.02, 0.02, 0.015).translate(vx, V.y - V.h / 2 + 0.01, V.d / 2)]), '#c0392b', 'hitch', { outline: false }), '控制閥（滑閥）'));   // 切口紅（同教具）
  // 油室：環槽 A（−0.16，通油缸）與 T（−0.33，通殼內）固定在閥體上；P 室在兩個凸肩之間、T 室在後凸肩後面，跟著閥芯走。只畫 z < 0 的半圈（前半剖開）
  const ringX = (r0, r1, a, b) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, -Math.PI / 2, Math.PI / 2, false); s.absarc(0, 0, r0, Math.PI / 2, -Math.PI / 2, true);
    return new THREE.ExtrudeGeometry(s, { depth: b - a, bevelEnabled: false, curveSegments: 14 }).rotateY(Math.PI / 2).translate(a, 0, 0); };   // 半圈環（x 從 a 到 b、開口朝 +z）
  const oilM = (g, c) => { const m = new THREE.Mesh(g, basic(c, 0.85)); m.raycast = () => {}; return m; };
  const chA = oilM(ringX(V.r + 0.002, 0.111, -0.2, -0.12).translate(vx, V.y, 0), '#9aa1a8'), chT = oilM(ringX(V.r + 0.002, 0.111, -0.37, -0.29).translate(vx, V.y, 0), '#3d9be0'); vb.add(chA, chT);
  const spool = new THREE.Group(); spool.position.set(vx, V.y, 0); vb.add(spool);
  const chP = oilM(ringX(0.04, V.r - 0.002, -0.1, 0.155), '#ff8a3d'), chR = oilM(ringX(0.032, V.r - 0.002, -0.4, -0.24), '#3d9be0'); spool.add(chP, chR);   // chR：下降時 A → T 的油
  spool.add(tag(M(mergeGeometries([cylX(0.03, L + 0.34, 12).translate(-0.17, 0, 0), cylX(V.r, 0.14, 18).translate(-0.17, 0, 0), cylX(V.r, 0.1, 18).translate(0.21, 0, 0)]), '#dfe3e8', 'hitch'), '控制閥閥芯'));
  spool.add(tag(M(new THREE.SphereGeometry(0.045, 12, 8).translate(-L / 2 - 0.34, 0, 0), '#dfe3e8', 'hitch'), '控制閥閥芯'));   // 後端球頭：控制桿與回饋連桿推這裡
  // 接口：P（前端面，壓力管）、A（底面，接油缸）、T（頂面開口，直接洩進殼內）
  const ports = [cylX(0.045, 0.08, 10).translate(V.x1 + 0.03, V.y, V.P[2]), new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10).translate(vx - 0.16, V.y - V.h / 2 - 0.04, 0),
    new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10).translate(vx + 0.02, V.y + V.h / 2 + 0.03, -0.06)];
  vb.add(tag(M(mergeGeometries(ports), GOLD, 'hitch'), '控制閥（滑閥）'));
  // A 口油管：閥底 → 油缸前端蓋
  const aCurve = new THREE.CatmullRomCurve3([V3(vx - 0.16, V.y - V.h / 2 + 0.01, 0), V3(vx - 0.16, V.y - V.h / 2 - 0.09, 0), V3(vx - 0.1, V.y - V.h / 2 - 0.2, 0.0), V3(CYL.front + 0.05, -0.5, 0), V3(CYL.front + 0.2, CYL.y + 0.15, 0), V3(CYL.front + 0.12, CYL.y, 0)], false, 'centripetal');
  vb.add(tag(M(new THREE.TubeGeometry(aCurve, 40, 0.035, 8), '#c3c7cb', 'hitch'), '控制閥 A 口油管'));
  vb.add(tag(M(new THREE.CylinderGeometry(0.054, 0.054, 0.07, 6).translate(vx - 0.16, V.y - V.h / 2 - 0.036, 0), '#d3d7db', 'hitch'), '液壓管接頭'));   // A 口接頭
  const aOil = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 40, 0.038, 8), basic('#ff8a3d', 0)); aOil.raycast = () => {}; vb.add(aOil);
  // 釋壓閥：閥體頂上，閥座 → 鋼珠 → 彈簧 → 調整螺帽；外殼只畫兩根立柱與頂蓋（看得到裡面）
  const RX = V.relX, RY = V.y + V.h / 2, RZ = -V.d / 2 + 0.07;   // 釋壓閥裝在頂板後段上
  const relief = new THREE.Group(); vb.add(relief);
  relief.add(tag(M(mergeGeometries([new THREE.CylinderGeometry(0.06, 0.07, 0.04, 14).translate(RX, RY + 0.02, RZ),
    ...[-1, 1].map(s => new THREE.BoxGeometry(0.02, 0.26, 0.02).translate(RX + s * 0.065, RY + 0.15, RZ - 0.03)), new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14).translate(RX, RY + 0.29, RZ)]), GOLD, 'hitch'), '釋壓閥'));
  relief.add(tag(M(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6).translate(RX, RY + 0.325, RZ), '#d3d7db', 'hitch'), '釋壓閥調整螺絲'));
  const ball = tag(M(new THREE.SphereGeometry(0.036, 14, 10), '#e9ecef', 'hitch'), '釋壓閥鋼珠'); ball.position.set(RX, RY + 0.065, RZ); relief.add(ball);
  const springCurve = n => new THREE.CatmullRomCurve3(Array.from({ length: 6 * 12 + 1 }, (_, i) => { const t = i / 72, a = t * 6 * Math.PI * 2; return V3(0.032 * Math.cos(a), t, 0.032 * Math.sin(a)); }));
  const spring = tag(M(new THREE.TubeGeometry(springCurve(), 140, 0.007, 5), '#9aa1a8', 'hitch', { outline: false }), '釋壓閥彈簧'); spring.position.set(RX, RY + 0.1, RZ); relief.add(spring);
  const relJet = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 10).rotateZ(-Math.PI / 2).translate(RX + 0.13, RY + 0.08, RZ), basic('#ff3b1a', 0)); relJet.raycast = () => {}; relief.add(relJet);   // 洩油（超壓時噴回殼內）

  // ---------- 2b. 位置控制的回饋連桿（推測：查無 311R 內部圖，照機械式位置控制常見的浮動桿畫） ----------
  // 俯視：浮動桿橫放（沿 z），中間的銷推閥芯後端球頭；右端接控制桿（橫軸 → 搖臂 → 拉桿），左端接搖臂軸上的回饋臂（橘色回饋桿）。
  // 控制桿往後拉 → 右端往後 → 閥芯往後（舉升）→ 搖臂軸轉、回饋臂往前 → 左端往前 → 閥芯回中間。兩端位移照臂長比配好，桿子位置 = 舉升位置時閥芯剛好在中間
  const LK = { x: vx - L / 2 - 0.34, y: V.y, zi: 0.46, zf: 0.36, hx: -12.55, hy: -0.6, ri: 0.3, rf: 0.55, mid: -0.19 };
  const lk = new THREE.Group(); hyd.add(lk);
  const FB = '回饋連桿', IN_ = '控制桿連桿', zc = r => new THREE.CylinderGeometry(r, r, 0.09, 12).rotateX(Math.PI / 2), yc_ = (x, z, r = 0.045, hh = 0.1) => new THREE.CylinderGeometry(r, r, hh, 14).translate(x, 0, z);
  const lkX = tag(M(mergeGeometries([new THREE.CylinderGeometry(0.045, 0.045, 0.82, 12).rotateX(Math.PI / 2).translate(LK.hx, LK.hy, 0.91), zc(0.08).translate(LK.hx, LK.hy, 0.52)]), '#b9bdc0', 'hitch'), IN_);   // 控制桿轂 → 殼內的橫軸
  const lkA = tag(M(mergeGeometries([new THREE.BoxGeometry(0.07, LK.ri, 0.035).translate(0, LK.ri / 2, 0), zc(0.05).translate(0, LK.ri, 0)]), '#b9bdc0', 'hitch'), IN_); lkA.position.set(LK.hx, LK.hy, LK.zi + 0.05);
  const lkF = tag(M(mergeGeometries([new THREE.BoxGeometry(0.08, LK.rf, 0.045).translate(0, LK.rf / 2, 0), zc(0.06).translate(0, LK.rf, 0), zc(0.13)]), '#e85a1c', 'hitch'), FB); lkF.position.set(HK.RS.x, HK.RS.y, -LK.zf);
  const lkB = tag(M(mergeGeometries([new THREE.BoxGeometry(0.075, 0.035, LK.zi + LK.zf).translate(0, 0, (LK.zi - LK.zf) / 2), yc_(0, LK.zi), yc_(0, 0, 0.06), yc_(0, -LK.zf)]), '#c9ced4', 'hitch'), '浮動桿');
  const lkR = tag(M(cylX(0.026, 1, 10).translate(0.5, 0, 0), '#b9bdc0', 'hitch'), IN_), lkQ = tag(M(cylX(0.03, 1, 10).translate(0.5, 0, 0), '#e85a1c', 'hitch'), FB);
  const lkS = tag(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 61 }, (_, i) => { const t = i / 60, a = t * 5 * Math.PI * 2; return V3(t, 0.05 * Math.cos(a), 0.05 * Math.sin(a)); })), 110, 0.012, 5), '#6b737c', 'hitch', { outline: false }), IN_);   // 過行程彈簧：桿子扳得比閥芯行程多時由它吸收
  lk.add(lkX, lkA, lkF, lkB, lkR, lkS, lkQ);
  const _ra = V3(0, 0, 0), _rb = V3(0, 0, 0), _X = V3(1, 0, 0), rodSet = (m, a, b, k0 = 0, k1 = 1) => { const d = _rb.copy(b).sub(a), len = d.length(); m.quaternion.setFromUnitVectors(_X, d.normalize()); m.position.copy(a).addScaledVector(d, len * k0); m.scale.x = len * (k1 - k0); };
  const fbTip = a => { const t = a - LK.mid; return V3(HK.RS.x - LK.rf * Math.sin(t), HK.RS.y + LK.rf * Math.cos(t), -LK.zf); }, fb0 = fbTip(LK.mid), fbLen = Math.hypot(LK.x - fb0.x, LK.y - fb0.y);
  const fbX = a => { const p = fbTip(a), dy = LK.y - p.y; return p.x + Math.sqrt(Math.max(0, fbLen * fbLen - dy * dy)) - LK.x; };   // 回饋端位移（往前為正）
  const inX = t => -LK.ri * Math.sin((t - 0.5) * 1.6);   // 控制桿端位移（桿子角度同 QUAD.lever）
  const spoolWant = (state, tgt, a) => { const s = (LK.zf * inX(tgt) + LK.zi * fbX(a)) / (LK.zi + LK.zf); return state === 'up' || state === 'relief' ? Math.max(-0.11, Math.min(-0.05, s)) : state === 'down' ? Math.min(0.11, Math.max(0.05, s)) : 0; };
  function poseLink(a, th) {   // a：搖臂軸角度；th：控制桿角度
    const xf = fbX(a), xi = (st.spool * (LK.zi + LK.zf) - LK.zi * xf) / LK.zf, I = V3(LK.x + xi, LK.y, LK.zi), F = V3(LK.x + xf, LK.y, -LK.zf);
    lkB.position.set(LK.x + st.spool, LK.y, 0); lkB.rotation.y = Math.atan2(xi - xf, LK.zi + LK.zf); lkF.rotation.z = a - LK.mid; lkA.rotation.z = th;
    rodSet(lkQ, fbTip(a), F); const T = _ra.set(LK.hx - LK.ri * Math.sin(th), LK.hy + LK.ri * Math.cos(th), LK.zi); rodSet(lkR, I, T); rodSet(lkS, I, T, 0.35, 0.75);
  }

  // ---------- 3. 油缸細節：前端蓋＋6 顆螺栓、後端導套、活塞兩道密封環 ----------
  const capG = [cylX(CYL.ro + 0.04, 0.07, 28).translate(CYL.front + 0.035, CYL.y, 0)];
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3; capG.push(cylX(0.03, 0.05, 6).translate(CYL.front + 0.09, CYL.y + Math.sin(a) * (CYL.ro - 0.02), Math.cos(a) * (CYL.ro - 0.02))); }
  hyd.add(tag(M(mergeGeometries(capG), '#7d8691', 'hitch'), '舉升油缸端蓋'));
  // 12/22 tri：油缸筒切掉上前方 1/4（tractor-lab.js cut()），導套原本是整圈，上半圈浮在切口上像一條灰色彎管。改成 3/4 圈，缺口對齊切口
  hyd.add(tag(M(new THREE.TorusGeometry(CYL.ro - 0.02, 0.035, 8, 21, Math.PI * 1.5).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(CYL.rear + 0.02, CYL.y, 0), '#7d8691', 'hitch'), '舉升油缸導套'));
  const seals = tag(M(mergeGeometries([-1, 1].map(s => cylX(CYL.r - 0.004, 0.028, 24).translate(s * CYL.pw * 0.28, 0, 0))), '#24272b', 'hitch', { outline: false }), '活塞密封環');
  hyd.add(seals);

  // ---------- 小步 ----------
  const hy = (k, s) => `<a href="#hydraulic" data-goto="hydraulic:${k}">${s}</a>`;   // 通用原理寫在 #hydraulic，這裡只留本機的配置與數值
  const HOLD = '<div class="trc-ped tr-ctl-hold"><button type="button" class="tool-btn" data-labhold="liftUp">按住舉升</button><button type="button" class="tool-btn" data-labhold="liftDn">按住下降</button></div>';
  const TOOL = u => u.labSeg('tool', [['none', '無農具'], ['plow', '犁'], ['tiller', '旋耕機'], ['mower', '割草機']]);
  // o：3D 佈置與標籤的編號（at），和顯示順序分開
  const SUBS = {
    16: [
      { o: 0, s: '泵', t: '齒輪泵的位置', shot: [[-0.8, -0.6, 5.0], [-1.95, -1.3, 1.9]],
        body: u => `<p><b>齒輪泵</b>（gear pump）裝在引擎右前方，由正時齒輪帶動（推測）。引擎一轉，它就一直送油，額定 2,200 rpm 時每分鐘 16.5 公升（312R）。</p><p>按不同的引擎轉速，看油珠跑得多快。引擎熄火它就停了，農具也抬不起來。齒輪怎麼把油擠出去，見${hy(2, '齒輪泵')}。</p>
          ${u.labRpm()}${u.res([['r-hq', '泵流量（L/min）']])}` },
      { o: 1, s: '油管', t: '從車頭到車尾的油管', shot: [[-8.6, 1.6, 21.5], [-8.6, -2.0, 0.8]],
        body: u => `<p>兩支鋼管從車頭的泵一路拉到座椅下面。橘色油珠往後走的是<b>壓力管</b>（pressure line），藍色往前走的是<b>回油管</b>（return line）。舉升器、變速箱和後橋共用同一池油，泵就從那裡吸（推測）。</p><p>把控制桿往右拉，農具往上升的時候，壓力管的油珠會變紅、變大。放著不動，油只是繞一圈回來。</p>
          ${u.ctl('l-lever', '控制桿位置（＝想要的高度）', 0, 100, 1)}${u.res([['r-vP', '泵出口壓力（估計值）'], ['r-hpos', '下拉桿離地']])}` },
      { o: 2, s: '控制閥', t: '控制桿與控制閥', shot: [[-11.3, 2.35, 1.9], [-12.72, -0.32, 0.02]],
        body: u => `<p>座椅下面金色殼子的頂上裝著<b>控制閥</b>（control valve），用連桿接到右邊的控制桿。往右拉滑桿，白色的閥芯先往後走，油缸開始舉升。</p><p>搖臂軸一轉，橘色的<b>回饋連桿</b>（feedback linkage，推測）就把閥芯慢慢推回中間，舉升臂停在桿子指的高度。油在閥裡怎麼轉彎，見${hy(3, '滑閥')}。</p>
          ${u.ctl('l-lever', '控制桿位置（＝想要的高度）', 0, 100, 1)}${u.res([['r-vS', '控制閥'], ['r-hpos', '下拉桿離地']])}` } ],
    10: [
      { o: 0, s: '油缸', t: '座椅下的油缸', shot: [[-11.6, -1.5, 4.3], [-12.35, -0.9, 0]],
        body: u => `<p>殼子裡是一支<b>單動油缸</b>（single-acting cylinder），直徑 60 mm，活塞走 135 mm（估計值）。按住「舉升」，油從右邊的端蓋進來，把活塞往左推。放下的時候，靠農具的重量把油壓回去。</p><p>油壓最高 150 bar（312R），再高釋壓閥就打開。這麼小的油缸為什麼有 4 噸多的推力，見<a href="#pressure" data-goto="pressure:1">兩個活塞</a>，其他油缸見${hy(5, '油缸與液壓馬達')}。</p>
          ${HOLD}${u.res([['r-hF', '最大推力（估計值）'], ['r-hpos', '下拉桿離地']])}` },
      { o: 2, s: '抬起犁', t: '從活塞到犁', shot: [[-30, 5.4, 21], [-18.6, -2.6, 0]],
        body: u => `<p>車尾掛上一具 450 kg 的雙鏵犁（估計值）。活塞推著曲柄轉動<b>搖臂軸</b>（rockshaft），兩支銀色<b>舉升臂</b>（lift arm）往上擺，再用橘色的提升桿拉起下拉桿。活塞走 13.5 cm，犁大約抬高 65 cm（估計值）。</p><p>按住「舉升」看它們一起動。再把農具質量往右拉，超過 800 kg 左右就抬不動了，這是 312R 的規格。</p>
          ${HOLD}${u.ctl('l-toolM', '農具質量', 100, 1500, 10)}${u.res([['r-hok', '能不能抬'], ['r-hp', '需要的油壓（估計值）']])}` } ],
    17: [
      { o: 0, s: '掛點', t: '三個掛點', shot: [[-31, 5.6, -16.5], [-17.6, -2.2, -1.0]],
        body: u => `<p>車尾左右各有一支<b>下拉桿</b>（lower link），末端的球頭插農具下面的銷。上面還有一支<b>上拉桿</b>（top link），把它轉長或轉短，農具就往前傾或往後仰。沒掛農具時，上拉桿立在舉升器後面。</p><p>掛點的位置和銷子的粗細都有標準（ISO 730），所以不同廠牌的農具可以互換。這台約 22 kW，屬於 Category 1（312R，311R 推測相同），上拉桿銷 19 mm，下拉桿銷 22 mm。選一種農具，看車子倒過去把它掛上。</p>
          ${TOOL(u)}` },
      { o: 2, s: '前軸荷重', t: '農具與前軸荷重', shot: [[-24, 5.6, 50], [-16.2, -2.4, 0]],
        body: u => `<p>農具舉起來以後，重量都在後軸後面，車頭會變輕。把農具質量往右拉，看藍點往下掉。前軸剩不到總重的 20%（紅線，經驗值），方向盤和煞車就不太可靠了。農具為什麼會把車頭翹起來，見<a href="#torque" data-goto="torque:0">力臂與力矩</a>。</p>
          ${u.ctl('l-toolM', '農具質量', 100, 1500, 10)}${u.ctl('l-dTool', '農具重心到後軸的距離', 0.5, 2.5, 0.05)}
          <canvas class="trd-fig" id="trd-front" aria-label="前軸荷重比與農具質量"></canvas>` },
      { o: 3, s: '控制方式', t: '位置控制與牽引力控制', shot: [[-35, 7, -17], [-19.8, -2.8, 0.2]],
        body: () => `<p>這台推測只有<b>位置控制</b>（position control），控制桿放在哪裡，犁就維持在那個高度，碰到硬土時阻力會一下子衝上去。</p><p>同系列的 513R 多了<b>牽引力控制</b>（draft control）。上拉桿感覺到阻力變大，會自動把犁抬高一點，阻力平穩了，耕深就跟著起伏。按兩個按鈕，比較下面的圖。</p>
          <div class="seg" id="trd-mode" role="group" style="grid-template-columns:1fr 1fr"><button type="button" data-v="pos" aria-pressed="${st.mode === 'pos'}">位置控制</button><button type="button" data-v="draft" aria-pressed="${st.mode === 'draft'}">牽引力控制</button></div>
          <div class="ctl"><label for="trd-amp">土壤硬度變化</label><output id="o-trd-amp"></output><input type="range" id="trd-amp" min="0" max="1" step="0.05" value="${st.amp}"></div>
          <canvas class="trd-fig" id="trd-draft" style="height:180px" aria-label="耕深與牽引阻力沿田區的變化"></canvas><p class="small">紅虛線是後輪抓地的上限（估計值，示意模型）。</p>` } ],
  };
  const cur = step => SUBS[step] ? SUBS[step][st.sub[step]] : null;
  const at = step => { const c = cur(step); return c ? c.o : 0; };
  const enter = step => { if (step === 17 && at(17) >= 2) h.tool('plow', at(17) === 3); if (step === 10 && at(10) === 2) h.tool('plow', true); st.key = ''; };   // 要有農具才看得出來的小步：先掛上犁
  function html(step) {
    const L = SUBS[step], k = st.sub[step];
    return `<div class="es" data-trd="${step}"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((s, i) => `<button type="button" role="tab" data-trd-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="trd-body"><h4 class="es-h">${k + 1}. ${L[k].t}</h4>${L[k].body(h.ui())}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-trd-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span>${k + 1} / ${L.length}</span><button type="button" class="tool-btn primary" data-trd-go="1" ${k < L.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function setSub(step, k) {
    const L = SUBS[step]; if (!L) return; st.sub[step] = Math.max(0, Math.min(L.length - 1, k)); st.key = '';
    const box = info.querySelector(`[data-trd="${step}"]`), i = st.sub[step];
    if (box) { box.querySelector('#trd-body').innerHTML = `<h4 class="es-h">${i + 1}. ${L[i].t}</h4>${L[i].body(h.ui())}`;   // 就地更新：說明欄的進度列看著同一個小步列
      box.querySelectorAll('[data-trd-sub]').forEach(x => { const on = +x.dataset.trdSub === i; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
      const nav = box.querySelector('.es-nav'); nav.children[0].disabled = !i; nav.children[1].textContent = `${i + 1} / ${L.length}`; nav.children[2].disabled = i >= L.length - 1; }
    goShot();
    enter(step);
  }
  info.addEventListener('click', e => {
    const box = e.target.closest('[data-trd]'); if (!box) return; const step = +box.dataset.trd;
    const b = e.target.closest('[data-trd-sub],[data-trd-go],#trd-mode [data-v]'); if (!b) return;
    if (b.dataset.trdSub != null) setSub(step, +b.dataset.trdSub);
    else if (b.dataset.trdGo) setSub(step, st.sub[step] + +b.dataset.trdGo);
    else { st.mode = b.dataset.v; b.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); st.key = ''; }
  });
  info.addEventListener('input', e => { if (e.target.id === 'trd-amp') { st.amp = +e.target.value; st.key = ''; } });

  // ---------- 小圖 ----------
  function prep(id) {
    const cv = q(id); if (!cv || !cv.offsetParent) return null;
    const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, hh = cv.clientHeight; if (!w) return null;
    if (cv.width !== Math.round(w * dpr)) { cv.width = w * dpr; cv.height = hh * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const cs = getComputedStyle(document.documentElement);
    g.font = '11px "Noto Sans TC", sans-serif'; g.lineJoin = 'round';
    return { g, w, h: hh, ink: cs.getPropertyValue('--ink').trim() || '#1c2a3a', muted: cs.getPropertyValue('--muted').trim() || '#6b7785', line: cs.getPropertyValue('--line').trim() || '#d0d6de' };
  }
  const axes = (c, X0, X1, Y0, Y1, xl, yl) => { const { g } = c; g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X0, Y1); g.lineTo(X1, Y1); g.stroke();
    g.fillStyle = c.muted; g.textAlign = 'right'; g.fillText(xl, X1, Y1 + 13); g.textAlign = 'left'; g.fillText(yl, X0 + 4, Y0 + 9); };
  // 4.2 舉升能力：能力(u) = p_max A η_m × (活塞位移 ÷ 下拉桿末端升高)(u)；形狀取 3D 連桿，平均值對到實車行程 135 mm ÷ 0.65 m
  let capS = null;
  function capCurve() {
    if (capS) return capS; const N = 40, pts = []; for (let i = 0; i <= N; i++) { const g = liftGeo(i / N); if (!g) return null; pts.push(g); }
    const ma = []; for (let i = 0; i <= N; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)]; ma.push(Math.abs((b.xp - a.xp) / Math.max(1e-6, b.y - a.y))); }
    const avg = Math.abs((pts[N].xp - pts[0].xp) / (pts[N].y - pts[0].y)), k = (HY.stroke / HY.hEnd) / avg;
    capS = ma.map(m => m * k); return capS;
  }
  function drawCap(load, pMax, u) {
    const c = prep('trd-cap'); if (!c) return; const r = capCurve(); if (!r) return;
    const { g, w, h: H } = c, X0 = 34, X1 = w - 6, Y0 = 8, Y1 = H - 18, base = pMax * 1e5 * HY.A * HY.etaM / 9.81;
    const kg = r.map(m => base * m), top = Math.max(...kg, load) * 1.12, X = f => X0 + (X1 - X0) * f, Y = v => Y1 - (Y1 - Y0) * v / top;
    axes(c, X0, X1, Y0, Y1, '舉升位置 0 → 100%', 'kg');
    g.fillStyle = 'rgba(224,49,49,0.12)'; for (let i = 0; i < kg.length - 1; i++) if (kg[i] < load) g.fillRect(X(i / 40), Y0, X(1 / 40) - X0 + 0.5, Y1 - Y0);
    g.strokeStyle = '#e8590c'; g.lineWidth = 2.2; g.beginPath(); kg.forEach((v, i) => i ? g.lineTo(X(i / 40), Y(v)) : g.moveTo(X(0), Y(v))); g.stroke();
    g.strokeStyle = '#495057'; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X0, Y(load)); g.lineTo(X1, Y(load)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#4dabf7'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(u), Y0); g.lineTo(X(u), Y1); g.stroke();
    g.fillStyle = c.muted; g.textAlign = 'right'; for (const v of [0, Math.round(top / 2 / 100) * 100]) g.fillText(fmt(v), X0 - 4, Y(v) + 4);
  }
  // 4.3 前軸荷重比（同 tractor-lab hitchCalc）
  function drawFront(m, d) {
    const c = prep('trd-front'); if (!c) return; const { g, w, h: H } = c, X0 = 34, X1 = w - 6, Y0 = 8, Y1 = H - 18;
    const share = mt => ((1 - VEH.rearShare) * VEH.m - mt * d / VEH.L) / (VEH.m + mt), X = v => X0 + (X1 - X0) * v / 1500, Y = s => Y1 - (Y1 - Y0) * Math.max(-0.05, s) / 0.4;
    axes(c, X0, X1, Y0, Y1, '農具質量 0 → 1,500 kg', '前軸占總重 %');
    g.strokeStyle = '#e03131'; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X0, Y(0.2)); g.lineTo(X1, Y(0.2)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#e8590c'; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k <= 60; k++) { const mt = 1500 * k / 60; k ? g.lineTo(X(mt), Y(share(mt))) : g.moveTo(X(mt), Y(share(mt))); } g.stroke();
    g.fillStyle = '#4dabf7'; g.beginPath(); g.arc(X(m), Y(share(m)), 5, 0, Math.PI * 2); g.fill();
    { const v = Math.max(0, share(m)); g.fillStyle = v < 0.2 ? '#e03131' : c.ink; g.textAlign = 'right'; g.font = '700 13px "Noto Sans TC", sans-serif'; g.fillText(v <= 0 ? '前輪離地' : `前軸 ${fmt(v * 100)}%${v < 0.2 ? '，太輕' : ''}`, X1, Y0 + 12); }
    g.fillStyle = c.muted; g.textAlign = 'right'; for (const s of [0, 0.2, 0.4]) g.fillText(fmt(s * 100), X0 - 4, Y(s) + 4);
  }
  // 4.3 位置控制／牽引力控制：沿田區 50 m 的土壤硬度 s(x)（相對值）；D = k s d w。位置控制 d 固定；牽引力控制 d ∝ s^−0.8（比例控制，不完美，示意）
  function drawDraft() {
    const c = prep('trd-draft'); if (!c) return; const { g, w, h: H } = c, X0 = 34, X1 = w - 6;
    const d0 = 18, D0 = plowDraft / 1000, grip = 0.7 * VEH.rearShare * VEH.m * 9.81 / 1000, a = st.amp;
    const soil = x => 1 + a * (0.65 * Math.sin(x / 50 * Math.PI * 2 * 1.5) + 0.35 * Math.sin(x / 50 * Math.PI * 2 * 4.2 + 1));
    const S = { pos: x => [d0, D0 * soil(x)], draft: x => { const s = soil(x); return [d0 * s ** -0.8, D0 * s ** 0.2]; } };
    const top = [8, H / 2 - 10], bot = [H / 2 + 6, H - 16];
    const Yd = v => top[0] + (top[1] - top[0]) * (v - 5) / 25, YD = v => bot[1] - (bot[1] - bot[0]) * v / Math.max(10, D0 * (1 + a) * 1.15), X = x => X0 + (X1 - X0) * x / 50;
    axes(c, X0, X1, top[0], top[1], '', '耕深 cm（向下越深）'); axes(c, X0, X1, bot[0], bot[1], '田區 0 → 50 m', '牽引阻力 kN');
    g.strokeStyle = '#e03131'; g.setLineDash([5, 4]); g.lineWidth = 1.3; g.beginPath(); g.moveTo(X0, YD(grip)); g.lineTo(X1, YD(grip)); g.stroke(); g.setLineDash([]);
    for (const m of ['pos', 'draft']) { const on = m === st.mode; g.globalAlpha = on ? 1 : 0.3; g.lineWidth = on ? 2.2 : 1.4; g.strokeStyle = m === 'pos' ? '#e8590c' : '#1971c2';
      for (const [k, Yf] of [[0, Yd], [1, YD]]) { g.beginPath(); for (let i = 0; i <= 100; i++) { const x = i / 2, v = S[m](x)[k]; i ? g.lineTo(X(x), Yf(v)) : g.moveTo(X(x), Yf(v)); } g.stroke(); } }
    g.globalAlpha = 1; g.fillStyle = c.muted; g.textAlign = 'right'; g.fillText('5', X0 - 4, Yd(5) + 4); g.fillText('30', X0 - 4, Yd(30) + 4); g.fillText(fmt(grip, 1), X0 - 4, YD(grip) + 4);
    let over = 0; for (let i = 0; i <= 100; i++) if (S[st.mode](i / 2)[1] > grip) over++;
    return { over: over / 101 };
  }

  // ---------- CAD 零件（tr-misc.js 載入後呼叫一次） ----------
  function onMisc(K) {
    const hit = (g, sub) => g.children.filter(m => m.isMesh && m.userData.sub === sub), L_ = sub => ({ sys: 'hitch', pid: 'lift', sub }), cut = { sys: 'hitch', pid: 'lift', outline: false, pick: false };
    // 齒輪泵：底板與兩支軸 → 有油道的齒輪室；齒輪換漸開線齒形，轉角公式不變
    K.drop(hit(pumpWin, '液壓泵齒輪室'), hit(pumpWin, '液壓泵齒輪').filter(m => !gears.includes(m))); K.put(pumpWin, 'pump_housing', L_('液壓泵齒輪室'));
    inZ.geometry = half(Math.PI / 2, 0.1032); outZ.geometry = half(-Math.PI / 2, 0.1032);   // 油色塊縮到齒輪室內徑
    K.swap(gears[0], 'pump_gear_drive', L_('液壓泵齒輪')); K.swap(gears[1], 'pump_gear_driven', L_('液壓泵齒輪'));
    // 滑閥
    K.drop(hit(vb, '控制閥（滑閥）'), hit(spool, '控制閥閥芯')); K.put(vb, 'valve_body', L_('控制閥（滑閥）')); K.put(vb, 'valve_cut_face', { ...cut, sub: '控制閥（滑閥）' }); K.put(spool, 'valve_spool', L_('控制閥閥芯'));
    // 釋壓閥
    K.swap(hit(relief, '釋壓閥')[0], 'relief_body', L_('釋壓閥')); K.swap(hit(relief, '釋壓閥調整螺絲')[0], 'relief_adjuster', L_('釋壓閥調整螺絲'));
    K.swap(ball, 'relief_ball', L_('釋壓閥鋼珠')); K.swap(spring, 'relief_spring', L_('釋壓閥彈簧')); st.cad = true;
    // 油缸端蓋、螺栓、擋圈、密封環（缸筒、活塞、推桿、曲柄在 tractor-lab.js useMisc）
    K.drop(hit(hyd, '舉升油缸端蓋'), hit(hyd, '舉升油缸導套')); K.put(hyd, 'cylinder_cap', L_('舉升油缸端蓋')); K.put(hyd, 'cylinder_cap_bolts', L_('舉升油缸端蓋')); K.put(hyd, 'cylinder_stop_ring', L_('活塞擋圈'));
    K.swap(seals, 'piston_seals', L_('活塞密封環'));
  }

  // ---------- 每幀 ----------
  // s：{ step, open, drive, run, up, dn, blocked, endStop, rpm, dt, load, pMax, lift, toolM, dTool }
  function update(s) {
    const here = k => !!s.open && !s.drive && s.step === k;   // 要是布林值：three.js 只有 visible === false 才不畫（open 初始是 null）
    pumpWin.visible = here(16) || here(10);
    const byHand = h.spin ? h.spin() : null;   // 手轉泵的齒輪（tr-hands2.js）
    if (byHand || (s.run && s.dt)) { st.gearA += byHand ? -byHand.d : s.dt * 9 * s.rpm / 2400; gears[0].rotation.z = -st.gearA; gears[1].rotation.z = Math.PI / GN + st.gearA; }
    const state = !s.run ? (s.dn ? 'down' : 'off') : s.up ? (s.blocked || s.endStop ? 'relief' : 'up') : s.dn ? 'down' : 'mid';
    st.state = state;
    const want = spoolWant(state, s.target, s.angle);
    st.spool += (want - st.spool) * Math.min(1, (s.dt || 0) * 10 || 1);
    spool.position.x = vx + st.spool; poseLink(s.angle, s.lever);
    const bw = state === 'relief' ? 1 : 0; st.ball += (bw - st.ball) * Math.min(1, (s.dt || 0) * 12 || 1);
    ball.position.y = RY + 0.065 + 0.05 * st.ball; spring.scale.y = st.cad ? 1 - 0.05 * st.ball / 0.1626 : 0.17 * (1 - 0.3 * st.ball); spring.position.y = RY + (st.cad ? 0.0873 : 0.1) + 0.05 * st.ball;   // 彈簧下端跟著鋼珠、上端不動
    const showOil = here(16) || here(10);
    const P = { off: '#9aa1a8', mid: '#ffb27a', up: '#ff6a1a', relief: '#e8340c', down: '#ffb27a' }[state], A = { off: '#9aa1a8', mid: '#9aa1a8', up: '#ff6a1a', relief: '#ff6a1a', down: '#3d9be0' }[state];
    chP.material.color.set(P); chA.material.color.set(A); chP.visible = chA.visible = showOil; chT.visible = chR.visible = showOil && state === 'down';
    aOil.material.color.set(A); aOil.material.opacity = showOil && (state === 'up' || state === 'down') ? 0.55 : 0;
    relJet.material.opacity = showOil ? 0.85 * st.ball : 0;
    inZ.visible = outZ.visible = s.run; outZ.material.color.set(state === 'relief' || state === 'up' ? '#e8340c' : '#ff8a3d');
    seals.position.copy(pist.position);
    // 小圖：參數變了才重畫（舉升位置每 1% 一次）
    if (!s.open || s.drive) return;
    if (s.step === 10 && at(10) === 2) h.tool('plow', true);   // 從 3.6 帶著別的農具過來：等卸下後換成犁
    const key = [s.step, st.sub[s.step], s.load, s.pMax, Math.round(s.lift * 100), s.toolM, s.dTool, st.mode, st.amp, info.clientWidth, !!(q('trd-cap') && q('trd-cap').offsetParent)].join();
    if (key === st.key) return; st.key = key;
    if (s.step === 10) drawCap(s.load, s.pMax, s.lift);
    if (s.step === 17) { drawFront(s.toolM, s.dTool); const r = drawDraft(); const o = q('o-trd-amp'); if (o) o.textContent = `±${fmt(st.amp * 100)}%`;
      if (r) { const p = q('trd-over'); if (p) p.textContent = fmt(r.over * 100) + '%'; } }
  }
  // 3D 標籤（車身座標）：目前小步要指的零件
  function labels(step) {
    const k = at(step);
    if (step === 16) return [[['齒輪（吸油側藍、出油側橘）', [PC.x, HYDP.y1 + 0.12, PC.z]], ['齒輪泵', [PC.x + 0.3, HYDP.y0 - 0.1, HYDP.z1]]], null,
      [['閥芯', [vx + 0.32, V.y + 0.02, 0.12]], ['P 口（壓力管）', [V.x1 + 0.12, V.y + 0.1, 0.1]], ['A 口 → 油缸', [vx - 0.3, V.y - V.h / 2 - 0.15, 0.1]], ['控制閥（滑閥）', [vx - 0.1, V.y + V.h / 2 + 0.12, 0.2]], ['回饋連桿（推測）', [-13.45, 0.1, -LK.zf]], ['浮動桿', [LK.x, LK.y + 0.05, 0.3]]],
      [['釋壓閥鋼珠', [RX - 0.1, RY + 0.07, RZ + 0.08]], ['彈簧', [RX + 0.1, RY + 0.22, RZ + 0.06]], ['控制閥', [vx - 0.2, V.y, 0.2]]]][k];
    if (step === 10) return [[['油缸（剖開）', [CYL.front - 0.4, CYL.y + CYL.ro + 0.08, 0.2]], ['活塞與密封環', [pist.position.x, pist.position.y - 0.25, 0.3]], ['端蓋（油從這裡進）', [CYL.front + 0.1, CYL.y - 0.45, 0.2]], ['控制閥', [vx, V.y + 0.25, 0.2]]],
      [['舉升臂', [-14.8, 0.6, 1.9]], ['搖臂軸', [-13.7, -0.25, 0.6]], ['曲柄', [-13.6, -0.65, 0.25]], ['活塞推桿', [-13.3, -0.95, 0.3]]], null][k];
    if (step === 17) return [[...(h.hasTool() ? [] : [['上拉桿（收起）', [-15.9, 0.6, 0.3]]]), ['下拉桿球頭（左右）', [-18.4, -2.5, 1.9]], ['提升桿', [-17.2, -1.0, 1.9]], ['舉升臂', [-14.8, 0.6, 1.9]]],
      [['限位鏈', [-14.6, -2.75, 2.4]], ['下拉桿', [-16.5, -2.9, 1.9]], ['吊耳（最終減速殼）', [HK.CA.x, HK.CA.y, HK.CA.z]]], null, null][k];
    return null;
  }
  return { html, enter, at, update, onMisc, labels, shot: step => { const c = cur(step); return c ? c.shot : null; }, sub: st.sub, get state() { return st.state; } };
}
