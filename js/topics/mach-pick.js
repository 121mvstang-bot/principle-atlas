// 原理圖鑑｜陸上動力頁（曳引機、汽車）共用的零件點選，互動方式同無人機頁（js/drone/pick.js）：
// - 滑鼠移到零件上：整個零件群組變亮（例如整個變速箱殼、一個齒輪、引擎蓋），旁邊出現提示小卡；手機沒有滑過，直接點按。
// - 點選：該群組變黃（#ffcc33，和無人機選取色相同），打開零件介紹面板（名稱、功能、規格、教具照片、相關章節）。
// - 只改「目前顯示中的材質」的顏色，並記下原色；聚焦淡出、外觀切換、齒輪亮橘改材質前先 unpaint()、改完再 paint()，不會互相蓋掉。
// - 剖開或開窗被裁掉的部分不能點：射線命中點落在材質的剖切平面外側（或呼叫端判斷在開窗內）時，改取下一個命中。
// 資料：js/data/mach-parts.js（window.MACH_PARTS）；章節：js/core/chapters.js（window.MACH_CH）；照片燈箱：js/core/lightbox.js。
import * as THREE from 'three';

const SEL = new THREE.Color('#ffcc33'), WHITE = new THREE.Color('#ffffff'), HOV_E = new THREE.Color('#2b2412'), SEL_E = new THREE.Color('#3a2a00');
// 需要重畫時呼叫（主迴圈改成按需重畫後由另一處接上；目前是 no-op）
const dirty = () => { window.__machDirty = window.__machDirty || (() => {}); window.__machDirty(); };
const isFlowGhost = mat => !!(mat && !Array.isArray(mat) && mat.userData && mat.userData.flowGhost);   // 流體外觀的淡化材質（mach-look.js；所有零件共用，不能改色，改用疊層）
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// o：{ model: 'tractor'|'car', canvas, stage, camera, items() → 可點的網格陣列, classify(mesh) → { pid, gk, sub } 或 null,
//      skip(mesh) → 不參與點選（半透明教學圖層等）, isGhost(mat) → 聚焦淡出的材質, clipped(mesh, 世界座標點) → 額外的裁切判斷,
//      enabled() → 目前可否點選（駕駛模式時 false）, open(group, hit) → 打開面板,
//      name(mesh, hit) → 這一點的專屬零件名稱（例「手油門」；結尾 ? 表示推測）、[名稱, 零件 id]（介紹改用別的零件群組）或 null（用群組的 sub）}
// 滑過時提示小卡標題是專屬名稱，下面小字是所屬群組；高亮仍以群組為單位（原模型一個網格常含好幾個零件，見 tractor-lab.js 的 pkName）
export function createPicker(o) {
  const { canvas, stage, camera } = o;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let groups = new Map(), nItems = -1, hovered = null, selected = null, downAt = null, pend = null, raf = 0, last = null, lastHit = null;
  const saved = new Map();   // 材質 → [原色, 原自發光色]
  function build(force) {
    const items = o.items(); if (!force && items.length === nItems) return; nItems = items.length; groups = new Map();
    for (const m of items) { const c = o.classify(m); if (!c) continue; m.userData.pk = c;
      let g = groups.get(c.gk); if (!g) groups.set(c.gk, g = { pid: c.pid, gk: c.gk, sub: c.sub || '', meshes: [] }); g.meshes.push(m); }
  }
  const shown = m => { for (let n = m; n; n = n.parent) if (n.visible === false) return false; return true; };
  function clipped(m, p) {
    const mat = m.material; if (!mat || Array.isArray(mat)) return false;
    const pl = mat.clippingPlanes;
    if (pl && pl.length) { let all = true, any = false; for (const q of pl) { const out = q.distanceToPoint(p) < 0; all = all && out; any = any || out; } if (mat.clipIntersection ? all : any) return true; }
    return !!(o.clipped && o.clipped(m, p));
  }
  function pickAt(x, y) {
    build(); const r = canvas.getBoundingClientRect(); if (!r.width) return null;
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera);
    // 流體外觀：固體零件是淡化材質（flowGhost）。先找流體與其他實心網格；指標下沒有流體時，才退回淡化的固體零件（滑過名稱、點選、雙擊改旋轉中心照常）
    // 三層：流體（零件 id fl_*）→ 其他沒淡化的網格 → 淡化的固體
    const fl = [], list = [], soft = [];
    for (const g of groups.values()) for (const m of g.meshes) { if (!shown(m) || (o.skip && o.skip(m))) continue;
      if (/^fl_/.test(g.pid)) fl.push(m); else if (isFlowGhost(m.material)) soft.push(m); else if (!(o.isGhost && o.isGhost(m.material))) list.push(m); }
    for (const L of [fl, list, soft]) for (const h of (L.length ? ray.intersectObjects(L, false) : [])) { if (clipped(h.object, h.point)) continue;
      const gk = h.object.userData.pk.gk, g = groups.get(gk), r = o.name ? o.name(h.object, h) : null, [n, pid] = Array.isArray(r) ? r : [r, null];
      last = { gk, name: n || (g && g.sub) || '', pid: pid || (g && g.pid), point: h.point.clone(), mesh: h.object }; return gk; }
    last = null; return null;
  }
  const pickHit = (x, y) => (pickAt(x, y) ? last : null);
  // ---- 上色 ----
  // 選取時描邊也換成較粗的黃線：剖開的殼體從剖面看到的多半是內壁（著色器固定內壁色），只改表面顏色看不出來
  const hulls = new Map(), hlCache = new Map();
  function hlOf(om) {
    let h = hlCache.get(om); if (h) return h;
    h = om.clone(); h.uniforms = Object.assign({}, om.uniforms, { color: { value: SEL.clone() }, px: { value: 2.4 } });   // 其他 uniform（解析度、開窗）共用原物件，照常更新
    h.clippingPlanes = om.clippingPlanes; h.onBeforeCompile = om.onBeforeCompile; hlCache.set(om, h); return h;
  }
  // 另外疊一層半透明黃色（同一個幾何、同樣的剖切平面、雙面）：剖開殼體的內壁也看得出被選取
  const overlays = new Set();
  function overlayOf(m) {
    let ov = m.userData.pkOv;
    if (!ov) { ov = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: SEL, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      ov.raycast = () => {}; ov.renderOrder = 2; m.add(ov); m.userData.pkOv = ov; }
    const mat = m.material; ov.material.clippingPlanes = mat.clippingPlanes || null; ov.material.clipIntersection = !!mat.clipIntersection; ov.material.needsUpdate = true;
    return ov;
  }
  function unpaint() {
    for (const [mat, [c, e]] of saved) { mat.color.copy(c); if (e && mat.emissive) mat.emissive.copy(e); } saved.clear();
    for (const [hull, om] of hulls) hull.material = om; hulls.clear();
    for (const ov of overlays) ov.visible = false; overlays.clear();
  }
  function tint(gk, sel) {
    const g = groups.get(gk); if (!g) return;
    for (const m of g.meshes) {
      const mat = m.material;
      // 流體外觀的淡化固體：材質全車共用，不改色；疊一層半透明（滑過淺白、選取黃）
      if (isFlowGhost(mat)) { if (o.skip && o.skip(m)) continue; const ov = overlayOf(m); ov.material.color.copy(sel ? SEL : WHITE); ov.material.opacity = sel ? 0.42 : 0.22; ov.visible = true; overlays.add(ov); continue; }
      if (!mat || Array.isArray(mat) || !mat.color || (o.skip && o.skip(m)) || (o.isGhost && o.isGhost(mat))) continue;
      if (!saved.has(mat)) saved.set(mat, [mat.color.clone(), mat.emissive ? mat.emissive.clone() : null]);
      if (sel) for (const c of m.children) if (c.isMesh && c.material && c.material.isShaderMaterial && !hulls.has(c)) { hulls.set(c, c.material); c.material = hlOf(c.material); }
      if (sel && (!o.overlay || o.overlay(m))) { const ov = overlayOf(m); ov.material.color.copy(SEL); ov.material.opacity = 0.38; ov.visible = true; overlays.add(ov); }
      if (sel) { mat.color.copy(SEL); if (mat.emissive) mat.emissive.copy(SEL_E); }
      else { mat.color.copy(saved.get(mat)[0]).lerp(WHITE, 0.45); if (mat.emissive) mat.emissive.copy(HOV_E); }
    }
  }
  function paint() { unpaint(); if (hovered && hovered !== selected) tint(hovered, false); if (selected) tint(selected, true); dirty(); }
  // ---- 提示小卡（同無人機 .tip） ----
  const tip = document.createElement('div'); tip.className = 'tip mtip'; tip.hidden = true; stage.appendChild(tip);
  let tipFor = null;
  function showTip(gk, ev) {
    const g = groups.get(gk), L = last && last.gk === gk ? last : null, d = g && partData(o.model, (L && L.pid) || g.pid); if (!d) { hideTip(); return; }
    const nm = (L && L.name) || g.sub || '', key = gk + '|' + nm;
    if (tipFor !== key) {
      const it = itemData(o.model, nm), [t, gs] = nameOf(nm || d.zh), fn = (it && it.fn) || d.fn;
      tip.innerHTML = `<h4><span class="tn">${esc(d.ch[0] || '')}</span>${esc(t)}${gs ? '<span class="gs">推測</span>' : ''}</h4><div class="meta">${nm ? `屬於 <b>${esc(d.zh)}</b>` : esc(d.line)}</div><p>${esc(fn.split('。')[0])}。</p><div class="tip-hint">點一下開啟說明・雙擊改旋轉中心</div>`;
      tipFor = key;
    }
    tip.hidden = false;
    const r = stage.getBoundingClientRect();
    let x = ev.clientX - r.left + 16, y = ev.clientY - r.top + 12;
    x = Math.min(x, r.width - 266); y = Math.min(y, r.height - tip.offsetHeight - 8);
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { tip.hidden = true; tipFor = null; }
  // ---- 事件：拖曳超過 6 px 視為轉視角，不算點選 ----
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; hideTip(); });
  canvas.addEventListener('pointerup', e => {
    if (!downAt) return; const mv = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]); downAt = null;
    if (mv >= 6 || !o.enabled()) return;
    const gk = pickAt(e.clientX, e.clientY);
    if (gk) { hideTip(); lastHit = last; select(gk); o.open(groups.get(gk), last); }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || e.buttons) return;
    pend = e; if (!raf) raf = requestAnimationFrame(() => { raf = 0; const ev = pend; pend = null; if (ev) move(ev); });
  });
  canvas.addEventListener('pointerleave', () => { pend = null; setHover(null); hideTip(); });
  function move(e) {
    if (!o.enabled()) { if (hovered) setHover(null); hideTip(); return; }
    const gk = pickAt(e.clientX, e.clientY); setHover(gk);
    if (gk) showTip(gk, e); else hideTip();
  }
  function setHover(gk) { if (gk === hovered) return; hovered = gk; canvas.classList.toggle('hovering', !!gk); paint(); }
  function select(gk) { selected = gk || null; paint(); }
  function clear() { hovered = null; selected = null; hideTip(); canvas.classList.remove('hovering'); paint(); }
  return { camera, pickAt, pickHit, get lastHit() { return lastHit; }, select, clear, paint, unpaint, hideTip, refresh: () => build(true), get selected() { return selected; }, get hovered() { return hovered; },
    groups: () => { build(); return groups; } };
}

export const partData = (model, pid) => ((window.MACH_PARTS || {})[model] || {})[pid] || null;
// 專屬零件名稱：結尾 ? 表示推測（顯示時去掉，另標「推測」）
const nameOf = nm => { const s = String(nm || ''); return s.endsWith('?') ? [s.slice(0, -1), true] : [s, false]; };
// 專屬零件的說明（js/data/mach-parts.js 的 items）：先找全名，再去掉左／右／前／後與編號找通稱（例「左煞車踏板」→「煞車踏板」）
export function itemData(model, nm) {
  const it = ((window.MACH_PARTS || {}).items || {})[model] || {}, [n] = nameOf(nm); if (!n) return null;
  const a = n.replace(/^[左右前後]/, ''), b = n.replace(/^[左右前後]{1,2}/, '');   // b：「左前煞車卡鉗」→「煞車卡鉗」
  return it[n] || it[a] || it[b] || it[n.replace(/（.*）$/, '')] || it[a.replace(/（.*）$/, '')] || it[b.replace(/（.*）$/, '')] || it[n.replace(/[0-9０-９]+$/, '').trim()] || null;
}

// 零件介紹面板（風格同無人機：眉標、名稱、規格行、深入原理連結；下方功能、規格表、教具照片）
// name：專屬零件名稱（滑鼠點到的那個零件，例「手油門」）。有就以它為標題、眉標寫所屬群組；items 有資料時先列它的功能與規格，再列所屬群組
// 「看這裡」按鈕（#pk-look）：呼叫端把旋轉中心移到這個零件（js/topics/mach-orbit.js）
export function partCard(model, pid, sub, name) {
  const d = partData(model, pid); if (!d) return '';
  const CH = window.MACH_CH, rows = CH ? CH.rows(model) : [], view = model === 'tractor' ? 'machinery' : 'car';
  const chs = (d.ch || []).map(n => { const r = rows.find(x => x[0] === n); if (!r) return '';
    const [num, name, step, , st] = r;
    return st === 'ok' && step != null ? `<button type="button" class="topic-link" data-goto="${view}:${step}">相關章節 <b>${esc(num)} ${esc(name)}</b> →</button>`
      : `<button type="button" class="topic-link" disabled>相關章節 <b>${esc(num)} ${esc(name)}</b>（${esc(CH.TAG[st] || '')}）</button>`; }).join(' ');
  const [nm, gs] = nameOf(name || sub || ''), own = nm && nm !== d.zh, it = own ? itemData(model, name || sub) : null;
  const phk = (it && it.photos && it.photos.length ? it.photos : d.photos) || [];
  const ph = phk.filter(k => (window.PHOTOS || {})[k]).map(k => window.photoThumb ? window.photoThumb(k) : '').join('');
  const tbl = sp => `<table class="pk-spec">${sp.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;
  const look = '<button type="button" class="tool-btn pk-look" id="pk-look" title="把旋轉中心移到這個零件（也可以在 3D 上雙擊零件）">看這裡</button>';
  const head = own
    ? `<div class="eyebrow">${esc(d.sys)} · ${esc(d.zh)}</div><h2>${esc(nm)}${gs ? '<span class="gs">推測</span>' : ''}<span class="en">${esc((it && it.en) || d.en)}</span></h2>`
    : `<div class="eyebrow">${esc(d.sys)} · 零件</div><h2>${esc(d.zh)}<span class="en">${esc(d.en)}</span></h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}`;
  const body = own
    ? `${it ? `<h4>功能</h4><p>${esc(it.fn)}</p>${it.spec && it.spec.length ? `<h4>規格</h4>${tbl(it.spec)}` : ''}` : ''}
    <h4 class="pk-grp">所屬：${esc(d.zh)}<span class="en">${esc(d.en)} · ${esc(d.line)}</span></h4><p>${esc(d.fn)}</p>${tbl(d.spec)}`
    : `<h4>功能</h4><p>${esc(d.fn)}</p><h4>規格</h4>${tbl(d.spec)}`;
  return `<button type="button" class="panel-close" id="pk-close" aria-label="關閉零件說明">×</button>
  <div class="ph pk-card">${head}
    <div class="spec-line">${own ? `所屬 <span class="code">${esc(d.zh)}</span>` : `規格 <span class="code">${esc(d.line)}</span>`} ${look}</div><div class="pk-ch">${chs}</div></div>
  <div class="step-body pk-body">${body}
    ${ph ? `<h4>教具照片</h4><p class="small muted">點照片放大。</p><div class="ph-row">${ph}</div>` : model === 'car' ? '' : '<p class="small muted">這個零件在教具照片中看不到。</p>'}
    <p class="small muted">「估計值」是本站教學模型的設定，或由 3D 模型、照片量得；「推測」是尚未查證的判斷。點其他零件可直接切換；雙擊零件可把旋轉中心移過去；按 × 或 Esc 關閉。</p></div>`;
}
// 第 1 節的教具照片縮圖列（整張照片，點了開燈箱）
export function photoRow() {
  const ks = ((window.MACH_PARTS || {}).photosFull || []).filter(k => (window.PHOTOS || {})[k]);
  if (!ks.length || !window.photoThumb) return '';
  return `<h4>教具照片</h4><p class="small muted">實驗室的剖切教具（2026-11-25 拍攝）。點照片放大，可左右切換。</p><div class="ph-row tr-photos">${ks.map(k => window.photoThumb(k)).join('')}</div>`;
}
