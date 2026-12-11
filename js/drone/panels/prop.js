// 原理圖鑑｜無人機頁：2 螺旋槳說明欄：規格、推力、功率、轉向
'use strict';
// ---- 螺旋槳互動：規格、示意圖、模型、公式 ----
const IN = 0.0254;
const BASE = { D: 8.0, P: 3.8, B: 2 };
const GUARD_R = 0.110;        // 護槳內圈半徑（m，從模型量測）
const MOTOR_GAP = 0.246;      // 相鄰馬達中心距（m）
const spec = { D: 8.0, P: 3.8, B: 2, rpm: 6000, alt: 0, mass: 1138, cells: 6, mah: 4000 };
const pitchAngle = (D, P) => Math.atan(P / (2 * Math.PI * 0.75 * D / 2)); // 75% 半徑處的槳角
const kB = B => Math.pow(B / 2, 0.6), kPB = B => Math.pow(B / 2, 0.8);
// 靜態係數（教學用近似，估計值）：與第 2 節葉素動量模型在 8×3.8 雙葉、懸停點一致（C_T 0.098、C_P 0.047、FM 0.52）。
// FM 0.52 介於小型槳實測常見的 0.5–0.6；APC 廠商理論值（C_T 0.137、C_P 0.054）一般偏高。
const CT = (D, P, B) => (0.0176 + 0.17 * (P / D)) * kB(B);
const CP = (D, P, B) => (0.019 + 0.06 * (P / D)) * kPB(B);
const rhoAt = h => 1.225 * Math.pow(1 - 2.2558e-5 * h, 4.2559);
// 電池：全站共用標稱電壓、內阻、連續放電上限（js/data/parts.js）
const BAT = () => Object.assign({ vnom: 3.7, Rcell: 0.018, Icont: 40 }, (window.PARTS && PARTS.battery) || {});
const vNom = () => spec.cells * BAT().vnom;                 // 標稱電壓（V）
const rPack = () => spec.cells * BAT().Rcell;               // 電池組內阻（Ω，1P）
// 滿油門：馬達與槳的平衡點。每顆：V_t = n/K_V + I·R_loop，K_t(I − I₀) = 槳的阻力矩 C_P ρ n² D⁵ / 2π。
// 四顆共用電池：V_t = V_oc − 4I·R_pack（滿油門時佔空比 = 1，電池電流 = 4 × 相電流）。
// R_loop = 馬達線阻 + 電變、導線、接頭。R_LOOP_EXTRA 以 Hobbywing XRotor 2807 1300KV 6S 實測校正
// （24 V、HQ 7×3.5×3 滿油門 22,329 rpm、48.5 A → 模型 22,100 rpm、49.9 A），示意值。
const R_LOOP_EXTRA = 0.085;
const RPM_CAP = 30000;
function balance(D, cp, rho, V, R) {
  const P0 = (window.PARTS && PARTS.motor) || { R: 0.058, I0: 1.3 }, Kt = 60 / (2 * Math.PI * motorSpec.kv);
  let lo = 0, hi = motorSpec.kv * V / 60;
  for (let i = 0; i < 50; i++) { const n = (lo + hi) / 2, Q = cp * rho * n * n * D ** 5 / (2 * Math.PI), I = (V - n * 60 / motorSpec.kv) / R; Kt * (I - P0.I0) > Q ? lo = n : hi = n; }
  return { n: lo, I: (V - lo * 60 / motorSpec.kv) / R };
}
const rLoop = () => (((window.PARTS && PARTS.motor) || { R: 0.058 }).R) / motorScale() + R_LOOP_EXTRA;
function fullThrottle(D, cp, rho) {
  const Voc = vNom(), Rp = rPack(), R = rLoop();
  const ideal = balance(D, cp, rho, Voc, R);                 // 理論：電池電壓不下降
  let Vt = Voc, b = ideal;
  for (let i = 0; i < 40; i++) { b = balance(D, cp, rho, Vt, R); Vt = 0.5 * Vt + 0.5 * Math.max(0.3 * Voc, Voc - 4 * b.I * Rp); }
  return { n: b.n, I: b.I, Ibat: 4 * b.I, Vt, Pin: Vt * b.I, Pmech: cp * rho * b.n ** 3 * D ** 5, R, ideal };
}
// 懸停佔空比與「電池連續電流上限」下的最大推力。
// 佔空比 d 時馬達端電壓 V_m = d·V_t；電池電流 ≈ 4·d·I（功率守恆）；V_t = V_oc − I_bat·R_pack。
function limitedOps(D, ct, cp, rho) {
  const P0 = (window.PARTS && PARTS.motor) || { R: 0.058, I0: 1.3 }, Kt = 60 / (2 * Math.PI * motorSpec.kv);
  const Voc = vNom(), Rp = rPack(), R = rLoop(), Ic = BAT().Icont;
  // 懸停：每顆推力 = 全機重 / 4
  const nH = Math.sqrt(spec.mass / 4000 * 9.80665 / (ct * rho * D ** 4)), QH = cp * rho * nH * nH * D ** 5 / (2 * Math.PI);
  const IH = QH / Kt + P0.I0, VmH = nH * 60 / motorSpec.kv + IH * R;
  let VtH = Voc; for (let i = 0; i < 30; i++) VtH = Voc - 4 * VmH * IH / VtH * Rp;
  const at = d => { let Vt = Voc, b = { n: 0, I: 0 }; for (let i = 0; i < 30; i++) { b = balance(D, cp, rho, d * Vt, R); Vt = 0.5 * Vt + 0.5 * Math.max(0.3 * Voc, Voc - 4 * d * b.I * Rp); } return { Vt, n: b.n, Ibat: 4 * d * b.I }; };
  let lo = VmH / VtH, hi = 1; if (at(1).Ibat <= Ic) lo = 1; else for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; at(m).Ibat > Ic ? hi = m : lo = m; }
  const r = at(lo);
  return { dH: VmH / VtH, VtH, d40: lo, Vt40: r.Vt, n40: r.n };
}
function propPerf() {
  const rho = rhoAt(spec.alt), D = spec.D * IN;
  const ct = CT(spec.D, spec.P, spec.B), cp = CP(spec.D, spec.P, spec.B), V = vNom();
  const ft = fullThrottle(D, cp, rho), nMax = ft.n, limit = 'loop';
  const TmaxG = ct * rho * nMax ** 2 * D ** 4 / 9.80665 * 1000, TmaxIdealG = ct * rho * ft.ideal.n ** 2 * D ** 4 / 9.80665 * 1000;
  const uh = Math.sqrt(spec.mass / (4 * TmaxG));      // 模擬器用的油門尺度（推力 ∝ 油門²）；顯示請用 uhD
  const lim = limitedOps(D, ct, cp, rho);
  const T40G = ct * rho * lim.n40 ** 2 * D ** 4 / 9.80665 * 1000;
  const qt = (cp * D / ct) / (CP(8, 3.8, 2) * 8 * IN / CT(8, 3.8, 2)); // 反扭矩/推力 比，相對 8038
  return { uhD: lim.dH, VtH: lim.VtH, T40G, d40: lim.d40, Vt40: lim.Vt40, rpm40: lim.n40 * 60, Icont: BAT().Icont, rho, ct, cp, nMax, rpmMax: nMax * 60, TmaxG, TmaxIdealG, rpmIdeal: ft.ideal.n * 60, Iideal: ft.ideal.I, uh, qt, Pmax: ft.Pmech, limit, Imax: ft.I, Ibat: ft.Ibat, Vt: ft.Vt, Pin: ft.Pin, V };
}
const soundAt = h => 340.3 * Math.sqrt(1 - 2.2558e-5 * h);
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });

// 葉片數：從原本兩葉槳切出一片葉子，再依葉數複製旋轉
function bladeGroup(p, N) {
  p.blades ||= {};
  if (p.blades[N]) return p.blades[N];
  if (!p.oneBlade) {
    p.pivot.updateMatrixWorld(true);
    const inv = p.pivot.matrixWorld.clone().invert();
    const pos = [], nor = [];
    const tris = [];
    for (const m of p.orig) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const NM = new THREE.Matrix3().getNormalMatrix(M);
      const P = g.attributes.position, Nn = g.attributes.normal;
      for (let i = 0; i < P.count; i += 3) {
        const t = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(P, i + j).applyMatrix4(M));
        const tn = [0, 1, 2].map(j => Nn ? new THREE.Vector3().fromBufferAttribute(Nn, i + j).applyMatrix3(NM).normalize() : new THREE.Vector3(0, 1, 0));
        if (M.determinant() < 0) { [t[1], t[2]] = [t[2], t[1]]; [tn[1], tn[2]] = [tn[2], tn[1]]; } // 鏡像槳要翻面
        tris.push([t, tn]);
      }
    }
    let far = new THREE.Vector3();
    for (const [t] of tris) for (const v of t) if (v.x * v.x + v.z * v.z > far.x * far.x + far.z * far.z) far.copy(v);
    const ax = new THREE.Vector3(far.x, 0, far.z).normalize();
    for (const [t, tn] of tris) {
      const c = t[0].clone().add(t[1]).add(t[2]).divideScalar(3);
      if (c.dot(ax) < 0) continue;
      t.forEach(v => pos.push(v.x, v.y, v.z)); tn.forEach(v => nor.push(v.x, v.y, v.z));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    p.oneBlade = g;
  }
  const grp = new THREE.Group();
  for (let k = 0; k < N; k++) {
    const b = new THREE.Mesh(p.oneBlade, p.mats[0]);
    b.rotation.y = (2 * Math.PI * k) / N;
    b.userData.propId = p.id; b.userData.pk = 'prop:' + p.id;
    const hull = new THREE.Mesh(p.oneBlade, outlineMat); hull.raycast = () => {}; hull.visible = outlineMat.uniforms.px.value > 0;
    b.add(hull); grp.add(b); p.meshes.push(b);
  }
  p.pivot.add(grp); p.blades[N] = grp;
  return grp;
}
let propSysVisible = true;
function applyBladeVis() {
  for (const p of Object.values(props)) {
    p.orig.forEach(m => { m.visible = propSysVisible && spec.B === 2; });
    if (spec.B !== 2) bladeGroup(p, spec.B);
    for (const [n, g] of Object.entries(p.blades || {})) g.visible = propSysVisible && +n === spec.B && spec.B !== 2;
  }
}
function applyPropModel() {
  markDirty();
  const k = spec.D / BASE.D;
  const ky = Math.sin(pitchAngle(spec.D, spec.P)) / Math.sin(pitchAngle(BASE.D, BASE.P));
  for (const p of Object.values(props)) p.pivot.scale.set(k, Math.max(0.4, Math.min(3, ky)), k);
  applyBladeVis();
}
function diaSVG() {
  const S = 150, c = S / 2, sc = (S / 2 - 6) / 0.13;
  const R = spec.D * IN / 2, R0 = BASE.D * IN / 2;
  let blades = '';
  for (let k = 0; k < spec.B; k++) {
    const a = (360 * k) / spec.B;
    blades += `<rect x="${c}" y="${c - 4}" width="${R * sc}" height="8" rx="4" fill="${SYSTEMS.prop.color}" stroke="#1c2a3a" stroke-width="1.2" transform="rotate(${a} ${c} ${c})"/>`;
  }
  return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="俯視圖：槳盤大小">
    <circle cx="${c}" cy="${c}" r="${R0 * sc}" fill="none" style="stroke:var(--muted)" stroke-dasharray="3 3"/>
    <circle cx="${c}" cy="${c}" r="${R * sc}" fill="rgba(226,85,27,.10)" stroke="${SYSTEMS.prop.color}" stroke-width="1.5"/>
    ${blades}
    <circle cx="${c}" cy="${c}" r="7" fill="${SYSTEMS.motor.color}" stroke="#1c2a3a" stroke-width="1.2"/>
  </svg>`;
}
function pitchSVG() {
  const W = 150, H = 96, base = 118, x0 = 16, y0 = H - 18;
  const circ = 2 * Math.PI * 0.75 * spec.D / 2;
  const h = Math.min(H - 30, spec.P / circ * base * 2);
  const th = pitchAngle(spec.D, spec.P) * 180 / Math.PI;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="螺距示意：轉一圈前進的距離">
    <line x1="${x0}" y1="${y0}" x2="${x0 + base}" y2="${y0}" style="stroke:var(--ink)"/>
    <line x1="${x0 + base}" y1="${y0}" x2="${x0 + base}" y2="${y0 - h}" stroke="#d9480f" stroke-width="2"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + base}" y2="${y0 - h}" stroke="#f6c445" stroke-width="4" stroke-linecap="round"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + base}" y2="${y0 - h}" stroke="#1c2a3a" stroke-width="0.8"/>
    <text x="${x0 + base / 2}" y="${y0 + 13}" text-anchor="middle" font-size="9" style="fill:var(--muted)" font-family="IBM Plex Mono, monospace">轉一圈（75% 半徑）</text>
    <text x="${x0 + base + 4}" y="${y0 - h / 2 + 3}" font-size="10" fill="#d9480f" font-family="IBM Plex Mono, monospace">P</text>
    <text x="${x0 + 22}" y="${y0 - 5}" font-size="10" style="fill:var(--ink)" font-family="IBM Plex Mono, monospace">θ ${th.toFixed(1)}°</text>
  </svg>`;
}
function drawCurve(cv, Tn, hoverT) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue('--ink').trim(), muted = css.getPropertyValue('--muted').trim(), line = css.getPropertyValue('--line').trim();
  const L = 52, B = 18, nMax = 30000, Tmax = Math.max(Tn(nMax), hoverT * 1.2);
  const X = n => L + (n / nMax) * (w - L - 8), Y = T => h - B - (T / Tmax) * (h - B - 8);
  g.strokeStyle = line; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = Y(Tmax * i / 4); g.beginPath(); g.moveTo(L, y); g.lineTo(w - 8, y); g.stroke(); }
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right';
  g.fillText(fmt(Tmax) + ' g', L - 4, Y(Tmax) + 3); g.fillText('0', L - 4, Y(0) + 3);
  [0, 15000, 30000].forEach(n => { g.textAlign = n === 0 ? 'left' : n === 30000 ? 'right' : 'center'; g.fillText(n === 0 ? '0' : n / 1000 + 'k rpm', X(n), h - 4); });
  g.strokeStyle = '#3b8fd6'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(hoverT)); g.lineTo(w - 8, Y(hoverT)); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#3b8fd6'; g.textAlign = 'left'; g.fillText('懸停所需', L + 4, Y(hoverT) - 4);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i <= 60; i++) { const n = nMax * i / 60; i ? g.lineTo(X(n), Y(Tn(n))) : g.moveTo(X(n), Y(Tn(n))); }
  g.stroke();
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(X(spec.rpm), Y(Tn(spec.rpm)), 5, 0, Math.PI * 2); g.fill(); g.stroke();
}
function updateProp() {
  const $ = id => info.querySelector('#' + id);
  if (!$('f-T')) { applyPropModel(); return; }
  const D = spec.D * IN, n = spec.rpm / 60, rho = rhoAt(spec.alt), ct = CT(spec.D, spec.P, spec.B), cp = CP(spec.D, spec.P, spec.B);
  const g0 = 9.80665;
  const TN = ct * rho * n * n * D ** 4, Tg = TN / g0 * 1000;
  const Pm = cp * rho * n ** 3 * D ** 5;
  const hoverTg = spec.mass / 4;
  const nH = Math.sqrt((hoverTg / 1000 * g0) / (ct * rho * D ** 4));
  const HO = hoverOps(), PeH = HO.Pe;
  const V = vNom(), Wh = spec.mah / 1000 * V;
  const tMin = HO.tMin;   // 全站共用：懸停總電流（含航電 3.5 W）、80% 容量
  const vTip = Math.PI * D * n, mach = vTip / soundAt(spec.alt);
  const eff = Tg / motorElec(n, Pm / (2 * Math.PI * n)).Pe;  // g/W（每顆：推力 ÷ 電功率）
  $('v-D').textContent = spec.D.toFixed(1) + ' in'; $('v-P').textContent = spec.P.toFixed(1) + ' in';
  $('v-code').textContent = `${Math.round(spec.D * 10)}${String(Math.round(spec.P * 10)).padStart(2, '0')} · ${spec.B} 葉`;
  $('v-rpm').textContent = fmt(spec.rpm) + ' rpm'; $('v-alt').textContent = fmt(spec.alt) + ' m'; $('v-mass').textContent = fmt(spec.mass) + ' g';
  $('v-cells').textContent = `${spec.cells}S · ${V.toFixed(1)} V`; $('v-mah').textContent = fmt(spec.mah) + ' mAh';
  info.querySelectorAll('[data-b]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.b === spec.B));
  $('svg-D').innerHTML = diaSVG(); $('svg-P').innerHTML = pitchSVG();
  const R = D / 2;
  $('note-D').innerHTML = `槳徑 ${fmt(D * 1000)} mm<br><span class="small">虛線：原本的 8 吋</span>`;
  $('note-P').innerHTML = `螺距比 ${(spec.P / spec.D).toFixed(2)}<br><span class="small">螺距（pitch）÷ 槳徑：每轉一圈理論前進距離相對於槳的大小。比值越大，同轉速的推力與消耗功率都越大，適合高速飛行；一般多旋翼約 0.3–0.6，競速機較高。</span>`;
  $('note-B').innerHTML = spec.B === 2 ? '' : `推力 ×${kB(spec.B).toFixed(2)}<br>功率 ×${kPB(spec.B).toFixed(2)}`;
  // 公式
  $('f-ct').textContent = ct.toFixed(3); $('f-rho').textContent = rho.toFixed(3);
  $('f-n').textContent = n.toFixed(1); $('f-d').textContent = D.toFixed(3);
  $('f-T').textContent = TN.toFixed(2) + ' N';
  $('f-cp').textContent = cp.toFixed(3); $('f-rho2').textContent = rho.toFixed(3);
  $('f-n2').textContent = n.toFixed(1); $('f-d2').textContent = D.toFixed(3); $('f-P').textContent = fmt(Pm, 1) + ' W';
  $('g-T').textContent = `${TN.toFixed(2)} N（≈ ${fmt(Tg)} g）`; $('g-ct').textContent = ct.toFixed(3) + '（估計值）';
  $('g-rho').textContent = rho.toFixed(3) + ' kg/m³'; $('g-n').textContent = `${n.toFixed(1)} rev/s（= ${fmt(spec.rpm)} rpm ÷ 60）`;
  $('g-d').textContent = `${D.toFixed(3)} m（= ${spec.D.toFixed(1)} in）`;
  // 結果
  $('r-T').textContent = fmt(Tg) + ' g'; $('r-T4').textContent = fmt(Tg * 4) + ' g';
  $('r-twr').textContent = (Tg * 4 / spec.mass).toFixed(2); $('r-twr').className = Tg * 4 < spec.mass ? 'warn' : '';
  $('r-hover').textContent = fmt(nH * 60) + ' rpm';
  $('r-tip').textContent = `${fmt(vTip)} m/s · ${(mach * 100).toFixed(0)}% 音速`; $('r-tip').className = mach > 0.6 ? 'warn' : '';
  $('r-eff').textContent = fmt(eff, 1) + ' g/W';
  const pf = propPerf();
  $('r-t40').textContent = `${fmt(pf.T40G * 4)} g（推重比 ${(pf.T40G * 4 / spec.mass).toFixed(1)}）`;
  $('r-tmax').textContent = fmt(pf.TmaxG * 4) + ' g'; $('r-tmax').className = pf.TmaxG * 4 < spec.mass ? 'warn' : '';
  $('r-uh').textContent = pf.uh > 1 ? '不足' : Math.round(pf.uhD * 100) + '%'; $('r-uh').className = pf.uh > 0.95 || pf.uhD > 0.8 * pf.d40 ? 'warn' : '';
  $('r-rpmmax').textContent = fmt(pf.rpmMax) + ' rpm · 相電流 ' + pf.Imax.toFixed(0) + ' A（估計值）';
  $('g-cp').textContent = cp.toFixed(3) + '（估計值）';
  $('g-rho2').textContent = rho.toFixed(3) + ' kg/m³'; $('g-n2').textContent = `${n.toFixed(1)} rev/s（= ${fmt(spec.rpm)} rpm ÷ 60）`; $('g-d2').textContent = `${D.toFixed(3)} m（= ${spec.D.toFixed(1)} in）`;
  $('r-ph').textContent = `${fmt(PeH)} W（含航電 ${fmt(HO.Vt * HO.Itot)} W）`; $('r-time').textContent = fmt(tMin, 1) + ' 分鐘';
  const cpt = $('cv-ptime'); if (cpt) drawTimeChart(cpt);   // 12/11：電池節數、容量滑桿 → 懸停時間曲線與標記（battery.js）
  drawCurve($('curve'), rpm => { const nn = rpm / 60; return ct * rho * nn * nn * D ** 4 / g0 * 1000; }, hoverTg);
  applyPropModel();
}
function bindProp() {
  const bind = (id, key) => { const el = info.querySelector('#' + id); if (!el) return; el.value = spec[key];
    el.addEventListener('input', () => { spec[key] = +el.value; updateProp(); }); };
  [['s-D', 'D'], ['s-P', 'P'], ['s-rpm', 'rpm'], ['s-alt', 'alt'], ['s-mass', 'mass'], ['s-cells', 'cells'], ['s-mah', 'mah']].forEach(a => bind(...a));
  ['s-cells', 's-mah'].forEach(id => { const el = info.querySelector('#' + id); if (el) el.addEventListener('input', () => { syncBatMass(); const ms = info.querySelector('#s-mass'); if (ms) ms.value = spec.mass; updateProp(); }); });
  info.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', () => { spec.B = +b.dataset.b; updateProp(); }));
  info.querySelector('#prop-reset').addEventListener('click', () => {
    Object.assign(spec, BASE); info.querySelector('#s-D').value = spec.D; info.querySelector('#s-P').value = spec.P; updateProp();
  });
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term);
    const on = () => tgt && tgt.closest('.ctl, .viz-row')?.classList.add('hl'), off = () => tgt && tgt.closest('.ctl, .viz-row')?.classList.remove('hl');
    t.addEventListener('mouseenter', on); t.addEventListener('mouseleave', off);
    t.addEventListener('click', () => { if (!tgt) return; const pg = tgt.closest('.page'); if (pg && pg.hidden) showTab(pg.dataset.page);
      tgt.scrollIntoView({ block: 'center', behavior: 'smooth' }); tgt.focus(); const c = tgt.closest('.ctl, .viz-row'); if (c) { c.classList.add('hl'); setTimeout(() => c.classList.remove('hl'), 3000); } });
  });
  updateProp();
}

