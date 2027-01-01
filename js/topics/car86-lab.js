// 原理圖鑑｜汽車頁（AE86）的骨架：步驟與說明欄、鏡頭、系統目錄、車殼開關、點零件、共用狀態。網址 #car，節號連結 car:3.3（對照表在 js/data/topics.js 的 STEPS）
// 模型：車殼 car86-shell.js（ae86-body.js）、底盤 car86-chassis.js、傳動 car86-drive.js、煞車與踏板 car86-brake.js、引擎 car86-engine.js（引擎章節自己管）；可抓的東西 car86-play.js；甩尾 car86-drift.js ＋ car86-sim.js
import * as THREE from 'three';
import { createLab, firstVisit, fmt } from './lab-kit.js?v=1500';
import { CAR, GEAR, FINAL, GROUPS, ANCHOR, SYS, newState } from './car86-names.js?v=1500';
import { chapter, createMenu, near } from './car-menu.js?v=1500';
import { BASE, CHSYS, U33 } from './car86-text.js?v=1500';
import { createKit } from './cross-kit.js?v=1500';
import { createChassis, follow } from './car86-chassis.js?v=1500';
import { createDrive, JOINT } from './car86-drive.js?v=1500';
import { createBrake } from './car86-brake.js?v=1500';
import { createPlay } from './car86-play.js?v=1500';
import { createBody86 } from './car86-body.js?v=1500';
import { createDo } from './car86-do.js?v=1500';
import { createBatch } from './car86-batch.js?v=1500';
import { createFar, skipEmpty } from './far-lod.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';
import { createDrift } from './car86-drift.js?v=1500';

firstVisit('car', async () => {
const info0 = document.getElementById('c8info'); info0.innerHTML = '<div class="step-body"><p>正在把車開進來……</p></div>';
const [shellMod, eng] = await Promise.all([import('./car86-shell.js?v=1500'), import('./car86-engine.js?v=1500').then(async m => ({ ...m, ...(await import('./car86-eng-text.js?v=1500')) })).catch(() => import('./car86-stub.js?v=1500'))]);
const EC = { 2.1: ['four-stroke'], 2.2: ['valvetrain'], 2.4: ['cooling'] };   // 第 2 章的層級連結
for (const S of eng.ENG_STEPS) { if (!S.shell) S.shell = ['off']; if (!S.c && EC[S.n]) S.c = EC[S.n]; }
const STEPS = [...BASE, ...eng.ENG_STEPS].sort((a, b) => parseFloat(a.n) - parseFloat(b.n));
const SLOW = 0.012, TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const s = newState(), U = { sys: null, open: null, thr: 0, a: 0, mu: '0.62', cam: 'top', slow: 0.75 }, sec = document.querySelector('.view[data-view="car"]'), card = sec.querySelector('.crx-card'), legend = document.getElementById('c8legend');
const lab = createLab({ view: 'car', canvas: 'c8canvas', info: 'c8info', eyebrow: '系統 · 陸上動力', title: '汽車', steps: STEPS, shot: k => STEPS[k].check ? play.chk.shot() : typeof STEPS[k].shot === 'function' ? STEPS[k].shot() : STEPS[k].shot, padR: () => { const w = lab ? lab.stage.clientWidth : 0; return w > 860 ? 225 : 0; },
  panel: k => { const n = STEPS[k].n, c = chapter(n), id = x => STEPS.findIndex(S => S.n === x); return { layer: 1, goto: 'car:' + n, concept: STEPS[k].c || [], here: '汽車 ' + n, ...c, sid: c.nums.map(id), go: i => lab.go(i), prev: near(c.nums[0], -1), next: near(c.nums.at(-1), 1) }; },
  enter, tick, parts: new Proxy({}, { get: (_, id) => DO.parts[id] }) });
const K = createKit(lab, { SYS, GROUPS, ANCHOR }), { kit } = K, S0 = () => STEPS[lab.step];
createBody86(kit); const ch = createChassis(kit), dr = createDrive(kit), br = createBrake(kit), sh = shellMod.createShell(kit), E = eng.createCar86Engine(kit); K.setAnchors(E.anchors); if (E.connect) E.connect(); ch.lod();
const play = createPlay({ lab, kit, s, U, sh, ch, br, dr }), drift = createDrift({ lab, kit, s, sh, U }); for (const g of E.grabs || []) play.G.add(g);
const DO = createDo({ lab, K, s, U, play, drift, E });
const glowE = []; for (const [n, g] of Object.entries(K.groups)) if (/^(eng|fuel\.in|cool\.eng)/.test(n)) g.traverse(m => { if (m.isMesh && m.material.isMeshBasicMaterial && m.material.depthTest === false && !m.isInstancedMesh) glowE.push(m); });   // 火花之類的亮點只在引擎章節出現
K.onChange = () => { K.forget(); placeLabels(); paint(); };

// 整車遠看時，細管子和連桿不描邊（不到一個像素），省下的留給地板
const FARL = [], INJ = []; for (const n of ['cool.eng', 'eng.ign', 'fuel.inj', 'exh.front', 'susp.rear', 'tr.prop']) K.groups[n].traverse(m => { if (m.userData.line) FARL.push(m); }); K.groups['fuel.inj'].traverse(m => { if (m.isMesh && m.material.transparent) INJ.push(m); });
// 整車遠看：不動的零件合併起來畫；踏板、曲軸會動，不併
const far = createFar(lab), PROP = new Set(); K.groups['tr.prop'].traverse(m => PROP.add(m)); dr.brk.traverse(m => PROP.delete(m)); const DYN = new Set(), STK = new Set(); dr.stick.traverse(m => STK.add(m)); for (const o of [br.P.a, br.P.c, dr.stick]) o.traverse(m => DYN.add(m)); const batch = createBatch(K.root, K.groups, n => n === 'body.shell' ? s.sec !== '1.1' && !sh.opened() : !focus() && !S0().play && (/^(eng\.(?!crank)|fuel|exh|cool|elec|body\.(?!shell)|tr\.(case|shift|prop)|brake\.master|steer\.(rack|col))/.test(n) || s.sec !== '1.2' && /^(susp|tr|brake|eng)/.test(n)), o => DYN.has(o) && !(s.sec === '1.2' && STK.has(o)) || s.sec === '1.2' && PROP.has(o), (n, c) => s.sec !== '6.1' ? '' : c.x < 7 ? 'a' : c.x < 16 ? 'b' : 'c', far), INSIDE = /^tr\.(clutch|gears|diff)$/, UNDER = /^(tr\.|exh\.rear|fuel\.tank|susp\.rear|brake\.(front|rear|lines))/;   // 包在殼裡、車底：車殼裝著時看不到
for (const w of Object.values(sh.W)) w.sp.traverse(m => { if (m.isMesh && m !== w.cast) far.add(m, m.userData.card && m.userData.card.en === 'Tyre' ? { errs: [0.02], wt: 0.1 } : { errs: [0.03], wt: 0.35 }); });   // 輪胎留住胎紋
for (const [k, p] of Object.entries(sh.P)) if (k !== 'steer' && k !== 'cabin') for (const m of p.children) if (m.isMesh && !m.userData.line) far.add(m, { errs: [0.006, 0.012, 0.02, 0.03], wt: 0.4, ok: () => s.sec === '6.1' && sh.alpha() < 0.5 });   // 透明車殼
const shade = contactShadow(lab.scene, { x: 12.6, y: -0.02, z: 0, w: 50, d: 26, opacity: 0.8 });
// 車身姿態：繞重心下方轉，四個輪子用懸吊補回來，仍然踩在地上
const at = new THREE.Vector3(), qq = new THREE.Quaternion(), pv = V(CAR.cg[0], 3, 0), ID = new THREE.Quaternion(); U.att = (p, r, Q = ID, c = V(CAR.cg[0], 0, 0)) => {
  qq.setFromEuler(new THREE.Euler(-r, 0, p)); for (const o of [K.root, K.extra]) { o.quaternion.copy(Q).multiply(qq); at.copy(pv).applyQuaternion(qq).negate().add(pv).sub(c).applyQuaternion(Q).add(c); o.position.copy(at); }
  if (p || r || Q !== ID) for (const [k, x, z] of [['fl', 0, 1], ['fr', 0, -1], ['rl', CAR.wb, 1], ['rr', CAR.wb, -1]]) s.susp[k] = clamp(-((x - pv.x) * p + z * 7.1 * r), -0.9, 0.9); };

// ---------- 1.2 的流向 ----------
const FL = []; { const y = 3.55, line = (pts, r) => { const f = kit.flow(pts, { r, color: '#ff7a1a', gap: 1.15 }); Object.assign(f.mesh.material, { depthTest: false, transparent: true, opacity: 0.95 }); f.mesh.renderOrder = 7; f.mesh.userData.noLod = true; FL.push(f); return f; };
  line([[-1.3, y, 0], [2.6, y, 0], [8, y, 0], JOINT[0].toArray(), JOINT[1].toArray(), JOINT[2].toArray(), [23.6, 3.05, 0]], 0.2); for (const z of [1, -1]) line([[23.95, 3.11, z * 0.4], [23.95, 3.11, z * 3.5], [23.95, 3.11, z * 7.6]], 0.2); }
function flows() { const on = !!S0().flow && s.thr > 0.02; FL.forEach((f, i) => { f.on = on && (i === 0 || s.clutch > 0.5); f.k = on ? 3 + s.thr * 5 : 0; }); }

// ---------- 標籤、外觀 ----------
lab.relabel = () => placeLabels(); let labs = []; function placeLabels() { labs.forEach(l => l.remove()); const L = S0().lab || []; labs = (typeof L === 'function' ? L() : L).map(([t, a]) => lab.label(t, Array.isArray(a) ? V(...a) : kit.anchor(a))); }
const focus = () => U.sys || S0().iso || null; let mech = null, farI = false;
function paint() { batch.drop(); skipEmpty(K.root); K.paint('real', focus()); for (const [n, g] of Object.entries(K.groups)) if (!/^(body\.shell|wheel|eng\.(block|head))/.test(n) && !ch.near(s.sec, n)) g.traverse(m => { if (m.isMesh && (!m.userData.bold || s.sec === '1.2')) m.castShadow = false; }); { const far = !focus() && !S0().play && /^1\.[12]$/.test(s.sec); if (far) for (const m of FARL) m.visible = false; if (far !== farI) for (const m of INJ) m.visible = !far; farI = far; }
  for (const k in sh.W) { const w = sh.W[k]; w.cast.visible = !!S0().play; w.kn.traverse(m => { if (m.isMesh && m !== w.cast) m.castShadow = !!focus(); }); } mechOn(true); }
// 車殼裝著而且都關上時，裡面的零件不用畫
function mechOn(force) { const n = !(sh.alpha() > 0.995 && !sh.opened()), k = n + '' + (sh.alpha() > 0.01) + (sh.alpha() > 0.995) + (sh.alpha() > 0.6) + (sh.alpha() > 0.9); if (!force && k === mech) return; mech = k; if (!force) batch.drop(); for (const [g, o] of Object.entries(K.groups)) { const F = focus(), inF = F && F.some(i => i === g || GROUPS[g] && GROUPS[g][0] === i); if (g !== 'body.shell') o.visible = /^body\.(pan|fire)$/.test(g) && (F ? !inF : sh.alpha() > 0.6) ? false : !F && s.sec[0] !== '2' && (INSIDE.test(g) || (sh.alpha() > 0.995 && UNDER.test(g) || s.sec === '1.2' && /^brake\.(front|rear|lines)$/.test(g))) ? false : S0().play ? /^wheel/.test(g) || g === 'steer.col' : F ? inF || (s.sec[0] !== '2' && g === 'body.frame') : n || /^(wheel|steer\.col)/.test(g); } K.groups['body.shell'].visible = sh.alpha() > 0.01; if (sh.alpha() > 0.3) K.groups['body.shell'].userData.on = true; else K.groups['body.shell'].userData.on = false; shade.visible = s.sec === '1.1'; lab.dirty(); }
const lookB = document.getElementById('c8look'), markLook = () => { lookB.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === sh.mode()))); if (U.syncShell) U.syncShell(); };
function setShell(m) { sh.fade(m); markLook(); lab.dirty(); }
lookB.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setShell(b.dataset.v); });
sec.querySelector('.crx-home').addEventListener('click', () => { U.sys = null; markLegend(); paint(); lab.frame(); });
new MutationObserver(() => { sh.look(); paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });

// ---------- 系統目錄 ----------
const menu = createMenu(legend, { colors: CHSYS.map(c => (c || []).map(k => SYS[k].c)), onOpen: (c, op) => { U.sys = op ? CHSYS[c] || null : null; if (U.sys && sh.mode() === 'solid') setShell('off'); paint(); } }); menu.pressed(() => !!U.sys);
const markLegend = () => menu.set(s.sec);

// ---------- 點零件 → 名稱卡 ----------
let down = null; const cvs = lab.renderer.domElement, closeCard = () => { card.hidden = true; };
cvs.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
cvs.addEventListener('pointerup', e => { if (!down || s.sec === '4.5' || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; down = null; const h = K.pick(e); if (!h) { closeCard(); return; }
  card.innerHTML = `<b></b><span class="en"></span><p></p><button type="button" aria-label="關閉">×</button>`; card.children[0].textContent = h.t; card.children[1].textContent = h.en || ''; card.children[2].textContent = h.d || ''; card.querySelector('button').onclick = closeCard; card.hidden = false; });
addEventListener('keydown', e => { if (e.key === 'Escape' && lab.active()) closeCard(); });

// ---------- 換節 ----------
const PL = (x, y, z, d) => new THREE.Plane(V(x, y, z), d), CUT = { box: [PL(0, 0, -1, 0)], axle: [PL(0, -1, 0, CAR.hub)] };
let first = true;
function enter(k) { const S = STEPS[k]; s.k = k; s.sec = S.n; U.sys = null; s.rpm.e = 0; play.enter(S); U.att(0, 0); const [m, o, h] = S.shell || ['off']; sh.set(m, o, h); if (first) sh.jump(); U.syncShell = null; closeCard(); placeLabels(); markLegend(); paint(); markLook(); drift.show(!!S.play || !!S.road); if (S.road) { drift.brakeReset(); drift.BR.worst = drift.BR.best = 0; } lab.setCut(CUT[S.cut] || []); for (const w of Object.values(sh.W)) w.sp.children[0].children[1].visible = S.n !== '4.4'; sec.classList.toggle('c8-driving', !!S.play);
  const B = lab.bind, G = lab.bindSeg; G('c8-shell', () => sh.mode(), v => { setShell(v); }); { const el = lab.q('c8-shell'); if (el) U.syncShell = () => el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === sh.mode()))); }
  B('c8-thr', () => Math.round(U.thr * 100), v => `${v}%`, v => { U.thr = v / 100; }); G('c8-mu', () => U.mu, v => { U.mu = v; drift.sim.s.mu = +v; }); G('c8-cam2', () => U.cam, v => { U.cam = v; U.yawC = null; if (v === 'top') lab.frame(true); }); G('c8-slow', () => String(U.slow), v => { U.slow = +v; });
  B('c8-oil', () => U.oil, v => `${fmt(v, 1)} L`, v => { U.oil = v; }); G('c8-hot', () => String(play.chk.D.hot), v => play.chk.hot(+v)); G('c8-cl', () => String(Math.round(play.pedal())), v => play.setC(+v)); G('c8-gear', () => String(s.gear), v => { play.setGear(+v); });
  B('c8-ps', () => U.ps, v => `${fmt(v)} rpm`, v => { U.ps = v; }); G('c8-ph', () => String(s.flags.phase), v => { s.flags.phase = +v; }); G('c8-far', () => String(U33.far), v => { U33.far = +v; placeLabels(); lab.frame(); }); G('c8-ice', () => String(U.ice), v => { U.ice = +v; }); G('c8-lsd', () => String(s.lsd), v => { s.lsd = +v; });
  G('c8-damp', () => String(U.damp), v => { U.damp = +v; }); B('c8-brk', () => Math.round(U.brk * 100), v => `${v}%`, v => { U.brk = v / 100; }); { const b = lab.q('c8-again'); if (b) b.onclick = () => { drift.brakeReset(); lab.sync(); }; }
  if (S.play) { drift.enter(); if (U.cam === 'top') lab.frame(true); } if (S.enter) S.enter(lab, s); }

// ---------- 每幀 ----------
function tick(dt) { const S = S0(); s.t += dt; let mv = sh.tick(dt, s); mechOn(); const c2 = s.sec[0] === '2';
  mv = play.tick(dt) || mv; if (S.play || S.road) mv = drift.tick(dt) || mv; else { if (s.sec === '1.2') U.att(-U.a * 0.0095, 0); }
  if (c2) { if (E.drive) mv = E.drive(s, dt) || mv; } else if (s.sec === '1.2' && !lab.reduce && s.rpm.e > 1) { const w = s.rpm.e / 60 * TAU * SLOW * dt, g = GEAR[s.gear - 1]; s.ang.e += w; if (s.clutch > 0.5) s.ang.in += w; const o = s.v / 3.6 / 0.289 * SLOW * dt * 1; s.ang.main += o * FINAL; s.ang.prop += o * FINAL; for (const k of ['ring', 'fl', 'fr', 'rl', 'rr']) s.ang[k] += o; mv = true; }
  far.tick(); const st = ch.solve(s); ch.update(s); dr.update(s, st); br.update(s, st); if (mech !== null && K.groups['eng.block'].visible) E.update(s); if (!c2) { for (const f of K.flows) if (!FL.includes(f)) f.on = false; for (const m of glowE) m.visible = false; }
  for (const k of ['fl', 'fr', 'rl', 'rr']) { const w = sh.W[k], M = k === 'fl' ? st.fl.M : k === 'fr' ? MZ.clone().multiply(st.fr.M).multiply(MZ) : st.ax.M; follow(w.kn, M); w.sp.position.set(k[0] === 'f' ? 0 : CAR.wb, CAR.hub, 7.1 * w.s); w.sp.rotation.z = s.ang[k]; }
  { const f = s.sec === '1.2'; for (const k of ['fl', 'fr']) { ch.front.out[k].sp.visible = !f; ch.front.out[k].top.children[1].visible = !f; } br.lvl.mesh.visible = !f; }   // 藏在輪子裡、彈簧上緣看不到的小件
  batch.set(!c2 && (S.play || focus() ? sh.alpha() > 0.01 && !sh.opened() : K.groups['eng.block'].visible && (!E.E || E.E.ready))); flows(); mv = K.step(dt) || mv; play.read(lab.put); if (S.play || S.road) drift.read(lab.put); if (S.read) S.read(lab.put, s); DO.tick(); if (first) { first = false; return true; } return mv; }
const MZ = new THREE.Matrix4().makeScale(1, 1, -1);
lab.start();
window.CAR86 = { far, batch, DO, count() { const o = {}; for (const [n, g] of Object.entries(K.groups)) { let a = 0, b = 0; g.traverseVisible(m => { if (m.isMesh && m.geometry.attributes.position.count) { a++; if (m.castShadow) b++; } }); if (a) o[n] = a + '/' + b; } return o; },  lab, state: s, U, K, kit, ch, dr, br, sh, play, drift, E, STEPS, calls: () => lab.renderer.info.render.calls, get drawn() { return lab.renderer.info.render.triangles; }, tris() { const o = {}; for (const [n, g] of Object.entries(K.groups)) { let t = 0; g.traverse(m => { if (m.isMesh && m.geometry) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); o[n] = Math.round(t); } return o; } };   // 測試用
});
