// 原理圖鑑｜陸上動力頁（曳引機、汽車）共用：可改的旋轉中心
// 曳引機很大、OrbitControls 的旋轉中心固定在預設鏡頭的目標點，看引擎時常被車身擋住。這裡提供：
// - 雙擊（桌機）／點兩下（手機）零件：旋轉中心平滑移到點到的位置，鏡頭往前推近一些（用各頁自己的 tween，由 o.tween(p, t, ms) 執行）
// - focus(point)：零件面板的「看這裡」也呼叫它
// - clear()：回到預設（各頁的 goShot ＝「重設視角」、小節鏡頭、駕駛模式會呼叫）
// - 可拉得更近（minDistance 降低、近裁切面依距離調整，避免近看時被切掉）
// - 遮擋淡出（預設開、可關）：旋轉中心移到零件上時，鏡頭和中心之間擋住的網格換成半透明淡出材質（也不能點，點得到後面的零件）
// - 需要重畫時呼叫 o.markDirty（各頁按需重畫）
// o：{ camera, controls, canvas, stage（提示放在它的右下角）, picker（mach-pick.js）, items() → 可淡出的網格, skip(mesh) → 不淡出,
//      tween(p, t, ms), markDirty(), enabled() → 可用（駕駛模式時 false）, minDistance, focusDist（推近後的最小距離）, key（localStorage）}
import * as THREE from 'three';

export function createOrbit(o) {
  const { camera, controls, canvas } = o;
  controls.minDistance = o.minDistance ?? 0.6;
  const fadeMats = new Map(), faded = new Map(), ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const KEY = 'lmal.orbFade', KEYD = 'lmal.orbDbl';
  let fadeOn = true, dblOn = true, custom = false, lastSig = '', lastT = 0;
  try { fadeOn = localStorage.getItem(KEY) !== '0'; dblOn = localStorage.getItem(KEYD) !== '0'; } catch (e) { /* 無痕模式 */ }
  const fadeOf = mat => {   // 每組剖切平面一個淡出材質（剖開的殼淡出後照樣剖開）
    const pl = (mat && mat.clippingPlanes) || null, k = pl || 'none';
    let f = fadeMats.get(k);
    if (!f) { f = new THREE.MeshBasicMaterial({ color: '#aab4c0', transparent: true, opacity: 0.1, depthWrite: false, clippingPlanes: pl, clipIntersection: !!(mat && mat.clipIntersection) }); f.userData.orbFade = true; fadeMats.set(k, f); }
    return f;
  };
  const isFade = mat => !!(mat && mat.userData && mat.userData.orbFade);
  function unfade(m) {
    const s = faded.get(m); if (!s) return; faded.delete(m);
    if (!isFade(m.material)) return;   // 其間被別的程式（聚焦淡出、外觀切換）換掉材質：材質與描邊都由它管，不動
    m.material = s.mat; for (const [c, vis] of s.hulls) c.visible = vis;
  }
  function restoreAll() { if (!faded.size) return; for (const m of [...faded.keys()]) unfade(m); o.markDirty(); }
  const shown = m => { for (let n = m; n; n = n.parent) if (n.visible === false) return false; return true; };
  // 鏡頭 → 旋轉中心之間的網格：從畫面中心與周圍 8 點各打一條射線，比中心近的命中都淡出
  function updFade() {
    const want = new Set();
    const T = controls.target, d = camera.position.distanceTo(T);
    const list = o.items().filter(m => m.isMesh && shown(m) && !(o.skip && o.skip(m)) && !(o.isGhost && o.isGhost(m.material) && !isFade(m.material)));
    camera.updateMatrixWorld();
    const ndcT = T.clone().project(camera), R = 0.16;
    for (const [dx, dy] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [R * 0.7, R * 0.7], [-R * 0.7, R * 0.7], [R * 0.7, -R * 0.7], [-R * 0.7, -R * 0.7]]) {
      v2.set(ndcT.x + dx, ndcT.y + dy); ray.setFromCamera(v2, camera); ray.far = d * 0.92;
      for (const h of ray.intersectObjects(list, false)) want.add(h.object);
    }
    let ch = false;
    for (const m of [...faded.keys()]) if (!want.has(m) || !isFade(m.material)) { unfade(m); ch = true; }
    for (const m of want) {
      if (faded.has(m)) continue;
      const hulls = m.children.filter(c => c.isMesh).map(c => [c, c.visible]);
      faded.set(m, { mat: m.material, hulls }); m.material = fadeOf(m.material); hulls.forEach(([c]) => { c.visible = false; }); ch = true;
    }
    if (ch) o.markDirty();
  }
  // 每幀由各頁的迴圈呼叫：近裁切面、遮擋淡出（鏡頭有動才重算，最多每 120 ms 一次）
  function update() {
    const d = camera.position.distanceTo(controls.target);
    const near = Math.min(0.1, Math.max(0.015, d * 0.03));
    if (Math.abs(camera.near - near) > 1e-3) { camera.near = near; camera.updateProjectionMatrix(); }
    const en = o.enabled(); if (hint && hint.hidden === en) hint.hidden = !en;
    if (!custom || !fadeOn || !o.enabled()) { if (faded.size) restoreAll(); return; }
    const sig = camera.position.toArray().map(x => x.toFixed(2)).join() + controls.target.toArray().map(x => x.toFixed(2)).join(), now = performance.now();
    if (sig === lastSig || now - lastT < 120) return;
    lastSig = sig; lastT = now; updFade();
  }
  function focus(p, dolly = true) {
    if (!p || !o.enabled()) return;
    const dir = camera.position.clone().sub(controls.target), d = dir.length() || 1;
    const nd = dolly ? Math.min(d, Math.max(o.focusDist ?? 4, d * 0.55)) : d;
    custom = true; lastSig = ''; if (hint) hint.classList.add('on');
    if (dolly && o.hint === false && window.SITE_TOAST) window.SITE_TOAST('旋轉中心已移到這個零件，拖曳就繞著它轉；按「重設視角」還原。');   // 12/10：提示改成短暫訊息（設定在「顯示設定」）
    o.tween(p.clone().add(dir.multiplyScalar(nd / d)), p.clone(), 700); o.markDirty();
  }
  function clear() { custom = false; lastSig = ''; if (hint) hint.classList.remove('on'); restoreAll(); }
  // 雙擊／點兩下（兩次放開相隔 < 350 ms、距離 < 30 px、都不是拖曳）
  // 命中點在第一次按下時就記下：第一下點選會打開零件面板、畫面變窄，第二下的座標已經對不到同一個零件
  // 滑鼠用瀏覽器的 dblclick（間隔依系統設定）；觸控自己判斷兩次點按（間隔 < 450 ms、距離 < 30 px、都不是拖曳）
  let down = null, lastTap = null, first = null;
  canvas.addEventListener('pointerdown', e => {
    const t = e.timeStamp, fresh = !first || t - first.t > 1000;
    const hit = dblOn && o.enabled() && (e.pointerType !== 'touch' ? fresh : !lastTap || t - lastTap.t > 450) ? o.picker.pickHit(e.clientX, e.clientY) : null;
    if (e.pointerType !== 'touch' && fresh) first = { t, hit };
    down = [e.clientX, e.clientY, hit];
  });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const [x0, y0, hit] = down, mv = Math.hypot(e.clientX - x0, e.clientY - y0); down = null;
    if (e.pointerType !== 'touch') { if (mv >= 8) first = null; return; }
    if (mv >= 8 || !o.enabled()) { lastTap = null; return; }
    const t = e.timeStamp;   // 事件發生的時間（第一下打開零件面板時主執行緒會忙一下，用處理時間會誤判成兩次單點）
    if (lastTap && t - lastTap.t < 450 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
      const h = lastTap.hit; lastTap = null; if (h) focus(h.point);
    } else lastTap = { t, x: e.clientX, y: e.clientY, hit };
  });
  canvas.addEventListener('dblclick', e => { e.preventDefault(); const h = first && first.hit; first = null; if (h && dblOn && o.enabled()) focus(h.point); });
  // 提示與淡出開關（放在「重設視角」下方）
  const coarse = matchMedia('(pointer: coarse)').matches;
  // 12/10：o.hint === false 時不放右下角提示列（開關改在「顯示設定」：setFade、setDbl）
  const setFade = on => { fadeOn = !!on; try { localStorage.setItem(KEY, fadeOn ? '1' : '0'); } catch (e) { /* 無痕模式 */ } lastSig = ''; if (!fadeOn) restoreAll(); o.markDirty(); };
  const setDbl = on => { dblOn = !!on; try { localStorage.setItem(KEYD, dblOn ? '1' : '0'); } catch (e) { /* 無痕模式 */ } };
  const api = { focus, clear, update, isFade, setFade, setDbl, get custom() { return custom; }, get fadeOn() { return fadeOn; }, get dblOn() { return dblOn; }, restore: restoreAll };
  let hint = null;
  if (o.hint === false) return api;
  hint = document.createElement('div'); hint.className = 'orbit-hint';
  hint.innerHTML = `<span class="oh-a">${coarse ? '點兩下' : '雙擊'}零件可改旋轉中心</span><span class="oh-b">旋轉中心在零件上・按「重設視角」還原</span><button type="button" class="oh-fade" aria-pressed="${fadeOn}" title="旋轉中心移到零件上時，把鏡頭前擋住的零件變半透明">遮擋淡出</button>`;
  const fb = hint.querySelector('.oh-fade');
  fb.addEventListener('click', () => { setFade(!fadeOn); fb.setAttribute('aria-pressed', fadeOn); });
  o.stage.appendChild(hint);   // 放在畫面右下（「重設視角」下方）；駕駛模式時隱藏
  return api;
}
