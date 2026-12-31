// 原理圖鑑｜馬達第 4 步的爆炸圖：把外轉子無刷馬達（12N14P）沿轉軸拆開，每個零件標名稱，點了在說明欄看它做什麼。
// 這裡另建一顆完整、沒剖開的馬達；拆開時原本的剖面模型先藏起來。展開程度由說明欄的滑桿 #xp-k 控制（motor-lab.js 呼叫 set）。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import { plastic, lamMat } from './drone-kit.js?v=1500';

export function initExplode(X) {
  const { scene, camera, canvas, stage, M, C, RW, EM, OR, LAM } = X;
  const H = 0.15, ROT = ['nut', 'shaft', 'bell', 'mag', 'clip'];
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const parts = [];
  // def：id、名稱、英文、說明、連結；y0 組裝位置、y1 展開位置（轉軸方向）；r、ay 為標籤錨點（距軸半徑、相對高度）；side 標籤在左或右
  function part(def, build) {
    const g = new THREE.Group(); g.position.y = def.y0; root.add(g); build(g);
    const mats = []; g.traverse(o => { o.userData.part = def.id; if (o.material && o.material.isMeshStandardMaterial && !mats.includes(o.material)) mats.push(o.material); });
    const p = Object.assign({ g, mats, rad: [] }, def); parts.push(p); return p;
  }

  // 1 槳螺帽
  part({ id: 'nut', name: '槳螺帽', en: 'Prop nut', desc: '把螺旋槳壓緊在外殼上，跟著一起轉。裡面多半有一圈尼龍，防止震鬆。', y0: 0.16, y1: 1.24, r: 0.05, ay: 0.03, side: 'R' }, g => {
    g.add(M(OR.nut, '#8d96a3'));
  });
  // 2 轉軸
  part({ id: 'shaft', name: '轉軸', en: 'Shaft', desc: '鎖在外殼上一起轉，穿過兩顆軸承，上端的螺紋用來鎖螺旋槳。', y0: 0.02, y1: 0.97, r: 0.03, ay: 0.08, side: 'L' }, g => {
    g.add(M(OR.shaft, C.shaft));
  });
  // 3 轉子外殼（含背鐵與上蓋）
  part({ id: 'bell', name: '轉子外殼', en: 'Rotor bell', desc: '帶著磁鐵一起轉。外圈是鋼環（背鐵，back iron），讓磁力線有路可以繞回來；上蓋的洞轉起來會把風往線圈帶。', y0: 0, y1: 0.58, r: 0.96 * RW, ay: 0.06, side: 'R' }, g => {
    g.add(M(OR.bell, C.dark));
  });
  // 4 永久磁鐵 ×14
  part({ id: 'mag', name: '永久磁鐵 ×14', en: 'Magnets (14P)', desc: '釹鐵硼（NdFeB）做的弧形磁鐵，N、S 交錯，用膠黏在鋼環內側。', y0: 0, y1: 0.32, r: 0.89 * RW, ay: 0.03, side: 'L' }, g => {
    for (const s of [0, 1]) g.add(M(PG.merge(Array.from({ length: 7 }, (_, k) => OR.magnet.clone().rotateY((k * 2 + s) * Math.PI / 7))), s ? EM.N_COL : EM.S_COL));
  });
  // 5、10 軸承
  const bearing = g => { g.add(M(OR.bearing.steel, '#cfd6de'), M(OR.bearing.cage, '#c59a35', false)); };
  part({ id: 'brgU', name: '上軸承', en: 'Ball bearing', desc: '撐住轉軸，上下各一顆。馬達用久了有沙沙聲，通常就是它磨損了。', y0: 0.05, y1: 0.15, r: 0.045, ay: 0.015, side: 'R' }, bearing);
  // 6 定子線圈（12 組，三相）：展開時沿各自的齒往外滑出
  const W = EM.windTeeth(12, 7);
  const coilP = part({ id: 'coil', name: '定子線圈', en: 'Windings (A/B/C)', desc: '漆包銅線繞在 12 個齒上，三種顏色是 A、B、C 三相。輪流通電，磁場就繞著圈走，把磁鐵拉著轉。', y0: 0, y1: 0, r: 1.0 * RW, ay: 0.06, side: 'R' }, g => {
    for (let k = 0; k < 12; k++) { const s = new THREE.Group(); s.rotation.y = W[k].phi; s.add(M(OR.coil, EM.PH_COL[W[k].x], false)); g.add(s); }
  });
  coilP.g.children.forEach(s => coilP.rad.push(s));
  // 7 定子鐵芯（12 齒，矽鋼片疊片；中央孔套在底座的軸承座管上）
  part({ id: 'core', name: '定子鐵芯', en: 'Stator core', desc: '一片片矽鋼片疊起來，12 個齒用來繞線。直徑和高度決定馬達的力氣，這顆是 28 mm × 7 mm。', y0: 0, y1: 0, r: 0.2 * RW, ay: H / 2, side: 'L' }, g => {
    g.add(M(OR.core, lamMat('#aeb8c4', LAM)));
  });
  // 8 底座（含軸承座管與鎖機臂的螺絲孔）＋ 9 馬達線
  part({ id: 'base', name: '底座', en: 'Base / mount', desc: '中央的管子套著鐵芯，裡面裝軸承。底下的螺絲孔把馬達鎖在機臂上。', y0: -0.12, y1: -0.34, r: 0.27, ay: 0.012, side: 'R' }, g => {
    g.add(M(OR.base, '#7d8794'));
  });
  part({ id: 'wire', name: '馬達線 ×3', en: 'Phase leads', desc: '三條線各接一相，另一頭接電子調速器。隨便兩條對調，馬達就反著轉。', y0: -0.12, y1: -0.34, end: [-0.62, 0.0, 0.07], side: 'L' }, g => {
    OR.leads.forEach((l, i) => g.add(M(l.skin, plastic(EM.PH_COL[i])), M(l.tip, C.copper, false)));
  });
  part({ id: 'brgL', name: '下軸承', en: 'Ball bearing', desc: '和上面那顆一樣，壓在管子下端。兩顆隔開一段距離，軸才不會歪。', y0: -0.11, y1: -0.5, r: 0.045, ay: 0.015, side: 'L' }, bearing);
  // 11 C 型扣環
  part({ id: 'clip', name: 'C 型扣環', en: 'Circlip', desc: '卡在轉軸下端的溝裡。螺旋槳會把整個外殼往上拉，靠它擋住。', y0: -0.15, y1: -0.63, r: 0.034, ay: 0.004, side: 'R' }, g => {
    g.add(M(OR.clip, '#5b6573'));
  });

  // ---------- 狀態與動畫 ----------
  const st = { on: false, k: 0, hover: null, pick: 'bell' };
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function pose() {
    const e = ease(st.k);
    for (const p of parts) { p.g.position.y = p.y0 + (p.y1 - p.y0) * e; p.rad.forEach(s => { s.position.set(Math.cos(s.rotation.y) * 0.125 * e, 0, -Math.sin(s.rotation.y) * 0.125 * e); }); }
  }
  pose();

  // ---------- 標籤（引線＋名稱） ----------
  const layer = document.createElement('div'); layer.className = 'xp-layer'; layer.hidden = true;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); layer.appendChild(svg);
  stage.appendChild(layer);
  for (const p of parts) {
    const el = document.createElement('button'); el.type = 'button';
    el.className = 'xp-lab'; el.dataset.id = p.id; el.innerHTML = `<b>${p.name}</b><small>${p.en}</small>`; el.addEventListener('click', () => choose(p.id));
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
    const p = pick(e); if (p) choose(p.id);
  });
  canvas.addEventListener('pointermove', e => {
    if (!st.on || e.buttons || e.pointerType === 'touch') return;
    const p = pick(e); setHover(p ? p.id : null); canvas.style.cursor = p ? 'pointer' : '';
  });

  // ---------- 說明欄、開關 ----------
  let q = () => null;
  function choose(id) { st.pick = id; const p = parts.find(x => x.id === id), n = q('xp-n'), d = q('xp-d'); if (n) { n.textContent = p.name; d.textContent = p.desc; } for (const x of parts) x.el.classList.toggle('sel', x.id === id); }
  function finish() { st.on = false; setHover(null); root.visible = false; layer.hidden = true; canvas.style.cursor = ''; X.hideMain(false); }
  return {
    get on() { return st.on; }, get pick() { return st.pick; }, find: id => parts.filter(p => p.id === id).map(p => p.g), get k() { return st.k; }, get floor() { return -0.15 - 0.55 * ease(st.k); },
    panel(f) { q = f; choose(st.pick); },
    choose, grip: () => parts.filter(p => ['bell', 'nut', 'shaft'].includes(p.id)).map(p => p.g),
    set(v) { st.k = v; pose(); if (v > 0 && !st.on) { st.on = true; X.hideMain(true); root.visible = true; } if (!v && st.on) finish(); X.goShot(true); },
    // 鏡頭：依畫面比例和展開程度，讓整串零件放得下
    shot() {
      const t = Math.tan(camera.fov * Math.PI / 360), a = Math.max(camera.aspect, 0.3), e = ease(st.k), mix = (p, r) => p + (r - p) * e, d = Math.max(mix(0.42, 1.06) / t, mix(0.6, 0.95) / (t * a)) * 1.05;
      const c = new THREE.Vector3(0, mix(0.02, 0.31), 0); return { p: new THREE.Vector3(1.0, 0.62, 1.3).normalize().multiplyScalar(d).add(c), t: c };
    },
    tick(dt = 0) { if (!st.on) return; for (const p of parts) if (ROT.includes(p.id)) p.g.rotation.y += dt * 0.7; drawLabels(); },   // 會轉的零件一起慢慢轉
  };
}
