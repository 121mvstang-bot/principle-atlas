// 原理圖鑑｜無人機頁：11 影像與圖傳（相機、2 軸雲台、圖傳 VTX）＋飛行時的「無人機畫面」子母畫面與 OSD
// 這三件是示意加裝：實測起飛重量 1138 g（spec.mass）不含它們；重量、規格皆為估計值。
'use strict';
SYSTEMS.fpv = { name: '影像與圖傳', color: '#1a9fa6' };
Object.assign(PART_NUM, { cam: '11.1', gimbal: '11.2', vtx: '11.3' });
Object.assign(PART_NAME, { cam: '相機（Camera）', gimbal: '雲台（Gimbal）', vtx: '圖傳（VTX）' });
GROUPS.push({ n: 'fpv', num: '11', name: '影像與圖傳', sys: ['fpv'], parts: [['cam:main', '相機', null, '11.1'], ['gimbal:main', '雲台', null, '11.2'], ['vtx:main', '圖傳', null, '11.3'], ['#camera', '相機原理', null, '11'], ['#vtx', '圖傳原理', null, '11']] });

// 估計值（g）：運動相機、2 軸無刷雲台（含 2 顆雲台馬達、支架、控制板、減震球）、5.8 GHz 圖傳＋天線
const PAY = {
  cam: { g: 28, title: '運動相機（Action Camera）', code: '1/2.3″ CMOS · 4K30 · 約 150° FOV',
    role: '拍攝並錄影，同時把即時畫面送給圖傳。',
    rows: [['感光元件', '1/2.3″ CMOS，約 12 MP（估計值）'], ['錄影', '4K 30 fps／1080p 60 fps（估計值）'], ['視角 FOV', '約 150°（對角，估計值）'], ['輸出', '類比 CVBS 給圖傳（估計值）'], ['供電', '5 V，約 1.5 W（估計值）'], ['重量', '28 g（估計值）']],
    goto: [['camera:0', '相機原理']] },
  gimbal: { g: 62, title: '2 軸雲台（2-axis Gimbal）', code: '俯仰＋滾轉 · 無刷雲台馬達 ×2',
    role: '雲台 IMU 量到機身傾斜，馬達往反方向轉，讓相機保持水平。',
    rows: [['軸數', '2 軸：俯仰（Pitch）、滾轉（Roll）；偏航跟機身'], ['馬達', '無刷雲台馬達 ×2（估計值）'], ['行程', '±45°（估計值）'], ['控制', '自帶 IMU，閉迴路約 1 kHz（估計值）'], ['減震', '4 顆矽膠減震球'], ['重量', '62 g（估計值）']],
    goto: [['camera:0', '相機原理']] },
  vtx: { g: 12, title: '圖傳（Video Transmitter, VTX）', code: '5.8 GHz 類比 · 25–600 mW',
    role: '把相機畫面用 5.8 GHz 無線電即時傳給地面的接收端或 FPV 眼鏡。',
    rows: [['頻段', '5.8 GHz，48 頻道（估計值）'], ['功率', '25／200／400／600 mW 可切換（估計值）'], ['輸入電壓', '7–26 V，可直上 6S（估計值）'], ['天線', 'RHCP 蘑菇頭，約 2 dBi（估計值）'], ['位置', '疊在飛控上方，天線朝後上方，遠離 900 MHz 接收機'], ['重量', '12 g（含天線，估計值）']],
    goto: [['vtx:0', '圖傳原理']] },
};
const PAY_G = PAY.cam.g + PAY.gimbal.g + PAY.vtx.g;
window.PAYLOAD_TIP = { cam: ['約 150° · 4K30（估計值）', '拍攝與錄影，即時畫面送給圖傳。'], gimbal: ['2 軸 · 俯仰＋滾轉', '馬達反向轉動，讓相機在機身傾斜時保持水平。'], vtx: ['5.8 GHz · 25–600 mW（估計值）', '把相機畫面無線傳回地面。'] };

// ---- 3D 模型：世界座標建好，再合併到 craft／雲台轉軸下（機頭朝 -Z，單位 m） ----
const gimbalRig = { roll: null, pitch: null, tilt: -8 * Math.PI / 180, lim: 45 * Math.PI / 180 };
let fpvCam = null;
function buildPayload() {
  const tmp = [];   // [mesh, part, parent]
  const real = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.25 });
  const mk = (part, parent, geo, col, p, r) => { const m = new THREE.Mesh(geo, toon('#888')); m.position.set(...p); if (r) m.rotation.set(...r); m.userData.real = real(col); scene.add(m); tmp.push([m, part, parent]); return m; };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (r, h, s = 20) => new THREE.CylinderGeometry(r, r, h, s);
  const RZ = [Math.PI / 2, 0, 0], RX = [0, 0, Math.PI / 2];
  craft.updateMatrixWorld(true);
  // 雲台：吊在機架前段下方（下板底面約 y 0.118）
  const C = new THREE.Vector3(0, 0.084, -0.106);
  const roll = new THREE.Group(); roll.position.copy(C); scene.add(roll); craft.attach(roll);
  const pitch = new THREE.Group(); roll.add(pitch);
  gimbalRig.roll = roll; gimbalRig.pitch = pitch;
  const ALU = '#8e98a3', MOT = '#30353c', DARK = '#1d2025';
  // 固定部分（跟機身）：減震上下板、減震球、立柱、滾轉馬達定子
  mk('gimbal', craft, box(0.036, 0.003, 0.03), ALU, [0, 0.1165, -0.085]);
  mk('gimbal', craft, box(0.036, 0.003, 0.03), ALU, [0, 0.1045, -0.085]);
  for (const [x, z] of [[-0.013, -0.075], [0.013, -0.075], [-0.013, -0.095], [0.013, -0.095]]) mk('gimbal', craft, new THREE.SphereGeometry(0.0038, 12, 8), '#d9772b', [x, 0.1105, z]);
  mk('gimbal', craft, box(0.009, 0.012, 0.004), ALU, [0, 0.098, -0.0785]);
  mk('gimbal', craft, cyl(0.0115, 0.005), MOT, [0, C.y, -0.0805], RZ);
  // 滾轉臂（繞 Z 轉）：滾轉馬達轉子、L 形臂、俯仰馬達定子
  mk('gimbal', roll, cyl(0.0115, 0.004, 20), DARK, [0, C.y, -0.0852], RZ);
  mk('gimbal', roll, box(0.003, 0.009, 0.0045), '#d64545', [0, C.y + 0.0072, -0.0852]);  // 轉子記號
  mk('gimbal', roll, box(0.03, 0.005, 0.003), ALU, [0.013, C.y, -0.0885]);
  mk('gimbal', roll, box(0.003, 0.005, 0.022), ALU, [0.0275, C.y, -0.0985]);
  mk('gimbal', roll, cyl(0.009, 0.004), MOT, [0.0245, C.y, C.z], RX);
  // 俯仰（繞 X 轉）：俯仰馬達轉子＋相機
  mk('gimbal', pitch, cyl(0.009, 0.0035), DARK, [0.0207, C.y, C.z], RX);
  mk('gimbal', pitch, box(0.0045, 0.003, 0.008), '#d64545', [0.0207, C.y + 0.0065, C.z]);
  mk('cam', pitch, box(0.03, 0.024, 0.028), '#2b2f36', [0, C.y, C.z]);
  mk('cam', pitch, cyl(0.0078, 0.006, 24), DARK, [0, C.y + 0.001, C.z - 0.017], RZ);
  mk('cam', pitch, cyl(0.0052, 0.0012, 24), '#2f5f8f', [0, C.y + 0.001, C.z - 0.0205], RZ);
  mk('cam', pitch, cyl(0.003, 0.003, 12), '#c33', [-0.008, C.y + 0.0135, C.z + 0.004]);   // 錄影鍵
  // 圖傳：用銅柱架在上板上方（飛控在上板下面）
  for (const [x, z] of [[-0.0105, -0.0105], [0.0105, -0.0105], [-0.0105, 0.0105], [0.0105, 0.0105]]) mk('vtx', craft, cyl(0.0012, 0.008, 8), '#c9a227', [x, 0.159, z]);
  mk('vtx', craft, box(0.027, 0.0016, 0.027), '#1e2228', [0, 0.1638, 0]);
  for (let i = -2; i <= 2; i++) mk('vtx', craft, box(0.0018, 0.004, 0.02), '#a3acb6', [i * 0.0045, 0.1666, -0.001]);   // 散熱片
  mk('vtx', craft, cyl(0.0032, 0.008, 12), '#c9a227', [0.008, 0.1665, 0.0165], RZ);                                  // SMA 接頭
  const ant = new THREE.Group(); ant.position.set(0.008, 0.1665, 0.0205); ant.rotation.x = -1.0; scene.add(ant); ant.updateMatrixWorld(true);
  const at = (geo, col, y) => { const m = mk('vtx', craft, geo, col, [0, 0, 0]); ant.add(m); m.position.y = y; };
  at(cyl(0.0016, 0.05, 10), '#1b1d22', 0.025);
  at(new THREE.SphereGeometry(0.0075, 16, 10), '#c8312f', 0.054);
  ant.updateMatrixWorld(true); tmp.filter(t => t[0].parent === ant).forEach(t => scene.attach(t[0])); scene.remove(ant);
  // 依（零件, 父節點）合併；每個零件一個系統色材質
  craft.updateMatrixWorld(true); scene.updateMatrixWorld(true);
  for (const part of ['cam', 'gimbal', 'vtx']) {
    const k = part + ':main', mat = toon(SYSTEMS.fpv.color).clone(), meshes = [];
    for (const parent of [craft, roll, pitch]) {
      const list = tmp.filter(t => t[1] === part && t[2] === parent).map(t => t[0]); if (!list.length) continue;
      const m = mergeInto(list, parent, mat); m.userData.pk = k; m.userData.sysKey = 'fpv'; meshes.push(m);
    }
    partGroups[k] = { meshes, mats: [mat], color: SYSTEMS.fpv.color, merged: true };
    (bySystem.fpv ||= []).push(...meshes);
  }
  fpvCam = new THREE.PerspectiveCamera(72, 16 / 9, 0.004, 80);
  fpvCam.position.set(0, 0.001, -0.0215); fpvCam.layers.enable(1); pitch.add(fpvCam);
  // 只有無人機畫面看得到的地面與天空（主畫面維持白底網格）
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ color: '#dfe6dc' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = grid.position.y - 0.002; ground.layers.set(1); scene.add(ground);
  const g2 = new THREE.GridHelper(40, 40, 0xb7c2b3, 0xc5cec2); g2.position.y = grid.position.y - 0.001; g2.layers.set(1); scene.add(g2);
  FPV.ground = ground; FPV.grid2 = g2;
  gimbalTick();
}
// 雲台：機身姿態（YXZ）= Ry·Rx·Rz；相機要只剩偏航 → 滾轉臂 Rz(−z)、俯仰 Rx(−x)
function gimbalTick() {
  const { roll, pitch, tilt, lim } = gimbalRig; if (!roll) return false;
  const cl = v => Math.max(-lim, Math.min(lim, v));
  const rz = cl(-craft.rotation.z), rx = cl(-craft.rotation.x) + tilt;
  if (Math.abs(roll.rotation.z - rz) + Math.abs(pitch.rotation.x - rx) < 1e-5) return false;
  roll.rotation.z = rz; pitch.rotation.x = rx; return true;
}

// ---- 說明欄 ----
function renderPayload(part) {
  const P = PAY[part];
  info.innerHTML = headerX(part, P.title, P.code, [['about', '簡介']]) + `
  <div class="pages"><section class="page" data-page="about">
    <p>${P.role}</p>
    <table class="gloss">${P.rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>
    ${part === 'gimbal' ? `<div class="res"><div><span>機身俯仰／滾轉</span><b id="r-gbody">0° / 0°</b></div><div><span>雲台馬達反向轉</span><b id="r-gmot">0° / 0°</b></div></div><p class="small">解鎖起飛後推右搖桿，看相機保持水平、馬達反向轉（紅色記號）。</p>` : ''}
    <div class="res"><div><span>三件加裝合計</span><b id="r-pay"></b></div><div><span>懸停時間（未加裝 → 加裝）</span><b id="r-payt"></b></div></div>
    <p class="small">實測起飛重量 ${fmt(spec.mass)} g 不含這三件；本頁飛行模擬也以未加裝計算。</p>
    ${P.goto.map(([g, n]) => `<button type="button" class="topic-link" data-goto="${g}">深入原理 <b>${n}</b> →</button>`).join('')}
  </section></div>`;
  bindTabs(part);
  const t0 = hoverOps().tMin; spec.mass += PAY_G; const t1 = hoverOps().tMin; spec.mass -= PAY_G;
  setT('r-pay', `${PAY_G} g（估計值）`); setT('r-payt', `${fmt(t0, 1)} → ${fmt(t1, 1)} 分鐘（估計值）`);
}
window.PAYLOAD_RENDER = { cam: () => renderPayload('cam'), gimbal: () => renderPayload('gimbal'), vtx: () => renderPayload('vtx') };

// ---- 無人機畫面（子母畫面）＋ OSD ----
const FPV = { on: true, full: false, rt: null, quad: null, oc: null, bat: 100, t: 0, Itot: 0, itT: 0, ground: null };
window.FPV = FPV;
(() => {
  const st = document.createElement('style');
  st.textContent = `
  .fpv { position: absolute; bottom: 64px; right: 14px; z-index: 3; width: 320px; height: 180px; border: 1.5px solid #1c2a3a; border-radius: 8px; pointer-events: none; box-shadow: 0 6px 20px rgba(23,32,43,.18); }
  .fpv[hidden], .fpv-pill[hidden] { display: none; }
  .fpv .fh { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; gap: 4px; padding: 3px 4px 3px 8px; background: rgba(20,26,34,.55); color: #fff; font-size: .72rem; border-radius: 6px 6px 0 0; pointer-events: auto; }
  .fpv .fh b { margin-right: auto; font-weight: 600; }
  .fpv .fh button { background: rgba(255,255,255,.14); color: #fff; border: 0; border-radius: 4px; padding: 2px 7px; font-size: .72rem; cursor: pointer; }
  .fpv .fh button:hover { background: rgba(255,255,255,.3); }
  .fpv .osd { position: absolute; left: 8px; right: 8px; bottom: 6px; display: flex; justify-content: space-between; font: 600 .74rem/1.2 var(--font-mono, monospace); color: #fff; text-shadow: 0 0 3px #000, 0 0 2px #000; white-space: nowrap; gap: 6px; }
  .fpv .osd .low { color: #ff6b6b; }
  .fpv .cross { position: absolute; left: 50%; top: 50%; width: 22px; height: 22px; margin: -11px; }
  .fpv .cross::before, .fpv .cross::after { content: ""; position: absolute; background: rgba(255,255,255,.85); box-shadow: 0 0 2px #000; }
  .fpv .cross::before { left: 0; right: 0; top: 10px; height: 2px; } .fpv .cross::after { top: 0; bottom: 0; left: 10px; width: 2px; }
  .fpv.full { inset: 0; width: auto; height: auto; border: 0; border-radius: 0; box-shadow: none; }
  .fpv.full .fh { left: auto; right: 12px; top: 12px; border-radius: 6px; }
  .fpv.full .osd { left: 50%; right: auto; transform: translateX(-50%); top: 52px; bottom: auto; gap: 28px; font-size: .95rem; }
  .fpv-pill { position: absolute; bottom: 64px; right: 14px; z-index: 3; }
  .stage:has(.fpv.full:not([hidden])) :is(.stage-title, .legend, .tip) { visibility: hidden; }
  @media (max-width: 860px) {
    .fpv { width: 176px; height: 99px; bottom: 172px; right: 8px; }
    .hero.open .fpv, .hero.open .fpv-pill { display: none; }
    .fpv .fh { font-size: .64rem; padding: 2px 3px 2px 6px; } .fpv .fh button { padding: 1px 5px; font-size: .64rem; }
    .fpv .osd { font-size: .56rem; left: 5px; right: 5px; bottom: 3px; } .fpv .cross { transform: scale(.7); }
    .fpv.full .osd { top: 46px; font-size: .8rem; gap: 14px; }
    .fpv-pill { bottom: 172px; right: 8px; }
  }`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'fpv'; el.id = 'fpv'; el.hidden = true; el.setAttribute('aria-label', '無人機畫面（雲台相機）');
  el.innerHTML = `<div class="fh"><b>無人機畫面</b><button type="button" data-a="full" aria-pressed="false">全畫面</button><button type="button" data-a="off" aria-label="關閉無人機畫面">×</button></div><i class="cross"></i>
    <div class="osd"><span id="osd-alt">ALT 0.0m</span><span id="osd-spd">SPD 0.0m/s</span><span id="osd-bat">BAT 100%</span></div>`;
  const pill = document.createElement('button'); pill.type = 'button'; pill.className = 'tool-btn fpv-pill'; pill.textContent = '無人機畫面'; pill.hidden = true;
  stage.appendChild(el); stage.appendChild(pill);
  FPV.el = el; FPV.pill = pill;
  el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'off') { FPV.on = false; FPV.full = false; } else FPV.full = !FPV.full; FPV.sync(); markDirty(); });
  pill.addEventListener('click', () => { FPV.on = true; FPV.sync(); markDirty(); });
  document.addEventListener('click', e => { if (e.target.closest('#rc-reset')) { FPV.bat = 100; FPV.t = 0; } });
})();
FPV.active = () => !!fpvCam && (sim.armed || sim.alt > 0.001) && document.body.dataset.view === 'drone';
FPV.sync = () => {
  const act = FPV.active(), show = act && FPV.on;
  FPV.el.hidden = !show; FPV.pill.hidden = !act || FPV.on;
  FPV.el.classList.toggle('full', show && FPV.full);
  const b = FPV.el.querySelector('[data-a="full"]'); b.textContent = FPV.full ? '縮小' : '全畫面'; b.setAttribute('aria-pressed', FPV.full);
  if (!show) FPV.wasShown = false;
};
// 每圈都跑：雲台跟隨、電量、OSD
FPV.frame = dt => {
  if (gimbalTick()) markDirty();
  if (!fpvCam) return;
  const act = FPV.active();
  if (act !== FPV.lastAct) { FPV.lastAct = act; FPV.sync(); markDirty(); }
  if (sim.armed) {
    if ((FPV.itT -= dt) <= 0) { FPV.itT = 1; try { FPV.Itot = hoverOps().Itot; } catch (e) { FPV.Itot = 15; } }
    const uh = (sim.perf && sim.perf.uh) || 0.5, ids = Object.keys(sim.u), avg = ids.reduce((a, k) => a + sim.u[k], 0) / ids.length;
    const I = FPV.Itot * Math.max(0.08, Math.min(3, (avg / uh) ** 3));
    FPV.bat = Math.max(0, FPV.bat - I * dt / (spec.mah / 1000 * 3600) * 100); FPV.t += dt;
  }
  if (selected === 'gimbal:main') { const d = v => Math.round(v * 180 / Math.PI) + '°';
    setT('r-gbody', `${d(-craft.rotation.x)} / ${d(-craft.rotation.z)}`); setT('r-gmot', `${d(gimbalRig.pitch.rotation.x - gimbalRig.tilt)} / ${d(gimbalRig.roll.rotation.z)}`); }
  if (FPV.el.hidden) return;
  if ((FPV.osdN = ((FPV.osdN || 0) + 1) % 6) !== 0) return;
  const s = (id, t, low) => { const e = document.getElementById(id); if (e.textContent !== t) e.textContent = t; if (low !== undefined) e.classList.toggle('low', low); };
  s('osd-alt', `ALT ${sim.alt.toFixed(1)}m`); s('osd-spd', `SPD ${Math.hypot(sim.vx, sim.vzH, sim.vz).toFixed(1)}m/s`); s('osd-bat', `BAT ${Math.round(FPV.bat)}%`, FPV.bat < 25);
};
// 回傳 true = 這一格已經畫好（主迴圈就不再畫）
// 直式螢幕保持水平視角（約 107°），垂直視角最多 110°
const fpvAspect = asp => { fpvCam.aspect = asp; fpvCam.fov = Math.min(110, 2 * Math.atan(Math.tan(36 * Math.PI / 180) * Math.max(1, (16 / 9) / asp)) * 180 / Math.PI); fpvCam.updateProjectionMatrix(); };
FPV.render = () => {
  if (!fpvCam || FPV.el.hidden) return false;
  const dark = document.documentElement.dataset.mode === 'dark';
  const sky = dark ? 0x1f2a36 : 0xd7e8f6, base = dark ? 0x161b22 : 0xffffff;
  FPV.ground.material.color.set(dark ? '#262e27' : '#d9e2d5');
  const res = outlineMat.uniforms.res.value, rw = res.x, rh = res.y;
  if (FPV.full) {
    fpvAspect(rw / rh);
    renderer.setClearColor(sky, 1); renderer.render(scene, fpvCam); renderer.setClearColor(base, 1);
    return true;
  }
  renderer.render(scene, camera);
  // 子母畫面：先畫到低解析度 render target（桌機約 320×180、手機約 176×99），再貼到角落
  const cr = canvas.getBoundingClientRect(), er = FPV.el.getBoundingClientRect();
  const x = er.left - cr.left, y = er.top - cr.top, w = er.width, h = er.height;
  const tw = Math.max(64, Math.round(w)), th = Math.max(36, Math.round(h));   // 1 CSS px = 1 texel（不乘裝置像素比）
  if (!FPV.rt) {
    FPV.rt = new THREE.WebGLRenderTarget(tw, th, { samples: 0 });
    FPV.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: FPV.rt.texture, depthTest: false, depthWrite: false }));
    FPV.quadScene = new THREE.Scene(); FPV.quadScene.add(FPV.quad); FPV.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  } else if (FPV.rt.width !== tw || FPV.rt.height !== th) FPV.rt.setSize(tw, th);
  fpvAspect(w / h);
  res.set(tw, th);
  renderer.setRenderTarget(FPV.rt); renderer.setClearColor(sky, 1); renderer.clear(); renderer.render(scene, fpvCam);
  renderer.setRenderTarget(null); renderer.setClearColor(base, 1); res.set(rw, rh);
  const H = cr.height, ac = renderer.autoClear; renderer.autoClear = false;
  renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h); renderer.setScissorTest(true);
  renderer.render(FPV.quadScene, FPV.oc);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, cr.width, cr.height); renderer.autoClear = ac;
  return true;
};
