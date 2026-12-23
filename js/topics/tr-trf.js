// 原理圖鑑｜曳引機 6.1 車輪與輪胎（12/22 幫手 trf）：五個小步（規格與構造 → 胎紋與土壤 → 滑轉率 → 配重 → 輪距），
// 每一步都有會改 3D 的操作與一張即時小圖；結果卡只放數值，公式在「進階」。
// 3D 加件（第一次進 6.1 才建立，只在 6.1 說明欄打開時顯示）：土槽（soil bin，後輪壓出的胎紋印、會依滑轉率移動）、配重塊與灌水剖示、
// 輪距示意（半透明輪胎＋作物行）、尺寸標註。常駐細節：後輪與前輪的氣嘴（valve stem）。
// host：tractor-lab.js 提供（見 TY = createTyreLab(...)）
import * as THREE from 'three';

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
  const st = { sub: 0, on: false, wheel: 'R', dir: 'fwd', water: 0, iron: 0, track: 1.4, row: 75, built: false, soilX: 0, lastRot: null, texKey: '' };
  let G = null;   // 3D 加件
  const SRC = {
    tdm: '<a href="https://tractordata.com/farm-tractors/011/6/3/11639-fiat-312r-dimensions.html" target="_blank" rel="noopener">TractorData：Fiat 312R 尺寸（輪距 前 1.31–1.91 m、後 1.19–1.89 m）</a>',
    trel: '<a href="https://www.trelleborg-tires.com/-/media/wheels-us/technical-info-us/trelleborgliquidballastingusa.pdf" target="_blank" rel="noopener">Trelleborg：Liquid Ballasting（最多灌 75%、氣嘴高度）</a>',
  };

  // ---------- 小步 ----------
  const SUBS = [
    { s: '規格', t: '輪胎規格與構造', iso: ['wheel'], shot: () => st.wheel === 'R' ? [[-5.5, 0.2, -31], [-12.4, -2.4, -5.7]] : [[5.5, -1.6, -19], [-0.4, -4.0, -4.4]], body: () => `
      <p>後輪胎側寫著 <b>12.4/11-28</b>：12.4 是胎寬（吋），28 是輪圈直徑（吋），斜線後的 11 是舊尺寸代號（同一個胎、舊稱 11-28）。數字中間是「-」不是「R」，代表<b>斜交胎</b>（bias-ply），和輻射胎的差別見<a href="#tyre" data-goto="tyre:1">斜交胎與輻射胎</a>。</p>
      <p>前輪 <b>6.00-16</b>：胎寬 6 吋、16 吋輪圈。切換前、後輪，3D 標出外徑、胎寬與輪圈；小圖是輪胎的半邊剖面。</p>
      ${seg('ty-wheel', [['R', '後輪 12.4/11-28'], ['F', '前輪 6.00-16']], st.wheel)}
      ${cv('ty-cv', 170, '輪胎剖面')}${res([['ty-r1', '外徑（實車，典型值）'], ['ty-r2', '胎寬'], ['ty-r3', '每轉前進（無滑轉）'], ['ty-r4', '胎壓（典型值）']])}`,
      labels: () => dimLabels() },
    { s: '胎紋', t: '胎紋與土壤', iso: ['wheel'], shot: () => [[-2.5, -1.6, -26], [-12.4, -5.0, -5.7]], body: () => `
      <p>後輪的<b>人字紋</b>（chevron lug，R-1 農用胎紋）插進土裡，推著土前進，見<a href="#tyre" data-goto="tyre:2">摩擦與土壤剪切</a>。</p>
      <p>3D 後輪下方加了一段<b>土槽</b>（soil bin，研究輪胎牽引用的試驗台）：選土壤，看輪胎陷多深、印痕多清楚。人字紋尖端要先接地，土才會從兩側被擠出（自清）；反裝則土往中間擠，紋溝容易塞泥。</p>
      ${labSeg('soil', [['hard', '硬地'], ['till', '耕地'], ['mud', '濕泥']])}${seg('ty-dir', [['fwd', '正裝（尖端先接地）'], ['rev', '反裝']], st.dir)}${labRpm()}
      ${cv('ty-cv', 150, '胎紋插入土壤')}${res([['ty-r1', '下陷深度（估計值）'], ['ty-r2', '最大牽引係數 μ（估計值）'], ['ty-r3', '滾動阻力係數（估計值）'], ['ty-r4', '紋溝自清']])}`,
      labels: () => [['土槽（示意）', [host.AX_R.x + 3.5, -6.6, wz() - 0.6]], ['胎紋印', [host.AX_R.x - 3.5, -6.7, wz()]], ['人字紋', [host.AX_R.x + 1.2, -6.2, wz() - 0.4]]] },
    { s: '滑轉率', t: '滑轉率與牽引力', iso: ['wheel'], shot: () => [[-3.0, -1.2, -28], [-12.4, -4.4, -5.7]], body: () => `
      <p>輪胎要略為打滑才能出力，打滑的比例叫<b>滑轉率</b>（wheel slip，%），原理見<a href="#tyre" data-goto="tyre:2">滑轉率</a>。這裡看本機在各種土壤與檔位下的拉力和車速。</p>
      <p>引擎發動後，3D 的後輪照檔位轉；土槽裡的土以「輪周速度 × (1 − 滑轉率)」往後走，胎紋印和橘色旗子比胎面慢。拉高滑轉率，印痕會被拖長。</p>
      ${ctl('l-slip', '滑轉率 s', 0, 50, 1)}${labSeg('gear', [['1', '1 檔'], ['2', '2 檔'], ['3', '3 檔'], ['4', '4 檔']])}${labRpm()}
      ${cv('ty-cv', 160, '牽引係數與牽引效率')}${res([['r-slF', '淨拖桿力'], ['r-slTE', '牽引效率'], ['r-slBest', '效率最高的滑轉率'], ['r-slV', '實際車速']])}`,
      labels: () => [['土（往後走）', [host.AX_R.x - 4.5, -6.6, wz() - 0.6]], ['橘旗：跟著土走', flagPos()]] },
    { s: '配重', t: '配重：灌水與鑄鐵塊', iso: ['wheel'], shot: () => [[-5.0, 0.6, -30], [-12.4, -2.8, -5.7]], body: () => `
      <p>後輪常加<b>配重</b>（ballast）來減少打滑，加多少才合適見<a href="#tyre" data-goto="tyre:4">配重與輪距</a>。這裡看本機拉雙鏵犁要加多少。</p>
      <p>兩種做法：輪胎裡<b>灌水</b>（加氯化鈣防凍）到氣嘴高度，約佔胎內容積 75%；或在輪盤外側鎖<b>鑄鐵配重塊</b>。灌的水不會跟著輪子轉，一直留在下半圈（3D 藍色為剖示）。</p>
      ${seg('ty-water', [['0', '不灌水'], ['1', '灌水 75%']], st.water)}${ctl('ty-iron', '鑄鐵配重塊（每邊片數）', 0, 4, 1)}${labSeg('soil', [['hard', '硬地'], ['till', '耕地'], ['mud', '濕泥']])}
      ${cv('ty-cv', 160, '拖桿力與滑轉率')}${res([['ty-r1', '配重合計（兩輪）'], ['r-slN', '後輪荷重'], ['r-slPlow', '能不能拉雙鏵犁'], ['ty-r4', '拉犁時的滑轉率']])}`,
      labels: () => [['灌水（剖示）', [host.AX_R.x - 1.6, host.AX_R.y - 2.6, wOut() - 0.3]], ['鑄鐵配重塊', [host.AX_R.x, host.AX_R.y + 0.9, wOut() - 0.6]], ['氣嘴', valvePos()]].filter((x, i) => i === 0 ? st.water : i === 1 ? st.iron : true) },
    { s: '輪距', t: '輪距調整', iso: ['wheel', 'drive', 'steer'], shot: () => [[-50, 11, -5], [-12.4, -4.2, 0]], body: () => `
      <p><b>輪距</b>（track width）是左右輪胎中心的距離。作物是一行一行種的，輪胎要走在行與行之間，才不會壓到作物。</p>
      <p>這一代的曳引機靠<b>輪盤翻面</b>（凹面朝內或朝外）和<b>輪圈換邊</b>來調後輪距；前軸是可伸縮的套管，前輪距一起調。拖動滑桿，3D 的半透明輪胎是調整後的位置，綠色是作物行。</p>
      ${ctl('ty-track', '後輪距', 1.2, 1.9, 0.1)}${seg('ty-row', Object.entries(ROWS).map(([k, l]) => [k, '行距 ' + l]), st.row)}
      ${cv('ty-cv', 150, '從車後看：輪胎與作物行')}${res([['ty-r1', '輪胎離最近作物行'], ['ty-r2', '跨過幾行'], ['ty-r3', '側翻臨界角（估計值）'], ['ty-r4', '後輪距可調範圍（312R）']])}`,
      labels: () => [['調整後的位置', [host.AX_R.x, -2.0, -st.track / 2 / host.UNIT]], ['作物行', [host.AX_R.x - 9, -6.6, rowZ()]]] },
  ];
  const cur = () => SUBS[Math.max(0, Math.min(SUBS.length - 1, st.sub))];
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
  const bodyHTML0 = () => `<h4 class="es-h">${st.sub + 1}. ${cur().t}</h4>${cur().body()}`;
  function html() {
    const k = st.sub;
    return `<div class="es" data-ty="1"><div class="seg es-sub" role="tablist" aria-label="小步" style="grid-template-columns:repeat(${SUBS.length},1fr)">${SUBS.map((s, i) => `<button type="button" role="tab" data-ty-sub="${i}" aria-pressed="${i === k}" aria-selected="${i === k}">${i + 1} ${s.s}</button>`).join('')}</div>
      <div class="es-body" id="ty-body">${bodyHTML()}</div>
      <div class="es-nav"><button type="button" class="tool-btn" data-ty-go="-1" ${k ? '' : 'disabled'}>← 上一小步</button><span id="ty-pos">${k + 1} / ${SUBS.length}</span><button type="button" class="tool-btn primary" data-ty-go="1" ${k < SUBS.length - 1 ? '' : 'disabled'}>下一小步 →</button></div></div>`;
  }
  function refreshBody() {
    const b = q('ty-body'); if (!b) return;
    b.innerHTML = bodyHTML();
    const box = b.closest('.es'), k = st.sub;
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
  function leave() { if (!st.on) return; st.on = false; if (G) G.root.visible = false; host.markDirty(); }
  function goSub(k) {
    k = Math.max(0, Math.min(SUBS.length - 1, k)); if (k === st.sub) return;
    st.sub = k; if (k === 3 && !st.seenB) { st.seenB = true; st.water = 1; LAB.ballR = ballR(); }   // 第一次打開配重：先灌水，3D 看得到水位
    refreshBody(); enter(true); update();
  }
  // ---------- 事件 ----------
  info.addEventListener('click', e => {
    if (!st.on) return;
    const t = e.target.closest('[data-ty-sub],[data-ty-go],#ty-wheel [data-v],#ty-dir [data-v],#ty-water [data-v],#ty-row [data-v]'); if (!t) return;
    if (t.dataset.tySub != null) return goSub(+t.dataset.tySub);
    if (t.dataset.tyGo != null) return goSub(st.sub + +t.dataset.tyGo);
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
      valve(f.spin, Rf * 0.56, zf, 0.6, 1.0, f.left ? -1 : 1);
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
    const want = !!(host.model.root && ts.open && !ts.drive && ts.step === 18);
    if (!st.built && host.model.root && host.W.rear.length) build();   // 模型載入後就建（氣嘴是常駐細節）；其他加件只在 6.1 顯示
    if (!G) return;
    const sub = st.sub;
    G.root.visible = want;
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
  function drawSection(p) {   // 輪胎半邊剖面（左：寬度方向；上：胎面）＋零件名稱
    const { g, w, h, ink, muted } = p, T = TY_R[st.wheel], sh = (T.od - T.rim * 0.0254) / 2, s = Math.min((h - 44) / (sh + 0.03), (w * 0.42) / (T.w * 1.1));
    const cx = 18 + T.w * 1.1 * s / 2, yb = h - 24, yt = yb - sh * s, half = T.w * s / 2, lug = st.wheel === 'R' ? 0.035 * s : 0.012 * s;
    // 輪圈
    g.fillStyle = '#e8590c'; g.fillRect(cx - half * 0.86, yb, half * 1.72, 6);
    g.fillRect(cx - half * 0.86 - 4, yb - 12, 6, 18); g.fillRect(cx + half * 0.86 - 2, yb - 12, 6, 18);
    // 胎體（外殼）＋胎紋
    g.fillStyle = '#2b2d31'; g.beginPath(); g.moveTo(cx - half * 0.8, yb - 2);
    g.bezierCurveTo(cx - half * 1.12, yb - sh * s * 0.45, cx - half * 1.05, yt + 6, cx - half * 0.7, yt + lug);
    g.lineTo(cx + half * 0.7, yt + lug); g.bezierCurveTo(cx + half * 1.05, yt + 6, cx + half * 1.12, yb - sh * s * 0.45, cx + half * 0.8, yb - 2); g.closePath(); g.fill();
    if (st.wheel === 'R') for (const sx of [-1, 1]) { g.fillRect(cx + sx * half * 0.08 - (sx < 0 ? half * 0.66 : 0), yt, half * 0.66, lug + 1); }
    else for (const k of [-0.55, -0.05, 0.45]) g.fillRect(cx + k * half, yt, half * 0.22, lug + 1);
    // 內腔（內胎）
    g.fillStyle = '#9aa1a944'; g.beginPath(); g.ellipse(cx, (yb + yt) / 2 + 4, half * 0.78, sh * s * 0.36, 0, 0, TAU); g.fill();
    // 簾布層（斜交）：胎體內的兩條細線
    g.strokeStyle = '#f2b705'; g.lineWidth = 1.2; g.setLineDash([3, 2]);
    g.beginPath(); g.moveTo(cx - half * 0.74, yb - 4); g.bezierCurveTo(cx - half * 0.98, yb - sh * s * 0.45, cx - half * 0.92, yt + 10, cx - half * 0.6, yt + lug + 5); g.lineTo(cx + half * 0.6, yt + lug + 5); g.bezierCurveTo(cx + half * 0.92, yt + 10, cx + half * 0.98, yb - sh * s * 0.45, cx + half * 0.74, yb - 4); g.stroke(); g.setLineDash([]);
    // 胎圈鋼絲
    g.fillStyle = '#9aa1a9'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(cx + sx * half * 0.8, yb - 5, 3, 0, TAU); g.fill(); }
    // 名稱
    const lab = (t, x, y, tx, ty) => { g.strokeStyle = muted; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(tx - 3, ty - 4); g.stroke(); g.fillStyle = ink; g.fillText(t, tx, ty); };
    const tx = cx + half * 1.25 + 14;
    lab('胎面、胎紋（tread）', cx + half * 0.3, yt + 2, tx, 14);
    lab('胎肩（shoulder）', cx + half * 0.95, yt + 10, tx, 32);
    lab('簾布層（ply，斜交）', cx + half * 0.6, yt + lug + 5, tx, 50);
    lab('胎側（sidewall）', cx + half * 1.06, (yb + yt) / 2, tx, 68);
    lab('內胎（inner tube）', cx + half * 0.3, (yb + yt) / 2 + 4, tx, 86);
    lab('胎圈鋼絲（bead）', cx + half * 0.8, yb - 5, tx, 104);
    lab('輪圈（rim）', cx + half * 0.86, yb + 4, tx, 122);
    g.fillStyle = muted; g.fillText(`${T.name}：胎高 ${fmt(sh * 1000)} mm（典型值）`, 8, h - 1);
  }
  function drawLug(p) {   // 胎紋插入土壤（側視）：胎紋推一塊土楔，土的剪切面
    const { g, w, h, muted, ink } = p, [c0, c1] = SOILC[LAB.soil], sink = SINK[LAB.soil], sc = 900, gy = 58;
    g.fillStyle = c0; g.fillRect(0, gy, w, h - gy);
    const lugH = 0.035 * sc, mu = muOf(), cx = w * 0.42, R = 230, cy = gy + sink * sc - lugH - R;   // 輪胎弧（放大）：胎紋尖端陷到下陷深度
    g.fillStyle = '#2b2d31'; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.3, Math.PI * 0.7); g.lineTo(cx, cy); g.closePath(); g.fill();
    for (let k = -4; k <= 4; k++) { const a = Math.PI / 2 + k * 0.075, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
      g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); g.fillStyle = '#2b2d31'; g.fillRect(-6, -2, 12, lugH + 2); g.restore(); }
    // 剪切面（虛線）與推力箭頭（往後推土、土推車往前）
    const by = gy + Math.max(6, sink * sc);
    g.strokeStyle = '#fff'; g.setLineDash([4, 3]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - 70, gy); g.quadraticCurveTo(cx - 40, by + 18, cx + 10, by + 8); g.stroke(); g.setLineDash([]);
    g.fillStyle = c1; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(cx - 70, gy); g.quadraticCurveTo(cx - 40, by + 18, cx + 10, by + 8); g.lineTo(cx + 10, gy); g.closePath(); g.fill(); g.globalAlpha = 1;
    const arrow = (x0, y0, x1, col, t) => { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.stroke();
      const d = Math.sign(x1 - x0); g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1 - d * 8, y0 - 5); g.lineTo(x1 - d * 8, y0 + 5); g.fill(); g.fillText(t, Math.min(x0, x1), y0 - 6); };
    arrow(cx - 10, gy + 14, cx - 10 - 40 * mu, '#ffd43b', '胎紋推土');
    arrow(cx + 40, gy - 30, cx + 40 + 60 * mu, '#d9480f', `牽引力 μ ≈ ${fmt(mu, 2)}`);
    g.fillStyle = '#fff'; g.fillText('← 車後', 6, gy + 16); g.fillText('車前 →', w - 46, gy + 16);
    g.fillStyle = '#fff'; g.fillText(`土的剪切面（下陷 ${fmt(sink * 100, 1)} cm）`, 8, h - 6);
    g.fillStyle = muted; g.fillText('（放大示意）', w - 72, h - 6);
  }
  const TEcurve = (sl, ball, mu = muOf()) => { const S = host.SOIL[LAB.soil], m = host.VEH.m + ball, Nr = (host.VEH.rearShare * host.VEH.m + ball) * 9.81, Fg = mu * (1 - Math.exp(-S.k * sl)) * Nr, F = Fg - S.crr * m * 9.81; return { F, Fg, te: Fg > 0 ? Math.max(0, F) * (1 - sl) / Fg : 0 }; };
  function plotAxes(p, L, B, xmax, ymax, ylab, ystep) {
    const { g, w, h, muted, line } = p, X = s => L + s / xmax * (w - L - 10), Y = v => h - B - v / ymax * (h - B - 14);
    g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, 10); g.lineTo(L, h - B); g.lineTo(w - 8, h - B); g.stroke();
    g.fillStyle = muted; for (let s = 0; s <= xmax; s += 10) { g.fillText(s + '%', X(s) - 8, h - B + 13); }
    for (let v = 0; v <= ymax + 1e-9; v += ystep) { g.fillText(fmt(v, ystep < 1 ? 1 : 0), 2, Y(v) + 4); }
    g.fillText(ylab, L + 4, 10); g.fillText('滑轉率', w - 46, h - B - 4);
    return { X, Y };
  }
  function line(g, xs, f, X, Y, col, lw = 2, dash) { g.strokeStyle = col; g.lineWidth = lw; if (dash) g.setLineDash(dash); g.beginPath(); xs.forEach((s, i) => { const y = Y(f(s)); i ? g.lineTo(X(s), y) : g.moveTo(X(s), y); }); g.stroke(); g.setLineDash([]); }
  const dot = (g, x, y, c, r = 4.5) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const S50 = Array.from({ length: 51 }, (_, i) => i);
  function drawSlip(p) {
    const { g } = p, { X, Y } = plotAxes(p, 30, 22, 50, 1, '牽引係數、效率', 0.2), b = LAB.ballR, Nr = (host.VEH.rearShare * host.VEH.m + b) * 9.81;
    line(g, S50, s => Math.max(0, TEcurve(s / 100, b).F / Nr), X, Y, '#d9480f');
    line(g, S50, s => TEcurve(s / 100, b).te, X, Y, '#3d9a5f', 2, [5, 3]);
    const s0 = LAB.slip; dot(g, X(s0), Y(Math.max(0, TEcurve(s0 / 100, b).F / Nr)), '#d9480f'); dot(g, X(s0), Y(TEcurve(s0 / 100, b).te), '#3d9a5f');
    g.fillStyle = '#d9480f'; g.fillText('淨牽引係數（淨拖桿力 ÷ 後輪荷重）', X(14), Y(0.92)); g.fillStyle = '#3d9a5f'; g.fillText('牽引效率（虛線）', X(30), Y(0.12));
  }
  function drawBallast(p) {
    const { g } = p, plow = host.plowDraft(), ymax = 12, { X, Y } = plotAxes(p, 30, 22, 50, ymax, '淨拖桿力（kN）', 3);
    line(g, S50, s => Math.max(0, TEcurve(s / 100, 0).F / 1000), X, Y, '#9aa1a9', 1.6, [5, 3]);
    line(g, S50, s => Math.max(0, TEcurve(s / 100, LAB.ballR).F / 1000), X, Y, '#d9480f');
    g.strokeStyle = '#1c5fa8'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(0), Y(plow / 1000)); g.lineTo(X(50), Y(plow / 1000)); g.stroke();
    g.fillStyle = '#1c5fa8'; g.fillText(`雙鏵犁阻力${fmt(plow / 1000, 1)} kN（估計值）`, X(22), Y(plow / 1000) - 4);
    g.fillStyle = '#9aa1a9'; g.fillText('虛線：沒有配重', X(32), Y(1.2)); g.fillStyle = '#d9480f'; g.fillText('實線：目前配重', X(2), Y(ymax * 0.93));
    const s = slipFor(plow); if (s != null) dot(g, X(s * 100), Y(plow / 1000), '#d9480f');
  }
  function slipFor(F) { for (let k = 0; k <= 500; k++) { const s = k / 1000; if (TEcurve(s, LAB.ballR).F >= F) return s; } return null; }
  function drawTrack(p) {   // 從車後看：作物行（綠點）、兩個後輪（寬 315 mm）、車身中心線
    const { g, w, h, muted, ink } = p, span = 3.0, sc = (w - 20) / span, cx = w / 2, gy = h - 26, X = z => cx + z * sc;
    g.fillStyle = '#8a5a3b33'; g.fillRect(0, gy, w, 6);
    const rp = st.row / 100, rows = []; for (let k = -10; k <= 10; k++) rows.push((k + 0.5) * rp);
    const T = TY_R.R, hit = z => rows.some(r => Math.abs(r - z) < T.w / 2 + 0.08);
    for (const r of rows) if (Math.abs(r) < span / 2) { g.fillStyle = '#5aa847'; g.beginPath(); g.moveTo(X(r), gy - 30); g.lineTo(X(r) - 7, gy); g.lineTo(X(r) + 7, gy); g.closePath(); g.fill(); }
    for (const sx of [-1, 1]) { const z = sx * st.track / 2, bad = hit(z);
      g.fillStyle = bad ? '#e03131' : '#2b2d31'; g.fillRect(X(z) - T.w / 2 * sc, gy - T.od * sc * 0.5, T.w * sc, T.od * sc * 0.5);
      g.fillStyle = bad ? '#e03131' : ink; g.fillText(bad ? '壓到作物' : 'OK', X(z) - 12, gy - T.od * sc * 0.5 - 4); }
    g.strokeStyle = '#2f6fde'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X(-st.track / 2), gy + 14); g.lineTo(X(st.track / 2), gy + 14); g.stroke();
    g.fillStyle = '#2f6fde'; g.fillText(`輪距 ${fmt(st.track, 2)} m`, cx - 30, gy + 24);
    g.fillStyle = muted; g.fillText(`行距 ${st.row} cm（行在車中心兩側對稱）`, 6, 12);
  }
  // ---------- 每次互動與每幀（updLab 呼叫）----------
  function update() {
    if (!st.on) return;
    for (const [id, v, f] of [['ty-iron', st.iron, x => `${x} 片（${fmt(x * IRON_KG)} kg／邊）`], ['ty-track', st.track, x => `${fmt(x, 2)} m`]]) { const el = q(id); if (!el) continue; if (!el.dataset.init) { el.value = v; el.dataset.init = '1'; } put('o-' + id, f(v)); }
    const T = TY_R[st.wheel];
    switch (st.sub) {
      case 0: { put('ty-r1', `${fmt(T.od * 1000)} mm`); put('ty-r2', `${fmt(T.w * 1000)} mm（${st.wheel === 'R' ? '12.4' : '6.00'} 吋）`); put('ty-r3', `${fmt(Math.PI * T.od, 2)} m`); put('ty-r4', `約 ${fmt(T.p, 1)} bar`);
        const p = prep('ty-cv'); if (p) drawSection(p); break; }
      case 1: { const S = host.SOIL[LAB.soil]; put('ty-r1', `${fmt(SINK[LAB.soil] * 100, 1)} cm`); put('ty-r2', fmt(muOf(), 2), st.dir === 'rev'); put('ty-r3', fmt(S.crr, 2));
        put('ty-r4', st.dir === 'fwd' ? '好：土往兩側擠出' : '差：土往中間擠、紋溝塞泥', st.dir === 'rev');
        const p = prep('ty-cv'); if (p) drawLug(p); break; }
      case 2: { const p = prep('ty-cv'); if (p) drawSlip(p); break; }
      case 3: { put('ty-r1', `${fmt(ballR())} kg`); const s = slipFor(host.plowDraft()); put('ty-r4', s == null ? '拉不動（超過 50%）' : `${fmt(s * 100)}%${s > 0.2 ? '（偏高：輪子在挖土）' : s < 0.06 ? '（偏低：配重太多）' : ''}`, s == null || s > 0.2);
        const p = prep('ty-cv'); if (p) drawBallast(p); break; }
      case 4: { const rp = st.row / 100, rows = []; for (let k = -10; k <= 10; k++) rows.push((k + 0.5) * rp);
        const z = st.track / 2, gap = Math.min(...rows.map(r => Math.abs(r - z))) - TY_R.R.w / 2, n = rows.filter(r => Math.abs(r) < z).length;
        put('ty-r1', gap < 0.08 ? `${fmt(Math.max(0, gap) * 100)} cm（會壓到）` : `${fmt(gap * 100)} cm`, gap < 0.08); put('ty-r2', `${n} 行`);
        put('ty-r3', `${fmt(Math.atan(z / host.STAB.h) / D2R, 0)}°（後輪兩點，重心高 ${fmt(host.STAB.h, 2)} m）`); put('ty-r4', '1.19–1.89 m');
        const p = prep('ty-cv'); if (p) drawTrack(p); break; }
    }
    put('c-ty-sl', `μ<sub>max</sub> = ${fmt(muOf(), 2)}，N<sub>後</sub> = ${fmt((host.VEH.rearShare * host.VEH.m + LAB.ballR) * 9.81)} N`);
    put('c-ty-w', `${fmt(st.water ? 2 * WATER_KG : 0)} ＋ 2 × ${st.iron} × ${IRON_KG} = <b>${fmt(ballR())} kg</b>`);
    put('c-ty-tr', `θ = atan(${fmt(st.track / 2, 2)} ÷ ${fmt(host.STAB.h, 2)}) = <b>${fmt(Math.atan(st.track / 2 / host.STAB.h) / D2R, 1)}°</b>`);
  }
  function labels() { if (!st.on || !G) return null; return cur().labels().filter(x => x[1]); }
  return { html, enter, leave, update, frame, labels, shot, get on() { return st.on; }, state: st, WATER_KG, IRON_KG };
}
