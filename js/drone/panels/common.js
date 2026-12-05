// 原理圖鑑｜無人機頁：說明欄共用小工具、深入原理卡、頁面連動
'use strict';
// ---- 其他零件：馬達、電變 ----
const PART_NUM = { prop: '2', motor: '3', esc: '4', battery: '5', fc: '7–8' };
const PART_NAME = { prop: '螺旋槳', motor: '馬達', esc: '電變', battery: '電池', fc: '飛控' };
const motorSpec = { d: 28, h: 7, kv: (window.PARTS && PARTS.motor.kv) || 1300, I: 10, vis: 40 };
const escSpec = { A: 45, proto: 'dshot', thr: 0.3, csp: 30 };
const partGroups = {};          // 'motor:M1' -> { meshes, mats, color }
const motorPivots = {};         // M1 -> { pivot, H0 }
const POLE_PAIRS = 7, SLOTS = 12;
const keyOf = (p, id) => p + ':' + id;
const partOfKey = k => k ? k.split(':')[0] : null;
const idOfKey = k => k ? k.split(':')[1] : null;
const selId = () => idOfKey(selected);
function isWire(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.wire) return true; return false; }
function partOf(o) { for (let n = o; n; n = n.parent) if (n.userData && n.userData.part) return n.userData.part; return ''; }
function buildPartGroups(model) {
  const pv = Object.entries(props).map(([id, p]) => [id, p.pivot.getWorldPosition(new THREE.Vector3())]);
  const nearest = v => pv.reduce((a, b) => (Math.hypot(b[1].x - v.x, b[1].z - v.z) < Math.hypot(a[1].x - v.x, a[1].z - v.z) ? b : a))[0];
  const ms = [];
  model.traverse(o => { if (o.isMesh && o.material !== outlineMat) ms.push(o); });
  for (const m of ms) {
    const part = isWire(m) ? '' : partOf(m);
    if (!['motor', 'esc', 'battery', 'fc', 'gps', 'rx', 'telem', 'pm'].includes(part)) continue;
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
    const id = (part === 'motor' || part === 'esc') ? nearest(c) : 'main', k = keyOf(part, id);
    m.material = m.material.clone(); m.userData.pk = k;
    const g = partGroups[k] ||= { meshes: [], mats: [], color: '#' + m.material.color.getHexString() };
    g.meshes.push(m); g.mats.push(m.material);
  }
  // 馬達樞軸：底部中心，用來縮放
  for (const id of Object.keys(props)) {
    const g = partGroups[keyOf('motor', id)]; if (!g) continue;
    const box = new THREE.Box3(); g.meshes.forEach(m => box.expandByObject(m));
    const c = box.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group(); pivot.position.set(c.x, box.min.y, c.z);
    scene.add(pivot); pivot.updateMatrixWorld(true);
    g.meshes.forEach(m => pivot.attach(m));
    craft.attach(pivot);
    motorPivots[id] = { pivot, H0: box.max.y - box.min.y };
    props[id].baseY = props[id].pivot.position.y;
  }
}
function applyMotorModel() {
  markDirty();
  const sxz = motorSpec.d / 28, sy = (20 + motorSpec.h) / 27;
  for (const [id, mp] of Object.entries(motorPivots)) {
    mp.pivot.scale.set(sxz, sy, sxz);
    if (props[id] && props[id].baseY !== undefined) props[id].pivot.position.y = props[id].baseY + (sy - 1) * mp.H0;
  }
}
const statorVol = () => Math.PI * (motorSpec.d / 2) ** 2 * motorSpec.h / 1000; // cm³（外徑估算）
const motorScale = () => (motorSpec.d ** 2 * motorSpec.h) / (28 ** 2 * 7);
const kt = () => 60 / (2 * Math.PI * motorSpec.kv);                              // N·m/A
// 單顆馬達在轉速 n（rev/s）、負載扭力 Q 下的電氣量：相電流 I = Q/K_t + I₀，電功率 = I·(n/K_V + I·R_loop)
function motorElec(n, Q) {
  const I0 = ((window.PARTS && PARTS.motor) || { I0: 1.3 }).I0, I = Q / kt() + I0, Ve = n * 60 / motorSpec.kv + I * rLoop();
  return { I, Ve, Pe: I * Ve };
}
// 懸停的電池側：四顆電功率加總 ÷ 電池端電壓；端電壓 = 標稱 − 電池電流 × 內阻（迭代）
function hoverOps() {
  const L = motorLoads(), e = motorElec(L.nH, L.QH), Voc = vNom(), Rp = rPack();
  let Vt = Voc, Ibat = 0;
  for (let i = 0; i < 20; i++) { Ibat = 4 * e.Pe / Vt; Vt = Voc - Ibat * Rp; }
  // 航電（飛控、GPS、接收機、數傳）約 3.5 W，經分電板 5 V 降壓供電（估計值）；全站懸停時間都用這個總電流、80% 容量計算
  const Pav = 3.5, Itot = Ibat + Pav / Vt, tMin = 0.8 * spec.mah / 1000 / Itot * 60;
  return { n: L.nH * 60, I: e.I, Ibat, Vt, Pe: 4 * e.Pe, D: e.Ve / Vt, Voc, Pav, Itot, tMin };
}
function motorLoads() {
  const pf = propPerf(), D = spec.D * IN;
  const nH = Math.sqrt((spec.mass / 4 / 1000 * 9.80665) / (pf.ct * pf.rho * D ** 4));
  const QH = pf.cp * pf.rho * nH ** 2 * D ** 5 / (2 * Math.PI);           // P/ω
  const QM = pf.cp * pf.rho * pf.nMax ** 2 * D ** 5 / (2 * Math.PI);
  const I0 = ((window.PARTS && PARTS.motor) || { I0: 1.3 }).I0;                 // 空載電流（鐵損＋摩擦）
  return { pf, nH, QH, QM, IH: QH / kt() + I0, IM: QM / kt() + I0, I0 };
}

// ---- 小工具 ----
const fxBlock = (main, calcId) => `<div class="fx"><span class="main">${main}</span><span class="calc" id="${calcId}"></span></div>`;
const ctl = (id, label, min, max, step) => `<div class="ctl"><label for="${id}">${label}</label><output id="o-${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
// 結果格下方的小字：這個數字怎麼算出來的
const RES_HOW = {
  // 螺旋槳・推力
  'r-T': '= C<sub>T</sub>·ρ·n²·D⁴ ÷ g', 'r-T4': '= 單顆推力 × 4', 'r-twr': '= 四顆總推力 ÷ 全機重量',
  'r-hover': '單顆推力 = 全機重量 ÷ 4 時的轉速', 'r-tmax': '= 4 · C<sub>T</sub>·ρ·n<sub>max</sub>²·D⁴，n<sub>max</sub> 已計入電池內阻壓降（估計值）', 'r-uh': '= 馬達端電壓 ÷ 電池端電壓（PWM 佔空比）；每顆推力 = 全機重量 ÷ 4 時', 'r-t40': '= 4 · C<sub>T</sub>·ρ·n²·D⁴，n 為電池電流 = 40 A（原廠上限）時的轉速，作為設計值',
  // 螺旋槳・消耗功率
  'r-tip': '= π·D·n，÷ 音速', 'r-eff': '= 單顆推力 ÷ 電功率，電功率 = I·(n/K<sub>V</sub> + I·R)，不計電變開關損耗（估計值）', 'r-ph': '= 4 顆馬達電功率，I = τ/K<sub>t</sub> + I<sub>0</sub>',
  'r-time': '= 容量 × 80% ÷ 懸停總電流（四顆馬達 + 航電約 3.5 W，估計值）', 'r-rpmmax': 'V<sub>t</sub> = I·R + n/K<sub>V</sub>、K<sub>t</sub>(I − I<sub>0</sub>) = 槳阻力矩，V<sub>t</sub> = 標稱電壓 − 4I·R<sub>電池</sub>',
  // 電池
  'r-bfull': '= S × 4.2 V', 'r-bnom': '= S × 3.7 V（原廠標示）', 'r-bmin': '= S × 3.0 V',
  'r-bwh': '= 標稱電壓 × 容量', 'r-bmass': '= 能量 ÷ 206 Wh/kg（估計值）', 'r-btot': '全機重量設定，換電池時自動加減', 'r-btime': '= 容量 × 80% ÷ 懸停總電流（含航電，估計值）',
  'r-bih': '= 四顆電功率 ÷ 電池端電壓', 'r-bim': '= 4 × 單顆滿油門相電流（佔空比 = 1），已計入電池壓降', 'r-bimax': '= C × 容量；原廠標示最大 40 A', 'r-bmar': '= 1 − 滿油門電流 ÷ 連續上限；超過時只能短暫使用', 'r-bvt': '= 標稱電壓 − 滿油門電流 × 電池內阻',
  // 電子調速器
  'r-eih': '= 懸停扭力 ÷ K<sub>t</sub> + I<sub>0</sub>', 'r-eim': '= 滿油門扭力 ÷ K<sub>t</sub> + I<sub>0</sub>', 'r-emar': '= 1 − 滿油門電流 ÷ 額定電流', 'r-epw': '= 滿油門相電流 × 電池端電壓（佔空比 = 1，已計入壓降）',
  // 馬達
  'r-mvol': '= π(d/2)²·h', 'r-mscale': '= d²·h ÷ (28²·7)，相對 2807', 'r-mpmax': '滿油門平衡點的軸功率', 'r-mrpm': '滿油門平衡點的轉速',
  'r-n0': '= K<sub>V</sub> × V', 'r-nmax': 'V = I·R + n/K<sub>V</sub> 與槳阻力矩的交點', 'r-lim': 'I·R 壓降讓轉速低於空載', 'r-nh': '單顆推力 = 全機重量 ÷ 4 時的轉速',
  'r-qh': '= C<sub>P</sub>·ρ·n²·D⁵ ÷ 2π（懸停轉速）', 'r-ih': '= 懸停扭力 ÷ K<sub>t</sub> + I<sub>0</sub>', 'r-qm': '= C<sub>P</sub>·ρ·n<sub>max</sub>²·D⁵ ÷ 2π', 'r-im': '= 滿油門扭力 ÷ K<sub>t</sub> + I<sub>0</sub>',
  // 飛控
  'r-os': '= 響應最高點超出目標的比例', 'r-ts': '最後一次離開目標 ±5% 的時間', 'r-ess': '= |1 − 2 s 時的響應|',
  'r-pp': '= 1013.25·(1 − h/44330)<sup>5.255</sup>', 'r-dpm': '= p(h) − p(h + 1 m)', 'r-hn': '= 感測雜訊 ÷ 每公尺壓差', 'r-simh': '遙控器模擬中的高度',
  // 1 簡介、機架、分電板
  'r-wsum': '= 材料清單各項相加', 'r-wmeas': '= 全機重量設定', 'r-wother': '= 實測 − 清單合計', 'r-wtwr': '= 電池 40 A 上限時的總推力 ÷ 起飛重量（設計值）',
  'r-frot': '= 懸停轉速 ÷ 60', 'r-fbl': '= 轉頻 × 槳葉數', 'r-att': '= 20·log|H(f<sub>槳</sub>)|，二階巴特沃斯 |H| = 1/√(1 + (f/f<sub>c</sub>)⁴)', 'r-lag': '= atan2(√2 x, 1 − x²)，x = 10 Hz ÷ f<sub>c</sub>；換算時間 = φ ÷ (360° × 10 Hz)',
  'r-pih': '= 四顆電功率 ÷ 電池端電壓', 'r-pim': '= 4 × 單顆滿油門相電流（佔空比 = 1），已計入電池壓降', 'r-plh': '= I<sub>懸停</sub>²·R', 'r-plm': '= I<sub>滿油門</sub>²·R',
  'r-vadc': '= 電池電壓 ÷ V_DIV', 'r-iadc': '= 電流 ÷ A_PER_V', 'r-vb': '= S × 4.0 V（示意）', 'r-ib': '遙控器模擬的總電流，未解鎖時 0.4 A',
  // GPS、數傳
  'r-mh': '示意值 30°', 'r-mm': '= 真實航向 + 偏差', 'r-me': '= 干擾電流 × 0.9°/A（估計值）',
  'r-prx': '= 發射功率 + 2 × 天線增益 − 路徑損耗', 'r-sens': '數傳模組規格', 'r-marg': '= 收到功率 − 靈敏度',
  'r-bps': '= 57600 ÷ 10 位元（含起始、停止位）', 'r-hz': '= 每秒位元組 ÷ 40 位元組',
};
const resBox = items => `<div class="res">${items.map(([id, l]) => `<div><span>${l}</span><b id="${id}"></b>${RES_HOW[id] ? `<small class="how">${RES_HOW[id]}</small>` : ''}</div>`).join('')}</div>`;
function header(part, id, sub, specTxt, tabs) {
  return `<div class="ph">
    <button type="button" class="panel-close" id="back" aria-label="關閉說明欄">×</button>
    <div class="eyebrow">${PART_NUM[part]} ${PART_NAME[part]} · ${id}</div>
    <h2>${MOTORS[id].pos}${PART_NAME[part]}</h2>
    <p class="sub">${sub}</p>
    <div class="spec-line">規格 <span class="code" id="v-code">${specTxt}</span></div>
    ${PART_TOPIC[part] ? `<button type="button" class="topic-link" data-topic="${part}" data-id="${id}">深入原理 <b>${PART_TOPIC[part][1]}</b> →</button>` : ''}
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join('')}</div>
  </div>`;
}
// 零件說明欄講「這台機上的這一顆」；原理放在它底下的小節（例：3.1–3.4）
const PART_TOPIC = { motor: ['motor', '3 馬達原理', '從有刷馬達開始：磁場與受力、換向、無刷、伺服、步進'], prop: ['prop', '2 螺旋槳原理', '動量理論、葉素理論、翼型與失速、效率、噪音、地面效應'], esc: ['esc', '4 電子調速器原理', '三相橋、PWM、換相時機、DShot、韌體、四合一、損耗'], battery: ['battery', '5 電池原理', '鋰離子遷移、充電、放電曲線、內阻、電池種類'], pm: ['pm', '6 分電板原理', '銅箔配電、分壓器、分流電阻、降壓轉換器、電量估計'], fc: ['sensor', '7 感測器原理', 'MEMS 加速度計與陀螺儀、姿態估計、氣壓計、磁力計、振動濾波'], fcctl: ['control', '8 飛行控制原理', '串級 PID、擾動與延遲、混控、卡爾曼濾波'], gps: ['comms', '9 GNSS 定位原理', '偽距、精度因子、誤差來源、RTK', 1], rx: ['comms', '9 遙控鏈路原理', '鏈路預算、展頻跳頻、SBUS、失控保護', 4], telem: ['comms', '9 數傳原理', '鏈路預算、資料率、MAVLink 頻寬', 3], frame: ['frame', '10 機架原理', '構型、軸距與槳、材料、共振、重心、推重比'] };
window.droneSpec = spec;
document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g && window.LINK) { const [v, st] = g.dataset.goto.split(':'); if (v === 'intro') window.LINK.go('drone', { open: 'intro:main', tab: st || undefined }); else window.LINK.go(v, { step: +st || 0 }); e.preventDefault(); return; }
  const b = e.target.closest('.topic-link'); if (!b || !window.LINK) return;
  const v = PART_TOPIC[b.dataset.topic][0]; window.LINK.go(v, v === 'motor' ? { type: 'brushed', from: b.dataset.id, step: 0 } : { from: b.dataset.id, part: b.dataset.topic, step: PART_TOPIC[b.dataset.topic][3] || 0 }); });
// 全站共用的本機工作點：原理頁只讀這裡，不自己重算
window.droneMotorOps = () => { const L = motorLoads(), pf = L.pf, D = spec.D * IN, H = hoverOps(), B = BAT();
  return { kv: motorSpec.kv, cells: spec.cells, mah: spec.mah, mass: spec.mass, vnom: vNom(), Rpack: rPack(), Icont: B.Icont, Rloop: rLoop(),
    Tmax: pf.ct * pf.rho * pf.nMax ** 2 * D ** 4, TmaxIdeal: pf.TmaxIdealG / 1000 * 9.80665, twr: 4 * pf.TmaxG / spec.mass, twrIdeal: 4 * pf.TmaxIdealG / spec.mass, twr40: 4 * pf.T40G / spec.mass, T40: pf.T40G / 1000 * 9.80665, d40: pf.d40, Vt40: pf.Vt40, uhD: pf.uhD,
    hover: { n: H.n, q: L.QH, I: H.I, Ibat: H.Ibat, Vt: H.Vt, Pe: H.Pe, D: H.D, Pav: H.Pav, Itot: H.Itot, tMin: H.tMin },
    full: { n: pf.rpmMax, q: L.QM, I: pf.Imax, Ibat: pf.Ibat, Vt: pf.Vt, nIdeal: pf.rpmIdeal, Iideal: pf.Iideal } }; };
function takeDroneLink() {
  if (document.body.dataset.view !== 'drone' || !window.LINK) return;
  const p = window.LINK.take('drone'); if (!p || !p.open) return;
  const tryOpen = () => { if (document.getElementById('loading').classList.contains('done')) { if (p.tab) activeTabs[partOfKey(p.open)] = p.tab; openPanel(p.open); } else setTimeout(tryOpen, 200); };
  tryOpen();
}
addEventListener('hashchange', () => setTimeout(takeDroneLink, 0)); setTimeout(takeDroneLink, 0);
function bindSliders(map, obj, cb) {
  for (const [id, key] of map) {
    const el = info.querySelector('#' + id); if (!el) continue;
    el.value = obj[key]; el.addEventListener('input', () => { obj[key] = +el.value; cb(); });
  }
}
const $i = id => info.querySelector('#' + id);
const setT = (id, t, warn) => { const e = $i(id); if (e) { e.textContent = t; e.className = warn ? 'warn' : ''; } };

