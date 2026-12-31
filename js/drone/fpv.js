// 原理圖鑑｜無人機頁：11 影像與圖傳（FPV 相機、圖傳 VTX）＋飛行時的「無人機畫面」子母畫面與 OSD
// 相機固定在機頭兩片側板之間，仰角可以調；重量、規格皆為估計值，已算進起飛重量（js/drone/panels/frame-pm.js 的 BOM_W）。
'use strict';
SYSTEMS.fpv = { name: '影像與圖傳', color: '#1a9fa6' };
Object.assign(PART_NUM, { cam: '11.1', vtx: '11.2' });
Object.assign(PART_NAME, { cam: 'FPV 相機', vtx: '圖傳（VTX）' });
GROUPS.push({ n: 'fpv', num: '11', name: '影像與圖傳', sys: ['fpv'], parts: [['cam:main', 'FPV 相機', null, '11.1'], ['vtx:main', '圖傳', null, '11.2'], ['#camera', '相機原理', null, '11'], ['#vtx', '圖傳原理', null, '11']] });

const PAY = {
  cam: { title: 'FPV 相機', code: '19 × 19 mm · 類比 CVBS',
    rows: [['感光元件', '1/3″ CMOS（估計值）'], ['視角 FOV', '水平約 105°（估計值）'], ['輸出', '類比 CVBS，延遲約 20 ms（估計值）'], ['供電', '5 V，約 0.6 W（估計值）'], ['重量', '9 g（估計值）']],
    goto: [['camera:4', '相機原理']] },
  vtx: { mw: 200, title: '圖傳', code: '5.8 GHz 類比 · 25–600 mW',
    rows: [['頻段', '5.8 GHz，48 頻道（估計值）'], ['功率', '25／200／400／600 mW 可切換（估計值）'], ['輸入電壓', '7–26 V，可直上 6S（估計值）'], ['天線', '右旋圓極化（RHCP），約 2 dBi（估計值）'], ['位置', '吊在上板後段底下，天線從後座斜伸出去'], ['重量', '17 g（含天線，估計值）']],
    goto: [['vtx:0', '圖傳原理']] },
};
window.PAYLOAD_TIP = { cam: ['水平約 105°（估計值）', '固定在機頭，畫面即時送給圖傳。仰角可以調。'], vtx: ['5.8 GHz · 25–600 mW（估計值）', '把相機畫面無線傳回地面。'] };

// ---- 相機：仰角轉軸（模型裡的 FPV_CAM 節點，原點在兩側螺絲的連線上） ----
const camRig = { pivot: null, tilt: 25 };   // 度；往上為正
let fpvCam = null;
function setCamTilt(d) { camRig.tilt = d; if (camRig.pivot) camRig.pivot.rotation.x = d * Math.PI / 180; markDirty(); }
function bindFpvCam(model) { camRig.pivot = model.getObjectByName('FPV_CAM'); craft.attach(camRig.pivot); }
function buildFpv() {
  fpvCam = new THREE.PerspectiveCamera(72, 16 / 9, 0.004, 80);
  fpvCam.position.set(0, 0, -0.0215); fpvCam.layers.enable(1); camRig.pivot.add(fpvCam);   // 鏡頭最前面
  setCamTilt(camRig.tilt);
  // 只有無人機畫面看得到的地面與天空（主畫面維持白底網格）
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ color: '#dfe6dc' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = grid.position.y - 0.002; ground.layers.set(1); scene.add(ground);
  const g2 = new THREE.GridHelper(40, 40, 0xb7c2b3, 0xc5cec2); g2.position.y = grid.position.y - 0.001; g2.layers.set(1); scene.add(g2);
  FPV.ground = ground; FPV.grid2 = g2;
}

// ---- 說明欄 ----
function renderPayload(part) {
  const P = PAY[part];
  info.innerHTML = headerX(part, P.title, P.code, [['about', '簡介']]) + `
  <div class="pages"><section class="page" data-page="about">
    ${part === 'cam' ? ctl('s-tilt', '相機仰角', 0, 45, 1) : `<div class="seg seg4b" role="group" aria-label="發射功率" id="vtxP">${[25, 200, 400, 600].map(m => `<button type="button" data-mw="${m}">${m} mW</button>`).join('')}</div>`}
    <table class="gloss">${P.rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>
    ${P.goto.map(([g, n]) => `<button type="button" class="topic-link" data-goto="${g}">深入原理 <b>${n}</b> →</button>`).join('')}
  </section></div>`;
  bindTabs(part);
  const pw = $i('vtxP'); if (pw) { const show = () => pw.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.mw === P.mw)); show(); pw.addEventListener('click', e => { const b = e.target.closest('[data-mw]'); if (b) { P.mw = +b.dataset.mw; show(); markDirty(); } }); }
  const el = $i('s-tilt'); if (!el) return;
  if (!sim.armed && sim.alt < 0.001 && homeTarget) { controls.autoRotate = false; camera.position.copy(controls.target).add(new THREE.Vector3(-0.26, 0.07, -0.36)); controls.update(); markDirty(); }   // 從前面看，拉仰角才看得到相機轉
  const show = () => { $i('o-s-tilt').textContent = camRig.tilt + '°'; };
  el.value = camRig.tilt; show(); el.addEventListener('input', () => { setCamTilt(+el.value); show(); });
}
window.PAYLOAD_RENDER = { cam: () => renderPayload('cam'), vtx: () => renderPayload('vtx') };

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
  const el = document.createElement('div'); el.className = 'fpv'; el.id = 'fpv'; el.hidden = true; el.setAttribute('aria-label', '無人機畫面（FPV 相機）');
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
// 每圈都跑：電量、OSD
FPV.frame = dt => {
  if (!fpvCam) return;
  const act = FPV.active();
  if (act !== FPV.lastAct) { FPV.lastAct = act; FPV.sync(); markDirty(); }
  if (sim.armed) {
    if ((FPV.itT -= dt) <= 0) { FPV.itT = 1; try { FPV.Itot = hoverOps().Itot; } catch (e) { FPV.Itot = 15; } }
    const uh = (sim.perf && sim.perf.uh) || 0.5, ids = Object.keys(sim.u), avg = ids.reduce((a, k) => a + sim.u[k], 0) / ids.length;
    const I = FPV.Itot * Math.max(0.08, Math.min(3, (avg / uh) ** 3));
    FPV.bat = Math.max(0, FPV.bat - I * dt / (spec.mah / 1000 * 3600) * 100); FPV.t += dt;
  }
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
