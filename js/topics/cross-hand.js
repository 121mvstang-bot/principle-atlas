// 原理圖鑑｜Corolla Cross 頁 3.1–3.4、4.2：直接在 3D 上用手轉零件。抓住一個、固定一個，其他照齒數跟著轉
// 骨架接法（cross-lab.js，模組都建好之後）：const hand = createCrossHand({ lab, s, want, U, hand: mods.trans.hand });  tick 裡在 m.update(s) 之前：hand.update(dt)
// 每個可以抓的零件有一個看不見的簡單形狀當抓取範圍，不必對幾萬個三角形做點選。
import * as THREE from 'three';
import { engineHand } from './cross-hand-eng.js?v=1500';
import { TEETH as Z, RATIO, WHEEL, CAR } from './cross-spec.js?v=1500';
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// 三個零件一組，角度滿足 Σ 係數 × 角度 = 0：抓一個、固定一個，第三個就定下來
const PSD = { m: { e: { n: '引擎', c: '#3c74c8', k: -(Z.sun + Z.ring) }, r: { n: '環齒輪', c: '#3d9a5f', k: Z.ring }, s: { n: 'MG1', c: '#e0861a', k: Z.sun } }, lock: { e: 'r', r: 'e', s: 'r' },
  say: { 'e|r': '車輪固定，引擎扭矩只能帶動 MG1。停車充電就是這個狀態。', 'r|e': '引擎熄火，車子在走。MG1 倒著空轉，不出力。', 's|r': 'MG1 反過來帶引擎，引擎就這樣被發動。車上沒有另外裝啟動馬達。', 'e|s': 'MG1 固定時，引擎的轉速全部傳到車輪。', 'r|s': 'MG1 固定住的時候，推動車輪，引擎也得跟著轉。', 's|e': '引擎固定住，MG1 和車輪轉的方向相反。' } };
const DIF = { m: { l: { n: '左輪', c: '#4f7fb8', k: 1 }, c: { n: '差速器殼', c: '#7d8896', k: -2 }, r: { n: '右輪', c: '#b06a3b', k: 1 } }, lock: { l: 'c', r: 'c', c: null },
  say: { 'l|c': '殼不動，轉左輪，右輪就往反方向轉。中間的小傘齒輪在傳力。', 'r|c': '殼不動，轉右輪，左輪就往反方向轉。中間的小傘齒輪在傳力。', 'c|': '直走的時候，兩輪跟著殼一起轉，裡面的小齒輪不動。', 'c|l': '左輪卡住，右輪會用兩倍的速度轉。一邊打滑的時候很像這樣。', 'c|r': '右輪卡住，左輪會用兩倍的速度轉。一邊打滑的時候很像這樣。', 'l|r': '右輪固定，左輪轉兩圈，殼才轉一圈。', 'r|l': '左輪固定，右輪轉兩圈，殼才轉一圈。' } };
const F1 = x => (Math.abs(x) < 0.05 ? 0 : x).toFixed(1);

export function createCrossHand({ lab, s, want, U = {}, hand: H, eng = null }) {
  const { I, C, E, F, w } = H, prox = [], root = new THREE.Group(), hid = new THREE.MeshBasicMaterial(); hid.visible = false; lab.scene.add(root);
  // ---------- 發亮：同一份幾何再畫一層半透明的橘色 ----------
  const glowM = new THREE.MeshBasicMaterial({ color: '#ff8a1f', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  function glow(p, on) { if (on && !p.g) { p.g = []; for (const o of p.parts()) o.traverse(m => { if (m.isMesh && m.userData.base && m.geometry) p.g.push(m); }); p.g = p.g.map(m => { const q = new THREE.Mesh(m.geometry, glowM); q.position.copy(m.position); q.quaternion.copy(m.quaternion); q.raycast = () => {}; q.renderOrder = 2; q.userData.src = m; m.parent.add(q); return q; }); }
    if (p.g) p.g.forEach(q => { q.visible = on && q.userData.src.visible; }); p.lit = on; }
  let lit = null; const light = p => { if (lit === p) return; if (lit) glow(lit, false); lit = p; if (p) glow(p, true); lab.dirty(); };
  // ---------- 可以抓的零件 ----------
  const cyl = (c, r, a, b) => new THREE.CylinderGeometry(r, r, b - a, 28).rotateX(Math.PI / 2).translate(c[0], c[1], (a + b) / 2), cube = (a, b) => new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const sys = { psd: PSD, dif: DIF };
  function grab(secs, geo, o) { const m = new THREE.Mesh(geo, hid), p = { secs, mesh: m, ...o }; m.visible = false; root.add(m); prox.push(p); let last = 0, lastT = 0, lx = 0, got = 0, pre = 0;
    lab.drag(m, { cursor: o.cursor || 'grab', start(q) { light(p); used = true; vel = 0; got = 0; pre = 0; if (o.press && !on) U.wheelHold = o.press; if (o.down) o.down(); last = Math.atan2(q.y - (o.c ? o.c[1] : 0), q.x - (o.c ? o.c[0] : 0)); lx = q[o.ax || 'x']; lastT = performance.now(); },
      move(q) { let d; if (o.ax) { d = q[o.ax] - lx; lx = q[o.ax]; } else { const x = q.x - o.c[0], y = q.y - o.c[1]; if (Math.hypot(x, y) < 0.06) return; const a = Math.atan2(y, x); d = a - last; d -= Math.round(d / TAU) * TAU; last = a; } const t = performance.now(), v = d / Math.max(0.008, (t - lastT) / 1000); lastT = t; if (!got) { pre += d; if (Math.abs(pre) < 0.035) return; got = 1; d = pre; U.wheelHold = ''; take(p); } vel += (clamp(v, -14, 14) - vel) * 0.35; o.turn(d, p); }, end() { U.wheelHold = ''; if (o.up) o.up(); if (!got && o.click) o.click(); if (performance.now() - lastT > 90) vel = 0; spin = o.ax || !got ? null : p; light(null); } }); return p; }
  const psd = (id, k = 1) => d => step(PSD, id, d * k), dif = id => d => step(DIF, id, d);
  const r2 = RATIO.ring, mg = Z.mg2 / Z.ringOut, ct = -Z.counter / Z.ringOut, Q = ['3.1'], P2 = ['3.2'], P3 = ['3.3'];
  // 3.1 四根軸
  grab([...Q, ...P2], cyl(I, 1.2, w(4), w(31)), { c: I, parts: () => H.damper, sys: 'psd', id: 'e', turn: psd('e') });
  grab(Q, cyl(I, 0.7, w(60), w(100)), { c: I, parts: () => H.ring, sys: 'psd', id: 'r', turn: psd('r') });
  grab(Q, cyl(I, 0.59, w(150), w(250)), { c: I, parts: () => H.mg1, sys: 'psd', id: 's', turn: psd('s'), main: 1 });
  grab([...Q, ...P3], cyl(E, 0.56, w(176), w(256)), { c: E, parts: () => H.mg2, sys: 'psd', id: 'r', turn: psd('r', mg), main: 1 });
  grab([...Q, ...P3], cyl(C, 0.56, w(60), w(140)), { c: C, parts: () => H.counter, sys: 'psd', id: 'r', turn: psd('r', ct) });
  grab(P3, cyl(F, 0.94, w(106), w(140)), { c: F, parts: () => H.diff, sys: 'psd', id: 'r', turn: psd('r', r2) });
  // 3.2 行星組：太陽、行星架、環各自可以抓
  grab(P2, cyl(I, 0.7, w(61), w(91)), { c: I, parts: () => H.ring, sys: 'psd', id: 'r', turn: psd('r') });
  grab(P2, cyl(I, 0.55, w(64), w(95)), { c: I, parts: () => H.carrier, sys: 'psd', id: 'e', turn: psd('e'), main: 1 });
  grab(P2, cyl(I, 0.225, w(64), w(130)), { c: I, parts: () => H.sun, sys: 'psd', id: 's', turn: psd('s') });
  grab(P2, cyl(C, 0.56, w(60), w(150)), { c: C, parts: () => H.counter, sys: 'psd', id: 'r', turn: psd('r', ct) });
  // 3.4 左右輪與差速器殼
  const wh = (n, sg, id) => { const W = WHEEL[n]; grab(['3.4'], cyl(W, 3.4, Math.min(W[2] - 1.1, W[2] + 1.1), W[2] + 1.1), { c: W, parts: () => [lab.scene.getObjectByName('wheel.' + n)].filter(Boolean), sys: 'dif', id, turn: dif(id), main: id === 'l', press: n }); grab(['3.4'], cyl(F, 0.5, Math.min(sg * 1.7, sg * 6.6), Math.max(sg * 1.7, sg * 6.6)), { c: F, parts: () => [H.half[id === 'l' ? 0 : 1]], sys: 'dif', id, turn: dif(id) }); };
  wh('fl', 1, 'l'); wh('fr', -1, 'r'); grab(['3.4'], cyl(F, 1.05, w(56), w(156)), { c: F, parts: () => H.diff, sys: 'dif', id: 'c', turn: dif('c') });
  // 4.2 變頻器：掃過功率模組＝自己切換三相；升壓電感上下拖＝調電壓；蓋子可以掀
  let lift = 0; const V = 1.62;
  grab(['4.2'], cube([-2.8, 6.4, 0.7], [-1.36, 7.17, 1.98]), { ax: 'x', cursor: 'ew-resize', parts: () => [H.inv.modules], id: 'ph', main: 1, turn: d => turnR(d / V * TAU / 4 * mg) });
  grab(['4.2'], cube([-1.34, 7.0, 0.36], [0.36, 7.62, 2.36]), { ax: 'y', cursor: 'ns-resize', parts: () => [H.lid], id: 'lid', free: 1, turn: (d, p) => { lift = clamp(lift + d, 0, 1.7); H.lid.position.y = lift; p.mesh.position.y = lift; } });
  grab(['4.2'], cube([-0.92, 6.38, 1.5], [-0.2, 6.96, 2.1]), { ax: 'y', cursor: 'ns-resize', parts: () => [H.inv.reactor], id: 'volt', free: 1, when: () => lift > 0.7, turn: d => { const el = lab.q('cx-u'); if (!el) return; volt = clamp(volt + d * 260, 200, 600); el.value = Math.round(volt / 10) * 10; el.dispatchEvent(new Event('input')); } });

  const EX = eng ? engineHand({ lab, s, U, eng, grab, cyl, cube }) : null;   // 第 2 章引擎：cross-hand-eng.js

  // ---------- 狀態：手動時引擎與車速歸零，角度直接由手決定 ----------
  let sec = '', on = false, act = null, lock = null, saved = null, vel = 0, spin = null, n = {}, volt = 500, pulse = 0, used = false;
  function take(p) { used = true; pulse = 0; spin = null; if (p.free) return;
    if (!on) { saved = { v: want.v, e: want.e, thr: want.thr, brake: want.brake, mode: s.mode }; on = true; n = {}; want.v = want.e = want.thr = want.brake = 0; s.v = s.rpm.e = s.brake = 0; s.mode = 'hand'; lab.sync(); }
    if (p.sys) { const S = sys[p.sys]; if (act !== p.id) n = {}; act = p.id; if (!lock || lock === act) lock = S.lock[act]; } hud(true); }
  function release() { if (!on) return; on = false; spin = null; act = lock = null; if (saved && !want.v && !want.e) { const { mode, ...q } = saved; Object.assign(want, q); s.mode = mode; } else if (s.mode === 'hand') s.mode = 'cruise'; saved = null; lab.sync(); hud(true); }
  const add = (k, d) => { n[k] = (n[k] || 0) + d / TAU; };
  function turnR(dr, de = 0) { const a = s.ang, c = dr / r2; a.e += de; a.ring += dr; a.mg1 += ((Z.sun + Z.ring) * de - Z.ring * dr) / Z.sun; a.counter -= dr * Z.ringOut / Z.counter; a.mg2 += dr / mg; a.wheel += c; a.wl += c; a.wr += c; add('mg2', dr / mg); add('ct', -dr * Z.ringOut / Z.counter); add('w', c); }
  function step(S, id, d) { const L = lock && lock !== id ? lock : null, o = { [id]: d }, M = S.m; if (L) { const t = Object.keys(M).find(k => k !== id && k !== L); o[L] = 0; o[t] = -M[id].k * d / M[t].k; } else for (const k in M) o[k] = d;   // 沒有固定任何一個：整組一起轉（直走）
    for (const k in o) add(k, o[k]); if (S === PSD) turnR(o.r, o.e); else { const a = s.ang, q = (o.l - o.r) / 2; turnR(o.c * r2); a.wl += q; a.wr -= q; } hud(); lab.dirty(); }

  // ---------- 下方的小面板：誰轉了幾圈、誰固定住 ----------
  const css = document.createElement('style'); css.textContent = `.crx-hand { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 8; width: max-content; max-width: min(470px, calc(100% - 250px)); padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--ink); font-size: .84rem; line-height: 1.55; box-shadow: 0 6px 22px rgb(20 30 45 / .1); }
.crx-hand .r { display: flex; gap: 6px; } .crx-hand .r > * { flex: 1 1 0; min-width: 96px; padding: 5px 9px 6px; border: 1px solid var(--line); border-top: 3px solid var(--c); border-radius: 8px; background: none; color: inherit; text-align: left; font: inherit; line-height: 1.35; }
.crx-hand .r button { cursor: pointer; } .crx-hand .r button:hover { border-color: var(--c); } .crx-hand .r span { display: flex; justify-content: space-between; gap: 8px; font-size: .76rem; color: var(--muted); white-space: nowrap; } .crx-hand .r b { font: 600 1.02rem var(--font-mono); white-space: nowrap; }
.crx-hand .r .hold { background: color-mix(in srgb, var(--ink) 8%, transparent); } .crx-hand .r .me { box-shadow: inset 0 0 0 1px var(--c); } .crx-hand p { margin: 0; } .crx-hand .go + p { padding-top: 0; } .crx-hand .go:not([hidden]) + p { margin-top: 7px; } .crx-hand .go { float: right; margin: 5px 0 0 12px; padding: 3px 10px; border: 1px solid var(--line); border-radius: 7px; background: none; color: inherit; font: inherit; cursor: pointer; }
.crx-hand i { display: block; height: 4px; margin-top: 4px; border-radius: 2px; background: var(--line); overflow: hidden; } .crx-hand i::before { content: ""; display: block; height: 100%; width: var(--p); background: var(--c); }
.crx-hand[hidden], .crx-hand [hidden] { display: none !important; }
@media (max-width: 860px) { .crx-hand { bottom: 46px; max-width: calc(100% - 16px); padding: 7px 8px; font-size: .78rem; } .crx-hand .r > * { min-width: 0; padding: 3px 7px 4px; } .crx-hand .r b { font-size: .92rem; } }`; document.head.appendChild(css);
  const box = document.createElement('div'); box.className = 'crx-hand'; box.hidden = true; box.setAttribute('aria-live', 'off'); box.innerHTML = '<div class="r"></div><button type="button" class="go">恢復自動運轉</button><p></p>'; lab.stage.appendChild(box);
  const [row, go, txt] = box.children; go.onclick = release; row.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b || !act) return; const S = sec === '3.4' ? DIF : PSD, k = b.dataset.m; if (k === act) return; lock = lock === k && S === DIF ? null : k; n = {}; hud(true); });
  const HINT = { '3.1': '抓住任何一根軸，繞圈拖。', '3.2': '抓住藍色的行星架繞圈拖。橘色和綠色也可以抓。', '3.3': '抓住 MG2 的轉子繞圈拖，試著讓車輪走完一圈。', '3.4': '按住一個前輪不讓它轉，看另一邊。也可以抓著繞圈拖。', '4.2': '在銅腳上左右拖，自己切換三相電。蓋子可以往上掀。', ...(EX ? EX.hint : {}) };
  function hud(full) { if (!HINT[sec]) { box.hidden = true; return; } const ex = EX && EX.hud[sec]; box.hidden = false; go.hidden = !on; row.hidden = !on && !ex; if (!on && !ex) { txt.textContent = HINT[sec]; return; }
    let R, say; if (ex) { ({ R, say } = ex(on)); if (!used) say = HINT[sec]; } else if (sec === '4.2') { const a = s.ang.mg2 * 4; R = ['U 相', 'V 相', 'W 相'].map((t, i) => { const v = Math.sin(a - i * TAU / 3); return { t, c: v >= 0 ? '#e8590c' : '#3b6fc4', v: `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`, p: Math.abs(v) }; }); say = `三相輪完一次，轉子走四分之一圈，因為它有 8 個磁極。目前 ${(n.mg2 || 0).toFixed(2)} 圈。`; }
    else if (sec === '3.3') { const W = n.w || 0, p = Math.abs(W); R = [['MG2', '#5b80bd', n.mg2], ['中間軸', '#8b95a1', n.ct], ['車輪', '#3d9a5f', W]].map(([t, c, v], i) => ({ t, c, v: `${F1(v || 0)} 圈`, p: i === 2 ? Math.min(1, p) : null })); say = p >= 1 ? `車輪走完一圈，MG2 轉了 ${F1(Math.abs(n.mg2))} 圈。車子前進 ${(p * TAU * CAR.Rl / 10).toFixed(1)} 公尺。` : `車子移動了 ${(p * TAU * CAR.Rl / 10).toFixed(2)} 公尺。轉速降為 1/10.8，扭矩放大約 10.8 倍。`; }
    else { const S = sec === '3.4' ? DIF : PSD; R = Object.entries(S.m).map(([k, o]) => ({ k, t: o.n, c: o.c, v: k === lock ? '固定' : `${F1(n[k] || 0)} 圈`, tag: k === act ? '轉動中' : k === lock ? '' : S === DIF || k ? '點一下固定' : '', cls: k === act ? 'me' : k === lock ? 'hold' : '' })); say = S.say[`${act}|${lock || ''}`] || ''; }
    if (full || row.children.length !== R.length) row.innerHTML = R.map(o => `<${o.k ? `button type="button" data-m="${o.k}" aria-pressed="${o.k === lock}"` : 'div'}><span><em style="font-style:normal"></em><small></small></span><b></b><i hidden></i></${o.k ? 'button' : 'div'}>`).join('');
    R.forEach((o, i) => { const el = row.children[i], [a, b, c] = el.children, set = (x, t) => { if (x.textContent !== t) x.textContent = t; }; el.style.setProperty('--c', o.c); if (o.cls !== undefined) el.className = o.cls; set(a.children[0], o.t); set(a.children[1], o.tag || ''); set(b, o.v); c.hidden = o.p == null; if (o.p != null) el.style.setProperty('--p', `${Math.round(o.p * 100)}%`); }); if (txt.textContent !== say) txt.textContent = say; }

  // ---------- 滑鼠移過去發亮 ----------
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), cvs = lab.renderer.domElement; let ask = null;
  cvs.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && !e.buttons && HINT[sec]) ask = [e.clientX, e.clientY]; }); cvs.addEventListener('pointerleave', () => { ask = null; if (!lab.dragging) light(null); });
  function hover() { if (!ask || lab.dragging) return; const r = cvs.getBoundingClientRect(); v2.set((ask[0] - r.left) / r.width * 2 - 1, 1 - (ask[1] - r.top) / r.height * 2); ask = null; ray.setFromCamera(v2, lab.camera); const h = ray.intersectObjects(prox.filter(p => p.mesh.visible).map(p => p.mesh), false)[0]; light(h ? prox.find(p => p.mesh === h.object) : null); }

  // ---------- 變頻器裡的電流：腳位亮度跟著相位，匯流排的光點數跟著電流 ----------
  const N = 40, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd43b' }), N), o3 = new THREE.Object3D(), hot = new THREE.Color('#e03131'); let run = 0; dots.frustumCulled = false; dots.raycast = () => {}; H.invG.add(dots); dots.visible = false;
  function inverter(dt) { const u = lab.q('cx-u') ? +lab.q('cx-u').value : 500; if (!lab.dragging) volt = u; const amp = 40000 / u, k = Math.round(amp / 10), mov = on ? (lab.dragging ? 1 : 0) : 1; run = (run + dt * 0.5 * mov * (lab.reduce ? 0 : 1)) % 1;
    for (let i = 0; i < N; i++) { const b = i % 2, j = i >> 1, f = (j / k + (b ? -run : run) + 1) % 1; o3.position.set(-2.62 + 2.08 * f, 7.185, b ? 1.34 : 0.72); o3.scale.setScalar(j < k ? 1 : 0); o3.updateMatrix(); dots.setMatrixAt(i, o3.matrix); } dots.instanceMatrix.needsUpdate = true;
    H.inv.bar.material.emissive.copy(hot).multiplyScalar(Math.min(1, (200 / u) ** 2) * 0.75); H.inv.phase.forEach((q, r) => q.forEach((m, i) => { const v = Math.sin((r ? s.ang.mg2 : s.ang.mg1) * 4 - i * TAU / 3); m.material.emissive.set(v >= 0 ? '#ff5a14' : '#2f6bff').multiplyScalar(Math.abs(v) ** 1.5 * 0.95); })); }

  return { prox, get on() { return on; }, get act() { return act; }, get turned() { return n; }, release, update(dt) {
    if (s.sec !== sec) { if (on) { on = false; saved = null; if (s.mode === 'hand') s.mode = 'cruise'; } act = lock = spin = null; light(null); if (EX) EX.leave(); sec = s.sec; used = false; pulse = HINT[sec] && !lab.reduce ? 3.2 : 0; lift = 0; H.lid.position.y = 0; prox.forEach(p => { if (p.free) p.mesh.position.y = 0; p.mesh.visible = p.secs.includes(sec); }); hud(true); }
    if (!HINT[sec]) return false; if (on && (want.v || want.e)) release();   // 動了滑桿或按了情況：交回給頁面
    for (const p of prox) if (p.when) p.mesh.visible = p.secs.includes(sec) && p.when(); hover(); let mv = false;
    if (pulse > 0 && !lit) { pulse -= dt; const a = Math.max(0, Math.sin((3.2 - pulse) * Math.PI / 0.8)); prox.filter(p => p.main && p.secs.includes(sec)).slice(0, 1).forEach(p => { glow(p, pulse > 0 && a > 0.02); }); glowM.opacity = 0.4 * a; mv = true; if (pulse <= 0) glowM.opacity = 0.3; } else if (pulse > 0) { pulse = 0; prox.forEach(p => p !== lit && p.lit && glow(p, false)); glowM.opacity = 0.3; }
    if (spin && on && !lab.dragging) { vel *= Math.exp(-dt * 1.6); if (Math.abs(vel) < 0.05) spin = null; else { spin.turn(vel * dt, spin); mv = true; } }   // 放手後靠慣性再滑一段
    if (EX && EX.hud[sec]) { hud(); EX.update(dt); }
    const iv = sec === '4.2'; dots.visible = iv; if (iv) { inverter(dt); if (on) { hud(); } mv = mv || !on; } return mv; } };
}
