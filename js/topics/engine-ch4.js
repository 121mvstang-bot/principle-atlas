// 原理圖鑑｜引擎 第 4 章「平順與耐用」：平衡重 → 多缸 → 點火順序與曲柄排列 → 冷卻 → 潤滑
import * as THREE from 'three';
import { G, RAD, P0, slider, solveCycle, sample } from './engine-core.js?v=1390';
import { u, DIM, COL, BUILD, cyl, at, merge, extrude, lathe } from './engine-parts.js?v=1390';
import { lookMat } from './lab-look.js?v=1390';
import { tempColor } from './engine-gas.js?v=1390';
const mod = (a, b) => ((a % b) + b) % b;
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill', bosch: 'Robert Bosch GmbH（2022）<i>Automotive Handbook</i>, 11th ed.', ham: 'Hamrock, B. J., Schmid, S. R. & Jacobson, B. O.（2004）<i>Fundamentals of Fluid Film Lubrication</i>, 2nd ed., CRC Press' };
const LOW = ['piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand'], SEC = ['liner', 'glass', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'];
const M = { rec: 0.45, rot: 0.60 };   // 往復質量、曲柄銷側旋轉質量（kg，設定值）
// 點火角（曲軸角，每 720° 一輪），依缸號排列；曲柄相位由此推得
export const FIRE = { 1: [0], 2: [0, 360], 3: [0, 480, 240], 4: [0, 540, 180, 360], 6: [0, 480, 240, 600, 120, 360] };
const ORDER4 = { a: ['1-3-4-2', [0, 540, 180, 360]], b: ['1-2-4-3', [0, 180, 540, 360]], c: ['1、4 與 2、3 同時', [0, 360, 360, 0], 1] };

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
      const ph = [2, 3, 0, 1][k]; if (ph === 2) { const T = sample(X.r1.T, cy + 360); tempColor(Math.max(1500, T), col).convertSRGBToLinear(); U.m.color.copy(col); U.m.opacity = 0.88; } else { U.m.color.set(PHC[ph]); U.m.opacity = ph === 1 ? 0.62 : 0.42; } U.m.emissive.copy(U.m.color); if (cy < bd) { bd = cy; on = i; } }); return on; }
  const torqueSum = fires => { const a = [], n = fires.length; let mx = -1e9, mn = 1e9, av = 0; for (let c = 0; c <= 720; c += 3) { let t = 0; for (const F of fires) t += sample(X.r1.tq, c - F + 360); t /= n; a.push([c, t]); mx = Math.max(mx, t); mn = Math.min(mn, t); av += t / 241; } return { a, mx, mn, av }; };
  // 往復慣性力（每缸相同質量）：一次、二次合力（N）
  const inertia = (fires, rpm, g = 1) => { const w = rpm * Math.PI / 30, k = M.rec * g * G.r * w * w; let m1 = 0, m2 = 0; for (let c = 0; c < 360; c += 5) { let a = 0, b = 0; for (const F of fires) { a += Math.cos((c - F) * RAD); b += Math.cos(2 * (c - F) * RAD) * G.r / G.L; } m1 = Math.max(m1, Math.abs(a)); m2 = Math.max(m2, Math.abs(b)); } return [m1 * k, m2 * k]; };
  const needR1 = () => { X.r1 = X.r1 || solveCycle({ cr: 9, rpm: 2000, spark: 20 }); };
  const S = { c: 0, play: true, rpm: 14 };
  const foot = () => ({ w: 300, d: (bankN * PITCH + 150) * 1.5, z: -50, big: bankN * PITCH });
  const playBar = () => [{ id: 'play', label: S.play ? '暫停' : '播放', icon: S.play ? 'pause' : 'play', primary: !S.play }], play = () => { S.play = !S.play; };
  const spin = { id: 'crk', kind: 'rot', tip: '拖曲軸', parts: [], at: () => [Math.sin(S.c * RAD) * 78, Math.cos(S.c * RAD) * 78, (bankN - 1) / 2 * PITCH + 30], down() { X.hold = true; S.play = false; }, move(d) { S.c += d / RAD; }, up() { X.hold = false; } };
  const hideGas = () => { Object.assign(gas.S, { xb: 0, rf: 0, flash: 0 }); gas.fill(0, 0); gas.vol.visible = false; }, showGas = () => { gas.vol.visible = true; };

  // ---------- 4.1 往復與旋轉慣性力 ----------
  const force = (a, w, mc) => { const k = G.r * w * w, c = Math.cos(a), s = Math.sin(a); return [(M.rot - mc) * k * s, (M.rot - mc) * k * c + M.rec * k * (c + G.r / G.L * Math.cos(2 * a))]; };   // 作用在機體上的力（向外為正）
  const peak = (w, mc) => { let x = 0, y = 0, m = 0; for (let i = 0; i < 180; i++) { const f = force(i * 2 * RAD, w, mc); x = Math.max(x, Math.abs(f[0])); y = Math.max(y, Math.abs(f[1])); m = Math.max(m, Math.hypot(...f)); } return { x, y, m }; };

  // ---------- 4.4 冷卻水：水道裡往上流的水珠 ----------
  const NW = 90, wg = new THREE.InstancedMesh(new THREE.SphereGeometry(u(2.1), 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0 }), NW), W = Array.from({ length: NW }, () => ({ s: Math.random() < 0.5 ? -1 : 1, t: Math.random(), x: Math.random(), z: Math.random() })); wg.visible = false; wg.raycast = () => {}; wg.frustumCulled = false; root.add(wg);
  const wBody = new THREE.Mesh(merge([-1, 1].map(s => new THREE.PlaneGeometry(u(16), u(110)).translate(u(s * 58), u(151), u(-2)))), new THREE.MeshBasicMaterial({ color: '#4aa6e0', transparent: true, opacity: 0.55, depthWrite: false })); wBody.visible = false; wBody.raycast = () => {}; root.add(wBody);
  const hot = new THREE.Mesh(lathe([[40.3, 100], [40.3, 218], [39.9, 218], [39.9, 100]], { a0: 0, a1: Math.PI, seg: 32 }), new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: 0, depthWrite: false })); hot.visible = false; hot.raycast = () => {}; hot.renderOrder = 2; root.add(hot);
  const M4 = new THREE.Matrix4(), wc = new THREE.Color();
  const cool = { on: 1, load: 100, Tw: 380, Tc: 358, t: 0, hist: [] };

  // ---------- 4.5 軸承 ----------
  const br = new THREE.Group(); br.visible = false; root.add(br); br.position.y = u(80);
  const RB = 62, RJ = 54;   // 畫面上的半徑；實際間隙放大
  // 連桿大端：和前面同一支連桿，放大到孔徑 = RB；曲柄銷有倒角、中心孔與油孔
  const big = new THREE.Group(); br.add(big); const bigRod = () => { big.clear(); for (const q of partGeo('rod')) mesh(q.g, q.m, big, q.ol); big.scale.setScalar(RB / 21.4); big.position.z = u(-4 - 10 * RB / 21.4); }; bigRod();
  const jr = new THREE.Group(); br.add(jr); const jmat = C('crank'), pinG = lathe([[RJ, -90], [RJ, -1.5], [RJ - 3.5, 2], [13, 2], [9, -2.4], [0, -2.4], [0, -90]], { seg: 72 }).rotateX(Math.PI / 2); mesh(pinG, jmat, jr); mesh(at(cyl(4.4, 1.2, 'z', 24), 0, 34, 1.8), C('spring'), jr, false); mesh(at(cyl(3, 1.6, 'z', 20), 0, 34, 1.9), C('oil'), jr, false);
  const film = new THREE.Mesh(new THREE.CircleGeometry(u(RB), 96).translate(0, 0, u(-6)), new THREE.ShaderMaterial({ transparent: true, uniforms: { e: { value: new THREE.Vector2() }, rj: { value: u(RJ) }, rb: { value: u(RB) }, th: { value: 0 }, k: { value: 1 }, t: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; uniform vec2 e; uniform float rj, rb, th, k, t; void main(){ float r = length(p); float a = atan(p.y, p.x), h = (rb - rj) - dot(e, vec2(cos(a), sin(a))); float s = fract((a * 9.0 + t) / 6.2832 * 3.0); float band = smoothstep(0.0, 0.12, s) * smoothstep(0.62, 0.35, s); float pr = pow(clamp(cos(a - th - 0.45), 0.0, 1.0), 3.0) * clamp((rb - rj) / max(h, 0.02) * 0.45, 0.0, 1.6); vec3 c = mix(vec3(0.95, 0.72, 0.28), vec3(0.86, 0.24, 0.10), clamp(pr, 0.0, 1.0)); c = mix(c, vec3(1.0, 0.9, 0.62), band * 0.45); if (k < 0.02) discard; gl_FragColor = vec4(c, k); }' })); film.raycast = () => {}; br.add(film);
  const spk = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(u(1.7), 8, 6), new THREE.MeshBasicMaterial({ color: '#ff922b' })); m.raycast = () => {}; m.visible = false; br.add(m); spk.push({ m, t: Math.random() }); }
  const oil = { on: 1, rpm: 2000, W: 3000, e: 0.5, a: 0, T: 0 };
  const BR = { R: 0.021, L: 0.024, c: 25e-6, mu: 0.012, sig: 0.6e-6 };
  function bearing(rpm, lube = 1) { const w = rpm * Math.PI / 30, mu = BR.mu, W = oil.W; if (!lube || rpm < 1) return { h: 0, e: 1, f: lube ? 0.13 : 0.35 }; // 短軸承理論（Ocvirk）：由負荷反求偏心率
    const cap = e => mu * w * BR.R * BR.L ** 3 / (4 * BR.c ** 2) * e / (1 - e * e) ** 2 * Math.sqrt(Math.PI ** 2 * (1 - e * e) + 16 * e * e); let a = 0, b = 0.9999; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; cap(m) < W ? a = m : b = m; } const e = (a + b) / 2, h = BR.c * (1 - e), lam = h / BR.sig, fh = 2 * Math.PI * mu * w * BR.R ** 2 * BR.L / (BR.c * Math.sqrt(1 - e * e)) / W, mix = Math.exp(-0.65 * Math.max(0, lam - 0.3)); return { h, e, f: 0.13 * mix + fh * (1 - mix * 0.7), lam }; }

  const steps = [
    // ---------------------------------------------------------------- 4.1
    { s: '平衡重', t: '平衡重', prob: '3,000 rpm 的時候，活塞每秒上下 50 趟。每次到頂、到底都要急停再衝回來，整台引擎就跟著跳。', parts: [...SEC.filter(n => n !== 'glass'), 'glass', 'cw'], fresh: [...SEC, 'cw'].slice(-10), ground: () => -134, view: { at: [0, 122, -10], az: 16, el: 8, h: 545, w: 430, hm: 550, wm: 320, atm: [0, 120, 0] },
      html: () => `<p>先看曲軸這邊。曲柄銷和連桿的下半截繞著軸心甩，像提著一桶水轉圈，會把軸往外扯。在對面裝一塊<b>平衡重</b>（counterweight），兩邊的拉力就抵掉了。</p>
        <p>把滑桿慢慢往右拉，上下的力從 4.7 kN 開始變小，可是過了 0.6 kg，左右開始抖。活塞只會直上直下，拿一塊繞圈的鐵去抵，抵掉上下就會多出左右。單缸只能取中間，按「折衷值」看看，兩個方向都剩 1 kN 出頭。</p>
        ${ui.ctl('e-mc', '平衡重（換算到曲柄半徑）', 0, 1.3, 0.05, X.mc === undefined ? 0 : X.mc, v => v.toFixed(2) + ' kg')}${ui.ctl('e-r41', '引擎轉速', 1000, 5000, 100, X.r41 || 3000, v => v.toLocaleString() + ' rpm')}
        ${ui.chart('作用在機體上的力（灰線：沒有平衡重）', 180)}${ui.res([['e-r1', '上下最大'], ['e-r2', '左右最大']])}
        ${adv(`<ul class="simple small"><li>往復質量（活塞、環、銷、連桿上半）0.45 kg；旋轉質量（曲柄銷、連桿下半）0.60 kg（設定值）。</li><li>往復慣性力 F = m r ω² (cos φ + (r ÷ L) cos 2φ)。前一項每圈一次，叫<b>一次慣性力</b>（primary）；後一項每圈兩次，叫<b>二次慣性力</b>（secondary），平衡重完全碰不到它。</li><li>常見做法是平衡全部旋轉質量，再加一半往復質量：0.60 + 0.45 ÷ 2 ≈ 0.83 kg。</li><li>力和轉速的平方成正比。3D 的晃動方向正確、幅度放大（示意）。單缸機車常再加一支反向旋轉的<b>平衡軸</b>（balance shaft）。</li></ul>`, '進階：一次與二次慣性力、折衷值')}${src(SRC.bosch + '（曲柄機構的慣性力與平衡）', '質量為設定值')}`,
      next: '單缸調到最好還是會抖，而且每兩圈才推一下。下一步多找幾個汽缸來分擔。',
      labels: () => [['平衡重', X.mc > 0.01 ? [-Math.sin(pose.th) * 62, -Math.cos(pose.th) * 62, -20] : null]],
      enter() { if (X.mc === undefined) X.mc = 0; X.r41 = X.r41 || 3000; X.cycEnter({ cr: 9, rpm: 2000 }); cyc.slowAt = false; cyc.rpm = 30; X.chart.set({ x: [-8, 8], y: [-8, 8], xl: '左右（kN）', yl: '上下（kN）', xt: [-8, -4, 0, 4, 8], yt: [-8, -4, 0, 4, 8] }); steps[0].cards(); },
      leave() { cyc.slowAt = true; cyc.rpm = 24; if (stage.parts.cw) stage.parts.cw.scale.set(1, 1, 1); }, input: { 'e-mc': v => { X.mc = v; steps[0].cards(); }, 'e-r41': v => { X.r41 = v; steps[0].cards(); } }, bar: () => [cyc.playBtn(), { id: 'best', label: '折衷值', icon: 'view' }], act: { play: cyc.toggle, best() { X.mc = 0.85; const e = document.getElementById('e-mc'); e.value = 0.85; e.dispatchEvent(new Event('input', { bubbles: true })); } }, hands: () => [cyc.hand],
      tick(dt) { cyc.tick(dt); cyc.place(dt, { arrow: false }); const w = X.r41 * Math.PI / 30, f = force(pose.th, w, X.mc), m = Math.hypot(...f); X.f = f; pose.sx = f[0] / 1000 * 1.5; pose.sy = f[1] / 1000 * 1.5; arrow('F', '#e03131', 7).set(0, 0, 40, f[0] / (m || 1), f[1] / (m || 1), Math.min(130, m / 70)); const k = Math.sqrt(X.mc / 0.85); if (stage.parts.cw) { stage.parts.cw.visible = X.mc > 0.01 && stage.state.cw.k > 0; stage.parts.cw.scale.set(Math.max(0.05, k), Math.max(0.05, k), 1); } },
      cards() { const w = X.r41 * Math.PI / 30, a = peak(w, X.mc), loc = mc => Array.from({ length: 73 }, (_, i) => force(i * 5 * RAD, w, mc).map(v => v / 1000)); X.loc = loc(X.mc); X.loc0 = loc(0); ui.set('e-r1', (a.y / 1000).toFixed(1) + ' kN'); ui.set('e-r2', (a.x / 1000).toFixed(1) + ' kN'); const R = Math.max(2, Math.ceil(peak(w, 0).m / 1000 * 1.05)); const o = X.chart.obj; if (o) { o.x = [-R * 1.7, R * 1.7]; o.y = [-R, R]; o.xt = [-R, 0, R]; o.yt = [-R, 0, R]; } },
      plot(c) { c.lines = [{ pts: X.loc0, c: '#9aa5b1', w: 1.6 }, { pts: X.loc, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: X.f[0] / 1000, y: X.f[1] / 1000 }]; } },

    // ---------------------------------------------------------------- 4.2
    { s: '多缸', t: '多缸', prob: '單缸推的那一下，扭矩衝到平均值的 13 倍多，之後一圈半都沒有出力，全靠沉重的飛輪撐著。', parts: [], ground: () => -134, foot, view: { at: [0, 70, 0], az: 50, el: 16, h: 440, w: 620, hm: 420, wm: 560, atm: [0, 60, 0] },
      html: () => `<p>把幾個一樣的汽缸排在同一根曲軸上，輪流點火。前一缸快沒力了，下一缸剛好接上，跟大隊接力一樣。</p>
        <p>這裡讓總排氣量固定，從 1 缸按到 6 缸，看橘線怎麼變平。4 缸時最高扭矩是平均值的 3.4 倍，6 缸剩 2.3 倍，飛輪就能做得輕一些。缸數多，零件當然也多，引擎會變長、變貴。</p>
        ${ui.seg('e-n', [[1, '1 缸'], [2, '2'], [3, '3'], [4, '4'], [6, '6 缸']], X.n42 || 1)}
        ${ui.chart('曲軸扭矩（灰線：單缸）', 176)}${ui.res([['e-r1', '點火間隔'], ['e-r2', '最大扭矩是平均的']])}
        ${adv(`<ul class="simple small"><li>點火間隔 = 720° ÷ 缸數。動力行程長 180°，所以 4 缸剛好接上，5 缸以上開始重疊。</li><li>曲線只算氣體壓力，把單缸結果依點火角度錯開後相加，再除以缸數（等於總排氣量相同）。高轉速時還要加上往復慣性力。</li><li>圖中氣體顏色：藍＝進氣、紫＝壓縮、橘黃＝動力、灰＝排氣。汽缸只畫邊線，方便看活塞。</li></ul>`, '進階：點火間隔與計算方式')}${src(SRC.hey, SRC.bosch)}`,
      next: '四個缸要排好誰先點火，曲柄各朝哪個方向也得一起決定。', labels: () => units.map((U, i) => [`第 ${i + 1} 缸`, [0, 232, U.z]]),
      enter() { needR1(); X.n42 = X.n42 || 1; hideGas(); stage.clearMarks(); bank.visible = true; build(FIRE[X.n42]); S.play = true; S.c = 0; S.rpm = 16; steps[1].cards(); },
      leave() { bank.visible = false; showGas(); }, input: { 'e-n': v => { X.n42 = +v; build(FIRE[X.n42]); steps[1].cards(); stage.labels(steps[1].labels()); } }, bar: playBar, act: { play }, hands: () => [spin],
      tick(dt) { if (S.play && !X.hold) S.c += dt * S.rpm * 6; const on = setBank(S.c); steps[1].hi(on); }, hi(on) { document.querySelectorAll('.en-labels .slab').forEach((e, i) => e.classList.toggle('fire', i === on)); },
      cards() { needR1(); const t = X.tq = torqueSum(FIRE[X.n42]); X.tq1 = X.tq1 || torqueSum([0]); ui.set('e-r1', 720 / X.n42 + '°'); ui.set('e-r2', (t.mx / t.av).toFixed(1) + ' 倍'); X.chart.set({ x: [0, 720], y: [-200, 600], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400, 600], fmtX: v => v + '°', pad: 40 }); },
      plot(c) { const a = mod(S.c, 720); c.lines = [{ pts: X.tq1.a, c: '#9aa5b1', w: 1.5 }, { pts: X.tq.a, c: '#e8590c', w: 2.4 }, { pts: [[0, X.tq.av], [720, X.tq.av]], c: '#2f9e44', w: 1.4, dash: [5, 4] }]; c.dots = [{ x: a, y: X.tq.a[Math.round(a / 3)][1] }]; } },

    // ---------------------------------------------------------------- 4.3
    { s: '點火順序', t: '點火順序與曲柄排列', prob: '四個活塞如果一起上、一起下，抖動會是單缸的四倍。', parts: [], ground: () => -134, foot, view: { at: [0, 70, 0], az: 58, el: 14, h: 420, w: 620, hm: 420, wm: 540, atm: [0, 60, 0] },
      html: () => `<p>所以直列四缸把曲柄做成兩兩相對。1、4 缸在上面時，2、3 缸在下面，往上和往下的力互相抵掉。</p>
        <p>曲柄這樣排好以後，點火順序只剩 <b>1-3-4-2</b> 和 <b>1-2-4-3</b> 兩種可以選，都是每轉半圈點一缸。再選「四缸同上同下」比較一下，扭矩變成每圈一大下，紅色箭頭也跟著上下亂跳。</p>
        ${ui.seg('e-ord', [['a', '1-3-4-2'], ['b', '1-2-4-3'], ['c', '四缸同上同下']], X.ord || 'a')}
        <div class="en-fire" id="e-fire"></div>${ui.chart('曲軸扭矩', 150)}${ui.res([['e-r1', '每圈一次的抖動力'], ['e-r2', '每圈兩次的抖動力']])}
        ${adv(`<ul class="simple small"><li>計算：單缸往復質量 0.45 kg、3,000 rpm。4 缸平面曲軸的一次慣性力合計為 0，二次慣性力四缸同方向相加，所以排氣量較大的直列四缸常加平衡軸。</li><li>直列 6 缸每 120° 一組曲柄，一次、二次都能抵消；V8、V12、水平對臥見第 5 章。</li><li>「四缸同上同下」是為了比較而設的假想排列，實際不會這樣做。</li><li>選 1-3-4-2 還是 1-2-4-3，多半看排氣管怎麼接：讓相鄰的缸不要連續排氣。</li></ul>`, '進階：二次慣性力、為什麼選 1-3-4-2')}${src(SRC.bosch, '質量與轉速為設定值')}`,
      next: '轉起來順了。接著處理熱，燃氣有兩千多度，做活塞的鋁大約 660 °C 就會熔化。', labels: () => units.map((U, i) => [`第 ${i + 1} 缸`, [0, 232, U.z]]),
      enter() { needR1(); X.ord = X.ord || 'a'; hideGas(); stage.clearMarks(); bank.visible = true; S.play = true; S.c = 0; S.rpm = 14; steps[2].set(); },
      set() { const o = ORDER4[X.ord]; build(o[1].map(f => f), o[2]); if (o[2]) build([0, 360, 360, 0]); const seq = [0, 180, 360, 540].map(a => o[1].map((f, i) => f === a ? i + 1 : 0).filter(Boolean)); X.seq = seq; ui.set('e-fire', seq.map((s, i) => `<i data-k="${i}">${s.length ? s.map(n => '第 ' + n + ' 缸').join('、') : '—'}<small>${i * 180}°</small></i>`).join('')); X.tq = torqueSum(o[1]); const f = inertia(o[1], 3000); ui.set('e-r1', f[0] < 5 ? '0（抵消）' : (f[0] / 1000).toFixed(1) + ' kN'); ui.set('e-r2', (f[1] / 1000).toFixed(1) + ' kN'); X.chart.set({ x: [0, 720], y: [-200, 400], xl: '曲軸角度（轉兩圈）', yl: '扭矩（N·m）', xt: [0, 180, 360, 540, 720], yt: [-200, 0, 200, 400], fmtX: v => v + '°', pad: 40 }); stage.labels(steps[2].labels()); X.f43 = f; },
      leave() { bank.visible = false; showGas(); }, input: { 'e-ord': v => { X.ord = v; steps[2].set(); } }, bar: playBar, act: { play }, hands: () => [spin],
      tick(dt) { if (S.play && !X.hold) S.c += dt * S.rpm * 6; setBank(S.c); const o = ORDER4[X.ord][1], a = S.c; let f1 = 0, f2 = 0; for (const F of o) { f1 += Math.cos((a - F) * RAD); f2 += Math.cos(2 * (a - F) * RAD) * G.r / G.L; } const k = M.rec * G.r * (100 * Math.PI) ** 2 / 1000; pose.sy = (f1 + f2) * k * 0.9; const k2 = Math.floor(mod(a, 720) / 180); document.querySelectorAll('.en-labels .slab').forEach((e, i) => e.classList.toggle('fire', X.seq[k2].includes(i + 1))); document.querySelectorAll('#e-fire i').forEach((e, i) => e.classList.toggle('on', i === k2)); const F = (f1 + f2) * k; arrow('F', '#e03131', 9).set(0, 250, 0, 0, Math.sign(F) || 1, Math.min(110, Math.abs(F) * 9)); },
      plot(c) { const a = mod(S.c, 720); c.lines = [{ pts: X.tq.a, c: '#e8590c', w: 2.4 }]; c.dots = [{ x: a, y: X.tq.a[Math.round(a / 3)][1] }]; } },

    // ---------------------------------------------------------------- 4.4
    { s: '冷卻', concept: 'cooling', t: '冷卻', prob: '燒掉的汽油，全油門時大約只有三分之一變成力氣，剩下的熱都要想辦法送走。', parts: ['block', ...LOW, 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE', 'camP', 'camI', 'camE', 'cspr', 'chain'], fresh: ['block'], ground: () => -134, view: { at: [0, 164, 0], az: 12, el: 8, h: 272, w: 280, hm: 262, wm: 200, atm: [0, 156, 0] },
      html: () => `<p>燃氣雖然有兩千多度，每次只燒一下子，馬上又換成新鮮空氣，所以缸壁不會真的那麼燙。汽缸外面還圍了一圈水道，叫<b>水套</b>（water jacket），水把熱帶到水箱去散掉。</p>
        <p>選「水流停止」，看缸壁溫度一路往上爬（溫度會停在哪裡，見<a href="#energy" data-goto="energy:4">溫度與散熱</a>）。超過 200 °C 左右，機油膜就撐不住，活塞又受熱膨脹，最後會卡死在汽缸裡，修車的人叫它縮缸。</p>
        ${ui.seg('e-wat', [['1', '冷卻水流動'], ['0', '水流停止']], cool.on)}${ui.ctl('e-load', '油門', 30, 100, 5, cool.load, v => v + ' %')}
        ${ui.chart('缸壁溫度', 140)}
        ${adv(`<div class="en-heat" id="e-heat"></div><ul class="simple small"><li>熱量分配由本站模型計算：「做功」是曲軸輸出，已扣掉摩擦；摩擦最後也變成熱，和經缸壁散失的熱一起由冷卻水與機油帶走；其餘隨排氣離開。</li><li>缸壁溫度用一塊 1.2 kg 的金屬來估算，時間加快顯示（示意）。水溫維持 85 °C。</li><li>水溫也不能太低：太冷會讓燃油凝在缸壁、摩擦變大，所以有<b>節溫器</b>（thermostat）在冷車時先擋住水流。</li><li>水箱、水泵與風扇見<a href="#machinery" data-goto="machinery:4">曳引機 2.4</a>。小引擎常用散熱片直接吹風，叫氣冷。</li></ul>`, '進階：熱量分配、缸壁溫度與節溫器')}${src(SRC.hey, '比例與溫度為本站模型計算（估計值）')}`,
      next: '熱有水帶走了，還剩摩擦。金屬貼著金屬轉，一樣撐不久。', labels: () => [['冷卻水', [66, 150, 0]], ['缸壁', [-42, 110, 0], 'l']],
      enter() { X.cycEnter({ cr: 9.5, rpm: 3000, spark: 24, knockOff: true, pin: P0 * (0.2 + 0.78 * cool.load / 100) }); cyc.slowAt = false; cyc.rpm = 40; cool.Tw = 385; cool.t = 0; cool.hist = []; wg.visible = wBody.visible = hot.visible = true; X.chart.set({ x: [0, 60], y: [50, 300], xl: '時間（秒，示意）', yl: '溫度（°C）', xt: [0, 20, 40, 60], yt: [50, 100, 150, 200, 250, 300], zones: [[0, 60, 'transparent', '']] }); steps[3].cards(); },
      leave() { cyc.slowAt = true; cyc.rpm = 24; wg.visible = wBody.visible = hot.visible = false; }, input: { 'e-wat': v => { cool.on = +v; }, 'e-load': v => { cool.load = v; clearTimeout(X.tm); X.tm = setTimeout(() => { cyc.set({ pin: P0 * (0.2 + 0.78 * v / 100) }); steps[3].cards(); }, 60); } }, bar: () => [cyc.playBtn()], act: { play: cyc.toggle }, hands: () => [cyc.hand],
      tick(dt) { cyc.tick(dt); cyc.place(dt); if (cyc.play && cool.t < 60) { const e = dt * 4, q = cyc.res.Qw * 3000 / 120 * 0.55; cool.t += e; cool.Tw += (q - (cool.on ? 160 : 6) * (cool.Tw - cool.Tc)) / (1.2 * 460) * e; cool.Tw = Math.min(cool.Tw, 580); cool.hist.push([cool.t, cool.Tw - 273]); } else if (cool.t >= 60) { cool.t = 0; cool.hist = []; if (cool.on) cool.Tw = Math.min(cool.Tw, 400); }
        const h = Math.max(0, Math.min(1, (cool.Tw - 400) / 150)); hot.material.opacity = h * 0.8; ui.say(cool.Tw > 480 ? '缸壁超過 200 °C，油膜快撐不住了。' : '');
        for (let i = 0; i < NW; i++) { const w = W[i]; if (cool.on) w.t = (w.t + dt * 0.22 * (0.7 + 0.6 * w.x)) % 1; else w.t = Math.min(1, Math.max(0, w.t + (Math.random() - 0.48) * dt * 0.12)); M4.makeTranslation(u(w.s * (52 + w.x * 12)), u(98 + w.t * 106), u(-1 - w.z * 3)); wg.setMatrixAt(i, M4); wc.set('#5cc0ff').lerp(new THREE.Color('#ff6b4a'), Math.min(1, w.t * (0.35 + h) + h * 0.5)); wg.setColorAt(i, wc); } wg.instanceMatrix.needsUpdate = true; wg.instanceColor.needsUpdate = true; },
      cards() { const r = cyc.res, E = r.Qin, w = r.bmep * G.Vd / E, x = 1 - r.W / E - r.Qw / E, q = 1 - w - x; ui.set('e-heat', [['做功', w, '#e8590c'], ['冷卻與摩擦', q, '#1c7ed6'], ['排氣', x, '#868e96']].map(([t, v, c]) => `<i style="flex:${v};background:${c}"><b>${t}</b>${Math.round(v * 100)}%</i>`).join('')); },
      plot(c) { c.lines = [{ pts: [[0, 200], [60, 200]], c: '#e03131', w: 1.4, dash: [5, 4] }, { pts: cool.hist, c: '#e8590c', w: 2.4 }]; const l = cool.hist[cool.hist.length - 1]; c.dots = l ? [{ x: l[0], y: l[1], t: Math.round(l[1]) + '°C' }] : []; } },

    // ---------------------------------------------------------------- 4.5
    { s: '潤滑', t: '潤滑', prob: '把連桿大端放大來看。曲軸在裡面轉，如果直接磨在軸承上，幾分鐘就燒壞了。', parts: [], ground: () => null, view: { at: [0, 92, 0], az: 16, el: 9, h: 262, w: 270, hm: 270, wm: 214, atm: [0, 84, 0] },
      html: () => `<p>中間那圈黃色是機油。軸一轉，就把油帶進底下那條愈來愈窄的縫，油被擠出壓力，把整根軸抬起來，兩塊金屬就碰不到。這層油叫<b>油膜</b>（oil film），最薄的地方只有幾 µm，頭髮大約是 70 µm。</p>
        <p>把轉速拉到 0，軸會沉下去貼著金屬。引擎剛發動的那一下就是這樣，也是最傷的時候。再試試把機油拿掉。</p>
        ${ui.seg('e-oil', [['1', '有機油'], ['0', '沒有機油']], oil.on)}${ui.ctl('e-or', '轉速', 0, 5000, 20, oil.rpm, v => v.toLocaleString() + ' rpm')}
        ${ui.chart('各轉速時最薄的油膜', 160)}${ui.res([['e-r1', '最薄的油膜'], ['e-r2', '軸和軸承']])}
        ${adv(`<ul class="simple small"><li>油的路線：機油泵從油底殼吸油，經過濾清器送進主油道，再從主軸承穿過曲軸裡的斜孔，到達連桿大端這顆軸承；從軸承邊緣漏出來的油甩到缸壁，最後滴回油底殼。</li><li>油膜太薄時的三種潤滑狀態，見<a href="#friction" data-goto="friction:6">摩擦：潤滑</a>。</li><li>油膜厚度用短軸承理論（Ocvirk）計算：軸徑 42 mm、寬 24 mm、單邊間隙 25 µm、機油黏度 0.012 Pa·s、負荷 3 kN（設定值）。3D 的間隙放大約 300 倍。</li><li>一根頭髮約 70 µm，油膜只有它的幾十分之一，所以機油要經過濾清器，把金屬屑濾掉。</li><li>活塞與汽缸壁也靠機油：油從曲軸軸承甩出或由噴嘴噴上去，再由油環刮回油底殼。</li></ul>`, '進階：油路、短軸承理論')}${src(SRC.ham, SRC.hey, '軸承尺寸與負荷為設定值')}`,
      next: '這顆單缸引擎到這裡就完整了。第 5 章用同樣的零件，換個數量、換個排法。', labels: () => [['曲軸', [-20, 84, 4], 'l'], ['軸承', [66, 80, 0]], [oil.on ? '油膜' : '金屬接觸', [-6, 80 - 60, 0], 'l'], ['負荷', [8, 80 + 104, 10]], ['間隙放大約 300 倍（示意）', [44, 80 - 46, 4]]],
      enter() { hideGas(); br.visible = true; X.f45 = [[], []]; for (let r = 0; r <= 5000; r += 40) X.f45[0].push([r, bearing(r).h * 1e6]); X.chart.set({ x: [0, 5000], y: [0, 12], xl: '轉速（rpm）', yl: '最薄的油膜（µm）', xt: [0, 1000, 2000, 3000, 4000, 5000], yt: [0, 4, 8, 12], pad: 40 }); },
      leave() { br.visible = false; showGas(); }, input: { 'e-oil': v => { oil.on = +v; }, 'e-or': v => { oil.rpm = v; } }, bar: () => [{ id: 'st', label: oil.rpm > 0 ? '停下來' : '發動', icon: oil.rpm > 0 ? 'stop' : 'play', primary: oil.rpm === 0 }], act: { st() { const v = oil.rpm > 0 ? 0 : 2000, e = document.getElementById('e-or'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } },
      hands: () => [],
      tick(dt) { stage.clearMarks(); oil.sm = (oil.sm === undefined ? oil.rpm : oil.sm) + (oil.rpm - (oil.sm || 0)) * Math.min(1, dt * 2.4); const b = bearing(oil.sm, oil.on); oil.b = b; oil.e += (b.e - oil.e) * Math.min(1, dt * 6); const att = Math.atan2(Math.PI * Math.sqrt(Math.max(0, 1 - oil.e ** 2)), 4 * oil.e), g = RB - RJ, ex = -g * oil.e * Math.sin(att) * 0.98, ey = -g * oil.e * Math.cos(att) * 0.98; jr.position.set(u(ex), u(ey), 0); oil.a += dt * oil.sm / 5000 * 9; jr.rotation.z = -oil.a; const U = film.material.uniforms; U.e.value.set(u(ex), u(ey)); U.th.value = Math.atan2(ey, ex); U.k.value += ((oil.on ? 1 : 0) - U.k.value) * Math.min(1, dt * 4); U.t.value += dt * oil.sm / 5000 * 26;
        const bad = b.f > 0.05 && oil.sm > 20 ? Math.min(1, (b.f - 0.05) * 10) * Math.min(1, oil.sm / 400) : 0; oil.T += (bad - oil.T) * Math.min(1, dt * 0.9); jmat.emissive.set('#ff3b1f'); jmat.emissiveIntensity = oil.T * 0.6; const an = Math.atan2(ey, ex); spk.forEach(s => { s.t += dt * 1.8; if (s.t > 1) { s.t = 0; s.v = [(Math.random() - 0.2) * -60, 20 + Math.random() * 50, 10 + Math.random() * 30]; } s.m.visible = bad > 0.15 && !!s.v; if (s.v) s.m.position.set(u(RB * Math.cos(an) + s.v[0] * s.t), u(RB * Math.sin(an) + s.v[1] * s.t - 90 * s.t * s.t), u(4 + s.v[2] * s.t)); });
        arrow('F', '#e03131', 9).set(0, 80 + 118, 10, 0, -1, 52); steps[4].cards(); },
      cards() { const b = oil.b || bearing(oil.rpm, oil.on); ui.set('e-r1', b.h < 0.35e-6 ? '0<small>金屬接觸</small>' : (b.h * 1e6).toFixed(1) + ' µm'); ui.set('e-r2', b.h < 0.35e-6 ? '直接碰到' : b.h < 2e-6 ? '偶爾碰到' : '完全分開'); ui.say(!oil.on && oil.sm > 60 ? '沒有油膜，金屬直接摩擦，溫度急速上升。' : ''); },
      plot(c) { c.lines = [{ pts: X.f45[0], c: '#c9851f', w: 2.4 }]; c.dots = [{ x: oil.sm || 0, y: (oil.b || bearing(oil.rpm, oil.on)).h * 1e6, t: oil.on ? '' : '沒有油膜' }]; } },
  ];
  return { n: 4, name: '平順與耐用', slow: {}, steps };
}
