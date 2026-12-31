// 原理圖鑑｜引擎 第 4 章「平順與耐用」：平衡重 → 多缸 → 點火順序與曲柄排列 → 冷卻 → 潤滑
import { take, pt as P, todo, why } from './explain.js?v=1490';
import * as THREE from 'three';
import { G, RAD, P0, slider, solveCycle, sample } from './engine-core.js?v=1490';
import { u, DIM, COL, BUILD, cyl, at, merge, extrude, lathe } from './engine-parts.js?v=1490';
import { lookMat } from './lab-look.js?v=1490';
import { tempColor } from './engine-gas.js?v=1490';
const mod = (a, b) => ((a % b) + b) % b;
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', bosch: 'Robert Bosch GmbH（2022）<i>Automotive Handbook</i>, 11th ed.', ham: 'Hamrock, B. J., Schmid, S. R. & Jacobson, B. O.（2004）<i>Fundamentals of Fluid Film Lubrication</i>, 2nd ed., CRC Press' };
const LOW = ['piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], SEC = ['liner', 'glass', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'];
const M = { rec: 0.45, rot: 0.60 };   // 往復質量、曲柄銷側旋轉質量（kg，設定值）
// 點火角（曲軸角，每 720° 一輪），依缸號排列；曲柄相位由此推得
export const FIRE = { 1: [0], 2: [0, 360], 3: [0, 480, 240], 4: [0, 540, 180, 360], 6: [0, 480, 240, 600, 120, 360] };
const ORDER4 = { a: ['1-3-4-2', [0, 540, 180, 360]], b: ['1-2-4-3', [0, 180, 540, 360]], c: ['1、4 與 2、3 同時', [0, 360, 360, 0], 1] };

const STEEL = '#6b7785', RED = '#e8590c', BLUE = '#1971c2', GRAY = '#9aa5b1';
export function chapter4(X) {
  const { stage, ui, cyc } = X, { gas, pose, arrow, root } = stage, adv = window.ADV.box, src = (...a) => `<p class="small muted en-src">延伸閱讀（數值依通用教科書公式，尚未逐條核對原文）：${a.join('；')}</p>`, C = c => lookMat(COL[c] || c);
  const mesh = (g, m, par, ol = true) => { const x = new THREE.Mesh(g, m); x.raycast = () => {}; if (m.isMeshStandardMaterial) x.castShadow = x.receiveShadow = true; if (ol) { const o = new THREE.Mesh(ol === true ? g : ol, stage.kit.outlineMat); o.raycast = () => {}; x.add(o); } par.add(x); return x; };

  // ---------- 多缸排：同一套活塞、連桿、曲柄沿 z 排開，汽缸只畫有顏色的氣體 ----------
  const bank = new THREE.Group(); bank.visible = false; root.add(bank); let units = [], bankN = 0, wheel = null, bankKey = ''; const PITCH = 98;
  const shared = {}; const partGeo = n => shared[n] || (shared[n] = BUILD[n]().filter(p => !(p.o && p.o.ghost)).map(p => ({ g: p.g, m: C(p.c), ol: !(p.o && p.o.outline === false) && (p.o && p.o.hull || p.g) })));
  X.onSwap = () => { for (const k in shared) if (k !== 'web') delete shared[k]; bankKey = ''; bigRod(); };
  function build(fires, same) { const key = fires.join() + (same ? 's' : ''); if (key === bankKey) return; bankKey = key; bank.clear(); units = []; bankN = fires.length; const z0 = (bankN - 1) / 2 * PITCH;
    const crank = new THREE.Group(); bank.add(crank); wheel = crank; const jm = C('crank');
    fires.forEach((F, i) => { const z = z0 - i * PITCH, ph = -F, U = { F, z, p: new THREE.Group(), r: new THREE.Group() }, th = new THREE.Group(); U.p.position.z = U.r.position.z = u(z); bank.add(U.p, U.r);
      for (const n of ['piston', 'rings', 'pin']) for (const q of partGeo(n)) { const x = mesh(q.g, q.m, U.p, n === 'pin' ? false : q.ol); if (n !== 'piston') x.castShadow = false; } for (const q of partGeo('rod')) mesh(q.g, q.m, U.r, bankN > 4 ? false : q.ol);
      th.rotation.z = -ph * RAD; crank.add(th); const web = shared.web || (shared.web = (() => { const s = new THREE.Shape(); s.moveTo(u(30), u(-8)); s.lineTo(u(27), u(40)); s.absarc(0, u(40), u(27), 0, Math.PI, false); s.lineTo(u(-30), u(-8)); s.absarc(0, 0, u(31), Math.PI * 1.09, Math.PI * 1.91, false); s.closePath(); return s; })());
      mesh(extrude(web, 11.4, { bevel: 2.4, z: z - 24 }), jm, th); mesh(extrude(web, 11.4, { bevel: 2.4, z: z + 12.6 }), jm, th); mesh(merge([-1, 1].map(q => at(cyl(24.5, 1.4, 'z', 36), 0, 40, z + q * 12))), jm, th, false); mesh(merge([-1, 1].map(q => at(cyl(27, 1.6, 'z', 36), 0, 0, z + q * 24.6))), jm, crank, false); mesh(at(cyl(21, 24, 'z', 32), 0, 40, z), jm, th); mesh(at(cyl(23, PITCH - 48, 'z', 32), 0, 0, z - PITCH / 2), jm, crank);
      const gm = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.3, metalness: 0, emissiveIntensity: 0.55 }), gg = mesh(new THREE.CylinderGeometry(u(39), u(39), 1, 36).translate(0, 0.5, 0), gm, bank, false); gg.position.z = u(z); gg.renderOrder = 3; U.g = gg; U.m = gm;
      const tube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(u(41), u(41), u(132), 36, 1, true), 30), new THREE.LineBasicMaterial({ color: '#6b7785', transparent: true, opacity: 0.8 })); tube.raycast = () => {}; tube.position.set(0, u(152), u(z)); bank.add(tube); units.push(U); });
    const fz = -z0 - PITCH / 2 - 34; for (const q of partGeo('fly')) { const f = mesh(q.g, q.m, crank, q.ol); f.scale.set(1.3, 1.3, 1); f.castShadow = false; f.position.z = u(fz); } }
  const col = new THREE.Color(), PHC = ['#74c0fc', '#7c6ff0', '#ff6b35', '#adb5bd'];
  function setBank(c) { wheel.rotation.z = -c * RAD; let on = -1, bd = 1e9; units.forEach((U, i) => { const a = c - U.F, s = slider(a * RAD), py = 170 - s.x * 1000, qx = Math.sin(a * RAD) * 40, qy = Math.cos(a * RAD) * 40, cy = mod(a, 720), k = Math.floor(cy / 180); U.p.position.y = u(py); U.r.position.set(u(qx), u(qy), u(U.z)); U.r.rotation.z = Math.atan2(qx, py - qy); const crown = py + DIM.piston.ch; U.g.position.y = u(crown); U.g.scale.y = Math.max(0.05, u(218 - crown));
      const ph = [2, 3, 0, 1][k]; if (ph === 2 && !(X.off4 && X.off4[i])) { const T = sample(X.r1.T, cy + 360); tempColor(Math.max(1500, T), col).convertSRGBToLinear(); U.m.color.copy(col); U.m.opacity = 0.88; } else { U.m.color.set(PHC[ph]); U.m.opacity = ph === 1 ? 0.62 : 0.42; } if (X.off4 && X.off4[i]) { U.m.color.set('#6b7785'); U.m.opacity = 0.3; } U.m.emissive.copy(U.m.color); if (cy < bd) { bd = cy; on = i; } }); return on; }
  const cold = () => X.r1m = X.r1m || solveCycle({ cr: 9, rpm: 2000, motored: true });   // 沒有點火的汽缸：只有壓縮和膨脹
  const torqueSum = (fires, off = []) => { const a = [], n = fires.length; let mx = -1e9, mn = 1e9, av = 0; if (off.some(Boolean)) cold(); for (let c = 0; c <= 720; c += 3) { let t = 0; fires.forEach((F, i) => { t += sample((off[i] ? X.r1m : X.r1).tq, c - F + 360); }); t /= n; a.push([c, t]); mx = Math.max(mx, t); mn = Math.min(mn, t); av += t / 241; } return { a, mx, mn, av }; };
  // 往復慣性力（每缸相同質量）：一次、二次合力（N）
  const inertia = (fires, rpm, g = 1) => { const w = rpm * Math.PI / 30, k = M.rec * g * G.r * w * w; let m1 = 0, m2 = 0; for (let c = 0; c < 360; c += 5) { let a = 0, b = 0; for (const F of fires) { a += Math.cos((c - F) * RAD); b += Math.cos(2 * (c - F) * RAD) * G.r / G.L; } m1 = Math.max(m1, Math.abs(a)); m2 = Math.max(m2, Math.abs(b)); } return [m1 * k, m2 * k]; };
  const needR1 = () => { X.r1 = X.r1 || solveCycle({ cr: 9, rpm: 2000, spark: 20 }); };
  const S = { c: 0, play: true, rpm: 14 }, bankBusy = () => S.play || !!X.hold;
  const foot = () => ({ w: 300, d: (bankN * PITCH + 150) * 1.5, z: -50, big: bankN * PITCH });
  const playBar = () => [{ id: 'play', label: S.play ? '暫停' : '播放', icon: S.play ? 'pause' : 'play', primary: !S.play }], play = () => { S.play = !S.play; };
  const spin = { id: 'crk', kind: 'rot', tip: '拖曲軸', parts: [], at: () => [Math.sin(S.c * RAD) * 78, Math.cos(S.c * RAD) * 78, (bankN - 1) / 2 * PITCH + 30], down() { X.hold = true; S.play = false; }, move(d) { S.c += d / RAD; }, up() { X.hold = false; } };
  const cylHands = (tip, tap) => units.map((U, i) => ({ id: tip, kind: 'tap', mini: i > 0, left: true, tip, parts: [], at: () => [0, 252, U.z], tap: () => tap(i) }));
  const hideGas = () => { Object.assign(gas.S, { xb: 0, rf: 0, flash: 0 }); gas.fill(0, 0); gas.vol.visible = false; }, showGas = () => { gas.vol.visible = true; };

  // ---------- 4.1 往復與旋轉慣性力 ----------
  const force = (a, w, mc) => { const k = G.r * w * w, c = Math.cos(a), s = Math.sin(a); return [(M.rot - mc) * k * s, (M.rot - mc) * k * c + M.rec * k * (c + G.r / G.L * Math.cos(2 * a))]; };   // 作用在機體上的力（向外為正）
  const peak = (w, mc) => { let x = 0, y = 0, m = 0; for (let i = 0; i < 180; i++) { const f = force(i * 2 * RAD, w, mc); x = Math.max(x, Math.abs(f[0])); y = Math.max(y, Math.abs(f[1])); m = Math.max(m, Math.hypot(...f)); } return { x, y, m }; };

  // ---------- 4.4 冷卻水：水道裡往上流的水珠 ----------
  const NW = 90, wg = new THREE.InstancedMesh(new THREE.SphereGeometry(u(2.1), 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0 }), NW), W = Array.from({ length: NW }, () => ({ s: Math.random() < 0.5 ? -1 : 1, t: Math.random(), x: Math.random(), z: Math.random() })); wg.visible = false; wg.raycast = () => {}; wg.frustumCulled = false; root.add(wg);
  const wBody = new THREE.Mesh(merge([-1, 1].map(s => new THREE.PlaneGeometry(u(16), u(110)).translate(u(s * 58), u(151), u(-2)))), new THREE.MeshBasicMaterial({ color: '#4aa6e0', transparent: true, opacity: 0.55, depthWrite: false })); wBody.visible = false; wBody.raycast = () => {}; root.add(wBody);
  const hot = new THREE.Mesh(lathe([[40.3, 100], [40.3, 218], [39.9, 218], [39.9, 100]], { a0: 0, a1: Math.PI, seg: 32 }), new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: 0, depthWrite: false })); hot.visible = false; hot.raycast = () => {}; hot.renderOrder = 2; root.add(hot);
  const M4 = new THREE.Matrix4(), wc = new THREE.Color(), wCold = new THREE.Color('#5cc0ff'), wHot = new THREE.Color('#ff6b4a');
  const cool = { on: 1, load: 100, Tw: 380, Tc: 358, t: 0, hist: [] };

  // ---------- 4.5 軸承 ----------
  const br = new THREE.Group(); br.visible = false; root.add(br); br.position.y = u(80);
  const RB = 62, RJ = 54;   // 畫面上的半徑；實際間隙放大
  // 連桿大端：和前面同一支連桿，放大到孔徑 = RB；曲柄銷有倒角、中心孔與油孔
  const big = new THREE.Group(); br.add(big); const bigRod = () => { big.clear(); for (const q of partGeo('rod')) mesh(q.g, q.m, big, q.ol); big.scale.setScalar(RB / 21.4); big.position.z = u(-4 - 10 * RB / 21.4); }; bigRod();
  const jr = new THREE.Group(); br.add(jr); const jmat = C('crank'), pinG = lathe([[RJ, -90], [RJ, -1.5], [RJ - 3.5, 2], [13, 2], [9, -2.4], [0, -2.4], [0, -90]], { seg: 72 }).rotateX(Math.PI / 2); mesh(pinG, jmat, jr); mesh(at(cyl(4.4, 1.2, 'z', 24), 0, 34, 1.8), C('spring'), jr, false); mesh(at(cyl(3, 1.6, 'z', 20), 0, 34, 1.9), C('oil'), jr, false); mesh(at(new THREE.BoxGeometry(u(5), u(30), u(1)), 0, -30, 2.2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), jr, false);
  const film = new THREE.Mesh(new THREE.CircleGeometry(u(RB), 96).translate(0, 0, u(-6)), new THREE.ShaderMaterial({ transparent: true, uniforms: { e: { value: new THREE.Vector2() }, rj: { value: u(RJ) }, rb: { value: u(RB) }, th: { value: 0 }, k: { value: 1 }, t: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; uniform vec2 e; uniform float rj, rb, th, k, t; void main(){ float r = length(p); float a = atan(p.y, p.x), h = (rb - rj) - dot(e, vec2(cos(a), sin(a))); float s = fract((a * 9.0 + t) / 6.2832 * 3.0); float band = smoothstep(0.0, 0.12, s) * smoothstep(0.62, 0.35, s); float pr = pow(clamp(cos(a - th - 0.45), 0.0, 1.0), 3.0) * clamp((rb - rj) / max(h, 0.02) * 0.45, 0.0, 1.6); vec3 c = mix(vec3(0.95, 0.72, 0.28), vec3(0.86, 0.24, 0.10), clamp(pr, 0.0, 1.0)); c = mix(c, vec3(1.0, 0.9, 0.62), band * 0.45); if (k < 0.02) discard; gl_FragColor = vec4(c, k); }' })); film.raycast = () => {}; br.add(film);
  const spk = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(u(1.7), 8, 6), new THREE.MeshBasicMaterial({ color: '#ff922b' })); m.raycast = () => {}; m.visible = false; br.add(m); spk.push({ m, t: Math.random() }); }
  const oil = { on: 1, rpm: 0, W: 3000, e: 0.5, a: 0, T: 0 };
  const BR = { R: 0.021, L: 0.024, c: 25e-6, mu: 0.012, sig: 0.6e-6 };
  function bearing(rpm, lube = 1) { const w = rpm * Math.PI / 30, mu = BR.mu, W = oil.W; if (!lube || rpm < 1) return { h: 0, e: 1, f: lube ? 0.13 : 0.35 }; // 短軸承理論（Ocvirk）：由負荷反求偏心率
    const cap = e => mu * w * BR.R * BR.L ** 3 / (4 * BR.c ** 2) * e / (1 - e * e) ** 2 * Math.sqrt(Math.PI ** 2 * (1 - e * e) + 16 * e * e); let a = 0, b = 0.9999; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; cap(m) < W ? a = m : b = m; } const e = (a + b) / 2, h = BR.c * (1 - e), lam = h / BR.sig, fh = 2 * Math.PI * mu * w * BR.R ** 2 * BR.L / (BR.c * Math.sqrt(1 - e * e)) / W, mix = Math.exp(-0.65 * Math.max(0, lam - 0.3)); return { h, e, f: 0.13 * mix + fh * (1 - mix * 0.7), lam }; }

  const steps = [
    // ---------------------------------------------------------------- 4.1
    { s: '平衡重', t: '平衡重', parts: [...SEC.filter(n => n !== 'glass'), 'glass', 'cw'], fresh: [...SEC, 'cw'].slice(-10), ground: () => -134, view: { at: [0, 122, -10], az: 16, el: 8, h: 545, w: 430, hm: 550, wm: 320, atm: [0, 120, 0] },
      html: () => `${take('活塞和曲柄高速來回，會把整台引擎甩動。平衡重能抵銷一大半，單缸沒辦法完全消除。')}
        <p>${P('piston', '活塞', STEEL)}每次到頂、到底都要停下來再反向，${P('crank', '曲軸', STEEL)}的曲柄銷繞著軸心轉，兩者都會產生慣性力。3D 的紅色箭頭是機體受到的合力。${P('cw', '平衡重', RED)}（counterweight）裝在曲柄的對面，離心力的方向剛好相反。</p>
        ${todo([{ do: '把平衡重往外拉，加到 0.85 kg', see: '上下的力從 4.3 降到 1.3 kN，左右從 2.0 降到 1.0 kN。' }, { do: '繼續加到 1.3 kg', see: '左右變成 2.8 kN。平衡重太重，抖動只是換了方向。' }, { do: '調回 0.85，轉速加到 5,000 rpm', see: '力和轉速的平方成正比，變成將近 3 倍。' }])}
        ${ui.now()}
        ${ui.ctl('e-mc', '平衡重', 0.1, 1.3, 0.05, X.mc === undefined ? 0.1 : X.mc, v => v.toFixed(2) + ' kg')}${ui.ctl('e-r41', '引擎轉速', 1000, 5000, 100, X.r41 || 3000, v => v.toLocaleString() + ' rpm')}
        ${ui.chart('機體受到的力', 132)}${ui.res([['e-r1', '上下最大'], ['e-r2', '左右最大']])}${ui.key([[RED, '目前'], [GRAY, '沒有平衡重']])}
        ${why('單缸為什麼抵不乾淨', `<p>平衡重繞著圈轉，它的離心力有時朝上下，有時朝左右。活塞只在上下方向運動，所以用平衡重抵銷上下的力，一定會多出左右的力。只好取中間值，讓兩個方向都不要太大。要再進一步，得加裝反向旋轉的<b>平衡軸</b>，或者改用多個汽缸互相抵銷。</p>`)}
        ${adv(`<ul class="simple small"><li>往復質量（活塞、環、銷、連桿上半）0.45 kg；旋轉質量（曲柄銷、連桿下半）0.60 kg（設定值）。</li><li>往復慣性力 F = m r ω² (cos φ + (r ÷ L) cos 2φ)。前一項每圈一次，叫<b>一次慣性力</b>（primary）；後一項每圈兩次，叫<b>二次慣性力</b>（secondary），平衡重完全碰不到它。</li><li>常見做法是平衡全部旋轉質量，再加一半往復質量：0.60 + 0.45 ÷ 2 ≈ 0.83 kg。</li><li>力和轉速的平方成正比。3D 的晃動方向正確、幅度放大（示意）。單缸機車常再加一支反向旋轉的<b>平衡軸</b>（balance shaft）。</li></ul>`, '進階：一次與二次慣性力、折衷值')}${src(SRC.bosch + '（曲柄機構的慣性力與平衡）', '質量為設定值')}`,
      labels: () => [['平衡重', X.mc > 0.01 ? [-Math.sin(pose.th) * 62, -Math.cos(pose.th) * 62, -20] : null]],
      enter() { if (X.mc === undefined) X.mc = 0.1; X.r41 = X.r41 || 3000; X.cycEnter({ cr: 9, rpm: 2000 }); cyc.slowAt = false; cyc.rpm = 30; X.chart.set({ x: [-8, 8], y: [-8, 8], xl: '左右（kN）', yl: '上下（kN）', xt: [-8, -4, 0, 4, 8], yt: [-8, -4, 0, 4, 8] }); steps[0].cards(); },
      leave() { cyc.slowAt = true; cyc.rpm = 24; if (stage.parts.cw) stage.parts.cw.scale.set(1, 1, 1); }, input: { 'e-mc': v => { X.mc = v; steps[0].cards(); }, 'e-r41': v => { X.r41 = v; steps[0].cards(); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      hands: () => [{ id: 'cw', kind: 'xy', tip: '拉平衡重', parts: ['cw'], at: () => { const r = 34 + 30 * Math.sqrt(X.mc / 0.85); return [-Math.sin(pose.th) * r, -Math.cos(pose.th) * r, 14]; }, down() { X.hold = true; X.mcf = X.mc; }, up() { X.hold = false; }, move(dx, dy, k) { X.mcf = Math.max(0.1, Math.min(1.3, X.mcf + (k || -dx * Math.sin(pose.th) - dy * Math.cos(pose.th)) * 0.016)); ui.put('e-mc', X.mcf.toFixed(2)); } }, cyc.hand],
      tick(dt) { cyc.tick(dt); cyc.place(dt, { arrow: false }); const w = X.r41 * Math.PI / 30, f = force(pose.th, w, X.mc), m = Math.hypot(...f); X.f = f; pose.sx = f[0] / 1000 * 1.5; pose.sy = f[1] / 1000 * 1.5; arrow('F', '#e03131', 7).set(0, 0, 40, f[0] / (m || 1), f[1] / (m || 1), Math.min(130, m / 70)); const k = Math.sqrt(X.mc / 0.85); if (stage.parts.cw) { stage.parts.cw.visible = X.mc > 0.01 && stage.state.cw.k > 0; stage.parts.cw.scale.set(Math.max(0.05, k), Math.max(0.05, k), 1); } },
      did: d => [X.mc >= 0.75 && X.mc <= 0.95 && X.r41 <= 3500, X.mc >= 1.25, d[1] && X.mc >= 0.7 && X.mc <= 1 && X.r41 >= 4800],
      now: () => { const a = peak(X.r41 * Math.PI / 30, X.mc), y = a.y / 1000, x = a.x / 1000; return `上下 <b>${y.toFixed(1)} kN</b>，左右 <b>${x.toFixed(1)} kN</b>。${X.mc < 0.6 ? '平衡重太輕，主要是上下跳。' : X.mc > 1.05 ? '平衡重太重，主要是左右晃。' : '兩個方向差不多大。'}`; },
      cards() { const w = X.r41 * Math.PI / 30, a = peak(w, X.mc), loc = mc => Array.from({ length: 73 }, (_, i) => force(i * 5 * RAD, w, mc).map(v => v / 1000)); X.loc = loc(X.mc); X.loc0 = loc(0); ui.set('e-r1', (a.y / 1000).toFixed(1) + ' kN'); ui.set('e-r2', (a.x / 1000).toFixed(1) + ' kN'); const R = Math.max(2, Math.ceil(peak(w, 0).m / 1000 * 1.05)); const o = X.chart.obj; if (o) { o.x = [-R * 1.7, R * 1.7]; o.y = [-R, R]; o.xt = [-R, 0, R]; o.yt = [-R, 0, R]; } },
      plot(c) { c.lines = [{ pts: X.loc0, c: '#9aa5b1', w: 1.6 }, { pts: X.loc, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: X.f[0] / 1000, y: X.f[1] / 1000 }]; } },

    // ---------------------------------------------------------------- 4.2
    { s: '多缸', t: '多缸', parts: [], ground: () => -134, foot, view: { at: [0, 70, 0], az: 50, el: 16, h: 440, w: 620, hm: 420, wm: 560, atm: [0, 60, 0] },
      html: () => `${take('單缸只有一瞬間在推，扭矩忽大忽小。多個汽缸輪流點火，推力接得上，轉動就平順。')}
        <p>每個${P('piston', '活塞', STEEL)}都接到同一根${P('crank', '曲軸', RED)}。這裡讓總排氣量不變，缸數多的時候每一缸比較小。汽缸裡的顏色代表行程，藍色進氣、紫色壓縮、橘色動力、灰色排氣。</p>
        ${todo([{ do: '缸數從 1 改成 4', see: '最大扭矩從平均值的 13.6 倍降到 3.4 倍，曲線變得平緩。' }, { do: '再改成 6 缸', see: '降到 2.3 倍。前一缸還沒推完，下一缸就開始推了。' }, { do: '按汽缸上方的火星塞，讓一缸熄火', see: '曲線出現缺口，引擎開始抖。' }])}
        ${ui.now()}
        ${ui.seg('e-n', [[1, '1 缸'], [2, '2'], [3, '3'], [4, '4'], [6, '6 缸']], X.n42 || 1)}
        ${ui.chart('曲軸扭矩', 176)}${ui.res([['e-r1', '點火間隔'], ['e-r2', '最大扭矩是平均的']])}${ui.key([[RED, '目前'], [GRAY, '單缸'], ['#2f9e44', '平均值']])}
        ${why('缸數和點火間隔', `<p>每個汽缸兩圈點一次火，所以間隔是 720° 除以缸數。動力行程長 180°，4 缸的間隔也是 180°，前一缸推完，下一缸剛好接上。5 缸以上開始重疊，扭矩不會再掉到零以下。飛輪因此可以做得比較輕，加速比較快。缸數多，零件和摩擦也增加，引擎更長、更貴。</p>`)}
        ${adv(`<ul class="simple small"><li>點火間隔 = 720° ÷ 缸數。動力行程長 180°，所以 4 缸剛好接上，5 缸以上開始重疊。</li><li>曲線只算氣體壓力，把單缸結果依點火角度錯開後相加，再除以缸數（等於總排氣量相同）。高轉速時還要加上往復慣性力。</li><li>圖中氣體顏色：藍＝進氣、紫＝壓縮、橘黃＝動力、灰＝排氣。汽缸只畫邊線，方便看活塞。</li></ul>`, '進階：點火間隔與計算方式')}${src(SRC.hey, SRC.bosch)}`, labels: () => units.map((U, i) => [X.off4 && X.off4[i] ? '沒有點火' : `第 ${i + 1} 缸`, [0, 232, U.z]]),
      find: id => id === 'crank' ? [wheel] : id === 'piston' ? units.map(U => U.p) : id.split(',').map(k => units[+k[1]].p),
      did: () => [X.n42 === 4 && !X.off4.some(Boolean), X.n42 === 6 && !X.off4.some(Boolean), X.n42 > 1 && X.off4.some(Boolean)],
      now: () => { const q = X.tq, o = X.off4 && X.off4.filter(Boolean).length; if (!q) return ''; return o ? `有 ${o} 缸沒有點火，<b>扭矩出現缺口</b>，平均只剩 ${q.av < 1 ? '不到 1' : q.av.toFixed(0)} N·m。` : `每 <b>${720 / X.n42}°</b> 點一次火，最大扭矩是平均值的 <b>${(q.mx / q.av).toFixed(1)} 倍</b>${X.n42 < 4 ? '，中間有一段沒有人在推' : X.n42 === 4 ? '，剛好一缸接一缸' : '，出力開始重疊'}。`; },
      busy: bankBusy, hands: () => [spin, ...cylHands('火星塞', i => { X.off4[i] = X.off4[i] ? 0 : 1; steps[1].cards(); stage.labels(steps[1].labels()); })],
      enter() { needR1(); X.off4 = []; X.n42 = X.n42 || 1; hideGas(); stage.clearMarks(); bank.visible = true; build(FIRE[X.n42]); S.play = true; S.c = 0; S.rpm = 16; steps[1].cards(); },
      leave() { bank.visible = false; X.off4 = null; showGas(); }, input: { 'e-n': v => { X.n42 = +v; X.off4 = []; build(FIRE[X.n42]); steps[1].cards(); stage.labels(steps[1].labels()); stage.handles(steps[1].hands()); } }, bar: playBar, act: { play },
      tick(dt) { if (S.play && !X.hold) S.c += dt * S.rpm * 6; const on = setBank(S.c); steps[1].hi(X.off4[on] ? -1 : on); const q = X.tq; if (q) { const t = q.a[Math.round(mod(S.c, 720) / 3)][1], k = (t - q.av) / Math.max(20, X.tq1.av); pose.sx = S.play ? Math.max(-6, Math.min(9, k * 0.75)) : 0; } }, hi(on) { document.querySelectorAll('.en-labels .slab').forEach((e, i) => e.classList.toggle('fire', i === on)); },
      cards() { needR1(); const t = X.tq = torqueSum(FIRE[X.n42], X.off4); X.tq1 = X.tq1 || torqueSum([0]); ui.set('e-r1', 720 / X.n42 + '°'); ui.set('e-r2', (t.mx / t.av).toFixed(1) + ' 倍'); X.chart.set({ x: [0, 720], y: [-200, 600], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400, 600], fmtX: v => v + '°', pad: 40 }); },
      plot(c) { const a = mod(S.c, 720); c.lines = [{ pts: X.tq1.a, c: '#9aa5b1', w: 1.5 }, { pts: X.tq.a, c: '#e8590c', w: 2.4 }, { pts: [[0, X.tq.av], [720, X.tq.av]], c: '#2f9e44', w: 1.4, dash: [5, 4] }]; c.dots = [{ x: a, y: X.tq.a[Math.round(a / 3)][1] }]; } },

    // ---------------------------------------------------------------- 4.3
    { s: '點火順序', t: '點火順序與曲柄排列', parts: [], ground: () => -134, foot, view: { at: [0, 70, 0], az: 58, el: 14, h: 420, w: 620, hm: 420, wm: 540, atm: [0, 60, 0] },
      html: () => `${take('直列四缸的曲柄兩兩相對，活塞的慣性力互相抵銷，同時每半圈都有一缸點火。')}
        <p>第 1、4 缸的${P('p0,p3', '活塞', RED)}在上面時，第 2、3 缸的${P('p1,p2', '活塞', BLUE)}在下面。${P('crank', '曲軸', STEEL)}這樣排好以後，點火順序只能是 1-3-4-2 或 1-2-4-3。紅色箭頭是四個活塞慣性力的合力。</p>
        ${todo([{ do: '選「四缸同上同下」', see: '每圈一次的抖動力從 0 變成 7.1 kN，扭矩變成每圈推一大下。' }, { do: '自己排，依序按第 1、2、3、4 缸上方', see: '合力抵銷了，但是曲柄前後不對稱，引擎一頭高、一頭低地搖。' }, { do: '再依序按 1、3、4、2', see: '前後對稱，搖晃消失。這是最常見的點火順序。' }])}
        ${ui.now()}
        ${ui.seg('e-ord', [['a', '1-3-4-2'], ['b', '1-2-4-3'], ['c', '四缸同上同下']], X.ord || 'a')}
        <div class="en-fire" id="e-fire"></div>${ui.chart('曲軸扭矩', 132)}${ui.res([['e-r1', '每圈一次的抖動力'], ['e-r2', '每圈兩次的抖動力']])}
        ${why('還有一種抖動抵不掉', `<p>連桿會傾斜，所以活塞在上半段跑得比下半段快。一上一下的兩個活塞，加速度並不完全相等，剩下的差額每圈出現兩次，而且四個汽缸都朝同一個方向，加起來有 2.2 kN。排氣量大的直列四缸常加裝平衡軸來抵銷它。直列六缸的排列可以把兩種力都抵掉。</p>`)}
        ${adv(`<ul class="simple small"><li>計算：單缸往復質量 0.45 kg、3,000 rpm。4 缸平面曲軸的一次慣性力合計為 0，二次慣性力四缸同方向相加，所以排氣量較大的直列四缸常加平衡軸。</li><li>直列 6 缸每 120° 一組曲柄，一次、二次都能抵消；V8、V12、水平對臥見第 5 章。</li><li>「四缸同上同下」是為了比較而設的假想排列，實際不會這樣做。</li><li>選 1-3-4-2 還是 1-2-4-3，多半看排氣管怎麼接：讓相鄰的缸不要連續排氣。</li></ul>`, '進階：二次慣性力、為什麼選 1-3-4-2')}${src(SRC.bosch, '質量與轉速為設定值')}`, labels: () => units.map((U, i) => [`第 ${i + 1} 缸${X.ord === 'd' && X.my4.includes(i) ? '　' + '①②③④'[X.my4.indexOf(i)] : ''}`, [0, 232, U.z]]),
      find: id => id === 'crank' ? [wheel] : id === 'piston' ? units.map(U => U.p) : id.split(',').map(k => units[+k[1]].p),
      did: () => { const full = X.ord === 'd' && X.my4.length === 4, r = full ? steps[2].rock() : 0; return [X.ord === 'c', full && r > 0.5, full && r < 0.01]; },
      now: () => { if (X.ord === 'c') return '四個活塞一起上下，慣性力全部相加，<b>每圈抖一大下</b>。'; if (X.ord === 'd') { if (X.my4.length < 4) return `已經排了 ${X.my4.length ? X.my4.map(i => i + 1).join('-') : '0 缸'}，繼續按下一缸。`; const n = X.my4.map(i => i + 1).join('-'); return steps[2].rock() < 0.01 ? `${n}：曲柄前後對稱，<b>不會搖</b>。` : `${n}：曲柄前後不對稱，<b>引擎前後搖晃</b>。`; } return `${ORDER4[X.ord][0]}：每半圈點一缸，每圈一次的慣性力完全抵銷。`; },
      busy: bankBusy, hands: () => [spin, ...cylHands('照順序點', i => steps[2].pick(i))],
      // 一次慣性力對引擎中點的力矩（前後兩端一上一下）
      rock() { const F = steps[2].fires(); let a = 0, b = 0; F.forEach((f, i) => { a += Math.cos(f * RAD) * (1.5 - i); b += Math.sin(f * RAD) * (1.5 - i); }); return Math.hypot(a, b); },
      fires: () => X.ord === 'd' ? [0, 1, 2, 3].map(i => Math.max(0, X.my4.indexOf(i)) * 180) : ORDER4[X.ord][1],
      pick(i) { if (X.ord !== 'd' || X.my4.length === 4) { X.ord = 'd'; X.my4 = []; document.querySelectorAll('#e-ord button').forEach(b => b.setAttribute('aria-pressed', 'false')); } if (!X.my4.includes(i)) X.my4.push(i); if (X.my4.length === 4) steps[2].set(); else { X.seq = [0, 1, 2, 3].map(k => X.my4[k] == null ? [] : [X.my4[k] + 1]); steps[2].row(); stage.labels(steps[2].labels()); } },
      enter() { needR1(); X.my4 = X.my4 || []; if (X.ord === 'd') X.ord = 'a'; X.ord = X.ord || 'a'; hideGas(); stage.clearMarks(); bank.visible = true; S.play = true; S.c = 0; S.rpm = 14; steps[2].set(); },
      row() { ui.set('e-fire', X.seq.map((s, i) => `<i data-k="${i}">${s.length ? s.map(n => '第 ' + n + ' 缸').join('、') : '—'}<small>${i * 180}°</small></i>`).join('')); },
      set() { const o = X.ord === 'd' ? ['', steps[2].fires()] : ORDER4[X.ord]; build(o[1].map(f => f), o[2]); if (o[2]) build([0, 360, 360, 0]); const seq = [0, 180, 360, 540].map(a => o[1].map((f, i) => f === a ? i + 1 : 0).filter(Boolean)); X.seq = seq; steps[2].row(); X.tq = torqueSum(o[1]); const f = inertia(o[1], 3000); ui.set('e-r1', f[0] < 5 ? '0 kN' : (f[0] / 1000).toFixed(1) + ' kN'); ui.set('e-r2', (f[1] / 1000).toFixed(1) + ' kN'); X.chart.set({ x: [0, 720], y: [-200, 400], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400], fmtX: v => v + '°', pad: 40 }); stage.labels(steps[2].labels()); X.f43 = f; },
      leave() { bank.visible = false; showGas(); }, input: { 'e-ord': v => { X.ord = v; X.my4 = []; steps[2].set(); } }, bar: playBar, act: { play },
      tick(dt) { if (S.play && !X.hold) S.c += dt * S.rpm * 6; setBank(S.c); if (X.ord === 'd' && X.my4.length < 4) units.forEach((U, i) => { const k = X.my4.indexOf(i); U.m.color.set(k >= 0 ? '#ff6b35' : '#c9d1da'); U.m.emissive.copy(U.m.color); U.m.opacity = k >= 0 ? 0.85 : 0.18; }); const o = X.ord === 'd' && X.my4.length < 4 ? ORDER4.a[1] : steps[2].fires(), a = S.c; { let m = 0; o.forEach((F, i) => { m += Math.cos((a - F) * RAD) * (1.5 - i); }); pose.rx = S.play || X.hold ? -m * 0.016 : 0; } let f1 = 0, f2 = 0; for (const F of o) { f1 += Math.cos((a - F) * RAD); f2 += Math.cos(2 * (a - F) * RAD) * G.r / G.L; } const k = M.rec * G.r * (100 * Math.PI) ** 2 / 1000; pose.sy = (f1 + f2) * k * 0.9; const k2 = Math.floor(mod(a, 720) / 180); document.querySelectorAll('.en-labels .slab').forEach((e, i) => e.classList.toggle('fire', X.seq[k2].includes(i + 1))); document.querySelectorAll('#e-fire i').forEach((e, i) => e.classList.toggle('on', i === k2)); const F = (f1 + f2) * k; arrow('F', '#e03131', 9).set(0, 250, 0, 0, Math.sign(F) || 1, Math.min(110, Math.abs(F) * 9)); },
      plot(c) { const a = mod(S.c, 720); c.lines = [{ pts: X.tq.a, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: a, y: X.tq.a[Math.round(a / 3)][1] }]; } },

    // ---------------------------------------------------------------- 4.4
    { s: '冷卻', concept: 'cooling', t: '冷卻', parts: ['block', 'wtP', 'wtW', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'], fresh: ['block', 'wtP', 'wtW'], ground: () => -134, view: { at: [0, 164, 0], az: 12, el: 8, h: 272, w: 280, hm: 262, wm: 200, atm: [0, 156, 0] },
      html: () => `${take('汽油的熱只有約三分之一變成功。傳到缸壁的熱要靠冷卻水帶走，機油膜才不會失效。')}
        <p>${P('block', '汽缸體', STEEL)}裡有一圈水道圍著汽缸，叫<b>水套</b>（water jacket）。水從下面流進來，吸熱以後從上面流出去，再到水箱散熱。右邊的${P('wtW,wtP', '水龍頭', RED)}控制水量，${P('piston', '活塞', STEEL)}和缸壁之間靠一層機油隔開。</p>
        ${todo([{ do: '選「水流停止」，等 5 秒', see: '缸壁從 104 °C 升到 200 °C 以上，機油膜開始失效。再過幾秒，活塞會膨脹卡死。' }, { do: '選「水流動」', see: '兩、三秒內降回 110 °C 左右，然後停住。' }])}
        ${ui.now()}
        ${ui.seg('e-wat', [['1', '水流動'], ['0', '水流停止']], cool.on)}${ui.ctl('e-load', '油門', 30, 100, 5, cool.load, v => v + '%')}
        ${ui.chart('缸壁溫度', 140)}${ui.key([[RED, '缸壁'], ['#e03131', '200 °C，機油膜失效'], ['#2f9e44', '色帶是正常範圍']])}
        ${why('燃氣兩千多度，缸壁為什麼只有一百度', `<p>高溫只維持一小段時間，接著就換成冷的新鮮空氣，所以缸壁吸到的熱沒有想像中多。水又不斷把熱帶走，進來的熱和帶走的熱相等時，<a href="#energy" data-goto="energy:4">溫度就停在那裡</a>。水太冷也不好，汽油會凝在缸壁上，摩擦也變大，所以冷車時<b>節溫器</b>會先把水擋住。</p>`)}
        ${adv(`<div class="en-heat" id="e-heat"></div><ul class="simple small"><li>熱量分配由本站模型計算：「做功」是曲軸輸出，已扣掉摩擦；摩擦最後也變成熱，和經缸壁散失的熱一起由冷卻水與機油帶走；其餘隨排氣離開。</li><li>缸壁溫度用一塊 1.2 kg 的金屬來估算，時間加快顯示（示意）。水溫維持 85 °C。</li><li>水溫也不能太低：太冷會讓燃油凝在缸壁、摩擦變大，所以有<b>節溫器</b>（thermostat）在冷車時先擋住水流。</li><li>水箱、水泵與風扇見<a href="#machinery" data-goto="machinery:4">曳引機 2.4</a>。小引擎常用散熱片直接吹風，叫氣冷。</li></ul>`, '進階：熱量分配、缸壁溫度與節溫器')}${src(SRC.hey, '比例與溫度為本站模型計算（估計值）')}`, labels: () => [['冷卻水', [66, 150, 0]], ['缸壁', [-42, 110, 0], 'l']],
      hands: () => [{ id: 'wt', kind: 'rot', tip: '轉水龍頭', parts: ['wtW', 'wtP'], c: () => [92, 112], at: () => [92, 130, 22], down() { X.wf = cool.on; }, move(d) { X.wf = Math.max(0, Math.min(1, X.wf - d / 4.2)); cool.on = X.wf; if (!cyc.play && !cool.seize) { cyc.play = true; ui.bar(); } document.querySelectorAll('#e-wat button').forEach(b => b.setAttribute('aria-pressed', String(cool.on < 0.02 ? b.dataset.v === '0' : cool.on > 0.98 && b.dataset.v === '1'))); } }, { ...cyc.hand, tip: '拖著轉', at: () => [0, pose.crown - 36, 30] }],
      enter() { cool.seize = 0; X.hot4 = 0; cool.on = 1; X.cycEnter({ cr: 9.5, rpm: 3000, spark: 24, knockOff: true, pin: P0 * (0.2 + 0.78 * cool.load / 100) }); cyc.slowAt = false; cyc.rpm = 40; cool.Tw = 385; cool.t = 0; cool.hist = []; wg.visible = wBody.visible = hot.visible = true; X.chart.set({ x: [0, 60], y: [50, 300], xl: '時間（秒，示意）', yl: '溫度（°C）', xt: [0, 20, 40, 60], yt: [50, 100, 150, 200, 250, 300], zones: [[0, 60, 'transparent', '']] }); steps[3].cards(); },
      leave() { cyc.slowAt = true; cyc.rpm = 24; wg.visible = wBody.visible = hot.visible = false; }, input: { 'e-wat': v => { cool.on = +v; if (!cyc.play) cyc.play = true; }, 'e-load': v => { cool.load = v; cyc.set({ pin: P0 * (0.2 + 0.78 * v / 100) }); steps[3].cards(); if (!cyc.play) cyc.play = true; } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle },
      tick(dt) { // 太燙：活塞脹到卡死；水開回來降溫才轉得動
        if (!cool.seize && cool.Tw > 560) { cool.seize = 1; stage.pose.shake = 2.5; } if (cool.seize && cool.Tw < 440) { cool.seize = 0; cyc.rpm = 40; } if (cool.seize) cyc.rpm = Math.max(0, cyc.rpm - dt * 60);
        stage.parts.wtW.rotation.z = cool.on * 4.2; 
        cyc.tick(dt); cyc.place(dt); if (cyc.play && cool.t < 60) { const e = dt * 4, q = cyc.res.Qw * 3000 / 120 * 0.55; cool.t += e; cool.Tw += (q - (6 + 154 * cool.on) * (cool.Tw - cool.Tc)) / (1.2 * 460) * e; cool.Tw = Math.min(cool.Tw, 580); cool.hist.push([cool.t, cool.Tw - 273]); } else if (cool.t >= 60) { cool.t = 0; cool.hist = []; if (cool.on) cool.Tw = Math.min(cool.Tw, 400); }
        const h = Math.max(0, Math.min(1, (cool.Tw - 400) / 150)); hot.material.opacity = h * 0.8;
        for (let i = 0; i < NW; i++) { const w = W[i]; if (cool.on > 0.02) w.t = (w.t + dt * 0.34 * cool.on * (0.7 + 0.6 * w.x)) % 1; else w.t = Math.min(1, Math.max(0, w.t + (Math.random() - 0.48) * dt * 0.12)); M4.makeTranslation(u(w.s * (52 + w.x * 12)), u(98 + w.t * 106), u(-1 - w.z * 3)); wg.setMatrixAt(i, M4); wc.copy(wCold).lerp(wHot, Math.min(1, w.t * (0.35 + h) + h * 0.5)); wg.setColorAt(i, wc); } wg.instanceMatrix.needsUpdate = true; wg.instanceColor.needsUpdate = true; },
      did: () => { if (cool.Tw > 473) X.hot4 = 1; return [X.hot4, X.hot4 && cool.on > 0.5 && cool.Tw < 396]; },
      now: () => { const t = Math.round(cool.Tw - 273); return cool.seize ? `缸壁 ${t} °C，活塞膨脹，<b>卡死在汽缸裡</b>。先開水降溫。` : `缸壁 <b>${t} °C</b>${t > 200 ? '，機油膜快撐不住了' : cool.on < 0.05 ? '，沒有水帶走熱，一直升高' : t > 120 ? '' : '，進來的熱和帶走的熱相等'}。`; },
      cards() { const r = cyc.res, E = r.Qin, w = r.bmep * G.Vd / E, x = 1 - r.W / E - r.Qw / E, q = 1 - w - x; ui.set('e-heat', [['做功', w, '#e8590c'], ['冷卻與摩擦', q, '#1c7ed6'], ['排氣', x, '#868e96']].map(([t, v, c]) => `<i style="flex:${v};background:${c}"><b>${t}</b>${Math.round(v * 100)}%</i>`).join('')); },
      plot(c) { c.lines = [{ pts: [[0, 120], [60, 120], [60, 170], [0, 170]], c: 'transparent', fill: 'rgba(47,158,68,.15)', w: 0 }, { pts: [[0, 200], [60, 200]], c: '#e03131', w: 1.4, dash: [5, 4] }, { pts: cool.hist, c: '#e8590c', w: 2.4 }]; const l = cool.hist[cool.hist.length - 1]; c.dots = l ? [{ x: l[0], y: l[1], t: Math.round(l[1]) + '°C' }] : []; } },

    // ---------------------------------------------------------------- 4.5
    { s: '潤滑', t: '潤滑', parts: [], ground: () => null, view: { at: [0, 92, 0], az: 16, el: 9, h: 262, w: 270, hm: 270, wm: 214, atm: [0, 84, 0] },
      html: () => `${take('軸轉動時會把機油帶進窄縫，油的壓力把軸抬起來，金屬就不會互相磨擦。')}
        <p>這是${P('big', '連桿大端', STEEL)}的放大圖。${P('jr', '曲柄銷', RED)}在裡面轉，上方的紅色箭頭是活塞傳下來的負荷。中間黃色的是機油，叫<b>油膜</b>（oil film）。間隙放大了約 300 倍，實際上比頭髮還細。</p>
        ${todo([{ do: '按「發動」，轉速到 2,000 rpm', see: '軸浮起來，最薄處的油膜有 7.3 µm，金屬完全分開。' }, { do: '轉速降到 100 rpm 以下', see: '油膜剩不到 2 µm，表面的凸點會互相碰到。發動和熄火時磨損最多。' }, { do: '轉速 1,000 rpm 以上，選「沒有機油」', see: '金屬直接摩擦，冒出火花，軸被燒紅。' }])}
        ${ui.now()}
        ${ui.seg('e-oil', [['1', '有機油'], ['0', '沒有機油']], oil.on)}${ui.ctl('e-or', '轉速', 0, 5000, 20, oil.rpm, v => v.toLocaleString() + ' rpm')}
        ${ui.chart('各轉速時最薄的油膜', 140)}${ui.res([['e-r1', '最薄的油膜'], ['e-r2', '軸和軸承']])}
        ${why('油膜怎麼撐得住', `<p>負荷把軸壓偏，下方的縫就變成一頭寬、一頭窄。軸轉動時拖著機油往窄的地方擠，油出不去，壓力就升高，把軸推開。轉得快，擠進去的油多，油膜就厚。負荷加重，軸被壓得更低，油膜變薄。這種狀態叫<a href="#friction" data-goto="friction:6">流體潤滑</a>。</p>`)}
        ${adv(`<ul class="simple small"><li>油的路線：機油泵從油底殼吸油，經過濾清器送進主油道，再從主軸承穿過曲軸裡的斜孔，到達連桿大端這顆軸承；從軸承邊緣漏出來的油甩到缸壁，最後滴回油底殼。</li><li>油膜太薄時的三種潤滑狀態，見<a href="#friction" data-goto="friction:6">摩擦：潤滑</a>。</li><li>油膜厚度用短軸承理論（Ocvirk）計算：軸徑 42 mm、寬 24 mm、單邊間隙 25 µm、機油黏度 0.012 Pa·s、負荷 3 kN（設定值）。3D 的間隙放大約 300 倍。</li><li>一根頭髮約 70 µm，油膜只有它的幾十分之一，所以機油要經過濾清器，把金屬屑濾掉。</li><li>活塞與汽缸壁也靠機油：油從曲軸軸承甩出或由噴嘴噴上去，再由油環刮回油底殼。</li></ul>`, '進階：油路、短軸承理論')}${src(SRC.ham, SRC.hey, '軸承尺寸與負荷為設定值')}`, labels: () => [['曲軸', [-20, 84, 4], 'l'], ['軸承', [66, 80, 0]], [oil.on ? '油膜' : '金屬接觸', [-6, 80 - 60, 0], 'l'], ['負荷', [8, 80 + 104, 10]], ['間隙放大約 300 倍（示意）', [44, 80 - 46, 4]]],
      find: id => id === 'big' ? [big] : [jr],
      did: () => [oil.on && oil.sm > 1500 && oil.b && oil.b.h > 5e-6 && (X.fl5 = 1), X.fl5 && oil.on && oil.rpm <= 100 && oil.sm < 160, !oil.on && oil.sm > 700 && oil.T > 0.25],
      now: () => { const b = oil.b; if (!b) return ''; const r = Math.round((oil.sm || 0) / 20) * 20; return !oil.on ? (oil.sm > 60 ? '沒有油膜，金屬直接摩擦，<b>溫度急速上升</b>。' : '沒有機油，軸靜止地壓在軸承上。') : r < 20 ? '軸沒有轉，沉在底下<b>貼著軸承</b>。' : `${r.toLocaleString()} rpm，油膜最薄處 <b>${(b.h * 1e6).toFixed(1)} µm</b>，${b.h < 2e-6 ? '偶爾會碰到' : '金屬完全分開'}。`; },
      film() { X.f45 = [[], []]; for (let r = 0; r <= 5000; r += 100) X.f45[0].push([r, bearing(r).h * 1e6]); },
      busy: () => oil.rpm > 0 || (oil.sm || 0) > 1 || oil.T > 0.01 || !!X.hold,
      enter() { hideGas(); br.visible = true; X.fl5 = 0; oil.on = 1; oil.rpm = 0; oil.W = 3000; { const e = document.getElementById('e-or'); if (e) { e.value = 0; document.getElementById('e-or-o').textContent = '0 rpm'; } } oil.hand = 0; steps[4].film(); X.chart.set({ x: [0, 5000], y: [0, 12], xl: '轉速（rpm）', yl: '最薄的油膜（µm）', xt: [0, 1000, 2000, 3000, 4000, 5000], yt: [0, 4, 8, 12], pad: 40 }); },
      leave() { br.visible = false; showGas(); }, input: { 'e-oil': v => { oil.on = +v; }, 'e-or': v => { oil.rpm = v; oil.hand = 0; } }, bar: () => [{ id: 'st', label: oil.rpm > 0 ? '停下來' : '發動', icon: oil.rpm > 0 ? 'stop' : 'play', primary: oil.rpm === 0 }], act: { st() { const v = oil.rpm > 0 ? 0 : 2000, e = document.getElementById('e-or'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } },
      hands: () => [{ id: 'jr', kind: 'rot', tip: '用手轉', parts: [], c: () => [0, 80], at: () => [36 * Math.sin(oil.a - 0.7), 80 + 36 * Math.cos(oil.a - 0.7), 6], down() { X.hold = true; oil.v = 0; oil.lt = performance.now(); }, up(v) { X.hold = false; oil.hand = 1; }, move(d) { const n = performance.now(), q = Math.max(8, n - oil.lt) / 1000; oil.lt = n; oil.a += d; oil.v += (Math.abs(d) / q - oil.v) * 0.35; ui.put('e-or', Math.min(5000, Math.round(oil.v * 160))); oil.hand = 1; } },
        { id: 'ld', kind: 'y', tip: '加重', parts: [], at: () => [20, 80 + 92, 12], move(d) { oil.W = Math.max(800, Math.min(12000, oil.W - d * 160)); steps[4].film(); } }],
      tick(dt) { stage.clearMarks(); if (oil.hand && !X.hold && oil.rpm > 0) { oil.rpm = Math.max(0, oil.rpm * Math.exp(-dt * 0.5) - dt * 60); const e = document.getElementById('e-or'); if (e) { e.value = oil.rpm; document.getElementById('e-or-o').textContent = Math.round(oil.rpm / 20) * 20 + ' rpm'; } if (oil.rpm === 0) { oil.hand = 0; ui.bar(); } } oil.sm = (oil.sm === undefined ? oil.rpm : oil.sm) + (oil.rpm - (oil.sm || 0)) * Math.min(1, dt * 2.4); const b = bearing(oil.sm, oil.on); oil.b = b; oil.e += (b.e - oil.e) * Math.min(1, dt * 6); const att = Math.atan2(Math.PI * Math.sqrt(Math.max(0, 1 - oil.e ** 2)), 4 * oil.e), g = RB - RJ, ex = -g * oil.e * Math.sin(att) * 0.98, ey = -g * oil.e * Math.cos(att) * 0.98; jr.position.set(u(ex), u(ey), 0); if (!X.hold) oil.a += dt * oil.sm / 5000 * 9; jr.rotation.z = -oil.a; const U = film.material.uniforms; U.e.value.set(u(ex), u(ey)); U.th.value = Math.atan2(ey, ex); U.k.value += ((oil.on ? 1 : 0) - U.k.value) * Math.min(1, dt * 4); U.t.value += dt * oil.sm / 5000 * 26;
        const bad = b.f > 0.05 && oil.sm > 20 ? Math.min(1, (b.f - 0.05) * 10) * Math.min(1, oil.sm / 400) : 0; oil.T += (bad - oil.T) * Math.min(1, dt * 0.9); jmat.emissive.set('#ff3b1f'); jmat.emissiveIntensity = oil.T * 0.6; const an = Math.atan2(ey, ex); spk.forEach(s => { s.t += dt * 1.8; if (s.t > 1) { s.t = 0; s.v = [(Math.random() - 0.2) * -60, 20 + Math.random() * 50, 10 + Math.random() * 30]; } s.m.visible = bad > 0.15 && !!s.v; if (s.v) s.m.position.set(u(RB * Math.cos(an) + s.v[0] * s.t), u(RB * Math.sin(an) + s.v[1] * s.t - 90 * s.t * s.t), u(4 + s.v[2] * s.t)); });
        arrow('F', '#e03131', 9).set(0, 80 + 66 + 20 + oil.W / 95, 10, 0, -1, 20 + oil.W / 95); steps[4].cards(); },
      cards() { const b = oil.b || bearing(oil.rpm, oil.on); ui.set('e-r1', b.h < 0.35e-6 ? '0 µm' : (b.h * 1e6).toFixed(1) + ' µm'); ui.set('e-r2', b.h < 0.35e-6 ? '直接碰到' : b.h < 2e-6 ? '偶爾碰到' : '完全分開'); },
      plot(c) { c.lines = [{ pts: X.f45[0], c: '#c9851f', w: 2.4 }]; c.dots = [{ x: oil.sm || 0, y: (oil.b || bearing(oil.rpm, oil.on)).h * 1e6, t: oil.on ? '' : '沒有油膜' }]; } },
  ];
  return { n: 4, name: '平順與耐用', slow: {}, steps };
}
