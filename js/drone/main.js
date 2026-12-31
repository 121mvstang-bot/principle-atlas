// 原理圖鑑｜無人機頁：重設視角、設定、主迴圈
'use strict';
// ---- 轉動 ----
document.getElementById('btn-reset').addEventListener('click', () => {
  // 12/10：重設 = 回到整台機器：先取消系統篩選（只顯示某系統時也一併恢復全部零件），再回預設視角
  if (typeof isolated !== 'undefined' && isolated) isolate(null);
  if (!homePos) return; camera.position.copy(homePos); controls.target.copy(homeTarget); controls.update();
});

// ---- 設定 ----
const settingsEl = document.getElementById('settings'), btnSet = document.getElementById('btn-settings');
const closeSettings = () => { if (!settingsEl.hidden) { settingsEl.hidden = true; btnSet.setAttribute('aria-expanded', 'false'); } };
btnSet.addEventListener('click', () => { const open = settingsEl.hidden; settingsEl.hidden = !open; btnSet.setAttribute('aria-expanded', open); });
document.getElementById('settings-close')?.addEventListener('click', closeSettings);
document.addEventListener('pointerdown', e => {
  if (!settingsEl.hidden && !settingsEl.contains(e.target) && !btnSet.contains(e.target)) closeSettings();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !settingsEl.hidden) { e.preventDefault(); closeSettings(); setTimeout(() => btnSet.focus(), 0); }
});

const store = { get(k, d) { try { const v = localStorage.getItem('lmal.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
                set(k, v) { try { localStorage.setItem('lmal.' + k, JSON.stringify(v)); } catch {} } };
function setMode(mode) {
  markDirty();
  document.documentElement.dataset.mode = mode;
  renderer.setClearColor(mode === 'dark' ? 0x161b22 : 0xffffff, 1);
  gridColors(mode === 'dark');
  document.getElementById('mode-light').setAttribute('aria-pressed', mode === 'light');
  document.getElementById('mode-dark').setAttribute('aria-pressed', mode === 'dark');
  store.set('mode', mode);
  if (!document.getElementById('panel').hidden) { updateProp(); if (selected) refreshPart(); }   // 畫好的圖換成新底色的字色
}
window.setMode = setMode;
document.getElementById('mode-light').addEventListener('click', () => setMode('light'));
document.getElementById('mode-dark').addEventListener('click', () => setMode('dark'));
const ol = document.getElementById('ol'), olVal = document.getElementById('ol-val');
function setOutline(v) {
  markDirty();
  v = +v; outlineMat.uniforms.px.value = v; ol.value = v; olVal.textContent = v.toFixed(1) + ' px';
  scene.traverse(o => { if (o.material === outlineMat) o.visible = v > 0; });
  store.set('outline', v);
}
ol.addEventListener('input', () => setOutline(ol.value));
const optRotate = document.getElementById('opt-rotate');
optRotate.addEventListener('change', () => { controls.autoRotate = optRotate.checked && !reduceMotion; store.set('rotate', optRotate.checked); });
setMode(store.get('mode', 'light'));
optRotate.checked = store.get('rotate', true); controls.autoRotate = optRotate.checked && !reduceMotion;

const applyStoredOutline = () => setOutline(store.get('outline', 0.9));
applyStoredOutline();

const clock = new THREE.Clock();
controls.addEventListener('change', markDirty);
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.view === 'drone') markDirty(); });
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || document.body.dataset.view !== 'drone') { dirty = true; return; }
  if (pendingMove) { handleMove(pendingMove); pendingMove = null; }
  const flying = sim.armed || sim.alt > 0 || Math.abs(sim.r) > 1e-3 || Math.hypot(sim.vx, sim.vzH) > 1e-3;
  if (flying || keys.size || stick.thr || stick.yaw || stick.pit || stick.rol) { simStep(dt); markDirty(); }
  else if ((rcFrame = (rcFrame + 1) % 15) === 0) renderRC();
  partTick(dt);
  moveTick(dt);
  for (const [id, p] of Object.entries(props)) {
    const sign = MOTORS[id].dir === 'ccw' ? 1 : -1; // three.js Y 軸朝上，正角度 = 從上看逆時針
    let w = 0;
    if (sim.armed) w = (reduceMotion ? 6 : 60) * sim.u[id];
    else if (moveDemo) w = (reduceMotion ? 6 : 60) * moveU(id);
    else if (window.DHAND && DHAND.spin(id) !== null) w = DHAND.spin(id);
    else if (p.burst > 0) { w = 10 * p.burst; p.burst -= dt; markDirty(); }
    p.pivot.rotation.y += sign * w * dt;
  }
  if (window.DEXP) DEXP.tick(dt);   // 說明欄 v3：即時句、打勾、零件發光
  if (window.DHAND) DHAND.tick(dt);   // 說明欄打開時，整機跟著這一分頁的設定動（js/drone/hand.js）
  // 鏡頭跟著飛機
  if (craftBase.lengthSq()) {
    // 鏡頭慢一點跟上，配合地面網格看得出起飛與移動
    const want = new THREE.Vector3(craft.position.x, craftBase.y + sim.alt, craft.position.z);
    const d = want.sub(controls.target).multiplyScalar(Math.min(1, dt * 7));
    d.x += sim.vx * dt * 0.9; d.z += sim.vzH * dt * 0.9; d.y += sim.vz * dt * 0.9;
    if (d.lengthSq() > 1e-10) { controls.target.add(d); camera.position.add(d); markDirty(); }
  }
  controls.update();
  if (window.FPV) FPV.frame(dt);   // 無人機畫面 OSD（js/drone/fpv.js）
  if (dirty || controls.autoRotate) { if (!(window.FPV && FPV.render())) renderer.render(scene, camera); dirty = false; }
});
