// 原理圖鑑｜曳引機整串減速的 3D 模型（引擎 → 副變速 → 主變速 → 錐齒輪 → 最終減速 → 後輪）：原本是力矩頁第 5 步，移到曳引機第 3 章
// createTrain(lab, parent, cad, s)：lab 需要 mesh、mat、label；cad = await loadDrivetrain()（tr-cad.js）；s = { gear: '1'–'6', eng: 引擎 rpm }，外面的控制項直接改 s
//   回傳 { step(引擎轉角 rad) 轉動, read() 更新標籤與顏色並回傳數值, group, shot 建議鏡頭 }
//   read() → { T: [引擎, 副軸, 主軸, 差速器, 後輪] 扭矩 N·m, n: 各軸 rpm, i: 累計傳動比, F 推地的力 N, Fm 抓地上限 N, slip 會不會打滑, kmh 車速, teeth: [副變速主動, 從動, 主變速主動, 從動] }
// 齒數比讀 tr-trb.js、tractor-drive.js；總效率 0.85、附著係數 0.7、後軸荷重 65%、輪胎半徑 0.66 m 為估計值，與曳引機頁相同。
import * as THREE from 'three';
import * as G from './part-geo.js?v=1350';
import { TEETH, RANGE, MAIN, SEL, GEAR_I, SLV } from './tr-trb.js?v=1350';
import { BEVEL, FINAL, DIFF_X, AX_X, AX_Y, Y0, YC, DROP } from './tractor-drive.js?v=1350';

const TAU = Math.PI * 2, G9 = 9.81, fmt = (x, d = 0) => (+x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const C = { force: '#e8590c', arm: '#1971c2', in: '#f2a33a', out: '#5b8def', mid: '#4dab8c', steel: '#c9d1da', dark: '#8b96a3', rubber: '#5c6570' };
const VEH = { eta: 0.85, r: 0.66, mu: 0.7, share: 0.65, m: 1420 };     // 與曳引機頁相同（tractor-lab.js 的 VEH）
const ENG = { Tmax: 108, nT: 1500, rated: 2200, kW: 22.4 }, Tr = ENG.kW * 1000 / (ENG.rated * TAU / 60);
const Tfull = n => ENG.Tmax - (ENG.Tmax - Tr) * ((n - ENG.nT) / (ENG.rated - ENG.nT)) ** 2;   // 全負載扭矩（同曳引機頁）

export function createTrain(lab, parent, cad, s) {
  const { mesh, label } = lab, V = (x, y, z = 0) => new THREE.Vector3(x, y, z), grp = p => { const g = new THREE.Group(); p.add(g); return g; };
  function arrow(color, parent, r = 0.07) { const g = grp(parent), a = mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0), color, { parent: g }), h = mesh(new THREE.ConeGeometry(r * 2.6, r * 5.5, 18).translate(0, r * 2.75, 0), color, { parent: g });
    g.set = (p, dir, len) => { g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1), dir); const L = Math.max(0.01, len - r * 5.5); a.scale.y = L; h.position.y = L; g.visible = len > 0.05; }; return g; }
  const K = 1.55; let tr = null;
  const L5 = {};
  {
    const g = grp(parent); g.scale.setScalar(K); g.rotation.y = Math.PI; g.position.set(-9.75 * K, 2.75 * K, 0);   // 轉 180°：左後輪那一側朝向觀眾，引擎在左
    const at = (x, y, z) => { const o = grp(g); o.position.set(x, y, z); return o; }, put3 = (par, n, col) => { const m = mesh(cad.geometry(n), col, { parent: par }); m.userData.n = n; return m; };
    const inS = at(0, Y0, 0), cnt = at(0, YC, 0), main = at(0, Y0, 0), car = at(DIFF_X, AX_Y, 0), zf = -1.55, fp = at(DIFF_X, AX_Y + DROP, zf), bull = at(AX_X, AX_Y, zf), free = {}, gm = {};
    put3(inS, 'input_shaft', C.steel); put3(cnt, 'counter_shaft', C.steel); put3(main, 'main_shaft', C.steel); put3(inS, 'hub_sRg', C.dark); put3(main, 'hub_s1R', C.dark);
    for (const k of ['inH', 'inL', 'm1', 'm2', 'm3']) { free[k] = at(0, Y0, 0); gm[k] = put3(free[k], k, C.steel); } for (const k of ['cH', 'cL', 'c1', 'c2', 'c3']) gm[k] = put3(cnt, k, C.steel);
    const sl = { sRg: grp(inS), s23: grp(main), s1R: grp(main) }; put3(sl.sRg, 'sleeve_sRg', '#e9c46a'); put3(sl.s23, 'sync_sleeve', '#e9c46a'); put3(sl.s1R, 'sleeve_s1R', '#e9c46a'); const hub = grp(main); put3(hub, 'sync_hub', C.dark); hub.position.x = SLV.s23.x;
    gm.pinion = put3(main, 'pinion', C.mid); gm.crown = put3(car, 'crown', C.out); put3(car, 'diff_case', C.steel);
    gm.fp = put3(fp, 'fpL', C.out); gm.bull = put3(bull, 'bullL', '#7a6be0');
    // 引擎輸入：飛輪示意；半軸、輪軸縮短（示意）；後輪外框
    for (const n of ['flywheel', 'ring_gear']) mesh(cad.geometry(n), C.in, { parent: inS }).position.x = -5.75; mesh(G.shaft([[0.1, 0.2], [0.09, 1.0]], { x: -6.9 }), C.steel, { parent: inS });
    mesh(G.alongZ(G.rod(0.09, 0, 1.5)), C.steel, { parent: fp }); mesh(G.alongZ(G.shaft([[0.1, 0.1], [0.12, 0.9], [0.1, 0.1]], { x: -0.55 })), C.steel, { parent: bull });
    const wheel = grp(bull); wheel.position.z = 0.55; { const T = G.agTyre({ r: 4.29, w: 2.1, lugs: 20, n: 56, seg: 4 }); mesh(G.alongZ(T.tyre), C.rubber, { parent: wheel, op: 0.16 }); mesh(G.alongZ(T.rim), C.steel, { parent: wheel, op: 0.16 }); }
    const o = (x, y, z, par = g) => { const q = new THREE.Object3D(); q.position.set(x, y, z); par.add(q); return q; };
    L5.e = label('', o(-5.75, Y0 + 1.15, 0), 'tq-n'); L5.a = label('', o(-7.1, YC - 0.55, 0), 'tq-n'); L5.b = label('', o(-8.5, Y0 + 0.75, 0), 'tq-n'); L5.c = label('', o(DIFF_X, AX_Y + 1.0, 0), 'tq-n'); L5.d = label('', o(AX_X, AX_Y - 1.15, zf), 'tq-n');
    const gy = -4.29, push = arrow(C.force, g, 0.09); push.position.set(AX_X, AX_Y + gy, zf + 0.5); L5.f = label('', o(AX_X + 0.4, AX_Y + gy + 0.35, zf), 'tq-f');
    const rl = mesh(new THREE.BoxGeometry(0.09, 4.29, 0.05), C.arm, { parent: g }); rl.position.set(AX_X, AX_Y + gy / 2, zf + 0.05); L5.r = label('力臂 <b>0.66 m</b>', o(AX_X - 0.1, AX_Y + gy * 0.6, zf), 'tq-a');
    { const q = G.road({ L: 11.5, W: 3, t: 0.12, base: 0.22, stones: 90 }), h = at(-10, AX_Y - 4.31, 0); mesh(q.top, '#5b6169', { parent: h }); mesh(q.base, '#a8906f', { parent: h }); mesh(q.stones, '#b9b4aa', { parent: h, line: false }); }
    tr = { cn: 0, mn: 0, inS, cnt, main, car, fp, bull, free, gm, sl, push, a: 0, gy, zf, off: { fp: 0, bull: 0 } };
    pose5();
  }
  // 齒輪轉角（引擎轉 a）：常嚙合的齒輪一直轉，只有被套筒鎖住的一對傳力
  function pose5() { if (!tr) return; const [r, m] = SEL[s.gear], cn = -tr.cn, mn = tr.mn; tr.inS.rotation.x = tr.a; tr.cnt.rotation.x = cn; tr.free.inL.rotation.x = -cn * RANGE.L; tr.free.inH.rotation.x = -cn * RANGE.H; for (const k of ['1', '2', '3']) tr.free['m' + k].rotation.x = -cn / MAIN[k];
    tr.main.rotation.x = mn; tr.car.rotation.z = mn / BEVEL; tr.fp.rotation.z = mn / BEVEL; tr.bull.rotation.z = -mn / BEVEL / FINAL;
    tr.sl.sRg.position.x = SLV.sRg.to[r]; tr.sl.s23.position.x = m === '1' ? SLV.s23.x : SLV.s23.to[m]; tr.sl.s1R.position.x = m === '1' ? SLV.s1R.to['1'] : SLV.s1R.x; }
  function step5(d) { if (!tr) return; tr.a += d; const [r, m] = SEL[s.gear]; const dc = d / RANGE[r]; tr.cn += dc; tr.mn += dc / MAIN[m]; pose5(); }
  const TOON = c => lab.mat(c), rT = v => fmt(v < 1000 ? v : Math.round(v / 10) * 10);
  function read() { const [r, m] = SEL[s.gear], T = Tfull(s.eng), n = s.eng, e = VEH.eta ** 0.25, i = [1, RANGE[r], RANGE[r] * MAIN[m], RANGE[r] * MAIN[m] * BEVEL, GEAR_I[s.gear] * BEVEL * FINAL], Ts = i.map((x, k) => T * x * e ** k), ns = i.map(x => n / x);
    const Tw = Ts[4], nw = ns[4], F = Tw / VEH.r, Fm = VEH.mu * VEH.share * VEH.m * G9, slip = F > Fm, q = { T: Ts, n: ns, i, F: Math.min(F, Fm), Fm, slip, kmh: nw * TAU / 60 * VEH.r * 3.6, teeth: [TEETH['in' + r], TEETH['c' + r], TEETH['c' + m], TEETH['m' + m]] };
    if (tr) { const on = new Set(['in' + r, 'c' + r, 'c' + m, 'm' + m]); for (const k of Object.keys(tr.gm)) if (/^(in|c[HL123]|m\d)/.test(k)) tr.gm[k].material = TOON(on.has(k) ? (k[0] === 'm' ? C.mid : k[0] === 'i' ? C.in : '#f2c14e') : C.steel);
      const pt = (L, t, j) => L.set(`${t} <b>${rT(Ts[j])} N·m</b><br>${fmt(ns[j], ns[j] < 100 ? 1 : 0)} rpm`); pt(L5.e, '引擎', 0); pt(L5.a, '副軸', 1); pt(L5.b, '主軸', 2); pt(L5.c, '差速器', 3); pt(L5.d, '後輪軸', 4);
      const f = Math.min(F, Fm); tr.push.set(V(AX_X, AX_Y + tr.gy + 0.12, tr.zf), V(-1, 0, 0), 0.5 + f / Fm * 1.9); L5.f.set(`輪胎推地 <b>${fmt(f / 1000, 1)} kN</b>${slip ? '（打滑）' : ''}`); } return q; }
  return { step: step5, read, group: tr.inS.parent, shot: { c: [0.7, -2, 0], w: 15.4, h: 9.6, dir: [-0.22, 0.24, 1] } };
}
