// 原理圖鑑｜曳引機 6.1 車輪與輪胎（規格 → 犁田時的打滑 → 配重）、6.2 輪距與斜坡（輪距 → 斜坡）的小步（12/23 依 ARCH3 改寫）
// 第 1 層只留本機的尺寸、數字與操作；胎紋推土、滑轉率、下陷的道理在輪胎頁（#tyre）。
// 3D 加件（第一次進來才建立）：土槽、配重塊與灌水剖示、輪距示意（半透明輪胎＋作物行）、尺寸標註；6.2 的斜坡模型在 tr-slope.js。常駐細節：後輪與前輪的氣嘴。
// host：tractor-lab.js 提供（見 TY = createTyreLab(...)）
import * as THREE from 'three';
import { createSlope, tipAngle, upN } from './tr-slope.js?v=1480';

const TAU = Math.PI * 2, D2R = Math.PI / 180;
// 實車輪胎（典型值）：12.4-28（舊稱 11-28）外徑約 1,245 mm、胎寬 315 mm；6.00-16 外徑約 735 mm、胎寬 170 mm（Firestone／Titan 農用胎規格表的典型值，各廠略不同）
const TY_R = { R: { name: '後輪 12.4/11-28', od: 1.245, w: 0.315, rim: 28, ply: 6, p: 1.0, lugs: 22 }, F: { name: '前輪 6.00-16', od: 0.735, w: 0.170, rim: 16, ply: 4, p: 2.0, lugs: 0 } };
const WATER_KG = 135;   // 每個後胎灌到氣嘴高度（75%）：水 28 gal＋氯化鈣 68 lb，共約 298 lb（Trelleborg 320/85R28，同 12.4R28 尺寸）
const IRON_KG = 45;     // 每片鑄鐵輪配重（估計值）
const SINK = { hard: 0.005, till: 0.03, mud: 0.08 };   // 後輪下陷深度（m，估計值）
const SOILC = { hard: ['#a39c8f', '#8a8377'], till: ['#8a5a3b', '#6e4529'], mud: ['#4f3d2e', '#3a2c20'] };
const ROWS = { 50: '50 cm', 60: '60 cm', 75: '75 cm' };

export function createTyreLab(host) {
  const { info, q, put, fmt, ts, LAB } = host;
  const st = { step: 18, k: { 18: 0, 19: 0 }, get sub() { return cur().o; }, slope: 10, on: false, wheel: 'R', dir: 'fwd', water: 0, iron: 0, track: 1.4, row: 75, built: false, soilX: 0, lastRot: null, texKey: '' };
  let G = null;   // 3D 加件
  const SRC = {
    tdm: '<a href="https://tractordata.com/farm-tractors/011/6/3/11639-fiat-312r-dimensions.html" target="_blank" rel="noopener">TractorData：Fiat 312R 尺寸（輪距 前 1.31–1.91 m、後 1.19–1.89 m）</a>',
    trel: '<a href="https://www.trelleborg-tires.com/-/media/wheels-us/technical-info-us/trelleborgliquidballastingusa.pdf" target="_blank" rel="noopener">Trelleborg：Liquid Ballasting（最多灌 75%、氣嘴高度）</a>',
  };

  // ---------- 小步 ----------
  const SUBS = { 18: [
    { o: 0, s: '規格', t: '輪胎的規格', iso: ['wheel'], shot: () => st.wheel === 'R' ? [[-5.5, 0.2, -31], [-12.4, -2.4, -5.7]] : [[5.5, -1.6, -19], [-0.4, -4.0, -4.4]], body: () => `
      <p>後輪出力，前輪只管轉向。後輪的規格寫作 <b>12.4/11-28</b>，12.4 是胎寬（吋），28 是輪圈直徑（吋），中間的 11 是舊的寫法。前輪是 6.00-16，窄得多，花紋也換成一條一條的縱紋。</p>
      <p>按兩個按鈕切換，3D 會標出外徑和胎寬。教具的右後輪拆掉了，看的是左後輪。這是 312R 的規格，311R 推測相同。中間用「-」而沒有寫「R」是什麼意思，見<a href="#tyre" data-goto="tyre:1">斜交胎與輻射胎</a>。</p>
      ${seg('ty-wheel', [['R', '後輪 12.4/11-28'], ['F', '前輪 6.00-16']], st.wheel)}
      ${res([['ty-r1', '外徑（典型值）'], ['ty-r2', '胎寬（典型值）']])}`,
      labels: () => dimLabels() },
    { o: 2, s: '打滑', t: '犁田時的打滑', iso: ['wheel'], shot: () => [[-3.0, -1.2, -28], [-12.4, -4.4, -5.7]], body: () => `
      <p>輪子下面放了一段土槽，土以車子前進的速度往後走。看那支橘色的旗子，它跟著土走，比胎面慢，慢掉的比例叫<b>滑轉率</b>（wheel slip）。為什麼要稍微打滑才推得出力，見<a href="#tyre" data-goto="tyre:2">滑轉率</a>。</p>
      <p>拉雙鏵犁要 4.5 kN（估計值）。把滑轉率往右拉，看拉力什麼時候才夠，車子又慢了多少。再換成濕泥，怎麼拉都不夠。</p>
      ${ctl('l-slip', '滑轉率', 0, 50, 1)}${labSeg('soil', [['hard', '硬地'], ['till', '耕地'], ['mud', '濕泥']])}
      ${res([['r-slF', '拉力（估計值）'], ['r-slV', '實際車速']])}`,
      labels: () => [['土（往後走）', [host.AX_R.x - 4.5, -6.6, wz() - 0.6]], ['橘旗：跟著土走', flagPos()]] },
    { o: 3, s: '配重', t: '後輪的配重', iso: ['wheel'], shot: () => [[-5.0, 0.6, -30], [-12.4, -2.8, -5.7]], body: () => `
      <p>不加重量去犁田，後輪大約有四分之一在空轉（估計值）。農友會往後胎裡灌水，加氯化鈣防凍，灌到氣嘴的高度，一個輪子就多 135 kg。也可以在輪盤外側鎖鑄鐵塊。加上去的重量叫<b>配重</b>（ballast）。</p>
      <p>3D 的藍色是胎裡的水（剖示），輪子轉的時候水留在下半圈。加加看，拉犁時的滑轉率降到 10% 左右就差不多了，再重只是多費油。</p>
      ${seg('ty-water', [['0', '不灌水'], ['1', '灌水 75%']], st.water)}${ctl('ty-iron', '鑄鐵塊（每邊片數）', 0, 4, 1)}
      ${res([['ty-r1', '配重（兩輪合計）'], ['ty-r4', '拉犁時的滑轉率']])}`,
      labels: () => [['灌水（剖示）', [host.AX_R.x - 1.6, host.AX_R.y - 2.6, wOut() - 0.3]], ['鑄鐵配重塊', [host.AX_R.x, host.AX_R.y + 0.9, wOut() - 0.6]], ['氣嘴', valvePos()]].filter((x, i) => i === 0 ? st.water : i === 1 ? st.iron : true) },
  ], 19: [
    { o: 4, s: '輪距', t: '輪距與作物行', iso: ['wheel', 'drive', 'steer'], shot: () => [[-50, 11, -5], [-12.4, -4.2, 0]], body: () => `
      <p>作物一行一行種，輪胎得走在行與行的中間，所以左右後輪的距離要能調，叫<b>輪距</b>（track width）。拖動滑桿，半透明的輪胎是調整後的位置，綠色是作物。</p>
      <p>要改輪距，得把後輪拆下來，把凹進去的輪盤翻面，或把輪圈換邊，再鎖回去。312R 可以從 1.19 m 調到 1.89 m，前軸是伸縮的套管，跟著一起調。</p>
      ${ctl('ty-track', '後輪距', 1.2, 1.9, 0.1)}${seg('ty-row', Object.entries(ROWS).map(([k, l]) => [k, '行距 ' + l]), st.row)}
      ${res([['ty-r1', '離最近的作物'], ['ty-r2', '跨過幾行']])}`,
      labels: () => [['調整後的位置', [host.AX_R.x, -2.0, -st.track / 2 / host.UNIT]], ['作物行', [host.AX_R.x - 9, -6.6, rowZ()]]] },
    { o: 5, s: '斜坡', t: '斜坡上會不會翻', iso: null, shot: () => [[-60, 6.5, -5], [-12.4, -2.6, 1.4]], body: () => `
      <p>車子橫著走在斜坡上，重量會往下坡那一側移。把坡度往右拉，看上坡側的箭頭愈來愈短，縮到零的那一刻，車子就翻了。3D 換成簡單的小車，從車後面看。</p>
      <p>重心離地 0.85 m（估計值）。輪距 1.2 m 時，坡度到 35 度就會翻，放寬到 1.9 m，可以撐到 48 度。這只算站著不動的情況，實際上碰到一個坑或急轉彎，更小的坡也會翻。為什麼重心線跑出輪子外面就會倒，見<a href="#torque" data-goto="torque:0">力臂與力矩</a>。</p>
      ${ctl('ty-slope', '坡度', 0, 50, 1)}${ctl('ty-track', '後輪距', 1.2, 1.9, 0.1)}
      ${res([['ty-r3', '會翻的坡度（估計值）'], ['ty-r5', '上坡側後輪荷重']])}`,
      labels: () => slope ? slope.labels() : [] },
  ] };
  let slope = null;
  const list = () => SUBS[st.step], cur = () => list()[Math.max(0, Math.min(list().length - 1, st.k[st.step]))];
  // ---------- 小工具 ----------
  const cv = (id, h, al) => `<canvas class="anim" id="${id}" style="height:${h}px" role="img" aria-label="${al}"></canvas>`;
  const res = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b></div>`).join('')}</div>`;
  const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
  const seg = (id, opts, val) => `<div class="seg" id="${id}" role="group" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${String(k) === String(val)}">${l}</button>`).join('')}</div>`;
  const labSeg = host.labSeg, labRpm = host.labRpm;
  const ballR = () => 2 * (st.water ? WATER_KG : 0) + 2 * st.iron * IRON_KG;
  const muOf = () => host.SOIL[LAB.soil].mu * (st.dir === 'rev' && LAB.soil !== 'hard' ? 0.9 : 1);   // 反裝：鬆軟地面約少一成（估計值）

  // ---------- HTML ----------
  // 12/22 tri：6 前進檔後，田間作業檔是 1–4 檔（額定轉速約 2.9／4.4／6.6／10 km/h）；從 3.2 帶來 5、6、R 檔時改回 2 檔
  const bodyHTML = () => { if (!['1', '2', '3', '4'].includes(String(LAB.gear))) LAB.gear = '2'; return bodyHTML0(); };
  const bodyHTML0 = () => `<h4 class="es-h">${st.k[st.step] + 1}. ${cur().t}</h4>${cur().body()}`;
  function html(step) {
    st.step = step; const k = st.k[step], SUBS = list();
    return `<div class="es" data-ty="1"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${SUBS.length},1fr)">${SUBS.map((s, i) => `<button type="button" role="tab" data-ty-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="ty-body">${bodyHTML()}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-ty-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span id="ty-pos">${k + 1} / ${SUBS.length}</span><button type="button" class="tool-btn primary" data-ty-go="1" ${k < SUBS.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function refreshBody() {
    const b = q('ty-body'); if (!b) return;
    b.innerHTML = bodyHTML();
    const box = b.closest('.es'), k = st.k[st.step], SUBS = list();
    box.querySelectorAll('[data-ty-sub]').forEach(x => { const on = +x.dataset.tySub === k; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
    box.querySelector('[data-ty-go="-1"]').disabled = !k; box.querySelector('[data-ty-go="1"]').disabled = k >= SUBS.length - 1; put('ty-pos', `${k + 1} / ${SUBS.length}`);
    b.querySelectorAll('input[type=range]').forEach(el => { delete el.dataset.init; });
  }
  function shot() { return cur().shot(); }
  function enter(fly) {
    st.on = true; LAB.ballR = ballR();
    host.setIso(cur().iso || null);
    if (fly) host.fly(shot());
    host.markDirty();
  }
  function leave() { if (!st.on) return; st.on = false; if (G) G.root.visible = false; if (slope) slope.show(false); host.markDirty(); }
  function goSub(k) {
    k = Math.max(0, Math.min(list().length - 1, k)); if (k === st.k[st.step]) return;
    st.k[st.step] = k; if (st.sub === 3 && !st.seenB) { st.seenB = true; st.water = 1; LAB.ballR = ballR(); }   // 第一次打開配重：先灌水，3D 看得到水位
    refreshBody(); enter(true); update();
  }
  // ---------- 事件 ----------
  info.addEventListener('click', e => {
    if (!st.on) return;
    const t = e.target.closest('[data-ty-sub],[data-ty-go],#ty-wheel [data-v],#ty-dir [data-v],#ty-water [data-v],#ty-row [data-v]'); if (!t) return;
    if (t.dataset.tySub != null) return goSub(+t.dataset.tySub);
    if (t.dataset.tyGo != null) return goSub(st.k[st.step] + +t.dataset.tyGo);
    const g = t.closest('.seg'); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === t));
    if (g.id === 'ty-wheel') { st.wheel = t.dataset.v; host.fly(shot()); }
    if (g.id === 'ty-dir') { st.dir = t.dataset.v; st.texKey = ''; }
    if (g.id === 'ty-water') { st.water = +t.dataset.v; LAB.ballR = ballR(); }
    if (g.id === 'ty-row') st.row = +t.dataset.v;
    host.updLab(); host.markDirty();
  });
  info.addEventListener('input', e => {
    if (!st.on) return;
    if (e.target.id === 'ty-iron') { st.iron = +e.target.value; LAB.ballR = ballR(); }
    else if (e.target.id === 'ty-track') st.track = +e.target.value;
    else if (e.target.id === 'ty-slope') st.slope = +e.target.value;
    else return;
    host.updLab(); host.markDirty();
  });

  // ---------- 3D ----------
  const wz = () => G ? G.zc : -5.7;              // 左後輪中心 z
  const wOut = () => G ? G.zOut : -6.7;          // 左後輪外側面 z
  const rowZ = () => { const p = st.row / 100 / host.UNIT; return -Math.round(2.6 / p) * p + (rowOff() % p); };
  const rowOff = () => (st.row / 100 / host.UNIT) / 2;
  const flagPos = () => G ? [G.flag.position.x, -6.0, G.flag.position.z] : null;
  const valvePos = () => { if (!G || !G.valveR) return null; const v = G.valveR.getWorldPosition(new THREE.Vector3()); return host.veh.worldToLocal(v).toArray(); };
  function measure(ms, cx, cy) {   // 車身座標：輪胎外半徑、輪圈半徑、z 範圍、輪盤外側面（配重塊的位置）。材質已換掉沒有名稱：最小半徑 > 0.55 × 外半徑的網格＝輪胎
    const veh = host.veh; veh.updateMatrixWorld(true); const inv = veh.matrixWorld.clone().invert(), v = new THREE.Vector3();
    const per = ms.map(m => { const pa = m.geometry && m.geometry.attributes.position; if (!pa) return null; m.updateWorldMatrix(true, false);
      const Mx = inv.clone().multiply(m.matrixWorld), pts = new Float32Array(pa.count * 2); let r0 = 1e9, r1 = 0;
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(Mx); const r = Math.hypot(v.x - cx, v.y - cy); pts[2 * i] = r; pts[2 * i + 1] = v.z; r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
      return { pts, r0, r1 }; }).filter(Boolean);
    const R = Math.max(0, ...per.map(p => p.r1));
    let rim = 0, z0 = 1e9, z1 = -1e9;
    for (const p of per) { const tyre = p.r0 > 0.55 * R; for (let i = 0; i < p.pts.length; i += 2) { if (tyre) { z0 = Math.min(z0, p.pts[i + 1]); z1 = Math.max(z1, p.pts[i + 1]); } else rim = Math.max(rim, p.pts[i]); } }
    let zd = 1e9; for (const p of per) if (p.r0 <= 0.55 * R) for (let i = 0; i < p.pts.length; i += 2) if (p.pts[i] > 0.3 * rim && p.pts[i] < 0.7 * rim) zd = Math.min(zd, p.pts[i + 1]);   // 左輪：外側是 −z
    return { R, rim, z0, z1, zd: zd < 1e8 ? zd : z0 };
  }
  function build() {
    if (st.built || !host.model.root) return; st.built = true;
    const { veh, model, W, AX_R, M, toon, UNIT } = host, pr = model.parts;
    const root = new THREE.Group(); root.name = 'trf'; root.visible = false; veh.add(root);
    G = { root };
    const mr = measure(pr.wheel_RL || [], AX_R.x, AX_R.y);
    G.R = mr.R || 4.44; G.rim = mr.rim || 2.92; G.zc = (mr.z0 + mr.z1) / 2 || -5.7; G.zOut = mr.z0 || -6.6; G.wT = (mr.z1 - mr.z0) || 2;
    const ground = -6.79;
    // ---- 土槽：上表面是胎紋印（canvas 貼圖、依土壤與滑轉率重畫），往 −x 捲動 ----
    const Ls = 2.8 * G.R, Ws = G.wT * 1.7, Hs = 0.9;
    const cvs = document.createElement('canvas'); cvs.width = 256; cvs.height = 128;
    const tex = new THREE.CanvasTexture(cvs); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    G.tex = tex; G.cvs = cvs; G.pitch = TAU * G.R / 22;   // 胎紋節距：一圈 22 個胎紋（每側，估計值）
    tex.repeat.set(Ls / G.pitch, 1);
    const topM = toon('#ffffff', { map: tex }), sideM = toon('#6e4529');
    const top = new THREE.Mesh(new THREE.PlaneGeometry(Ls, Ws).rotateX(-Math.PI / 2), topM);
    const body = new THREE.Mesh(new THREE.BoxGeometry(Ls, Hs, Ws), sideM);
    const soil = new THREE.Group(); soil.add(body, top); body.position.y = -Hs / 2; top.position.y = 0.002;
    soil.position.set(AX_R.x, ground, G.zc); root.add(soil); G.soil = soil; G.soilTop = top; G.sideM = sideM;
    // 土槽兩側的鋼軌與端板（示意）
    const railM = toon('#8d96a3'), rails = [];
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(Ls + 0.3, 0.16, 0.12), railM); r.position.set(0, 0.06, s * (Ws / 2 + 0.06)); soil.add(r); rails.push(r); }
    G.rails = rails;
    // 橘旗：插在土上、跟著土走（和胎面比速度）
    const flag = new THREE.Group();
    flag.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6).translate(0, 0.45, 0), toon('#e8e2d0')));
    const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.lineTo(0.5, -0.14); fl.lineTo(0, -0.28);
    flag.add(new THREE.Mesh(new THREE.ShapeGeometry(fl).translate(0.03, 0.9, 0), toon('#e8590c', { side: THREE.DoubleSide })));
    flag.position.set(AX_R.x + Ls / 2 - 0.4, ground, G.zc - Ws / 2 + 0.25); root.add(flag); G.flag = flag; G.Ls = Ls;
    // ---- 灌水剖示：輪胎與輪圈之間、氣嘴高度以下（不跟著輪子轉）----
    const r1 = G.rim + 0.05, r2 = G.R - 0.5, h = levelFor(r1, r2, 0.75);   // 胎腔：輪圈到胎體內面（扣掉胎紋與胎體厚，估計值）
    const wg = new THREE.BufferGeometry(), pos = [], idx = [], NA = 72, NR = 4;
    for (let i = 0; i <= NA; i++) for (let j = 0; j <= NR; j++) { const a = i / NA * TAU, r = r1 + (r2 - r1) * j / NR; pos.push(r * Math.cos(a), Math.min(h, r * Math.sin(a)), 0); }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
    // 12/22 tri：原本畫在輪胎中心面且不做深度測試，會穿過車身、其他輪子一直畫在最上層。改成貼在左後輪外側胎壁（剖示窗），照常做深度測試：只有從車外側看得到
    const water = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x3b8ede, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    water.position.set(AX_R.x, AX_R.y, G.zOut - 0.03); water.renderOrder = 4; root.add(water); G.water = water;
    const lvl = new THREE.Mesh(new THREE.PlaneGeometry(2 * Math.sqrt(Math.max(0, r2 * r2 - h * h)), 0.04), new THREE.MeshBasicMaterial({ color: 0x1c5fa8, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    lvl.position.set(AX_R.x, AX_R.y + h, G.zOut - 0.04); lvl.renderOrder = 5; root.add(lvl); G.lvl = lvl;
    // ---- 常駐：氣嘴（後左、前兩輪）＋鑄鐵配重塊（後左，跟著輪子轉）----
    const iL = W.rearK.indexOf('wheel_RL'), pv = iL >= 0 ? W.rear[iL] : null;
    const valve = (par, r, zFace, a, sc, sg = -1) => {   // 黃銅氣嘴＋黑蓋，從輪圈穿出輪盤外側（par：輪子的樞軸；座標為樞軸區域座標；sg：外側方向）
      const g = new THREE.Group();
      const stem = M(new THREE.CylinderGeometry(0.045 * sc, 0.06 * sc, 0.5 * sc, 10).rotateX(Math.PI / 2), '#b08d57', 'wheel');
      const cap = M(new THREE.CylinderGeometry(0.055 * sc, 0.055 * sc, 0.12 * sc, 10).rotateX(Math.PI / 2).translate(0, 0, 0.3 * sc * sg), '#2b2d31', 'wheel');
      for (const m of [stem, cap]) { m.userData.pid = 'tyre'; m.userData.sub = '氣嘴'; g.add(m); }
      g.position.set(r * Math.cos(a), r * Math.sin(a), zFace + 0.18 * sc * sg); par.add(g); return g;
    };
    if (pv) {
      const zl = G.zOut + 0.45;   // 輪圈胎唇（bead seat）內側，靠外
      G.valveR = valve(pv, G.rim - 0.18, zl, 1.15, 1.6);
      // 鑄鐵配重塊：環形（中間留輪轂與螺帽的空間），一片厚 0.16、外徑約輪圈的 0.68（照一般後輪配重估計）
      const ro = G.rim * 0.68, ri = G.rim * 0.3, t = 0.16;
      const prof = [new THREE.Vector2(ri, 0), new THREE.Vector2(ro, 0), new THREE.Vector2(ro, t), new THREE.Vector2(ri, t), new THREE.Vector2(ri, 0)];
      const ringG = new THREE.LatheGeometry(prof, 40).rotateX(Math.PI / 2);
      const boltG = new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6).rotateX(Math.PI / 2);
      G.iron = [];
      for (let k = 0; k < 4; k++) {
        const g = new THREE.Group(), ring = M(ringG, '#53585f', 'wheel'); ring.userData.pid = 'tyre'; ring.userData.sub = '後輪配重塊'; g.add(ring);
        for (let b = 0; b < 4; b++) { const bo = M(boltG, '#9aa1a9', 'wheel', { outline: false }); bo.position.set((ri + 0.22) * Math.cos(b * TAU / 4 + 0.4), (ri + 0.22) * Math.sin(b * TAU / 4 + 0.4), -0.03); bo.userData.pid = 'tyre'; bo.userData.sub = '後輪配重塊'; ring.add(bo); }
        g.position.set(0, 0, mr.zd - 0.02 - (k + 1) * (t + 0.01)); pv.add(g); g.visible = false; G.iron.push(g);
      }
      G.ironT = t;
    }
    for (const f of W.front || []) { if (!f.left && f.left !== false) continue;
      const ms = pr[f.left ? 'wheel_FL' : 'wheel_FR'] || []; const b = new THREE.Box3(); ms.forEach(m => b.expandByObject(m));
      const sz = b.getSize(new THREE.Vector3()), Rf = sz.y / 2;
      // 前輪輪圈半徑：約外徑的 0.62（6.00-16：輪圈 16 吋 ÷ 外徑約 29 吋，估計值）；氣嘴在輪盤外側（樞軸區域座標 z 的外側）
      const zf = (f.left ? -1 : 1) * (sz.z / 2 - 0.12);
      { // 12/31：原本用整個輪子的寬度估位置，氣嘴浮在輪盤外面 0.25。改成對輪盤打一條射線，氣嘴底部插進輪盤
        const sg = f.left ? -1 : 1, r = Rf * 0.56, o = f.spin.localToWorld(new THREE.Vector3(r * Math.cos(1), r * Math.sin(1), sg * 3)), d = f.spin.localToWorld(new THREE.Vector3(r * Math.cos(1), r * Math.sin(1), 0)).sub(o).normalize(), rc = new THREE.Raycaster(o, d, 0, 6), hits = [];
        for (const m of ms) THREE.Mesh.prototype.raycast.call(m, rc, hits); hits.sort((a, b) => a.distance - b.distance);
        valve(f.spin, r, hits.length ? f.spin.worldToLocal(hits[0].point.clone()).z - 0.0 : zf, 0.45, 1.0, sg); }
    }
    // ---- 輪距示意：兩個半透明輪胎（調整後的位置）＋作物行 ----
    const ghostM = new THREE.MeshBasicMaterial({ color: 0x2f6fde, transparent: true, opacity: 0.22, depthWrite: false });
    const tyreG = new THREE.CylinderGeometry(G.R, G.R, G.wT * 0.92, 40, 1, true).rotateX(Math.PI / 2);
    const edgeG = new THREE.EdgesGeometry(new THREE.CylinderGeometry(G.R, G.R, G.wT * 0.92, 40, 1).rotateX(Math.PI / 2), 30);
    G.ghost = [-1, 1].map(s => { const g = new THREE.Group(); g.add(new THREE.Mesh(tyreG, ghostM), new THREE.LineSegments(edgeG, new THREE.LineBasicMaterial({ color: 0x2f6fde }))); g.position.set(AX_R.x, AX_R.y, 0); root.add(g); return g; });
    G.trackLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1), new THREE.MeshBasicMaterial({ color: 0x2f6fde })); root.add(G.trackLine);
    G.rows = new THREE.Group(); root.add(G.rows);
    G.rowM = toon('#5aa847'); G.rowG = new THREE.BoxGeometry(34, 0.25, 0.35);
    // ---- 尺寸標註（規格小步）：外徑、輪圈圓、胎寬 ----
    G.dim = new THREE.Group(); root.add(G.dim);
    G.dimM = new THREE.MeshBasicMaterial({ color: 0xd9480f, depthTest: false, transparent: true }); G.rimM = new THREE.MeshBasicMaterial({ color: 0xf2b705, depthTest: false, transparent: true });
    window.__trf = { G, st };   // 測試用
    host.refresh();
  }
  // 圓環（r1–r2）在水平線 y = h 以下的面積比例 = f 時的 h（二分法）
  function levelFor(r1, r2, f) {
    const seg = (r, y) => { if (y <= -r) return 0; if (y >= r) return Math.PI * r * r; const a = Math.acos(y / r); return r * r * (Math.PI - a) + y * Math.sqrt(r * r - y * y); };
    const A = Math.PI * (r2 * r2 - r1 * r1); let lo = -r2, hi = r2;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (seg(r2, m) - seg(r1, m) < f * A) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function drawSoilTex() {
    const key = [LAB.soil, Math.round(LAB.slip), st.dir].join(); if (key === st.texKey) return; st.texKey = key;
    const g = G.cvs.getContext('2d'), w = 256, h = 128, [c0, c1] = SOILC[LAB.soil];
    g.fillStyle = c0; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 90; k++) { g.fillStyle = k % 2 ? c1 + '55' : '#ffffff18'; g.fillRect((k * 53) % w, (k * 29) % h, 3, 2); }   // 土粒
    if (LAB.soil === 'mud') { g.fillStyle = '#7fa3c033'; g.fillRect(0, 70, w, 18); }
    // 胎紋印：一個節距一對斜條（人字紋左右錯開半個節距），拖長量 ∝ 滑轉率；正裝時尖端朝前（+x 在貼圖右邊）
    const depth = { hard: 0.25, till: 0.75, mud: 1 }[LAB.soil], smear = 1 + LAB.slip / 100 * 3, sgn = st.dir === 'fwd' ? 1 : -1;
    g.fillStyle = `rgba(30,20,12,${0.25 + 0.5 * depth})`; g.strokeStyle = `rgba(255,255,255,${0.15 * depth})`;
    for (const side of [0, 1]) { const y0 = side ? h / 2 + 4 : 8, y1 = side ? h - 8 : h / 2 - 4, x0 = side ? w / 2 : 0;
      for (const dx of [0, w]) { const xA = x0 + dx, inner = side ? y0 : y1, outer = side ? y1 : y0, lean = -70 * sgn;
        g.beginPath(); g.moveTo(xA, inner); g.lineTo(xA + 26 * smear, inner); g.lineTo(xA + 26 * smear - lean, outer); g.lineTo(xA - lean, outer); g.closePath(); g.fill(); g.stroke(); } }
    G.tex.needsUpdate = true;
  }
  function rebuildRows() {
    const key = st.row + ':' + st.track; if (G.rowKey === key) return; G.rowKey = key;
    while (G.rows.children.length) G.rows.remove(G.rows.children[0]);
    const p = st.row / 100 / host.UNIT, n = Math.floor(14 / p);
    for (let k = -n; k <= n; k++) { const m = new THREE.Mesh(G.rowG, G.rowM); m.position.set(host.AX_R.x - 6, -6.79 + 0.12, (k + 0.5) * p); G.rows.add(m);
      for (let j = 0; j < 9; j++) { const pl = new THREE.Mesh(G.plantG ||= new THREE.ConeGeometry(0.28, 0.9, 6).translate(0, 0.45, 0), G.rowM); pl.position.set(host.AX_R.x + 8 - j * 3.6, -6.79 + 0.2, (k + 0.5) * p); G.rows.add(pl); } }
  }
  function placeDims() {
    const D = G.dim; while (D.children.length) D.children.pop();
    const { AX_R, AX_F, model } = host, rear = st.wheel === 'R';
    let cx, cy, R, rim, z0, z1;
    if (rear) { cx = AX_R.x; cy = AX_R.y; R = G.R; rim = G.rim; z0 = G.zOut; z1 = G.zOut + G.wT; }
    else { const b = new THREE.Box3(); (model.parts.wheel_FL || []).forEach(m => b.expandByObject(m)); b.applyMatrix4(host.veh.matrixWorld.clone().invert());
      const c = b.getCenter(new THREE.Vector3()); cx = c.x; cy = c.y; R = (b.max.y - b.min.y) / 2; rim = R * 0.56; z0 = b.min.z; z1 = b.max.z; }
    const zf = z0 - 0.25, bar = (a, b, mat = G.dimM, r = 0.035) => { const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.renderOrder = 5; D.add(m); };
    const V = (x, y, z) => new THREE.Vector3(x, y, z), xo = cx + R + 0.5;
    bar(V(xo, cy - R, zf), V(xo, cy + R, zf)); bar(V(xo - 0.3, cy - R, zf), V(xo + 0.3, cy - R, zf)); bar(V(xo - 0.3, cy + R, zf), V(xo + 0.3, cy + R, zf));   // 外徑
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rim, 0.05, 6, 64), G.rimM); ring.position.set(cx, cy, zf); ring.renderOrder = 5; D.add(ring);   // 輪圈直徑
    const yw = cy + R + 0.45; bar(V(cx, yw, z0), V(cx, yw, z1)); bar(V(cx, yw - 0.25, z0), V(cx, yw + 0.25, z0)); bar(V(cx, yw - 0.25, z1), V(cx, yw + 0.25, z1));   // 胎寬
    G.dimAt = { cx, cy, R, rim, z0, z1, zf, xo, yw };
  }
  function dimLabels() {
    const a = G && G.dimAt; if (!a) return [];
    const T = TY_R[st.wheel];
    return [[`外徑 ${fmt(T.od * 1000)} mm`, [a.xo + 0.3, a.cy, a.zf]], [`輪圈 ${T.rim} 吋（${fmt(T.rim * 25.4)} mm）`, [a.cx, a.cy - a.rim, a.zf]], [`胎寬 ${fmt(T.w * 1000)} mm`, [a.cx, a.yw + 0.35, (a.z0 + a.z1) / 2]]];
  }
  // 每幀（tractor-lab 主迴圈呼叫）
  function frame(dt) {
    const want = !!(host.model.root && ts.open && !ts.drive && ts.step === st.step && st.on);
    if (!st.built && host.model.root && host.W.rear.length) build();   // 模型載入後就建（氣嘴是常駐細節）；其他加件只在 6.1 顯示
    if (!G) return;
    const sub = st.sub;
    if (want && sub === 5 && !slope) slope = createSlope({ ...host.slope, veh: host.veh, toon: host.toon, UNIT: host.UNIT, x: host.AX_R.x, ground: -6.79 });
    if (slope) { slope.show(want && sub === 5); slope.s.track = st.track; slope.s.slope = st.slope; if (slope.tick(dt)) host.markDirty(); }
    G.root.visible = want && sub !== 5;
    const show = (o, v) => { if (o.visible !== v) { o.visible = v; host.markDirty(); } };
    show(G.soil, want && (sub === 1 || sub === 2)); show(G.flag, want && (sub === 1 || sub === 2));
    show(G.water, want && sub === 3 && !!st.water); show(G.lvl, want && sub === 3 && !!st.water);
    (G.iron || []).forEach((g, k) => show(g, k < st.iron && (want ? sub === 3 || sub === 2 || sub === 4 : true)));   // 配重塊離開 6.1 仍保留（裝上去的就是裝上去了）
    G.ghost.forEach(g => show(g, want && sub === 4)); show(G.trackLine, want && sub === 4); show(G.rows, want && sub === 4);
    show(G.dim, want && sub === 0);
    if (!want) { st.lastRot = null; return; }
    // 土槽：土的下陷與顏色、胎紋印捲動（土速 = 胎面速度 × (1 − s)）
    if (sub === 1 || sub === 2) {
      drawSoilTex();
      G.soil.position.y = -6.79 + SINK[LAB.soil] / host.UNIT;
      G.sideM.color.set(SOILC[LAB.soil][1]);
      const iL = host.W.rearK.indexOf('wheel_RL'), rot = iL >= 0 ? host.W.rear[iL].rotation.z : 0;
      if (st.lastRot != null) { const ds = -(rot - st.lastRot) * G.R * (1 - LAB.slip / 100);   // 胎面走過的距離 × (1 − s)
        if (Math.abs(ds) < 2) { st.soilX -= ds; G.tex.offset.x = -st.soilX / G.pitch * 1; } }
      st.lastRot = rot;
      const half = G.Ls / 2 - 0.4, x = ((-st.soilX % (2 * half)) + 2 * half) % (2 * half);
      G.flag.position.x = host.AX_R.x + half - x; G.flag.position.y = G.soil.position.y;
    } else st.lastRot = null;
    if (sub === 4) {
      const zz = st.track / 2 / host.UNIT;
      G.ghost[0].position.z = -zz; G.ghost[1].position.z = zz;
      G.trackLine.scale.z = 2 * zz; G.trackLine.position.set(host.AX_R.x, host.AX_R.y, 0);
      rebuildRows();
    }
    if (sub === 0 && G.dimKey !== st.wheel) { G.dimKey = st.wheel; placeDims(); }
  }

  // ---------- 小圖 ----------
  function prep(id) {
    const c = q(id); if (!c || !c.offsetParent) return null;
    const dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return null;
    if (c.width !== Math.round(w * dpr)) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    g.font = '11px "Noto Sans TC", sans-serif'; g.lineJoin = 'round';
    return { g, w, h, ink: cs.getPropertyValue('--ink').trim() || '#1c2a3a', muted: cs.getPropertyValue('--muted').trim() || '#6b7785', line: cs.getPropertyValue('--line').trim() || '#d0d6de' };
  }
  const TEcurve = (sl, ball, mu = muOf()) => { const S = host.SOIL[LAB.soil], m = host.VEH.m + ball, Nr = (host.VEH.rearShare * host.VEH.m + ball) * 9.81, Fg = mu * (1 - Math.exp(-S.k * sl)) * Nr, F = Fg - S.crr * m * 9.81; return { F, Fg, te: Fg > 0 ? Math.max(0, F) * (1 - sl) / Fg : 0 }; };
  function slipFor(F) { for (let k = 0; k <= 500; k++) { const s = k / 1000; if (TEcurve(s, LAB.ballR).F >= F) return s; } return null; }
  // ---------- 每次互動與每幀（updLab 呼叫）----------
  function update() {
    if (!st.on) return;
    for (const [id, v, f] of [['ty-iron', st.iron, x => `${x} 片（${fmt(x * IRON_KG)} kg／邊）`], ['ty-track', st.track, x => `${fmt(x, 1)} m`], ['ty-slope', st.slope, x => `${x}°`]]) { const el = q(id); if (!el) continue; if (!el.dataset.init) { el.value = v; el.dataset.init = '1'; } put('o-' + id, f(v)); }
    const T = TY_R[st.wheel];
    switch (st.sub) {
      case 0: put('ty-r1', `${fmt(T.od * 1000)} mm`); put('ty-r2', `${fmt(T.w * 1000)} mm`); break;
      case 3: { const s = slipFor(host.plowDraft()); put('ty-r1', `${fmt(ballR())} kg`); put('ty-r4', s == null ? '拉不動' : `${fmt(s * 100)}%`, s == null || s > 0.2); break; }
      case 4: { const rp = st.row / 100, rows = []; for (let k = -10; k <= 10; k++) rows.push((k + 0.5) * rp);
        const z = st.track / 2, gap = Math.min(...rows.map(r => Math.abs(r - z))) - TY_R.R.w / 2, n = rows.filter(r => Math.abs(r) < z).length;
        put('ty-r1', gap < 0.08 ? '會壓到' : `${fmt(gap * 100)} cm`, gap < 0.08); put('ty-r2', `${n} 行`); break; }
      case 5: { const t = tipAngle(st.track), N = upN(st.track, st.slope); put('ty-r3', `${fmt(t)}°`); put('ty-r5', st.slope >= t ? '離地' : `${fmt(N / 1000, 1)} kN`, st.slope >= t); break; }
    }
    put('c-ty-sl', `μ<sub>max</sub> = ${fmt(muOf(), 2)}，N<sub>後</sub> = ${fmt((host.VEH.rearShare * host.VEH.m + LAB.ballR) * 9.81)} N`);
    put('c-ty-w', `${fmt(st.water ? 2 * WATER_KG : 0)} ＋ 2 × ${st.iron} × ${IRON_KG} = <b>${fmt(ballR())} kg</b>`);
    put('c-ty-tr', `θ = atan(${fmt(st.track / 2, 2)} ÷ ${fmt(host.STAB.h, 2)}) = <b>${fmt(Math.atan(st.track / 2 / host.STAB.h) / D2R, 1)}°</b>`);
  }
  function labels() { if (!st.on || !G) return null; return cur().labels().filter(x => x[1]); }
  return { ghost: () => G ? G.ghost : [], ground: () => slope ? slope.ground() : [], html, enter, leave, update, frame, labels, shot, get on() { return st.on; }, state: st, WATER_KG, IRON_KG };
}
