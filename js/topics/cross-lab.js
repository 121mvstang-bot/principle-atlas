// 原理圖鑑｜汽車頁（#cross）：台灣版 Corolla Cross 1.8 Hybrid 的骨架
// 這裡管：步驟與說明欄、鏡頭、系統目錄、外觀與聚焦、點零件、狀態（轉速、角度、溫度、功率）。模型在 cross-engine/trans/chassis/hv/check.js，介面見 docs/CROSS_API.md
import * as THREE from 'three';
import { createLab, firstVisit, fmt } from './lab-kit.js?v=1500';
import { CAR, SYS, MODES, speeds, newState } from './cross-spec.js?v=1500';
import { GROUPS } from './cross-names.js?v=1500';
import { STEPS, CHAP, CHSYS, UI, BVP, chapOf } from './cross-text.js?v=1500';
import { createKit } from './cross-kit.js?v=1500';
import { createCrossEngine } from './cross-engine.js?v=1500';
import { createCrossTrans } from './cross-trans.js?v=1500';
import { createCrossHand } from './cross-hand.js?v=1500';
import { createCrossChassis } from './cross-chassis.js?v=1500';
import { createCrossHv } from './cross-hv.js?v=1500';
import { createCrossCheck, ITEMS, OIL } from './cross-check.js?v=1500';
import { createPlay } from './cross-play.js?v=1500';
import { createDo } from './cross-do.js?v=1500';
import { createShell } from './cross-shell.js?v=1500';
import { createBatch } from './car86-batch.js?v=1500';
import { createFar, skipEmpty } from './far-lod.js?v=1500';
import { contactShadow } from './mach-light.js?v=1500';

firstVisit('cross', () => {
const SLOW = 0.012, TAU = Math.PI * 2, D2R = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const s = newState(), want = { v: 0, e: 0, thr: 0, brake: 0 }, U = { who: 'all', loop: 'both', ivc: 80, load: 60, u: 500, bp: 0, both: 0, mu: 0.9, bar: 230, sys: null, open: null, look: 'real', hold: null };
const sec = document.querySelector('.view[data-view="cross"]'), card = sec.querySelector('.crx-card'), legend = document.getElementById('crxlegend');

// ---------- 物理（估計值；公式寫在各節「更多」） ----------
const MASS = 1425, Tof = n => n < 1000 ? 100 : n < 3600 ? 118 + 24 * (n - 1000) / 2600 : 142 - 10 * (n - 3600) / 1600;   // 引擎全力扭矩：142 N·m @3,600、132 @5,200，其餘內插
const roadF = v => MASS * 9.81 * 0.009 + 0.6 * 0.87 * (v / 3.6) ** 2;                                                  // 滾動＋風阻（CdA 0.87 m² 估計）
function battery() {   // kW，正＝放電
  const v = s.v / 3.6, pe = s.rpm.e > 300 ? Tof(s.rpm.e) * want.thr * s.rpm.e / 9549 : 0;
  if (s.mode === 'charge') return s.on ? -pe * 0.85 : 0;
  if (s.brake > 0) return -brakeSplit(s.brake).rg * v / 1000 * 0.85;
  if (s.v < 1) return 0; const need = (roadF(s.v) + MASS * (s.mode === 'accel' ? 2.6 : s.mode === 'start' ? 0.9 : 0)) * v / 1000; return clamp((need - pe * 0.95) / 0.9, -20, 40); }
function brakeSplit(b) { const need = b * 0.9 * 9.81 * MASS, v = Math.max(3, s.v / 3.6), rg = Math.min(need, 25e3 / v, 5200) * clamp((s.v - 6) / 10, 0, 1); return { need, rg, hy: need - rg }; }
const swA = () => s.steer / 15 * D2R, turnR = () => Math.abs(swA()) < 0.004 ? Infinity : CAR.wb / 10 / Math.tan(swA());   // 後軸中心；正＝左轉

// ---------- 說明欄 ----------
const NAV = i => i >= 0 && i < STEPS.length ? { t: STEPS[i].t, s: STEPS[i].s, go: () => lab.go(i) } : null;
// 手機：第 2 章的讀數框蓋住畫面下面約三分之一，取景讓到上面，要抓的零件才不會被擋住
function phone(k, S) { const st = document.getElementById('crxcanvas').parentElement, w = st.clientWidth, h = st.clientHeight; if (!w || w >= 620 || chapOf(k) !== 1) return S;
  const pad = 0.34, H = S.h / (1 - pad), vis = Math.max(H, S.w * h / w) * 1.17; return { ...S, h: H, c: [S.c[0], S.c[1] - vis * pad / 2, S.c[2]] }; }
const lab = createLab({ view: 'cross', canvas: 'crxcanvas', info: 'crxinfo', eyebrow: '系統 · 陸上動力', title: '油電車', steps: STEPS,
  shot: k => phone(k, STEPS[k].shot), padR: () => { const w = lab ? lab.stage.clientWidth : 0; return w > 860 ? 225 : 0; },   // 右邊讓開系統目錄
  panel: k => { const c = chapOf(k), ids = STEPS.map((_, i) => i).filter(i => chapOf(i) === c); return { layer: 1, goto: 'cross:' + STEPS[k].n, concept: STEPS[k].c || [], here: '油電車 ' + STEPS[k].n, steps: ids.map(i => STEPS[i].t), nums: ids.map(i => STEPS[i].n), sid: ids, k: ids.indexOf(k), go: i => lab.go(i), prev: NAV(ids[0] - 1), next: NAV(ids[ids.length - 1] + 1) }; },
  enter, tick, parts: new Proxy({}, { get: (_, id) => DO.parts[id] }) });
const K = createKit(lab), { kit } = K, mods = {}, anc = n => kit.anchor(n);
for (const [n, f] of [['engine', createCrossEngine], ['trans', createCrossTrans], ['chassis', createCrossChassis], ['hv', createCrossHv], ['check', createCrossCheck]]) {
  try { const m = mods[n] = f(kit); K.setAnchors(m.anchors); } catch (e) { console.error('cross 模型 ' + n, e); } }
const sh = createShell(kit, () => document.documentElement.dataset.mode === 'dark'), shade = contactShadow(lab.scene, { x: 13, y: -0.04, z: 0, w: 54, d: 28, opacity: 0.8 });
// 整車遠看：不動的零件併起來畫；包在殼裡、看不到的不畫
const far = createFar(lab), INNER = /^(eng\.(crank|pistons|valves|chain)|tr\.(psd|mg1|mg2|counter|diff|damper|park|pump)|chk\.mark)$/, batch = createBatch(K.root, K.groups, n => !(s.sec === '5.3' && /^(susp|brake\.(front|rear)|tr\.half|steer)/.test(n)) && /^(eng\.(block|head|cover|coil|oil)|fuel|exh|cool|hv|lv|body\.(floor|sub)|steer\.rack|susp|brake\.(master|abs|lines|front|rear)|tr\.(case|half))/.test(n), () => false, null, far);
sh.loaded.then(() => { for (const m of sh.soft()) far.add(m, m.userData.kind === 'paint' ? { wt: 0.4, ok: () => !m.userData.noLod } : { errs: [0.03, 0.05] }); });
K.onChange = () => { batch.drop(); for (const m of Object.values(mods)) if (m && m.anchors) K.setAnchors(m.anchors); K.forget(); placeLabels(); paint(); cutNow = '?'; cut(); };

const hand = mods.trans && mods.trans.hand ? createCrossHand({ lab, s, want, U, hand: mods.trans.hand, eng: mods.engine && mods.engine.eng }) : null;   // 3.1–3.4、4.2 用手轉零件

// 1.2 的流向：汽油（油箱→引擎）、轉動（引擎→齒輪→前輪）、電（電池↔變頻器↔兩顆馬達）
const FL = {}, line = (k, pts, sys, r = 0.17) => { FL[k] = { f: kit.flow(pts, { sys, r, gap: 1.3 }), t: K.tubeLine(pts, r * 1.25, SYS[sys].c) }; };
{ const e = [-2.03, 3.77], a = n => anc(n).toArray();
  line('fuel', [a('fuel.tankL'), [16, 2.1, -4.6], [6, 2.1, -4.8], [1.4, 4.4, -4.9], a('fuel.injL')], 'fuel'); line('eng', [[...e, -4.2], [...e, -2], [...e, 0.6]], 'trans', 0.2);
  line('mg1', [[...e, 0.6], [...e, 1.6], [...e, 2.9]], 'trans', 0.2); line('ring', [[...e, 0.6], [-0.95, 4.07, 0.6], [0, 3.3, 1.0]], 'trans', 0.2);
  line('mg2', [[-0.75, 4.7, 2.6], [-0.75, 4.7, 1.0], [0, 3.3, 1.0]], 'trans', 0.2); line('wl', [[0, 3.3, 1.0], [0, 3.3, 4], [0, 3.3, 7.4]], 'trans', 0.2); line('wr', [[0, 3.3, 1.0], [0, 3.3, -3], [0, 3.3, -7.4]], 'trans', 0.2);
  line('batt', [...mods.hv.paths.dc, [-1.2, 7.2, 1.8]], 'hv', 0.2); line('e1', [[-1.6, 7.0, 2.2], [-2.4, 5.8, 2.3], [-2.2, 4.4, 2.4]], 'hv'); line('e2', [[-1.2, 7.0, 2.2], [-0.7, 6.2, 2.4], [-0.7, 5.3, 2.4]], 'hv'); }
for (const f of Object.values(FL)) for (const m of [f.f.mesh, f.t]) { Object.assign(m.material, { depthTest: false, transparent: true }); m.renderOrder = m === f.t ? 6 : 7; }   // 流向畫在最上層，隔著外殼也看得到
function flows() { const on = !!STEPS[lab.step].flow, hvOn = on || ['4.1', '4.3'].includes(s.sec), m1 = s.rpm.mg1 * (s.rpm.e > 300 ? 1 : 0), k = x => clamp(x, -7, 7), set = (n, vis, v) => { FL[n].f.on = FL[n].t.visible = vis; FL[n].f.k = k(v); };
  const run = s.rpm.e > 300, kw = s.kwB, g = run && Math.abs(m1) > 200;
  set('fuel', on && run, 1.5 + s.rpm.e / 900); set('eng', on && run, s.rpm.e / 700); set('mg1', on && g, 3); set('ring', on && run && s.v > 1, 3); set('mg2', on && s.v > 1, s.brake ? -4 : 3); for (const n of ['wl', 'wr']) set(n, on && s.v > 1, s.brake ? -4 : 3.5);
  set('batt', hvOn && s.on && Math.abs(kw) > 0.4, -kw * -0.35 + Math.sign(kw) * 1.5); set('e1', on && g, -3); set('e2', on && s.v > 1, s.brake ? -4 : 3); }

// ---------- 標籤 ----------
let labs = []; const lead = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#6b7682', depthTest: false, transparent: true })); lead.renderOrder = 8; lead.frustumCulled = false; lead.raycast = () => {}; lab.scene.add(lead);
function placeLabels() { labs.forEach(l => l.remove()); const P = []; labs = (shut() ? [] : (STEPS[lab.step].lab || []).filter(l => s.sec !== '1.1' || sh.mode() !== 'solid' || !sh.ready() || sh.opened('hood') && /^(引擎|變速)/.test(l[0])))   // 車殼蓋著，裡面的零件不標
    .map(([t, a, at]) => { const p = a[0] === '@' ? mods.check.points[a.slice(1)] : anc(a); if (!at) return lab.label(t, p); const q = new THREE.Vector3(...at); P.push(p, q); return lab.label(t, q); });   // 第三項：標籤拉開放的位置，用細線連回零件
  lead.geometry.dispose(); lead.geometry = new THREE.BufferGeometry().setFromPoints(P); lead.visible = P.length > 0; }

// ---------- 外觀與聚焦 ----------
const WHO = { all: null, oil: ['fuel', 'exhaust', 'engine', 'coolE'], ev: ['hv', 'lv', 'tr.mg1', 'tr.mg2', 'coolI'], run: ['trans', 'wheel', 'eng.crank', 'eng.pistons'] };
function focus() { const S = STEPS[lab.step]; if (U.sys) return U.sys; if (S.n === '1.1') return WHO[U.who]; if (S.subs) return UI.sub === 1 ? { oil: ['chk.dip'], water: ['coolE', 'coolI'], brake: ['brake.master'] }[UI.look2] : UI.sub === 2 ? { oil: [], water: ['cool.eng'], brake: [] }[UI.lack] : null; if (S.flow) return ['hv.batt', 'fuel.tank', 'wheel', 'hv.inv', 'tr.case', 'tr.half', 'eng.block', 'eng.head', 'eng.cover', 'eng.oil', 'eng.chain']; if (S.cool && U.loop !== 'both') return U.loop === 'e' ? ['coolE', 'eng.block', 'eng.head'] : ['coolI', 'hv.inv']; return S.iso || null; }
const play = createPlay({ lab, kit, mods, s, want, U, UI, sh });
const DO = createDo({ lab, K, s, U, UI, want, sh, hand, mods, play });
const cutOf = n => { for (const m of Object.values(mods)) if (m && m.cuts && m.cuts[n]) return m.cuts[n]; return []; };   // 剖切：各節的 cut 是模組 cuts 裡的名稱
let cutNow = '';
function cut() { const n = STEPS[lab.step].cut || '', p = n ? cutOf(n) : []; if (n + p.length === cutNow) return; cutNow = n + p.length; lab.setCut(p); lab.dirty(); }
const view = () => { placeLabels(); paint(); cut(); lab.frame(); };   // 同一節換看的地方
function paint() { batch.drop(); skipEmpty(K.root); const S = STEPS[lab.step]; K.paint(U.look, focus(), !!U.sys || !(S.n[0] === '2' || S.n[0] === '3' && S.n !== '3.4' || S.n === '4.2')); s.look = U.look; mechOn(true); }
// 車殼裝著、都關上時，看不到的零件不用畫
const shut = () => sh.ready() && sh.mode() === 'solid' && !sh.opened(); let mech = '';
const road = () => s.sec === '5.3' && !UI.park, whole = () => s.sec === '1.1' || s.sec === '7.1' && !UI.sub || road();   // 5.3 在路上跑：前輪、懸吊會動，不併
function mechOn(force) { const full = sh.ready() && sh.alpha() > 0.995 && !sh.opened('hood'), k = `${full}${sh.alpha() > 0.01}${sh.opened('flap')}${shut()}`; if (!force && k === mech) return; mech = k; if (!force) { placeLabels(); paint(); return; }
  if (full && !focus()) for (const [n, g] of Object.entries(K.groups)) g.visible = /^(wheel|cabin|steer\.col|brake\.(front|rear)|body\.|exh\.rear)/.test(n) && n !== 'body.sub' || sh.opened('flap') && (n === 'fuel.tank' || n === 'chk.mark'); else if (!focus() && whole()) for (const [n, g] of Object.entries(K.groups)) if (INNER.test(n) && !(n === 'chk.mark' && s.sec === '7.1') || sh.mode() === 'solid' && /^(fuel\.tank|susp\.rear|brake\.lines|hv\.(cable|batt)|steer\.rack|body\.sub|tr\.half)$/.test(n) && !(n === 'fuel.tank' && sh.opened('flap'))) g.visible = false;
  if (!focus() && sh.ready() && whole()) for (const [n, g] of Object.entries(K.groups)) g.traverse(m => { if (!road()) m.castShadow = false; if (m.userData.line && m.isMesh && n !== 'body.shell') { const q = m.geometry; if (!q.attributes.position) return; if (!q.boundingSphere) q.computeBoundingSphere(); if (sh.mode() !== 'off' || q.boundingSphere.radius < 1.7) m.visible = false; } });   // 整車遠看：小零件不描邊，隔著玻璃的都不描
  { const t = K.groups['fuel.tank'], solid = whole() && !focus() && sh.mode() === 'solid'; if (t) for (const m of t.children) if (!m.userData.line && m.userData.low) m.visible = !solid; }   // 車殼裝著：只看得到加油口，油箱本體不畫
  lead.visible = labs.length > 0 && !shut();
  batch.set(!focus() && !full && whole() && U.look === 'real');
  sh.look(); shade.visible = !focus() && /^(1\.1|5\.3)$/.test(s.sec); lab.dirty(); }
const shellB = document.getElementById('crxshell'), markShell = () => { shellB.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === sh.mode()))); lookB.hidden = sh.mode() === 'solid'; const p = lab.q('cx-shell'); if (p) p.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === sh.mode()))); };
function setShell(m) { sh.setMode(m); markShell(); lab.dirty(); }
shellB.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setShell(b.dataset.v); });
const lookB = document.getElementById('crxlook');
function setLook(v) { U.look = v; lookB.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); legend.classList.toggle('real', v === 'real'); paint(); }
lookB.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setLook(b.dataset.v); });
sec.querySelector('.crx-home').addEventListener('click', () => { U.sys = null; markLegend(); paint(); lab.frame(); });
new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });

// ---------- 系統目錄：點章名只看那個系統，點小節換到那一節 ----------
CHAP.forEach((name, c) => { const el = document.createElement('div'); el.className = 'grp'; const sw = (CHSYS[c] || []).map(k => `<i style="background:${SYS[k].c}"></i>`).join('') || '<i style="background:var(--bg)"></i>';
  el.innerHTML = `<button type="button" class="gb" aria-expanded="false"><span class="sw">${sw}</span><span class="gn">${c + 1}</span>${name}<span class="car">▾</span></button><div class="sub" hidden>${STEPS.map((S, i) => chapOf(i) === c ? `<button type="button" data-k="${i}"><span class="gn">${S.n}</span>${S.s}</button>` : '').join('')}</div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { legend.classList.remove('open'); lab.go(+b.dataset.k); return; } if (!e.target.closest('.gb')) return; const op = U.open === c; U.open = op ? null : c; U.sys = op ? null : CHSYS[c]; if (U.sys && sh.mode() === 'solid') setShell('glass'); markLegend(); paint(); }); legend.appendChild(el); });
{ const t = legend.querySelector('.t'); t.setAttribute('role', 'button'); t.tabIndex = 0; const tg = () => t.setAttribute('aria-expanded', String(legend.classList.toggle('open'))); t.addEventListener('click', tg); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } }); }
function markLegend() { [...legend.querySelectorAll('.grp')].forEach((g, c) => { const o = U.open === c; g.querySelector('.gb').setAttribute('aria-expanded', String(o)); g.querySelector('.gb').setAttribute('aria-pressed', String(!!U.sys && o)); g.querySelector('.sub').hidden = !o; }); legend.querySelectorAll('[data-k]').forEach(b => { if (+b.dataset.k === lab.step) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.setAttribute('aria-pressed', String(+b.dataset.k === lab.step)); }); }

// ---------- 點零件 → 名稱卡 ----------
let down = null; const cvs = lab.renderer.domElement, closeCard = () => { card.hidden = true; };
cvs.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
cvs.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const h = K.pick(e); if (!h) { closeCard(); return; }
  card.innerHTML = `<b></b><span class="en"></span><p></p><button type="button" aria-label="關閉">×</button>`; card.children[0].textContent = h.t; card.children[1].textContent = h.en || ''; card.children[2].textContent = h.d || ''; card.querySelector('button').onclick = closeCard; card.hidden = false; });
addEventListener('keydown', e => { if (e.key === 'Escape' && lab.active()) closeCard(); });

// ---------- 換節 ----------
function setMode(m, over = {}) { s.mode = m; const M = MODES[m]; Object.assign(want, { v: M.v, e: M.e, thr: M.thr, brake: M.brake }, over); }
function enter(k) { const S = STEPS[k], o = S.set || {}, on = {}; s.k = k; s.sec = S.n; s.sub = 0; s.on = !o.off; for (const p of ['v', 'e']) if (o[p] != null) on[p] = o[p]; setMode(o.mode || 'cruise', on); if (o.off) { want.v = want.e = 0; want.brake = 0; }
  s.steer = 0; s.park = 0; U.bp = 0; U.both = 0; U.sys = null; U.open = chapOf(k); s.v = want.v; if (S.abs) { want.e = 0; s.v = 50; }
  if (S.n === '2.3') want.thr = U.load / 100; if (S.subs) { UI.sub = 0; UI.item = 0; auto = 0; subBody(false); } else mods.check.pick(null);
  { const [m, o] = S.shell || ['off']; sh.setMode(m); sh.closeAll(o); if (first || S.abs) sh.jump(); markShell(); }
  UI.bv = 'disc'; UI.park = 0; play.enter(S); closeCard(); placeLabels(); markLegend(); paint(); cut();
  const B = lab.bind, G = lab.bindSeg, r = v => `${fmt(v)} rpm`;
  G('cx-shell', () => sh.mode(), v => setShell(v)); G('cx-mode', () => s.mode, v => setMode(v)); G('cx-who', () => U.who, v => { U.who = v; if (v !== 'all' && sh.mode() === 'solid') setShell('glass'); paint(); }); G('cx-loop', () => U.loop, v => { U.loop = v; paint(); });
  B('cx-re', () => want.e, r, v => { want.e = v; }); B('cx-v', () => want.v, v => `${fmt(v)} km/h`, v => { want.v = v; }); B('cx-ivc', () => U.ivc, v => `${v}°`, v => { U.ivc = v; }); B('cx-load', () => U.load, v => `${v}%`, v => { U.load = v; want.thr = v / 100; });
  B('cx-u', () => U.u, v => `${v} V`, v => { U.u = v; }); B('cx-st', () => Math.round(s.steer), v => `${v}°`, v => { s.steer = v; }); B('cx-br', () => Math.round(want.brake * 100), v => `${v}%`, v => { want.brake = v / 100; }); B('cx-bp', () => Math.round(U.bp), v => `${v} mm`, v => { U.bp = v; }); B('cx-bar', () => Math.round(U.bar), v => `${v} kPa`, v => { U.bar = v; });
  G('cx-both', () => U.both, v => { U.both = +v; }); G('cx-mu', () => U.mu, v => { U.mu = +v; play.reset(); }); G('cx-abs', () => U.abs, v => { U.abs = +v; play.reset(); }); G('cx-eps', () => U.eps, v => { U.eps = +v; }); G('cx-damp', () => U.damp, v => { U.damp = +v; play.kick(); }); { const b = lab.q('cx-go'); if (b) b.addEventListener('click', play.panic); } G('cx-pk', () => UI.park, v => { UI.park = s.park = +v; view(); }); G('cx-bv', () => UI.bv, v => { UI.bv = v; const e = lab.q('cx-bvp'); if (e) e.innerHTML = BVP(); view(); }); G('cx-on', () => +s.on, v => { s.on = v === '1'; want.e = s.on ? MODES.charge.e : 0; }); }

// ---------- 7.1 五油三水：三小步 ----------
let auto = 0;
function subBody(cam = true) {   // 重畫這一小步的內容並綁定控制
  const S = STEPS[lab.step], C = S.subs[UI.sub], i = lab.info, el = i.querySelector('.crx-sub'); s.sub = UI.sub; i.querySelectorAll('.es-sub [data-sub]').forEach(b => b.setAttribute('aria-selected', String(+b.dataset.sub === UI.sub)));
  i.querySelector('.es-h').textContent = C.t; el.innerHTML = C.html(); mods.check.act('reset'); shellOf(UI.sub ? ['off'] : ITEMS[UI.item].shell); UI.out = false; mods.check.pick(UI.sub ? null : UI.item); U.sys = null; if (UI.sub !== 2) UI.lackL = 1;
  const B = lab.bind, G = lab.bindSeg; if (!UI.sub) showItem(UI.item, false);
  G('cx-l2', () => UI.look2, v => { if (v === UI.look2) return; UI.look2 = v; UI.lv2 = 0.6; subBody(); }); G('cx-l3', () => UI.lack, v => { if (v === UI.lack) return; UI.lack = v; UI.lackL = 1; subBody(); });
  B('cx-oil', () => UI.oilL, v => `${fmt(v, 1)} L`, v => { UI.oilL = v; if (mods.check.dipState.phase === 'out' || mods.check.dipState.film !== 'wet') { mods.check.act('reset'); if (UI.out) { UI.out = false; placeLabels(); lab.frame(); } } }); B('cx-lv2', () => UI.lv2, v => `${fmt(v * 100)}%`, v => { UI.lv2 = v; }); B('cx-lack', () => UI.lackL, v => `${fmt(v * 100)}%`, v => { UI.lackL = v; });
  const p = lab.q('cx-pull'); if (p) p.onclick = () => { const o = mods.check.dipState.phase === 'in'; mods.check.act(o ? 'pull' : 'push'); UI.out = o; placeLabels(); lab.frame(); }; const w = lab.q('cx-wipe'); if (w) w.onclick = () => { mods.check.act('wipe'); lab.dirty(); };
  placeLabels(); paint(); if (cam) lab.frame(); }
const shellOf = ([m, o] = ['glass', { hood: 1 }]) => { sh.setMode(m); sh.closeAll(o); markShell(); };
function showItem(k, cam = true) { const o = ITEMS[UI.item].shot, n = ITEMS[k].shot; if (ITEMS[k].shell !== ITEMS[UI.item].shell) shellOf(ITEMS[k].shell); UI.item = k; mods.check.pick(k); lab.info.querySelectorAll('[data-item]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.item === k))); lab.put('cx-itd', `<b>${ITEMS[k].t}</b>　${ITEMS[k].d}`); placeLabels(); if (cam && (o || n)) lab.frame(); lab.dirty(); }
lab.info.addEventListener('click', e => { const b = e.target.closest('[data-sub]'), it = e.target.closest('[data-item]'); if (b) { UI.sub = +b.dataset.sub; auto = 0; subBody(); lab.info.scrollTop = 0; } if (it) { auto = -1; DO.seen.add(+it.dataset.item); showItem(+it.dataset.item); } });

// ---------- 每幀 ----------
let first = true;
function tick(dt) {
  const S = STEPS[lab.step], q = k => 1 - Math.exp(-dt * k), ease = (o, k, to, r) => { const d = to - o[k]; o[k] = Math.abs(d) < 1e-3 * Math.max(1, Math.abs(to)) ? to : o[k] + d * q(r); return o[k] !== to; }; let mv = false; s.t += dt;
  if (U.hold) Object.assign(want, U.hold);
  if (!(S.abs && !UI.park)) mv = ease(s, 'v', want.v, 3) || mv; mv = ease(s.rpm, 'e', want.e, 4) || mv; mv = ease(s, 'brake', want.brake, 6) || mv; s.thr = want.thr; s.run = s.rpm.e > 300; s.load = s.run ? want.thr : 0;
  const R = speeds(s.v, s.rpm.e), T = turnR(), w = CAR.track[0] / 20, kd = isFinite(T) ? w / T : 0; Object.assign(s.rpm, R, { e: s.rpm.e, wl: R.wheel * (1 - kd), wr: R.wheel * (1 + kd) }); if (U.wheelHold) { s.rpm.wl = U.wheelHold === 'fl' ? 0 : 2 * R.wheel; s.rpm.wr = 2 * R.wheel - s.rpm.wl; } const lk = play.lock();
  if (!lab.reduce) for (const [k, sg] of [['e', 1], ['mg1', 1], ['mg2', 1], ['ring', 1], ['counter', -1], ['wheel', 1], ['wl', 1], ['wr', 1]]) { if (lk && k !== 'e' && k !== 'mg1') continue; s.ang[k] += sg * s.rpm[k] / 60 * TAU * SLOW * dt; if (Math.abs(s.rpm[k]) > 1) mv = true; }
  const bs = brakeSplit(s.brake); s.regen = bs.need ? bs.rg / bs.need * s.brake : 0; s.hyd = s.brake - s.regen; if (S.abs && !UI.park && U.abs && s.v > 3 && s.brake > 0.5 && !lab.reduce) { s.hyd *= (s.t * 5) % 1 < 0.55 ? 1 : 0; mv = true; }   // ABS：一秒放開、夾緊五次
  s.kwB = s.on || s.mode === 'charge' ? battery() : 0;
  mv = ease(s, 'Tw', U.holdE ? 132 : s.run ? 86 + 6 * s.load : 40, U.holdE ? 0.22 : 0.8) || mv; mv = ease(s, 'Ti', U.holdI ? 104 : 38 + 0.5 * Math.min(40, Math.abs(s.kwB) + s.rpm.mg2 / 400), U.holdI ? 0.22 : 0.8) || mv;   // 2.4 按住水泵：熱帶不走，水溫往上爬（示意）
  s.ivcLate = clamp((U.ivc - 40) / 70, 0, 1); s.soc = clamp(s.soc - s.kwB * dt / 900, 0.4, 0.7);
  if (sh.tick(dt)) mv = true; mechOn(); mv = play.springs(dt, S) || mv; mv = play.tick(dt, S) || mv;
  if (S.subs) { s.flags.cam = lab.camera.quaternion; Object.assign(s.flags, { look2: UI.look2, lack: UI.lack, oilL: UI.oilL, lackL: UI.lackL });   // 第 1 小步：自己不點就每 3.4 秒換下一樣，八樣輪完停住
    if (!UI.sub && auto >= 0 && !lab.reduce) { auto += dt; if (auto > 3.4) { auto = UI.item < ITEMS.length - 1 ? 0 : -1; if (auto === 0) showItem(UI.item + 1); } } mv = true; }
  { const L = s.lv, t2 = S.subs && UI.sub === 1, t3 = S.subs && UI.sub === 2, wat = t2 && UI.look2 === 'water' ? UI.lv2 : t3 && UI.lack === 'water' ? UI.lackL : 0.75; mv = ease(L, 'coolE', wat, 8) || mv; mv = ease(L, 'coolI', 0.75, 8) || mv; mv = ease(L, 'brake', t2 && UI.look2 === 'brake' ? UI.lv2 : 0.8, 8) || mv; L.oil = t2 ? (UI.oilL - OIL.low) / (OIL.full - OIL.low) : 0.8; }
  far.tick(); if (hand && hand.update(dt)) mv = true;
  for (const m of Object.values(mods)) if (m && m.update) m.update(s); flows(); mv = K.step(dt) || mv; read(); DO.tick(); if (first) { first = false; return true; } return mv; }
const S0 = () => STEPS[lab.step];
function read() { const P = lab.put, r = v => `${fmt(Math.round(v / 10) * 10)} rpm`, kw = s.kwB, col = (t, bad) => bad ? `<em class="crx-bad">${t}</em>` : t;
  P('cx-e', s.rpm.e < 300 ? '熄火' : r(s.rpm.e)); P('cx-kw', Math.abs(kw) < 0.5 ? '不進不出' : `${kw > 0 ? '放電' : '充電'} ${fmt(Math.abs(kw))} kW`); P('cx-a1', r(s.rpm.mg1)); P('cx-a2', r(s.rpm.mg2)); P('cx-m1', col(r(s.rpm.mg1), Math.abs(s.rpm.mg1) > 10000)); P('cx-m2', r(s.rpm.mg2)); P('cx-rr', r(s.rpm.ring)); P('cx-w', `${fmt(s.rpm.wheel)} rpm`); P('cx-wl', `${fmt(s.rpm.wl)} rpm`); P('cx-wr', `${fmt(s.rpm.wr)} rpm`);
  P('cx-p', `${fmt(Tof(want.e) * want.e / 9549, 1)} kW`); P('cx-pps', `${fmt(want.e / 30)} 次`);
  { const ψ = (180 + U.ivc) * D2R, a = 44.15, L = 147, x = a + L - (a * Math.cos(ψ) + Math.sqrt(L * L - (a * Math.sin(ψ)) ** 2)); P('cx-reff', fmt(1 + 12 * x / 88.3, 1)); P('cx-rexp', '13.0'); }
  { const mg = 449.5e-3 * 1.18 * 0.8 * U.load / 100 / 14.7 * 1000; P('cx-inj', `${fmt(mg, 1)} mg`); P('cx-lh', `${fmt(mg * 2 * 2400 * 60 / 1e6 / 0.74, 1)} L`); }
  P('cx-tw', `${fmt(s.Tw)} °C`); P('cx-ti', `${fmt(s.Ti)} °C`); P('cx-soc', `${fmt(s.soc * 100)}%`); P('cx-i', `${fmt(40000 / U.u)} A`); P('cx-heat', `${fmt((200 / U.u) ** 2 * 100)}%`); P('cx-hv', s.on ? '通到車頭' : !U.clamp12 && U.key ? col('按了沒反應', true) : '切斷'); P('cx-12', U.clamp12 ? '12.6 V' : col('0 V', true));
  { const T = Math.abs(turnR()); P('cx-fa', `${fmt(Math.abs(s.steer / 15))}°`); P('cx-hand', U.eps ? '約 4 N·m' : col('約 30 N·m', true)); P('cx-rad', isFinite(T) ? `${fmt(T, 1)} m` : '直行'); }
  { const b = brakeSplit(s.brake), t = b.need || 1; P('cx-rg', b.need > 60 ? `${fmt(b.rg / t * 100)}%` : '—'); P('cx-hy', b.need > 60 ? `${fmt(b.hy / t * 100)}%` : '—'); }
  if (S0().subs) { const C = mods.check, D = C.dipState, L = UI.oilL, st = D.wipe ? '擦拭中' : D.phase === 'in' ? (D.film === 'clean' ? '再拔一次' : '還沒拔') : D.film === 'wet' ? '不準' : D.film === 'clean' ? '擦乾了' : L < OIL.low - 0.05 ? '太低' : L > OIL.full + 0.05 ? '太高' : '在中間', ok = D.film === 'read' && D.phase === 'out';
    P('cx-dip', col(st, st === '太低' || st === '太高')); P('cx-add', !ok ? '—' : L > OIL.full + 0.05 ? '要放掉一些' : L > OIL.full - 0.05 ? '不用補' : `約 ${fmt(OIL.full - L, 1)} L`); const b = lab.q('cx-pull'), t = D.phase === 'in' ? '拔出油尺' : '插到底'; if (b && b.textContent !== t) b.textContent = t; const w = lab.q('cx-wipe'); if (w) w.disabled = D.phase === 'in' || D.film === 'clean' || !!D.wipe;
    const lv = UI.lv2, lo = 0.36; P('cx-lvs', col(lv > 1.01 ? '太多' : lv < lo ? '低於下限' : '正常', lv > 1.01 || lv < lo));
    if (UI.sub === 2) { const r = C.read; if (UI.lack === 'oil') P('cx-k1', col(`${fmt(Math.round(r.oil / 10) * 10)} kPa`, r.oil < 150)); if (UI.lack === 'water') P('cx-k1', col(`${fmt(r.T || 88)} °C`, r.T > 110)); if (UI.lack === 'brake') { P('cx-k1', `${fmt(r.travel)} mm`); P('cx-k2', col(`${fmt(r.bar)} bar`, r.bar < 40)); } } }
  { const Q = play.Q; P('cx-stop', Q.ph === 'go' ? '還沒踩' : `${fmt(Q.run, 1)} m`); P('cx-out', Q.res === 'hit' ? col('撞上了', true) : Q.res === 'miss' ? '已繞過' : Q.res === 'ok' ? '停住了' : Q.ph === 'go' ? '13 m' : Q.lock ? col('輪子鎖死', true) : '輪子還在轉'); } P('cx-sf', `${fmt(Math.round(Math.max(0, 28 * s.susp.fl * 100) / 10) * 10)} N`); P('cx-tw2', `${fmt(Math.atan((s.susp.rl - s.susp.rr) * 100 / 430) / D2R, 1)}°`); P('cx-area', `${fmt(MASS * 9.81 * 0.3 / U.bar * 10)} cm²`); P('cx-ty', U.bar < 170 ? col('胎壁彎折過大，溫度升高', true) : U.bar > 290 ? col('只有中間著地', true) : '五條胎紋都著地'); }

setLook('real'); lab.start();
window.CROSS = { far, batch, sh, STEPS, play, hand, get drawn() { return lab.renderer.info.render.triangles; }, calls: () => lab.renderer.info.render.calls, lab, state: s, mods, kit, K, U, go: k => lab.go(k), hold: h => { U.hold = h; }, GROUPS, tris() { const o = {}; for (const [n, g] of Object.entries(K.groups)) { let t = 0; g.traverse(m => { if (m.isMesh && m.geometry) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); o[n] = Math.round(t); } return o; } };   // 測試用
});
