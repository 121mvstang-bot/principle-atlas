// 原理圖鑑｜引擎頁第 5 章：引擎種類的 3D 舞台（engine-lab.js 第一次進第 5 章時才載入）
// 一個 3D 舞台，切換型號時換模型（模型第一次用到才建立、之後快取）；舞台下方是播放、轉速、剖切、重設視角；點零件顯示名稱。
// 說明欄：型號選單（分組）、說明、結果卡、點火時序（曲柄前視圖＋各缸行程時序，可拖曳時序圖轉動曲軸）、重點、來源。
// 模型：js/topics/engines-models.js；文字：js/topics/engines-data.js；網址 #engines、data-goto="engines:N"（N = TYPES 索引）。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1480';
import { contactShadow } from './mach-light.js?v=1480';
import { studioEnv, studioLights } from './lab-look.js?v=1480';
import { makeKit, SPECS, PARTS, PH, PH_NAME, TAU, DEG } from './engines-models.js?v=1480';
import { recip } from './engines-recip.js?v=1480';
import { steam } from './engines-steam.js?v=1480';
import { rotary } from './engines-rotary.js?v=1480';
import { twoStroke } from './engines-two.js?v=1480';
import { loadSet } from './engine-cad.js?v=1480';
import { TYPES, SRC } from './engines-data.js?v=1480';


// 由 engine-lab.js 在第一次進第 5 章時呼叫。host：{ canvas, info（說明欄）, active() }
// 剖開的鑄件：第一次打開二行程或轉子時才載入。CAD 失敗就用自製鑄件，再失敗才退回舊的程序幾何；完整外觀（不剖切）只有自製鑄件有
const get = f => loadSet(f).catch(e => { console.warn('鑄件載入失敗', f, e); return null; }), OWN = { two: '../data/engine-cast-two.js?v=1480', rot: '../data/engine-cast-rotary.js?v=1480' }, casts = {};
const needCast = T => T.spec === 'two' ? 'two' : T.kind === 'rotary' ? 'rot' : null;
const loadCast = async k => { if (casts[k]) return casts[k]; const cad = await get('../data/engine-cast-cad.js?v=1480'), own = cad ? null : await get(OWN[k]); return casts[k] = { cad, own, full: () => get(OWN[k]) }; };
export function mountTypes({ canvas, info, active }) {
  const stage = canvas.parentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let set = [3, 5, 7];   // 這一小步可選的型號

  // ---------- 渲染器、燈光、鏡頭 ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; studioEnv(renderer, scene); const lamp = studioLights(scene);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 2; controls.maxDistance = 60;
  limitZoom(controls, canvas);
  const kit = makeKit();

  // ---------- 狀態 ----------
  const st = { idx: 1, rpm: 40, play: !reduceMotion, cut: true, th: 0, pick: null };
  const cache = {};
  let cur = null;
  function model(i) {
    if (cache[i]) return cache[i];
    const T = TYPES[i];
    const m = T.kind === 'steam' ? steam(kit) : T.kind === 'rotary' ? rotary(kit, casts.rot && (casts.rot.cad || casts.rot.own) ? casts.rot : null) : T.spec === 'two' && casts.two && (casts.two.cad || casts.two.own) ? twoStroke(kit, casts.two) : recip(kit, SPECS[T.spec]);
    const b = m.floor ? m.floor : m.bounds, size = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
    // 地面柔和陰影（轉子引擎直立，陰影放在殼體下方）
    contactShadow(m.group, { x: ctr.x, y: b.min.y - 0.05, z: ctr.z, w: size.x * 1.5 + 1, d: size.z * 1.5 + 1, opacity: 0.9 });
    m.center = m.focus ? m.focus.c : ctr; m.radius = m.focus ? m.focus.r : size.length() / 2;
    return (cache[i] = m);
  }
  const VIEW = { steam: [1, 0.8, 0.45], rotary: [0.25, 0.2, 1], recip: [-0.9, 0.55, 1.2], boxer: [-0.7, 0.95, 1.1] };
  let tween = null;
  function frame(instant) {
    const T = TYPES[st.idx], m = cur, d = m.view || VIEW[T.spec === 'boxer' ? 'boxer' : T.kind] || VIEW.recip;
    lamp.fit(m.center.toArray(), m.radius * 1.05);
    const dir = new THREE.Vector3(...d).normalize(), asp = camera.aspect || 1;
    const fit = m.radius / Math.sin(camera.fov * DEG / 2) * (asp < 1 ? 1.15 / Math.max(asp, 0.55) : 1.05);
    const p = m.center.clone().add(dir.multiplyScalar(fit)), t = m.center.clone(); { const low = stage.clientHeight < 460, k = m.radius * (low ? 0.17 : 0.09); if (low) p.sub(t).multiplyScalar(1.1).add(t); p.y -= k; t.y -= k; }   // 下緣留給工具列
    if (instant) { camera.position.copy(p); controls.target.copy(t); tween = null; }
    else tween = { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p, t };
  }
  const wait = document.createElement('div'); wait.className = 'eg-note'; wait.textContent = '載入引擎模型…'; wait.style.cssText = 'bottom:auto;top:45%'; wait.hidden = true;
  let want = 0;
  function show(i, instant) {
    wake();    const me = ++want, k = needCast(TYPES[i] || TYPES[0]); wait.hidden = true;
    if (k && !casts[k]) { if (!wait.parentElement) stage.appendChild(wait); wait.hidden = false; if (cur) cur.group.visible = false; loadCast(k).then(() => { if (me === want) show(i, instant); }); return; }
    st.idx = Math.max(0, Math.min(TYPES.length - 1, i)); pair = null; kit.outlineMat.visible = true; for (const k in cache) scene.remove(cache[k].group); for (const g of twins) scene.remove(g);
    if (cur) { cur.group.scale.setScalar(1); cur.group.position.set(0, 0, 0); }
    cur = model(st.idx); cur.group.visible = true; scene.add(cur.group); cur.setCut(st.cut);
    pickSel(null); buildLabels(); frame(instant);
    render();
  }

  // ---------- 舞台工具列：播放、轉速、剖切、重設視角 ----------
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制');
  bar.innerHTML = `<button type="button" class="tool-btn eg-play" aria-pressed="${!st.play}"></button>
    <label class="eg-rpm"><span>轉速</span><input type="range" min="6" max="240" step="2" value="${st.rpm}" aria-label="轉速（慢動作）"><output></output></label>
    <button type="button" class="tool-btn eg-cut" aria-pressed="true" title="剖開汽缸、缸蓋與曲軸箱，看裡面怎麼動">剖切</button>
    <button type="button" class="tool-btn eg-reset" title="回到這個型號的預設視角">⟲<span class="eg-lbl"> 重設視角</span></button>`;
  stage.appendChild(bar);
  const bPlay = bar.querySelector('.eg-play'), rpmIn = bar.querySelector('input'), rpmOut = bar.querySelector('output'), bCut = bar.querySelector('.eg-cut');
  const syncBar = () => { bPlay.textContent = st.play ? '❚❚ 暫停' : '▶ 播放'; bPlay.setAttribute('aria-pressed', String(!st.play));
    rpmOut.textContent = st.rpm + ' rpm'; bCut.setAttribute('aria-pressed', String(st.cut)); bCut.textContent = st.cut ? '✓ 剖切' : '剖切'; };
  bPlay.addEventListener('click', () => { st.play = !st.play; syncBar(); });
  rpmIn.addEventListener('input', () => { st.rpm = +rpmIn.value; if (!st.play) st.play = true; syncBar(); });
  bCut.addEventListener('click', () => { st.cut = !st.cut; if (cur) cur.setCut(st.cut); pickSel(null); syncBar(); });
  bar.querySelector('.eg-reset').addEventListener('click', () => { if (pair && api.recompare) api.recompare(); else frame(false); });
  syncBar();
  const note = document.createElement('div'); note.className = 'eg-note'; note.textContent = '慢動作，實際怠速約 600–900 rpm（估計值）'; stage.appendChild(note);

  // ---------- 缸號標籤 ----------
  const lab = document.createElement('div'); lab.className = 'stage-labels eg-labels'; stage.appendChild(lab);
  let labs = [];
  function buildLabels() { lab.innerHTML = ''; labs = (cur.labels || []).map(l => { const d = document.createElement('div'); d.className = l.name ? 'slab' : 'slab eg-cn'; d.textContent = l.text; lab.appendChild(d); return { el: d, obj: l.obj, n: +l.text, name: l.name }; }); }
  const v3 = new THREE.Vector3();
  function drawLabels(firing) {
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const l of labs) { l.obj.getWorldPosition(v3); v3.project(camera);
      const on = (!l.name || st.cut) && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1; l.el.style.display = on ? '' : 'none'; if (!on) continue;
      l.el.style.transform = `translate(${Math.round((v3.x + 1) / 2 * w)}px, ${Math.round((1 - v3.y) / 2 * h)}px) translate(-50%, -50%)`;
      l.el.classList.toggle('fire', l.n === firing); }
  }

  // ---------- 零件點選：滑過顯示名稱、點擊顯示說明卡並讓同種零件發亮 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hover = document.createElement('div'); hover.className = 'eg-hover'; hover.hidden = true; stage.appendChild(hover);
  const card = document.createElement('div'); card.className = 'eg-card'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', '零件名稱'); stage.appendChild(card);
  const visible = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  function hit(e) {
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const h of pair ? ray.intersectObjects(pair.map(o => o.m.group), true) : ray.intersectObject(cur.group, true)) { const o = h.object;
      if (!o.isMesh || o.userData.outline || !o.userData.pk || !PARTS[o.userData.pk] || o.userData.ghost || !visible(o)) continue;
      let g = cur.group; if (pair) for (let x = o; x; x = x.parent) for (const q of pair) if (q.m.group === x) g = x; return { pk: o.userData.pk, x: e.clientX - r.left, y: e.clientY - r.top, p: h.point.clone(), g }; }
    return null;
  }
  const glow = new THREE.Color('#ff922b');
  function pickSel(pk, x, y) {
    st.pick = pk;
    if (cur) for (const m of Object.values(cur.mats)) { if (m.emissive) { m.emissive.copy(m.userData.pk === pk ? glow : new THREE.Color(0)); m.emissiveIntensity = m.userData.pk === pk ? 0.45 : 1; } }
    if (!pk) { card.hidden = true; return; }
    const [n, en, d] = PARTS[pk];
    card.innerHTML = `<button type="button" class="eg-x" aria-label="關閉">×</button><b>${n}</b><span class="en">${en}</span><p>${d}</p>`;
    card.hidden = false;
    const w = stage.clientWidth, h = stage.clientHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(w - cw - 8, x + 14)) + 'px'; card.style.top = Math.max(8, Math.min(h - ch - 60, y + 14)) + 'px';
    card.querySelector('.eg-x').addEventListener('click', () => pickSel(null));
  }
  // ---------- 用手轉：按住會轉的零件（曲軸、活塞、連桿、飛輪…）繞著軸拖；甩快一點就自己跑起來 ----------
  const TURN = new Set(['flywheel', 'crank', 'piston', 'rod', 'ring1', 'ecc', 'erod', 'prod', 'xhead', 'rotor', 'eshaft', 'apex', 'ring', 'rbear', 'sseal']), AX = { x: new THREE.Vector3(1, 0, 0), z: new THREE.Vector3(0, 0, 1) };
  let tw = null, wakeT = performance.now(); const wake = () => { wakeT = performance.now(); }, usedH = {};
  const spin = () => { const T = TYPES[st.idx]; return T.kind === 'rotary' ? { n: AX.z, u: [0, 1], s: -1 } : T.spec === 'two' ? { n: AX.z, u: [0, 1], s: 1 } : { n: AX.x, u: [2, 1], s: 1 }; };   // 軸向、量角度的兩個方向、θ 的正負
  const findPk = pk => { let o = null; cur.group.traverse(x => { if (!o && x.isMesh && x.userData.pk === pk && visible(x)) o = x; }); return o; }, boxC = pk => { const o = findPk(pk); return o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : null; };
  const center = g => { if (TYPES[st.idx].kind === 'steam') return boxC('flywheel') || g.position.clone(); return g.localToWorld(new THREE.Vector3(0, 0, 0)); };
  const pl = new THREE.Plane(), hp = new THREE.Vector3();
  const angAt = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(pl, hp)) return null; const S = spin(), a = hp.getComponent(S.u[0]) - tw.c.getComponent(S.u[0]), b = hp.getComponent(S.u[1]) - tw.c.getComponent(S.u[1]); return Math.hypot(a, b) < 0.12 ? null : Math.atan2(a, b); };   // 順著 u0 → u1
  function startTurn(e, h) { const S = spin(), g = h ? h.g : pair ? pair[0].m.group : cur.group, c = center(g); pl.setFromNormalAndCoplanarPoint(S.n, h ? h.p : c); tw = { c, x: e.clientX, y: e.clientY, v: 0, t: performance.now(), moved: false, h, play: st.play }; tw.a = angAt(e); st.v = 0; controls.enabled = false; canvas.style.cursor = 'grabbing'; wake(); }
  addEventListener('pointermove', e => { if (!tw) return; wake(); if (!tw.moved && Math.hypot(e.clientX - tw.x, e.clientY - tw.y) < 5) return; if (!tw.moved) { tw.moved = true; usedH.turn = 1; st.play = false; syncBar(); hover.hidden = true; pickSel(null); if (tw.h) glowPk(tw.h.pk); } const a = angAt(e); if (a == null || tw.a == null) { tw.a = a; return; } let d = a - tw.a; d -= Math.round(d / TAU) * TAU; tw.a = a; d *= spin().s; st.th += d; api.byHand += Math.abs(d); const n = performance.now(), q = Math.max(4, n - tw.t); tw.v += (d / q * 1000 - tw.v) * Math.min(1, q / 60); tw.t = n; });
  const endTurn = e => { if (!tw) return; const t = tw; tw = null; controls.enabled = true; canvas.style.cursor = ''; wake(); if (!t.moved) { const h = t.h; if (h) pickSel(h.pk, h.x, h.y); return; } glowPk(null); const v = performance.now() - t.t > 120 ? 0 : t.v; if (v > 4 && TYPES[st.idx].kind !== 'steam') { st.play = true; syncBar(); } else st.v = v; };
  addEventListener('pointerup', endTurn); addEventListener('pointercancel', endTurn);
  function glowPk(pk) { if (st.pick) return; for (const m of Object.values(cur.mats)) if (m.emissive) { const on = m.userData.pk === pk; m.emissive.copy(on ? glow : BLACK); m.emissiveIntensity = on ? 0.4 : 1; } }
  const BLACK = new THREE.Color(0);
  canvas.addEventListener('pointerdown', e => { wake(); if (e.button) return; const h = hit(e); if (h && TURN.has(h.pk)) { e.stopImmediatePropagation(); startTurn(e, h); } }, true);
  // 提示：橘色箭頭＋標籤，用過就收起來（和第 1–4 章相同）
  const ICON = { rot: '<path d="M19 12a7 7 0 1 1-2.2-5.1M17 3v4.2h-4.2"/>', y: '<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>', x: '<path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/>' };
  function hint(id, kind, tip, at, press) { const el = document.createElement('button'); el.type = 'button'; el.className = 'en-hand eg-h ' + kind; el.setAttribute('aria-label', tip); el.innerHTML = `<i aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[kind]}</svg></i><span>${tip}</span>`; el.style.visibility = 'hidden'; stage.appendChild(el); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); press(e); }); return { id, el, at, on: () => true }; }
  const hints = [hint('turn', 'rot', '拖著轉', () => { const c = pair ? center(pair[0].m.group) : center(cur.group); c.y += 0.62; return c; }, e => startTurn(e, null))]; hints[0].el.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); st.play = false; syncBar(); st.th += d * 0.12; api.byHand += 0.12; wake(); } });
  function drawHints() { const w = stage.clientWidth, h = stage.clientHeight; for (const q of hints) { const show = q.on() && cur, p = show && q.at(); let s = null; if (p) { v3.copy(p).project(camera); if (v3.z < 1) s = [Math.round((v3.x + 1) / 2 * w), Math.round((1 - v3.y) / 2 * h)]; } const vis = s && s[1] > 20 && s[1] < h - 70 ? 'visible' : 'hidden'; if (q.vis !== vis) { q.vis = vis; q.el.style.visibility = vis; } const u = !!usedH[q.id]; if (q.u !== u) { q.u = u; q.el.classList.toggle('used', u); } if (s) { const t = `translate(${s[0]}px, ${s[1]}px)`; if (q.tr !== t) { q.tr = t; q.el.style.transform = t; } } } }
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; } down = null;
    const h = hit(e); pickSel(h ? h.pk : null, h && h.x, h && h.y); hover.hidden = true; });
  let hvT = 0, hvPk = null;
  canvas.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') { hover.hidden = true; return; } const now = performance.now(); if (now - hvT < 60) return; hvT = now;
    const h = hit(e), t = h && TURN.has(h.pk) ? h.pk : null; canvas.style.cursor = t ? 'grab' : h ? 'pointer' : ''; hover.hidden = !h; if (t !== hvPk) { hvPk = t; glowPk(t); wake(); }
    if (h) { hover.textContent = PARTS[h.pk][0]; hover.style.transform = `translate(${h.x + 12}px, ${h.y - 26}px)`; } });
  canvas.addEventListener('pointerleave', () => { hover.hidden = true; canvas.style.cursor = ''; });

  // ---------- 說明欄 ----------
  const q = id => info.querySelector('#' + id);
  function render() {
    const T = TYPES[st.idx], n = TYPES.length, m = cur, multi = m.cyls && m.cyls.length > 1;
    const pick = set.length > 1 ? `<div class="seg en-seg eg-pick" role="group" aria-label="選擇引擎型式" style="grid-template-columns:repeat(${set.length},1fr)">${set.map(i => `<button type="button" data-e="${i}" aria-pressed="${i === st.idx}">${TYPES[i].s}</button>`).join('')}</div>` : '';
    const lg = m.legend.map(k => `<span style="--c:${PH[k]}">${PH_NAME[k]}</span>`).join('');
    const box = info.querySelector('#eg-body'); if (!box) return;
    // 只有一種的步驟（二行程、轉子、蒸汽機），兩段文字寫在 engine-ch5.js；有得選的，第二段跟著型號換
    box.innerHTML = `${set.length > 1 ? `<p>${T.say}</p>${pick}` : ''}
        <h4 class="eg-h" style="margin-top:14px">${T.kind === 'steam' ? '進汽時序' : T.kind === 'rotary' ? '三個工作室的行程' : multi ? '曲柄排列與點火時序' : '行程時序'}</h4>
        <div class="eg-tm${m.cyls ? '' : ' nocrank'}">${m.cyls ? '<canvas id="eg-crank" aria-label="曲柄前視圖：曲柄銷位置與缸排方向"></canvas>' : ''}<canvas id="eg-tl"${m.cyls ? '' : ` style="height:${26 + m.rows.length * 17}px"`} aria-label="各缸行程時序；可拖曳轉動曲軸"></canvas></div>
        <div class="legend-row eg-lg">${lg}<span class="eg-cur">▏ 目前曲軸角</span></div>
        ${api.why || ''}
        ${window.ADV.box(`<p>${T.lead}</p><ul class="simple small">${T.facts.map(([l, v]) => `<li>${l}：${v}</li>`).join('')}${T.pts.map(p => `<li>${p}</li>`).join('')}<li>${T.kind === 'rotary' ? '時序圖橫軸為偏心軸轉角（轉子轉 1 圈 = 1080°）' : '時序圖橫軸為曲軸轉角'}，可以直接拖動。</li></ul>`, '進階：構造、運作與實例')}
        <p class="small muted en-src">來源：${T.src.map(k => SRC[k]).join('；')}；3D 為示意比例，非特定機型尺寸</p>`;
    if (window.PANEL && window.PANEL.more) window.PANEL.more(box);   // 補充與來源收進「更多」
    box.querySelectorAll('[data-e]').forEach(b => b.addEventListener('click', () => show(+b.dataset.e)));
    // 時序圖拖曳：設定曲軸角並暫停
    const tl = q('eg-tl');
    const scrub = e => { const r = tl.getBoundingClientRect(), L = 46; const u = Math.max(0, Math.min(1, (e.clientX - r.left - L) / (r.width - L - 6)));
      st.th = u * cur.span * DEG; if (st.play) { st.play = false; syncBar(); } };
    tl.addEventListener('pointerdown', e => { tl.setPointerCapture(e.pointerId); scrub(e); tl.onpointermove = scrub; });
    tl.addEventListener('pointerup', () => { tl.onpointermove = null; });
    drawPanel();
  }
  // 2D 畫布
  function prep(c) { const dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return null;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    return { g, w, h, ink: cs.getPropertyValue('--ink').trim() || '#17202b', muted: cs.getPropertyValue('--muted').trim() || '#5b6573', line: cs.getPropertyValue('--line').trim() || '#e1e4e9' }; }
  const tlCache = {};
  function drawPanel() {
    const m = cur, deg = st.th / DEG, span = m.span, x0 = mod(deg, span);
    const tl = q('eg-tl'); if (!tl || !tl.offsetParent) return;
    const c = prep(tl); if (!c) return; const { g, w, h, ink, muted, line } = c, L = 46, R = w - 6, rows = m.rows, rh = Math.min(16, (h - 18) / rows.length), top = 2;
    const X = a => L + a / span * (R - L);
    // 各列的行程色帶（每 3° 取樣，快取）
    const key = st.idx;
    if (!tlCache[key]) tlCache[key] = rows.map(r => { const segs = []; let p = null, a0 = 0; for (let a = 0; a <= span; a += 3) { const ph = m.phaseAt(r, a * DEG); if (ph !== p) { if (p) segs.push([a0, a, p]); p = ph; a0 = a; } } segs.push([a0, span, p]); return segs; });
    g.font = '10px "IBM Plex Mono", monospace'; g.textBaseline = 'middle';
    const firing = firingNow();
    rows.forEach((r, i) => { const y = top + i * rh;
      g.fillStyle = r.c && r.c.n === firing ? ink : muted; g.textAlign = 'right'; g.fillText(r.c && !r.cc ? '#' + r.label : r.label, L - 6, y + rh / 2);
      for (const [a, b, ph] of tlCache[key][i]) { g.fillStyle = PH[ph] || PH.idle; g.fillRect(X(a), y + 1, X(b) - X(a), rh - 2); } });
    g.strokeStyle = line; g.lineWidth = 1; g.textAlign = 'center'; g.fillStyle = muted;
    const tick = span === 1080 ? 270 : span === 720 ? 180 : 90;
    for (let a = 0; a <= span; a += tick) { g.beginPath(); g.moveTo(X(a), top); g.lineTo(X(a), top + rows.length * rh + 3); g.stroke(); g.fillText(a + '°', Math.min(R - 12, Math.max(L + 8, X(a))), h - 7); }
    g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(X(x0), 0); g.lineTo(X(x0), top + rows.length * rh + 4); g.stroke();
    // 曲柄前視圖
    const cc = q('eg-crank');
    if (cc && m.cyls) { const k = prep(cc); if (k) { const { g: G2, w: W, h: H } = k, cx = W / 2, cy = H / 2 + 4, Rr = Math.min(W, H) * 0.26;
      const P = a => [cx + Math.sin(a) * Rr, cy - Math.cos(a) * Rr];
      G2.setLineDash([3, 3]); G2.strokeStyle = muted; G2.lineWidth = 1;
      const banks = [...new Set(m.cyls.map(c => Math.round(c.a / DEG)))];
      for (const b of banks) { const [x, y] = P(b * DEG); G2.beginPath(); G2.moveTo(cx, cy); G2.lineTo(cx + (x - cx) * 1.5, cy + (y - cy) * 1.5); G2.stroke(); }
      G2.setLineDash([]); G2.strokeStyle = line; G2.beginPath(); G2.arc(cx, cy, Rr, 0, TAU); G2.stroke();
      G2.font = '10px "IBM Plex Mono", monospace'; G2.textAlign = 'center'; G2.textBaseline = 'middle';
      for (const pk in m.pins) { const p = m.pins[pk], a = st.th + p.phi, [x, y] = P(a);
        G2.strokeStyle = ink; G2.lineWidth = 2.5; G2.beginPath(); G2.moveTo(cx, cy); G2.lineTo(x, y); G2.stroke();
        const fire = p.cs.some(c => c.n === firing); G2.fillStyle = fire ? PH.pow : '#fff'; G2.beginPath(); G2.arc(x, y, 9, 0, TAU); G2.fill(); G2.lineWidth = 1.2; G2.stroke();
        const [lx, ly] = [cx + (x - cx) * 1.42, cy + (y - cy) * 1.42]; G2.fillStyle = ink; G2.fillText(p.cs.map(c => c.n).join('·'), lx, ly); }
      G2.fillStyle = ink; G2.beginPath(); G2.arc(cx, cy, 3, 0, TAU); G2.fill();
      G2.fillStyle = muted; G2.textAlign = 'left'; G2.fillText('前視', 4, 9); } }
    info.querySelectorAll('.eg-fo i').forEach(e => e.classList.toggle('on', +e.dataset.n === firing));
    return firing;
  }
  const mod = (a, b) => ((a % b) + b) % b;
  // 目前（最近一次）點火的缸：動力行程開始後經過時間最短的那一缸
  function firingNow() { const m = cur; if (!m.cyls) return null; const cyc = m.span * DEG; let best = null, bd = 1e9;
    for (const c of m.cyls) { const d = mod(st.th - c.F, cyc); if (d < bd) { bd = d; best = c.n; } } return best; }

  // ---------- 迴圈、尺寸、連結 ----------
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); kit.outlineMat.uniforms.res.value.set(w, h); }
  new ResizeObserver(resize).observe(stage); resize();
  // ---------- 並排比較（同排氣量：每缸縮小成 1/n 的容積） ----------
  let pair = null; const twins = new Set();
  function compare(a, b) { want++; wait.hidden = true; for (const k in cache) scene.remove(cache[k].group); pair = null; st.idx = a; cur = model(a); const ms = [a, b].map(i => model(i)), out = []; let x = 0; const info2 = [];
    ms.forEach((m, k) => { if (k && a === b) return; const n = m.cyls.length, s = Math.cbrt(4 / n), bb = m.bounds, w = (bb.max.x - bb.min.x) * s; m.group.scale.setScalar(s); m.group.visible = true; scene.add(m.group); m.setCut(st.cut); out.push({ m, s, w, n }); });
    const gap = 1.3, W = out.reduce((t, o) => t + o.w, 0) + gap * (out.length - 1); x = -W / 2; for (const o of out) { const bb = o.m.bounds; o.m.group.position.set(x - bb.min.x * o.s, -bb.min.y * o.s, -(bb.min.z + bb.max.z) / 2 * o.s); x += o.w + gap; const z = bb.getSize(new THREE.Vector3()); o.L = o.w; o.B = z.z * o.s; o.H = z.y * o.s; }
    pair = out; kit.outlineMat.visible = false; lab.innerHTML = ''; labs = out.map((o, k) => { const d = document.createElement('div'); d.className = 'slab eg-cn'; d.textContent = TYPES[k ? b : a].s; lab.appendChild(d); const an = new THREE.Object3D(); an.position.set((o.m.bounds.min.x + o.m.bounds.max.x) / 2, o.m.bounds.max.y + 0.4, 0); o.m.group.children.filter(c => c.userData.an).forEach(c => o.m.group.remove(c)); an.userData.an = 1; o.m.group.add(an); return { el: d, obj: an, n: -1 }; });
    const H = Math.max(...out.map(o => o.H)); lamp.fit([0, H / 2, 0], Math.max(W, H) * 0.6); for (const o of out) twins.add(o.m.group); const asp = camera.aspect || 1, f = Math.tan(camera.fov * DEG / 2), d = Math.max(H / 2 / f, W / 2 / (f * asp)) * 1.25, t = new THREE.Vector3(0, H * 0.46, 0), p = t.clone().add(new THREE.Vector3(-0.42, 0.36, 1).normalize().multiplyScalar(d)); tween = { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p, t };
    return out.map(o => ({ L: o.L, B: o.B, H: o.H, n: o.n, fires: o.m.cyls.map(c => c.F / DEG) })); }
  const clock = new THREE.Clock(); let pT = 0;
  const tick = dt => {
    renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1);
    if (st.play) st.th += dt * st.rpm / 60 * TAU; else if (st.v && !tw) { st.th += st.v * dt; st.v *= Math.exp(-dt * 1.1); if (Math.abs(st.v) < 0.05) st.v = 0; }
    if (api.each) api.each(dt);
    if (!cur) return; if (pair) pair.forEach(o => o.m.update(st.th, st.play || st.v || tw ? dt : 0, camera)); else cur.update(st.th, st.play || st.v || tw ? dt : 0, camera);
    if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
      camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
    controls.update(); renderer.render(scene, camera); drawHints();
    let f = null; if (pair) { drawLabels(-9); return; } if ((pT += dt) > 0.05 || !st.play) { pT = 0; f = drawPanel(); } else f = firingNow();
    drawLabels(f);
  };
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (document.hidden || !active() || api.frozen || !(st.play || st.v || tw || tween || performance.now() - wakeT < 1300)) return; tick(dt); });   // 停著、沒人碰就不畫
  for (const [e, t] of [[stage, 'pointerdown'], [stage, 'wheel'], [stage, 'click'], [stage, 'input'], [info, 'pointerdown'], [info, 'input'], [info, 'click'], [window, 'resize'], [document, 'visibilitychange']]) e.addEventListener(t, wake, { passive: true, capture: true }); stage.addEventListener('pointermove', e => { if (e.buttons) wake(); }, { passive: true }); info.addEventListener('pointermove', e => { if (e.buttons) wake(); }, { passive: true }); new MutationObserver(wake).observe(document.documentElement, { attributes: true }); new ResizeObserver(wake).observe(stage);
  const api = { find: L => { const o = []; for (const m of pair ? pair.map(p => p.m) : [cur]) m.group.traverse(x => { if (x.isMesh && !x.userData.outline && !x.userData.ghost && L.includes(x.userData.pk) && visible(x)) o.push(x); }); return o; }, byHand: 0, each: null, st, hints, hint, used: usedH, THREE, px(p) { const q = p.clone().project(camera), r = canvas.getBoundingClientRect(); return [(q.x + 1) / 2 * r.width + r.left, (1 - q.y) / 2 * r.height + r.top]; }, wake, scene, boxC, syncBar, phases: () => cur.rows.filter(r => !r.cc).map(r => cur.phaseAt(r, st.th)), get turning() { return !!tw; }, renderer, setCut(on) { st.cut = on; if (cur) cur.setCut(on); syncBar(); }, show(list, i, instant) { set = list; show(i, instant); }, compare, tick, resize: () => { resize(); if (cur && !pair) frame(true); }, get th() { return st.th; }, set th(v) { st.th = v; }, get idx() { return st.idx; }, get cur() { return cur; }, frozen: false, view(p, t) { tween = null; camera.position.set(...p); controls.target.set(...t); controls.update(); } };
  return api;
}
