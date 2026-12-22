// 原理圖鑑｜3.2 無刷馬達：爆炸圖（12/14 新增）
// 工具列「爆炸圖」把外轉子無刷馬達（EMAX ECOII 2807，12N14P）沿轉軸拆開，每個零件標名稱。
// 零件在其他解說頁有講到的，標籤與右側零件表可點，跳到那一頁（LINK.go）；沒有對應頁的只顯示名稱（虛線框）。
// 這裡另建一顆「完整、未剖開」的馬達；原本的剖面模型（models.bldc）在爆炸圖模式中隱藏。
// 由 motor-lab.js 呼叫 initExplode(ctx)，ctx 帶入場景、鏡頭、共用材質與工具函式。
import * as THREE from 'three';

// 對應解說頁：view = 路由名稱，p = LINK.go 的參數，t = 顯示在按鈕上的名稱
const GO = {
  bldc0: { view: 'motor', p: { type: 'bldc', step: 0 }, t: '3.2 無刷馬達 · 步驟 1 從有刷到無刷' },
  bldc1: { view: 'motor', p: { type: 'bldc', step: 1 }, t: '3.2 無刷馬達 · 步驟 2 三相繞組' },
  spec: { view: 'drone', p: { open: 'motor:M1', tab: 'spec' }, t: '無人機 · 馬達說明欄「規格」（定子尺寸）' },
  esc0: { view: 'esc', p: { step: 0 }, t: '4 電子調速器 · 步驟 1 角色與架構' },
};

export function initExplode(X) {
  const { scene, camera, canvas, stage, info, tools, M, toon, C, RW, EM, extrude, sector, cyl, reduceMotion } = X;
  const TAU = Math.PI * 2, H = 0.15;
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const parts = [];
  // def：id、名稱、英文、說明、連結；y0 組裝位置、y1 展開位置（轉軸方向）；r、ay 為標籤錨點（距軸半徑、相對高度）；side 標籤在左或右
  function part(def, build) {
    const g = new THREE.Group(); g.position.y = def.y0; root.add(g); build(g);
    const mats = []; g.traverse(o => { o.userData.part = def.id; if (o.material && o.material.isMeshToonMaterial && !mats.includes(o.material)) mats.push(o.material); });
    const p = Object.assign({ g, mats, rad: [] }, def); parts.push(p); return p;
  }
  const ring = (r1, r2, h, col, seg = 48) => M(extrude(sector(r1, r2, 0, TAU, seg), h), col);

  // 1 槳螺帽
  part({ id: 'nut', name: '槳螺帽', en: 'Prop nut', desc: '把螺旋槳壓緊在轉子外殼上，跟著轉子一起轉；多用尼龍防鬆螺帽。', y0: 0.16, y1: 1.24, r: 0.05, ay: 0.03, side: 'R' }, g => {
    const n = M(new THREE.CylinderGeometry(0.047, 0.047, 0.035, 6), '#8d96a3'); n.position.y = 0.03; g.add(n);
    const w = M(cyl(0.052, 0.01, 32), '#a7b0ba'); w.position.y = 0.005; g.add(w);
  });
  // 2 轉軸
  part({ id: 'shaft', name: '轉軸', en: 'Shaft', desc: '固定在外殼上、與轉子一起轉，穿過兩顆軸承；上端有螺紋鎖螺旋槳。', y0: 0.02, y1: 0.97, r: 0.03, ay: 0.08, side: 'L' }, g => {
    g.add(M(cyl(0.0235, 0.38, 20), C.shaft));
    const th = M(cyl(0.0245, 0.07, 20), '#8d96a3'); th.position.y = 0.15; g.add(th);
    const groove = M(cyl(0.025, 0.008, 20), C.dark, false); groove.position.y = -0.165; g.add(groove);
  });
  // 3 轉子外殼（含背鐵與上蓋）
  part({ id: 'bell', name: '轉子外殼', en: 'Rotor bell', desc: '外轉子馬達的外殼就是轉子，與磁鐵一起轉動；磁鐵背面的鋼環（背鐵，back iron）提供磁通回路，上蓋的鏤空幫助散熱。', go: 'bldc0', y0: 0, y1: 0.58, r: 0.96 * RW, ay: 0.06, side: 'R' }, g => {
    const shell = ring(0.89 * RW, 0.96 * RW, 0.2, C.dark, 72); shell.position.y = -0.1; g.add(shell);
    const cap = new THREE.Shape(); cap.absarc(0, 0, 0.96 * RW, 0, TAU, false);
    for (let k = 0; k < 6; k++) {
      const a0 = k * Math.PI / 3 + 0.2, a1 = (k + 1) * Math.PI / 3 - 0.2, r1 = 0.36 * RW, r2 = 0.8 * RW, h = new THREE.Path();
      for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; i ? h.lineTo(Math.cos(a) * r2, Math.sin(a) * r2) : h.moveTo(Math.cos(a) * r2, Math.sin(a) * r2); }
      for (let i = 8; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 8; h.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
      h.closePath(); cap.holes.push(h);
    }
    const ch = new THREE.Path(); ch.absarc(0, 0, 0.026, 0, TAU, true); cap.holes.push(ch);
    const c = M(extrude(cap, 0.025), C.dark); c.position.y = 0.1; g.add(c);
    const hub = ring(0.026, 0.06, 0.035, '#7b8593', 32); hub.position.y = 0.125; g.add(hub);
  });
  // 4 永久磁鐵 ×14
  part({ id: 'mag', name: '永久磁鐵 ×14', en: 'Magnets (14P)', desc: '釹鐵硼（NdFeB）弧形磁鐵，N、S 交錯貼在外殼內壁，14 顆即 7 對極。', go: 'bldc1', y0: 0, y1: 0.32, r: 0.89 * RW, ay: 0.03, side: 'L' }, g => {
    const mw = Math.PI / 7;
    for (let k = 0; k < 14; k++) { const a = k * mw, m = M(extrude(sector(0.79 * RW, 0.88 * RW, a - mw * 0.46, a + mw * 0.46, 8), H + 0.02), k % 2 ? EM.N_COL : EM.S_COL); m.position.y = -(H + 0.02) / 2; g.add(m); }
  });
  // 5、10 軸承
  const bearing = g => { g.add(ring(0.036, 0.045, 0.03, C.steel, 32)); g.add(ring(0.03, 0.036, 0.03, C.dark, 32)); g.add(ring(0.0235, 0.03, 0.03, C.steel, 32)); };
  part({ id: 'brgU', name: '上軸承', en: 'Ball bearing', desc: '滾珠軸承（ball bearing）支撐轉軸；上下各一顆，是無刷馬達唯一會磨耗的零件。', go: 'bldc0', y0: 0.05, y1: 0.15, r: 0.045, ay: 0.015, side: 'R' }, bearing);
  // 6 定子線圈（12 組，三相）：展開時沿各自的齒往外滑出
  const W = EM.windTeeth(12, 7), TW = 2 * Math.PI / 12, half = TW * 0.13, tw = TW * 0.42;
  const coilP = part({ id: 'coil', name: '定子線圈', en: 'Windings (A/B/C)', desc: '漆包銅線繞在 12 個齒上，分 A、B、C 三相（顏色）；電子調速器依序通電，產生旋轉磁場拉著磁鐵轉。', go: 'bldc1', y0: 0, y1: 0, r: 1.0 * RW, ay: 0.06, side: 'R' }, g => {
    const cw = 2 * 0.5 * RW * Math.sin(TW * 0.30) + 0.09 * RW, nw = 2 * 0.45 * RW * Math.sin(half) + 0.006, ch = H + 0.03;
    const cs = new THREE.Shape(); cs.moveTo(-cw / 2, -ch / 2); cs.lineTo(cw / 2, -ch / 2); cs.lineTo(cw / 2, ch / 2); cs.lineTo(-cw / 2, ch / 2); cs.closePath();
    const ho = new THREE.Path(); ho.moveTo(-nw / 2, -H / 2); ho.lineTo(-nw / 2, H / 2); ho.lineTo(nw / 2, H / 2); ho.lineTo(nw / 2, -H / 2); ho.closePath(); cs.holes.push(ho);
    const geo = new THREE.ExtrudeGeometry(cs, { depth: 0.26 * RW, bevelEnabled: false }); geo.rotateY(Math.PI / 2); geo.translate(0.37 * RW, 0, 0);
    for (let k = 0; k < 12; k++) { const s = new THREE.Group(); s.rotation.y = W[k].phi; s.add(M(geo, EM.PH_COL[W[k].x])); g.add(s); }
  });
  coilP.g.children.forEach(s => coilP.rad.push(s));
  // 7 定子鐵芯（12 齒，矽鋼片疊片；中央孔套在底座的軸承座管上）
  part({ id: 'core', name: '定子鐵芯', en: 'Stator core', desc: '薄矽鋼片疊成，減少渦流損失；12 個齒承載線圈。直徑與高度決定扭力，2807 即 28 mm × 7 mm。', go: 'spec', y0: 0, y1: 0, r: 0.2 * RW, ay: H / 2, side: 'L' }, g => {
    const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    const tooth = new THREE.Shape(); tooth.moveTo(...pol(0.29 * RW, -half * 1.1)); tooth.lineTo(...pol(0.66 * RW, -half)); tooth.lineTo(...pol(0.66 * RW, -tw));
    tooth.lineTo(...pol(0.72 * RW, -tw)); for (let i = 1; i <= 10; i++) tooth.lineTo(...pol(0.72 * RW, -tw + 2 * tw * i / 10));
    tooth.lineTo(...pol(0.66 * RW, tw)); tooth.lineTo(...pol(0.66 * RW, half)); tooth.lineTo(...pol(0.29 * RW, half * 1.1)); tooth.closePath();
    const tg = extrude(tooth, H);
    const y = ring(0.058, 0.30 * RW, H, C.steel, 48); y.position.y = -H / 2; g.add(y);
    for (let k = 0; k < 12; k++) { const t = M(tg, C.steel); t.position.y = -H / 2; t.rotation.y = W[k].phi; g.add(t); }
  });
  // 8 底座（含軸承座管與鎖機臂的螺絲孔）＋ 9 馬達線
  part({ id: 'base', name: '底座', en: 'Base / mount', desc: '定子固定在中央的軸承座管上；底部的螺絲孔把馬達鎖在機臂的馬達座。', y0: -0.12, y1: -0.34, r: 0.27, ay: 0.012, side: 'R' }, g => {
    const plate = new THREE.Shape(); plate.absarc(0, 0, 0.27, 0, TAU, false);
    const hc = new THREE.Path(); hc.absarc(0, 0, 0.045, 0, TAU, true); plate.holes.push(hc);
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, hp = new THREE.Path(); hp.absarc(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.016, 0, TAU, true); plate.holes.push(hp); }
    g.add(M(extrude(plate, 0.025), '#7b8593'));
    const tube = ring(0.045, 0.058, 0.175, '#8d96a3', 32); tube.position.y = 0.025; g.add(tube);
  });
  part({ id: 'wire', name: '馬達線 ×3', en: 'Phase leads', desc: '三條線連到 A、B、C 三相繞組，另一端接電子調速器；任兩條對調，轉向就相反。', go: 'esc0', y0: -0.12, y1: -0.34, end: [-0.62, 0.0, 0.07], side: 'L' }, g => {
    [-0.035, 0, 0.035].forEach((z, i) => {
      const pts = [[-0.12, 0.045, z * 0.6], [-0.25, 0.035, z], [-0.38, 0.012, z * 1.4], [-0.6, -0.005, z * 2]].map(p => new THREE.Vector3(...p));
      g.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.011, 8, false), EM.PH_COL[i]));
      const tip = M(cyl(0.008, 0.04, 8), C.copper, false); tip.rotation.z = Math.PI / 2; tip.position.set(-0.62, -0.006, z * 2); g.add(tip);
    });
  });
  part({ id: 'brgL', name: '下軸承', en: 'Ball bearing', desc: '與上軸承相同，壓在軸承座管下端；轉軸穿過兩顆軸承才能平穩高速旋轉。', go: 'bldc0', y0: -0.11, y1: -0.5, r: 0.045, ay: 0.015, side: 'L' }, bearing);
  // 11 C 型扣環
  part({ id: 'clip', name: 'C 型扣環', en: 'Circlip', desc: '卡在轉軸下端的溝槽；螺旋槳的推力會把轉子往上拉，靠它擋住不讓轉子脫出。', y0: -0.15, y1: -0.63, r: 0.034, ay: 0.004, side: 'R' }, g => {
    g.add(M(extrude(sector(0.022, 0.034, 0.45, TAU - 0.45, 24), 0.008), C.dark));
  });

  // ---------- 狀態與動畫 ----------
  const st = { on: false, k: 0, want: 0, exiting: false, hover: null };
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function pose() {
    const e = ease(st.k);
    for (const p of parts) { p.g.position.y = p.y0 + (p.y1 - p.y0) * e; p.rad.forEach(s => { s.position.set(Math.cos(s.rotation.y) * 0.125 * e, 0, -Math.sin(s.rotation.y) * 0.125 * e); }); }
  }
  pose();

  // ---------- 工具列按鈕 ----------
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tool-btn'; btn.id = 'b-explode';
  btn.textContent = '爆炸圖'; btn.setAttribute('aria-pressed', 'false'); btn.title = '把馬達沿轉軸拆開，看每個零件';
  tools.insertBefore(btn, tools.firstChild);
  btn.addEventListener('click', () => st.on ? close() : open());

  // ---------- 標籤（引線＋名稱） ----------
  const layer = document.createElement('div'); layer.className = 'xp-layer'; layer.hidden = true;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); layer.appendChild(svg);
  stage.appendChild(layer);
  for (const p of parts) {
    const g = GO[p.go], el = document.createElement(g ? 'button' : 'div');
    el.className = 'xp-lab' + (g ? '' : ' nolink'); el.dataset.id = p.id;
    el.innerHTML = `<b>${p.name}</b><small>${p.en}</small>${g ? '<i aria-hidden="true">→</i>' : ''}`;
    if (g) { el.type = 'button'; el.title = '看解說：' + g.t; el.setAttribute('aria-label', `${p.name}：看解說，${g.t}`); el.addEventListener('click', () => follow(p)); }
    el.addEventListener('mouseenter', () => setHover(p.id)); el.addEventListener('mouseleave', () => setHover(null));
    el.addEventListener('focus', () => setHover(p.id)); el.addEventListener('blur', () => setHover(null));
    layer.appendChild(el); p.el = el;
    p.line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); p.dot.setAttribute('r', '2.5');
    svg.appendChild(p.line); svg.appendChild(p.dot);
  }
  const v = new THREE.Vector3(), c = new THREE.Vector3(), right = new THREE.Vector3();
  function drawLabels() {
    const show = st.on && st.k > 0.6 && !X.busy();
    layer.hidden = !show; if (!show) return;
    layer.style.opacity = Math.min(1, (st.k - 0.6) / 0.3);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0); right.y = 0; right.normalize();
    const proj = p3 => { p3.project(camera); return [(p3.x * 0.5 + 0.5) * w, (-p3.y * 0.5 + 0.5) * h, p3.z]; };
    const cx = proj(c.set(0, 0.3, 0))[0], col = { L: [], R: [] };
    for (const p of parts) {
      let a;
      if (p.end) { a = proj(p.g.localToWorld(v.set(...p.end))); }
      else { const y = p.g.position.y + p.ay, r = p.r + (p.rad.length ? 0.125 * ease(st.k) : 0); a = proj(v.set(0, y, 0).addScaledVector(right, p.side === 'L' ? -r : r)); }
      const side = p.end ? (a[0] < cx ? 'L' : 'R') : p.side;
      p._a = a; p._s = side; col[side].push(p);
    }
    for (const side of ['L', 'R']) {
      const L = col[side]; if (!L.length) continue;
      const sg = side === 'R' ? 1 : -1, ext = L.reduce((m, p) => sg > 0 ? Math.max(m, p._a[0]) : Math.min(m, p._a[0]), cx);
      const bw = Math.max(...L.map(p => p.el.offsetWidth)), bh = L[0].el.offsetHeight || 22;
      let x = ext + sg * 34; x = sg > 0 ? Math.min(x, w - 6 - bw) : Math.max(x, 6 + bw);
      L.sort((a, b) => a._a[1] - b._a[1]);
      let prev = -1e9; for (const p of L) { p._y = Math.max(p._a[1], prev + bh + 4); prev = p._y; }
      const over = prev + bh / 2 - (h - 4); if (over > 0) L.forEach(p => { p._y -= over; });
      for (let i = 1; i < L.length; i++) if (L[i]._y < L[i - 1]._y + bh + 4) L[i]._y = L[i - 1]._y + bh + 4;
      for (const p of L) {
        const [ax, ay] = p._a, ly = Math.max(bh / 2 + 2, p._y);
        p.el.style.transform = `translate(${sg > 0 ? x : x - p.el.offsetWidth}px, ${ly - bh / 2}px)`;
        p.line.setAttribute('d', `M${ax.toFixed(1)},${ay.toFixed(1)} L${(x - sg * 12).toFixed(1)},${ly.toFixed(1)} L${(x - sg * 2).toFixed(1)},${ly.toFixed(1)}`);
        p.dot.setAttribute('cx', ax.toFixed(1)); p.dot.setAttribute('cy', ay.toFixed(1));
      }
    }
  }

  // ---------- 滑過高亮、點選零件 ----------
  const HL = new THREE.Color('#6b3a12');
  function setHover(id) {
    if (st.hover === id) return; st.hover = id;
    for (const p of parts) {
      const on = p.id === id; p.mats.forEach(m => m.emissive.copy(on ? HL : new THREE.Color(0)));
      p.el.classList.toggle('hl', on); p.line.classList.toggle('hl', on);
      const row = info.querySelector(`.xp-list li[data-id="${p.id}"]`); if (row) row.classList.toggle('hl', on);
    }
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera); const hit = ray.intersectObject(root, true)[0];
    return hit ? parts.find(p => p.id === hit.object.userData.part) : null;
  }
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = st.on ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerup', e => {
    if (!st.on || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; down = null;
    const p = pick(e); if (!p) return;
    if (GO[p.go]) follow(p); else { setHover(p.id); const row = info.querySelector(`.xp-list li[data-id="${p.id}"]`); if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  canvas.addEventListener('pointermove', e => {
    if (!st.on || e.buttons || e.pointerType === 'touch') return;
    const p = pick(e); setHover(p ? p.id : null); canvas.style.cursor = p && GO[p.go] ? 'pointer' : '';
  });

  // ---------- 右側零件表 ----------
  function panel() {
    const n = parts.length;
    info.innerHTML = `<div class="ph"><button type="button" class="up-link" data-xp-close>← 收合，回到步驟說明</button><div class="eyebrow">3.2 · 馬達原理</div><h2>無刷馬達 · 爆炸圖</h2>
      <p class="sub">EMAX ECOII 2807 · 12N14P 外轉子，共 ${n} 項零件</p></div>
      <div class="step-body">
        <p class="small">沿轉軸拆開的順序由上而下。標籤或零件表中有「→」的零件，點了會跳到講解它的那一頁；虛線框的零件目前沒有專門的解說頁。點 3D 上的零件也可以。</p>
        <div class="ctl"><label for="xp-k">展開程度</label><output id="o-xp-k"></output><input type="range" id="xp-k" min="0" max="100" step="1"></div>
        <ol class="xp-list">${parts.map((p, i) => { const g = GO[p.go]; return `<li data-id="${p.id}"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><b>${p.name}</b><span class="en">${p.en}</span></div><p>${p.desc}</p>${g ? `<button type="button" class="topic-link xp-go" data-go="${p.id}">看解說 <b>${g.t}</b> →</button>` : '<span class="none">尚無專門解說頁</span>'}</li>`; }).join('')}</ol>
      </div>
      <div class="step-nav"><span></span><button type="button" class="tool-btn primary" data-xp-close>收合爆炸圖</button></div>`;
    const sl = info.querySelector('#xp-k'), out = info.querySelector('#o-xp-k');
    const sync = () => { sl.value = Math.round(st.want * 100); out.textContent = Math.round(st.want * 100) + '%'; };
    sl.addEventListener('input', () => { st.want = +sl.value / 100; st.k = st.want; pose(); out.textContent = sl.value + '%'; });
    panel.sync = sync; sync();
    info.querySelectorAll('[data-xp-close]').forEach(b => b.addEventListener('click', close));
    info.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => follow(parts.find(p => p.id === b.dataset.go))));
    info.querySelectorAll('.xp-list li').forEach(li => { li.addEventListener('mouseenter', () => setHover(li.dataset.id)); li.addEventListener('mouseleave', () => setHover(null)); });
    info.scrollTop = 0;
  }

  // ---------- 開關 ----------
  function open() {
    if (st.on || !X.canExplode()) return;
    st.on = true; st.exiting = false; st.want = 1; if (reduceMotion) st.k = 1; pose();
    X.hideMain(true); root.visible = true; btn.setAttribute('aria-pressed', 'true');
    panel(); X.goShot();
  }
  function finish() {
    st.on = false; st.exiting = false; st.k = 0; st.want = 0; pose(); setHover(null);
    root.visible = false; layer.hidden = true; btn.setAttribute('aria-pressed', 'false'); canvas.style.cursor = '';
    X.hideMain(false);
  }
  function close() {
    if (!st.on) return;
    if (reduceMotion || st.k < 0.01) { finish(); X.restore(); X.goShot(); return; }
    st.exiting = true; st.want = 0; X.goShot();
  }
  function follow(p) {
    const g = GO[p && p.go]; if (!g || !window.LINK) return;
    finish(); if (g.view !== 'motor') X.restore();
    window.LINK.go(g.view, Object.assign({}, g.p));
  }

  return {
    get on() { return st.on; },
    // 換馬達種類（含從其他頁跳來）：立刻收合，按鈕只在無刷時出現
    onSelect(type) { if (st.on) finish(); btn.hidden = type !== 'bldc'; },
    // 爆炸圖的鏡頭：依畫面比例讓整串零件放得下
    shot() {
      const t = Math.tan(camera.fov * Math.PI / 360), a = Math.max(camera.aspect, 0.3), e = st.want > 0.5 ? 1 : 0;
      const hh = e ? 1.06 : 0.42, hw = e ? 0.95 : 0.6, d = Math.max(hh / t, hw / (t * a)) * 1.05;
      const dir = new THREE.Vector3(1.0, 0.62, 1.3).normalize();
      return { p: dir.multiplyScalar(d).add(new THREE.Vector3(0, e ? 0.31 : 0.02, 0)), t: new THREE.Vector3(0, e ? 0.31 : 0.02, 0) };
    },
    tick(dt) {
      if (!st.on) return;
      if (st.k !== st.want) { const s = dt / 0.9; st.k = st.k < st.want ? Math.min(st.want, st.k + s) : Math.max(st.want, st.k - s); pose(); }
      if (st.exiting && st.k <= 0) { finish(); X.restore(); X.goShot(); return; }
      drawLabels();
    },
  };
}
