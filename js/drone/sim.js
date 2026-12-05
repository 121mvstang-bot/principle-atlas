// 原理圖鑑｜無人機頁：飛行模擬與遙控器
'use strict';
// ---- 飛行模擬（偏航為主）＋遙控器 ----
const craft = new THREE.Group(); craft.rotation.order = 'YXZ'; scene.add(craft);
let craftBase = new THREE.Vector3();
const sim = { armed: false, alt: 0, vz: 0, x: 0, z: 0, vx: 0, vzH: 0, psi: 0, r: 0, th: 0, ph: 0, u: { M1: 0, M2: 0, M3: 0, M4: 0 } };
const stick = { thr: 0, yaw: 0, pit: 0, rol: 0 };
const eff = { thr: 0, yaw: 0, pit: 0, rol: 0 };
let poseDemo = null;   // { phi, theta, psi }（弧度）
function showPose() {   // 上鎖時直接擺出示範姿態；取消時回到模擬狀態
  if (sim.armed) return;
  if (poseDemo) { craft.rotation.set(poseDemo.theta, -poseDemo.psi, -poseDemo.phi); craft.position.y = craftBase.y + sim.alt + 0.07; }
  else { craft.rotation.set(0, -sim.psi, 0); craft.position.y = craftBase.y + sim.alt; }
  markDirty();
}   // 搖桿＋鍵盤的實際輸入
const keys = new Set();
// 搖桿模式：美國手（Mode 2）左手油門；日本手（Mode 1）右手油門
const RC_MODES = { mode2: { L: ['yaw', 'thr'], R: ['rol', 'pit'], name: '美國手' }, mode1: { L: ['yaw', 'pit'], R: ['rol', 'thr'], name: '日本手' } };
let rcMode = 'mode2'; try { if (RC_MODES[localStorage.getItem('rc.mode')]) rcMode = localStorage.getItem('rc.mode'); } catch (e) {}
const AX_NAME = { thr: '油門', yaw: '偏航', pit: '俯仰', rol: '滾轉' };
const UH = 0.5, KQ = 6, CR = 1.2, KR = 0.05, YMAX = 0.15;
const stdSign = id => MOTORS[id].std === 'ccw' ? 1 : -1;
const actSign = id => MOTORS[id].dir === 'ccw' ? 1 : -1;
function dirDiag() {
  const ids = Object.keys(MOTORS);
  const sd = ids.reduce((a, id) => a + actSign(id), 0);
  const sdy = ids.reduce((a, id) => a + actSign(id) * stdSign(id), 0);
  const ncw = ids.filter(id => MOTORS[id].dir === 'cw').length;
  if (sd === 0 && sdy === 4) return { ok: true, txt: '' };
  if (sd !== 0) return { ok: false, txt: `${ncw} 順 ${4 - ncw} 逆，反扭矩不平衡` };
  if (sdy === 0) return { ok: false, txt: '同向槳不在對角，偏航失控' };
  return { ok: false, txt: '四顆全反，偏航發散' };
}
function simStep(dt) {
  const g = 9.81;
  const perf = propPerf(); sim.perf = perf;
  // 鍵盤
  const k = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0), M = RC_MODES[rcMode];
  // WASD = 左搖桿、方向鍵 = 右搖桿；實際控制哪個軸由模式決定
  const add = { thr: 0, yaw: 0, pit: 0, rol: 0 };
  add[M.L[0]] += k('d', 'a'); add[M.L[1]] += k('w', 's'); add[M.R[0]] += k('arrowright', 'arrowleft'); add[M.R[1]] += k('arrowup', 'arrowdown');
  for (const a of ['thr', 'yaw', 'pit', 'rol']) eff[a] = Math.max(-1, Math.min(1, stick[a] + add[a]));
  const { thr, yaw, pit, rol } = eff;
  const ids = Object.keys(MOTORS);
  if (!sim.armed) { ids.forEach(id => sim.u[id] = 0); }
  else {
    // 姿態：一階跟隨搖桿（最大 25°）
    const tc = 0.12, A = 25 * Math.PI / 180;
    sim.th += (pit * A - sim.th) * Math.min(1, dt / tc);
    sim.ph += (rol * A - sim.ph) * Math.min(1, dt / tc);
    // 高度：搖桿 = 爬升率
    const vzc = thr * 1.5;
    const aCmd = 3 * (vzc - sim.vz);
    const F = Math.max(0, (1 + aCmd / g) / (Math.cos(sim.th) * Math.cos(sim.ph)));
    let u0 = Math.min(0.95, perf.uh * Math.sqrt(F));
    if (sim.alt <= 0.001 && thr <= 0) u0 = 0.12;  // 地面怠速
    // 偏航控制：照 PX4 標準轉向假設來混控
    const Y = Math.max(-YMAX, Math.min(YMAX, KR * (yaw * 2 - sim.r)));
    ids.forEach(id => sim.u[id] = Math.max(0, Math.min(1, u0 + stdSign(id) * Y)));
  }
  // 動力學
  let lift = 0, tau = 0;
  ids.forEach(id => { const q = (sim.u[id] / perf.uh) ** 2; lift += q / 4; tau += actSign(id) * KQ * perf.qt * q; });
  if (sim.armed) tau += (Math.random() - 0.5) * 1.2;            // 小擾動
  const onGround = sim.alt <= 0.001;
  const fr = onGround ? Math.max(0, 1 - lift) * 15 : 0;          // 地面摩擦
  sim.r += (tau - CR * sim.r - fr * sim.r) * dt;
  sim.r = Math.max(-30, Math.min(30, sim.r));
  sim.psi += sim.r * dt;
  const az = g * (lift * Math.cos(sim.th) * Math.cos(sim.ph) - 1);
  sim.vz += az * dt; sim.alt += sim.vz * dt;
  if (sim.alt < 0) { sim.alt = 0; sim.vz = Math.max(0, sim.vz); }
  if (sim.alt > 2) { sim.alt = 2; sim.vz = Math.min(0, sim.vz); }
  if (!onGround || sim.alt > 0.001) {
    const fwd = [Math.sin(sim.psi), -Math.cos(sim.psi)], rgt = [Math.cos(sim.psi), Math.sin(sim.psi)];
    const af = g * Math.tan(sim.th) * lift, ar = g * Math.tan(sim.ph) * lift;
    sim.vx += (af * fwd[0] + ar * rgt[0] - 1.6 * sim.vx) * dt;
    sim.vzH += (af * fwd[1] + ar * rgt[1] - 1.6 * sim.vzH) * dt;
  } else { sim.vx *= 0.8; sim.vzH *= 0.8; }
  sim.x += sim.vx * dt; sim.z += sim.vzH * dt;
  const rr = Math.hypot(sim.x, sim.z); if (rr > 3) { sim.x *= 3 / rr; sim.z *= 3 / rr; sim.vx *= 0.5; sim.vzH *= 0.5; }
  craft.position.set(craftBase.x + sim.x, craftBase.y + sim.alt, craftBase.z + sim.z);
  const tilt = sim.alt > 0.001 ? 1 : 0;
  craft.rotation.set(-sim.th * tilt, -sim.psi, -sim.ph * tilt);
  // 簡介（1）姿態示範：上鎖時由滑桿直接擺姿勢（旋轉順序 YXZ = 先偏航、再俯仰、最後滾轉）
  if (poseDemo && !sim.armed) { craft.rotation.set(poseDemo.theta, -poseDemo.psi, -poseDemo.phi); craft.position.y = craftBase.y + 0.18; }
  if ((rcFrame = (rcFrame + 1) % 4) === 0) renderRC();
}
let rcFrame = 0;
// 遙控器 UI
function rcHTML() {
  return `<div class="rc-head"><b>遙控器</b><button type="button" class="rc-help" id="rc-help" aria-label="遙控器操作說明" aria-expanded="false">!</button><span class="chip" id="rc-state">已上鎖</span>
      <button type="button" class="tool-btn" id="rc-arm">解鎖</button><button type="button" class="tool-btn" id="rc-reset">重置</button></div>
    <div class="rc-body">
      <div class="pad" data-side="L"><i></i><span></span></div>
      <div class="bars" id="rc-bars"></div>
      <div class="pad" data-side="R"><i></i><span></span></div>
    </div>
    <div class="rc-mode"><span>搖桿模式</span><div class="seg" id="rc-mode" role="group">${Object.entries(RC_MODES).map(([k, m]) => `<button type="button" data-v="${k}">${m.name}</button>`).join('')}</div></div>
    <div class="rc-pop" id="rc-pop" hidden>
      <b>操作</b>
      <table><tr><td>拖曳搖桿</td><td>放開自動回中</td></tr><tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>左搖桿</td></tr><tr><td><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></td><td>右搖桿</td></tr></table>
      <b>搖桿模式</b>
      <table><tr><td>美國手</td><td>左：油門／偏航　右：俯仰／滾轉</td></tr><tr><td>日本手</td><td>左：俯仰／偏航　右：油門／滾轉</td></tr></table>
      <p>油門往上 = 爬升、回中 = 定高。先按「解鎖」才會起飛。</p>
    </div>
    <div class="rc-diag" id="rc-diag"></div>`;
}
function bindRC() {
  const rc = document.getElementById('rc'); rc.innerHTML = rcHTML();
  rc.querySelector('#rc-arm').addEventListener('click', () => { sim.armed = !sim.armed; if (sim.armed) controls.autoRotate = false; });
  rc.querySelector('#rc-reset').addEventListener('click', () => {
    Object.assign(sim, { armed: false, alt: 0, vz: 0, x: 0, z: 0, vx: 0, vzH: 0, psi: 0, r: 0, th: 0, ph: 0 });
    for (const k of Object.keys(sim.u)) sim.u[k] = 0;
    Object.assign(stick, { thr: 0, yaw: 0, pit: 0, rol: 0 }); Object.assign(eff, stick); keys.clear();
    rc.querySelectorAll('.pad i').forEach(k => { k.style.transform = ''; });
    craft.position.copy(craftBase); craft.rotation.set(0, 0, 0);
    if (homePos) { camera.position.copy(homePos); controls.target.copy(homeTarget); controls.update(); }
    renderRC(); markDirty();
  });
  const applyMode = () => { const M = RC_MODES[rcMode];
    rc.querySelectorAll('.pad').forEach(pad => { const [x, y] = M[pad.dataset.side]; pad.dataset.x = x; pad.dataset.y = y;
      pad.querySelector('span').textContent = `${AX_NAME[y]} / ${AX_NAME[x]}`; pad.setAttribute('aria-label', `${pad.dataset.side === 'L' ? '左' : '右'}搖桿：${AX_NAME[y]}與${AX_NAME[x]}`); });
    rc.querySelectorAll('#rc-mode [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === rcMode));
    Object.assign(stick, { thr: 0, yaw: 0, pit: 0, rol: 0 }); };
  applyMode(); setTimeout(renderRC, 0);
  rc.querySelector('#rc-mode').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; rcMode = b.dataset.v; try { localStorage.setItem('rc.mode', rcMode); } catch (er) {} applyMode(); renderRC(); });
  const help = rc.querySelector('#rc-help'), pop = rc.querySelector('#rc-pop');
  help.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; help.setAttribute('aria-expanded', !pop.hidden); });
  document.addEventListener('click', e => { if (!pop.hidden && !e.target.closest('#rc-pop')) { pop.hidden = true; help.setAttribute('aria-expanded', false); } });
  rc.querySelectorAll('.pad').forEach(pad => {
    const knob = pad.querySelector('i'); let id = null;
    const set = (cx, cy) => { stick[pad.dataset.x] = cx; stick[pad.dataset.y] = cy; knob.style.transform = `translate(${cx * 34}px, ${-cy * 34}px)`; };
    const move = e => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = -((e.clientY - r.top) / r.height * 2 - 1);
      const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } set(x, y); };
    pad.addEventListener('pointerdown', e => { id = e.pointerId; pad.setPointerCapture(id); move(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const up = e => { if (e.pointerId !== id) return; id = null; set(0, 0); };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  });
}
function renderRC() {
  const st = document.getElementById('rc-state'); if (!st) return;
  if (selected === 'intro:main' && typeof updateIntro === 'function') updateIntro();
  const deg = Math.abs(sim.r) * 180 / Math.PI;
  let s, cls = '';
  if (!sim.armed) s = '已上鎖';
  else if (deg > 120) { s = `自轉 ${Math.round(deg)}°/s`; cls = 'bad'; }
  else if (sim.perf && sim.perf.uh > 0.95 && sim.alt < 0.05) { s = '推不起來'; cls = 'bad'; }
  else if (sim.alt > 0.05) s = '飛行中';
  else s = '地面怠速';
  if (st.textContent !== s) st.textContent = s; if (st.className !== 'chip ' + cls) st.className = 'chip ' + cls;
  document.querySelectorAll('#rc .pad').forEach(pad => { const x = eff[pad.dataset.x] || 0, y = eff[pad.dataset.y] || 0, t = `translate(${x * 34}px, ${-y * 34}px)`;
    const kn = pad.querySelector('i'); if (kn.style.transform !== t) kn.style.transform = t; });
  const arm = document.getElementById('rc-arm'), at = sim.armed ? '上鎖' : '解鎖'; if (arm.textContent !== at) arm.textContent = at;
  const bars = document.getElementById('rc-bars');
  if (!bars.firstChild) bars.innerHTML = ['M3', 'M1', 'M2', 'M4'].map(id => `<div title="${id}"><em data-m="${id}"></em><small>${id}</small></div>`).join('');
  bars.querySelectorAll('em').forEach(e => { const v = Math.round(sim.u[e.dataset.m] * 100) + '%'; if (e.style.height !== v) e.style.height = v; });
  let d = dirDiag(); const dg = document.getElementById('rc-diag');
  const pf = sim.perf || propPerf();
  if (pf.uh > 0.95) d = { ok: false, txt: `滿油門 ${fmt(pf.TmaxG * 4)} g < 全機 ${fmt(spec.mass)} g` };
  else if (pf.uh > 0.8 && d.ok) d = { ok: false, txt: `懸停油門 ${Math.round(pf.uh * 100)}%` };
  if (dg.textContent !== d.txt) dg.textContent = d.txt; dg.className = 'rc-diag ' + (d.ok ? '' : 'bad'); dg.hidden = d.ok;
}
let hoverPanel = false;
document.getElementById('panel')?.addEventListener('pointerenter', () => { hoverPanel = true; });
document.getElementById('panel')?.addEventListener('pointerleave', () => { hoverPanel = false; });
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select, .settings')) return;
  const k = e.key.toLowerCase();
  // 滑鼠在說明欄上或焦點在說明欄裡：上下鍵留給捲動
  if ((k === 'arrowup' || k === 'arrowdown') && (hoverPanel || document.activeElement?.closest('#panel'))) return;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && document.getElementById('rc-state') && document.body.dataset.view === 'drone') { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

