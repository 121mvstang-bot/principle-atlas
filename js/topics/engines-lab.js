// 原理圖鑑｜引擎種類（#engines）：程序化 3D 引擎圖鑑
// 一個 3D 舞台，切換型號時換模型（模型第一次用到才建立、之後快取）；舞台下方是播放、轉速、剖切、重設視角；點零件顯示名稱。
// 說明欄：型號選單（分組）、說明、結果卡、點火時序（曲柄前視圖＋各缸行程時序，可拖曳時序圖轉動曲軸）、重點、來源。
// 模型：js/topics/engines-models.js；文字：js/topics/engines-data.js；網址 #engines、data-goto="engines:N"（N = TYPES 索引）。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limitZoom } from './zoom-limit.js?v=1160';
import { evenLights, contactShadow } from './mach-light.js?v=1160';
import { makeKit, recip, steam, rotary, SPECS, PARTS, PH, PH_NAME, TAU, DEG } from './engines-models.js?v=1160';
import { TYPES, SRC } from './engines-data.js?v=1160';

const $ = id => document.getElementById(id);
const canvas = $('egcanvas'), stage = canvas && canvas.parentElement, info = $('eginfo');
if (canvas && info) init();

function init() {
  const active = () => document.body.dataset.view === 'engines';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 型號選單的分組（索引對應 TYPES）
  const GROUPS = [['外燃與內燃', [0, 1]], ['行程', [2]], ['汽缸數與排列', [3, 4, 5, 6, 7]], ['轉子', [8]]];

  // ---------- 渲染器、燈光、鏡頭 ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  evenLights(scene);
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
    const m = T.kind === 'steam' ? steam(kit) : T.kind === 'rotary' ? rotary(kit) : recip(kit, SPECS[T.spec]);
    const b = m.bounds, size = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
    // 地面柔和陰影（轉子引擎直立，陰影放在殼體下方）
    contactShadow(m.group, { x: ctr.x, y: b.min.y - 0.05, z: ctr.z, w: size.x * 1.5 + 1, d: size.z * 1.5 + 1, opacity: 0.9 });
    m.center = ctr; m.radius = size.length() / 2;
    return (cache[i] = m);
  }
  const VIEW = { steam: [1, 0.8, 0.45], rotary: [0.25, 0.2, 1], recip: [-0.9, 0.55, 1.2], boxer: [-0.7, 0.95, 1.1] };
  let tween = null;
  function frame(instant) {
    const T = TYPES[st.idx], d = VIEW[T.spec === 'boxer' ? 'boxer' : T.kind] || VIEW.recip, m = cur;
    const dir = new THREE.Vector3(...d).normalize(), asp = camera.aspect || 1;
    const fit = m.radius / Math.sin(camera.fov * DEG / 2) * (asp < 1 ? 1.15 / Math.max(asp, 0.55) : 1.05);
    const p = m.center.clone().add(dir.multiplyScalar(fit)), t = m.center.clone();
    if (instant) { camera.position.copy(p); controls.target.copy(t); tween = null; }
    else tween = { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p, t };
  }
  function show(i, instant) {
    st.idx = Math.max(0, Math.min(TYPES.length - 1, i));
    if (cur) scene.remove(cur.group);
    cur = model(st.idx); scene.add(cur.group); cur.setCut(st.cut);
    pickSel(null); buildLabels(); frame(instant);
    const sub = $('eg-sub'); if (sub) sub.textContent = TYPES[st.idx].t;
    render();
  }

  // ---------- 舞台工具列：播放、轉速、剖切、重設視角 ----------
  const bar = document.createElement('div'); bar.className = 'eg-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '動畫控制');
  bar.innerHTML = `<button type="button" class="tool-btn eg-play" aria-pressed="${!st.play}"></button>
    <label class="eg-rpm"><span>轉速</span><input type="range" min="6" max="240" step="2" value="${st.rpm}" aria-label="轉速（慢動作）"><output></output></label>
    <button type="button" class="tool-btn eg-cut" aria-pressed="true" title="剖開汽缸、缸蓋與曲軸箱，看內部運動">剖切</button>
    <button type="button" class="tool-btn eg-reset" title="回到這個型號的預設視角">⟲<span class="eg-lbl"> 重設視角</span></button>`;
  stage.appendChild(bar);
  const bPlay = bar.querySelector('.eg-play'), rpmIn = bar.querySelector('input'), rpmOut = bar.querySelector('output'), bCut = bar.querySelector('.eg-cut');
  const syncBar = () => { bPlay.textContent = st.play ? '❚❚ 暫停' : '▶ 播放'; bPlay.setAttribute('aria-pressed', String(!st.play));
    rpmOut.textContent = st.rpm + ' rpm'; bCut.setAttribute('aria-pressed', String(st.cut)); bCut.textContent = st.cut ? '✓ 剖切' : '剖切'; };
  bPlay.addEventListener('click', () => { st.play = !st.play; syncBar(); });
  rpmIn.addEventListener('input', () => { st.rpm = +rpmIn.value; if (!st.play) st.play = true; syncBar(); });
  bCut.addEventListener('click', () => { st.cut = !st.cut; if (cur) cur.setCut(st.cut); pickSel(null); syncBar(); });
  bar.querySelector('.eg-reset').addEventListener('click', () => frame(false));
  syncBar();
  const note = document.createElement('div'); note.className = 'eg-note'; note.textContent = '慢動作：實際引擎怠速約 600–900 rpm（估計值）'; stage.appendChild(note);

  // ---------- 缸號標籤 ----------
  const lab = document.createElement('div'); lab.className = 'stage-labels eg-labels'; stage.appendChild(lab);
  let labs = [];
  function buildLabels() { lab.innerHTML = ''; labs = (cur.labels || []).map(l => { const d = document.createElement('div'); d.className = 'slab eg-cn'; d.textContent = l.text; lab.appendChild(d); return { el: d, obj: l.obj, n: +l.text }; }); }
  const v3 = new THREE.Vector3();
  function drawLabels(firing) {
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const l of labs) { l.obj.getWorldPosition(v3); v3.project(camera);
      const on = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1; l.el.style.display = on ? '' : 'none'; if (!on) continue;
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
    for (const h of ray.intersectObject(cur.group, true)) { const o = h.object;
      if (!o.isMesh || o.userData.outline || !o.userData.pk || !PARTS[o.userData.pk] || o.userData.ghost || !visible(o)) continue;
      return { pk: o.userData.pk, x: e.clientX - r.left, y: e.clientY - r.top }; }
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
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; } down = null;
    const h = hit(e); pickSel(h ? h.pk : null, h && h.x, h && h.y); hover.hidden = true; });
  let hvT = 0;
  canvas.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') { hover.hidden = true; return; } const now = performance.now(); if (now - hvT < 60) return; hvT = now;
    const h = hit(e); canvas.style.cursor = h ? 'pointer' : ''; hover.hidden = !h;
    if (h) { hover.textContent = PARTS[h.pk][0]; hover.style.transform = `translate(${h.x + 12}px, ${h.y - 26}px)`; } });
  canvas.addEventListener('pointerleave', () => { hover.hidden = true; canvas.style.cursor = ''; });

  // ---------- 說明欄 ----------
  const q = id => info.querySelector('#' + id);
  function render() {
    const T = TYPES[st.idx], n = TYPES.length, m = cur, multi = m.cyls && m.cyls.length > 1;
    const pick = GROUPS.map(([g, ids]) => `<div class="eg-g"><span class="eg-gl">${g}</span><div class="eg-gb">${ids.map(i => `<button type="button" data-e="${i}" aria-pressed="${i === st.idx}">${TYPES[i].s}</button>`).join('')}</div></div>`).join('');
    const lg = m.legend.map(k => `<span style="--c:${PH[k]}">${PH_NAME[k]}</span>`).join('');
    info.innerHTML = `<div class="ph"><div class="eyebrow">陸上動力 · 引擎種類</div><h2>引擎種類</h2>
      <div class="eg-pick" role="group" aria-label="選擇引擎型式">${pick}</div></div>
      <div class="step-body"><div class="step-k">${st.idx + 1}／${n}</div><h3>${T.t}</h3><p class="eg-sub">${T.sub}</p>
        <p>${T.lead}</p>
        <div class="res">${T.facts.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
        <h4 class="eg-h">${T.kind === 'steam' ? '進汽時序' : T.kind === 'rotary' ? '三個工作室的行程' : multi ? '曲柄排列與點火時序' : '行程時序'}</h4>
        <div class="eg-tm${m.cyls ? '' : ' nocrank'}">${m.cyls ? '<canvas id="eg-crank" aria-label="曲柄前視圖：曲柄銷位置與缸排方向"></canvas>' : ''}<canvas id="eg-tl" aria-label="各缸行程時序；可拖曳轉動曲軸"></canvas></div>
        <div class="legend-row eg-lg">${lg}<span class="eg-cur">▏ 目前曲軸角</span></div>
        ${multi ? `<div class="eg-fo" aria-label="點火順序">${m.rows.map(r => `<i data-n="${r.c.n}">${r.c.n}</i>`).join('<b>→</b>')}</div>` : ''}
        <p class="small muted eg-tip">${T.kind === 'rotary' ? '橫軸為偏心軸轉角（轉子轉 1 圈 = 1080°）' : '橫軸為曲軸轉角'}；在時序圖上拖曳可轉動曲軸。</p>
        <ul class="simple">${T.pts.map(p => `<li>${p}</li>`).join('')}</ul>
        <p class="small muted tr-ctl-src">來源：${T.src.map(k => SRC[k]).join('；')}；3D 為示意比例，非特定機型尺寸。</p></div>
      <div class="step-nav"><button type="button" class="tool-btn" id="eg-prev" ${st.idx ? '' : 'disabled'}>← ${st.idx ? TYPES[st.idx - 1].s : '上一個'}</button>
        <button type="button" class="tool-btn primary" id="eg-next" ${st.idx < n - 1 ? '' : 'disabled'}>${st.idx < n - 1 ? `下一個：${TYPES[st.idx + 1].s} →` : '最後一個'}</button></div>`;
    info.querySelectorAll('[data-e]').forEach(b => b.addEventListener('click', () => show(+b.dataset.e)));
    q('eg-prev').addEventListener('click', () => show(st.idx - 1)); q('eg-next').addEventListener('click', () => show(st.idx + 1));
    // 時序圖拖曳：設定曲軸角並暫停
    const tl = q('eg-tl');
    const scrub = e => { const r = tl.getBoundingClientRect(), L = 46; const u = Math.max(0, Math.min(1, (e.clientX - r.left - L) / (r.width - L - 6)));
      st.th = u * cur.span * DEG; if (st.play) { st.play = false; syncBar(); } };
    tl.addEventListener('pointerdown', e => { tl.setPointerCapture(e.pointerId); scrub(e); tl.onpointermove = scrub; });
    tl.addEventListener('pointerup', () => { tl.onpointermove = null; });
    const ab = info.querySelector('.eg-gb [aria-pressed="true"]'), pk = info.querySelector('.eg-pick');   // 手機：型號列可左右滑，選中的捲到可見處
    if (ab && pk && pk.scrollWidth > pk.clientWidth) pk.scrollLeft = Math.max(0, ab.offsetLeft - pk.offsetLeft - pk.clientWidth / 2 + ab.offsetWidth / 2);
    info.scrollTop = 0; drawPanel();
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
  function takeLink() { if (!active()) return; const p = window.LINK && window.LINK.take('engines');
    if (p && p.step != null) show(+p.step || 0, true); else if (!cur) show(st.idx, true); else { resize(); frame(true); } }
  addEventListener('hashchange', () => setTimeout(takeLink, 0));
  show(st.idx, true); takeLink();
  const clock = new THREE.Clock(); let pT = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (document.hidden || !active()) return;
    renderer.setClearColor(document.documentElement.dataset.mode === 'dark' ? 0x161b22 : 0xffffff, 1);
    if (st.play) st.th += dt * st.rpm / 60 * TAU;
    cur.update(st.th, st.play ? dt : 0, camera);
    if (tween) { tween.k = Math.min(1, tween.k + dt / 0.9); const e = 1 - Math.pow(1 - tween.k, 3);
      camera.position.lerpVectors(tween.p0, tween.p, e); controls.target.lerpVectors(tween.t0, tween.t, e); if (tween.k >= 1) tween = null; }
    controls.update(); renderer.render(scene, camera);
    let f = null; if ((pT += dt) > 0.05 || !st.play) { pT = 0; f = drawPanel(); } else f = firingNow();
    drawLabels(f);
  });
}
