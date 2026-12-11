// 原理圖鑑｜無人機頁：滑過與點擊、提示小卡
'use strict';
// ---- 點擊與滑過 ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let selected = null, hovered = null, downAt = null;
function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const all = Object.values(props).flatMap(p => p.meshes).concat(Object.values(partGroups).flatMap(g => g.meshes)).filter(m => m.visible && m.parent && m.parent.visible !== false);
  const hit = ray.intersectObjects(all, false)[0];
  return hit ? hit.object.userData.pk : null;
}
function paint() {
  markDirty();
  for (const [id, p] of Object.entries(props)) {
    const k = 'prop:' + id, c = k === selected ? PROP_SEL : k === hovered ? PROP_HOVER : look === 'real' ? REAL_PROP : SYSTEMS.prop.color;
    p.mats.forEach(m => m.color.set(c));
  }
  for (const [k, g] of Object.entries(partGroups)) {
    const hot = k === selected || k === hovered, c = k === selected ? PROP_SEL : k === hovered ? lighten(g.color) : g.color;
    g.mats.forEach(m => m.color.set(c));
    if (look === 'real') g.meshes.forEach(m => { if (m.userData.realMats) m.material = hot ? m.userData.sysMat : m.userData.realMats; });
  }
}
// ---- 小視窗（滑過或點一下螺旋槳時出現）----
const tip = document.getElementById('tip');
let tipFor = null, tipPinned = false, hideTimer = null;
function showTip(id, ev) {
  clearTimeout(hideTimer);
  if (tipFor !== id) {
    const part = partOfKey(id), mid = idOfKey(id), m = MOTORS[mid] || { pos: '', dir: 'ccw' };
    const TIP = {
      prop: ['<span class="dir ' + m.dir + '">' + (m.dir === 'ccw' ? '↺ CCW' : '↻ CW') + '</span>', '把馬達的轉動變成往上的推力。四片槳兩兩反轉，抵消反扭矩。'],
      motor: [`${String(motorSpec.d).padStart(2, '0')}${String(Math.round(motorSpec.h)).padStart(2, '0')} · ${motorSpec.kv} KV`, '無刷外轉子馬達。線圈輪流通電，磁鐵外殼跟著轉。'],
      esc: [`${escSpec.A} A`, '把飛控的油門訊號變成三相電流，驅動無刷馬達。'],
      battery: [`${spec.cells}S · ${fmt(spec.mah)} mAh`, '21700 鋰離子電池組，供電給全機。'],
      fc: ['Pixhawk 6C Mini', '讀感測器、算姿態、決定每顆馬達的油門。'],
      gps: ['Pixhawk M10 · u-blox M10', '衛星定位，模組裡還有磁力計 IST8310。'],
      rx: ['R9DS · 900 MHz · 16CH', '收遙控器的訊號，轉成 SBUS 給飛控。'],
      telem: ['SiK V3 · 100 mW', '把飛行資料用 MAVLink 傳回地面站。'],
      frame: ['MARK4 8″ · 367 mm', '碳纖維機架，決定能裝多大的槳。'],
      pm: ['PM06 V2 · 120 A', '把電池分給四顆電變，並量電壓電流給飛控。'],
    }[part] || (window.PAYLOAD_TIP && PAYLOAD_TIP[part]) || ['', ''];
    tip.innerHTML = `
      <h4><span class="tn">${PART_NUM[part]}</span>${PART_NAME[part]}</h4>
      <div class="meta">${MOTORS[mid] ? mid + ' · ' + m.pos + ' · ' : ''}${TIP[0]}</div>
      <p>${TIP[1]}</p>
      <div class="tip-hint">點一下開啟說明</div>`;
    const r = stage.getBoundingClientRect();
    let x = ev.clientX - r.left + 16, y = ev.clientY - r.top + 12;
    x = Math.min(x, r.width - 266); y = Math.min(y, r.height - 190);
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
    tipFor = id;
  }
  tip.hidden = false;
}
function hideTip() { tip.hidden = true; tipFor = null; tipPinned = false; }
function scheduleHide() { if (tipPinned) return; clearTimeout(hideTimer); hideTimer = setTimeout(hideTip, 450); }
tip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
tip.addEventListener('pointerleave', scheduleHide);

canvas.addEventListener('pointerdown', e => { hideTip(); downAt = [e.clientX, e.clientY]; controls.autoRotate = false; canvas.classList.add('dragging'); });
canvas.addEventListener('pointerup', e => {
  canvas.classList.remove('dragging');
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
  downAt = null;
  if (moved >= 6) return;
  const id = pick(e);
  if (id) { hideTip(); openPanel(id); }
  else hideTip();
});
let pendingMove = null;
canvas.addEventListener('pointermove', e => { pendingMove = e; });
function handleMove(e) {
  if (e.buttons || e.pointerType === 'touch') return;
  const id = pick(e);
  if (id !== hovered) { hovered = id; canvas.classList.toggle('hovering', !!id); paint(); }
  if (id && !(tipPinned && tipFor !== id)) { if (tipFor !== id) tipPinned = false; showTip(id, e); }
  else if (!id) hideTip();
}
canvas.addEventListener('pointerleave', () => { hovered = null; paint(); hideTip(); });

